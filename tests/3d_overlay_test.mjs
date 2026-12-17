// Verification harness for src/three/overlay3d.js (2D combat-text overlay over Three.js).
// Own Vite on :5219. Screenshots -> tests/out/3d_overlay_*.png. Exits 1 on any failure.
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const PORT = 5219;
const BASE = process.env.OVERLAY_3D_BASE || `http://localhost:${PORT}`;
const URL = `${BASE}/tests/3d_overlay_preview.html`;
const OUT = path.join(process.cwd(), 'tests/out');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail: String(detail) });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

// ---- own Vite server on :5219 ----
let ownServer = null;
async function serverUp() { try { const r = await fetch(URL); return r.ok; } catch { return false; } }
async function startServer() {
  // detached so the whole npx -> vite process group can be cleaned up reliably
  ownServer = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: process.cwd(), stdio: 'ignore', detached: true });
  for (let i = 0; i < 80; i++) {
    await sleep(250);
    if (await serverUp()) return true;
    if (ownServer.exitCode !== null) return false;
  }
  return false;
}
function stopServer() {
  if (!ownServer) return;
  try { process.kill(-ownServer.pid, 'SIGTERM'); } catch { try { ownServer.kill('SIGTERM'); } catch {} }
  ownServer = null;
}
if (!(await serverUp())) {
  let up = await startServer();
  if (!up) { // one retry: slow npx start or a previous run's port still winding down
    stopServer();
    await sleep(800);
    if (!(await serverUp())) up = await startServer();
  }
  if (!up) { stopServer(); throw new Error(`Could not start Vite on port ${PORT}`); }
}
console.log('server:', BASE, ownServer ? '(spawned)' : '(reused)');

const errors = [];
const watch = (page, tag = '') => {
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag}console: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${tag}pageerror: ${e.message}`));
};

let browser = null;
try {
  browser = await launch();

  // =====================================================================
  // 1) Preview screenshots (1440x900, dpr 1)
  // =====================================================================
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  watch(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 15000 });

  const fontInfo = await page.evaluate(() => ({
    bangers: document.fonts.check('900 24px Bangers'),
    anton: document.fonts.check('900 24px Anton'),
    loaded: [...document.fonts].map((f) => `${f.family}:${f.status}`),
    overlaySize: [window.__preview.overlay.W, window.__preview.overlay.H, window.__preview.overlay.dpr],
    glSize: [window.__preview.renderer.domElement.width, window.__preview.renderer.domElement.height],
  }));
  console.log('fonts:', JSON.stringify(fontInfo));
  check('preview: Bangers font loaded (comic HUD font)', fontInfo.bangers, fontInfo.loaded.join(', '));
  check('preview: overlay sized to viewport', fontInfo.overlaySize[0] === 1440 && fontInfo.overlaySize[1] === 900 && fontInfo.overlaySize[2] === 1, fontInfo.overlaySize.join('x'));

  const proj = await page.evaluate(() => {
    const P = window.__preview;
    return P.showcaseData.map((f) => {
      const p = P.project(f.x, f.y, f.z);
      return { text: f.text, x: Math.round(p.x), y: Math.round(p.y), visible: p.visible };
    });
  });
  const offscreen = proj.filter((p) => !p.visible || p.x < 20 || p.x > 1420 || p.y < 20 || p.y > 880);
  check('preview: all 20 showcase world anchors project on-screen', offscreen.length === 0, offscreen.length ? JSON.stringify(offscreen) : `${proj.length} anchors on-screen`);
  console.log('projected anchors:', JSON.stringify(proj.map((p) => `${p.text}@${p.x},${p.y}`)));

  const runPreview = async (name, at) => {
    const info = await page.evaluate((dt) => {
      const P = window.__preview;
      P.pause();
      const r = P.run(dt);
      const c = document.getElementById('fx-canvas');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let painted = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 24) painted++;
      return { ...r, painted };
    }, at);
    const file = path.join(OUT, name);
    await page.screenshot({ path: file });
    console.log('saved', path.relative(process.cwd(), file), JSON.stringify(info));
    return info;
  };

  const shotMain = await runPreview('3d_overlay_preview.png', 0.18);
  check('preview @0.18s: 20 live floaters painted on overlay', shotMain.count === 20 && shotMain.painted > 4000, `count=${shotMain.count}, painted px=${shotMain.painted}`);
  const shotPop = await runPreview('3d_overlay_pop.png', 0.035);
  check('preview @0.035s: floaters in pop phase painted (more pixels than settled)', shotPop.painted > shotMain.painted * 1.4, `painted px=${shotPop.painted} vs settled ${shotMain.painted}`);
  const shotFade = await runPreview('3d_overlay_fade.png', 0.52);
  check('preview @0.52s: mixed fade (all 20 live, fewer painted px)', shotFade.count === 20 && shotFade.painted > 1500 && shotFade.painted < shotMain.painted, `painted px=${shotFade.painted} vs ${shotMain.painted}`);

  // =====================================================================
  // 2) Functional / unit checks on fresh offscreen canvases
  // =====================================================================
  const unit = await page.evaluate(async () => {
    const mod = await import('/src/three/overlay3d.js');
    const THREE = window.__preview.THREE;
    const out = [];
    const check = (name, ok, detail = '') => out.push({ name, ok: !!ok, detail: String(detail) });
    const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

    const mk = (W = 400, H = 300, dpr = 1) => {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(W * dpr));
      c.height = Math.max(1, Math.round(H * dpr));
      c.style.cssText = `position:fixed;left:-9999px;top:0;width:${W}px;height:${H}px`;
      document.body.appendChild(c);
      const ov = new mod.Overlay3D(c);
      ov.resize(W, H, dpr);
      return { c, ov, ctx: c.getContext('2d', { willReadFrequently: true }) };
    };
    const stats = (ctx, rx = 0, ry = 0, rw = ctx.canvas.width, rh = ctx.canvas.height) => {
      const d = ctx.getImageData(rx, ry, rw, rh).data;
      let count = 0, sum = 0, maxA = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
      for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
        const a = d[(y * rw + x) * 4 + 3];
        if (a > 8) {
          count++; sum += a; if (a > maxA) maxA = a;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
      return {
        count, sum, maxA,
        cx: count ? rx + (x0 + x1) / 2 : -1, cy: count ? ry + (y0 + y1) / 2 : -1,
        w: count ? x1 - x0 + 1 : 0, h: count ? y1 - y0 + 1 : 0,
        x0: count ? rx + x0 : -1, x1: count ? rx + x1 : -1, y0: count ? ry + y0 : -1, y1: count ? ry + y1 : -1,
      };
    };
    const classify = (ctx) => {
      const d = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data;
      let ink = 0, gold = 0, cream = 0, any = 0;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
        if (a > 128) {
          any++;
          if (r < 75 && g < 70 && b < 60) ink++;
          if (r > 205 && g > 165 && g < 232 && b < 130) gold++;
          if (r > 232 && g > 224 && b > 190) cream++;
        }
      }
      return { ink, gold, cream, any };
    };
    const cleanup = (list) => { for (const o of list) o.c.remove(); };

    // ---------- API surface ----------
    {
      const m = mk();
      const names = ['resize', 'clear', 'addFloater', 'update', 'render', 'clearAll', 'count'];
      check('api: Overlay3D class + projectPoint exported', typeof mod.Overlay3D === 'function' && typeof mod.projectPoint === 'function');
      check('api: methods present', names.every((n) => typeof m.ov[n] === 'function'), names.join(','));
      check('api: MAX_FLOATERS export is 90', mod.MAX_FLOATERS === 90, String(mod.MAX_FLOATERS));
      cleanup([m]);
    }

    // ---------- addFloater validation + defaults ----------
    {
      const m = mk();
      const bad = [null, undefined, {}, { text: '' }, { text: '   ' }, { text: null }, { text: undefined }];
      const rets = bad.map((o) => m.ov.addFloater(o));
      check('addFloater: empty/invalid input skipped', rets.every((r) => r === null) && m.ov.count() === 0, `count=${m.ov.count()}`);
      m.ov.addFloater({ text: '25', x: 1, y: 2, z: 3 });
      const f = m.ov._floaters[0];
      check('addFloater: defaults (color,size,life,rise,crit,stroke,world)',
        f.color === '#fff7e8' && f.size === 20 && f.life === 0.6 && f.rise === 52 && f.crit === false && f.stroke === true && f.world === true,
        JSON.stringify({ color: f.color, size: f.size, life: f.life, rise: f.rise, crit: f.crit, stroke: f.stroke, world: f.world }));
      m.ov.clearAll();
      m.ov.addFloater({ text: '136!', crit: true });
      const fc = m.ov._floaters[0];
      check('addFloater: crit defaults to gold #ffd24a and crit=true', fc.color === '#ffd24a' && fc.crit === true);
      m.ov.clearAll();
      m.ov.addFloater({ text: 'x', crit: true, color: '#ff6b4a', stroke: false, world: false, size: 33, life: 0.9, rise: 10 });
      const fo = m.ov._floaters[0];
      check('addFloater: explicit options respected', fo.color === '#ff6b4a' && fo.stroke === false && fo.world === false && fo.size === 33 && fo.life === 0.9 && fo.rise === 10);
      m.ov.addFloater({ text: '42' });
      const a = m.ov._floaters[1], b2 = m.ov.addFloater({ text: '42' });
      check('addFloater: seeded jitter differs per floater but deterministic', a.jitter !== b2.jitter, `${a.jitter.toFixed(2)} vs ${b2.jitter.toFixed(2)}`);
      cleanup([m]);
    }

    // ---------- resize ----------
    {
      const m = mk(400, 300, 2);
      const t = m.ctx.getTransform();
      check('resize: backing store = CSS size × dpr', m.c.width === 800 && m.c.height === 600 && m.ov.W === 400 && m.ov.H === 300 && m.ov.dpr === 2, `canvas=${m.c.width}x${m.c.height}`);
      check('resize: base ctx transform scaled by dpr', t.a === 2 && t.d === 2 && t.e === 0 && t.f === 0, `[${t.a},${t.d},${t.e},${t.f}]`);
      m.ov.resize(320, 180, 0);
      check('resize: invalid dpr falls back to 1', m.ov.dpr === 1 && m.c.width === 320 && m.c.height === 180);
      m.ov.resize(320, 180, 1.5);
      check('resize: fractional dpr rounds backing store', m.c.width === 480 && m.c.height === 270 && m.ov.dpr === 1.5);
      // resize after drawing: no stale pixels, floaters still live
      m.ov.addFloater({ text: '9', x: 160, y: 90, life: 1, rise: 0, world: false });
      m.ov.update(0.2); m.ov.render(null, 0);
      m.ov.resize(320, 180, 2);
      const st = stats(m.ctx);
      check('resize: clears backing store, keeps floaters', st.count === 0 && m.ov.count() === 1 && m.c.width === 640, `painted=${st.count}`);
      cleanup([m]);
    }

    // ---------- missing canvas guards ----------
    {
      let threw = null;
      try {
        for (const bad of [null, undefined, {}]) {
          const ov = new mod.Overlay3D(bad);
          ov.resize(100, 100, 2);
          ov.addFloater({ text: 'x', x: 0, y: 0, z: 0 });
          ov.update(0.1);
          ov.render(null, 0);
          ov.clear();
          ov.clearAll();
          if (ov.count() !== 0) throw new Error('count not zero after clearAll');
        }
        const ov2 = new mod.Overlay3D(null);
        ov2.resize(0, 0); ov2.render(null, 0); ov2.clear();
        const c0 = document.createElement('canvas');
        const ov3 = new mod.Overlay3D(c0);
        ov3.resize(0, 0, 1); ov3.addFloater({ text: 'x', world: false }); ov3.render(null, 0);
      } catch (e) { threw = e.message; }
      check('guard: missing/zero-size canvas never throws', threw === null, threw || 'no throw');
    }

    // ---------- projectPoint: perspective ----------
    {
      const cam = new THREE.PerspectiveCamera(50, 300 / 200, 1, 1000);
      cam.position.set(0, 0, 300); cam.lookAt(0, 0, 0);
      const o = { x: 0, y: 0, visible: false };
      const r = mod.projectPoint(0, 0, 0, cam, 300, 200, o);
      check('projectPoint: center → canvas center, writes into out', r === o && o.visible === true && near(o.x, 150, 0.01) && near(o.y, 100, 0.01), JSON.stringify(o));
      const right = mod.projectPoint(100, 0, 0, cam, 300, 200, { x: 0, y: 0, visible: false });
      const up = mod.projectPoint(0, 100, 0, cam, 300, 200, { x: 0, y: 0, visible: false });
      check('projectPoint: +x → right', right.visible && right.x > 150 && near(right.y, 100, 0.01), `(${right.x.toFixed(2)}, ${right.y.toFixed(2)})`);
      check('projectPoint: +y → up (smaller CSS y)', up.visible && near(up.x, 150, 0.01) && up.y < 100, `(${up.x.toFixed(2)}, ${up.y.toFixed(2)})`);

      const behind = mod.projectPoint(0, 0, 400, cam, 300, 200, o);
      check('projectPoint: point behind camera → visible=false (w<0)', behind === o && behind.visible === false && behind.x === 0 && behind.y === 0, JSON.stringify(behind));
      const atCam = mod.projectPoint(0, 0, 300, cam, 300, 200, o);
      check('projectPoint: point on camera plane → visible=false', atCam.visible === false);
      const tooFar = mod.projectPoint(0, 0, -900, cam, 300, 200, o);
      check('projectPoint: beyond far plane (ndc.z>1) → visible=false', tooFar.visible === false);
      const tooNear = mod.projectPoint(0, 0, 299.5, cam, 300, 200, o);
      check('projectPoint: between camera and near plane → visible=false', tooNear.visible === false);
      const noOut = mod.projectPoint(0, 0, 0, cam, 300, 200);
      check('projectPoint: allocates result when out omitted', noOut && noOut.visible === true && typeof noOut.x === 'number');
      const noCam = mod.projectPoint(0, 0, 0, null, 300, 200, o);
      const zeroW = mod.projectPoint(0, 0, 0, cam, 0, 200, o);
      check('projectPoint: null camera / zero size → visible=false', noCam.visible === false && zeroW.visible === false);
      // stale matrices: move camera without calling updateMatrixWorld
      cam.position.set(60, 0, 300); cam.lookAt(60, 0, 0);
      const moved = mod.projectPoint(60, 0, 0, cam, 300, 200, o);
      check('projectPoint: refreshes moved camera matrices', moved.visible && near(moved.x, 150, 0.01) && near(moved.y, 100, 0.01), JSON.stringify(moved));
    }

    // ---------- projectPoint: orthographic ----------
    {
      const cam = new THREE.OrthographicCamera(-150, 150, 100, -100, 1, 1000);
      cam.position.set(0, 0, 500); cam.lookAt(0, 0, 0);
      const o = { x: -1, y: -1, visible: true };
      const r = mod.projectPoint(0, 0, 0, cam, 300, 200, o);
      check('ortho: center maps to canvas center', r.visible && near(r.x, 150, 0.01) && near(r.y, 100, 0.01), JSON.stringify(o));
      const rr = mod.projectPoint(75, 50, 0, cam, 300, 200, o);
      check('ortho: (75,50) → (225,50)', rr.visible && near(rr.x, 225, 0.01) && near(rr.y, 50, 0.01), JSON.stringify(rr));
      const behind = mod.projectPoint(0, 0, 600, cam, 300, 200, o);
      check('ortho: point behind camera → visible=false', behind.visible === false);
    }

    // ---------- world floater: projection, easeOutCubic rise, placement ----------
    {
      const m = mk(400, 300, 1);
      const cam = new THREE.PerspectiveCamera(50, 400 / 300, 1, 2000);
      cam.position.set(0, 0, 300); cam.lookAt(0, 0, 0);
      m.ov.addFloater({ text: '25', x: 0, y: 0, z: 0, size: 20, life: 0.6, rise: 52 });
      m.ov.update(0.15);
      m.ov.render(cam, 0);
      const st = stats(m.ctx);
      const expRise = (1 - Math.pow(1 - 0.25, 3)) * 52; // 30.06 px
      check('world floater: projected to centre and raised by easeOutCubic', st.count > 100 && Math.abs(st.cx - 200) < 14 && Math.abs(st.cy - (150 - expRise)) < 15,
        `cx=${st.cx.toFixed(1)} cy=${st.cy.toFixed(1)} expected≈(200, ${(150 - expRise).toFixed(1)}), px=${st.count}`);
      check('world floater: crisp full-opacity fill drawn', st.maxA >= 250, `maxA=${st.maxA}`);
      cleanup([m]);
    }

    // ---------- screen-space floater (world:false) ----------
    {
      const m = mk(400, 300, 1);
      m.ov.addFloater({ text: '7', x: 100, y: 80, life: 0.6, rise: 0, world: false });
      m.ov.update(0.2);
      m.ov.render(null, 0);
      const st = stats(m.ctx);
      check('screen floater (world:false): drawn at CSS pixel coords', st.count > 50 && Math.abs(st.cx - 100) < 7 && Math.abs(st.cy - 80) < 10, `cx=${st.cx.toFixed(1)} cy=${st.cy.toFixed(1)}`);
      cleanup([m]);
    }

    // ---------- world floater behind camera is not drawn ----------
    {
      const m = mk(300, 200, 1);
      const cam = new THREE.PerspectiveCamera(50, 300 / 200, 1, 1000);
      cam.position.set(0, 0, 100); cam.lookAt(0, 0, 0);
      m.ov.addFloater({ text: '99', x: 0, y: 0, z: 200, size: 30, rise: 0 });
      m.ov.update(0.2); m.ov.render(cam, 0);
      const behindPainted = stats(m.ctx).count;
      m.ov.addFloater({ text: '12', x: 0, y: 0, z: 0, size: 30, rise: 0 });
      m.ov.update(0.13); m.ov.render(cam, 0);
      const painted = stats(m.ctx);
      check('render: world floater behind camera skipped, live one drawn', behindPainted === 0 && painted.count > 100 && m.ov.count() === 2, `behindPainted=${behindPainted}, frontPainted=${painted.count}`);
      // moving the camera flips visibility without manual updateMatrixWorld
      cam.position.set(0, 0, 300); cam.lookAt(0, 0, 0);
      m.ov.render(cam, 0);
      const moved = stats(m.ctx);
      check('render: follows moved camera (no manual matrix update)', moved.count > behindPainted + 100, `painted=${moved.count}`);
      cleanup([m]);
    }

    // ---------- pool cap: 90 live, oldest dropped ----------
    {
      const m = mk(600, 300, 1);
      for (let i = 0; i < 120; i++) {
        if (i === 0) m.ov.addFloater({ text: 'OLD', x: 50, y: 50, size: 24, life: 5, rise: 0, world: false, color: '#ff0000' });
        else m.ov.addFloater({ text: 'NEW', x: 480, y: 220, size: 24, life: 5, rise: 0, world: false });
      }
      const c120 = m.ov.count();
      m.ov.addFloater({ text: 'NEW', x: 480, y: 220, size: 24, life: 5, rise: 0, world: false });
      for (let i = 0; i < 200; i++) m.ov.addFloater({ text: 'NEW', x: 480, y: 220, size: 24, life: 5, rise: 0, world: false });
      const c320 = m.ov.count();
      m.ov.update(0.2); m.ov.render(null, 0);
      const oldRegion = stats(m.ctx, 0, 0, 150, 110);
      const newRegion = stats(m.ctx, 380, 170, 200, 100);
      check('pool cap: 90 live after 120 adds, stays 90 after 320', c120 === 90 && c320 === 90, `after120=${c120}, after320=${c320}`);
      check('pool cap: oldest floater dropped, newest drawn', oldRegion.count === 0 && newRegion.count > 50, `oldRegion px=${oldRegion.count}, newRegion px=${newRegion.count}`);
      cleanup([m]);
    }

    // ---------- update: expiration + robustness ----------
    {
      const m = mk(300, 200, 1);
      m.ov.addFloater({ text: 'a', x: 100, y: 100, life: 0.2, world: false });
      m.ov.addFloater({ text: 'b', x: 120, y: 100, life: 0.4, world: false });
      m.ov.addFloater({ text: 'c', x: 140, y: 100, life: 0.4, world: false });
      m.ov.update(0.1); const c1 = m.ov.count();
      m.ov.update(0.15); const c2 = m.ov.count();
      const keptTexts = m.ov._floaters.map((f) => f.text).join('');
      m.ov.update(-1); m.ov.update(NaN); m.ov.update(0); m.ov.update(undefined); const c3 = m.ov.count();
      m.ov.update(0.5); const c4 = m.ov.count();
      m.ov.render(null, 0);
      const c5 = stats(m.ctx).count;
      check('update: expires floaters at life end, ignores bad dt', c1 === 3 && c2 === 2 && keptTexts === 'bc' && c3 === 2 && c4 === 0 && c5 === 0, `${c1},${c2},${keptTexts},${c3},${c4},${c5}`);
      // t advances by dt exactly
      m.ov.addFloater({ text: 't', life: 1 }); m.ov.update(0.123); m.ov.update(0.2);
      check('update: t accumulates dt', near(m.ov._floaters[0].t, 0.323, 1e-9), String(m.ov._floaters[0].t));
      m.ov.clearAll();
      // exact boundary: t === life expires
      m.ov.addFloater({ text: 'x', life: 0.5 }); m.ov.update(0.25); m.ov.update(0.25);
      check('update: t >= life is dropped (exact boundary)', m.ov.count() === 0);
      cleanup([m]);
    }

    // ---------- clear / clearAll ----------
    {
      const m = mk(300, 200, 1);
      m.ov.addFloater({ text: '11', x: 150, y: 100, world: false, rise: 0, life: 2 });
      m.ov.addFloater({ text: '22', x: 160, y: 100, world: false, rise: 0, life: 2 });
      m.ov.update(0.2); m.ov.render(null, 0);
      const before = stats(m.ctx).count;
      m.ov.clear();
      const afterClear = stats(m.ctx).count;
      m.ov.render(null, 0);
      const afterRender = stats(m.ctx).count;
      m.ov.clearAll();
      const cnt = m.ov.count();
      m.ov.render(null, 0);
      const afterAll = stats(m.ctx).count;
      check('clear(): wipes pixels, keeps floaters', before > 100 && afterClear === 0 && afterRender > 100, `${before} → ${afterClear} → ${afterRender}`);
      check('clearAll(): drops all floaters and canvas stays clean', cnt === 0 && afterAll === 0, `count=${cnt}, px=${afterAll}`);
      // recycle + reuse still works after clearAll
      m.ov.addFloater({ text: '33', x: 150, y: 100, world: false, rise: 0, life: 2 });
      m.ov.update(0.2); m.ov.render(null, 0);
      check('clearAll(): overlay reusable afterwards', m.ov.count() === 1 && stats(m.ctx).count > 50);
      cleanup([m]);
    }

    // ---------- stroke on/off ----------
    {
      const m = mk(400, 300, 1);
      m.ov.addFloater({ text: 'OK', x: 200, y: 150, size: 30, life: 1, rise: 0, world: false, color: '#ffd24a', stroke: false });
      m.ov.update(0.2); m.ov.render(null, 0);
      const noStroke = classify(m.ctx);
      m.ov.clearAll();
      m.ov.addFloater({ text: 'OK', x: 200, y: 150, size: 30, life: 1, rise: 0, world: false, color: '#ffd24a', stroke: true });
      m.ov.update(0.2); m.ov.render(null, 0);
      const withStroke = classify(m.ctx);
      check('stroke:false draws pure fill (no ink pixels)', noStroke.ink === 0 && noStroke.gold > 200, JSON.stringify(noStroke));
      check('stroke:true draws thick dark ink outline', withStroke.ink > 200 && withStroke.gold > 200, JSON.stringify(withStroke));
      cleanup([m]);
    }

    // ---------- crit styling: bigger, gold, thicker stroke, star burst ----------
    {
      const m = mk(500, 300, 1);
      m.ov.addFloater({ text: '136!', x: 250, y: 150, size: 22, life: 1, rise: 0, world: false });
      m.ov.update(0.2); m.ov.render(null, 0);
      const nStats = stats(m.ctx), nCls = classify(m.ctx);
      m.ov.clearAll();
      m.ov.addFloater({ text: '136!', x: 250, y: 150, size: 22, life: 1, rise: 0, world: false, crit: true });
      m.ov.update(0.2); m.ov.render(null, 0);
      const cStats = stats(m.ctx), cCls = classify(m.ctx);
      check('crit: larger than normal (same base size)', cStats.w > nStats.w * 1.2 && cStats.h > nStats.h * 1.2 && cStats.count > nStats.count * 1.5,
        `normal ${nStats.w}x${nStats.h} (${nStats.count}px) vs crit ${cStats.w}x${cStats.h} (${cStats.count}px)`);
      check('crit: gold fill dominant (#ffd24a)', cCls.gold > cCls.cream * 1.5 && cCls.gold > nCls.gold * 1.8 && nCls.cream > nCls.gold, `normal=${JSON.stringify(nCls)} crit=${JSON.stringify(cCls)}`);
      check('crit: thicker ink stroke + star burst', cCls.ink > nCls.ink * 1.3, `ink normal=${nCls.ink} crit=${cCls.ink}`);
      cleanup([m]);
    }

    // ---------- pop scale (t=0 vs t>=0.12) ----------
    {
      const m = mk(400, 300, 1);
      m.ov.addFloater({ text: '25', x: 200, y: 150, size: 20, life: 1, rise: 0, world: false });
      m.ov.update(0.001); m.ov.render(null, 0);
      const p0 = stats(m.ctx);
      m.ov.update(0.13); m.ov.render(null, 0);
      const p1 = stats(m.ctx);
      check('pop: starts scaled up (1.48× at t≈0) and settles by 0.12s', p0.w > p1.w * 1.3 && p0.h > p1.h * 1.25, `t≈0: ${p0.w}x${p0.h} → t=0.131: ${p1.w}x${p1.h}`);
      cleanup([m]);
    }

    // ---------- fade in last 28% ----------
    {
      const m = mk(400, 300, 1);
      m.ov.addFloater({ text: '45', x: 200, y: 150, size: 28, life: 1, rise: 0, world: false });
      m.ov.update(0.5); m.ov.render(null, 0);
      const full = stats(m.ctx);
      const fullData = m.ctx.getImageData(0, 0, 400, 300).data;
      m.ov.update(0.36); m.ov.render(null, 0); // t=0.86 → alpha 0.5 (ink 0.25)
      const half = stats(m.ctx);
      const halfData = m.ctx.getImageData(0, 0, 400, 300).data;
      // classify pixels from the full-opacity frame: outer ink ring vs fill interior
      let inkN = 0, inkSum = 0, fillN = 0, fillA = 0, fillR = 0;
      for (let i = 0; i < fullData.length; i += 4) {
        const r = fullData[i], g = fullData[i + 1], b = fullData[i + 2], a = fullData[i + 3];
        if (a > 200 && r < 60 && g < 50 && b < 40) { inkN++; inkSum += halfData[i + 3]; }
        if (a > 200 && r > 232 && g > 224 && b > 190) { fillN++; fillA += halfData[i + 3]; fillR += halfData[i]; }
      }
      const inkMeanA = inkSum / inkN, fillMeanA = fillA / fillN, fillMeanR = fillR / fillN;
      const ratio = half.sum / full.sum;
      check('fade: full opacity until 72%, ≈50% fade at 86%', full.maxA >= 250 && half.sum < full.sum * 0.62 && half.sum > full.sum * 0.3, `alpha-weighted sum ratio=${ratio.toFixed(3)}, inkMeanA=${inkMeanA.toFixed(1)}, fillMeanA=${fillMeanA.toFixed(1)}`);
      check('fade: fill stays clean (no ink bleeding through) & outline fades', fillMeanA > 160 && fillMeanA < 215 && fillMeanR > 185 && inkMeanA > 38 && inkMeanA < 90,
        `fill alpha=${fillMeanA.toFixed(1)} red=${fillMeanR.toFixed(1)} (full 255), outline alpha=${inkMeanA.toFixed(1)} vs full 242`);
      m.ov.update(0.149); m.ov.render(null, 0); // t=1.009 → expired
      const late = stats(m.ctx);
      check('fade: floater expires right after life (canvas clean)', m.ov.count() === 0 && late.count === 0, `count=${m.ov.count()}, px=${late.count}`);
      cleanup([m]);
    }

    // ---------- render robustness / state hygiene ----------
    {
      const m = mk(300, 200, 1);
      let threw = null;
      try {
        m.ov.render(); m.ov.render(null, NaN); m.ov.update(0.1); m.ov.render(null, undefined); m.ov.clear();
        m.ov.addFloater({ text: '55', x: 0, y: 0, z: 0, world: true, life: 5 });
        m.ov.update(0.2); m.ov.render(null, 0); // world floater but no camera → skipped, no throw
        m.ov.render(cam0(), 0);
      } catch (e) { threw = e.message; }
      function cam0() { const c = new THREE.PerspectiveCamera(50, 1.5, 1, 1000); c.position.set(0, 0, 300); c.lookAt(0, 0, 0); return c; }
      const st = stats(m.ctx);
      check('render: tolerates missing camera with world floaters', threw === null && st.count > 50, threw || `px=${st.count}`);
      const t = m.ctx.getTransform();
      check('render: leaves ctx transform clean (dpr base, alpha 1)', t.a === 1 && t.d === 1 && t.e === 0 && t.f === 0 && m.ctx.globalAlpha === 1, `[${t.a},${t.d},${t.e},${t.f}] alpha=${m.ctx.globalAlpha}`);
      // off-screen culling sanity: floater far outside canvas isn't painted (and doesn't break)
      m.ov.clearAll(); m.ctx.clearRect(0, 0, 300, 200);
      m.ov.addFloater({ text: 'x', x: -5000, y: -5000, life: 5, rise: 0, world: false });
      m.ov.update(0.2); m.ov.render(null, 0);
      check('render: far off-screen floater doesn\'t paint', stats(m.ctx).count === 0 && m.ov.count() === 1);
      cleanup([m]);
    }

    // ---------- high-DPI crispness: dpr 2 rasterises at device resolution, not upscaled ----------
    {
      const drawCrit = (dpr) => {
        const m = mk(400, 300, dpr);
        m.ov.addFloater({ text: '136!', x: 200, y: 150, size: 24, life: 1, rise: 0, world: false, crit: true });
        m.ov.update(0.2); m.ov.render(null, 0);
        const d = m.ctx.getImageData(0, 0, m.c.width, m.c.height).data;
        let opaque = 0, edge = 0;
        for (let i = 3; i < d.length; i += 4) { if (d[i] >= 250) opaque++; else if (d[i] > 8) edge++; }
        const st = stats(m.ctx);
        cleanup([m]);
        return { opaque, edge, ratio: edge / opaque, wCss: st.w / dpr, hCss: st.h / dpr, cw: m.c.width };
      };
      const a = drawCrit(1), b = drawCrit(2);
      const areaScale = b.opaque / a.opaque;
      check('hidpi: dpr 2 backing store, same CSS footprint, ~4× device pixels', b.cw === 800 && Math.abs(b.wCss - a.wCss) <= 4 && Math.abs(b.hCss - a.hCss) <= 4 && areaScale > 2.8 && areaScale < 4.8,
        `dpr1 ${a.wCss}x${a.hCss}css/${a.opaque}px → dpr2 ${b.wCss}x${b.hCss}css/${b.opaque}px (×${areaScale.toFixed(2)})`);
      check('hidpi: AA band does not grow relative to fill (native-res, crisp)', b.ratio <= a.ratio * 1.3, `edge/opaque dpr1=${a.ratio.toFixed(3)} dpr2=${b.ratio.toFixed(3)}`);
    }

    // ---------- performance: 60 live floaters ----------
    {
      const perfRun = (W, H, dpr) => {
        const m = mk(W, H, dpr);
        const cam = new THREE.PerspectiveCamera(40, W / H, 1, 3000);
        cam.position.set(0, 120, 700); cam.lookAt(0, 60, 0);
        cam.updateMatrixWorld();
        const texts = ['18', '27', '136!', 'TAMENG PECAH!', 'ES TEH! +24 HP', 'BONCOS!', '31', '45'];
        for (let i = 0; i < 60; i++) {
          const crit = i % 6 === 2;
          m.ov.addFloater({
            text: texts[i % texts.length], crit,
            x: -250 + (i % 10) * 56, y: 60 + Math.floor(i / 10) * 34 + (i % 3) * 7, z: -140 + (i % 5) * 55,
            size: crit ? 22 : 18 + (i % 4), life: 10, rise: 52,
          });
        }
        m.ov.update(0.2);
        for (let k = 0; k < 15; k++) m.ov.render(cam, k * 0.016); // warmup (JIT + glyph cache)
        let best = Infinity, worst = 0, total = 0;
        const N = 120;
        for (let k = 0; k < N; k++) {
          const t0 = performance.now();
          m.ov.render(cam, k * 0.016);
          const dtMs = performance.now() - t0;
          total += dtMs; if (dtMs < best) best = dtMs; if (dtMs > worst) worst = dtMs;
        }
        // update cost for 60
        const t1 = performance.now();
        for (let k = 0; k < 200; k++) m.ov.update(0.0001);
        const upd = (performance.now() - t1) / 200;
        cleanup([m]);
        return { avg: total / N, best, worst, upd };
      };
      const p1 = perfRun(1280, 720, 1);
      const p2 = perfRun(1440, 900, 2);
      out.push({
        name: 'perf: 60 floaters (mixed crit/callouts) — 1280x720 @1x avg render < 0.6ms',
        ok: p1.avg < 0.6,
        detail: `avg=${p1.avg.toFixed(3)}ms best=${p1.best.toFixed(3)}ms worst=${p1.worst.toFixed(3)}ms, update=${(p1.upd * 1000).toFixed(1)}µs`,
      });
      out.push({
        name: 'perf: 60 floaters — 1440x900 @2x avg render < 1.0ms',
        ok: p2.avg < 1.0,
        detail: `avg=${p2.avg.toFixed(3)}ms best=${p2.best.toFixed(3)}ms worst=${p2.worst.toFixed(3)}ms`,
      });
    }

    return out;
  });
  for (const r of unit) check(r.name, r.ok, r.detail);

  // =====================================================================
  // 3) HiDPI screenshots (1280x800 @ dpr 2) + closeup crops
  // =====================================================================
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const page2 = await ctx2.newPage();
  watch(page2, '[hidpi] ');
  await page2.goto(URL, { waitUntil: 'networkidle' });
  await page2.waitForFunction(() => window.__ready === true, null, { timeout: 15000 });
  const hi = await page2.evaluate(() => {
    const P = window.__preview;
    P.pause();
    const r = P.run(0.18);
    return { ...r, size: [P.overlay.W, P.overlay.H, P.overlay.dpr], canvas: [document.getElementById('fx-canvas').width, document.getElementById('fx-canvas').height], dpr: window.devicePixelRatio };
  });
  check('hidpi: overlay backing store matches devicePixelRatio 2', hi.size[2] === 2 && hi.canvas[0] === 2560 && hi.canvas[1] === 1600 && hi.dpr === 2, JSON.stringify(hi));
  await page2.screenshot({ path: path.join(OUT, '3d_overlay_hidpi.png') });
  await page2.screenshot({ path: path.join(OUT, '3d_overlay_closeup.png'), clip: { x: 430, y: 60, width: 560, height: 360 } });
  await page2.screenshot({ path: path.join(OUT, '3d_overlay_closeup_left.png'), clip: { x: 150, y: 190, width: 420, height: 260 } });
  console.log('saved 3d_overlay_hidpi.png, 3d_overlay_closeup.png, 3d_overlay_closeup_left.png');
  await ctx2.close();

  // ---------- console/page errors ----------
  check('zero console/page errors', errors.length === 0, errors.length ? errors.join(' | ') : 'clean');
} catch (e) {
  console.error('HARNESS ERROR:', e.stack || e.message);
  results.push({ name: 'harness', ok: false, detail: e.message });
} finally {
  if (browser) await browser.close();
  stopServer();
  await sleep(150);
}

const failed = results.filter((r) => !r.ok);
console.log(`\n==== ${results.length - failed.length}/${results.length} checks passed ====`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(' -', f.name, '::', f.detail);
  process.exitCode = 1;
}
