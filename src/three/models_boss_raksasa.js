// SATRIA AMUK 3D — RAKSASA KORUPSI ("Bapak Segala Anggaran")
// Phase-2 colossal final boss: obsidian demon-god of stolen public funds.
// Convention: legacy data px units, Y up, feet at y=0, forward = +Z.
// Public API: createRaksasa3D() -> { group, height: 320, coreHeight: 190, update(e, time, dt), dispose() }
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  TAU, clamp, lerp, easeOutCubic, easeInOut, damp, mulberry32,
  toonMat, basicMat, addOutline, canvasTexture, glowTexture, glowSprite, blobShadow,
} from './kit.js';

const PI = Math.PI;
const INK = 0x0e0908;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ===========================================================================
// Procedural canvas textures (only ever called from createRaksasa3D, never at import time)
// ===========================================================================
function jagPath(rng, x, y, ang, n, step, jitter) {
  const pts = [[x, y]];
  let a = ang, px = x, py = y;
  for (let i = 0; i < n; i++) {
    a += (rng() - 0.5) * jitter;
    const s = step * (0.72 + rng() * 0.56);
    px += Math.cos(a) * s; py += Math.sin(a) * s;
    pts.push([px, py]);
  }
  return pts;
}

function strokeMolten(ctx, pts, baseW) {
  const layers = [
    [baseW * 1.0, 'rgba(255,110,25,0.20)'],
    [baseW * 0.58, '#ff7b2e'],
    [baseW * 0.34, '#ffd24a'],
    [baseW * 0.14, '#fff4c6'],
  ];
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [lw, col] of layers) {
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, lw);
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  }
}

function paintCrack(ctx, w, h, seed) {
  const rng = mulberry32(seed);
  ctx.clearRect(0, 0, w, h);
  const n = 3;
  for (let k = 0; k < n; k++) {
    const sx = w * (0.16 + rng() * 0.68), sy = h * (0.03 + rng() * 0.12);
    const ang = PI * 0.5 + (rng() - 0.5) * 1.15;
    const main = jagPath(rng, sx, sy, ang, 5 + (rng() * 3 | 0), w * 0.135, 1.15);
    strokeMolten(ctx, main, w * 0.058);
    const nb = 1 + (rng() * 2 | 0);
    for (let b = 0; b < nb; b++) {
      const pi = 1 + (rng() * (main.length - 2) | 0);
      const [bx, by] = main[pi];
      const ba = ang + (rng() < 0.5 ? -1 : 1) * (0.65 + rng() * 0.55);
      const br = jagPath(rng, bx, by, ba, 2 + (rng() * 2 | 0), w * 0.085, 0.9);
      strokeMolten(ctx, br, w * 0.036);
    }
  }
}

function paintCoin(ctx, w, h) {
  const c = w / 2;
  ctx.clearRect(0, 0, w, h);
  const g = ctx.createRadialGradient(c - 14, c - 18, 4, c, c, w * 0.66);
  g.addColorStop(0, '#fff0a6'); g.addColorStop(0.35, '#ffd24a'); g.addColorStop(0.75, '#f6b93b'); g.addColorStop(1, '#b97c1c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // rim rings
  ctx.strokeStyle = '#7c500c'; ctx.lineWidth = w * 0.075; ctx.beginPath(); ctx.arc(c, c, w * 0.43, 0, TAU); ctx.stroke();
  ctx.strokeStyle = '#ffe58a'; ctx.lineWidth = w * 0.032; ctx.beginPath(); ctx.arc(c, c, w * 0.365, 0, TAU); ctx.stroke();
  ctx.strokeStyle = '#9a6414'; ctx.lineWidth = w * 0.02; ctx.beginPath(); ctx.arc(c, c, w * 0.3, 0, TAU); ctx.stroke();
  // coin studs around
  ctx.fillStyle = '#8a5a10';
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU;
    ctx.beginPath(); ctx.arc(c + Math.cos(a) * w * 0.405, c + Math.sin(a) * w * 0.405, w * 0.02, 0, TAU); ctx.fill();
  }
  // square hole (wayang coin / cash coin motif)
  ctx.save(); ctx.translate(c, c); ctx.rotate(PI / 4);
  ctx.fillStyle = '#2c1a07'; ctx.fillRect(-w * 0.116, -w * 0.116, w * 0.232, w * 0.232);
  ctx.strokeStyle = '#fff0a6'; ctx.lineWidth = w * 0.026; ctx.strokeRect(-w * 0.135, -w * 0.135, w * 0.27, w * 0.27);
  ctx.restore();
}

function paintBill(ctx, w, h, variant) {
  const bgs = ['#f2e4b8', '#e9c1b9', '#cfe0b0'];
  const ink = ['#5c3a10', '#6b1a1a', '#234a22'];
  const bg = bgs[variant % 3], ic = ink[variant % 3];
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  // subtle guilloche bands
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
  for (let i = -h; i < w; i += 12) { ctx.beginPath(); ctx.moveTo(i, h); ctx.lineTo(i + h, 0); ctx.stroke(); }
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, 'rgba(255,255,255,0.28)'); grad.addColorStop(0.5, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#140d0b'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, w - 6, h - 6);
  ctx.strokeStyle = ic; ctx.lineWidth = 2.5; ctx.strokeRect(9, 9, w - 18, h - 18);
  // corner denominations
  ctx.fillStyle = ic; ctx.font = '900 17px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillText('Rp', 14, 13);
  ctx.textAlign = 'right'; ctx.fillText('Rp', w - 14, 13);
  ctx.textBaseline = 'bottom'; ctx.fillText('100', w - 14, h - 13);
  ctx.textAlign = 'left'; ctx.fillText('100', 14, h - 13);
  // oval emblem (generic gunungan / coin, not a person)
  ctx.save(); ctx.translate(w * 0.25, h * 0.52);
  ctx.fillStyle = 'rgba(255,250,230,0.55)'; ctx.beginPath(); ctx.ellipse(0, 0, w * 0.095, h * 0.27, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = ic; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = ic; ctx.beginPath();
  ctx.moveTo(0, -h * 0.19); ctx.quadraticCurveTo(w * 0.065, -h * 0.03, w * 0.04, h * 0.12);
  ctx.lineTo(0, h * 0.19); ctx.lineTo(-w * 0.04, h * 0.12); ctx.quadraticCurveTo(-w * 0.065, -h * 0.03, 0, -h * 0.19); ctx.fill();
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(0, 0, w * 0.018, 0, TAU); ctx.fill();
  ctx.restore();
  // big denomination
  ctx.fillStyle = ic; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 37px Georgia, serif';
  const big = variant === 0 ? '1M' : variant === 1 ? '500JT' : '∞';
  ctx.fillText(big, w * 0.66, h * 0.45);
  ctx.font = '700 11px Arial, sans-serif';
  ctx.fillText('ANGGARAN NEGARA', w * 0.66, h * 0.74);
  // serial
  ctx.font = '700 8px monospace'; ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(20,13,11,0.65)';
  ctx.fillText(variant === 2 ? 'SA-000-∞' : 'SA-404-00' + variant, w - 16, h - 30);
}

function paintFlag(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
  // tattered flag silhouette, top anchored; torn bottom points
  const shape = () => {
    ctx.beginPath();
    ctx.moveTo(6, 4); ctx.lineTo(w - 6, 4);
    ctx.lineTo(w - 4, 70); ctx.lineTo(w - 10, 128); ctx.lineTo(w - 3, 188);
    ctx.lineTo(w - 14, 232); ctx.lineTo(w - 34, 204); ctx.lineTo(w - 46, 250);
    ctx.lineTo(w - 66, 214); ctx.lineTo(w - 82, 240); ctx.lineTo(w - 96, 202);
    ctx.lineTo(w - 108, 226); ctx.lineTo(w - 118, 182); ctx.lineTo(w - 124, 92);
    ctx.lineTo(w - 110, 34); ctx.lineTo(w - 88, 4);
    ctx.closePath();
  };
  // crimson top / paper bottom
  ctx.save(); shape(); ctx.clip();
  ctx.fillStyle = '#f2e7d0'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#a5231c'; ctx.fillRect(0, 0, w, h * 0.54);
  // shading folds
  const folds = [[0.18, 'rgba(0,0,0,0.2)'], [0.34, 'rgba(255,255,255,0.15)'], [0.52, 'rgba(0,0,0,0.2)'], [0.72, 'rgba(255,255,255,0.13)'], [0.88, 'rgba(0,0,0,0.24)']];
  for (const [fx, col] of folds) {
    ctx.strokeStyle = col; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(w * fx, 0);
    ctx.bezierCurveTo(w * (fx - 0.06), h * 0.35, w * (fx + 0.07), h * 0.62, w * (fx - 0.02), h); ctx.stroke();
  }
  // gold split line
  ctx.strokeStyle = '#f6b93b'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(0, h * 0.54);
  ctx.bezierCurveTo(w * 0.3, h * 0.52, w * 0.65, h * 0.57, w, h * 0.54); ctx.stroke();
  // banknote emblem on the white field
  ctx.save(); ctx.translate(w * 0.52, h * 0.7); ctx.rotate(-0.08);
  ctx.fillStyle = 'rgba(246,185,59,0.92)'; ctx.fillRect(-22, -11, 44, 22);
  ctx.strokeStyle = '#7c500c'; ctx.lineWidth = 2.5; ctx.strokeRect(-22, -11, 44, 22);
  ctx.fillStyle = '#5c3a10'; ctx.font = '900 15px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('Rp', 0, 1);
  ctx.restore();
  // torn holes
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath(); ctx.moveTo(w * 0.62, h * 0.84); ctx.lineTo(w * 0.71, h * 0.8); ctx.lineTo(w * 0.69, h * 0.9); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w * 0.3, h * 0.6); ctx.lineTo(w * 0.37, h * 0.585); ctx.lineTo(w * 0.35, h * 0.65); ctx.closePath(); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
  // ink border
  ctx.strokeStyle = '#140d0b'; ctx.lineWidth = 6; ctx.lineJoin = 'round';
  shape(); ctx.stroke();
}

function paintMouth(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#150a0f'; ctx.fillRect(0, 0, w, h);
  // furnace glow from throat
  let g = ctx.createRadialGradient(w * 0.5, h * 0.92, 4, w * 0.5, h * 0.8, w * 0.56);
  g.addColorStop(0, '#fff5bf'); g.addColorStop(0.16, '#ffd24a'); g.addColorStop(0.38, '#ff7b2e');
  g.addColorStop(0.62, 'rgba(176,42,16,0.9)'); g.addColorStop(0.85, 'rgba(52,12,14,0.7)'); g.addColorStop(1, 'rgba(15,7,10,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // toxic-green heart-throat glint
  g = ctx.createRadialGradient(w * 0.5, h * 0.82, 2, w * 0.5, h * 0.82, w * 0.2);
  g.addColorStop(0, 'rgba(215,255,92,0.95)'); g.addColorStop(0.45, 'rgba(185,255,60,0.5)'); g.addColorStop(1, 'rgba(185,255,60,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // upper teeth
  const tooth = (x0, x1, yBase, yTip, fill) => {
    ctx.beginPath(); ctx.moveTo(x0, yBase); ctx.lineTo(x1, yBase); ctx.lineTo((x0 + x1) / 2 + (x1 - x0) * 0.08, yTip); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = 'rgba(255,170,70,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  };
  const up = [[10, 44, 46, 58], [42, 74, 38, 44], [72, 104, 36, 36], [102, 128, 34, 31], [126, 156, 36, 36], [154, 186, 38, 44], [184, 216, 46, 58], [214, 246, 58, 66]];
  for (const [a, b, yb, yt] of up) tooth(a, b, -2, yt, '#170e15');
  // lower teeth
  const lo = [[22, 56, 40], [56, 88, 32], [88, 118, 28], [118, 142, 27], [142, 168, 28], [168, 198, 32], [198, 236, 40]];
  for (const [a, b, ht] of lo) tooth(a, b, h + 2, h - ht, '#1c1117');
  // embers
  ctx.fillStyle = 'rgba(255,220,120,0.85)';
  for (let i = 0; i < 12; i++) {
    const x = 26 + (i * 53) % 208, y = 86 + (i * 37) % 44;
    ctx.beginPath(); ctx.arc(x, y, 1.6 + (i % 3) * 0.7, 0, TAU); ctx.fill();
  }
}

function paintLedger(ctx, w, h) {
  ctx.fillStyle = '#1a0b0e'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#f6b93b'; ctx.lineWidth = 6; ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.strokeStyle = '#8d5c14'; ctx.lineWidth = 2; ctx.strokeRect(11, 11, w - 22, h - 22);
  ctx.fillStyle = '#3a1014'; ctx.fillRect(12, 12, w - 24, 34);
  ctx.fillStyle = '#ffd24a'; ctx.font = '900 21px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('BUKU ANGGARAN', w / 2, 30);
  const rows = [['DANA PUBLIK', 'Rp 0'], ['BANTUAN SOSIAL', 'Rp 0'], ['PROYEK FIKTIF', 'Rp 999 T'], ['KANTONG PRIBADI', 'Rp ∞']];
  ctx.font = '700 13px Arial, sans-serif';
  for (let i = 0; i < rows.length; i++) {
    const y = 62 + i * 23;
    ctx.fillStyle = i === rows.length - 1 ? '#ffd24a' : '#f1e4c8';
    ctx.textAlign = 'left'; ctx.fillText(rows[i][0], 24, y);
    ctx.textAlign = 'right'; ctx.fillStyle = i === rows.length - 1 ? '#d7ff5c' : '#ffd24a'; ctx.fillText(rows[i][1], w - 24, y);
    ctx.strokeStyle = 'rgba(246,185,59,0.28)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(22, y + 11); ctx.lineTo(w - 22, y + 11); ctx.stroke();
  }
  // red stamp
  ctx.save(); ctx.translate(w * 0.68, h * 0.53); ctx.rotate(-0.16);
  ctx.globalAlpha = 0.88; ctx.strokeStyle = '#e23c2c'; ctx.lineWidth = 4; ctx.strokeRect(-84, -17, 168, 34);
  ctx.fillStyle = '#ff5a40'; ctx.font = '900 25px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('DIKORUPSI', 0, 2);
  ctx.restore();
}

function paintTape(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, '#5b0d0d'); g.addColorStop(0.2, '#b5251d'); g.addColorStop(0.45, '#d13a2b'); g.addColorStop(0.6, '#a01f1a'); g.addColorStop(0.86, '#c93327'); g.addColorStop(1, '#550c0c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#1c0708'; ctx.fillRect(0, 0, 7, h); ctx.fillRect(w - 7, 0, 7, h);
  ctx.strokeStyle = '#2a0909'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(7.5, 0); ctx.lineTo(7.5, h); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w - 7.5, 0); ctx.lineTo(w - 7.5, h); ctx.stroke();
  // ledger dashes
  const segs = 11;
  ctx.fillStyle = '#f4ead2';
  for (let i = 0; i < segs; i++) {
    const y = 14 + i * (h - 20) / segs;
    const bh = (h / segs) * 0.42;
    ctx.globalAlpha = 0.92; ctx.fillRect(w * 0.27, y, w * 0.46, bh);
    ctx.fillStyle = '#d9b25e'; ctx.fillRect(w * 0.32, y + bh * 0.4, w * 0.36, Math.max(2, bh * 0.2));
    ctx.fillStyle = '#f4ead2';
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffcf58'; ctx.fillRect(w * 0.16, 0, 3, h); ctx.fillRect(w * 0.82, 0, 3, h);
}

function paintHalo(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
  const c = w / 2;
  ctx.save(); ctx.translate(c, c); ctx.globalCompositeOperation = 'lighter';
  // soft center aura
  let g = ctx.createRadialGradient(0, 0, 10, 0, 0, c);
  g.addColorStop(0, 'rgba(255,240,180,0.38)'); g.addColorStop(0.35, 'rgba(255,200,80,0.16)');
  g.addColorStop(0.7, 'rgba(215,255,92,0.07)'); g.addColorStop(1, 'rgba(255,200,80,0)');
  ctx.fillStyle = g; ctx.fillRect(-c, -c, w, h);
  // rays
  const rays = 28;
  for (let i = 0; i < rays; i++) {
    const a = i / rays * TAU + 0.05;
    const long = i % 2 === 0;
    const r0 = c * 0.28, r1 = c * (long ? 0.94 : 0.75);
    const spread = long ? 0.04 : 0.028;
    const rg = ctx.createLinearGradient(Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(a) * r1, Math.sin(a) * r1);
    rg.addColorStop(0, 'rgba(255,225,130,0.0)'); rg.addColorStop(0.35, 'rgba(255,220,120,0.55)'); rg.addColorStop(1, 'rgba(255,245,200,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a - spread * 0.4) * r0, Math.sin(a - spread * 0.4) * r0);
    ctx.lineTo(Math.cos(a - spread) * r1, Math.sin(a - spread) * r1);
    ctx.lineTo(Math.cos(a + spread) * r1, Math.sin(a + spread) * r1);
    ctx.lineTo(Math.cos(a + spread * 0.4) * r0, Math.sin(a + spread * 0.4) * r0);
    ctx.closePath(); ctx.fill();
  }
  // rings
  ctx.strokeStyle = 'rgba(255,215,110,0.85)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(0, 0, c * 0.72, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(215,255,120,0.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, c * 0.78, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,215,110,0.55)'; ctx.lineWidth = 3;
  for (let i = 0; i < 36; i++) {
    const a = i / 36 * TAU;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * c * 0.82, Math.sin(a) * c * 0.82);
    ctx.lineTo(Math.cos(a) * c * (i % 3 === 0 ? 0.9 : 0.86), Math.sin(a) * c * (i % 3 === 0 ? 0.9 : 0.86)); ctx.stroke();
  }
  ctx.restore();
}

function paintRune(ctx, w, h, kind) {
  ctx.clearRect(0, 0, w, h);
  const c = w / 2;
  ctx.save(); ctx.translate(c, c); ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff'; ctx.lineCap = 'round';
  const ring = (r, lw) => { ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); };
  if (kind === 'core') {
    ring(116, 5); ring(104, 2); ring(86, 3.5);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU;
      ctx.save(); ctx.rotate(a);
      ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(86, 0); ctx.lineTo(74, 0); ctx.stroke();
      if (i % 2 === 0) { ctx.fillRect(108, -3, 12, 6); }
      ctx.restore();
    }
    for (let i = 0; i < 4; i++) {
      ctx.save(); ctx.rotate(i / 4 * TAU + PI / 4);
      ctx.beginPath(); ctx.moveTo(0, -128); ctx.lineTo(7, -117); ctx.lineTo(0, -106); ctx.lineTo(-7, -117); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 68, 0.4, 2.3); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 68, 3.5, 5.4); ctx.stroke();
  } else if (kind === 'shock') {
    // radial shatter lines + broken rings
    const rng = mulberry32(0x5A0C);
    ctx.lineCap = 'round';
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * TAU + (rng() - 0.5) * 0.22;
      const pts = jagPath(rng, Math.cos(a) * 34, Math.sin(a) * 34, a, 6, 28, 0.45);
      ctx.lineWidth = 7; ctx.globalAlpha = 0.95;
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
      if (k % 2 === 0) {
        const mid = pts[3];
        const b = jagPath(rng, mid[0], mid[1], a + (k % 4 < 2 ? 0.8 : -0.8), 2, 24, 0.5);
        ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(b[0][0], b[0][1]); ctx.lineTo(b[1][0], b[1][1]); ctx.lineTo(b[2][0], b[2][1]); ctx.stroke();
      }
    }
    ctx.globalAlpha = 0.8; ring(138, 8); ring(158, 3);
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * TAU; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * 164, Math.sin(a) * 164); ctx.lineTo(Math.cos(a) * 182, Math.sin(a) * 182); ctx.stroke();
    }
  } else {
    // summoning / corruption circle
    ring(236, 6); ring(227, 2.5); ring(196, 4); ring(190, 1.5); ring(128, 4); ring(118, 2);
    for (let i = 0; i < 48; i++) {
      const a = i / 48 * TAU;
      ctx.lineWidth = i % 4 === 0 ? 5 : 2.5;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * 198, Math.sin(a) * 198); ctx.lineTo(Math.cos(a) * (i % 4 === 0 ? 222 : 212), Math.sin(a) * (i % 4 === 0 ? 222 : 212)); ctx.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU + 0.12; const x = Math.cos(a) * 160, y = Math.sin(a) * 160;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a + PI / 2);
      ctx.lineWidth = 4; ctx.strokeRect(-11, -15, 22, 30);
      ctx.fillRect(-4, -5, 8, 4); ctx.fillRect(-4, 3, 8, 4);
      ctx.restore();
    }
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU + 0.2; const x = Math.cos(a) * 92, y = Math.sin(a) * 92;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a + PI / 2);
      ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(15, 0); ctx.lineTo(0, 24); ctx.lineTo(-15, 0); ctx.closePath(); ctx.lineWidth = 4; ctx.stroke();
      ctx.restore();
    }
    // inner 8-point star
    ctx.lineWidth = 3.5;
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * TAU + PI / 8;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * 56, Math.sin(a) * 56); ctx.lineTo(Math.cos(a + PI) * 56, Math.sin(a + PI) * 56); ctx.stroke();
    }
    ring(52, 4);
  }
  ctx.restore();
}

function paintFlame(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
  const tongue = (cx, base, tipY, halfW, cIn, cMid, cOut) => {
    const g = ctx.createLinearGradient(0, base, 0, tipY);
    g.addColorStop(0, cIn); g.addColorStop(0.45, cMid); g.addColorStop(1, cOut);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx, base);
    ctx.bezierCurveTo(cx - halfW * 1.25, base - 26, cx - halfW * 0.9, base - 68, cx - halfW * 0.22, base - 104);
    ctx.bezierCurveTo(cx - halfW * 0.1, base - 128, cx + halfW * 0.12, tipY + 22, cx + halfW * 0.1, tipY);
    ctx.bezierCurveTo(cx + halfW * 0.5, tipY + 52, cx + halfW * 0.95, base - 72, cx + halfW * 0.82, base - 34);
    ctx.bezierCurveTo(cx + halfW * 0.85, base - 14, cx + halfW * 0.4, base, cx, base);
    ctx.closePath(); ctx.fill();
  };
  ctx.globalCompositeOperation = 'lighter';
  tongue(w * 0.5, h * 0.98, h * 0.06, w * 0.36, 'rgba(255,110,20,0.8)', 'rgba(255,80,18,0.72)', 'rgba(180,25,10,0)');
  tongue(w * 0.5, h * 0.98, h * 0.24, w * 0.25, 'rgba(255,225,110,0.95)', 'rgba(255,150,36,0.9)', 'rgba(255,90,20,0)');
  tongue(w * 0.5, h * 0.99, h * 0.52, w * 0.13, 'rgba(255,255,230,1)', 'rgba(255,225,110,0.95)', 'rgba(255,160,40,0)');
  // side licks
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(w * 0.5 + s * w * 0.2, h * 0.96); ctx.rotate(s * 0.34);
    tongue(0, 0, -h * 0.34, w * 0.15, 'rgba(255,200,80,0.85)', 'rgba(255,120,30,0.75)', 'rgba(200,40,10,0)');
    ctx.restore();
  }
}

// ===========================================================================
// Factory
// ===========================================================================
export function createRaksasa3D() {
  const group = new THREE.Group();
  group.name = 'RaksasaKorupsi';
  const ownTextures = [];
  const T = (w, h, draw) => { const t = canvasTexture(w, h, draw); ownTextures.push(t); return t; };

  // ----- textures -----
  const crackTexA = T(256, 256, (c, w, h) => paintCrack(c, w, h, 0x0C0A11));
  const crackTexB = T(256, 256, (c, w, h) => paintCrack(c, w, h, 0x51D3E7));
  const crackTexC = T(256, 256, (c, w, h) => paintCrack(c, w, h, 0x9B02F1));
  const coinTex = T(128, 128, paintCoin);
  const billTex0 = T(180, 90, (c, w, h) => paintBill(c, w, h, 0));
  const billTex1 = T(180, 90, (c, w, h) => paintBill(c, w, h, 1));
  const billTex2 = T(180, 90, (c, w, h) => paintBill(c, w, h, 2));
  const flagTex = T(128, 256, paintFlag);
  const mouthTex = T(256, 150, paintMouth);
  const ledgerTex = T(256, 160, paintLedger);
  const tapeTex = T(96, 512, paintTape);
  const haloTex = T(512, 512, paintHalo);
  const runeTex = T(512, 512, (c, w, h) => paintRune(c, w, h, 'rune'));
  const shockTex = T(512, 512, (c, w, h) => paintRune(c, w, h, 'shock'));
  const coreRingTex = T(256, 256, (c, w, h) => paintRune(c, w, h, 'core'));
  const flameTex = T(160, 256, paintFlame);

  // ----- materials (local to this instance, disposed on dispose()) -----
  const M = {
    obs: toonMat(0x17101f),
    obsL: toonMat(0x251b33),
    obsHi: toonMat(0x342746),
    obsD: toonMat(0x0d0913),
    iron: toonMat(0x1f172a),
    peci: toonMat(0x0e0b15),
    gold: toonMat(0xf6b93b, { emissive: 0x3f2404, emissiveIntensity: 0.35 }),
    goldL: toonMat(0xffd24a, { emissive: 0x4c2d05, emissiveIntensity: 0.4 }),
    goldD: toonMat(0xa56a16, { emissive: 0x261502, emissiveIntensity: 0.28 }),
    goldRib: toonMat(0xe8a82a, { emissive: 0x563306, emissiveIntensity: 0.34 }),
    crimson: toonMat(0x9c1f1a),
    crimsonD: toonMat(0x5c100f),
    ink: toonMat(0x0e0908),
    wood: toonMat(0x2a1b2f),
    paper: toonMat(0xf2e7d0),
    eye: basicMat(0xffe27a, { toneMapped: false }),
    pupil: basicMat(0x160b12),
    tooth: basicMat(0x120c14),
    uid: basicMat(0x180e14),
    split: basicMat(0x3d2608),
  };
  M.pupil.toneMapped = false; M.tooth.toneMapped = false; M.uid.toneMapped = false;

  const coinMat = toonMat(0xffffff, { map: coinTex, emissive: 0x4a3004, emissiveIntensity: 0.35 });
  const billMats = [billTex0, billTex1, billTex2].map((t) => basicMat(0xffffff, { map: t, side: THREE.DoubleSide }));
  const billToonMats = [billTex0, billTex1, billTex2].map((t) => toonMat(0xffffff, { map: t, side: THREE.DoubleSide, emissive: 0x221a08, emissiveIntensity: 0.25 }));
  const ledgerMat = basicMat(0xffffff, { map: ledgerTex });
  const mouthMat = basicMat(0xffffff, { map: mouthTex });
  const flagMat = basicMat(0xffffff, { map: flagTex, side: THREE.DoubleSide, alphaTest: 0.35 });
  const tapeMat = basicMat(0xffffff, { map: tapeTex, side: THREE.DoubleSide });
  const flameMat = basicMat(0xffffff, { map: flameTex, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const crackMats = [crackTexA, crackTexB, crackTexC].map((t) => basicMat(0xffffff, {
    map: t, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
  }));
  crackMats.forEach((m, i) => { m.userData.baseOpacity = 0.86 + i * 0.05; });

  const HALO_BASE_COLOR = new THREE.Color(0xffcf5a);
  const CORE_OUT_A = new THREE.Color(0xb9ff3c), CORE_OUT_B = new THREE.Color(0xe2ff86);
  const CORE_IN_A = new THREE.Color(0xe6ff96), CORE_IN_B = new THREE.Color(0xfbffd6);
  const makeGlowSprite = (color, size, opacity, depthTest = true) => {
    const mat = new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(color), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, depthTest, toneMapped: false });
    const s = new THREE.Sprite(mat); s.scale.set(size, size, 1); return s;
  };
  const EYE_A = new THREE.Color(0xffd24a), EYE_B = new THREE.Color(0xfff6c8);
  const MELT_A = new THREE.Color(0xff9a2e), MELT_B = new THREE.Color(0xffd24a);

  // ----- helper geometry builders -----
  const cleanGeo = (g) => {
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    g.morphAttributes = {};
    return g;
  };
  const xg = (geo, pos = [0, 0, 0], rot = [0, 0, 0], scale = 1) => {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    const sc = Array.isArray(scale) ? scale : [scale, scale, scale];
    const mat4 = new THREE.Matrix4().compose(
      new THREE.Vector3(pos[0], pos[1], pos[2]),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])),
      new THREE.Vector3(sc[0], sc[1], sc[2]),
    );
    g.applyMatrix4(mat4);
    return cleanGeo(g);
  };
  const mergeX = (parts) => {
    const m = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return m;
  };
  const boneGeo = (p1, p2, r1, r2, radial = 7) => {
    const a = V3(p1[0], p1[1], p1[2]), b = V3(p2[0], p2[1], p2[2]);
    const len = a.distanceTo(b);
    const g0 = new THREE.CylinderGeometry(r2, r1, len, radial, 1);
    g0.translate(0, len / 2, 0);
    const dir = b.clone().sub(a).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), dir);
    g0.applyMatrix4(new THREE.Matrix4().compose(a, q, V3(1, 1, 1)));
    const g = g0.toNonIndexed(); g0.dispose();
    return cleanGeo(g);
  };
  const limbGeo = (rTop, rBottom, len, radial = 8, zScale = 1) => {
    const g = new THREE.CylinderGeometry(rTop, rBottom, len, radial, 1);
    g.translate(0, -len / 2, 0);
    if (zScale !== 1) g.scale(1, 1, zScale);
    return g;
  };
  const addMesh = (geo, mat, parent, pos = [0, 0, 0], rot = [0, 0, 0], scale = 1, outline = 0, name = '') => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(rot[0], rot[1], rot[2]);
    if (Array.isArray(scale)) m.scale.set(scale[0], scale[1], scale[2]); else if (scale !== 1) m.scale.setScalar(scale);
    if (outline) addOutline(m, outline, INK);
    if (name) m.name = name;
    parent.add(m);
    return m;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  // shared unit geometries
  const planeGeo = new THREE.PlaneGeometry(1, 1);
  const planeUpGeo = new THREE.PlaneGeometry(1, 1); planeUpGeo.translate(0, 0.5, 0);
  const coinGeo = new THREE.CylinderGeometry(1, 1, 0.26, 14); coinGeo.rotateX(PI / 2);
  const smokeGeo = new THREE.DodecahedronGeometry(1, 0);

  // ==========================================================================
  // Rig containers
  // ==========================================================================
  const bodyRoot = new THREE.Group(); bodyRoot.name = 'bodyRoot'; group.add(bodyRoot);
  const torsoPivot = new THREE.Group(); torsoPivot.name = 'torsoPivot'; torsoPivot.position.set(0, 108, 0); bodyRoot.add(torsoPivot);
  const ribL = new THREE.Group(); ribL.name = 'ribL'; torsoPivot.add(ribL);
  const ribR = new THREE.Group(); ribR.name = 'ribR'; torsoPivot.add(ribR);
  const CORE_POS = [0, 82, 42];
  let eyeMeshRef = null;

  // ==========================================================================
  // LEGS (IK from bodyRoot hips to ground targets)
  // ==========================================================================
  const LEG_L1 = 52, LEG_L2 = 54;
  const thighGeo = limbGeo(22, 17, LEG_L1, 8, 0.95);
  const shinGeo = limbGeo(16.5, 13.5, LEG_L2, 8, 0.95);
  const legBandGeo = new THREE.CylinderGeometry(20.4, 21.6, 6.5, 8); legBandGeo.scale(1, 1, 0.96);
  const kneeGeo = new THREE.SphereGeometry(15.5, 8, 6);
  const kneecapGeo = new THREE.ConeGeometry(8.5, 17, 5);
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.name = s > 0 ? 'hipR' : 'hipL';
    hip.position.set(s * 35, 104, 0); bodyRoot.add(hip);
    const thigh = addMesh(thighGeo, M.obs, hip, [0, 0, 0], [0, 0, 0], 1, 1.065, 'thigh');
    // outer thigh armor plate + molten seam
    addMesh(box(7, 30, 19), M.obsL, hip, [s * 18.5, -25, 2], [0, 0, s * -0.06], 1, 1.11, 'thighPlate');
    addMesh(box(3, 30, 21), M.goldD, hip, [s * 24.5, -25, 2], [0, 0, s * -0.06], 1, 1.16, 'thighRim');
    addMesh(planeGeo, crackMats[0], hip, [0, -27, 16.2], [0, 0, s * 0.2], [26, 32, 1], 0, 'crackThigh');
    // knee + shin
    const knee = new THREE.Group(); knee.position.set(0, -LEG_L1, 0); hip.add(knee);
    addMesh(kneeGeo, M.obsL, knee, [0, 0, 0], [0, 0, 0], [1.06, 0.95, 1.05], 1.07, 'knee');
    addMesh(kneecapGeo, M.gold, knee, [s * 1.5, 0, 13], [PI / 2, 0, 0], [1.0, 1.0, 0.85], 1.13, 'kneecap');
    addMesh(shinGeo, M.obs, knee, [0, 0, 0], [0, 0, 0], 1, 1.065, 'shin');
    addMesh(box(6, 28, 5), M.goldD, knee, [0, -27, 12.5], [0, 0, 0], 1, 1.14, 'shinTrim');
    addMesh(planeGeo, crackMats[1], knee, [0, -27, 14.2], [0, 0, 0.1], [21, 28, 1], 0, 'crackShin');
    // foot group lives in bodyRoot and follows foot target
    const foot = new THREE.Group(); foot.name = s > 0 ? 'footR' : 'footL'; bodyRoot.add(foot);
    const footBase = addMesh(new THREE.DodecahedronGeometry(21, 0), M.obsL, foot, [0, 10, 5], [0, 0, 0], [1.22, 0.56, 1.46], 1.065, 'foot');
    const clawParts = [];
    for (let i = -1; i <= 1; i++) {
      const cg = new THREE.ConeGeometry(5.6, 21, 5); cg.rotateX(PI / 2);
      clawParts.push(xg(cg, [i * 11, 6.5, 31], [0.08, 0, 0], [1, 1, 1]));
    }
    // heel spur
    const hg = new THREE.ConeGeometry(4.2, 12, 5); hg.rotateX(-PI / 2);
    clawParts.push(xg(hg, [0, 12, -11], [0, 0, 0], 1));
    addMesh(mergeX(clawParts), M.gold, foot, [0, 0, 0], [0, 0, 0], 1, 1.09, 'claws');
    legs.push({ s, hip, knee, foot, L1: LEG_L1, L2: LEG_L2 });
  }

  // ==========================================================================
  // TORSO — vault / ledger / suit lapels / heart core
  // ==========================================================================
  // pelvis, belt, buckle, tassets
  addMesh(new THREE.CylinderGeometry(33, 27, 24, 8), M.obsD, torsoPivot, [0, -4, 0], [0, PI / 8, 0], [1.05, 1, 0.72], 1.06, 'pelvis');
  addMesh(new THREE.CylinderGeometry(35, 35, 7.5, 8), M.goldD, torsoPivot, [0, 3, 0], [0, PI / 8, 0], [1, 1, 0.75], 1.07, 'belt');
  addMesh(coinGeo, coinMat, torsoPivot, [0, 3, 26.5], [0, 0, 0], [10.5, 10.5, 1.6], 1.13, 'buckle');
  addMesh(box(18, 28, 6), M.obsL, torsoPivot, [0, -22, 21.5], [0.05, 0, 0], 1, 1.08, 'loin');
  // loin gold gem/plate
  addMesh(new THREE.OctahedronGeometry(5.5, 0), M.gold, torsoPivot, [0, -20, 25.5], [0, 0, PI / 4], [1, 1.35, 0.5], 1.15, 'loinGem');
  addMesh(box(16, 34, 27), M.obsL, torsoPivot, [-36, 0, 2], [0, 0, 0.14], 1, 1.07, 'tassetL');
  addMesh(box(16, 34, 27), M.obsL, torsoPivot, [36, 0, 2], [0, 0, -0.14], 1, 1.07, 'tassetR');
  addMesh(box(5, 30, 29), M.goldD, torsoPivot, [-45, 1, 2], [0, 0, 0.14], 1, 1.13, 'tassetRimL');
  addMesh(box(5, 30, 29), M.goldD, torsoPivot, [45, 1, 2], [0, 0, -0.14], 1, 1.13, 'tassetRimR');

  // abdomen + chest hull
  addMesh(new THREE.CylinderGeometry(29, 25, 34, 8), M.obs, torsoPivot, [0, 18, 0], [0, PI / 8, 0], [1, 1, 0.68], 1.055, 'abdomen');
  addMesh(new THREE.CylinderGeometry(50, 35, 76, 8), M.obs, torsoPivot, [0, 66, -8], [0, PI / 8, 0], [1.06, 1, 0.62], 1.038, 'chestHull');
  addMesh(box(74, 16, 42), M.obsL, torsoPivot, [0, 102, -3], [0, 0, 0], 1, 1.07, 'clavicle');
  // hull back / lava seams on sides
  addMesh(box(8, 44, 33), M.obsL, torsoPivot, [-52, 64, -4], [0, 0.1, 0.04], 1, 1.07, 'ribSideL');
  addMesh(box(8, 44, 33), M.obsL, torsoPivot, [52, 64, -4], [0, -0.1, -0.04], 1, 1.07, 'ribSideR');
  addMesh(box(4, 42, 34), M.goldD, torsoPivot, [-56.5, 64, -4], [0, 0.1, 0.04], 1, 1.14, 'vaultRailL');
  addMesh(box(4, 42, 34), M.goldD, torsoPivot, [56.5, 64, -4], [0, -0.1, -0.04], 1, 1.14, 'vaultRailR');

  // pecs framing the cavity
  addMesh(box(33, 40, 11), M.obsL, torsoPivot, [-32, 84, 27.5], [0, 0.3, 0.07], 1, 1.07, 'pecL');
  addMesh(box(33, 40, 11), M.obsL, torsoPivot, [32, 84, 27.5], [0, -0.3, -0.07], 1, 1.07, 'pecR');
  addMesh(planeGeo, crackMats[1], torsoPivot, [-33, 86, 35.2], [0, 0.24, 0.22], [27, 32, 1], 0, 'crackPecL');
  addMesh(planeGeo, crackMats[2], torsoPivot, [33, 86, 35.2], [0, -0.24, -0.22], [27, 32, 1], 0, 'crackPecR');
  addMesh(planeGeo, crackMats[0], torsoPivot, [0, 20, 18.3], [0, 0, 0.08], [28, 26, 1], 0, 'crackAbs');
  addMesh(planeGeo, crackMats[2], torsoPivot, [-50.5, 64, 18.5], [0, -0.45, 0.1], [20, 40, 1], 0, 'crackSideL');
  addMesh(planeGeo, crackMats[1], torsoPivot, [50.5, 64, 18.5], [0, 0.45, -0.1], [20, 40, 1], 0, 'crackSideR');

  // suit lapels (obsidian satin with gold inner piping) + gem pins
  addMesh(box(15, 68, 7.5), M.obsD, torsoPivot, [29, 66, 34.5], [0, 0, -0.46], 1, 1.075, 'lapelR');
  addMesh(box(15, 68, 7.5), M.obsD, torsoPivot, [-29, 66, 34.5], [0, 0, 0.46], 1, 1.075, 'lapelL');
  addMesh(box(6.5, 64, 1.6), M.obsHi, torsoPivot, [30.5, 66, 38.35], [0, 0, -0.46], 1, 0, 'lapelSatR');
  addMesh(box(6.5, 64, 1.6), M.obsHi, torsoPivot, [-30.5, 66, 38.35], [0, 0, 0.46], 1, 0, 'lapelSatL');

  // merged gold torso trim (pec bars + lapel piping + chest brackets)
  {
    const parts = [];
    let gb = box(35, 4.6, 6);
    parts.push(xg(gb, [-32, 104.5, 30.0], [0, 0.3, 0.07], 1)); gb.dispose();
    gb = box(35, 4.6, 6); parts.push(xg(gb, [32, 104.5, 30.0], [0, -0.3, -0.07], 1)); gb.dispose();
    gb = box(2.8, 68, 3.4); parts.push(xg(gb, [23.2, 68.8, 38.6], [0, 0, -0.46], 1)); gb.dispose();
    gb = box(2.8, 68, 3.4); parts.push(xg(gb, [-23.2, 68.8, 38.6], [0, 0, 0.46], 1)); gb.dispose();
    gb = box(5.5, 9, 4); parts.push(xg(gb, [18, 58, 36], [0, 0, 0.25], 1)); gb.dispose();
    gb = box(5.5, 9, 4); parts.push(xg(gb, [-18, 58, 36], [0, 0, -0.25], 1)); gb.dispose();
    addMesh(mergeX(parts), M.gold, torsoPivot, [0, 0, 0], [0, 0, 0], 1, 1.09, 'torsoTrim');
  }
  addMesh(new THREE.OctahedronGeometry(3.2, 0), basicMat(0xd7ff5c, { toneMapped: false }), torsoPivot, [33.6, 92, 39.4], [0, 0, 0], [1, 1.5, 0.6], 0, 'lapelGemR');
  addMesh(new THREE.OctahedronGeometry(3.2, 0), basicMat(0xd7ff5c, { toneMapped: false }), torsoPivot, [-33.6, 92, 39.4], [0, 0, 0], [1, 1.5, 0.6], 0, 'lapelGemL');

  // ledger book hanging at front waist
  {
    const lg = new THREE.Group(); lg.name = 'ledger'; lg.position.set(0, 27, 31.5); lg.rotation.x = -0.07; torsoPivot.add(lg);
    addMesh(box(36, 26, 5.5), M.crimsonD, lg, [0, 0, 0], [0, 0, 0], 1, 1.075, 'ledgerCover');
    addMesh(new THREE.PlaneGeometry(32.5, 22.5), ledgerMat, lg, [0, 0, 2.95], [0, 0, 0], 1, 0, 'ledgerPage');
  }

  // cavity dark backing
  addMesh(box(43, 60, 5), basicMat(0x050408), torsoPivot, [0, 82, 31.0], [0, 0, 0], 1, 0, 'cavityBack');
  // add subtle inner green glow backing
  addMesh(planeGeo, basicMat(0x2f6a18, { transparent: true, opacity: 0.55 }), torsoPivot, [0, 82, 33.7], [0, 0, 0], [34, 46, 1], 0, 'cavityGlow');

  // heart core (weak point)
  const heartOuterGeo = (() => {
    const sh = new THREE.Shape();
    sh.moveTo(0, -22);
    sh.bezierCurveTo(-7, -13, -20, -8, -20, 4);
    sh.bezierCurveTo(-20, 15, -8, 20, 0, 10.5);
    sh.bezierCurveTo(8, 20, 20, 15, 20, 4);
    sh.bezierCurveTo(20, -8, 7, -13, 0, -22);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 8, bevelEnabled: true, bevelThickness: 1.4, bevelSize: 1.4, bevelSegments: 1, curveSegments: 8, steps: 1 });
    g.translate(0, 0, -4);
    return g;
  })();
  const coreGroup = new THREE.Group(); coreGroup.name = 'core'; coreGroup.position.set(CORE_POS[0], CORE_POS[1], CORE_POS[2]); torsoPivot.add(coreGroup);
  const coreBackMat = toonMat(0x3a2308, { emissive: 0x2a1602, emissiveIntensity: 0.5 });
  const heartBackGeo = heartOuterGeo.clone(); heartBackGeo.scale(1.17, 1.17, 0.85); heartBackGeo.translate(0, 0, -3.2);
  addMesh(heartBackGeo, coreBackMat, coreGroup, [0, 0, 0], [0, 0, 0], 1, 1.08, 'heartFrame');
  const coreOuterMat = basicMat(0xb9ff3c, { toneMapped: false });
  const coreInnerMat = basicMat(0xefff9a, { toneMapped: false });
  addMesh(heartOuterGeo, coreOuterMat, coreGroup, [0, 0, 0], [0, 0, 0], 1, 0, 'heartOuter');
  const heartInnerGeo = heartOuterGeo.clone(); heartInnerGeo.scale(0.44, 0.44, 0.5); heartInnerGeo.translate(0, 0.4, 5.2);
  addMesh(heartInnerGeo, coreInnerMat, coreGroup, [0, 0, 0], [0, 0, 0], 1, 0, 'heartInner');

  // rib arcs framing the heart (merged per side; swing open when exposed)
  {
    const arc = PI * 0.88;
    const mkRibs = (mat, group, side) => {
      const parts = [];
      const rSpecs = [[26.0, 4.2, side > 0 ? -PI * 0.32 : PI * 0.58], [31.8, 3.6, side > 0 ? -PI * 0.35 : PI * 0.60], [37.8, 3.0, side > 0 ? -PI * 0.38 : PI * 0.62]];
      for (const [r, tube, rz] of rSpecs) {
        const tg = new THREE.TorusGeometry(r, tube, 4, 16, arc);
        parts.push(xg(tg, [0, 0, (37.5 - r) * 0.22], [0, 0, rz], 1)); tg.dispose();
      }
      group.position.set(0, 82, 37.0);
      addMesh(mergeX(parts), mat, group, [0, 0, 0], [0, 0, 0], 1, 1.085, side > 0 ? 'ribsR' : 'ribsL');
    };
    mkRibs(M.goldRib, ribL, -1);
    mkRibs(M.goldRib, ribR, 1);
  }

  // core glow sprites (depth-tested so the glow sits around the heart, not over the head)
  const coreGlowA = makeGlowSprite(0xb9ff3c, 82, 0.3, true);
  coreGlowA.position.set(0, 82, 49); torsoPivot.add(coreGlowA);
  const coreGlowB = makeGlowSprite(0xf4ffb0, 34, 0.4, true);
  coreGlowB.position.set(0, 82, 52); torsoPivot.add(coreGlowB);

  // exposed ring (rune plane + tori) in front of core
  const coreRuneGrp = new THREE.Group(); coreRuneGrp.name = 'coreExposeRing'; coreRuneGrp.position.set(0, 82, 53); torsoPivot.add(coreRuneGrp);
  const coreRingMat = basicMat(0xd7ff5c, { map: coreRingTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false });
  const coreRune = addMesh(planeGeo, coreRingMat, coreRuneGrp, [0, 0, 0], [0, 0, 0], [132, 132, 1], 0, 'coreRune');
  const coreTorusMatA = basicMat(0xd7ff5c, { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false });
  const coreTorusMatB = basicMat(0xffe27a, { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false });
  const coreTorusA = addMesh(new THREE.TorusGeometry(48, 1.15, 4, 48), coreTorusMatA, coreRuneGrp, [0, 0, 1], [0, 0, 0], 1, 0, 'coreTorusA');
  const coreTorusB = addMesh(new THREE.TorusGeometry(60, 0.8, 4, 16, PI * 1.45), coreTorusMatB, coreRuneGrp, [0, 0, 2], [0, 0, 0.8], 1, 0, 'coreTorusB');
  coreRuneGrp.visible = false;

  // ==========================================================================
  // HEAD — demon skull, furnace maw, peci, coin crown, horns
  // ==========================================================================
  const headGroup = new THREE.Group(); headGroup.name = 'head'; headGroup.position.set(0, 116, 2); torsoPivot.add(headGroup);
  headGroup.rotation.order = 'YXZ';

  // merged obsidian skull + brows + nose
  {
    const parts = [];
    const skull = new THREE.SphereGeometry(24, 10, 8);
    parts.push(xg(skull, [0, 36, 2], [0, 0, 0], [1.02, 0.96, 0.9])); skull.dispose();
    let gb = box(18, 6.2, 9);
    parts.push(xg(gb, [-11.2, 46.6, 18.4], [0, 0.16, -0.3], 1)); gb.dispose();
    gb = box(18, 6.2, 9); parts.push(xg(gb, [11.2, 46.6, 18.4], [0, -0.16, 0.3], 1)); gb.dispose();
    gb = box(20, 5.5, 8); parts.push(xg(gb, [0, 41.5, 20.6], [0.22, 0, 0], 1)); gb.dispose();
    const nose = new THREE.OctahedronGeometry(5, 0);
    parts.push(xg(nose, [0, 34.2, 23.4], [0, 0, 0], [0.9, 1.12, 0.85])); nose.dispose();
    addMesh(mergeX(parts), M.obs, headGroup, [0, 0, 0], [0, 0, 0], 1, 1.05, 'skull');
  }
  // cheek plates
  addMesh(box(10, 18, 11), M.obsL, headGroup, [-21.5, 29.5, 12.5], [0, 0.25, -0.22], 1, 1.12, 'cheekL');
  addMesh(box(10, 18, 11), M.obsL, headGroup, [21.5, 29.5, 12.5], [0, -0.25, 0.22], 1, 1.12, 'cheekR');
  // cheek spikes (merged)
  {
    const parts = [];
    let cg = new THREE.ConeGeometry(4.8, 17, 5);
    parts.push(xg(cg, [-28, 37, 5], [0, 0, 1.32], 1)); cg.dispose();
    cg = new THREE.ConeGeometry(4.8, 17, 5);
    parts.push(xg(cg, [28, 37, 5], [0, 0, -1.32], 1)); cg.dispose();
    addMesh(mergeX(parts), M.obsL, headGroup, [0, 0, 0], [0, 0, 0], 1, 1.12, 'cheekSpikes');
  }
  // eyes + slit pupils (merged pairs)
  {
    const parts = [];
    for (const s of [-1, 1]) {
      const eg = new THREE.OctahedronGeometry(5.6, 0);
      parts.push(xg(eg, [s * 11.4, 39.6, 25.9], [0, 0, s * 0.24], [1.72, 0.7, 0.55])); eg.dispose();
    }
    const eyesMesh = addMesh(mergeX(parts), M.eye, headGroup, [0, 0, 0], [0, 0, 0], 1, 0, 'eyes');
    eyeMeshRef = eyesMesh;
    const pp = [];
    for (const s of [-1, 1]) {
      const pg = box(2.0, 6.2, 1.4);
      pp.push(xg(pg, [s * 11.4, 39.4, 28.3], [0, 0, s * 0.24], 1)); pg.dispose();
    }
    addMesh(mergeX(pp), M.pupil, headGroup, [0, 0, 0], [0, 0, 0], 1, 0, 'pupils');
  }
  // furnace mouth plane (behind jaw)
  const mouthPlane = addMesh(new THREE.PlaneGeometry(36, 24), mouthMat, headGroup, [0, 27.5, 23.0], [0, 0, 0], 1, 0, 'mouth');
  // upper tusks (merged)
  {
    const parts = [];
    for (const s of [-1, 1]) {
      const tg = new THREE.ConeGeometry(4.2, 15, 5);
      tg.rotateX(PI);
      parts.push(xg(tg, [s * 15, 24.2, 26.2], [0.05, 0, s * -0.12], 1)); tg.dispose();
    }
    addMesh(mergeX(parts), M.gold, headGroup, [0, 0, 0], [0, 0, 0], 1, 1.13, 'tusksUpper');
  }
  // jaw group
  const jawGroup = new THREE.Group(); jawGroup.name = 'jaw'; jawGroup.position.set(0, 20, -2); headGroup.add(jawGroup);
  addMesh(box(36, 10, 25), M.obsL, jawGroup, [0, -3, 13], [0, 0, 0], 1, 1.075, 'jaw');
  {
    const parts = [];
    for (const s of [-1, 1]) {
      const tg = new THREE.ConeGeometry(3.8, 13, 5);
      parts.push(xg(tg, [s * 13, 8.5, 17], [0, 0, s * -0.1], 1)); tg.dispose();
    }
    addMesh(mergeX(parts), M.gold, jawGroup, [0, 0, 0], [0, 0, 0], 1, 1.13, 'tusksLower');
  }
  addMesh(box(16, 4, 17), M.goldD, jawGroup, [0, -8.8, 12], [0, 0, 0], 1, 1.12, 'jawChin');

  // horns (merged obsidian segments + merged gold tips/bands)
  {
    const obsParts = [], goldParts = [];
    const segs = [
      [[-24, 43, -2], [-48, 44, -5], 13.0, 11.5],
      [[-48, 44, -5], [-66, 57, -1], 11.5, 8.6],
      [[-66, 57, -1], [-72, 79, 5], 8.6, 5.6],
      [[-72, 79, 5], [-63, 101, 12], 5.6, 1.2],
    ];
    for (const s of [-1, 1]) {
      for (let i = 0; i < segs.length; i++) {
        const [a, b, r1, r2] = segs[i];
        const A = [a[0] * s, a[1], a[2]], B = [b[0] * s, b[1], b[2]];
        const sg = boneGeo(A, B, r1, r2, 7);
        if (i < 3) obsParts.push(sg); else goldParts.push(sg);
        if (i === 1 || i === 2) {
          const jg = new THREE.SphereGeometry(r1 * 1.01, 7, 5);
          obsParts.push(xg(jg, A, [0, 0, 0], 1)); jg.dispose();
        }
        if (i === 3) {
          const jg = new THREE.SphereGeometry(5.9, 7, 5);
          goldParts.push(xg(jg, A, [0, 0, 0], 1)); jg.dispose();
        }
        // gold bands
        if (i === 1 || i === 2) {
          const band = boneGeo(A, [lerp(A[0], B[0], 0.34), lerp(A[1], B[1], 0.34), lerp(A[2], B[2], 0.34)], r1 + 1.1, r1 + 0.5, 7);
          goldParts.push(band);
        }
      }
    }
    addMesh(mergeX(obsParts), M.obsL, headGroup, [0, 0, 0], [0, 0, 0], 1, 1.038, 'hornsObsidian');
    addMesh(mergeX(goldParts), M.gold, headGroup, [0, 0, 0], [0, 0, 0], 1, 1.065, 'hornsGold');
  }

  // peci (black songkok silhouette) + gold band + coin medallion
  const peciGroup = new THREE.Group(); peciGroup.name = 'peci'; peciGroup.position.set(0, 56, 0); peciGroup.rotation.x = -0.05; headGroup.add(peciGroup);
  {
    const pg = new THREE.CylinderGeometry(17.5, 22, 30, 8);
    addMesh(pg, M.peci, peciGroup, [0, 15, 0], [0, PI / 8, 0], [1, 1, 0.86], 1.075, 'peciBody');
    const bg = new THREE.CylinderGeometry(22.8, 23.4, 5.2, 8);
    addMesh(bg, M.gold, peciGroup, [0, 2.6, 0], [0, PI / 8, 0], [1, 1, 0.89], 1.08, 'peciBand');
    addMesh(coinGeo, coinMat, peciGroup, [0, 15.5, 20.4], [0, 0, 0], [7.4, 7.4, 2.4], 1.12, 'peciCoin');
  }

  // crown rays (merged fan behind peci)
  {
    const parts = [];
    const rayDefs = [[-64, 29], [-32, 35], [0, 39], [32, 35], [64, 29]];
    const base = [0, 60, -9];
    for (const [deg, len] of rayDefs) {
      const ang = deg * PI / 180;
      const dir = [Math.sin(ang), Math.cos(ang), 0];
      const oc = new THREE.OctahedronGeometry(1, 0);
      parts.push(xg(oc, [base[0] + dir[0] * len * 0.5, base[1] + dir[1] * len * 0.5, base[2]], [0, 0, -ang], [4.8, len * 0.5, 2.2]));
      oc.dispose();
    }
    addMesh(mergeX(parts), M.goldL, headGroup, [0, 0, 0], [0, 0, 0], 1, 1.04, 'crownRays');
  }

  // halo coins orbiting behind the peci (animated)
  const crownHalo = new THREE.Group(); crownHalo.name = 'crownHalo'; crownHalo.position.set(0, 60, -13); headGroup.add(crownHalo);
  const haloCoins = [];
  {
    const angs = [10, 44, 74, 106, 136, 170];
    for (let i = 0; i < angs.length; i++) {
      const a = angs[i] * PI / 180;
      const r = 6.6 + (i === 2 || i === 3 ? 0.9 : 0);
      const c = addMesh(coinGeo, coinMat, crownHalo, [Math.cos(a) * 41, -4 + Math.sin(a) * 39.5, 0], [0, 0, 0], [r, r, 3.2], 1.12, 'haloCoin' + i);
      haloCoins.push({ mesh: c, bx: Math.cos(a) * 41, by: -4 + Math.sin(a) * 39.5, ph: i * 1.13 });
    }
    // gold crown arc linking the halo coins into a proper crown halo
    const arcG = new THREE.TorusGeometry(41, 1.7, 5, 24, PI * 1.08);
    addMesh(arcG, M.gold, crownHalo, [0, -4, -2.2], [0, 0, -PI * 0.04], [1, 0.965, 1], 1.06, 'crownArc');
    addMesh(new THREE.TorusGeometry(46, 0.7, 4, 22, PI * 0.95), M.goldD, crownHalo, [0, -4, -4], [0, 0, 0.08], [1, 0.965, 1], 0, 'crownArc2');
  }

  // ==========================================================================
  // ARMS — IK rigs. Upper pair: gavel (+X) and trisula-keris (-X). Lower pair: claws.
  // ==========================================================================
  const ARM_L1 = 48, ARM_L2 = 52;
  const LOW_L1 = 38, LOW_L2 = 44;
  // pauldrons (attached to torso, not IK arm)
  for (const s of [-1, 1]) {
    const pg = new THREE.Group(); pg.name = s > 0 ? 'pauldronR' : 'pauldronL'; pg.position.set(s * 72, 99, 0); torsoPivot.add(pg);
    addMesh(new THREE.IcosahedronGeometry(26, 1), M.obsL, pg, [0, 4, 0], [0, 0.2 * s, 0], [1.1, 0.82, 1.02], 1.07, 'pauldronDome');
    addMesh(box(32, 6.5, 11), M.gold, pg, [0, 20, -1], [0, 0, s * -0.16], 1, 1.1, 'pauldronCrest');
    const sp = [];
    let c1 = new THREE.ConeGeometry(7.2, 27, 5);
    sp.push(xg(c1, [s * 13, 31, -3], [0, 0, s * -0.42], 1)); c1.dispose();
    c1 = new THREE.ConeGeometry(5.2, 19, 5);
    sp.push(xg(c1, [s * -7, 27, 1], [0, 0, s * 0.18], 1)); c1.dispose();
    addMesh(mergeX(sp), M.goldD, pg, [0, 0, 0], [0, 0, 0], 1, 1.1, 'pauldronSpikes');
    addMesh(coinGeo, coinMat, pg, [0, 2.5, 26.6], [0, 0, 0], [8.2, 8.2, 1.5], 1.14, 'pauldronCoin');
    addMesh(planeGeo, crackMats[0], pg, [s * 15, 6, 22.6], [0, s * -0.45, s * -0.25], [21, 23, 1], 0, 'crackPauldron');
  }

  // geometries shared L/R
  const uArmGeo = limbGeo(15.5, 12.5, ARM_L1, 8, 0.92);
  const uForeGeo = limbGeo(12.5, 17.5, ARM_L2, 8, 0.92);
  const uElbowGeo = new THREE.SphereGeometry(13, 8, 6);
  const uCuffGeo = new THREE.CylinderGeometry(18.6, 19.8, 9, 8); uCuffGeo.scale(1, 1, 0.94);
  const uSpikeGeo = new THREE.ConeGeometry(5.2, 15, 5); uSpikeGeo.rotateX(-PI / 2);
  const lArmGeo = limbGeo(14, 11.5, LOW_L1, 8, 0.95);
  const lForeGeo = limbGeo(11.5, 15, LOW_L2, 8, 0.95);
  const lElbowGeo = new THREE.SphereGeometry(12, 8, 6);
  const lCuffGeo = new THREE.CylinderGeometry(16.2, 17.6, 8, 8); lCuffGeo.scale(1, 1, 0.94);
  const palmGeo = new THREE.SphereGeometry(13.5, 9, 7);
  const fingerGeo = limbGeo(4.8, 5.8, 22, 6, 1);
  const clawTipGeo = new THREE.ConeGeometry(4.9, 16, 5); clawTipGeo.rotateX(PI);

  function buildUpperArm(side) {
    const s = side; // +1 gavel arm (+X), -1 trisula arm (-X)
    const root = new THREE.Group(); root.name = s > 0 ? 'upperArmR' : 'upperArmL'; root.position.set(s * 64, 92, 2); torsoPivot.add(root);
    addMesh(uArmGeo, M.obs, root, [0, 0, 0], [0, 0, 0], 1, 1.075, 'upperArm');
    addMesh(planeGeo, crackMats[s > 0 ? 1 : 2], root, [0, -25, 13.6], [0, 0, s * 0.25], [22, 30, 1], 0, 'crackUpperArm');
    const elbow = new THREE.Group(); elbow.position.set(0, -ARM_L1, 0); root.add(elbow);
    addMesh(uElbowGeo, M.obsL, elbow, [0, 0, 0], [0, 0, 0], [1.08, 0.96, 1.06], 1.075, 'elbow');
    addMesh(uSpikeGeo, M.goldD, elbow, [0, 0, -13], [0, 0, 0], 1, 1.13, 'elbowSpike');
    addMesh(uForeGeo, M.obs, elbow, [0, 0, 0], [0, 0, 0], 1, 1.075, 'forearm');
    addMesh(uCuffGeo, M.gold, elbow, [0, -ARM_L2 + 9, 0], [0, 0, 0], 1, 1.1, 'wristCuff');
    addMesh(new THREE.TorusGeometry(19.4, 1.4, 4, 14), basicMat(0xffb23a, { toneMapped: false, fog: false }), elbow, [0, -ARM_L2 + 17, 0], [PI / 2, 0, 0], 1, 0, 'cuffGlow');
    // outer forearm armor fin
    addMesh(box(7, 30, 12), M.obsL, elbow, [s * 16.5, -24, 0], [0, 0, s * -0.06], 1, 1.1, 'armFin');
    addMesh(box(2.6, 29, 13), M.goldD, elbow, [s * 20.2, -24, 0], [0, 0, s * -0.06], 1, 1.16, 'armFinRim');
    addMesh(planeGeo, crackMats[s > 0 ? 2 : 0], elbow, [0, -27, 16.2], [0, 0, s * 0.15], [22, 28, 1], 0, 'crackForearm');
    const wrist = new THREE.Group(); wrist.position.set(0, -ARM_L2, 0); elbow.add(wrist);
    // weapon/hand group oriented independently in IK solve
    const hand = new THREE.Group(); hand.name = 'handGrip'; wrist.add(hand);
    addMesh(new THREE.SphereGeometry(13.2, 9, 7), M.iron, hand, [0, 0, 0], [0, 0, 0], [1.05, 0.95, 1.0], 1.09, 'palm');
    addMesh(new THREE.CylinderGeometry(14.8, 14.8, 6.5, 8), M.gold, hand, [0, 1.5, 0], [0, 0, 0], [1, 1, 0.98], 1.11, 'knuckleRing');
    addMesh(box(19, 15, 8.5), M.obsD, hand, [0, 0, 11.5], [0, 0, 0], 1, 1.12, 'fingers');
    addMesh(box(6.5, 14, 7), M.obsL, hand, [-s * 11.5, 0, 5], [0, 0, 0.1 * s], 1, 1.14, 'thumb');
    return { root, elbow, wrist, hand, side: s, L1: ARM_L1, L2: ARM_L2 };
  }
  const armR = buildUpperArm(1);
  const armL = buildUpperArm(-1);

  // ----- GAVEL (+X hand) -----
  const gavel = new THREE.Group(); gavel.name = 'gavel'; armR.hand.add(gavel);
  {
    // handle + pommel
    const hg = new THREE.CylinderGeometry(4.8, 5.6, 96, 8); hg.translate(0, 38, 0);
    addMesh(hg, M.wood, gavel, [0, 0, 0], [0, 0, 0], 1, 1.16, 'gavelHandle');
    const goldParts = [];
    // pommel
    let og = new THREE.OctahedronGeometry(8.6, 0); goldParts.push(xg(og, [0, -15, 0], [0, 0.3, PI / 4], [1.0, 1.2, 1.0])); og.dispose();
    // shaft bands
    let cg = new THREE.CylinderGeometry(7.4, 7.8, 7, 8); goldParts.push(xg(cg, [0, 9, 0], [0, 0, 0], 1)); cg.dispose();
    cg = new THREE.CylinderGeometry(7.4, 7.8, 7, 8); goldParts.push(xg(cg, [0, 46, 0], [0, 0, 0], 1)); cg.dispose();
    cg = new THREE.CylinderGeometry(9.0, 8.0, 8, 8); goldParts.push(xg(cg, [0, 83, 0], [0, 0, 0], 1)); cg.dispose();
    // head barrel (octagonal, axis X) + caps
    let bar = new THREE.CylinderGeometry(21, 21, 58, 8); bar.rotateZ(PI / 2);
    goldParts.push(xg(bar, [0, 99, 0], [PI / 8, 0, 0], 1)); bar.dispose();
    for (const sx of [-1, 1]) {
      const cap = new THREE.CylinderGeometry(23.5, 23.5, 8, 8, 1); cap.rotateZ(PI / 2);
      goldParts.push(xg(cap, [sx * 32, 99, 0], [PI / 8, 0, 0], 1)); cap.dispose();
    }
    addMesh(mergeX(goldParts), M.goldL, gavel, [0, 0, 0], [0, 0, 0], 1, 1.075, 'gavelGold');
    // dark-gold center band + end collars
    const darkParts = [];
    let cbd = new THREE.CylinderGeometry(22.6, 22.6, 13, 8); cbd.rotateZ(PI / 2);
    darkParts.push(xg(cbd, [0, 99, 0], [PI / 8, 0, 0], 1)); cbd.dispose();
    for (const sx of [-1, 1]) {
      const c2 = new THREE.CylinderGeometry(24.2, 24.2, 3.8, 8); c2.rotateZ(PI / 2);
      darkParts.push(xg(c2, [sx * 22.5, 99, 0], [PI / 8, 0, 0], 1)); c2.dispose();
    }
    addMesh(mergeX(darkParts), M.goldD, gavel, [0, 0, 0], [0, 0, 0], 1, 1.085, 'gavelDark');
    // molten glow rings on head
    const meltParts = [];
    for (const sx of [-1, 1]) {
      const tg = new THREE.TorusGeometry(21.3, 1.75, 4, 12);
      meltParts.push(xg(tg, [sx * 14.5, 99, 0], [0, PI / 2, 0], 1)); tg.dispose();
    }
    const meltRings = addMesh(mergeX(meltParts), basicMat(0xffb23a, { toneMapped: false }), gavel, [0, 0, 0], [0, 0, 0], 1, 0, 'gavelMelt');
    // end medallions (coin faces)
    addMesh(coinGeo, coinMat, gavel, [35.9, 99, 0], [0, 0, 0], [15.2, 15.2, 1.6], 0, 'gavelMedalR');
    addMesh(coinGeo, coinMat, gavel, [-35.9, 99, 0], [0, 0, 0], [15.2, 15.2, 1.6], 0, 'gavelMedalL');
    // crown gem on top of head
    const gemMat = basicMat(0xd7ff5c, { toneMapped: false });
    addMesh(new THREE.OctahedronGeometry(5.6, 0), gemMat, gavel, [0, 123.5, 0], [0, 0, 0], [1, 1.3, 1], 1.14, 'gavelGem');
    gavel.userData.meltRings = meltRings;
    gavel.userData.gemMat = gemMat;
  }

  // ----- TRISULA-KERIS OF BANKNOTES (-X hand) -----
  const trisula = new THREE.Group(); trisula.name = 'trisula'; armL.hand.add(trisula);
  const cashNotes = [];
  {
    const sg = new THREE.CylinderGeometry(4.3, 5.2, 58, 8); sg.translate(0, 18, 0);
    addMesh(sg, M.wood, trisula, [0, 0, 0], [0, 0, 0], 1, 1.16, 'triShaft');
    const goldParts = [];
    let og = new THREE.OctahedronGeometry(8.2, 0); goldParts.push(xg(og, [0, -15, 0], [0, 0, PI / 4], [1, 1.25, 1])); og.dispose();
    let cg = new THREE.CylinderGeometry(7.0, 7.4, 6, 8); goldParts.push(xg(cg, [0, 2, 0], [0, 0, 0], 1)); cg.dispose();
    cg = new THREE.CylinderGeometry(6.8, 7.2, 6, 8); goldParts.push(xg(cg, [0, 26, 0], [0, 0, 0], 1)); cg.dispose();
    let hub = new THREE.IcosahedronGeometry(13, 0); goldParts.push(xg(hub, [0, 49, 0], [0, 0.3, 0], [1.65, 0.82, 0.68])); hub.dispose();
    // side trident prongs (extruded wavy shapes)
    const prongShape = (s) => {
      const sh = new THREE.Shape();
      sh.moveTo(s * 6, 0);
      sh.bezierCurveTo(s * 19, 0, s * 31, 9, s * 35, 25);
      sh.bezierCurveTo(s * 39, 42, s * 35, 61, s * 26, 76);
      sh.bezierCurveTo(s * 29, 57, s * 26, 43, s * 19, 32);
      sh.bezierCurveTo(s * 14, 24, s * 9, 20, s * 6, 19);
      sh.closePath();
      return sh;
    };
    for (const s of [-1, 1]) {
      const eg = new THREE.ExtrudeGeometry(prongShape(s), { depth: 3.6, bevelEnabled: true, bevelThickness: 1.0, bevelSize: 1.0, bevelSegments: 1, curveSegments: 6 });
      eg.translate(0, 0, -1.8);
      goldParts.push(xg(eg, [0, 49, 0], [0, 0, 0], 1)); eg.dispose();
    }
    addMesh(mergeX(goldParts), M.gold, trisula, [0, 0, 0], [0, 0, 0], 1, 1.075, 'triGold');
    // central wavy keris blade (extruded, asymmetric luk)
    {
      const N = 16, left = [], right = [], center = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const y = 56 + t * 72;
        const cx = (i === 0 || i === N) ? 0 : 7.0 * Math.sin(t * PI * 3.4) + 1.4 * Math.sin(t * PI * 6.8);
        const hw = Math.max(0.5, 11.6 * (1 - Math.pow(t, 1.25)) * (0.84 + 0.2 * Math.cos(t * 17)));
        center.push([cx, y]); left.push([cx - hw, y]); right.push([cx + hw, y]);
      }
      const sh = new THREE.Shape();
      sh.moveTo(-10.5, 53);
      for (let i = 0; i < N; i++) sh.lineTo(left[i][0], left[i][1]);
      sh.lineTo(center[N][0], 140);
      for (let i = N - 1; i >= 0; i--) sh.lineTo(right[i][0], right[i][1]);
      sh.lineTo(10.5, 53); sh.closePath();
      const bg = new THREE.ExtrudeGeometry(sh, { depth: 4.0, bevelEnabled: true, bevelThickness: 1.2, bevelSize: 1.2, bevelSegments: 1, curveSegments: 4 });
      bg.translate(0, 0, -2.0);
      addMesh(bg, M.goldL, trisula, [0, 0, 0], [0, 0, 0], 1, 1.07, 'triBlade');
      // luminous fuller on the wavy blade
      const fp = [];
      for (let i = 1; i < N - 1; i += 2) {
        const a = center[i], b = center[Math.min(N - 1, i + 1)];
        const fp2 = box(2.3, Math.hypot(b[0] - a[0], b[1] - a[1]) + 2, 1.6);
        const ang = Math.atan2(b[0] - a[0], b[1] - a[1]);
        fp.push(xg(fp2, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 3.7], [0, 0, -ang], 1)); fp2.dispose();
      }
      addMesh(mergeX(fp), basicMat(0xffd24a, { toneMapped: false }), trisula, [0, 0, 0], [0, 0, 0], 1, 0, 'triFuller');
    }
    // gems
    const gemMat = basicMat(0xd7ff5c, { toneMapped: false });
    addMesh(new THREE.OctahedronGeometry(5.8, 0), gemMat, trisula, [0, 49, 9.2], [0, 0, 0], [1.0, 1.5, 0.6], 1.13, 'triHubGem');
    addMesh(new THREE.OctahedronGeometry(3.8, 0), gemMat, trisula, [0.8, 102, 4.3], [0, 0, 0], [1, 1.5, 0.6], 0, 'triBladeGem');
    // coins threaded on the hub
    addMesh(coinGeo, coinMat, trisula, [-14, 51, 6.5], [0, 0, 0.3], [6.4, 6.4, 1.6], 1.13, 'triCoinL');
    addMesh(coinGeo, coinMat, trisula, [14, 51, 6.5], [0, 0, -0.3], [6.4, 6.4, 1.6], 1.13, 'triCoinR');
    // banknotes threaded on the shaft
    const noteDefs = [
      [-13, 15, 3.2, 0.35, 0, 26], [12, 30, 3.4, -0.3, 1, 24], [19, 66, 4.5, -0.55, 2, 22],
    ];
    for (let i = 0; i < noteDefs.length; i++) {
      const [nx, ny, nz, rz, matI, w] = noteDefs[i];
      const n = addMesh(new THREE.PlaneGeometry(w, w * 0.5), billToonMats[matI], trisula, [nx, ny, nz], [0.2, 0.25, rz], 1, 1.06, 'triBill' + i);
      cashNotes.push({ mesh: n, baseRot: [0.2, 0.25, rz], ph: i * 1.7, sx: nx });
    }
    // crimson tassels from the pommel
    for (const s of [-1, 1]) {
      addMesh(box(3.2, 18, 2.2), M.crimson, trisula, [s * 3.5, -25, 0], [0, 0, s * 0.16], 1, 1.14, 'triTassel' + s);
    }
    trisula.userData.gemMat = gemMat;
  }

  // ----- LOWER ARMS + CLAWS -----
  function buildLowerArm(side) {
    const s = side;
    const root = new THREE.Group(); root.name = s > 0 ? 'lowerArmR' : 'lowerArmL'; root.position.set(s * 58, 62, 6); torsoPivot.add(root);
    addMesh(lArmGeo, M.obs, root, [0, 0, 0], [0, 0, 0], 1, 1.08, 'lowerUpper');
    addMesh(new THREE.CylinderGeometry(14.8, 15.6, 5.5, 8), M.goldD, root, [0, -13, 0], [0, 0, 0], [1, 1, 0.95], 1.11, 'lowerBand');
    const elbow = new THREE.Group(); elbow.position.set(0, -LOW_L1, 0); root.add(elbow);
    addMesh(lElbowGeo, M.obsL, elbow, [0, 0, 0], [0, 0, 0], [1.06, 0.95, 1.05], 1.075, 'lowerElbow');
    addMesh(lForeGeo, M.obsL, elbow, [0, 0, 0], [0, 0, 0], 1, 1.075, 'lowerForearm');
    addMesh(lCuffGeo, M.gold, elbow, [0, -LOW_L2 + 8, 0], [0, 0, 0], 1, 1.1, 'lowerCuff');
    addMesh(new THREE.TorusGeometry(17.4, 1.3, 4, 14), basicMat(0xffb23a, { toneMapped: false, fog: false }), elbow, [0, -LOW_L2 + 15, 0], [PI / 2, 0, 0], 1, 0, 'lowerCuffGlow');
    addMesh(planeGeo, crackMats[s > 0 ? 0 : 1], elbow, [0, -24, 13.5], [0, 0, s * 0.12], [20, 26, 1], 0, 'crackLowerArm');
    const wrist = new THREE.Group(); wrist.position.set(0, -LOW_L2, 0); elbow.add(wrist);
    // wrist local quaternion identity -> follows forearm; palm + digits built along -Y
    addMesh(palmGeo, M.obsL, wrist, [0, -4, 0], [0, 0, 0], [1.08, 0.95, 0.86], 1.08, 'clawPalm');
    addMesh(coinGeo, coinMat, wrist, [0, -4, 12.0], [0, 0, 0], [5.6, 5.6, 1.6], 1.14, 'clawCoin');
    const digits = [];
    const xs = [-9.5, 0, 9.5];
    for (let i = 0; i < 3; i++) {
      const dg = new THREE.Group(); dg.position.set(xs[i], -10, 3.5); wrist.add(dg);
      addMesh(fingerGeo, M.obsL, dg, [0, 0, 0], [0, 0, 0], 1, 1.14, 'finger' + i);
      addMesh(clawTipGeo, M.gold, dg, [0, -28.5, 0], [0, 0, 0], [1, 1, 0.82], 1.12, 'claw' + i);
      digits.push({ grp: dg, baseZ: (i - 1) * 0.34, kind: 'finger', ph: i * 1.3 + (s > 0 ? 0 : 2) });
    }
    const th = new THREE.Group(); th.position.set(-s * 12.5, -2, 5); wrist.add(th);
    addMesh(fingerGeo, M.obsL, th, [0, 0, 0], [0, 0, 0], [1.08, 0.85, 1.08], 1.14, 'thumb');
    addMesh(clawTipGeo, M.gold, th, [0, -23.5, 0], [0, 0, 0], [1.1, 0.86, 0.9], 1.12, 'thumbClaw');
    digits.push({ grp: th, baseZ: -s * 0.95, kind: 'thumb', ph: 2.2 + (s > 0 ? 0 : 1.1) });
    return { root, elbow, wrist, digits, side: s, L1: LOW_L1, L2: LOW_L2 };
  }
  const lowR = buildLowerArm(1);
  const lowL = buildLowerArm(-1);

  // ==========================================================================
  // RIBBON SYSTEM — flags, cape mantle, red-tape tentacles
  // ==========================================================================
  function makeRibbon(N, mat, widthCols = 3) {
    const cols = 3, rows = N + 1;
    const pos = new Float32Array(rows * cols * 3);
    const uv = new Float32Array(rows * cols * 2);
    const idx = [];
    for (let i = 0; i < rows; i++) {
      for (let c = 0; c < cols; c++) {
        const k = (i * cols + c) * 2;
        uv[k] = c / (cols - 1); uv[k + 1] = 1 - i / N;
        if (i < N && c < cols - 1) {
          const a = i * cols + c, b = a + 1, d = (i + 1) * cols + c, e = d + 1;
          idx.push(a, d, b, b, d, e);
        }
      }
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geom.setIndex(idx);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
  const _rPts = [], _rT = new THREE.Vector3(), _rS = new THREE.Vector3(), _rN = new THREE.Vector3(), _rRef = new THREE.Vector3(0, 0, 1), _rQ = new THREE.Quaternion(), _rV = new THREE.Vector3();
  for (let i = 0; i <= 24; i++) _rPts.push(new THREE.Vector3());

  function updateRibbon(rib, evalFn, widthFn, twistAmp, phase, time, bulge = 1.0) {
    const { N, mesh } = rib;
    const geom = mesh.geometry;
    const arr = geom.attributes.position.array;
    for (let i = 0; i <= N; i++) evalFn(i / N, _rPts[i], time);
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const p = _rPts[i];
      const prev = _rPts[Math.max(0, i - 1)], next = _rPts[Math.min(N, i + 1)];
      _rT.subVectors(next, prev);
      if (_rT.lengthSq() < 1e-8) _rT.set(0, -1, 0); else _rT.normalize();
      _rS.crossVectors(_rT, _rRef);
      if (_rS.lengthSq() < 1e-6) _rS.set(1, 0, 0); else _rS.normalize();
      _rN.crossVectors(_rS, _rT).normalize();
      if (twistAmp) {
        const ang = twistAmp * Math.sin(t * 5.2 + phase * 1.3 - time * 2.1) * t;
        _rQ.setFromAxisAngle(_rT, ang);
        _rS.applyQuaternion(_rQ); _rN.applyQuaternion(_rQ);
      }
      const w = widthFn(t);
      const b = bulge * w * 0.1 * (0.6 + 0.4 * Math.sin(t * 8 + phase));
      // col 0: -side, col 1: center (bulged), col 2: +side
      const base = i * 9;
      arr[base] = p.x - _rS.x * w * 0.5; arr[base + 1] = p.y - _rS.y * w * 0.5; arr[base + 2] = p.z - _rS.z * w * 0.5;
      arr[base + 3] = p.x + _rN.x * b; arr[base + 4] = p.y + _rN.y * b; arr[base + 5] = p.z + _rN.z * b;
      arr[base + 6] = p.x + _rS.x * w * 0.5; arr[base + 7] = p.y + _rS.y * w * 0.5; arr[base + 8] = p.z + _rS.z * w * 0.5;
    }
    geom.attributes.position.needsUpdate = true;
  }

  // Flags & cape mantle mounted on torsoPivot (local torso space)
  const flagDefs = [
    // left wing (extends out/down to -X)
    { A: [-52, 100, -14], ox: -0.96, oy: 0.42, len: 128, down: 0.52, back: -0.20, w: 28, phase: 0.2, amp: 12, twist: -1.0 },
    { A: [-58, 86, -16], ox: -0.90, oy: 0.0, len: 134, down: 0.72, back: -0.23, w: 28, phase: 1.5, amp: 13, twist: -1.25 },
    { A: [-44, 73, -18], ox: -0.78, oy: -0.18, len: 102, down: 0.78, back: -0.26, w: 24, phase: 2.6, amp: 11, twist: -0.9 },
    // right wing
    { A: [52, 100, -14], ox: 0.96, oy: 0.43, len: 126, down: 0.50, back: -0.20, w: 28, phase: 0.8, amp: 12, twist: 1.0 },
    { A: [58, 86, -16], ox: 0.90, oy: 0.02, len: 136, down: 0.70, back: -0.23, w: 28, phase: 2.1, amp: 13, twist: 1.25 },
    { A: [44, 73, -18], ox: 0.78, oy: -0.18, len: 100, down: 0.80, back: -0.26, w: 24, phase: 3.2, amp: 11, twist: 0.9 },
    // big back mantle panels
    { A: [-20, 99, -30], ox: -0.56, oy: 0.10, len: 136, down: 0.84, back: -0.14, w: 50, phase: 0.5, amp: 12, twist: -0.5 },
    { A: [20, 99, -30], ox: 0.56, oy: 0.10, len: 140, down: 0.84, back: -0.14, w: 50, phase: 2.4, amp: 12, twist: 0.5 },
  ];
  const flags = flagDefs.map((d, i) => {
    const N = 12;
    const mesh = makeRibbon(N, flagMat); mesh.name = 'flagRibbon' + i; torsoPivot.add(mesh);
    const evalFn = (t, out, time) => {
      const w = cur.cape;
      const amp = d.amp * (0.55 + 0.62 * w);
      const wy = Math.sin(t * 5.0 + d.phase - time * (1.9 + 0.8 * w)) * amp * t + Math.sin(t * 8.4 + d.phase * 1.7 - time * 3.0) * amp * 0.34 * t;
      const wz = Math.cos(t * 4.2 + d.phase * 0.8 - time * (1.6 + 0.6 * w)) * amp * 0.75 * t;
      out.set(
        d.A[0] + d.ox * d.len * t + Math.sin(t * 3.1 + d.phase - time * 1.3) * amp * 0.22 * t,
        d.A[1] + d.oy * d.len * t - d.down * d.len * Math.pow(t, 1.32) + wy,
        d.A[2] + d.back * d.len * t + wz,
      );
    };
    const widthFn = (t) => d.w * (0.66 + 0.52 * Math.sin(PI * Math.min(1, t * 1.06))) * (1 - 0.18 * t);
    return { mesh, N, d, evalFn, widthFn };
  });

  // Red tape tentacles: 4 ribbon splines anchored around lower back / hips in torso space
  const tentDefs = [
    { s: 1, high: true, A: [24, 6, -22], C1: [70, -12, -60], C2: [148, 26, -30], C3: [150, 88, 34], phase: 0.4, w: 11.5 },
    { s: 1, high: false, A: [34, -2, -14], C1: [82, -44, -34], C2: [146, -68, 18], C3: [122, -42, 74], phase: 2.0, w: 12.5 },
    { s: -1, high: true, A: [-24, 6, -22], C1: [-72, -8, -58], C2: [-152, 34, -26], C3: [-146, 94, 30], phase: 1.5, w: 11.5 },
    { s: -1, high: false, A: [-34, -2, -14], C1: [-82, -46, -34], C2: [-150, -70, 16], C3: [-128, -46, 78], phase: 3.0, w: 12.5 },
  ];
  function tentPoint(def, t, time, out) {
    const s = def.s;
    const sl = cur.tentSlam; // + slam down/forward, - lift/coil up/back
    const slP = Math.max(0, sl), slN = Math.max(0, -sl);
    const c1 = def.C1, c2 = def.C2, c3 = def.C3;
    const o1x = 0, o1y = -10 * slP + 10 * slN, o1z = 22 * slP - 28 * slN;
    const o2x = s * (6 * slP + 6 * slN), o2y = (def.high ? -32 : -30) * slP + 38 * slN, o2z = (def.high ? 72 : 58) * slP - 34 * slN;
    const o3x = s * (10 * slP + 8 * slN), o3y = (def.high ? -74 : -20) * slP + 56 * slN, o3z = (def.high ? 98 : 96) * slP - 32 * slN;
    const u = 1 - t;
    const bx = u * u * u * def.A[0] + 3 * u * u * t * (c1[0] + o1x) + 3 * u * t * t * (c2[0] + o2x) + t * t * t * (c3[0] + o3x);
    const by = u * u * u * def.A[1] + 3 * u * u * t * (c1[1] + o1y) + 3 * u * t * t * (c2[1] + o2y) + t * t * t * (c3[1] + o3y);
    const bz = u * u * u * def.A[2] + 3 * u * u * t * (c1[2] + o1z) + 3 * u * t * t * (c2[2] + o2z) + t * t * t * (c3[2] + o3z);
    const k = Math.pow(t, 0.85) * cur.tentAmp;
    const wx = Math.sin(t * 5.3 + def.phase - time * 2.2) * 9 * k;
    const wy = Math.cos(t * 4.6 + def.phase * 1.3 - time * 1.9) * 11 * k;
    const wz = Math.sin(t * 5.9 + def.phase * 0.7 - time * 2.5) * 12 * k;
    const droop = cur.tentDroop * t * t;
    out.set(bx + wx + s * 14 * droop, by + wy - 62 * droop, bz + wz + 14 * droop);
    return out;
  }
  const tentacles = tentDefs.map((def, i) => {
    const N = 20;
    const mesh = makeRibbon(N, tapeMat); mesh.name = 'tapeTentacle' + i; torsoPivot.add(mesh);
    const evalFn = (t, out, time) => tentPoint(def, t, time, out);
    const widthFn = (t) => def.w * (0.78 + 0.34 * Math.sin(PI * t)) * (1 - 0.12 * t);
    const bill = addMesh(new THREE.PlaneGeometry(28, 14), billMats[i % 3], torsoPivot, [0, 0, 0], [0, 0, 0], 1, 0, 'tentBill' + i);
    return { mesh, N, def, evalFn, widthFn, bill, mats: bill.material };
  });

  // ==========================================================================
  // AURA / FX — halo, ground circles, beam, flames, smoke, coins, notes, dust, shadow
  // ==========================================================================
  // own blob shadow
  const shadow = blobShadow(150, 64, 0.45, 1.2);
  shadow.name = 'blobShadow'; group.add(shadow);

  // halo plane behind torso
  const haloMat = basicMat(0xffffff, { map: haloTex, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  haloMat.color.copy(HALO_BASE_COLOR);
  const haloPlane = addMesh(planeGeo, haloMat, torsoPivot, [0, 92, -36], [0, 0, 0], [240, 240, 1], 0, 'halo');
  haloPlane.renderOrder = -2;
  const haloRingMat = basicMat(0xffd24a, { transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const haloRing = addMesh(new THREE.TorusGeometry(68, 1.35, 5, 40), haloRingMat, torsoPivot, [0, 92, -31], [0, 0, 0], 1, 0, 'haloRing');
  const haloRing2 = addMesh(new THREE.TorusGeometry(78, 0.7, 4, 18, PI * 1.5), basicMat(0xd7ff5c, { transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), torsoPivot, [0, 92, -32], [0, 0, 1.3], 1, 0, 'haloRing2');

  // ground FX planes (root space, never move group)
  const castRingMat = basicMat(0xffd45a, { map: runeTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const castRing = addMesh(planeGeo, castRingMat, group, [0, 2.4, 28], [-PI / 2, 0, 0], [336, 336, 1], 0, 'castRing');
  castRing.renderOrder = 2;
  const exposeGroundMat = basicMat(0xd7ff5c, { map: coreRingTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const exposeGround = addMesh(planeGeo, exposeGroundMat, group, [0, 2.9, 14], [-PI / 2, 0, 0], [330, 330, 1], 0, 'exposeGround');
  exposeGround.renderOrder = 3;
  const spawnRingMat = basicMat(0xc99cff, { map: runeTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const spawnRing = addMesh(planeGeo, spawnRingMat, group, [0, 3.1, 8], [-PI / 2, 0, 0], [320, 320, 1], 0, 'spawnRing');
  spawnRing.renderOrder = 3;
  const slamDecalMat = basicMat(0xffb03a, { map: shockTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const slamDecal = addMesh(new THREE.PlaneGeometry(1, 1), slamDecalMat, group, [20, 3.3, 128], [-PI / 2, 0, 0.15], [330, 290, 1], 0, 'slamDecal');
  slamDecal.renderOrder = 4;
  const slamRingMat = basicMat(0xffd24a, { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const slamRing = addMesh(new THREE.RingGeometry(0.84, 1.0, 56), slamRingMat, group, [20, 3.7, 128], [-PI / 2, 0, 0], [60, 60, 1], 0, 'slamRing');
  slamRing.renderOrder = 5;

  // chest beam (laser / sweep)
  const beamGroup = new THREE.Group(); beamGroup.name = 'beam'; beamGroup.position.set(0, 82, 56); torsoPivot.add(beamGroup); beamGroup.visible = false;
  const beamGeos = [
    (() => { const g = new THREE.CylinderGeometry(24, 27, 1, 10, 1, true); g.rotateX(PI / 2); g.translate(0, 0, 0.5); return g; })(),
    (() => { const g = new THREE.CylinderGeometry(12.5, 14.5, 1, 10, 1, true); g.rotateX(PI / 2); g.translate(0, 0, 0.5); return g; })(),
    (() => { const g = new THREE.CylinderGeometry(5.6, 7, 1, 10, 1, true); g.rotateX(PI / 2); g.translate(0, 0, 0.5); return g; })(),
  ];
  const beamMats = [
    basicMat(0xb9ff3c, { transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    basicMat(0xffe46a, { transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    basicMat(0xfdffd6, { transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
  ];
  const beamMeshes = beamGeos.map((g, i) => { const m = new THREE.Mesh(g, beamMats[i]); m.frustumCulled = false; beamGroup.add(m); return m; });
  const chargeOrbMat = basicMat(0xf4ffb0, { transparent: true, opacity: 0.95, toneMapped: false });
  const chargeOrb = addMesh(new THREE.IcosahedronGeometry(1, 1), chargeOrbMat, torsoPivot, [0, 82, 57], [0, 0, 0], 1, 0, 'chargeOrb');
  chargeOrb.visible = false;
  const chargeGlow = makeGlowSprite(0xd7ff5c, 150, 0, true);
  chargeGlow.position.set(0, 82, 60); torsoPivot.add(chargeGlow);

  // roar flames (mouth + sides + shoulders), additive planes facing +Z
  const flames = [];
  const flameDefs = [
    { parent: headGroup, pos: [0, 32, 34], w: 40, h: 118, ph: 0.0, tilt: 0.0 },
    { parent: headGroup, pos: [-16, 23, 31], w: 28, h: 78, ph: 1.4, tilt: 0.34 },
    { parent: headGroup, pos: [16, 23, 31], w: 28, h: 78, ph: 2.5, tilt: -0.34 },
    { parent: torsoPivot, pos: [-78, 112, -16], w: 44, h: 92, ph: 0.7, tilt: 0.26 },
    { parent: torsoPivot, pos: [78, 112, -16], w: 44, h: 92, ph: 2.0, tilt: -0.26 },
  ];
  for (let i = 0; i < flameDefs.length; i++) {
    const d = flameDefs[i];
    const fm = addMesh(planeUpGeo, flameMat.clone(), d.parent, d.pos, [0, 0, d.tilt], [d.w, d.h, 1], 0, 'flame' + i);
    fm.visible = false; fm.renderOrder = 6;
    flames.push({ mesh: fm, ...d });
  }

  // spawn smoke puffs
  const smokeMatA = toonMat(0x7c69a8, { transparent: true, opacity: 0.8, depthWrite: false, emissive: 0x241a3e, emissiveIntensity: 0.6 });
  const smokeMatB = toonMat(0xc2afdf, { transparent: true, opacity: 0.7, depthWrite: false, emissive: 0x32264e, emissiveIntensity: 0.6 });
  const smokePuffs = [];
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TAU + 0.4;
    const r = 58 + (i % 3) * 26;
    const sp = addMesh(smokeGeo, i % 2 ? smokeMatA : smokeMatB, group, [Math.cos(a) * r, 10, Math.sin(a) * r], [i * 0.7, i * 1.3, i * 0.4], 1, 0, 'spawnSmoke' + i);
    sp.visible = false; sp.renderOrder = 1;
    smokePuffs.push({ mesh: sp, a, r, ph: i * 1.1, tier: i % 3, spin: 0.25 + (i % 4) * 0.12 });
  }

  // orbiting coins (group space)
  const orbitCoins = [];
  {
    const defs = [
      { r: 104, y: 70, sp: 0.55, ph: 0.2, tilt: 0.12, size: 6.8 },
      { r: 132, y: 138, sp: -0.44, ph: 1.8, tilt: -0.08, size: 8.0 },
      { r: 92, y: 208, sp: 0.62, ph: 3.1, tilt: 0.1, size: 6.2 },
      { r: 142, y: 252, sp: -0.36, ph: 4.4, tilt: -0.14, size: 7.4 },
      { r: 118, y: 300, sp: 0.48, ph: 5.2, tilt: 0.06, size: 6.6 },
      { r: 154, y: 44, sp: -0.5, ph: 2.6, tilt: 0.16, size: 7.2 },
    ];
    for (const d of defs) {
      const m = addMesh(coinGeo, coinMat, group, [0, 0, 0], [0, 0, 0], [d.size, d.size, 2.4], 0, 'orbitCoin');
      orbitCoins.push({ mesh: m, ...d });
    }
  }

  // floating banknotes (group space)
  const floatNotes = [];
  {
    const defs = [
      { r: 112, y: 92, sp: 0.36, ph: 0.4, tilt: 0.3, size: 30, mat: 0 },
      { r: 136, y: 168, sp: -0.3, ph: 1.9, tilt: -0.25, size: 34, mat: 1 },
      { r: 96, y: 242, sp: 0.42, ph: 3.2, tilt: 0.2, size: 28, mat: 2 },
      { r: 148, y: 290, sp: -0.26, ph: 4.1, tilt: -0.3, size: 30, mat: 0 },
      { r: 126, y: 30, sp: 0.3, ph: 5.4, tilt: 0.4, size: 32, mat: 1 },
      { r: 70, y: 330, sp: 0.34, ph: 2.3, tilt: -0.2, size: 27, mat: 2 },
    ];
    for (const d of defs) {
      const m = addMesh(new THREE.PlaneGeometry(1, 0.5), billMats[d.mat], group, [0, 0, 0], [0, 0, 0], [d.size, d.size, 1], 0, 'floatNote');
      m.frustumCulled = false;
      floatNotes.push({ mesh: m, ...d });
    }
  }

  // aura dust points (group space)
  const DUST_N = 110;
  const dustRng = mulberry32(0xD057);
  const dustBase = [];
  const dustPos = new Float32Array(DUST_N * 3);
  const dustCol = new Float32Array(DUST_N * 3);
  {
    const pal = [[1.0, 0.8, 0.3], [0.82, 1.0, 0.36], [1.0, 0.48, 0.18], [0.82, 0.35, 0.28], [1.0, 0.92, 0.62]];
    for (let i = 0; i < DUST_N; i++) {
      const c = pal[(dustRng() * pal.length) | 0];
      dustCol[i * 3] = c[0]; dustCol[i * 3 + 1] = c[1]; dustCol[i * 3 + 2] = c[2];
      dustBase.push({ a: dustRng() * TAU, r: 66 + dustRng() * 122, y: dustRng() * 350, sp: (0.14 + dustRng() * 0.34) * (dustRng() < 0.5 ? 1 : -1), rise: 8 + dustRng() * 22, ph: dustRng() * TAU, bob: 5 + dustRng() * 14 });
    }
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
  const dustMat = new THREE.PointsMaterial({ size: 9.5, map: glowTexture(), vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false; dust.name = 'auraDust'; group.add(dust);

  // extra ambient ground embers? (kept in dust) -------------------------------------------------

  // ==========================================================================
  // POSE SYSTEM
  // ==========================================================================
  const NUM_KEYS = [
    'bodyX', 'bodyY', 'bodyZ', 'torsoRotX', 'torsoRotY', 'torsoRotZ', 'headRotX', 'headRotY', 'headRotZ',
    'jaw', 'clawSpread', 'clawCurl', 'core', 'ribsOpen', 'halo', 'cape', 'aura', 'tentAmp', 'tentSlam', 'tentDroop',
    'castRing', 'exposeRing', 'slamImpact', 'smoke', 'spawnRing', 'beam', 'beamYaw', 'charge', 'flame', 'eyeGlow', 'enrage',
  ];
  const ARR_KEYS = ['gHand', 'gPole', 'gRot', 'tHand', 'tPole', 'tRot', 'cRHand', 'cRPole', 'cLHand', 'cLPole', 'footL', 'footR'];
  const idlePose = (time, enraged) => {
    const br = Math.sin(time * 1.32), br2 = Math.sin(time * 1.32 - 0.7);
    const p = {
      bodyX: 0, bodyY: -2 + br * 3.0, bodyZ: 0,
      torsoRotX: -0.012 + 0.014 * br, torsoRotY: Math.sin(time * 0.52) * 0.036, torsoRotZ: Math.sin(time * 0.68 + 0.4) * 0.018,
      headRotX: 0.03 + 0.025 * Math.sin(time * 1.08 + 1.0), headRotY: Math.sin(time * 0.6) * 0.075, headRotZ: Math.sin(time * 0.5 + 0.6) * 0.02,
      jaw: 0.18 + 0.07 * Math.sin(time * 1.32 + 0.5),
      clawSpread: 1.0 + 0.08 * Math.sin(time * 1.7), clawCurl: 0.34 + 0.08 * Math.sin(time * 1.9 + 0.8),
      core: 1.0 + 0.09 * Math.sin(time * 3.1) + 0.045 * Math.sin(time * 6.6), ribsOpen: 0, halo: 0.42 + 0.06 * Math.sin(time * 1.7),
      cape: 0.42 + 0.10 * Math.sin(time * 1.55), aura: 0.46 + 0.08 * Math.sin(time * 2.0),
      tentAmp: 1.0 + 0.14 * Math.sin(time * 1.8), tentSlam: 0, tentDroop: 0,
      castRing: 0, exposeRing: 0, slamImpact: 0, smoke: 0, spawnRing: 0, beam: 0, beamYaw: 0, charge: 0, flame: 0, eyeGlow: 1.0, enrage: 0,
      gHand: [126 + 2.0 * br, 72 + 3.4 * br2, 26], gPole: [1, -0.35, -0.35], gRot: [0.06 + 0.03 * Math.sin(time * 1.1), -0.12 + 0.05 * Math.sin(time * 0.8), -0.24 + 0.05 * Math.sin(time * 1.15)],
      tHand: [-124 - 2.0 * br, 84 + 3.2 * br2, 24], tPole: [-1, -0.35, -0.35], tRot: [0.04 + 0.03 * Math.sin(time * 1.02 + 1), 0.10 + 0.04 * Math.sin(time * 0.9), 0.24 + 0.05 * Math.sin(time * 1.2 + 0.5)],
      cRHand: [108 + 3.0 * Math.sin(time * 1.6), 16 + 5.0 * Math.sin(time * 1.5 + 0.4), 32 + 4.0 * Math.sin(time * 1.25 + 1.0)], cRPole: [1, -0.25, -0.5],
      cLHand: [-108 - 3.0 * Math.sin(time * 1.6 + 0.5), 16 + 5.0 * Math.sin(time * 1.5 + 1.3), 32 + 4.0 * Math.sin(time * 1.25 + 2.0)], cLPole: [-1, -0.25, -0.5],
      footL: [-44, 15, 4], footR: [44, 15, 4],
    };
    if (enraged) {
      p.core += 0.22; p.aura += 0.28; p.halo += 0.12; p.cape += 0.14; p.tentAmp += 0.25; p.eyeGlow = 1.25; p.enrage = 1;
      p.gRot[0] += 0.04; p.tRot[0] += 0.04;
    }
    return p;
  };
  const setArr = (p, k, v) => { p[k] = [v[0], v[1], v[2]]; };
  const mixTo = (p, k, target, kk) => { const a = p[k]; p[k] = [lerp(a[0], target[0], kk), lerp(a[1], target[1], kk), lerp(a[2], target[2], kk)]; };

  function buildTarget(e, time) {
    let anim = e.anim || 'idle';
    let kind = e.attackKind || '';
    const enraged = !!(e.enraged || e.rage);
    let exposedT = Number(e.exposedT) || 0;
    // aliases (robust to callers passing anim directly as the attack)
    if (anim === 'cast' || anim === 'summon') { kind = anim; anim = 'attack'; }
    else if (anim === 'rain') { anim = 'attack'; kind = 'rain'; }
    else if (anim === 'laser' || anim === 'sweep') { kind = anim; anim = 'attack'; }
    else if (anim === 'roar' || anim === 'phase') anim = 'roar';
    else if (anim === 'teleport') anim = 'spawn';
    else if (anim === 'stunned') anim = 'stagger';
    if (anim === 'attack' || anim === 'windup') {
      if (!kind) kind = anim === 'attack' ? 'slam' : 'slam';
    }
    const p = idlePose(time, enraged);
    let tl = null;
    if (e.animT !== undefined && e.animT !== null && Number.isFinite(Number(e.animT))) tl = Number(e.animT);
    const t = tl === null ? 0.6 : clamp(tl, 0, 1);
    const wob = Math.sin(time * 2.1) * 0.04;

    const applyStagger = () => {
      const sh = Math.sin(time * 2.2), shf = Math.sin(time * 8.5);
      p.bodyX = 0; p.bodyY = -30 + sh * 1.5; p.bodyZ = 3;
      p.torsoRotX = 0.34 + sh * 0.018; p.torsoRotY = 0.02 * Math.sin(time * 1.1); p.torsoRotZ = 0.04 * Math.sin(time * 1.7);
      p.headRotX = 0.27 + 0.04 * Math.sin(time * 1.9); p.headRotY = 0.05 * Math.sin(time * 0.8); p.headRotZ = 0.05 * Math.sin(time * 1.4);
      p.jaw = 0.42 + 0.16 * Math.sin(time * 5.2);
      p.gHand = [60, 27, 57]; p.gPole = [1, 0.25, 0.3]; p.gRot = [1.82 + 0.03 * shf, -0.15, -0.12];
      p.tHand = [-102, 42, 30]; p.tPole = [-1, -0.1, -0.25]; p.tRot = [0.52, 0.15, 0.72];
      p.cRHand = [92, 8, 48]; p.cRPole = [1, -0.1, -0.2]; p.cRHand[1] += 2 * sh;
      p.cLHand = [-92, 8, 48]; p.cLPole = [-1, -0.1, -0.2]; p.cLHand[1] += 2 * sh;
      p.clawSpread = 0.88; p.clawCurl = 0.62;
      p.core = 2.15 + 0.22 * Math.sin(time * 9.0) + 0.10 * Math.sin(time * 22.0);
      p.ribsOpen = 1; p.exposeRing = 1; p.halo = 0.42 + 0.08 * Math.sin(time * 1.5); p.aura = 0.82 + 0.12 * Math.sin(time * 2.6);
      p.cape = 0.22; p.tentDroop = 1.0; p.tentSlam = 0.12; p.tentAmp = 0.45;
      p.eyeGlow = 0.58 + 0.16 * Math.sin(time * 2.4); p.enrage = enraged ? 1 : 0;
      // pos during stagger
      p.footL = [-50, 15, 8]; p.footR = [48, 15, -4];
    };

    if (anim === 'spawn') {
      const up = easeInOut(clamp(t / 0.86, 0, 1));
      const c = 1 - up;
      // layering crouch over idle
      p.bodyY = p.bodyY - 46 * c;
      p.torsoRotX = p.torsoRotX + 0.28 * c; p.torsoRotZ = p.torsoRotZ + 0.03 * Math.sin(time * 3) * c;
      p.headRotX = p.headRotX + 0.20 * c; p.headRotY *= 0.5;
      mixTo(p, 'gHand', [110, 46, 48], c); mixTo(p, 'gPole', [1, -0.2, 0.15], c); mixTo(p, 'gRot', [0.92, -0.12, -0.45], c);
      mixTo(p, 'tHand', [-110, 52, 44], c); mixTo(p, 'tPole', [-1, -0.2, 0.15], c); mixTo(p, 'tRot', [0.85, 0.12, 0.55], c);
      mixTo(p, 'cRHand', [102, 15, 49], c); mixTo(p, 'cLHand', [-102, 15, 49], c);
      p.cRHand[1] += 4 * Math.sin(time * 5 + 0.5) * up; p.cLHand[1] += 4 * Math.sin(time * 5 + 1.9) * up;
      p.clawSpread = 0.9 + 0.55 * up; p.clawCurl = 0.62 - 0.25 * up;
      p.core = lerp(0.78, p.core + 0.1, up) + 0.12 * Math.sin(time * 8) * c;
      p.halo = lerp(0.2, 0.55, up); p.cape = lerp(0.85, 0.55, up); p.aura = lerp(0.9, 0.5, up);
      p.tentAmp = 1.35; p.tentSlam = -0.25 * c; p.tentDroop = 0.4 * c;
      p.smoke = clamp(Math.sin(PI * clamp(t / 0.96, 0, 1)) * 1.35, 0, 1);
      p.spawnRing = clamp(t / 0.12, 0, 1) * (1 - clamp((t - 0.62) / 0.34, 0, 1));
      p.footL = [-54, 15, 6]; p.footR = [54, 15, 2];
      return p;
    }

    if (anim === 'hit' && exposedT <= 0) {
      p.bodyX = -7; p.bodyY = p.bodyY - 3; p.bodyZ = -6;
      p.torsoRotX = -0.17; p.torsoRotY = 0.08; p.torsoRotZ = 0.06;
      p.headRotX = -0.16; p.headRotZ = 0.08; p.headRotY = -0.06;
      p.jaw = 0.46;
      p.gHand = [117, 82, 17]; p.gRot = [0.12, -0.15, -0.37];
      p.tHand = [-113, 94, 11]; p.tRot = [0.1, 0.12, 0.36];
      p.cRHand = [104, 24, 38]; p.cLHand = [-104, 24, 38];
      p.clawSpread = 0.8; p.clawCurl = 0.5;
      p.core = 0.85 + 0.1 * Math.sin(time * 14); p.halo = 0.25; p.aura = 0.34; p.cape = 0.52; p.tentAmp = 0.7; p.eyeGlow = 0.72;
      return p;
    }

    if (anim === 'stagger' || exposedT > 0) {
      applyStagger();
      return p;
    }

    if (anim === 'roar') {
      const sh = Math.sin(time * 36) * 0.7, sh2 = Math.sin(time * 31 + 1.2) * 0.7;
      p.bodyX = 0; p.bodyY = 2 + 1.5 * Math.sin(time * 2.2); p.bodyZ = 0;
      p.torsoRotX = -0.14; p.torsoRotY = 0.02 * Math.sin(time * 1.3); p.torsoRotZ = 0.02 * Math.sin(time * 2.2) + sh * 0.005;
      p.headRotX = -0.43 + 0.025 * Math.sin(time * 5); p.headRotY = 0.055 * Math.sin(time * 1.4); p.headRotZ = 0.035 * Math.sin(time * 2.5);
      p.jaw = 1.0;
      p.gHand = [140, 84 + 2 * Math.sin(time * 3), 20]; p.gPole = [1, 0.18, -0.22]; p.gRot = [-0.15 + 0.04 * Math.sin(time * 2.2), 0.1, -0.68 + 0.04 * Math.sin(time * 2.8)];
      p.tHand = [-138, 104 - 2 * Math.sin(time * 3), 16]; p.tPole = [-1, 0.18, -0.22]; p.tRot = [-0.1 + 0.04 * Math.sin(time * 2.4), -0.1, 0.56 + 0.04 * Math.sin(time * 2.6)];
      p.cRHand = [128 + 2 * sh, 27 + 3 * Math.sin(time * 6), 27]; p.cRPole = [1, -0.1, -0.4];
      p.cLHand = [-128 - 2 * sh2, 27 + 3 * Math.sin(time * 6 + 1), 27]; p.cLPole = [-1, -0.1, -0.4];
      p.clawSpread = 1.45 + 0.1 * Math.sin(time * 7); p.clawCurl = 0.16;
      p.core = 1.78 + 0.15 * Math.sin(time * 7.5); p.ribsOpen = 0.42; p.halo = 1.0; p.cape = 1.55; p.aura = 1.42;
      p.tentAmp = 1.75; p.tentSlam = -0.25; p.tentDroop = 0;
      p.flame = 1.0; p.castRing = 0.55; p.eyeGlow = 1.45; p.enrage = Math.max(p.enrage, 0.6);
      p.footL = [-50, 15, 4]; p.footR = [50, 15, 4];
      return p;
    }

    if (anim === 'walk') {
      const ph = (tl !== null && tl !== 0 ? tl : time * 0.52) * TAU;
      const sw = Math.sin(ph), cw = Math.cos(ph);
      const liftL = Math.max(0, cw), liftR = Math.max(0, -cw);
      const stomp = Math.abs(cw);
      p.bodyX = sw * 6.5; p.bodyY = -7 + 8.5 * stomp; p.bodyZ = 0;
      p.torsoRotX = 0.055 + 0.022 * Math.sin(ph * 2); p.torsoRotY = sw * 0.07; p.torsoRotZ = -sw * 0.055;
      p.headRotX = 0.02 - 0.016 * Math.sin(ph * 2 + 0.4); p.headRotY = -sw * 0.05; p.headRotZ = sw * 0.028;
      p.footL = [-46, 15 + liftL * 15, 3 + sw * 24];
      p.footR = [46, 15 + liftR * 15, 3 - sw * 24];
      p.gHand = [126 + sw * 4, 73 + 4.5 * Math.sin(ph * 2 + 0.7), 26]; p.gRot = [0.06 + sw * 0.05, -0.12, -0.24 - sw * 0.045];
      p.tHand = [-124 + sw * 4, 84 + 4.0 * Math.sin(ph * 2 + 1.5), 24]; p.tRot = [0.04 - sw * 0.05, 0.10, 0.24 - sw * 0.045];
      p.cRHand = [108 - sw * 5, 18 + 5 * Math.sin(ph * 2 + 0.4), 33 + sw * 5]; p.cLHand = [-108 - sw * 5, 18 - 5 * Math.sin(ph * 2 + 0.4), 33 - sw * 5];
      p.clawSpread = 1.0 + 0.12 * Math.sin(ph * 2); p.clawCurl = 0.36;
      p.core = 1.04 + 0.08 * Math.sin(time * 3.4 + ph); p.halo = 0.46 + 0.06 * Math.sin(ph * 2); p.cape = 0.62 + 0.14 * Math.sin(ph * 2 + 0.5);
      p.aura = 0.6 + 0.1 * Math.sin(ph * 2); p.tentAmp = 1.25; p.tentSlam = sw * 0.07;
      p.jaw = 0.2 + 0.06 * Math.sin(ph * 2);
      return p;
    }

    if (anim === 'windup') {
      const prog = easeOutCubic(clamp(t, 0, 1));
      const tr = Math.sin(time * 30) * 0.6;
      p.bodyY = -2 - 9 * prog; p.bodyX = -2 * prog; p.bodyZ = -3 * prog;
      p.torsoRotX = -0.02 - 0.10 * prog; p.torsoRotY = 0.02 + 0.05 * prog; p.torsoRotZ = 0.015;
      p.headRotX = 0.02 - 0.05 * prog; p.jaw = 0.28 + 0.14 * prog;
      p.core = 1.0 + 0.42 * prog + 0.08 * Math.sin(time * 6); p.halo = 0.45 + 0.25 * prog; p.cape = 0.52 + 0.38 * prog; p.aura = 0.55 + 0.35 * prog;
      p.tentAmp = 1.1 + 0.5 * prog; p.charge = 0; p.exposeRing = 0;
      if (kind === 'slam') {
        mixTo(p, 'gHand', [98, 141 + tr, -19], prog); mixTo(p, 'gPole', [1, 0.12, -0.5], prog); mixTo(p, 'gRot', [-1.0, -0.1, -0.3], prog);
        mixTo(p, 'tHand', [-126, 104, 9], prog); mixTo(p, 'tPole', [-1, 0.0, -0.3], prog); mixTo(p, 'tRot', [-0.15, 0.1, 0.6], prog);
        mixTo(p, 'cRHand', [120, 25, 28], prog); mixTo(p, 'cLHand', [-120, 25, 28], prog);
        p.tentSlam = -0.55 * prog; p.clawSpread = 1.0 + 0.25 * prog; p.clawCurl = 0.25;
      } else if (kind === 'tentacle') {
        mixTo(p, 'gHand', [134, 112, 10], prog); mixTo(p, 'gPole', [1, 0.1, -0.35], prog); mixTo(p, 'gRot', [-0.12, 0.0, -0.74], prog);
        mixTo(p, 'tHand', [-134, 114, 8], prog); mixTo(p, 'tPole', [-1, 0.1, -0.35], prog); mixTo(p, 'tRot', [-0.12, 0.0, 0.76], prog);
        mixTo(p, 'cRHand', [122, 52, 22], prog); mixTo(p, 'cLHand', [-122, 52, 22], prog);
        p.tentSlam = -0.72 * prog; p.tentAmp = 1.2 + 0.6 * prog; p.tentDroop = 0; p.clawSpread = 1.1 + 0.35 * prog; p.clawCurl = 0.1;
        p.torsoRotX = -0.02 - 0.13 * prog;
      } else if (kind === 'laser' || kind === 'sweep') {
        mixTo(p, 'gHand', [138, 86, 8], prog); mixTo(p, 'gPole', [1, 0.15, -0.3], prog); mixTo(p, 'gRot', [0.25, 0.0, -0.8], prog);
        mixTo(p, 'tHand', [-138, 92, 8], prog); mixTo(p, 'tPole', [-1, 0.15, -0.3], prog); mixTo(p, 'tRot', [0.22, 0.0, 0.8], prog);
        mixTo(p, 'cRHand', [116, 24, 30], prog); mixTo(p, 'cLHand', [-116, 24, 30], prog);
        p.core = 1.25 + 0.8 * prog + 0.12 * Math.sin(time * 14); p.ribsOpen = 0.1 + 0.38 * prog; p.castRing = 0.25 + 0.6 * prog;
        p.charge = 0.25 + 0.75 * clamp(t / 0.8, 0, 1); p.halo = 0.55 + 0.3 * prog; p.tentSlam = 0.1 * prog;
        p.clawSpread = 1.1 + 0.2 * prog; p.torsoRotX = -0.02 - 0.045 * prog;
      } else if (kind === 'rain') {
        mixTo(p, 'gHand', [112, 126, 8], prog); mixTo(p, 'gPole', [1, 0.15, -0.3], prog); mixTo(p, 'gRot', [-0.15, -0.1, -0.7], prog);
        mixTo(p, 'tHand', [-112, 130, 8], prog); mixTo(p, 'tPole', [-1, 0.15, -0.3], prog); mixTo(p, 'tRot', [-0.15, 0.1, 0.7], prog);
        mixTo(p, 'cRHand', [120, 40, 22], prog); mixTo(p, 'cLHand', [-120, 40, 22], prog);
        p.headRotX = -0.02 - 0.24 * prog; p.jaw = 0.3 + 0.3 * prog; p.castRing = 0.85 * prog; p.halo = 0.55 + 0.35 * prog;
        p.tentSlam = -0.3 * prog; p.tentAmp = 1.2 + 0.3 * prog; p.clawSpread = 1.1 + 0.3 * prog; p.clawCurl = 0.15;
      } else if (kind === 'summon') {
        mixTo(p, 'gHand', [116, 66, 34], prog); mixTo(p, 'gPole', [1, -0.15, 0.0], prog); mixTo(p, 'gRot', [0.5, 0.15, -0.42], prog);
        mixTo(p, 'tHand', [-116, 106, 14], prog); mixTo(p, 'tPole', [-1, 0.0, -0.3], prog); mixTo(p, 'tRot', [-0.15, 0.1, 0.55], prog);
        mixTo(p, 'cRHand', [114, 24, 34], prog); mixTo(p, 'cLHand', [-114, 24, 34], prog);
        p.castRing = 0.55 * prog; p.halo = 0.5 + 0.22 * prog; p.tentSlam = -0.12 * prog; p.clawSpread = 1.05 + 0.15 * prog;
      } else { // cast
        mixTo(p, 'gHand', [132, 102, 10], prog); mixTo(p, 'gPole', [1, 0.12, -0.3], prog); mixTo(p, 'gRot', [-0.1, 0.0, -0.74], prog);
        mixTo(p, 'tHand', [-132, 104, 10], prog); mixTo(p, 'tPole', [-1, 0.12, -0.3], prog); mixTo(p, 'tRot', [-0.1, 0.0, 0.74], prog);
        mixTo(p, 'cRHand', [120, 36, 22], prog); mixTo(p, 'cLHand', [-120, 36, 22], prog);
        p.headRotX = -0.02 - 0.09 * prog; p.jaw = 0.3 + 0.25 * prog; p.castRing = 0.7 * prog; p.halo = 0.55 + 0.3 * prog;
        p.tentSlam = -0.22 * prog; p.clawSpread = 1.05 + 0.25 * prog; p.clawCurl = 0.18;
      }
      return p;
    }

    if (anim === 'attack') {
      // generic attack baseline: forward press, blazing core
      p.torsoRotX = 0.05; p.bodyY = -8; p.jaw = 0.62; p.core = 1.45; p.halo = 0.72; p.cape = 0.95; p.aura = 0.95;
      if (kind === 'slam') {
        const smash = easeOutCubic(clamp((t - 0.03) / 0.38, 0, 1));
        p.bodyY = -6 - 22 * smash; p.bodyX = 0; p.bodyZ = 3 * smash;
        p.torsoRotX = -0.02 + 0.27 * smash; p.torsoRotY = 0.04 - 0.13 * smash; p.torsoRotZ = -0.025 * smash;
        p.headRotX = 0.05 + 0.08 * smash; p.headRotZ = 0.03 * smash; p.jaw = 0.4 + 0.35 * smash;
        mixTo(p, 'gHand', [54, 25, 58], smash); mixTo(p, 'gPole', [1, 0.3, 0.2], smash); mixTo(p, 'gRot', [1.78, -0.08, -0.14], smash);
        mixTo(p, 'gHand', [98, 141, -19], 1 - smash); mixTo(p, 'gPole', [1, 0.12, -0.5], 1 - smash); mixTo(p, 'gRot', [-1.0, -0.1, -0.3], 1 - smash);
        p.tHand = [-126 + 6 * smash, 104 - 2 * Math.sin(time * 3), 9 + 4 * smash]; p.tPole = [-1, 0.18, -0.25]; p.tRot = [-0.16, 0.1, 0.6 - 0.06 * smash];
        mixTo(p, 'cRHand', [78, 10, 58], smash); mixTo(p, 'cLHand', [-78, 10, 58], smash);
        mixTo(p, 'cRHand', [120, 25, 28], 1 - smash); mixTo(p, 'cLHand', [-120, 25, 28], 1 - smash);
        p.cRPole = [1, 0.1, 0.2]; p.cLPole = [-1, 0.1, 0.2];
        p.clawSpread = 1.25; p.clawCurl = 0.08;
        p.tentSlam = 0.78 * smash; p.tentAmp = 1.3; p.core = 1.35 + 0.35 * smash; p.halo = 0.65 + 0.15 * smash;
        p.cape = 0.7 + 0.45 * smash; p.aura = 0.75 + 0.5 * smash; p.slamImpact = clamp((smash - 0.55) / 0.4, 0, 1);
        p.footL = [-52, 15, 10]; p.footR = [52, 15, 2];
      } else if (kind === 'tentacle') {
        const smash = easeOutCubic(clamp((t - 0.03) / 0.36, 0, 1));
        p.bodyY = -8 - 18 * smash; p.bodyX = 0; p.bodyZ = 5 * smash;
        p.torsoRotX = 0.02 + 0.24 * smash; p.torsoRotY = 0.06 * Math.sin(time * 1.7) * smash; p.torsoRotZ = -0.02 * smash;
        p.headRotX = 0.02 + 0.08 * smash; p.jaw = 0.55 + 0.25 * smash;
        p.gHand = [136, 94 - 8 * smash, 18]; p.gPole = [1, 0.15, -0.3]; p.gRot = [-0.12, 0.0, -0.7 + 0.05 * smash];
        p.tHand = [-134, 100 - 4 * smash, 16]; p.tPole = [-1, 0.15, -0.3]; p.tRot = [-0.12, 0.0, 0.72 - 0.05 * smash];
        mixTo(p, 'cRHand', [76, 4, 62], smash); mixTo(p, 'cLHand', [-76, 4, 62], smash);
        mixTo(p, 'cRHand', [122, 52, 22], 1 - smash); mixTo(p, 'cLHand', [-122, 52, 22], 1 - smash);
        p.cRPole = [1, 0.15, 0.15]; p.cLPole = [-1, 0.15, 0.15];
        p.clawSpread = 1.45; p.clawCurl = 0.06;
        p.tentSlam = 0.25 + 0.72 * smash; p.tentAmp = 1.45; p.tentDroop = 0;
        p.core = 1.45 + 0.25 * smash; p.halo = 0.75 + 0.1 * smash; p.cape = 0.9 + 0.25 * smash; p.aura = 1.0 + 0.25 * smash;
        p.slamImpact = clamp((smash - 0.55) / 0.4, 0, 1);
        p.footL = [-52, 15, 10]; p.footR = [52, 15, 2];
      } else if (kind === 'rain') {
        const rise = easeInOut(clamp(t / 0.45, 0, 1));
        const quake = Math.sin(time * 7) * 0.5;
        p.bodyY = 3 + 2 * Math.sin(time * 2.3) + quake * 0.4; p.torsoRotX = -0.09 + 0.02 * Math.sin(time * 2.2); p.torsoRotY = 0; p.torsoRotZ = 0;
        p.headRotX = -0.31 + 0.03 * Math.sin(time * 2.6); p.headRotY = 0.04 * Math.sin(time * 1.1); p.jaw = 0.78;
        p.gHand = [108, 143 + 3 * Math.sin(time * 2.3), 6 + 2 * rise]; p.gPole = [1, 0.3, -0.25]; p.gRot = [-0.2, -0.1, -0.95 - 0.05 * rise];
        p.tHand = [-108, 146 + 3 * Math.sin(time * 2.3 + 0.8), 6 + 2 * rise]; p.tPole = [-1, 0.3, -0.25]; p.tRot = [-0.2, 0.1, 0.95 + 0.05 * rise];
        p.cRHand = [122 + 3 * Math.sin(time * 3.1), 42 + 5 * Math.sin(time * 2.6), 22]; p.cRPole = [1, 0.25, -0.3];
        p.cLHand = [-122 - 3 * Math.sin(time * 3.1 + 0.7), 42 + 5 * Math.sin(time * 2.6 + 0.9), 22]; p.cLPole = [-1, 0.25, -0.3];
        p.clawSpread = 1.42; p.clawCurl = 0.14;
        p.core = 1.62 + 0.14 * Math.sin(time * 6.5); p.halo = 1.0; p.cape = 1.32; p.aura = 1.3;
        p.tentAmp = 1.6; p.tentSlam = -0.36 - 0.05 * Math.sin(time * 2.1); p.castRing = 1.0; p.eyeGlow = 1.3; p.enrage = Math.max(p.enrage, 0.5);
      } else if (kind === 'laser' || kind === 'sweep') {
        const fire = smooth01(clamp(t / 0.26, 0, 1));
        p.bodyY = -5 - 3 * fire + 0.7 * Math.sin(time * 40) * fire; p.bodyX = 0; p.bodyZ = 2 * fire;
        p.torsoRotX = 0.025 + 0.02 * fire; p.torsoRotY = 0; p.torsoRotZ = 0.01 * Math.sin(time * 46) * fire;
        p.headRotX = -0.05; p.headRotY = 0.0; p.jaw = 0.62 + 0.25 * fire;
        p.gHand = [147, 90 + 1.5 * Math.sin(time * 3.4), 4]; p.gPole = [1, 0.25, -0.15]; p.gRot = [0.12, 0.0, -1.04 + 0.02 * Math.sin(time * 4)];
        p.tHand = [-147, 96 - 1.5 * Math.sin(time * 3.4 + 0.6), 4]; p.tPole = [-1, 0.25, -0.15]; p.tRot = [0.12, 0.0, 1.04 - 0.02 * Math.sin(time * 4)];
        p.cRHand = [122, 8, 36]; p.cLHand = [-122, 8, 36]; p.cRPole = [1, -0.2, -0.25]; p.cLPole = [-1, -0.2, -0.25];
        p.clawSpread = 1.3; p.clawCurl = 0.2;
        p.core = 2.0 + 0.18 * Math.sin(time * 22); p.ribsOpen = 0.5 + 0.08 * Math.sin(time * 9); p.charge = 0.65 + 0.3 * fire;
        p.halo = 1.0; p.cape = 1.22; p.aura = 1.25; p.tentAmp = 1.4; p.tentSlam = 0.28; p.castRing = 0.9;
        p.beam = fire; p.beamYaw = kind === 'sweep' ? lerp(-0.52, 0.52, easeInOut(clamp(t / 0.85, 0, 1))) : 0.02 * Math.sin(time * 2.2);
        p.eyeGlow = 1.35; p.enrage = Math.max(p.enrage, 0.5);
      } else if (kind === 'summon') {
        const cmd = easeInOut(clamp(t / 0.36, 0, 1));
        const pulse = 0.5 + 0.5 * Math.sin(time * 2.8);
        p.bodyY = 2 + 1.5 * Math.sin(time * 2.2); p.bodyX = 0; p.bodyZ = 2 * cmd;
        p.torsoRotX = 0.015; p.torsoRotY = -0.12 * cmd; p.torsoRotZ = 0.015 * Math.sin(time * 1.7);
        p.headRotX = 0.0; p.headRotY = -0.05 + 0.07 * Math.sin(time * 1.1); p.jaw = 0.58 + 0.12 * Math.sin(time * 3);
        mixTo(p, 'gHand', [104, 78, 58], cmd); mixTo(p, 'gPole', [1, -0.1, 0.2], cmd); mixTo(p, 'gRot', [1.02, 0.2, -0.42], cmd);
        p.tHand = [-112 + 2 * Math.sin(time * 2.4), 138 + 3 * Math.sin(time * 2.4 + 0.6), 4]; p.tPole = [-1, 0.25, -0.25]; p.tRot = [-0.15, 0.1, 0.72];
        p.cRHand = [114, 28, 40]; p.cRPole = [1, -0.1, -0.1]; p.cLHand = [-124, 24 + 3 * Math.sin(time * 2.6), 26]; p.cLPole = [-1, 0.0, -0.3];
        p.clawSpread = 1.25 + 0.15 * pulse; p.clawCurl = 0.24 + 0.14 * pulse;
        p.core = 1.45 + 0.12 * pulse; p.halo = 0.88; p.castRing = 1.0; p.aura = 1.15 + 0.2 * pulse; p.cape = 0.95; p.tentAmp = 1.35; p.tentSlam = -0.16;
        p.eyeGlow = 1.2;
      } else { // cast
        const wave = Math.sin(time * 2.6);
        p.bodyY = 4 + 1.5 * Math.sin(time * 2.1); p.torsoRotX = -0.055 + 0.015 * wave; p.torsoRotY = 0.025 * Math.sin(time * 1.3); p.torsoRotZ = 0.02 * Math.sin(time * 1.8);
        p.headRotX = -0.13 + 0.025 * wave; p.headRotY = 0.05 * Math.sin(time * 1.2); p.jaw = 0.84;
        p.gHand = [136, 116 + 3 * wave, 10]; p.gPole = [1, 0.26, -0.25]; p.gRot = [-0.12, 0.0, -0.86 + 0.04 * wave];
        p.tHand = [-136, 118 - 3 * wave, 10]; p.tPole = [-1, 0.26, -0.25]; p.tRot = [-0.12, 0.0, 0.86 - 0.04 * wave];
        p.cRHand = [126, 46 + 4 * wave, 20]; p.cRPole = [1, 0.18, -0.3]; p.cLHand = [-126, 46 - 4 * wave, 20]; p.cLPole = [-1, 0.18, -0.3];
        p.clawSpread = 1.36 + 0.08 * wave; p.clawCurl = 0.12;
        p.core = 1.66 + 0.15 * wave; p.ribsOpen = 0.35 + 0.1 * wave; p.halo = 0.95 + 0.05 * wave; p.castRing = 1.0; p.aura = 1.18 + 0.1 * wave;
        p.cape = 1.25; p.tentAmp = 1.55; p.tentSlam = -0.26 - 0.04 * wave; p.eyeGlow = 1.3; p.enrage = Math.max(p.enrage, 0.45);
      }
      return p;
    }

    // idle (subtle extra life when exposedT > 0 handled above, enraged already applied)
    p.slamImpact = 0;
    return p;
  }
  function smooth01(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function deepCopyPose(p) {
    const o = {};
    for (const k of NUM_KEYS) o[k] = Number.isFinite(p[k]) ? p[k] : 0;
    for (const k of ARR_KEYS) o[k] = [p[k][0], p[k][1], p[k][2]];
    return o;
  }
  let cur = deepCopyPose(idlePose(0, false));

  // ==========================================================================
  // IK + APPLY
  // ==========================================================================
  const _ikS = V3(0, 0, 0), _ikT = V3(0, 0, 0), _ikDir = V3(0, 0, 0), _ikPole = V3(0, 0, 0), _ikE = V3(0, 0, 0), _ikT2 = V3(0, 0, 0), _ikD1 = V3(0, 0, 0), _ikD2 = V3(0, 0, 0);
  const _dQ = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
  const _down = V3(0, -1, 0), _eul = new THREE.Euler();
  function solveTwoBone(root, elbow, target, pole, l1, l2) {
    const S = root.position;
    _ikT.set(target[0], target[1], target[2]);
    _ikDir.subVectors(_ikT, S);
    let d = _ikDir.length();
    if (d < 1e-4) { _ikDir.set(0, -1, 0); d = 1e-4; } else _ikDir.multiplyScalar(1 / d);
    const dc = clamp(d, Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.02);
    const a = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc);
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    _ikPole.set(pole[0], pole[1], pole[2]);
    _ikPole.addScaledVector(_ikDir, -_ikPole.dot(_ikDir));
    if (_ikPole.lengthSq() < 1e-6) _ikPole.set(0, 0, 1); else _ikPole.normalize();
    _ikE.copy(S).addScaledVector(_ikDir, a).addScaledVector(_ikPole, h);
    _ikT2.copy(S).addScaledVector(_ikDir, dc);
    _ikD1.subVectors(_ikE, S).normalize();
    _ikD2.subVectors(_ikT2, _ikE).normalize();
    _q1.setFromUnitVectors(_down, _ikD1);
    _q2.setFromUnitVectors(_down, _ikD2);
    root.quaternion.copy(_q1);
    elbow.quaternion.copy(_q1).invert().multiply(_q2);
    // return forearm (elbow group) orientation in parent space; store to _foreQ
    _foreQ.copy(_q2);
  }
  const _foreQ = new THREE.Quaternion(), _wq = new THREE.Quaternion(), _qx = new THREE.Quaternion(), _qy = new THREE.Quaternion(), _qz = new THREE.Quaternion();
  function weaponQuat(rot) {
    // top (+Y) tilts toward +Z when rot[0] > 0, toward -X when rot[2] > 0
    _qx.setFromAxisAngle(V3(1, 0, 0), rot[0]);
    _qy.setFromAxisAngle(V3(0, 1, 0), rot[1]);
    _qz.setFromAxisAngle(V3(0, 0, 1), rot[2]);
    return _wq.copy(_qz).multiply(_qx).multiply(_qy);
  }
  const _rotX = V3(1, 0, 0), _rotY = V3(0, 1, 0), _rotZ = V3(0, 0, 1);

  function applyPose(time) {
    const c = cur;
    // body root: only x/z shifts (never group)
    bodyRoot.position.set(c.bodyX, 0, c.bodyZ);
    torsoPivot.position.set(0, 108 + c.bodyY, 0);
    torsoPivot.rotation.set(c.torsoRotX, c.torsoRotY, c.torsoRotZ);

    // legs
    for (const leg of legs) {
      const ft = leg.s > 0 ? c.footR : c.footL;
      leg.hip.position.set(leg.s * 35, 104 + c.bodyY, 0);
      solveTwoBone(leg.hip, leg.knee, ft, [leg.s * 0.26, 0.25, 1.0], leg.L1, leg.L2);
      const lift = Math.max(0, ft[1] - 15) / 15;
      leg.foot.position.set(ft[0], ft[1] - 15, ft[2]);
      leg.foot.rotation.set(-lift * 0.24, leg.s * 0.13, 0);
    }

    // head + jaw
    headGroup.rotation.set(c.headRotX, c.headRotY, c.headRotZ);
    jawGroup.rotation.x = 0.04 + c.jaw * 0.46;
    mouthPlane.scale.y = 1 + c.jaw * 0.32;

    // upper arms IK
    solveTwoBone(armR.root, armR.elbow, c.gHand, c.gPole, ARM_L1, ARM_L2);
    armR.wrist.quaternion.copy(_foreQ).invert().multiply(weaponQuat(c.gRot));
    solveTwoBone(armL.root, armL.elbow, c.tHand, c.tPole, ARM_L1, ARM_L2);
    armL.wrist.quaternion.copy(_foreQ).invert().multiply(weaponQuat(c.tRot));

    // lower claw arms IK
    solveTwoBone(lowR.root, lowR.elbow, c.cRHand, c.cRPole, LOW_L1, LOW_L2);
    lowR.wrist.quaternion.identity();
    solveTwoBone(lowL.root, lowL.elbow, c.cLHand, c.cLPole, LOW_L1, LOW_L2);
    lowL.wrist.quaternion.identity();
    for (const low of [lowR, lowL]) {
      for (const d of low.digits) {
        const sway = Math.sin(time * 2.1 + d.ph) * 0.07;
        if (d.kind === 'thumb') {
          d.grp.rotation.set(0.18 + c.clawCurl * 0.7 + sway, 0, d.baseZ * (0.62 + 0.4 * c.clawSpread));
        } else {
          d.grp.rotation.set(0.16 + c.clawCurl * 0.78 + sway, 0, d.baseZ * (0.55 + 0.62 * c.clawSpread) + sway * 0.6);
        }
      }
    }

    // core heart pulse & colors
    const pulse = 1 + 0.05 * Math.sin(time * 3.2) + 0.03 * Math.sin(time * 6.8);
    const cs = 0.9 * pulse * (1 + (c.core - 1) * 0.16);
    coreGroup.scale.setScalar(cs);
    coreGroup.position.z = 42 + Math.max(0, c.core - 1) * 3.2;
    const excite = clamp((c.core - 0.9) / 1.2, 0, 1);
    coreOuterMat.color.copy(CORE_OUT_A).lerp(CORE_OUT_B, excite * 0.85);
    coreInnerMat.color.copy(CORE_IN_A).lerp(CORE_IN_B, excite);
    // core glow sprites (soft; expose multiplies them)
    const exPulse = 0.5 + 0.5 * Math.sin(time * 9.0);
    const gBoost = 1 + (c.core - 1) * 0.36 + c.exposeRing * (0.2 + 0.1 * exPulse);
    coreGlowA.scale.setScalar(78 * gBoost);
    coreGlowA.material.opacity = clamp(0.10 + 0.10 * c.core + 0.04 * Math.sin(time * 6) + c.exposeRing * 0.26, 0, 0.72);
    coreGlowB.scale.setScalar(30 * gBoost);
    coreGlowB.material.opacity = clamp(0.16 + 0.13 * c.core + c.exposeRing * 0.16, 0, 0.8);
    coreGlowA.material.color.set(c.exposeRing > 0.4 ? 0xc8ff4a : 0xa8f232);
    // ribs open
    const ro = clamp(c.ribsOpen, 0, 1.2);
    ribL.position.set(-5.5 * ro, 82 - 1.0 * ro, 37.0 + 3.0 * ro);
    ribL.rotation.z = -0.16 * ro;
    ribL.scale.setScalar(1 + 0.06 * ro);
    ribR.position.set(5.5 * ro, 82 - 1.0 * ro, 37.0 + 3.0 * ro);
    ribR.rotation.z = 0.16 * ro;
    ribR.scale.setScalar(1 + 0.06 * ro);

    // expose ring
    const ex = clamp(c.exposeRing, 0, 1);
    if (ex > 0.015) {
      coreRuneGrp.visible = true;
      const rs = (0.98 + 0.34 * ex) * (1 + 0.055 * Math.sin(time * 9));
      coreRuneGrp.scale.setScalar(rs);
      coreRuneGrp.position.z = 51 + Math.max(0, c.core - 1) * 3.2;
      coreRingMat.opacity = ex * (0.62 + 0.18 * exPulse);
      coreRingMat.color.set(0xd7ff5c);
      coreRune.rotation.z = time * 0.55;
      coreTorusMatA.opacity = ex * (0.8 + 0.15 * exPulse); coreTorusA.rotation.z = -time * 0.8;
      coreTorusMatB.opacity = ex * 0.75; coreTorusB.rotation.z = time * 1.1;
    } else coreRuneGrp.visible = false;

    // halo behind torso
    const hBoost = clamp(c.halo, 0, 1.4);
    haloPlane.rotation.z = time * 0.09;
    haloPlane.scale.setScalar(232 * (0.9 + 0.16 * hBoost + 0.02 * Math.sin(time * 2.2)));
    haloMat.opacity = clamp(0.12 + 0.34 * hBoost + 0.05 * Math.sin(time * 2.4), 0, 0.82);
    haloRing.rotation.z = -time * 0.22;
    haloRing.scale.setScalar(0.9 + 0.14 * hBoost);
    haloRingMat.opacity = clamp(0.16 + 0.4 * hBoost, 0, 0.82);
    haloRing2.rotation.z = time * 0.34;
    haloRing2.scale.setScalar(0.9 + 0.12 * hBoost);
    haloRing2.material.opacity = clamp(0.1 + 0.25 * hBoost, 0, 0.7);

    // crown halo coins bob
    for (const hc of haloCoins) {
      const spread = 1 + 0.045 * hBoost;
      hc.mesh.position.set(hc.bx * spread, hc.by * spread + Math.sin(time * 2.3 + hc.ph) * 1.1, Math.sin(time * 1.7 + hc.ph) * 1.2);
    }

    // eye brightness
    M.eye.color.copy(EYE_A).lerp(EYE_B, clamp((c.eyeGlow - 0.7) / 0.8, 0, 1));
    M.eye.color.multiplyScalar(0.85 + 0.3 * clamp(c.eyeGlow, 0, 1.6));
    if (eyeMeshRef) eyeMeshRef.scale.setScalar(0.95 + 0.1 * clamp(c.eyeGlow - 0.6, 0, 1.2));
    crownHalo.rotation.z = Math.sin(time * 0.8) * 0.035 * clamp(c.halo, 0, 1.2);
    crownHalo.position.y = 60 + Math.sin(time * 1.5) * 0.7;

    // weapon glow bits
    const gm = 0.8 + 0.2 * Math.sin(time * 4.1);
    gavel.userData.gemMat.color.setRGB(0.72 * gm + 0.15, 1.0 * gm, 0.25 * gm + 0.05);
    trisula.userData.gemMat.color.setRGB(0.72 * gm + 0.15, 1.0 * gm, 0.25 * gm + 0.05);
    trisula.userData.gemMat.color.lerp(EYE_B, clamp((c.core - 1.2) / 1.2, 0, 0.6));
    // note sway on trisula
    for (const n of cashNotes) {
      n.mesh.rotation.z = n.baseRot[2] + Math.sin(time * 2.2 + n.ph) * 0.1;
      n.mesh.rotation.x = n.baseRot[0] + Math.cos(time * 1.7 + n.ph) * 0.08;
    }

    // charge orb + beam
    const ch = clamp(c.charge, 0, 1.4);
    if (ch > 0.03) {
      chargeOrb.visible = true;
      const os = (2.5 + 10.5 * ch) * (1 + 0.12 * Math.sin(time * 28));
      chargeOrb.position.set(0, 82, 57 + Math.max(0, c.core - 1) * 3.2);
      chargeOrb.scale.setScalar(os);
      chargeOrbMat.opacity = 0.82 + 0.15 * Math.sin(time * 24);
      chargeOrb.rotation.y = time * 3.2; chargeOrb.rotation.x = time * 2.1;
    } else chargeOrb.visible = false;
    chargeGlow.material.opacity = clamp(ch * 0.36 + (c.beam > 0.05 ? 0.2 : 0), 0, 0.78);
    chargeGlow.scale.setScalar(72 + 88 * ch + 12 * Math.sin(time * 18) * ch);
    chargeGlow.position.set(0, 82, 58);
    const bm = clamp(c.beam, 0, 1);
    beamGroup.visible = bm > 0.025;
    if (bm > 0.025) {
      beamGroup.position.set(0, 82, 58 + Math.max(0, c.core - 1) * 3.2);
      beamGroup.rotation.set(0.045, c.beamYaw, 0);
      const flick = 0.86 + 0.14 * Math.sin(time * 44);
      const len = 430 * (0.35 + 0.65 * bm);
      for (let i = 0; i < 3; i++) {
        beamMeshes[i].scale.set(bm * (i === 0 ? 1 + 0.08 * Math.sin(time * 31) : 1), bm, len);
        beamMats[i].opacity = (i === 0 ? 0.24 : i === 1 ? 0.5 : 0.95) * bm * flick;
      }
    }

    // flames
    const fl = clamp(c.flame, 0, 1.2);
    for (const f of flames) {
      f.mesh.visible = fl > 0.03;
      if (!f.mesh.visible) continue;
      const wv = 0.78 + 0.22 * Math.sin(time * 17 + f.ph) + 0.1 * Math.sin(time * 29 + f.ph * 2.1);
      f.mesh.scale.set(f.w * (0.75 + 0.3 * fl) * (0.9 + 0.15 * Math.sin(time * 12 + f.ph)), f.h * fl * wv, 1);
      f.mesh.rotation.z = f.tilt + Math.sin(time * 9 + f.ph) * 0.12;
      f.mesh.material.opacity = Math.min(1, 0.85 * fl * (0.82 + 0.18 * Math.sin(time * 23 + f.ph)));
      f.mesh.position.y = f.pos[1] - (1 - Math.min(1, fl)) * 12;
    }

    // ======== ribbons (flags, tentacles) ========
    for (const f of flags) updateRibbon(f, f.evalFn, f.widthFn, f.d.twist, f.d.phase, time, 1.1);
    const tentEnds = [];
    for (const tn of tentacles) {
      updateRibbon(tn, tn.evalFn, tn.widthFn, 1.15, tn.def.phase, time, 0.8);
      const tip = new THREE.Vector3(); tn.evalFn(1, tip, time); tentEnds.push(tip);
    }
    for (let i = 0; i < tentacles.length; i++) {
      const tn = tentacles[i], tip = tentEnds[i];
      tn.bill.position.set(tip.x, tip.y + 2, tip.z + 3);
      tn.bill.rotation.set(Math.sin(time * 1.6 + tn.def.phase) * 0.3, Math.sin(time * 1.2 + tn.def.phase * 1.4) * 0.4 + tn.def.s * 0.18, Math.sin(time * 1.9 + tn.def.phase * 0.7) * 0.4);
      const s = 1 + 0.08 * Math.sin(time * 2.1 + i);
      tn.bill.scale.set(s, s, 1);
    }

    // ======== ground / FX ========
    const cr = clamp(c.castRing, 0, 1.2);
    castRingMat.opacity = cr > 0.02 ? cr * (0.58 + 0.14 * Math.sin(time * 3.4)) : 0;
    castRing.visible = cr > 0.02;
    if (castRing.visible) {
      castRing.rotation.z = time * 0.28;
      const sc = 318 + 28 * cr + 10 * Math.sin(time * 2.7);
      castRing.scale.set(sc, sc, 1);
      // laser / roar push ring green-gold
      if (c.beam > 0.2) castRingMat.color.set(0xc6ff5a); else castRingMat.color.set(0xffd45a);
    }
    const eg = clamp(c.exposeRing, 0, 1.2);
    exposeGroundMat.opacity = eg > 0.02 ? eg * (0.6 + 0.2 * exPulse) : 0;
    exposeGround.visible = eg > 0.02;
    if (exposeGround.visible) {
      exposeGround.rotation.z = -time * 0.38;
      const sc = 300 + 45 * eg + 16 * exPulse;
      exposeGround.scale.set(sc, sc, 1);
      exposeGroundMat.color.setRGB(0.78 + 0.1 * exPulse, 1.0, 0.3 + 0.1 * exPulse);
    }
    const sr = clamp(c.spawnRing, 0, 1);
    spawnRingMat.opacity = sr > 0.02 ? sr * 0.86 : 0;
    spawnRing.visible = sr > 0.02;
    if (spawnRing.visible) {
      spawnRing.rotation.z = time * 0.5;
      const sc = 300 + 42 * sr + 12 * Math.sin(time * 4);
      spawnRing.scale.set(sc, sc, 1);
    }

    // slam FX expansion driven by raw animT when attacking
    let slamVis = 0, waveP = 0;
    if (animNow === 'attack' && kindNow === 'slam') {
      waveP = clamp((rawT - 0.20) / 0.55, 0, 1);
      slamVis = smooth01(clamp((rawT - 0.14) / 0.14, 0, 1)) * (1 - smooth01(clamp((rawT - 0.72) / 0.28, 0, 1)));
    } else if (animNow === 'attack' && kindNow === 'tentacle') {
      waveP = clamp((rawT - 0.18) / 0.55, 0, 1);
      slamVis = smooth01(clamp((rawT - 0.12) / 0.14, 0, 1)) * (1 - smooth01(clamp((rawT - 0.72) / 0.28, 0, 1)));
    } else if (animNow === 'attack' && kindNow === 'rain') {
      waveP = clamp((rawT - 0.15) / 0.7, 0, 1);
      slamVis = 0.35 * smooth01(clamp(rawT / 0.2, 0, 1));
    }
    const impactAmt = clamp(c.slamImpact, 0, 1) * slamVis;
    const centerZ = kindNow === 'slam' ? 122 : kindNow === 'tentacle' ? 128 : 40;
    const centerX = kindNow === 'slam' ? 26 : 0;
    slamDecal.position.set(centerX, 3.3, centerZ);
    slamRing.position.set(centerX, 3.7, centerZ);
    slamDecalMat.opacity = clamp(impactAmt * 0.95 * (1 - 0.25 * waveP), 0, 1);
    slamDecal.visible = slamDecalMat.opacity > 0.015;
    if (slamDecal.visible) { slamDecal.rotation.z = 0.15 + time * 0.05; slamDecalMat.color.set(kindNow === 'rain' ? 0xffe27a : 0xffb03a); }
    const ringR = 48 + 225 * easeOutCubic(waveP);
    const ringFade = slamVis * Math.max(0, 1 - waveP * 0.92) * clamp(c.slamImpact * 1.3, 0, 1);
    slamRing.scale.set(ringR, ringR * (kindNow === 'tentacle' ? 0.82 : 0.9), 1);
    slamRingMat.opacity = clamp(ringFade * 0.95, 0, 1);
    slamRing.visible = slamRingMat.opacity > 0.015;
    if (slamRing.visible) slamRingMat.color.set(kindNow === 'rain' ? 0xfff0a0 : 0xffd24a);

    // spoil smoke puffs
    const smk = clamp(c.smoke, 0, 1);
    const smkMats = [smokeMatA, smokeMatB];
    for (const sp of smokePuffs) {
      sp.mesh.visible = smk > 0.025;
      if (!sp.mesh.visible) continue;
      const rise = (1 - smk) * 10 + sp.tier * 28 + 32 * smk;
      const ang = sp.a + 0.15 * Math.sin(time * 1.1 + sp.ph);
      const rr = sp.r * (0.82 + 0.24 * (1 - smk) + 0.06 * Math.sin(time * 1.7 + sp.ph));
      sp.mesh.position.set(Math.cos(ang) * rr, 10 + rise, Math.sin(ang) * rr + 6);
      sp.mesh.rotation.set(time * sp.spin + sp.ph, time * sp.spin * 0.7, sp.ph * 0.5);
      const s = (20 + sp.tier * 7) * (0.68 + 0.5 * smk) * (0.9 + 0.1 * Math.sin(time * 2.3 + sp.ph));
      sp.mesh.scale.set(s * 1.18, s, s * 1.18);
    }
    smokeMatA.opacity = 0.84 * smk; smokeMatB.opacity = 0.74 * smk;

    // orbited coins & notes (group space)
    const auraK = clamp(c.aura, 0, 1.6);
    for (const oc of orbitCoins) {
      const w = (0.7 + 0.35 * auraK) * oc.sp;
      const a = oc.ph + time * w;
      const rr = oc.r + 9 * Math.sin(time * 0.8 + oc.ph);
      oc.mesh.position.set(Math.cos(a) * rr, oc.y + 12 * Math.sin(time * 0.9 + oc.ph * 1.3) + 8 * Math.sin(time * 1.7 + oc.ph), Math.sin(a) * rr * 0.72 + 6);
      oc.mesh.rotation.set(0.2 * Math.sin(time * 1.2 + oc.ph), time * (0.9 + auraK * 0.8) + oc.ph, 0.25 * Math.sin(time * 1.5 + oc.ph));
    }
    for (const fn of floatNotes) {
      const w = (0.6 + 0.35 * auraK) * fn.sp;
      const a = fn.ph + time * w;
      const rr = fn.r + 10 * Math.sin(time * 0.7 + fn.ph * 1.4);
      const lift = (c.castRing * 22 + c.charge * 14) * (0.6 + 0.4 * Math.sin(fn.ph * 2.1));
      fn.mesh.position.set(Math.cos(a) * rr, fn.y + 15 * Math.sin(time * 0.85 + fn.ph) + lift, Math.sin(a) * rr * 0.72 + 8);
      fn.mesh.rotation.set(fn.tilt + Math.sin(time * 1.6 + fn.ph) * 0.45, time * 0.7 * (fn.sp > 0 ? 1 : -1) + fn.ph, Math.sin(time * 1.2 + fn.ph) * 0.5);
    }
    // dust points
    for (let i = 0; i < DUST_N; i++) {
      const d = dustBase[i];
      const y = ((d.y + time * d.rise * (0.65 + 0.45 * auraK)) % 356);
      const rr = d.r * (1 + 0.1 * Math.sin(time * 0.7 + d.ph) + (auraK - 0.5) * 0.08);
      const a = d.a + time * d.sp * (0.7 + 0.4 * auraK);
      dustPos[i * 3] = Math.cos(a) * rr;
      dustPos[i * 3 + 1] = 4 + y + d.bob * 0.4 * Math.sin(time * 1.3 + d.ph);
      dustPos[i * 3 + 2] = Math.sin(a) * rr * 0.72 + 8;
    }
    dustGeo.attributes.position.needsUpdate = true;
    dustMat.opacity = clamp(0.5 + 0.32 * auraK + (c.enrage || 0) * 0.08, 0, 1);
    dustMat.size = 8.5 + 3.5 * Math.min(1.2, auraK);

    // crack glow pulse
    const crackPulse = 0.8 + 0.2 * Math.sin(time * 2.35) + 0.08 * Math.sin(time * 5.7) + 0.22 * clamp(c.core - 1, 0, 1.2);
    for (let i = 0; i < crackMats.length; i++) {
      crackMats[i].opacity = clamp(crackMats[i].userData.baseOpacity * crackPulse * (0.9 + 0.06 * i), 0, 1.15);
      crackMats[i].color.copy(MELT_A).lerp(MELT_B, 0.35 + 0.34 * clamp((c.core - 0.8) / 1.2, 0, 1));
    }
    // melt rings on gavel & charge orb pulse
    if (gavel.userData.meltRings) {
      gavel.userData.meltRings.material.color.setRGB(1.0, 0.58 + 0.22 * Math.sin(time * 4), 0.16 + 0.1 * Math.sin(time * 4 + 1));
    }
    coreTorusA.scale.setScalar(1 + 0.03 * exPulse);
  }
  let eyeScale = 1;

  // ==========================================================================
  // UPDATE
  // ==========================================================================
  let animNow = 'idle', kindNow = '', rawT = 0.6;
  let lastTime = 0;
  function update(e, time, dt) {
    const ee = e || {};
    time = Number.isFinite(Number(time)) ? Number(time) : 0;
    let step = Number.isFinite(Number(dt)) ? clamp(Number(dt), 0, 0.066) : 1 / 60;
    // normalize animation state for FX code
    let an = ee.anim || 'idle';
    let kd = ee.attackKind || '';
    if (an === 'cast' || an === 'summon') { kd = an; an = 'attack'; }
    else if (an === 'rain') { an = 'attack'; kd = 'rain'; }
    else if (an === 'laser' || an === 'sweep') { kd = an; an = 'attack'; }
    else if (an === 'roar' || an === 'phase') an = 'roar';
    else if (an === 'teleport') an = 'spawn';
    else if (an === 'stunned') an = 'stagger';
    if ((an === 'attack' || an === 'windup') && !kd) kd = 'slam';
    animNow = an; kindNow = kd;
    const tv = Number(ee.animT);
    rawT = Number.isFinite(tv) ? clamp(tv, 0, 1) : 0.6;

    const target = buildTarget(ee, time);
    // choose responsiveness per state
    let lam = 10.5;
    if (an === 'idle') lam = 6.5;
    else if (an === 'walk') lam = 9.5;
    else if (an === 'windup') lam = 9;
    else if (an === 'attack') lam = 13;
    else if (an === 'hit') lam = 17;
    else if (an === 'spawn') lam = 11;
    else if (an === 'stagger' || (Number(ee.exposedT) || 0) > 0) lam = 9.5;
    if (step > 0) {
      for (const k of NUM_KEYS) {
        const tv2 = Number.isFinite(target[k]) ? target[k] : 0;
        const l = (k === 'beam' || k === 'beamYaw' || k === 'charge') ? 22 : k === 'core' ? 9 : k === 'flame' ? 12 : lam;
        cur[k] = damp(cur[k], tv2, l, step);
      }
      for (const k of ARR_KEYS) {
        const a = cur[k], b = target[k];
        const l = (k === 'footL' || k === 'footR') ? 12 : 13;
        a[0] = damp(a[0], b[0], l, step); a[1] = damp(a[1], b[1], l, step); a[2] = damp(a[2], b[2], l, step);
      }
    }
    applyPose(time);
    lastTime = time;
  }

  // initial apply
  cur = deepCopyPose(idlePose(0, false));
  applyPose(0);

  function dispose() {
    const geos = new Set(), mats = new Set();
    group.traverse((o) => {
      const isOutline = !!(o.userData && o.userData.isOutline);
      if (o.geometry) geos.add(o.geometry);
      if (o.material) {
        const arr = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of arr) {
          if (!m) continue;
          if (isOutline) continue; // kit ink cache is shared
          mats.add(m);
        }
      }
    });
    for (const g of geos) { try { g.dispose(); } catch (_) { /* ignore */ } }
    for (const m of mats) { try { m.dispose(); } catch (_) { /* ignore */ } }
    for (const t of ownTextures) { try { t.dispose(); } catch (_) { /* ignore */ } }
    if (group.parent) group.parent.remove(group);
  }

  return { group, height: 320, coreHeight: 190, update, dispose };
}
