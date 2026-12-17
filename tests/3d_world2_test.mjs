// 3D WORLD2 — DERMAGA LINTAH visual + perf verification.
// Requires Vite on port 5212: npx vite --port 5212 --strictPort --bypass-lock
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('tests/out');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'http://localhost:5212/tests/3d_world2_preview.html';

const browser = await launch({ args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__stage && window.__stage.ready, null, { timeout: 30000 });

// ---- API guards ----
const api = await page.evaluate(() => {
  const s = window.__stage.stage;
  return {
    ...window.__stage.api(),
    fog: s.fog,
    background: s.background,
    updateType: typeof s.update,
    disposeType: typeof s.dispose,
    groupIsObject3D: !!(s.group && s.group.isObject3D),
    setSize: [window.__stage.renderer.domElement.width, window.__stage.renderer.domElement.height],
    exposure: window.__stage.renderer.toneMappingExposure,
  };
});
console.log('API:', JSON.stringify(api));
const fails = [];
if (api.keys.join(',') !== 'background,dispose,fog,group,update') fails.push('unexpected API keys: ' + api.keys.join(','));
if (api.fog.color !== 0x0b2233 || api.fog.near !== 1900 || api.fog.far !== 3600) fails.push('fog mismatch');
if (api.background !== 0x05131f) fails.push('background mismatch');
if (!api.isInScene) fails.push('group not added to scene');
if (api.updateType !== 'function' || api.disposeType !== 'function') fails.push('update/dispose missing');

// ---- Screenshots: gameplay / overview / east ----
const shots = [
  ['gameplay', 3.4, '3d_world2_gameplay.png'],
  ['overview', 3.4, '3d_world2_overview.png'],
  ['east', 3.4, '3d_world2_east.png'],
];
const infos = {};
for (const [view, time, file] of shots) {
  await page.evaluate(({ view, time }) => { window.__stage.show(view, time); }, { view, time });
  await page.waitForTimeout(80);
  infos[view] = await page.evaluate(() => window.__stage.info());
  await page.locator('#c').screenshot({ path: path.join(OUT, file) });
}

// ---- Extra diagnostic frames: lightning flash, west sea/tugboat, south border ----
await page.evaluate(() => { window.__stage.show('gameplay', 5.96); });
await page.waitForTimeout(60);
await page.locator('#c').screenshot({ path: path.join(OUT, '3d_world2_gameplay_flash.png') });
for (const [view, file] of [['west', '3d_world2_west.png'], ['south', '3d_world2_south.png'], ['boat', '3d_world2_boat.png']]) {
  await page.evaluate(({ view }) => { window.__stage.show(view, 3.4); }, { view });
  await page.waitForTimeout(60);
  await page.locator('#c').screenshot({ path: path.join(OUT, file) });
}

// ---- update() determinism / animation check: rain lines must move, water offset must change ----
const anim = await page.evaluate(() => {
  const { stage, scene } = window.__stage;
  const rain = scene.getObjectByProperty('type', 'LineSegments');
  const before = Array.from(rain.geometry.attributes.position.array.slice(0, 30));
  stage.update(0.05, 1.0);
  const at1 = Array.from(rain.geometry.attributes.position.array.slice(0, 30));
  let moved = 0; for (let i = 0; i < before.length; i++) if (before[i] !== at1[i]) moved++;
  return { moved, hasRain: !!rain };
});
console.log('ANIM:', JSON.stringify(anim));
if (!anim.hasRain || anim.moved === 0) fails.push('rain not animating');

// ---- lightning pulse must affect scene background/fog & light and restore ----
const flashCheck = await page.evaluate(() => {
  const { stage, scene } = window.__stage;
  stage.update(1 / 60, 3.4);
  const calm = { bg: scene.background.getHexString(), fog: scene.fog.color.getHexString() };
  stage.update(1 / 60, 5.95);
  const peak = { bg: scene.background.getHexString(), fog: scene.fog.color.getHexString() };
  stage.update(1 / 60, 3.4);
  const calm2 = { bg: scene.background.getHexString(), fog: scene.fog.color.getHexString() };
  return { calm, peak, calm2 };
});
console.log('FLASH:', JSON.stringify(flashCheck));
if (flashCheck.calm.bg === flashCheck.peak.bg) fails.push('lightning flash did not change background');
if (flashCheck.calm.bg !== flashCheck.calm2.bg) fails.push('background did not restore after flash');

// ---- update-only CPU cost ----
const upd = await page.evaluate(() => {
  window.__stage.show('gameplay', 3.4);
  const a = window.__stage.perfUpdate(800);
  const b = window.__stage.perfUpdate(800);
  return Math.min(a, b);
});

// ---- Render cost (gameplay view, 1440x900, best of 3) ----
const renderPerf = await page.evaluate(() => {
  window.__stage.show('gameplay', 3.4);
  let sub = 1e9, flu = 1e9;
  for (let r = 0; r < 3; r++) {
    sub = Math.min(sub, window.__stage.perfRender(45, false));
    flu = Math.min(flu, window.__stage.perfRender(20, true));
  }
  window.__stage.show('gameplay', 3.4);
  return { submit: sub, flushed: flu, info: window.__stage.info() };
});

// ---- dispose() must clean the group & be idempotent ----
const disp = await page.evaluate(() => {
  const { stage, scene, renderer } = window.__stage;
  const before = scene.children.includes(stage.group);
  stage.dispose();
  stage.dispose();
  stage.update(0.016, 1);
  renderer.render(scene, window.__stage.camera);
  return { before, after: scene.children.includes(stage.group), children: stage.group.children.length };
});
console.log('DISPOSE:', JSON.stringify(disp));
if (!disp.before || disp.after) fails.push('dispose did not remove group from scene');

await browser.close();

console.log('DRAW CALLS / TRIS (per view):');
for (const [view] of shots) console.log(`  ${view}: calls=${infos[view].calls} tris=${infos[view].triangles} geometries=${infos[view].geometries} textures=${infos[view].textures}`);
console.log(`UPDATE COST (CPU only): ${upd.toFixed(3)} ms/frame`);
console.log(`RENDER COST (gameplay, 1440x900, shadowMap on): submit=${renderPerf.submit.toFixed(2)} ms/frame, flushed=${renderPerf.flushed.toFixed(2)} ms/frame`);
console.log('SCREENSHOTS: 3d_world2_gameplay.png, 3d_world2_overview.png, 3d_world2_east.png, 3d_world2_gameplay_flash.png');
if (errors.length) {
  console.error('CONSOLE/PAGE ERRORS:\n' + errors.join('\n'));
  process.exit(1);
}
if (fails.length) {
  console.error('ASSERTION FAILURES:\n' + fails.join('\n'));
  process.exit(1);
}
console.log('NO CONSOLE ERRORS — OK');
