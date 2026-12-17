// SATRIA AMUK 3D — OKNUM PERISAI (shielded corrupt official).
// Procedural toon grunt: huge burly official in dark suit, white shirt + tie,
// slick hair / black peci, sunglasses, gold watch + pinky ring, baton on the
// off arm and a massive golden riot shield (red "PROYEK" seal) on the lead arm.
//
// Convention: units = legacy data px, Y up, feet at local y=0, forward = +Z.
// Height ~85, width ~57. Shared cached geometry/materials across all clones.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  addOutline, toonGradient, blobShadow, basicMat, canvasTexture,
  clamp, lerp, damp, easeOutCubic, easeInOut, mulberry32, TAU,
} from './kit.js';

const INK = 0x1a0e0a;

// ---------------------------------------------------------------------------
// Variants (suit shade, tie color, hair vs peci, emblem tint)
// ---------------------------------------------------------------------------
const VARIANTS = [
  {
    key: 'v0', suit: '#2b2b36', suitHi: '#3e3c4c', suitD: '#1c1b24',
    shirt: '#f4f0e6', tie: '#ffd24a', tieD: '#d3931c', tieHi: '#fff0a8',
    skin: '#d19768', skinD: '#a1673f', skinHi: '#e6b588',
    peci: true, cap: '#16151d', capBand: '#f6b93b', pin: '#c8322b',
    hair: '#1b1922',
    shield: '#e2a523', shieldHi: '#ffd24a', shieldD: '#a97414',
    badgeRing: '#a97414', rim: '#858fa4', rivet: '#454c5d', stamp: '#c8322b',
  },
  {
    key: 'v1', suit: '#263149', suitHi: '#38476a', suitD: '#171f2e',
    shirt: '#f4f0e6', tie: '#f6b93b', tieD: '#c0861a', tieHi: '#ffe58a',
    skin: '#c78d5f', skinD: '#985f39', skinHi: '#e2ab7e',
    peci: false, cap: '#16151d', capBand: '#f6b93b', pin: '#c8322b',
    hair: '#13121a',
    shield: '#dfa225', shieldHi: '#ffd24a', shieldD: '#a26c13',
    badgeRing: '#a26c13', rim: '#97a1b5', rivet: '#454c5d', stamp: '#ae1f2a',
  },
  {
    key: 'v2', suit: '#3d3542', suitHi: '#56495c', suitD: '#251f28',
    shirt: '#f4f0e6', tie: '#c8322b', tieD: '#8f1d1c', tieHi: '#f2664f',
    skin: '#d7a072', skinD: '#a76f48', skinHi: '#eebf95',
    peci: true, cap: '#17161e', capBand: '#c8322b', pin: '#ffd24a',
    hair: '#1b1922',
    shield: '#e6aa26', shieldHi: '#ffd24a', shieldD: '#b07a16',
    badgeRing: '#b07a16', rim: '#858fa4', rivet: '#454c5d', stamp: '#dc4b25',
  },
];

// ---------------------------------------------------------------------------
// Geometry merge helpers (build-time only; everything cached afterwards)
// ---------------------------------------------------------------------------
const _col = new THREE.Color();

function piece(list, geo, color, pos, rot, scale) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  geo.dispose();
  const p = pos || [0, 0, 0];
  let q;
  if (rot && rot.isQuaternion) q = rot;
  else {
    const r = rot || [0, 0, 0];
    q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2]));
  }
  let sx = 1, sy = 1, sz = 1;
  if (Array.isArray(scale)) { sx = scale[0]; sy = scale[1]; sz = scale[2]; }
  else if (typeof scale === 'number') { sx = sy = sz = scale; }
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(p[0], p[1], p[2]), q, new THREE.Vector3(sx, sy, sz),
  );
  g.applyMatrix4(m);
  _col.set(color);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    col[i * 3] = _col.r; col[i * 3 + 1] = _col.g; col[i * 3 + 2] = _col.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  for (const k of Object.keys(g.attributes)) {
    if (k !== 'position' && k !== 'normal' && k !== 'uv' && k !== 'color') g.deleteAttribute(k);
  }
  list.push(g);
  return list;
}

function merge(list) {
  const geo = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  if (!geo) throw new Error('perisai3d: geometry merge failed');
  geo.computeBoundingSphere();
  return geo;
}

const UPV = new THREE.Vector3(0, 1, 0);

/** Capsule limb stretched between two points. */
function limbPiece(list, color, a, b, r, opts) {
  const o = opts || {};
  const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const dist = dir.length() || 1;
  dir.divideScalar(dist);
  const q = new THREE.Quaternion().setFromUnitVectors(UPV, dir);
  const len = Math.max(0.2, dist - r * 1.5);
  piece(list, new THREE.CapsuleGeometry(r, len, o.capSeg || 4, o.radSeg || 10), color,
    [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5], q, 1);
}

/** Round/cyl band (or cuff) aligned along a->b at fraction t. */
function bandPiece(list, geo, color, a, b, t, scale) {
  const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(UPV, dir);
  piece(list, geo, color,
    [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], q, scale);
}

// ---------------------------------------------------------------------------
// "PROYEK" stamp badge texture (cream/gold badge + red circular seal)
// ---------------------------------------------------------------------------
function arcText(ctx, text, cx, cy, r, a0, a1, font, bottom) {
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const n = text.length;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const ang = lerp(a0, a1, t);
    ctx.save();
    ctx.translate(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
    ctx.rotate(bottom ? ang - Math.PI / 2 : ang + Math.PI / 2);
    ctx.fillText(text[i], 0, 0);
    ctx.restore();
  }
}

function star(ctx, x, y, rOut, rIn, points) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? rOut : rIn;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function makeStampTexture(tint) {
  return canvasTexture(512, 512, (ctx) => {
    const S = 256;
    ctx.clearRect(0, 0, 512, 512);
    // cream / gold badge disc
    const bg = ctx.createRadialGradient(226, 214, 16, S, S, 252);
    bg.addColorStop(0, '#fdf7e6');
    bg.addColorStop(0.62, '#f4e8d2');
    bg.addColorStop(1, '#e2cda2');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(S, S, 250, 0, TAU); ctx.fill();
    // embossed gold rings
    ctx.strokeStyle = '#8a5a10'; ctx.lineWidth = 22;
    ctx.beginPath(); ctx.arc(S, S, 234, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#f6b93b'; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.arc(S, S, 234, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#ffe58a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(S, S, 243, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#8a5a10'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(S, S, 219, 0, TAU); ctx.stroke();

    // red circular rubber-stamp seal
    ctx.save();
    ctx.translate(S, S);
    ctx.rotate(-0.13);
    ctx.globalAlpha = 0.94;
    ctx.strokeStyle = tint; ctx.fillStyle = tint;
    ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(0, 0, 180, 0, TAU); ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(0, 0, 161, 0, TAU); ctx.stroke();
    // circular lettering
    arcText(ctx, 'OKNUM PERISAI', 0, 0, 137, -Math.PI / 2 - 0.74, -Math.PI / 2 + 0.74,
      '700 25px "Arial Black", "Helvetica Neue", Arial, sans-serif', false);
    arcText(ctx, 'TANDA SAH • RAHASIA', 0, 0, 143, Math.PI / 2 + 0.80, Math.PI / 2 - 0.80,
      '700 22px "Arial Black", "Helvetica Neue", Arial, sans-serif', true);
    // center PROYEK banner
    ctx.fillRect(-98, -66, 196, 9);
    ctx.fillRect(-98, 57, 196, 9);
    ctx.save();
    ctx.scale(0.60, 1);
    ctx.font = '900 92px "Arial Black", Impact, "Helvetica Neue", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('PROYEK', 0, 3);
    ctx.restore();
    star(ctx, 0, -88, 12, 5, 5);
    star(ctx, 0, 86, 12, 5, 5);
    // rubber-stamp distress: scratches + speckles + uneven ink
    const rnd = mulberry32(1337);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#f4e8d2';
    for (let i = 0; i < 34; i++) {
      const a = rnd() * TAU, rr = 20 + rnd() * 150;
      ctx.globalAlpha = 0.25 + rnd() * 0.45;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * rr, Math.sin(a) * rr, 1.5 + rnd() * 3.5, 0.8 + rnd() * 1.6, rnd() * Math.PI, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 0.5;
    for (const [x, y, w, h, rot] of [[-120, -38, 150, 5, -0.06], [30, 96, 120, 4, 0.04], [-40, -128, 90, 4, 0.1], [70, -8, 60, 5, -0.04]]) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillRect(0, 0, w, h); ctx.restore();
    }
    ctx.restore();

    // subtle cream highlight sweep over the badge rim
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#fffaf0'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(S, S, 227, Math.PI * 1.06, Math.PI * 1.34); ctx.stroke();
    ctx.globalAlpha = 1;
  });
}

// ---------------------------------------------------------------------------
// Shield rounded-rect shapes (extruded once, cached)
// ---------------------------------------------------------------------------
function rectPath(Ctor, w, h, rt, rb, cw) {
  const s = new Ctor();
  const hw = w / 2, hh = h / 2, b = -hh + rb, t = hh - rt;
  if (!cw) {
    s.moveTo(-hw + rb, -hh);
    s.lineTo(hw - rb, -hh);
    s.quadraticCurveTo(hw, -hh, hw, b);
    s.lineTo(hw, t);
    s.quadraticCurveTo(hw, hh, hw - rt, hh);
    s.lineTo(-hw + rt, hh);
    s.quadraticCurveTo(-hw, hh, -hw, t);
    s.lineTo(-hw, b);
    s.quadraticCurveTo(-hw, -hh, -hw + rb, -hh);
  } else {
    s.moveTo(-hw + rb, -hh);
    s.quadraticCurveTo(-hw, -hh, -hw, b);
    s.lineTo(-hw, t);
    s.quadraticCurveTo(-hw, hh, -hw + rt, hh);
    s.lineTo(hw - rt, hh);
    s.quadraticCurveTo(hw, hh, hw, t);
    s.lineTo(hw, b);
    s.quadraticCurveTo(hw, -hh, hw - rb, -hh);
    s.closePath();
  }
  return s;
}

function extrudeCentered(shape, depth, bevelT, bevelS, z) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, steps: 1, curveSegments: 5,
    bevelEnabled: bevelT > 0, bevelThickness: bevelT, bevelSize: bevelS, bevelSegments: 2,
  });
  g.translate(0, 0, -depth / 2 + (z || 0));
  return g;
}

// ---------------------------------------------------------------------------
// Part builders (local coordinates documented per cluster)
// ---------------------------------------------------------------------------

// Torso cluster — local origin = waist pivot (world y=38 when stance is neutral).
function buildTorsoGeo(p) {
  const L = [];
  // jacket barrel + upper chest + belly bulge
  piece(L, new THREE.CylinderGeometry(20.0, 21.6, 28, 14, 1), p.suit, [0, 15, 0], null, [1, 1, 0.74]);
  piece(L, new THREE.SphereGeometry(14, 14, 10), p.suit, [0, 22.0, 1.0], null, [1.38, 0.82, 0.88]);
  piece(L, new THREE.SphereGeometry(13, 14, 10), p.suit, [0, 8.2, 7.0], null, [1.32, 0.92, 0.86]);
  // broad shoulders
  for (const s of [-1, 1]) {
    piece(L, new THREE.SphereGeometry(8.4, 12, 9), p.suitHi, [s * 18.8, 24.8, 0.4], null, [1.18, 0.88, 1.0]);
  }
  // white shirt front + collar tips
  piece(L, new THREE.BoxGeometry(12.6, 15.5, 2.2), p.shirt, [0, 22.2, 16.2], [-0.10, 0, 0]);
  piece(L, new THREE.BoxGeometry(4.8, 3.4, 2.2), p.shirt, [-4.5, 28.1, 16.1], [-0.18, 0.10, -0.62]);
  piece(L, new THREE.BoxGeometry(4.8, 3.4, 2.2), p.shirt, [4.5, 28.1, 16.1], [-0.18, -0.10, 0.62]);
  // lapels
  piece(L, new THREE.BoxGeometry(5.8, 17.2, 2.6), p.suitHi, [-9.6, 21.8, 16.9], [-0.10, 0, -0.30]);
  piece(L, new THREE.BoxGeometry(5.8, 17.2, 2.6), p.suitHi, [9.6, 21.8, 16.9], [-0.10, 0, 0.30]);
  // gold tie: blade + darker tip + highlight + knot
  piece(L, new THREE.BoxGeometry(4.4, 13.2, 2.0), p.tie, [0, 18.9, 18.3], [-0.10, 0, 0]);
  piece(L, new THREE.BoxGeometry(4.6, 2.4, 2.1), p.tieD, [0, 13.6, 17.85], [-0.10, 0, 0]);
  piece(L, new THREE.BoxGeometry(1.0, 10.4, 0.5), p.tieHi, [-1.05, 19.2, 19.55], [-0.10, 0, 0]);
  piece(L, new THREE.BoxGeometry(5.4, 4.6, 2.6), p.tie, [0, 27.4, 18.0], [-0.10, 0, 0]);
  // gold buttons
  piece(L, new THREE.SphereGeometry(1.5, 10, 8), '#e9b43a', [0.7, 10.6, 18.3], null, [1, 1, 0.6]);
  piece(L, new THREE.SphereGeometry(1.5, 10, 8), '#e9b43a', [0.7, 5.8, 18.2], null, [1, 1, 0.6]);
  // lapel pin
  piece(L, new THREE.SphereGeometry(1.55, 10, 8), p.pin, [-10.4, 24.5, 18.2], null, [1, 1, 0.55]);
  return merge(L);
}

// Hips cluster — root coordinates.
function buildHipsGeo(p) {
  const L = [];
  piece(L, new THREE.BoxGeometry(33, 15, 22), p.suitD, [0, 32, 0]);
  piece(L, new THREE.CylinderGeometry(20.6, 23.0, 11, 14, 1), p.suit, [0, 36.2, 0.3], null, [1, 1, 0.78]);
  return merge(L);
}

// Head cluster — local origin = neck base (torso local (0, 28, 2.2)).
function buildHeadGeo(p) {
  const L = [];
  piece(L, new THREE.CylinderGeometry(6.0, 6.9, 8.5, 10), p.skinD, [0, 1.0, 0]);
  // cranium + heavy jowl
  piece(L, new THREE.SphereGeometry(8.6, 16, 12), p.skin, [0, 8.6, 0.8], null, [1.07, 1.0, 0.97]);
  piece(L, new THREE.SphereGeometry(7.0, 14, 10), p.skin, [0, 4.6, 2.6], null, [1.28, 0.66, 0.92]);
  // ears
  piece(L, new THREE.SphereGeometry(2.1, 8, 6), p.skin, [-9.1, 8.8, 0.6], null, [0.65, 1.15, 0.85]);
  piece(L, new THREE.SphereGeometry(2.1, 8, 6), p.skin, [9.1, 8.8, 0.6], null, [0.65, 1.15, 0.85]);
  // nose + jowl highlight
  piece(L, new THREE.BoxGeometry(2.8, 3.5, 3.2), '#cf8d61', [0, 8.1, 9.6], [0.15, 0, 0]);
  piece(L, new THREE.SphereGeometry(2.6, 8, 6), p.skinHi, [0, 5.9, 8.7], null, [1.4, 0.8, 0.7]);
  // mouth (scowl) + gold tooth peeking from under the moustache
  piece(L, new THREE.BoxGeometry(4.6, 1.15, 1.0), '#6c2a22', [0, 3.6, 9.55]);
  piece(L, new THREE.BoxGeometry(1.5, 1.4, 1.0), p.tie, [2.1, 4.25, 9.9], [0, 0, -0.06]);
  // handlebar moustache
  piece(L, new THREE.BoxGeometry(5.2, 2.0, 1.9), p.hair, [-2.9, 5.35, 9.55], [0, 0, 0.26]);
  piece(L, new THREE.BoxGeometry(5.2, 2.0, 1.9), p.hair, [2.9, 5.35, 9.55], [0, 0, -0.26]);
  // sunglasses: wrap-around lenses, temple arms, gold brow bar, glints
  piece(L, new THREE.BoxGeometry(15.2, 3.9, 2.8), '#0e0e15', [0, 10.7, 8.9]);
  piece(L, new THREE.BoxGeometry(1.3, 1.5, 6.4), '#0e0e15', [-7.9, 10.9, 5.6]);
  piece(L, new THREE.BoxGeometry(1.3, 1.5, 6.4), '#0e0e15', [7.9, 10.9, 5.6]);
  piece(L, new THREE.BoxGeometry(16.0, 1.05, 3.0), p.tie, [0, 12.7, 8.9]);
  piece(L, new THREE.BoxGeometry(1.5, 3.1, 0.4), '#fff6dc', [-4.4, 10.8, 10.35], [0, 0, -0.5]);
  piece(L, new THREE.BoxGeometry(1.2, 2.8, 0.4), '#fff6dc', [3.6, 10.7, 10.35], [0, 0, -0.5]);
  // headgear
  if (p.peci) {
    // black peci cap with gold/red band and front emblem
    piece(L, new THREE.CylinderGeometry(9.5, 9.05, 6.0, 16, 1), p.cap, [0, 15.6, 0.4], null, [1.08, 1, 1.03]);
    piece(L, new THREE.CylinderGeometry(9.35, 9.25, 1.5, 16, 1), p.capBand, [0, 13.15, 0.4], null, [1.085, 1, 1.045]);
    piece(L, new THREE.BoxGeometry(3.2, 2.4, 1.2), p.capBand, [0, 15.9, 9.5]);
    piece(L, new THREE.SphereGeometry(1.5, 8, 6), '#fff0a8', [0, 15.9, 10.1], null, [1, 1, 0.5]);
  } else {
    // slicked-back hair + pompadour quiff
    piece(L, new THREE.SphereGeometry(9.25, 16, 10), p.hair, [0, 12.9, 0.4], null, [1.09, 0.80, 1.04]);
    piece(L, new THREE.SphereGeometry(4.7, 12, 8), p.hair, [0, 15.9, 5.2], [0.4, 0, 0], [1.45, 0.85, 1.05]);
    piece(L, new THREE.SphereGeometry(3.4, 10, 8), p.hair, [-5.0, 14.4, 5.0], [0.2, 0, 0.35], [1.1, 0.8, 1.0]);
    piece(L, new THREE.BoxGeometry(1.6, 4.6, 3.0), p.hair, [-8.95, 9.9, 3.0]);
    piece(L, new THREE.BoxGeometry(1.6, 4.6, 3.0), p.hair, [8.95, 9.9, 3.0]);
    // gold pinky-style ear stud
    piece(L, new THREE.SphereGeometry(1.3, 8, 6), p.tie, [-9.9, 8.0, 1.6], null, [0.8, 1, 1]);
  }
  return merge(L);
}

// Baton arm (off arm, -X side). Local origin = shoulder (torso local (-23.5, 23.5, 1.5)).
function buildArmRGeo(p) {
  const L = [];
  const sh = [0, -1.0, 0.5];
  const el = [-4.6, -18.6, 1.8];
  const hand = [-5.8, -14.6, 17.2];
  limbPiece(L, p.suit, sh, el, 6.5, { radSeg: 10 });
  limbPiece(L, p.suit, el, hand, 5.7, { radSeg: 10 });
  // red armband with gold stripe
  bandPiece(L, new THREE.CylinderGeometry(6.98, 7.08, 3.5, 12), '#c8322b', sh, el, 0.42);
  bandPiece(L, new THREE.CylinderGeometry(7.16, 7.16, 0.9, 12), '#ffd24a', sh, el, 0.42);
  // gold wristwatch: chunky bracelet + gold case with cream dial
  const wq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(hand[0] - el[0], hand[1] - el[1], hand[2] - el[2]).normalize());
  const wx = lerp(el[0], hand[0], 0.64), wy = lerp(el[1], hand[1], 0.64), wz = lerp(el[2], hand[2], 0.64);
  piece(L, new THREE.TorusGeometry(5.95, 1.4, 7, 14), '#f6b93b', [wx, wy, wz], wq);
  piece(L, new THREE.BoxGeometry(4.4, 3.2, 2.8), '#ffd24a', [wx, wy + 5.75, wz + 0.3], [0.35, 0, 0]);
  piece(L, new THREE.BoxGeometry(2.7, 2.0, 3.1), '#fff3d0', [wx, wy + 6.05, wz + 0.45], [0.35, 0, 0]);
  // shirt cuff + fist
  bandPiece(L, new THREE.CylinderGeometry(5.95, 6.05, 2.6, 10), p.shirt, el, hand, 0.80);
  piece(L, new THREE.SphereGeometry(5.35, 12, 9), p.skin, hand, null, [1.02, 1.0, 1.1]);
  piece(L, new THREE.SphereGeometry(3.8, 8, 6), p.skinHi, [hand[0] + 0.6, hand[1] + 1.8, hand[2] + 3.4], null, [1.1, 0.9, 0.7]);
  // gold pinky ring on the outside of the fist
  piece(L, new THREE.TorusGeometry(2.15, 0.95, 6, 12), '#ffd24a',
    [hand[0] - 4.9, hand[1] - 2.5, hand[2] + 1.6], [0.4, 0.95, 0.25]);
  // baton: dark wood shaft + gold caps/pommel, tilted up-forward
  const bq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.40, 0, 0.18));
  const bdir = new THREE.Vector3(0, 1, 0).applyQuaternion(bq);
  const bc = [hand[0] + bdir.x * 4.0, hand[1] + bdir.y * 4.0, hand[2] + bdir.z * 4.0];
  piece(L, new THREE.CylinderGeometry(2.05, 1.8, 30, 10), '#3c2b25', bc, bq);
  piece(L, new THREE.CylinderGeometry(2.35, 2.35, 2.8, 10), p.tie,
    [bc[0] + bdir.x * 13.6, bc[1] + bdir.y * 13.6, bc[2] + bdir.z * 13.6], bq);
  piece(L, new THREE.CylinderGeometry(2.35, 2.2, 2.6, 10), p.tie,
    [bc[0] - bdir.x * 13.6, bc[1] - bdir.y * 13.6, bc[2] - bdir.z * 13.6], bq);
  piece(L, new THREE.SphereGeometry(2.7, 10, 8), '#ffd24a',
    [bc[0] - bdir.x * 15.6, bc[1] - bdir.y * 15.6, bc[2] - bdir.z * 15.6], null, 1);
  return merge(L);
}

// Shield arm (leading arm, +X side). Local origin = shoulder (torso local (23.5, 23.5, 2.0)).
function buildArmLGeo(p) {
  const L = [];
  const sh = [0, -1.0, 0.5];
  const el = [-4.2, -9.8, 10.5];
  const hand = [-9.6, -10.6, 25.0];
  limbPiece(L, p.suit, sh, el, 6.6, { radSeg: 10 });
  limbPiece(L, p.suit, el, hand, 5.9, { radSeg: 10 });
  bandPiece(L, new THREE.CylinderGeometry(6.1, 6.2, 2.6, 10), p.shirt, el, hand, 0.82);
  // fist behind shield
  piece(L, new THREE.SphereGeometry(5.5, 12, 9), p.skin, hand, null, [1.0, 1.05, 1.05]);
  // gold cufflink on the shirt cuff (peeks past the shield edge)
  const cwx = lerp(el[0], hand[0], 0.84), cwy = lerp(el[1], hand[1], 0.84), cwz = lerp(el[2], hand[2], 0.84);
  piece(L, new THREE.SphereGeometry(1.45, 8, 6), '#ffd24a', [cwx, cwy + 5.9, cwz - 0.4], null, [1, 1, 0.7]);
  return merge(L);
}

// Leg cluster — local origin = hip pivot (root (±9.8, 33, 0)).
function buildLegGeo(p) {
  const L = [];
  limbPiece(L, p.suit, [0, -0.5, 0], [0.6, -22.2, 0.3], 8.2, { radSeg: 10 });
  // trouser crease highlight
  piece(L, new THREE.BoxGeometry(1.3, 15.5, 1.0), p.suitHi, [0.3, -13.2, 7.85], [-0.06, 0, 0]);
  // polished shoe: main body + rounded toe + highlight
  piece(L, new THREE.BoxGeometry(14.0, 6.0, 19.8), '#15131b', [0.9, -30.0, 4.4]);
  piece(L, new THREE.SphereGeometry(5.8, 12, 8), '#15131b', [0.9, -30.05, 11.6], null, [1.2, 0.52, 1.0]);
  piece(L, new THREE.BoxGeometry(7.8, 1.3, 5.6), '#4c4558', [0.9, -27.1, 8.4], [0.12, 0, 0]);
  return merge(L);
}

// Golden riot shield cluster (local origin = shield centre, front = +Z).
function buildShieldGeo(p) {
  const L = [];
  // deep-gold bevelled slab (36.6 x 53.6 outer)
  piece(L, extrudeCentered(rectPath(THREE.Shape, 34, 51, 11, 6.5, false), 2.6, 1.0, 1.3), p.shield, null, null, null);
  // steel rim frame (ring)
  const outer = rectPath(THREE.Shape, 35.4, 52.4, 11.6, 7.1, false);
  outer.holes.push(rectPath(THREE.Path, 29.8, 46.4, 8.9, 4.4, true));
  piece(L, extrudeCentered(outer, 3.6, 0.85, 0.6), p.rim, null, null, null);
  // bright-gold raised inner panel
  piece(L, extrudeCentered(rectPath(THREE.Shape, 25.6, 42.6, 6.6, 3.4, false), 1.1, 0.55, 0.55, 3.05), p.shieldHi, null, null, null);
  // top & bottom embossed bars
  piece(L, new THREE.BoxGeometry(11.0, 1.9, 1.5), p.shieldD, [0, 16.6, 4.25]);
  piece(L, new THREE.BoxGeometry(11.0, 1.9, 1.5), p.shieldD, [0, -16.4, 4.25]);
  // rivets around inner panel
  const rivets = [
    [-10.6, 18.4], [10.6, 18.4], [-10.6, -18.4], [10.6, -18.4],
    [-11.9, 8.6], [11.9, 8.6], [-11.9, -4.8], [11.9, -4.8],
    [-3.1, 20.3], [3.1, 20.3], [-3.1, -20.3], [3.1, -20.3],
  ];
  for (const [rx, ry] of rivets) {
    piece(L, new THREE.SphereGeometry(1.2, 8, 6), p.rivet, [rx, ry, 4.35], null, [1, 1, 0.7]);
  }
  // badge base disc
  piece(L, new THREE.CylinderGeometry(11.9, 12.1, 1.7, 26), p.badgeRing, [0, 2.0, 4.75], [Math.PI / 2, 0, 0]);
  return merge(L);
}

// ---------------------------------------------------------------------------
// Shared caches (per variant pack: geometries, stamp texture/material)
// ---------------------------------------------------------------------------
const PACKS = [null, null, null];
let _vcMat = null;
let _stampGeo = null;

function getVcMat() {
  if (!_vcMat) {
    _vcMat = new THREE.MeshToonMaterial({
      color: 0xffffff, vertexColors: true, gradientMap: toonGradient(),
    });
    _vcMat.name = 'perisai3d_vc';
  }
  return _vcMat;
}

function getStampGeo() {
  if (!_stampGeo) _stampGeo = new THREE.CircleGeometry(10.25, 30);
  return _stampGeo;
}

function getPack(vi) {
  let pack = PACKS[vi];
  if (pack) return pack;
  const p = VARIANTS[vi];
  const stampTex = makeStampTexture(p.stamp);
  pack = {
    torsoGeo: buildTorsoGeo(p),
    hipsGeo: buildHipsGeo(p),
    headGeo: buildHeadGeo(p),
    armRGeo: buildArmRGeo(p),
    armLGeo: buildArmLGeo(p),
    legGeo: buildLegGeo(p),
    shieldGeo: buildShieldGeo(p),
    stampMat: basicMat(0xffffff, { map: stampTex, alphaTest: 0.5 }),
    mat: getVcMat(),
  };
  pack.stampMat.name = 'perisai3d_stamp_' + p.key;
  pack.torsoGeo.userData = { sharedGeometry: true };
  PACKS[vi] = pack;
  return pack;
}

// ---------------------------------------------------------------------------
// Rig factory
// ---------------------------------------------------------------------------
export function createPerisai3D(variant = 0, opts = {}) {
  const vi = Math.max(0, Math.min(2, Math.floor(Number(variant) || 0)));
  const pack = getPack(vi);
  const useOutline = opts.lod !== 'low';
  const mat = pack.mat;

  const group = new THREE.Group();
  group.name = 'perisai3d_' + VARIANTS[vi].key;

  // own ground shadow (never moves with the rig; scaled on spawn)
  const SH_RX = 34, SH_RZ = 14;
  const shadow = blobShadow(SH_RX, SH_RZ, 0.34, 0.7);
  shadow.name = 'perisai_shadow';
  group.add(shadow);

  const rig = new THREE.Group();
  rig.name = 'perisai_rig';
  group.add(rig);

  const mkMesh = (geo, material, name) => {
    const m = new THREE.Mesh(geo, material);
    m.name = name;
    m.userData.sharedGeometry = true;
    m.userData.sharedMaterial = true;
    return m;
  };
  const outline = (mesh, scale) => {
    const o = addOutline(mesh, scale, INK);
    o.userData.sharedGeometry = true;
    o.userData.sharedMaterial = true;
    return o;
  };

  // hips
  const hips = mkMesh(pack.hipsGeo, mat, 'hips');
  rig.add(hips);

  // legs
  const legL = new THREE.Group(); legL.name = 'legL';
  legL.position.set(9.8, 33, 0);
  const legLMesh = mkMesh(pack.legGeo, mat, 'legL_mesh');
  legL.add(legLMesh);
  rig.add(legL);
  const legR = new THREE.Group(); legR.name = 'legR';
  legR.position.set(-9.8, 33, 0);
  const legRMesh = mkMesh(pack.legGeo, mat, 'legR_mesh');
  legR.add(legRMesh);
  rig.add(legR);

  // torso pivot
  const torso = new THREE.Group(); torso.name = 'torsoPivot';
  torso.position.set(0, 38, 0);
  rig.add(torso);
  const torsoMesh = mkMesh(pack.torsoGeo, mat, 'torso');
  torso.add(torsoMesh);
  if (useOutline) outline(torsoMesh, [1.05, 1.045, 1.055]);

  // head
  const head = new THREE.Group(); head.name = 'headPivot';
  head.position.set(0, 28, 2.2);
  torso.add(head);
  const headMesh = mkMesh(pack.headGeo, mat, 'head');
  head.add(headMesh);
  if (useOutline) outline(headMesh, [1.065, 1.05, 1.065]);

  // baton arm (off arm, -X)
  const armR = new THREE.Group(); armR.name = 'armR';
  armR.position.set(-23.5, 23.5, 1.5);
  torso.add(armR);
  const armRMesh = mkMesh(pack.armRGeo, mat, 'armR_mesh');
  armR.add(armRMesh);

  // shield arm (leading arm, +X)
  const armL = new THREE.Group(); armL.name = 'armL';
  armL.position.set(23.5, 23.5, 2.0);
  torso.add(armL);
  const armLMesh = mkMesh(pack.armLGeo, mat, 'armL_mesh');
  armL.add(armLMesh);

  // shield (independent pivot so the bash / drop reads big while torso leans)
  const shield = new THREE.Group(); shield.name = 'shieldPivot';
  torso.add(shield);
  const shieldMesh = mkMesh(pack.shieldGeo, mat, 'shield');
  shield.add(shieldMesh);
  if (useOutline) outline(shieldMesh, [1.045, 1.035, 1.26]);
  const stamp = new THREE.Mesh(getStampGeo(), pack.stampMat);
  stamp.name = 'shield_stamp';
  stamp.position.set(0, 2.0, 5.74);
  stamp.userData.sharedGeometry = true;
  stamp.userData.sharedMaterial = true;
  shield.add(stamp);

  // ---- animation state (no allocations inside update) ----------------------
  const S = {
    rootY: 0, rootZ: 0, rootRX: 0, rootRZ: 0, rootSX: 1, rootSY: 1,
    torX: 0.035, torY: 0, torZ: 0, torSY: 1,
    headX: -0.02, headY: 0, headZ: 0,
    legLX: 0, legLZ: 0.06, legRX: 0, legRZ: -0.06,
    armRX: -0.10, armRZ: 0.06, armLX: 0, armLZ: 0,
    shX: 24, shY: 12.5, shZ: 29.5, shRX: 0.05, shRY: 0.20, shRZ: -0.06, shS: 1,
    shadowS: 1,
  };
  let walkPhase = 0.9 + vi * 1.35;

  function update(e, time, dt) {
    const anim = (e && e.anim) || 'idle';
    const at = e && typeof e.animT === 'number' ? e.animT : 0;
    let d = dt === undefined ? 1 / 60 : +dt;
    if (!(d > 0)) d = 0; else if (d > 0.05) d = 0.05;
    const tm = typeof time === 'number' ? time : 0;

    if (anim === 'walk') walkPhase += d * 4.3;

    // ---- defaults: idle, heavy breathing, shield held ready ----
    const br = Math.sin(tm * 1.9);
    const scan = Math.sin(tm * 0.62);
    let tRootY = br * 0.45, tRootZ = 0, tRootRX = 0, tRootRZ = 0, tRootSX = 1, tRootSY = 1;
    let tTorX = 0.035 + br * 0.022, tTorY = 0, tTorZ = 0, tTorSY = 1 + br * 0.013;
    let tHeadX = -0.028 - br * 0.015, tHeadY = scan * 0.11, tHeadZ = Math.sin(tm * 0.9 + 1.0) * 0.028;
    let tLegLX = 0, tLegLZ = 0.06, tLegRX = 0, tLegRZ = -0.06;
    let tArmRX = -0.10 + br * 0.045, tArmRZ = 0.06 + br * 0.02;
    let tArmLX = 0.02 + br * 0.014, tArmLZ = 0;
    let tShX = 24 + scan * 0.35, tShY = 12.5 + br * 0.65, tShZ = 29.5;
    let tShRX = 0.05 + br * 0.012, tShRY = 0.20 + scan * 0.024, tShRZ = -0.06 + br * 0.016;
    let tShS = 1;
    let tShadow = 1;

    if (anim === 'walk') {
      const ph = walkPhase;
      const sw = Math.sin(ph);
      const cw = Math.cos(ph);
      const step = Math.abs(cw);
      tLegLX = -sw * 0.50; tLegRX = sw * 0.50;
      tLegLZ = 0.06; tLegRZ = -0.06;
      tRootY = 0.3 - step * 2.15 + br * 0.3;
      tRootZ = 0.5 - step * 0.4;
      tRootRZ = sw * 0.05;
      tTorX = 0.095 + step * 0.015; tTorY = sw * 0.10; tTorZ = -sw * 0.075; tTorSY = 1 - step * 0.008;
      tHeadX = 0.01; tHeadY = -sw * 0.085; tHeadZ = sw * 0.03;
      tArmRX = -0.18 + sw * 0.36; tArmRZ = 0.11;
      tArmLX = sw * 0.05; tArmLZ = 0;
      tShX = 24 - sw * 1.6; tShY = 12.5 + step * 1.3; tShZ = 29.5 - step * 0.8;
      tShRX = 0.05 + step * 0.03; tShRY = 0.20 - sw * 0.05; tShRZ = -0.06 + sw * 0.032;
      tShS = 1;
    } else if (anim === 'windup') {
      const p = clamp(at, 0, 1);
      const u = easeOutCubic(p);
      const tr = Math.sin(tm * 26) * 0.009 * u;
      tRootZ = -5.5 * u; tRootY = -1.7 * u; tRootRX = -0.055 * u;
      tTorX = 0.035 - 0.205 * u; tTorY = -0.10 * u; tTorZ = -0.055 * u; tTorSY = 1 - 0.02 * u;
      tHeadX = 0.06 * u; tHeadY = 0.09 * u; tHeadZ = -0.06 * u;
      tLegLX = -0.20 * u; tLegLZ = 0.09; tLegRX = 0.27 * u; tLegRZ = -0.08;
      tArmRX = -0.10 + 0.54 * u; tArmRZ = 0.06 + 0.30 * u;
      tArmLX = 0.02 + 0.58 * u; tArmLZ = -0.10 * u;
      tShX = 24 - 7.5 * u; tShY = 12.5 + 2.8 * u; tShZ = 29.5 - 5.8 * u;
      tShRX = 0.05 + 0.16 * u; tShRY = 0.20 + 0.16 * u; tShRZ = -0.06 - 0.21 * u + tr;
      tShS = 1 - 0.03 * u;
    } else if (anim === 'attack') {
      const p = clamp(at, 0, 1);
      const hitK = easeOutCubic(clamp(p / 0.28, 0, 1));
      const settle = p > 0.62 ? easeInOut((p - 0.62) / 0.38) : 0;
      const a = hitK * (1 - 0.14 * settle);
      tRootZ = 13.5 * a; tRootY = -2.6 * a; tRootRX = 0.05 * a;
      tTorX = 0.035 + 0.18 * a; tTorY = -0.10 * a; tTorZ = 0.05 * a; tTorSY = 1 + 0.02 * a;
      tHeadX = -0.028 - 0.075 * a; tHeadY = 0.05 * a; tHeadZ = 0.035 * a;
      tLegLX = -0.46 * a; tLegLZ = 0.11; tLegRX = 0.42 * a; tLegRZ = -0.07;
      tArmRX = -0.10 + 0.74 * a; tArmRZ = 0.06 + 0.40 * a;
      tArmLX = 0.02 - 0.19 * a; tArmLZ = -0.06 * a;
      tShX = 24 - 5.5 * a; tShY = 12.5 - 0.5 * a; tShZ = 29.5 + 11.0 * a;
      tShRX = 0.05 - 0.13 * a; tShRY = 0.20 - 0.17 * a; tShRZ = -0.06 + 0.09 * a;
      tShS = 1 + 0.055 * a;
    } else if (anim === 'hit') {
      const dcy = Math.pow(1 - clamp(at, 0, 1), 1.5);
      tRootZ = -4.8 * dcy; tRootY = 0.9 * dcy; tRootRZ = -0.045 * dcy;
      tTorX = 0.035 - 0.15 * dcy; tTorY = 0.06 * dcy; tTorZ = 0.07 * dcy;
      tHeadX = -0.028 - 0.17 * dcy; tHeadY = 0.08 * dcy; tHeadZ = 0.11 * dcy;
      tLegLX = 0.12 * dcy; tLegLZ = 0.09; tLegRX = -0.14 * dcy; tLegRZ = -0.09;
      tArmRX = -0.10 + 0.30 * dcy; tArmRZ = 0.06 + 0.36 * dcy;
      tArmLX = 0.02 + 0.08 * dcy; tArmLZ = -0.05 * dcy;
      tShX = 24 - 1.2 * dcy; tShY = 12.5 + 0.5 * dcy; tShZ = 29.5 + 0.6 * dcy;
      tShRX = 0.05 - 0.05 * dcy; tShRY = 0.20 + 0.07 * dcy; tShRZ = -0.06 - 0.07 * dcy;
      tShS = 1;
    } else if (anim === 'stagger') {
      const w1 = Math.sin(tm * 7.2), w2 = Math.sin(tm * 5.1 + 1.2), w3 = Math.sin(tm * 9.3 + 0.4);
      tRootZ = -3.0; tRootY = -2.4 + Math.abs(w1) * 0.9; tRootRZ = w1 * 0.075;
      tTorX = 0.11 + w2 * 0.035; tTorY = w2 * 0.07; tTorZ = -w1 * 0.10; tTorSY = 0.985 + w2 * 0.012;
      tHeadX = 0.17 + w2 * 0.06; tHeadY = 0.06 - w1 * 0.10; tHeadZ = w1 * 0.15;
      tLegLX = 0.10; tLegLZ = 0.15; tLegRX = -0.10; tLegRZ = -0.15;
      tArmRX = -0.40 + w1 * 0.07; tArmRZ = -0.22 + w2 * 0.05;
      tArmLX = 0.50; tArmLZ = -0.26;
      tShX = 24 + 8.5 + w1 * 0.6; tShY = 12.5 - 17.0 + w2 * 0.5; tShZ = 29.5 - 2.0;
      tShRX = 0.05 + 0.30 + w2 * 0.04; tShRY = 0.20 + 0.34; tShRZ = -0.06 - 0.30 + w3 * 0.045;
      tShS = 1;
    } else if (anim === 'spawn') {
      const rise = easeOutCubic(clamp(at, 0, 1));
      const inv = 1 - rise;
      tRootY = -66 * inv;
      tRootSX = 1 + 0.10 * inv; tRootSY = 0.86 + 0.14 * rise;
      tRootZ = -2 * inv; tRootRX = 0.10 * inv;
      tTorX = 0.035 + 0.36 * inv; tTorY = 0; tTorZ = 0; tTorSY = 1;
      tHeadX = -0.028 + 0.34 * inv; tHeadY = 0; tHeadZ = 0.08 * inv;
      tLegLX = 0.18 * inv; tLegLZ = 0.10 + 0.10 * inv; tLegRX = -0.18 * inv; tLegRZ = -0.10 - 0.10 * inv;
      tArmRX = -0.10 - 0.28 * inv; tArmRZ = 0.06 + 0.30 * inv;
      tArmLX = 0.34 * inv; tArmLZ = -0.15 * inv;
      tShX = 24 - 3 * inv; tShY = 12.5 - 10 * inv; tShZ = 29.5 - 4 * inv;
      tShRX = 0.05 + 0.40 * inv; tShRY = 0.20 + 0.25 * inv; tShRZ = -0.06 - 0.18 * inv;
      tShS = 1;
      tShadow = 0.35 + 0.65 * rise;
    }

    // ---- smooth towards targets -------------------------------------------
    S.rootY = damp(S.rootY, tRootY, 11, d);
    S.rootZ = damp(S.rootZ, tRootZ, 11, d);
    S.rootRX = damp(S.rootRX, tRootRX, 10, d);
    S.rootRZ = damp(S.rootRZ, tRootRZ, 12, d);
    S.rootSX = damp(S.rootSX, tRootSX, 10, d);
    S.rootSY = damp(S.rootSY, tRootSY, 10, d);
    S.torX = damp(S.torX, tTorX, 10, d);
    S.torY = damp(S.torY, tTorY, 10, d);
    S.torZ = damp(S.torZ, tTorZ, 10, d);
    S.torSY = damp(S.torSY, tTorSY, 10, d);
    S.headX = damp(S.headX, tHeadX, 11, d);
    S.headY = damp(S.headY, tHeadY, 11, d);
    S.headZ = damp(S.headZ, tHeadZ, 11, d);
    S.legLX = damp(S.legLX, tLegLX, 12, d);
    S.legLZ = damp(S.legLZ, tLegLZ, 12, d);
    S.legRX = damp(S.legRX, tLegRX, 12, d);
    S.legRZ = damp(S.legRZ, tLegRZ, 12, d);
    S.armRX = damp(S.armRX, tArmRX, 11, d);
    S.armRZ = damp(S.armRZ, tArmRZ, 11, d);
    S.armLX = damp(S.armLX, tArmLX, 11, d);
    S.armLZ = damp(S.armLZ, tArmLZ, 11, d);
    S.shX = damp(S.shX, tShX, 13, d);
    S.shY = damp(S.shY, tShY, 13, d);
    S.shZ = damp(S.shZ, tShZ, 13, d);
    S.shRX = damp(S.shRX, tShRX, 13, d);
    S.shRY = damp(S.shRY, tShRY, 13, d);
    S.shRZ = damp(S.shRZ, tShRZ, 13, d);
    S.shS = damp(S.shS, tShS, 13, d);
    S.shadowS = damp(S.shadowS, tShadow, 10, d);

    applyState();
  }

  function applyState() {
    rig.position.set(0, S.rootY, S.rootZ);
    rig.rotation.set(S.rootRX, 0, S.rootRZ);
    rig.scale.set(S.rootSX, S.rootSY, S.rootSX);
    torso.rotation.set(S.torX, S.torY, S.torZ);
    torso.scale.y = S.torSY;
    head.rotation.set(S.headX, S.headY, S.headZ);
    legL.rotation.set(S.legLX, 0, S.legLZ);
    legR.rotation.set(S.legRX, 0, S.legRZ);
    armR.rotation.set(S.armRX, 0, S.armRZ);
    armL.rotation.set(S.armLX, 0, S.armLZ);
    shield.position.set(S.shX, S.shY, S.shZ);
    shield.rotation.set(S.shRX, S.shRY, S.shRZ);
    shield.scale.setScalar(S.shS);
    shadow.scale.set(SH_RX * S.shadowS, SH_RZ * S.shadowS, 1);
  }

  function dispose() {
    if (group.parent) group.parent.remove(group);
    shadow.geometry.dispose();
    shadow.material.dispose();
  }

  // apply neutral pose immediately so the first frame is never at origin defaults
  applyState();

  return { group, update, dispose };
}

export default createPerisai3D;
