// SATRIA AMUK 3D — combat visual effects manager.
// World units = legacy 2D data px. Y up, ground y = 0, X right, Z toward camera/south.
// All `angle` values are rotation.y radians (0 = +Z, PI/2 = +X, PI = -Z).
// Effects are unlit additive meshes/sprites layered at renderOrder 20+, self-disposing.
import * as THREE from 'three';
import {
  TAU, clamp, lerp, easeOutCubic, easeInOut, mulberry32,
  canvasTexture, glowTexture,
} from './kit.js';

const WHITE = new THREE.Color(0xffffff);
const ORANGE = new THREE.Color(0xff7a22);
const AMBER = new THREE.Color(0xffb13b);
const DANGER = new THREE.Color(0xff4a1f);

// Draw-order bands (all > ground decals 0-5 and shadows 1).
const RO = {
  fill: 20, scorch: 21, border: 23, core: 24, prog: 25,
  slash: 26, slashCore: 27, slashEcho: 26.5,
  beamAura: 26, beamBody: 27, beamCore: 28, fin: 26.5,
  pillar: 30, origin: 31, originCore: 32, sprite: 35, burst: 38, coreSprite: 39, sparks: 37,
};

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
function hot(color, k = 0.6) {
  return new THREE.Color(color).lerp(WHITE, k);
}
function mix(color, other, k) {
  return new THREE.Color(color).lerp(new THREE.Color(other), k);
}
function fxMat(color, opacity = 1, opts = {}) {
  const mat = new THREE.MeshBasicMaterial({
    color: color && color.isColor ? color : new THREE.Color(color),
    transparent: true,
    opacity,
    blending: opts.blending !== undefined ? opts.blending : THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: opts.depthTest !== undefined ? opts.depthTest : true,
    side: THREE.DoubleSide,
    vertexColors: !!opts.vertexColors,
    map: opts.map || null,
    fog: false,
    toneMapped: false,
  });
  // Additive layers are order-independent: skip three.js' automatic 2-pass transparent
  // double-sided draw (halves draw calls for every effect mesh).
  mat.forceSinglePass = true;
  return mat;
}
function spriteMat(color, opacity = 1, map = null, blending = THREE.AdditiveBlending, depthTest = false) {
  return new THREE.SpriteMaterial({
    map: map || glowTexture(),
    color: color && color.isColor ? color.clone() : new THREE.Color(color),
    transparent: true,
    opacity,
    blending,
    depthWrite: false,
    depthTest,
    fog: false,
    toneMapped: false,
  });
}
function fxSprite(color, size, opacity, order, map = null, blending = THREE.AdditiveBlending) {
  const s = new THREE.Sprite(spriteMat(color, opacity, map, blending, false));
  s.scale.set(size, size, 1);
  s.renderOrder = order;
  return s;
}

// ---------------------------------------------------------------------------
// Shared generated glow textures (lazy, module lifetime, never per-effect)
// ---------------------------------------------------------------------------
let _fxTex = null;
function fxTextures() {
  if (_fxTex) return _fxTex;

  // Forward streak: narrow origin → wide blade shoulder (~v=0.28) → sharp tip.
  const streak = canvasTexture(128, 256, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    const peak = 0.27;
    for (let y = 0; y < h; y++) {
      const v = 1 - (y + 0.5) / h; // canvas top = far tip (v=1)
      const prof = v < peak
        ? Math.pow(v / peak, 0.62)
        : Math.pow(Math.max(0, 1 - (v - peak) / (1 - peak)), 0.85);
      const fadeAlong = clamp(v / 0.035, 0, 1) * clamp((1 - v) / 0.07, 0, 1);
      for (let x = 0; x < w; x++) {
        const dx = ((x + 0.5) / w) * 2 - 1;
        let a = 0;
        if (prof > 0.004) {
          const hw = Math.max(0.016, prof * 0.94);
          const d = Math.abs(dx) / hw;
          if (d < 2.0) {
            const glow = Math.exp(-d * d * 3.1) * 0.88;
            const core = d < 0.46 ? Math.pow(1 - d / 0.46, 0.75) : 0;
            a = clamp(glow + core * 0.95, 0, 1) * fadeAlong;
          }
        }
        const i4 = (y * w + x) * 4;
        img.data[i4] = 255; img.data[i4 + 1] = 255; img.data[i4 + 2] = 255;
        img.data[i4 + 3] = Math.round(clamp(a, 0, 1) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  });

  // Long beam / scorch strip: soft hot centre across width, fades at ends.
  const beam = canvasTexture(64, 256, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const v = 1 - (y + 0.5) / h; // 0 origin, 1 far tip
      const along = clamp(v / 0.012, 0, 1) * clamp((1 - v) / 0.09, 0, 1);
      for (let x = 0; x < w; x++) {
        const dx = ((x + 0.5) / w) * 2 - 1;
        const band = Math.exp(-dx * dx * 4.2) * 0.82 + Math.exp(-dx * dx * 26) * 0.65;
        const i4 = (y * w + x) * 4;
        img.data[i4] = 255; img.data[i4 + 1] = 255; img.data[i4 + 2] = 255;
        img.data[i4 + 3] = Math.round(clamp(band, 0, 1) * along * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  });

  // Vertical light pillar: bright near base, tapering to the top.
  const pillar = canvasTexture(64, 256, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const v = 1 - (y + 0.5) / h; // 0 bottom, 1 top
      const along = Math.pow(clamp(1 - v, 0, 1), 1.35) * clamp(v / 0.015, 0, 1) * (0.7 + 0.3 * Math.sin(Math.PI * clamp(v * 2.2, 0, 1)));
      for (let x = 0; x < w; x++) {
        const dx = ((x + 0.5) / w) * 2 - 1;
        const band = Math.exp(-dx * dx * 4.6) * 0.85 + Math.exp(-dx * dx * 28) * 0.6;
        const i4 = (y * w + x) * 4;
        img.data[i4] = 255; img.data[i4 + 1] = 255; img.data[i4 + 2] = 255;
        img.data[i4 + 3] = Math.round(clamp(band * along, 0, 1) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  });

  // Starburst flash sprite (radial glow + 4 long / 4 short spikes).
  const burst = canvasTexture(256, 256, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 122);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.14, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.34, 'rgba(255,255,255,0.34)');
    g.addColorStop(0.62, 'rgba(255,255,255,0.08)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 8; i++) {
      const long = i % 2 === 0;
      const len = long ? 126 : 58;
      const thick = long ? 4.2 : 2.4;
      ctx.save();
      ctx.rotate(i * Math.PI / 4);
      const lg = ctx.createLinearGradient(-len, 0, len, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.35, 'rgba(255,255,255,0.45)');
      lg.addColorStop(0.5, 'rgba(255,255,255,1)');
      lg.addColorStop(0.65, 'rgba(255,255,255,0.45)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(-len, 0); ctx.lineTo(0, -thick); ctx.lineTo(len, 0); ctx.lineTo(0, thick); ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  });

  streak.wrapS = streak.wrapT = THREE.ClampToEdgeWrapping;
  beam.wrapS = beam.wrapT = THREE.ClampToEdgeWrapping;
  pillar.wrapS = pillar.wrapT = THREE.ClampToEdgeWrapping;
  _fxTex = { streak, beam, pillar, burst };
  return _fxTex;
}

// ---------------------------------------------------------------------------
// Geometry builders (all ground geometry lies in XZ; forward = +Z)
// ---------------------------------------------------------------------------
function buildGeometry(pos, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** Crescent arc in XZ, outer radius rOut, thickness tapering to tips. Vertex colours encode edge glow. */
function crescentGeometry(arc, rOut, rIn, peak, sweepSign, isCore) {
  const segs = Math.max(14, Math.min(64, Math.ceil(arc * 20)));
  const pos = new Float32Array((segs + 1) * 6);
  const col = new Float32Array((segs + 1) * 6);
  const uv = new Float32Array((segs + 1) * 4);
  const idx = new Uint16Array(segs * 6);
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const th = (u - 0.5) * arc;
    const sx = Math.sin(th), cz = Math.cos(th);
    const p = u < peak
      ? Math.pow(Math.sin((u / peak) * Math.PI * 0.5), 0.72)
      : Math.pow(Math.sin(((1 - u) / (1 - peak)) * Math.PI * 0.5), 0.9);
    const rCur = rOut - (rOut - rIn) * p;
    const tip = Math.pow(clamp(p * 2.4, 0, 1), 0.45);
    const lead = sweepSign >= 0 ? u : 1 - u;
    const bias = isCore ? 1 : 0.76 + 0.24 * lead;
    const bOut = tip * bias;
    const bIn = isCore ? tip * 0.86 : tip * bias * 0.5;
    const o = i * 6;
    pos[o] = sx * rOut; pos[o + 1] = 0; pos[o + 2] = cz * rOut;
    pos[o + 3] = sx * rCur; pos[o + 4] = 0; pos[o + 5] = cz * rCur;
    col[o] = bOut; col[o + 1] = bOut; col[o + 2] = bOut;
    col[o + 3] = bIn; col[o + 4] = bIn; col[o + 5] = bIn;
    const o4 = i * 4;
    uv[o4] = u; uv[o4 + 1] = 0; uv[o4 + 2] = u; uv[o4 + 3] = 1;
    if (i < segs) {
      const a = i * 2, b = i * 2 + 1, c = (i + 1) * 2, d = (i + 1) * 2 + 1;
      const o6 = i * 6;
      idx[o6] = a; idx[o6 + 1] = b; idx[o6 + 2] = c;
      idx[o6 + 3] = c; idx[o6 + 4] = b; idx[o6 + 5] = d;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

function appendRibbon(pos, idx, pts, width, closed, y = 0) {
  const hw = width * 0.5;
  const n = pts.length;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 1e-5) continue;
    const nx = (-dz / len) * hw, nz = (dx / len) * hw;
    const base = pos.length / 3;
    pos.push(
      a[0] + nx, y, a[1] + nz,
      a[0] - nx, y, a[1] - nz,
      b[0] + nx, y, b[1] + nz,
      b[0] - nx, y, b[1] - nz
    );
    idx.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  }
}
function circlePts(r, n = 64) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    pts.push([Math.sin(a) * r, Math.cos(a) * r]);
  }
  return pts;
}
function arcPts(r, arc, n = 44) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = -arc * 0.5 + arc * (i / n);
    pts.push([Math.sin(a) * r, Math.cos(a) * r]);
  }
  return pts;
}
function chevronForward(z, size, spread = 0.62) {
  const sx = Math.sin(spread) * size, sz = Math.cos(spread) * size;
  return [[-sx, z - sz], [0, z], [sx, z - sz]];
}
function discGeometry(r, n = 56, y = 0) {
  const pos = [0, y, 0]; const idx = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    pos.push(Math.sin(a) * r, y, Math.cos(a) * r);
  }
  for (let i = 0; i < n; i++) idx.push(0, 1 + i, 1 + ((i + 1) % n));
  return buildGeometry(pos, idx);
}
function sectorGeometry(r, arc, n = 40, y = 0) {
  const pos = [0, y, 0]; const idx = [];
  for (let i = 0; i <= n; i++) {
    const a = -arc * 0.5 + arc * (i / n);
    pos.push(Math.sin(a) * r, y, Math.cos(a) * r);
  }
  for (let i = 1; i <= n; i++) idx.push(0, i, i + 1);
  return buildGeometry(pos, idx);
}
function rectGeometry(w, l, y = 0) {
  const hw = w * 0.5;
  return buildGeometry([-hw, y, 0, hw, y, 0, hw, y, l, -hw, y, l], [0, 1, 2, 0, 2, 3]);
}

// ---------------------------------------------------------------------------
// Ground telegraph builder (shared by zone / pillar warning / laser warning)
// Returns layered: additive fill + coloured border + white-hot core + shrinking progress contour/chevrons.
// ---------------------------------------------------------------------------
function makeTelegraph(shape, dims, color, opts = {}) {
  const group = new THREE.Group();
  const yFill = 0, yBorder = 0.6, yCore = 1.2, yProg = 1.8;
  let fillGeo, borderPts, progPts, closed, borderW;
  const chevrons = [];

  if (shape === 'cone') {
    const r = Math.max(10, dims.r ?? 220);
    const arc = clamp(dims.arc ?? 1.2, 0.16, TAU * 0.96);
    borderW = opts.borderW ?? clamp(Math.min(r * 0.05, r * arc * 0.085), 4, 10);
    fillGeo = sectorGeometry(r, arc, 40, yFill);
    borderPts = [[0, 0], ...arcPts(r, arc, 48), [0, 0]];
    progPts = [[0, 0], ...arcPts(r * 0.87, arc, 36), [0, 0]];
    closed = false;
    const hwAt = r * Math.sin(Math.min(arc, Math.PI) * 0.5);
    const cs = Math.max(16, Math.min(hwAt * 0.36, r * 0.21));
    for (let i = 0; i < 3; i++) chevrons.push(chevronForward(r * (0.36 + 0.22 * i), cs));
  } else if (shape === 'line') {
    const L = Math.max(20, dims.len ?? 340);
    const W = Math.max(20, dims.width ?? 150);
    borderW = opts.borderW ?? clamp(Math.min(W, L) * 0.045, 4, 9);
    fillGeo = rectGeometry(W, L, yFill);
    const hw = W * 0.5;
    borderPts = [[-hw, 0], [hw, 0], [hw, L], [-hw, L]];
    const pw = hw * 0.86, pL = L * 0.955;
    progPts = [[-pw, 0], [pw, 0], [pw, pL], [-pw, pL]];
    closed = true;
    const cs = Math.max(16, Math.min(W * 0.28, L * 0.08));
    const n = opts.chevrons ?? (L > 600 ? 5 : 3);
    for (let i = 0; i < n; i++) {
      const z = L * (n > 3 ? 0.24 + 0.68 * (i / (n - 1)) : 0.38 + 0.27 * i);
      chevrons.push(chevronForward(z, cs));
    }
  } else {
    const r = Math.max(10, dims.r ?? 120);
    borderW = opts.borderW ?? clamp(r * 0.058, 4.5, 11);
    fillGeo = discGeometry(r, 56, yFill);
    borderPts = circlePts(r, 72);
    progPts = circlePts(r * 0.87, 56);
    closed = true;
    const wingR = r * 0.60, apexR = r * 0.37;
    const wingSide = r * 0.60 * Math.sin(0.44), wingFwd = r * 0.60 * Math.cos(0.44);
    for (let k = 0; k < 4; k++) {
      const th = k * Math.PI * 0.5;
      const dx = Math.sin(th), dz = Math.cos(th);
      const px = -dz, pz = dx;
      chevrons.push([
        [dx * wingFwd + px * wingSide, dz * wingFwd + pz * wingSide],
        [dx * apexR, dz * apexR],
        [dx * wingFwd - px * wingSide, dz * wingFwd - pz * wingSide],
      ]);
    }
  }

  const bPos = [], bIdx = [];
  appendRibbon(bPos, bIdx, borderPts, borderW, closed, yBorder);
  const borderGeo = buildGeometry(bPos, bIdx);

  const cPos = [], cIdx = [];
  appendRibbon(cPos, cIdx, borderPts, borderW * 0.36, closed, yCore);
  const coreGeo = buildGeometry(cPos, cIdx);

  const pPos = [], pIdx = [];
  const progW = Math.max(2.8, borderW * 0.56);
  appendRibbon(pPos, pIdx, progPts, progW, closed, yProg);
  for (let i = 0; i < chevrons.length; i++) appendRibbon(pPos, pIdx, chevrons[i], progW, false, yProg);
  const progGeo = buildGeometry(pPos, pIdx);

  const fillMat = fxMat(color, opts.fillOp ?? 0.20);
  const borderMat = fxMat(color, 0.94);
  const coreMat = fxMat(hot(color, 0.76), 0.97);
  const progMat = fxMat(hot(color, 0.62), 0.92);

  const fill = new THREE.Mesh(fillGeo, fillMat); fill.renderOrder = RO.fill;
  const border = new THREE.Mesh(borderGeo, borderMat); border.renderOrder = RO.border;
  const core = new THREE.Mesh(coreGeo, coreMat); core.renderOrder = RO.core;
  const prog = new THREE.Mesh(progGeo, progMat); prog.renderOrder = RO.prog;
  const progGroup = new THREE.Group();
  progGroup.add(prog);
  group.add(fill, border, core, progGroup);
  return { group, fillMat, borderMat, coreMat, progMat, progGroup };
}

function pulseTelegraph(tel, t, time, phase, cfg = {}) {
  const speed = cfg.pulseSpeed ?? 15;
  const pulse = 0.5 + 0.5 * Math.sin(time * speed + phase);
  const urg = Math.pow(clamp(t, 0, 1), 3.6);
  tel.fillMat.opacity = (cfg.fillBase ?? 0.16) + (cfg.fillAmp ?? 0.10) * pulse + (cfg.fillUrgency ?? 0.22) * urg;
  tel.borderMat.opacity = 0.72 + 0.26 * pulse;
  tel.coreMat.opacity = 0.80 + 0.20 * (0.5 + 0.5 * Math.sin(time * speed + phase + 0.85));
  tel.progMat.opacity = clamp(0.60 + 0.26 * pulse + 0.16 * t, 0, 1);
  const s = Math.max(0.045, 1 - 0.95 * clamp(t, 0, 1));
  tel.progGroup.scale.set(s, 1, s);
}

function makeRingSet(maxR, width, color, coreColor) {
  const grp = new THREE.Group();
  const ro = clamp(width / maxR, 0.004, 0.5);
  const gO = new THREE.RingGeometry(1 - ro, 1, 64);
  const rc = clamp((width * 0.42) / maxR, 0.002, 0.3);
  const gC = new THREE.RingGeometry(1 - rc, 1, 64);
  const mO = fxMat(color, 0.95);
  const mC = fxMat(coreColor, 1.0);
  const meshO = new THREE.Mesh(gO, mO);
  meshO.rotation.x = -Math.PI / 2; meshO.renderOrder = RO.core - 1;
  const meshC = new THREE.Mesh(gC, mC);
  meshC.rotation.x = -Math.PI / 2; meshC.position.y = 0.55; meshC.renderOrder = RO.core;
  grp.add(meshO, meshC);
  return { grp, meshO, meshC, mO, mC };
}

function disposeTree(root) {
  if (root.parent) root.parent.remove(root);
  root.traverse((o) => {
    if (o.geometry && !o.geometry.userData.sharedGeo) {
      try { o.geometry.dispose(); } catch (_) { /* noop */ }
    }
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m && !(m.userData && m.userData.sharedMat)) {
          try { m.dispose(); } catch (_) { /* noop */ }
        }
      }
    }
  });
}

// ---------------------------------------------------------------------------
// Pillar explosion (built when the warning finishes)
// ---------------------------------------------------------------------------
function makeExplosion(fx, r, color, rng) {
  const T = fxTextures();
  const U = fx._unit;
  const grp = new THREE.Group();
  const DUR = 0.45;
  const hotC = hot(color, 0.5);
  const midC = new THREE.Color(color).lerp(ORANGE, 0.38);
  const deepC = new THREE.Color(0xff5216);
  const goldC = new THREE.Color(color);

  // Ground flash
  const gfMat = fxMat(midC, 0.82, { map: glowTexture() });
  const gf = new THREE.Mesh(U.plane, gfMat);
  gf.rotation.x = -Math.PI / 2; gf.position.y = 3.5; gf.renderOrder = RO.pillar;
  grp.add(gf);

  // Two expanding rings (ring B starts slightly later)
  const setA = makeRingSet(r * 3.0, r * 0.17, color, hot(color, 0.85));
  setA.grp.position.y = 4.2;
  const setB = makeRingSet(r * 2.4, r * 0.105, hotC, 0xffffff);
  setB.grp.position.y = 4.8;
  grp.add(setA.grp, setB.grp);

  // Radial flash + white core
  const burstMat = spriteMat(hotC, 1, T.burst);
  const burst = new THREE.Sprite(burstMat);
  burst.position.y = r * 0.55 + 10; burst.renderOrder = RO.burst; burst.scale.set(r * 2, r * 2, 1);
  const coreMat = spriteMat(0xffffff, 1);
  const core = new THREE.Sprite(coreMat);
  core.position.y = r * 0.55 + 10; core.renderOrder = RO.coreSprite; core.scale.set(r, r, 1);
  grp.add(burst, core);

  // Eruption light pillar (2 crossed outer planes + hot core)
  const pilMatO = fxMat(new THREE.Color(color).lerp(deepC, 0.5), 0.9, { map: T.pillar, depthTest: false });
  const pilMatC = fxMat(hot(color, 0.62), 1, { map: T.pillar, depthTest: false });
  const pilA = new THREE.Mesh(U.pillarXY, pilMatO); pilA.renderOrder = RO.pillar;
  const pilB = new THREE.Mesh(U.pillarXY, pilMatO); pilB.rotation.y = 1.05; pilB.renderOrder = RO.pillar;
  const pilCore = new THREE.Mesh(U.pillarXY, pilMatC); pilCore.renderOrder = RO.origin;
  grp.add(pilA, pilB, pilCore);

  // Fire sprites
  const fire = [];
  const fireCols = [hotC, ORANGE, deepC, midC, 0xff8a1e, deepC];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + (rng() - 0.5) * 0.8;
    const dist = r * (0.14 + rng() * 0.54);
    const sp = fxSprite(fireCols[i], r, 0.9, 34);
    grp.add(sp);
    fire.push({
      sp, x: Math.sin(a) * dist, z: Math.cos(a) * dist,
      y0: 14 + rng() * 26, rise: r * (1.6 + rng() * 1.6),
      s0: r * (0.62 + rng() * 0.4), s1: r * (1.5 + rng() * 0.6),
      life: 0.6 + rng() * 0.24, delay: rng() * 0.08,
    });
  }

  // Smoke sprites (shared normal-blended material)
  const smokeMat = spriteMat(0x3a302b, 0, null, THREE.NormalBlending, false);
  smokeMat.fog = false;
  const smoke = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.6 + (rng() - 0.5) * 0.7;
    const dist = r * (0.08 + rng() * 0.42);
    const sp = new THREE.Sprite(smokeMat);
    sp.renderOrder = 35;
    grp.add(sp);
    smoke.push({
      sp, x: Math.sin(a) * dist, z: Math.cos(a) * dist,
      y0: 26 + rng() * 30, rise: r * (1.5 + rng() * 1.3),
      s0: r * (0.62 + rng() * 0.35), s1: r * (1.6 + rng() * 0.7),
    });
  }

  // Upward embers (single Points draw)
  const N = 28;
  const posArr = new Float32Array(N * 3);
  const baseArr = new Float32Array(N * 3);
  const velArr = new Float32Array(N * 3);
  const colArr = new Float32Array(N * 3);
  const emberCols = [[1, 0.94, 0.72], [1, 0.72, 0.3], [1, 0.5, 0.18]];
  for (let i = 0; i < N; i++) {
    const i3 = i * 3;
    const a = rng() * TAU;
    const rad = r * (0.08 + rng() * 0.42);
    baseArr[i3] = Math.sin(a) * rad;
    baseArr[i3 + 1] = 8 + rng() * 42;
    baseArr[i3 + 2] = Math.cos(a) * rad;
    const sp = r * (0.8 + rng() * 2.5);
    velArr[i3] = Math.sin(a) * sp;
    velArr[i3 + 1] = r * (2.2 + rng() * 3.3);
    velArr[i3 + 2] = Math.cos(a) * sp;
    const c = emberCols[i % 3];
    colArr[i3] = c[0]; colArr[i3 + 1] = c[1]; colArr[i3 + 2] = c[2];
    posArr[i3] = baseArr[i3]; posArr[i3 + 1] = baseArr[i3 + 1]; posArr[i3 + 2] = baseArr[i3 + 2];
  }
  const ptsGeo = new THREE.BufferGeometry();
  ptsGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  ptsGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  const ptsMat = new THREE.PointsMaterial({
    map: glowTexture(), color: 0xffffff, size: 30, sizeAttenuation: true,
    vertexColors: true, transparent: true, opacity: 1,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false, toneMapped: false,
  });
  const sparks = new THREE.Points(ptsGeo, ptsMat);
  sparks.frustumCulled = false; sparks.renderOrder = RO.sparks;
  grp.add(sparks);

  function step(te, tE, time) {
    // ground flash
    const e1 = easeOutCubic(clamp(te / 0.7, 0, 1));
    const gs = r * (1.5 + 2.9 * e1);
    gf.scale.set(gs, gs, 1);
    gfMat.opacity = 0.85 * Math.pow(clamp(1 - te / 0.72, 0, 1), 1.5);

    // ring A
    const eA = easeOutCubic(clamp(te / 0.84, 0, 1));
    const ra = r * (0.55 + 2.45 * eA);
    setA.meshO.scale.set(ra, ra, 1);
    setA.meshC.scale.set(ra * 0.992, ra * 0.992, 1);
    setA.mO.opacity = 0.95 * Math.pow(clamp(1 - te / 0.84, 0, 1), 1.2);
    setA.mC.opacity = Math.pow(clamp(1 - te / 0.72, 0, 1), 1.25);

    // ring B
    const tb = (te - 0.15) / 0.85;
    if (tb > 0) {
      setB.grp.visible = true;
      const rb = r * (0.35 + 2.05 * easeOutCubic(clamp(tb, 0, 1)));
      setB.meshO.scale.set(rb, rb, 1);
      setB.meshC.scale.set(rb * 0.992, rb * 0.992, 1);
      const fb = Math.pow(clamp(1 - tb, 0, 1), 1.25);
      setB.mO.opacity = 0.92 * fb;
      setB.mC.opacity = Math.pow(clamp(1 - tb, 0, 1), 1.3);
    } else {
      setB.grp.visible = false;
    }

    // radial flash + core
    const e2 = easeOutCubic(clamp(te / 0.5, 0, 1));
    const bs = r * (1.45 + 2.65 * e2);
    burst.scale.set(bs, bs, 1);
    burstMat.opacity = Math.pow(clamp(1 - te / 0.56, 0, 1), 1.4);
    burstMat.rotation = te * 1.1;
    const cs = r * (0.45 + 1.55 * e2);
    core.scale.set(cs, cs, 1);
    coreMat.opacity = Math.pow(clamp(1 - te / 0.4, 0, 1), 1.7);

    // eruption pillar
    const ph = Math.max(0.001, r * 3.5 * easeOutCubic(clamp(te / 0.34, 0, 1)));
    const pw = r * (0.95 + 0.65 * easeOutCubic(clamp(te / 0.28, 0, 1)));
    const po = Math.pow(clamp(1 - te / 0.64, 0, 1), 1.55);
    pilA.scale.set(pw, ph, 1);
    pilB.scale.set(pw, ph, 1);
    pilCore.scale.set(pw * 0.42, ph * 0.92, 1);
    pilMatO.opacity = po * 0.9;
    pilMatC.opacity = po;

    // fireballs
    for (let i = 0; i < fire.length; i++) {
      const f = fire[i];
      const ft = (te - f.delay) / f.life;
      if (ft <= 0 || ft >= 1) { f.sp.visible = false; continue; }
      f.sp.visible = true;
      const fe = easeOutCubic(clamp(ft, 0, 1));
      const spread = 0.72 + 0.5 * ft;
      f.sp.position.set(f.x * spread, f.y0 + f.rise * fe, f.z * spread);
      const fs = f.s0 + (f.s1 - f.s0) * easeOutCubic(clamp(ft / 0.42, 0, 1));
      f.sp.scale.set(fs, fs, 1);
      f.sp.material.opacity = clamp(ft * 7, 0, 1) * Math.pow(1 - ft, 1.1) * 0.95;
    }

    // smoke
    smokeMat.opacity = 0.6 * clamp(te / 0.12, 0, 1) * Math.pow(clamp(1 - te, 0, 1), 0.85);
    for (let i = 0; i < smoke.length; i++) {
      const s = smoke[i];
      const se = easeOutCubic(clamp(te, 0, 1));
      const spread = 0.85 + 0.4 * se;
      s.sp.position.set(s.x * spread, s.y0 + s.rise * se, s.z * spread);
      const ss = s.s0 + s.s1 * easeOutCubic(clamp(te / 0.78, 0, 1));
      s.sp.scale.set(ss, ss, 1);
    }

    // embers
    const p = ptsGeo.attributes.position.array;
    const g = 920;
    for (let i = 0; i < N; i++) {
      const i3 = i * 3;
      let y = baseArr[i3 + 1] + velArr[i3 + 1] * tE - 0.5 * g * tE * tE;
      if (y < 2) y = 2;
      p[i3] = baseArr[i3] + velArr[i3] * tE;
      p[i3 + 1] = y;
      p[i3 + 2] = baseArr[i3 + 2] + velArr[i3 + 2] * tE;
    }
    ptsGeo.attributes.position.needsUpdate = true;
    ptsMat.opacity = clamp(1 - te * 0.92, 0, 1);
  }

  return { grp, step, DUR };
}

// ---------------------------------------------------------------------------
// CombatFX3D
// ---------------------------------------------------------------------------
export class CombatFX3D {
  constructor(scene, particles = null) {
    this.scene = scene;
    this.particles = particles || null;
    this.root = new THREE.Group();
    this.root.name = 'combat-fx';
    if (scene) scene.add(this.root);
    this._active = [];
    this._time = 0;
    this._rng = mulberry32(0x5a7a1a3);
    this._disposed = false;
    this._unit = makeUnitGeometries();
  }

  get activeCount() { return this._active.length; }

  _burst(x, y, z, opts) {
    const p = this.particles;
    if (!p || typeof p.burst !== 'function') return;
    try { p.burst(x, y, z, opts); } catch (_) { /* optional particle system */ }
  }

  // -------------------------------------------------------------------------
  // slash — sweeping crescent energy arcs
  // -------------------------------------------------------------------------
  slash(opts = {}) {
    if (this._disposed) return;
    const x = opts.x ?? 0, z = opts.z ?? 0, y = opts.y ?? 12;
    const angle = opts.angle ?? 0;
    const arc = Math.max(0.25, opts.arc ?? 1.9);
    const reach = Math.max(14, opts.reach ?? 130);
    const style = opts.style || 'slash';
    const sweep = (opts.sweep ?? 1) < 0 ? -1 : 1;
    const life = Math.max(0.05, opts.life ?? 0.22);
    let colorHex = opts.color ?? 0xffd24a;
    if (style === 'enemy' && (opts.color === undefined || opts.color === 0xffd24a)) colorHex = 0xff5326;

    const root = new THREE.Group();
    root.position.set(x, y, z);
    root.rotation.y = angle;
    const tilt = new THREE.Group();
    root.add(tilt);
    this.root.add(root);

    const layers = [];
    let inner = null, spinA = null, spinB = null;
    let spinMode = false, tiltRad = 0.30, radiusBase = 0.58, radiusGrow = 0.50, fadeStart = 0.46;

    const addArc = (parent, r, thick, arcAmt, col, baseOp, order, isCore, peak = 0.58, uOff = 0, delay = 0) => {
      const rOut = isCore ? r - 0.004 : r;
      const rIn = rOut - Math.max(0.005, thick);
      const geo = crescentGeometry(arcAmt, rOut, rIn, peak, sweep, isCore);
      const mat = fxMat(isCore ? 0xffffff : col, baseOp, { vertexColors: true });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = order;
      mesh.rotation.y = uOff;
      parent.add(mesh);
      layers.push({ mat, baseOp, delay, core: isCore });
    };

    if (style === 'claw') {
      tiltRad = 0.27; radiusBase = 0.60; radiusGrow = 0.48; fadeStart = 0.46;
      inner = new THREE.Group(); tilt.add(inner);
      const radii = [0.64, 0.82, 1.0];
      const offs = [-0.11, 0.0, 0.11];
      const arcs = [0.95, 1.0, 0.96];
      for (let i = 0; i < 3; i++) {
        const rr = radii[i], o = sweep * offs[i], aa = arc * arcs[i];
        addArc(inner, rr, 0.13, aa, colorHex, 0.95, RO.slash, false, 0.55, o, 0);
        addArc(inner, rr, 0.064, aa, null, 1.0, RO.slashCore, true, 0.55, o, 0.02 * i);
      }
    } else if (style === 'spin') {
      tiltRad = 0.12; radiusBase = 0.86; radiusGrow = 0.20; fadeStart = 0.55; spinMode = true;
      spinA = new THREE.Group(); spinB = new THREE.Group();
      tilt.add(spinA, spinB);
      addArc(spinA, 1.0, 0.27, 5.2, colorHex, 0.95, RO.slash, false, 0.5, 0, 0);
      addArc(spinA, 1.0, 0.125, 5.2, null, 1.0, RO.slashCore, true, 0.5, 0, 0);
      addArc(spinA, 0.70, 0.16, 5.55, hot(colorHex, 0.3), 0.85, RO.slash, false, 0.5, 1.25, 0.02);
      addArc(spinB, 0.45, 0.115, 5.3, hot(colorHex, 0.5), 0.9, RO.slashCore, false, 0.5, 0.7, 0.02);
      addArc(spinB, 0.45, 0.06, 5.3, colorHex, 1.0, RO.slashCore, true, 0.5, 0.7, 0.03);
    } else if (style === 'enemy') {
      tiltRad = 0.27; radiusBase = 0.58; radiusGrow = 0.50; fadeStart = 0.46;
      inner = new THREE.Group(); tilt.add(inner);
      addArc(inner, 1.0, 0.40, arc, colorHex, 0.96, RO.slash, false, 0.56, 0, 0);
      addArc(inner, 1.0, 0.20, arc, null, 1.0, RO.slashCore, true, 0.56, 0, 0);
      addArc(inner, 1.06, 0.085, arc * 1.04, AMBER, 0.85, RO.slashEcho, false, 0.58, sweep * 0.05, 0.08);
    } else if (style === 'kick') {
      tiltRad = 0.34; radiusBase = 0.58; radiusGrow = 0.50; fadeStart = 0.44;
      inner = new THREE.Group(); tilt.add(inner);
      addArc(inner, 1.0, 0.15, arc, colorHex, 0.95, RO.slash, false, 0.55, 0, 0);
      addArc(inner, 1.0, 0.072, arc, null, 1.0, RO.slashCore, true, 0.55, 0, 0);
      addArc(inner, 1.04, 0.042, arc * 0.92, hot(colorHex, 0.4), 0.55, RO.slashEcho, false, 0.55, sweep * 0.05, 0.05);
    } else if (style === 'heavy') {
      tiltRad = 0.26; radiusBase = 0.58; radiusGrow = 0.52; fadeStart = 0.50;
      inner = new THREE.Group(); tilt.add(inner);
      addArc(inner, 1.0, 0.54, arc, hot(colorHex, 0.16), 0.96, RO.slash, false, 0.58, 0, 0);
      addArc(inner, 1.0, 0.27, arc, null, 1.0, RO.slashCore, true, 0.58, 0, 0);
      addArc(inner, 1.05, 0.085, arc * 1.03, colorHex, 0.82, RO.slashEcho, false, 0.57, sweep * 0.03, 0.06);
      addArc(inner, 1.09, 0.05, arc * 1.07, hot(colorHex, 0.62), 0.72, RO.slashEcho, false, 0.58, sweep * 0.05, 0.1);
    } else { // 'slash'
      tiltRad = 0.30; radiusBase = 0.58; radiusGrow = 0.50; fadeStart = 0.46;
      inner = new THREE.Group(); tilt.add(inner);
      addArc(inner, 1.0, 0.36, arc, colorHex, 0.96, RO.slash, false, 0.58, 0, 0);
      addArc(inner, 1.0, 0.17, arc, null, 1.0, RO.slashCore, true, 0.58, 0, 0);
      addArc(inner, 1.045, 0.062, arc * 0.93, hot(colorHex, 0.34), 0.55, RO.slashEcho, false, 0.58, sweep * 0.07, 0.1);
    }
    tilt.rotation.x = -tiltRad;

    const glow = fxSprite(hot(colorHex, 0.22), reach, 0.65, RO.prog);
    glow.position.set(0, 8, 0);
    root.add(glow);
    const glowScale = style === 'heavy' ? 1.45 : style === 'spin' ? 1.3 : 1.0;

    this._burst(
      x + Math.sin(angle) * reach * 0.65, y + 6, z + Math.cos(angle) * reach * 0.65,
      { count: style === 'heavy' ? 14 : style === 'spin' ? 10 : 6, color: colorHex, speed: 180, up: 80, life: 0.28, size: 7, spread: 0.8, gravity: -160 }
    );

    let age = 0;
    const update = (dt, time) => {
      age += dt;
      const t = age / life;
      if (t >= 1) return false;
      const ti = clamp(t / 0.06, 0, 1);
      const grow = easeOutCubic(clamp(t / 0.56, 0, 1));
      const rs = reach * (radiusBase + radiusGrow * grow);
      tilt.scale.setScalar(rs);
      if (spinMode) {
        const e = easeOutCubic(clamp(t / 0.9, 0, 1));
        spinA.rotation.y = sweep * (0.25 + e * 4.3);
        spinB.rotation.y = -sweep * (0.1 + e * 5.4);
      } else {
        inner.rotation.y = -sweep * 0.6 * (1 - easeOutCubic(clamp(t / 0.55, 0, 1)));
      }
      for (let i = 0; i < layers.length; i++) {
        const L = layers[i];
        const tl = L.delay > 0 ? clamp((t - L.delay) / (1 - L.delay), 0, 1) : t;
        const fo = tl > fadeStart
          ? Math.pow(clamp((tl - fadeStart) / (1 - fadeStart), 0, 1), L.core ? 1.3 : 1.5)
          : 0;
        const vis = L.delay > 0 ? clamp((t - L.delay * 0.4) / 0.07, 0, 1) : 1;
        L.mat.opacity = L.baseOp * (1 - fo) * ti * vis;
      }
      const st = clamp(t / 0.6, 0, 1);
      const gs = reach * glowScale * (0.62 + 0.6 * easeOutCubic(st));
      glow.scale.set(gs, gs, 1);
      glow.material.opacity = 0.7 * (1 - st) * (1 - st) * ti;
      return true;
    };
    this._active.push({ update, dispose: () => disposeTree(root) });
  }

  // -------------------------------------------------------------------------
  // lineslash — forward energy streak/blade along +Z (rotated by angle)
  // -------------------------------------------------------------------------
  lineslash(opts = {}) {
    if (this._disposed) return;
    const x = opts.x ?? 0, z = opts.z ?? 0, y = opts.y ?? 12;
    const angle = opts.angle ?? 0;
    const len = Math.max(24, opts.len ?? 180);
    const width = Math.max(10, opts.width ?? 90);
    const colorHex = opts.color ?? 0xffd24a;
    const style = opts.style || 'thrust';
    const life = Math.max(0.05, opts.life ?? 0.24);
    const T = fxTextures();
    const U = this._unit;

    const root = new THREE.Group();
    root.position.set(x, y, z);
    root.rotation.y = angle;
    const tilt = new THREE.Group();
    tilt.rotation.x = -0.24;
    root.add(tilt);
    this.root.add(root);

    const layers = [];
    const addLayer = (wMul, lenMul, col, baseOp, order, optsL = {}) => {
      const mat = fxMat(col, baseOp, { map: T.streak });
      const mesh = new THREE.Mesh(U.xz, mat);
      mesh.renderOrder = order;
      tilt.add(mesh);
      layers.push({
        mesh, mat, baseOp, wMul, lenMul,
        xOff: optsL.xOff || 0, delay: optsL.delay || 0,
        core: !!optsL.core, order,
      });
    };

    let mainLenMul = 1.0;
    if (style === 'heavy') {
      addLayer(1.7, 1.05, colorHex, 0.36, RO.beamAura);
      addLayer(1.24, 1.0, hot(colorHex, 0.12), 0.96, RO.beamBody);
      addLayer(0.5, 0.985, 0xffffff, 1.0, RO.beamCore, { core: true });
      addLayer(0.17, 0.74, hot(colorHex, 0.28), 0.88, RO.beamBody, { xOff: 0.46, delay: 0.04 });
      addLayer(0.17, 0.74, hot(colorHex, 0.28), 0.88, RO.beamBody, { xOff: -0.46, delay: 0.04 });
      addLayer(0.075, 0.56, 0xffffff, 0.7, RO.beamCore, { xOff: 0.61, delay: 0.09, core: true });
      addLayer(0.075, 0.56, 0xffffff, 0.7, RO.beamCore, { xOff: -0.61, delay: 0.09, core: true });
    } else if (style === 'spear') {
      mainLenMul = 1.4;
      addLayer(0.92, 1.42, colorHex, 0.40, RO.beamAura);
      addLayer(0.42, 1.4, colorHex, 0.98, RO.beamBody);
      addLayer(0.17, 1.38, 0xffffff, 1.0, RO.beamCore, { core: true });
      addLayer(0.06, 0.8, hot(colorHex, 0.35), 0.62, RO.beamBody, { xOff: 0.24, delay: 0.05 });
      addLayer(0.06, 0.8, hot(colorHex, 0.35), 0.62, RO.beamBody, { xOff: -0.24, delay: 0.05 });
    } else { // thrust
      addLayer(1.08, 1.02, colorHex, 0.42, RO.beamAura);
      addLayer(0.62, 1.0, colorHex, 0.98, RO.beamBody);
      addLayer(0.26, 0.985, 0xffffff, 1.0, RO.beamCore, { core: true });
      addLayer(0.065, 0.72, hot(colorHex, 0.35), 0.6, RO.beamBody, { xOff: 0.32, delay: 0.05 });
      addLayer(0.065, 0.72, hot(colorHex, 0.35), 0.6, RO.beamBody, { xOff: -0.32, delay: 0.05 });
    }

    // Origin flare + travelling tip glow
    const originGlow = fxSprite(hot(colorHex, 0.3), width * 1.3, 0.7, RO.prog);
    originGlow.position.set(0, 8, 0);
    root.add(originGlow);
    const tipGlow = fxSprite(hot(colorHex, 0.58), width, 0.95, RO.sprite);
    tilt.add(tipGlow);

    this._burst(
      x + Math.sin(angle) * len * 0.5, y + 10, z + Math.cos(angle) * len * 0.5,
      { count: style === 'heavy' ? 12 : 5, color: colorHex, speed: 180, up: 70, life: 0.28, size: 7, spread: 0.7, gravity: -160 }
    );

    let age = 0;
    const tipBase = width * (style === 'heavy' ? 1.35 : style === 'spear' ? 1.05 : 0.95);
    const update = (dt, time) => {
      age += dt;
      const t = age / life;
      if (t >= 1) return false;
      const ti = clamp(t / 0.07, 0, 1);
      const grow = easeOutCubic(clamp(t / 0.52, 0, 1));
      const zf = 0.30 + 0.73 * grow;
      const wf = 0.72 + 0.38 * easeOutCubic(clamp(t / 0.42, 0, 1));
      for (let i = 0; i < layers.length; i++) {
        const L = layers[i];
        const tl = L.delay > 0 ? clamp((t - L.delay) / (1 - L.delay), 0, 1) : t;
        const fo = tl > 0.34
          ? Math.pow(clamp((tl - 0.34) / 0.66, 0, 1), L.core ? 1.45 : 1.25)
          : 0;
        const vis = L.delay > 0 ? clamp((t - L.delay) / 0.07, 0, 1) : 1;
        L.mesh.position.x = L.xOff * width * wf;
        L.mesh.scale.set(width * L.wMul * wf, 1, Math.max(0.001, len * L.lenMul * zf));
        L.mat.opacity = L.baseOp * (1 - fo) * ti * vis;
      }
      const so = clamp(t / 0.5, 0, 1);
      const og = width * 1.3 * (0.8 + 0.9 * easeOutCubic(so));
      originGlow.scale.set(og, og, 1);
      originGlow.material.opacity = 0.72 * (1 - so) * (1 - so) * ti;
      const tipFade = Math.pow(clamp(1 - t / 0.75, 0, 1), 1.1) * ti;
      const ts = tipBase * (0.78 + 0.42 * easeOutCubic(clamp(t / 0.3, 0, 1))) * (0.92 + 0.08 * Math.sin(time * 42));
      tipGlow.scale.set(ts, ts, 1);
      tipGlow.material.opacity = tipFade;
      tipGlow.position.set(0, 6, len * mainLenMul * zf * 0.92);
      return true;
    };
    this._active.push({ update, dispose: () => disposeTree(root) });
  }

  // -------------------------------------------------------------------------
  // ring — expanding glowing ground ring with white core
  // -------------------------------------------------------------------------
  ring(opts = {}) {
    if (this._disposed) return;
    const x = opts.x ?? 0, z = opts.z ?? 0;
    const r = Math.max(1, opts.r ?? 24);
    const maxR = Math.max(r + 1, opts.maxR ?? 180);
    const color = opts.color ?? 0xffd24a;
    const width = Math.max(1, opts.width ?? 8);
    const life = Math.max(0.05, opts.life ?? 0.34);
    const y = opts.y ?? 4;

    const root = new THREE.Group();
    root.position.set(x, y, z);
    const set = makeRingSet(maxR, width * 1.45, color, hot(color, 0.86));
    root.add(set.grp);

    const glowMat = fxMat(hot(color, 0.12), 0.42, { map: glowTexture() });
    const glow = new THREE.Mesh(this._unit.plane, glowMat);
    glow.rotation.x = -Math.PI / 2; glow.position.y = -1.3; glow.renderOrder = RO.fill;
    root.add(glow);
    this.root.add(root);

    let age = 0;
    const update = (dt, time) => {
      age += dt;
      const t = age / life;
      if (t >= 1) return false;
      const cur = r + (maxR - r) * easeOutCubic(t);
      set.meshO.scale.set(cur, cur, 1);
      set.meshC.scale.set(cur * 0.992, cur * 0.992, 1);
      set.mO.opacity = 0.96 * Math.pow(1 - t, 1.12);
      set.mC.opacity = Math.pow(1 - t, 1.28);
      const gs = maxR * 1.7 * (0.62 + 0.45 * easeOutCubic(t));
      glow.scale.set(gs, gs, 1);
      glowMat.opacity = 0.42 * Math.pow(1 - t, 2.0);
      return true;
    };
    this._active.push({ update, dispose: () => disposeTree(root) });
  }

  // -------------------------------------------------------------------------
  // flash — additive starburst glow + hot core + volume ball
  // -------------------------------------------------------------------------
  flash(opts = {}) {
    if (this._disposed) return;
    const x = opts.x ?? 0, y = opts.y ?? 60, z = opts.z ?? 0;
    const r = Math.max(10, opts.r ?? 100);
    const colorHex = opts.color ?? 0xffd24a;
    const life = Math.max(0.05, opts.life ?? 0.22);
    const T = fxTextures();

    const root = new THREE.Group();
    root.position.set(x, y, z);
    const glow = fxSprite(hot(colorHex, 0.2), r * 2, 0.85, RO.sprite);
    const burstMat = spriteMat(hot(colorHex, 0.72), 1, T.burst);
    const burst = new THREE.Sprite(burstMat);
    burst.scale.set(r * 2, r * 2, 1); burst.renderOrder = RO.burst;
    const core = fxSprite(0xffffff, r, 1, RO.coreSprite);
    const ballMat = fxMat(hot(colorHex, 0.42), 0.5);
    const ball = new THREE.Mesh(this._unit.sphere, ballMat);
    ball.renderOrder = RO.sprite;
    root.add(glow, burst, core, ball);
    this.root.add(root);

    this._burst(x, y, z, { count: 12, color: colorHex, speed: 230, up: 130, life: 0.34, size: 8, spread: 1, gravity: -140 });

    let age = 0;
    const spin0 = this._rng() * 0.8;
    const update = (dt, time) => {
      age += dt;
      const t = age / life;
      if (t >= 1) return false;
      const e = easeOutCubic(clamp(t / 0.7, 0, 1));
      const sGlow = r * (1.25 + 1.9 * e);
      glow.scale.set(sGlow, sGlow, 1);
      glow.material.opacity = 0.85 * Math.pow(1 - t, 1.4);
      const sBurst = r * (0.95 + 2.65 * e);
      burst.scale.set(sBurst, sBurst, 1);
      burstMat.opacity = Math.pow(1 - t, 1.5);
      burstMat.rotation = spin0 + t * 0.7;
      const sCore = r * (0.35 + 1.15 * e);
      core.scale.set(sCore, sCore, 1);
      core.material.opacity = Math.pow(1 - t, 1.8);
      ball.scale.setScalar(r * (0.16 + 0.66 * e));
      ballMat.opacity = 0.46 * Math.pow(1 - t, 2.0);
      return true;
    };
    this._active.push({ update, dispose: () => disposeTree(root) });
  }

  // -------------------------------------------------------------------------
  // zone — danger telegraph on the ground (circle / cone / line)
  // -------------------------------------------------------------------------
  zone(opts = {}) {
    if (this._disposed) return;
    const shape = opts.shape || 'circle';
    const x = opts.x ?? 0, z = opts.z ?? 0;
    const angle = opts.angle ?? 0;
    const color = opts.color ?? 0xff5136;
    const dur = Math.max(0.05, opts.dur ?? 0.8);
    const dims = {
      r: opts.r ?? (shape === 'cone' ? 220 : 120),
      arc: opts.arc ?? 1.2,
      len: opts.len ?? 340,
      width: opts.width ?? 150,
    };
    const tel = makeTelegraph(shape, dims, color, { fillOp: 0.2 });
    const root = new THREE.Group();
    root.position.set(x, 1.6, z);
    if (shape !== 'circle') root.rotation.y = angle;
    root.add(tel.group);
    this.root.add(root);

    const phase = this._rng() * TAU;
    let age = 0;
    const update = (dt, time) => {
      age += dt;
      const t = age / dur;
      if (t >= 1) return false;
      pulseTelegraph(tel, t, time, phase, { fillBase: 0.16, fillAmp: 0.10, fillUrgency: 0.22 });
      return true;
    };
    this._active.push({ update, dispose: () => disposeTree(root) });
  }

  // -------------------------------------------------------------------------
  // pillar — delayed enemy AOE: rotating-diamond danger circle → explosion
  // -------------------------------------------------------------------------
  pillar(opts = {}) {
    if (this._disposed) return;
    const x = opts.x ?? 0, z = opts.z ?? 0;
    const r = Math.max(16, opts.r ?? 95);
    const delay = Math.max(0.05, opts.delay ?? 0.85);
    const color = opts.color ?? 0xffb13b;
    const rng = this._rng;
    const warnColor = new THREE.Color(color).lerp(DANGER, 0.58);

    const root = new THREE.Group();
    root.position.set(x, 0, z);
    this.root.add(root);

    const warn = new THREE.Group();
    warn.position.y = 1.6;
    root.add(warn);
    const tel = makeTelegraph('circle', { r }, warnColor, { fillOp: 0.18 });
    warn.add(tel.group);

    // Rotating concentric diamonds
    const diaPos = [], diaIdx = [];
    const diaW = Math.max(3.2, r * 0.05);
    const outerA = r * 0.60, innerA = r * 0.31;
    appendRibbon(diaPos, diaIdx, [[0, outerA], [outerA, 0], [0, -outerA], [-outerA, 0]], diaW, true, 3.2);
    appendRibbon(diaPos, diaIdx, [[0, innerA], [innerA, 0], [0, -innerA], [-innerA, 0]], diaW * 0.66, true, 3.2);
    const diaGeo = buildGeometry(diaPos, diaIdx);
    const diaMat = fxMat(hot(warnColor, 0.58), 0.92);
    const diamond = new THREE.Mesh(diaGeo, diaMat);
    diamond.renderOrder = RO.prog;
    warn.add(diamond);

    const phase = rng() * TAU;
    let age = 0;
    let exploded = false;
    let expl = null;

    const update = (dt, time) => {
      age += dt;
      if (!exploded && age < delay) {
        const tw = clamp(age / delay, 0, 1);
        pulseTelegraph(tel, tw, time, phase, { pulseSpeed: 16, fillBase: 0.15, fillAmp: 0.11, fillUrgency: 0.26 });
        diamond.rotation.y = phase + tw * 2.0 + tw * tw * 7.5;
        const ds = 1 + 0.055 * Math.sin(time * 10 + phase);
        diamond.scale.set(ds, 1, ds);
        diaMat.opacity = 0.62 + 0.32 * (0.5 + 0.5 * Math.sin(time * 16 + phase + 1.1));
        return true;
      }
      if (!exploded) {
        exploded = true;
        warn.visible = false;
        expl = makeExplosion(this, r, color, rng);
        root.add(expl.grp);
        const ex = x, ez = z;
        this._burst(ex, 30, ez, { count: 28, color, speed: 380, up: 320, life: 0.5, size: 10, spread: 1, gravity: -760 });
      }
      const ageE = age - delay;
      if (ageE >= expl.DUR) return false;
      expl.step(ageE / expl.DUR, ageE, time);
      return true;
    };
    this._active.push({ update, dispose: () => disposeTree(root) });
  }

  // -------------------------------------------------------------------------
  // laser — sweeping boss beam: warning corridor → layered additive beam
  // -------------------------------------------------------------------------
  laser(opts = {}) {
    if (this._disposed) return;
    const x = opts.x ?? 0, z = opts.z ?? 0;
    const angle0 = opts.angle0 ?? 0;
    const angle1 = opts.angle1 ?? angle0;
    const dur = Math.max(0.12, opts.dur ?? 1.58);
    const activeFrom = clamp(opts.activeFrom ?? 0.26, 0.001, dur - 0.02);
    const activeDur = dur - activeFrom;
    const width = Math.max(14, opts.width ?? 122);
    const len = Math.max(80, opts.len ?? 1260);
    const colorHex = opts.color ?? 0xffd24a;
    const T = fxTextures();
    const U = this._unit;
    const rng = this._rng;
    const BEAM_Y = 58;
    const warnColor = new THREE.Color(colorHex).lerp(DANGER, 0.52);

    const root = new THREE.Group();
    root.position.set(x, 0, z);
    this.root.add(root);

    // --- charge phase: pulsing warning corridor at angle0 + growing origin glow
    const tel = makeTelegraph('line', { len, width: width * 1.04 }, warnColor, {
      fillOp: 0.12, borderW: clamp(width * 0.055, 5, 9), chevrons: 5,
    });
    const warn = new THREE.Group();
    warn.rotation.y = angle0; warn.position.y = 4;
    warn.add(tel.group);
    root.add(warn);
    const chargeGlow = fxSprite(hot(colorHex, 0.25), width, 0.5, RO.pillar);
    chargeGlow.position.set(0, 58, 0);
    root.add(chargeGlow);

    // --- firing phase
    const beam = new THREE.Group();
    beam.rotation.y = angle0; beam.visible = false;
    root.add(beam);

    const beamDefs = [
      // ground scorch line (stationary widths)
      { y: 5.0, w: 1.85, col: 0xff5a14, op: 0.85, ord: RO.scorch, pulse: 0, depthTest: true },
      { y: 6.2, w: 0.62, col: 0xffc257, op: 0.9, ord: RO.scorch + 1, pulse: 0, depthTest: true },
      // elevated layered beam: orange aura → gold body → white-hot core
      { y: BEAM_Y - 2, w: 2.7, col: 0xff8a26, op: 0.38, ord: RO.beamAura, pulse: 1, depthTest: true },
      { y: BEAM_Y, w: 1.5, col: colorHex, op: 0.98, ord: RO.beamBody, pulse: 1, depthTest: true },
      { y: BEAM_Y + 2, w: 0.55, col: 0xffffff, op: 1.0, ord: RO.beamCore, pulse: 0.8, depthTest: true },
    ];
    const beamLayers = [];
    for (let i = 0; i < beamDefs.length; i++) {
      const d = beamDefs[i];
      const mat = fxMat(d.col, d.op, { map: T.beam, depthTest: d.depthTest });
      const mesh = new THREE.Mesh(U.xz, mat);
      mesh.position.y = d.y;
      mesh.scale.set(width * d.w, 1, len);
      mesh.renderOrder = d.ord;
      beam.add(mesh);
      beamLayers.push({ mesh, mat, w: d.w, baseOp: d.op, pulse: d.pulse, phase: i * 1.7 });
    }

    // tilted energy fins crossing the beam axis (adds volume from above)
    const fins = [];
    const Hs = 340;
    for (let s = -1; s <= 1; s += 2) {
      const mat = fxMat(mix(colorHex, 0xff9a2e, 0.45), 0.4, { map: T.beam });
      const mesh = new THREE.Mesh(U.sheetYZ, mat);
      mesh.position.y = BEAM_Y;
      mesh.rotation.z = s * 0.62;
      mesh.scale.set(1, Hs, len);
      mesh.renderOrder = RO.fin;
      beam.add(mesh);
      fins.push({ mat, baseOp: 0.4 });
    }

    // tip glow
    const tipGlow = fxSprite(hot(colorHex, 0.6), width * 2.0, 0.92, RO.sprite);
    tipGlow.position.set(0, BEAM_Y + 4, len * 0.985);
    beam.add(tipGlow);

    // streaming sparks along beam
    const SP = 30;
    const sPos = new Float32Array(SP * 3);
    const sCol = new Float32Array(SP * 3);
    const sBaseX = new Float32Array(SP), sBaseY = new Float32Array(SP), sBaseZ = new Float32Array(SP);
    const sSpd = new Float32Array(SP), sPh = new Float32Array(SP), sAmp = new Float32Array(SP);
    const sparkCols = [[1, 0.94, 0.7], [1, 0.8, 0.42], [1, 1, 1]];
    for (let i = 0; i < SP; i++) {
      sBaseX[i] = (rng() - 0.5) * width * 0.8;
      sBaseY[i] = 10 + rng() * (BEAM_Y + 34);
      sBaseZ[i] = rng() * len * 0.97;
      sSpd[i] = 180 + rng() * 460;
      sPh[i] = rng() * TAU;
      sAmp[i] = 5 + rng() * 13;
      const c = sparkCols[i % 3];
      sCol[i * 3] = c[0]; sCol[i * 3 + 1] = c[1]; sCol[i * 3 + 2] = c[2];
      sPos[i * 3] = sBaseX[i]; sPos[i * 3 + 1] = sBaseY[i]; sPos[i * 3 + 2] = sBaseZ[i];
    }
    const spGeo = new THREE.BufferGeometry();
    spGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    spGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
    const spMat = new THREE.PointsMaterial({
      map: glowTexture(), color: 0xffffff, size: 34, sizeAttenuation: true,
      vertexColors: true, transparent: true, opacity: 1, blending: THREE.AdditiveBlending,
      depthWrite: false, depthTest: false, fog: false, toneMapped: false,
    });
    const sparks = new THREE.Points(spGeo, spMat);
    sparks.frustumCulled = false; sparks.renderOrder = RO.sparks;
    beam.add(sparks);

    // origin light pillar (fixed at muzzle, not rotating with sweep)
    const origin = new THREE.Group();
    origin.visible = false;
    root.add(origin);
    const pilOuterMatA = fxMat(hot(colorHex, 0.22), 0.75, { map: T.pillar, depthTest: false });
    const pilOuterMatB = fxMat(hot(colorHex, 0.22), 0.55, { map: T.pillar, depthTest: false });
    const pilCoreMat = fxMat(hot(colorHex, 0.85), 0.95, { map: T.pillar, depthTest: false });
    const pilA = new THREE.Mesh(U.pillarXY, pilOuterMatA);
    pilA.position.y = 4; pilA.renderOrder = RO.pillar;
    const pilB = new THREE.Mesh(U.pillarXY, pilOuterMatB);
    pilB.position.y = 4; pilB.rotation.y = 1.02; pilB.renderOrder = RO.pillar;
    const pilC = new THREE.Mesh(U.pillarXY, pilCoreMat);
    pilC.position.y = 4; pilC.renderOrder = RO.origin;
    origin.add(pilA, pilB, pilC);
    const originGlow = fxSprite(hot(colorHex, 0.35), width * 2.2, 0.55, RO.originCore);
    originGlow.position.set(0, BEAM_Y + 8, 0);
    const originCore = fxSprite(0xffffff, width, 0.72, RO.originCore + 0.5);
    originCore.position.set(0, BEAM_Y + 8, 0);
    origin.add(originGlow, originCore);

    const phase = rng() * TAU;
    let age = 0;
    let fired = false;
    const update = (dt, time) => {
      age += dt;
      if (age >= dur) return false;

      if (age < activeFrom) {
        const tw = clamp(age / activeFrom, 0, 1);
        pulseTelegraph(tel, tw * 0.92, time, phase, {
          fillBase: 0.11, fillAmp: 0.08, fillUrgency: 0.10, pulseSpeed: 15,
        });
        const cs = width * (0.7 + 1.1 * easeOutCubic(tw)) * (0.92 + 0.08 * Math.sin(time * 19));
        chargeGlow.scale.set(cs, cs, 1);
        chargeGlow.material.opacity = (0.52 + 0.34 * tw) * (0.72 + 0.28 * Math.sin(time * 17 + phase));
        return true;
      }

      if (!fired) {
        fired = true;
        warn.visible = false;
        chargeGlow.visible = false;
        beam.visible = true;
        origin.visible = true;
      }
      const ta = age - activeFrom;
      const u = clamp(ta / activeDur, 0, 1);
      beam.rotation.y = lerp(angle0, angle1, easeInOut(u));
      const ramp = clamp(ta / 0.045, 0, 1);
      const fade = u > 0.88 ? clamp((1 - u) / 0.12, 0, 1) : 1;
      const power = ramp * fade;
      const pulse = 1 + 0.05 * Math.sin(time * 46) + 0.028 * Math.sin(time * 93 + 1.1);

      for (let i = 0; i < beamLayers.length; i++) {
        const L = beamLayers[i];
        const flick = L.pulse > 0 ? 0.92 + 0.08 * Math.sin(time * 51 + L.phase) : 1;
        L.mat.opacity = L.baseOp * power * flick;
        if (L.pulse > 0) {
          const sx = width * L.w * (1 + (pulse - 1) * L.pulse);
          L.mesh.scale.set(sx, 1, len);
        }
      }
      fins[0].mat.opacity = fins[0].baseOp * power * (0.72 + 0.28 * Math.sin(time * 26 + 0.4));
      fins[1].mat.opacity = fins[1].baseOp * power * (0.72 + 0.28 * Math.sin(time * 26 + 1.9));

      const ts = width * 2.0 * (0.9 + 0.1 * Math.sin(time * 31)) * (0.7 + 0.3 * ramp);
      tipGlow.scale.set(ts, ts, 1);
      tipGlow.material.opacity = power * (0.85 + 0.15 * Math.sin(time * 28));

      // origin pillar + glow (kept tight so the boss silhouette + beam base stay readable)
      const grow = 0.35 + 0.65 * ramp;
      pilA.scale.set(width * 0.7 * grow, 300 * power, 1);
      pilB.scale.set(width * 0.7 * grow, 300 * power, 1);
      pilC.scale.set(width * 0.27 * grow, 242 * power, 1);
      pilOuterMatA.opacity = 0.48 * power;
      pilOuterMatB.opacity = 0.34 * power;
      pilCoreMat.opacity = 0.68 * power;
      const og = width * (1.25 + 0.75 * grow) * (0.95 + 0.05 * Math.sin(time * 23));
      originGlow.scale.set(og, og, 1);
      originGlow.material.opacity = 0.44 * power;
      const oc = width * (0.55 + 0.35 * grow) * (0.9 + 0.1 * Math.sin(time * 33 + 1));
      originCore.scale.set(oc, oc, 1);
      originCore.material.opacity = 0.58 * power;

      // streaming sparks
      const arr = spGeo.attributes.position.array;
      for (let i = 0; i < SP; i++) {
        const i3 = i * 3;
        arr[i3] = sBaseX[i] + Math.sin(time * 9 + sPh[i]) * sAmp[i];
        arr[i3 + 1] = sBaseY[i] + Math.sin(time * 14 + sPh[i] * 1.3) * sAmp[i] * 0.8;
        arr[i3 + 2] = 18 + ((sBaseZ[i] + ta * sSpd[i]) % (len * 0.96));
      }
      spGeo.attributes.position.needsUpdate = true;
      spMat.opacity = power;
      spMat.size = 32 + 5 * Math.sin(time * 37);
      return true;
    };
    this._active.push({ update, dispose: () => disposeTree(root) });
  }

  // -------------------------------------------------------------------------
  // update / dispose
  // -------------------------------------------------------------------------
  update(dt, time) {
    if (this._disposed) return;
    dt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    this._time = time !== undefined && Number.isFinite(time) ? time : this._time + dt;
    const now = this._time;
    const list = this._active;
    for (let i = list.length - 1; i >= 0; i--) {
      const fx = list[i];
      if (!fx.update(dt, now)) {
        fx.dispose();
        const last = list.pop();
        if (i < list.length) list[i] = last;
      }
    }
  }

  /** Debug/verification stats (not part of the required API). */
  stats() {
    let objects = 0, geometries = 0, materials = 0, sprites = 0, points = 0;
    this.root.traverse((o) => {
      objects++;
      if (o.geometry) geometries++;
      if (o.material) materials++;
      if (o.isSprite) sprites++;
      if (o.isPoints) points++;
    });
    return { active: this._active.length, rootChildren: this.root.children.length, objects, geometries, materials, sprites, points };
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    const list = this._active;
    for (let i = 0; i < list.length; i++) {
      try { list[i].dispose(); } catch (_) { /* noop */ }
    }
    list.length = 0;
    // Safety net: dispose any orphaned children still under root.
    for (let i = this.root.children.length - 1; i >= 0; i--) {
      const c = this.root.children[i];
      this.root.remove(c);
      c.traverse((o) => {
        if (o.geometry && !o.geometry.userData.sharedGeo) { try { o.geometry.dispose(); } catch (_) { /* noop */ } }
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) { try { m.dispose(); } catch (_) { /* noop */ } }
        }
      });
    }
    const U = this._unit;
    if (U) {
      if (U.xz) U.xz.dispose();
      if (U.sheetYZ) U.sheetYZ.dispose();
      if (U.pillarXY) U.pillarXY.dispose();
      if (U.plane) U.plane.dispose();
      if (U.sphere) U.sphere.dispose();
    }
    this._unit = null;
    if (this.root.parent) this.root.parent.remove(this.root);
    if (this.scene) this.scene.remove(this.root);
    this.particles = null;
    this.scene = null;
  }
}

// ---------------------------------------------------------------------------
// Shared unit geometries (per manager, flagged sharedGeo so effects never dispose them)
// ---------------------------------------------------------------------------
function makeUnitGeometries() {
  const mk = (pos, uv) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeBoundingSphere();
    g.userData.sharedGeo = true;
    return g;
  };
  const xz = mk(
    [-0.5, 0, 0, 0.5, 0, 0, 0.5, 0, 1, -0.5, 0, 1],
    [0, 0, 1, 0, 1, 1, 0, 1]
  );
  const sheetYZ = mk(
    [0, -0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1],
    [0, 0, 1, 0, 1, 1, 0, 1]
  );
  const pillarXY = mk(
    [-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0],
    [0, 0, 1, 0, 1, 1, 0, 1]
  );
  const plane = mk(
    [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0],
    [0, 0, 1, 0, 1, 1, 0, 1]
  );
  const sphere = new THREE.IcosahedronGeometry(1, 3);
  sphere.userData.sharedGeo = true;
  return { xz, sheetYZ, pillarXY, plane, sphere };
}
