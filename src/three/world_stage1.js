// SATRIA AMUK 3D — STAGE 1: PASAR REBUTAN
// Dusk Indonesian market street gone corrupt. World units = legacy 2D data px.
// Arena x 0..2200 (east/right), z 0..1400 (south/toward camera), y up. Ground plane y=0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toonMat, basicMat, canvasTexture, mulberry32, TAU, clamp } from './kit.js';

const FONT = 'Impact, "Arial Black", "Helvetica Neue", sans-serif';

// ===========================================================================
// Canvas texture painters
// ===========================================================================
function drawKawung(ctx, x, y, r, rot, cols) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  for (let k = 0; k < 4; k++) {
    ctx.save(); ctx.rotate(k * Math.PI / 2);
    ctx.beginPath(); ctx.ellipse(r * 0.62, 0, r * 0.66, r * 0.36, 0, 0, TAU);
    ctx.fillStyle = cols[k % cols.length]; ctx.fill();
    ctx.lineWidth = Math.max(1.2, r * 0.09); ctx.strokeStyle = '#3b1a13'; ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, TAU);
  ctx.fillStyle = '#f0dcb0'; ctx.fill();
  ctx.strokeStyle = '#3b1a13'; ctx.lineWidth = Math.max(1, r * 0.08); ctx.stroke();
  ctx.restore();
}

function paintFloor(ctx, W, H) {
  const rnd = mulberry32(20261217);
  const X = (wx) => (wx + 300) * (W / 2800);
  const Y = (wz) => (wz + 300) * (H / 2000);
  const S = (l) => l * (W / 2800);

  // -- base warm asphalt (mid-dark, slightly desaturated warm brown-grey)
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#2b201c'); bg.addColorStop(0.45, '#35261f'); bg.addColorStop(1, '#2a1e1a');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  // -- mottled mineral blotches
  for (let i = 0; i < 260; i++) {
    const x = rnd() * W, y = rnd() * H, r = 40 + rnd() * 180;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const warm = rnd() < 0.55;
    const a = 0.025 + rnd() * 0.06;
    g.addColorStop(0, warm ? `rgba(160,112,74,${a})` : `rgba(16,9,7,${a})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }

  // -- stone paving seams over the arena (running-bond tiles)
  ctx.save();
  ctx.beginPath(); ctx.rect(X(0), Y(0), S(2200), S(1400)); ctx.clip();
  const tileW = 112, tileH = 84;
  let row = 0;
  for (let z = 0; z <= 1400; z += tileH, row++) {
    ctx.strokeStyle = 'rgba(12,7,5,0.34)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(X(0), Y(z)); ctx.lineTo(X(2200), Y(z)); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,205,150,0.05)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(X(0), Y(z + 3)); ctx.lineTo(X(2200), Y(z + 3)); ctx.stroke();
    const off = row % 2 ? tileW / 2 : 0;
    ctx.strokeStyle = 'rgba(12,7,5,0.30)'; ctx.lineWidth = 2.2;
    for (let x = off; x <= 2200; x += tileW) {
      ctx.beginPath(); ctx.moveTo(X(x), Y(z)); ctx.lineTo(X(x), Y(z + tileH)); ctx.stroke();
    }
    // per-tile tonal variation
    for (let x = -off; x < 2200; x += tileW) {
      if (rnd() < 0.42) {
        ctx.fillStyle = rnd() < 0.5 ? `rgba(190,135,90,${0.025 + rnd() * 0.04})` : `rgba(10,6,5,${0.04 + rnd() * 0.07})`;
        ctx.fillRect(X(x + 2), Y(z + 2), S(tileW - 4), S(tileH - 4));
      }
    }
  }
  ctx.restore();

  // -- worn dusty road lanes (N-S market street + E-W cross lane)
  function laneRect(x0, z0, x1, z1, col, a) {
    ctx.fillStyle = col; ctx.globalAlpha = a;
    ctx.fillRect(X(x0), Y(z0), S(x1 - x0), S(z1 - z0));
    ctx.globalAlpha = 1;
  }
  laneRect(925, -300, 1275, 1700, '#b58a64', 0.10);
  laneRect(-300, 530, 2500, 870, '#b58a64', 0.085);
  // ragged lane edges
  for (let i = 0; i < 90; i++) {
    const edge = rnd() < 0.5;
    const col = 'rgba(196,150,110,0.06)';
    ctx.fillStyle = col;
    if (edge) {
      const z = rnd() * 2000 - 300;
      const x = rnd() < 0.5 ? 925 + (rnd() - 0.5) * 46 : 1275 + (rnd() - 0.5) * 46;
      ctx.beginPath(); ctx.ellipse(X(x), Y(z), S(30 + rnd() * 50), S(12 + rnd() * 22), 0, 0, TAU); ctx.fill();
    } else {
      const x = rnd() * 2800 - 300;
      const z = rnd() < 0.5 ? 530 + (rnd() - 0.5) * 44 : 870 + (rnd() - 0.5) * 44;
      ctx.beginPath(); ctx.ellipse(X(x), Y(z), S(34 + rnd() * 46), S(12 + rnd() * 20), 0, 0, TAU); ctx.fill();
    }
  }
  // wheel ruts
  ctx.lineCap = 'round';
  for (const [rx, a] of [[1000, 0.22], [1200, 0.20]]) {
    ctx.strokeStyle = `rgba(20,12,9,${a})`; ctx.lineWidth = S(15);
    ctx.setLineDash([S(110), S(34), S(60), S(50)]);
    ctx.beginPath(); ctx.moveTo(X(rx + 8), Y(-260));
    for (let z = -260; z <= 1680; z += 120) ctx.lineTo(X(rx + Math.sin(z * 0.012) * 9), Y(z));
    ctx.stroke();
  }
  for (const rz of [632, 768]) {
    ctx.strokeStyle = 'rgba(20,12,9,0.16)'; ctx.lineWidth = S(12);
    ctx.setLineDash([S(130), S(70), S(70), S(44)]);
    ctx.beginPath(); ctx.moveTo(X(-260), Y(rz));
    for (let x = -260; x <= 2460; x += 140) ctx.lineTo(X(x), Y(rz + Math.sin(x * 0.01) * 7));
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // -- stains, potholes, scorch marks
  for (let i = 0; i < 26; i++) {
    const x = X(rnd() * 2800 - 300), y = Y(rnd() * 2000 - 300);
    const rx = S(22 + rnd() * 58), ry = rx * (0.45 + rnd() * 0.4);
    ctx.fillStyle = `rgba(12,8,7,${0.12 + rnd() * 0.16})`;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rnd() * 3, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(210,160,110,0.06)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y - 2, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.85); ctx.stroke();
  }
  // scorch under fire drums
  for (const [fx, fz] of [[235, 505], [1965, 500], [255, 1210], [1945, 1205]]) {
    const g = ctx.createRadialGradient(X(fx), Y(fz), 0, X(fx), Y(fz), S(130));
    g.addColorStop(0, 'rgba(8,5,4,0.62)'); g.addColorStop(0.55, 'rgba(14,8,6,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X(fx), Y(fz), S(130), 0, TAU); ctx.fill();
    for (let i = 0; i < 26; i++) {
      const a = rnd() * TAU, d = S(24 + rnd() * 74);
      ctx.fillStyle = `rgba(255,150,60,${0.05 + rnd() * 0.10})`;
      ctx.beginPath(); ctx.arc(X(fx) + Math.cos(a) * d, Y(fz) + Math.sin(a) * d, S(2 + rnd() * 5), 0, TAU); ctx.fill();
    }
  }

  // -- central batik-kawung sun medallion at (1100, 700), R=240 (muted so fighters pop)
  const cx = X(1100), cy = Y(700), R = S(240);
  ctx.save();
  const sh = ctx.createRadialGradient(cx, cy, R * 0.8, cx, cy, R * 1.15);
  sh.addColorStop(0, 'rgba(8,5,4,0.5)'); sh.addColorStop(0.6, 'rgba(8,5,4,0.24)'); sh.addColorStop(1, 'rgba(8,5,4,0)');
  ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(cx, cy, R * 1.15, 0, TAU); ctx.fill();
  // outer dark keyline + muted crimson field
  ctx.fillStyle = '#2f1510'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
  ctx.fillStyle = '#70211b'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.975, 0, TAU); ctx.fill();
  // sun-ray ring (muted terracotta / dull gold)
  const NR = 40;
  for (let i = 0; i < NR; i++) {
    const a0 = (i / NR) * TAU, a1 = ((i + 0.58) / NR) * TAU;
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.955, a0, a1); ctx.arc(cx, cy, R * 0.80, a1, a0, true); ctx.closePath();
    ctx.fillStyle = i % 2 ? '#c08f42' : '#9c3e28'; ctx.fill();
  }
  ctx.strokeStyle = '#2f1510'; ctx.lineWidth = S(7);
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.80, 0, TAU); ctx.stroke();
  // dusty ivory kawung band
  ctx.fillStyle = '#d3bb8e'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.785, 0, TAU); ctx.fill();
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * TAU + 0.04;
    const rr = R * 0.695;
    drawKawung(ctx, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, R * 0.05, a + Math.PI / 4, ['#6e211b', '#8f3a26', '#621c18', '#7d2f20']);
  }
  ctx.strokeStyle = '#2f1510'; ctx.lineWidth = S(6);
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.61, 0, TAU); ctx.stroke();
  // terracotta band with muted cream dashes
  ctx.fillStyle = '#8a3a27'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.60, 0, TAU); ctx.fill();
  for (let i = 0; i < 52; i++) {
    const a = (i / 52) * TAU;
    ctx.save(); ctx.translate(cx + Math.cos(a) * R * 0.565, cy + Math.sin(a) * R * 0.565); ctx.rotate(a);
    ctx.fillStyle = i % 2 ? '#d6bf94' : '#2f1510';
    ctx.beginPath(); ctx.ellipse(0, 0, R * 0.022, R * 0.011, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.strokeStyle = '#2f1510'; ctx.lineWidth = S(6);
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.52, 0, TAU); ctx.stroke();
  // deep maroon inner field
  ctx.fillStyle = '#4c1915'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.51, 0, TAU); ctx.fill();
  // giant kawung rosette: 4 cardinal petals + 4 diagonal petals
  for (let k = 0; k < 4; k++) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(k * Math.PI / 2);
    // cardinal petal
    ctx.beginPath(); ctx.ellipse(R * 0.30, 0, R * 0.185, R * 0.085, 0, 0, TAU);
    ctx.fillStyle = k % 2 ? '#b8893d' : '#cdb488'; ctx.fill();
    ctx.lineWidth = S(4); ctx.strokeStyle = '#2f1510'; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(R * 0.30, 0, R * 0.11, R * 0.042, 0, 0, TAU);
    ctx.fillStyle = '#84301f'; ctx.fill();
    ctx.restore();
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(k * Math.PI / 2 + Math.PI / 4);
    ctx.beginPath(); ctx.ellipse(R * 0.27, 0, R * 0.10, R * 0.055, 0, 0, TAU);
    ctx.fillStyle = '#9c4529'; ctx.fill();
    ctx.lineWidth = S(3.4); ctx.strokeStyle = '#2f1510'; ctx.stroke();
    ctx.restore();
  }
  // center sun
  ctx.fillStyle = '#b98434'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.125, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#2f1510'; ctx.lineWidth = S(5); ctx.stroke();
  ctx.fillStyle = '#70211b'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.055, 0, TAU); ctx.fill();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * R * 0.2, cy + Math.sin(a) * R * 0.2, R * 0.014, 0, TAU);
    ctx.fillStyle = '#cdb488'; ctx.fill();
  }
  // heavy wear over medallion: asphalt speckle, blotches, cracks — reads as old worn street paint
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.975, 0, TAU); ctx.clip();
  for (let i = 0; i < 1500; i++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * R;
    ctx.fillStyle = rnd() < 0.68 ? `rgba(38,27,22,${0.14 + rnd() * 0.26})` : `rgba(240,215,175,${0.03 + rnd() * 0.06})`;
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, S(1 + rnd() * 3.2), 0, TAU); ctx.fill();
  }
  for (let i = 0; i < 11; i++) {
    const a = rnd() * TAU, d = R * (0.4 + rnd() * 0.58), rr = R * (0.12 + rnd() * 0.24);
    const g = ctx.createRadialGradient(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0, cx + Math.cos(a) * d, cy + Math.sin(a) * d, rr);
    g.addColorStop(0, `rgba(36,25,21,${0.28 + rnd() * 0.2})`); g.addColorStop(1, 'rgba(36,25,21,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, rr, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(16,9,7,0.55)'; ctx.lineWidth = S(3.2);
  for (let i = 0; i < 5; i++) {
    let a = rnd() * TAU, d = R * 0.1, px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d;
    ctx.beginPath(); ctx.moveTo(px, py);
    for (let s = 0; s < 9; s++) { a += (rnd() - 0.5) * 0.9; d += R * (0.06 + rnd() * 0.07); px += Math.cos(a) * d * 0.16; py += Math.sin(a) * d * 0.16; ctx.lineTo(px, py); }
    ctx.stroke();
  }
  ctx.restore();
  // outer worn ring scratches
  ctx.strokeStyle = 'rgba(22,13,10,0.55)'; ctx.lineWidth = S(4);
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.972, 0.3, 1.25); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.972, 3.4, 4.3); ctx.stroke();
  ctx.restore();

  // -- scattered paper money & market debris across the arena (slightly muted)
  const bills = ['#bdb793', '#a8b58d', '#c4a189', '#cdb97a', '#c4bea4', '#b3a279'];
  for (let i = 0; i < 190; i++) {
    const wx = 30 + rnd() * 2140, wz = 30 + rnd() * 1340;
    const ang = rnd() * TAU, bw = S(17), bh = S(9);
    const x = X(wx), y = Y(wz);
    ctx.save(); ctx.translate(x + 2, y + 2); ctx.rotate(ang);
    ctx.fillStyle = 'rgba(10,6,5,0.32)'; ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
    ctx.restore();
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.fillStyle = bills[Math.floor(rnd() * bills.length)]; ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
    ctx.fillStyle = 'rgba(60,45,30,0.55)'; ctx.fillRect(-bw * 0.32, -bh * 0.28, bw * 0.2, bh * 0.56);
    ctx.fillRect(bw * 0.12, -bh * 0.2, bw * 0.22, bh * 0.4);
    ctx.strokeStyle = 'rgba(60,45,30,0.45)'; ctx.lineWidth = 1; ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
    ctx.restore();
  }
  // cardboard scraps
  for (let i = 0; i < 22; i++) {
    const wx = 60 + rnd() * 2080, wz = 60 + rnd() * 1280;
    ctx.save(); ctx.translate(X(wx), Y(wz)); ctx.rotate(rnd() * TAU);
    ctx.fillStyle = `rgba(150,104,62,${0.4 + rnd() * 0.3})`;
    ctx.fillRect(-S(22), -S(14), S(44), S(28));
    ctx.strokeStyle = 'rgba(30,18,12,0.4)'; ctx.lineWidth = 2; ctx.strokeRect(-S(22), -S(14), S(44), S(28));
    ctx.restore();
  }
  // leaves & plastic specks
  for (let i = 0; i < 150; i++) {
    const x = rnd() * W, y = rnd() * H;
    const cols = ['rgba(86,96,44,0.55)', 'rgba(52,66,34,0.55)', 'rgba(140,86,40,0.5)', 'rgba(210,200,180,0.35)'];
    ctx.fillStyle = cols[Math.floor(rnd() * cols.length)];
    ctx.beginPath(); ctx.ellipse(x, y, S(3 + rnd() * 5), S(1.5 + rnd() * 3), rnd() * TAU, 0, TAU); ctx.fill();
  }
  // painted worn directional arrows near lanes (soft ochre)
  function arrow(wx, wz, ang) {
    ctx.save(); ctx.translate(X(wx), Y(wz)); ctx.rotate(ang);
    ctx.fillStyle = 'rgba(214,168,98,0.17)';
    ctx.beginPath(); ctx.moveTo(0, -S(46)); ctx.lineTo(S(30), 0); ctx.lineTo(S(12), 0); ctx.lineTo(S(12), S(46)); ctx.lineTo(-S(12), S(46)); ctx.lineTo(-S(12), 0); ctx.lineTo(-S(30), 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  arrow(1100, 190, 0); arrow(1100, 1210, Math.PI); arrow(430, 700, Math.PI / 2); arrow(1770, 700, -Math.PI / 2);

  // -- border shading (baked contact shadow under stalls) + vignette outside playable field
  function edgeGrad(x0, y0, x1, y1, rx, ry, rw, rh, a) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `rgba(10,6,5,${a})`); g.addColorStop(1, 'rgba(10,6,5,0)');
    ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh);
  }
  edgeGrad(0, Y(-40), 0, Y(340), 0, 0, W, Y(340), 0.5);
  edgeGrad(0, Y(1740), 0, Y(1250), 0, Y(1250), W, H - Y(1250), 0.55);
  edgeGrad(X(-80), 0, X(430), 0, 0, 0, X(430), H, 0.45);
  edgeGrad(X(2300), 0, X(1780), 0, X(1780), 0, W - X(1780), H, 0.48);
  // outer wasteland darkening beyond ground plane edges
  edgeGrad(0, 0, 0, H * 0.16, 0, 0, W, H * 0.16, 0.5);
  edgeGrad(0, H, 0, H * 0.86, 0, H * 0.86, W, H * 0.14, 0.5);
}

function paintStripes(a, b, n) {
  return (ctx, w, h) => {
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? a : b;
      ctx.fillRect((i * w) / n, 0, w / n + 1, h);
    }
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.26)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(30,14,10,0.28)'; ctx.fillRect(0, h - 6, w, 6);
  };
}

function paintSignAtlas(ctx, W, H) {
  const cols = 4, rows = 2, cw = W / cols, ch = H / rows;
  const cells = [
    ['ES TEH', '#2f6f8a', '#fff3d0', '#153746'],
    ['GORENGAN', '#e0a12e', '#561a12', '#7a4a12'],
    ['BAKSO', '#b52f25', '#fff0cc', '#5e1410'],
    ['KOPI', '#5a3a22', '#ffe2a8', '#2e1b0e'],
    ['SEMBAKO', '#3f7a4c', '#fff3d0', '#1e4028'],
    ['ROKOK', '#8f2620', '#ffe9b8', '#4a0f0c'],
    ['OBAT', '#e8dcc0', '#7a1f18', '#a8946e'],
    ['BECAK', '#d06a2a', '#fff3d8', '#6e3210'],
  ];
  cells.forEach(([text, bg, fg, border], i) => {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
    ctx.fillStyle = border; ctx.fillRect(x, y, cw, ch);
    ctx.fillStyle = bg; ctx.fillRect(x + 7, y + 7, cw - 14, ch - 14);
    ctx.strokeStyle = fg; ctx.lineWidth = 3; ctx.strokeRect(x + 14, y + 13, cw - 28, ch - 26);
    ctx.fillStyle = fg;
    for (const rx of [x + 12, x + cw - 12]) for (const ry of [y + 16, y + ch - 16]) { ctx.beginPath(); ctx.arc(rx, ry, 3, 0, TAU); ctx.fill(); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let size = 62; ctx.font = `900 ${size}px ${FONT}`;
    while (ctx.measureText(text).width > cw - 46 && size > 18) { size -= 3; ctx.font = `900 ${size}px ${FONT}`; }
    // soft dark drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillText(text, x + cw / 2 + 3, y + ch * 0.46 + 3);
    ctx.fillStyle = fg; ctx.fillText(text, x + cw / 2, y + ch * 0.46);
    ctx.globalAlpha = 0.7;
    ctx.fillRect(x + cw * 0.3, y + ch * 0.76, cw * 0.4, 4);
    ctx.fillRect(x + cw * 0.38, y + ch * 0.83, cw * 0.24, 3);
    ctx.globalAlpha = 1;
  });
}

function paintPosterAtlas(ctx, W, H) {
  const cols = 4, cw = W / cols;
  ctx.fillStyle = '#2a1a14'; ctx.fillRect(0, 0, W, H);
  const cells = [
    { bg: '#e8d6ac', title: ['PILKADA', 'DAMAI?'], col: '#9c241d', sub: '#3a241a' },
    { bg: '#a82a22', title: ['HARGA', 'NAIK!'], col: '#ffe6a8', sub: '#f0b23a' },
    { bg: '#2c4d66', title: ['AYO', 'LAPOR!'], col: '#f3e2bc', sub: '#e8b23a' },
    { bg: '#e3b23a', title: ['DISKON', '0%'], col: '#8f211a', sub: '#3a241a' },
  ];
  cells.forEach((c, i) => {
    const x = i * cw;
    ctx.fillStyle = c.bg; ctx.fillRect(x + 6, 6, cw - 12, H - 12);
    ctx.strokeStyle = c.sub; ctx.lineWidth = 8; ctx.strokeRect(x + 16, 16, cw - 32, H - 32);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = c.col; ctx.font = `900 62px ${FONT}`;
    ctx.fillText(c.title[0], x + cw / 2, 86);
    ctx.fillText(c.title[1], x + cw / 2, 152);
    // graphic blobs
    ctx.save(); ctx.translate(x + cw / 2, 320);
    if (i === 0) {
      ctx.fillStyle = c.col; ctx.beginPath(); ctx.arc(0, 0, 82, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e8d6ac'; ctx.beginPath(); ctx.arc(0, -26, 30, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 48, 48, 38, 0, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#e8d6ac'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(-80, -86); ctx.lineTo(-28, -52); ctx.stroke();
    } else if (i === 1) {
      ctx.strokeStyle = c.sub; ctx.lineWidth = 18; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-72, 62); ctx.lineTo(-22, 8); ctx.lineTo(-48, 2); ctx.lineTo(28, -46); ctx.lineTo(8, -58); ctx.lineTo(76, -84); ctx.stroke();
      ctx.fillStyle = c.col; ctx.font = `900 54px ${FONT}`; ctx.fillText('$$$', 0, 96);
    } else if (i === 2) {
      ctx.fillStyle = c.sub; ctx.beginPath(); ctx.moveTo(-88, -30); ctx.lineTo(10, -66); ctx.lineTo(10, 18); ctx.lineTo(-88, -12); ctx.closePath(); ctx.fill();
      ctx.fillRect(10, -44, 44, 40);
      ctx.strokeStyle = c.col; ctx.lineWidth = 12; ctx.lineCap = 'round';
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(58, -24, 26 + k * 26, -0.55, 0.55); ctx.stroke(); }
    } else {
      ctx.strokeStyle = c.col; ctx.lineWidth = 22; ctx.beginPath(); ctx.arc(0, 0, 72, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-52, 52); ctx.lineTo(52, -52); ctx.stroke();
      ctx.fillStyle = c.col; ctx.font = `900 80px ${FONT}`; ctx.fillText('0%', 0, 6);
    }
    ctx.restore();
    ctx.fillStyle = c.col >= '#f' ? c.sub : c.bg; // bottom band
    ctx.globalAlpha = 0.85; ctx.fillStyle = c.sub; ctx.fillRect(x + 44, H - 96, cw - 88, 8); ctx.fillRect(x + 62, H - 76, cw - 124, 6); ctx.globalAlpha = 1;
    // tape + wear
    ctx.fillStyle = 'rgba(210,180,130,0.72)';
    ctx.save(); ctx.translate(x + 28, 26); ctx.rotate(-0.5); ctx.fillRect(-24, -9, 48, 18); ctx.restore();
    ctx.save(); ctx.translate(x + cw - 28, H - 26); ctx.rotate(-0.5); ctx.fillRect(-24, -9, 48, 18); ctx.restore();
    ctx.fillStyle = 'rgba(20,12,10,0.2)'; ctx.beginPath(); ctx.moveTo(x + cw - 6, H - 56); ctx.lineTo(x + cw - 6, H - 6); ctx.lineTo(x + cw - 64, H - 6); ctx.closePath(); ctx.fill();
  });
}

function paintSky(ctx, W, H) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#261223'); g.addColorStop(0.30, '#5a2329'); g.addColorStop(0.55, '#a03b2a');
  g.addColorStop(0.74, '#df6d2f'); g.addColorStop(0.90, '#ffab45'); g.addColorStop(1, '#ffd27a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // glow bloom where the sun sits (x≈0.511W, y≈0.732H)
  const sx = W * 0.511, sy = H * 0.732;
  const gl = ctx.createRadialGradient(sx, sy, 0, sx, sy, W * 0.42);
  gl.addColorStop(0, 'rgba(255,225,150,0.75)'); gl.addColorStop(0.3, 'rgba(255,160,70,0.42)'); gl.addColorStop(1, 'rgba(255,120,50,0)');
  ctx.fillStyle = gl; ctx.fillRect(0, 0, W, H);
  // streaky clouds
  const rnd = mulberry32(77);
  for (let i = 0; i < 46; i++) {
    const y = H * (0.12 + rnd() * 0.62), x = rnd() * W, w = 90 + rnd() * 340, h = 5 + rnd() * 14;
    const low = y > H * 0.5;
    ctx.fillStyle = low ? `rgba(255,180,100,${0.08 + rnd() * 0.18})` : `rgba(48,18,34,${0.18 + rnd() * 0.25})`;
    ctx.beginPath(); ctx.ellipse(x, y, w, h, 0, 0, TAU); ctx.fill();
    if (low) { ctx.fillStyle = `rgba(70,25,32,${0.10 + rnd() * 0.14})`; ctx.beginPath(); ctx.ellipse(x + w * 0.2, y + h * 1.4, w * 0.8, h * 0.8, 0, 0, TAU); ctx.fill(); }
  }
  // birds
  ctx.strokeStyle = 'rgba(30,12,18,0.75)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const bx = W * (0.16 + rnd() * 0.3), by = H * (0.28 + rnd() * 0.22), s = 8 + rnd() * 9;
    ctx.beginPath(); ctx.moveTo(bx - s, by - s * 0.3); ctx.quadraticCurveTo(bx - s * 0.4, by - s * 0.8, bx, by); ctx.quadraticCurveTo(bx + s * 0.4, by - s * 0.8, bx + s, by - s * 0.3); ctx.stroke();
  }
}

function paintSun(ctx, W, H) {
  const cx = W / 2, cy = H / 2, R = W * 0.49;
  ctx.clearRect(0, 0, W, H);
  const g = ctx.createRadialGradient(cx - R * 0.18, cy - R * 0.22, R * 0.05, cx, cy, R);
  g.addColorStop(0, '#fff6cf'); g.addColorStop(0.35, '#ffd873'); g.addColorStop(0.68, '#ff9c3c'); g.addColorStop(0.92, '#f2612a'); g.addColorStop(1, '#d9431f');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
  // retro setting-sun slits across lower half
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip();
  ctx.globalCompositeOperation = 'destination-out';
  const slits = [[0.34, 7], [0.46, 10], [0.58, 14], [0.70, 19], [0.82, 26]];
  for (const [v, h] of slits) {
    const y = cy + R * v * 0.92;
    ctx.fillStyle = 'rgba(0,0,0,0.95)';
    ctx.beginPath(); ctx.ellipse(cx, y, R * 1.02, h, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
  // inner bright core
  const cg = ctx.createRadialGradient(cx - R * 0.15, cy - R * 0.2, 0, cx, cy, R * 0.62);
  cg.addColorStop(0, 'rgba(255,250,220,0.75)'); cg.addColorStop(1, 'rgba(255,220,140,0)');
  ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
}

function paintBill(ctx, W, H) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#d3d2ac'; ctx.fillRect(1, 1, W - 2, H - 2);
  ctx.strokeStyle = '#7e8a64'; ctx.lineWidth = 3; ctx.strokeRect(3, 3, W - 6, H - 6);
  ctx.fillStyle = '#8f9a72'; ctx.beginPath(); ctx.ellipse(W * 0.26, H * 0.5, W * 0.12, H * 0.28, 0, 0, TAU); ctx.fill();
  ctx.fillRect(W * 0.46, H * 0.3, W * 0.36, 4); ctx.fillRect(W * 0.46, H * 0.46, W * 0.3, 4); ctx.fillRect(W * 0.46, H * 0.62, W * 0.38, 4);
  ctx.fillStyle = '#b0603a'; ctx.beginPath(); ctx.arc(W * 0.86, H * 0.26, 5, 0, TAU); ctx.fill();
}

// ===========================================================================
// STAGE 1 BUILDER
// ===========================================================================
export function buildStage1(scene) {
  const group = new THREE.Group();
  group.name = 'stage1_pasar_rebutan';

  // ------------------------------------------------------------------ materials
  const M = {
    wood: toonMat(0x8a4f2b), woodDark: toonMat(0x58331f), woodLight: toonMat(0xb57a45), bamboo: toonMat(0xc9a25a),
    roofRed: toonMat(0xa8372a), roofBrown: toonMat(0x6e3d27), terracotta: toonMat(0xc25a34),
    crate: toonMat(0xc08a4a), crateDark: toonMat(0x8f5c30),
    metal: toonMat(0x6f7478), metalDark: toonMat(0x3c4045),
    drumRust: toonMat(0x8f4a2a), drumRed: toonMat(0xb23a2a), drumBlue: toonMat(0x3d6288),
    brick: toonMat(0x96483a), plaster: toonMat(0xd2ab7a), stone: toonMat(0x8a7a6c),
    foliage: toonMat(0x3e6a3a), foliage2: toonMat(0x567c3b), foliageDark: toonMat(0x2a4b31), trunk: toonMat(0x5c3c26),
    clothRed: toonMat(0xa82a22), clothBlue: toonMat(0x2f597a), clothYellow: toonMat(0xe2ab3a), clothCream: toonMat(0xe6d2a8),
    clothGreen: toonMat(0x3f7a52), clothOrange: toonMat(0xd8702c),
    produceO: toonMat(0xe8862a), produceR: toonMat(0xc9342a), produceG: toonMat(0x6a9a3a), produceY: toonMat(0xe8c04a),
    sack: toonMat(0xc2a070), plastic: toonMat(0xd8d2c4), glass: toonMat(0x4a6a6a),
    lanternGlass: toonMat(0xffc45a, { emissive: 0xff8f24, emissiveIntensity: 1.6 }),
    window: basicMat(0xffc45a, { fog: false, toneMapped: false }),
    skylineNear: basicMat(0x3d1c18, { fog: true }),
    skylineFar: basicMat(0x7c3c29, { fog: false }),
    wire: new THREE.LineBasicMaterial({ color: 0x1d100c, transparent: true, opacity: 0.9 }),
  };

  // stripes
  const stripeTex = {
    red: canvasTexture(128, 128, paintStripes('#c8352a', '#f4e6cc', 7)),
    green: canvasTexture(128, 128, paintStripes('#3f7f55', '#f1e3c4', 7)),
    orange: canvasTexture(128, 128, paintStripes('#e58a2e', '#fbe9c0', 7)),
    blue: canvasTexture(128, 128, paintStripes('#3c6a92', '#f2e4c8', 7)),
    yellow: canvasTexture(128, 128, paintStripes('#c93a2a', '#f0b93e', 7)),
  };
  const stripeMat = {};
  for (const k in stripeTex) stripeMat[k] = toonMat(0xffffff, { map: stripeTex[k] });

  // atlas textures
  const signAtlasTex = canvasTexture(1024, 512, paintSignAtlas);
  const signMat = basicMat(0xffffff, { map: signAtlasTex, side: THREE.DoubleSide });
  const posterTex = canvasTexture(1024, 512, paintPosterAtlas);
  const posterMat = basicMat(0xffffff, { map: posterTex, side: THREE.DoubleSide });
  const glowTex = canvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.7)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  const billTex = canvasTexture(64, 32, paintBill);

  // ------------------------------------------------------------------ batcher
  const buckets = new Map();
  let curT = new THREE.Matrix4();
  const tStack = [];
  const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();

  function withT(x, z, ry, fn) {
    tStack.push(curT);
    const local = new THREE.Matrix4().makeRotationY(ry);
    local.setPosition(x, 0, z);
    curT = curT.clone().multiply(local);
    fn();
    curT = tStack.pop();
  }
  function wPoint(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(curT); }

  function addRaw(geom, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    if (geom.index) { const g2 = geom.toNonIndexed(); geom.dispose(); geom = g2; }
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
    _m.compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz));
    _m2.multiplyMatrices(curT, _m);
    geom.applyMatrix4(_m2);
    let arr = buckets.get(mat);
    if (!arr) { arr = []; buckets.set(mat, arr); }
    arr.push(geom);
  }
  const box = (mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => addRaw(new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz);
  const boxB = (mat, w, h, d, x, yb, z, ry = 0) => box(mat, w, h, d, x, yb + h / 2, z, 0, ry, 0);
  const cylC = (mat, rt, rb, h, x, yc, z, seg = 9, rx = 0, ry = 0, rz = 0) => addRaw(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, yc, z, rx, ry, rz);
  const cylB = (mat, rt, rb, h, x, yb, z, seg = 9, rx = 0, ry = 0, rz = 0) => cylC(mat, rt, rb, h, x, yb + h / 2, z, seg, rx, ry, rz);
  const sph = (mat, r, x, y, z, sx = 1, sy = 1, sz = 1, ws = 8, hs = 6) => addRaw(new THREE.SphereGeometry(r, ws, hs), mat, x, y, z, 0, 0, 0, sx, sy, sz);
  const coneB = (mat, r, h, x, yb, z, seg = 8, rx = 0, ry = 0, rz = 0) => addRaw(new THREE.ConeGeometry(r, h, seg), mat, x, yb + h / 2, z, rx, ry, rz);

  function atlasPlane(mat, w, h, x, y, z, rx, ry, rz, col, row, cols, rows) {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.attributes.uv;
    const u0 = col / cols, u1 = (col + 1) / cols, vT = 1 - row / rows, vB = 1 - (row + 1) / rows;
    uv.setXY(0, u0, vT); uv.setXY(1, u1, vT); uv.setXY(2, u0, vB); uv.setXY(3, u1, vB);
    uv.needsUpdate = true;
    addRaw(g, mat, x, y, z, rx, ry, rz);
  }

  // animation collections
  const bulbPos = [];          // {x,y,z,r}
  const bulbGlowPos = [], bulbGlowCol = [];
  const wireSegs = [];         // {a:Vector3,b:Vector3}
  const lanternGlowPos = [];
  const extraTextures = [glowTex, billTex, signAtlasTex, posterTex, ...Object.values(stripeTex)];

  function addBulb(p, r = 5.5, glow = true, glowR = 1, glowG = 0.72, glowB = 0.36) {
    bulbPos.push({ x: p.x, y: p.y, z: p.z, r });
    if (glow) { bulbGlowPos.push(p.x, p.y, p.z); bulbGlowCol.push(glowR, glowG, glowB); }
  }
  function addWire(a, b, sag = 20, segs = 8) {
    let prev = null;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = new THREE.Vector3().lerpVectors(a, b, t);
      p.y -= sag * 4 * t * (1 - t);
      if (prev) wireSegs.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
      prev = p;
    }
  }

  // ===========================================================================
  // GROUND
  // ===========================================================================
  const floorTex = canvasTexture(2560, 1829, paintFloor, { anisotropy: 8 });
  extraTextures.push(floorTex);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2800, 2000), toonMat(0xffffff, { map: floorTex }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(1100, 0, 700);
  floor.name = 'ground';
  group.add(floor);

  // ===========================================================================
  // SKY · SUN · SKYLINE
  // ===========================================================================
  const skyTex = canvasTexture(1024, 512, paintSky);
  extraTextures.push(skyTex);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(7000, 2200), basicMat(0xffffff, { map: skyTex, fog: false, toneMapped: false }));
  sky.position.set(1100, 800, -650);
  sky.name = 'sky';
  group.add(sky);

  const sunTex = canvasTexture(512, 512, paintSun);
  extraTextures.push(sunTex);
  const sunMat = basicMat(0xffffff, { map: sunTex, transparent: true, fog: false, toneMapped: false, depthWrite: false });
  const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(540, 56), sunMat);
  sunDisc.position.set(1180, 292, -560);
  sunDisc.renderOrder = -5;
  group.add(sunDisc);

  const sunGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xff8a3a, transparent: true, opacity: 0.66, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false, toneMapped: false });
  const sunGlow = new THREE.Sprite(sunGlowMat);
  sunGlow.scale.set(2300, 2300, 1);
  sunGlow.position.set(1180, 292, -548);
  group.add(sunGlow);

  // --- skyline (near + far layers)
  (function buildSkyline() {
    // far layer at z=-440
    const far = [[-160, 170, 330], [30, 120, 260], [190, 150, 360], [380, 130, 300], [560, 170, 255], [760, 130, 215], [890, 105, 138],
      [1010, 130, 112], [1200, 140, 96], [1350, 130, 124], [1500, 120, 190], [1690, 160, 395], [1860, 130, 310], [2010, 160, 345],
      [2190, 130, 285], [2350, 170, 330], [2540, 140, 260]];
    for (const [x, w, h] of far) {
      boxB(M.skylineFar, w, h, 60, x + w / 2, 0, -450);
      if (h > 300) {
        box(M.skylineFar, w * 0.3, 44, 44, x + w / 2, h + 22, -450);
        box(M.skylineFar, 8, 60, 8, x + w / 2, h + 72, -450);
      } else if (h > 230) {
        box(M.skylineFar, w * 0.55, 26, 46, x + w / 2, h + 13, -450);
      }
    }
    // bridge-ish crane silhouette far left
    box(M.skylineFar, 10, 330, 10, -90, 170, -445);
    box(M.skylineFar, 260, 12, 10, 20, 330, -445);
    box(M.skylineFar, 8, 90, 8, 120, 290, -445);

    // near layer at z=-250
    const near = [[-200, 150, 210], [-40, 120, 285], [100, 160, 175], [280, 130, 245], [430, 160, 130], [610, 120, 215],
      [750, 150, 150], [880, 130, 102], [1020, 160, 86], [1190, 130, 76], [1330, 140, 94], [1480, 130, 118],
      [1630, 160, 205], [1800, 130, 168], [1950, 150, 240], [2110, 130, 178], [2260, 160, 255], [2440, 140, 200]];
    for (const [x, w, h] of near) {
      boxB(M.skylineNear, w, h, 54, x + w / 2, 0, -250);
      // rooftop clutter
      if (h > 150) {
        boxB(M.skylineNear, w * 0.32, 26, 30, x + w * 0.3, h, -250);
        if (h > 200) {
          cylB(M.skylineNear, 16, 16, 28, x + w * 0.68, h + 18, -250, 8);
          boxB(M.skylineNear, 5, 40, 5, x + w * 0.68, h, -250);
        }
      }
      // lit windows facing camera (+z)
      const cols = Math.max(2, Math.floor((w - 24) / 26));
      const rows = Math.max(2, Math.floor((h - 30) / 34));
      const rnd = mulberry32(Math.floor(x * 13 + 7));
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
        if (rnd() < 0.34) {
          atlasPlane(M.window, 11, 15, x + 20 + c * ((w - 40) / Math.max(1, cols - 1)), 28 + r * 32, -222.6, 0, 0, 0, 0, 0, 1, 1);
        }
      }
    }
    // mosque dome + minaret (Indonesian skyline flavour) at x≈560
    sph(M.skylineNear, 42, 536, 226, -248, 1, 0.95, 1, 12, 8);
    box(M.skylineNear, 88, 20, 46, 536, 180, -248);
    cylC(M.skylineNear, 2, 5, 30, 536, 278, -248, 6);
    boxB(M.skylineNear, 15, 170, 15, 462, 120, -248);
    sph(M.skylineNear, 12, 462, 296, -248, 1, 1.2, 1, 8, 6);
    // rooftop billboard frame
    box(M.skylineNear, 12, 70, 12, 1700, 232, -242);
    box(M.skylineNear, 12, 70, 12, 1830, 232, -242);
    box(M.skylineNear, 160, 70, 10, 1765, 296, -242);
  })();

  // ===========================================================================
  // PREFABS
  // ===========================================================================
  function crate(x, yb, z, s, ry = 0, mat = M.crate) {
    withT(x, z, ry, () => {
      boxB(mat, s, s, s, 0, yb, 0);
      boxB(M.crateDark, s + 3, 6, s + 3, 0, yb + 2, 0);
      boxB(M.crateDark, s + 3, 6, s + 3, 0, yb + s - 8, 0);
      box(M.crateDark, s + 2, 5, 4, 0, yb + s / 2, s / 2 + 1, 0, 0, 0.72);
    });
  }
  function cratePile(cx, cz, ry, seed, n = 4) {
    const rnd = mulberry32(seed * 733 + 5);
    withT(cx, cz, ry, () => {
      let x = 0;
      for (let i = 0; i < n; i++) {
        const s = 38 + rnd() * 12;
        const mat = rnd() < 0.35 ? M.crateDark : M.crate;
        if (i === 0) crate(0, 0, 0, s, (rnd() - 0.5) * 0.3, mat);
        else if (i === 1) { /* handled by stack */ }
        else { x += s + 6; crate(x, 0, (rnd() - 0.5) * 10, s, (rnd() - 0.5) * 0.35, mat); }
      }
      const sTop = 36 + rnd() * 8;
      crate(-6 + rnd() * 14, 48, (rnd() - 0.5) * 8, sTop, (rnd() - 0.5) * 0.5, rnd() < 0.5 ? M.crate : M.crateDark);
      if (n > 4) crate(48 + rnd() * 8, 48, 2, 38, (rnd() - 0.5) * 0.4, M.crate);
      // spilled produce on top / side
      for (let i = 0; i < 5; i++) sph([M.produceO, M.produceR, M.produceG][Math.floor(rnd() * 3)], 8, -20 + rnd() * 80, 48 + (i < 3 ? 44 : 10), 6 + rnd() * 14, 1, 0.9, 1, 7, 5);
    });
  }
  function barrel(x, z, mat = M.drumBlue, h = 52, r = 24) {
    cylB(mat, r, r, h, x, 0, z, 10);
    cylC(M.metalDark, r + 1.5, r + 1.5, 5, x, h * 0.28, z, 10);
    cylC(M.metalDark, r + 1.5, r + 1.5, 5, x, h * 0.74, z, 10);
    cylC(mat, r * 0.82, r * 0.82, 3, x, h + 1.5, z, 10);
  }
  function sackPile(cx, cz, ry, seed, n = 3) {
    const rnd = mulberry32(seed * 311 + 9);
    withT(cx, cz, ry, () => {
      for (let i = 0; i < n; i++) {
        const lx = (i === 0 ? 0 : (i % 2 ? 34 : -34) + (rnd() - 0.5) * 8);
        const ly = i === 2 && n > 3 ? 30 : 0;
        sph(M.sack, 24, lx, 17 + (i > 2 ? 30 : 0), (rnd() - 0.5) * 14, 1.15, 0.72, 0.85, 8, 6);
        if (i === 0) sph(M.sack, 20, 4, 46, 2, 1.1, 0.7, 0.85, 8, 6);
      }
    });
  }
  function basket(x, z, r = 24, h = 34) {
    cylB(M.woodLight, r * 0.82, r, h, x, 0, z, 10);
    cylC(M.crateDark, r * 0.88, r * 0.88, 5, x, h, z, 10);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      sph([M.produceO, M.produceG, M.produceR, M.produceY][i % 4], 8, x + Math.cos(a) * r * 0.42, h + 6, z + Math.sin(a) * r * 0.42, 1, 0.9, 1, 7, 5);
    }
  }
  function tree(cx, cz, seed, sc = 1) {
    const rnd = mulberry32(seed * 571 + 3);
    withT(cx, cz, 0, () => {
      cylB(M.trunk, 12 * sc, 20 * sc, 140 * sc, 0, 0, 0, 7);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + rnd() * 0.8;
        const rr = (34 + rnd() * 16) * sc;
        sph(i % 2 ? M.foliage : M.foliage2, rr, Math.cos(a) * (30 + rnd() * 26) * sc, (152 + rnd() * 62) * sc, Math.sin(a) * (24 + rnd() * 22) * sc, 1, 0.82, 1, 9, 6);
      }
      sph(M.foliageDark, 44 * sc, (rnd() - 0.5) * 30 * sc, 232 * sc, 4 * sc, 1.15, 0.8, 1.1, 9, 6);
      sph(M.foliage2, 40 * sc, 22 * sc, 196 * sc, 16 * sc, 1, 0.85, 1, 8, 6);
      sph(M.foliage, 34 * sc, -30 * sc, 186 * sc, -12 * sc, 1, 0.85, 1, 8, 6);
    });
  }

  // --- warung stall prefab (local: width X, depth Z, front = +Z)
  function stall(cx, cz, ry, o) {
    const { w, d, stripe, sign = [0, 0], seed = 1, goods = 0 } = o;
    const rnd = mulberry32(seed * 977 + 13);
    const h = 134;
    withT(cx, cz, ry, () => {
      const hw = w / 2, hd = d / 2;
      // posts
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) boxB(M.woodDark, 8, h + (sz < 0 ? 12 : 0), 8, sx * (hw - 6), 0, sz * (hd - 6));
      // back tarp panel + shelves
      const backMat = [M.clothCream, M.clothYellow, M.clothGreen, M.clothOrange][(seed + goods) % 4];
      boxB(backMat, w - 24, 112, 5, 0, 32, -hd + 5);
      boxB(M.wood, w - 34, 6, 24, 0, 112, -hd + 24);
      boxB(M.wood, w - 34, 6, 24, 0, 78, -hd + 24);
      // counter
      boxB(M.wood, w - 22, 8, d * 0.36, 0, 52, hd - d * 0.24);
      boxB(M.woodDark, w - 32, 46, 5, 0, 6, hd - d * 0.24 + d * 0.17);
      boxB(M.woodLight, w - 26, 5, 3, 0, 46, hd - d * 0.24 + d * 0.18);
      // awning (sloped) + valance + front bamboo poles
      const awnW = w + 24, zB = -hd - 14, zF = hd + 38, yB = 204, yF = 156;
      const len = zF - zB, tilt = Math.atan2(yB - yF, len);
      box(stripeMat[stripe], awnW, 5, len + 2, 0, (yB + yF) / 2, (zB + zF) / 2, tilt, 0, 0);
      box(stripeMat[stripe], awnW, 25, 4, 0, yF - 12, zF - 1);
      for (const sx of [-1, 1]) boxB(M.bamboo, 5, yF - 2, 5, sx * (hw + 5), 0, zF - 7);
      // ridge trim
      box(stripeMat[stripe], awnW + 6, 7, 8, 0, yB + 2, zB);
      // sign under awning at front
      const sw = Math.min(172, w * 0.64);
      atlasPlane(signMat, sw, sw * 0.5, (rnd() - 0.5) * 26, 112, zF + 2.2, 0, 0, (rnd() - 0.5) * 0.03, sign[0], sign[1], 4, 2);
      // hanging cracker strips at valance
      for (let i = 0; i < 5; i++) {
        const hx = -hw + 24 + i * ((w - 48) / 4);
        const hm = [M.produceY, M.produceO, M.plastic, M.produceR, M.produceG][(i + seed) % 5];
        boxB(hm, 10, 22 + (i % 2) * 6, 4, hx, 108, zF + 4);
      }
      // bulbs under awning front
      const nb = Math.max(3, Math.round(w / 52));
      for (let i = 0; i < nb; i++) {
        const lx = -hw + 18 + i * ((w - 36) / (nb - 1));
        const p = wPoint(lx, yF - 30 + (i % 2) * 3, zF + 7);
        addBulb(p, 5.6, true, 1.0, 0.70 + rnd() * 0.1, 0.34);
      }
      // ---- counter goods
      const trayZ = hd - d * 0.24;
      for (let i = 0; i < 3; i++) {
        const tx = (i - 1) * (w * 0.255);
        boxB(M.woodLight, w * 0.2, 9, 30, tx, 56, trayZ + 2);
        if (goods === 1 && i === 0) {
          // bottles
          for (let b = 0; b < 4; b++) cylB(b % 2 ? M.glass : M.produceO, 5, 6, 26, tx - 20 + b * 13, 65, trayZ + 2, 7);
        } else if (goods === 2) {
          // golden gorengan pile
          for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) sph(M.produceY, 8, tx + (a - 1) * 16, 68 + (a % 2) * 3, trayZ + (b - 0.5) * 13, 1, 0.85, 1, 7, 5);
        } else if (goods === 3) {
          // boxed goods
          for (let a = 0; a < 3; a++) boxB(a % 2 ? M.clothRed : M.plastic, 15, 18, 12, tx - 17 + a * 17, 65, trayZ + 3 + (a % 2) * 6);
        } else {
          const col = [M.produceR, M.produceO, M.produceG, M.produceY][(i + seed) % 4];
          for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) sph(col, 8.5, tx + (a - 1) * 16, 66, trayZ + (b - 0.5) * 14, 1, 0.9, 1, 7, 5);
        }
      }
      // bottles / jars on counter left edge
      for (let b = 0; b < 3; b++) cylB(b % 2 ? M.glass : M.produceR, 5, 6, 24 + b * 3, -hw + 26 + b * 15, 60, trayZ - 26, 7);
      // shelf goods (jars / tins)
      for (let i = 0; i < 6; i++) {
        const gx = -hw + 34 + i * ((w - 68) / 5);
        const gm = [M.glass, M.produceO, M.plastic, M.produceR, M.produceY, M.glass][(i + seed) % 6];
        if (i % 2) sph(gm, 9, gx, 128, -hd + 24, 1, 1.05, 1, 7, 5);
        else cylB(gm, 7, 8, 17, gx, 118, -hd + 24, 7);
      }
      for (let i = 0; i < 5; i++) {
        const gx = -hw + 44 + i * ((w - 88) / 4);
        boxB([M.produceY, M.plastic, M.clothRed, M.produceG][(i + seed) % 4], 20, 20, 16, gx, 84, -hd + 24, (rnd() - 0.5) * 0.3);
      }
      // floor under counter: baskets / sacks
      for (let i = 0; i < 2; i++) {
        const gx = (i ? 1 : -1) * (hw * 0.42);
        cylB(M.woodLight, 15, 18, 24, gx, 0, trayZ - 6, 8);
        sph(i ? M.produceO : M.produceG, 11, gx, 24, trayZ - 6, 1.05, 0.7, 1.05, 7, 5);
      }
      // side cloth flap on one side
      if (seed % 2 === 0) box(backMat, 4, 96, d * 0.55, hw + 2, 110, -hd * 0.3, 0, 0, 0.05);
    });
  }

  // --- gerobak (wooden push cart)
  function gerobak(cx, cz, ry, o = {}) {
    const { roof = 'red', lamp = true, seed = 1 } = o;
    withT(cx, cz, ry, () => {
      // wheels
      for (const sx of [-1, 1]) {
        cylC(M.woodDark, 38, 38, 7, sx * 68, 38, 6, 14, 0, 0, Math.PI / 2);
        cylC(M.woodLight, 10, 10, 9, sx * 68, 38, 6, 8, 0, 0, Math.PI / 2);
        box(M.woodLight, 5, 70, 5, sx * 68, 38, 6, 0, 0, 0);
        box(M.woodLight, 5, 70, 5, sx * 68, 38, 6, Math.PI / 4, 0, 0);
      }
      // body
      boxB(M.wood, 118, 50, 60, 0, 36, 0);
      boxB(M.woodLight, 126, 7, 68, 0, 32, 0);
      boxB(M.woodDark, 124, 6, 66, 0, 84, 0);
      box(M.wood, 116, 20, 3, 0, 58, 31.5);
      // glass display case
      boxB(M.glass, 104, 46, 46, 0, 90, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) boxB(M.woodDark, 5, 52, 5, sx * 53, 88, sz * 24);
      // goods inside display
      for (let i = 0; i < 4; i++) cylB([M.produceO, M.produceY, M.produceR, M.produceG][(i + seed) % 4], 8, 8, 20, -36 + i * 24, 92, 2, 7);
      // roof
      boxB(M.roofRed, 126, 8, 74, 0, 142, 0);
      boxB(M.roofBrown, 130, 6, 12, 0, 148, 0);
      box(stripeMat[roof], 126, 4, 16, 0, 143, 38, 0.25, 0, 0);
      // push handles
      for (const sx of [-1, 1]) box(M.woodDark, 6, 6, 68, sx * 44, 94, -56, 0.25, 0, 0);
      box(M.woodLight, 94, 7, 7, 0, 102, -88);
      // hanging lamp + small sign
      atlasPlane(signMat, 86, 43, 0, 118, 31.5, 0, 0, 0, o.sign ?? [3, 0], 0, 4, 2);
      if (lamp) {
        const p = wPoint(0, 140, 42);
        addBulb(p, 5.4, true, 1.0, 0.70, 0.34);
      }
    });
  }

  // --- becak (pedicab)
  function becak(cx, cz, ry, o = {}) {
    const hood = o.hood ?? M.clothRed;
    withT(cx, cz, ry, () => {
      // rear wheels (passenger side)
      for (const sx of [-1, 1]) {
        cylC(M.woodDark, 36, 36, 6, sx * 48, 36, -24, 14, 0, 0, Math.PI / 2);
        cylC(M.woodLight, 9, 9, 8, sx * 48, 36, -24, 8, 0, 0, Math.PI / 2);
        box(M.woodLight, 4, 64, 4, sx * 48, 36, -24, 0, 0, 0);
        box(M.woodLight, 4, 64, 4, sx * 48, 36, -24, Math.PI / 4, 0, 0);
      }
      // front wheel
      cylC(M.woodDark, 33, 33, 6, 0, 33, 84, 14, 0, 0, Math.PI / 2);
      cylC(M.woodLight, 8, 8, 8, 0, 33, 84, 8, 0, 0, Math.PI / 2);
      // passenger cabin
      boxB(M.wood, 68, 10, 64, 0, 46, -22);
      boxB(hood, 66, 56, 12, 0, 50, -52);
      boxB(hood, 70, 8, 78, 0, 122, -22);
      box(stripeMat[o.stripe ?? 'red'], 70, 22, 4, 0, 112, 18);
      // canopy side curtains
      for (const sx of [-1, 1]) {
        boxB(M.woodDark, 5, 72, 5, sx * 33, 48, -52);
        boxB(hood, 4, 62, 54, sx * 34, 56, -22);
      }
      // seat + cushion
      boxB(M.woodDark, 58, 10, 42, 0, 56, -22);
      boxB(M.clothCream, 52, 8, 36, 0, 66, -20);
      // step
      box(M.woodDark, 56, 6, 18, 0, 40, 14);
      // frame to driver
      box(M.metalDark, 7, 7, 96, 0, 44, 30, -0.12, 0, 0);
      box(M.metalDark, 7, 52, 7, 0, 76, 36, 0.18, 0, 0);
      // driver saddle + handlebar
      cylB(M.woodDark, 14, 16, 9, 0, 72, 40, 8, 0.1, 0, 0);
      box(M.metalDark, 6, 6, 8, 0, 104, 62, 0, 0, 0);
      box(M.metalDark, 54, 6, 6, 0, 108, 66, 0, 0, 0);
      cylB(M.metalDark, 6, 6, 38, 0, 66, 74, 7, 0.32, 0, 0);
      // little ornament lamp
      sph(M.lanternGlass, 7, 0, 126, 26, 1, 1, 1, 8, 6);
    });
  }

  function posterWall(cx, cz, ry, w, h) {
    withT(cx, cz, ry, () => {
      boxB(M.brick, w, h, 12, 0, 0, 0);
      // brick courses
      for (let y = 18; y < h; y += 22) box(M.plaster, w + 3, 2.5, 13, 0, y, 0);
      boxB(M.plaster, w + 12, 10, 18, 0, h, 0);
      boxB(M.stone, w + 20, 10, 22, 0, 0, 0);
      // posters on front (+z)
      const n = Math.max(1, Math.floor(w / 110));
      for (let i = 0; i < n; i++) {
        const px = (i - (n - 1) / 2) * (w / n);
        const pw = 62, ph = 112;
        atlasPlane(posterMat, pw, ph, px, 26 + ph / 2 + (i % 2) * 6, 7.2, 0, 0, (i % 2 ? -1 : 1) * 0.035, (i + (w > 160 ? 1 : 0)) % 4, 0, 4, 1);
      }
      // torn flying poster edge
    });
  }

  function tpole(x, z, h = 440) {
    cylC(M.woodDark, 8, 12, h, x, h / 2, z, 7);
    box(M.woodDark, 98, 9, 9, x, h - 36, z);
    box(M.woodDark, 72, 8, 8, x, h - 72, z);
    box(M.woodDark, 6, 46, 6, x + 22, h - 56, z, 0, 0, 0.7);
    for (const dx of [-38, -14, 14, 38]) cylC(M.metal, 4, 5, 11, x + dx, h - 26, z, 6);
    cylC(M.metalDark, 13, 16, 20, x, h - 2, z, 8);
  }

  function lanternPole(cx, cz, ry, h = 300) {
    withT(cx, cz, ry, () => {
      boxB(M.stone, 34, 18, 34, 0, 0, 0);
      boxB(M.woodDark, 10, h, 10, 0, 0, 0);
      box(M.woodDark, 8, 8, 74, 0, h - 12, 28);
      box(M.woodDark, 6, 44, 6, 0, h - 34, 17, 0.72, 0, 0);
      box(M.roofRed, 24, 7, 24, 0, h + 3, 0);
      sph(M.metalDark, 7, 0, h + 12, 0, 1, 1, 1, 7, 5);
      const lx = 0, lz = 56, ly = h - 66;
      box(M.metalDark, 3, 24, 3, lx, ly + 36, lz);
      cylB(M.metalDark, 14, 19, 7, lx, ly + 22, lz, 8);
      cylC(M.lanternGlass, 13, 10, 30, lx, ly + 6, lz, 8);
      cylB(M.metalDark, 11, 8, 6, lx, ly - 9, lz, 8);
      boxB(M.clothRed, 4, 22, 4, lx, ly - 31, lz);
      const p = wPoint(lx, ly + 7, lz);
      lanternGlowPos.push(p);
      addBulb(wPoint(lx, ly + 7, lz + 0.01), 0, false);
    });
  }

  // ===========================================================================
  // NORTH ROW (z 40..210) — main backdrop in gameplay camera
  // ===========================================================================
  stall(175, 124, 0, { w: 252, d: 126, stripe: 'red', sign: [0, 1], seed: 1, goods: 0 });
  stall(452, 120, 0, { w: 250, d: 134, stripe: 'green', sign: [0, 0], seed: 2, goods: 1 });
  stall(722, 122, 0, { w: 238, d: 130, stripe: 'orange', sign: [0, 3], seed: 3, goods: 3 });
  stall(1484, 120, 0, { w: 246, d: 134, stripe: 'blue', sign: [0, 2], seed: 4, goods: 2 });
  stall(1760, 124, 0, { w: 250, d: 126, stripe: 'red', sign: [0, 5], seed: 5, goods: 3 });
  stall(2028, 122, 0, { w: 226, d: 130, stripe: 'yellow', sign: [0, 4], seed: 6, goods: 1 });

  // fillers in gaps of north row
  gerobak(40, 150, 0.25, { roof: 'red', lamp: true, seed: 2, sign: [0, 1] });
  cratePile(322, 152, 0.2, 4, 5);
  barrel(590, 162, M.drumBlue); barrel(612, 174, M.drumRed, 46, 21);
  cratePile(852, 168, -0.15, 9, 4);
  cratePile(1345, 165, 0.2, 12, 5);
  barrel(1622, 168, M.drumRust); crate(1652, 0, 158, 42, 0.3);
  gerobak(1888, 168, -1.45, { roof: 'yellow', lamp: true, seed: 5, sign: [0, 2] });
  tree(110, 34, 11, 1.02); tree(2168, 46, 12, 1.05); tree(1040, 24, 13, 0.95);

  // --- main gate signboard "PASAR RAKYAT" + hanging "SEMBAKO MURAH?" plank
  const bigSignTex = canvasTexture(1024, 288, (ctx, W, H) => {
    ctx.fillStyle = '#6e241b'; ctx.fillRect(0, 0, W, H);
    // painted planks
    for (let x = 0; x < W; x += 86) {
      ctx.fillStyle = `rgba(0,0,0,${0.08 + ((x / 86) % 3) * 0.045})`; ctx.fillRect(x, 0, 5, H);
      ctx.fillStyle = 'rgba(255,190,120,0.05)'; ctx.fillRect(x + 5, 0, 3, H);
    }
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = `rgba(20,8,6,${0.04 + (i % 5) * 0.012})`;
      ctx.fillRect((i * 173) % W, (i * 97) % H, 90 + (i * 37) % 120, 3);
    }
    // border
    ctx.strokeStyle = '#f4dfb2'; ctx.lineWidth = 16; ctx.strokeRect(14, 14, W - 28, H - 28);
    ctx.strokeStyle = '#e8b04a'; ctx.lineWidth = 5; ctx.strokeRect(32, 32, W - 64, H - 64);
    // corner diamonds
    ctx.fillStyle = '#e8b04a';
    for (const [cx, cy] of [[52, 52], [W - 52, 52], [52, H - 52], [W - 52, H - 52]]) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI / 4); ctx.fillRect(-13, -13, 26, 26); ctx.restore();
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `900 152px ${FONT}`;
    ctx.fillStyle = 'rgba(20,6,4,0.65)'; ctx.fillText('PASAR RAKYAT', W / 2 + 7, H / 2 + 9);
    ctx.fillStyle = '#ffe7b6'; ctx.fillText('PASAR RAKYAT', W / 2, H / 2);
    ctx.lineWidth = 3; ctx.strokeStyle = '#8f2b1e'; ctx.strokeText('PASAR RAKYAT', W / 2, H / 2);
    // stars flanking
    ctx.fillStyle = '#f0b23a';
    for (const sx of [84, W - 84]) {
      ctx.save(); ctx.translate(sx, H / 2); ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, r = i % 2 ? 9 : 22; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath(); ctx.fill(); ctx.restore();
    }
    // grime
    const rnd = mulberry32(5);
    for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(20,8,6,${0.05 + rnd() * 0.08})`; ctx.beginPath(); ctx.ellipse(rnd() * W, rnd() * H, 12 + rnd() * 50, 5 + rnd() * 18, rnd() * 3, 0, TAU); ctx.fill(); }
  });
  extraTextures.push(bigSignTex);
  const bigSign = new THREE.Mesh(new THREE.PlaneGeometry(560, 158), basicMat(0xffffff, { map: bigSignTex, side: THREE.DoubleSide }));
  bigSign.position.set(1100, 344, 97);
  bigSign.name = 'sign_pasar_rakvat';
  group.add(bigSign);
  // gate structure (batched)
  box(M.woodDark, 568, 166, 9, 1100, 344, 90);
  for (const px of [838, 1362]) {
    boxB(M.stone, 42, 24, 42, px, 0, 92);
    boxB(M.woodDark, 22, 280, 22, px, 0, 92);
    box(M.woodDark, 12, 70, 12, px + (px < 1100 ? 26 : -26), 52, 92, 0, 0, px < 1100 ? -0.72 : 0.72);
    // little lantern finial
    boxB(M.roofRed, 34, 8, 34, px, 280, 92);
    sph(M.metalDark, 10, px, 298, 92, 1, 1, 1, 7, 5);
  }
  // ink trim under board
  box(M.roofBrown, 576, 10, 16, 1100, 268, 94);
  box(M.roofBrown, 576, 8, 16, 1100, 428, 94);
  // garland bulbs along board top & bottom
  for (let i = 0; i <= 14; i++) {
    const bx = 830 + i * 38.6;
    addBulb(new THREE.Vector3(bx, 431, 100), 6.2, true, 1.0, 0.78, 0.40);
    addBulb(new THREE.Vector3(bx, 266, 101), 5.4, true, 1.0, 0.68, 0.34);
  }
  for (const bx of [823, 1377]) { addBulb(new THREE.Vector3(bx, 349, 100), 6.4, true, 1.0, 0.78, 0.40); }
  // two hanging lanterns flanking the sub-sign inside the gate
  for (const lx of [902, 1298]) {
    const ly = 224, lz = 108;
    box(M.metalDark, 3, 30, 3, lx, ly + 36, lz);
    cylB(M.metalDark, 12, 17, 6, lx, ly + 23, lz, 8);
    cylC(M.lanternGlass, 12, 9, 26, lx, ly + 9, lz, 8);
    cylB(M.metalDark, 10, 7, 5, lx, ly - 5, lz, 8);
    boxB(M.clothRed, 4, 20, 4, lx, ly - 25, lz);
    lanternGlowPos.push(new THREE.Vector3(lx, ly + 9, lz + 3));
  }

  const subSignTex = canvasTexture(512, 144, (ctx, W, H) => {
    ctx.fillStyle = '#5a1c14'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#e6ad3a'; ctx.fillRect(8, 8, W - 16, H - 16);
    ctx.strokeStyle = '#5a1c14'; ctx.lineWidth = 7; ctx.strokeRect(20, 20, W - 40, H - 40);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `900 54px ${FONT}`;
    ctx.fillStyle = 'rgba(255,240,200,0.6)'; ctx.fillText('SEMBAKO MURAH?', W / 2 + 4, H / 2 + 5);
    ctx.fillStyle = '#8f211a'; ctx.fillText('SEMBAKO MURAH?', W / 2, H / 2);
    // paint wear
    const rnd = mulberry32(9);
    for (let i = 0; i < 26; i++) { ctx.fillStyle = `rgba(90,28,20,${0.1 + rnd() * 0.2})`; ctx.beginPath(); ctx.ellipse(rnd() * W, rnd() * H, 6 + rnd() * 22, 3 + rnd() * 8, rnd() * 3, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#5a1c14';
    for (const cx of [34, W - 34]) { ctx.beginPath(); ctx.arc(cx, H / 2, 6, 0, TAU); ctx.fill(); }
  });
  extraTextures.push(subSignTex);
  const subSign = new THREE.Group();
  subSign.position.set(1112, 264, 104);
  const subMesh = new THREE.Mesh(new THREE.PlaneGeometry(300, 84), basicMat(0xffffff, { map: subSignTex, side: THREE.DoubleSide }));
  subMesh.position.set(0, -78, 0);
  subSign.add(subMesh);
  const chainGeo = new THREE.BufferGeometry();
  chainGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    -126, 0, 0, -114, -38, 0, 126, 0, 0, 114, -38, 0,
  ], 3));
  subSign.add(new THREE.LineSegments(chainGeo, M.wire));
  group.add(subSign);

  // ===========================================================================
  // WEST BORDER (x 0..80)
  // ===========================================================================
  stall(2, 452, Math.PI / 2, { w: 256, d: 132, stripe: 'green', sign: [0, 4], seed: 7, goods: 0 });
  stall(2, 930, Math.PI / 2, { w: 258, d: 132, stripe: 'red', sign: [0, 7], seed: 8, goods: 3 });
  posterWall(36, 688, Math.PI / 2, 188, 138);
  cratePile(42, 250, Math.PI / 2 + 0.2, 21, 5);
  barrel(58, 630, M.drumBlue); barrel(30, 800, M.drumRed, 46, 21);
  gerobak(54, 1118, Math.PI / 2 - 0.12, { roof: 'green', lamp: true, seed: 9, sign: [0, 3] });
  tree(-6, 282, 31, 0.95); tree(-14, 1218, 32, 1.06);
  cratePile(46, 1272, 0.3, 25, 4);
  sackPile(30, 596, 0.4, 5, 3);

  // ===========================================================================
  // EAST BORDER (x 2120..2200)
  // ===========================================================================
  stall(2198, 448, -Math.PI / 2, { w: 250, d: 132, stripe: 'blue', sign: [0, 2], seed: 11, goods: 2 });
  stall(2198, 958, -Math.PI / 2, { w: 262, d: 132, stripe: 'yellow', sign: [0, 0], seed: 12, goods: 1 });
  posterWall(2164, 692, -Math.PI / 2, 190, 140);
  tree(2206, 268, 41, 1.0); tree(2210, 1232, 42, 1.08);
  becak(2146, 612, Math.PI * 0.62, { hood: M.clothBlue, stripe: 'blue' });
  barrel(2148, 820, M.drumRust); barrel(2172, 842, M.drumBlue, 46, 21);
  cratePile(2152, 1120, -0.25, 33, 5);
  sackPile(2172, 1290, -0.4, 8, 4);
  barrel(2130, 1160, M.drumRed, 46, 21);

  // ===========================================================================
  // SOUTH BORDER (z 1300..1430)
  // CAMERA CORRIDOR RULE: nothing taller than ~45 units inside x 760..1440, z 1080..1460
  // (camera behind the player sits in this lane; only low goods/decals allowed here).
  // ===========================================================================
  // low produce table — shifted west to x=680 so it ends at x≈755 (outside corridor)
  (function lowTable(cx, cz, ry, seed) {
    withT(cx, cz, ry, () => {
      boxB(M.wood, 150, 8, 52, 0, 42, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) boxB(M.woodDark, 8, 42, 8, sx * 64, 0, sz * 18);
      boxB(M.woodDark, 150, 6, 4, 0, 36, 25);
      for (let i = 0; i < 3; i++) {
        const tx = (i - 1) * 46;
        boxB(M.woodLight, 38, 7, 32, tx, 50, 8);
        const col = [M.produceO, M.produceR, M.produceG, M.produceY][(i + seed) % 4];
        for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) sph(col, 8, tx + (a - 0.5) * 15, 60, 8 + (b - 0.5) * 13, 1, 0.9, 1, 7, 5);
      }
      // bottles
      for (let b = 0; b < 3; b++) cylB(b % 2 ? M.glass : M.produceR, 4.5, 5.5, 22, -64 + b * 13, 50, -14, 7);
    });
  })(680, 1382, 0, 3);

  // --- corridor-safe low goods (every piece ≤ ~43 units tall)
  // single-layer crates (x≈900..990, z≈1370..1410)
  withT(942, 1390, 0.12, () => {
    crate(-44, 0, 2, 40, 0.08, M.crate);
    crate(4, 0, -2, 42, -0.06, M.crateDark);
    crate(52, 0, 3, 38, 0.1, M.crate);
  });
  crate(1388, 0, 1392, 38, -0.1, M.crate);
  // flat lying sacks (top ≈ 31)
  withT(1084, 1386, -0.15, () => {
    sph(M.sack, 27, -24, 15, 0, 1.15, 0.55, 0.9, 9, 6);
    sph(M.sack, 25, 22, 14, 6, 1.1, 0.55, 0.9, 9, 6);
    sph(M.sack, 20, 0, 13, -16, 1.15, 0.55, 0.85, 8, 6);
  });
  // low baskets (h 24/20 → produce tops ≈ 37 / 33)
  basket(1172, 1390, 26, 24); basket(1228, 1396, 22, 20);
  // low drum barrel (38 + lid 3 = 41)
  barrel(1312, 1392, M.drumRust, 38, 22);
  // low hand cart — shifted east to x=1518 so it starts at x≈1446 (outside corridor)
  (function lowCart(cx, cz, ry) {
    withT(cx, cz, ry, () => {
      boxB(M.wood, 128, 36, 56, 0, 26, 0);
      boxB(M.woodDark, 132, 6, 60, 0, 62, 0);
      for (const sx of [-1, 1]) {
        cylC(M.woodDark, 28, 28, 6, sx * 66, 28, 4, 12, 0, 0, Math.PI / 2);
        cylC(M.woodLight, 8, 8, 7, sx * 66, 28, 4, 8, 0, 0, Math.PI / 2);
      }
      for (const sx of [-34, 0, 34]) {
        cylB(M.woodLight, 15, 17, 24, sx, 68, 0, 8);
        sph([M.produceO, M.produceG, M.produceR][(sx / 34 + 1)], 12, sx, 92, 0, 1.05, 0.7, 1.05, 7, 5);
      }
      atlasPlane(signMat, 74, 37, 0, 76, 28.5, 0, 0, 0, 6, 1, 4, 2);
    });
  })(1518, 1386, 0.05);

  // taller south corners only (all outside the corridor: x<760 or x>1440)
  stall(310, 1378, Math.PI, { w: 240, d: 120, stripe: 'orange', sign: [0, 1], seed: 14, goods: 2 });
  stall(1840, 1378, Math.PI, { w: 240, d: 120, stripe: 'green', sign: [0, 5], seed: 15, goods: 0 });
  gerobak(520, 1392, Math.PI - 0.15, { roof: 'red', lamp: true, seed: 17, sign: [0, 7] });
  cratePile(1662, 1392, Math.PI - 0.2, 47, 4);
  tree(40, 1362, 43, 1.0); tree(2168, 1362, 44, 1.02);
  cratePile(2140, 1400, 0.4, 51, 3);

  // ===========================================================================
  // TELEPHONE POLES + WIRES
  // ===========================================================================
  const poles = [[60, 34, 448], [560, 26, 458], [1090, 24, 440], [1630, 26, 458], [2140, 34, 448]];
  for (const [px, pz, ph] of poles) tpole(px, pz, ph);
  for (let i = 0; i < poles.length - 1; i++) {
    const [ax, az, ah] = poles[i], [bx, bz, bh] = poles[i + 1];
    for (const dx of [-38, -14, 14, 38]) {
      addWire(new THREE.Vector3(ax + dx, ah - 21, az), new THREE.Vector3(bx + dx, bh - 21, bz), 26 + Math.abs(dx) * 0.55, 10);
    }
    addWire(new THREE.Vector3(ax, ah - 10, az), new THREE.Vector3(bx, bh - 10, bz), 34, 10);
  }
  // side runs
  tpole(26, 330, 420);
  addWire(new THREE.Vector3(60, 412, 34), new THREE.Vector3(26, 390, 330), 22, 7); // absolute-ish (poles live at x=26,z=330)
  addWire(new THREE.Vector3(2140, 412, 34), new THREE.Vector3(2174, 392, 330), 22, 7);
  tpole(2174, 330, 420);
  // wire from pole down to stalls
  addWire(new THREE.Vector3(1090, 400, 24), new THREE.Vector3(1100, 430, 96), 10, 4);
  addWire(new THREE.Vector3(560, 410, 26), new THREE.Vector3(722, 208, 70), 16, 5);
  addWire(new THREE.Vector3(1630, 410, 26), new THREE.Vector3(1484, 208, 70), 16, 5);

  // ===========================================================================
  // FIRE DRUMS (static drum in batch; flames, lights, smoke created after merge)
  // ===========================================================================
  const fireDefs = [
    { x: 235, z: 505, mat: M.drumRed, seed: 1 },
    { x: 1965, z: 500, mat: M.drumBlue, seed: 2 },
    { x: 255, z: 1210, mat: M.drumRust, seed: 3 },
    { x: 1945, z: 1205, mat: M.drumRed, seed: 4 },
  ];
  for (const f of fireDefs) {
    cylB(f.mat, 33, 36, 72, f.x, 0, f.z, 12);
    cylC(M.metalDark, 36, 36, 6, f.x, 12, f.z, 12);
    cylC(M.metalDark, 36, 36, 6, f.x, 38, f.z, 12);
    cylC(M.metalDark, 34, 34, 6, f.x, 66, f.z, 12);
    cylC(M.metalDark, 29, 29, 4, f.x, 71, f.z, 12);
    // air holes (dark boxes)
    for (let i = 0; i < 4; i++) { const a = i * 1.5 + f.seed; box(M.darkHole || (M.darkHole = toonMat(0x160c09)), 12, 10, 6, f.x + Math.cos(a) * 32, 26, f.z + Math.sin(a) * 32, 0, -a + Math.PI / 2, 0); }
    // firewood leaning against drum
    box(M.woodDark, 9, 72, 9, f.x + 44, 30, f.z - 16, 0.25, 0, -0.5);
    box(M.woodDark, 8, 64, 8, f.x - 42, 28, f.z + 14, -0.2, 0, 0.62);
  }

  // ===========================================================================
  // LANTERN POLES
  // ===========================================================================
  lanternPole(356, 348, -0.35, 300);
  lanternPole(1844, 348, 0.35, 300);
  // south lantern pole: pushed to the east-south border, clear of the x 760..1440 camera corridor
  lanternPole(1632, 1272, -0.5, 250);

  // ===========================================================================
  // FLAG STRINGS (anchors for instanced flags) + support poles
  // ===========================================================================
  const flagDefs = [];
  const FLAG_COLORS = [0xc9342a, 0xf2e2c0, 0xe8b23a, 0x2f7a78, 0xe07a2c, 0xb3261f, 0xf3d98a];
  function addFlagString(p0, p1, sag, count, fw, fh, seed) {
    const rnd = mulberry32(seed * 53 + 1);
    let prev = null;
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const p = new THREE.Vector3().lerpVectors(p0, p1, t);
      p.y -= sag * 4 * t * (1 - t);
      pts.push(p);
      if (prev) wireSegs.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
      prev = p;
    }
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const p = new THREE.Vector3().lerpVectors(p0, p1, t);
      p.y -= sag * 4 * t * (1 - t);
      flagDefs.push({ x: p.x, y: p.y - 1, z: p.z, ph: rnd() * TAU, cw: fw * (0.9 + rnd() * 0.15), ch: fh * (0.9 + rnd() * 0.2), sp: 1.9 + rnd() * 0.6, color: FLAG_COLORS[Math.floor(rnd() * FLAG_COLORS.length)] });
    }
  }
  // NOTE: per art direction, NO garlands in the playfield / camera corridor (z 250..1300, x 80..2120).
  // North stall-area strings only (small flags above the awnings, z≈130-200).
  tpole(64, 196, 318); tpole(2136, 196, 318);
  addFlagString(new THREE.Vector3(64, 300, 196), new THREE.Vector3(838, 300, 128), 30, 15, 22, 26, 1);
  addFlagString(new THREE.Vector3(1362, 300, 128), new THREE.Vector3(2136, 300, 196), 30, 15, 22, 26, 2);
  // side-border bunting along the west/east stall rows (outside playable x 80..2120)
  tpole(18, 590, 316); tpole(18, 1100, 316);
  addFlagString(new THREE.Vector3(24, 296, 600), new THREE.Vector3(24, 296, 1092), 26, 9, 20, 24, 3);
  tpole(2182, 590, 316); tpole(2182, 1108, 316);
  addFlagString(new THREE.Vector3(2176, 296, 600), new THREE.Vector3(2176, 296, 1100), 26, 9, 20, 24, 4);

  // ===========================================================================
  // STATIC MERGE
  // ===========================================================================
  const staticGroup = new THREE.Group();
  staticGroup.name = 'static_batches';
  let mergedCount = 0;
  for (const [mat, geos] of buckets) {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) { console.warn('[world_stage1] merge failed'); continue; }
    const mesh = new THREE.Mesh(merged, mat);
    mesh.frustumCulled = false;
    staticGroup.add(mesh);
    mergedCount++;
  }
  group.add(staticGroup);

  // wires
  if (wireSegs.length) {
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wireSegs, 3));
    const wires = new THREE.LineSegments(wg, M.wire);
    wires.frustumCulled = false;
    wires.name = 'wires';
    group.add(wires);
  }

  // ===========================================================================
  // BULBS (instanced) + GLOWS (points)
  // ===========================================================================
  const bulbGeo = new THREE.SphereGeometry(1, 6, 5);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe9b0, toneMapped: false, fog: false });
  const bulbMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbPos.length);
  bulbMesh.frustumCulled = false;
  const _col = new THREE.Color();
  const BULB_TINTS = [0xfff0c0, 0xffd27a, 0xffb45a, 0xffe08a];
  for (let i = 0; i < bulbPos.length; i++) {
    const b = bulbPos[i];
    const r = b.r || 0.001;
    _m.compose(_v.set(b.x, b.y, b.z), _q.identity(), _s.set(r, r, r));
    bulbMesh.setMatrixAt(i, _m);
    bulbMesh.setColorAt(i, _col.set(BULB_TINTS[i % BULB_TINTS.length]));
  }
  bulbMesh.instanceMatrix.needsUpdate = true;
  if (bulbMesh.instanceColor) bulbMesh.instanceColor.needsUpdate = true;
  bulbMesh.name = 'bulbs';
  group.add(bulbMesh);

  function makePoints(posArr, colArr, size, opacity) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
    const mat = new THREE.PointsMaterial({ size, map: glowTex, vertexColors: true, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false, toneMapped: false });
    const pts = new THREE.Points(g, mat);
    pts.frustumCulled = false;
    return pts;
  }
  const bulbPoints = makePoints(bulbGlowPos, bulbGlowCol, 150, 0.86);
  bulbPoints.name = 'bulb_glows';
  group.add(bulbPoints);
  const _bulbGlowMat = bulbPoints.material;

  // ===========================================================================
  // FLAGS (instanced, animated)
  // ===========================================================================
  const flagGeo = new THREE.BufferGeometry();
  flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.5, 0, 0, 0.5, 0, 0, 0.5, -1, 0, -0.5, -1, 0,
  ], 3));
  flagGeo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  flagGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
  flagGeo.setIndex([0, 2, 1, 0, 3, 2]);
  const flagMat = toonMat(0xffffff, { side: THREE.DoubleSide, emissive: 0x2a1408, emissiveIntensity: 0.4 });
  const flagMesh = new THREE.InstancedMesh(flagGeo, flagMat, flagDefs.length);
  flagMesh.frustumCulled = false;
  for (let i = 0; i < flagDefs.length; i++) flagMesh.setColorAt(i, _col.set(flagDefs[i].color));
  if (flagMesh.instanceColor) flagMesh.instanceColor.needsUpdate = true;
  flagMesh.name = 'flags';
  group.add(flagMesh);

  // ===========================================================================
  // FIRES (flames + lights + glow + smoke), LANTERNS
  // ===========================================================================
  const fires = [];
  const flameOuterMat = new THREE.MeshBasicMaterial({ color: 0xf2551e, toneMapped: false, fog: false });
  const flameInnerMat = new THREE.MeshBasicMaterial({ color: 0xffc63e, toneMapped: false, fog: false });
  const flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff2a8, toneMapped: false, fog: false });

  function makeFlameGeo(parts) {
    const gs = parts.map(([r, h, x, z, rx, rz]) => {
      const g = new THREE.ConeGeometry(r, h, 7).toNonIndexed();
      g.translate(0, h / 2, 0);
      _e.set(rx, 0, rz, 'YXZ'); _q.setFromEuler(_e);
      _m.compose(_v.set(x, 0, z), _q, _s.set(1, 1, 1));
      g.applyMatrix4(_m);
      return g;
    });
    const m = mergeGeometries(gs, false);
    for (const g of gs) g.dispose();
    return m;
  }
  const flameOuterGeo = makeFlameGeo([[23, 92, 0, 0, 0, 0.02], [15, 66, -16, 5, 0.1, 0.28], [14, 58, 17, -4, -0.12, -0.3], [12, 50, 3, 15, 0.3, 0], [11, 44, -3, -14, -0.26, 0.05]]);
  const flameInnerGeo = makeFlameGeo([[12.5, 58, 0, 0, 0, 0], [8, 38, -8, 3, 0.05, 0.2], [8, 34, 9, -2, -0.06, -0.22], [6, 26, 2, 8, 0.2, 0]]);
  const flameCoreGeo = makeFlameGeo([[6, 32, 0, 0, 0, 0], [4.5, 20, -4, 2, 0, 0.16]]);

  fireDefs.forEach((f, idx) => {
    const g = new THREE.Group();
    g.position.set(f.x, 73, f.z);
    const outer = new THREE.Mesh(flameOuterGeo, flameOuterMat);
    const inner = new THREE.Mesh(flameInnerGeo, flameInnerMat);
    const core = new THREE.Mesh(flameCoreGeo, flameCoreMat);
    outer.frustumCulled = inner.frustumCulled = core.frustumCulled = false;
    g.add(outer, inner, core);
    group.add(g);

    const light = new THREE.PointLight(0xff8436, 3.0, 1050, 0);
    light.position.set(f.x, 105, f.z);
    group.add(light);

    const glowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xff7e2c, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false, toneMapped: false });
    const glow = new THREE.Sprite(glowMat);
    glow.scale.set(470, 470, 1);
    glow.position.set(f.x, 100, f.z);
    group.add(glow);

    const smoke = [];
    for (let s = 0; s < 3; s++) {
      const sm = new THREE.SpriteMaterial({ map: glowTex, color: 0x8a6a58, transparent: true, opacity: 0.14, depthWrite: false, depthTest: true, fog: true });
      const sp = new THREE.Sprite(sm);
      sp.position.set(f.x, 130, f.z);
      sp.scale.set(80, 80, 1);
      group.add(sp);
      smoke.push({ sprite: sp, off: (idx * 0.27 + s * 0.33) % 1, speed: 0.1 + s * 0.02 });
    }
    // base ember glow point at drum mouth is covered by sprite
    fires.push({ x: f.x, z: f.z, phase: idx * 1.9 + 0.4, group: g, outer, inner, core, light, base: 3.2, glow, smoke });
  });

  // lantern glows (shared sprite material)
  const lanternSpriteMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffb04a, transparent: true, opacity: 0.68, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false, toneMapped: false });
  for (const p of lanternGlowPos) {
    const sp = new THREE.Sprite(lanternSpriteMat);
    sp.scale.set(190, 190, 1);
    sp.position.copy(p);
    group.add(sp);
  }

  // ===========================================================================
  // EMBERS (points, animated) + DRIFTING MONEY (instanced, animated)
  // ===========================================================================
  const EMBERS_PER_FIRE = 16;
  const embers = [];
  const emberPos = new Float32Array(fireDefs.length * EMBERS_PER_FIRE * 3);
  const emberCol = new Float32Array(fireDefs.length * EMBERS_PER_FIRE * 3);
  const ernd = mulberry32(909);
  for (let fi = 0; fi < fireDefs.length; fi++) {
    for (let k = 0; k < EMBERS_PER_FIRE; k++) {
      const i = fi * EMBERS_PER_FIRE + k;
      embers.push({ fx: fireDefs[fi].x, fz: fireDefs[fi].z, sp: 0.16 + ernd() * 0.16, ph: ernd(), drift: (ernd() - 0.5) * 50, sway: 10 + ernd() * 22, y0: 78 });
      emberCol[i * 3] = 1.0; emberCol[i * 3 + 1] = 0.52 + ernd() * 0.32; emberCol[i * 3 + 2] = 0.14 + ernd() * 0.16;
    }
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  emberGeo.setAttribute('color', new THREE.BufferAttribute(emberCol, 3));
  const emberPts = new THREE.Points(emberGeo, new THREE.PointsMaterial({ size: 30, map: glowTex, vertexColors: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false, toneMapped: false }));
  emberPts.frustumCulled = false;
  emberPts.name = 'embers';
  group.add(emberPts);

  // drifting paper money (small, subtle — mostly drifting near the borders)
  const BILL_N = 12;
  const billGeo = new THREE.PlaneGeometry(1, 0.5);
  const billMat = toonMat(0xffffff, { map: billTex, side: THREE.DoubleSide, emissive: 0x4a3418, emissiveIntensity: 0.55 });
  const billMesh = new THREE.InstancedMesh(billGeo, billMat, BILL_N);
  billMesh.frustumCulled = false;
  const billDefs = [];
  const brnd = mulberry32(4242);
  const billTints = [0xf2eadc, 0xdcd6bc, 0xccd8b4, 0xe4ccae];
  const billCenters = [[330, 430], [1880, 470], [360, 1120], [1820, 1130], [1100, 560], [960, 860], [1320, 780], [620, 1230], [1560, 1240], [520, 760], [1640, 640], [1180, 1210]];
  for (let i = 0; i < BILL_N; i++) {
    billDefs.push({ cx: billCenters[i][0], cz: billCenters[i][1], r: 60 + brnd() * 120, sp: (brnd() < 0.5 ? 1 : -1) * (0.25 + brnd() * 0.4), ph: brnd() * TAU, y: 24 + brnd() * 62, rs: (brnd() - 0.5) * 2.4, sc: 20 + brnd() * 8 });
    billMesh.setColorAt(i, _col.set(billTints[i % billTints.length]));
  }
  if (billMesh.instanceColor) billMesh.instanceColor.needsUpdate = true;
  billMesh.name = 'drifting_money';
  group.add(billMesh);

  // ===========================================================================
  // LIGHTS
  // ===========================================================================
  const hemi = new THREE.HemisphereLight(0xffb36b, 0x472b26, 1.2);
  const keyLight = new THREE.DirectionalLight(0xffc47c, 2.3);
  keyLight.position.set(-760, 980, 1550);
  keyLight.target.position.set(1100, 0, 620);
  const rimLight = new THREE.DirectionalLight(0xff9a52, 0.45);
  rimLight.position.set(2400, 420, -150);
  rimLight.target.position.set(1100, 60, 700);
  const lanternLight = new THREE.PointLight(0xffb264, 1.7, 1250, 0);
  lanternLight.position.set(1100, 300, 250);
  const lanternLight2 = new THREE.PointLight(0xffa050, 1.2, 900, 0);
  lanternLight2.position.set(1632, 195, 1310);
  group.add(hemi, keyLight, keyLight.target, rimLight, rimLight.target, lanternLight, lanternLight2);

  // ===========================================================================
  // UPDATE (cheap <2ms)
  // ===========================================================================
  const _pos = new THREE.Vector3(), _scl = new THREE.Vector3(), _eu = new THREE.Euler();
  function update(dt = 0.016, time = 0) {
    // fires
    for (let i = 0; i < fires.length; i++) {
      const f = fires[i];
      const fl = 0.80 + 0.14 * Math.sin(time * 11.3 + f.phase) + 0.08 * Math.sin(time * 23.7 + f.phase * 2.1) + 0.05 * Math.sin(time * 37.1 + f.phase * 0.7);
      f.light.intensity = f.base * fl;
      const sy = 0.80 + 0.32 * fl;
      f.group.scale.set(0.93 + 0.09 * fl, sy, 0.93 + 0.09 * fl);
      f.group.rotation.y = time * 0.55 + f.phase;
      f.outer.position.y = 0;
      f.glow.material.opacity = 0.5 + 0.34 * fl;
      const gs = 430 + 70 * fl;
      f.glow.scale.set(gs, gs, 1);
      for (let s = 0; s < f.smoke.length; s++) {
        const sm = f.smoke[s];
        const u = ((time * sm.speed + sm.off) % 1 + 1) % 1;
        sm.sprite.position.set(
          f.x + Math.sin(time * 0.9 + s * 2.1 + f.phase) * (8 + u * 30) + u * 34,
          116 + u * 185,
          f.z + Math.cos(time * 0.7 + s * 1.7) * 18
        );
        const sc = 70 + u * 150;
        sm.sprite.scale.set(sc, sc, 1);
        sm.sprite.material.opacity = 0.2 * Math.sin(Math.PI * Math.min(1, u * 1.15)) * (1 - u * 0.45);
      }
    }
    // lanterns + bulbs pulse
    M.lanternGlass.emissiveIntensity = 1.65 + 0.28 * Math.sin(time * 2.3) + 0.1 * Math.sin(time * 5.1);
    lanternSpriteMat.opacity = 0.62 + 0.1 * Math.sin(time * 2.3 + 0.4);
    lanternLight.intensity = 1.7 + 0.22 * Math.sin(time * 2.3 + 1.1);
    _bulbGlowMat.opacity = 0.84 + 0.07 * Math.sin(time * 1.9);
    // sun shimmer
    const ss = 1 + 0.007 * Math.sin(time * 0.7);
    sunDisc.scale.set(ss, ss, 1);
    sunGlowMat.opacity = 0.6 + 0.07 * Math.sin(time * 0.55 + 1.3);
    // flags sway
    for (let i = 0; i < flagDefs.length; i++) {
      const f = flagDefs[i];
      const rx = 0.4 * Math.sin(time * f.sp + f.ph) + 0.16 * Math.sin(time * 4.3 + f.ph * 1.7);
      const rz = 0.07 * Math.sin(time * 2.1 + f.ph * 0.6);
      _eu.set(rx, 0, rz, 'YXZ'); _q.setFromEuler(_eu);
      _m.compose(_pos.set(f.x, f.y, f.z), _q, _scl.set(f.cw, f.ch, 1));
      flagMesh.setMatrixAt(i, _m);
    }
    flagMesh.instanceMatrix.needsUpdate = true;
    // drifting money
    for (let i = 0; i < BILL_N; i++) {
      const b = billDefs[i];
      const a = time * b.sp + b.ph;
      const px = b.cx + Math.cos(a) * b.r * 1.25;
      const pz = b.cz + Math.sin(a) * b.r * 0.8;
      const py = b.y + 16 + Math.sin(time * 1.3 + b.ph * 2.3) * 15;
      _eu.set(time * b.rs + b.ph, a * 0.7, Math.sin(time * 1.1 + b.ph) * 0.7, 'YXZ'); _q.setFromEuler(_eu);
      _m.compose(_pos.set(px, py, pz), _q, _scl.set(b.sc, b.sc, 1));
      billMesh.setMatrixAt(i, _m);
    }
    billMesh.instanceMatrix.needsUpdate = true;
    // embers
    for (let i = 0; i < embers.length; i++) {
      const e = embers[i];
      const u = ((time * e.sp + e.ph) % 1 + 1) % 1;
      const y = e.y0 + u * 235;
      const x = e.fx + Math.sin(time * 1.6 + e.ph * 23) * e.sway + e.drift * u;
      const z = e.fz + Math.cos(time * 1.25 + e.ph * 19) * e.sway * 0.8;
      emberPos[i * 3] = x; emberPos[i * 3 + 1] = y; emberPos[i * 3 + 2] = z;
    }
    emberGeo.attributes.position.needsUpdate = true;
    // hanging "SEMBAKO MURAH?" plank
    subSign.rotation.z = 0.025 + 0.04 * Math.sin(time * 1.8) + 0.014 * Math.sin(time * 3.3 + 0.6);
    subSign.rotation.x = 0.06 * Math.sin(time * 1.3 + 0.4);
  }
  // prime animation state at t=0 so first render is never mid-reset
  update(0.016, 0);

  // ===========================================================================
  // DISPOSE
  // ===========================================================================
  function dispose() {
    scene.remove(group);
    const disposedMats = new Set(), disposedTex = new Set();
    group.traverse((o) => {
      if (o.geometry) { try { o.geometry.dispose(); } catch (_) { /* ignore */ } }
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) {
        if (disposedMats.has(m)) continue; disposedMats.add(m);
        for (const k of ['map', 'emissiveMap', 'alphaMap']) {
          const t = m[k];
          if (t && !disposedTex.has(t)) { disposedTex.add(t); try { t.dispose(); } catch (_) { /* ignore */ } }
        }
        try { m.dispose(); } catch (_) { /* ignore */ }
      }
    });
    disposedMats.clear();
    for (const t of extraTextures) if (!disposedTex.has(t)) { disposedTex.add(t); try { t.dispose(); } catch (_) { /* ignore */ } }
  }

  scene.add(group);
  return {
    group,
    update,
    dispose,
    fog: { color: 0x6b2f1c, near: 2200, far: 3900 },
    background: 0x3a1a12,
    _debug: { mergedMaterials: mergedCount, bulbs: bulbPos.length, flags: flagDefs.length, fires: fires.length },
  };
}
