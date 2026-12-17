// 3D IMPACT FRAMES verification: API/lifecycle selftest + visual frames + perf + cleanup.
// Requires Vite on port 5226: E2E=1 npx vite --port 5226 --strictPort --bypass-lock
import { launch } from './browser.mjs';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('tests/out');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'http://localhost:5226/tests/3d_impact_preview.html';

const problems = [];
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + (e.stack || e.message)));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.ImpactPreview && window.ImpactPreview.ready === true, null, { timeout: 30000 });

const shot = async (name) => { await page.locator('#c').screenshot({ path: path.join(OUT, name) }); };
const logStats = (label, s) => {
  console.log(`[${label}] t=${s.clock} active=${s.active} fx=${JSON.stringify(s.fx)} calls=${s.render.calls} tris=${s.render.triangles} mem=${s.memory.geometries}g/${s.memory.textures}t`);
};

// --- 0) Headless / SSR guard: module must import + construct without DOM or WebGL.
let ssrOk = false;
try {
  const ssrOut = execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { ImpactFrames3D } from './src/three/impact_frames.js';
    const fx = new ImpactFrames3D(null);
    fx.hit({ x: 1, z: 2 }); fx.kill({ x: 1, z: 2 }); fx.switchBurst({ x: 1, z: 2 });
    fx.update(0.05, 0.05); fx.update(0.5, 0.55); fx.dispose();
    console.log('ssr ok active=' + fx.activeCount);
  `], { cwd: process.cwd(), encoding: 'utf8' });
  ssrOk = /ssr ok active=0/.test(ssrOut);
  console.log('SSR:', ssrOut.trim());
} catch (e) {
  problems.push('SSR/no-DOM construct failed: ' + (e.message || e));
}
if (!ssrOk) problems.push('SSR guard check failed');

// --- 1) API + pooling + lifecycle selftest (isolated scenes, no render needed)
const selftest = await page.evaluate(() => window.ImpactPreview.apiSelfTest());
console.log(`SELFTEST: ${selftest.ok ? 'PASS' : 'FAIL'} (${selftest.checks.filter((c) => c.ok).length}/${selftest.checks.length} checks)`);
for (const c of selftest.checks) if (!c.ok) console.log('  FAILED CHECK:', c.name, JSON.stringify(c.info));
if (!selftest.ok) problems.push('selftest failed: ' + JSON.stringify(selftest.checks.filter((c) => !c.ok)));

// --- 2) Warm-up one full cycle so lazy module textures + bright floor upload, then reset to a clean manager.
const warmInfo = await page.evaluate(() => {
  const P = window.ImpactPreview;
  P.reset();
  P.fx.hit({ x: 1100, y: 70, z: 815, crit: true });
  P.fx.kill({ x: 810, z: 855 });
  P.fx.switchBurst({ x: 1390, z: 870 });
  P.advance(0.06);
  P.advance(0.6);
  const words = P.warmAtlas(); // uploads bright arena floor + every word atlas texture
  P.reset();
  return { words };
});
console.log('WARMUP:', JSON.stringify(warmInfo));
if (warmInfo.words !== 9) problems.push('expected 9 warmed word textures, got ' + warmInfo.words);
const baseline = await page.evaluate(() => { window.ImpactPreview.render(); return window.ImpactPreview.stats(); });
logStats('baseline (fresh manager, after warm-up)', baseline);

// --- 3) Shot 1: hits (normal gold / crit gold / heavy orange)
const sHits = await page.evaluate(() => window.ImpactPreview.shotHits());
logStats('shot1 hits peak', sHits);
await shot('3d_impact_01_hits.png');
if (sHits.fx.impacts !== 3) problems.push(`shot1 expected 3 impacts, got ${sHits.fx.impacts}`);
if (sHits.fx.speedlines < 2) problems.push(`shot1 expected >=2 speedline sprites (crit+heavy), got ${sHits.fx.speedlines}`);
if (sHits.render.calls <= baseline.render.calls) problems.push(`shot1 draw calls did not rise: ${sHits.render.calls} vs ${baseline.render.calls}`);

// --- 4) Shot 2: kills + comic word
const sKills = await page.evaluate(() => window.ImpactPreview.shotKills());
logStats('shot2 kills+word', sKills);
await shot('3d_impact_02_kills_words.png');
if (sKills.fx.words < 1) problems.push(`shot2 expected a comic word visible, got words=${sKills.fx.words} (wordFound=${sKills.wordFound})`);
if (sKills.fx.impacts < 2) problems.push(`shot2 expected multiple impacts, got ${sKills.fx.impacts}`);
if (sKills.wordFound < 0) problems.push('shot2 kill loop never rolled a word in 10 tries');

// --- 5) Shot 3: hero-switch ring burst + "GANTI!" (or "BAM!")
const sSwitch = await page.evaluate(() => window.ImpactPreview.shotSwitch());
logStats('shot3 switch burst', sSwitch);
await shot('3d_impact_03_switch_burst.png');
if (sSwitch.fx.switches !== 1) problems.push(`shot3 expected 1 switch ring, got ${sSwitch.fx.switches}`);
if (sSwitch.fx.words !== 1) problems.push(`shot3 expected forced switch word, got words=${sSwitch.fx.words}`);
if (sSwitch.fx.speedlines < 2) problems.push(`shot3 expected 2 switch speedlines, got ${sSwitch.fx.speedlines}`);

// --- 6) Shot 4: readability on a bright orange/gold arena
const sBright = await page.evaluate(() => window.ImpactPreview.shotBright());
logStats('shot4 bright arena', sBright);
await shot('3d_impact_04_bright_arena.png');
if (sBright.fx.words < 1) problems.push(`shot4 expected a word on bright backdrop, got words=${sBright.fx.words} (wordFound=${sBright.wordFound})`);
if (sBright.fx.impacts < 2) problems.push(`shot4 expected multiple impacts, got ${sBright.fx.impacts}`);

// --- 7) Cleared state + memory check
await page.evaluate(() => { const P = window.ImpactPreview; P.setBright(false); P.advance(0.6); });
const cleared = await page.evaluate(() => window.ImpactPreview.stats());
logStats('cleared (+0.6s)', cleared);
if (cleared.active !== 0 || cleared.fx.active !== 0) problems.push('not cleared after 0.6s: ' + JSON.stringify(cleared.fx));
if (cleared.fx.impacts || cleared.fx.words || cleared.fx.speedlines || cleared.fx.switches) problems.push('pool counters not zero: ' + JSON.stringify(cleared.fx));
if (cleared.render.calls > baseline.render.calls) problems.push(`hidden sprites still drawing? calls=${cleared.render.calls} baseline=${baseline.render.calls}`);
if (cleared.memory.geometries !== baseline.memory.geometries) problems.push(`geometry leak: baseline ${baseline.memory.geometries}, after ${cleared.memory.geometries}`);
if (cleared.memory.textures !== baseline.memory.textures) problems.push(`texture leak: baseline ${baseline.memory.textures}, after ${cleared.memory.textures}`);

// --- 8) Perf: update cost with ~30+ active sprites
const perf = await page.evaluate(() => window.ImpactPreview.perfBusy(300));
console.log('PERF:', JSON.stringify(perf));
if (!(perf.avgUpdateMs < 0.1)) problems.push(`update too slow: avg ${perf.avgUpdateMs}ms (target <0.1ms with 30 active)`);
if (!(perf.avgActive >= 30)) problems.push(`perf batch did not sustain >=30 active slots: avgActive=${perf.avgActive}`);
if (perf.endActiveAfterCleanup !== 0) problems.push('perf batch did not release all slots: ' + perf.endActiveAfterCleanup);
if (perf.endChildren !== 78) problems.push('perf cleanup child count changed: ' + perf.endChildren);

// --- 9) Reset cycle memory stability
const memAfter = await page.evaluate(() => {
  const P = window.ImpactPreview;
  P.reset();
  const base = P.stats().memory;
  P.fx.hit({ x: 1100, y: 70, z: 815, crit: true });
  P.fx.kill({ x: 810, z: 855 });
  P.fx.switchBurst({ x: 1390, z: 870 });
  P.advance(0.6);
  P.reset();
  return { base, after: P.stats().memory };
});
console.log('MEMORY cycle:', JSON.stringify(memAfter));
if (memAfter.base.geometries !== memAfter.after.geometries || memAfter.base.textures !== memAfter.after.textures) {
  problems.push('memory grew across reset cycle: ' + JSON.stringify(memAfter));
}

await browser.close();

const shots = fs.readdirSync(OUT).filter((f) => f.startsWith('3d_impact_')).sort();
console.log('SCREENSHOTS:', shots.join(', '));
if (shots.length < 3) problems.push('expected at least 3 screenshots, found ' + shots.length);
if (errors.length) problems.push('console/page errors:\n' + errors.join('\n'));
if (problems.length) {
  console.error('PROBLEMS:\n - ' + problems.join('\n - '));
  process.exit(1);
}
console.log('ALL CHECKS PASSED — NO CONSOLE/PAGE ERRORS');
