// TIKUS BERDASI 3D — visual + perf verification.
// Requires Vite on port 5204: npx vite --port 5204 --strictPort --bypass-lock
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('tests/out');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'http://localhost:5204/tests/3d_tikus_preview.html';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });

// Warm-up load: lets Vite finish dependency pre-bundling / HMR reloads before we listen for errors.
await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.TP && window.TP.ready, null, { timeout: 30000 });
await page.waitForTimeout(300);

const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText || '')));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.TP && window.TP.ready, null, { timeout: 30000 });

const settle = async () => {
  await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
};
const shot = async (name) => {
  await settle();
  await page.screenshot({ path: path.join(OUT, name) });
};

// ---- API / behaviour guard (module import, rig shape, no root motion in update) ----
const guard = await page.evaluate(async () => {
  const mod = await import('/src/three/models_grunt_tikus.js');
  const { THREE } = await import('/src/three/kit.js');
  const out = { exportType: typeof mod.createTikus3D, checks: [] };
  const ok = (name, cond) => out.checks.push({ name, pass: !!cond });

  // draw call count for a single grunt, high + low LOD
  out.callsHigh = window.TP.countCalls(0, 'high');
  out.callsLow = window.TP.countCalls(1, 'low');
  out.callsV2 = window.TP.countCalls(2, 'high');

  // fresh rig behaviour
  const rig = mod.createTikus3D(0);
  ok('group is Group', rig.group instanceof THREE.Group);
  ok('update fn', typeof rig.update === 'function');
  ok('dispose fn', typeof rig.dispose === 'function');
  let shadow = null, bad = 0;
  rig.group.traverse((o) => {
    if (o.userData.isBlobShadow) shadow = o;
    if (o.isMesh) {
      const p = o.position, r = o.rotation, s = o.scale;
      if (![p.x, p.y, p.z, r.x, r.y, r.z, s.x, s.y, s.z].every(Number.isFinite)) bad++;
    }
  });
  ok('has blobShadow', !!shadow);
  ok('shadow scale 26x11', shadow && Math.abs(shadow.scale.x - 26) < 0.01 && Math.abs(shadow.scale.y - 11) < 0.01);
  ok('shadow y ~0.6', shadow && Math.abs(shadow.position.y - 0.6) < 0.05);
  ok('shadow opacity .32', shadow && Math.abs(shadow.material.opacity - 0.32) < 0.01);
  const box = new THREE.Box3().setFromObject(rig.group);
  out.height = +(box.max.y - box.min.y).toFixed(2);
  out.minY = +box.min.y.toFixed(2);
  ok('feet near 0', Math.abs(box.min.y) < 1.5);
  ok('height ~66', box.max.y > 60 && box.max.y < 72);

  // run all anims; root must never move/rotate
  const anims = ['idle', 'walk', 'windup', 'attack', 'hit', 'stagger', 'spawn'];
  let rootMoved = false, nonFinite = 0;
  for (const anim of anims) {
    for (let f = 0; f < 40; f++) {
      const t = anim === 'idle' || anim === 'walk' || anim === 'stagger' ? (f / 40) : (f % 20) / 20;
      rig.update({ anim, animT: t, state: 'x', variant: 0, hp: 10 }, f * 0.016, 1 / 60);
      if (rig.group.position.x !== 0 || rig.group.position.y !== 0 || rig.group.position.z !== 0 || rig.group.rotation.y !== 0) rootMoved = true;
      rig.group.traverse((o) => {
        if (o.isMesh && !(o.position.toArray().every(Number.isFinite) && o.rotation.toArray().slice(0, 3).every(Number.isFinite) && o.scale.toArray().every(Number.isFinite))) nonFinite++;
      });
    }
  }
  ok('update never moves root', !rootMoved);
  ok('no NaN transforms during anims', nonFinite === 0);
  ok('no NaN initial transforms', bad === 0);
  // thin dispose: removing one rig must not break another
  const rig2 = mod.createTikus3D(1);
  rig.dispose();
  rig2.update({ anim: 'idle', animT: 0 }, 1, 1 / 60);
  ok('dispose is instance-safe', rig2.group.parent === null && rig2.parts.shadow.material.opacity > 0);
  rig2.dispose();
  ok('double dispose safe', (rig.dispose(), true));
  return out;
});

// ---- Screenshots ----
await page.evaluate(() => window.TP.sceneLineup());
await shot('3d_tikus_lineup.png');

await page.evaluate(() => window.TP.sceneAnims('a'));
await shot('3d_tikus_anims_a.png');

await page.evaluate(() => window.TP.sceneAnims('b'));
await shot('3d_tikus_anims_b.png');

await page.evaluate(() => window.TP.sceneCloseup(0, 30, 'v0 · 3/4 front'));
await shot('3d_tikus_closeup_v0.png');

await page.evaluate(() => window.TP.sceneCloseup(1, -28, 'v1 · 3/4 front-left'));
await shot('3d_tikus_closeup_v1.png');

await page.evaluate(() => window.TP.sceneCloseup(2, 26, 'v2 · yellow tie + homburg'));
await shot('3d_tikus_closeup_v2.png');

// ---- Perf: 48 clones, ~2s rAF ----
const gl = await page.evaluate(() => window.TP.glInfo());
const perf48 = await page.evaluate(() => window.TP.runPerf(48, 2000));
await settle();
await page.screenshot({ path: path.join(OUT, '3d_tikus_perf48.png') });

// second run with low LOD for comparison (outlines skipped)
const perf48low = await page.evaluate(() => window.TP.runPerf(48, 1500, 'low'));

await browser.close();

console.log('GL:', JSON.stringify(gl));
console.log('GUARD:', JSON.stringify(guard, null, 1));
console.log('PERF 48 high-lod:', JSON.stringify(perf48));
console.log('PERF 48 low-lod :', JSON.stringify(perf48low));
console.log('SCREENSHOTS:', fs.readdirSync(OUT).filter((f) => f.startsWith('3d_tikus_')).sort().join(', '));

const failed = guard.checks.filter((c) => !c.pass);
if (failed.length) {
  console.error('GUARD FAILURES:', JSON.stringify(failed));
  process.exit(1);
}
if (errors.length) {
  console.error('CONSOLE/PAGE ERRORS:\n' + errors.join('\n'));
  process.exit(1);
}
console.log('NO CONSOLE ERRORS');
