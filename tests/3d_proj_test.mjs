// Visual + contract verification for src/three/projectiles3d.js
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const PORT = 5221;
const BASE = `http://localhost:${PORT}`;
const URL = `${BASE}/tests/3d_proj_preview.html`;
const OUT = path.join(process.cwd(), 'tests/out');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let vite = null;
async function up() { try { const r = await fetch(URL); return r.ok; } catch { return false; } }
if (!(await up())) {
  vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: process.cwd(), stdio: 'ignore' });
  let ok = false;
  for (let i = 0; i < 60; i++) { await sleep(250); if (await up()) { ok = true; break; } }
  if (!ok) { vite.kill('SIGTERM'); throw new Error(`Could not start Vite on port ${PORT}`); }
}

const errors = [];
const fails = [];
const check = (cond, msg) => { if (!cond) { fails.push(msg); console.log('  FAIL:', msg); } };

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__ready === true);

// ---------------------------------------------------------------------------
// 1) API + geometry contract checks (in-page)
// ---------------------------------------------------------------------------
const api = await page.evaluate(async () => {
  const THREE = window.__preview.THREE;
  const M = await import('/src/three/projectiles3d.js');
  const KINDS = ['arrow', 'fireArrow', 'sunArrow', 'waterWave', 'amplop', 'goldbar', 'suap'];
  const out = { exported: Object.keys(M), kinds: {} };
  out.hasFactory = typeof M.createProjectile3D === 'function';

  const snapshot = (group) => {
    const arr = [];
    group.updateMatrixWorld(true);
    group.traverse((o) => {
      if (o === group) return;
      arr.push([o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z, o.scale.x, o.scale.y, o.scale.z].map((v) => +v.toFixed(4)).join(','));
    });
    return arr.join('|');
  };

  // Solid-content bounds: meshes only, excluding additive FX, sprites and ink outline hulls.
  const solidBox = (g) => {
    g.updateMatrixWorld(true);
    const box = new THREE.Box3(); const tmp = new THREE.Box3();
    g.traverse((o) => {
      if (!o.isMesh || o.userData.isOutline) return;
      const m = o.material;
      if (m && m.blending === THREE.AdditiveBlending) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      box.union(tmp);
    });
    return box;
  };

  for (const kind of KINDS) {
    const t0 = performance.now();
    const p = M.createProjectile3D(kind);
    const createMs = performance.now() - t0;
    const g = p.group;
    // measure intrinsic solid extents before any update() spins the rig
    const box = solidBox(g);
    const size = box.getSize(new THREE.Vector3());
    p.update(1 / 60, 0.5);
    let lights = 0, meshes = 0, sprites = 0, additive = 0, badDepth = 0, outlineLights = 0;
    const geos = new Set(), mats = new Set();
    g.traverse((o) => {
      if (o.isLight) { lights++; outlineLights++; }
      if (o.isMesh) meshes++;
      if (o.isSprite) sprites++;
      if (o.geometry) geos.add(o.geometry.uuid);
      if (o.material && o.material.isMaterial) {
        mats.add(o.material.uuid);
        if (o.material.blending === THREE.AdditiveBlending) {
          additive++;
          if (o.material.depthWrite !== false) badDepth++;
        }
      }
    });
    // animation changes transforms
    const s1 = snapshot(g);
    p.update(1 / 60, 0.5 + 0.37);
    const s2 = snapshot(g);
    // robustness: weird time inputs
    let threw = '';
    try { p.update(0.016, -3.2); p.update(0.016, 1234.5); p.update(); } catch (e) { threw = e.message; }
    // dispose
    const parent = new THREE.Group();
    parent.add(g);
    p.dispose();
    const disposedDetached = parent.children.length === 0;
    let disposedUpdateOk = true;
    try { p.update(1 / 60, 2); p.dispose(); } catch (e) { disposedUpdateOk = false; }
    out.kinds[kind] = {
      isGroup: !!(g && g.isGroup), hasUpdate: typeof p.update === 'function', hasDispose: typeof p.dispose === 'function',
      createMs: +createMs.toFixed(2), lights, meshes, sprites, additive, badDepth, outlineLights,
      uniqueGeo: geos.size, uniqueMat: mats.size,
      size: [size.x, size.y, size.z].map((v) => +v.toFixed(1)),
      boxZ: [+box.min.z.toFixed(1), +box.max.z.toFixed(1)], boxY: [+box.min.y.toFixed(1), +box.max.y.toFixed(1)],
      animates: s1 !== s2, threw, disposedDetached, disposedUpdateOk,
    };
  }

  // fallback for unknown kind
  let fallbackOk = true;
  try { const p = M.createProjectile3D('doesNotExist'); p.update(0.016, 1); p.dispose(); } catch (e) { fallbackOk = false; }
  out.fallbackOk = fallbackOk;

  // sharing / bullet-hell: 15 suap orbs + 20 arrows
  const shared = { suap: [], arrows: [] };
  const collect = (arr) => {
    const geos = new Set(), mats = new Set(); let objs = 0, meshCount = 0, spriteCount = 0;
    for (const p of arr) p.group.traverse((o) => {
      objs++;
      if (o.isMesh) meshCount++;
      if (o.isSprite) spriteCount++;
      if (o.geometry) geos.add(o.geometry.uuid);
      if (o.material && o.material.isMaterial) mats.add(o.material.uuid);
    });
    return { instances: arr.length, objects: objs, meshCount, spriteCount, uniqueGeo: geos.size, uniqueMat: mats.size };
  };
  const t0 = performance.now();
  for (let i = 0; i < 15; i++) shared.suap.push(M.createProjectile3D('suap'));
  out.create15SuapMs = +(performance.now() - t0).toFixed(2);
  const t1 = performance.now();
  for (let f = 0; f < 120; f++) for (const p of shared.suap) p.update(1 / 60, f / 60);
  out.update15Suap120fMs = +(performance.now() - t1).toFixed(2);
  for (let i = 0; i < 20; i++) shared.arrows.push(M.createProjectile3D('arrow'));
  out.suap15 = collect(shared.suap);
  out.arrows20 = collect(shared.arrows);
  for (const p of shared.suap) p.dispose();
  for (const p of shared.arrows) p.dispose();
  return out;
});
console.log('API:', JSON.stringify(api.exported), 'fallbackOk=', api.fallbackOk);
check(api.hasFactory, 'createProjectile3D export missing');

const SPECS = {
  arrow: { len: [56, 64], w: [11, 22], h: [11, 22], lengthwise: true },
  fireArrow: { len: [62, 74], w: [15, 32], h: [15, 32], lengthwise: true },
  sunArrow: { len: [100, 124], w: [66, 100], h: [44, 76], lengthwise: true },
  waterWave: { len: [42, 66], w: [108, 136], h: [74, 102], lengthwise: true },
  amplop: { len: [4, 30], w: [30, 42], h: [24, 54] },
  goldbar: { len: [16, 28], w: [40, 52], h: [20, 34] },
  suap: { len: [56, 98], w: [58, 98], h: [48, 98] },
};
for (const [kind, k] of Object.entries(api.kinds)) {
  console.log(`  ${kind.padEnd(9)} solid=${JSON.stringify(k.size)} z=${JSON.stringify(k.boxZ)} y=${JSON.stringify(k.boxY)} meshes=${k.meshes} sprites=${k.sprites} add=${k.additive} geo=${k.uniqueGeo} mat=${k.uniqueMat} create=${k.createMs}ms`);
  check(k.isGroup && k.hasUpdate && k.hasDispose, `${kind}: bad API shape`);
  check(k.lights === 0, `${kind}: contains lights`);
  check(k.badDepth === 0, `${kind}: additive material with depthWrite !== false`);
  check(k.animates, `${kind}: update() does not animate`);
  check(!k.threw, `${kind}: update threw ${k.threw}`);
  check(k.disposedDetached && k.disposedUpdateOk, `${kind}: dispose broken`);
  const sp = SPECS[kind];
  const len = k.boxZ[1] - k.boxZ[0];
  check(len >= sp.len[0] && len <= sp.len[1], `${kind}: length ${len.toFixed(1)} outside [${sp.len}]`);
  check(k.size[0] >= sp.w[0] && k.size[0] <= sp.w[1], `${kind}: width ${k.size[0]} outside [${sp.w}]`);
  check(k.size[1] >= sp.h[0] && k.size[1] <= sp.h[1], `${kind}: height ${k.size[1]} outside [${sp.h}]`);
  if (sp.lengthwise) check(k.boxZ[1] > 0 && k.boxZ[1] > -k.boxZ[0] * 0.65, `${kind}: forward (+Z) extent not dominant (${k.boxZ})`);
}
check(api.suap15.uniqueGeo <= 10 && api.suap15.uniqueMat <= 16, `suap sharing too low: ${JSON.stringify(api.suap15)}`);
check(api.arrows20.uniqueGeo <= 12 && api.arrows20.uniqueMat <= 16, `arrow sharing too low: ${JSON.stringify(api.arrows20)}`);
console.log('SHARING 15 suap:', JSON.stringify(api.suap15), '| 20 arrows:', JSON.stringify(api.arrows20));
console.log(`PERF create15Suap=${api.create15SuapMs}ms update15x120=${api.update15Suap120fMs}ms`);

// ---------------------------------------------------------------------------
// 2) Lineup screenshot + per-item visibility checks
// Reload first so module-level animation phases are fresh/deterministic for screenshots.
// ---------------------------------------------------------------------------
await page.reload({ waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__ready === true);
await page.evaluate(() => window.__preview.setMode('lineup', 1.22));
const lineup = await page.evaluate(() => ({ info: window.__preview.info(), samples: window.__preview.samples() }));
console.log('LINEUP:', JSON.stringify(lineup.info.items.map((it, i) => ({ k: it.kind, rect: it.rect, ...lineup.samples[i] }))));
check(lineup.info.items.length === 7, 'lineup should hold 7 projectiles');
lineup.info.items.forEach((it, i) => {
  const s = lineup.samples[i];
  check(it.rect.w > 30 && it.rect.h > 22, `lineup ${it.kind}: too small on screen (${it.rect.w}x${it.rect.h})`);
  check(it.rect.x >= -30 && it.rect.y >= -20 && it.rect.x + it.rect.w <= 1630 && it.rect.y + it.rect.h <= 920, `lineup ${it.kind}: clipped out of frame (${JSON.stringify(it.rect)})`);
  check(s.mean > 14 && s.max > 150 && s.brightFrac > 0.02, `lineup ${it.kind}: not visibly rendered (${JSON.stringify(s)})`);
});
const lineupPath = path.join(OUT, '3d_proj_lineup.png');
await page.screenshot({ path: lineupPath });
console.log('saved', lineupPath);

// ---------------------------------------------------------------------------
// 3) Flight (gameplay perspective) screenshot
// ---------------------------------------------------------------------------
await page.evaluate(() => window.__preview.setMode('flight', 1.85));
const flight = await page.evaluate(() => ({ info: window.__preview.info(), samples: window.__preview.samples() }));
const visibleCount = flight.samples.filter((s) => s.brightFrac > 0.015 && s.max > 140).length;
console.log(`FLIGHT: items=${flight.info.items.length} visible=${visibleCount} calls=${flight.info.render.calls} tris=${flight.info.render.triangles} geo=${flight.info.memory.geometries} tex=${flight.info.memory.textures}`);
check(flight.info.items.length === 31, `flight should hold 31 projectiles (got ${flight.info.items.length})`);
check(visibleCount >= 26, `flight: only ${visibleCount}/31 projectiles visibly rendered`);
const flightPath = path.join(OUT, '3d_proj_flight.png');
await page.screenshot({ path: flightPath });
console.log('saved', flightPath);

// ---------------------------------------------------------------------------
// 4) Errors
// ---------------------------------------------------------------------------
await browser.close();
if (vite) vite.kill('SIGTERM');
if (errors.length) { console.log('CONSOLE/PAGE ERRORS:', errors); } else { console.log('No console/page errors.'); }
if (fails.length) { console.log(`FAILED (${fails.length}):`); fails.forEach((f) => console.log('  -', f)); }
if (errors.length || fails.length) process.exitCode = 1; else console.log('ALL CHECKS PASSED');
