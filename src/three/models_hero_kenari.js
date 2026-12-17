// SATRIA AMUK 3D — KENARI (Dewi Panah Surya) procedural hero model.
// Forward = +Z, Y up, feet at local y = 0. Units = legacy data px. Height 108.
// Pure Three.js primitives + kit toon materials / inverted-hull outlines.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  TAU, clamp, lerp, damp, toonMat, basicMat, inkMat, addOutline,
  blobShadow, G, glowSprite, canvasTexture,
} from './kit.js';

// ---------------------------------------------------------------------------
// Small math helpers (pure, no DOM)
// ---------------------------------------------------------------------------
const INK = 0x1a0e0a;
const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);

function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}
function smooth(k) { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }
function easeOut(k) { k = clamp(k, 0, 1); return 1 - Math.pow(1 - k, 3); }
function easeIn(k) { k = clamp(k, 0, 1); return k * k * k; }
function mix(a, b, k) { return a + (b - a) * k; }
function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

// ---------------------------------------------------------------------------
// Pose data. Every target pose has the same scalar fields; update() damps the
// current pose toward the active target so state changes ease smoothly.
// ---------------------------------------------------------------------------
const POSE_DEFAULTS = {
  rootX: 0, rootY: 0, rootZ: 0, yaw: 0, spinFlag: 0,
  hipX: 0, hipY: -2, hipZ: 0, hipPitch: 0, hipYaw: 0, hipRoll: 0,
  torsoPitch: 0, torsoYaw: 0, torsoRoll: 0,
  headPitch: 0, headYaw: 0, headRoll: 0,
  bowX: 17.5, bowY: 56.5, bowZ: 12.5, bowPitch: -0.06, bowYaw: 0.30, bowRoll: -0.24,
  pull: 0, fire: 0, halo: 0, aura: 0, volley: 0, kris: 0, drawHand: 0, faceOuch: 0,
  rHandX: -12.5, rHandY: 58.5, rHandZ: 9.0,
  footLX: 5.8, footLY: 4.65, footLZ: 2.8, footLPitch: 0, footLYaw: 0.28, footLRoll: 0,
  footRX: -5.8, footRY: 4.65, footRZ: -2.2, footRPitch: 0, footRYaw: -0.34, footRRoll: 0,
  poleLx: 1.0, poleLy: -0.35, poleLz: -0.60,
  poleRx: -1.0, poleRy: -0.35, poleRz: -0.60,
  kneeLx: 0.25, kneeLy: 0.2, kneeLz: 1.0,
  kneeRx: -0.25, kneeRy: 0.2, kneeRz: 1.0,
};
const FLAG_KEYS = ['spinFlag', 'drawHand', 'faceOuch'];
const DAMP_KEYS = Object.keys(POSE_DEFAULTS).filter((k) => !FLAG_KEYS.includes(k));
const ALL_KEYS = Object.keys(POSE_DEFAULTS);
const mk = (o = {}) => Object.assign({}, POSE_DEFAULTS, o);

function copyPose(dst, src) { for (let i = 0; i < ALL_KEYS.length; i++) { const k = ALL_KEYS[i]; dst[k] = src[k]; } }
function mixPose(dst, a, b, w) {
  for (let i = 0; i < DAMP_KEYS.length; i++) { const k = DAMP_KEYS[i]; dst[k] = a[k] + (b[k] - a[k]) * w; }
  for (let i = 0; i < FLAG_KEYS.length; i++) { const k = FLAG_KEYS[i]; dst[k] = w >= 0.5 ? b[k] : a[k]; }
}
// timeline: [[t, pose], ...] ascending. Writes blended target pose into dst.
function evalTimeline(dst, timeline, at) {
  let i = 0;
  while (i < timeline.length - 2 && at >= timeline[i + 1][0]) i++;
  const A = timeline[i], B = timeline[i + 1];
  const u = clamp((at - A[0]) / Math.max(1e-5, B[0] - A[0]), 0, 1);
  mixPose(dst, A[1], B[1], smooth(u));
}

// ---- Base poses -----------------------------------------------------------
const P_READY = mk({
  hipY: -2.4, hipPitch: 0.06, hipYaw: -0.14, hipRoll: 0.02,
  torsoPitch: 0.05, torsoYaw: -0.22, torsoRoll: 0.03,
  headPitch: -0.02, headYaw: 0.24, headRoll: 0.02,
  bowX: 18.5, bowY: 59.5, bowZ: 12.0, bowPitch: -0.06, bowYaw: 0.28, bowRoll: -0.30,
  rHandX: -15.2, rHandY: 60.0, rHandZ: 9.5,
  footLX: 6.3, footLZ: 3.4, footLYaw: 0.30, footRX: -6.3, footRZ: -2.8, footRYaw: -0.36,
  poleLx: 1.0, poleLy: -0.35, poleLz: -0.60, poleRx: -1.0, poleRy: -0.30, poleRz: -0.55,
  kneeLx: 0.25, kneeLy: 0.2, kneeLz: 1.0, kneeRx: -0.25, kneeRy: 0.2, kneeRz: 1.0,
});

const P_RUN = mk({
  hipY: -4.2, hipZ: 2.0, hipPitch: 0.24, hipYaw: 0.08, hipRoll: 0,
  torsoPitch: 0.36, torsoYaw: -0.24, torsoRoll: 0,
  headPitch: -0.36, headYaw: 0.22, headRoll: 0.0,
  bowX: 18.0, bowY: 62.5, bowZ: 14.0, bowPitch: 0.52, bowYaw: 0.16, bowRoll: -0.28,
  rHandX: -13.5, rHandY: 63.0, rHandZ: 9.0,
  footLX: 5.8, footLZ: 1.5, footLYaw: 0.10, footRX: -5.8, footRZ: -1.5, footRYaw: -0.10,
  poleLx: 1.0, poleLy: -0.30, poleLz: -0.60, poleRx: -1.0, poleRy: -0.30, poleRz: -0.60,
  kneeLx: 0.25, kneeLy: 0.2, kneeLz: 1.0, kneeRx: -0.25, kneeRy: 0.2, kneeRz: 1.0,
});

const P_DASH = mk({
  hipY: -8.2, hipZ: 2.2, hipPitch: 0.34, hipYaw: -0.06, hipRoll: 0,
  torsoPitch: 0.44, torsoYaw: -0.16, torsoRoll: 0.04,
  headPitch: -0.56, headYaw: 0.16, headRoll: 0.0,
  bowX: 19.0, bowY: 52.5, bowZ: 8.0, bowPitch: 0.72, bowYaw: 0.38, bowRoll: -0.28,
  rHandX: -13.5, rHandY: 57.0, rHandZ: -7.0,
  footLX: 5.2, footLY: 4.65, footLZ: 15.5, footLPitch: 0.0, footLYaw: 0.10,
  footRX: -5.2, footRY: 6.0, footRZ: -15.0, footRPitch: 0.72, footRYaw: -0.10,
  poleLx: 1.0, poleLy: -0.30, poleLz: -0.5, poleRx: -1.0, poleRy: -0.3, poleRz: -0.5,
  kneeLx: 0.2, kneeLy: 0.2, kneeLz: 1.0, kneeRx: -0.2, kneeRy: 0.2, kneeRz: 1.0,
});

const P_VICTORY = mk({
  yaw: -0.18, hipY: -1.2, hipPitch: 0.0, hipYaw: -0.05, hipRoll: 0.02,
  torsoPitch: -0.07, torsoYaw: -0.14, torsoRoll: -0.04,
  headPitch: -0.10, headYaw: 0.22, headRoll: 0.04,
  bowX: 13.5, bowY: 95.0, bowZ: 6.0, bowPitch: -0.06, bowYaw: 0.20, bowRoll: -0.36,
  rHandX: -9.5, rHandY: 53.8, rHandZ: 3.8,
  footLX: 6.2, footLZ: 1.8, footLYaw: 0.30, footRX: -6.0, footRZ: -1.8, footRYaw: -0.35,
  poleLx: 1.0, poleLy: -0.15, poleLz: -0.5, poleRx: -1.0, poleRy: -0.1, poleRz: -0.35,
  kneeLx: 0.25, kneeLy: 0.2, kneeLz: 1.0, kneeRx: -0.25, kneeRy: 0.2, kneeRz: 1.0,
});

const P_HIT = mk({
  rootZ: -2.5, hipY: -3.2, hipZ: -1.0, hipPitch: -0.12, hipYaw: 0.10, hipRoll: 0.10,
  torsoPitch: -0.30, torsoYaw: 0.28, torsoRoll: 0.16,
  headPitch: -0.20, headYaw: -0.10, headRoll: -0.14, faceOuch: 1,
  bowX: 22.0, bowY: 61.5, bowZ: 6.0, bowPitch: -0.20, bowYaw: 0.40, bowRoll: -0.55,
  rHandX: -20.5, rHandY: 68.0, rHandZ: 9.0,
  footLX: 6.4, footLZ: 4.2, footLYaw: 0.30, footLPitch: 0.0,
  footRX: -6.6, footRZ: -5.2, footRYaw: -0.45, footRPitch: 0.25,
  poleLx: 1.0, poleLy: -0.2, poleLz: -0.6, poleRx: -1.0, poleRy: -0.25, poleRz: -0.5,
});

const P_DOWN = mk({
  rootZ: -1.0, hipY: -19.5, hipZ: -1.5, hipPitch: 0.38, hipYaw: -0.16, hipRoll: 0.10,
  torsoPitch: 0.36, torsoYaw: 0.12, torsoRoll: 0.14,
  headPitch: 0.34, headYaw: 0.16, headRoll: 0.18, faceOuch: 1,
  bowX: 19.0, bowY: 37.5, bowZ: 11.0, bowPitch: 0.10, bowYaw: 0.35, bowRoll: -0.98,
  rHandX: -11.5, rHandY: 27.5, rHandZ: 11.0,
  footLX: 6.8, footLY: 4.65, footLZ: 7.5, footLYaw: 0.25, footLPitch: 0.0,
  footRX: -6.2, footRY: 4.1, footRZ: -13.5, footRYaw: -0.15, footRPitch: 0.85,
  poleLx: 1.0, poleLy: 0.0, poleLz: 0.8, poleRx: -1.0, poleRy: 0.1, poleRz: 0.8,
  kneeLx: 0.25, kneeLy: 0.2, kneeLz: 1.0, kneeRx: -0.2, kneeRy: 0.25, kneeRz: 1.0,
});

const P_ULT = mk({
  yaw: -0.30, rootY: 10.0, hipY: -1.5, hipZ: 0, hipPitch: -0.06, hipYaw: -0.04, hipRoll: 0.02,
  torsoPitch: -0.14, torsoYaw: -0.08, torsoRoll: 0.03,
  headPitch: -0.30, headYaw: 0.16, headRoll: 0.03,
  bowX: 14.5, bowY: 98.5, bowZ: 9.0, bowPitch: -1.00, bowYaw: 0.10, bowRoll: -0.42,
  pull: 1.12, fire: 1.0, halo: 1.30, aura: 1.0, volley: 0, drawHand: 1,
  rHandX: -15.2, rHandY: 60.0, rHandZ: 9.5,
  footLX: 6.6, footLY: 10.0, footLZ: 5.0, footLPitch: 0.55, footLYaw: 0.28,
  footRX: -6.2, footRY: 12.0, footRZ: -3.8, footRPitch: 0.80, footRYaw: -0.30,
  poleLx: 1.0, poleLy: -0.05, poleLz: -0.5, poleRx: -0.95, poleRy: 0.25, poleRz: -0.55,
  kneeLx: 0.45, kneeLy: 0.5, kneeLz: 0.8, kneeRx: -0.35, kneeRy: 0.6, kneeRz: 0.7,
});

// ---- Shared aimed archery pose --------------------------------------------
const AIM_BASE = {
  yaw: -0.32, rootZ: 2.0, hipY: -4.4, hipPitch: 0.05, hipYaw: -0.20, hipRoll: 0.02,
  torsoPitch: 0.02, torsoYaw: -0.32, torsoRoll: -0.03,
  headPitch: -0.02, headYaw: 0.60, headRoll: 0.03,
  bowX: 15.0, bowY: 75.5, bowZ: 29.5, bowPitch: -0.08, bowYaw: 0.07, bowRoll: -0.10,
  pull: 1.25, fire: 1.0, halo: 1.15, aura: 0, volley: 0, drawHand: 1, kris: 0,
  rHandX: -15.2, rHandY: 60.0, rHandZ: 9.5,
  footLX: 7.0, footLY: 4.65, footLZ: 8.2, footLPitch: 0, footLYaw: 0.45, footLRoll: 0,
  footRX: -7.0, footRY: 4.65, footRZ: -5.2, footRPitch: 0, footRYaw: -0.35, footRRoll: 0,
  poleLx: 1.0, poleLy: -0.30, poleLz: -0.55, poleRx: -0.95, poleRy: 0.30, poleRz: -0.52,
  kneeLx: 0.25, kneeLy: 0.2, kneeLz: 1.0, kneeRx: -0.25, kneeRy: 0.2, kneeRz: 1.0,
};
const aim = (o = {}) => mk(Object.assign({}, AIM_BASE, o));
const P_AIM = aim();

// ---- Attack step 3 — big sun-arrow draw ------------------------------------
const T_STEP3 = [
  [0.00, P_READY],
  [0.10, aim({
    rootZ: 0.5, hipY: -3.2, hipPitch: 0.06, hipYaw: -0.14, torsoPitch: 0.05, torsoYaw: -0.24, torsoRoll: 0,
    headYaw: 0.42, bowX: 16.0, bowY: 69.0, bowZ: 20.0, bowRoll: -0.16, bowPitch: -0.05, bowYaw: 0.14,
    pull: 0.20, fire: 0.45, halo: 0.12, footLX: 6.2, footLZ: 5.0, footRX: -6.2, footRZ: -3.0,
    footLYaw: 0.30, footRYaw: -0.30,
  })],
  [0.26, P_AIM],
  [0.46, aim({ pull: 1.28, halo: 1.35, bowPitch: -0.095 })],
  [0.54, aim({
    pull: 0.04, fire: 0.0, halo: 0.62, bowPitch: -0.17, bowZ: 26.8, torsoPitch: -0.025, torsoYaw: -0.35,
  })],
  [0.64, aim({
    pull: 0.0, fire: 0.0, halo: 0.22, drawHand: 0, bowPitch: -0.12, bowX: 12.5, bowY: 75.0, bowZ: 24.0,
    torsoPitch: 0.0, torsoYaw: -0.30, rHandX: -17.0, rHandY: 65.0, rHandZ: -1.0,
  })],
  [0.80, aim({
    pull: 0, fire: 0, halo: 0.05, drawHand: 0, bowX: 15.0, bowY: 67.0, bowZ: 17.0, bowRoll: -0.20,
    bowYaw: 0.20, bowPitch: -0.06, rootZ: 1.0, hipY: -2.8, hipYaw: -0.10, torsoYaw: -0.14, torsoPitch: 0.03,
    headYaw: 0.25, footLX: 6.4, footLZ: 4.8, footRX: -6.2, footRZ: -3.2, footLYaw: 0.30, footRYaw: -0.32,
    rHandX: -13.5, rHandY: 59.5, rHandZ: 8.0,
  })],
  [1.00, P_READY],
];

// ---- Heavy — hop back then fan-volley draw ---------------------------------
const P_H_CROUCH = mk({
  rootZ: -1.5, hipY: -7.0, hipPitch: 0.18, hipYaw: -0.10, hipRoll: 0.02,
  torsoPitch: 0.20, torsoYaw: -0.24, torsoRoll: 0.02,
  headPitch: -0.12, headYaw: 0.26, headRoll: 0.02,
  bowX: 17.0, bowY: 54.0, bowZ: 11.0, bowPitch: 0.08, bowYaw: 0.28, bowRoll: -0.28,
  rHandX: -12.8, rHandY: 55.0, rHandZ: 8.0,
  footLX: 5.8, footLZ: 3.2, footLYaw: 0.30, footRX: -5.8, footRZ: -2.6, footRYaw: -0.34,
  poleLx: 1.0, poleLy: -0.35, poleLz: -0.6, poleRx: -1.0, poleRy: -0.35, poleRz: -0.6,
  kneeLx: 0.25, kneeLy: 0.2, kneeLz: 1.0, kneeRx: -0.25, kneeRy: 0.2, kneeRz: 1.0,
});
const P_H_LEAP = mk({
  yaw: -0.34, rootY: 10.5, rootZ: -6.0, hipY: -2.0, hipPitch: 0.02, hipYaw: -0.08, hipRoll: 0,
  torsoPitch: 0.06, torsoYaw: -0.14, torsoRoll: 0.02,
  headPitch: -0.06, headYaw: 0.26, headRoll: 0.02,
  bowX: 14.5, bowY: 72.0, bowZ: 16.0, bowPitch: -0.10, bowYaw: 0.12, bowRoll: -0.16,
  pull: 0.65, fire: 0.85, halo: 0.45, aura: 0, volley: 1.0, drawHand: 1, kris: 0,
  rHandX: -15.2, rHandY: 60.0, rHandZ: 9.5,
  footLX: 6.4, footLY: 13.5, footLZ: 4.0, footLPitch: 0.55, footLYaw: 0.25,
  footRX: -6.0, footRY: 15.5, footRZ: -1.0, footRPitch: 0.72, footRYaw: -0.30,
  poleLx: 1.0, poleLy: -0.25, poleLz: -0.55, poleRx: -0.95, poleRy: 0.25, poleRz: -0.55,
  kneeLx: 0.35, kneeLy: 0.45, kneeLz: 0.8, kneeRx: -0.3, kneeRy: 0.55, kneeRz: 0.75,
});
const HEAVY_STANCE = {
  yaw: -0.32, rootY: 0, rootZ: -9.5, hipY: -6.5, hipPitch: 0.14, hipYaw: -0.20, hipRoll: 0.02,
  torsoPitch: 0.07, torsoYaw: -0.32, torsoRoll: -0.04,
  headPitch: -0.03, headYaw: 0.60, headRoll: 0.02,
  bowX: 15.0, bowY: 75.5, bowZ: 29.0, bowYaw: 0.08, bowPitch: -0.09, bowRoll: -0.10,
  pull: 1.20, fire: 1.0, halo: 1.05, aura: 0, volley: 1.0, drawHand: 1, kris: 0,
  rHandX: -15.2, rHandY: 60.0, rHandZ: 9.5,
  footLX: 7.2, footLY: 4.65, footLZ: 4.8, footLPitch: 0, footLYaw: 0.62,
  footRX: -7.0, footRY: 4.65, footRZ: -3.0, footRPitch: 0, footRYaw: -0.28,
  poleLx: 1.0, poleLy: -0.30, poleLz: -0.55, poleRx: -0.95, poleRy: 0.30, poleRz: -0.52,
  kneeLx: 0.25, kneeLy: 0.2, kneeLz: 1.0, kneeRx: -0.25, kneeRy: 0.2, kneeRz: 1.0,
};
const heavy = (o = {}) => mk(Object.assign({}, HEAVY_STANCE, o));
const T_HEAVY = [
  [0.00, P_READY],
  [0.12, P_H_CROUCH],
  [0.25, P_H_LEAP],
  [0.40, P_H_LEAP],
  [0.50, heavy({ pull: 1.10, halo: 0.85 })],
  [0.64, heavy({ pull: 1.26, halo: 1.20 })],
  [0.72, heavy({ pull: 1.28, halo: 1.24, bowPitch: -0.10 })],
  [0.79, aim({
    rootZ: -9.5, hipY: -6.5, hipPitch: 0.14, hipYaw: -0.24, torsoPitch: 0.0, torsoYaw: -0.38, torsoRoll: -0.03,
    headPitch: -0.02, headYaw: 0.40, bowX: 11.5, bowY: 76.0, bowZ: 25.8, bowYaw: 0.08, bowPitch: -0.18,
    bowRoll: -0.10, pull: 0.04, fire: 0.0, halo: 0.68, volley: 0, drawHand: 1,
    footLX: 7.2, footLZ: 4.8, footLYaw: 0.62, footRX: -7.0, footRZ: -3.0, footRYaw: -0.28,
  })],
  [0.90, aim({
    rootZ: -9.5, hipY: -5.0, hipPitch: 0.08, hipYaw: -0.14, torsoPitch: 0.03, torsoYaw: -0.22, torsoRoll: 0.02,
    headPitch: -0.02, headYaw: 0.30, bowX: 14.0, bowY: 70.0, bowZ: 18.0, bowYaw: 0.20, bowPitch: -0.06,
    bowRoll: -0.22, pull: 0, fire: 0, halo: 0.15, volley: 0, drawHand: 0,
    rHandX: -15.0, rHandY: 62.0, rHandZ: 1.0,
    footLX: 6.6, footLZ: 4.0, footLYaw: 0.45, footRX: -6.4, footRZ: -2.5, footRYaw: -0.30,
  })],
  [1.00, aim({
    rootZ: -9.5, rootY: 0, hipY: -4.0, hipPitch: 0.06, hipYaw: -0.16, torsoPitch: 0.05, torsoYaw: -0.22,
    torsoRoll: 0.02, headPitch: -0.02, headYaw: 0.28, bowX: 16.5, bowY: 60.5, bowZ: 13.0, bowYaw: 0.28,
    bowPitch: -0.06, bowRoll: -0.24, pull: 0, fire: 0, halo: 0, volley: 0, drawHand: 0,
    rHandX: -13.0, rHandY: 59.0, rHandZ: 8.0,
    footLX: 6.3, footLZ: 3.4, footLYaw: 0.36, footRX: -6.1, footRZ: -2.2, footRYaw: -0.32,
  })],
];

// ---- Attack step 0 — kris slash + quick arrow loose ------------------------
const P0_WIND = mk({
  rootZ: -1.4, hipY: -3.6, hipPitch: 0.08, hipYaw: 0.10, hipRoll: -0.03,
  torsoPitch: 0.08, torsoYaw: -0.54, torsoRoll: -0.08,
  headPitch: -0.02, headYaw: 0.40, headRoll: 0.02,
  bowX: 20.5, bowY: 60.0, bowZ: 10.0, bowPitch: 0.04, bowYaw: 0.35, bowRoll: -0.30,
  rHandX: -21.5, rHandY: 89.5, rHandZ: 0.0, kris: 1,
  footLX: 6.2, footLZ: 4.2, footLYaw: 0.30, footRX: -6.4, footRZ: -3.6, footRYaw: -0.45,
  poleRx: -1.0, poleRy: 0.15, poleRz: -0.35,
});
const P0_SLASH = mk({
  rootZ: 3.2, hipY: -4.6, hipZ: 0.6, hipPitch: 0.14, hipYaw: -0.20, hipRoll: 0.05,
  torsoPitch: 0.30, torsoYaw: 0.50, torsoRoll: 0.09,
  headPitch: -0.06, headYaw: 0.06, headRoll: 0.02,
  bowX: 20.0, bowY: 62.0, bowZ: 4.0, bowPitch: 0.10, bowYaw: 0.30, bowRoll: -0.40,
  rHandX: 8.0, rHandY: 67.0, rHandZ: 23.0, kris: 1,
  footLX: 6.6, footLZ: 6.4, footLYaw: 0.25, footRX: -6.5, footRZ: -5.2, footRYaw: -0.40, footRPitch: 0.25,
  poleRx: -0.7, poleRy: -0.35, poleRz: -0.6,
});
const P0_FOLLOW = mk({
  rootZ: 3.2, hipY: -4.6, hipZ: 0.6, hipPitch: 0.14, hipYaw: -0.22, hipRoll: 0.05,
  torsoPitch: 0.28, torsoYaw: 0.60, torsoRoll: 0.09,
  headPitch: -0.06, headYaw: 0.04, headRoll: 0.02,
  bowX: 20.0, bowY: 62.0, bowZ: 4.5, bowPitch: 0.10, bowYaw: 0.30, bowRoll: -0.40,
  rHandX: 15.0, rHandY: 61.5, rHandZ: 15.0, kris: 1,
  footLX: 6.6, footLZ: 6.4, footLYaw: 0.25, footRX: -6.5, footRZ: -5.2, footRYaw: -0.40, footRPitch: 0.25,
  poleRx: -0.7, poleRy: -0.35, poleRz: -0.6,
});
const P0_QUICK = {
  rootZ: 2.2, hipY: -3.8, hipPitch: 0.05, hipYaw: -0.20, torsoPitch: 0.04, torsoYaw: -0.34, torsoRoll: -0.02,
  headYaw: 0.56, headPitch: -0.03, bowX: 14.8, bowY: 75.2, bowZ: 28.2, bowYaw: 0.07, bowPitch: -0.05,
  bowRoll: -0.08, drawHand: 1, kris: 0, volley: 0, aura: 0,
  footLX: 6.8, footLZ: 7.0, footLYaw: 0.45, footRX: -6.8, footRZ: -5.0, footRYaw: -0.35,
};
const T_STEP0 = [
  [0.00, P_READY],
  [0.22, P0_WIND],
  [0.36, P0_SLASH],
  [0.48, P0_FOLLOW],
  [0.58, aim(Object.assign({}, P0_QUICK, { pull: 0.30, fire: 0.5, halo: 0.15 }))],
  [0.68, aim(Object.assign({}, P0_QUICK, { pull: 0.95, fire: 1.0, halo: 0.70 }))],
  [0.76, aim(Object.assign({}, P0_QUICK, {
    pull: 0.04, fire: 0.0, halo: 0.48, bowPitch: -0.16, torsoPitch: 0.0, torsoYaw: -0.30,
  }))],
  [0.86, aim({
    rootZ: 1.0, hipY: -2.8, hipPitch: 0.05, hipYaw: -0.10, torsoPitch: 0.03, torsoYaw: -0.14, torsoRoll: 0.02,
    headYaw: 0.26, bowX: 14.5, bowY: 68.0, bowZ: 18.0, bowYaw: 0.22, bowPitch: -0.06, bowRoll: -0.20,
    pull: 0, fire: 0, halo: 0.10, drawHand: 0,
    rHandX: -14.5, rHandY: 61.0, rHandZ: 4.0,
    footLX: 6.4, footLZ: 4.8, footRX: -6.2, footRZ: -3.2, footLYaw: 0.30, footRYaw: -0.32,
  })],
  [1.00, P_READY],
];

// ---- Attack step 1 — spinning kick / bow bash + quick arrow ----------------
const P1_WIND = mk({
  spinFlag: 1, yaw: 0.04, hipY: -5.8, hipPitch: 0.10, hipYaw: 0.15, hipRoll: -0.04,
  torsoPitch: 0.12, torsoYaw: 0.28, torsoRoll: -0.06,
  headPitch: -0.04, headYaw: 0.24, headRoll: 0.04,
  bowX: 10.5, bowY: 65.0, bowZ: 16.5, bowPitch: 0.16, bowYaw: 0.70, bowRoll: 0.35,
  rHandX: -18.5, rHandY: 65.5, rHandZ: 7.0,
  footLX: 9.5, footLY: 17.0, footLZ: 6.0, footLPitch: 0.55, footLYaw: 0.20,
  footRX: -2.4, footRY: 4.65, footRZ: -0.6, footRYaw: -0.25,
  poleLx: 0.6, poleLy: 0.7, poleLz: 0.3, poleRx: -1.0, poleRy: -0.3, poleRz: -0.5,
  kneeLx: 0.7, kneeLy: 0.8, kneeLz: 0.3, kneeRx: -0.25, kneeRy: 0.2, kneeRz: 1.0,
});
const P1_KICK = mk({
  spinFlag: 1, yaw: 0.92, hipY: -2.6, hipPitch: 0.02, hipYaw: 0.40, hipRoll: -0.16,
  torsoPitch: 0.02, torsoYaw: 0.45, torsoRoll: 0.26,
  headPitch: -0.06, headYaw: -0.05, headRoll: -0.06,
  bowX: 8.5, bowY: 72.5, bowZ: 22.0, bowPitch: 0.35, bowYaw: 0.95, bowRoll: 0.85,
  rHandX: -20.5, rHandY: 67.0, rHandZ: -2.0,
  footLX: 7.0, footLY: 32.0, footLZ: 34.0, footLPitch: 0.75, footLYaw: 0.15,
  footRX: -1.4, footRY: 4.65, footRZ: -0.4, footRYaw: -0.25,
  poleLx: 0.4, poleLy: 0.9, poleLz: 0.3, poleRx: -1.0, poleRy: -0.25, poleRz: -0.5,
  kneeLx: 0.45, kneeLy: 0.85, kneeLz: 0.35, kneeRx: -0.25, kneeRy: 0.2, kneeRz: 1.0,
});
const P1_KICK_END = mk({
  spinFlag: 1, yaw: 3.9, hipY: -4.2, hipPitch: 0.08, hipYaw: 0.15, hipRoll: 0.04,
  torsoPitch: 0.08, torsoYaw: 0.10, torsoRoll: 0.08,
  headPitch: -0.04, headYaw: 0.10, headRoll: 0.0,
  bowX: 11.0, bowY: 66.0, bowZ: 18.0, bowPitch: 0.15, bowYaw: 0.80, bowRoll: 0.50,
  rHandX: -18.0, rHandY: 64.0, rHandZ: 6.0,
  footLX: 6.5, footLY: 13.0, footLZ: 12.0, footLPitch: 0.50, footLYaw: 0.2,
  footRX: -2.2, footRY: 4.65, footRZ: -0.5, footRYaw: -0.25,
});
const P1_LAND = aim({
  yaw: TAU, spinFlag: 1, rootZ: 1.5, hipY: -4.0, torsoPitch: 0.03, torsoYaw: -0.36, pull: 0.25, fire: 0.45, halo: 0.12,
  footLZ: 7.6, footRX: -6.8, footRZ: -4.8, footLYaw: 0.42, footRYaw: -0.34,
});
const P1_DRAW = aim({ yaw: TAU, spinFlag: 1, rootZ: 1.5, hipY: -4.0, torsoPitch: 0.03, torsoYaw: -0.36, pull: 1.05, fire: 1.0, halo: 0.82, footLZ: 7.6, footRX: -6.8, footRZ: -4.8, footLYaw: 0.42, footRYaw: -0.34 });
const P1_LOOSE = aim({ yaw: TAU, spinFlag: 1, rootZ: 1.5, pull: 0.04, fire: 0.0, halo: 0.52, bowPitch: -0.16, torsoPitch: 0.0, torsoYaw: -0.34, footLZ: 7.6, footRX: -6.8, footRZ: -4.8, footLYaw: 0.42, footRYaw: -0.34 });
const P1_FOLLOW = aim({
  yaw: TAU, spinFlag: 1, rootZ: 1.0, hipY: -3.0, hipPitch: 0.05, hipYaw: -0.10, torsoPitch: 0.03, torsoYaw: -0.16,
  torsoRoll: 0.02, headYaw: 0.26, bowX: 14.5, bowY: 69.0, bowZ: 18.0, bowYaw: 0.22, bowPitch: -0.06, bowRoll: -0.20,
  pull: 0, fire: 0, halo: 0.15, volley: 0, drawHand: 0, kris: 0,
  rHandX: -14.0, rHandY: 61.0, rHandZ: 4.5,
  footLX: 6.4, footLZ: 4.8, footRX: -6.2, footRZ: -3.2, footLYaw: 0.30, footRYaw: -0.32,
});
const P1_END = mk(Object.assign({}, P_READY, { yaw: TAU, spinFlag: 0 }));
const T_STEP1 = [
  [0.00, P_READY],
  [0.22, P1_WIND],
  [0.34, P1_KICK],
  [0.47, P1_KICK_END],
  [0.57, P1_LAND],
  [0.65, P1_DRAW],
  [0.73, P1_LOOSE],
  [0.85, P1_FOLLOW],
  [1.00, P1_END],
];

// ---- Attack step 2 — twirling arrow step -----------------------------------
const P2_PREP = mk({
  spinFlag: 1, yaw: 0.05, hipY: -3.6, hipPitch: 0.06, hipYaw: 0.06, hipRoll: 0.02,
  torsoPitch: 0.06, torsoYaw: 0.10, torsoRoll: 0.04, headPitch: -0.02, headYaw: 0.22, headRoll: 0.03,
  bowX: 18.0, bowY: 63.0, bowZ: 14.0, bowPitch: 0.55, bowYaw: 0.55, bowRoll: -0.55,
  rHandX: -16.5, rHandY: 62.0, rHandZ: 8.0,
  footLX: 6.0, footLZ: 2.5, footLYaw: 0.25, footRX: -5.6, footRZ: -2.0, footRYaw: -0.30,
});
const P2_TWIRL1 = mk({
  spinFlag: 1, yaw: 1.85, hipY: -2.2, hipPitch: 0.02, hipYaw: 0.20, hipRoll: 0.08,
  torsoPitch: -0.02, torsoYaw: 0.25, torsoRoll: 0.12, headPitch: -0.04, headYaw: 0.10, headRoll: 0.05,
  bowX: 17.0, bowY: 67.0, bowZ: 16.0, bowPitch: 0.55, bowYaw: 1.25, bowRoll: -0.85,
  rHandX: -20.0, rHandY: 68.0, rHandZ: 2.0,
  footLX: 1.6, footLY: 4.65, footLZ: 0.2, footLYaw: 0.10,
  footRX: -9.5, footRY: 17.0, footRZ: 4.5, footRPitch: 0.62, footRYaw: -0.25,
  poleRx: -0.7, poleRy: 0.7, poleRz: 0.4, kneeRx: -0.7, kneeRy: 0.75, kneeRz: 0.35,
});
const P2_TWIRL2 = mk({
  spinFlag: 1, yaw: 4.25, hipY: -2.4, hipPitch: 0.02, hipYaw: 0.15, hipRoll: 0.05,
  torsoPitch: 0.0, torsoYaw: 0.15, torsoRoll: 0.08, headPitch: -0.04, headYaw: 0.12, headRoll: 0.03,
  bowX: 16.0, bowY: 68.0, bowZ: 15.0, bowPitch: -0.35, bowYaw: 1.45, bowRoll: -1.15,
  rHandX: -19.0, rHandY: 66.0, rHandZ: 3.0,
  footLX: 1.4, footLY: 4.65, footLZ: -0.2, footLYaw: 0.10,
  footRX: -8.5, footRY: 14.5, footRZ: 2.0, footRPitch: 0.60, footRYaw: -0.25,
  poleRx: -0.7, poleRy: 0.7, poleRz: 0.4, kneeRx: -0.7, kneeRy: 0.75, kneeRz: 0.35,
});
const P2_LAND = aim({ yaw: TAU, spinFlag: 1, rootZ: 1.6, pull: 0.28, fire: 0.45, halo: 0.12, footLZ: 7.8, footRX: -6.8, footRZ: -4.8, footLYaw: 0.44, footRYaw: -0.34 });
const P2_DRAW = aim({ yaw: TAU, spinFlag: 1, rootZ: 1.8, pull: 1.05, fire: 1.0, halo: 0.85 });
const P2_LOOSE = aim({ yaw: TAU, spinFlag: 1, rootZ: 1.8, pull: 0.04, fire: 0.0, halo: 0.55, bowPitch: -0.17, bowZ: 26.8, torsoPitch: -0.02, torsoYaw: -0.35 });
const P2_FOLLOW = aim({
  yaw: TAU, spinFlag: 1, rootZ: 1.2, hipY: -3.0, hipPitch: 0.05, hipYaw: -0.10, torsoPitch: 0.03,
  torsoYaw: -0.16, torsoRoll: 0.02, headYaw: 0.26, bowX: 14.5, bowY: 69.0, bowZ: 18.0, bowYaw: 0.22,
  bowPitch: -0.06, bowRoll: -0.20, pull: 0, fire: 0, halo: 0.15, volley: 0, drawHand: 0, kris: 0,
  rHandX: -14.0, rHandY: 61.0, rHandZ: 4.5,
  footLX: 6.4, footLZ: 4.8, footRX: -6.2, footRZ: -3.2, footLYaw: 0.32, footRYaw: -0.30,
});
const P2_END = mk(Object.assign({}, P_READY, { yaw: TAU, spinFlag: 0 }));
const T_STEP2 = [
  [0.00, P_READY],
  [0.22, P2_PREP],
  [0.34, P2_TWIRL1],
  [0.47, P2_TWIRL2],
  [0.58, P2_LAND],
  [0.67, P2_DRAW],
  [0.74, P2_LOOSE],
  [0.84, P2_FOLLOW],
  [1.00, P2_END],
];

// Body selendang flow per state: dirA, dirB, amp, len, wave speed, cross frequency, twist
const RIBBON_FLOW = {
  idle: { a: [0.55, -0.50, -0.67], b: [-0.12, -0.56, -0.82], amp: 3.0, len: 1.0, speed: 2.2, k: 5.0, tw: 0.9, ka: 0.35 },
  run: { a: [0.20, 0.14, -1.0], b: [-0.18, 0.30, -0.95], amp: 3.2, len: 1.08, speed: 25.0, k: 5.4, tw: 2.2, ka: 0.25 },
  dash: { a: [0.14, 0.02, -1.0], b: [-0.12, 0.18, -1.0], amp: 2.7, len: 1.1, speed: 32.0, k: 5.6, tw: 2.5, ka: 0.2 },
  attack: { a: [0.48, -0.12, -0.86], b: [-0.18, 0.08, -0.98], amp: 3.4, len: 1.03, speed: 8.0, k: 4.8, tw: 1.5, ka: 0.3 },
  heavy: { a: [0.40, 0.0, -0.92], b: [-0.2, 0.15, -0.98], amp: 3.4, len: 1.04, speed: 10.0, k: 5.0, tw: 1.7, ka: 0.28 },
  ult: { a: [0.62, 0.55, -0.55], b: [-0.50, 0.62, -0.50], amp: 4.2, len: 1.05, speed: 3.8, k: 4.2, tw: 1.0, ka: 0.4 },
  hit: { a: [0.45, 0.25, -0.9], b: [-0.35, 0.35, -0.88], amp: 3.8, len: 1.0, speed: 15.0, k: 5.0, tw: 1.6, ka: 0.35 },
  down: { a: [0.65, -0.35, -0.68], b: [-0.40, -0.38, -0.82], amp: 1.7, len: 0.84, speed: 2.0, k: 4.2, tw: 0.5, ka: 0.3 },
  victory: { a: [0.50, -0.28, -0.80], b: [-0.25, -0.25, -0.90], amp: 3.2, len: 1.0, speed: 3.0, k: 4.8, tw: 0.9, ka: 0.35 },
};

// ---------------------------------------------------------------------------
// Textures (canvas draw functions are pure; actual canvas creation happens
// inside createKenari3D, never at module top level).
// ---------------------------------------------------------------------------
function drawFaceTexture(ctx, W, H, ouch) {
  ctx.clearRect(0, 0, W, H);
  const S = 46, CX = W / 2, CY = H / 2;
  const px = (x) => CX + x * S;
  const py = (y) => CY - y * S;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';

  // soft blush
  for (const side of [-1, 1]) {
    const bx = px(side * 5.15), by = py(-2.45);
    ctx.save(); ctx.translate(bx, by); ctx.scale(1, 0.54);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 2.35 * S);
    g.addColorStop(0, 'rgba(230,118,95,0.55)');
    g.addColorStop(0.55, 'rgba(230,118,95,0.28)');
    g.addColorStop(1, 'rgba(230,118,95,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 2.35 * S, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,225,200,0.55)'; ctx.lineWidth = 5;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(bx - 16 + i * 15, by + 10); ctx.lineTo(bx - 6 + i * 15, by - 12); ctx.stroke();
    }
  }

  if (!ouch) {
    // ---------------- big bright amber eyes ----------------
    for (const side of [-1, 1]) {
      const ex = side * 3.72, ey = 0.62;
      const X = (u) => px(ex + u * side);
      const Y = (v) => py(ey + v);
      const eyePath = () => {
        ctx.beginPath();
        ctx.moveTo(X(2.35), Y(0.16));
        ctx.bezierCurveTo(X(1.75), Y(1.72), X(0.55), Y(2.22), X(-0.55), Y(2.05));
        ctx.bezierCurveTo(X(-1.42), Y(1.90), X(-1.92), Y(1.18), X(-2.05), Y(0.22));
        ctx.bezierCurveTo(X(-1.85), Y(-1.05), X(-0.85), Y(-1.72), X(0.35), Y(-1.78));
        ctx.bezierCurveTo(X(1.42), Y(-1.82), X(2.08), Y(-0.95), X(2.35), Y(0.16));
        ctx.closePath();
      };
      // sclera
      eyePath(); ctx.fillStyle = '#fffaf1'; ctx.fill();
      ctx.save(); eyePath(); ctx.clip();
      // subtle sclera top shade
      const sg = ctx.createLinearGradient(0, Y(2.2), 0, Y(-1.8));
      sg.addColorStop(0, 'rgba(170,115,95,0.34)'); sg.addColorStop(0.35, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg; ctx.fillRect(X(-3), Y(2.6), 6 * S, 5 * S);

      const ix = px(ex + 0.02), iy = py(ey - 0.06);
      // iris base
      const ig = ctx.createRadialGradient(ix, iy + 0.42 * S, 0.12 * S, ix, iy, 1.92 * S);
      ig.addColorStop(0, '#ffe98a');
      ig.addColorStop(0.30, '#ffbe3a');
      ig.addColorStop(0.52, '#e98418');
      ig.addColorStop(0.76, '#a84a0c');
      ig.addColorStop(0.93, '#5f2607');
      ig.addColorStop(1, '#311206');
      ctx.fillStyle = ig;
      ctx.beginPath(); ctx.ellipse(ix, iy, 1.80 * S, 1.92 * S, 0, 0, TAU); ctx.fill();
      // iris rim
      ctx.strokeStyle = '#2b120a'; ctx.lineWidth = 0.17 * S;
      ctx.beginPath(); ctx.ellipse(ix, iy, 1.80 * S, 1.92 * S, 0, 0, TAU); ctx.stroke();
      // iris top shadow
      const ts = ctx.createLinearGradient(0, iy - 1.95 * S, 0, iy + 0.2 * S);
      ts.addColorStop(0, 'rgba(28,10,5,0.62)'); ts.addColorStop(1, 'rgba(28,10,5,0)');
      ctx.save(); ctx.beginPath(); ctx.ellipse(ix, iy, 1.80 * S, 1.92 * S, 0, 0, TAU); ctx.clip();
      ctx.fillStyle = ts; ctx.fillRect(ix - 2 * S, iy - 2 * S, 4 * S, 2.3 * S);
      // lower sun glow crescent
      const lg = ctx.createRadialGradient(ix, iy + 1.22 * S, 0.05 * S, ix, iy + 1.1 * S, 1.25 * S);
      lg.addColorStop(0, 'rgba(255,245,180,0.98)'); lg.addColorStop(0.55, 'rgba(255,206,92,0.65)'); lg.addColorStop(1, 'rgba(255,190,60,0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.ellipse(ix, iy + 1.1 * S, 1.35 * S, 0.86 * S, 0, 0, TAU); ctx.fill();
      // radial iris streaks
      ctx.strokeStyle = 'rgba(92,35,8,0.42)'; ctx.lineWidth = 3.2;
      for (let i = 0; i < 12; i++) {
        const a = i * TAU / 12 + 0.2;
        ctx.beginPath();
        ctx.moveTo(ix + Math.cos(a) * 0.95 * S, iy + Math.sin(a) * 0.98 * S);
        ctx.lineTo(ix + Math.cos(a) * 1.6 * S, iy + Math.sin(a) * 1.68 * S); ctx.stroke();
      }
      // pupil
      ctx.fillStyle = '#190a07';
      ctx.beginPath(); ctx.ellipse(ix, iy + 0.02 * S, 0.66 * S, 0.86 * S, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,170,60,0.5)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(ix, iy + 0.02 * S, 0.72 * S, 0.92 * S, 0, 0, TAU); ctx.stroke();
      ctx.restore();
      // highlights (same upper-left key for both eyes)
      ctx.save();
      ctx.translate(ix - 0.70 * S, iy - 0.72 * S); ctx.rotate(-0.38);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(0, 0, 0.52 * S, 0.64 * S, 0, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath(); ctx.arc(ix + 0.62 * S, iy + 0.66 * S, 0.23 * S, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.arc(ix - 0.2 * S, iy + 0.92 * S, 0.12 * S, 0, TAU); ctx.fill();
      ctx.restore(); // end clip

      // upper lash line
      ctx.strokeStyle = '#1a0e0a'; ctx.lineWidth = 0.50 * S;
      ctx.beginPath();
      ctx.moveTo(X(-2.05), Y(0.28));
      ctx.bezierCurveTo(X(-1.82), Y(1.30), X(-0.62), Y(2.36), X(0.82), Y(2.22));
      ctx.bezierCurveTo(X(1.68), Y(2.10), X(2.30), Y(1.02), X(2.46), Y(0.28));
      ctx.stroke();
      // outer wing lash
      ctx.lineWidth = 0.27 * S;
      ctx.beginPath();
      ctx.moveTo(X(2.28), Y(0.52)); ctx.quadraticCurveTo(X(2.88), Y(1.06), X(3.22), Y(1.62)); ctx.stroke();
      ctx.lineWidth = 0.20 * S;
      ctx.beginPath();
      ctx.moveTo(X(2.36), Y(0.10)); ctx.quadraticCurveTo(X(2.92), Y(0.30), X(3.22), Y(0.62)); ctx.stroke();
      // lower lid hint
      ctx.strokeStyle = 'rgba(52,22,15,0.78)'; ctx.lineWidth = 0.15 * S;
      ctx.beginPath();
      ctx.moveTo(X(-1.25), Y(-1.48)); ctx.quadraticCurveTo(X(0.55), Y(-1.86), X(2.16), Y(-0.72)); ctx.stroke();
      // eyelid crease
      ctx.strokeStyle = 'rgba(124,66,45,0.62)'; ctx.lineWidth = 0.12 * S;
      ctx.beginPath();
      ctx.moveTo(X(-1.15), Y(1.72)); ctx.quadraticCurveTo(X(0.25), Y(2.72), X(1.72), Y(2.22)); ctx.stroke();
    }
    // eyebrows
    ctx.strokeStyle = '#28151a'; ctx.lineWidth = 0.50 * S;
    ctx.beginPath(); ctx.moveTo(px(-6.15), py(4.18)); ctx.quadraticCurveTo(px(-4.05), py(5.02), px(-1.85), py(4.22)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px(1.85), py(4.16)); ctx.quadraticCurveTo(px(4.05), py(5.02), px(6.18), py(4.22)); ctx.stroke();
    // tiny inner brow flicks for a sharp, determined look
    ctx.lineWidth = 0.26 * S;
    ctx.beginPath(); ctx.moveTo(px(-1.9), py(4.22)); ctx.lineTo(px(-1.55), py(3.92)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px(1.9), py(4.16)); ctx.lineTo(px(1.55), py(3.86)); ctx.stroke();

    // ---------------- nose hint (3D nose also exists) ----------------
    ctx.fillStyle = 'rgba(146,82,52,0.40)';
    ctx.beginPath(); ctx.ellipse(px(0.28), py(-1.82), 0.34 * S, 0.15 * S, -0.15, 0, TAU); ctx.fill();

    // ---------------- cheerful open smile ----------------
    const mouth = () => {
      ctx.beginPath();
      ctx.moveTo(px(-2.45), py(-4.08));
      ctx.quadraticCurveTo(px(0.28), py(-5.02), px(3.02), py(-4.18));
      ctx.bezierCurveTo(px(2.92), py(-5.72), px(1.72), py(-6.62), px(0.32), py(-6.70));
      ctx.bezierCurveTo(px(-1.08), py(-6.75), px(-2.10), py(-5.78), px(-2.45), py(-4.08));
      ctx.closePath();
    };
    mouth(); ctx.fillStyle = '#5d1918'; ctx.fill();
    ctx.save(); mouth(); ctx.clip();
    const mg = ctx.createLinearGradient(0, py(-4.2), 0, py(-6.7));
    mg.addColorStop(0, '#7c2220'); mg.addColorStop(0.55, '#571515'); mg.addColorStop(1, '#3d0e10');
    ctx.fillStyle = mg; ctx.fillRect(px(-3), py(-3.8), 6.6 * S, 3.2 * S);
    // tongue
    ctx.fillStyle = '#ff8d79';
    ctx.beginPath(); ctx.ellipse(px(0.42), py(-6.45), 1.42 * S, 0.64 * S, 0.03, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,180,160,0.55)';
    ctx.beginPath(); ctx.ellipse(px(0.25), py(-6.32), 0.62 * S, 0.22 * S, 0.04, 0, TAU); ctx.fill();
    // teeth
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.moveTo(px(-2.7), py(-4.10));
    ctx.quadraticCurveTo(px(0.28), py(-5.02), px(3.25), py(-4.20));
    ctx.lineTo(px(3.1), py(-5.05));
    ctx.quadraticCurveTo(px(0.25), py(-5.78), px(-2.5), py(-4.92));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(150,100,80,0.35)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(px(-2.2), py(-4.88)); ctx.quadraticCurveTo(px(0.25), py(-5.66), px(2.8), py(-4.98)); ctx.stroke();
    ctx.restore();
    // mouth outline
    mouth(); ctx.strokeStyle = '#2b0d0c'; ctx.lineWidth = 0.21 * S; ctx.stroke();
    // smile corners
    ctx.strokeStyle = '#2b0d0c'; ctx.lineWidth = 0.16 * S;
    ctx.beginPath(); ctx.moveTo(px(-2.42), py(-4.05)); ctx.quadraticCurveTo(px(-2.78), py(-3.88), px(-2.98), py(-3.52)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px(3.0), py(-4.15)); ctx.quadraticCurveTo(px(3.34), py(-4.0), px(3.54), py(-3.68)); ctx.stroke();
    // lower lip highlight
    ctx.strokeStyle = 'rgba(255,186,160,0.55)'; ctx.lineWidth = 0.10 * S;
    ctx.beginPath(); ctx.moveTo(px(-0.65), py(-6.9)); ctx.quadraticCurveTo(px(0.35), py(-7.02), px(1.35), py(-6.82)); ctx.stroke();
  } else {
    // ---------------- ouch expression (hit / down) ----------------
    ctx.strokeStyle = '#1a0e0a'; ctx.lineWidth = 0.46 * S;
    ctx.beginPath(); ctx.moveTo(px(-5.55), py(1.62)); ctx.lineTo(px(-2.65), py(0.55)); ctx.lineTo(px(-5.45), py(-0.55)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px(5.55), py(1.62)); ctx.lineTo(px(2.65), py(0.55)); ctx.lineTo(px(5.45), py(-0.55)); ctx.stroke();
    ctx.lineWidth = 0.24 * S;
    ctx.beginPath(); ctx.moveTo(px(-5.25), py(1.45)); ctx.lineTo(px(-6.05), py(2.0)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px(-5.1), py(-0.3)); ctx.lineTo(px(-5.85), py(-0.62)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px(5.25), py(1.45)); ctx.lineTo(px(6.05), py(2.0)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px(5.1), py(-0.3)); ctx.lineTo(px(5.85), py(-0.62)); ctx.stroke();
    // worried/angry brows
    ctx.strokeStyle = '#28151a'; ctx.lineWidth = 0.46 * S;
    ctx.beginPath(); ctx.moveTo(px(-6.1), py(3.55)); ctx.quadraticCurveTo(px(-4.3), py(3.95), px(-2.0), py(4.55)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px(6.1), py(3.55)); ctx.quadraticCurveTo(px(4.3), py(3.95), px(2.0), py(4.55)); ctx.stroke();
    // nose
    ctx.strokeStyle = 'rgba(90,40,26,0.65)'; ctx.lineWidth = 0.14 * S;
    ctx.beginPath(); ctx.moveTo(px(0.0), py(-1.7)); ctx.quadraticCurveTo(px(0.6), py(-2.0), px(0.2), py(-2.25)); ctx.stroke();
    // wincing grin
    const wince = () => {
      ctx.beginPath();
      ctx.moveTo(px(-2.45), py(-4.4));
      ctx.quadraticCurveTo(px(0.28), py(-3.85), px(3.0), py(-4.45));
      ctx.bezierCurveTo(px(2.75), py(-6.45), px(1.55), py(-7.05), px(0.3), py(-7.05));
      ctx.bezierCurveTo(px(-1.05), py(-7.05), px(-2.25), py(-6.3), px(-2.45), py(-4.4));
      ctx.closePath();
    };
    wince(); ctx.fillStyle = '#4f1414'; ctx.fill();
    ctx.save(); wince(); ctx.clip();
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(px(-3), py(-3.7), 6.6 * S, 1.35 * S);
    ctx.fillRect(px(-3), py(-6.2), 6.6 * S, 1.0 * S);
    ctx.fillStyle = '#4f1414';
    ctx.fillRect(px(-3), py(-5.25), 6.6 * S, 0.26 * S);
    // teeth separators
    ctx.strokeStyle = 'rgba(110,70,55,0.45)'; ctx.lineWidth = 5;
    for (const x of [-1.2, 0.1, 1.35]) {
      ctx.beginPath(); ctx.moveTo(px(x), py(-4.2)); ctx.lineTo(px(x), py(-5.3)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px(x + 0.2), py(-5.5)); ctx.lineTo(px(x + 0.2), py(-6.2)); ctx.stroke();
    }
    ctx.restore();
    wince(); ctx.strokeStyle = '#2b0d0c'; ctx.lineWidth = 0.20 * S; ctx.stroke();
  }
}

function drawBatikTexture(ctx, W, H) {
  ctx.fillStyle = '#0f8a80'; ctx.fillRect(0, 0, W, H);
  // vertical cloth bands
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, 'rgba(6,62,66,0.55)'); bg.addColorStop(0.18, 'rgba(58,199,185,0.22)');
  bg.addColorStop(0.5, 'rgba(15,138,128,0)'); bg.addColorStop(0.82, 'rgba(58,199,185,0.18)');
  bg.addColorStop(1, 'rgba(6,62,66,0.55)');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // diagonal parang hints
  ctx.strokeStyle = 'rgba(255,224,138,0.42)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let x = -H; x < W + H; x += 62) {
    ctx.beginPath(); ctx.moveTo(x, H - 18); ctx.quadraticCurveTo(x + 28, H * 0.5, x + H * 0.9, 18); ctx.stroke();
    for (let k = 0; k < 4; k++) {
      const t = 0.2 + k * 0.2, sx = x + H * 0.9 * t, sy = H - 36 * t;
      ctx.beginPath(); ctx.ellipse(sx + 10, sy - 6, 11, 6.5, Math.atan2(-(H - 36), H * 0.9), 0, TAU);
      ctx.fillStyle = 'rgba(255,177,56,0.48)'; ctx.fill();
    }
  }
  // top & bottom gold trims
  ctx.fillStyle = '#ffd96a'; ctx.fillRect(0, 8, W, 9); ctx.fillRect(0, H - 17, W, 9);
  ctx.fillStyle = '#b67818'; ctx.fillRect(0, 17, W, 4); ctx.fillRect(0, H - 21, W, 4);
  // kawung motifs
  const kawung = (cx, cy, r, petal, center) => {
    ctx.fillStyle = petal;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * r * 0.72, cy + Math.sin(a) * r * 0.72, r * 0.68, r * 0.44, a, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = center; ctx.beginPath(); ctx.arc(cx, cy, r * 0.38, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(8,60,62,0.55)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, r * 1.08, 0, TAU); ctx.stroke();
  };
  const xs = [64, 192, 320, 448];
  kawung(xs[0], 64, 27, '#ffe08a', '#f26b38');
  kawung(xs[1], 64, 27, '#ff9a3c', '#0a5f5e');
  kawung(xs[2], 64, 27, '#ffe08a', '#f26b38');
  kawung(xs[3], 64, 27, '#ff9a3c', '#0a5f5e');
  // little ivory dots
  ctx.fillStyle = '#fff3d6';
  for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(128 + i * 64, i % 2 ? 104 : 24, 4, 0, TAU); ctx.fill(); }
}

function drawSelendangTexture(ctx, W, H, scheme) {
  const C = scheme === 'amber'
    ? { bg: '#ffb238', mid: '#ffc65a', edge: '#d98a18', border: '#0f8a80', border2: '#fff3d6', motif: '#0f8a80', motif2: '#fff3d6', dot: '#f26b38' }
    : { bg: '#f26b38', mid: '#ff8a4a', edge: '#c94e17', border: '#ffe08a', border2: '#0f8a80', motif: '#ffe08a', motif2: '#fff3d6', dot: '#0f8a80' };
  const bg = ctx.createLinearGradient(0, 0, W, 0);
  bg.addColorStop(0, C.edge); bg.addColorStop(0.22, C.bg); bg.addColorStop(0.5, C.mid); bg.addColorStop(0.78, C.bg); bg.addColorStop(1, C.edge);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // longitudinal border stripes
  ctx.fillStyle = C.border; ctx.fillRect(9, 0, 11, H); ctx.fillRect(W - 20, 0, 11, H);
  ctx.fillStyle = C.border2; ctx.fillRect(12, 0, 4, H); ctx.fillRect(W - 17, 0, 4, H);
  ctx.fillStyle = 'rgba(26,14,10,0.22)'; ctx.fillRect(26, 0, 3, H); ctx.fillRect(W - 29, 0, 3, H);
  // repeating diamond / kawung chain
  for (let y = 36; y < H; y += 72) {
    const cx = W / 2;
    ctx.save(); ctx.translate(cx, y); ctx.rotate(Math.PI / 4);
    const s = 15;
    ctx.fillStyle = C.motif; ctx.fillRect(-s, -s, 2 * s, 2 * s);
    ctx.fillStyle = C.bg; ctx.fillRect(-s * 0.58, -s * 0.58, s * 1.16, s * 1.16);
    ctx.fillStyle = C.motif2; ctx.beginPath(); ctx.arc(0, 0, s * 0.34, 0, TAU); ctx.fill();
    ctx.restore();
    // side petals
    for (const sgn of [-1, 1]) {
      ctx.fillStyle = C.motif; ctx.beginPath();
      ctx.ellipse(cx + sgn * 34, y + 36, 10, 5.5, sgn * 0.7, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = C.dot;
    ctx.beginPath(); ctx.arc(cx, y + 36, 4.5, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(26,14,10,0.35)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(W, 5); ctx.moveTo(0, H - 5); ctx.lineTo(W, H - 5); ctx.stroke();
}

function drawSunHaloTexture(ctx, W, H) {
  ctx.clearRect(0, 0, W, H);
  const c = W / 2, g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.16, 'rgba(255,248,214,0.98)');
  g.addColorStop(0.30, 'rgba(255,215,110,0.72)');
  g.addColorStop(0.48, 'rgba(255,160,50,0.34)');
  g.addColorStop(0.72, 'rgba(255,105,30,0.12)');
  g.addColorStop(1, 'rgba(255,90,20,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // bright rings
  ctx.strokeStyle = 'rgba(255,248,220,0.88)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(c, c, W * 0.29, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,200,90,0.65)'; ctx.lineWidth = 3;
  ctx.setLineDash([14, 12]); ctx.beginPath(); ctx.arc(c, c, W * 0.38, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(255,180,70,0.45)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(c, c, W * 0.46, 0, TAU); ctx.stroke();
}

function drawSunRaysTexture(ctx, W, H) {
  ctx.clearRect(0, 0, W, H);
  const c = W / 2;
  ctx.save(); ctx.translate(c, c);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, c * 0.5);
  glow.addColorStop(0, 'rgba(255,245,205,0.9)'); glow.addColorStop(0.45, 'rgba(255,190,80,0.35)'); glow.addColorStop(1, 'rgba(255,150,50,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, c * 0.5, 0, TAU); ctx.fill();
  const drawRay = (angle, len, halfW, alpha) => {
    ctx.save(); ctx.rotate(angle);
    const g = ctx.createLinearGradient(0, 0, c * len, 0);
    g.addColorStop(0, 'rgba(255,252,235,' + alpha + ')');
    g.addColorStop(0.35, 'rgba(255,220,125,' + (alpha * 0.82) + ')');
    g.addColorStop(0.8, 'rgba(255,160,55,' + (alpha * 0.28) + ')');
    g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(c * 0.12, -halfW * 0.2);
    ctx.lineTo(c * len, 0);
    ctx.lineTo(c * 0.12, halfW * 0.2);
    ctx.lineTo(c * 0.06, halfW * 0.62);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  };
  for (let i = 0; i < 16; i++) drawRay(i * TAU / 16, i % 2 === 0 ? 0.98 : 0.76, i % 2 === 0 ? 0.42 : 0.30, i % 2 === 0 ? 0.9 : 0.72);
  for (let i = 0; i < 8; i++) drawRay(i * TAU / 8 + 0.2, 0.62, 0.22, 0.55);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------
function bake(geo, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.getAttribute('uv')) {
    const n = g.getAttribute('position').count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  }
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2]));
  const sv = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(s[0], s[1], s[2]);
  const m = new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], p[2]), q, sv);
  g.applyMatrix4(m);
  return g;
}
function normalizeForMerge(geo) {
  // Always normalize: non-indexed, position/normal/uv only (consistent attribute set).
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const pos = g.getAttribute('position');
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
  }
  g.morphAttributes = {};
  g.clearGroups();
  return g;
}
function mergeG(list) {
  const norm = list.filter(Boolean).map(normalizeForMerge);
  const out = mergeGeometries(norm, false);
  if (!out) throw new Error('mergeGeometries failed');
  for (const g of norm) g.dispose();
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
}
function gTube(curve, radius, segs = 20, radial = 7) {
  return new THREE.TubeGeometry(curve, segs, radius, radial, false);
}
function rodGeo(a, b, r, radial = 7) {
  const A = new THREE.Vector3(a[0], a[1], a[2]);
  const B = new THREE.Vector3(b[0], b[1], b[2]);
  const dir = B.clone().sub(A); const len = dir.length();
  const mid = A.clone().add(B).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize());
  const g = new THREE.CylinderGeometry(r, r, len, radial, 1, false);
  g.applyQuaternion(q); g.translate(mid.x, mid.y, mid.z);
  return g;
}
function lockGeo(len, w, dx, depth = 1.8) {
  const s = new THREE.Shape();
  s.moveTo(-w * 0.45, 0);
  s.bezierCurveTo(-w * 0.78, -len * 0.36, -w * 0.25 + dx * 0.55, -len * 0.82, dx, -len);
  s.bezierCurveTo(w * 0.42 + dx * 0.45, -len * 0.62, w * 0.68, -len * 0.28, w * 0.45, 0);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.55, bevelSize: 0.45, bevelSegments: 2, curveSegments: 6 });
}
function flameBladeGeo(len, halfW, waves, depth = 0.7) {
  const s = new THREE.Shape();
  const N = 18;
  const ptsL = [], ptsR = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const y = -u * len;
    const cx = Math.sin(u * Math.PI * waves) * 0.78 * Math.pow(u, 0.55);
    const w = halfW * (1 - Math.pow(u, 1.7) * 0.86) * (u > 0.94 ? (1 - u) / 0.06 : 1);
    ptsL.push([cx - w, y]); ptsR.push([cx + w, y]);
  }
  s.moveTo(ptsL[0][0], ptsL[0][1]);
  for (let i = 1; i < ptsL.length; i++) s.lineTo(ptsL[i][0], ptsL[i][1]);
  for (let i = ptsR.length - 1; i >= 0; i--) s.lineTo(ptsR[i][0], ptsR[i][1]);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.22, bevelSize: 0.2, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -depth / 2);
  return g;
}

// ===========================================================================
// Factory
// ===========================================================================
export function createKenari3D() {
  const group = new THREE.Group();
  group.name = 'kenari3D';

  // ---- Blob shadow (direct child of group, stays on ground) ----------------
  const shadow = blobShadow(30, 13, 0.32);
  shadow.name = 'blobShadow';
  group.add(shadow);

  // ---- Rig root -------------------------------------------------------------
  const rigRoot = new THREE.Group(); rigRoot.name = 'rigRoot'; group.add(rigRoot);

  // ---- Textures -------------------------------------------------------------
  const texFace = canvasTexture(768, 768, (ctx, w, h) => drawFaceTexture(ctx, w, h, false));
  const texFaceOuch = canvasTexture(768, 768, (ctx, w, h) => drawFaceTexture(ctx, w, h, true));
  const texBatik = canvasTexture(512, 128, drawBatikTexture, { repeat: [2, 1], anisotropy: 4 });
  const texSelO = canvasTexture(128, 512, (ctx, w, h) => drawSelendangTexture(ctx, w, h, 'orange'));
  const texSelA = canvasTexture(128, 512, (ctx, w, h) => drawSelendangTexture(ctx, w, h, 'amber'));
  const texHalo = canvasTexture(256, 256, drawSunHaloTexture);
  const texRays = canvasTexture(256, 256, drawSunRaysTexture);
  const ownedTextures = [texFace, texFaceOuch, texBatik, texSelO, texSelA, texHalo, texRays];

  // ---- Materials ------------------------------------------------------------
  const M = {
    skin: toonMat(0xecb781),
    hair: toonMat(0x1d161b),
    hairHi: toonMat(0x51476a),
    gold: toonMat(0xf0b429, { emissive: 0xff7a1a, emissiveIntensity: 0.04 }),
    goldHi: toonMat(0xffd96a, { emissive: 0xff8a1a, emissiveIntensity: 0.06 }),
    goldLo: toonMat(0xb67818),
    teal: toonMat(0x0f8a80),
    tealHi: toonMat(0x3ac7b9, { emissive: 0x0f8a80, emissiveIntensity: 0.22 }),
    tealLo: toonMat(0x0a5f5e),
    pants: toonMat(0x0e5b69),
    pantsLo: toonMat(0x0b4a57),
    boot: toonMat(0x0a3f4b),
    orange: toonMat(0xf26b38, { emissive: 0xff5a12, emissiveIntensity: 0.10 }),
    orangeHi: toonMat(0xffb238, { emissive: 0xff7a1a, emissiveIntensity: 0.08 }),
    wood: toonMat(0x3d271c),
    steel: toonMat(0xe7eff5, { emissive: 0x9fb6c8, emissiveIntensity: 0.22 }),
    batik: toonMat(0xffffff, { map: texBatik }),
    selO: toonMat(0xffffff, { map: texSelO, side: THREE.DoubleSide }),
    selA: toonMat(0xffffff, { map: texSelA, side: THREE.DoubleSide }),
    bunRibO: toonMat(0xf26b38, { side: THREE.DoubleSide, emissive: 0xff5a12, emissiveIntensity: 0.12 }),
    bunRibA: toonMat(0xffb238, { side: THREE.DoubleSide, emissive: 0xff7a1a, emissiveIntensity: 0.10 }),
    ribbonInk: basicMat(INK, { side: THREE.DoubleSide }),
    ink: inkMat(INK),
    face: basicMat(0xffffff, { map: texFace, transparent: true, alphaTest: 0.01, depthWrite: false }),
    faceOuch: basicMat(0xffffff, { map: texFaceOuch, transparent: true, alphaTest: 0.01, depthWrite: false }),
    fireShaft: toonMat(0xff8420, { emissive: 0xff5400, emissiveIntensity: 1.9 }),
    fireHead: toonMat(0xfff0b0, { emissive: 0xffb02a, emissiveIntensity: 2.5 }),
    string: basicMat(0xfff3d0, { toneMapped: false }),
  };
  M.selO.polygonOffset = true; M.selO.polygonOffsetFactor = -2; M.selO.polygonOffsetUnits = -2;
  M.selA.polygonOffset = true; M.selA.polygonOffsetFactor = -2; M.selA.polygonOffsetUnits = -2;
  M.bunRibO.polygonOffset = true; M.bunRibO.polygonOffsetFactor = -2; M.bunRibO.polygonOffsetUnits = -2;
  M.bunRibA.polygonOffset = true; M.bunRibA.polygonOffsetFactor = -2; M.bunRibA.polygonOffsetUnits = -2;

  // helper: add mesh with optional outline
  function addMesh(parent, geo, mat, opts = {}) {
    const m = new THREE.Mesh(geo, mat);
    if (opts.pos) m.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
    if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
    if (opts.scale !== undefined) {
      if (typeof opts.scale === 'number') m.scale.setScalar(opts.scale);
      else m.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
    }
    if (opts.name) m.name = opts.name;
    if (opts.order !== undefined) m.renderOrder = opts.order;
    if (opts.outline) {
      const o = addOutline(m, opts.outline === true ? 1.05 : opts.outline);
      if (opts.outlineOrder !== undefined) o.renderOrder = opts.outlineOrder;
    }
    parent.add(m);
    return m;
  }

  // =========================================================================
  // HIPS / PELVIS / SASH / SHEATHED KERIS / SELENDANG
  // =========================================================================
  const hips = new THREE.Group(); hips.name = 'hips'; hips.position.set(0, 49.5, 0); rigRoot.add(hips);
  hips.rotation.order = 'YXZ';

  // pelvis (fitted teal trousers hip)
  {
    const lathePts = [
      new THREE.Vector2(4.2, -6.2), new THREE.Vector2(7.6, -4.6), new THREE.Vector2(8.4, -1.2),
      new THREE.Vector2(8.1, 2.4), new THREE.Vector2(7.0, 5.4), new THREE.Vector2(6.2, 6.2),
    ];
    const g = new THREE.LatheGeometry(lathePts, 16);
    addMesh(hips, g, M.pants, { name: 'pelvis', scale: [1, 1, 0.8], outline: 1.055 });
  }
  // sash (teal batik wrap)
  {
    const g = new THREE.CylinderGeometry(6.85, 7.15, 5.6, 20, 1, true);
    const sash = addMesh(hips, g, M.batik, { name: 'sash', pos: [0, 6.3, 0], scale: [1, 1, 0.80], order: 1 });
    void sash;
  }
  // gold belt trims + sun buckle + rays (one merged gold mesh)
  {
    const parts = [];
    // top & bottom trims (elliptical rings)
    for (const y of [9.0, 3.6]) {
      const t = new THREE.TorusGeometry(6.95, 0.50, 7, 24);
      parts.push(bake(t, [0, y, 0], [Math.PI / 2, 0, 0], [1, 0.80, 1]));
    }
    // sun buckle disc
    parts.push(bake(new THREE.CylinderGeometry(2.75, 2.75, 0.9, 16), [0, 6.3, 5.45], [Math.PI / 2, 0, 0], 1));
    // rays
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8 + Math.PI / 8;
      const len = i % 2 === 0 ? 1.65 : 1.15;
      const ray = new THREE.ConeGeometry(0.55, len, 4);
      parts.push(bake(ray, [Math.cos(a) * 3.65, 6.3 + Math.sin(a) * 3.65, 5.35], [Math.PI / 2, 0, a - Math.PI / 2], 1));
    }
    // ring around buckle
    const ring = new THREE.TorusGeometry(2.45, 0.34, 6, 20);
    parts.push(bake(ring, [0, 6.3, 6.0], [0, 0, 0], 1));
    const geo = mergeG(parts);
    addMesh(hips, geo, M.gold, { name: 'beltGold', outline: 0 });
  }
  // teal sun-stone buckle
  {
    const gems = [];
    gems.push(bake(new THREE.CylinderGeometry(1.2, 1.2, 0.55, 12), [0, 6.3, 6.05], [Math.PI / 2, 0, 0], 1));
    const geo = mergeG(gems);
    addMesh(hips, geo, M.tealHi, { name: 'beltGem' });
  }

  // sheathed keris at left hip (+X, camera side)
  const sheathGroup = new THREE.Group(); sheathGroup.name = 'sheathedKris';
  sheathGroup.position.set(7.3, 5.6, -1.0);
  sheathGroup.rotation.set(0.26, 0.25, -0.30, 'YXZ');
  hips.add(sheathGroup);
  {
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const u = i / 8;
      const wig = Math.sin(u * Math.PI * 3.2) * 0.85 * Math.min(1, u * 3);
      pts.push(new THREE.Vector3(wig, -u * 21.5, 0.15 * Math.sin(u * 6)));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const gSheath = gTube(curve, 1.08, 22, 7);
    const sheathMesh = addMesh(sheathGroup, gSheath, M.wood, { name: 'krisSheath' });
    const gInk = gTube(curve, 1.66, 22, 7);
    const inkMesh = new THREE.Mesh(gInk, M.ink); inkMesh.renderOrder = -1; sheathMesh.add(inkMesh);
    // gold hilt, guard, pommel, bands
    const goldParts = [];
    goldParts.push(bake(new THREE.CylinderGeometry(1.05, 1.18, 5.6, 9), [0, 3.7, 0.0], [0.05, 0, 0.05], 1));
    goldParts.push(bake(new THREE.SphereGeometry(1.65, 10, 8), [0.25, 6.9, 0.15], [0, 0, 0], [0.92, 1.2, 0.82]));
    goldParts.push(bake(new THREE.ConeGeometry(1.05, 2.3, 7), [-0.45, 8.3, 0.25], [0, 0, 0.65], [1.0, 0.8, 1.0]));
    goldParts.push(bake(new THREE.TorusGeometry(1.35, 0.42, 6, 12), [0, 0.6, 0], [Math.PI / 2, 0, 0], [1.15, 1.0, 1.0]));
    for (const yy of [-4.5, -10.2, -16.0]) {
      const u = -yy / 21.5;
      const wig = Math.sin(u * Math.PI * 3.2) * 0.85 * Math.min(1, u * 3);
      goldParts.push(bake(new THREE.CylinderGeometry(1.42, 1.46, 1.15, 9), [wig, yy, 0.12 * Math.sin(u * 6)], [0, 0, 0.04 * Math.cos(u * 8)], 1));
    }
    addMesh(sheathGroup, mergeG(goldParts), M.gold, { name: 'krisHilt' });
  }

  // =========================================================================
  // TORSO / KEBER / PAULDRONS
  // =========================================================================
  const torso = new THREE.Group(); torso.name = 'torso'; torso.position.set(0, 6.4, 0); hips.add(torso);
  torso.rotation.order = 'YXZ';

  // fitted armored kebaya (gold lathe + petal pauldrons merged)
  {
    const prof = [
      [5.9, 0.0], [6.15, 2.2], [6.9, 5.2], [8.0, 8.4], [8.9, 11.2], [9.35, 13.6], [9.35, 15.6],
      [9.05, 17.6], [8.25, 19.4], [6.8, 21.0], [4.8, 22.2], [2.6, 22.6],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const parts = [];
    parts.push(bake(new THREE.LatheGeometry(prof, 18), [0, 0, 0], [0, 0, 0], [1, 1, 0.72]));
    // petal pauldrons
    for (const s of [-1, 1]) {
      parts.push(bake(new THREE.SphereGeometry(4.6, 14, 9), [s * 11.2, 20.4, -0.2], [0, 0, s * 0.34], [1.14, 0.66, 1.02]));
      // lower layered petal plate
      parts.push(bake(new THREE.SphereGeometry(3.5, 12, 8), [s * 12.3, 18.7, -0.1], [0, 0, s * 0.62], [1.0, 0.50, 0.92]));
    }
    const g = mergeG(parts);
    addMesh(torso, g, M.gold, { name: 'torsoKebaya', outline: 1.045 });
  }
  // skin: neck + V-neck chest opening (merged)
  {
    const parts = [];
    parts.push(bake(new THREE.CapsuleGeometry(3.0, 4.0, 5, 10), [0, 22.8, 0.15], [0.05, 0, 0], 1));
    // V-neck opening plate (narrow rounded V centred around y=18)
    const s = new THREE.Shape();
    s.moveTo(-3.35, 3.7); s.quadraticCurveTo(-3.4, 1.2, -2.5, -0.9);
    s.quadraticCurveTo(-1.4, -2.6, 0.05, -3.45);
    s.quadraticCurveTo(1.55, -2.6, 2.6, -0.9); s.quadraticCurveTo(3.5, 1.2, 3.35, 3.7);
    s.closePath();
    const vg = new THREE.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: true, bevelThickness: 0.28, bevelSize: 0.28, bevelSegments: 2, curveSegments: 6 });
    parts.push(bake(vg, [0, 18.0, 5.5], [-0.27, 0, 0], [1, 1, 1]));
    // small upper chest fill behind V
    parts.push(bake(new THREE.SphereGeometry(3.7, 12, 8), [0, 20.4, 3.2], [0, 0, 0], [1.08, 0.8, 0.62]));
    addMesh(torso, mergeG(parts), M.skin, { name: 'torsoSkin' });
  }
  // gold trims, V lapels, collar, kerosang chain, back crest ring
  {
    const parts = [];
    const lapels = [
      [[-3.65, 21.85, 4.75], [-3.55, 19.9, 5.95], [-3.25, 18.3, 6.68], [-2.15, 16.45, 6.95], [-0.3, 14.55, 6.45]],
      [[3.65, 21.85, 4.75], [3.65, 19.9, 5.95], [3.35, 18.3, 6.68], [2.25, 16.45, 6.95], [0.42, 14.55, 6.45]],
    ];
    for (const pts of lapels) {
      const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      parts.push(bake(gTube(c, 0.48, 16, 6)));
    }
    // collar torus
    parts.push(bake(new THREE.TorusGeometry(4.2, 0.62, 7, 22), [0, 22.25, 0.15], [Math.PI / 2, 0, 0], [1.0, 1.0, 0.82]));
    // kerosang brooches
    parts.push(bake(new THREE.CylinderGeometry(1.15, 1.15, 0.55, 12), [0.35, 12.5, 7.02], [Math.PI / 2, 0, 0], 1));
    parts.push(bake(new THREE.CylinderGeometry(0.95, 0.95, 0.5, 12), [0.15, 9.55, 6.78], [Math.PI / 2 + 0.08, 0, 0], 1));
    parts.push(rodGeo([0.3, 11.6, 7.15], [0.15, 10.5, 7.0], 0.2, 6));
    // armored rib seams
    for (const s of [-1, 1]) {
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 7.6, 17.2, 3.2), new THREE.Vector3(s * 7.4, 12.5, 4.2),
        new THREE.Vector3(s * 6.6, 8.2, 4.0), new THREE.Vector3(s * 5.6, 5.2, 3.5),
      ]);
      parts.push(bake(gTube(c, 0.30, 12, 5)));
    }
    // back crest ring
    parts.push(bake(new THREE.TorusGeometry(2.55, 0.45, 6, 18), [0, 14.6, -6.55], [0, 0, 0], 1));
    addMesh(torso, mergeG(parts), M.gold, { name: 'torsoGoldDecor' });
  }
  // teal gems: pauldron gems, brooch centers, back crest
  {
    const parts = [];
    for (const s of [-1, 1]) parts.push(bake(new THREE.SphereGeometry(1.32, 10, 8), [s * 12.6, 21.0, 2.0], [0, 0, s * 0.3], [1, 0.85, 0.75]));
    parts.push(bake(new THREE.CylinderGeometry(0.62, 0.62, 0.32, 10), [0.35, 12.5, 7.36], [Math.PI / 2, 0, 0], 1));
    parts.push(bake(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 10), [0.15, 9.55, 7.08], [Math.PI / 2 + 0.08, 0, 0], 1));
    parts.push(bake(new THREE.OctahedronGeometry(1.75, 0), [0, 14.6, -6.85], [0, 0, Math.PI / 4], [1.0, 1.0, 0.36]));
    addMesh(torso, mergeG(parts), M.tealHi, { name: 'torsoGems' });
  }

  // =========================================================================
  // HEAD
  // =========================================================================
  const headPivot = new THREE.Group(); headPivot.name = 'headPivot';
  headPivot.position.set(0, 22.8, 0.2); headPivot.rotation.order = 'YXZ';
  torso.add(headPivot);
  const head = new THREE.Group(); head.name = 'head'; head.position.set(0, 12.9, 0.2); headPivot.add(head);

  // skin head + nose + ears (merged)
  {
    const parts = [];
    parts.push(bake(new THREE.SphereGeometry(11.6, 26, 20), [0, 0, 0], [0, 0, 0], [1.0, 1.05, 0.94]));
    parts.push(bake(new THREE.SphereGeometry(1.05, 10, 8), [0, -0.55, 10.95], [0, 0, 0], [0.9, 1.05, 1.15]));
    for (const s of [-1, 1]) parts.push(bake(new THREE.SphereGeometry(1.45, 10, 8), [s * 11.15, -0.55, 0.35], [0, 0, 0], [0.62, 1.15, 0.82]));
    addMesh(head, mergeG(parts), M.skin, { name: 'headSkin', outline: 1.05 });
  }
  // face decals (normal + ouch, toggle visibility)
  {
    const faceGeo = new THREE.SphereGeometry(11.95, 32, 22, Math.PI / 2 - 0.66, 1.32, Math.PI / 2 - 0.75, 1.50);
    const fg = faceGeo; fg.scale(1.0, 1.05, 0.94);
    const faceNormal = addMesh(head, fg, M.face, { name: 'face', order: 3 });
    const faceOuch = addMesh(head, fg, M.faceOuch, { name: 'faceOuch', order: 3 });
    faceOuch.visible = false;
    // keep refs for update via names
    void faceNormal; void faceOuch;
  }
  // hair (cap + high sanggul bun + bangs + side locks merged) & outline
  const BUN = { x: 0, y: 11.1, z: -10.8, r: 5.25 };
  {
    const parts = [];
    parts.push(bake(new THREE.SphereGeometry(12.9, 24, 18), [0, 1.0, -2.2], [0, 0, 0], [1.02, 1.02, 0.98]));
    // sanggul bun: sits high on the back of the crown so it reads as a distinct bun from front 3/4 and back
    parts.push(bake(new THREE.SphereGeometry(BUN.r, 18, 14), [BUN.x, BUN.y, BUN.z], [0.22, 0, 0], [1.06, 1.03, 1.0]));
    // swept bangs
    const locks = [
      [7.0, 3.9, 3.1, [1.5, 10.25, 8.1], [0.06, 0.30, -0.10]],
      [7.1, 4.0, -3.3, [-1.8, 10.15, 8.0], [0.05, -0.30, 0.08]],
      [5.0, 2.7, -1.4, [0.2, 10.65, 8.45], [0.10, 0.0, 0.04]],
      [5.9, 3.0, 1.8, [7.0, 8.9, 5.6], [0.0, 0.62, -0.30]],
      [5.7, 3.0, -1.6, [-7.0, 8.9, 5.6], [0.0, -0.62, 0.30]],
      [7.8, 2.5, -1.0, [10.55, 3.6, 4.3], [0.10, 0.98, 0.04]],
      [7.4, 2.4, 0.9, [-10.55, 3.6, 4.3], [0.10, -0.98, -0.04]],
    ];
    for (const [len, w, dx, p, r] of locks) parts.push(bake(lockGeo(len, w, dx, 1.15), p, r, 1));
    const hairGeo = mergeG(parts);
    addMesh(head, hairGeo, M.hair, { name: 'hair', outline: 1.042 });
  }
  // hair sheen highlights (merged hairHi)
  {
    const parts = [];
    parts.push(bake(lockGeo(3.9, 0.85, 1.5), [1.95, 10.7, 9.15], [0.12, 0.30, -0.10], 0.45));
    parts.push(bake(lockGeo(3.7, 0.8, -1.5), [-1.55, 10.6, 9.05], [0.10, -0.30, 0.08], 0.45));
    parts.push(bake(lockGeo(2.8, 0.65, 0.6), [7.5, 9.05, 6.6], [0.06, 0.62, -0.30], 0.4));
    // bun swirl highlight arcs (on the visible upper/back surface)
    parts.push(bake(new THREE.TorusGeometry(3.3, 0.40, 6, 18, 2.2), [1.15, 15.0, -8.6], [0.85, 0.35, 0.10], [1.0, 0.92, 1.0]));
    parts.push(bake(new THREE.TorusGeometry(2.2, 0.32, 6, 14, 1.6), [1.9, 13.2, -8.05], [0.72, 0.5, -0.35], 1.0));
    // bun base tie arc wrapping the bun root
    parts.push(bake(new THREE.TorusGeometry(4.3, 0.40, 6, 22, 4.2), [0, 9.95, -8.25], [1.12, 0.16, 0.28], [1.0, 1.0, 1.0]));
    addMesh(head, mergeG(parts), M.hairHi, { name: 'hairSheen' });
  }
  // gold hair ornaments: crossed tusuk pins, cunduk flower + finial, earrings
  const FLOWER = [0.35, 15.85, -8.25];
  const PIN1_END = [7.1, 17.5, -9.2];
  {
    const parts = [];
    const F = FLOWER;
    const p1a = [-5.0, 13.4, -12.3], p1b = PIN1_END;
    const p2a = [5.0, 13.2, -12.4], p2b = [-6.2, 17.25, -9.45];
    parts.push(bake(rodGeo(p1a, p1b, 0.46, 7)));
    parts.push(bake(rodGeo(p2a, p2b, 0.46, 7)));
    // ornate pin heads
    parts.push(bake(new THREE.SphereGeometry(1.22, 10, 8), p1b, [0, 0, 0], [1, 1, 0.85]));
    parts.push(bake(new THREE.ConeGeometry(0.8, 1.9, 6), [p1b[0] + 0.7, p1b[1] + 0.95, p1b[2]], [0, 0, -0.55], 1));
    parts.push(bake(new THREE.SphereGeometry(1.15, 10, 8), p2b, [0, 0, 0], [1, 1, 0.85]));
    parts.push(bake(new THREE.ConeGeometry(0.75, 1.8, 6), [p2b[0] - 0.65, p2b[1] + 0.95, p2b[2]], [0, 0, 0.55], 1));
    // cunduk finial leaf rising from the flower (peak ~ local y 17.95 -> world ~108 idle)
    parts.push(bake(new THREE.ConeGeometry(0.98, 3.0, 8), [F[0], 16.5, F[2] - 0.65], [0.10, 0, 0.04], [1.0, 1.0, 0.72]));
    parts.push(bake(new THREE.SphereGeometry(0.68, 8, 6), [F[0] - 0.03, 17.62, F[2] - 0.6], [0, 0, 0], [0.85, 1.15, 0.85]));
    // cunduk flower petals (6) facing camera 3/4 (rotated slightly toward +X)
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6 + 0.22;
      parts.push(bake(new THREE.SphereGeometry(1.0, 10, 8), [F[0] + Math.cos(a) * 1.45, F[1] + Math.sin(a) * 1.45, F[2]], [0, 0.32, a], [1.28, 0.76, 0.44]));
    }
    parts.push(bake(new THREE.SphereGeometry(1.15, 10, 8), [F[0] + 0.15, F[1], F[2] + 0.42], [0, 0.32, 0], [1.0, 1.0, 0.55]));
    // earrings
    for (const s of [-1, 1]) {
      parts.push(bake(new THREE.SphereGeometry(1.12, 9, 7), [s * 11.35, -4.15, 0.85], [0, 0, 0], [1.0, 1.1, 0.62]));
      parts.push(bake(new THREE.SphereGeometry(0.8, 9, 7), [s * 11.5, -6.2, 0.95], [0, 0, 0], [1.0, 1.15, 0.8]));
    }
    addMesh(head, mergeG(parts), M.gold, { name: 'headOrnaments' });
    // teal gems
    const gems = [];
    gems.push(bake(new THREE.SphereGeometry(0.64, 10, 8), [F[0] + 0.25, F[1], F[2] + 0.88], [0, 0.32, 0], [1, 1, 0.55]));
    gems.push(bake(new THREE.SphereGeometry(0.58, 8, 6), [PIN1_END[0] + 0.05, PIN1_END[1] - 0.05, PIN1_END[2] + 0.95], [0, 0, 0], [1, 1, 0.6]));
    for (const s of [-1, 1]) gems.push(bake(new THREE.SphereGeometry(0.5, 8, 6), [s * 11.55, -7.3, 1.03], [0, 0, 0], [1, 1.15, 0.8]));
    addMesh(head, mergeG(gems), M.tealHi, { name: 'headGems' });
  }
  // small orange ribbon knot at the base of the bun
  {
    const parts = [];
    parts.push(bake(new THREE.SphereGeometry(1.45, 10, 8), [1.0, 9.9, -11.4], [0, 0, 0.4], [1.25, 0.82, 0.75]));
    parts.push(bake(new THREE.SphereGeometry(1.25, 10, 8), [-1.1, 9.7, -11.5], [0, 0, -0.45], [1.2, 0.8, 0.7]));
    addMesh(head, mergeG(parts), M.orange, { name: 'bunKnot' });
  }

  // =========================================================================
  // ARMS (shoulder -> elbow -> wrist chains, solved with IK each frame)
  // =========================================================================
  const L1 = 14.5, L2 = 14.0;
  function buildArm(side) { // side = +1 left (bow), -1 right (draw / kris)
    const shoulder = new THREE.Group(); shoulder.name = side > 0 ? 'shoulderL' : 'shoulderR';
    shoulder.position.set(side * 11.2, 20.5, 0.0); shoulder.rotation.order = 'YXZ';
    torso.add(shoulder);
    // upper arm: gold armored sleeve capsule
    addMesh(shoulder, new THREE.CapsuleGeometry(2.92, 8.66, 6, 12), M.gold, {
      name: side > 0 ? 'upperArmL' : 'upperArmR', pos: [0, -L1 / 2, 0], outline: 1.065,
    });
    // teal sleeve band
    addMesh(shoulder, new THREE.TorusGeometry(3.02, 0.46, 6, 16), M.teal, {
      pos: [0, -8.6, 0], rot: [Math.PI / 2, 0, 0], name: side > 0 ? 'sleeveBandL' : 'sleeveBandR',
    });
    // small gold highlight cuff ridge
    addMesh(shoulder, new THREE.TorusGeometry(2.98, 0.32, 5, 14), M.goldHi, { pos: [0, -10.6, 0], rot: [Math.PI / 2, 0, 0] });
    const elbow = new THREE.Group(); elbow.name = side > 0 ? 'elbowL' : 'elbowR';
    elbow.position.set(0, -L1, 0); elbow.rotation.order = 'YXZ'; shoulder.add(elbow);
    // skin forearm
    addMesh(elbow, new THREE.CapsuleGeometry(2.42, 9.16, 6, 12), M.skin, {
      name: side > 0 ? 'forearmL' : 'forearmR', pos: [0, -L2 / 2, 0], outline: 1.07,
    });
    // gold bracer cuff
    addMesh(elbow, new THREE.CylinderGeometry(2.72, 2.96, 6.0, 12), M.gold, {
      name: side > 0 ? 'bracerL' : 'bracerR', pos: [0, -10.8, 0],
    });
    // teal bracer band
    addMesh(elbow, new THREE.TorusGeometry(2.78, 0.4, 6, 14), M.teal, { pos: [0, -9.3, 0], rot: [Math.PI / 2, 0, 0] });
    // hand
    const wrist = new THREE.Group(); wrist.name = side > 0 ? 'wristL' : 'wristR';
    wrist.position.set(0, -L2, 0); wrist.rotation.order = 'YXZ'; elbow.add(wrist);
    addMesh(wrist, new THREE.SphereGeometry(2.72, 12, 10), M.skin, {
      name: side > 0 ? 'handL' : 'handR', scale: [1.0, 1.06, 1.04], outline: 1.075,
    });
    // knuckle gold plate
    addMesh(wrist, new THREE.SphereGeometry(1.5, 8, 6), M.gold, { pos: [0, 0.7, 1.75], scale: [1.25, 0.7, 0.6] });
    return { shoulder, elbow, wrist };
  }
  const armL = buildArm(+1);
  const armR = buildArm(-1);

  // drawn kris in right hand (child of right wrist, hidden by default)
  const krisHand = new THREE.Group(); krisHand.name = 'krisHand';
  krisHand.position.set(0, -2.4, 0.6); krisHand.rotation.set(0.0, 0.0, 0.0, 'YXZ');
  armR.wrist.add(krisHand);
  {
    const bladeGeo = flameBladeGeo(21.5, 1.35, 3.6, 0.7);
    const blade = addMesh(krisHand, bladeGeo, M.steel, { name: 'krisBlade' });
    addOutline(blade, [1.22, 1.012, 2.8]);
    const goldParts = [];
    // hilt behind hand
    goldParts.push(bake(new THREE.CylinderGeometry(1.05, 0.9, 4.6, 9), [0, 2.2, 0], [0, 0, 0], 1));
    goldParts.push(bake(new THREE.SphereGeometry(1.4, 9, 7), [0.5, 4.6, 0], [0, 0, -0.4], [1.0, 1.15, 0.85]));
    // guard
    goldParts.push(bake(new THREE.TorusGeometry(1.25, 0.55, 6, 12), [0, -0.1, 0], [Math.PI / 2, 0, 0], [1.2, 1.0, 1.0]));
    goldParts.push(bake(new THREE.SphereGeometry(0.85, 8, 6), [0, 0.6, 0.65], [0, 0, 0], 1));
    addMesh(krisHand, mergeG(goldParts), M.gold, { name: 'krisHandHilt' });
    krisHand.visible = false;
  }

  // =========================================================================
  // BOW "KENCANA" (bowPivot child of torso; explicit aim transform per frame)
  // =========================================================================
  const bowPivot = new THREE.Group(); bowPivot.name = 'bowPivot'; bowPivot.rotation.order = 'YXZ'; torso.add(bowPivot);
  const TIP_Y = 52.4, TIP_Z = -3.0, GRIP_Z = 0.7;
  let drawHalo, arrowRoot, volleyRoot, stringTop, stringBot;
  {
    // limbs (top & bottom curves in YZ plane, recurve)
    const topPts = [
      [0, 1.2, GRIP_Z], [0, 8.0, 0.2], [0, 18.0, -2.9], [0, 29.0, -6.6],
      [0, 39.5, -8.4], [0, 47.5, -7.0], [0, 52.4, -3.0],
    ];
    const mkLimb = (sgn) => new THREE.CatmullRomCurve3(topPts.map((p) => new THREE.Vector3(p[0], p[1] * sgn, p[2])));
    const curveTop = mkLimb(1), curveBot = mkLimb(-1);
    const limbs = mergeG([
      bake(gTube(curveTop, 1.32, 30, 8)), bake(gTube(curveBot, 1.32, 30, 8)),
      // sturdy riser block at grip
      bake(new THREE.CapsuleGeometry(1.9, 13.5, 5, 10), [0, 0.0, 0.45], [0, 0, 0], [1.0, 1.0, 1.15]),
    ]);
    addMesh(bowPivot, limbs, M.gold, { name: 'bowLimbs', outline: 1.045 });

    // dark-gold bamboo nodes + tip caps
    const nodeParts = [];
    const nodeTs = [0.15, 0.28, 0.43, 0.60, 0.77, 0.90];
    for (const sgn of [-1, 1]) {
      const curve = sgn > 0 ? curveTop : curveBot;
      for (const t of nodeTs) {
        const p = curve.getPoint(t), tan = curve.getTangent(t);
        const q = new THREE.Quaternion().setFromUnitVectors(UP, tan);
        const ring = new THREE.CylinderGeometry(1.68, 1.68, 1.25, 9);
        ring.applyQuaternion(q); ring.translate(p.x, p.y, p.z);
        nodeParts.push(ring.index ? ring.toNonIndexed() : ring);
      }
      // recurve finial tip
      const tip = curve.getPoint(1);
      nodeParts.push(bake(new THREE.SphereGeometry(1.75, 10, 8), [tip.x, tip.y, tip.z], [0, 0, 0], [0.9, 1.15, 0.9]));
    }
    addMesh(bowPivot, mergeG(nodeParts), M.goldLo, { name: 'bowBambooNodes' });

    // teal wraps: grip, limb wraps, medallion stones
    const wrapParts = [];
    wrapParts.push(bake(new THREE.CylinderGeometry(2.35, 2.35, 13.5, 12), [0, 0, 0.35], [0, 0, 0], [1.0, 1.0, 1.12]));
    for (const sgn of [-1, 1]) {
      const curve = sgn > 0 ? curveTop : curveBot;
      for (const t of [0.33, 0.52, 0.70, 0.84]) {
        const p = curve.getPoint(t), tan = curve.getTangent(t);
        const q = new THREE.Quaternion().setFromUnitVectors(UP, tan);
        const wrap = new THREE.CylinderGeometry(1.62, 1.62, 2.6, 9);
        wrap.applyQuaternion(q); wrap.translate(p.x, p.y, p.z);
        wrapParts.push(wrap.index ? wrap.toNonIndexed() : wrap);
      }
    }
    // medallion teal stones on both sides
    for (const s of [-1, 1]) wrapParts.push(bake(new THREE.CylinderGeometry(1.05, 1.05, 0.5, 12), [s * 2.04, 10.8, 0.25], [0, 0, Math.PI / 2], 1));
    addMesh(bowPivot, mergeG(wrapParts), M.teal, { name: 'bowWraps' });

    // goldHi sun medallions + rays + grip collars + finial leaves
    const decoParts = [];
    for (const s of [-1, 1]) {
      decoParts.push(bake(new THREE.CylinderGeometry(2.65, 2.65, 0.75, 18), [s * 1.78, 10.8, 0.25], [0, 0, Math.PI / 2], 1));
      for (let i = 0; i < 8; i++) {
        const a = i * TAU / 8;
        const len = i % 2 === 0 ? 1.75 : 1.2;
        const ray = new THREE.ConeGeometry(0.46, len, 4);
        ray.rotateX(a); // radial in the YZ plane around the medallion
        ray.translate(s * 2.12, 10.8 + Math.cos(a) * 3.25, 0.25 + Math.sin(a) * 3.25);
        decoParts.push(ray.index ? ray.toNonIndexed() : ray);
      }
      // grip collars
      decoParts.push(bake(new THREE.TorusGeometry(2.3, 0.46, 6, 16), [0, 6.9, 0.42], [Math.PI / 2, 0, 0], [1, 1.05, 1]));
      decoParts.push(bake(new THREE.TorusGeometry(2.3, 0.46, 6, 16), [0, -6.9, 0.42], [Math.PI / 2, 0, 0], [1, 1.05, 1]));
    }
    // small leaf finials at tips
    for (const sgn of [-1, 1]) {
      const tip = curveTop.getPoint(1); // y positive; mirror y for bottom
      decoParts.push(bake(new THREE.ConeGeometry(1.1, 3.2, 6), [0, sgn * (TIP_Y + 1.2), TIP_Z + 0.6], [sgn * 0.6, 0, 0], [0.8, 1, 0.8]));
      void tip;
    }
    addMesh(bowPivot, mergeG(decoParts), M.goldHi, { name: 'bowGoldDecor' });

    // bow string (two unit cylinders stretched each frame)
    const strGeo = new THREE.CylinderGeometry(0.22, 0.22, 1, 6);
    stringTop = addMesh(bowPivot, strGeo, M.string, { name: 'bowStringTop' });
    stringBot = addMesh(bowPivot, strGeo, M.string, { name: 'bowStringBot' });
    stringTop.frustumCulled = false; stringBot.frustumCulled = false;

    // ---- blazing fire arrow (hidden by default) ----
    arrowRoot = new THREE.Group(); arrowRoot.name = 'fireArrow'; arrowRoot.visible = false; bowPivot.add(arrowRoot);
    {
      // bold shaft + twin flame fletchings
      const shaftParts = [];
      const shaft = new THREE.CylinderGeometry(0.62, 0.62, 33.0, 8);
      shaft.rotateX(Math.PI / 2); shaft.translate(0, 0, 16.5);
      shaftParts.push(shaft.index ? shaft.toNonIndexed() : shaft);
      for (const s of [-1, 1]) {
        const fin = new THREE.BoxGeometry(0.34, 3.4, 7.0);
        fin.rotateX(s * 0.34); fin.translate(0, s * 1.65, 5.2);
        shaftParts.push(fin.index ? fin.toNonIndexed() : fin);
      }
      addMesh(arrowRoot, mergeG(shaftParts), M.fireShaft, { name: 'fireArrowShaft' });
      // blazing flame head (broad cone + bright inner core + side barbs)
      const headParts = [];
      const headCone = new THREE.ConeGeometry(2.95, 10.5, 6);
      headCone.rotateX(Math.PI / 2); headCone.translate(0, 0, 37.75);
      headParts.push(headCone.index ? headCone.toNonIndexed() : headCone);
      const innerCone = new THREE.ConeGeometry(1.35, 13.0, 6);
      innerCone.rotateX(Math.PI / 2); innerCone.translate(0, 0, 39.0);
      headParts.push(innerCone.index ? innerCone.toNonIndexed() : innerCone);
      for (const s of [-1, 1]) {
        const barb = new THREE.ConeGeometry(1.15, 5.2, 5);
        barb.rotateX(Math.PI / 2); barb.translate(0, s * 2.15, 33.6);
        headParts.push(barb.index ? barb.toNonIndexed() : barb);
      }
      addMesh(arrowRoot, mergeG(headParts), M.fireHead, { name: 'fireArrowHead' });
      // glow sprites (kept small so the arrow silhouette reads clearly)
      const g1 = glowSprite(0xff8a1e, 22, 0.55); g1.position.set(0, 0, 33.5); arrowRoot.add(g1);
      const g2 = glowSprite(0xffe08a, 8, 0.6); g2.position.set(0, 0, 41.0); arrowRoot.add(g2);
      arrowRoot.userData.glow = [g1, g2];
    }
    // ---- extra volley arrows for heavy (hidden by default) ----
    volleyRoot = new THREE.Group(); volleyRoot.name = 'volleyArrows'; volleyRoot.visible = false; bowPivot.add(volleyRoot);
    {
      const oneArrow = (rake) => {
        const parts = [];
        const sh = new THREE.CylinderGeometry(0.6, 0.6, 28.0, 7); sh.rotateX(Math.PI / 2); sh.translate(0, 0, 14.0);
        parts.push(sh.index ? sh.toNonIndexed() : sh);
        const hd = new THREE.ConeGeometry(2.35, 9.2, 5); hd.rotateX(Math.PI / 2); hd.translate(0, 0, 32.2);
        parts.push(hd.index ? hd.toNonIndexed() : hd);
        const g = mergeG(parts);
        g.rotateX(rake);
        return g;
      };
      addMesh(volleyRoot, oneArrow(0.24), M.fireShaft, { name: 'volleyArrowUp' });
      addMesh(volleyRoot, oneArrow(-0.24), M.fireShaft, { name: 'volleyArrowDown' });
      addMesh(volleyRoot, oneArrow(0.12), M.fireHead, { name: 'volleyArrowUp2' });
      addMesh(volleyRoot, oneArrow(-0.12), M.fireHead, { name: 'volleyArrowDown2' });
    }
    // ---- draw halo (blazing halo around arrow) ----
    drawHalo = new THREE.Group(); drawHalo.name = 'drawHalo'; drawHalo.visible = false; bowPivot.add(drawHalo);
    {
      const rays = new THREE.Sprite(new THREE.SpriteMaterial({
        map: texRays, color: new THREE.Color(0xffc04a), transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false,
      }));
      rays.scale.set(64, 64, 1); rays.renderOrder = 6; drawHalo.add(rays);
      const disc = new THREE.Sprite(new THREE.SpriteMaterial({
        map: texHalo, color: new THREE.Color(0xffd27a), transparent: true, opacity: 0.7,
        blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false,
      }));
      disc.scale.set(32, 32, 1); disc.renderOrder = 5; drawHalo.add(disc);
      const core = glowSprite(0xffe08a, 14, 0.5); core.renderOrder = 7; drawHalo.add(core);
      drawHalo.position.set(0, 0.35, 0);
      drawHalo.userData = { rays, disc, core };
    }
  }

  // =========================================================================
  // LEGS (children of rigRoot, solved with IK against ground/foot targets)
  // =========================================================================
  const TH_LEN = 22.0, SH_LEN = 21.0;
  function buildLeg(side) {
    const leg = new THREE.Group(); leg.name = side > 0 ? 'legL' : 'legR'; leg.rotation.order = 'YXZ'; rigRoot.add(leg);
    addMesh(leg, new THREE.CapsuleGeometry(3.55, 14.9, 6, 12), M.pants, {
      name: side > 0 ? 'thighL' : 'thighR', pos: [0, -TH_LEN / 2, 0], outline: 1.06,
    });
    const knee = new THREE.Group(); knee.name = side > 0 ? 'kneeL' : 'kneeR';
    knee.position.set(0, -TH_LEN, 0); knee.rotation.order = 'YXZ'; leg.add(knee);
    addMesh(knee, new THREE.CapsuleGeometry(2.8, 15.4, 6, 12), M.pantsLo, {
      name: side > 0 ? 'shinL' : 'shinR', pos: [0, -SH_LEN / 2, 0], outline: 1.06,
    });
    // gold knee guard (kite shield) with outline
    {
      const s = new THREE.Shape();
      s.moveTo(0, 4.25); s.quadraticCurveTo(2.4, 2.6, 3.15, 0.45); s.quadraticCurveTo(2.5, -2.2, 0, -4.4);
      s.quadraticCurveTo(-2.5, -2.2, -3.15, 0.45); s.quadraticCurveTo(-2.4, 2.6, 0, 4.25);
      s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.32, bevelSegments: 2, curveSegments: 5 });
      addMesh(knee, g, M.gold, { name: side > 0 ? 'kneeGuardL' : 'kneeGuardR', pos: [0, -0.4, 2.55], outline: 1.09 });
      addMesh(knee, new THREE.OctahedronGeometry(1.22, 0), M.tealHi, {
        name: side > 0 ? 'kneeGemL' : 'kneeGemR', pos: [0, -0.5, 4.45], rot: [0, 0, Math.PI / 4], scale: [1.0, 1.28, 0.42],
      });
    }
    // gold anklet cuff + bells (merged)
    {
      const parts = [];
      parts.push(bake(new THREE.CylinderGeometry(3.05, 3.25, 2.8, 12), [0, -18.8, 0], [0, 0, 0], 1));
      const bellPos = side > 0
        ? [[3.3, -20.2, 1.3], [1.2, -20.9, -2.6], [-2.6, -20.6, 1.9]]
        : [[-3.3, -20.2, 1.3], [-1.2, -20.9, -2.6], [2.6, -20.6, 1.9]];
      for (const bp of bellPos) {
        parts.push(bake(new THREE.SphereGeometry(1.36, 10, 8), bp, [0, 0, 0], [1.0, 1.05, 1.0]));
        // little slit
        parts.push(bake(new THREE.BoxGeometry(1.2, 0.16, 0.28), [bp[0], bp[1] - 0.85, bp[2] + 0.85], [0.3, 0, 0], 1));
      }
      addMesh(knee, mergeG(parts), M.gold, { name: side > 0 ? 'ankletL' : 'ankletR' });
    }
    const foot = new THREE.Group(); foot.name = side > 0 ? 'footL' : 'footR';
    foot.position.set(0, -SH_LEN, 0); foot.rotation.order = 'YXZ'; knee.add(foot);
    knee.footGroup = foot;
    // boot (toe extends toward +Z, sole bottom at local y ~ -4.65)
    {
      const parts = [];
      parts.push(bake(new THREE.SphereGeometry(2.82, 14, 10), [0, -1.15, 0.0], [0, 0, 0], [1.0, 1.05, 1.08]));
      parts.push(bake(new THREE.SphereGeometry(2.9, 16, 10), [0, -2.32, 4.7], [0, 0, 0], [1.0, 0.805, 1.76]));
      parts.push(bake(new THREE.SphereGeometry(2.75, 12, 9), [0, -2.30, -0.55], [0, 0, 0], [0.96, 0.845, 0.95]));
      // gold toe accent strip
      addMesh(foot, mergeG(parts), M.boot, { name: side > 0 ? 'bootL' : 'bootR', outline: 1.065 });
      const toe = new THREE.TorusGeometry(2.45, 0.42, 6, 14, Math.PI);
      toe.rotateY(Math.PI / 2); // arc across the toe
      const tm = addMesh(foot, toe, M.gold, { name: side > 0 ? 'toeCapL' : 'toeCapR', pos: [0, -2.25, 7.0], rot: [0, 0, 0], scale: [1.0, 1.0, 1.3] });
      void tm;
    }
    return { leg, knee, foot };
  }
  const legL = buildLeg(+1), legR = buildLeg(-1);

  // =========================================================================
  // DYNAMIC RIBBONS (2 body selendang + 2 bun ribbons)
  // =========================================================================
  function makeRibbon(parent, opts) {
    const { n = 8, w0, w1, tail = 4.0, mapMat, anchor, name } = opts;
    const vCount = 2 * (n + 1) + 1;
    const colorPos = new Float32Array(vCount * 3), inkPos = new Float32Array(vCount * 3);
    const colorNor = new Float32Array(vCount * 3), inkNor = new Float32Array(vCount * 3);
    const uv = new Float32Array(vCount * 2);
    const idx = [];
    for (let i = 0; i <= n; i++) {
      const v = i / n;
      uv[(2 * i) * 2] = 0; uv[(2 * i) * 2 + 1] = v;
      uv[(2 * i + 1) * 2] = 1; uv[(2 * i + 1) * 2 + 1] = v;
      if (i < n) {
        const a = 2 * i, b = 2 * i + 1, c = 2 * (i + 1), d = 2 * (i + 1) + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    uv[(2 * (n + 1)) * 2] = 0.5; uv[(2 * (n + 1)) * 2 + 1] = 1.04;
    idx.push(2 * n, 2 * n + 1, 2 * (n + 1));
    const mkGeo = (pos, nor) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setIndex(idx);
      return g;
    };
    const cGeo = mkGeo(colorPos, colorNor), iGeo = mkGeo(inkPos, inkNor);
    const cMesh = new THREE.Mesh(cGeo, mapMat); cMesh.name = name; cMesh.frustumCulled = false; cMesh.renderOrder = 2;
    const iMesh = new THREE.Mesh(iGeo, M.ribbonInk); iMesh.name = name + 'Ink'; iMesh.frustumCulled = false; iMesh.renderOrder = 1;
    parent.add(iMesh, cMesh);
    return { n, w0, w1, tail, anchor, colorPos, inkPos, colorNor, inkNor, cGeo, iGeo, cAttr: cGeo.getAttribute('position'), iAttr: iGeo.getAttribute('position'), cNAttr: cGeo.getAttribute('normal'), iNAttr: iGeo.getAttribute('normal') };
  }
  // Update ribbon vertices in the parent's local space (no allocations)
  function updateRibbon(rib, dx, dy, dz, amp, crossK, phase, twist0, twistRate, twistAmp, lenScale, time, length, ph) {
    let dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
    // sideRef = normalized (1, 0.25, 0.35); waveAxis = normalize(cross(dir, sideRef))
    const sx = 0.9205, sy = 0.2301, sz = 0.3222;
    let wx = dy * sz - dz * sy, wy = dz * sx - dx * sz, wz = dx * sy - dy * sx;
    let wl = Math.hypot(wx, wy, wz) || 1; wx /= wl; wy /= wl; wz /= wl;
    // base width dir = cross(waveAxis, dir)
    let bx = wy * dz - wz * dy, by = wz * dx - wx * dz, bz = wx * dy - wy * dx;
    let bl = Math.hypot(bx, by, bz) || 1; bx /= bl; by /= bl; bz /= bl;
    // binormal = cross(dir, baseWidth)
    const nx = dy * bz - dz * by, ny = dz * bx - dx * bz, nz = dx * by - dy * bx;
    const N = rib.n, arc = length * lenScale;
    const posC = rib.colorPos, posI = rib.inkPos, norC = rib.colorNor, norI = rib.inkNor;
    let lastX = 0, lastY = 0, lastZ = 0;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const env = Math.pow(u, 1.08);
      const wave = (Math.sin(phase - u * crossK * 1.5 + ph) + 0.28 * Math.sin(phase * 0.63 - u * crossK * 2.7 + ph * 1.7 + 1.2)) * amp * env;
      const fb = u * 0.14 * amp * Math.sin(phase * 0.7 + ph + u * 1.2); // slight forward/back billow
      const px = rib.anchor[0] + dx * arc * u + wx * wave + bx * fb;
      const py = rib.anchor[1] + dy * arc * u + wy * wave + by * fb;
      const pz = rib.anchor[2] + dz * arc * u + wz * wave + bz * fb;
      const ang = twist0 + twistRate * u + twistAmp * Math.sin(phase * 0.8 - u * 3.6 + ph * 0.9);
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const wdx = bx * ca + nx * sa, wdy = by * ca + ny * sa, wdz = bz * ca + nz * sa;
      const w = lerp(rib.w0, rib.w1, Math.pow(u, 0.85));
      const hw = w * 0.5, hwi = hw + 0.95;
      const li = (2 * i) * 3, ri = (2 * i + 1) * 3;
      posC[li] = px + wdx * hw; posC[li + 1] = py + wdy * hw; posC[li + 2] = pz + wdz * hw;
      posC[ri] = px - wdx * hw; posC[ri + 1] = py - wdy * hw; posC[ri + 2] = pz - wdz * hw;
      posI[li] = px + wdx * hwi; posI[li + 1] = py + wdy * hwi; posI[li + 2] = pz + wdz * hwi;
      posI[ri] = px - wdx * hwi; posI[ri + 1] = py - wdy * hwi; posI[ri + 2] = pz - wdz * hwi;
      // normal = cross(dir, widthDir)
      let nnx = dy * wdz - dz * wdy, nny = dz * wdx - dx * wdz, nnz = dx * wdy - dy * wdx;
      const nl = Math.hypot(nnx, nny, nnz) || 1; nnx /= nl; nny /= nl; nnz /= nl;
      norC[li] = norC[ri] = norI[li] = norI[ri] = nnx;
      norC[li + 1] = norC[ri + 1] = norI[li + 1] = norI[ri + 1] = nny;
      norC[li + 2] = norC[ri + 2] = norI[li + 2] = norI[ri + 2] = nnz;
      lastX = px; lastY = py; lastZ = pz;
    }
    // swallowtail tip extends along dir
    const tIdx = (2 * (N + 1)) * 3;
    const tailL = rib.tail * lenScale;
    posC[tIdx] = lastX + dx * tailL; posC[tIdx + 1] = lastY + dy * tailL; posC[tIdx + 2] = lastZ + dz * tailL;
    posI[tIdx] = lastX + dx * (tailL + 1.0); posI[tIdx + 1] = lastY + dy * (tailL + 1.0); posI[tIdx + 2] = lastZ + dz * (tailL + 1.0);
    norC[tIdx] = norC[0]; norC[tIdx + 1] = norC[1]; norC[tIdx + 2] = norC[2];
    norI[tIdx] = norI[0]; norI[tIdx + 1] = norI[1]; norI[tIdx + 2] = norI[2];
    void time;
    rib.cAttr.needsUpdate = true; rib.iAttr.needsUpdate = true;
    rib.cNAttr.needsUpdate = true; rib.iNAttr.needsUpdate = true;
  }

  const ribSelA = makeRibbon(hips, {
    n: 11, w0: 7.6, w1: 4.4, tail: 4.2, mapMat: M.selO, anchor: [2.6, 6.4, -5.35], name: 'selendangA',
  });
  const ribSelB = makeRibbon(hips, {
    n: 11, w0: 6.3, w1: 3.7, tail: 3.6, mapMat: M.selA, anchor: [-2.7, 6.1, -5.45], name: 'selendangB',
  });
  const ribBunA = makeRibbon(head, {
    n: 6, w0: 2.8, w1: 1.45, tail: 2.0, mapMat: M.bunRibO, anchor: [0.95, 10.1, -15.4], name: 'bunRibbonA',
  });
  const ribBunB = makeRibbon(head, {
    n: 6, w0: 2.5, w1: 1.3, tail: 1.8, mapMat: M.bunRibA, anchor: [-0.95, 9.9, -15.55], name: 'bunRibbonB',
  });

  // =========================================================================
  // SUN AURA (child of rigRoot, hidden by default, shown in ult)
  // =========================================================================
  const sunAura = new THREE.Group(); sunAura.name = 'sunAura'; sunAura.visible = false;
  sunAura.position.set(0, 80, -12); rigRoot.add(sunAura);
  {
    const rays = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texRays, color: new THREE.Color(0xffc552), transparent: true, opacity: 0.0,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, toneMapped: false,
    }));
    rays.scale.set(150, 150, 1); rays.renderOrder = 1; sunAura.add(rays);
    const disc = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texHalo, color: new THREE.Color(0xffd166), transparent: true, opacity: 0.0,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, toneMapped: false,
    }));
    disc.scale.set(118, 118, 1); disc.renderOrder = 2; sunAura.add(disc);
    const core = glowSprite(0xfff0b8, 62, 0.0); core.renderOrder = 3; sunAura.add(core);
    sunAura.userData = { rays, disc, core };
  }

  // =========================================================================
  // RUNTIME STATE, IK SOLVER, UPDATE
  // =========================================================================
  const cur = mk();
  const target = mk();
  let initialized = false;
  let curFaceOuch = 0;
  let curSpinFlag = 0;
  let curDrawHand = 0;
  const curRHand = new THREE.Vector3(-12.5, 58.5, 9.0);
  const camSmoothed = { fire: 0, halo: 0, aura: 0, volley: 0, kris: 0 };

  // scratch
  const S = {
    v1: new THREE.Vector3(), v2: new THREE.Vector3(), v3: new THREE.Vector3(), v4: new THREE.Vector3(),
    v5: new THREE.Vector3(), v6: new THREE.Vector3(), v7: new THREE.Vector3(),
    q1: new THREE.Quaternion(), q2: new THREE.Quaternion(), q3: new THREE.Quaternion(), q4: new THREE.Quaternion(),
    q5: new THREE.Quaternion(), q6: new THREE.Quaternion(), q7: new THREE.Quaternion(),
    e1: new THREE.Euler(0, 0, 0, 'YXZ'), e2: new THREE.Euler(0, 0, 0, 'YXZ'), e3: new THREE.Euler(0, 0, 0, 'YXZ'),
    e4: new THREE.Euler(0, 0, 0, 'YXZ'),
  };
  const colStringRest = new THREE.Color(0xfff3d0);
  const colStringHot = new THREE.Color(0xffb238);
  const qHips = S.q1, qTorso = S.q2, qTorsoRoot = S.q3, invQTorsoRoot = S.q4;
  const qBowRoot = S.q5, bowQuatTorso = S.q6, qTmp = S.q7;
  const pBowRoot = S.v1, pTorsoPosRoot = S.v2, pNockRoot = S.v3, pTmp = S.v4, pTmp2 = S.v5;
  const pHandRoot = S.v6, pHandTorso = S.v7;
  const pCurRHand = new THREE.Vector3();

  // Solve a 2-bone chain between rootPos and target in the solver frame.
  // Writes jointPos, dir1 (upper), dir2 (lower) and returns clamped reach.
  function ik2(rootPos, targetPos, l1, l2, pole, outDir1, outDir2, outJoint) {
    const vd = pTmp, vp = pTmp2;
    vd.subVectors(targetPos, rootPos);
    let d = vd.length();
    if (d < 1e-4) { vd.set(0, -1, 0); d = 1e-4; } else vd.multiplyScalar(1 / d);
    const dd = clamp(d, Math.abs(l1 - l2) + 0.03, l1 + l2 - 0.03);
    const cosA = clamp((l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    vp.copy(pole).addScaledVector(vd, -pole.dot(vd));
    if (vp.lengthSq() < 1e-5) {
      vp.set(1, 0, 0).addScaledVector(vd, -vd.x);
      if (vp.lengthSq() < 1e-5) vp.set(0, 0, 1).addScaledVector(vd, -vd.z);
    }
    vp.normalize();
    outJoint.copy(rootPos).addScaledVector(vd, l1 * cosA).addScaledVector(vp, l1 * sinA);
    outDir1.subVectors(outJoint, rootPos).normalize();
    outDir2.copy(rootPos).addScaledVector(vd, dd).sub(outJoint).normalize();
  }

  // reusable IK temporaries
  const ikTmp = {
    dir1: new THREE.Vector3(), dir2: new THREE.Vector3(), joint: new THREE.Vector3(),
    root: new THREE.Vector3(), target: new THREE.Vector3(), pole: new THREE.Vector3(),
    qU: new THREE.Quaternion(), qLw: new THREE.Quaternion(), qFootDes: new THREE.Quaternion(),
    qInv: new THREE.Quaternion(),
  };
  function orientBone(group, parentQ, qParent, dir) {
    ikTmp.qU.setFromUnitVectors(DOWN, dir);
    if (qParent) {
      ikTmp.qInv.copy(qParent).invert();
      group.quaternion.copy(ikTmp.qInv).multiply(ikTmp.qU);
    } else {
      group.quaternion.copy(ikTmp.qU);
    }
    if (parentQ) parentQ.copy(ikTmp.qU);
    else parentQ.copy(ikTmp.qU);
  }

  function placeString(mesh, ax, ay, az, bx, by, bz, thick) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz) || 1e-4;
    mesh.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
    ikTmp.dir1.set(dx / len, dy / len, dz / len);
    mesh.quaternion.setFromUnitVectors(UP, ikTmp.dir1);
    mesh.scale.set(thick, len, thick);
  }

  // ---- per-state target pose computation (mutates target, no allocations) ---
  function computeTarget(anim, time) {
    const state = (anim && anim.state) || 'idle';
    const t = anim && Number.isFinite(anim.t) ? anim.t : 0;
    const moveT = anim && Number.isFinite(anim.moveT) ? anim.moveT : time;
    const attackT = anim && Number.isFinite(anim.attackT) ? clamp(anim.attackT, 0, 1) : 0.4;
    let step = anim && Number.isFinite(anim.attackStep) ? Math.floor(anim.attackStep) : 0;
    step = ((step % 4) + 4) % 4;

    if (state === 'run') {
      copyPose(target, P_RUN);
      const ph = moveT * 34.0;
      const sn = Math.sin(ph), cs = Math.cos(ph);
      target.footLZ = 1.5 + 19.0 * sn; target.footRZ = -1.5 - 19.0 * sn;
      target.footLX = 5.8 + 2.5 * sn; target.footRX = -5.8 + 2.5 * sn;
      target.footLY = 4.65 + 13.0 * Math.max(0, cs); target.footRY = 4.65 + 13.0 * Math.max(0, -cs);
      target.footLPitch = -0.30 * Math.max(0, cs) + 0.55 * Math.max(0, -sn);
      target.footRPitch = -0.30 * Math.max(0, -cs) + 0.55 * Math.max(0, sn);
      target.hipY = -4.2 - 1.1 * Math.abs(cs);
      target.hipRoll = 0.06 * sn;
      target.hipYaw = 0.08 - 0.10 * sn;
      target.hipZ = 2.0;
      target.torsoYaw = -0.24 + 0.24 * sn;
      target.torsoPitch = 0.36 + 0.035 * sn;
      target.torsoRoll = -0.045 * sn;
      target.headPitch = -0.36 + 0.02 * sn;
      target.headYaw = 0.22;
      target.bowX = 18.0 + 0.8 * sn; target.bowY = 62.5 + 1.6 * Math.abs(sn); target.bowZ = 14.0 + 3.0 * sn;
      target.bowRoll = -0.28 + 0.05 * Math.sin(ph * 2);
      target.bowPitch = 0.52;
      target.rHandX = -13.5 + 1.4 * sn;
      target.rHandY = 63.0 + 1.4 * Math.abs(cs) + 1.4 * Math.max(0, sn);
      target.rHandZ = 9.0 + 15.0 * sn;
      return state;
    }
    if (state === 'dash') {
      copyPose(target, P_DASH);
      const ph = time * 21.0;
      target.torsoPitch += 0.015 * Math.sin(ph);
      target.bowY += 0.55 * Math.sin(ph * 1.2);
      target.rHandY += 0.6 * Math.sin(ph + 0.5);
      target.headPitch += 0.012 * Math.sin(ph);
      return state;
    }
    if (state === 'heavy') {
      evalTimeline(target, T_HEAVY, attackT);
      return state;
    }
    if (state === 'attack') {
      if (step === 0) evalTimeline(target, T_STEP0, attackT);
      else if (step === 1) evalTimeline(target, T_STEP1, attackT);
      else if (step === 2) evalTimeline(target, T_STEP2, attackT);
      else evalTimeline(target, T_STEP3, attackT);
      return state;
    }
    if (state === 'hit') {
      copyPose(target, P_HIT);
      target.rootX += 0.35 * Math.sin(time * 31.0);
      target.torsoPitch += 0.018 * Math.sin(time * 27.0);
      target.headRoll += 0.03 * Math.sin(time * 29.0);
      return state;
    }
    if (state === 'down') {
      copyPose(target, P_DOWN);
      const s = Math.sin(time * 1.7);
      target.torsoPitch += 0.018 * s; target.headPitch += 0.025 * s; target.hipY += 0.25 * s;
      return state;
    }
    if (state === 'victory') {
      copyPose(target, P_VICTORY);
      const w = Math.sin(time * 3.0), w2 = Math.sin(time * 2.1 + 0.4);
      target.hipY += 0.45 * w;
      target.bowY += 1.25 * w2; target.bowRoll += 0.03 * w; target.bowX += 0.3 * w2;
      target.torsoYaw += 0.02 * Math.sin(time * 1.4);
      target.headRoll += 0.025 * w2;
      target.rHandY += 0.3 * w;
      return state;
    }
    if (state === 'ult') {
      copyPose(target, P_ULT);
      const w = Math.sin(time * 2.4), w2 = Math.sin(time * 2.0 + 0.4), w3 = Math.sin(time * 1.6);
      target.rootY = 10.0 + 1.3 * w;
      target.bowY += 0.9 * Math.sin(time * 2.4 + 0.6);
      target.bowPitch += 0.02 * w3; target.bowYaw += 0.03 * Math.sin(time * 1.3);
      target.torsoPitch += 0.02 * w3; target.headRoll += 0.03 * Math.sin(time * 1.7);
      target.footLY += 0.7 * Math.sin(time * 2.4 + 0.4); target.footRY += 0.7 * Math.sin(time * 2.4 - 0.6);
      target.pull = 1.1 + 0.04 * Math.sin(time * 4.2);
      return state;
    }
    // idle
    copyPose(target, P_READY);
    const s = Math.sin(time * 2.3), s2 = Math.sin(time * 1.7 + 0.6), s3 = Math.sin(time * 1.25 + 0.2);
    target.hipY += 0.45 * s;
    target.torsoPitch += 0.012 * s; target.torsoRoll += 0.010 * s2; target.torsoYaw += 0.012 * s3;
    target.headRoll += 0.014 * s2; target.headYaw += 0.022 * Math.sin(time * 1.35);
    target.bowY += 0.7 * s + 0.35 * s2; target.bowX += 0.25 * s3;
    target.bowRoll += 0.014 * Math.sin(time * 1.8); target.bowPitch += 0.010 * s2;
    target.rHandY += 0.45 * s; target.rHandZ += 0.35 * s2;
    return state;
  }

  // ---- update ---------------------------------------------------------------
  function update(anim, dt, timeArg) {
    const time = Number.isFinite(timeArg) ? timeArg : (anim && Number.isFinite(anim.time) ? anim.time : (anim && Number.isFinite(anim.t) ? anim.t : 0));
    let dtc = Number.isFinite(dt) ? clamp(dt, 0, 0.05) : 1 / 60;
    if (dtc <= 0) dtc = 1 / 60;
    const state = computeTarget(anim || {}, time);
    const attackT = anim && Number.isFinite(anim.attackT) ? clamp(anim.attackT, 0, 1) : 0.4;

    // --- damp pose fields toward target ---
    const isAttack = state === 'attack' || state === 'heavy';
    const lambdaBody = state === 'idle' ? 10.5 : state === 'victory' ? 10.0 : state === 'down' ? 11.0 : state === 'hit' ? 20.0
      : isAttack ? 21.0 : state === 'dash' ? 22.0 : state === 'run' ? 68.0 : 11.0;
    const kBody = initialized ? 1 - Math.exp(-lambdaBody * dtc) : 1;
    const kFire = initialized ? 1 - Math.exp(-24.0 * dtc) : 1;
    const kSpin = initialized ? 1 - Math.exp(-24.0 * dtc) : 1;
    if (!initialized) {
      for (let i = 0; i < DAMP_KEYS.length; i++) cur[DAMP_KEYS[i]] = target[DAMP_KEYS[i]];
    } else {
      for (let i = 0; i < DAMP_KEYS.length; i++) {
        const k = DAMP_KEYS[i];
        const kk = (k === 'fire' || k === 'volley') ? kFire : kBody;
        cur[k] += (target[k] - cur[k]) * kk;
      }
    }
    // yaw with special handling for continuous spins
    if (!initialized) { cur.yaw = target.yaw; curSpinFlag = target.spinFlag; }
    else if (target.spinFlag) {
      cur.yaw += (target.yaw - cur.yaw) * kSpin;
      curSpinFlag = 1;
    } else {
      if (curSpinFlag) { cur.yaw = wrapAngle(cur.yaw); curSpinFlag = 0; }
      const diff = wrapAngle(target.yaw - cur.yaw);
      cur.yaw += diff * kBody;
    }
    cur.drawHand = target.drawHand;
    cur.faceOuch = target.faceOuch;
    cur.rootX = cur.rootX; // no-op clarity
    // clamp subtle drifts
    cur.pull = Math.max(0, cur.pull);

    // face expression
    if (curFaceOuch !== cur.faceOuch) {
      curFaceOuch = cur.faceOuch;
      const fN = head.getObjectByName('face'), fO = head.getObjectByName('faceOuch');
      if (fN && fO) { fN.visible = !curFaceOuch; fO.visible = !!curFaceOuch; }
    }

    // --- root ---
    rigRoot.position.set(cur.rootX, cur.rootY, cur.rootZ);
    rigRoot.rotation.set(0, cur.yaw, 0);
    // shadow tracks hop softly (still local to group, never moves group.position)
    const lift = clamp(cur.rootY / 12, 0, 1);
    const shScale = 1 - 0.24 * lift;
    shadow.scale.set(30 * shScale, 13 * shScale, 1);
    shadow.material.opacity = 0.32 * (1 - 0.3 * lift);

    // --- hips ---
    hips.position.set(cur.hipX, 49.5 + cur.hipY, cur.hipZ);
    S.e1.set(cur.hipPitch, cur.hipYaw, cur.hipRoll, 'YXZ');
    qHips.setFromEuler(S.e1);
    hips.quaternion.copy(qHips);

    // --- torso ---
    torso.position.set(0, 6.4, 0);
    S.e2.set(cur.torsoPitch, cur.torsoYaw, cur.torsoRoll, 'YXZ');
    qTorso.setFromEuler(S.e2);
    torso.quaternion.copy(qTorso);
    qTorsoRoot.copy(qHips).multiply(qTorso);
    invQTorsoRoot.copy(qTorsoRoot).invert();
    pTorsoPosRoot.set(0, 6.4, 0).applyQuaternion(qHips).add(hips.position);

    // --- head ---
    S.e3.set(cur.headPitch, cur.headYaw, cur.headRoll, 'YXZ');
    headPivot.quaternion.setFromEuler(S.e3);

    // --- bow transform (specified in rigRoot space, converted into torso space) ---
    pBowRoot.set(cur.bowX, cur.bowY, cur.bowZ);
    S.e4.set(cur.bowPitch, cur.bowYaw, cur.bowRoll, 'YXZ');
    qBowRoot.setFromEuler(S.e4);
    bowQuatTorso.copy(invQTorsoRoot).multiply(qBowRoot);
    bowPivot.position.copy(pBowRoot).sub(pTorsoPosRoot).applyQuaternion(invQTorsoRoot);
    bowPivot.quaternion.copy(bowQuatTorso);

    // string, arrow, halo
    const zNock = TIP_Z - cur.pull * 16.0;
    const strThick = 1.0 + clamp(cur.pull, 0, 1.3) * 0.35 + Math.min(1, cur.fire) * 0.25;
    placeString(stringTop, 0, TIP_Y, TIP_Z, 0, 0, zNock, strThick);
    placeString(stringBot, 0, -TIP_Y, TIP_Z, 0, 0, zNock, strThick);
    const hot = clamp(cur.fire * 0.75 + cur.pull * 0.25, 0, 1);
    M.string.color.copy(colStringRest).lerp(colStringHot, hot);
    M.gold.emissiveIntensity = 0.04 + Math.min(1.2, cur.fire) * 0.42;
    M.goldHi.emissiveIntensity = 0.06 + Math.min(1.2, cur.fire) * 0.50;
    M.bowGlow = M.gold.emissiveIntensity;

    // fire arrow visibility + scale
    const arrowScale = 0.72 + 0.34 * clamp(cur.pull / 1.15, 0, 1.2) + 0.08 * clamp(cur.fire - 1, 0, 1);
    const fireVis = cur.fire > 0.035;
    if (arrowRoot.visible !== fireVis) arrowRoot.visible = fireVis;
    if (fireVis) {
      arrowRoot.position.set(0, 0.35, zNock + 0.55);
      arrowRoot.scale.setScalar(arrowScale);
      const fglow = arrowRoot.userData.glow;
      if (fglow) {
        const pulse = 0.88 + 0.12 * Math.sin(time * 17.0);
        fglow[0].material.opacity = clamp(0.16 + cur.fire * 0.36, 0, 0.72) * pulse;
        fglow[0].scale.setScalar(18 + cur.fire * 5);
        fglow[1].material.opacity = clamp(0.14 + cur.fire * 0.32, 0, 0.7);
        fglow[1].scale.setScalar(6.5 + cur.fire * 2);
      }
      M.fireShaft.emissiveIntensity = 1.5 + cur.fire * 0.8 + 0.15 * Math.sin(time * 15);
      M.fireHead.emissiveIntensity = 2.1 + cur.fire * 0.9 + 0.2 * Math.sin(time * 19 + 1);
    }
    // volley arrows (heavy fan)
    const volleyVis = cur.volley > 0.38 && fireVis;
    if (volleyRoot.visible !== volleyVis) volleyRoot.visible = volleyVis;
    if (volleyVis) {
      volleyRoot.position.set(0, 0.35, zNock + 0.55);
      const vs = 0.86 + 0.14 * cur.volley + 0.04 * Math.sin(time * 13);
      volleyRoot.scale.setScalar(vs);
    }
    // draw halo around the arrow
    const haloVis = cur.halo > 0.03;
    if (drawHalo.visible !== haloVis) drawHalo.visible = haloVis;
    if (haloVis) {
      const hs = clamp(cur.halo, 0, 1.6);
      // halo hugs the forward half of the arrow; the flame head pokes past it
      drawHalo.position.set(0, 0.35, zNock + 0.55 + 29 * arrowScale);
      const pulse = 0.9 + 0.1 * Math.sin(time * 9.5);
      const ud = drawHalo.userData;
      const rays = ud.rays, disc = ud.disc, core = ud.core;
      rays.scale.setScalar((24 + 20 * hs) * pulse);
      rays.material.opacity = clamp(0.10 + 0.42 * hs, 0, 0.80);
      rays.material.rotation = time * 0.9;
      disc.scale.setScalar((17 + 14 * hs) * pulse);
      disc.material.opacity = clamp(0.07 + 0.34 * hs, 0, 0.72);
      core.scale.setScalar(6.5 + 6.5 * hs);
      core.material.opacity = clamp(0.04 + 0.24 * hs, 0, 0.6);
    }
    // sun aura (ult)
    const auraVis = cur.aura > 0.03;
    if (sunAura.visible !== auraVis) sunAura.visible = auraVis;
    if (auraVis) {
      const au = clamp(cur.aura, 0, 1.4);
      const pulse = 0.92 + 0.08 * Math.sin(time * 3.6);
      const ud = sunAura.userData;
      sunAura.scale.setScalar((0.55 + 0.55 * au) * pulse);
      sunAura.position.set(0, 80 + 4 * Math.sin(time * 2.4), -12);
      ud.rays.material.opacity = clamp(au * 0.86, 0, 0.9);
      ud.rays.material.rotation = time * 0.32;
      ud.disc.material.opacity = clamp(au * 0.72, 0, 0.82);
      ud.core.material.opacity = clamp(0.14 + au * 0.42, 0, 0.72);
    }

    // --- arms IK (torso-local space) ---
    // nock / draw hand target in root space
    pNockRoot.set(0, 0.35, zNock + 1.15).applyQuaternion(qBowRoot).add(pBowRoot);
    const wantKris = target.kris > 0.5;
    if (initialized) {
      const kR = 1 - Math.exp(-22.0 * dtc);
      if (wantKris) pCurRHand.lerp(pTmp.set(target.rHandX, target.rHandY, target.rHandZ), kR);
      else if (cur.drawHand) pCurRHand.lerp(pNockRoot, kR);
      else pCurRHand.lerp(pTmp.set(cur.rHandX, cur.rHandY, cur.rHandZ), kR);
    } else {
      if (target.kris > 0.5) pCurRHand.set(target.rHandX, target.rHandY, target.rHandZ);
      else if (target.drawHand) pCurRHand.copy(pNockRoot);
      else pCurRHand.set(target.rHandX, target.rHandY, target.rHandZ);
    }
    pCurRHand.copy(pCurRHand); cur.drawHand = cur.drawHand; // (kept simple)

    // left bow hand target (slightly below/forward of grip center)
    pTmp.set(0, -0.6, 0.55).applyQuaternion(qBowRoot).add(pBowRoot);
    solveArm(armL, +1, pTmp, ikTmp.pole.set(cur.poleLx, cur.poleLy, cur.poleLz));
    // right hand target: nock while drawing, otherwise ready/guard/kris
    const rightRoot = pTmp.copy(pCurRHand);
    // If drawHand is true, keep hand glued to nock target even while bow moves
    if (!wantKris && cur.drawHand) rightRoot.copy(pNockRoot);
    solveArm(armR, -1, rightRoot, ikTmp.pole.set(cur.poleRx, cur.poleRy, cur.poleRz));

    // kris visibility
    const krisVis = cur.kris > 0.5;
    if (krisHand.visible !== krisVis) { krisHand.visible = krisVis; sheathGroup.visible = !krisVis; }

    // --- legs IK (rigRoot-local space) ---
    solveLeg(legL, +1, cur.footLX, cur.footLY, cur.footLZ, cur.footLPitch, cur.footLYaw, cur.footLRoll, cur.kneeLx, cur.kneeLy, cur.kneeLz);
    solveLeg(legR, -1, cur.footRX, cur.footRY, cur.footRZ, cur.footRPitch, cur.footRYaw, cur.footRRoll, cur.kneeRx, cur.kneeRy, cur.kneeRz);

    // --- ribbons ---
    const flowKey = state === 'attack' ? 'attack' : state;
    const fl = RIBBON_FLOW[flowKey] || RIBBON_FLOW.idle;
    const sp = state === 'run' ? 25.0 : fl.speed;
    const aPhase = time * sp;
    const bPhase = time * sp + 1.7;
    updateRibbon(ribSelA, fl.a[0], fl.a[1], fl.a[2], fl.amp, fl.k, aPhase, fl.tw, 0.36, fl.ka, fl.len, time, 54.0, 0.0);
    updateRibbon(ribSelB, fl.b[0], fl.b[1], fl.b[2], fl.amp * 0.92, fl.k * 0.9, bPhase, -fl.tw * 0.8, -0.30, fl.ka, fl.len, time, 46.0, 1.7);
    // bun ribbons (small, flutter behind bun; state-driven)
    let bdx = 0.16, bdy = -0.55, bdz = -0.82, bamp = 2.2, bsp = 3.0, btw = 0.55, blen = 1.0;
    if (state === 'run' || state === 'dash') { bdx = 0.1; bdy = 0.28; bdz = -0.96; bamp = 2.6; bsp = 21.0; btw = 1.8; blen = 1.15; }
    else if (state === 'ult') { bdx = 0.35; bdy = 0.42; bdz = -0.72; bamp = 2.8; bsp = 4.2; btw = 1.1; blen = 1.15; }
    else if (state === 'attack' || state === 'heavy') { bdx = 0.2; bdy = -0.15; bdz = -0.92; bamp = 2.8; bsp = 9.0; btw = 1.4; blen = 1.08; }
    else if (state === 'hit') { bdx = 0.3; bdy = 0.15; bdz = -0.88; bamp = 3.0; bsp = 14.0; btw = 1.4; blen = 1.05; }
    else if (state === 'down') { bdx = 0.35; bdy = -0.45; bdz = -0.72; bamp = 1.3; bsp = 2.0; btw = 0.4; blen = 0.86; }
    else if (state === 'victory') { bdx = 0.25; bdy = -0.32; bdz = -0.85; bamp = 2.4; bsp = 3.2; btw = 0.8; blen = 1.02; }
    updateRibbon(ribBunA, bdx, bdy, bdz, bamp, 3.2, time * bsp, btw, 0.28, 0.35, blen, time, 15.0, 0.0);
    updateRibbon(ribBunB, -bdx * 0.9, bdy * 0.9, bdz, bamp * 0.9, 3.0, time * bsp + 1.4, -btw * 0.85, -0.24, 0.35, blen, time, 13.0, 1.4);

    initialized = true;
    void state; void attackT; void camSmoothed;
  }

  // Arm solver: targetRoot is in rigRoot space; convert to torso-local and solve.
  function solveArm(arm, side, targetRoot, poleHintTorso) {
    // convert target root -> torso local
    ikTmp.target.copy(targetRoot).sub(pTorsoPosRoot).applyQuaternion(invQTorsoRoot);
    ikTmp.root.copy(arm.shoulder.position);
    ik2(ikTmp.root, ikTmp.target, L1, L2, poleHintTorso, ikTmp.dir1, ikTmp.dir2, ikTmp.joint);
    // upper arm
    ikTmp.qU.setFromUnitVectors(DOWN, ikTmp.dir1);
    arm.shoulder.quaternion.copy(ikTmp.qU);
    // lower arm
    ikTmp.qLw.setFromUnitVectors(DOWN, ikTmp.dir2);
    ikTmp.qInv.copy(ikTmp.qU).invert();
    arm.elbow.quaternion.copy(ikTmp.qInv).multiply(ikTmp.qLw);
    // slight wrist stabilization
    arm.wrist.quaternion.identity();
  }

  // Leg solver: target in rigRoot-local space.
  function solveLeg(leg, side, fx, fy, fz, pitch, yaw, roll, kx, ky, kz) {
    // hip socket in rigRoot space from hips transform
    ikTmp.root.set(side * 5.35, -2.1, 0.0).applyQuaternion(qHips).add(hips.position);
    ikTmp.target.set(fx, fy, fz);
    ikTmp.pole.set(kx, ky, kz);
    ik2(ikTmp.root, ikTmp.target, TH_LEN, SH_LEN, ikTmp.pole, ikTmp.dir1, ikTmp.dir2, ikTmp.joint);
    const legNode = leg.leg, kneeNode = leg.knee;
    legNode.position.copy(ikTmp.root);
    // thigh
    ikTmp.qU.setFromUnitVectors(DOWN, ikTmp.dir1);
    legNode.quaternion.copy(ikTmp.qU);
    // shin
    ikTmp.qLw.setFromUnitVectors(DOWN, ikTmp.dir2);
    ikTmp.qInv.copy(ikTmp.qU).invert();
    kneeNode.quaternion.copy(ikTmp.qInv).multiply(ikTmp.qLw);
    // foot desired orientation in root space -> local to shin
    ikTmp.qFootDes.setFromEuler(S.e1.set(pitch, yaw, roll, 'YXZ'));
    // qFoot = qLw * qLocal  => qLocal = inv(qLw) * qFootDes
    ikTmp.qInv.copy(ikTmp.qLw).invert();
    kneeNode.footGroup.quaternion.copy(ikTmp.qInv).multiply(ikTmp.qFootDes);
  }

  // initial update (snap) so the rig is posed as soon as it is created
  update({ state: 'idle', time: 0, moveT: 0 }, 1 / 60, 0);

  // ---- dispose --------------------------------------------------------------
  function dispose() {
    const geos = new Set(), mats = new Set();
    group.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material && o.material.isMaterial) {
        if (o.material === M.ink) return; // shared cached ink hull
        mats.add(o.material);
      }
    });
    geos.forEach((g) => { try { g.dispose(); } catch (_) { /* ignore */ } });
    mats.forEach((m) => { try { m.dispose(); } catch (_) { /* ignore */ } });
    for (const t of ownedTextures) { try { t.dispose(); } catch (_) { /* ignore */ } }
    group.clear();
  }

  return { group, height: 108, update, dispose };
}
