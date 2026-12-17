// SATRIA AMUK 3D — TIKUS BERDASI (corrupt rat-bureaucrat grunt, procedural).
// Forward = +Z, Y up, feet at local y = 0, height ~66 (variant 2 with homburg ~70).
// Units = legacy data px. Everything is cached at module level and shared between instances;
// per-grunt draw calls: ~18 (15 meshes + 3 ink outlines + blob shadow). opts.lod === 'low' skips outlines.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  addOutline, toonMat, toonGradient, basicMat, blobShadow, canvasTexture,
  clamp, lerp, easeOutCubic, easeInOut, damp, TAU,
} from './kit.js';

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------
const C = {
  fur: '#8b8e99', furLight: '#babdc7', furDark: '#747782',
  pink: '#f08a9a', pinkHi: '#ffd0d8', nose: '#f58a9c',
  teeth: '#fff6dc', mouth: '#4f161b', eye: '#ffe15a',
  ink: '#1a0e0a', gold: '#ffd24a', brass: '#b9862a', shoe: '#221a1d',
  hat: '#32323c', hatDark: '#26262e',
};

const PAL = [
  { suit: '#5c6470', lapel: '#3b404b', pants: '#3f444f', shirt: '#f4efe2', tie: '#c73a2e', tieHi: '#f26b55', case: '#262029', caseHi: '#3b3442' },
  { suit: '#55535f', lapel: '#393746', pants: '#3a3846', shirt: '#eef0f5', tie: '#2f7fd6', tieHi: '#8ccbff', case: '#22303c', caseHi: '#35495e' },
  { suit: '#504c57', lapel: '#35323d', pants: '#35323d', shirt: '#f5eedc', tie: '#ffc72c', tieHi: '#ffe680', case: '#3e2c20', caseHi: '#5c4332' },
];

// ---------------------------------------------------------------------------
// Geometry helpers (init-time only)
// ---------------------------------------------------------------------------
function addVC(g, color) {
  if (color === null || color === undefined) return g;
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute('uv');
  return g;
}

const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _va = new THREE.Vector3();
const _vb = new THREE.Vector3();
const _vd = new THREE.Vector3();
const _X = new THREE.Vector3(1, 0, 0);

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

/** thin bar from p1 to p2 with square section w. */
function bar(p1, p2, w, color) {
  _va.set(p1[0], p1[1], p1[2]);
  _vb.set(p2[0], p2[1], p2[2]);
  _vd.copy(_vb).sub(_va);
  const len = _vd.length();
  const g = new THREE.BoxGeometry(len, w, w);
  _q.setFromUnitVectors(_X, _vd.normalize());
  _p.copy(_va).add(_vb).multiplyScalar(0.5);
  _m4.compose(_p, _q, _s.set(1, 1, 1));
  g.applyMatrix4(_m4);
  return addVC(g, color);
}

function merge(parts) {
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return g;
}

/** smooth bead chain along [x,y,z,r] points (for the tail). */
function beadChain(pts, step = 0.7) {
  const parts = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const dist = Math.hypot(dx, dy, dz);
    const steps = Math.max(1, Math.round(dist / step));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const r = lerp(a[3], b[3], t);
      parts.push(place(_SPH_LO, null, [a[0] + dx * t, a[1] + dy * t, a[2] + dz * t], null, [r, r, r]));
    }
  }
  const last = pts[pts.length - 1];
  parts.push(place(_SPH_LO, null, [last[0], last[1], last[2]], null, [last[3], last[3], last[3]]));
  return merge(parts);
}

let _SPH, _SPH_LO, _BOX, _CYL, _CAPS, _CONE, _TORUS_HALF;
function initUnits() {
  if (_SPH) return;
  _SPH = new THREE.SphereGeometry(1, 16, 11);
  _SPH_LO = new THREE.SphereGeometry(1, 9, 7);
  _BOX = new THREE.BoxGeometry(1, 1, 1);
  _CYL = new THREE.CylinderGeometry(1, 1, 1, 10);
  _CAPS = new THREE.CapsuleGeometry(1, 1, 4, 8);
  _CONE = new THREE.ConeGeometry(1, 1, 4);
  _TORUS_HALF = new THREE.TorusGeometry(2.8, 0.55, 5, 10, Math.PI);
}

// ---------------------------------------------------------------------------
// Geometry builders (run once, cached per variant)
// ---------------------------------------------------------------------------
// torso shell in waist-local coords (y = 0 is world y 19.5), then re-centred on the mesh origin
function makeTorsoGeo() {
  const parts = [
    place(_SPH, null, [0, 14.0, 0.5], null, [11.2, 12.2, 9.4]),    // chest (world y 33.5)
    place(_SPH, null, [0, 22.3, -3.0], null, [7.8, 6.6, 6.4]),     // hunch hump
    place(_SPH, null, [0, 8.5, 3.4], null, [8.9, 8.2, 7.2]),       // pot belly
    place(_SPH, null, [0, 2.2, 0.6], null, [9.5, 4.4, 7.6]),       // jacket hem over hips
    place(_SPH, null, [-9.7, 22.1, 0.6], null, [5.2, 5.4, 5.0]),   // shoulder caps
    place(_SPH, null, [9.7, 22.1, 0.6], null, [5.2, 5.4, 5.0]),
  ];
  const g = merge(parts);
  g.translate(0, -14.0, -0.5); // mesh origin at torso centre so outline thickness is even
  return g;
}

// torso detail in waist-local coords (y = 0 is world y 19.5)
function makeTorsoDetail(pal) {
  const parts = [];
  // white shirt front (clean V bib under the chin) + small collar tabs
  parts.push(place(_SPH, pal.shirt, [0, 16.35, 8.5], null, [4.35, 6.6, 2.2]));
  // crisp pointed collar wings under the chin
  parts.push(place(_BOX, pal.shirt, [-2.05, 22.7, 8.25], [0.25, -0.3, 0.5], [2.7, 1.05, 1.15]));
  parts.push(place(_BOX, pal.shirt, [2.05, 22.7, 8.25], [0.25, 0.3, -0.5], [2.7, 1.05, 1.15]));
  // lapels: crisp dark strips framing the shirt in a V (long enough to tuck the shirt hem)
  parts.push(bar([1.7, 10.2, 11.05], [5.2, 22.3, 8.05], 1.95, pal.lapel));
  parts.push(bar([-1.7, 10.2, 11.05], [-5.2, 22.3, 8.05], 1.95, pal.lapel));
  // tie: knot + body + pointed tip + highlight
  parts.push(place(_SPH_LO, pal.tie, [0, 21.6, 10.3], null, [2.05, 1.85, 1.35]));
  parts.push(place(_SPH, pal.tie, [0, 16.9, 10.9], [0.14, 0, 0], [1.95, 4.8, 1.05]));
  parts.push(place(_CONE, pal.tie, [0, 10.7, 11.25], [Math.PI, Math.PI / 4, 0], [2.3, 4.0, 0.42]));
  parts.push(place(_SPH_LO, pal.tieHi, [0.62, 17.1, 11.82], [0.14, 0, 0], [0.5, 2.9, 0.42]));
  // gold buttons on the jacket belly
  parts.push(place(_SPH_LO, C.gold, [2.0, 9.4, 10.45], null, [1.0, 1.0, 0.55]));
  parts.push(place(_SPH_LO, C.gold, [2.1, 6.4, 10.05], null, [1.0, 1.0, 0.55]));
  return merge(parts);
}

// head detail in head-local coords (origin = head centre)
function makeHeadDetail(variant, pal) {
  const parts = [];
  // lighter muzzle / cheeks / chin
  parts.push(place(_SPH, C.furLight, [0, -2.3, 8.0], null, [5.0, 3.9, 6.2]));
  parts.push(place(_SPH_LO, C.furLight, [0, 0.1, 5.4], null, [3.5, 2.3, 4.6]));
  parts.push(place(_SPH_LO, C.furLight, [-3.9, -3.1, 5.6], null, [2.8, 2.3, 2.8]));
  parts.push(place(_SPH_LO, C.furLight, [3.9, -3.1, 5.6], null, [2.8, 2.3, 2.8]));
  parts.push(place(_SPH_LO, C.furLight, [0, -4.5, 7.3], null, [2.9, 2.0, 3.1]));
  // nose + highlight
  parts.push(place(_SPH, C.nose, [0, -0.75, 13.7], null, [2.4, 1.9, 1.85]));
  parts.push(place(_SPH_LO, C.pinkHi, [0.75, -0.2, 15.25], null, [0.65, 0.5, 0.5]));

  const hat = variant === 2;
  for (const s of [-1, 1]) {
    const ep = hat ? [s * 8.0, 4.3, -2.6] : [s * 6.3, 6.6, -1.3];
    const er = hat ? [0, s * 0.42, -s * 0.42] : [0, s * 0.32, -s * 0.28];
    parts.push(place(_SPH, C.fur, ep, er, [5.3, 5.4, 1.35]));
    // inner pink disc, pushed to +Z of the ear, inheriting its rotation
    _e.set(er[0], er[1], er[2]);
    _va.set(0, -0.15, 1.05).applyEuler(_e);
    parts.push(place(_SPH_LO, C.pink, [ep[0] + _va.x, ep[1] + _va.y, ep[2] + _va.z], er, [3.6, 3.7, 1.25]));
  }
  if (hat) {
    // homburg hat: brim + crown + gold band
    const tilt = [-0.07, 0, 0.04];
    parts.push(place(_CYL, C.hatDark, [0, 9.15, -1.3], tilt, [9.2, 1.2, 8.6]));
    parts.push(place(_CYL, C.hat, [0, 12.4, -1.65], tilt, [6.55, 5.8, 6.1]));
    parts.push(place(_CYL, pal.tie, [0, 10.5, -1.5], tilt, [6.8, 1.5, 6.35]));
  }
  return merge(parts);
}

// face in head-local coords (unlit vertex-coloured): eyes + pupils + mouth + buck teeth + whiskers
function makeFaceGeo(kind) {
  const parts = [];
  for (const s of [-1, 1]) {
    parts.push(place(_SPH_LO, C.eye, [s * 4.15, 1.8, 6.55], null, [2.55, 2.75, 2.3]));
  }
  if (kind === 'normal') {
    for (const s of [-1, 1]) {
      parts.push(place(_SPH_LO, C.ink, [s * 3.62, 1.5, 8.35], null, [1.12, 1.25, 0.85]));   // greedy inward pupils
      parts.push(place(_SPH_LO, '#ffffff', [s * 3.34, 2.02, 9.0], null, [0.38, 0.38, 0.28])); // glint
    }
  } else if (kind === 'hit') {
    for (const s of [-1, 1]) {
      const ex = s * 4.15, ey = 1.9, ez = 8.85;
      parts.push(bar([ex - 1.9, ey - 1.9, ez], [ex + 1.9, ey + 1.9, ez + 0.2], 0.8, C.ink));
      parts.push(bar([ex - 1.9, ey + 1.9, ez + 0.2], [ex + 1.9, ey - 1.9, ez], 0.8, C.ink));
    }
  } else { // dizzy spiral eyes
    for (const s of [-1, 1]) {
      const ex = s * 4.15, ey = 1.9, ez = 8.82;
      const a1 = new THREE.TorusGeometry(1.42, 0.36, 4, 10, Math.PI * 1.6);
      parts.push(place(a1, C.ink, [ex, ey, ez], [0, 0, s > 0 ? 0.5 : 2.3]));
      a1.dispose();
      const a2 = new THREE.TorusGeometry(0.6, 0.34, 4, 8, Math.PI * 1.4);
      parts.push(place(a2, C.ink, [ex, ey, ez + 0.14], [0, 0, s > 0 ? 3.7 : 5.5]));
      a2.dispose();
    }
  }
  // mouth dark + buck teeth
  parts.push(place(_SPH_LO, C.mouth, [0, -5.0, 10.9], null, [3.55, 1.15, 1.7]));
  for (const s of [-1, 1]) {
    parts.push(place(_BOX, C.teeth, [s * 1.22, -5.75, 12.2], [0.16, 0, s * 0.03], [2.15, 3.5, 0.95]));
  }
  // whiskers
  for (const s of [-1, 1]) {
    const o = [s * 4.5, -2.4, 10.8];
    parts.push(bar(o, [s * 13.2, -0.8, 8.0], 0.42, C.ink));
    parts.push(bar(o, [s * 13.8, -2.7, 7.6], 0.42, C.ink));
    parts.push(bar(o, [s * 12.8, -4.6, 7.8], 0.42, C.ink));
  }
  return merge(parts);
}

function makeBrowsGeo(angry) {
  const parts = [];
  for (const s of [-1, 1]) {
    if (angry) {
      parts.push(bar([s * 2.3, 4.15, 8.3], [s * 5.7, 5.85, 4.7], 1.35, C.ink));
    } else {
      parts.push(bar([s * 2.5, 4.85, 8.05], [s * 5.75, 5.6, 4.65], 1.15, C.ink));
    }
  }
  return merge(parts);
}

function makeLegGeo(pal) {
  const parts = [];
  parts.push(place(_CYL, pal.pants, [0, -7.0, 0.2], null, [4.3, 14.4, 4.0]));
  parts.push(place(_SPH, pal.pants, [0, -1.8, 0.2], null, [4.6, 4.4, 4.3]));      // round hippy top
  parts.push(place(_SPH, C.shoe, [0, -14.9, 2.3], null, [4.5, 2.7, 6.3]));       // big shoe
  parts.push(place(_SPH_LO, '#3d2f31', [0, -13.5, 4.5], null, [2.7, 1.0, 2.6])); // shoe shine
  return merge(parts);
}

function makeArmGeo(pal) {
  const parts = [];
  parts.push(place(_CAPS, pal.suit, [0, -7.4, 0], null, [3.45, 8.4, 3.45]));
  parts.push(place(_SPH_LO, pal.suit, [0, -1.0, 0], null, [4.1, 3.9, 4.1]));       // round shoulder
  parts.push(place(_CYL, pal.shirt, [0, -14.2, 0], null, [3.5, 1.5, 3.5]));        // cuff
  parts.push(place(_SPH_LO, C.fur, [0, -16.6, 0.15], null, [3.6, 3.4, 3.7]));      // hand
  return merge(parts);
}

// briefcase, centred on its body (mesh is offset down from the hand)
function makeCaseGeo(pal) {
  const parts = [];
  parts.push(place(_BOX, pal.case, [0, 0, 0], null, [20, 14.5, 5.6]));
  parts.push(place(_BOX, pal.caseHi, [0, 0, 3.0], null, [17.6, 12.2, 0.9]));
  parts.push(place(_BOX, pal.caseHi, [0, 0, -3.0], null, [17.6, 12.2, 0.9]));
  parts.push(place(_TORUS_HALF, C.brass, [0, 8.75, 0], null, [1.15, 1.15, 1.1])); // handle
  parts.push(place(_BOX, C.gold, [-5.8, 4.55, 3.15], null, [2.3, 2.6, 1.1]));     // clasps
  parts.push(place(_BOX, C.gold, [5.8, 4.55, 3.15], null, [2.3, 2.6, 1.1]));
  parts.push(place(_BOX, C.gold, [0, 4.4, 3.2], null, [3.0, 3.2, 1.2]));           // lock
  parts.push(place(_BOX, C.ink, [0, 4.3, 3.85], null, [0.7, 1.05, 0.3]));          // keyhole
  // corner guards
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    parts.push(place(_BOX, pal.caseHi, [sx * 9.0, sy * 6.3, 2.95], null, [2.2, 2.1, 1.0]));
  }
  return merge(parts);
}

function makeRpTexture() {
  return canvasTexture(96, 72, (ctx, w, h) => {
    ctx.fillStyle = '#f4ead1'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1a0e0a'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#c4261d';
    ctx.font = '900 40px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Rp', w / 2, h / 2 + 3);
  });
}

// ---------------------------------------------------------------------------
// Shared cache (created lazily on first createTikus3D call — no top-level DOM/WebGL)
// ---------------------------------------------------------------------------
let _S = null;
function getShared() {
  if (_S) return _S;
  initUnits();
  // slightly lifted shadow floor (vs kit default) keeps the dark suit readable in a horde
  const GRAD = toonGradient([142, 198, 237, 255]);
  const toonVC = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: GRAD, vertexColors: true });
  const basicVC = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
  const furMat = toonMat(C.fur, { gradientMap: GRAD });
  const tailMat = toonMat(C.pink, { gradientMap: GRAD });

  const torsoGeo = makeTorsoGeo();
  const headGeo = place(_SPH, null, [0, 0, 0], null, [9.3, 8.3, 8.4]);
  const vc = {
    torsoDetail: PAL.map((p) => makeTorsoDetail(p)),
    headDetail: PAL.map((p, i) => makeHeadDetail(i, p)),
    leg: PAL.map((p) => makeLegGeo(p)),
    arm: PAL.map((p) => makeArmGeo(p)),
    case: PAL.map((p) => makeCaseGeo(p)),
    suit: PAL.map((p) => toonMat(p.suit, { gradientMap: GRAD })),
  };
  const face = { normal: makeFaceGeo('normal'), hit: makeFaceGeo('hit'), dizzy: makeFaceGeo('dizzy') };
  const brows = { normal: makeBrowsGeo(false), angry: makeBrowsGeo(true) };

  // tail sweeps out to the LEFT (-X), behind the body, and the tip curls up like a question mark
  const tailBase = beadChain([
    [0, 0.4, 0.6, 2.3], [-2.4, -1.8, -3.2, 2.1], [-5.8, -3.4, -5.6, 1.9],
    [-10.0, -3.8, -7.4, 1.72], [-14.2, -3.0, -8.8, 1.55], [-17.4, -1.4, -9.4, 1.42],
  ]);
  const tailTip = beadChain([
    [0, 0, 0.3, 1.42], [-1.0, 1.8, 0.3, 1.3], [-1.6, 4.0, 1.0, 1.15],
    [-1.2, 6.0, 2.2, 0.98], [0.0, 7.4, 3.6, 0.84], [1.8, 7.6, 4.8, 0.7],
  ]);
  const tagTex = makeRpTexture();
  const tagMat = basicMat(0xffffff, { map: tagTex });
  const tagGeo = new THREE.PlaneGeometry(6.4, 4.8);

  _S = {
    toonVC, basicVC, furMat, tailMat, torsoGeo, headGeo, vc, face, brows,
    tailBase, tailTip, tagMat, tagGeo,
  };
  return _S;
}

// ---------------------------------------------------------------------------
// Rig
// ---------------------------------------------------------------------------
const POSE_KEYS = [
  'x', 'y', 'z', 'lean', 'roll', 'twist', 'sy',
  'headX', 'headY', 'headZ',
  'armLX', 'armLZ', 'armRX', 'armRZ',
  'caseRX', 'caseRY', 'caseRZ',
  'legLX', 'legLZ', 'legRX', 'legRZ',
  'tailBX', 'tailBY', 'tipX', 'tipY', 'shadow',
];

function basePose(o) {
  o.x = 0; o.y = 0; o.z = 0; o.lean = 0.17; o.roll = 0; o.twist = 0; o.sy = 1;
  o.headX = -0.12; o.headY = 0; o.headZ = 0;
  o.armLX = 0.05; o.armLZ = -0.30; o.armRX = 0.05; o.armRZ = 0.40;
  o.caseRX = 0; o.caseRY = 0.48; o.caseRZ = 0;
  o.legLX = 0; o.legLZ = -0.07; o.legRX = 0; o.legRZ = 0.07;
  o.tailBX = -0.05; o.tailBY = 0; o.tipX = 0.12; o.tipY = 0;
  o.shadow = 1;
  return o;
}

let _seq = 0;

export function createTikus3D(variant = 0, opts = {}) {
  const S = getShared();
  const v = ((variant % 3) + 3) % 3;
  const pal = PAL[v];
  const lodLow = opts.lod === 'low';
  const phase = ((_seq++) * 2.399963229728653) % TAU;

  const mark = (m) => { m.userData.sharedGeometry = true; m.userData.sharedMaterial = true; return m; };
  const outline = (m, s) => {
    if (lodLow) return;
    const o = addOutline(m, s, 0x1a0e0a);
    o.userData.sharedGeometry = true; o.userData.sharedMaterial = true;
  };

  const group = new THREE.Group();
  group.name = 'tikus3d';
  const shadow = blobShadow(26, 11, 0.32, 0.6);
  group.add(shadow);

  const body = new THREE.Group(); group.add(body);

  // legs
  const legL = mark(new THREE.Mesh(S.vc.leg[v], S.toonVC));
  legL.position.set(-5.2, 17.6, 0);
  const legR = mark(new THREE.Mesh(S.vc.leg[v], S.toonVC));
  legR.position.set(5.2, 17.6, 0);
  body.add(legL, legR);

  // torso
  const torso = new THREE.Group(); torso.position.set(0, 19.5, 0); body.add(torso);
  const torsoMesh = mark(new THREE.Mesh(S.torsoGeo, S.vc.suit[v]));
  torsoMesh.position.set(0, 14.0, 0.5);
  outline(torsoMesh, 1.065);
  const torsoDetail = mark(new THREE.Mesh(S.vc.torsoDetail[v], S.toonVC));
  torso.add(torsoMesh, torsoDetail);

  // head
  const headG = new THREE.Group(); headG.position.set(0, 34.7, 2.4); torso.add(headG);
  const headMesh = mark(new THREE.Mesh(S.headGeo, S.furMat));
  outline(headMesh, 1.085);
  const headDetail = mark(new THREE.Mesh(S.vc.headDetail[v], S.toonVC));
  const faceMesh = mark(new THREE.Mesh(S.face.normal, S.basicVC));
  const browsMesh = mark(new THREE.Mesh(S.brows.normal, S.basicVC));
  headG.add(headMesh, headDetail, faceMesh, browsMesh);

  // arms
  const armL = new THREE.Group(); armL.position.set(-10.7, 23.2, 1.2); torso.add(armL);
  const armLMesh = mark(new THREE.Mesh(S.vc.arm[v], S.toonVC)); armL.add(armLMesh);
  const armR = new THREE.Group(); armR.position.set(10.7, 23.2, 1.2); torso.add(armR);
  const armRMesh = mark(new THREE.Mesh(S.vc.arm[v], S.toonVC)); armR.add(armRMesh);

  // briefcase (weapon)
  const caseG = new THREE.Group(); caseG.position.set(0, -16.7, 0.25); armR.add(caseG);
  const caseMesh = mark(new THREE.Mesh(S.vc.case[v], S.toonVC));
  caseMesh.position.set(0, -11.55, 0);
  outline(caseMesh, 1.05);
  const tagMesh = mark(new THREE.Mesh(S.tagGeo, S.tagMat));
  tagMesh.position.set(-5.6, -0.6, 3.55);
  tagMesh.rotation.y = -0.05;
  caseMesh.add(tagMesh);
  caseG.add(caseMesh);

  // tail
  const tailBase = new THREE.Group(); tailBase.position.set(0, 21.0, -7.0); body.add(tailBase);
  const tailBaseMesh = mark(new THREE.Mesh(S.tailBase, S.tailMat)); tailBase.add(tailBaseMesh);
  const tailTip = new THREE.Group(); tailTip.position.set(-18.6, -0.6, -9.6); tailBase.add(tailTip);
  const tailTipMesh = mark(new THREE.Mesh(S.tailTip, S.tailMat)); tailTip.add(tailTipMesh);

  // pose state
  const cur = basePose({});
  const tgt = basePose({});
  cur.sx = 1;
  let started = false;
  let disposed = false;
  let prevAnim = '';
  let expr = 'normal';
  let curBrowGeo = S.brows.normal;
  let curFaceGeo = S.face.normal;

  function applyPose() {
    body.position.set(cur.x, cur.y, cur.z);
    torso.rotation.set(cur.lean, cur.twist, cur.roll);
    cur.sx = 1 + (1 - cur.sy) * 0.3;
    torso.scale.set(cur.sx, cur.sy, cur.sx);
    headG.rotation.set(cur.headX, cur.headY, cur.headZ);
    armL.rotation.set(cur.armLX, 0, cur.armLZ);
    armR.rotation.set(cur.armRX, 0, cur.armRZ);
    caseG.rotation.set(cur.caseRX, cur.caseRY, cur.caseRZ);
    legL.rotation.set(cur.legLX, 0, cur.legLZ);
    legR.rotation.set(cur.legRX, 0, cur.legRZ);
    tailBase.rotation.set(cur.tailBX, cur.tailBY, 0);
    tailTip.rotation.set(cur.tipX, cur.tipY, 0);
    shadow.scale.set(26 * cur.shadow, 11 * cur.shadow, 1);
  }

  function applyFace(anim) {
    let want = 'normal';
    if (anim === 'hit') want = 'hit';
    else if (anim === 'stagger') want = 'dizzy';
    if (want !== expr) {
      expr = want;
      curFaceGeo = want === 'normal' ? S.face.normal : S.face[want];
      faceMesh.geometry = curFaceGeo;
    }
    const showAngry = anim === 'windup' || anim === 'attack';
    const browVis = want === 'normal';
    browsMesh.visible = browVis;
    if (browVis) {
      const bg = showAngry ? S.brows.angry : S.brows.normal;
      if (bg !== curBrowGeo) { curBrowGeo = bg; browsMesh.geometry = bg; }
    }
  }

  function computeTargets(anim, t, time) {
    basePose(tgt);
    if (anim === 'walk') {
      // fast waddling run: time drives the cycle, animT adds a small stride offset
      const p = time * 11.2 + phase + (t % 1) * 0.8;
      const s = Math.sin(p), c = Math.cos(p);
      tgt.x = s * 0.75;
      tgt.y = Math.abs(c) * 1.45 - 0.5;
      tgt.lean = 0.31 + 0.04 * Math.sin(p * 2);
      tgt.roll = s * 0.17;
      tgt.twist = -s * 0.24;
      tgt.headX = -0.22 + Math.abs(c) * 0.05;
      tgt.headY = s * 0.10;
      tgt.headZ = -s * 0.16;
      tgt.legLX = s * 0.78; tgt.legRX = -s * 0.78;
      tgt.armLX = s * 0.8; tgt.armLZ = -0.3 - s * 0.08;
      tgt.armRX = 0.05 - s * 0.5; tgt.armRZ = 0.44 + s * 0.06;
      tgt.caseRX = 0.1 - s * 0.24; tgt.caseRY = 0.48 - 0.06 * s; tgt.caseRZ = 0.05;
      tgt.tailBX = 0.05 + Math.sin(p * 2) * 0.1;
      tgt.tailBY = 0.2 + Math.sin(p * 0.5 + 0.4) * 0.5;
      tgt.tipX = 0.15 + Math.sin(p) * 0.18;
      tgt.tipY = Math.sin(p * 0.5 + 1.2) * 0.7;
      return;
    }
    if (anim === 'windup') {
      const k = easeOutCubic(clamp(t, 0, 1));
      tgt.lean = 0.17 - 0.42 * k;
      tgt.x = -0.8 * k; tgt.y = -1.3 * k; tgt.z = -1.8 * k;
      tgt.twist = 0.26 * k;
      tgt.headX = -0.12 - 0.1 * k; tgt.headY = 0.12 * k;
      tgt.armRX = 0.05 + 2.5 * k; tgt.armRZ = 0.40 + 0.18 * k;
      tgt.caseRX = 0.38 * k; tgt.caseRY = 0.48 - 0.3 * k;
      tgt.armLX = 0.05 - 0.6 * k; tgt.armLZ = -0.3 - 0.3 * k;
      tgt.legLX = -0.2 * k; tgt.legRX = 0.28 * k;
      tgt.tailBX = 0.3 * k; tgt.tailBY = 0.4 * Math.sin(time * 16) * k; tgt.tipX = 0.1;
      tgt.tipY = -0.25 * k;
      return;
    }
    if (anim === 'attack') {
      const k = easeInOut(clamp(t / 0.5, 0, 1));          // swing arc 0..1, impact at 0.5
      const kb = easeInOut(clamp((t - 0.06) / 0.5, 0, 1)); // body lunge lags the briefcase slightly
      tgt.armRX = 2.55 + 2.5 * k;
      tgt.armRZ = 0.58 - 0.25 * k;
      tgt.caseRX = 0.38 - 0.95 * k;
      tgt.caseRY = 0.18 + 0.25 * k;
      tgt.lean = -0.25 + 0.62 * kb;
      tgt.twist = 0.26 - 0.54 * kb;
      tgt.x = -0.8 + 1.6 * kb;
      tgt.z = -1.8 + 10.5 * kb;
      tgt.y = -1.3 - 2.0 * k;
      tgt.headX = -0.22 + 0.16 * kb; tgt.headY = 0.12 - 0.28 * kb;
      tgt.armLX = -0.55 + 1.0 * kb; tgt.armLZ = -0.6 - 0.2 * kb;
      tgt.legLX = -0.2 - 0.42 * kb; tgt.legRX = 0.28 + 0.4 * kb;
      tgt.tailBX = 0.3 + 0.8 * k; tgt.tailBY = 0.25 * Math.sin(t * 10); tgt.tipX = 0.1 + 0.45 * k;
      tgt.tipY = 0.4 * k;
      return;
    }
    if (anim === 'hit') {
      const k = clamp(1 - clamp(t, 0, 1), 0, 1);
      const hit = 0.25 + 0.75 * k;
      tgt.lean = 0.17 - 0.5 * hit;
      tgt.z = -4.6 * hit; tgt.x = 0.6 * hit; tgt.y = -1.0 * hit;
      tgt.roll = 0.16 * Math.sin(time * 27) * k;
      tgt.twist = -0.24 * hit;
      tgt.headX = -0.12 - 0.3 * hit;
      tgt.headZ = 0.18 * Math.sin(time * 31) * k;
      tgt.armRX = 0.05 - 0.8 * hit; tgt.armRZ = 0.40 + 0.55 * hit;
      tgt.caseRX = 0.55 * hit; tgt.caseRY = 0.48 + 0.3 * hit;
      tgt.armLX = 0.05 - 0.95 * hit; tgt.armLZ = -0.3 - 0.55 * hit;
      tgt.legLX = 0.32 * hit; tgt.legRX = -0.28 * hit;
      tgt.tailBX = 0.5 * hit; tgt.tipX = 0.1 + 0.4 * hit;
      return;
    }
    if (anim === 'stagger') {
      const w = time * 8.0 + phase;
      tgt.x = Math.sin(w) * 2.4;
      tgt.z = Math.cos(w * 0.5) * 1.0;
      tgt.y = -1.0 + Math.abs(Math.sin(w)) * 0.8;
      tgt.roll = Math.sin(w) * 0.24;
      tgt.lean = 0.11 + Math.sin(w * 0.5 + 0.5) * 0.12;
      tgt.twist = Math.sin(w + 1.1) * 0.24;
      tgt.headX = -0.05 + Math.cos(w) * 0.22;
      tgt.headZ = Math.sin(w) * 0.3;
      tgt.headY = Math.sin(w * 0.5) * 0.26;
      tgt.armRX = 0.16 + Math.sin(w + 0.8) * 0.16; tgt.armRZ = 0.52;
      tgt.caseRX = Math.sin(w + 0.4) * 0.18; tgt.caseRY = 0.55;
      tgt.armLX = 0.16 + Math.sin(w + 1.2) * 0.24; tgt.armLZ = -0.42;
      tgt.legLX = Math.sin(w) * 0.14; tgt.legRX = -Math.sin(w) * 0.14;
      tgt.legLZ = -0.16; tgt.legRZ = 0.16;
      tgt.tailBX = 0.1 + Math.sin(w * 0.7) * 0.2; tgt.tailBY = Math.sin(w * 0.6) * 0.5;
      tgt.tipX = 0.2; tgt.tipY = Math.sin(w) * 0.6;
      return;
    }
    if (anim === 'spawn') {
      const tt = clamp(t, 0, 1);
      const e = 1 - Math.pow(1 - tt, 2.6);
      const k = 1 - e;
      const pop = Math.sin(tt * Math.PI);
      tgt.y = -13 * Math.pow(k, 1.4) + pop * 1.5;
      tgt.sy = 0.62 + 0.38 * e + pop * 0.06;
      tgt.lean = 0.17 + 0.42 * k;
      tgt.roll = 0.09 * Math.sin(tt * 14) * k;
      tgt.headX = -0.12 + 0.36 * k;
      tgt.headY = 0.26 * Math.sin(tt * 10) * k;
      tgt.armRX = 0.05 - 0.3 * k; tgt.caseRX = 0.32 * k; tgt.caseRY = 0.48 - 0.15 * k;
      tgt.armLX = 0.05 - 0.35 * k; tgt.armLZ = -0.3 - 0.2 * k;
      tgt.legLX = -0.5 * k; tgt.legRX = 0.45 * k;
      tgt.tailBX = 0.3 * k; tgt.tipX = 0.12 + 0.25 * Math.sin(tt * 12) * k;
      tgt.shadow = 0.45 + 0.55 * e;
      return;
    }
    // idle: breathing, shifty glances, tail sway, periodic sniffs
    const b = Math.sin(time * 2.1 + phase);
    const sn = Math.sin(time * 1.55 + phase * 2.0);
    const sniff = sn > 0.86 ? Math.sin(((sn - 0.86) / 0.14) * Math.PI) : 0;
    tgt.y = b * 0.55;
    tgt.lean = 0.17 + Math.sin(time * 1.3 + phase) * 0.025;
    tgt.sy = 1 + b * 0.025;
    tgt.headX = -0.12 + Math.sin(time * 2.1 + phase + 0.6) * 0.04 + sniff * 0.2 * -1;
    tgt.headY = Math.sin(time * 0.85 + phase) * 0.17 + Math.sin(time * 38) * 0.045 * sniff;
    tgt.headZ = Math.sin(time * 1.1 + phase) * 0.05;
    tgt.armLX = 0.05 + b * 0.05;
    tgt.armRX = 0.05 - b * 0.06;
    tgt.caseRX = Math.sin(time * 2.1 + phase - 0.5) * 0.07;
    tgt.tailBX = -0.05 + Math.sin(time * 1.7 + phase) * 0.1;
    tgt.tailBY = 0.22 + Math.sin(time * 1.5 + phase) * 0.42;
    tgt.tipX = 0.12 + Math.sin(time * 1.3 + phase) * 0.18;
    tgt.tipY = Math.sin(time * 1.9 + phase + 0.8) * 0.55;
  }

  function update(e, time, dt) {
    if (disposed) return;
    e = e || {};
    const anim = e.anim || 'idle';
    const t = e.animT !== undefined ? e.animT : 0;
    const tm = time !== undefined ? time : 0;
    const step = dt !== undefined ? clamp(dt, 0, 0.1) : 1 / 60;

    // Leaving attack/windup: wrap the arm angle to the nearest equivalent so the recovery
    // swings back naturally instead of unwinding over the top.
    if (started && anim !== prevAnim && anim !== 'attack' && anim !== 'windup') {
      if (cur.armRX > Math.PI) cur.armRX -= TAU;
      else if (cur.armRX < -Math.PI) cur.armRX += TAU;
      if (cur.armLX > Math.PI) cur.armLX -= TAU;
      else if (cur.armLX < -Math.PI) cur.armLX += TAU;
    }
    prevAnim = anim;

    computeTargets(anim, t, tm);
    applyFace(anim);

    if (!started) {
      started = true;
      for (let i = 0; i < POSE_KEYS.length; i++) { const k = POSE_KEYS[i]; cur[k] = tgt[k]; }
    } else {
      const lambda = anim === 'attack' ? 30 : anim === 'hit' ? 26 : anim === 'windup' ? 22
        : anim === 'spawn' ? 20 : anim === 'stagger' ? 15 : 11;
      for (let i = 0; i < POSE_KEYS.length; i++) {
        const k = POSE_KEYS[i];
        cur[k] = damp(cur[k], tgt[k], lambda, step);
      }
    }
    applyPose();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (group.parent) group.parent.remove(group);
    shadow.geometry.dispose();
    shadow.material.dispose();
    group.clear();
  }

  applyPose();

  return {
    group,
    update,
    dispose,
    // handy for tests/tools; not required by the game
    parts: { body, torso, headG, armL, armR, caseG, legL, legR, tailBase, tailTip, shadow },
    variant: v,
  };
}

export default createTikus3D;
