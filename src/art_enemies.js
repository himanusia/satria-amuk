// SATRIA AMUK — Operasi Gebrak Koruptor
// Enemy & boss art: pure Canvas 2D procedural vector drawing.
// No external images or libraries. Style: bold ink outlines, flat saturated colour + crisp shade shapes.
//
// Public API:
//   drawEnemy(ctx, e, time)
//   getEnemyHeight(kind)
//   drawEnemyPortrait(ctx, kind, x, y, size, time)
//
// Local coords: feet at (0,0), UP is -y, facing RIGHT (+x). Caller sets translate/scale/flip.
// Grunts (tikus / penjarah / perisai) are lazily pre-rendered at 2x into offscreen frame caches.
// Bosses (preman / taipan / koruptor / raksasa) are drawn live with rich animation.

const TAU = Math.PI * 2;
const INK = '#140d0b';
const LW = 3.2;

const HEIGHTS = {
  tikus: 64,
  penjarah: 70,
  perisai: 82,
  preman: 128,
  taipan: 138,
  koruptor: 160,
  raksasa: 300,
};

export function getEnemyHeight(kind) {
  return HEIGHTS[kind] || 64;
}

/* =========================================================================
   LOW-LEVEL DRAWING HELPERS
   ========================================================================= */

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
function tri(t) { t = clamp(t, 0, 1); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

function rrPath(ctx, x, y, w, h, r) {
  const rr = Math.min(Math.abs(r || 0), Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

function fp(ctx, fill, lw, stroke) {
  // fill + stroke current path
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (lw === undefined) lw = LW;
  if (lw > 0) {
    ctx.strokeStyle = stroke || INK;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

function polyPath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function poly(ctx, pts, fill, lw, stroke) {
  polyPath(ctx, pts);
  fp(ctx, fill, lw === undefined ? LW : lw, stroke);
}

function ovalPath(ctx, x, y, rx, ry, rot) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.01, Math.abs(rx)), Math.max(0.01, Math.abs(ry)), rot || 0, 0, TAU);
}

function oval(ctx, x, y, rx, ry, rot, fill, lw, stroke) {
  ovalPath(ctx, x, y, rx, ry, rot);
  fp(ctx, fill, lw === undefined ? LW : lw, stroke);
}

function rr(ctx, x, y, w, h, r, fill, lw, stroke) {
  rrPath(ctx, x, y, w, h, r);
  fp(ctx, fill, lw === undefined ? LW : lw, stroke);
}

function strokeLine(ctx, pts, color, w, outline, outlineColor) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (outline === undefined) outline = LW;
  if (outline > 0) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.strokeStyle = outlineColor || INK;
    ctx.lineWidth = w + outline * 2;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
}

function inkLine(ctx, pts, color, width, outline, outlineColor) {
  strokeLine(ctx, pts, color, width, outline, outlineColor);
}

function inkCurve(ctx, build, color, width, outline, outlineColor) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (outline === undefined) outline = LW;
  if (outline > 0) {
    ctx.beginPath();
    build(ctx);
    ctx.strokeStyle = outlineColor || INK;
    ctx.lineWidth = width + outline * 2;
    ctx.stroke();
  }
  ctx.beginPath();
  build(ctx);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function curve(ctx, build, color, width, lw) {
  // plain curve stroke (no outline doubling)
  ctx.beginPath();
  build(ctx);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (lw) ctx.stroke();
}

function star4Path(ctx, r, inner, rot) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (rot || 0) - Math.PI / 2 + i * Math.PI / 4;
    const rad = i % 2 === 0 ? r : r * inner;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function star4(ctx, x, y, r, inner, rot, fill, lw) {
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  star4Path(ctx, r, inner === undefined ? 0.24 : inner, 0);
  fp(ctx, fill, lw === undefined ? 2.4 : lw);
  ctx.restore();
}

function starPath(ctx, points, outer, inner, rot) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (rot || 0) - Math.PI / 2 + i * Math.PI / points;
    const rad = i % 2 === 0 ? outer : inner;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function star(ctx, x, y, points, outer, inner, rot, fill, lw) {
  ctx.save();
  ctx.translate(x, y);
  starPath(ctx, points, outer, inner, rot || 0);
  fp(ctx, fill, lw === undefined ? 2.6 : lw);
  ctx.restore();
}

function glint(ctx, x, y, r, rot) {
  // red/white telegraph glint
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot || 0);
  star4Path(ctx, r * 1.28, 0.3, 0);
  fp(ctx, '#ff4a2b', 2.4);
  ctx.rotate(Math.PI / 4);
  star4Path(ctx, r * 0.82, 0.28, 0);
  fp(ctx, '#fff5c2', 0);
  ctx.rotate(-Math.PI / 4 - Math.PI / 4);
  star4Path(ctx, r * 0.96, 0.22, 0);
  fp(ctx, '#fffdf0', 2.2);
  ctx.restore();
}

function glintSmall(ctx, x, y, r, color) {
  star4(ctx, x, y, r, 0.22, 0, color || '#fff3c4', 0);
}

function text(ctx, str, x, y, size, fill, stroke, lw, opt) {
  opt = opt || {};
  ctx.save();
  ctx.translate(x, y);
  if (opt.rot) ctx.rotate(opt.rot);
  if (opt.scaleX || opt.scaleY) ctx.scale(opt.scaleX || 1, opt.scaleY || 1);
  ctx.font = `${opt.weight || 900} ${size}px ${opt.font || '"Anton", "Arial Black", Impact, sans-serif'}`;
  ctx.textAlign = opt.align || 'center';
  ctx.textBaseline = 'middle';
  if (stroke) {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw === undefined ? 2 : lw;
    ctx.strokeText(str, 0, 0);
  }
  ctx.fillStyle = fill;
  ctx.fillText(str, 0, 0);
  ctx.restore();
}

function eyeWhite(ctx, x, y, rx, ry, rot, lookX, lookY, white, pupilSize) {
  oval(ctx, x, y, rx, ry, rot || 0, white || '#fff4d0', 2.4);
  oval(ctx, x + (lookX || 0), y + (lookY || 0), pupilSize || rx * 0.48, pupilSize || rx * 0.48, 0, '#181016', 0);
  oval(ctx, x + (lookX || 0) - rx * 0.18, y + (lookY || 0) - ry * 0.22, Math.max(0.6, rx * 0.16), Math.max(0.6, rx * 0.16), 0, '#ffffff', 0);
}

function dizzyStars(ctx, cx, cy, rx, ry, time, n, size, color) {
  const cnt = n || 3;
  for (let i = 0; i < cnt; i++) {
    const a = (time || 0) * 3.2 + i * TAU / cnt;
    const x = cx + Math.cos(a) * rx;
    const y = cy + Math.sin(a) * ry;
    star(ctx, x, y, 5, size || 5.5, (size || 5.5) * 0.45, a * 0.4, color || '#ffe176', 2.4);
  }
}

function smokePuffs(ctx, spread, scale) {
  const s = scale || 1;
  const puffs = [
    [-25, -6, 9, 0], [-15, -2.5, 7, 1], [25, -5.5, 8.5, 0], [34, -1.5, 6, 1],
    [-34, -1, 5.5, 1], [-5, -1.5, 6, 0],
  ];
  for (const [x, y, r, alt] of puffs) {
    const px = x * (spread || 1) * s;
    const py = y * s;
    const pr = r * s;
    oval(ctx, px, py, pr, pr * 0.82, 0, alt ? '#c9c0b3' : '#e6dfd4', 2.8);
    oval(ctx, px - pr * 0.22, py - pr * 0.25, pr * 0.42, pr * 0.3, -0.4, alt ? '#ddd5ca' : '#f7f3ec', 0);
  }
}

function actionBurst(ctx, x, y, r, rot, color) {
  // comic impact sparks
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot || 0);
  starPath(ctx, 8, r, r * 0.48, 0);
  fp(ctx, color || '#fff3c4', 2.8);
  ctx.restore();
}

function speedLines(ctx, x, y, len, n, gap, color, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle || 0);
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const off = (i - (n - 1) / 2) * gap;
    const l = len * (i % 2 === 0 ? 1 : 0.68);
    ctx.beginPath();
    ctx.moveTo(0, off);
    ctx.lineTo(-l, off);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5.2;
    ctx.stroke();
    ctx.strokeStyle = color || '#fff3d6';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
  ctx.restore();
}

/* =========================================================================
   GRUNT 1 — TIKUS BERDASI (rat bureaucrat, ~64px)
   ========================================================================= */

const TIKUS_PAL = [
  { suit: '#3b3742', suitHi: '#544f5e', suitD: '#28252f', tie: '#e62722', tieD: '#a51215', tieHi: '#ff6a55', lapel: '#2c2833', acc: 'case', caseCol: '#211d25', caseHi: '#4b4354', hat: 'none' },
  { suit: '#433d38', suitHi: '#5e554e', suitD: '#2c2724', tie: '#f2a51f', tieD: '#ad6b0c', tieHi: '#ffd36a', lapel: '#302b28', acc: 'scroll', caseCol: '#211d25', caseHi: '#4b4354', hat: 'peci' },
  { suit: '#343843', suitHi: '#4b5261', suitD: '#23262f', tie: '#2f8fe8', tieD: '#1b5899', tieHi: '#7bc4ff', lapel: '#272b35', acc: 'case', caseCol: '#23303a', caseHi: '#486578', hat: 'fedora' },
];

function tikusLeg(ctx, hipX, footX, footY, pants, front) {
  const hipY = -15.5;
  const kx = (hipX + footX) / 2 + 1.6;
  const ky = -8;
  inkLine(ctx, [[hipX, hipY], [kx, ky], [footX - 0.5, footY - 2.6]], front ? pants.suit : pants.suitD, 5.4, 2.8);
  const fx = footX + 3.2;
  oval(ctx, fx, footY, 6.6, 3.3, 0, front ? '#2a2022' : '#1d1719', 2.8);
  oval(ctx, fx - 1.2, footY - 1.1, 2.8, 1.05, -0.1, front ? '#5c4b4d' : '#3d3134', 0);
}

function tikusCase(ctx, pal) {
  // briefcase hanging from handle; hand at (0,0)
  inkCurve(ctx, (c) => { c.moveTo(-4, 4); c.lineTo(-4, 1.5); c.quadraticCurveTo(-4, -1, -1.5, -1); c.lineTo(1.5, -1); c.quadraticCurveTo(4, -1, 4, 1.5); c.lineTo(4, 4); }, '#b9862a', 2.8, 2.2);
  rr(ctx, -12.5, 3.5, 25, 18, 3.2, pal.caseCol, LW);
  rr(ctx, -10, 5.6, 9, 4.2, 1.6, pal.caseHi, 0);
  curve(ctx, (c) => { c.moveTo(-10.5, 17.5); c.lineTo(10.5, 17.5); }, 'rgba(0,0,0,0.35)', 2.4);
  rr(ctx, -7.2, 9.5, 4.2, 4, 1.2, '#f0b42c', 1.5);
  rr(ctx, 3, 9.5, 4.2, 4, 1.2, '#f0b42c', 1.5);
  rr(ctx, -2.6, 8.6, 5.2, 5, 1.2, '#ffd35a', 1.5);
  oval(ctx, 0, 11.1, 1.1, 1.1, 0, INK, 0);
  // little "Rp" sticker
  rr(ctx, -10.5, 11.5, 5.6, 4.6, 1, '#f4ead1', 1.2);
  text(ctx, 'Rp', -7.7, 13.8, 3.6, '#c4261d', null, 0, { font: '"Arial Black", Impact, sans-serif' });
}

function tikusScroll(ctx, pal) {
  // rolled decree used as a club
  rr(ctx, -4.6, -2, 9.2, 33, 4.2, '#f6ecd2', LW);
  oval(ctx, 0, -2, 4.6, 2.1, 0, '#fff8e3', 2.2);
  rr(ctx, -5, 10.5, 10, 5, 1, pal.tie, 2.2);
  curve(ctx, (c) => { c.moveTo(-1.5, 11.5); c.lineTo(-1.5, 14.5); c.moveTo(1.5, 11.5); c.lineTo(1.5, 14.5); }, pal.tieD, 1.2);
  oval(ctx, 0, 16, 3.3, 3.3, 0, '#d92b22', 1.6);
  oval(ctx, 0, 29.7, 3.6, 1.6, 0, '#e7d8b6', 1.8);
  curve(ctx, (c) => { c.moveTo(1.7, 12); c.lineTo(1.7, 24); c.moveTo(1.8, 26.5); c.lineTo(1.8, 28); }, 'rgba(90,70,40,0.35)', 1.2);
}

function drawTikus(ctx, variant, anim, frame) {
  const pal = TIKUS_PAL[((variant % 3) + 3) % 3];
  const p = (frame / 4) * TAU;
  let bob = 0, bx = 0, by = 0, rot = 0, headRot = 0, eyeMode = 'greedy';
  let hand = { x: 16, y: -8 }, wrot = 0.12, backH = { x: -11, y: -3 };
  let legF = { x: 5, y: -3 }, legB = { x: -7, y: -3 };
  let tailWave = 0.2, glintOn = false, smoke = false, swoosh = false;

  if (anim === 'idle') {
    bob = frame ? 0.8 : -0.3;
    hand = { x: 16, y: frame ? -9 : -7.5 };
    wrot = frame ? 0.16 : 0.09;
    tailWave = frame ? 1.1 : 0;
    backH = { x: -11, y: -3 };
  } else if (anim === 'walk') {
    const sw = Math.sin(p);
    bob = Math.cos(p * 2) * 1.1 - 0.9;
    rot = 0.055 + sw * 0.04;
    legF = { x: 5 + sw * 9, y: -3 - Math.max(0, Math.cos(p)) * 3.4 };
    legB = { x: -7 - sw * 9, y: -3 - Math.max(0, -Math.cos(p)) * 3.4 };
    hand = { x: 15 - sw * 3.2, y: -8 + Math.abs(sw) * 1.4 };
    wrot = 0.1 + sw * 0.28;
    backH = { x: -12 + sw * 5, y: -2.5 + Math.abs(sw) };
    tailWave = p + 0.8;
  } else if (anim === 'windup') {
    bx = -4; by = 1.5; rot = -0.14; headRot = -0.06;
    hand = { x: 1, y: -42 }; wrot = 2.55; backH = { x: -16, y: -12 };
    legF = { x: 9, y: -3 }; legB = { x: -10, y: -3 };
    eyeMode = 'angry'; glintOn = true; tailWave = 1.8;
  } else if (anim === 'attack') {
    bx = 7; by = 1; rot = 0.17; headRot = 0.08;
    hand = { x: 27, y: -18 }; wrot = -1.6; backH = { x: -18, y: -6 };
    legF = { x: 13, y: -3 }; legB = { x: -11, y: -3 };
    eyeMode = 'fierce'; tailWave = 2.4; swoosh = true;
  } else if (anim === 'hit') {
    bx = -6; by = 1; rot = -0.2; headRot = -0.16;
    hand = { x: 11, y: -4 }; wrot = 0.62; backH = { x: -17, y: -8 };
    legF = { x: 7, y: -3 }; legB = { x: -10, y: -3 };
    eyeMode = 'hit'; tailWave = -1;
  } else if (anim === 'stagger') {
    bx = 1; by = 3; rot = 0.11; headRot = 0.14;
    hand = { x: 13, y: 0 }; wrot = 0.85; backH = { x: -13, y: 0 };
    legF = { x: 7, y: -3 }; legB = { x: -7, y: -3 };
    eyeMode = 'dizzy'; tailWave = 2.2;
  } else if (anim === 'spawn') {
    bx = 0; by = 4; rot = 0.07; headRot = 0.05;
    hand = { x: 14, y: -3 }; wrot = 0.3; backH = { x: -10, y: -1 };
    tailWave = 0.6; smoke = true;
  }

  // --- smoke behind (spawn)
  if (smoke) {
    ctx.save();
    ctx.translate(0, 2);
    smokePuffs(ctx, 0.95, 0.92);
    ctx.restore();
  }

  // --- tail (behind everything)
  const tx = -7.5 + bx;
  const ty = -15 + by + bob * 0.4;
  inkCurve(ctx, (c) => {
    c.moveTo(tx, ty);
    c.bezierCurveTo(tx - 14, ty + 3, tx - 26, ty - 4 + tailWave * 2.2, tx - 23, ty - 15 + tailWave * 2.4);
    c.bezierCurveTo(tx - 21, ty - 23 - tailWave * 1.6, tx - 15, ty - 25 + tailWave, tx - 10.5, ty - 20 + tailWave * 1.5);
  }, '#ee8ea0', 3.4, 2.8);
  curve(ctx, (c) => {
    c.moveTo(tx - 10, ty - 2);
    c.quadraticCurveTo(tx - 19, ty - 6, tx - 19, ty - 15);
  }, '#ffc2cd', 1.2);

  // --- legs
  tikusLeg(ctx, -4 + bx * 0.5, legB.x, legB.y, pal, false);
  tikusLeg(ctx, 2 + bx * 0.5, legF.x, legF.y, pal, true);

  // --- body
  ctx.save();
  ctx.translate(bx, -18 + by + bob);
  ctx.rotate(rot);

  // back arm
  inkLine(ctx, [[-8, -23], [-14, -13], [backH.x, backH.y]], pal.suitD, 5.2, 2.8);
  oval(ctx, backH.x, backH.y, 3.4, 3.4, 0, '#918c98', 2.4);

  // jacket torso
  const torso = (c) => {
    c.moveTo(-10, 4);
    c.bezierCurveTo(-18, -4, -17, -19, -11, -28);
    c.bezierCurveTo(-6, -34, 4, -36, 10, -31);
    c.bezierCurveTo(15, -26, 16, -17, 14, -7);
    c.bezierCurveTo(13, 0, 9, 4, 3, 5);
    c.bezierCurveTo(-2, 6, -7, 5, -10, 4);
    c.closePath();
  };
  ctx.beginPath(); torso(ctx); ctx.fillStyle = pal.suit; ctx.fill();
  ctx.save(); ctx.clip();
  // shade belly + highlight back
  oval(ctx, 8, 5, 17, 9, 0, pal.suitD, 0);
  curve(ctx, (c) => { c.moveTo(-11, -27); c.quadraticCurveTo(-15, -18, -12, -8); }, pal.suitHi, 2.6);
  ctx.restore();
  ctx.beginPath(); torso(ctx); fp(ctx, null, LW);

  // white shirt
  poly(ctx, [[0, -31], [10, -28], [14.5, -16], [12.4, -1.5], [5.2, 2.2], [0.4, -12]], '#f5f0e3', 2.4);
  // shirt shade
  curve(ctx, (c) => { c.moveTo(9.6, -24); c.quadraticCurveTo(12, -15, 10, -6); }, '#d8d0be', 1.6);
  // lapels
  poly(ctx, [[-4, -30], [2, -28], [4.5, -18], [0, -8], [-6.5, -16], [-5, -24]], pal.lapel, 2.4);
  poly(ctx, [[10, -28], [15, -21], [14, -8], [10.4, -6], [11, -18]], pal.lapel, 2.4);
  curve(ctx, (c) => { c.moveTo(-3.5, -27.5); c.lineTo(-1.2, -17); }, pal.suitHi, 1.2);
  // tie
  poly(ctx, [[2.6, -29.4], [7.2, -29.4], [8.8, -24.4], [5.2, -22.2], [2, -24.4]], pal.tie, 2.2);
  poly(ctx, [[4.2, -22.2], [7.8, -22.2], [11, -6.4], [7.2, -0.6], [2.4, -6.4]], pal.tie, 2.2);
  curve(ctx, (c) => { c.moveTo(5.5, -20); c.quadraticCurveTo(6.8, -11, 6.4, -5.2); }, pal.tieHi, 1.6);
  curve(ctx, (c) => { c.moveTo(8.4, -18.4); c.lineTo(9.8, -8); }, pal.tieD, 1.2);
  // button
  oval(ctx, 12, -13.5, 1.35, 1.35, 0, '#e9b43a', 1.2);
  oval(ctx, 11.4, -9, 1.35, 1.35, 0, '#e9b43a', 1.2);

  // --- head
  ctx.save();
  ctx.translate(3, -28);
  ctx.rotate(headRot);

  // ears behind skull
  oval(ctx, -8, -11, 8.6, 8.6, -0.15, '#83818b', 3);
  oval(ctx, -7.6, -10.8, 4.8, 4.8, 0, '#f29aa8', 2.2);
  curve(ctx, (c) => { c.moveTo(-9.6, -12.6); c.quadraticCurveTo(-6.4, -14.2, -5.2, -11.2); }, '#ffc4ce', 1.2);
  oval(ctx, 6, -15, 8, 8, 0.15, '#8e8c96', 3);
  oval(ctx, 6.2, -14.8, 4.5, 4.5, 0.1, '#f7a8b4', 2.2);

  // skull + snout silhouette
  const headPath = (c) => {
    c.moveTo(-14.5, -2);
    c.bezierCurveTo(-15.5, -10, -8, -15.5, 1, -14.5);
    c.bezierCurveTo(7.5, -13.5, 11.5, -9.5, 16.5, -5.5);
    c.bezierCurveTo(22.5, -1.5, 28, -1.5, 32, 0.6);
    c.bezierCurveTo(33.5, 2.8, 31.5, 6.2, 28, 7.2);
    c.bezierCurveTo(25, 9.2, 20, 10.2, 15, 11.2);
    c.bezierCurveTo(8, 13.4, 0, 14.2, -7, 11.2);
    c.bezierCurveTo(-13, 8, -15.5, 4, -14.5, -2);
    c.closePath();
  };
  ctx.beginPath(); headPath(ctx); ctx.fillStyle = '#8f8d97'; ctx.fill();
  ctx.save(); ctx.clip();
  // lighter muzzle / cheek
  oval(ctx, 20, 4.6, 12, 7.2, 0.1, '#bcbac4', 0);
  oval(ctx, 2, 9, 10, 4.5, 0.1, '#706e79', 0);
  curve(ctx, (c) => { c.moveTo(-10, -8); c.quadraticCurveTo(-4, -12, 3, -11); }, '#b1afb9', 2.2);
  ctx.restore();
  ctx.beginPath(); headPath(ctx); fp(ctx, null, 3.1);

  // fur tuft on cheek
  poly(ctx, [[-9, 5], [-14, 6.5], [-10, 8.5]], '#8f8d97', 2.2);
  poly(ctx, [[-7, 8.5], [-11.5, 11.5], [-6, 11]], '#8f8d97', 2.2);

  // eyes
  if (eyeMode === 'hit') {
    strokeLine(ctx, [[-0.5, -6.5], [4.5, -3.2], [-0.5, 0]], INK, 2.4, 0);
    strokeLine(ctx, [[18.5, -6.8], [13.5, -3.4], [18.5, -0.2]], INK, 2.4, 0);
    strokeLine(ctx, [[-2, -11], [6.5, -8.5]], INK, 2.8, 0);
    strokeLine(ctx, [[21, -11], [12.5, -8.8]], INK, 2.8, 0);
  } else if (eyeMode === 'dizzy') {
    // swirly eyes
    for (const ex of [3.2, 13.6]) {
      const ey = -3.6;
      oval(ctx, ex, ey, 4.5, 4.8, 0, '#ffe480', 2.3);
      inkCurve(ctx, (c) => {
        c.moveTo(ex - 2, ey);
        c.bezierCurveTo(ex - 2, ey - 3, ex + 2.4, ey - 3, ex + 2.4, ey + 0.2);
        c.bezierCurveTo(ex + 2.4, ey + 2.6, ex - 1.2, ey + 2.6, ex - 1.2, ey + 0.6);
      }, INK, 1.5, 0);
    }
    curve(ctx, (c) => { c.moveTo(24.5, 8.5); c.quadraticCurveTo(27.5, 5.4, 30.2, 8.2); }, INK, 2);
  } else {
    const angry = eyeMode === 'angry' || eyeMode === 'fierce';
    const ryy = angry ? 3.5 : 4.7;
    eyeWhite(ctx, 3, -3.4, 4.5, ryy, -0.1, 1.5, 0.5, '#ffe480');
    eyeWhite(ctx, 13.8, -4.2, 4.3, ryy, 0.12, 1.4, 0.6, '#ffe480');
    // scheming eyebrows
    strokeLine(ctx, [[-2.5, -8.8], [6.2, angry ? -6.4 : -7.4]], INK, 2.7, 0);
    strokeLine(ctx, [[20.2, -10], [11.4, angry ? -6.9 : -8.2]], INK, 2.7, 0);
    if (angry) {
      curve(ctx, (c) => { c.moveTo(5.8, 6.8); c.quadraticCurveTo(10.5, 9.4, 15.2, 6.8); }, INK, 2.2);
    }
  }

  // mouth dark + buck teeth
  oval(ctx, 25.4, 9.4, 5.2, 2.4, 0.06, '#4f161b', 1.8);
  rr(ctx, 22.4, 6.6, 4.4, 7.6, 1.2, '#fff6dc', 2.2);
  rr(ctx, 27.3, 6.6, 4.4, 7.6, 1.2, '#fff6dc', 2.2);
  curve(ctx, (c) => { c.moveTo(23.8, 9.6); c.lineTo(23.8, 11.2); c.moveTo(28.9, 9.6); c.lineTo(28.9, 11.2); }, '#d3c19d', 1.1);

  // nose
  oval(ctx, 31.2, 0.8, 4.2, 3.5, 0.1, '#f58a9c', 2.7);
  oval(ctx, 30, -0.3, 1.35, 0.9, -0.2, '#ffd0d8', 0);
  // whiskers
  curve(ctx, (c) => { c.moveTo(25, 4.5); c.quadraticCurveTo(34, 2, 42, -2.5); c.moveTo(25.6, 6.2); c.quadraticCurveTo(35, 6, 43.5, 5.2); c.moveTo(24.8, 7.6); c.quadraticCurveTo(33, 10.4, 40.5, 12); }, INK, 1.5);

  // hat variants
  if (pal.hat === 'peci') {
    ctx.save();
    ctx.translate(0, -14.5);
    ctx.rotate(-0.08);
    poly(ctx, [[-10, 0], [10, -1], [8, -12], [-7.5, -11.5]], '#251e28', 2.8);
    rr(ctx, -9.6, -2.8, 19.2, 2.8, 1, pal.tie, 1.4);
    curve(ctx, (c) => { c.moveTo(-6, -9); c.lineTo(5, -9.5); }, '#4e4158', 1.6);
    ctx.restore();
  } else if (pal.hat === 'fedora') {
    oval(ctx, 0, -14.5, 16, 3.4, -0.06, '#241d27', 2.8);
    poly(ctx, [[-9, -15], [-7, -25], [3, -26.5], [8.5, -16]], '#2c2431', 2.8);
    rr(ctx, -8.2, -18.5, 17, 3, 1, pal.tie, 1.4);
  }

  ctx.restore(); // head

  // --- front arm + weapon, body local
  const S = { x: 7, y: -25 };
  const dx = hand.x - S.x, dy = hand.y - S.y;
  const dl = Math.hypot(dx, dy) || 1;
  let px = -dy / dl, py = dx / dl;
  if (px < 0) { px = -px; py = -py; }
  const bend = 5.2;
  const E = { x: (S.x + hand.x) / 2 + px * bend, y: (S.y + hand.y) / 2 + py * bend };

  // swoosh behind weapon (attack)
  if (swoosh) {
    ctx.save();
    ctx.translate(10, -22);
    ctx.rotate(0.2);
    ctx.beginPath();
    ctx.arc(0, 0, 45, -2.25, 0.08, false);
    ctx.arc(-5, -3, 34, 0.08, -2.25, true);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 248, 224, 0.92)';
    ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.restore();
  }

  inkLine(ctx, [[S.x, S.y], [E.x, E.y], [hand.x, hand.y]], pal.suit, 6.2, 2.8);
  // lighter shoulder highlight
  curve(ctx, (c) => { c.moveTo(S.x + 0.5, S.y - 1.5); c.lineTo(E.x - 0.5, E.y - 1.5); }, pal.suitHi, 1.6);
  // white cuff
  const cdx = hand.x - E.x, cdy = hand.y - E.y, cl = Math.hypot(cdx, cdy) || 1;
  const cfx = hand.x - (cdx / cl) * 3.2, cfy = hand.y - (cdy / cl) * 3.2;
  strokeLine(ctx, [[cfx - (cdx / cl) * 1.3, cfy - (cdy / cl) * 1.3], [cfx, cfy]], '#f5f0e3', 6.0, 2.6);

  // weapon
  ctx.save();
  ctx.translate(hand.x, hand.y);
  ctx.rotate(wrot);
  if (pal.acc === 'scroll') tikusScroll(ctx, pal); else tikusCase(ctx, pal);
  ctx.restore();
  // hand over grip
  oval(ctx, hand.x, hand.y, 3.7, 3.7, 0, '#a5a0ac', 2.5);
  curve(ctx, (c) => { c.moveTo(hand.x - 1.3, hand.y + 0.4); c.lineTo(hand.x + 1.2, hand.y - 0.5); }, '#d6d2da', 1.2);

  // windup glint
  if (glintOn) {
    glint(ctx, -8.5, -55, 8.6, 0.25);
    curve(ctx, (c) => { c.moveTo(-12, -44); c.lineTo(-15, -49); c.moveTo(-5.5, -49); c.lineTo(-3.5, -53.5); }, '#fff3c4', 1.8);
  }

  ctx.restore(); // body

  // --- effects in root coords
  if (anim === 'attack') {
    actionBurst(ctx, 55, -37, 9.5, 0.3, '#fff3c4');
    speedLines(ctx, 8, -34, 15, 2, 8, '#fff3d6', 0.05);
  } else if (anim === 'hit') {
    actionBurst(ctx, -24, -45, 8.5, 0.5, '#fff3c4');
    strokeLine(ctx, [[-29, -62], [-34, -68]], '#fff3d6', 2.2, 2.0);
    strokeLine(ctx, [[-17, -69], [-19, -75]], '#fff3d6', 2.2, 2.0);
  } else if (anim === 'stagger') {
    dizzyStars(ctx, 4, -80, 15, 4.5, 0.8 + frame, 3, 5.2);
  } else if (anim === 'spawn') {
    // foreground puff bits
    oval(ctx, -21, -1.5, 5.2, 4.2, 0, '#f1ece3', 2.4);
    oval(ctx, 29, -0.5, 4.6, 3.8, 0, '#f1ece3', 2.4);
  }
}

/* =========================================================================
   GRUNT 2 — BAJING LONCAT / PENJARAH (sneaky slingshot bandit, ~70px)
   ========================================================================= */

const PENJARAH_PAL = [
  { hood: '#6d7b32', hoodL: '#93a34c', hoodD: '#4c5922', acc: '#f08a1c', accL: '#ffb347', accD: '#b2570c', pants: '#4b4028', mask: '#1b1822', peci: '#231c27', peciHi: '#463a52', skin: '#c98c58', skinL: '#e2aa76', sack: '#c0813f', sackD: '#8d5828', sackL: '#dda05c' },
  { hood: '#7c6a36', hoodL: '#a18f50', hoodD: '#584a23', acc: '#ff8f1f', accL: '#ffb84d', accD: '#bd5a0b', pants: '#493c26', mask: '#201a20', peci: '#2b1e26', peciHi: '#523b4c', skin: '#b97a4c', skinL: '#d99b6c', sack: '#b3723a', sackD: '#7e4d24', sackL: '#d39455' },
  { hood: '#56703e', hoodL: '#7c9857', hoodD: '#3a5028', acc: '#ffa02e', accL: '#ffc15e', accD: '#bc6a0c', pants: '#3f3b25', mask: '#181b22', peci: '#1e212a', peciHi: '#3e4758', skin: '#d09562', skinL: '#ecb885', sack: '#c58a45', sackD: '#91602c', sackL: '#e2ac69' },
];

function flameTongue(ctx, x, y, len, wid, rot, fill) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot || 0);
  ctx.beginPath();
  ctx.moveTo(-len * 0.5, 0);
  ctx.bezierCurveTo(-len * 0.2, -wid, len * 0.15, -wid * 0.75, len * 0.55, 0);
  ctx.bezierCurveTo(len * 0.15, wid * 0.75, -len * 0.2, wid, -len * 0.5, 0);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function drawFlamingEnvelope(ctx, x, y, scale, rot, trail, windup) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot || 0);
  ctx.scale(scale || 1, scale || 1);
  if (trail) {
    // fiery comet trail streaming left — only outer silhouette is inked
    const L = trail;
    const tongue = (fill, s, lw) => {
      ctx.beginPath();
      ctx.moveTo(5, -4.8 * s);
      ctx.bezierCurveTo(-L * 0.22, -11 * s, -L * 0.62, -5 * s, -L, 0);
      ctx.bezierCurveTo(-L * 0.62, 3.5 * s, -L * 0.28, 8.5 * s, 4, 5.2 * s);
      ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
      if (lw) { ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(); }
    };
    tongue('#e6331c', 1.05, 2.2);
    tongue('#ff8a1a', 0.8, 0);
    tongue('#ffe14a', 0.5, 0);
    // detached embers
    oval(ctx, -L * 0.86, -6.8, 2.2, 1.6, 0.4, '#ffb02e', 1.5);
    oval(ctx, -L * 0.62, 7.4, 1.9, 1.4, -0.3, '#ff6a1f', 1.5);
  }
  if (windup) {
    // eager little flames licking up behind the envelope
    flameTongue(ctx, -3, -4.5, 15, 6.2, -2.15, '#ed3a1c');
    flameTongue(ctx, 3, -5.5, 16, 5.6, -1.35, '#ff8a1a');
    flameTongue(ctx, 0, -4.6, 11, 3.8, -1.78, '#ffe14a');
  }
  // envelope
  rr(ctx, -6.2, -4.4, 12.4, 8.8, 1.4, '#fff3d2', 2.3);
  curve(ctx, (c) => { c.moveTo(-5.2, -3.2); c.lineTo(0, 0.8); c.lineTo(5.2, -3.2); }, INK, 1.5);
  oval(ctx, 0, 0.9, 1.9, 1.9, 0, '#d92b22', 1.2);
  // corner highlight
  curve(ctx, (c) => { c.moveTo(-4.8, 2.8); c.lineTo(-2.6, 2.8); }, '#e9d8b1', 1.2);
  ctx.restore();
}

function drawSlingshot(ctx, pal, mode, srot, opts) {
  // local origin = hand. slingshot points up (-y).
  // handle
  inkLine(ctx, [[0, 7], [0, -5]], '#8c5c2f', 3.8, 2.4);
  curve(ctx, (c) => { c.moveTo(-0.8, 5); c.lineTo(-0.8, -3); }, '#c08a50', 1.2);
  rr(ctx, -2.6, 1.5, 5.2, 3.8, 1, pal.acc, 1.8);
  // fork prongs
  inkCurve(ctx, (c) => { c.moveTo(0, -4.5); c.bezierCurveTo(-2.8, -7.5, -4.8, -11.5, -5.8, -16.5); }, '#9a6938', 3.8, 2.4);
  inkCurve(ctx, (c) => { c.moveTo(0, -4.5); c.bezierCurveTo(2.8, -7.5, 4.8, -12, 5.8, -17.2); }, '#8c5c2f', 3.8, 2.4);
  oval(ctx, -5.9, -17, 2.2, 2.2, 0, pal.acc, 1.6);
  oval(ctx, 5.9, -17.6, 2.2, 2.2, 0, pal.acc, 1.6);
  // binding
  rr(ctx, -2.8, -6.8, 5.6, 2.6, 1, pal.acc, 1.4);
  curve(ctx, (c) => { c.moveTo(-1.2, -11); c.lineTo(-3.6, -13.8); c.moveTo(1.2, -11); c.lineTo(3.6, -14); }, '#d7a15c', 1.2);

  if (mode === 'windup' || mode === 'pulled') {
    const px = -20, py = -3.5;
    // stretched bands
    for (const [fx, fy] of [[-5.9, -17], [5.9, -17.6]]) {
      inkCurve(ctx, (c) => { c.moveTo(fx, fy); c.lineTo(px, py - 1.5); }, '#ff8a1f', 2.2, 1.9);
    }
    // pouch
    oval(ctx, px + 1.2, py, 4.6, 5.2, -0.2, '#7b4b25', 2.3);
    // envelope in pouch, flames trailing
    drawFlamingEnvelope(ctx, px + 1.8, py - 0.8, 1.18, -0.18, 0, true);
    // glint at fork
    glint(ctx, 0.4, -25.5, 8.0, 0.3);
  } else if (mode === 'attack') {
    const px = 8, py = -11;
    // band snapping forward
    inkCurve(ctx, (c) => { c.moveTo(-5.9, -17); c.quadraticCurveTo(-2, -11.2, px, py - 1.4); }, '#ff8a1f', 2.2, 1.9);
    inkCurve(ctx, (c) => { c.moveTo(5.9, -17.6); c.quadraticCurveTo(6.4, -12, px, py + 1.4); }, '#ff8a1f', 2.2, 1.9);
    oval(ctx, px, py, 4.4, 5, 0.2, '#7b4b25', 2.3);
    // package away!
    drawFlamingEnvelope(ctx, 27, -13, 1.25, -0.14, 21, false);
    speedLines(ctx, 17, -10, 13, 2, 6, '#ffe7a8', 0.1);
  } else if (mode === 'droop') {
    const px = 1, py = -1.5;
    inkCurve(ctx, (c) => { c.moveTo(-5.9, -17); c.quadraticCurveTo(-6, -5, px, py - 1.5); }, '#c56a16', 2.2, 1.9);
    inkCurve(ctx, (c) => { c.moveTo(5.9, -17.6); c.quadraticCurveTo(5, -5, px, py + 1.5); }, '#c56a16', 2.2, 1.9);
    oval(ctx, px, py, 4.2, 4.6, 0, '#704526', 2.2);
  } else {
    // slack pouch at fork
    const px = 0.2, py = -8.5;
    inkCurve(ctx, (c) => { c.moveTo(-5.9, -17); c.quadraticCurveTo(-4.4 + (opts && opts.sag ? opts.sag : 0), -8, px, py - 1.2); }, '#e57c18', 2.2, 1.9);
    inkCurve(ctx, (c) => { c.moveTo(5.9, -17.6); c.quadraticCurveTo(4.4, -8 + (opts && opts.sag ? opts.sag : 0), px, py + 1.2); }, '#e57c18', 2.2, 1.9);
    oval(ctx, px, py, 4.2, 4.8, 0.05, '#7b4b25', 2.2);
    // tiny pebble shine
    oval(ctx, px - 0.6, py - 0.8, 1.5, 1.2, 0, '#b77b48', 0);
  }
}

function penjarahLeg(ctx, hipX, hipY, footX, footY, pal, front) {
  const kx = (hipX + footX) / 2 + (front ? 5 : -4.5);
  const ky = (hipY + footY) / 2 - 1.5;
  inkLine(ctx, [[hipX, hipY], [kx, ky], [footX - 1, footY - 3]], front ? pal.pants : '#3a3120', 5.2, 2.8);
  // ankle / shoe
  oval(ctx, footX + 3.4, footY, 6.8, 3.1, 0.05, front ? pal.accD : '#8d440b', 2.8);
  oval(ctx, footX + 4.2, footY - 1.1, 3.2, 1.1, 0, front ? pal.accL : '#c77522', 0);
  curve(ctx, (c) => { c.moveTo(footX - 1.5, footY + 2.1); c.lineTo(footX + 8.5, footY + 2.1); }, '#f5ecd8', 1.6);
}

function drawPenjarah(ctx, variant, anim, frame) {
  const pal = PENJARAH_PAL[((variant % 3) + 3) % 3];
  const p = (frame / 4) * TAU;
  let bob = 0, bx = 0, by = 0, rot = 0, headRot = 0, eyeMode = 'sneaky';
  let hand = { x: 18, y: -11 }, srot = 0.12, backH = { x: 2, y: -9 };
  let legF = { x: 13, y: -3 }, legB = { x: -11, y: -3 };
  let slingMode = 'slack', flameWind = false, smoke = false, scarfW = 0.3, bagSway = 0, bagBob = 0, sag = 0;

  if (anim === 'idle') {
    bob = frame ? 0.8 : -0.3;
    hand = { x: 18, y: frame ? -12 : -10.5 };
    srot = frame ? 0.15 : 0.1;
    scarfW = frame ? 1.1 : 0.25;
    bagBob = frame ? -0.6 : 0.2;
    backH = { x: 2, y: -9.5 };
  } else if (anim === 'walk') {
    const sw = Math.sin(p);
    bob = -Math.abs(Math.sin(p)) * 2.0;
    bx = Math.sin(p) * 0.6;
    rot = 0.075 + sw * 0.03;
    legF = { x: 11 + sw * 7.5, y: -3 - Math.max(0, Math.cos(p)) * 3.4 };
    legB = { x: -10 - sw * 7.5, y: -3 - Math.max(0, -Math.cos(p)) * 3.2 };
    hand = { x: 17 + Math.sin(p) * 2.2, y: -11 + Math.abs(sw) * 1.2 };
    srot = 0.08 + sw * 0.14;
    backH = { x: 3, y: -9.5 };
    scarfW = p + 0.7;
    bagBob = Math.cos(p * 2) * 1.1;
    bagSway = sw * 1.2;
  } else if (anim === 'windup') {
    bx = -2; by = 1; rot = -0.1; headRot = -0.04;
    hand = { x: 24, y: -15 }; srot = -0.12;
    slingMode = 'windup';
    // pulled pouch in body-local space (transform slingshot-local pouch (-20,-3.5))
    const cs = Math.cos(srot), sn = Math.sin(srot);
    backH = { x: hand.x + (-18.5) * cs - (-3.5) * sn, y: hand.y + (-18.5) * sn + (-3.5) * cs };
    legF = { x: 15, y: -3 }; legB = { x: -12, y: -3 };
    eyeMode = 'angry'; scarfW = 1.9; bagBob = -1; bagSway = -1.5;
  } else if (anim === 'attack') {
    bx = 5; by = 0; rot = 0.1; headRot = 0.05;
    hand = { x: 23, y: -13 }; srot = -0.18;
    slingMode = 'attack'; backH = { x: -13, y: -8 };
    legF = { x: 15, y: -3 }; legB = { x: -12, y: -3 };
    eyeMode = 'fierce'; scarfW = 2.6; bagBob = -1.8; bagSway = -2.5;
  } else if (anim === 'hit') {
    bx = -6; by = 1; rot = -0.17; headRot = -0.14;
    hand = { x: 15, y: -6 }; srot = 0.55; backH = { x: -14, y: -6 };
    legF = { x: 9, y: -3 }; legB = { x: -12, y: -3 };
    eyeMode = 'hit'; slingMode = 'droop'; scarfW = -1.2; bagBob = -2.4; bagSway = 2;
  } else if (anim === 'stagger') {
    bx = 0; by = 3; rot = 0.1; headRot = 0.15;
    hand = { x: 14, y: -4 }; srot = 0.72; backH = { x: -10, y: 0 };
    legF = { x: 9, y: -3 }; legB = { x: -9, y: -3 };
    eyeMode = 'dizzy'; slingMode = 'droop'; scarfW = 0.6; bagBob = 1.2; bagSway = 1;
  } else if (anim === 'spawn') {
    bx = 0; by = 4; rot = 0.06; headRot = 0.04;
    hand = { x: 16, y: -8 }; srot = 0.28; backH = { x: 2, y: -7 };
    scarfW = 0.6; bagBob = 1; smoke = true; sag = 2.5;
  }

  if (smoke) {
    ctx.save();
    ctx.translate(0, 2);
    smokePuffs(ctx, 0.92, 0.92);
    ctx.restore();
  }

  // scarf tails behind everything
  const neckX = -2 + bx;
  const neckY = -44 + by + bob * 0.5;
  const sw1 = Math.sin(scarfW) * 4.5;
  const sw2 = Math.cos(scarfW * 0.8) * 3.5;
  const tailLen = (anim === 'hit' || anim === 'spawn') ? 12 : 24;
  inkCurve(ctx, (c) => {
    c.moveTo(neckX, neckY);
    c.bezierCurveTo(neckX - 8, neckY + 2 + sw1 * 0.3, neckX - tailLen * 0.55, neckY - 3 - sw1 * 0.6, neckX - tailLen, neckY + 2 + sw1 * 0.7 + sw2);
  }, pal.acc, 4.8, 2.6);
  inkCurve(ctx, (c) => {
    c.moveTo(neckX - 1, neckY + 2);
    c.bezierCurveTo(neckX - 7, neckY + 7, neckX - tailLen * 0.4, neckY + 7 + sw2 * 0.5, neckX - tailLen * 0.82, neckY + 9 - sw1 * 0.5);
  }, pal.accD, 4.0, 2.5);
  curve(ctx, (c) => { c.moveTo(neckX - 3, neckY - 0.2); c.quadraticCurveTo(neckX - 11, neckY - 2.5 + sw1 * 0.2, neckX - tailLen + 4, neckY + 1 + sw1 * 0.6); }, pal.accL, 1.4);

  // legs
  const footBaseY = -23 + by + bob * 0.35;
  penjarahLeg(ctx, -2.5 + bx * 0.5, footBaseY + 3.5, legB.x, legB.y, pal, false);
  penjarahLeg(ctx, 3 + bx * 0.5, footBaseY + 3.5, legF.x, legF.y, pal, true);

  // body
  ctx.save();
  ctx.translate(bx, -23 + by + bob);
  ctx.rotate(rot);

  // money sack on back (pushed left so "Rp" stays readable beside the head)
  ctx.save();
  ctx.translate(-18.8 + bagSway, -19.5 + bagBob);
  ctx.rotate(-0.1 + bagSway * 0.015);
  // ruffle + knot
  poly(ctx, [[-4.5, -10.5], [-9.8, -16.5], [-3.2, -14.8], [-0.6, -19.5], [2.6, -14.6], [9.2, -16.8], [4.5, -10.2]], pal.sackL, 2.7);
  const sack = (c) => {
    c.moveTo(-4.2, -11);
    c.bezierCurveTo(-10, -9.5, -13, -3.5, -12.2, 2.5);
    c.bezierCurveTo(-11.6, 9.5, -6, 15, 0.5, 15);
    c.bezierCurveTo(7.5, 15, 13.6, 9.5, 13.2, 2.2);
    c.bezierCurveTo(12.8, -4.5, 9.5, -9.6, 4.2, -11);
    c.closePath();
  };
  ctx.beginPath(); sack(ctx); ctx.fillStyle = pal.sack; ctx.fill();
  ctx.save(); ctx.clip();
  oval(ctx, 4, 13, 13, 6, 0.1, pal.sackD, 0);
  oval(ctx, -4.5, -2, 4.6, 6.4, -0.4, pal.sackL, 0);
  curve(ctx, (c) => { c.moveTo(-9.5, 2); c.quadraticCurveTo(-8.5, 8, -4.5, 11.5); }, pal.sackD, 2.2);
  ctx.restore();
  ctx.beginPath(); sack(ctx); fp(ctx, null, 3.0);
  // rope band
  inkCurve(ctx, (c) => { c.moveTo(-5.8, -9.4); c.quadraticCurveTo(0, -6.5, 6, -9.4); }, pal.acc, 3.0, 2.1);
  // Rp label
  text(ctx, 'Rp', -0.2, 3.4, 15, '#fff1cc', INK, 2.8, { rot: -0.06 });
  // patch
  rr(ctx, 5.8, 7.4, 4.6, 4.6, 1, pal.sackD, 1.4);
  curve(ctx, (c) => { c.moveTo(5.8, 8.8); c.lineTo(10.4, 8.8); }, pal.sackL, 1.2);
  // little peeking coin
  oval(ctx, -8.2, 10.6, 2.6, 2.6, 0, '#ffd24a', 1.6);
  oval(ctx, -8.2, 10.6, 1.1, 1.1, 0, '#c48a16', 0);
  ctx.restore();

  // torso hoodie
  const torso = (c) => {
    c.moveTo(-8, 5);
    c.bezierCurveTo(-12, 0, -11.5, -12, -7, -19);
    c.bezierCurveTo(-4, -24, 4, -25, 8.5, -20);
    c.bezierCurveTo(12.5, -15, 12.5, -5, 10.5, 2);
    c.bezierCurveTo(8, 6.5, -3.5, 7.5, -8, 5);
    c.closePath();
  };
  ctx.beginPath(); torso(ctx); ctx.fillStyle = pal.hood; ctx.fill();
  ctx.save(); ctx.clip();
  oval(ctx, 6, 3, 10, 12, 0.2, pal.hoodD, 0);
  curve(ctx, (c) => { c.moveTo(-8, -14); c.quadraticCurveTo(-7, -20, -2, -22); }, pal.hoodL, 2.4);
  ctx.restore();
  ctx.beginPath(); torso(ctx); fp(ctx, null, 3.0);
  // hood bunch behind neck
  oval(ctx, -4, -20, 6.2, 4.2, -0.35, pal.hoodD, 2.6);
  curve(ctx, (c) => { c.moveTo(-7.5, -20.5); c.quadraticCurveTo(-4, -23.5, -0.5, -22); }, pal.hoodL, 1.4);
  // kangaroo pocket + drawstrings
  inkCurve(ctx, (c) => { c.moveTo(-4, 2.6); c.quadraticCurveTo(3, 4.2, 9, 1.4); }, pal.hoodD, 2.0, 0);
  inkCurve(ctx, (c) => { c.moveTo(5.2, -15.5); c.quadraticCurveTo(6.8, -12, 8.2, -10.6); }, pal.acc, 1.8, 0);
  inkCurve(ctx, (c) => { c.moveTo(2.8, -15.8); c.quadraticCurveTo(3.6, -13, 4.4, -11.4); }, pal.accL, 1.6, 0);
  oval(ctx, 8.2, -10.5, 1.3, 1.6, 0, pal.acc, 1.2);
  oval(ctx, 4.4, -11.3, 1.3, 1.6, 0, pal.accL, 1.2);
  curve(ctx, (c) => { c.moveTo(5, 3.6); c.lineTo(8.5, 2.6); }, '#2a2a18', 1.4);

  // back arm (draw before head; reaches pouch during windup)
  const shB = { x: -3.5, y: -16.5 };
  let elB, handB = backH;
  if (anim === 'windup') {
    elB = { x: (shB.x + handB.x) / 2 + 1.5, y: -5.5 };
  } else if (anim === 'attack' || anim === 'hit') {
    elB = { x: (shB.x + handB.x) / 2 - 1, y: -13 };
  } else {
    elB = { x: (shB.x + handB.x) / 2 - 1.5, y: -8 };
  }
  inkLine(ctx, [[shB.x, shB.y], [elB.x, elB.y], [handB.x, handB.y]], pal.hoodD, 4.6, 2.6);
  // cuff
  const bdx = handB.x - elB.x, bdy = handB.y - elB.y, bl = Math.hypot(bdx, bdy) || 1;
  strokeLine(ctx, [[handB.x - (bdx / bl) * 3.4, handB.y - (bdy / bl) * 3.4], [handB.x - (bdx / bl) * 1.8, handB.y - (bdy / bl) * 1.8]], pal.acc, 4.8, 2.2);
  oval(ctx, handB.x, handB.y, 3.2, 3.2, 0, pal.skin, 2.3);

  // --- head
  ctx.save();
  ctx.translate(4, -24);
  ctx.rotate(headRot);

  // ear + hair tuft
  oval(ctx, -10.6, 0.4, 3.3, 4.0, -0.15, pal.skin, 2.6);
  curve(ctx, (c) => { c.moveTo(-11.4, 1); c.quadraticCurveTo(-9.6, 1.6, -11.2, 2.6); }, pal.accD, 1.3);
  poly(ctx, [[-10.2, -3.2], [-12.6, -5.8], [-8.8, -5.6], [-8.3, -10], [-4.6, -8.4], [-4, -12.2], [-0.8, -9.2], [-1.6, -4]], '#2a2320', 2.4);

  // face
  const face = (c) => {
    c.moveTo(-10.5, -3);
    c.bezierCurveTo(-9.5, -9.5, -2.5, -11.5, 4, -10.5);
    c.bezierCurveTo(9.5, -9.5, 12, -4.5, 13.5, 0.5);
    c.bezierCurveTo(15, 5.5, 11, 10, 5, 11.2);
    c.bezierCurveTo(-1.5, 12.5, -8.5, 10, -10.4, 4);
    c.closePath();
  };
  ctx.beginPath(); face(ctx); ctx.fillStyle = pal.skin; ctx.fill();
  ctx.save(); ctx.clip();
  oval(ctx, 7, 8, 6, 3.4, 0, pal.skinL, 0);
  curve(ctx, (c) => { c.moveTo(-7.5, -6); c.quadraticCurveTo(-6, -9.5, -2.5, -9.8); }, pal.skinL, 1.7);
  ctx.restore();
  ctx.beginPath(); face(ctx); fp(ctx, null, 3.0);

  // mask band across the eyes
  const mask = (c) => {
    c.moveTo(-11.6, -5.2);
    c.bezierCurveTo(-4.5, -8.6, 5.5, -8.4, 12.4, -4.4);
    c.lineTo(12.8, -0.2);
    c.bezierCurveTo(6, 1.8, -3.5, 1.6, -11.2, 3.2);
    c.lineTo(-12.6, -0.6);
    c.closePath();
  };
  ctx.beginPath(); mask(ctx); fp(ctx, pal.mask, 2.6);
  // mask knot tails fluttering back
  poly(ctx, [[-11.4, -2.2], [-19, -4.5], [-15.6, 0.2], [-20.5, 3.2], [-11, 2]], pal.acc, 2.2);
  curve(ctx, (c) => { c.moveTo(-13, -1.8); c.lineTo(-16.4, -2.8); }, pal.accL, 1.2);

  // eyes inside mask
  if (eyeMode === 'hit') {
    strokeLine(ctx, [[-1.4, -5.8], [3.2, -3.3], [-1.4, -1.2]], '#fff3d2', 2.2, 0);
    strokeLine(ctx, [[10.4, -5.8], [5.8, -3.4], [10.4, -1.2]], '#fff3d2', 2.2, 0);
  } else if (eyeMode === 'dizzy') {
    for (const ex of [0.6, 7.2]) {
      oval(ctx, ex, -3.5, 3.6, 3.2, 0, '#fff3d2', 1.8);
      inkCurve(ctx, (c) => { c.moveTo(ex - 1.6, -3.4); c.bezierCurveTo(ex - 1.6, -5.8, ex + 1.8, -5.8, ex + 1.8, -3.4); c.bezierCurveTo(ex + 1.8, -1.4, ex - 1, -1.4, ex - 1, -2.8); }, INK, 1.3, 0);
    }
  } else {
    const narrow = eyeMode === 'angry' || eyeMode === 'fierce';
    const ry = narrow ? 2.4 : 3.3;
    oval(ctx, 0.8, -3.5, 3.9, ry, -0.08, '#fff6dc', 1.9);
    oval(ctx, 7.6, -3.8, 3.7, ry, 0.08, '#fff6dc', 1.9);
    oval(ctx, 2.4, -3.2, 1.9, 1.9, 0, '#181016', 0);
    oval(ctx, 9.2, -3.5, 1.9, 1.9, 0, '#181016', 0);
    oval(ctx, 1.7, -3.9, 0.7, 0.7, 0, '#fff', 0);
    oval(ctx, 8.5, -4.2, 0.7, 0.7, 0, '#fff', 0);
    if (narrow) {
      strokeLine(ctx, [[-3.4, -5.8], [4.4, -4.2]], INK, 2.0, 0);
      strokeLine(ctx, [[11.6, -5.8], [4.2, -4.3]], INK, 2.0, 0);
    }
  }

  // nose: cheeky pointy nose poking out right
  inkCurve(ctx, (c) => { c.moveTo(8.6, -1); c.quadraticCurveTo(16, -1.6, 17.8, 2.2); c.quadraticCurveTo(16, 5.2, 11.4, 4.4); }, pal.skin, 4.0, 2.6);
  oval(ctx, 17.2, 2.1, 2.8, 2.4, 0.1, pal.skinL, 2.2);
  // smirk + gold tooth
  inkCurve(ctx, (c) => { c.moveTo(2.6, 7.2); c.quadraticCurveTo(8.2, 9.6, 12.2, 5.6); }, INK, 2.1, 0);
  rr(ctx, 8.6, 6.6, 2.2, 2.6, 0.6, '#ffd24a', 1.1);
  // thin sneaky mustache
  inkCurve(ctx, (c) => { c.moveTo(4.4, 4.6); c.quadraticCurveTo(8.2, 5.8, 11.6, 4.1); }, '#32251f', 1.8, 0);

  // peci cap
  ctx.save();
  ctx.translate(0.8, -10.2);
  ctx.rotate(-0.1);
  const peci = (c) => {
    c.moveTo(-10.2, 0.2);
    c.quadraticCurveTo(-9.8, -11.4, -6.8, -12.6);
    c.quadraticCurveTo(0.6, -14.6, 7.2, -12.4);
    c.quadraticCurveTo(10, -10.8, 10.2, 0.2);
    c.quadraticCurveTo(0, 2.6, -10.2, 0.2);
    c.closePath();
  };
  ctx.beginPath(); peci(ctx); ctx.fillStyle = pal.peci; ctx.fill();
  ctx.save(); ctx.clip();
  curve(ctx, (c) => { c.moveTo(-5.8, -10.8); c.quadraticCurveTo(1, -11.2, 6.4, -8.4); }, pal.peciHi, 2.4);
  ctx.restore();
  ctx.beginPath(); peci(ctx); fp(ctx, null, 2.8);
  // velvet band with tiny gold pip
  inkCurve(ctx, (c) => { c.moveTo(-9.8, -1.4); c.quadraticCurveTo(0, 0.8, 9.8, -1.4); }, pal.acc, 2.8, 1.8);
  oval(ctx, 0.4, -4.6, 1.5, 1.5, 0, pal.accL, 1.2);
  ctx.restore();

  ctx.restore(); // head

  // --- front arm + slingshot
  const S = { x: 6.2, y: -16.8 };
  const dx = hand.x - S.x, dy = hand.y - S.y, dl = Math.hypot(dx, dy) || 1;
  let px = -dy / dl, py = dx / dl;
  if (px < 0) { px = -px; py = -py; }
  const E = { x: (S.x + hand.x) / 2 + px * 4.8, y: (S.y + hand.y) / 2 + py * 4.8 };
  inkLine(ctx, [[S.x, S.y], [E.x, E.y], [hand.x, hand.y]], pal.hood, 5.4, 2.8);
  curve(ctx, (c) => { c.moveTo(S.x + 0.8, S.y - 1.2); c.lineTo(E.x, E.y - 1.3); }, pal.hoodL, 1.5);
  const cdx = hand.x - E.x, cdy = hand.y - E.y, cl = Math.hypot(cdx, cdy) || 1;
  strokeLine(ctx, [[hand.x - (cdx / cl) * 3.8, hand.y - (cdy / cl) * 3.8], [hand.x - (cdx / cl) * 2.2, hand.y - (cdy / cl) * 2.2]], pal.acc, 5.6, 2.3);

  ctx.save();
  ctx.translate(hand.x, hand.y);
  ctx.rotate(srot);
  drawSlingshot(ctx, pal, slingMode, srot, { sag });
  ctx.restore();
  oval(ctx, hand.x, hand.y, 3.5, 3.5, 0, pal.skin, 2.5);
  curve(ctx, (c) => { c.moveTo(hand.x - 1.2, hand.y + 0.2); c.lineTo(hand.x + 1.1, hand.y - 0.7); }, pal.skinL, 1.2);

  ctx.restore(); // body

  // --- root effects
  if (anim === 'hit') {
    actionBurst(ctx, -27, -54, 8.5, 0.5, '#fff3c4');
    strokeLine(ctx, [[-31, -69], [-36, -76]], '#fff3d6', 2.2, 2.0);
    strokeLine(ctx, [[-18, -75], [-20, -82]], '#fff3d6', 2.2, 2.0);
  } else if (anim === 'stagger') {
    dizzyStars(ctx, 3, -86, 15, 4.2, 1.4 + frame, 3, 5.2);
  } else if (anim === 'spawn') {
    oval(ctx, -20, -1.2, 5.0, 4.0, 0, '#f1ece3', 2.4);
    oval(ctx, 28, -0.4, 4.4, 3.6, 0, '#f1ece3', 2.4);
  }
}

/* =========================================================================
   GRUNT 3 — OKNUM PERISAI (shield brute, ~82px)
   ========================================================================= */

const PERISAI_PAL = [
  { suit: '#25232c', suitHi: '#3d3948', suitD: '#18161d', tie: '#f0b42c', tieD: '#a97414', tieHi: '#ffe27a', shirt: '#f4f0e6', skin: '#c4895a', skinHi: '#e0a878', skinD: '#99623c', band: '#c8261f', shield: '#e2a71f', shieldL: '#f8cc49', shieldD: '#a06a12', shieldHi: '#ffe58a', stamp: '#c4261d', hair: '#221b22' },
  { suit: '#2c2c36', suitHi: '#484856', suitD: '#1b1b23', tie: '#f6bf3a', tieD: '#b37c15', tieHi: '#ffe891', shirt: '#f4f0e6', skin: '#b47b50', skinHi: '#d59f73', skinD: '#875735', band: '#d23424', shield: '#e7ad24', shieldL: '#fcd252', shieldD: '#a56f14', shieldHi: '#ffe991', stamp: '#c4261d', hair: '#2a2228' },
  { suit: '#231f2a', suitHi: '#3b3549', suitD: '#16131c', tie: '#e9c34c', tieD: '#9c7615', tieHi: '#ffef9e', shirt: '#f4f0e6', skin: '#c99166', skinHi: '#e7b88e', skinD: '#9c6944', band: '#b8201c', shield: '#dea21b', shieldL: '#f6c640', shieldD: '#9a6410', shieldHi: '#ffe281', stamp: '#c4261d', hair: '#1d181f' },
];

function perisaiLeg(ctx, hipX, footX, footY, pal, front) {
  const hipY = -20;
  const kx = hipX + (footX - hipX) * 0.3;
  const ky = (hipY + footY) / 2;
  inkLine(ctx, [[hipX, hipY], [kx, ky], [footX - 1, footY - 3.6]], front ? pal.suit : pal.suitD, 10.6, 3.0);
  // trouser crease
  if (front) curve(ctx, (c) => { c.moveTo(hipX + 1, hipY + 4); c.lineTo(kx + 2, ky - 1); }, pal.suitHi, 1.8);
  // shiny shoe
  oval(ctx, footX + 4.4, footY, 9.4, 4.2, 0.02, '#1a161b', 3.0);
  oval(ctx, footX + 5.2, footY - 1.5, 4.4, 1.4, -0.05, '#655b6b', 0);
  curve(ctx, (c) => { c.moveTo(footX - 2.6, footY + 2.9); c.lineTo(footX + 11.4, footY + 2.9); }, '#463d49', 1.8);
}

function drawPerisaiShield(ctx, pal, variant) {
  // origin = shield centre. ~45 wide x 62 tall.
  const shape = (c) => {
    c.moveTo(-18.5, -29.5);
    c.bezierCurveTo(-9, -33, 9, -33, 18.5, -29.5);
    c.bezierCurveTo(22.5, -28, 24, -22, 24, -14);
    c.lineTo(23, 16);
    c.bezierCurveTo(22, 25, 12, 30.5, 0, 32);
    c.bezierCurveTo(-12, 30.5, -22, 25, -23, 16);
    c.lineTo(-24, -14);
    c.bezierCurveTo(-24, -22, -22.5, -28, -18.5, -29.5);
    c.closePath();
  };
  // drop/shadow shape behind for embossed depth
  ctx.save();
  ctx.translate(-1.4, 1.8);
  ctx.beginPath(); shape(ctx); ctx.fillStyle = '#7a4a0a'; ctx.fill();
  ctx.restore();
  ctx.beginPath(); shape(ctx); ctx.fillStyle = pal.shield; ctx.fill();
  ctx.save(); ctx.clip();
  // left highlight slab
  poly(ctx, [[-26, -34], [-6, -34], [-13, 34], [-28, 34]], pal.shieldL, 0);
  // right shade slab
  poly(ctx, [[11, -34], [28, -34], [28, 34], [16, 34]], pal.shieldD, 0);
  oval(ctx, -8, -19, 8, 13, 0.25, 'rgba(255,255,255,0.24)', 0);
  // embossed inner plate
  ctx.beginPath();
  ctx.moveTo(-15.5, -25.5);
  ctx.bezierCurveTo(-7, -28, 7, -28, 15.5, -25.5);
  ctx.bezierCurveTo(18.6, -24.4, 19.6, -20, 19.6, -14);
  ctx.lineTo(18.8, 14.5);
  ctx.bezierCurveTo(18, 21.5, 9.5, 25.6, 0, 26.8);
  ctx.bezierCurveTo(-9.5, 25.6, -18, 21.5, -18.8, 14.5);
  ctx.lineTo(-19.6, -14);
  ctx.bezierCurveTo(-19.6, -20, -18.6, -24.4, -15.5, -25.5);
  ctx.closePath();
  fp(ctx, '#f2bf32', 3.0, '#8a5a10');
  // inner shine
  curve(ctx, (c) => { c.moveTo(-13.6, -22.2); c.quadraticCurveTo(-16.4, -12, -15.8, 0); }, pal.shieldHi, 2.2);
  curve(ctx, (c) => { c.moveTo(12.6, 18); c.quadraticCurveTo(8, 23.2, 0.5, 24.4); }, '#b57a14', 2.0);
  // red stamp ring (with circular seal band)
  oval(ctx, 0.6, 0.8, 15.6, 15.6, 0, 'rgba(255,246,218,0.55)', 2.8, pal.stamp);
  oval(ctx, 0.6, 0.8, 13.2, 13.2, 0, null, 1.6, pal.stamp);
  // stamp text PROYEK — condensed so all 6 letters fit inside the seal
  ctx.save();
  ctx.translate(0.6, 1.3);
  ctx.rotate(-0.14);
  ctx.scale(0.56, 1);
  text(ctx, 'PROYEK', 0, 0, 9.4, pal.stamp, null, 0, { font: '"Arial Black", Impact, sans-serif' });
  ctx.restore();
  // tiny star on top, serial bar below
  star(ctx, 0.6, -10.6, 5, 2.5, 1.1, -0.14, pal.stamp, 0);
  rr(ctx, -6.6, 9.6, 14, 2.4, 1.1, pal.stamp, 0);
  // circular micro text ticks around the seal (reads as stamp lettering)
  for (let i = 0; i < 14; i++) {
    const a = i * TAU / 14 + 0.15;
    const rx = 0.6 + Math.cos(a) * 12.1, ry = 0.8 + Math.sin(a) * 12.1;
    ctx.save(); ctx.translate(rx, ry); ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = pal.stamp; ctx.fillRect(-0.75, -0.55, 1.5, 1.1);
    ctx.restore();
  }
  // diagonal embossed stamp scratches (distressed)
  curve(ctx, (c) => { c.moveTo(-10, -6); c.lineTo(-6, -8.4); c.moveTo(5.6, 7.6); c.lineTo(10, 5.6); }, pal.stamp, 1.3);
  // rivets on rim
  for (const [rx, ry] of [[-17.8, -22], [17.8, -22], [-19.6, -8], [19.6, -8], [-19.2, 10], [19.2, 10], [-11.5, 22.4], [11.5, 22.4]]) {
    oval(ctx, rx, ry, 1.9, 1.9, 0, pal.shieldHi, 1.7);
  }
  // variant flair: top ridge emblem
  if (variant === 1) {
    rr(ctx, -6, -28.6, 12, 3.6, 1.2, pal.suit, 1.6);
  } else if (variant === 2) {
    poly(ctx, [[-8, -28.5], [0, -31], [8, -28.5], [0, -25.8]], pal.stamp, 1.6);
  }
  ctx.restore();
  ctx.beginPath(); shape(ctx); fp(ctx, null, 3.6);
  // rim highlight glint
  curve(ctx, (c) => { c.moveTo(-20, -21.5); c.quadraticCurveTo(-21, -13, -20.6, -6); }, 'rgba(255,255,255,0.7)', 2.2);
  // small rim nicks
  curve(ctx, (c) => { c.moveTo(20.5, 4); c.lineTo(23, 6.2); c.moveTo(-19.6, 30.6); c.lineTo(-23.2, 33.4); c.moveTo(11.6, -33.4); c.lineTo(13.8, -36.2); }, pal.shield, 2.2, 0);
}

function drawPerisai(ctx, variant, anim, frame) {
  const vIdx = ((variant % 3) + 3) % 3;
  const pal = PERISAI_PAL[vIdx];
  const p = (frame / 4) * TAU;
  let bob = 0, bx = 0, by = 0, rot = 0, headRot = 0, mouth = 'scowl', brow = 0;
  let legF = { x: 15, y: -3 }, legB = { x: -16, y: -3 };
  let shDx = 0, shDy = 0, shRot = 0;
  let backH = { x: -24, y: -4 }, glintOn = false, smoke = false, bash = false, dizzy = false;

  if (anim === 'idle') {
    bob = frame ? 0.9 : -0.3;
    shDy = frame ? -0.5 : 0.2;
    mouth = 'scowl';
  } else if (anim === 'walk') {
    const sw = Math.sin(p);
    bob = -Math.abs(Math.sin(p)) * 2.0 + 0.6;
    bx = Math.sin(p) * 1.4;
    rot = sw * 0.045;
    legF = { x: 14 + sw * 4.5, y: -3 - Math.max(0, Math.cos(p)) * 4.4 };
    legB = { x: -16 - sw * 4.5, y: -3 - Math.max(0, -Math.cos(p)) * 4.4 };
    shDy = Math.abs(Math.sin(p)) * 1.2 - 0.4;
    shRot = -sw * 0.035;
    backH = { x: -25 + sw * 4, y: -5 + Math.abs(sw) * 1.5 };
  } else if (anim === 'windup') {
    bx = -4; by = 1.2; rot = -0.12; headRot = -0.05;
    shDx = -7; shDy = -1.5; shRot = -0.27;
    glintOn = true; brow = 1; mouth = 'grit';
    legF = { x: 16, y: -3 }; legB = { x: -18, y: -3 };
    backH = { x: -27, y: -9 };
  } else if (anim === 'attack') {
    bx = 8; by = 0; rot = 0.16; headRot = 0.06;
    shDx = 13; shDy = -2; shRot = -0.1;
    bash = true; brow = 1; mouth = 'shout';
    legF = { x: 19, y: -3 }; legB = { x: -17, y: -3 };
    backH = { x: -28, y: -2 };
  } else if (anim === 'hit') {
    bx = -6; by = 1; rot = -0.16; headRot = -0.13;
    shDx = -4; shDy = 2; shRot = 0.1;
    mouth = 'ouch'; brow = -1;
    legF = { x: 12, y: -3 }; legB = { x: -18, y: -3 };
    backH = { x: -26, y: -8 };
  } else if (anim === 'stagger') {
    bx = 0; by = 3; rot = 0.1; headRot = 0.12;
    shDx = 2; shDy = 1.5; shRot = 0.3;
    mouth = 'dizzy'; dizzy = true;
    legF = { x: 14, y: -3 }; legB = { x: -15, y: -3 };
    backH = { x: -22, y: -1 };
  } else if (anim === 'spawn') {
    bx = 0; by = 5; rot = 0.04; headRot = 0.03;
    shDx = 0; shDy = 0.8; shRot = 0.02;
    mouth = 'scowl'; smoke = true; glintOn = true;
    legF = { x: 15, y: -3 }; legB = { x: -16, y: -3 };
  }

  if (smoke) {
    ctx.save();
    ctx.translate(0, 2);
    smokePuffs(ctx, 1.0, 1.02);
    ctx.restore();
  }

  // legs
  perisaiLeg(ctx, -10 + bx * 0.5, legB.x, legB.y, pal, false);
  perisaiLeg(ctx, 8 + bx * 0.5, legF.x, legF.y, pal, true);

  // body
  ctx.save();
  ctx.translate(bx, -24 + by + bob);
  ctx.rotate(rot);

  // --- back arm (behind torso)
  const shB = { x: -18, y: -28 };
  const elB = { x: (shB.x + backH.x) / 2 - 4, y: (shB.y + backH.y) / 2 + 1 };
  inkLine(ctx, [[shB.x, shB.y], [elB.x, elB.y], [backH.x, backH.y]], pal.suitD, 10.2, 3.0);
  // armband on upper arm
  const abx = elB.x * 0.35 + shB.x * 0.65, aby = elB.y * 0.35 + shB.y * 0.65;
  const adx = elB.x - shB.x, ady = elB.y - shB.y, al = Math.hypot(adx, ady) || 1;
  const anx = -ady / al, any = adx / al;
  ctx.save();
  ctx.translate(abx, aby);
  ctx.rotate(Math.atan2(ady, adx));
  rr(ctx, -3.3, -7.2, 6.6, 14.4, 1.6, pal.band, 2.4);
  curve(ctx, (c) => { c.moveTo(-3.1, 0); c.lineTo(3.1, 0); }, '#ffd66b', 1.8);
  ctx.restore();
  // fist
  oval(ctx, backH.x, backH.y, 5.4, 5.2, 0.1, pal.skin, 2.8);
  curve(ctx, (c) => { c.moveTo(backH.x - 2.4, backH.y - 0.6); c.lineTo(backH.x + 1.6, backH.y - 1.4); }, pal.skinHi, 1.5);

  // --- torso
  const torso = (c) => {
    c.moveTo(-24, 5);
    c.bezierCurveTo(-31, -4, -32, -24, -27, -34);
    c.bezierCurveTo(-22, -42, 2, -44, 14, -40);
    c.bezierCurveTo(24, -36, 25, -20, 22, -6);
    c.bezierCurveTo(18, 4, 10, 7, -2, 7);
    c.bezierCurveTo(-12, 8, -20, 7, -24, 5);
    c.closePath();
  };
  ctx.beginPath(); torso(ctx); ctx.fillStyle = pal.suit; ctx.fill();
  ctx.save(); ctx.clip();
  oval(ctx, -2, 8, 30, 9, 0, pal.suitD, 0);
  curve(ctx, (c) => { c.moveTo(-25, -29); c.quadraticCurveTo(-16, -38, -2, -39); }, pal.suitHi, 3.0);
  curve(ctx, (c) => { c.moveTo(10, -37); c.quadraticCurveTo(20, -31, 21, -20); }, pal.suitHi, 2.0);
  ctx.restore();
  ctx.beginPath(); torso(ctx); fp(ctx, null, 3.2);
  // shirt V
  poly(ctx, [[-1, -41], [11, -39], [12.5, -27], [6.5, -16], [0, -28]], pal.shirt, 2.5);
  curve(ctx, (c) => { c.moveTo(9.6, -35); c.lineTo(9, -27); }, '#d6cebc', 1.6);
  // lapels
  poly(ctx, [[-14, -40], [-1, -41], [-3.5, -27], [-10, -21], [-15, -31]], '#322e3c', 2.4);
  poly(ctx, [[12, -39], [19.5, -32], [14.5, -18], [11, -22], [12.5, -29]], '#322e3c', 2.4);
  curve(ctx, (c) => { c.moveTo(-12.5, -36); c.lineTo(-8, -26); }, '#514a5f', 1.3);
  // gold tie
  poly(ctx, [[3.4, -39.5], [8, -39], [9, -34.5], [6.2, -32.5], [2.8, -34.6]], pal.tie, 2.2);
  poly(ctx, [[4.6, -32.5], [7.8, -32.5], [10.4, -21], [6.8, -15.8], [3.6, -21]], pal.tie, 2.2);
  curve(ctx, (c) => { c.moveTo(6, -30); c.quadraticCurveTo(7.2, -24, 6.6, -19); }, pal.tieHi, 1.5);
  curve(ctx, (c) => { c.moveTo(8.4, -29); c.lineTo(9.2, -22); }, pal.tieD, 1.2);
  // buttons
  oval(ctx, 16.4, -18.5, 1.7, 1.7, 0, '#e9b43a', 1.4);
  oval(ctx, 14.8, -9.5, 1.7, 1.7, 0, '#e9b43a', 1.4);
  // lapel pin
  oval(ctx, -6.5, -31.5, 1.6, 1.6, 0, pal.band, 1.2);

  // --- head (sits high so the scowl shows above the shortened shield)
  ctx.save();
  ctx.translate(4.5, -45.5);
  ctx.rotate(headRot);
  // thick neck/collar behind jaw
  inkLine(ctx, [[-1, 10], [-3, 20]], pal.skinD, 9.5, 3.2);
  // ear
  oval(ctx, -12.2, 0, 3.6, 4.4, -0.1, pal.skin, 2.8);
  curve(ctx, (c) => { c.moveTo(-13, 0.6); c.quadraticCurveTo(-11, 1.2, -12.8, 2.2); }, pal.skinD, 1.4);
  // earpiece coil
  inkCurve(ctx, (c) => { c.moveTo(-13.6, 2.2); c.bezierCurveTo(-18, 5, -12.6, 8, -16.5, 11); }, '#e9b43a', 1.6, 1.0);
  // face
  const face = (c) => {
    c.moveTo(-12, -5.5);
    c.bezierCurveTo(-11, -12, -3.5, -14.5, 5, -13.5);
    c.bezierCurveTo(12, -12.5, 15.5, -7, 16, 0);
    c.bezierCurveTo(16.8, 6.8, 13, 12.8, 5, 13.8);
    c.bezierCurveTo(-3.5, 14.8, -11.8, 11.8, -13, 5);
    c.bezierCurveTo(-13.6, 1.2, -13, -2.5, -12, -5.5);
    c.closePath();
  };
  ctx.beginPath(); face(ctx); ctx.fillStyle = pal.skin; ctx.fill();
  ctx.save(); ctx.clip();
  oval(ctx, -5, 11.2, 11, 5, 0, pal.skinD, 0);
  oval(ctx, 7.8, -3, 6, 4, -0.2, pal.skinHi, 0);
  curve(ctx, (c) => { c.moveTo(0, 12.2); c.quadraticCurveTo(6, 14.2, 11.4, 11); }, 'rgba(40,22,12,0.28)', 2.2);
  ctx.restore();
  ctx.beginPath(); face(ctx); fp(ctx, null, 3.1);
  // jaw stubble dots
  for (const [sx, sy] of [[-5, 8.4], [-1, 10.4], [3.4, 9.2], [-7.5, 6.8]]) oval(ctx, sx, sy, 0.95, 0.95, 0, 'rgba(30,20,15,0.45)', 0);

  // hair / headgear
  if (vIdx === 1) {
    // black peci
    poly(ctx, [[-10.5, -7.4], [10.5, -9], [9, -21.5], [-7.6, -20.6]], '#241d28', 2.9);
    curve(ctx, (c) => { c.moveTo(-6.6, -18.2); c.lineTo(6.6, -19); }, '#4e4158', 1.8);
    inkCurve(ctx, (c) => { c.moveTo(-9.6, -9.4); c.lineTo(9.6, -10.8); }, pal.tie, 2.4, 1.6);
  } else {
    // slick hair sweep
    const hair = (c) => {
      c.moveTo(-12.4, -4);
      c.bezierCurveTo(-13.4, -11.5, -6, -16.2, 2.4, -16.4);
      c.bezierCurveTo(9.4, -16.4, 15.2, -12.6, 16.2, -6.8);
      c.bezierCurveTo(11, -10.2, 3.6, -10.8, -2.6, -8.2);
      c.bezierCurveTo(-6, -7, -9, -5.6, -12.4, -4);
      c.closePath();
    };
    ctx.beginPath(); hair(ctx); fp(ctx, pal.hair, 2.8);
    curve(ctx, (c) => { c.moveTo(-6, -11.4); c.quadraticCurveTo(2, -14.4, 9.4, -11.6); }, '#5a4a5e', 2.0);
    if (vIdx === 2) {
      // scar across brow
      strokeLine(ctx, [[-7, -8.6], [-1, -1.8]], '#8f4f3e', 1.8, 0);
      strokeLine(ctx, [[-5.8, -1.8], [0, -8.2]], '#8f4f3e', 1.2, 0);
    }
  }
  // variant 0: gold-rimmed flat-top? tiny gold ear stud instead
  if (vIdx === 0) oval(ctx, -12.2, 3.8, 1.3, 1.3, 0, pal.tie, 1.1);

  // sunglasses
  ctx.save();
  if (mouth === 'dizzy') ctx.rotate(0.1);
  const shades = (c) => {
    c.moveTo(-11.5, -4.6);
    c.bezierCurveTo(-5, -7.4, 6, -7.2, 16, -4);
    c.lineTo(16.4, 0.4);
    c.bezierCurveTo(12, 3.4, 5.5, 3.6, 2.2, 0.8);
    c.bezierCurveTo(-0.5, 3.8, -7.5, 4, -11.6, 0.8);
    c.closePath();
  };
  ctx.beginPath(); shades(ctx); fp(ctx, '#151218', 2.8);
  // gold bridge
  inkCurve(ctx, (c) => { c.moveTo(1.6, -4.6); c.quadraticCurveTo(4, -5.6, 6.6, -4.4); }, pal.tie, 1.8, 1.2);
  // reflections
  poly(ctx, [[-8.4, -3.4], [-4.6, -4.2], [-7.6, 0.8], [-10, 0.2]], '#fff8dc', 0);
  poly(ctx, [[5.2, -3], [9, -3.4], [6.2, 1.4], [3.6, 0.6]], '#fff8dc', 0);
  if (mouth === 'dizzy') {
    inkCurve(ctx, (c) => { c.moveTo(4.4, -4.6); c.lineTo(8.2, -0.4); c.lineTo(11.4, -4); c.lineTo(13.6, 0.6); }, '#fff3c4', 1.5, 0);
  }
  ctx.restore();

  // nose
  oval(ctx, 9.8, 3.6, 4.8, 3.9, 0.05, pal.skin, 2.6);
  oval(ctx, 8.8, 2.4, 1.7, 1.1, -0.2, pal.skinHi, 0);
  curve(ctx, (c) => { c.moveTo(8, 5.8); c.quadraticCurveTo(10, 6.8, 12, 5.8); }, pal.skinD, 1.4);

  // mouth per mode
  if (mouth === 'shout') {
    oval(ctx, 4.6, 9.6, 5.6, 3.8, 0.04, '#4f161b', 2.3);
    poly(ctx, [[1.4, 8.2], [7.4, 8.2], [6.8, 10.5], [2, 10.5]], '#fff4dc', 1.5);
    oval(ctx, 4.6, 12, 3.0, 1.6, 0, '#d25454', 0);
  } else if (mouth === 'ouch') {
    oval(ctx, 4.2, 9.6, 3.8, 3.0, 0.1, '#4f161b', 2.2);
    poly(ctx, [[1.8, 7.6], [7, 7.6], [6.4, 9.4], [2.2, 9.4]], '#fff4dc', 1.4);
  } else if (mouth === 'grit') {
    rr(ctx, -1, 7.8, 12, 4.2, 1.6, '#fff4dc', 2.2);
    curve(ctx, (c) => { c.moveTo(1.8, 8); c.lineTo(1.8, 11.8); c.moveTo(4.8, 8); c.lineTo(4.8, 11.8); c.moveTo(7.8, 8); c.lineTo(7.8, 11.8); }, INK, 1.2);
    oval(ctx, 0.8, 9.6, 1.2, 1.2, 0, '#ffd24a', 0);
  } else if (mouth === 'dizzy') {
    inkCurve(ctx, (c) => { c.moveTo(-0.5, 9.6); c.quadraticCurveTo(2, 11, 4.4, 9.4); c.quadraticCurveTo(7, 11.2, 10, 9.2); }, INK, 2.2, 0);
    oval(ctx, 7.6, 11.6, 2.4, 2.0, 0.2, '#e0605c', 1.8);
  } else {
    // heavy scowl
    inkCurve(ctx, (c) => { c.moveTo(-1, 10.2); c.quadraticCurveTo(4, 7.6, 10.8, 9.8); }, INK, 2.4, 0);
    rr(ctx, 4.4, 8.4, 2.4, 2.8, 0.6, '#ffd24a', 1.4);
    curve(ctx, (c) => { c.moveTo(-2.6, 11.6); c.lineTo(-0.6, 10.6); c.moveTo(12.2, 11.2); c.lineTo(10.6, 10.2); }, INK, 1.8);
  }
  // brow furrow
  curve(ctx, (c) => { c.moveTo(3.4, -7.8); c.quadraticCurveTo(6, -6.6 + brow * 0.4, 8, -7.8); c.moveTo(10.4, -7.8); c.quadraticCurveTo(12.4, -6.8, 14.4, -8.2); }, INK, 1.6);

  ctx.restore(); // head

  // --- front arm reaching to shield grip
  const S = { x: 16, y: -30 };
  const handS = { x: 25 + shDx * 0.55, y: -18 + shDy * 0.55 };
  const E = { x: (S.x + handS.x) / 2 + 5.5, y: (S.y + handS.y) / 2 + 1.5 };
  inkLine(ctx, [[S.x, S.y], [E.x, E.y], [handS.x, handS.y]], pal.suit, 10.4, 3.0);
  curve(ctx, (c) => { c.moveTo(S.x + 2, S.y - 2.4); c.lineTo(E.x - 0.4, E.y - 2); }, pal.suitHi, 2.0);
  // shirt cuff
  const cdx = handS.x - E.x, cdy = handS.y - E.y, cl = Math.hypot(cdx, cdy) || 1;
  strokeLine(ctx, [[handS.x - (cdx / cl) * 4.2, handS.y - (cdy / cl) * 4.2], [handS.x - (cdx / cl) * 2.2, handS.y - (cdy / cl) * 2.2]], pal.shirt, 9.8, 2.6);
  // hand gripping shield
  oval(ctx, handS.x + 1, handS.y - 0.5, 5.6, 5.2, 0.2, pal.skin, 2.8);
  curve(ctx, (c) => { c.moveTo(handS.x - 2, handS.y - 1); c.lineTo(handS.x + 2.4, handS.y - 2); }, pal.skinHi, 1.5);

  // --- shield (vertically compacted so head, tie and lapels stay readable)
  ctx.save();
  ctx.translate(31 + shDx, -2.5 + shDy);
  ctx.rotate(shRot);
  ctx.scale(1, 0.82);
  drawPerisaiShield(ctx, pal, vIdx);
  if (glintOn) {
    ctx.save();
    ctx.scale(1, 1 / 0.82);
    glint(ctx, -17.5, -31, 9.2, 0.3);
    curve(ctx, (c) => { c.moveTo(-25, -19); c.lineTo(-29.5, -23); c.moveTo(-12, -39); c.lineTo(-14, -44); }, '#fff3c4', 1.8);
    ctx.restore();
  }
  ctx.restore();

  ctx.restore(); // body

  // --- root effects
  if (bash) {
    // shield-slam impact star at front foot level + motion arcs
    actionBurst(ctx, 77, -11, 12, 0.25, '#fff3c4');
    actionBurst(ctx, 70, -2, 6.5, 0.6, '#ffcf4a');
    speedLines(ctx, 34, -39, 22, 3, 10, '#fff3d6', 0.02);
  } else if (anim === 'hit') {
    actionBurst(ctx, -27, -55, 8.5, 0.5, '#fff3c4');
    strokeLine(ctx, [[-31, -72], [-36, -79]], '#fff3d6', 2.2, 2.0);
    strokeLine(ctx, [[-18, -79], [-20, -86]], '#fff3d6', 2.2, 2.0);
  } else if (dizzy) {
    dizzyStars(ctx, 2, -91, 16, 4.2, 2.1 + frame, 3, 5.4);
  } else if (anim === 'spawn') {
    oval(ctx, -24, -1.6, 5.6, 4.4, 0, '#f1ece3', 2.4);
    oval(ctx, 8, -0.4, 5.2, 4.0, 0, '#f1ece3', 2.4);
  }
}

/* =========================================================================
   GRUNT FRAME CACHE (2x offscreen spritesheets, lazy browser-only)
   ========================================================================= */

const GRUNT_BOX = {
  tikus: { x: -44, y: -88, w: 114, h: 102 },
  penjarah: { x: -46, y: -92, w: 118, h: 108 },
  perisai: { x: -55, y: -102, w: 146, h: 120 },
};

const GRUNT_FRAME_COUNT = { idle: 2, walk: 4, windup: 1, attack: 1, hit: 1, stagger: 1, spawn: 1 };
const GRUNT_ANIM_ALIAS = {
  cast: 'windup', slam: 'attack', shoot: 'attack', sweep: 'attack', roar: 'windup',
  teleport: 'spawn', summon: 'windup', rain: 'attack', laser: 'attack', charge: 'walk',
  stunned: 'stagger', phase: 'windup', dead: 'idle',
};
const GRUNT_SCALE = 2;
const gruntCache = new Map();

function normalizeVariant(v) {
  const n = Math.floor(num(v, 0));
  return ((n % 3) + 3) % 3;
}

function gruntAnim(e) {
  const a = e.anim || 'idle';
  if (GRUNT_FRAME_COUNT[a]) return a;
  return GRUNT_ANIM_ALIAS[a] || 'idle';
}

function buildGruntFrame(kind, variant, anim, frame) {
  const box = GRUNT_BOX[kind];
  const c = document.createElement('canvas');
  c.width = Math.ceil(box.w * GRUNT_SCALE);
  c.height = Math.ceil(box.h * GRUNT_SCALE);
  const g = c.getContext('2d');
  g.setTransform(GRUNT_SCALE, 0, 0, GRUNT_SCALE, -box.x * GRUNT_SCALE, -box.y * GRUNT_SCALE);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  if (kind === 'tikus') drawTikus(g, variant, anim, frame);
  else if (kind === 'penjarah') drawPenjarah(g, variant, anim, frame);
  else drawPerisai(g, variant, anim, frame);
  return c;
}

function getGruntFrame(kind, variant, anim, frame) {
  const key = kind + ':' + variant;
  let sheet = gruntCache.get(key);
  if (!sheet) { sheet = new Map(); gruntCache.set(key, sheet); }
  const fk = anim + ':' + frame;
  let img = sheet.get(fk);
  if (!img) {
    img = buildGruntFrame(kind, variant, anim, frame);
    sheet.set(fk, img);
  }
  return img;
}

function drawGruntCached(ctx, e, time, kind) {
  const variant = normalizeVariant(e.variant);
  const anim = gruntAnim(e);
  const s = num(time, 0);
  let frame = 0;
  if (anim === 'idle') {
    frame = ((Math.floor(s * 2.2 + variant * 0.6) % 2) + 2) % 2;
  } else if (anim === 'walk') {
    const at = num(e.animT, NaN);
    let p;
    if (isFinite(at) && at !== 0) p = at;
    else p = s * 3.1;
    p = ((p % 1) + 1) % 1;
    frame = Math.min(3, Math.floor(p * 4));
  }
  const box = GRUNT_BOX[kind];
  if (typeof document === 'undefined') {
    // Non-browser fallback: draw live vectors (no cache).
    ctx.save();
    if (kind === 'tikus') drawTikus(ctx, variant, anim, frame);
    else if (kind === 'penjarah') drawPenjarah(ctx, variant, anim, frame);
    else drawPerisai(ctx, variant, anim, frame);
    ctx.restore();
    return;
  }
  const img = getGruntFrame(kind, variant, anim, frame);
  ctx.drawImage(img, box.x, box.y, box.w, box.h);
}

/* =========================================================================
   PUBLIC ENTRY — drawEnemy
   ========================================================================= */

function normalizeKind(e) {
  const k = e.kind || 'tikus';
  if (k === 'koruptor' && Number(e.phase) === 2) return 'raksasa';
  if (HEIGHTS[k]) return k;
  return 'tikus';
}

export function drawEnemy(ctx, e, time) {
  if (!ctx) return;
  e = e || {};
  const t = num(time, 0);
  ctx.save();
  try {
    const kind = normalizeKind(e);
    if (kind === 'tikus' || kind === 'penjarah' || kind === 'perisai') {
      drawGruntCached(ctx, e, t, kind);
    } else if (kind === 'preman') {
      drawPreman(ctx, e, t);
    } else if (kind === 'taipan') {
      drawTaipanLive(ctx, e, t);
    } else if (kind === 'koruptor') {
      drawKoruptorLive(ctx, e, t);
    } else if (kind === 'raksasa') {
      drawRaksasaLive(ctx, e, t);
    }
  } finally {
    ctx.restore();
  }
}

/* =========================================================================
   SHARED BOSS EFFECT HELPERS
   ========================================================================= */

function auraFlames(ctx, time, level, opts) {
  // Wavy comic aura flames behind a boss, rooted at y=0 and rising up.
  level = clamp(num(level, 0), 0, 1.6);
  if (level <= 0.02) return;
  const o = opts || {};
  const n = o.n || 7;
  const spread = o.spread || 52;
  const height = o.height || 105;
  const outer = o.outer || '#d9261f';
  const mid = o.mid || '#ff8a2a';
  const core = o.core || '#ffe36a';
  const alpha = (o.alpha === undefined ? 0.55 : o.alpha) * Math.min(1, level);
  ctx.save();
  for (let layer = 0; layer < 2; layer++) {
    const scaleW = layer === 0 ? 1 : 0.56;
    const scaleH = layer === 0 ? 1 : 0.64;
    ctx.fillStyle = layer === 0 ? outer : mid;
    ctx.globalAlpha = alpha * (layer === 0 ? 0.62 : 0.8);
    for (let i = 0; i < n; i++) {
      const seed = i * 2.17 + 0.6;
      const u = n === 1 ? 0 : i / (n - 1) - 0.5;
      const bx = u * spread * 2 + Math.sin(time * 1.7 + seed) * 4;
      const wob = 0.72 + 0.28 * Math.sin(time * 3.1 + seed * 1.3);
      const h = height * (0.58 + 0.42 * Math.abs(Math.sin(seed * 3.1 + 0.4))) * wob * scaleH;
      const w = (spread * 0.42 + 8) * scaleW * (0.8 + 0.25 * Math.sin(seed));
      const sway = Math.sin(time * 3.4 + seed * 2.2) * w * 0.55;
      ctx.beginPath();
      ctx.moveTo(bx - w, 0);
      ctx.bezierCurveTo(bx - w * 1.25, -h * 0.38, bx - w * 0.35 + sway * 0.4, -h * 0.62, bx + sway, -h);
      ctx.bezierCurveTo(bx + w * 0.55 + sway * 0.5, -h * 0.55, bx + w * 1.25, -h * 0.3, bx + w, 0);
      ctx.closePath();
      ctx.fill();
    }
  }
  // hot little core licks
  ctx.fillStyle = core;
  ctx.globalAlpha = alpha * 0.8;
  for (let i = 0; i < Math.max(3, n - 2); i++) {
    const seed = i * 1.91 + 0.3;
    const bx = ((i + 0.5) / Math.max(3, n - 2) - 0.5) * spread * 1.5;
    const h = height * 0.32 * (0.7 + 0.3 * Math.sin(time * 4.2 + seed));
    const sway = Math.sin(time * 4.1 + seed * 2.4) * 7;
    ctx.beginPath();
    ctx.moveTo(bx - 5, 0);
    ctx.quadraticCurveTo(bx - 4, -h * 0.55, bx + sway, -h);
    ctx.quadraticCurveTo(bx + 5, -h * 0.5, bx + 5, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function shockRing(ctx, x, y, rx, ry, color, width, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha === undefined ? 0.8 : alpha;
  oval(ctx, x, y, rx, ry, 0, null, width, INK);
  oval(ctx, x, y, rx, ry, 0, null, Math.max(1, width - 3.4), color);
  ctx.restore();
}

function bossGroundBurst(ctx, x, y, r, colors, seedRot) {
  // radial comic impact star + flying wedges for slams (stays above y=0 line mostly)
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(seedRot || 0);
  starPath(ctx, 9, r, r * 0.46, 0);
  fp(ctx, colors[0] || '#fff3c4', 3.4);
  starPath(ctx, 7, r * 0.62, r * 0.28, 0.4);
  fp(ctx, colors[1] || '#ffb02e', 2.4);
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI * 0.9 + i * Math.PI * 0.2 + (seedRot || 0) * 0.2;
    const d = r * (0.9 + 0.25 * (i % 2));
    poly(ctx, [
      [Math.cos(a) * d, Math.sin(a) * d * 0.7],
      [Math.cos(a + 0.24) * (d + r * 0.42), Math.sin(a + 0.24) * (d + r * 0.42) * 0.62],
      [Math.cos(a + 0.3) * d, Math.sin(a + 0.3) * d * 0.7],
    ], colors[0] || '#fff3c4', 2.4);
  }
  ctx.restore();
}

/* =========================================================================
   BOSS 1 — PREMAN PASAR (Stage 1 boss, ~128px body + huge golok)
   ========================================================================= */

const PREMAN = {
  skin: '#b97242', skinL: '#dc9464', skinD: '#8a4f2b',
  tankW: '#f3e8d3', red: '#d52522', redD: '#9c171a', redL: '#f24c3f',
  pants: '#2c242c', pantsHi: '#483b45', cuff: '#493d46',
  peci: '#201a22', peciHi: '#50405a',
  gold: '#f0b62c', goldL: '#ffe27a', goldD: '#9c6912',
  steel: '#7d8997', steelL: '#dbe4ea', steelD: '#454e59', steelSh: '#2c333c',
};

function drawGolok(ctx, time, opts) {
  // origin = hand grip, blade extends +x. Huge curved golok.
  const o = opts || {};
  const glow = o.glow || 0;
  const t = num(time, 0);
  const bladePath = (c) => {
    c.moveTo(16, -9);
    c.bezierCurveTo(40, -13.5, 68, -8.5, 92, -22);
    c.lineTo(110, -32);
    c.bezierCurveTo(102, -9, 89, 10, 64, 17.5);
    c.bezierCurveTo(46, 22.5, 29, 20.5, 16, 11.5);
    c.closePath();
  };
  if (glow > 0.01) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = `rgba(255,70,30,${0.42 * Math.min(1.2, glow)})`;
    ctx.lineWidth = 14;
    ctx.beginPath(); bladePath(ctx); ctx.stroke();
    ctx.strokeStyle = `rgba(255,210,70,${0.65 * Math.min(1.2, glow)})`;
    ctx.lineWidth = 7;
    ctx.beginPath(); bladePath(ctx); ctx.stroke();
    ctx.restore();
  }
  // red tassel from pommel
  const sway = Math.sin(t * 4.2) * 2.4;
  inkCurve(ctx, (c) => {
    c.moveTo(-19, 4);
    c.bezierCurveTo(-27, 10, -22 + sway, 17, -28 + sway, 25);
    c.moveTo(-19, 4);
    c.bezierCurveTo(-18, 13, -24 + sway * 0.6, 18, -21 + sway, 28);
  }, '#c8201d', 3.4, 2.6);
  curve(ctx, (c) => { c.moveTo(-21, 7); c.lineTo(-24 + sway * 0.4, 15); }, '#ff6a4f', 1.3);

  // handle
  rr(ctx, -18, -6, 29, 12, 5.5, PREMAN.gold, 3.6);
  rr(ctx, -13.5, -4.2, 8, 3.2, 1.6, PREMAN.goldL, 0);
  for (const hx of [-8, -1.5]) {
    rr(ctx, hx, -6.4, 3.6, 12.8, 1.2, '#8e1a1a', 1.8);
  }
  oval(ctx, -20.5, 0, 6.4, 6.4, 0, PREMAN.gold, 3.4);
  oval(ctx, -20.5, 0, 2.5, 2.5, 0, '#8e1a1a', 1.6);
  // guard
  rr(ctx, 7.2, -15, 9.5, 30, 4.2, PREMAN.gold, 3.6);
  curve(ctx, (c) => { c.moveTo(9.6, -11.5); c.lineTo(9.6, -3); }, PREMAN.goldL, 2.0);
  oval(ctx, 12, 0, 3.4, 3.4, 0, '#c8201d', 2.2);
  oval(ctx, 11.2, -0.9, 1.1, 1.1, 0, '#ff8f74', 0);

  // blade base
  ctx.beginPath(); bladePath(ctx); ctx.fillStyle = PREMAN.steel; ctx.fill();
  ctx.save(); ctx.clip();
  // spine shade
  ctx.beginPath();
  ctx.moveTo(16, -9); ctx.bezierCurveTo(40, -13.5, 68, -8.5, 92, -22); ctx.lineTo(110, -32);
  ctx.lineTo(100, -18); ctx.bezierCurveTo(78, -2, 48, -5, 16, 0); ctx.closePath();
  ctx.fillStyle = PREMAN.steelD; ctx.fill();
  // bright cutting bevel
  ctx.beginPath();
  ctx.moveTo(16, 11.5); ctx.bezierCurveTo(29, 20.5, 46, 22.5, 64, 17.5); ctx.bezierCurveTo(89, 10, 102, -9, 110, -32);
  ctx.lineTo(98, -16); ctx.bezierCurveTo(86, 3, 74, 10, 60, 14); ctx.bezierCurveTo(43, 17.5, 28, 15, 17, 8); ctx.closePath();
  ctx.fillStyle = PREMAN.steelL; ctx.fill();
  // diagonal shine
  poly(ctx, [[38, -8], [52, -10], [41, 8], [30, 6]], 'rgba(255,255,255,0.35)', 0);
  poly(ctx, [[57, -9], [63, -9.5], [52, 12], [46, 12]], 'rgba(255,255,255,0.28)', 0);
  // engraved dark line + motif
  curve(ctx, (c) => { c.moveTo(20, 6); c.bezierCurveTo(36, 12, 60, 11, 80, 0); c.bezierCurveTo(90, -6, 96, -14, 100, -20); }, PREMAN.steelSh, 2.2);
  // carved Rp
  text(ctx, 'Rp', 44, 6.5, 13, '#3a434e', null, 0, { rot: -0.06 });
  // notch nicks
  curve(ctx, (c) => { c.moveTo(74, 6); c.lineTo(71, 11.5); c.lineTo(68.6, 7.4); }, INK, 1.8);
  curve(ctx, (c) => { c.moveTo(88, -1); c.lineTo(86, 4.6); c.lineTo(83.6, 1.2); }, INK, 1.6);
  ctx.restore();
  // blade outline
  ctx.beginPath(); bladePath(ctx); fp(ctx, null, 4.0);
  // long highlight
  curve(ctx, (c) => { c.moveTo(25, -4.6); c.bezierCurveTo(48, -7.4, 72, -4.4, 90, -15); }, '#f4fbff', 2.0);
}

function premanLeg(ctx, hipX, hipY, footX, footY, front) {
  // footY = bottom of sandal.
  const ax = footX - 1.5, ay = footY - 18;
  const kx = (hipX + ax) / 2 + (front ? 4.5 : -3.5);
  const ky = (hipY + ay) / 2 - 2.5;
  // rolled dark trousers
  inkLine(ctx, [[hipX, hipY], [kx, ky], [ax, ay]], front ? PREMAN.pants : '#211b21', 17.5, 3.8);
  if (front) curve(ctx, (c) => { c.moveTo(hipX + 2.5, hipY + 5); c.lineTo(kx + 3.5, ky - 2); }, PREMAN.pantsHi, 2.2);
  // sandy ankle
  inkLine(ctx, [[ax, ay], [ax + 1.5, footY - 9.5]], PREMAN.skin, 10.5, 3.4);
  curve(ctx, (c) => { c.moveTo(ax - 2, ay + 5); c.lineTo(ax - 1.4, ay + 8.5); c.moveTo(ax + 2, ay + 5.4); c.lineTo(ax + 2.4, ay + 8.6); }, PREMAN.skinD, 1.4);
  // rolled cuff
  const a = Math.atan2(ay - ky, ax - kx);
  ctx.save();
  ctx.translate(ax, ay + 0.5);
  ctx.rotate(a - Math.PI / 2);
  rr(ctx, -12.2, -4.4, 24.4, 8.6, 3, PREMAN.cuff, 3.6);
  curve(ctx, (c) => { c.moveTo(-8, -1.6); c.lineTo(7, -1.6); }, '#6a5864', 1.6);
  ctx.restore();
  // flip-flop sole
  rr(ctx, footX - 12, footY - 5.6, 29.5, 6.2, 3, PREMAN.sandal, 3.6);
  curve(ctx, (c) => { c.moveTo(footX - 8, footY - 3.8); c.lineTo(footX + 13, footY - 3.8); }, '#6c4a34', 1.6);
  // foot
  oval(ctx, footX + 3.4, footY - 9.2, 12, 5.4, 0.03, PREMAN.skin, 3.6);
  oval(ctx, footX + 6, footY - 11.2, 5.4, 1.6, -0.08, PREMAN.skinL, 0);
  inkCurve(ctx, (c) => { c.moveTo(footX - 4.5, footY - 10.4); c.quadraticCurveTo(footX + 3.5, footY - 16.4, footX + 11, footY - 10); }, PREMAN.strap, 3.4, 2.4);
  inkCurve(ctx, (c) => { c.moveTo(footX + 3.4, footY - 13.8); c.lineTo(footX + 1.6, footY - 10.2); }, PREMAN.strap, 3.2, 2.2);
  oval(ctx, footX + 3.2, footY - 13.9, 2.4, 2.1, 0, PREMAN.gold, 1.8);
  // toes
  curve(ctx, (c) => { c.moveTo(footX + 10.4, footY - 11.4); c.lineTo(footX + 10.4, footY - 7.2); c.moveTo(footX + 7, footY - 10.6); c.lineTo(footX + 7, footY - 6.4); }, INK, 1.6);
}

function premanArm(ctx, S, E, H, opts) {
  // Huge muscular bare arm with tattoos + fist/bracelet.
  const o = opts || {};
  inkLine(ctx, [[S.x, S.y], [E.x, E.y], [H.x, H.y]], PREMAN.skin, 16.5, 4.2);
  const m1x = (S.x + E.x) / 2, m1y = (S.y + E.y) / 2;
  curve(ctx, (c) => { c.moveTo(S.x + 2, S.y - 4.5); c.quadraticCurveTo(m1x, m1y - 5.5, E.x + 0.5, E.y - 4.5); }, PREMAN.skinL, 2.6);
  curve(ctx, (c) => { c.moveTo(E.x + 2, E.y + 5.2); c.quadraticCurveTo((E.x + H.x) / 2, (E.y + H.y) / 2 + 4.5, H.x - 1, H.y + 3.8); }, PREMAN.skinD, 2.4);
  // tattoos on upper arm
  const ta = Math.atan2(E.y - S.y, E.x - S.x);
  ctx.save();
  ctx.translate(S.x + (E.x - S.x) * 0.58, S.y + (E.y - S.y) * 0.58);
  ctx.rotate(ta + Math.PI / 2);
  curve(ctx, (c) => { c.moveTo(-7.8, -1.8); c.quadraticCurveTo(0, 1.2, 7.8, -1.8); }, '#24343d', 2.4);
  curve(ctx, (c) => { c.moveTo(-7.4, 3.4); c.quadraticCurveTo(0, 6, 7.4, 3.2); }, '#24343d', 2.0);
  inkCurve(ctx, (c) => { c.moveTo(-5, -6.5); c.quadraticCurveTo(-1, -9, 1.5, -5.5); c.quadraticCurveTo(3.5, -8.2, 6, -6); c.moveTo(-2, -6); c.quadraticCurveTo(0, -2.5, -2.5, -0.8); }, '#24343d', 1.7, 0);
  curve(ctx, (c) => { c.moveTo(3, -4); c.lineTo(5, -1); c.lineTo(2.6, 1.8); }, '#24343d', 1.7);
  ctx.restore();
  // forearm tattoo curl
  const fmx = (E.x + H.x) / 2, fmy = (E.y + H.y) / 2;
  const fa = Math.atan2(H.y - E.y, H.x - E.x);
  ctx.save();
  ctx.translate(fmx, fmy);
  ctx.rotate(fa + Math.PI / 2);
  inkCurve(ctx, (c) => { c.moveTo(-6, 0); c.quadraticCurveTo(-1, -4.5, 4, -1); c.quadraticCurveTo(0, 3, -4, 1); c.quadraticCurveTo(-1, -1, 2, 0); }, '#24343d', 1.9, 0);
  ctx.restore();
  if (o.bracelet) {
    const dx = H.x - E.x, dy = H.y - E.y, dl = Math.hypot(dx, dy) || 1;
    ctx.save();
    ctx.translate(H.x - dx / dl * 6.5, H.y - dy / dl * 6.5);
    ctx.rotate(fa + Math.PI / 2);
    rr(ctx, -9.5, -3.4, 19, 6.8, 2, PREMAN.gold, 2.8);
    curve(ctx, (c) => { c.moveTo(-7, -1); c.lineTo(5, -1); }, PREMAN.goldL, 1.6);
    ctx.restore();
  }
  // fist
  oval(ctx, H.x, H.y, 9.4, 8.8, 0.12, o.fistCol || PREMAN.skin, 4.0);
  oval(ctx, H.x - 1.8, H.y - 2.6, 4.4, 2.6, -0.3, PREMAN.skinL, 0);
  curve(ctx, (c) => { c.moveTo(H.x - 4.2, H.y + 2); c.lineTo(H.x + 3.4, H.y + 2.8); c.moveTo(H.x - 3.2, H.y + 4.6); c.lineTo(H.x + 2.4, H.y + 5.4); }, INK, 1.8);
  if (o.ring) {
    rr(ctx, H.x - 3.6, H.y + 1.8, 4.6, 5.8, 1.6, PREMAN.gold, 1.8);
    oval(ctx, H.x - 1.3, H.y + 4.4, 1.2, 1.5, 0, '#2e9b62', 0.9);
  }
}

function premanMouth(ctx, mode) {
  if (mode === 'laugh') {
    oval(ctx, 8.5, 15.6, 11.5, 7.2, 0.08, '#4a1418', 3.2);
    ctx.save();
    ovalPath(ctx, 8.5, 15.6, 10, 5.8, 0.08); ctx.clip();
    rr(ctx, -2, 9.2, 22, 4.2, 1.6, '#fff4dc', 2.0);
    curve(ctx, (c) => { c.moveTo(3, 9.6); c.lineTo(3, 13.4); c.moveTo(8, 9.6); c.lineTo(8, 13.6); c.moveTo(13, 9.6); c.lineTo(13, 13.4); }, INK, 1.4);
    oval(ctx, 10.5, 19.2, 7, 3.4, 0.05, '#cf5656', 1.8);
    ctx.restore();
  } else if (mode === 'grit') {
    rr(ctx, 0.4, 12.4, 17.8, 6.2, 2.2, '#fff4dc', 2.8);
    curve(ctx, (c) => { c.moveTo(4.4, 12.8); c.lineTo(4.4, 18.2); c.moveTo(9.2, 12.8); c.lineTo(9.2, 18.2); c.moveTo(14, 12.8); c.lineTo(14, 18.2); }, INK, 1.4);
    rr(ctx, 11, 13.8, 3.4, 3.4, 0.6, PREMAN.gold, 1.0);
  } else if (mode === 'ouch') {
    oval(ctx, 8.2, 15.6, 6.4, 4.8, 0.1, '#4a1418', 2.8);
    rr(ctx, 3.2, 11.8, 10, 2.8, 1, '#fff4dc', 1.6);
    oval(ctx, 8.6, 18.4, 3.6, 2, 0, '#cf5656', 0);
  } else if (mode === 'dizzy') {
    inkCurve(ctx, (c) => { c.moveTo(-1.5, 15); c.quadraticCurveTo(2.5, 17.8, 6.4, 14.6); c.quadraticCurveTo(10.4, 17.8, 14.2, 14.4); c.quadraticCurveTo(17.4, 16.4, 20, 14); }, INK, 3.0, 0);
    oval(ctx, 15.4, 18.2, 3.8, 3.2, 0.25, '#d45f5f', 2.2);
  } else {
    // smug toothy grin with gold tooth
    ctx.beginPath();
    ctx.moveTo(-2.6, 12.6);
    ctx.quadraticCurveTo(2.4, 19.8, 12, 20.2);
    ctx.quadraticCurveTo(20.4, 20, 25.2, 11.8);
    ctx.quadraticCurveTo(18, 16.4, 8.2, 15.6);
    ctx.quadraticCurveTo(2, 15, -2.6, 12.6);
    ctx.closePath();
    fp(ctx, '#fff4dc', 2.8);
    curve(ctx, (c) => { c.moveTo(6.4, 15.8); c.lineTo(6.8, 18.9); c.moveTo(12, 16.4); c.lineTo(12.2, 19.8); c.moveTo(17.2, 15.6); c.lineTo(17.4, 18.6); }, INK, 1.4);
    rr(ctx, 12.6, 16.6, 3.6, 3.2, 0.7, PREMAN.gold, 1.1);
    curve(ctx, (c) => { c.moveTo(23.6, 11.8); c.quadraticCurveTo(26.8, 8.6, 25.6, 5.2); }, INK, 2.4);
  }
}

function drawPremanHead(ctx, pose, time) {
  const eye = pose.eye || 'smug';
  const mouth = pose.mouth || 'smug';
  ctx.save();
  ctx.translate(3, -58);
  ctx.rotate(pose.headRot || 0);
  ctx.scale(0.92, 0.92);

  // ear + gold earring
  oval(ctx, -21.4, -0.5, 5.2, 7.2, -0.12, PREMAN.skin, 3.8);
  curve(ctx, (c) => { c.moveTo(-22.8, 0.4); c.quadraticCurveTo(-20.2, 1.2, -22, 2.6); }, PREMAN.skinD, 1.8);
  inkCurve(ctx, (c) => { c.arc(-23, 8.2, 4.1, 0, TAU); }, PREMAN.gold, 2.6, 2.0);
  oval(ctx, -23, 12.2, 1.6, 1.6, 0, PREMAN.goldL, 1.2);

  // square rugged head
  const head = (c) => {
    c.moveTo(-20.4, -4);
    c.bezierCurveTo(-22.4, -13.6, -12.6, -21, 0, -21);
    c.bezierCurveTo(12, -21, 21, -14, 21.6, -3);
    c.bezierCurveTo(23.6, 5.4, 22.4, 15, 13.4, 20.4);
    c.bezierCurveTo(5.4, 25, -7, 25, -14.4, 19.4);
    c.bezierCurveTo(-21, 13.6, -22.4, 5, -20.4, -4);
    c.closePath();
  };
  ctx.beginPath(); head(ctx); ctx.fillStyle = PREMAN.skin; ctx.fill();
  ctx.save(); ctx.clip();
  oval(ctx, -5, 23, 24, 9, 0, PREMAN.skinD, 0);
  oval(ctx, 8, -11.5, 11, 5.6, -0.12, PREMAN.skinL, 0);
  oval(ctx, 2, 12, 8, 4.6, 0.1, PREMAN.skinL, 0);
  poly(ctx, [[-21.6, -11], [-13, -14], [-15.6, -3], [-18.8, 3.6], [-20.8, -1]], '#261d1e', 0);
  ctx.restore();
  ctx.beginPath(); head(ctx); fp(ctx, null, 4.2);

  // stubble dots + cheek scar
  for (const [sx, sy] of [[-9, 12], [-5, 16.2], [-1, 19], [3.4, 22.2], [-12, 8.4]]) oval(ctx, sx, sy, 1.0, 1.0, 0, 'rgba(30,18,12,0.4)', 0);
  strokeLine(ctx, [[15.6, 0.6], [20, 6.6]], '#8d4d2c', 2.2, 1.4);
  strokeLine(ctx, [[15.4, 3.4], [19.4, 0]], '#8d4d2c', 1.6, 1.2);

  // eyes
  if (eye === 'hit') {
    strokeLine(ctx, [[-7.4, -6.6], [-1.6, -3], [-7.4, 0.6]], INK, 3.2, 0);
    strokeLine(ctx, [[16.6, -7.2], [11, -3.4], [16.6, 0.4]], INK, 3.2, 0);
    strokeLine(ctx, [[-9.6, -12.2], [0.4, -9.6]], INK, 4.0, 0);
    strokeLine(ctx, [[19.6, -12.8], [9.2, -10]], INK, 4.0, 0);
  } else if (eye === 'dizzy') {
    for (const ex of [-3.6, 10.4]) {
      const ey = -4.2;
      oval(ctx, ex, ey, 5.2, 5.4, 0, '#ffecb0', 2.8);
      inkCurve(ctx, (c) => {
        c.moveTo(ex - 2.4, ey + 0.2);
        c.bezierCurveTo(ex - 2.4, ey - 3.4, ex + 2.8, ey - 3.4, ex + 2.8, ey + 0.2);
        c.bezierCurveTo(ex + 2.8, ey + 3, ex - 1.4, ey + 3, ex - 1.4, ey + 0.8);
      }, INK, 1.9, 0);
    }
    strokeLine(ctx, [[-9, -12.4], [1, -10]], INK, 4.0, 0);
    strokeLine(ctx, [[19.4, -12.8], [9, -10.2]], INK, 4.0, 0);
  } else if (eye === 'closed') {
    inkCurve(ctx, (c) => { c.moveTo(-8.4, -3.2); c.quadraticCurveTo(-3.6, -7.8, 1.4, -3.4); }, INK, 3.4, 0);
    inkCurve(ctx, (c) => { c.moveTo(6.2, -3.6); c.quadraticCurveTo(11.2, -8, 16.4, -3.8); }, INK, 3.4, 0);
    strokeLine(ctx, [[-9.4, -12], [1, -9.8]], INK, 4.0, 0);
    strokeLine(ctx, [[19.6, -12.6], [9, -10.2]], INK, 4.0, 0);
  } else {
    const fierce = eye === 'fierce' || eye === 'angry';
    const glow = eye === 'glow';
    const ry = fierce ? 4.2 : 5.2;
    const exL = -3.4, exR = 10.8, ey = -3.6;
    if (glow) {
      oval(ctx, exL, ey, 7.2, 6.6, 0, 'rgba(255,196,60,0.35)', 0);
      oval(ctx, exR, ey - 0.4, 7.2, 6.6, 0, 'rgba(255,196,60,0.35)', 0);
    }
    eyeWhite(ctx, exL, ey, 5.0, ry, -0.08, 1.9, 0.6, glow ? '#ffe36a' : (fierce ? '#fff1c2' : '#fff3cf'), 2.5);
    eyeWhite(ctx, exR, ey - 0.5, 5.0, ry, 0.1, 1.9, 0.8, glow ? '#ffe36a' : (fierce ? '#fff1c2' : '#fff3cf'), 2.5);
    if (glow) {
      oval(ctx, exL + 1.9, ey + 0.6, 2.0, 2.2, 0, '#fffbe0', 0);
      oval(ctx, exR + 1.9, ey + 0.3, 2.0, 2.2, 0, '#fffbe0', 0);
    }
    const bl = fierce ? [[-11.4, -11.2], [2.6, -7.6]] : [[-11, -12.2], [2.2, -8.6]];
    const br = fierce ? [[19.4, -12], [6.6, -8.2]] : [[19.6, -12.8], [6.2, -9]];
    strokeLine(ctx, bl, INK, 4.4, 0);
    strokeLine(ctx, br, INK, 4.4, 0);
    curve(ctx, (c) => { c.moveTo(-9.6, -5.2); c.lineTo(-11.4, -6.8); c.moveTo(18.2, -6); c.lineTo(20, -7); }, INK, 1.8);
  }

  // nose
  oval(ctx, 9.6, 4.4, 7.4, 6.0, 0.06, '#aa6036', 3.8);
  oval(ctx, 7.8, 2.4, 2.8, 1.7, -0.3, PREMAN.skinL, 0);
  inkCurve(ctx, (c) => { c.moveTo(4.2, 7.8); c.quadraticCurveTo(6.6, 9.8, 9.2, 8.6); c.moveTo(12.8, 8.4); c.quadraticCurveTo(14.6, 8.8, 15.4, 7.2); }, INK, 2.0, 0);

  // mouth (sits just under the moustache)
  ctx.save();
  ctx.translate(0, 2.4);
  premanMouth(ctx, mouth);
  ctx.restore();

  // moustache: bold curly handlebar with upturned tips
  inkCurve(ctx, (c) => { c.moveTo(9.8, 7.6); c.bezierCurveTo(3, 5.6, -7, 5.4, -15, 8.4); c.bezierCurveTo(-20.4, 10.4, -23.8, 5.2, -20.6, -0.4); }, INK, 4.2, 0);
  inkCurve(ctx, (c) => { c.moveTo(11.2, 7.4); c.bezierCurveTo(19, 6.6, 27, 5.8, 32.4, 2.8); c.bezierCurveTo(37, 0.2, 37.4, -5, 33.8, -8.2); }, INK, 4.2, 0);
  curve(ctx, (c) => { c.moveTo(15, 5.7); c.quadraticCurveTo(25, 5, 33.4, 0.4); c.moveTo(-5, 5.4); c.quadraticCurveTo(-13, 5.8, -19, 5.2); }, '#655050', 1.4);

  // peci (black velvet cap with gold songket trim)
  ctx.save();
  ctx.translate(pose.peciDx || 0, pose.peciDy || 0);
  ctx.rotate(-0.07 + (pose.peciRot || 0));
  const peci = (c) => {
    c.moveTo(-18.6, -16.4);
    c.bezierCurveTo(-19.4, -24, -14.6, -32.6, -10, -35.4);
    c.bezierCurveTo(-2.6, -37.4, 7.2, -37, 12.6, -33.4);
    c.bezierCurveTo(17, -30, 19.6, -23, 19.8, -16.2);
    c.bezierCurveTo(9, -20.6, -8.4, -20.6, -18.6, -16.4);
    c.closePath();
  };
  ctx.beginPath(); peci(ctx); ctx.fillStyle = PREMAN.peci; ctx.fill();
  ctx.save(); ctx.clip();
  curve(ctx, (c) => { c.moveTo(-12.6, -29.4); c.quadraticCurveTo(0, -34.4, 12.4, -30); }, PREMAN.peciHi, 3.0);
  curve(ctx, (c) => { c.moveTo(-15, -22); c.quadraticCurveTo(-2, -27, 15.4, -22.4); }, '#34293d', 2.4);
  ctx.restore();
  ctx.beginPath(); peci(ctx); fp(ctx, null, 4.0);
  inkCurve(ctx, (c) => { c.moveTo(-17.8, -18.4); c.bezierCurveTo(-8, -22.4, 9, -22.4, 19, -18.2); }, PREMAN.gold, 2.8, 0);
  for (let i = -3; i <= 3; i++) {
    const gx = i * 5.2;
    const gy = -20.8 + Math.abs(i) * 0.36;
    poly(ctx, [[gx - 1.5, gy], [gx, gy - 1.8], [gx + 1.5, gy], [gx, gy + 1.8]], PREMAN.goldL, 0);
  }
  ctx.restore();

  ctx.restore(); // head transform
}

function premanPose(e, time) {
  let anim = e.anim || 'idle';
  const s = num(time, 0);
  const t = clamp(num(e.animT, 0.5), 0, 1);
  let ak = e.attackKind || '';
  if (anim === 'cast' || anim === 'summon') { anim = 'attack'; ak = 'cast'; }
  else if (anim === 'roar' || anim === 'phase') { anim = 'attack'; ak = 'roar'; }
  else if (anim === 'rain') { anim = 'attack'; ak = 'cast'; }
  else if (anim === 'teleport') { anim = 'spawn'; }
  const rage = !!e.rage;
  const P = {
    anim, ak, bx: 0, by: 0, bob: 0, rot: 0, headRot: 0, crouch: 0,
    hand: { x: 43, y: -43 }, wrot: -2.22, behind: true,
    backH: { x: -42, y: -4 }, backRing: true,
    footF: { x: 18, y: -1 }, footB: { x: -22, y: -1 },
    eye: 'smug', mouth: 'smug', peciRot: 0, peciDx: 0, peciDy: 0,
    glow: 0, aura: 0.2, glintOn: false, slash: 0, slamImpact: null,
    stars: false, smoke: 0, roarRing: 0, spinAura: false,
  };
  if (rage) { P.aura += 0.35; P.glow = Math.max(P.glow, 0.6); if (anim === 'idle') P.eye = 'glow'; }

  if (anim === 'idle') {
    P.bob = Math.sin(s * 2.2) * 1.9;
    P.rot = Math.sin(s * 2.2) * 0.018;
    P.headRot = Math.sin(s * 1.6 + 0.4) * 0.025;
    P.hand.y += Math.sin(s * 2.2) * 1.6;
    P.wrot += Math.sin(s * 1.8) * 0.045;
    P.backH.y += Math.sin(s * 2.2) * 0.8;
    P.aura = Math.max(0.18, P.aura);
  } else if (anim === 'walk') {
    const at = num(e.animT, NaN);
    let p;
    if (isFinite(at) && at !== 0) p = at; else p = s * 0.9;
    p = ((p % 1) + 1) % 1;
    const ang = p * TAU;
    const sw = Math.sin(ang);
    P.bob = -Math.abs(Math.sin(ang)) * 2.6 + 0.4;
    P.bx = sw * 1.5;
    P.rot = sw * 0.055;
    P.headRot = -sw * 0.03;
    P.footF = { x: 18 + sw * 8.5, y: -1 - Math.max(0, Math.cos(ang)) * 5.2 };
    P.footB = { x: -22 - sw * 8.5, y: -1 - Math.max(0, -Math.cos(ang)) * 5.2 };
    P.hand.y += -P.bob * 0.3 + Math.abs(sw) * 1.2;
    P.wrot += sw * 0.06;
    P.backH = { x: -33 - sw * 5, y: -8 - Math.abs(sw) * 2 };
  } else if (anim === 'windup') {
    P.bx = -6; P.by = 1.5; P.rot = -0.15; P.crouch = 4; P.bob = 0.8 + t * 0.7;
    P.headRot = -0.05; P.hand = { x: 28, y: -81 + Math.sin(s * 9) * 0.8 }; P.wrot = -2.32; P.behind = false;
    P.backH = { x: -50, y: -32 }; P.footF = { x: 21, y: -1 }; P.footB = { x: -25, y: -1 };
    P.eye = 'fierce'; P.mouth = 'grit'; P.glow = 1; P.glintOn = true; P.aura = 0.8;
  } else if (anim === 'attack') {
    const kind = ak || 'swipe';
    P.mouth = rage ? 'laugh' : 'grit';
    P.eye = rage ? 'glow' : 'fierce';
    P.aura = Math.max(0.55, P.aura);
    if (kind === 'slam') {
      P.bx = 11; P.by = 0.5; P.rot = 0.23; P.crouch = 4;
      P.hand = { x: 36, y: -38 }; P.wrot = 0.55 + (t - 0.5) * 0.12; P.behind = false;
      P.backH = { x: -44, y: -46 }; P.footF = { x: 26, y: -1 }; P.footB = { x: -28, y: -1 };
      P.slamImpact = { x: 150, y: -6, r: 19 }; P.slash = 0.75; P.glow = 0.7;
    } else if (kind === 'charge') {
      P.bx = 12; P.by = 1; P.rot = 0.26; P.crouch = 3;
      P.hand = { x: 18, y: -30 }; P.wrot = -2.85; P.behind = true;
      P.backH = { x: -50, y: -44 }; P.footF = { x: 30, y: -1 }; P.footB = { x: -30, y: -7 };
      P.mouth = 'grit'; P.glow = 0.6; P.aura = 0.7;
    } else if (kind === 'sweep') {
      P.bx = 10; P.by = 0.5; P.rot = 0.2;
      P.hand = { x: 40, y: -34 }; P.wrot = 0.28 + (t - 0.5) * 0.2; P.behind = false;
      P.backH = { x: -46, y: -42 }; P.footF = { x: 26, y: -1 }; P.footB = { x: -28, y: -1 };
      P.slash = 1; P.glow = 0.6;
    } else if (kind === 'roar' || kind === 'phase') {
      P.rot = -0.07; P.by = 1; P.crouch = 2;
      P.hand = { x: 40, y: -44 }; P.wrot = -1.06; P.behind = false;
      P.backH = { x: -52, y: -56 }; P.mouth = 'laugh'; P.eye = 'glow'; P.aura = 1.2; P.roarRing = 1; P.glow = 0.9;
      P.wrot += Math.sin(s * 16) * 0.025; P.hand.y += Math.sin(s * 16) * 1.2;
    } else if (kind === 'cast' || kind === 'summon') {
      P.rot = -0.03; P.by = 2; P.crouch = 1;
      P.hand = { x: 36, y: -67 }; P.wrot = -1.02; P.behind = false;
      P.backH = { x: -52, y: -64 }; P.mouth = 'laugh'; P.eye = 'glow'; P.aura = 1.1; P.glow = 1; P.spinAura = true;
    } else {
      P.bx = 12; P.by = 0.5; P.rot = 0.17; P.crouch = 1;
      P.hand = { x: 40, y: -42 }; P.wrot = 0.02 + (t - 0.5) * 0.3; P.behind = false;
      P.backH = { x: -47, y: -40 }; P.footF = { x: 26, y: -1 }; P.footB = { x: -29, y: -1 };
      P.slash = 1; P.glow = 0.55;
    }
  } else if (anim === 'hit') {
    P.bx = -10; P.by = 1; P.rot = -0.2; P.bob = 1.5; P.crouch = 1;
    P.headRot = -0.16; P.hand = { x: 35, y: -27 }; P.wrot = -1.2; P.behind = false;
    P.backH = { x: -48, y: -36 }; P.footF = { x: 12, y: -4 }; P.footB = { x: -26, y: -1 };
    P.eye = 'hit'; P.mouth = 'ouch'; P.peciRot = -0.16; P.peciDx = -3; P.peciDy = -2; P.aura = 0.3;
  } else if (anim === 'stagger' || anim === 'stunned') {
    P.bx = Math.sin(s * 7) * 1.5; P.by = 3; P.rot = 0.11 + Math.sin(s * 6.4) * 0.045; P.bob = 0;
    P.headRot = 0.14 + Math.sin(s * 5.2) * 0.05;
    P.hand = { x: 27, y: -28 + Math.sin(s * 5) * 0.8 }; P.wrot = 0.55; P.behind = false;
    P.backH = { x: -42, y: -5 }; P.footF = { x: 16, y: -1 }; P.footB = { x: -24, y: -1 };
    P.eye = 'dizzy'; P.mouth = 'dizzy'; P.peciRot = 0.18; P.peciDx = 3; P.peciDy = -1.5; P.stars = true; P.aura = 0.15; P.glow = 0;
  } else if (anim === 'spawn') {
    P.bx = 0; P.by = 5; P.rot = -0.04; P.crouch = 8; P.bob = 0;
    P.hand = { x: 28, y: -39 }; P.wrot = -2.24; P.behind = true;
    P.backH = { x: -36, y: -10 }; P.footF = { x: 22, y: -1 }; P.footB = { x: -26, y: -1 };
    P.eye = 'fierce'; P.mouth = 'smug'; P.smoke = 1; P.aura = 0.7; P.glow = 0.4;
  } else if (anim === 'dead') {
    P.eye = 'closed'; P.mouth = 'smug'; P.aura = 0;
  }
  return P;
}

function drawPreman(ctx, e, time) {
  const s = num(time, 0);
  const P = premanPose(e, time);
  const rage = !!e.rage;
  const auraLv = clamp(num(e.aura, P.aura), 0, 1.5) + (P.anim === 'windup' || P.anim === 'attack' || P.anim === 'cast' ? 0.2 : 0);
  const bodyY = -38;

  // ---------- 1. aura behind
  if (auraLv > 0.05) {
    auraFlames(ctx, s, auraLv, {
      n: 7, spread: 54, height: 128,
      outer: rage ? '#b3141c' : '#c7281c', mid: '#ff8a26', core: '#ffe36a', alpha: 0.42,
    });
  }
  if (P.smoke) {
    ctx.save();
    ctx.translate(0, 0);
    smokePuffs(ctx, 1.95, 1.75);
    ctx.restore();
  }

  // ---------- 2. legs (root)
  const hipY = -34 + P.by * 0.4 + P.crouch * 0.35 + P.bob * 0.3;
  premanLeg(ctx, -14 + P.bx * 0.45, hipY, P.footB.x, P.footB.y, false);
  premanLeg(ctx, 11 + P.bx * 0.45, hipY, P.footF.x, P.footF.y, true);

  // ---------- 3. body group
  ctx.save();
  ctx.translate(P.bx, bodyY + P.by + P.bob + P.crouch);
  ctx.rotate(P.rot);

  // thick neck behind head
  rr(ctx, -9, -62, 25, 17, 6, PREMAN.skinD, 4.0);

  // ---------- back arm (behind torso)
  const shB = { x: -27, y: -41 };
  const elB = { x: (shB.x + P.backH.x) / 2 - 14, y: (shB.y + P.backH.y) / 2 - 2 };
  premanArm(ctx, shB, elB, P.backH, { ring: P.backRing });

  // ---------- torso (striped tank top over barrel belly)
  const torso = (c) => {
    c.moveTo(-24, 9);
    c.bezierCurveTo(-36, 3, -41, -16, -35, -34);
    c.bezierCurveTo(-30, -47, -16, -54, 2, -54);
    c.bezierCurveTo(19, -54, 33, -46, 37, -31);
    c.bezierCurveTo(42, -15, 37, 1, 23, 9);
    c.bezierCurveTo(9, 14, -11, 13, -24, 9);
    c.closePath();
  };
  ctx.beginPath(); torso(ctx); ctx.fillStyle = PREMAN.tankW; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = PREMAN.red;
  for (let i = 0; i < 5; i++) {
    const y = -51.5 + i * 13.4 + 1.8;
    const h = 7.6;
    ctx.beginPath();
    ctx.moveTo(-52, y - 2);
    ctx.quadraticCurveTo(2, y + 3.2, 54, y - 2);
    ctx.lineTo(54, y + h - 2);
    ctx.quadraticCurveTo(2, y + h + 3.2, -52, y + h - 2);
    ctx.closePath();
    ctx.fill();
  }
  oval(ctx, 24, 12, 33, 13, 0.1, 'rgba(92,22,16,0.24)', 0);
  oval(ctx, -24, 10, 20, 9, -0.2, 'rgba(20,13,11,0.20)', 0);
  oval(ctx, 15, -22, 12, 22, 0.18, 'rgba(255,255,255,0.22)', 0);
  curve(ctx, (c) => { c.moveTo(-31, -8); c.quadraticCurveTo(-26, 1, -16, 6); c.moveTo(29, -26); c.quadraticCurveTo(34, -16, 32, -6); }, 'rgba(20,13,11,0.3)', 2.4);
  ctx.restore();
  ctx.beginPath(); torso(ctx); fp(ctx, null, 4.4);

  // chest / neckline cutout (skin + chest hair), sits below the chin
  const chest = (c) => {
    c.moveTo(-9.5, -37);
    c.bezierCurveTo(-9, -25, -3, -17.6, 7.4, -17.6);
    c.bezierCurveTo(17.4, -17.6, 23, -24, 25.5, -37);
    c.closePath();
  };
  ctx.beginPath(); chest(ctx); ctx.fillStyle = PREMAN.skin; ctx.fill();
  ctx.save(); ctx.clip();
  oval(ctx, 16, -23, 11, 8, 0.2, PREMAN.skinL, 0);
  oval(ctx, -1, -31, 8, 12, 0.2, PREMAN.skinD, 0);
  ctx.strokeStyle = '#2d1c18'; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
  const curls = [
    [2, -33, 1, 3.0], [6.4, -29, 1.4, 3.6], [11.4, -31, 1.1, 3.2], [2.6, -26.8, 1.3, 3.0],
    [8.2, -24.2, 1.2, 3.0], [13.6, -26.2, 1, 2.8], [17, -32.4, 0.9, 2.6], [-2.6, -29, 1, 2.8],
  ];
  for (const [hx, hy, r, sy] of curls) {
    ctx.beginPath();
    ctx.moveTo(hx, hy + sy);
    ctx.bezierCurveTo(hx - r * 2.2, hy + sy * 0.2, hx - r * 1.8, hy - sy * 0.9, hx - r * 0.2, hy - sy * 0.6);
    ctx.bezierCurveTo(hx + r * 1.5, hy - sy * 0.4, hx + r * 1.2, hy + sy * 0.4, hx + r * 0.2, hy + sy * 0.2);
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); chest(ctx); fp(ctx, null, 3.8);
  curve(ctx, (c) => { c.moveTo(-6.4, -33.6); c.quadraticCurveTo(0, -31, 6, -32.6); }, PREMAN.skinD, 2.0);

  // gold rope chain + Rp medallion
  inkCurve(ctx, (c) => { c.moveTo(-8, -38.5); c.bezierCurveTo(-7, -24, 3, -16.4, 8.4, -18.4); c.bezierCurveTo(13.6, -20.8, 20.4, -28, 24.6, -38.4); }, PREMAN.gold, 4.6, 3.2);
  curve(ctx, (c) => { c.moveTo(-6.8, -34); c.bezierCurveTo(-3.6, -24.6, 2, -19, 6.4, -19.8); }, PREMAN.goldL, 1.8);
  for (const [lx, ly, la] of [[-4.8, -30.6, 0.4], [-1.6, -25.4, 0.7], [2.4, -21.2, 1.1], [11, -19.4, 1.9], [16, -23.4, 2.3], [20.4, -29.2, 2.6], [23.2, -34.6, 2.7]]) {
    oval(ctx, lx, ly, 1.9, 1.2, la, PREMAN.goldD, 1.4);
  }
  oval(ctx, 9.4, -14.6, 8.2, 8.2, 0, PREMAN.gold, 3.4);
  oval(ctx, 9.4, -14.6, 5.3, 5.3, 0, PREMAN.goldL, 2.0);
  text(ctx, 'Rp', 9.4, -14.4, 7.6, '#5a3a0c', INK, 1.6, { font: '"Arial Black", Impact, sans-serif' });

  // belt + gold buckle
  ctx.save();
  rrPath(ctx, -30, 5.4, 64, 9.6, 3.4);
  ctx.fillStyle = '#2a2029'; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 3.6; ctx.stroke();
  ctx.restore();
  rr(ctx, 2.4, 3.8, 15.4, 12.6, 3.6, PREMAN.gold, 3.4);
  rr(ctx, 6, 7, 8.2, 6.2, 1.8, '#7e1818', 2.0);
  curve(ctx, (c) => { c.moveTo(4.6, 6); c.lineTo(11, 6); }, PREMAN.goldL, 1.8);

  // ---------- front arm + golok
  const drawWeaponArm = () => {
    const S = { x: 24, y: -42 };
    const dx = P.hand.x - S.x, dy = P.hand.y - S.y, dl = Math.hypot(dx, dy) || 1;
    let px = -dy / dl, py = dx / dl;
    if (px < 0) { px = 0.28; py = Math.max(0.35, Math.abs(py)); }
    const pl = Math.hypot(px, py) || 1; px /= pl; py /= pl;
    const E = { x: (S.x + P.hand.x) / 2 + px * 11, y: (S.y + P.hand.y) / 2 + py * 11 };
    premanArm(ctx, S, E, P.hand, { bracelet: true });
    ctx.save();
    ctx.translate(P.hand.x, P.hand.y);
    ctx.rotate(P.wrot);
    drawGolok(ctx, s + 0.4, { glow: P.glow });
    ctx.restore();
    oval(ctx, P.hand.x + 1.2, P.hand.y - 1.4, 4.6, 3.4, P.wrot * 0.2, PREMAN.skinL, 2.6);
  };

  if (P.behind) drawWeaponArm();

  // ---------- head
  drawPremanHead(ctx, P, s);

  if (!P.behind) drawWeaponArm();

  // ---------- slash arcs
  if (P.slash > 0) {
    ctx.save();
    ctx.translate(20, -44);
    if (P.ak === 'slam') {
      ctx.rotate(0.8);
      ctx.beginPath();
      ctx.arc(0, 0, 132, -1.05, 0.42, false);
      ctx.arc(-10, -14, 112, 0.42, -1.05, true);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,247,222,0.92)'; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 3.4; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,150,50,0.75)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 0, 122, -0.95, 0.32); ctx.stroke();
    } else {
      const sweep = P.ak === 'sweep';
      ctx.rotate(sweep ? 0.25 : 0.08);
      ctx.beginPath();
      ctx.arc(0, 0, 134, sweep ? -2.3 : -1.95, sweep ? 0.5 : 0.36, false);
      ctx.arc(-10, -12, 112, sweep ? 0.5 : 0.36, sweep ? -2.3 : -1.95, true);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,248,224,0.93)'; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 3.6; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,134,42,0.8)'; ctx.lineWidth = 5.5; ctx.beginPath(); ctx.arc(0, 0, 123, sweep ? -2.2 : -1.86, sweep ? 0.4 : 0.26); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(0, 0, 131, sweep ? -1.7 : -1.5, sweep ? 0.1 : 0.05); ctx.stroke();
    }
    ctx.restore();
  }

  // windup glint + charge aura around raised blade
  if (P.glintOn) {
    const ang = P.wrot;
    const tx = P.hand.x + 110 * Math.cos(ang) - (-32) * Math.sin(ang);
    const ty = P.hand.y + 110 * Math.sin(ang) + (-32) * Math.cos(ang);
    oval(ctx, P.hand.x - 10, P.hand.y - 30, 34, 34, 0, null, 4.5, INK);
    oval(ctx, P.hand.x - 10, P.hand.y - 30, 34, 34, 0, null, 2.0, '#ff7a2c');
    glint(ctx, tx, ty, 12, 0.3);
  }

  // cast aura swirls
  if (P.spinAura) {
    for (let i = 0; i < 3; i++) {
      const a = s * 4 + i * TAU / 3;
      const rx = 48 + Math.sin(s * 3 + i) * 4;
      ctx.save();
      ctx.translate(0, -40);
      ctx.rotate(a * 0.4);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, 24, a * 0.2, a, a + 1.25);
      ctx.strokeStyle = INK; ctx.lineWidth = 7.5; ctx.lineCap = 'round'; ctx.stroke();
      ctx.strokeStyle = i === 1 ? '#ffe36a' : '#ff7a2c'; ctx.lineWidth = 3.4; ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore(); // body transform

  // ---------- 4. root-space effects
  if (P.anim === 'attack') {
    if (P.slamImpact) {
      bossGroundBurst(ctx, P.slamImpact.x, P.slamImpact.y, P.slamImpact.r, ['#fff3c4', '#ffb02e'], 0.2);
      strokeLine(ctx, [[P.slamImpact.x - 30, -3], [P.slamImpact.x - 48, -10], [P.slamImpact.x - 66, -4]], '#ffd24a', 2.8, 2.4);
      strokeLine(ctx, [[P.slamImpact.x + 10, -3], [P.slamImpact.x + 28, -10], [P.slamImpact.x + 42, -5]], '#ffd24a', 2.6, 2.2);
      bossGroundBurst(ctx, 92, -2, 9, ['#fff3c4', '#ffb02e'], 0.6);
    } else if (P.ak === 'charge') {
      speedLines(ctx, -34, -56, 34, 4, 12, '#fff1c2', 0.06);
      speedLines(ctx, -44, -24, 26, 3, 10, '#fff1c2', 0.06);
    } else if (P.roarRing) {
      shockRing(ctx, 2, -66, 66 + Math.sin(s * 12) * 5, 48 + Math.sin(s * 12) * 3, '#ffcf4a', 5.5, 0.85);
      shockRing(ctx, 2, -66, 92 + Math.sin(s * 12 + 1) * 6, 64 + Math.sin(s * 12 + 1) * 4, '#ff6a2c', 3.6, 0.55);
    } else if (P.spinAura) {
      shockRing(ctx, 4, -58, 72 + Math.sin(s * 9) * 4, 60 + Math.sin(s * 9) * 3, '#ffcf4a', 5.0, 0.7);
    } else {
      const tipX = P.ak === 'sweep' ? 146 : 150;
      const tipY = P.ak === 'sweep' ? -54 : -74;
      actionBurst(ctx, tipX, tipY, 15, 0.4, '#fff3c4');
      actionBurst(ctx, tipX - 14, tipY + 24, 8, 0.8, '#ffb02e');
      speedLines(ctx, 30, -58, 24, 3, 12, '#fff3d6', 0.05);
    }
  } else if (P.anim === 'hit') {
    actionBurst(ctx, -34, -58, 11, 0.5, '#fff3c4');
    strokeLine(ctx, [[-40, -78], [-48, -88]], '#fff3d6', 3.0, 2.6);
    strokeLine(ctx, [[-24, -86], [-28, -96]], '#fff3d6', 3.0, 2.6);
    strokeLine(ctx, [[-52, -64], [-62, -68]], '#fff3d6', 3.0, 2.6);
  } else if (P.stars) {
    dizzyStars(ctx, 3, -142, 26, 8, s * 0.9, 4, 9.5);
  } else if (P.anim === 'spawn') {
    oval(ctx, -42, 1, 9, 7, 0, '#f1ece3', 3.2);
    oval(ctx, 38, 1, 8, 6, 0, '#f1ece3', 3.0);
  }
  if (rage && P.anim === 'idle') {
    for (let i = 0; i < 5; i++) {
      const ph = ((s * 0.55 + i * 0.21) % 1);
      const ex = -38 + i * 19 + Math.sin(s * 2 + i) * 6;
      const ey = -18 - ph * 116;
      ctx.save();
      ctx.globalAlpha = (1 - ph) * 0.85;
      oval(ctx, ex, ey, 2.4, 2.4, 0, i % 2 ? '#ffd24a' : '#ff6a2c', 0);
      ctx.restore();
    }
  }
}

/* =========================================================================
   BOSS 2 — TAIPAN (Stage 2 boss, ~138px, money-cape + briefcase cannon)
   ========================================================================= */

const TAIPAN = {
  suit: '#f4efe2', suitHi: '#fffdf5', suitD: '#cdc3af', suitSh: '#a69b87',
  gold: '#e7b12a', goldL: '#ffe58a', goldD: '#9a6712', goldSh: '#6d470b',
  shirt: '#177a55', shirtD: '#0e5239', shirtL: '#2fa476',
  skin: '#f0c7a4', skinL: '#ffe1c6', skinD: '#cb9374', cheek: '#ef9f8e',
  hair: '#1d161e', hairHi: '#514152',
  emerald: '#17805b', emeraldL: '#43c08e', emeraldD: '#0c4a34',
  mouth: '#5a1a1e', tongue: '#d46060',
};

const BILL_PAL = [
  { bg: '#86c06d', hi: '#b9e2a2', ink: '#2d5b3c', dark: '#5a9a54' },
  { bg: '#efe0ad', hi: '#fff6d8', ink: '#6b5827', dark: '#c9b274' },
  { bg: '#52a97b', hi: '#8fd6aa', ink: '#144a35', dark: '#2a7c57' },
  { bg: '#f2c94f', hi: '#fff0a4', ink: '#7a5310', dark: '#c99a2a' },
];

function drawBill(ctx, x, y, w, h, rot, palIdx, lw) {
  const p = BILL_PAL[((palIdx % 4) + 4) % 4];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot || 0);
  rr(ctx, -w / 2, -h / 2, w, h, h * 0.14, p.bg, lw === undefined ? 2.6 : lw);
  // inner border
  rrPath(ctx, -w / 2 + 1.7, -h / 2 + 1.5, w - 3.4, h - 3, h * 0.08);
  fp(ctx, null, 1.15, p.ink);
  // highlight corner band
  poly(ctx, [[-w / 2 + 1.4, -h / 2 + 1.4], [-w / 2 + w * 0.42, -h / 2 + 1.4], [-w / 2 + 1.4, h * 0.14]], p.hi, 0);
  // portrait medallion on the left
  oval(ctx, -w * 0.24, 0, h * 0.25, h * 0.29, 0, p.dark, 1.2, p.ink);
  oval(ctx, -w * 0.24, -h * 0.07, h * 0.09, h * 0.1, 0, p.ink, 0);
  ctx.beginPath();
  ctx.arc(-w * 0.24, h * 0.16, h * 0.15, Math.PI, 0, true);
  ctx.closePath(); ctx.fillStyle = p.ink; ctx.fill();
  // Rp denomination on the right
  text(ctx, 'Rp', w * 0.17, h * 0.02, Math.max(6, h * 0.5), p.ink, null, 0, { font: '"Arial Black", Impact, sans-serif', scaleX: 0.92 });
  oval(ctx, -w / 2 + 3.2, -h / 2 + 3.1, 0.9, 0.9, 0, p.ink, 0);
  oval(ctx, w / 2 - 3.2, h / 2 - 3.1, 0.9, 0.9, 0, p.ink, 0);
  ctx.restore();
}

function drawGoldShot(ctx, x, y, sc, rot, trail, flipGreen) {
  // Tycoon's flaming envelope projectile (emerald-gold flame trail).
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot || 0);
  ctx.scale(sc || 1, sc || 1);
  if (trail) {
    const L = trail;
    const tongue = (fill, s, lw) => {
      ctx.beginPath();
      ctx.moveTo(5, -5.2 * s);
      ctx.bezierCurveTo(-L * 0.22, -11.5 * s, -L * 0.62, -5 * s, -L, 0);
      ctx.bezierCurveTo(-L * 0.62, 3.6 * s, -L * 0.28, 8.8 * s, 4, 5.4 * s);
      ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
      if (lw) { ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(); }
    };
    tongue(flipGreen ? '#22a870' : '#e2a421', 1.04, 2.3);
    tongue(flipGreen ? '#7fe0ae' : '#ffd95a', 0.76, 0);
    tongue('#fff5c8', 0.42, 0);
    oval(ctx, -L * 0.88, -6.4, 2.2, 1.6, 0.4, '#ffe27a', 1.4);
    oval(ctx, -L * 0.6, 7.4, 1.8, 1.4, -0.3, '#2cc084', 1.4);
  }
  // envelope
  rr(ctx, -7, -5, 14, 10, 1.6, '#fff4d8', 2.6);
  curve(ctx, (c) => { c.moveTo(-6, -3.8); c.lineTo(0, 0.8); c.lineTo(6, -3.8); }, '#157a56', 1.8);
  oval(ctx, 0, 1, 2.2, 2.2, 0, TAIPAN.gold, 1.4);
  oval(ctx, -0.6, 0.4, 0.7, 0.7, 0, '#fff5c8', 0);
  ctx.restore();
}

function drawBriefcaseCannon(ctx, s, opts) {
  // origin = hand gripping the handle; aimed to the right (+x).
  const o = opts || {};
  const glow = clamp(o.glow || 0, 0, 1.4);
  const firing = o.firing || 0;
  // charge glow behind muzzle
  if (glow > 0.02) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, 0.36 * glow);
    oval(ctx, 47, 21, 19 + glow * 5, 19 + glow * 5, 0, '#ffd348', 0);
    ctx.globalAlpha = Math.min(1, 0.34 * glow);
    oval(ctx, 47, 21, 12 + glow * 3, 12 + glow * 3, 0, '#35c48b', 0);
    ctx.restore();
  }
  // handle (inverted U) — hand grips around (0,0)
  inkCurve(ctx, (c) => { c.moveTo(-7.5, 9); c.lineTo(-7.5, 2); c.quadraticCurveTo(-7.5, -2.2, -3.5, -2.2); c.lineTo(3.5, -2.2); c.quadraticCurveTo(7.5, -2.2, 7.5, 2); c.lineTo(7.5, 9); }, TAIPAN.gold, 4.4, 3.0);
  curve(ctx, (c) => { c.moveTo(-5.8, 7.6); c.lineTo(-5.8, 2); c.quadraticCurveTo(-5.8, -0.4, -3, -0.4); }, TAIPAN.goldL, 1.4);

  // case shadow + body
  rr(ctx, -25.5, 9.4, 48, 28, 7.5, '#6f490c', 4.2);
  rr(ctx, -24, 7, 48, 28, 7.5, TAIPAN.gold, 4.2);
  ctx.save();
  rrPath(ctx, -24, 7, 48, 28, 7.5); ctx.clip();
  // top highlight / bottom shade
  rr(ctx, -26, 6, 52, 7, 3, '#f8cf58', 0);
  rr(ctx, -26, 29, 52, 8, 3, '#b27a16', 0);
  // diagonal shine
  poly(ctx, [[-17, 5], [-6, 5], [-17, 36], [-25, 36]], 'rgba(255,248,214,0.35)', 0);
  // emerald pinstripe inlays
  curve(ctx, (c) => { c.moveTo(-20, 32.4); c.quadraticCurveTo(0, 35.6, 21, 32.4); }, '#147a56', 2.2);
  curve(ctx, (c) => { c.moveTo(-20, 9.6); c.quadraticCurveTo(0, 7.4, 21, 9.6); }, '#147a56', 1.6);
  ctx.restore();
  // gold reinforcing straps
  for (const sx of [-14, 12]) {
    rr(ctx, sx, 7, 4.6, 28, 1.4, TAIPAN.goldL, 2.0);
    oval(ctx, sx + 2.3, 12, 1.1, 1.1, 0, '#8a5c12', 0);
    oval(ctx, sx + 2.3, 30, 1.1, 1.1, 0, '#8a5c12', 0);
  }
  // corner rivets
  for (const [rx, ry] of [[-19.6, 12.6], [20.2, 12.6], [-19.6, 29.6], [20.2, 29.6]]) oval(ctx, rx, ry, 1.5, 1.5, 0, '#fff0aa', 1.3);
  // body outline again for crisp overlap
  rrPath(ctx, -24, 7, 48, 28, 7.5); fp(ctx, null, 4.2);
  // emerald Rp medallion
  oval(ctx, -0.5, 22, 9.6, 9.6, 0, TAIPAN.goldL, 3.4);
  oval(ctx, -0.5, 22, 6.8, 6.8, 0, TAIPAN.emerald, 2.2);
  curve(ctx, (c) => { c.moveTo(-5, 18.4); c.quadraticCurveTo(-2, 16.6, 1.4, 16.8); }, TAIPAN.emeraldL, 1.6);
  text(ctx, 'Rp', -0.5, 22.8, 7.2, TAIPAN.goldL, INK, 1.6, { font: '"Arial Black", Impact, sans-serif' });

  // barrel assembly protruding right
  rr(ctx, 22, 13.5, 19, 15, 3, '#c98f1b', 3.8);
  ctx.save();
  rrPath(ctx, 22, 13.5, 19, 15, 3); ctx.clip();
  rr(ctx, 22, 13.5, 19, 4.2, 0, '#f7cb50', 0);
  rr(ctx, 22, 25.2, 19, 4, 0, '#a36f16', 0);
  curve(ctx, (c) => { c.moveTo(25, 22.4); c.lineTo(39, 22.4); }, '#147a56', 1.8);
  ctx.restore();
  // flared rim
  rr(ctx, 37.5, 9.5, 8.5, 23, 3.2, '#f6c948', 3.8);
  curve(ctx, (c) => { c.moveTo(40.4, 12.4); c.lineTo(40.4, 25); }, '#fff0ac', 1.8);
  oval(ctx, 41.2, 21, 2.2, 1.8, 0, '#8a5c12', 1.2);
  // dark bore
  oval(ctx, 45.2, 21, 4.4, 10.2, 0, '#21151a', 3.0);
  oval(ctx, 45.6, 21, 2.3, 7.0, 0, '#4d2d22', 0);
  // sight / hammer fin
  poly(ctx, [[27, 9], [31.5, 3.2], [35.5, 9]], TAIPAN.goldL, 2.4);
  oval(ctx, 31.5, 7, 1.5, 1.5, 0, TAIPAN.emerald, 1.2);

  // glowing bore / muzzle flash
  if (glow > 0.02) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, 0.55 * glow);
    oval(ctx, 45.5, 21, 3.4, 7.4, 0, '#ffe36a', 0);
    oval(ctx, 45.5, 21, 1.7, 5.0, 0, '#fffbe0', 0);
    ctx.restore();
  }
  if (firing > 0.05) {
    ctx.save();
    ctx.translate(54, 21);
    ctx.globalAlpha = Math.min(1, firing);
    starPath(ctx, 9, 22, 10.5, 0.2);
    fp(ctx, '#fff6cf', 3.2);
    starPath(ctx, 7, 14, 6, 0.5);
    fp(ctx, '#ffcf3a', 2.4);
    oval(ctx, 2, 0, 5, 4, 0, '#37b987', 0);
    // flame tongues
    flameTongue(ctx, 13, -7, 15, 6, 0.9, '#ffb02e');
    flameTongue(ctx, 14, 7, 14, 5.6, -0.95, '#2fbd87');
    ctx.restore();
  }
}

function drawCrown(ctx, s, tilt) {
  // gold crown with emerald & ruby jewels; origin at base centre
  ctx.save();
  ctx.rotate(tilt || 0);
  const spikes = (c) => {
    c.moveTo(-17.5, 2);
    c.lineTo(-18.5, -11);
    c.lineTo(-11, -6.4);
    c.lineTo(-8.4, -18.4);
    c.lineTo(-2, -9.6);
    c.lineTo(3.2, -20.4);
    c.lineTo(8.6, -9.6);
    c.lineTo(14.8, -16.4);
    c.lineTo(17.4, -7.6);
    c.lineTo(17.5, 2);
    c.closePath();
  };
  ctx.beginPath(); spikes(ctx); ctx.fillStyle = TAIPAN.gold; ctx.fill();
  ctx.save(); ctx.clip();
  poly(ctx, [[-18, -20], [-6, -20], [-13, 4], [-22, 4]], '#f8d252', 0);
  poly(ctx, [[9, -20], [20, -20], [20, 4], [12, 4]], '#b88116', 0);
  poly(ctx, [[5, -20], [9, -20], [10, 4], [5, 4]], 'rgba(255,255,255,0.35)', 0);
  ctx.restore();
  ctx.beginPath(); spikes(ctx); fp(ctx, null, 3.6);
  // band
  rr(ctx, -18, -4.6, 36, 9, 2.8, TAIPAN.gold, 3.6);
  curve(ctx, (c) => { c.moveTo(-14.6, -2.6); c.lineTo(14.6, -2.6); }, TAIPAN.goldL, 2.0);
  curve(ctx, (c) => { c.moveTo(-14.6, 2.2); c.lineTo(14.6, 2.2); }, '#a97516', 1.8);
  // jewels
  oval(ctx, 0, 0, 4.0, 4.6, 0, TAIPAN.emerald, 2.2);
  oval(ctx, -1.1, -1.5, 1.2, 1.3, 0, '#9df0c8', 0);
  oval(ctx, -10.4, 0.2, 2.6, 3.0, 0, '#cf2c2a', 1.8);
  oval(ctx, 10.4, 0.2, 2.6, 3.0, 0, '#cf2c2a', 1.8);
  // spike-tip pearls
  for (const [px, py, pr] of [[-18.6, -11, 2.7], [-8.4, -18.4, 2.8], [3.2, -20.4, 3.2], [14.8, -16.4, 2.7]]) {
    oval(ctx, px, py, pr, pr, 0, TAIPAN.goldL, 2.4);
    oval(ctx, px - pr * 0.3, py - pr * 0.3, pr * 0.35, pr * 0.35, 0, '#fffdf0', 0);
  }
  ctx.restore();
}

function taipanMouth(ctx, mode) {
  if (mode === 'laugh') {
    oval(ctx, 9.2, 15.6, 12.6, 8.2, 0.07, '#4a1418', 3.2);
    ctx.save();
    ovalPath(ctx, 9.2, 15.6, 11.2, 6.8, 0.07); ctx.clip();
    rr(ctx, -2, 8.4, 24, 4.4, 1.6, '#fff6e0', 2.0);
    curve(ctx, (c) => { c.moveTo(2.6, 8.8); c.lineTo(2.6, 12.8); c.moveTo(7.6, 8.8); c.lineTo(7.6, 13); c.moveTo(12.6, 8.8); c.lineTo(12.6, 12.8); c.moveTo(17.4, 8.8); c.lineTo(17.4, 12.6); }, INK, 1.4);
    rr(ctx, 14.2, 9.4, 3.4, 3.2, 0.7, TAIPAN.gold, 1.0);
    oval(ctx, 11, 20, 7.6, 3.8, 0.04, TAIPAN.tongue, 1.8);
    ctx.restore();
  } else if (mode === 'grit') {
    rr(ctx, 0.6, 11.4, 19.4, 6.8, 2.4, '#fff6e0', 2.8);
    curve(ctx, (c) => { c.moveTo(4.8, 11.8); c.lineTo(4.8, 17.8); c.moveTo(9.8, 11.8); c.lineTo(9.8, 17.8); c.moveTo(14.8, 11.8); c.lineTo(14.8, 17.8); }, INK, 1.4);
    rr(ctx, 11.6, 12.6, 3.4, 3.4, 0.6, TAIPAN.gold, 1.0);
  } else if (mode === 'ouch') {
    oval(ctx, 9, 15.2, 6.8, 5.2, 0.1, '#4a1418', 2.8);
    rr(ctx, 3.6, 11, 10.6, 3, 1, '#fff6e0', 1.6);
    oval(ctx, 9.4, 18.2, 3.8, 2.1, 0, TAIPAN.tongue, 0);
  } else if (mode === 'dizzy') {
    inkCurve(ctx, (c) => { c.moveTo(-1.6, 14.4); c.quadraticCurveTo(2.6, 17.6, 6.6, 14.2); c.quadraticCurveTo(10.6, 17.6, 14.6, 14); c.quadraticCurveTo(18, 16.4, 21.4, 13.4); }, INK, 3.0, 0);
    oval(ctx, 16.4, 18.2, 4.0, 3.2, 0.25, TAIPAN.tongue, 2.2);
  } else {
    // wide tycoon grin: open dark mouth, bright teeth band, gold tooth
    const grin = (c) => {
      c.moveTo(-3.4, 10.4);
      c.quadraticCurveTo(2.4, 21.2, 12.8, 21.6);
      c.quadraticCurveTo(22.2, 21.2, 27.4, 9.4);
      c.quadraticCurveTo(19, 15.4, 9, 14.6);
      c.quadraticCurveTo(2, 13.8, -3.4, 10.4);
      c.closePath();
    };
    ctx.beginPath(); grin(ctx); ctx.fillStyle = '#4a1418'; ctx.fill();
    ctx.save(); ctx.beginPath(); grin(ctx); ctx.clip();
    // upper teeth row
    rr(ctx, -5, 9.6, 34, 5.8, 2.0, '#fff6e0', 2.2);
    curve(ctx, (c) => { c.moveTo(1.2, 10); c.lineTo(1.2, 15.2); c.moveTo(6.2, 10); c.lineTo(6.2, 15.4); c.moveTo(11.4, 10.2); c.lineTo(11.4, 15.6); c.moveTo(16.6, 10.2); c.lineTo(16.6, 15.4); c.moveTo(21.6, 10); c.lineTo(21.6, 14.8); }, INK, 1.5);
    rr(ctx, 12.4, 10.6, 4.0, 3.8, 0.7, TAIPAN.gold, 1.2);
    // tongue peeking in the dark gap
    oval(ctx, 12.2, 20.4, 6.6, 3.0, 0.05, TAIPAN.tongue, 0);
    ctx.restore();
    ctx.beginPath(); grin(ctx); fp(ctx, null, 3.0);
    curve(ctx, (c) => { c.moveTo(25.6, 10.8); c.quadraticCurveTo(28.4, 7.8, 27.2, 4.6); }, INK, 2.2);
  }
}

function drawTaipanHead(ctx, P, s) {
  const eye = P.eye || 'smug';
  const mouth = P.mouth || 'smug';
  ctx.save();
  ctx.translate(4, -65);
  ctx.rotate(P.headRot || 0);

  // ear + gold ear stud
  oval(ctx, -19.4, -0.6, 4.8, 6.4, -0.12, TAIPAN.skin, 3.6);
  curve(ctx, (c) => { c.moveTo(-20.8, 0); c.quadraticCurveTo(-18.2, 0.8, -20, 2.4); }, TAIPAN.skinD, 1.7);
  oval(ctx, -20, 4.6, 1.8, 1.8, 0, TAIPAN.gold, 1.4);

  // pear-shaped tycoon face (jowls!)
  const head = (c) => {
    c.moveTo(-17.4, -8);
    c.bezierCurveTo(-19.4, -16.4, -10, -23, 1.6, -22.4);
    c.bezierCurveTo(12.4, -21.8, 19.6, -15, 21, -5);
    c.bezierCurveTo(23.4, 3.4, 23.4, 12.4, 16.4, 18.8);
    c.bezierCurveTo(9.4, 25.4, -4.4, 26.4, -12.6, 21.4);
    c.bezierCurveTo(-20.4, 16.4, -21.4, 5.4, -17.4, -8);
    c.closePath();
  };
  ctx.beginPath(); head(ctx); ctx.fillStyle = TAIPAN.skin; ctx.fill();
  ctx.save(); ctx.clip();
  // under-jowl shade
  oval(ctx, -4, 25, 26, 10, 0.05, TAIPAN.skinD, 0);
  // forehead highlight
  oval(ctx, 7, -13, 12, 5, -0.1, TAIPAN.skinL, 0);
  // rosy cheek
  oval(ctx, 4.4, 8.8, 6.4, 4.0, 0.1, 'rgba(239,140,130,0.42)', 0);
  ctx.restore();
  ctx.beginPath(); head(ctx); fp(ctx, null, 4.2);
  // double-chin creases
  curve(ctx, (c) => { c.moveTo(-9, 21.6); c.quadraticCurveTo(2, 25.8, 13.4, 20); c.moveTo(-11.6, 17); c.quadraticCurveTo(-6, 20.6, 0, 21.2); }, TAIPAN.skinD, 2.0);

  // slicked black hair with widow's peak and grease shine
  const hair = (c) => {
    c.moveTo(-18.2, -7);
    c.bezierCurveTo(-20, -16.4, -12, -25.4, 1.4, -25);
    c.bezierCurveTo(11.6, -24.6, 18.8, -18.4, 20.2, -10.4);
    c.bezierCurveTo(14, -16.4, 6.4, -17.4, 2.2, -13.6);
    c.bezierCurveTo(-3.6, -17.4, -11.4, -15.4, -18.2, -7);
    c.closePath();
  };
  ctx.beginPath(); hair(ctx); fp(ctx, TAIPAN.hair, 3.8);
  inkCurve(ctx, (c) => { c.moveTo(-12.4, -16.4); c.bezierCurveTo(-5, -22.4, 6.4, -22, 13.4, -15.8); }, TAIPAN.hairHi, 2.4, 0);
  inkCurve(ctx, (c) => { c.moveTo(-14.4, -11.6); c.bezierCurveTo(-8.6, -16.4, 0.4, -17.2, 6.4, -15); }, '#3a2d3c', 1.8, 0);
  // sideburn
  poly(ctx, [[-18.4, -8], [-12.6, -11.6], [-13.8, -3.4], [-17.6, 0.4]], TAIPAN.hair, 2.4);

  // golden crown (tilted)
  ctx.save();
  ctx.translate(-1.4 + (P.crownDx || 0), -20.4 + (P.crownDy || 0));
  drawCrown(ctx, s, -0.08 + (P.crownRot || 0));
  ctx.restore();

  // ---- eyes + monocle
  const exL = -4.2, exR = 9.4, ey = -4.6;
  // monocle chain (behind rim)
  inkCurve(ctx, (c) => { c.moveTo(-10.6, 2); c.bezierCurveTo(-16, 9, -10, 13, -14.4, 19.4); }, TAIPAN.gold, 1.6, 1.2);
  if (eye === 'hit') {
    strokeLine(ctx, [[-8.8, -7.6], [-3.2, -4.4], [-8.8, -1.2]], INK, 3.0, 0);
    strokeLine(ctx, [[14.8, -7.6], [9.4, -4.6], [14.8, -1.4]], INK, 3.0, 0);
    strokeLine(ctx, [[-10.6, -12.8], [-1.4, -11]], INK, 3.4, 0);
    strokeLine(ctx, [[18.4, -12.6], [9.8, -11]], INK, 3.4, 0);
  } else if (eye === 'dizzy') {
    for (const ex of [-4.4, 9.6]) {
      oval(ctx, ex, ey, 4.8, 4.8, 0, '#fff3cc', 2.6);
      inkCurve(ctx, (c) => { c.moveTo(ex - 2, ey + 0.2); c.bezierCurveTo(ex - 2, ey - 3.2, ex + 2.6, ey - 3.2, ex + 2.6, ey + 0.2); c.bezierCurveTo(ex + 2.6, ey + 2.8, ex - 1.2, ey + 2.8, ex - 1.2, ey + 0.8); }, INK, 1.7, 0);
    }
  } else if (eye === 'closed' || eye === 'laugh') {
    inkCurve(ctx, (c) => { c.moveTo(-8.8, -4); c.quadraticCurveTo(-4.2, -8.6, 1.2, -4.4); }, INK, 3.2, 0);
    inkCurve(ctx, (c) => { c.moveTo(5.2, -4.4); c.quadraticCurveTo(9.8, -8.8, 14.8, -4.6); }, INK, 3.2, 0);
  } else {
    const fierce = eye === 'fierce' || eye === 'angry';
    const glow = eye === 'glow';
    const ry = fierce ? 3.8 : 5.0;
    if (glow) {
      oval(ctx, exL, ey, 7, 6.6, 0, 'rgba(255,214,80,0.4)', 0);
      oval(ctx, exR, ey, 7, 6.6, 0, 'rgba(255,214,80,0.4)', 0);
    }
    // monocle glass
    oval(ctx, exL, ey, 6.2, 6.2, 0, 'rgba(180,246,225,0.28)', 0);
    eyeWhite(ctx, exL, ey, 4.2, ry - 0.5, -0.06, 1.8, 0.5, glow ? '#ffe36a' : '#fff4d6', 2.2);
    eyeWhite(ctx, exR, ey, 4.8, ry, 0.06, 1.9, 0.7, glow ? '#ffe36a' : '#fff4d6', 2.4);
    if (glow) {
      oval(ctx, exL + 1.8, ey + 0.5, 2.0, 2.1, 0, '#fffce4', 0);
      oval(ctx, exR + 1.9, ey + 0.7, 2.0, 2.1, 0, '#fffce4', 0);
    }
    // thin arched brows
    const bl = fierce ? [[-10.4, -12.2], [1.6, -8.6]] : [[-10.6, -12.4], [1.4, -10.8]];
    const br = fierce ? [[18.2, -12.8], [5.6, -9]] : [[18.4, -13], [5.4, -11.4]];
    strokeLine(ctx, bl, INK, 3.4, 0);
    strokeLine(ctx, br, INK, 3.4, 0);
    // monocle rim
    oval(ctx, exL, ey, 7.5, 7.5, 0, null, 5.0, INK);
    oval(ctx, exL, ey, 7.5, 7.5, 0, null, 2.6, TAIPAN.gold);
    curve(ctx, (c) => { c.moveTo(-8.3, -8.4); c.quadraticCurveTo(-5.6, -10.8, -2.6, -10.2); }, '#fff7d4', 1.7);
  }
  // pop-out monocle on hit
  if (P.monocleOut) {
    oval(ctx, 26, -16, 6.4, 6.4, 0.3, null, 4.4, INK);
    oval(ctx, 26, -16, 6.4, 6.4, 0.3, null, 2.2, TAIPAN.gold);
    glintSmall(ctx, 26, -16, 4.4, '#fff7d4');
  }

  // nose: longish snobby pointy-round
  oval(ctx, 13.4, 2.2, 5.4, 6.4, 0.22, '#e9ae94', 3.6);
  oval(ctx, 11.8, 0.2, 2.2, 1.6, -0.3, '#ffd9c4', 0);
  inkCurve(ctx, (c) => { c.moveTo(10.2, 6.4); c.quadraticCurveTo(12.6, 8.2, 15, 7); }, INK, 1.9, 0);

  // mouth
  taipanMouth(ctx, mouth);

  // pointy handlebar moustache (thin & sharp)
  inkCurve(ctx, (c) => { c.moveTo(10.4, 7.4); c.bezierCurveTo(3, 5.4, -7.4, 5.8, -14.4, 8.6); c.bezierCurveTo(-19, 10.4, -22.4, 6, -20.6, -0.2); c.bezierCurveTo(-19.4, 4.2, -17, 6.6, -14.2, 6.8); }, INK, 3.4, 0);
  inkCurve(ctx, (c) => { c.moveTo(11.6, 7.2); c.bezierCurveTo(19.6, 6.6, 28, 6.2, 33.6, 3.2); c.bezierCurveTo(38.6, 0.4, 39.6, -5.2, 36.2, -9.8); c.bezierCurveTo(36.6, -4.8, 33.8, -0.6, 30.2, 1.2); }, INK, 3.4, 0);
  curve(ctx, (c) => { c.moveTo(16, 5.4); c.quadraticCurveTo(26, 4.8, 34.8, 0); }, '#5f4d4e', 1.3);

  ctx.restore(); // head transform
}

function drawMoneyCape(ctx, s, spread) {
  // Draws both tattered emerald-money wings behind the tycoon, in body-local coords.
  const sp = clamp(spread, 0, 1);
  const w1 = Math.sin(s * 2.6), w2 = Math.sin(s * 2.6 + 1.25);

  // helper to draw one wing backing
  const wing = (pts, foldA, foldB) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    ctx.bezierCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1], pts[3][0], pts[3][1]);
    for (let i = 4; i < pts.length; i++) {
      if (pts[i].length === 2) ctx.lineTo(pts[i][0], pts[i][1]);
      else ctx.bezierCurveTo(pts[i][0], pts[i][1], pts[i][2], pts[i][3], pts[i][4], pts[i][5]);
    }
    ctx.closePath();
  };

  // ---------------- right wing (behind)
  const rs = 0.34 + sp * 0.86;
  const rox = 66 + 34 * rs, roy = -42 - 22 * rs, rob = 3 - 14 * rs + w2 * 3;
  const rPts = [
    [12, -53], [24, -59], [rox - 28, roy - 7], [rox, roy],
    [rox + 5, roy + 11], [rox - 3, roy + 18], [rox + 6, roy + 28], [rox + 1, rob + 4 + w1 * 2.5],
    [rox - 9, rob - 3], [rox - 19, rob + 3 - w2 * 2], [rox - 29, rob - 4],
    [26, 0, 18, -8, 10, -18],
  ];
  ctx.save();
  wing(rPts); fp(ctx, '#104c38', 4.4);
  ctx.save();
  ctx.beginPath(); ctx.moveTo(rPts[0][0], rPts[0][1]); ctx.bezierCurveTo(rPts[1][0], rPts[1][1], rPts[2][0], rPts[2][1], rPts[3][0], rPts[3][1]);
  for (let i = 4; i < rPts.length; i++) { if (rPts[i].length === 2) ctx.lineTo(rPts[i][0], rPts[i][1]); else ctx.bezierCurveTo(rPts[i][0], rPts[i][1], rPts[i][2], rPts[i][3], rPts[i][4], rPts[i][5]); }
  ctx.closePath(); ctx.clip();
  inkCurve(ctx, (c) => { c.moveTo(14, -50); c.bezierCurveTo(32, -54, rox - 26, roy, rox - 5, roy + 3); }, TAIPAN.gold, 3.0, 0);
  inkCurve(ctx, (c) => { c.moveTo(22, -34); c.quadraticCurveTo(rox * 0.65, roy * 0.4 + rob * 0.2, rox - 12, (roy + rob) / 2); }, '#0a3627', 3.4, 0);
  inkCurve(ctx, (c) => { c.moveTo(20, -16); c.quadraticCurveTo(rox * 0.55, rob - 10, rox - 22, rob - 2); }, '#1c6f53', 2.4, 0);
  ctx.restore();
  ctx.restore();
  // right-wing bills (outer of the torso silhouette so they stay visible)
  const rbx1 = 45, rbx2 = rox * 0.72, rbx3 = rox - 8;
  const rlerp = (a, b, u) => a + (b - a) * u;
  const rightBills = [
    [rbx1 + 1, -47 - 2 * rs + w1 * 0.8, -0.36, 1, 23, 13],
    [rbx2, roy + 12 + w1 * 1.3, -0.14 + w1 * 0.04, 0, 23, 13],
    [rbx3, rlerp(roy, rob, 0.42) + w2 * 1.6, 0.12, 2, 22, 12.5],
    [rbx1, -30 + w2 * 1.5, 0.2, 2, 22, 12.5],
    [rbx2 + 1, rlerp(roy, rob, 0.6) + w1 * 2, 0.05 + w2 * 0.05, 1, 23, 13],
    [rbx3 - 4, rob - 9 + w2 * 2, 0.26, 0, 22, 12.5],
    [rbx1 - 2, -14 + w1 * 2, 0.3, 0, 22, 12.5],
  ];
  for (const [bx, by, br, bi, bw, bh] of rightBills) drawBill(ctx, bx, by, bw, bh, br, bi, 2.5);

  // ---------------- left wing (main showpiece)
  const ox = -82 - 32 * sp, oy = -43 - 25 * sp, ob = 3 - 14 * sp + w1 * 3.6;
  const lPts = [
    [-10, -53], [-26, -60], [ox + 27, oy - 6], [ox, oy],
    [ox - 4, oy + 12], [ox + 5, oy + 18], [ox - 5, oy + 29], [ox + 3, oy + 35],
    [ox + 12, ob + 3 + w2 * 2.4], [ox + 21, ob - 3], [ox + 30, ob + 4 - w1 * 2.2],
    [ox + 38, ob - 4], [-25, 2, -14, -8, -7, -16],
  ];
  ctx.save();
  wing(lPts); fp(ctx, '#104c38', 4.6);
  ctx.save();
  ctx.beginPath(); ctx.moveTo(lPts[0][0], lPts[0][1]); ctx.bezierCurveTo(lPts[1][0], lPts[1][1], lPts[2][0], lPts[2][1], lPts[3][0], lPts[3][1]);
  for (let i = 4; i < lPts.length; i++) { if (lPts[i].length === 2) ctx.lineTo(lPts[i][0], lPts[i][1]); else ctx.bezierCurveTo(lPts[i][0], lPts[i][1], lPts[i][2], lPts[i][3], lPts[i][4], lPts[i][5]); }
  ctx.closePath(); ctx.clip();
  // gold trim along top edge
  inkCurve(ctx, (c) => { c.moveTo(-12, -50); c.bezierCurveTo(-30, -54, ox + 28, oy - 2, ox + 5, oy + 3); }, TAIPAN.gold, 3.2, 0);
  // emerald lining glow near shoulder
  inkCurve(ctx, (c) => { c.moveTo(-10, -42); c.quadraticCurveTo(ox * 0.48, oy * 0.35, ox + 20, ob - 4); }, '#1a6f53', 5.0, 0);
  // fold shadows
  inkCurve(ctx, (c) => { c.moveTo(-12, -24); c.quadraticCurveTo(ox * 0.6, -18 - 8 * sp + w1 * 2, ox + 8, (oy + ob) / 2 + 6); }, '#0a3627', 4.0, 0);
  inkCurve(ctx, (c) => { c.moveTo(ox + 10, oy + 16); c.quadraticCurveTo(ox + 22, (oy + ob) / 2, ox + 18, ob + 2 + w2 * 2); }, '#1a6a50', 2.6, 0);
  curve(ctx, (c) => { c.moveTo(ox + 2, oy + 24); c.lineTo(ox + 7, oy + 30); c.moveTo(ox + 8, ob - 2); c.lineTo(ox + 15, ob - 5); }, '#2a8b68', 2.2);
  ctx.restore();
  ctx.restore();

  // left-wing bills (staggered rows, fluttering; sit outside the torso so they read clearly)
  const bx1 = -49, bx2 = ox * 0.72, bx3 = ox + 9;
  const leftBills = [
    [bx1 + 1, -50 - 2 * sp + w1 * 0.8, -0.38, 1, 23, 13],
    [bx2, oy + 12 + w1 * 1.4, -0.16 + w1 * 0.04, 0, 23, 13],
    [bx3, rlerp(oy, ob, 0.42) + w2 * 1.6, 0.1, 2, 22, 12.5],
    [bx1 - 1, -33 - 2 * sp + w2 * 1.5, 0.17, 2, 22, 12.5],
    [bx2 + 3, rlerp(oy, ob, 0.58) + w1 * 2.0, 0.05 + w2 * 0.05, 1, 23, 13],
    [bx3 - 3, rlerp(oy, ob, 0.78) + w2 * 2.0, 0.24, 0, 22, 12.5],
    [bx1 - 2, -16 + w2 * 2.0, 0.3, 0, 22, 12.5],
    [bx2 - 4, ob - 8 + w1 * 2.2, 0.2, 1, 23, 13],
    [bx3 - 12, ob - 4 + w2 * 2.4, 0.34, 2, 21, 12],
  ];
  for (const [bx, by, br, bi, bw, bh] of leftBills) drawBill(ctx, bx, by, bw, bh, br, bi, 2.6);
}

function taipanLeg(ctx, hipX, hipY, footX, footY, front) {
  const ax = footX - 1.2, ay = footY - 15;
  const kx = (hipX + ax) / 2 + (front ? 4 : -3.2);
  const ky = (hipY + ay) / 2 - 1.2;
  inkLine(ctx, [[hipX, hipY], [kx, ky], [ax, ay]], front ? TAIPAN.suit : '#d3c9b5', 17.5, 4.2);
  // gold pinstripe
  const sx = front ? 4.4 : 2.0;
  curve(ctx, (c) => { c.moveTo(hipX + sx, hipY + 4); c.lineTo(kx + sx, ky - 1); c.lineTo(ax + sx * 0.7, ay + 1); }, front ? '#d6a530' : '#b9964a', 2.2);
  if (front) curve(ctx, (c) => { c.moveTo(hipX - 4.4, hipY + 4); c.quadraticCurveTo(kx - 4, ky, ax - 3.6, ay - 1); }, TAIPAN.suitD, 2.6);
  // gold-trimmed trouser cuff
  const a = Math.atan2(ay - ky, ax - kx);
  ctx.save();
  ctx.translate(ax, ay + 0.6);
  ctx.rotate(a - Math.PI / 2);
  rr(ctx, -12, -3.4, 24, 7.2, 2.6, front ? TAIPAN.suitHi : '#e5dccb', 3.4);
  curve(ctx, (c) => { c.moveTo(-9.4, 1.4); c.lineTo(9.4, 1.4); }, TAIPAN.gold, 2.0);
  ctx.restore();
  // two-tone oxford: black with gold toe cap and buckle
  oval(ctx, footX + 4.4, footY - 5.4, 12.2, 5.4, 0.02, '#281d25', 3.8);
  oval(ctx, footX + 10.6, footY - 5.4, 5.6, 4.2, 0.05, TAIPAN.gold, 2.6);
  curve(ctx, (c) => { c.moveTo(footX + 8.2, footY - 8.2); c.quadraticCurveTo(footX + 10.6, footY - 9.8, footX + 13, footY - 8.4); }, TAIPAN.goldL, 1.6);
  rr(ctx, footX - 1.2, footY - 10, 6.4, 3.8, 1.2, TAIPAN.goldL, 1.8);
  curve(ctx, (c) => { c.moveTo(footX - 5.4, footY - 8.4); c.lineTo(footX + 1.6, footY - 9.4); }, '#6c5a6a', 1.8);
  curve(ctx, (c) => { c.moveTo(footX - 5, footY - 2); c.lineTo(footX + 14, footY - 2); }, '#7a5a10', 1.6);
}

function taipanArm(ctx, S, E, H, opts) {
  const o = opts || {};
  const sleeve = o.sleeve || TAIPAN.suit;
  const shade = o.shade || TAIPAN.suitD;
  inkLine(ctx, [[S.x, S.y], [E.x, E.y], [H.x, H.y]], sleeve, 14.5, 4.2);
  // pinstripe along sleeve
  const ta = Math.atan2(E.y - S.y, E.x - S.x), fa = Math.atan2(H.y - E.y, H.x - E.x);
  ctx.save();
  ctx.translate((S.x + E.x) / 2, (S.y + E.y) / 2);
  ctx.rotate(ta);
  curve(ctx, (c) => { c.moveTo(-9, -2.6); c.lineTo(9, -2.6); }, '#d2a02e', 1.9);
  curve(ctx, (c) => { c.moveTo(-7, 4); c.quadraticCurveTo(0, 6.4, 8, 4.2); }, shade, 2.2);
  ctx.restore();
  ctx.save();
  ctx.translate((E.x + H.x) / 2, (E.y + H.y) / 2);
  ctx.rotate(fa);
  curve(ctx, (c) => { c.moveTo(-8, 3.6); c.lineTo(8, 3.6); }, shade, 2.2);
  ctx.restore();
  // inner elbow crease
  curve(ctx, (c) => { c.moveTo(E.x - 2, E.y + 3.5); c.lineTo(E.x + 2.5, E.y + 2); }, shade, 1.8);
  // gold cuff + emerald cufflink
  const dx = H.x - E.x, dy = H.y - E.y, dl = Math.hypot(dx, dy) || 1;
  ctx.save();
  ctx.translate(H.x - (dx / dl) * 7.2, H.y - (dy / dl) * 7.2);
  ctx.rotate(fa + Math.PI / 2);
  rr(ctx, -9, -3.2, 18, 6.4, 2.2, TAIPAN.suitHi, 2.8);
  curve(ctx, (c) => { c.moveTo(-7, 2.2); c.lineTo(7, 2.2); }, TAIPAN.gold, 2.0);
  oval(ctx, 6.8, -1.2, 1.6, 1.6, 0, TAIPAN.emerald, 1.2);
  ctx.restore();
  // fat hand
  oval(ctx, H.x, H.y, 8.6, 8.0, 0.12, o.handCol || TAIPAN.skin, 3.8);
  oval(ctx, H.x - 1.6, H.y - 2.4, 3.8, 2.2, -0.3, TAIPAN.skinL, 0);
  curve(ctx, (c) => { c.moveTo(H.x - 3.6, H.y + 1.8); c.lineTo(H.x + 3, H.y + 2.4); c.moveTo(H.x - 2.6, H.y + 4.4); c.lineTo(H.x + 2.2, H.y + 5); }, INK, 1.7);
  if (o.ring) {
    rr(ctx, H.x + 0.4, H.y + 2.2, 4.4, 5.4, 1.4, TAIPAN.gold, 1.7);
    oval(ctx, H.x + 2.6, H.y + 4.7, 1.5, 1.7, 0, TAIPAN.emerald, 1.0);
    oval(ctx, H.x + 2.1, H.y + 4.1, 0.5, 0.5, 0, '#a9f5d3', 0);
  }
}

function taipanPose(e, time) {
  let anim = e.anim || 'idle';
  const s = num(time, 0);
  const t = clamp(num(e.animT, 0.5), 0, 1);
  let ak = e.attackKind || '';
  if (anim === 'cast' || anim === 'summon') { anim = 'attack'; ak = anim === 'summon' ? 'summon' : 'shoot'; }
  else if (anim === 'roar' || anim === 'phase') { anim = 'attack'; ak = 'roar'; }
  else if (anim === 'shoot' || anim === 'laser' || anim === 'rain') { anim = 'attack'; ak = ak || (anim === 'rain' ? 'rain' : 'shoot'); if (e.anim === 'rain') ak = 'rain'; }
  else if (anim === 'teleport') { anim = 'spawn'; }
  const rage = !!e.rage;
  const P = {
    anim, ak, bx: 0, by: 0, bob: 0, rot: 0, headRot: 0, crouch: 0,
    hand: { x: 38, y: -34 }, wrot: 0.06, behind: false,
    backH: { x: -42, y: -10 }, backRing: true,
    footF: { x: 17, y: -1.5 }, footB: { x: -17, y: -1.5 },
    eye: 'smug', mouth: 'smug', cape: 0.18, glow: 0, firing: 0, glintOn: false,
    slash: 0, slamImpact: null, roarRing: false, spinAura: false, stars: false, smoke: 0,
    crownRot: 0, crownDx: 0, crownDy: 0, monocleOut: false, rainMode: false, halo: 0,
  };
  if (rage) { P.eye = anim === 'idle' ? 'glow' : P.eye; P.glow = Math.max(P.glow, 0.55); P.cape += 0.15; }

  if (anim === 'idle') {
    P.bob = Math.sin(s * 2.0) * 2.2;
    P.rot = Math.sin(s * 2.0) * 0.02;
    P.headRot = Math.sin(s * 1.5 + 0.5) * 0.025;
    P.hand.y += Math.sin(s * 2.0) * 1.4;
    P.wrot += Math.sin(s * 1.7) * 0.035;
    P.backH.y += Math.sin(s * 2.0) * 0.8;
    P.cape = 0.2 + 0.06 * Math.sin(s * 1.8);
  } else if (anim === 'walk') {
    const at = num(e.animT, NaN);
    let p; if (isFinite(at) && at !== 0) p = at; else p = s * 0.8;
    p = ((p % 1) + 1) % 1;
    const ang = p * TAU, sw = Math.sin(ang);
    P.bob = -Math.abs(Math.sin(ang)) * 2.4 + 0.4;
    P.bx = sw * 1.8;
    P.rot = sw * 0.06;
    P.headRot = -sw * 0.035;
    P.footF = { x: 17 + sw * 8.5, y: -1.5 - Math.max(0, Math.cos(ang)) * 4.8 };
    P.footB = { x: -17 - sw * 8.5, y: -1.5 - Math.max(0, -Math.cos(ang)) * 4.8 };
    P.hand.y += -P.bob * 0.3 + Math.abs(sw) * 1.0;
    P.wrot += sw * 0.045;
    P.backH = { x: -42 - sw * 4, y: -10 - Math.abs(sw) * 1.6 };
    P.cape = 0.24 + sw * 0.05 + 0.04 * Math.sin(s * 3);
  } else if (anim === 'windup') {
    const melee = ak === 'slam' || ak === 'swipe' || ak === 'sweep' || ak === 'charge';
    P.bx = melee ? -5 : -3; P.by = 1.5; P.rot = melee ? -0.13 : -0.09; P.crouch = melee ? 4 : 2; P.bob = 0.8 + t * 0.6;
    P.headRot = -0.04; P.eye = 'fierce'; P.mouth = 'grit'; P.cape = 0.55; P.glintOn = true; P.glow = melee ? 0.8 : 1;
    if (melee) {
      P.hand = { x: 8, y: -71 + Math.sin(s * 9) * 0.8 }; P.wrot = -1.85;
      P.backH = { x: -48, y: -34 }; P.footF = { x: 20, y: -1.5 }; P.footB = { x: -20, y: -1.5 };
    } else {
      P.hand = { x: 22, y: -51 }; P.wrot = -0.36;
      P.backH = { x: -44, y: -20 }; P.footF = { x: 19, y: -1.5 }; P.footB = { x: -19, y: -1.5 };
    }
  } else if (anim === 'attack') {
    const kind = ak || 'shoot';
    P.eye = rage ? 'glow' : 'fierce';
    P.mouth = 'laugh';
    P.cape = 0.5;
    if (kind === 'roar' || kind === 'phase') {
      P.rot = -0.06; P.by = 1.5; P.crouch = 1;
      P.hand = { x: 34, y: -52 }; P.wrot = -0.82 + Math.sin(s * 15) * 0.03;
      P.backH = { x: -54, y: -60 };
      P.eye = 'glow'; P.mouth = 'laugh'; P.cape = 1; P.roarRing = true; P.glow = 1; P.halo = 1;
      P.hand.y += Math.sin(s * 15) * 1.2;
    } else if (kind === 'rain') {
      P.rot = -0.04; P.by = 2;
      P.hand = { x: 24, y: -60 }; P.wrot = -1.28;
      P.backH = { x: -50, y: -64 };
      P.eye = 'glow'; P.mouth = 'laugh'; P.cape = 0.9; P.rainMode = true; P.glow = 1; P.halo = 1;
    } else if (kind === 'summon') {
      P.rot = -0.03; P.by = 2;
      P.hand = { x: 30, y: -58 }; P.wrot = -0.92;
      P.backH = { x: -52, y: -62 };
      P.eye = 'glow'; P.mouth = 'laugh'; P.cape = 1; P.spinAura = true; P.glow = 0.9;
    } else if (kind === 'slam' || kind === 'swipe' || kind === 'sweep') {
      P.bx = 10; P.by = 0.5; P.rot = 0.16; P.crouch = 2;
      P.hand = { x: 41, y: -35 }; P.wrot = 0.62 + (t - 0.5) * 0.14;
      P.backH = { x: -47, y: -40 }; P.footF = { x: 26, y: -1.5 }; P.footB = { x: -27, y: -1.5 };
      P.mouth = rage ? 'laugh' : 'grit'; P.slamImpact = { x: 80, y: -8, r: 19 }; P.slash = 1; P.glow = 0.7;
    } else if (kind === 'charge') {
      P.bx = 11; P.by = 1; P.rot = 0.24; P.crouch = 2;
      P.hand = { x: 35, y: -40 }; P.wrot = -0.2;
      P.backH = { x: -50, y: -44 }; P.footF = { x: 29, y: -1.5 }; P.footB = { x: -30, y: -6 };
      P.mouth = 'laugh'; P.glow = 0.8; P.cape = 0.7;
    } else {
      // default/ shoot
      P.bx = -2; P.by = 0.5; P.rot = -0.06;
      P.hand = { x: 23, y: -45 }; P.wrot = -0.06 + (t - 0.5) * 0.02;
      P.backH = { x: -45, y: -22 }; P.footF = { x: 22, y: -1.5 }; P.footB = { x: -20, y: -1.5 };
      P.firing = 1; P.glow = 1; P.cape = 0.4 + 0.25 * t;
      if (kind === 'laser') { P.mouth = 'laugh'; P.eye = 'glow'; P.halo = 1; }
    }
  } else if (anim === 'hit') {
    P.bx = -9; P.by = 1; P.rot = -0.18; P.bob = 1.4; P.crouch = 1;
    P.headRot = -0.15; P.hand = { x: 20, y: -36 }; P.wrot = 0.35;
    P.backH = { x: -47, y: -30 }; P.footF = { x: 12, y: -4 }; P.footB = { x: -22, y: -1.5 };
    P.eye = 'hit'; P.mouth = 'ouch'; P.cape = 0.3; P.crownRot = 0.22; P.crownDx = -4; P.crownDy = -2; P.monocleOut = true;
  } else if (anim === 'stagger' || anim === 'stunned') {
    P.bx = Math.sin(s * 7) * 1.5; P.by = 3; P.rot = 0.1 + Math.sin(s * 6.3) * 0.045;
    P.headRot = 0.13 + Math.sin(s * 5.1) * 0.05;
    P.hand = { x: 24, y: -15 + Math.sin(s * 5) * 0.8 }; P.wrot = 0.7;
    P.backH = { x: -34, y: -4 }; P.footF = { x: 15, y: -1.5 }; P.footB = { x: -18, y: -1.5 };
    P.eye = 'dizzy'; P.mouth = 'dizzy'; P.cape = 0.12; P.crownRot = 0.26; P.crownDx = 4; P.crownDy = -1; P.stars = true; P.glow = 0; P.monocleOut = true;
  } else if (anim === 'spawn') {
    P.bx = 0; P.by = 5; P.rot = 0.03; P.crouch = 8;
    P.hand = { x: 34, y: -36 }; P.wrot = 0.1;
    P.backH = { x: -40, y: -10 }; P.footF = { x: 20, y: -1.5 }; P.footB = { x: -20, y: -1.5 };
    P.eye = 'fierce'; P.mouth = 'smirk'; P.cape = 0.06; P.smoke = 1; P.cape = 0.1; P.glow = 0.45; P.glintOn = true;
  } else if (anim === 'dead') {
    P.eye = 'closed'; P.mouth = 'smug'; P.cape = 0.1;
  }
  return P;
}

function drawTaipanLive(ctx, e, time) {
  const s = num(time, 0);
  const P = taipanPose(e, time);
  const rage = !!e.rage;
  const auraLv = clamp(num(e.aura, P.anim === 'attack' || P.anim === 'windup' ? 0.75 : 0.25), 0, 1.5) + (P.roarRing || P.spinAura ? 0.25 : 0);
  const bodyY = -34;

  // ---------- 1. aura
  if (auraLv > 0.05) {
    auraFlames(ctx, s, auraLv, {
      n: 7, spread: 58, height: 130,
      outer: rage ? '#8a5f0e' : '#0e5540', mid: rage ? '#ffb52e' : '#2bb17f', core: '#ffe27a', alpha: 0.46,
    });
  }
  if (P.halo) {
    // golden riches glow behind the tycoon
    ctx.save();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI * 0.95 + i * Math.PI * 0.1 + Math.sin(s * 1.5) * 0.02;
      ctx.beginPath();
      ctx.moveTo(3 + Math.cos(a) * 42, -110 + Math.sin(a) * 42);
      ctx.lineTo(3 + Math.cos(a - 0.035) * 170, -110 + Math.sin(a - 0.035) * 170);
      ctx.lineTo(3 + Math.cos(a + 0.035) * 170, -110 + Math.sin(a + 0.035) * 170);
      ctx.closePath();
      ctx.fillStyle = i % 2 ? 'rgba(255,214,90,0.16)' : 'rgba(43,177,127,0.15)';
      ctx.fill();
    }
    ctx.restore();
  }
  if (P.smoke) {
    ctx.save();
    smokePuffs(ctx, 2.15, 1.8);
    ctx.restore();
  }

  // ---------- 2. legs
  const hipY = -30 + P.by * 0.4 + P.crouch * 0.35 + P.bob * 0.3;
  taipanLeg(ctx, -10 + P.bx * 0.45, hipY, P.footB.x, P.footB.y, false);
  taipanLeg(ctx, 9 + P.bx * 0.45, hipY, P.footF.x, P.footF.y, true);

  // ---------- 3. body
  ctx.save();
  ctx.translate(P.bx, bodyY + P.by + P.bob + P.crouch);
  ctx.rotate(P.rot);

  // money-bill cape (behind everything in body space)
  drawMoneyCape(ctx, s, P.cape);

  // neck
  rr(ctx, -8, -62, 24, 16, 6, TAIPAN.skinD, 4.0);

  // ---------- back arm
  const shB = { x: -27, y: -46 };
  const elB = { x: (shB.x + P.backH.x) / 2 - 13, y: (shB.y + P.backH.y) / 2 - 2 };
  taipanArm(ctx, shB, elB, P.backH, { sleeve: '#e4dccb', shade: '#b8ad99', handCol: TAIPAN.skin, ring: true });

  // ---------- torso: white pinstripe coat over emerald waistcoat
  const torso = (c) => {
    c.moveTo(-25, 8);
    c.bezierCurveTo(-37, 2, -42, -15, -37, -35);
    c.bezierCurveTo(-33, -50, -20, -59, 0, -59);
    c.bezierCurveTo(20, -59, 35, -50, 40, -33);
    c.bezierCurveTo(47, -14, 42, 3, 27, 10);
    c.bezierCurveTo(12, 15, -12, 15, -25, 8);
    c.closePath();
  };
  ctx.beginPath(); torso(ctx); ctx.fillStyle = TAIPAN.suit; ctx.fill();
  ctx.save(); ctx.clip();
  // gold pinstripes (tailored over belly curve)
  ctx.lineCap = 'round';
  for (let i = 0; i < 11; i++) {
    const x0 = -38 + i * 8.2;
    ctx.beginPath();
    ctx.moveTo(x0, -62);
    ctx.bezierCurveTo(x0 + (x0 > 2 ? 8 : -5), -38, x0 + (x0 > 2 ? 11 : -7), -14, x0 * 0.86 + (x0 > 2 ? 5 : -2), 18);
    ctx.strokeStyle = i % 2 ? 'rgba(205,155,40,0.85)' : 'rgba(226,180,62,0.65)';
    ctx.lineWidth = 1.9;
    ctx.stroke();
  }
  // shadow under belly + back
  oval(ctx, 20, 15, 34, 11, 0.08, 'rgba(122,104,80,0.30)', 0);
  oval(ctx, -34, -12, 10, 30, 0.1, 'rgba(122,104,80,0.22)', 0);
  // belly highlight
  oval(ctx, 20, 2, 8, 17, 0.25, 'rgba(255,255,255,0.4)', 0);
  // coat fold creases
  curve(ctx, (c) => { c.moveTo(38, -22); c.quadraticCurveTo(41, -10, 37, 1); c.moveTo(-33, -6); c.quadraticCurveTo(-29, 2, -22, 6); }, 'rgba(106,92,72,0.34)', 2.2);
  ctx.restore();
  ctx.beginPath(); torso(ctx); fp(ctx, null, 4.4);

  // emerald waistcoat panel on upper belly
  const vest = (c) => {
    c.moveTo(-3, -50);
    c.bezierCurveTo(4, -48, 12, -48, 18, -51);
    c.bezierCurveTo(25, -38, 28, -22, 22, -11);
    c.bezierCurveTo(15, -4, 4, -6, -3, -15);
    c.bezierCurveTo(-9, -25, -8, -40, -3, -50);
    c.closePath();
  };
  ctx.beginPath(); vest(ctx); ctx.fillStyle = TAIPAN.shirt; ctx.fill();
  ctx.save(); ctx.clip();
  oval(ctx, 18, -10, 13, 9, 0.2, TAIPAN.shirtD, 0);
  oval(ctx, 2, -38, 6, 12, 0.2, TAIPAN.shirtL, 0);
  // subtle vertical gold vest stripes
  for (let i = 0; i < 4; i++) {
    const vx = -2 + i * 6.4;
    curve(ctx, (c) => { c.moveTo(vx, -50); c.quadraticCurveTo(vx + 4, -28, vx - 1, -8); }, 'rgba(233,180,50,0.38)', 1.5);
  }
  ctx.restore();
  ctx.beginPath(); vest(ctx); fp(ctx, null, 3.6);
  // waistcoat gold buttons
  for (const [vx, vy] of [[10.2, -37], [12.6, -28.6], [14.6, -20.2]]) {
    oval(ctx, vx, vy, 2.1, 2.1, 0, TAIPAN.gold, 1.8);
    oval(ctx, vx - 0.5, vy - 0.5, 0.6, 0.6, 0, TAIPAN.goldL, 0);
  }
  // gold pocket-watch chain across waistcoat/belly
  inkCurve(ctx, (c) => { c.moveTo(12.8, -28); c.bezierCurveTo(22, -25, 33, -22, 34.6, -12); }, TAIPAN.gold, 2.8, 2.2);
  oval(ctx, 34.8, -10.4, 3.0, 3.0, 0, TAIPAN.gold, 1.8);
  oval(ctx, 34.8, -10.4, 1.2, 1.2, 0, TAIPAN.emerald, 0);

  // gold tie
  poly(ctx, [[2.4, -55.4], [8.2, -55], [9.6, -49.6], [5.6, -47.4], [1.8, -49.6]], TAIPAN.gold, 2.4);
  poly(ctx, [[4.6, -47.4], [8.4, -47.4], [12.4, -32], [8.6, -27], [4.2, -32]], TAIPAN.gold, 2.4);
  curve(ctx, (c) => { c.moveTo(6, -45); c.quadraticCurveTo(8, -37, 7.6, -30); }, TAIPAN.goldL, 1.7);
  curve(ctx, (c) => { c.moveTo(9, -44); c.lineTo(10.6, -33); }, TAIPAN.goldD, 1.3);
  oval(ctx, 9.6, -42.6, 1.7, 1.7, 0, TAIPAN.emerald, 1.2);

  // white coat lapels with gold piping
  const lapL = (c) => { c.moveTo(-13, -57); c.lineTo(0, -57.4); c.lineTo(1.8, -42); c.lineTo(-4.4, -32); c.lineTo(-12, -40); c.lineTo(-16.4, -48); c.closePath(); };
  ctx.beginPath(); lapL(ctx); fp(ctx, '#fffaf0', 3.8);
  curve(ctx, (c) => { c.moveTo(-11.4, -52.4); c.lineTo(-3.2, -35.4); }, TAIPAN.gold, 2.2);
  const lapR = (c) => { c.moveTo(17, -57.6); c.lineTo(28, -47.6); c.lineTo(21.6, -29.4); c.lineTo(13.2, -34.4); c.lineTo(16, -48); c.closePath(); };
  ctx.beginPath(); lapR(ctx); fp(ctx, '#fffaf0', 3.8);
  curve(ctx, (c) => { c.moveTo(19.6, -53); c.lineTo(16.6, -36.4); }, TAIPAN.gold, 2.2);
  // coat front seam + gold buttons on belly
  inkCurve(ctx, (c) => { c.moveTo(17, -12); c.bezierCurveTo(22, -3, 23, 4, 21, 13); }, '#b8ad99', 2.6, 0);
  for (const [bx2, by2] of [[23.6, -2.4], [26.2, 5.2]]) {
    oval(ctx, bx2, by2, 2.1, 2.1, 0, TAIPAN.gold, 1.8);
    oval(ctx, bx2 - 0.5, by2 - 0.5, 0.6, 0.6, 0, TAIPAN.goldL, 0);
  }
  // emerald pocket square
  poly(ctx, [[-22.4, -43.4], [-16.2, -45.4], [-15.4, -40.2], [-21.4, -38.6]], TAIPAN.emerald, 2.2);
  curve(ctx, (c) => { c.moveTo(-20.4, -43); c.lineTo(-17, -41.4); }, TAIPAN.emeraldL, 1.3);

  // ---------- head
  drawTaipanHead(ctx, P, s);

  // ---------- front arm + briefcase cannon
  const drawWeaponArm = () => {
    const S = { x: 25, y: -44 };
    const dx = P.hand.x - S.x, dy = P.hand.y - S.y, dl = Math.hypot(dx, dy) || 1;
    let px = -dy / dl, py = dx / dl;
    if (px < 0) { px = 0.28; py = Math.max(0.35, Math.abs(py)); }
    const pl = Math.hypot(px, py) || 1; px /= pl; py /= pl;
    const E = { x: (S.x + P.hand.x) / 2 + px * 11, y: (S.y + P.hand.y) / 2 + py * 11 };
    taipanArm(ctx, S, E, P.hand, { sleeve: TAIPAN.suit, shade: TAIPAN.suitD, handCol: TAIPAN.skin, ring: true });
    ctx.save();
    ctx.translate(P.hand.x, P.hand.y);
    ctx.rotate(P.wrot);
    drawBriefcaseCannon(ctx, s, { glow: P.glow, firing: P.firing });
    ctx.restore();
    // thumb gripping over the handle
    oval(ctx, P.hand.x + 1.2, P.hand.y - 1.6, 4.2, 3.2, P.wrot * 0.15, TAIPAN.skinL, 2.4);
  };
  drawWeaponArm();

  // ---------- melee slash arcs (body local)
  if (P.slash > 0) {
    ctx.save();
    ctx.translate(22, -42);
    ctx.rotate(0.35);
    ctx.beginPath();
    ctx.arc(0, 0, 124, -1.8, 0.55, false);
    ctx.arc(-10, -12, 103, 0.55, -1.8, true);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,249,226,0.92)'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 3.6; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = 'rgba(231,177,42,0.88)'; ctx.lineWidth = 5.5; ctx.beginPath(); ctx.arc(0, 0, 113, -1.7, 0.45); ctx.stroke();
    ctx.strokeStyle = 'rgba(47,189,135,0.8)'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(0, 0, 120, -1.56, 0.36); ctx.stroke();
    ctx.restore();
  }

  // windup glint/charge
  if (P.glintOn) {
    const melee = P.ak === 'slam' || P.ak === 'swipe' || P.ak === 'sweep' || P.ak === 'charge';
    if (melee) {
      const ang = P.wrot;
      const tx = P.hand.x + 48 * Math.cos(ang) - 39 * Math.sin(ang);
      const ty = P.hand.y + 48 * Math.sin(ang) + 39 * Math.cos(ang);
      oval(ctx, P.hand.x, P.hand.y - 14, 32, 32, 0, null, 4.5, INK);
      oval(ctx, P.hand.x, P.hand.y - 14, 32, 32, 0, null, 2.0, '#2fbd87');
      glint(ctx, tx - 8, ty - 8, 11, 0.25);
    } else {
      // charging glint hovering near the muzzle
      const cs = Math.cos(P.wrot), sn = Math.sin(P.wrot);
      const mx = P.hand.x + 46 * cs - 21 * sn, my = P.hand.y + 46 * sn + 21 * cs;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,214,90,0.85)'; ctx.lineWidth = 3.2; ctx.setLineDash([4, 5]);
      ctx.beginPath(); ctx.arc(mx, my, 18, s * 2.4, s * 2.4 + TAU * 0.72); ctx.stroke();
      ctx.restore();
      glint(ctx, mx + 8, my - 11, 9.5, 0.25);
      // loaded envelope floating over the case
      drawGoldShot(ctx, P.hand.x - 8, P.hand.y - 26, 1.05, -0.15, 0, false);
    }
  }

  // spinning money swirl (summon)
  if (P.spinAura) {
    for (let i = 0; i < 7; i++) {
      const a = s * 2.6 + i * TAU / 7;
      const rx = 52 + 8 * Math.sin(s * 2 + i);
      drawBill(ctx, Math.cos(a) * rx, -42 + Math.sin(a) * 64, 20, 11.5, a * 0.8, i % 2, 2.4);
    }
  }

  // firing stream: envelopes, bills and coins
  if (P.firing) {
    ctx.save();
    const cs = Math.cos(P.wrot), sn = Math.sin(P.wrot);
    const mx = P.hand.x + 58 * cs - 21 * sn, my = P.hand.y + 58 * sn + 21 * cs;
    drawGoldShot(ctx, mx + 14, my - 1, 1.35, -0.12, 22, false);
    drawGoldShot(ctx, mx + 44, my + 6, 1.3, -0.06, 24, true);
    drawGoldShot(ctx, mx + 74, my - 8, 1.42, -0.18, 25, false);
    drawBill(ctx, mx + 96, my + 22 + Math.sin(s * 9) * 4, 24, 13, 0.35, 0, 2.6);
    drawBill(ctx, mx + 62, my - 26 + Math.cos(s * 8) * 4, 23, 13, -0.28, 1, 2.6);
    drawBill(ctx, mx + 28, my + 28 + Math.sin(s * 7) * 3, 22, 12, 0.15, 2, 2.6);
    // coins
    for (const [cx2, cy2, r] of [[mx + 34, my - 20, 4.6], [mx + 80, my - 27, 4.0], [mx + 52, my + 17, 4.2], [mx + 108, my - 6, 3.6]]) {
      oval(ctx, cx2, cy2, r, r * 0.82, 0.3, TAIPAN.goldL, 2.2);
      oval(ctx, cx2, cy2, r * 0.45, r * 0.36, 0.3, TAIPAN.goldD, 1.2);
    }
    // blast speed lines
    speedLines(ctx, mx + 12, my + 16, 16, 2, 6, '#fff2b8', 0.04);
    ctx.restore();
  }

  if (P.rainMode) {
    // golden rain of envelopes & banknotes falling from above
    for (let i = 0; i < 9; i++) {
      const seed = i * 2.13 + 0.4;
      const ph = ((s * 0.55 + i * 0.17) % 1);
      const rx = -84 + (i * 37) % 168 + Math.sin(s * 2 + seed) * 10;
      const ry = -196 + ph * 186;
      if (i % 3 === 0) drawGoldShot(ctx, rx, ry, 1.05, 0.5 + Math.sin(s * 4 + seed) * 0.3, 17, false);
      else drawBill(ctx, rx, ry, 22, 12, Math.sin(s * 3 + seed) * 0.5, i % 4, 2.4);
    }
    // glowing portal disc at the top
    oval(ctx, 8, -196, 34, 10, 0, 'rgba(47,189,135,0.32)', 3.4, INK);
    oval(ctx, 8, -196, 27, 7, 0, 'rgba(255,224,120,0.6)', 2.0, '#9a6712');
  }

  ctx.restore(); // body

  // ---------- 4. root effects
  if (P.anim === 'attack') {
    if (P.slamImpact) {
      bossGroundBurst(ctx, P.slamImpact.x, P.slamImpact.y, P.slamImpact.r, ['#fff3c4', '#ffb92e'], 0.25);
      bossGroundBurst(ctx, P.slamImpact.x - 46, -3, 10, ['#fff3c4', '#2fbd87'], 0.7);
      strokeLine(ctx, [[P.slamImpact.x - 28, -3], [P.slamImpact.x - 46, -9], [P.slamImpact.x - 62, -4]], '#ffd24a', 2.8, 2.3);
      strokeLine(ctx, [[P.slamImpact.x + 14, -3], [P.slamImpact.x + 32, -9], [P.slamImpact.x + 46, -5]], '#ffd24a', 2.8, 2.3);
    } else if (P.ak === 'charge') {
      speedLines(ctx, -36, -52, 36, 4, 13, '#fff1c2', 0.05);
      speedLines(ctx, -44, -20, 26, 3, 10, '#fff1c2', 0.05);
    } else if (P.roarRing) {
      shockRing(ctx, 2, -68, 72 + Math.sin(s * 12) * 5, 56 + Math.sin(s * 12) * 3, '#ffd24a', 5.5, 0.85);
      shockRing(ctx, 2, -68, 100 + Math.sin(s * 12 + 1) * 6, 76 + Math.sin(s * 12 + 1) * 4, '#2fbd87', 4.0, 0.6);
      // flying money on the shockwave
      for (const [bx2, by2, br, bi] of [[-88, -112, -0.5, 0], [-102, -42, 0.25, 1], [96, -96, 0.4, 2], [108, -24, -0.2, 0], [-56, -152, 0.1, 1], [58, -150, -0.35, 2]]) {
        const wob = Math.sin(s * 5 + bx2) * 4;
        drawBill(ctx, bx2, by2 + wob, 23, 13, br + wob * 0.02, bi, 2.6);
      }
    } else if (P.rainMode) {
      shockRing(ctx, 2, -10, 80 + Math.sin(s * 8) * 4, 16, '#ffd24a', 4.5, 0.6);
    } else if (P.spinAura) {
      shockRing(ctx, 2, -62, 82 + Math.sin(s * 9) * 4, 68 + Math.sin(s * 9) * 3, '#2fbd87', 5.0, 0.7);
    } else if (!P.firing) {
      actionBurst(ctx, 140, -80, 15, 0.4, '#fff3c4');
    }
  } else if (P.anim === 'hit') {
    actionBurst(ctx, -36, -58, 11, 0.5, '#fff3c4');
    strokeLine(ctx, [[-42, -78], [-50, -88]], '#fff3d6', 3.0, 2.6);
    strokeLine(ctx, [[-26, -86], [-30, -96]], '#fff3d6', 3.0, 2.6);
    strokeLine(ctx, [[-54, -62], [-64, -66]], '#fff3d6', 3.0, 2.6);
    drawBill(ctx, -54, -104, 22, 12.5, -0.5, 1, 2.6);
    drawBill(ctx, -34, -112, 21, 12, 0.35, 0, 2.6);
  } else if (P.stars) {
    dizzyStars(ctx, 3, -142, 27, 8, s * 0.9, 4, 9.5);
    // orbiting gold coins
    for (let i = 0; i < 3; i++) {
      const a = s * 1.6 + i * TAU / 3 + 0.6;
      oval(ctx, Math.cos(a) * 34, -80 + Math.sin(a) * 10, 5.2, 4.4, a * 0.5, TAIPAN.gold, 2.4);
    }
  } else if (P.anim === 'spawn') {
    oval(ctx, -46, 1, 9.5, 7.2, 0, '#f1ece3', 3.2);
    oval(ctx, 42, 1, 8.5, 6.2, 0, '#f1ece3', 3.0);
  }
  // stagger smoke puff from drooped muzzle
  if (P.anim === 'stagger' || P.anim === 'stunned') {
    oval(ctx, 52, -30, 7, 5, 0, '#d9d2c6', 2.6);
    oval(ctx, 60, -38, 5, 4, 0, '#efe9df', 2.4);
  }
  // villainous floating coins in idle rage
  if (rage && P.anim === 'idle') {
    for (let i = 0; i < 6; i++) {
      const ph = ((s * 0.5 + i * 0.17) % 1);
      const ex = -46 + i * 19 + Math.sin(s * 2 + i) * 7;
      const ey = -14 - ph * 128;
      ctx.save(); ctx.globalAlpha = (1 - ph) * 0.9;
      oval(ctx, ex, ey, 3.2, 2.6, s * 2 + i, i % 2 ? '#ffd24a' : '#fff1a8', 1.6);
      ctx.restore();
    }
  }
}

/* =========================================================================
   BOSS 3 — SANG KORUPTOR (Final boss phase 1, ~160px)
   ========================================================================= */

const KOR = {
  suit: '#f3efe6', suitHi: '#fffdf8', suitD: '#c8c0b3', suitSh: '#9b9286',
  gold: '#f0b62c', goldL: '#ffe58a', goldD: '#9c6912', goldSh: '#6b450b',
  crimson: '#a11420', crimsonD: '#5a0912', crimsonL: '#d63a3e', crimsonHi: '#ff6b5e',
  shadow: '#1b1019', shadow2: '#2d172c', shadow3: '#432242',
  spectral: '#2b1737', spectralL: '#7a4a8f', spectralD: '#160b1e',
  glow: '#ffd447', glowHot: '#fff7cc', glowDeep: '#ff8a1e',
  teeth: '#fff4d8', mouth: '#1a0d14', shirt: '#191218',
  glove: '#1d141d', gloveHi: '#473a4c',
};

function drawGoldenGavel(ctx, s, opts) {
  // origin = hand grip; handle goes UP (-y); head centred at (0,-58).
  const o = opts || {};
  const glow = clamp(o.glow || 0, 0, 1.4);
  if (glow > 0.02) {
    oval(ctx, 0, -58, 44 + glow * 5, 34 + glow * 4, 0, `rgba(255,196,60,${0.2 * Math.min(1, glow)})`, 0);
    oval(ctx, 0, -58, 34, 26, 0, `rgba(255,120,30,${0.22 * Math.min(1, glow)})`, 0);
  }
  // crimson tassel from pommel
  const sway = Math.sin(s * 4.1) * 2.4;
  inkCurve(ctx, (c) => {
    c.moveTo(0, 28);
    c.bezierCurveTo(6, 36, 1 + sway, 43, 6 + sway, 51);
    c.moveTo(0, 28);
    c.bezierCurveTo(-3, 36, 2 + sway * 0.6, 42, -2 + sway, 52);
  }, KOR.crimson, 3.4, 2.6);
  curve(ctx, (c) => { c.moveTo(1, 32); c.lineTo(2.6 + sway * 0.4, 40); }, KOR.crimsonHi, 1.3);
  // handle (dark lacquered wood with gold bands)
  inkLine(ctx, [[0, 28], [0, -46]], '#3b1a20', 7.6, 4.0);
  curve(ctx, (c) => { c.moveTo(-1.8, 23); c.lineTo(-1.8, -42); }, '#8a3a44', 1.8);
  for (const gy of [18, 8, -26, -38]) {
    rr(ctx, -5.4, gy - 2.4, 10.8, 4.8, 1.8, KOR.gold, 2.2);
    curve(ctx, (c) => { c.moveTo(-3.6, gy - 0.6); c.lineTo(2.4, gy - 0.6); }, KOR.goldL, 1.2);
  }
  // pommel
  oval(ctx, 0, 28.5, 6.2, 6.2, 0, KOR.gold, 3.4);
  oval(ctx, 0, 28.5, 2.4, 2.4, 0, KOR.crimson, 1.6);

  // head block
  const head = (c) => {
    c.moveTo(-29, -71);
    c.quadraticCurveTo(0, -74, 29, -71);
    c.quadraticCurveTo(33, -70, 33, -65);
    c.lineTo(33, -50);
    c.quadraticCurveTo(33, -45, 29, -44.6);
    c.quadraticCurveTo(0, -42, -29, -44.6);
    c.quadraticCurveTo(-33, -45, -33, -50);
    c.lineTo(-33, -65);
    c.quadraticCurveTo(-33, -70, -29, -71);
    c.closePath();
  };
  ctx.save();
  ctx.translate(-1.4, 1.6); ctx.beginPath(); head(ctx); ctx.fillStyle = '#5b3a08'; ctx.fill();
  ctx.restore();
  ctx.beginPath(); head(ctx); ctx.fillStyle = KOR.gold; ctx.fill();
  ctx.save(); ctx.clip();
  // top highlight slab, bottom shade slab
  poly(ctx, [[-36, -76], [36, -76], [36, -62], [-36, -60]], '#f8cc52', 0);
  poly(ctx, [[-36, -52], [36, -53], [36, -40], [-36, -40]], '#b27a16', 0);
  poly(ctx, [[-23, -76], [-15, -76], [-19, -40], [-27, -40]], 'rgba(255,249,214,0.5)', 0);
  // emerald inlay bands
  rr(ctx, -28, -64, 4.4, 19, 1.6, KOR.crimson, 1.6);
  rr(ctx, 23.6, -64, 4.4, 19, 1.6, KOR.crimson, 1.6);
  ctx.restore();
  // end caps
  rr(ctx, -37.5, -72.5, 10.5, 29.5, 4.2, KOR.gold, 4.0);
  rr(ctx, 27, -72.5, 10.5, 29.5, 4.2, KOR.gold, 4.0);
  curve(ctx, (c) => { c.moveTo(-34.4, -68); c.lineTo(-34.4, -49); }, KOR.goldL, 2.0);
  curve(ctx, (c) => { c.moveTo(30.2, -67.4); c.lineTo(30.2, -49); }, KOR.goldD, 2.0);
  for (const [rx, ry] of [[-32.2, -59], [32.2, -59]]) { oval(ctx, rx, ry, 2.2, 2.2, 0, '#fff0a8', 1.4); }
  ctx.beginPath(); head(ctx); fp(ctx, null, 4.2);
  // central medallion with Rp
  oval(ctx, 0, -58, 10.4, 10.4, 0, KOR.goldL, 3.4);
  oval(ctx, 0, -58, 7.2, 7.2, 0, KOR.gold, 2.0);
  text(ctx, 'Rp', 0, -57.4, 7.8, '#5b3a08', null, 0, { font: '"Arial Black", Impact, sans-serif' });
  curve(ctx, (c) => { c.moveTo(-25, -68.6); c.lineTo(-10, -69.8); c.moveTo(12, -69.6); c.lineTo(25, -68.4); }, '#fff6d0', 2.0);
  // little collar below head
  rr(ctx, -8, -46.5, 16, 5.6, 2.2, KOR.goldL, 2.8);
  // charging glint
  if (o.glint) {
    glint(ctx, 9, -70, 8.4, 0.3);
    curve(ctx, (c) => { c.moveTo(22, -76); c.lineTo(26, -82); c.moveTo(-8, -79); c.lineTo(-10, -86); }, '#fff3c4', 1.8);
  }
}

function drawGoldenKeris(ctx, s, opts) {
  // origin = hand grip; wavy golden keris blade extends +x.
  const o = opts || {};
  const glow = clamp(o.glow || 0, 0, 1.4);
  // blade silhouette (wavy, tapering to a sharp point at x≈54)
  const blade = (c) => {
    c.moveTo(5, -5.2);
    c.bezierCurveTo(10, -8.6, 13.5, -8.4, 17, -4.4);
    c.bezierCurveTo(20.4, -0.6, 22.4, -0.2, 25.4, -5.8);
    c.bezierCurveTo(28.4, -11, 32.4, -9.4, 34.2, -4.2);
    c.bezierCurveTo(36, 0.6, 38, 0.8, 41, -4.2);
    c.bezierCurveTo(44, -9, 48, -8.8, 56, -11.6);
    c.bezierCurveTo(51.6, -5.6, 48.6, 0.8, 44.6, 3.6);
    c.bezierCurveTo(41, 6.2, 38.4, 6.4, 35.6, 3.8);
    c.bezierCurveTo(32.6, 1.2, 29.4, 1.4, 25.8, 5.2);
    c.bezierCurveTo(22, 9.2, 17, 8.6, 13.6, 5.2);
    c.bezierCurveTo(10.4, 2, 8, 3.2, 5, 4.8);
    c.closePath();
  };
  if (glow > 0.02) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = `rgba(255,190,50,${0.4 * Math.min(1, glow)})`;
    ctx.lineWidth = 13; ctx.beginPath(); blade(ctx); ctx.stroke();
    ctx.strokeStyle = `rgba(255,247,200,${0.55 * Math.min(1, glow)})`;
    ctx.lineWidth = 6; ctx.beginPath(); blade(ctx); ctx.stroke();
    ctx.restore();
  }
  // red tassel from hilt
  const sw = Math.sin(s * 4.4) * 2.2;
  inkCurve(ctx, (c) => { c.moveTo(-13, 3); c.bezierCurveTo(-20, 8, -15 + sw, 15, -21 + sw, 22); c.moveTo(-13, 3); c.bezierCurveTo(-12, 11, -17 + sw * 0.5, 16, -14 + sw, 24); }, KOR.crimson, 3.0, 2.4);
  // hilt: carved gold handle with rings
  inkLine(ctx, [[-15, 2], [-3, 0]], '#4a2116', 7.0, 3.6);
  for (const hx of [-11, -6]) { oval(ctx, hx, 1.2, 3.4, 4.4, 0.2, KOR.gold, 2.0); oval(ctx, hx - 0.7, 0.2, 1.0, 1.2, 0, KOR.goldL, 0); }
  oval(ctx, -16.4, 2.6, 4.2, 4.8, 0.2, KOR.gold, 2.8);
  oval(ctx, -16.4, 2.6, 1.5, 1.8, 0.2, KOR.crimson, 1.4);
  // guard (wings)
  const guard = (c) => { c.moveTo(2, -10.4); c.quadraticCurveTo(9, -7.4, 6.2, -1.6); c.lineTo(6.4, 3.2); c.quadraticCurveTo(9, 7.4, 3, 10.2); c.quadraticCurveTo(1.4, 4.4, 0.4, 0); c.quadraticCurveTo(1.4, -4.4, 2, -10.4); c.closePath(); };
  ctx.beginPath(); guard(ctx); fp(ctx, KOR.gold, 3.4);
  oval(ctx, 4.2, 0, 2.4, 2.4, 0, KOR.crimson, 1.6);
  // blade
  ctx.beginPath(); blade(ctx); ctx.fillStyle = KOR.gold; ctx.fill();
  ctx.save(); ctx.beginPath(); blade(ctx); ctx.clip();
  // hot center highlight + dark ripples (pamor)
  inkCurve(ctx, (c) => { c.moveTo(7, -1); c.bezierCurveTo(12, -4.6, 15.6, -4, 19, -0.4); c.bezierCurveTo(22.6, 3.2, 25, 1.8, 28, -3); c.bezierCurveTo(31, -7.4, 34.4, -6.4, 36.6, -2.6); c.bezierCurveTo(39.6, 2.2, 43, -0.4, 48, -6.2); }, '#fff0a4', 2.4, 0);
  curve(ctx, (c) => { c.moveTo(11, 3.4); c.bezierCurveTo(15, 5.4, 19, 4.4, 22, 1.8); c.moveTo(29, 4.4); c.bezierCurveTo(32, 4, 34, 2.4, 35.4, 0.4); c.moveTo(38.6, -3.8); c.bezierCurveTo(41, -5.2, 43.4, -5.6, 45.4, -7); }, KOR.goldD, 1.7);
  poly(ctx, [[7, -6], [13, -8], [16.4, -4.4], [10, 0]], 'rgba(104,66,10,0.45)', 0);
  ctx.restore();
  ctx.beginPath(); blade(ctx); fp(ctx, null, 3.6);
  // small jewels on guard
  oval(ctx, 2.2, -7.6, 1.2, 1.2, 0, KOR.crimson, 1.0);
  oval(ctx, 2.4, 7.4, 1.2, 1.2, 0, KOR.crimson, 1.0);
}

function drawSpectralArm(ctx, pts, handRot, s, seed, opts) {
  // pts = [shoulder, elbow, wrist]; shadowy violet arm with gold talons.
  const o = opts || {};
  const [A, B, C] = pts;
  ctx.save();
  ctx.globalAlpha = 0.9;
  const wave = Math.sin(s * 2.7 + seed) * 3;
  // smoky trail / aura underlay
  for (let k = 0; k < 2; k++) {
    const off = (k === 0 ? -1 : 1) * 3.4;
    const dx = C.x - B.x, dy = C.y - B.y, dl = Math.hypot(dx, dy) || 1;
    const nx = -dy / dl * off, ny = dx / dl * off;
    ctx.beginPath();
    ctx.moveTo(A.x + k * 3 - 2, A.y + 2);
    ctx.bezierCurveTo(B.x - 8 + nx, B.y + ny + wave, C.x - 12 + nx + wave, C.y + ny, C.x - 24 + nx - wave, C.y + 9 + ny);
    ctx.strokeStyle = k === 0 ? 'rgba(60,26,80,0.5)' : 'rgba(98,52,122,0.42)';
    ctx.lineWidth = k === 0 ? 8 : 5;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  // wispy torn edges
  inkCurve(ctx, (c) => { c.moveTo((A.x + B.x) / 2, (A.y + B.y) / 2 + 2); c.quadraticCurveTo(B.x - 12, B.y + 12 + wave, B.x - 22, B.y + 2 - wave); }, KOR.spectral, 3.4, 2.4);
  // core arm
  inkCurve(ctx, (c) => { c.moveTo(A.x, A.y); c.quadraticCurveTo(B.x, B.y - 2, C.x, C.y); }, KOR.spectral, 6.4, 3.0);
  curve(ctx, (c) => { c.moveTo(A.x - 2, A.y - 1.8); c.quadraticCurveTo(B.x - 1, B.y - 4.2, C.x - 2, C.y - 1.6); }, '#9a66b4', 2.2);
  curve(ctx, (c) => { c.moveTo((A.x + B.x) / 2 - 1, (A.y + B.y) / 2 + 1.8); c.quadraticCurveTo(B.x, B.y + 1.8, (B.x + C.x) / 2, (B.y + C.y) / 2 + 1.4); }, KOR.spectralD, 1.8);
  // gold spectral bracelet
  const dx = C.x - B.x, dy = C.y - B.y, dl = Math.hypot(dx, dy) || 1;
  const wx = C.x - dx / dl * 5.2, wy = C.y - dy / dl * 5.2;
  ctx.save(); ctx.translate(wx, wy); ctx.rotate(Math.atan2(dy, dx));
  rr(ctx, -2.4, -6.4, 4.8, 12.8, 1.8, KOR.gold, 2.0);
  ctx.restore();
  // hand + three claws
  ctx.save();
  ctx.translate(C.x, C.y);
  ctx.rotate(handRot || 0);
  // palm
  oval(ctx, 0, 0, 7.6, 6.6, 0.1, KOR.spectral, 3.0);
  oval(ctx, -1.6, -1.6, 3.2, 2.2, -0.2, KOR.spectralL, 0);
  // claws
  const spread = o.spread || 0;
  for (let i = 0; i < 3; i++) {
    const a = -0.55 + i * 0.55 + spread * (i === 1 ? 0 : (i === 0 ? -0.25 : 0.25));
    const fx = 12, fy = 0;
    const ex = Math.cos(a) * fx, ey = Math.sin(a) * fx;
    inkCurve(ctx, (c) => { c.moveTo(4, (i - 1) * 3.4); c.quadraticCurveTo(10, (i - 1) * 5.6 + Math.sin(a) * 3, 5 + ex, (i - 1) * 3.4 + ey); }, KOR.spectral, 3.2, 2.2);
    poly(ctx, [[5 + ex - 1.6, (i - 1) * 3.4 + ey - 1.6], [5 + ex + 5.4, (i - 1) * 3.4 + ey * 1.28 + 0.6], [5 + ex - 1.2, (i - 1) * 3.4 + ey + 2.6]], KOR.gold, 2.2);
  }
  // thumb claw
  inkCurve(ctx, (c) => { c.moveTo(1, 4.4); c.quadraticCurveTo(3.4, 10.4, 9, 12.4); }, KOR.spectral, 3.0, 2.1);
  poly(ctx, [[7.4, 11], [13.4, 14.6], [8.2, 15.4]], KOR.gold, 2.0);
  ctx.restore();
  ctx.restore();
}

function drawKoruptorCape(ctx, s, spread) {
  // Long tattered crimson-and-gold cape made of flying banknotes (body-local).
  const sp = clamp(spread, 0, 1.3);
  const w1 = Math.sin(s * 2.3), w2 = Math.sin(s * 2.3 + 1.15), w3 = Math.sin(s * 2.3 + 2.3);

  const jaggedWing = (sign, tipX, tipY, botY, seedW) => {
    // sign = -1 left wing, +1 right wing (drawn behind body)
    const sx = sign;
    const px = (v) => v * sx;
    const pts = [
      [px(14), -52],
      [px(34), -72 - 8 * sp, px(tipX) + sx * 30, tipY - 6, px(tipX), tipY], // top curve to tip
      [px(tipX) - sx * 2, tipY + 16 + seedW * 2],
      [px(tipX) - sx * 13, tipY + 20 + seedW * 2],
      [px(tipX) - sx * 3, tipY + 34 + seedW * 3],
      [px(tipX) - sx * 19, tipY + 40 + seedW * 3],
      [px(tipX) - sx * 9, tipY + 56 + w2 * 3],
      [px(tipX) - sx * 24, tipY + 61 + w2 * 3],
      [px(tipX) - sx * 12, tipY + 77 + w3 * 4],
      [px(tipX) - sx * 25, tipY + 86 + w3 * 4],
      [px(tipX) + sx * 2, tipY + 84 + w1 * 3],
      [px(tipX) + sx * 3, tipY + 98 + w2 * 4],
      [px(tipX) + sx * 17, tipY + 86 + w2 * 3],
      [px(tipX) + sx * 23, tipY + 94 + w3 * 3],
      [px(tipX) + sx * 34, tipY + 78 + w1 * 2],
      [px(24) + sx * 14, botY + 8, px(14), botY - 2, px(8), -10],
    ];
    const trace = (c) => {
      c.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        const p = pts[i];
        if (p.length === 2) c.lineTo(p[0], p[1]);
        else c.bezierCurveTo(p[0], p[1], p[2], p[3], p[4], p[5]);
      }
      c.closePath();
    };
    return { trace, tip: [px(tipX), tipY], bot: [px(tipX) + sx * 20, tipY + 95], sx };
  };

  // --- right wing (shorter / peeks behind right arm)
  const rsp = 0.3 + sp * 0.8;
  const rtipX = 58 + 34 * rsp, rtipY = -66 - 28 * rsp, rbot = 4 - 12 * rsp;
  const rw = jaggedWing(1, rtipX, rtipY, rbot, w2);
  ctx.save();
  ctx.beginPath(); rw.trace(ctx); fp(ctx, KOR.crimsonD, 4.4);
  ctx.save(); ctx.beginPath(); rw.trace(ctx); ctx.clip();
  oval(ctx, 30, -30, 34, 46, -0.3, KOR.crimson, 0);
  inkCurve(ctx, (c) => { c.moveTo(22, -46); c.bezierCurveTo(42, -62, rtipX - 20, rtipY - 2, rtipX + 2, rtipY + 8); }, KOR.gold, 3.0, 0);
  inkCurve(ctx, (c) => { c.moveTo(26, -20); c.quadraticCurveTo(rtipX * 0.7, (rtipY + rbot) / 2, rtipX - 12, rtipY + 62 + w1 * 3); }, '#3b0710', 3.6, 0);
  ctx.restore();
  ctx.restore();
  // notes on right wing
  drawBill(ctx, 38, rtipY + 32 + w1 * 2, 21, 12, 0.25, 3, 2.4);
  drawBill(ctx, rtipX - 6, rtipY + 50 + w2 * 2, 22, 12.5, -0.2, 1, 2.4);
  drawBill(ctx, 44, rtipY + 70 + w2 * 2, 20, 11.5, -0.1, 3, 2.4);
  drawBill(ctx, rtipX - 16, rtipY + 74 + w3 * 3, 21, 12, 0.35, 1, 2.4);

  // --- left wing (main, long tattered crimson + gold lining)
  const lmag = 84 + 30 * sp;
  const ltipX = -lmag, ltipY = -(74 + 32 * sp), lbot = 22 - 26 * sp;
  const lw = jaggedWing(-1, lmag, ltipY, lbot, w1);
  ctx.save();
  ctx.beginPath(); lw.trace(ctx); fp(ctx, KOR.crimson, 4.8);
  ctx.save(); ctx.beginPath(); lw.trace(ctx); ctx.clip();
  // dark fold / lining
  oval(ctx, -66 - 12 * sp, -20, 46, 58, 0.45, KOR.crimsonD, 0);
  inkCurve(ctx, (c) => { c.moveTo(-20, -28); c.bezierCurveTo(-48, -22, ltipX * 0.86, (ltipY + lbot) / 2, ltipX - 16, ltipY + 84 + w3 * 4); }, KOR.crimsonD, 5.0, 0);
  inkCurve(ctx, (c) => { c.moveTo(-34, -46); c.bezierCurveTo(-54, -50, ltipX + 24, ltipY + 24, ltipX - 4, ltipY + 46 + w1 * 3); }, '#c42c33', 3.6, 0);
  // gold lining inner stripe
  inkCurve(ctx, (c) => { c.moveTo(-14, -22); c.bezierCurveTo(-30, 6, ltipX + 56, ltipY + 68, ltipX + 16, ltipY + 80 + w2 * 4); }, KOR.gold, 6.4, 0);
  inkCurve(ctx, (c) => { c.moveTo(-14, -22); c.bezierCurveTo(-30, 6, ltipX + 56, ltipY + 68, ltipX + 16, ltipY + 80 + w2 * 4); }, KOR.goldL, 2.4, 0);
  // gold trim following top edge
  inkCurve(ctx, (c) => { c.moveTo(-18, -48); c.bezierCurveTo(-38, -64, ltipX + 28, ltipY + 2, ltipX + 6, ltipY + 9); }, KOR.gold, 3.2, 0);
  // crimson highlight along top
  inkCurve(ctx, (c) => { c.moveTo(-16, -52); c.bezierCurveTo(-34, -68, ltipX + 28, ltipY - 2, ltipX + 10, ltipY + 4); }, KOR.crimsonHi, 2.4, 0);
  ctx.restore();
  ctx.restore();
  // gold hem stitches along tatters
  curve(ctx, (c) => { c.moveTo(ltipX + 6, ltipY + 22 + w1 * 2); c.lineTo(ltipX - 2, ltipY + 26 + w1 * 2); c.moveTo(ltipX + 4, ltipY + 42 + w2 * 3); c.lineTo(ltipX - 6, ltipY + 46 + w2 * 3); c.moveTo(ltipX + 2, ltipY + 64 + w3 * 3); c.lineTo(ltipX - 8, ltipY + 68 + w3 * 3); }, KOR.gold, 2.2);

  // bills pinned / peeling off the left cape
  drawBill(ctx, ltipX + 28, ltipY + 36 + w1 * 2, 22, 12.5, -0.42, 3, 2.5);
  drawBill(ctx, ltipX + 4, ltipY + 52 + w2 * 2, 23, 13, 0.2, 1, 2.5);
  drawBill(ctx, ltipX + 30, ltipY + 72 + w3 * 2, 22, 12.5, -0.18, 1, 2.5);
  drawBill(ctx, ltipX + 10, ltipY + 88 + w1 * 3, 22, 12.5, 0.34, 3, 2.5);
  drawBill(ctx, ltipX + 54, ltipY + 64 + w2 * 3, 21, 12, 0.1, 3, 2.4);
  drawBill(ctx, -46 - 6 * sp, ltipY + 52 + w1 * 2, 21, 12, -0.3, 1, 2.4);
}

function koruptorLeg(ctx, hipX, hipY, footX, footY, front) {
  // footY = sole bottom (ground 0). Long slim ivory trouser + pointed black-gold shoe.
  const ax = footX - 1.2, ay = footY - 21;
  const kx = (hipX + ax) / 2 + (front ? 3.6 : -3.2);
  const ky = (hipY + ay) / 2 - 2.2;
  inkLine(ctx, [[hipX, hipY], [kx, ky], [ax, ay]], front ? KOR.suit : KOR.suitD, 11.2, 4.0);
  if (front) {
    curve(ctx, (c) => { c.moveTo(hipX + 2.6, hipY + 5); c.lineTo(kx + 2.6, ky - 1); }, '#d9a72e', 1.9);
    curve(ctx, (c) => { c.moveTo(hipX - 2.6, hipY + 5); c.quadraticCurveTo(kx - 2.2, ky, ax - 2, ay - 2); }, KOR.suitD, 2.0);
  } else {
    curve(ctx, (c) => { c.moveTo(kx + 1.6, ky); c.lineTo(ax + 1.6, ay - 1); }, '#b8964a', 1.6);
  }
  // pointed shoe
  ctx.save();
  ctx.translate(footX, footY);
  const shoe = (c) => {
    c.moveTo(-8, -9.4);
    c.lineTo(3.4, -9.8);
    c.bezierCurveTo(10, -8.4, 18, -5.8, 24.6, -2.2);
    c.bezierCurveTo(20, 1.2, 6, 1.8, -7.4, 1.2);
    c.quadraticCurveTo(-11, -4, -8, -9.4);
    c.closePath();
  };
  ctx.beginPath(); shoe(ctx); fp(ctx, '#1b131c', 3.8);
  ctx.save(); ctx.beginPath(); shoe(ctx); ctx.clip();
  poly(ctx, [[11, -10], [25, -9], [26, 2], [14, 2]], KOR.gold, 0);
  poly(ctx, [[12.4, -8], [24, -6], [24.6, -2.6], [14.6, -3.4]], KOR.goldL, 0);
  curve(ctx, (c) => { c.moveTo(-4, -6.8); c.quadraticCurveTo(4, -8.2, 9, -6.4); }, '#5b4c62', 1.8);
  ctx.restore();
  ctx.beginPath(); shoe(ctx); fp(ctx, null, 3.8);
  curve(ctx, (c) => { c.moveTo(2, -8.2); c.lineTo(3.8, -7); c.moveTo(6, -7.6); c.lineTo(7.6, -6.4); }, KOR.goldL, 1.4);
  ctx.restore();
}

function koruptorArm(ctx, S, E, H, opts) {
  // slim elegant white sleeve, gold cufflink, black glove.
  const o = opts || {};
  inkLine(ctx, [[S.x, S.y], [E.x, E.y], [H.x, H.y]], KOR.suit, 10.6, 4.0);
  const ta = Math.atan2(E.y - S.y, E.x - S.x), fa = Math.atan2(H.y - E.y, H.x - E.x);
  ctx.save();
  ctx.translate((S.x + E.x) / 2, (S.y + E.y) / 2); ctx.rotate(ta);
  curve(ctx, (c) => { c.moveTo(-8, -2.4); c.lineTo(8, -2.4); }, '#d5a52e', 1.8);
  curve(ctx, (c) => { c.moveTo(-6.4, 3.4); c.quadraticCurveTo(0, 5.4, 7.4, 3.6); }, KOR.suitD, 2.0);
  ctx.restore();
  ctx.save();
  ctx.translate((E.x + H.x) / 2, (E.y + H.y) / 2); ctx.rotate(fa);
  curve(ctx, (c) => { c.moveTo(-7, 3.0); c.lineTo(7, 3.0); }, KOR.suitD, 2.0);
  ctx.restore();
  // gold cuff
  const dx = H.x - E.x, dy = H.y - E.y, dl = Math.hypot(dx, dy) || 1;
  ctx.save();
  ctx.translate(H.x - dx / dl * 5.6, H.y - dy / dl * 5.6);
  ctx.rotate(fa + Math.PI / 2);
  rr(ctx, -6.2, -2.6, 12.4, 5.2, 1.8, KOR.gold, 2.6);
  oval(ctx, 3.8, 0, 1.3, 1.3, 0, KOR.crimson, 1.0);
  ctx.restore();
  // slim gloved hand
  oval(ctx, H.x, H.y, 6.6, 6.0, 0.12, KOR.glove, 3.4);
  oval(ctx, H.x - 1.2, H.y - 1.8, 2.8, 1.6, -0.3, KOR.gloveHi, 0);
  curve(ctx, (c) => { c.moveTo(H.x - 2.6, H.y + 1.8); c.lineTo(H.x + 2.4, H.y + 2.2); }, KOR.gold, 1.4);
}

function koruptorMouth(ctx, mode) {
  // enormous sinister grin made of jagged cream teeth
  if (mode === 'grit') {
    rr(ctx, -10.5, 5.2, 24.6, 6.4, 2.6, KOR.teeth, 3.0);
    curve(ctx, (c) => { c.moveTo(-5.4, 5.6); c.lineTo(-5.4, 11.2); c.moveTo(0.2, 5.6); c.lineTo(0.2, 11.4); c.moveTo(5.8, 5.6); c.lineTo(5.8, 11.2); }, INK, 1.4);
    poly(ctx, [[-1.8, 6.2], [2.6, 6.2], [0.4, 10.8]], '#2a1628', 0.001);
  } else if (mode === 'ouch') {
    oval(ctx, 1.6, 8.4, 9.6, 6.6, 0.08, KOR.mouth, 3.0);
    rr(ctx, -5, 3.8, 13, 3.6, 1.2, KOR.teeth, 1.8);
    curve(ctx, (c) => { c.moveTo(-1.4, 4.2); c.lineTo(-1.4, 7); c.moveTo(2.4, 4.2); c.lineTo(2.4, 7); }, INK, 1.2);
  } else if (mode === 'dizzy') {
    inkCurve(ctx, (c) => { c.moveTo(-11, 7.4); c.quadraticCurveTo(-5.4, 12.4, -0.2, 8); c.quadraticCurveTo(5.4, 12.8, 10.4, 7.6); c.quadraticCurveTo(14.4, 10.2, 16.4, 6.4); }, KOR.teeth, 3.2, 2.6);
    curve(ctx, (c) => { c.moveTo(-11, 7.4); c.quadraticCurveTo(-5.4, 12.4, -0.2, 8); c.quadraticCurveTo(5.4, 12.8, 10.4, 7.6); c.quadraticCurveTo(14.4, 10.2, 16.4, 6.4); }, INK, 1.4, 0);
  } else {
    // wide toothy crescent grin (default / laugh / fierce), framed by a dark pointed chin
    const big = mode === 'laugh' ? 1.08 : 1.02;
    ctx.save();
    ctx.translate(1, 1.6);
    ctx.scale(big, big);
    const grin = (c) => {
      c.moveTo(-15.6, -1.4);
      c.bezierCurveTo(-11.4, 5.2, -5.4, 10.6, 1.4, 12.6);
      c.bezierCurveTo(8.4, 11.2, 14.6, 6, 18.4, -2.6);
      c.bezierCurveTo(12.4, 2.2, 5.2, 3.4, -1.4, 2.8);
      c.bezierCurveTo(-6.8, 2.4, -11.4, 0.8, -15.6, -1.4);
      c.closePath();
    };
    ctx.beginPath(); grin(ctx); ctx.fillStyle = KOR.teeth; ctx.fill();
    ctx.save(); ctx.beginPath(); grin(ctx); ctx.clip();
    // zigzag teeth separators
    const teeth = [[-11, -3, 3.4], [-7.4, -2, 5.6], [-3.6, 0, 7.8], [0.4, 1.2, 9], [4.6, 1.2, 9.6], [8.6, 0.2, 8.8], [12.4, -1.2, 7.2], [15.6, -3.4, 5.2]];
    for (let i = 0; i < teeth.length; i++) {
      const [tx, ty, tb] = teeth[i];
      poly(ctx, [[tx + 1.6, ty - 1], [tx + 2.7, ty + tb * 0.72], [tx + 4.0, ty - 1]], KOR.mouth, 0);
    }
    // dark gum line along top
    inkCurve(ctx, (c) => { c.moveTo(-14.6, -1.4); c.bezierCurveTo(-6, 3.6, 6.6, 4, 17.4, -2.2); }, KOR.mouth, 2.6, 0);
    // gold tooth
    poly(ctx, [[6.4, 3.8], [10.6, 3.4], [9.8, 9.2], [7.4, 10.2]], KOR.gold, 1.6);
    ctx.restore();
    ctx.beginPath(); grin(ctx); fp(ctx, null, 3.2);
    ctx.restore();
  }
}

function drawEmblem(ctx, s, glow) {
  // glowing golden-eye emblem — origin at emblem centre
  const g = clamp(glow, 0, 1.4);
  ctx.save();
  if (g > 0.05) {
    oval(ctx, 0, 0, 21 + g * 3, 15 + g * 2.4, 0, `rgba(255,196,60,${0.22 * Math.min(1, g)})`, 0);
  }
  // sun-ray fan behind
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI + i * Math.PI / 6;
    const r1 = 16, r2 = 21 + (i % 2) * 5;
    poly(ctx, [[Math.cos(a - 0.1) * r1, Math.sin(a - 0.1) * r1 * 0.8], [Math.cos(a) * r2, Math.sin(a) * r2], [Math.cos(a + 0.1) * r1, Math.sin(a + 0.1) * r1 * 0.8]], KOR.gold, 2.2);
  }
  // eye shape
  const eye = (c) => {
    c.moveTo(-17, 0);
    c.quadraticCurveTo(0, -13.4, 17, 0);
    c.quadraticCurveTo(0, 13.4, -17, 0);
    c.closePath();
  };
  ctx.beginPath(); eye(ctx); ctx.fillStyle = KOR.goldL; ctx.fill();
  ctx.save(); ctx.beginPath(); eye(ctx); ctx.clip();
  oval(ctx, 0, 0, 8.2, 8.2, 0, KOR.gold, 2.2);
  oval(ctx, 0, 0, 5.2, 5.4, 0, '#ff9a1e', 1.6);
  oval(ctx, 0, 0, 3.0, 5.2, 0, '#fffbe0', 0);
  oval(ctx, 0, 0, 1.3, 4.4, 0, INK, 0);
  poly(ctx, [[-14, -6], [-7, -10], [-11, -2]], 'rgba(255,255,255,0.45)', 0);
  ctx.restore();
  ctx.beginPath(); eye(ctx); fp(ctx, null, 3.0);
  curve(ctx, (c) => { c.moveTo(-13.4, -2.4); c.quadraticCurveTo(0, -10.4, 13.4, -2.4); }, '#fff6cc', 1.6);
  ctx.restore();
}

function drawKoruptorHead(ctx, P, s) {
  const eye = P.eye || 'idle';
  const mouth = P.mouth || 'grin';
  ctx.save();
  ctx.translate(1, -62.5);
  ctx.rotate(P.headRot || 0);
  ctx.scale(1.08, 1.08);

  // shadow-void face silhouette
  const face = (c) => {
    c.moveTo(-15.6, -2);
    c.bezierCurveTo(-16.6, -11.6, -8.4, -18.4, 1.2, -18);
    c.bezierCurveTo(10, -17.6, 16.4, -11.4, 16.8, -2);
    c.bezierCurveTo(18, 6.4, 16.6, 16.8, 9, 23.4);
    c.bezierCurveTo(4, 27.8, -3.8, 28, -9.4, 23);
    c.bezierCurveTo(-15.8, 17, -17.6, 6.4, -15.6, -2);
    c.closePath();
  };
  ctx.beginPath(); face(ctx); ctx.fillStyle = KOR.shadow; ctx.fill();
  ctx.save(); ctx.beginPath(); face(ctx); ctx.clip();
  // subtle violet rim-light on the void face
  oval(ctx, -8, -8, 8, 11, 0.45, KOR.shadow2, 0);
  curve(ctx, (c) => { c.moveTo(-14.6, -3); c.quadraticCurveTo(-14.6, -12, -6, -16.4); }, KOR.shadow3, 3.0);
  oval(ctx, 8, 11, 12, 5, 0.1, '#2b1426', 0);
  ctx.restore();
  ctx.beginPath(); face(ctx); fp(ctx, null, 4.2);
  // ears (shadow with gold rim)
  oval(ctx, -16.6, 1.6, 3.2, 4.6, -0.15, KOR.shadow, 3.0);
  oval(ctx, 17.4, 1.2, 3.0, 4.2, 0.15, KOR.shadow, 3.0);

  // ---- eyes: pure glowing gold
  const exL = -5.4, exR = 9.2, ey = -5.2;
  if (eye === 'hit') {
    strokeLine(ctx, [[-10, -8.4], [-4.6, -5.2], [-9.4, -2]], KOR.gold, 3.0, 2.0);
    strokeLine(ctx, [[14.6, -8.8], [9.4, -5.4], [14.2, -2.2]], KOR.gold, 3.0, 2.0);
  } else if (eye === 'dizzy') {
    for (const ex of [exL, exR]) {
      oval(ctx, ex, ey, 5.4, 4.8, 0, 'rgba(255,212,71,0.22)', 0);
      inkCurve(ctx, (c) => { c.moveTo(ex - 2.8, ey + 0.4); c.bezierCurveTo(ex - 2.8, ey - 3.8, ex + 3.2, ey - 3.8, ex + 3.2, ey + 0.4); c.bezierCurveTo(ex + 3.2, ey + 3, ex - 1.4, ey + 3.2, ex - 1.4, ey + 1); }, KOR.gold, 2.0, 0);
    }
  } else if (eye === 'closed') {
    inkCurve(ctx, (c) => { c.moveTo(-10, -5.4); c.quadraticCurveTo(-5.4, -8.6, -1.6, -5.6); }, '#b6862a', 2.6, 0);
    inkCurve(ctx, (c) => { c.moveTo(5.6, -5.8); c.quadraticCurveTo(9.8, -8.8, 14.2, -5.8); }, '#b6862a', 2.6, 0);
  } else {
    const blaze = eye === 'glow' || eye === 'beam';
    const fierce = eye === 'fierce' || eye === 'angry';
    const rx = blaze ? 7.0 : 6.2, ry = fierce ? 3.8 : (blaze ? 5.6 : 4.8);
    for (const [ex, exx] of [[exL, 0], [exR, 1]]) {
      if (blaze) oval(ctx, ex, ey, rx * 1.32, ry * 1.3, -0.12, 'rgba(255,170,40,0.26)', 0);
      const almond = (c) => {
        c.moveTo(ex - rx, ey + 0.4);
        c.quadraticCurveTo(ex - 1.6, ey - ry * 1.25, ex + rx, ey - 0.8);
        c.quadraticCurveTo(ex + 1.6, ey + ry * 1.05, ex - rx, ey + 0.4);
        c.closePath();
      };
      ctx.beginPath(); almond(ctx); ctx.fillStyle = blaze ? KOR.glowHot : KOR.glow; ctx.fill();
      ctx.save(); ctx.beginPath(); almond(ctx); ctx.clip();
      oval(ctx, ex + 1.2, ey, rx * 0.48, ry * 0.78, 0.05, eye === 'beam' ? '#ff7a1e' : KOR.glowDeep, 0);
      oval(ctx, ex + 1.6, ey, rx * 0.2, ry * 0.56, 0.05, INK, 0);
      oval(ctx, ex - 0.2, ey - ry * 0.3, rx * 0.26, ry * 0.2, -0.2, '#fffbe6', 0);
      ctx.restore();
    }
    // angry slit brows made of shadow/gold rim
    strokeLine(ctx, [[-12.2, -10.2], [-0.6, -8.2]], KOR.shadow, 3.6, 0);
    strokeLine(ctx, [[17.6, -10.6], [5.4, -8.6]], KOR.shadow, 3.6, 0);
  }

  // ---- enormous toothy grin
  koruptorMouth(ctx, mouth);

  // ---- black peci with gold trim
  ctx.save();
  ctx.translate(0, 0);
  const peci = (c) => {
    c.moveTo(-17.2, -11.4);
    c.bezierCurveTo(-18.2, -19.4, -13.6, -27.6, -8.6, -30.4);
    c.bezierCurveTo(-1.6, -32.8, 8.2, -32.4, 13.6, -28.8);
    c.bezierCurveTo(17.6, -25.6, 19, -18.6, 18.8, -11.2);
    c.bezierCurveTo(8, -15.8, -8.6, -15.8, -17.2, -11.4);
    c.closePath();
  };
  ctx.beginPath(); peci(ctx); ctx.fillStyle = '#1d151f'; ctx.fill();
  ctx.save(); ctx.beginPath(); peci(ctx); ctx.clip();
  curve(ctx, (c) => { c.moveTo(-12, -24.4); c.quadraticCurveTo(0.6, -29.8, 12.4, -24.6); }, '#4f3a5e', 2.8);
  curve(ctx, (c) => { c.moveTo(-14.4, -16.4); c.quadraticCurveTo(0.6, -21, 14.8, -16.6); }, '#32243c', 2.2);
  ctx.restore();
  ctx.beginPath(); peci(ctx); fp(ctx, null, 4.0);
  // gold songket band + coin motifs
  inkCurve(ctx, (c) => { c.moveTo(-16.6, -13.4); c.bezierCurveTo(-8, -17.6, 8.6, -17.6, 18.2, -13.2); }, KOR.gold, 2.8, 0);
  for (let i = -3; i <= 3; i++) {
    const gx = i * 4.8, gy = -15.8 + Math.abs(i) * 0.34;
    poly(ctx, [[gx - 1.5, gy], [gx, gy - 1.8], [gx + 1.5, gy], [gx, gy + 1.8]], KOR.goldL, 0);
  }
  ctx.restore();

  // ---- crown of gold coins + glowing eye emblem
  ctx.save();
  ctx.translate(0, -28);
  // coins fanning in an arc behind the emblem
  const coinArc = [
    [-19.4, -9.4, 4.6], [-14.6, -17.8, 5.4], [-6.6, -23.6, 5.8], [3.0, -25.4, 6.4],
    [12.0, -21.6, 5.6], [19.0, -14.6, 5.0], [23.4, -6.6, 4.2],
  ];
  for (let i = 0; i < coinArc.length; i++) {
    const [cx, cy, cr] = coinArc[i];
    const yy = cy + Math.sin(s * 2.2 + i * 0.7) * 0.8;
    oval(ctx, cx, yy, cr, cr, 0, i % 2 ? KOR.gold : KOR.goldL, 3.0);
    oval(ctx, cx, yy, cr * 0.5, cr * 0.5, 0, i % 2 ? KOR.goldD : '#c48a16', 1.6);
    poly(ctx, [[cx - cr * 0.26, yy], [cx, yy - cr * 0.26], [cx + cr * 0.26, yy], [cx, yy + cr * 0.26]], '#5a3a08', 0);
    oval(ctx, cx - cr * 0.42, yy - cr * 0.46, cr * 0.16, cr * 0.12, -0.3, '#fffbe0', 0);
  }
  // glowing golden-eye emblem
  ctx.save();
  ctx.translate(0.4, -12.6 + Math.sin(s * 2.2) * 0.5);
  drawEmblem(ctx, s, P.emblemGlow === undefined ? 0.85 : P.emblemGlow);
  ctx.restore();
  ctx.restore();

  ctx.restore(); // head transform
}

function koruptorPose(e, time) {
  let anim = e.anim || 'idle';
  const s = num(time, 0);
  const t = clamp(num(e.animT, 0.5), 0, 1);
  let ak = e.attackKind || '';
  if (anim === 'cast' || anim === 'summon') { ak = anim === 'summon' ? 'summon' : 'cast'; anim = 'attack'; }
  else if (anim === 'rain') { anim = 'attack'; ak = 'rain'; }
  else if (anim === 'roar' || anim === 'phase') { anim = 'attack'; ak = 'roar'; }
  else if (anim === 'laser' || anim === 'shoot') { anim = 'attack'; ak = anim === 'laser' ? 'laser' : 'cast'; if (e.anim === 'laser') ak = 'laser'; }
  else if (anim === 'teleport') { anim = 'spawn'; }
  const rage = !!e.rage;
  const P = {
    anim, ak, phase: 1, bx: 0, by: 0, bob: 0, rot: 0, headRot: 0, crouch: 0,
    gavelHand: { x: 46, y: -34 }, gavelRot: 0.36, gavelFront: true, gavelGlow: 0.2, gavelGlint: false,
    kerisHand: { x: -40, y: -36 }, kerisRot: -1.82, kerisFront: false, kerisGlow: 0.2,
    footF: { x: 19, y: 0 }, footB: { x: -15, y: 0 },
    eye: 'idle', mouth: 'grin', cape: 0.22, aura: 0.65, emblemGlow: 0.9,
    slash: 0, stab: 0, beam: 0, shock: 0, castFx: 0, rainFx: 0, stars: false, smoke: 0,
    impact: null, spectralWide: 0, spectralDroop: 0, spectralForward: 0, halo: 0, tint: 0,
  };
  if (rage) { P.eye = anim === 'idle' ? 'glow' : P.eye; P.aura += 0.3; P.gavelGlow = Math.max(P.gavelGlow, 0.7); P.kerisGlow = Math.max(P.kerisGlow, 0.7); P.cape += 0.12; }

  if (anim === 'idle') {
    P.bob = Math.sin(s * 1.8) * 2.4;
    P.rot = Math.sin(s * 1.8) * 0.018;
    P.headRot = Math.sin(s * 1.4 + 0.4) * 0.028;
    P.gavelHand.y += P.bob * 0.5;
    P.gavelRot += Math.sin(s * 1.5) * 0.045;
    P.gavelGlow = rage ? 0.8 : 0.35 + 0.15 * Math.sin(s * 2.4);
    P.kerisHand.y += Math.sin(s * 1.8 + 0.8) * 1.2;
    P.kerisRot += Math.sin(s * 1.8 + 1) * 0.06;
    P.kerisGlow = P.gavelGlow;
    P.cape = 0.22 + 0.05 * Math.sin(s * 1.7);
    if (rage) { P.eye = 'glow'; P.mouth = 'grin'; P.emblemGlow = 1.2; P.aura = 1.1; }
  } else if (anim === 'walk') {
    const at = num(e.animT, NaN);
    let p; if (isFinite(at) && at !== 0) p = at; else p = s * 0.72;
    p = ((p % 1) + 1) % 1;
    const ang = p * TAU, sw = Math.sin(ang);
    P.bob = -Math.abs(Math.sin(ang)) * 2.2 + 1.0;
    P.rot = sw * 0.04;
    P.headRot = -sw * 0.025;
    P.footF = { x: 19 + sw * 9.5, y: -Math.max(0, Math.cos(ang)) * 5.4 };
    P.footB = { x: -15 - sw * 9.5, y: -Math.max(0, -Math.cos(ang)) * 5.4 };
    P.gavelHand.y += -P.bob * 0.3;
    P.gavelRot += sw * 0.05;
    P.kerisRot += sw * 0.06;
    P.cape = 0.3 + sw * 0.05 + 0.04 * Math.sin(s * 2.8);
  } else if (anim === 'windup') {
    P.bx = -5; P.by = 1.2; P.rot = -0.11; P.crouch = 3; P.bob = 0.8 + t * 0.7;
    P.headRot = -0.05;
    P.gavelHand = { x: 13, y: -62 + Math.sin(s * 9) * 0.8 }; P.gavelRot = -0.28;
    P.kerisHand = { x: -46, y: -44 }; P.kerisRot = -2.25; P.kerisFront = false;
    P.footF = { x: 23, y: 0 }; P.footB = { x: -19, y: 0 };
    P.eye = 'fierce'; P.mouth = 'grin'; P.gavelGlow = 1.1; P.kerisGlow = 0.8; P.gavelGlint = true;
    P.cape = 0.62; P.aura = 1.0; P.emblemGlow = 1.25; P.spectralWide = 0.5;
  } else if (anim === 'attack') {
    const kind = ak || 'swipe';
    P.eye = rage ? 'glow' : 'fierce';
    P.mouth = 'laugh';
    P.cape = 0.65; P.aura = 0.95; P.emblemGlow = 1.1; P.spectralWide = 0.7;
    if (kind === 'slam') {
      P.bx = 10; P.by = 0.5; P.rot = 0.16; P.crouch = 2;
      P.gavelHand = { x: 38, y: -30 }; P.gavelRot = 1.5 + (t - 0.5) * 0.12;
      P.kerisHand = { x: -42, y: -46 }; P.kerisRot = -2.0;
      P.footF = { x: 27, y: 0 }; P.footB = { x: -24, y: 0 };
      P.mouth = rage ? 'laugh' : 'grin'; P.slash = 1; P.impact = { x: 128, y: -46, r: 22 }; P.gavelGlow = 1.0;
    } else if (kind === 'sweep' || kind === 'swipe' || kind === 'charge') {
      P.bx = 9; P.by = 0.5; P.rot = 0.14;
      P.gavelHand = { x: 40, y: -43 }; P.gavelRot = 1.14 + (t - 0.5) * 0.18;
      P.kerisHand = { x: -43, y: -42 }; P.kerisRot = -1.95;
      P.footF = { x: 26, y: 0 }; P.footB = { x: -23, y: 0 };
      P.slash = 1; P.impact = { x: 132, y: -92, r: 17 }; P.gavelGlow = 0.9; P.spectralForward = 0.6;
    } else if (kind === 'stab') {
      P.bx = 8; P.by = 0.5; P.rot = 0.13;
      P.gavelHand = { x: 22, y: -56 }; P.gavelRot = -0.55; P.gavelFront = true;
      P.kerisHand = { x: 50, y: -37 }; P.kerisRot = -0.06; P.kerisFront = true;
      P.footF = { x: 28, y: 0 }; P.footB = { x: -25, y: 0 };
      P.stab = 1; P.impact = { x: 128, y: -94, r: 16 }; P.kerisGlow = 1.1; P.spectralForward = 1;
    } else if (kind === 'roar' || kind === 'phase') {
      P.rot = -0.06; P.by = 2; P.crouch = 1;
      P.gavelHand = { x: 34, y: -52 }; P.gavelRot = -0.56 + Math.sin(s * 15) * 0.025;
      P.kerisHand = { x: -46, y: -56 }; P.kerisRot = -1.26 + Math.sin(s * 15 + 1) * 0.03;
      P.gavelHand.y += Math.sin(s * 15) * 1.2;
      P.eye = 'glow'; P.mouth = 'laugh'; P.cape = 1.15; P.shock = 1; P.aura = 1.3; P.emblemGlow = 1.4;
      P.spectralWide = 1; P.halo = 1; P.gavelGlow = 1.1; P.kerisGlow = 1.1;
    } else if (kind === 'laser') {
      P.rot = 0.05; P.by = 1;
      P.gavelHand = { x: 35, y: -38 }; P.gavelRot = 0.88;
      P.kerisHand = { x: -42, y: -32 }; P.kerisRot = -1.55;
      P.eye = 'beam'; P.mouth = 'laugh'; P.beam = 1; P.cape = 0.75; P.aura = 1.1; P.emblemGlow = 1.5;
      P.gavelGlow = 0.9; P.spectralForward = 0.8;
    } else if (kind === 'rain') {
      P.rot = -0.03; P.by = 2;
      P.gavelHand = { x: 18, y: -78 }; P.gavelRot = 0.05;
      P.kerisHand = { x: -36, y: -64 }; P.kerisRot = -1.12;
      P.eye = 'glow'; P.mouth = 'laugh'; P.cape = 1.1; P.rainFx = 1; P.aura = 1.25; P.emblemGlow = 1.45;
      P.spectralWide = 0.95; P.halo = 1; P.gavelGlow = 1.2; P.kerisGlow = 1.1;
    } else {
      // cast / summon — both arms raised, cape flared, coins and notes swirl
      P.rot = -0.02; P.by = 2; P.crouch = 1;
      const summon = kind === 'summon';
      P.gavelHand = { x: summon ? 30 : 28, y: summon ? -66 : -63 };
      P.gavelRot = summon ? -0.35 : -0.62;
      P.kerisHand = { x: -37, y: -63 }; P.kerisRot = summon ? -1.45 : -1.18;
      P.eye = 'glow'; P.mouth = 'laugh'; P.cape = 1.05; P.castFx = 1; P.aura = 1.25; P.emblemGlow = 1.45;
      P.spectralWide = 1; P.halo = 1; P.gavelGlow = 1.2; P.kerisGlow = 1.15;
    }
  } else if (anim === 'hit') {
    P.bx = -9; P.by = 1; P.rot = -0.17; P.bob = 1.4; P.crouch = 1;
    P.headRot = -0.15;
    P.gavelHand = { x: 31, y: -35 }; P.gavelRot = 0.9; P.kerisHand = { x: -44, y: -30 }; P.kerisRot = -1.3;
    P.footF = { x: 13, y: -4 }; P.footB = { x: -20, y: 0 };
    P.eye = 'hit'; P.mouth = 'grit'; P.cape = 0.35; P.aura = 0.5; P.emblemGlow = 0.5; P.gavelGlow = 0.2; P.kerisGlow = 0.2;
  } else if (anim === 'stagger' || anim === 'stunned') {
    P.bx = Math.sin(s * 7) * 1.5; P.by = 3; P.rot = 0.1 + Math.sin(s * 6.3) * 0.045;
    P.headRot = 0.13 + Math.sin(s * 5.1) * 0.05;
    P.gavelHand = { x: 27, y: -11 + Math.sin(s * 5) * 0.8 }; P.gavelRot = 1.32;
    P.kerisHand = { x: -37, y: -15 }; P.kerisRot = -1.2;
    P.footF = { x: 17, y: 0 }; P.footB = { x: -16, y: 0 };
    P.eye = 'dizzy'; P.mouth = 'dizzy'; P.cape = 0.12; P.aura = 0.25; P.emblemGlow = 0.35; P.gavelGlow = 0; P.kerisGlow = 0;
    P.stars = true; P.spectralDroop = 1;
  } else if (anim === 'spawn') {
    P.bx = 0; P.by = 5; P.rot = 0.03; P.crouch = 8;
    P.gavelHand = { x: 31, y: -43 }; P.gavelRot = 0.35;
    P.kerisHand = { x: -38, y: -38 }; P.kerisRot = -1.72;
    P.footF = { x: 22, y: 0 }; P.footB = { x: -17, y: 0 };
    P.eye = 'glow'; P.mouth = 'grin'; P.cape = 0.45; P.smoke = 1; P.aura = 1.0; P.emblemGlow = 1.25; P.gavelGlow = 0.7; P.kerisGlow = 0.6;
    P.spectralWide = 0.5;
  } else if (anim === 'dead') {
    P.eye = 'closed'; P.mouth = 'grin'; P.cape = 0.15; P.aura = 0.15; P.emblemGlow = 0.2; P.gavelGlow = 0; P.kerisGlow = 0;
  }
  return P;
}

function koruptorAura(ctx, s, level, opts) {
  // black-gold corruption wisps, orbiting coins and notes.
  level = clamp(level, 0, 1.6);
  if (level <= 0.03) return;
  const o = opts || {};
  const W = o.width || 62, H = o.height || 150;
  ctx.save();
  auraFlames(ctx, s, level, { n: 8, spread: W, height: H, outer: '#1b0d22', mid: '#46183c', core: '#f0b62c', alpha: 0.5 });
  // gold swirling energy ribbons
  for (let i = 0; i < 2; i++) {
    const a0 = s * (1.4 + i * 0.4) + i * 2.1;
    const tilt = i === 0 ? -0.32 : 0.42;
    ctx.save();
    ctx.translate(2, -78);
    ctx.rotate(tilt);
    ctx.beginPath();
    ctx.ellipse(0, 0, 66 + i * 10, 26 + i * 6, 0, a0, a0 + 1.85);
    ctx.strokeStyle = 'rgba(20,13,11,0.85)'; ctx.lineWidth = 6.8; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = i === 0 ? '#ffcf3a' : '#ff8a2a'; ctx.lineWidth = 2.8; ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, 66 + i * 10, 26 + i * 6, 0, a0 + Math.PI, a0 + Math.PI + 1.35);
    ctx.strokeStyle = 'rgba(20,13,11,0.85)'; ctx.lineWidth = 6.2; ctx.stroke();
    ctx.strokeStyle = '#ffcf3a'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.restore();
  }
  // floating gold coins / motes
  const n = 8;
  for (let i = 0; i < n; i++) {
    const seed = i * 2.37 + 0.7;
    const ph = ((s * 0.24 + i * 0.16) % 1);
    const cx = Math.sin(seed * 3.1) * W * 1.2 + Math.sin(s * 1.2 + seed) * 8;
    const cy = -8 - ph * (H + 46);
    const alpha = Math.sin(Math.PI * ph) * Math.min(1, level) * 0.9;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    if (i % 3 === 0) {
      // little note
      drawBill(ctx, cx, cy, 18, 10.5, s * 0.8 + seed, i % 2 ? 3 : 1, 2.2);
    } else {
      oval(ctx, cx, cy, 3.6, 3.0, s * 2 + seed, i % 2 ? '#ffcf3a' : '#fff0a0', 1.8);
      oval(ctx, cx, cy, 1.3, 1.1, s * 2 + seed, '#b27a16', 0);
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawKoruptorLive(ctx, e, time) {
  const s = num(time, 0);
  const P = koruptorPose(e, time);
  const rage = !!e.rage;
  const auraLv = clamp(num(e.aura, P.aura), 0, 1.5) + (P.anim === 'windup' || P.anim === 'attack' ? 0.12 : 0);
  const bodyY = -56;

  // ---------- 1. aura + background halo
  koruptorAura(ctx, s, auraLv, { width: 58, height: 146 });
  if (P.halo) {
    ctx.save();
    const hy = -118;
    for (let i = 0; i < 14; i++) {
      const a = -Math.PI * 1.08 + i * (Math.PI * 1.16 / 13) + Math.sin(s * 1.2) * 0.015;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 42, hy + Math.sin(a) * 42);
      ctx.lineTo(Math.cos(a - 0.03) * 190, hy + Math.sin(a - 0.03) * 190);
      ctx.lineTo(Math.cos(a + 0.03) * 190, hy + Math.sin(a + 0.03) * 190);
      ctx.closePath();
      ctx.fillStyle = i % 2 ? 'rgba(255,207,58,0.15)' : 'rgba(255,110,40,0.12)';
      ctx.fill();
    }
    ctx.restore();
  }
  // teleport/spawn ink pool smoke
  if (P.smoke) {
    ctx.save();
    smokePuffs(ctx, 2.3, 1.9);
    ctx.restore();
  }

  // ---------- 2. legs (root)
  const hipY = -52 + P.by * 0.4 + P.crouch * 0.35 + P.bob * 0.3;
  koruptorLeg(ctx, -7 + P.bx * 0.45, hipY, P.footB.x, P.footB.y, false);
  koruptorLeg(ctx, 8 + P.bx * 0.45, hipY, P.footF.x, P.footF.y, true);

  // ---------- 3. body
  ctx.save();
  ctx.translate(P.bx, bodyY + P.by + P.bob + P.crouch);
  ctx.rotate(P.rot);

  // cape
  drawKoruptorCape(ctx, s, P.cape);

  // spectral arms (behind torso)
  const sw = Math.sin(s * 2.5), sw2 = Math.cos(s * 2.2);
  const wide = P.spectralWide, droop = P.spectralDroop, fwd = P.spectralForward;
  const sA = { x: -12, y: -47 };
  const sB = { x: 16, y: -49 };
  const sp1 = [
    sA,
    { x: -35 - wide * 8 - fwd * 12, y: -60 - wide * 10 + sw * 4 + droop * 22 },
    { x: -52 - wide * 18 + fwd * 8 + sw * 6, y: -76 - wide * 24 + droop * 46 + sw2 * 5 },
  ];
  const sp2 = [
    sB,
    { x: 40 + wide * 8 + fwd * 10, y: -62 - wide * 10 - sw2 * 4 + droop * 22 },
    { x: 57 + wide * 20 - fwd * 8 + sw2 * 6, y: -78 - wide * 24 + droop * 46 + sw * 5 },
  ];
  drawSpectralArm(ctx, sp1, -0.95 - wide * 0.25 - fwd * 0.5 + droop * 0.8, s, 0.5, { spread: wide * 0.5 });
  drawSpectralArm(ctx, sp2, 0.1 + wide * 0.3 - fwd * 0.2 + droop * 0.8, s, 2.1, { spread: wide * 0.5 });

  // ---------- back main arm + keris (if not front)
  const drawKerisArm = () => {
    const S = { x: -21, y: -43 };
    const dx = P.kerisHand.x - S.x, dy = P.kerisHand.y - S.y, dl = Math.hypot(dx, dy) || 1;
    let px = -dy / dl, py = dx / dl;
    if (px > 0) { px = -0.3; py = Math.max(0.3, Math.abs(py)); }
    const pl = Math.hypot(px, py) || 1; px /= pl; py /= pl;
    const E = { x: (S.x + P.kerisHand.x) / 2 + px * 9, y: (S.y + P.kerisHand.y) / 2 + py * 9 };
    koruptorArm(ctx, S, E, P.kerisHand, {});
    ctx.save();
    ctx.translate(P.kerisHand.x, P.kerisHand.y);
    ctx.rotate(P.kerisRot);
    drawGoldenKeris(ctx, s + 0.6, { glow: P.kerisGlow });
    ctx.restore();
    oval(ctx, P.kerisHand.x - 0.6, P.kerisHand.y + 0.8, 4.2, 3.6, 0.2, KOR.gloveHi, 2.2);
  };
  if (!P.kerisFront) drawKerisArm();

  // coat tails behind hips
  poly(ctx, [[-14, -4], [-30, 20], [-20, 34], [-8, 22], [-2, 4]], KOR.suitD, 3.8);
  poly(ctx, [[-10, -2], [-22, 20], [-13, 30], [-2, 18]], KOR.suit, 3.4);

  // ---------- torso: pristine white suit, black shirt, gold tie
  const torso = (c) => {
    c.moveTo(-25, 4);
    c.bezierCurveTo(-31, -6, -30, -26, -25, -41);
    c.bezierCurveTo(-21, -51, -11, -56, 0, -56);
    c.bezierCurveTo(12, -56, 23, -51, 28, -41);
    c.bezierCurveTo(33, -27, 29, -7, 25, 5);
    c.bezierCurveTo(17, 10, -15, 10, -25, 4);
    c.closePath();
  };
  ctx.beginPath(); torso(ctx); ctx.fillStyle = KOR.suit; ctx.fill();
  ctx.save(); ctx.beginPath(); torso(ctx); ctx.clip();
  // back shade
  oval(ctx, -26, -16, 13, 42, 0.12, KOR.suitD, 0);
  // crisp highlight down front
  oval(ctx, 19, -28, 6, 20, -0.2, 'rgba(255,255,255,0.8)', 0);
  // side shadow
  oval(ctx, 25, 4, 12, 10, 0.2, KOR.suitD, 0);
  // fold creases
  curve(ctx, (c) => { c.moveTo(-24, -30); c.quadraticCurveTo(-20, -24, -22, -16); c.moveTo(26, -18); c.quadraticCurveTo(22, -12, 25, -4); }, KOR.suitSh, 2.2);
  ctx.restore();
  ctx.beginPath(); torso(ctx); fp(ctx, null, 4.4);

  // black shirt V
  poly(ctx, [[-10, -55], [7, -55], [11, -39], [4, -20], [0, -31], [-5, -22], [-11, -38]], KOR.shirt, 3.4);
  curve(ctx, (c) => { c.moveTo(5, -51); c.lineTo(7.4, -38); }, '#332434', 2.0);

  // gold tie
  poly(ctx, [[-1.8, -54.4], [4.4, -54.4], [6, -48.6], [2.4, -46.4], [-1.4, -48.6]], KOR.gold, 2.4);
  poly(ctx, [[0.8, -46.4], [4.6, -46.4], [8.4, -25], [3.4, -18.4], [-0.8, -25]], KOR.gold, 2.4);
  curve(ctx, (c) => { c.moveTo(2.2, -44); c.quadraticCurveTo(4.4, -34, 4.2, -24); }, KOR.goldL, 1.7);
  curve(ctx, (c) => { c.moveTo(5, -43); c.lineTo(6.8, -28); }, KOR.goldD, 1.3);
  // tiny diamond pattern on tie
  for (const ty of [-40, -33, -26]) poly(ctx, [[2.8, ty - 1.8], [5.2, ty], [2.8, ty + 1.8], [1.2, ty]], '#8a5c10', 0);

  // gold epaulettes with fringe
  for (const sx of [-1, 1]) {
    ctx.save();
    ctx.scale(sx, 1);
    rr(ctx, 17, -55.4, 15.4, 6.2, 2.6, KOR.gold, 2.8);
    curve(ctx, (c) => { c.moveTo(19, -53.4); c.lineTo(29, -53.4); }, KOR.goldL, 1.6);
    for (let i = 0; i < 4; i++) {
      curve(ctx, (c) => { c.moveTo(19.4 + i * 3.2, -48.8); c.lineTo(18.6 + i * 3.2, -45.2); }, KOR.gold, 2.2);
    }
    ctx.restore();
  }

  // white lapels with gold piping
  const lapL = (c) => { c.moveTo(-16, -55.4); c.lineTo(-4.4, -55); c.lineTo(-2, -38); c.lineTo(-9, -25); c.lineTo(-17, -38); c.lineTo(-21, -48); c.closePath(); };
  ctx.beginPath(); lapL(ctx); fp(ctx, KOR.suitHi, 3.8);
  curve(ctx, (c) => { c.moveTo(-15, -50.4); c.lineTo(-8.6, -29.6); }, KOR.gold, 2.2);
  const lapR = (c) => { c.moveTo(9.4, -55.4); c.lineTo(21.4, -49.4); c.lineTo(16.6, -31.6); c.lineTo(9, -23.6); c.lineTo(7.6, -38); c.closePath(); };
  ctx.beginPath(); lapR(ctx); fp(ctx, KOR.suitHi, 3.8);
  curve(ctx, (c) => { c.moveTo(13.6, -50.6); c.lineTo(11.4, -30); }, KOR.gold, 2.2);
  // double-breasted gold buttons + chain
  for (const [bx2, by2] of [[10.8, -15.2], [15.2, -8.6], [18.2, -2]]) {
    oval(ctx, bx2, by2, 2.2, 2.2, 0, KOR.gold, 1.9);
    oval(ctx, bx2 - 0.6, by2 - 0.6, 0.65, 0.65, 0, KOR.goldL, 0);
  }
  inkCurve(ctx, (c) => { c.moveTo(10.8, -15.2); c.bezierCurveTo(2, -12, -4, -6, -8, 2); }, KOR.gold, 2.4, 2.0);
  // crimson pocket square
  poly(ctx, [[16.4, -36.2], [21.4, -39.2], [21.8, -34], [16.8, -32.2]], KOR.crimson, 2.2);
  // subtle golden rim light along right edge
  curve(ctx, (c) => { c.moveTo(27.4, -40); c.quadraticCurveTo(31.4, -26, 26.4, -2); }, 'rgba(255,212,90,0.55)', 2.2);

  // ---------- head
  drawKoruptorHead(ctx, P, s);

  // ---------- keris arm in front (if stabbing)
  if (P.kerisFront) drawKerisArm();

  // ---------- front arm + golden gavel
  const drawGavelArm = () => {
    const S = { x: 23, y: -42 };
    const dx = P.gavelHand.x - S.x, dy = P.gavelHand.y - S.y, dl = Math.hypot(dx, dy) || 1;
    let px = -dy / dl, py = dx / dl;
    if (px < 0) { px = 0.28; py = Math.max(0.35, Math.abs(py)); }
    const pl = Math.hypot(px, py) || 1; px /= pl; py /= pl;
    const E = { x: (S.x + P.gavelHand.x) / 2 + px * 10, y: (S.y + P.gavelHand.y) / 2 + py * 10 };
    koruptorArm(ctx, S, E, P.gavelHand, {});
    ctx.save();
    ctx.translate(P.gavelHand.x, P.gavelHand.y);
    ctx.rotate(P.gavelRot);
    drawGoldenGavel(ctx, s, { glow: P.gavelGlow, glint: P.gavelGlint });
    ctx.restore();
    oval(ctx, P.gavelHand.x + 0.8, P.gavelHand.y - 1.2, 4.2, 3.6, P.gavelRot * 0.2, KOR.gloveHi, 2.4);
  };
  drawGavelArm();

  // ---------- windup charge ring + glint around gavel head
  if (P.gavelGlint) {
    const cg = Math.cos(P.gavelRot), sg = Math.sin(P.gavelRot);
    const hx = P.gavelHand.x - (-58) * sg, hy = P.gavelHand.y + (-58) * cg;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,196,60,0.9)';
    ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.arc(hx, hy, 35, s * 2.2, s * 2.2 + TAU * 0.72); ctx.stroke();
    ctx.strokeStyle = 'rgba(20,13,11,0.7)'; ctx.lineWidth = 8;
    ctx.setLineDash([10, 10]);
    ctx.beginPath(); ctx.arc(hx, hy, 43, -s * 1.6, -s * 1.6 + TAU * 0.6); ctx.stroke();
    ctx.restore();
    glint(ctx, hx + 4, hy - 22, 10.5, 0.3);
  }

  // ---------- golden gavel slash arc (body local)
  if (P.slash > 0) {
    ctx.save();
    ctx.translate(18, -40);
    ctx.rotate(P.ak === 'slam' ? 0.72 : 0.16);
    ctx.beginPath();
    ctx.arc(0, 0, 132, -1.95, 0.62, false);
    ctx.arc(-10, -12, 108, 0.62, -1.95, true);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,248,224,0.94)'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 3.8; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,196,50,0.9)'; ctx.lineWidth = 6.5; ctx.beginPath(); ctx.arc(0, 0, 119, -1.84, 0.5); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.86)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(0, 0, 128, -1.6, 0.28); ctx.stroke();
    // coins knocked loose along the arc
    for (let i = 0; i < 4; i++) {
      const a = -1.55 + i * 0.48;
      oval(ctx, Math.cos(a) * 121, Math.sin(a) * 121, 4.6, 3.8, a, KOR.goldL, 2.2);
    }
    ctx.restore();
  }

  // ---------- keris stab streak (body local)
  if (P.stab > 0) {
    ctx.save();
    const kx = P.kerisHand.x, ky = P.kerisHand.y;
    for (let i = 0; i < 3; i++) {
      const oy2 = (i - 1) * 7;
      ctx.beginPath();
      ctx.moveTo(kx + 12, ky + oy2);
      ctx.lineTo(kx + 94 - i * 8, ky + oy2 * 0.3 - 2);
      ctx.strokeStyle = INK; ctx.lineWidth = 7.5; ctx.lineCap = 'round'; ctx.stroke();
      ctx.strokeStyle = i === 1 ? '#fff3c4' : KOR.gold; ctx.lineWidth = 3.4; ctx.stroke();
    }
    star4(ctx, kx + 92, ky - 2, 15, 0.24, 0.3, '#fff7d4', 3.2);
    ctx.restore();
  }
  // keris cast glow ring
  if (P.castFx || P.rainFx) {
    const kk = P.kerisHand;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,214,90,0.85)'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(kk.x + 24 * Math.cos(P.kerisRot), kk.y + 24 * Math.sin(P.kerisRot), 15, -1.2, 1.6); ctx.stroke();
    ctx.restore();
  }

  // ---------- cast / summon swirling money & coins in body-local
  if (P.castFx) {
    const isSummon = P.ak === 'summon';
    for (let i = 0; i < (isSummon ? 10 : 7); i++) {
      const a = s * 2.2 + i * TAU / (isSummon ? 10 : 7);
      const rx = 58 + 9 * Math.sin(s * 2 + i);
      const ry = 68 + 8 * Math.cos(s * 1.7 + i * 2);
      const px = Math.cos(a) * rx, py = -46 + Math.sin(a) * ry;
      if (i % 3 === 0) drawGoldShot(ctx, px, py, 0.86, a * 0.4, 16, false);
      else drawBill(ctx, px, py, 21, 12, a * 0.8, i % 2 ? 3 : 1, 2.4);
    }
    // rising gold embers from feet
    for (let i = 0; i < 8; i++) {
      const ph = ((s * 0.7 + i * 0.13) % 1);
      const ex = -40 + (i * 29) % 82 + Math.sin(s * 3 + i) * 5;
      const ey = 18 - ph * 120;
      ctx.save(); ctx.globalAlpha = (1 - ph) * 0.9;
      oval(ctx, ex, ey, 2.6, 2.6, 0, i % 2 ? KOR.glow : '#ff8a2a', 0);
      ctx.restore();
    }
  }
  if (P.rainFx) {
    // falling golden banknotes + coins from a dark-gold rift
    for (let i = 0; i < 11; i++) {
      const seed = i * 2.21 + 0.3;
      const ph = ((s * 0.5 + i * 0.15) % 1);
      const rx = -76 + ((i * 41) % 152) + Math.sin(s * 2 + seed) * 10;
      const ry = -182 + ph * 170;
      if (i % 4 === 0) drawGoldShot(ctx, rx, ry, 0.98, 0.5 + Math.sin(s * 4 + seed) * 0.3, 16, false);
      else drawBill(ctx, rx, ry, 21, 12, Math.sin(s * 3 + seed) * 0.55, i % 2 ? 3 : 1, 2.4);
    }
    oval(ctx, 6, -182, 36, 11, 0, 'rgba(255,180,50,0.35)', 3.6, INK);
    oval(ctx, 6, -182, 27, 7.5, 0, 'rgba(255,244,190,0.65)', 2.2, KOR.goldD);
  }

  ctx.restore(); // body transform

  // ---------- 4. root-space effects
  gavelBurst: if (P.anim === 'attack') {
    if (P.impact) {
      bossGroundBurst(ctx, P.impact.x, P.impact.y, P.impact.r, ['#fff6d6', KOR.gold], 0.22);
      const a2 = P.impact;
      actionBurst(ctx, a2.x - 18, a2.y - 16, 8, 0.7, '#ff8a2a');
      if (P.ak === 'slam') {
        strokeLine(ctx, [[a2.x - 24, -4], [a2.x - 44, -10], [a2.x - 62, -4]], KOR.goldL, 3.0, 2.4);
        strokeLine(ctx, [[a2.x + 14, -4], [a2.x + 32, -10], [a2.x + 48, -5]], KOR.goldL, 3.0, 2.4);
        shockRing(ctx, a2.x, -8, 40 + Math.sin(s * 10) * 4, 13, KOR.gold, 4.0, 0.7);
      }
      for (let i = 0; i < 4; i++) {
        const a = -2.4 + i * 0.7;
        drawBill(ctx, a2.x + Math.cos(a) * 46, a2.y + Math.sin(a) * 34, 20, 11.5, a, i % 2 ? 3 : 1, 2.4);
      }
    }
    if (P.beam) {
      // golden eye-laser beam streaming right from the emblem
      const by = -139 + P.by;
      ctx.save();
      ctx.globalAlpha = 0.34; ctx.fillStyle = '#ff8a1e';
      poly(ctx, [[10, by - 16], [330, by - 32], [330, by + 26], [10, by + 16]], '#ff8a1e', 0);
      ctx.globalAlpha = 0.9;
      poly(ctx, [[10, by - 9], [330, by - 18], [330, by + 12], [10, by + 9]], KOR.gold, 3.6);
      poly(ctx, [[12, by - 4.4], [330, by - 8], [330, by + 4], [12, by + 4.4]], '#fffbe6', 0);
      ctx.globalAlpha = 1;
      for (let i = 0; i < 4; i++) {
        const rx = 70 + ((i * 64 + s * 160) % 240);
        oval(ctx, rx, by - 1 + Math.sin(i * 2.4) * 4, 7, 12, 0.1, null, 3.4, '#fff7d4');
      }
      // energy rings around the emblem
      oval(ctx, 10, by, 22 + Math.sin(s * 14) * 3, 16 + Math.sin(s * 14) * 2, 0, null, 4.2, INK);
      oval(ctx, 10, by, 22 + Math.sin(s * 14) * 3, 16 + Math.sin(s * 14) * 2, 0, null, 2.0, '#fff7d4');
      ctx.restore();
    }
    if (P.shock) {
      shockRing(ctx, 2, -70, 74 + Math.sin(s * 12) * 5, 58 + Math.sin(s * 12) * 3, KOR.gold, 5.5, 0.85);
      shockRing(ctx, 2, -70, 104 + Math.sin(s * 12 + 1) * 6, 80 + Math.sin(s * 12 + 1) * 4, '#ff6a2c', 4.0, 0.55);
      shockRing(ctx, 2, -70, 132 + Math.sin(s * 12 + 2) * 7, 102 + Math.sin(s * 12 + 2) * 5, '#7a4a8f', 3.2, 0.4);
      for (const [bx2, by2, br, bi] of [[-94, -120, -0.5, 3], [-106, -46, 0.25, 1], [100, -102, 0.4, 3], [112, -34, -0.2, 1], [-60, -158, 0.1, 3], [62, -156, -0.35, 1]]) {
        const wob = Math.sin(s * 5 + bx2) * 4;
        drawBill(ctx, bx2, by2 + wob, 22, 12.5, br + wob * 0.02, bi, 2.6);
      }
    }
  } else if (P.anim === 'hit') {
    actionBurst(ctx, -36, -88, 11, 0.5, '#fff3c4');
    strokeLine(ctx, [[-42, -108], [-50, -118]], '#fff3d6', 3.0, 2.6);
    strokeLine(ctx, [[-24, -118], [-28, -128]], '#fff3d6', 3.0, 2.6);
    strokeLine(ctx, [[-56, -92], [-66, -96]], '#fff3d6', 3.0, 2.6);
    drawBill(ctx, -52, -146, 21, 12, -0.5, 3, 2.6);
    drawBill(ctx, -30, -156, 20, 11.5, 0.35, 1, 2.6);
  } else if (P.stars) {
    dizzyStars(ctx, 2, -168, 28, 8, s * 0.9, 4, 9.5);
    for (let i = 0; i < 3; i++) {
      const a = s * 1.5 + i * TAU / 3 + 0.6;
      oval(ctx, Math.cos(a) * 36, -98 + Math.sin(a) * 10, 5.0, 4.2, a * 0.5, KOR.gold, 2.4);
    }
  } else if (P.anim === 'spawn') {
    oval(ctx, -48, 1, 9.5, 7.0, 0, '#e8dfd2', 3.2);
    oval(ctx, 44, 1, 8.5, 6.2, 0, '#e8dfd2', 3.0);
    // dark smoke wisps
    oval(ctx, -34, -4, 6.2, 4.4, 0, '#3a2144', 2.8);
    oval(ctx, 36, -3, 5.4, 4.0, 0, '#3a2144', 2.8);
  }
  // idle rage: extra embers and gold lightning cracks around feet
  if (rage && P.anim === 'idle') {
    for (let i = 0; i < 6; i++) {
      const ph = ((s * 0.5 + i * 0.17) % 1);
      const ex = -46 + i * 19 + Math.sin(s * 2 + i) * 7;
      const ey = -14 - ph * 138;
      ctx.save(); ctx.globalAlpha = (1 - ph) * 0.9;
      oval(ctx, ex, ey, 2.6, 2.6, 0, i % 2 ? KOR.gold : '#ff8a2a', 0);
      ctx.restore();
    }
  }
}

/* =========================================================================
   BOSS 4 — RAKSASA KORUPSI (Final boss phase 2, ~300px colossus)
   ========================================================================= */

const RAK = {
  obs: '#261e34', obsD: '#130e1d', obsL: '#46385e', obsHi: '#68547f',
  iron: '#332a40', ironL: '#4d4060', ironD: '#1b1525', ironHi: '#725f88',
  gold: '#f0b62c', goldL: '#ffe58a', goldD: '#9a6712', goldSh: '#5f3d08',
  molten: '#ff961e', moltenY: '#ffd447', moltenHot: '#fff3b0',
  green: '#55d63f', greenL: '#c0ff5e', greenHot: '#f2ffd0', greenD: '#1c6b3b', greenDeep: '#0e3a26',
  crimson: '#b21a24', crimsonD: '#6b0d16', crimsonL: '#e04242',
  paper: '#f3ead4', paperD: '#c9bda6', paperSh: '#9b8f7a',
  tooth: '#1a1422', maw: '#2a0c0b',
};

function glowCrack(ctx, pts, w, alpha) {
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const a = alpha === undefined ? 1 : alpha;
  ctx.globalAlpha = a;
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  };
  trace(); ctx.strokeStyle = 'rgba(255,170,40,0.24)'; ctx.lineWidth = w + 8; ctx.stroke();
  trace(); ctx.strokeStyle = RAK.goldD; ctx.lineWidth = w + 2.6; ctx.stroke();
  trace(); ctx.strokeStyle = RAK.gold; ctx.lineWidth = w; ctx.stroke();
  trace(); ctx.strokeStyle = RAK.moltenHot; ctx.lineWidth = Math.max(1, w * 0.4); ctx.stroke();
  ctx.restore();
}

function drawRaksasaTrisula(ctx, s, opts) {
  // "Trisula-Keris Duit": giant golden trident-keris hybrid; origin = hand grip, points UP (-y).
  const o = opts || {};
  const glow = clamp(o.glow || 0, 0, 1.5);
  const sway = Math.sin(s * 3.6 + 0.5) * 4.5;

  if (glow > 0.03) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.globalAlpha = Math.min(1, glow);
    for (const [w, col] of [[23, 'rgba(255,170,40,0.22)'], [12, 'rgba(255,212,80,0.34)']]) {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -70); ctx.bezierCurveTo(14, -98, -12, -128, 2, -160); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-8, -60); ctx.bezierCurveTo(-34, -78, -36, -108, -28, -134); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, -60); ctx.bezierCurveTo(34, -78, 36, -108, 28, -134); ctx.stroke();
    }
    ctx.restore();
  }
  // crimson tassel from pommel
  inkCurve(ctx, (c) => {
    c.moveTo(0, 48);
    c.bezierCurveTo(9, 58, 3 + sway * 0.5, 68, 10 + sway, 79);
    c.moveTo(0, 48);
    c.bezierCurveTo(-4, 58, 3 + sway * 0.3, 66, -2 + sway, 80);
  }, RAK.crimson, 5.2, 3.6);
  curve(ctx, (c) => { c.moveTo(2, 54); c.lineTo(4 + sway * 0.4, 66); }, RAK.crimsonL, 1.8);

  // shaft (obsidian wood with gold bands)
  inkLine(ctx, [[0, 50], [0, -62]], '#261b2a', 10.0, 5.0);
  curve(ctx, (c) => { c.moveTo(-2.6, 44); c.lineTo(-2.6, -58); }, '#5b4668', 2.4);
  for (const gy of [36, 22, 6, -10, -28, -46]) {
    rr(ctx, -7.2, gy - 3.2, 14.4, 6.4, 2.2, RAK.gold, 3.0);
    curve(ctx, (c) => { c.moveTo(-4.6, gy - 0.8); c.lineTo(3.6, gy - 0.8); }, RAK.goldL, 1.6);
  }
  // pommel spike
  poly(ctx, [[-6.5, 48], [0, 62], [6.5, 48]], RAK.gold, 3.8);
  poly(ctx, [[-2.8, 50], [0, 57], [2.8, 50]], RAK.goldL, 0);
  // threaded coins + banknote on the shaft
  drawBill(ctx, 14, 12, 30, 16, 0.36 + Math.sin(s * 2.4) * 0.05, 1, 3.0);
  drawBill(ctx, -15, -2, 27, 14.5, -0.34, 3, 2.8);
  for (const [cx, cy, cr] of [[-10, 28, 7.6], [11, 26, 7.0], [-12, -38, 6.6], [10, -44, 6.4]]) {
    oval(ctx, cx, cy, cr, cr, 0, RAK.gold, 3.4);
    oval(ctx, cx, cy, cr * 0.5, cr * 0.5, 0, RAK.goldD, 2.0);
    poly(ctx, [[cx - cr * 0.28, cy], [cx, cy - cr * 0.28], [cx + cr * 0.28, cy], [cx, cy + cr * 0.28]], RAK.goldSh, 0);
    oval(ctx, cx - cr * 0.4, cy - cr * 0.45, cr * 0.2, cr * 0.14, -0.3, '#fffbe0', 0);
  }

  // ---- side prongs (trisula), wavy gold blades
  const prong = (c, sg) => {
    c.moveTo(sg * 6, -58);
    c.bezierCurveTo(sg * 22, -62, sg * 38, -78, sg * 38, -102);
    c.bezierCurveTo(sg * 38, -116, sg * 32, -126, sg * 27, -136);
    c.bezierCurveTo(sg * 29, -120, sg * 25, -106, sg * 17, -94);
    c.bezierCurveTo(sg * 11, -84, sg * 3, -76, sg * 2, -68);
    c.closePath();
  };
  for (const sg of [-1, 1]) {
    ctx.save();
    ctx.beginPath(); prong(ctx, sg); ctx.fillStyle = RAK.gold; ctx.fill();
    ctx.save(); ctx.beginPath(); prong(ctx, sg); ctx.clip();
    // bright edge / shade
    ctx.beginPath();
    ctx.moveTo(sg * 8, -60); ctx.bezierCurveTo(sg * 24, -65, sg * 40, -80, sg * 39, -102);
    ctx.lineTo(sg * 32, -104); ctx.bezierCurveTo(sg * 32, -84, sg * 20, -72, sg * 8, -68); ctx.closePath();
    ctx.fillStyle = RAK.goldD; ctx.fill();
    curve(ctx, (c) => { c.moveTo(sg * 14, -64); c.bezierCurveTo(sg * 30, -74, sg * 34, -94, sg * 30, -118); }, RAK.goldL, 2.6);
    // wavy damascene line
    curve(ctx, (c) => { c.moveTo(sg * 14, -74); c.quadraticCurveTo(sg * 24, -82, sg * 22, -92); c.quadraticCurveTo(sg * 20, -102, sg * 28, -110); }, RAK.goldSh, 2.0);
    ctx.restore();
    ctx.beginPath(); prong(ctx, sg); fp(ctx, null, 4.4);
    // carved gold coin hanging on prong
    oval(ctx, sg * 22, -82, 5.6, 5.6, 0, RAK.goldL, 2.8);
    poly(ctx, [[sg * 22 - 1.8, -82], [sg * 22, -83.8], [sg * 22 + 1.8, -82], [sg * 22, -80.2]], RAK.goldSh, 0);
    ctx.restore();
  }

  // ---- central wavy keris blade
  const N = 12;
  const top = [], bot = [], cen = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const y = -64 - t * 102;
    const xc = (i === 0 || i === N) ? 0 : 6.4 * Math.sin(t * Math.PI * 3.3) + 1.2 * Math.sin(t * Math.PI * 6.6);
    const hw = Math.max(0.4, 10.4 * (1 - Math.pow(t, 1.25)) * (0.82 + 0.2 * Math.cos(t * 16)));
    cen.push([xc, y]); top.push([xc - hw, y]); bot.push([xc + hw, y]);
  }
  const blade = (c) => {
    c.moveTo(-9, -58);
    for (let i = 0; i < N; i++) c.lineTo(top[i][0], top[i][1]);
    c.lineTo(0, -172);
    for (let i = N; i >= 0; i--) c.lineTo(bot[i][0], bot[i][1]);
    c.lineTo(9, -58);
    c.closePath();
  };
  ctx.beginPath(); blade(ctx); ctx.fillStyle = RAK.gold; ctx.fill();
  ctx.save(); ctx.beginPath(); blade(ctx); ctx.clip();
  // dark side + bright edge
  ctx.beginPath(); ctx.moveTo(0, -55);
  for (let i = 0; i <= N; i++) ctx.lineTo(cen[i][0] + 2.4, cen[i][1]);
  ctx.lineTo(1.4, -172); ctx.lineTo(22, -55); ctx.closePath(); ctx.fillStyle = RAK.goldD; ctx.fill();
  inkCurve(ctx, (c) => {
    c.moveTo(-5, -64);
    for (let i = 1; i <= N - 1; i++) c.lineTo(cen[i][0] - 3.2, cen[i][1]);
    c.lineTo(-0.3, -166);
  }, RAK.goldL, 3.4, 0);
  inkCurve(ctx, (c) => {
    c.moveTo(1, -66);
    for (let i = 1; i <= N - 2; i += 2) c.lineTo(cen[i][0] + 2.2, cen[i][1]);
  }, RAK.goldSh, 2.2, 0);
  // green gem eyes on blade
  oval(ctx, 1.2, -104, 3.4, 5.2, 0, RAK.green, 2.2);
  oval(ctx, 0.6, -105.4, 1.2, 1.6, 0, RAK.greenHot, 0);
  ctx.restore();
  ctx.beginPath(); blade(ctx); fp(ctx, null, 4.6);
  curve(ctx, (c) => { c.moveTo(-2, -70); c.quadraticCurveTo(-8, -84, -3, -96); c.quadraticCurveTo(2, -108, -3, -120); }, '#fff6cf', 2.2);

  // ---- guard / trident hub
  const hub = (c) => {
    c.moveTo(-30, -60);
    c.quadraticCurveTo(-38, -70, -28, -78);
    c.quadraticCurveTo(-12, -70, 0, -72);
    c.quadraticCurveTo(12, -70, 28, -78);
    c.quadraticCurveTo(38, -70, 30, -60);
    c.quadraticCurveTo(16, -52, 0, -52);
    c.quadraticCurveTo(-16, -52, -30, -60);
    c.closePath();
  };
  ctx.beginPath(); hub(ctx); fp(ctx, RAK.gold, 4.6);
  curve(ctx, (c) => { c.moveTo(-23, -66); c.quadraticCurveTo(0, -73, 23, -66); }, RAK.goldL, 2.8);
  oval(ctx, 0, -63, 8.4, 8.4, 0, RAK.goldL, 3.4);
  oval(ctx, 0, -63, 5.2, 5.2, 0, RAK.green, 2.4);
  oval(ctx, -1.4, -64.6, 1.6, 1.4, 0, RAK.greenHot, 0);

  if (o.glint) {
    glint(ctx, 0, -158, 13, 0.3);
    glint(ctx, -27, -132, 8, -0.2);
    glint(ctx, 27, -132, 8, 0.5);
  }
}

function drawRaksasaFlagStrip(ctx, ax, ay, ang, len, wid, phase, s, opts) {
  // A tattered red-white flag / money strip flowing from shoulder; local +x points along strip.
  const o = opts || {};
  const N = 8;
  const amp = o.amp === undefined ? 15 : o.amp;
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const wv = Math.sin(s * 2.25 + phase + t * 3.1) * amp * t + Math.sin(s * 1.4 + phase * 1.7 + t * 5.3) * amp * 0.32 * t;
    const half = wid * (0.52 + 0.4 * Math.sin(Math.PI * Math.min(1, t * 1.07))) * (1 - 0.22 * t);
    pts.push({ x: -len * t, y: wv, half, t });
  }
  const trace = (c, tatter) => {
    c.moveTo(pts[0].x, pts[0].y - pts[0].half);
    for (let i = 1; i <= N; i++) c.lineTo(pts[i].x, pts[i].y - pts[i].half);
    const e = pts[N];
    const tl = tatter === undefined ? 14 : tatter;
    c.lineTo(e.x - tl, e.y - e.half * 0.25);
    c.lineTo(e.x + 4, e.y + 1);
    c.lineTo(e.x - tl * 1.08, e.y + e.half * 0.26);
    c.lineTo(e.x - 2, e.y + e.half * 0.72);
    for (let i = N; i >= 0; i--) c.lineTo(pts[i].x, pts[i].y + pts[i].half);
    c.closePath();
  };
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(ang);
  // paper white base
  ctx.beginPath(); trace(ctx); ctx.fillStyle = RAK.paper; ctx.fill();
  ctx.save(); ctx.beginPath(); trace(ctx); ctx.clip();
  // crimson top half (above the wavy centreline)
  ctx.beginPath();
  ctx.moveTo(2, -wid);
  for (let i = 0; i <= N; i++) ctx.lineTo(pts[i].x, pts[i].y - pts[i].half - 3);
  ctx.lineTo(pts[N].x - 20, pts[N].y - 4);
  for (let i = N; i >= 0; i--) ctx.lineTo(pts[i].x, pts[i].y - 1.5);
  ctx.closePath(); ctx.fillStyle = RAK.crimson; ctx.fill();
  // crimson shading near trailing edge
  inkCurve(ctx, (c) => { c.moveTo(-len * 0.86, pts[N].y - pts[N].half); c.quadraticCurveTo(-len * 0.94, pts[N].y, -len * 0.9, pts[N].y + 6); }, RAK.crimsonD, 10, 0);
  // paper lower-half shade along bottom
  inkCurve(ctx, (c) => {
    c.moveTo(-8, 9);
    for (let i = 1; i <= N; i++) c.lineTo(pts[i].x, pts[i].y + pts[i].half - 5);
  }, RAK.paperD, 7.5, 0);
  // gold hem along the colour split
  inkCurve(ctx, (c) => {
    c.moveTo(-2, 2.4);
    for (let i = 1; i <= N; i++) c.lineTo(pts[i].x, pts[i].y + 2.2);
  }, RAK.gold, 3.2, 0);
  // fabric fold lines
  inkCurve(ctx, (c) => { c.moveTo(-len * 0.2, -pts[2].half); c.quadraticCurveTo(-len * 0.32, -6, -len * 0.28, pts[3].y + 5); }, 'rgba(20,13,11,0.25)', 3.4, 0);
  inkCurve(ctx, (c) => { c.moveTo(-len * 0.56, pts[5].y - pts[5].half); c.quadraticCurveTo(-len * 0.62, 0, -len * 0.6, pts[6].y + 8); }, 'rgba(20,13,11,0.22)', 3.0, 0);
  ctx.restore();
  ctx.beginPath(); trace(ctx); fp(ctx, null, 5.2);
  // pasted / flying banknotes on the strip
  const e2 = pts[4];
  drawBill(ctx, e2.x - 8, e2.y + 1, 28, 15, 0.12 + Math.sin(s * 2 + phase) * 0.08, o.bill === 0 ? 0 : 1, 2.8);
  const e3 = pts[6];
  drawBill(ctx, e3.x + 8, e3.y - 4, 24, 13, -0.2 + Math.cos(s * 2.2 + phase) * 0.08, o.bill === 0 ? 3 : 3, 2.6);
  ctx.restore();
}

function drawRaksasaRedTape(ctx, s, def, opts) {
  // def: [baseX, baseY, c1x,c1y, c2x,c2y, tipX,tipY, curl, phase, width, billPal]
  const [bx, by, c1x, c1y, c2x, c2y, tx, ty, curl, phase, w, billPal] = def;
  const o = opts || {};
  const amp = o.amp === undefined ? 1 : o.amp;
  const w1 = Math.sin(s * 1.9 + phase) * 9 * amp;
  const w2 = Math.cos(s * 1.6 + phase * 1.4) * 8 * amp;
  const w3 = Math.sin(s * 2.2 + phase + 1.3) * 7 * amp;
  const txx = tx + w1, tyy = ty + w2;
  // curl tip
  const cxx = txx + curl * 0.6, cyy = tyy - 22 - w3 * 0.5;
  const ex = txx + curl * 0.08, ey = tyy - 34 - w3;
  const path = (c) => {
    c.moveTo(bx, by);
    c.bezierCurveTo(c1x, c1y + w2 * 0.5, c2x + w1 * 0.5, c2y + w3 * 0.6, txx, tyy);
    c.bezierCurveTo(cxx, cyy + 6, ex + curl * 0.45, ey + 6, ex, ey);
  };
  // glow shadow
  inkCurve(ctx, path, '#5d0b14', w + 3.4, 4.8);
  inkCurve(ctx, path, RAK.crimson, w, 0);
  curve(ctx, (c) => {
    c.moveTo(bx + 4, by - 3);
    c.bezierCurveTo(c1x + 4, c1y + w2 * 0.5 - 3, c2x + w1 * 0.5, c2y + w3 * 0.6 - 3, txx, tyy - 3);
  }, RAK.crimsonL, Math.max(1.6, w * 0.16));
  // white ledger dashes along the tape
  ctx.save();
  ctx.strokeStyle = 'rgba(243,234,212,0.85)';
  ctx.lineWidth = Math.max(1.6, w * 0.16);
  ctx.setLineDash([w * 0.8, w * 0.62]);
  ctx.lineDashOffset = -s * 16;
  ctx.beginPath();
  ctx.moveTo(bx + 6, by + 0.5);
  ctx.bezierCurveTo(c1x, c1y + w2 * 0.5, c2x + w1 * 0.5, c2y + w3 * 0.6, txx, tyy + 0.5);
  ctx.stroke();
  ctx.restore();
  // torn tape end (curl): little split ribbon
  poly(ctx, [[ex, ey], [ex - curl * 0.2 - 4, ey - 10 - w3 * 0.3], [ex + 2, ey - 5], [ex + (curl > 0 ? 8 : -8), ey - 11]], RAK.crimson, 3.2);
  curve(ctx, (c) => { c.moveTo(ex - 2, ey - 2); c.lineTo(ex - curl * 0.2 - 4, ey - 9 - w3 * 0.3); }, RAK.paper, 1.8);
  // banknote attached near the tip
  if (billPal >= 0) {
    const bxp = txx - (txx > 0 ? 14 : -14) + w3, byp = tyy - 4 + w1 * 0.3;
    drawBill(ctx, bxp, byp, 27, 14.5, (txx > 0 ? 0.35 : -0.35) + Math.sin(s * 2 + phase) * 0.1, billPal, 2.8);
  }
}

function raksasaArm(ctx, pts, opts) {
  // Massive obsidian arm [S,E,H] with gold cracks, engraved bands & optional bracer.
  const o = opts || {};
  const [S, E, H] = pts;
  const shade = o.shade || RAK.obs;
  // ink under-stroke then segments (taper: upper 34, fore 29)
  inkLine(ctx, [[S.x, S.y], [E.x, E.y]], shade, 35, 5.6);
  inkLine(ctx, [[E.x, E.y], [H.x, H.y]], shade, 29, 5.6);
  // overlap ink joint blob
  oval(ctx, E.x, E.y, 18.5, 18.5, 0, shade, 5.6);
  // muscle highlights
  const m1x = S.x + (E.x - S.x) * 0.45, m1y = S.y + (E.y - S.y) * 0.45;
  curve(ctx, (c) => { c.moveTo(S.x + 2, S.y - 11); c.quadraticCurveTo(m1x, m1y - 14, E.x - 3, E.y - 10); }, RAK.obsL, 4.6);
  curve(ctx, (c) => { c.moveTo(m1x - 6, m1y + 9); c.quadraticCurveTo((m1x + E.x) / 2, (m1y + E.y) / 2 + 10, E.x - 7, E.y + 7); }, RAK.obsL, 3.2);
  const m2x = E.x + (H.x - E.x) * 0.45, m2y = E.y + (H.y - E.y) * 0.45;
  curve(ctx, (c) => { c.moveTo(E.x + 2, E.y - 8); c.quadraticCurveTo(m2x, m2y - 10, H.x - 4, H.y - 7); }, RAK.obsL, 3.6);
  curve(ctx, (c) => { c.moveTo(E.x + 1, E.y + 8); c.quadraticCurveTo(m2x, m2y + 8, H.x - 5, H.y + 7); }, RAK.obsD, 3.2);
  // glowing cracks on upper arm and forearm (local along segment)
  const crackAlong = (A, B, width, seed) => {
    const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1;
    const ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    const P = (t, n) => [A.x + ux * L * t + nx * n, A.y + uy * L * t + ny * n];
    glowCrack(ctx, [P(0.24, -width * 0.2), P(0.38, width * 0.08), P(0.46, -width * 0.1), P(0.62, width * 0.24), P(0.7, width * 0.02)], 3.2, o.crackAlpha === undefined ? 0.95 : o.crackAlpha);
    glowCrack(ctx, [P(0.46, -width * 0.1), P(0.52, width * 0.42)], 2.2, o.crackAlpha === undefined ? 0.95 : o.crackAlpha);
    if (seed % 2 === 0) glowCrack(ctx, [P(0.28, width * 0.3), P(0.4, width * 0.12), P(0.48, width * 0.36)], 2.2, 0.85);
  };
  crackAlong(S, E, 18, 0);
  crackAlong(E, H, 14, o.seed || 1);
  // gold bracer near wrist
  if (o.bracer !== false) {
    const dx = H.x - E.x, dy = H.y - E.y, L = Math.hypot(dx, dy) || 1;
    const wx = H.x - dx / L * (o.bracerDist || 17), wy = H.y - dy / L * (o.bracerDist || 17);
    ctx.save();
    ctx.translate(wx, wy); ctx.rotate(Math.atan2(dy, dx));
    rr(ctx, -6.5, -17.5, 13, 35, 3.5, RAK.gold, 4.2);
    curve(ctx, (c) => { c.moveTo(-2.4, -14); c.lineTo(-2.4, 14); }, RAK.goldL, 2.4);
    oval(ctx, 1.4, -9, 2.6, 2.6, 0, RAK.green, 1.8);
    oval(ctx, 1.4, 9, 2.6, 2.6, 0, RAK.green, 1.8);
    ctx.restore();
  }
}

function raksasaHand(ctx, x, y, r, rot, opts) {
  const o = opts || {};
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot || 0);
  oval(ctx, 0, 0, r, r * 0.9, 0, RAK.obs, 5.4);
  oval(ctx, -r * 0.28, -r * 0.3, r * 0.42, r * 0.3, -0.3, RAK.obsL, 0);
  // gold knuckle plates
  for (let i = -1; i <= 1; i++) {
    rr(ctx, -r * 0.28, i * r * 0.38 - r * 0.16, r * 0.62, r * 0.34, r * 0.12, RAK.gold, 3.0);
    curve(ctx, (c) => { c.moveTo(-r * 0.14, i * r * 0.38 - r * 0.03); c.lineTo(r * 0.18, i * r * 0.38 - r * 0.03); }, RAK.goldL, 1.6);
  }
  if (o.grip) {
    // finger crease wrapping the handle
    curve(ctx, (c) => { c.moveTo(-r * 0.3, -r * 0.52); c.quadraticCurveTo(r * 0.25, -r * 0.6, r * 0.4, -r * 0.2); }, INK, 3.0);
  }
  ctx.restore();
}

function raksasaClawHand(ctx, x, y, ang, s, opts) {
  // Huge lower clawed gauntlet, palm at x,y, claws fanning.
  const o = opts || {};
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  // palm
  oval(ctx, 0, 0, 19, 16, 0, RAK.obs, 5.4);
  oval(ctx, -4, -4.5, 8, 4.5, -0.3, RAK.obsL, 0);
  // wrist gold ring
  rr(ctx, -28, -12, 9, 24, 3, RAK.gold, 4.0);
  curve(ctx, (c) => { c.moveTo(-25, -8); c.lineTo(-25, 8); }, RAK.goldL, 2.2);
  // claws
  const spread = o.spread === undefined ? 1 : o.spread;
  for (let i = 0; i < 3; i++) {
    const a = (-0.55 + i * 0.55) * spread + (o.wave || 0) * (i - 1) * 0.12;
    const bx = 11 + Math.cos(a) * 6, by = (i - 1) * 8;
    const mx = 11 + Math.cos(a) * 23, my = (i - 1) * 8 + Math.sin(a) * 23;
    const tx = 11 + Math.cos(a) * 39, ty = (i - 1) * 8 + Math.sin(a) * 39;
    inkCurve(ctx, (c) => { c.moveTo(bx, by); c.quadraticCurveTo(mx, my - 4, tx, ty); }, RAK.obs, 9.2, 4.6);
    curve(ctx, (c) => { c.moveTo(bx + 2, by - 2); c.quadraticCurveTo(mx, my - 6, tx - 4, ty - 2); }, RAK.obsL, 2.0);
    glowCrack(ctx, [[bx + 2, by], [mx, my], [mx + 3, my + 2]], 2.0, 0.9);
    poly(ctx, [[tx - 3, ty - 5], [tx + 12, ty + 1 + (i - 1) * 1.4], [tx - 4, ty + 5]], RAK.gold, 3.8);
    poly(ctx, [[tx + 1, ty - 2.6], [tx + 9, ty + 0.6], [tx + 1, ty + 2.6]], RAK.goldL, 0);
  }
  // thumb claw
  inkCurve(ctx, (c) => { c.moveTo(2, 11); c.quadraticCurveTo(10, 22, 24, 25); }, RAK.obs, 9.0, 4.6);
  poly(ctx, [[21, 20], [36, 28], [24, 31]], RAK.gold, 3.6);
  ctx.restore();
}

function raksasaHead(ctx, s, P, pulse) {
  // Head local origin at head centre, facing right. Big demon skull, horns, peci, coin crown.
  const eye = P.eye || 'fierce';
  const mouth = P.mouth || 'grin';
  ctx.save();
  // ---- horns (behind head)
  const horn = (sg) => {
    const trace = (c) => {
      c.moveTo(sg * 18, -22);
      c.bezierCurveTo(sg * 42, -27, sg * 62, -39, sg * 75, -62);
      c.bezierCurveTo(sg * 80, -72, sg * 82, -81, sg * 84, -90);
      c.bezierCurveTo(sg * 70, -80, sg * 55, -69, sg * 43, -57);
      c.bezierCurveTo(sg * 34, -48, sg * 24, -41, sg * 11, -35);
      c.closePath();
    };
    ctx.save();
    ctx.beginPath(); trace(ctx);
    ctx.fillStyle = RAK.obs; ctx.fill();
    ctx.save(); ctx.beginPath(); trace(ctx); ctx.clip();
    // horn highlight ridge
    curve(ctx, (cc) => { cc.moveTo(sg * 19, -28); cc.bezierCurveTo(sg * 42, -33, sg * 60, -46, sg * 76, -72); }, RAK.obsL, 5.4);
    curve(ctx, (cc) => { cc.moveTo(sg * 35, -37); cc.bezierCurveTo(sg * 52, -47, sg * 64, -55, sg * 76, -76); }, RAK.obsHi, 2.4);
    // golden cracks
    glowCrack(ctx, [[sg * 42, -34], [sg * 46, -44], [sg * 54, -47], [sg * 57, -56], [sg * 66, -58]], 3.2, 0.95);
    glowCrack(ctx, [[sg * 46, -44], [sg * 52, -38]], 2.0, 0.9);
    // gold bands wrapping the horn
    inkCurve(ctx, (cc) => { cc.moveTo(sg * 29, -33); cc.quadraticCurveTo(sg * 33, -44, sg * 41, -48); }, RAK.gold, 4.4, 2.8);
    inkCurve(ctx, (cc) => { cc.moveTo(sg * 49, -45); cc.quadraticCurveTo(sg * 55, -53, sg * 64, -59); }, RAK.gold, 4.4, 2.8);
    ctx.restore();
    ctx.beginPath(); trace(ctx); fp(ctx, null, 5.4);
    // gold tip cap
    poly(ctx, [[sg * 73, -63], [sg * 84, -90], [sg * 82, -70], [sg * 78, -62]], RAK.gold, 3.8);
    curve(ctx, (cc) => { cc.moveTo(sg * 78, -68); cc.lineTo(sg * 83, -84); }, RAK.goldL, 2.0);
    ctx.restore();
  };
  horn(-1);
  horn(1);

  // ---- crown rays + halo coins behind peci
  const rayN = 9;
  for (let i = 0; i < rayN; i++) {
    const a = -Math.PI * 1.12 + i * (Math.PI * 1.24 / (rayN - 1));
    const r1 = 24, r2 = (i % 2 === 0 ? 46 : 38) + Math.sin(s * 2 + i) * 1.6;
    const bx = 1 + Math.cos(a - 0.13) * r1, by = -36 + Math.sin(a - 0.13) * r1 * 0.78;
    const tx = 1 + Math.cos(a) * r2, ty = -36 + Math.sin(a) * r2 * 0.86;
    const ex = 1 + Math.cos(a + 0.13) * r1, ey = -36 + Math.sin(a + 0.13) * r1 * 0.78;
    poly(ctx, [[bx, by], [tx, ty], [ex, ey]], RAK.gold, 4.0);
    poly(ctx, [[bx + (tx - bx) * 0.18, by + (ty - by) * 0.18], [tx - (tx - bx) * 0.16 - 2, ty + 2], [ex + (tx - ex) * 0.14, ey + (ty - ey) * 0.14]], RAK.goldL, 0);
  }
  // back-row coins peeking from behind peci
  for (const [cx, cy, cr, pal] of [[-33, -52, 8.6, 0], [33, -52, 8.6, 0], [-13, -70, 8.0, 1], [15, -70, 8.0, 1]]) {
    const yy = cy + Math.sin(s * 2.3 + cx) * 0.9;
    oval(ctx, cx, yy, cr, cr, 0, pal ? RAK.goldL : RAK.gold, 3.8);
    oval(ctx, cx, yy, cr * 0.52, cr * 0.52, 0, RAK.goldD, 2.2);
    poly(ctx, [[cx - cr * 0.25, yy], [cx, yy - cr * 0.25], [cx + cr * 0.25, yy], [cx, yy + cr * 0.25]], RAK.goldSh, 0);
  }

  // ---- head / face silhouette
  const face = (c) => {
    c.moveTo(-28, -8);
    c.bezierCurveTo(-32, -25, -17, -36, 0, -36);
    c.bezierCurveTo(17, -36, 32, -25, 28, -8);
    c.bezierCurveTo(32, 4, 28, 18, 18, 26);
    c.lineTo(8, 34);
    c.lineTo(1, 27);
    c.lineTo(-8, 34);
    c.lineTo(-19, 25);
    c.bezierCurveTo(-28, 17, -32, 4, -28, -8);
    c.closePath();
  };
  ctx.beginPath(); face(ctx); ctx.fillStyle = '#221a2c'; ctx.fill();
  ctx.save(); ctx.beginPath(); face(ctx); ctx.clip();
  // obsidian planes
  oval(ctx, -15, -18, 12, 16, 0.4, RAK.obsL, 0);
  oval(ctx, 16, -16, 9, 12, -0.3, RAK.obsL, 0);
  oval(ctx, 0, 32, 30, 10, 0, RAK.obsD, 0);
  poly(ctx, [[-29, 4], [-18, 14], [-12, 25], [-24, 20], [-31, 10]], RAK.obsL, 0);
  // cheek cracks
  glowCrack(ctx, [[-25, -18], [-20, -10], [-25, -2], [-19, 4]], 2.8, 0.95);
  glowCrack(ctx, [[24, -20], [20, -12], [26, -5], [21, 1]], 2.8, 0.95);
  glowCrack(ctx, [[-18, 4], [-22, 10]], 2.0, 0.9);
  ctx.restore();
  ctx.beginPath(); face(ctx); fp(ctx, null, 5.2);
  // brow-ridge horns / cheek spikes
  poly(ctx, [[-28, 2], [-40, -2], [-30, 10]], RAK.obs, 4.2);
  poly(ctx, [[28, 2], [40, -3], [30, 10]], RAK.obs, 4.2);
  poly(ctx, [[-30, 12], [-39, 18], [-27, 22]], RAK.obs, 4.0);
  poly(ctx, [[30, 12], [39, 18], [27, 22]], RAK.obs, 4.0);

  // ---- glowing eyes
  const exL = -12, exR = 15, ey = -9;
  if (eye === 'hit') {
    strokeLine(ctx, [[-19, -13], [-11, -9], [-18, -5]], RAK.moltenY, 4.0, 2.6);
    strokeLine(ctx, [[23, -14], [15, -9.6], [22, -5]], RAK.moltenY, 4.0, 2.6);
  } else if (eye === 'dizzy') {
    for (const ex of [exL, exR]) {
      oval(ctx, ex, ey, 8.4, 7.4, 0, 'rgba(255,190,50,0.26)', 0);
      inkCurve(ctx, (c) => { c.moveTo(ex - 4.2, ey + 0.6); c.bezierCurveTo(ex - 4.2, ey - 5.6, ex + 4.8, ey - 5.6, ex + 4.8, ey + 0.6); c.bezierCurveTo(ex + 4.8, ey + 4.6, ex - 2.2, ey + 4.8, ex - 2.2, ey + 1.6); }, RAK.moltenY, 3.0, 0);
    }
  } else if (eye === 'closed') {
    inkCurve(ctx, (c) => { c.moveTo(-20, -8.6); c.quadraticCurveTo(-12, -14.6, -5, -9.4); }, '#c08a20', 3.6, 0);
    inkCurve(ctx, (c) => { c.moveTo(8, -9.8); c.quadraticCurveTo(15, -15, 23, -9.6); }, '#c08a20', 3.6, 0);
  } else {
    const blaze = eye === 'glow' || eye === 'beam' || eye === 'fierce';
    for (const [ex, fl] of [[exL, 0], [exR, 1]]) {
      oval(ctx, ex, ey, 13, 10.6, -0.12, `rgba(255,170,40,${blaze ? 0.42 : 0.3})`, 0);
      const almond = (c) => {
        c.moveTo(ex - 9.6, ey + 1.6);
        c.quadraticCurveTo(ex - 3, ey - 7.4, ex + 9.4, ey - 3.4);
        c.quadraticCurveTo(ex + 3.2, ey + 6.4, ex - 9.6, ey + 1.6);
        c.closePath();
      };
      ctx.beginPath(); almond(ctx); ctx.fillStyle = blaze ? RAK.moltenHot : RAK.moltenY; ctx.fill();
      ctx.save(); ctx.beginPath(); almond(ctx); ctx.clip();
      oval(ctx, ex + 1.6, ey - 0.6, 4.8, 5.2, 0, '#ff8a1e', 0);
      oval(ctx, ex + 2.0, ey - 0.4, 2.2, 5.4, 0, RAK.obsD, 0);
      oval(ctx, ex - 0.6, ey - 2.6, 2.0, 1.4, -0.2, '#fffbe6', 0);
      ctx.restore();
      ctx.beginPath(); almond(ctx); fp(ctx, null, 3.6);
    }
    // heavy brow ridges
    poly(ctx, [[-24, -17], [-4, -13], [-7, -9], [-22, -11]], RAK.obs, 4.0);
    poly(ctx, [[26, -18], [6, -13.6], [9, -9.6], [24, -12]], RAK.obs, 4.0);
    glowCrack(ctx, [[-16, -17], [-10, -14], [-5, -15]], 2.2, 0.9);
    glowCrack(ctx, [[14, -17], [20, -14], [24, -15]], 2.2, 0.9);
  }
  // nose ridge
  poly(ctx, [[-4, -4], [-8, 2], [0, 5], [5, 2], [2, -4]], RAK.obs, 3.6);
  curve(ctx, (c) => { c.moveTo(-4, 0); c.quadraticCurveTo(0, -2.4, 4, 0); }, RAK.obsHi, 2.2);

  // ---- furnace maw grin
  const open = mouth === 'laugh' || mouth === 'roar' ? 1.12 : (mouth === 'grit' ? 0.72 : 1.0);
  ctx.save();
  ctx.translate(1, 2);
  ctx.scale(1, open);
  const maw = (c) => {
    c.moveTo(-23, 1);
    c.bezierCurveTo(-19, 12, -9, 19, 1, 20.6);
    c.bezierCurveTo(12, 19.4, 21, 12.6, 25, 0.2);
    c.bezierCurveTo(17, 6.4, 9, 8.6, 1.4, 8.4);
    c.bezierCurveTo(-7.4, 8.2, -16, 6, -23, 1);
    c.closePath();
  };
  ctx.beginPath(); maw(ctx); ctx.fillStyle = RAK.maw; ctx.fill();
  ctx.save(); ctx.beginPath(); maw(ctx); ctx.clip();
  oval(ctx, 1, 18.6, 23, 11.4, 0, '#ff7d18', 0);
  oval(ctx, 1, 21.4, 15, 8.2, 0, RAK.moltenY, 0);
  oval(ctx, 1, 24, 8.6, 5.2, 0, RAK.greenL, 0);
  // jagged upper teeth
  for (let i = 0; i < 8; i++) {
    const tx = -19.4 + i * 5.8;
    const ty = 4.6 + Math.sin((i + 0.4) * 0.5) * 2.8;
    poly(ctx, [[tx - 3.4, ty - 1], [tx + 3.4, ty - 1], [tx + (i < 4 ? 0.8 : -0.4), ty + 8.2 + (i % 2) * 2.0]], RAK.tooth, 2.8);
  }
  // jagged lower teeth
  for (let i = 0; i < 6; i++) {
    const tx = -15 + i * 6.4;
    poly(ctx, [[tx - 3.2, 22.6], [tx + 3.2, 22.6], [tx + (i % 2 ? 1.2 : -1.0), 14.6]], RAK.tooth, 2.6);
  }
  ctx.restore();
  ctx.beginPath(); maw(ctx); fp(ctx, null, 4.8);
  ctx.restore();
  // lip cracks glowing
  glowCrack(ctx, [[-24, 5], [-29, 9]], 2.4, 0.9);
  glowCrack(ctx, [[26, 4], [31, 8]], 2.4, 0.9);

  // ---- black peci silhouette
  const peci = (c) => {
    c.moveTo(-25, -27);
    c.bezierCurveTo(-26, -38, -18, -52, -10, -56);
    c.bezierCurveTo(-2, -59.6, 10, -59, 17, -54.6);
    c.bezierCurveTo(24, -50, 28, -38, 27, -27);
    c.bezierCurveTo(12, -34, -10, -34, -25, -27);
    c.closePath();
  };
  ctx.beginPath(); peci(ctx); ctx.fillStyle = '#17111e'; ctx.fill();
  ctx.save(); ctx.beginPath(); peci(ctx); ctx.clip();
  curve(ctx, (c) => { c.moveTo(-17, -45); c.quadraticCurveTo(1, -53.4, 18, -44); }, '#49395c', 4.2);
  curve(ctx, (c) => { c.moveTo(-20, -32.4); c.quadraticCurveTo(0, -40.6, 21, -32); }, '#2f2339', 3.0);
  ctx.restore();
  ctx.beginPath(); peci(ctx); fp(ctx, null, 5.2);
  // gold band + coin motifs
  inkCurve(ctx, (c) => { c.moveTo(-23.4, -29.4); c.bezierCurveTo(-10, -36, 11, -36.4, 25.6, -29); }, RAK.gold, 4.4, 0);
  for (let i = -3; i <= 3; i++) {
    const gx = 1 + i * 6.6, gy = -32.2 + Math.abs(i) * 0.5;
    poly(ctx, [[gx - 2.2, gy], [gx, gy - 2.6], [gx + 2.2, gy], [gx, gy + 2.6]], RAK.goldL, 0);
  }
  // big glowing coin medallion on peci front
  ctx.save();
  ctx.translate(1, -43.6 + Math.sin(s * 2.2) * 0.5);
  oval(ctx, 0, 0, 12.6, 12.6, 0, 'rgba(255,196,60,0.3)', 0);
  oval(ctx, 0, 0, 10.4, 10.4, 0, RAK.goldL, 4.0);
  oval(ctx, 0, 0, 6.8, 6.8, 0, RAK.gold, 2.4);
  poly(ctx, [[-3.4, 0], [0, -3.4], [3.4, 0], [0, 3.4]], RAK.goldSh, 2.0);
  oval(ctx, -4.4, -4.6, 1.8, 1.3, -0.4, '#fffbe6', 0);
  text(ctx, 'Rp', 12.4, 6.8, 8.4, RAK.goldL, INK, 2.2, { rot: 0.2 });
  ctx.restore();
  // side coins adorning crown
  for (const [cx, cy, cr, pal] of [[-36, -36, 9.6, 1], [36, -36, 9.6, 1], [-22, -30, 7.8, 0], [23, -31, 7.8, 0]]) {
    const yy = cy + Math.sin(s * 2.3 + cx * 0.3) * 0.8;
    oval(ctx, cx, yy, cr, cr, 0, pal ? RAK.goldL : RAK.gold, 3.8);
    oval(ctx, cx, yy, cr * 0.5, cr * 0.5, 0, RAK.goldD, 2.2);
    poly(ctx, [[cx - cr * 0.25, yy], [cx, yy - cr * 0.25], [cx + cr * 0.25, yy], [cx, yy + cr * 0.25]], RAK.goldSh, 0);
  }
  ctx.restore();
}

function raksasaPose(e, time) {
  let anim = e.anim || 'idle';
  const s = num(time, 0);
  const t = clamp(num(e.animT, 0.5), 0, 1);
  let ak = e.attackKind || '';
  if (anim === 'cast' || anim === 'summon') { ak = anim === 'summon' ? 'summon' : 'cast'; anim = 'attack'; }
  else if (anim === 'rain') { anim = 'attack'; ak = 'rain'; }
  else if (anim === 'roar' || anim === 'phase') { anim = 'attack'; ak = 'roar'; }
  else if (anim === 'laser' || anim === 'shoot') { const old = anim; anim = 'attack'; ak = (old === 'laser' || e.attackKind === 'laser') ? 'laser' : 'cast'; }
  else if (anim === 'teleport') { anim = 'spawn'; }
  const rage = !!e.rage || (num(e.hpRatio, 1) < 0.35);
  const P = {
    anim, ak, phase: 2, bx: 0, by: 0, bob: 0, rot: 0, headRot: 0, crouch: 0,
    gH: { x: 146, y: -92 }, gRot: 0.2, tH: { x: -148, y: -92 }, tRot: -0.64, tFront: false,
    gavelElbow: { x: 164, y: -80 }, triElbow: { x: -166, y: -76 },
    footF: { x: 52, y: 0 }, footB: { x: -56, y: 0 },
    eye: 'fierce', mouth: 'grin',
    cape: 0.25, aura: 0.85, core: 1, heartPulse: 1.0, emblem: 0.9,
    gavelGlow: 0.5, triGlow: 0.5, glint: false,
    slash: 0, slashKind: '', impact: null, stabFx: 0, beamFx: 0, shock: 0, castFx: 0, rainFx: 0,
    halo: 0, stars: false, smoke: 0, tentAmp: 1, clawSpread: 1,
    lClaw: null, rClaw: null,
  };
  if (rage) { P.gavelGlow = Math.max(P.gavelGlow, 0.85); P.triGlow = Math.max(P.triGlow, 0.85); P.aura += 0.25; P.cape += 0.1; }

  if (anim === 'idle') {
    P.bob = Math.sin(s * 1.45) * 4.2;
    P.rot = Math.sin(s * 1.45 + 0.4) * 0.014;
    P.headRot = Math.sin(s * 1.2) * 0.02;
    P.gH.y += Math.sin(s * 1.45 + 0.5) * 4.2; P.gRot += Math.sin(s * 1.2) * 0.035;
    P.tH.y += Math.sin(s * 1.45 + 1.3) * 4.0; P.tRot += Math.sin(s * 1.15 + 0.7) * 0.04;
    P.cape = 0.26 + 0.06 * Math.sin(s * 1.5);
    P.gavelGlow = rage ? 0.9 : 0.45 + 0.14 * Math.sin(s * 2.1);
    P.triGlow = P.gavelGlow;
    P.core = 1 + 0.12 * Math.sin(s * 2.4);
    P.heartPulse = 1 + 0.07 * Math.sin(s * 5.0) + (rage ? 0.05 : 0);
    P.aura = rage ? 1.15 : 0.85;
  } else if (anim === 'walk') {
    const at = num(e.animT, NaN);
    let p; if (isFinite(at) && at !== 0) p = at; else p = s * 0.62;
    p = ((p % 1) + 1) % 1;
    const ang = p * TAU, sw = Math.sin(ang);
    P.bob = -Math.abs(Math.sin(ang)) * 7.5 + 2.2;
    P.bx = sw * 3.4;
    P.rot = sw * 0.032;
    P.headRot = -sw * 0.02;
    P.footF = { x: 52 + sw * 15, y: -Math.max(0, Math.cos(ang)) * 16 };
    P.footB = { x: -56 - sw * 15, y: -Math.max(0, -Math.cos(ang)) * 16 };
    P.gH.y += -P.bob * 0.35 + Math.abs(sw) * 4;
    P.tH.y += P.bob * 0.25 - Math.abs(sw) * 3;
    P.gRot += sw * 0.035; P.tRot -= sw * 0.035;
    P.cape = 0.3 + sw * 0.04;
  } else if (anim === 'windup') {
    P.bx = -6; P.by = 3; P.rot = -0.075; P.crouch = 6; P.bob = 1.5 + t * 1.5;
    P.headRot = -0.05;
    P.gH = { x: 120, y: -120 + Math.sin(s * 8) * 1.4 }; P.gRot = -0.14; P.gavelElbow = { x: 164, y: -96 };
    P.tH = { x: -124, y: -124 }; P.tRot = -0.9 + Math.sin(s * 8 + 1) * 0.02; P.triElbow = { x: -176, y: -96 };
    P.footF = { x: 62, y: 0 }; P.footB = { x: -64, y: 0 };
    P.eye = 'fierce'; P.mouth = 'grit'; P.gavelGlow = 1.3; P.triGlow = 1.2; P.glint = true;
    P.cape = 0.68; P.aura = 1.25; P.core = 1.45; P.heartPulse = 1.14; P.halo = 0.7;
    P.lClaw = { x: -152, y: -34 }; P.rClaw = { x: 154, y: -38 };
  } else if (anim === 'attack') {
    const kind = ak || 'swipe';
    P.eye = 'fierce'; P.mouth = 'laugh'; P.cape = 0.72; P.aura = 1.2; P.core = 1.25; P.heartPulse = 1.12;
    P.gavelGlow = 1.05; P.triGlow = 1.0;
    if (kind === 'slam' || kind === 'swipe') {
      P.bx = 11; P.by = 2; P.rot = 0.115; P.crouch = 5;
      P.gH = { x: 148, y: -6 }; P.gRot = 2.45; P.gavelElbow = { x: 152, y: -62 };
      P.tH = { x: -146, y: -106 }; P.tRot = -0.78; P.triElbow = { x: -172, y: -84 };
      P.footF = { x: 66, y: 0 }; P.footB = { x: -64, y: 0 };
      P.slash = 1; P.slashKind = 'slam'; P.impact = { x: 222, y: -12, r: 34 }; P.gavelGlow = 1.25;
      P.mouth = rage ? 'laugh' : 'grin';
      P.lClaw = { x: -156, y: -42 }; P.rClaw = { x: 142, y: -22 };
    } else if (kind === 'sweep' || kind === 'charge') {
      P.bx = 12; P.by = 2; P.rot = 0.14; P.crouch = 3;
      P.gH = { x: 146, y: -70 }; P.gRot = 1.55 + (t - 0.5) * 0.12; P.gavelElbow = { x: 160, y: -90 };
      P.tH = { x: -150, y: -96 }; P.tRot = -0.7; P.triElbow = { x: -174, y: -80 };
      P.footF = { x: 70, y: 0 }; P.footB = { x: -68, y: 0 };
      P.slash = 1; P.slashKind = 'sweep'; P.impact = { x: 250, y: -132, r: 25 };
      P.lClaw = { x: -158, y: -40 }; P.rClaw = { x: 148, y: -28 };
    } else if (kind === 'stab') {
      P.bx = 10; P.by = 2; P.rot = 0.12; P.crouch = 3;
      P.gH = { x: 120, y: -128 }; P.gRot = 0.02; P.gavelElbow = { x: 164, y: -102 };
      P.tH = { x: 40, y: -118 }; P.tRot = 1.45 + (t - 0.5) * 0.08; P.triElbow = { x: -26, y: -70 }; P.tFront = true;
      P.footF = { x: 68, y: 0 }; P.footB = { x: -66, y: 0 };
      P.stabFx = 1; P.impact = { x: 250, y: -200, r: 22 }; P.triGlow = 1.3;
      P.lClaw = { x: -158, y: -62 }; P.rClaw = { x: 148, y: -38 };
    } else if (kind === 'roar' || kind === 'phase') {
      P.rot = -0.055; P.by = 4; P.crouch = 1;
      P.gH = { x: 168, y: -96 + Math.sin(s * 12) * 1.8 }; P.gRot = 0.62 + Math.sin(s * 12) * 0.02; P.gavelElbow = { x: 176, y: -82 };
      P.tH = { x: -156, y: -88 - Math.sin(s * 12) * 1.6 }; P.tRot = -0.62 - Math.sin(s * 12 + 1) * 0.02; P.triElbow = { x: -184, y: -76 };
      P.headRot = -0.08; P.eye = 'glow'; P.mouth = 'laugh'; P.cape = 1.3; P.shock = 1; P.aura = 1.5; P.halo = 1;
      P.core = 1.5; P.heartPulse = 1.18; P.gavelGlow = 1.25; P.triGlow = 1.2;
      P.lClaw = { x: -164, y: -82 }; P.rClaw = { x: 164, y: -78 }; P.clawSpread = 1.35; P.tentAmp = 1.5;
    } else if (kind === 'laser') {
      P.rot = 0.045; P.by = 2; P.crouch = 2;
      P.gH = { x: 150, y: -78 }; P.gRot = 0.92; P.gavelElbow = { x: 166, y: -92 };
      P.tH = { x: -152, y: -92 }; P.tRot = -0.7; P.triElbow = { x: -180, y: -78 };
      P.eye = 'beam'; P.mouth = 'laugh'; P.beamFx = 1; P.cape = 0.82; P.aura = 1.4; P.halo = 0.9;
      P.core = 1.6; P.heartPulse = 1.2; P.tentAmp = 1.35;
      P.lClaw = { x: -160, y: -48 }; P.rClaw = { x: 158, y: -44 };
    } else if (kind === 'rain') {
      P.rot = -0.03; P.by = 4; P.crouch = 1;
      P.gH = { x: 132, y: -120 }; P.gRot = -0.16; P.gavelElbow = { x: 170, y: -98 };
      P.tH = { x: -142, y: -112 }; P.tRot = -0.86; P.triElbow = { x: -178, y: -88 };
      P.eye = 'glow'; P.mouth = 'laugh'; P.cape = 1.15; P.rainFx = 1; P.aura = 1.4; P.halo = 1;
      P.core = 1.45; P.heartPulse = 1.16; P.gavelGlow = 1.2; P.triGlow = 1.25;
      P.lClaw = { x: -160, y: -72 }; P.rClaw = { x: 162, y: -76 }; P.tentAmp = 1.35;
    } else {
      // cast / summon — arms raised, halo blazing, money & coins spiral
      P.rot = -0.02; P.by = 4; P.crouch = 1;
      P.gH = { x: 130, y: -122 }; P.gRot = -0.18 + Math.sin(s * 2) * 0.02; P.gavelElbow = { x: 168, y: -98 };
      P.tH = { x: -140, y: -110 }; P.tRot = -0.88; P.triElbow = { x: -176, y: -86 };
      P.eye = 'glow'; P.mouth = 'laugh'; P.cape = 1.1; P.castFx = 1; P.aura = 1.45; P.halo = 1;
      P.core = 1.55; P.heartPulse = 1.18; P.gavelGlow = 1.25; P.triGlow = 1.25;
      P.lClaw = { x: -160, y: -74 }; P.rClaw = { x: 162, y: -72 }; P.clawSpread = 1.25; P.tentAmp = 1.3;
    }
  } else if (anim === 'hit') {
    P.bx = -10; P.by = 3; P.rot = -0.11; P.bob = 2; P.crouch = 2;
    P.headRot = -0.12;
    P.gH = { x: 128, y: -90 }; P.gRot = 0.72; P.gavelElbow = { x: 164, y: -86 };
    P.tH = { x: -142, y: -82 }; P.tRot = -0.55; P.triElbow = { x: -172, y: -72 };
    P.footF = { x: 46, y: -5 }; P.footB = { x: -60, y: 0 };
    P.eye = 'hit'; P.mouth = 'grit'; P.cape = 0.42; P.aura = 0.65; P.core = 0.8; P.heartPulse = 1.0;
    P.gavelGlow = 0.3; P.triGlow = 0.3;
    P.lClaw = { x: -150, y: -14 }; P.rClaw = { x: 150, y: -18 };
  } else if (anim === 'stagger' || anim === 'stunned') {
    P.bx = Math.sin(s * 5.5) * 3.2; P.by = 5; P.rot = 0.075 + Math.sin(s * 5.0) * 0.035;
    P.headRot = 0.12 + Math.sin(s * 4.2) * 0.045;
    P.gH = { x: 142, y: 8 + Math.sin(s * 4.2) * 1.2 }; P.gRot = 2.55; P.gavelElbow = { x: 158, y: -54 };
    P.tH = { x: -146, y: -24 }; P.tRot = -1.35; P.triElbow = { x: -170, y: -52 };
    P.footF = { x: 56, y: 0 }; P.footB = { x: -60, y: 0 };
    P.eye = 'dizzy'; P.mouth = 'dizzy'; P.cape = 0.16; P.aura = 0.32; P.core = 0.45; P.heartPulse = 0.92 + 0.04 * Math.sin(s * 3);
    P.gavelGlow = 0.15; P.triGlow = 0.15; P.stars = true; P.tentAmp = 0.35;
    P.lClaw = { x: -138, y: 8 }; P.rClaw = { x: 140, y: 10 }; P.clawSpread = 0.7;
  } else if (anim === 'spawn' || anim === 'teleport') {
    P.bx = 0; P.by = 8; P.rot = 0.025; P.crouch = 10;
    P.gH = { x: 132, y: -86 }; P.gRot = 0.28; P.gavelElbow = { x: 166, y: -80 };
    P.tH = { x: -140, y: -84 }; P.tRot = -0.74; P.triElbow = { x: -174, y: -70 };
    P.footF = { x: 58, y: 0 }; P.footB = { x: -62, y: 0 };
    P.eye = 'glow'; P.mouth = 'grin'; P.cape = 0.58; P.smoke = 1; P.aura = 1.35; P.halo = 0.7;
    P.core = 1.45; P.heartPulse = 1.15; P.gavelGlow = 0.9; P.triGlow = 0.9;
    P.lClaw = { x: -150, y: -30 }; P.rClaw = { x: 152, y: -34 }; P.tentAmp = 1.25;
  } else if (anim === 'dead') {
    P.eye = 'closed'; P.mouth = 'grin'; P.cape = 0.14; P.aura = 0.2; P.core = 0.35; P.gavelGlow = 0.1; P.triGlow = 0.1;
    P.gH = { x: 132, y: -64 }; P.gRot = 0.6; P.tH = { x: -140, y: -64 }; P.tRot = -0.9;
  }
  return P;
}

function raksasaLeg(ctx, hipX, hipY, footX, footY, front, s, alphaCrack) {
  // footY = bottom of the foot (0 on ground); massive obsidian temple-pillar leg with claws.
  const ax = footX - 2, ay = footY - 15;
  const kx = (hipX + ax) / 2 + (front ? 9 : -8);
  const ky = (hipY + ay) / 2 - 4;
  // thigh + shin
  inkLine(ctx, [[hipX, hipY], [kx, ky]], front ? RAK.obs : RAK.obsD, 46, 5.8);
  inkLine(ctx, [[kx, ky], [ax, ay]], front ? RAK.obs : RAK.obsD, 37, 5.8);
  oval(ctx, kx, ky, 23, 22, 0, front ? RAK.obs : RAK.obsD, 5.8);
  // thigh highlight
  if (front) {
    curve(ctx, (c) => { c.moveTo(hipX - 6, hipY - 4); c.quadraticCurveTo((hipX + kx) / 2 - 8, (hipY + ky) / 2 - 2, kx - 7, ky - 10); }, RAK.obsL, 5.4);
    curve(ctx, (c) => { c.moveTo(kx - 8, ky + 6); c.quadraticCurveTo((kx + ax) / 2 - 4, (ky + ay) / 2, ax - 5, ay - 8); }, RAK.obsL, 4.2);
  }
  // gold knee ring
  ctx.save();
  ctx.translate(kx, ky); ctx.rotate(Math.atan2(ay - ky, ax - kx) - Math.PI / 2);
  rr(ctx, -24, -7, 48, 14, 5, RAK.gold, 4.8);
  curve(ctx, (c) => { c.moveTo(-18, -2.6); c.lineTo(16, -2.6); }, RAK.goldL, 2.8);
  oval(ctx, 0, 0, 5.0, 5.0, 0, RAK.green, 3.0);
  oval(ctx, -1.2, -1.2, 1.4, 1.4, 0, RAK.greenHot, 0);
  ctx.restore();
  // golden cracks down thigh / shin
  if (front) {
    glowCrack(ctx, [[hipX + 2, hipY + 12], [kx - 8, ky - 28], [kx - 2, ky - 14], [kx - 12, ky + 2]], 4.2, alphaCrack);
    glowCrack(ctx, [[kx - 2, ky - 14], [kx + 8, ky - 6]], 2.8, alphaCrack);
    glowCrack(ctx, [[kx + 8, ky + 14], [kx + 4, ky + 26], [ax + 4, ay - 12], [ax - 2, ay - 2]], 3.8, alphaCrack);
    glowCrack(ctx, [[kx + 4, ky + 26], [kx + 14, ay - 2]], 2.6, alphaCrack);
  } else {
    glowCrack(ctx, [[kx + 4, ky + 18], [kx + 2, ky + 30], [ax + 6, ay - 10]], 3.6, alphaCrack * 0.8);
  }
  // gold anklet guard
  ctx.save();
  ctx.translate(ax + 1, footY - 20);
  rr(ctx, -21, -7, 42, 14, 5, RAK.gold, 4.8);
  curve(ctx, (c) => { c.moveTo(-15, -2.6); c.lineTo(13, -2.6); }, RAK.goldL, 2.6);
  oval(ctx, 1, 0, 4.6, 4.6, 0, RAK.green, 2.8);
  oval(ctx, -0.6, -1.4, 1.3, 1.3, 0, RAK.greenHot, 0);
  ctx.restore();
  // humongous clawed foot
  const foot = (c) => {
    c.moveTo(-24, -26);
    c.bezierCurveTo(-8, -30, 12, -28, 25, -19);
    c.bezierCurveTo(36, -12, 42, -5, 45, 0);
    c.lineTo(14, 0);
    c.lineTo(8, -4);
    c.lineTo(-14, -3);
    c.bezierCurveTo(-26, -6, -30, -16, -24, -26);
    c.closePath();
  };
  ctx.save();
  ctx.translate(footX, footY);
  ctx.beginPath(); foot(ctx); fp(ctx, front ? RAK.obs : RAK.obsD, 5.8);
  ctx.save(); ctx.beginPath(); foot(ctx); ctx.clip();
  oval(ctx, -6, -22, 24, 8, -0.1, RAK.obsL, 0);
  inkCurve(ctx, (c) => { c.moveTo(-20, -6); c.quadraticCurveTo(2, -10, 30, -6); }, RAK.obsD, 5.4, 0);
  glowCrack(ctx, [[-16, -22], [-8, -14], [-14, -6], [-4, -2]], 3.2, alphaCrack);
  glowCrack(ctx, [[14, -24], [20, -14], [14, -6]], 3.0, alphaCrack);
  ctx.restore();
  // three gold talons
  for (const [cx2, cy2, ang] of [[14, -3, 0.08], [28, -4, 0.02], [40, -1, -0.08]]) {
    ctx.save(); ctx.translate(cx2, cy2); ctx.rotate(ang);
    poly(ctx, [[-5, -6], [11, -2], [13, 2], [-4, 4]], RAK.gold, 3.6);
    poly(ctx, [[-2, -3.4], [8, -1], [9, 0.4], [-2, 1.2]], RAK.goldL, 0);
    ctx.restore();
  }
  ctx.restore();
}

function drawRaksasaLive(ctx, e, time) {
  const s = num(time, 0);
  const P = raksasaPose(e, time);
  const rage = !!e.rage || num(e.hpRatio, 1) < 0.35;
  const auraLv = clamp(num(e.aura, P.aura), 0, 1.6) + (P.anim === 'attack' || P.anim === 'windup' ? 0.15 : 0);
  const pulse = P.heartPulse + (rage ? 0.04 : 0) + 0.025 * Math.sin(s * 7.2);
  const bodyY = -100;

  // ================= 1. background aura / ink-gold flames / halo
  // ink + gold flames at the feet
  ctx.save();
  auraFlames(ctx, s, Math.min(1.4, 0.9 + auraLv * 0.4), { n: 11, spread: 132, height: 92, outer: '#150c1c', mid: '#3a1622', core: '#f0b62c', alpha: 0.64 });
  ctx.restore();
  // gold dust swirl arcs behind
  for (let i = 0; i < 3; i++) {
    const a0 = s * (0.7 + i * 0.25) + i * 2.0;
    ctx.save();
    ctx.translate(0, -150);
    ctx.rotate((i - 1) * 0.2);
    ctx.beginPath();
    ctx.ellipse(0, 0, 192 + i * 10, 84 + i * 6, 0, a0, a0 + 1.7);
    ctx.strokeStyle = 'rgba(255,214,90,0.34)'; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,246,200,0.6)'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.restore();
  }
  // halo sunburst for casts / roar / windup
  if (P.halo > 0.05) {
    ctx.save();
    const hx = P.bx, hy = -224;
    ctx.globalAlpha = Math.min(1, P.halo);
    for (let i = 0; i < 16; i++) {
      const a = -Math.PI * 1.12 + i * (Math.PI * 1.24 / 15) + Math.sin(s * 0.9) * 0.02;
      ctx.beginPath();
      ctx.moveTo(hx + Math.cos(a) * 64, hy + Math.sin(a) * 64);
      ctx.lineTo(hx + Math.cos(a - 0.032) * 336, hy + Math.sin(a - 0.032) * 336);
      ctx.lineTo(hx + Math.cos(a + 0.032) * 336, hy + Math.sin(a + 0.032) * 336);
      ctx.closePath();
      ctx.fillStyle = i % 3 === 0 ? 'rgba(157,255,60,0.12)' : (i % 2 ? 'rgba(255,200,60,0.16)' : 'rgba(255,120,40,0.12)');
      ctx.fill();
    }
    ctx.restore();
  }
  // gold dust (back layer)
  drawGoldDust(ctx, s, 0, 11, auraLv, rage);

  // spawn ink-gold smoke behind
  if (P.smoke) {
    ctx.save();
    ctx.translate(0, 4);
    smokePuffs(ctx, 3.6, 3.0);
    ctx.restore();
    ctx.save();
    for (const [sx, sy, sr, col] of [[-118, -18, 26, '#2a1534'], [116, -22, 24, '#2a1534'], [-84, -6, 16, '#3b1b26'], [86, -8, 18, '#3b1b26']]) {
      oval(ctx, sx, sy, sr, sr * 0.7, 0, col, 5.0);
    }
    ctx.restore();
  }

  // ---- tentacles of red tape / banknotes (behind legs & body)
  const tAmp = P.tentAmp * (1 + 0.15 * Math.sin(s * 1.8));
  const tentacles = [
    [-36, -96, -80, -104, -114, -86, -136, -48, -1, 0.3, 14, 3],
    [-48, -92, -88, -84, -122, -64, -150, -32, -1, 1.7, 12, 1],
    [-22, -94, -50, -78, -72, -52, -62, -32, 1, 2.9, 11, 0],
    [44, -96, 84, -102, 120, -84, 142, -44, 1, 0.9, 14, 1],
    [52, -92, 90, -82, 126, -60, 154, -28, 1, 2.3, 12, 3],
    [24, -94, 54, -76, 74, -50, 66, -30, -1, 3.6, 11, 0],
  ];
  for (const def of tentacles) drawRaksasaRedTape(ctx, s, def, { amp: tAmp });

  // ---- legs (root coords)
  raksasaLeg(ctx, -36 + P.bx * 0.4, -100 + P.by * 0.4 + P.crouch * 0.3 + P.bob * 0.25, P.footB.x, P.footB.y, false, s, 0.75 + 0.2 * Math.sin(s * 2.4));
  raksasaLeg(ctx, 34 + P.bx * 0.4, -100 + P.by * 0.4 + P.crouch * 0.3 + P.bob * 0.25, P.footF.x, P.footF.y, true, s, 0.9 + 0.1 * Math.sin(s * 2.4));

  // ================= 2. upper body
  ctx.save();
  ctx.translate(P.bx, bodyY + P.by + P.bob + P.crouch);
  ctx.rotate(P.rot);

  // ---- tattered red-white flag cape (behind everything)
  const cap = clamp(P.cape, 0, 1.4);
  const ca = 1 + cap * 0.28; // spread
  // left wing strips (pointing left/up — big tattered merah-putih banners)
  drawRaksasaFlagStrip(ctx, -76, -120, -2.18 - cap * 0.12, 138 * ca, 42, 0.4, s, { bill: 1, amp: 16 + cap * 3 });
  drawRaksasaFlagStrip(ctx, -80, -116, -2.5 - cap * 0.08, 152 * ca, 44, 1.5, s, { bill: 0, amp: 17 });
  drawRaksasaFlagStrip(ctx, -78, -110, -2.8 - cap * 0.03, 142 * ca, 42, 2.6, s, { bill: 1, amp: 16 });
  drawRaksasaFlagStrip(ctx, -66, -104, -3.08, 120 * ca, 38, 3.7, s, { bill: 0, amp: 15 });
  // right wing strips (behind gavel arm)
  drawRaksasaFlagStrip(ctx, 74, -120, -0.94 + cap * 0.12, 136 * ca, 42, 1.0, s, { bill: 0, amp: 16 });
  drawRaksasaFlagStrip(ctx, 78, -116, -0.62 + cap * 0.08, 148 * ca, 44, 2.2, s, { bill: 1, amp: 17 });
  drawRaksasaFlagStrip(ctx, 76, -110, -0.32 + cap * 0.03, 138 * ca, 42, 3.3, s, { bill: 0, amp: 16 + cap * 3 });
  drawRaksasaFlagStrip(ctx, 64, -104, -0.04, 116 * ca, 38, 4.4, s, { bill: 1, amp: 15 });

  // ---- lower clawed arms (behind torso)
  const lc = P.lClaw || { x: -152, y: -38 };
  const rc = P.rClaw || { x: 152, y: -40 };
  const lElb = P.lElbow || { x: -124, y: -64 };
  const rElb = P.rElbow || { x: 124, y: -66 };
  const lS = { x: -82, y: -64 }, rS = { x: 84, y: -66 };
  raksasaArm(ctx, [lS, lElb, { x: lc.x + 12, y: lc.y - 2 }], { bracer: true, bracerDist: 13, shade: RAK.obsD, crackAlpha: 0.8, seed: 2 });
  raksasaClawHand(ctx, lc.x, lc.y, 2.55, s, { spread: P.clawSpread, wave: Math.sin(s * 2.2) });
  raksasaArm(ctx, [rS, rElb, { x: rc.x - 12, y: rc.y - 2 }], { bracer: true, bracerDist: 13, shade: RAK.obs, crackAlpha: 0.9, seed: 3 });
  raksasaClawHand(ctx, rc.x, rc.y, 0.55, s, { spread: P.clawSpread, wave: Math.cos(s * 2.0) });

  // ---- far (left) upper arm + trisula, unless it should be in front
  const triS = { x: -94, y: -112 };
  const triE = P.triElbow || { x: -164, y: -86 };
  const gavS = { x: 94, y: -110 };
  const gavE = P.gavelElbow || { x: 160, y: -82 };
  const drawTriArm = () => {
    raksasaArm(ctx, [triS, triE, { x: P.tH.x - 2, y: P.tH.y + 4 }], { bracer: true, bracerDist: 15, shade: RAK.obsD, crackAlpha: 0.85, seed: 4 });
    ctx.save();
    ctx.translate(P.tH.x, P.tH.y);
    ctx.rotate(P.tRot);
    ctx.scale(1.15, 1.15);
    drawRaksasaTrisula(ctx, s + 0.8, { glow: P.triGlow, glint: P.glint });
    ctx.restore();
    raksasaHand(ctx, P.tH.x, P.tH.y, 16.5, P.tRot + Math.PI / 2, { grip: true });
  };
  const drawGavArm = () => {
    raksasaArm(ctx, [gavS, gavE, { x: P.gH.x - 2, y: P.gH.y - 2 }], { bracer: true, bracerDist: 16, shade: RAK.obs, crackAlpha: 0.92, seed: 5 });
    ctx.save();
    ctx.translate(P.gH.x, P.gH.y);
    ctx.rotate(P.gRot);
    ctx.scale(1.65, 1.65);
    drawGoldenGavel(ctx, s + 0.2, { glow: P.gavelGlow, glint: P.glint });
    ctx.restore();
    raksasaHand(ctx, P.gH.x, P.gH.y, 17.5, P.gRot - Math.PI / 2, { grip: true });
  };
  if (!P.tFront) drawTriArm();

  // ================= TORSO =================
  const torso = (c) => {
    c.moveTo(-50, 8);
    c.bezierCurveTo(-64, -14, -82, -36, -96, -64);
    c.bezierCurveTo(-112, -88, -118, -112, -104, -126);
    c.bezierCurveTo(-90, -138, -52, -136, -30, -128);
    c.lineTo(30, -128);
    c.bezierCurveTo(58, -138, 96, -138, 108, -126);
    c.bezierCurveTo(120, -110, 112, -84, 98, -60);
    c.bezierCurveTo(82, -34, 64, -12, 54, 8);
    c.bezierCurveTo(30, 16, -28, 16, -50, 8);
    c.closePath();
  };
  // core glow bleeding behind torso (drawn first)
  ctx.save();
  const gl = P.core;
  oval(ctx, 2, -94, 88 + gl * 9, 84 + gl * 8, 0, `rgba(255,170,40,${0.12 * gl})`, 0);
  oval(ctx, 2, -94, 68 + gl * 5, 66 + gl * 5, 0, `rgba(160,255,60,${0.12 * gl})`, 0);
  ctx.restore();

  ctx.beginPath(); torso(ctx); ctx.fillStyle = RAK.obs; ctx.fill();
  ctx.save(); ctx.beginPath(); torso(ctx); ctx.clip();
  // obsidian planes / shading
  oval(ctx, 58, -4, 86, 26, 0.08, RAK.obsD, 0);
  oval(ctx, -86, -70, 44, 62, 0.2, RAK.obsD, 0);
  poly(ctx, [[-100, -124], [-74, -132], [-58, -84], [-76, -66], [-96, -92]], RAK.obsL, 0);
  poly(ctx, [[62, -128], [96, -130], [104, -108], [86, -94], [66, -110]], '#3e3250', 0);
  poly(ctx, [[-30, 10], [46, 10], [40, 16], [-24, 16]], RAK.obsD, 0);
  // glowing golden cracks across torso
  const cA = 0.85 + 0.15 * Math.sin(s * 3.2) + (gl - 1) * 0.4;
  glowCrack(ctx, [[-96, -112], [-86, -98], [-92, -84], [-78, -70], [-84, -54]], 4.2, cA);
  glowCrack(ctx, [[-86, -98], [-74, -94], [-68, -82]], 3.0, cA);
  glowCrack(ctx, [[92, -110], [82, -98], [90, -84], [76, -70], [82, -52]], 4.2, cA);
  glowCrack(ctx, [[82, -98], [70, -94], [64, -82]], 3.0, cA);
  glowCrack(ctx, [[-46, -60], [-54, -44], [-42, -34], [-52, -18], [-40, -6]], 3.6, cA);
  glowCrack(ctx, [[50, -58], [58, -42], [46, -30], [56, -16], [44, -4]], 3.6, cA);
  glowCrack(ctx, [[-54, -44], [-66, -38]], 2.4, cA);
  glowCrack(ctx, [[58, -42], [68, -36]], 2.4, cA);
  // suit fabric lapel texture lines near shoulders
  curve(ctx, (c) => { c.moveTo(-104, -120); c.quadraticCurveTo(-86, -126, -66, -126); c.moveTo(104, -120); c.quadraticCurveTo(86, -126, 66, -126); }, RAK.obsHi, 3.2);
  ctx.restore();
  ctx.beginPath(); torso(ctx); fp(ctx, null, 5.8);

  // ---- pectoral bank-vault doors
  const drawVault = (vx, vy, rot, sg) => {
    ctx.save();
    ctx.translate(vx, vy); ctx.rotate(rot);
    // shadow + body
    rr(ctx, -17.5 + 2, -19.5 + 2.6, 37, 40, 6.5, RAK.goldSh, 5.0);
    rr(ctx, -17.5, -19.5, 37, 40, 6.5, RAK.ironL, 5.0);
    rr(ctx, -12.6, -14.6, 27.2, 30.2, 4.2, RAK.ironD, 3.0, RAK.goldD);
    // gold corner rivets
    for (const [rx, ry] of [[-13.4, -15], [13.4, -15], [-13.4, 15], [13.4, 15]]) {
      oval(ctx, rx, ry, 2.2, 2.2, 0, RAK.gold, 2.2);
    }
    // vault dial
    oval(ctx, 0, -2.6, 10.6, 10.6, 0, RAK.gold, 4.2);
    oval(ctx, 0, -2.6, 6.4, 6.4, 0, RAK.goldL, 2.6);
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      curve(ctx, (c) => { c.moveTo(Math.cos(a) * 7.4, -2.6 + Math.sin(a) * 7.4); c.lineTo(Math.cos(a) * 9.6, -2.6 + Math.sin(a) * 9.6); }, RAK.goldSh, 1.8);
    }
    oval(ctx, 0, -2.6, 2.2, 2.2, 0, RAK.goldSh, 1.6);
    poly(ctx, [[0, -2.6], [6.4, -7.4], [7.6, -5.6]], RAK.gold, 2.4);
    poly(ctx, [[0, -2.6], [-5.4, 2.6], [-6.8, 0.8]], RAK.gold, 2.4);
    // little bars / hm
    rr(ctx, -10, 11.4, 20, 3.6, 1.6, RAK.gold, 2.2);
    text(ctx, 'Rp', 0, 11.6, 3.6, RAK.goldSh, null, 0, { font: '"Arial Black", Impact, sans-serif' });
    curve(ctx, (c) => { c.moveTo(-13.4, -15.6); c.lineTo(-13.4, -6); }, RAK.ironHi, 2.6);
    ctx.restore();
  };
  drawVault(-83, -101, -0.13, -1);
  drawVault(86, -101, 0.13, 1);

  // ---- suit lapels (obsidian iron with gold piping) framing the cavity
  const lapL = (c) => { c.moveTo(-65, -132); c.lineTo(-43, -130); c.lineTo(-35, -110); c.lineTo(-44, -90); c.lineTo(-48, -72); c.lineTo(-62, -92); c.lineTo(-69, -114); c.closePath(); };
  ctx.beginPath(); lapL(ctx); fp(ctx, '#2c2538', 4.8);
  curve(ctx, (c) => { c.moveTo(-58, -126); c.lineTo(-40, -111); c.lineTo(-46, -86); c.lineTo(-50, -76); }, RAK.gold, 3.2);
  curve(ctx, (c) => { c.moveTo(-65, -122); c.lineTo(-62, -104); }, RAK.goldD, 2.2);
  const lapR = (c) => { c.moveTo(45, -130); c.lineTo(67, -132); c.lineTo(71, -114); c.lineTo(64, -92); c.lineTo(48, -72); c.lineTo(44, -90); c.lineTo(36, -110); c.closePath(); };
  ctx.beginPath(); lapR(ctx); fp(ctx, '#2c2538', 4.8);
  curve(ctx, (c) => { c.moveTo(60, -126); c.lineTo(42, -111); c.lineTo(48, -86); c.lineTo(52, -76); }, RAK.gold, 3.2);
  curve(ctx, (c) => { c.moveTo(66, -122); c.lineTo(63, -104); }, RAK.goldD, 2.2);
  for (const [rx, ry] of [[-53, -121], [53, -121], [-54, -85], [54, -85]]) { oval(ctx, rx, ry, 2.6, 2.6, 0, RAK.goldL, 2.4); }

  // ---- stacked ledger / vault abs
  const row = (y, w, h, off) => {
    ctx.save();
    ctx.translate(2 + off, y);
    rr(ctx, -w / 2 + 2, -h / 2 + 2.6, w, h, 5.2, RAK.obsD, 4.8);
    rr(ctx, -w / 2, -h / 2, w, h, 5.2, RAK.iron, 4.8);
    curve(ctx, (c) => { c.moveTo(-w / 2 + 6, -h / 2 + 3.4); c.lineTo(-w / 2 + 16, -h / 2 + 3.4); }, RAK.ironHi, 2.2);
    // gold clasp on left
    rr(ctx, -w / 2 + 3.6, -h / 2 + 2.4, 11.6, h - 4.8, 2.4, RAK.gold, 3.0);
    curve(ctx, (c) => { c.moveTo(-w / 2 + 6.2, -h / 2 + 4.4); c.lineTo(-w / 2 + 6.2, h / 2 - 4.4); }, RAK.goldL, 2.0);
    oval(ctx, -w / 2 + 9.4, 0, 2.2, 2.2, 0, RAK.goldSh, 0);
    // paper ledger block on right
    rr(ctx, -w / 2 + 18, -h / 2 + 2.2, w - 24.4, h - 4.4, 2.4, RAK.paper, 2.6);
    for (let i = -1; i <= 1; i++) curve(ctx, (c) => { c.moveTo(-w / 2 + 22, i * 3.6 + 0.2); c.lineTo(w / 2 - 17, i * 3.6 + 0.2); }, RAK.paperSh, 1.7);
    text(ctx, 'Rp', w / 2 - 12.4, 0.5, 7.2, '#8a5c10', null, 0, { font: '"Arial Black", Impact, sans-serif' });
    // page edge lines at right
    curve(ctx, (c) => { c.moveTo(w / 2 - 5.4, -h / 2 + 4.6); c.lineTo(w / 2 - 5.4, h / 2 - 4.6); }, RAK.paperSh, 1.6);
    ctx.restore();
  };
  row(-35.5, 68, 18.5, -2);
  row(-15, 62, 18.5, 1);

  // ---- waist belt with vault-dial buckle
  rr(ctx, -58, -3, 120, 19, 6.5, '#231b2d', 5.0);
  rr(ctx, -22, -6, 48, 25, 6.5, RAK.gold, 4.8);
  rr(ctx, -13, 0, 30, 13, 4, RAK.goldL, 3.0);
  oval(ctx, 2, 6.5, 7.4, 7.4, 0, RAK.gold, 3.4);
  oval(ctx, 2, 6.5, 3.0, 3.0, 0, RAK.goldSh, 2.0);
  for (const bx2 of [-44, -33, 34, 46]) { rr(ctx, bx2 - 3.4, 0.6, 6.8, 12.8, 2.4, RAK.gold, 2.8); oval(ctx, bx2, 7, 1.5, 1.5, 0, RAK.green, 0); }

  // ---- CHEST CAVITY: molten gold-green core (weak spot)
  ctx.save();
  ctx.translate(2, -94);
  // glow halos
  ctx.save();
  ctx.globalAlpha = Math.min(1, 0.26 * gl);
  oval(ctx, 0, 0, 74, 72, 0, RAK.molten, 0);
  ctx.globalAlpha = Math.min(1, 0.22 * gl);
  oval(ctx, 0, 0, 56, 56, 0, RAK.green, 0);
  ctx.restore();
  // jagged obsidian rim (shards)
  const rim = (c) => {
    const n = 12;
    for (let i = 0; i < n * 2; i++) {
      const a = -Math.PI / 2 + i * Math.PI / n + 0.08 * Math.sin(i * 2.1 + s * 1.2);
      const rad = i % 2 === 0 ? 48 + (i % 4 === 0 ? 4.5 : 0) : 37.5;
      const x = Math.cos(a) * rad, y = Math.sin(a) * rad * 0.98;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.closePath();
  };
  // rim drop shadow / gold edge
  ctx.save(); ctx.translate(-2, 2.4); ctx.beginPath(); rim(ctx); ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill(); ctx.restore();
  ctx.beginPath(); rim(ctx); fp(ctx, '#0d0912', 5.8);
  // inner gold rim
  for (let i = 0; i < 12; i++) {
    const a = -Math.PI / 2 + i * TAU / 12 + 0.2;
    oval(ctx, Math.cos(a) * 41, Math.sin(a) * 40, 2.6, 2.6, 0, RAK.gold, 2.0);
  }
  // molten layers
  const R = 34 + (pulse - 1) * 34;
  oval(ctx, 0, 0, R, R * 0.98, 0, '#ff7a16', 4.2);
  oval(ctx, 0, 0, R * 0.84, R * 0.84, 0, RAK.moltenY, 0);
  oval(ctx, 0, 0, R * 0.66, R * 0.66, 0, '#ffb83a', 0);
  // molten rays
  for (let i = 0; i < 10; i++) {
    const a = i * TAU / 10 + s * 0.35;
    poly(ctx, [[Math.cos(a - 0.17) * R * 0.64, Math.sin(a - 0.17) * R * 0.64], [Math.cos(a) * R * 0.94, Math.sin(a) * R * 0.94], [Math.cos(a + 0.17) * R * 0.64, Math.sin(a + 0.17) * R * 0.64]], i % 2 ? RAK.moltenHot : RAK.greenL, 0);
  }
  oval(ctx, 0, 0, R * 0.6, R * 0.6, 0, RAK.green, 0);
  oval(ctx, 0, 0, R * 0.44, R * 0.44, 0, RAK.greenL, 0);
  ctx.restore();
  // ---- corrupt heart (pulsing green-gold core)
  ctx.save();
  ctx.translate(2, -94);
  ctx.scale(pulse * 1.42, pulse * 1.42);
  const heart = (c) => {
    c.moveTo(0, 15.5);
    c.bezierCurveTo(-19, 4.4, -18.6, -11.4, -8.2, -11.6);
    c.bezierCurveTo(-2.8, -11.8, -0.6, -7.6, 0, -5.4);
    c.bezierCurveTo(0.6, -7.6, 2.8, -11.8, 8.2, -11.6);
    c.bezierCurveTo(18.6, -11.4, 19, 4.4, 0, 15.5);
    c.closePath();
  };
  ctx.beginPath(); heart(ctx); ctx.fillStyle = RAK.green; ctx.fill();
  ctx.save(); ctx.beginPath(); heart(ctx); ctx.clip();
  // facets
  poly(ctx, [[-12, -8], [-4, -10], [-2, 0], [-9, 6]], RAK.greenL, 0);
  poly(ctx, [[6, -10], [14, -6], [10, 4], [3, -1]], RAK.greenD, 0);
  poly(ctx, [[-6, 4], [0, 2], [4, 6], [0, 13]], '#7bea57', 0);
  poly(ctx, [[-16, 0], [-10, 2], [-12, 8]], RAK.greenD, 0);
  // golden corruption cracks across heart
  glowCrack(ctx, [[-9, -8], [-4, -4], [-7, 1], [-1, 5], [-3, 11]], 2.2, 0.95);
  glowCrack(ctx, [[8, -9], [5, -4], [9, 0], [4, 4], [6, 10]], 2.2, 0.95);
  glowCrack(ctx, [[0, -5], [0, 3], [-1, 9]], 1.8, 0.9);
  poly(ctx, [[-11, -8], [-5, -9.6], [-8, -4]], '#e6ffc0', 0);
  ctx.restore();
  ctx.beginPath(); heart(ctx); fp(ctx, null, 4.0);
  // tiny heart glints
  glintSmall(ctx, -12, -9, 4.2, '#f2ffd0');
  ctx.restore();
  // veins connecting core to molten ring
  for (const a of [-2.4, -0.6, 0.7, 2.3]) {
    const x1 = 2 + Math.cos(a) * 30, y1 = -94 + Math.sin(a) * 30;
    const x2 = 2 + Math.cos(a) * 43, y2 = -94 + Math.sin(a) * 43;
    glowCrack(ctx, [[x1, y1], [(x1 + x2) / 2 + 2, (y1 + y2) / 2 - 2], [x2, y2]], 2.8, 0.9);
  }

  // ================= HEAD =================
  ctx.save();
  ctx.translate(6, -151);
  ctx.rotate(P.headRot || 0);
  ctx.scale(1.2, 1.2);
  raksasaHead(ctx, s, P, pulse);
  ctx.restore();

  // ================= ARMS & WEAPONS (front) =================
  if (P.tFront) drawTriArm();
  drawGavArm();

  // ================= attack FX in body-local =================
  if (P.glint) {
    // charge rings around both weapons
    const ghx = P.gH.x + 90 * Math.sin(P.gRot * 2.4) * 0.6, ghy = P.gH.y - 90 * Math.cos(P.gRot * 2.2) * 0.8;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,190,60,0.9)'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(P.gH.x + 20, P.gH.y - 105, 58, s * 1.8, s * 1.8 + TAU * 0.68); ctx.stroke();
    ctx.strokeStyle = 'rgba(20,13,11,0.7)'; ctx.lineWidth = 12; ctx.setLineDash([16, 14]);
    ctx.beginPath(); ctx.arc(P.gH.x + 20, P.gH.y - 105, 70, -s * 1.3, -s * 1.3 + TAU * 0.58); ctx.stroke();
    ctx.strokeStyle = 'rgba(160,255,70,0.8)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(P.tH.x - 34, P.tH.y - 72, 56, s * 1.6 + 1, s * 1.6 + 1 + TAU * 0.66); ctx.stroke();
    ctx.restore();
    glint(ctx, P.gH.x + 8, P.gH.y - 150, 16, 0.25);
    glint(ctx, P.tH.x - 28, P.tH.y - 92, 12, 0.4 + Math.sin(s * 12) * 0.2);
  }

  if (P.slash > 0) {
    ctx.save();
    ctx.translate(118, -108);
    ctx.rotate(P.slashKind === 'slam' ? 0.9 : 0.24);
    const a0 = P.slashKind === 'slam' ? -0.8 : -1.8;
    const a1 = P.slashKind === 'slam' ? 1.05 : 0.72;
    ctx.beginPath();
    ctx.arc(0, 0, 168, a0, a1, false);
    ctx.arc(-16, -16, 138, a1, a0, true);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,249,224,0.9)'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 5.4; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,180,40,0.9)'; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(0, 0, 152, a0 + 0.1, a1 - 0.08); ctx.stroke();
    ctx.strokeStyle = 'rgba(160,255,80,0.8)'; ctx.lineWidth = 4.4; ctx.beginPath(); ctx.arc(0, 0, 162, a0 + 0.24, a1 - 0.2); ctx.stroke();
    ctx.restore();
  }
  if (P.stabFx) {
    const kx = P.tH.x, ky = P.tH.y;
    for (let i = 0; i < 4; i++) {
      const oy2 = (i - 1.5) * 16;
      ctx.beginPath();
      ctx.moveTo(kx + 30, ky + oy2);
      ctx.lineTo(kx + 170 - Math.abs(i - 1.5) * 10, ky + oy2 * 0.24 - 40 + Math.abs(i - 1.5) * 6);
      ctx.strokeStyle = INK; ctx.lineWidth = 13; ctx.lineCap = 'round'; ctx.stroke();
      ctx.strokeStyle = i % 2 ? '#fff3c4' : RAK.gold; ctx.lineWidth = 6; ctx.stroke();
    }
    star4(ctx, 202, -164, 24, 0.24, 0.3, '#fff7d4', 5.0);
    star4(ctx, 188, -186, 12, 0.26, 0.6, RAK.greenL, 3.6);
  }
  if (P.beamFx) {
    // core-laser from the chest cavity streaming right
    ctx.save();
    const by = -94;
    ctx.globalAlpha = 0.28; poly(ctx, [[18, by - 26], [370, by - 58], [370, by + 60], [18, by + 26]], RAK.molten, 0);
    ctx.globalAlpha = 0.5; poly(ctx, [[20, by - 18], [370, by - 36], [370, by + 40], [20, by + 18]], RAK.green, 0);
    ctx.globalAlpha = 0.95;
    poly(ctx, [[20, by - 11], [370, by - 24], [370, by + 25], [20, by + 11]], RAK.moltenY, 5.2);
    poly(ctx, [[20, by - 5.6], [370, by - 11], [370, by + 11], [20, by + 5.6]], RAK.greenHot, 0);
    ctx.globalAlpha = 1;
    for (let i = 0; i < 5; i++) {
      const rx = 68 + ((i * 72 + s * 190) % 290);
      oval(ctx, rx, by, 9, 28 + (i % 2) * 8, 0, null, 5.2, '#fffbe0');
      oval(ctx, rx, by, 9, 28 + (i % 2) * 8, 0, null, 2.2, RAK.green);
    }
    // crackling rays at the origin
    star(ctx, 24, by, 8, 42, 17, s * 1.5, RAK.greenL, 4.6);
    ctx.restore();
  }
  if (P.castFx || P.rainFx) {
    const isRain = P.rainFx;
    for (let i = 0; i < (isRain ? 12 : 9); i++) {
      const seed = i * 2.33 + 0.4;
      if (isRain) {
        const ph = ((s * 0.42 + i * 0.14) % 1);
        const rx = -176 + ((i * 67) % 350) + Math.sin(s * 2 + seed) * 12;
        const ry = -292 + ph * 230;
        if (i % 3 === 0) drawGoldShot(ctx, rx, ry, 1.5, 0.6 + Math.sin(s * 4 + seed) * 0.25, 26, true);
        else drawBill(ctx, rx, ry, 32, 17, Math.sin(s * 3 + seed) * 0.6, i % 2 ? 3 : 1, 3.2);
      } else {
        const a = s * 1.5 + i * TAU / 9;
        const rx = 150 + 22 * Math.sin(s * 1.6 + i), ry = 106 + 14 * Math.cos(s * 1.4 + i * 2);
        const px = Math.cos(a) * rx, py = -112 + Math.sin(a) * ry;
        if (i % 3 === 0) drawGoldShot(ctx, px, py, 1.2, a * 0.4, 20, false);
        else drawBill(ctx, px, py, 30, 16, a * 0.7, i % 2 ? 3 : 1, 3.0);
      }
    }
    // ground rune ring
    oval(ctx, 0, 108, 178, 30, 0, null, 9.0, INK);
    oval(ctx, 0, 108, 178, 30, 0, null, 4.4, RAK.gold);
    oval(ctx, 0, 108, 140, 22, 0, null, 3.2, RAK.green);
    for (let i = 0; i < 10; i++) {
      const a = i * TAU / 10 + s * 0.4;
      oval(ctx, Math.cos(a) * 160, 108 + Math.sin(a) * 26, 4.4, 3.8, a, RAK.goldL, 2.6);
    }
    // rising gold-green embers
    for (let i = 0; i < 12; i++) {
      const ph = ((s * 0.55 + i * 0.13) % 1);
      const ex = -150 + ((i * 53) % 300) + Math.sin(s * 2 + i) * 8;
      const ey = 100 - ph * 360;
      ctx.save(); ctx.globalAlpha = (1 - ph) * 0.9;
      oval(ctx, ex, ey, 3.4, 3.4, 0, i % 2 ? RAK.gold : RAK.green, 0);
      ctx.restore();
    }
  }

  ctx.restore(); // upper body transform

  // ================= 3. root-space foreground FX =================
  if (P.anim === 'attack') {
    if (P.impact) {
      bossGroundBurst(ctx, P.impact.x, P.impact.y, P.impact.r, ['#fff6d6', RAK.gold], 0.22);
      bossGroundBurst(ctx, P.impact.x - 16, P.impact.y - 10, P.impact.r * 0.5, [RAK.greenL, RAK.gold], 0.56);
      if (P.slashKind === 'slam') {
        shockRing(ctx, P.impact.x, -12, 64 + Math.sin(s * 9) * 6, 19, RAK.greenL, 5.4, 0.8);
        shockRing(ctx, P.impact.x, -12, 100 + Math.sin(s * 9 + 1) * 7, 28, RAK.gold, 4.2, 0.6);
        for (const [dx2, dy2, dx3, dy3] of [[-34, -5, -72, -15], [-20, -9, -46, -26], [26, -6, 62, -14], [46, -3, 86, -4], [-58, -3, -96, -4]]) {
          strokeLine(ctx, [[P.impact.x + dx2, dy2 + 2], [P.impact.x + (dx2 + dx3) / 2, (dy2 + dy3) / 2], [P.impact.x + dx3, dy3]], RAK.goldL, 4.2, 3.4);
        }
      }
      for (let i = 0; i < 5; i++) {
        const a = -2.5 + i * 0.58;
        drawBill(ctx, P.impact.x + Math.cos(a) * 78, P.impact.y + Math.sin(a) * 66, 30, 16, a, i % 2 ? 3 : 1, 3.0);
      }
    }
    if (P.shock) {
      shockRing(ctx, P.bx, -150, 150 + Math.sin(s * 9) * 9, 112 + Math.sin(s * 9) * 6, RAK.gold, 8.5, 0.85);
      shockRing(ctx, P.bx, -150, 208 + Math.sin(s * 9 + 1) * 11, 156 + Math.sin(s * 9 + 1) * 8, RAK.greenL, 6.0, 0.6);
      shockRing(ctx, P.bx, -150, 264 + Math.sin(s * 9 + 2) * 13, 198 + Math.sin(s * 9 + 2) * 9, '#7a4a8f', 4.6, 0.42);
      for (const [bx2, by2, br, bi] of [[-192, -208, -0.5, 3], [-214, -96, 0.25, 1], [196, -182, 0.4, 3], [218, -74, -0.2, 1], [-120, -292, 0.1, 1], [126, -286, -0.35, 1]]) {
        const wob = Math.sin(s * 4 + bx2) * 6;
        drawBill(ctx, bx2, by2 + wob, 34, 18, br + wob * 0.02, bi, 3.2);
      }
    }
  } else if (P.anim === 'hit') {
    actionBurst(ctx, -86, -196, 18, 0.5, '#fff3c4');
    strokeLine(ctx, [[-102, -238], [-118, -260]], '#fff3d6', 5.0, 4.2);
    strokeLine(ctx, [[-70, -262], [-82, -288]], '#fff3d6', 5.0, 4.2);
    strokeLine(ctx, [[-124, -204], [-146, -214]], '#fff3d6', 5.0, 4.2);
    drawBill(ctx, -128, -306, 34, 18, -0.5, 3, 3.2);
    drawBill(ctx, -82, -326, 32, 17, 0.35, 1, 3.2);
  } else if (P.stars) {
    // orbiting dizzy stars + loose coins around the horned crown
    dizzyStars(ctx, P.bx + 4, -338, 66, 16, s * 0.8, 4, 17);
    for (let i = 0; i < 4; i++) {
      const a = s * 1.3 + i * TAU / 4 + 0.5;
      oval(ctx, P.bx + Math.cos(a) * 92, -284 + Math.sin(a) * 26, 10, 8.6, a * 0.5, RAK.gold, 4.4);
      oval(ctx, P.bx + Math.cos(a) * 92, -284 + Math.sin(a) * 26, 3.6, 3.2, a * 0.5, RAK.goldD, 2.0);
    }
  } else if (P.anim === 'spawn' || P.anim === 'teleport') {
    oval(ctx, -114, 2, 24, 16, 0, '#e9e1d4', 6.0);
    oval(ctx, 106, 2, 22, 15, 0, '#e9e1d4', 6.0);
    oval(ctx, -84, -4, 14, 10, 0, '#3a2144', 4.6);
    oval(ctx, 86, -5, 13, 9, 0, '#3a2144', 4.6);
    // swirling ink ribbons at the base
    for (const sg of [-1, 1]) {
      inkCurve(ctx, (c) => { c.moveTo(sg * 74, -4); c.bezierCurveTo(sg * 126, 4, sg * 150, -4, sg * 170, -26 + Math.sin(s * 3 + sg) * 8); }, RAK.gold, 6.0, 4.8);
    }
  }

  // foreground gold dust & embers
  drawGoldDust(ctx, s, 1, 13, Math.max(0.7, auraLv), rage);
  if (rage) {
    for (let i = 0; i < 8; i++) {
      const ph = ((s * 0.45 + i * 0.13) % 1);
      const ex = -130 + i * 37 + Math.sin(s * 2 + i) * 9;
      const ey = -18 - ph * 310;
      ctx.save(); ctx.globalAlpha = (1 - ph) * 0.9;
      oval(ctx, ex, ey, 4, 4, 0, i % 2 ? RAK.gold : RAK.greenL, 0);
      ctx.restore();
    }
  }
}

function drawGoldDust(ctx, s, layer, count, level, rage) {
  // Deterministic swirling gold-dust / coin / sparkle particles around the colossus.
  ctx.save();
  for (let i = 0; i < count; i++) {
    const idx = i * 2 + layer;
    const seed = idx * 2.17 + 0.5;
    const orbitSpeed = 0.22 + (idx % 5) * 0.055;
    const a = seed * 1.7 + s * orbitSpeed * (idx % 2 ? 1 : -1);
    const rx = 118 + (idx * 37) % 118;
    const ry = 34 + (idx * 23) % 50;
    const cx = Math.sin(a) * rx;
    const cy = -142 + Math.cos(a * 1.13 + idx) * (150 + (idx % 4) * 28) + Math.sin(a) * ry;
    const tw = 0.55 + 0.45 * Math.sin(s * 3.1 + seed * 2.3);
    const alpha = clamp((0.35 + 0.55 * tw) * Math.min(1, 0.6 + level * 0.35), 0, 1);
    ctx.globalAlpha = alpha;
    const kind = idx % 5;
    if (kind === 0) {
      // four-point sparkle
      star4(ctx, cx, cy, 8.5 + (idx % 3) * 2.6, 0.24, s * 0.6 + seed, '#ffe58a', 0);
      star4(ctx, cx, cy, 4.6 + (idx % 2) * 1.2, 0.3, s * 0.6 + seed, '#fffbe6', 0);
    } else if (kind === 1) {
      // little gold coin
      oval(ctx, cx, cy, 5.6, 4.9, s * 1.6 + seed, RAK.gold, 2.4);
      oval(ctx, cx, cy, 2.2, 1.9, s * 1.6 + seed, RAK.goldD, 1.4);
      oval(ctx, cx - 1.4, cy - 1.2, 1.2, 0.8, -0.4, '#fffbe6', 0);
    } else if (kind === 2) {
      // green-gold mote
      oval(ctx, cx, cy, 3.6, 3.6, 0, rage ? RAK.greenL : RAK.goldL, 0);
      oval(ctx, cx, cy, 1.6, 1.6, 0, RAK.moltenHot, 0);
    } else if (kind === 3) {
      star4(ctx, cx, cy, 6.0 + (idx % 2) * 2.4, 0.3, -s * 0.5 + seed, RAK.goldL, 0);
    } else {
      // tiny drifting banknote glint
      oval(ctx, cx, cy, 2.8, 2.2, 0, '#fff0a8', 0);
    }
  }
  ctx.restore();
}

/* =========================================================================
   PORTRAIT — hex codex / bestiary bust icon
   ========================================================================= */

const PORTRAIT_INFO = {
  tikus: { zoom: 0.0092, fx: 7, fy: -40, bg: '#3b3a44', bg2: '#514c5c', accent: '#e62722' },
  penjarah: { zoom: 0.009, fx: 0, fy: -40, bg: '#3c4a20', bg2: '#5c6e2c', accent: '#f08a1c' },
  perisai: { zoom: 0.0076, fx: 18, fy: -45, bg: '#3a2c12', bg2: '#634b1c', accent: '#f0b42c' },
  preman: { zoom: 0.0055, fx: 8, fy: -80, bg: '#5c1116', bg2: '#8e1c21', accent: '#f0b42c' },
  taipan: { zoom: 0.0051, fx: 8, fy: -82, bg: '#0f3a2c', bg2: '#175742', accent: '#ffd24a' },
  koruptor: { zoom: 0.0041, fx: 0, fy: -92, bg: '#211426', bg2: '#3b1d36', accent: '#ffcf3a' },
  raksasa: { zoom: 0.0029, fx: 4, fy: -214, bg: '#102016', bg2: '#23331a', accent: '#b9ff3c' },
};

export function drawEnemyPortrait(ctx, kind, x, y, size, time) {
  if (!ctx) return;
  const k = HEIGHTS[kind] ? kind : 'tikus';
  const info = PORTRAIT_INFO[k] || PORTRAIT_INFO.tikus;
  const t = num(time, 0);
  const R = size * 0.5;
  ctx.save();
  ctx.translate(x, y);

  // hex outline shape (pointy top)
  const hexPath = (rad) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 3;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  // drop shadow + outer frame
  hexPath(R * 1.02);
  fp(ctx, INK, 0);
  // background clipped to hex
  ctx.save();
  hexPath(R * 0.9);
  ctx.clip();
  ctx.fillStyle = info.bg;
  ctx.fillRect(-R, -R, size, size);
  // sunburst
  const spin = t * 0.18;
  for (let i = 0; i < 12; i++) {
    const a0 = spin + i * TAU / 12;
    const a1 = a0 + TAU / 24;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a0) * size, Math.sin(a0) * size);
    ctx.lineTo(Math.cos(a1) * size, Math.sin(a1) * size);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? info.bg2 : 'rgba(255,255,255,0.045)';
    ctx.fill();
  }
  // halo disc behind bust
  oval(ctx, 0, R * 0.16, R * 0.7, R * 0.7, 0, 'rgba(0,0,0,0.22)', 0);
  oval(ctx, 0, R * 0.1, R * 0.58, R * 0.58, 0, 'rgba(255,255,255,0.08)', 0);

  // enemy bust
  const sc = info.zoom * size;
  ctx.save();
  ctx.translate(-info.fx * sc, -info.fy * sc - R * 0.06);
  ctx.scale(sc, sc);
  drawEnemy(ctx, { kind: k, variant: 0, phase: 1, anim: 'idle', animT: 0, aura: 0.55, rage: false, hpRatio: 1 }, t);
  ctx.restore();

  // bottom vignette strip for grounding
  const vg = ctx.createLinearGradient(0, R * 0.25, 0, R);
  vg.addColorStop(0, 'rgba(8,5,8,0)');
  vg.addColorStop(1, 'rgba(8,5,8,0.72)');
  ctx.fillStyle = vg;
  ctx.fillRect(-R, R * 0.25, size, R);

  // top-left diagonal shine
  ctx.beginPath();
  ctx.moveTo(-R, -R * 0.45);
  ctx.lineTo(-R * 0.45, -R);
  ctx.lineTo(-R * 0.15, -R);
  ctx.lineTo(-R, -R * 0.15);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fill();
  ctx.restore();

  // inner accent line
  hexPath(R * 0.84);
  ctx.strokeStyle = info.accent;
  ctx.lineWidth = Math.max(2, size * 0.028);
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.9;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // thick ink border
  hexPath(R * 0.94);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(3.2, size * 0.07);
  ctx.lineJoin = 'round';
  ctx.stroke();
  // rim light
  hexPath(R * 0.9);
  ctx.strokeStyle = 'rgba(255,244,214,0.22)';
  ctx.lineWidth = Math.max(1.2, size * 0.014);
  ctx.stroke();

  // corner accent studs
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 3;
    const px = Math.cos(a) * R * 0.94;
    const py = Math.sin(a) * R * 0.94;
    oval(ctx, px, py, size * 0.026, size * 0.026, 0, info.accent, Math.max(1.5, size * 0.014));
  }

  ctx.restore();
}
