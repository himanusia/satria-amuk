// 3D OKNUM PERISAI — preview screenshots + perf + API assertions.
// Usage: node tests/3d_perisai_test.mjs  (expects Vite on :5206)
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';

const URL = process.env.PREVIEW_URL || 'http://localhost:5206/tests/3d_perisai_preview.html';
const OUT = path.resolve('tests/out');
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, cond, detail = '') => {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 760 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const consoleErrors = [];
const pageErrors = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (err) => pageErrors.push(String(err && err.stack || err)));

await page.goto(URL, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ready === true, null, { timeout: 20000 });

// ---------------------------------------------------------------------------
// 1. Structural / API assertions
// ---------------------------------------------------------------------------
const stats = await page.evaluate(() => {
  const PP = window.PP;
  const out = {};
  for (let v = 0; v < 3; v++) {
    out['v' + v] = PP.meshCount(v);
    out['v' + v + '_low'] = PP.meshCount(v, { lod: 'low' });
  }
  // API + group immutability contract
  const a = PP.actors[0];
  const before = { x: a.rig.group.position.x, y: a.rig.group.position.y, z: a.rig.group.position.z, ry: a.rig.group.rotation.y };
  const api = {
    group: !!a.rig.group && a.rig.group.isGroup,
    update: typeof a.rig.update,
    dispose: typeof a.rig.dispose,
    shadow: (() => { let s = null; a.rig.group.traverse((o) => { if (o.userData && o.userData.isBlobShadow) s = o; }); return s ? { rx: +s.scale.x.toFixed(2), rz: +s.scale.y.toFixed(2), y: +s.position.y.toFixed(2), op: +s.material.opacity.toFixed(2) } : null; })(),
  };
  // exercise every anim through the live rig + verify group stays put
  for (const anim of ['idle', 'walk', 'windup', 'attack', 'hit', 'stagger', 'spawn']) {
    for (let i = 0; i < 40; i++) a.rig.update({ anim, animT: i / 40, state: anim, variant: 0 }, i / 60, 1 / 60);
  }
  const after = { x: a.rig.group.position.x, y: a.rig.group.position.y, z: a.rig.group.position.z, ry: a.rig.group.rotation.y };
  api.groupUnchanged = JSON.stringify(before) === JSON.stringify(after);
  out.api = api;
  // LOD comparison
  const rLow = window.PP ? null : null;
  return out;
});
console.log('stats:', JSON.stringify(stats, null, 1).replace(/\n\s*/g, ' '));
check('meshes per grunt 12..20 (incl. outlines)', stats.v0.meshes >= 12 && stats.v0.meshes <= 20, `v0=${stats.v0.meshes} (outlines ${stats.v0.outlines})`);
check('variants share same mesh budget', stats.v1.meshes === stats.v0.meshes && stats.v2.meshes === stats.v0.meshes);
check('LOD low skips outlines', stats.v0_low.meshes < stats.v0.meshes && stats.v0_low.outlines === 0, `normal=${stats.v0.meshes} low=${stats.v0_low.meshes}`);
check('API shape {group, update, dispose}', stats.api.group && stats.api.update === 'function' && stats.api.dispose === 'function');
check('own blobShadow rx~34 rz~14 op .34 y~.7', stats.api.shadow && Math.abs(stats.api.shadow.rx - 34) < 0.1 && Math.abs(stats.api.shadow.rz - 14) < 0.1 && stats.api.shadow.op === 0.34 && Math.abs(stats.api.shadow.y - 0.7) < 0.05, JSON.stringify(stats.api.shadow));
check('group.position / rotation.y never touched by update', stats.api.groupUnchanged);

// ---------------------------------------------------------------------------
// 2. Lineup screenshot (3 variants, idle)
// ---------------------------------------------------------------------------
await page.evaluate(() => {
  const PP = window.PP;
  PP.clear();
  PP.add({ variant: 0, anim: 'idle', x: -88, label: '<b>V0</b> · peci emas + dasi emas' });
  PP.add({ variant: 1, anim: 'idle', x: 0, label: '<b>V1</b> · rambut slick + suit navy' });
  PP.add({ variant: 2, anim: 'idle', x: 88, label: '<b>V2</b> · peci merah + dasi merah' });
  PP.setCamera(0, 62, 316, 6, 44, 0, 28);
  PP.settle(120);
  PP.render();
});
await sleep(120);
await page.screenshot({ path: path.join(OUT, '3d_perisai_lineup.png') });
console.log('shot: 3d_perisai_lineup.png');

// ---------------------------------------------------------------------------
// 3. Close-up screenshot (v0, 3/4 angle, idle ready stance)
// ---------------------------------------------------------------------------
await page.evaluate(() => {
  const PP = window.PP;
  PP.clear();
  PP.add({ variant: 0, anim: 'idle', x: 0 });
  PP.setCamera(-52, 58, 172, 6, 45, 12, 28);
  PP.settle(120);
  PP.render();
});
await sleep(100);
await page.screenshot({ path: path.join(OUT, '3d_perisai_closeup.png') });
console.log('shot: 3d_perisai_closeup.png');

// ---------------------------------------------------------------------------
// 4. Key anims A: idle / walk / windup / attack (v0)
// ---------------------------------------------------------------------------
await page.evaluate(() => {
  const PP = window.PP;
  PP.clear();
  PP.add({ variant: 0, anim: 'idle', x: -120, label: 'IDLE' });
  PP.add({ variant: 0, anim: 'walk', x: -40, label: 'WALK' });
  PP.add({ variant: 0, anim: 'windup', animT: 0.85, x: 40, label: 'WINDUP (0.85)' });
  PP.add({ variant: 0, anim: 'attack', animT: 0.5, x: 118, label: 'ATTACK (0.50)' });
  PP.setCamera(2, 70, 412, 2, 43, 0, 28);
  PP.settle(135);
  PP.render();
});
await sleep(120);
await page.screenshot({ path: path.join(OUT, '3d_perisai_anims_a.png') });
console.log('shot: 3d_perisai_anims_a.png');

// ---------------------------------------------------------------------------
// 5. Key anims B: hit / stagger / spawn / v1 attack (hair variant)
// ---------------------------------------------------------------------------
await page.evaluate(() => {
  const PP = window.PP;
  PP.clear();
  PP.add({ variant: 0, anim: 'hit', animT: 0.3, x: -120, label: 'HIT (0.30)' });
  PP.add({ variant: 0, anim: 'stagger', animT: 0.5, x: -40, label: 'STAGGER · guard broken' });
  PP.add({ variant: 0, anim: 'spawn', animT: 0.36, x: 40, label: 'SPAWN (0.36)' });
  PP.add({ variant: 1, anim: 'attack', animT: 0.5, x: 118, label: 'V1 ATTACK (0.50)' });
  PP.setCamera(2, 70, 412, 2, 43, 0, 28);
  PP.settle(110);
  PP.render();
});
await sleep(120);
await page.screenshot({ path: path.join(OUT, '3d_perisai_anims_b.png') });
console.log('shot: 3d_perisai_anims_b.png');

// ---------------------------------------------------------------------------
// 6. 24 clones — live showcase, perf measurement, screenshot
// ---------------------------------------------------------------------------
await page.setViewportSize({ width: 1440, height: 810 });
const cloneSetup = await page.evaluate(() => {
  const PP = window.PP;
  PP.clear();
  const cols = 6, rows = 4;
  let i = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = (i * 2 + r) % 3;
      PP.add({
        variant: v,
        x: (c - (cols - 1) / 2) * 72 + (r % 2) * 12,
        z: (r - (rows - 1) / 2) * -62,
        ry: (c - 2.5) * -0.08 + (r % 2 ? 0.05 : -0.04),
        ryOsc: 0.16,
        live: true,
        ct: (i * 0.37) % 1.4,
      });
      i++;
    }
  }
  PP.setCamera(0, 205, 545, 0, 28, -8, 33);
  PP.setAutoLoop(true);
  return { actors: PP.actors.length };
});
await sleep(700);
const perf = await page.evaluate(() => window.PP.perf(200));
await sleep(120);
await page.screenshot({ path: path.join(OUT, '3d_perisai_clones.png') });
console.log('shot: 3d_perisai_clones.png');
console.log('cloneSetup:', JSON.stringify(cloneSetup));
console.log('PERF 24 clones:', JSON.stringify(perf));

check('24 clones on screen', perf.actors === 24 && perf.calls >= 24 * 10, `actors=${perf.actors} calls=${perf.calls} tris=${perf.triangles}`);
check('perf measured over >=150 frames', perf.frames >= 150, `avg=${perf.avgFrameMs}ms (${perf.fps} fps) p95=${perf.p95FrameMs}ms · rig update x24=${perf.updateMs}ms`);
check('mesh count low LOD reported', perf.meshesPerGruntLow.meshes < perf.meshesPerGrunt.meshes, `normal=${perf.meshesPerGrunt.meshes} low=${perf.meshesPerGruntLow.meshes}`);

// dispose behaviour check
const disposeOk = await page.evaluate(() => {
  const PP = window.PP;
  const before = PP.scene.children.length;
  const a = PP.actors[PP.actors.length - 1];
  const wasChild = !!a.rig.group.parent;
  a.rig.dispose();
  const detached = !a.rig.group.parent;
  return { wasChild, detached };
});
check('dispose() detaches group from scene', disposeOk.wasChild && disposeOk.detached, JSON.stringify(disposeOk));

// ---------------------------------------------------------------------------
// 7. Error assertions
// ---------------------------------------------------------------------------
check('zero console errors', consoleErrors.length === 0, consoleErrors.slice(0, 4).join(' | '));
check('zero page errors', pageErrors.length === 0, pageErrors.slice(0, 4).join(' | '));

const failed = results.filter((r) => !r.ok);
console.log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed, ${failed.length} failed`);
await browser.close();
if (failed.length) process.exit(1);
