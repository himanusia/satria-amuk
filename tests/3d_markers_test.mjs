// Verification harness for src/three/markers3d.js (3D readability markers).
// Own Vite on :5222. Screenshots -> tests/out/3d_markers_*.png. Exits 1 on any failure.
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const PORT = 5222;
const BASE = process.env.MARKERS_3D_BASE || `http://localhost:${PORT}`;
const URL = `${BASE}/tests/3d_markers_preview.html`;
const OUT = path.join(process.cwd(), 'tests/out');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail: String(detail) });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

// ---- own Vite server on :5222 ----
let ownServer = null;
async function serverUp() { try { const r = await fetch(URL); return r.ok; } catch { return false; } }
if (!(await serverUp())) {
  ownServer = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: process.cwd(), stdio: 'ignore' });
  let up = false;
  for (let i = 0; i < 100; i++) { await sleep(250); if (await serverUp()) { up = true; break; } }
  if (!up) { ownServer.kill('SIGTERM'); throw new Error(`Could not start Vite on port ${PORT}`); }
}
console.log('server:', BASE, ownServer ? '(spawned)' : '(reused)');

const errors = [];
const watch = (page, tag = '') => {
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag}console: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${tag}pageerror: ${e.message}`));
  page.on('requestfailed', (r) => errors.push(`${tag}requestfailed: ${r.url()} ${r.failure() ? r.failure().errorText : ''}`));
};

let browser = null;
try {
  browser = await launch();

  // =====================================================================
  // 1) Preview page, screenshots + real WebGL marker coverage
  // =====================================================================
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  watch(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 20000 });

  const boot = await page.evaluate(() => {
    const P = window.__preview;
    const c = P.renderer.domElement;
    return {
      canvas: [c.width, c.height],
      dpr: window.devicePixelRatio,
      hasMarkers: !!P.markers && typeof P.markers.update === 'function',
      scenarios: Object.keys(P.scenarios),
      renderer: P.renderer.getContext().getParameter(P.renderer.getContext().VERSION),
      anchors: {
        player: P.project(1100, 0, 900),
        target: P.project(1100, 0, 760),
        targetChevron: P.project(1100, 92, 760),
        bossFeet: P.project(1100, 0, 560),
        bossChevron: P.project(1100, 290, 560),
      },
    };
  });
  console.log('boot:', JSON.stringify(boot));
  check('preview: canvas 1600x900 @1x, Markers3D active, scenarios present',
    boot.canvas[0] === 1600 && boot.canvas[1] === 900 && boot.hasMarkers && boot.scenarios.join(',') === 'brawl,exposed',
    `canvas=${boot.canvas.join('x')}, gl=${boot.renderer}`);
  const onScreen = Object.values(boot.anchors).every((p) => p.visible && p.x > 80 && p.x < 1520 && p.y > 20 && p.y < 880);
  check('preview: hero / target / boss anchors + chevrons project on-screen', onScreen, JSON.stringify(boot.anchors));

  // --- frame 1: brawl ---
  const brawlRes = await page.evaluate(() => {
    const P = window.__preview;
    const info = P.showFrame('brawl');
    const stats = P.analyzeMarkers();
    return { info, stats };
  });
  await page.screenshot({ path: path.join(OUT, '3d_markers_brawl.png') });
  console.log('saved tests/out/3d_markers_brawl.png', JSON.stringify(brawlRes));
  check('frame 01 (brawl): markers visibly add pixels on the real WebGL frame',
    brawlRes.stats.changed > 5000 && brawlRes.stats.strong > 800 && brawlRes.stats.coverage > 0.004 && brawlRes.stats.meanDelta > 25,
    `changed=${brawlRes.stats.changed}px (${(brawlRes.stats.coverage * 100).toFixed(2)}%), strong=${brawlRes.stats.strong}, meanΔ=${brawlRes.stats.meanDelta.toFixed(1)}, bbox=${JSON.stringify(brawlRes.stats.bbox)}`);
  check('frame 01 (brawl): draw calls / triangles reported',
    brawlRes.info.calls > 0 && brawlRes.info.triangles > 0,
    `calls=${brawlRes.info.calls}, triangles=${brawlRes.info.triangles}`);

  // --- frame 2: boss exposed + hero ult ---
  const exposedRes = await page.evaluate(() => {
    const P = window.__preview;
    const info = P.showFrame('exposed');
    const stats = P.analyzeMarkers();
    // Marker-only rendered leaf count (does not include scene fighters).
    let leaves = 0;
    P.markers.group.traverse((o) => {
      if (!(o.isMesh || o.isSprite)) return;
      let vis = true, p = o;
      while (p) { if (!p.visible) { vis = false; break; } p = p.parent; }
      if (vis) leaves++;
    });
    return { info, stats, markerLeaves: leaves };
  });
  await page.screenshot({ path: path.join(OUT, '3d_markers_exposed.png') });
  console.log('saved tests/out/3d_markers_exposed.png', JSON.stringify(exposedRes));
  check('frame 02 (boss exposed): markers visibly add pixels on the real WebGL frame',
    exposedRes.stats.changed > 6000 && exposedRes.stats.strong > 1000 && exposedRes.stats.coverage > 0.005 && exposedRes.stats.meanDelta > 25,
    `changed=${exposedRes.stats.changed}px (${(exposedRes.stats.coverage * 100).toFixed(2)}%), strong=${exposedRes.stats.strong}, meanΔ=${exposedRes.stats.meanDelta.toFixed(1)}, bbox=${JSON.stringify(exposedRes.stats.bbox)}`);
  check('frame 02 (boss exposed): readably denser than brawl frame (ult + exposed rings + sparks + bigger arc)',
    exposedRes.stats.changed > brawlRes.stats.changed * 1.15 && exposedRes.stats.strong > brawlRes.stats.strong * 1.1,
    `brawl ${brawlRes.stats.changed}px/${brawlRes.stats.strong} strong → exposed ${exposedRes.stats.changed}px/${exposedRes.stats.strong} strong`);
  check('frame 02 (boss exposed): more marker leaves rendered than brawl',
    exposedRes.markerLeaves > 40 && exposedRes.markerLeaves < 90,
    `marker meshes+sprites rendered=${exposedRes.markerLeaves}`);

  // --- scene performance (real WebGL, paused loop) ---
  const perfBrawl = await page.evaluate(() => { const P = window.__preview; P.showFrame('brawl'); return P.bench(45); });
  const perfExposed = await page.evaluate(() => { const P = window.__preview; P.showFrame('exposed'); return P.bench(35); });
  console.log('perf brawl  :', JSON.stringify(perfBrawl));
  console.log('perf exposed:', JSON.stringify(perfExposed));
  check('perf: Markers3D.update() ≤ 0.10 ms per frame (brawl & exposed)',
    perfBrawl.updateAvgMs < 0.1 && perfExposed.updateAvgMs < 0.1,
    `brawl ${(perfBrawl.updateAvgMs * 1000).toFixed(1)}µs avg / ${(perfBrawl.updateMaxMs * 1000).toFixed(1)}µs max · exposed ${(perfExposed.updateAvgMs * 1000).toFixed(1)}µs avg / ${(perfExposed.updateMaxMs * 1000).toFixed(1)}µs max`);
  check('perf: full scene renders in real time at 1600x900 (report only)',
    perfBrawl.frameRenderAvgMs > 0 && perfBrawl.frameRenderAvgMs < 250 && perfExposed.frameRenderAvgMs > 0 && perfExposed.frameRenderAvgMs < 250,
    `brawl ${perfBrawl.frameRenderAvgMs.toFixed(2)}ms avg (${(1000 / perfBrawl.frameRenderAvgMs).toFixed(1)} fps, max ${perfBrawl.frameRenderMaxMs.toFixed(1)}ms) · exposed ${perfExposed.frameRenderAvgMs.toFixed(2)}ms avg (${(1000 / perfExposed.frameRenderAvgMs).toFixed(1)} fps, max ${perfExposed.frameRenderMaxMs.toFixed(1)}ms) — headless WebGL, includes shadow pass`);

  // =====================================================================
  // 2) Functional / pooling / contract checks in-page
  // =====================================================================
  const unit = await page.evaluate(async () => {
    const mod = await import('/src/three/markers3d.js');
    const THREE = window.__preview.THREE;
    const out = [];
    const check = (name, ok, detail = '') => out.push({ name, ok: !!ok, detail: String(detail) });
    const near = (a, b, eps = 1e-4) => Math.abs(a - b) <= eps;
    const rendered = (o) => {
      if (!o) return false;
      let p = o;
      while (p) { if (!p.visible) return false; p = p.parent; }
      return true;
    };
    const renderedLeaves = (g) => {
      let n = 0;
      g.traverse((o) => { if ((o.isMesh || o.isSprite) && rendered(o)) n++; });
      return n;
    };
    const mk = () => {
      const scene = new THREE.Scene();
      const m = new mod.Markers3D(scene);
      return { scene, m };
    };
    const disposePair = (pair) => { if (pair && pair.m) pair.m.dispose(); };
    const addP = (m, arr) => {
      let s = 0;
      for (const o of arr) if (rendered(o)) s += o.material.opacity;
      return s;
    };

    // ---------- API + pooling ----------
    {
      const pair = mk();
      const { scene, m } = pair;
      check('api: Markers3D exported class with update / pulse / dispose', typeof mod.Markers3D === 'function' && ['update', 'pulse', 'dispose'].every((k) => typeof m[k] === 'function'));
      check('api: constructor adds one named pooled root group to scene (10 pooled sub-groups)', m.group.parent === scene && m.group.name === 'Markers3D' && m.group.children.length >= 10,
        `children=${m.group.children.length}, parent=${m.group.parent === scene ? 'scene' : 'none'}`);

      const before = m.group.children.slice();
      let objectCount = 0;
      m.group.traverse(() => objectCount++);
      const full = {
        player: { x: 1100, z: 900, color: 0x62e8ff, dash: true },
        target: { x: 1100, z: 760, color: 0x9fe8ff },
        boss: { x: 1100, z: 560, radius: 132, phase: 1, exposed: false },
        attack: { x: 1100, z: 900, angle: Math.PI, reach: 215, arc: 1.55, color: 0x6fe8ff, life: 0.72 },
      };
      for (let i = 0; i < 150; i++) {
        if (i % 20 === 0) m.pulse(1100, 760, 0xffd24a);
        const d = { ...full, player: { x: 1100, z: 900, color: 0x62e8ff, dash: i % 3 === 0, ult: i % 11 === 0 } };
        m.update(1 / 60, i * 0.033, d);
      }
      let objectCountAfter = 0;
      m.group.traverse(() => objectCountAfter++);
      check('pool: object graph + group children stay static across 150 varied updates & pulses (no per-frame spawns)',
        m.group.children.length === before.length && before.every((c, i) => c === m.group.children[i]) && objectCountAfter === objectCount,
        `children=${before.length}, objects=${objectCount}, active marker leaves=${renderedLeaves(m.group)}`);

      let threw = '';
      try { m.dispose(); m.dispose(); m.update(0.016, 1, full); m.pulse(0, 0, 0xffffff); } catch (e) { threw = e.message; }
      check('dispose: removes group, releases pools, idempotent, post-dispose calls safe', m.group.parent === null && threw === '', threw || 'parent=null');
    }

    // ---------- null / missing data guards ----------
    {
      const pair = mk(); const { m } = pair;
      let threw = '';
      try {
        m.update(); m.update(0.016, 1); m.update(0.016, 1, null); m.update(0.016, 1, {});

        m.update(NaN, NaN, {
          player: { x: NaN, z: 'x' }, target: null,
          boss: { x: 1, z: 2, radius: NaN, phase: 1 }, attack: { x: 0, z: 0, angle: 0, reach: 0, arc: 0, life: 0 },
        });
        m.update(-5, 3, { player: null, target: null, boss: null, attack: null });
      } catch (e) { threw = e.message; }
      check('guard: null / missing / NaN data never throws', threw === '', threw || 'no throw');
      check('guard: all-null data hides every marker mesh & sprite', renderedLeaves(m.group) === 0, `rendered=${renderedLeaves(m.group)}`);
      disposePair(pair);
    }

    // ---------- player ring ----------
    {
      const pair = mk(); const { m } = pair;
      const player = (extra = {}) => ({ x: 340, z: 520, color: 0x18a8ff, ...extra });
      const data = (p) => ({ player: p });
      m.update(0.016, 0.5, data(player()));
      const main = m.playerMain, halo = m.playerHalo, core = m.playerCore;
      check('player: ring at hero position, ground height ~2.5, additive / transparent / depthWrite-off / renderOrder 6-10',
        rendered(m.playerRoot) && m.playerRoot.position.x === 340 && m.playerRoot.position.z === 520 && main.position.y >= 2 && main.position.y <= 3.5
          && main.material.blending === THREE.AdditiveBlending && main.material.transparent === true && main.material.depthWrite === false
          && main.material.toneMapped === false && main.renderOrder >= 6 && main.renderOrder <= 10 && halo.renderOrder >= 6 && core.renderOrder >= 6,
        `pos=(${m.playerRoot.position.x},${m.playerRoot.position.z}) y=${main.position.y} order=${main.renderOrder}`);
      check('player: thin RingGeometry radius ≈ 38 (inner 35.5 / outer 39.2)',
        main.geometry.type === 'RingGeometry' && main.geometry.parameters.innerRadius >= 34 && main.geometry.parameters.innerRadius <= 37
          && main.geometry.parameters.outerRadius >= 37 && main.geometry.parameters.outerRadius <= 41,
        `r=${main.geometry.parameters.innerRadius}..${main.geometry.parameters.outerRadius}`);
      check('player: ring takes passed hero color (#18a8ff)', main.material.color.getHex() === 0x18a8ff, `#${main.material.color.getHexString()}`);
      check('player: ult outer double ring hidden when not ult', !rendered(m.playerUltMain) && !rendered(m.playerUltHalo));

      const opSum = () => addP(m, [m.playerHalo, m.playerMain, m.playerCore, m.playerUltHalo, m.playerUltMain]);
      m.update(0.016, 0.5, data(player())); const n0 = m.playerRoot.scale.x, nOp = opSum();
      m.update(0.016, 0.7, data(player())); const n1 = m.playerRoot.scale.x;
      m.update(0.016, 0.5, data(player({ dash: true }))); const d0 = m.playerRoot.scale.x, dOp = opSum();
      m.update(0.016, 0.7, data(player({ dash: true }))); const d1 = m.playerRoot.scale.x;
      check('player: dash triggers subtle faster/larger pulse on the ring',
        Math.abs(d0 - 1) > Math.abs(n0 - 1) * 1.2 && Math.abs(d1 - d0) > Math.abs(n1 - n0) * 3 && near(m.playerRoot.scale.x, m.playerRoot.scale.z),
        `normal |s-1|=${Math.abs(n0 - 1).toFixed(4)}, Δ=${Math.abs(n1 - n0).toFixed(4)} · dash |s-1|=${Math.abs(d0 - 1).toFixed(4)}, Δ=${Math.abs(d1 - d0).toFixed(4)}`);

      m.update(0.016, 0.5, data(player({ ult: true }))); const u0 = m.playerRoot.scale.x, uOp = opSum();
      const ultVisible = rendered(m.playerUltHalo) && rendered(m.playerUltMain) && rendered(m.playerMain);
      m.update(0.016, 0.7, data(player({ ult: true }))); const u1 = m.playerRoot.scale.x;
      check('player: ult shows brighter double ring + faster pulse & pop',
        ultVisible && uOp > dOp * 1.5 && uOp > nOp * 1.5 && Math.abs(u1 - u0) > Math.abs(d1 - d0) * 2 && u0 > 1.02 && near(m.playerRoot.scale.x, m.playerRoot.scale.z) && m.playerRoot.position.y === 0,
        `ult rings visible=${ultVisible}, opacity sum normal=${nOp.toFixed(2)} dash=${dOp.toFixed(2)} ult=${uOp.toFixed(2)}, Δs ult=${Math.abs(u1 - u0).toFixed(4)}`);

      m.update(0.016, 0.8, data(player()));
      check('player: ult flags clear when ult turns off', !rendered(m.playerUltMain) && !rendered(m.playerUltHalo));
      m.update(0.016, 0.8, data(player({ color: undefined })));
      const dc = m.playerMain.material.color;
      check('player: missing color falls back to a sane hero glow (non-black)', dc.r + dc.g + dc.b > 1.5, `rgb=${dc.r.toFixed(2)},${dc.g.toFixed(2)},${dc.b.toFixed(2)}`);
      m.update(0.016, 0.8, data(null));
      check('player: null player hides the ring + ult rings', !rendered(m.playerRoot) && renderedLeaves(m.playerRoot) === 0);
      disposePair(pair);
    }

    // ---------- target reticle + chevron ----------
    {
      const pair = mk(); const { m } = pair;
      const bossData = { x: 1100, z: 560, radius: 132, phase: 1, exposed: false };
      const normalTarget = { x: 1100, z: 760, color: 0x33ccff, isBoss: false };
      m.update(0.016, 0.4, { target: normalTarget, boss: bossData });

      const segs = m.targetSegs, accents = m.targetAccents;
      check('target: 4 segmented arcs rendered, each ≈1.1 rad wide, thin radii ~31–37',
        segs.length === 4 && segs.every(rendered) && accents.length === 4 && accents.every(rendered)
          && segs.every((s) => s.geometry.parameters.thetaLength >= 1.08 && s.geometry.parameters.thetaLength <= 1.12 && s.geometry.parameters.outerRadius > 31 && s.geometry.parameters.outerRadius < 38)
          && segs.every((s) => s.material.blending === THREE.AdditiveBlending && s.material.depthWrite === false && s.renderOrder >= 6 && s.renderOrder <= 10),
        `segs=${segs.length}, accents=${accents.length}, thetaLength=${segs[0].geometry.parameters.thetaLength}`);
      const rz0 = segs[0].rotation.z, az0 = accents[0].rotation.z;
      m.update(0.016, 0.95, { target: normalTarget, boss: bossData });
      const rz1 = segs[0].rotation.z, az1 = accents[0].rotation.z;
      check('target: segmented arcs + fine accent arcs counter-rotate with time',
        Math.abs(rz1 - rz0) > 0.3 && Math.abs(az1 - az0) > 0.15 && (rz1 - rz0) * (az1 - az0) < 0,
        `seg Δ=${(rz1 - rz0).toFixed(2)} rad, accent Δ=${(az1 - az0).toFixed(2)} rad`);
      const pm = m.targetSegMat.color, am = m.targetAccentMat.color;
      check('target: normal reticle uses warm gold primary + cool target-color accent arcs',
        near(m.targetGround.scale.x, 1, 1e-6) && near(m.targetGround.scale.z, 1, 1e-6) && pm.r > 0.95 && pm.g > 0.5 && pm.b < 0.25
          && am.b > am.g && am.g > am.r && am.r > 0.1,
        `gold=#${pm.getHexString()}, accent=#${am.getHexString()}, scale=${m.targetGround.scale.x}`);

      const goldMap = m.chevronSprite.material.map.uuid;
      const normalChevScale = m.chevronSprite.scale.x;
      const y0 = m.chevronRoot.position.y;
      check('target: bobbing chevron sprite above target — additive, depthWrite-off, renderOrder 9-10, world-anchored',
        rendered(m.chevronSprite) && rendered(m.chevronGlow) && m.chevronSprite.isSprite
          && m.chevronSprite.material.blending === THREE.AdditiveBlending && m.chevronSprite.material.depthWrite === false && m.chevronSprite.material.depthTest === false
          && m.chevronSprite.renderOrder >= 9 && m.chevronSprite.renderOrder <= 10 && m.targetRoot.position.x === 1100 && m.targetRoot.position.z === 760,
        `renderOrder=${m.chevronSprite.renderOrder}, scale=${m.chevronSprite.scale.x.toFixed(1)}`);
      let minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < 44; i++) {
        m.update(0.016, i * 0.05, { target: normalTarget, boss: bossData });
        const y = m.chevronRoot.position.y; if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
      check('target: normal chevron hovers around y=92 with gentle bob (92 ± 6)',
        y0 >= 86 && y0 <= 98 && minY >= 86 - 1e-6 && maxY <= 98 + 1e-6 && maxY - minY > 8,
        `y0=${y0.toFixed(2)}, bob range ${minY.toFixed(2)}..${maxY.toFixed(2)}`);

      // Boss reticle
      m.update(0.016, 0.7, { target: { x: 1100, z: 560, color: 0xffcf5a, isBoss: true, height: 210 }, boss: bossData });
      const bossR = m.targetGround.scale.x * 34;
      const bm = m.targetSegMat.color;
      const yb = m.chevronRoot.position.y;
      check('target: boss reticle radius = max(46, radius*0.75) = 99 for radius 132',
        near(bossR, 99, 1e-3) && segs.every(rendered) && accents.every(rendered), `effective radius=${bossR.toFixed(2)} (scale=${m.targetGround.scale.x.toFixed(3)})`);
      check('target: boss reticle switches to bolder red-gold',
        bm.r > 0.9 && bm.g < 0.55 && bm.b < 0.35 && m.targetAccentMat.color.r > 0.9 && m.targetAccentMat.color.g > 0.7,
        `primary=rgb(${bm.r.toFixed(2)},${bm.g.toFixed(2)},${bm.b.toFixed(2)})`);
      check('target: boss chevron uses distinct boss art, scales up, hovers at height+40 ± 8',
        m.chevronSprite.material.map.uuid !== goldMap && m.chevronSprite.scale.x > normalChevScale * 1.3 && yb >= 242 && yb <= 258 && near(m.chevronRoot.position.x, 0) && near(m.chevronRoot.position.z, 0),
        `y=${yb.toFixed(2)} (expected 250 ± 8), scale ${normalChevScale.toFixed(1)} → ${m.chevronSprite.scale.x.toFixed(1)}`);

      // Small boss radius still enforces 46 minimum.
      m.update(0.016, 0.7, { target: { x: 0, z: 0, isBoss: true, height: 120 }, boss: { x: 0, z: 0, radius: 40, phase: 1, exposed: false } });
      check('target: boss reticle enforces minimum radius 46 (radius 40 → 30 clamped)', near(m.targetGround.scale.x * 34, 46, 1e-3), (m.targetGround.scale.x * 34).toFixed(2));
      // Non-boss ignores height (chevron stays at 92).
      m.update(0.016, 0.5, { target: { x: 5, z: 5, isBoss: false, height: 300 }, boss: null });
      check('target: non-boss ignores height (chevron at ~92)', near(m.chevronRoot.position.y, 92 + Math.sin(0.5 * 3.3) * 6, 1e-4), m.chevronRoot.position.y.toFixed(2));
      check('target: normal mode restores gold chevron art', m.chevronSprite.material.map.uuid === goldMap && m.targetGround.scale.x === 1);

      m.update(0.016, 0.9, { target: null });
      check('target: null target hides ground reticle + chevron + glow', !rendered(m.targetRoot) && !rendered(m.chevronSprite) && !rendered(m.chevronGlow) && renderedLeaves(m.targetRoot) === 0);
      disposePair(pair);
    }

    // ---------- boss ring + exposed weak point ----------
    {
      const pair = mk(); const { m } = pair;
      const boss1 = { x: 1100, z: 560, radius: 140, phase: 1, exposed: false };
      m.update(0.016, 0.4, { boss: boss1 });
      const eff = m.bossRing.scale.x * 100;
      const c1 = m.bossMain.material.color;
      check('boss: feet ring rendered with additive RingGeometry scaled to radius param (140 ± 4%)',
        rendered(m.bossRoot) && rendered(m.bossMain) && rendered(m.bossHalo) && rendered(m.bossInner) && rendered(m.bossAccents[0])
          && m.bossMain.material.blending === THREE.AdditiveBlending && m.bossMain.material.depthWrite === false
          && eff > 140 * 0.96 && eff < 140 * 1.04 && m.bossMain.renderOrder >= 6 && m.bossMain.renderOrder <= 10,
        `effective radius=${eff.toFixed(2)} (scale=${m.bossRing.scale.x.toFixed(3)})`);
      check('boss: phase 1 ring is violet', c1.b > c1.r && c1.b > c1.g && c1.b > 0.8, `rgb=${c1.r.toFixed(2)},${c1.g.toFixed(2)},${c1.b.toFixed(2)}`);
      check('boss: not exposed → no exposed rings/waist/sparks rendered',
        !rendered(m.exposedFeet) && !rendered(m.exposedMain) && !rendered(m.exposedWaist) && m.sparks.length === 12 && m.sparks.every((s) => !rendered(s.sprite)),
        `sparks=${m.sparks.length}, rendered exposed=${renderedLeaves(m.exposedFeet)}`);

      for (let i = 0; i < 26; i++) m.update(0.1, 0.5 + i * 0.1, { boss: { ...boss1, phase: 2 } });
      const c2 = m.bossMain.material.color;
      check('boss: phase 2 smoothly turns the great ring amber-gold', c2.r > 0.85 && c2.r > c2.b * 1.8 && c2.g > c2.b * 1.5, `rgb=${c2.r.toFixed(2)},${c2.g.toFixed(2)},${c2.b.toFixed(2)}`);

      // Fresh instance: first exposure snaps on.
      const p2 = mk(); const mb = p2.m;
      const bossExp = { x: 900, z: 600, radius: 150, phase: 2, exposed: true };
      const targetExp = { x: 900, z: 600, isBoss: true, height: 220 };
      mb.update(0.016, 1.2, { boss: bossExp, target: targetExp });
      const em = mb.exposedMain.material;
      const expR = mb.exposedFeet.scale.x * mb.exposedMain.geometry.parameters.outerRadius;
      check('boss: exposed reveals intense gold-green feet rings + orbiting sparks (12)',
        rendered(mb.exposedFeet) && rendered(mb.exposedHalo) && rendered(mb.exposedMain) && rendered(mb.exposedCore)
          && rendered(mb.exposedDashes[0]) && mb.sparks.length === 12 && mb.sparks.every((s) => rendered(s.sprite))
          && em.blending === THREE.AdditiveBlending && em.depthWrite === false && em.opacity > 0.75
          && em.color.g > 0.9 && em.color.r > 0.4 && em.color.g > em.color.r * 1.4 && em.color.r > em.color.b * 1.8 && mb.exposedMain.renderOrder === 8,
        `opacity=${em.opacity.toFixed(2)}, rgb=${em.color.r.toFixed(2)},${em.color.g.toFixed(2)},${em.color.b.toFixed(2)}, rendered leaves=${renderedLeaves(mb.group)}`);
      check('boss: exposed ring hugs boss feet radius (≈ 0.985R, pulsing ±3.5%)', expR > 150 * 0.92 && expR < 150 * 1.06, `effective outer radius=${expR.toFixed(1)} for R=150`);
      check('boss: exposed waist halo reveals around torso, aligned near height*0.46',
        rendered(mb.exposedWaist) && rendered(mb.exposedWaistMain) && rendered(mb.exposedWaistCore) && rendered(mb.exposedWaistDashes[0])
          && near(mb.exposedWaist.position.y, 220 * 0.46, 0.01) && mb.exposedWaistMain.material.depthTest === false && mb.exposedWaistMain.renderOrder >= 8 && mb.exposedWaistMain.renderOrder <= 10,
        `waistY=${mb.exposedWaist.position.y.toFixed(2)}, order=${mb.exposedWaistMain.renderOrder}`);
      const feetR = mb.sparks.filter((s) => !s.waist).map((s) => Math.hypot(s.sprite.position.x, s.sprite.position.z));
      const waistR = mb.sparks.filter((s) => s.waist).map((s) => Math.hypot(s.sprite.position.x, s.sprite.position.z));
      check('boss: 12 sparks orbit in two bands — 6 at feet (0.9–1.0R) + 6 at waist (0.665–0.735R)',
        feetR.length === 6 && waistR.length === 6 && feetR.every((r) => r > 150 * 0.88 && r < 150 * 1.02) && waistR.every((r) => r > 150 * 0.64 && r < 150 * 0.76),
        `feetR=${feetR.map((r) => (r / 150).toFixed(2)).join(',')}; waistR=${waistR.map((r) => (r / 150).toFixed(2)).join(',')}`);
      const before = mb.sparks.map((s) => [s.sprite.position.x, s.sprite.position.y, s.sprite.position.z]);
      mb.update(0.05, 1.55, { boss: bossExp, target: targetExp });
      let moved = 0;
      mb.sparks.forEach((s, i) => { const b = before[i]; if (Math.hypot(s.sprite.position.x - b[0], s.sprite.position.y - b[1], s.sprite.position.z - b[2]) > 2) moved++; });
      check('boss: orbiting sparks actually travel over time', moved >= 10, `moved=${moved}/12`);
      check('boss: exposed mode dims (but keeps) the regular boss ring underneath', mb.bossMain.material.opacity > 0.4 && mb.bossMain.material.opacity < 0.8, mb.bossMain.material.opacity.toFixed(2));

      // Exposure ends cleanly.
      for (let i = 0; i < 30; i++) mb.update(0.1, 2 + i * 0.1, { boss: { ...bossExp, exposed: false }, target: null });
      check('boss: exposed=false fades out & hides exposed rings, waist halo, all sparks',
        !rendered(mb.exposedFeet) && !rendered(mb.exposedMain) && !rendered(mb.exposedWaist) && mb.sparks.every((s) => !rendered(s.sprite)) && mb.bossMain.material.opacity > 0.72,
        `bossMain opacity=${mb.bossMain.material.opacity.toFixed(2)}`);
      // Live radius retarget.
      for (let i = 0; i < 4; i++) mb.update(0.016, 2.7, { boss: { x: 700, z: 400, radius: 100, phase: 2, exposed: false } });
      const eff3 = mb.bossRing.scale.x * 100;
      check('boss: follows updated boss position + radius param (100)', eff3 > 100 * 0.96 && eff3 < 100 * 1.04 && mb.bossRoot.position.x === 700 && mb.bossRoot.position.z === 400, `root=(${mb.bossRoot.position.x},${mb.bossRoot.position.z}), ring≈${eff3.toFixed(1)}`);
      mb.update(0.016, 3, { boss: null });
      check('boss: null boss hides root + all spark sprites', !rendered(mb.bossRoot) && mb.sparks.every((s) => !rendered(s.sprite)), `rendered boss leaves=${renderedLeaves(mb.bossRoot)}`);
      disposePair(pair); disposePair(p2);
    }

    // ---------- attack arc ----------
    {
      const pair = mk(); const { m } = pair;
      const base = { x: 400, z: 500, angle: Math.PI / 3, reach: 180, arc: Math.PI / 2, color: 0xff8800, life: 1 };
      m.update(0.016, 1, { attack: base });
      check('attack: fill, rim, 2 radial edge strips render at attack origin with yaw = angle',
        rendered(m.attackFill) && rendered(m.attackRim) && rendered(m.attackSideL) && rendered(m.attackSideR)
          && m.attackRoot.position.x === 400 && m.attackRoot.position.z === 500 && near(m.attackRoot.rotation.y, Math.PI / 3, 1e-6)
          && m.attackFill.scale.x === 180 && m.attackFill.scale.z === 180,
        `yaw=${m.attackRoot.rotation.y.toFixed(3)}, reachScale=${m.attackFill.scale.x}`);
      check('attack: edge pivots sit at ±arc/2, side strips scale with reach',
        near(m.attackPivotL.rotation.y, -Math.PI / 4, 1e-6) && near(m.attackPivotR.rotation.y, Math.PI / 4, 1e-6)
          && near(m.attackSideL.scale.x, 3.2, 1e-6) && near(m.attackSideL.scale.y, 180 * 0.84, 1e-4) && near(m.attackSideR.position.z, 180 * 0.56, 1e-4),
        `pivots=±${m.attackPivotR.rotation.y.toFixed(3)} rad, sideLen=${m.attackSideL.scale.y.toFixed(1)}`);
      const fm = m.attackFillMat;
      check('attack: additive materials, fill low-opacity (does not obscure FX), color = passed hero color',
        fm.blending === THREE.AdditiveBlending && fm.transparent && fm.depthWrite === false && fm.toneMapped === false
          && fm.opacity > 0.03 && fm.opacity < 0.18 && fm.color.getHex() === 0xff8800
          && m.attackRimMat.blending === THREE.AdditiveBlending && m.attackSideMat.blending === THREE.AdditiveBlending,
        `fill opacity=${fm.opacity.toFixed(3)} at life=1, rim=${m.attackRimMat.opacity.toFixed(3)}, sides=${m.attackSideMat.opacity.toFixed(3)}`);
      const r1 = m.attackRimMat.opacity, f1 = fm.opacity, s1 = m.attackSideMat.opacity;
      m.update(0.016, 1.2, { attack: { ...base, life: 0.5 } });
      const r2 = m.attackRimMat.opacity, f2 = fm.opacity, s2 = m.attackSideMat.opacity;
      m.update(0.016, 1.4, { attack: { ...base, life: 0.05 } });
      const r3 = m.attackRimMat.opacity, f3 = fm.opacity, s3 = m.attackSideMat.opacity;
      check('attack: fill / rim / sides fade monotonically with life (1 → 0)',
        r1 > r2 * 1.7 && r2 > r3 * 4 && f1 > f2 * 1.7 && f2 > f3 * 4 && s1 > s2 * 1.7 && s2 > s3 * 4,
        `rim ${r1.toFixed(2)}→${r2.toFixed(2)}→${r3.toFixed(2)} · fill ${f1.toFixed(3)}→${f2.toFixed(3)}→${f3.toFixed(3)}`);

      // Geometry convention: angle=0 means local +Z, symmetric about +Z, radius=reach.
      const measure = (angle, arc, reach) => {
        m.update(0.016, 1, { attack: { x: 0, z: 0, angle, reach, arc, color: 0xffffff, life: 1 } });
        m.group.updateMatrixWorld(true);
        const pos = m.attackRim.geometry.attributes.position;
        const v = new THREE.Vector3();
        let maxR = 0, minAng = Infinity, maxAng = -Infinity, maxX = -Infinity, minX = Infinity, maxZ = -Infinity;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i);
          m.attackRim.localToWorld(v);
          const r = Math.hypot(v.x, v.z); if (r > maxR) maxR = r;
          const ang = Math.atan2(v.x, v.z);
          if (ang < minAng) minAng = ang; if (ang > maxAng) maxAng = ang;
          if (v.x > maxX) maxX = v.x; if (v.x < minX) minX = v.x; if (v.z > maxZ) maxZ = v.z;
        }
        return { maxR, span: maxAng - minAng, minAng, maxAng, maxX, minX, maxZ };
      };
      const a0 = measure(0, Math.PI / 2, 200);
      check('attack: angle=0 → sector centered on +Z (toward camera), span = arc, radius = reach',
        near(a0.maxR, 200, 0.05) && near(a0.span, Math.PI / 2, 0.04) && near(a0.maxAng, Math.PI / 4, 0.03) && near(a0.minAng, -Math.PI / 4, 0.03) && a0.maxZ > 199 && a0.maxZ < 200.2,
        `r=${a0.maxR.toFixed(2)}, span=${a0.span.toFixed(3)} rad, yaw=[${a0.minAng.toFixed(3)},${a0.maxAng.toFixed(3)}], maxZ=${a0.maxZ.toFixed(2)}`);
      const a90 = measure(Math.PI / 2, Math.PI / 2, 200);
      check('attack: rotation.y=π/2 rotates +Z → +X (angle convention)',
        near(a90.maxX, 200, 0.2) && a90.minX > 200 * Math.cos(Math.PI / 4) * 0.935 - 0.5 && near(a90.span, Math.PI / 2, 0.04),
        `x=[${a90.minX.toFixed(1)},${a90.maxX.toFixed(1)}], span=${a90.span.toFixed(3)} rad`);
      const aWide = measure(0, 2.4, 140);
      check('attack: changing arc rewrites sector geometry (arc 2.4 rad) & reach scales radius',
        near(aWide.span, 2.4, 0.06) && near(aWide.maxR, 140, 0.05) && near(m.attackPivotL.rotation.y, -1.2, 1e-6), `span=${aWide.span.toFixed(3)} rad, r=${aWide.maxR.toFixed(2)}`);

      m.update(0.016, 1, { attack: { ...base, life: 0 } });
      check('attack: life=0 hides the arc (null also hides)', !rendered(m.attackRoot) && !rendered(m.attackFill) && !rendered(m.attackRim) && !rendered(m.attackSideL) && !rendered(m.attackSideR));
      m.update(0.016, 1, { attack: { ...base, life: 0.5 } });
      const visibleAgain = rendered(m.attackRoot) && rendered(m.attackFill);
      m.update(0.016, 1, { attack: null });
      check('attack: reappears when active then hides on null', visibleAgain && !rendered(m.attackRoot) && renderedLeaves(m.attackRoot) === 0);
      disposePair(pair);
    }

    // ---------- pulse pool ----------
    {
      const pair = mk(); const { m } = pair;
      m.update(0.016, 0, {});
      const roots = m.pulsePool.map((p) => p.root);
      check('pulse: 6 pooled rings prebuilt and hidden initially',
        m.pulsePool.length === 6 && roots.every((r, i) => !rendered(r) && r.name === `pulse-${i}` && r.children.length === 2),
        `pool=${m.pulsePool.length}, names=${roots.map((r) => r.name).join(',')}`);
      m.pulse(120, 240);
      const p0 = m.pulsePool[0];
      check('pulse: default gold ring appears immediately at (x,z), radius 20, all materials additive/depthWrite-off',
        rendered(roots[0]) && p0.root.position.x === 120 && p0.root.position.z === 240 && p0.ring.scale.x === 20 && p0.ringMat.color.getHex() === 0xffd24a
          && p0.ringMat.blending === THREE.AdditiveBlending && p0.ringMat.depthWrite === false && p0.ringMat.transparent && p0.ring.renderOrder >= 6 && p0.ring.renderOrder <= 10,
        `pos=(${p0.root.position.x},${p0.root.position.z}), r=${p0.ring.scale.x}, hex=#${p0.ringMat.color.getHexString()}`);
      m.update(0.175, 0, null);
      const rMid = p0.ring.scale.x, oMid = p0.ringMat.opacity;
      check('pulse: eases 20→~72.5 at half-life, fades, ages even when data is null',
        near(rMid, 72.5, 0.05) && oMid > 0.35 && oMid < 0.6 && near(p0.halo.scale.x, rMid, 1e-3) && rendered(roots[0]),
        `r=${rMid.toFixed(2)} (expected 72.5), opacity=${oMid.toFixed(2)}`);
      m.update(0.175, 0, null);
      check('pulse: expires at 0.35s and hides', !rendered(roots[0]) && !p0.active, `age=${p0.age.toFixed(3)}, visible=${rendered(roots[0])}`);
      m.pulse(10, 20, 0x00ff00);
      m.update(-1, 0, null); m.update(NaN, 0, null); m.update(0, 0, null);
      const p1 = m.pulsePool[1];
      check('pulse: ignores negative/NaN/zero dt, custom color respected', rendered(p1.root) && p1.ringMat.color.getHex() === 0x00ff00 && near(p1.ring.scale.x, 20, 1e-6), `visible=${rendered(p1.root)}, r=${p1.ring.scale.x}`);
      check('pulse: missing coordinates / null color fall back safely', (() => { try { m.pulse(); m.pulse(NaN, 'x', null); return true; } catch (e) { return false; } })());
      m.update(0.4, 0, null);

      // 9 rapid pulses on an empty pool: keeps the newest 6.
      for (let i = 1; i <= 9; i++) m.pulse(i, 100 + i, 0x102030 + i);
      const activeNow = m.pulsePool.filter((p) => rendered(p.root));
      const xs = activeNow.map((p) => p.root.position.x).sort((a, b) => a - b);
      check('pulse: pooled at 6 — 9 rapid pulses keep the newest 6, overwriting oldest',
        activeNow.length === 6 && renderedLeaves(m.group) === 12 && xs.join(',') === '4,5,6,7,8,9', `active=${activeNow.length}, xs=${xs.join(',')}, rendered leaves=${renderedLeaves(m.group)} (6 rings × ring+halo)`);

      // When full, oldest (by age) is overwritten, not the next inactive cursor slot.
      m.update(0.4, 0, null);
      m.pulse(11, 1, 0xff0000);
      m.update(0.2, 0, null); // age 0.2 (oldest)
      for (let i = 2; i <= 6; i++) m.pulse(i, 1, 0x00ff00); // fill other 5 slots (age 0)
      m.pulse(99, 1, 0xffffff); // full → should replace x=11
      const active2 = m.pulsePool.filter((p) => rendered(p.root));
      check('pulse: when full, oldest pulse (x=11, age 0.2s) is replaced first',
        active2.length === 6 && active2.some((p) => p.root.position.x === 99) && !active2.some((p) => p.root.position.x === 11),
        active2.map((p) => `x${p.root.position.x}@${p.age.toFixed(2)}`).join(' '));
      disposePair(pair);
    }

    // ---------- malformed inputs ----------
    {
      const pair = mk(); const { m } = pair;
      let threw = '';
      const weird = [
        undefined, null, 42, 'x', {},
        { player: {}, target: {}, boss: {}, attack: {} },
        { player: { x: 0, z: 0, color: 'bad' }, target: { x: 1, z: 2, isBoss: true, height: NaN }, boss: { x: 1, z: 2, radius: -5, phase: 'x' }, attack: { x: 1, z: 2, life: 1, reach: 'x', arc: null } },
        { player: { x: Infinity, z: 0 }, target: { x: 0, z: 0, isBoss: true, height: 150 }, boss: { x: 0, z: 0, radius: 100, phase: 2, exposed: 'yes' }, attack: { x: 0, z: 0, life: 1, reach: 10, arc: 0.5, angle: NaN, color: null } },
      ];
      try {
        for (const d of weird) m.update(0.016, 1.2, d);
        m.update(0.016, 1.2, { attack: { x: 0, z: 0, life: 1, reach: 10, arc: 1 } });
      } catch (e) { threw = e.message; }
      check('guard: malformed / partial objects never throw (bad colors, NaN coords, negative radius, truthy exposed)',
        threw === '' && m.attackRoot.rotation.y === 0 && m.attackFillMat.color.b > 0.8 && rendered(m.attackRoot),
        threw || 'partial attack falls back to angle 0 + default glow');
      m.update(0.016, 1.3, {});
      check('guard: empty data after activity hides all leaves again', renderedLeaves(m.group) === 0, `rendered=${renderedLeaves(m.group)}`);
      disposePair(pair);
    }

    // ---------- CPU update perf ----------
    {
      const pair = mk(); const { m } = pair;
      const d = {
        player: { x: 1100, z: 900, color: 0x62e8ff, dash: true, ult: false },
        target: { x: 1100, z: 760, color: 0x9fe8ff },
        boss: { x: 1100, z: 560, radius: 132, phase: 2, exposed: true },
        attack: { x: 1100, z: 900, angle: Math.PI, reach: 260, arc: 1.8, color: 0x6fe8ff, life: 0.8 },
      };
      for (let i = 0; i < 300; i++) { if (i % 12 === 0) m.pulse(1100, 560, 0xffd24a); m.update(1 / 60, i / 60, d); } // JIT warmup
      const N = 5000;
      const t0 = performance.now();
      for (let i = 0; i < N; i++) { if (i % 12 === 0) m.pulse(1100, 560, 0xffd24a); m.update(1 / 60, 10 + i / 60, d); }
      const ms = performance.now() - t0;
      const avgUs = (ms / N) * 1000;
      out.push({
        name: 'perf: Markers3D.update() CPU cost — allocation-free full state + pulses < 0.15 ms/update',
        ok: avgUs < 150,
        detail: `${(avgUs).toFixed(2)}µs avg/update over ${N} updates (${Math.round(N / (ms / 1000))} updates/s), considered test-only pulse() cost included`,
      });
      disposePair(pair);
    }

    return out;
  });
  for (const r of unit) check(r.name, r.ok, r.detail);

  // ---------- console/page errors ----------
  check('zero console/page errors', errors.length === 0, errors.length ? errors.join(' | ') : 'clean');
} catch (e) {
  console.error('HARNESS ERROR:', e.stack || e.message);
  results.push({ name: 'harness', ok: false, detail: e.message });
} finally {
  if (browser) await browser.close();
  if (ownServer) ownServer.kill('SIGTERM');
}

const failed = results.filter((r) => !r.ok);
console.log(`\n==== ${results.length - failed.length}/${results.length} checks passed ====`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(' -', f.name, '::', f.detail);
  process.exitCode = 1;
}
