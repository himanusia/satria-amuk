// 3D WORLD 1 (PASAR REBUTAN) visual + API + perf verification.
// Requires Vite on port 5211: npx vite --port 5211 --strictPort --bypass-lock
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('tests/out');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'http://localhost:5211/tests/3d_world1_preview.html';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.W1 && typeof window.W1.stats === 'function', null, { timeout: 30000 });

// ---- API + perf report
const report = {};
for (const view of ['gameplay', 'overview', 'east']) {
  await page.evaluate((v) => { window.W1.pause(true); window.W1.setTime(3.2); window.W1.setView(v); window.W1.renderAt(3.2); }, view);
  await page.waitForTimeout(120);
  await page.locator('canvas').screenshot({ path: path.join(OUT, `3d_world1_${view}.png`) });
  if (view === 'gameplay') {
    const s = await page.evaluate(() => window.W1.stats());
    report.gameplay = s;
    report.api = s.api;
  } else if (view === 'overview') {
    const s = await page.evaluate(() => { window.W1.renderAt(3.2); const i = window.W1.renderer.info; return { calls: i.render.calls, triangles: i.render.triangles, points: i.render.points }; });
    report.overview = s;
  } else if (view === 'east') {
    const s = await page.evaluate(() => { window.W1.renderAt(3.2); const i = window.W1.renderer.info; return { calls: i.render.calls, triangles: i.render.triangles, points: i.render.points }; });
    report.east = s;
  }
}

// extra debug views (not required but useful for iteration)
for (const view of ['west', 'north', 'south']) {
  await page.evaluate((v) => { window.W1.setView(v); window.W1.renderAt(3.2); window.W1.renderer.render(window.W1.scene, window.W1.camera); }, view);
  await page.waitForTimeout(60);
  await page.locator('canvas').screenshot({ path: path.join(OUT, `3d_world1_${view}.png`) });
}

// animation smoke test: advance time, confirm no errors and objects actually move (fire light flicker)
const anim = await page.evaluate(() => {
  const W = window.W1;
  const lights = [];
  W.stage.group.traverse((o) => { if (o.isPointLight) lights.push(o); });
  W.stage.update(0.016, 0.0);
  const a = lights.slice(0, 4).map((l) => +l.intensity.toFixed(3));
  W.stage.update(0.016, 0.37);
  const b = lights.slice(0, 4).map((l) => +l.intensity.toFixed(3));
  const changed = a.some((v, i) => Math.abs(v - b[i]) > 0.01);
  return { fireLights: lights.length, a, b, changed };
});

// dispose smoke test (must remove group from scene without throwing) — run last
const dispose = await page.evaluate(() => {
  const W = window.W1;
  const before = W.scene.children.length;
  W.stage.dispose();
  const after = W.scene.children.length;
  return { before, after, removed: after === before - 1 };
});

await browser.close();

console.log('API:', JSON.stringify(report.api, null, 1));
console.log('GAMEPLAY:', JSON.stringify({ calls: report.gameplay.calls, triangles: report.gameplay.triangles, points: report.gameplay.points, updateMs: report.gameplay.updateMs, debug: report.gameplay.debug }));
console.log('OVERVIEW:', JSON.stringify(report.overview));
console.log('EAST:', JSON.stringify(report.east));
console.log('ANIM:', JSON.stringify(anim));
console.log('DISPOSE:', JSON.stringify(dispose));
const shots = fs.readdirSync(OUT).filter((f) => f.startsWith('3d_world1_')).sort();
console.log('SCREENSHOTS:', shots.join(', '));

const fail = [];
if (errors.length) fail.push('console/page errors:\n' + errors.join('\n'));
if (!report.api.groupInScene) fail.push('group not added to scene');
if (report.api.keys.sort().join(',') !== 'background,dispose,fog,group,update') fail.push('API keys mismatch: ' + report.api.keys.join(','));
if (report.api.fog.color !== 0x6b2f1c || report.api.fog.near !== 2200 || report.api.fog.far !== 3900) fail.push('fog mismatch');
if (report.api.background !== 0x3a1a12) fail.push('background mismatch');
if (report.gameplay.calls >= 350) fail.push('too many draw calls: ' + report.gameplay.calls);
if (report.gameplay.updateMs > 2) fail.push('update too slow: ' + report.gameplay.updateMs + 'ms');
if (!anim.changed) fail.push('fire lights not flickering');
if (!dispose.removed) fail.push('dispose did not remove group');
if (fail.length) { console.error('FAIL:\n' + fail.join('\n')); process.exit(1); }
console.log('ALL CHECKS PASSED');
