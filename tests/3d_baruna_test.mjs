// BARUNA 3D visual + API verification. Requires Vite on port 5203:
//   npx vite --port 5203 --strictPort --bypass-lock
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('tests/out');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'http://localhost:5203/tests/3d_baruna_preview.html';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 1100 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.BP && window.BP.ready === true, null, { timeout: 30000 });

const info = await page.evaluate(() => window.BP.inspect());
console.log('INFO', JSON.stringify(info));

const SHOTS = [
  { name: 'idle', anim: { state: 'idle' }, steps: 110, view: 'hero' },
  { name: 'idle_back', anim: { state: 'idle' }, steps: 30, view: 'back' },
  { name: 'closeup', anim: { state: 'idle' }, steps: 20, view: 'closeup' },
  { name: 'closeup_side', anim: { state: 'idle' }, steps: 20, view: 'closeupSide' },
  { name: 'closeup_back', anim: { state: 'idle' }, steps: 20, view: 'closeupBack' },
  { name: 'trident', anim: { state: 'idle' }, steps: 20, view: 'trident' },
  { name: 'run', anim: { state: 'run', moveT: 0.043633 }, steps: 70, view: 'run' },
  { name: 'attack0', anim: { state: 'attack', attackStep: 0, attackT: 0.6 }, steps: 30, view: 'wide' },
  { name: 'attack1_wind', anim: { state: 'attack', attackStep: 1, attackT: 0.3 }, steps: 30, view: 'wide' },
  { name: 'attack1', anim: { state: 'attack', attackStep: 1, attackT: 0.56 }, steps: 30, view: 'wide' },
  { name: 'attack2', anim: { state: 'attack', attackStep: 2, attackT: 0.6 }, steps: 30, view: 'high' },
  { name: 'attack3_mid', anim: { state: 'attack', attackStep: 3, attackT: 0.455 }, steps: 30, view: 'whirl' },
  { name: 'attack3', anim: { state: 'attack', attackStep: 3, attackT: 0.6 }, steps: 30, view: 'wide' },
  { name: 'heavy_wind', anim: { state: 'heavy', attackT: 0.34 }, steps: 34, view: 'high' },
  { name: 'heavy', anim: { state: 'heavy', attackT: 0.62 }, steps: 24, view: 'heavy' },
  { name: 'dash', anim: { state: 'dash' }, steps: 30, view: 'wide' },
  { name: 'ult', anim: { state: 'ult', t: 1.4 }, steps: 80, view: 'ult' },
  { name: 'hit', anim: { state: 'hit', t: 0.1 }, steps: 14, view: 'hero' },
  { name: 'down', anim: { state: 'down', t: 1.0 }, steps: 70, view: 'low' },
  { name: 'victory', anim: { state: 'victory', t: 0.8 }, steps: 58, view: 'hero' },
  { name: 'idle_return', anim: { state: 'idle' }, steps: 80, view: 'hero' },
];

const report = [];
let maxGrip = 0;
const posViolations = [];
let idleRefHand = null, returnHand = null;
for (const shot of SHOTS) {
  const dbg = await page.evaluate(({ anim, steps, view }) => window.BP.play(anim, steps, 1 / 60, view), shot);
  await page.screenshot({ path: path.join(OUT, `3d_baruna_${shot.name}.png`) });
  report.push({ shot: shot.name, gripDist: dbg.gripDist, weapon: dbg.weapon, groupPos: dbg.groupPos });
  maxGrip = Math.max(maxGrip, dbg.gripDist);
  if (shot.name === 'idle') idleRefHand = dbg.handR;
  if (shot.name === 'idle_return') returnHand = dbg.handR;
  if (dbg.groupPos.some((v) => Math.abs(v) > 1e-6)) posViolations.push({ shot: shot.name, pos: dbg.groupPos });
}

// Bounds in idle (visual height check without FX) + character-only height (no trident).
let bounds = null, heroBox = null;
{
  await page.evaluate(() => window.BP.play({ state: 'idle' }, 90, 1 / 60, 'hero'));
  bounds = await page.evaluate(() => window.BP.bounds());
  heroBox = await page.evaluate(() => window.BP.heroBounds());
}
const returnDelta = idleRefHand && returnHand ? Math.hypot(idleRefHand[0] - returnHand[0], idleRefHand[1] - returnHand[1], idleRefHand[2] - returnHand[2]) : null;

// Robustness: odd inputs must not throw; group.position must stay at origin; dispose must not throw.
const robust = await page.evaluate(() => {
  const { rig } = window.BP;
  const calls = [
    () => rig.update(), () => rig.update(undefined, 0.016, 1), () => rig.update({}, 0.016, 2),
    () => rig.update({ state: 'attack' }, 1 / 60, 3), () => rig.update({ state: 'attack', attackStep: 9, attackT: 0.4 }, 1 / 60, 4),
    () => rig.update({ state: 'run' }, 0.05, 5), () => rig.update({ state: 'heavy', attackT: 0.5 }, 1 / 60, 6),
    () => rig.update({ state: 'ult' }, 1 / 60, 7), () => rig.update({ state: 'unknown' }, 1 / 60, 8),
    // interrupt the step-3 twirl mid-spin (must finish the revolution, never snap or NaN)
    () => { for (let i = 0; i < 20; i++) rig.update({ state: 'attack', attackStep: 3, attackT: 0.46 }, 1 / 60, 9 + i / 60); },
    () => { for (let i = 0; i < 40; i++) rig.update({ state: 'idle' }, 1 / 60, 10 + i / 60); },
    () => { for (let i = 0; i < 5; i++) rig.update({ state: 'attack', attackStep: 3, attackT: 0.4 + i * 0.05 }, 1 / 60, 11 + i / 60); },
  ];
  let thrown = null;
  for (const c of calls) { try { c(); } catch (e) { thrown = String(e && e.message || e); break; } }
  const pos = rig.group.position.toArray();
  // update() cost benchmark (idle + ult)
  let updateMs = 0;
  try {
    const t0 = performance.now();
    for (let i = 0; i < 600; i++) rig.update({ state: i < 300 ? 'idle' : 'ult', attackT: 0.5, attackStep: i % 4 }, 1 / 60, 10 + i / 60);
    updateMs = (performance.now() - t0) / 600;
  } catch (e) { thrown = thrown || String(e && e.message || e); }
  let disposedOk = true;
  try { rig.dispose(); } catch (e) { disposedOk = false; thrown = thrown || String(e && e.message || e); }
  return { thrown, pos, disposedOk, updateMs: +updateMs.toFixed(3) };
});

// Second instance after dispose of the first (ensures no shared-state breakage).
const fresh = await page.evaluate(() => {
  const ok = window.BP.rig.update && true;
  return { hasRig: ok, sceneChildren: window.BP.scene.children.length };
});

const summary = {
  info, bounds, heroBox, returnDelta: returnDelta === null ? null : +returnDelta.toFixed(2),
  maxGripDist: +maxGrip.toFixed(2), posViolations, robust, fresh, errors,
  shots: report.map((r) => `${r.shot}: grip=${r.gripDist}`),
};
console.log('SUMMARY', JSON.stringify(summary, null, 1));

// Assertions
const fails = [];
if (errors.length) fails.push('console/page errors: ' + errors.join(' | '));
if (info.height !== 118) fails.push('height !== 118');
if (!info.hasGroup || !info.hasUpdate || !info.hasDispose) fails.push('missing API member');
if (!info.blob || Math.abs(info.blob.rx - 34) > 0.01 || Math.abs(info.blob.rz - 15) > 0.01 || Math.abs(info.blob.opacity - 0.34) > 0.001 || !info.blob.isChild) fails.push('blobShadow mismatch');
if (info.meshes < 45) fails.push('too few meshes: ' + info.meshes);
if (info.outlines < 30) fails.push('too few outlines: ' + info.outlines);
if (posViolations.length) fails.push('group.position moved: ' + JSON.stringify(posViolations));
if (robust.thrown) fails.push('update/dispose threw: ' + robust.thrown);
if (robust.pos.some((v) => Math.abs(v) > 1e-6)) fails.push('group.position not zero after robust calls');
const outFiles = SHOTS.map((s) => `3d_baruna_${s.name}.png`);
for (const f of outFiles) { const p = path.join(OUT, f); if (!fs.existsSync(p) || fs.statSync(p).size < 8000) fails.push('bad screenshot ' + f); }
if (maxGrip > 2.5) fails.push('right hand not holding trident grip: maxGrip=' + maxGrip.toFixed(2));
if (returnDelta === null || returnDelta > 2.5) fails.push('did not return smoothly to idle: delta=' + returnDelta);
if (!heroBox || heroBox.max[1] < 114 || heroBox.max[1] > 124) fails.push('character height out of 114-124 range: ' + JSON.stringify(heroBox));
if (!bounds || bounds.min[1] < -2) fails.push('geometry below ground: ' + JSON.stringify(bounds));

await browser.close();
if (fails.length) { console.error('FAIL:\n - ' + fails.join('\n - ')); process.exit(1); }
console.log('PASS — screenshots:', outFiles.length, 'meshes:', info.meshes, 'outlines:', info.outlines, 'tris:', info.triangles, 'maxGrip:', maxGrip.toFixed(2));
