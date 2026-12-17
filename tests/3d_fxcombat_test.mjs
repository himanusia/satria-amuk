// 3D FX-COMBAT verification: visual sequence + lifecycle/selftest + perf.
// Requires Vite on port 5217: npx vite --port 5217 --strictPort --bypass-lock
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('tests/out');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'http://localhost:5217/tests/3d_fxcombat_preview.html';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + (e.stack || e.message)));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.FXPreview && window.FXPreview.ready === true, null, { timeout: 30000 });

const shot = async (name) => {
  await page.locator('#c').screenshot({ path: path.join(OUT, name) });
};
const snap = async (label) => {
  const s = await page.evaluate(() => window.FXPreview.stats());
  console.log(`[${label}] t=${s.clock} active=${s.active} calls=${s.render.calls} tris=${s.render.triangles} points=${s.render.points} geos=${s.memory.geometries} tex=${s.memory.textures} fxObj=${s.fx ? s.fx.objects : '-'} sprites=${s.fx ? s.fx.sprites : '-'}`);
  return s;
};

// --- API + lifecycle self test (mock particles, auto-removal, dispose) ---
const selftest = await page.evaluate(() => window.FXPreview.apiSelfTest());
console.log('SELFTEST:', JSON.stringify(selftest));

// Warm-up: run every effect type through its lifetime on ONE manager and render while active,
// so lazy module textures + the manager's shared unit geometries are uploaded before the baseline.
await page.evaluate(() => {
  const F = window.FXPreview;
  F.reset();
  F.spawnSlashes();
  F.advance(0.1); // render active slashes/lineslashes/rings/flashes (uploads shared xz/sphere geos + streak/burst/glow textures)
  F.advance(0.6);
  F.spawnZones();
  F.advance(0.1); // render active telegraphs
  F.advance(0.8);
  F.spawnPillars();
  F.advance(0.85); // pillar 1 explosion rendered (plane + pillar geos)
  F.spawnLaser();
  F.advance(0.6); // laser firing rendered (beam + fin geos)
  F.advance(1.7); // everything expired
  F.render();
});
const baseline = await snap('baseline');
await page.evaluate(() => window.FXPreview.reset());

// --- Scripted timeline ---
// t=0.1: slash / claw / spin / kick / enemy / heavy / lineslashes / rings / flashes
await page.evaluate(() => { const F = window.FXPreview; F.advance(0.10); F.spawnSlashes(); F.advance(0.085); });
const sSlashes = await snap('slashes peak t=0.185');
await shot('3d_fxcombat_01_slashes.png');

// advance to t=0.5, spawn zone telegraphs, screenshot 0.25s after spawn (t=0.75)
await page.evaluate(() => {
  const F = window.FXPreview;
  F.advance(0.5 - F.stats().clock);
  F.spawnZones();
  F.advance(0.25);
});
const sZones = await snap('zones t=0.75');
await shot('3d_fxcombat_02_zones.png');

// advance to t=1.0, spawn 3 staggered pillars, screenshot 0.25s after (t=1.25)
await page.evaluate(() => {
  const F = window.FXPreview;
  F.advance(1.0 - F.stats().clock);
  F.spawnPillars();
  F.advance(0.25);
});
const sPillarWarn = await snap('pillar warnings t=1.25');
await shot('3d_fxcombat_03_pillars_warn.png');

// advance to t=1.5, spawn laser, screenshot 0.25s later during charge (t=1.75)
await page.evaluate(() => {
  const F = window.FXPreview;
  F.advance(1.5 - F.stats().clock);
  F.spawnLaser();
  F.advance(0.25);
});
const sLaserCharge = await snap('laser charge t=1.75');
await shot('3d_fxcombat_04_laser_charge.png');

// t=1.95: first pillar blasting, second detonating, laser firing/sweeping
await page.evaluate(() => { window.FXPreview.advance(0.20); });
const sBlast = await snap('pillar blast + laser fire t=1.95');
await shot('3d_fxcombat_05_pillar_blast_laser_fire.png');

// t=2.35: laser mid-sweep, late pillars smoking
await page.evaluate(() => { window.FXPreview.advance(0.40); });
const sSweep1 = await snap('laser sweep t=2.35');
await shot('3d_fxcombat_06_laser_sweep_a.png');

// t=2.65: laser swept across centre, pillars cleared
await page.evaluate(() => { window.FXPreview.advance(0.30); });
const sSweep2 = await snap('laser sweep t=2.65');
await shot('3d_fxcombat_07_laser_sweep_b.png');

// t=3.30: everything auto-removed
await page.evaluate(() => { window.FXPreview.advance(0.65); });
const cleared = await snap('cleared t=3.30');
await shot('3d_fxcombat_08_cleared.png');

// --- Perf: JS update cost on a constantly refilled busy batch ---
const perf = await page.evaluate(() => window.FXPreview.perfBusy(300));
console.log('PERF:', JSON.stringify(perf));

// Memory check after perf cleanup (reset manager cleanly, then compare against its own baseline).
const memAfter = await page.evaluate(() => {
  const F = window.FXPreview;
  F.reset();
  const base = F.stats().memory;
  F.spawnSlashes(); F.advance(0.5);
  F.reset();
  return { base, after: F.stats().memory };
});
console.log('MEMORY:', JSON.stringify(memAfter));

const problems = [];
if (!selftest.ok) problems.push('selftest failed: ' + JSON.stringify(selftest.checks.filter((c) => !c.ok)));
if (sSlashes.active < 10) problems.push('expected slashes/flashes/rings active at t=0.185, got ' + sSlashes.active);
if (sZones.active !== 3) problems.push('expected 3 zones at t=0.75, got ' + sZones.active);
if (sPillarWarn.active !== 3) problems.push('expected 3 pillar warnings at t=1.25, got ' + sPillarWarn.active);
if (sLaserCharge.active !== 4) problems.push('expected 3 pillars + laser at t=1.75, got ' + sLaserCharge.active);
if (sSweep2.active !== 1) problems.push('expected only laser at t=2.65, got ' + sSweep2.active);
if (cleared.active !== 0 || cleared.fx.rootChildren !== 0) problems.push('not fully cleared at t=3.30: ' + JSON.stringify(cleared.fx));
if (cleared.memory.geometries !== baseline.memory.geometries) problems.push(`geometry leak: baseline ${baseline.memory.geometries}, after ${cleared.memory.geometries}`);
if (cleared.memory.textures !== baseline.memory.textures) problems.push(`texture leak: baseline ${baseline.memory.textures}, after ${cleared.memory.textures}`);
if (perf.endActiveAfterCleanup !== 0 || perf.endChildren !== 0) problems.push('perf batch did not clean up: ' + JSON.stringify(perf));
if (perf.maxActive > 100) problems.push('active effect count unexpectedly high: ' + perf.maxActive);
if (memAfter.base.geometries !== memAfter.after.geometries) problems.push('geometry leak after cycle: ' + JSON.stringify(memAfter));
const peakCalls = Math.max(sSlashes.render.calls, sZones.render.calls, sPillarWarn.render.calls, sLaserCharge.render.calls, sBlast.render.calls, sSweep1.render.calls, sSweep2.render.calls);
console.log(`PEAK DRAW CALLS (with scene + dummies): ${peakCalls}`);

await browser.close();

const shots = fs.readdirSync(OUT).filter((f) => f.startsWith('3d_fxcombat_')).sort();
console.log('SCREENSHOTS:', shots.join(', '));
if (errors.length) problems.push('console/page errors:\n' + errors.join('\n'));
if (problems.length) {
  console.error('PROBLEMS:\n - ' + problems.join('\n - '));
  process.exit(1);
}
console.log('ALL CHECKS PASSED — NO CONSOLE/PAGE ERRORS');
