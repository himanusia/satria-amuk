// 3D title-screen environment verification. Requires Vite on port 5214:
//   npx vite --port 5214 --strictPort --bypass-lock
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('tests/out');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'http://localhost:5214/tests/3d_title_preview.html';

const browser = await launch({ args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.TS && window.TS.built && window.TS.renderer, null, { timeout: 30000 });

const fail = [];
const check = (cond, msg) => { if (!cond) fail.push(msg); };

// ---- API shape guard ----
const api = await page.evaluate(() => {
  const b = window.TS.built;
  const cam = window.TS.camera;
  return {
    keys: Object.keys(b).sort(),
    fov: b.camera.fov,
    camPos: b.camera.position.slice(),
    camLook: b.camera.lookAt.slice(),
    fog: b.fog,
    background: b.background,
    slots: b.heroSlots,
    heroCount: Object.keys(b.heroSlots).length,
    types: { group: b.group?.isGroup === true, update: typeof b.update, dispose: typeof b.dispose },
    inScene: b.group.parent === window.TS.scene,
    camFovMatches: cam.fov === b.camera.fov,
    sceneFog: { near: window.TS.scene.fog.near, far: window.TS.scene.fog.far },
    exposure: window.TS.renderer.toneMappingExposure,
    backgroundMatches: window.TS.scene.background.getHex() === b.background,
  };
});
check(api.types.group && api.types.update === 'function' && api.types.dispose === 'function', 'missing group/update/dispose');
check(api.inScene, 'group not added to scene');
check(api.fov === 40, 'camera.fov != 40');
check(api.fog.near === 900 && api.fog.far === 3200, 'fog near/far mismatch');
check(api.background === 0x0d0a12, 'background mismatch');
check(api.heroCount === 3 && api.slots.lodaya && api.slots.kenari && api.slots.baruna, 'heroSlots missing entries');
for (const k of ['lodaya', 'kenari', 'baruna']) {
  const s = api.slots[k];
  check(Array.isArray(s.pos) && s.pos.length === 3 && typeof s.rotY === 'number' && typeof s.scale === 'number', `heroSlot ${k} malformed`);
}

// ---- 1440x900: dummies + clean + projection + perf ----
await page.evaluate(() => { window.TS.pause = true; window.TS.resize(1440, 900); window.TS.renderAt(2.6, true); });
await page.waitForTimeout(120);
await page.locator('#c').screenshot({ path: path.join(OUT, '3d_title_preview.png') });
const info1440 = await page.evaluate(() => window.TS.info());
const proj1440 = await page.evaluate(() => window.TS.project());

await page.evaluate(() => { window.TS.renderAt(2.6, false); });
await page.waitForTimeout(80);
await page.locator('#c').screenshot({ path: path.join(OUT, '3d_title_clean.png') });

const perf = await page.evaluate(() => window.TS.perf(800, 30));
const infoClean = await page.evaluate(() => window.TS.info());

// lightning accent frame (flash #2 starts at t=5.35, peak around k=0.42)
await page.evaluate(() => { window.TS.resize(1440, 900); window.TS.renderAt(5.35 + 0.4 * 0.42, true); });
await page.waitForTimeout(80);
await page.locator('#c').screenshot({ path: path.join(OUT, '3d_title_flash.png') });

// ---- 1280x720 projection check (same 16:9 aspect family as 1080p) ----
await page.evaluate(() => { window.TS.resize(1280, 720); window.TS.renderAt(2.6, true); });
await page.waitForTimeout(80);
await page.locator('#c').screenshot({ path: path.join(OUT, '3d_title_720.png') });
const proj1280 = await page.evaluate(() => window.TS.project());

// ---- 1920x1080 ----
await page.setViewportSize({ width: 1920, height: 1080 });
await page.evaluate(() => { window.TS.resize(1920, 1080); window.TS.renderAt(2.6, true); });
await page.waitForTimeout(120);
await page.locator('#c').screenshot({ path: path.join(OUT, '3d_title_1080.png') });
const proj1920 = await page.evaluate(() => window.TS.project());

// ---- composition assertions (1440x900 & 1280x720) ----
for (const [label, p] of [['1440x900', proj1440], ['1280x720', proj1280], ['1920x1080', proj1920]]) {
  for (const k of ['lodaya', 'kenari', 'baruna']) {
    const h = p.heroes[k];
    check(h.mid[0] > 0.56 && h.mid[0] < 0.92, `${label}: ${k} mid x out of right-side zone (${h.mid[0]})`);
    check(h.head[1] > 0.18 && h.head[1] < 0.48, `${label}: ${k} head y unexpected (${h.head[1]})`);
    check(h.feet[1] > 0.72 && h.feet[1] < 0.87, `${label}: ${k} feet y unexpected (${h.feet[1]})`);
    check(h.heightFrac > 0.42 && h.heightFrac < 0.56, `${label}: ${k} height fraction ${h.heightFrac} not ~45-55%`);
  }
  check(p.env.towerTop[1] > 0.02 && p.env.towerTop[1] < 0.16, `${label}: tower top not near top of frame (${p.env.towerTop[1]})`);
  check(p.env.towerTop[0] > 0.56 && p.env.towerTop[0] < 0.76, `${label}: tower not right-of-centre (${p.env.towerTop[0]})`);
  check(p.env.sunBottom[1] < 0.66 && p.env.sunTop[1] > 0.12, `${label}: sun vertical placement odd (${p.env.sunTop[1]}..${p.env.sunBottom[1]})`);
}

// ---- animation sanity: update changes camera & animates, and different times render ----
const animDiff = await page.evaluate(() => {
  const b = window.TS.built;
  b.update(0.016, 0.0); const p0 = b.camera.position.slice();
  b.update(0.016, 3.0); const p3 = b.camera.position.slice();
  const drift = Math.hypot(p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2]);
  window.TS.renderAt(0.0, true);
  window.TS.renderAt(7.2, true);
  return { drift: +drift.toFixed(3), calls: window.TS.info().calls };
});
check(animDiff.drift > 0.5 && animDiff.drift < 30, `camera drift unexpected: ${animDiff.drift}`);

// ---- dispose + rebuild re-entrancy ----
const disposeInfo = await page.evaluate(async () => {
  const b = window.TS.built;
  const g = b.group;
  const before = window.TS.scene.children.length;
  b.dispose();
  const after = window.TS.scene.children.length;
  const mod = await import('/src/three/title_scene.js');
  const s2 = new window.TS.scene.constructor();
  const b2 = mod.buildTitleScene(s2);
  let ok = false;
  try { b2.update(0.016, 1.0); ok = b2.group.parent === s2; } finally { b2.dispose(); }
  return { removed: g.parent === null, before, after, rebuiltOk: ok, s2ChildrenAfter: s2.children.length };
});
check(disposeInfo.removed && disposeInfo.after === disposeInfo.before - 1, 'dispose did not remove group from scene');
check(disposeInfo.rebuiltOk && disposeInfo.s2ChildrenAfter === 0, 'rebuild/dispose not clean');

// refresh the live preview back to the canonical still before closing? (not needed, page closes)
await browser.close();

const fmtProj = (p) => Object.fromEntries(Object.entries(p.heroes).map(([k, v]) => [k, { mid: v.mid, head: v.head, feet: v.feet, hFrac: v.heightFrac }]));
console.log('API:', JSON.stringify({ keys: api.keys, fov: api.fov, camPos: api.camPos, camLook: api.camLook, fog: api.fog, bg: '0x' + api.background.toString(16), slots: api.slots, exposure: api.exposure }));
console.log('PROJECTION 1440x900:', JSON.stringify({ heroes: fmtProj(proj1440), env: proj1440.env }));
console.log('PROJECTION 1280x720:', JSON.stringify({ heroes: fmtProj(proj1280), env: proj1280.env }));
console.log('PROJECTION 1920x1080:', JSON.stringify({ heroes: fmtProj(proj1920), env: proj1920.env }));
console.log('RENDER 1440x900 (with dummies):', JSON.stringify(info1440));
console.log('RENDER 1440x900 (clean):', JSON.stringify(infoClean));
console.log('PERF:', JSON.stringify(perf));
console.log('DISPOSE:', JSON.stringify(disposeInfo));
console.log('SCREENSHOTS:', fs.readdirSync(OUT).filter((f) => f.startsWith('3d_title_')).sort().join(', '));

if (errors.length) {
  console.error('CONSOLE/PAGE ERRORS:\n' + errors.join('\n'));
  process.exit(1);
}
if (fail.length) {
  console.error('ASSERTION FAILURES:\n - ' + fail.join('\n - '));
  process.exit(1);
}
console.log('NO CONSOLE ERRORS; ALL ASSERTIONS PASSED');
