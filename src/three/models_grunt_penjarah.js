// SATRIA AMUK 3D — BAJING LONCAT / PENJARAH (ranged corrupt looter, procedural).
// Forward = +Z, Y up, feet at local y = 0, height ~71 (incl. peci).
// Units = legacy data px. Skinny sneaky hoodie bandit: peci + dark face mask, orange sash/scarf,
// bulging burlap money sack with bold "Rp" decal, makeshift slingshot money-cannon in leading hand
// loaded with a flaming envelope. Variants 0..2 = olive / brown / dark-teal themes.
//
// Performance: every geometry is merged + vertex-coloured and cached at module level, shared by all
// instances (3 variants x cache). Per grunt: 18 base meshes + 4 selective ink outlines = 22 draw calls
// (lod 'low' skips outlines -> 18). No allocations inside update().
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  addOutline, toonMat, toonGradient, basicMat, canvasTexture, glowTexture,
  clamp, easeInOut, TAU,
} from './kit.js';

const INK = 0x1a0e0a;

// ---------------------------------------------------------------------------
// Palettes (olive / brown / dark teal; strap colours: brown / olive / dark teal)
// ---------------------------------------------------------------------------
const PAL = [
  { // 0 — OLIVE
    hood: 0x7c7a3a, hoodD: 0x55622a, pants: 0x3b3324, pantsD: 0x2b261b,
    peci: 0x231c27, peciHi: 0x463a52, band: 0xff9a3d,
    mask: 0x1a1418, maskHi: 0x352a31, skin: 0xc98c58, skinD: 0xa56d3e, hair: 0x2a1c14,
    strap: 0x8a5a2b, buckle: 0xf2b23a,
    sack: 0xd7b06a, sackD: 0xb58c4b, sackL: 0xe9c886, rope: 0xff9a3d,
    shoe: 0x3b2a1c, shoeHi: 0x6b4a2c, sole: 0xe9dcc0,
  },
  { // 1 — BROWN
    hood: 0x8c6a38, hoodD: 0x624625, pants: 0x34302a, pantsD: 0x262320,
    peci: 0x33201a, peciHi: 0x5c3e2f, band: 0xffa23f,
    mask: 0x251b19, maskHi: 0x41322e, skin: 0xb97c4e, skinD: 0x95603a, hair: 0x2b1d15,
    strap: 0x55622a, buckle: 0xf2b23a,
    sack: 0xd2a862, sackD: 0xae884a, sackL: 0xe6c27e, rope: 0xff9a3d,
    shoe: 0x39281b, shoeHi: 0x664628, sole: 0xe6d8ba,
  },
  { // 2 — DARK TEAL
    hood: 0x3f625b, hoodD: 0x2a463f, pants: 0x2b2e30, pantsD: 0x1f2224,
    peci: 0x16242a, peciHi: 0x2e4a54, band: 0xff9a3d,
    mask: 0x121a1c, maskHi: 0x29393e, skin: 0xd09562, skinD: 0xa8754a, hair: 0x221914,
    strap: 0x27565a, buckle: 0xf2b23a,
    sack: 0xd4ac66, sackD: 0xb28b4c, sackL: 0xe8c684, rope: 0xff9a3d,
    shoe: 0x33261c, shoeHi: 0x5c452c, sole: 0xe9dcc0,
  },
];
const ORANGE = 0xff9a3d, ORANGE_HI = 0xffb866, ORANGE_D = 0xe0762a, RED = 0xe23b2e, GOLD = 0xffd24a;
const CREAM = 0xfff3d2, CREAM_HI = 0xfff8e4, BAND_ORANGE = 0xff8a2e;
const LEATHER = 0x7b4b25;

// ---------------------------------------------------------------------------
// Module-level shared caches (populated lazily, never at import time)
// ---------------------------------------------------------------------------
const _geoCache = new Map();
const _matCache = new Map();
const _eyeMats = {};

function cachedGeo(key, build) {
  let g = _geoCache.get(key);
  if (!g) {
    g = build();
    g.userData.sharedGeometry = true;
    _geoCache.set(key, g);
  }
  return g;
}

function toonVC() {
  let m = _matCache.get('toonVC');
  if (!m) {
    m = new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: toonGradient() });
    m.userData.sharedMaterial = true;
    _matCache.set('toonVC', m);
  }
  return m;
}

function unlitVC() {
  let m = _matCache.get('unlitVC');
  if (!m) {
    m = basicMat(0xffffff, { vertexColors: true });
    m.userData.sharedMaterial = true;
    _matCache.set('unlitVC', m);
  }
  return m;
}

function shadowAssets() {
  let geo = _matCache.get('shadowGeo');
  if (!geo) {
    geo = new THREE.CircleGeometry(1, 24);
    geo.userData.sharedGeometry = true;
    _matCache.set('shadowGeo', geo);
    const mat = basicMat(0x000000, { transparent: true, opacity: 0.3, depthWrite: false });
    mat.userData.sharedMaterial = true;
    _matCache.set('shadowMat', mat);
  }
  return { geo, mat: _matCache.get('shadowMat') };
}

function bandTex() {
  let tex = _matCache.get('bandTex');
  if (!tex) {
    tex = canvasTexture(512, 294, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2, h / 2 + 6);
      ctx.rotate(-0.075);
      ctx.font = '900 224px "Arial Black", Impact, "Helvetica Neue", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      // soft drop shadow
      ctx.fillStyle = 'rgba(26,14,10,0.55)';
      ctx.fillText('Rp', 4, 12);
      ctx.strokeStyle = '#1a0e0a';
      ctx.lineWidth = 36;
      ctx.strokeText('Rp', 0, 0);
      ctx.fillStyle = '#fff1cc';
      ctx.fillText('Rp', 0, 0);
      // inner warm highlight line
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 5;
      ctx.strokeText('Rp', -3, -4);
      ctx.restore();
      // little stitched underline flourish
      ctx.strokeStyle = '#1a0e0a';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(w * 0.27, h * 0.86);
      ctx.quadraticCurveTo(w * 0.5, h * 0.96, w * 0.73, h * 0.86);
      ctx.stroke();
      ctx.strokeStyle = '#ff9a3d';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(w * 0.29, h * 0.855);
      ctx.quadraticCurveTo(w * 0.5, h * 0.945, w * 0.71, h * 0.855);
      ctx.stroke();
    }, { anisotropy: 4 });
    tex.userData.sharedTexture = true;
    _matCache.set('bandTex', tex);
  }
  return tex;
}

function bandMat() {
  let m = _matCache.get('bandMat');
  if (!m) {
    m = toonMat(0xffffff, { map: bandTex(), alphaTest: 0.3 });
    m.userData.sharedMaterial = true;
    _matCache.set('bandMat', m);
  }
  return m;
}

// ---------------------------------------------------------------------------
// Geometry helpers (build-time only)
// ---------------------------------------------------------------------------
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _va = new THREE.Vector3();
const _vb = new THREE.Vector3();
const _vd = new THREE.Vector3();
const _Y = new THREE.Vector3(0, 1, 0);
const _Z = new THREE.Vector3(0, 0, 1);

function addVC(g, color) {
  if (color === null || color === undefined) return g;
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute('uv');
  return g;
}

/** clone base geometry, transform it, bake a vertex colour. */
function place(base, color, pos, rot, scl) {
  const g = base.clone();
  _e.set(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0);
  _q.setFromEuler(_e);
  _p.set(pos ? pos[0] : 0, pos ? pos[1] : 0, pos ? pos[2] : 0);
  const s = scl === undefined ? [1, 1, 1] : (typeof scl === 'number' ? [scl, scl, scl] : scl);
  _s.set(s[0], s[1], s[2]);
  _m4.compose(_p, _q, _s);
  g.applyMatrix4(_m4);
  return addVC(g, color);
}

/** box bar from a to b (square-ish section w x t). */
function bar(a, b, w, t, color) {
  _va.set(a[0], a[1], a[2]); _vb.set(b[0], b[1], b[2]);
  _vd.copy(_vb).sub(_va);
  const len = _vd.length(); _vd.normalize();
  _q.setFromUnitVectors(_Z, _vd);
  _p.copy(_va).addScaledVector(_vd, len * 0.5);
  const g = new THREE.BoxGeometry(w, t, len);
  _m4.compose(_p, _q, _s.set(1, 1, 1));
  g.applyMatrix4(_m4);
  return addVC(g, color);
}

/** tapered cylinder/tube from a (radius rb) to b (radius rt). */
function tube(a, b, rt, rb, color, seg = 7) {
  _va.set(a[0], a[1], a[2]); _vb.set(b[0], b[1], b[2]);
  _vd.copy(_vb).sub(_va);
  const len = _vd.length(); _vd.normalize();
  _q.setFromUnitVectors(_Y, _vd);
  _p.copy(_va).addScaledVector(_vd, len * 0.5);
  const g = new THREE.CylinderGeometry(rt, rb, len, seg);
  _m4.compose(_p, _q, _s.set(1, 1, 1));
  g.applyMatrix4(_m4);
  return addVC(g, color);
}

function rotOff(c, rot, o) {
  _e.set(rot[0], rot[1], rot[2]);
  _q.setFromEuler(_e);
  _va.set(o[0], o[1], o[2]).applyQuaternion(_q);
  return [c[0] + _va.x, c[1] + _va.y, c[2] + _va.z];
}

function merged(pieces, key) {
  const g = mergeGeometries(pieces, false);
  for (let i = 0; i < pieces.length; i++) pieces[i].dispose();
  g.userData.sharedGeometry = true;
  _geoCache.set(key, g);
  return g;
}

const Sph = (r, ws = 10, hs = 8) => new THREE.SphereGeometry(r, ws, hs);
const Box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const Cyl = (rt, rb, h, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg);
const Cap = (r, len, cs = 3, rs = 8) => new THREE.CapsuleGeometry(r, len, cs, rs);
const Cone = (r, h, seg = 6) => new THREE.ConeGeometry(r, h, seg);
const Tor = (r, tubeR, rs = 5, ts = 12) => new THREE.TorusGeometry(r, tubeR, rs, ts);

// ---------------------------------------------------------------------------
// Geometry builders — one merged vertex-coloured geometry per part (cached)
// ---------------------------------------------------------------------------
function buildLeg(v, pal) {
  return cachedGeo('leg' + v, () => merged([
    place(Cap(3.5, 7.2, 3, 8), pal.pants, [0, -7.0, 0.2], null, [1.0, 1.0, 0.95]),
    place(Cap(2.85, 8.0, 3, 8), pal.pantsD, [0, -17.6, 0.8], [0.08, 0, 0]),
    place(Cyl(3.2, 3.6, 2.6, 8), pal.pants, [0, -21.8, 1.15], [0.08, 0, 0]),
    place(Cyl(2.65, 2.85, 2.2, 8), ORANGE, [0, -23.4, 1.5]),
    place(Box(5.7, 3.5, 10.4), pal.shoe, [0, -26.2, 3.3]),
    place(Sph(2.85, 8, 6), pal.shoeHi, [0, -26.3, 7.5], null, [0.98, 0.62, 0.74]),
    place(Box(6.0, 1.25, 11.3), pal.sole, [0, -27.38, 3.3]),
  ], 'leg' + v));
}

function buildTorso(v, pal) {
  return cachedGeo('torso' + v, () => {
    const P = [];
    // hips / pelvis (dark trousers)
    P.push(place(Sph(6.9, 10, 7), pal.pants, [0, 2.0, 0], null, [1.06, 0.74, 0.84]));
    // hoodie body
    P.push(place(Cap(6.7, 10.4, 4, 10), pal.hood, [0, 13.5, 0], null, [1.09, 1.0, 0.82]));
    // kangaroo pocket + lip
    P.push(place(Box(10.8, 6.6, 2.8), pal.hoodD, [0, 8.7, 4.45], [-0.18, 0, 0]));
    P.push(place(Box(11.2, 1.2, 2.2), pal.hood, [0, 11.7, 4.85], [-0.18, 0, 0]));
    // hood bunch behind neck + collar roll
    P.push(place(Sph(6.4, 12, 8), pal.hoodD, [0, 23.2, -4.6], [0.3, 0, 0], [1.28, 0.66, 0.8]));
    P.push(place(Tor(4.8, 1.6, 5, 12), pal.hoodD, [0, 24.4, 0.3], [Math.PI / 2, 0, 0], [1.08, 0.78, 0.9]));
    // drawstrings + aglets
    P.push(place(Box(0.85, 5.6, 0.85), ORANGE, [2.2, 18.0, 5.45], [-0.06, 0, -0.05]));
    P.push(place(Box(0.85, 4.8, 0.85), ORANGE_HI, [-2.0, 18.4, 5.45], [-0.06, 0, 0.07]));
    P.push(place(Sph(0.95, 6, 4), ORANGE, [2.05, 15.2, 5.62]));
    P.push(place(Sph(0.95, 6, 4), ORANGE_HI, [-2.25, 16.0, 5.6]));
    // orange sash belt + knot
    P.push(place(Cyl(7.55, 7.9, 3.5, 12), ORANGE, [0, 5.4, 0], null, [1.03, 1, 0.86]));
    P.push(place(Cyl(7.72, 7.72, 0.8, 12), ORANGE_D, [0, 6.3, 0], null, [1.03, 1, 0.86]));
    P.push(place(Sph(2.3, 8, 6), ORANGE_D, [-6.7, 4.6, 3.5], null, [1, 1, 0.82]));
    // cross-body sack strap (front two segments + shoulder + back)
    const A = [5.8, 25.0, 2.9], B = [0.9, 14.6, 6.0], C = [-6.9, 4.2, 4.7];
    P.push(bar(A, B, 3.4, 1.7, pal.strap));
    P.push(bar(B, C, 3.4, 1.7, pal.strap));
    P.push(bar([5.2, 24.9, -2.6], [-3.8, 22.8, -7.6], 3.2, 1.6, pal.strap));
    // shoulder pad stitch on strap
    P.push(place(Sph(2.15, 8, 6), pal.strap, [3.4, 19.8, 4.72], [-0.1, 0, -0.55], [1, 1, 0.45]));
    P.push(place(Sph(2.15, 8, 6), ORANGE, [3.4, 19.8, 5.06], [-0.1, 0, -0.55], [0.55, 0.55, 0.3]));
    // brass buckle frame + dark centre on lower strap
    P.push(place(Box(4.0, 3.3, 2.4), pal.buckle, [-2.7, 10.0, 5.9], [-0.04, 0, -0.63]));
    P.push(place(Box(1.9, 1.5, 2.9), pal.hoodD, [-2.7, 10.0, 5.9], [-0.04, 0, -0.63]));
    return merged(P, 'torso' + v);
  });
}

function buildRibbons(v, pal) {
  // pivot at neck-back; tails stream toward -Z. 2 orange scarf tails + 1 dark mask tie.
  return cachedGeo('ribbons' + v, () => {
    const P = [];
    // long scarf tail (two-tone orange, drooping)
    P.push(bar([0.6, 0.2, 0.4], [1.1, 0.7, -7.5], 3.8, 1.3, ORANGE_D));
    P.push(bar([1.1, 0.7, -7.2], [0.9, -0.4, -15.5], 3.2, 1.2, ORANGE));
    P.push(bar([0.9, -0.4, -15.2], [0.4, -2.3, -22.5], 2.1, 1.1, ORANGE_HI));
    // shorter second tail (to the back arm side)
    P.push(bar([-1.9, 1.1, 0.3], [-2.7, 1.5, -6.6], 3.2, 1.2, ORANGE_D));
    P.push(bar([-2.7, 1.5, -6.3], [-3.4, 0.4, -13.6], 2.2, 1.1, ORANGE));
    // dark mask tie tail
    P.push(bar([0.3, 2.3, -0.8], [-0.8, 1.5, -6.2], 1.9, 1.0, pal.mask));
    P.push(bar([-0.8, 1.5, -6.0], [-1.5, 0.0, -11.2], 1.3, 0.9, pal.maskHi));
    // knot wrap at base
    P.push(place(Sph(2.1, 7, 5), ORANGE_D, [0, 0.4, 0.2], null, [1.25, 0.9, 0.8]));
    return merged(P, 'ribbons' + v);
  });
}

function buildHead(v, pal) {
  return cachedGeo('head' + v, () => {
    const P = [];
    // skull
    P.push(place(Sph(6.9, 12, 9), pal.skin, [0, 0.2, 0], null, [1.0, 0.96, 0.95]));
    // hair back mass + hairline filler under peci
    P.push(place(Sph(5.7, 10, 7), pal.hair, [0, 2.4, -2.7], null, [1.08, 0.8, 0.86]));
    P.push(place(Cyl(6.0, 5.45, 3.0, 12), pal.hair, [0.1, 4.5, -0.3], [-0.1, 0, 0.05]));
    // cheek sideburn tufts
    P.push(place(Cone(1.35, 4.0, 5), pal.hair, [6.05, 0.4, 1.25], [0.15, 0, -2.75]));
    P.push(place(Cone(1.3, 3.7, 5), pal.hair, [-6.05, 0.5, 1.05], [0.15, 0, 2.75]));
    // ears
    P.push(place(Sph(1.8, 7, 5), pal.skinD, [7.0, 0.3, -0.3], null, [0.48, 0.95, 0.8]));
    P.push(place(Sph(1.8, 7, 5), pal.skinD, [-7.0, 0.3, -0.3], null, [0.48, 0.95, 0.8]));
    // dark face mask wrapped over nose & jaw
    P.push(place(Sph(6.7, 12, 8), pal.mask, [0, -2.55, 0.55], null, [1.02, 0.62, 0.99]));
    // folded upper edge of mask
    P.push(place(Sph(6.6, 12, 5), pal.maskHi, [0, -1.95, 0.78], null, [1.005, 0.34, 0.965]));
    // pointy masked nose poking forward
    P.push(place(Sph(1.95, 8, 6), pal.maskHi, [0, -1.2, 7.15], null, [0.95, 0.82, 1.35]));
    // knot at back
    P.push(place(Sph(1.75, 7, 5), pal.mask, [0, -2.1, -6.6], null, [1.2, 0.9, 0.8]));
    return merged(P, 'head' + v);
  });
}

function buildPeci(v, pal) {
  return cachedGeo('peci' + v, () => {
    const C = [0.12, 8.02, -0.42];
    const R = [-0.12, 0, 0.06];
    const P = [];
    // velvet peci cap (flat top, tapered)
    P.push(place(Cyl(4.75, 6.45, 6.4, 12), pal.peci, C, R));
    // top piping
    P.push(place(Cyl(4.86, 4.92, 0.75, 12), pal.peciHi, rotOff(C, R, [0, 3.0, 0]), R));
    // orange velvet band at base
    P.push(place(Cyl(6.52, 6.74, 2.0, 12), pal.band, rotOff(C, R, [0, -2.35, 0]), R));
    // gold pip at front of band
    P.push(place(Sph(1.05, 6, 5), GOLD, rotOff(C, R, [0, -2.35, 6.55]), R));
    // tiny side tassel (rogue)
    P.push(place(Sph(1.25, 6, 5), pal.band, rotOff(C, R, [5.9, 1.6, 0.8]), null, [1, 1.2, 1]));
    return merged(P, 'peci' + v);
  });
}

// curved decal patch hugging the sack sphere
function decalPatch(R, hu, hv, su = 8, sv = 5) {
  const pos = [], nor = [], uv = [], idx = [];
  for (let j = 0; j <= sv; j++) {
    const v = j / sv;
    const phi = (v * 2 - 1) * hv, cp = Math.cos(phi), sp = Math.sin(phi);
    for (let i = 0; i <= su; i++) {
      const u = i / su;
      const th = (u * 2 - 1) * hu, st = Math.sin(th), ct = Math.cos(th);
      const x = st * cp, y = sp, z = ct * cp;
      pos.push(x * R, y * R, z * R);
      nor.push(x, y, z);
      uv.push(u, v);
    }
  }
  for (let j = 0; j < sv; j++) {
    for (let i = 0; i < su; i++) {
      const a = j * (su + 1) + i, b = a + 1, c = a + su + 1, d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.userData.sharedGeometry = true;
  return g;
}

function buildSack(v, pal) {
  return cachedGeo('sack' + v, () => {
    const P = [];
    // main bulging body + lower belly bulge
    P.push(place(Sph(11.3, 12, 9), pal.sack, [0, 0, 0], null, [1.0, 1.04, 0.94]));
    P.push(place(Sph(9.4, 10, 7), pal.sack, [-0.6, -4.6, 0.8], null, [1.03, 0.86, 0.92]));
    // darker underside shade
    P.push(place(Sph(9.6, 10, 6), pal.sackD, [0.4, -6.6, 0.2], null, [0.98, 0.5, 0.88]));
    // gathered neck
    P.push(place(Cyl(4.3, 7.0, 4.8, 10), pal.sackD, [1.3, 9.6, 0], [0, 0, -0.12]));
    // rope tie + knot + dangling end
    P.push(place(Tor(4.7, 1.3, 5, 12), pal.rope, [1.15, 9.2, 0], [Math.PI / 2, 0, 0.08]));
    P.push(place(Sph(1.85, 6, 5), pal.rope, [5.5, 8.9, 0.8]));
    P.push(bar([5.6, 8.7, 0.9], [8.1, 3.8, 2.5], 1.35, 1.35, ORANGE));
    P.push(place(Sph(1.1, 6, 4), ORANGE_D, [8.15, 3.6, 2.55]));
    // ruffle petals fanning out of the tied neck
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.35;
      const rad = 4.0;
      const cx = 1.3 + Math.cos(a) * rad;
      const cz = Math.sin(a) * rad * 0.88;
      const cy = 11.9 + (i % 2) * 0.35;
      P.push(place(
        Cone(2.35, 6.3 + (i % 2) * 1.1, 5),
        i % 2 ? pal.sackL : pal.sack,
        [cx, cy, cz],
        [Math.sin(a) * 0.62, 0, -Math.cos(a) * 0.62]
      ));
    }
    // stitched patch (red accent) low on the outward face
    P.push(place(Box(4.0, 4.0, 1.0), RED, [-6.1, -6.3, 7.1], [0.62, -0.72, 0.15]));
    P.push(place(Box(2.4, 0.45, 0.5), CREAM, [-6.25, -5.6, 7.85], [0.62, -0.72, 0.15]));
    return merged(P, 'sack' + v);
  });
}

function buildArmUpper(v, pal, back) {
  return cachedGeo((back ? 'armB' : 'armU') + v, () => {
    const P = [];
    if (!back) {
      P.push(place(Sph(3.2, 8, 6), pal.hood, [0, -0.5, 0]));
      P.push(place(Cap(2.75, 7.4, 3, 8), pal.hood, [0, -6.3, 0]));
      P.push(bar([-2.4, -4.6, 1.6], [2.4, -4.6, 1.6], 1.0, 1.0, pal.hoodD));
    } else {
      // single-mesh bent back arm: upper sleeve + forearm + cuff + hand
      P.push(place(Sph(3.0, 8, 6), pal.hoodD, [0, -0.5, 0]));
      P.push(place(Cap(2.65, 6.6, 3, 8), pal.hoodD, [0, -5.9, 0.1]));
      const el = [0, -11.8, 0.2], hd = [2.0, -14.9, 6.1];
      P.push(tube(el, [hd[0] * 0.82, hd[1] * 0.82 + el[1] * 0.18 - 0.4, hd[2] * 0.82], 2.35, 2.6, pal.hood, 8));
      P.push(tube([hd[0] * 0.78, el[1] + (hd[1] - el[1]) * 0.78, hd[2] * 0.78], [hd[0] * 0.93, el[1] + (hd[1] - el[1]) * 0.93, hd[2] * 0.93], 2.8, 3.0, ORANGE, 8));
      P.push(place(Sph(2.55, 8, 6), pal.skin, [hd[0] + 0.2, hd[1] - 0.3, hd[2] + 0.5]));
      P.push(place(Sph(1.15, 6, 4), pal.skinD, [hd[0] + 1.9, hd[1] + 0.3, hd[2] + 1.2]));
    }
    return merged(P, (back ? 'armB' : 'armU') + v);
  });
}

function buildForearm(v, pal) {
  return cachedGeo('forearm' + v, () => {
    const P = [];
    P.push(place(Cap(2.45, 5.2, 3, 8), pal.hood, [0, -4.5, 0]));
    P.push(place(Cyl(2.8, 3.0, 2.4, 8), ORANGE, [0, -8.1, 0]));
    P.push(place(Cyl(2.86, 2.86, 0.65, 8), ORANGE_D, [0, -7.3, 0]));
    P.push(place(Sph(2.65, 8, 6), pal.skin, [0, -10.2, 0]));
    P.push(place(Sph(1.2, 6, 4), pal.skinD, [1.6, -9.5, 1.3]));
    return merged(P, 'forearm' + v);
  });
}

function buildLauncher(v, pal) {
  return cachedGeo('launcher' + v, () => {
    const wood = 0x8a5a30, woodD = 0x68411f, woodL = 0xa8763f, brass = 0xf2b23a;
    const P = [];
    // handle + pommel + orange grip wrap
    P.push(place(Cyl(1.5, 1.75, 8.4, 8), wood, [0, -1.4, 0]));
    P.push(place(Sph(1.95, 7, 5), woodD, [0, -5.7, 0]));
    P.push(place(Cyl(1.92, 2.02, 3.4, 8), ORANGE, [0, -1.8, 0]));
    P.push(place(Cyl(2.0, 2.0, 0.7, 8), ORANGE_D, [0, 0.1, 0]));
    // fork base block + binding
    P.push(place(Box(4.8, 5.4, 3.1), woodD, [0, 5.5, 0]));
    P.push(place(Cyl(2.3, 2.15, 2.1, 8), ORANGE, [0, 3.0, 0]));
    // chunky Y prongs
    P.push(tube([1.35, 6.9, 0], [5.3, 15.4, 0.32], 1.15, 1.7, woodL, 7));
    P.push(tube([-1.35, 6.9, 0], [-5.3, 15.4, 0.32], 1.15, 1.7, wood, 7));
    // red wraps near tips + brass caps
    P.push(place(Cyl(1.95, 1.95, 1.0, 7), RED, [4.66, 14.02, 0.27], [0, 0, -0.435]));
    P.push(place(Cyl(1.95, 1.95, 1.0, 7), RED, [-4.66, 14.02, 0.27], [0, 0, 0.435]));
    P.push(place(Sph(2.0, 8, 6), brass, [5.35, 15.55, 0.34]));
    P.push(place(Sph(2.0, 8, 6), brass, [-5.35, 15.55, 0.34]));
    // cross brace
    P.push(bar([-2.62, 9.3, 0.12], [2.62, 9.3, 0.12], 1.5, 1.35, woodD));
    P.push(place(Box(1.3, 1.95, 1.55), ORANGE, [0, 9.3, 0.12]));
    // brass medallion + red gem on fork front
    P.push(place(Cyl(2.1, 2.1, 1.0, 8), brass, [0, 6.5, 1.7], [Math.PI / 2, 0, 0]));
    P.push(place(Sph(0.95, 6, 4), RED, [0, 6.5, 2.26], null, [1, 1, 0.5]));
    return merged(P, 'launcher' + v);
  });
}

function buildBands() {
  // unit-length elastic strips from pouch (origin) to fork tips (±5.35, 0.35, 1).
  return cachedGeo('bands', () => {
    const P = [];
    P.push(bar([0, 0, 0], [5.35, 0.35, 1], 0.95, 0.85, BAND_ORANGE));
    P.push(bar([0, 0, 0], [-5.35, 0.35, 1], 0.95, 0.85, BAND_ORANGE));
    P.push(place(Sph(0.95, 6, 4), RED, [0, 0, 0.1], null, [2.2, 1.0, 0.9]));
    return merged(P, 'bands');
  });
}

function buildPouch() {
  return cachedGeo('pouch', () => {
    const P = [];
    P.push(place(Sph(3.15, 9, 7), LEATHER, [0, 0, 0], null, [1.05, 1.0, 0.72]));
    P.push(place(Tor(2.6, 0.55, 5, 10), ORANGE, [0, 1.5, 0], [Math.PI / 2, 0, 0]));
    P.push(place(Sph(0.8, 6, 4), 0xf2b23a, [0, -0.3, 2.25]));
    return merged(P, 'pouch');
  });
}

function buildEnvelope() {
  // unlit glowing envelope + flames, origin at envelope centre
  return cachedGeo('envelope', () => {
    const P = [];
    // paper body + brighter front face
    P.push(place(Box(7.6, 4.8, 1.0), CREAM, [0, 0, 0]));
    P.push(place(Box(7.0, 4.2, 0.4), CREAM_HI, [0, 0, 0.5]));
    // flap fold lines
    P.push(place(Box(4.5, 0.58, 0.3), INK, [-1.7, 1.02, 0.78], [0, 0, -0.585]));
    P.push(place(Box(4.5, 0.58, 0.3), INK, [1.7, 1.02, 0.78], [0, 0, 0.585]));
    // red wax seal + gold pip
    P.push(place(Cyl(1.15, 1.15, 0.55, 10), RED, [0, -0.25, 0.84], [Math.PI / 2, 0, 0]));
    P.push(place(Sph(0.5, 6, 4), GOLD, [0, -0.25, 1.15]));
    // flames licking up behind the envelope
    P.push(place(Cone(1.75, 5.4, 5), RED, [-2.5, 4.25, -0.25], [0.1, 0, 0.42]));
    P.push(place(Cone(2.0, 6.6, 5), ORANGE, [0.3, 5.0, -0.2], [-0.12, 0, -0.16]));
    P.push(place(Cone(1.5, 4.8, 5), 0xffe27a, [2.6, 4.05, -0.2], [0.05, 0, -0.48]));
    P.push(place(Cone(1.15, 3.6, 5), ORANGE, [-4.25, 1.7, -0.1], [0, 0, 1.0]));
    P.push(place(Cone(1.05, 3.2, 5), RED, [4.2, 1.45, -0.1], [0, 0, -1.05]));
    P.push(place(Cone(0.95, 2.8, 5), 0xffe27a, [-0.9, 2.2, 0.15], [0, 0, 0.18]));
    return merged(P, 'envelope');
  });
}

function eyesGeo() {
  return cachedGeo('eyes', () => {
    const g = new THREE.CylinderGeometry(6.95, 6.95, 4.3, 12, 1, true, -0.86, 1.72);
    g.userData.sharedGeometry = true;
    return g;
  });
}

function eyeMat(mode) {
  if (_eyeMats[mode]) return _eyeMats[mode];
  const tex = canvasTexture(256, 92, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const ink = '#1a0e0a';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const cx = [72, 184], cy = 48;
    if (mode === 'dizzy') {
      for (let k = 0; k < 2; k++) {
        const r = 20;
        for (let pass = 0; pass < 2; pass++) {
          ctx.strokeStyle = pass ? '#fff3d2' : ink;
          ctx.lineWidth = pass ? 9 : 20;
          ctx.beginPath();
          ctx.moveTo(cx[k] - r, cy - r); ctx.lineTo(cx[k] + r, cy + r);
          ctx.moveTo(cx[k] + r, cy - r); ctx.lineTo(cx[k] - r, cy + r);
          ctx.stroke();
        }
      }
      return;
    }
    const angry = mode === 'angry';
    for (let k = 0; k < 2; k++) {
      const x = cx[k], y = cy + (angry ? 2 : 0);
      const rx = 33, ry = angry ? 16 : 24;
      ctx.fillStyle = '#fff4da';
      ctx.strokeStyle = ink; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill(); ctx.stroke();
      // pupil (sneaky side-eye toward +u / launcher side, angry centred)
      const px = angry ? x + 4 : x + 11, py = y + 2;
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.ellipse(px, py, angry ? 9.5 : 11.5, angry ? 9.5 : 12.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(px - 4, py - 5, 3.4, 0, TAU); ctx.fill();
      if (!angry) {
        // heavy sneaky upper lid
        ctx.strokeStyle = ink; ctx.lineWidth = 8;
        ctx.beginPath(); ctx.ellipse(x, y - 3, rx - 1, ry - 2, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
      }
    }
    // brows drawn last so they press over the eyes
    ctx.strokeStyle = ink; ctx.lineWidth = 12;
    if (angry) {
      ctx.beginPath(); ctx.moveTo(26, 11); ctx.lineTo(114, 40); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(230, 11); ctx.lineTo(142, 40); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(26, 22); ctx.quadraticCurveTo(70, 8, 112, 20); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(230, 22); ctx.quadraticCurveTo(186, 8, 144, 20); ctx.stroke();
    }
  });
  const m = basicMat(0xffffff, { map: tex, alphaTest: 0.4 });
  m.userData.sharedMaterial = true;
  _eyeMats[mode] = m;
  return m;
}

// ---------------------------------------------------------------------------
// Rig layout constants
// ---------------------------------------------------------------------------
const HIP_Y = 28.0;
const LEG_X = 4.0;
const HEAD_POS = [0, 31.2, 1.1];
const PECI_POS = [0, 0, 0];
const RIB_POS = [0, 26.8, -4.2];
const SACK_POS = [-10.2, 16.5, -8.2];
const ARM_F_POS = [8.2, 21.6, 0.8];
const ELBOW_Y = -12.2;
const HAND_Y = -10.2;
const ARM_B_POS = [-8.0, 21.8, 0.6];
// rest arm pose (body-local euler XYZ)
const AX = -0.42, AY = 0.12, AZ = 0.72;
const FX = -1.72, FY = 0.0, FZ = -0.55;
const BX = 0.28, BY = 0.25, BZ = -0.34;
// weapon rest target orientation in body space (fork up, aimed slightly out & forward)
const W_TARGET = new THREE.Euler(0.20, -0.42, -0.10, 'XYZ');
// slingshot pouch rest & fork midpoint in weapon-local space
const POUCH_Y = 11.2, POUCH_Z = -0.2, PULL_LEN = 11.0, PULL_RISE = 0.8;
const FORK = new THREE.Vector3(0, 15.42, 0.32);
const SACK_N = new THREE.Vector3(-0.62, 0.08, 0.79).normalize();

// rest eye mode etc.
const POSE_KEYS_FAST = ['bx', 'by', 'bz', 'lLx', 'lRx', 'lLz', 'lRz', 'aFx', 'aFy', 'aFz', 'fFx', 'fFy', 'fFz', 'aBx', 'aBy', 'aBz', 'pull', 'envS', 'envRX', 'glS', 'glO', 'kickX', 'kickY', 'kickZ'];
const POSE_KEYS_MED = ['brx', 'bry', 'brz', 'hx', 'hy', 'hz', 'ribX', 'ribY', 'ribS', 'sY', 'sRX', 'sRZ', 'sS', 'charge'];
const POSE_KEYS_SLOW = ['scaleY', 'scaleXZ'];

function makePose() {
  return {
    bx: 0, by: 0, bz: 0, brx: 0.09, bry: 0, brz: 0,
    hx: 0, hy: 0, hz: 0,
    lLx: 0, lRx: 0, lLz: 0.08, lRz: -0.08,
    aFx: 0, aFy: 0, aFz: 0, fFx: 0, fFy: 0, fFz: 0, aBx: 0, aBy: 0, aBz: 0,
    ribX: -0.12, ribY: 0, ribS: 1,
    sY: 0, sRX: 0, sRZ: 0, sS: 1,
    pull: 0, envS: 1, envRX: 0, glS: 15, glO: 0.42,
    kickX: 0, kickY: 0, kickZ: 0,
    scaleY: 1, scaleXZ: 1, charge: 0,
  };
}
const _tg = makePose(); // shared scratch target (filled synchronously per update)

// scratch math for update (no allocations)
const _wv = new THREE.Vector3();
const _wx = new THREE.Vector3();
const _wy = new THREE.Vector3();
const _pp = new THREE.Vector3();
const _bm = new THREE.Matrix4();
const _bq = new THREE.Quaternion();
const _qKick = new THREE.Quaternion();
const _eKick = new THREE.Euler();
const _colA = new THREE.Color(1.0, 0.42, 0.12);
const _colB = new THREE.Color(1.0, 0.72, 0.34);

function easeOutBack(x) {
  x = clamp(x, 0, 1);
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------
export function createPenjarah3D(variant = 0, opts = {}) {
  const v = ((Math.round(variant) % 3) + 3) % 3;
  const pal = PAL[v];
  const lowLod = opts.lod === 'low';
  const mat = toonVC();
  const unlit = unlitVC();

  const group = new THREE.Group();
  group.name = 'penjarah3d';

  // blob shadow (shared geo/mat; rx 25, rz 11, opacity .3, local y .6)
  const sa = shadowAssets();
  const shadow = new THREE.Mesh(sa.geo, sa.mat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(25, 11, 1);
  shadow.position.y = 0.6;
  shadow.renderOrder = 1;
  shadow.userData.isBlobShadow = true;
  group.add(shadow);

  // `all` = squash/stretch pivot at feet (spawn pop). `body` = torso pivot at hips.
  const all = new THREE.Group();
  group.add(all);

  const mkMesh = (geo, material, outlineScale) => {
    const m = new THREE.Mesh(geo, material);
    m.userData.isGruntPart = true;
    if (outlineScale && !lowLod) addOutline(m, outlineScale, INK);
    return m;
  };

  // legs (single merged mesh each, pivot at hip)
  const legGeo = buildLeg(v, pal);
  const legL = mkMesh(legGeo, mat, 0);
  legL.position.set(LEG_X, HIP_Y, 0);
  const legR = mkMesh(legGeo, mat, 0);
  legR.position.set(-LEG_X, HIP_Y, 0);
  all.add(legL, legR);

  // body pivot
  const body = new THREE.Group();
  body.position.set(0, HIP_Y, 0);
  all.add(body);

  const torso = mkMesh(buildTorso(v, pal), mat, 1.045);
  body.add(torso);

  // ribbons (scarf + mask tie)
  const ribbons = mkMesh(buildRibbons(v, pal), mat, 0);
  ribbons.position.set(RIB_POS[0], RIB_POS[1], RIB_POS[2]);
  body.add(ribbons);

  // head group
  const head = new THREE.Group();
  head.position.set(HEAD_POS[0], HEAD_POS[1], HEAD_POS[2]);
  body.add(head);
  const headMesh = mkMesh(buildHead(v, pal), mat, 1.075);
  head.add(headMesh);
  const eyes = new THREE.Mesh(eyesGeo(), eyeMat('sneaky'));
  eyes.position.set(0, 2.3, 0.1);
  eyes.scale.set(1, 1, 0.97);
  eyes.userData.isGruntPart = true;
  head.add(eyes);
  const peci = mkMesh(buildPeci(v, pal), mat, 0);
  peci.position.set(PECI_POS[0], PECI_POS[1], PECI_POS[2]);
  head.add(peci);

  // money sack + curved "Rp" decal
  const sack = new THREE.Group();
  sack.position.set(SACK_POS[0], SACK_POS[1], SACK_POS[2]);
  body.add(sack);
  const sackMesh = mkMesh(buildSack(v, pal), mat, 1.055);
  sack.add(sackMesh);
  const rpDecal = new THREE.Mesh(
    cachedGeo('rpPatch', () => decalPatch(11.55, 0.60, 0.335, 8, 5)),
    bandMat()
  );
  rpDecal.quaternion.setFromUnitVectors(_Z, SACK_N);
  rpDecal.userData.isGruntPart = true;
  sack.add(rpDecal);

  // front (leading) arm: upper + forearm + weapon
  const armF = new THREE.Group();
  armF.position.set(ARM_F_POS[0], ARM_F_POS[1], ARM_F_POS[2]);
  armF.rotation.set(AX, AY, AZ);
  body.add(armF);
  const armUpper = mkMesh(buildArmUpper(v, pal, false), mat, 0);
  armF.add(armUpper);
  const forearmF = new THREE.Group();
  forearmF.position.set(0, ELBOW_Y, 0);
  forearmF.rotation.set(FX, FY, FZ);
  armF.add(forearmF);
  const foreMesh = mkMesh(buildForearm(v, pal), mat, 0);
  forearmF.add(foreMesh);

  const weapon = new THREE.Group();
  weapon.position.set(0, HAND_Y, 0.4);
  forearmF.add(weapon);
  // orient weapon so it points W_TARGET in body space at rest pose
  {
    const qa = new THREE.Quaternion().setFromEuler(new THREE.Euler(AX, AY, AZ, 'XYZ'));
    const qf = new THREE.Quaternion().setFromEuler(new THREE.Euler(FX, FY, FZ, 'XYZ'));
    const chain = qa.multiply(qf);
    const target = new THREE.Quaternion().setFromEuler(W_TARGET);
    weapon.quaternion.copy(chain.invert().multiply(target));
  }
  const weaponRestQ = weapon.quaternion.clone();

  const launcher = mkMesh(buildLauncher(v, pal), mat, 1.06);
  weapon.add(launcher);
  const bands = mkMesh(buildBands(), mat, 0);
  weapon.add(bands);

  const pouch = new THREE.Group();
  pouch.position.set(0, POUCH_Y, POUCH_Z);
  weapon.add(pouch);
  const pouchMesh = mkMesh(buildPouch(), mat, 0);
  pouch.add(pouchMesh);
  const envelope = new THREE.Mesh(buildEnvelope(), unlit);
  envelope.position.set(0, 1.65, 0.15);
  envelope.userData.isGruntPart = true;
  pouch.add(envelope);
  const glow = makeGlow();
  pouch.add(glow);

  // back arm (single bent mesh)
  const armB = mkMesh(buildArmUpper(v, pal, true), mat, 0);
  armB.position.set(ARM_B_POS[0], ARM_B_POS[1], ARM_B_POS[2]);
  armB.rotation.set(BX, BY, BZ);
  body.add(armB);

  // debug / test handles
  group.userData = {
    kind: 'penjarah', variant: v, lod: lowLod ? 'low' : 'high',
    parts: { all, body, legL, legR, torso, ribbons, head, headMesh, eyes, peci, sack, sackMesh, rpDecal, armF, forearmF, armB, weapon, launcher, bands, pouch, envelope, glow, shadow },
  };

  // per-instance state (never allocates in update)
  const cur = makePose();
  const phase = v * 2.13 + 0.7;
  const curRig = { cur, eyeMode: 'sneaky', disposed: false, update: null };

  function update(e, time, dt) {
    if (curRig.disposed) return;
    const anim = (e && e.anim) || 'idle';
    const at = clamp((e && typeof e.animT === 'number') ? e.animT : 0, 0, 1);
    const t = time || 0;
    const d = clamp(dt || 0, 0, 0.05);
    const tg = _tg;
    let eyeMode = 'sneaky';

    // reset targets to rest defaults
    tg.bx = 0; tg.by = 0; tg.bz = 0; tg.brx = 0.09; tg.bry = 0; tg.brz = 0;
    tg.hx = 0; tg.hy = 0; tg.hz = 0;
    tg.lLx = 0; tg.lRx = 0; tg.lLz = 0.08; tg.lRz = -0.08;
    tg.aFx = 0; tg.aFy = 0; tg.aFz = 0; tg.fFx = 0; tg.fFy = 0; tg.fFz = 0;
    tg.aBx = 0; tg.aBy = 0; tg.aBz = 0;
    tg.ribX = -0.12; tg.ribY = 0; tg.ribS = 1;
    tg.sY = 0; tg.sRX = 0; tg.sRZ = 0; tg.sS = 1;
    tg.pull = 0; tg.envS = 1; tg.envRX = 0; tg.glS = 15; tg.glO = 0.42;
    tg.kickX = 0; tg.kickY = 0; tg.kickZ = 0;
    tg.scaleY = 1; tg.scaleXZ = 1; tg.charge = 0;

    if (anim === 'walk') {
      // quick bouncy scamper
      const p = t * 12.5 + phase;
      const s = Math.sin(p), c = Math.cos(p), s2 = Math.sin(p * 2);
      tg.by = Math.abs(s) * 1.7 - 0.3;
      tg.bx = s * 0.7;
      tg.brx = 0.21 + 0.035 * s2;
      tg.bry = s * 0.14;
      tg.brz = s * 0.06 + 0.03;
      tg.hx = -0.07;
      tg.hy = -s * 0.1 + Math.sin(t * 1.3 + phase) * 0.12;
      tg.hz = -s * 0.05;
      tg.lLx = s * 0.58 - 0.08;
      tg.lRx = -s * 0.58 - 0.08;
      tg.lLz = 0.06; tg.lRz = -0.06;
      tg.aFx = s * 0.08 + 0.04; tg.aFz = s * 0.04; tg.fFx = c * 0.07;
      tg.aBx = -s * 0.55; tg.aBy = s * 0.1; tg.aBz = -0.05 + c * 0.06;
      tg.ribX = 0.16 + Math.sin(p * 2 + 0.7) * 0.2;
      tg.ribY = Math.sin(p) * 0.32 + 0.1;
      tg.sY = -Math.abs(c) * 1.1 + 0.8;
      tg.sRX = Math.sin(p * 2 + 0.4) * 0.12;
      tg.sRZ = s * 0.1;
      tg.envS = 1 + 0.05 * Math.sin(t * 9 + phase);
      tg.envRX = 0.06 * Math.sin(t * 9);
      tg.glS = 16 + 2 * Math.sin(t * 8 + phase);
      tg.glO = 0.45;
    } else if (anim === 'windup') {
      // draw the slingshot back, flaming envelope swells + glows
      const w = 1 - Math.pow(1 - at, 2);
      const tr = w * Math.sin(t * 42 + phase) * 0.035;
      tg.pull = w + tr;
      tg.by = -1.9 * w; tg.bz = -1.2 * w; tg.bx = -0.6 * w;
      tg.brx = 0.09 - 0.21 * w; tg.bry = 0.30 * w; tg.brz = -0.07 * w;
      tg.hx = -0.10 * w; tg.hy = 0.06 - 0.34 * w; tg.hz = 0.06 * w;
      tg.lLx = -0.34 * w - 0.05; tg.lRx = 0.34 * w + 0.05;
      tg.lLz = 0.16 * w + 0.08; tg.lRz = -0.16 * w - 0.08;
      tg.aFx = 0.30 * w + tr; tg.aFy = 0.10 * w; tg.aFz = 0.20 * w;
      tg.fFx = 0.34 * w + tr * 2; tg.fFz = 0.08 * w;
      tg.aBx = -0.85 * w; tg.aBy = -0.45 * w; tg.aBz = 0.80 * w;
      tg.ribX = 0.30 * w + Math.sin(t * 17) * 0.14 * w - 0.08 * (1 - w);
      tg.ribY = Math.sin(t * 13 + phase) * 0.34 * (0.4 + w);
      tg.sY = 1.2 * w; tg.sRX = -0.14 * w; tg.sRZ = 0.1 * w;
      tg.sS = 1 + 0.05 * w + 0.02 * Math.sin(t * 30) * w;
      tg.envS = 1 + 1.05 * w + (0.05 + 0.07 * Math.sin(t * 24 + phase)) * w;
      tg.envRX = -0.20 * w + tr * 3;
      tg.glS = 15 + 30 * w + 3 * Math.sin(t * 22) * w;
      tg.glO = 0.42 + 0.46 * w;
      tg.charge = w;
      tg.kickX = tr * 2;
      eyeMode = 'angry';
    } else if (anim === 'attack') {
      // release + recoil, fire the envelope, reload pop
      const p = at;
      const rel = clamp(p / 0.12, 0, 1);
      const relE = 1 - Math.pow(1 - rel, 3);
      const kick = p < 0.12 ? relE : Math.exp(-(p - 0.12) * 6.0);
      const held = 1 - relE;
      const back = easeInOut(clamp((p - 0.45) / 0.55, 0, 1));
      tg.pull = Math.max(-0.12, 1 - relE * 1.14) + (p > 0.45 ? 0.12 * back : 0);
      tg.by = -1.9 * held - 0.8 * kick;
      tg.bz = -1.2 * held - 3.4 * kick;
      tg.bx = -0.6 * held - 0.6 * kick;
      tg.brx = 0.09 - 0.21 * held - 0.32 * kick;
      tg.bry = 0.30 * held - 0.22 * kick;
      tg.brz = -0.07 * held + 0.05 * kick;
      tg.hx = -0.10 * held - 0.22 * kick;
      tg.hy = 0.06 - 0.34 * held + 0.10 * kick;
      tg.hz = 0.06 * held - 0.08 * kick;
      tg.lLx = -0.39 * held + 0.16 * kick;
      tg.lRx = 0.39 * held - 0.08 * kick;
      tg.lLz = 0.24 * held + 0.10; tg.lRz = -0.24 * held - 0.10;
      tg.aFx = 0.30 * held - 0.34 * kick; tg.aFy = 0.10 * held; tg.aFz = 0.20 * held + 0.14 * kick;
      tg.fFx = 0.34 * held - 0.30 * kick; tg.fFz = 0.08 * held - 0.12 * kick;
      tg.aBx = -0.85 * held + 0.30 * kick; tg.aBy = -0.45 * held; tg.aBz = 0.80 * held - 0.6 * kick;
      tg.ribX = 0.32 * held + 0.45 * kick + Math.sin(t * 30) * 0.12 * kick;
      tg.ribY = Math.sin(t * 22 + phase) * 0.3 * kick;
      tg.sY = 1.2 * held - 1.0 * kick;
      tg.sRX = -0.14 * held + 0.24 * kick;
      tg.sRZ = 0.1 * held - 0.12 * kick;
      tg.sS = 1 + 0.05 * held + 0.06 * kick;
      if (p < 0.07) tg.envS = 2.05 * (1 - (p / 0.07) * 0.45);
      else if (p < 0.60) tg.envS = 0.001;
      else tg.envS = easeOutBack(clamp((p - 0.60) / 0.40, 0, 1));
      const flash = p < 0.03 ? 1 : Math.max(0, 1 - (p - 0.03) / 0.22);
      tg.glS = 15 + 34 * flash + (p < 0.03 ? 26 * held : 0);
      tg.glO = 0.42 + 0.50 * flash;
      tg.charge = Math.max(flash, held);
      tg.kickX = -0.24 * kick; tg.kickZ = 0.10 * kick;
      if (p < 0.72) eyeMode = 'angry';
    } else if (anim === 'hit') {
      const p = at;
      const k = Math.pow(1 - p, 1.5);
      tg.by = 0.8 * Math.sin(clamp(p * 1.2, 0, 1) * Math.PI);
      tg.bz = -4.4 * k; tg.bx = -1.9 * k;
      tg.brx = 0.09 - 0.46 * k; tg.bry = -0.28 * k;
      tg.brz = -0.24 * k + 0.05 * Math.sin(p * 20) * k;
      tg.hx = -0.38 * k; tg.hy = 0.22 * k; tg.hz = -0.26 * k;
      tg.lLx = -0.22 * k; tg.lRx = 0.52 * k;
      tg.lLz = 0.12 + 0.1 * k; tg.lRz = -0.15 - 0.12 * k;
      tg.aFx = 0.42 * k; tg.aFy = 0.15 * k; tg.aFz = 0.28 * k;
      tg.fFx = 0.34 * k; tg.fFz = 0.12 * k;
      tg.aBx = -0.5 * k; tg.aBy = -0.3 * k; tg.aBz = -0.35 * k;
      tg.ribX = -0.12 + 0.55 * k;
      tg.ribY = -0.35 * k + Math.sin(t * 24) * 0.2 * k;
      tg.sY = 0.8 * k; tg.sRX = 0.22 * k; tg.sRZ = 0.12 * k;
      tg.envS = 1 - 0.1 * Math.sin(k * Math.PI);
      tg.glS = 15 - 6 * k; tg.glO = 0.42 - 0.2 * k;
      tg.kickX = 0.30 * k + 0.06 * Math.sin(t * 30) * k; tg.kickZ = -0.15 * k;
      eyeMode = 'dizzy';
    } else if (anim === 'stagger') {
      const wob = Math.sin(t * 7.2 + phase);
      tg.by = -2.4 + 0.5 * Math.sin(t * 7.2 + 1);
      tg.bx = Math.sin(t * 5.4 + phase) * 1.2;
      tg.bz = 0.6 * Math.sin(t * 5.4 + 0.5);
      tg.brx = 0.20 + 0.07 * Math.sin(t * 6.4);
      tg.bry = 0.26 * Math.sin(t * 4.6 + phase);
      tg.brz = 0.18 * wob;
      tg.hx = 0.10 + 0.14 * Math.sin(t * 7.2 + 1.2);
      tg.hy = 0.4 * Math.sin(t * 3.1 + phase);
      tg.hz = -0.24 * wob + 0.1;
      tg.lLx = 0.14 * Math.sin(t * 7.2); tg.lRx = -0.14 * Math.sin(t * 7.2);
      tg.lLz = 0.26; tg.lRz = -0.26;
      tg.aFx = 0.18; tg.aFy = 0.1 * Math.sin(t * 5); tg.aFz = -0.16 + 0.08 * wob;
      tg.fFx = 0.52; tg.fFz = -0.2;
      tg.aBx = 0.3; tg.aBy = 0.2 * Math.sin(t * 5.2); tg.aBz = -0.42;
      tg.ribX = -0.3 + 0.15 * Math.sin(t * 7.2);
      tg.ribY = 0.3 * Math.sin(t * 4.2 + phase);
      tg.sY = -0.4 + 0.5 * Math.sin(t * 7.2 + 2);
      tg.sRX = 0.08 * Math.sin(t * 5.2); tg.sRZ = -0.14 * wob;
      tg.envS = 0.95 + 0.05 * Math.sin(t * 6);
      tg.glS = 12; tg.glO = 0.3;
      tg.kickX = 0.28; tg.kickZ = -0.12;
      eyeMode = 'dizzy';
    } else if (anim === 'spawn') {
      const p = at;
      const eo = 1 - Math.pow(1 - p, 3);
      const bump = Math.sin(p * Math.PI);
      tg.scaleY = 0.62 + 0.38 * eo + 0.10 * bump * (1 - p);
      tg.scaleXZ = 0.86 + 0.14 * eo + 0.06 * bump * (1 - p);
      tg.by = -8.5 * (1 - eo) + 1.5 * bump * eo;
      tg.brx = 0.09 + 0.42 * (1 - eo); tg.hx = 0.3 * (1 - eo); tg.hz = 0.1 * (1 - eo);
      tg.lLz = 0.08 + 0.22 * (1 - eo); tg.lRz = -0.08 - 0.22 * (1 - eo);
      tg.aFx = 0.35 * (1 - eo); tg.fFx = 0.45 * (1 - eo);
      tg.aBx = -0.3 * (1 - eo); tg.aBz = -0.4 * (1 - eo);
      tg.ribX = -0.12 - 0.35 * (1 - eo) + 0.25 * bump * eo;
      tg.ribY = Math.sin(t * 10) * 0.2 * (1 - eo);
      tg.sY = -1.5 * (1 - eo) + 1.2 * bump * eo;
      tg.sRX = 0.15 * (1 - eo);
      tg.sS = 1 - 0.08 * (1 - eo) + 0.06 * bump;
      tg.envS = 0.85 + 0.25 * bump;
      tg.glS = 10 + 14 * bump; tg.glO = 0.30 + 0.3 * bump;
    } else {
      // idle — sneaky sway + glancing around
      const sw = Math.sin(t * 1.7 + phase);
      tg.brz = sw * 0.055; tg.bx = sw * 0.9;
      tg.by = Math.sin(t * 2.3 + phase) * 0.55 + 0.4;
      tg.brx = 0.10 + Math.sin(t * 1.15 + phase) * 0.025;
      tg.hy = Math.sin(t * 0.85 + phase * 0.7) * 0.5 + Math.sin(t * 2.1 + 1.3) * 0.07;
      tg.hz = -sw * 0.06;
      tg.hx = 0.03 + Math.sin(t * 0.85 + phase * 0.7) * 0.04;
      tg.lLz = 0.10; tg.lRz = -0.10; tg.lLx = -0.05; tg.lRx = 0.08;
      tg.aFx = Math.sin(t * 2.3) * 0.03; tg.fFx = Math.sin(t * 2.3 + 0.5) * 0.03;
      tg.aBx = Math.sin(t * 1.7 + 0.6) * 0.06; tg.aBz = Math.sin(t * 1.7) * 0.04;
      tg.ribX = -0.15 + Math.sin(t * 2.6 + phase) * 0.14;
      tg.ribY = Math.sin(t * 1.9 + phase * 1.7) * 0.26;
      tg.sY = Math.sin(t * 2.3 + 1.0 + phase) * 0.6;
      tg.sRX = Math.sin(t * 1.7 + 0.4) * 0.05;
      tg.sRZ = sw * 0.07;
      tg.sS = 1 + Math.sin(t * 2.3) * 0.015;
      tg.envS = 1 + 0.035 * Math.sin(t * 7.5 + phase);
      tg.envRX = Math.sin(t * 7.5) * 0.04;
      const fl = 0.5 + 0.5 * Math.sin(t * 6.5 + phase);
      tg.glS = 15 + fl * 3; tg.glO = 0.38 + fl * 0.1;
    }

    // damped smoothing toward targets (smooth transitions between anims)
    const kF = 1 - Math.exp(-38 * d);
    const kM = 1 - Math.exp(-17 * d);
    const kS = 1 - Math.exp(-12 * d);
    for (let i = 0; i < POSE_KEYS_FAST.length; i++) {
      const key = POSE_KEYS_FAST[i];
      cur[key] += (tg[key] - cur[key]) * kF;
    }
    for (let i = 0; i < POSE_KEYS_MED.length; i++) {
      const key = POSE_KEYS_MED[i];
      cur[key] += (tg[key] - cur[key]) * kM;
    }
    for (let i = 0; i < POSE_KEYS_SLOW.length; i++) {
      const key = POSE_KEYS_SLOW[i];
      cur[key] += (tg[key] - cur[key]) * kS;
    }

    // ---- apply to scene graph ----
    all.scale.set(cur.scaleXZ, cur.scaleY, cur.scaleXZ);
    body.position.set(cur.bx, HIP_Y + cur.by, cur.bz);
    body.rotation.set(cur.brx, cur.bry, cur.brz);
    head.rotation.set(cur.hx, cur.hy, cur.hz);
    legL.rotation.set(cur.lLx, 0, cur.lLz);
    legR.rotation.set(cur.lRx, 0, cur.lRz);
    armF.rotation.set(AX + cur.aFx, AY + cur.aFy, AZ + cur.aFz);
    forearmF.rotation.set(FX + cur.fFx, FY + cur.fFy, FZ + cur.fFz);
    armB.rotation.set(BX + cur.aBx, BY + cur.aBy, BZ + cur.aBz);
    ribbons.rotation.set(cur.ribX, cur.ribY, 0);
    ribbons.scale.set(1, 1, cur.ribS);
    sack.position.set(SACK_POS[0], SACK_POS[1] + cur.sY, SACK_POS[2]);
    sack.rotation.set(cur.sRX, 0, cur.sRZ);
    sack.scale.setScalar(cur.sS);

    // weapon kick (quaternion; no allocation)
    weapon.quaternion.copy(weaponRestQ).multiply(_qKick.setFromEuler(_eKick.set(cur.kickX, cur.kickY, cur.kickZ)));

    // pouch / elastic bands
    const pull = cur.pull;
    _pp.set(0, POUCH_Y + pull * PULL_RISE, POUCH_Z - pull * PULL_LEN);
    pouch.position.copy(_pp);
    _wv.copy(FORK).sub(_pp);
    const bLen = _wv.length();
    _wv.multiplyScalar(1 / (bLen || 1));
    _wx.crossVectors(_Y, _wv).normalize();
    _wy.crossVectors(_wv, _wx);
    _bm.makeBasis(_wx, _wy, _wv);
    _bq.setFromRotationMatrix(_bm);
    bands.position.copy(_pp);
    bands.quaternion.copy(_bq);
    bands.scale.set(1, 1, bLen);

    // envelope + glow
    const es = Math.max(0.001, cur.envS);
    envelope.scale.set(es, es, es);
    envelope.visible = es > 0.02;
    envelope.rotation.x = cur.envRX;
    const gs = Math.max(2, cur.glS);
    glow.scale.set(gs, gs, 1);
    glow.material.opacity = clamp(cur.glO, 0, 1);
    glow.material.color.copy(_colA).lerp(_colB, clamp(cur.charge, 0, 1));
    glow.visible = cur.glO > 0.02;
    // glow sits just BEHIND the envelope so depth-testing leaves a crisp halo instead of a white smear
    glow.position.set(0, 2.0 + 0.6 * envScaleGuard(es), -0.9);

    // eyes decal mode
    if (eyeMode !== curRig.eyeMode) {
      curRig.eyeMode = eyeMode;
      eyes.material = eyeMat(eyeMode);
    }
  }

  // slight glow lift when the envelope swells
  function envScaleGuard(s) { return s > 1.2 ? (s - 1.2) * 1.4 : 0; }

  curRig.update = update;

  // initial pose
  update({ anim: 'idle', animT: 0 }, 0, 0.016);

  function dispose() {
    if (curRig.disposed) return;
    curRig.disposed = true;
    if (group.parent) group.parent.remove(group);
    // only the per-instance glow sprite material is unique; everything else is shared/cached
    glow.material.dispose();
  }

  return { group, update, dispose };
}

// kit's glowSprite uses depthTest:false; build our own depth-tested additive glow so it
// sits inside the scene correctly. Texture comes from kit (cached lazily).
function makeGlow() {
  const m = new THREE.SpriteMaterial({
    map: glowTexture(), color: new THREE.Color(1.0, 0.5, 0.16),
    transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
  });
  const s = new THREE.Sprite(m);
  s.scale.set(15, 15, 1);
  s.renderOrder = 2;
  s.userData.isGruntPart = true;
  s.userData.isGlow = true;
  return s;
}
