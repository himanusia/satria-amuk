// SATRIA AMUK 3D — SANG KORUPTOR (final boss, phase 1 humanoid: "Musuh Terakhir Rakyat").
// Procedural toon + ink boss: tall demon-bureaucrat in a pristine white coat with gold
// pinstripes, void chest split by glowing gold cracks, black peci-crown of gold coins with
// a golden-eye emblem, shadowed face with two blazing gold eyes and an enormous toothy grin,
// four arms (two main: golden gavel "Palu Lelang" + wavy golden keris; two spectral shadow
// arms behind the shoulders), tattered crimson/white cape of flying banknotes, orbiting coins,
// corruption wisps and a gold/violet aura.
//
// Convention: units = legacy data px, Y up, feet at local y=0, forward = +Z. Height ~172 (crown ~179).
// Single instance on screen — meshes are not merged. No top-level DOM/WebGL.
import * as THREE from 'three';
import {
  addOutline, toonMat, basicMat, part, G, canvasTexture, glowSprite, glowTexture,
  blobShadow, disposeObject, clamp, lerp, damp, easeOutCubic, easeInOut, TAU,
} from './kit.js';

// Palette -------------------------------------------------------------------
const WHITE = 0xf4efe6, WHITE_HI = 0xfffaf0;
const GOLD = 0xf6b93b, GOLD_HI = 0xffd24a, GOLD_L = 0xffe58a, GOLD_D = 0xb07a16;
const CRIMSON = 0x9c1f1a, CRIMSON_HI = 0xe23b2e, CRIMSON_D = 0x6e1410;
const OBSIDIAN = 0x151018, VIOLET = 0x2a1838, INK = 0x1a0e0a;
const GLOW = 0xffd24a, GLOW_HOT = 0xfff3c4, GLOW_DEEP = 0xff9a1e;
const SHADOW_RX = 62, SHADOW_RZ = 28;

// ---------------------------------------------------------------------------
// Canvas textures (created per instance, disposed in dispose())
// ---------------------------------------------------------------------------
function makeBillTexture() {
  return canvasTexture(128, 64, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#fbf0c8'); g.addColorStop(0.5, '#ecd596'); g.addColorStop(1, '#f7e6b4');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(156,31,26,0.30)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, 9 + i * 7, 0, TAU); ctx.stroke(); }
    ctx.strokeStyle = '#9c1f1a'; ctx.lineWidth = 5; ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.strokeStyle = '#c9922a'; ctx.lineWidth = 1.6; ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#f6b93b'; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, 19, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#6b450b'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.fillStyle = '#5a2a12'; ctx.font = '900 22px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Rp', w * 0.5, h * 0.5 + 1);
    ctx.fillStyle = '#9c1f1a'; ctx.font = '900 12px Arial, sans-serif';
    ctx.textAlign = 'left'; ctx.fillText('Rp', 15, 21);
    ctx.textAlign = 'right'; ctx.fillText('Rp', w - 15, h - 17);
    ctx.fillStyle = '#2a1838'; ctx.font = '700 9px monospace';
    ctx.textAlign = 'left'; ctx.fillText('KRP-01', 15, h - 15);
  });
}

function makeRpTexture() {
  return canvasTexture(64, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#ffe58a'; ctx.beginPath(); ctx.arc(32, 32, 30, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#6b450b'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(32, 32, 27.5, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#f6b93b'; ctx.beginPath(); ctx.arc(32, 32, 21, 0, TAU); ctx.fill();
    ctx.fillStyle = '#4a2c08'; ctx.font = '900 26px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Rp', 32, 34);
  });
}

// ---------------------------------------------------------------------------
// Procedural geometry builders (called once per instance)
// ---------------------------------------------------------------------------
/** Curved band in XY: between y = k x^2 + top and y = k x^2 + bot, from -W..+W. */
function bandShapeGeo(halfW, top, bot, k, depth) {
  const N = 14, shape = new THREE.Shape();
  const yT = (x) => k * x * x + top, yB = (x) => k * x * x + bot;
  const x0 = -halfW, n0 = 14;
  let first = true;
  const push = (x, y) => { if (first) { shape.moveTo(x, y); first = false; } else shape.lineTo(x, y); };
  for (let i = 0; i <= N; i++) { const x = lerp(-halfW, halfW, i / N); push(x, yT(x)); }
  for (let i = N; i >= 0; i--) { const x = lerp(-halfW, halfW, i / N); push(x, yB(x) - 0.01); }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, steps: 1, curveSegments: 1 });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** Zigzag teeth strip along y = k x^2 + base, tips pointing dir (+1 up / -1 down). */
function teethStripGeo(halfW, base, depth, k, dir, toothW, thick) {
  const nT = Math.max(3, Math.round((2 * halfW) / toothW));
  const tw = (2 * halfW) / nT;
  const yArc = (x) => k * x * x + base;
  const shape = new THREE.Shape();
  shape.moveTo(-halfW, yArc(-halfW));
  for (let i = 1; i <= 12; i++) { const x = lerp(-halfW, halfW, i / 12); shape.lineTo(x, yArc(x)); }
  for (let t = nT - 1; t >= 0; t--) {
    const xa = -halfW + t * tw, xm = xa + tw * 0.5;
    const mid = 1 - 0.38 * Math.pow(Math.abs(xm) / halfW, 1.6);
    shape.lineTo(xm, yArc(xm) + dir * depth * mid);
    shape.lineTo(xa, yArc(xa) + dir * 0.18);
    if (t === 0) shape.lineTo(-halfW, yArc(-halfW));
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, steps: 1, curveSegments: 1 });
  geo.translate(0, 0, -thick / 2);
  return geo;
}

/** Wavy golden keris blade (7 luk), extruded. Base at y=0, tip at y=len. */
function kerisBladeGeo(len, waves, hw, depth) {
  const N = 46, right = [], left = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, y = t * len;
    const ramp = Math.min(1, t * 5.5);
    const taper = 1 - 0.88 * Math.pow(t, 1.35);
    const env = 0.66 + 0.34 * Math.min(1, t * 3.0);
    const w = hw * taper * env + 0.15 * (1 - t);
    const c = Math.sin(t * Math.PI * waves + 0.3) * 2.7 * (1 - 0.62 * t) * ramp;
    right.push([c + w, y]); left.push([c - w, y]);
  }
  const shape = new THREE.Shape();
  shape.moveTo(right[0][0], right[0][1]);
  for (let i = 1; i <= N; i++) shape.lineTo(right[i][0], right[i][1]);
  for (let i = N; i >= 0; i--) shape.lineTo(left[i][0], left[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: 0.85, bevelSize: 0.65, bevelSegments: 1, steps: 1, curveSegments: 1,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

// ---------------------------------------------------------------------------
// Animation channel base values (neutral idle, regal)
// ---------------------------------------------------------------------------
const BASE = {
  // body / torso / head
  bY: 0, bZ: 0, bRX: 0, bRY: 0, bRZ: 0, directY: 0, jitter: 0,
  tRX: 0.02, tRY: 0, tRZ: 0, tSY: 1,
  hRX: 0.05, hRY: 0, hRZ: 0,
  // legs
  lRX: 0, lRZ: 0.07, kR: 0, fR: 0, lLX: 0, lLZ: -0.07, kL: 0, fL: 0,
  // main arms: R = +X (gavel), L = -X (keris)
  aRRX: 0.15, aRRY: 0, aRRZ: 0.90, eR: -1.92, eRRZ: 0, wR: 1.77, wRRZ: -1.28,
  aLRX: -0.32, aLRY: 0, aLRZ: -0.52, eL: -0.92, eLRZ: 0, wL: 0.99, wLRZ: 0.52,
  // spectral arms
  sRRX: -0.42, sRRY: 0.22, sRRZ: 1.08, sRE: -0.98, sREZ: 0,
  sLRX: -0.42, sLRY: -0.22, sLRZ: -1.08, sLE: -0.98, sLEZ: 0,
  // cloth
  capeX: 0.58, capeSp: 1.0, tailX: 0.12,
  // fx
  eye: 1.0, eyeOpen: 1.0, emblem: 1.0, crown: 1.0, grin: 1.0, specA: 1.0,
  aura: 0.75, gnd: 0.80, halo: 0, burst: 0, smoke: 0, slam: 0, shimmer: 0, orbit: 1.0,
};
const LAMBDA = {
  burst: 24, slam: 32, smoke: 8, shimmer: 16, jitter: 18, orbit: 5, directY: 200,
  eye: 14, eyeOpen: 18, emblem: 13, crown: 12, halo: 11, gnd: 10, aura: 10, specA: 10,
};
const KEYS = Object.keys(BASE);

// ===========================================================================
export function createKoruptor3D() {
  const group = new THREE.Group();
  group.name = 'koruptor3d';
  const gc = new Map();
  const cg = (k, f) => { let g = gc.get(k); if (!g) { g = f(); gc.set(k, g); } return g; };
  const BOX = (w, h, d) => cg(`b${w}_${h}_${d}`, () => new THREE.BoxGeometry(w, h, d));
  const SPH = (ws = 12, hs = 9) => cg(`s${ws}_${hs}`, () => new THREE.SphereGeometry(1, ws, hs));
  const CYL = (rt, rb, h, seg = 8) => cg(`c${rt}_${rb}_${h}_${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
  const CONE = (r, h, seg = 6) => cg(`k${r}_${h}_${seg}`, () => new THREE.ConeGeometry(r, h, seg));
  const TOR = (r, t, rs = 5, ts = 22, arc = TAU) => cg(`t${r}_${t}_${rs}_${ts}_${arc.toFixed(3)}`, () => new THREE.TorusGeometry(r, t, rs, ts, arc));
  const OCTA = () => cg('octa', () => new THREE.OctahedronGeometry(1, 0));
  const PLANE = (w, h) => cg(`p${w}_${h}`, () => new THREE.PlaneGeometry(w, h));

  // ---- materials ----------------------------------------------------------
  const gradSoft = new THREE.DataTexture(new Uint8Array([118, 176, 226, 255]), 4, 1, THREE.RedFormat);
  gradSoft.minFilter = THREE.NearestFilter; gradSoft.magFilter = THREE.NearestFilter;
  gradSoft.generateMipmaps = false; gradSoft.needsUpdate = true;

  const billTex = makeBillTexture(), rpTex = makeRpTexture();
  const M = {
    suit: toonMat(WHITE, { gradientMap: gradSoft }),
    suitHi: toonMat(WHITE_HI, { gradientMap: gradSoft }),
    suitD: toonMat(0xe7dfd1, { gradientMap: gradSoft }),
    gold: toonMat(GOLD),
    goldHi: toonMat(GOLD_HI, { emissive: 0x5a3606, emissiveIntensity: 0.16 }),
    goldL: toonMat(GOLD_L),
    goldD: toonMat(GOLD_D),
    crimson: toonMat(CRIMSON),
    crimsonHi: toonMat(CRIMSON_HI, { emissive: 0x4a0e0a, emissiveIntensity: 0.25 }),
    obsidian: toonMat(OBSIDIAN, { emissive: 0x1c0c2a, emissiveIntensity: 0.55 }),
    peci: toonMat(0x241a30, { emissive: 0x140a20, emissiveIntensity: 0.6 }),
    ink: toonMat(INK),
    teeth: toonMat(0xfff4d8, { emissive: 0x5a4a20, emissiveIntensity: 0.22 }),
    shirt: toonMat(0x0e0b15, { emissive: 0x28163a, emissiveIntensity: 0.5, side: THREE.DoubleSide }),
    lacquer: toonMat(0x3b1a20, { emissive: 0x2a0810, emissiveIntensity: 0.4 }),
    keris: toonMat(GOLD, { emissive: 0x7a4e0c, emissiveIntensity: 0.38 }),
    spec: toonMat(VIOLET, { emissive: 0x6a3a90, emissiveIntensity: 0.55, transparent: true, opacity: 0.9 }),
    specGold: toonMat(GOLD, { emissive: 0xc07c10, emissiveIntensity: 0.75 }),
  };
  const GL = {
    eye: basicMat(0xffe066), eyeHot: basicMat(0xfff9dc), cracks: basicMat(0xffc83a),
    kerisHot: basicMat(0xffe98a), emblemOut: basicMat(GOLD), emblemIn: basicMat(0xfff0a8),
    ring: basicMat(GLOW, { transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }),
    ringV: basicMat(0xa35bff, { transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
    ringB: basicMat(0xffd24a, { transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false }),
    ringS: basicMat(0xffd24a, { transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false }),
    ringS2: basicMat(0xb46bff, { transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false }),
    wispV: basicMat(0x8a3bd0, { transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
    wispG: basicMat(0xffc83a, { transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
    halo: basicMat(0xffc83a, { transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    haloV: basicMat(0xa35bff, { transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    bill: basicMat(0xffffff, { map: billTex, side: THREE.DoubleSide }),
    rp: basicMat(0xffffff, { map: rpTex, transparent: true }),
    groundGlow: basicMat(0xd89a3a, { map: glowTexture(), transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }),
    groundGlowV: basicMat(0x8a3bd0, { map: glowTexture(), transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }),
  };

  // ---- blob shadow --------------------------------------------------------
  const shadow = blobShadow(SHADOW_RX, SHADOW_RZ, 0.42);
  shadow.name = 'blobShadow';
  group.add(shadow);

  // ---- ground aura (root-level) ------------------------------------------
  const groundGlowV = new THREE.Mesh(PLANE(330, 330), GL.groundGlowV);
  groundGlowV.rotation.x = -Math.PI / 2; groundGlowV.position.y = 0.55; groundGlowV.renderOrder = 1;
  group.add(groundGlowV);
  const groundGlow = new THREE.Mesh(PLANE(215, 215), GL.groundGlow);
  groundGlow.rotation.x = -Math.PI / 2; groundGlow.position.y = 0.65; groundGlow.renderOrder = 2;
  group.add(groundGlow);

  const ringGold = new THREE.Mesh(TOR(52, 1.5, 5, 44), GL.ring);
  ringGold.rotation.x = -Math.PI / 2; ringGold.position.y = 1.5; ringGold.renderOrder = 3;
  group.add(ringGold);
  const ringArcG = new THREE.Group(); ringArcG.position.y = 1.7; ringArcG.rotation.x = -Math.PI / 2;
  const ringArcA = new THREE.Mesh(TOR(71, 1.2, 5, 36, 1.85), GL.ringV);
  const ringArcB = new THREE.Mesh(TOR(71, 1.2, 5, 36, 1.35), GL.ringV);
  ringArcA.rotation.z = 0.2; ringArcB.rotation.z = Math.PI + 0.4;
  ringArcA.renderOrder = 3; ringArcB.renderOrder = 3;
  ringArcG.add(ringArcA, ringArcB); group.add(ringArcG);

  // ---- body root (everything that bobs / rises / leans) -------------------
  const body = new THREE.Group(); body.name = 'body'; group.add(body);

  // =======================================================================
  // LEGS (white trousers, gold side stripe, obsidian-gold shoes)
  // =======================================================================
  // helper: create a kit.part, add it to a parent, return the mesh
  function mk(parent, geo, mat, opts) {
    const m = part(geo, mat, opts || {});
    if (parent) parent.add(m);
    return m;
  }

  function makeLeg(side) { // side +1 = +X (R), -1 = -X (L)
    const name = side > 0 ? 'R' : 'L';
    const hip = new THREE.Group(); hip.name = 'leg' + name; hip.position.set(side * 12.0, 82, 0); body.add(hip);
    mk(hip, CYL(9.0, 7.4, 37, 8), M.suitD, { pos: [0, -19.5, 0], outline: 1.055 });
    // thigh gold pinstripe (outer side)
    mk(hip, BOX(1.2, 34, 1.2), M.gold, { pos: [side * 8.6, -19, 0], rot: [0, 0, side * -0.045] });
    const knee = new THREE.Group(); knee.position.set(0, -39, 0); hip.add(knee);
    mk(knee, CYL(7.2, 5.9, 35, 8), M.suitD, { pos: [0, -18.5, 0], outline: 1.06 });
    mk(knee, BOX(1.3, 31, 1.3), M.gold, { pos: [side * 6.3, -17.5, 0], rot: [0, 0, side * -0.02] });
    // gold ankle trim
    mk(knee, CYL(6.4, 6.2, 2.8, 8), M.gold, { pos: [0, -34.2, 0] });
    // foot pivot at the ankle (abs y ~5.4): white oxford + gold toe cap + ink sole
    const foot = new THREE.Group(); foot.position.set(0, -37.6, 0); knee.add(foot);
    mk(foot, BOX(11.6, 7.0, 26), M.suitHi, { pos: [0, -1.7, 5.4], outline: 1.07 });
    mk(foot, BOX(12.2, 4.2, 8.8), M.gold, { pos: [0, -2.9, 14.6] });
    mk(foot, BOX(12.0, 1.4, 26.4), M.obsidian, { pos: [0, -4.65, 5.4] });
    mk(foot, BOX(8.5, 2.2, 2.6), M.gold, { pos: [0, 1.4, -6.2] });
    return { hip, knee, foot };
  }
  const legR = makeLeg(1), legL = makeLeg(-1);

  // =======================================================================
  // TORSO (torso-local y = abs y - 82)
  // =======================================================================
  const torso = new THREE.Group(); torso.name = 'torso'; torso.position.set(0, 82, 0); body.add(torso);

  // white coat body
  mk(torso, CYL(14.6, 13.8, 16, 10), M.suit, { pos: [0, 5.5, 0], outline: 1.05 });
  mk(torso, BOX(35, 30, 21), M.suit, { pos: [0, 24, 0], outline: 1.04 });
  mk(torso, BOX(47, 20, 25), M.suit, { pos: [0, 38, 0.5], outline: 1.04 });
  // lower chest bevel (six-pack of tailoring)
  mk(torso, BOX(41, 5, 23), M.suit, { pos: [0, 29.5, 0.2] });

  // void shirt V + glowing gold cracks
  const vGeo = (() => {
    const g = new THREE.BufferGeometry();
    const v = new Float32Array([
      -9.6, 49.0, 13.1, 9.6, 49.0, 13.1, 1.5, 27.2, 11.2,
      -9.6, 49.0, 13.1, 1.5, 27.2, 11.2, -1.5, 27.2, 11.2,
    ]);
    g.setAttribute('position', new THREE.BufferAttribute(v, 3));
    g.computeVertexNormals();
    return g;
  })();
  mk(torso, vGeo, M.shirt, { name: 'voidChest' });
  const crack = (x, y, z, rz, len, rxx) => mk(torso, BOX(1.15, len, 0.8), GL.cracks, { pos: [x, y, z], rot: [rxx || -0.1, 0, rz] });
  crack(0.6, 44.4, 13.55, 0.55, 7.5);
  crack(-0.9, 40.4, 13.0, -0.62, 6.5);
  crack(0.9, 36.4, 12.45, 0.42, 6.2);
  crack(-0.5, 32.0, 11.9, -0.5, 5.6);
  crack(0.2, 29.4, 11.55, 0.3, 3.6);
  const coreGlow = glowSprite(0xffb83a, 27, 0.5); coreGlow.position.set(0, 37.5, 15.5); torso.add(coreGlow);

  // lapels + gold piping
  mk(torso, BOX(5.4, 25.5, 2.5), M.suitHi, { pos: [5.9, 37.9, 12.9], rot: [0, 0, -0.375], outline: 1.05 });
  mk(torso, BOX(5.4, 25.5, 2.5), M.suitHi, { pos: [-5.9, 37.9, 12.9], rot: [0, 0, 0.375], outline: 1.05 });
  mk(torso, BOX(1.25, 25.8, 2.8), M.gold, { pos: [4.35, 37.7, 13.15], rot: [0, 0, -0.375] });
  mk(torso, BOX(1.25, 25.8, 2.8), M.gold, { pos: [-4.35, 37.7, 13.15], rot: [0, 0, 0.375] });

  // gold pinstripes on the white coat
  for (const s of [-1, 1]) {
    mk(torso, BOX(0.8, 18.5, 0.5), M.gold, { pos: [s * 14.2, 38, 13.12] });
    mk(torso, BOX(0.8, 18.5, 0.5), M.gold, { pos: [s * 19.2, 38, 13.12] });
    mk(torso, BOX(0.8, 21, 0.5), M.gold, { pos: [s * 9.2, 22.5, 10.62] });
    mk(torso, BOX(0.8, 21, 0.5), M.gold, { pos: [s * 14.4, 22.5, 10.62] });
  }

  // double-breasted gold buttons
  for (const sx of [-6.2, 6.2]) for (const by of [17.2, 22.4]) {
    mk(torso, SPH(10, 8), M.gold, { pos: [sx, by, 11.0], scale: [1.95, 1.95, 1.3] });
  }

  // collar
  mk(torso, BOX(8, 4.2, 9.5), M.suitHi, { pos: [5.6, 49.0, 2.6], rot: [0.28, 0.28, -0.42], outline: 1.06 });
  mk(torso, BOX(8, 4.2, 9.5), M.suitHi, { pos: [-5.6, 49.0, 2.6], rot: [0.28, -0.28, 0.42], outline: 1.06 });

  // gold epaulettes with crimson stripe
  for (const s of [-1, 1]) {
    mk(torso, BOX(13, 4, 17), M.gold, { pos: [s * 25.2, 49.8, 1.0], rot: [0, 0, s * -0.10], outline: 1.07 });
    mk(torso, BOX(3.0, 4.6, 17.6), M.crimson, { pos: [s * 30.6, 48.9, 1.0], rot: [0, 0, s * -0.10] });
    mk(torso, SPH(8, 6), M.goldL, { pos: [s * 20.2, 50.1, 1.0], scale: [2.4, 2.0, 3.2] });
  }

  // crimson sash + gold diamond buckle
  mk(torso, BOX(35.8, 6.4, 23.6), M.crimson, { pos: [0, 9.2, 0.2] });
  mk(torso, BOX(5.6, 5.6, 0.8), M.goldD, { pos: [0, 9.2, 11.85], rot: [0, 0, Math.PI / 4] });
  mk(torso, BOX(8.2, 8.2, 1.2), M.gold, { pos: [0, 9.2, 12.2], rot: [0, 0, Math.PI / 4] });
  mk(torso, BOX(3.4, 3.4, 0.8), M.crimsonHi, { pos: [0, 9.2, 12.85], rot: [0, 0, Math.PI / 4] });
  // sash tail on left hip
  const sashTail = new THREE.Group(); sashTail.position.set(-14.2, 7.5, 9.6); torso.add(sashTail);
  mk(sashTail, BOX(6.4, 27, 1.8), M.crimson, { pos: [0, -13.2, 0], rot: [0, 0, 0.10], outline: 1.06 });
  mk(sashTail, BOX(6.8, 3.2, 2.2), M.gold, { pos: [1.35, -26.4, 0], rot: [0, 0, 0.10] });

  // coat tails (long white coat, crimson lining, gold hem)
  const tailC = new THREE.Group(); tailC.position.set(0, 6, -10.6); torso.add(tailC);
  mk(tailC, BOX(26, 46, 2.6), M.suit, { pos: [0, -23, 0], outline: 1.05 });
  mk(tailC, BOX(22, 40, 1.0), M.crimson, { pos: [0, -22, -1.9] });
  mk(tailC, BOX(26.4, 3.4, 3.0), M.gold, { pos: [0, -45.2, 0] });
  const tailR = new THREE.Group(); tailR.position.set(13.6, 6, -5.6); torso.add(tailR);
  mk(tailR, BOX(15, 40, 2.4), M.suit, { pos: [8.2, -20, -1.6], rot: [0, -0.52, 0], outline: 1.05 });
  mk(tailR, BOX(15.4, 3.2, 2.8), M.gold, { pos: [8.2, -39.4, -1.6], rot: [0, -0.52, 0] });
  const tailL = new THREE.Group(); tailL.position.set(-13.6, 6, -5.6); torso.add(tailL);
  mk(tailL, BOX(15, 40, 2.4), M.suit, { pos: [-8.2, -20, -1.6], rot: [0, 0.52, 0], outline: 1.05 });
  mk(tailL, BOX(15.4, 3.2, 2.8), M.gold, { pos: [-8.2, -39.4, -1.6], rot: [0, 0.52, 0] });

  // front skirt flaps of the long coat
  const flapR = new THREE.Group(); flapR.position.set(13.4, 6, 8.4); torso.add(flapR);
  mk(flapR, BOX(10.5, 29, 2.4), M.suit, { pos: [0.8, -14.5, 0], rot: [0, 0.26, 0], outline: 1.05 });
  mk(flapR, BOX(10.9, 2.8, 2.8), M.gold, { pos: [0.8, -28.6, 0], rot: [0, 0.26, 0] });
  const flapL = new THREE.Group(); flapL.position.set(-13.4, 6, 8.4); torso.add(flapL);
  mk(flapL, BOX(10.5, 29, 2.4), M.suit, { pos: [-0.8, -14.5, 0], rot: [0, -0.26, 0], outline: 1.05 });
  mk(flapL, BOX(10.9, 2.8, 2.8), M.gold, { pos: [-0.8, -28.6, 0], rot: [0, -0.26, 0] });

  // =======================================================================
  // CAPE (crimson-and-white tattered strips + flying banknotes)
  // =======================================================================
  const CAPE_L = [92, 106, 118, 106, 92];       // i = -2..2
  const CAPE_MAT = [M.crimson, M.suitHi, M.crimsonHi, M.suitHi, M.crimson];
  const CAPE_W = [13.5, 14.5, 16, 14.5, 13.5];
  const capeRoot = new THREE.Group(); capeRoot.name = 'capeRoot'; capeRoot.position.set(0, 48.5, -13.2); torso.add(capeRoot);
  const capeStrips = [];
  for (let i = 0; i < 5; i++) {
    const k = i - 2, L = CAPE_L[i], W = CAPE_W[i], sgn = k === 0 ? 1 : Math.sign(k);
    const sg = new THREE.Group(); sg.name = 'capeStrip' + i; sg.position.set(k * 7.4, -Math.abs(k) * 1.6, -Math.abs(k) * 1.2); capeRoot.add(sg);
    // main ribbon + overlapping tattered lower segment (stepped, torn look)
    mk(sg, BOX(W, L * 0.64, 1.7), CAPE_MAT[i], { pos: [0, -L * 0.32 + 2, 0], outline: 1.045 });
    mk(sg, BOX(W * 0.66, L * 0.44, 1.7), CAPE_MAT[i], { pos: [sgn * W * 0.17, -L * 0.80, 0] });
    // second torn fang on the opposite side (shorter)
    mk(sg, BOX(W * 0.34, L * 0.24, 1.7), i % 2 ? M.gold : M.crimsonHi, { pos: [-sgn * W * 0.32, -L * 0.70, 0] });
    // gold end tip
    mk(sg, BOX(W * 0.68, 4.8, 2.1), M.gold, { pos: [sgn * W * 0.17, -L * 1.01, 0] });
    // gold band across upper-mid cape
    mk(sg, BOX(W + 0.6, 3.6, 2.1), M.gold, { pos: [0, -L * 0.30, 0] });
    // flying banknotes caught in the cape
    const nY = -(0.44 + 0.09 * (i % 3));
    const note = mk(sg, PLANE(15.5, 8.2), GL.bill, { pos: [-sgn * W * 0.36, L * nY, 1.6] });
    const note2 = mk(sg, PLANE(12.5, 6.6), GL.bill, { pos: [sgn * W * 0.22, -L * (0.74 + 0.06 * (i % 2)) + L * 0.0, -1.5], rot: [0, Math.PI, 0] });
    capeStrips.push({ g: sg, k, note, note2, seed: i * 1.37 + 0.4 });
  }

  // =======================================================================
  // MAIN ARMS (white sleeves, gold + crimson cuffs, obsidian gloves)
  // =======================================================================
  function makeArm(side) {
    const arm = new THREE.Group(); arm.position.set(side * 27.5, 42, 1.0); torso.add(arm);
    mk(arm, SPH(12, 9), M.suit, { scale: [9.4, 8.9, 9.4], outline: 1.06 });
    mk(arm, CYL(8.2, 7.1, 32, 8), M.suit, { pos: [0, -17.5, 0], outline: 1.055 });
    mk(arm, BOX(1.0, 27, 1.0), M.gold, { pos: [side * 7.4, -17, 0.4] });
    const elbow = new THREE.Group(); elbow.position.set(0, -33, 0); arm.add(elbow);
    mk(elbow, SPH(10, 8), M.suit, { scale: [7.2, 7.0, 7.2] });
    mk(elbow, CYL(7.2, 6.5, 29, 8), M.suit, { pos: [0, -15.5, 0], outline: 1.055 });
    mk(elbow, CYL(7.9, 8.3, 4.8, 8), M.gold, { pos: [0, -27.6, 0] });            // gold cuff
    mk(elbow, CYL(7.5, 7.7, 2.2, 8), M.crimson, { pos: [0, -24.0, 0] });         // crimson band
    const hand = new THREE.Group(); hand.position.set(0, -32, 0); elbow.add(hand);
    mk(hand, SPH(10, 8), M.obsidian, { scale: [6.6, 7.4, 6.2], outline: 1.08 });
    mk(hand, BOX(10.5, 2.6, 7.8), M.gold, { pos: [0, -1.6, 0.6] });              // gold knuckles
    return { arm, elbow, hand };
  }
  const armR = makeArm(1), armL = makeArm(-1);

  // ---- GAVEL "Palu Lelang" (~92 long, grip at origin, +Y toward head) ------
  const gavel = new THREE.Group(); gavel.name = 'gavel'; gavel.position.set(0, -1.5, 1.6); armR.hand.add(gavel);
  mk(gavel, CYL(3.0, 3.6, 60, 8), M.lacquer, { pos: [0, 21.5, 0], outline: 1.12 });
  mk(gavel, CYL(4.5, 4.5, 9, 8), M.crimson, { pos: [0, 2, 0] });                 // grip wrap
  mk(gavel, CYL(4.4, 4.4, 3.8, 8), M.gold, { pos: [0, 14, 0] });
  mk(gavel, CYL(4.4, 4.4, 3.8, 8), M.gold, { pos: [0, 42, 0] });
  mk(gavel, SPH(10, 8), M.gold, { pos: [0, -11, 0], scale: [5.4, 5.8, 5.4], outline: 1.08 });
  mk(gavel, SPH(8, 6), M.crimsonHi, { pos: [0, -10.5, 4.4], scale: [2.4, 2.4, 1.6] });
  // crimson tassel from the pommel
  const tassel = new THREE.Group(); tassel.position.set(0, -15.5, 0); gavel.add(tassel);
  mk(tassel, SPH(8, 6), M.gold, { pos: [1.6, 0.6, 0], scale: [2.3, 2.3, 2.3] });
  mk(tassel, BOX(2.4, 16, 1.3), M.crimsonHi, { pos: [2.2, -8.6, 0], rot: [0, 0, 0.13], outline: 1.08 });
  mk(tassel, BOX(2.6, 3.6, 1.6), M.gold, { pos: [3.3, -17.2, 0], rot: [0, 0, 0.13] });
  // collar + head block (40 x 23 x 23, end caps to 53 wide)
  mk(gavel, CYL(7.0, 8.8, 4.4, 8), M.goldHi, { pos: [0, 49.8, 0] });
  const gavelHead = mk(gavel, BOX(40, 23.4, 23.4), M.gold, { pos: [0, 60, 0], outline: 1.07 });
  gavelHead.name = 'gavelHead';
  mk(gavel, BOX(40.6, 4.6, 24.0), M.goldHi, { pos: [0, 70.4, 0] });
  mk(gavel, BOX(40.6, 4.2, 24.0), M.goldD, { pos: [0, 50.2, 0] });
  mk(gavel, BOX(4.2, 23.8, 24.3), M.crimson, { pos: [13.2, 60, 0] });
  mk(gavel, BOX(4.2, 23.8, 24.3), M.crimson, { pos: [-13.2, 60, 0] });
  mk(gavel, BOX(7.8, 27.6, 27.6), M.goldL, { pos: [22.8, 60, 0], outline: 1.06 });
  mk(gavel, BOX(7.8, 27.6, 27.6), M.goldL, { pos: [-22.8, 60, 0], outline: 1.06 });
  mk(gavel, BOX(11, 1.5, 1.5), M.goldHi, { pos: [0, 71.9, 12.3] });
  // "Rp" medallions on both faces
  mk(gavel, CYL(7.6, 7.6, 2.0, 16), M.goldHi, { pos: [0, 60, 12.0], rot: [Math.PI / 2, 0, 0] });
  mk(gavel, CYL(7.6, 7.6, 2.0, 16), M.goldHi, { pos: [0, 60, -12.0], rot: [Math.PI / 2, 0, 0] });
  mk(gavel, PLANE(11.2, 11.2), GL.rp, { pos: [0, 60, 13.15] });
  mk(gavel, PLANE(11.2, 11.2), GL.rp, { pos: [0, 60, -13.15], rot: [0, Math.PI, 0] });
  const gavelGlow = glowSprite(0xffc83a, 64, 0.3); gavelGlow.position.set(0, 60, 0); gavel.add(gavelGlow);

  // ---- KERIS (wavy golden blade, grip at origin, blade +Y) -----------------
  const keris = new THREE.Group(); keris.name = 'keris'; keris.position.set(0, -1.5, 1.6); armL.hand.add(keris);
  mk(keris, CYL(3.0, 3.4, 15, 8), M.lacquer, { pos: [0, -2, 0], outline: 1.14 });
  mk(keris, CYL(4.1, 4.1, 2.4, 8), M.gold, { pos: [0, -7.2, 0] });
  mk(keris, CYL(4.1, 4.1, 2.4, 8), M.gold, { pos: [0, 0.8, 0] });
  mk(keris, SPH(10, 8), M.gold, { pos: [0, -11.6, 0], scale: [5.2, 5.6, 5.2], outline: 1.08 });
  mk(keris, SPH(8, 6), M.crimsonHi, { pos: [0, -11.2, 4.3], scale: [2.3, 2.3, 1.6] });
  mk(keris, BOX(17.5, 4.6, 6.8), M.goldHi, { pos: [0, 6.4, 0], outline: 1.07 });
  mk(keris, CONE(3.1, 9.5, 6), M.goldHi, { pos: [7.6, 11.2, 0], rot: [0, 0, -0.6] });
  mk(keris, CONE(3.1, 9.5, 6), M.goldHi, { pos: [-7.6, 11.2, 0], rot: [0, 0, 0.6] });
  mk(keris, SPH(8, 6), M.crimsonHi, { pos: [0, 6.4, 3.9], scale: [2.5, 2.5, 1.7] });
  const bladeGeo = kerisBladeGeo(62, 7, 4.7, 2.6);
  const kerisBlade = mk(keris, bladeGeo, M.keris, { pos: [0, 8.5, 0], outline: 1.07 });
  kerisBlade.name = 'kerisBlade';
  // glowing pamor core
  mk(keris, bladeGeo, GL.kerisHot, { pos: [0, 9.6, 2.15], scale: [0.44, 0.93, 0.34] });
  const kerisGlow = glowSprite(0xffc83a, 60, 0.28); kerisGlow.position.set(0, 48, 0); keris.add(kerisGlow);

  // =======================================================================
  // SPECTRAL ARMS (two shadow tendrils with gold bracelets & talons)
  // =======================================================================
  function makeSpectral(side) {
    const arm = new THREE.Group(); arm.name = 'specArm' + (side > 0 ? 'R' : 'L');
    arm.position.set(side * 20, 41, -13); torso.add(arm);
    mk(arm, SPH(10, 8), M.spec, { scale: [8.0, 7.6, 8.0], outline: 1.07 });
    mk(arm, CYL(7.4, 5.8, 37, 8), M.spec, { pos: [0, -18.5, 0], outline: 1.06 });
    mk(arm, CYL(6.0, 5.6, 3.4, 8), M.specGold, { pos: [0, -9, 0] });
    const elbow = new THREE.Group(); elbow.position.set(0, -37, 0); arm.add(elbow);
    mk(elbow, SPH(9, 7), M.spec, { scale: [6.2, 6.2, 6.2] });
    mk(elbow, CYL(5.8, 4.2, 35, 8), M.spec, { pos: [0, -17.5, 0], outline: 1.06 });
    mk(elbow, CYL(5.2, 5.6, 4.4, 8), M.specGold, { pos: [0, -31.5, 0] });
    const hand = new THREE.Group(); hand.position.set(0, -36, 0); elbow.add(hand);
    mk(hand, SPH(9, 7), M.spec, { scale: [6.0, 6.4, 5.4], outline: 1.09 });
    for (let i = -1; i <= 1; i++) {
      mk(hand, CONE(2.2, 11, 5), M.specGold, { pos: [i * 3.6, -9.6, 0.8 - Math.abs(i) * 0.5], rot: [Math.PI + 0.18, 0, -i * 0.24] });
    }
    mk(hand, CONE(2.0, 9, 5), M.specGold, { pos: [side * 5.6, -3.6, 1.6], rot: [Math.PI * 0.82, 0, side * -0.9] });
    return { arm, elbow, hand };
  }
  const specR = makeSpectral(1), specL = makeSpectral(-1);

  // =======================================================================
  // HEAD (shadow-void face, blazing eyes, enormous grin, peci crown)
  // =======================================================================
  const head = new THREE.Group(); head.name = 'head'; head.position.set(0, 51, 1.0); torso.add(head);
  mk(head, CYL(5.2, 6.6, 10, 8), M.obsidian, { pos: [0, -2.5, -0.4] });                 // neck
  mk(head, SPH(14, 11), M.obsidian, { pos: [0, 12, 0.4], scale: [13.5, 14.6, 12.85], outline: 1.06 });
  mk(head, SPH(14, 10), M.peci, { pos: [0, 5.2, 8.9], scale: [12.9, 6.9, 5.6], outline: 1.05 }); // heavy jaw/muzzle
  // violet cheek rim
  mk(head, SPH(10, 8), M.obsidian, { pos: [0, 2.4, 7.2], scale: [9.4, 4.2, 5.4] });

  // blazing gold eyes (angry slanted almonds) + hot cores + glow sprites
  const eyeR = mk(head, OCTA(), GL.eye, { pos: [5.9, 15.6, 12.25], rot: [0, 0, 0.36], scale: [5.2, 2.15, 1.45] });
  const eyeL = mk(head, OCTA(), GL.eye, { pos: [-5.9, 15.6, 12.25], rot: [0, 0, -0.36], scale: [5.2, 2.15, 1.45] });
  mk(head, OCTA(), GL.eyeHot, { pos: [5.3, 15.5, 12.9], rot: [0, 0, 0.36], scale: [2.3, 1.05, 1.2] });
  mk(head, OCTA(), GL.eyeHot, { pos: [-5.3, 15.5, 12.9], rot: [0, 0, -0.36], scale: [2.3, 1.05, 1.2] });
  const eyeGlowR = glowSprite(0xffc83a, 17, 0.65); eyeGlowR.position.set(5.9, 15.6, 14.6); head.add(eyeGlowR);
  const eyeGlowL = glowSprite(0xffc83a, 17, 0.65); eyeGlowL.position.set(-5.9, 15.6, 14.6); head.add(eyeGlowL);
  // heavy obsidian brows (scowl)
  mk(head, BOX(13.5, 4.0, 4.6), M.obsidian, { pos: [6.2, 19.2, 11.3], rot: [-0.12, 0.12, 0.42], outline: 1.08 });
  mk(head, BOX(13.5, 4.0, 4.6), M.obsidian, { pos: [-6.2, 19.2, 11.3], rot: [-0.12, -0.12, -0.42], outline: 1.08 });
  // glowing gold cracks on the brow/temple
  mk(head, BOX(0.9, 7.0, 0.8), GL.cracks, { pos: [8.4, 21.6, 9.9], rot: [-0.35, 0.2, 0.45] });
  mk(head, BOX(0.9, 5.6, 0.8), GL.cracks, { pos: [-9.6, 20.4, 9.4], rot: [-0.3, -0.2, -0.5] });
  mk(head, BOX(0.8, 4.6, 0.8), GL.cracks, { pos: [2.6, 22.8, 10.9], rot: [-0.2, 0, 0.18] });

  // enormous sinister toothy grin (curved crescent)
  const grin = new THREE.Group(); grin.name = 'grin'; grin.position.set(0, 6.0, 13.55); head.add(grin);
  const GRIN_K = 0.032, GRIN_HW = 11.6;
  const mouthGeo = bandShapeGeo(GRIN_HW, 3.15, -3.25, GRIN_K, 1.7);
  mk(grin, mouthGeo, M.ink, { pos: [0, 0, 0] });
  const teethUpGeo = teethStripGeo(10.7, 2.78, 2.7, GRIN_K, -1, 2.65, 1.5);
  mk(grin, teethUpGeo, M.teeth, { pos: [0, 0, 0.85] });
  const teethLowGeo = teethStripGeo(8.8, -2.9, 2.45, GRIN_K, 1, 2.5, 1.5);
  mk(grin, teethLowGeo, M.teeth, { pos: [0, 0, 0.85] });
  // gold tooth
  mk(grin, BOX(2.25, 2.9, 1.5), M.goldHi, { pos: [5.2, 2.3, 1.15], rot: [0, 0, 0.33] });

  // BLACK PECI (8-gon rotated so a flat face looks forward) + gold band/rim
  const peciR = Math.PI / 8;
  mk(head, CYL(14.9, 13.7, 10.6, 8), M.peci, { pos: [0, 28.7, 0.3], rot: [0, peciR, 0], outline: 1.06 });
  mk(head, CYL(14.7, 14.05, 3.7, 8), M.gold, { pos: [0, 24.5, 0.3], rot: [0, peciR, 0] });
  mk(head, CYL(15.5, 15.1, 2.3, 8), M.goldHi, { pos: [0, 34.0, 0.3], rot: [0, peciR, 0], outline: 1.07 });
  // songket coin studs on the band (front + diagonals)
  mk(head, OCTA(), M.goldL, { pos: [0, 24.5, 14.85], scale: [2.3, 2.3, 1.0] });
  mk(head, OCTA(), M.goldL, { pos: [10.35, 24.5, 10.75], rot: [0, Math.PI / 4, 0], scale: [2.2, 2.2, 1.0] });
  mk(head, OCTA(), M.goldL, { pos: [-10.35, 24.5, 10.75], rot: [0, -Math.PI / 4, 0], scale: [2.2, 2.2, 1.0] });
  mk(head, OCTA(), M.goldL, { pos: [14.35, 24.5, 0.5], rot: [0, Math.PI / 2, 0], scale: [2.1, 2.1, 1.0] });
  mk(head, OCTA(), M.goldL, { pos: [-14.35, 24.5, 0.5], rot: [0, -Math.PI / 2, 0], scale: [2.1, 2.1, 1.0] });

  // CROWN OF GOLD COINS fanning in an arc
  const crown = new THREE.Group(); crown.name = 'crown'; crown.position.set(0, 32.8, 0.6); head.add(crown);
  const coinDefs = [
    [0, 8.5, 0.9, 5.6, 0],
    [-7.0, 7.1, 0.7, 5.0, 0.28], [7.0, 7.1, 0.7, 5.0, -0.28],
    [-12.8, 4.1, 0.45, 4.5, 0.58], [12.8, 4.1, 0.45, 4.5, -0.58],
    [-17.2, -0.4, 0.2, 3.9, 0.88], [17.2, -0.4, 0.2, 3.9, -0.88],
  ];
  const crownCoins = [];
  for (const [cx, cy, cz, cr, rz] of coinDefs) {
    const g = new THREE.Group(); g.position.set(cx, cy, cz); g.rotation.z = rz; crown.add(g);
    mk(g, CYL(cr, cr, 1.7, 12), cr > 5.2 ? M.goldHi : M.gold, { rot: [Math.PI / 2, 0, 0] });
    mk(g, BOX(cr * 0.42, cr * 0.42, 2.1), M.peci, { rot: [0, 0, Math.PI / 4] });
    crownCoins.push({ g, base: cy, ph: cx * 0.07 + cy * 0.05 });
  }

  // GLOWING GOLDEN-EYE EMBLEM (front of the peci, hovering above the band)
  const emblem = new THREE.Group(); emblem.name = 'emblem'; emblem.position.set(0, 28.6, 15.35); head.add(emblem);
  mk(emblem, TOR(10.6, 1.1, 5, 20), M.goldHi, { pos: [0, 0, -1.3] });
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    mk(emblem, OCTA(), M.goldL, { pos: [Math.cos(a) * 11.2, Math.sin(a) * 11.2, -0.9], rot: [0, 0, a - Math.PI / 2], scale: [1.5, 3.4, 0.8] });
  }
  mk(emblem, OCTA(), GL.emblemOut, { pos: [0, 0, 0.2], scale: [8.6, 5.3, 1.5] });
  mk(emblem, OCTA(), GL.emblemIn, { pos: [0, 0, 0.95], scale: [6.0, 3.4, 1.3] });
  mk(emblem, BOX(1.8, 5.0, 1.0), M.ink, { pos: [0, 0, 1.8] });
  const emblemGlow = glowSprite(0xffc83a, 32, 0.55); emblemGlow.position.set(0, 0, 2.6); emblem.add(emblemGlow);

  // =======================================================================
  // AURA: halo rays, orbiting coins/notes, rising wisps, buff aura sprite
  // =======================================================================
  const halo = new THREE.Group(); halo.name = 'halo'; halo.position.set(0, 42, -19); torso.add(halo);
  const haloRays = [];
  function featherGeo(len, w) {
    const s = new THREE.Shape();
    s.moveTo(-w * 0.16, 4); s.quadraticCurveTo(-w * 0.62, len * 0.42, 0, len);
    s.quadraticCurveTo(w * 0.62, len * 0.42, w * 0.16, 4); s.closePath();
    return new THREE.ShapeGeometry(s, 6);
  }
  const HALO_DEF = [[-3, -0.84, 64, 9, 1], [-2, -0.56, 92, 12, 0], [-1, -0.28, 112, 14, 1], [0, 0, 128, 16, 0], [1, 0.28, 112, 14, 1], [2, 0.56, 92, 12, 0], [3, 0.84, 64, 9, 1]];
  for (const [k, ang, len, w, vio] of HALO_DEF) {
    const rg = new THREE.Group(); rg.position.set(k * 1.6, 0, 0); rg.rotation.z = ang; halo.add(rg);
    const keep = (k % 2 !== 0);
    const fm = mk(rg, featherGeo(len, w), keep ? GL.haloV : GL.halo, { pos: [0, 0, 0] });
    fm.renderOrder = 2;
    haloRays.push(rg);
  }
  const haloGlow = glowSprite(0xffb83a, 180, 0.0); haloGlow.position.set(0, 46, -24); haloGlow.material.depthTest = true; torso.add(haloGlow);
  const buffGlow = glowSprite(0x7a35c8, 150, 0.22); buffGlow.position.set(0, 32, -24); torso.add(buffGlow);

  // orbiting coins (root-level, 3D orbit around him)
  const orbitCoins = [];
  const COIN_DEF = [
    [58, 62, 1.00, 0.0, 4.4], [48, 122, 1.35, 1.3, 3.9], [66, 96, 0.85, 2.5, 4.6],
    [44, 150, 1.20, 3.6, 3.6], [62, 36, 0.95, 4.9, 4.1], [52, 88, 1.50, 5.6, 3.4],
  ];
  for (const [rad, y0, sp, ph, r] of COIN_DEF) {
    const pv = new THREE.Group(); group.add(pv);
    const geo = CYL(r, r, 1.5, 12);
    const cm = new THREE.Mesh(geo, Math.abs(r - 4.6) < 0.01 ? M.goldHi : M.gold);
    cm.rotation.x = Math.PI / 2;
    const inner = new THREE.Mesh(BOX(1.6, 1.6, 1.8), M.peci); inner.rotation.z = Math.PI / 4;
    pv.add(cm, inner);
    orbitCoins.push({ pv, rad, y0, sp, ph });
  }
  // orbiting banknotes
  const orbitNotes = [];
  const NOTE_DEF = [[66, 136, 0.72, 0.4, 16, 8.6], [56, 70, 0.95, 2.3, 14, 7.5], [74, 104, 0.60, 4.2, 17, 9.0], [50, 28, 1.10, 5.3, 13, 7.0]];
  for (const [rad, y0, sp, ph, w, h] of NOTE_DEF) {
    const m = new THREE.Mesh(PLANE(w, h), GL.bill); m.position.set(0, y0, 0); group.add(m);
    orbitNotes.push({ m, rad, y0, sp, ph });
  }
  // rising corruption wisps (violet + gold)
  const wisps = [];
  const WISP_DEF = [
    [-44, 0.34, 34, 0.24, 1.25, 0], [46, 1.80, 30, 0.31, 1.10, 0], [34, 3.1, 46, 0.20, 1.35, 0],
    [-36, 4.3, 44, 0.27, 1.25, 0], [-16, 5.3, 52, 0.22, 1.15, 1], [18, 2.5, 50, 0.29, 1.10, 1],
    [52, 4.9, 38, 0.25, 1.0, 0], [-54, 2.2, 40, 0.21, 1.05, 1],
  ];
  for (const [x0, a0, rad, spd, sc, gold] of WISP_DEF) {
    const m = new THREE.Mesh(OCTA(), gold ? GL.wispG : GL.wispV);
    m.renderOrder = 4; group.add(m);
    wisps.push({ m, x0, a0, rad, spd, sc });
  }
  // spawn smoke puffs (dark violet, depth-tested)
  const smokePuffs = [];
  // explicit billow layout: additive violet mist in front + ink-dark puffs for contrast
  const PUFF_DEF = [
    [-52, 16, 34, 0], [50, 12, 36, 1], [-16, 54, 30, 1], [26, 60, 26, 0],
    [-2, 6, 60, 0], [-74, 48, 10, 0], [72, 44, 8, 1], [8, 24, 66, 1],
  ];
  for (let i = 0; i < PUFF_DEF.length; i++) {
    const [px, py, pz, dark] = PUFF_DEF[i];
    const s = glowSprite(dark ? 0x0b0614 : 0xb46bff, 74, 0.0, dark ? THREE.NormalBlending : THREE.AdditiveBlending);
    s.material.depthTest = true;
    s.position.set(px, py, pz);
    group.add(s); smokePuffs.push({ s, dark, bx: px, by: py, bz: pz, ph: i * 0.9 });
  }
  // shimmer overlay + cast burst + slam impact FX
  const shimmerGlow = glowSprite(0xa35bff, 210, 0.0); shimmerGlow.position.set(0, 92, -6); group.add(shimmerGlow);
  const burst = glowSprite(0xffc83a, 80, 0.0); burst.position.set(0, 112, 104); group.add(burst);
  const burstCore = glowSprite(0xfff6d0, 40, 0.0); burstCore.position.set(0, 112, 108); group.add(burstCore);
  const burstRing = new THREE.Mesh(TOR(20, 2.2, 5, 28), GL.ringB); burstRing.position.set(0, 112, 98); burstRing.renderOrder = 5; group.add(burstRing);
  const starMat = basicMat(0xfff2b0, { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const burstStar = new THREE.Group(); burstStar.position.set(-8, 112, 114); burstStar.renderOrder = 6; group.add(burstStar);
  mk(burstStar, OCTA(), starMat, { scale: [48, 4.6, 1.5] });
  mk(burstStar, OCTA(), starMat, { scale: [4.6, 34, 1.5] });
  mk(burstStar, OCTA(), starMat, { scale: [28, 3.4, 1.5], rot: [0, 0, Math.PI / 4] });
  mk(burstStar, OCTA(), starMat, { scale: [28, 3.4, 1.5], rot: [0, 0, -Math.PI / 4] });
  burstStar.visible = false;
  const slamRing = new THREE.Mesh(TOR(18, 2.6, 5, 28), GL.ringS); slamRing.rotation.x = -Math.PI / 2; slamRing.position.set(32, 2.6, 88); slamRing.renderOrder = 5; group.add(slamRing);
  const slamRing2 = new THREE.Mesh(TOR(11, 1.8, 5, 24), GL.ringS2); slamRing2.rotation.x = -Math.PI / 2; slamRing2.position.set(32, 2.8, 88); slamRing2.renderOrder = 5; group.add(slamRing2);
  const slamFlash = glowSprite(0xffd24a, 100, 0.0); slamFlash.position.set(38, 26, 100); group.add(slamFlash);
  const slamCore = glowSprite(0xfff8e0, 42, 0.0); slamCore.position.set(40, 22, 102); group.add(slamCore);

  // =======================================================================
  // ANIMATION STATE
  // =======================================================================
  const S = {}; for (const k of KEYS) S[k] = BASE[k];
  let walkPhase = 0.7, orbitT = 0.8;

  function update(e, time, dt) {
    const anim = (e && e.anim) || 'idle';
    const atRaw = e && typeof e.animT === 'number' && isFinite(e.animT) ? e.animT : 0;
    const at = clamp(atRaw, 0, 1);
    let d = dt === undefined ? 1 / 60 : +dt;
    if (!(d > 0)) d = 0; else if (d > 0.05) d = 0.05;
    const tm = typeof time === 'number' && isFinite(time) ? time : 0;
    const ak = (e && e.attackKind) || '';
    const rage = !!(e && (e.enraged || e.rage));
    if (anim === 'walk') walkPhase += d * 4.4;

    // reset targets to neutral idle base
    const T = TGT; for (let i = 0; i < KEYS.length; i++) { const k = KEYS[i]; T[k] = BASE[k]; }

    // ---- idle: floating regal menace --------------------------------------
    const bobI = Math.sin(tm * 1.75);
    T.bY = 1.6 + bobI * 2.0;
    T.bRX = 0.02 + Math.sin(tm * 1.75 + 0.4) * 0.018;
    T.bRZ = Math.sin(tm * 0.9) * 0.02;
    T.bRY = Math.sin(tm * 0.55) * 0.05;
    T.tRX = 0.02 + Math.sin(tm * 1.75 + 0.8) * 0.022;
    T.tRY = Math.sin(tm * 0.6 + 0.3) * 0.06;
    T.tSY = 1 + Math.sin(tm * 1.75 + 0.5) * 0.012;
    T.hRX = 0.06 + Math.sin(tm * 1.3 + 0.9) * 0.026;
    T.hRY = Math.sin(tm * 0.72 + 0.4) * 0.15;
    T.hRZ = Math.sin(tm * 0.9 + 1.7) * 0.035;
    // gavel held upright like a scepter, keris angled out, both breathing
    T.aRRZ = 0.90 + Math.sin(tm * 1.1) * 0.035; T.aRRX = 0.15 + bobI * 0.025; T.eR = -1.92 + Math.sin(tm * 1.4) * 0.045;
    T.wR = 1.77 - Math.sin(tm * 1.4) * 0.045 - (T.aRRX - 0.15) - (T.eR + 1.92);
    T.aLRZ = -0.56 - Math.sin(tm * 1.1 + 0.6) * 0.035; T.aLRX = -0.32 + Math.sin(tm * 1.3 + 0.5) * 0.04; T.eL = -0.92 + Math.sin(tm * 1.6 + 1) * 0.05;
    T.wL = 0.99 - Math.sin(tm * 1.6 + 1) * 0.05 - (T.aLRX + 0.32) - (T.eL + 0.92);
    T.sRRZ = 1.08 + Math.sin(tm * 1.25) * 0.10; T.sRRX = -0.42 + Math.sin(tm * 1.05 + 0.6) * 0.14; T.sRE = -0.98 + Math.sin(tm * 1.55 + 0.8) * 0.18;
    T.sLRZ = -1.08 - Math.sin(tm * 1.25 + 0.9) * 0.10; T.sLRX = -0.42 + Math.sin(tm * 1.05 + 1.9) * 0.14; T.sLE = -0.98 + Math.sin(tm * 1.55 + 2.1) * 0.18;
    T.capeX = 0.58 + Math.sin(tm * 1.3) * 0.05; T.capeSp = 1.0 + Math.sin(tm * 1.0 + 0.7) * 0.05;
    T.eye = 1.0 + Math.sin(tm * 2.2) * 0.06; T.emblem = 1.0 + Math.sin(tm * 2.2 + 0.5) * 0.08;
    T.aura = 0.78 + Math.sin(tm * 1.6) * 0.06; T.gnd = 0.8 + Math.sin(tm * 1.6 + 0.4) * 0.06;
    T.grin = 1.0 + Math.sin(tm * 1.4 + 0.2) * 0.015;

    // ---- walk: gliding strut ---------------------------------------------
    if (anim === 'walk') {
      const ph = walkPhase, sw = Math.sin(ph), cw = Math.cos(ph), step = Math.abs(cw);
      T.bY = 0.6 + bobI * 1.0 - step * 1.8;
      T.bRX = -0.035 + step * 0.015; T.bRZ = sw * 0.045; T.bRY = sw * 0.07;
      T.tRX = -0.05 + step * 0.02; T.tRY = -sw * 0.11; T.tRZ = -sw * 0.045;
      T.hRX = 0.05; T.hRY = sw * 0.06; T.hRZ = -sw * 0.03;
      T.lRX = -sw * 0.42; T.kR = Math.max(0, sw) * 0.62; T.fR = Math.max(0, sw) * 0.2;
      T.lLX = sw * 0.42; T.kL = Math.max(0, -sw) * 0.62; T.fL = Math.max(0, -sw) * 0.2;
      T.lRZ = 0.08; T.lLZ = -0.08;
      T.aRRZ = 0.86 + sw * 0.045; T.aRRX = 0.14 - sw * 0.06; T.eR = -1.92; T.wR = -0.02 - (T.aRRX + T.eR);
      T.aLRZ = -0.58 + sw * 0.05; T.aLRX = -0.36 - sw * 0.14; T.eL = -0.95 + sw * 0.08; T.wL = -0.28 - (T.aLRX + T.eL);
      T.capeX = 0.72 + sw * 0.05; T.capeSp = 1.04; T.tailX = 0.24 + Math.sin(ph * 2) * 0.04;
      T.aura = 0.85; T.eye = 1.08; T.emblem = 1.08; T.gnd = 0.88; T.halo = 0.12; T.orbit = 1.15;
    }

    // ---- windup -----------------------------------------------------------
    else if (anim === 'windup') {
      const u = easeOutCubic(at);
      if (ak === 'lari' || ak === 'teleport' || ak === 'charge') {
        const tr = Math.sin(tm * 34) * 0.02;
        T.bY = -10 + tr; T.bZ = -4; T.bRX = 0.26; T.tRX = 0.15; T.tRY = 0.08;
        T.hRX = -0.28; T.hRY = -0.08;
        T.lRX = -0.66; T.kR = 1.0; T.fR = -0.3; T.lRZ = 0.16;
        T.lLX = 0.28; T.kL = 0.56; T.fL = 0.05; T.lLZ = -0.16;
        T.aRRX = 0.86; T.aRRZ = 0.46; T.eR = -0.72; T.wR = -0.9 - (T.aRRX + T.eR);
        T.aLRX = -1.14; T.aLRZ = -0.2; T.eL = -0.26; T.wL = 1.25 - (T.aLRX + T.eL);
        T.sRRZ = 1.08; T.sRRX = 0.82; T.sRE = -0.5; T.sRRY = 0.25;
        T.sLRZ = -1.08; T.sLRX = 0.82; T.sLE = -0.5; T.sLRY = -0.25;
        T.capeX = 1.16; T.capeSp = 0.72; T.tailX = 0.55;
        T.aura = 1.2; T.eye = 1.3; T.emblem = 1.25; T.gnd = 1.1; T.halo = 0.24;
        T.shimmer = 0.9 + 0.1 * Math.sin(tm * 30); T.orbit = 1.5; T.crown = 1.03; T.grin = 1.06; T.jitter = 0.35;
      } else if (ak === 'bribes' || ak === 'cast' || ak === 'summon') {
        const tr = Math.sin(tm * 26) * 0.015 * u;
        const bothUp = ak === 'cast';
        T.bY = 2.5; T.bRX = -0.07; T.tRX = -0.08; T.tSY = 1.02;
        T.tRY = -0.09; T.hRX = -0.07; T.hRY = 0.07;
        // keris arm raised high
        T.aLRX = -2.28 + tr; T.aLRZ = -0.44; T.eL = 0.44; T.wL = -0.12 - (T.aLRX + T.eL);
        if (bothUp || ak === 'summon') { T.aRRX = -2.08 - tr; T.aRRZ = 0.5; T.eR = 0.34; T.wR = -0.25 - (T.aRRX + T.eR); }
        else { T.aRRX = -0.72; T.aRRZ = 0.86 + tr; T.eR = -0.52; T.wR = -0.35 - (T.aRRX + T.eR); }
        T.sRRZ = 1.56 + Math.sin(tm * 3.1) * 0.07; T.sRRX = -0.46; T.sRE = -0.80;
        T.sLRZ = -1.56 - Math.sin(tm * 3.1 + 0.7) * 0.07; T.sLRX = -0.46; T.sLE = -0.80;
        T.capeX = 0.86 + 0.06 * u; T.capeSp = 1.24; T.tailX = 0.3;
        T.aura = 1.05 + 0.2 * u; T.eye = 1.28; T.emblem = 1.3 + 0.25 * u; T.crown = 1.03 + 0.05 * u;
        T.halo = 0.34 + 0.18 * u; T.gnd = 1.1 + 0.15 * u; T.orbit = 1.45; T.grin = 1.08;
      } else { // gavel / slam / default: gavel raised overhead
        const tr = Math.sin(tm * 30) * 0.02 * u;
        T.bY = 1.5; T.bZ = -3; T.bRX = -0.10; T.tRX = -0.10; T.tRY = 0.16; T.tSY = 1.02;
        T.hRX = -0.06; T.hRY = -0.12;
        T.lRX = -0.2; T.kR = 0.22; T.fR = -0.02; T.lRZ = 0.15;
        T.lLX = 0.16; T.kL = 0.14; T.fL = 0.06; T.lLZ = -0.15;
        T.aRRX = -2.56 + tr; T.aRRZ = 0.30; T.eR = 0.62; T.wR = -0.62 - (T.aRRX + T.eR);
        T.aLRX = -0.5; T.aLRZ = -0.76; T.eL = -1.08; T.wL = -0.1 - (T.aLRX + T.eL);
        T.sRRZ = 1.28 + Math.sin(tm * 2.8) * 0.06; T.sRRX = -0.34; T.sRE = -0.74;
        T.sLRZ = -1.22 - Math.sin(tm * 2.8 + 0.8) * 0.06; T.sLRX = -0.42; T.sLE = -0.82;
        T.capeX = 0.8 + 0.05 * u; T.capeSp = 1.18; T.tailX = 0.34;
        T.aura = 1.02 + 0.14 * u; T.eye = 1.26; T.emblem = 1.26 + 0.14 * u; T.crown = 1.04;
        T.halo = 0.2 + 0.08 * u; T.gnd = 1.0; T.orbit = 1.3; T.grin = 1.07;
      }
    }

    // ---- attack -----------------------------------------------------------
    else if (anim === 'attack') {
      if (ak === 'cast' || ak === 'bribes' || ak === 'summon') {
        const thrust = easeOutCubic(clamp(at / 0.26, 0, 1));
        const settle = at > 0.62 ? easeInOut((at - 0.62) / 0.38) : 0;
        const a = thrust * (1 - 0.16 * settle);
        const tr = Math.sin(tm * 38) * 0.018 * a;
        if (ak === 'summon') {
          void tr;
          // sweeping arms wide, halo + coins spin
          T.bY = 3.5 * a; T.bZ = 3 * a; T.bRX = -0.1 * a; T.tRX = -0.1 * a; T.tSY = 1 + 0.03 * a;
          T.hRX = -0.16 * a;
          T.lRZ = 0.07 + 0.14 * a; T.lLZ = -0.07 - 0.14 * a; T.kR = 0.08 * a; T.kL = 0.08 * a;
          T.aRRZ = lerp(0.5, 1.36, a) + tr; T.aRRX = -0.42 * a; T.eR = -0.34 * a; T.wR = -0.22 - (T.aRRX + T.eR);
          T.aLRZ = -lerp(0.5, 1.36, a) - tr; T.aLRX = -0.42 * a; T.eL = -0.34 * a; T.wL = -0.22 - (T.aLRX + T.eL);
          T.sRRZ = 1.95; T.sRRX = 0.05; T.sRE = -0.45; T.sLRZ = -1.95; T.sLRX = 0.05; T.sLE = -0.45;
          const k = clamp(at / 0.3, 0, 1);
          T.halo = 0.95 * k; T.capeX = 1.02; T.capeSp = 1.34; T.aura = 1.4; T.eye = 1.5; T.emblem = 1.5; T.crown = 1.11;
          T.gnd = 1.35; T.orbit = 1.9; T.grin = 1.15; T.burst = 0.34 * k;
        } else {
          // cast/bribes: both arms thrust forward, gold burst
          T.bY = -3.5 * a; T.bZ = 9.5 * a; T.bRX = 0.14 * a; T.tRX = 0.10 * a; T.tRY = 0;
          T.hRX = -0.05 * a - 0.02; T.hRY = 0;
          T.lRX = -0.26 * a; T.kR = 0.34 * a; T.fR = -0.12 * a; T.lRZ = 0.07 + 0.13 * a;
          T.lLX = 0.24 * a; T.kL = 0.12 * a; T.fL = 0.14 * a; T.lLZ = -0.07 - 0.13 * a;
          T.aRRX = -1.72 + tr; T.aRRZ = 0.58; T.eR = -0.50; T.wR = 0.92 - (T.aRRX + T.eR);
          T.aLRX = -1.50 - tr; T.aLRZ = -0.25; T.eL = -0.16; T.wL = 1.32 - (T.aLRX + T.eL);
          T.sRRZ = 0.48; T.sRRX = -1.24; T.sRE = -0.34; T.sRRY = 0.28;
          T.sLRZ = -0.48; T.sLRX = -1.24; T.sLE = -0.34; T.sLRY = -0.28;
          T.capeX = 1.02; T.capeSp = 1.3; T.tailX = 0.5;
          T.burst = at < 0.16 ? 0 : (at < 0.34 ? (at - 0.16) / 0.18 : clamp(1 - (at - 0.34) / 0.42, 0, 1));
          T.halo = 0.62 + 0.1 * a; T.aura = 1.38; T.eye = 1.52; T.emblem = 1.52; T.crown = 1.1;
          T.gnd = 1.35; T.orbit = 1.85; T.grin = 1.15;
        }
      } else if (ak === 'charge' || ak === 'lari' || ak === 'teleport') {
        // lunging dash pose
        const lunge = easeOutCubic(clamp(at / 0.22, 0, 1));
        const settle = at > 0.72 ? easeInOut((at - 0.72) / 0.28) : 0;
        const a = lunge * (1 - 0.16 * settle);
        T.bZ = 20 * a; T.bY = -11 * a; T.bRX = 0.42 * a; T.tRX = 0.14 * a; T.tRY = 0.06 * a;
        T.hRX = 0.05 - 0.36 * a; T.hRY = -0.06 * a;
        T.lRX = -0.72 * a; T.kR = 0.96 * a; T.fR = -0.3 * a; T.lRZ = 0.07 + 0.13 * a;
        T.lLX = 0.55 * a; T.kL = 0.16 * a; T.fL = 0.5 * a; T.lLZ = -0.07 - 0.13 * a;
        T.aRRX = 0.95 * a + 0.12; T.aRRZ = 0.55; T.eR = -0.65; T.wR = -1.05 - (T.aRRX + T.eR);
        T.aLRX = -1.46 * a; T.aLRZ = -0.15; T.eL = -0.15; T.wL = 1.38 - (T.aLRX + T.eL);
        T.sRRZ = 1.16; T.sRRX = 0.76; T.sRE = -0.56; T.sLRZ = -1.16; T.sLRX = 0.76; T.sLE = -0.56;
        T.capeX = 1.28; T.capeSp = 0.72; T.tailX = 0.62;
        T.shimmer = 0.85; T.aura = 1.36; T.eye = 1.42; T.emblem = 1.34; T.halo = 0.3; T.burst = 0;
        T.gnd = 1.2; T.orbit = 1.6; T.crown = 1.06; T.grin = 1.1; T.jitter = 0.45;
      } else {
        // gavel / slam: overhead slam with shockwave
        const swing = easeOutCubic(clamp(at / 0.3, 0, 1));
        const settle = at > 0.62 ? easeInOut((at - 0.62) / 0.38) : 0;
        const a = swing * (1 - 0.2 * settle);
        const tr = Math.sin(tm * 44) * 0.015 * a * (1 - settle);
        T.bZ = 11 * a; T.bY = -5 * a; T.bRX = 0.14 * a; T.tRX = 0.02 + 0.11 * a; T.tRY = 0.16 - 0.28 * a; T.tSY = 1 + 0.03 * a;
        T.hRX = 0.05 - 0.12 * a; T.hRY = 0.06 * a; T.hRZ = -0.04 * a;
        T.lRX = -0.5 * a; T.kR = 0.12 + 0.72 * a; T.fR = -0.26 * a; T.lRZ = 0.07 + 0.15 * a;
        T.lLX = 0.05 + 0.48 * a; T.kL = 0.06 + 0.1 * a; T.fL = 0.4 * a; T.lLZ = -0.07 - 0.15 * a;
        T.aRRX = lerp(-2.56, -0.82, a) + tr; T.aRRZ = 0.17; T.eR = lerp(0.62, -0.28, a); T.wR = 2.30 - (T.aRRX + T.eR);
        T.aLRX = 0.12 * a; T.aLRZ = -0.74; T.eL = -0.86; T.wL = -0.62 - (T.aLRX + T.eL);
        T.sRRZ = 0.86; T.sRRX = -0.8 * a - 0.2; T.sRE = -0.52; T.sLRZ = -0.86; T.sLRX = -0.8 * a - 0.2; T.sLE = -0.52;
        T.capeX = 0.95; T.capeSp = 1.0 + 0.3 * a; T.tailX = 0.12 + 0.4 * a;
        T.slam = at < 0.24 ? 0 : (at < 0.32 ? (at - 0.24) / 0.08 : clamp(1 - (at - 0.32) / 0.44, 0, 1));
        T.aura = 1.28; T.eye = 1.48; T.emblem = 1.44; T.crown = 1.08; T.grin = 1.14;
        T.halo = 0.4 * a; T.gnd = 1.22; T.orbit = 1.5; T.burst = 0;
      }
    }

    // ---- roar -------------------------------------------------------------
    else if (anim === 'roar') {
      const k = easeOutCubic(clamp(at / 0.28, 0, 1));
      const relax = at > 0.82 ? 1 - 0.22 * easeInOut((at - 0.82) / 0.18) : 1;
      const a = k * relax, tr = Math.sin(tm * 24) * 0.02 * a;
      T.bY = 6 * a; T.bRX = -0.12 * a; T.tRX = 0.02 - 0.17 * a; T.tSY = 1 + 0.045 * a;
      T.hRX = 0.05 - 0.40 * a; T.hRY = 0; T.hRZ = 0;
      T.lRZ = 0.07 + 0.16 * a; T.lLZ = -0.07 - 0.16 * a; T.kR = 0.06 * a; T.kL = 0.06 * a; T.fR = 0.16 * a; T.fL = 0.16 * a;
      T.aRRX = -0.50 * a + 0.1 * (1 - a) + tr; T.aRRZ = 0.34 + 0.84 * a; T.eR = -0.32 * a - 0.3 * (1 - a); T.wR = -0.45 - (T.aRRX + T.eR);
      T.aLRX = -0.50 * a + 0.1 * (1 - a) - tr; T.aLRZ = -(0.34 + 0.84 * a); T.eL = -0.32 * a - 0.3 * (1 - a); T.wL = -0.45 - (T.aLRX + T.eL);
      T.sRRZ = 1.08 + 0.96 * a + Math.sin(tm * 5) * 0.035 * a; T.sRRX = -0.42 + 0.42 * a; T.sRE = -0.98 + 0.6 * a; T.sRRY = 0.22 - 0.22 * a;
      T.sLRZ = -(1.08 + 0.96 * a + Math.sin(tm * 5 + 0.8) * 0.035 * a); T.sLRX = -0.42 + 0.42 * a; T.sLE = -0.98 + 0.6 * a; T.sLRY = -0.22 + 0.22 * a;
      T.capeX = 0.58 + 0.5 * a; T.capeSp = 1.0 + 0.58 * a; T.tailX = 0.12 + 0.34 * a;
      T.halo = a; T.aura = 0.78 + 0.62 * a; T.eye = 1.0 + 0.68 * a; T.emblem = 1.0 + 0.68 * a; T.crown = 1 + 0.15 * a;
      T.grin = 1 + 0.19 * a; T.gnd = 0.8 + 0.62 * a; T.orbit = 1 + 0.95 * a; T.burst = 0; T.jitter = 0.75 * a;
    }

    // ---- hit --------------------------------------------------------------
    else if (anim === 'hit') {
      const dd = Math.pow(1 - clamp(at, 0, 1), 1.3), tr = Math.sin(tm * 42) * 0.02 * dd;
      T.bZ = -8.5 * dd; T.bRX = -0.17 * dd; T.bRZ = 0.05 * dd; T.bY = 1.5 * dd;
      T.tRX = 0.02 - 0.15 * dd; T.tRY = 0.09 * dd; T.tRZ = 0.08 * dd; T.tSY = 1 - 0.02 * dd;
      T.hRX = 0.05 - 0.27 * dd; T.hRY = -0.12 * dd; T.hRZ = 0.15 * dd;
      T.lRX = 0.12 * dd; T.kR = 0.18 * dd; T.fR = -0.08 * dd; T.lRZ = 0.1;
      T.lLX = -0.16 * dd; T.kL = 0.2 * dd; T.lLZ = -0.1;
      T.aRRX = 0.22 + 0.44 * dd + tr; T.aRRZ = 0.30 + 0.46 * dd; T.eR = -2.05 + 0.64 * dd; T.wR = -0.85 * dd - (T.aRRX + T.eR);
      T.aLRX = -0.32 + 0.42 * dd - tr; T.aLRZ = -0.52 - 0.52 * dd; T.eL = -0.92 + 0.5 * dd; T.wL = -0.72 * dd - (T.aLRX + T.eL);
      T.sRRZ = 0.95 + 0.32 * dd; T.sRRX = -0.45 + 0.55 * dd; T.sRE = -1.0 + 0.3 * dd;
      T.sLRZ = -0.95 - 0.32 * dd; T.sLRX = -0.45 + 0.55 * dd; T.sLE = -1.0 + 0.3 * dd;
      T.eyeOpen = 1 - 0.8 * dd; T.eye = 1 - 0.25 * dd; T.emblem = 1 - 0.48 * dd; T.crown = 1 - 0.06 * dd;
      T.aura = 0.75 - 0.2 * dd; T.gnd = 0.8 - 0.22 * dd; T.capeX = 0.58 - 0.22 * dd; T.capeSp = 1.0 - 0.15 * dd;
      T.halo = 0.18 * dd; T.grin = 1 - 0.1 * dd; T.orbit = 0.7; T.specA = 1 - 0.25 * dd;
    }

    // ---- stagger: slouched, dazed, glitching ------------------------------
    else if (anim === 'stagger') {
      const w1 = Math.sin(tm * 6.8), w2 = Math.sin(tm * 5.1 + 1.1), w3 = Math.sin(tm * 9.7 + 0.3);
      const glitch = Math.abs(Math.sin(tm * 43) * Math.sin(tm * 17.3));
      T.bY = -3.6 + w1 * 0.9; T.bRX = 0.17 + w2 * 0.045; T.bRZ = w1 * 0.055; T.bZ = -2.0;
      T.tRX = 0.02 + 0.27 + w2 * 0.05; T.tRY = w1 * 0.09 + 0.05; T.tRZ = -w1 * 0.07;
      T.hRX = 0.05 + 0.4 + w2 * 0.07; T.hRY = w3 * 0.14; T.hRZ = w1 * 0.17;
      T.lRX = -0.3 + w1 * 0.04; T.kR = 0.5; T.fR = -0.06; T.lRZ = 0.15;
      T.lLX = -0.12 - w1 * 0.04; T.kL = 0.46; T.fL = 0.03; T.lLZ = -0.15;
      T.aRRX = -0.12 + w1 * 0.05; T.aRRZ = 0.38; T.eR = -0.42 + w2 * 0.06; T.wR = 2.02 - (T.aRRX + T.eR);
      T.aLRX = 0.14 - w1 * 0.04; T.aLRZ = -0.36; T.eL = -0.34 + w2 * 0.05; T.wL = 2.25 - (T.aLRX + T.eL);
      T.sRRZ = 0.44 + w1 * 0.06; T.sRRX = 0.14 + w2 * 0.05; T.sRE = -0.3;
      T.sLRZ = -0.44 + w1 * 0.06; T.sLRX = 0.14 - w2 * 0.05; T.sLE = -0.3;
      T.eye = 0.55 + 0.14 * w3; T.eyeOpen = 0.52 + 0.1 * w2; T.emblem = 0.42 + 0.1 * w2; T.crown = 0.96;
      T.aura = 0.4 + 0.08 * w1; T.gnd = 0.55; T.halo = 0; T.capeX = 0.24 + w2 * 0.035; T.capeSp = 0.72; T.tailX = 0.05;
      T.grin = 0.93 + 0.045 * w1; T.specA = 0.52; T.orbit = 0.42;
      T.shimmer = 0.5 + 0.35 * glitch; T.jitter = 0.65 + 0.6 * glitch;
    }

    // ---- spawn: rise from smoke -------------------------------------------
    else if (anim === 'spawn') {
      const p = clamp(at, 0, 1), rise = easeOutCubic(p), inv = 1 - rise;
      const sm = 1 - easeInOut(clamp((p - 0.4) / 0.6, 0, 1));
      T.directY = -76 * inv;
      T.bY = -4 * inv; T.bRX = 0.03 + 0.2 * inv; T.tRX = 0.02 + 0.24 * inv; T.hRX = 0.05 + 0.3 * inv;
      T.lRX = -0.34 * inv; T.kR = 0.68 * inv; T.fR = -0.18 * inv; T.lRZ = 0.07 + 0.1 * inv;
      T.lLX = -0.18 * inv; T.kL = 0.58 * inv; T.fL = -0.12 * inv; T.lLZ = -0.07 - 0.1 * inv;
      T.aRRX = 0.22 + 0.45 * inv; T.aRRZ = 0.30 + 0.44 * inv; T.eR = -2.05 + 0.5 * inv; T.wR = (-0.2 - 0.55 * inv) - (T.aRRX + T.eR);
      T.aLRX = -0.32 + 0.5 * inv; T.aLRZ = -0.52 - 0.4 * inv; T.eL = -0.92 + 0.36 * inv; T.wL = (-0.25 - 0.45 * inv) - (T.aLRX + T.eL);
      T.sRRZ = 1.16 + 0.22 * inv; T.sRRX = -0.32; T.sRE = -0.72; T.sLRZ = -1.16 - 0.22 * inv; T.sLRX = -0.32; T.sLE = -0.72;
      T.capeX = 0.58 + 0.26 * inv; T.capeSp = 0.84 + 0.1 * rise; T.tailX = 0.12 + 0.2 * inv;
      T.smoke = sm * sm; T.aura = 0.8 + 0.3 * inv; T.gnd = 0.62 + 0.5 * inv; T.halo = 0.32 * Math.sin(p * Math.PI);
      T.eye = 0.85 + 0.32 * inv; T.emblem = 1.0 + 0.3 * inv; T.crown = 1 + 0.05 * inv; T.grin = 1 + 0.06 * inv;
      T.shimmer = 0.32 * inv; T.orbit = 1.25;
    }

    // ---- enraged / exposed modifiers --------------------------------------
    if (rage) {
      T.aura *= 1.22; T.eye *= 1.12; T.emblem *= 1.1; T.crown *= 1.035; T.capeX += 0.06; T.orbit *= 1.15;
      T.gnd *= 1.08; T.grin *= 1.025;
    }
    if (e && e.exposedT > 0) { T.eye *= 0.86; T.emblem *= 0.8; T.aura *= 0.9; }

    // wrist Z counter-rotation keeps gavel/keris upright when an arm spreads sideways
    T.wRRZ = -T.aRRZ * 1.42; T.wLRZ = -T.aLRZ * 1.12;

    // ---- smooth towards targets -------------------------------------------
    for (let i = 0; i < KEYS.length; i++) {
      const k = KEYS[i], lam = LAMBDA[k] || 11;
      S[k] = damp(S[k], T[k], lam, d);
    }
    orbitT += d * (0.55 + 0.45 * S.orbit);

    applyState(tm);
  }

  // (targets scratch object lives outside update to avoid allocations)
  const TGT = {}; for (const k of KEYS) TGT[k] = BASE[k];

  // ---- apply current smoothed state to the rig -----------------------------
  function applyState(tm) {
    const s = S;
    // body: hover/bob/lean/jitter/rise
    body.position.set((Math.sin(tm * 47) + Math.sin(tm * 61.3) * 0.6) * 0.55 * s.jitter, s.directY + s.bY, s.bZ);
    body.rotation.set(s.bRX, s.bRY, s.bRZ);
    torso.rotation.set(s.tRX, s.tRY, s.tRZ);
    torso.scale.set(1, s.tSY, 1);
    head.rotation.set(s.hRX, s.hRY, s.hRZ);

    // legs
    legR.hip.rotation.set(s.lRX, 0, s.lRZ); legR.knee.rotation.x = s.kR;
    legL.hip.rotation.set(s.lLX, 0, s.lLZ); legL.knee.rotation.x = s.kL;
    legR.foot.rotation.x = s.fR; legL.foot.rotation.x = s.fL;

    // main arms
    armR.arm.rotation.set(s.aRRX, s.aRRY, s.aRRZ); armR.elbow.rotation.set(s.eR, 0, s.eRRZ); armR.hand.rotation.set(s.wR, 0, s.wRRZ);
    armL.arm.rotation.set(s.aLRX, s.aLRY, s.aLRZ); armL.elbow.rotation.set(s.eL, 0, s.eLRZ); armL.hand.rotation.set(s.wL, 0, s.wLRZ);
    // spectral arms
    specR.arm.rotation.set(s.sRRX, s.sRRY, s.sRRZ); specR.elbow.rotation.set(s.sRE, 0, s.sREZ);
    specL.arm.rotation.set(s.sLRX, s.sLRY, s.sLRZ); specL.elbow.rotation.set(s.sLE, 0, s.sLEZ);
    M.spec.opacity = 0.9 * clamp(s.specA, 0.2, 1.2);
    M.specGold.emissiveIntensity = 0.35 + 0.6 * clamp(s.specA, 0, 1.2);

    // cloth ------------------------------------------------------------------
    const wave = tm * 2.2;
    for (let i = 0; i < 5; i++) {
      const st = capeStrips[i], k = st.k;
      const amp = 0.07 + 0.05 * clamp(s.capeX, 0, 1.3) + (i % 2 ? 0.025 : 0);
      st.g.rotation.x = (k === 0 ? 0.06 : 0) + Math.sin(wave + i * 0.95) * amp;
      st.g.rotation.z = k * 0.30 * s.capeSp + Math.sin(tm * 1.5 + i * 0.72 + 0.5) * 0.065 * s.capeSp;
      st.g.rotation.y = Math.sin(tm * 1.75 + i * 1.1) * 0.11;
      // banknote flutter
      st.note.rotation.set(Math.sin(tm * 3.2 + st.seed) * 0.25, Math.sin(tm * 2.4 + st.seed * 1.7) * 0.55, Math.sin(tm * 2.9 + st.seed * 0.6) * 0.22);
      st.note2.rotation.set(Math.sin(tm * 3.0 + st.seed + 1) * 0.2, Math.PI + Math.sin(tm * 2.2 + st.seed) * 0.5, Math.sin(tm * 2.6 + st.seed) * 0.2);
    }
    capeRoot.rotation.x = s.capeX;
    tailC.rotation.x = s.tailX + Math.sin(tm * 2.0 + 0.3) * 0.045;
    tailR.rotation.x = s.tailX * 0.8 + Math.sin(tm * 2.1 + 1.2) * 0.04;
    tailL.rotation.x = s.tailX * 0.8 + Math.sin(tm * 2.1 + 2.0) * 0.04;
    tailR.rotation.z = 0.06 + Math.sin(tm * 1.6 + 0.6) * 0.035;
    tailL.rotation.z = -0.06 - Math.sin(tm * 1.6 + 1.4) * 0.035;
    flapR.rotation.x = s.tailX * 0.55 + Math.sin(tm * 2.2 + 0.5) * 0.05;
    flapL.rotation.x = s.tailX * 0.55 + Math.sin(tm * 2.2 + 1.5) * 0.05;
    sashTail.rotation.z = Math.sin(tm * 1.7 + 0.4) * 0.09 + s.bRX * 0.8;
    sashTail.rotation.x = -s.tailX * 0.5 - 0.05;

    // face / emblem / crown ---------------------------------------------------
    const eo = clamp(s.eyeOpen, 0.08, 1.25), eb = 1 + (clamp(s.eye, 0.4, 1.9) - 1) * 0.16;
    eyeR.scale.set(5.2 * eb, 2.15 * eo, 1.45); eyeL.scale.set(5.2 * eb, 2.15 * eo, 1.45);
    const egl = clamp(0.30 + (s.eye - 0.6) * 0.38 + (eo - 0.6) * 0.22, 0.05, 0.72);
    const egs = 9 + 7.0 * clamp(s.eye, 0.4, 1.9);
    eyeGlowR.material.opacity = egl; eyeGlowL.material.opacity = egl;
    eyeGlowR.scale.set(egs, egs, 1); eyeGlowL.scale.set(egs, egs, 1);
    grin.scale.set(s.grin, 0.94 + 0.07 * s.grin, 1);
    crown.scale.setScalar(s.crown);
    for (let i = 0; i < crownCoins.length; i++) {
      const c = crownCoins[i];
      c.g.position.y = c.base + Math.sin(tm * 2.3 + c.ph) * 0.45 * (0.6 + 0.4 * s.emblem);
    }
    emblem.scale.setScalar(0.78 + 0.26 * clamp(s.emblem, 0.2, 1.9) + Math.sin(tm * 4.2) * 0.012 * s.emblem);
    const emOp = clamp(0.08 + 0.23 * clamp(s.emblem, 0, 1.9), 0, 0.52);
    emblemGlow.material.opacity = emOp; emblemGlow.scale.setScalar(16 + 9 * clamp(s.emblem, 0.2, 1.9));
    coreGlow.material.opacity = clamp(0.25 + 0.28 * s.emblem, 0, 0.8);
    GL.cracks.color.setHex(s.aura > 0.7 ? 0xffd24a : 0xd9962e);
    GL.kerisHot.color.setHex(s.eye > 1.15 ? 0xfff3b0 : 0xffd766);

    // weapons glow
    const gGlow = clamp(0.10 + 0.22 * (s.aura - 0.4) + (s.slam > 0.05 ? 0.42 * s.slam : 0), 0, 0.9);
    gavelGlow.material.opacity = gGlow; gavelGlow.scale.setScalar(40 + 34 * s.aura + 26 * s.slam);
    kerisGlow.material.opacity = clamp(0.10 + 0.24 * (s.aura - 0.4), 0, 0.9); kerisGlow.scale.setScalar(36 + 34 * s.aura);
    tassel.rotation.z = Math.sin(tm * 3.1) * 0.16 + s.bRX * 0.5;

    // halo rays behind shoulders
    const hv = clamp(s.halo, 0, 1.3);
    for (let i = 0; i < haloRays.length; i++) {
      haloRays[i].scale.set(0.35 + 0.65 * hv, Math.max(0.001, 0.16 + 0.84 * hv), 1);
      haloRays[i].visible = hv > 0.02;
    }
    GL.halo.opacity = 0.42 * clamp(hv, 0, 1.15); GL.haloV.opacity = 0.46 * clamp(hv, 0, 1.15);
    haloGlow.material.opacity = clamp(0.40 * hv * (0.85 + 0.15 * Math.sin(tm * 9)), 0, 0.5);
    haloGlow.scale.setScalar(130 + 50 * hv);
    haloGlow.visible = hv > 0.02;

    // ground aura -------------------------------------------------------------
    const gnd = clamp(s.gnd, 0.15, 1.6), aura = clamp(s.aura, 0.15, 1.7);
    GL.ring.opacity = 0.62 * gnd; GL.ringV.opacity = 0.55 * gnd;
    GL.groundGlow.opacity = 0.34 * gnd; GL.groundGlowV.opacity = 0.26 * gnd;
    ringGold.scale.setScalar(0.82 + 0.2 * gnd + Math.sin(tm * 2.2) * 0.02);
    ringGold.rotation.z = tm * 0.5;
    ringArcG.rotation.z = -tm * 0.72;
    ringArcG.scale.setScalar(0.86 + 0.16 * gnd);
    groundGlow.rotation.z = tm * 0.2;
    shadow.scale.set(SHADOW_RX * (1 + Math.sin(tm * 1.75) * 0.025), SHADOW_RZ, 1);

    // orbiting coins & banknotes ---------------------------------------------
    for (let i = 0; i < orbitCoins.length; i++) {
      const c = orbitCoins[i], ang = orbitT * c.sp + c.ph;
      c.pv.position.set(Math.cos(ang) * c.rad, c.y0 + Math.sin(orbitT * 1.7 + c.ph) * 7 + (s.bY * 0.25), Math.sin(ang) * c.rad * 0.72);
      c.pv.rotation.y = orbitT * 2.6 + c.ph * 2;
      c.pv.scale.setScalar(0.82 + 0.22 * clamp(aura, 0, 1.5));
    }
    for (let i = 0; i < orbitNotes.length; i++) {
      const n = orbitNotes[i], ang = -orbitT * n.sp + n.ph;
      n.m.position.set(Math.cos(ang) * n.rad, n.y0 + Math.sin(tm * 1.4 + n.ph) * 9, Math.sin(ang) * n.rad * 0.72);
      n.m.rotation.set(Math.sin(tm * 2.6 + n.ph) * 0.55, ang * 1.4 + Math.sin(tm * 1.9 + n.ph) * 0.6, Math.sin(tm * 2.2 + n.ph * 2) * 0.35);
      const ns = 0.8 + 0.25 * clamp(aura, 0, 1.5); n.m.scale.setScalar(ns);
    }
    // wisps ------------------------------------------------------------------
    GL.wispV.opacity = 0.5 * clamp(aura, 0, 1.4); GL.wispG.opacity = 0.62 * clamp(aura, 0, 1.4);
    for (let i = 0; i < wisps.length; i++) {
      const w = wisps[i], ph = ((tm * w.spd + w.a0 * 0.31) % 1 + 1) % 1, fade = Math.sin(Math.PI * ph);
      const ang = w.a0 + tm * 0.35;
      w.m.position.set(w.x0 + Math.cos(ang) * 9, 10 + ph * 150, w.rad + Math.sin(ang) * 11);
      w.m.rotation.set(Math.sin(tm * 1.9 + i) * 0.25, tm * 1.6 + i, Math.cos(tm * 1.6 + i * 1.7) * 0.25);
      const ws = w.sc * (0.3 + fade * 0.8) * (0.7 + 0.3 * clamp(aura, 0, 1.4));
      w.m.scale.set(ws * 4.6, ws * 15, ws * 4.6);
    }
    // smoke / shimmer / burst / slam -----------------------------------------
    const sm = clamp(s.smoke, 0, 1);
    for (let i = 0; i < smokePuffs.length; i++) {
      const p = smokePuffs[i], op = sm * (p.dark ? 0.86 : 0.82);
      p.s.material.opacity = op; p.s.visible = op > 0.01;
      p.s.position.set(p.bx * (1.22 - 0.22 * sm) + Math.sin(tm * 1.8 + p.ph) * 5, p.by + (1 - sm) * 26 + Math.sin(tm * 2.2 + p.ph) * 3, p.bz);
      p.s.scale.setScalar(92 + (1 - sm) * 46);
    }
    const shim = clamp(s.shimmer, 0, 1.2);
    shimmerGlow.material.opacity = clamp(0.26 * shim * (0.55 + 0.45 * Math.sin(tm * 34)), 0, 0.5);
    shimmerGlow.scale.setScalar(180 + 40 * shim);
    buffGlow.material.opacity = 0.16 + 0.14 * clamp(aura - 0.4, 0, 1.2);

    const bu = clamp(s.burst, 0, 1);
    burst.visible = bu > 0.012; burstCore.visible = bu > 0.012; burstRing.visible = bu > 0.012;
    burstStar.visible = bu > 0.03;
    burst.material.opacity = bu * 0.7; burst.scale.setScalar(34 + 92 * bu);
    burstCore.material.opacity = bu * 0.8; burstCore.scale.setScalar(12 + 36 * bu);
    GL.ringB.opacity = bu * 0.85;
    const brk = 0.35 + (1 - bu) * 2.1;
    burstRing.scale.set(brk, brk, 1); burstRing.rotation.z = tm * 1.7;
    if (burstStar.visible) {
      burstStar.scale.setScalar(0.30 + 0.58 * bu); burstStar.rotation.z = tm * 0.55; starMat.opacity = bu * 0.82;
    }

    const sl = clamp(s.slam, 0, 1);
    slamRing.visible = sl > 0.01; slamRing2.visible = sl > 0.01; slamFlash.visible = sl > 0.01; slamCore.visible = sl > 0.01;
    if (sl > 0.01) {
      const rk = 0.55 + (1 - sl) * 3.1;
      slamRing.scale.set(rk, rk, 1); slamRing2.scale.set(0.5 + (1 - sl) * 2.2, 0.5 + (1 - sl) * 2.2, 1);
      GL.ringS.opacity = sl * 0.92; GL.ringS2.opacity = sl * 0.85;
      slamFlash.material.opacity = sl * 0.72; slamFlash.scale.setScalar(36 + 86 * sl);
      slamCore.material.opacity = sl * 0.82; slamCore.scale.setScalar(16 + 42 * sl);
    } else { GL.ringS.opacity = 0; GL.ringS2.opacity = 0; }

    void lerp;
  }

  function dispose() {
    if (group.parent) group.parent.remove(group);
    try { gradSoft.dispose(); } catch (_) { /* ignore */ }
    try { billTex.dispose(); rpTex.dispose(); } catch (_) { /* ignore */ }
    disposeObject(group);
  }

  // settle initial idle pose
  update({ anim: 'idle', animT: 0 }, 0, 0.016);

  return { group, height: 172, update, dispose };
}

export default createKoruptor3D;
