// SATRIYA AMUK 3D — LODAYA, Macan Putih Pasundan (POWER brawler hero).
// Procedural Three.js action-figure rig: toon shading + inverted-hull ink outlines.
// Local space: Y up, feet at y=0, forward = +Z. All dimensions in legacy data px.
// createLodaya3D() -> { group, height: 116, update(anim, dt, time), dispose() }
import * as THREE from 'three';
import {
  TAU, clamp, lerp, damp,
  toonMat, basicMat, addOutline, blobShadow, glowSprite, canvasTexture,
} from './kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const INK = 0x1a0e0a;
const HEX_INK = '#1a0e0a';
const COL = {
  skin: 0xd28d58, skinLo: 0xb06d42, hair: 0x221715, hairRed: 0xf43c2d,
  red: 0xe23b2e, redDeep: 0xa92322, redDark: 0x7e171b,
  gold: 0xf6b93b, goldHi: 0xffdf87, goldLo: 0xb6741c,
  ivory: 0xf4ecdd, teeth: 0xfff8ea, steel: 0xe8eff4,
  aura: 0xffc247, auraHot: 0xff8a2a,
};

const sm = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };

/* ================================================================== */
/*  POSE LIBRARY (static objects, allocated once at module load)      */
/* ================================================================== */
const KEYS = [
  'rootY', 'rootZ', 'torsoX', 'torsoY', 'torsoZ', 'headX', 'headY', 'headZ',
  'aRx', 'aRy', 'aRz', 'eRx', 'eRy', 'eRz', 'hRx', 'hRy', 'hRz',
  'aLx', 'aLy', 'aLz', 'eLx', 'eLy', 'eLz', 'hLx', 'hLy', 'hLz',
  'lRx', 'lRz', 'kRx', 'fRx', 'lLx', 'lLz', 'kLx', 'fLx',
];

// R = anatomical right (hero's -X), L = anatomical left (+X).
const READY = {
  rootY: -1.8, rootZ: 0,
  torsoX: 0.05, torsoY: 0.16, torsoZ: 0,
  headX: -0.05, headY: -0.10, headZ: 0.02,
  aRx: -0.50, aRy: 0, aRz: -0.44, eRx: -0.95, eRy: 0, eRz: 0.20, hRx: 0.32, hRy: 0, hRz: 0.05,
  aLx: -0.40, aLy: 0, aLz: 0.54, eLx: -1.00, eLy: 0, eLz: -0.16, hLx: 0.28, hLy: 0, hLz: -0.05,
  lRx: 0.16, lRz: -0.26, kRx: 0.36, fRx: 0.22,
  lLx: -0.28, lLz: 0.24, kLx: 0.45, fLx: 0,
};
function mkPose(o) { return Object.assign({}, READY, o); }

// --- Attack 0: right claw slash (overhead right claw ripping down and across) ---
const WIND0 = mkPose({
  rootY: -1.8, rootZ: -1.4, torsoX: -0.04, torsoY: -0.56, torsoZ: -0.10,
  headX: -0.02, headY: 0.46, headZ: 0.05,
  aRx: -2.50, aRy: 0.0, aRz: -0.72, eRx: -0.78, eRy: 0, eRz: 0.12, hRx: -0.15, hRy: 0, hRz: -0.10,
  aLx: -0.60, aLy: 0, aLz: 0.50, eLx: -1.15, eLy: 0, eLz: -0.10, hLx: 0.35, hLy: 0, hLz: 0,
  lRx: 0.24, lRz: -0.22, kRx: 0.44, fRx: 0.35,
  lLx: -0.24, lLz: 0.18, kLx: 0.52, fLx: 0,
});
const STRIKE0 = mkPose({
  rootY: -4.0, rootZ: 4.4, torsoX: 0.42, torsoY: 0.30, torsoZ: -0.12,
  headX: -0.22, headY: -0.24, headZ: 0.05,
  aRx: -1.25, aRy: 0.15, aRz: -0.35, eRx: -0.15, eRy: 0, eRz: 0.05, hRx: 0.85, hRy: 0, hRz: -0.10,
  aLx: 0.25, aLy: 0, aLz: 0.28, eLx: -1.75, eLy: 0, eLz: -0.10, hLx: 0.35, hLy: 0, hLz: 0,
  lRx: 0.44, lRz: -0.18, kRx: 0.24, fRx: 0.42,
  lLx: -0.62, lLz: 0.12, kLx: 0.75, fLx: 0,
});

// --- Attack 1: left claw slash (mirror) ---
const WIND1 = mkPose({
  rootY: -1.8, rootZ: -1.4, torsoX: -0.04, torsoY: 0.56, torsoZ: 0.10,
  headX: -0.02, headY: -0.46, headZ: -0.05,
  aLx: -2.50, aLy: 0, aLz: 0.72, eLx: -0.78, eLy: 0, eLz: -0.12, hLx: -0.15, hLy: 0, hLz: 0.10,
  aRx: -0.60, aRy: 0, aRz: -0.50, eRx: -1.15, eRy: 0, eRz: 0.10, hRx: 0.35, hRy: 0, hRz: 0,
  lLx: 0.24, lLz: 0.22, kLx: 0.44, fLx: 0.35,
  lRx: -0.24, lRz: -0.18, kRx: 0.52, fRx: 0,
});
const STRIKE1 = mkPose({
  rootY: -4.0, rootZ: 4.4, torsoX: 0.38, torsoY: -0.45, torsoZ: 0.08,
  headX: -0.22, headY: 0.34, headZ: -0.04,
  aLx: -1.80, aLy: -0.05, aLz: -0.20, eLx: -0.20, eLy: 0, eLz: -0.05, hLx: 0.62, hLy: 0, hLz: 0.15,
  aRx: -0.35, aRy: 0, aRz: -0.95, eRx: -1.15, eRy: 0, eRz: 0.10, hRx: 0.30, hRy: 0, hRz: 0,
  lLx: 0.44, lLz: 0.18, kLx: 0.24, fLx: 0.42,
  lRx: -0.62, lRz: -0.12, kRx: 0.75, fRx: 0,
});

// --- Attack 2: double palm/claw lunge ---
const WIND2 = mkPose({
  rootY: -4.6, rootZ: -1.8, torsoX: -0.10, torsoY: 0.0, torsoZ: 0,
  headX: 0.02, headY: 0.0, headZ: 0,
  aRx: 0.45, aRy: 0, aRz: -0.60, eRx: -2.10, eRy: 0, eRz: 0.16, hRx: 0.45, hRy: 0, hRz: 0.10,
  aLx: 0.45, aLy: 0, aLz: 0.60, eLx: -2.10, eLy: 0, eLz: -0.16, hLx: 0.45, hLy: 0, hLz: -0.10,
  lRx: 0.02, lRz: -0.30, kRx: 0.74, fRx: 0,
  lLx: -0.02, lLz: 0.30, kLx: 0.74, fLx: 0,
});
const STRIKE2 = mkPose({
  rootY: -5.6, rootZ: 5.0, torsoX: 0.46, torsoY: 0.0, torsoZ: 0,
  headX: -0.28, headY: 0.0, headZ: 0,
  aRx: -1.94, aRy: 0, aRz: -0.28, eRx: -0.14, eRy: 0, eRz: 0.08, hRx: 0.44, hRy: 0, hRz: 0.05,
  aLx: -1.94, aLy: 0, aLz: 0.28, eLx: -0.14, eLy: 0, eLz: -0.08, hLx: 0.44, hLy: 0, hLz: -0.05,
  lRx: 0.50, lRz: -0.16, kRx: 0.22, fRx: 0.45,
  lLx: -0.78, lLz: 0.12, kLx: 0.90, fLx: 0,
});

// --- Attack 3: spinning double-claw flurry ---
const WIND3 = mkPose({
  rootY: -2.6, rootZ: -0.9, torsoX: 0.18, torsoY: -0.50, torsoZ: 0.0,
  headX: -0.08, headY: 0.28, headZ: 0.0,
  aRx: -0.42, aRy: 0, aRz: -1.08, eRx: -0.26, eRy: 0, eRz: 0.05, hRx: 0.10, hRy: 0, hRz: -0.10,
  aLx: -0.42, aLy: 0, aLz: 1.08, eLx: -0.26, eLy: 0, eLz: -0.05, hLx: 0.10, hLy: 0, hLz: 0.10,
  lRx: -0.12, lRz: -0.30, kRx: 0.60, fRx: 0.10,
  lLx: -0.12, lLz: 0.30, kLx: 0.60, fLx: 0.10,
});
const STRIKE3 = mkPose({
  rootY: -1.0, rootZ: 2.6, torsoX: 0.14, torsoY: 0.24, torsoZ: 0.0,
  headX: -0.10, headY: -0.18, headZ: 0.0,
  aRx: -0.50, aRy: 0, aRz: -1.42, eRx: -0.32, eRy: 0, eRz: 0.05, hRx: 0.18, hRy: 0, hRz: -0.08,
  aLx: -0.50, aLy: 0, aLz: 1.42, eLx: -0.32, eLy: 0, eLz: 0.05, hLx: 0.18, hLy: 0, hLz: 0.08,
  lRx: 0.20, lRz: -0.24, kRx: 0.50, fRx: 0.25,
  lLx: -0.22, lLz: 0.24, kLx: 0.52, fLx: 0.25,
});

// --- Heavy: low charging tiger-claw pounce wind-up ---
const P_HEAVY = mkPose({
  rootY: -9.0, rootZ: -0.4, torsoX: 0.76, torsoY: -0.20, torsoZ: 0.04,
  headX: -0.56, headY: 0.18, headZ: 0.0,
  aRx: -2.12, aRy: 0, aRz: -0.36, eRx: -0.38, eRy: 0, eRz: 0.18, hRx: 0.42, hRy: 0, hRz: 0.0,
  aLx: -1.98, aLy: 0, aLz: 0.40, eLx: -0.44, eLy: 0, eLz: -0.18, hLx: 0.44, hLy: 0, hLz: 0.0,
  lRx: 0.62, lRz: -0.14, kRx: 0.22, fRx: 0.46,
  lLx: -0.95, lLz: 0.12, kLx: 1.15, fLx: 0,
});

// --- Dash: low forward lunge ---
const P_DASH = mkPose({
  rootY: -8.0, rootZ: 0.6, torsoX: 0.84, torsoY: 0.16, torsoZ: 0.0,
  headX: -0.56, headY: -0.10, headZ: 0.0,
  aRx: -2.22, aRy: 0, aRz: -0.26, eRx: -0.22, eRy: 0, eRz: 0.05, hRx: 0.34, hRy: 0, hRz: 0.0,
  aLx: 0.62, aLy: 0, aLz: 0.62, eLx: -0.50, eLy: 0, eRz: 0.0, hLx: 0.25, hLy: 0, hLz: 0.0,
  lRx: 0.64, lRz: -0.12, kRx: 0.16, fRx: 0.65,
  lLx: -0.90, lLz: 0.10, kLx: 1.00, fLx: 0,
});

// --- Ult: heroic floating roar, both claws raised to the sky ---
const P_ULT = mkPose({
  rootY: 8.8, rootZ: 0, torsoX: -0.32, torsoY: 0.0, torsoZ: 0,
  headX: -0.44, headY: 0.0, headZ: 0,
  aRx: -2.56, aRy: 0, aRz: -0.70, eRx: -0.36, eRy: 0, eRz: -0.10, hRx: 0.24, hRy: 0, hRz: 0.0,
  aLx: -2.62, aLy: 0, aLz: 0.76, eLx: -0.34, eLy: 0, eLz: 0.10, hLx: 0.24, hLy: 0, hLz: 0.0,
  lRx: 0.10, lRz: -0.24, kRx: 0.88, fRx: 0.55,
  lLx: -0.56, lLz: 0.24, kLx: 1.15, fLx: 0.50,
});

// --- Hit: strong backward recoil ---
const P_HIT = mkPose({
  rootY: -3.2, rootZ: -5.4, torsoX: -0.52, torsoY: 0.24, torsoZ: 0.12,
  headX: -0.28, headY: -0.22, headZ: 0.16,
  aRx: -1.78, aRy: 0, aRz: -0.92, eRx: -0.60, eRy: 0, eRz: 0.10, hRx: 0.10, hRy: 0, hRz: 0.0,
  aLx: -0.42, aLy: 0, aLz: 1.12, eLx: -0.52, eLy: 0, eLz: -0.10, hLx: 0.25, hLy: 0, hLz: 0.0,
  lRx: 0.42, lRz: -0.26, kRx: 0.42, fRx: 0.30,
  lLx: -0.60, lLz: 0.22, kLx: 0.82, fLx: 0.25,
});

// --- Down: kneeling, claws planted, head bowed ---
const P_DOWN = mkPose({
  rootY: -20.5, rootZ: -0.8, torsoX: 0.60, torsoY: -0.16, torsoZ: 0.05,
  headX: 0.44, headY: 0.20, headZ: 0.06,
  aRx: -0.52, aRy: 0, aRz: -0.42, eRx: -0.34, eRy: 0, eRz: 0.10, hRx: 0.20, hRy: 0, hRz: 0.0,
  aLx: -0.62, aLy: 0, aLz: 0.22, eLx: -0.38, eLy: 0, eLz: -0.08, hLx: 0.22, hLy: 0, hLz: 0.0,
  lRx: -0.35, lRz: -0.16, kRx: 2.00, fRx: 0.10,
  lLx: -1.55, lLz: 0.20, kLx: 1.55, fLx: 0,
});

// --- Victory: claws raised in triumph ---
const P_VICTORY = mkPose({
  rootY: -0.35, rootZ: 0, torsoX: -0.14, torsoY: 0.16, torsoZ: 0.0,
  headX: -0.14, headY: -0.08, headZ: 0.0,
  aRx: -2.66, aRy: 0, aRz: -0.64, eRx: -0.34, eRy: 0, eRz: -0.08, hRx: 0.20, hRy: 0, hRz: 0.0,
  aLx: -2.78, aLy: 0, aLz: 0.74, eLx: -0.42, eLy: 0, eLz: 0.08, hLx: 0.24, hLy: 0, hLz: 0.0,
  lRx: 0.06, lRz: -0.26, kRx: 0.20, fRx: 0,
  lLx: -0.10, lLz: 0.26, kLx: 0.22, fLx: 0,
});

function blendPose(a, b, k, out) {
  for (let i = 0; i < KEYS.length; i++) {
    const key = KEYS[i];
    out[key] = a[key] + (b[key] - a[key]) * k;
  }
  return out;
}

/* ================================================================== */
/*  Canvas texture painters (all DOM work happens inside create())    */
/* ================================================================== */
function drawKawung(ctx, x, y, s, petal, edge) {
  ctx.save();
  ctx.translate(x, y);
  for (let k = 0; k < 4; k++) {
    ctx.save();
    ctx.rotate(Math.PI / 4 + k * Math.PI / 2);
    ctx.beginPath();
    ctx.ellipse(s * 0.55, 0, s * 0.56, s * 0.30, 0, 0, TAU);
    ctx.fillStyle = petal; ctx.fill();
    ctx.lineWidth = Math.max(3, s * 0.11); ctx.strokeStyle = edge; ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath(); ctx.arc(0, 0, s * 0.24, 0, TAU);
  ctx.fillStyle = edge; ctx.fill();
  ctx.restore();
}

function drawPawCrest(ctx, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = '#8d1b1c'; ctx.fill();
  ctx.lineWidth = r * 0.16; ctx.strokeStyle = '#f6b93b'; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r * 0.78, 0, TAU);
  ctx.lineWidth = r * 0.05; ctx.strokeStyle = '#e23b2e'; ctx.stroke();
  // three white tiger claw slashes
  for (let i = -1; i <= 1; i++) {
    ctx.save();
    ctx.translate(i * r * 0.26, r * 0.02);
    ctx.rotate(i * 0.10);
    ctx.beginPath();
    ctx.moveTo(-r * 0.07, -r * 0.62);
    ctx.quadraticCurveTo(r * 0.12, -r * 0.16, r * 0.04, r * 0.56);
    ctx.quadraticCurveTo(-r * 0.15, r * 0.12, -r * 0.15, -r * 0.58);
    ctx.closePath();
    ctx.fillStyle = '#f4ecdd'; ctx.fill();
    ctx.lineWidth = r * 0.04; ctx.strokeStyle = '#3a0d0c'; ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function paintTorso(ctx, W, H) {
  const cx = W / 2;
  // crimson vest
  ctx.fillStyle = '#e23b2e'; ctx.fillRect(0, 0, W, H);
  // subtle side shading at underarms
  for (const sx of [W * 0.25, W * 0.75]) {
    const g = ctx.createLinearGradient(sx - 45, 0, sx + 45, 0);
    g.addColorStop(0, 'rgba(160,28,28,0)'); g.addColorStop(0.5, 'rgba(140,22,24,0.34)'); g.addColorStop(1, 'rgba(160,28,28,0)');
    ctx.fillStyle = g; ctx.fillRect(sx - 45, 0, 90, H);
  }
  // bottom hem (gold trim)
  ctx.fillStyle = '#7e171b'; ctx.fillRect(0, H - 34, W, 34);
  ctx.fillStyle = '#f6b93b'; ctx.fillRect(0, H - 31, W, 20);
  ctx.fillStyle = '#ffe08a'; ctx.fillRect(0, H - 29, W, 5);
  // top shoulder trim
  ctx.fillStyle = '#b32322'; ctx.fillRect(0, 0, W, 10);
  // back emblems (split across seam x=0 / x=W)
  for (const bx of [0, W]) {
    drawPawCrest(ctx, bx, 200, 82);
    drawKawung(ctx, bx + 120, 128, 26, '#8a1a1c', '#f6b93b');
    drawKawung(ctx, bx - 120, 128, 26, '#8a1a1c', '#f6b93b');
    drawKawung(ctx, bx + 130, 310, 24, '#8a1a1c', '#f6b93b');
    drawKawung(ctx, bx - 130, 310, 24, '#8a1a1c', '#f6b93b');
  }
  // back lower dark band
  ctx.fillStyle = 'rgba(126,23,27,0.45)';
  ctx.fillRect(0, 372, 190, 28); ctx.fillRect(W - 190, 372, 190, 28);

  // batik kawung + gold dots on the vest front
  drawKawung(ctx, cx - 130, 286, 30, '#8a1a1c', '#f6b93b');
  drawKawung(ctx, cx - 150, 360, 27, '#8a1a1c', '#f6b93b');
  drawKawung(ctx, cx - 126, 426, 25, '#8a1a1c', '#f6b93b');
  drawKawung(ctx, cx + 130, 286, 30, '#8a1a1c', '#f6b93b');
  drawKawung(ctx, cx + 150, 360, 27, '#8a1a1c', '#f6b93b');
  drawKawung(ctx, cx + 126, 426, 25, '#8a1a1c', '#f6b93b');
  ctx.fillStyle = '#f6b93b';
  for (const [dx, dy, r] of [[-64, 320, 6], [-78, 392, 6], [-58, 448, 5], [64, 320, 6], [78, 392, 6], [58, 448, 5], [-100, 232, 5], [100, 232, 5], [-200, 430, 5], [200, 430, 5]]) {
    ctx.beginPath(); ctx.arc(cx + dx, dy, r, 0, TAU); ctx.fill();
  }
  // garment side panel seams
  ctx.strokeStyle = 'rgba(126,23,27,0.55)'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(cx - 228, 20); ctx.quadraticCurveTo(cx - 244, 260, cx - 214, 470); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + 228, 20); ctx.quadraticCurveTo(cx + 244, 260, cx + 214, 470); ctx.stroke();

  // open V chest (tan skin with pecs & white tiger paint)
  const chest = () => {
    ctx.beginPath();
    ctx.moveTo(cx - 64, -12);
    ctx.quadraticCurveTo(cx - 62, 82, cx - 34, 168);
    ctx.quadraticCurveTo(cx - 15, 224, cx, 266);
    ctx.quadraticCurveTo(cx + 15, 224, cx + 34, 168);
    ctx.quadraticCurveTo(cx + 62, 82, cx + 64, -12);
    ctx.closePath();
  };
  ctx.save();
  chest(); ctx.fillStyle = '#d28d58'; ctx.fill();
  chest(); ctx.clip();
  // warm highlights
  ctx.fillStyle = 'rgba(238,176,118,0.36)';
  ctx.beginPath(); ctx.ellipse(cx - 24, 78, 20, 10, -0.25, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 24, 78, 20, 10, 0.25, 0, TAU); ctx.fill();
  // pec underline + abs groove
  ctx.strokeStyle = '#9c5a35'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - 62, 128); ctx.quadraticCurveTo(cx - 34, 158, cx - 8, 134); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + 62, 128); ctx.quadraticCurveTo(cx + 34, 158, cx + 8, 134); ctx.stroke();
  ctx.strokeStyle = 'rgba(126,66,36,0.75)'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(cx, 124); ctx.lineTo(cx, 258); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 22, 190); ctx.quadraticCurveTo(cx - 8, 198, cx, 190); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + 22, 190); ctx.quadraticCurveTo(cx + 8, 198, cx, 190); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 16, 224); ctx.quadraticCurveTo(cx - 6, 230, cx, 222); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + 16, 224); ctx.quadraticCurveTo(cx + 6, 230, cx, 222); ctx.stroke();
  // clean white tiger body-paint stripes on the chest (alternating chevrons)
  ctx.strokeStyle = '#f4ecdd'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const chevrons = [[13, 36, 27, 45, 38, 61, 11], [11, 67, 21, 76, 31, 91, 10], [9, 100, 17, 108, 24, 121, 8]];
  for (const [x0, y0, xc, yc, x1, y1, lw] of chevrons) {
    for (const side of [-1, 1]) {
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(cx + side * x0, y0);
      ctx.quadraticCurveTo(cx + side * xc, yc, cx + side * x1, y1);
      ctx.stroke();
    }
  }
  ctx.restore();
  chest(); ctx.lineWidth = 5; ctx.strokeStyle = '#7e171b'; ctx.stroke();

  // gold lapel trims framing the V
  for (const pass of [0, 1, 2]) {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * 82, -12);
      ctx.quadraticCurveTo(cx + side * 74, 92, cx + side * 42, 176);
      ctx.quadraticCurveTo(cx + side * 20, 232, cx + side * 2, 276);
      if (pass === 0) { ctx.strokeStyle = '#7e171b'; ctx.lineWidth = 34; }
      else if (pass === 1) { ctx.strokeStyle = '#f6b93b'; ctx.lineWidth = 24; }
      else { ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 6; ctx.translate(-side * 3, -2); }
      ctx.lineCap = 'round'; ctx.stroke();
      if (pass === 2) ctx.translate(side * 3, 2);
    }
  }
  // gold diamond clasp at the V point
  ctx.save(); ctx.translate(cx, 282); ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#f6b93b'; ctx.strokeStyle = '#7e171b'; ctx.lineWidth = 6;
  ctx.fillRect(-15, -15, 30, 30); ctx.strokeRect(-15, -15, 30, 30);
  ctx.fillStyle = '#e23b2e'; ctx.fillRect(-7, -7, 14, 14);
  ctx.restore();
  // centre closure seam + gold frog buttons
  ctx.strokeStyle = '#8f1c1c'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(cx, 298); ctx.lineTo(cx, H - 32); ctx.stroke();
  for (const by of [338, 392, 444]) {
    ctx.fillStyle = '#f6b93b'; ctx.strokeStyle = '#7e171b'; ctx.lineWidth = 4;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(cx + side * 26, by, 19, 8, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx + side * 8, by, 7, 0, TAU); ctx.fillStyle = '#ffe08a'; ctx.fill();
    }
  }
  // subtle cloth folds
  ctx.strokeStyle = 'rgba(126,23,27,0.35)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - 205, 130); ctx.quadraticCurveTo(cx - 185, 170, cx - 195, 215); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + 205, 130); ctx.quadraticCurveTo(cx + 185, 170, cx + 195, 215); ctx.stroke();
}

function paintHeadband(ctx, W, H) {
  ctx.fillStyle = '#e23b2e'; ctx.fillRect(0, 0, W, H);
  // deep crimson cloth shading near the edges
  ctx.fillStyle = 'rgba(150,26,26,0.38)'; ctx.fillRect(0, 13, W, 7); ctx.fillRect(0, H - 20, W, 7);
  // bold white tiger stripes clipped between the gold borders
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 12, W, H - 24); ctx.clip();
  const cells = 6, cw = W / cells;
  for (let i = 0; i < cells; i++) {
    const x = i * cw + cw * 0.52;
    // main fang-shaped white stripe
    ctx.beginPath();
    ctx.moveTo(x - 22, 2);
    ctx.quadraticCurveTo(x + 12, H * 0.44, x - 6, H - 2);
    ctx.quadraticCurveTo(x + 20, H * 0.52, x + 4, 2);
    ctx.closePath();
    ctx.fillStyle = '#f8f2e6'; ctx.fill();
    ctx.strokeStyle = '#7e171b'; ctx.lineWidth = 4; ctx.stroke();
    // two slim accent fangs
    ctx.beginPath();
    ctx.moveTo(x + 16, 6); ctx.quadraticCurveTo(x + 26, H * 0.45, x + 20, H - 8);
    ctx.quadraticCurveTo(x + 31, H * 0.5, x + 27, 6); ctx.closePath();
    ctx.fillStyle = '#f8f2e6'; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 36, 6); ctx.quadraticCurveTo(x - 26, H * 0.5, x - 32, H - 8);
    ctx.quadraticCurveTo(x - 22, H * 0.5, x - 26, 6); ctx.closePath();
    ctx.fillStyle = 'rgba(248,242,230,0.85)'; ctx.fill();
  }
  ctx.restore();
  // gold borders top/bottom + dark edge
  ctx.fillStyle = '#7e171b'; ctx.fillRect(0, 0, W, 5); ctx.fillRect(0, H - 5, W, 5);
  ctx.fillStyle = '#f6b93b'; ctx.fillRect(0, 5, W, 9); ctx.fillRect(0, H - 14, W, 9);
  ctx.fillStyle = '#ffe08a'; ctx.fillRect(0, 7, W, 3);
}

function paintSash(ctx, W, H) {
  ctx.fillStyle = '#c92e26'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#7e171b'; ctx.fillRect(0, 0, W, 5); ctx.fillRect(0, H - 5, W, 5);
  ctx.fillStyle = '#f6b93b'; ctx.fillRect(0, 6, W, 10); ctx.fillRect(0, H - 17, W, 10);
  ctx.fillStyle = '#ffe08a'; ctx.fillRect(0, 8, W, 3);
  // periodic gold diamonds & dark ticks
  for (let i = 0; i < 16; i++) {
    const x = (i + 0.5) * (W / 16);
    ctx.save(); ctx.translate(x, H * 0.52); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = i % 2 ? '#f6b93b' : '#ffe08a';
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();
    if (i % 2 === 0) {
      ctx.fillStyle = 'rgba(126,23,27,0.55)';
      ctx.fillRect(x, 26, 4, H - 52);
    }
  }
}

function paintPants(ctx, W, H) {
  ctx.fillStyle = '#f4ecdd'; ctx.fillRect(0, 0, W, H);
  // soft vertical folds
  for (const [x, w, a] of [[20, 14, 0.35], [72, 9, 0.25], [128, 10, 0.22], [188, 9, 0.25], [236, 14, 0.35]]) {
    const g = ctx.createLinearGradient(x - w, 0, x + w, 0);
    g.addColorStop(0, 'rgba(180,170,152,0)'); g.addColorStop(0.5, `rgba(176,166,148,${a})`); g.addColorStop(1, 'rgba(180,170,152,0)');
    ctx.fillStyle = g; ctx.fillRect(x - w, 0, w * 2, H);
  }
  // crimson tiger-flame marks (front is centre u=0.5 -> x = W/2)
  const flame = (fx, baseY, h, w, side) => {
    ctx.save(); ctx.translate(fx, baseY); ctx.scale(side, 1);
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, 0);
    ctx.quadraticCurveTo(-w * 0.72, -h * 0.34, -w * 0.20, -h * 0.62);
    ctx.quadraticCurveTo(-w * 0.34, -h * 0.82, w * 0.20, -h);
    ctx.quadraticCurveTo(w * 0.12, -h * 0.68, w * 0.50, -h * 0.42);
    ctx.quadraticCurveTo(w * 0.72, -h * 0.16, w * 0.5, 0);
    ctx.closePath();
    ctx.fillStyle = '#e23b2e'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#a92322'; ctx.stroke();
    ctx.restore();
  };
  // main crown of flames around the front of the thigh
  flame(78, 352, 150, 44, 1);
  flame(112, 384, 196, 54, 1);
  flame(148, 400, 224, 60, 1);
  flame(186, 366, 166, 46, -1);
  // lower embers / side slashes
  flame(96, 456, 86, 32, 1);
  flame(160, 466, 92, 30, -1);
  flame(34, 300, 104, 34, 1);
  flame(224, 306, 104, 34, -1);
  // hem shadow near knee
  const g = ctx.createLinearGradient(0, H - 46, 0, H);
  g.addColorStop(0, 'rgba(160,145,125,0)'); g.addColorStop(1, 'rgba(140,124,104,0.42)');
  ctx.fillStyle = g; ctx.fillRect(0, H - 46, W, 46);
}

function paintShin(ctx, W, H) {
  ctx.fillStyle = '#d6362a'; ctx.fillRect(0, 0, W, H);
  // diagonal wrap fabric creases
  ctx.strokeStyle = 'rgba(126,23,27,0.55)'; ctx.lineWidth = 9;
  for (let y = -40; y < H + 40; y += 86) {
    ctx.beginPath(); ctx.moveTo(-10, y + 26); ctx.lineTo(W + 10, y - 20); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,110,80,0.34)'; ctx.lineWidth = 5;
  for (let y = -10; y < H + 40; y += 86) {
    ctx.beginPath(); ctx.moveTo(-10, y + 30); ctx.lineTo(W + 10, y - 14); ctx.stroke();
  }
  // ivory + gold wrap bands
  const band = (y, h, fill, edge) => {
    ctx.fillStyle = edge; ctx.fillRect(0, y - 4, W, h + 8);
    ctx.fillStyle = fill; ctx.fillRect(0, y, W, h);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(0, y + 3, W, 4);
  };
  band(136, 34, '#f4ecdd', '#7e171b');
  band(248, 17, '#f6b93b', '#7e171b');
  band(366, 34, '#f4ecdd', '#7e171b');
  // vertical fold hint
  ctx.fillStyle = 'rgba(90,16,18,0.25)'; ctx.fillRect(W - 26, 0, 18, H);
}

function paintForearm(ctx, W, H) {
  ctx.fillStyle = '#f4ecdd'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(176,166,148,0.30)'; ctx.fillRect(0, 0, 14, H); ctx.fillRect(W - 14, 0, 14, H);
  // chevron tiger stripes wrapping around (front centre = x = W/2)
  const chevron = (yEdge, dip, thickness, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = thickness; ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(-6, yEdge + dip * 0.25);
    ctx.lineTo(W * 0.5, yEdge + dip);
    ctx.lineTo(W + 6, yEdge + dip * 0.25);
    ctx.stroke();
  };
  chevron(66, 44, 30, '#2b1c1a');
  chevron(176, 42, 30, '#2b1c1a');
  chevron(118, 40, 15, '#f6b93b');
  // thin ink edges to the stripes
  ctx.strokeStyle = 'rgba(23,15,13,0.5)'; ctx.lineWidth = 4;
  chevron(44, 44, 4, 'rgba(23,15,13,0.45)');
  chevron(154, 42, 4, 'rgba(23,15,13,0.45)');
  // little dark tabby ticks
  ctx.fillStyle = '#2b1c1a';
  for (const x of [44, 212]) {
    ctx.beginPath(); ctx.ellipse(x, 236, 15, 7, 0.35, 0, TAU); ctx.fill();
  }
}

function paintRibbon(ctx, W, H, kind) {
  ctx.clearRect(0, 0, W, H);
  const mx = 7, mt = 6, ink = 11;
  // ink hull painted into the texture (crisp outline on both sides)
  ctx.fillStyle = HEX_INK;
  ctx.beginPath();
  ctx.moveTo(mx, H + 2); ctx.lineTo(mx, mt + 10);
  ctx.quadraticCurveTo(mx, mt, mx + 10, mt);
  ctx.lineTo(W - mx - 10, mt); ctx.quadraticCurveTo(W - mx, mt, W - mx, mt + 10);
  ctx.lineTo(W - mx, H + 2); ctx.closePath(); ctx.fill();
  // coloured inner strip
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx + ink, mt + ink, W - 2 * (mx + ink), H);
  ctx.clip();
  const clawStripe = (y0, th, slant, curve, fill, edge) => {
    // tapered white-tiger fang stripe running across the cloth
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.quadraticCurveTo(W * 0.5, y0 + curve, W, y0 + slant);
    ctx.lineTo(W, y0 + slant + th * 0.55);
    ctx.quadraticCurveTo(W * 0.5, y0 + curve + th, 0, y0 + th);
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 4; ctx.stroke(); }
  };
  if (kind === 'tailRed') {
    ctx.fillStyle = '#e23b2e'; ctx.fillRect(0, 0, W, H);
    // broad white tiger stripes with tapered ends
    clawStripe(112, 34, 16, 14, '#f8f2e6', '#8f1c1c');
    clawStripe(224, 38, 18, -12, '#f8f2e6', '#8f1c1c');
    clawStripe(336, 34, 16, 12, '#f8f2e6', '#8f1c1c');
    // gold accent bands + hot crimson tip
    ctx.fillStyle = '#ff5b3f'; ctx.fillRect(0, 0, W, 60);
    ctx.fillStyle = '#ff8a5a'; ctx.fillRect(0, 0, W, 18);
    ctx.fillStyle = '#f6b93b'; ctx.fillRect(0, 62, W, 11);
    ctx.fillStyle = '#7e171b'; ctx.fillRect(0, 73, W, 5);
    ctx.fillStyle = '#f6b93b'; ctx.fillRect(0, 436, W, 14);
    ctx.fillStyle = '#7e171b'; ctx.fillRect(0, 450, W, 6);
  } else if (kind === 'tailRed2') {
    ctx.fillStyle = '#cf3228'; ctx.fillRect(0, 0, W, H);
    clawStripe(146, 36, -18, -12, '#f8f2e6', '#7e171b');
    clawStripe(266, 36, -16, 10, '#f8f2e6', '#7e171b');
    clawStripe(382, 34, -18, -10, '#f8f2e6', '#7e171b');
    ctx.fillStyle = '#ff5b3f'; ctx.fillRect(0, 0, W, 52);
    ctx.fillStyle = '#ff8a5a'; ctx.fillRect(0, 0, W, 15);
    ctx.fillStyle = '#f6b93b'; ctx.fillRect(0, 54, W, 12);
    ctx.fillStyle = '#f6b93b'; ctx.fillRect(0, 448, W, 12);
  } else {
    // tiger tail: ivory cloth, charcoal tiger stripes, crimson tip
    ctx.fillStyle = '#f4ecdd'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(190,178,158,0.35)'; ctx.fillRect(0, 430, W, H - 430);
    // crimson tip
    ctx.fillStyle = '#e23b2e'; ctx.fillRect(0, 0, W, 112);
    ctx.fillStyle = '#ff6b4a'; ctx.fillRect(0, 0, W, 24);
    ctx.fillStyle = '#f6b93b'; ctx.fillRect(0, 112, W, 10);
    // charcoal stripes: tapered, wavy, tapering toward ribbon edges
    for (const [y0, th, curve, insetL, insetR] of [[168, 26, 13, 0, 3], [248, 28, -11, 3, 0], [324, 26, 11, 0, 2], [396, 25, -10, 2, 0]]) {
      ctx.beginPath();
      ctx.moveTo(insetL, y0 + 3);
      ctx.quadraticCurveTo(W * 0.5, y0 + curve, W - insetR, y0 + 3);
      ctx.lineTo(W - insetR, y0 + 3 + th * 0.55);
      ctx.quadraticCurveTo(W * 0.5, y0 + curve + th * 1.25, insetL, y0 + 3 + th);
      ctx.closePath();
      ctx.fillStyle = '#2b1c1a'; ctx.fill();
    }
    // gold tie band at root
    ctx.fillStyle = '#7e171b'; ctx.fillRect(0, 470, W, 42);
    ctx.fillStyle = '#f6b93b'; ctx.fillRect(0, 476, W, 25);
    ctx.fillStyle = '#ffe08a'; ctx.fillRect(0, 480, W, 6);
  }
  ctx.restore();
}

function paintBurst(ctx, W, H) {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  // soft inner blaze
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, W * 0.42);
  g.addColorStop(0, 'rgba(255,236,190,0.78)');
  g.addColorStop(0.20, 'rgba(255,196,86,0.42)');
  g.addColorStop(0.52, 'rgba(255,140,44,0.15)');
  g.addColorStop(1, 'rgba(255,100,20,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, W * 0.42, 0, TAU); ctx.fill();
  // radiating tiger-fire lances (thin, sharp, alternating lengths)
  const rays = 16;
  for (let i = 0; i < rays; i++) {
    const ang = (i / rays) * TAU + 0.10;
    const kind = i % 3;
    const len = kind === 0 ? W * 0.47 : kind === 1 ? W * 0.32 : W * 0.395;
    const half = W * (kind === 0 ? 0.036 : 0.023);
    const r0 = W * 0.105;
    ctx.save();
    ctx.rotate(ang);
    const lg = ctx.createLinearGradient(r0, 0, len, 0);
    lg.addColorStop(0, 'rgba(255,230,168,0.78)');
    lg.addColorStop(0.45, 'rgba(255,184,72,0.48)');
    lg.addColorStop(1, 'rgba(255,120,36,0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(r0, -half * 0.45);
    ctx.lineTo(len * 0.70, -half);
    ctx.lineTo(len, 0);
    ctx.lineTo(len * 0.70, half);
    ctx.lineTo(r0, half * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // thin outer halo
  ctx.strokeStyle = 'rgba(255,206,104,0.28)'; ctx.lineWidth = W * 0.007;
  ctx.beginPath(); ctx.arc(0, 0, W * 0.372, 0, TAU); ctx.stroke();
  ctx.restore();
}

function paintEye(ctx, W, H, mirror) {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); }
  // sclera almond with fierce slanted upper lid (outer = +X)
  const eyePath = () => {
    ctx.beginPath();
    ctx.moveTo(26, 122);
    ctx.quadraticCurveTo(118, 44, 230, 48);
    ctx.quadraticCurveTo(220, 104, 190, 136);
    ctx.quadraticCurveTo(112, 168, 26, 122);
    ctx.closePath();
  };
  eyePath(); ctx.fillStyle = '#fff8ec'; ctx.fill();
  ctx.save(); eyePath(); ctx.clip();
  // iris
  const g = ctx.createRadialGradient(136, 96, 6, 134, 106, 52);
  g.addColorStop(0, '#ffd35e'); g.addColorStop(0.55, '#f5a623'); g.addColorStop(1, '#b85e0f');
  ctx.beginPath(); ctx.ellipse(136, 108, 44, 50, 0, 0, TAU); ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 9; ctx.strokeStyle = '#5b2a0c'; ctx.stroke();
  // pupil
  ctx.beginPath(); ctx.ellipse(138, 108, 19, 30, 0, 0, TAU); ctx.fillStyle = '#160c09'; ctx.fill();
  // highlights
  ctx.beginPath(); ctx.arc(154, 88, 12, 0, TAU); ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.beginPath(); ctx.arc(120, 126, 5.5, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
  // upper lid shadow
  ctx.beginPath(); ctx.moveTo(0, 30); ctx.lineTo(W, 26); ctx.lineTo(W, 66); ctx.lineTo(0, 86); ctx.closePath();
  ctx.fillStyle = 'rgba(42,18,10,0.24)'; ctx.fill();
  ctx.restore();
  // ink outline with heavy upper lash + outer wing
  eyePath(); ctx.lineWidth = 15; ctx.strokeStyle = HEX_INK; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(22, 120); ctx.quadraticCurveTo(118, 40, 234, 44); ctx.lineTo(250, 22);
  ctx.lineWidth = 24; ctx.lineCap = 'round'; ctx.strokeStyle = HEX_INK; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(38, 130); ctx.quadraticCurveTo(112, 156, 188, 134);
  ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(26,14,10,0.85)'; ctx.stroke();
  ctx.restore();
}

/* ================================================================== */
/*  GEOMETRY HELPERS                                                  */
/* ================================================================== */
function latheGeo(profile, segments = 12, zScale = 1) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.rotateY(Math.PI); // seam u=0 at the back, front centred at u=0.5
  if (zScale !== 1) geo.scale(1, 1, zScale);
  return geo;
}
function centered(geo) {
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  const cx = (b.min.x + b.max.x) * 0.5, cy = (b.min.y + b.max.y) * 0.5, cz = (b.min.z + b.max.z) * 0.5;
  geo.translate(-cx, -cy, -cz);
  return { x: cx, y: cy, z: cz };
}
function addHairSpike(list, r, h, root, dir, seg = 6) {
  const g = new THREE.ConeGeometry(r, h, seg);
  const d = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  g.applyQuaternion(q);
  const sink = 0.8;
  g.translate(root[0] + d.x * (h * 0.5 - sink), root[1] + d.y * (h * 0.5 - sink), root[2] + d.z * (h * 0.5 - sink));
  list.push(g);
}

function makeBladeGeo() {
  const shape = (L, rootW, curve) => {
    const s = new THREE.Shape();
    // shape X = along blade (0..L), shape Y = blade width (mapped to +Z curve direction)
    s.moveTo(0, -rootW * 0.5);
    s.quadraticCurveTo(L * 0.38, -rootW * 0.44, L * 0.72, curve * 0.28);
    s.quadraticCurveTo(L * 0.94, curve * 0.68, L, curve);
    s.quadraticCurveTo(L * 0.80, curve * 0.52, L * 0.42, rootW * 0.32);
    s.quadraticCurveTo(L * 0.16, rootW * 0.48, 0, rootW * 0.5);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: true, bevelThickness: 0.4, bevelSize: 0.34, bevelSegments: 1, steps: 1, curveSegments: 14 });
    // (s, w, e) -> (-e, -s, w): thickness X, length -Y, curve +Z
    g.rotateX(Math.PI / 2);
    g.rotateZ(-Math.PI / 2);
    g.translate(1.5 * 0.5, 0, 0);
    return g;
  };
  const cfg = [
    { x: -2.62, L: 16.4, w: 3.45, curve: 6.4, splay: -0.06 },
    { x: 0, L: 17.8, w: 3.8, curve: 7.1, splay: 0.0 },
    { x: 2.62, L: 16.4, w: 3.45, curve: 6.4, splay: 0.06 },
  ];
  const parts = [];
  for (const c of cfg) {
    const g = shape(c.L, c.w, c.curve);
    g.rotateZ(c.splay);
    g.translate(c.x, 0, 0);
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/* ================================================================== */
/*  RIBBON CLOTH                                                     */
/* ================================================================== */
const RIBBON_N = 8;
function createRibbon(texture, length, baseWidth, profile, anchor, spreadX, phase0, opts = {}) {
  const n = RIBBON_N, rows = n + 1;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(rows * 2 * 3);
  const nor = new Float32Array(rows * 2 * 3);
  const uv = new Float32Array(rows * 2 * 2);
  const idx = [];
  for (let i = 0; i < rows; i++) {
    const v = i / n;
    uv[(i * 2) * 2] = 0; uv[(i * 2) * 2 + 1] = v;
    uv[(i * 2 + 1) * 2] = 1; uv[(i * 2 + 1) * 2 + 1] = v;
    if (i < n) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const mat = toonMat(0xffffff, { map: texture, transparent: true, alphaTest: 0.38, side: THREE.DoubleSide });
  mat.emissive = new THREE.Color(0x000000);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  const ribbon = {
    mesh, geo, pos, nor, rows, n,
    len: length, baseW: baseWidth, profile, anchor, spreadX,
    ang: opts.startAng !== undefined ? opts.startAng : 0.95,
    amp: 2.0, speed: 5.2, phase: phase0,
    angleOffset: opts.angleOffset || 0,
    bend: opts.bend || 0.0,
    roll: opts.roll || 0.42,
    phaseOffset: opts.phaseOffset || 0,
  };
  updateRibbonGeometry(ribbon);
  return ribbon;
}

function updateRibbonGeometry(rb) {
  const { n, rows, len, baseW, profile, anchor, spreadX, ang, amp, phase, phaseOffset, angleOffset, roll } = rb;
  const pos = rb.pos, nor = rb.nor;
  for (let i = 0; i < rows; i++) {
    const t = i / n;
    const a = ang + angleOffset + rb.bend * t;
    const sa = Math.sin(a), ca = Math.cos(a);
    const wave = amp * t;
    const x = anchor[0] + spreadX * t + Math.sin(phase * 0.82 - t * 2.6 + phaseOffset) * wave;
    const y = anchor[1] - sa * len * t + Math.sin(phase * 1.18 - t * 3.3 + phaseOffset * 1.4) * wave * 0.42 - Math.cos(a) * 0.0;
    const z = anchor[2] - ca * len * t;
    const half = baseW * profile[i] * 0.5;
    const tw = Math.sin(phase * 0.62 - t * 2.25 + phaseOffset * 0.7) * roll * t;
    const ct = Math.cos(tw), st = Math.sin(tw);
    // width axis = ct * X + st * B, where B = (0, ca, -sa) is perpendicular to tangent
    const wx = ct, wy = st * ca, wz = -st * sa;
    // normal = widthAxis x tangent (tangent ~ (0,-sa,-ca)) -> approx ct*B - st*X
    const nx = -st, ny = ct * ca, nz = -ct * sa;
    const o = i * 6;
    pos[o] = x - wx * half; pos[o + 1] = y - wy * half; pos[o + 2] = z - wz * half;
    pos[o + 3] = x + wx * half; pos[o + 4] = y + wy * half; pos[o + 5] = z + wz * half;
    nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz;
    nor[o + 3] = nx; nor[o + 4] = ny; nor[o + 5] = nz;
  }
  rb.geo.attributes.position.needsUpdate = true;
  rb.geo.attributes.normal.needsUpdate = true;
}

/* ================================================================== */
/*  MAIN FACTORY                                                      */
/* ================================================================== */
export function createLodaya3D() {
  const group = new THREE.Group();
  group.name = 'lodaya3d';

  /* ---------- textures ---------- */
  const texTorso = canvasTexture(1024, 512, paintTorso, { anisotropy: 4 });
  const texBand = canvasTexture(512, 96, paintHeadband, { anisotropy: 4 });
  texBand.wrapS = THREE.RepeatWrapping;
  const texSash = canvasTexture(512, 96, paintSash, { anisotropy: 4 });
  texSash.wrapS = THREE.RepeatWrapping;
  const texPants = canvasTexture(256, 512, paintPants, { anisotropy: 4 });
  const texShin = canvasTexture(256, 512, paintShin, { anisotropy: 4 });
  const texForearm = canvasTexture(256, 256, paintForearm, { anisotropy: 4 });
  const texTailA = canvasTexture(128, 512, (c, w, h) => paintRibbon(c, w, h, 'tailRed'), { anisotropy: 4 });
  const texTailB = canvasTexture(128, 512, (c, w, h) => paintRibbon(c, w, h, 'tailRed2'), { anisotropy: 4 });
  const texTigerTail = canvasTexture(160, 512, (c, w, h) => paintRibbon(c, w, h, 'tigerTail'), { anisotropy: 4 });
  const texEyeL = canvasTexture(256, 200, (c, w, h) => paintEye(c, w, h, false), { anisotropy: 4 });
  const texEyeR = canvasTexture(256, 200, (c, w, h) => paintEye(c, w, h, true), { anisotropy: 4 });
  const texBurst = canvasTexture(512, 512, paintBurst, { anisotropy: 2 });
  const textures = [texTorso, texBand, texSash, texPants, texShin, texForearm, texTailA, texTailB, texTigerTail, texEyeL, texEyeR, texBurst];

  /* ---------- materials ---------- */
  const M = {
    skin: toonMat(COL.skin),
    skinLo: toonMat(COL.skinLo),
    hair: toonMat(0x2b1d19, { emissive: 0x0b0605, emissiveIntensity: 0.25 }),
    brow: basicMat(0x1a0f0d),
    ink: basicMat(INK),
    teeth: toonMat(COL.teeth, { emissive: 0x3a3128, emissiveIntensity: 0.12 }),
    red: toonMat(COL.red),
    redDeep: toonMat(COL.redDeep),
    gold: toonMat(COL.gold, { emissive: 0x3a2405, emissiveIntensity: 0.22 }),
    goldHi: toonMat(COL.goldHi, { emissive: 0x5a3c0c, emissiveIntensity: 0.25 }),
    goldLo: toonMat(COL.goldLo),
    ivory: toonMat(COL.ivory),
    steel: toonMat(0xb9ccd9, { emissive: 0xff8a1e, emissiveIntensity: 0.0 }),
    ivoryShade: toonMat(0xe7dccb),
    headRed: toonMat(COL.red, { emissive: 0x4a0d08, emissiveIntensity: 0.20 }),
    hairRed: toonMat(COL.hairRed, { emissive: 0x8a170c, emissiveIntensity: 0.32 }),
    torso: toonMat(0xffffff, { map: texTorso }),
    band: toonMat(0xffffff, { map: texBand }),
    sash: toonMat(0xffffff, { map: texSash }),
    pants: toonMat(0xffffff, { map: texPants }),
    shin: toonMat(0xffffff, { map: texShin }),
    forearm: toonMat(0xffffff, { map: texForearm }),
    eyeL: basicMat(0xffffff, { map: texEyeL, transparent: true, alphaTest: 0.08, side: THREE.FrontSide }),
    eyeR: basicMat(0xffffff, { map: texEyeR, transparent: true, alphaTest: 0.08, side: THREE.FrontSide }),
  };
  M.eyeL.depthWrite = false; M.eyeR.depthWrite = false;
  for (const k of ['brow', 'ink']) M[k].fog = false;

  /* ---------- shared geometries ---------- */
  const clawGeo = makeBladeGeo();
  const clawCenter = centered(clawGeo); // centre for clean inverted-hull expansion
  const sharedGeos = [clawGeo];

  const geoTorso = (() => {
    const g = new THREE.CylinderGeometry(14.8, 10.4, 31, 24, 12, false, Math.PI, TAU);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x0 = p.getX(i), y0 = p.getY(i), z0 = p.getZ(i);
      const t = clamp((y0 + 15.5) / 31, 0, 1);
      const wm = t < 0.80 ? lerp(0.90, 1.20, sm(t / 0.80)) : lerp(1.20, 0.78, sm((t - 0.80) / 0.20));
      const dm = t < 0.72 ? lerp(0.94, 1.16, sm(t / 0.72)) : lerp(1.16, 0.82, sm((t - 0.72) / 0.28));
      let x = x0 * wm, z = z0 * 0.64 * dm;
      if (z > 0) z += 1.15 * Math.exp(-Math.pow((t - 0.76) / 0.14, 2)) * Math.exp(-Math.pow(x / 9.5, 2));
      else z -= 0.9 * Math.exp(-Math.pow((t - 0.70) / 0.20, 2)) * Math.exp(-Math.pow(x / 10.5, 2));
      p.setXYZ(i, x, y0, z);
    }
    g.computeVertexNormals();
    return g;
  })();
  sharedGeos.push(geoTorso);

  /* ---------- shadow ---------- */
  const shadow = blobShadow(34, 15, 0.34, 1.05);
  shadow.name = 'lodaya_blobShadow';
  group.add(shadow);

  /* ---------- rig root (motion) ---------- */
  const motion = new THREE.Group();
  motion.name = 'motion';
  group.add(motion);

  const hips = new THREE.Group();
  hips.position.set(0, 47, 0);
  motion.add(hips);

  /* ---------- pelvis ---------- */
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), M.ivoryShade);
  pelvis.scale.set(10.6, 5.1, 7.0);
  pelvis.position.set(0, -1.3, 0);
  hips.add(pelvis);

  /* ---------- torso ---------- */
  const torso = new THREE.Group();
  torso.name = 'j:torso';
  torso.position.set(0, 3, 0);
  hips.add(torso);

  const torsoMesh = new THREE.Mesh(geoTorso, M.torso);
  torsoMesh.position.y = 15.5;
  torsoMesh.userData.sharedGeometry = true;
  addOutline(torsoMesh, [1.05, 1.038, 1.085]);
  torso.add(torsoMesh);

  // mandarin collar (gold torus)
  const collar = new THREE.Mesh(new THREE.TorusGeometry(5.9, 1.35, 6, 20), M.gold);
  collar.rotation.x = Math.PI / 2;
  collar.scale.set(1.0, 0.92, 1.0);
  collar.position.set(0, 30.65, 0.1);
  torso.add(collar);

  // waist sash
  const sashGeo = new THREE.CylinderGeometry(11.4, 12.05, 5.1, 24, 1, false, Math.PI, TAU);
  sashGeo.scale(1, 1, 0.70);
  sharedGeos.push(sashGeo);
  const sash = new THREE.Mesh(sashGeo, M.sash);
  sash.position.set(0, 0.55, 0);
  addOutline(sash, [1.052, 1.115, 1.085]);
  torso.add(sash);

  // gold buckle + crimson gem
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(8.4, 6.2, 2.3), M.gold);
  buckle.position.set(0, 0.55, 7.85);
  torso.add(buckle);
  const buckleEdge = new THREE.Mesh(new THREE.BoxGeometry(6.8, 4.8, 0.7), M.goldHi);
  buckleEdge.position.set(0, 0.55, 9.0);
  torso.add(buckleEdge);
  const buckleGem = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), M.redDeep);
  buckleGem.scale.set(1.7, 2.2, 0.8);
  buckleGem.position.set(0, 0.55, 9.55);
  torso.add(buckleGem);

  // neck
  const neckGeo = new THREE.CylinderGeometry(4.4, 5.1, 7.4, 14);
  const neck = new THREE.Mesh(neckGeo, M.skin);
  neck.position.set(0, 33.6, 0.15);
  addOutline(neck, 1.055);
  torso.add(neck);

  /* ---------- legs ---------- */
  const thighProfile = [
    [0.01, -21.2], [3.2, -21.0], [4.5, -19.8], [5.15, -16.5], [5.95, -11.5], [6.2, -7.0],
    [5.9, -2.5], [5.05, 0.6], [2.8, 1.2], [0.01, 1.2],
  ];
  const thighGeo = latheGeo(thighProfile, 14, 0.90);
  const thighCenter = centered(thighGeo);
  sharedGeos.push(thighGeo);

  const shinProfile = [
    [0.01, -19.4], [3.0, -19.2], [3.7, -17.8], [3.8, -13.0], [4.05, -8.0],
    [4.45, -3.2], [4.25, 0.2], [2.8, 1.2], [0.01, 1.2],
  ];
  const shinGeo = latheGeo(shinProfile, 12, 0.94);
  const shinCenter = centered(shinGeo);
  sharedGeos.push(shinGeo);

  const footGeo = new THREE.CapsuleGeometry(4.1, 5.2, 4, 10);
  footGeo.rotateX(Math.PI / 2);
  footGeo.scale(1.0, 0.60, 1.0);
  sharedGeos.push(footGeo);

  function buildLeg(side) {
    // side: -1 = R (-X), +1 = L (+X)
    const leg = new THREE.Group();
    leg.name = side < 0 ? 'j:legR' : 'j:legL';
    leg.position.set(side * 8.9, -0.4, 0);
    hips.add(leg);

    const thigh = new THREE.Mesh(thighGeo, M.pants);
    thigh.position.set(thighCenter.x, -10.2, thighCenter.z);
    thigh.userData.sharedGeometry = true;
    addOutline(thigh, 1.056);
    leg.add(thigh);

    const knee = new THREE.Group();
    knee.name = side < 0 ? 'j:kneeR' : 'j:kneeL';
    knee.position.set(0, -20.6, 0);
    leg.add(knee);

    const shin = new THREE.Mesh(shinGeo, M.shin);
    shin.position.set(shinCenter.x, -9.2, shinCenter.z);
    shin.userData.sharedGeometry = true;
    addOutline(shin, 1.062);
    knee.add(shin);

    const foot = new THREE.Group();
    foot.name = side < 0 ? 'j:footR' : 'j:footL';
    foot.position.set(0, -19.0, 0);
    knee.add(foot);

    const shoe = new THREE.Mesh(footGeo, M.red);
    shoe.position.set(0, -4.25, 3.75);
    shoe.scale.set(1.08, 1.12, 1.10);
    shoe.userData.sharedGeometry = true;
    addOutline(shoe, 1.072);
    foot.add(shoe);

    const strap = new THREE.Mesh(new THREE.BoxGeometry(8.9, 1.9, 2.7), M.gold);
    strap.position.set(0, -2.65, 2.9);
    foot.add(strap);
    const strap2 = new THREE.Mesh(new THREE.BoxGeometry(8.7, 1.3, 1.7), M.goldHi);
    strap2.position.set(0, -2.35, 5.5);
    foot.add(strap2);

    return { leg, knee, foot };
  }
  const legR = buildLeg(-1);
  const legL = buildLeg(1);

  /* ---------- arms + gauntlets ---------- */
  const upperArmProfile = [
    [0.01, -16.0], [3.5, -15.8], [4.1, -14.2], [4.95, -10.5], [5.1, -7.2],
    [4.8, -3.0], [4.9, 0.4], [3.2, 1.1], [0.01, 1.1],
  ];
  const upperArmGeo = latheGeo(upperArmProfile, 12, 0.95);
  const upperArmCenter = centered(upperArmGeo);
  sharedGeos.push(upperArmGeo);

  const forearmProfile = [
    [0.01, -14.9], [3.0, -14.7], [3.7, -12.8], [4.35, -8.0], [4.6, -4.2],
    [4.55, -1.0], [3.6, 0.6], [0.01, 0.7],
  ];
  const forearmGeo = latheGeo(forearmProfile, 14, 0.96);
  const forearmCenter = centered(forearmGeo);
  sharedGeos.push(forearmGeo);

  const shoulderGeo = new THREE.SphereGeometry(6.05, 16, 12);
  sharedGeos.push(shoulderGeo);

  const gauntletGeo = new THREE.CylinderGeometry(4.85, 5.3, 8.7, 8, 1, false);
  gauntletGeo.rotateY(Math.PI / 8);
  gauntletGeo.scale(1.0, 1.0, 0.98);
  sharedGeos.push(gauntletGeo);

  const knuckleGeo = new THREE.BoxGeometry(9.4, 2.8, 3.1);
  const gemGeo = new THREE.OctahedronGeometry(1, 0);
  sharedGeos.push(knuckleGeo, gemGeo);

  const BLADE_ROOT_Y = -6.45, BLADE_ROOT_Z = 1.15;
  const sprites = [];

  function buildArm(side) {
    // side: -1 = R (-X), +1 = L (+X)
    const arm = new THREE.Group();
    arm.name = side < 0 ? 'j:armR' : 'j:armL';
    arm.position.set(side * 17.8, 26.2, 0.3);
    torso.add(arm);

    const shoulder = new THREE.Mesh(shoulderGeo, M.skin);
    shoulder.position.set(side * 0.45, 0.15, 0);
    shoulder.scale.set(1.08, 0.97, 1.0);
    shoulder.userData.sharedGeometry = true;
    addOutline(shoulder, 1.05);
    arm.add(shoulder);

    const upper = new THREE.Mesh(upperArmGeo, M.skin);
    upper.position.set(upperArmCenter.x, -7.55, upperArmCenter.z);
    upper.userData.sharedGeometry = true;
    addOutline(upper, 1.06);
    arm.add(upper);

    const elbow = new THREE.Group();
    elbow.name = side < 0 ? 'j:elbowR' : 'j:elbowL';
    elbow.position.set(0, -15.5, 0);
    arm.add(elbow);

    const fore = new THREE.Mesh(forearmGeo, M.forearm);
    fore.position.set(forearmCenter.x, -7.05, forearmCenter.z);
    fore.userData.sharedGeometry = true;
    addOutline(fore, 1.06);
    elbow.add(fore);

    const hand = new THREE.Group();
    hand.name = side < 0 ? 'j:handR' : 'j:handL';
    hand.position.set(0, -14.5, 0);
    elbow.add(hand);

    // gold gauntlet cuff
    const gauntlet = new THREE.Mesh(gauntletGeo, M.gold);
    gauntlet.position.set(0, -4.25, 0.2);
    gauntlet.userData.sharedGeometry = true;
    addOutline(gauntlet, 1.062);
    hand.add(gauntlet);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(4.95, 0.95, 6, 18), M.goldHi);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, -0.45, 0.2);
    hand.add(cuff);

    // gold band across the gauntlet face (tiger-forged plate)
    const plate = new THREE.Mesh(new THREE.BoxGeometry(8.9, 1.5, 1.5), M.goldHi);
    plate.position.set(0, 0.9, 0.2);
    hand.add(plate);

    // steel knuckle guard
    const knuckle = new THREE.Mesh(knuckleGeo, M.steel);
    knuckle.position.set(0, -5.85, 2.65);
    knuckle.rotation.x = 0.30;
    knuckle.userData.sharedGeometry = true;
    hand.add(knuckle);

    // crimson gem on the gauntlet face
    const gem = new THREE.Mesh(gemGeo, M.redDeep);
    gem.scale.set(1.5, 2.1, 0.95);
    gem.position.set(0, -2.55, 4.75);
    gem.userData.sharedGeometry = true;
    hand.add(gem);

    // three curved tiger-claw blades (shared merged geometry)
    const bladeMesh = new THREE.Mesh(clawGeo, M.steel);
    bladeMesh.name = 'lodaya_blade';
    bladeMesh.position.set(clawCenter.x, BLADE_ROOT_Y + clawCenter.y, BLADE_ROOT_Z + clawCenter.z);
    bladeMesh.userData.sharedGeometry = true;
    addOutline(bladeMesh, 1.062);
    hand.add(bladeMesh);

    // gold aura sprite around the claws (invisible until attack/ult)
    const aura = glowSprite(0xffb633, 20, 0.0);
    aura.position.set(0, -14.2, 3.8);
    aura.material.depthTest = false;
    aura.renderOrder = 20;
    aura.visible = false;
    hand.add(aura);
    sprites.push({ sprite: aura, cur: 0, target: 0, kind: 'claw' });

    return { arm, elbow, hand };
  }
  const armR = buildArm(-1);
  const armL = buildArm(1);

  /* ---------- body aura sprites (behind torso) ---------- */
  const bodyAura = glowSprite(COL.auraHot, 96, 0.0);
  bodyAura.position.set(0, 62, -16);
  bodyAura.material.depthTest = true;
  bodyAura.material.opacity = 0;
  bodyAura.visible = false;
  bodyAura.renderOrder = 1;
  motion.add(bodyAura);
  sprites.push({ sprite: bodyAura, cur: 0, target: 0, kind: 'body' });

  const burstMat = new THREE.SpriteMaterial({
    map: texBurst, color: 0xffc247, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
  });
  const burstAura = new THREE.Sprite(burstMat);
  burstAura.position.set(0, 63, -22);
  burstAura.scale.set(160, 160, 1);
  burstAura.renderOrder = 2;
  burstAura.visible = false;
  motion.add(burstAura);
  sprites.push({ sprite: burstAura, cur: 0, target: 0, kind: 'burst' });

  /* ---------- head ---------- */
  const head = new THREE.Group();
  head.name = 'j:head';
  head.position.set(0, 36.6, 0.4);
  torso.add(head);

  const face = new THREE.Group();
  face.name = 'j:face';
  face.position.set(0, 10.4, 0.4);
  head.add(face);

  // skull
  const headGeo = new THREE.SphereGeometry(12.2, 22, 16);
  headGeo.scale(0.97, 1.0, 0.92);
  sharedGeos.push(headGeo);
  const skull = new THREE.Mesh(headGeo, M.skin);
  addOutline(skull, 1.042);
  face.add(skull);

  // ears (merged, no outline)
  const earParts = [];
  for (const s of [-1, 1]) {
    const e = new THREE.SphereGeometry(2.5, 10, 8);
    e.scale(0.58, 1.02, 0.78);
    e.translate(s * 11.35, -0.1, -0.4);
    earParts.push(e);
  }
  const earGeo = mergeGeometries(earParts, false);
  earParts.forEach((g) => g.dispose());
  sharedGeos.push(earGeo);
  face.add(new THREE.Mesh(earGeo, M.skin));

  // wild spiky mane + hair cap, merged into one geometry
  const hairParts = [];
  {
    const cap = new THREE.SphereGeometry(12.5, 18, 14);
    cap.scale(1.0, 1.0, 0.88);
    cap.translate(0, 3.0, -1.65);
    hairParts.push(cap);
    // nape coverage so the back of the skull is fully haired
    const nape = new THREE.SphereGeometry(10.7, 16, 12);
    nape.scale(1.0, 1.0, 0.82);
    nape.translate(0, -1.5, -3.4);
    hairParts.push(nape);
    // crown spikes
    addHairSpike(hairParts, 3.4, 10.2, [0.6, 10.5, -1.2], [0.15, 1, 0.08]);
    addHairSpike(hairParts, 3.1, 10.4, [4.3, 10.3, -1.6], [0.62, 1, 0.02]);
    addHairSpike(hairParts, 3.0, 10.2, [-4.3, 10.3, -1.8], [-0.66, 1, -0.05]);
    addHairSpike(hairParts, 2.8, 9.4, [1.8, 10.5, 3.2], [0.25, 1, 0.52]);
    // front forelock rising above the band
    addHairSpike(hairParts, 2.6, 9.0, [0.9, 8.8, 8.2], [0.12, 1, 0.52]);
    addHairSpike(hairParts, 2.5, 8.8, [4.5, 8.8, 7.1], [0.58, 0.96, 0.38]);
    addHairSpike(hairParts, 2.5, 8.6, [-3.2, 8.8, 7.6], [-0.42, 1, 0.44]);
    addHairSpike(hairParts, 2.3, 8.0, [-6.6, 7.8, 5.5], [-0.85, 0.72, 0.28]);
    addHairSpike(hairParts, 2.2, 7.6, [6.8, 7.8, 5.1], [0.85, 0.72, 0.22]);
    // huge back mane
    addHairSpike(hairParts, 3.3, 11.2, [0.6, 9.6, -5.8], [0.10, 0.82, -1]);
    addHairSpike(hairParts, 3.0, 10.6, [5.4, 8.8, -5.8], [0.55, 0.62, -1]);
    addHairSpike(hairParts, 3.0, 10.4, [-5.2, 8.8, -6.0], [-0.58, 0.60, -1]);
    addHairSpike(hairParts, 3.0, 10.4, [0.2, 6.2, -9.4], [0.02, 0.18, -1]);
    addHairSpike(hairParts, 2.8, 9.8, [5.6, 4.6, -8.6], [0.68, -0.12, -1]);
    addHairSpike(hairParts, 2.8, 9.6, [-5.6, 4.6, -8.8], [-0.68, -0.10, -1]);
    addHairSpike(hairParts, 2.9, 9.2, [0.4, 2.0, -10.0], [0.08, -0.62, -1]);
    addHairSpike(hairParts, 2.5, 8.4, [6.8, 0.8, -8.4], [0.72, -0.55, -0.75]);
    addHairSpike(hairParts, 2.5, 8.2, [-6.8, 0.8, -8.4], [-0.72, -0.55, -0.75]);
    // side bursts
    addHairSpike(hairParts, 2.7, 9.2, [8.6, 6.2, -3.6], [1, 0.32, -0.32]);
    addHairSpike(hairParts, 2.7, 9.0, [-8.6, 6.2, -3.4], [-1, 0.30, -0.30]);
    addHairSpike(hairParts, 2.3, 7.4, [9.2, 2.2, -3.4], [1, -0.25, -0.30]);
    addHairSpike(hairParts, 2.3, 7.2, [-9.2, 2.2, -3.2], [-1, -0.22, -0.30]);
  }
  const hairGeo = mergeGeometries(hairParts, false);
  hairParts.forEach((g) => g.dispose());
  sharedGeos.push(hairGeo);
  const hairShadow = new THREE.Mesh(hairGeo, M.hair);
  addOutline(hairShadow, 1.056);
  face.add(hairShadow);

  // crimson hair streak (front lock sweeping across the forelock)
  const streakParts = [];
  addHairSpike(streakParts, 1.9, 9.2, [2.0, 9.2, 8.0], [0.30, 1, 0.50]);
  addHairSpike(streakParts, 1.5, 7.9, [4.5, 8.8, 7.45], [0.62, 0.92, 0.42]);
  addHairSpike(streakParts, 1.25, 7.2, [0.3, 10.4, 4.4], [0.22, 1, 0.44]);
  addHairSpike(streakParts, 1.0, 6.2, [3.0, 11.1, -0.8], [0.42, 1, 0.10]);
  const streakGeo = mergeGeometries(streakParts, false);
  streakParts.forEach((g) => g.dispose());
  sharedGeos.push(streakGeo);
  face.add(new THREE.Mesh(streakGeo, M.hairRed));

  // cheeks: white tiger stripes in warm brown (merged into two meshes)
  const makeCheek = (side) => {
    const parts = [];
    const a = new THREE.BoxGeometry(2.7, 0.58, 0.5);
    a.rotateZ(side * 0.22); a.rotateY(side * 0.62); a.translate(side * 7.5, -1.55, 8.55);
    parts.push(a);
    const b = new THREE.BoxGeometry(2.2, 0.52, 0.5);
    b.rotateZ(side * 0.28); b.rotateY(side * 0.68); b.translate(side * 8.0, -3.3, 7.9);
    parts.push(b);
    const g = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    sharedGeos.push(g);
    const m = new THREE.Mesh(g, M.skinLo);
    face.add(m);
  };
  makeCheek(-1); makeCheek(1);

  // eyes (crisp painted decal planes hugging the face)
  const eyeGeo = new THREE.PlaneGeometry(5.9, 4.5);
  sharedGeos.push(eyeGeo);
  const eyeL = new THREE.Mesh(eyeGeo, M.eyeL);
  eyeL.position.set(4.8, 0.62, 10.08);
  eyeL.rotation.y = 0.36;
  face.add(eyeL);
  const eyeR = new THREE.Mesh(eyeGeo, M.eyeR);
  eyeR.position.set(-4.8, 0.62, 10.08);
  eyeR.rotation.y = -0.36;
  face.add(eyeR);

  // thick fierce brows
  const browGeo = new THREE.CapsuleGeometry(0.9, 3.45, 4, 8);
  browGeo.rotateZ(Math.PI / 2);
  sharedGeos.push(browGeo);
  const browL = new THREE.Mesh(browGeo, M.brow);
  browL.position.set(4.85, 3.55, 9.95);
  browL.rotation.set(0, 0.35, 0.33);
  browL.scale.set(1.0, 1.0, 0.72);
  face.add(browL);
  const browR = new THREE.Mesh(browGeo, M.brow);
  browR.position.set(-4.85, 3.55, 9.95);
  browR.rotation.set(0, -0.35, -0.33);
  browR.scale.set(1.0, 1.0, 0.72);
  face.add(browR);

  // nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.3, 10, 8), M.skinLo);
  nose.scale.set(1.05, 0.9, 1.05);
  nose.position.set(0, -1.65, 11.1);
  face.add(nose);

  // fierce confident grin (ink + bright teeth + two tooth gaps)
  const mouth = new THREE.Group();
  mouth.position.set(0, -4.35, 10.05);
  mouth.rotation.x = 0.18;
  face.add(mouth);
  const mouthShape = (w, topY, topDip, botMid, e) => {
    const s = new THREE.Shape();
    const corner = w, cy = topY;
    s.moveTo(-corner, cy);
    s.quadraticCurveTo(0, topDip, corner, cy);
    s.quadraticCurveTo(e, botMid, -corner, cy);
    s.closePath();
    return s;
  };
  // ink hull
  {
    const s = mouthShape(4.45, 0.95, -0.15, -5.7, 0.0);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.2, bevelSegments: 1, curveSegments: 12 });
    g.translate(0, 0, -0.55);
    sharedGeos.push(g);
    mouth.add(new THREE.Mesh(g, M.ink));
  }
  // bright teeth
  const teethGeo = (() => {
    const s = mouthShape(3.78, 0.72, -0.02, -4.8, 0.0);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.72, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.16, bevelSegments: 1, curveSegments: 12 });
    g.translate(0, 0, -0.2);
    return g;
  })();
  sharedGeos.push(teethGeo);
  mouth.add(new THREE.Mesh(teethGeo, M.teeth));
  // tooth gaps
  const gapGeo = new THREE.BoxGeometry(0.2, 2.05, 0.16);
  sharedGeos.push(gapGeo);
  const gapA = new THREE.Mesh(gapGeo, M.ink);
  gapA.position.set(-1.24, -0.78, 0.72); gapA.rotation.z = 0.12;
  mouth.add(gapA);
  const gapB = new THREE.Mesh(gapGeo, M.ink);
  gapB.position.set(1.24, -0.78, 0.72); gapB.rotation.z = -0.12;
  mouth.add(gapB);

  // iket sunda headband (textured, wraps head, seam at back)
  const bandGeo = new THREE.CylinderGeometry(13.05, 13.4, 4.5, 24, 1, true, Math.PI, TAU);
  bandGeo.scale(1, 1, 0.95);
  sharedGeos.push(bandGeo);
  const band = new THREE.Mesh(bandGeo, M.band);
  band.position.set(0, 6.5, 0.25);
  band.rotation.x = 0.085;
  addOutline(band, [1.045, 1.13, 1.055]);
  face.add(band);

  // headband knot + gold pin
  const knot = new THREE.Mesh(new THREE.SphereGeometry(2.7, 12, 10), M.headRed);
  knot.position.set(5.9, 7.15, -10.65);
  knot.scale.set(1.0, 1.12, 0.9);
  addOutline(knot, 1.14);
  face.add(knot);
  const pin = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), M.goldHi);
  pin.scale.set(1.0, 1.35, 0.6);
  pin.position.set(5.75, 7.25, -13.25);
  face.add(pin);

  /* ---------- flowing cloth ribbons ---------- */
  const tailProfileA = [0.80, 1.0, 1.06, 1.04, 1.0, 0.93, 0.82, 0.64, 0.22];
  const tailProfileB = [0.80, 1.0, 1.04, 1.0, 0.94, 0.84, 0.70, 0.52, 0.18];
  const tigerProfile = [0.70, 0.95, 1.08, 1.12, 1.10, 1.02, 0.90, 0.68, 0.22];
  const RIB_AO = [0.05, 0.18, 0.0];

  const tailA = createRibbon(texTailA, 29.0, 6.8, tailProfileA, [6.25, 6.65, -11.55], 12.5, 0.4, { startAng: 0.82, phaseOffset: 0.4, roll: 0.55, bend: 0.10 });
  face.add(tailA.mesh);
  const tailB = createRibbon(texTailB, 26.5, 6.2, tailProfileB, [5.55, 6.2, -11.8], -11.5, 2.7, { startAng: 0.82, phaseOffset: 2.3, roll: 0.48, bend: 0.08 });
  face.add(tailB.mesh);

  const tigerTail = createRibbon(texTigerTail, 37.0, 10.0, tigerProfile, [0.7, 1.5, -7.9], -15.0, 1.6, { startAng: 0.82, phaseOffset: 1.5, roll: 0.38, bend: 0.08 });
  torso.add(tigerTail.mesh);
  const ribbons = [tailA, tailB, tigerTail];

  // sash knot where the tiger-tail cloth attaches
  const sashKnot = new THREE.Mesh(new THREE.SphereGeometry(2.7, 12, 10), M.redDeep);
  sashKnot.position.set(0.7, 1.45, -7.85);
  sashKnot.scale.set(1.25, 1.0, 0.9);
  addOutline(sashKnot, 1.16);
  torso.add(sashKnot);

  /* ================================================================ */
  /*  ANIMATION STATE                                                  */
  /* ================================================================ */
  const cur = {}, prev = {}, tgt = {};
  for (const k of KEYS) { cur[k] = READY[k]; prev[k] = READY[k]; tgt[k] = READY[k]; }
  let lastKey = '';
  let trans = 1, transDur = 0.14;
  let spin = 0;
  let emissiveCur = 0;
  let auraClaw = 0, auraBody = 0, auraBurst = 0;
  let shadowOp = 0.34, shadowScale = 1;
  let clothAng = 0.82, clothAmp = 2.1, clothSpd = 5.2, clothSpread = 1.0;
  let elapsed = 0;

  const TRANS = { idle: 0.18, run: 0.15, attack: 0.085, heavy: 0.15, dash: 0.10, ult: 0.24, hit: 0.06, down: 0.22, victory: 0.22 };

  function copyPoseForIdle(time) {
    for (const k of KEYS) tgt[k] = READY[k];
    const br = Math.sin(time * 2.35), br2 = Math.sin(time * 1.2 + 0.6);
    tgt.rootY = READY.rootY + br * 0.42;
    tgt.torsoX = READY.torsoX + br * 0.022;
    tgt.torsoY = READY.torsoY + Math.sin(time * 0.8) * 0.045;
    tgt.torsoZ = br2 * 0.016;
    tgt.headX = READY.headX - br * 0.012;
    tgt.headY = READY.headY + Math.sin(time * 0.9 + 0.3) * 0.075;
    tgt.headZ = READY.headZ + Math.sin(time * 1.1 + 0.4) * 0.026;
    tgt.aRx += br * 0.045 + Math.sin(time * 2.1 + 0.7) * 0.032;
    tgt.aRz -= br2 * 0.032;
    tgt.eRx += Math.sin(time * 2.4 + 1.1) * 0.055;
    tgt.hRx += Math.sin(time * 3.1) * 0.085 + Math.sin(time * 1.7 + 1.2) * 0.03;
    tgt.aLx += br * 0.045 + Math.sin(time * 2.1 + 2.0) * 0.032;
    tgt.aLz += br2 * 0.028;
    tgt.eLx += Math.sin(time * 2.4 + 2.3) * 0.055;
    tgt.hLx += Math.sin(time * 3.1 + 1.4) * 0.085 + Math.sin(time * 1.9 + 0.4) * 0.03;
    tgt.lLx += br * 0.016;
    tgt.kLx -= br * 0.028;
    tgt.lRx -= br * 0.012;
    tgt.kRx += br * 0.02;
  }

  function copyPoseForRun(time, moveT) {
    const ph = (Number.isFinite(moveT) ? moveT : time) * TAU * 8; // 8 Hz stride
    const sn = Math.sin(ph), cs = Math.cos(ph);
    for (const k of KEYS) tgt[k] = 0;
    tgt.rootY = -1.4 - 3.5 * Math.abs(sn) + 0.35 * Math.abs(cs);
    tgt.rootZ = 0;
    tgt.torsoX = 0.45 + 0.04 * Math.cos(2 * ph);
    tgt.torsoY = -0.23 * sn;
    tgt.torsoZ = 0.05 * sn + 0.018 * cs;
    tgt.headX = -0.34 + 0.025 * Math.cos(2 * ph);
    tgt.headY = 0.16 * sn;
    tgt.headZ = -0.035 * sn;
    tgt.aRx = -0.22 - 0.68 * sn; tgt.aRy = 0; tgt.aRz = -0.40 - 0.05 * sn;
    tgt.eRx = -1.02 + 0.20 * sn; tgt.eRy = 0; tgt.eRz = 0.12;
    tgt.hRx = 0.30; tgt.hRy = 0; tgt.hRz = 0;
    tgt.aLx = -0.22 + 0.68 * sn; tgt.aLy = 0; tgt.aLz = 0.40 - 0.05 * sn;
    tgt.eLx = -1.02 - 0.20 * sn; tgt.eLy = 0; tgt.eLz = -0.12;
    tgt.hLx = 0.30; tgt.hLy = 0; tgt.hLz = 0;
    tgt.lRx = -0.12 + 0.68 * sn; tgt.lRz = -0.10;
    tgt.kRx = 0.30 + 0.62 * Math.max(0, -sn) + 0.95 * Math.max(0, -cs);
    tgt.fRx = 0.15 + 0.35 * Math.max(0, sn);
    tgt.lLx = -0.12 - 0.68 * sn; tgt.lLz = 0.10;
    tgt.kLx = 0.30 + 0.62 * Math.max(0, sn) + 0.95 * Math.max(0, cs);
    tgt.fLx = 0.15 + 0.35 * Math.max(0, -sn);
  }

  function copyPoseForAttack(step, at, time) {
    if (at < 0.30) {
      blendPose(READY, step === 1 ? WIND1 : step === 2 ? WIND2 : step === 3 ? WIND3 : WIND0, sm(at / 0.30), tgt);
    } else if (at < 0.62) {
      blendPose(step === 1 ? WIND1 : step === 2 ? WIND2 : step === 3 ? WIND3 : WIND0,
        step === 1 ? STRIKE1 : step === 2 ? STRIKE2 : step === 3 ? STRIKE3 : STRIKE0, sm((at - 0.30) / 0.32), tgt);
    } else {
      blendPose(step === 1 ? STRIKE1 : step === 2 ? STRIKE2 : step === 3 ? STRIKE3 : STRIKE0, READY, sm((at - 0.62) / 0.38), tgt);
    }
    // extra snap: slight lunge vibration during the strike window
    if (at >= 0.30 && at < 0.62) {
      const p = (at - 0.30) / 0.32;
      const kick = Math.sin(Math.PI * p);
      tgt.rootY -= 0.35 * kick;
      tgt.aRx += (step === 1 ? 0 : -0.04) * kick;
      tgt.aLx += (step === 1 ? -0.04 : 0) * kick;
    }
  }

  function copyPoseForHeavy(time) {
    for (const k of KEYS) tgt[k] = P_HEAVY[k];
    tgt.rootY += Math.sin(time * 20) * 0.26;
    tgt.rootZ += Math.sin(time * 9) * 0.22;
    tgt.torsoX += Math.sin(time * 18) * 0.018;
    tgt.torsoZ += Math.sin(time * 10) * 0.02;
    tgt.aRx += Math.sin(time * 21) * 0.035;
    tgt.aLx += Math.sin(time * 21 + 1.2) * 0.035;
    tgt.headZ += Math.sin(time * 8.5) * 0.025;
  }

  function copyPoseForDash(time) {
    for (const k of KEYS) tgt[k] = P_DASH[k];
    tgt.rootY += Math.sin(time * 24) * 0.36;
    tgt.rootZ += Math.sin(time * 12) * 0.28;
    tgt.torsoX += Math.sin(time * 24) * 0.03;
    tgt.aRx += Math.sin(time * 24 + 0.8) * 0.05;
    tgt.aLx += Math.sin(time * 24 + 2.0) * 0.06;
    tgt.headZ += Math.sin(time * 12) * 0.02;
  }

  function copyPoseForUlt(time) {
    for (const k of KEYS) tgt[k] = P_ULT[k];
    tgt.rootY = 8.8 + Math.sin(time * 2.6) * 1.1;
    tgt.torsoX += Math.sin(time * 3.1) * 0.022;
    tgt.torsoY += Math.sin(time * 1.3 + 0.4) * 0.035;
    tgt.headX += Math.sin(time * 4.5) * 0.025;
    tgt.headZ = Math.sin(time * 1.7) * 0.03;
    tgt.aRx += Math.sin(time * 3.4) * 0.065;
    tgt.aLx += Math.sin(time * 3.4 + 0.6) * 0.065;
    tgt.aRz -= 0.045 * Math.sin(time * 3.1);
    tgt.aLz += 0.045 * Math.sin(time * 3.1 + 0.4);
    tgt.eRx += Math.sin(time * 4.1 + 0.5) * 0.05;
    tgt.eLx += Math.sin(time * 4.1 + 1.2) * 0.05;
    tgt.lLx += Math.sin(time * 2.2) * 0.05;
    tgt.kLx += Math.sin(time * 2.2 + 0.7) * 0.05;
    tgt.lRx += Math.sin(time * 2.2 + 1.5) * 0.04;
    tgt.kRx += Math.sin(time * 2.2 + 2.1) * 0.04;
  }

  function copyPoseForHit(time) {
    for (const k of KEYS) tgt[k] = P_HIT[k];
    tgt.rootZ += Math.sin(time * 38) * 0.45;
    tgt.rootY += Math.sin(time * 30) * 0.22;
    tgt.torsoZ += Math.sin(time * 34) * 0.035;
    tgt.torsoX += Math.sin(time * 26 + 0.6) * 0.02;
    tgt.headZ += Math.sin(time * 34 + 1.0) * 0.04;
    tgt.aRx += Math.sin(time * 27) * 0.04;
    tgt.aLx += Math.sin(time * 27 + 1.7) * 0.04;
  }

  function copyPoseForDown(time) {
    for (const k of KEYS) tgt[k] = P_DOWN[k];
    const br = Math.sin(time * 1.8);
    tgt.torsoX += br * 0.012;
    tgt.headX += Math.sin(time * 1.8 + 0.5) * 0.02;
    tgt.rootY += br * 0.18;
  }

  function copyPoseForVictory(time) {
    for (const k of KEYS) tgt[k] = P_VICTORY[k];
    tgt.rootY = -0.35 + Math.sin(time * 3.0) * 0.5;
    tgt.torsoX += Math.sin(time * 1.5) * 0.025;
    tgt.torsoZ = Math.sin(time * 1.5) * 0.028;
    tgt.torsoY += Math.sin(time * 1.2 + 0.4) * 0.03;
    tgt.headZ = Math.sin(time * 1.5 + 0.4) * 0.035;
    tgt.headX += Math.sin(time * 3.0) * 0.02;
    tgt.aRx += Math.sin(time * 3.0) * 0.045;
    tgt.aLx += Math.sin(time * 3.0 + 0.5) * 0.045;
    tgt.aRz -= 0.06 * Math.sin(time * 3.4 + 0.3);
    tgt.aLz += 0.06 * Math.sin(time * 3.4 + 0.9);
    tgt.eRx += Math.sin(time * 3.0 + 0.8) * 0.06;
    tgt.eLx += Math.sin(time * 3.0 + 1.4) * 0.06;
  }

  /* ================================================================ */
  /*  UPDATE                                                           */
  /* ================================================================ */
  function update(anim, dt, time) {
    const a = anim || {};
    const state = typeof a.state === 'string' && TRANS[a.state] !== undefined ? a.state : 'idle';
    const step = a.attackStep === 1 ? 1 : a.attackStep === 2 ? 2 : a.attackStep === 3 ? 3 : 0;
    const atRaw = Number.isFinite(a.attackT) ? a.attackT : 0.45;
    const at = clamp(atRaw, 0, 1);
    let d = Number.isFinite(dt) && dt > 0 ? dt : 1 / 60;
    if (d > 0.05) d = 0.05;
    let tm = Number.isFinite(time) ? time : (Number.isFinite(a.time) ? a.time : elapsed + d);
    elapsed = tm;

    // ----- live target pose -----
    switch (state) {
      case 'run': copyPoseForRun(tm, a.moveT); break;
      case 'attack': copyPoseForAttack(step, at, tm); break;
      case 'heavy': copyPoseForHeavy(tm); break;
      case 'dash': copyPoseForDash(tm); break;
      case 'ult': copyPoseForUlt(tm); break;
      case 'hit': copyPoseForHit(tm); break;
      case 'down': copyPoseForDown(tm); break;
      case 'victory': copyPoseForVictory(tm); break;
      default: copyPoseForIdle(tm); break;
    }

    // ----- state-change crossfade (smooth entry & smooth return to idle) -----
    const key = state + (state === 'attack' ? ':' + step : '');
    if (key !== lastKey) {
      for (let i = 0; i < KEYS.length; i++) { const k = KEYS[i]; prev[k] = cur[k]; }
      lastKey = key;
      trans = 0;
      transDur = TRANS[state] || 0.14;
    }
    trans = Math.min(1, trans + d / transDur);
    const k = sm(trans);
    if (k >= 1) {
      for (let i = 0; i < KEYS.length; i++) { const key2 = KEYS[i]; cur[key2] = tgt[key2]; }
    } else {
      for (let i = 0; i < KEYS.length; i++) {
        const key2 = KEYS[i]; cur[key2] = prev[key2] + (tgt[key2] - prev[key2]) * k;
      }
    }

    // ----- apply channels -----
    motion.position.y = cur.rootY;
    motion.position.z = cur.rootZ;
    torso.rotation.set(cur.torsoX, cur.torsoY, cur.torsoZ);
    head.rotation.set(cur.headX, cur.headY, cur.headZ);

    armR.arm.rotation.set(cur.aRx, cur.aRy, cur.aRz);
    armR.elbow.rotation.set(cur.eRx, cur.eRy, cur.eRz);
    armR.hand.rotation.set(cur.hRx, cur.hRy, cur.hRz);
    armL.arm.rotation.set(cur.aLx, cur.aLy, cur.aLz);
    armL.elbow.rotation.set(cur.eLx, cur.eLy, cur.eLz);
    armL.hand.rotation.set(cur.hLx, cur.hLy, cur.hLz);

    legR.leg.rotation.set(cur.lRx, 0, cur.lRz);
    legR.knee.rotation.x = cur.kRx;
    legR.foot.rotation.set(-(cur.lRx + cur.kRx) + cur.fRx, 0, -cur.lRz);
    legL.leg.rotation.set(cur.lLx, 0, cur.lLz);
    legL.knee.rotation.x = cur.kLx;
    legL.foot.rotation.set(-(cur.lLx + cur.kLx) + cur.fLx, 0, -cur.lLz);

    // ----- 360 spin for attack step 3 -----
    if (state === 'attack' && step === 3) {
      let sp = 0;
      if (at > 0.30) sp = TAU * sm(clamp((at - 0.30) / 0.32, 0, 1));
      spin = sp; // held at TAU through recovery; equals 0 mod TAU
    } else {
      spin = 0;
    }
    motion.rotation.y = spin;

    // ----- claws emissive + gold aura -----
    let em = 0.0, aClaw = 0, aBody = 0, aBurst = 0, shOp = 0.34, shSc = 1;
    if (state === 'run') { em = 0.03; }
    else if (state === 'attack') {
      if (at < 0.30) { em = 0.10; aClaw = 0.03; }
      else if (at < 0.62) {
        const p = (at - 0.30) / 0.32, pulse = Math.sin(Math.PI * p);
        em = 0.12 + 0.24 * pulse; aClaw = 0.05 + 0.09 * pulse;
      } else { const q = 1 - sm((at - 0.62) / 0.38); em = 0.04 + 0.10 * q; aClaw = 0.04 * q; }
    } else if (state === 'heavy') { em = 0.34 + 0.05 * Math.sin(tm * 16); aClaw = 0.075 + 0.022 * Math.sin(tm * 16); }
    else if (state === 'dash') { em = 0.28; aClaw = 0.055; }
    else if (state === 'ult') {
      const pu = 0.5 + 0.5 * Math.sin(tm * 7.0);
      em = 0.82 + 0.14 * pu; aClaw = 0.28 + 0.07 * pu;
      aBody = 0.46 + 0.08 * Math.sin(tm * 4.2);
      aBurst = 0.50 + 0.08 * Math.sin(tm * 4.2 + 0.8);
      shOp = 0.18; shSc = 0.84;
    } else if (state === 'hit') { em = 0.02; shOp = 0.30; }
    else if (state === 'down') { em = 0; shOp = 0.28; shSc = 0.92; }
    else if (state === 'victory') { em = 0.20 + 0.05 * Math.sin(tm * 4); aClaw = 0.04; }

    emissiveCur = damp(emissiveCur, em, 11, d);
    M.steel.emissiveIntensity = emissiveCur;
    auraClaw = damp(auraClaw, aClaw, 12, d);
    auraBody = damp(auraBody, aBody, 8, d);
    auraBurst = damp(auraBurst, aBurst, 8, d);
    shadowOp = damp(shadowOp, shOp, 6, d);
    shadowScale = damp(shadowScale, shSc, 6, d);
    shadow.material.opacity = shadowOp;
    shadow.scale.set(34 * shadowScale, 15 * shadowScale, 1);

    for (let i = 0; i < sprites.length; i++) {
      const sp = sprites[i];
      if (sp.kind === 'claw') {
        sp.cur = auraClaw;
        if (sp.cur > 0.01) {
          sp.sprite.visible = true;
          sp.sprite.material.opacity = clamp(sp.cur * (state === 'ult' ? 1.25 : 1.0), 0, 1);
          const sc = 20 + 3 * Math.sin(tm * 8.5 + i * 1.7) + (state === 'ult' ? 4 : 0);
          sp.sprite.scale.set(sc, sc, 1);
        } else sp.sprite.visible = false;
      } else if (sp.kind === 'burst') {
        sp.cur = auraBurst;
        if (sp.cur > 0.01) {
          sp.sprite.visible = true;
          sp.sprite.material.opacity = clamp(sp.cur, 0, 1);
          sp.sprite.material.rotation += d * 0.32;
          const sc = 166 + 12 * Math.sin(tm * 4.2 + 0.8);
          sp.sprite.scale.set(sc, sc, 1);
        } else sp.sprite.visible = false;
      } else {
        sp.cur = auraBody;
        if (sp.cur > 0.01) {
          sp.sprite.visible = true;
          sp.sprite.material.opacity = clamp(sp.cur, 0, 1);
          const sc = 110 + 10 * Math.sin(tm * 4.2) + 14 * sp.cur;
          sp.sprite.scale.set(sc, sc, 1);
        } else sp.sprite.visible = false;
      }
    }

    // ----- cloth wind state -----
    let cAng = 0.82, cAmp = 2.1, cSpd = 5.2, cSpr = 1.0;
    if (state === 'run') { cAng = 0.18; cAmp = 2.2; cSpd = 17; cSpr = 0.35; }
    else if (state === 'heavy') { cAng = 0.12; cAmp = 1.8; cSpd = 15; cSpr = 0.35; }
    else if (state === 'dash') { cAng = 0.08; cAmp = 2.0; cSpd = 19; cSpr = 0.28; }
    else if (state === 'attack') {
      if (at < 0.30) { cAng = 0.50; cAmp = 2.3; cSpd = 10; cSpr = 0.65; }
      else if (at < 0.62) { cAng = 0.16; cAmp = 3.2; cSpd = 21; cSpr = 0.28; }
      else { const q = sm((at - 0.62) / 0.38); cAng = lerp(0.20, 0.80, q); cAmp = lerp(2.7, 2.1, q); cSpd = lerp(16, 5.4, q); cSpr = lerp(0.28, 1.0, q); }
    } else if (state === 'ult') { cAng = 0.28; cAmp = 4.2; cSpd = 8.5; cSpr = 0.48; }
    else if (state === 'hit') { cAng = 0.46; cAmp = 2.6; cSpd = 9; cSpr = 0.65; }
    else if (state === 'down') { cAng = 1.14; cAmp = 1.3; cSpd = 2.2; cSpr = 0.12; }
    else if (state === 'victory') { cAng = 0.68; cAmp = 2.5; cSpd = 5.4; cSpr = 0.92; }
    clothAng = damp(clothAng, cAng, 6.5, d);
    clothAmp = damp(clothAmp, cAmp, 6, d);
    clothSpd = damp(clothSpd, cSpd, 6, d);
    clothSpread = damp(clothSpread, cSpr, 6.5, d);

    for (let i = 0; i < ribbons.length; i++) {
      const rb = ribbons[i];
      rb.ang = clothAng;
      rb.spread = clothSpread;
      rb.amp = clothAmp * (i === 1 ? 0.9 : 1.0) * (0.42 + 0.58 * clothSpread);
      rb.phase += clothSpd * d * (i === 1 ? 1.06 : i === 2 ? 0.92 : 1.0);
      updateRibbonGeometry2(rb, RIB_AO[i]);
    }
  }

  // updateRibbonGeometry variant that accepts an extra base-angle offset
  function updateRibbonGeometry2(rb, extraAng) {
    const { n, rows, len, baseW, profile, anchor, spreadX, ang, amp, phase, phaseOffset, angleOffset, roll } = rb;
    const pos = rb.pos, nor = rb.nor;
    for (let i = 0; i < rows; i++) {
      const t = i / n;
      const a = ang + angleOffset + extraAng + rb.bend * t;
      const sa = Math.sin(a), ca = Math.cos(a);
      const wave = amp * t;
      const spr = rb.spread !== undefined ? rb.spread : 1;
      const x = anchor[0] + spreadX * spr * t + Math.sin(phase * 0.82 - t * 2.6 + phaseOffset) * wave
        + Math.sin(phase * 0.45 - t * 4.7 + phaseOffset * 0.6) * wave * 0.34;
      const y = anchor[1] - sa * len * t + Math.sin(phase * 1.18 - t * 3.3 + phaseOffset * 1.4) * wave * 0.42;
      const z = anchor[2] - ca * len * t + Math.cos(phase * 0.60 - t * 3.1 + phaseOffset) * wave * 0.22;
      const half = baseW * profile[i] * 0.5;
      const tw = Math.sin(phase * 0.62 - t * 2.25 + phaseOffset * 0.7) * roll * t;
      const ct = Math.cos(tw), st = Math.sin(tw);
      const wx = ct, wy = st * ca, wz = -st * sa;
      const nx = -st, ny = ct * ca, nz = -ct * sa;
      const o = i * 6;
      pos[o] = x - wx * half; pos[o + 1] = y - wy * half; pos[o + 2] = z - wz * half;
      pos[o + 3] = x + wx * half; pos[o + 4] = y + wy * half; pos[o + 5] = z + wz * half;
      nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz;
      nor[o + 3] = nx; nor[o + 4] = ny; nor[o + 5] = nz;
    }
    rb.geo.attributes.position.needsUpdate = true;
    rb.geo.attributes.normal.needsUpdate = true;
  }

  /* ================================================================ */
  /*  DISPOSE                                                          */
  /* ================================================================ */
  function dispose() {
    const geos = new Set(), mats = new Set();
    group.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) {
        if (o.userData && o.userData.isOutline) return; // shared cached ink material
        if (o.isSprite) mats.add(o.material);
        else mats.add(o.material);
      }
    });
    geos.forEach((g) => { try { g.dispose(); } catch (_) { /* noop */ } });
    mats.forEach((m) => { try { m.dispose(); } catch (_) { /* noop */ } });
    textures.forEach((t) => { try { t.dispose(); } catch (_) { /* noop */ } });
    group.clear();
  }

  // sensible initial pose so first render looks right before update() is called
  motion.position.y = READY.rootY;
  torso.rotation.set(READY.torsoX, READY.torsoY, READY.torsoZ);
  head.rotation.set(READY.headX, READY.headY, READY.headZ);
  armR.arm.rotation.set(READY.aRx, READY.aRy, READY.aRz);
  armR.elbow.rotation.set(READY.eRx, READY.eRy, READY.eRz);
  armR.hand.rotation.set(READY.hRx, READY.hRy, READY.hRz);
  armL.arm.rotation.set(READY.aLx, READY.aLy, READY.aLz);
  armL.elbow.rotation.set(READY.eLx, READY.eLy, READY.eLz);
  armL.hand.rotation.set(READY.hLx, READY.hLy, READY.hLz);
  legR.leg.rotation.set(READY.lRx, 0, READY.lRz); legR.knee.rotation.x = READY.kRx; legR.foot.rotation.set(-(READY.lRx + READY.kRx) + READY.fRx, 0, -READY.lRz);
  legL.leg.rotation.set(READY.lLx, 0, READY.lLz); legL.knee.rotation.x = READY.kLx; legL.foot.rotation.set(-(READY.lLx + READY.kLx) + READY.fLx, 0, -READY.lLz);
  for (let i = 0; i < ribbons.length; i++) {
    const rb = ribbons[i];
    rb.ang = 0.82;
    rb.spread = 1.0;
    rb.amp = 2.1 * (i === 1 ? 0.9 : 1.0);
    updateRibbonGeometry2(rb, RIB_AO[i]);
  }

  return { group, height: 116, update, dispose };
}

export default createLodaya3D;
