// SATRIA AMUK 3D — STAGE 2 BOSS: TAIPAN ("Raja Peti Kemas & Utang")
// Procedural Three.js model. Units = legacy data px, Y up, feet at y=0, forward = +Z.
// Extravagant white pinstripe suit, emerald waistcoat/cravat, big golden crown,
// monocle, curled moustache, pinky ring, white-gold shoes, emerald wings of flying
// Rp banknotes, and the golden briefcase-cannon "Meriam Amplop".
//
// API: createTaipan3D() -> { group, height: 142, update(e, time, dt), dispose() }
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  TAU, clamp, lerp, easeOutCubic, easeInOut, damp,
  toonMat, basicMat, addOutline, part, G, canvasTexture, glowSprite, blobShadow, disposeObject,
} from './kit.js';

const DOWN = new THREE.Vector3(0, -1, 0);
const L1 = 27;       // upper arm (shoulder -> elbow)
const L2 = 28.8;     // forearm (elbow -> hand grip centre)
const SHOULDER_L = new THREE.Vector3(-36.5, 96.8, 1.5);
const SHOULDER_R = new THREE.Vector3(36.5, 96.8, 1.5);
const GRIP_LEAD = new THREE.Vector3(0, 3.6, 8.0);          // top of briefcase handle
const GRIP_SUPPORT = new THREE.Vector3(-18.2, -10.0, 12.5); // side bar on case
const HEAD_Y = 103.5;
const HEAD_Z = 3.0;

// ---- Banknote fan definition (capeRoot local): [x,y,z, rz, ry, rx, scale, tint, phase, drift]
const NOTE_DEFS = [
  // right fan (+X) — fanned wide & high so it reads on the far side of the tycoon
  [36, 22, -3, -0.16, 0.20, 0.05, 25, 0, 0.3, 0.6],
  [54, 17, -7, -0.27, 0.30, -0.05, 26, 1, 1.4, 0.7],
  [72, 8, -11, -0.40, 0.38, 0.10, 25, 0, 2.4, 0.8],
  [86, -7, -13, -0.52, 0.44, -0.08, 26, 2, 3.1, 0.9],
  [68, -15, -15, -0.20, 0.34, 0.06, 26, 1, 4.0, 0.8],
  [86, -29, -12, -0.30, 0.38, -0.10, 25, 0, 4.8, 0.7],
  [66, -40, -16, 0.08, 0.28, 0.12, 26, 2, 5.5, 0.9],
  [48, -26, -10, 0.10, 0.20, -0.05, 24, 3, 6.1, 0.6],
  [78, -52, -10, 0.20, 0.32, 0.05, 25, 1, 6.8, 0.8],
  [42, -2, -12, 0.03, 0.16, 0.0, 24, 2, 7.4, 0.5],
  // left fan (-X)
  [-30, 19, -3, 0.15, -0.20, -0.05, 25, 0, 0.8, 0.6],
  [-48, 12, -7, 0.29, -0.30, 0.06, 26, 2, 1.9, 0.7],
  [-65, 3, -11, 0.42, -0.38, -0.08, 25, 1, 2.9, 0.8],
  [-79, -11, -13, 0.55, -0.44, 0.08, 26, 0, 3.7, 0.9],
  [-59, -21, -15, 0.22, -0.34, -0.06, 26, 2, 4.4, 0.8],
  [-76, -33, -12, 0.34, -0.38, 0.10, 25, 1, 5.2, 0.7],
  [-57, -44, -16, -0.10, -0.28, -0.12, 26, 0, 5.9, 0.9],
  [-41, -29, -10, -0.12, -0.20, 0.06, 24, 3, 6.5, 0.6],
  [-69, -56, -10, -0.18, -0.32, -0.05, 25, 2, 7.1, 0.8],
  [-36, -5, -12, -0.06, -0.16, 0.04, 24, 1, 7.8, 0.5],
  // loose notes escaping the cape
  [92, 34, -18, -0.60, 0.50, 0.20, 23, 3, 8.4, 1.6],
  [-88, 30, -18, 0.65, -0.50, -0.20, 23, 1, 9.1, 1.6],
  [96, -44, -20, -0.25, 0.55, 0.15, 23, 0, 9.8, 1.4],
  [-90, -50, -20, 0.30, -0.55, -0.15, 23, 2, 10.4, 1.4],
];
const NOTE_TINTS = [0xffffff, 0xfff0bf, 0xd7ffd0, 0xffe6a0];

const BASE_POSE = {
  rigY: 0, rigX: 0, rigZ: 0, rigRoll: 0,
  legLx: 0, legRx: 0, legLz: -0.04, legRz: 0.04,
  upperRx: 0.04, upperRy: 0, upperRz: 0,
  headRx: -0.02, headRy: -0.14, headRz: 0.05,
  cpx: -5, cpy: 86, cpz: 14, crx: -0.20, cry: 1.02, crz: 0.28,
  lfree: 0, lhx: -16, lhy: 84, lhz: 36,
  charge: 0, flash: 0, brim: 0.14, shockAmt: 0, shockScale: 30, shockAtMuzzle: 0,
  glint: 0.1,
  browAngry: 0.5, browRaise: 0, eyeOpen: 0.94, lidY: 2.6, pupil: 1, lookX: 0.5, lookY: 0, eyeWobble: 0, monoPop: 0,
  mouthOpen: 0, mouthOuch: 0,
  mustPerk: 0.15, capeSpread: 0, aura: 0, stars: 0,
};
const POSE_LAMBDA = {
  charge: 17, flash: 27, brim: 18, shockAmt: 22, shockScale: 20, glint: 12, monoPop: 20,
  eyeWobble: 12, mouthOpen: 14, mouthOuch: 16, browAngry: 13, browRaise: 13, eyeOpen: 15, lidY: 15,
  pupil: 14, lookX: 16, lookY: 14, aura: 14, stars: 14, lfree: 13,
};
const _NUM_KEYS = Object.keys(BASE_POSE);

// ---------------------------------------------------------------------------
// small pure helpers
// ---------------------------------------------------------------------------
const _xm4 = new THREE.Matrix4();
const _xq = new THREE.Quaternion();
const _xe = new THREE.Euler();
const _xv = new THREE.Vector3();
function xform(geo, opts = {}) {
  const { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } = opts;
  const sv = typeof s === 'number' ? [s, s, s] : s;
  _xe.set(r[0], r[1], r[2], 'XYZ');
  _xq.setFromEuler(_xe);
  _xm4.compose(_xv.set(p[0], p[1], p[2]), _xq, new THREE.Vector3(sv[0], sv[1], sv[2]));
  geo.applyMatrix4(_xm4);
  return geo;
}
function mergeAll(geos) {
  const g = mergeGeometries(geos, false);
  for (const x of geos) x.dispose();
  if (!g) throw new Error('Taipan: mergeGeometries failed');
  return g;
}
function makeSprite(tex, color, size, opacity = 1, additive = true, depthTest = true) {
  const mat = new THREE.SpriteMaterial({
    map: tex, color: new THREE.Color(color), transparent: true, opacity,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    depthWrite: false, depthTest,
  });
  const s = new THREE.Sprite(mat);
  s.scale.set(size, size, 1);
  return s;
}

export function createTaipan3D() {
  const ownTextures = [];

  // =========================================================================
  // TEXTURES
  // =========================================================================
  const pinTex = canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f8f3e8'; ctx.fillRect(0, 0, w, h);
    // soft warm fold shading
    const gr = ctx.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, 'rgba(205,190,160,0.20)'); gr.addColorStop(0.25, 'rgba(255,255,255,0)');
    gr.addColorStop(0.75, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(205,190,160,0.20)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
    for (let x = 6; x < w; x += 16) {
      ctx.fillStyle = '#dfa92f'; ctx.globalAlpha = 0.9; ctx.fillRect(x, 0, 3, h);
      ctx.fillStyle = '#fff2b8'; ctx.globalAlpha = 0.5; ctx.fillRect(x + 3, 0, 1, h);
    }
    ctx.globalAlpha = 1;
  });
  pinTex.wrapS = THREE.RepeatWrapping; pinTex.wrapT = THREE.RepeatWrapping; pinTex.repeat.set(2, 1);
  ownTextures.push(pinTex);

  const noteTex = canvasTexture(256, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const rrb = (x, y, ww, hh, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + ww, y, x + ww, y + hh, r); ctx.arcTo(x + ww, y + hh, x, y + hh, r); ctx.arcTo(x, y + hh, x, y, r); ctx.arcTo(x, y, x + ww, y, r); ctx.closePath(); };
    // paper
    rrb(5, 5, w - 10, h - 10, 14); ctx.fillStyle = '#cfe8b0'; ctx.fill();
    ctx.save(); rrb(5, 5, w - 10, h - 10, 14); ctx.clip();
    // guilloche wavy lines
    ctx.strokeStyle = 'rgba(70,130,85,0.38)'; ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(0, 12 + i * 18); ctx.bezierCurveTo(60, 2 + i * 20, 170, 28 + i * 16, 256, 10 + i * 18); ctx.stroke(); }
    // diagonal sheen
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(84, 0); ctx.lineTo(24, 160); ctx.lineTo(-10, 160); ctx.fill();
    // emerald bottom band
    ctx.fillStyle = '#1c7a58'; ctx.fillRect(0, 122, 256, 38);
    ctx.fillStyle = 'rgba(246,185,59,0.85)'; ctx.fillRect(0, 118, 256, 5);
    // portrait medallion
    ctx.beginPath(); ctx.arc(70, 70, 43, 0, TAU); ctx.fillStyle = '#8fc191'; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = '#1c3c25'; ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.arc(70, 70, 40, 0, TAU); ctx.clip();
    ctx.fillStyle = '#1c3c25';
    ctx.beginPath(); ctx.ellipse(70, 96, 34, 28, 0, 0, TAU); ctx.fill();       // shoulders
    ctx.beginPath(); ctx.ellipse(70, 64, 21, 24, 0, 0, TAU); ctx.fill();       // head
    ctx.fillStyle = '#e7b53a';                                                // crown
    ctx.beginPath(); ctx.moveTo(50, 46); ctx.lineTo(52, 28); ctx.lineTo(60, 36); ctx.lineTo(65, 20); ctx.lineTo(70, 33); ctx.lineTo(76, 19); ctx.lineTo(81, 35); ctx.lineTo(90, 27); ctx.lineTo(90, 46); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#1c3c25'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#8fc191'; ctx.beginPath(); ctx.ellipse(70, 68, 11, 6, 0, 0, TAU); ctx.fill(); // moustache
    ctx.restore();
    // Rp
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 84px Impact, "Arial Black", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 9; ctx.strokeStyle = '#f6f2d8';
    ctx.strokeText('Rp', 176, 74); ctx.fillStyle = '#123a24'; ctx.fillText('Rp', 176, 74);
    // 1000
    ctx.font = '900 27px Impact, "Arial Black", sans-serif'; ctx.fillStyle = '#fff3c4';
    ctx.fillText('1000', 176, 137);
    ctx.font = '800 15px system-ui, sans-serif'; ctx.fillStyle = '#e6f5d2';
    ctx.textAlign = 'left'; ctx.fillText('BANK TAIPAN', 24, 140);
    ctx.textAlign = 'right'; ctx.fillText('TY-02', 232, 28);
    // corner rosettes
    for (const [cx, cy] of [[24, 26], [232, 134], [24, 134], [232, 26]]) { ctx.beginPath(); ctx.arc(cx, cy, 7, 0, TAU); ctx.fillStyle = '#f1d68a'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#1c3c25'; ctx.stroke(); }
    ctx.restore();
    // ink border
    rrb(5, 5, w - 10, h - 10, 14); ctx.lineWidth = 9; ctx.strokeStyle = '#14301f'; ctx.stroke();
    rrb(17, 17, w - 34, h - 34, 7); ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(20,48,31,0.7)'; ctx.stroke();
  });
  ownTextures.push(noteTex);

  const burstTex = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const c = w / 2;
    let g = ctx.createRadialGradient(c, c, 0, c, c, 122);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.22, 'rgba(255,232,150,0.9)'); g.addColorStop(0.55, 'rgba(255,170,50,0.32)'); g.addColorStop(1, 'rgba(255,160,40,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const star = (n, ro, ri, rot, fill) => {
      ctx.beginPath();
      for (let i = 0; i < n * 2; i++) {
        const a = rot + i * Math.PI / n; const r = i % 2 === 0 ? ro : ri;
        ctx.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
      }
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    };
    star(12, 124, 32, 0.12, 'rgba(255,210,74,0.75)');
    star(10, 100, 28, 0.42, 'rgba(255,244,200,0.92)');
    star(8, 62, 22, 0.18, 'rgba(255,255,255,1)');
    // emerald shards
    ctx.fillStyle = 'rgba(60,235,165,0.88)';
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6 + 0.55;
      ctx.save(); ctx.translate(c + Math.cos(a) * 64, c + Math.sin(a) * 64); ctx.rotate(a + Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(0, -24); ctx.quadraticCurveTo(12, 2, 0, 24); ctx.quadraticCurveTo(-12, 2, 0, -24); ctx.fill(); ctx.restore();
    }
    // flying specks
    ctx.fillStyle = 'rgba(255,231,140,0.9)';
    for (let i = 0; i < 16; i++) { const a = i * 2.399; const r = 58 + (i % 5) * 11; ctx.beginPath(); ctx.arc(c + Math.cos(a) * r, c + Math.sin(a) * r, 2.6 + (i % 3), 0, TAU); ctx.fill(); }
  });
  ownTextures.push(burstTex);

  const starTex = canvasTexture(64, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const c = w / 2;
    const g = ctx.createRadialGradient(c, c, 0, c, c, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,235,150,0.7)'); g.addColorStop(1, 'rgba(255,200,60,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fffbe8';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2; const r = i % 2 === 0 ? 28 : 8; ctx.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); }
    ctx.closePath(); ctx.fill();
  });
  ownTextures.push(starTex);

  // emerald "Rp" medallion for the briefcase flanks
  const rpTex = canvasTexture(256, 256, (ctx, w, h) => {
    const c = w / 2;
    ctx.clearRect(0, 0, w, h);
    // outer gold coin rim
    let g = ctx.createRadialGradient(c - 30, c - 34, 8, c, c, 124);
    g.addColorStop(0, '#ffe89a'); g.addColorStop(0.55, '#f6b93b'); g.addColorStop(1, '#b27614');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c, c, 122, 0, TAU); ctx.fill();
    ctx.lineWidth = 9; ctx.strokeStyle = '#1a0e0a'; ctx.beginPath(); ctx.arc(c, c, 120, 0, TAU); ctx.stroke();
    // emerald enamel field
    g = ctx.createRadialGradient(c - 26, c - 30, 10, c, c, 102);
    g.addColorStop(0, '#2fd0a0'); g.addColorStop(0.5, '#17a37a'); g.addColorStop(1, '#0b4d3a');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c, c, 102, 0, TAU); ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = '#0a3b2c'; ctx.beginPath(); ctx.arc(c, c, 100, 0, TAU); ctx.stroke();
    // little radial ticks
    ctx.strokeStyle = 'rgba(255,220,110,0.5)'; ctx.lineWidth = 3;
    for (let i = 0; i < 24; i++) { const a = i * TAU / 24; ctx.beginPath(); ctx.moveTo(c + Math.cos(a) * 86, c + Math.sin(a) * 86); ctx.lineTo(c + Math.cos(a) * 96, c + Math.sin(a) * 96); ctx.stroke(); }
    // Rp lettering
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 104px Impact, "Arial Black", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 16; ctx.strokeStyle = '#08261d'; ctx.strokeText('Rp', c, c + 6);
    g = ctx.createLinearGradient(0, c - 50, 0, c + 56); g.addColorStop(0, '#fff3bd'); g.addColorStop(0.5, '#ffd24a'); g.addColorStop(1, '#e7a520');
    ctx.fillStyle = g; ctx.fillText('Rp', c, c + 6);
    ctx.font = '800 21px system-ui, sans-serif'; ctx.fillStyle = '#ffe27a'; ctx.fillText('BANK TAIPAN', c, c - 76);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(c - 40, c - 48, 44, 16, -0.55, 0, TAU); ctx.fill();
  });
  ownTextures.push(rpTex);

  // crisp comic toothy grin (unlit decal for the smug mouth)
  const grinTex = canvasTexture(256, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const mouthPath = () => {
      ctx.beginPath();
      ctx.moveTo(18, 58); ctx.quadraticCurveTo(128, 22, 238, 58); ctx.quadraticCurveTo(128, 146, 18, 58); ctx.closePath();
    };
    const rrect = (x, y, ww, hh, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + ww, y, x + ww, y + hh, r); ctx.arcTo(x + ww, y + hh, x, y + hh, r); ctx.arcTo(x, y + hh, x, y, r); ctx.arcTo(x, y, x + ww, y, r); ctx.closePath(); };
    mouthPath(); ctx.fillStyle = '#3a1014'; ctx.fill();
    ctx.save(); mouthPath(); ctx.clip();
    // white teeth band
    ctx.fillStyle = '#fff6e0'; ctx.fillRect(0, 0, w, 104);
    // shaded lower teeth edge
    ctx.fillStyle = 'rgba(214,190,150,0.55)'; ctx.fillRect(0, 84, w, 44);
    // dark lower mouth / tongue hollow
    ctx.beginPath(); ctx.moveTo(6, 77); ctx.quadraticCurveTo(128, 58, 250, 77); ctx.quadraticCurveTo(128, 152, 6, 77); ctx.closePath();
    ctx.fillStyle = '#3a1014'; ctx.fill(); ctx.strokeStyle = '#1a0e0a'; ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.stroke();
    // tooth gaps
    ctx.strokeStyle = 'rgba(26,14,10,0.92)'; ctx.lineWidth = 5.5; ctx.lineCap = 'round';
    for (const x of [-46, 0, 46]) { ctx.beginPath(); ctx.moveTo(128 + x, 30); ctx.quadraticCurveTo(128 + x * 1.04, 55, 128 + x * 0.98, 82 - Math.abs(x) * 0.14); ctx.stroke(); }
    // gold tooth
    rrect(128 + 17, 45, 35, 35, 6); ctx.fillStyle = '#ffd24a'; ctx.fill(); ctx.strokeStyle = '#1a0e0a'; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(128 + 21, 49, 9, 22);
    ctx.restore();
    mouthPath(); ctx.lineWidth = 12; ctx.strokeStyle = '#1a0e0a'; ctx.lineJoin = 'round'; ctx.stroke();
    // corner dimples
    ctx.strokeStyle = '#1a0e0a'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(16, 56); ctx.lineTo(6, 46); ctx.moveTo(240, 56); ctx.lineTo(250, 46); ctx.stroke();
  });
  ownTextures.push(grinTex);

  // =========================================================================
  // MATERIALS
  // =========================================================================
  const C = {
    suit: 0xf8f3e8, gold: 0xf6b93b, goldL: 0xffd24a, goldM: 0xe3a526, goldD: 0xb27614,
    emerald: 0x0f5a44, emeraldL: 0x17a37a, emeraldHi: 0x43d6a4, ink: 0x1a0e0a,
    skin: 0xf0c7a4, skinL: 0xffdfc4, skinD: 0xe6b190, nose: 0xe9a98c, hair: 0x1a0e0a, hairHi: 0x5c4a58,
    ruby: 0xcf2c2a, tongue: 0xd46060, mouth: 0x3a1014, teeth: 0xfff6e0, eye: 0xfff3d6,
  };
  const suitMat = toonMat(0xffffff, { map: pinTex });
  const suitPlain = toonMat(0xfbf7ee);
  const goldMat = toonMat(C.gold);
  const goldLightMat = toonMat(C.goldL);
  const goldMidMat = toonMat(C.goldM);
  const emeraldMat = toonMat(C.emerald);
  const emeraldBrightMat = toonMat(C.emeraldL);
  const wingMat = toonMat(0x0c4b39, { side: THREE.DoubleSide });
  const skinMat = toonMat(C.skin);
  const skinDarkMat = toonMat(C.skinD);
  const noseMat = toonMat(C.nose);
  const hairMat = toonMat(C.hair);
  const hairHiMat = toonMat(C.hairHi);
  const rubyMat = toonMat(C.ruby, { emissive: 0x5a0a08, emissiveIntensity: 0.3 });
  const teethMat = toonMat(C.teeth);
  const tongueMat = toonMat(C.tongue);
  const mouthMat = toonMat(C.mouth);
  const eyeWhiteMat = toonMat(C.eye);
  const irisMat = toonMat(0x3a2216, { emissive: 0xffc83a, emissiveIntensity: 0.1 });
  const pinMat = toonMat(C.emeraldL, { emissive: 0x17a37a, emissiveIntensity: 0.35 });
  const crownGemMat = toonMat(C.emeraldL, { emissive: 0x1fd9a0, emissiveIntensity: 0.45 });
  const gemMat = toonMat(0x14916c, { emissive: 0x1fe0a0, emissiveIntensity: 0.25 });
  const coinMat = toonMat(0xffd24a, { emissive: 0xffc040, emissiveIntensity: 0.15 });
  const boreMat = toonMat(0x1a0e0a, { emissive: 0xffa82e, emissiveIntensity: 0 });
  const slotDarkMat = basicMat(0x0b0705);
  const rpMat = basicMat(0xffffff, { map: rpTex });
  const grinMat = basicMat(0xffffff, { map: grinTex, alphaTest: 0.45 });
  const lensMat = basicMat(0x9df0d8, { transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
  const noteMat = basicMat(0xffffff, { map: noteTex, alphaTest: 0.42, side: THREE.DoubleSide });

  // =========================================================================
  // ROOT + RIG
  // =========================================================================
  const group = new THREE.Group();
  group.name = 'taipan3d';
  const shadow = blobShadow(58, 26, 0.4, 1.2);
  shadow.name = 'taipan_shadow';
  group.add(shadow);

  const rigRoot = new THREE.Group(); rigRoot.name = 'taipan_rigRoot'; group.add(rigRoot);
  const upperPivot = new THREE.Group(); upperPivot.position.set(0, 52, 0); upperPivot.rotation.order = 'YXZ'; rigRoot.add(upperPivot);
  const body = new THREE.Group(); body.position.set(0, -52, 0); upperPivot.add(body);

  // =========================================================================
  // LEGS (stubby, white pinstripe trousers, white-gold shoes)
  // =========================================================================
  function buildLeg(side) {
    const lg = new THREE.Group();
    lg.name = side < 0 ? 'taipan_legL' : 'taipan_legR';
    lg.position.set(side * 21, 53, 0);
    const pant = part(G.capsule(11, 28, 6, 12), suitMat, { pos: [0, -23, 0], outline: 1.06, name: 'pant' });
    const shoe = part(G.sphere(1, 14, 10), suitPlain, { pos: [0, -45.8, 6.5], scale: [13.5, 6.8, 18], outline: 1.06, name: 'shoe' });
    const trimGeos = [
      xform(new THREE.BoxGeometry(25.5, 2.8, 33.5), { p: [0, -51.6, 6.0] }),                     // sole (bottom = -53)
      xform(new THREE.SphereGeometry(1, 12, 8), { p: [0, -47.6, 21.8], s: [7.6, 3.9, 4.6] }),   // gold toe cap
      xform(new THREE.CylinderGeometry(11.6, 12.1, 2.8, 12), { p: [0, -35.8, 0] }),             // gold cuff band
    ];
    const trim = part(mergeAll(trimGeos), goldLightMat, { name: 'legTrim' });
    lg.add(pant, shoe, trim);
    return lg;
  }
  const legL = buildLeg(-1), legR = buildLeg(1);
  rigRoot.add(legL, legR);

  // =========================================================================
  // TORSO — huge pear-shaped belly in white/gold pinstripe
  // =========================================================================
  const lathePts = [
    [0, 0], [20, 1.2], [33, 6.5], [40.5, 16], [42.5, 26], [41.5, 35], [37, 43], [28, 49.5], [15, 53.8], [0, 55],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const torsoGeo = new THREE.LatheGeometry(lathePts, 30);
  torsoGeo.computeVertexNormals();
  const torso = part(torsoGeo, suitMat, { pos: [0, 50, 0], scale: [1, 1, 0.82], outline: 1.032, name: 'taipan_torso' });
  body.add(torso);

  // emerald waistcoat belly panel
  const waistcoat = part(G.sphere(1, 18, 14), emeraldMat, { pos: [0, 82.2, 27.2], scale: [16.8, 19.6, 8.4], outline: 1.055, name: 'taipan_waistcoat' });
  body.add(waistcoat);

  // lapels
  const lapelDefs = [
    { side: -1, pos: [-14.6, 91.0, 26.6], rot: [-0.22, 0.14, 0.34] },
    { side: 1, pos: [14.6, 91.0, 26.6], rot: [-0.22, -0.14, -0.34] },
  ];
  const torsoTrimGeos = [];
  for (const ld of lapelDefs) {
    const lap = part(G.box(8.8, 28.0, 3.2), suitPlain, { pos: ld.pos, rot: ld.rot, outline: 1.055, name: 'lapel' });
    body.add(lap);
    // gold piping along the inner lapel edge (computed in lapel space, baked into merged trim)
    _xe.set(ld.rot[0], ld.rot[1], ld.rot[2], 'XYZ'); _xq.setFromEuler(_xe);
    _xm4.compose(_xv.set(ld.pos[0], ld.pos[1], ld.pos[2]), _xq, new THREE.Vector3(1, 1, 1));
    const pp = new THREE.Vector3(-ld.side * 3.5, 0, 2.0).applyMatrix4(_xm4);
    torsoTrimGeos.push(xform(new THREE.BoxGeometry(1.9, 27.2, 1.6), { p: [pp.x, pp.y, pp.z], r: ld.rot }));
  }
  // waistcoat buttons
  for (const [bx, by, bz] of [[0, 90.6, 35.0], [0, 84.0, 36.5], [0, 77.5, 36.1]]) {
    torsoTrimGeos.push(xform(new THREE.SphereGeometry(2.0, 9, 7), { p: [bx, by, bz], s: [1, 1, 0.72] }));
  }
  // gold watch-chain smiling across the waistcoat
  torsoTrimGeos.push(xform(new THREE.TorusGeometry(7.0, 0.95, 6, 18, Math.PI * 0.94), { p: [10.2, 84.2, 36.3], r: [-0.12, 0.1, Math.PI + 0.10] }));
  // cravat pin ring
  torsoTrimGeos.push(xform(new THREE.TorusGeometry(3.4, 1.05, 7, 18), { p: [0, 94.6, 30.5] }));
  const torsoGold = part(mergeAll(torsoTrimGeos), goldLightMat, { name: 'taipan_suitGold' });
  body.add(torsoGold);

  // cravat (bright emerald ascot) — merged puffs, sitting low on the chest so the grin stays clear
  const cravat = part(mergeAll([
    xform(new THREE.SphereGeometry(1, 14, 10), { p: [0, 93.4, 24.4], s: [9.6, 6.2, 6.2] }),
    xform(new THREE.SphereGeometry(1, 10, 8), { p: [-6.2, 92.8, 24.4], s: [4.2, 5.0, 3.9] }),
    xform(new THREE.SphereGeometry(1, 10, 8), { p: [6.2, 92.8, 24.4], s: [4.2, 5.0, 3.9] }),
    xform(new THREE.SphereGeometry(1, 12, 8), { p: [0, 96.4, 26.2], s: [4.6, 3.6, 3.9] }),
  ]), emeraldBrightMat, { outline: 1.06, name: 'taipan_cravat' });
  body.add(cravat);
  const pinGem = part(G.octa(1), pinMat, { pos: [0, 94.6, 31.8], scale: [1.8, 2.4, 1.5], outline: 1.16, name: 'taipan_pin' });
  body.add(pinGem);

  // =========================================================================
  // BRIEFCASE-CANNON "MERIAM AMPLOP" (local +Z = barrel forward, origin = handle arch)
  // =========================================================================
  const cannon = new THREE.Group(); cannon.name = 'taipan_cannon'; cannon.rotation.order = 'YXZ'; body.add(cannon);

  const cCase = part(G.box(32, 34, 48), goldMat, { pos: [0, -19, 24], outline: 1.03, name: 'cannon_case' });
  const cLid = part(G.box(34, 4.4, 50), goldLightMat, { pos: [0, -2.4, 24], outline: 1.034, name: 'cannon_lid' });
  const barrelGeo = new THREE.CylinderGeometry(6.8, 8.6, 34, 14);
  barrelGeo.rotateX(Math.PI / 2);
  const cBarrel = part(barrelGeo, goldMat, { pos: [0, -19, 65], outline: 1.055, name: 'cannon_barrel' });
  const cTrimGeos = [
    // bottom rail
    xform(new THREE.BoxGeometry(34, 3.2, 50), { p: [0, -36.2, 24] }),
    // straps front/back
    xform(new THREE.BoxGeometry(4.5, 34.6, 2.8), { p: [-9.5, -19, 48.4] }),
    xform(new THREE.BoxGeometry(4.5, 34.6, 2.8), { p: [9.5, -19, 48.4] }),
    xform(new THREE.BoxGeometry(4.5, 34.6, 2.8), { p: [-9.5, -19, -0.4] }),
    xform(new THREE.BoxGeometry(4.5, 34.6, 2.8), { p: [9.5, -19, -0.4] }),
    // corner guards
    xform(new THREE.BoxGeometry(6, 6, 6), { p: [-13.5, -4.6, 2.5] }),
    xform(new THREE.BoxGeometry(6, 6, 6), { p: [13.5, -4.6, 2.5] }),
    xform(new THREE.BoxGeometry(6, 6, 6), { p: [-13.5, -33.4, 2.5] }),
    xform(new THREE.BoxGeometry(6, 6, 6), { p: [13.5, -33.4, 2.5] }),
    // emerald gem frames on both flanks (forward of the Rp medallions)
    xform(new THREE.BoxGeometry(1.8, 16.0, 11.0), { p: [-16.2, -18, 34] }),
    xform(new THREE.BoxGeometry(1.8, 16.0, 11.0), { p: [16.2, -18, 34] }),
    // coin-slot rim
    xform(new THREE.BoxGeometry(15.6, 2.2, 4.8), { p: [0, -0.5, 4] }),
    // barrel bands
    xform(new THREE.CylinderGeometry(10.2, 10.2, 3.4, 16), { p: [0, -19, 52.5], r: [Math.PI / 2, 0, 0] }),
    xform(new THREE.CylinderGeometry(9.2, 9.2, 2.8, 16), { p: [0, -19, 66] , r: [Math.PI / 2, 0, 0] }),
    xform(new THREE.CylinderGeometry(11.2, 11.2, 4.2, 16), { p: [0, -19, 77.5], r: [Math.PI / 2, 0, 0] }),
    // muzzle collar
    xform(new THREE.CylinderGeometry(12.0, 12.0, 4.4, 16), { p: [0, -19, 81.4], r: [Math.PI / 2, 0, 0] }),
    // sight fin
    xform(new THREE.BoxGeometry(2.6, 5.4, 11), { p: [0, -8.6, 59.5] }),
    // briefcase handle arch (Torus upper half rotated into ZY plane)
    xform(new THREE.TorusGeometry(6.8, 2.35, 7, 18, Math.PI), { p: [0, -3.2, 8], r: [0, Math.PI / 2, 0] }),
    // side support grip bar
    xform(new THREE.BoxGeometry(3.6, 3.8, 14.5), { p: [-18.2, -10, 12.5] }),
    xform(new THREE.BoxGeometry(4.2, 4.2, 4.2), { p: [-16.6, -10, 6.2] }),
    xform(new THREE.BoxGeometry(4.2, 4.2, 4.2), { p: [-16.6, -10, 18.8] }),
  ];
  const cTrim = part(mergeAll(cTrimGeos), goldLightMat, { name: 'cannon_trim' });
  const cSlot = part(G.box(11.4, 1.2, 2.4), slotDarkMat, { pos: [0, 0.45, 4], name: 'cannon_slot' });
  const coinGeo = new THREE.CylinderGeometry(4.0, 4.0, 1.4, 18); coinGeo.rotateX(Math.PI / 2);
  const cCoin = part(coinGeo, coinMat, { pos: [0, 0.8, 4], name: 'cannon_coin' });
  const cGemL = part(new THREE.OctahedronGeometry(1, 0), gemMat, { pos: [-17.3, -18, 34], scale: [2.2, 6.2, 5.6], outline: 1.12, name: 'cannon_gemL' });
  const cGemR = part(new THREE.OctahedronGeometry(1, 0), gemMat, { pos: [17.3, -18, 34], scale: [2.2, 6.2, 5.6], outline: 1.12, name: 'cannon_gemR' });
  const boreGeo = new THREE.CylinderGeometry(5.6, 5.6, 2.2, 16); boreGeo.rotateX(Math.PI / 2);
  const cBore = part(boreGeo, boreMat, { pos: [0, -19, 83.0], name: 'cannon_bore' });
  // emerald "Rp" medallions on both flanks
  const cMedL = part(G.circle(7.4, 32), rpMat, { pos: [-16.42, -18.5, 14.6], rot: [0, -Math.PI / 2, 0], outline: 1.06, name: 'cannon_medallionL' });
  const cMedR = part(G.circle(7.4, 32), rpMat, { pos: [16.42, -18.5, 14.6], rot: [0, Math.PI / 2, 0], outline: 1.06, name: 'cannon_medallionR' });
  cannon.add(cCase, cLid, cBarrel, cTrim, cSlot, cCoin, cGemL, cGemR, cBore, cMedL, cMedR);

  // 4-petal opening briefcase brim around the muzzle (hinged tapered golden flaps)
  function petalGeometry(wBase, wTip, len, thick) {
    const sh = new THREE.Shape();
    sh.moveTo(-wBase / 2, 0); sh.lineTo(wBase / 2, 0); sh.lineTo(wTip / 2, len); sh.lineTo(-wTip / 2, len); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false });
    g.rotateX(Math.PI / 2); g.translate(0, thick / 2, 0);
    return g;
  }
  function hingePetal(name, pos, mat, wBase, wTip, len, thick) {
    const g = new THREE.Group(); g.name = name; g.position.set(pos[0], pos[1], pos[2]);
    const m = part(petalGeometry(wBase, wTip, len, thick), mat, { outline: 1.055 });
    g.add(m); cannon.add(g);
    return g;
  }
  const petalTop = hingePetal('cannon_petalTop', [0, -19 + 11.2, 75.5], goldMidMat, 23, 15, 17.5, 3.2);
  const petalBottom = hingePetal('cannon_petalBottom', [0, -19 - 11.2, 75.5], goldMidMat, 23, 15, 17.5, 3.2);
  const petalLeft = hingePetal('cannon_petalLeft', [-11.2, -19, 75.5], goldLightMat, 19.5, 12.5, 17.5, 3.2);
  const petalRight = hingePetal('cannon_petalRight', [11.2, -19, 75.5], goldLightMat, 19.5, 12.5, 17.5, 3.2);

  const muzzleAnchor = new THREE.Object3D(); muzzleAnchor.name = 'taipan_muzzle'; muzzleAnchor.position.set(0, -19, 92); cannon.add(muzzleAnchor);

  // cannon FX sprites
  const chargeGold = glowSprite(0xffd24a, 24, 0); chargeGold.material.depthTest = true; chargeGold.position.set(0, -19, 84.5); cannon.add(chargeGold);
  const chargeGreen = glowSprite(0x2fe0a0, 18, 0); chargeGreen.material.depthTest = true; chargeGreen.position.set(0, -19, 85.5); cannon.add(chargeGreen);
  const flashGold = makeSprite(burstTex, 0xfff2c0, 40, 0, true, true); flashGold.position.set(0, -19, 94); cannon.add(flashGold);
  const flashGreen = makeSprite(burstTex, 0x7dffc8, 28, 0, true, true); flashGreen.position.set(0, -19, 93); cannon.add(flashGreen);

  // =========================================================================
  // ARMS (two-bone IK, big pinstripe sleeves, gold cuffs, skin fists + pinky ring)
  // =========================================================================
  function buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.copy(side < 0 ? SHOULDER_L : SHOULDER_R);
    body.add(shoulder);
    const upper = new THREE.Group(); shoulder.add(upper);
    upper.add(part(G.capsule(11, 12, 6, 12), suitMat, { pos: [0, -13, 0], outline: 1.065 }));
    const fore = new THREE.Group(); fore.position.set(0, -L1, 0); upper.add(fore);
    fore.add(part(G.capsule(9.3, 11, 6, 12), suitMat, { pos: [0, -11.8, 0], outline: 1.07 }));
    fore.add(part(G.cyl(10.2, 11.2, 4.4, 12), goldLightMat, { pos: [0, -23.9, 0], outline: 1.06 }));
    const handGeo = mergeAll([
      xform(new THREE.SphereGeometry(1, 12, 9), { p: [0, -L2, 0], s: [6.6, 6.2, 7.2] }),
      xform(new THREE.SphereGeometry(1, 8, 6), { p: [-side * 4.2, -L2 + 1.5, 2.6], s: [2.8, 3.9, 3.4] }),
    ]);
    fore.add(part(handGeo, skinMat, { outline: 1.075 }));
    return { shoulder, upper, fore };
  }
  const armL = buildArm(-1), armR = buildArm(1);
  // pinky ring on the lead hand
  const pinkyRing = part(G.torus(2.5, 0.95, 6, 14), goldLightMat, { pos: [5.4, -L2 - 1.0, 2.4], rot: [0.25, 0.45, 0.65] });
  armR.fore.add(pinkyRing);

  // =========================================================================
  // CAPE OF BANKNOTES — emerald wings + 24 instanced flying Rp notes
  // =========================================================================
  const capeRoot = new THREE.Group(); capeRoot.name = 'taipan_cape'; capeRoot.position.set(0, 92, -20); body.add(capeRoot);

  function wingGeo(sign) {
    const x = (v) => v * sign;
    const sh = new THREE.Shape();
    sh.moveTo(x(2), 8);
    sh.bezierCurveTo(x(20), 14, x(48), 16, x(66), 7);
    sh.lineTo(x(80), -8);
    sh.lineTo(x(67), -13);
    sh.lineTo(x(76), -31);
    sh.lineTo(x(60), -27);
    sh.lineTo(x(58), -48);
    sh.lineTo(x(44), -40);
    sh.lineTo(x(37), -61);
    sh.lineTo(x(24), -49);
    sh.lineTo(x(11), -59);
    sh.lineTo(x(2), -32);
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 3, bevelEnabled: false, curveSegments: 6 });
    geo.translate(0, 0, -1.5);
    return geo;
  }
  const wingR = new THREE.Group(); const wingL = new THREE.Group();
  wingR.add(part(wingGeo(1), wingMat, { outline: 1.052 }));
  wingL.add(part(wingGeo(-1), wingMat, { outline: 1.052 }));
  wingR.rotation.y = 0.74; wingL.rotation.y = -0.74;
  capeRoot.add(wingR, wingL);

  const noteGeo = new THREE.PlaneGeometry(1, 0.625);
  const notes = new THREE.InstancedMesh(noteGeo, noteMat, NOTE_DEFS.length);
  notes.name = 'taipan_notes'; notes.frustumCulled = false;
  for (let i = 0; i < NOTE_DEFS.length; i++) {
    notes.setColorAt(i, new THREE.Color(NOTE_TINTS[NOTE_DEFS[i][7]]));
  }
  if (notes.instanceColor) notes.instanceColor.needsUpdate = true;
  capeRoot.add(notes);

  // =========================================================================
  // HEAD — fat jowly tycoon face, monocle, curled moustache, slicked hair, crown
  // =========================================================================
  const head = new THREE.Group(); head.name = 'taipan_head'; head.position.set(0, HEAD_Y, HEAD_Z); head.rotation.order = 'YXZ'; head.scale.set(1, 0.95, 1); body.add(head);

  // skull + jowls + ears (one skin mesh)
  const headSkin = part(mergeAll([
    xform(new THREE.SphereGeometry(1, 22, 16), { p: [0, 11.8, 0], s: [19, 16.2, 17.8] }),
    xform(new THREE.SphereGeometry(1, 18, 12), { p: [0, 4.8, 3.4], s: [15.4, 7.2, 14.2] }),
    xform(new THREE.SphereGeometry(1, 10, 8), { p: [-18.8, 10.4, 0.6], s: [3.0, 4.8, 3.4] }),
    xform(new THREE.SphereGeometry(1, 10, 8), { p: [18.8, 10.4, 0.6], s: [3.0, 4.8, 3.4] }),
  ]), skinMat, { outline: 1.035, name: 'taipan_headSkin' });
  head.add(headSkin);

  // snobby bulb nose
  const nose = part(G.sphere(1, 14, 10), noseMat, { pos: [0, 13.0, 18.6], scale: [4.5, 4.7, 4.6], outline: 1.075, name: 'taipan_nose' });
  head.add(nose);

  // slicked dark hair — cap sits high, exposing the forehead, with a neat widow's peak
  const peakGeo = new THREE.ConeGeometry(3.3, 5.4, 5, 1);
  const hairGeos = [
    xform(new THREE.SphereGeometry(1, 20, 12), { p: [0, 23.4, -4.4], s: [19.0, 6.9, 17.2] }),
    xform(new THREE.SphereGeometry(1, 16, 10), { p: [0, 18.2, -8.6], s: [18.2, 10.5, 11.2] }),
    xform(peakGeo, { p: [0, 26.0, 12.4], r: [0, 0.35, Math.PI], s: [1, 1, 0.5] }),
    xform(new THREE.BoxGeometry(1.7, 6.2, 3.6), { p: [-17.9, 14.2, 4.6] }),
    xform(new THREE.BoxGeometry(1.7, 6.2, 3.6), { p: [17.9, 14.2, 4.6] }),
  ];
  const hair = part(mergeAll(hairGeos), hairMat, { outline: 1.035, name: 'taipan_hair' });
  head.add(hair);
  const hairShine = part(mergeAll([
    xform(new THREE.SphereGeometry(1, 10, 6), { p: [-5.2, 29.0, 4.4], r: [0, 0, 0.24], s: [6.0, 1.0, 2.2] }),
    xform(new THREE.SphereGeometry(1, 10, 6), { p: [3.2, 29.5, 4.0], r: [0, 0, -0.12], s: [4.4, 0.9, 1.9] }),
    xform(new THREE.SphereGeometry(1, 8, 5), { p: [10.2, 27.4, 2.6], r: [0, 0, -0.45], s: [3.2, 0.8, 1.6] }),
  ]), hairHiMat, { name: 'taipan_hairShine' });
  head.add(hairShine);

  // ---- Eyes (grouped so expressions scale/flatten them); big, bright, sly
  const eyeL = new THREE.Group(), eyeR = new THREE.Group();
  const EYE_X = 7.5, EYE_Y = 16.8, EYE_Z = 15.4;
  eyeL.position.set(-EYE_X, EYE_Y, EYE_Z); eyeR.position.set(EYE_X, EYE_Y, EYE_Z);
  head.add(eyeL, eyeR);
  for (const [grp] of [[eyeL], [eyeR]]) {
    grp.add(part(G.sphere(1, 14, 10), eyeWhiteMat, { scale: [4.6, 5.0, 2.25], outline: 1.09 }));
    grp.userData.iris = part(G.sphere(1, 12, 9), irisMat, { pos: [0.55, -0.1, 2.0], scale: [2.1, 2.4, 1.15] });
    // bright catch-light child so the eyes sparkle
    grp.userData.iris.add(part(G.sphere(1, 8, 6), basicMat(0xffffff), { pos: [-0.3, 0.32, 0.7], scale: [0.34, 0.34, 0.3] }));
    grp.add(grp.userData.iris);
    grp.userData.lid = part(G.sphere(1, 12, 8), skinDarkMat, { pos: [0, 2.6, 0.6], scale: [4.9, 2.3, 2.8] });
    grp.add(grp.userData.lid);
  }
  const irisL = eyeL.userData.iris, irisR = eyeR.userData.iris;
  const lidL = eyeL.userData.lid, lidR = eyeR.userData.lid;

  // brows — slim villainous arcs that sit on the forehead, not over the eyes
  const browL = part(G.box(7.4, 1.5, 1.9), hairMat, { pos: [-7.6, 22.7, 12.8], outline: 1.24, name: 'browL' });
  const browR = part(G.box(7.4, 1.5, 1.9), hairMat, { pos: [7.6, 22.7, 12.8], outline: 1.24, name: 'browR' });
  head.add(browL, browR);

  // ---- Monocle (pops off on hit) + lens glint
  const mono = new THREE.Group(); mono.name = 'taipan_monocle'; mono.position.set(-EYE_X, EYE_Y, 19.0); head.add(mono);
  const monoRing = part(G.torus(5.4, 1.05, 8, 24), goldLightMat, { outline: 1.2 });
  const monoGlass = part(G.circle(4.6, 22), lensMat, { pos: [0, 0, -0.25] });
  monoGlass.renderOrder = 2;
  const monoGlint = makeSprite(starTex, 0xfff6c8, 11, 0.2, true, false); monoGlint.position.set(1.0, 1.3, 1.8);
  mono.add(monoRing, monoGlass, monoGlint);

  // gold chain + earring (merged, static on head)
  const headGold = part(mergeAll([
    xform(new THREE.SphereGeometry(1.15, 8, 6), { p: [-12.6, 13.2, 18.4] }),
    xform(new THREE.SphereGeometry(1.15, 8, 6), { p: [-13.8, 10.6, 17.4] }),
    xform(new THREE.SphereGeometry(1.15, 8, 6), { p: [-14.8, 8.0, 16.2] }),
    xform(new THREE.SphereGeometry(1.15, 8, 6), { p: [-15.5, 5.4, 14.9] }),
    xform(new THREE.TorusGeometry(2.3, 0.8, 6, 14), { p: [18.8, 5.4, 2.8], r: [0.15, 0.2, 0] }),
  ]), goldLightMat, { name: 'taipan_headGold' });
  head.add(headGold);

  // ---- Pointy curled handlebar moustache (thin, sharp, wiggles as a group)
  function mustache(side) {
    const pts = [
      [0, 0, 0], [4.4, -1.2, 0.6], [8.8, -1.15, 1.1], [12.9, 0.3, 1.0],
      [15.6, 3.2, 0.6], [14.9, 5.9, 0.2],
    ].map(([x, y, z]) => new THREE.Vector3(x * side, y, z));
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(curve, 22, 1.1, 7, false);
    const end = pts[pts.length - 1], prev = pts[pts.length - 2];
    const dir = end.clone().sub(prev).normalize();
    const tip = new THREE.ConeGeometry(1.1, 3.4, 7);
    tip.translate(0, 1.7, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    tip.applyQuaternion(q); tip.translate(end.x, end.y, end.z);
    const g = new THREE.Group();
    g.position.set(2.1 * side, 11.0, 19.7);
    g.add(part(mergeAll([tube, tip]), hairMat, { outline: 1.26 }));
    head.add(g);
    return g;
  }
  const mustR = mustache(1), mustL = mustache(-1);

  // ---- Mouths: big toothy tycoon grin decal + open laugh / ouch
  const mouthSmug = new THREE.Group(); mouthSmug.name = 'taipan_grin'; mouthSmug.position.set(0, 5.6, 18.35); head.add(mouthSmug);
  mouthSmug.add(part(G.plane(18.6, 9.3), grinMat, { name: 'grinDecal' }));
  const mouthLaugh = new THREE.Group(); mouthLaugh.position.set(0, 7.6, 17.0); head.add(mouthLaugh);
  const laughCavity = part(G.sphere(1, 16, 11), mouthMat, { pos: [0, 0, 0.8], scale: [8.2, 6.8, 2.4], outline: 1.07 });
  const laughTeeth = part(G.box(11.8, 2.8, 1.6), teethMat, { pos: [0, 4.35, 2.1], outline: 1.05 });
  const laughGold = part(G.box(2.2, 2.2, 1.7), goldLightMat, { pos: [2.8, 3.6, 3.0] });
  const laughTongue = part(G.sphere(1, 12, 8), tongueMat, { pos: [0, -3.2, 2.2], scale: [5.4, 2.8, 1.7] });
  mouthLaugh.add(laughCavity, laughTeeth, laughGold, laughTongue);
  mouthLaugh.visible = false;

  // ---- Crown — big gold crown encircling the slicked hair, emerald + ruby jewels, pearl-tipped spikes
  const crown = new THREE.Group(); crown.name = 'taipan_crown'; crown.position.set(0, 27.6, 0.4); crown.scale.set(1, 1, 0.9); head.add(crown);
  crown.rotation.set(-0.06, 0, -0.10);
  const spikeAngles = [-1.30, -0.62, 0, 0.62, 1.30, Math.PI];
  const spikeHeights = [4.8, 6.2, 7.0, 6.2, 4.8, 5.6];
  const crownGoldGeos = [
    xform(new THREE.CylinderGeometry(14.9, 15.7, 6.2, 20), { p: [0, 3.1, 0] }),
    xform(new THREE.TorusGeometry(15.8, 1.25, 7, 24), { p: [0, 0.3, 0], r: [Math.PI / 2, 0, 0] }),
    xform(new THREE.TorusGeometry(15.0, 1.1, 7, 24), { p: [0, 6.1, 0], r: [Math.PI / 2, 0, 0] }),
  ];
  const crownPearlGeos = [];
  for (let i = 0; i < spikeAngles.length; i++) {
    const a = spikeAngles[i], h = spikeHeights[i];
    const sx = Math.sin(a) * 14.4, sz = Math.cos(a) * 14.4;
    crownGoldGeos.push(xform(new THREE.ConeGeometry(4.0, h, 4), { p: [sx, 6.2 + h / 2 + 0.3, sz], r: [0, a + Math.PI / 4, 0] }));
    crownPearlGeos.push(xform(new THREE.SphereGeometry(1.6, 10, 8), { p: [sx, 6.2 + h + 0.3 + 1.25, sz] }));
  }
  const crownGold = part(mergeAll(crownGoldGeos), goldMat, { outline: 1.028, name: 'crown_gold' });
  const crownPearls = part(mergeAll(crownPearlGeos), goldLightMat, { name: 'crown_pearls' });
  const crownGem = part(G.sphere(1, 14, 10), crownGemMat, { pos: [0, 3.2, 14.5], scale: [3.5, 4.4, 2.4], outline: 1.16, name: 'crown_emerald' });
  const crownRubies = part(mergeAll([
    xform(new THREE.SphereGeometry(1, 12, 8), { p: [-8.65, 3.2, 11.5], r: [0, -0.62, 0], s: [2.3, 3.0, 2.0] }),
    xform(new THREE.SphereGeometry(1, 12, 8), { p: [8.65, 3.2, 11.5], r: [0, 0.62, 0], s: [2.3, 3.0, 2.0] }),
  ]), rubyMat, { outline: 1.16, name: 'crown_rubies' });
  crown.add(crownGold, crownPearls, crownGem, crownRubies);

  // eye glow sprites (enraged)
  const eyeGlowL = glowSprite(0xffd24a, 15, 0); eyeGlowL.material.depthTest = true; eyeGlowL.position.set(-EYE_X, EYE_Y, 21.4); head.add(eyeGlowL);
  const eyeGlowR = glowSprite(0xffd24a, 15, 0); eyeGlowR.material.depthTest = true; eyeGlowR.position.set(EYE_X, EYE_Y, 21.4); head.add(eyeGlowR);

  // =========================================================================
  // ENRAGED AURA — emerald & gold flames, ground rings, glow
  // =========================================================================
  const aura = new THREE.Group(); aura.name = 'taipan_aura'; aura.visible = false; group.add(aura);
  const auraGoldMat = basicMat(0xffc02a, { transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const auraGreenMat = basicMat(0x17cf8b, { transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const auraRingGoldMat = basicMat(0xffd24a, { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const auraRingGreenMat = basicMat(0x2fe6a6, { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

  function flameGeo() {
    // stylised teardrop flame tongue (unit height, base at y=0, revolved lathe)
    const prof = [[0.02, 0], [0.44, 0.05], [0.62, 0.19], [0.56, 0.36], [0.42, 0.53], [0.25, 0.72], [0.11, 0.88], [0.0, 1.0]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    return new THREE.LatheGeometry(prof, 8);
  }
  const auraGoldFlames = new THREE.InstancedMesh(flameGeo(), auraGoldMat, 10); auraGoldFlames.frustumCulled = false; auraGoldFlames.name = 'aura_goldFlames';
  const auraGreenFlames = new THREE.InstancedMesh(flameGeo(), auraGreenMat, 10); auraGreenFlames.frustumCulled = false; auraGreenFlames.name = 'aura_greenFlames';
  const auraRingGold = new THREE.Mesh(G.torus(46, 1.7, 6, 44), auraRingGoldMat); auraRingGold.rotation.x = -Math.PI / 2; auraRingGold.position.y = 2.3;
  const auraRingGreen = new THREE.Mesh(G.torus(57, 2.0, 6, 48), auraRingGreenMat); auraRingGreen.rotation.x = -Math.PI / 2; auraRingGreen.position.y = 2.0;
  const auraGlowGold = glowSprite(0xffc23a, 190, 0); auraGlowGold.position.set(0, 62, -36);
  const auraGlowGreen = glowSprite(0x27e0a2, 210, 0); auraGlowGreen.position.set(0, 72, -42);
  aura.add(auraGoldFlames, auraGreenFlames, auraRingGold, auraRingGreen, auraGlowGold, auraGlowGreen);

  // ground shock rings (slam impact / spawn)
  const shockGroup = new THREE.Group(); shockGroup.name = 'taipan_shock'; shockGroup.visible = false; group.add(shockGroup);
  const shockGoldMat = basicMat(0xffd24a, { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const shockGreenMat = basicMat(0x2fe6a6, { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const shockGold = new THREE.Mesh(G.ring(0.78, 1.0, 48), shockGoldMat); shockGold.rotation.x = -Math.PI / 2; shockGold.position.y = 0.2; shockGold.renderOrder = 3;
  const shockGreen = new THREE.Mesh(G.ring(0.42, 0.56, 40), shockGreenMat); shockGreen.rotation.x = -Math.PI / 2; shockGreen.position.y = 0.35; shockGreen.renderOrder = 3;
  shockGroup.add(shockGold, shockGreen);

  // dazed stars (stagger) — 3 orbiting sprites over the crown
  const starSprites = [];
  for (let i = 0; i < 3; i++) {
    const s = makeSprite(starTex, 0xffe27a, 13, 1, true, true);
    s.visible = false; group.add(s); starSprites.push(s);
  }

  // =========================================================================
  // ANIMATION — pose builder + damping + application
  // =========================================================================
  const cur = { ...BASE_POSE };
  const tgt = { ...BASE_POSE };
  let rageAmt = 0;
  const _v = new THREE.Vector3();
  const _p1 = new THREE.Vector3(), _p2 = new THREE.Vector3(), _p3 = new THREE.Vector3(), _p4 = new THREE.Vector3();
  const _gLead = new THREE.Vector3(), _gSupport = new THREE.Vector3(), _gFree = new THREE.Vector3();
  const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
  const _dummy = new THREE.Object3D(); _dummy.rotation.order = 'YXZ';
  const _wp = new THREE.Vector3();
  const COL_IRIS = new THREE.Color(0x2b1a12), COL_IRIS_RAGE = new THREE.Color(0xffb41e);

  function buildPose(t, anim, k, kind, time, rage) {
    Object.assign(t, BASE_POSE);
    const sin = Math.sin, cos = Math.cos;
    t.glint = 0.05 + 0.95 * Math.pow(Math.max(0, sin(time * 1.35 + 0.3)), 18);
    t.aura = rage ? 1 : 0;

    if (anim === 'walk') {
      const ph = time * 6.4 + k * TAU;
      const sw = sin(ph), cw = cos(ph);
      t.rigY = Math.abs(sw) * 3.0 - 0.6; t.rigX = sw * 4.2; t.rigRoll = sw * 0.075;
      t.legLx = -sw * 0.52; t.legRx = sw * 0.52; t.legLz = -0.08; t.legRz = 0.08;
      t.upperRx = 0.06 + 0.02 * sin(ph * 2); t.upperRy = sw * 0.09; t.upperRz = -sw * 0.055;
      t.headRx = 0.03 * sin(ph * 2 + 0.6); t.headRy = -0.12 - sw * 0.04; t.headRz = 0.05 - sw * 0.055;
      t.cpx = -5 + sw * 3.2; t.cpy = 86 + Math.abs(sw) * 2.6; t.cpz = 14 + cw * 1.2;
      t.crx = -0.21 + 0.03 * sin(ph * 2); t.cry = 1.02 + sw * 0.05; t.crz = 0.28 + sw * 0.055;
      t.capeSpread = 0.16 + 0.06 * sin(ph * 2); t.mustPerk = 0.2 + 0.06 * sin(ph * 2);
      t.brim = 0.14;
      if (rage) { t.charge = 0.25; t.eyeOpen = 1.0; t.browAngry = 0.95; t.browRaise = -0.1; t.lidY = 3.4; t.brim = 0.3; t.capeSpread = 0.34; t.mouthOpen = 0.12; t.mustPerk = 0.3; t.glint = Math.max(t.glint, 0.6 + 0.25 * sin(time * 4)); }
    } else if (anim === 'windup') {
      const w = easeInOut(clamp(k / 0.86, 0, 1));
      const overhead = kind === 'slam' || kind === 'rain' || kind === 'goldRain' || kind === 'cast';
      if (overhead) {
        const isSlam = kind === 'slam';
        const ox = isSlam ? 12 : 14, oy = isSlam ? 126 : 125, oz = isSlam ? 2 : 6;
        const orx = isSlam ? -0.50 : -0.52, ory = isSlam ? 0.45 : 0.28, orz = isSlam ? 0.86 : 0.95;
        t.cpx = lerp(-5, ox, w); t.cpy = lerp(86, oy, w); t.cpz = lerp(14, oz, w);
        t.crx = lerp(-0.20, orx, w); t.cry = lerp(1.02, ory, w); t.crz = lerp(0.28, orz, w);
        t.upperRx = lerp(0.04, -0.12, w); t.upperRy = lerp(0, isSlam ? -0.08 : 0.04, w);
        t.rigY = 1.6 * w + 0.5 * sin(time * 14) * w; t.rigX = sin(time * 2.0) * 1.2;
        t.headRx = lerp(-0.02, isSlam ? -0.14 : -0.28, w); t.headRy = lerp(-0.14, isSlam ? 0.02 : 0.06, w); t.headRz = lerp(0.05, isSlam ? -0.02 : 0.03, w);
        // one-handed hoist: lead hand lifts the cannon, off-hand flourishes clear of the face
        t.lfree = clamp(w * 1.4, 0, 1); t.lhx = lerp(-16, isSlam ? -50 : -54, w); t.lhy = lerp(84, isSlam ? 112 : 128, w) + (isSlam ? 0 : 5 * sin(time * 8.5) * w); t.lhz = lerp(36, 20, w);
        t.charge = (isSlam ? 0.8 : 0.88) * w + 0.03 * sin(time * 17) * w; t.brim = 0.14 + 0.58 * w; t.flash = (isSlam ? 0.06 : 0.14) * w;
        t.browAngry = lerp(0.5, isSlam ? 1.0 : 0.75, w); t.browRaise = lerp(0, isSlam ? 0.2 : 0.6, w);
        t.eyeOpen = lerp(0.94, 1.04, w); t.lidY = lerp(2.6, 4.4, w); t.lookY = (isSlam ? 0.2 : 0.9) * w; t.pupil = lerp(1, 1.08, w);
        t.mouthOpen = lerp(0, isSlam ? 0.25 : 0.75, w); t.mustPerk = lerp(0.15, 0.5, w);
        t.capeSpread = 0.45 * w; t.glint = Math.max(t.glint, 0.5 * w + 0.25 * w * sin(time * 9));
      } else {
        const tremble = sin(time * 36) * w;
        t.cpx = lerp(-5, -2, w) + tremble * 0.7; t.cpy = lerp(86, 88, w) + sin(time * 32) * 0.4 * w; t.cpz = lerp(14, 12, w);
        t.crx = lerp(-0.20, -0.12, w) + sin(time * 31) * 0.008 * w; t.cry = lerp(1.02, 0.12, w); t.crz = lerp(0.28, 0.0, w);
        t.rigY = -1.2 * w + sin(time * 34) * 0.4 * w; t.rigX = sin(time * 1.5) * 0.8 * (1 - w);
        t.legLx = -0.18 * w; t.legRx = 0.20 * w; t.legLz = -0.04 - 0.06 * w; t.legRz = 0.04 + 0.06 * w;
        t.upperRx = 0.04 + 0.08 * w; t.upperRy = -0.08 * w; t.upperRz = -0.02 * w;
        t.headRx = -0.02 - 0.02 * w; t.headRy = -0.14 + 0.04 * w; t.headRz = 0.05 - 0.04 * w;
        t.charge = w * 1.02 + 0.05 * sin(time * 22) * w; t.brim = 0.14 + 0.58 * w; t.flash = 0.12 * w;
        t.browAngry = 1.0; t.browRaise = -0.7 * w; t.eyeOpen = 1.0; t.lidY = 4.3; t.pupil = 0.92; t.lookX = 0.3; t.lookY = 0.05;
        t.mouthOpen = 0.18 * w; t.mustPerk = 0.45; t.capeSpread = 0.2 * w; t.glint = Math.max(t.glint, 0.35 * w);
      }
    } else if (anim === 'attack') {
      if (kind === 'shoot' || kind === 'cannon') {
        const power = kind === 'cannon' ? 1.25 : 0.9;
        const env = k < 0.08 ? k / 0.08 : Math.pow(Math.max(0, 1 - (k - 0.08) / 0.68), 1.5);
        const flashEnv = k < 0.05 ? k / 0.05 : Math.pow(Math.max(0, 1 - (k - 0.05) / 0.34), 1.5);
        const rec = env * power;
        t.cpx = -2 - 1.5 * rec + sin(time * 55) * 0.8 * rec; t.cpy = 88 + 4.2 * rec; t.cpz = 12 - 8.5 * rec;
        t.crx = -0.12 - 0.28 * rec; t.cry = 0.12 + 0.03 * rec; t.crz = 0.06 * rec;
        t.rigY = -1.2 - 2.2 * rec; t.rigZ = -3.5 * rec; t.rigX = sin(time * 2.0) * 1.0 * (1 - clamp(env, 0, 1));
        t.upperRx = 0.12 - 0.20 * rec; t.upperRy = -0.08 + 0.05 * rec; t.upperRz = 0.02 * rec;
        t.headRx = -0.05 - 0.10 * rec; t.headRy = -0.10; t.headRz = 0.03 + 0.03 * rec;
        t.legLx = -0.18; t.legRx = 0.20; t.legLz = -0.10; t.legRz = 0.10;
        t.charge = Math.max(0, 0.85 - k * 2.4) * 0.65; t.brim = 0.68 + 0.35 * Math.min(1, flashEnv + rec * 0.4);
        t.flash = clamp(flashEnv * (kind === 'cannon' ? 1.22 : 1.0), 0, 1.0);
        t.browAngry = 1.1; t.browRaise = -0.6; t.eyeOpen = 1.0 - 0.14 * rec; t.lidY = 4.3; t.pupil = 0.9;
        t.mouthOpen = 0.55 + 0.25 * Math.min(1, rec); t.mustPerk = 0.55 + 0.2 * rec;
        t.capeSpread = 0.25 + 0.4 * rec; t.glint = Math.max(t.glint, 0.7 * Math.min(1, flashEnv + 0.2));
      } else if (kind === 'slam') {
        const down = k < 0.26 ? Math.pow(clamp(k / 0.26, 0, 1), 2.0) : k < 0.64 ? 1 : 1 - easeInOut(clamp((k - 0.64) / 0.36, 0, 1));
        t.cpx = lerp(12, 10, down); t.cpy = lerp(126, 86, down); t.cpz = lerp(2, 16, down);
        t.crx = lerp(-0.50, 0.48, down); t.cry = lerp(0.45, 0.18, down); t.crz = lerp(0.86, 0.03, down);
        t.rigY = lerp(1.6, -6.0, down); t.rigX = sin(time * 2.1) * 1.0 * (1 - clamp(down, 0, 1));
        t.upperRx = lerp(-0.12, 0.26, down); t.upperRy = lerp(-0.08, 0.02, down); t.upperRz = 0.02 * down;
        t.headRx = lerp(-0.14, 0.05, down); t.headRy = lerp(0.02, -0.10, down); t.headRz = lerp(-0.02, 0.06, down);
        t.legLx = lerp(0, -0.20, down); t.legRx = lerp(0, 0.22, down); t.legLz = lerp(-0.04, -0.12, down); t.legRz = lerp(0.04, 0.12, down);
        t.lfree = clamp(1 - down * 1.8, 0, 1); t.lhx = -50; t.lhy = 112; t.lhz = 20;
        let sa = 0, ss = 30;
        if (k >= 0.24) {
          const rise = clamp((k - 0.24) / 0.035, 0, 1);
          const fade = clamp(1 - (k - 0.30) / 0.42, 0, 1);
          sa = rise * Math.pow(fade, 1.2);
          ss = 20 + 78 * clamp((k - 0.24) / 0.48, 0, 1);
        }
        const sh = sa * sin(time * 68);
        t.rigRoll = sh * 0.008; t.upperRz += sh * 0.012;
        t.charge = down < 0.9 ? 0.7 * (1 - down) : 0.1; t.brim = 0.55 + 0.32 * down;
        t.flash = sa * 0.95; t.shockAmt = sa; t.shockScale = ss; t.shockAtMuzzle = 1;
        t.browAngry = lerp(1.0, 1.15, down); t.browRaise = lerp(0.2, -0.4, down); t.eyeOpen = lerp(1.04, 0.96, down); t.lidY = 4.2;
        t.lookY = lerp(0.2, -0.75, down); t.pupil = 1.0;
        t.mouthOpen = lerp(0.25, 0.82, down); t.mustPerk = 0.45 + 0.2 * down;
        t.capeSpread = lerp(0.45, 0.2, down); t.glint = Math.max(0.1, 0.7 * sa);
      } else if (kind === 'rain' || kind === 'goldRain' || kind === 'cast') {
        const raise = k < 0.18 ? easeOutCubic(k / 0.18) : k < 0.80 ? 1 : 1 - easeInOut(clamp((k - 0.80) / 0.20, 0, 1));
        const r = raise;
        t.cpx = lerp(-5, 14, r); t.cpy = lerp(86, 125, r); t.cpz = lerp(14, 6, r);
        t.crx = lerp(-0.20, -0.52, r); t.cry = lerp(1.02, 0.28, r); t.crz = lerp(0.28, 0.95, r);
        t.rigY = 1.5 * r + sin(time * 9) * 0.7 * r; t.rigX = sin(time * 2.2) * 1.7 + sin(time * 7.5) * 0.6 * r; t.rigRoll = sin(time * 6.3) * 0.012 * r;
        t.upperRx = 0.04 - 0.16 * r + sin(time * 8.5) * 0.015 * r; t.upperRy = 0.04 * r * sin(time * 1.9); t.upperRz = sin(time * 6.8) * 0.015 * r;
        t.headRx = -0.02 - 0.28 * r + sin(time * 8.5) * 0.02 * r; t.headRy = -0.14 + 0.12 * r; t.headRz = 0.05 + 0.04 * sin(time * 3.1) * r;
        t.legLx = -0.06 * r; t.legRx = 0.06 * r; t.legLz = -0.08; t.legRz = 0.08;
        // off-hand sweeps up and out to the left, palm open to the sky
        t.lfree = clamp(r * 1.4, 0, 1); t.lhx = lerp(-16, -54, r) + 5 * r * sin(time * 6.5); t.lhy = lerp(84, 128, r) + 6 * r * sin(time * 8.5); t.lhz = lerp(36, 16, r);
        const pulse = Math.max(0, sin(time * 5.6));
        const isGold = kind === 'goldRain';
        t.charge = r * (0.78 + 0.18 * sin(time * 10.5)); t.brim = 0.16 + 0.62 * r;
        t.flash = r * (0.30 + 0.26 * pulse + (isGold ? 0.12 : 0));
        t.browAngry = lerp(0.5, isGold ? 0.6 : 0.45, r); t.browRaise = 0.9 * r; t.eyeOpen = lerp(0.94, 1.08, r); t.lidY = lerp(2.6, 4.3, r);
        t.lookY = 1.0 * r; t.pupil = lerp(1, 1.05, r);
        t.mouthOpen = lerp(0.12, 0.95, r); t.mustPerk = lerp(0.15, 0.65, r);
        t.capeSpread = 0.75 * r; t.glint = Math.max(t.glint, 0.75 * r);
      } else if (kind === 'summon') {
        const c = sin(k * TAU * 2), c2 = sin(k * TAU * 2 + 0.6);
        t.cpx = 28 + c * 1.2; t.cpy = 80 + sin(time * 2.1) * 1.4; t.cpz = 14; t.crx = -0.40; t.cry = 0.55; t.crz = -0.18;
        t.rigY = -1 + 0.8 * sin(time * 2.4); t.rigX = 1.4 * sin(time * 1.7) + c * 1.5; t.rigRoll = 0.02 * sin(time * 1.7);
        t.legLx = -0.10; t.legRx = 0.14; t.legLz = -0.09; t.legRz = 0.09;
        t.upperRx = 0.10 + 0.025 * c2; t.upperRy = -0.18 + 0.05 * c; t.upperRz = -0.03;
        t.headRx = -0.06 + 0.04 * c2; t.headRy = 0.08 + 0.05 * c; t.headRz = 0.04;
        t.lfree = 1; t.lhx = -30 + c * 6; t.lhy = 96 + c2 * 5; t.lhz = 50 + c2 * 4;
        t.charge = 0.18 + 0.06 * sin(time * 6); t.brim = 0.22; t.capeSpread = 0.38 + 0.06 * c;
        t.browAngry = 1.0; t.browRaise = 0.1; t.eyeOpen = 0.98; t.lidY = 3.6; t.pupil = 0.95; t.lookX = -0.35; t.lookY = 0.05;
        t.mouthOpen = 0.62 + 0.18 * c2; t.mustPerk = 0.45 + 0.1 * c; t.glint = Math.max(t.glint, 0.6);
      } else {
        // unknown attackKind: hefted ready
        t.charge = 0.2; t.brim = 0.3;
      }
    } else if (anim === 'roar') {
      const laugh = sin(time * 11.5), bounce = Math.abs(sin(time * 6.4));
      t.rigY = 0.5 + bounce * 2.2; t.rigX = sin(time * 2.2) * 1.5; t.rigRoll = 0.018 * sin(time * 6.4);
      t.legLx = -0.08; t.legRx = 0.10; t.legLz = -0.13; t.legRz = 0.13;
      t.upperRx = -0.15 + 0.035 * laugh; t.upperRy = -0.10; t.upperRz = 0.02 * sin(time * 6.4 + 0.4);
      t.headRx = -0.26 + 0.085 * laugh; t.headRy = -0.06; t.headRz = 0.06 * sin(time * 3.2);
      t.cpx = 44 + 0.8 * sin(time * 6.4); t.cpy = 82 + bounce * 1.8; t.cpz = 10;
      t.crx = -0.88 + 0.03 * laugh; t.cry = 0.20; t.crz = 0.62 + 0.025 * sin(time * 6.4);
      t.lfree = 1; t.lhx = -13 + 0.8 * laugh; t.lhy = 82 + bounce * 2.2; t.lhz = 37 + 0.6 * laugh;
      t.brim = 0.22 + 0.05 * bounce; t.capeSpread = 0.7 + 0.14 * sin(time * 3.2);
      t.browAngry = rage ? 1.0 : -0.2; t.browRaise = rage ? 0.2 : 1.2;
      t.eyeOpen = rage ? 0.96 : 0.12; t.lidY = rage ? 3.4 : 4.4; t.pupil = 1.0; t.lookX = 0.2; t.lookY = 0;
      t.mouthOpen = 1.0; t.mouthOuch = 0; t.mustPerk = 0.85 + 0.15 * laugh;
      t.glint = 0.55 + 0.4 * Math.max(0, sin(time * 4.5)); t.charge = 0.15 + 0.1 * bounce + (rage ? 0.2 : 0);
    } else if (anim === 'hit') {
      const kk = clamp(k, 0, 1);
      const env = kk < 0.14 ? kk / 0.14 : Math.pow(Math.max(0, 1 - (kk - 0.14) / 0.68), 1.25);
      const ev = clamp(env, 0, 1);
      t.rigY = -2.2 * ev; t.rigX = -3.8 * ev; t.rigZ = -2.0 * ev; t.rigRoll = -0.055 * ev;
      t.legLx = 0.10 * ev; t.legRx = -0.06 * ev; t.legLz = -0.04 - 0.05 * ev; t.legRz = 0.04 + 0.04 * ev;
      t.upperRx = 0.04 - 0.20 * ev; t.upperRy = 0.10 * ev; t.upperRz = 0.09 * ev;
      t.headRx = -0.02 - 0.22 * ev; t.headRy = -0.14 + 0.14 * ev; t.headRz = 0.055 + 0.18 * ev;
      t.cpx = -5 - 4 * ev; t.cpy = 86 + 4.5 * ev; t.cpz = 14 - 4.5 * ev; t.crx = -0.20 - 0.25 * ev; t.cry = 1.02 + 0.08 * ev; t.crz = 0.28 + 0.22 * ev;
      t.lfree = clamp(ev * 1.6, 0, 1); t.lhx = -58; t.lhy = 108; t.lhz = 22;
      t.brim = 0.2 + 0.25 * ev; t.charge = 0.1; t.capeSpread = 0.25 * ev;
      t.browAngry = -0.6; t.browRaise = 1.2 * ev; t.eyeOpen = 1 - 0.55 * ev; t.lidY = 4.2; t.pupil = 0.72; t.lookX = 0.1; t.lookY = 0.2; t.monoPop = clamp(ev * 1.15, 0, 1);
      t.mouthOpen = 0.15 + 0.45 * ev; t.mouthOuch = clamp(ev * 1.4, 0, 1); t.mustPerk = -0.35 * ev; t.glint = 0.15;
    } else if (anim === 'stagger') {
      const ph = time * 5.2 + k * 0.8, sw = sin(ph), sw2 = sin(ph * 0.87 + 0.7);
      t.rigY = -4.5 + 1.0 * sin(ph * 2); t.rigX = sw * 6.2; t.rigRoll = sw2 * 0.085;
      t.legLx = -sw * 0.15; t.legRx = sw * 0.15; t.legLz = -0.11; t.legRz = 0.11;
      t.upperRx = 0.10 + 0.05 * sin(ph * 1.3); t.upperRy = sin(ph * 0.8) * 0.10; t.upperRz = -sw * 0.10;
      t.headRx = 0.12 + 0.08 * sin(ph * 1.1); t.headRy = sin(ph * 1.3) * 0.22; t.headRz = sin(ph * 1.65) * 0.17;
      t.cpx = 2 + sw * 3; t.cpy = 79 + sin(ph * 1.5) * 1.2; t.cpz = 20; t.crx = 0.10; t.cry = 0.34 + 0.06 * sw2; t.crz = 0.20 + 0.08 * sw;
      t.lfree = 1; t.lhx = -44 + sw * 5; t.lhy = 76 + Math.cos(ph) * 4; t.lhz = 24;
      t.charge = 0.05; t.brim = 0.10; t.capeSpread = 0.12;
      t.browAngry = -0.35; t.browRaise = 0.8; t.eyeOpen = 1.04; t.lidY = 4.4; t.pupil = 0.62; t.eyeWobble = 1;
      t.mouthOpen = 0.86; t.mouthOuch = 0.22; t.mustPerk = -0.4; t.stars = 1; t.glint = 0.15;
    } else if (anim === 'spawn') {
      const kk = clamp(k, 0, 1);
      const rise = easeOutCubic(clamp(kk / 0.78, 0, 1)), cr = 1 - rise;
      t.rigY = -15.5 * cr + 1.0 * rise * sin(time * 2.4); t.rigX = 0;
      t.legLx = -0.18 * cr; t.legRx = 0.18 * cr; t.legLz = -0.04 - 0.26 * cr; t.legRz = 0.04 + 0.26 * cr;
      t.upperRx = 0.04 + 0.26 * cr; t.upperRy = -0.05 * cr;
      t.headRx = -0.02 + 0.20 * cr; t.headRy = -0.14 + 0.07 * cr; t.headRz = 0.055 - 0.03 * cr;
      t.cpx = -5 + 4 * cr; t.cpy = 86 - 12 * cr; t.cpz = 14 + 4 * cr; t.crx = -0.20 - 0.04 * cr; t.cry = 1.02; t.crz = 0.28;
      t.lfree = clamp(cr * 1.5, 0, 1); t.lhx = -42; t.lhy = 56; t.lhz = 34;
      t.brim = 0.14;
      const s = clamp(kk / 0.46, 0, 1);
      const sa = kk < 0.46 ? Math.pow(1 - s, 1.4) * clamp(kk / 0.025, 0, 1) : 0;
      t.shockAmt = sa; t.shockScale = 28 + 62 * s; t.flash = sa * 0.35;
      t.browAngry = 0.5 + 0.25 * cr; t.browRaise = 0.3 * cr; t.eyeOpen = 0.94 + 0.08 * cr; t.lidY = 2.6 + 1.2 * cr; t.pupil = 1 - 0.2 * cr;
      t.lookX = 0.35; t.lookY = -0.25 * cr;
      t.mouthOpen = 0.18 * cr; t.mustPerk = 0.1; t.capeSpread = 0.35 * cr; t.glint = Math.max(t.glint, 0.25 * (1 - cr));
    } else {
      // idle (and any fallback): smug sway, hefted cannon, fluttering money cape, monocle glint
      const s = sin(time * 2.15), sw = sin(time * 1.42), sw2 = sin(time * 1.42 + 0.5);
      t.rigY = 1.0 * s; t.rigX = 1.9 * sw; t.rigRoll = 0.018 * sw2;
      t.upperRx = 0.04 + 0.015 * s; t.upperRy = 0.035 * sw; t.upperRz = 0.02 * sw2;
      t.headRx = -0.02 + 0.025 * sin(time * 2.15 + 0.6); t.headRy = -0.15 + 0.09 * sin(time * 0.92); t.headRz = 0.055 + 0.035 * sin(time * 1.3);
      t.cpx = -5 + 1.0 * sw; t.cpy = 86 + 1.2 * s; t.cpz = 14 + 0.5 * sw;
      t.crx = -0.20 + 0.022 * sin(time * 1.8); t.cry = 1.02 + 0.03 * sin(time * 1.1); t.crz = 0.28 + 0.03 * sin(time * 1.6);
      t.capeSpread = 0.06 + 0.04 * sin(time * 0.9); t.mustPerk = 0.16 + 0.05 * sin(time * 1.7); t.brim = 0.12 + 0.03 * sin(time * 1.8);
      if (rage) {
        t.eyeOpen = 1.02; t.lidY = 3.5; t.browAngry = 0.95; t.browRaise = -0.15;
        t.charge = 0.22 + 0.04 * sin(time * 5); t.brim = 0.32; t.capeSpread = 0.3 + 0.05 * sin(time * 2);
        t.mouthOpen = 0.16; t.mustPerk = 0.3; t.glint = Math.max(t.glint, 0.72 + 0.2 * sin(time * 4));
      }
    }

    if (rage) {
      t.aura = 1;
      if (anim !== 'idle' && anim !== 'roar') t.charge = Math.max(t.charge, 0.2);
      if (t.browAngry < 0.25 && anim !== 'hit' && anim !== 'stagger') t.browAngry = 0.85;
      t.glint = Math.max(t.glint, 0.5 + 0.2 * sin(time * 4.2));
    }
  }

  // ---- Two-bone arm IK in body-local coordinates
  function solveArm(arm, S, T, side) {
    _v.copy(T).sub(S);
    let d = _v.length();
    if (d < 0.001) { _v.set(0, -1, 0); d = 0.001; } else _v.multiplyScalar(1 / d);
    const dc = clamp(d, Math.abs(L1 - L2) + 0.6, L1 + L2 - 0.35);
    const a = (L1 * L1 - L2 * L2 + dc * dc) / (2 * dc);
    const h = Math.sqrt(Math.max(0.01, L1 * L1 - a * a));
    // elbow pole: out to the side & down for low targets; out & UP when lifting overhead
    // (keeps the big pinstripe sleeves from crossing in front of the face)
    const upness = clamp((T.y - S.y + 8) / 28, 0, 1);
    _p1.set(side * 1.0, lerp(-0.58, 0.62, upness), lerp(-0.42, -0.15, upness));
    _p1.addScaledVector(_v, -_p1.dot(_v));
    if (_p1.lengthSq() < 1e-5) _p1.set(side, 0, -1);
    _p1.normalize();
    _p2.copy(S).addScaledVector(_v, a).addScaledVector(_p1, h);     // elbow
    _p3.copy(S).addScaledVector(_v, dc);                             // clamped wrist target
    _p4.copy(_p3).sub(_p2).normalize();                              // forearm direction
    _q1.setFromUnitVectors(DOWN, _p4.copy(_p2).sub(S).normalize());
    arm.upper.quaternion.copy(_q1);
    _q2.setFromUnitVectors(DOWN, _p4.copy(_p3).sub(_p2).normalize());
    arm.fore.quaternion.copy(_q1.invert()).multiply(_q2);
  }

  function updateFlames(mesh, off, time) {
    const n = 10;
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n * TAU + off;
      const phase = i * 1.73 + off * 11.3;
      const backness = Math.pow(0.5 - 0.5 * Math.cos(a), 0.8);   // 0 at front, 1 behind the tycoon
      const baseH = 20 + 56 * backness + 8 * Math.sin(i * 2.3 + off * 5.0);
      const h = Math.max(12, baseH * (0.82 + 0.22 * Math.sin(time * 6.5 + phase)));
      const w = (8.8 + 2.4 * Math.sin(i * 1.3 + off * 3)) * (0.88 + 0.12 * Math.sin(time * 5.2 + phase)) * (0.8 + 0.2 * backness);
      _dummy.position.set(Math.sin(a) * 51, 1.5 + 2.2 * Math.sin(time * 7.1 + phase), Math.cos(a) * 26 - 8);
      _dummy.rotation.set(Math.sin(time * 4 + phase) * 0.16 - 0.10, a, -Math.sin(a) * 0.42 + Math.sin(time * 5 + phase) * 0.14);
      _dummy.scale.set(w, h, w);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  function update(e, time, dt) {
    e = e || {};
    const anim = e.anim || 'idle';
    const kind = e.attackKind || '';
    const k = clamp(e.animT == null ? 0 : +e.animT || 0, 0, 1);
    const T = (typeof time === 'number' && isFinite(time)) ? time : 0;
    const step = (typeof dt === 'number' && isFinite(dt) && dt > 0) ? Math.min(dt, 0.05) : 1 / 60;
    const rage = !!(e.enraged || e.rage);

    buildPose(tgt, anim, k, kind, T, rage);
    for (let i = 0; i < _NUM_KEYS.length; i++) {
      const key = _NUM_KEYS[i];
      cur[key] = damp(cur[key], tgt[key], POSE_LAMBDA[key] || 11.5, step);
    }
    rageAmt = damp(rageAmt, rage ? 1 : 0, 7.5, step);

    // ---- root + torso
    rigRoot.position.set(cur.rigX, cur.rigY, cur.rigZ);
    rigRoot.rotation.z = cur.rigRoll;
    upperPivot.rotation.set(cur.upperRx, cur.upperRy, cur.upperRz);
    // keep stubby legs planted while crouching / bobbing
    const legScale = clamp((53 + cur.rigY) / 53, 0.58, 1.12);
    legL.position.set(-21, 53, 0); legR.position.set(21, 53, 0);
    legL.rotation.set(cur.legLx, 0, cur.legLz); legR.rotation.set(cur.legRx, 0, cur.legRz);
    legL.scale.set(1, legScale, 1); legR.scale.set(1, legScale, 1);

    // ---- head
    head.position.set(0, HEAD_Y, HEAD_Z);
    head.rotation.set(cur.headRx, cur.headRy, cur.headRz);

    // ---- cannon pose
    cannon.position.set(cur.cpx, cur.cpy, cur.cpz);
    cannon.rotation.set(cur.crx, cur.cry, cur.crz);

    // ---- arms IK (grips live in body coords; keep dedicated scratch vectors)
    _gLead.copy(GRIP_LEAD).applyQuaternion(cannon.quaternion).add(cannon.position);      // lead grip
    _gSupport.copy(GRIP_SUPPORT).applyQuaternion(cannon.quaternion).add(cannon.position); // support grip
    solveArm(armR, SHOULDER_R, _gLead, 1);
    _gFree.set(cur.lhx, cur.lhy, cur.lhz);
    _gSupport.lerp(_gFree, clamp(cur.lfree, 0, 1));
    solveArm(armL, SHOULDER_L, _gSupport, -1);

    // ---- face / expression
    const eo = clamp(cur.eyeOpen, 0.06, 1.25);
    const eyeSX = 1 + (1 - clamp(eo, 0, 1)) * 0.22;
    eyeL.scale.set(eyeSX, eo, 1); eyeR.scale.set(eyeSX, eo, 1);
    eyeL.rotation.z = cur.eyeWobble * Math.sin(T * 6.5) * 0.2;
    eyeR.rotation.z = cur.eyeWobble * Math.sin(T * 6.5 + 1.7) * 0.2;
    const wob = cur.eyeWobble;
    irisL.position.set(cur.lookX + Math.sin(T * 8.2) * 1.4 * wob, cur.lookY + Math.cos(T * 8.2) * 1.1 * wob, 2.0);
    irisR.position.set(cur.lookX + Math.sin(T * 8.2 + 1.2) * 1.4 * wob, cur.lookY + Math.cos(T * 8.2 + 1.2) * 1.1 * wob, 2.0);
    const ps = Math.max(0.25, cur.pupil);
    irisL.scale.set(2.1 * ps, 2.4 * ps, 1.15 * Math.max(0.65, Math.min(ps, 1.1)));
    irisR.scale.copy(irisL.scale);
    lidL.position.y = cur.lidY; lidR.position.y = cur.lidY;
    lidL.visible = lidR.visible = eo > 0.3 && cur.lidY < 4.15;
    irisMat.color.lerpColors(COL_IRIS, COL_IRIS_RAGE, clamp(rageAmt, 0, 1));
    irisMat.emissiveIntensity = 0.08 + rageAmt * 2.3;
    const egOp = rageAmt * 0.40 * clamp(eo * 1.15, 0, 1);
    eyeGlowL.material.opacity = egOp; eyeGlowR.material.opacity = egOp;
    const egS = 12.5 + 2.5 * Math.sin(T * 5.5);
    eyeGlowL.scale.set(egS, egS, 1); eyeGlowR.scale.set(egS, egS, 1);

    const brTilt = cur.browAngry >= 0 ? 0.14 + cur.browAngry * 0.32 : 0.14 + cur.browAngry * 0.45;
    browL.position.set(-7.6, 22.7 + cur.browRaise * 1.4, 12.9);
    browR.position.set(7.6, 22.7 + cur.browRaise * 1.4, 12.9);
    browL.rotation.z = -brTilt; browR.rotation.z = brTilt;

    // monocle pop + glint
    mono.position.set(-EYE_X + cur.monoPop * 4.2, EYE_Y + cur.monoPop * 5.2, 19.0 + cur.monoPop * 2.8);
    mono.rotation.z = cur.monoPop * 0.55;
    const gl = clamp(cur.glint, 0, 1);
    monoGlint.material.opacity = gl;
    const gls = 5 + 11 * gl; monoGlint.scale.set(gls, gls, 1);

    // mouth crossfade
    const mo = cur.mouthOpen, ouch = clamp(cur.mouthOuch, 0, 1);
    const smugA = clamp(1 - mo * 2.2, 0, 1);
    mouthSmug.visible = smugA > 0.02;
    if (mouthSmug.visible) { const ss = 0.55 + 0.45 * smugA; mouthSmug.scale.set(ss, ss, 1); }
    const li = clamp((mo - 0.30) / 0.38, 0, 1);
    mouthLaugh.visible = li > 0.02;
    if (mouthLaugh.visible) {
      mouthLaugh.scale.set(lerp(1, 0.62, ouch) * (0.65 + 0.35 * li), lerp(1, 0.80, ouch) * (0.7 + 0.3 * li), 1);
      mouthLaugh.position.y = 7.6 + lerp(0, -0.5, ouch);
      laughTeeth.visible = ouch < 0.5; laughGold.visible = ouch < 0.5;
    }

    // moustache + crown secondary motion
    const mBase = cur.mustPerk * 0.24 + Math.sin(T * 2.3) * 0.025 + cur.mouthOpen * Math.sin(T * 11.2) * 0.035;
    mustR.rotation.z = mBase; mustL.rotation.z = -mBase;
    crown.rotation.z = -0.10 + Math.sin(T * 1.7) * 0.015 + cur.rigRoll * 0.4;
    crown.rotation.x = -0.06 + Math.sin(T * 2.1 + 0.4) * 0.012;
    crownGemMat.emissiveIntensity = 0.45 + 0.2 * Math.sin(T * 3.2) + 0.35 * rageAmt;
    rubyMat.emissiveIntensity = 0.3 + 0.15 * Math.sin(T * 2.6 + 1) + 0.2 * rageAmt;

    // ---- cape wings + banknotes
    const cs = cur.capeSpread;
    wingR.rotation.set(-0.08 - cs * 0.10 + 0.03 * Math.sin(T * 2.3 + 0.2), 0.74 + cs * 0.24 + 0.05 * Math.sin(T * 2.1), cs * 0.14 + 0.03 * Math.sin(T * 2.7 + 0.3));
    wingL.rotation.set(-0.08 - cs * 0.10 + 0.03 * Math.sin(T * 2.3 + 0.9), -(0.74 + cs * 0.24 + 0.05 * Math.sin(T * 2.1 + 0.6)), -(cs * 0.14 + 0.03 * Math.sin(T * 2.7 + 0.8)));
    for (let i = 0; i < NOTE_DEFS.length; i++) {
      const d = NOTE_DEFS[i];
      const side = d[0] < 0 ? -1 : 1, ph = d[8], drift = d[9], sc = d[6];
      _dummy.position.set(
        d[0] + side * cs * 9 + Math.sin(T * 1.35 + ph * 1.6) * 1.7 * drift + Math.sin(T * 7.0 + ph * 3.0) * 0.6 * drift,
        d[1] + cs * (5 + 4 * drift) + Math.sin(T * 2.35 + ph) * 2.3 * drift + Math.cos(T * 5.2 + ph) * 0.6,
        d[2] + Math.sin(T * 1.75 + ph * 0.9) * 2.4 * drift - cs * 2
      );
      _dummy.rotation.set(
        d[5] + Math.sin(T * 2.1 + ph * 0.7) * 0.14 + 0.10 * Math.sin(T * 3.3 + ph),
        d[4] + Math.sin(T * 1.8 + ph * 1.2) * 0.18,
        d[3] + side * cs * 0.22 + Math.sin(T * 2.55 + ph) * 0.11 + Math.sin(T * 5.1 + ph * 1.3) * 0.05 * drift
      );
      _dummy.scale.set(sc, sc, 1);
      _dummy.updateMatrix();
      notes.setMatrixAt(i, _dummy.matrix);
    }
    notes.instanceMatrix.needsUpdate = true;

    // ---- cannon charge, flash, petals, gems
    const chg = clamp(Math.max(cur.charge, 0), 0, 1.4), fl = clamp(cur.flash, 0, 1.4);
    const brimA = 0.07 + clamp(cur.brim, 0, 1.15) * 0.85;
    petalTop.rotation.x = -brimA; petalBottom.rotation.x = brimA;
    petalLeft.rotation.y = -brimA; petalRight.rotation.y = brimA;
    chargeGold.visible = chargeGreen.visible = chg > 0.03;
    if (chg > 0.03) {
      const pul = 1 + 0.06 * Math.sin(T * 17);
      const cg = (22 + 46 * Math.min(chg, 1.25)) * pul; chargeGold.scale.set(cg, cg, 1);
      const ce = (14 + 28 * Math.min(chg, 1.25)) * pul; chargeGreen.scale.set(ce, ce, 1);
      chargeGold.material.opacity = Math.min(1, chg) * 0.8;
      chargeGreen.material.opacity = Math.min(1, chg) * 0.5;
    }
    flashGold.visible = flashGreen.visible = fl > 0.03;
    if (fl > 0.03) {
      const f1 = 24 + 62 * fl; flashGold.scale.set(f1, f1, 1);
      const f2 = 16 + 38 * fl; flashGreen.scale.set(f2, f2, 1);
      flashGold.material.opacity = Math.min(0.95, fl * 0.95); flashGreen.material.opacity = Math.min(0.78, fl * 0.72);
      flashGold.material.rotation = T * 0.8; flashGreen.material.rotation = -T * 1.1 + 0.7;
    }
    boreMat.emissiveIntensity = 1.8 * Math.min(chg, 1.3) + 3.2 * fl;
    coinMat.emissiveIntensity = 0.15 + 2.4 * Math.min(chg, 1.3) + 1.5 * fl;
    gemMat.emissiveIntensity = 0.25 + 2.4 * Math.min(chg, 1.3) + 1.2 * fl + 0.8 * rageAmt;
    cCoin.position.y = 0.8 + Math.min(chg, 1.2) * 3.2 + Math.sin(T * 8.5) * 0.35 * chg;
    cCoin.rotation.z = Math.sin(T * 3.2) * 0.25 * chg;

    // ---- aura
    if (rageAmt > 0.012) {
      aura.visible = true;
      aura.scale.setScalar(0.84 + 0.16 * rageAmt);
      auraGoldMat.opacity = 0.90 * rageAmt; auraGreenMat.opacity = 0.80 * rageAmt;
      auraRingGoldMat.opacity = 0.9 * rageAmt; auraRingGreenMat.opacity = 0.68 * rageAmt;
      auraGlowGold.material.opacity = 0.18 * rageAmt; auraGlowGreen.material.opacity = 0.22 * rageAmt;
      auraRingGold.rotation.z = T * 0.7; auraRingGreen.rotation.z = -T * 0.5;
      const rp = 1 + 0.045 * Math.sin(T * 5.0);
      auraRingGold.scale.setScalar(rp); auraRingGreen.scale.setScalar(1 + 0.05 * Math.sin(T * 4.2 + 1));
      const gs = (190 + 14 * Math.sin(T * 3.1)) * (0.85 + 0.15 * rageAmt); auraGlowGold.scale.set(gs, gs, 1);
      const ge = (210 + 16 * Math.sin(T * 2.7 + 1)) * (0.85 + 0.15 * rageAmt); auraGlowGreen.scale.set(ge, ge, 1);
      updateFlames(auraGoldFlames, 0.0, T);
      updateFlames(auraGreenFlames, Math.PI / 10, T);
    } else aura.visible = false;

    // ---- impact shock ring + dazed stars (need muzzle position in group-local space)
    const sAmt = clamp(cur.shockAmt, 0, 1);
    if (sAmt > 0.015) {
      group.updateMatrixWorld(true);
      muzzleAnchor.getWorldPosition(_wp);
      group.worldToLocal(_wp);
      const R = Math.max(4, cur.shockScale);
      shockGroup.visible = true;
      const atMuz = tgt.shockAtMuzzle > 0.5;
      shockGroup.position.set(atMuz ? _wp.x : 0, 2.6, atMuz ? _wp.z : 12);
      shockGroup.scale.set(R, 1, R);
      shockGold.rotation.z = T * 0.6; shockGreen.rotation.z = -T * 0.9;
      shockGoldMat.opacity = sAmt * 0.92; shockGreenMat.opacity = sAmt * 0.72;
    } else shockGroup.visible = false;

    const st = clamp(cur.stars, 0, 1);
    if (st > 0.02) {
      for (let i = 0; i < 3; i++) {
        const s = starSprites[i];
        const a = T * 3.8 + i * TAU / 3;
        s.visible = true;
        s.position.set(Math.cos(a) * 25, 150 + cur.rigY + Math.sin(a * 2 + i) * 4.5, 3 + Math.sin(a) * 18);
        const sc = 12.5 + 2.2 * Math.sin(T * 7 + i * 2);
        s.scale.set(sc, sc, 1);
        s.material.opacity = st * (0.78 + 0.22 * Math.sin(T * 6 + i));
      }
    } else for (let i = 0; i < 3; i++) starSprites[i].visible = false;
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    disposeObject(group);
    for (const tx of ownTextures) { try { tx.dispose(); } catch (_) { /* ignore */ } }
    ownTextures.length = 0;
  }

  // settle initial pose so the model looks right even before first update()
  update({ anim: 'idle', animT: 0 }, 0, 1);
  update({ anim: 'idle', animT: 0 }, 0, 1);
  for (let i = 0; i < 40; i++) update({ anim: 'idle', animT: 0 }, i / 60, 1 / 60);

  return { group, height: 142, update, dispose };
}

export default createTaipan3D;
