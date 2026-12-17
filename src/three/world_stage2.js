// SATRIA AMUK 3D — STAGE 2: DERMAGA LINTAH
// Corrupt night harbor in the rain — neon / teal / noir.
// World units = legacy 2D data px. Arena x 0..2200, z 0..1400, y up. Ground plane y=0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toonMat, basicMat, addOutline, canvasTexture, mulberry32, inkMat, TAU } from './kit.js';

const INK = 0x040c15;
const F_DISP = "Impact, 'Arial Black', 'Helvetica Neue', sans-serif";
const F_COND = "'Arial Narrow', Impact, 'Helvetica Neue', sans-serif";

// ---------------------------------------------------------------------------
// Deterministic animation helpers
// ---------------------------------------------------------------------------
function flicker(t, seed) {
  const base = 0.93 + 0.05 * Math.sin(t * 2.3 + seed) + 0.03 * Math.sin(t * 7.1 + seed * 2.7);
  const k = Math.floor(t * 9 + seed * 13.7);
  const h = Math.sin(k * 127.1 + seed * 311.7) * 43758.5453;
  const f = h - Math.floor(h);
  const dip = f > 0.93 ? 0.42 : (f > 0.88 ? 0.74 : 1);
  return Math.max(0.18, base * dip);
}

function lightningEnv(t) {
  const x = ((t % 7) + 7) % 7;
  let v = Math.exp(-Math.pow((x - 5.95) / 0.05, 2));
  v = Math.max(v, 0.72 * Math.exp(-Math.pow((x - 6.18) / 0.07, 2)));
  v = Math.max(v, 0.26 * Math.exp(-Math.pow((x - 6.55) / 0.17, 2)));
  return Math.min(1, v);
}

// ---------------------------------------------------------------------------
// Geometry merge helpers
// ---------------------------------------------------------------------------
function pushPart(list, geo, pos = [0, 0, 0], quat = null, rot = null, scale = null) {
  const m = new THREE.Matrix4();
  const q = quat ? quat.clone() : new THREE.Quaternion();
  if (rot) q.setFromEuler(new THREE.Euler(rot[0] || 0, rot[1] || 0, rot[2] || 0));
  m.compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]), q,
    new THREE.Vector3(scale ? scale[0] : 1, scale ? scale[1] : 1, scale ? scale[2] : 1)
  );
  geo.applyMatrix4(m);
  list.push(geo);
  return geo;
}
function boxTo(list, w, h, d, x, y, z, rot = null) { return pushPart(list, new THREE.BoxGeometry(w, h, d), [x, y, z], null, rot); }
function cylTo(list, rt, rb, h, seg, x, y, z, rot = null) { return pushPart(list, new THREE.CylinderGeometry(rt, rb, h, seg), [x, y, z], null, rot); }
function torusTo(list, r, tube, rs, ts, x, y, z, rot = null) { return pushPart(list, new THREE.TorusGeometry(r, tube, rs, ts), [x, y, z], null, rot); }
function sphTo(list, r, ws, hs, x, y, z, scale = null) { return pushPart(list, new THREE.SphereGeometry(r, ws, hs), [x, y, z], null, null, scale); }
function flatTo(list, w, h, x, y, z, spin = 0) {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spin)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2));
  return pushPart(list, new THREE.PlaneGeometry(w, h), [x, y, z], q);
}
function beamTo(list, a, b, thick = 8, thick2 = null) {
  const va = new THREE.Vector3(a[0], a[1], a[2]), vb = new THREE.Vector3(b[0], b[1], b[2]);
  const dir = new THREE.Vector3().subVectors(vb, va);
  const len = dir.length();
  const g = new THREE.BoxGeometry(thick, len, thick2 == null ? thick : thick2);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return pushPart(list, g, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q);
}
function buildMerged(list, material, opts = {}) {
  if (!list.length) return null;
  const merged = mergeGeometries(list, false);
  list.forEach((g) => { try { g.dispose(); } catch (_) { /* ignore */ } });
  list.length = 0;
  if (!merged) return null;
  const mesh = new THREE.Mesh(merged, material);
  if (opts.pos) mesh.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
  mesh.castShadow = !!opts.castShadow;
  mesh.receiveShadow = !!opts.receiveShadow;
  if (opts.renderOrder !== undefined) mesh.renderOrder = opts.renderOrder;
  if (opts.name) mesh.name = opts.name;
  return mesh;
}
function flatPlane(w, h) {
  const g = new THREE.PlaneGeometry(w, h);
  g.rotateX(-Math.PI / 2);
  return g;
}

// ---------------------------------------------------------------------------
// Textures
// ---------------------------------------------------------------------------
function makeGroundTexture() {
  const W = 2048, H = 1440, X0 = -250, Z0 = -250, WW = 2700, WD = 1900;
  const su = W / WW, sv = H / WD;
  const px = (x) => (x - X0) * su, pz = (z) => (z - Z0) * sv;
  const rng = mulberry32(0xD0C2);
  return canvasTexture(W, H, (ctx) => {
    // 1. wet concrete base
    ctx.fillStyle = '#173b4b'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) {
      const x = rng() * W, y = rng() * H, r = 120 + rng() * 260;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const col = rng() < 0.5 ? '10,30,44' : (rng() < 0.6 ? '34,82,98' : '18,52,68');
      g.addColorStop(0, `rgba(${col},${0.18 + rng() * 0.2})`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // grain
    for (let i = 0; i < 9000; i++) {
      const x = rng() * W, y = rng() * H, s = 1 + rng() * 2.2;
      ctx.fillStyle = rng() < 0.5 ? `rgba(190,235,245,${0.03 + rng() * 0.05})` : `rgba(2,10,18,${0.05 + rng() * 0.08})`;
      ctx.fillRect(x, y, s, s);
    }
    // slab tints + joints grid
    const vx = [-40, 200, 440, 680, 920, 1160, 1400, 1640, 1880, 2120, 2190];
    const hz = [184, 400, 610, 820, 1030, 1240, 1465];
    for (let i = 0; i < vx.length - 1; i++) for (let j = 0; j < hz.length - 1; j++) {
      ctx.fillStyle = rng() < 0.5 ? `rgba(120,210,225,${0.02 + rng() * 0.035})` : `rgba(2,12,20,${0.03 + rng() * 0.05})`;
      ctx.fillRect(px(vx[i]), pz(hz[j]), px(vx[i + 1]) - px(vx[i]), pz(hz[j + 1]) - pz(hz[j]));
    }
    // oil stains
    for (let i = 0; i < 22; i++) {
      const x = rng() * W, y = rng() * H, rx = 30 + rng() * 90, ry = rx * (0.35 + rng() * 0.4);
      const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
      g.addColorStop(0, `rgba(3,12,20,${0.26 + rng() * 0.22})`); g.addColorStop(0.7, 'rgba(3,12,20,.12)'); g.addColorStop(1, 'rgba(3,12,20,0)');
      ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx); ctx.translate(-x, -y); ctx.fillStyle = g; ctx.fillRect(x - rx, y - rx, rx * 2, rx * 2); ctx.restore();
    }
    // rust blooms
    for (let i = 0; i < 16; i++) {
      const x = 60 + rng() * (W - 120);
      const y = rng() < 0.5 ? pz(160) + (rng() - 0.3) * 140 : rng() * H;
      const r = 26 + rng() * 66;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(132,66,34,${0.26 + rng() * 0.22})`); g.addColorStop(0.55, 'rgba(110,54,28,.14)'); g.addColorStop(1, 'rgba(110,54,28,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r * 0.8, r * 2, r * 1.6);
    }
    // cracks
    ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      let x = px(-20 + rng() * 2140), y = pz(200 + rng() * 1240);
      ctx.strokeStyle = `rgba(3,10,17,${0.32 + rng() * 0.25})`; ctx.lineWidth = 1 + rng() * 1.6;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (rng() - 0.5) * 46; y += (rng() - 0.3) * 26; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    // lane dashed lines
    const dash = (zc, col) => { for (let x = 140; x < 2100; x += 196) { ctx.fillStyle = col; ctx.fillRect(px(x), pz(zc) - 5, 108 * su, 10); } };
    dash(560, 'rgba(214,196,148,.30)');
    dash(1062, 'rgba(214,196,148,.27)');
    // arrows (north = up)
    const arrow = (wx, wz, col, rot = 0, sc = 1) => {
      const x = px(wx), y = pz(wz);
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc); ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(22, -4); ctx.lineTo(8, -4); ctx.lineTo(8, 28); ctx.lineTo(-8, 28); ctx.lineTo(-8, -4); ctx.lineTo(-22, -4); ctx.closePath(); ctx.fill();
      ctx.restore();
    };
    arrow(780, 1215, 'rgba(214,196,148,.30)', 0, 1.15);
    arrow(1460, 1215, 'rgba(214,196,148,.30)', 0, 1.15);
    arrow(1100, 1235, 'rgba(120,215,230,.20)', 0, 1.25);
    arrow(150, 800, 'rgba(214,196,148,.22)', -Math.PI / 2, 0.9);
    arrow(2060, 800, 'rgba(214,196,148,.22)', Math.PI / 2, 0.9);
    // faded stencil numbers
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(160,225,235,.105)'; ctx.font = `900 228px ${F_DISP}`;
    ctx.fillText('01', px(255), pz(392));
    ctx.fillText('02', px(1960), pz(392));
    ctx.fillStyle = 'rgba(160,225,235,.075)'; ctx.font = `900 300px ${F_DISP}`;
    ctx.fillText('02', px(1100), pz(1392));
    ctx.fillStyle = 'rgba(240,222,186,.16)'; ctx.font = `700 46px ${F_COND}`;
    try { ctx.letterSpacing = '10px'; } catch (_) { /* ignore */ }
    ctx.fillText('DERMAGA 02  •  TANJUNG LINTAH', px(1100), pz(1418));
    ctx.fillStyle = 'rgba(55,230,224,.10)'; ctx.font = `900 120px ${F_DISP}`;
    ctx.fillText('LINTAH', px(1100), pz(470));
    try { ctx.letterSpacing = '0px'; } catch (_) { /* ignore */ }
    // expansion joints
    for (const x of vx) {
      ctx.strokeStyle = 'rgba(4,14,22,.74)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(px(x), pz(184)); ctx.lineTo(px(x), pz(1465)); ctx.stroke();
      ctx.strokeStyle = 'rgba(140,210,225,.16)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(px(x) + 2.5, pz(184)); ctx.lineTo(px(x) + 2.5, pz(1465)); ctx.stroke();
    }
    for (const z of hz) {
      ctx.strokeStyle = 'rgba(4,14,22,.74)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(px(-40), pz(z)); ctx.lineTo(px(2190), pz(z)); ctx.stroke();
      ctx.strokeStyle = 'rgba(140,210,225,.16)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(px(-40), pz(z) + 2.5); ctx.lineTo(px(2190), pz(z) + 2.5); ctx.stroke();
    }
    // hazard band on north apron
    const hy0 = pz(150), hy1 = pz(184), hx0 = px(36), hx1 = px(2144), bh = hy1 - hy0;
    ctx.save(); ctx.beginPath(); ctx.rect(hx0, hy0, hx1 - hx0, bh); ctx.clip();
    ctx.fillStyle = 'rgba(206,158,54,.62)'; ctx.fillRect(hx0, hy0, hx1 - hx0, bh);
    ctx.fillStyle = 'rgba(6,14,22,.76)';
    for (let x = hx0 - bh; x < hx1 + bh; x += 30) {
      ctx.beginPath(); ctx.moveTo(x, hy1); ctx.lineTo(x + 15, hy1); ctx.lineTo(x + 15 + bh, hy0); ctx.lineTo(x + bh, hy0); ctx.closePath(); ctx.fill();
    }
    for (let i = 0; i < 110; i++) {
      ctx.fillStyle = `rgba(23,59,75,${0.25 + rng() * 0.45})`;
      ctx.fillRect(hx0 + rng() * (hx1 - hx0), hy0 + rng() * bh, 6 + rng() * 34, 2 + rng() * bh * 0.5);
    }
    ctx.restore();

    // teak strips
    const teakPal = ['#3a2a1e', '#46301f', '#33241a', '#402c21', '#4b3523', '#2e2019'];
    const drawTeakV = (x0, x1) => {
      const pw = 23 * su;
      for (let x = px(x0); x < px(x1); x += pw) {
        ctx.fillStyle = teakPal[Math.floor(rng() * teakPal.length)];
        ctx.fillRect(x, 0, pw + 1, H);
        for (let g = 0; g < 4; g++) {
          ctx.strokeStyle = `rgba(12,7,4,${0.12 + rng() * 0.16})`; ctx.lineWidth = 1;
          const gx = x + 3 + rng() * (pw - 6);
          ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx + (rng() - 0.5) * 8, H); ctx.stroke();
        }
        let y = rng() * 160;
        while (y < H) { ctx.fillStyle = 'rgba(8,5,3,.7)'; ctx.fillRect(x, y, pw, 2); y += 180 + rng() * 260; }
        ctx.fillStyle = 'rgba(8,5,4,.82)'; ctx.fillRect(x, 0, 2, H);
        ctx.fillStyle = 'rgba(195,155,110,.10)'; ctx.fillRect(x + 2, 0, 1.5, H);
        for (let k = 0; k < 5; k++) { ctx.fillStyle = 'rgba(6,10,14,.6)'; ctx.fillRect(x + pw * 0.5 - 1.5, rng() * H, 3, 3); }
      }
      const g = ctx.createLinearGradient(px(x0), 0, px(x1), 0);
      g.addColorStop(0, 'rgba(40,190,215,.15)'); g.addColorStop(0.5, 'rgba(40,190,215,.04)'); g.addColorStop(1, 'rgba(2,10,18,.22)');
      ctx.fillStyle = g; ctx.fillRect(px(x0), 0, px(x1) - px(x0), H);
    };
    const drawTeakH = (z0, z1) => {
      const ph = 22 * sv;
      for (let y = pz(z0); y < pz(z1); y += ph) {
        ctx.fillStyle = teakPal[Math.floor(rng() * teakPal.length)];
        ctx.fillRect(0, y, W, ph + 1);
        for (let g = 0; g < 3; g++) {
          ctx.strokeStyle = `rgba(12,7,4,${0.12 + rng() * 0.16})`; ctx.lineWidth = 1;
          const gy = y + 3 + rng() * (ph - 6);
          ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy + (rng() - 0.5) * 6); ctx.stroke();
        }
        let x = rng() * 220;
        while (x < W) { ctx.fillStyle = 'rgba(8,5,3,.7)'; ctx.fillRect(x, y, 2, ph); x += 200 + rng() * 280; }
        ctx.fillStyle = 'rgba(8,5,4,.82)'; ctx.fillRect(0, y, W, 2);
        ctx.fillStyle = 'rgba(195,155,110,.10)'; ctx.fillRect(0, y + 2, W, 1.5);
      }
      const g = ctx.createLinearGradient(0, pz(z0), 0, pz(z1));
      g.addColorStop(0, 'rgba(40,190,215,.12)'); g.addColorStop(0.6, 'rgba(2,10,18,.10)'); g.addColorStop(1, 'rgba(2,10,18,.30)');
      ctx.fillStyle = g; ctx.fillRect(0, pz(z0), W, pz(z1) - pz(z0));
    };
    drawTeakV(-250, 20);
    drawTeakV(2185, 2450);
    drawTeakH(1466, 1650);
    // seam highlights between concrete & teak
    ctx.fillStyle = 'rgba(150,215,228,.22)'; ctx.fillRect(px(20), 0, 2, pz(1466)); ctx.fillRect(px(2185), 0, 2, pz(1466));
    ctx.fillStyle = 'rgba(4,12,20,.8)'; ctx.fillRect(px(23), 0, 3, pz(1466)); ctx.fillRect(px(2182), 0, 3, pz(1466));
    // soft vignette toward dock edges
    let g = ctx.createLinearGradient(0, 0, px(120), 0); g.addColorStop(0, 'rgba(2,9,16,.42)'); g.addColorStop(1, 'rgba(2,9,16,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, px(120), H);
    g = ctx.createLinearGradient(px(2080), 0, W, 0); g.addColorStop(0, 'rgba(2,9,16,0)'); g.addColorStop(1, 'rgba(2,9,16,.42)'); ctx.fillStyle = g; ctx.fillRect(px(2080), 0, W - px(2080), H);
    g = ctx.createLinearGradient(0, 0, 0, pz(110)); g.addColorStop(0, 'rgba(2,9,16,.5)'); g.addColorStop(1, 'rgba(2,9,16,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, pz(110));
  }, { srgb: true, anisotropy: 8 });
}

function makeWaterTexture() {
  const rng = mulberry32(4411);
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#05192a'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 10; i++) {
      const y = (i + 0.5) * h / 10 + (rng() - 0.5) * 20;
      const g = ctx.createLinearGradient(0, y - 20, 0, y + 20);
      g.addColorStop(0, 'rgba(12,52,74,0)'); g.addColorStop(0.5, `rgba(14,60,84,${0.35 + rng() * 0.2})`); g.addColorStop(1, 'rgba(12,52,74,0)');
      ctx.fillStyle = g; ctx.fillRect(0, y - 20, w, 40);
    }
    for (let i = 0; i < 130; i++) {
      const x = rng() * w, y = rng() * h, len = 30 + rng() * 90, amp = 2 + rng() * 4, lw = 1.5 + rng() * 2.5;
      const light = rng() < 0.45;
      ctx.strokeStyle = light ? `rgba(70,170,200,${0.10 + rng() * 0.22})` : `rgba(2,10,20,${0.25 + rng() * 0.3})`;
      ctx.lineWidth = lw; ctx.lineCap = 'round';
      for (const off of [-w, 0, w]) {
        ctx.beginPath(); ctx.moveTo(x + off, y);
        ctx.bezierCurveTo(x + off + len * 0.3, y - amp, x + off + len * 0.6, y + amp, x + off + len, y); ctx.stroke();
      }
    }
  }, { srgb: true, repeat: [7, 7], anisotropy: 4 });
}

function makeGlintTexture() {
  const rng = mulberry32(8821);
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round';
    for (let i = 0; i < 40; i++) {
      const x = rng() * w, y = rng() * h, len = 16 + rng() * 80, lw = 1.5 + rng() * 2.5;
      const col = rng() < 0.65 ? '150,230,245' : '255,255,255';
      ctx.strokeStyle = `rgba(${col},${0.35 + rng() * 0.5})`; ctx.lineWidth = lw;
      ctx.shadowColor = `rgba(${col},.9)`; ctx.shadowBlur = 6;
      for (const off of [-w, 0, w]) { ctx.beginPath(); ctx.moveTo(x + off, y); ctx.lineTo(x + off + len, y); ctx.stroke(); }
    }
  }, { srgb: true, repeat: [5, 5] });
}

function makeGlowTexture() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.22, 'rgba(255,255,255,.78)');
    g.addColorStop(0.5, 'rgba(255,255,255,.30)');
    g.addColorStop(0.78, 'rgba(255,255,255,.07)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }, { srgb: true });
}

function makeStreakTexture() {
  return canvasTexture(128, 32, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.save(); ctx.translate(w / 2, h / 2); ctx.scale(1, 0.2);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 62);
    g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.45, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 62, 0, TAU); ctx.fill(); ctx.restore();
  }, { srgb: true });
}

function makeConeTexture() {
  return canvasTexture(64, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.22, 'rgba(255,255,255,.44)');
    g.addColorStop(0.62, 'rgba(255,255,255,.13)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }, { srgb: true });
}

function makeMistTexture() {
  const rng = mulberry32(5150);
  return canvasTexture(256, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.save(); ctx.filter = 'blur(9px)';
    for (let i = 0; i < 16; i++) {
      const x = w * 0.5 + (rng() - 0.5) * w * 0.55, y = h * 0.55 + (rng() - 0.5) * h * 0.42;
      const rx = 28 + rng() * 46, ry = 12 + rng() * 18;
      ctx.fillStyle = `rgba(255,255,255,${0.10 + rng() * 0.12})`;
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }, { srgb: true });
}

function makeChainTexture() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(165,205,218,.95)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (let i = -h; i < w + h; i += 16) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + h, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i - h, h); ctx.stroke();
    }
  }, { srgb: true, repeat: [4, 2] });
}

function makePuddleTexture() {
  const rng = mulberry32(771);
  return canvasTexture(256, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.save(); ctx.filter = 'blur(5px)'; ctx.fillStyle = 'rgba(255,255,255,.96)';
    for (let i = 0; i < 10; i++) {
      ctx.beginPath();
      ctx.ellipse(w / 2 + (rng() - 0.5) * 96, h / 2 + (rng() - 0.5) * 36, 26 + rng() * 34, 13 + rng() * 15, rng() - 0.5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }, { srgb: true });
}

function makeReflectionTexture() {
  const rng = mulberry32(313);
  return canvasTexture(128, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.18, 'rgba(255,255,255,.18)');
    g.addColorStop(0.55, 'rgba(255,255,255,.30)'); g.addColorStop(0.88, 'rgba(255,255,255,.10)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save(); ctx.filter = 'blur(10px)'; ctx.fillStyle = g; ctx.fillRect(30, 0, 68, h); ctx.restore();
    ctx.shadowColor = 'rgba(255,255,255,.9)'; ctx.shadowBlur = 7; ctx.fillStyle = 'rgba(255,255,255,.95)';
    for (let i = 0; i < 11; i++) {
      const y = 22 + i * 20 + (rng() - 0.5) * 8, bw = 18 + rng() * 70, bh = 2 + rng() * 4;
      ctx.globalAlpha = 0.32 + rng() * 0.6;
      ctx.beginPath(); ctx.roundRect(64 - bw / 2 + (rng() - 0.5) * 16, y, bw, bh, bh / 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }, { srgb: true });
}

function makePaperTexture() {
  return canvasTexture(64, 84, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#d8d2bd'; ctx.fillRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = 'rgba(70,80,85,.72)';
    for (let y = 16; y < h - 14; y += 9) ctx.fillRect(8, y, w - 16 - ((y % 3 === 1) ? 10 : 0), 2.5);
    ctx.fillStyle = '#c8452f'; ctx.beginPath(); ctx.arc(w - 18, h - 18, 7, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(70,80,85,.5)'; ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
  }, { srgb: true });
}

function drawNeonText(ctx, text, x, y, font, core, glow, blur = 30) {
  ctx.save();
  ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.shadowColor = glow; ctx.shadowBlur = blur;
  ctx.fillStyle = glow; ctx.fillText(text, x, y);
  ctx.shadowBlur = blur * 0.45; ctx.fillStyle = glow; ctx.fillText(text, x, y);
  ctx.shadowBlur = 5; ctx.lineWidth = 2.5; ctx.strokeStyle = core; ctx.strokeText(text, x, y);
  ctx.fillStyle = core; ctx.fillText(text, x, y);
  ctx.restore();
}
function drawCoin(ctx, x, y, r) {
  ctx.save();
  ctx.shadowColor = '#ffb347'; ctx.shadowBlur = 16;
  ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(80,40,8,.75)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r - 5, 0, TAU); ctx.stroke();
  ctx.fillStyle = 'rgba(80,40,8,.85)'; ctx.font = `900 ${Math.round(r * 1.5)}px ${F_DISP}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('$', x, y + r * 0.08);
  ctx.restore();
}

function makeMainSignCyan() {
  return canvasTexture(1280, 264, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(3,13,22,0.94)'; ctx.beginPath(); ctx.roundRect(8, 10, w - 16, h - 20, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(55,230,224,.60)'; ctx.lineWidth = 5; ctx.stroke();
    ctx.strokeStyle = 'rgba(55,230,224,.20)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(22, 24, w - 44, h - 48, 10); ctx.stroke();
    ctx.fillStyle = 'rgba(55,230,224,.6)';
    for (const [bx, by] of [[34, 34], [w - 34, 34], [34, h - 34], [w - 34, h - 34]]) { ctx.beginPath(); ctx.arc(bx, by, 5, 0, TAU); ctx.fill(); }
    ctx.font = `700 24px ${F_COND}`; ctx.fillStyle = 'rgba(150,235,235,.82)';
    ctx.textAlign = 'left'; ctx.fillText('PELABUHAN TANJUNG LINTAH', 46, 50);
    ctx.textAlign = 'right'; ctx.fillText('TERMINAL PETI KEMAS • ZONA 02', w - 46, 50);
    ctx.strokeStyle = 'rgba(55,230,224,.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(44, 62); ctx.lineTo(w - 44, 62); ctx.stroke();
    drawNeonText(ctx, 'DERMAGA LINTAH', w / 2, 146, `900 136px ${F_DISP}`, '#ecffff', '#37e6e0', 34);
    ctx.strokeStyle = 'rgba(55,230,224,.75)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(150, 224); ctx.lineTo(w - 150, 224); ctx.stroke();
    ctx.fillStyle = 'rgba(190,255,252,.72)'; ctx.font = `700 18px ${F_COND}`; ctx.textAlign = 'center';
    ctx.fillText('MELAYANI DENGAN SEPENUH HATI  •  TANPA PAJAK', w / 2, 243);
  }, { srgb: true });
}

function makeMainSignMagenta() {
  return canvasTexture(1280, 264, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(19,5,15,0.94)'; ctx.beginPath(); ctx.roundRect(8, 10, w - 16, h - 20, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(255,77,141,.62)'; ctx.lineWidth = 5; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,77,141,.22)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(22, 24, w - 44, h - 48, 10); ctx.stroke();
    ctx.fillStyle = 'rgba(255,77,141,.6)';
    for (const [bx, by] of [[34, 34], [w - 34, 34], [34, h - 34], [w - 34, h - 34]]) { ctx.beginPath(); ctx.arc(bx, by, 5, 0, TAU); ctx.fill(); }
    ctx.font = `700 24px ${F_COND}`; ctx.fillStyle = 'rgba(255,170,200,.85)';
    ctx.textAlign = 'left'; ctx.fillText('JASA KEUANGAN KREATIF', 46, 50);
    ctx.textAlign = 'right'; ctx.fillText('BUKA TERUS • MURAH', w - 46, 50);
    ctx.strokeStyle = 'rgba(255,77,141,.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(44, 62); ctx.lineTo(w - 44, 62); ctx.stroke();
    drawCoin(ctx, 56, 142, 25); drawCoin(ctx, w - 56, 142, 25);
    drawNeonText(ctx, 'CUCI UANG 24 JAM', w / 2, 144, `900 124px ${F_DISP}`, '#ffe6ef', '#ff4d8d', 34);
    ctx.strokeStyle = 'rgba(255,77,141,.75)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(170, 224); ctx.lineTo(w - 170, 224); ctx.stroke();
    ctx.fillStyle = 'rgba(255,200,220,.75)'; ctx.font = `700 18px ${F_COND}`; ctx.textAlign = 'center';
    ctx.fillText('AMAN  •  CEPAT  •  ANTI AUDIT  •  DIJAMIN BERES', w / 2, 243);
  }, { srgb: true });
}

function makeMiniSign(text, core, glow) {
  return canvasTexture(512, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(4,13,21,.92)'; ctx.beginPath(); ctx.roundRect(4, 6, w - 8, h - 12, 10); ctx.fill();
    ctx.strokeStyle = glow; ctx.globalAlpha = 0.55; ctx.lineWidth = 3; ctx.stroke(); ctx.globalAlpha = 1;
    drawNeonText(ctx, text, w / 2, h / 2 + 2, `900 60px ${F_DISP}`, core, glow, 20);
  }, { srgb: true });
}

const CONT_STYLES = {
  red: { base: '#a8342c', dark: '#6b1d1a', light: '#d15443', ink: '#f6efdc' },
  teal: { base: '#11707a', dark: '#0a434c', light: '#2ba2a9', ink: '#f0f6e8' },
  mustard: { base: '#cf7f22', dark: '#824a12', light: '#eda03c', ink: '#1b1008' },
  navy: { base: '#1d3f6e', dark: '#112748', light: '#3465a2', ink: '#f0ead8' },
};

function strHash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

function makeContainerTexture(styleKey, label, sub = 'LINTAH LINES') {
  const st = CONT_STYLES[styleKey];
  const rng = mulberry32(strHash(styleKey + '|' + label));
  return canvasTexture(640, 256, (ctx, w, h) => {
    ctx.fillStyle = st.base; ctx.fillRect(0, 0, w, h);
    // corrugation
    for (let x = 10; x < w - 10; x += 16) {
      ctx.fillStyle = st.dark; ctx.globalAlpha = 0.42; ctx.fillRect(x, 14, 5, h - 28);
      ctx.fillStyle = st.light; ctx.globalAlpha = 0.32; ctx.fillRect(x + 6, 14, 3, h - 28);
    }
    ctx.globalAlpha = 1;
    // rails & castings
    ctx.fillStyle = st.dark; ctx.fillRect(0, 0, w, 14); ctx.fillRect(0, h - 14, w, 14);
    ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.fillRect(0, 14, w, 2); ctx.fillRect(0, h - 16, w, 2);
    ctx.fillStyle = st.dark;
    for (const [cx, cy] of [[0, 0], [w - 34, 0], [0, h - 26], [w - 34, h - 26]]) ctx.fillRect(cx, cy, 34, 26);
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    for (const [cx, cy] of [[8, 6], [w - 22, 6], [8, h - 20], [w - 22, h - 20]]) ctx.fillRect(cx, cy, 10, 12);
    // grime & rust streaks
    for (let i = 0; i < 14; i++) {
      const x = rng() * w, rh = 70 + rng() * 110;
      const g = ctx.createLinearGradient(0, 14, 0, 14 + rh);
      g.addColorStop(0, 'rgba(52,26,14,.34)'); g.addColorStop(1, 'rgba(52,26,14,0)');
      ctx.fillStyle = g; ctx.fillRect(x, 14, 3 + rng() * 8, rh);
    }
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = 'rgba(0,0,0,.16)';
      ctx.beginPath(); ctx.ellipse(rng() * w, 30 + rng() * 170, 20 + rng() * 44, 10 + rng() * 16, 0, 0, TAU); ctx.fill();
    }
    // label plate
    ctx.fillStyle = 'rgba(6,14,20,.30)'; ctx.fillRect(46, 64, w - 92, 112);
    ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 2; ctx.strokeRect(46, 64, w - 92, 112);
    ctx.fillStyle = st.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `900 88px ${F_DISP}`; ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 4;
    ctx.fillText(label, w / 2, 122); ctx.shadowBlur = 0;
    ctx.font = `700 22px ${F_COND}`; ctx.globalAlpha = 0.86; ctx.fillStyle = st.ink;
    ctx.textAlign = 'left'; ctx.fillText(sub, 50, 42);
    ctx.textAlign = 'right'; ctx.fillText('TLU 402 217', w - 50, h - 32);
    ctx.globalAlpha = 1;
    for (let i = 0; i < 22; i++) {
      ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 1;
      const x = rng() * w, y = rng() * h;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + rng() * 30 - 15, y + rng() * 30 - 15); ctx.stroke();
    }
  }, { srgb: true, anisotropy: 4 });
}

function makeFacadeTexture(o) {
  const { seed = 1, cols = 7, rows = 3, wall = '#122a3a', warm = '#ffb347', accent = '#4fdfe2', litProb = 0.45, doorCol = 1, label = 'GUDANG A', small = false } = o;
  const rng = mulberry32(seed);
  return canvasTexture(1024, 384, (ctx, w, h) => {
    ctx.fillStyle = wall; ctx.fillRect(0, 0, w, h);
    let g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(90,160,190,.20)'); g.addColorStop(0.22, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 14) {
      ctx.fillStyle = 'rgba(0,0,0,.20)'; ctx.fillRect(x, 0, 4, h);
      ctx.fillStyle = 'rgba(120,190,210,.06)'; ctx.fillRect(x + 5, 0, 2, h);
    }
    ctx.fillStyle = '#081725'; ctx.fillRect(0, 0, w, 26);
    ctx.fillStyle = 'rgba(110,200,225,.32)'; ctx.fillRect(0, 26, w, 3);
    ctx.fillStyle = '#07141f'; ctx.fillRect(0, h - 34, w, 34);
    ctx.fillStyle = 'rgba(90,170,195,.14)'; ctx.fillRect(0, h - 34, w, 2);
    // windows
    const padX = 48, top = 56, bot = h - 62;
    const cw = (w - padX * 2) / cols, ch = (bot - top) / rows;
    const ww = cw * 0.6, wh = Math.min(ch * 0.6, small ? 30 : 56);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = padX + c * cw + (cw - ww) / 2, y = top + r * ch + (ch - wh) / 2;
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x - 5, y + wh, ww + 10, 4);
      if (rng() < (r === 0 ? Math.min(0.94, litProb + 0.24) : litProb)) {
        const roll = rng();
        const col = roll < 0.55 ? warm : (roll < 0.82 ? accent : '#d9a05a');
        ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = 18; ctx.fillStyle = col; ctx.globalAlpha = 0.92; ctx.fillRect(x, y, ww, wh); ctx.restore();
        ctx.fillStyle = 'rgba(255,250,230,.6)'; ctx.fillRect(x + 3, y + 3, ww - 6, wh * 0.32);
        ctx.fillStyle = 'rgba(6,14,22,.85)'; ctx.fillRect(x + ww / 2 - 1.5, y, 3, wh); ctx.fillRect(x, y + wh / 2 - 1.5, ww, 3);
        const gg = ctx.createLinearGradient(0, y + wh, 0, y + wh + 48);
        gg.addColorStop(0, 'rgba(5,14,22,.45)'); gg.addColorStop(1, 'rgba(5,14,22,0)');
        ctx.fillStyle = gg; ctx.fillRect(x + 4, y + wh, ww - 8, 48);
      } else {
        ctx.fillStyle = '#07131d'; ctx.fillRect(x, y, ww, wh);
        ctx.fillStyle = 'rgba(90,170,200,.12)'; ctx.fillRect(x + 3, y + 3, ww * 0.4, wh * 0.35);
        ctx.strokeStyle = 'rgba(80,140,165,.28)'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, ww - 2, wh - 2);
      }
    }
    // roller door
    if (doorCol >= 0) {
      const dx = Math.max(30, Math.min(w - 150, padX + doorCol * cw - 14)), dw = Math.min(cw * 1.25, 120), dy = h - 34 - 118;
      ctx.fillStyle = '#06121c'; ctx.fillRect(dx, dy, dw, 118);
      for (let yy = dy + 6; yy < h - 34; yy += 9) { ctx.fillStyle = 'rgba(80,140,165,.16)'; ctx.fillRect(dx + 3, yy, dw - 6, 2); }
      ctx.save(); ctx.beginPath(); ctx.rect(dx, h - 52, dw, 18); ctx.clip();
      ctx.fillStyle = 'rgba(214,166,58,.78)'; ctx.fillRect(dx, h - 52, dw, 18);
      ctx.fillStyle = 'rgba(6,14,22,.86)';
      for (let sx = dx - 18; sx < dx + dw + 18; sx += 18) { ctx.beginPath(); ctx.moveTo(sx, h - 34); ctx.lineTo(sx + 8, h - 34); ctx.lineTo(sx + 26, h - 52); ctx.lineTo(sx + 18, h - 52); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      ctx.save(); ctx.shadowColor = '#ffcf82'; ctx.shadowBlur = 16; ctx.fillStyle = '#ffe2ad'; ctx.fillRect(dx + dw / 2 - 16, dy - 12, 32, 6); ctx.restore();
    }
    // pipes
    ctx.fillStyle = 'rgba(4,12,20,.7)'; ctx.fillRect(w - 28, 26, 8, h - 60); ctx.fillRect(20, 26, 6, h - 60);
    for (let y = 70; y < h - 40; y += 78) { ctx.fillStyle = 'rgba(60,100,120,.5)'; ctx.fillRect(w - 32, y, 16, 4); ctx.fillRect(17, y, 12, 4); }
    // stencil label
    ctx.font = `700 ${small ? 20 : 26}px ${F_COND}`; ctx.fillStyle = 'rgba(190,225,235,.34)'; ctx.textAlign = 'right';
    ctx.fillText(label, w - 46, 50);
    // rust streaks from bottom
    for (let i = 0; i < 16; i++) {
      const x = rng() * w, rh = 50 + rng() * 70;
      const gg = ctx.createLinearGradient(0, h - 34, 0, h - 34 - rh);
      gg.addColorStop(0, 'rgba(70,40,22,.36)'); gg.addColorStop(1, 'rgba(70,40,22,0)');
      ctx.fillStyle = gg; ctx.fillRect(x, h - 34 - rh, 5 + rng() * 9, rh);
    }
  }, { srgb: true });
}

function makeSkyTexture() {
  const rng = mulberry32(99);
  return canvasTexture(1024, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#020810'); g.addColorStop(0.22, '#03101c'); g.addColorStop(0.40, '#051827');
    g.addColorStop(0.52, '#092436'); g.addColorStop(0.60, '#0e3448'); g.addColorStop(0.68, '#143f53');
    g.addColorStop(0.80, '#0f3242'); g.addColorStop(1, '#081f2c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // soft port haze glows sitting just above the skyline (hidden behind buildings, halos the cranes)
    let rg = ctx.createRadialGradient(w * 0.64, h * 0.70, 8, w * 0.64, h * 0.70, 300);
    rg.addColorStop(0, 'rgba(255,150,90,.26)'); rg.addColorStop(0.5, 'rgba(255,120,90,.08)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
    rg = ctx.createRadialGradient(w * 0.30, h * 0.70, 8, w * 0.30, h * 0.70, 290);
    rg.addColorStop(0, 'rgba(55,230,224,.22)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
    // soft stratus clouds in the upper sky
    ctx.save(); ctx.filter = 'blur(6px)';
    for (let i = 0; i < 26; i++) {
      const x = rng() * w, y = 14 + rng() * 92, rw = 90 + rng() * 190, rh = 5 + rng() * 12;
      ctx.fillStyle = rng() < 0.55 ? 'rgba(6,20,34,.42)' : 'rgba(90,160,185,.07)';
      ctx.beginPath(); ctx.ellipse(x, y, rw, rh, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
    // faint distant aviation / mast lights near the horizon
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = rng() < 0.6 ? 'rgba(255,190,110,.55)' : 'rgba(120,230,240,.5)';
      ctx.beginPath(); ctx.arc(rng() * w, h * (0.58 + rng() * 0.08), 1.6, 0, TAU); ctx.fill();
    }
  }, { srgb: true });
}

const DRUM_DEFS = [
  { key: 'amber', color: 0xc98a2a, label: 'MINYAK', ink: '#fff0c8' },
  { key: 'red', color: 0xa63a2c, label: 'BENSIN', ink: '#ffe4d6' },
  { key: 'teal', color: 0x1e6f79, label: 'OLI', ink: '#dffbff' },
  { key: 'navy', color: 0x2a4a6b, label: 'RACUN', ink: '#ffe28a' },
];
function makeDrumLabelTexture(text, ink) {
  return canvasTexture(128, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(6,12,16,.82)'; ctx.beginPath(); ctx.roundRect(4, 8, w - 8, h - 16, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = ink; ctx.font = `900 30px ${F_DISP}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2);
  }, { srgb: true });
}

const CRATE_DEFS = {
  ikan: { label: 'IKAN', base: '#d5cbb4', ink: '#25313a' },
  kerapu: { label: 'KERAPU', base: '#3f868b', ink: '#f1f6ec' },
  udang: { label: 'UDANG', base: '#c78455', ink: '#1f1a14' },
  es: { label: 'ES BALOK', base: '#97c3cc', ink: '#0e2a33' },
};
function makeCrateTexture(key) {
  const d = CRATE_DEFS[key];
  return canvasTexture(256, 160, (ctx, w, h) => {
    ctx.fillStyle = d.base; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 40) {
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(0, y, w, 4);
      ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(0, y + 4, w, 2);
    }
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(0, 0, 14, h); ctx.fillRect(w - 14, 0, 14, h);
    ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 3; ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
    ctx.fillStyle = d.ink; ctx.font = `900 56px ${F_DISP}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(d.label, w / 2, h / 2 + 4);
    ctx.font = `700 16px ${F_COND}`; ctx.globalAlpha = 0.75; ctx.fillText('TANJUNG LINTAH • SEGAR', w / 2, h - 20); ctx.globalAlpha = 1;
  }, { srgb: true });
}

// ---------------------------------------------------------------------------
// STAGE 2 BUILDER
// ---------------------------------------------------------------------------
export function buildStage2(scene) {
  const group = new THREE.Group();
  group.name = 'stage2_dermaga_lintah';
  const rng = mulberry32(0x5A7202);
  const sceneRef = scene || null;
  let disposed = false;

  // ----- textures -----
  const T = {
    ground: makeGroundTexture(),
    water: makeWaterTexture(),
    glint: makeGlintTexture(),
    glow: makeGlowTexture(),
    streak: makeStreakTexture(),
    cone: makeConeTexture(),
    mist: makeMistTexture(),
    chain: makeChainTexture(),
    puddle: makePuddleTexture(),
    refl: makeReflectionTexture(),
    paper: makePaperTexture(),
    sky: makeSkyTexture(),
    signCyan: makeMainSignCyan(),
    signMagenta: makeMainSignMagenta(),
  };

  // ----- shared materials -----
  const inkShared = inkMat(INK);
  const toonCache = new Map();
  const tm = (color) => { if (!toonCache.has(color)) toonCache.set(color, toonMat(color)); return toonCache.get(color); };
  const M = {
    slab: toonMat(0x07141f),
    ground: toonMat(0xffffff, { map: T.ground }),
    crane: toonMat(0x1a4059),
    pole: toonMat(0x1c3040),
    frame: toonMat(0x152b3b),
    iron: toonMat(0x2f4555),
    wood: toonMat(0x5e4129),
    rope: toonMat(0xc9a56a),
    roof: toonMat(0x0b1b28),
    wall: toonMat(0x10283a),
    trim: toonMat(0x1a242c),
    lampAmber: basicMat(0xffd58a, { toneMapped: false, fog: false }),
    lampCyan: basicMat(0xbff4ff, { toneMapped: false, fog: false }),
    lampRed: basicMat(0xff6a5a, { toneMapped: false, fog: false }),
    chain: basicMat(0xa8c4cf, { map: T.chain, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide }),
    paper: basicMat(0xffffff, { map: T.paper, transparent: true, depthWrite: false, alphaTest: 0.1 }),
  };

  const glowSprite = (color, sx, sy, opacity) => {
    const m = new THREE.SpriteMaterial({ map: T.glow, color: new THREE.Color(color), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false, toneMapped: false });
    const s = new THREE.Sprite(m); s.scale.set(sx, sy, 1); return s;
  };

  // =========================================================================
  // SKY BACKDROP
  // =========================================================================
  const skyMat = basicMat(0xffffff, { map: T.sky, fog: false, depthWrite: false, toneMapped: false });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(6400, 1500), skyMat);
  sky.position.set(1100, 560, -360);
  sky.renderOrder = -10;
  group.add(sky);

  // =========================================================================
  // SEA (west + south outside the dock) + wave glints + moored tugboat
  // =========================================================================
  const waterMat = basicMat(0xffffff, { map: T.water, fog: false, toneMapped: false });
  const water = new THREE.Mesh(flatPlane(7600, 7600), waterMat);
  water.position.set(1100, -8, 700);
  group.add(water);

  const glintMat = basicMat(0x9fe6f5, { map: T.glint, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  const glints = new THREE.Mesh(flatPlane(7600, 7600), glintMat);
  glints.position.set(1100, -7.4, 700);
  group.add(glints);

  // animated wave bands (gentle sine motion + shimmer)
  const waveBands = [];
  const waveDefs = [
    // west water
    [-620, 260, 420, 16, 0x37e6e0, 0.22], [-900, 620, 520, 20, 0x5fd6e6, 0.18], [-560, 980, 380, 14, 0x37e6e0, 0.20],
    [-1050, 1280, 560, 22, 0x8fe6f0, 0.15], [-700, 1520, 440, 18, 0xffb347, 0.14], [-1300, 380, 600, 24, 0x3aa8c8, 0.16],
    // south water (behind camera in gameplay, visible in overview)
    [180, 1800, 560, 20, 0x37e6e0, 0.18], [820, 1900, 640, 24, 0x5fd6e6, 0.15],
    [1480, 1820, 520, 18, 0xff4d8d, 0.13], [2080, 1920, 600, 22, 0x37e6e0, 0.16],
    // north-west / north-east corners
    [-520, -60, 420, 14, 0x5fd6e6, 0.14], [2560, 400, 420, 16, 0x37e6e0, 0.14],
  ];
  for (const [x, z, w, d, col, op] of waveDefs) {
    const mat = basicMat(col, { map: T.streak, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    const mesh = new THREE.Mesh(flatPlane(w, d), mat);
    mesh.position.set(x, -7.2, z);
    group.add(mesh);
    waveBands.push({ mesh, mat, x, z, ph: rng() * TAU, sp: 0.5 + rng() * 0.7, amp: 30 + rng() * 55, op });
  }

  // --- moored tugboat ---
  const boat = new THREE.Group();
  boat.position.set(-580, 0, 640);
  boat.rotation.y = 0.08;
  {
    const hullMat = tm(0x7a2f26), trimMat = tm(0x14394b), cabinMat = tm(0xcbb37c), darkMat = tm(0x1a242c);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(190, 70, 370), hullMat);
    hull.position.set(0, 4, 0); addOutline(hull, 1.035, INK); boat.add(hull);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(204, 9, 384), trimMat);
    rim.position.set(0, 41, 0); boat.add(rim);
    const bow = new THREE.Mesh(new THREE.BoxGeometry(130, 66, 130), hullMat);
    bow.position.set(0, 4, -200); addOutline(bow, 1.035, INK); boat.add(bow);
    // pointed bow cone
    const coneG = new THREE.ConeGeometry(128, 170, 4);
    coneG.rotateY(Math.PI / 4); coneG.rotateX(-Math.PI / 2);
    const nose = new THREE.Mesh(coneG, hullMat);
    nose.position.set(0, 4, -270); boat.add(nose);
    // wheelhouse
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(130, 84, 120), cabinMat);
    cabin.position.set(0, 86, 58); addOutline(cabin, 1.04, INK); boat.add(cabin);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(148, 12, 138), darkMat);
    roof.position.set(0, 134, 58); boat.add(roof);
    // glowing windows (south face + dock side)
    const winMat = basicMat(0xffc46a, { toneMapped: false, fog: false });
    for (const wx of [-32, 32]) {
      const wm = new THREE.Mesh(new THREE.PlaneGeometry(34, 26), winMat);
      wm.position.set(wx, 94, 58 + 60.4); boat.add(wm);
    }
    const sideWin = new THREE.Mesh(new THREE.PlaneGeometry(44, 24), basicMat(0x8fe9f2, { toneMapped: false, fog: false }));
    sideWin.position.set(65.4, 94, 64); sideWin.rotation.y = Math.PI / 2; boat.add(sideWin);
    // mast + lamp + flag
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(4, 5.5, 215, 8), darkMat);
    mast.position.set(-8, 140, -68); boat.add(mast);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(98, 5, 5), darkMat);
    bar.position.set(-8, 198, -68); boat.add(bar);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(8, 8, 6), M.lampAmber);
    lamp.position.set(-8, 240, -68); boat.add(lamp);
    const halo = glowSprite(0xffc46a, 120, 120, 0.65); halo.position.set(-8, 240, -68); boat.add(halo);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(34, 20), toonMat(0xc23a30, { side: THREE.DoubleSide }));
    flag.position.set(10, 250, -68); boat.add(flag);
    // fenders on dock side
    const fenderMat = darkMat;
    for (const fz of [-112, -30, 52]) {
      const f = new THREE.Mesh(new THREE.TorusGeometry(17, 7, 6, 12), fenderMat);
      f.position.set(99, 16, fz); f.rotation.y = Math.PI / 2; boat.add(f);
    }
    // deck crates
    const dc1 = new THREE.Mesh(new THREE.BoxGeometry(56, 34, 56), tm(0x3f868b)); dc1.position.set(10, 62, -110); addOutline(dc1, 1.06, INK); boat.add(dc1);
    const dc2 = new THREE.Mesh(new THREE.BoxGeometry(46, 28, 46), tm(0xc78455)); dc2.position.set(36, 59, -158); boat.add(dc2);
    boat.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  }
  group.add(boat);

  // =========================================================================
  // DOCK GROUND
  // =========================================================================
  const slab = new THREE.Mesh(new THREE.BoxGeometry(2700, 15.6, 1900), M.slab);
  slab.position.set(1100, -8, 700); // top sits at y=-0.2, below the textured deck plane (no z-fight)
  group.add(slab);
  const ground = new THREE.Mesh(flatPlane(2700, 1900), M.ground);
  ground.position.set(1100, 0, 700);
  ground.receiveShadow = true;
  group.add(ground);

  // ----- puddles + neon reflections -----
  const puddleDefs = [
    [760, 720, 150, 82, 0x37e6e0, 0.46, 1.7], [1430, 900, 170, 92, 0xff4d8d, 0.44, 1.5],
    [1090, 640, 112, 58, 0xffb347, 0.38, 1.9], [520, 1120, 132, 70, 0x37e6e0, 0.40, 1.6],
    [1740, 1180, 138, 74, 0xff4d8d, 0.40, 1.8], [1900, 560, 116, 62, 0x37e6e0, 0.38, 1.4],
    [360, 600, 96, 52, 0xffb347, 0.36, 1.7], [1320, 1260, 140, 66, 0x37e6e0, 0.38, 1.5],
    [980, 1150, 88, 46, 0xff4d8d, 0.36, 2.0], [1640, 560, 92, 48, 0xffb347, 0.34, 1.8],
    [620, 330, 150, 46, 0x37e6e0, 0.40, 1.3], [1500, 340, 140, 44, 0xff4d8d, 0.38, 1.4],
  ];
  const puddles = [];
  const puddleGeo = flatPlane(1, 1);
  for (const [x, z, rx, rz, col, op, sp] of puddleDefs) {
    const baseMat = basicMat(0x06141f, { map: T.puddle, transparent: true, opacity: 0.80, depthWrite: false });
    const base = new THREE.Mesh(puddleGeo, baseMat);
    base.position.set(x, 0.22, z); base.scale.set(rx * 2.1, 1, rz * 2.1); base.rotation.y = (rng() - 0.5) * 0.7; base.renderOrder = 2;
    group.add(base);
    const mat = basicMat(col, { map: T.refl, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    const mesh = new THREE.Mesh(puddleGeo, mat);
    mesh.position.set(x, 0.42, z + rz * 0.32); mesh.scale.set(rx * 1.25, 1, rz * 2.1); mesh.renderOrder = 3;
    group.add(mesh);
    puddles.push({ mesh, mat, x, z, sx: rx * 1.25, op, ph: rng() * TAU, sp });
  }

  // ----- sign floor glow pools + amber sodium pool -----
  const poolGeo = flatPlane(1, 1);
  const makePool = (x, z, sx, sz, col, op) => {
    const mat = basicMat(col, { map: T.glow, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    const m = new THREE.Mesh(poolGeo, mat);
    m.position.set(x, 0.5, z); m.scale.set(sx, 1, sz); m.renderOrder = 2;
    return { mesh: m, mat, op };
  };
  const poolCyan = makePool(650, 270, 700, 170, 0x37e6e0, 0.22); group.add(poolCyan.mesh);
  const poolMagenta = makePool(1500, 270, 700, 170, 0xff4d8d, 0.20); group.add(poolMagenta.mesh);
  const poolAmber = makePool(1100, 800, 640, 460, 0xffb347, 0.12); group.add(poolAmber.mesh);

  // =========================================================================
  // NORTH BACKDROP — warehouses, containers, neon signs, gantry cranes
  // =========================================================================
  // --- warehouses ---
  const facades = [
    { tex: makeFacadeTexture({ seed: 12, cols: 7, rows: 3, wall: '#183a4e', warm: '#ffb347', accent: '#4fdfe2', litProb: 0.62, doorCol: 0, label: 'GUDANG A • LINTAH 01' }), x: 230, z: 71.4, w: 860, h: 424, boxZ: 25, boxD: 92 },
    { tex: makeFacadeTexture({ seed: 24, cols: 8, rows: 3, wall: '#193c50', warm: '#ffb04a', accent: '#55e0e4', litProb: 0.62, doorCol: 2, label: 'GUDANG B • EKSPOR' }), x: 1990, z: 61.4, w: 920, h: 436, boxZ: 15, boxD: 92 },
    { tex: makeFacadeTexture({ seed: 38, cols: 10, rows: 6, wall: '#16374e', warm: '#f2a84e', accent: '#46d4e2', litProb: 0.46, doorCol: -1, label: 'MENARA ARSIP', small: true }), x: 1090, z: 21.4, w: 920, h: 528, boxZ: -25, boxD: 92 },
  ];
  for (const f of facades) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(f.w, f.h, f.boxD), M.wall);
    box.position.set(f.x, f.h / 2, f.boxZ);
    group.add(box);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(f.w, f.h), basicMat(0xffffff, { map: f.tex }));
    plane.position.set(f.x, f.h / 2, f.z);
    group.add(plane);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(f.w + 16, 14, f.boxD + 10), M.roof);
    roof.position.set(f.x, f.h + 6, f.boxZ);
    group.add(roof);
  }
  // roof clutter (silhouette against sky)
  const roofGeos = [];
  cylTo(roofGeos, 30, 34, 64, 10, 560, 466, 12);
  cylTo(roofGeos, 32, 32, 10, 10, 560, 502, 12);
  boxTo(roofGeos, 60, 44, 56, 80, 460, 10);
  boxTo(roofGeos, 70, 38, 52, 2100, 472, 0);
  cylTo(roofGeos, 26, 26, 54, 10, 2220, 480, 6);
  cylTo(roofGeos, 6, 8, 110, 8, 1210, 588, -30); // antenna mast on central tower
  boxTo(roofGeos, 46, 30, 44, 820, 556, -20);
  const roofMesh = buildMerged(roofGeos, M.pole, { name: 'roofClutter', castShadow: true });
  group.add(roofMesh);

  // --- container stacks ---
  const contMats = new Map();
  const contMat = (styleKey, label) => {
    const k = styleKey + '|' + label;
    if (!contMats.has(k)) contMats.set(k, toonMat(0xffffff, { map: makeContainerTexture(styleKey, label) }));
    return contMats.get(k);
  };
  const contGeo = new THREE.BoxGeometry(400, 165, 150);
  const containers = [];
  const addContainer = (x, y, z, style, label, rotY = 0) => {
    const m = new THREE.Mesh(contGeo, contMat(style, label));
    m.position.set(x, y, z); m.rotation.y = rotY;
    addOutline(m, 1.016, INK);
    m.castShadow = true; m.receiveShadow = true;
    group.add(m); containers.push(m); return m;
  };
  const L0 = 82.5, LH = 165;
  // north stacks (z centers around 110..170, in front of warehouses)
  const northStacks = [
    // 3-high towers frame the far left/right; centre stacks stay 2-high so neon signs & warehouse windows read
    { x: 90, z: 150, levels: [['red', 'IMPOR MEWAH', 0.0], ['teal', 'LINTAH LINE', -0.025], ['mustard', 'PROYEK', 0.02]] },
    { x: 640, z: 104, levels: [['navy', 'BANTUAN', 0.0], ['mustard', 'PROYEK', 0.015]] },
    { x: 1060, z: 146, levels: [['teal', 'LINTAH LINE', 0.0], ['red', 'IMPOR MEWAH', 0.02]] },
    { x: 1510, z: 104, levels: [['red', 'IMPOR MEWAH', 0.0], ['teal', 'PROYEK', -0.02]] },
    { x: 2010, z: 150, levels: [['mustard', 'BANTUAN', 0.0], ['teal', 'LINTAH LINE', 0.03], ['red', 'PROYEK', -0.015]] },
  ];
  for (const st of northStacks) {
    st.levels.forEach(([style, label, rot], lvl) => {
      addContainer(st.x + (lvl === 1 ? 14 : lvl === 2 ? -10 : 0), L0 + LH * lvl, st.z + (lvl === 2 ? -6 : 0), style, label, rot);
    });
  }
  // west border containers (long axis along z)
  addContainer(-118, L0, 310, 'navy', 'BANTUAN', Math.PI / 2);
  addContainer(-106, L0 + LH, 316, 'mustard', 'PROYEK', Math.PI / 2 + 0.02);
  addContainer(-135, L0, 1265, 'red', 'IMPOR MEWAH', Math.PI / 2 - 0.015);
  // east border containers
  addContainer(2320, L0, 560, 'teal', 'PROYEK', Math.PI / 2 + 0.01);
  addContainer(2312, L0 + LH, 566, 'red', 'IMPOR MEWAH', Math.PI / 2 - 0.02);
  addContainer(2320, L0, 1190, 'mustard', 'BANTUAN', Math.PI / 2);

  // --- neon signs (mounted on steel frames at z≈240) ---
  const sign1Mat = basicMat(0xffffff, { map: T.signCyan, transparent: true, depthWrite: false, fog: false, toneMapped: false });
  const sign1 = new THREE.Mesh(new THREE.PlaneGeometry(600, 124), sign1Mat);
  sign1.position.set(650, 148, 250); sign1.renderOrder = 6; group.add(sign1);
  const sign2Mat = basicMat(0xffffff, { map: T.signMagenta, transparent: true, depthWrite: false, fog: false, toneMapped: false });
  const sign2 = new THREE.Mesh(new THREE.PlaneGeometry(600, 124), sign2Mat);
  sign2.position.set(1500, 148, 250); sign2.renderOrder = 6; group.add(sign2);
  const halo1 = glowSprite(0x37e6e0, 1020, 480, 0.42); halo1.position.set(650, 150, 258); group.add(halo1);
  const halo2 = glowSprite(0xff4d8d, 1020, 480, 0.40); halo2.position.set(1500, 150, 258); group.add(halo2);

  // mini neon signs on the upper warehouse fronts (above the 2-high container line)
  const minis = [
    ['BUKA 24 JAM', '#fff1d4', '#ffb347', 428, 386, 76.5, 210, 52, 0.8],
    ['GUDANG 02', '#e6ffff', '#37e6e0', 2248, 392, 66.5, 215, 54, 1.1],
    ['KREDIT CEPAT', '#ffe6ef', '#ff4d8d', 1596, 396, 66.5, 184, 48, 1.7],
  ];
  const miniMats = [];
  const miniSprites = [];
  for (const [text, core, glow, x, y, z, w, h, seed] of minis) {
    const mat = basicMat(0xffffff, { map: makeMiniSign(text, core, glow), transparent: true, depthWrite: false, fog: false, toneMapped: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z); m.renderOrder = 5; group.add(m);
    miniMats.push({ mat, seed });
    const sp = glowSprite(new THREE.Color(glow).getHex(), w * 1.5, h * 3.0, 0.22); sp.position.set(x, y, z + 6); group.add(sp);
    miniSprites.push({ sp, seed, op: 0.22 });
  }
  // facade window bloom halos (very soft, sit above the container line)
  const windowHalos = [
    [180, 314, 74, 0xffb347, 0.14, 460, 190], [470, 300, 74, 0xffb347, 0.10, 380, 160],
    [1740, 316, 68, 0xffb347, 0.12, 420, 180], [2150, 310, 68, 0x4fdfe2, 0.13, 420, 190],
    [950, 420, 26, 0x4fdfe2, 0.09, 560, 300],
  ];
  for (const [x, y, z, col, op, sx, sy] of windowHalos) { const s = glowSprite(col, sx, sy, op); s.position.set(x, y, z); group.add(s); }

  // sign support frames
  const frameGeos = [];
  for (const [cx, lx1, lx2] of [[650, 386, 914], [1500, 1236, 1764]]) {
    boxTo(frameGeos, 16, 92, 16, lx1, 46, 244); boxTo(frameGeos, 16, 92, 16, lx2, 46, 244);
    boxTo(frameGeos, 560, 10, 12, cx, 214, 244);
    beamTo(frameGeos, [lx1, 60, 244], [lx1 - 40, 130, 244], 7); beamTo(frameGeos, [lx2, 60, 244], [lx2 + 40, 130, 244], 7);
    boxTo(frameGeos, 50, 8, 18, lx1, 2, 244); boxTo(frameGeos, 50, 8, 18, lx2, 2, 244);
  }

  // --- gantry cranes (merged dark silhouettes) ---
  const craneGeos = [];
  // Slightly slimmer steel frames, girder top just clears the gameplay-camera band and rises into the overview sky.
  // crane 1 (centre-left, girder spans 260..1380 at y 496, apex 622)
  for (const x of [560, 960]) for (const z of [130, 190]) boxTo(craneGeos, 20, 482, 20, x, 241, z);
  for (const x of [560, 960]) boxTo(craneGeos, 20, 14, 104, x, 20, 160);
  for (const z of [130, 190]) { boxTo(craneGeos, 440, 16, 20, 760, 26, z); boxTo(craneGeos, 440, 20, 18, 760, 402, z); }
  beamTo(craneGeos, [570, 30, 190], [950, 392, 190], 10); beamTo(craneGeos, [950, 30, 190], [570, 392, 190], 10);
  boxTo(craneGeos, 1120, 24, 30, 820, 496, 160);
  boxTo(craneGeos, 1120, 6, 10, 820, 511, 160);
  beamTo(craneGeos, [580, 508, 160], [790, 622, 160], 13); beamTo(craneGeos, [1000, 508, 160], [790, 622, 160], 13);
  boxTo(craneGeos, 170, 10, 10, 785, 566, 160);
  beamTo(craneGeos, [790, 618, 160], [268, 514, 160], 5); beamTo(craneGeos, [790, 618, 160], [1372, 514, 160], 5);
  boxTo(craneGeos, 46, 38, 44, 900, 452, 160);
  boxTo(craneGeos, 54, 18, 44, 1250, 478, 160);
  beamTo(craneGeos, [1236, 469, 160], [1236, 384, 160], 4); beamTo(craneGeos, [1264, 469, 160], [1264, 384, 160], 4);
  boxTo(craneGeos, 160, 10, 26, 1250, 378, 160);
  // crane 2 (right, girder spans 1460..2400 at y 484, apex 618)
  for (const x of [1740, 2060]) for (const z of [125, 185]) boxTo(craneGeos, 20, 470, 20, x, 235, z);
  for (const x of [1740, 2060]) boxTo(craneGeos, 20, 14, 100, x, 20, 155);
  for (const z of [125, 185]) { boxTo(craneGeos, 360, 16, 20, 1900, 26, z); boxTo(craneGeos, 360, 20, 18, 1900, 394, z); }
  beamTo(craneGeos, [1750, 30, 185], [2050, 384, 185], 10); beamTo(craneGeos, [2050, 30, 185], [1750, 384, 185], 10);
  boxTo(craneGeos, 940, 24, 30, 1930, 484, 155);
  boxTo(craneGeos, 940, 6, 10, 1930, 499, 155);
  beamTo(craneGeos, [1760, 496, 155], [1915, 608, 155], 13); beamTo(craneGeos, [2100, 496, 155], [1915, 608, 155], 13);
  boxTo(craneGeos, 150, 10, 10, 1905, 554, 155);
  beamTo(craneGeos, [1915, 604, 155], [1466, 502, 155], 5); beamTo(craneGeos, [1915, 604, 155], [2394, 502, 155], 5);
  boxTo(craneGeos, 44, 36, 42, 2000, 446, 155);
  boxTo(craneGeos, 52, 18, 42, 1640, 466, 155);
  beamTo(craneGeos, [1627, 457, 155], [1627, 380, 155], 4); beamTo(craneGeos, [1653, 457, 155], [1653, 380, 155], 4);
  boxTo(craneGeos, 150, 10, 24, 1640, 374, 155);
  const craneMesh = buildMerged(craneGeos, M.crane, { name: 'gantryCranes' });
  group.add(craneMesh);

  // =========================================================================
  // LIGHT POLES + CONES + POOLS
  // =========================================================================
  const poleGeos = [];
  const lampAmberGeos = [], lampCyanGeos = [], lampRedGeos = [];
  const coneAmberGeos = [], coneCyanGeos = [];
  const poolAmberGeos = [], poolCyanGeos = [];
  const poleDefs = [
    // x, z, ry (arm direction), color, arm
    [270, 360, 0.62, 'amber', 122], [1940, 380, -0.5, 'amber', 118],
    [70, 840, 1.15, 'cyan', 116], [2180, 1040, -1.08, 'amber', 118],
  ];
  for (const [x, z, ry, kind, arm] of poleDefs) {
    const lx = x + Math.sin(ry) * arm, lz = z + Math.cos(ry) * arm;
    cylTo(poleGeos, 22, 26, 30, 10, x, 15, z);
    cylTo(poleGeos, 8, 14, 328, 8, x, 176, z);
    beamTo(poleGeos, [x, 330, z], [lx, 348, lz], 9, 9);
    boxTo(poleGeos, 58, 14, 30, lx, 344, lz, [0, ry, 0]);
    const lampGeo = new THREE.BoxGeometry(46, 5, 22);
    pushPart(kind === 'amber' ? lampAmberGeos : lampCyanGeos, lampGeo, [lx, 336, lz], null, [0, ry, 0]);
    // glow sprite
    const col = kind === 'amber' ? 0xffc46a : 0x8fe9ff;
    const sp = glowSprite(col, 135, 135, 0.6); sp.position.set(lx, 334, lz); group.add(sp);
    // cone
    const cg = new THREE.ConeGeometry(215, 334, 20, 1, true);
    cg.translate(lx, 334 - 167, lz);
    (kind === 'amber' ? coneAmberGeos : coneCyanGeos).push(cg);
    // floor pool
    const pg = new THREE.PlaneGeometry(480, 480); pg.rotateX(-Math.PI / 2); pg.translate(lx + Math.sin(ry) * 10, 0.36, lz + Math.cos(ry) * 10);
    (kind === 'amber' ? poolAmberGeos : poolCyanGeos).push(pg);
  }
  // crane beacons & cabin windows & antenna light
  const beaconSprites = [];
  for (const [bx, by, bz] of [[790, 634, 160], [1915, 620, 155]]) {
    const g = new THREE.SphereGeometry(6, 8, 6); g.translate(bx, by, bz); lampRedGeos.push(g);
    const s = glowSprite(0xff6a5a, 66, 66, 0.72); s.position.set(bx, by, bz); group.add(s); beaconSprites.push(s);
  }
  {
    const g = new THREE.SphereGeometry(5, 8, 6); g.translate(1210, 648, -30); lampRedGeos.push(g);
    const s = glowSprite(0xff6a5a, 56, 56, 0.62); s.position.set(1210, 648, -30); group.add(s); beaconSprites.push(s);
  }
  // crane cabin windows
  boxTo(lampAmberGeos, 26, 13, 4, 900, 456, 182.5);
  boxTo(lampAmberGeos, 22, 11, 4, 2000, 450, 176.5);

  group.add(buildMerged(poleGeos, M.pole, { castShadow: true, name: 'polesAndPosts' }));
  group.add(buildMerged(lampAmberGeos, M.lampAmber, { name: 'lampsAmber' }));
  group.add(buildMerged(lampCyanGeos, M.lampCyan, { name: 'lampsCyan' }));
  group.add(buildMerged(lampRedGeos, M.lampRed, { name: 'beaconsRed' }));

  const coneAmberMat = basicMat(0xffc46a, { map: T.cone, transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
  group.add(buildMerged(coneAmberGeos, coneAmberMat, { name: 'conesAmber', renderOrder: 4 }));
  const coneCyanMat = basicMat(0x8fe9ff, { map: T.cone, transparent: true, opacity: 0.085, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
  group.add(buildMerged(coneCyanGeos, coneCyanMat, { name: 'conesCyan', renderOrder: 4 }));
  const poolAmberMat = basicMat(0xffc46a, { map: T.glow, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  group.add(buildMerged(poolAmberGeos, poolAmberMat, { name: 'poolsAmber', renderOrder: 2 }));
  const poolCyanMat = basicMat(0x8fe9ff, { map: T.glow, transparent: true, opacity: 0.20, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  group.add(buildMerged(poolCyanGeos, poolCyanMat, { name: 'poolsCyan', renderOrder: 2 }));

  // =========================================================================
  // BORDERS: bollards, quay fenders, rope, pallets, fences, notes
  // =========================================================================
  const bollardGeos = [];
  const bollardList = [[-198, 140], [-198, 420], [-198, 700], [-198, 980], [-198, 1260], [-198, 1540], [260, 1596], [900, 1610], [1500, 1606], [2100, 1596]];
  for (const [x, z] of bollardList) {
    cylTo(bollardGeos, 26, 28, 14, 10, x, 7, z);
    cylTo(bollardGeos, 15, 17, 40, 10, x, 34, z);
    cylTo(bollardGeos, 23, 20, 12, 10, x, 58, z);
  }
  const bollardMesh = buildMerged(bollardGeos, M.iron, { castShadow: true, name: 'bollards' });
  group.add(bollardMesh);

  // timber fender posts + wale along west quay wall
  const fenderGeos = [];
  boxTo(fenderGeos, 18, 16, 1900, -262, 16, 700);
  for (let z = 20; z <= 1640; z += 150) cylTo(fenderGeos, 12, 13, 88, 8, -272, -4, z);
  group.add(buildMerged(fenderGeos, M.wood, { name: 'quayFenders' }));

  // rope coils + mooring lines + buoy ropes
  const ropeGeos = [];
  const coilAt = (x, z, r = 26) => {
    torusTo(ropeGeos, r, 5.5, 5, 14, x, 6, z, [Math.PI / 2, 0, 0]);
    torusTo(ropeGeos, r * 0.86, 5, 5, 14, x + 3, 13, z - 2, [Math.PI / 2, 0.4, 0]);
    torusTo(ropeGeos, r * 0.68, 4.5, 5, 12, x - 2, 19.5, z + 1, [Math.PI / 2, 0.9, 0]);
  };
  coilAt(-168, 468, 27); coilAt(-160, 1034, 25); coilAt(388, 1556, 26); coilAt(1732, 1552, 27); coilAt(2228, 706, 24);
  beamTo(ropeGeos, [-572, 40, 352], [-198, 56, 426], 5.5); // mooring line boat bow -> bollard
  beamTo(ropeGeos, [-400, -6, 520], [-198, 44, 424], 4.5);
  group.add(buildMerged(ropeGeos, M.rope, { name: 'ropes' }));

  // pallets (merged)
  const palletGeos = [];
  const addPallet = (x, z, lvl = 0, ry = 0) => {
    const y0 = lvl * 15;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    for (let i = 0; i < 5; i++) {
      const g = new THREE.BoxGeometry(104, 5, 15);
      const off = new THREE.Vector3(-44 + i * 22, y0 + 13, 0).applyQuaternion(q);
      pushPart(palletGeos, g, [x + off.x, off.y, z + off.z], q);
    }
    for (const zz of [-40, 0, 40]) {
      const g = new THREE.BoxGeometry(104, 9, 12);
      const off = new THREE.Vector3(0, y0 + 4.5, zz).applyQuaternion(q);
      pushPart(palletGeos, g, [x + off.x, off.y, z + off.z], q);
    }
  };
  addPallet(150, 344, 0, 0.08); addPallet(150, 344, 1, 0.08); addPallet(2060, 352, 0, -0.12);
  addPallet(2224, 716, 0, Math.PI / 2 + 0.1); addPallet(2214, 690, 1, Math.PI / 2 - 0.05);
  addPallet(1300, 1588, 0, 0.05); addPallet(1300, 1588, 1, 0.05);
  group.add(buildMerged(palletGeos, M.wood, { castShadow: true, name: 'pallets' }));

  // chain-link fences (merged planes + posts into poleGeos group)
  const chainGeos = [];
  const fenceDefs = [[2200, 880, Math.PI / 2], [2200, 1300, Math.PI / 2], [48, 930, Math.PI / 2], [48, 1185, Math.PI / 2]];
  for (const [x, z, ry] of fenceDefs) {
    const pg = new THREE.PlaneGeometry(250, 112);
    pushPart(chainGeos, pg, [x, 58, z], null, [0, ry, 0]);
  }
  group.add(buildMerged(chainGeos, M.chain, { name: 'chainFence' }));
  // posts for fences (added to a fresh merged mesh)
  const postGeos = [];
  for (const [x, z, ry] of fenceDefs) {
    const dx = Math.cos(ry) * 125, dz = -Math.sin(ry) * 125;
    for (const s of [-1, 1]) { cylTo(postGeos, 6, 7, 128, 6, x + dx * s, 64, z + dz * s); boxTo(postGeos, 26, 6, 10, x + dx * s, 30, z + dz * s, [0, ry, 0]); }
    boxTo(postGeos, 252, 7, 7, x, 116, z, [0, ry, 0]);
    boxTo(postGeos, 252, 6, 6, x, 6, z, [0, ry, 0]);
  }
  group.add(buildMerged(postGeos, M.pole, { name: 'fencePosts', castShadow: true }));

  // scattered paper notes (merged into 1 draw call)
  const noteGeos = [];
  const notes = [[420, 470, 0.3], [980, 760, 1.1], [1180, 1010, 2.2], [640, 940, 0.7], [1560, 720, 2.8], [1320, 430, 0.2], [215, 1040, 1.5], [1985, 860, 0.9], [830, 1265, 2.5], [1700, 1295, 0.4], [480, 1490, 1.9], [1140, 1478, 0.8], [2030, 1350, 2.1], [300, 720, 2.9], [1835, 480, 1.3], [770, 385, 0.6], [1120, 900, 1.7], [1430, 1140, 0.5]];
  for (const [x, z, s] of notes) flatTo(noteGeos, 19 + (s % 1) * 8, 25, x + (s % 0.5) * 30, 0.66, z, s * 1.7);
  group.add(buildMerged(noteGeos, M.paper, { name: 'paperNotes', renderOrder: 1 }));

  // =========================================================================
  // PROPS — drums, fish crates, buoys, forklift
  // =========================================================================
  const drumRibGeos = [];
  const drumLabelTex = {}; for (const d of DRUM_DEFS) drumLabelTex[d.key] = makeDrumLabelTexture(d.label, d.ink);
  const drumLabelMat = {}; for (const d of DRUM_DEFS) drumLabelMat[d.key] = basicMat(0xffffff, { map: drumLabelTex[d.key], transparent: true });
  const drumDefByKey = Object.fromEntries(DRUM_DEFS.map((d) => [d.key, d]));
  const drumGeo = new THREE.CylinderGeometry(26, 26, 72, 12);
  const addDrum = (x, z, kind = 'amber', ry = 0, lying = false) => {
    const def = drumDefByKey[kind];
    const body = new THREE.Mesh(drumGeo, tm(def.color));
    addOutline(body, 1.06, INK);
    if (!lying) {
      body.position.set(x, 36, z); body.rotation.y = ry; body.castShadow = true; group.add(body);
      const lp = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), drumLabelMat[kind]);
      lp.position.set(x + Math.sin(ry) * 26.3, 40, z + Math.cos(ry) * 26.3); lp.rotation.y = ry; group.add(lp);
      torusTo(drumRibGeos, 26.8, 2.2, 4, 12, x, 52.5, z, [Math.PI / 2, 0, 0]);
      torusTo(drumRibGeos, 26.8, 2.2, 4, 12, x, 19.5, z, [Math.PI / 2, 0, 0]);
      cylTo(drumRibGeos, 7, 7, 6, 6, x, 74, z);
    } else {
      body.position.set(x, 26, z); body.rotation.z = Math.PI / 2; body.rotation.y = ry; body.castShadow = true; group.add(body);
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry);
      for (const s of [-15.5, 15.5]) {
        const g = new THREE.TorusGeometry(26.8, 2.2, 4, 12); g.rotateY(Math.PI / 2); g.translate(s, 0, 0); g.applyQuaternion(q); g.translate(x, 26, z); drumRibGeos.push(g);
      }
      for (const s of [-36, 36]) {
        const g = new THREE.CylinderGeometry(7, 7, 6, 6); g.rotateZ(Math.PI / 2); g.translate(s, 0, 0); g.applyQuaternion(q); g.translate(x, 26, z); drumRibGeos.push(g);
      }
    }
  };
  // drums (border zones only)
  addDrum(-135, 540, 'amber', 0.3); addDrum(-78, 560, 'teal', 1.4);
  addDrum(-70, 765, 'red', 0.9); addDrum(-20, 790, 'amber', 2.2);
  addDrum(-166, 900, 'navy', 0.5, true);
  addDrum(-18, 1352, 'teal', 0.2); addDrum(34, 1372, 'red', 1.1);
  addDrum(2248, 470, 'amber', 0.4); addDrum(2214, 510, 'navy', 1.3);
  addDrum(2210, 1290, 'red', 0.7); addDrum(2376, 902, 'teal', 1.9);
  addDrum(760, 1524, 'amber', 0.7, true); addDrum(1440, 1540, 'teal', 1.2, true);
  addDrum(2000, 1372, 'red', 0.2); addDrum(1980, 1560, 'amber', 1.0);
  addDrum(220, 300, 'navy', 0.4); addDrum(252, 336, 'amber', 1.6);
  addDrum(1930, 300, 'red', 0.8); addDrum(1884, 318, 'teal', 2.0); addDrum(1952, 254, 'amber', 0.1);
  group.add(buildMerged(drumRibGeos, M.trim, { name: 'drumTrim' }));

  // fish crates
  const crateMats = {}; for (const k of Object.keys(CRATE_DEFS)) crateMats[k] = toonMat(0xffffff, { map: makeCrateTexture(k) });
  const crateGeo = new THREE.BoxGeometry(76, 44, 56);
  const iceMat = toonMat(0xbfe9f2, { emissive: 0x2c6b7e, emissiveIntensity: 0.4 });
  const addCrate = (x, z, kind = 'ikan', lvl = 0, ry = 0, ice = false) => {
    const m = new THREE.Mesh(crateGeo, crateMats[kind]);
    m.position.set(x, 22 + lvl * 44, z); m.rotation.y = ry; addOutline(m, 1.05, INK); m.castShadow = true; group.add(m);
    if (ice) { const t = new THREE.Mesh(new THREE.BoxGeometry(68, 6, 48), iceMat); t.position.set(x, 46 + lvl * 44, z); t.rotation.y = ry; group.add(t); }
  };
  const crateStack = (x, z, kinds, ice = false) => {
    addCrate(x - 42, z, kinds[0], 0, (rng() - 0.5) * 0.2, kinds[0] === 'es');
    addCrate(x + 42, z + 3, kinds[1] || kinds[0], 0, (rng() - 0.5) * 0.2, kinds[1] === 'es');
    if (kinds[2]) addCrate(x, z, kinds[2], 1, (rng() - 0.5) * 0.3, ice || kinds[2] === 'es');
  };
  crateStack(-148, 828, ['kerapu', 'ikan', 'udang'], true);
  addCrate(-92, 872, 'ikan', 0, 0.35, true);
  crateStack(2226, 806, ['udang', 'ikan', 'kerapu'], true);
  addCrate(2172, 858, 'es', 0, -0.2);
  crateStack(330, 1400, ['ikan', 'kerapu', 'ikan'], false);
  addCrate(560, 1502, 'udang', 0, 0.2, true);
  crateStack(1670, 1482, ['kerapu', 'es', 'ikan'], false);
  addCrate(1900, 1412, 'ikan', 0, -0.3, true);
  addCrate(1010, 1562, 'udang', 0, 0.15); addCrate(1290, 1482, 'kerapu', 0, 0.4);
  addCrate(170, 300, 'udang', 0, 0.1); addCrate(212, 292, 'ikan', 0, -0.2, true);
  addCrate(2030, 340, 'kerapu', 0, -0.15); addCrate(2040, 346, 'es', 1, 0.25, true);

  // buoys
  const buoyGeoBody = new THREE.SphereGeometry(27, 12, 9), buoyGeoBand = new THREE.TorusGeometry(27.5, 5, 5, 14), buoyGeoTop = new THREE.CylinderGeometry(9, 11, 14, 8), buoyGeoRing = new THREE.TorusGeometry(9, 2.8, 4, 10);
  const buoyWhite = toonMat(0xe8e2d2), buoyDark = tm(0x2a3640);
  for (const [x, z, col] of [[-170, 596, 0xd9582e], [2242, 1010, 0xd9a53a], [845, 1590, 0xd9582e], [304, 1570, 0x2f8a8c]]) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const body = new THREE.Mesh(buoyGeoBody, tm(col)); body.position.y = 30; body.scale.set(1, 0.92, 1); addOutline(body, 1.07, INK); g.add(body);
    const band = new THREE.Mesh(buoyGeoBand, buoyWhite); band.position.y = 30; band.rotation.x = Math.PI / 2; g.add(band);
    const top = new THREE.Mesh(buoyGeoTop, buoyDark); top.position.y = 62; g.add(top);
    const ring = new THREE.Mesh(buoyGeoRing, buoyDark); ring.position.y = 72; g.add(ring);
    g.rotation.y = rng() * TAU;
    body.castShadow = true;
    group.add(g);
  }

  // forklift (west border, near mooring)
  {
    const fk = new THREE.Group(); fk.position.set(-42, 0, 612); fk.rotation.y = 0.5;
    const amberMat = tm(0xd8962a), darkMat = tm(0x27343f), steelMat = tm(0x7b8994), blackMat = tm(0x11161b);
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(84, 36, 132), amberMat); chassis.position.set(0, 36, 0); addOutline(chassis, 1.05, INK); fk.add(chassis);
    const cw = new THREE.Mesh(new THREE.BoxGeometry(82, 48, 46), darkMat); cw.position.set(0, 42, 56); addOutline(cw, 1.05, INK); fk.add(cw);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(78, 22, 50), amberMat); hood.position.set(0, 62, 26); addOutline(hood, 1.05, INK); fk.add(hood);
    // merged local framework
    const fw = [];
    boxTo(fw, 10, 190, 12, -23, 108, -64); boxTo(fw, 10, 190, 12, 23, 108, -64); boxTo(fw, 56, 10, 12, 0, 200, -64);
    boxTo(fw, 60, 12, 8, 0, 40, -70);
    for (const px of [-36, 36]) for (const pz of [-18, 34]) boxTo(fw, 6, 82, 6, px, 116, pz);
    boxTo(fw, 86, 8, 78, 0, 160, 8);
    fk.add(buildMerged(fw, darkMat, { castShadow: true }));
    const fg = [];
    boxTo(fg, 11, 7, 92, -22, 26, -112); boxTo(fg, 11, 7, 92, 22, 26, -112);
    fk.add(buildMerged(fg, steelMat));
    // seat
    const sg = [];
    boxTo(sg, 36, 10, 36, 0, 78, 14); boxTo(sg, 36, 30, 8, 0, 92, 32);
    fk.add(buildMerged(sg, darkMat));
    // wheels merged
    const wg = [];
    for (const wx of [-47, 47]) for (const wz of [-42, 42]) {
      const c = new THREE.CylinderGeometry(21, 21, 16, 12); c.rotateZ(Math.PI / 2); c.translate(wx, 21, wz); wg.push(c);
    }
    fk.add(buildMerged(wg, blackMat, { castShadow: true }));
    // steering + beacon + glow
    const sw = new THREE.Mesh(new THREE.TorusGeometry(9, 2.5, 5, 10), darkMat); sw.position.set(0, 96, -2); sw.rotation.x = -0.9; fk.add(sw);
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 8, 8), M.lampAmber); beacon.position.set(0, 168, 20); fk.add(beacon);
    const bglow = glowSprite(0xffc46a, 56, 56, 0.55); bglow.position.set(0, 178, 20); fk.add(bglow);
    fk.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    group.add(fk);
  }

  group.add(buildMerged(frameGeos, M.frame, { name: 'signFrames' }));

  // =========================================================================
  // LIGHTS
  // =========================================================================
  const hemi = new THREE.HemisphereLight(0x6fa8d6, 0x122a2e, 1.3);
  group.add(hemi);
  const key = new THREE.DirectionalLight(0xa9e6ff, 1.8);
  key.position.set(-350, 1100, -700);
  key.target.position.set(1100, 0, 720);
  group.add(key); group.add(key.target);
  const fill = new THREE.DirectionalLight(0x3d7fb0, 0.7);
  fill.position.set(900, 700, 2200);
  fill.target.position.set(1100, 50, 700);
  group.add(fill); group.add(fill.target);

  const neonCyanLight = new THREE.PointLight(0x2fcfe6, 105000, 1600, 2); neonCyanLight.position.set(620, 180, 480); group.add(neonCyanLight);
  const neonMagentaLight = new THREE.PointLight(0xff4d8d, 130000, 1600, 2); neonMagentaLight.position.set(1510, 180, 450); group.add(neonMagentaLight);
  const amberLight = new THREE.PointLight(0xffb347, 100000, 1200, 2); amberLight.position.set(1100, 150, 800); group.add(amberLight);
  const tealLight = new THREE.PointLight(0x2cc4d6, 38000, 950, 2); tealLight.position.set(150, 130, 820); group.add(tealLight);

  // optional shadows (only cost when renderer.shadowMap.enabled)
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -1500; key.shadow.camera.right = 1500;
  key.shadow.camera.top = 950; key.shadow.camera.bottom = -950;
  key.shadow.camera.near = 100; key.shadow.camera.far = 4200;
  key.shadow.bias = -0.0006; key.shadow.normalBias = 2.5;

  // =========================================================================
  // RAIN + MIST
  // =========================================================================
  const RAIN_N = 240, RAIN_TOP = 540;
  const rainDrops = [];
  const rainPos = new Float32Array(RAIN_N * 6);
  for (let i = 0; i < RAIN_N; i++) {
    const len = 46 + rng() * 56;
    rainDrops.push({
      x: 20 + rng() * 2160, z: 40 + rng() * 1480, y: rng() * RAIN_TOP,
      len, sp: 560 + rng() * 330, dx: -len * (0.13 + rng() * 0.05), dz: len * 0.05, jit: 10 + rng() * 70,
    });
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0xaee8f6, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false; rain.renderOrder = 8;
  group.add(rain);

  const mists = [];
  const mistDefs = [
    // x, y, z, sx, sy, op, ampX, sp, drift
    [-560, 26, 300, 900, 190, 0.16, 60, 0.13], [-760, 30, 760, 1100, 240, 0.15, 80, 0.09],
    [-470, 22, 1180, 820, 170, 0.14, 55, 0.15], [-980, 40, 1450, 1200, 260, 0.12, 90, 0.08],
    [-420, 20, 1560, 760, 160, 0.13, 50, 0.17],
    [240, 40, 196, 760, 170, 0.11, 70, 0.1], [930, 48, 190, 900, 180, 0.10, 80, 0.08],
    [1600, 44, 196, 820, 170, 0.11, 70, 0.11], [2120, 46, 220, 700, 160, 0.10, 60, 0.09],
    [300, 24, 1700, 1000, 200, 0.12, 70, 0.07], [1500, 24, 1760, 1100, 220, 0.11, 75, 0.08],
  ];
  for (const [x, y, z, sx, sy, op, ampX, sp] of mistDefs) {
    const opV = op * 1.35; // subtle sea haze, readable over the dark water
    const mat = new THREE.SpriteMaterial({ map: T.mist, color: new THREE.Color(0xb4dfec), transparent: true, opacity: opV, depthWrite: false, fog: true });
    const spr = new THREE.Sprite(mat);
    spr.position.set(x, y, z); spr.scale.set(sx, sy, 1);
    group.add(spr);
    mists.push({ spr, mat, x, y, z, op: opV, ampX, sp, ph: rng() * TAU });
  }

  // initial static state
  group.traverse((o) => { if (o.isMesh && o.castShadow === undefined) o.castShadow = false; });

  // =========================================================================
  // UPDATE
  // =========================================================================
  const fogBaseCol = new THREE.Color(0x0b2233);
  const bgBaseCol = new THREE.Color(0x05131f);
  const flashCol = new THREE.Color(0x6aa6cf);
  const baseHemi = 1.3, baseKey = 1.8, baseFill = 0.7;
  const state = { t: 0 };

  function update(dt = 0, time) {
    if (disposed) return;
    const d = Math.min(Math.max(dt || 0, 0), 0.1);
    state.t += d;
    const t = (typeof time === 'number' && isFinite(time)) ? time : state.t;

    // --- rain ---
    for (let i = 0; i < RAIN_N; i++) {
      const r = rainDrops[i];
      r.y -= r.sp * d;
      if (r.y + r.len < 0) r.y = RAIN_TOP + r.jit;
      const o = i * 6;
      rainPos[o] = r.x; rainPos[o + 1] = r.y; rainPos[o + 2] = r.z;
      rainPos[o + 3] = r.x + r.dx; rainPos[o + 4] = r.y - r.len; rainPos[o + 5] = r.z + r.dz;
    }
    rainGeo.attributes.position.needsUpdate = true;

    // --- sea ---
    T.water.offset.x = t * 0.006 + Math.sin(t * 0.11) * 0.012;
    T.water.offset.y = Math.sin(t * 0.07) * 0.008 - t * 0.004;
    T.glint.offset.x = -t * 0.011 + Math.sin(t * 0.17) * 0.02;
    T.glint.offset.y = t * 0.007 + Math.sin(t * 0.09) * 0.006;
    glintMat.opacity = 0.64 + 0.16 * Math.sin(t * 0.9 + 0.4);
    for (const wv of waveBands) {
      const s = Math.sin(t * wv.sp + wv.ph);
      wv.mesh.position.x = wv.x + s * wv.amp;
      wv.mesh.position.z = wv.z + Math.cos(t * wv.sp * 0.7 + wv.ph) * 12;
      wv.mesh.position.y = -7.2 + s * 0.7;
      wv.mat.opacity = wv.op * (0.62 + 0.38 * Math.sin(t * 1.25 + wv.ph * 1.7));
    }
    // --- boat bobbing ---
    boat.position.y = Math.sin(t * 0.75) * 2.4 - 1.5;
    boat.rotation.z = Math.sin(t * 0.55 + 0.6) * 0.022;
    boat.rotation.x = Math.sin(t * 0.62) * 0.017;

    // --- neon flicker ---
    const f1 = flicker(t, 1.7), f2 = flicker(t, 5.3);
    sign1Mat.opacity = 0.86 + 0.14 * f1;
    halo1.material.opacity = 0.42 * (0.5 + 0.5 * f1);
    neonCyanLight.intensity = 105000 * (0.66 + 0.34 * f1);
    poolCyan.mat.opacity = 0.22 * (0.5 + 0.5 * f1);
    sign2Mat.opacity = 0.86 + 0.14 * f2;
    halo2.material.opacity = 0.40 * (0.5 + 0.5 * f2);
    neonMagentaLight.intensity = 130000 * (0.66 + 0.34 * f2);
    poolMagenta.mat.opacity = 0.20 * (0.5 + 0.5 * f2);
    for (const m of miniMats) m.mat.opacity = 0.82 + 0.18 * flicker(t, m.seed);
    for (const s of miniSprites) s.sp.material.opacity = s.op * (0.55 + 0.45 * flicker(t, s.seed));

    // --- puddles shimmer ---
    for (const p of puddles) {
      const s = Math.sin(t * p.sp + p.ph);
      p.mat.opacity = p.op * (0.70 + 0.30 * s);
      p.mesh.scale.x = p.sx * (1 + 0.035 * Math.sin(t * p.sp * 0.7 + p.ph));
      p.mesh.position.x = p.x + Math.sin(t * 0.8 + p.ph) * 2.4;
    }
    // --- sodium light breathing ---
    amberLight.intensity = 100000 * (0.92 + 0.08 * Math.sin(t * 1.3));
    poolAmber.mat.opacity = 0.12 * (0.9 + 0.1 * Math.sin(t * 1.1));

    // --- mist drift ---
    for (const m of mists) {
      m.spr.position.x = m.x + Math.sin(t * m.sp + m.ph) * m.ampX;
      m.spr.position.y = m.y + Math.sin(t * m.sp * 1.4 + m.ph * 2) * 4;
      m.mat.opacity = m.op * (0.72 + 0.28 * Math.sin(t * m.sp * 1.6 + m.ph * 2));
    }

    // --- lightning ---
    const fl = lightningEnv(t);
    hemi.intensity = baseHemi * (1 + 0.85 * fl);
    key.intensity = baseKey * (1 + 1.1 * fl);
    fill.intensity = baseFill * (1 + 0.5 * fl);
    skyMat.color.setScalar(1 + 1.6 * fl);
    waterMat.color.setScalar(1 + 1.5 * fl);
    rainMat.opacity = 0.42 + 0.22 * fl;
    if (sceneRef) {
      if (sceneRef.fog && sceneRef.fog.color) sceneRef.fog.color.copy(fogBaseCol).lerp(flashCol, fl * 0.5);
      if (sceneRef.background && sceneRef.background.isColor) sceneRef.background.copy(bgBaseCol).lerp(flashCol, fl * 0.35);
    }
    // beacons blink
    const bl = 0.45 + 0.55 * Math.pow(Math.max(0, Math.sin(t * 2.2)), 3);
    for (const s of beaconSprites) s.material.opacity = 0.75 * bl;
  }

  // prime static buffers once
  update(0, 0);

  // =========================================================================
  // DISPOSE
  // =========================================================================
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (group.parent) group.parent.remove(group);
    const geos = new Set(), mats = new Set(), texs = new Set();
    group.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of ms) {
        if (!m || !m.isMaterial) continue;
        if (m === inkShared) continue;
        mats.add(m);
        if (m.map && m.map !== T.glow) texs.add(m.map);
      }
    });
    for (const t of texs) { try { t.dispose(); } catch (_) { /* ignore */ } }
    for (const m of mats) { try { m.dispose(); } catch (_) { /* ignore */ } }
    // shared kit ink material is intentionally kept (cached globally)
    for (const g of geos) { try { g.dispose(); } catch (_) { /* ignore */ } }
    group.clear();
  }

  if (sceneRef) sceneRef.add(group);

  group.userData = {
    stage: 2, name: 'DERMAGA LINTAH',
    clearCenter: [350, 1850, 420, 1150],
    gameplayHint: { rainCount: RAIN_N, puddles: puddles.length, containers: containers.length },
  };

  return {
    group,
    update,
    dispose,
    fog: { color: 0x0b2233, near: 1900, far: 3600 },
    background: 0x05131f,
  };
}
