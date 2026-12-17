// SATRIA AMUK — Procedural Canvas 2D hero art (wayang-komik action figures)
// Pure Canvas 2D. No external assets, no top-level DOM access.
// Local coords: feet at (0,0), UP is -y, hero faces RIGHT (+x).

export const HERO_COLORS = {
  lodaya: { primary: '#e23b2e', secondary: '#f6b93b', glow: '#ff6b3d' },
  kenari: { primary: '#f0b429', secondary: '#0f8a80', glow: '#ffd166' },
  baruna: { primary: '#1f8fd6', secondary: '#4fe3e0', glow: '#7ff3ff' },
};

const INK = '#170f0d';
const OW = 3.4;   // outer outline
const IW = 2.3;   // inner outline
const TAU = Math.PI * 2;
const HERO_IDS = ['lodaya', 'kenari', 'baruna'];

/* ------------------------------------------------------------------ */
/*  Small math + color helpers                                         */
/* ------------------------------------------------------------------ */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const easeOut = (k) => { k = clamp(k, 0, 1); return 1 - Math.pow(1 - k, 3); };
const easeIn = (k) => { k = clamp(k, 0, 1); return k * k * k; };

function hexA(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return `rgba(${r},${g},${b},${a})`;
}

function mixHex(a, b, k) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ar = (pa >> 16) & 255, ag = (pa >> 8) & 255, ab = pa & 255;
  const br = (pb >> 16) & 255, bg = (pb >> 8) & 255, bb = pb & 255;
  const c = (x, y) => Math.round(lerp(x, y, k));
  return `rgb(${c(ar, br)},${c(ag, bg)},${c(ab, bb)})`;
}

/* ------------------------------------------------------------------ */
/*  Canvas path helpers                                                */
/* ------------------------------------------------------------------ */
function fs(ctx, fill, lw = OW, stroke = INK) {
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (lw > 0 && stroke) {
    ctx.lineWidth = lw; ctx.strokeStyle = stroke;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
  }
}

function pathFrom(ctx, pts, close = true) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
    else ctx.lineTo(pts[i][0], pts[i][1]);
  }
  if (close) ctx.closePath();
}

function fillPts(ctx, pts, fill, lw = OW, stroke = INK) {
  pathFrom(ctx, pts, true); fs(ctx, fill, lw, stroke);
}

function disc(ctx, x, y, r, fill, lw = 0, stroke = INK) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); fs(ctx, fill, lw, stroke);
}

function oval(ctx, x, y, rx, ry, fill, lw = 0, stroke = INK, rot = 0) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); fs(ctx, fill, lw, stroke);
}

function rrectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function line(ctx, pts, color, lw = IW, close = false) {
  pathFrom(ctx, pts, close);
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
}

// Tapered capsule silhouette path (extra expands the outline).
function limbPath(ctx, x1, y1, x2, y2, w1, w2, extra = 0) {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 0.001;
  const dxn = dx / len, dyn = dy / len;
  const nx = -dyn, ny = dxn;
  const r1 = w1 / 2 + extra, r2 = w2 / 2 + extra;
  const a = Math.atan2(dyn, dxn);
  ctx.beginPath();
  ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
  ctx.lineTo(x2 + nx * r2, y2 + ny * r2);
  ctx.arc(x2, y2, r2, a + Math.PI / 2, a - Math.PI / 2, true);
  ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
  ctx.arc(x1, y1, r1, a - Math.PI / 2, a + Math.PI / 2, true);
  ctx.closePath();
}

// Draw a bold ink-outlined capsule limb. Widths are core (fill) widths.
function limb2(ctx, x1, y1, x2, y2, w1, w2, fill, lw = OW, stroke = INK) {
  if (lw > 0) {
    limbPath(ctx, x1, y1, x2, y2, w1, w2, lw);
    ctx.fillStyle = stroke; ctx.fill();
  }
  if (fill) {
    limbPath(ctx, x1, y1, x2, y2, w1, w2, 0);
    ctx.fillStyle = fill; ctx.fill();
  }
}

// Draw a band/detail clipped inside a capsule limb.
function insideLimb(ctx, x1, y1, x2, y2, w1, w2, drawFn, inset = 0) {
  ctx.save();
  limbPath(ctx, x1, y1, x2, y2, Math.max(0.5, w1 - inset), Math.max(0.5, w2 - inset), 0);
  ctx.clip();
  drawFn();
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*  Palettes                                                           */
/* ------------------------------------------------------------------ */
const PAL_L = {
  skin: '#c9854f', skinHi: '#e7a970', skinLo: '#9a5a35', skinFar: '#b67545',
  hair: '#1e1514', hairHi: '#48332e', hairRed: '#e23b2e',
  red: '#e23b2e', redHi: '#ff6448', redLo: '#b32322', redDark: '#7e171b',
  gold: '#f6b93b', goldHi: '#ffe08a', goldLo: '#b6741c',
  white: '#f6f0e3', whiteLo: '#d3cabb', whiteFar: '#c4bbae',
  steel: '#dbe5ec', steelHi: '#ffffff', steelLo: '#95a8b7',
  teeth: '#fff8ea', mouth: '#5b1717',
};
const PAL_K = {
  skin: '#ecb781', skinHi: '#ffd8a8', skinLo: '#c48a5b', skinFar: '#d7a06f',
  hair: '#1d161b', hairHi: '#4c4766',
  gold: '#f0b429', goldHi: '#ffe08a', goldLo: '#b67818', goldFar: '#c8911e',
  teal: '#0f8a80', tealHi: '#3ac7b9', tealLo: '#0a5f5e',
  pants: '#0e5b69', pantsLo: '#093f4c', pantsHi: '#1d8292', pantsFar: '#0a4754',
  orange: '#ff8a2a', orangeHi: '#ffc15a', orangeLo: '#d95b12',
  cloth: '#f7edd9', clothLo: '#d7c7ac',
  steel: '#e7eff5', steelLo: '#9aaebe',
  lip: '#b53b34', iris: '#b85d1d', cheek: '#df876a',
};
const PAL_B = {
  skin: '#bd8052', skinHi: '#e5ae7d', skinLo: '#8e5834', skinFar: '#a56d45',
  hair: '#171c29', hairHi: '#3c4b70',
  navy: '#152b52', navyLo: '#0b1a34', navyHi: '#264a85', navyFar: '#0e203d',
  blue: '#1f8fd6', blueHi: '#5dc0ff', blueLo: '#125d98',
  cyan: '#4fe3e0', cyanGlow: '#7ff3ff', cyanPale: '#d6fbff',
  silver: '#e4ecf2', silverLo: '#a2b4c3', silverHi: '#ffffff', silverFar: '#bcc9d3',
  white: '#f8f3e8', whiteLo: '#cdd5db',
  gold: '#f6b93b', goldHi: '#ffe08a', goldLo: '#b6741c',
  teal: '#0f8a80', tealHi: '#39c7b9',
  iris: '#27b6d0',
};

/* ------------------------------------------------------------------ */
/*  IK + rig                                                           */
/* ------------------------------------------------------------------ */
function ik(root, target, l1, l2, bend = 1) {
  let dx = target.x - root.x, dy = target.y - root.y;
  let d = Math.hypot(dx, dy) || 0.0001;
  const maxD = l1 + l2 - 0.02;
  if (d > maxD) {
    const s = maxD / d; dx *= s; dy *= s; d = maxD;
  }
  const minD = Math.abs(l1 - l2) + 0.05;
  if (d < minD) {
    const s = minD / d; dx *= s; dy *= s; d = minD;
  }
  const tx = root.x + dx, ty = root.y + dy;
  const a = Math.atan2(dy, dx);
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const base = a + bend * Math.acos(cosA);
  return {
    root: { x: root.x, y: root.y },
    joint: { x: root.x + Math.cos(base) * l1, y: root.y + Math.sin(base) * l1 },
    end: { x: tx, y: ty },
  };
}

const DIMS = {
  lodaya: { torsoLen: 26.5, shHalf: 8.8, shDrop: 4.3, hipHalf: 5.2, upperArm: 15.0, foreArm: 15.0, thigh: 22.0, shin: 21.0, headR: 11.8, neckLen: 11.4, headFollow: 0.45, footRot: 0.6 },
  kenari: { torsoLen: 24.5, shHalf: 6.8, shDrop: 3.8, hipHalf: 4.5, upperArm: 14.0, foreArm: 14.0, thigh: 22.6, shin: 22.4, headR: 10.6, neckLen: 10.6, headFollow: 0.5, footRot: 0.7 },
  baruna: { torsoLen: 28.5, shHalf: 10.2, shDrop: 4.0, hipHalf: 5.8, upperArm: 16.2, foreArm: 16.2, thigh: 24.8, shin: 24.2, headR: 11.4, neckLen: 11.3, headFollow: 0.45, footRot: 0.55 },
};

function resolveRig(heroId, pose) {
  const D = DIMS[heroId];
  const P = { x: pose.px, y: pose.py };
  const u = { x: Math.sin(pose.lean), y: -Math.cos(pose.lean) };
  const f = { x: Math.cos(pose.lean), y: Math.sin(pose.lean) };
  const neck = { x: P.x + u.x * D.torsoLen, y: P.y + u.y * D.torsoLen };
  const shoulderB = { x: neck.x - f.x * D.shHalf - u.x * D.shDrop, y: neck.y - f.y * D.shHalf - u.y * D.shDrop };
  const shoulderF = { x: neck.x + f.x * D.shHalf - u.x * D.shDrop, y: neck.y + f.y * D.shHalf - u.y * D.shDrop };
  const hipB = { x: P.x - f.x * D.hipHalf + u.x * 0.5, y: P.y - f.y * D.hipHalf + u.y * 0.5 + 1.5 };
  const hipF = { x: P.x + f.x * D.hipHalf + u.x * 0.5, y: P.y + f.y * D.hipHalf + u.y * 0.5 + 1.5 };
  const armB = ik(shoulderB, { x: pose.hbx, y: pose.hby }, D.upperArm, D.foreArm, pose.ebb);
  const armF = ik(shoulderF, { x: pose.hfx, y: pose.hfy }, D.upperArm, D.foreArm, pose.ebf);
  const legB = ik(hipB, { x: pose.fbx, y: pose.fby }, D.thigh, D.shin, pose.kbb);
  const legF = ik(hipF, { x: pose.ffx, y: pose.ffy }, D.thigh, D.shin, pose.kbf);
  const headAng = pose.lean * D.headFollow + pose.headTilt;
  const hu = { x: Math.sin(headAng), y: -Math.cos(headAng) };
  const hf = { x: Math.cos(headAng), y: Math.sin(headAng) };
  const head = {
    x: neck.x + hu.x * D.neckLen, y: neck.y + hu.y * D.neckLen,
    ang: headAng, hu, hf,
  };
  return { D, P, u, f, neck, shoulderB, shoulderF, hipB, hipF, armB, armF, legB, legF, head, pose };
}

// Local torso coords (x forward, y up-negative) -> world.
function torsoToWorld(rig, lx, ly) {
  const c = Math.cos(rig.pose.lean), s = Math.sin(rig.pose.lean);
  return { x: rig.P.x + lx * c - ly * s, y: rig.P.y + lx * s + ly * c };
}
// Local head coords -> world.
function headToWorld(rig, lx, ly) {
  const c = Math.cos(rig.head.ang), s = Math.sin(rig.head.ang);
  return { x: rig.head.x + lx * c - ly * s, y: rig.head.y + lx * s + ly * c };
}

function recomputeArmB(rig, heroId, target) {
  const D = DIMS[heroId];
  rig.armB = ik(rig.shoulderB, target, D.upperArm, D.foreArm, rig.pose.ebb);
  rig.pose.hbx = target.x; rig.pose.hby = target.y;
}

/* ------------------------------------------------------------------ */
/*  Pose system                                                        */
/* ------------------------------------------------------------------ */
const POSE_KEYS = ['px', 'py', 'lean', 'headTilt', 'hbx', 'hby', 'ebb', 'hfx', 'hfy', 'ebf', 'fbx', 'fby', 'kbb', 'ffx', 'ffy', 'kbf', 'wrot', 'draw', 'grip', 'spin'];

function mk(o = {}) {
  return {
    px: 0, py: 0, lean: 0, headTilt: 0,
    hbx: -10, hby: -50, ebb: 1, hfx: 10, hfy: -50, ebf: 1,
    fbx: -9, fby: -4.6, kbb: -1, ffx: 9, ffy: -4.6, kbf: -1,
    wrot: 0, draw: 0, grip: 50, spin: 0, ...o,
  };
}
function clone(p) { const o = {}; for (const k of POSE_KEYS) o[k] = p[k] || 0; return o; }
function blendPose(a, b, k) {
  const o = {};
  for (const key of POSE_KEYS) o[key] = lerp(a[key], b[key], k);
  return o;
}
function attackBlend(ready, wind, strike, at) {
  if (at < 0.3) return blendPose(ready, wind, smooth(at / 0.3));
  if (at < 0.65) return blendPose(wind, strike, smooth((at - 0.3) / 0.35));
  return blendPose(strike, ready, smooth((at - 0.65) / 0.35));
}
function strikeProgress(at) { return clamp((at - 0.3) / 0.35, 0, 1); }

/* ------------------------------ LODAYA ------------------------------ */
const L_BASE = mk({
  py: -48, lean: 0.03,
  hbx: -17, hby: -51, ebb: 1, hfx: 16.5, hfy: -50, ebf: 1,
  fbx: -10.5, fby: -4.6, kbb: -1, ffx: 9.5, ffy: -4.6, kbf: -1,
});

function lodayaIdlePose(time) {
  const p = clone(L_BASE);
  const s = Math.sin(time * 2.6), c = Math.cos(time * 2.6);
  p.py += -0.55 + s * 0.8;
  p.lean += s * 0.016 - 0.008;
  p.headTilt = -0.025 + Math.sin(time * 1.3) * 0.02;
  p.hfx += Math.sin(time * 2.6 + 1.1) * 0.8;
  p.hfy += -s * 1.2;
  p.hbx += Math.sin(time * 2.6 + 1.8) * 0.7;
  p.hby += -s * 0.9;
  p.ffy -= Math.max(0, s) * 0.7;
  p.fby -= Math.max(0, -s) * 0.4;
  return p;
}

function lodayaRunPose(moveT) {
  const ph = moveT * 38.0; // ~6 Hz cycle
  const sn = Math.sin(ph), cs = Math.cos(ph);
  const p = clone(L_BASE);
  p.px = 3; p.py = -45.2 - 1.2 * Math.abs(sn);
  p.lean = 0.36 + 0.03 * sn; p.headTilt = -0.13;
  p.ffx = 5 + 14 * sn; p.ffy = -4.6 - 9.5 * Math.max(0, cs);
  p.fbx = -3 - 14 * sn; p.fby = -4.6 - 9.5 * Math.max(0, -cs);
  p.kbf = -1; p.kbb = -1;
  p.hfx = 9 - 15 * sn; p.hfy = -55 - 5.5 * Math.max(0, -sn); p.ebf = 1;
  p.hbx = 3 + 14 * sn; p.hby = -56 - 5.5 * Math.max(0, sn); p.ebb = 1;
  return p;
}

function lodayaAttackPose(time, t, kind, step, at) {
  const ready = clone(L_BASE);
  if (kind === 'switch') {
    const wind = mk({ px: -1, py: -46.5, lean: 0.10, hfx: 12, hfy: -52, hbx: -15, hby: -53, ffx: 8.5, ffy: -4.6, fbx: -11, fby: -4.6, ebb: 1, ebf: 1 });
    const strike = mk({ px: 2, py: -45.2, lean: 0.28, headTilt: -0.05, hfx: 27, hfy: -55, hbx: -23, hby: -60, ffx: 14, ffy: -4.6, fbx: -13, fby: -4.6, ebb: 1, ebf: -1 });
    const p = attackBlend(ready, wind, strike, at);
    const prog = strikeProgress(at);
    p.spin = TAU * smooth(prog);
    p.py -= 5.5 * Math.sin(Math.PI * prog) * (at > 0.3 && at < 0.65 ? 1 : 0);
    return p;
  }
  if (kind === 'heavy') {
    const wind = mk({ px: -6, py: -44.5, lean: 0.30, headTilt: -0.08, hfx: -8, hfy: -64, ebf: 1, hbx: 11, hby: -54, ebb: 1, ffx: 8, ffy: -4.6, fbx: -13, fby: -4.6 });
    const strike = mk({ px: 6, py: -44.5, lean: 0.62, headTilt: -0.24, hfx: 40, hfy: -47, ebf: -1, hbx: -20, hby: -58, ebb: 1, ffx: 22, ffy: -4.6, fbx: -16, fby: -7.5 });
    return attackBlend(ready, wind, strike, at);
  }
  if (step === 0) {
    const wind = mk({ px: -3, py: -47, lean: -0.16, headTilt: 0.04, hfx: 2, hfy: -91, ebf: 1, hbx: 6, hby: -58, ebb: 1, ffx: 8.5, ffy: -4.6, fbx: -11.5, fby: -4.6 });
    const strike = mk({ px: 4.5, py: -45.4, lean: 0.44, headTilt: -0.08, hfx: 43, hfy: -51, ebf: -1, hbx: -18, hby: -57, ebb: 1, ffx: 15.5, ffy: -4.6, fbx: -12, fby: -4.7 });
    return attackBlend(ready, wind, strike, at);
  }
  if (step === 1) {
    const wind = mk({ px: -2, py: -47, lean: -0.10, headTilt: 0.04, hbx: -2, hby: -91, ebb: 1, hfx: 10, hfy: -55, ebf: 1, ffx: 8.5, ffy: -4.6, fbx: -11, fby: -4.6 });
    const strike = mk({ px: 4.5, py: -45.5, lean: 0.38, headTilt: -0.06, hbx: 33, hby: -54, ebb: -1, hfx: -10, hfy: -46, ebf: 1, ffx: 15, ffy: -4.6, fbx: -12.5, fby: -4.7 });
    return attackBlend(ready, wind, strike, at);
  }
  if (step === 2) {
    const wind = mk({ px: -1, py: -47.5, lean: -0.12, hfx: 2, hfy: -62, ebf: 1, hbx: -15, hby: -58, ebb: 1, ffx: 8, ffy: -4.6, fbx: -11, fby: -4.6 });
    const strike = mk({ px: 5, py: -46.5, lean: 0.30, headTilt: -0.05, hfx: 38, hfy: -58, ebf: 1, hbx: 31.5, hby: -52, ebb: 1, ffx: 16, ffy: -4.6, fbx: -13, fby: -4.7 });
    return attackBlend(ready, wind, strike, at);
  }
  // step 3 — 360 spin claw flurry
  const wind = mk({ px: 0, py: -46.5, lean: 0.12, hfx: 15, hfy: -52, hbx: -14, hby: -54, ffx: 9, ffy: -4.6, fbx: -10.5, fby: -4.6, ebb: 1, ebf: 1 });
  const strike = mk({ px: 1, py: -47, lean: 0.05, hfx: 28, hfy: -60, hbx: -25, hby: -62, ffx: 9, ffy: -11, fbx: -10, fby: -7, ebb: 1, ebf: 1 });
  const p = attackBlend(ready, wind, strike, at);
  const prog = strikeProgress(at);
  p.spin = TAU * smooth(prog);
  if (at > 0.3 && at < 0.65) p.py -= 7 * Math.sin(Math.PI * prog);
  return p;
}

function poseLodaya(info) {
  const { state, time, t, moveT, attackKind, attackStep, attackT } = info;
  if (state === 'run') return lodayaRunPose(moveT);
  if (state === 'attack') return lodayaAttackPose(time, t, attackKind, attackStep, attackT);
  if (state === 'dash') {
    const p = mk({
      px: 2, py: -45.8, lean: 0.82, headTilt: -0.24,
      hfx: 36, hfy: -50, ebf: -1, hbx: -23, hby: -58, ebb: 1,
      ffx: 22, ffy: -4.8, kbf: -1, fbx: -20, fby: -11, kbb: -1,
    });
    p.py += Math.sin(time * 22) * 0.45;
    return p;
  }
  if (state === 'hit') {
    const p = clone(L_BASE);
    Object.assign(p, { px: -3.5, py: -47, lean: -0.36, headTilt: -0.22, hfx: 19, hfy: -71, ebf: 1, hbx: -22, hby: -64, ebb: 1, ffx: 10.5, fbx: -14 });
    p.py += Math.sin(time * 30) * 0.3;
    return p;
  }
  if (state === 'down') {
    return mk({ px: -2, py: -31, lean: 0.50, headTilt: 0.34, hfx: 15, hfy: -13, ebf: 1, hbx: -11, hby: -9, ebb: 1, ffx: 13, ffy: -4.6, kbf: -1, fbx: -15, fby: -4.6, kbb: -1 });
  }
  if (state === 'victory') {
    const p = mk({
      px: 0, py: -48.6 + Math.sin(time * 3.0) * 0.55, lean: -0.07, headTilt: 0.04,
      hfx: 20, hfy: -98 + Math.sin(time * 3.0 + 0.6) * 1.2, ebf: 1, hbx: -16, hby: -49, ebb: 1,
      ffx: 11.5, ffy: -4.6, kbf: -1, fbx: -11.5, fby: -4.6, kbb: -1,
    });
    return p;
  }
  if (state === 'spawn') {
    const k = smooth(clamp(t, 0, 1));
    const crouch = mk({ px: 0, py: -37, lean: 0.42, headTilt: -0.05, hfx: 20, hfy: -27, ebf: 1, hbx: -18, hby: -29, ebb: 1, ffx: 13, ffy: -4.6, fbx: -12, fby: -4.6 });
    return blendPose(crouch, lodayaIdlePose(time), k);
  }
  // ult
  if (state === 'ult') {
    const w = Math.sin(time * 4.2), w2 = Math.sin(time * 3.1 + 0.7);
    return mk({
      px: 0, py: -58 + w2 * 1.2, lean: -0.07, headTilt: -0.05,
      hfx: 27 + w * 1.2, hfy: -94 + w * 2.0, ebf: 1,
      hbx: -24, hby: -74 + w2 * 1.6, ebb: 1,
      ffx: 12, ffy: -23 + w2 * 0.8, kbf: -1, fbx: -13, fby: -18 - w2 * 0.8, kbb: -1,
    });
  }
  return lodayaIdlePose(time);
}

/* ------------------------------ KENARI ------------------------------ */
const K_BASE = mk({
  py: -50, lean: 0.03,
  hbx: -9.5, hby: -50.5, ebb: 1, hfx: 23.5, hfy: -56.0, ebf: 1,
  fbx: -8.5, fby: -4.4, kbb: -1, ffx: 8.5, ffy: -4.4, kbf: -1, wrot: 0.14, draw: 0,
});
const BOW_TIP_Y = 48.5;
function bowNockLocal(pull) { return { x: -4 - Math.max(0, pull) * 14, y: 0 }; }
function rotatePt(x, y, rot) { const c = Math.cos(rot), s = Math.sin(rot); return { x: x * c - y * s, y: x * s + y * c }; }
function kenariNockWorld(grip, wrot, pull) {
  const l = bowNockLocal(pull); const r = rotatePt(l.x, l.y, wrot);
  return { x: grip.x + r.x, y: grip.y + r.y };
}

function kenariIdlePose(time) {
  const p = clone(K_BASE);
  const s = Math.sin(time * 2.4), s2 = Math.sin(time * 1.8 + 0.5);
  p.py += -0.5 + s * 0.7;
  p.lean += s * 0.014 - 0.006;
  p.headTilt = 0.02 + Math.sin(time * 1.6) * 0.025;
  p.hfx += s2 * 0.7; p.hfy += -s * 0.8;
  p.wrot = 0.14 + Math.sin(time * 1.8) * 0.055;
  p.hbx += Math.sin(time * 2.4 + 1.2) * 0.5; p.hby += -s * 0.6;
  p.ffy -= Math.max(0, s) * 0.5;
  return p;
}

function kenariRunPose(moveT) {
  const ph = moveT * 40.0; // 6.4 Hz
  const sn = Math.sin(ph), cs = Math.cos(ph);
  const p = clone(K_BASE);
  p.px = 2.5; p.py = -47.4 - 1.2 * Math.abs(sn);
  p.lean = 0.42 + 0.03 * sn; p.headTilt = -0.12;
  p.ffx = 6 + 14 * sn; p.ffy = -4.4 - 9.5 * Math.max(0, cs);
  p.fbx = -2 - 14 * sn; p.fby = -4.4 - 9.5 * Math.max(0, -cs);
  p.hfx = 23 - 4 * sn; p.hfy = -56.5 - 2.5 * Math.abs(sn); p.wrot = 0.32 + 0.06 * Math.sin(ph * 2); p.draw = 0;
  p.hbx = 1 + 14 * sn; p.hby = -55 - 5 * Math.max(0, sn); p.ebb = 1; p.ebf = 1;
  return p;
}

function kenariAttackPose(time, t, kind, step, at) {
  const ready = clone(K_BASE);
  if (kind === 'switch') {
    const wind = mk({ px: 0, py: -47.5, lean: 0.15, hfx: 13, hfy: -53, wrot: 0.35, hbx: -8, hby: -48, ffx: 8, ffy: -4.4, fbx: -8, fby: -4.4, ebb: 1, ebf: 1 });
    const strike = mk({ px: 2, py: -45.2, lean: 0.28, headTilt: -0.05, hfx: 23, hfy: -52, wrot: 0.25, hbx: -16, hby: -55, ffx: 12.5, ffy: -4.4, fbx: -11, fby: -4.4, ebb: 1, ebf: 1 });
    const p = attackBlend(ready, wind, strike, at);
    const prog = strikeProgress(at);
    p.spin = TAU * smooth(prog);
    if (at > 0.3 && at < 0.65) p.py -= 4.5 * Math.sin(Math.PI * prog);
    return p;
  }
  if (kind === 'heavy') {
    const wind = mk({ px: -3, py: -45.5, lean: 0.28, headTilt: -0.05, hfx: 17, hfy: -62, wrot: -0.20, draw: 0.8, ebf: 1, hbx: 3, hby: -62, ebb: 1, ffx: 9.5, ffy: -4.4, fbx: -9.5, fby: -4.4 });
    const strike = mk({ px: -10, py: -60.5, lean: -0.28, headTilt: 0.12, hfx: 21, hfy: -83, wrot: -0.34, draw: 0, ebf: 1, hbx: -11, hby: -74, ebb: 1, ffx: 3, ffy: -31, kbf: -1, fbx: -21, fby: -27, kbb: -1 });
    return attackBlend(ready, wind, strike, at);
  }
  if (step === 0) {
    // kris slash: bow arm sweeps down/back so the wavy keris blade leads in front
    const wind = mk({ px: -2, py: -49, lean: -0.12, headTilt: 0.03, hbx: -12, hby: -59, ebb: 1, hfx: 9, hfy: -55, wrot: 0.06, ebf: 1, ffx: 8.5, ffy: -4.4, fbx: -8.5, fby: -4.4 });
    const strike = mk({ px: 4.5, py: -47.5, lean: 0.38, headTilt: -0.06, hbx: 33, hby: -63, ebb: -1, hfx: -10, hfy: -49, wrot: -0.52, ebf: 1, ffx: 15, ffy: -4.4, fbx: -11.5, fby: -4.4 });
    return attackBlend(ready, wind, strike, at);
  }
  if (step === 1) {
    const wind = mk({ px: -1, py: -48.5, lean: -0.06, hfx: 7, hfy: -60, wrot: -0.42, hbx: 4, hby: -56, ffx: 8, ffy: -4.4, fbx: -8.5, fby: -4.4, ebb: 1, ebf: 1 });
    const strike = mk({ px: 5, py: -47.5, lean: -0.16, headTilt: -0.05, hfx: 6.5, hfy: -64, wrot: 1.10, hbx: -17, hby: -60, ebb: 1, ebf: 1, ffx: 39, ffy: -40, kbf: -1, fbx: -7.5, fby: -4.4, kbb: -1 });
    return attackBlend(ready, wind, strike, at);
  }
  if (step === 2) {
    const wind = mk({ px: -1.5, py: -49, lean: -0.04, headTilt: 0.02, hfx: 27, hfy: -74, wrot: 0.0, draw: 1, ebf: 1, hbx: 9, hby: -74, ebb: 1, ffx: 9, ffy: -4.4, fbx: -9.5, fby: -4.4 });
    const strike = mk({ px: 2, py: -48.5, lean: 0.12, headTilt: 0.0, hfx: 27.5, hfy: -74, wrot: -0.03, draw: 0, ebf: 1, hbx: -4, hby: -72, ebb: 1, ffx: 12, ffy: -4.4, fbx: -11.5, fby: -4.4 });
    return attackBlend(ready, wind, strike, at);
  }
  // step 3 — big sun-arrow draw
  const wind = mk({ px: -2, py: -47.8, lean: -0.08, headTilt: 0.02, hfx: 27, hfy: -79, wrot: -0.08, draw: 1.15, ebf: 1, hbx: 7, hby: -78, ebb: 1, ffx: 10.5, ffy: -4.4, fbx: -11.5, fby: -4.4 });
  const strike = mk({ px: 3.5, py: -47.5, lean: 0.14, headTilt: -0.02, hfx: 27.5, hfy: -80, wrot: -0.10, draw: 0, ebf: 1, hbx: -5, hby: -76, ebb: 1, ffx: 14, ffy: -4.4, fbx: -12.5, fby: -4.4 });
  return attackBlend(ready, wind, strike, at);
}

function poseKenari(info) {
  const { state, time, t, moveT, attackKind, attackStep, attackT } = info;
  if (state === 'run') return kenariRunPose(moveT);
  if (state === 'attack') return kenariAttackPose(time, t, attackKind, attackStep, attackT);
  if (state === 'dash') {
    const p = mk({
      px: 3, py: -47, lean: 0.68, headTilt: -0.2,
      hfx: 27, hfy: -58, wrot: -0.12, draw: 0, ebf: 1, hbx: -20, hby: -60, ebb: 1,
      ffx: 20, ffy: -4.4, kbf: -1, fbx: -18, fby: -8.5, kbb: -1,
    });
    p.py += Math.sin(time * 22) * 0.4;
    return p;
  }
  if (state === 'hit') {
    const p = mk({ px: -3, py: -48.5, lean: -0.32, headTilt: -0.22, hfx: 24, hfy: -66, wrot: -0.28, draw: 0, hbx: -20, hby: -62, ffx: 10, ffy: -4.4, fbx: -12, fby: -4.4, ebb: 1, ebf: 1 });
    p.py += Math.sin(time * 30) * 0.3;
    return p;
  }
  if (state === 'down') {
    return mk({ px: -2, py: -33.5, lean: 0.42, headTilt: 0.32, hfx: 23.5, hfy: -48, wrot: 0.04, draw: 0, ebf: 1, hbx: -8, hby: -10, ebb: 1, ffx: 11, ffy: -4.4, fbx: -13, fby: -4.4 });
  }
  if (state === 'victory') {
    const w = Math.sin(time * 3.2), w2 = Math.sin(time * 2.2 + 0.4);
    return mk({
      px: 0, py: -50.8 + w * 0.55, lean: -0.04 + w * 0.01, headTilt: 0.045,
      hfx: 22.5 + w2 * 0.8, hfy: -83 + w * 1.3, wrot: -0.20 + w * 0.03, draw: 0, ebf: 1,
      hbx: -17 + w2 * 0.8, hby: -77 + w * 1.0, ebb: 1,
      ffx: 9.5, ffy: -4.4, kbf: -1, fbx: -9, fby: -4.4, kbb: -1,
    });
  }
  if (state === 'spawn') {
    const k = smooth(clamp(t, 0, 1));
    const crouch = mk({ px: 0, py: -42, lean: 0.36, headTilt: -0.05, hfx: 22, hfy: -48, wrot: 0.3, hbx: -12, hby: -40, ffx: 12, ffy: -4.4, fbx: -9, fby: -4.4, ebb: 1, ebf: 1 });
    return blendPose(crouch, kenariIdlePose(time), k);
  }
  if (state === 'ult') {
    const w = Math.sin(time * 4.4), w2 = Math.sin(time * 3.0 + 0.8);
    return mk({
      px: 0, py: -60 + w2 * 1.1, lean: -0.10, headTilt: -0.05,
      hfx: 22 + w * 0.8, hfy: -84 + w * 1.4, wrot: -0.78 + w * 0.02, draw: 1.12 + w * 0.05, ebf: 1,
      hbx: 6, hby: -69, ebb: 1,
      ffx: 12, ffy: -24 + w2 * 0.7, kbf: -1, fbx: -14, fby: -20 - w2 * 0.7, kbb: -1,
    });
  }
  return kenariIdlePose(time);
}

/* ------------------------------ BARUNA ------------------------------ */
const B_BASE = mk({
  py: -54, lean: 0.01,
  hbx: -16.5, hby: -51.5, ebb: 1, hfx: 24.5, hfy: -50.5, ebf: 1,
  fbx: -10.5, fby: -5.0, kbb: -1, ffx: 10.5, ffy: -5.0, kbf: -1, wrot: 0.02, grip: 50,
});
const B_TRIDENT_LEN = 122;

function barunaIdlePose(time) {
  const p = clone(B_BASE);
  const s = Math.sin(time * 1.9), s2 = Math.sin(time * 1.3 + 0.4);
  const tap = Math.max(0, Math.sin(time * 2.2));
  p.py += -0.4 + s * 0.75;
  p.lean += s * 0.01;
  p.headTilt = -0.015 + s2 * 0.015;
  p.hbx += Math.sin(time * 1.9 + 1.3) * 0.6; p.hby += -s * 0.5;
  // trident butt taps the ground: hand lifts, weapon stays grounded
  const wrot = 0.02 + Math.sin(time * 1.5) * 0.018;
  p.wrot = wrot; p.grip = 50;
  p.hfx = 24.5 + 50 * wrot + Math.sin(time * 1.9 + 0.4) * 0.25;
  p.hfy = -50.6 - tap * tap * 1.6;
  return p;
}

function barunaRunPose(moveT) {
  const ph = moveT * 36.0; // 5.7 Hz
  const sn = Math.sin(ph), cs = Math.cos(ph);
  const p = clone(B_BASE);
  p.px = 2; p.py = -50.4 - 1.3 * Math.abs(sn);
  p.lean = 0.30 + 0.03 * sn; p.headTilt = -0.09;
  p.ffx = 5 + 14.5 * sn; p.ffy = -5.0 - 9.5 * Math.max(0, cs);
  p.fbx = -3 - 14.5 * sn; p.fby = -5.0 - 9.5 * Math.max(0, -cs);
  p.hfx = 21 + 2.5 * sn; p.hfy = -60.5 - 1.8 * Math.abs(sn); p.wrot = 0.34 + 0.04 * sn; p.grip = 58; p.ebf = 1;
  p.hbx = 2 + 13.5 * sn; p.hby = -58 - 4.5 * Math.max(0, sn); p.ebb = 1;
  return p;
}

function barunaAttackPose(time, t, kind, step, at) {
  const ready = clone(B_BASE);
  if (kind === 'switch') {
    const wind = mk({ px: 0, py: -47.5, lean: 0.18, headTilt: 0.05, hfx: 15, hfy: -56, wrot: -0.20, grip: 48, hbx: -10, hby: -50, ffx: 11, ffy: -5, fbx: -10, fby: -5, ebb: 1, ebf: 1 });
    const strike = mk({ px: 1.5, py: -47.5, lean: 0.22, headTilt: -0.02, hfx: 19, hfy: -50, wrot: 0.06, grip: 46, hbx: -17, hby: -54, ffx: 15, ffy: -5, fbx: -13, fby: -5, ebb: 1, ebf: 1 });
    const p = attackBlend(ready, wind, strike, at);
    const prog = strikeProgress(at);
    p.spin = TAU * smooth(prog);
    if (at > 0.3 && at < 0.65) p.py -= 5.5 * Math.sin(Math.PI * prog);
    return p;
  }
  if (kind === 'heavy') {
    const wind = mk({ px: -2, py: -53.5, lean: -0.14, headTilt: 0.04, hfx: 6, hfy: -77, wrot: -0.36, grip: 60, ebf: 1, hbx: -13, hby: -68, ebb: 1, ffx: 10, ffy: -5, fbx: -12.5, fby: -5 });
    const strike = mk({ px: 7, py: -50, lean: 0.52, headTilt: -0.12, hfx: 26, hfy: -57.5, wrot: 2.66, grip: 58, ebf: 1, hbx: -16, hby: -72, ebb: 1, ffx: 21, ffy: -5, fbx: -15.5, fby: -5.5 });
    return attackBlend(ready, wind, strike, at);
  }
  if (step === 0) {
    const wind = mk({ px: -3.5, py: -52, lean: -0.10, headTilt: 0.02, hfx: 4, hfy: -58, wrot: -0.20, grip: 56, ebf: 1, hbx: 9, hby: -61, ebb: 1, ffx: 8.5, ffy: -5, fbx: -11, fby: -5 });
    const strike = mk({ px: 3.5, py: -50.5, lean: 0.32, headTilt: -0.05, hfx: 33, hfy: -61.5, wrot: 0.80, grip: 85, ebf: 1, hbx: -18, hby: -62, ebb: 1, ffx: 17, ffy: -5, fbx: -12.5, fby: -5 });
    return attackBlend(ready, wind, strike, at);
  }
  if (step === 1) {
    const wind = mk({ px: -2, py: -52, lean: -0.14, headTilt: 0.02, hfx: -1, hfy: -59, wrot: -0.45, grip: 54, ebf: 1, hbx: 8, hby: -60, ebb: 1, ffx: 8.5, ffy: -5, fbx: -11.5, fby: -5 });
    const strike = mk({ px: 5, py: -50, lean: 0.28, headTilt: -0.04, hfx: 9, hfy: -56, wrot: 0.80, grip: 57, ebf: -1, hbx: -18, hby: -62, ebb: 1, ffx: 17, ffy: -5, fbx: -12.5, fby: -5 });
    return attackBlend(ready, wind, strike, at);
  }
  if (step === 2) {
    const wind = mk({ px: -1, py: -46.5, lean: 0.16, headTilt: 0.05, hfx: 9, hfy: -48, wrot: -0.40, grip: 46, ebf: 1, hbx: 4, hby: -55, ebb: 1, ffx: 8.5, ffy: -5, fbx: -11.5, fby: -5 });
    const strike = mk({ px: 2.5, py: -52, lean: -0.08, headTilt: -0.04, hfx: 15, hfy: -70, wrot: 0.24, grip: 64, ebf: 1, hbx: -17, hby: -56, ebb: 1, ffx: 13, ffy: -5, fbx: -12, fby: -7.2 });
    return attackBlend(ready, wind, strike, at);
  }
  // step 3 — tidal whirl
  const wind = mk({ px: 0, py: -51, lean: -0.10, headTilt: 0.02, hfx: 6, hfy: -64, wrot: -0.30, grip: 56, ebf: 1, hbx: -16, hby: -60, ebb: 1, ffx: 12, ffy: -5, fbx: -12, fby: -5 });
  const strike = mk({ px: 0, py: -51.5, lean: 0.06, headTilt: -0.02, hfx: 23, hfy: -60, wrot: 0.55, grip: 54, ebf: 1, hbx: -21, hby: -62, ebb: 1, ffx: 10, ffy: -13, kbf: -1, fbx: -10, fby: -11, kbb: -1 });
  const p = attackBlend(ready, wind, strike, at);
  const prog = strikeProgress(at);
  p.spin = TAU * smooth(prog);
  if (at > 0.3 && at < 0.65) p.py -= 5 * Math.sin(Math.PI * prog);
  return p;
}

function poseBaruna(info) {
  const { state, time, t, moveT, attackKind, attackStep, attackT } = info;
  if (state === 'run') return barunaRunPose(moveT);
  if (state === 'attack') return barunaAttackPose(time, t, attackKind, attackStep, attackT);
  if (state === 'dash') {
    const p = mk({
      px: 3, py: -50, lean: 0.60, headTilt: -0.2,
      hfx: 19, hfy: -56, wrot: 0.80, grip: 64, ebf: 1, hbx: -17, hby: -55, ebb: 1,
      ffx: 20, ffy: -5, kbf: -1, fbx: -18, fby: -9.5, kbb: -1,
    });
    p.py += Math.sin(time * 22) * 0.4;
    return p;
  }
  if (state === 'hit') {
    const p = mk({ px: -3.5, py: -52, lean: -0.30, headTilt: -0.18, hfx: 18, hfy: -58, wrot: -0.15, grip: 54, ebf: 1, hbx: -21, hby: -64, ebb: 1, ffx: 11, ffy: -5, fbx: -13.5, fby: -5 });
    p.py += Math.sin(time * 30) * 0.3;
    return p;
  }
  if (state === 'down') {
    return mk({ px: -2, py: -38, lean: 0.42, headTilt: 0.30, hfx: 20, hfy: -34, wrot: 0.03, grip: 33, ebf: 1, hbx: -9, hby: -16, ebb: 1, ffx: 13, ffy: -5, kbf: -1, fbx: -14, fby: -5, kbb: -1 });
  }
  if (state === 'victory') {
    const w = Math.sin(time * 2.8), w2 = Math.sin(time * 2.0 + 0.5);
    return mk({
      px: 0, py: -54.5 + w * 0.5, lean: -0.05 + w * 0.008, headTilt: 0.03,
      hfx: 23 + w * 0.3, hfy: -52.4 + w * 0.25, wrot: 0.035, grip: 52, ebf: 1,
      hbx: -18 + w2 * 0.9, hby: -92 + w * 1.2, ebb: 1,
      ffx: 11.5, ffy: -5, kbf: -1, fbx: -11.5, fby: -5, kbb: -1,
    });
  }
  if (state === 'spawn') {
    const k = smooth(clamp(t, 0, 1));
    const crouch = mk({ px: 0, py: -44.5, lean: 0.32, headTilt: 0.02, hfx: 22, hfy: -47, wrot: 0.06, grip: 46.5, hbx: -15, hby: -33, ffx: 13, ffy: -5, fbx: -12, fby: -5, ebb: 1, ebf: 1 });
    return blendPose(crouch, barunaIdlePose(time), k);
  }
  if (state === 'ult') {
    const w = Math.sin(time * 4.0), w2 = Math.sin(time * 3.2 + 0.6);
    return mk({
      px: 0, py: -64 + w2 * 1.2, lean: -0.05, headTilt: -0.03,
      hfx: 21 + w * 0.7, hfy: -66 + w * 1.2, wrot: 0.03 + w * 0.025, grip: 54, ebf: 1,
      hbx: -18, hby: -73 + w2 * 1.5, ebb: 1,
      ffx: 13, ffy: -20 + w2 * 0.8, kbf: -1, fbx: -11, fby: -15 - w2 * 0.8, kbb: -1,
    });
  }
  return barunaIdlePose(time);
}

/* ------------------------------------------------------------------ */
/*  State info                                                         */
/* ------------------------------------------------------------------ */
function buildInfo(heroId, anim, opts) {
  const state = (anim && anim.state) || 'idle';
  const t = (anim && typeof anim.t === 'number') ? anim.t : 0;
  const time = (opts && typeof opts.time === 'number') ? opts.time
    : (anim && typeof anim.time === 'number') ? anim.time
    : (typeof t === 'number' ? t : 0);
  const moveT = (anim && typeof anim.moveT === 'number') ? anim.moveT : time;
  const attackKind = (anim && anim.attackKind) || 'light';
  let attackStep = anim && Number.isFinite(anim.attackStep) ? Math.floor(anim.attackStep) : 0;
  attackStep = ((attackStep % 4) + 4) % 4;
  const attackT = clamp((anim && typeof anim.attackT === 'number') ? anim.attackT : 0.5, 0, 1);
  const info = { heroId, state, t, time, moveT, attackKind, attackStep, attackT };
  if (heroId === 'lodaya') info.pose = poseLodaya(info);
  else if (heroId === 'kenari') info.pose = poseKenari(info);
  else info.pose = poseBaruna(info);
  return info;
}

/* ==== DRAWING HELPERS ==== */
function softGlow(ctx, x, y, r, color, alpha = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, hexA(color, 0.85 * alpha));
  g.addColorStop(0.45, hexA(color, 0.38 * alpha));
  g.addColorStop(1, hexA(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}

function sparkStar(ctx, x, y, r, color, alpha = 1, rot = 0, inner = 0.36) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const rr = i % 2 === 0 ? r : r * inner;
    const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
  ctx.restore();
}

function kawung(ctx, cx, cy, r, fill, center) {
  const d = r * 0.86, pr = r * 0.62;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    disc(ctx, cx + Math.cos(a) * d, cy + Math.sin(a) * d, pr, fill);
  }
  if (center) disc(ctx, cx, cy, r * 0.42, center);
}

// --- cloth ribbons ---
function clothStream(phase, state, attackT) {
  const ph = phase;
  switch (state) {
    case 'run': return { dx: -1, dy: -0.03, amp: 2.1, freq: 2.6, phase: ph };
    case 'dash': return { dx: -1, dy: -0.04, amp: 1.6, freq: 2.2, phase: ph };
    case 'attack': {
      const striking = attackT >= 0.3 && attackT < 0.65;
      return { dx: -1, dy: striking ? -0.12 : -0.3, amp: 2.7, freq: 2.7, phase: phase + attackT * 10 };
    }
    case 'ult': return { dx: -0.9, dy: -0.48, amp: 3.0, freq: 2.3, phase: ph };
    case 'victory': return { dx: -1, dy: 0.26, amp: 2.9, freq: 2.4, phase: ph };
    case 'hit': return { dx: -0.9, dy: -0.45, amp: 2.6, freq: 2.5, phase: ph };
    case 'down': return { dx: -0.75, dy: 0.9, amp: 0.9, freq: 1.8, phase: ph };
    case 'spawn': return { dx: -0.95, dy: 0.3, amp: 2.2, freq: 2.3, phase: ph };
    default: return { dx: -1, dy: 0.38, amp: 2.7, freq: 2.4, phase: ph };
  }
}

function streamPts(ax, ay, len, dx, dy, amp, phase, freq = 2.4, segs = 7, bias = 0) {
  const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
  const nx = -dy, ny = dx;
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const w = (Math.sin(phase + u * freq) * amp + Math.sin(phase * 0.6 + u * freq * 1.9 + 1.1) * amp * 0.32) * Math.pow(u, 0.85) + bias * u * u;
    pts.push({ x: ax + dx * len * u + nx * w, y: ay + dy * len * u + ny * w });
  }
  return pts;
}

function ribbonGeom(pts, widths) {
  const Lp = [], Rp = [], M = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b.x - a.x, ty = b.y - a.y; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const nx = -ty, ny = tx, h = widths[i] / 2;
    Lp.push({ x: p.x + nx * h, y: p.y + ny * h });
    Rp.push({ x: p.x - nx * h, y: p.y - ny * h });
    M.push({ x: p.x, y: p.y, tx, ty, nx, ny, w: widths[i], ang: Math.atan2(ty, tx) });
  }
  return { L: Lp, R: Rp, M };
}

function ribbonTrace(ctx, geom) {
  const { L, R } = geom;
  ctx.beginPath();
  ctx.moveTo(L[0].x, L[0].y);
  for (let i = 1; i < L.length; i++) ctx.lineTo(L[i].x, L[i].y);
  for (let i = R.length - 1; i >= 0; i--) ctx.lineTo(R[i].x, R[i].y);
  ctx.closePath();
}

// filled ink-outlined cloth strip; returns geometry for extra decoration
function drawRibbon(ctx, pts, widths, fill, lw = 2.9, stroke = INK) {
  const g = ribbonGeom(pts, widths);
  ribbonTrace(ctx, g);
  fs(ctx, fill, lw, stroke);
  return g;
}

// tiny wave curl, drawn in tangent frame
function drawCurl(ctx, x, y, ang, s, color, lw = 1.8) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(-2.6 * s, 0.9 * s);
  ctx.bezierCurveTo(-1.4 * s, -1.8 * s, 1.6 * s, -1.8 * s, 1.3 * s, 0.1 * s);
  ctx.bezierCurveTo(1.0 * s, 1.4 * s, -0.6 * s, 1.0 * s, -0.1 * s, 0.1 * s);
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function ribbonStripes(ctx, geom, indices, color, lw = 1.8, frac = 0.78) {
  ctx.save();
  ribbonTrace(ctx, geom); ctx.clip();
  for (const i of indices) {
    const m = geom.M[i]; if (!m) continue;
    if (i >= geom.M.length - 1) continue;
    const w = geom.M[Math.min(geom.M.length - 1, i + 1)].w * frac;
    ctx.beginPath();
    ctx.moveTo(m.x + m.nx * w, m.y + m.ny * w);
    ctx.lineTo(m.x - m.nx * w - m.tx * 1.6, m.y - m.ny * w - m.ty * 1.6);
    ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.stroke();
  }
  ctx.restore();
}

// --- feet ---
function drawFoot(ctx, leg, D, main, accent, detail, far = false, opts = {}) {
  const ankle = leg.end, knee = leg.joint;
  const grounded = ankle.y > -8.4 || opts.grounded === true;
  let rot = 0;
  if (!grounded) {
    const shinAng = Math.atan2(ankle.y - knee.y, ankle.x - knee.x);
    rot = clamp((shinAng - Math.PI / 2) * (D.footRot || 0.6), -1.05, 0.75);
  }
  const bottomY = grounded ? clamp(-ankle.y - 0.05, 4.1, 4.95) : 4.35;
  ctx.save();
  ctx.translate(ankle.x, ankle.y);
  if (rot) ctx.rotate(rot);
  ctx.scale(1, bottomY / 4.4);
  // main shoe
  ctx.beginPath();
  ctx.moveTo(-3.6, -1.9);
  ctx.bezierCurveTo(-4.4, 0.5, -3.6, 3.6, -0.8, 4.3);
  ctx.lineTo(6.5, 4.38);
  ctx.bezierCurveTo(9.7, 4.3, 10.8, 1.9, 8.8, 0.5);
  ctx.bezierCurveTo(6.5, -0.8, 3.9, -1.8, 2.1, -2.9);
  ctx.closePath();
  fs(ctx, main, OW * 0.95);
  // toe cap
  ctx.beginPath();
  ctx.moveTo(5.3, 0.5);
  ctx.bezierCurveTo(7.6, 0.1, 10.1, 1.4, 9.3, 3.15);
  ctx.bezierCurveTo(8.3, 3.95, 6.6, 3.9, 5.6, 3.4);
  ctx.bezierCurveTo(5.0, 2.4, 4.9, 1.4, 5.3, 0.5);
  ctx.closePath();
  fs(ctx, accent, 2.0);
  // toe highlight
  line(ctx, [[6.6, 1.4], [8.1, 1.8]], 'rgba(255,255,255,0.55)', 1.2);
  if (detail) {
    ctx.strokeStyle = detail; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-2.9, 1.0); ctx.lineTo(-0.8, 2.5); ctx.stroke();
  }
  // sole line
  line(ctx, [[-1.8, 3.7], [6.8, 3.8]], hexA(INK, 0.85), 1.8);
  ctx.restore();
}

// --- batik / tiger stripes inside a limb ---
function limbBand(ctx, a, b, t, color, halfW, lw = 1.8, slant = 0) {
  const x = lerp(a.x, b.x, t), y = lerp(a.y, b.y, t);
  const dx = b.x - a.x, dy = b.y - a.y; const l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l, ny = dx / l, tx = dx / l, ty = dy / l;
  ctx.beginPath();
  ctx.moveTo(x + nx * halfW, y + ny * halfW);
  ctx.lineTo(x - nx * halfW + tx * slant, y - ny * halfW + ty * slant);
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.stroke();
}

/* ==== HERO DRAWERS ==== */
/* ================================================================== */
/*  LODAYA — Macan Putih Pasundan                                     */
/* ================================================================== */
function lodayaSash(ctx, back) {
  // red waist sash (drawn in torso-local coords)
  ctx.beginPath();
  ctx.moveTo(-8.2, -5.8);
  ctx.bezierCurveTo(-3.4, -6.6, 3.4, -6.6, 8.2, -5.8);
  ctx.lineTo(8.4, 0.4);
  ctx.bezierCurveTo(3.4, 1.2, -3.4, 1.2, -8.4, 0.4);
  ctx.closePath();
  fs(ctx, PAL_L.redLo, 2.8);
  // gold edges
  line(ctx, [[-7.6, -4.9], [-3.5, -5.3], [3.5, -5.3], [7.7, -4.9]], PAL_L.gold, 1.5);
  line(ctx, [[-7.7, -0.4], [-3.5, 0.1], [3.5, 0.1], [7.8, -0.4]], PAL_L.gold, 1.5);
  // batik tick marks
  for (let x = -5.6; x <= -1.6; x += 2.0) {
    disc(ctx, x, -2.5, 0.75, PAL_L.gold);
  }
  for (let x = 5.0; x <= 6.6; x += 1.6) disc(ctx, x, -2.5, 0.65, PAL_L.goldLo);
  if (!back) {
    // gold buckle with tiger diamond
    rrectPath(ctx, 2.0, -5.5, 5.6, 5.9, 1.6);
    fs(ctx, PAL_L.gold, 2.4);
    fillPts(ctx, [[4.8, -4.7], [6.5, -2.6], [4.8, -0.6], [3.1, -2.6]], PAL_L.redDark, 1.6);
    disc(ctx, 4.5, -3.6, 0.55, PAL_L.goldHi);
    line(ctx, [[2.8, -4.6], [6.4, -4.7]], PAL_L.goldHi, 1.2);
  } else {
    disc(ctx, 0.2, -2.7, 2.5, PAL_L.gold, 2.2);
    fillPts(ctx, [[0.2, -3.9], [1.3, -2.7], [0.2, -1.5], [-0.9, -2.7]], PAL_L.redDark, 1.2);
  }
}

function lodayaTorso(ctx, rig, info, back) {
  const P = rig.P, p = rig.pose;
  ctx.save();
  ctx.translate(P.x, P.y); ctx.rotate(p.lean);

  const vest = () => {
    ctx.beginPath();
    ctx.moveTo(-7.2, -0.8);
    ctx.bezierCurveTo(-9.4, -6.0, -11.0, -12.4, -10.7, -20.2);
    ctx.bezierCurveTo(-10.4, -24.2, -8.6, -26.6, -5.2, -27.2);
    ctx.lineTo(4.4, -27.2);
    ctx.bezierCurveTo(8.2, -26.7, 10.9, -23.6, 11.0, -19.0);
    ctx.bezierCurveTo(11.0, -12.4, 9.2, -6.0, 7.2, -0.8);
    ctx.closePath();
  };
  vest(); fs(ctx, PAL_L.red, OW);

  // clipped shading + highlight
  ctx.save(); vest(); ctx.clip();
  ctx.fillStyle = PAL_L.redLo;
  ctx.beginPath();
  ctx.moveTo(-12, -29); ctx.lineTo(-5.6, -29);
  ctx.bezierCurveTo(-7.6, -19, -7.2, -9, -6.2, 1.6);
  ctx.lineTo(-12, 1.6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(126,23,27,0.45)';
  ctx.beginPath();
  ctx.moveTo(-11, -4.2); ctx.bezierCurveTo(-4, -2.2, 4, -2.2, 11, -4.4);
  ctx.lineTo(11, 2); ctx.lineTo(-11, 2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = PAL_L.redHi; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(7.4, -23.6); ctx.quadraticCurveTo(9.8, -17.2, 8.6, -10.6); ctx.stroke();
  ctx.restore();

  if (!back) {
    // exposed muscular chest V
    ctx.beginPath();
    ctx.moveTo(-1.2, -27.4); ctx.lineTo(4.6, -27.4);
    ctx.bezierCurveTo(5.4, -24.8, 7.2, -22.4, 7.0, -19.6);
    ctx.bezierCurveTo(6.8, -16.2, 4.6, -13.4, 2.2, -11.4);
    ctx.bezierCurveTo(0.2, -13.8, -1.6, -17.4, -1.8, -21.2);
    ctx.bezierCurveTo(-1.9, -23.8, -1.7, -25.8, -1.2, -27.4);
    ctx.closePath();
    fs(ctx, PAL_L.skin, 2.2);
    // pec shading + white tiger paint stripes
    line(ctx, [[-0.2, -19.7], [2.0, -18.2], [6.2, -19.2]], PAL_L.skinLo, 1.8);
    line(ctx, [[0.6, -25.4], [2.0, -23.2]], PAL_L.white, 1.7);
    line(ctx, [[2.8, -25.3], [3.9, -23.6]], PAL_L.white, 1.6);
    line(ctx, [[2.2, -20.6], [2.0, -16.4]], PAL_L.skinLo, 1.4);
    // gold lapel trims
    for (const side of [-1, 1]) {
      ctx.beginPath();
      if (side < 0) {
        ctx.moveTo(-1.2, -27.0); ctx.bezierCurveTo(-1.7, -23.6, -1.6, -19.0, 0.2, -15.6);
        ctx.bezierCurveTo(0.8, -14.4, 1.6, -13.2, 2.2, -12.2);
      } else {
        ctx.moveTo(4.8, -27.0); ctx.bezierCurveTo(5.8, -24.4, 7.2, -22.0, 6.9, -18.8);
        ctx.bezierCurveTo(6.6, -16.2, 5.2, -14.2, 3.5, -12.6);
      }
      ctx.strokeStyle = INK; ctx.lineWidth = 4.0; ctx.lineCap = 'round'; ctx.stroke();
      ctx.strokeStyle = PAL_L.gold; ctx.lineWidth = 2.2; ctx.stroke();
    }
    // mandarin collar
    ctx.beginPath();
    ctx.moveTo(-4.8, -28.9); ctx.lineTo(4.4, -28.9);
    ctx.quadraticCurveTo(5.4, -27.6, 4.6, -26.0);
    ctx.lineTo(-4.9, -26.0); ctx.closePath();
    fs(ctx, PAL_L.gold, 2.3);
    line(ctx, [[-3.2, -28.0], [-3.2, -26.8]], PAL_L.goldLo, 1.3);
    line(ctx, [[2.9, -28.0], [2.9, -26.8]], PAL_L.goldLo, 1.3);
    // batik kawung motifs
    kawung(ctx, -6.4, -20.6, 2.6, PAL_L.redDark, PAL_L.gold);
    kawung(ctx, -6.2, -11.6, 2.4, PAL_L.redDark, PAL_L.gold);
    kawung(ctx, 7.2, -9.4, 1.9, PAL_L.redDark, PAL_L.gold);
    disc(ctx, -5.6, -15.9, 0.8, PAL_L.gold);
    disc(ctx, -5.2, -6.4, 0.7, PAL_L.gold);
  } else {
    // back emblem: white tiger paw slash crest
    disc(ctx, -1.6, -15.6, 5.7, PAL_L.redDark, 2.2, PAL_L.gold);
    ctx.save();
    ctx.translate(-1.6, -15.6);
    for (let i = -1; i <= 1; i++) {
      ctx.save(); ctx.rotate(i * 0.48);
      ctx.beginPath();
      ctx.moveTo(-1.4 + i * 0.4, -4.4);
      ctx.quadraticCurveTo(1.8, -1.4, 1.0, 4.2);
      ctx.quadraticCurveTo(-0.8, 1.2, -1.8 - i * 0.2, -3.8);
      ctx.closePath();
      fs(ctx, PAL_L.white, 1.5);
      ctx.restore();
    }
    ctx.restore();
    kawung(ctx, -6.6, -21.6, 2.3, PAL_L.redDark, PAL_L.gold);
    kawung(ctx, 6.6, -21.6, 2.1, PAL_L.redDark, PAL_L.gold);
    kawung(ctx, 6.2, -8.6, 1.9, PAL_L.redDark, PAL_L.gold);
    // collar back
    ctx.beginPath();
    ctx.moveTo(-4.8, -28.9); ctx.lineTo(4.4, -28.9);
    ctx.quadraticCurveTo(5.4, -27.6, 4.6, -26.0);
    ctx.lineTo(-4.9, -26.0); ctx.closePath();
    fs(ctx, PAL_L.gold, 2.3);
  }

  // hem trim
  line(ctx, [[-6.8, -2.5], [-3, -1.6], [2, -1.5], [6.6, -2.3]], PAL_L.gold, 2.0);
  lodayaSash(ctx, back);
  ctx.restore();
}

function lodayaTails(ctx, rig, info, back) {
  const { state, time, attackT } = info;
  const streaming = state === 'run' || state === 'dash';
  const ph = streaming ? info.moveT * 38 + 0.5 : time * 7.2 + 0.5;
  const cfg = clothStream(ph, state, attackT);
  const anc = headToWorld(rig, back ? -0.5 : -8.8, back ? -4.2 : -2.6);
  const lenMul = state === 'down' ? 0.82 : (streaming ? 1.08 : 1.0);
  // tail 2 (darker, shorter, behind)
  const c2 = clothStream(ph + 1.4, state, attackT);
  const pts2 = streamPts(anc.x, anc.y + 1.2, 24 * lenMul, c2.dx, c2.dy, c2.amp * 1.1, ph + 1.6, c2.freq, 7);
  const g2 = drawRibbon(ctx, pts2, [4.0, 4.2, 3.8, 3.4, 2.9, 2.2, 1.5, 0.7], PAL_L.redLo, 2.7);
  ribbonStripes(ctx, g2, [2, 4, 6], PAL_L.white, 1.7, 0.9);
  // tail 1
  const pts1 = streamPts(anc.x, anc.y, 30 * lenMul, cfg.dx, cfg.dy, cfg.amp * 1.1, ph, cfg.freq, 7);
  const g1 = drawRibbon(ctx, pts1, [4.6, 5.0, 4.6, 4.1, 3.5, 2.8, 1.9, 0.9], PAL_L.red, 3.0);
  ribbonStripes(ctx, g1, [2, 4, 6], PAL_L.white, 2.0, 0.9);
  ribbonStripes(ctx, g1, [5], PAL_L.gold, 1.5, 0.65);
  // knot
  disc(ctx, anc.x, anc.y, 2.7, PAL_L.red, 2.3);
  disc(ctx, anc.x - 0.4, anc.y - 0.4, 1.0, PAL_L.goldHi);
}

function lodayaTigerTail(ctx, rig, info, back) {
  const { state, time, attackT } = info;
  const streaming = state === 'run' || state === 'dash';
  const ph = streaming ? info.moveT * 38 + 2.0 : time * 6.4 + 2.0;
  const cfg = clothStream(ph, state, attackT);
  const anc = torsoToWorld(rig, back ? -1.8 : -6.6, -2.4);
  const lenMul = state === 'down' ? 0.8 : (streaming ? 1.06 : 1.0);
  const pts = streamPts(anc.x, anc.y, 33 * lenMul, cfg.dx, cfg.dy + 0.12, cfg.amp * 1.15, ph, cfg.freq * 0.9, 8);
  const widths = [5.2, 5.8, 5.6, 5.2, 4.8, 4.2, 3.5, 2.6, 1.3];
  const g = drawRibbon(ctx, pts, widths, PAL_L.white, 2.9);
  ribbonStripes(ctx, g, [2, 3, 4, 5, 6, 7], '#2b1c1a', 2.1, 0.86);
  // crimson tip
  ctx.save(); ribbonTrace(ctx, g); ctx.clip();
  const tip = g.M[8], t7 = g.M[7];
  disc(ctx, tip.x - t7.tx * 1.2, tip.y - t7.ty * 1.2, 3.2, PAL_L.red);
  ctx.restore();
  // sash knot at root
  disc(ctx, anc.x, anc.y, 2.6, PAL_L.redLo, 2.3);
  disc(ctx, anc.x - 0.3, anc.y - 0.4, 0.95, PAL_L.gold);
}

function drawClawGauntlet(ctx, hand, elbow, far = false) {
  const ang = Math.atan2(hand.y - elbow.y, hand.x - elbow.x);
  ctx.save();
  ctx.translate(hand.x, hand.y); ctx.rotate(ang);
  if (far) ctx.globalAlpha *= 0.97;
  // wrist cuff
  rrectPath(ctx, -8.8, -5.5, 6.0, 11.0, 2.2); fs(ctx, PAL_L.gold, 2.8);
  line(ctx, [[-7.2, -3.8], [-4.4, -3.8]], PAL_L.goldHi, 1.3);
  // gauntlet body
  rrectPath(ctx, -4.4, -5.3, 9.8, 10.6, 2.8); fs(ctx, PAL_L.gold, 3.0);
  // upper highlight / lower shade
  line(ctx, [[-2.6, -4.0], [2.6, -4.0]], PAL_L.goldHi, 1.5);
  line(ctx, [[-2.6, 4.2], [2.2, 4.2]], PAL_L.goldLo, 1.6);
  // steel knuckle plate
  rrectPath(ctx, 0.6, -4.1, 5.1, 8.2, 1.9); fs(ctx, PAL_L.steel, 2.1);
  line(ctx, [[1.9, -2.2], [4.3, -2.2]], PAL_L.steelHi, 1.2);
  // crimson gem
  fillPts(ctx, [[-2.2, -1.7], [-0.7, 0], [-2.2, 1.7], [-3.7, 0]], PAL_L.redDark, 1.4);
  disc(ctx, -2.5, -0.4, 0.45, PAL_L.redHi);
  // three curved tiger-claw blades
  const blades = [
    { d: [[2.8, -4.5], [10.8, -9.9], [19.7, -8.1], [11.9, -5.8], [5.6, -1.3]], h: [[5.6, -4.9], [11.2, -7.3], [16.7, -7.3]] },
    { d: [[4.2, -1.5], [13.2, -2.1], [21.3, 0.4], [12.4, 0.9], [5.6, 1.6]], h: [[6.4, -0.9], [12.8, -1.0], [18.2, -0.2]] },
    { d: [[2.8, 4.2], [10.4, 9.8], [18.5, 9.3], [10.9, 6.1], [5.6, 1.3]], h: [[5.6, 4.2], [10.6, 6.9], [15.6, 7.8]] },
  ];
  for (const b of blades) {
    const [a, c1, c2, c3, e] = b.d;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(c1[0], c1[1], c2[0], c2[1]);
    ctx.quadraticCurveTo(c3[0], c3[1], e[0], e[1]); ctx.closePath();
    fs(ctx, PAL_L.steel, 2.5);
    line(ctx, b.h, PAL_L.steelHi, 1.15);
  }
  // tiny gold rivet at claw base
  disc(ctx, 4.6, 0.1, 1.25, PAL_L.goldLo, 1.4);
  ctx.restore();
}

function lodayaArm(ctx, arm, rig, info, far) {
  const { root, joint, end } = arm;
  const skin = far ? PAL_L.skinFar : PAL_L.skin;
  const skinHi = far ? '#d49462' : PAL_L.skinHi;
  // upper arm
  limb2(ctx, root.x, root.y, joint.x, joint.y, 8.5, 7.7, skin, OW);
  insideLimb(ctx, root.x, root.y, joint.x, joint.y, 8.5, 7.7, () => {
    ctx.strokeStyle = skinHi; ctx.lineWidth = 2.0; ctx.lineCap = 'round';
    const mx = lerp(root.x, joint.x, 0.45) - 1.6, my = lerp(root.y, joint.y, 0.45) - 1.0;
    ctx.beginPath(); ctx.moveTo(mx - 2.4, my + 2.6); ctx.lineTo(mx + 1.2, my - 2.2); ctx.stroke();
  }, 1.2);
  // forearm
  limb2(ctx, joint.x, joint.y, end.x, end.y, 7.9, 6.9, skin, OW);
  // subtle deltoid highlight (the thick upper-arm cap itself forms the shoulder)
  {
    const dx = joint.x - root.x, dy = joint.y - root.y;
    const dl = Math.hypot(dx, dy) || 1;
    const cx = root.x + dx / dl * 2.4, cy = root.y + dy / dl * 2.4;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, 3.0, Math.atan2(dy, dx) - 1.95, Math.atan2(dy, dx) - 1.25);
    ctx.strokeStyle = skinHi; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.stroke();
    ctx.restore();
  }
  // white tiger-stripe forearm wrap
  const ax = lerp(joint.x, end.x, 0.30), ay = lerp(joint.y, end.y, 0.30);
  const bx = lerp(joint.x, end.x, 0.86), by = lerp(joint.y, end.y, 0.86);
  limb2(ctx, ax, ay, bx, by, 7.6, 7.1, far ? PAL_L.whiteFar : PAL_L.white, 2.6);
  insideLimb(ctx, ax, ay, bx, by, 7.6, 7.1, () => {
    limbBand(ctx, { x: ax, y: ay }, { x: bx, y: by }, 0.28, '#2b1c1a', 4.4, 1.8, 1.2);
    limbBand(ctx, { x: ax, y: ay }, { x: bx, y: by }, 0.62, '#2b1c1a', 4.2, 1.8, 1.2);
    limbBand(ctx, { x: ax, y: ay }, { x: bx, y: by }, 0.46, PAL_L.gold, 4.2, 1.4, 1.2);
  }, 0.4);
  drawClawGauntlet(ctx, end, joint, far);
}

function lodayaLeg(ctx, leg, rig, info, far) {
  const { root: hip, joint: knee, end: ankle } = leg;
  const ang = Math.atan2(knee.y - hip.y, knee.x - hip.x);
  // baggy white pangsi thigh
  limb2(ctx, hip.x, hip.y, knee.x, knee.y, 10.6, 8.9, far ? PAL_L.whiteFar : PAL_L.white, OW);
  insideLimb(ctx, hip.x, hip.y, knee.x, knee.y, 10.6, 8.9, () => {
    ctx.save(); ctx.translate(hip.x, hip.y); ctx.rotate(ang);
    // shade strip toward back edge (local +y)
    ctx.strokeStyle = far ? '#a59c90' : PAL_L.whiteLo; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(2, 4.3); ctx.quadraticCurveTo(11, 4.1, 22, 3.2); ctx.stroke();
    // crimson tiger-flame marks on thigh
    ctx.fillStyle = PAL_L.red;
    const flames = [
      [5.2, 1.2, 4.0], [10.0, 1.4, 4.6], [15.0, 1.2, 4.2], [19.2, 1.0, 3.2],
    ];
    for (const [fx, lean, ln] of flames) {
      ctx.beginPath();
      ctx.moveTo(fx - lean - 1.2, -6.2);
      ctx.quadraticCurveTo(fx - 0.6, -2.6, fx + ln * 0.55, 0.6);
      ctx.quadraticCurveTo(fx + 0.4, -1.7, fx + 1.1 - lean - 0.6, -6.2);
      ctx.closePath(); ctx.fill();
    }
    // small flame tongues on the back half
    for (const [fx, ln] of [[8.6, 2.8], [13.8, 2.6], [18.4, 2.1]]) {
      ctx.beginPath();
      ctx.moveTo(fx, 6.2);
      ctx.quadraticCurveTo(fx + 0.8, 3.2, fx + 0.1, 1.2);
      ctx.quadraticCurveTo(fx - 0.5, 3.4, fx - 1.9, 6.2);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }, 0.9);
  // side seam (gold-cream)
  insideLimb(ctx, hip.x, hip.y, knee.x, knee.y, 10.6, 8.9, () => {
    ctx.save(); ctx.translate(hip.x, hip.y); ctx.rotate(ang);
    line(ctx, [[2.5, -2.6], [19.5, -2.0]], PAL_L.whiteLo, 1.2);
    ctx.restore();
  }, 1.7);
  // red wrapped shin
  limb2(ctx, knee.x, knee.y, ankle.x, ankle.y, 7.3, 6.1, far ? PAL_L.redLo : PAL_L.red, OW * 0.96);
  insideLimb(ctx, knee.x, knee.y, ankle.x, ankle.y, 7.3, 6.1, () => {
    const a = { x: knee.x, y: knee.y }, b = { x: ankle.x, y: ankle.y };
    limbBand(ctx, a, b, 0.24, far ? PAL_L.whiteFar : PAL_L.white, 4.6, 1.8, 2.3);
    limbBand(ctx, a, b, 0.52, PAL_L.gold, 4.4, 1.6, 2.3);
    limbBand(ctx, a, b, 0.78, far ? PAL_L.whiteFar : PAL_L.white, 4.2, 1.8, 2.1);
    // inner shade
    ctx.strokeStyle = hexA(INK, 0.28); ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(lerp(knee.x, ankle.x, 0.08) + 2.2, lerp(knee.y, ankle.y, 0.08));
    ctx.lineTo(lerp(knee.x, ankle.x, 0.9) + 1.8, lerp(knee.y, ankle.y, 0.9));
    ctx.stroke();
  }, 0.4);
  // sandal
  drawFoot(ctx, leg, rig.D, far ? PAL_L.redLo : PAL_L.red, PAL_L.gold, PAL_L.redDark, far);
}

function lodayaHead(ctx, rig, info, back) {
  const hd = rig.head;
  // neck
  limb2(ctx, rig.neck.x, rig.neck.y + 1.4, hd.x - hd.hu.x * 5.6, hd.y - hd.hu.y * 5.6, 6.0, 6.8, PAL_L.skin, OW);
  ctx.save();
  ctx.translate(hd.x, hd.y); ctx.rotate(hd.ang);
  if (!back) {
    // wild mane behind
    ctx.beginPath();
    ctx.moveTo(7.2, -8.6);
    ctx.bezierCurveTo(4.2, -14.0, 1.0, -17.6, -2.4, -21.8);
    ctx.lineTo(-0.2, -15.2); ctx.lineTo(-7.6, -22.2); ctx.lineTo(-6.0, -15.0);
    ctx.lineTo(-15.6, -18.4); ctx.lineTo(-12.2, -11.4); ctx.lineTo(-20.2, -9.6);
    ctx.lineTo(-13.6, -4.8); ctx.lineTo(-19.6, -0.4); ctx.lineTo(-12.4, 0.9);
    ctx.lineTo(-15.2, 6.0); ctx.lineTo(-8.6, 4.8);
    ctx.bezierCurveTo(-9.6, 1.0, -9.6, -3.0, -6.6, -7.4);
    ctx.closePath();
    fs(ctx, PAL_L.hair, OW);
    // crimson hair streak inside mane
    ctx.beginPath();
    ctx.moveTo(-1.4, -21.6);
    ctx.quadraticCurveTo(-5.6, -19.8, -7.6, -14.2);
    ctx.quadraticCurveTo(-4.0, -15.8, -0.8, -14.8);
    ctx.closePath(); fs(ctx, PAL_L.hairRed, 2.2);
    // hair highlights
    line(ctx, [[-9.6, -15.4], [-12.8, -12.6], [-11.4, -9.4]], PAL_L.hairHi, 2.0);
    line(ctx, [[-12.6, -5.4], [-15.2, -3.8]], PAL_L.hairHi, 1.7);
    line(ctx, [[-3.4, -17.4], [-5.0, -15.8]], PAL_L.hairHi, 1.5);
    // face
    ctx.beginPath();
    ctx.moveTo(-8.4, -4.0);
    ctx.bezierCurveTo(-8.2, -9.4, -2.8, -12.4, 3.0, -12.0);
    ctx.bezierCurveTo(8.6, -11.5, 11.9, -6.2, 12.1, -0.4);
    ctx.bezierCurveTo(12.2, 5.2, 9.6, 10.0, 4.2, 12.0);
    ctx.bezierCurveTo(0.0, 13.2, -5.4, 11.6, -8.2, 7.6);
    ctx.bezierCurveTo(-9.8, 5.2, -10.0, 2.0, -9.4, 0.4);
    ctx.closePath();
    fs(ctx, PAL_L.skin, OW);
    // jaw shading
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-8.4, -4.0); ctx.bezierCurveTo(-8.2, -9.4, -2.8, -12.4, 3.0, -12.0);
    ctx.bezierCurveTo(8.6, -11.5, 11.9, -6.2, 12.1, -0.4); ctx.bezierCurveTo(12.2, 5.2, 9.6, 10.0, 4.2, 12.0);
    ctx.bezierCurveTo(0.0, 13.2, -5.4, 11.6, -8.2, 7.6); ctx.bezierCurveTo(-9.8, 5.2, -10.0, 2.0, -9.4, 0.4); ctx.closePath();
    ctx.clip();
    ctx.fillStyle = PAL_L.skinLo;
    ctx.beginPath();
    ctx.moveTo(-11, 3.0); ctx.bezierCurveTo(-6, 8.0, -1, 11.2, 5, 13.0);
    ctx.lineTo(13, 13.5); ctx.lineTo(13, 6.2); ctx.bezierCurveTo(6, 9.6, -1, 8.0, -6, 2.6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(231,169,112,0.65)';
    ctx.beginPath(); ctx.ellipse(2.8, -7.6, 4.4, 1.5, -0.2, 0, TAU); ctx.fill();
    ctx.restore();
    // ear (set into the side of the head)
    disc(ctx, -8.4, 1.7, 2.25, PAL_L.skin, 2.3);
    line(ctx, [[-9.0, 0.9], [-8.0, 1.5], [-8.2, 2.6]], PAL_L.skinLo, 1.3);
    // tiger cheek stripes
    line(ctx, [[-3.3, 1.4], [-0.3, 2.4]], '#8a4a26', 1.45);
    line(ctx, [[-3.5, 3.9], [-0.8, 4.6]], '#8a4a26', 1.35);
    // eyes
    // near eye
    oval(ctx, 3.4, -1.1, 2.25, 1.95, PAL_L.teeth, 1.9, INK, -0.10);
    disc(ctx, 4.25, -1.3, 1.18, '#f5a623', 1.0);
    disc(ctx, 4.45, -1.35, 0.56, INK);
    disc(ctx, 4.75, -1.78, 0.42, '#ffffff');
    line(ctx, [[1.0, -1.7], [2.0, -2.9], [4.4, -3.25]], INK, 2.1);
    // far eye
    oval(ctx, 8.75, -1.25, 1.72, 1.88, PAL_L.teeth, 1.9, INK, -0.08);
    disc(ctx, 9.25, -1.4, 1.08, '#f5a623', 0.9);
    disc(ctx, 9.4, -1.45, 0.52, INK);
    disc(ctx, 9.65, -1.85, 0.38, '#ffffff');
    line(ctx, [[7.4, -2.75], [9.4, -3.05], [10.55, -2.25]], INK, 2.0);
    // fierce eyebrows
    fillPts(ctx, [[0.1, -5.8], [6.45, -3.8], [6.2, -2.65], [0.5, -4.15]], PAL_L.hair, 0);
    fillPts(ctx, [[7.55, -4.15], [11.4, -5.7], [11.65, -4.5], [7.95, -2.95]], PAL_L.hair, 0);
    // nose
    line(ctx, [[7.2, -0.5], [8.6, 0.9], [8.35, 2.0], [7.4, 2.35]], INK, 1.9);
    line(ctx, [[6.1, 0.4], [6.6, 0.0]], PAL_L.skinHi, 1.8);
    // confident fierce grin: dark backing + wide bright teeth (clean at small sizes)
    ctx.beginPath();
    ctx.moveTo(1.2, 4.6); ctx.quadraticCurveTo(6.0, 5.9, 10.5, 3.75);
    ctx.quadraticCurveTo(10.0, 8.7, 6.1, 9.15); ctx.quadraticCurveTo(2.5, 8.6, 1.2, 4.6);
    ctx.closePath();
    ctx.fillStyle = INK; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(2.15, 4.85); ctx.quadraticCurveTo(6.0, 5.72, 9.62, 4.22);
    ctx.quadraticCurveTo(9.25, 7.88, 6.05, 8.32); ctx.quadraticCurveTo(2.9, 7.95, 2.15, 4.85);
    ctx.closePath();
    ctx.fillStyle = PAL_L.teeth; ctx.fill();
    line(ctx, [[4.55, 5.35], [4.42, 7.8]], '#d3aa8c', 0.85);
    line(ctx, [[7.45, 5.15], [7.2, 8.05]], '#d3aa8c', 0.85);
    line(ctx, [[1.25, 4.5], [0.65, 3.65]], INK, 1.9);
    line(ctx, [[1.9, 4.4], [1.5, 3.75]], PAL_L.teeth, 1.5);
    // lower lip shade
    line(ctx, [[3.5, 9.3], [5.8, 9.6], [7.9, 8.8]], PAL_L.skinLo, 1.3);
    // ouch expression (hit / down): squeezed eyes + gritted mouth
    if (info.state === 'hit' || info.state === 'down') {
      ctx.fillStyle = PAL_L.skin;
      ctx.beginPath(); ctx.ellipse(6.0, -0.75, 6.15, 2.75, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(6.1, 6.3, 5.5, 2.7, 0, 0, TAU); ctx.fill();
      // squeezed eyes: > <
      line(ctx, [[1.1, -2.5], [5.0, -1.3], [1.4, 0.0]], INK, 2.4);
      line(ctx, [[10.0, -2.55], [7.6, -1.4], [10.0, -0.1]], INK, 2.3);
      line(ctx, [[0.7, -2.9], [0.1, -3.7]], INK, 1.7);
      // nose redraw
      line(ctx, [[7.2, -0.5], [8.6, 0.9], [8.35, 2.0], [7.4, 2.35]], INK, 1.9);
      // open gritted mouth
      ctx.beginPath();
      ctx.moveTo(2.4, 4.9); ctx.quadraticCurveTo(6.0, 6.3, 9.7, 4.7);
      ctx.quadraticCurveTo(9.2, 8.2, 6.1, 8.4); ctx.quadraticCurveTo(3.0, 8.0, 2.4, 4.9);
      ctx.closePath(); fs(ctx, PAL_L.mouth, 2.1);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(2.4, 4.9); ctx.quadraticCurveTo(6.0, 6.3, 9.7, 4.7);
      ctx.quadraticCurveTo(9.2, 8.2, 6.1, 8.4); ctx.quadraticCurveTo(3.0, 8.0, 2.4, 4.9); ctx.closePath(); ctx.clip();
      ctx.fillStyle = PAL_L.teeth;
      ctx.beginPath(); ctx.moveTo(2.2, 4.7); ctx.quadraticCurveTo(6.0, 6.2, 9.9, 4.6);
      ctx.lineTo(9.6, 6.15); ctx.quadraticCurveTo(6.0, 7.4, 2.6, 6.0); ctx.closePath(); ctx.fill();
      line(ctx, [[6.0, 5.6], [5.95, 7.4]], '#8a5a44', 1.05);
      ctx.restore();
    }
    // iket sunda headband
    const band = () => {
      ctx.beginPath();
      ctx.moveTo(-10.9, -5.2);
      ctx.bezierCurveTo(-7.2, -10.2, 1.6, -11.8, 11.2, -9.0);
      ctx.lineTo(12.0, -6.0);
      ctx.bezierCurveTo(4.0, -7.9, -4.4, -7.2, -10.4, -2.6);
      ctx.closePath();
    };
    band(); fs(ctx, PAL_L.red, 3.0);
    ctx.save(); band(); ctx.clip();
    for (const sx of [-7.2, -3.0, 1.2, 5.4, 9.2]) {
      ctx.beginPath();
      ctx.moveTo(sx - 0.9, -13); ctx.lineTo(sx + 1.5, -13);
      ctx.lineTo(sx + 1.8, -1); ctx.lineTo(sx - 0.4, -1); ctx.closePath();
      ctx.fillStyle = PAL_L.white; ctx.fill();
    }
    ctx.restore();
    // small gold line on band lower edge
    line(ctx, [[-9.6, -4.4], [-3.4, -7.2], [3.6, -8.1], [10.8, -6.9]], PAL_L.gold, 1.35);
    // knot
    disc(ctx, -10.4, -3.8, 2.5, PAL_L.red, 2.4);
    disc(ctx, -10.8, -4.2, 0.9, PAL_L.goldHi);
    // spiky forelock over band
    ctx.beginPath();
    ctx.moveTo(-4.6, -10.6);
    ctx.bezierCurveTo(-2.6, -15.0, -0.6, -18.6, 1.0, -21.8);
    ctx.lineTo(2.4, -15.4); ctx.lineTo(5.6, -19.8); ctx.lineTo(6.4, -13.4);
    ctx.lineTo(10.6, -15.4); ctx.lineTo(9.4, -9.2);
    ctx.bezierCurveTo(4.6, -10.6, 0.2, -11.2, -4.6, -10.6);
    ctx.closePath(); fs(ctx, PAL_L.hair, 3.0);
    // crimson front streak
    ctx.beginPath();
    ctx.moveTo(1.6, -20.4); ctx.quadraticCurveTo(3.8, -17.0, 4.3, -13.6);
    ctx.lineTo(3.0, -13.6); ctx.quadraticCurveTo(2.3, -16.8, 0.7, -19.4);
    ctx.closePath(); fs(ctx, PAL_L.hairRed, 1.8);
    line(ctx, [[6.0, -16.8], [8.4, -13.2]], PAL_L.hairHi, 1.6);
    line(ctx, [[-1.8, -15.6], [-3.2, -12.0]], PAL_L.hairHi, 1.6);
  } else {
    // back of head: full wild hair, band wrapping around, no face
    ctx.beginPath();
    ctx.moveTo(9.6, -6.2);
    ctx.bezierCurveTo(11.4, -11.6, 8.6, -17.2, 4.2, -19.6);
    ctx.lineTo(5.0, -14.4); ctx.lineTo(0.4, -22.0); ctx.lineTo(-1.8, -16.4);
    ctx.lineTo(-7.6, -22.4); ctx.lineTo(-6.4, -16.0); ctx.lineTo(-14.8, -18.0);
    ctx.lineTo(-11.6, -11.4); ctx.lineTo(-19.2, -9.4); ctx.lineTo(-12.8, -4.6);
    ctx.lineTo(-18.2, 0.6); ctx.lineTo(-11.2, 2.0); ctx.lineTo(-13.2, 7.6);
    ctx.lineTo(-6.6, 6.2); ctx.lineTo(-4.4, 12.2);
    ctx.bezierCurveTo(-1.0, 10.6, 2.2, 10.8, 5.8, 11.8);
    ctx.bezierCurveTo(7.8, 8.0, 9.2, 4.2, 9.6, -0.2);
    ctx.closePath(); fs(ctx, PAL_L.hair, OW);
    // crimson streak
    ctx.beginPath();
    ctx.moveTo(-2.0, -21.8); ctx.quadraticCurveTo(-6.0, -19.6, -7.6, -14.4);
    ctx.quadraticCurveTo(-4.2, -15.8, -0.8, -14.8); ctx.closePath();
    fs(ctx, PAL_L.hairRed, 2.2);
    line(ctx, [[-9.8, -15.0], [-13.2, -12.0]], PAL_L.hairHi, 2.0);
    line(ctx, [[-1.0, -9.6], [-2.6, -4.0], [-1.0, 1.6]], PAL_L.hairHi, 1.8);
    line(ctx, [[4.0, -9.8], [3.2, -4.0], [4.4, 2.2]], PAL_L.hairHi, 1.8);
    line(ctx, [[-11.0, 2.6], [-12.4, 5.2]], PAL_L.hairHi, 1.6);
    // band around back of head
    const bandB = () => {
      ctx.beginPath();
      ctx.moveTo(-11.6, -7.2);
      ctx.bezierCurveTo(-6.0, -11.0, 5.2, -11.2, 11.2, -7.6);
      ctx.lineTo(11.0, -4.9);
      ctx.bezierCurveTo(5.0, -8.0, -5.2, -7.8, -11.2, -4.2);
      ctx.closePath();
    };
    bandB(); fs(ctx, PAL_L.red, 2.9);
    ctx.save(); bandB(); ctx.clip();
    for (const sx of [-7.6, -3.4, 1.0, 5.2, 8.8]) {
      ctx.beginPath();
      ctx.moveTo(sx - 0.8, -12); ctx.lineTo(sx + 1.4, -12);
      ctx.lineTo(sx + 1.6, -2); ctx.lineTo(sx - 0.4, -2); ctx.closePath();
      ctx.fillStyle = PAL_L.white; ctx.fill();
    }
    ctx.restore();
    // knot at back centre + gold pin
    disc(ctx, 0.0, -6.6, 2.6, PAL_L.red, 2.4);
    fillPts(ctx, [[0, -8.4], [1.4, -6.6], [0, -4.8], [-1.4, -6.6]], PAL_L.gold, 1.4);
    // upper forelock spikes
    ctx.beginPath();
    ctx.moveTo(-6.4, -10.4); ctx.lineTo(-4.6, -15.8); ctx.lineTo(-2.2, -11.8);
    ctx.lineTo(0.6, -17.2); ctx.lineTo(2.8, -11.6); ctx.lineTo(6.4, -15.4);
    ctx.lineTo(7.6, -9.4); ctx.bezierCurveTo(3.0, -10.8, -1.8, -11.2, -6.4, -10.4);
    ctx.closePath(); fs(ctx, PAL_L.hair, 2.7);
    line(ctx, [[-2.6, -14.4], [-1.0, -11.8]], PAL_L.hairHi, 1.4);
  }
  ctx.restore();
}

function drawLodaya(ctx, rig, info, opts, back) {
  const { state, time } = info;
  // 1. back cloth
  lodayaTigerTail(ctx, rig, info, back);
  lodayaTails(ctx, rig, info, back);
  // 2. far arm
  lodayaArm(ctx, rig.armB, rig, info, true);
  // 3. legs
  lodayaLeg(ctx, rig.legB, rig, info, true);
  lodayaLeg(ctx, rig.legF, rig, info, false);
  // 4. torso
  lodayaTorso(ctx, rig, info, back);
  // 5. head
  lodayaHead(ctx, rig, info, back);
  // 6. near arm
  lodayaArm(ctx, rig.armF, rig, info, false);
}

/* ================================================================== */
/*  KENARI — Dewi Panah Surya                                         */
/* ================================================================== */
function kenariSelendang(ctx, rig, info, back) {
  const { state, attackT, time } = info;
  const streaming = state === 'run' || state === 'dash';
  const ph = streaming ? info.moveT * 40 + 1.0 : time * 7.6 + 1.0;
  const lenMul = state === 'down' ? 0.82 : (streaming ? 1.08 : 1.0);
  const idleDrape = state === 'idle' || state === 'victory' || state === 'spawn';
  const ampMul = state === 'down' ? 0.4 : (idleDrape ? 1.9 : 1.05);
  // ribbon 1 — main orange selendang from upper back / shoulder
  const a1 = torsoToWorld(rig, back ? 0.5 : -5.0, back ? -18.5 : -18.0);
  const c1 = clothStream(ph, state, attackT);
  const pts1 = streamPts(a1.x, a1.y, 35 * lenMul, c1.dx, c1.dy + (idleDrape ? 0.10 : -0.05), c1.amp * ampMul, ph, c1.freq * 1.04, 8);
  const g1 = drawRibbon(ctx, pts1, [4.8, 5.8, 6.0, 5.6, 5.0, 4.3, 3.4, 2.4, 1.2], PAL_K.orange, 2.9);
  ctx.save(); ribbonTrace(ctx, g1); ctx.clip();
  const mt = g1.M[8];
  disc(ctx, mt.x - mt.tx * 1.2, mt.y - mt.ty * 1.2, 3.0, PAL_K.gold);
  // inner gold ribbon line
  ctx.strokeStyle = PAL_K.goldHi; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < g1.M.length; i++) {
    const m = g1.M[i];
    const px = m.x + m.nx * 0.9, py = m.y + m.ny * 0.9;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  // darker underside stripe on the other edge
  ctx.strokeStyle = PAL_K.orangeLo; ctx.lineWidth = 1.7;
  ctx.beginPath();
  for (let i = 0; i < g1.M.length; i++) {
    const m = g1.M[i]; const px = m.x - m.nx * (m.w * 0.30), py = m.y - m.ny * (m.w * 0.30);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
  drawCurl(ctx, g1.M[4].x, g1.M[4].y, g1.M[4].ang, 1.1, PAL_K.goldHi, 1.6);
  // ribbon 2 — shorter amber ribbon from waist back
  const a2 = torsoToWorld(rig, back ? -1.8 : -5.4, -3.6);
  const c2 = clothStream(ph + 1.7, state, attackT);
  const pts2 = streamPts(a2.x, a2.y, 29 * lenMul, c2.dx, c2.dy + (idleDrape ? 0.20 : 0.10), c2.amp * 1.05 * ampMul * 0.9, ph + 1.7, c2.freq, 8);
  const g2 = drawRibbon(ctx, pts2, [4.0, 4.8, 5.2, 4.8, 4.2, 3.5, 2.7, 1.9, 1.2], '#ffb238', 2.7);
  ribbonStripes(ctx, g2, [2, 4, 6, 7], PAL_K.cloth, 1.6, 0.64);
  ribbonStripes(ctx, g2, [5], PAL_K.teal, 1.7, 0.8);
  // small gold-orange knot at shoulder
  disc(ctx, a1.x, a1.y, 2.6, PAL_K.orange, 2.3);
  disc(ctx, a1.x - 0.3, a1.y - 0.5, 1.0, PAL_K.goldHi);
}

function kenariKerisSheath(ctx, rig) {
  const p = rig.pose;
  const a = torsoToWorld(rig, -5.0, -0.8);
  ctx.save();
  ctx.translate(a.x, a.y); ctx.rotate(p.lean - 0.26);
  // wavy sheath
  ctx.beginPath();
  ctx.moveTo(-1.8, 1.0);
  ctx.bezierCurveTo(-3.0, 5.0, 1.6, 7.0, 0.8, 10.2);
  ctx.bezierCurveTo(-0.8, 13.2, 1.0, 15.4, 0.2, 18.0);
  ctx.bezierCurveTo(1.8, 14.0, 3.6, 10.6, 2.5, 6.6);
  ctx.bezierCurveTo(2.0, 4.0, 1.4, 2.4, 1.8, 1.0);
  ctx.closePath(); fs(ctx, '#3d271c', 2.3);
  // gold bands
  line(ctx, [[-1.3, 5.2], [2.4, 5.6]], PAL_K.gold, 1.7);
  line(ctx, [[-0.4, 9.6], [2.8, 9.9]], PAL_K.gold, 1.6);
  line(ctx, [[-0.8, 13.6], [1.8, 13.9]], PAL_K.gold, 1.5);
  // hilt
  rrectPath(ctx, -1.8, -5.4, 3.8, 6.2, 1.5); fs(ctx, PAL_K.gold, 2.3);
  line(ctx, [[-0.7, -4.2], [-0.7, -0.6]], PAL_K.goldHi, 1.2);
  // curved pommel
  ctx.beginPath();
  ctx.moveTo(-1.8, -5.0);
  ctx.bezierCurveTo(-3.8, -6.6, -5.0, -9.2, -3.0, -10.4);
  ctx.bezierCurveTo(-0.8, -11.2, 2.0, -9.0, 1.8, -5.2);
  ctx.closePath(); fs(ctx, PAL_K.gold, 2.3);
  line(ctx, [[-2.7, -8.8], [-1.4, -7.0]], PAL_K.goldHi, 1.3);
  // guard
  rrectPath(ctx, -3.2, 0.3, 6.4, 1.9, 0.9); fs(ctx, PAL_K.goldLo, 2.0);
  ctx.restore();
}

function drawKerisInHand(ctx, arm, far = true) {
  const hand = arm.end, elbow = arm.joint;
  const ang = Math.atan2(hand.y - elbow.y, hand.x - elbow.x);
  ctx.save();
  ctx.translate(hand.x, hand.y); ctx.rotate(ang); ctx.scale(1.14, 1.14);
  // hilt behind the fist
  rrectPath(ctx, -7.4, -2.7, 7.8, 5.4, 1.8); fs(ctx, PAL_K.gold, 2.4);
  line(ctx, [[-6.2, -1.5], [-3.2, -1.5]], PAL_K.goldHi, 1.2);
  // guard
  rrectPath(ctx, 0.2, -4.3, 3.0, 8.6, 1.3); fs(ctx, PAL_K.goldLo, 2.3);
  // wavy keris blade
  ctx.beginPath();
  ctx.moveTo(3.2, -2.2);
  ctx.bezierCurveTo(6.0, -4.8, 8.2, 0.6, 11.2, -1.8);
  ctx.bezierCurveTo(14.0, -4.0, 15.6, 0.8, 18.4, -1.8);
  ctx.bezierCurveTo(20.8, -3.6, 23.0, -2.8, 25.2, -0.6);
  ctx.bezierCurveTo(22.8, 0.9, 20.2, 2.4, 17.6, 1.2);
  ctx.bezierCurveTo(14.8, -0.1, 13.4, 2.7, 10.4, 1.4);
  ctx.bezierCurveTo(7.4, 0.3, 6.2, 2.2, 3.2, 1.2);
  ctx.closePath(); fs(ctx, PAL_K.steel, 2.2);
  line(ctx, [[6.2, -0.9], [8.6, -0.9], [11.2, 0.2], [14.2, -0.6], [16.8, 0.1], [20.2, -0.8]], '#ffffff', 1.0);
  // small gold ganja ornament
  disc(ctx, 2.0, 0, 1.3, PAL_K.goldHi, 1.2);
  // fist gripping the hilt
  disc(ctx, -1.4, 0, 3.05, far ? PAL_K.skinFar : PAL_K.skin, 2.5);
  line(ctx, [[-2.6, -1.2], [-0.2, -1.4]], PAL_K.skinHi, 1.1);
  ctx.restore();
}

function kenariArm(ctx, arm, rig, info, far) {
  const { root, joint, end } = arm;
  const p = rig.pose;
  const skin = far ? PAL_K.skinFar : PAL_K.skin;
  const gold = far ? PAL_K.goldFar : PAL_K.gold;
  // upper arm (skin, mostly covered by armored sleeve)
  limb2(ctx, root.x, root.y, joint.x, joint.y, 5.7, 5.0, skin, 2.9);
  // three-quarter armored sleeve
  const sEnd = { x: lerp(root.x, joint.x, 0.64), y: lerp(root.y, joint.y, 0.64) };
  limb2(ctx, root.x, root.y, sEnd.x, sEnd.y, 7.2, 6.2, gold, 2.9);
  insideLimb(ctx, root.x, root.y, sEnd.x, sEnd.y, 7.2, 6.2, () => {
    limbBand(ctx, root, sEnd, 0.80, PAL_K.teal, 3.6, 2.0, 0.3);
    ctx.strokeStyle = far ? PAL_K.goldLo : PAL_K.goldHi; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(lerp(root.x, sEnd.x, 0.2) - 1.2, lerp(root.y, sEnd.y, 0.2) - 1.4);
    ctx.lineTo(lerp(root.x, sEnd.x, 0.62) - 1.0, lerp(root.y, sEnd.y, 0.62) - 1.2);
    ctx.stroke();
  }, 0.6);
  // petal shoulder pauldron (compact, sits on the shoulder cap)
  ctx.save();
  ctx.translate(root.x + 1.5, root.y + 0.2); ctx.rotate(p.lean * 0.55 - 0.18); ctx.scale(0.74, 0.74);
  ctx.beginPath();
  ctx.moveTo(-4.7, 1.7);
  ctx.bezierCurveTo(-5.7, -2.4, -2.2, -5.8, 2.4, -5.6);
  ctx.bezierCurveTo(4.4, -5.4, 5.9, -3.6, 6.1, -1.2);
  ctx.bezierCurveTo(3.2, 1.9, -1.8, 2.8, -4.7, 1.7);
  ctx.closePath(); fs(ctx, gold, 3.2);
  ctx.beginPath(); ctx.moveTo(-2.8, -0.4); ctx.quadraticCurveTo(-1.0, -3.8, 2.8, -3.8);
  ctx.strokeStyle = far ? PAL_K.goldLo : PAL_K.goldHi; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.stroke();
  disc(ctx, 1.5, -1.5, 1.5, PAL_K.teal, 1.7);
  disc(ctx, 1.1, -1.9, 0.55, '#ffffff');
  ctx.restore();
  // forearm
  limb2(ctx, joint.x, joint.y, end.x, end.y, 5.4, 4.7, skin, 2.9);
  // gold bracer cuff
  const cA = { x: lerp(joint.x, end.x, 0.60), y: lerp(joint.y, end.y, 0.60) };
  limb2(ctx, cA.x, cA.y, end.x, end.y, 5.8, 5.3, gold, 2.4);
  insideLimb(ctx, cA.x, cA.y, end.x, end.y, 5.8, 5.3, () => {
    limbBand(ctx, cA, end, 0.48, PAL_K.teal, 3.2, 1.6, 0.2);
  }, 0.4);
  // hand / fist
  const dx = end.x - joint.x, dy = end.y - joint.y; const dl = Math.hypot(dx, dy) || 1;
  const hx = end.x + dx / dl * 1.4, hy = end.y + dy / dl * 1.4;
  disc(ctx, hx, hy, 3.05, skin, 2.5);
  ctx.beginPath(); ctx.arc(hx - 0.8, hy - 0.8, 1.5, Math.PI * 1.05, Math.PI * 1.6);
  ctx.strokeStyle = PAL_K.skinHi; ctx.lineWidth = 1.2; ctx.lineCap = 'round'; ctx.stroke();
}

function kenariLeg(ctx, leg, rig, info, far) {
  const { root: hip, joint: knee, end: ankle } = leg;
  const pants = far ? PAL_K.pantsFar : PAL_K.pants;
  const hi = far ? '#166575' : PAL_K.pantsHi;
  const ang = Math.atan2(knee.y - hip.y, knee.x - hip.x);
  // fitted teal thigh
  limb2(ctx, hip.x, hip.y, knee.x, knee.y, 8.0, 6.8, pants, 3.1);
  insideLimb(ctx, hip.x, hip.y, knee.x, knee.y, 8.0, 6.8, () => {
    ctx.save(); ctx.translate(hip.x, hip.y); ctx.rotate(ang);
    ctx.lineCap = 'round';
    ctx.strokeStyle = hi; ctx.lineWidth = 1.9;
    ctx.beginPath(); ctx.moveTo(3, -2.5); ctx.quadraticCurveTo(11, -2.8, 20, -2.0); ctx.stroke();
    ctx.strokeStyle = PAL_K.pantsLo; ctx.lineWidth = 2.3;
    ctx.beginPath(); ctx.moveTo(3, 2.7); ctx.quadraticCurveTo(11, 2.9, 20, 2.2); ctx.stroke();
    ctx.restore();
  }, 0.8);
  // shin
  limb2(ctx, knee.x, knee.y, ankle.x, ankle.y, 6.0, 5.0, far ? PAL_K.pantsLo : '#0c5260', 3.0);
  insideLimb(ctx, knee.x, knee.y, ankle.x, ankle.y, 6.0, 5.0, () => {
    const a = { x: knee.x, y: knee.y }, b = { x: ankle.x, y: ankle.y };
    ctx.strokeStyle = hi; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(lerp(a.x, b.x, 0.25) + 1.7, lerp(a.y, b.y, 0.25));
    ctx.lineTo(lerp(a.x, b.x, 0.72) + 1.5, lerp(a.y, b.y, 0.72));
    ctx.stroke();
  }, 0.8);
  // gold ankle cuff
  const cA = { x: lerp(knee.x, ankle.x, 0.80), y: lerp(knee.y, ankle.y, 0.80) };
  limb2(ctx, cA.x, cA.y, ankle.x, ankle.y, 6.1, 5.7, far ? PAL_K.goldFar : PAL_K.gold, 2.3);
  insideLimb(ctx, cA.x, cA.y, ankle.x, ankle.y, 6.1, 5.7, () => {
    limbBand(ctx, cA, ankle, 0.45, PAL_K.teal, 3.2, 1.5, 0.2);
  }, 0.2);
  // gold knee guard
  const shinAng = Math.atan2(ankle.y - knee.y, ankle.x - knee.x);
  ctx.save();
  ctx.translate(knee.x, knee.y); ctx.rotate(shinAng - Math.PI / 2);
  ctx.beginPath();
  ctx.moveTo(0, -4.9); ctx.lineTo(3.9, -1.9); ctx.lineTo(3.5, 2.4);
  ctx.lineTo(0, 4.9); ctx.lineTo(-3.5, 2.4); ctx.lineTo(-3.9, -1.9);
  ctx.closePath(); fs(ctx, far ? PAL_K.goldFar : PAL_K.gold, 2.6);
  line(ctx, [[-1.8, -1.6], [0, -3.1], [1.8, -1.6]], far ? PAL_K.goldLo : PAL_K.goldHi, 1.4);
  fillPts(ctx, [[0, -1.6], [1.25, 0.2], [0, 2.4], [-1.25, 0.2]], PAL_K.teal, 1.2);
  disc(ctx, -0.3, -0.1, 0.38, '#ffffff');
  ctx.restore();
  // ankle bells
  const dx = (ankle.x - knee.x), dy = (ankle.y - knee.y); const dl = Math.hypot(dx, dy) || 1;
  const tx = dx / dl, ty = dy / dl, nx = -ty, ny = tx;
  const b1 = { x: ankle.x + nx * 3.4 + tx * 0.8, y: ankle.y + ny * 3.4 + ty * 0.8 };
  const b2 = { x: ankle.x + nx * 1.0 + tx * 3.0, y: ankle.y + ny * 1.0 + ty * 3.0 };
  line(ctx, [[ankle.x + nx * 1.6, ankle.y + ny * 1.6], [b1.x, b1.y]], INK, 1.6);
  disc(ctx, b1.x, b1.y, 1.85, far ? PAL_K.goldFar : PAL_K.gold, 1.9);
  disc(ctx, b2.x, b2.y, 1.45, far ? PAL_K.goldFar : PAL_K.gold, 1.8);
  disc(ctx, b1.x - 0.5, b1.y - 0.6, 0.5, '#ffffff');
  line(ctx, [[b1.x - 0.7, b1.y + 0.5], [b1.x + 0.7, b1.y + 0.5]], PAL_K.goldLo, 1.0);
  // foot
  drawFoot(ctx, leg, rig.D, far ? '#0a4450' : '#0c4b58', far ? PAL_K.goldFar : PAL_K.gold, PAL_K.tealHi, far);
}

function kenariSash(ctx) {
  const band = () => {
    ctx.beginPath();
    ctx.moveTo(-6.6, -6.1);
    ctx.bezierCurveTo(-2.0, -6.8, 2.6, -6.8, 6.4, -6.1);
    ctx.lineTo(6.6, 0.5);
    ctx.bezierCurveTo(2.4, 1.3, -2.4, 1.3, -6.8, 0.5);
    ctx.closePath();
  };
  band(); fs(ctx, PAL_K.teal, 2.8);
  ctx.save(); band(); ctx.clip();
  // top/bottom gold trims
  line(ctx, [[-7, -5.2], [-2, -5.6], [2.4, -5.6], [7, -5.2]], PAL_K.goldHi, 1.5);
  line(ctx, [[-7, -0.3], [-2, 0.2], [2.4, 0.2], [7, -0.3]], PAL_K.gold, 1.5);
  // kawung batik motifs
  kawung(ctx, -4.0, -2.7, 2.25, PAL_K.goldHi, PAL_K.orange);
  kawung(ctx, 0.2, -2.9, 2.25, PAL_K.orangeHi, PAL_K.tealLo);
  kawung(ctx, 4.2, -2.7, 2.1, PAL_K.goldHi, PAL_K.orange);
  // parang diagonal hints
  for (const [x0, y0] of [[-5.7, -4.7], [-2.0, -0.7], [2.2, -4.6], [5.3, -0.8], [-5.2, -0.6]]) {
    line(ctx, [[x0, y0 - 1.2], [x0 + 1.2, y0 + 0.9]], PAL_K.goldHi, 1.3);
  }
  ctx.restore();
}

function kenariTorso(ctx, rig, info, back) {
  const p = rig.pose;
  ctx.save();
  ctx.translate(rig.P.x, rig.P.y); ctx.rotate(p.lean);
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(-5.1, -1.0);
    ctx.bezierCurveTo(-5.6, -5.8, -4.9, -9.6, -5.0, -12.2);
    ctx.bezierCurveTo(-6.0, -15.2, -6.6, -18.4, -5.7, -21.0);
    ctx.bezierCurveTo(-5.1, -22.9, -3.2, -24.3, -0.8, -24.8);
    ctx.lineTo(2.8, -24.8);
    ctx.bezierCurveTo(5.4, -24.3, 6.8, -21.8, 6.6, -18.8);
    ctx.bezierCurveTo(6.6, -15.8, 5.8, -13.4, 4.6, -11.0);
    ctx.bezierCurveTo(3.8, -8.6, 4.2, -4.6, 4.8, -1.0);
    ctx.closePath();
  };
  body(); fs(ctx, PAL_K.gold, OW);
  ctx.save(); body(); ctx.clip();
  // back/left shade
  ctx.fillStyle = PAL_K.goldLo;
  ctx.beginPath();
  ctx.moveTo(-7.2, -26); ctx.lineTo(-2.6, -26);
  ctx.bezierCurveTo(-3.5, -17, -3.0, -9, -2.7, 2);
  ctx.lineTo(-7.2, 2); ctx.closePath(); ctx.fill();
  // under-bust shade
  ctx.fillStyle = 'rgba(182,120,24,0.55)';
  ctx.beginPath();
  ctx.moveTo(0.5, -13.4); ctx.quadraticCurveTo(4.2, -11.9, 7.2, -13.8);
  ctx.lineTo(7.2, -11.8); ctx.quadraticCurveTo(4.0, -10.2, 0.5, -11.6); ctx.closePath(); ctx.fill();
  ctx.restore();
  // armored rib panels
  ctx.save(); body(); ctx.clip();
  line(ctx, [[-4.0, -21.4], [-4.4, -16.2], [-3.6, -11.8]], PAL_K.goldLo, 1.7);
  line(ctx, [[4.6, -21.2], [5.6, -17.2], [4.3, -13.2]], PAL_K.goldLo, 1.5);
  line(ctx, [[5.4, -16.9], [6.1, -17.1], [6.2, -19.2], [5.5, -21.5]], PAL_K.goldHi, 1.9);
  ctx.restore();

  if (!back) {
    // V-neck skin opening
    ctx.beginPath();
    ctx.moveTo(-0.8, -24.9); ctx.lineTo(3.0, -24.9);
    ctx.lineTo(3.9, -20.2); ctx.lineTo(3.1, -15.4); ctx.lineTo(0.1, -19.4);
    ctx.closePath(); fs(ctx, PAL_K.skin, 2.0);
    line(ctx, [[1.3, -23.2], [2.3, -20.6]], PAL_K.skinLo, 1.4);
    // lapel trims
    ctx.beginPath();
    ctx.moveTo(-0.8, -24.6); ctx.bezierCurveTo(0.2, -21.0, 1.5, -17.8, 3.1, -15.2);
    ctx.strokeStyle = PAL_K.goldLo; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = PAL_K.goldHi; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(3.2, -24.6); ctx.bezierCurveTo(4.2, -21.4, 4.6, -18.8, 3.2, -15.2);
    ctx.strokeStyle = PAL_K.goldLo; ctx.lineWidth = 3.4; ctx.stroke();
    ctx.strokeStyle = PAL_K.goldHi; ctx.lineWidth = 1.6; ctx.stroke();
    // collar bones
    line(ctx, [[-2.6, -22.8], [-1.0, -24.2]], PAL_K.goldLo, 1.8);
    line(ctx, [[4.2, -22.8], [3.2, -24.2]], PAL_K.goldLo, 1.8);
    // kerosang brooch chain
    ctx.beginPath(); ctx.moveTo(3.0, -16.2); ctx.quadraticCurveTo(4.6, -13.6, 3.5, -11.2);
    ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = PAL_K.goldHi; ctx.lineWidth = 1.3; ctx.stroke();
    for (const [bx, by, br] of [[3.0, -16.3, 2.05], [3.55, -11.2, 1.75]]) {
      disc(ctx, bx, by, br, PAL_K.gold, 1.9);
      disc(ctx, bx, by, br * 0.52, PAL_K.teal, 1.0);
      disc(ctx, bx - br * 0.32, by - br * 0.34, br * 0.26, '#ffffff');
    }
    // lower closure dots
    disc(ctx, 3.7, -8.2, 0.85, PAL_K.goldLo);
    disc(ctx, 4.0, -6.8, 0.7, PAL_K.goldHi);
    kawung(ctx, -2.6, -8.4, 1.9, PAL_K.goldLo, PAL_K.teal);
  } else {
    // back: armor seams + batik motif
    line(ctx, [[0.2, -24.0], [-0.2, -15.8], [0.2, -6.8]], PAL_K.goldLo, 1.9);
    line(ctx, [[-4.2, -19.6], [-2.0, -17.2], [0.0, -16.0]], PAL_K.goldLo, 1.6);
    line(ctx, [[4.4, -19.4], [2.4, -17.2], [0.2, -16.0]], PAL_K.goldLo, 1.6);
    kawung(ctx, -0.2, -20.6, 2.4, PAL_K.teal, PAL_K.goldHi);
    kawung(ctx, 2.0, -9.2, 1.8, PAL_K.goldLo, PAL_K.teal);
    kawung(ctx, -3.0, -8.6, 1.7, PAL_K.goldLo, PAL_K.orange);
    // collar
    ctx.beginPath();
    ctx.moveTo(-3.6, -25.0); ctx.quadraticCurveTo(0.2, -23.4, 4.2, -25.0);
    ctx.strokeStyle = INK; ctx.lineWidth = 4.2; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = PAL_K.goldHi; ctx.lineWidth = 2.2; ctx.stroke();
  }
  kenariSash(ctx);
  ctx.restore();
}

function kenariHead(ctx, rig, info, back) {
  const hd = rig.head;
  limb2(ctx, rig.neck.x, rig.neck.y + 1.2, hd.x - hd.hu.x * 5.0, hd.y - hd.hu.y * 5.0, 4.7, 5.4, PAL_K.skin, 2.9);
  ctx.save();
  ctx.translate(hd.x, hd.y); ctx.rotate(hd.ang);

  const drawBunOrnaments = (bx, by) => {
    // tusuk hairpins crossing the bun
    for (const [x1, y1, x2, y2] of [[bx - 5.6, by + 3.4, bx + 5.6, by - 2.8], [bx - 5.6, by - 2.6, bx + 5.2, by + 3.2]]) {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
      ctx.strokeStyle = INK; ctx.lineWidth = 4.2; ctx.lineCap = 'round'; ctx.stroke();
      ctx.strokeStyle = PAL_K.gold; ctx.lineWidth = 2.1; ctx.lineCap = 'round'; ctx.stroke();
    }
    // upright gold cunduk leaf
    ctx.beginPath();
    ctx.moveTo(bx - 0.8, by - 1.2); ctx.quadraticCurveTo(bx - 0.6, by - 4.8, bx + 0.5, by - 6.2);
    ctx.quadraticCurveTo(bx + 1.5, by - 4.0, bx + 2.0, by - 1.2); ctx.closePath();
    fs(ctx, PAL_K.gold, 1.9);
    line(ctx, [[bx + 0.5, by - 2.2], [bx + 0.5, by - 5.0]], PAL_K.goldHi, 1.15);
    // cunduk flower
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + i * (TAU / 5);
      disc(ctx, bx + Math.cos(a) * 2.45, by + Math.sin(a) * 2.45, 1.75, PAL_K.gold, 1.5);
    }
    disc(ctx, bx, by, 2.15, PAL_K.gold, 1.6);
    disc(ctx, bx, by, 1.2, PAL_K.teal, 1.1);
    disc(ctx, bx - 0.3, by - 0.35, 0.42, '#ffffff');
  };

  if (!back) {
    // orange ribbon loops behind bun
    ctx.beginPath();
    ctx.moveTo(-10.4, -5.2); ctx.bezierCurveTo(-14.6, -4.6, -18.2, -1.0, -17.4, 3.4);
    ctx.bezierCurveTo(-15.4, 1.2, -13.6, 0.4, -11.8, -1.6); ctx.closePath(); fs(ctx, PAL_K.orange, 2.2);
    ctx.beginPath();
    ctx.moveTo(-10.8, -4.4); ctx.bezierCurveTo(-13.8, -6.8, -17.0, -6.2, -18.2, -3.4);
    ctx.bezierCurveTo(-15.8, -4.2, -13.8, -3.4, -12.0, -1.8); ctx.closePath(); fs(ctx, PAL_K.orangeHi, 2.2);
    // sanggul bun
    disc(ctx, -8.6, -9.0, 5.5, PAL_K.hair, OW);
    ctx.beginPath(); ctx.arc(-8.6, -9.0, 3.4, Math.PI * 1.05, Math.PI * 1.65);
    ctx.strokeStyle = PAL_K.hairHi; ctx.lineWidth = 1.7; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.arc(-8.0, -8.6, 2.1, Math.PI * 0.1, Math.PI * 0.6);
    ctx.strokeStyle = PAL_K.hairHi; ctx.lineWidth = 1.3; ctx.stroke();
    disc(ctx, -9.6, -10.4, 1.1, PAL_K.hairHi);
    // hair cap
    oval(ctx, -0.3, -1.6, 11.5, 12.0, PAL_K.hair, OW);
    drawBunOrnaments(-8.2, -14.0);
    // face
    ctx.beginPath();
    ctx.moveTo(-5.6, -4.8);
    ctx.bezierCurveTo(-2.6, -10.2, 4.0, -11.2, 8.4, -7.8);
    ctx.bezierCurveTo(11.4, -5.2, 12.2, -0.4, 11.6, 3.4);
    ctx.bezierCurveTo(10.8, 7.8, 6.8, 11.0, 2.2, 10.9);
    ctx.bezierCurveTo(-1.8, 10.8, -5.4, 8.4, -7.0, 4.8);
    ctx.bezierCurveTo(-8.2, 2.2, -7.9, -1.4, -5.6, -4.8);
    ctx.closePath(); fs(ctx, PAL_K.skin, OW);
    // jaw shade + cheek highlight
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-5.6, -4.8); ctx.bezierCurveTo(-2.6, -10.2, 4.0, -11.2, 8.4, -7.8);
    ctx.bezierCurveTo(11.4, -5.2, 12.2, -0.4, 11.6, 3.4); ctx.bezierCurveTo(10.8, 7.8, 6.8, 11.0, 2.2, 10.9);
    ctx.bezierCurveTo(-1.8, 10.8, -5.4, 8.4, -7.0, 4.8); ctx.bezierCurveTo(-8.2, 2.2, -7.9, -1.4, -5.6, -4.8); ctx.closePath();
    ctx.clip();
    ctx.fillStyle = PAL_K.skinLo;
    ctx.beginPath();
    ctx.moveTo(-8, 3.6); ctx.bezierCurveTo(-3, 7.8, 1, 10.2, 6, 11.4);
    ctx.lineTo(12.5, 11.4); ctx.lineTo(12.5, 6.0); ctx.bezierCurveTo(6, 8.4, 0, 7.2, -5, 2.6); ctx.closePath(); ctx.fill();
    ctx.restore();
    // blush
    oval(ctx, -2.0, 3.2, 2.2, 1.25, 'rgba(223,135,106,0.55)', 0, null, -0.1);
    oval(ctx, 9.6, 2.0, 1.35, 1.0, 'rgba(223,135,106,0.42)', 0, null, -0.1);
    // near eye
    oval(ctx, 3.4, -1.1, 2.45, 2.25, '#fffaf0', 2.0, INK, -0.08);
    disc(ctx, 4.05, -1.0, 1.45, PAL_K.iris, 0.9);
    oval(ctx, 4.1, -0.4, 0.95, 0.65, '#f0a13a');
    disc(ctx, 4.25, -1.1, 0.72, INK);
    disc(ctx, 4.62, -1.62, 0.52, '#ffffff');
    disc(ctx, 3.6, -0.25, 0.26, '#ffffff');
    ctx.beginPath(); ctx.moveTo(0.75, -1.5); ctx.bezierCurveTo(1.6, -3.7, 4.2, -3.9, 5.7, -2.6);
    ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.stroke();
    line(ctx, [[0.85, -1.7], [-0.5, -3.0]], INK, 1.9);
    line(ctx, [[1.5, -3.35], [2.5, -4.0]], INK, 1.5);
    // far eye
    oval(ctx, 8.7, -1.1, 1.85, 2.1, '#fffaf0', 2.0, INK, -0.05);
    disc(ctx, 9.15, -1.05, 1.24, PAL_K.iris, 0.8);
    oval(ctx, 9.2, -0.55, 0.8, 0.52, '#f0a13a');
    disc(ctx, 9.32, -1.15, 0.62, INK);
    disc(ctx, 9.62, -1.58, 0.44, '#ffffff');
    ctx.beginPath(); ctx.moveTo(7.3, -2.35); ctx.quadraticCurveTo(9.2, -3.6, 10.45, -2.2);
    ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
    // brows
    ctx.beginPath(); ctx.moveTo(0.9, -5.3); ctx.quadraticCurveTo(3.3, -6.5, 5.9, -4.8);
    ctx.strokeStyle = PAL_K.hair; ctx.lineWidth = 2.1; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7.7, -4.9); ctx.quadraticCurveTo(9.8, -6.2, 11.4, -5.2);
    ctx.strokeStyle = PAL_K.hair; ctx.lineWidth = 2.0; ctx.lineCap = 'round'; ctx.stroke();
    // nose
    line(ctx, [[7.35, 0.9], [8.05, 2.0], [7.15, 2.35]], INK, 1.7);
    // cheerful open smile
    ctx.beginPath();
    ctx.moveTo(2.7, 4.7); ctx.quadraticCurveTo(6.0, 5.5, 9.0, 3.9);
    ctx.quadraticCurveTo(8.5, 7.7, 5.6, 7.9); ctx.quadraticCurveTo(3.2, 7.7, 2.7, 4.7);
    ctx.closePath(); fs(ctx, PAL_K.lip, 2.0);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(2.7, 4.7); ctx.quadraticCurveTo(6.0, 5.5, 9.0, 3.9);
    ctx.quadraticCurveTo(8.5, 7.7, 5.6, 7.9); ctx.quadraticCurveTo(3.2, 7.7, 2.7, 4.7); ctx.closePath(); ctx.clip();
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath(); ctx.moveTo(2.6, 4.7); ctx.quadraticCurveTo(6.0, 5.7, 9.2, 3.8);
    ctx.lineTo(9.0, 5.3); ctx.quadraticCurveTo(6.0, 6.7, 3.0, 5.8); ctx.closePath(); ctx.fill();
    line(ctx, [[4.8, 7.2], [6.2, 6.8]], '#ff9f8d', 1.1);
    ctx.restore();
    line(ctx, [[1.75, 4.2], [2.75, 4.85]], INK, 1.7);
    // ouch expression (hit / down): squeezed >< eyes + little wince mouth
    if (info.state === 'hit' || info.state === 'down') {
      ctx.fillStyle = PAL_K.skin;
      ctx.beginPath(); ctx.ellipse(6.15, -1.35, 6.1, 2.75, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(5.9, 6.05, 4.25, 2.5, 0, 0, TAU); ctx.fill();
      line(ctx, [[1.1, -2.6], [5.05, -1.25], [1.35, 0.3]], INK, 2.35);
      line(ctx, [[10.05, -2.65], [7.65, -1.3], [10.1, 0.15]], INK, 2.3);
      // lashes flicks
      line(ctx, [[0.9, -2.9], [0.2, -3.7]], INK, 1.7);
      line(ctx, [[10.2, -2.9], [10.8, -3.7]], INK, 1.7);
      // nose redraw
      line(ctx, [[7.35, 0.9], [8.05, 2.0], [7.15, 2.35]], INK, 1.7);
      // wavy wince mouth
      ctx.beginPath();
      ctx.moveTo(3.0, 4.9); ctx.quadraticCurveTo(6.0, 5.55, 8.95, 4.35);
      ctx.quadraticCurveTo(8.5, 7.9, 5.55, 8.1); ctx.quadraticCurveTo(3.3, 7.7, 3.0, 4.9);
      ctx.closePath(); fs(ctx, PAL_K.lip, 2.0);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(3.0, 4.9); ctx.quadraticCurveTo(6.0, 5.55, 8.95, 4.35);
      ctx.quadraticCurveTo(8.5, 7.9, 5.55, 8.1); ctx.quadraticCurveTo(3.3, 7.7, 3.0, 4.9); ctx.closePath(); ctx.clip();
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath(); ctx.moveTo(2.8, 4.8); ctx.quadraticCurveTo(6.0, 5.8, 9.1, 4.2);
      ctx.lineTo(8.95, 5.5); ctx.quadraticCurveTo(6.0, 6.7, 3.15, 5.9); ctx.closePath(); ctx.fill();
      line(ctx, [[5.9, 6.4], [5.7, 7.7]], '#a74b40', 1.0);
      ctx.restore();
    }
    // side lock framing the cheek
    ctx.beginPath();
    ctx.moveTo(-7.9, -5.6); ctx.bezierCurveTo(-9.2, -1.6, -8.8, 3.2, -6.6, 6.7);
    ctx.bezierCurveTo(-6.9, 2.2, -6.6, -1.4, -5.2, -4.8);
    ctx.closePath(); fs(ctx, PAL_K.hair, 2.2);
    line(ctx, [[-7.5, -3.4], [-7.6, 1.6]], PAL_K.hairHi, 1.3);
    // dangling gold earring
    disc(ctx, -6.4, 6.0, 1.55, PAL_K.gold, 1.8);
    disc(ctx, -6.8, 5.6, 0.5, '#ffffff');
    // swept bangs
    const bangs = () => {
      ctx.beginPath();
      ctx.moveTo(11.6, -7.4);
      ctx.bezierCurveTo(9.8, -8.4, 8.7, -8.0, 7.5, -6.5);
      ctx.bezierCurveTo(7.0, -8.2, 5.4, -8.8, 4.0, -6.8);
      ctx.bezierCurveTo(2.4, -8.4, 0.2, -7.6, -1.6, -4.7);
      ctx.bezierCurveTo(-3.4, -6.8, -5.2, -7.2, -7.4, -4.6);
      ctx.bezierCurveTo(-9.4, -7.8, -7.2, -11.4, -4.2, -12.8);
      ctx.bezierCurveTo(-1.0, -14.2, 3.4, -13.8, 6.6, -12.2);
      ctx.bezierCurveTo(9.2, -11.0, 11.0, -9.2, 11.6, -7.4);
      ctx.closePath();
    };
    bangs(); fs(ctx, PAL_K.hair, 2.8);
    line(ctx, [[-4.6, -11.4], [-2.0, -9.0], [-1.6, -7.0]], PAL_K.hairHi, 1.5);
    line(ctx, [[0.8, -11.4], [2.8, -9.6], [3.8, -8.2]], PAL_K.hairHi, 1.5);
    line(ctx, [[5.6, -11.4], [7.6, -10.0], [9.0, -8.8]], PAL_K.hairHi, 1.4);
    // tiny gold hairpin dot peeking at temple
    disc(ctx, 10.6, -7.8, 1.15, PAL_K.gold, 1.5);
  } else {
    // back view: bun + full hair, no face
    ctx.beginPath();
    ctx.moveTo(-9.4, -4.4); ctx.bezierCurveTo(-14.4, -3.0, -16.4, 1.4, -14.2, 4.2);
    ctx.bezierCurveTo(-13.2, 2.0, -12.0, 0.8, -10.4, 0.0); ctx.closePath(); fs(ctx, PAL_K.orange, 2.1);
    ctx.beginPath();
    ctx.moveTo(-10.2, 0.0); ctx.bezierCurveTo(-14.2, 2.4, -15.2, 6.6, -12.8, 9.2);
    ctx.bezierCurveTo(-12.4, 6.6, -11.2, 5.0, -9.4, 3.8); ctx.closePath(); fs(ctx, PAL_K.orangeHi, 2.1);
    // hair ball
    oval(ctx, 0, -0.8, 11.0, 12.0, PAL_K.hair, OW);
    // hair strands
    line(ctx, [[-7.0, -6.2], [-8.2, -1.6], [-7.2, 3.8], [-8.2, 8.4]], PAL_K.hairHi, 1.7);
    line(ctx, [[6.2, -6.8], [8.2, -2.2], [7.6, 2.6], [8.6, 7.6]], PAL_K.hairHi, 1.7);
    line(ctx, [[-2.4, 0.4], [-3.2, 4.8], [-2.2, 9.2]], PAL_K.hairHi, 1.5);
    line(ctx, [[2.8, 0.8], [3.6, 5.2], [2.6, 9.4]], PAL_K.hairHi, 1.5);
    // bun at back centre
    disc(ctx, 0, -7.6, 6.0, PAL_K.hair, OW);
    ctx.beginPath(); ctx.arc(0, -7.6, 3.9, Math.PI * 1.02, Math.PI * 1.68);
    ctx.strokeStyle = PAL_K.hairHi; ctx.lineWidth = 1.9; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0.4, -7.0, 2.2, Math.PI * 0.06, Math.PI * 0.62);
    ctx.strokeStyle = PAL_K.hairHi; ctx.lineWidth = 1.4; ctx.stroke();
    disc(ctx, -1.8, -9.2, 1.2, PAL_K.hairHi);
    drawBunOrnaments(-0.6, -13.2);
  }
  ctx.restore();
}

function cubicAt(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    y: u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
  };
}

function drawFireArrowShape(ctx, xTail, xTip, y, alpha = 1, big = false) {
  // arrow pointing +x, tail at xTail, tip at xTip
  const len = xTip - xTail;
  const dir = Math.sign(len) || 1;
  ctx.save();
  ctx.globalAlpha *= alpha;
  // glow
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = hexA('#ff9f1c', 0.34);
  ctx.lineWidth = big ? 12 : 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(xTail + dir * len * 0.18, y); ctx.lineTo(xTip - dir * len * 0.14, y); ctx.stroke();
  ctx.restore();
  // shaft
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = big ? 5.6 : 4.6;
  ctx.beginPath(); ctx.moveTo(xTail, y); ctx.lineTo(xTip - dir * len * 0.12, y); ctx.stroke();
  ctx.strokeStyle = '#ffb238'; ctx.lineWidth = big ? 3.0 : 2.2;
  ctx.beginPath(); ctx.moveTo(xTail, y); ctx.lineTo(xTip - dir * len * 0.12, y); ctx.stroke();
  ctx.strokeStyle = '#fff4cf'; ctx.lineWidth = 1.0;
  ctx.beginPath(); ctx.moveTo(xTail + dir * 2, y - 0.5); ctx.lineTo(xTip - dir * len * 0.2, y - 0.5); ctx.stroke();
  // arrowhead (flame-shaped)
  const hx = xTip - dir * len * 0.20; // base of head
  const hs = big ? 1.35 : 1.0;
  ctx.beginPath();
  ctx.moveTo(hx - dir * 2 * hs, y - 4.2 * hs);
  ctx.quadraticCurveTo(hx + dir * len * 0.11, y - 3.0 * hs, xTip, y);
  ctx.quadraticCurveTo(hx + dir * len * 0.11, y + 3.0 * hs, hx - dir * 2 * hs, y + 4.2 * hs);
  ctx.quadraticCurveTo(hx + dir * len * 0.05, y, hx - dir * 2 * hs, y - 4.2 * hs);
  ctx.closePath(); fs(ctx, '#fff2c0', 2.4);
  line(ctx, [[hx + dir * len * 0.02, y], [xTip - dir * 3, y]], '#ff9f1c', 1.3);
  // flame fletching
  for (const sgn of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(xTail + dir * 3, y + sgn * 0.8);
    ctx.quadraticCurveTo(xTail - dir * 1.5, y + sgn * 6.0 * hs, xTail - dir * 1.0, y + sgn * 8.2 * hs);
    ctx.quadraticCurveTo(xTail + dir * 7.0, y + sgn * 6.4 * hs, xTail + dir * len * 0.19, y + sgn * 1.4);
    ctx.closePath(); fs(ctx, sgn < 0 ? '#ff8a2a' : '#ff6b3d', 2.0);
    line(ctx, [[xTail + dir * 2.2, y + sgn * 2.2], [xTail + dir * len * 0.12, y + sgn * 5.2 * hs]], PAL_K.goldHi, 1.2);
  }
  ctx.restore();
}

function drawKenariBow(ctx, x, y, rot, pull, info, time) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  const pl = Math.max(0, pull);
  const nockX = -4 - pl * 14;
  // warm glow while drawn
  if (pl > 0.15) {
    softGlow(ctx, nockX + 14, 0, 18 + pl * 5, '#ffb238', 0.55);
  }
  // string
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-3.2, -48.6); ctx.lineTo(nockX, 0); ctx.lineTo(-3.2, 48.6);
  ctx.strokeStyle = INK; ctx.lineWidth = 3.0; ctx.stroke();
  ctx.strokeStyle = '#fff3d0'; ctx.lineWidth = 1.05; ctx.stroke();
  // limbs
  const spine = () => {
    ctx.beginPath();
    ctx.moveTo(-3.2, -48.5);
    ctx.bezierCurveTo(-8.6, -45.2, -9.2, -36.0, -6.4, -27.5);
    ctx.bezierCurveTo(-4.2, -21.0, -1.2, -10.5, 0.3, 0);
    ctx.bezierCurveTo(-1.2, 10.5, -4.2, 21.0, -6.4, 27.5);
    ctx.bezierCurveTo(-9.2, 36.0, -8.6, 45.2, -3.2, 48.5);
  };
  spine(); ctx.strokeStyle = INK; ctx.lineWidth = 8.8; ctx.stroke();
  spine(); ctx.strokeStyle = PAL_K.gold; ctx.lineWidth = 4.6; ctx.stroke();
  spine(); ctx.strokeStyle = PAL_K.goldHi; ctx.lineWidth = 1.25; ctx.stroke();
  // recurve tip curls
  for (const sgn of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-3.2, sgn * 48.4);
    ctx.bezierCurveTo(-4.2, sgn * 51.4, -1.6, sgn * 52.6, 0.7, sgn * 50.9);
    ctx.strokeStyle = INK; ctx.lineWidth = 6.4; ctx.stroke();
    ctx.strokeStyle = PAL_K.gold; ctx.lineWidth = 3.0; ctx.stroke();
    disc(ctx, -3.2, sgn * 48.6, 2.2, PAL_K.gold, 1.9);
  }
  // bamboo nodes (dark gold bars following the limbs)
  const topSegs = [
    [[-3.2, -48.5], [-8.6, -45.2], [-9.2, -36.0], [-6.4, -27.5]],
    [[-6.4, -27.5], [-4.2, -21.0], [-1.2, -10.5], [0.3, 0]],
  ];
  const nodes = [];
  for (const seg of topSegs) {
    const pA = cubicAt(seg[0], seg[1], seg[2], seg[3], 0.46);
    const pB = cubicAt(seg[0], seg[1], seg[2], seg[3], 0.62);
    nodes.push([pA, Math.atan2(pB.y - pA.y, pB.x - pA.x)]);
    const pC = cubicAt(seg[0], seg[1], seg[2], seg[3], 0.86);
    const pD = cubicAt(seg[0], seg[1], seg[2], seg[3], 1.0);
    if (seg === topSegs[1]) nodes.push([pC, Math.atan2(pD.y - pC.y, pD.x - pC.x)]);
  }
  for (const sgn of [-1, 1]) {
    for (const [pt, ang] of nodes) {
      ctx.save(); ctx.translate(pt.x, pt.y * sgn); ctx.rotate(sgn < 0 ? ang : -ang);
      rrectPath(ctx, -1.1, -3.5, 2.2, 7.0, 1.0); ctx.fillStyle = PAL_K.goldLo; ctx.fill();
      ctx.restore();
    }
  }
  // teal grip wrap
  rrectPath(ctx, -3.5, -8.0, 7.6, 16.0, 2.8); fs(ctx, PAL_K.teal, 2.6);
  line(ctx, [[-2.3, -5.2], [2.7, -5.2]], PAL_K.goldHi, 1.7);
  line(ctx, [[-2.3, 5.2], [2.7, 5.2]], PAL_K.goldHi, 1.7);
  line(ctx, [[-2.6, -2.2], [2.8, 3.0]], PAL_K.tealHi, 1.5);
  line(ctx, [[-2.6, 3.0], [2.8, -2.2]], PAL_K.tealHi, 1.5);
  line(ctx, [[-1.7, -6.4], [-1.7, 6.4]], 'rgba(255,255,255,0.35)', 1.1);
  // sun medallion above grip
  disc(ctx, 0.4, -12.4, 2.35, PAL_K.gold, 2.0);
  ctx.save(); ctx.translate(0.4, -12.4);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    line(ctx, [[Math.cos(a) * 2.4, Math.sin(a) * 2.4], [Math.cos(a) * 3.6, Math.sin(a) * 3.6]], PAL_K.goldLo, 1.3);
  }
  ctx.restore();
  disc(ctx, 0.4, -12.4, 1.05, PAL_K.teal, 1.1);
  disc(ctx, 0.1, -12.7, 0.38, '#ffffff');
  // nocked fire arrow
  if (pl > 0.06) {
    const nocked = info.state === 'ult';
    drawFireArrowShape(ctx, nockX + 2.0, nockX + 48.0, 0, 1, nocked);
  }
  ctx.restore();
}

function drawKenari(ctx, rig, info, opts, back) {
  const p = rig.pose, time = info.time;
  const showKris = info.state === 'attack' && info.attackKind === 'light' && info.attackStep === 0;
  // 1. back cloth
  kenariSelendang(ctx, rig, info, back);
  // 2. far arm (+ drawn keris)
  kenariArm(ctx, rig.armB, rig, info, true);
  if (showKris) drawKerisInHand(ctx, rig.armB, true);
  // 3. legs
  kenariLeg(ctx, rig.legB, rig, info, true);
  kenariLeg(ctx, rig.legF, rig, info, false);
  // 4. torso + sash
  kenariTorso(ctx, rig, info, back);
  // sheathed keris at hip when not drawn
  if (!showKris) kenariKerisSheath(ctx, rig);
  // 5. head
  kenariHead(ctx, rig, info, back);
  // 6. near arm
  kenariArm(ctx, rig.armF, rig, info, false);
  // 7. bow "Kencana" in leading hand
  const grip = rig.armF.end;
  drawKenariBow(ctx, grip.x, grip.y, p.wrot, p.draw, info, time);
  // 8. small drawn-arrow glow in front of bow hand (re-drawn spark on top)
  if (p.draw > 0.2) {
    const l = bowNockLocal(p.draw);
    const c = rotatePt(l.x + 24, 0, p.wrot);
    const gx = grip.x + c.x, gy = grip.y + c.y;
    for (let i = 0; i < 3; i++) {
      const a = time * 4.5 + i * 2.1;
      sparkStar(ctx, gx + Math.cos(a) * (7 + i * 2), gy + Math.sin(a) * 7, 1.5 + i * 0.3, '#fff2c0', 0.85, a);
    }
  }
}

/* ================================================================== */
/*  BARUNA — Penguasa Samudra                                         */
/* ================================================================== */
function ribbonHighlight(ctx, g, off, color, lw = 1.5, from = 0, to = -1) {
  const end = to < 0 ? g.M.length - 1 : Math.min(to, g.M.length - 1);
  ctx.save();
  ribbonTrace(ctx, g); ctx.clip();
  ctx.beginPath();
  for (let i = from; i <= end; i++) {
    const m = g.M[i];
    const px = m.x + m.nx * off, py = m.y + m.ny * off;
    if (i === from) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.restore();
}

function barunaSelendang(ctx, rig, info, back) {
  const { state, attackT, time } = info;
  const streaming = state === 'run' || state === 'dash';
  const ph = streaming ? info.moveT * 36 + 2.0 : time * 6.8 + 2.0;
  const lenMul = state === 'down' ? 0.8 : (streaming ? 1.08 : 1.0);
  const ampMul = state === 'down' ? 0.4 : 1.0;
  // white inner ribbon (waist, shorter) drawn first
  const a2 = torsoToWorld(rig, back ? -1.6 : -6.2, -5.8);
  const c2 = clothStream(ph + 1.5, state, attackT);
  const pts2 = streamPts(a2.x, a2.y, 31 * lenMul, c2.dx, c2.dy + 0.08, c2.amp * ampMul, ph + 1.5, c2.freq, 8);
  const g2 = drawRibbon(ctx, pts2, [4.6, 5.6, 6.0, 5.6, 5.0, 4.2, 3.4, 2.4, 1.2], PAL_B.white, 2.8);
  ctx.save(); ribbonTrace(ctx, g2); ctx.clip();
  const mt = g2.M[8]; disc(ctx, mt.x - mt.tx * 1.2, mt.y - mt.ty * 1.2, 3.0, PAL_B.gold);
  for (const i of [3, 5]) {
    const m = g2.M[i]; drawCurl(ctx, m.x, m.y, m.ang, 1.15, PAL_B.navy, 1.7);
    drawCurl(ctx, m.x + m.tx * 4.0, m.y + m.ty * 4.0, m.ang, 0.8, PAL_B.blue, 1.4);
  }
  ctx.restore();
  ribbonHighlight(ctx, g2, 2.1, PAL_B.blue, 1.2, 1, 7);
  // navy outer selendang from upper back
  const a1 = torsoToWorld(rig, back ? 0.6 : -6.2, -21.0);
  const c1 = clothStream(ph, state, attackT);
  const pts1 = streamPts(a1.x, a1.y, 39 * lenMul, c1.dx, c1.dy - 0.02, c1.amp * 1.05 * ampMul, ph, c1.freq * 0.95, 8);
  const g1 = drawRibbon(ctx, pts1, [5.6, 6.8, 7.4, 7.0, 6.3, 5.4, 4.4, 3.2, 1.6], PAL_B.navy, 2.9);
  ctx.save(); ribbonTrace(ctx, g1); ctx.clip();
  // gold border line near upper edge
  ctx.strokeStyle = PAL_B.gold; ctx.lineWidth = 1.35; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < g1.M.length; i++) {
    const m = g1.M[i]; const px = m.x + m.nx * (m.w * 0.30), py = m.y + m.ny * (m.w * 0.30);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  // wave motifs
  for (const i of [3, 5, 6]) {
    const m = g1.M[i];
    drawCurl(ctx, m.x, m.y + 0.2, m.ang, 1.2, PAL_B.cyanPale, 1.75);
    if (i !== 6) drawCurl(ctx, m.x + m.tx * 4.2, m.y + m.ty * 4.2, m.ang, 0.82, PAL_B.cyan, 1.45);
  }
  // tip gold accent
  const me = g1.M[8]; disc(ctx, me.x - me.tx * 1.2, me.y - me.ty * 1.2, 3.2, PAL_B.gold);
  ctx.restore();
  ribbonHighlight(ctx, g1, -2.4, PAL_B.blueLo, 1.6, 1, 7);
  // gold shoulder clasp
  disc(ctx, a1.x, a1.y, 2.9, PAL_B.gold, 2.3);
  disc(ctx, a1.x, a1.y, 1.4, PAL_B.cyan, 1.3);
  disc(ctx, a1.x - 0.4, a1.y - 0.5, 0.5, '#ffffff');
}

function barunaHairFlow(ctx, rig, info) {
  const { state, attackT, time } = info;
  const streaming = state === 'run' || state === 'dash';
  const ph = streaming ? info.moveT * 36 + 3.0 : time * 6.2 + 3.0;
  const cfg = clothStream(ph, state, attackT);
  const dy = cfg.dy + (streaming ? 0.16 : (state === 'ult' ? 0.12 : 0.44));
  const ampMul = state === 'down' ? 0.4 : 1.0;
  const anchors = [
    [-8.6, 1.0, 32, [5.0, 5.4, 5.0, 4.4, 3.8, 3.0, 2.2, 1.2], 0.0],
    [-7.6, 4.4, 30, [5.2, 5.5, 5.0, 4.4, 3.6, 2.8, 1.9, 1.0], 0.9],
    [-5.2, 6.4, 27, [4.8, 5.0, 4.5, 3.9, 3.1, 2.3, 1.5, 0.8], 1.8],
    [-3.0, 7.6, 23, [4.2, 4.3, 3.8, 3.2, 2.6, 1.8, 1.0, 0.6], 2.6],
  ];
  for (let i = 0; i < anchors.length; i++) {
    const [lx, ly, len, widths, po] = anchors[i];
    const a = headToWorld(rig, lx, ly);
    const pts = streamPts(a.x, a.y, len, cfg.dx, dy, cfg.amp * 1.0 * ampMul, ph + po, cfg.freq * 0.9, 7);
    const g = drawRibbon(ctx, pts, widths, i < 2 ? PAL_B.hair : '#1d2335', 2.7);
    ribbonHighlight(ctx, g, 0.7, PAL_B.hairHi, 1.35, 2, 6);
    ribbonHighlight(ctx, g, -1.2, '#2a3450', 1.1, 2, 5);
  }
}

function barunaHairCurtain(ctx, rig, info) {
  const { state, time, attackT } = info;
  const basePh = time * 4.8;
  const starts = [
    [-8.4, 4.2, 28, [5.6, 5.8, 5.4, 4.8, 4.0, 3.2, 2.3, 1.3], 0.0, -0.10],
    [-4.4, 6.0, 31, [5.8, 6.0, 5.6, 5.0, 4.2, 3.4, 2.5, 1.4], 0.8, 0.02],
    [0.2, 6.8, 33, [5.8, 6.0, 5.6, 5.0, 4.2, 3.4, 2.4, 1.3], 1.6, 0.08],
    [4.6, 6.2, 30, [5.2, 5.4, 5.0, 4.4, 3.6, 2.8, 2.0, 1.1], 2.4, 0.14],
    [8.2, 4.4, 27, [4.8, 5.0, 4.5, 3.9, 3.1, 2.4, 1.6, 0.9], 3.2, 0.20],
  ];
  const sway = state === 'run' || state === 'dash' ? 2.8 : (state === 'ult' ? 2.2 : 1.4);
  for (let i = 0; i < starts.length; i++) {
    const [lx, ly, len, widths, po, dx] = starts[i];
    const a = headToWorld(rig, lx, ly);
    const pts = streamPts(a.x, a.y, len, dx, 1.0, sway, basePh + po, 2.2, 7);
    const g = drawRibbon(ctx, pts, widths, i % 2 ? '#1b2133' : PAL_B.hair, 2.8);
    ribbonHighlight(ctx, g, 1.0, PAL_B.hairHi, 1.45, 1, 6);
    ribbonHighlight(ctx, g, -1.5, '#2b3552', 1.2, 2, 5);
  }
}

function barunaPauldron(ctx, root, rig, far) {
  const p = rig.pose;
  ctx.save();
  ctx.translate(root.x + 0.2, root.y + 0.8); ctx.rotate(p.lean * 0.6 - 0.08);
  // gold rim base (scalloped shell plate)
  const base = () => {
    ctx.beginPath();
    ctx.moveTo(-7.8, 1.6);
    ctx.bezierCurveTo(-8.6, -3.2, -5.2, -7.0, 0.6, -7.4);
    ctx.bezierCurveTo(5.6, -7.8, 9.4, -4.4, 10.2, 0.2);
    ctx.bezierCurveTo(9.2, 3.8, 5.4, 5.2, 1.6, 4.8);
    ctx.bezierCurveTo(-2.0, 4.5, -5.6, 3.6, -7.8, 1.6);
    ctx.closePath();
  };
  base(); fs(ctx, far ? PAL_B.goldLo : PAL_B.gold, 3.0);
  // pearl-silver scallop shell inset
  const shell = () => {
    ctx.beginPath();
    ctx.moveTo(-5.4, 1.2);
    ctx.bezierCurveTo(-6.4, -2.4, -3.6, -5.6, 0.6, -5.9);
    ctx.bezierCurveTo(4.4, -6.2, 7.2, -3.8, 7.8, -0.2);
    ctx.bezierCurveTo(7.0, 2.4, 4.2, 3.8, 0.8, 3.6);
    ctx.bezierCurveTo(-2.0, 3.4, -4.2, 2.6, -5.4, 1.2);
    ctx.closePath();
  };
  shell(); fs(ctx, far ? PAL_B.silverFar : PAL_B.silver, 2.3);
  ctx.save(); shell(); ctx.clip();
  ctx.fillStyle = far ? '#9fb0bc' : PAL_B.silverLo;
  ctx.beginPath(); ctx.moveTo(-7, 1.0); ctx.quadraticCurveTo(0, 3.2, 8, 0.2); ctx.lineTo(8, 5); ctx.lineTo(-7, 5); ctx.closePath(); ctx.fill();
  // radial scallop ribs
  ctx.lineCap = 'round';
  ctx.strokeStyle = far ? '#879aa9' : '#8399ac'; ctx.lineWidth = 1.5;
  for (const [x1, y1] of [[-3.4, 2.4], [0.6, 3.5], [4.6, 2.4]]) {
    ctx.beginPath(); ctx.moveTo(0.8, -5.4); ctx.quadraticCurveTo(x1 * 0.55 + 0.3, -1.6, x1, y1); ctx.stroke();
  }
  ctx.strokeStyle = far ? '#e9eff4' : '#ffffff'; ctx.lineWidth = 1.45;
  for (const [x1, y1] of [[-2.4, 0.8], [1.4, 1.8], [5.0, 0.8]]) {
    ctx.beginPath(); ctx.moveTo(0.2, -4.4); ctx.quadraticCurveTo(x1 * 0.55, -1.6, x1, y1); ctx.stroke();
  }
  ctx.restore();
  // gold trim along lower lip
  line(ctx, [[-6.6, 2.0], [-2.0, 3.9], [2.2, 4.1], [6.0, 2.9], [9.0, 1.0]], far ? PAL_B.goldLo : PAL_B.goldHi, 1.6);
  // small cyan jewel set on outer rim + gold rivets
  ctx.save(); ctx.translate(7.7, -2.3); ctx.rotate(0.45);
  fillPts(ctx, [[0, -1.9], [1.4, 0], [0, 1.9], [-1.4, 0]], PAL_B.cyan, 1.5);
  disc(ctx, -0.35, -0.4, 0.45, '#ffffff');
  ctx.restore();
  disc(ctx, -4.5, -0.8, 0.7, PAL_B.goldHi);
  disc(ctx, 0.8, -4.7, 0.75, PAL_B.goldHi);
  disc(ctx, 5.4, 1.9, 0.65, PAL_B.goldHi);
  ctx.restore();
}

function barunaArm(ctx, arm, rig, info, far) {
  const { root, joint, end } = arm;
  const skin = far ? PAL_B.skinFar : PAL_B.skin;
  // upper arm
  limb2(ctx, root.x, root.y, joint.x, joint.y, 8.2, 7.3, skin, OW);
  insideLimb(ctx, root.x, root.y, joint.x, joint.y, 8.2, 7.3, () => {
    ctx.strokeStyle = far ? '#c58e60' : PAL_B.skinHi; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
    const mx = lerp(root.x, joint.x, 0.52), my = lerp(root.y, joint.y, 0.52);
    ctx.beginPath(); ctx.moveTo(mx - 1.4, my - 0.6); ctx.lineTo(mx + 0.8, my + 2.2); ctx.stroke();
  }, 1.2);
  // pauldron
  barunaPauldron(ctx, root, rig, far);
  // forearm
  limb2(ctx, joint.x, joint.y, end.x, end.y, 7.6, 6.6, skin, OW);
  // navy + gold bracer
  const cA = { x: lerp(joint.x, end.x, 0.34), y: lerp(joint.y, end.y, 0.34) };
  limb2(ctx, cA.x, cA.y, end.x, end.y, 8.0, 7.0, far ? PAL_B.navyFar : PAL_B.navyHi, 2.8);
  insideLimb(ctx, cA.x, cA.y, end.x, end.y, 8.0, 7.0, () => {
    limbBand(ctx, cA, end, 0.16, far ? PAL_B.goldLo : PAL_B.gold, 4.2, 2.0, 0.2);
    limbBand(ctx, cA, end, 0.86, far ? PAL_B.goldLo : PAL_B.gold, 4.0, 2.0, 0.2);
    limbBand(ctx, cA, end, 0.40, PAL_B.blue, 4.0, 1.5, 0.2);
    limbBand(ctx, cA, end, 0.52, PAL_B.blue, 4.0, 1.5, 0.2);
  }, 0.3);
  // cyan gem on bracer front
  const dx = end.x - cA.x, dy = end.y - cA.y; const dl = Math.hypot(dx, dy) || 1;
  const fnx = dy / dl, fny = -dx / dl;
  const gx = lerp(cA.x, end.x, 0.66) + fnx * 1.9, gy = lerp(cA.y, end.y, 0.66) + fny * 1.9;
  disc(ctx, gx, gy, 1.55, PAL_B.cyan, 1.5);
  disc(ctx, gx - 0.4, gy - 0.4, 0.5, '#ffffff');
  // hand / fist
  const tx = end.x - joint.x, ty = end.y - joint.y; const tl = Math.hypot(tx, ty) || 1;
  const hx = end.x + tx / tl * 1.6, hy = end.y + ty / tl * 1.6;
  disc(ctx, hx, hy, 3.75, skin, 2.8);
  ctx.beginPath(); ctx.arc(hx - 0.9, hy - 0.9, 1.8, Math.PI * 1.05, Math.PI * 1.6);
  ctx.strokeStyle = far ? '#c58e60' : PAL_B.skinHi; ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.stroke();
  line(ctx, [[hx + 0.4, hy + 1.7], [hx + 2.1, hy + 2.0]], PAL_B.skinLo, 1.15);
}

function barunaLeg(ctx, leg, rig, info, far) {
  const { root: hip, joint: knee, end: ankle } = leg;
  const navy = far ? PAL_B.navyFar : PAL_B.navy;
  const hi = far ? '#1c3866' : PAL_B.navyHi;
  const ang = Math.atan2(knee.y - hip.y, knee.x - hip.x);
  // tailored navy thigh
  limb2(ctx, hip.x, hip.y, knee.x, knee.y, 9.8, 8.4, navy, OW);
  insideLimb(ctx, hip.x, hip.y, knee.x, knee.y, 9.8, 8.4, () => {
    ctx.save(); ctx.translate(hip.x, hip.y); ctx.rotate(ang);
    ctx.lineCap = 'round';
    ctx.strokeStyle = hi; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(2.6, -3.0); ctx.quadraticCurveTo(12, -3.4, 22, -2.6); ctx.stroke();
    ctx.strokeStyle = PAL_B.navyLo; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(2.6, 3.2); ctx.quadraticCurveTo(12, 3.4, 22, 2.6); ctx.stroke();
    // gold + cyan wave trim
    ctx.strokeStyle = PAL_B.gold; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(3.2, -3.8); ctx.quadraticCurveTo(11, -4.4, 20, -3.7); ctx.stroke();
    ctx.strokeStyle = PAL_B.cyan; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(7.0, 0.6); ctx.quadraticCurveTo(9.0, -1.2, 10.6, 0.6); ctx.quadraticCurveTo(12.2, 2.2, 14.2, 0.5); ctx.stroke();
    ctx.restore();
  }, 0.9);
  // shin
  limb2(ctx, knee.x, knee.y, ankle.x, ankle.y, 7.2, 6.0, far ? PAL_B.navyFar : PAL_B.navyLo, 3.1);
  // silver greave
  const gA = { x: lerp(knee.x, ankle.x, 0.13), y: lerp(knee.y, ankle.y, 0.13) };
  const gB = { x: lerp(knee.x, ankle.x, 0.91), y: lerp(knee.y, ankle.y, 0.91) };
  limb2(ctx, gA.x, gA.y, gB.x, gB.y, 7.6, 6.4, far ? PAL_B.silverFar : PAL_B.silver, 2.8);
  const sdx = ankle.x - knee.x, sdy = ankle.y - knee.y; const sl = Math.hypot(sdx, sdy) || 1;
  const fnx = sdy / sl, fny = -sdx / sl; // front normal (+x-ish)
  insideLimb(ctx, gA.x, gA.y, gB.x, gB.y, 7.6, 6.4, () => {
    // back shade
    ctx.strokeStyle = far ? '#93a4b1' : PAL_B.silverLo; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(lerp(gA.x, gB.x, 0.06) - fnx * 2.2, lerp(gA.y, gB.y, 0.06) - fny * 2.2);
    ctx.lineTo(lerp(gA.x, gB.x, 0.92) - fnx * 1.9, lerp(gA.y, gB.y, 0.92) - fny * 1.9);
    ctx.stroke();
    // gold bands
    limbBand(ctx, gA, gB, 0.10, far ? PAL_B.goldLo : PAL_B.gold, 3.9, 2.0, 0.2);
    limbBand(ctx, gA, gB, 0.90, far ? PAL_B.goldLo : PAL_B.gold, 3.6, 1.8, 0.2);
    // front highlight
    ctx.strokeStyle = far ? '#eef3f7' : PAL_B.silverHi; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(lerp(gA.x, gB.x, 0.2) + fnx * 1.9, lerp(gA.y, gB.y, 0.2) + fny * 1.9);
    ctx.lineTo(lerp(gA.x, gB.x, 0.78) + fnx * 1.6, lerp(gA.y, gB.y, 0.78) + fny * 1.6);
    ctx.stroke();
  }, 0.4);
  // gold ankle cuff
  const aA = { x: lerp(knee.x, ankle.x, 0.88), y: lerp(knee.y, ankle.y, 0.88) };
  limb2(ctx, aA.x, aA.y, ankle.x, ankle.y, 6.8, 6.2, far ? PAL_B.goldLo : PAL_B.gold, 2.3);
  insideLimb(ctx, aA.x, aA.y, ankle.x, ankle.y, 6.8, 6.2, () => {
    limbBand(ctx, aA, ankle, 0.5, PAL_B.teal, 3.4, 1.6, 0.1);
  }, 0.2);
  // gold-rimmed cyan knee gem
  disc(ctx, knee.x, knee.y, 3.15, far ? PAL_B.goldLo : PAL_B.gold, 2.5);
  disc(ctx, knee.x, knee.y, 1.85, PAL_B.cyan, 1.6);
  disc(ctx, knee.x - 0.55, knee.y - 0.6, 0.62, '#ffffff');
  // foot (lighter navy so it reads against dark floors; pearl toe cap + gold detail)
  drawFoot(ctx, leg, rig.D, far ? '#14294c' : '#1b3a6a', far ? PAL_B.silverFar : PAL_B.silver, far ? PAL_B.goldLo : PAL_B.gold, far);
  // thin cyan trim on the instep
  const tx2 = (ankle.x - knee.x), ty2 = (ankle.y - knee.y); const tl2 = Math.hypot(tx2, ty2) || 1;
  if (ankle.y > -9) {
    line(ctx, [[ankle.x - 1.2, ankle.y + 0.8], [ankle.x + 2.6, ankle.y + 1.8]], PAL_B.cyan, 1.2);
  }
}

function barunaSash(ctx, back) {
  const band = () => {
    ctx.beginPath();
    ctx.moveTo(-8.2, -4.2);
    ctx.bezierCurveTo(-3.0, -5.0, 3.0, -5.0, 8.2, -4.2);
    ctx.lineTo(8.4, 0.7);
    ctx.bezierCurveTo(3.0, 1.5, -3.0, 1.5, -8.4, 0.7);
    ctx.closePath();
  };
  band(); fs(ctx, PAL_B.teal, 2.8);
  ctx.save(); band(); ctx.clip();
  line(ctx, [[-8.6, -3.4], [-3, -3.9], [3, -3.9], [8.6, -3.4]], PAL_B.goldHi, 1.5);
  line(ctx, [[-8.6, 0.0], [-3, 0.5], [3, 0.5], [8.6, 0.0]], PAL_B.gold, 1.5);
  for (const x of [-4.8, -0.8, 3.2]) {
    drawCurl(ctx, x, -1.7, 0, 0.8, PAL_B.cyanPale, 1.6);
  }
  for (const x of [-2.8, 1.2, 5.2]) disc(ctx, x, -2.4, 0.6, PAL_B.goldHi);
  ctx.restore();
  if (!back) {
    disc(ctx, 4.4, -1.8, 2.75, PAL_B.gold, 2.2);
    disc(ctx, 4.4, -1.8, 1.5, PAL_B.cyan, 1.4);
    disc(ctx, 4.0, -2.2, 0.55, '#ffffff');
  } else {
    disc(ctx, 0.0, -1.8, 2.6, PAL_B.gold, 2.2);
    fillPts(ctx, [[0, -3.2], [1.3, -1.8], [0, -0.4], [-1.3, -1.8]], PAL_B.tealLo, 1.2);
  }
}

function barunaTorso(ctx, rig, info, back) {
  const p = rig.pose;
  ctx.save();
  ctx.translate(rig.P.x, rig.P.y); ctx.rotate(p.lean);

  const body = () => {
    ctx.beginPath();
    ctx.moveTo(-7.0, -1.0);
    ctx.bezierCurveTo(-8.2, -6.0, -10.2, -12.0, -10.8, -19.4);
    ctx.bezierCurveTo(-11.2, -23.8, -9.4, -27.0, -6.2, -28.2);
    ctx.lineTo(4.8, -28.2);
    ctx.bezierCurveTo(9.2, -27.4, 11.8, -23.4, 11.8, -18.8);
    ctx.bezierCurveTo(11.8, -11.5, 9.6, -5.2, 7.4, -1.0);
    ctx.closePath();
  };
  body(); fs(ctx, PAL_B.skin, OW);
  // clipped body shading/highlight
  ctx.save(); body(); ctx.clip();
  ctx.fillStyle = PAL_B.skinLo;
  ctx.beginPath();
  ctx.moveTo(-12.5, -29); ctx.lineTo(-6.2, -29);
  ctx.bezierCurveTo(-8.2, -20, -8.6, -10, -7.4, 2);
  ctx.lineTo(-12.5, 2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = PAL_B.skinHi; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(8.8, -25.4); ctx.quadraticCurveTo(10.8, -21.0, 9.8, -15.8); ctx.stroke();
  ctx.restore();

  if (!back) {
    // chest musculature
    line(ctx, [[-1.6, -26.2], [-1.3, -22.6], [-1.2, -17.4]], '#6d4028', 2.0);
    ctx.beginPath(); ctx.moveTo(-1.3, -18.9); ctx.bezierCurveTo(1.6, -16.4, 6.6, -16.2, 10.8, -19.6);
    ctx.strokeStyle = '#6d4028'; ctx.lineWidth = 2.1; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2.4, -23.2); ctx.quadraticCurveTo(5.8, -24.8, 9.6, -23.2);
    ctx.strokeStyle = PAL_B.skinLo; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.stroke();
    // warm chest highlight
    ctx.beginPath(); ctx.moveTo(2.0, -21.0); ctx.quadraticCurveTo(4.4, -22.4, 6.2, -21.6);
    ctx.strokeStyle = PAL_B.skinHi; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
    // gold torc collar with cyan gem
    ctx.beginPath(); ctx.moveTo(-5.2, -29.0); ctx.bezierCurveTo(-2.6, -25.2, 3.6, -25.2, 6.8, -29.0);
    ctx.strokeStyle = INK; ctx.lineWidth = 4.8; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = PAL_B.gold; ctx.lineWidth = 2.7; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = PAL_B.goldHi; ctx.lineWidth = 1.0; ctx.lineCap = 'round'; ctx.stroke();
    fillPts(ctx, [[1.0, -28.2], [2.7, -26.4], [1.0, -24.7], [-0.7, -26.4]], PAL_B.gold, 1.9);
    disc(ctx, 1.0, -26.4, 0.9, PAL_B.cyan, 1.0);
    disc(ctx, 0.7, -26.8, 0.3, '#ffffff');
    // pearl necklace + pendant
    ctx.beginPath(); ctx.moveTo(-2.2, -27.4); ctx.bezierCurveTo(-0.6, -22.6, 4.4, -20.4, 7.2, -24.8);
    ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = PAL_B.goldHi; ctx.lineWidth = 1.25; ctx.lineCap = 'round'; ctx.stroke();
    disc(ctx, 3.0, -21.7, 2.35, PAL_B.white, 1.9);
    disc(ctx, 2.3, -22.4, 0.7, '#ffffff');
    ctx.beginPath(); ctx.arc(3.6, -21.0, 1.3, 0.1, Math.PI * 0.8); ctx.strokeStyle = PAL_B.silverLo; ctx.lineWidth = 1.0; ctx.stroke();
  } else {
    // muscular back
    line(ctx, [[-0.8, -26.2], [-0.4, -21.0], [-0.6, -16.2]], '#6d4028', 2.0);
    ctx.beginPath(); ctx.moveTo(-6.8, -23.4); ctx.quadraticCurveTo(-4.2, -20.2, -1.6, -21.2);
    ctx.strokeStyle = '#6d4028'; ctx.lineWidth = 2.0; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5.6, -23.6); ctx.quadraticCurveTo(3.2, -20.4, 0.6, -21.2);
    ctx.strokeStyle = '#6d4028'; ctx.lineWidth = 2.0; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-5.4, -25.6); ctx.quadraticCurveTo(-1.0, -27.4, 3.6, -25.8);
    ctx.strokeStyle = PAL_B.gold; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.stroke();
  }

  // blue-cyan scale armor panel
  const armor = () => {
    ctx.beginPath();
    ctx.moveTo(-9.4, -15.4);
    ctx.bezierCurveTo(-6.2, -17.8, -3.0, -18.4, -1.2, -17.4);
    ctx.bezierCurveTo(1.6, -18.6, 6.0, -18.0, 10.5, -15.2);
    ctx.bezierCurveTo(11.0, -10.6, 10.0, -5.0, 7.9, -0.6);
    ctx.lineTo(-7.6, -0.6);
    ctx.bezierCurveTo(-9.0, -5.4, -10.0, -10.8, -9.4, -15.4);
    ctx.closePath();
  };
  armor(); fs(ctx, PAL_B.blue, 2.8);
  ctx.save(); armor(); ctx.clip();
  // shade + highlight
  ctx.fillStyle = PAL_B.blueLo;
  ctx.beginPath(); ctx.moveTo(-11.5, -18); ctx.lineTo(-5.6, -18); ctx.bezierCurveTo(-6.6, -11, -6.0, -5, -5.2, 1); ctx.lineTo(-11.5, 1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(18,93,152,0.55)';
  ctx.beginPath(); ctx.moveTo(-11, -7.2); ctx.quadraticCurveTo(0, -3.4, 11, -7.2); ctx.lineTo(11, 1); ctx.lineTo(-11, 1); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(8.6, -15.0); ctx.quadraticCurveTo(9.8, -10.5, 8.4, -5.6);
  ctx.strokeStyle = PAL_B.blueHi; ctx.lineWidth = 2.1; ctx.lineCap = 'round'; ctx.stroke();
  // scales (staggered arcs)
  ctx.lineCap = 'round';
  let row = 0;
  for (let y = -13.4; y <= 0.6; y += 2.55, row++) {
    const off = row % 2 ? 1.5 : 0;
    for (let x = -10.2 + off; x <= 11.5; x += 3.0) {
      ctx.beginPath(); ctx.arc(x, y, 1.78, 0.14 * Math.PI, 0.86 * Math.PI);
      ctx.strokeStyle = (row + Math.round(x)) % 3 === 0 ? PAL_B.blueHi : PAL_B.cyan;
      ctx.lineWidth = 1.35; ctx.stroke();
    }
  }
  ctx.restore();
  // gold trim along armor top edge
  ctx.beginPath();
  ctx.moveTo(-9.3, -15.4); ctx.bezierCurveTo(-6.2, -17.8, -3.0, -18.4, -1.2, -17.4);
  ctx.bezierCurveTo(1.6, -18.6, 6.0, -18.0, 10.4, -15.2);
  ctx.strokeStyle = INK; ctx.lineWidth = 4.2; ctx.lineCap = 'round'; ctx.stroke();
  ctx.strokeStyle = PAL_B.gold; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
  // center gold crest on armor front
  if (!back) {
    fillPts(ctx, [[4.7, -10.6], [6.4, -8.4], [4.7, -6.2], [3.0, -8.4]], PAL_B.gold, 1.8);
    disc(ctx, 4.7, -8.4, 0.85, PAL_B.cyan, 1.0);
  } else {
    kawung(ctx, -1.0, -11.0, 2.2, PAL_B.blueLo, PAL_B.cyan);
  }
  // teal sash
  barunaSash(ctx, back);
  ctx.restore();
}

function barunaHead(ctx, rig, info, back) {
  const hd = rig.head;
  limb2(ctx, rig.neck.x, rig.neck.y + 1.4, hd.x - hd.hu.x * 5.4, hd.y - hd.hu.y * 5.4, 6.2, 7.0, PAL_B.skin, OW);
  ctx.save();
  ctx.translate(hd.x, hd.y); ctx.rotate(hd.ang);

  if (!back) {
    // dark hair behind face
    ctx.beginPath();
    ctx.moveTo(6.6, -8.2);
    ctx.bezierCurveTo(0.2, -12.2, -8.2, -11.0, -11.4, -5.4);
    ctx.bezierCurveTo(-13.8, 0.0, -12.4, 7.2, -8.8, 11.6);
    ctx.bezierCurveTo(-6.2, 13.6, -2.2, 12.8, 0.4, 9.6);
    ctx.bezierCurveTo(-1.0, 4.0, 0.8, -2.0, 6.6, -8.2);
    ctx.closePath(); fs(ctx, PAL_B.hair, OW);
    // face
    const face = () => {
      ctx.beginPath();
      ctx.moveTo(-8.2, -4.2);
      ctx.bezierCurveTo(-7.6, -9.2, -2.4, -11.9, 3.2, -11.5);
      ctx.bezierCurveTo(8.8, -11.1, 11.9, -6.0, 12.0, -0.4);
      ctx.bezierCurveTo(12.2, 4.8, 10.0, 9.6, 5.2, 11.6);
      ctx.bezierCurveTo(1.4, 13.0, -4.2, 11.8, -7.6, 8.2);
      ctx.bezierCurveTo(-9.8, 5.6, -10.0, 2.0, -9.2, -0.4);
      ctx.closePath();
    };
    face(); fs(ctx, PAL_B.skin, OW);
    ctx.save(); face(); ctx.clip();
    ctx.fillStyle = PAL_B.skinLo;
    ctx.beginPath();
    ctx.moveTo(-10, 3.0); ctx.bezierCurveTo(-5.8, 8.2, -0.8, 11.2, 5, 13.0);
    ctx.lineTo(13, 13.2); ctx.lineTo(13, 7.4); ctx.bezierCurveTo(6, 9.8, -0.6, 8.4, -5.6, 3.0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(229,174,125,0.6)';
    ctx.beginPath(); ctx.ellipse(2.6, -7.0, 3.8, 1.45, -0.2, 0, TAU); ctx.fill();
    ctx.restore();
    // ear
    disc(ctx, -5.4, 1.4, 2.5, PAL_B.skin, 2.4);
    line(ctx, [[-6.1, 0.5], [-5.0, 1.2], [-5.2, 2.4]], PAL_B.skinLo, 1.5);
    // eyes — steady, calm
    oval(ctx, 3.4, -1.2, 2.25, 1.85, '#fffaf0', 1.9, INK, -0.05);
    disc(ctx, 4.15, -1.35, 1.2, PAL_B.iris, 0.9);
    disc(ctx, 4.3, -1.4, 0.56, INK);
    disc(ctx, 4.62, -1.8, 0.42, '#ffffff');
    ctx.beginPath(); ctx.moveTo(1.0, -1.85); ctx.quadraticCurveTo(3.4, -3.6, 5.85, -2.0);
    ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
    oval(ctx, 8.8, -1.25, 1.72, 1.8, '#fffaf0', 1.9, INK, -0.04);
    disc(ctx, 9.3, -1.4, 1.06, PAL_B.iris, 0.8);
    disc(ctx, 9.42, -1.44, 0.5, INK);
    disc(ctx, 9.66, -1.82, 0.36, '#ffffff');
    ctx.beginPath(); ctx.moveTo(7.3, -2.25); ctx.quadraticCurveTo(9.4, -3.4, 10.6, -2.1);
    ctx.strokeStyle = INK; ctx.lineWidth = 2.0; ctx.lineCap = 'round'; ctx.stroke();
    // brows
    fillPts(ctx, [[0.1, -5.25], [6.5, -4.45], [6.3, -3.2], [0.4, -3.65]], PAL_B.hair, 0);
    fillPts(ctx, [[7.7, -4.5], [11.4, -5.15], [11.5, -4.05], [7.9, -3.3]], PAL_B.hair, 0);
    // nose
    line(ctx, [[7.65, -0.3], [8.95, 2.15], [8.4, 2.9], [7.15, 2.8]], INK, 1.95);
    line(ctx, [[6.2, 0.8], [6.6, 0.5]], PAL_B.skinHi, 1.7);
    // mouth — calm, firm
    ctx.beginPath(); ctx.moveTo(3.1, 5.95); ctx.quadraticCurveTo(6.2, 6.65, 8.95, 5.75);
    ctx.strokeStyle = INK; ctx.lineWidth = 2.25; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4.5, 7.55); ctx.quadraticCurveTo(6.2, 8.0, 7.6, 7.35);
    ctx.strokeStyle = PAL_B.skinLo; ctx.lineWidth = 1.4; ctx.lineCap = 'round'; ctx.stroke();
    line(ctx, [[9.2, 5.2], [9.55, 5.5]], INK, 1.5);
    // ouch expression (hit / down): tight shut eyes + clenched grimace
    if (info.state === 'hit' || info.state === 'down') {
      ctx.fillStyle = PAL_B.skin;
      ctx.beginPath(); ctx.ellipse(6.1, -1.25, 6.15, 2.5, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(6.0, 6.25, 4.25, 2.2, 0, 0, TAU); ctx.fill();
      line(ctx, [[1.2, -2.35], [5.05, -1.25], [1.35, -0.15]], INK, 2.3);
      line(ctx, [[10.0, -2.45], [7.65, -1.3], [10.05, -0.25]], INK, 2.2);
      // nose redraw
      line(ctx, [[7.65, -0.3], [8.95, 2.15], [8.4, 2.9], [7.15, 2.8]], INK, 1.95);
      // clenched grimace
      ctx.beginPath();
      ctx.moveTo(3.25, 5.15); ctx.quadraticCurveTo(6.15, 6.0, 8.95, 5.05);
      ctx.quadraticCurveTo(8.5, 8.25, 6.05, 8.45); ctx.quadraticCurveTo(3.7, 8.15, 3.25, 5.15);
      ctx.closePath(); fs(ctx, '#5a2220', 2.1);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(3.25, 5.15); ctx.quadraticCurveTo(6.15, 6.0, 8.95, 5.05);
      ctx.quadraticCurveTo(8.5, 8.25, 6.05, 8.45); ctx.quadraticCurveTo(3.7, 8.15, 3.25, 5.15); ctx.closePath(); ctx.clip();
      ctx.fillStyle = '#fff9ee';
      ctx.beginPath(); ctx.moveTo(3.1, 5.0); ctx.quadraticCurveTo(6.15, 5.95, 9.1, 4.9);
      ctx.lineTo(8.95, 6.55); ctx.quadraticCurveTo(6.15, 7.45, 3.35, 6.5); ctx.closePath(); ctx.fill();
      line(ctx, [[6.05, 5.8], [5.95, 7.85]], '#7f4638', 1.05);
      line(ctx, [[4.45, 6.15], [4.35, 7.5]], '#7f4638', 0.9);
      line(ctx, [[7.6, 6.05], [7.4, 7.3]], '#7f4638', 0.9);
      ctx.restore();
    }
    // wavy side lock over the ear, down past the jaw
    ctx.beginPath();
    ctx.moveTo(-7.6, -4.6);
    ctx.bezierCurveTo(-9.8, 0.4, -9.2, 7.2, -6.2, 12.2);
    ctx.bezierCurveTo(-7.0, 7.0, -6.5, 1.4, -5.2, -3.8);
    ctx.closePath(); fs(ctx, PAL_B.hair, 2.4);
    line(ctx, [[-7.4, -1.6], [-7.8, 2.8], [-6.8, 8.4]], PAL_B.hairHi, 1.5);
    // gold earring
    disc(ctx, -6.5, 6.4, 1.65, PAL_B.gold, 1.8);
    disc(ctx, -6.9, 6.0, 0.52, '#ffffff');
    // udeng — folded peak behind, wrapped cap over brow
    // peak
    ctx.beginPath();
    ctx.moveTo(-8.8, -9.6);
    ctx.bezierCurveTo(-11.0, -14.4, -8.4, -19.4, -3.2, -21.8);
    ctx.bezierCurveTo(-4.8, -18.4, -3.0, -15.4, 0.4, -13.6);
    ctx.bezierCurveTo(-2.8, -14.0, -6.0, -12.8, -8.8, -9.6);
    ctx.closePath(); fs(ctx, PAL_B.white, OW * 0.95);
    line(ctx, [[-7.4, -12.4], [-7.4, -15.8], [-5.6, -18.6], [-3.8, -20.4]], '#b6c1c9', 1.7);
    // gold band at peak base
    ctx.beginPath(); ctx.moveTo(-8.4, -10.8); ctx.quadraticCurveTo(-4.6, -12.6, -1.2, -13.6);
    ctx.strokeStyle = INK; ctx.lineWidth = 4.0; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = PAL_B.gold; ctx.lineWidth = 2.1; ctx.lineCap = 'round'; ctx.stroke();
    // cap
    const cap = () => {
      ctx.beginPath();
      ctx.moveTo(-10.3, -4.4);
      ctx.bezierCurveTo(-12.0, -8.6, -8.6, -13.0, -3.2, -14.0);
      ctx.bezierCurveTo(1.4, -14.9, 6.8, -13.4, 10.0, -9.6);
      ctx.lineTo(11.2, -7.6);
      ctx.bezierCurveTo(6.5, -8.9, 0.6, -9.3, -5.0, -7.7);
      ctx.bezierCurveTo(-8.0, -6.8, -9.6, -5.4, -10.3, -4.4);
      ctx.closePath();
    };
    cap(); fs(ctx, PAL_B.white, OW * 0.95);
    // subtle cap fold tint
    ctx.save(); cap(); ctx.clip();
    ctx.fillStyle = 'rgba(190,204,213,0.55)';
    ctx.beginPath(); ctx.moveTo(-12, -4.6); ctx.lineTo(-11, -9); ctx.quadraticCurveTo(-6, -10.4, -3, -8.0); ctx.lineTo(-4, -4.0); ctx.closePath(); ctx.fill();
    ctx.restore();
    // folds
    line(ctx, [[-5.2, -12.8], [-3.2, -10.6], [-2.8, -8.9]], '#9fabb5', 1.5);
    line(ctx, [[0.4, -13.4], [1.0, -11.0], [0.8, -8.9]], '#9fabb5', 1.5);
    line(ctx, [[5.8, -12.4], [5.4, -10.2], [5.8, -8.3]], '#9fabb5', 1.5);
    // gold trim along lower edge
    ctx.beginPath();
    ctx.moveTo(-10.0, -5.2); ctx.bezierCurveTo(-5.6, -8.4, 0.8, -9.5, 10.3, -8.0);
    ctx.strokeStyle = INK; ctx.lineWidth = 4.2; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = PAL_B.gold; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = PAL_B.goldHi; ctx.lineWidth = 0.95; ctx.lineCap = 'round'; ctx.stroke();
    // front jewel
    disc(ctx, 8.6, -8.8, 1.95, PAL_B.gold, 1.8);
    disc(ctx, 8.6, -8.8, 1.05, PAL_B.cyan, 1.1);
    disc(ctx, 8.3, -9.1, 0.38, '#ffffff');
    // tilaka mark (gold with cyan drop) on forehead
    fillPts(ctx, [[7.0, -7.85], [8.0, -6.5], [7.0, -5.2], [6.0, -6.5]], PAL_B.gold, 1.5);
    disc(ctx, 7.0, -6.5, 0.82, PAL_B.cyan, 1.0);
    disc(ctx, 6.78, -6.76, 0.28, '#ffffff');
  } else {
    // back view: nape hair, wrapped udeng, peak, gold trim, no face
    oval(ctx, 0, 2.4, 11.2, 9.8, PAL_B.hair, OW);
    line(ctx, [[-6.8, 6.8], [-4.8, 10.0], [-2.8, 8.2]], PAL_B.hairHi, 1.5);
    line(ctx, [[5.8, 7.0], [4.2, 10.2], [2.0, 8.4]], PAL_B.hairHi, 1.5);
    // peak at top back
    ctx.beginPath();
    ctx.moveTo(-4.2, -13.0);
    ctx.bezierCurveTo(-5.0, -17.2, -3.0, -20.6, 0.6, -22.2);
    ctx.bezierCurveTo(-0.4, -19.0, 1.6, -16.4, 4.6, -14.6);
    ctx.bezierCurveTo(1.8, -14.4, -1.4, -13.6, -4.2, -13.0);
    ctx.closePath(); fs(ctx, PAL_B.white, OW * 0.95);
    line(ctx, [[-2.8, -14.6], [-2.8, -17.6], [-1.4, -19.8], [0.0, -21.0]], '#b6c1c9', 1.7);
    // back of cap
    const capB = () => {
      ctx.beginPath();
      ctx.moveTo(-11.0, -2.8);
      ctx.bezierCurveTo(-12.4, -9.2, -7.6, -14.2, -1.2, -14.7);
      ctx.bezierCurveTo(5.2, -15.2, 10.4, -11.2, 11.4, -4.0);
      ctx.bezierCurveTo(10.2, 2.2, 5.2, 6.2, -0.4, 6.4);
      ctx.bezierCurveTo(-6.0, 6.4, -9.6, 2.6, -11.0, -2.8);
      ctx.closePath();
    };
    capB(); fs(ctx, PAL_B.white, OW * 0.95);
    ctx.save(); capB(); ctx.clip();
    ctx.fillStyle = 'rgba(190,204,213,0.55)';
    ctx.beginPath(); ctx.moveTo(-12, -4); ctx.quadraticCurveTo(-5, 2.0, 4.0, 4.6); ctx.lineTo(12, 6); ctx.lineTo(12, 8); ctx.lineTo(-12, 8); ctx.closePath(); ctx.fill();
    ctx.restore();
    // horizontal wrap folds
    line(ctx, [[-9.6, -6.6], [-3.0, -4.4], [4.6, -5.6], [10.4, -8.6]], '#9fabb5', 1.6);
    line(ctx, [[-9.4, -1.0], [-2.6, 0.4], [4.6, -0.8], [10.8, -3.4]], '#9fabb5', 1.6);
    line(ctx, [[-2.0, -13.2], [-1.0, -8.0], [-1.8, -3.0]], '#9fabb5', 1.5);
    line(ctx, [[5.0, -12.4], [5.4, -8.4], [4.6, -4.2]], '#9fabb5', 1.4);
    // gold peak band
    ctx.beginPath(); ctx.moveTo(-4.4, -12.0); ctx.quadraticCurveTo(0.2, -14.2, 4.6, -13.4);
    ctx.strokeStyle = INK; ctx.lineWidth = 4.0; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = PAL_B.gold; ctx.lineWidth = 2.1; ctx.lineCap = 'round'; ctx.stroke();
    // lower gold trim
    ctx.beginPath();
    ctx.moveTo(-10.2, 0.2); ctx.bezierCurveTo(-7.8, 5.0, -3.4, 6.6, 0.6, 6.4);
    ctx.bezierCurveTo(5.2, 6.0, 9.2, 3.0, 10.8, -1.0);
    ctx.strokeStyle = INK; ctx.lineWidth = 4.0; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = PAL_B.gold; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = PAL_B.goldHi; ctx.lineWidth = 0.9; ctx.stroke();
    // back jewel
    disc(ctx, 0.4, 6.2, 2.0, PAL_B.gold, 1.8);
    disc(ctx, 0.4, 6.2, 1.05, PAL_B.cyan, 1.1);
    disc(ctx, 0.1, 5.9, 0.36, '#ffffff');
  }
  ctx.restore();
}

function drawBarunaTridentLocal(ctx, info, time, grip) {
  const state = info.state;
  const boost = state === 'ult' ? 1.25 : (state === 'victory' || state === 'spawn' || state === 'attack' ? 1.0 : 0.78);
  const pulse = 0.82 + 0.18 * Math.sin(time * 4.2);
  const sx = Math.sin(time * 3.2) * 0.7;

  // --- water swirl behind shaft ---
  ctx.save(); ctx.translate(sx * 0.6, Math.sin(time * 3.2 + 0.8) * 0.5);
  // right wave
  ctx.beginPath();
  ctx.moveTo(1.6, -9.0);
  ctx.bezierCurveTo(8.6, -6.6, 13.2, -11.6, 10.2, -16.8);
  ctx.bezierCurveTo(8.6, -19.8, 4.6, -19.0, 5.2, -15.6);
  ctx.bezierCurveTo(5.8, -13.4, 8.2, -13.8, 8.0, -15.6);
  ctx.bezierCurveTo(9.8, -12.2, 7.4, -9.2, 1.6, -10.4);
  ctx.closePath(); fs(ctx, PAL_B.blue, 2.2);
  line(ctx, [[4.8, -9.8], [8.2, -10.8], [9.6, -13.2]], PAL_B.blueHi, 1.3);
  // left low wave
  ctx.beginPath();
  ctx.moveTo(-1.4, -5.6);
  ctx.bezierCurveTo(-8.0, -4.6, -11.2, -9.0, -8.6, -12.6);
  ctx.bezierCurveTo(-7.0, -14.8, -4.0, -13.8, -4.4, -11.4);
  ctx.bezierCurveTo(-4.8, -9.8, -6.8, -10.2, -6.4, -11.6);
  ctx.bezierCurveTo(-7.8, -9.2, -5.8, -7.0, -1.4, -7.8);
  ctx.closePath(); fs(ctx, PAL_B.teal, 2.2);
  line(ctx, [[-4.8, -7.2], [-7.4, -8.2], [-8.2, -10.2]], PAL_B.cyan, 1.2);
  ctx.restore();

  // --- butt cap ---
  ctx.beginPath();
  ctx.moveTo(-3.0, 0.0); ctx.lineTo(3.0, 0.0); ctx.lineTo(3.9, -5.6); ctx.lineTo(-3.9, -5.6);
  ctx.closePath(); fs(ctx, PAL_B.silver, 2.6);
  line(ctx, [[-1.6, -1.2], [-1.6, -4.4]], PAL_B.silverHi, 1.3);

  // --- shaft ---
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -4.0); ctx.lineTo(0, -93.0);
  ctx.strokeStyle = INK; ctx.lineWidth = 7.6; ctx.stroke();
  ctx.strokeStyle = PAL_B.gold; ctx.lineWidth = 4.2; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-0.9, -6.0); ctx.lineTo(-0.9, -91.0);
  ctx.strokeStyle = PAL_B.goldHi; ctx.lineWidth = 1.25; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(1.0, -8.0); ctx.lineTo(1.0, -74.0);
  ctx.strokeStyle = PAL_B.goldLo; ctx.lineWidth = 0.95; ctx.stroke();
  // silver rings (skip close to the grip)
  for (const y of [-22, -73, -87]) {
    if (Math.abs(y + grip) < 10) continue;
    rrectPath(ctx, -3.8, y - 2.1, 7.6, 4.2, 1.8); fs(ctx, PAL_B.silver, 2.2);
    line(ctx, [[-2.0, y - 0.9], [1.6, y - 0.9]], PAL_B.silverHi, 1.0);
  }
  // teal grip wrap (centered on the hand)
  rrectPath(ctx, -3.6, -grip - 8.2, 7.2, 16.4, 2.6); fs(ctx, PAL_B.teal, 2.6);
  line(ctx, [[-2.4, -grip - 5.4], [2.6, -grip - 5.4]], PAL_B.goldHi, 1.7);
  line(ctx, [[-2.4, -grip + 5.4], [2.6, -grip + 5.4]], PAL_B.goldHi, 1.7);
  line(ctx, [[-2.4, -grip - 2.2], [2.8, -grip + 2.4]], PAL_B.tealHi, 1.4);
  line(ctx, [[-2.4, -grip + 2.4], [2.8, -grip - 2.2]], PAL_B.tealHi, 1.4);

  // --- hub ---
  ctx.beginPath();
  ctx.moveTo(-5.0, -91.6); ctx.lineTo(5.0, -91.6); ctx.lineTo(7.3, -98.2);
  ctx.lineTo(4.9, -102.2); ctx.lineTo(-4.9, -102.2); ctx.lineTo(-7.3, -98.2);
  ctx.closePath(); fs(ctx, PAL_B.gold, 2.8);
  line(ctx, [[-3.8, -93.6], [3.8, -93.6]], PAL_B.goldLo, 1.7);
  line(ctx, [[-4.6, -96.2], [-2.2, -100.2], [2.2, -100.2], [4.6, -96.2]], PAL_B.goldHi, 1.5);

  // --- side prongs ---
  for (const sgn of [-1, 1]) {
    ctx.save();
    if (sgn > 0) ctx.scale(-1, 1);
    // left prong (mirrored for right)
    ctx.beginPath();
    ctx.moveTo(-3.8, -100.2);
    ctx.bezierCurveTo(-8.4, -100.4, -11.8, -103.4, -12.5, -108.6);
    ctx.bezierCurveTo(-12.9, -113.2, -11.6, -116.8, -9.3, -119.8);
    ctx.bezierCurveTo(-10.3, -114.8, -8.8, -109.8, -5.8, -106.0);
    ctx.bezierCurveTo(-4.8, -104.4, -4.2, -102.4, -4.0, -100.8);
    ctx.closePath(); fs(ctx, PAL_B.silver, 2.9);
    // inner shade + highlight
    ctx.beginPath();
    ctx.moveTo(-5.2, -101.6); ctx.bezierCurveTo(-8.0, -103.2, -9.6, -106.6, -10.2, -110.6);
    ctx.strokeStyle = PAL_B.silverLo; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-11.0, -106.4); ctx.bezierCurveTo(-11.8, -110.0, -11.2, -113.6, -10.2, -116.6);
    ctx.strokeStyle = PAL_B.silverHi; ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.stroke();
    // cyan inlay
    ctx.beginPath();
    ctx.moveTo(-9.8, -104.4); ctx.quadraticCurveTo(-11.2, -108.8, -10.0, -113.8);
    ctx.strokeStyle = PAL_B.cyan; ctx.lineWidth = 1.25; ctx.lineCap = 'round'; ctx.stroke();
    // gold base collar
    rrectPath(ctx, -7.8, -102.4, 5.0, 3.4, 1.5); fs(ctx, PAL_B.gold, 2.0);
    ctx.restore();
  }
  // --- central prong ---
  const blade = () => {
    ctx.beginPath();
    ctx.moveTo(-3.1, -99.6);
    ctx.bezierCurveTo(-4.6, -104.6, -4.8, -110.4, -2.6, -116.4);
    ctx.quadraticCurveTo(-0.9, -120.0, 0.0, -122.2);
    ctx.quadraticCurveTo(0.9, -120.0, 2.6, -116.4);
    ctx.bezierCurveTo(4.8, -110.4, 4.6, -104.6, 3.1, -99.6);
    ctx.closePath();
  };
  blade(); fs(ctx, PAL_B.silver, 3.0);
  ctx.save(); blade(); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.beginPath(); ctx.moveTo(-5, -99); ctx.lineTo(-5, -110); ctx.lineTo(-2.6, -116.4); ctx.lineTo(0, -122.6); ctx.lineTo(0, -99); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(20,43,82,0.20)';
  ctx.beginPath(); ctx.moveTo(0, -99); ctx.lineTo(5, -99); ctx.lineTo(5, -112); ctx.lineTo(0, -122.6); ctx.closePath(); ctx.fill();
  ctx.restore();
  line(ctx, [[0, -101.0], [0, -117.4]], PAL_B.silverLo, 1.2);
  ctx.beginPath(); ctx.moveTo(0, -103.4); ctx.lineTo(0, -115.6);
  ctx.strokeStyle = PAL_B.cyanGlow; ctx.lineWidth = 1.15; ctx.lineCap = 'round'; ctx.stroke();

  // glowing cyan gems
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  softGlow(ctx, 0, -96.6, 9.5 * pulse * boost, PAL_B.cyan, 0.9);
  ctx.restore();
  for (const [gx, gy, gr] of [[0, -96.2, 2.55], [-5.5, -95.4, 1.8], [5.5, -95.4, 1.8]]) {
    disc(ctx, gx, gy, gr, PAL_B.cyanGlow, 2.0);
    disc(ctx, gx, gy, gr * 0.62, '#e9ffff');
    disc(ctx, gx - gr * 0.32, gy - gr * 0.36, gr * 0.26, '#ffffff');
  }

  // --- front water curl + droplets ---
  ctx.save(); ctx.translate(-sx, Math.sin(time * 3.2 + 1.6) * 0.5);
  ctx.beginPath();
  ctx.moveTo(-1.2, -17.4);
  ctx.bezierCurveTo(-8.8, -15.2, -12.8, -19.2, -10.4, -23.6);
  ctx.bezierCurveTo(-8.8, -26.4, -4.6, -25.8, -5.0, -22.8);
  ctx.bezierCurveTo(-5.4, -21.0, -7.8, -21.2, -7.2, -22.8);
  ctx.bezierCurveTo(-8.4, -20.2, -6.2, -18.6, -1.2, -19.8);
  ctx.closePath(); fs(ctx, PAL_B.cyan, 2.2);
  line(ctx, [[-4.2, -17.4], [-8.2, -18.6], [-10.0, -21.2]], PAL_B.cyanPale, 1.4);
  ctx.restore();
  const drops = [
    [-10.8, -7.6, 1.5], [11.4, -20.4, 1.7], [9.8, -5.6, 1.15], [-12.4, -26.8, 1.25], [11.0, -27.6, 1.0],
  ];
  for (let i = 0; i < drops.length; i++) {
    const [dx, dy, dr] = drops[i];
    const wob = Math.sin(time * 3.6 + i * 1.3);
    disc(ctx, dx + wob * 0.8, dy + Math.cos(time * 3.1 + i) * 0.7, dr, i % 2 ? PAL_B.cyan : PAL_B.cyanPale, 1.7);
  }
}

function drawBarunaTridentWorld(ctx, rig, info, back) {
  const p = rig.pose;
  const hand = rig.armF.end;
  const sin = Math.sin(p.wrot), cos = Math.cos(p.wrot);
  const bx = hand.x - p.grip * sin, by = hand.y + p.grip * cos;
  ctx.save();
  ctx.translate(bx, by); ctx.rotate(p.wrot);
  drawBarunaTridentLocal(ctx, info, info.time, p.grip);
  ctx.restore();
}

function drawBaruna(ctx, rig, info, opts, back) {
  // 1. cloth
  barunaSelendang(ctx, rig, info, back);
  if (!back) barunaHairFlow(ctx, rig, info);
  // 2. far arm
  barunaArm(ctx, rig.armB, rig, info, true);
  // 3. legs
  barunaLeg(ctx, rig.legB, rig, info, true);
  barunaLeg(ctx, rig.legF, rig, info, false);
  // 4. torso
  barunaTorso(ctx, rig, info, back);
  // 5. back view: long hair spills down over back
  if (back) barunaHairCurtain(ctx, rig, info);
  // 6. head
  barunaHead(ctx, rig, info, back);
  // 7. trident (drawn before near arm so the hand grips in front)
  drawBarunaTridentWorld(ctx, rig, info, back);
  // 8. near arm
  barunaArm(ctx, rig.armF, rig, info, false);
}



/* ==== FX ==== */
const FX = {
  lodaya: { c1: '#ff3b2e', c2: '#ffb238', core: '#fff7df', glow: '#ff6b3d' },
  kenari: { c1: '#ff7a1f', c2: '#ffc94a', core: '#fff8dc', glow: '#ffb238' },
  baruna: { c1: '#1f8fd6', c2: '#4fe3e0', core: '#f2feff', glow: '#7ff3ff' },
};

function fxAlpha(at) {
  if (at < 0.3) return 0;
  if (at < 0.37) return clamp((at - 0.3) / 0.07, 0, 1);
  if (at <= 0.71) return 1;
  return clamp(1 - (at - 0.71) / 0.23, 0, 1);
}

function crescentShape(ctx, cx, cy, r, a0, a1, width, steps = 24) {
  const outer = [], inner = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const a = lerp(a0, a1, u);
    const tp = Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.72);
    const w = width * tp;
    const ro = r + w * 0.45, ri = r - w * 0.55;
    outer.push([cx + Math.cos(a) * ro, cy + Math.sin(a) * ro]);
    inner.push([cx + Math.cos(a) * ri, cy + Math.sin(a) * ri]);
  }
  ctx.beginPath();
  ctx.moveTo(outer[0][0], outer[0][1]);
  for (let i = 1; i <= steps; i++) ctx.lineTo(outer[i][0], outer[i][1]);
  for (let i = steps; i >= 0; i--) ctx.lineTo(inner[i][0], inner[i][1]);
  ctx.closePath();
}

function crescentEdge(ctx, cx, cy, r, a0, a1, width, color, lw, alpha, steps = 24) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, a = lerp(a0, a1, u);
    const tp = Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.72);
    const ro = r + width * tp * 0.45 - 0.6;
    const px = cx + Math.cos(a) * ro, py = cy + Math.sin(a) * ro;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.restore();
}

function drawSlashArc(ctx, cx, cy, r, a0, a1, width, colorOuter, colorCore, alpha, glowColor = null, sweepScale = 1) {
  if (alpha <= 0.008) return;
  const e0 = a0, e1 = lerp(a0, a1, sweepScale);
  ctx.save();
  ctx.globalAlpha *= clamp(alpha, 0, 1);
  // soft additive-like halo
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  crescentShape(ctx, cx, cy, r, e0, e1, width * 2.1);
  ctx.fillStyle = hexA(glowColor || colorOuter, 0.18); ctx.fill();
  ctx.restore();
  // saturated outer crescent
  crescentShape(ctx, cx, cy, r, e0, e1, width);
  ctx.fillStyle = colorOuter; ctx.fill();
  // crisp bright core
  crescentShape(ctx, cx + Math.cos((e0 + e1) / 2) * width * 0.16, cy + Math.sin((e0 + e1) / 2) * width * 0.16, r, e0, e1, width * 0.48);
  ctx.fillStyle = colorCore; ctx.fill();
  // bright white outer lip
  crescentEdge(ctx, cx, cy, r, e0, e1, width, '#ffffff', 1.35, 0.86);
  ctx.restore();
}

function streak(ctx, x1, y1, x2, y2, lw, color, alpha, glowColor = null) {
  if (alpha <= 0.008) return;
  ctx.save();
  ctx.globalAlpha *= clamp(alpha, 0, 1);
  ctx.lineCap = 'round';
  if (glowColor) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = hexA(glowColor, 0.22); ctx.lineWidth = lw * 3.2;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.restore();
  }
  ctx.strokeStyle = color; ctx.lineWidth = lw;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.restore();
}

function drawGroundRing(ctx, x, y, r, fx, alpha) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= clamp(alpha, 0, 1);
  ctx.translate(x, y); ctx.scale(1, 0.30);
  drawSlashArc(ctx, 0, 0, r, -2.78, -0.36, 4.6, fx.c2, fx.core, 0.9, fx.c2);
  drawSlashArc(ctx, 0, 0, r, 0.42, 2.78, 4.6, fx.c1, fx.core, 0.82, fx.c1);
  drawSlashArc(ctx, 0, 0, r * 0.68, 0.2, TAU * 0.74 + 0.2, 3.0, fx.c2, fx.core, 0.62, fx.c2);
  ctx.restore();
}

function drawImpactBurst(ctx, cx, cy, r, alpha, fx, rot = 0) {
  if (alpha <= 0.01 || r <= 0.2) return;
  ctx.save();
  ctx.globalAlpha *= clamp(alpha, 0, 1);
  ctx.translate(cx, cy); ctx.rotate(rot);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  softGlow(ctx, 0, 0, r * 2.2, fx.glow, 0.85);
  ctx.restore();
  // radial burst lines
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const ang = i * TAU / 9 + 0.22;
    const r0 = r * (1.22 + (i % 3) * 0.08), r1 = r * (1.68 + (i % 2) * 0.22);
    streak(ctx, Math.cos(ang) * r0, Math.sin(ang) * r0, Math.cos(ang) * r1, Math.sin(ang) * r1, 3.0, i % 2 ? fx.c2 : fx.c1, 0.95);
    streak(ctx, Math.cos(ang) * (r0 + 1.2), Math.sin(ang) * (r0 + 1.2), Math.cos(ang) * (r0 + (r1 - r0) * 0.55), Math.sin(ang) * (r0 + (r1 - r0) * 0.55), 1.4, fx.core, 1);
  }
  // broken shock rings
  drawSlashArc(ctx, 0, 0, r * 0.92, -2.55, -0.72, 4.4, fx.c1, fx.core, 0.95, fx.c1);
  drawSlashArc(ctx, 0, 0, r * 0.92, 0.62, 2.42, 4.4, fx.c2, fx.core, 0.95, fx.c2);
  // jagged comic star
  const star = (rr, inner, n) => {
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const ang = i * Math.PI / n - Math.PI / 2;
      const rad = i % 2 === 0 ? rr : rr * inner;
      const px = Math.cos(ang) * rad, py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };
  star(r * 1.12, 0.42, 7); ctx.fillStyle = fx.c2; ctx.fill();
  ctx.strokeStyle = fx.core; ctx.lineWidth = 1.8; ctx.lineJoin = 'round'; ctx.stroke();
  star(r * 0.66, 0.46, 7); ctx.fillStyle = fx.core; ctx.fill();
  ctx.restore();
}

function drawSwitchFX(ctx, rig, info, fx, a, pop) {
  const p = info.pose;
  const cx = p.px, cy = p.py - 16, rk = 0.86 + 0.14 * pop;
  drawSlashArc(ctx, cx, cy, 37 * rk, -2.7, -0.25, 6.4, fx.c1, fx.core, a * 0.9, fx.c1);
  drawSlashArc(ctx, cx, cy, 37 * rk, 0.55, 2.55, 6.4, fx.c2, fx.core, a * 0.95, fx.c2);
  drawSlashArc(ctx, cx, cy, 43 * rk, -0.55, 0.42, 5.0, fx.c2, fx.core, a, fx.c2, clamp((info.attackT - 0.3) / 0.24, 0, 1));
  for (let i = 0; i < 3; i++) {
    const ang = -0.95 + i * 0.55;
    sparkStar(ctx, cx + Math.cos(ang) * 43 * rk, cy + Math.sin(ang) * 43 * rk, 2.6 + (i % 2), fx.core, a, i + info.time * 2);
  }
  if (info.attackT > 0.5) {
    const ga = clamp((info.attackT - 0.5) / 0.08, 0, 1) * a;
    drawGroundRing(ctx, p.px, 0, 20 + (info.attackT - 0.5) * 36, fx, ga);
  }
}

/* ------------------------- LODAYA ATTACK FX ------------------------- */
function drawLodayaFX(ctx, rig, info) {
  const at = info.attackT, kind = info.attackKind, step = info.attackStep;
  const fx = FX.lodaya, a = fxAlpha(at);
  if (a <= 0.01) return;
  const pop = easeOut(clamp((at - 0.3) / 0.16, 0, 1));
  const rk = 0.86 + 0.14 * pop;
  const t = info.time, p = info.pose;
  if (kind === 'switch') { drawSwitchFX(ctx, rig, info, fx, a, pop); return; }
  if (kind === 'heavy') {
    // charging streaks
    for (const [dy, len] of [[-22, 28], [-38, 36], [-56, 32], [-74, 24], [-88, 18]]) {
      const x0 = p.px - 16;
      streak(ctx, x0, dy, x0 - len, dy, 3.4, fx.c1, a * 0.62, fx.c1);
      streak(ctx, x0 - 2, dy, x0 - len * 0.55, dy, 1.5, fx.c2, a * 0.9);
    }
    drawSlashArc(ctx, 8, -58, 47 * rk, -1.18, 0.42, 7.6, fx.c1, fx.core, a, fx.c1);
    drawSlashArc(ctx, 8, -58, 42 * rk, -1.02, 0.30, 6.2, fx.c2, fx.core, a * 0.96, fx.c2);
    drawSlashArc(ctx, 8, -58, 37 * rk, -0.88, 0.20, 5.4, fx.c1, fx.core, a * 0.92, fx.c1);
    drawSlashArc(ctx, 6, -44, 45 * rk, 0.26, 0.72, 4.6, fx.c2, fx.core, a * 0.84, fx.c2);
    for (let i = 0; i < 6; i++) {
      const ang = -0.86 + i * 0.22, rr = 45 * rk + (i % 2) * 5;
      sparkStar(ctx, 8 + Math.cos(ang) * rr, -58 + Math.sin(ang) * rr, 2.3 + (i % 3), i % 2 ? fx.core : fx.c2, a, i * 0.7 + t * 2.4);
    }
    drawGroundRing(ctx, p.px + 7, 0, 26 + pop * 10, fx, a * 0.65);
    return;
  }
  if (step === 0) {
    drawSlashArc(ctx, 10, -54, 47 * rk, -0.74, 0.34, 5.6, fx.c1, fx.core, a, fx.c1);
    drawSlashArc(ctx, 10, -54, 42 * rk, -0.62, 0.26, 5.0, fx.c2, fx.core, a, fx.c2);
    drawSlashArc(ctx, 10, -54, 37 * rk, -0.50, 0.18, 4.6, fx.c1, fx.core, a, fx.c1);
    for (let i = 0; i < 4; i++) {
      const ang = -0.68 + i * 0.22 + 0.1;
      sparkStar(ctx, 10 + Math.cos(ang) * (46 * rk + (i % 2) * 4), -54 + Math.sin(ang) * (46 * rk + (i % 2) * 4), 2.0 + (i % 2) * 0.9, fx.core, a, i + t * 2.2);
    }
  } else if (step === 1) {
    drawSlashArc(ctx, 6, -56, 44 * rk, 0.70, -0.36, 5.5, fx.c1, fx.core, a, fx.c1);
    drawSlashArc(ctx, 6, -56, 39 * rk, 0.59, -0.28, 5.0, fx.c2, fx.core, a, fx.c2);
    drawSlashArc(ctx, 6, -56, 34 * rk, 0.48, -0.20, 4.6, fx.c1, fx.core, a, fx.c1);
    for (let i = 0; i < 4; i++) {
      const ang = 0.64 - i * 0.22;
      sparkStar(ctx, 6 + Math.cos(ang) * (43 * rk + (i % 2) * 4), -56 + Math.sin(ang) * (43 * rk + (i % 2) * 4), 2.0 + (i % 2) * 0.9, fx.core, a, i * 0.8 + t * 2.2);
    }
  } else if (step === 2) {
    drawSlashArc(ctx, 9, -58, 40 * rk, -0.72, -0.12, 4.6, fx.c2, fx.core, a * 0.9, fx.c2);
    drawSlashArc(ctx, 9, -58, 40 * rk, 0.14, 0.66, 4.6, fx.c1, fx.core, a * 0.9, fx.c1);
    drawImpactBurst(ctx, 43, -60, 15.5 * (0.55 + 0.45 * pop), a, fx, -0.08 + t * 0.4);
    for (let i = 0; i < 4; i++) {
      const ang = -1.0 + i * 0.55;
      sparkStar(ctx, 43 + Math.cos(ang) * 25, -60 + Math.sin(ang) * 25, 2.2 + (i % 2), fx.core, a, i + t * 2);
    }
  } else {
    // spin flurry
    const cx = p.px, cy = p.py - 16;
    const rot = p.spin * 1.15 + t * 1.5;
    const radii = [41, 48, 36, 45, 52];
    const cols = [fx.c1, fx.c2, fx.c2, fx.c1, fx.c1];
    const widths = [6.2, 5.4, 5.4, 6.0, 4.6];
    for (let k = 0; k < 5; k++) {
      const a0 = rot + k * TAU / 5, a1 = a0 + 1.95;
      drawSlashArc(ctx, cx, cy, radii[k] * rk, a0, a1, widths[k], cols[k], fx.core, a * (k === 4 ? 0.75 : 0.96), cols[k]);
    }
    for (let k = 0; k < 5; k++) {
      const ang = rot + k * TAU / 5 + 2.1;
      sparkStar(ctx, cx + Math.cos(ang) * 49, cy + Math.sin(ang) * 49, 2.6, fx.core, a, t * 3 + k);
    }
  }
}

/* ------------------------- KENARI ATTACK FX ------------------------- */
function kenariBowTopWorld(rig) {
  const p = rig.pose;
  const r = rotatePt(-1.0, -48.2, p.wrot);
  return { x: rig.armF.end.x + r.x, y: rig.armF.end.y + r.y };
}

function drawKenariFX(ctx, rig, info) {
  const at = info.attackT, kind = info.attackKind, step = info.attackStep;
  const fx = FX.kenari, a = fxAlpha(at);
  if (a <= 0.01) return;
  const pop = easeOut(clamp((at - 0.3) / 0.16, 0, 1));
  const rk = 0.86 + 0.14 * pop;
  const t = info.time, p = info.pose;
  if (kind === 'switch') { drawSwitchFX(ctx, rig, info, fx, a, pop); return; }
  if (kind === 'heavy') {
    const su = easeOut(clamp((at - 0.3) / 0.3, 0, 1));
    const base = rig.armF.end;
    ctx.save();
    ctx.globalAlpha *= a;
    softGlow(ctx, base.x - 2, base.y - 2, 24, '#ffb238', 0.7);
    ctx.restore();
    // fan sweep arcs
    drawSlashArc(ctx, base.x - 3, base.y, 31 * rk, -1.28, -0.28, 4.8, fx.c1, fx.core, a * 0.75, fx.c1);
    drawSlashArc(ctx, base.x - 3, base.y, 25 * rk, -0.9, 0.18, 4.0, fx.c2, fx.core, a * 0.7, fx.c2);
    const angles = [-1.02, -0.76, -0.50, -0.24, 0.06];
    const lens = [30, 35, 32, 35, 30];
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.translate(base.x + i * 0.6, base.y - 1 - i * 0.35);
      ctx.rotate(angles[i]);
      const dist = 5 + su * 21;
      drawFireArrowShape(ctx, dist, dist + lens[i] * (0.82 + 0.18 * pop), 0, a, i === 2);
      ctx.restore();
    }
    return;
  }
  if (step === 0) {
    // kris slash
    drawSlashArc(ctx, 10, -62, 41 * rk, -0.85, 0.30, 5.6, fx.c2, fx.core, a, fx.c2);
    drawSlashArc(ctx, 10, -62, 36 * rk, -0.73, 0.22, 5.0, fx.c1, fx.core, a, fx.c1);
    drawSlashArc(ctx, 10, -62, 31 * rk, -0.58, 0.05, 3.6, fx.c2, fx.core, a * 0.9, fx.c2);
    for (let i = 0; i < 4; i++) {
      const ang = -0.7 + i * 0.25;
      sparkStar(ctx, 10 + Math.cos(ang) * (40 * rk + (i % 2) * 3), -62 + Math.sin(ang) * (40 * rk + (i % 2) * 3), 2.1 + (i % 2) * 0.8, i % 2 ? fx.core : fx.c2, a, i * 0.7 + t * 2.5);
    }
  } else if (step === 1) {
    // bow bash impact + spinning kick trail
    const top = kenariBowTopWorld(rig);
    drawImpactBurst(ctx, clamp(top.x, 40, 53), top.y + 1, 13.5 * (0.55 + 0.45 * pop), a, fx, 0.25 + t * 0.4);
    drawSlashArc(ctx, p.px + 1, p.py - 5, 35 * rk, 0.52, -0.88, 5.6, fx.c1, fx.core, a * 0.95, fx.c1);
    drawSlashArc(ctx, p.px + 1, p.py - 5, 30 * rk, 0.42, -0.78, 4.4, fx.c2, fx.core, a * 0.9, fx.c2);
    for (let i = 0; i < 3; i++) {
      const ang = 0.34 - i * 0.34;
      sparkStar(ctx, p.px + 1 + Math.cos(ang) * 37, p.py - 5 + Math.sin(ang) * 37, 2.3, fx.core, a, t * 2 + i);
    }
  } else if (step === 2) {
    // flaming arrow shot
    const su = easeOut(clamp((at - 0.3) / 0.28, 0, 1));
    const tail = lerp(8, 15, su), tip = tail + 44, y = lerp(-74.5, -77, su);
    // trailing flame streaks
    ctx.save(); ctx.globalAlpha *= a; ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const oy = (k - 1) * 4.2;
      ctx.beginPath();
      ctx.moveTo(tail - 19 - k * 3, y + oy + 2.0);
      ctx.quadraticCurveTo(tail - 9, y + oy * 0.6 - 2.6, tail + 1, y + oy * 0.35);
      ctx.strokeStyle = k === 1 ? hexA(fx.core, 0.85) : hexA(k === 0 ? fx.c2 : fx.c1, 0.72);
      ctx.lineWidth = k === 1 ? 2.4 : 2.0; ctx.stroke();
    }
    ctx.restore();
    drawFireArrowShape(ctx, tail, tip, y, a, false);
    if (su < 0.55) {
      drawSlashArc(ctx, 27, -74, 17, -0.7, 0.65, 3.6, fx.c2, fx.core, a * (1 - su * 1.5), fx.c2);
    }
    for (let i = 0; i < 3; i++) {
      sparkStar(ctx, tail - 8 - i * 7, y - 8 + i * 8 + Math.sin(t * 6 + i) * 1.5, 2.0, fx.c2, a * 0.85, t * 2 + i);
    }
  } else {
    // big sun-arrow
    const su = easeOut(clamp((at - 0.3) / 0.27, 0, 1));
    const tail = lerp(0, 12, su), tip = tail + 50, y = lerp(-80.5, -83.5, su);
    const hx = tip - 7, hy = y;
    ctx.save(); ctx.globalAlpha *= a;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; softGlow(ctx, hx, hy, 30, '#ffb238', 0.9); ctx.restore();
    ctx.restore();
    // phoenix wings / sun arcs around the arrowhead
    drawSlashArc(ctx, hx - 6, hy, 21, -2.45, -0.52, 5.6, fx.c1, fx.core, a * 0.95, fx.c1);
    drawSlashArc(ctx, hx - 6, hy, 21, 0.52, 2.45, 5.6, fx.c1, fx.core, a * 0.95, fx.c1);
    drawSlashArc(ctx, hx - 12, hy, 35, -0.78, 0.78, 5.2, fx.c2, fx.core, a * 0.9, fx.c2);
    // trailing plume
    ctx.save(); ctx.globalAlpha *= a; ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      const oy = (k - 1.5) * 4.6;
      ctx.beginPath();
      ctx.moveTo(tail - 24 - Math.abs(k - 1.5) * 4, y + oy + 4);
      ctx.quadraticCurveTo(tail - 12, y + oy * 0.5 - 3.5, tail + 3, y + oy * 0.3);
      ctx.strokeStyle = hexA(k === 1 || k === 2 ? fx.c2 : fx.c1, 0.8);
      ctx.lineWidth = 2.6; ctx.stroke();
    }
    ctx.restore();
    drawFireArrowShape(ctx, tail, tip, y, a, true);
    // sun particles
    for (let i = 0; i < 5; i++) {
      const ang = t * 1.6 + i * TAU / 5;
      const rr = 35 + (i % 2) * 6;
      sparkStar(ctx, hx + Math.cos(ang) * rr * 0.8, hy + Math.sin(ang) * rr * 0.8, 2.6 + (i % 2) * 0.8, i % 2 ? fx.core : fx.c2, a, ang);
    }
  }
}

/* ------------------------- BARUNA ATTACK FX ------------------------- */
function tridentTipWorld(rig) {
  const p = rig.pose, hand = rig.armF.end, k = B_TRIDENT_LEN - p.grip;
  return { x: hand.x + k * Math.sin(p.wrot), y: hand.y - k * Math.cos(p.wrot) };
}

function drawTidalSlam(ctx, ix, iy, alpha, pop, time, fx) {
  if (alpha <= 0.01) return;
  const s = 0.5 + 0.5 * easeOut(pop);
  ctx.save();
  ctx.globalAlpha *= clamp(alpha, 0, 1);
  // glow
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  softGlow(ctx, ix - 4, iy - 22, 44 * s, fx.glow, 0.7);
  ctx.restore();
  // ground shock ripples
  ctx.save();
  ctx.translate(ix - 2, iy + 1); ctx.scale(1, 0.28);
  drawSlashArc(ctx, 0, 0, 32 * (0.7 + 0.5 * pop), -2.85, -0.25, 5.2, fx.c2, fx.core, 0.9, fx.c2);
  drawSlashArc(ctx, 0, 0, 32 * (0.7 + 0.5 * pop), 0.3, 2.85, 5.2, fx.c1, fx.core, 0.85, fx.c1);
  drawSlashArc(ctx, 0, 0, 20 * (0.7 + 0.5 * pop), 0.1, 3.1, 3.6, fx.c2, fx.core, 0.7, fx.c2);
  ctx.restore();
  // main curling wave
  ctx.save();
  ctx.translate(ix - 4, iy);
  ctx.scale(s, s);
  const waveBack = () => {
    ctx.beginPath();
    ctx.moveTo(-23, 0);
    ctx.bezierCurveTo(-17, -18, -6, -36, 8, -44);
    ctx.bezierCurveTo(18, -49.5, 27, -44, 24.5, -33);
    ctx.bezierCurveTo(19.5, -40, 11, -34.5, 8.2, -23);
    ctx.bezierCurveTo(6.2, -13, 11, -5.5, 18, 0);
    ctx.closePath();
  };
  waveBack(); fs(ctx, hexA(fx.c1, 0.92), 2.6, '#0c3b72');
  // inner cyan body
  const inner = () => {
    ctx.beginPath();
    ctx.moveTo(-16, -1);
    ctx.bezierCurveTo(-10, -17, -1, -31, 10, -38);
    ctx.bezierCurveTo(18, -42.5, 24, -38, 22.5, -30.5);
    ctx.bezierCurveTo(18, -35, 11.5, -30, 8.5, -20);
    ctx.bezierCurveTo(6.8, -12, 10, -5, 14.5, -1);
    ctx.closePath();
  };
  inner(); fs(ctx, hexA(fx.c2, 0.9), 2.0, '#0b6797');
  // crashing foam lip
  ctx.beginPath();
  ctx.moveTo(7.0, -38.5);
  ctx.bezierCurveTo(13.5, -46.5, 25.5, -45.5, 27.5, -34.5);
  ctx.bezierCurveTo(29.2, -25.5, 23.5, -17, 15.5, -13.2);
  ctx.bezierCurveTo(21.0, -20.5, 19.2, -29.8, 11.8, -31.8);
  ctx.bezierCurveTo(9.2, -32.5, 7.4, -35.2, 7.0, -38.5);
  ctx.closePath(); fs(ctx, hexA(fx.core, 0.96), 2.0, '#0b6797');
  // flow streaks
  ctx.save(); waveBack(); ctx.clip();
  ctx.lineCap = 'round';
  ctx.strokeStyle = hexA(fx.core, 0.85); ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(-13, -5); ctx.bezierCurveTo(-8, -19, 0, -31, 9, -36); ctx.stroke();
  ctx.strokeStyle = hexA(fx.glow, 0.8); ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-4, -5); ctx.bezierCurveTo(-1, -16, 5, -26, 12, -31); ctx.stroke();
  ctx.restore();
  // foam beads
  const foam = [[9.5, -39.5, 2.6], [14.5, -43.2, 2.9], [20.2, -43.0, 2.5], [24.8, -39.6, 2.8], [25.6, -34.2, 2.2], [10.8, -35.6, 1.9]];
  for (const [bx, by, br] of foam) disc(ctx, bx, by, br, fx.core, 1.7, '#0b6797');
  // crackling lightning from the crest
  const bolt = (pts, lw) => {
    ctx.save();
    ctx.beginPath(); pts.forEach(([bx, by], i) => i ? ctx.lineTo(bx, by) : ctx.moveTo(bx, by));
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = hexA(fx.glow, 0.4); ctx.lineWidth = lw * 3.2; ctx.stroke();
    ctx.strokeStyle = fx.c2; ctx.lineWidth = lw; ctx.stroke();
    ctx.strokeStyle = fx.core; ctx.lineWidth = lw * 0.42; ctx.stroke();
    ctx.restore();
  };
  bolt([[18, -45], [23, -53], [18, -55.5], [26, -65]], 2.6);
  bolt([[-6, -35], [-2, -43], [-7, -44.5], [-1, -52]], 2.2);
  // flying droplets
  for (const [dx, dy, dr] of [[32, -44, 2.2], [37, -34, 1.6], [30, -24, 1.8], [36, -15, 1.3], [-2, -47, 1.6], [-8, -42, 1.2]]) {
    const wob = Math.sin(time * 5 + dx) * 1.2;
    disc(ctx, dx + wob, dy - 3 + Math.cos(time * 4 + dy) * 1.2, dr, fx.core, 1.6, '#0b6797');
  }
  ctx.restore();
  // jagged impact flash at the wave foot
  ctx.save();
  ctx.translate(ix - 2, iy - 2); ctx.rotate(0.18 + time * 0.4);
  drawImpactBurst(ctx, 0, 0, 12 * s, 0.95, fx, 0);
  ctx.restore();
  ctx.restore();
}

function drawBarunaFX(ctx, rig, info) {
  const at = info.attackT, kind = info.attackKind, step = info.attackStep;
  const fx = FX.baruna, a = fxAlpha(at);
  if (a <= 0.01) return;
  const pop = easeOut(clamp((at - 0.3) / 0.16, 0, 1));
  const rk = 0.86 + 0.14 * pop;
  const t = info.time, p = info.pose;
  if (kind === 'switch') { drawSwitchFX(ctx, rig, info, fx, a, pop); return; }
  if (kind === 'heavy') {
    const tip = tridentTipWorld(rig);
    const ix = clamp(tip.x - 2, 40, 48);
    drawTidalSlam(ctx, ix, 1, a, pop, t, fx);
    return;
  }
  const hand = rig.armF.end;
  if (step === 0) {
    // trident thrust: cyan beam + shock rings at tip
    const tip = tridentTipWorld(rig);
    const w = p.wrot;
    const dx = Math.sin(w), dy = -Math.cos(w);
    const sx = hand.x + dx * 8, sy = hand.y + dy * 8;
    const ex = tip.x + dx * 3, ey = tip.y + dy * 3;
    // glow beam
    ctx.save(); ctx.globalAlpha *= a; ctx.lineCap = 'round';
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = hexA(fx.glow, 0.28); ctx.lineWidth = 24; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = hexA('#ffffff', 0.22); ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = fx.c1; ctx.lineWidth = 9.5; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = fx.c2; ctx.lineWidth = 5.8; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = fx.core; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    // twin water streamlines beside the beam
    const nx = -dy, ny = dx;
    for (const off of [-7.5, 7.5]) {
      ctx.beginPath();
      ctx.moveTo(sx + nx * off + dx * 10, sy + ny * off + dy * 10);
      ctx.quadraticCurveTo(lerp(sx, ex, 0.55) + nx * off * 1.4, lerp(sy, ey, 0.55) + ny * off * 1.4, ex - dx * 6 + nx * off * 0.3, ey - dy * 6 + ny * off * 0.3);
      ctx.strokeStyle = off < 0 ? fx.c2 : fx.c1; ctx.lineWidth = 2.2; ctx.stroke();
    }
    ctx.restore();
    // tip burst + rings
    drawImpactBurst(ctx, ex, ey, 11.5 * (0.55 + 0.45 * pop), a, fx, 0.35 + t * 0.4);
    for (let i = 0; i < 4; i++) {
      const ang = w + Math.PI * 0.5 + i * 1.55;
      drawSlashArc(ctx, ex - Math.cos(ang) * 5, ey - Math.sin(ang) * 5, 11 + i * 2.4, ang - 0.7, ang + 0.7, 3.0, i % 2 ? fx.c2 : fx.c1, fx.core, a * 0.9, fx.c1);
    }
    // water speed streaks behind
    for (const [dy2, len] of [[-24, 22], [-42, 28], [-60, 20]]) {
      const x0 = p.px - 14;
      streak(ctx, x0, dy2, x0 - len, dy2, 2.6, fx.c2, a * 0.55, fx.c2);
    }
    for (let i = 0; i < 3; i++) {
      const ang = -0.6 + i * 0.5;
      disc(ctx, ex + Math.cos(ang) * (20 + i * 3), ey + Math.sin(ang) * (20 + i * 3) + 4, 1.7, fx.core, 1.4, '#0b6797');
    }
  } else if (step === 1) {
    // wide sweep
    drawSlashArc(ctx, 8, -58, 50 * rk, -1.34, 0.62, 7.2, fx.c1, fx.core, a, fx.c1);
    drawSlashArc(ctx, 8, -58, 44 * rk, -1.20, 0.50, 5.8, fx.c2, fx.core, a, fx.c2);
    drawSlashArc(ctx, 8, -58, 38 * rk, -1.02, 0.34, 4.4, fx.c2, fx.core, a * 0.95, fx.c2);
    drawSlashArc(ctx, 8, -58, 30 * rk, -0.78, 0.16, 3.2, fx.c1, fx.core, a * 0.85, fx.c1);
    for (let i = 0; i < 6; i++) {
      const ang = -1.22 + i * 0.32;
      const rr = 46 * rk + (i % 3) * 3;
      const px = 8 + Math.cos(ang) * rr, py = -58 + Math.sin(ang) * rr;
      if (i % 2 === 0) sparkStar(ctx, px, py, 2.3 + (i % 3) * 0.8, fx.core, a, ang + t * 2);
      else disc(ctx, px, py, 1.8, fx.c2, 1.4, '#0b6797');
    }
  } else if (step === 2) {
    // uppercut rising crescent
    drawSlashArc(ctx, 8, -52, 47 * rk, 1.02, -1.22, 7.2, fx.c1, fx.core, a, fx.c1, clamp((at - 0.3) / 0.22, 0, 1));
    drawSlashArc(ctx, 8, -52, 42 * rk, 0.94, -1.12, 5.8, fx.c2, fx.core, a, fx.c2, clamp((at - 0.3) / 0.22, 0, 1));
    drawSlashArc(ctx, 8, -52, 36 * rk, 0.80, -0.98, 3.8, fx.c2, fx.core, a * 0.9, fx.c2, clamp((at - 0.3) / 0.22, 0, 1));
    // lightning crackle near the top
    ctx.save(); ctx.globalAlpha *= a; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const boltPts = [[26, -84], [33, -96], [26, -100], [34, -113]];
    ctx.beginPath(); boltPts.forEach(([bx, by], i) => i ? ctx.lineTo(bx, by) : ctx.moveTo(bx, by));
    ctx.strokeStyle = hexA(fx.glow, 0.35); ctx.lineWidth = 8; ctx.stroke();
    ctx.strokeStyle = fx.c2; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.strokeStyle = fx.core; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.restore();
    for (const [dx, dy, dr] of [[38, -20, 2.0], [43, -9, 1.6], [31, -4, 1.5], [17, -5, 1.4], [12, -19, 1.5]]) {
      disc(ctx, dx, dy + Math.sin(t * 5 + dx) * 1.2, dr, fx.c2, 1.5, '#0b6797');
    }
  } else {
    // tidal whirl
    const cx = p.px, cy = p.py - 14;
    const rot = p.spin * 1.1 + t * 2.2;
    const radii = [39, 46, 53, 59, 35];
    const cols = [fx.c1, fx.c2, fx.c1, fx.c2, fx.c2];
    const widths = [6.8, 5.8, 6.2, 4.8, 5.2];
    for (let k = 0; k < 5; k++) {
      const a0 = rot + k * TAU / 5, a1 = a0 + 2.0;
      drawSlashArc(ctx, cx, cy, radii[k] * rk, a0, a1, widths[k], cols[k], fx.core, a * (k === 4 ? 0.8 : 0.92), cols[k]);
    }
    // lightning arcs
    ctx.save(); ctx.globalAlpha *= a; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (let k = 0; k < 2; k++) {
      const baseA = rot + k * Math.PI + 0.4;
      const pts = [];
      for (let j = 0; j < 4; j++) {
        const rr = 34 + j * 9 + (j % 2) * 3;
        const ang = baseA + Math.sin(j * 2.1 + k) * 0.14;
        pts.push([cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr]);
      }
      ctx.beginPath(); pts.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
      ctx.strokeStyle = hexA(fx.glow, 0.32); ctx.lineWidth = 7; ctx.stroke();
      ctx.strokeStyle = fx.c2; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.strokeStyle = fx.core; ctx.lineWidth = 1.0; ctx.stroke();
    }
    ctx.restore();
    for (let k = 0; k < 6; k++) {
      const ang = rot * 1.3 + k * TAU / 6;
      const rr = 43 + (k % 2) * 9;
      disc(ctx, cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr * 0.9, 1.8 + (k % 2) * 0.5, fx.c2, 1.5, '#0b6797');
    }
    drawGroundRing(ctx, p.px, 0, 26 + pop * 10, fx, a * 0.6);
  }
}

function drawAttackFX(ctx, id, rig, info, opts) {
  if (id === 'lodaya') drawLodayaFX(ctx, rig, info);
  else if (id === 'kenari') drawKenariFX(ctx, rig, info);
  else drawBarunaFX(ctx, rig, info);
}

/* ------------------------- AURAS / ULT / MISC FX ------------------------- */
function flameTongue(ctx, x, y, h, w, color, alpha, phase, time) {
  const sway = Math.sin(time * 5.0 + phase) * w * 0.9;
  const sway2 = Math.sin(time * 4.1 + phase * 1.7) * w * 0.55;
  ctx.save();
  ctx.globalAlpha *= clamp(alpha, 0, 1);
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.bezierCurveTo(x - w * 1.5, y - h * 0.34, x - w * 0.3 + sway * 0.4, y - h * 0.68, x + sway, y - h);
  ctx.bezierCurveTo(x + w * 0.5 + sway * 0.5, y - h * 0.66, x + w * 1.45, y - h * 0.3, x + w, y);
  ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  ctx.restore();
}

function auraBolt(ctx, pts, lw, c1, core, alpha) {
  ctx.save();
  ctx.globalAlpha *= clamp(alpha, 0, 1);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = hexA(c1, 0.35); ctx.lineWidth = lw * 3.2; ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = c1; ctx.lineWidth = lw; ctx.stroke();
  ctx.strokeStyle = core; ctx.lineWidth = lw * 0.42; ctx.stroke();
  ctx.restore();
}

function drawAuraBack(ctx, id, rig, info, time, strength) {
  const s = clamp(strength, 0.2, 1.6);
  const col = HERO_COLORS[id];
  const cx = rig.P.x, cy = rig.P.y - 10;
  const pulse = 0.86 + 0.14 * Math.sin(time * 4.2);
  ctx.save();
  if (s < 0.999) ctx.globalAlpha *= clamp(0.5 + 0.5 * s, 0.35, 1);
  // common radial back-glow
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  softGlow(ctx, cx, cy, (66 + 4 * Math.sin(time * 4.2)) * clamp(s, 0.5, 1.25), col.glow, 0.55 * Math.min(1.3, s));
  ctx.restore();

  if (id === 'lodaya') {
    // roaring flame aura behind the tiger
    const flames = [
      [-31, 54, 9, 0.2], [-21, 74, 11, 1.15], [-9, 90, 13, 2.2],
      [5, 84, 12, 3.25], [18, 73, 11, 4.25], [30, 53, 8.5, 5.3],
    ];
    const passes = [
      [1.0, 1.0, 1.0, '#ff4430', 0.66, 1.0],
      [0.72, 0.80, 0.62, '#ffb238', 0.82, 1.0],
      [0.44, 0.62, 0.36, '#ffe9a8', 0.78, 0.98],
    ];
    for (const [pk, hk, wk, colr, al, xk] of passes) {
      for (let i = 0; i < flames.length; i++) {
        const [dx, h, w, ph] = flames[i];
        const hh = h * hk * (0.92 + 0.08 * Math.sin(time * 6 + ph + pk));
        flameTongue(ctx, rig.P.x + dx * (0.35 + 0.65 * xk), 1.5, hh, w * wk,
          colr, al, ph + (1 - pk) * 1.4, time);
      }
    }
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const baseA = ctx.globalAlpha;
    for (let i = 0; i < 9; i++) {
      const ph = time * 2.8 + i * 1.7;
      const ex = rig.P.x + Math.sin(i * 2.3 + time * 1.2) * 28;
      const ey = 2 - ((time * 26 + i * 13) % 92);
      const ea = clamp(1 - (-ey) / 96, 0.15, 1) * (0.5 + 0.5 * Math.sin(ph));
      ctx.globalAlpha = clamp(baseA * ea * 0.9, 0, 1);
      ctx.fillStyle = i % 2 ? '#ffd166' : '#ff8a3d';
      ctx.beginPath(); ctx.arc(ex, ey, 1.3 + (i % 3) * 0.5, 0, TAU); ctx.fill();
    }
    ctx.restore();
  } else if (id === 'kenari') {
    // radiant sun halo behind the sun goddess
    const hx = rig.head.x - 1.0, hy = rig.head.y + 8.0;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    softGlow(ctx, hx, hy, 64 * pulse, '#ffb238', 0.82);
    ctx.restore();
    ctx.save();
    ctx.translate(hx, hy); ctx.rotate(time * 0.32);
    const n = 14;
    for (let i = 0; i < n; i++) {
      const ang = i * TAU / n;
      const long = i % 2 === 0;
      const r0 = 25, r1 = long ? 52 + 2.5 * Math.sin(time * 5 + i) : 40 + 1.5 * Math.sin(time * 4 + i * 1.3);
      const hw = long ? 5.2 : 3.6;
      ctx.save(); ctx.rotate(ang);
      ctx.beginPath(); ctx.moveTo(r0, -hw); ctx.lineTo(r1, 0); ctx.lineTo(r0, hw); ctx.closePath();
      ctx.fillStyle = long ? hexA('#ffd166', 0.62) : hexA('#ff9f1c', 0.55); ctx.fill();
      ctx.restore();
    }
    // sun disc
    const grd = ctx.createRadialGradient(0, 0, 4, 0, 0, 29);
    grd.addColorStop(0, hexA('#fff3c4', 0.85)); grd.addColorStop(0.55, hexA('#ffd166', 0.55)); grd.addColorStop(1, hexA('#ff7a1f', 0.0));
    ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(0, 0, 29, 0, TAU); ctx.fill();
    ctx.strokeStyle = hexA('#ffe08a', 0.85); ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(0, 0, 24.5, 0, TAU); ctx.stroke();
    ctx.restore();
    // rotating halo arcs
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawSlashArc(ctx, hx, hy, 33, time * 0.7, time * 0.7 + 1.9, 3.6, '#ffd166', '#fff8dc', 0.7, '#ffb238');
    drawSlashArc(ctx, hx, hy, 33, time * 0.7 + Math.PI, time * 0.7 + Math.PI + 1.9, 3.6, '#ff9f1c', '#fff8dc', 0.65, '#ffb238');
    ctx.restore();
  } else {
    // oceanic vortex rings + storm bolts behind the sea lord
    const ox = rig.P.x, oy = rig.P.y - 16;
    ctx.save();
    ctx.translate(ox, oy); ctx.rotate(-0.10);
    const rings = [[49, 14, 0.0], [43, 31, 1.4], [38, -10, 2.6]];
    for (let k = 0; k < rings.length; k++) {
      const [rx, dy, ph] = rings[k];
      ctx.save();
      ctx.translate(0, dy); ctx.scale(1, 0.30);
      const a0 = time * (0.7 + k * 0.15) + ph;
      ctx.lineCap = 'round';
      for (const [b0, span, colr, lw] of [[a0, 2.3, fx('baruna').c2, 12], [a0 + 3.25, 1.9, fx('baruna').c1, 10], [a0 + 1.8, 1.0, '#ffffff', 4.5]]) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.beginPath(); ctx.arc(0, 0, rx, b0, b0 + span);
        ctx.strokeStyle = hexA(fx('baruna').glow, 0.25); ctx.lineWidth = lw * 2.2; ctx.stroke();
        ctx.restore();
        ctx.beginPath(); ctx.arc(0, 0, rx, b0, b0 + span);
        ctx.strokeStyle = colr; ctx.lineWidth = lw; ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
    // lightning arcs behind
    auraBolt(ctx, [[rig.P.x - 38, -86], [rig.P.x - 25, -68], [rig.P.x - 33, -64], [rig.P.x - 19, -42]], 2.5, fx('baruna').c2, fx('baruna').core, 0.85 * pulse);
    auraBolt(ctx, [[rig.P.x + 38, -92], [rig.P.x + 28, -74], [rig.P.x + 36, -69], [rig.P.x + 24, -50]], 2.0, fx('baruna').c2, fx('baruna').core, 0.75 * pulse);
    // rising bubbles
    for (let i = 0; i < 7; i++) {
      const bx = rig.P.x + Math.sin(i * 2.1 + time * 1.1) * 34;
      const by = 2 - ((time * 20 + i * 17) % 96);
      const br = 1.4 + (i % 3) * 0.6;
      disc(ctx, bx, by, br, hexA('#7ff3ff', 0.22), 1.4, hexA('#7ff3ff', 0.8));
    }
  }
  ctx.restore();
}

function fx(id) { return FX[id]; }

function drawUltFX(ctx, id, rig, info, time, strength = 1) {
  const fx0 = FX[id];
  const p = rig.pose;
  const s = clamp(strength, 0.2, 1.6);
  const pulse = 0.75 + 0.25 * Math.sin(time * 6.0);
  ctx.save();
  if (s < 0.999) ctx.globalAlpha *= clamp(0.45 + 0.55 * s, 0.3, 1);
  if (id === 'lodaya') {
    for (const [arm, sign] of [[rig.armF, 1], [rig.armB, -1]]) {
      const ang = Math.atan2(arm.end.y - arm.joint.y, arm.end.x - arm.joint.x);
      for (let k = 0; k < 3; k++) {
        const ca = ang + (k - 1) * 0.34;
        const cx0 = arm.end.x + Math.cos(ang) * 14, cy0 = arm.end.y + Math.sin(ang) * 14;
        drawSlashArc(ctx, cx0 - Math.cos(ca) * 18, cy0 - Math.sin(ca) * 18, 18, ca - 0.36, ca + 0.36, 3.4, k === 1 ? fx0.c2 : '#ffd166', fx0.core, 0.82 * pulse, '#ffb238');
      }
    }
    for (let i = 0; i < 8; i++) {
      const ang = time * 1.6 + i * TAU / 8;
      const rr = 34 + (i % 3) * 9 + Math.sin(time * 3 + i) * 3;
      const px = p.px + Math.cos(ang) * rr, py = p.py - 20 + Math.sin(ang) * rr * 0.8;
      sparkStar(ctx, px, py, 2.2 + (i % 2) * 1.1, i % 2 ? '#fff7df' : '#ffd166', 0.8 * pulse, ang);
    }
    // heat arcs rising around the hero
    drawSlashArc(ctx, p.px, p.py - 34, 40, time * 1.3, time * 1.3 + 1.5, 4.2, fx0.c1, fx0.core, 0.58, fx0.c1);
    drawSlashArc(ctx, p.px, p.py - 34, 45, time * 1.3 + Math.PI, time * 1.3 + Math.PI + 1.4, 3.8, fx0.c2, fx0.core, 0.55, fx0.c2);
  } else if (id === 'kenari') {
    const grip = rig.armF.end;
    const nock = bowNockLocal(p.draw);
    const tipL = rotatePt(nock.x + 50, 0, p.wrot);
    const tip = { x: grip.x + tipL.x, y: grip.y + tipL.y };
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    softGlow(ctx, tip.x - 3, tip.y + 3, 18 * pulse, '#ffb238', 0.95);
    ctx.restore();
    drawSlashArc(ctx, tip.x - 4, tip.y + 4, 13, -2.4, -0.55, 3.6, fx0.c2, fx0.core, 0.85 * pulse, fx0.c2);
    drawSlashArc(ctx, tip.x - 4, tip.y + 4, 13, 0.55, 2.4, 3.6, fx0.c1, fx0.core, 0.8 * pulse, fx0.c1);
    for (let i = 0; i < 7; i++) {
      const ang = time * 1.5 + i * TAU / 7;
      const rr = 26 + (i % 3) * 9 + Math.sin(time * 3.2 + i) * 2.5;
      const px = p.px + Math.cos(ang) * rr, py = p.py - 24 + Math.sin(ang) * rr * 0.82;
      sparkStar(ctx, px, py, 2.1 + (i % 2) * 1.0, i % 2 ? '#fff8dc' : '#ffd166', 0.82 * pulse, ang);
    }
  } else {
    const orb = { x: rig.armB.end.x - 5, y: rig.armB.end.y - 5 };
    orb.x += Math.sin(time * 2.8) * 1.5; orb.y += Math.cos(time * 3.1) * 1.5;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    softGlow(ctx, orb.x, orb.y, 16 * pulse, fx0.glow, 0.95);
    ctx.restore();
    // swirling water orb in the free hand
    disc(ctx, orb.x, orb.y, 5.6 + Math.sin(time * 5) * 0.7, hexA(fx0.c1, 0.92), 2.1, '#0c3b72');
    disc(ctx, orb.x - 1.3, orb.y - 1.5, 2.2, hexA(fx0.core, 0.95));
    ctx.save(); ctx.translate(orb.x, orb.y); ctx.rotate(time * 2.6);
    drawSlashArc(ctx, 0, 0, 10.5, 0.1, 2.7, 3.0, fx0.c2, fx0.core, 0.9, fx0.c2);
    drawSlashArc(ctx, 0, 0, 10.5, 3.2, 5.8, 3.0, fx0.c2, fx0.core, 0.9, fx0.c2);
    ctx.restore();
    for (let i = 0; i < 7; i++) {
      const ang = time * 1.4 + i * TAU / 7;
      const rr = 32 + (i % 3) * 9 + Math.sin(time * 3 + i) * 2.5;
      const px = p.px + Math.cos(ang) * rr, py = p.py - 24 + Math.sin(ang) * rr * 0.78;
      sparkStar(ctx, px, py, 2.0 + (i % 2) * 0.9, i % 2 ? fx0.core : fx0.c2, 0.82 * pulse, ang);
    }
    for (let k = 0; k < 2; k++) {
      const ang = time * 1.7 + k * Math.PI + 0.5;
      auraBolt(ctx, [[p.px + Math.cos(ang) * 34, p.py - 25 + Math.sin(ang) * 22], [p.px + Math.cos(ang + 0.25) * 44, p.py - 25 + Math.sin(ang + 0.25) * 27], [p.px + Math.cos(ang + 0.05) * 47, p.py - 25 + Math.sin(ang + 0.05) * 30], [p.px + Math.cos(ang + 0.28) * 56, p.py - 25 + Math.sin(ang + 0.28) * 35]], 2.0, fx0.c2, fx0.core, 0.75 * pulse);
    }
  }
  ctx.restore();
}

function drawSpeedLines(ctx, id, info, time, alpha = 1) {
  const fx0 = FX[id];
  const lines = [[-14, -12, 16], [-25, -26, 26], [-13, -41, 22], [-29, -55, 30], [-19, -69, 24], [-31, -83, 26], [-20, -96, 17]];
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineCap = 'round';
  for (let i = 0; i < lines.length; i++) {
    const [x, y, len] = lines[i];
    const jit = Math.sin(time * 36 + i * 1.7) * 2.6;
    const x0 = x + jit, x1 = x0 - len * (0.86 + 0.14 * Math.sin(time * 20 + i * 2.1));
    streak(ctx, x0, y, x1, y, 2.6, i % 2 ? fx0.c2 : fx0.c1, 0.6, fx0.glow);
    streak(ctx, x0 - 1.5, y, lerp(x0, x1, 0.55), y, 1.25, fx0.core, 0.92);
  }
  // ground-level racing lines
  for (let i = 0; i < 3; i++) {
    const y = -3 - i * 3.2;
    const x0 = -24 - i * 5 + Math.sin(time * 30 + i) * 2;
    streak(ctx, x0, y, x0 - 22 - i * 4, y, 2.0, fx0.glow, 0.55 * (1 - i * 0.2));
  }
  ctx.restore();
}

function drawSpawnFX(ctx, id, rig, info) {
  const t = clamp(info.t, 0, 1);
  const a = clamp(1 - t, 0, 1);
  if (a <= 0.01 && t >= 1) return;
  const fx0 = FX[id], p = rig.pose;
  const ringA = clamp((t + 0.12) / 0.25, 0, 1) * clamp(1 - (t - 0.35) / 0.6, 0, 1);
  drawGroundRing(ctx, p.px, 0, 14 + 28 * easeOut(t), fx0, ringA * 0.95);
  // comic dust puffs
  ctx.save();
  ctx.globalAlpha *= clamp(a * 0.85, 0, 1);
  for (let i = 0; i < 4; i++) {
    const sgn = i < 2 ? -1 : 1;
    const dx = sgn * (14 + 10 * (i % 2) + 26 * easeOut(t));
    const r = 4.6 + (i % 2) * 2.0 - 2.0 * t;
    disc(ctx, p.px + dx, 1.2 - (i % 2) * 2.0 - 2.5 * t, Math.max(1.2, r), hexA('#efe3cf', 0.7), 0, null);
    disc(ctx, p.px + dx + sgn * r * 0.8, 0.8 - 2 * t, Math.max(1, r * 0.65), hexA('#efe3cf', 0.55), 0, null);
  }
  ctx.restore();
}

function drawVictoryFX(ctx, id, rig, info) {
  const fx0 = FX[id], time = info.time;
  const px = rig.P.x;
  const pts = [[-25, -96, 3.4, 0.0], [25, -110, 2.7, 1.3], [-32, -64, 2.3, 2.4], [33, -82, 3.0, 3.1], [10, -122, 2.1, 4.2], [-14, -116, 1.8, 5.0], [37, -50, 2.0, 5.8]];
  for (let i = 0; i < pts.length; i++) {
    const [dx, y, r, ph] = pts[i];
    const tw = 0.3 + 0.7 * Math.abs(Math.sin(time * 3.0 + ph));
    sparkStar(ctx, px + dx + Math.sin(time * 1.6 + i) * 1.5, y + Math.cos(time * 1.9 + i) * 1.5, r * (0.7 + 0.3 * tw), i % 2 ? fx0.core : fx0.c2, tw, time * 0.6 + i);
  }
}

function drawDownFX(ctx, id, rig, info) {
  const hd = rig.head, time = info.time;
  for (let i = 0; i < 3; i++) {
    const ang = time * 2.2 + i * TAU / 3;
    const sx = hd.x + Math.cos(ang) * 11.5, sy = hd.y - 9 + Math.sin(ang) * 4.0;
    sparkStar(ctx, sx, sy, 2.6, i % 2 ? '#ffd166' : '#fff4cf', 0.9, ang * 0.7);
  }
}

function drawGroundShadow(ctx, id, rig, info) {
  const p = info.pose;
  const w = id === 'baruna' ? 27 : id === 'lodaya' ? 27 : 21;
  const lift = info.state === 'ult' ? 0.72 : (info.state === 'down' ? 0.9 : 1);
  ctx.save();
  ctx.translate(p.px * 0.85, 0.9);
  ctx.scale(1, 0.30);
  const g = ctx.createRadialGradient(0, 0, 1, 0, 0, w * lift);
  g.addColorStop(0, 'rgba(0,0,0,0.44)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.23)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, w * lift, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawFlashSilhouette(ctx, id, rig, info, alpha) {
  const D = rig.D, p = rig.pose;
  ctx.save();
  ctx.globalAlpha *= clamp(alpha, 0, 1) * 0.8;
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ffffff'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const wl = (a, b, w1, w2) => { limbPath(ctx, a.x, a.y, b.x, b.y, w1, w2, OW); ctx.fill(); };
  // legs
  wl(rig.legB.root, rig.legB.joint, id === 'kenari' ? 8.8 : 11.2, id === 'kenari' ? 7.6 : 9.6);
  wl(rig.legB.joint, rig.legB.end, id === 'kenari' ? 6.8 : 8.6, id === 'kenari' ? 5.8 : 7.4);
  wl(rig.legF.root, rig.legF.joint, id === 'kenari' ? 8.8 : 11.2, id === 'kenari' ? 7.6 : 9.6);
  wl(rig.legF.joint, rig.legF.end, id === 'kenari' ? 6.8 : 8.6, id === 'kenari' ? 5.8 : 7.4);
  // torso
  ctx.save(); ctx.translate(rig.P.x, rig.P.y); ctx.rotate(p.lean);
  if (id === 'lodaya') rrectPath(ctx, -11.6, -27.8, 23.2, 29, 7);
  else if (id === 'kenari') rrectPath(ctx, -7.0, -25.8, 14.4, 27, 6);
  else rrectPath(ctx, -11.6, -29.0, 23.6, 30, 7);
  ctx.fill(); ctx.restore();
  // arms
  const aw = id === 'kenari' ? [7.6, 6.8, 7.0, 6.2] : [10.6, 9.6, 8.8, 8.8];
  wl(rig.armB.root, rig.armB.joint, aw[0], aw[1]); wl(rig.armB.joint, rig.armB.end, aw[2], aw[3]);
  wl(rig.armF.root, rig.armF.joint, aw[0], aw[1]); wl(rig.armF.joint, rig.armF.end, aw[2], aw[3]);
  // head + hair/udeng bulk
  disc(ctx, rig.head.x, rig.head.y - 1.0, D.headR + 2.6, '#ffffff');
  if (id === 'baruna') { ctx.beginPath(); ctx.ellipse(rig.head.x - 1.2, rig.head.y - 4.5, D.headR + 1.5, D.headR + 2.6, rig.head.ang - 0.1, 0, TAU); ctx.fill(); }
  // weapons
  if (id === 'lodaya') {
    for (const arm of [rig.armB, rig.armF]) {
      const ang = Math.atan2(arm.end.y - arm.joint.y, arm.end.x - arm.joint.x);
      ctx.save(); ctx.translate(arm.end.x, arm.end.y); ctx.rotate(ang);
      fillPts(ctx, [[-2, -6.2], [15, -8.2], [22, -7.4], [20, 0], [22, 7.4], [15, 8.2], [-2, 6.2]], '#ffffff', 0);
      ctx.restore();
    }
  } else if (id === 'kenari') {
    const g = rig.armF.end;
    ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(p.wrot);
    ctx.lineWidth = 7.2; ctx.beginPath(); ctx.moveTo(-3, -48.5); ctx.quadraticCurveTo(-10.5, 0, -3, 48.5); ctx.stroke();
    if (p.draw > 0.2) { ctx.lineWidth = 4.2; ctx.beginPath(); const nx = -4 - p.draw * 14; ctx.moveTo(nx, 0); ctx.lineTo(nx + 48, 0); ctx.stroke(); }
    ctx.restore();
    if (info.state === 'attack' && info.attackKind === 'light' && info.attackStep === 0) {
      const ang = Math.atan2(rig.armB.end.y - rig.armB.joint.y, rig.armB.end.x - rig.armB.joint.x);
      ctx.save(); ctx.translate(rig.armB.end.x, rig.armB.end.y); ctx.rotate(ang);
      ctx.lineWidth = 5.2; ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(25, -0.5); ctx.stroke();
      ctx.restore();
    }
  } else {
    const h = rig.armF.end;
    const b = { x: h.x - p.grip * Math.sin(p.wrot), y: h.y + p.grip * Math.cos(p.wrot) };
    const T = (lx, ly) => { const r = rotatePt(lx, ly, p.wrot); return [b.x + r.x, b.y + r.y]; };
    const top = T(0, -B_TRIDENT_LEN);
    ctx.lineWidth = 6.6; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(top[0], top[1]); ctx.stroke();
    ctx.lineWidth = 4.8;
    for (const sgn of [-1, 1]) {
      const p0 = T(sgn * 4.2, -99.5), p1 = T(sgn * 12.0, -107.5), p2 = T(sgn * 9.2, -119.6);
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.quadraticCurveTo(p1[0], p1[1], p2[0], p2[1]); ctx.stroke();
    }
    // top blade bulge
    const tb0 = T(0, -99), tb1 = T(0, -122);
    ctx.beginPath(); ctx.moveTo(tb0[0], tb0[1]); ctx.lineTo(tb1[0], tb1[1]); ctx.stroke();
  }
  ctx.restore();
}

/* ==== PUBLIC API ==== */
export function drawHero(ctx, heroId, anim = {}, opts = {}) {
  const id = HERO_IDS.includes(heroId) ? heroId : 'lodaya';
  anim = anim || {}; opts = opts || {};
  ctx.save();
  const sc = Number.isFinite(opts.scale) ? opts.scale : 1;
  if (sc !== 1) ctx.scale(sc, sc);
  if (Number.isFinite(opts.alpha)) ctx.globalAlpha *= clamp(opts.alpha, 0, 1);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  const info = buildInfo(id, anim, opts);
  const rig = resolveRig(id, info.pose);
  if (id === 'kenari' && info.pose.draw > 0.03) {
    const nock = kenariNockWorld(rig.armF.end, rig.pose.wrot, rig.pose.draw);
    recomputeArmB(rig, id, nock);
  }
  info.rig = rig;
  const state = info.state, time = info.time;
  const back = !!opts.back;

  if (opts.shadow) drawGroundShadow(ctx, id, rig, info);

  const auraOn = state === 'ult' || (opts.aura !== undefined && opts.aura !== false && opts.aura !== 0);
  const auraStrength = state === 'ult' ? 1 : (typeof opts.aura === 'number' ? clamp(opts.aura, 0.2, 1.6) : 1);
  if (auraOn) drawAuraBack(ctx, id, rig, info, time, auraStrength);
  if (state === 'dash') drawSpeedLines(ctx, id, info, time, 0.95);

  const spin = info.pose.spin || 0;
  const pivot = { x: info.pose.px, y: info.pose.py - 14 };

  ctx.save();
  if (spin) {
    ctx.translate(pivot.x, pivot.y); ctx.rotate(spin); ctx.translate(-pivot.x, -pivot.y);
  }
  if (id === 'lodaya') drawLodaya(ctx, rig, info, opts, back);
  else if (id === 'kenari') drawKenari(ctx, rig, info, opts, back);
  else drawBaruna(ctx, rig, info, opts, back);
  ctx.restore();

  // foreground procedural FX
  if (state === 'attack') drawAttackFX(ctx, id, rig, info, opts);
  if (state === 'ult') drawUltFX(ctx, id, rig, info, time, 1);
  else if (opts.aura && (opts.aura === true || opts.aura > 0.6)) drawUltFX(ctx, id, rig, info, time, 0.42 * auraStrength);
  if (state === 'spawn') drawSpawnFX(ctx, id, rig, info);
  if (state === 'victory') drawVictoryFX(ctx, id, rig, info);
  if (state === 'down') drawDownFX(ctx, id, rig, info);

  // white hit flash silhouette (coarse redraw over body + FX)
  const flash = Number.isFinite(opts.flash) ? clamp(opts.flash, 0, 1) : 0;
  if (flash > 0.01) {
    ctx.save();
    if (spin) {
      ctx.translate(pivot.x, pivot.y); ctx.rotate(spin); ctx.translate(-pivot.x, -pivot.y);
    }
    drawFlashSilhouette(ctx, id, rig, info, flash);
    ctx.restore();
  }
  ctx.restore();
}

function makePortraitBG(ctx, id, accent) {
  let bg1, bg2, bg3;
  if (id === 'lodaya') { bg1 = '#2c070d'; bg2 = '#8d1b1d'; bg3 = '#e2492c'; }
  else if (id === 'kenari') { bg1 = '#052426'; bg2 = '#0b5a55'; bg3 = '#e08f24'; }
  else { bg1 = '#050f24'; bg2 = '#0e3670'; bg3 = '#1f8fd6'; }
  const g = ctx.createRadialGradient(126, 110, 8, 128, 128, 184);
  g.addColorStop(0, bg3); g.addColorStop(0.46, bg2); g.addColorStop(1, bg1);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
  // sunburst rays
  ctx.save(); ctx.translate(124, 122);
  const rays = 18;
  for (let i = 0; i < rays; i++) {
    ctx.save(); ctx.rotate(i * TAU / rays + (id === 'kenari' ? 0.09 : 0.02));
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(280, -25); ctx.lineTo(280, 25); ctx.closePath();
    ctx.fillStyle = hexA(accent, i % 2 ? 0.11 : 0.05); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // comic halftone dots (clipped circle)
  for (let row = 0; row < 16; row++) {
    const y = 112 + row * 10;
    for (let col = 0; col < 16; col++) {
      const x = 2 + col * 17 + (row % 2) * 8.5;
      const d = Math.hypot(x - 128, y - 128);
      if (d > 124) continue;
      const edge = clamp((y - 112) / 80, 0, 1);
      const size = (1.0 + edge * 2.6) * (Math.abs(x - 128) > 72 ? 1.0 : 0.35);
      disc(ctx, x, y, size, hexA(id === 'kenari' ? '#04201f' : (id === 'lodaya' ? '#3a0a0c' : '#04122b'), 0.40 * (0.5 + edge * 0.5)), 0, null);
    }
  }
  // batik kawung stamps
  ctx.save();
  kawung(ctx, 40, 204, 22, hexA(accent, 0.26), hexA('#ffffff', 0.28));
  kawung(ctx, 214, 56, 17, hexA(accent, 0.25), hexA('#ffffff', 0.26));
  kawung(ctx, 210, 212, 16, hexA(accent, 0.22), hexA('#ffffff', 0.24));
  kawung(ctx, 34, 60, 13, hexA(accent, 0.2), hexA('#ffffff', 0.22));
  ctx.restore();
  // hero-specific motif behind bust
  if (id === 'lodaya') {
    // claw slashes
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(156 + i * 17, 34 + i * 6); ctx.quadraticCurveTo(190 + i * 12, 66 + i * 5, 218 + i * 6, 116 + i * 2);
      ctx.strokeStyle = hexA('#170f0d', 0.35); ctx.lineWidth = 9; ctx.stroke();
      ctx.strokeStyle = hexA('#ffd166', 0.65); ctx.lineWidth = 4; ctx.stroke();
    }
    ctx.restore();
  } else if (id === 'kenari') {
    ctx.save(); ctx.strokeStyle = hexA('#ffe08a', 0.55); ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(128, 118, 94 + i * 7, -2.5, -1.25); ctx.stroke(); }
    ctx.restore();
  } else {
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.arc(128, 190, 84 + i * 13, Math.PI * 1.08, Math.PI * 1.92);
      ctx.strokeStyle = hexA(i === 1 ? '#ffffff' : '#4fe3e0', 0.32 - i * 0.06); ctx.lineWidth = 4; ctx.stroke();
    }
    ctx.restore();
  }
  // glowing halo disc behind the hero
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  softGlow(ctx, 128, 114, 102, HERO_COLORS[id].glow, 0.55);
  ctx.restore();
  ctx.beginPath(); ctx.arc(128, 118, 88, 0, TAU);
  ctx.strokeStyle = hexA(accent, 0.5); ctx.lineWidth = 3.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(128, 118, 93, 0, TAU);
  ctx.strokeStyle = hexA(INK, 0.45); ctx.lineWidth = 5.0; ctx.stroke();
}

export function heroPortraitDataURL(heroId) {
  if (typeof document === 'undefined') return '';
  const id = HERO_IDS.includes(heroId) ? heroId : 'lodaya';
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const col = HERO_COLORS[id];
  const accent = id === 'lodaya' ? '#ffd166' : id === 'kenari' ? '#ffe08a' : '#7ff3ff';
  const cx = 128, cy = 128, R = 118;

  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip();
  makePortraitBG(ctx, id, accent);

  // dramatic bust using drawHero, scaled and centred on the head
  const cfg = {
    lodaya: { sc: 3.35, hx: 3.0, hy: -86.2, tx: 126, ty: 114, time: 0.45 },
    kenari: { sc: 3.45, hx: 1.6, hy: -85.2, tx: 123, ty: 112, time: 0.55 },
    baruna: { sc: 3.4, hx: 0.6, hy: -94.0, tx: 120, ty: 112, time: 0.50 },
  }[id];
  ctx.save();
  ctx.translate(cfg.tx - cfg.hx * cfg.sc, cfg.ty - cfg.hy * cfg.sc);
  drawHero(ctx, id, { state: 'idle', time: cfg.time }, { scale: cfg.sc, time: cfg.time, aura: false });
  ctx.restore();

  // dynamic foreground accents (speed ticks + rim light)
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  softGlow(ctx, 42, 190, 64, col.glow, 0.34);
  softGlow(ctx, 222, 84, 56, col.glow, 0.28);
  ctx.restore();
  // bottom vignette for depth
  const vg = ctx.createLinearGradient(0, 150, 0, 256);
  vg.addColorStop(0, 'rgba(10,6,12,0)'); vg.addColorStop(1, 'rgba(10,6,12,0.58)');
  ctx.fillStyle = vg; ctx.fillRect(0, 146, 256, 112);
  // comic white speed ticks in corners
  ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = hexA('#ffffff', 0.45); ctx.lineWidth = 2.2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.moveTo(20 + i * 8, 32 + i * 12); ctx.lineTo(44 + i * 8, 22 + i * 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(216 - i * 7, 226 - i * 10); ctx.lineTo(238 - i * 8, 216 - i * 10); ctx.stroke();
  }
  ctx.restore();
  ctx.restore(); // circular clip

  // ink + gold frame
  ctx.beginPath(); ctx.arc(128, 128, R - 2.5, 0, TAU);
  ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.stroke();
  ctx.beginPath(); ctx.arc(128, 128, R - 5.0, 0, TAU);
  ctx.strokeStyle = accent; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(128, 128, R - 9.5, 0, TAU);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2.2; ctx.stroke();
  // glossy highlight arc
  ctx.beginPath(); ctx.arc(128, 128, R - 13, Math.PI * 1.07, Math.PI * 1.42);
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 3.0; ctx.lineCap = 'round'; ctx.stroke();
  return canvas.toDataURL('image/png');
}

export function heroFullDataURL(heroId) {
  if (typeof document === 'undefined') return '';
  const id = HERO_IDS.includes(heroId) ? heroId : 'lodaya';
  const W = 420, H = 520;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const cfg = {
    lodaya: { sc: 3.85, tx: 206, ty: 500, time: 0.55 },
    kenari: { sc: 3.58, tx: 196, ty: 504, time: 0.60 },
    baruna: { sc: 3.55, tx: 193, ty: 500, time: 0.60 },
  }[id];
  ctx.save();
  ctx.translate(cfg.tx, cfg.ty);
  drawHero(ctx, id, { state: 'victory', time: cfg.time }, { scale: cfg.sc, time: cfg.time, shadow: false });
  ctx.restore();
  return canvas.toDataURL('image/png');
}
