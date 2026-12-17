// Visual + functional verification for src/three/fx_ultimates.js
// Usage: node tests/3d_fxult_test.mjs   (auto-starts its own Vite on :5218 if needed)
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const PORT = 5218;
const URL = process.env.FXULT_URL || `http://localhost:${PORT}/tests/3d_fxult_preview.html`;
const ROOT = process.cwd();
const OUT = path.join(ROOT, 'tests/out');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- own Vite server (port 5218) if needed ---------------------------------
let ownServer = null;
async function serverUp() { try { const r = await fetch(URL); return r.ok; } catch { return false; } }
if (!(await serverUp())) {
  ownServer = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--bypass-lock'], {
    cwd: ROOT, stdio: 'ignore', detached: true,
  });
  let up = false;
  for (let i = 0; i < 60; i++) { await sleep(250); if (await serverUp()) { up = true; break; } }
  if (!up) {
    try { process.kill(-ownServer.pid, 'SIGTERM'); } catch { /* ignore */ }
    throw new Error(`Could not start Vite on port ${PORT}`);
  }
}

const browser = await launch({ args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
const warnings = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text());
  else if (m.type() === 'warning') warnings.push('warn: ' + m.text());
});
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
await page.evaluate(() => { window.__fxult.state.auto = false; });

// ---- 1) Peak screenshots + renderer stats ----------------------------------
const captures = [
  { file: '3d_fxult_tiger.png', name: 'tiger', opts: { x: 1100, z: 700, angle: 0, life: 1.0, scale: 1 }, peak: 0.35 },
  { file: '3d_fxult_phoenix.png', name: 'phoenix', opts: { x: 1100, z: 640, angle: 0, life: 1.05 }, peak: 0.45 },
  { file: '3d_fxult_tsunami.png', name: 'tsunami', opts: { x: 1100, z: 520, angle: 0, len: 640, width: 300, life: 0.8, reverse: false }, peak: 0.4 },
  { file: '3d_fxult_lightning.png', name: 'lightning', opts: { x: 1100, z: 760, angle: 0, life: 0.42, delay: 0, seed: 3, color: 0xbff8ff }, peak: 0.12 },
];
const shotStats = {};
for (const c of captures) {
  const st = await page.evaluate(({ name, opts, peak }) => {
    const a = window.__fxult;
    a.state.auto = false;
    a.createFX(null);
    a.state.time = 0;
    a.render(); // warm up renderer info
    a.trigger(name, opts);
    a.step(1 / 120, 0);
    const frames = Math.max(1, Math.round(peak * 120));
    for (let i = 0; i < frames; i++) a.step(1 / 120, 1);
    a.render();
    return a.stats();
  }, c);
  shotStats[c.name] = st;
  const file = path.join(OUT, c.file);
  await page.locator('#c').screenshot({ path: file });
  console.log(`saved ${path.relative(ROOT, file)}  calls=${st.calls} tris=${st.triangles} points=${st.points} live=${st.live}`);
}

// ---- 2) Functional checks (lifecycle, delay, reverse, particles, dispose) --
const checks = await page.evaluate(() => {
  const a = window.__fxult;
  const res = {};
  const near = (v, e, tol = 1e-3) => Math.abs(v - e) <= tol;
  a.state.auto = false;

  // 2a) lifecycle + delayed lightning
  a.createFX(null); a.state.time = 0;
  const baseKeys = Object.keys(a.fx).length;
  const apiShape = ['tiger', 'phoenix', 'tsunami', 'lightning', 'update', 'dispose'].every((k) => typeof a.fx[k] === 'function');
  const base = a.baseChildren;
  const fT = a.trigger('tiger', { x: 900, z: 500, angle: 0, life: 0.5 });
  a.trigger('phoenix', { x: 1100, z: 520, angle: 0, life: 0.55 });
  a.trigger('tsunami', { x: 1300, z: 520, angle: 0, len: 480, width: 220, life: 0.6 });
  const fL = a.trigger('lightning', { x: 1500, z: 520, life: 0.42, delay: 0.1, seed: 2 });
  res.apiShape = apiShape;
  res.peakLive = a.fx.effects.length;
  res.triggerReturnsFx = !!(fT && fL && fT.root && fL.root);
  a.step(1 / 60, 4); // 0.0667s < 0.1 delay
  const hiddenBeforeDelay = fL.root.visible === false;
  let litAfterDelay = false;
  a.step(1 / 60, 6); // 0.1667s -> active 0.0667s after delay
  litAfterDelay = fL.root.visible === true && a.fx.effects.length === 4;
  let guard = 0;
  while (a.fx.effects.length && guard < 300) { a.step(1 / 30, 1); guard++; }
  a.render();
  res.lifecycle = {
    hiddenBeforeDelay, litAfterDelay, cleared: a.fx.effects.length === 0,
    sceneRestored: a.scene.children.length === base, secondsToClear: +(guard / 30).toFixed(2),
    remainingLive: a.fx.effects.length,
  };

  // 2b) reverse wave orientation & forward travel
  a.createFX(null); a.state.time = 0;
  a.trigger('tsunami', { x: 1100, z: 500, angle: 0.4, len: 640, width: 260, life: 0.8, reverse: false });
  a.trigger('tsunami', { x: 900, z: 500, angle: 0.4, len: 640, width: 260, life: 0.8, reverse: true });
  const [w1, w2] = a.fx.effects;
  const ry1 = w1.root.rotation.y, ry2 = w2.root.rotation.y;
  a.step(1 / 60, 20);
  const travelZ1 = w1.root.children[0].position.z, travelZ2 = w2.root.children[0].position.z;
  res.reverse = {
    forwardAngle: +ry1.toFixed(3), reverseAngle: +ry2.toFixed(3),
    diffPi: near(Math.abs(ry2 - ry1), Math.PI, 1e-4),
    forwardTravelZ: +travelZ1.toFixed(1), reverseTravelZ: +travelZ2.toFixed(1),
    bothAdvance: travelZ1 > 60 && travelZ2 > 60,
  };
  // let them finish cleanly
  for (let i = 0; i < 80 && a.fx.effects.length; i++) a.step(1 / 30, 1);
  res.reverse.cleared = a.fx.effects.length === 0;

  // 2c) optional particles: called with coords/options, throwing stub swallowed
  const calls = [];
  const stub = { burst: (x, y, z, o) => calls.push({ x, y, z, o }) };
  a.createFX(stub); a.state.time = 0;
  a.trigger('tiger', { x: 900, z: 520, life: 0.6 });
  a.trigger('phoenix', { x: 1050, z: 520, life: 0.6 });
  a.trigger('tsunami', { x: 1200, z: 520, life: 0.5, width: 200 });
  a.trigger('lightning', { x: 1350, z: 520, life: 0.42, seed: 4 });
  a.step(1 / 30, 18);
  const burstCount = calls.length;
  const burstValid = calls.every((c) => Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.z) && c.o && typeof c.o === 'object' && c.o.count > 0);
  for (let i = 0; i < 120 && a.fx.effects.length; i++) a.step(1 / 30, 1);
  res.particles = { burstCount, burstValid, cleared: a.fx.effects.length === 0 };

  let threw = false;
  try {
    a.createFX({ burst() { throw new Error('stub failure must be swallowed'); } });
    a.trigger('tiger', { x: 500, z: 500, life: 0.3 });
    a.step(1 / 60, 10);
    for (let i = 0; i < 40 && a.fx.effects.length; i++) a.step(1 / 30, 1);
  } catch (e) { threw = true; res.throwingStubMsg = String(e); }
  res.throwingStubSwallowed = !threw;

  // 2d) minimal / missing args, odd angles, non-default scale & negative values
  a.createFX(null); a.state.time = 0;
  let badArgsThrew = false;
  try {
    a.trigger('tiger', {});
    a.trigger('tiger', { x: 700, z: 500, angle: Math.PI / 2, life: 0.3, scale: 1.35 });
    a.trigger('tiger', { x: 1300, z: 500, angle: -Math.PI, life: 0.3, scale: 0.7 });
    a.trigger('phoenix', {});
    a.trigger('tsunami', {});
    a.trigger('tsunami', { x: 800, z: 560, angle: -0.6, len: 300, width: 180, life: 0.35, reverse: true });
    a.trigger('lightning', {});
    a.trigger('lightning', { x: 1600, z: 600, life: 0.3, delay: 0.02, seed: 9, color: 0xffe08a });
    a.step(1 / 60, 3);
    // verify transforms, opacities and point buffers stay finite while every variant is live
    a.scene.updateMatrixWorld(true);
    let nonFinite = 0;
    for (const fxe of a.fx.effects) fxe.root.traverse((o) => {
      if (o.isMesh || o.isSprite || o.isPoints) {
        for (const v of o.matrixWorld.elements) if (!Number.isFinite(v)) nonFinite++;
        if (o.material && !Number.isFinite(o.material.opacity)) nonFinite++;
        if (o.isPoints) for (const v of o.geometry.attributes.position.array) if (!Number.isFinite(v)) nonFinite++;
        if (o.isPoints) for (const v of o.geometry.attributes.color.array) if (!Number.isFinite(v)) nonFinite++;
      }
    });
    res.noNaN = nonFinite === 0;
    res.nonFiniteValues = nonFinite;
    res.oddArgsLiveCount = a.fx.effects.length;
    for (let i = 0; i < 100 && a.fx.effects.length; i++) a.step(1 / 30, 1);
  } catch (e) { badArgsThrew = true; res.badArgsMsg = String(e); }
  res.badArgs = { threw: badArgsThrew, cleared: a.fx.effects.length === 0 };

  // 2e) dispose mid-effect + use-after-dispose safety
  a.createFX(null); a.state.time = 0;
  const victim = a.fx;
  a.trigger('tiger', { x: 1000, z: 600, life: 1 });
  a.trigger('phoenix', { x: 1100, z: 600, life: 1 });
  a.trigger('tsunami', { x: 1200, z: 600, life: 1 });
  a.trigger('lightning', { x: 1100, z: 700, life: 0.5 });
  a.step(1 / 60, 5);
  victim.dispose();
  let afterThrew = false, after = null;
  try {
    victim.update(0.16, 1);
    victim.tiger({});
    victim.dispose();
    after = { live: victim.effects.length, children: a.scene.children.length, disposed: victim._disposed };
  } catch (e) { afterThrew = true; res.disposeMsg = String(e); }
  res.dispose = { afterThrew, base, ...after, sceneRestored: a.scene.children.length === base };

  // reset to clean FX for the perf run
  a.createFX(null);
  res.baseKeys = baseKeys;
  return res;
});
console.log('CHECKS:', JSON.stringify(checks, null, 2));

const failures = [];
if (!checks.apiShape) failures.push('missing API methods');
if (checks.peakLive !== 4) failures.push('expected 4 live effects, got ' + checks.peakLive);
if (!checks.triggerReturnsFx) failures.push('trigger did not return fx handle');
if (!checks.lifecycle.hiddenBeforeDelay) failures.push('lightning visible during delay');
if (!checks.lifecycle.litAfterDelay) failures.push('lightning not visible after delay');
if (!checks.lifecycle.cleared) failures.push('lifecycle effects did not self-clear');
if (!checks.lifecycle.sceneRestored) failures.push('scene not restored after lifecycle');
if (!checks.reverse.diffPi || !checks.reverse.bothAdvance || !checks.reverse.cleared) failures.push('reverse/orientation check failed');
if (!checks.particles.burstCount || !checks.particles.burstValid || !checks.particles.cleared) failures.push('particles hook check failed');
if (!checks.throwingStubSwallowed) failures.push('throwing particle stub was not swallowed');
if (checks.badArgs.threw || !checks.badArgs.cleared) failures.push('default/odd args check failed');
if (!checks.noNaN) failures.push('non-finite transform/opacity/buffer values: ' + checks.nonFiniteValues);
if (checks.oddArgsLiveCount < 6) failures.push('odd args effects missing: ' + checks.oddArgsLiveCount);
if (checks.dispose.afterThrew || !checks.dispose.sceneRestored || checks.dispose.live !== 0) failures.push('dispose check failed');

// ---- 3) simultaneous stress / perf + group screenshot ----------------------
const perf = await page.evaluate(() => {
  const a = window.__fxult;
  a.state.auto = false;
  a.createFX(null);
  a.state.time = 0;
  a.trigger('tiger', { x: 880, z: 620, angle: 0.18, life: 1.2 });
  a.trigger('phoenix', { x: 1140, z: 600, angle: -0.1, life: 1.2 });
  a.trigger('tsunami', { x: 1320, z: 500, angle: -0.28, len: 520, width: 250, life: 1.0 });
  a.trigger('lightning', { x: 1000, z: 780, seed: 5, life: 0.7 });
  a.render();
  const gl = a.renderer.getContext();
  let updateMs = 0, renderMs = 0, maxCalls = 0, maxTris = 0;
  const calls = [];
  for (let f = 0; f < 60; f++) {
    const t0 = performance.now();
    a.step(1 / 60, 1);
    const t1 = performance.now();
    a.render();
    gl.finish();
    const t2 = performance.now();
    updateMs += t1 - t0; renderMs += t2 - t1;
    const st = a.stats();
    calls.push(st.calls); if (st.calls > maxCalls) maxCalls = st.calls; if (st.triangles > maxTris) maxTris = st.triangles;
  }
  return {
    frames: 60,
    avgUpdateMs: +(updateMs / 60).toFixed(2),
    avgRenderMs: +(renderMs / 60).toFixed(2),
    avgCalls: +(calls.reduce((s, v) => s + v, 0) / calls.length).toFixed(1),
    maxCalls, maxTris,
    firstCalls: calls.slice(0, 6), lastCalls: calls.slice(-6),
  };
});
console.log('PERF (all 4 active, 60 frames, 1600x900, gl.finish):', JSON.stringify(perf));

// Extra look: all four live at once around 0.33s (not part of mandatory shots).
await page.evaluate(() => {
  const a = window.__fxult;
  a.createFX(null); a.state.time = 0;
  a.trigger('tiger', { x: 880, z: 620, angle: 0.18, life: 1.2 });
  a.trigger('phoenix', { x: 1140, z: 600, angle: -0.1, life: 1.2 });
  a.trigger('tsunami', { x: 1320, z: 500, angle: -0.28, len: 520, width: 250, life: 1.0 });
  a.trigger('lightning', { x: 1000, z: 780, seed: 5, life: 0.7 });
  for (let i = 0; i < 40; i++) a.step(1 / 120, 1);
  a.render();
});
const groupStats = await page.evaluate(() => window.__fxult.stats());
await page.locator('#c').screenshot({ path: path.join(OUT, '3d_fxult_all.png') });
console.log('saved tests/out/3d_fxult_all.png  calls=' + groupStats.calls + ' tris=' + groupStats.triangles + ' points=' + groupStats.points);

// Extra look: reverse tsunami + late tiger fade + lightning peak variant 1.
await page.evaluate(() => {
  const a = window.__fxult;
  a.createFX(null); a.state.time = 0;
  a.trigger('tsunami', { x: 1100, z: 900, angle: Math.PI, len: 640, width: 300, life: 0.8, reverse: false });
  a.trigger('tiger', { x: 1100, z: 690, life: 1.0, scale: 1 });
  for (let i = 0; i < 42; i++) a.step(1 / 120, 1);
  a.render();
});
await page.locator('#c').screenshot({ path: path.join(OUT, '3d_fxult_reverse_tiger.png') });
console.log('saved tests/out/3d_fxult_reverse_tiger.png');

// ---- report -----------------------------------------------------------------
console.log('SHOT STATS:', JSON.stringify(shotStats, null, 2));
if (warnings.length) console.log('WARNINGS (' + warnings.length + '):\n' + warnings.slice(0, 12).join('\n'));
await browser.close();
if (ownServer) { try { process.kill(-ownServer.pid, 'SIGTERM'); } catch { /* ignore */ } }
if (errors.length) {
  console.error('CONSOLE/PAGE ERRORS:\n' + errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log('NO CONSOLE/PAGE ERRORS');
}
if (failures.length) {
  console.error('CHECK FAILURES:\n' + failures.join('\n'));
  process.exitCode = 1;
} else {
  console.log('ALL CHECKS PASSED');
}
