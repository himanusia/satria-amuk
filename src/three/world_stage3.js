// SATRIA AMUK 3D — STAGE 3: MENARA ANGGARAN
// Storm-lashed golden palace rooftop / throne hall of corruption.
// Units = legacy 2D data px. Arena x 0..2200, z 0..1400, y up (south = +z = toward camera).
import * as THREE from 'three';
import {
  TAU, clamp, mulberry32, G, toonMat, basicMat, canvasTexture, glowTexture,
} from './kit.js';

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _m = new THREE.Matrix4();

function sizeofScale(s) {
  if (typeof s === 'number') _s.set(s, s, s); else _s.set(s[0], s[1], s[2]);
  return _s;
}

/** Merges non-indexed position/normal/uv geometries into one BufferGeometry. */
function mergeNav(geos) {
  let total = 0;
  for (const g of geos) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  let o = 0;
  for (const g of geos) {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    pos.set(p.array, o * 3);
    if (n) nor.set(n.array, o * 3);
    if (u) uv.set(u.array, o * 2);
    o += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.computeBoundingSphere();
  return out;
}

/** Collects transformed geometries per material and merges each bucket into one draw call. */
class Batch {
  constructor() { this.buckets = new Map(); }
  add(geo, mat, { pos = [0, 0, 0], rot = [0, 0, 0], scale = 1, matrix = null } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    geo.dispose();
    if (matrix) {
      g.applyMatrix4(matrix);
    } else {
      _v.set(pos[0], pos[1], pos[2]);
      _e.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
      _q.setFromEuler(_e);
      _m.compose(_v, _q, sizeofScale(scale));
      g.applyMatrix4(_m);
    }
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    }
    g.morphAttributes = {};
    let arr = this.buckets.get(mat);
    if (!arr) { arr = []; this.buckets.set(mat, arr); }
    arr.push(g);
  }
  flush(parent) {
    let count = 0;
    for (const [mat, arr] of this.buckets) {
      const merged = mergeNav(arr);
      for (const g of arr) g.dispose();
      if (!merged) { console.warn('[stage3] merge failed for a material bucket'); continue; }
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = 's3_static_batch';
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
      count++;
    }
    this.buckets.clear();
    return count;
  }
}

/** Local-space builder: local coords -> optional base transform -> batch. */
function makeCtx(batch, baseMatrix = null) {
  const add = (geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale = 1) => {
    if (!baseMatrix) { batch.add(geo, mat, { pos, rot, scale }); return; }
    _v.set(pos[0], pos[1], pos[2]);
    _e.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
    _q.setFromEuler(_e);
    const m = new THREE.Matrix4().compose(_v, _q, sizeofScale(scale)).premultiply(baseMatrix);
    batch.add(geo, mat, { matrix: m });
  };
  return {
    add,
    box: (mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => add(G.box(w, h, d), mat, [x, y, z], [rx, ry, rz]),
    cyl: (mat, rt, rb, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 14) => add(G.cyl(rt, rb, h, seg), mat, [x, y, z], [rx, ry, rz]),
    sph: (mat, r, x, y, z, sx = 1, sy = 1, sz = 1, ws = 14, hs = 10) => add(G.sphere(r, ws, hs), mat, [x, y, z], [0, 0, 0], [sx, sy, sz]),
    cone: (mat, r, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 10) => add(G.cone(r, h, seg), mat, [x, y, z], [rx, ry, rz]),
    tor: (mat, r, tube, x, y, z, rx = 0, ry = 0, rz = 0, arc = TAU, rs = 7, ts = 20) => add(G.torus(r, tube, rs, ts, arc), mat, [x, y, z], [rx, ry, rz]),
    octa: (mat, r, x, y, z, sx = 1, sy = 1, sz = 1) => add(G.octa(r), mat, [x, y, z], [0, 0, 0], [sx, sy, sz]),
  };
}

function softPuff(ctx, x, y, rx, ry, inner, mid, outer, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, inner);
  g.addColorStop(0.55, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawFittedText(ctx, text, cx, cy, maxW, startSize, minSize, o) {
  ctx.save();
  const family = o.font || 'Impact, "Arial Black", "Helvetica Neue", sans-serif';
  const weight = o.weight || 900;
  if ('letterSpacing' in ctx) ctx.letterSpacing = (o.spacing || 0) + 'px';
  let size = startSize;
  for (;;) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxW || size <= minSize) break;
    size -= 2;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  if (o.shadow) { ctx.shadowColor = o.shadow; ctx.shadowBlur = o.shadowBlur || 14; }
  if (o.stroke) {
    ctx.strokeStyle = o.stroke;
    ctx.lineWidth = (o.strokeW || 8) * 2;
    ctx.strokeText(text, cx, cy);
    ctx.shadowBlur = 0;
    ctx.lineWidth = o.strokeW || 8;
    ctx.strokeText(text, cx, cy);
  }
  ctx.shadowBlur = 0;
  const g = ctx.createLinearGradient(0, cy - size * 0.48, 0, cy + size * 0.48);
  for (const [stop, col] of o.fillStops) g.addColorStop(stop, col);
  ctx.fillStyle = g;
  ctx.fillText(text, cx, cy);
  ctx.restore();
  return size;
}

function drawKawung2D(ctx, cx, cy, R, lw, stroke, fill) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineWidth = lw;
  ctx.strokeStyle = stroke;
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4;
    ctx.save();
    ctx.translate(Math.cos(a) * R * 0.52, Math.sin(a) * R * 0.52);
    ctx.rotate(a);
    ctx.beginPath(); ctx.ellipse(0, 0, R * 0.5, R * 0.28, 0, 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.moveTo(0, -R * 0.22); ctx.lineTo(R * 0.22, 0); ctx.lineTo(0, R * 0.22); ctx.lineTo(-R * 0.22, 0); ctx.closePath();
  ctx.fillStyle = fill || 'rgba(246,185,59,.25)'; ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawBannerCrown(ctx, cx, cy, R) {
  ctx.save();
  // medallion backdrop
  let bg = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R * 1.12);
  bg.addColorStop(0, 'rgba(150,32,26,.88)');
  bg.addColorStop(0.62, 'rgba(70,10,18,.86)');
  bg.addColorStop(1, 'rgba(24,4,9,.25)');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(cx, cy, R * 1.12, 0, TAU); ctx.fill();
  // rays
  ctx.save(); ctx.translate(cx, cy);
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * TAU;
    const r0 = R * 0.97, r1 = R * (i % 2 ? 1.08 : 1.2);
    ctx.strokeStyle = i % 2 ? 'rgba(255,208,108,.62)' : 'rgba(246,185,59,.95)';
    ctx.lineWidth = i % 2 ? 4 : 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); ctx.stroke();
  }
  ctx.strokeStyle = '#f6c35a'; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(56,10,12,.85)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, R * 0.9, 0, TAU); ctx.stroke();
  // kawung petals ring
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU;
    drawKawung2D(ctx, Math.cos(a) * R * 0.78, Math.sin(a) * R * 0.78, R * 0.09, 2.6, 'rgba(255,218,130,.8)', null);
  }
  ctx.restore();
  // crown silhouette
  const P = (fx, fy) => [cx + fx * R, cy + fy * R];
  const path = new Path2D();
  let p = P(-0.56, 0.44); path.moveTo(p[0], p[1]);
  p = P(-0.66, -0.28); path.lineTo(p[0], p[1]);
  p = P(-0.34, 0.02); path.lineTo(p[0], p[1]);
  p = P(-0.3, -0.62); path.lineTo(p[0], p[1]);
  p = P(0, -0.16); path.lineTo(p[0], p[1]);
  p = P(0.3, -0.62); path.lineTo(p[0], p[1]);
  p = P(0.34, 0.02); path.lineTo(p[0], p[1]);
  p = P(0.66, -0.28); path.lineTo(p[0], p[1]);
  p = P(0.56, 0.44); path.lineTo(p[0], p[1]);
  path.closePath();
  let cg = ctx.createLinearGradient(0, cy - R * 0.64, 0, cy + R * 0.45);
  cg.addColorStop(0, '#fff2c1'); cg.addColorStop(0.3, '#ffd469'); cg.addColorStop(0.6, '#e89a24'); cg.addColorStop(0.85, '#ffe08a'); cg.addColorStop(1, '#a86212');
  ctx.shadowColor = 'rgba(255,150,40,.75)'; ctx.shadowBlur = 18;
  ctx.fillStyle = cg; ctx.fill(path);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#2a0908'; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke(path);
  // band
  ctx.fillStyle = '#f7c65b'; ctx.fillRect(cx - R * 0.58, cy + R * 0.44, R * 1.16, R * 0.22);
  ctx.strokeStyle = '#2a0908'; ctx.lineWidth = 6; ctx.strokeRect(cx - R * 0.58, cy + R * 0.44, R * 1.16, R * 0.22);
  ctx.fillStyle = '#8e1b1b';
  for (let k = -2; k <= 2; k++) { ctx.save(); ctx.translate(cx + k * R * 0.24, cy + R * 0.55); ctx.rotate(Math.PI / 4); ctx.fillRect(-R * 0.055, -R * 0.055, R * 0.11, R * 0.11); ctx.restore(); }
  // gems
  for (const [gx, gy] of [[-0.66, -0.33], [0.66, -0.33], [-0.3, -0.67], [0.3, -0.67]]) {
    const q = P(gx, gy);
    ctx.fillStyle = '#fff2b8'; ctx.beginPath(); ctx.arc(q[0], q[1], R * 0.07, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#3a0c0b'; ctx.lineWidth = 4; ctx.stroke();
  }
  ctx.fillStyle = '#ff4a2a'; ctx.beginPath(); ctx.arc(cx, cy + R * 0.55, R * 0.09, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#2a0908'; ctx.lineWidth = 4; ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Procedural textures
// ---------------------------------------------------------------------------
function makeFloorTexture() {
  return canvasTexture(2048, 1464, (ctx, W, H) => {
    const SX = W / 2800, SY = H / 2000;
    const rnd = mulberry32(0x51a6e3);
    ctx.fillStyle = '#09070f'; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.scale(SX, SY); ctx.translate(300, 300); // world coords: x -300..2500, z -300..1700

    // polished obsidian base + violet sheen fields
    let g = ctx.createRadialGradient(1100, 760, 80, 1100, 760, 1250);
    g.addColorStop(0, '#1d152e'); g.addColorStop(0.42, '#130f20'); g.addColorStop(1, '#09070f');
    ctx.fillStyle = g; ctx.fillRect(-300, -300, 2800, 2000);
    for (const [x, z, r, a] of [[1100, 720, 880, 0.42], [520, 420, 500, 0.25], [1700, 1050, 540, 0.24], [1640, 380, 430, 0.17]]) {
      const rg = ctx.createRadialGradient(x, z, 10, x, z, r);
      rg.addColorStop(0, `rgba(64,46,118,${a})`); rg.addColorStop(1, 'rgba(64,46,118,0)');
      ctx.fillStyle = rg; ctx.fillRect(x - r, z - r, r * 2, r * 2);
    }

    // marble veins
    for (let i = 0; i < 210; i++) {
      let x = -300 + rnd() * 2800, z = -300 + rnd() * 2000;
      ctx.beginPath(); ctx.moveTo(x, z);
      let ang = rnd() * TAU;
      const segs = 2 + ((rnd() * 3) | 0);
      for (let s = 0; s < segs; s++) {
        ang += (rnd() - 0.5) * 0.9;
        const len = 60 + rnd() * 170;
        const mx = x + Math.cos(ang) * len * 0.5 + (rnd() - 0.5) * 36;
        const mz = z + Math.sin(ang) * len * 0.5 + (rnd() - 0.5) * 36;
        x += Math.cos(ang) * len; z += Math.sin(ang) * len;
        ctx.quadraticCurveTo(mx, mz, x, z);
      }
      ctx.strokeStyle = rnd() < 0.55 ? `rgba(126,110,186,${0.045 + rnd() * 0.11})` : `rgba(4,3,8,${0.25 + rnd() * 0.3})`;
      ctx.lineWidth = 0.8 + rnd() * 2.8;
      ctx.stroke();
    }

    // slab seams
    ctx.strokeStyle = 'rgba(200,160,90,.075)'; ctx.lineWidth = 2.2;
    for (let x = -100; x <= 2400; x += 250) { ctx.beginPath(); ctx.moveTo(x, -300); ctx.lineTo(x, 1700); ctx.stroke(); }
    for (let z = -50; z <= 1650; z += 250) { ctx.beginPath(); ctx.moveTo(-300, z); ctx.lineTo(2500, z); ctx.stroke(); }

    // --- inlay helpers ---
    const GOLD = (a) => `rgba(255,204,94,${a})`;
    const HILITE = (a) => `rgba(255,240,172,${a})`;
    const CRIM = (a) => `rgba(146,28,28,${a})`;

    const kawung = (cx, cz, R, lw, alpha, withFill = true) => {
      ctx.save(); ctx.translate(cx, cz);
      ctx.lineWidth = lw; ctx.strokeStyle = GOLD(alpha);
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + Math.PI / 4;
        ctx.save();
        ctx.translate(Math.cos(a) * R * 0.52, Math.sin(a) * R * 0.52);
        ctx.rotate(a);
        ctx.beginPath(); ctx.ellipse(0, 0, R * 0.5, R * 0.28, 0, 0, TAU);
        if (withFill) { ctx.fillStyle = CRIM(0.22); ctx.fill(); }
        ctx.stroke(); ctx.restore();
      }
      ctx.beginPath(); ctx.moveTo(0, -R * 0.22); ctx.lineTo(R * 0.22, 0); ctx.lineTo(0, R * 0.22); ctx.lineTo(-R * 0.22, 0); ctx.closePath();
      ctx.fillStyle = GOLD(0.25); ctx.fill(); ctx.stroke();
      ctx.restore();
    };

    const medallion = (cx, cz, R) => {
      ctx.save(); ctx.translate(cx, cz);
      const n = R > 250 ? 12 : 8;
      let dg = ctx.createRadialGradient(0, 0, R * 0.08, 0, 0, R);
      dg.addColorStop(0, 'rgba(128,28,32,.24)'); dg.addColorStop(0.55, 'rgba(42,24,74,.3)'); dg.addColorStop(1, 'rgba(18,10,30,0)');
      ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
      // concentric gold rings
      ctx.strokeStyle = GOLD(0.82); ctx.lineWidth = R * 0.024; ctx.beginPath(); ctx.arc(0, 0, R * 0.985, 0, TAU); ctx.stroke();
      ctx.strokeStyle = HILITE(0.55); ctx.lineWidth = R * 0.008; ctx.beginPath(); ctx.arc(0, 0, R * 0.955, 0, TAU); ctx.stroke();
      ctx.strokeStyle = GOLD(0.62); ctx.lineWidth = R * 0.011; ctx.beginPath(); ctx.arc(0, 0, R * 0.79, 0, TAU); ctx.stroke();
      ctx.strokeStyle = GOLD(0.45); ctx.lineWidth = R * 0.007; ctx.beginPath(); ctx.arc(0, 0, R * 0.4, 0, TAU); ctx.stroke();
      // outer ring ticks
      for (let i = 0; i < 48; i++) {
        const a = i / 48 * TAU;
        const r0 = R * (i % 4 === 0 ? 0.80 : 0.835), r1 = R * 0.935;
        ctx.strokeStyle = i % 4 === 0 ? GOLD(0.75) : GOLD(0.38); ctx.lineWidth = R * (i % 4 === 0 ? 0.011 : 0.006);
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); ctx.stroke();
      }
      // radial kawung petals (mandala)
      for (let i = 0; i < n; i++) {
        ctx.save(); ctx.rotate(i / n * TAU);
        const py = -R * 0.6;
        const pr = R * 0.125;
        for (let k = 0; k < 4; k++) {
          const pa = k * Math.PI / 2 + Math.PI / 4;
          ctx.save();
          ctx.translate(Math.cos(pa) * pr, py + Math.sin(pa) * pr);
          ctx.rotate(pa);
          ctx.beginPath(); ctx.ellipse(0, 0, R * 0.068, R * 0.036, 0, 0, TAU);
          ctx.fillStyle = CRIM(0.35); ctx.fill();
          ctx.strokeStyle = GOLD(0.72); ctx.lineWidth = R * 0.011; ctx.stroke();
          ctx.restore();
        }
        // pointed petal separator
        ctx.fillStyle = GOLD(0.3);
        ctx.beginPath(); ctx.moveTo(0, -R * 0.76); ctx.lineTo(R * 0.035, -R * 0.7); ctx.lineTo(0, -R * 0.64); ctx.lineTo(-R * 0.035, -R * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      // 8-point star lines
      ctx.strokeStyle = GOLD(0.5); ctx.lineWidth = R * 0.008;
      for (let k = 0; k < 2; k++) {
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = i / 4 * TAU + k * Math.PI / 4;
          const x = Math.cos(a) * R * 0.39, z = Math.sin(a) * R * 0.39;
          if (i === 0) ctx.moveTo(x, z); else ctx.lineTo(x, z);
        }
        ctx.closePath(); ctx.fillStyle = CRIM(0.12); ctx.fill(); ctx.stroke();
      }
      // center rosette
      kawung(0, 0, R * 0.24, R * 0.012, 0.85);
      ctx.strokeStyle = HILITE(0.65); ctx.lineWidth = R * 0.009; ctx.beginPath(); ctx.arc(0, 0, R * 0.16, 0, TAU); ctx.stroke();
      ctx.restore();
    };

    const parangBand = (x0, x1, z0, z1, angle, density) => {
      ctx.save();
      ctx.beginPath(); ctx.rect(x0, z0, x1 - x0, z1 - z0); ctx.clip();
      ctx.translate((x0 + x1) / 2, (z0 + z1) / 2);
      ctx.rotate(angle);
      const L = Math.hypot(x1 - x0, z1 - z0) + 220;
      const dy = density * 0.44;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 5.2;
      for (let row = -Math.ceil(L / dy); row <= Math.ceil(L / dy); row++) {
        const yy = row * dy;
        const off = (Math.abs(row) % 2) * density * 0.5;
        for (let xx = -L - density; xx <= L + density; xx += density) {
          const ox = xx + off;
          ctx.strokeStyle = (row % 3 === 0) ? GOLD(0.56) : (row % 3 === 1 ? GOLD(0.38) : HILITE(0.34));
          ctx.beginPath();
          ctx.moveTo(ox - density * 0.34, yy + 13);
          ctx.bezierCurveTo(ox - density * 0.12, yy - 22, ox + density * 0.16, yy - 22, ox + density * 0.05, yy + 2);
          ctx.bezierCurveTo(ox - density * 0.04, yy + 21, ox + density * 0.28, yy + 19, ox + density * 0.36, yy - 9);
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    // --- border inlays ---
    ctx.strokeStyle = GOLD(0.7); ctx.lineWidth = 6; ctx.strokeRect(62, 62, 2076, 1276);
    ctx.strokeStyle = GOLD(0.4); ctx.lineWidth = 2.5; ctx.strokeRect(82, 82, 2036, 1236);
    ctx.strokeStyle = GOLD(0.5); ctx.lineWidth = 4; ctx.strokeRect(48, 48, 2104, 1304);
    // corner kawung rosettes
    for (const [cx, cz] of [[126, 126], [2074, 126], [126, 1274], [2074, 1274]]) {
      ctx.save(); ctx.translate(cx, cz);
      ctx.strokeStyle = GOLD(0.65); ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 0, 46, 0, TAU); ctx.stroke();
      kawung(0, 0, 32, 4, 0.8);
      ctx.restore();
    }

    // --- parang bands left & right ---
    parangBand(110, 372, 190, 1240, -0.62, 82);
    parangBand(1828, 2090, 190, 1240, -0.62, 82);
    for (const x of [108, 374, 1826, 2092]) {
      ctx.strokeStyle = GOLD(0.6); ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, 170); ctx.lineTo(x, 1260); ctx.stroke();
      ctx.strokeStyle = GOLD(0.32); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + (x < 1100 ? 10 : -10), 180); ctx.lineTo(x + (x < 1100 ? 10 : -10), 1250); ctx.stroke();
    }

    // --- small scattered kawung grid ---
    for (const gx of [486, 646, 806, 1394, 1554, 1714]) {
      for (const gz of [430, 610, 960, 1140, 1280]) {
        const dSide = Math.hypot(gx - 560, gz - 760), dSide2 = Math.hypot(gx - 1640, gz - 760), dMain = Math.hypot(gx - 1100, gz - 760);
        if (gz < 350 || dMain < 430 || dSide < 235 || dSide2 < 235) continue;
        kawung(gx, gz, 36, 3.4, 0.42, false);
        ctx.strokeStyle = GOLD(0.26); ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(gx, gz, 47, 0, TAU); ctx.stroke();
      }
    }

    // --- central + side medallions ---
    medallion(1100, 760, 372);
    medallion(560, 760, 178);
    medallion(1640, 760, 178);

    // north approach inlay flanking carpet
    for (const sx of [-1, 1]) {
      const cx = 1100 + sx * 250;
      ctx.strokeStyle = GOLD(0.45); ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx, 410, 86, 0, TAU); ctx.stroke();
      kawung(cx, 410, 58, 4.5, 0.65);
    }
    // subtle runner lines beside carpet
    ctx.strokeStyle = GOLD(0.5); ctx.lineWidth = 4;
    for (const x of [986, 1214]) { ctx.beginPath(); ctx.moveTo(x, 366); ctx.lineTo(x, 1310); ctx.stroke(); }
    ctx.strokeStyle = GOLD(0.26); ctx.lineWidth = 2.5;
    for (const x of [962, 1238]) { ctx.beginPath(); ctx.moveTo(x, 380); ctx.lineTo(x, 1310); ctx.stroke(); }

    // dark cracks near edges (glowing overlay adds the heat)
    for (let i = 0; i < 26; i++) {
      const left = i % 2 === 0;
      let x = left ? -250 + rnd() * 520 : 1800 + rnd() * 520;
      let z = -280 + rnd() * 1940;
      ctx.beginPath(); ctx.moveTo(x, z);
      let a = (left ? 0 : Math.PI) + (rnd() - 0.5) * 1.8;
      for (let s = 0; s < 5; s++) { a += (rnd() - 0.5) * 0.8; x += Math.cos(a) * (18 + rnd() * 24); z += Math.sin(a) * (18 + rnd() * 24); ctx.lineTo(x, z); }
      ctx.strokeStyle = 'rgba(6,3,8,.75)'; ctx.lineWidth = 3 + rnd() * 3; ctx.stroke();
    }
    ctx.restore();
  }, { anisotropy: 8 });
}

function makeCarpetTexture() {
  return canvasTexture(512, 2048, (ctx, W, H) => {
    const rnd = mulberry32(0xca9e7);
    let g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, '#430910'); g.addColorStop(0.12, '#6a1119'); g.addColorStop(0.5, '#84181d'); g.addColorStop(0.88, '#6a1119'); g.addColorStop(1, '#430910');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // weave
    for (let y = 0; y < H; y += 4) {
      ctx.fillStyle = `rgba(0,0,0,${0.03 + rnd() * 0.05})`; ctx.fillRect(0, y, W, 1.5);
      ctx.fillStyle = `rgba(255,180,120,${0.015 + rnd() * 0.022})`; ctx.fillRect(0, y + 2, W, 1);
    }
    // side gold borders
    for (const side of [0, 1]) {
      const x0 = side ? W - 48 : 0;
      const bg = ctx.createLinearGradient(x0, 0, x0 + 48, 0);
      bg.addColorStop(0, side ? '#c58e2b' : '#7c4b12'); bg.addColorStop(0.5, '#f6c65b'); bg.addColorStop(1, side ? '#8a5714' : '#d9a43c');
      ctx.fillStyle = bg; ctx.fillRect(x0, 0, 48, H);
      // border batik diamonds
      for (let y = 20; y < H; y += 46) {
        ctx.save(); ctx.translate(x0 + 24, y); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#5c0f16'; ctx.fillRect(-10, -10, 20, 20);
        ctx.fillStyle = '#ffe29a'; ctx.fillRect(-4, -4, 8, 8);
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(46,7,10,.85)'; ctx.fillRect(side ? x0 - 6 : x0 + 46, 0, 6, H);
      ctx.fillStyle = '#f3bd52'; ctx.fillRect(side ? x0 - 12 : x0 + 54, 0, 6, H);
    }
    // inner crimson panel
    const panelX = 70, panelW = W - 140;
    let pg = ctx.createLinearGradient(panelX, 0, panelX + panelW, 0);
    pg.addColorStop(0, '#5c0c14'); pg.addColorStop(0.5, '#75141a'); pg.addColorStop(1, '#5c0c14');
    ctx.fillStyle = pg; ctx.fillRect(panelX, 0, panelW, H);
    ctx.strokeStyle = 'rgba(255,214,120,.55)'; ctx.lineWidth = 4; ctx.strokeRect(panelX + 10, 0, panelW - 20, H);
    ctx.strokeStyle = 'rgba(32,4,8,.7)'; ctx.lineWidth = 2.5; ctx.strokeRect(panelX + 18, 0, panelW - 36, H);
    // repeating kawung medallions & diamond chains
    for (let cy = 128; cy < H - 80; cy += 256) {
      ctx.save(); ctx.translate(W / 2, cy);
      ctx.strokeStyle = 'rgba(250,200,96,.85)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(0, 0, 108, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(50,7,10,.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 96, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(250,200,96,.55)'; ctx.lineWidth = 3;
      for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 112, Math.sin(a) * 112); ctx.lineTo(Math.cos(a) * 122, Math.sin(a) * 122); ctx.stroke(); }
      drawKawung2D(ctx, 0, 0, 92, 6, 'rgba(255,214,122,.9)', 'rgba(60,8,12,.5)');
      ctx.fillStyle = 'rgba(246,195,90,.88)';
      ctx.save(); ctx.rotate(Math.PI / 4); ctx.fillRect(-15, -15, 30, 30); ctx.restore();
      ctx.restore();
      // connecting diamonds between medallions
      for (const dy of [-128, 128]) {
        ctx.save(); ctx.translate(W / 2, cy + dy);
        ctx.rotate(Math.PI / 4); ctx.strokeStyle = 'rgba(250,200,96,.65)'; ctx.lineWidth = 4; ctx.strokeRect(-24, -24, 48, 48);
        ctx.fillStyle = 'rgba(146,28,28,.55)'; ctx.fillRect(-14, -14, 28, 28);
        ctx.restore();
      }
      // side kawung columns inside panel
      for (const sx of [panelX + 42, W - panelX - 42]) drawKawung2D(ctx, sx, cy, 27, 3.2, 'rgba(248,198,96,.62)', null);
    }
    // zigzag vine lines along inner guard
    for (const x of [panelX + 74, panelX + panelW - 74]) {
      ctx.strokeStyle = 'rgba(250,204,104,.42)'; ctx.lineWidth = 3.5; ctx.beginPath();
      for (let y = 0; y <= H; y += 32) { const xx = x + (Math.round(y / 32) % 2 ? 9 : -9); if (y === 0) ctx.moveTo(xx, y); else ctx.lineTo(xx, y); }
      ctx.stroke();
    }
    // fringe ends
    for (const y0 of [0, H - 26]) {
      ctx.fillStyle = '#e9b64e'; ctx.fillRect(0, y0, W, 26);
      ctx.fillStyle = 'rgba(60,10,12,.8)'; for (let x = 4; x < W; x += 10) ctx.fillRect(x, y0 + 4, 4, 18);
    }
    // top/bottom vignette
    let vg = ctx.createLinearGradient(0, 0, 0, H);
    vg.addColorStop(0, 'rgba(0,0,0,.35)'); vg.addColorStop(0.07, 'rgba(0,0,0,0)'); vg.addColorStop(0.93, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.35)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }, { anisotropy: 8 });
}

function makeCrackTexture() {
  return canvasTexture(512, 1024, (ctx, W, H) => {
    const rnd = mulberry32(0x9e3779);
    ctx.clearRect(0, 0, W, H);
    const jag = (x, y, ang, len, width, depth, alpha) => {
      const pts = [{ x, y }];
      let cx = x, cy = y, a = ang;
      const n = Math.max(3, Math.round(len / 16));
      for (let i = 0; i < n; i++) {
        a += (rnd() - 0.5) * 0.85;
        cx += Math.cos(a) * len / n; cy += Math.sin(a) * len / n;
        pts.push({ x: cx, y: cy });
      }
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(255,110,18,.95)'; ctx.shadowBlur = width * 4 + 9;
      ctx.strokeStyle = `rgba(255,128,22,${alpha})`; ctx.lineWidth = width;
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke();
      ctx.shadowBlur = 0; ctx.strokeStyle = `rgba(255,242,186,${Math.min(1, alpha + 0.1)})`; ctx.lineWidth = Math.max(1, width * 0.34);
      ctx.stroke();
      ctx.restore();
      if (depth > 0) {
        const k = 1 + ((rnd() * 2) | 0);
        for (let b = 0; b < k; b++) {
          const p = pts[1 + ((rnd() * (pts.length - 2)) | 0)];
          jag(p.x, p.y, ang + (rnd() < 0.5 ? -1 : 1) * (0.45 + rnd() * 0.65), len * (0.34 + rnd() * 0.3), width * 0.62, depth - 1, alpha * 0.82);
        }
      }
    };
    for (let i = 0; i < 11; i++) {
      const x = W * (0.1 + rnd() * 0.74), y = H * (0.03 + rnd() * 0.94);
      const ang = (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 1.7;
      jag(x, y, ang, 52 + rnd() * 105, 3.1 + rnd() * 2.3, 2, 0.88);
    }
    for (let i = 0; i < 26; i++) softPuff(ctx, rnd() * W, rnd() * H, 8 + rnd() * 18, 8 + rnd() * 18, 'rgba(255,170,60,.55)', 'rgba(255,110,30,.2)', 'rgba(0,0,0,0)');
  });
}

function makePoolTexture() {
  return canvasTexture(256, 256, (ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2);
    g.addColorStop(0, 'rgba(255,255,255,.85)');
    g.addColorStop(0.35, 'rgba(255,255,255,.38)');
    g.addColorStop(0.72, 'rgba(255,255,255,.1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  });
}

function makeSkyTexture() {
  return canvasTexture(2048, 1024, (ctx, W, H) => {
    const rnd = mulberry32(0x5c1e5);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#070410'); g.addColorStop(0.2, '#0f0926'); g.addColorStop(0.4, '#1c1042');
    g.addColorStop(0.52, '#30205f'); g.addColorStop(0.6, '#56236a'); g.addColorStop(0.665, '#932f51');
    g.addColorStop(0.715, '#e25a30'); g.addColorStop(0.752, '#9a2b3b'); g.addColorStop(0.84, '#3b163e'); g.addColorStop(1, '#120a1c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // horizon glows
    softPuff(ctx, W * 0.5, H * 0.715, W * 0.48, H * 0.24, 'rgba(255,132,50,.55)', 'rgba(235,70,55,.22)', 'rgba(0,0,0,0)');
    softPuff(ctx, W * 0.13, H * 0.715, W * 0.3, H * 0.2, 'rgba(255,45,120,.32)', 'rgba(160,30,112,.13)', 'rgba(0,0,0,0)');
    softPuff(ctx, W * 0.87, H * 0.69, W * 0.28, H * 0.22, 'rgba(255,150,70,.3)', 'rgba(220,80,40,.1)', 'rgba(0,0,0,0)');
    softPuff(ctx, W * 0.3, H * 0.4, W * 0.3, H * 0.25, 'rgba(96,68,190,.22)', 'rgba(60,40,132,.08)', 'rgba(0,0,0,0)');
    softPuff(ctx, W * 0.72, H * 0.34, W * 0.26, H * 0.2, 'rgba(136,62,196,.18)', 'rgba(70,36,140,.06)', 'rgba(0,0,0,0)');

    // star specks
    for (let i = 0; i < 260; i++) {
      const x = rnd() * W, y = rnd() * H * 0.55;
      ctx.fillStyle = `rgba(${210 + (rnd() * 45) | 0},${200 + (rnd() * 45) | 0},255,${0.12 + rnd() * 0.5})`;
      ctx.beginPath(); ctx.arc(x, y, 0.6 + rnd() * 1.5, 0, TAU); ctx.fill();
    }

    // vortex wisps around upper middle
    ctx.save();
    ctx.translate(W * 0.53, H * 0.37);
    for (let arm = 0; arm < 4; arm++) {
      for (let k = 0; k < 26; k++) {
        const t = k / 26;
        const ang = arm * Math.PI / 2 + t * 3.2;
        const r = 40 + t * (W * 0.23);
        const x = Math.cos(ang) * r * 1.45, y = Math.sin(ang) * r * 0.62;
        const rr = 46 + t * 120;
        if (k % 2 === 0) softPuff(ctx, x - 10, y - 12, rr, rr * 0.42, `rgba(128,92,210,${0.1 * (1 - t * 0.5)})`, 'rgba(80,52,160,.04)', 'rgba(0,0,0,0)');
        softPuff(ctx, x, y, rr * 0.86, rr * 0.36, `rgba(9,5,25,${0.4 * (1 - t * 0.55)})`, 'rgba(12,7,30,.22)', 'rgba(10,6,24,0)');
      }
    }
    ctx.restore();

    // cloud cluster helper: rim light puffs, then dark bodies
    const cloudCluster = (cx, cy, spanX, spanY, count, darkA, rimRgb, rimA) => {
      for (let i = 0; i < count; i++) {
        const x = cx + (rnd() - 0.5) * spanX * 2;
        const y = cy + (rnd() - 0.5) * spanY * 1.4 + spanY * 0.38;
        const rx = (0.14 + rnd() * 0.2) * spanX;
        const ry = rx * (0.26 + rnd() * 0.2);
        softPuff(ctx, x, y, rx * 1.05, ry, `rgba(${rimRgb[0]},${rimRgb[1]},${rimRgb[2]},${rimA})`, `rgba(${rimRgb[0]},${rimRgb[1]},${rimRgb[2]},${rimA * 0.35})`, 'rgba(0,0,0,0)');
      }
      for (let i = 0; i < count; i++) {
        const x = cx + (rnd() - 0.5) * spanX * 2;
        const y = cy + (rnd() - 0.5) * spanY * 1.5;
        const rx = (0.12 + rnd() * 0.2) * spanX;
        const ry = rx * (0.3 + rnd() * 0.24);
        softPuff(ctx, x, y, rx, ry, `rgba(9,5,24,${darkA})`, `rgba(12,7,31,${darkA * 0.62})`, 'rgba(10,6,24,0)');
      }
    };

    // high storm masses
    cloudCluster(W * 0.15, H * 0.47, W * 0.2, H * 0.085, 26, 0.52, [168, 100, 220], 0.22);
    cloudCluster(W * 0.84, H * 0.45, W * 0.22, H * 0.09, 28, 0.56, [180, 92, 200], 0.22);
    cloudCluster(W * 0.5, H * 0.27, W * 0.24, H * 0.07, 22, 0.46, [110, 100, 235], 0.16);
    cloudCluster(W * 0.25, H * 0.31, W * 0.15, H * 0.06, 16, 0.42, [96, 86, 215], 0.15);
    cloudCluster(W * 0.72, H * 0.56, W * 0.18, H * 0.07, 22, 0.5, [214, 96, 160], 0.24);

    // horizon cumulus wall (burning rim)
    const hz = H * 0.715;
    cloudCluster(W * 0.1, H * 0.655, W * 0.115, H * 0.05, 20, 0.5, [255, 96, 120], 0.3);
    cloudCluster(W * 0.28, H * 0.66, W * 0.12, H * 0.05, 20, 0.52, [255, 120, 100], 0.3);
    cloudCluster(W * 0.46, H * 0.65, W * 0.13, H * 0.052, 22, 0.55, [255, 146, 84], 0.32);
    cloudCluster(W * 0.68, H * 0.655, W * 0.13, H * 0.05, 22, 0.52, [255, 126, 86], 0.3);
    cloudCluster(W * 0.9, H * 0.66, W * 0.12, H * 0.05, 20, 0.5, [255, 110, 110], 0.28);

    // heavy dark base clouds below horizon
    cloudCluster(W * 0.2, H * 0.83, W * 0.24, H * 0.07, 22, 0.6, [120, 60, 160], 0.14);
    cloudCluster(W * 0.78, H * 0.84, W * 0.25, H * 0.07, 24, 0.6, [130, 56, 150], 0.14);
    cloudCluster(W * 0.5, H * 0.88, W * 0.3, H * 0.08, 24, 0.62, [150, 64, 100], 0.12);

    // glowing ember slit along horizon
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    softPuff(ctx, W * 0.5, hz + 6, W * 0.44, H * 0.05, 'rgba(255,150,62,.36)', 'rgba(255,80,40,.12)', 'rgba(0,0,0,0)');
    softPuff(ctx, W * 0.14, hz, W * 0.2, H * 0.04, 'rgba(255,50,120,.22)', 'rgba(255,60,80,.06)', 'rgba(0,0,0,0)');
    softPuff(ctx, W * 0.86, hz - 4, W * 0.2, H * 0.045, 'rgba(255,150,60,.26)', 'rgba(255,90,50,.07)', 'rgba(0,0,0,0)');
    ctx.restore();

    // top vignette
    let vg = ctx.createLinearGradient(0, 0, 0, H * 0.3);
    vg.addColorStop(0, 'rgba(3,2,10,.65)'); vg.addColorStop(1, 'rgba(3,2,10,0)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H * 0.3);
  });
}

function makeSkylineTexture() {
  return canvasTexture(2048, 512, (ctx, W, H) => {
    const rnd = mulberry32(0x51c17e);
    ctx.clearRect(0, 0, W, H);
    const baseY = 440;
    // fire glow haze behind the city
    let hg = ctx.createLinearGradient(0, 190, 0, H);
    hg.addColorStop(0, 'rgba(255,120,50,0)'); hg.addColorStop(0.42, 'rgba(255,92,45,.32)'); hg.addColorStop(1, 'rgba(110,22,40,.12)');
    ctx.fillStyle = hg; ctx.fillRect(0, 190, W, H - 190);
    for (let i = 0; i < 14; i++) softPuff(ctx, rnd() * W, 350 + rnd() * 70, 150 + rnd() * 220, 46 + rnd() * 52, 'rgba(255,118,46,.4)', 'rgba(255,66,44,.14)', 'rgba(0,0,0,0)');

    const layer = (color, opt) => {
      let x = -30;
      while (x < W + 30) {
        const w = opt.minW + rnd() * (opt.maxW - opt.minW);
        const h = opt.minH + rnd() * (opt.maxH - opt.minH);
        const top = baseY - h;
        ctx.fillStyle = color;
        ctx.fillRect(x, top, w, H - top);
        const r = rnd();
        if (r < 0.22) {
          ctx.beginPath(); ctx.moveTo(x + w * 0.26, top); ctx.lineTo(x + w * 0.5, top - 26 - rnd() * 32); ctx.lineTo(x + w * 0.74, top); ctx.closePath(); ctx.fill();
          ctx.fillRect(x + w * 0.5 - 2, top - 54, 4, 34);
        } else if (r < 0.4) {
          ctx.beginPath(); ctx.ellipse(x + w * 0.5, top, w * 0.33, 19 + rnd() * 14, 0, Math.PI, 0); ctx.fill();
          ctx.fillRect(x + w * 0.5 - 2, top - 36, 4, 20);
        } else if (r < 0.56) {
          ctx.fillRect(x + w * 0.16, top - 22, w * 0.68, 24);
          ctx.fillRect(x + w * 0.34, top - 42, w * 0.32, 22);
        } else if (r < 0.68) {
          ctx.fillRect(x + w * 0.14, top - 14, w * 0.72, 6);
          ctx.fillRect(x + w * 0.72, top - 54, 4, 44);
          ctx.fillRect(x + w * 0.72 - 34, top - 48, 38, 4);
        }
        // windows
        if (opt.windows) {
          const cols = Math.max(2, Math.floor(w / 12));
          const rows = Math.max(3, Math.floor(h / 17));
          for (let cy = 0; cy < rows; cy++) {
            for (let cx = 0; cx < cols; cx++) {
              if (rnd() < opt.winP) {
                const wx = x + 5 + cx * (w - 10) / cols + rnd() * 1.5;
                const wy = top + 10 + cy * (h - 18) / rows + rnd() * 2;
                ctx.fillStyle = rnd() < 0.76 ? `rgba(255,172,82,${0.35 + rnd() * 0.55})` : `rgba(255,88,60,${0.4 + rnd() * 0.45})`;
                ctx.fillRect(wx, wy, 3.2, 4.6);
              }
            }
          }
        }
        x += w + opt.gap + rnd() * opt.gap * 1.6;
      }
    };
    layer('rgba(52,27,84,0.9)', { minW: 22, maxW: 58, minH: 52, maxH: 170, gap: 5, windows: true, winP: 0.2 });
    // mid glow band (hidden fire behind near layer)
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 12; i++) softPuff(ctx, rnd() * W, 400 + rnd() * 34, 90 + rnd() * 130, 28 + rnd() * 26, 'rgba(255,130,50,.38)', 'rgba(255,70,40,.12)', 'rgba(0,0,0,0)');
    ctx.restore();
    layer('rgba(15,8,27,0.98)', { minW: 28, maxW: 78, minH: 72, maxH: 250, gap: 8, windows: true, winP: 0.26 });

    // a few landmark towers
    const spire = (x, w, h) => {
      ctx.fillStyle = 'rgba(12,6,22,0.99)';
      ctx.fillRect(x - w / 2, baseY - h, w, h + 80);
      ctx.beginPath(); ctx.moveTo(x - w * 0.34, baseY - h); ctx.lineTo(x, baseY - h - w * 1.1); ctx.lineTo(x + w * 0.34, baseY - h); ctx.closePath(); ctx.fill();
      ctx.fillRect(x - 2, baseY - h - w * 1.1 - 38, 4, 42);
      ctx.fillStyle = 'rgba(255,180,90,.75)'; ctx.fillRect(x - 4, baseY - h - w * 1.1 - 44, 8, 8);
    };
    spire(280, 62, 300); spire(1650, 54, 322); spire(1020, 46, 270);
    // leaning broken megatower
    ctx.save(); ctx.translate(1320, baseY); ctx.rotate(-0.06); ctx.fillStyle = 'rgba(10,5,20,0.99)';
    ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(-34, -288); ctx.lineTo(-6, -300); ctx.lineTo(-10, -282); ctx.lineTo(14, -288); ctx.lineTo(18, -272); ctx.lineTo(34, -278); ctx.lineTo(34, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,170,80,.6)'; for (let yy = -270; yy < -14; yy += 20) for (let xx = -24; xx < 24; xx += 13) if (rnd() < 0.5) ctx.fillRect(xx, yy, 4, 6);
    ctx.restore();

    // fires + rim light + smoke
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const [fx, fy, fr] of [[280, 134, 64], [1650, 114, 54], [760, 250, 44], [1360, 220, 48], [1020, 196, 40], [1880, 248, 36], [142, 264, 34], [520, 272, 30]]) {
      softPuff(ctx, fx, fy, fr, fr * 0.8, 'rgba(255,190,96,.85)', 'rgba(255,96,40,.35)', 'rgba(0,0,0,0)');
      softPuff(ctx, fx, fy - 8, fr * 0.34, fr * 0.56, 'rgba(255,244,196,.95)', 'rgba(255,150,50,.45)', 'rgba(0,0,0,0)');
    }
    ctx.restore();
    // smoke plumes
    const smk = mulberry32(0x5a0c);
    for (const [sx, sy] of [[280, 110], [1650, 96], [760, 230], [1360, 200]]) {
      for (let k = 0; k < 8; k++) softPuff(ctx, sx + (smk() - 0.5) * 110 + k * 8, sy - k * 22, 44 + k * 9, 30 + k * 6, 'rgba(14,8,26,.46)', 'rgba(18,10,32,.2)', 'rgba(0,0,0,0)');
    }
    // bottom fade into cloud bank
    let fg = ctx.createLinearGradient(0, H - 120, 0, H);
    fg.addColorStop(0, 'rgba(18,10,34,0)'); fg.addColorStop(1, 'rgba(18,10,34,.9)');
    ctx.fillStyle = fg; ctx.fillRect(0, H - 120, W, 120);
  });
}

function makeCloudBankTexture() {
  return canvasTexture(2048, 256, (ctx, W, H) => {
    const rnd = mulberry32(0xc10d5);
    ctx.clearRect(0, 0, W, H);
    // lit upper rims first
    for (let i = 0; i < 70; i++) {
      const x = rnd() * W, y = 96 + rnd() * 86;
      const rx = 90 + rnd() * 140, ry = 28 + rnd() * 36;
      softPuff(ctx, x, y - 12, rx, ry, 'rgba(146,92,206,.26)', 'rgba(96,58,160,.12)', 'rgba(0,0,0,0)');
    }
    // dark violet bodies
    for (let i = 0; i < 90; i++) {
      const x = rnd() * W, y = 120 + rnd() * 96;
      const rx = 80 + rnd() * 150, ry = 30 + rnd() * 42;
      softPuff(ctx, x, y, rx, ry, 'rgba(22,13,50,.74)', 'rgba(20,12,46,.42)', 'rgba(18,10,44,0)');
    }
    // crimson underglow highlights
    for (let i = 0; i < 26; i++) {
      const x = rnd() * W, y = 178 + rnd() * 34;
      softPuff(ctx, x, y, 70 + rnd() * 120, 18 + rnd() * 22, 'rgba(238,82,86,.22)', 'rgba(200,60,90,.08)', 'rgba(0,0,0,0)');
    }
    // fade top & bottom
    const fg = ctx.createLinearGradient(0, 0, 0, H);
    fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(0.84, 'rgba(0,0,0,0)'); fg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fg; ctx.fillRect(0, 0, W, H);
  });
}

function makeCloudSeaTexture() {
  return canvasTexture(512, 512, (ctx, W, H) => {
    const rnd = mulberry32(0xc10d5ea);
    ctx.fillStyle = '#19102f'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 55; i++) {
      softPuff(ctx, rnd() * W, rnd() * H, 45 + rnd() * 95, 28 + rnd() * 58, `rgba(${70 + (rnd() * 40) | 0},${48 + (rnd() * 30) | 0},${130 + (rnd() * 50) | 0},.36)`, 'rgba(56,38,110,.18)', 'rgba(0,0,0,0)');
    }
    for (let i = 0; i < 40; i++) {
      softPuff(ctx, rnd() * W, rnd() * H, 55 + rnd() * 90, 30 + rnd() * 55, 'rgba(12,7,26,.55)', 'rgba(14,8,30,.28)', 'rgba(0,0,0,0)');
    }
    for (let i = 0; i < 12; i++) softPuff(ctx, rnd() * W, rnd() * H, 60 + rnd() * 80, 30 + rnd() * 50, 'rgba(220,90,96,.12)', 'rgba(180,60,100,.05)', 'rgba(0,0,0,0)');
  }, { repeat: [2, 2] });
}

function makeBoltTexture(seed) {
  return canvasTexture(256, 512, (ctx, W, H) => {
    const rnd = mulberry32(seed);
    ctx.clearRect(0, 0, W, H);
    const makePath = (x0) => {
      const pts = [{ x: x0, y: 0 }];
      let x = x0;
      const segs = 12;
      for (let i = 1; i <= segs; i++) {
        const y = H * i / segs;
        x += (rnd() - 0.48) * 74;
        x = clamp(x, 28, W - 28);
        pts.push({ x, y });
      }
      return pts;
    };
    const drawPath = (pts, w, col, blur) => {
      ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.shadowColor = 'rgba(170,136,255,.95)'; ctx.shadowBlur = blur;
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke();
      ctx.restore();
    };
    const main = makePath(W * (0.34 + rnd() * 0.32));
    for (let b = 0; b < 4; b++) {
      const s = main[2 + ((rnd() * 6) | 0)];
      let bx = s.x, by = s.y; const dir = rnd() < 0.5 ? -1 : 1;
      const bp = [{ x: bx, y: by }];
      const n = 3 + ((rnd() * 3) | 0);
      for (let k = 0; k < n; k++) { bx += dir * (16 + rnd() * 30); by += 26 + rnd() * 34; bp.push({ x: bx, y: by }); }
      drawPath(bp, 8, 'rgba(160,126,255,.45)', 18);
      drawPath(bp, 2.4, 'rgba(245,238,255,.92)', 6);
    }
    // thinner companion bolt
    const sub = makePath(W * (0.18 + rnd() * 0.12));
    for (const p of sub) p.x += 10 + (rnd() - 0.5) * 24;
    drawPath(sub, 6, 'rgba(150,118,250,.42)', 18);
    drawPath(sub, 2, 'rgba(232,222,255,.9)', 6);
    drawPath(main, 13, 'rgba(150,118,255,.55)', 28);
    drawPath(main, 7, 'rgba(228,214,255,.96)', 11);
    drawPath(main, 3, '#ffffff', 4);
  });
}

function makeFlameTexture() {
  return canvasTexture(128, 160, (ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    const g = ctx.createRadialGradient(64, 108, 4, 64, 96, 78);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.22, 'rgba(255,252,226,1)');
    g.addColorStop(0.48, 'rgba(255,222,140,.9)'); g.addColorStop(0.74, 'rgba(255,150,58,.42)'); g.addColorStop(1, 'rgba(255,88,22,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(64, 4);
    ctx.bezierCurveTo(78, 34, 112, 68, 102, 110);
    ctx.bezierCurveTo(95, 146, 33, 146, 26, 110);
    ctx.bezierCurveTo(16, 70, 50, 42, 64, 4);
    ctx.closePath(); ctx.fill();
    // inner hot tongue
    const g2 = ctx.createRadialGradient(64, 116, 2, 64, 112, 44);
    g2.addColorStop(0, 'rgba(255,255,255,1)'); g2.addColorStop(0.55, 'rgba(255,250,214,.92)'); g2.addColorStop(1, 'rgba(255,210,120,0)');
    ctx.fillStyle = g2;
    ctx.beginPath(); ctx.moveTo(64, 54); ctx.bezierCurveTo(82, 82, 94, 104, 86, 124); ctx.bezierCurveTo(78, 144, 48, 144, 42, 124); ctx.bezierCurveTo(34, 102, 52, 78, 64, 54); ctx.closePath(); ctx.fill();
  });
}

function makeMainBannerTexture() {
  return canvasTexture(1024, 460, (ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    // cloth silhouette with tattered bottom
    const tat = [[1024, 402], [994, 432], [964, 416], [932, 444], [898, 422], [862, 452], [826, 426], [788, 450], [750, 422], [714, 454], [676, 428], [640, 452], [602, 424], [566, 450], [530, 422], [492, 456], [456, 428], [420, 450], [386, 420], [350, 452], [314, 426], [280, 446], [248, 420], [216, 444], [184, 420], [150, 448], [118, 424], [88, 442], [56, 420], [28, 438], [0, 412]];
    ctx.save();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 402);
    for (let i = 0; i < tat.length; i++) ctx.lineTo(tat[i][0], tat[i][1]);
    ctx.closePath(); ctx.clip();

    let g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#43090f'); g.addColorStop(0.22, '#78131a'); g.addColorStop(0.58, '#641017'); g.addColorStop(1, '#32070d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    let dg = ctx.createRadialGradient(512, 318, 20, 512, 318, 380);
    dg.addColorStop(0, 'rgba(220,66,32,.5)'); dg.addColorStop(0.5, 'rgba(120,20,30,.22)'); dg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = dg; ctx.fillRect(0, 0, W, H);

    // batik parang ground
    ctx.save(); ctx.globalAlpha = 0.3;
    for (let row = -2; row < 18; row++) {
      const yy = row * 30;
      const off = (row % 2) * 40;
      for (let x = -80; x < W + 80; x += 82) {
        const ox = x + off;
        ctx.strokeStyle = (row % 3 === 0) ? 'rgba(255,208,110,.4)' : 'rgba(26,4,8,.62)';
        ctx.lineWidth = 2.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(ox, yy + 14); ctx.bezierCurveTo(ox + 22, yy - 12, ox + 54, yy + 6, ox + 40, yy + 26); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(ox + 62, yy + 4, 15, 5, -0.5, 0, TAU); ctx.stroke();
      }
    }
    ctx.restore();

    // fabric folds
    for (const fx of [130, 300, 470, 640, 810, 940]) {
      const fg = ctx.createLinearGradient(fx - 55, 0, fx + 55, 0);
      fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(0.5, 'rgba(0,0,0,.24)'); fg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fg; ctx.fillRect(fx - 55, 0, 110, H);
    }

    // side gold columns
    for (const bx of [0, W - 76]) {
      const bg = ctx.createLinearGradient(bx, 0, bx + 76, 0);
      bg.addColorStop(0, '#8a5612'); bg.addColorStop(0.45, '#f8c65b'); bg.addColorStop(0.7, '#d4952e'); bg.addColorStop(1, '#8e5a14');
      ctx.fillStyle = bg; ctx.fillRect(bx, 0, 76, H);
      ctx.fillStyle = 'rgba(50,8,10,.58)';
      for (let y = 24; y < H; y += 46) { ctx.save(); ctx.translate(bx + 38, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-11, -11, 22, 22); ctx.restore(); }
      ctx.fillStyle = 'rgba(255,236,170,.82)';
      for (let y = 47; y < H; y += 46) { ctx.beginPath(); ctx.arc(bx + 38, y, 4.6, 0, TAU); ctx.fill(); }
      ctx.fillStyle = 'rgba(38,6,8,.85)'; ctx.fillRect(bx === 0 ? 76 : W - 84, 0, 8, H);
    }

    // top title band
    const tb = ctx.createLinearGradient(0, 0, 0, 130);
    tb.addColorStop(0, '#22050a'); tb.addColorStop(0.55, '#3e0910'); tb.addColorStop(1, '#1b0307');
    ctx.fillStyle = tb; ctx.fillRect(84, 0, W - 168, 124);
    ctx.strokeStyle = '#f2bd52'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(84, 123); ctx.lineTo(W - 84, 123); ctx.moveTo(84, 12); ctx.lineTo(W - 84, 12); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,228,154,.6)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(84, 133); ctx.lineTo(W - 84, 133); ctx.stroke();
    for (const dx of [122, W - 122]) {
      ctx.save(); ctx.translate(dx, 68); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#f6c256'; ctx.fillRect(-21, -21, 42, 42);
      ctx.fillStyle = '#8e1b1b'; ctx.fillRect(-10, -10, 20, 20);
      ctx.restore();
    }
    drawFittedText(ctx, 'KORUPSI ABADI', 512, 67, 730, 76, 44, {
      font: 'Impact, "Arial Black", "Helvetica Neue", sans-serif', weight: 900,
      fillStops: [[0, '#fff7d8'], [0.28, '#ffd45e'], [0.52, '#e8991f'], [0.76, '#ffe08a'], [1, '#b46c12']],
      stroke: '#170306', strokeW: 7, shadow: 'rgba(255,120,24,.85)', shadowBlur: 16, spacing: 3,
    });

    // crown medallion
    drawBannerCrown(ctx, 512, 324, 162);
    // side kawung stacks
    for (const sx of [168, 856]) {
      for (let k = 0; k < 5; k++) drawKawung2D(ctx, sx, 190 + k * 54, 25, 3.2, 'rgba(250,202,98,.8)', 'rgba(146,28,28,.34)');
      ctx.strokeStyle = 'rgba(250,202,98,.6)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(sx, 152); ctx.lineTo(sx, 446); ctx.stroke();
    }
    // vertical side lines
    ctx.strokeStyle = 'rgba(242,189,82,.75)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(90, 136); ctx.lineTo(90, 412); ctx.moveTo(W - 90, 136); ctx.lineTo(W - 90, 412); ctx.stroke();

    // bottom shading + holes
    const bg2 = ctx.createLinearGradient(0, H - 120, 0, H);
    bg2.addColorStop(0, 'rgba(0,0,0,0)'); bg2.addColorStop(1, 'rgba(8,2,4,.68)');
    ctx.fillStyle = bg2; ctx.fillRect(0, H - 120, W, 120);
    ctx.globalCompositeOperation = 'destination-out';
    for (const [hx, hy, hr] of [[336, 430, 11], [706, 420, 9], [846, 436, 12], [200, 414, 7], [566, 444, 8], [462, 438, 6]]) {
      ctx.beginPath(); ctx.ellipse(hx, hy, hr * 1.6, hr * 0.62, 0.25, 0, TAU); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  });
}

function makeClothBannerTexture() {
  return canvasTexture(256, 640, (ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(8, 0); ctx.lineTo(W - 8, 0); ctx.lineTo(W - 4, 520);
    ctx.lineTo(W - 18, 566); ctx.lineTo(W - 34, 608); ctx.lineTo(W - 56, 574); ctx.lineTo(W - 80, 626);
    ctx.lineTo(W - 106, 578); ctx.lineTo(W - 128, 612); ctx.lineTo(W - 152, 576); ctx.lineTo(W - 178, 628);
    ctx.lineTo(W - 204, 578); ctx.lineTo(W - 224, 604); ctx.lineTo(W - 240, 560); ctx.lineTo(W - 252, 520);
    ctx.lineTo(W - 252, 0); ctx.closePath(); ctx.clip();
    let g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#3d0810'); g.addColorStop(0.3, '#7c141a'); g.addColorStop(0.7, '#86171a'); g.addColorStop(1, '#3f0810');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // parang texture
    ctx.save(); ctx.globalAlpha = 0.3;
    for (let row = 0; row < 32; row++) {
      for (let x = -20; x < W + 30; x += 58) {
        const ox = x + (row % 2) * 29, yy = row * 24;
        ctx.strokeStyle = (row % 3 === 0) ? 'rgba(255,210,112,.5)' : 'rgba(24,4,8,.65)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(ox, yy + 12); ctx.bezierCurveTo(ox + 16, yy - 8, ox + 38, yy + 6, ox + 28, yy + 20); ctx.stroke();
      }
    }
    ctx.restore();
    // folds
    for (const fx of [42, 128, 214]) {
      const fg = ctx.createLinearGradient(fx - 30, 0, fx + 30, 0);
      fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(0.5, 'rgba(0,0,0,.26)'); fg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fg; ctx.fillRect(fx - 30, 0, 60, H);
    }
    // gold side borders
    for (const bx of [0, W - 30]) {
      const bg = ctx.createLinearGradient(bx, 0, bx + 30, 0);
      bg.addColorStop(0, '#a06a1a'); bg.addColorStop(0.5, '#ffd46b'); bg.addColorStop(1, '#9a6418');
      ctx.fillStyle = bg; ctx.fillRect(bx, 0, 30, H);
      ctx.fillStyle = 'rgba(54,9,11,.6)';
      for (let y = 16; y < H; y += 36) { ctx.save(); ctx.translate(bx + 15, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-6, -6, 12, 12); ctx.restore(); }
    }
    // top hanging sleeve
    ctx.fillStyle = '#5a0e14'; ctx.fillRect(0, 0, W, 34);
    ctx.fillStyle = '#f4c259'; ctx.fillRect(0, 30, W, 6); ctx.fillRect(0, 0, W, 5);
    // emblem medallion
    drawBannerCrown(ctx, 128, 150, 58);
    // stacked letters
    const word = 'KORUPSI';
    for (let i = 0; i < word.length; i++) {
      drawFittedText(ctx, word[i], 128, 270 + i * 43, 80, 46, 26, {
        fillStops: [[0, '#fff2c2'], [0.45, '#ffd266'], [0.75, '#e99a24'], [1, '#ffe49a']],
        stroke: '#260608', strokeW: 5, shadow: 'rgba(255,130,30,.6)', shadowBlur: 8, spacing: 0,
      });
    }
    // bottom fringes shading
    const vg = ctx.createLinearGradient(0, H - 130, 0, H);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(8,2,4,.7)');
    ctx.fillStyle = vg; ctx.fillRect(0, H - 130, W, 130);
    // tears
    ctx.globalCompositeOperation = 'destination-out';
    for (const [hx, hy, hr] of [[42, 500, 10], [206, 470, 8], [118, 590, 9], [174, 548, 6]]) { ctx.beginPath(); ctx.ellipse(hx, hy, hr * 1.4, hr * 0.6, 0.3, 0, TAU); ctx.fill(); }
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  });
}

function makeVaultGlowTexture() {
  return canvasTexture(256, 256, (ctx, W, H) => {
    const g = ctx.createRadialGradient(128, 122, 4, 128, 128, 130);
    g.addColorStop(0, '#fff6c8'); g.addColorStop(0.24, '#ffd660'); g.addColorStop(0.52, '#f08a1c');
    g.addColorStop(0.8, '#7a2c08'); g.addColorStop(1, '#230a05');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(128, 128, 130, 0, TAU); ctx.fill();
    // light rays
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * TAU;
      ctx.strokeStyle = `rgba(255,238,170,${i % 2 ? 0.2 : 0.1})`; ctx.lineWidth = i % 2 ? 7 : 12;
      ctx.beginPath(); ctx.moveTo(128 + Math.cos(a) * 18, 128 + Math.sin(a) * 18); ctx.lineTo(128 + Math.cos(a) * 120, 128 + Math.sin(a) * 120); ctx.stroke();
    }
    ctx.restore();
    // coin silhouettes and bars heaped at the bottom
    const rnd = mulberry32(0xba95);
    ctx.fillStyle = 'rgba(84,32,6,.62)';
    for (let i = 0; i < 46; i++) {
      const x = 32 + rnd() * 192, y = 152 + rnd() * 62 + Math.sin(x / 30) * 6;
      ctx.beginPath(); ctx.ellipse(x, y, 12 + rnd() * 5, 5 + rnd() * 2, rnd() * 0.6 - 0.3, 0, TAU); ctx.fill();
       ctx.strokeStyle = 'rgba(255,224,140,.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y - 1.5, 11 + rnd() * 4, 4 + rnd() * 2, 0, 0, TAU); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(72,26,5,.72)';
    for (const [x, y, rot] of [[62, 168, 0.3], [98, 158, -0.2], [150, 164, 0.4], [186, 172, -0.3]]) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillRect(-20, -8, 40, 16); ctx.restore();
    }
    // vignette rim
    const eg = ctx.createRadialGradient(128, 128, 70, 128, 128, 128);
    eg.addColorStop(0, 'rgba(0,0,0,0)'); eg.addColorStop(1, 'rgba(12,4,6,.72)');
    ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(128, 128, 130, 0, TAU); ctx.fill();
  });
}

function makeLabelTexture(text) {
  return canvasTexture(256, 128, (ctx, W, H) => {
    ctx.fillStyle = '#e6cc98'; ctx.fillRect(0, 0, W, H);
    const rnd = mulberry32(text.length * 97 + 5);
    for (let y = 0; y < H; y += 3) { ctx.fillStyle = `rgba(80,46,16,${0.04 + rnd() * 0.06})`; ctx.fillRect(0, y, W, 1); }
    ctx.strokeStyle = '#3a1608'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, W - 10, H - 10);
    ctx.strokeStyle = '#8e1b1b'; ctx.lineWidth = 4; ctx.strokeRect(20, 20, W - 40, H - 40);
    drawFittedText(ctx, text, W / 2, H / 2 + 4, 196, 84, 34, {
      fillStops: [[0, '#4a1c0c'], [0.5, '#2c0f06'], [1, '#5a2410']],
      stroke: null, spacing: 2,
    });
  });
}

// ---------------------------------------------------------------------------
// STAGE BUILDER
// ---------------------------------------------------------------------------
export function buildStage3(scene) {
  const group = new THREE.Group();
  group.name = 'stage3_menara_anggaran';

  // --- textures (all owned -> disposed) ---
  const texs = {
    floor: makeFloorTexture(),
    carpet: makeCarpetTexture(),
    crack: makeCrackTexture(),
    pool: makePoolTexture(),
    sky: makeSkyTexture(),
    skyline: makeSkylineTexture(),
    cloudBank: makeCloudBankTexture(),
    cloudSea: makeCloudSeaTexture(),
    bolts: [makeBoltTexture(0xb0171), makeBoltTexture(0xb0172), makeBoltTexture(0xb0173)],
    flame: makeFlameTexture(),
    mainBanner: makeMainBannerTexture(),
    clothBanner: makeClothBannerTexture(),
    vaultGlow: makeVaultGlowTexture(),
    labelAPBN: makeLabelTexture('APBN'),
    labelProyek: makeLabelTexture('PROYEK'),
  };
  const ownTextures = [
    texs.floor, texs.carpet, texs.crack, texs.pool, texs.sky, texs.skyline, texs.cloudBank, texs.cloudSea,
    texs.flame, texs.mainBanner, texs.clothBanner, texs.vaultGlow, texs.labelAPBN, texs.labelProyek,
    ...texs.bolts,
  ];

  // --- palette materials ---
  const M = {
    gold: toonMat(0xefb12c, { emissive: 0x3a1c00, emissiveIntensity: 0.24 }),
    goldLight: toonMat(0xffd666, { emissive: 0x4c2800, emissiveIntensity: 0.28 }),
    goldDark: toonMat(0x8f5714, { emissive: 0x1a0b00, emissiveIntensity: 0.24 }),
    obsidian: toonMat(0x0c0914, { emissive: 0x030208, emissiveIntensity: 0.45 }),
    obsidianLight: toonMat(0x261c3c, { emissive: 0x0a0716, emissiveIntensity: 0.5 }),
    iron: toonMat(0x372f49, { emissive: 0x080612, emissiveIntensity: 0.36 }),
    crimson: toonMat(0x7c1418, { emissive: 0x1a0305, emissiveIntensity: 0.36 }),
    crimsonDark: toonMat(0x420912, { emissive: 0x120204, emissiveIntensity: 0.4 }),
    crimsonBright: toonMat(0xb32422, { emissive: 0x3e0806, emissiveIntensity: 0.36 }),
    bone: toonMat(0xdccba6, { emissive: 0x20180c, emissiveIntensity: 0.2 }),
    sack: toonMat(0xc49a56, { emissive: 0x201305, emissiveIntensity: 0.25 }),
    page: toonMat(0xe2d6ba, { emissive: 0x201c12, emissiveIntensity: 0.2 }),
    coverBlue: toonMat(0x212a55, { emissive: 0x050714, emissiveIntensity: 0.3 }),
    gem: toonMat(0xff3222, { emissive: 0xff2208, emissiveIntensity: 1.15 }),
    gemGold: toonMat(0xffd25a, { emissive: 0xff9a1e, emissiveIntensity: 1.05 }),
    ember: toonMat(0xff7620, { emissive: 0xff6e1c, emissiveIntensity: 1.25 }),
  };

  const batch = new Batch();
  const cloths = [];
  const flames = [];
  const glowSprites = [];
  const brazierLights = [];
  const BRAZIERS = [[790, 386], [1410, 386], [215, 680], [1985, 680]];

  // -------------------------------------------------------------------------
  // small builders
  // -------------------------------------------------------------------------
  function makeSprite(map, color, w, h, opacity, depthTest = true, order = 4) {
    const mat = new THREE.SpriteMaterial({
      map, color: new THREE.Color(color), transparent: true, opacity,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest,
      toneMapped: false, fog: false,
    });
    const s = new THREE.Sprite(mat);
    s.scale.set(w, h, 1);
    s.renderOrder = order;
    group.add(s);
    glowSprites.push(s);
    return s;
  }

  const clothMat = basicMat(0xffffff, { map: texs.clothBanner, side: THREE.DoubleSide, alphaTest: 0.35 });
  function makeCloth(x, topY, z, w, h, phase, amp = 15) {
    const geo = new THREE.PlaneGeometry(w, h, 6, 12);
    geo.translate(0, -h / 2, 0);
    const mesh = new THREE.Mesh(geo, clothMat);
    mesh.position.set(x, topY, z);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    group.add(mesh);
    cloths.push({ mesh, base: Float32Array.from(geo.attributes.position.array), h, phase, amp });
    return mesh;
  }

  // -------------------------------------------------------------------------
  // Pillars & hanging banners
  // -------------------------------------------------------------------------
  function addPillar(x, z, withBanner) {
    const P = makeCtx(batch, new THREE.Matrix4().makeTranslation(x, 0, z));
    // plinth
    P.box(M.obsidianLight, 156, 24, 156, 0, 12, 0);
    P.box(M.obsidian, 138, 8, 138, 0, 28, 0);
    P.box(M.goldDark, 128, 18, 128, 0, 39, 0);
    P.box(M.gold, 136, 8, 136, 0, 51, 0);
    P.tor(M.goldLight, 60, 9, 0, 60, 0, Math.PI / 2, 0, 0, TAU, 8, 24);
    P.tor(M.gold, 51, 6, 0, 74, 0, Math.PI / 2, 0, 0, TAU, 7, 22);
    // shaft
    P.cyl(M.gold, 37, 47, 410, 0, 280, 0, 0, 0, 0, 18);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU + 0.13;
      P.cyl(M.goldDark, 5.2, 7, 392, Math.cos(a) * 45.5, 280, Math.sin(a) * 45.5, 0, 0, 0, 7);
    }
    for (const y of [146, 300, 452]) P.tor(M.goldLight, 48, 6.5, 0, y, 0, Math.PI / 2, 0, 0, TAU, 7, 24);
    // batik medallions on four faces
    const faces = [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]];
    for (const [dx, dz, ry] of faces) {
      P.add(G.torus(15, 4.5, 6, 16), M.goldLight, [dx * 48, 224, dz * 48], [0, ry, 0]);
      P.add(G.octa(9), M.crimsonBright, [dx * 53, 224, dz * 53], [0, ry, 0], [1, 1, 0.55]);
      P.add(G.octa(5), M.gemGold, [dx * 56, 224, dz * 56], [0, ry, 0], [1, 1, 0.5]);
    }
    // capital
    P.cyl(M.goldLight, 78, 40, 40, 0, 506, 0, 0, 0, 0, 18);
    P.tor(M.gold, 66, 9, 0, 528, 0, Math.PI / 2, 0, 0, TAU, 8, 24);
    P.box(M.goldDark, 168, 18, 168, 0, 548, 0);
    P.box(M.goldLight, 150, 10, 150, 0, 562, 0);
    // finial
    P.sph(M.goldLight, 22, 0, 590, 0, 1, 1, 1, 16, 12);
    P.cone(M.gold, 17, 50, 0, 634, 0, 0, 0, 0, 8);
    P.sph(M.gemGold, 7, 0, 660, 0, 1, 1, 1, 8, 6);

    if (withBanner) {
      // rod + cloth
      P.cyl(M.goldLight, 5.5, 5.5, 154, 0, 468, 54, 0, 0, Math.PI / 2, 10);
      P.sph(M.goldLight, 9, -78, 468, 54, 1, 1, 1, 10, 8);
      P.sph(M.goldLight, 9, 78, 468, 54, 1, 1, 1, 10, 8);
      P.cone(M.gold, 6, 18, -78, 480, 54, 0, 0, 0, 6);
      P.cone(M.gold, 6, 18, 78, 480, 54, 0, 0, 0, 6);
      makeCloth(x, 462, z + 57, 112, 300, x * 0.013 + z * 0.021, 15);
    }
  }

  const PILLAR_Z = [140, 500, 880];
  for (const z of PILLAR_Z) {
    addPillar(220, z, true);
    addPillar(1980, z, true);
  }

  // Grand columns framing the throne tapestry
  function addGrandColumn(x, z) {
    const P = makeCtx(batch, new THREE.Matrix4().makeTranslation(x, 0, z));
    P.box(M.obsidianLight, 116, 22, 116, 0, 11, 0);
    P.box(M.goldDark, 100, 18, 100, 0, 31, 0);
    P.box(M.gold, 92, 8, 92, 0, 44, 0);
    P.tor(M.goldLight, 45, 8, 0, 52, 0, Math.PI / 2, 0, 0, TAU, 8, 22);
    P.cyl(M.gold, 28, 36, 412, 0, 266, 0, 0, 0, 0, 18);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU + 0.2;
      P.cyl(M.goldDark, 4.6, 6, 392, Math.cos(a) * 34, 266, Math.sin(a) * 34, 0, 0, 0, 7);
    }
    for (const y of [120, 356, 456]) P.tor(M.goldLight, 35, 5.5, 0, y, 0, Math.PI / 2, 0, 0, TAU, 7, 22);
    P.add(G.torus(12, 4, 6, 14), M.goldLight, [0, 238, 35]);
    P.add(G.octa(7), M.gem, [0, 238, 38], [0, 0, 0], [1, 1, 0.5]);
    P.cyl(M.goldLight, 54, 32, 34, 0, 497, 0, 0, 0, 0, 18);
    P.tor(M.gold, 48, 7, 0, 514, 0, Math.PI / 2, 0, 0, TAU, 8, 22);
    P.box(M.obsidianLight, 110, 14, 110, 0, 528, 0);
    P.box(M.gold, 94, 10, 94, 0, 540, 0);
    P.sph(M.goldLight, 17, 0, 560, 0, 1, 1, 1, 14, 10);
    P.cone(M.gold, 14, 44, 0, 596, 0, 0, 0, 0, 8);
    P.sph(M.gemGold, 7, 0, 620, 0, 1, 1, 1, 8, 6);
  }
  addGrandColumn(575, 45);
  addGrandColumn(1625, 45);

  // -------------------------------------------------------------------------
  // Dais + stair runner
  // -------------------------------------------------------------------------
  {
    const tiers = [
      { w: 1000, d: 334, zF: 360, zc: 193, top: 24 },
      { w: 860, d: 290, zF: 316, zc: 171, top: 48 },
      { w: 720, d: 248, zF: 274, zc: 150, top: 72 },
      { w: 600, d: 208, zF: 234, zc: 130, top: 96 },
    ];
    const D = makeCtx(batch, null);
    tiers.forEach((t, i) => {
      const bottom = i * 24;
      D.box(M.obsidian, t.w, 24, t.d, 1100, bottom + 12, t.zc);
      D.box(M.obsidianLight, t.w + 12, 4, t.d + 2, 1100, bottom + 3, t.zc);
      // front gold lip + highlight
      D.box(M.gold, t.w + 8, 5, 8, 1100, t.top - 2.5, t.zF + 2);
      D.box(M.goldLight, t.w + 2, 2.2, 4, 1100, t.top + 0.6, t.zF + 4);
      // side crimson panels on riser
      for (const sx of [-1, 1]) {
        D.box(M.crimsonDark, t.w * 0.26, 13, 3.5, 1100 + sx * t.w * 0.31, t.top - 13, t.zF + 2);
        D.box(M.goldDark, t.w * 0.26 + 8, 3, 4.5, 1100 + sx * t.w * 0.31, t.top - 5.5, t.zF + 2.4);
        D.add(G.torus(7, 2.4, 5, 12), M.goldLight, [1100 + sx * t.w * 0.31, t.top - 13, t.zF + 4.2]);
      }
      // riser carpet
      D.box(M.crimson, 176, 22, 3, 1100, t.top - 12, t.zF + 3);
      D.box(M.gold, 7, 23, 4, 1100 - 90, t.top - 12, t.zF + 3.3);
      D.box(M.gold, 7, 23, 4, 1100 + 90, t.top - 12, t.zF + 3.3);
    });
    // carpet top strips on each exposed step
    const strips = [
      [24, 338, 40], [48, 295, 40], [72, 254, 40], [96, 148, 172],
    ];
    for (const [top, cz, depth] of strips) {
      D.box(M.crimson, 176, 2.2, depth, 1100, top + 1.1, cz);
      for (const sx of [-1, 1]) {
        D.box(M.gold, 7, 2.6, depth + 1, 1100 + sx * 90, top + 1.3, cz);
        D.box(M.goldLight, 3, 2.8, depth + 1.4, 1100 + sx * 100, top + 1.4, cz);
      }
      // tiny gold diamond at front lip of strip
      D.add(G.octa(8), M.goldLight, [1100, top + 3, cz + depth / 2 - 6], [0, 0, 0], [1, 0.3, 1]);
    }
    // newel posts at stair foot
    for (const sx of [-1, 1]) {
      const px = 1100 + sx * 112;
      D.box(M.obsidian, 30, 12, 30, px, 6, 368);
      D.cyl(M.gold, 10, 13, 50, px, 37, 368, 0, 0, 0, 12);
      D.tor(M.goldDark, 13, 4, px, 50, 368, Math.PI / 2, 0, 0, TAU, 6, 14);
      D.sph(M.goldLight, 14, px, 70, 368, 1, 1, 1, 14, 10);
      D.cone(M.gold, 8, 24, px, 92, 368, 0, 0, 0, 6);
      D.sph(M.gemGold, 5, px, 106, 368, 1, 1, 1, 8, 6);
    }
  }

  // -------------------------------------------------------------------------
  // The golden throne
  // -------------------------------------------------------------------------
  {
    const T = makeCtx(batch, new THREE.Matrix4().makeTranslation(1100, 96, 122).multiply(new THREE.Matrix4().makeScale(1.12, 1, 1)));
    // plinth
    T.box(M.goldDark, 372, 14, 190, 0, 7, 0);
    T.box(M.obsidian, 332, 12, 172, 0, 20, 0);
    T.box(M.gold, 342, 6, 180, 0, 29, 0);
    for (const sx of [-1, 1]) {
      T.sph(M.gold, 22, sx * 158, 18, 90, 1, 0.9, 1.1, 14, 10);
      T.box(M.goldLight, 26, 26, 28, sx * 124, 13, 96);
    }
    // seat frame
    T.box(M.gold, 268, 40, 160, 0, 52, 6);
    T.box(M.goldLight, 224, 20, 8, 0, 52, 89);
    T.box(M.goldDark, 180, 10, 5, 0, 52, 94);
    for (const dx of [-86, -43, 0, 43, 86]) T.octa(M.gemGold, 7, dx, 52, 94, 1, 1, 0.5);
    // seat cushion
    T.box(M.crimsonBright, 198, 22, 134, 0, 83, 8);
    for (const [bx, bz] of [[-55, -30], [55, -30], [-55, 38], [55, 38], [0, 4], [-55, 4], [55, 4]]) T.sph(M.gemGold, 3.4, bx, 95, bz, 1, 1, 1, 8, 6);

    // backrest (lowered beam so the crown silhouette rises above it)
    T.box(M.crimsonDark, 194, 142, 16, 0, 188, -48);
    T.box(M.goldDark, 160, 6, 4, 0, 124, -39);
    T.box(M.goldDark, 160, 6, 4, 0, 250, -39);
    T.box(M.goldDark, 6, 120, 4, -80, 187, -39);
    T.box(M.goldDark, 6, 120, 4, 80, 187, -39);
    for (const [fx, fy] of [[-46, 228], [46, 228], [-46, 150], [46, 150], [0, 188], [0, 234]]) T.octa(M.goldLight, 7.5, fx, fy, -38, 1, 1, 0.5);
    // tufting diamonds
    for (const [fx, fy] of [[-46, 203], [46, 203], [-22, 176], [22, 176], [-22, 229], [22, 229], [0, 151], [0, 214]]) T.octa(M.crimsonBright, 5.5, fx, fy, -38, 1, 1.25, 0.4);

    for (const sx of [-1, 1]) {
      T.box(M.gold, 28, 166, 34, sx * 110, 192, -42);
      T.cyl(M.goldLight, 15, 15, 32, sx * 110, 192, -24, Math.PI / 2, 0, 0, 14);
      T.octa(M.gem, 7, sx * 110, 206, -8, 1, 1.3, 0.5);
      T.add(G.torus(8, 2.6, 5, 12), M.gold, [sx * 110, 163, -8], [0, 0, 0]);
      // feather-wings flanking the crown
      T.cone(M.goldLight, 12, 58, sx * 152, 262, -42, 0, 0, -sx * 0.55, 4);
      T.cone(M.gold, 10, 46, sx * 166, 240, -42, 0, 0, -sx * 0.85, 4);
      T.sph(M.gemGold, 5.5, sx * 169, 285, -42, 1, 1, 1, 8, 6);
      T.sph(M.gemGold, 4.5, sx * 184, 253, -42, 1, 1, 1, 8, 6);
    }
    // top beam
    T.box(M.gold, 242, 20, 34, 0, 266, -42);
    T.box(M.goldLight, 250, 6, 38, 0, 279, -42);

    // crown spikes rising above the beam
    const spikes = [[-126, 20, 20, 5], [126, 20, 20, 5], [-82, 16, 17, 4.5], [82, 16, 17, 4.5], [-42, 11, 12, 4], [42, 11, 12, 4]];
    const spikeBase = 278;
    for (const [sx, r, h, orb] of spikes) {
      T.cone(M.goldLight, r, h, sx, spikeBase + h / 2, -36, 0, Math.PI / 4, 0, 4);
      T.sph(M.gemGold, orb, sx, spikeBase + h - 1, -36, 1, 1, 1, 10, 8);
    }

    // glowing halo + giant core gem (center local y=230 -> world y=326)
    T.tor(M.gold, 48, 9, 0, 230, -22, 0, 0, 0, TAU, 8, 30);
    T.tor(M.goldLight, 32, 4.5, 0, 230, -23, 0, 0, 0, TAU, 7, 26);
    T.cyl(M.goldDark, 28, 28, 6, 0, 230, -29, Math.PI / 2, 0, 0, 22);
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU;
      const rr = i % 2 ? 58 : 61;
      T.cone(i % 2 ? M.gold : M.goldLight, i % 2 ? 5.5 : 7.5, 15, Math.sin(a) * rr, 230 + Math.cos(a) * rr, -27, 0, 0, -a, 6);
      if (i % 2 === 0) {
        const a2 = a + Math.PI / 16;
        T.sph(M.gemGold, 3.2, Math.sin(a2) * 66, 230 + Math.cos(a2) * 66, -27, 1, 1, 1, 8, 6);
      }
    }
    T.octa(M.gem, 28, 0, 230, -6, 0.84, 1.22, 0.68);
    T.octa(M.gemGold, 10.5, 0, 230, 1, 0.8, 1.3, 0.55);

    // armrests
    for (const sx of [-1, 1]) {
      T.box(M.gold, 48, 100, 146, sx * 146, 82, 12);
      T.box(M.goldDark, 58, 10, 156, sx * 146, 39, 12);
      T.box(M.crimsonBright, 54, 13, 154, sx * 146, 137, 12);
      T.cyl(M.goldLight, 24, 24, 58, sx * 146, 138, 92, 0, 0, Math.PI / 2, 18);
      T.sph(M.gold, 10, sx * 146, 150, 114, 1, 1, 1, 10, 8);
      T.cone(M.goldLight, 12, 36, sx * 146, 164, 86, 0, Math.PI / 4, 0, 4);
      T.sph(M.gemGold, 5.5, sx * 146, 183, 86, 1, 1, 1, 8, 6);
      // side medallions
      T.add(G.torus(17, 4.5, 6, 18), M.goldLight, [sx * 171, 86, 16], [0, sx * Math.PI / 2, 0]);
      T.octa(M.crimsonBright, 9, sx * 174, 86, 16, 0.5, 1, 1);
      T.octa(M.gemGold, 4.5, sx * 177, 86, 16, 0.5, 1, 1);
      // scroll detail lines
      T.box(M.goldDark, 52, 6, 8, sx * 146, 100, 86);
      T.box(M.goldDark, 52, 6, 8, sx * 146, 64, 86);
    }
  }
  // throne glow sprite + light
  const gemSprite = makeSprite(glowTexture(), 0xff5a22, 112, 112, 0.44, true, 5);
  gemSprite.position.set(1100, 326, 142);
  const throneLight = new THREE.PointLight(0xffa64a, 150000, 1600, 2);
  throneLight.position.set(1100, 290, 280);
  group.add(throneLight);

  // -------------------------------------------------------------------------
  // Main tapestry ("KORUPSI ABADI") + rod
  // -------------------------------------------------------------------------
  {
    const banner = new THREE.Mesh(G.plane(1016, 460), basicMat(0xffffff, { map: texs.mainBanner, side: THREE.DoubleSide, alphaTest: 0.4 }));
    banner.name = 's3_main_banner';
    banner.position.set(1100, 270, 70);
    group.add(banner);
    const D = makeCtx(batch, null);
    D.cyl(M.gold, 9, 9, 1100, 1100, 507, 86, 0, 0, Math.PI / 2, 14);
    D.tor(M.goldDark, 10, 3.5, 598, 507, 86, 0, Math.PI / 2, 0, TAU, 6, 12);
    D.tor(M.goldDark, 10, 3.5, 1602, 507, 86, 0, Math.PI / 2, 0, TAU, 6, 12);
    for (const sx of [-1, 1]) {
      D.sph(M.goldLight, 21, 1100 + sx * 548, 507, 86, 1, 1, 1, 16, 12);
      D.cone(M.gold, 15, 44, 1100 + sx * 548, 538, 86, 0, 0, 0, 8);
      D.sph(M.gemGold, 6.5, 1100 + sx * 548, 563, 86, 1, 1, 1, 8, 6);
    }
  }

  // -------------------------------------------------------------------------
  // Braziers (4) with flames + point lights
  // -------------------------------------------------------------------------
  function addBrazier(x, z, idx) {
    const B = makeCtx(batch, new THREE.Matrix4().makeTranslation(x, 0, z));
    B.cyl(M.obsidian, 50, 56, 16, 0, 8, 0, 0, 0, 0, 18);
    B.box(M.obsidianLight, 88, 14, 88, 0, 8, 0);
    B.box(M.goldDark, 92, 5, 92, 0, 16, 0);
    B.tor(M.gold, 42, 8, 0, 22, 0, Math.PI / 2, 0, 0, TAU, 8, 22);
    B.cyl(M.goldDark, 23, 32, 82, 0, 68, 0, 0, 0, 0, 14);
    B.cyl(M.gold, 19, 25, 30, 0, 116, 0, 0, 0, 0, 14);
    B.tor(M.goldLight, 31, 7, 0, 104, 0, Math.PI / 2, 0, 0, TAU, 8, 22);
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * TAU + 0.6;
      B.cone(M.gold, 10, 58, Math.cos(a) * 34, 76, Math.sin(a) * 34, 0, 0, 0, 6);
    }
    B.cyl(M.goldDark, 34, 24, 14, 0, 134, 0, 0, 0, 0, 16);
    B.cyl(M.gold, 68, 33, 46, 0, 160, 0, 0, 0, 0, 20);
    B.cyl(M.obsidian, 58, 44, 8, 0, 182, 0, 0, 0, 0, 20);
    B.tor(M.goldLight, 67, 9.5, 0, 183, 0, Math.PI / 2, 0, 0, TAU, 8, 28);
    B.tor(M.goldDark, 39, 5, 0, 143, 0, Math.PI / 2, 0, 0, TAU, 7, 22);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU + 0.25;
      B.sph(M.goldLight, 5.5, Math.cos(a) * 53, 167, Math.sin(a) * 53, 1, 1, 1, 8, 6);
    }
    const cr = mulberry32(0x777 + idx * 413);
    for (let i = 0; i < 9; i++) {
      const a = cr() * TAU, rr = cr() * 34;
      B.sph(M.ember, 6 + cr() * 6, Math.cos(a) * rr, 184 + cr() * 8, Math.sin(a) * rr, 1, 0.7, 1, 8, 6);
    }
    // flame sprites (outer, mid, core)
    const ph = idx * 1.93 + 0.4;
    const defs = [
      { c: 0xff5c12, w: 126, h: 192, o: 0.86, y: 262, dz: -3, kind: 0 },
      { c: 0xff9a26, w: 84, h: 146, o: 0.96, y: 244, dz: 2, kind: 1 },
      { c: 0xffdf88, w: 46, h: 96, o: 1.0, y: 223, dz: 7, kind: 2 },
    ];
    for (const d of defs) {
      const s = makeSprite(texs.flame, d.c, d.w, d.h, d.o, true, 6 + idx);
      s.position.set(x, d.y, z + d.dz);
      flames.push({ spr: s, bw: d.w, bh: d.h, bo: d.o, phase: ph + d.kind * 1.7, brazier: idx, kind: d.kind });
    }
    const glow = makeSprite(glowTexture(), 0xff8f2e, 360, 300, 0.3, true, 3);
    glow.position.set(x, 242, z);
    flames.push({ spr: glow, bw: 360, bh: 300, bo: 0.3, phase: ph + 5, brazier: idx, kind: 3 });
    // point light
    const light = new THREE.PointLight(0xff9432, 135000, 1650, 2);
    light.position.set(x, 262, z + 14);
    group.add(light);
    brazierLights.push({ light, base: 135000, phase: ph });
  }
  BRAZIERS.forEach(([bx, bz], i) => addBrazier(bx, bz, i));

  // -------------------------------------------------------------------------
  // Guardian rat-demon statues flanking the dais
  // -------------------------------------------------------------------------
  function addRatStatue(x, z) {
    const C = makeCtx(batch, new THREE.Matrix4().makeTranslation(x, 0, z));
    // pedestal
    C.box(M.goldDark, 140, 10, 120, 0, 5, 0);
    C.box(M.obsidian, 122, 50, 102, 0, 30, 0);
    C.box(M.obsidianLight, 134, 6, 112, 0, 20, 0);
    C.box(M.gold, 130, 8, 110, 0, 56, 0);
    C.box(M.goldLight, 114, 5, 96, 0, 62.5, 0);
    C.box(M.crimsonDark, 76, 32, 4, 0, 35, 52);
    C.box(M.gold, 80, 4, 5, 0, 52, 53);
    C.box(M.gold, 80, 4, 5, 0, 18, 53);
    C.add(G.torus(13, 4, 6, 18), M.goldLight, [0, 35, 55]);
    C.octa(M.crimsonBright, 7, 0, 35, 58, 1, 1, 0.5);
    // body
    C.sph(M.obsidianLight, 44, 0, 124, -4, 0.95, 1.14, 0.88, 16, 12);
    C.sph(M.gold, 27, 0, 128, 22, 1.0, 1.05, 0.55, 14, 10);
    C.tor(M.gold, 41, 6.5, 0, 96, -4, Math.PI / 2, 0, 0, TAU, 8, 22);
    C.add(G.torus(15, 4, 6, 14), M.goldLight, [0, 130, 37]);
    C.octa(M.gem, 6, 0, 130, 40, 1, 1, 0.5);
    for (const sx of [-1, 1]) C.box(M.goldDark, 22, 30, 6, sx * 24, 92, 24, -0.25, sx * 0.25, sx * 0.15);
    // head
    C.sph(M.obsidianLight, 34, 0, 182, 6, 1.06, 0.95, 0.98, 16, 12);
    for (const sx of [-1, 1]) {
      C.cyl(M.gold, 25, 25, 12, sx * 31, 215, 0, Math.PI / 2, 0, 0, 18);
      C.cyl(M.crimsonBright, 17, 17, 5, sx * 31, 215, 7, Math.PI / 2, 0, 0, 16);
      C.sph(M.goldLight, 6, sx * 31, 215, 8, 1, 1, 0.6, 8, 6);
    }
    // crown
    C.cyl(M.goldLight, 15, 20, 14, 0, 222, 5, 0, 0, 0, 14);
    for (const [dx, h] of [[-11, 16], [0, 25], [11, 16]]) {
      C.cone(M.gold, 8, h, dx, 231 + h / 2, 5, 0, 0, 0, 4);
      C.sph(M.gemGold, 4.5, dx, 231 + h, 5, 1, 1, 1, 8, 6);
    }
    // snout, nose, fangs, whiskers
    C.sph(M.obsidianLight, 17, 0, 172, 34, 0.95, 0.82, 1.35, 12, 9);
    C.sph(M.gem, 6.5, 0, 174, 58, 1, 1, 1, 10, 8);
    for (const sx of [-1, 1]) C.cone(M.bone, 4.5, 15, sx * 9, 158, 48, Math.PI, 0, 0, 6);
    for (const sx of [-1, 1]) for (const k of [-1, 1]) C.box(M.goldLight, 46, 2.4, 2.4, sx * 38, 172 + k * 5, 40, 0, sx * 0.22, k * 0.16);
    // eyes + brows
    for (const sx of [-1, 1]) {
      C.sph(M.gem, 6.5, sx * 15, 190, 35, 1, 0.8, 0.7, 10, 8);
      C.box(M.goldDark, 20, 5, 6, sx * 15, 199, 32, 0, 0, -sx * 0.22);
    }
    // shoulder pads + arms + hands
    for (const sx of [-1, 1]) {
      C.sph(M.gold, 21, sx * 46, 150, 6, 1.0, 0.8, 1.0, 12, 9);
      C.sph(M.goldLight, 7, sx * 46, 160, 6, 1, 1, 1, 8, 6);
      C.cyl(M.obsidianLight, 11, 13, 46, sx * 48, 118, 22, 0.55, 0, sx * 0.2, 10);
      C.sph(M.goldLight, 13, sx * 46, 106, 40, 1, 1, 1, 10, 8);
    }
    // scepter (viewer's left)
    C.cyl(M.gold, 4.5, 5.5, 230, -62, 181, 30, 0, 0, 0, 10);
    C.cone(M.gold, 10, 26, -62, 60, 30, Math.PI, 0, 0, 8);
    C.add(G.torus(18, 5.5, 7, 22), M.goldLight, [-62, 314, 30]);
    C.sph(M.gem, 9, -62, 314, 32, 1, 1, 0.7, 10, 8);
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * TAU;
      C.sph(M.goldLight, 5, -62 + Math.cos(a) * 27, 314 + Math.sin(a) * 27, 30, 1, 1, 1, 8, 6);
    }
    // orb in the other hand
    C.sph(M.gold, 15, 46, 112, 48, 1, 1, 1, 14, 10);
    // curled tail on pedestal
    C.tor(M.goldDark, 27, 6.5, 44, 82, -20, Math.PI / 2, 0, 0.5, Math.PI * 1.1, 7, 16);
  }
  addRatStatue(549, 318);
  addRatStatue(1651, 318);

  // -------------------------------------------------------------------------
  // Vaults (open circular doors spilling gold) + treasure piles + bags + ledgers
  // -------------------------------------------------------------------------
  const vaultGlowMat = basicMat(0xffffff, { map: texs.vaultGlow, fog: true });
  function addVault(cx, cz, towardCenter) {
    const V = makeCtx(batch, new THREE.Matrix4().makeTranslation(cx, 0, cz));
    V.box(M.obsidian, 250, 316, 20, 0, 158, -22);
    V.box(M.obsidianLight, 236, 300, 26, 0, 150, -8);
    V.box(M.goldDark, 22, 304, 34, -121, 152, -4);
    V.box(M.goldDark, 22, 304, 34, 121, 152, -4);
    V.box(M.gold, 292, 22, 54, 0, 309, 0);
    V.box(M.goldLight, 310, 10, 60, 0, 325, 0);
    V.box(M.goldDark, 292, 18, 54, 0, 9, 0);
    V.box(M.gold, 236, 10, 42, 0, 299, 2);
    for (const sx of [-1, 1]) {
      V.box(M.obsidianLight, 34, 34, 38, sx * 130, 280, 4);
      V.sph(M.goldLight, 11, sx * 130, 334, 10, 1, 1, 1, 12, 8);
    }
    // opening frame rings
    V.tor(M.gold, 101, 12, 0, 150, 12, 0, 0, 0, TAU, 8, 30);
    V.tor(M.goldDark, 114, 7.5, 0, 150, 8, 0, 0, 0, TAU, 7, 28);
    V.tor(M.goldLight, 89, 4.2, 0, 150, 17, 0, 0, 0, TAU, 6, 28);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU + 0.26;
      V.sph(M.goldLight, 6, Math.cos(a) * 101, 150 + Math.sin(a) * 101, 15, 1, 1, 1, 8, 6);
    }
    // glowing open interior
    const portal = new THREE.Mesh(G.circle(95, 40), vaultGlowMat);
    portal.position.set(cx, 150, cz + 6.5);
    group.add(portal);
    // open door leaf, hinged on the arena-facing jamb, swinging outward
    const theta = towardCenter * 1.72;
    const hingeX = cx + towardCenter * 102;
    const leafM = new THREE.Matrix4().makeTranslation(hingeX, 150, cz + 18)
      .multiply(new THREE.Matrix4().makeRotationY(theta))
      .multiply(new THREE.Matrix4().makeTranslation(-towardCenter * 100, 0, 0))
      .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
    const L = makeCtx(batch, leafM);
    L.cyl(M.iron, 94, 94, 16, 0, 0, 0, 0, 0, 0, 28);
    L.tor(M.gold, 84, 7.5, 0, 8.6, 0, Math.PI / 2, 0, 0, TAU, 8, 26);
    L.tor(M.goldLight, 58, 4.5, 0, 8.8, 0, Math.PI / 2, 0, 0, TAU, 7, 24);
    for (let k = 0; k < 4; k++) L.box(M.goldDark, 166, 6, 12, 0, 9.5, 0, 0, k * Math.PI / 4, 0);
    L.cyl(M.goldLight, 21, 23, 12, 0, 12, 0, 0, 0, 0, 16);
    L.sph(M.gem, 9, 0, 19, 0, 1, 1, 1, 10, 8);
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * TAU;
      L.sph(M.goldLight, 5.5, Math.cos(a) * 71, 10, Math.sin(a) * 71, 1, 1, 1, 8, 6);
    }
    L.tor(M.gold, 80, 6, 0, -8.6, 0, Math.PI / 2, 0, 0, TAU, 7, 22);
    // soft glow
    const glow = makeSprite(glowTexture(), 0xffb347, 300, 300, 0.22, true, 3);
    glow.position.set(cx, 150, cz + 56);
  }
  addVault(405, 95, 1);
  addVault(1795, 95, -1);

  function addPile(cx, cz, rx, rz, peak, seed, count, bars = 1) {
    const C = makeCtx(batch, new THREE.Matrix4().makeTranslation(cx, 0, cz));
    const rnd = mulberry32(seed);
    // gold heap lobes: dark base dome + brighter tumbling lumps
    const lobeMats = [M.goldDark, M.gold, M.gold, M.goldLight, M.gold, M.goldDark, M.goldLight, M.gold];
    const nLobes = count > 36 ? 7 : 4;
    const surf = (dx, dz) => {
      const u = (dx / rx) ** 2 + (dz / rz) ** 2;
      if (u >= 0.94) return 0;
      return peak * 0.94 * Math.pow(1 - u, 0.58);
    };
    C.sph(M.goldDark, 40, 0, peak * 0.4, 0, (rx / 40) * 0.86, (peak * 0.44) / 40, (rz / 40) * 0.86, 16, 10);
    for (let l = 0; l < nLobes; l++) {
      const a = l / nLobes * TAU + rnd() * 0.7;
      const radF = l === 0 ? 0 : 0.34 + rnd() * 0.26;
      const dx = Math.cos(a) * rx * radF, dz = Math.sin(a) * rz * radF;
      const apex = peak * (l === 0 ? 0.93 : 0.72 + rnd() * 0.2 - radF * 0.22);
      const sx = (rx / 40) * (l === 0 ? 0.54 : 0.44 + rnd() * 0.14);
      const sz = (rz / 40) * (l === 0 ? 0.54 : 0.44 + rnd() * 0.14);
      C.sph(lobeMats[l % lobeMats.length], 40, dx, apex * 0.5, dz, sx, apex / 80, sz, 14, 9);
    }
    // coins scattered on the mound
    const coinMats = [M.goldLight, M.gold, M.goldLight, M.gold, M.goldDark];
    for (let i = 0; i < count; i++) {
      const a = rnd() * TAU, rad = Math.sqrt(rnd()) * 0.94;
      const dx = Math.cos(a) * rad * rx, dz = Math.sin(a) * rad * rz;
      const rr = 12 + rnd() * 7;
      C.cyl(coinMats[(rnd() * coinMats.length) | 0], rr, rr, 4.2, dx, surf(dx, dz) + 2 + rnd() * 4, dz, (rnd() - 0.5) * 1.25, rnd() * TAU, (rnd() - 0.5) * 1.25, 12);
    }
    // stacked coin columns around the heap
    for (let s = 0; s < 5; s++) {
      const a = rnd() * TAU, rad = 0.75 + rnd() * 0.28;
      const dx = Math.cos(a) * rx * rad, dz = Math.sin(a) * rz * rad;
      const baseY = surf(dx, dz);
      const n = 3 + ((rnd() * 4) | 0);
      for (let k = 0; k < n; k++) C.cyl(k % 2 ? M.goldLight : M.gold, 16, 16, 4.4, dx + (rnd() - 0.5) * 3.5, baseY + 3 + k * 4.5, dz + (rnd() - 0.5) * 3.5, 0, rnd() * TAU, 0, 12);
    }
    // loose coins on the floor around
    for (let i = 0; i < 12; i++) {
      const a = rnd() * TAU, rad = 1.02 + rnd() * 0.32;
      const dx = Math.cos(a) * rx * rad, dz = Math.sin(a) * rz * rad;
      const rr = 12 + rnd() * 6;
      C.cyl(coinMats[(rnd() * coinMats.length) | 0], rr, rr, 4, dx, 2.2, dz, (rnd() - 0.5) * 0.18, rnd() * TAU, (rnd() - 0.5) * 0.18, 12);
    }
    // gold bar stacks at the edges
    for (let b = 0; b < bars; b++) {
      const side = b === 0 ? 1 : -1;
      const bx = side * rx * (0.68 + rnd() * 0.12), bz = side * rz * (0.52 + rnd() * 0.14);
      const levels = peak > 60 ? 4 : 3;
      const rot = (rnd() - 0.5) * 0.9;
      const cs = Math.cos(rot), sn = Math.sin(rot);
      for (let l = 0; l < levels; l++) {
        const n = levels - l;
        for (let k = 0; k < n; k++) {
          const off = (k - (n - 1) / 2) * 50;
          C.box((k + l) % 2 ? M.goldLight : M.gold, 46, 13, 23, bx + off * cs, 7 + l * 13.6 + (peak > 60 ? 0 : 0), bz + off * sn, 0, rot + (rnd() - 0.5) * 0.1, 0);
        }
      }
    }
  }
  addPile(405, 205, 118, 84, 86, 0x11, 60, 2);
  addPile(1795, 205, 118, 84, 86, 0x12, 60, 2);
  addPile(112, 1045, 72, 92, 62, 0x13, 32, 1);
  addPile(2088, 1045, 72, 92, 62, 0x14, 32, 1);
  addPile(290, 1322, 86, 52, 46, 0x15, 24, 1);
  addPile(1910, 1322, 86, 52, 46, 0x16, 24, 1);
  addPile(112, 1322, 58, 42, 34, 0x17, 16, 0);
  addPile(2088, 1322, 58, 42, 34, 0x18, 16, 0);

  // money bags with labels
  const labelMats = {
    APBN: basicMat(0xffffff, { map: texs.labelAPBN }),
    PROYEK: basicMat(0xffffff, { map: texs.labelProyek }),
  };
  function addBag(x, z, label, ry, scale = 1.15) {
    const base = new THREE.Matrix4().makeTranslation(x, 0, z)
      .multiply(new THREE.Matrix4().makeRotationY(ry))
      .multiply(new THREE.Matrix4().makeScale(scale, scale, scale));
    const C = makeCtx(batch, base);
    C.sph(M.sack, 34, 0, 34, 0, 1.0, 0.95, 0.92, 16, 12);
    C.cyl(M.sack, 15, 21, 20, 0, 66, 0, 0, 0, 0, 12);
    C.tor(M.crimsonBright, 15, 4.5, 0, 72, 0, Math.PI / 2, 0, 0, TAU, 6, 16);
    C.cone(M.sack, 22, 22, 0, 86, 0, 0, 0, 0, 10);
    C.sph(M.sack, 9, 8, 92, 2, 1, 1, 1, 8, 6);
    // label patch (unlit, readable)
    const lab = new THREE.Mesh(G.plane(84, 44), labelMats[label]);
    lab.position.set(x + Math.sin(ry) * 35 * scale, 35 * scale, z + Math.cos(ry) * 35 * scale);
    lab.rotation.set(-0.07, ry, 0);
    group.add(lab);
  }
  addBag(322, 286, 'APBN', -0.22);
  addBag(428, 300, 'PROYEK', 0.1);
  addBag(1772, 300, 'PROYEK', -0.1);
  addBag(1878, 286, 'APBN', 0.22);
  addBag(216, 1136, 'PROYEK', 0.1);
  addBag(1984, 1136, 'APBN', -0.1);

  // broken ledger piles
  function addLedgers(x, z, count, seed, baseRy = 0.1) {
    const C = makeCtx(batch, new THREE.Matrix4().makeTranslation(x, 0, z));
    const rnd = mulberry32(seed);
    let y = 0;
    for (let i = 0; i < count; i++) {
      const w = 40 + rnd() * 10, d = 28 + rnd() * 8;
      const ry = baseRy + (rnd() - 0.5) * 0.8;
      const ox = (rnd() - 0.5) * 12, oz = (rnd() - 0.5) * 10;
      const mat = [M.crimson, M.coverBlue, M.crimsonDark, M.coverBlue][(rnd() * 4) | 0];
      C.box(mat, w, 2.4, d, ox, y + 1.2, oz, 0, ry, 0);
      C.box(M.page, w * 0.92, 4.2, d * 0.86, ox, y + 4.5, oz, 0, ry + 0.03, 0);
      C.box(mat, w, 2.4, d, ox, y + 7.8, oz, 0, ry, 0);
      C.box(M.goldLight, w * 0.22, 4.4, 2.2, ox, y + 4.5, oz + (d * 0.4) * Math.cos(ry), 0, ry, 0);
      y += 9.2;
    }
  }
  addLedgers(735, 362, 4, 0x1e1, 0.3);
  addLedgers(1470, 358, 4, 0x1e2, -0.28);
  addLedgers(774, 394, 1, 0x1e3, 0.9);
  addLedgers(1428, 392, 1, 0x1e4, -0.7);
  addLedgers(108, 1190, 3, 0x1e5, 0.4);
  addLedgers(2096, 1180, 3, 0x1e6, -0.35);

  // -------------------------------------------------------------------------
  // Balustrades + corner pylons
  // -------------------------------------------------------------------------
  function addRailing(x1, z1, x2, z2) {
    const alongX = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
    const L = alongX ? Math.abs(x2 - x1) : Math.abs(z2 - z1);
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
    const R = makeCtx(batch, null);
    if (alongX) {
      R.box(M.obsidianLight, L, 9, 13, mx, 66, mz);
      R.box(M.goldDark, L, 3, 15, mx, 71.5, mz);
      R.box(M.obsidian, L, 10, 16, mx, 7, mz);
      R.box(M.goldDark, L, 4, 5, mx, 20, mz);
    } else {
      R.box(M.obsidianLight, 13, 9, L, mx, 66, mz);
      R.box(M.goldDark, 15, 3, L, mx, 71.5, mz);
      R.box(M.obsidian, 16, 10, L, mx, 7, mz);
      R.box(M.goldDark, 5, 4, L, mx, 20, mz);
    }
    const n = Math.max(1, Math.round(L / 112));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const px = alongX ? x1 + (x2 - x1) * t : x1;
      const pz = alongX ? z1 : z1 + (z2 - z1) * t;
      R.box(M.obsidianLight, 18, 80, 18, px, 40, pz);
      R.box(M.obsidian, 26, 8, 26, px, 79, pz);
      R.box(M.gold, 14, 8, 14, px, 86, pz);
      R.sph(M.goldLight, 9, px, 95, pz, 1, 1, 1, 10, 8);
      if (i < n) {
        for (let k = 1; k <= 2; k++) {
          const tt = (i + k / 3) / n;
          const bx = alongX ? x1 + (x2 - x1) * tt : x1;
          const bz = alongX ? z1 : z1 + (z2 - z1) * tt;
          R.cyl(M.goldDark, 2.8, 3.4, 42, bx, 39, bz, 0, 0, 0, 6);
        }
        const tt = (i + 0.5) / n;
        const bx = alongX ? x1 + (x2 - x1) * tt : x1;
        const bz = alongX ? z1 : z1 + (z2 - z1) * tt;
        R.octa(M.goldLight, 6.5, bx, 48, bz, 1, 1.25, 1);
      }
    }
  }
  // north rail (gaps + center curtain)
  addRailing(40, 40, 330, 40); addRailing(390, 40, 560, 40);
  addRailing(1640, 40, 1810, 40); addRailing(1870, 40, 2160, 40);
  // west & east rails
  for (const rx of [40, 2160]) {
    addRailing(rx, 140, rx, 600);
    addRailing(rx, 660, rx, 980);
    addRailing(rx, 1040, rx, 1330);
  }
  // south rail, low entry gap in the middle
  addRailing(40, 1380, 300, 1380); addRailing(360, 1380, 760, 1380);
  addRailing(1440, 1380, 1840, 1380); addRailing(1900, 1380, 2160, 1380);

  // corner pylons
  for (const [px, pz] of [[55, 55], [2145, 55], [55, 1345], [2145, 1345]]) {
    const P = makeCtx(batch, new THREE.Matrix4().makeTranslation(px, 0, pz));
    P.box(M.goldDark, 58, 12, 58, 0, 6, 0);
    P.box(M.obsidian, 46, 96, 46, 0, 48, 0);
    P.box(M.obsidianLight, 52, 10, 52, 0, 99, 0);
    P.box(M.gold, 40, 32, 40, 0, 120, 0);
    P.box(M.goldLight, 46, 8, 46, 0, 140, 0);
    P.sph(M.goldLight, 15, 0, 156, 0, 1, 1, 1, 12, 8);
    P.octa(M.gemGold, 11, 0, 178, 0, 1, 1.35, 1);
    const glow = makeSprite(glowTexture(), 0xffb347, 86, 86, 0.45, true, 4);
    glow.position.set(px, 180, pz);
  }

  // flush static geometry -> one mesh per material
  batch.flush(group);

  // -------------------------------------------------------------------------
  // Floor, carpet, glowing cracks, light pools
  // -------------------------------------------------------------------------
  const floorMat = new THREE.MeshPhongMaterial({
    map: texs.floor, specular: new THREE.Color(0x5e4fb0), shininess: 88,
    emissive: new THREE.Color(0x3c344e), emissiveMap: texs.floor, emissiveIntensity: 0.2,
  });
  const floor = new THREE.Mesh(G.plane(2800, 2000), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(1100, 0, 700);
  floor.name = 's3_floor';
  group.add(floor);

  const carpetMat = new THREE.MeshPhongMaterial({
    map: texs.carpet, specular: new THREE.Color(0x3a2622), shininess: 10,
    emissive: new THREE.Color(0x342024), emissiveMap: texs.carpet, emissiveIntensity: 0.26,
  });
  const carpet = new THREE.Mesh(G.plane(164, 1130), carpetMat);
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(1100, 0.22, 908);
  group.add(carpet);

  // molten cracks near side edges
  const crackMat = basicMat(0xffffff, { map: texs.crack, transparent: true, opacity: 0.76, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
  const crackL = new THREE.Mesh(G.plane(660, 1980), crackMat);
  crackL.rotation.x = -Math.PI / 2;
  crackL.position.set(40, 0.28, 700);
  crackL.renderOrder = 2;
  group.add(crackL);
  const crackR = new THREE.Mesh(G.plane(660, 1980), crackMat);
  crackR.rotation.x = -Math.PI / 2;
  crackR.position.set(2160, 0.28, 700);
  crackR.scale.x = -1;
  crackR.renderOrder = 2;
  group.add(crackR);

  // warm floor shimmer pools
  const poolWarmMat = basicMat(0xffb05a, { map: texs.pool, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
  const poolDefs = [
    [1100, 0.34, 430, 700, 390],
    [790, 0.35, 450, 420, 300], [1410, 0.35, 450, 420, 300],
    [215, 0.35, 740, 390, 320], [1985, 0.35, 740, 390, 320],
  ];
  for (const [px, py, pz, sw, sd] of poolDefs) {
    const p = new THREE.Mesh(G.plane(1, 1), poolWarmMat);
    p.rotation.x = -Math.PI / 2;
    p.position.set(px, py, pz);
    p.scale.set(sw, sd, 1);
    p.renderOrder = 2;
    group.add(p);
  }

  // -------------------------------------------------------------------------
  // Sky, skyline, cloud bank, cloud sea, lightning bolts
  // -------------------------------------------------------------------------
  const skyMat = basicMat(0xffffff, { map: texs.sky, fog: false, depthWrite: false, toneMapped: true });
  const sky = new THREE.Mesh(G.plane(7600, 3000), skyMat);
  sky.position.set(1100, 900, -900);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  group.add(sky);

  const cloudSea = new THREE.Mesh(G.plane(9200, 7200), basicMat(0xffffff, { map: texs.cloudSea, fog: true }));
  cloudSea.rotation.x = -Math.PI / 2;
  cloudSea.position.set(1100, -230, 200);
  group.add(cloudSea);

  const skylineMat = basicMat(0xffffff, { map: texs.skyline, transparent: true, depthWrite: false, fog: true, toneMapped: true });
  const skyline = new THREE.Mesh(G.plane(5600, 780), skylineMat);
  skyline.position.set(1100, 190, -590);
  skyline.renderOrder = 0;
  group.add(skyline);

  const cloudBankMat = basicMat(0xffffff, { map: texs.cloudBank, transparent: true, depthWrite: false, fog: true, toneMapped: true });
  const cloudBank = new THREE.Mesh(G.plane(6200, 480), cloudBankMat);
  cloudBank.position.set(1100, -10, -520);
  cloudBank.renderOrder = 1;
  group.add(cloudBank);

  const boltDefs = [
    { x: 400, y: 470, z: -560, w: 430, h: 640 },
    { x: 1850, y: 485, z: -560, w: 430, h: 640 },
    { x: 1250, y: 560, z: -575, w: 480, h: 720 },
  ];
  const bolts = boltDefs.map((d, i) => {
    const mat = basicMat(0xd8c8ff, { map: texs.bolts[i], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(G.plane(d.w, d.h), mat);
    mesh.position.set(d.x, d.y, d.z);
    mesh.name = 's3_bolt_' + i;
    mesh.visible = false;
    mesh.renderOrder = 2;
    group.add(mesh);
    return { mesh, mat };
  });

  // -------------------------------------------------------------------------
  // Gold dust + brazier embers (cheap Points)
  // -------------------------------------------------------------------------
  const glowTex = glowTexture();
  const dustCount = 96;
  const dustBase = new Float32Array(dustCount * 3);
  const dustAmp = new Float32Array(dustCount * 3);
  const dustSpd = new Float32Array(dustCount);
  const dustPhase = new Float32Array(dustCount);
  {
    const r = mulberry32(0xd057);
    for (let i = 0; i < dustCount; i++) {
      dustBase[i * 3] = 60 + r() * 2080;
      dustBase[i * 3 + 1] = 26 + r() * 450;
      dustBase[i * 3 + 2] = 70 + r() * 1300;
      dustAmp[i * 3] = 26 + r() * 46; dustAmp[i * 3 + 1] = 14 + r() * 30; dustAmp[i * 3 + 2] = 22 + r() * 44;
      dustSpd[i] = 0.18 + r() * 0.34; dustPhase[i] = r() * TAU;
    }
  }
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(dustBase);
  const dustCol = new Float32Array(dustCount * 3);
  {
    const r = mulberry32(0xd058);
    for (let i = 0; i < dustCount; i++) {
      const warm = r() < 0.75;
      const k = 0.45 + r() * 0.5;
      dustCol[i * 3] = (warm ? 1.0 : 1.0) * k;
      dustCol[i * 3 + 1] = (warm ? 0.74 : 0.86) * k;
      dustCol[i * 3 + 2] = (warm ? 0.32 : 0.62) * k;
    }
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
  const dustMat = new THREE.PointsMaterial({ size: 11, map: glowTex, vertexColors: true, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false, fog: false });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  dust.renderOrder = 7;
  group.add(dust);

  const embersPer = 12;
  const emberCount = BRAZIERS.length * embersPer;
  const emberSeed = [];
  {
    const r = mulberry32(0xe3be45);
    for (let b = 0; b < BRAZIERS.length; b++) {
      for (let k = 0; k < embersPer; k++) {
        emberSeed.push({
          bx: BRAZIERS[b][0] + (r() - 0.5) * 44, bz: BRAZIERS[b][1] + (r() - 0.5) * 44,
          phase: r(), speed: 0.24 + r() * 0.3, ang: r() * TAU, rad: 10 + r() * 34, lift: 150 + r() * 70,
        });
      }
    }
  }
  const emberGeo = new THREE.BufferGeometry();
  const emberPos = new Float32Array(emberCount * 3);
  const emberCol = new Float32Array(emberCount * 3);
  {
    const r = mulberry32(0xe3be46);
    for (let i = 0; i < emberCount; i++) {
      const k = 0.65 + r() * 0.35;
      emberCol[i * 3] = 1.0 * k; emberCol[i * 3 + 1] = (0.45 + r() * 0.25) * k; emberCol[i * 3 + 2] = 0.12 * k;
    }
  }
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  emberGeo.setAttribute('color', new THREE.BufferAttribute(emberCol, 3));
  const emberMat = new THREE.PointsMaterial({ size: 22, map: glowTex, vertexColors: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false, fog: false });
  const embers = new THREE.Points(emberGeo, emberMat);
  embers.frustumCulled = false;
  embers.renderOrder = 8;
  group.add(embers);

  // -------------------------------------------------------------------------
  // Lights
  // -------------------------------------------------------------------------
  const hemiBase = 0.76;
  const hemi = new THREE.HemisphereLight(0x8a70ff, 0x34101c, hemiBase);
  hemi.position.set(0, 700, 0);
  group.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffd9a0, 1.62);
  keyLight.position.set(110, 1500, 2300);
  keyLight.target.position.set(1100, 40, 680);
  group.add(keyLight);
  group.add(keyLight.target);

  const rimBase = 1.5;
  const rimLight = new THREE.DirectionalLight(0xff3f9e, rimBase);
  rimLight.position.set(2500, 900, -160);
  rimLight.target.position.set(1000, 180, 760);
  group.add(rimLight);
  group.add(rimLight.target);

  // -------------------------------------------------------------------------
  // Update
  // -------------------------------------------------------------------------
  const FLASH_BASE = 1.5;
  const FLASH_STARTS = [0, 5.9, 12.4, 18.8, 24.6, 31.9, 38.7, 44.5];
  const FLASH_CYCLE = 52.2;
  function flashState(t) {
    if (t < FLASH_BASE) return { flash: 0, bolt: -1 };
    const rel = t - FLASH_BASE;
    const cyc = Math.floor(rel / FLASH_CYCLE);
    const u = rel - cyc * FLASH_CYCLE;
    let idx = 0;
    for (let i = 0; i < FLASH_STARTS.length; i++) if (u >= FLASH_STARTS[i]) idx = i;
    const local = u - FLASH_STARTS[idx];
    let env = 0;
    if (local < 0.045) env = local / 0.045;
    else if (local < 0.12) env = 1 - ((local - 0.045) / 0.075) * 0.55;
    else if (local < 0.2) env = 0.45 + ((local - 0.12) / 0.08) * 0.55;
    else if (local < 0.65) env = Math.pow(1 - (local - 0.2) / 0.45, 2.1);
    return { flash: env, bolt: (idx + cyc * 2) % 3 };
  }

  let disposed = false;
  function update(dt, time) {
    if (disposed) return;
    const t = time || 0;
    const { flash, bolt } = flashState(t);

    // lightning
    for (let i = 0; i < bolts.length; i++) {
      const on = i === bolt && flash > 0.004;
      bolts[i].mesh.visible = on;
      bolts[i].mat.opacity = on ? Math.min(1, flash) : 0;
    }
    skyMat.color.setScalar(1 + 0.85 * flash);
    cloudBankMat.color.setScalar(1 + 0.55 * flash);
    hemi.intensity = hemiBase + 1.7 * flash;
    rimLight.intensity = rimBase + 1.3 * flash;

    // floor sheen
    floorMat.emissiveIntensity = 0.2 + 0.028 * Math.sin(t * 0.7) + 0.16 * flash;
    poolWarmMat.opacity = 0.07 + 0.016 * Math.sin(t * 1.25) + 0.06 * flash;
    crackMat.opacity = 0.72 + 0.1 * Math.sin(t * 2.3) + 0.1 * flash;

    // gem pulse
    M.gem.emissiveIntensity = 1.1 + 0.2 * Math.sin(t * 3.1) + 0.55 * flash;
    const gs = 114 + 7 * Math.sin(t * 3.1) + 20 * flash;
    gemSprite.scale.set(gs, gs, 1);
    gemSprite.material.opacity = 0.42 + 0.05 * Math.sin(t * 3.1) + 0.14 * flash;
    throneLight.intensity = 150000 * (0.92 + 0.08 * Math.sin(t * 2.4)) + 45000 * flash;

    // flames + brazier lights
    for (const f of flames) {
      const ph = f.phase;
      if (f.kind === 3) {
        const k = 0.9 + 0.1 * Math.sin(t * 8.2 + ph) + 0.05 * Math.sin(t * 19.7 + ph * 2);
        f.spr.scale.set(f.bw * k, f.bh * k, 1);
        f.spr.material.opacity = Math.min(1, f.bo * (0.88 + 0.14 * Math.sin(t * 10.4 + ph)));
      } else {
        const s = 1 + 0.14 * Math.sin(t * 12.6 + ph) + 0.07 * Math.sin(t * 21.3 + ph * 2.3);
        const w = 1 + 0.08 * Math.sin(t * 16.7 + ph * 1.4);
        f.spr.scale.set(f.bw * w, f.bh * s, 1);
        f.spr.material.opacity = Math.min(1, f.bo * (0.9 + 0.13 * Math.sin(t * 14.2 + ph * 1.8)));
      }
    }
    for (const l of brazierLights) {
      l.light.intensity = l.base * (0.86 + 0.13 * Math.sin(t * 12.3 + l.phase) + 0.08 * Math.sin(t * 23.1 + l.phase * 1.7)) + l.base * 0.08 * flash;
    }

    // cloth banners sway
    for (const c of cloths) {
      const pos = c.mesh.geometry.attributes.position;
      const arr = pos.array, base = c.base;
      const invH = 1 / c.h;
      for (let i = 0; i < arr.length; i += 3) {
        const bx = base[i], by = base[i + 1];
        const wgt = -by * invH;
        const sway = Math.pow(wgt, 1.2);
        arr[i] = bx + Math.sin(t * 1.6 + wgt * 4.2 + c.phase) * c.amp * 0.28 * sway;
        arr[i + 1] = by + Math.sin(t * 1.05 + c.phase * 1.7) * 2.2 * sway;
        arr[i + 2] = Math.sin(t * 2.0 + wgt * 5.0 + c.phase) * c.amp * sway + Math.sin(t * 0.9 + c.phase) * c.amp * 0.3 * wgt;
      }
      pos.needsUpdate = true;
    }

    // dust drift
    for (let i = 0; i < dustCount; i++) {
      const sp = dustSpd[i], ph = dustPhase[i];
      const i3 = i * 3;
      dustPos[i3] = dustBase[i3] + Math.sin(t * sp + ph) * dustAmp[i3] + Math.sin(t * sp * 0.41 + ph * 1.7) * dustAmp[i3] * 0.45;
      dustPos[i3 + 1] = dustBase[i3 + 1] + Math.sin(t * sp * 0.63 + ph) * dustAmp[i3 + 1];
      dustPos[i3 + 2] = dustBase[i3 + 2] + Math.cos(t * sp * 0.82 + ph * 1.3) * dustAmp[i3 + 2];
    }
    dustGeo.attributes.position.needsUpdate = true;

    // embers rising
    for (let i = 0; i < emberCount; i++) {
      const e = emberSeed[i];
      const u = (e.phase + t * e.speed) % 1;
      const a = e.ang + u * 2.8;
      const rr = e.rad * (0.35 + u * 0.9);
      const i3 = i * 3;
      emberPos[i3] = e.bx + Math.cos(a) * rr + Math.sin(t * 2.1 + e.phase * 9) * 9 * u;
      emberPos[i3 + 1] = 186 + u * e.lift;
      emberPos[i3 + 2] = e.bz + Math.sin(a) * rr + Math.cos(t * 1.7 + e.phase * 7) * 9 * u;
    }
    emberGeo.attributes.position.needsUpdate = true;
  }

  // -------------------------------------------------------------------------
  // Dispose
  // -------------------------------------------------------------------------
  const mats = new Set(Object.values(M));
  mats.add(clothMat); mats.add(vaultGlowMat); mats.add(labelMats.APBN); mats.add(labelMats.PROYEK);
  mats.add(floorMat); mats.add(carpetMat); mats.add(crackMat); mats.add(poolWarmMat);
  mats.add(skyMat); mats.add(skylineMat); mats.add(cloudBankMat); mats.add(cloudSea.material);
  for (const b of bolts) mats.add(b.mat);
  mats.add(dustMat); mats.add(emberMat);
  for (const s of glowSprites) mats.add(s.material);

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (group.parent) group.parent.remove(group);
    group.traverse((o) => {
      if (o.geometry && o.geometry !== THREE.Sprite.prototype.geometry) {
        try { o.geometry.dispose(); } catch (_) { /* ignore */ }
      }
    });
    for (const m of mats) { try { m.dispose(); } catch (_) { /* ignore */ } }
    for (const t of ownTextures) { try { t.dispose(); } catch (_) { /* ignore */ } }
    group.clear();
  }

  update(0, 0);
  scene.add(group);

  return {
    group,
    update,
    dispose,
    fog: { color: 0x241433, near: 2400, far: 4200 },
    background: 0x120b18,
  };
}

