// SATRIA AMUK 3D — BARUNA "Penguasa Samudra" (procedural hero rig, Three.js).
// Balinese ocean guardian: bare muscular torso, blue-cyan scale cuirass, pearl-silver
// scallop pauldrons, white-gold udeng, long wavy hair, navy/white selendang, towering
// golden-silver Trisula Baruna with orbiting water orb.
// Units = legacy data px. Y up, feet at local y=0, forward = +Z, rotation 0 faces +Z.
import {
  THREE, toonMat, basicMat, part, blobShadow, glowSprite, canvasTexture, inkMat,
  TAU, clamp, damp, disposeObject,
} from './kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const C = {
  skin: 0xc98a5c, skinHi: 0xe3ad7e,
  hair: 0x1a2032, hairHi: 0x2b3858,
  navy: 0x152b52, navyLo: 0x0b1a34, navyHi: 0x20406f,
  white: 0xf6f1e6,
  gold: 0xf2c14e, goldHi: 0xffe08a,
  silver: 0xdce8f2, teal: 0x0f8a80,
  cyan: 0x4fe3e0, cyanGlow: 0x7ff3ff,
};

// Skeleton constants (legacy px, local to body)
const TORSO_Y = 57.2;      // torso pivot height (waist) in body space
const PELVIS_Y = 55.5;     // pelvis group height in body space
const SH_R = [13.6, 23.6, 0.2];   // shoulder pivots in torso-local space (right = +X, screen right)
const SH_L = [-13.6, 23.6, 0.2];
const L1 = 16.2;           // shoulder->elbow
const L2 = 19.1;           // elbow->hand center
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// All pose channels (flat, damped each frame toward the state target).
const PKEYS = [
  'by', 'bz', 'bPitch', 'bYaw', 'bRoll',
  'tPitch', 'tYaw', 'tRoll', 'hPitch', 'hYaw', 'hRoll',
  'rHipX', 'rHipZ', 'rKnee', 'rFoot', 'lHipX', 'lHipZ', 'lKnee', 'lFoot',
  'wX', 'wY', 'wZ', 'wRX', 'wRY', 'wRZ',
  'lg', 'lhY', 'qlx', 'qly', 'qlz', 'lpx', 'lpy', 'lpz', 'rpx', 'rpy', 'rpz',
  'glow', 'aura', 'sweep', 'sweepRot', 'wave', 'tide',
  'flowX', 'flowAmp', 'flowAmpZ',
];

export function createBaruna3D() {
  const root = new THREE.Group();
  root.name = 'baruna3d';

  const textures = [];
  const mats = [];
  const geos = [];
  const gcache = new Map();
  const M = (color, opts) => { const m = toonMat(color, opts); mats.push(m); return m; };
  const B = (color, opts) => { const m = basicMat(color, opts); mats.push(m); return m; };
  const cg = (key, make) => { let g = gcache.get(key); if (!g) { g = make(); gcache.set(key, g); geos.push(g); } return g; };
  const tg = (R, tube, rs = 8, ts = 20, arc = TAU) =>
    cg(`T|${R}|${tube}|${rs}|${ts}|${arc.toFixed(3)}`, () => new THREE.TorusGeometry(R, tube, rs, ts, arc));

  // Shared geometries ---------------------------------------------------------
  const SPH = cg('sph', () => new THREE.SphereGeometry(1, 16, 12));
  const SPH_LO = cg('sphlo', () => new THREE.SphereGeometry(1, 10, 8));
  const BOX = cg('box', () => new THREE.BoxGeometry(1, 1, 1));
  const CYL = cg('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 14));
  const CYL_LO = cg('cyllo', () => new THREE.CylinderGeometry(1, 1, 1, 8));
  const OCTA = cg('octa', () => new THREE.OctahedronGeometry(1, 0));
  const CONE = cg('cone', () => new THREE.ConeGeometry(1, 1, 12));
  const PLANE = cg('plane', () => new THREE.PlaneGeometry(1, 1));
  const RING = cg('ring30', () => new THREE.RingGeometry(0.86, 1, 40));

  // ---------------------------------------------------------------------------
  // Canvas textures (created lazily per instance; no top-level DOM access)
  // ---------------------------------------------------------------------------
  const curlStroke = (ctx, x, y, r, dir, col, lw) => {
    ctx.beginPath();
    for (let i = 0; i <= 26; i++) {
      const a = (i / 26) * Math.PI * 1.75;
      const rr = r * (1 - i / 32);
      const px = x + dir * Math.cos(a) * rr - dir * r * 0.45;
      const py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
  };

  const texScales = canvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#1d82ce'); g.addColorStop(1, '#0f4f8a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 9; row++) {
      const y = row * 16 + 7;
      const off = row % 2 ? 8 : 0;
      for (let x = -16; x <= w + 16; x += 16) {
        const cx = x + off;
        ctx.beginPath(); ctx.arc(cx, y, 9, 0, Math.PI); ctx.closePath();
        ctx.fillStyle = ((row + x / 16) & 1) ? '#2389d4' : '#1a74bd'; ctx.fill();
        ctx.strokeStyle = '#5fd7ee'; ctx.lineWidth = 2.2; ctx.stroke();
        ctx.beginPath(); ctx.arc(cx - 2, y + 1.5, 5, 0.25, Math.PI * 0.72);
        ctx.strokeStyle = 'rgba(165,242,255,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
      }
    }
  });
  texScales.wrapS = THREE.RepeatWrapping; texScales.wrapT = THREE.RepeatWrapping;
  texScales.repeat.set(2, 1.4); texScales.needsUpdate = true;
  textures.push(texScales);

  const texPauldron = canvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#e3edf6'); g.addColorStop(1, '#b4c7d8');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.lineCap = 'round';
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath(); ctx.moveTo(64 + i * 4, 12); ctx.quadraticCurveTo(64 + i * 15, 60, 64 + i * 20, 120);
      ctx.strokeStyle = 'rgba(128,154,180,0.7)'; ctx.lineWidth = 5; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(68 + i * 4, 14); ctx.quadraticCurveTo(68 + i * 15, 60, 68 + i * 20, 116);
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 3; ctx.stroke();
    }
    curlStroke(ctx, 56, 76, 17, 1, 'rgba(58,128,186,0.85)', 5);
    curlStroke(ctx, 78, 102, 12, -1, 'rgba(70,170,214,0.9)', 4.2);
    ctx.fillStyle = 'rgba(242,193,78,0.95)'; ctx.beginPath(); ctx.arc(64, 36, 5.5, 0, 7); ctx.fill();
  });
  textures.push(texPauldron);

  const texUdeng = canvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.65, '#f2eee4'); g.addColorStop(1, '#cfd9e1');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath(); ctx.moveTo(8 + i * 24, 124); ctx.quadraticCurveTo(28 + i * 22, 68, 58 + i * 3, 4);
      ctx.strokeStyle = 'rgba(132,154,174,0.6)'; ctx.lineWidth = 3.4; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(14 + i * 24, 122); ctx.quadraticCurveTo(34 + i * 22, 68, 62 + i * 3, 6);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2; ctx.stroke();
    }
  });
  textures.push(texUdeng);

  const texClothNavy = canvasTexture(64, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a2140'); g.addColorStop(0.5, '#12325f'); g.addColorStop(1, '#173c70');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(70,130,200,0.25)'; ctx.fillRect(15, 0, 9, h); ctx.fillRect(43, 0, 4, h);
    ctx.fillStyle = '#f2c14e'; ctx.fillRect(0, 0, 6, h); ctx.fillRect(w - 6, 0, 6, h);
    ctx.fillStyle = '#ffe08a'; ctx.fillRect(2, 0, 1.6, h); ctx.fillRect(w - 3.6, 0, 1.6, h);
    ctx.fillStyle = 'rgba(79,227,224,0.85)'; ctx.fillRect(9, 0, 1.7, h); ctx.fillRect(w - 10.7, 0, 1.7, h);
    curlStroke(ctx, 38, 42, 12, 1, '#7ff3ff', 4);
    curlStroke(ctx, 28, 82, 10, -1, '#4fe3e0', 3.4);
    curlStroke(ctx, 38, 110, 6.5, 1, '#bfe9ff', 2.6);
    ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(34, 20, 3, 0, 7); ctx.fill();
  });
  textures.push(texClothNavy);

  const texClothWhite = canvasTexture(64, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#fbf7ee'); g.addColorStop(0.6, '#efe9db'); g.addColorStop(1, '#d7dde2');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(170,185,198,0.45)'; ctx.fillRect(41, 0, 6, h); ctx.fillRect(13, 0, 4, h);
    ctx.fillStyle = '#f2c14e'; ctx.fillRect(0, 0, 5.5, h); ctx.fillRect(w - 5.5, 0, 5.5, h);
    ctx.fillStyle = '#0f8a80'; ctx.fillRect(8, 0, 1.6, h); ctx.fillRect(w - 9.6, 0, 1.6, h);
    curlStroke(ctx, 37, 44, 12, 1, '#0f5a8c', 4);
    curlStroke(ctx, 28, 84, 9.5, -1, '#1f8fd6', 3.4);
    ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(34, 20, 3, 0, 7); ctx.fill();
  });
  textures.push(texClothWhite);

  const makeEyeTex = (kind) => {
    const t = canvasTexture(128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      if (kind === 'painL' || kind === 'painR') {
        ctx.strokeStyle = '#1a0e0a'; ctx.lineWidth = 13; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        if (kind === 'painR') { ctx.moveTo(112, 32); ctx.lineTo(22, 66); ctx.lineTo(112, 100); }
        else { ctx.moveTo(16, 32); ctx.lineTo(106, 66); ctx.lineTo(16, 100); }
        ctx.stroke();
        return;
      }
      const almond = () => {
        ctx.beginPath(); ctx.moveTo(8, 72);
        ctx.quadraticCurveTo(58, 16, 120, 60);
        ctx.quadraticCurveTo(66, 114, 8, 72); ctx.closePath();
      };
      almond(); ctx.fillStyle = '#fffaf0'; ctx.fill();
      ctx.save(); almond(); ctx.clip();
      // calm, slightly lowered upper lid shadow
      ctx.fillStyle = 'rgba(30,24,36,0.24)'; ctx.fillRect(0, 18, 128, 28);
      const g = ctx.createLinearGradient(0, 40, 0, 112);
      g.addColorStop(0, '#0f7ea8'); g.addColorStop(0.5, '#27b6d0'); g.addColorStop(1, '#8ef6ff');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(65, 68, 28, 30, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#0c3a5c'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(65, 68, 28, 30, 0, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#0b2238'; ctx.beginPath(); ctx.ellipse(65, 68, 13, 16, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(53, 54, 9, 7, -0.4, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(210,250,255,0.9)'; ctx.beginPath(); ctx.ellipse(77, 84, 5, 4, -0.4, 0, TAU); ctx.fill();
      ctx.restore();
      almond(); ctx.strokeStyle = '#1a0e0a'; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6, 73); ctx.quadraticCurveTo(58, 14, 122, 59);
      ctx.strokeStyle = '#1a0e0a'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.stroke();
    });
    textures.push(t);
    return t;
  };
  const makeMouthTex = (kind) => {
    const t = canvasTexture(128, 64, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      if (kind === 'pain') {
        ctx.beginPath();
        ctx.moveTo(22, 18); ctx.quadraticCurveTo(64, 6, 106, 18);
        ctx.quadraticCurveTo(112, 34, 104, 50); ctx.quadraticCurveTo(64, 58, 24, 50);
        ctx.quadraticCurveTo(16, 34, 22, 18); ctx.closePath();
        ctx.fillStyle = '#4a1a18'; ctx.fill();
        ctx.save(); ctx.clip();
        ctx.fillStyle = '#fff7ea'; ctx.fillRect(20, 15, 88, 19);
        ctx.fillStyle = 'rgba(140,110,100,0.5)'; ctx.fillRect(20, 30, 88, 3);
        ctx.strokeStyle = '#5a2a22'; ctx.lineWidth = 3;
        for (const x of [40, 58, 76, 94]) { ctx.beginPath(); ctx.moveTo(x, 14); ctx.lineTo(x, 36); ctx.stroke(); }
        ctx.restore();
        ctx.strokeStyle = '#1a0e0a'; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
        return;
      }
      // calm, firm mouth (slight stern downturn at corners)
      ctx.strokeStyle = '#1a0e0a'; ctx.lineWidth = 7.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(12, 32); ctx.quadraticCurveTo(64, 24, 116, 32); ctx.stroke();
      ctx.strokeStyle = 'rgba(112,60,38,0.8)'; ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.moveTo(40, 47); ctx.quadraticCurveTo(64, 53, 88, 47); ctx.stroke();
    });
    textures.push(t);
    return t;
  };

  // ---------------------------------------------------------------------------
  // Materials
  // ---------------------------------------------------------------------------
  const matSkin = M(C.skin);
  const matHair = M(C.hair);
  const matHairHi = M(C.hairHi);
  const matNavy = M(C.navy);
  const matNavyLo = M(C.navyLo);
  const matNavyHi = M(C.navyHi);
  const matGold = M(C.gold);
  const matSilver = M(C.silver);
  const matPearl = M(0xf4f9ff, { emissive: 0x2a3a4a, emissiveIntensity: 0.3 });
  const matTeal = M(C.teal);
  const matGem = M(0x2ad0dc, { emissive: C.cyan, emissiveIntensity: 1.6 });
  const matOrb = M(0x49dbe6, { emissive: C.cyanGlow, emissiveIntensity: 1.9 });
  const matOrbCore = M(0xffffff, { emissive: 0xbffcff, emissiveIntensity: 2.0 });
  const matScales = M(0xffffff, { map: texScales });
  const matPauldron = M(0xffffff, { map: texPauldron });
  const matUdeng = M(0xffffff, { map: texUdeng });
  const matClothNavy = M(0xffffff, { map: texClothNavy });
  const matClothWhite = M(0xffffff, { map: texClothWhite });

  const matRibbonA = B(0x6ff2ff, { transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const matRibbonB = B(0x45d8f0, { transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false });
  const matArcA = B(0x5fe9ff, { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const matArcB = B(0xd6fbff, { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const matWave = B(0x58e6ff, { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const matWave2 = B(0xd6fbff, { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const matWaveFlat = B(0x4fe3e0, { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const matRingA = B(0x4fe3e0, { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const matRingB = B(0xaef8ff, { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const matBolt = B(0x74f1ff, { transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
  const matEyeCalm = B(0xffffff, { map: makeEyeTex('calm'), transparent: true, depthWrite: false });
  const matEyePainR = B(0xffffff, { map: makeEyeTex('painR'), transparent: true, depthWrite: false });
  const matEyePainL = B(0xffffff, { map: makeEyeTex('painL'), transparent: true, depthWrite: false });
  const matMouthCalm = B(0xffffff, { map: makeMouthTex('calm'), transparent: true, depthWrite: false });
  const matMouthPain = B(0xffffff, { map: makeMouthTex('pain'), transparent: true, depthWrite: false });

  // helpers -------------------------------------------------------------------
  const ell = (parent, mat, pos, scale, opts = {}) => {
    const m = part(SPH, mat, { pos, scale, outline: opts.outline, rot: opts.rot });
    if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
    parent.add(m); return m;
  };
  const box = (parent, mat, pos, scale, opts = {}) => {
    const m = part(BOX, mat, { pos, scale, outline: opts.outline });
    if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
    parent.add(m); return m;
  };
  const torus = (parent, R, tube, pos, rot, mat, opts = {}) => {
    const m = part(tg(R, tube, opts.rs || 8, opts.ts || 18, opts.arc || TAU), mat, { pos, outline: opts.outline });
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    if (opts.scale) m.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
    parent.add(m); return m;
  };
  const grp = (parent, name, pos, rot) => {
    const g = new THREE.Group(); if (name) g.name = name;
    if (pos) g.position.set(pos[0], pos[1], pos[2]);
    if (rot) g.rotation.set(rot[0], rot[1], rot[2]);
    parent.add(g); return g;
  };

  // ---------------------------------------------------------------------------
  // Root shadow & rig groups
  // ---------------------------------------------------------------------------
  const shadow = blobShadow(34, 15, 0.34, 1.2);
  root.add(shadow);

  const body = grp(root, 'body');
  const pelvis = grp(body, 'pelvis', [0, PELVIS_Y, 0]);
  const torso = grp(body, 'torso', [0, TORSO_Y, 0]);

  // ---------------------------------------------------------------------------
  // PELVIS — navy hips, teal sash, knot & tails
  // ---------------------------------------------------------------------------
  ell(pelvis, matNavy, [0, 0.2, 0], [10.6, 6.4, 8.2], { outline: 1.05 });
  // teal sash band
  const sashCyl = part(CYL, matTeal, { pos: [0, 2.6, 0.15], scale: [9.9, 4.5, 7.7], outline: 1.05 });
  pelvis.add(sashCyl);
  torus(pelvis, 9.95, 0.62, [0, 4.65, 0.15], [Math.PI / 2, 0, 0], matGold, { outline: 1.09, scale: [1, 0.78, 1] });
  torus(pelvis, 9.95, 0.58, [0, 0.62, 0.15], [Math.PI / 2, 0, 0], matGold, { outline: 1.09, scale: [1, 0.78, 1] });
  // buckle: gold diamond + cyan gem
  box(pelvis, matGold, [0.2, 2.6, 7.75], [2.7, 3.1, 1.1], { outline: 1.08, rot: [0, 0, Math.PI / 4] });
  const buckleGem = new THREE.Mesh(OCTA, matGem); buckleGem.position.set(0.2, 2.6, 8.55); buckleGem.scale.set(1.15, 1.15, 0.8); pelvis.add(buckleGem);
  // side accents on sash
  const sgem1 = new THREE.Mesh(OCTA, matGem); sgem1.position.set(4.6, 2.5, 7.45); sgem1.scale.set(0.75, 1.0, 0.55); pelvis.add(sgem1);
  const sgem2 = new THREE.Mesh(OCTA, matGem); sgem2.position.set(-4.6, 2.5, 7.45); sgem2.scale.set(0.75, 1.0, 0.55); pelvis.add(sgem2);
  // knot at left-front hip
  ell(pelvis, matTeal, [-8.0, 1.6, 5.4], [2.8, 2.4, 2.2], { outline: 1.08 });
  torus(pelvis, 2.6, 0.55, [-8.0, 1.6, 6.9], [0.25, 0.55, 0], matGold, { outline: 1.12, rs: 6, ts: 12 });

  // ---------------------------------------------------------------------------
  // TORSO — bare muscular chest, scale cuirass, torc, pendant
  // ---------------------------------------------------------------------------
  ell(torso, matSkin, [0, 4.9, 0.2], [9.1, 8.8, 7.2], { outline: 1.045 });            // abdomen
  ell(torso, matSkin, [0, 17.0, 0.4], [12.7, 10.5, 8.7], { outline: 1.04 });          // ribcage/chest
  ell(torso, matSkin, [5.1, 17.7, 6.25], [5.35, 4.15, 2.85], { outline: 1.06, rot: [0.1, 0.22, -0.08] }); // pec R
  ell(torso, matSkin, [-5.1, 17.7, 6.25], [5.35, 4.15, 2.85], { outline: 1.06, rot: [0.1, -0.22, 0.08] }); // pec L
  ell(torso, matSkin, [0, 22.9, -0.9], [8.6, 3.3, 5.4], { outline: 1.05 });           // traps
  // blue-cyan scale cuirass
  ell(torso, matScales, [0, 8.4, 0.9], [10.05, 6.9, 8.3], { outline: 1.045 });
  torus(torso, 6.65, 0.68, [0, 13.75, 0.9], [Math.PI / 2, 0, 0], matGold, { outline: 1.09, scale: [1, 0.83, 1] });
  torus(torso, 5.6, 0.6, [0, 2.55, 0.9], [Math.PI / 2, 0, 0], matGold, { outline: 1.1, scale: [1, 0.83, 1] });
  // cuirass crest: gold diamond + cyan gem
  const crest = part(OCTA, matGold, { pos: [0, 10.6, 8.85], scale: [2.0, 2.55, 0.85] }); torso.add(crest);
  const crestGem = new THREE.Mesh(OCTA, matGem); crestGem.position.set(0, 10.6, 9.45); crestGem.scale.set(1.05, 1.4, 0.75); torso.add(crestGem);
  // gold torc collar + pendant
  torus(torso, 6.0, 1.05, [0, 25.6, 0.45], [Math.PI / 2 - 0.12, 0, 0], matGold, { outline: 1.08 });
  const pend = part(OCTA, matGold, { pos: [0, 22.8, 7.85], scale: [1.65, 2.2, 0.9] }); torso.add(pend);
  const pendGem = new THREE.Mesh(OCTA, matGem); pendGem.position.set(0, 22.8, 8.45); pendGem.scale.set(0.85, 1.2, 0.7); torso.add(pendGem);
  // neck
  const neck = part(CYL, matSkin, { pos: [0, 25.6, -0.3], scale: [4.05, 7.6, 4.7], outline: 1.06 }); torso.add(neck);

  // pauldrons --------------------------------------------------------------
  function buildPauldron(s) {
    const g = grp(torso, s > 0 ? 'pauldronR' : 'pauldronL', [13.6 * s, 24.6, 0.2]);
    const base = part(SPH, matGold, { pos: [1.7 * s, 0.1, 0], rot: [0, 0, -0.42 * s], scale: [6.55, 4.95, 7.65], outline: 1.06 });
    g.add(base);
    const shell = part(SPH, matPauldron, { pos: [2.95 * s, 1.55, 0.3], rot: [0, s > 0 ? 0 : Math.PI, -0.42 * s], scale: [6.55, 5.2, 7.35], outline: 1.055 });
    g.add(shell);
    const rim = part(tg(6.15, 0.85, 8, 22), matGold, { pos: [2.95 * s, -1.6, 0.3], rot: [Math.PI / 2, 0, -0.36 * s], outline: 1.05 });
    rim.scale.set(1.0, 1.08, 1.0); g.add(rim);
    const gem = part(OCTA, matGem, { pos: [7.55 * s, 0.95, 4.1], rot: [0, 0.3 * s, -0.25 * s], scale: [1.45, 1.8, 1.2] });
    g.add(gem);
    const p1 = part(SPH_LO, matPearl, { pos: [5.3 * s, 4.25, 1.9], scale: 1.15 }); g.add(p1);
    const p2 = part(SPH_LO, matPearl, { pos: [5.95 * s, 2.25, 4.6], scale: 0.9 }); g.add(p2);
    return g;
  }
  buildPauldron(1); buildPauldron(-1);

  // ---------------------------------------------------------------------------
  // ARMS (IK-driven; shoulder pivots in torso space)
  // ---------------------------------------------------------------------------
  function buildArm(s, name) {
    const sh = grp(torso, 'shoulder' + name, [SH_R[0] * s, SH_R[1], SH_R[2]]);
    ell(sh, matSkin, [0, 0, 0], [4.9, 5.2, 5.2], { outline: 1.05 });                 // deltoid
    ell(sh, matSkin, [0, -8.2, 0], [4.45, 8.8, 4.7], { outline: 1.05 });             // upper arm
    torus(sh, 4.65, 1.05, [0, -6.2, 0], [Math.PI / 2, 0, 0], matGold, { outline: 1.09 }); // gold armlet
    const el = grp(sh, 'elbow' + name, [0, -L1, 0]);
    ell(el, matSkin, [0, 0, 0], [4.05, 4.05, 4.15], { outline: 1.06 });              // elbow
    ell(el, matSkin, [0, -4.8, 0], [4.25, 7.5, 4.45], { outline: 1.05 });            // forearm
    const bracer = part(CYL, matNavyHi, { pos: [0, -10.2, 0.05], scale: [4.85, 7.5, 4.95], outline: 1.055 });
    el.add(bracer);
    torus(el, 4.9, 0.72, [0, -6.95, 0.05], [Math.PI / 2, 0, 0], matGold, { outline: 1.1 });
    torus(el, 4.9, 0.72, [0, -13.45, 0.05], [Math.PI / 2, 0, 0], matGold, { outline: 1.1 });
    const bg = new THREE.Mesh(OCTA, matGem); bg.position.set(0, -10.2, 5.05); bg.scale.set(1.25, 1.65, 0.8); el.add(bg);
    const wr = grp(el, 'wrist' + name, [0, -L1, 0]);
    ell(wr, matSkin, [0, -2.9, 0.2], [4.25, 4.15, 4.75], { outline: 1.06 });         // fist
    ell(wr, matSkin, [s * 1.3, -1.4, 2.9], [1.85, 2.2, 1.85], { outline: 1.1 });      // thumb
    const mark = new THREE.Object3D(); mark.name = 'markHand' + name; mark.position.set(0, -2.9, 0.2); wr.add(mark);
    return { sh, el, wr };
  }
  const armR = buildArm(1, 'R');
  const armL = buildArm(-1, 'L');

  // ---------------------------------------------------------------------------
  // LEGS (FK; hip pivots under pelvis)
  // ---------------------------------------------------------------------------
  function buildLeg(s, name) {
    const hip = grp(pelvis, 'hip' + name, [6.4 * s, -0.6, 0]);
    ell(hip, matNavy, [0, -11.2, 0], [6.15, 13.1, 6.6], { outline: 1.05 });          // thigh
    const knee = grp(hip, 'knee' + name, [0, -23.2, 0]);
    ell(knee, matNavy, [0, 0, 0.5], [5.15, 4.9, 5.3], { outline: 1.06 });            // knee
    ell(knee, matGold, [0, 0.25, 3.5], [2.85, 2.65, 1.9], { outline: 1.08 });        // knee cap
    const kg = new THREE.Mesh(OCTA, matGem); kg.position.set(0, 0.25, 5.15); kg.scale.set(1.25, 1.6, 0.8); knee.add(kg);
    ell(knee, matNavyLo, [0, -11.2, 0], [5.0, 12.0, 5.3], { outline: 1.05 });        // shin base
    ell(knee, matSilver, [0, -11.4, 1.0], [4.95, 10.1, 5.15], { outline: 1.055 });   // silver greave
    torus(knee, 5.0, 0.72, [0, -3.1, 0.6], [Math.PI / 2, 0, 0], matGold, { outline: 1.1 });
    torus(knee, 4.85, 0.68, [0, -19.6, 0.55], [Math.PI / 2, 0, 0], matGold, { outline: 1.1 });
    const gs = new THREE.Mesh(OCTA, matGem); gs.position.set(0, -11.4, 6.15); gs.scale.set(0.62, 5.6, 0.45); knee.add(gs);
    const foot = grp(knee, 'foot' + name, [0, -23.2, 0]);
    ell(foot, matNavyHi, [0, -4.9, 3.0], [4.5, 3.6, 7.8], { outline: 1.055 });        // shoe
    ell(foot, matSilver, [0, -5.7, 8.3], [4.3, 2.9, 3.3], { outline: 1.07 });         // pearl toe cap
    torus(foot, 4.4, 0.72, [0, -0.7, 0.3], [Math.PI / 2, 0, 0], matGold, { outline: 1.11 });
    return { hip, knee, foot };
  }
  const legR = buildLeg(1, 'R');
  const legL = buildLeg(-1, 'L');

  // ---------------------------------------------------------------------------
  // HEAD — stoic face, udeng, hair
  // ---------------------------------------------------------------------------
  const head = grp(torso, 'head', [0, 27.8, 0.2]);
  ell(head, matSkin, [0, 12.2, 0.6], [10.35, 11.2, 9.9], { outline: 1.05 });          // skull/face
  ell(head, matSkin, [0, 6.9, 2.6], [8.6, 5.9, 7.5], { outline: 1.05 });              // strong jaw
  ell(head, matSkin, [0, 12.25, 9.8], [1.05, 2.45, 1.35], { outline: 1.1 });          // nose bridge
  ell(head, matSkin, [0, 10.5, 10.55], [1.62, 1.28, 1.65], { outline: 1.1 });         // nose tip
  ell(head, matSkin, [10.35, 11.5, 0.4], [1.38, 2.25, 1.2], { outline: 1.1 });        // ear R
  ell(head, matSkin, [-10.35, 11.5, 0.4], [1.38, 2.25, 1.2], { outline: 1.1 });       // ear L
  torus(head, 1.22, 0.4, [-10.8, 8.3, 0.9], [0.15, 0.5, 0], matGold, { rs: 6, ts: 12, outline: 1.14 }); // gold earring
  // hair mass behind / around
  ell(head, matHair, [0, 11.3, -4.4], [10.65, 10.6, 7.1], { outline: 1.05 });
  ell(head, matHair, [0, 4.6, -6.3], [8.9, 7.8, 3.1], { outline: 1.04 });              // nape hair sheet
  ell(head, matHair, [9.5, 9.6, 3.0], [2.05, 5.7, 2.25], { outline: 1.06, rot: [0.04, 0, 0.12] });   // side lock R
  ell(head, matHairHi, [-9.5, 9.6, 3.0], [1.95, 5.5, 2.15], { outline: 1.06, rot: [0.04, 0, -0.12] }); // side lock L
  // brows (thick, stern, inner ends lowered)
  box(head, matHair, [4.15, 15.7, 9.38], [3.45, 1.12, 0.9], { rot: [0.08, 0.34, 0.21] });
  box(head, matHair, [-4.15, 15.7, 9.38], [3.45, 1.12, 0.9], { rot: [0.08, -0.34, -0.21] });
  // face decals (calm / pain swap)
  const faceCalm = grp(head, 'faceCalm');
  const facePain = grp(head, 'facePain');
  const mkPlane = (parent, mat, pos, scale, rot) => {
    const m = new THREE.Mesh(PLANE, mat);
    m.position.set(pos[0], pos[1], pos[2]); m.scale.set(scale[0], scale[1], 1);
    m.rotation.set(rot[0], rot[1], rot[2]); m.renderOrder = 5; parent.add(m); return m;
  };
  mkPlane(faceCalm, matEyeCalm, [4.05, 13.3, 9.9], [4.3, 3.7], [0, 0.34, 0.02]);
  mkPlane(faceCalm, matEyeCalm, [-4.05, 13.3, 9.9], [4.3, 3.7], [0, -0.34, -0.02]);
  mkPlane(faceCalm, matMouthCalm, [0, 7.35, 10.32], [5.2, 2.2], [0.06, 0, 0]);
  mkPlane(facePain, matEyePainR, [4.05, 13.3, 9.93], [4.2, 3.7], [0, 0.34, 0]);
  mkPlane(facePain, matEyePainL, [-4.05, 13.3, 9.93], [4.2, 3.7], [0, -0.34, 0]);
  mkPlane(facePain, matMouthPain, [0, 7.15, 10.34], [4.7, 2.5], [0.06, 0, 0]);
  facePain.visible = false;
  // tilaka mark (gold + cyan) on forehead between the brows
  const tilaka = new THREE.Mesh(OCTA, matGold); tilaka.position.set(0, 16.45, 9.86); tilaka.scale.set(0.8, 1.15, 0.42); head.add(tilaka);
  const tilakaGem = new THREE.Mesh(OCTA, matGem); tilakaGem.position.set(0, 16.45, 10.16); tilakaGem.scale.set(0.44, 0.68, 0.36); head.add(tilakaGem);
  // udeng (white-gold headcloth) raised so the forehead reads clearly
  const cap = part(SPH, matUdeng, { pos: [0, 20.45, -0.3], scale: [10.75, 5.65, 10.45], outline: 1.05 }); head.add(cap);
  torus(head, 10.35, 1.1, [0, 19.95, 0], [Math.PI / 2 + 0.16, 0, 0], matGold, { outline: 1.07 });
  ell(head, matUdeng, [0, 20.3, 8.4], [4.9, 1.7, 2.05], { outline: 1.09, rot: [0.28, 0, 0] }); // front wrap fold
  // udeng jewel
  const uj = part(OCTA, matGold, { pos: [0, 18.55, 10.0], scale: [1.62, 1.95, 0.85] }); head.add(uj);
  const ujg = new THREE.Mesh(OCTA, matGem); ujg.position.set(0, 18.55, 10.6); ujg.scale.set(0.88, 1.1, 0.7); head.add(ujg);
  // folded peak
  ell(head, matUdeng, [0, 26.6, -4.4], [4.2, 5.0, 3.3], { outline: 1.07, rot: [-0.22, 0, 0] });
  ell(head, matUdeng, [0, 29.6, -6.1], [2.75, 3.75, 2.3], { outline: 1.08, rot: [-0.42, 0, 0] });
  const peakTip = part(CONE, matUdeng, { pos: [0, 32.0, -7.9], scale: [1.5, 3.05, 1.5], rot: [-0.68, 0, 0], outline: 1.1 }); head.add(peakTip);
  torus(head, 4.1, 0.72, [0, 25.2, -4.0], [Math.PI / 2 - 0.25, 0, 0], matGold, { outline: 1.1 });

  // ---------------------------------------------------------------------------
  // WEAPON — Trisula Baruna (weapon-local +Y along shaft; origin = grip)
  // ---------------------------------------------------------------------------
  const weapon = grp(body, 'weapon');
  weapon.rotation.order = 'YXZ';
  // shaft
  const shaftGeo = cg('shaft', () => new THREE.CylinderGeometry(1.8, 2.05, 104, 10));
  const shaft = part(shaftGeo, matGold, { pos: [0, 13, 0], outline: 1.065 }); weapon.add(shaft);
  const shaftHi = part(CYL_LO, matGold, { pos: [0.95, 14, 1.15], scale: [0.42, 86, 0.42] }); weapon.add(shaftHi);
  // teal grip wrap
  const grip = part(CYL, matTeal, { pos: [0, 0, 0], scale: [2.6, 21, 2.6], outline: 1.06 }); weapon.add(grip);
  torus(weapon, 2.62, 0.55, [0, 9.2, 0], [Math.PI / 2, 0, 0], matGold, { outline: 1.1 });
  torus(weapon, 2.62, 0.55, [0, -9.2, 0], [Math.PI / 2, 0, 0], matGold, { outline: 1.1 });
  torus(weapon, 2.66, 0.32, [0, 3.2, 0], [Math.PI / 2 + 0.34, 0, 0], matGem, { rs: 6, ts: 14 });
  torus(weapon, 2.66, 0.32, [0, -3.2, 0], [Math.PI / 2 - 0.34, 0, 0], matGem, { rs: 6, ts: 14 });
  // silver shaft rings
  torus(weapon, 2.4, 0.75, [0, -22, 0], [Math.PI / 2, 0, 0], matSilver, { outline: 1.1 });
  torus(weapon, 2.4, 0.75, [0, 49, 0], [Math.PI / 2, 0, 0], matSilver, { outline: 1.1 });
  // butt cap
  torus(weapon, 2.4, 0.72, [0, -37.5, 0], [Math.PI / 2, 0, 0], matGold, { outline: 1.1 });
  const butt = part(CONE, matSilver, { pos: [0, -41.8, 0], rot: [Math.PI, 0, 0], scale: [2.7, 8.6, 2.7], outline: 1.08 }); weapon.add(butt);
  // hub
  torus(weapon, 2.85, 0.85, [0, 60.6, 0], [Math.PI / 2, 0, 0], matGold, { outline: 1.08 });
  const hub = part(SPH, matGold, { pos: [0, 67, 0], scale: [5.7, 4.6, 3.5], outline: 1.07 }); weapon.add(hub);
  const hubPlate = part(OCTA, matSilver, { pos: [0, 67, 3.15], scale: [3.3, 4.0, 1.05] }); weapon.add(hubPlate);
  const hubGem = new THREE.Mesh(OCTA, matGem); hubGem.position.set(0, 67, 4.15); hubGem.scale.set(2.15, 2.75, 1.2); weapon.add(hubGem);
  const hubGemL = new THREE.Mesh(OCTA, matGem); hubGemL.position.set(-4.3, 66.1, 2.45); hubGemL.scale.set(1.25, 1.65, 0.85); hubGemL.rotation.z = 0.3; weapon.add(hubGemL);
  const hubGemR = new THREE.Mesh(OCTA, matGem); hubGemR.position.set(4.3, 66.1, 2.45); hubGemR.scale.set(1.25, 1.65, 0.85); hubGemR.rotation.z = -0.3; weapon.add(hubGemR);
  // center prong
  const cCollar = part(CYL_LO, matGold, { pos: [0, 73.2, 0], scale: [3.15, 4.2, 2.6], outline: 1.07 }); weapon.add(cCollar);
  const cBlade = part(OCTA, matSilver, { pos: [0, 85.6, 0], scale: [3.85, 14.6, 1.75], outline: 1.06 }); weapon.add(cBlade);
  const cInlay = new THREE.Mesh(OCTA, matGem); cInlay.position.set(0, 85.6, 1.35); cInlay.scale.set(0.6, 8.6, 0.55); weapon.add(cInlay);
  // side prongs (one built, second mirrored)
  const prongR = grp(weapon, 'prongR');
  const prongL = grp(weapon, 'prongL'); prongL.scale.x = -1;
  for (const pg of [prongR, prongL]) {
    const arc = part(tg(11.5, 1.85, 8, 20, 2.25), matSilver, { pos: [0, 81.5, 0], rot: [0, 0, -1.28], outline: 1.065 }); pg.add(arc);
    const tip = part(OCTA, matSilver, { pos: [7.9, 94.6, 0], rot: [0, 0, -0.24], scale: [2.25, 5.85, 1.35], outline: 1.065 }); pg.add(tip);
    const gem = new THREE.Mesh(OCTA, matGem); gem.position.set(12.0, 82.6, 1.3); gem.scale.set(1.35, 1.8, 1.1); pg.add(gem);
    const pearl = part(SPH, matPearl, { pos: [4.5, 72.8, 1.5], scale: 2.25, outline: 1.08 }); pg.add(pearl);
    const collar = part(tg(2.15, 0.8, 6, 12), matGold, { pos: [4.1, 71.8, 0], rot: [0, 0, 0.85], outline: 1.1 }); pg.add(collar);
  }
  // water rig: orbiting orb + swirling ribbons + droplets (children of weapon)
  const waterRig = grp(weapon, 'waterRig', [0, 80.0, 0]);
  const ribbonA = part(tg(13.8, 0.85, 6, 26, 2.6), matRibbonA, { pos: [0, 80.0, 0] });
  ribbonA.userData.noMerge = true; weapon.add(ribbonA);
  const ribbonB = part(tg(16.2, 0.65, 6, 26, 2.2), matRibbonB, { pos: [0, 80.0, 0] });
  ribbonB.userData.noMerge = true; weapon.add(ribbonB);
  const dropRig = grp(waterRig, 'drops');
  for (const [dx, dy, dz, ds] of [[17.8, 4.3, 0, 1.25], [15.6, -4.9, 5.2, 0.9], [13.9, 5.7, -7.1, 0.75]]) {
    const d = new THREE.Mesh(OCTA, matGem); d.position.set(dx, dy, dz); d.scale.setScalar(ds); dropRig.add(d);
  }
  const orbGroup = grp(waterRig, 'orb', [14.6, 0, 0]);
  ell(orbGroup, matOrb, [0, 0, 0], [4.1, 4.1, 4.1], { outline: 1.07 });
  const orbCore = new THREE.Mesh(SPH_LO, matOrbCore); orbCore.scale.setScalar(2.1); orbGroup.add(orbCore);
  const orbHalo = glowSprite(0x66eeff, 30, 0.8); orbGroup.add(orbHalo);
  const tridentGlow = glowSprite(0x7ff3ff, 34, 0.6); tridentGlow.position.set(0, 67.5, 0); weapon.add(tridentGlow);

  // ---------------------------------------------------------------------------
  // CLOTH & HAIR CHAINS (damped fluttering)
  // ---------------------------------------------------------------------------
  const chains = [];
  function makeHairChain(x, y, z, lens, radii, base, baseZ, mat, off, ampScale = 1) {
    let prev = head;
    const joints = [];
    for (let i = 0; i < lens.length; i++) {
      const j = new THREE.Group();
      if (i === 0) j.position.set(x, y, z); else j.position.set(0, -lens[i - 1], 0);
      prev.add(j);
      const L = lens[i];
      const m = part(SPH, mat, { pos: [0, -L * 0.5, 0], scale: [radii[i], L * 0.5 + 1.15, 1.72], outline: 1.06 });
      j.add(m);
      joints.push({ j, bx: base[i] || 0, bz: (baseZ && baseZ[i]) || 0 });
      prev = j;
    }
    chains.push({ joints, off, ampScale, k0: 0.9, k1: 0.2, kind: 0 });
  }
  makeHairChain(-7.0, 9.4, -6.9, [8.1, 8.3, 8.3, 8.0], [2.65, 2.5, 2.2, 1.42], [0.24, 0.11, 0.07, 0.05], [-0.14, -0.05, -0.02, 0], matHair, 0.4, 1.0);
  makeHairChain(-2.3, 10.1, -8.1, [8.3, 8.5, 8.5, 8.3], [2.85, 2.72, 2.38, 1.58], [0.2, 0.1, 0.06, 0.05], [-0.04, -0.02, 0, 0], matHair, 1.5, 1.05);
  makeHairChain(2.3, 10.1, -8.1, [8.3, 8.5, 8.5, 8.3], [2.85, 2.72, 2.38, 1.58], [0.2, 0.1, 0.06, 0.05], [0.04, 0.02, 0, 0], matHairHi, 2.6, 1.05);
  makeHairChain(7.0, 9.4, -6.9, [8.1, 8.3, 8.3, 8.0], [2.65, 2.5, 2.2, 1.42], [0.24, 0.11, 0.07, 0.05], [0.14, 0.05, 0.02, 0], matHair, 3.5, 1.0);

  function makeClothChain(parent, anchor, lens, widths, thick, mat, base, baseZ, off, kind, k0, k1, ampScale = 1) {
    let prev = parent;
    const joints = [];
    for (let i = 0; i < lens.length; i++) {
      const j = new THREE.Group();
      if (i === 0) j.position.set(anchor[0], anchor[1], anchor[2]); else j.position.set(0, -lens[i - 1], 0);
      prev.add(j);
      const L = lens[i];
      const m = part(BOX, mat, { pos: [0, -L * 0.5 + 0.2, 0], scale: [widths[i], L + 0.6, thick], outline: 1.075 });
      j.add(m);
      joints.push({ j, bx: base[i] || 0, bz: (baseZ && baseZ[i]) || 0 });
      prev = j;
    }
    chains.push({ joints, off, ampScale, k0, k1, kind });
  }
  // navy selendang strips from upper back (S-curved base so they drape, never look like rods)
  makeClothChain(torso, [5.5, 21.4, -7.2], [9.6, 10.2, 10.2, 9.6], [5.2, 5.0, 4.4, 3.2], 1.15, matClothNavy,
    [0.3, 0.42, 0.34, 0.2], [0.36, 0.17, 0.08, 0.02], 0.3, 1, 0.72, 0.26, 1.0);
  makeClothChain(torso, [-5.5, 21.4, -7.2], [9.6, 10.2, 10.2, 9.6], [5.2, 5.0, 4.4, 3.2], 1.15, matClothNavy,
    [0.3, 0.42, 0.34, 0.2], [-0.36, -0.17, -0.08, -0.02], 1.7, 1, 0.72, 0.26, 1.0);
  // white inner sash from left-back waist
  makeClothChain(torso, [-7.4, 2.0, -5.6], [8.6, 9.2, 9.2, 8.4], [4.2, 4.0, 3.5, 2.4], 1.0, matClothWhite,
    [0.3, 0.44, 0.36, 0.18], [-0.55, -0.22, -0.09, -0.02], 2.5, 1, 0.78, 0.28, 0.9);
  // teal sash tails at left hip
  makeClothChain(pelvis, [-8.2, 1.5, 5.3], [8.4, 7.8], [2.7, 2.1], 0.95, matTeal,
    [0.16, 0.12], [-0.3, -0.1], 0.8, 2, 0.55, 0.18, 0.8);
  makeClothChain(pelvis, [-7.3, 1.4, 6.0], [7.2, 6.8], [2.35, 1.85], 0.9, matTeal,
    [0.3, 0.1], [-0.12, -0.05], 2.2, 2, 0.55, 0.18, 0.8);

  // ---------------------------------------------------------------------------
  // FX — ground tide rings, slash arcs, heavy wave crest, ult lightning bolts, auras
  // ---------------------------------------------------------------------------
  const tideFX = grp(root, 'tideFX');
  const ringA = new THREE.Mesh(RING, matRingA); ringA.rotation.x = -Math.PI / 2; ringA.position.y = 1.6; ringA.scale.setScalar(30); tideFX.add(ringA);
  const ringB = new THREE.Mesh(RING, matRingB); ringB.rotation.x = -Math.PI / 2; ringB.position.y = 1.8; ringB.scale.setScalar(39); tideFX.add(ringB);

  const slashA = new THREE.Mesh(tg(46, 1.75, 6, 30, 1.65), matArcA);
  slashA.position.set(0, 65, 4); slashA.rotation.order = 'ZXY'; slashA.visible = false; body.add(slashA);
  const slashB = new THREE.Mesh(tg(39, 0.7, 6, 28, 1.35), matArcB);
  slashB.position.set(0, 65, 4); slashB.rotation.order = 'ZXY'; slashB.visible = false; body.add(slashB);

  const waveFX = grp(root, 'waveFX');
  const waveCrest = new THREE.Mesh(tg(27, 2.1, 7, 24, 2.5), matWave); waveCrest.position.set(0, 20, 60); waveCrest.rotation.z = -1.25; waveFX.add(waveCrest);
  const waveCrest2 = new THREE.Mesh(tg(20, 1.05, 6, 20, 2.0), matWave2); waveCrest2.position.set(0, 20, 59); waveCrest2.rotation.z = -1.0; waveFX.add(waveCrest2);
  const waveFlat = new THREE.Mesh(RING, matWaveFlat); waveFlat.rotation.x = -Math.PI / 2; waveFlat.position.set(0, 1.7, 78); waveFlat.scale.setScalar(24); waveFX.add(waveFlat);
  waveFX.visible = false;

  // ult lightning: three connected zigzag bolts orbiting the hero
  const boltFX = grp(root, 'boltFX');
  const boltChains = [];
  const BOLT_TILT = 0.36, BOLT_L = 19.5, BOLT_DY = BOLT_L * Math.cos(BOLT_TILT), BOLT_DX = (BOLT_L * 0.5) * Math.sin(BOLT_TILT) + 0.3;
  for (let b = 0; b < 3; b++) {
    const chain = grp(boltFX, null, null, [0, (b / 3) * TAU + 0.4, 0]);
    for (let i = 0; i < 5; i++) {
      const half = i % 2 ? 1 : -1;
      const seg = new THREE.Mesh(BOX, matBolt);
      seg.scale.set(1.0, BOLT_L, 1.0);
      seg.position.set(31 + half * BOLT_DX, 16 + i * BOLT_DY, 0);
      seg.rotation.z = half * BOLT_TILT;
      chain.add(seg);
    }
    boltChains.push(chain);
  }
  boltFX.visible = false;

  const auraBack = glowSprite(0x2fd4ff, 140, 0); auraBack.position.set(0, 62, -20); auraBack.material.depthTest = true; auraBack.visible = false; body.add(auraBack);
  const bodyAura = glowSprite(0x39d8ff, 96, 0); bodyAura.position.set(0, 64, -9); bodyAura.material.depthTest = true; bodyAura.visible = false; body.add(bodyAura);

  // ---------------------------------------------------------------------------
  // DRAW-CALL BAKING — merge static meshes per rigid group by material, and merge
  // all inverted-hull ink outlines of a rigid group into a single hull mesh.
  // ---------------------------------------------------------------------------
  function mergeRigid(parent) {
    const byMat = new Map();
    const outlineParts = [];
    const sources = [];
    const mtx = new THREE.Matrix4(), smtx = new THREE.Matrix4();
    for (const ch of parent.children.slice()) {
      if (!ch.isMesh || (ch.userData && (ch.userData.noMerge || ch.userData.isOutline))) continue;
      const geo = ch.geometry.index ? ch.geometry.toNonIndexed() : ch.geometry.clone();
      for (const k of Object.keys(geo.attributes)) { if (k !== 'position' && k !== 'normal' && k !== 'uv') geo.deleteAttribute(k); }
      if (!geo.attributes.normal) geo.computeVertexNormals();
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      geo.morphAttributes = {};
      mtx.compose(ch.position, ch.quaternion, ch.scale);
      geo.applyMatrix4(mtx);
      let list = byMat.get(ch.material); if (!list) { list = []; byMat.set(ch.material, list); }
      list.push(geo);
      for (const oc of ch.children) {
        if (oc.userData && oc.userData.isOutline) {
          const og = oc.geometry.index ? oc.geometry.toNonIndexed() : oc.geometry.clone();
          for (const k of Object.keys(og.attributes)) { if (k !== 'position' && k !== 'normal' && k !== 'uv') og.deleteAttribute(k); }
          if (!og.attributes.normal) og.computeVertexNormals();
          if (!og.attributes.uv) og.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(og.attributes.position.count * 2), 2));
          og.morphAttributes = {};
          smtx.makeScale(oc.scale.x, oc.scale.y, oc.scale.z);
          mtx.multiply(smtx);
          og.applyMatrix4(mtx);
          outlineParts.push(og);
        }
      }
      sources.push(ch);
    }
    if (sources.length < 2) {
      for (const list of byMat.values()) for (const g of list) g.dispose();
      for (const g of outlineParts) g.dispose();
      return 0;
    }
    const baked = [];
    let ok = true;
    for (const [mat, list] of byMat) {
      const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (!merged) { ok = false; break; }
      if (list.length > 1) for (const g of list) g.dispose();
      baked.push({ mat, geo: merged });
    }
    let outGeo = null;
    if (ok && outlineParts.length) {
      outGeo = outlineParts.length === 1 ? outlineParts[0] : mergeGeometries(outlineParts, false);
      if (!outGeo) ok = false;
      else if (outlineParts.length > 1) for (const g of outlineParts) g.dispose();
    }
    if (!ok) {
      for (const b of baked) if (b.geo) b.geo.dispose();
      if (outGeo) outGeo.dispose();
      for (const list of byMat.values()) for (const g of list) g.dispose();
      for (const g of outlineParts) g.dispose();
      return 0;
    }
    for (const ch of sources) parent.remove(ch);
    for (const b of baked) {
      const m = new THREE.Mesh(b.geo, b.mat);
      m.frustumCulled = false;
      geos.push(b.geo);
      parent.add(m);
    }
    if (outGeo) {
      const om = new THREE.Mesh(outGeo, inkMat(0x1a0e0a));
      om.userData.isOutline = true; om.renderOrder = -1; om.frustumCulled = false;
      geos.push(outGeo);
      parent.add(om);
    }
    return sources.length;
  }
  let bakedCount = 0;
  for (const g of [pelvis, torso, head,
    armR.sh, armR.el, armR.wr, armL.sh, armL.el, armL.wr,
    legR.hip, legR.knee, legR.foot, legL.hip, legL.knee, legL.foot,
    weapon, prongR, prongL, orbGroup, dropRig]) bakedCount += mergeRigid(g);

  // ---------------------------------------------------------------------------
  // POSE SYSTEM (static poses, blending, IK)
  // ---------------------------------------------------------------------------
  const POSE_DEFAULTS = {
    by: 0, bz: 0, bPitch: 0, bYaw: 0, bRoll: 0,
    tPitch: 0, tYaw: 0, tRoll: 0, hPitch: 0, hYaw: 0, hRoll: 0,
    rHipX: 0, rHipZ: 0.1, rKnee: 0.05, rFoot: 0, lHipX: 0, lHipZ: -0.1, lKnee: 0.05, lFoot: 0,
    wX: 15.6, wY: 48, wZ: 7, wRX: 0.1, wRY: 0, wRZ: 0.03,
    lg: 0, lhY: 0, qlx: -19.6, qly: -4.8, qlz: 3.4,
    lpx: -1, lpy: -0.4, lpz: -0.7, rpx: 1, rpy: -0.45, rpz: -0.75,
    glow: 0.6, aura: 0, sweep: 0, sweepRot: 0, wave: 0, tide: 0,
    flowX: 0.1, flowAmp: 0.12, flowAmpZ: 0.1,
  };
  const _pe = new THREE.Euler(), _pq = new THREE.Quaternion(), _pv = new THREE.Vector3();
  function mkPose(o) {
    const p = Object.assign({}, POSE_DEFAULTS, o);
    if (o.lh) { p.qlx = o.lh[0]; p.qly = o.lh[1]; p.qlz = o.lh[2]; }
    if (o.lp) { p.lpx = o.lp[0]; p.lpy = o.lp[1]; p.lpz = o.lp[2]; }
    if (o.rp) { p.rpx = o.rp[0]; p.rpy = o.rp[1]; p.rpz = o.rp[2]; }
    if (o.lhGrip !== undefined && o.lhGrip !== null) { p.lg = 1; p.lhY = o.lhGrip; }
    if (p.lg > 0.5) {
      _pe.set(p.wRX, p.wRY, p.wRZ, 'YXZ'); _pq.setFromEuler(_pe);
      _pv.set(0, p.lhY, 0).applyQuaternion(_pq);
      _pv.x += p.wX; _pv.y += p.wY - TORSO_Y; _pv.z += p.wZ;
      _pe.set(p.tPitch, p.tYaw, p.tRoll); _pq.setFromEuler(_pe).invert();
      _pv.applyQuaternion(_pq);
      p.qlx = _pv.x; p.qly = _pv.y; p.qlz = _pv.z;
    }
    return p;
  }

  const P_REST = mkPose({
    by: -0.45, bPitch: 0.015, tPitch: 0.02, tYaw: -0.05, hPitch: 0.01, hYaw: 0.06,
    rHipX: 0.06, rHipZ: 0.13, rKnee: 0.06, lHipX: -0.10, lHipZ: -0.12, lKnee: 0.14,
    wX: 16.4, wY: 46.4, wZ: 6.8, wRX: 0.02, wRY: 0, wRZ: 0.03,
    lh: [-19.6, -4.8, 3.4], lp: [-1, -0.15, -0.75], rp: [1, -0.4, -0.8],
    glow: 0.55,
  });
  const P_READY = mkPose({
    by: -1.8, bPitch: 0.05, tPitch: 0.04, tYaw: 0.12, hPitch: -0.02, hYaw: -0.08,
    rHipX: 0.12, rHipZ: 0.14, rKnee: 0.16, lHipX: -0.22, lHipZ: -0.12, lKnee: 0.24,
    wX: 14.2, wY: 53.5, wZ: 8.5, wRX: 0.42, wRY: 0.18, wRZ: -0.10,
    lh: [-17.5, 3.0, 17.0], lp: [-1, -0.4, -0.7], rp: [1, -0.45, -0.75],
    glow: 0.72, flowX: 0.3, flowAmp: 0.18, flowAmpZ: 0.12,
  });

  // --- attack 0: forward thrust
  const A0_WIND = mkPose({
    by: -3.6, bPitch: 0.02, bYaw: 0.26, tPitch: 0.04, tYaw: 0.3, hPitch: 0.0, hYaw: -0.5,
    rHipX: 0.28, rHipZ: 0.14, rKnee: 0.34, rFoot: -0.15, lHipX: -0.42, lHipZ: -0.12, lKnee: 0.44,
    wX: 13.0, wY: 57.0, wZ: 0.0, wRX: 0.5, wRY: 0.1, wRZ: -0.1,
    lh: [-6.5, 12.5, 23.5], lp: [-1, -0.3, -0.6], rp: [1, -0.45, -0.7],
    glow: 0.95, flowX: 0.36, flowAmp: 0.2, flowAmpZ: 0.14, tide: 0.15,
  });
  const A0_STRIKE = mkPose({
    by: -3.9, bPitch: 0.11, bYaw: -0.16, tPitch: 0.17, tYaw: -0.22, hPitch: -0.08, hYaw: 0.34,
    rHipX: 0.52, rHipZ: 0.12, rKnee: 0.2, rFoot: -0.42, lHipX: -0.82, lHipZ: -0.08, lKnee: 0.72,
    wX: 5.0, wY: 61.0, wZ: 18.0, wRX: 1.44, wRY: 0.16, wRZ: 0.02,
    lhGrip: 2.0, lp: [0.35, -0.85, -0.35], rp: [1, -0.5, -0.6],
    glow: 1.7, flowX: 0.52, flowAmp: 0.24, flowAmpZ: 0.16, tide: 0.4, sweep: 0.32, sweepRot: 0.4,
  });

  // --- attack 1: wide horizontal sweep
  const A1_WIND = mkPose({
    by: -2.6, bPitch: 0.05, bYaw: 0.42, tPitch: 0.06, tYaw: 0.36, tRoll: 0.04, hPitch: -0.02, hYaw: -0.62, hRoll: -0.04,
    rHipX: 0.24, rHipZ: 0.14, rKnee: 0.3, rFoot: -0.1, lHipX: -0.36, lHipZ: -0.14, lKnee: 0.4,
    wX: 14.5, wY: 58.0, wZ: 1.0, wRX: 1.35, wRY: 1.85, wRZ: 0.05,
    lh: [-23.5, 8.0, 12.0], lp: [-1, -0.4, -0.6], rp: [1, -0.35, -0.8],
    glow: 0.95, flowX: 0.4, flowAmp: 0.22, flowAmpZ: 0.15, sweep: 0.0, sweepRot: 2.2, tide: 0.15,
  });
  const A1_STRIKE = mkPose({
    by: -3.0, bPitch: 0.1, bYaw: -0.48, tPitch: 0.14, tYaw: -0.38, tRoll: -0.05, hPitch: -0.06, hYaw: 0.72, hRoll: 0.05,
    rHipX: 0.42, rHipZ: 0.12, rKnee: 0.28, rFoot: -0.35, lHipX: -0.68, lHipZ: -0.1, lKnee: 0.58,
    wX: 4.5, wY: 60.0, wZ: 11.0, wRX: 1.42, wRY: -1.15, wRZ: -0.04,
    lh: [-24.0, 11.0, -6.0], lp: [-1, -0.35, -0.6], rp: [1, -0.4, -0.75],
    glow: 1.5, flowX: 0.56, flowAmp: 0.26, flowAmpZ: 0.18, sweep: 1.0, sweepRot: -1.2, tide: 0.45,
  });

  // --- attack 2: rising uppercut slam
  const A2_WIND = mkPose({
    by: -5.5, bPitch: 0.14, bYaw: 0.1, tPitch: 0.26, tYaw: 0.2, hPitch: -0.1, hYaw: -0.2,
    rHipX: -0.1, rHipZ: 0.16, rKnee: 0.85, rFoot: 0.0, lHipX: -0.5, lHipZ: -0.14, lKnee: 0.95,
    wX: 10.5, wY: 50.0, wZ: 11.0, wRX: 1.2, wRY: 0.75, wRZ: 0.08,
    lh: [-17.0, 1.0, 15.0], lp: [-1, -0.35, -0.65], rp: [1, -0.45, -0.7],
    glow: 0.9, flowX: 0.28, flowAmp: 0.2, flowAmpZ: 0.12, tide: 0.12,
  });
  const A2_STRIKE = mkPose({
    by: 1.8, bPitch: -0.05, bYaw: -0.06, tPitch: -0.1, tYaw: -0.08, hPitch: -0.18, hYaw: 0.1,
    rHipX: 0.2, rHipZ: 0.14, rKnee: 0.12, rFoot: -0.45, lHipX: -0.22, lHipZ: -0.12, lKnee: 0.2, lFoot: -0.2,
    wX: 2.0, wY: 70.0, wZ: 9.0, wRX: 0.5, wRY: -0.2, wRZ: 0.03,
    lhGrip: 6.0, lp: [0.3, -0.8, -0.5], rp: [1, -0.5, -0.6],
    glow: 1.75, flowX: 0.42, flowAmp: 0.26, flowAmpZ: 0.18, sweep: 0.0, sweepRot: -0.7, tide: 0.65,
  });

  // --- attack 3: spinning whirlpool twirl
  const A3_WIND = mkPose({
    by: -4.0, bPitch: 0.08, tPitch: 0.1, tYaw: 0.18, hPitch: -0.04, hYaw: -0.15,
    rHipX: -0.2, rHipZ: 0.2, rKnee: 0.6, lHipX: -0.4, lHipZ: -0.18, lKnee: 0.7,
    wX: 12.5, wY: 54.0, wZ: 9.0, wRX: 0.85, wRY: 0.85, wRZ: 0.18,
    lh: [-20.0, 8.0, 12.0], lp: [-1, -0.4, -0.65], rp: [1, -0.45, -0.7],
    glow: 0.95, flowX: 0.35, flowAmp: 0.22, flowAmpZ: 0.16, sweep: 0.0, sweepRot: 0.7, tide: 0.25,
  });
  const A3_STRIKE = mkPose({
    by: 2.2, bPitch: 0.02, bRoll: 0.05, tPitch: 0.1, tYaw: 0.15, tRoll: 0.06, hPitch: -0.04, hYaw: -0.1, hRoll: -0.05,
    rHipX: 0.28, rHipZ: 0.22, rKnee: 0.3, rFoot: -0.35, lHipX: -0.5, lHipZ: -0.16, lKnee: 0.95, lFoot: -0.2,
    wX: 15.0, wY: 60.0, wZ: 6.5, wRX: 1.46, wRY: 0.18, wRZ: 0.0,
    lh: [-26.5, 3.0, 7.5], lp: [-1, -0.2, -0.8], rp: [1, -0.3, -0.85],
    glow: 1.6, flowX: 0.58, flowAmp: 0.28, flowAmpZ: 0.24, sweep: 0.95, sweepRot: -0.5, tide: 0.85,
  });

  // --- heavy two-handed slam
  const HV_WIND = mkPose({
    by: 1.4, bPitch: -0.07, tPitch: -0.14, tYaw: 0.04, hPitch: -0.16, hYaw: -0.02,
    rHipX: 0.18, rHipZ: 0.16, rKnee: 0.14, rFoot: -0.2, lHipX: -0.2, lHipZ: -0.14, lKnee: 0.18, lFoot: -0.15,
    wX: 2.0, wY: 83.0, wZ: -3.0, wRX: -0.5, wRY: 0.0, wRZ: 0.02,
    lhGrip: 14.0, lp: [0.3, -0.8, -0.45], rp: [1, -0.6, -0.55],
    glow: 1.2, flowX: 0.3, flowAmp: 0.22, flowAmpZ: 0.16, tide: 0.3, sweep: 0.0, sweepRot: 0,
  });
  const HV_STRIKE = mkPose({
    by: -5.5, bPitch: 0.15, tPitch: 0.4, tYaw: 0.02, hPitch: -0.14, hYaw: 0.0,
    rHipX: 0.45, rHipZ: 0.16, rKnee: 0.16, rFoot: -0.55, lHipX: -0.92, lHipZ: -0.12, lKnee: 0.98,
    wX: 0.5, wY: 56.0, wZ: 21.0, wRX: 2.0, wRY: 0.0, wRZ: 0.0,
    lhGrip: 1.5, lp: [0.3, -0.85, -0.4], rp: [1, -0.5, -0.6],
    glow: 2.0, flowX: 0.6, flowAmp: 0.28, flowAmpZ: 0.2, wave: 1.0, tide: 0.95, sweep: 0.45, sweepRot: -1.5,
  });

  // --- dash
  const P_DASH = mkPose({
    by: 1.0, bPitch: 0.36, tPitch: 0.2, tYaw: -0.16, hPitch: -0.44, hYaw: 0.14,
    rHipX: 0.95, rHipZ: 0.1, rKnee: 0.2, rFoot: -0.45, lHipX: -0.9, lHipZ: -0.08, lKnee: 0.55,
    wX: 2.5, wY: 59.0, wZ: 16.0, wRX: 1.25, wRY: 0.14, wRZ: 0.02,
    lhGrip: 2.5, lp: [0.35, -0.85, -0.4], rp: [1, -0.5, -0.6],
    glow: 1.3, flowX: 1.05, flowAmp: 0.24, flowAmpZ: 0.06, tide: 0.25, sweep: 0.0, sweepRot: 0,
  });
  const P_HIT = mkPose({
    by: -2.0, bz: -4.0, bPitch: -0.26, bYaw: -0.08, bRoll: 0.07, tPitch: -0.22, tYaw: 0.24, tRoll: 0.09,
    hPitch: -0.18, hYaw: 0.14, hRoll: 0.1,
    rHipX: 0.34, rHipZ: 0.14, rKnee: 0.46, rFoot: -0.25, lHipX: -0.4, lHipZ: -0.1, lKnee: 0.4,
    wX: 16.3, wY: 51.5, wZ: 5.8, wRX: -0.2, wRY: 0.1, wRZ: 0.16,
    lh: [-26.0, 18, -6], lp: [-1, -0.3, -0.6], rp: [1, -0.45, -0.7],
    glow: 0.35, flowX: 0.4, flowAmp: 0.2, flowAmpZ: 0.14,
  });
  const P_DOWN = mkPose({
    by: -24.0, bz: -1.5, bPitch: 0.08, bYaw: -0.06, bRoll: 0.03,
    tPitch: 0.38, tYaw: 0.08, tRoll: 0.04, hPitch: 0.3, hYaw: 0.06, hRoll: 0.04,
    rHipX: -0.03, rHipZ: 0.14, rKnee: 1.65, rFoot: 0.65, lHipX: -1.56, lHipZ: -0.18, lKnee: 1.95, lFoot: 0.0,
    wX: 16.2, wY: 46.4, wZ: 6.2, wRX: 0.02, wRY: 0.0, wRZ: 0.08,
    lh: [-8.0, 2.0, 18.0], lp: [-0.9, -0.3, -0.7], rp: [1, -0.45, -0.7],
    glow: 0.3, flowX: 0.15, flowAmp: 0.04, flowAmpZ: 0.03,
  });
  const P_VICTORY_BASE = mkPose({
    by: -0.5, bPitch: -0.03, tPitch: -0.06, tYaw: -0.06, hPitch: -0.08, hYaw: -0.1,
    rHipX: 0.14, rHipZ: 0.17, rKnee: 0.12, lHipX: -0.18, lHipZ: -0.16, lKnee: 0.2,
    wX: 16.8, wY: 46.4, wZ: 6.9, wRX: 0.015, wRY: 0.0, wRZ: 0.03,
    lh: [-25.0, 46.0, 5.0], lp: [-0.7, -0.55, -0.4], rp: [1, -0.4, -0.8],
    glow: 0.9, aura: 0.1, flowX: 0.06, flowAmp: 0.15, flowAmpZ: 0.11, tide: 0.28,
  });

  // Live pose objects
  const T = Object.assign({}, P_REST);
  const cur = Object.assign({}, P_REST);
  let flowPhase = 0, phaseSpeed = 4.4, simT = 0, painOn = false, orbTime = 0, spinCur = 0;

  function blendT(A, Bp, k) {
    for (let i = 0; i < PKEYS.length; i++) { const key = PKEYS[i]; T[key] = A[key] + (Bp[key] - A[key]) * k; }
  }
  const _le = new THREE.Euler(), _lq = new THREE.Quaternion(), _lv = new THREE.Vector3();
  function liveLeftGrip() {
    _le.set(T.wRX, T.wRY, T.wRZ, 'YXZ'); _lq.setFromEuler(_le);
    _lv.set(0, T.lhY, 0).applyQuaternion(_lq);
    _lv.x += T.wX; _lv.y += T.wY - TORSO_Y; _lv.z += T.wZ;
    _le.set(T.tPitch, T.tYaw, T.tRoll); _lq.setFromEuler(_le).invert();
    _lv.applyQuaternion(_lq);
    T.qlx = _lv.x; T.qly = _lv.y; T.qlz = _lv.z;
  }
  const legCycle = (phase, out) => {
    out.hip = -0.9 * Math.sin(phase) - 0.05;
    out.knee = 0.12 + 1.08 * Math.max(0, -Math.sin(phase + 0.3));
    out.foot = clamp(-(out.hip + out.knee) * 0.5 + 0.22, -0.55, 0.4) * 0.5;
    return out;
  };
  const lcR = { hip: 0, knee: 0, foot: 0 }, lcL = { hip: 0, knee: 0, foot: 0 };

  // IK scratch
  const _d = new THREE.Vector3(), _n = new THREE.Vector3(), _pp = new THREE.Vector3(), _up = new THREE.Vector3(),
    _fore = new THREE.Vector3(), _xb = new THREE.Vector3(), _yb = new THREE.Vector3(), _zb = new THREE.Vector3(),
    _mk = new THREE.Matrix4(), _S = new THREE.Vector3(), _tg = new THREE.Vector3(), _pl = new THREE.Vector3(),
    _qT = new THREE.Quaternion(), _eT = new THREE.Euler();

  function solveArm(shoulder, elbow, S, target, pole, l1, l2) {
    _d.subVectors(target, S);
    let dist = _d.length();
    if (dist < 1e-4) { _d.set(0, -1, 0); dist = 1e-4; }
    _n.copy(_d).multiplyScalar(1 / dist);
    const dc = clamp(dist, Math.abs(l1 - l2) + 1.2, l1 + l2 - 0.04);
    _pp.copy(pole).addScaledVector(_n, -pole.dot(_n));
    if (_pp.lengthSq() < 1e-5) _pp.set(0, -1, 0).addScaledVector(_n, _n.y);
    _pp.normalize();
    const cosA = clamp((l1 * l1 + dc * dc - l2 * l2) / (2 * l1 * dc), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    _up.copy(_n).multiplyScalar(cosA).addScaledVector(_pp, sinA);
    _fore.copy(_n).multiplyScalar(dc).addScaledVector(_up, -l1);
    if (_fore.lengthSq() < 1e-6) _fore.copy(_n); else _fore.normalize();
    _yb.copy(_up).multiplyScalar(-1);
    _zb.copy(_fore).addScaledVector(_up, -_fore.dot(_up));
    if (_zb.lengthSq() < 1e-6) _zb.copy(_pp); else _zb.normalize();
    _xb.crossVectors(_yb, _zb);
    _mk.makeBasis(_xb, _yb, _zb);
    shoulder.quaternion.setFromRotationMatrix(_mk);
    const interior = Math.acos(clamp((l1 * l1 + l2 * l2 - dc * dc) / (2 * l1 * l2), -1, 1));
    elbow.rotation.set(-(Math.PI - interior), 0, 0);
  }

  // ---------------------------------------------------------------------------
  // UPDATE
  // ---------------------------------------------------------------------------
  function update(anim, dt, time) {
    if (!anim) anim = {};
    if (typeof dt !== 'number' || !(dt > 0)) dt = 1 / 60;
    dt = Math.min(dt, 0.05);
    if (typeof time !== 'number') { simT += dt; time = simT; }
    const state = anim.state || 'idle';
    const t = typeof anim.t === 'number' ? anim.t : 0;
    let at = typeof anim.attackT === 'number' ? clamp(anim.attackT, 0, 1) : clamp(t, 0, 1);
    const step = ((anim.attackStep | 0) % 4 + 4) % 4;
    let spin = 0, spinActive = false, spinTarget = 0, lam = 12, flowTarget = 4.4, pain = false;
    const s1 = Math.sin(time * 1.9), s2 = Math.sin(time * 1.3 + 0.4), s3 = Math.sin(time * 0.62);

    if (state === 'idle') {
      Object.assign(T, P_REST);
      T.by = -0.45 + s1 * 0.5;
      T.bPitch = 0.015 + s1 * 0.01;
      T.tPitch = 0.02 + s1 * 0.014;
      T.tRoll = s2 * 0.012;
      T.hPitch = 0.01 - s1 * 0.012;
      T.hYaw = 0.06 + s3 * 0.07;
      T.hRoll = s2 * 0.014;
      T.tYaw = -0.05 + s3 * 0.02;
      T.wZ = 6.8 + Math.sin(time * 1.5) * 0.15;
      T.wRX = 0.02 + Math.sin(time * 1.5) * 0.012;
      T.wRZ = 0.028 + Math.sin(time * 1.5) * 0.016;
      T.qlz = 3.4 + s2 * 0.25; T.qly = -4.8 + s1 * 0.3;
      T.glow = 0.52 + 0.1 * Math.sin(time * 4.2);
      T.flowAmp = 0.105 + 0.02 * Math.sin(time * 1.3);
      T.flowAmpZ = 0.1;
      lam = 11; flowTarget = 4.4;
    } else if (state === 'run') {
      const mv = typeof anim.moveT === 'number' ? anim.moveT : time * 0.16;
      const ph = mv * 36;
      const sn = Math.sin(ph), cs = Math.cos(ph);
      Object.assign(T, P_REST);
      T.by = 1.15 + 1.5 * Math.abs(sn);
      T.bz = 0.4;
      T.bPitch = 0.2 + 0.025 * sn;
      T.tPitch = 0.07; T.tYaw = 0.15 * sn; T.tRoll = 0.03 * sn;
      T.hPitch = -0.24; T.hYaw = -0.13 * sn; T.hRoll = -0.02 * sn;
      legCycle(ph + Math.PI, lcR); legCycle(ph, lcL);
      T.rHipX = lcR.hip; T.rKnee = lcR.knee; T.rFoot = lcR.foot; T.rHipZ = 0.08;
      T.lHipX = lcL.hip; T.lKnee = lcL.knee; T.lFoot = lcL.foot; T.lHipZ = -0.08;
      T.wX = 20.2 + 0.8 * sn; T.wY = 57.0 + 1.4 * Math.abs(cs); T.wZ = 9.5 + 1.8 * sn;
      T.wRX = 0.72 + 0.06 * sn; T.wRY = 0.22 + 0.08 * sn; T.wRZ = -0.48;
      T.qlx = -18.2; T.qly = 7.5 + 3.5 * sn; T.qlz = 8.5 - 8.0 * sn;
      T.lpx = -1; T.lpy = -0.5; T.lpz = -0.6; T.rpx = 1; T.rpy = -0.45; T.rpz = -0.7;
      T.glow = 0.78;
      T.flowX = 0.86; T.flowAmp = 0.24; T.flowAmpZ = 0.05;
      lam = 16; flowTarget = 26; T.by += 0.25 * sn;
    } else if (state === 'attack') {
      let A, Bp, k;
      if (at < 0.3) {
        A = P_READY; Bp = step === 0 ? A0_WIND : step === 1 ? A1_WIND : step === 2 ? A2_WIND : A3_WIND; k = smooth(at / 0.3);
      } else if (at < 0.65) {
        A = step === 0 ? A0_WIND : step === 1 ? A1_WIND : step === 2 ? A2_WIND : A3_WIND;
        Bp = step === 0 ? A0_STRIKE : step === 1 ? A1_STRIKE : step === 2 ? A2_STRIKE : A3_STRIKE;
        k = smooth((at - 0.3) / 0.35);
      } else {
        A = step === 0 ? A0_STRIKE : step === 1 ? A1_STRIKE : step === 2 ? A2_STRIKE : A3_STRIKE;
        Bp = P_READY; k = smooth((at - 0.65) / 0.35);
      }
      blendT(A, Bp, k);
      if (T.lg > 0.5) liveLeftGrip();
      if (step === 3) {
        const prog = clamp((at - 0.3) / 0.35, 0, 1);
        const e = prog < 0.5 ? 2 * prog * prog : 1 - Math.pow(-2 * prog + 2, 2) / 2;
        spinActive = true; spinTarget = TAU * e;
        if (at >= 0.3 && at < 0.65) T.sweepRot = -0.4 + spinTarget;
      }
      if (at >= 0.3 && at < 0.65) { T.glow += 0.35; T.tide += 0.12; }
      lam = 28; flowTarget = 15;
    } else if (state === 'heavy') {
      let A, Bp, k;
      if (at < 0.36) { A = P_READY; Bp = HV_WIND; k = smooth(at / 0.36); }
      else if (at < 0.62) { A = HV_WIND; Bp = HV_STRIKE; k = smooth((at - 0.36) / 0.26); }
      else { A = HV_STRIKE; Bp = P_READY; k = smooth((at - 0.62) / 0.38); }
      blendT(A, Bp, k);
      if (T.lg > 0.5) liveLeftGrip();
      if (at >= 0.36 && at < 0.62) { T.glow += 0.4; T.tide += 0.1; }
      lam = 25; flowTarget = 12;
    } else if (state === 'dash') {
      blendT(P_DASH, P_DASH, 0);
      T.by += Math.sin(time * 22) * 0.4;
      T.wZ += Math.sin(time * 9) * 0.5;
      if (T.lg > 0.5) liveLeftGrip();
      lam = 20; flowTarget = 28;
    } else if (state === 'ult') {
      const w = Math.sin(time * 3.0), w2 = Math.sin(time * 3.0 + 0.6), w3 = Math.sin(time * 1.7);
      Object.assign(T, P_REST);
      T.by = 9.0 + w * 1.1;
      T.bPitch = -0.04; T.bRoll = w3 * 0.02; T.bYaw = 0.04 * Math.sin(time * 0.9);
      T.tPitch = -0.1 + w * 0.022; T.tYaw = 0.05; T.tRoll = w3 * 0.015;
      T.hPitch = -0.14; T.hYaw = -0.04 + Math.sin(time * 1.3) * 0.05; T.hRoll = 0;
      T.lHipX = -0.3 + w * 0.04; T.lHipZ = -0.08; T.lKnee = 0.44; T.lFoot = 0.42;
      T.rHipX = 0.14; T.rHipZ = 0.12; T.rKnee = 0.32; T.rFoot = 0.48;
      T.wX = 13.2 + Math.sin(time * 2.2) * 0.5; T.wY = 92.5 + w2 * 1.2; T.wZ = 5.0;
      T.wRX = -0.16 + w2 * 0.02; T.wRY = 0.1 + Math.sin(time * 1.8) * 0.08; T.wRZ = -0.2 + w * 0.025;
      T.lg = 1; T.lhY = 9.0;
      T.lpx = 0.35; T.lpy = -0.8; T.lpz = -0.45;
      T.rpx = 1; T.rpy = -0.5; T.rpz = -0.6;
      liveLeftGrip();
      T.glow = 2.05 + 0.35 * Math.sin(time * 9);
      T.aura = 1; T.tide = 0.88 + 0.12 * Math.sin(time * 4);
      T.sweep = 0; T.sweepRot = 0;
      T.flowX = 0.55; T.flowAmp = 0.26; T.flowAmpZ = 0.2;
      lam = 8; flowTarget = 8.5;
    } else if (state === 'hit') {
      Object.assign(T, P_HIT);
      T.by += Math.sin(time * 30) * 0.25;
      T.bPitch += Math.sin(time * 26) * 0.02;
      T.glow = 0.35 + 0.08 * Math.sin(time * 18);
      pain = true;
      lam = 28; flowTarget = 8;
    } else if (state === 'down') {
      Object.assign(T, P_DOWN);
      T.hPitch = 0.3 + Math.sin(time * 1.6) * 0.03;
      T.glow = 0.28 + 0.05 * Math.sin(time * 2.4);
      pain = true;
      lam = 9; flowTarget = 2.2;
    } else if (state === 'victory') {
      const w = Math.sin(time * 2.8), w2 = Math.sin(time * 2.0 + 0.5);
      Object.assign(T, P_VICTORY_BASE);
      T.by = -0.5 + w * 0.5;
      T.bPitch = -0.03 + w * 0.008;
      T.tPitch = -0.06 + w * 0.01;
      T.hPitch = -0.08 - w * 0.015; T.hYaw = -0.1 + Math.sin(time * 0.9) * 0.05;
      T.qly = 46.0 + w * 1.3; T.qlz = 5.0 + w2 * 0.8;
      T.wRZ = 0.03 + 0.012 * Math.sin(time * 1.5);
      T.glow = 0.92 + 0.12 * Math.sin(time * 4.2);
      T.aura = 0.12 + 0.04 * w;
      T.tide = 0.3 + 0.08 * w;
      T.flowAmp = 0.15 + 0.02 * w;
      lam = 8; flowTarget = 5.5;
    } else {
      Object.assign(T, P_REST); lam = 10;
    }

    // whirl spin: exact during step-3 twirl; if interrupted mid-spin, finish the turn
    // smoothly to the next full revolution (which is visually identical to 0).
    if (spinActive) {
      spinCur = spinTarget;
      if (spinCur >= TAU - 1e-4) spinCur = 0;
      spin = spinCur;
    } else if (spinCur > 0.0005) {
      spinCur = damp(spinCur, TAU, 12, dt);
      if (TAU - spinCur < 0.012) spinCur = 0;
      spin = spinCur;
    }

    // damp pose
    for (let i = 0; i < PKEYS.length; i++) { const key = PKEYS[i]; cur[key] = damp(cur[key], T[key], lam, dt); }
    phaseSpeed = damp(phaseSpeed, flowTarget, 5, dt);
    flowPhase += phaseSpeed * dt;
    orbTime = time;

    // apply body transforms
    body.position.set(0, cur.by, cur.bz);
    body.rotation.set(cur.bPitch, cur.bYaw + spin, cur.bRoll);
    torso.rotation.set(cur.tPitch, cur.tYaw, cur.tRoll);
    head.rotation.set(cur.hPitch, cur.hYaw, cur.hRoll);
    legR.hip.rotation.set(cur.rHipX, 0, cur.rHipZ);
    legR.knee.rotation.x = cur.rKnee;
    legR.foot.rotation.x = -(cur.bPitch + cur.rHipX + cur.rKnee) + cur.rFoot;
    legL.hip.rotation.set(cur.lHipX, 0, cur.lHipZ);
    legL.knee.rotation.x = cur.lKnee;
    legL.foot.rotation.x = -(cur.bPitch + cur.lHipX + cur.lKnee) + cur.lFoot;

    // weapon + arm IK
    weapon.position.set(cur.wX, cur.wY, cur.wZ);
    weapon.rotation.set(cur.wRX, cur.wRY, cur.wRZ);
    _eT.set(cur.tPitch, cur.tYaw, cur.tRoll);
    _qT.setFromEuler(_eT).invert();
    _tg.set(cur.wX, cur.wY - TORSO_Y, cur.wZ).applyQuaternion(_qT);
    _pl.set(cur.rpx, cur.rpy, cur.rpz);
    _S.set(SH_R[0], SH_R[1], SH_R[2]);
    solveArm(armR.sh, armR.el, _S, _tg, _pl, L1, L2);
    _tg.set(cur.qlx, cur.qly, cur.qlz);
    _pl.set(cur.lpx, cur.lpy, cur.lpz);
    _S.set(SH_L[0], SH_L[1], SH_L[2]);
    solveArm(armL.sh, armL.el, _S, _tg, _pl, L1, L2);

    // cloth & hair
    for (let c = 0; c < chains.length; c++) {
      const ch = chains[c];
      const js = ch.joints;
      for (let i = 0; i < js.length; i++) {
        const jt = js[i];
        const wave = Math.sin(flowPhase - i * 1.05 + ch.off);
        const wave2 = Math.sin(flowPhase * 0.81 - i * 0.9 + ch.off * 1.7 + 0.6);
        const k = cur.flowX * (i === 0 ? ch.k0 : ch.k1);
        jt.j.rotation.x = jt.bx + k + cur.flowAmp * ch.ampScale * (0.45 + 0.28 * i) * wave;
        jt.j.rotation.z = jt.bz + cur.flowAmpZ * ch.ampScale * (0.5 + 0.2 * i) * wave2;
      }
    }

    // water orb & ribbons
    const glow = cur.glow;
    const orbA = orbTime * (1.5 + glow * 0.5);
    waterRig.rotation.y = orbA;
    orbGroup.position.y = Math.sin(orbA * 1.7) * 2.2;
    dropRig.rotation.y = -orbA * 1.5;
    ribbonA.rotation.set(1.12 + Math.sin(orbTime * 0.9) * 0.14, -orbTime * (1.25 + glow * 0.42), 0.35);
    ribbonB.rotation.set(-0.95, orbTime * (1.0 + glow * 0.3) + 1.3, -0.45);

    // gems, orb, sprites
    matGem.emissiveIntensity = 0.6 + glow * 1.5 + 0.22 * Math.sin(orbTime * 5.2);
    matOrb.emissiveIntensity = 0.85 + glow * 1.6 + 0.3 * Math.sin(orbTime * 6.0);
    matOrbCore.emissiveIntensity = 1.0 + glow * 1.2;
    matRibbonA.opacity = clamp(0.45 + glow * 0.25, 0, 0.95);
    matRibbonB.opacity = clamp(0.35 + glow * 0.2, 0, 0.85);
    const tgOp = clamp(0.16 + glow * 0.2, 0, 0.72);
    tridentGlow.material.opacity = tgOp;
    tridentGlow.scale.setScalar(26 + glow * 12 + 2 * Math.sin(orbTime * 6.2));
    orbHalo.material.opacity = clamp(0.28 + glow * 0.2, 0, 0.82);
    orbHalo.scale.setScalar(26 + glow * 11 + 2.2 * Math.sin(orbTime * 5.4));
    tridentGlow.visible = tgOp > 0.02; orbHalo.visible = true;

    const aura = clamp(cur.aura, 0, 1.3);
    auraBack.visible = aura > 0.02;
    if (auraBack.visible) {
      auraBack.material.opacity = clamp(aura * (0.62 + 0.08 * Math.sin(orbTime * 8)), 0, 0.9);
      auraBack.scale.setScalar(140 + aura * 40 + 8 * Math.sin(orbTime * 6.3));
    }
    bodyAura.visible = aura > 0.02;
    if (bodyAura.visible) {
      bodyAura.material.opacity = clamp(aura * (0.55 + 0.08 * Math.sin(orbTime * 11)), 0, 0.85);
      bodyAura.scale.setScalar(88 + aura * 24);
    }

    // tide rings
    const tide = clamp(cur.tide, 0, 1.1);
    ringA.visible = ringB.visible = tide > 0.015;
    if (tide > 0.015) {
      const ro = clamp(tide * (0.62 + 0.14 * Math.sin(orbTime * 4)), 0, 0.92);
      matRingA.opacity = ro; matRingB.opacity = ro * 0.7;
      ringA.scale.setScalar(30 * (1 + 0.05 * Math.sin(orbTime * 3.1) + tide * 0.06));
      ringB.scale.setScalar(39 * (1 + 0.06 * Math.sin(orbTime * 2.6 + 1.2) + tide * 0.05));
      ringA.rotation.z = orbTime * 0.7; ringB.rotation.z = -orbTime * 0.5;
    }

    // slash arcs
    const sw = clamp(cur.sweep, 0, 1);
    slashA.visible = slashB.visible = sw > 0.02;
    if (sw > 0.02) {
      matArcA.opacity = sw * 0.8; matArcB.opacity = sw * 0.62;
      const sc = 0.86 + sw * 0.16;
      slashA.scale.setScalar(sc); slashB.scale.setScalar(sc);
      slashA.rotation.set(Math.PI / 2, 0, cur.sweepRot + 0.2);
      slashB.rotation.set(Math.PI / 2, 0, cur.sweepRot + 0.75);
    }

    // heavy wave FX (crest rolls forward ahead of the trident head)
    const wv = clamp(cur.wave, 0, 1);
    waveFX.visible = wv > 0.02;
    if (waveFX.visible) {
      matWave.opacity = wv * 0.88; matWave2.opacity = wv * 0.8; matWaveFlat.opacity = wv * 0.75;
      const wsy = 0.55 + wv * 0.7;
      waveCrest.scale.set(0.85 + wv * 0.6, wsy, 1);
      waveCrest2.scale.set(0.85 + wv * 0.5, wsy, 1);
      const wzp = 56 + wv * 20;
      waveCrest.position.z = wzp; waveCrest2.position.z = wzp - 1.1;
      waveFlat.scale.setScalar(24 + wv * 34);
    }

    // ult lightning bolts
    const boltsOn = aura > 0.3;
    boltFX.visible = boltsOn;
    if (boltsOn) {
      boltFX.rotation.y = orbTime * 2.2;
      const bs = 0.94 + 0.06 * Math.sin(orbTime * 15);
      boltFX.scale.set(bs, 1 + 0.04 * Math.sin(orbTime * 11), bs);
      for (let i = 0; i < boltChains.length; i++) boltChains[i].visible = Math.sin(orbTime * 17 + i * 2.13) > -0.55;
    }

    // expressions
    if (pain !== painOn) { painOn = pain; faceCalm.visible = !pain; facePain.visible = pain; }

    // shadow follows hover height
    const lift = cur.by > 0 ? cur.by : 0;
    shadow.scale.set(34 * (1 - Math.min(0.2, lift * 0.018)), 15 * (1 - Math.min(0.25, lift * 0.022)), 1);
    shadow.material.opacity = 0.34 * (1 - Math.min(0.45, lift * 0.035));
  }

  function dispose() {
    disposeObject(root);
    for (const g of geos) { try { g.dispose(); } catch (_) { /* ignore */ } }
    for (const tx of textures) { try { tx.dispose(); } catch (_) { /* ignore */ } }
    mats.length = 0;
  }

  // start in rest pose
  update({ state: 'idle' }, 1 / 60, 0);

  return { group: root, height: 118, update, dispose };
}
