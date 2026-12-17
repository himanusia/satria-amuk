// SATRIA AMUK — Operasi Gebrak Koruptor
// art_world.js — procedural world art: stage floors, props, ambient FX, title backdrop.
// Pure Canvas 2D, no external images/fonts/libraries. World playable rect: x[70..2130], y[150..1340].

const TAU = Math.PI * 2;
const FONT_DISPLAY = '"Arial Black", Impact, "Helvetica Neue", Arial, sans-serif';
const FONT_COND = 'Impact, "Arial Narrow", "Arial Black", sans-serif';
const FONT_SERIF = 'Georgia, "Times New Roman", serif';
const FONT_MONO = '"Courier New", Courier, monospace';

// ---------------------------------------------------------------------------
// Small math / utility helpers
// ---------------------------------------------------------------------------
function mulberry32(a) {
  a = a | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 1000003;
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function rrPath(g, x, y, w, h, r) {
  const rad = Math.min(Math.abs(r), Math.abs(w) / 2, Math.abs(h) / 2);
  g.beginPath();
  g.moveTo(x + rad, y);
  g.lineTo(x + w - rad, y);
  g.quadraticCurveTo(x + w, y, x + w, y + rad);
  g.lineTo(x + w, y + h - rad);
  g.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  g.lineTo(x + rad, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - rad);
  g.lineTo(x, y + rad);
  g.quadraticCurveTo(x, y, x + rad, y);
  g.closePath();
}
function fillRR(g, x, y, w, h, r, fill, stroke, lw = 4) {
  rrPath(g, x, y, w, h, r);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); }
}
function polyPath(g, pts, close = true) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  if (close) g.closePath();
}
function fillPoly(g, pts, fill, stroke, lw = 4) {
  polyPath(g, pts, true);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); }
}
function strokeLine(g, x1, y1, x2, y2, color, lw = 3) {
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2);
  g.strokeStyle = color; g.lineWidth = lw; g.lineCap = 'round'; g.stroke();
}
function strokePath(g, pts, color, lw = 3) {
  polyPath(g, pts, false);
  g.strokeStyle = color; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke();
}
function fillCirc(g, x, y, r, fill, stroke, lw = 4) {
  g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}
function fillEll(g, x, y, rx, ry, fill, stroke, lw = 4, rot = 0) {
  g.beginPath(); g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}
function linGrad(g, x0, y0, x1, y1, stops) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  for (const s of stops) gr.addColorStop(s[0], s[1]);
  return gr;
}
function radGrad(g, x, y, r0, r1, stops) {
  const gr = g.createRadialGradient(x, y, r0, x, y, r1);
  for (const s of stops) gr.addColorStop(s[0], s[1]);
  return gr;
}
function rgba(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function shadowBlob(g, x, rx, ry, a = 0.4) {
  g.save();
  g.fillStyle = `rgba(4,6,10,${a * 0.42})`;
  g.beginPath(); g.ellipse(x, -1, rx, ry, 0, 0, TAU); g.fill();
  g.fillStyle = `rgba(4,6,10,${a * 0.62})`;
  g.beginPath(); g.ellipse(x, -2, rx * 0.72, ry * 0.62, 0, 0, TAU); g.fill();
  g.restore();
}
function label(g, text, x, y, o = {}) {
  g.save();
  const size = o.size || 24;
  g.font = `${o.italic ? 'italic ' : ''}${o.weight ? o.weight + ' ' : ''}${size}px ${o.font || FONT_DISPLAY}`;
  g.textAlign = o.align || 'center';
  g.textBaseline = o.baseline || 'middle';
  if (o.spacing != null && 'letterSpacing' in g) g.letterSpacing = `${o.spacing}px`;
  if (o.alpha != null) g.globalAlpha *= o.alpha;
  g.translate(x, y);
  if (o.rot) g.rotate(o.rot);
  if (o.stroke) {
    g.lineJoin = 'round';
    g.strokeStyle = o.stroke;
    g.lineWidth = o.lw || 4;
    g.strokeText(text, 0, 0);
  }
  if (o.fill) { g.fillStyle = o.fill; g.fillText(text, 0, 0); }
  if (o.fill2) { g.fillStyle = o.fill2; g.fillText(text, 0, 0); }
  g.restore();
}
function spark(g, x, y, r, color, alpha = 1) {
  if (alpha <= 0.01) return;
  g.save();
  g.globalAlpha *= alpha;
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const rad = i % 2 === 0 ? r : r * 0.18;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.closePath(); g.fill();
  g.restore();
}
const glowSpriteCache = new Map();
function getGlowSprite(color) {
  if (typeof document === 'undefined') return null;
  let c = glowSpriteCache.get(color);
  if (c !== undefined) return c;
  c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const x = c.getContext('2d');
  if (!x) { glowSpriteCache.set(color, null); return null; }
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, rgba(color, 0.85));
  gr.addColorStop(0.35, rgba(color, 0.42));
  gr.addColorStop(1, rgba(color, 0));
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  glowSpriteCache.set(color, c);
  return c;
}
function glowDot(g, x, y, r, color, alpha) {
  if (!(alpha > 0.003) || !(r > 0)) return;
  g.save();
  g.globalAlpha *= alpha;
  const sp = getGlowSprite(color);
  if (sp) {
    g.drawImage(sp, x - r, y - r, r * 2, r * 2);
  } else {
    g.fillStyle = radGrad(g, x, y, 0, r, [[0, rgba(color, 0.85)], [0.35, rgba(color, 0.42)], [1, rgba(color, 0)]]);
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  g.restore();
}
function kawungMotif(g, cx, cy, r, petal, petalStroke, center, centerRing, lw = 4, rot = 0) {
  // Classical kawung: four oval lobes around a central seed.
  g.save();
  g.translate(cx, cy); g.rotate(rot);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    const px = Math.cos(a) * r * 0.48, py = Math.sin(a) * r * 0.48;
    g.save();
    g.translate(px, py); g.rotate(a + Math.PI / 2);
    g.beginPath(); g.ellipse(0, 0, r * 0.3, r * 0.44, 0, 0, TAU);
    g.fillStyle = petal; g.fill();
    if (petalStroke) { g.strokeStyle = petalStroke; g.lineWidth = lw; g.stroke(); }
    g.beginPath(); g.ellipse(0, 0, r * 0.15, r * 0.27, 0, 0, TAU);
    g.strokeStyle = petalStroke || '#2a1914'; g.globalAlpha = 0.55; g.lineWidth = Math.max(1.5, lw * 0.5); g.stroke();
    g.restore();
  }
  fillCirc(g, 0, 0, r * 0.2, center, petalStroke, lw);
  if (centerRing) fillCirc(g, 0, 0, r * 0.08, centerRing);
  g.restore();
}
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mixHex(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return `rgb(${Math.round(lerp(A[0], B[0], t))},${Math.round(lerp(A[1], B[1], t))},${Math.round(lerp(A[2], B[2], t))})`;
}

// ---------------------------------------------------------------------------
// STAGE PROPS — deterministic placement (bases y-sorted by the caller)
// ---------------------------------------------------------------------------
const S1_PROPS = [
  // top band
  { type: 'tree', x: 22, y: 170, s: 0.84, variant: 0, seed: 2 },
  { type: 'tower_sign', x: 390, y: 176, s: 0.82, variant: 0, seed: 1 },
  { type: 'pallet', x: 608, y: 176, s: 0.8, variant: 2, seed: 2 },
  { type: 'stall', x: 795, y: 170, s: 0.84, variant: 0, seed: 2 },
  { type: 'lantern_pole', x: 1030, y: 172, s: 0.8, variant: 1, seed: 1 },
  { type: 'stall', x: 1260, y: 168, s: 0.86, variant: 1, seed: 3 },
  { type: 'banner', x: 1475, y: 178, s: 0.84, variant: 0, seed: 1 },
  { type: 'stall', x: 1700, y: 170, s: 0.82, variant: 2, seed: 1 },
  { type: 'tree', x: 1935, y: 174, s: 0.78, variant: 1, seed: 3 },
  { type: 'lantern_pole', x: 2140, y: 178, s: 0.78, variant: 0, seed: 3 },
  // right band
  { type: 'stall', x: 2168, y: 360, s: 0.82, variant: 1, seed: 2 },
  { type: 'becak', x: 2174, y: 590, s: 0.86, variant: 0, seed: 1 },
  { type: 'tower_sign', x: 2172, y: 810, s: 0.8, variant: 1, seed: 2 },
  { type: 'barrel_fire', x: 2166, y: 1000, s: 0.92, variant: 0, seed: 1 },
  { type: 'crate_stack', x: 2174, y: 1140, s: 0.88, variant: 2, seed: 3 },
  { type: 'stall', x: 2150, y: 1316, s: 0.82, variant: 2, seed: 3 },
  // left band
  { type: 'poster_wall', x: 42, y: 390, s: 0.84, variant: 0, seed: 1 },
  { type: 'stall', x: 46, y: 580, s: 0.82, variant: 3, seed: 1 },
  { type: 'lantern_pole', x: 42, y: 790, s: 0.82, variant: 0, seed: 2 },
  { type: 'gerobak', x: 55, y: 1000, s: 0.86, variant: 0, seed: 1 },
  { type: 'tree', x: 38, y: 1160, s: 0.84, variant: 0, seed: 1 },
  { type: 'crate_stack', x: 58, y: 1320, s: 0.82, variant: 0, seed: 2 },
  // bottom band (sidewalk by the canal)
  { type: 'banner', x: 230, y: 1378, s: 0.88, variant: 1, seed: 2 },
  { type: 'stall', x: 455, y: 1382, s: 0.86, variant: 0, seed: 1 },
  { type: 'gerobak', x: 700, y: 1384, s: 0.88, variant: 1, seed: 2 },
  { type: 'pallet', x: 912, y: 1380, s: 0.92, variant: 0, seed: 1 },
  { type: 'lantern_pole', x: 1075, y: 1382, s: 0.84, variant: 0, seed: 1 },
  { type: 'barrel_fire', x: 1245, y: 1380, s: 0.9, variant: 0, seed: 2 },
  { type: 'becak', x: 1430, y: 1384, s: 0.86, variant: 1, seed: 2 },
  { type: 'crate_stack', x: 1630, y: 1382, s: 0.9, variant: 1, seed: 2 },
  { type: 'gerobak', x: 1815, y: 1384, s: 0.86, variant: 2, seed: 3 },
  { type: 'poster_wall', x: 1985, y: 1380, s: 0.86, variant: 1, seed: 2 },
  // far margins / far canal bank
  { type: 'tree', x: -120, y: 470, s: 1.02, variant: 0, seed: 3 },
  { type: 'gerobak', x: 2278, y: 420, s: 0.95, variant: 1, seed: 3 },
  { type: 'barrel_fire', x: 2282, y: 1220, s: 1.0, variant: 0, seed: 3 },
  { type: 'stall', x: 290, y: 1685, s: 1.0, variant: 2, seed: 2 },
  { type: 'tree', x: 2250, y: 1680, s: 1.0, variant: 1, seed: 2 },
  // small floor-level items inside combat field
  { type: 'pallet', x: 555, y: 1035, s: 0.58, variant: 1, seed: 4 },
  { type: 'crate_stack', x: 1655, y: 540, s: 0.5, variant: 0, seed: 4 },
  { type: 'pallet', x: 1570, y: 1090, s: 0.52, variant: 1, seed: 5 },
];

const S2_PROPS = [
  // top container yard / skyline set-pieces
  { type: 'warehouse', x: 235, y: 172, s: 0.8, variant: 0, seed: 1 },
  { type: 'crane', x: 648, y: 178, s: 0.6, variant: 0, seed: 1 },
  { type: 'container', x: 1040, y: 168, s: 0.78, variant: 1, seed: 2 },
  { type: 'neon_sign', x: 1040, y: 188, s: 0.85, variant: 0, seed: 1 },
  { type: 'crane', x: 1408, y: 176, s: 0.58, variant: 1, seed: 2 },
  { type: 'container', x: 1725, y: 168, s: 0.74, variant: 0, seed: 1 },
  { type: 'warehouse', x: 2005, y: 172, s: 0.74, variant: 1, seed: 2 },
  { type: 'forklift', x: 520, y: 190, s: 0.72, variant: 1, seed: 2 },
  // left edge
  { type: 'drum', x: 56, y: 330, s: 1.0, variant: 0, seed: 1 },
  { type: 'fish_crate', x: 50, y: 500, s: 0.92, variant: 0, seed: 1 },
  { type: 'neon_sign', x: 52, y: 755, s: 0.78, variant: 2, seed: 2 },
  { type: 'bollard', x: 48, y: 920, s: 1.0, variant: 0, seed: 1 },
  { type: 'container', x: 34, y: 1110, s: 0.62, variant: 2, seed: 3 },
  { type: 'rope_coil', x: 62, y: 1290, s: 0.95, variant: 0, seed: 1 },
  // right edge
  { type: 'container', x: 2172, y: 400, s: 0.7, variant: 1, seed: 3 },
  { type: 'neon_sign', x: 2158, y: 600, s: 0.8, variant: 1, seed: 1 },
  { type: 'drum', x: 2178, y: 770, s: 1.0, variant: 1, seed: 2 },
  { type: 'fish_crate', x: 2170, y: 905, s: 1.0, variant: 1, seed: 2 },
  { type: 'forklift', x: 2180, y: 1050, s: 0.84, variant: 0, seed: 1 },
  { type: 'bollard', x: 2165, y: 1185, s: 1.0, variant: 1, seed: 2 },
  { type: 'fish_crate', x: 2176, y: 1305, s: 0.9, variant: 2, seed: 3 },
  { type: 'rope_coil', x: 2148, y: 1242, s: 0.85, variant: 1, seed: 2 },
  // bottom edge of pier
  { type: 'bollard', x: 160, y: 1378, s: 1.0, variant: 0, seed: 2 },
  { type: 'fish_crate', x: 285, y: 1382, s: 1.0, variant: 0, seed: 2 },
  { type: 'drum', x: 700, y: 1378, s: 1.0, variant: 2, seed: 1 },
  { type: 'rope_coil', x: 820, y: 1380, s: 1.0, variant: 0, seed: 2 },
  { type: 'bollard', x: 960, y: 1380, s: 0.95, variant: 1, seed: 3 },
  { type: 'drum', x: 1105, y: 1380, s: 1.0, variant: 0, seed: 3 },
  { type: 'fish_crate', x: 1265, y: 1382, s: 1.0, variant: 1, seed: 1 },
  { type: 'drum', x: 1415, y: 1380, s: 1.0, variant: 0, seed: 2 },
  { type: 'rope_coil', x: 1540, y: 1380, s: 1.05, variant: 1, seed: 3 },
  { type: 'fish_crate', x: 1700, y: 1382, s: 0.98, variant: 2, seed: 1 },
  { type: 'bollard', x: 1860, y: 1378, s: 1.0, variant: 0, seed: 3 },
  { type: 'drum', x: 2020, y: 1380, s: 1.05, variant: 1, seed: 3 },
  // outside / sea
  { type: 'boat', x: 560, y: 1535, s: 0.9, variant: 0, seed: 1 },
  { type: 'boat', x: 1690, y: 1610, s: 0.8, variant: 1, seed: 2 },
  { type: 'container', x: 2280, y: 170, s: 0.76, variant: 0, seed: 4 },
  { type: 'warehouse', x: -125, y: 176, s: 0.78, variant: 2, seed: 3 },
  // small floor-level items
  { type: 'rope_coil', x: 560, y: 1050, s: 0.72, variant: 0, seed: 4 },
  { type: 'fish_crate', x: 1640, y: 560, s: 0.58, variant: 1, seed: 4 },
  { type: 'drum', x: 590, y: 510, s: 0.6, variant: 2, seed: 4 },
];

const S3_PROPS = [
  // top row around throne and dais
  { type: 'statue_gold', x: 140, y: 184, s: 0.78, variant: 1, seed: 1 },
  { type: 'pillar', x: 385, y: 176, s: 0.9, variant: 0, seed: 1 },
  { type: 'vault', x: 665, y: 172, s: 0.78, variant: 0, seed: 1 },
  { type: 'banner_torn', x: 850, y: 164, s: 0.84, variant: 0, seed: 1 },
  { type: 'throne', x: 1100, y: 255, s: 1.26, variant: 0, seed: 1 },
  { type: 'banner_torn', x: 1360, y: 164, s: 0.84, variant: 1, seed: 2 },
  { type: 'pillar', x: 1635, y: 176, s: 0.88, variant: 1, seed: 2 },
  { type: 'statue_gold', x: 1875, y: 184, s: 0.78, variant: 0, seed: 2 },
  { type: 'pillar', x: 2085, y: 174, s: 0.86, variant: 0, seed: 2 },
  { type: 'brazier', x: 860, y: 314, s: 0.72, variant: 0, seed: 1 },
  { type: 'brazier', x: 1340, y: 314, s: 0.72, variant: 1, seed: 2 },
  // left edge (tall pillar behind the first gold heap)
  { type: 'pillar', x: 40, y: 388, s: 0.84, variant: 1, seed: 3 },
  { type: 'goldpile', x: 52, y: 448, s: 0.95, variant: 0, seed: 1 },
  { type: 'moneybag', x: 60, y: 800, s: 0.92, variant: 0, seed: 1 },
  { type: 'brazier', x: 55, y: 940, s: 0.84, variant: 0, seed: 2 },
  { type: 'goldpile', x: 45, y: 1120, s: 1.0, variant: 1, seed: 2 },
  { type: 'railing', x: 70, y: 1260, s: 0.82, variant: 0, seed: 1 },
  { type: 'moneybag', x: 55, y: 1378, s: 0.88, variant: 2, seed: 2 },
  // right edge (staggered depth so labels stay readable)
  { type: 'statue_gold', x: 2184, y: 372, s: 0.76, variant: 1, seed: 2 },
  { type: 'goldpile', x: 2162, y: 520, s: 0.9, variant: 1, seed: 1 },
  { type: 'pillar', x: 2180, y: 762, s: 0.86, variant: 0, seed: 3 },
  { type: 'moneybag', x: 2156, y: 932, s: 0.9, variant: 1, seed: 2 },
  { type: 'brazier', x: 2224, y: 1058, s: 0.84, variant: 1, seed: 1 },
  { type: 'vault', x: 2184, y: 1216, s: 0.74, variant: 1, seed: 2 },
  { type: 'railing', x: 2160, y: 1336, s: 0.8, variant: 1, seed: 2 },
  { type: 'goldpile', x: 2136, y: 1380, s: 0.88, variant: 0, seed: 3 },
  // bottom edge
  { type: 'railing', x: 250, y: 1372, s: 0.9, variant: 1, seed: 2 },
  { type: 'moneybag', x: 470, y: 1380, s: 0.95, variant: 1, seed: 1 },
  { type: 'goldpile', x: 640, y: 1380, s: 1.0, variant: 0, seed: 3 },
  { type: 'pillar', x: 810, y: 1372, s: 0.85, variant: 0, seed: 2 },
  { type: 'brazier', x: 960, y: 1380, s: 0.88, variant: 0, seed: 3 },
  { type: 'goldpile', x: 1120, y: 1385, s: 0.9, variant: 2, seed: 1 },
  { type: 'moneybag', x: 1260, y: 1382, s: 0.9, variant: 2, seed: 1 },
  { type: 'pillar', x: 1430, y: 1372, s: 0.85, variant: 1, seed: 2 },
  { type: 'goldpile', x: 1610, y: 1380, s: 1.0, variant: 1, seed: 3 },
  { type: 'brazier', x: 1760, y: 1380, s: 0.9, variant: 1, seed: 2 },
  { type: 'moneybag', x: 1900, y: 1382, s: 0.92, variant: 0, seed: 3 },
  // small floor-level items
  { type: 'goldpile', x: 585, y: 1015, s: 0.52, variant: 0, seed: 4 },
  { type: 'moneybag', x: 1645, y: 600, s: 0.55, variant: 1, seed: 4 },
  { type: 'goldpile', x: 1585, y: 1075, s: 0.48, variant: 1, seed: 4 },
];

export const STAGE_PROPS = { 1: S1_PROPS, 2: S2_PROPS, 3: S3_PROPS };

// ---------------------------------------------------------------------------
// Shared floor helpers + caches
// ---------------------------------------------------------------------------
const FLOOR_R = { x: -600, y: -600, w: 3400, h: 2600, k: 0.75 };
const ARENA = { x: 70, y: 150, w: 2060, h: 1190, r: 2130, b: 1340 };
const floorCache = {};

function smoothClosedPath(g, pts) {
  const n = pts.length;
  const mx0 = (pts[n - 1][0] + pts[0][0]) / 2, my0 = (pts[n - 1][1] + pts[0][1]) / 2;
  g.beginPath();
  g.moveTo(mx0, my0);
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  g.closePath();
}
function blobPath(g, cx, cy, rx, ry, rot, r, n = 14, wob = 0.16) {
  const pts = [];
  const p1 = r() * TAU, p2 = r() * TAU;
  const ca = Math.cos(rot), sa = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const rad = 1 + wob * Math.sin(a * 3 + p1) + wob * 0.5 * Math.sin(a * 5 + p2);
    const lx = Math.cos(a) * rx * rad, ly = Math.sin(a) * ry * rad;
    pts.push([cx + lx * ca - ly * sa, cy + lx * sa + ly * ca]);
  }
  smoothClosedPath(g, pts);
  return pts;
}
function crackLine(g, x, y, len, ang, r, color = 'rgba(8,6,8,.6)', lw = 2.2) {
  const pts = [[x, y]];
  let a = ang, cx = x, cy = y;
  const steps = 4 + ((r() * 4) | 0);
  for (let i = 0; i < steps; i++) {
    a += (r() - 0.5) * 1.25;
    const d = (len / steps) * (0.65 + r() * 0.7);
    cx += Math.cos(a) * d; cy += Math.sin(a) * d;
    pts.push([cx, cy]);
  }
  strokePath(g, pts, color, lw);
  return pts;
}
function speckle(g, r, x, y, w, h, n, dark = 'rgba(0,0,0,.12)', light = 'rgba(255,235,210,.05)', smax = 2.6) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = r() < 0.55 ? dark : light;
    const s = 0.8 + r() * smax;
    g.fillRect(x + r() * w, y + r() * h, s * (0.7 + r()), s * (0.5 + r() * 0.6));
  }
}
function roofField(g, x0, y0, x1, y1, r) {
  g.save();
  g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
  g.fillStyle = '#150d10'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  const cols = ['#2a1819', '#241b1c', '#2f1d1a', '#1f2424', '#33211b', '#271c20'];
  const cw = 186, ch = 146;
  for (let yy = y0; yy < y1; yy += ch) {
    for (let xx = x0; xx < x1; xx += cw) {
      const px = xx + 5 + r() * 8, py = yy + 5 + r() * 6, w = cw - 16 - r() * 14, h = ch - 16 - r() * 12;
      fillRR(g, px, py, w, h, 6, cols[(r() * cols.length) | 0], '#0d090b', 5);
      g.save();
      rrPath(g, px + 3, py + 3, w - 6, h - 6, 4); g.clip();
      g.fillStyle = 'rgba(255,150,80,.07)'; g.fillRect(px, py, w, 12);
      g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(px, py + h - 16, w, 16);
      g.strokeStyle = 'rgba(0,0,0,.26)'; g.lineWidth = 2;
      for (let k = px + 12; k < px + w - 6; k += 15) { g.beginPath(); g.moveTo(k, py + 8); g.lineTo(k, py + h - 6); g.stroke(); }
      g.restore();
      fillRR(g, px - 4, py - 5, w + 8, 12, 4, '#3c2521', '#100a0c', 3);
      if (r() < 0.32) {
        const tx = px + w * (0.25 + r() * 0.5), ty = py + h * 0.52;
        fillCirc(g, tx, ty, 15, '#1b1517', '#0e090b', 3);
        fillCirc(g, tx - 3, ty - 3, 7, 'rgba(240,150,70,.22)');
      }
    }
  }
  g.restore();
}
function arrowMarks(g, x, y, rot, dir, color, alpha) {
  g.save();
  g.translate(x, y); g.rotate(rot); g.globalAlpha *= alpha;
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 11; g.lineCap = 'square'; g.lineJoin = 'miter';
  for (let i = 0; i < 3; i++) {
    const ox = i * 40 * dir;
    g.beginPath(); g.moveTo(ox - 16 * dir, -24); g.lineTo(ox + 12 * dir, 0); g.lineTo(ox - 16 * dir, 24); g.stroke();
  }
  g.restore();
}

// ---------------------------------------------------------------------------
// FLOOR 1 — PASAR REBUTAN ("Kawasan Niaga, senja berdarah")
// ---------------------------------------------------------------------------
const PUDDLES1 = [
  { x: 560, y: 560, rx: 118, ry: 38, rot: -0.14, ph: 0.3 },
  { x: 1640, y: 560, rx: 126, ry: 42, rot: 0.1, ph: 1.7 },
  { x: 520, y: 960, rx: 112, ry: 35, rot: 0.08, ph: 2.9 },
  { x: 1640, y: 1005, rx: 124, ry: 42, rot: -0.07, ph: 4.1 },
  { x: 980, y: 1168, rx: 94, ry: 27, rot: 0.02, ph: 5.2 },
  { x: 1220, y: 316, rx: 102, ry: 29, rot: -0.04, ph: 0.9 },
  { x: 292, y: 832, rx: 78, ry: 27, rot: 0.32, ph: 3.4 },
  { x: 1912, y: 824, rx: 74, ry: 24, rot: -0.28, ph: 1.1 },
];

function drawMedallion1(g, cx, cy, R, r) {
  g.save();
  g.translate(cx, cy);
  fillCirc(g, 0, 6, R + 6, 'rgba(7,5,7,.42)');
  fillCirc(g, 0, 0, R, radGrad(g, -R * 0.25, -R * 0.3, R * 0.08, R, [[0, '#7b4532'], [0.55, '#5d2e25'], [1, '#391c1a']]), '#1b0f0f', 8);
  fillCirc(g, 0, 0, R - 10, null, '#d6a152', 5);
  fillCirc(g, 0, 0, R - 19, null, 'rgba(243,227,195,.5)', 2);
  // sunburst ring
  const n = 24;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.06;
    const aL = a - (TAU / n) * 0.34, aR = a + (TAU / n) * 0.34;
    const r0 = R * 0.65, r1 = R * 0.895;
    fillPoly(g, [
      [Math.cos(aL) * r0, Math.sin(aL) * r0],
      [Math.cos(a) * r1, Math.sin(a) * r1],
      [Math.cos(aR) * r0, Math.sin(aR) * r0],
    ], i % 2 === 0 ? '#c88c43' : '#8f3a2b', 'rgba(31,15,13,.65)', 2);
  }
  // dot ring
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * TAU;
    fillCirc(g, Math.cos(a) * R * 0.79, Math.sin(a) * R * 0.79, R * 0.017, 'rgba(243,227,195,.78)');
  }
  fillCirc(g, 0, 0, R * 0.63, '#6b3329', '#221210', 6);
  fillCirc(g, 0, 0, R * 0.585, radGrad(g, 0, 0, 4, R * 0.585, [[0, '#5c2c25'], [1, '#4a231f']]), '#d6a152', 3);
  // small rosette dots around kawung
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    const px = Math.cos(a) * R * 0.545, py = Math.sin(a) * R * 0.545;
    fillPoly(g, [[px, py - 7], [px + 7, py], [px, py + 7], [px - 7, py]], '#d6a152', '#2a1512', 1.5);
  }
  kawungMotif(g, 0, 0, R * 0.5, '#cb9146', '#2a1512', '#e2b76a', '#8e2b25', 5, 0);
  // worn paint patches + scratches
  g.save();
  g.globalAlpha = 0.2;
  for (let i = 0; i < 12; i++) {
    const a = r() * TAU, rr = r() * R * 0.95;
    fillEll(g, Math.cos(a) * rr, Math.sin(a) * rr, 10 + r() * 30, 4 + r() * 10, '#241311', null, 0, r() * 3);
  }
  for (let i = 0; i < 10; i++) {
    const a = r() * TAU, rr = (0.3 + r() * 0.65) * R;
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    strokeLine(g, x, y, x + (r() - 0.5) * 44, y + (r() - 0.5) * 18, 'rgba(243,227,195,.6)', 1.4);
  }
  g.restore();
  g.restore();
}
function drawMedallion1Small(g, cx, cy, R, r) {
  g.save(); g.translate(cx, cy);
  fillCirc(g, 0, 3, R + 3, 'rgba(5,4,6,.32)');
  fillCirc(g, 0, 0, R, radGrad(g, -R * 0.2, -R * 0.2, 4, R, [[0, '#5b3328'], [1, '#3a201d']]), '#1b0f0f', 5);
  fillCirc(g, 0, 0, R - 7, null, 'rgba(214,161,82,.9)', 3);
  fillCirc(g, 0, 0, R - 15, null, 'rgba(243,227,195,.25)', 1.5);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    fillCirc(g, Math.cos(a) * R * 0.8, Math.sin(a) * R * 0.8, R * 0.025, 'rgba(224,180,106,.75)');
  }
  kawungMotif(g, 0, 0, R * 0.62, '#a3613a', '#241311', '#c9964d', '#5f2a22', 3.5, Math.PI / 4);
  g.restore();
}
function drawPuddle1(g, p, r) {
  g.save();
  blobPath(g, p.x, p.y, p.rx, p.ry, p.rot, r, 14, 0.14);
  g.fillStyle = linGrad(g, p.x, p.y - p.ry, p.x, p.y + p.ry, [[0, '#241a1c'], [0.45, '#3a2320'], [1, '#17141a']]);
  g.fill();
  g.save(); g.clip();
  // reflected sunset
  g.globalAlpha = 0.8;
  fillEll(g, p.x + 8, p.y + 3, p.rx * 0.62, p.ry * 0.46, '#a24826', null, 0, p.rot);
  fillEll(g, p.x + 4, p.y, p.rx * 0.4, p.ry * 0.28, '#e58e3e', null, 0, p.rot);
  fillEll(g, p.x - 4, p.y - 2, p.rx * 0.2, p.ry * 0.14, '#ffd07c', null, 0, p.rot);
  g.strokeStyle = 'rgba(255,214,150,.55)'; g.lineWidth = 2; g.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const yy = p.y - p.ry * 0.4 + i * p.ry * 0.28;
    strokeLine(g, p.x - p.rx * (0.32 - i * 0.03), yy, p.x + p.rx * (0.24 + i * 0.04), yy + 1, 'rgba(255,214,150,.45)', 2);
  }
  g.restore();
  blobPath(g, p.x, p.y, p.rx, p.ry, p.rot, mulberry32(p.ph * 1000 + 7), 14, 0.14);
  g.strokeStyle = 'rgba(248,190,120,.3)'; g.lineWidth = 2.2; g.stroke();
  g.restore();
}

function paintFloor1(g) {
  const r = mulberry32(1101);
  // ---------------- outer base / sky / roofs ----------------
  g.fillStyle = '#1b1113'; g.fillRect(-600, -600, 3400, 2600);
  g.fillStyle = linGrad(g, 0, 150, 0, 2000, [[0, '#2f1b18'], [0.35, '#241517'], [1, '#120d10']]);
  g.fillRect(-600, 150, 3400, 1850);

  // Dusk sky strip (top outside)
  g.fillStyle = linGrad(g, 0, -600, 0, 96, [[0, '#1a1019'], [0.3, '#33161c'], [0.58, '#6c2720'], [0.8, '#b24b25'], [1, '#e88a3e']]);
  g.fillRect(-600, -600, 3400, 700);
  g.fillStyle = radGrad(g, 1180, 70, 10, 560, [[0, 'rgba(255,201,112,.8)'], [0.3, 'rgba(255,140,60,.36)'], [1, 'rgba(255,100,40,0)']]);
  g.fillRect(480, -600, 1400, 700);
  fillCirc(g, 1180, 44, 86, radGrad(g, 1160, 26, 8, 86, [[0, '#ffe7a8'], [0.55, '#ffc668'], [1, '#f79645']]), null, 0);
  // thin cloud bands across sun
  for (let i = 0; i < 5; i++) {
    const cy = -110 + i * 34 + r() * 10;
    fillRR(g, 760 + r() * 280 - i * 30, cy, 420 + r() * 420, 10 + r() * 9, 9, 'rgba(72,24,24,.55)');
    fillRR(g, 900 + r() * 320 - i * 14, cy + 6, 330 + r() * 380, 8 + r() * 6, 8, 'rgba(255,160,80,.18)');
  }
  // far skyline
  for (let x = -600; x < 2800;) {
    const w = 26 + r() * 58, h = 22 + r() * 88;
    g.fillStyle = r() < 0.5 ? '#7a3122' : '#6a2a21';
    g.fillRect(x, 96 - h, w, h + 4);
    if (r() < 0.3) g.fillRect(x + w * 0.4, 96 - h - 18, 4, 18);
    x += w + 3 + r() * 16;
  }
  // Monas-like far tower silhouette
  fillPoly(g, [[402, 96], [412, 22], [430, 8], [448, 22], [458, 96]], '#4b1e1d', null, 0);
  fillCirc(g, 430, 4, 9, '#ffb552');
  // near skyline + lit windows
  for (let x = -600; x < 2800;) {
    const w = 38 + r() * 68, h = 44 + r() * 150;
    const col = ['#251116', '#2c1519', '#1f1015', '#30171a'][(r() * 4) | 0];
    g.fillStyle = col; g.fillRect(x, 96 - h, w, h + 4);
    if (r() < 0.45) {
      const tx = x + w * (0.25 + r() * 0.5);
      g.fillStyle = col; g.fillRect(tx - 9, 96 - h - 10, 18, 11);
      strokeLine(g, tx, 96 - h - 10, tx + (r() < 0.5 ? -8 : 8), 96 - h - 22, '#2a1417', 3);
    }
    for (let wy = 96 - h + 12; wy < 86; wy += 17) {
      for (let wx = x + 7; wx < x + w - 6; wx += 14) {
        if (r() < 0.28) {
          g.fillStyle = r() < 0.7 ? 'rgba(255,182,80,.7)' : 'rgba(255,105,60,.62)';
          g.fillRect(wx, wy, 6, 7);
        }
      }
    }
    x += w + 4 + r() * 18;
  }
  // horizon haze
  g.fillStyle = linGrad(g, 0, -54, 0, 96, [[0, 'rgba(255,140,70,0)'], [1, 'rgba(255,150,80,.28)']]);
  g.fillRect(-600, -54, 3400, 150);

  // terracotta apron around arena
  g.save();
  g.beginPath(); g.rect(-170, 96, 2540, 1608); g.clip();
  g.fillStyle = '#37201c'; g.fillRect(-170, 96, 2540, 1608);
  for (let yy = 96, iy = 0; yy < 1704; yy += 42, iy++) {
    for (let xx = -170, ix = 0; xx < 2370; xx += 42, ix++) {
      const c = (ix + iy) % 2 === 0 ? ['#4c2b23', '#523026', '#452720'][(r() * 3) | 0] : ['#3f231e', '#45261f', '#3a201c'][(r() * 3) | 0];
      g.fillStyle = c; g.fillRect(xx + 1, yy + 1, 40, 40);
      if (r() < 0.1) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(xx + 4, yy + 4, 34, 34); }
    }
  }
  g.fillStyle = 'rgba(243,154,60,.07)'; g.fillRect(-170, 96, 2540, 1608);
  g.restore();

  // bottom canal
  g.fillStyle = '#2a1716'; g.fillRect(-600, 1432, 3400, 218);
  g.fillStyle = '#1a2b2e'; g.fillRect(-600, 1446, 3400, 184);
  g.fillStyle = linGrad(g, 0, 1446, 0, 1630, [[0, '#14333a'], [0.4, '#1d3a3c'], [0.72, '#26312f'], [1, '#141e22']]);
  g.fillRect(-600, 1446, 3400, 184);
  // bank stones
  for (let x = -600; x < 2800; x += 46) {
    fillRR(g, x + 2, 1438, 42, 9, 2, x % 92 === 0 ? '#4c2a22' : '#3e221e', '#160d0e', 2);
    fillRR(g, x + 2, 1628, 42, 9, 2, x % 92 === 0 ? '#40231e' : '#361e1b', '#160d0e', 2);
  }
  // water reflections of sunset + lamp squiggles
  g.save();
  g.beginPath(); g.rect(-600, 1460, 3400, 160); g.clip();
  for (let i = 0; i < 18; i++) {
    const bx = 120 + i * 160 + (r() - 0.5) * 60, bw = 36 + r() * 70;
    const col = i % 3 === 0 ? 'rgba(255,120,90,.26)' : i % 3 === 1 ? 'rgba(255,170,80,.28)' : 'rgba(255,210,140,.17)';
    for (let j = 0; j < 6; j++) {
      const yy = 1478 + j * 24 + r() * 10;
      fillRR(g, bx - bw * (0.3 + r() * 0.4) + (r() - 0.5) * 24, yy, bw * (0.4 + r() * 0.5), 4 + r() * 3, 3, col);
    }
  }
  g.strokeStyle = 'rgba(160,220,210,.1)'; g.lineWidth = 2;
  for (let i = 0; i < 90; i++) {
    const x = -580 + r() * 3360, y = 1462 + r() * 152;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 14, y - 4, x + 30 + r() * 20, y); g.stroke();
  }
  // floating paper / trash
  for (let i = 0; i < 16; i++) {
    g.save(); g.translate(-560 + r() * 3300, 1478 + r() * 132); g.rotate(r() * 3);
    fillRR(g, -7, -4, 14, 8, 2, i % 2 ? 'rgba(214,200,160,.55)' : 'rgba(160,190,170,.4)', 'rgba(20,15,15,.5)', 1.5);
    g.restore();
  }
  g.restore();

  // roof fields far outside
  roofField(g, -600, 96, -180, 2020, r);
  roofField(g, 2378, 96, 2800, 2020, r);
  roofField(g, -180, 1706, 2378, 2020, r);
  // dark alley shadow edges
  g.fillStyle = linGrad(g, -180, 0, -110, 0, [[0, 'rgba(8,5,7,.8)'], [1, 'rgba(8,5,7,0)']]);
  g.fillRect(-180, 96, 70, 1910);
  g.fillStyle = linGrad(g, 2378, 0, 2310, 0, [[0, 'rgba(8,5,7,.8)'], [1, 'rgba(8,5,7,0)']]);
  g.fillRect(2310, 96, 68, 1910);

  // ---------------- arena base ----------------
  // thick dark curb outline
  fillRR(g, 54, 134, 2092, 1222, 18, '#120c0e', '#0a0708', 6);
  g.save();
  rrPath(g, 70, 150, 2060, 1190, 8); g.clip();
  // checker paving (whole arena; asphalt overlays the middle)
  const tile = 54;
  for (let iy = 0, y = 150; y < 1340; y += tile, iy++) {
    for (let ix = 0, x = 70; x < 2130; x += tile, ix++) {
      const cream = (ix + iy) % 2 === 0;
      let c = cream ? ['#a88f70', '#9e8568', '#ae9676'][(r() * 3) | 0] : ['#874b37', '#7e4533', '#91523b'][(r() * 3) | 0];
      g.fillStyle = c; g.fillRect(x, y, tile, tile);
      // bevel
      g.fillStyle = 'rgba(255,230,200,.05)'; g.fillRect(x + 1, y + 1, tile - 2, 3);
      g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x + 1, y + tile - 4, tile - 2, 3);
      g.strokeStyle = 'rgba(20,12,14,.2)'; g.lineWidth = 1.5; g.strokeRect(x + 0.75, y + 0.75, tile - 1.5, tile - 1.5);
      if (r() < 0.14) { g.fillStyle = 'rgba(30,18,16,.16)'; g.fillRect(x + 4 + r() * 12, y + 6 + r() * 12, 18 + r() * 20, 14 + r() * 18); }
    }
  }
  // checker zone grime + lighting
  g.fillStyle = linGrad(g, 70, 150, 2130, 1340, [[0, 'rgba(255,150,70,.10)'], [0.45, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.34)']]);
  g.fillRect(70, 150, 2060, 1190);

  // batik trim band around asphalt
  g.fillStyle = '#321a19'; g.fillRect(134, 214, 1932, 1066);
  for (let x = 148, i = 0; x < 2056; x += 26, i++) {
    for (const yy of [222, 1272]) {
      g.fillStyle = i % 2 ? '#c9994e' : '#a24837';
      g.beginPath(); g.moveTo(x, yy - 6); g.lineTo(x + 6, yy); g.lineTo(x, yy + 6); g.lineTo(x - 6, yy); g.closePath(); g.fill();
    }
  }
  for (let y = 236, i = 0; y < 1266; y += 26, i++) {
    for (const xx of [142, 2058]) {
      g.fillStyle = i % 2 ? '#c9994e' : '#a24837';
      g.beginPath(); g.moveTo(xx, y - 6); g.lineTo(xx + 6, y); g.lineTo(xx, y + 6); g.lineTo(xx - 6, y); g.closePath(); g.fill();
    }
  }

  // asphalt
  g.fillStyle = linGrad(g, 150, 230, 2050, 1264, [[0, '#3b302d'], [0.35, '#2f2928'], [0.72, '#2a2526'], [1, '#211d1f']]);
  g.fillRect(150, 230, 1900, 1034);
  g.save();
  g.beginPath(); g.rect(150, 230, 1900, 1034); g.clip();
  // subtle radial warm center
  g.fillStyle = radGrad(g, 1100, 700, 80, 980, [[0, 'rgba(255,160,80,.10)'], [0.55, 'rgba(255,140,70,.04)'], [1, 'rgba(0,0,0,0)']]);
  g.fillRect(150, 230, 1900, 1034);
  // asphalt patches
  for (let i = 0; i < 16; i++) {
    g.save();
    g.translate(230 + r() * 1740, 280 + r() * 920); g.rotate((r() - 0.5) * 0.5);
    const w = 90 + r() * 190, h = 34 + r() * 70;
    fillRR(g, -w / 2, -h / 2, w, h, 10, r() < 0.5 ? 'rgba(15,12,14,.22)' : 'rgba(120,96,84,.09)');
    g.restore();
  }
  // speckles
  speckle(g, r, 150, 230, 1900, 1034, 2800, 'rgba(0,0,0,.15)', 'rgba(255,225,195,.055)', 2.6);
  // oil stains
  for (let i = 0; i < 12; i++) {
    const sx = 220 + r() * 1740, sy = 290 + r() * 900;
    const sr = 30 + r() * 58;
    g.fillStyle = radGrad(g, sx, sy, 2, sr, [[0, 'rgba(8,8,12,.42)'], [0.6, 'rgba(8,8,12,.2)'], [1, 'rgba(8,8,12,0)']]);
    g.beginPath(); g.ellipse(sx, sy, sr, sr * (0.32 + r() * 0.2), r() * 2, 0, TAU); g.fill();
  }
  // tyre skid arcs
  g.save();
  g.strokeStyle = 'rgba(10,8,10,.28)'; g.lineCap = 'round';
  g.lineWidth = 17; g.beginPath(); g.ellipse(400, 880, 330, 160, -0.5, -0.5, 0.7); g.stroke();
  g.lineWidth = 13; g.beginPath(); g.ellipse(426, 906, 330, 160, -0.5, -0.4, 0.6); g.stroke();
  g.lineWidth = 15; g.beginPath(); g.ellipse(1800, 470, 300, 150, 2.5, -0.3, 0.85); g.stroke();
  g.restore();

  // faded lane dashes
  g.save();
  g.fillStyle = 'rgba(232,206,160,.2)';
  for (let x = 176; x < 1990; x += 78) {
    if (x > 790 && x < 1410) continue;
    g.fillRect(x, 596, 38, 8);
    g.fillRect(x + 20, 818, 38, 8);
  }
  g.restore();

  // cracks
  for (let i = 0; i < 13; i++) {
    const cx = 190 + r() * 1760, cy = 260 + r() * 970;
    const pts = crackLine(g, cx, cy, 70 + r() * 120, r() * TAU, r, 'rgba(8,6,8,.5)', 2 + r() * 1.4);
    if (r() < 0.5) strokePath(g, pts.map(p => [p[0] + 1.5, p[1] + 1.5]), 'rgba(255,220,180,.06)', 1.2);
  }

  // road marking text + arrows + chevrons
  label(g, 'ZONA AMAN', 604, 352, { size: 50, font: FONT_DISPLAY, fill: 'rgba(238,214,170,.34)', rot: -0.045, spacing: 3 });
  label(g, 'ZONA AMAN', 1560, 1182, { size: 50, font: FONT_DISPLAY, fill: 'rgba(238,214,170,.3)', rot: 0.035, spacing: 3 });
  strokeLine(g, 466, 384, 756, 372, 'rgba(238,214,170,.25)', 6);
  strokeLine(g, 1388, 1208, 1724, 1206, 'rgba(238,214,170,.22)', 6);
  arrowMarks(g, 1782, 330, 0.04, -1, '#e8d2a8', 0.26);
  arrowMarks(g, 402, 1172, -0.03, 1, '#e8d2a8', 0.24);
  // small stenciled labels at lanes
  label(g, 'AWAS', 1358, 356, { size: 23, font: FONT_COND, fill: 'rgba(232,206,160,.25)', rot: 0.05, spacing: 2 });
  label(g, 'PASAR', 866, 1142, { size: 23, font: FONT_COND, fill: 'rgba(232,206,160,.22)', rot: -0.03, spacing: 2 });

  // manholes
  for (const [mx, my] of [[760, 388], [1452, 1080]]) {
    fillCirc(g, mx, my + 2, 31, 'rgba(4,4,6,.45)');
    fillCirc(g, mx, my, 28, '#332b28', '#181210', 5);
    fillCirc(g, mx, my, 21, null, 'rgba(200,160,100,.28)', 2.5);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      strokeLine(g, mx + Math.cos(a) * 8, my + Math.sin(a) * 8, mx + Math.cos(a) * 19, my + Math.sin(a) * 19, 'rgba(12,10,10,.75)', 3);
    }
    fillCirc(g, mx, my, 6, '#1a1514');
  }
  // floor drains
  for (const [dx, dy] of [[640, 244], [1560, 1252]]) {
    fillRR(g, dx - 42, dy - 14, 84, 28, 4, '#1a1416', '#0c090a', 4);
    for (let i = -3; i <= 3; i++) strokeLine(g, dx + i * 10, dy - 9, dx + i * 10, dy + 9, 'rgba(170,130,90,.28)', 3);
  }

  // corner kawung medallions
  drawMedallion1Small(g, 322, 420, 96, mulberry32(11));
  drawMedallion1Small(g, 1878, 420, 96, mulberry32(12));
  drawMedallion1Small(g, 322, 1070, 96, mulberry32(13));
  drawMedallion1Small(g, 1878, 1070, 96, mulberry32(14));

  // big central sun-kawung medallion
  drawMedallion1(g, 1100, 740, 246, mulberry32(15));

  // puddles
  for (const p of PUDDLES1) drawPuddle1(g, p, mulberry32(Math.floor(p.ph * 1000) + 33));

  // scattered paper money
  for (let i = 0; i < 40; i++) {
    const px = 175 + r() * 1840, py = 250 + r() * 990;
    g.save();
    g.translate(px, py); g.rotate(r() * TAU);
    const col = ['#cfc79b', '#b8c6a0', '#d8c9a3', '#a8bb9a'][(r() * 4) | 0];
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(-10, -4, 22, 11);
    fillRR(g, -11, -6, 22, 11, 2, col, 'rgba(40,40,32,.65)', 1.5);
    g.fillStyle = 'rgba(50,80,55,.55)'; g.fillRect(-3, -3, 6, 5);
    strokeLine(g, -8, 0, -5, 0, 'rgba(50,60,45,.6)', 1.2);
    strokeLine(g, 5, 0, 8, 0, 'rgba(50,60,45,.6)', 1.2);
    g.restore();
  }
  // crumb / pebble scatter + leaf litter near edges
  for (let i = 0; i < 70; i++) {
    const px = 170 + r() * 1860, py = 250 + r() * 990;
    if (px > 430 && px < 1770 && py > 360 && py < 1130 && r() < 0.72) continue;
    g.save(); g.translate(px, py); g.rotate(r() * TAU);
    fillEll(g, 0, 0, 4 + r() * 5, 1.8 + r() * 2.5, ['rgba(96,58,34,.55)', 'rgba(40,30,24,.5)', 'rgba(150,96,44,.4)'][(r() * 3) | 0]);
    g.restore();
  }

  // ambient light + inner edge darkening
  g.fillStyle = linGrad(g, 150, 230, 150, 1264, [[0, 'rgba(255,170,90,.08)'], [0.42, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.22)']]);
  g.fillRect(150, 230, 1900, 1034);
  g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 18; g.strokeRect(159, 239, 1882, 1016);
  g.restore(); // end asphalt clip

  // asphalt curb
  g.strokeStyle = '#110c0d'; g.lineWidth = 10; g.strokeRect(150, 230, 1900, 1034);
  g.strokeStyle = 'rgba(240,200,140,.2)'; g.lineWidth = 2; g.strokeRect(156, 236, 1888, 1022);

  g.restore(); // end arena clip

  // arena boundary: bold ink line + warm gold highlight
  g.strokeStyle = '#130c0d'; g.lineWidth = 14; g.strokeRect(70, 150, 2060, 1190);
  g.strokeStyle = 'rgba(226,171,94,.55)'; g.lineWidth = 3; g.strokeRect(79, 159, 2042, 1172);
  g.strokeStyle = 'rgba(255,225,170,.16)'; g.lineWidth = 2; g.strokeRect(64, 144, 2072, 1202);

  // ---------------- far margins extra polish ----------------
  // warm haze / vignette outside arena
  g.fillStyle = radGrad(g, 1100, 700, 700, 1550, [[0, 'rgba(0,0,0,0)'], [0.7, 'rgba(8,5,8,.32)'], [1, 'rgba(6,4,7,.72)']]);
  g.fillRect(-600, -600, 3400, 2600);
  // top-left and top-right building masses
  fillRR(g, -220, 130, 180, 340, 10, '#211417', '#0e090b', 5);
  fillRR(g, -206, 150, 150, 300, 6, '#2a1a1b');
  fillRR(g, 2160, 96, 190, 300, 10, '#211417', '#0e090b', 5);
  fillRoundRectSimple(g, 2178, 118, 150, 250, '#2b1a1a');
  // canon haze near top edge
  g.fillStyle = linGrad(g, 0, 96, 0, 210, [[0, 'rgba(255,150,80,.25)'], [1, 'rgba(255,150,80,0)']]);
  g.fillRect(-200, 96, 2400, 114);
}
function fillRoundRectSimple(g, x, y, w, h, fill) { g.fillStyle = fill; g.fillRect(x, y, w, h); }

function floorFx1(g, t) {
  g.save();
  // puddle shimmer lines
  for (let i = 0; i < PUDDLES1.length; i++) {
    const p = PUDDLES1[i];
    const a = 0.22 + 0.18 * Math.sin(t * 1.6 + p.ph);
    g.save();
    g.translate(p.x, p.y); g.rotate(p.rot);
    const off = Math.sin(t * 0.8 + p.ph) * p.rx * 0.16;
    g.strokeStyle = `rgba(255,206,140,${Math.max(0.05, a).toFixed(3)})`;
    g.lineWidth = 2.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-p.rx * 0.3 + off, -p.ry * 0.08); g.quadraticCurveTo(off, -p.ry * 0.24, p.rx * 0.3 + off, -p.ry * 0.04); g.stroke();
    g.beginPath(); g.moveTo(-p.rx * 0.18 - off, p.ry * 0.24); g.quadraticCurveTo(0 - off, p.ry * 0.14, p.rx * 0.22 - off, p.ry * 0.26); g.stroke();
    g.restore();
  }
  // medallion slow glint
  g.save();
  g.translate(1100, 740); g.rotate(t * 0.11);
  g.strokeStyle = `rgba(255,214,140,${(0.13 + 0.07 * Math.sin(t * 0.9)).toFixed(3)})`;
  g.lineWidth = 4; g.lineCap = 'round';
  g.beginPath(); g.arc(0, 0, 241, -0.9, 0.15); g.stroke();
  g.beginPath(); g.arc(0, 0, 241, 2.2, 3.0); g.stroke();
  g.restore();
  // warm shimmer near horizon strip
  g.fillStyle = `rgba(255,170,90,${(0.04 + 0.025 * Math.sin(t * 0.6)).toFixed(3)})`;
  g.fillRect(-500, 20, 3300, 76);
  g.restore();
}

// ---------------------------------------------------------------------------
// FLOOR 2 — DERMAGA LINTAH ("Pelabuhan Tanjung Lintah, tengah malam hujan")
// ---------------------------------------------------------------------------
const PUDDLES2 = [
  { x: 610, y: 790, rx: 150, ry: 48, rot: -0.08, ph: 0.2, cols: ['#37e6e0', '#ff4d8d', '#9ff7f4'] },
  { x: 1490, y: 450, rx: 132, ry: 44, rot: 0.06, ph: 1.6, cols: ['#ff4d8d', '#ffb347', '#ff86b0'] },
  { x: 1730, y: 1010, rx: 138, ry: 46, rot: -0.05, ph: 3.1, cols: ['#ffb347', '#37e6e0', '#ffe0a3'] },
  { x: 930, y: 1120, rx: 112, ry: 34, rot: 0.03, ph: 4.5, cols: ['#37e6e0', '#9ff7f4'] },
  { x: 372, y: 356, rx: 96, ry: 32, rot: 0.2, ph: 2.2, cols: ['#ff4d8d', '#ff86b0'] },
  { x: 1390, y: 730, rx: 118, ry: 36, rot: -0.1, ph: 5.4, cols: ['#ffb347', '#fff0c2'] },
  { x: 1920, y: 606, rx: 86, ry: 28, rot: 0.3, ph: 0.9, cols: ['#37e6e0', '#ff4d8d'] },
  { x: 300, y: 1000, rx: 84, ry: 28, rot: -0.2, ph: 3.8, cols: ['#37e6e0', '#9ff7f4'] },
];
const SEA_GLINTS = (() => {
  const r = mulberry32(2299);
  const cols = ['#8fe9f2', '#37e6e0', '#ffd28a', '#ff7aa8', '#bfe9ff', '#ffb347'];
  const arr = [];
  for (let i = 0; i < 16; i++) arr.push({ x: 90 + r() * 2000, y: 1362 + r() * 520, len: 18 + r() * 46, sp: 0.8 + r() * 1.4, ph: r() * TAU, col: cols[(r() * cols.length) | 0], amp: 6 + r() * 16, lw: 2 + r() * 2 });
  for (let i = 0; i < 10; i++) arr.push({ x: -560 + r() * 600, y: 170 + r() * 1640, len: 16 + r() * 40, sp: 0.8 + r() * 1.2, ph: r() * TAU, col: cols[(r() * cols.length) | 0], amp: 8 + r() * 14, lw: 2 + r() * 2 });
  for (let i = 0; i < 9; i++) arr.push({ x: 2146 + r() * 520, y: 170 + r() * 1600, len: 16 + r() * 40, sp: 0.8 + r() * 1.2, ph: r() * TAU, col: cols[(r() * cols.length) | 0], amp: 8 + r() * 14, lw: 2 + r() * 2 });
  return arr;
})();

function drawPuddle2(g, p, r) {
  const rp = mulberry32(Math.floor(p.ph * 1000) + 51);
  g.save();
  blobPath(g, p.x, p.y, p.rx, p.ry, p.rot, rp, 14, 0.12);
  g.fillStyle = linGrad(g, p.x, p.y - p.ry, p.x, p.y + p.ry, [[0, '#081b28'], [0.55, '#0c2e3c'], [1, '#07151e']]);
  g.fill();
  g.save(); g.clip();
  // vertical-ish neon reflection bars
  const colCount = p.cols.length;
  for (let i = 0; i < colCount + 1; i++) {
    const ox = (-0.52 + (i / colCount)) * p.rx;
    const c = p.cols[i % colCount];
    g.save();
    g.translate(p.x + ox, p.y); g.rotate(p.rot);
    g.fillStyle = rgba(c, 0.3);
    g.beginPath(); g.ellipse(0, 0, p.rx * 0.15, p.ry * 0.86, 0, 0, TAU); g.fill();
    g.fillStyle = rgba(c, 0.26);
    g.beginPath(); g.ellipse(ox * 0.1, 0, p.rx * 0.06, p.ry * 0.62, 0, 0, TAU); g.fill();
    g.restore();
  }
  // bright broken streaks
  for (let i = 0; i < 7; i++) {
    const yy = p.y - p.ry * 0.62 + r() * p.ry * 1.24;
    const xx = p.x - p.rx * 0.55 + r() * p.rx * 1.1;
    g.strokeStyle = rgba(p.cols[(r() * colCount) | 0], 0.5);
    g.lineWidth = 1.6 + r() * 1.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + 12 + r() * 34, yy + (r() - 0.5) * 3); g.stroke();
  }
  g.restore();
  blobPath(g, p.x, p.y, p.rx, p.ry, p.rot, mulberry32(Math.floor(p.ph * 1000) + 51), 14, 0.12);
  g.strokeStyle = 'rgba(130,230,240,.28)'; g.lineWidth = 2.2; g.stroke();
  g.restore();
}

function paintFloor2(g) {
  const r = mulberry32(2202);
  // ---------------- sea base ----------------
  g.fillStyle = '#04101c'; g.fillRect(-600, -600, 3400, 2600);
  g.fillStyle = linGrad(g, 0, -600, 0, 2000, [[0, '#051524'], [0.34, '#0a2535'], [0.68, '#0b3040'], [1, '#061a28']]);
  g.fillRect(-600, -600, 3400, 2600);
  g.fillStyle = radGrad(g, 240, 700, 20, 760, [[0, 'rgba(28,120,138,.24)'], [1, 'rgba(0,0,0,0)']]);
  g.fillRect(-600, -100, 1200, 1600);
  g.fillStyle = radGrad(g, 1900, 1450, 20, 760, [[0, 'rgba(150,35,100,.22)'], [1, 'rgba(0,0,0,0)']]);
  g.fillRect(1000, 500, 1800, 1500);

  // ---------------- top night harbor backdrop ----------------
  g.fillStyle = linGrad(g, 0, -600, 0, 58, [[0, '#030b16'], [0.42, '#07182a'], [0.76, '#102845'], [1, '#34294e']]);
  g.fillRect(-600, -600, 3400, 660);
  // low clouds
  for (let i = 0; i < 9; i++) {
    const cx = -500 + r() * 3200, cy = -320 + i * 36 + r() * 30;
    fillEll(g, cx, cy, 220 + r() * 360, 20 + r() * 26, i % 2 ? 'rgba(10,24,40,.55)' : 'rgba(22,38,64,.4)');
    fillEll(g, cx + 90, cy - 8, 180 + r() * 200, 10 + r() * 12, 'rgba(120,80,140,.1)');
  }
  // horizon glows
  g.fillStyle = radGrad(g, 1720, 58, 10, 560, [[0, 'rgba(255,77,141,.35)'], [0.4, 'rgba(160,50,130,.16)'], [1, 'rgba(0,0,0,0)']]);
  g.fillRect(1080, -400, 1400, 470);
  g.fillStyle = radGrad(g, 360, 58, 10, 500, [[0, 'rgba(255,179,71,.26)'], [0.4, 'rgba(180,100,50,.12)'], [1, 'rgba(0,0,0,0)']]);
  g.fillRect(-300, -400, 1340, 470);
  // far skyline
  for (let x = -600; x < 2800;) {
    const w = 30 + r() * 60, h = 18 + r() * 78;
    g.fillStyle = r() < 0.5 ? '#0c1c31' : '#0a182a';
    g.fillRect(x, 58 - h, w, h + 4);
    if (r() < 0.3) g.fillRect(x + w * 0.4, 58 - h - 16, 3, 16);
    x += w + 4 + r() * 16;
  }
  // near port silhouette: tanks, cranes, warehouses
  for (let x = -560; x < 2780;) {
    const kind = r();
    if (kind < 0.22) {
      // gantry crane silhouette
      const cw = 118 + r() * 40, base = 58, top = 58 - (110 + r() * 70);
      g.strokeStyle = '#07131f'; g.lineWidth = 6; g.lineCap = 'butt';
      g.beginPath(); g.moveTo(x + 12, base); g.lineTo(x + 30, top); g.lineTo(x + cw - 26, top); g.lineTo(x + cw - 8, base); g.stroke();
      g.lineWidth = 4; g.beginPath(); g.moveTo(x + 30, top); g.lineTo(x + cw - 26, base); g.stroke();
      g.beginPath(); g.moveTo(x + 30, top + 26); g.lineTo(x + cw + 40, top + 26); g.stroke();
      g.fillStyle = '#ff5d6c'; g.fillRect(x + 28, top - 4, 4, 4);
      g.fillStyle = 'rgba(255,179,71,.65)'; g.fillRect(x + cw * 0.52, top + 30, 5, 5);
      x += cw + 22 + r() * 30;
    } else if (kind < 0.36) {
      // storage tank
      const tw = 40 + r() * 24, th = 42 + r() * 28;
      fillRR(g, x, 58 - th, tw, th + 4, 10, '#0a192a', '#06111c', 4);
      fillRR(g, x + 3, 58 - th - 3, tw - 6, 8, 4, '#132b42');
      x += tw + 12 + r() * 18;
    } else {
      // warehouse block
      const w = 46 + r() * 90, h = 24 + r() * 48;
      g.fillStyle = ['#081726', '#0b1c2e', '#0a1928'][(r() * 3) | 0];
      g.fillRect(x, 58 - h, w, h + 4);
      fillPoly(g, [[x - 4, 58 - h], [x + w / 2, 58 - h - 12], [x + w + 4, 58 - h]], '#0d2134', '#06111c', 3);
      if (r() < 0.55) {
        for (let k = 0; k < 3; k++) {
          if (r() < 0.6) { g.fillStyle = r() < 0.5 ? 'rgba(255,179,71,.8)' : 'rgba(55,230,224,.65)'; g.fillRect(x + 7 + r() * (w - 16), 58 - h + 8 + r() * (h - 14), 5, 4); }
        }
      }
      x += w + 5 + r() * 20;
    }
  }
  // port lights dotted on horizon
  for (let i = 0; i < 46; i++) {
    const lx = -560 + r() * 3300, ly = 50 - r() * 40;
    g.fillStyle = ['rgba(255,179,71,.85)', 'rgba(55,230,224,.75)', 'rgba(255,77,141,.75)'][(r() * 3) | 0];
    g.fillRect(lx, ly, 2.5, 2.5);
  }
  g.fillStyle = linGrad(g, 0, -30, 0, 58, [[0, 'rgba(60,80,130,0)'], [1, 'rgba(70,90,140,.34)']]);
  g.fillRect(-600, -30, 3400, 90);

  // quay apron (y 58..150)
  g.fillStyle = linGrad(g, 0, 58, 0, 150, [[0, '#0d1c28'], [1, '#172d3a']]);
  g.fillRect(-600, 58, 3400, 94);
  // apron concrete seams + painted slot lines
  g.strokeStyle = 'rgba(3,8,14,.55)'; g.lineWidth = 3;
  for (let x = -560; x < 2800; x += 150) { g.beginPath(); g.moveTo(x, 60); g.lineTo(x, 150); g.stroke(); }
  strokeLine(g, -600, 132, 2800, 132, 'rgba(200,160,60,.3)', 4);
  strokeLine(g, -600, 140, 2800, 140, 'rgba(200,160,60,.16)', 2);
  for (let x = -540; x < 2800; x += 300) {
    g.save(); g.translate(x, 102); g.strokeStyle = 'rgba(226,206,140,.2)'; g.lineWidth = 4;
    g.strokeRect(-26, -12, 52, 24);
    label(g, 'SLOT ' + (1 + ((x + 540) / 300 | 0)), 0, 0, { size: 13, font: FONT_COND, fill: 'rgba(226,206,140,.3)' });
    g.restore();
  }

  // ---------------- pier main deck ----------------
  g.save();
  rrPath(g, 70, 150, 2060, 1190, 4); g.clip();
  g.fillStyle = '#223842'; g.fillRect(70, 150, 2060, 1190);
  const x0 = 70, y0 = 150, cw = 2060 / 8, ch = 1190 / 6;
  const slabPal = ['#2f4a55', '#2a424d', '#34505a', '#243b46', '#2e4952', '#28414b', '#304c56'];
  for (let j = 0; j < 6; j++) {
    for (let i = 0; i < 8; i++) {
      const px = x0 + i * cw, py = y0 + j * ch;
      const col = slabPal[(r() * slabPal.length) | 0];
      g.fillStyle = col; g.fillRect(px + 3, py + 3, cw - 6, ch - 6);
      // slab lighting
      g.fillStyle = linGrad(g, px, py, px + cw, py + ch, [[0, 'rgba(160,220,230,.09)'], [0.45, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.22)']]);
      g.fillRect(px + 3, py + 3, cw - 6, ch - 6);
      // wet diagonal sheen
      if ((i + j * 3) % 3 === 0) {
        fillPoly(g, [[px + cw * 0.15, py + 6], [px + cw * 0.42, py + 6], [px + cw * 0.16, py + ch - 6], [px - cw * 0.11 + 30, py + ch - 6]].map(p => [clamp(p[0], px + 5, px + cw - 5), p[1]]), 'rgba(160,225,235,.045)');
      }
      // slab pits
      speckle(g, r, px + 8, py + 8, cw - 16, ch - 16, 26, 'rgba(4,12,18,.25)', 'rgba(170,220,230,.06)', 2.4);
      // chip / hairline crack
      if (r() < 0.4) crackLine(g, px + 30 + r() * (cw - 70), py + 30 + r() * (ch - 70), 28 + r() * 44, r() * TAU, r, 'rgba(5,14,20,.55)', 1.8);
      g.strokeStyle = 'rgba(170,225,235,.055)'; g.lineWidth = 2; g.strokeRect(px + 6, py + 6, cw - 12, ch - 12);
    }
  }
  // expansion joints
  for (let i = 0; i <= 8; i++) {
    const x = x0 + i * cw;
    strokeLine(g, x, y0, x, y0 + 1190, '#0b1c25', 7);
    strokeLine(g, x + 4, y0, x + 4, y0 + 1190, 'rgba(140,195,205,.12)', 2);
  }
  for (let j = 0; j <= 6; j++) {
    const y = y0 + j * ch;
    strokeLine(g, x0, y, x0 + 2060, y, '#0b1c25', 7);
    strokeLine(g, x0, y + 4, x0 + 2060, y + 4, 'rgba(140,195,205,.12)', 2);
  }
  // joint bolts
  for (let i = 0; i <= 8; i++) {
    for (let j = 0; j <= 6; j++) {
      const bx = x0 + i * cw, by = y0 + j * ch;
      fillCirc(g, bx, by + 1, 6, 'rgba(0,0,0,.5)');
      fillCirc(g, bx, by, 4.6, '#142a33', '#3f606b', 1.6);
      fillCirc(g, bx - 1, by - 1, 1.5, 'rgba(170,220,230,.4)');
    }
  }
  // rust stains weeping from joints
  for (let i = 0; i < 20; i++) {
    const rx = 120 + r() * 1960, ry = 190 + r() * 1080;
    const len = 26 + r() * 70, wid = 8 + r() * 16;
    g.fillStyle = linGrad(g, rx, ry, rx, ry + len, [[0, 'rgba(170,86,38,.34)'], [0.5, 'rgba(130,62,30,.2)'], [1, 'rgba(120,55,25,0)']]);
    g.beginPath(); g.ellipse(rx, ry + len * 0.4, wid * 0.5, len * 0.6, (r() - 0.5) * 0.2, 0, TAU); g.fill();
  }
  // oil slicks (dark + iridescent rim)
  for (let i = 0; i < 8; i++) {
    const sx = 190 + r() * 1740, sy = 240 + r() * 980, sr = 26 + r() * 52;
    const rot = r() * 2;
    g.fillStyle = radGrad(g, sx, sy, 1, sr, [[0, 'rgba(3,8,14,.55)'], [0.72, 'rgba(4,10,16,.25)'], [1, 'rgba(4,10,16,0)']]);
    g.beginPath(); g.ellipse(sx, sy, sr, sr * 0.36, rot, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(110,120,220,.14)'; g.lineWidth = 2;
    g.beginPath(); g.ellipse(sx, sy, sr * 0.66, sr * 0.22, rot, 0.4, 2.4); g.stroke();
    g.strokeStyle = 'rgba(55,230,224,.12)';
    g.beginPath(); g.ellipse(sx, sy, sr * 0.5, sr * 0.16, rot, 3.4, 5.2); g.stroke();
  }
  // tyre marks
  g.save();
  g.strokeStyle = 'rgba(5,10,15,.4)'; g.lineCap = 'round';
  g.lineWidth = 16; g.beginPath(); g.moveTo(1620, 1180); g.quadraticCurveTo(1740, 1040, 1870, 1030); g.stroke();
  g.lineWidth = 14; g.beginPath(); g.moveTo(1670, 1210); g.quadraticCurveTo(1790, 1080, 1910, 1070); g.stroke();
  g.lineWidth = 12; g.beginPath(); g.moveTo(290, 420); g.quadraticCurveTo(440, 500, 560, 660); g.stroke();
  g.restore();

  // painted lane markings
  g.save();
  // lane dashes
  g.fillStyle = 'rgba(230,206,140,.22)';
  for (let x = 140; x < 2020; x += 82) { g.fillRect(x, 462, 40, 7); g.fillRect(x + 24, 1000, 40, 7); }
  for (let y = 205; y < 1280; y += 78) { if (y > 420 && y < 1040) continue; g.fillRect(1096, y, 7, 38); }
  // big lane numbers
  label(g, '01', 434, 372, { size: 152, font: FONT_COND, fill: 'rgba(226,208,160,.2)', rot: -0.03 });
  label(g, '02', 1772, 380, { size: 152, font: FONT_COND, fill: 'rgba(226,208,160,.2)', rot: 0.025 });
  label(g, '03', 434, 1160, { size: 152, font: FONT_COND, fill: 'rgba(226,208,160,.18)', rot: 0.02 });
  label(g, '04', 1760, 1172, { size: 152, font: FONT_COND, fill: 'rgba(226,208,160,.18)', rot: -0.02 });
  label(g, 'DERMAGA 02', 1090, 318, { size: 62, font: FONT_COND, fill: 'rgba(55,230,224,.16)', spacing: 6 });
  label(g, 'TANJUNG LINTAH', 1100, 1254, { size: 34, font: FONT_COND, fill: 'rgba(230,206,140,.18)', spacing: 8 });
  arrowMarks(g, 1082, 1160, -Math.PI / 2, 1, '#e6d29a', 0.17);
  // painted cargo box corners
  g.strokeStyle = 'rgba(230,206,140,.17)'; g.lineWidth = 6;
  for (const [bx, by] of [[210, 560], [1840, 700], [760, 1210]]) {
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      g.beginPath(); g.moveTo(bx + sx * 44, by + sy * 26); g.lineTo(bx + sx * 44, by + sy * 8); g.lineTo(bx + sx * 24, by + sy * 26); g.stroke();
    }
  }
  g.restore();

  // static neon light pools on wet concrete
  for (const [lx, ly, lr, col, a] of [[250, 440, 380, '#37e6e0', 0.13], [1870, 470, 420, '#ff4d8d', 0.13], [1550, 1140, 420, '#ffb347', 0.11], [430, 1180, 360, '#37e6e0', 0.1], [1100, 520, 380, '#5b7cff', 0.05]]) {
    g.fillStyle = radGrad(g, lx, ly, 10, lr, [[0, rgba(col, a)], [0.55, rgba(col, a * 0.35)], [1, rgba(col, 0)]]);
    g.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);
  }

  // puddles
  for (const p of PUDDLES2) drawPuddle2(g, p, r);
  // extra small wet stains
  for (let i = 0; i < 12; i++) {
    const sx = 200 + r() * 1720, sy = 260 + r() * 960, sr = 24 + r() * 36;
    fillEll(g, sx, sy, sr, sr * 0.24, 'rgba(6,22,32,.35)', null, 0, r() * 2);
  }

  // hazard stripe band around arena perimeter (inside 34px)
  g.save();
  g.beginPath(); g.rect(70, 150, 2060, 1190); g.rect(106, 186, 1988, 1118); g.clip('evenodd');
  g.fillStyle = '#16262d'; g.fillRect(70, 150, 2060, 1190);
  g.fillStyle = '#c1912d';
  for (let x = -1200; x < 2160; x += 58) {
    fillPoly(g, [[x, 150], [x + 27, 150], [x + 27 + 1190, 1340], [x + 1190, 1340]], '#bd8e2c');
  }
  // wet + wear overlays
  g.fillStyle = 'rgba(6,20,30,.24)'; g.fillRect(70, 150, 2060, 1190);
  speckle(g, r, 70, 150, 2060, 1190, 500, 'rgba(5,14,20,.35)', 'rgba(200,230,235,.08)', 3);
  g.restore();
  g.strokeStyle = '#0a1a22'; g.lineWidth = 8; g.strokeRect(106, 186, 1988, 1118);
  g.strokeStyle = 'rgba(170,225,235,.14)'; g.lineWidth = 2; g.strokeRect(110, 190, 1980, 1110);

  // wet gradient + edge shadow inside
  g.fillStyle = linGrad(g, 70, 150, 70, 1340, [[0, 'rgba(0,0,0,.22)'], [0.18, 'rgba(0,0,0,0)'], [0.72, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.3)']]);
  g.fillRect(70, 150, 2060, 1190);
  g.fillStyle = linGrad(g, 70, 150, 2130, 1340, [[0, 'rgba(55,230,224,.035)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(255,77,141,.03)']]);
  g.fillRect(70, 150, 2060, 1190);
  g.restore(); // end pier clip

  // ---------------- sea details outside pier ----------------
  g.save();
  g.beginPath(); g.rect(-600, -600, 3400, 2600); g.rect(70, 150, 2060, 1190); g.clip('evenodd');
  // water tone variation near pier
  g.fillStyle = linGrad(g, 0, 58, 0, 220, [[0, 'rgba(4,12,22,.4)'], [1, 'rgba(4,12,22,0)']]);
  g.fillRect(-600, 58, 3400, 170);
  // static wave strokes
  for (let i = 0; i < 310; i++) {
    const x = -580 + r() * 3360, y = 100 + r() * 1880;
    const len = 18 + r() * 70, col = r() < 0.55 ? 'rgba(74,160,184,.16)' : r() < 0.8 ? 'rgba(20,58,84,.4)' : 'rgba(160,230,240,.1)';
    g.strokeStyle = col; g.lineWidth = 1.6 + r() * 2.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + len * 0.5, y - 4 - r() * 5, x + len, y + (r() - 0.5) * 4); g.stroke();
  }
  // static neon reflections in bottom sea
  const reflBottom = [
    [360, '#ff4d8d', 110], [610, '#37e6e0', 130], [870, '#ffb347', 90], [1130, '#37e6e0', 120],
    [1390, '#ff4d8d', 150], [1640, '#37e6e0', 100], [1890, '#ffb347', 120], [2060, '#ff4d8d', 80],
  ];
  for (const [bx, col, bw] of reflBottom) {
    for (let k = 0; k < 9; k++) {
      const yy = 1358 + k * 24 + r() * 8;
      const w = bw * (0.45 + r() * 0.6) * (1 - k * 0.055);
      const ox = (r() - 0.5) * 44;
      g.fillStyle = rgba(col, 0.26 - k * 0.022);
      fillRR(g, bx + ox - w * 0.5, yy, w, 5 + r() * 3, 4, rgba(col, 0.26 - k * 0.022));
    }
  }
  // static reflections in left sea
  for (const [col, yc, hh] of [['#37e6e0', 430, 150], ['#ff4d8d', 760, 130], ['#ffb347', 1080, 150]]) {
    for (let k = 0; k < 8; k++) {
      const xx = -210 + k * 28 + r() * 10, w = 14 + r() * 16, h = hh * (0.4 + r() * 0.55);
      fillRR(g, xx, yc + (r() - 0.5) * 60, w, h, 9, rgba(col, 0.16 + r() * 0.08));
    }
  }
  // reflections right sea
  for (const [col, yc] of [['#37e6e0', 420], ['#ff4d8d', 690], ['#ffb347', 1010]]) {
    for (let k = 0; k < 5; k++) {
      fillRR(g, 2140 + k * 30 + r() * 12, yc + (r() - 0.5) * 70, 16 + r() * 16, 50 + r() * 60, 8, rgba(col, 0.15 + r() * 0.07));
    }
  }
  // pier drop shadows on water
  g.fillStyle = linGrad(g, 0, 1340, 0, 1425, [[0, 'rgba(2,8,14,.75)'], [1, 'rgba(2,8,14,0)']]);
  g.fillRect(70, 1340, 2060, 86);
  g.fillStyle = linGrad(g, 2130, 0, 2215, 0, [[0, 'rgba(2,8,14,.75)'], [1, 'rgba(2,8,14,0)']]);
  g.fillRect(2130, 150, 90, 1190);
  g.fillStyle = linGrad(g, 70, 0, -10, 0, [[0, 'rgba(2,8,14,.6)'], [1, 'rgba(2,8,14,0)']]);
  g.fillRect(-10, 150, 80, 1190);
  // foam / ripples along pier edge
  g.lineCap = 'round';
  for (let i = 0; i < 80; i++) {
    const edge = r();
    let fx, fy;
    if (edge < 0.5) { fx = 100 + r() * 1980; fy = 1348 + r() * 22; }
    else if (edge < 0.75) { fx = 78 + r() * 18; fy = 180 + r() * 1140; }
    else { fx = 2136 + r() * 18; fy = 180 + r() * 1140; }
    g.strokeStyle = `rgba(160,225,238,${(0.1 + r() * 0.2).toFixed(3)})`;
    g.lineWidth = 1.6 + r() * 2.4;
    g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx + 12 + r() * 34, fy + (r() - 0.5) * 6); g.stroke();
  }
  // buoys with ring ripples
  for (const [bx, by, col] of [[250, 1800, '#ffb347'], [1500, 1770, '#37e6e0'], [-230, 1230, '#ff4d8d'], [2450, 1450, '#ffb347']]) {
    g.strokeStyle = rgba(col, 0.2); g.lineWidth = 2;
    for (let k = 1; k <= 3; k++) { g.beginPath(); g.ellipse(bx, by, 16 * k, 5 * k, 0, 0, TAU); g.stroke(); }
    fillCirc(g, bx, by, 9, '#0c1c28', '#061018', 3);
    fillCirc(g, bx, by - 6, 5, rgba(col, 0.9));
    g.fillStyle = radGrad(g, bx, by - 6, 1, 38, [[0, rgba(col, 0.35)], [1, rgba(col, 0)]]);
    g.beginPath(); g.arc(bx, by - 6, 38, 0, TAU); g.fill();
  }
  g.restore();

  // pier boundary line
  g.strokeStyle = '#06131b'; g.lineWidth = 14; g.strokeRect(70, 150, 2060, 1190);
  g.strokeStyle = 'rgba(255,196,88,.5)'; g.lineWidth = 2.5; g.strokeRect(79, 159, 2042, 1172);
  g.strokeStyle = 'rgba(140,225,235,.16)'; g.lineWidth = 2; g.strokeRect(64, 144, 2072, 1202);

  // far dark vignette toward region edges
  g.fillStyle = radGrad(g, 1100, 700, 760, 1600, [[0, 'rgba(0,0,0,0)'], [0.68, 'rgba(2,8,14,.32)'], [1, 'rgba(2,8,14,.72)']]);
  g.fillRect(-600, -600, 3400, 2600);
}

function floorFx2(g, t) {
  g.save();
  // animated sea glints (outside the pier only)
  g.save();
  g.beginPath(); g.rect(-600, 80, 3400, 1920); g.rect(70, 150, 2060, 1190); g.clip('evenodd');
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < SEA_GLINTS.length; i++) {
    const s = SEA_GLINTS[i];
    const a = Math.max(0, Math.sin(t * s.sp + s.ph));
    const aa = a * a * 0.55;
    if (aa < 0.03) continue;
    const ox = Math.sin(t * s.sp * 0.6 + s.ph * 2) * s.amp;
    const oy = Math.cos(t * s.sp * 0.45 + s.ph) * 4;
    const x = s.x + ox, y = s.y + oy;
    g.fillStyle = rgba(s.col, aa);
    g.beginPath(); g.ellipse(x, y, s.len * 0.5, s.lw * 0.6, 0, 0, TAU); g.fill();
    g.fillStyle = rgba('#ffffff', aa * 0.35);
    g.beginPath(); g.ellipse(x - s.len * 0.12, y, s.len * 0.18, s.lw * 0.32, 0, 0, TAU); g.fill();
  }
  // moving bright wave bands in bottom sea
  for (let i = 0; i < 8; i++) {
    const yy = 1400 + i * 34;
    const xx = 120 + i * 250 + Math.sin(t * 0.35 + i * 1.3) * 60;
    const col = i % 2 ? '#37e6e0' : '#ffb347';
    g.fillStyle = rgba(col, 0.07 + 0.04 * Math.sin(t * 0.8 + i));
    fillRR(g, xx, yy, 260, 5, 3, rgba(col, 0.12));
  }
  g.restore();

  // puddle ripple rings on deck
  for (let i = 0; i < PUDDLES2.length; i++) {
    const p = PUDDLES2[i];
    for (let k = 0; k < 2; k++) {
      const age = ((t * 0.32 + p.ph * 0.17 + k * 0.5) % 1 + 1) % 1;
      const rad = 0.16 + age * 0.42;
      g.strokeStyle = rgba(p.cols[0], (1 - age) * 0.3);
      g.lineWidth = 2;
      g.beginPath(); g.ellipse(p.x + (k ? p.rx * 0.1 : -p.rx * 0.14), p.y + (k ? p.ry * 0.06 : 0), p.rx * rad * 0.5, p.ry * rad * 0.5, p.rot, 0, TAU); g.stroke();
    }
  }
  // tiny rain-drop rings scattered on wet deck
  for (let i = 0; i < 9; i++) {
    const age = ((t * 0.62 + i * 0.137) % 1 + 1) % 1;
    const sx = 150 + ((i * 587 + Math.floor(t * 0.62 + i * 0.137) * 331) % 1800);
    const sy = 230 + ((i * 379 + Math.floor(t * 0.62 + i * 0.137) * 173) % 1000);
    g.strokeStyle = `rgba(160,230,240,${((1 - age) * 0.26).toFixed(3)})`;
    g.lineWidth = 1.6;
    g.beginPath(); g.ellipse(sx, sy, 4 + age * 16, 1.6 + age * 5.5, 0, 0, TAU); g.stroke();
  }
  g.restore();
}

// ---------------------------------------------------------------------------
// FLOOR 3 — MENARA ANGGARAN ("Puncak Menara Anggaran, badai emas")
// ---------------------------------------------------------------------------
const CRACKS3_MAIN = [
  { pts: [[118, 1298], [190, 1256], [228, 1272], [292, 1218], [350, 1238], [404, 1192], [470, 1206]], w: 1 },
  { pts: [[2082, 1284], [2016, 1244], [1972, 1262], [1912, 1206], [1858, 1222], [1800, 1178], [1736, 1196]], w: 1 },
  { pts: [[2102, 720], [2044, 748], [2010, 712], [1952, 760], [1918, 738]], w: 0.9 },
  { pts: [[94, 868], [150, 842], [184, 884], [238, 848], [296, 872], [330, 840]], w: 0.9 },
  { pts: [[2088, 212], [2032, 238], [2002, 210], [1950, 252], [1902, 232]], w: 0.85 },
  { pts: [[108, 238], [160, 256], [192, 226], [244, 262], [296, 242]], w: 0.8 },
];
const CRACKS3_BRANCH = [
  [[292, 1218], [320, 1178], [352, 1164]], [[190, 1256], [176, 1210], [142, 1194]], [[404, 1192], [432, 1168]],
  [[1912, 1206], [1900, 1160], [1868, 1146]], [[1972, 1262], [2004, 1300]], [[1800, 1178], [1776, 1144]],
  [[2010, 712], [1980, 676], [1950, 668]], [[1952, 760], [1936, 794]],
  [[184, 884], [188, 928], [224, 948]], [[238, 848], [250, 806], [278, 790]], [[150, 842], [122, 812]],
  [[2002, 210], [1984, 176]], [[2032, 238], [2048, 272]], [[192, 226], [178, 192]], [[160, 256], [132, 280]],
];
const SPARKS3 = (() => {
  const r = mulberry32(3399);
  const arr = [];
  for (let i = 0; i < 24; i++) {
    let x, y, tries = 0;
    do { x = 130 + r() * 1940; y = 230 + r() * 1040; tries++; } while (x > 870 && x < 1330 && y > 300 && tries < 8);
    arr.push({ x, y, ph: r() * TAU, sp: 0.6 + r() * 0.9, sz: 0.7 + r() * 0.8 });
  }
  return arr;
})();

function cloudPuff(g, x, y, rx, ry, col, alpha, rot = 0) {
  g.save();
  g.translate(x, y); g.rotate(rot);
  g.fillStyle = radGrad(g, 0, 0, rx * 0.04, rx, [[0, rgba(col, alpha)], [0.55, rgba(col, alpha * 0.62)], [1, rgba(col, 0)]]);
  g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.fill();
  g.restore();
}
function parangStrip(g, x, y, w, h, horiz, scale = 1) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = 'rgba(13,9,22,.86)'; g.fillRect(x, y, w, h);
  const step = 34 * scale, lw = 5.5 * scale;
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (horiz) {
    let idx = 0;
    for (let k = x - step * 2; k < x + w + step * 2; k += step, idx++) {
      g.strokeStyle = idx % 2 === 0 ? 'rgba(226,174,74,.76)' : 'rgba(166,72,42,.66)';
      g.lineWidth = lw;
      g.beginPath(); g.moveTo(k, y + h - 8 * scale);
      g.bezierCurveTo(k + step * 0.55, y + h * 0.72, k + step * 0.2, y + h * 0.28, k + step, y + 8 * scale); g.stroke();
      g.strokeStyle = 'rgba(255,217,122,.24)'; g.lineWidth = Math.max(1, 1.4 * scale);
      g.beginPath(); g.moveTo(k + 4 * scale, y + h - 9 * scale);
      g.bezierCurveTo(k + step * 0.55 + 4 * scale, y + h * 0.72, k + step * 0.2 + 4 * scale, y + h * 0.28, k + step + 4 * scale, y + 9 * scale); g.stroke();
      fillCirc(g, k + step * 0.76, y + h * 0.3, 2.2 * scale, 'rgba(255,217,122,.75)');
    }
  } else {
    let idx = 0;
    for (let k = y - step * 2; k < y + h + step * 2; k += step, idx++) {
      g.strokeStyle = idx % 2 === 0 ? 'rgba(226,174,74,.74)' : 'rgba(166,72,42,.64)';
      g.lineWidth = lw;
      g.beginPath(); g.moveTo(x + w - 8 * scale, k);
      g.bezierCurveTo(x + w * 0.72, k + step * 0.55, x + w * 0.28, k + step * 0.2, x + 8 * scale, k + step); g.stroke();
      g.strokeStyle = 'rgba(255,217,122,.22)'; g.lineWidth = Math.max(1, 1.4 * scale);
      g.beginPath(); g.moveTo(x + w - 9 * scale, k + 4 * scale);
      g.bezierCurveTo(x + w * 0.72, k + step * 0.55 + 4 * scale, x + w * 0.28, k + step * 0.2 + 4 * scale, x + 9 * scale, k + step + 4 * scale); g.stroke();
      fillCirc(g, x + w * 0.3, k + step * 0.76, 2.2 * scale, 'rgba(255,217,122,.75)');
    }
  }
  g.restore();
}
function kawungOutline(g, cx, cy, r, color, lw = 3, rot = 0) {
  g.save();
  g.translate(cx, cy); g.rotate(rot);
  g.strokeStyle = color; g.lineWidth = lw; g.lineJoin = 'round';
  g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    const px = Math.cos(a) * r * 0.48, py = Math.sin(a) * r * 0.48;
    g.save(); g.translate(px, py); g.rotate(a + Math.PI / 2);
    g.beginPath(); g.ellipse(0, 0, r * 0.3, r * 0.44, 0, 0, TAU); g.stroke();
    g.beginPath(); g.ellipse(0, 0, r * 0.14, r * 0.25, 0, 0, TAU); g.stroke();
    g.restore();
  }
  g.beginPath(); g.arc(0, 0, r * 0.19, 0, TAU); g.stroke();
  g.beginPath(); g.arc(0, 0, r * 0.07, 0, TAU); g.stroke();
  g.restore();
}
function drawMedallion3(g, cx, cy, R, r) {
  g.save(); g.translate(cx, cy);
  fillCirc(g, 0, 6, R + 7, 'rgba(2,2,6,.55)');
  fillCirc(g, 0, 0, R, radGrad(g, -R * 0.22, -R * 0.25, R * 0.05, R, [[0, '#2c1d40'], [0.62, '#1a1229'], [1, '#0e0a16']]), '#07050b', 7);
  fillCirc(g, 0, 0, R - 9, null, '#d9a441', 5);
  fillCirc(g, 0, 0, R - 19, null, 'rgba(255,224,150,.36)', 2);
  // ray ring
  const n = 20;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.1;
    const aL = a - (TAU / n) * 0.33, aR = a + (TAU / n) * 0.33;
    const r0 = R * 0.67, r1 = R * 0.895;
    fillPoly(g, [
      [Math.cos(aL) * r0, Math.sin(aL) * r0], [Math.cos(a) * r1, Math.sin(a) * r1], [Math.cos(aR) * r0, Math.sin(aR) * r0],
    ], i % 2 === 0 ? 'rgba(230,177,72,.72)' : 'rgba(142,27,27,.78)', 'rgba(12,8,16,.7)', 2);
  }
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU + 0.05;
    fillCirc(g, Math.cos(a) * R * 0.79, Math.sin(a) * R * 0.79, R * 0.016, 'rgba(255,224,150,.8)');
  }
  fillCirc(g, 0, 0, R * 0.645, radGrad(g, 0, 0, 4, R * 0.645, [[0, '#28193c'], [1, '#150f22']]), '#0a0710', 6);
  fillCirc(g, 0, 0, R * 0.6, null, '#d9a441', 3);
  // small diamonds ring
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    const px = Math.cos(a) * R * 0.555, py = Math.sin(a) * R * 0.555;
    fillPoly(g, [[px, py - 8], [px + 8, py], [px, py + 8], [px - 8, py]], '#e2ae4a', '#3a220e', 1.6);
  }
  const petalGrad = linGrad(g, -R * 0.4, -R * 0.4, R * 0.4, R * 0.4, [[0, '#ffe08a'], [0.5, '#f6b93b'], [1, '#b97a1f']]);
  kawungMotif(g, 0, 0, R * 0.5, petalGrad, '#3a220e', '#a01f1f', '#ffd97a', 5, Math.PI / 4);
  // subtle scratches
  g.globalAlpha = 0.18;
  for (let i = 0; i < 9; i++) {
    const a = r() * TAU, rr = r() * R * 0.9;
    strokeLine(g, Math.cos(a) * rr, Math.sin(a) * rr, Math.cos(a) * rr + (r() - 0.5) * 50, Math.sin(a) * rr + (r() - 0.5) * 16, '#e8d8ff', 1.3);
  }
  g.restore();
}
function drawCrack3(g, pts, w, mode = 'base') {
  if (mode === 'base') {
    g.save();
    g.lineJoin = 'round'; g.lineCap = 'round';
    strokePath(g, pts, 'rgba(255,110,20,.18)', 17 * w);
    strokePath(g, pts, '#120909', 9.5 * w);
    strokePath(g, pts, 'rgba(255,125,30,.78)', 5 * w);
    strokePath(g, pts, '#ffb347', 2.8 * w);
    strokePath(g, pts, '#ffe9a8', 1.2 * w);
    g.restore();
  }
}

function paintFloor3(g) {
  const r = mulberry32(3303);
  // ---------------- storm abyss base ----------------
  g.fillStyle = '#080614'; g.fillRect(-600, -600, 3400, 2600);
  g.fillStyle = radGrad(g, 1100, 720, 120, 1850, [[0, '#251c48'], [0.42, '#181132'], [0.76, '#0d0a22'], [1, '#060512']]);
  g.fillRect(-600, -600, 3400, 2600);

  // top storm sky strip
  g.fillStyle = linGrad(g, 0, -600, 0, 98, [[0, '#05040f'], [0.36, '#110c28'], [0.68, '#221641'], [0.88, '#3a205e'], [1, '#2a1330']]);
  g.fillRect(-600, -600, 3400, 700);
  for (let i = 0; i < 10; i++) {
    const cx = -500 + r() * 3200, cy = -420 + i * 46 + r() * 24;
    cloudPuff(g, cx, cy, 260 + r() * 320, 46 + r() * 30, i % 2 ? '#1d1440' : '#2b1c58', 0.6, (r() - 0.5) * 0.15);
    cloudPuff(g, cx + 80, cy - 14, 180 + r() * 180, 22 + r() * 16, '#6a4b9c', 0.16, 0);
  }
  // burning horizon glows
  g.fillStyle = radGrad(g, 480, 86, 10, 460, [[0, 'rgba(255,122,40,.46)'], [0.45, 'rgba(190,62,70,.2)'], [1, 'rgba(0,0,0,0)']]);
  g.fillRect(0, -380, 1000, 490);
  g.fillStyle = radGrad(g, 1710, 92, 10, 470, [[0, 'rgba(255,100,50,.4)'], [0.45, 'rgba(160,50,90,.18)'], [1, 'rgba(0,0,0,0)']]);
  g.fillRect(1200, -380, 1040, 490);
  // far skyline, broken palace towers
  for (let x = -600; x < 2800;) {
    const w = 26 + r() * 54, h = 20 + r() * 92;
    g.fillStyle = r() < 0.5 ? '#1f1438' : '#180f2d';
    g.fillRect(x, 98 - h, w, h + 4);
    if (r() < 0.25) fillPoly(g, [[x, 98 - h], [x + w * 0.5, 98 - h - 22], [x + w, 98 - h]], '#1f1438');
    x += w + 3 + r() * 18;
  }
  // near skyline, burning city far below
  for (let x = -600; x < 2800;) {
    const w = 34 + r() * 66, h = 26 + r() * 74;
    g.fillStyle = ['#0f0a1e', '#130d25', '#0c0818'][(r() * 3) | 0];
    g.fillRect(x, 98 - h, w, h + 4);
    if (r() < 0.4) { fillPoly(g, [[x + 4, 98 - h], [x + w * 0.5, 98 - h - 14], [x + w - 4, 98 - h]], '#160f2b'); }
    for (let k = 0; k < 4; k++) {
      if (r() < 0.42) {
        g.fillStyle = r() < 0.7 ? 'rgba(255,150,54,.85)' : 'rgba(226,59,46,.85)';
        g.fillRect(x + 6 + r() * (w - 12), 98 - h + 8 + r() * (h - 12), 4, 4);
      }
    }
    x += w + 4 + r() * 20;
  }
  // rim light on skyline + horizon haze
  g.fillStyle = linGrad(g, 0, 30, 0, 98, [[0, 'rgba(255,130,60,0)'], [1, 'rgba(255,130,60,.26)']]);
  g.fillRect(-600, 30, 3400, 72);

  // rolling cloud sea outside terrace
  const cCols = ['#1a1238', '#221747', '#2b1d5a', '#352471', '#47338a'];
  for (let i = 0; i < 74; i++) {
    const cx = -580 + r() * 3360, cy = 86 + r() * 1900;
    if (cx > 10 && cx < 2200 && cy > 92 && cy < 1420) continue; // keep hidden area lean
    const rx = 140 + r() * 220, ry = rx * (0.26 + r() * 0.22);
    cloudPuff(g, cx, cy, rx, ry, cCols[(r() * cCols.length) | 0], 0.5 + r() * 0.34, (r() - 0.5) * 0.8);
  }
  // sweeping circulation strokes
  for (let i = 0; i < 26; i++) {
    const cx = -520 + r() * 3200, cy = 120 + r() * 1840;
    if (cx > 20 && cx < 2200 && cy > 100 && cy < 1410) continue;
    g.strokeStyle = i % 3 === 0 ? 'rgba(255,170,90,.1)' : 'rgba(150,118,245,.15)';
    g.lineWidth = 3 + r() * 4; g.lineCap = 'round';
    g.beginPath(); g.ellipse(cx, cy, 100 + r() * 160, 24 + r() * 40, (r() - 0.5) * 1.2, r() * TAU, r() * TAU + 1.4 + r() * 1.4); g.stroke();
  }
  // lightning glow wells inside the storm clouds
  for (const [gx, gy, gr, col] of [[-120, 560, 360, '#8a5cff'], [2540, 900, 420, '#b056ff'], [720, 1830, 420, '#ff6a4a'], [1900, 1820, 380, '#8a5cff'], [-200, 1420, 320, '#ff5a6a'], [2620, 260, 360, '#7d5cff']]) {
    g.fillStyle = radGrad(g, gx, gy, 8, gr, [[0, rgba(col, 0.42)], [0.4, rgba(col, 0.18)], [1, rgba(col, 0)]]);
    g.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
    for (let k = 0; k < 3; k++) {
      g.fillStyle = radGrad(g, gx + (r() - 0.5) * 120, gy + (r() - 0.5) * 80, 4, 90 + r() * 70, [[0, 'rgba(225,205,255,.4)'], [0.5, rgba(col, 0.16)], [1, rgba(col, 0)]]);
      g.beginPath(); g.arc(gx + (r() - 0.5) * 120, gy + (r() - 0.5) * 80, 150, 0, TAU); g.fill();
    }
  }
  // tiny embers / burning city lights in clouds bottom
  for (let i = 0; i < 90; i++) {
    const ex = -560 + r() * 3320, ey = 120 + r() * 1850;
    if (ex > 12 && ex < 2190 && ey > 94 && ey < 1398) continue;
    g.fillStyle = r() < 0.5 ? 'rgba(255,160,70,.5)' : 'rgba(255,90,60,.42)';
    g.fillRect(ex, ey, 2 + r() * 2, 2 + r() * 2);
  }

  // ---------------- rooftop terrace slab ----------------
  fillRR(g, 18, 96, 2164, 1298, 26, linGrad(g, 0, 96, 0, 1394, [[0, '#171122'], [0.5, '#0f0b19'], [1, '#08060f']]), '#030207', 8);
  fillRR(g, 28, 106, 2144, 1278, 20, null, 'rgba(205,154,62,.55)', 3);
  fillRR(g, 36, 114, 2128, 1262, 16, null, 'rgba(255,224,150,.16)', 1.6);
  // terrace joints / cracks
  for (let i = 0; i < 16; i++) {
    let x, y, ang;
    const side = i % 4;
    if (side === 0) { x = 30 + r() * 40; y = 160 + r() * 1160; ang = 0.2; }
    else if (side === 1) { x = 2135 + r() * 35; y = 160 + r() * 1160; ang = 2.9; }
    else if (side === 2) { x = 120 + r() * 1900; y = 1348 + r() * 36; ang = -1.4; }
    else { x = 160 + r() * 1860; y = 104 + r() * 30; ang = 1.4; }
    crackLine(g, x, y, 22 + r() * 36, ang + (r() - 0.5), r, 'rgba(2,2,6,.7)', 2);
  }
  // broken glass shards along terrace rim
  for (let i = 0; i < 26; i++) {
    const side = i % 4;
    let x, y;
    if (side === 0) { x = 28 + r() * 28; y = 150 + r() * 1140; }
    else if (side === 1) { x = 2144 + r() * 28; y = 150 + r() * 1140; }
    else if (side === 2) { x = 100 + r() * 1950; y = 1366 + r() * 22; }
    else { x = 100 + r() * 1950; y = 104 + r() * 22; }
    const s = 4 + r() * 7;
    fillPoly(g, [[x, y - s], [x + s * 0.7, y + s * 0.5], [x - s * 0.5, y + s]], 'rgba(190,205,255,.3)', 'rgba(230,235,255,.45)', 1);
  }
  // clouds lapping at rim, lit warm from the tower
  for (let i = 0; i < 20; i++) {
    const side = i % 4;
    let cx, cy;
    if (side === 0) { cx = 10 + r() * 42; cy = 130 + r() * 1220; }
    else if (side === 1) { cx = 2148 + r() * 42; cy = 130 + r() * 1220; }
    else if (side === 2) { cx = 70 + r() * 2060; cy = 1352 + r() * 46; }
    else { cx = 160 + r() * 1880; cy = 88 + r() * 36; }
    cloudPuff(g, cx, cy, 60 + r() * 70, 20 + r() * 22, i % 3 === 0 ? '#7b5350' : '#3c2d6e', 0.38, (r() - 0.5) * 0.8);
  }

  // ---------------- arena: obsidian marble ----------------
  g.save();
  rrPath(g, 70, 150, 2060, 1190, 8); g.clip();
  g.fillStyle = linGrad(g, 70, 150, 2050, 1340, [[0, '#1c1627'], [0.4, '#15111d'], [0.75, '#120f19'], [1, '#0e0c14']]);
  g.fillRect(70, 150, 2060, 1190);
  const sx0 = 70, sy0 = 150, cw = 2060 / 8, ch = 1190 / 6;
  const slabCols = ['#191421', '#15111c', '#1d1727', '#120f1a', '#1a1524', '#16121e', '#1e1829'];
  for (let j = 0; j < 6; j++) {
    for (let i = 0; i < 8; i++) {
      const px = sx0 + i * cw, py = sy0 + j * ch;
      g.fillStyle = slabCols[(r() * slabCols.length) | 0];
      g.fillRect(px + 2, py + 2, cw - 4, ch - 4);
      g.fillStyle = linGrad(g, px, py, px + cw, py + ch, [[0, 'rgba(190,170,255,.06)'], [0.42, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.26)']]);
      g.fillRect(px + 2, py + 2, cw - 4, ch - 4);
      // polished diagonal glints
      if ((i * 2 + j) % 3 === 0) {
        const a = 0.03 + r() * 0.03;
        g.fillStyle = `rgba(205,195,255,${a.toFixed(3)})`;
        g.beginPath();
        g.moveTo(px + cw * (0.1 + r() * 0.2), py + 4); g.lineTo(px + cw * 0.34, py + 4);
        g.lineTo(px + cw * 0.06, py + ch - 4); g.lineTo(px - cw * 0.1, py + ch - 4); g.closePath();
        g.save(); g.beginPath(); g.rect(px + 3, py + 3, cw - 6, ch - 6); g.clip(); g.fill(); g.restore();
      }
      speckle(g, r, px + 8, py + 8, cw - 16, ch - 16, 12, 'rgba(0,0,0,.18)', 'rgba(220,205,255,.045)', 2);
    }
  }
  for (let i = 0; i <= 8; i++) {
    const x = sx0 + i * cw;
    strokeLine(g, x, sy0, x, sy0 + 1190, '#07060c', 6);
    strokeLine(g, x + 3, sy0, x + 3, sy0 + 1190, 'rgba(190,160,240,.08)', 1.6);
  }
  for (let j = 0; j <= 6; j++) {
    const y = sy0 + j * ch;
    strokeLine(g, sx0, y, sx0 + 2060, y, '#07060c', 6);
    strokeLine(g, sx0, y + 3, sx0 + 2060, y + 3, 'rgba(190,160,240,.08)', 1.6);
  }
  // marble veins
  for (let i = 0; i < 42; i++) {
    let vx = 100 + r() * 1990, vy = 180 + r() * 1110;
    const pts = [[vx, vy]];
    const steps = 3 + ((r() * 3) | 0);
    for (let k = 0; k < steps; k++) { vx += (r() - 0.5) * 90; vy += (r() - 0.4) * 44; pts.push([vx, vy]); }
    strokePath(g, pts, r() < 0.6 ? 'rgba(198,165,120,.13)' : 'rgba(160,140,215,.12)', 1.3 + r() * 1.2);
  }

  // wide parang batik border strips
  parangStrip(g, 90, 166, 2020, 50, true, 1);
  parangStrip(g, 90, 1274, 2020, 50, true, 1);
  parangStrip(g, 90, 166, 50, 1158, false, 1);
  parangStrip(g, 2060, 166, 50, 1158, false, 1);
  // gold framing of border band
  g.strokeStyle = '#0a0710'; g.lineWidth = 8; g.strokeRect(88, 164, 2024, 1162);
  g.strokeStyle = '#d9a441'; g.lineWidth = 3; g.strokeRect(90, 166, 2020, 1158);
  g.strokeStyle = 'rgba(255,224,150,.35)'; g.lineWidth = 1.6; g.strokeRect(98, 174, 2004, 1142);
  g.strokeStyle = '#08060e'; g.lineWidth = 8; g.strokeRect(142, 218, 1916, 1054);
  g.strokeStyle = '#e2ae4a'; g.lineWidth = 2.6; g.strokeRect(142, 218, 1916, 1054);
  // corner fan ornaments between border and carpet
  for (const [ox, oy, sx, sy] of [[142, 218, 1, 1], [2058, 218, -1, 1], [142, 1272, 1, -1], [2058, 1272, -1, -1]]) {
    g.save(); g.translate(ox, oy); g.scale(sx, sy);
    g.strokeStyle = 'rgba(226,174,74,.62)'; g.lineWidth = 3;
    for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(0, 0, 26 + k * 18, 0.05, Math.PI / 2 - 0.05); g.stroke(); }
    fillCirc(g, 14, 14, 5, '#e2ae4a');
    g.restore();
  }

  // side parang panels
  parangStrip(g, 166, 276, 128, 920, false, 0.92);
  parangStrip(g, 1886, 276, 128, 920, false, 0.92);
  g.strokeStyle = 'rgba(226,174,74,.7)'; g.lineWidth = 2.4;
  g.strokeRect(166, 276, 128, 920); g.strokeRect(1886, 276, 128, 920);
  g.strokeStyle = 'rgba(10,7,16,.8)'; g.lineWidth = 5;
  g.strokeRect(162, 272, 136, 928); g.strokeRect(1882, 272, 136, 928);

  // kawung medallions flanking the carpet
  drawMedallion3(g, 610, 745, 172, mulberry32(301));
  drawMedallion3(g, 1590, 745, 172, mulberry32(302));

  // polished sheen bands
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = 'rgba(140,120,220,.035)';
  fillPoly(g, [[240, 150], [520, 150], [190, 1340], [-90 + 150, 1340]], 'rgba(140,120,220,.035)');
  fillPoly(g, [[760, 150], [860, 150], [430, 1340], [330, 1340]], 'rgba(140,120,220,.025)');
  fillPoly(g, [[1680, 150], [1980, 150], [2130, 600], [2130, 900]], 'rgba(255,190,90,.028)');
  g.restore();

  // ---------------- crimson carpet + dais ----------------
  const cX = 895, cW = 410, cY0 = 280, cY1 = 1400;
  g.save();
  g.beginPath(); g.rect(cX, cY0, cW, cY1 - cY0); g.clip();
  g.fillStyle = linGrad(g, cX, 0, cX + cW, 0, [[0, '#3b0d13'], [0.11, '#731a1c'], [0.5, '#5a1216'], [0.89, '#731a1c'], [1, '#3b0d13']]);
  g.fillRect(cX, cY0, cW, cY1 - cY0);
  // vertical tone
  g.fillStyle = linGrad(g, 0, cY0, 0, cY1, [[0, 'rgba(0,0,0,.28)'], [0.18, 'rgba(255,120,60,.06)'], [0.6, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.35)']]);
  g.fillRect(cX, cY0, cW, cY1 - cY0);
  // weave texture
  speckle(g, r, cX, cY0, cW, cY1 - cY0, 900, 'rgba(20,4,6,.2)', 'rgba(255,150,100,.06)', 2.2);
  // gold side borders
  const goldH = linGrad(g, 0, 250, 0, 1400, [[0, '#ffe08a'], [0.45, '#f6b93b'], [1, '#b97a1f']]);
  g.fillStyle = '#1b0d0d'; g.fillRect(cX, cY0, 26, cY1 - cY0); g.fillRect(cX + cW - 26, cY0, 26, cY1 - cY0);
  g.fillStyle = goldH; g.fillRect(cX + 4, cY0, 18, cY1 - cY0); g.fillRect(cX + cW - 22, cY0, 18, cY1 - cY0);
  g.fillStyle = 'rgba(60,32,8,.55)';
  for (let y = cY0 + 20; y < cY1; y += 42) {
    for (const bx of [cX + 13, cX + cW - 13]) {
      g.beginPath(); g.moveTo(bx, y - 7); g.lineTo(bx + 6, y); g.lineTo(bx, y + 7); g.lineTo(bx - 6, y); g.closePath(); g.fill();
    }
  }
  // inner gold pinstripes
  strokeLine(g, cX + 36, cY0, cX + 36, cY1, 'rgba(246,185,59,.75)', 3);
  strokeLine(g, cX + cW - 36, cY0, cX + cW - 36, cY1, 'rgba(246,185,59,.75)', 3);
  // large woven kawung outlines down the runner
  for (const ky of [500, 830, 1160]) kawungOutline(g, 1100, ky, 104, 'rgba(246,185,59,.3)', 3.5, 0);
  // center darker for readability
  g.fillStyle = linGrad(g, cX + 36, 0, cX + cW - 36, 0, [[0, 'rgba(0,0,0,.14)'], [0.5, 'rgba(8,2,4,.36)'], [1, 'rgba(0,0,0,.14)']]);
  g.fillRect(cX + 36, cY0, cW - 72, cY1 - cY0);
  // worn tracks near bottom
  g.save(); g.globalAlpha = 0.25;
  for (let i = 0; i < 12; i++) fillEll(g, cX + 90 + r() * 230, 700 + r() * 660, 20 + r() * 34, 5 + r() * 8, '#240a0d', null, 0, r() * 0.6);
  g.restore();
  g.restore();
  // carpet gold fringe at bottom
  for (let x = cX + 2, i = 0; x < cX + cW; x += 14, i++) {
    fillRR(g, x, cY1 - 2, 8, 16 + (i % 3) * 4, 3, i % 2 ? '#f6b93b' : '#ffd97a', '#5c3a0d', 1.5);
  }
  // carpet side ink edges
  strokeLine(g, cX, cY0, cX, cY1, '#180809', 5);
  strokeLine(g, cX + cW, cY0, cX + cW, cY1, '#180809', 5);

  // dais (three-tiered obsidian & gold)
  fillEll(g, 1100, 282, 438, 136, '#050409', '#020204', 7);
  fillEll(g, 1100, 268, 433, 132, radGrad(g, 1100, 245, 20, 440, [[0, '#2c1f3f'], [0.6, '#181222'], [1, '#0c0914']]), '#d9a441', 6);
  g.beginPath(); g.ellipse(1100, 268, 412, 118, 0, 0.18, Math.PI - 0.18); g.strokeStyle = 'rgba(255,236,180,.4)'; g.lineWidth = 3; g.stroke();
  fillEll(g, 1100, 276, 358, 113, '#050409', '#020204', 5);
  fillEll(g, 1100, 262, 353, 106, radGrad(g, 1100, 240, 16, 360, [[0, '#35264b'], [0.62, '#1a1426'], [1, '#0d0a15']]), '#e6b24d', 5);
  g.beginPath(); g.ellipse(1100, 262, 334, 94, 0, 0.16, Math.PI - 0.16); g.strokeStyle = 'rgba(255,236,180,.42)'; g.lineWidth = 2.6; g.stroke();
  fillEll(g, 1100, 278, 290, 93, '#050409', '#020204', 5);
  fillEll(g, 1100, 263, 284, 85, radGrad(g, 1100, 263, 8, 300, [[0, '#342549'], [0.6, '#191223'], [1, '#0c0914']]), '#ffd97a', 5);
  g.beginPath(); g.ellipse(1100, 263, 264, 73, 0, 0.12, Math.PI - 0.12); g.strokeStyle = 'rgba(255,240,190,.5)'; g.lineWidth = 2.4; g.stroke();
  // gold rays on top surface
  g.save(); g.translate(1100, 263);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    strokeLine(g, Math.cos(a) * 150, Math.sin(a) * 48, Math.cos(a) * 250, Math.sin(a) * 76, 'rgba(230,178,77,.3)', 2.4);
    fillCirc(g, Math.cos(a + 0.22) * 214, Math.sin(a + 0.22) * 63, 3.5, 'rgba(255,224,150,.6)');
  }
  g.restore();
  // crimson runner ellipse on dais
  fillEll(g, 1100, 272, 122, 36, '#65171a', '#e6b24d', 4);
  fillEll(g, 1100, 271, 95, 25, '#4a1015', 'rgba(255,224,150,.35)', 2);

  // molten gold cracks near edges
  for (const c of CRACKS3_MAIN) drawCrack3(g, c.pts, c.w, 'base');
  for (const b of CRACKS3_BRANCH) drawCrack3(g, b, 0.55, 'base');
  // warm glow bleed from cracks
  for (const [gx, gy, gr, a] of [[300, 1210, 250, 0.16], [1880, 1200, 250, 0.16], [1980, 720, 175, 0.12], [190, 860, 175, 0.12]]) {
    g.fillStyle = radGrad(g, gx, gy, 4, gr, [[0, `rgba(255,125,36,${a})`], [0.6, `rgba(255,100,30,${a * 0.35})`], [1, 'rgba(255,100,30,0)']]);
    g.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
  }

  // scattered gold coins + banknotes
  for (let i = 0; i < 110; i++) {
    let px = 112 + r() * 1976, py = 190 + r() * 1120;
    if (px > cX + 10 && px < cX + cW - 10 && r() < 0.72) { px = r() < 0.5 ? cX - 16 - r() * 90 : cX + cW + 16 + r() * 90; }
    if (Math.hypot(px - 610, py - 745) < 165 && r() < 0.6) px += 190;
    if (Math.hypot(px - 1590, py - 745) < 165 && r() < 0.6) px -= 190;
    const count = 1 + ((r() * 2.6) | 0);
    for (let k = 0; k < count; k++) {
      const cx = px + (r() - 0.5) * 13, cy = py - k * 3.2 + (r() - 0.5) * 5;
      fillEll(g, cx, cy + 2.2, 9.5, 4.4, 'rgba(0,0,0,.45)', null, 0, r() * 0.8);
      fillEll(g, cx, cy, 9.2, 4.2, '#d18d22', '#5a370b', 1.6, r() * 0.8);
      fillEll(g, cx - 0.6, cy - 0.9, 7.2, 3.1, '#f6b93b', null, 0, r() * 0.8);
      fillEll(g, cx - 1.8, cy - 1.6, 3.2, 1.2, '#ffe08a', null, 0, r() * 0.8);
    }
  }
  for (let i = 0; i < 26; i++) {
    let px = 140 + r() * 1920, py = 220 + r() * 1060;
    if (px > cX && px < cX + cW && r() < 0.6) px = r() < 0.5 ? cX - 30 - r() * 70 : cX + cW + 30 + r() * 70;
    g.save(); g.translate(px, py); g.rotate((r() - 0.5) * 2.4);
    g.scale(1 + r() * 0.35, 1);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(-12, -4, 26, 13);
    fillRR(g, -13, -7, 26, 13, 2, i % 3 === 0 ? '#d8cba2' : i % 3 === 1 ? '#b8c8a0' : '#e0cfa8', 'rgba(38,30,22,.75)', 1.7);
    g.fillStyle = 'rgba(120,85,25,.55)'; g.fillRect(-3.5, -3.5, 7, 6.5);
    g.restore();
  }

  // lighting overlays inside arena
  g.fillStyle = radGrad(g, 1100, 270, 30, 620, [[0, 'rgba(255,190,90,.18)'], [0.45, 'rgba(255,170,80,.06)'], [1, 'rgba(0,0,0,0)']]);
  g.fillRect(480, 150, 1240, 1200);
  g.fillStyle = radGrad(g, 1100, 720, 240, 1120, [[0, 'rgba(0,0,0,0)'], [0.72, 'rgba(0,0,0,.16)'], [1, 'rgba(0,0,0,.46)']]);
  g.fillRect(70, 150, 2060, 1190);
  g.fillStyle = linGrad(g, 70, 150, 70, 1340, [[0, 'rgba(0,0,0,.2)'], [0.16, 'rgba(0,0,0,0)'], [0.82, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.28)']]);
  g.fillRect(70, 150, 2060, 1190);
  g.restore(); // end arena clip

  // arena boundary
  g.strokeStyle = '#06040a'; g.lineWidth = 14; g.strokeRect(70, 150, 2060, 1190);
  g.strokeStyle = 'rgba(255,217,122,.6)'; g.lineWidth = 3; g.strokeRect(80, 160, 2040, 1170);
  g.strokeStyle = 'rgba(255,224,150,.16)'; g.lineWidth = 2; g.strokeRect(63, 143, 2074, 1204);

  // far storm-edge vignette
  g.fillStyle = radGrad(g, 1100, 700, 780, 1650, [[0, 'rgba(0,0,0,0)'], [0.68, 'rgba(3,2,9,.36)'], [1, 'rgba(3,2,9,.8)']]);
  g.fillRect(-600, -600, 3400, 2600);
}

function floorFx3(g, t) {
  g.save();
  // pulsing molten seams (layered translucent strokes — no shadowBlur for 60fps)
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.lineJoin = 'round'; g.lineCap = 'round';
  for (let i = 0; i < CRACKS3_MAIN.length; i++) {
    const c = CRACKS3_MAIN[i];
    const pulse = 0.45 + 0.35 * Math.sin(t * 2.1 + i * 1.37);
    strokePath(g, c.pts, `rgba(255,120,30,${(0.07 + pulse * 0.07).toFixed(3)})`, 15 * c.w);
    strokePath(g, c.pts, `rgba(255,150,45,${(0.12 + pulse * 0.12).toFixed(3)})`, 7 * c.w);
    strokePath(g, c.pts, `rgba(255,218,130,${(0.38 + pulse * 0.38).toFixed(3)})`, 2.2 * c.w);
  }
  // dais golden aura pulse
  const ap = 0.05 + 0.035 * Math.sin(t * 1.1);
  g.fillStyle = radGrad(g, 1100, 268, 30, 380, [[0, `rgba(255,195,95,${ap.toFixed(3)})`], [1, 'rgba(255,195,95,0)']]);
  g.fillRect(680, 80, 840, 480);
  g.restore();

  // coin / gold twinkles
  for (let i = 0; i < SPARKS3.length; i++) {
    const s = SPARKS3[i];
    const tw = Math.pow(Math.max(0, Math.sin(t * s.sp + s.ph)), 6);
    if (tw > 0.06) spark(g, s.x, s.y, (6 + s.sz * 7) * (0.6 + tw * 0.5), '#ffe7a0', tw * 0.9);
  }
  // occasional sweeping sheen across polished marble (very subtle)
  const sweep = ((t * 26) % 2800) - 400;
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = 'rgba(190,175,255,.028)';
  fillPoly(g, [[sweep, 150], [sweep + 110, 150], [sweep - 220, 1340], [sweep - 330, 1340]], 'rgba(190,175,255,.028)');
  g.restore();
  g.restore();
}

// ---------------------------------------------------------------------------
// Floor cache + drawFloor API
// ---------------------------------------------------------------------------
function buildFloorCache(stageId) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = Math.round(FLOOR_R.w * FLOOR_R.k);
  c.height = Math.round(FLOOR_R.h * FLOOR_R.k);
  const g = c.getContext('2d');
  if (!g) return null;
  g.scale(FLOOR_R.k, FLOOR_R.k);
  g.translate(-FLOOR_R.x, -FLOOR_R.y);
  g.lineJoin = 'round'; g.lineCap = 'round';
  if (stageId === 1) paintFloor1(g);
  else if (stageId === 2) paintFloor2(g);
  else paintFloor3(g);
  return c;
}
function getFloorCache(stageId) {
  if (floorCache[stageId] !== undefined) return floorCache[stageId];
  const c = buildFloorCache(stageId);
  floorCache[stageId] = c;
  return c;
}

export function drawFloor(ctx, stageId, time = 0) {
  if (!ctx) return;
  const sid = Number(stageId);
  const id = sid === 2 ? 2 : sid === 3 ? 3 : 1;
  const t = Number.isFinite(time) ? time : 0;
  const cache = getFloorCache(id);
  ctx.save();
  if (cache) {
    ctx.drawImage(cache, FLOOR_R.x, FLOOR_R.y, FLOOR_R.w, FLOOR_R.h);
  } else {
    // Non-DOM fallback (e.g. server-side mock context): paint directly.
    ctx.save();
    ctx.translate(FLOOR_R.x, FLOOR_R.y);
    ctx.scale(1 / FLOOR_R.k, 1 / FLOOR_R.k);
    ctx.translate(-FLOOR_R.x, -FLOOR_R.y);
    if (id === 1) paintFloor1(ctx); else if (id === 2) paintFloor2(ctx); else paintFloor3(ctx);
    ctx.restore();
  }
  if (id === 1) floorFx1(ctx, t);
  else if (id === 2) floorFx2(ctx, t);
  else floorFx3(ctx, t);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// PROP RENDER HELPERS
// ---------------------------------------------------------------------------
function drawSpokedWheel(g, cx, cy, r, rimColor, ink, spokes = 8) {
  fillCirc(g, cx, cy, r, '#1d1516', ink, 5);
  fillCirc(g, cx, cy, r * 0.84, '#2c2020', null);
  fillCirc(g, cx, cy, r * 0.82, null, rimColor, 4.5);
  g.strokeStyle = rimColor; g.lineWidth = 3.2; g.lineCap = 'round';
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * TAU + 0.22;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r * 0.14, cy + Math.sin(a) * r * 0.14);
    g.lineTo(cx + Math.cos(a) * r * 0.74, cy + Math.sin(a) * r * 0.74); g.stroke();
  }
  fillCirc(g, cx, cy, r * 0.18, rimColor, ink, 3.5);
  fillCirc(g, cx, cy, r * 0.06, ink);
  g.beginPath(); g.arc(cx, cy, r * 0.9, -2.35, -1.1);
  g.strokeStyle = 'rgba(255,238,206,.34)'; g.lineWidth = 3; g.lineCap = 'round'; g.stroke();
}
function drawFlameTongue(g, x, y, w, h, sway, col, alpha = 1) {
  g.save(); g.globalAlpha *= alpha; g.fillStyle = col;
  g.beginPath();
  g.moveTo(x - w / 2, y);
  g.bezierCurveTo(x - w * 0.64, y - h * 0.34, x - w * 0.2 + sway * 0.35, y - h * 0.62, x + sway, y - h);
  g.bezierCurveTo(x + w * 0.34 + sway * 0.3, y - h * 0.58, x + w * 0.66, y - h * 0.3, x + w / 2, y);
  g.closePath(); g.fill();
  g.restore();
}
function drawWoodCrate(g, cx, baseY, w, h, rot, pal, text, r, ink = '#20130e') {
  g.save();
  g.translate(cx, baseY); g.rotate(rot || 0);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(-w / 2 + 3, -h + 4, w, h);
  fillRR(g, -w / 2, -h, w, h, 5, linGrad(g, 0, -h, 0, 0, [[0, pal[1]], [0.5, pal[0]], [1, pal[2]]]), ink, 4.5);
  // frame planks
  g.fillStyle = pal[1];
  g.fillRect(-w / 2 + 4, -h + 4, w - 8, 9); g.fillRect(-w / 2 + 4, -9, w - 8, 8);
  g.fillRect(-w / 2 + 4, -h + 4, 9, h - 8); g.fillRect(w / 2 - 13, -h + 4, 9, h - 8);
  g.strokeStyle = 'rgba(35,20,12,.45)'; g.lineWidth = 2.5;
  g.strokeRect(-w / 2 + 4, -h + 4, w - 8, 9); g.strokeRect(-w / 2 + 4, -9, w - 8, 8);
  // inner slats
  for (let i = 1; i < 3; i++) {
    const sy = -h + 14 + i * ((h - 24) / 3);
    strokeLine(g, -w / 2 + 14, sy, w / 2 - 14, sy, 'rgba(30,17,10,.32)', 2.5);
  }
  // diagonal brace
  g.save(); g.beginPath(); g.rect(-w / 2 + 12, -h + 13, w - 24, h - 24); g.clip();
  fillPoly(g, [[-w / 2, 0], [-w / 2 + 14, 0], [w / 2, -h + 14], [w / 2 - 14, -h]], rgba(pal[1], 0.65), 'rgba(30,17,10,.3)', 2);
  g.restore();
  // nails
  for (const [nx, ny] of [[-w / 2 + 9, -h + 9], [w / 2 - 9, -h + 9], [-w / 2 + 9, -6], [w / 2 - 9, -6]]) fillCirc(g, nx, ny, 2.1, '#3a2a20');
  // label
  if (text) {
    g.save();
    g.translate(0, -h * 0.5);
    fillRR(g, -w * 0.34, -h * 0.17, w * 0.68, h * 0.3, 3, 'rgba(232,214,178,.55)', 'rgba(50,28,18,.45)', 1.8);
    label(g, text, 0, 0, { size: Math.min(h * 0.26, (w * 1.7) / Math.max(3, text.length)), fill: 'rgba(48,26,16,.82)', font: FONT_DISPLAY });
    g.restore();
  }
  // corner wear
  g.fillStyle = 'rgba(255,225,180,.13)'; g.fillRect(-w / 2 + 6, -h + 6, w - 12, 3);
  g.restore();
}

// ---------------------------------------------------------------------------
// STAGE 1 PROP RENDERERS — PASAR REBUTAN
// ---------------------------------------------------------------------------
function drawStall(g, p, r) {
  const INK = '#1c100e';
  const v = (p.variant || 0) % 4;
  const texts = ['SEMBAKO', 'WARUNG', 'PASAR', 'LARIS!'];
  const torn = v === 1 || v === 2 || (p.seed || 1) % 4 === 2;
  shadowBlob(g, 0, 168, 25, 0.55);
  // base step + back posts
  fillRR(g, -142, -8, 284, 16, 5, '#3a2218', INK, 4.5);
  for (const px of [-140, 140]) {
    fillRR(g, px - 9, -232, 18, 232, 5, linGrad(g, px - 9, 0, px + 9, 0, [[0, '#3a2118'], [0.5, '#7b4a2a'], [1, '#3a2118']]), INK, 4.5);
    fillRR(g, px - 14, -14, 28, 14, 4, '#2a1711', INK, 4);
  }
  // back shelf + hanging snack packets
  fillRR(g, -126, -212, 252, 12, 4, '#5a3420', INK, 4);
  for (let i = 0; i < 7; i++) {
    const hx = -106 + i * 34 + (r() - 0.5) * 6, len = 26 + r() * 16;
    strokeLine(g, hx, -204, hx + (r() - 0.5) * 4, -204 + len, '#c9b086', 2.5);
    fillPoly(g, [[hx, -204 + len - 4], [hx - 10, -204 + len + 28], [hx + 10, -204 + len + 30]], ['#d9a23c', '#c2412f', '#3b8a86', '#e0c47a'][i % 4], INK, 3);
  }
  // striped awning
  const topY = -318, frontY = -226, topHalf = 122, frontHalf = 178;
  // underside shadow
  fillPoly(g, [[-frontHalf + 8, frontY + 2], [frontHalf - 8, frontY + 2], [frontHalf - 22, frontY + 30], [-frontHalf + 22, frontY + 30]], 'rgba(20,10,10,.5)');
  g.save();
  g.beginPath();
  g.moveTo(-topHalf, topY);
  g.lineTo(topHalf, topY);
  g.lineTo(frontHalf, frontY);
  const nx = 10;
  for (let i = 0; i < nx; i++) {
    const x1 = frontHalf - ((i + 1) / nx) * frontHalf * 2;
    const xm = frontHalf - ((i + 0.5) / nx) * frontHalf * 2;
    g.quadraticCurveTo(xm, frontY + 17 + (torn && (i === 2 || i === 6 || i === 8) ? 26 : 0), x1, frontY);
  }
  g.closePath();
  g.save(); g.clip();
  const stripes = 9;
  for (let i = 0; i < stripes; i++) {
    const f0 = i / stripes, f1 = (i + 1) / stripes;
    fillPoly(g, [
      [-topHalf + f0 * topHalf * 2, topY], [-topHalf + f1 * topHalf * 2, topY],
      [-frontHalf + f1 * frontHalf * 2, frontY + 26], [-frontHalf + f0 * frontHalf * 2, frontY + 26],
    ], i % 2 === 0 ? '#c8322b' : '#f0dfc0', null, 0);
  }
  g.fillStyle = linGrad(g, 0, topY, 0, frontY + 20, [[0, 'rgba(255,220,160,.26)'], [0.45, 'rgba(0,0,0,0)'], [1, 'rgba(40,16,12,.36)']]);
  g.fillRect(-190, topY, 380, 126);
  for (let i = 0; i < 6; i++) {
    const fx = -130 + i * 52;
    strokeLine(g, fx * 0.72, topY + 6, fx, frontY + 14, 'rgba(20,10,10,.18)', 3);
  }
  // sun-fade patch
  fillEll(g, -80, topY + 34, 40, 20, 'rgba(255,225,170,.16)', null, 0, -0.2);
  g.restore();
  g.strokeStyle = INK; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke();
  g.restore();
  // top ridge sign
  fillRR(g, -84, topY - 26, 168, 38, 7, '#a72b25', INK, 5);
  fillRR(g, -76, topY - 21, 152, 28, 4, null, 'rgba(243,227,195,.5)', 2);
  label(g, ['WARUNG', 'SEMBAKO', 'WARUNG', 'WARUNG'][v], 0, topY - 7, { size: 21, fill: '#f6e7c8', stroke: INK, lw: 4, font: FONT_DISPLAY });
  fillCirc(g, -topHalf, topY, 6, '#e2b25a', INK, 3);
  fillCirc(g, topHalf, topY, 6, '#e2b25a', INK, 3);
  // torn strips
  if (torn) {
    fillPoly(g, [[104, frontY + 8], [128, frontY + 10], [123, frontY + 50], [112, frontY + 40], [104, frontY + 58]], '#c8322b', INK, 3.5);
    fillPoly(g, [[-152, frontY + 8], [-132, frontY + 9], [-138, frontY + 38], [-149, frontY + 30]], '#efe0c2', INK, 3.5);
  }
  // counter top + body
  fillRR(g, -152, -106, 304, 20, 7, linGrad(g, 0, -106, 0, -86, [[0, '#d09a5e'], [0.4, '#9c653a'], [1, '#6d4225']]), INK, 5);
  fillRR(g, -146, -92, 292, 88, 8, linGrad(g, -146, -92, 146, -4, [[0, '#7c4a2a'], [0.5, '#5b3320'], [1, '#3e2117']]), INK, 5);
  for (let i = 1; i < 5; i++) strokeLine(g, -142 + i * 58, -86, -142 + i * 58, -10, 'rgba(22,12,9,.35)', 3);
  // cloth banner
  fillRR(g, -112, -82, 224, 56, 8, '#e7d3ac', INK, 4.5);
  fillRR(g, -106, -77, 212, 46, 5, null, '#b3342b', 5);
  label(g, texts[v], 0, -52, { size: v === 1 ? 31 : 30, fill: '#7e241f', font: FONT_DISPLAY });
  if (v === 2 || v === 3) {
    fillCirc(g, 126, -54, 9, '#f0dfc0', INK, 3);
    strokeLine(g, 126, -63, 120, -80, '#c9b086', 2.5);
  }
  // goods: pot, jars, fruit, bottles
  fillRR(g, 26, -128, 44, 24, 6, '#3a3330', INK, 4);
  fillEll(g, 48, -128, 22, 6, '#6e645e', INK, 3.5);
  fillEll(g, 48, -130, 16, 4, '#c7893a');
  fillRR(g, -136, -136, 26, 32, 5, '#b9d2c2', INK, 3.5);
  fillRR(g, -132, -130, 18, 9, 2, '#8e3a2a');
  fillRR(g, -108, -128, 20, 24, 5, '#d9b06c', INK, 3.5);
  for (let i = 0; i < 6; i++) fillCirc(g, -80 + (i % 3) * 15 + (i > 2 ? 7 : 0), -112 - ((i / 3) | 0) * 13, 8, i % 2 ? '#e8902e' : '#d8b23a', INK, 3);
  for (let i = 0; i < 3; i++) {
    const bx = 86 + i * 14;
    fillRR(g, bx, -138 - i * 2, 10, 34 + i * 2, 3, i % 2 ? '#2f6e57' : '#7c3d24', INK, 3);
    fillRR(g, bx + 2.5, -146 - i * 2, 5, 10, 2, i % 2 ? '#2f6e57' : '#7c3d24', INK, 2.5);
  }
  // hanging lantern (glow added in fx)
  strokeLine(g, -164, -220, -164, -196, '#2a1914', 2.5);
  fillEll(g, -164, -180, 13, 16, '#d8442f', INK, 3.5);
  fillRR(g, -171, -199, 14, 6, 2, '#e2b25a', INK, 2.5);
  fillRR(g, -171, -166, 14, 6, 2, '#e2b25a', INK, 2.5);
  // patch + nails
  fillRR(g, 110, -30, 22, 16, 3, 'rgba(30,18,12,.35)', INK, 2.5);
  for (const [nx, ny] of [[-140, -88], [140, -88], [-140, -10], [140, -10]]) fillCirc(g, nx, ny, 3, '#c2a16b');
}
function fxStall(g, p, t) {
  const ph = (p.seed || 1) * 1.7 + p.x * 0.013;
  const fl = 0.82 + 0.18 * Math.sin(t * 6.2 + ph) * Math.sin(t * 2.3 + ph * 0.7);
  g.save();
  g.globalCompositeOperation = 'lighter';
  glowDot(g, -164, -180, 74, '#ffb347', 0.42 * fl);
  fillEll(g, -164, -180, 6, 9, `rgba(255,236,170,${(0.55 * fl).toFixed(3)})`);
  glowDot(g, 0, -128, 120, '#ffb04a', 0.07 * fl);
  g.restore();
  // steam from pot
  g.save();
  g.strokeStyle = 'rgba(243,227,195,.3)'; g.lineWidth = 4; g.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const k = ((t * 0.35 + i * 0.33 + (p.seed || 1) * 0.13) % 1 + 1) % 1;
    const sx = 36 + i * 12, sy = -138 - k * 66;
    g.globalAlpha = (1 - k) * 0.42;
    g.beginPath(); g.moveTo(sx, sy + 22);
    g.bezierCurveTo(sx - 10, sy + 12, sx + 12 + Math.sin(t * 1.6 + i) * 6, sy + 4, sx - 2, sy - 6); g.stroke();
  }
  g.restore();
}

function drawBanner(g, p, r) {
  const INK = '#1c100e';
  const v = (p.variant || 0) % 3;
  shadowBlob(g, 0, 86, 14, 0.45);
  for (const px of [-74, 74]) {
    fillRR(g, px - 5, -252, 10, 252, 3, linGrad(g, px - 5, 0, px + 5, 0, [[0, '#4a2a1b'], [0.5, '#8a5631'], [1, '#3a2016']]), INK, 4);
    fillCirc(g, px, -256, 7, '#c99a4a', INK, 3);
    fillRR(g, px - 14, -8, 28, 12, 4, '#2e1b14', INK, 3.5);
  }
  strokeLine(g, -74, -246, 74, -246, '#3a2318', 3.5);
  const x0 = -68, x1 = 68, yT = -238, yB = -112;
  // cloth shadow
  g.save(); g.translate(4, 5);
  fillPoly(g, [[x0, yT + 4], [x1, yT + 4], [x1, yB], [x0, yB]], 'rgba(0,0,0,.3)');
  g.restore();
  const clothPath = () => {
    g.beginPath(); g.moveTo(x0, yT + 4); g.lineTo(x1, yT + 4); g.lineTo(x1, yB);
    for (let i = 0; i < 5; i++) {
      const xm = x1 - ((i + 0.5) / 5) * (x1 - x0), xc = x1 - ((i + 1) / 5) * (x1 - x0);
      g.quadraticCurveTo(xm, yB + (i % 2 ? 16 : 6), xc, yB + (i === 2 ? 8 : 0));
    }
    g.closePath();
  };
  clothPath();
  g.fillStyle = linGrad(g, 0, yT, 0, yB, [[0, '#eddab4'], [1, '#cfb489']]); g.fill();
  g.save(); g.clip();
  // header/footer stripes
  g.fillStyle = '#b3352c'; g.fillRect(x0, yT + 4, x1 - x0, 14);
  for (let i = 0; i < 12; i++) strokeLine(g, x0 + 8 + i * 11, yT + 5, x0 + 8 + i * 11, yT + 17, 'rgba(243,227,195,.4)', 2);
  g.fillStyle = '#b3352c'; g.fillRect(x0, yT + 22, x1 - x0, 3.5);
  // folds
  for (let i = 0; i < 4; i++) strokeLine(g, x0 + 22 + i * 28, yT + 4, x0 + 16 + i * 28, yB + 12, 'rgba(60,35,22,.18)', 3);
  // text
  if (v === 0) {
    label(g, 'HARGA', 0, -194, { size: 27, fill: '#3f2018', font: FONT_DISPLAY });
    label(g, 'NAIK LAGI', 0, -160, { size: 21, fill: '#8e241e', font: FONT_DISPLAY });
  } else if (v === 1) {
    label(g, 'SEMBAKO', 0, -198, { size: 25, fill: '#3f2018', font: FONT_DISPLAY });
    label(g, 'LANGKA!', 0, -163, { size: 25, fill: '#8e241e', font: FONT_DISPLAY });
  } else {
    label(g, 'STOK', 0, -198, { size: 25, fill: '#3f2018', font: FONT_DISPLAY });
    label(g, 'HABIS', 0, -163, { size: 27, fill: '#8e241e', font: FONT_DISPLAY });
  }
  // red stamp ring + slash
  g.strokeStyle = 'rgba(178,48,38,.82)'; g.lineWidth = 5.5; g.lineCap = 'round';
  g.beginPath(); g.arc(0, -173, 57, 0, TAU); g.stroke();
  g.beginPath(); g.moveTo(-40, -215); g.lineTo(40, -132); g.stroke();
  speckle(g, r, x0, yT, x1 - x0, yB - yT, 80, 'rgba(55,35,22,.17)', 'rgba(255,245,220,.12)', 2.4);
  g.restore();
  clothPath(); g.strokeStyle = INK; g.lineWidth = 4.5; g.lineJoin = 'round'; g.stroke();
  for (const px of [-63, 63]) for (const py of [yT + 10, yB - 8]) fillCirc(g, px, py, 3.4, '#d8b067', INK, 1.6);
  // rolled spare cloth on left pole
  fillRR(g, -90, -246, 19, 42, 7, v === 0 ? '#7c2a22' : '#e7d3ac', INK, 3.5);
  strokeLine(g, -88, -232, -73, -232, 'rgba(30,18,12,.45)', 2.5);
  strokeLine(g, -88, -218, -73, -218, 'rgba(30,18,12,.45)', 2.5);
  fillEll(g, -74, -4, 20, 9, '#8b7650', INK, 3.2);
  fillEll(g, 74, -4, 20, 9, '#8b7650', INK, 3.2);
}
function fxBanner(g, p, t) {
  const ph = (p.seed || 1) * 1.4 + p.x * 0.01;
  for (const [sx, dir, col] of [[-64, 1, '#c8322b'], [60, -1, '#f0dfc0']]) {
    const sw = Math.sin(t * 2.2 + ph + sx) * 9;
    g.beginPath();
    g.moveTo(sx - 4, -232);
    g.quadraticCurveTo(sx - 4 + sw * 0.6, -205, sx + sw * 1.3 + dir * 5, -172 + Math.cos(t * 1.7 + ph) * 4);
    g.quadraticCurveTo(sx + sw * 0.4 + 10 * dir, -196, sx + 6, -230);
    g.closePath();
    g.fillStyle = col; g.fill(); g.strokeStyle = '#1c100e'; g.lineWidth = 3; g.stroke();
  }
  g.save(); g.globalAlpha = 0.16 + 0.08 * Math.sin(t * 1.3 + ph);
  fillPoly(g, [[-50, -224], [-16, -224], [-28, -128], [-58, -134]], '#fff3d8');
  g.restore();
}

function drawGerobak(g, p, r) {
  const INK = '#1c100e';
  const v = (p.variant || 0) % 3;
  const bodyCols = [['#c13d2e', '#7f231d'], ['#1b6a72', '#0f434c'], ['#b26625', '#703c17']][v];
  shadowBlob(g, 0, 124, 20, 0.55);
  // wheels
  drawSpokedWheel(g, -72, -36, 36, '#d0a255', INK, 8);
  drawSpokedWheel(g, 66, -36, 34, '#d0a255', INK, 8);
  // body
  fillRR(g, -118, -148, 234, 98, 13, linGrad(g, 0, -148, 0, -50, [[0, bodyCols[0]], [0.6, bodyCols[1]], [1, '#2a1414']]), INK, 5);
  fillRR(g, -88, -132, 158, 62, 7, '#ecd8b2', INK, 4);
  fillRR(g, -82, -126, 146, 50, 4, null, bodyCols[0], 4);
  const names = ['BAKSO', 'NASI GORENG', 'SATE AYAM'];
  label(g, names[v], -9, -101, { size: v === 1 ? 22 : 30, fill: bodyCols[1], font: FONT_DISPLAY });
  fillRR(g, -126, -154, 250, 15, 6, linGrad(g, 0, -154, 0, -139, [[0, '#d9a765'], [1, '#7a4a2a']]), INK, 4.5);
  // glass display case
  fillRR(g, -102, -216, 198, 62, 6, 'rgba(210,236,230,.82)', INK, 4.5);
  g.save(); rrPath(g, -100, -214, 194, 58, 5); g.clip();
  // food trays inside
  fillRR(g, -92, -178, 56, 18, 4, '#8c5a33', INK, 2.5);
  for (let i = 0; i < 4; i++) fillCirc(g, -84 + i * 13, -176, 6, i % 2 ? '#f0cf86' : '#d9944c', INK, 2);
  fillRR(g, -28, -180, 44, 20, 4, '#5c3b2c', INK, 2.5);
  for (let i = 0; i < 3; i++) strokeLine(g, -22 + i * 12, -182, -16 + i * 12, -162, '#e9d09c', 3.5);
  fillRR(g, 26, -176, 50, 18, 4, '#6a8a74', INK, 2.5);
  for (let i = 0; i < 3; i++) fillCirc(g, 38 + i * 14, -176, 6, '#e8d9a3', INK, 2);
  // glass reflections
  fillPoly(g, [[-92, -214], [-66, -214], [-92, -160], [-108, -160]], 'rgba(255,255,255,.28)');
  fillPoly(g, [[20, -214], [32, -214], [8, -156], [-4, -156]], 'rgba(255,255,255,.18)');
  g.restore();
  // mullions
  for (const mx of [-36, 30]) strokeLine(g, mx, -214, mx, -154, INK, 5);
  // canopy roof
  fillPoly(g, [[-126, -222], [118, -222], [136, -242], [-140, -242]], linGrad(g, 0, -242, 0, -222, [[0, bodyCols[0]], [1, bodyCols[1]]]), INK, 4.5);
  fillRR(g, -128, -226, 248, 12, 4, '#e9d6b2', INK, 4);
  for (let i = 0; i < 8; i++) strokeLine(g, -112 + i * 30, -224, -112 + i * 30, -214, bodyCols[0], 5);
  // scalloped valance
  for (let i = 0; i < 8; i++) fillCirc(g, -113 + i * 30, -214, 8, i % 2 ? '#e9d6b2' : bodyCols[0], INK, 2.5);
  // chimney
  fillRR(g, 70, -274, 17, 44, 4, linGrad(g, 70, 0, 87, 0, [[0, '#393130'], [0.5, '#82736a'], [1, '#2a2324']]), INK, 4);
  fillRR(g, 65, -279, 27, 9, 3, '#5c4b46', INK, 3.2);
  // push handles
  strokeLine(g, 114, -142, 142, -142, INK, 6); strokeLine(g, 116, -124, 142, -124, INK, 5);
  strokeLine(g, 114, -142, 142, -142, '#a46a3d', 3); strokeLine(g, 116, -124, 142, -124, '#a46a3d', 2.5);
  fillRR(g, 138, -148, 9, 32, 4, '#3e2419', INK, 3.5);
  // lantern + little sign
  strokeLine(g, -114, -222, -114, -200, '#2a1914', 2.5);
  fillEll(g, -114, -188, 11, 14, '#e0a53e', INK, 3.5);
  fillRR(g, -120, -205, 12, 5, 2, '#7a3a22', INK, 2.5);
  fillRR(g, -120, -176, 12, 5, 2, '#7a3a22', INK, 2.5);
  // hubcaps + ground grime
  fillEll(g, 0, -2, 98, 10, 'rgba(0,0,0,.22)');
}
function fxGerobak(g, p, t) {
  const ph = (p.seed || 1) * 1.3 + p.x * 0.011;
  g.save();
  g.globalCompositeOperation = 'lighter';
  glowDot(g, -114, -188, 56, '#ffbf55', 0.4 * (0.82 + 0.18 * Math.sin(t * 6.5 + ph)));
  g.restore();
  // steam from chimney
  g.save();
  for (let i = 0; i < 4; i++) {
    const k = ((t * 0.42 + i * 0.25 + (p.seed || 1) * 0.17) % 1 + 1) % 1;
    const sx = 79 + Math.sin(t * 1.2 + i * 2 + ph) * 12 + k * 16, sy = -284 - k * 56;
    g.globalAlpha = (1 - k) * 0.34;
    fillCirc(g, sx, sy, 7 + k * 13, '#e9e2d4');
  }
  g.restore();
  // glass glint sweep
  g.save();
  const gx = -96 + ((t * 26 + (p.x % 60)) % 190);
  g.globalAlpha = 0.22;
  fillPoly(g, [[gx, -214], [gx + 14, -214], [gx - 12, -156], [gx - 26, -156]], '#ffffff');
  g.restore();
}

function drawBecak(g, p, r) {
  const INK = '#1c100e';
  const v = (p.variant || 0) % 2;
  const cA = v === 0 ? '#b6332a' : '#176069';
  const cB = v === 0 ? '#6f1c1b' : '#0b3b46';
  shadowBlob(g, 0, 132, 18, 0.52);
  // far wheel
  drawSpokedWheel(g, -24, -42, 42, '#9b7a3f', INK, 9);
  drawSpokedWheel(g, 88, -32, 30, '#9b7a3f', INK, 7);
  // driver saddle + frame behind cabin
  fillRR(g, 50, -128, 40, 14, 7, '#3a2118', INK, 4);
  strokeLine(g, 62, -116, 58, -76, INK, 7); strokeLine(g, 62, -116, 58, -76, '#84512d', 3.5);
  // canopy poles
  for (const [px, tx] of [[-80, -92], [8, 6], [50, 64]]) {
    strokeLine(g, px, -150, tx, -228, INK, 7);
    strokeLine(g, px, -150, tx, -228, '#9b6a3c', 3.5);
  }
  // cabin body
  g.beginPath();
  g.moveTo(-112, -126); g.quadraticCurveTo(-126, -104, -112, -80); g.lineTo(-96, -62);
  g.lineTo(52, -62); g.lineTo(64, -84); g.lineTo(56, -128); g.closePath();
  g.fillStyle = linGrad(g, 0, -128, 0, -62, [[0, cA], [0.62, cB], [1, '#261213']]); g.fill();
  g.strokeStyle = INK; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke();
  // seat cushion + backrest
  fillRR(g, -18, -150, 74, 26, 10, linGrad(g, 0, -150, 0, -124, [[0, '#e7d3ac'], [1, '#b99a70']]), INK, 4);
  fillRR(g, 26, -200, 34, 76, 12, linGrad(g, 0, -200, 0, -124, [[0, '#e7d3ac'], [1, '#a98a61']]), INK, 4);
  fillRR(g, 31, -192, 24, 58, 8, null, 'rgba(90,55,35,.35)', 2);
  // side panel with painted motif
  fillRR(g, -84, -118, 108, 42, 8, '#ead6b0', INK, 3.5);
  fillRR(g, -78, -113, 96, 32, 4, null, cA, 3.5);
  kawungMotif(g, -30, -97, 23, cA, 'rgba(40,22,16,.6)', '#e3b25a', cA, 2.2, 0);
  fillCirc(g, -104, -96, 12, '#f3d27a', INK, 3.5);
  fillCirc(g, -107, -99, 4, 'rgba(255,255,255,.5)');
  // footrest
  fillRR(g, -122, -66, 54, 9, 4, '#4d2a1b', INK, 3.5);
  // canopy roof
  g.beginPath();
  g.moveTo(-112, -222); g.quadraticCurveTo(-74, -242, 10, -242); g.quadraticCurveTo(72, -240, 88, -216);
  g.lineTo(76, -204); g.lineTo(-102, -204); g.closePath();
  g.fillStyle = linGrad(g, 0, -242, 0, -204, [[0, cA], [1, cB]]); g.fill();
  g.strokeStyle = INK; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke();
  // canopy stripes + fringe
  for (let i = 0; i < 6; i++) {
    const fx = -86 + i * 29;
    strokeLine(g, fx + 4, -236 + Math.abs(i - 2.5) * 2, fx - 3, -206, i % 2 ? '#eedcb8' : 'rgba(20,10,10,.3)', 6);
  }
  fillRR(g, -106, -208, 184, 11, 5, '#eedcb8', INK, 4);
  for (let i = 0; i < 10; i++) fillCirc(g, -96 + i * 18, -196, 6.5, i % 2 ? cA : '#eedcb8', INK, 2.4);
  // handlebar
  strokeLine(g, 62, -152, 104, -160, INK, 8); strokeLine(g, 62, -152, 104, -160, '#9b6a3c', 4);
  fillRR(g, 100, -168, 10, 20, 4, '#2a1914', INK, 3.5);
  fillCirc(g, 92, -154, 6, '#e2b25a', INK, 2.5);
  // near wheel
  drawSpokedWheel(g, -42, -44, 44, '#d0a255', INK, 10);
  // mudguard
  g.beginPath(); g.arc(-42, -44, 51, Math.PI * 1.08, Math.PI * 1.92);
  g.strokeStyle = INK; g.lineWidth = 13; g.lineCap = 'round'; g.stroke();
  g.strokeStyle = cA; g.lineWidth = 7; g.stroke();
  // front lamp glow static lens
  fillCirc(g, -104, -96, 8, '#ffe09a', INK, 2.5);
  // ground bits
  fillEll(g, 0, -1, 110, 9, 'rgba(0,0,0,.25)');
}
function fxBecak(g, p, t) {
  const ph = (p.seed || 1) * 1.1 + p.x * 0.02;
  g.save();
  g.globalCompositeOperation = 'lighter';
  glowDot(g, -112, -96, 34, '#ffcf70', 0.26 + 0.06 * Math.sin(t * 3 + ph));
  g.restore();
  // swaying tassels on canopy fringe
  for (let i = 0; i < 5; i++) {
    const tx = -92 + i * 38, sw = Math.sin(t * 2.4 + ph + i * 0.7) * 4;
    strokeLine(g, tx, -190, tx + sw, -176, i % 2 ? '#c8322b' : '#f0dfc0', 3);
    fillCirc(g, tx + sw, -174, 3, i % 2 ? '#e2b25a' : '#c8322b');
  }
}

function drawBarrelFire(g, p, r) {
  const INK = '#1c100e';
  shadowBlob(g, 0, 62, 15, 0.5);
  // loose bricks
  for (const [bx, by, bw, rot] of [[-42, -10, 34, -0.18], [34, -8, 38, 0.14], [4, -6, 30, 0.03]]) {
    g.save(); g.translate(bx, by); g.rotate(rot);
    fillRR(g, -bw / 2, -15, bw, 16, 3, '#6f4b3c', INK, 3.5);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(-bw / 2 + 2, -5, bw - 4, 4);
    g.restore();
  }
  // barrel body
  fillRR(g, -44, -114, 88, 108, 9, linGrad(g, -44, 0, 44, 0, [[0, '#2a1818'], [0.22, '#7b3c27'], [0.5, '#a1542f'], [0.76, '#5e3122'], [1, '#281516']]), INK, 5.5);
  // ribs
  for (const ry of [-94, -62, -30]) {
    fillRR(g, -47, ry - 5, 94, 11, 4, linGrad(g, -47, 0, 47, 0, [[0, '#2e1917'], [0.3, '#a05832'], [0.6, '#6e3a25'], [1, '#241314']]), INK, 3.5);
  }
  // stencil + hazard diamond + rust
  fillPoly(g, [[0, -88], [15, -74], [0, -60], [-15, -74]], 'rgba(232,196,90,.75)', 'rgba(40,22,12,.7)', 2.2);
  label(g, '!', 0, -74, { size: 17, fill: '#2a1812', font: FONT_DISPLAY });
  label(g, 'SAMPAH', 0, -44, { size: 13, fill: 'rgba(243,227,195,.62)', font: FONT_DISPLAY, rot: 0.03 });
  g.fillStyle = 'rgba(210,105,40,.35)';
  fillEll(g, 24, -48, 14, 22, 'rgba(210,105,40,.32)', null, 0, 0.3);
  fillEll(g, -20, -20, 15, 12, 'rgba(20,10,10,.35)');
  // jagged cut windows with glow
  fillPoly(g, [[-26, -80], [-8, -86], [-14, -68], [-28, -68]], '#1a0e0d', INK, 2.5);
  fillPoly(g, [[18, -24], [34, -30], [31, -14], [20, -14]], 'rgba(255,150,45,.8)', null, 0);
  // top rim
  fillEll(g, 0, -114, 46, 13, '#2a1717', INK, 5);
  fillEll(g, 0, -114, 37, 9, '#160c0c', null);
  fillEll(g, 0, -112, 27, 6, 'rgba(255,138,36,.42)');
}
function fxBarrelFire(g, p, t) {
  const ph = (p.seed || 1) * 1.6 + p.x * 0.017;
  const flick = 0.86 + 0.14 * Math.sin(t * 7.1 + ph) * Math.sin(t * 3.1 + ph * 0.6);
  g.save();
  g.globalCompositeOperation = 'lighter';
  glowDot(g, 0, -108, 118, '#ff8a2f', 0.33 * flick);
  glowDot(g, 0, -22, 104, '#ff7a25', 0.17 * flick);
  g.restore();
  const s1 = Math.sin(t * 5.2 + ph) * 8, s2 = Math.cos(t * 6.1 + ph * 1.3) * 6, s3 = Math.sin(t * 4.4 + ph * 0.7) * 5;
  drawFlameTongue(g, -14, -115, 42, 72 + s2, -7 + s1, '#d93a1a');
  drawFlameTongue(g, 14, -115, 38, 64 - s2, 7 + s3, '#e7521e');
  drawFlameTongue(g, 0, -116, 58, 92 + s1 * 0.8, s1 * 0.8, '#f06a1f');
  drawFlameTongue(g, 2, -116, 40, 74 + s2, s2 * 0.7, '#ff9c2c');
  drawFlameTongue(g, 0, -117, 24, 54 + s3, s1 * 0.4, '#ffd15c');
  drawFlameTongue(g, 0, -118, 12, 34 + s2 * 0.5, s1 * 0.2, '#fff4c2');
  // sparks
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const k = ((t * 0.55 + i * 0.21 + ph * 0.1) % 1 + 1) % 1;
    const sx = Math.sin(t * 2 + i * 2.3 + ph) * 28 * (0.4 + k), sy = -128 - k * 86;
    g.fillStyle = `rgba(255,196,92,${((1 - k) * 0.85).toFixed(3)})`;
    fillCirc(g, sx, sy, 2.4 * (1 - k * 0.5), `rgba(255,196,92,${((1 - k) * 0.85).toFixed(3)})`);
  }
  g.restore();
}

function drawCrateStack(g, p, r) {
  const INK = '#1c100e';
  const v = (p.variant || 0) % 3;
  const warm = ['#9c6a3c', '#c8955a', '#6a4224'];
  const cool = ['#8a7758', '#b09a70', '#5a4a34'];
  const dark = ['#7a5a3c', '#9a7852', '#4e3824'];
  shadowBlob(g, 0, 104, 20, 0.52);
  const labels = ['SEMBAKO', 'APBN', 'LARIS'];
  if (v === 0) {
    drawWoodCrate(g, -52, 0, 98, 90, -0.03, warm, labels[(p.seed || 1) % 3], r, INK);
    drawWoodCrate(g, 52, 0, 92, 84, 0.04, cool, 'FRAGILE', r, INK);
    drawWoodCrate(g, 2, -88, 106, 86, 0.02, dark, v === 0 ? 'SEMBAKO' : 'APBN', r, INK);
    // oranges spilling
    for (let i = 0; i < 4; i++) fillCirc(g, -92 + i * 16, -8 - (i % 2) * 8, 8.5, '#ea9330', INK, 3);
  } else if (v === 1) {
    drawWoodCrate(g, -50, 0, 94, 94, -0.02, cool, 'SEMBAKO', r, INK);
    drawWoodCrate(g, 46, 0, 100, 88, 0.03, warm, 'APBN', r, INK);
    drawWoodCrate(g, -4, -90, 98, 84, 0.02, dark, 'PROYEK', r, INK);
    drawWoodCrate(g, 6, -174, 86, 72, -0.04, warm, 'LARIS', r, INK);
  } else {
    drawWoodCrate(g, -42, 0, 104, 86, -0.02, warm, 'SEMBAKO', r, INK);
    drawWoodCrate(g, 48, 0, 86, 102, 0.03, cool, 'APBN', r, INK);
    // tarp draped over top crate
    fillPoly(g, [[-58, -86], [-44, -112], [26, -116], [52, -96], [44, -80], [8, -92], [-30, -84]], '#1f5b63', INK, 4);
    fillPoly(g, [[-38, -106], [20, -110], [36, -98], [-20, -94]], 'rgba(90,200,200,.22)');
    strokeLine(g, -30, -84, -22, -56, '#c9b086', 3);
    // bottles poking out
    for (let i = 0; i < 3; i++) fillRR(g, 8 + i * 12, -128 + i * 2, 8, 22, 3, i % 2 ? '#2f6e57' : '#7c3d24', INK, 2.5);
  }
}

function lanternPositionsFor(variant) {
  if ((variant || 0) % 2 === 1) return [[-68, -352, 19, 23], [0, -332, 22, 27], [68, -356, 19, 23]];
  return [[-60, -350, 21, 25], [58, -346, 22, 26]];
}
function drawLanternPole(g, p, r) {
  const INK = '#1c100e';
  const v = (p.variant || 0) % 2;
  shadowBlob(g, 0, 68, 16, 0.5);
  // concrete base
  fillPoly(g, [[-34, 0], [-22, -22], [22, -22], [36, 0]], '#5a4a3e', INK, 4.5);
  fillPoly(g, [[-22, -22], [-16, -40], [18, -40], [22, -22]], '#77624f', INK, 4);
  // pole
  fillPoly(g, [[-10, -34], [-6, -474], [7, -474], [11, -34]], linGrad(g, -10, 0, 10, 0, [[0, '#2e1c15'], [0.45, '#80512f'], [0.7, '#5e3a24'], [1, '#2a1813']]), INK, 5);
  // pole details: wood bands, staples, paste-up notices
  for (const by of [-110, -236, -388]) fillRR(g, -12, by, 25, 8, 2, '#93806a', INK, 2.5);
  fillRR(g, -9, -152, 19, 26, 2, 'rgba(226,210,178,.8)', 'rgba(45,28,18,.6)', 2);
  fillRR(g, -8, -254, 18, 20, 2, 'rgba(190,80,50,.7)', 'rgba(45,28,18,.6)', 2);
  strokeLine(g, -4, -148, 6, -148, 'rgba(50,32,22,.7)', 2); strokeLine(g, -4, -142, 2, -142, 'rgba(50,32,22,.7)', 2);
  // climbing rungs on side
  for (let i = 0; i < 4; i++) { const ry = -290 - i * 34; strokeLine(g, 10, ry, 28, ry, INK, 6); strokeLine(g, 10, ry, 28, ry, '#8a5a36', 3); }
  // crossarm
  fillRR(g, -96, -428, 192, 15, 5, linGrad(g, 0, -428, 0, -413, [[0, '#8e5c38'], [0.5, '#5a3622'], [1, '#341e16']]), INK, 4.5);
  strokeLine(g, -40, -414, -6, -370, INK, 6); strokeLine(g, -40, -414, -6, -370, '#5a3622', 3);
  strokeLine(g, 40, -414, 6, -370, INK, 6); strokeLine(g, 40, -414, 6, -370, '#5a3622', 3);
  // insulators
  for (const ix of [-84, -36, 36, 84]) {
    fillRR(g, ix - 5, -442, 10, 15, 3, '#d8cdb4', INK, 3);
    fillEll(g, ix, -443, 7, 4, '#b9a98a', INK, 2.5);
  }
  // wires (sagging out of frame edges)
  g.strokeStyle = '#231713'; g.lineWidth = 3.5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-84, -442); g.quadraticCurveTo(-110, -430, -135, -438); g.stroke();
  g.beginPath(); g.moveTo(84, -442); g.quadraticCurveTo(110, -428, 135, -440); g.stroke();
  g.beginPath(); g.moveTo(-36, -442); g.quadraticCurveTo(0, -468, 36, -442); g.stroke();
  g.beginPath(); g.moveTo(-84, -442); g.quadraticCurveTo(0, -500, 84, -442); g.stroke();
  // top cap / finial
  fillCirc(g, 0, -480, 9, '#c99a4a', INK, 3.5);
  fillPoly(g, [[-5, -488], [0, -506], [5, -488]], '#8c6230', INK, 2.5);
  // lanterns
  const lps = lanternPositionsFor(v);
  for (let i = 0; i < lps.length; i++) {
    const [lx, ly, rx, ry] = lps[i];
    strokeLine(g, lx, -420, lx, ly - ry - 8, '#2a1914', 3);
    fillCirc(g, lx, -420, 4, '#e2b25a', INK, 2);
    fillEll(g, lx, ly, rx, ry, radGrad(g, lx - rx * 0.3, ly - ry * 0.3, 2, rx * 1.4, [[0, '#ff6d4c'], [0.5, '#d3342b'], [1, '#851b22']]), INK, 4);
    // ribs
    g.save(); g.strokeStyle = 'rgba(60,16,16,.55)'; g.lineWidth = 2.2;
    for (const k of [-0.5, 0, 0.5]) { g.beginPath(); g.ellipse(lx, ly, Math.abs(rx * k) + 1, ry - 2, 0, 0, TAU); g.stroke(); }
    g.restore();
    fillRR(g, lx - rx * 0.48, ly - ry - 7, rx * 0.96, 8, 2.5, '#e6b654', INK, 3);
    fillRR(g, lx - rx * 0.42, ly + ry - 2, rx * 0.84, 7, 2.5, '#c9963f', INK, 3);
    // tassel
    strokeLine(g, lx, ly + ry + 5, lx, ly + ry + 28, '#c8322b', 4);
    fillPoly(g, [[lx - 5, ly + ry + 26], [lx + 5, ly + ry + 26], [lx + 2, ly + ry + 40], [lx - 2, ly + ry + 40]], '#d9a441', INK, 2);
  }
  // bunting string between pole and crossarm
  if (v === 1) {
    g.strokeStyle = '#2a1914'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(-6, -410); g.quadraticCurveTo(30, -382, 60, -414); g.stroke();
    for (let i = 0; i < 4; i++) {
      const k = (i + 1) / 5, bx = lerp(-6, 60, k), by = -410 + Math.sin(k * Math.PI) * 27;
      fillPoly(g, [[bx - 6, by], [bx + 6, by], [bx, by + 15]], i % 2 ? '#f0dfc0' : '#c8322b', INK, 2.2);
    }
  }
}
function fxLanternPole(g, p, t) {
  const ph = (p.seed || 1) * 1.4 + p.x * 0.015;
  const lps = lanternPositionsFor(p.variant);
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < lps.length; i++) {
    const [lx, ly, rx, ry] = lps[i];
    const fl = 0.78 + 0.22 * Math.sin(t * 5.4 + ph + i * 1.9) * Math.sin(t * 2.2 + ph + i);
    glowDot(g, lx, ly, rx * 3.6, '#ff9b3c', 0.44 * fl);
    g.fillStyle = `rgba(255,235,170,${(0.5 * fl).toFixed(3)})`;
    g.beginPath(); g.ellipse(lx - 2, ly - 2, rx * 0.38, ry * 0.55, -0.2, 0, TAU); g.fill();
  }
  g.restore();
}

function drawTowerSign(g, p, r) {
  const INK = '#1c100e';
  const v = (p.variant || 0) % 3;
  shadowBlob(g, 0, 136, 22, 0.52);
  // base blocks
  for (const bx of [-64, 64]) {
    fillRR(g, bx - 28, -20, 56, 20, 5, '#57473c', INK, 4.5);
    fillRR(g, bx - 8, -150, 16, 132, 4, linGrad(g, bx - 8, 0, bx + 8, 0, [[0, '#3a2620'], [0.5, '#7b5638'], [1, '#2e1d1a']]), INK, 4.5);
  }
  // cross braces + ladder
  strokeLine(g, -56, -24, 56, -138, INK, 7); strokeLine(g, -56, -24, 56, -138, '#5c3d29', 3.5);
  strokeLine(g, 56, -24, -56, -138, INK, 7); strokeLine(g, 56, -24, -56, -138, '#5c3d29', 3.5);
  for (let i = 0; i < 5; i++) strokeLine(g, 76, -34 - i * 23, 94, -34 - i * 23, INK, 6);
  strokeLine(g, 76, -26, 76, -142, INK, 6); strokeLine(g, 94, -26, 94, -142, INK, 6);
  // billboard frame
  fillRR(g, -170, -368, 340, 220, 12, '#2e1c17', INK, 6);
  fillRR(g, -160, -358, 320, 200, 8, v === 0 ? '#153c41' : v === 1 ? '#6f211c' : '#2e2a3e', INK, 5);
  g.save(); rrPath(g, -160, -358, 320, 200, 8); g.clip();
  // face gradient + sunburst stripes
  g.fillStyle = linGrad(g, 0, -358, 0, -158, [[0, 'rgba(255,220,160,.16)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.3)']]);
  g.fillRect(-160, -358, 320, 200);
  if (v === 0) {
    // sunburst
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      fillPoly(g, [[0, -255], [Math.cos(a) * 400, Math.sin(a) * 400 - 255], [Math.cos(a + 0.14) * 400, Math.sin(a + 0.14) * 400 - 255]], 'rgba(255,190,90,.07)');
    }
    label(g, 'KAWASAN NIAGA', 0, -334, { size: 15, fill: '#e9d6b2', font: FONT_DISPLAY, spacing: 2 });
    fillRR(g, -144, -322, 288, 3, 1, 'rgba(233,214,178,.45)');
    label(g, 'PASAR', 0, -282, { size: 54, fill: '#f4e4c4', stroke: '#0c1c1c', lw: 7, font: FONT_DISPLAY, spacing: 3 });
    label(g, 'REBUTAN', 0, -218, { size: 61, fill: '#f7a13f', stroke: '#3b140e', lw: 8, font: FONT_DISPLAY, spacing: 1 });
    label(g, 'HARGA BERSaING', 0, -172, { size: 14, fill: 'rgba(233,214,178,.8)', font: FONT_COND, spacing: 4 });
  } else if (v === 1) {
    label(g, 'DISKON', 0, -318, { size: 50, fill: '#f4e4c4', stroke: '#280b09', lw: 7, font: FONT_DISPLAY });
    label(g, '90%', 0, -250, { size: 88, fill: '#ffcf68', stroke: '#351006', lw: 9, font: FONT_COND });
    label(g, 'HARGA NAIK LAGI', 0, -184, { size: 20, fill: 'rgba(244,228,196,.9)', font: FONT_DISPLAY });
    strokeLine(g, -116, -184, 116, -184, '#ffcf68', 5);
    strokeLine(g, -122, -174, -96, -196, '#ffcf68', 4);
  } else {
    label(g, 'HARGA', 0, -328, { size: 38, fill: '#f4e4c4', font: FONT_DISPLAY });
    label(g, 'NAIK', 0, -284, { size: 56, fill: '#f7a13f', stroke: '#1a0d24', lw: 7, font: FONT_DISPLAY });
    label(g, 'LAGI!', 0, -230, { size: 46, fill: '#f4e4c4', stroke: '#1a0d24', lw: 7, font: FONT_DISPLAY });
    // up arrow
    fillPoly(g, [[98, -230], [124, -268], [150, -230], [136, -230], [136, -186], [112, -186], [112, -230]], '#ffcf68', INK, 4);
  }
  // border stripe + rivets
  g.strokeStyle = '#d39c4c'; g.lineWidth = 6; g.strokeRect(-150, -348, 300, 180);
  // grime, torn paper corners, bullet holes
  speckle(g, r, -160, -358, 320, 200, 110, 'rgba(12,8,8,.22)', 'rgba(255,235,200,.07)', 2.6);
  fillPoly(g, [[-160, -358], [-118, -358], [-160, -316]], 'rgba(24,14,12,.78)');
  fillPoly(g, [[160, -224], [118, -158], [160, -158]], 'rgba(24,14,12,.7)');
  if (v === 1) fillPoly(g, [[-160, -206], [-122, -158], [-160, -158]], 'rgba(24,14,12,.66)');
  fillCirc(g, 116, -312, 5, '#1a1110', INK, 2.5);
  fillCirc(g, 120, -306, 2.2, 'rgba(235,200,150,.4)');
  // rust drips from rivets
  for (let i = 0; i < 4; i++) {
    const rx = -140 + i * 92, ry = -348;
    g.fillStyle = linGrad(g, rx, ry, rx, ry + 44, [[0, 'rgba(200,100,45,.4)'], [1, 'rgba(200,100,45,0)']]);
    g.fillRect(rx - 3, ry, 6, 44);
  }
  g.restore();
  // rivets on frame
  for (const rx of [-154, -52, 52, 154]) for (const ry of [-360, -156]) fillCirc(g, rx, ry, 4.2, '#c9a15e', INK, 2.2);
  // top antenna / lightning rod
  strokeLine(g, 0, -368, 0, -404, INK, 5);
  strokeLine(g, 0, -368, 0, -404, '#8d6a3c', 2.5);
  fillCirc(g, 0, -408, 6, '#d9a441', INK, 3);
  strokeLine(g, -30, -368, -46, -390, INK, 4); strokeLine(g, 30, -368, 46, -390, INK, 4);
  // little side lamps
  fillRR(g, -180, -330, 12, 22, 4, '#3a241b', INK, 3); fillRR(g, 168, -330, 12, 22, 4, '#3a241b', INK, 3);
}
function fxTowerSign(g, p, t) {
  const ph = (p.seed || 1) + p.x * 0.01;
  g.save();
  g.globalCompositeOperation = 'lighter';
  // chasing marquee bulbs on top edge
  for (let i = 0; i < 12; i++) {
    const bx = -143 + i * 26, by = -338;
    const on = ((i + Math.floor(t * 5 + ph)) % 4 === 0) || i === 5;
    const fl = i === 5 ? 0.2 : on ? 0.95 : 0.18;
    glowDot(g, bx, by, 17, '#ffb347', fl * 0.55);
    fillCirc(g, bx, by, 3.2, `rgba(255,236,170,${(0.35 + fl * 0.65).toFixed(3)})`);
  }
  // side lamp halos
  glowDot(g, -174, -319, 28, '#ffb347', 0.34 + 0.06 * Math.sin(t * 4 + ph));
  glowDot(g, 174, -319, 28, '#ffb347', 0.34 + 0.06 * Math.sin(t * 4 + ph + 1));
  g.restore();
}

function drawTree(g, p, r) {
  const INK = '#130d0e';
  const v = (p.variant || 0) % 2;
  shadowBlob(g, 0, 152, 27, 0.55);
  // roots
  fillPoly(g, [[-92, -2], [-58, -44], [52, -44], [98, -2], [56, -8], [24, -26], [-22, -26], [-56, -8]], '#2a1a16', INK, 5);
  // trunk + big limbs (ink underlay, wood, warm rim)
  const limbs = [
    [[0, -18], [-10, -120], [-44, -208], [-118, -302]], [[4, -24], [16, -140], [42, -240], [96, -340]],
    [[-24, -156], [-78, -236], [-152, -288]], [[26, -204], [70, -280], [136, -322]], [[-4, -246], [-30, -350], [-70, -418]],
    [[20, -290], [48, -392], [76, -430]], [[-44, -206], [18, -286], [22, -382]],
  ];
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const pts of limbs) { strokePath(g, pts, INK, 33); }
  for (const pts of limbs) { strokePath(g, pts, '#4a2e20', 23); }
  for (const pts of limbs) {
    const shifted = pts.map((q, i) => [q[0] + 4 + i * 1.2, q[1] - 2]);
    strokePath(g, shifted, 'rgba(166,96,52,.55)', 6);
  }
  g.restore();
  // trunk detail
  fillPoly(g, [[-30, -14], [-26, -120], [-38, -196], [-12, -200], [-6, -120], [4, -18]], '#4c2f21', INK, 4.5);
  strokePath(g, [[-16, -40], [-18, -96], [-30, -150]], 'rgba(190,112,62,.5)', 5);
  strokePath(g, [[4, -60], [14, -150], [40, -224]], 'rgba(150,84,46,.5)', 4);
  strokeLine(g, -18, -124, 20, -148, INK, 4.5); strokeLine(g, -18, -124, 20, -148, '#5e3b28', 2.5);
  // knot hole
  fillEll(g, -6, -150, 10, 14, '#1a100f', INK, 3.5, 0.15);
  // leaf clumps
  const clumps = [
    [-136, -318, 70, 56, 0], [88, -356, 78, 60, 1], [-64, -414, 78, 62, 2], [22, -386, 68, 54, 3],
    [-158, -392, 46, 38, 1], [136, -300, 60, 48, 2], [-26, -316, 62, 46, 0], [56, -288, 54, 42, 3],
    [-106, -374, 56, 44, 2], [110, -404, 48, 36, 0],
  ];
  const leafCols = ['#16312e', '#1c3a34', '#25473c', '#1a3633'];
  for (const [cx, cy, rx, ry, ci] of clumps) {
    // scalloped blob
    const pts = [];
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const rad = 1 + 0.14 * Math.sin(a * 4 + ci + cx);
      pts.push([cx + Math.cos(a) * rx * rad, cy + Math.sin(a) * ry * rad]);
    }
    smoothClosedPath(g, pts);
    g.fillStyle = leafCols[ci % 4]; g.fill();
    g.strokeStyle = INK; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke();
    // inner lit lobe
    fillEll(g, cx + rx * 0.12, cy - ry * 0.16, rx * 0.62, ry * 0.56, 'rgba(48,88,66,.55)', null, 0, -0.2);
    // warm sunset rim highlights on top-right
    g.save();
    g.strokeStyle = 'rgba(224,128,56,.6)'; g.lineWidth = 4.5; g.lineCap = 'round';
    g.beginPath(); g.arc(cx, cy, Math.min(rx, ry) * 0.92, -1.25, -0.42); g.stroke();
    g.strokeStyle = 'rgba(255,190,105,.35)'; g.lineWidth = 2.5;
    g.beginPath(); g.arc(cx + 2, cy - 2, Math.min(rx, ry) * 0.86, -1.12, -0.58); g.stroke();
    // leaf texture strokes
    for (let k = 0; k < 4; k++) {
      const lx = cx + (r() - 0.5) * rx * 1.1, ly = cy + (r() - 0.5) * ry * 0.9;
      strokeLine(g, lx, ly, lx + 9 + r() * 8, ly - 4 - r() * 5, k % 2 ? 'rgba(80,138,102,.35)' : 'rgba(8,22,22,.4)', 2.5);
    }
    g.restore();
  }
  if (v === 1) {
    // red-white market bunting draped through leaves
    g.strokeStyle = '#2a1914'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-128, -298); g.quadraticCurveTo(-34, -238, 42, -276); g.quadraticCurveTo(88, -292, 118, -262); g.stroke();
    for (let i = 0; i < 8; i++) {
      const k = (i + 0.5) / 8;
      let bx, by;
      if (k < 0.55) { const t2 = k / 0.55; bx = lerp(-128, 42, t2); by = lerp(-296, -276, t2) + Math.sin(t2 * Math.PI) * 22; }
      else { const t2 = (k - 0.55) / 0.45; bx = lerp(42, 118, t2); by = lerp(-276, -262, t2) + Math.sin(t2 * Math.PI) * 15; }
      fillPoly(g, [[bx - 8, by + 2], [bx + 8, by + 2], [bx + (i % 2 ? 2 : -2), by + 24]], i % 2 ? '#f0dfc0' : '#c8322b', INK, 2.5);
    }
  } else {
    // small warm lantern perched in the branches
    strokeLine(g, 90, -344, 90, -320, '#2a1914', 3);
    fillEll(g, 90, -308, 13, 16, '#d8442f', INK, 3.5);
    fillRR(g, 84, -326, 13, 6, 2, '#e2b25a', INK, 2.5);
  }
}

function drawPosterWall(g, p, r) {
  const INK = '#1c100e';
  const v = (p.variant || 0) % 2;
  shadowBlob(g, 0, 162, 22, 0.5);
  // rubble
  for (const [bx, by, bw] of [[-140, -10, 30], [-96, -6, 22], [128, -8, 34], [84, -5, 20]]) {
    fillPoly(g, [[bx - bw / 2, by], [bx - bw * 0.3, by - 16], [bx + bw * 0.25, by - 13], [bx + bw / 2, by]], '#6a5849', INK, 3.5);
  }
  // wall silhouette with broken top
  g.beginPath();
  g.moveTo(-166, -8); g.lineTo(-168, -168); g.lineTo(-150, -172); g.lineTo(-152, -196); g.lineTo(-112, -200);
  g.lineTo(-106, -212); g.lineTo(-72, -208); g.lineTo(-54, -196); g.lineTo(-22, -202); g.lineTo(4, -214);
  g.lineTo(26, -204); g.lineTo(48, -208); g.lineTo(72, -190); g.lineTo(104, -196); g.lineTo(134, -186);
  g.lineTo(140, -166); g.lineTo(166, -160); g.lineTo(166, -8); g.closePath();
  g.fillStyle = linGrad(g, 0, -214, 0, -8, [[0, '#7b6e5e'], [0.5, '#62584c'], [1, '#413a34']]); g.fill();
  g.strokeStyle = INK; g.lineWidth = 5.5; g.lineJoin = 'round'; g.stroke();
  g.save(); g.clip();
  // exposed bricks at top
  for (let i = 0; i < 16; i++) {
    const bx = -160 + i * 20, by = -206 + (r() * 20 | 0);
    g.fillStyle = i % 2 ? '#8e4c36' : '#7a3f30'; g.fillRect(bx, by, 19, 9);
    g.fillStyle = 'rgba(30,16,12,.4)'; g.fillRect(bx, by + 8, 19, 2);
  }
  // plaster patches, cracks, grime
  for (let i = 0; i < 7; i++) fillEll(g, -140 + r() * 280, -180 + r() * 140, 20 + r() * 36, 12 + r() * 22, r() < 0.5 ? 'rgba(150,136,112,.25)' : 'rgba(40,32,28,.24)', null, 0, r() * 2);
  for (let i = 0; i < 5; i++) crackLine(g, -150 + r() * 300, -190 + r() * 100, 24 + r() * 44, r() * TAU, r, 'rgba(20,14,12,.55)', 2.2);
  g.fillStyle = linGrad(g, 0, -70, 0, -8, [[0, 'rgba(30,32,24,0)'], [1, 'rgba(24,30,22,.55)']]);
  g.fillRect(-170, -76, 340, 70);
  // moss speckles bottom
  for (let i = 0; i < 24; i++) fillEll(g, -160 + r() * 320, -24 + r() * 16, 5 + r() * 8, 3 + r() * 4, 'rgba(58,88,60,.45)');
  // posters
  const poster = (x, y, w, h, rot, col, border, lines, r2) => {
    g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(rot);
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(-w / 2 + 3, -h / 2 + 4, w, h);
    fillRR(g, -w / 2, -h / 2, w, h, 3, col, 'rgba(35,22,16,.75)', 3);
    if (border) fillRR(g, -w / 2 + 5, -h / 2 + 5, w - 10, h - 10, 2, null, border, 3);
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      label(g, ln.t, 0, -h / 2 + 22 + i * 21 + (ln.dy || 0), { size: ln.s || 20, fill: ln.c || '#3a221a', font: FONT_DISPLAY, rot: ln.rot || 0 });
    }
    // wear
    speckle(g, r2, -w / 2, -h / 2, w, h, 26, 'rgba(50,35,24,.2)', 'rgba(255,245,220,.1)', 2.2);
    // curled corner
    fillPoly(g, [[w / 2 - 16, -h / 2], [w / 2, -h / 2], [w / 2, -h / 2 + 16]], 'rgba(40,28,22,.45)');
    g.restore();
  };
  poster(-146, -188, 98, 98, -0.04, '#e4d1a8', '#b23a2d', [{ t: 'SEMBAKO', s: 17, dy: 2 }, { t: 'MAHAL!', s: 23, c: '#a02b25', dy: 16 }], r);
  // cross out on first poster
  g.save(); g.translate(-97, -139); g.rotate(-0.04);
  strokeLine(g, -38, 11, 38, 11, 'rgba(160,43,37,.85)', 5); strokeLine(g, -34, 3, 34, 19, 'rgba(160,43,37,.85)', 4);
  g.restore();
  poster(-36, -196, 96, 108, 0.035, '#a9322a', '#f0dfc0', [{ t: 'HARGA', s: 24, c: '#f6e7c8', dy: -4 }, { t: 'NAIK', s: 25, c: '#f6e7c8', dy: 20 }, { t: 'LAGI', s: 25, c: '#ffd27a', dy: 44 }], r);
  poster(68, -182, 84, 78, 0.05, '#e0b04a', '#3f2b18', [{ t: 'PASAR', s: 22, c: '#3d2518' }, { t: 'REBUTAN', s: 14, c: '#7c241e', dy: 22 }], r);
  poster(-128, -84, 106, 52, 0.015, '#1f555b', '#e0cda2', [{ t: 'ZONA AMAN', s: 19, c: '#efe0c2' }, { t: 'AWAS COPET', s: 11, c: '#f3b25a', dy: 20 }], r);
  poster(40, -92, 86, 60, -0.03, '#e7d8b8', 'rgba(50,35,25,.5)', [{ t: 'LOWONGAN', s: 14, c: '#3a221a' }, { t: '??', s: 22, c: '#a02b25', dy: 20 }], r);
  g.restore();
  // ink outline accents on wall edges
  g.fillStyle = 'rgba(255,225,180,.12)'; g.fillRect(-164, -172, 4, 150);
}

function drawPallet(g, p, r) {
  const INK = '#1c100e';
  const v = (p.variant || 0) % 3;
  shadowBlob(g, 0, 100, 17, 0.5);
  // pallet runners + slats
  for (const bx of [-86, 0, 82]) fillRR(g, bx - 9, -15, 18, 13, 3, '#5a3a24', INK, 3.5);
  for (let i = 0; i < 5; i++) fillRR(g, -98, -29 + i * 0.4, 196, 13, 3, i % 2 ? '#9d6a3e' : '#b27a48', INK, 3.8);
  // plank gaps
  for (let i = 1; i < 5; i++) strokeLine(g, -96, -16.5 + i * 0.4, 96, -16.5 + i * 0.4, 'rgba(20,12,9,.5)', 2.5);
  if (v === 0 || v === 1) {
    // burlap sacks
    const sack = (cx, cy, rx, ry, rot, labelTxt) => {
      g.save(); g.translate(cx, cy); g.rotate(rot);
      g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(3, 5, rx, ry, 0, 0, TAU); g.fill();
      g.beginPath();
      g.moveTo(-rx * 0.85, ry * 0.15); g.quadraticCurveTo(-rx * 0.95, -ry * 0.85, -rx * 0.1, -ry);
      g.quadraticCurveTo(rx * 0.8, -ry * 0.9, rx * 0.92, 0); g.quadraticCurveTo(rx * 0.9, ry * 0.95, 0, ry);
      g.quadraticCurveTo(-rx * 0.85, ry * 0.9, -rx * 0.85, ry * 0.15); g.closePath();
      g.fillStyle = linGrad(g, -rx, -ry, rx, ry, [[0, '#d8bd8a'], [0.55, '#b0915f'], [1, '#7d6240']]); g.fill();
      g.strokeStyle = INK; g.lineWidth = 4.5; g.lineJoin = 'round'; g.stroke();
      // tied ear
      fillPoly(g, [[-rx * 0.86, -ry * 0.22], [-rx * 1.08, -ry * 0.62], [-rx * 0.74, -ry * 0.56]], '#c7aa76', INK, 3.5);
      strokeLine(g, -rx * 0.82, -ry * 0.3, -rx * 0.7, -ry * 0.5, '#8f3a2a', 3.5);
      // fold lines
      strokePath(g, [[-rx * 0.5, -ry * 0.5], [-rx * 0.3, -ry * 0.1], [-rx * 0.45, ry * 0.4]], 'rgba(70,48,28,.35)', 3);
      strokePath(g, [[rx * 0.4, -ry * 0.55], [rx * 0.52, 0], [rx * 0.34, ry * 0.5]], 'rgba(70,48,28,.3)', 3);
      label(g, labelTxt, 4, 1, { size: Math.min(24, rx * 0.46), fill: 'rgba(70,42,24,.85)', font: FONT_DISPLAY, rot: 0.04 });
      // stitched patch
      fillRR(g, rx * 0.28, -ry * 0.42, 18, 14, 2, 'rgba(160,90,56,.5)', 'rgba(50,30,18,.5)', 2);
      g.restore();
    };
    if (v === 0) {
      sack(-34, -56, 54, 31, -0.08, 'BERAS');
      sack(40, -50, 47, 27, 0.1, 'SEMBAKO');
      sack(8, -94, 45, 26, -0.02, 'APBN');
    } else {
      sack(-46, -52, 46, 28, -0.12, 'BERAS');
      // cardboard box + bottle crate
      fillRR(g, 16, -76, 74, 48, 4, linGrad(g, 0, -76, 0, -28, [[0, '#c89a62'], [1, '#8b633a']]), INK, 4);
      strokeLine(g, 53, -76, 53, -28, 'rgba(50,32,18,.45)', 3);
      fillPoly(g, [[16, -76], [90, -76], [80, -86], [26, -86]], '#a77c4d', INK, 3.5);
      fillRR(g, 28, -62, 28, 18, 2, 'rgba(240,225,195,.6)', 'rgba(45,28,18,.5)', 1.8);
      label(g, 'FRAGILE', 42, -53, { size: 9, fill: '#5a3422', font: FONT_DISPLAY });
      for (let i = 0; i < 3; i++) {
        fillRR(g, -78 + i * 14, -84, 9, 34, 3, i % 2 ? '#2f6e57' : '#7c3d24', INK, 2.8);
        fillRR(g, -76 + i * 14, -92, 5, 10, 2, i % 2 ? '#2f6e57' : '#7c3d24', INK, 2.4);
      }
    }
  } else {
    // folded teal tarp + rope + small crate edge
    fillPoly(g, [[-86, -28], [-66, -62], [34, -68], [74, -52], [52, -28], [8, -36]], linGrad(g, 0, -68, 0, -28, [[0, '#2c7b80'], [1, '#154a54']]), INK, 4.5);
    fillPoly(g, [[-60, -62], [26, -66], [12, -52], [-44, -48]], 'rgba(130,220,215,.22)');
    strokePath(g, [[-70, -50], [-20, -42], [50, -54]], 'rgba(10,30,34,.55)', 3);
    fillRR(g, 36, -58, 46, 30, 4, '#9c6a3c', INK, 3.8);
    strokeLine(g, 40, -44, 78, -44, 'rgba(30,18,10,.45)', 2.5);
    g.strokeStyle = '#c9b086'; g.lineWidth = 3.5; g.beginPath(); g.ellipse(-22, -34, 30, 7, -0.1, 0, TAU); g.stroke();
  }
  // a few spilled coins/pebbles
  for (let i = 0; i < 3; i++) fillEll(g, 84 + i * 10, -6 - (i % 2) * 3, 6, 2.8, '#e2b25a', INK, 2);
}

// ---------------------------------------------------------------------------
// STAGE 2 PROP RENDERERS — DERMAGA LINTAH
// ---------------------------------------------------------------------------
const CONT_PAL = {
  red: { hi: '#d24a3d', mid: '#a5312a', lo: '#6a1b1c', dark: '#3d1015' },
  teal: { hi: '#2b8f97', mid: '#13616b', lo: '#0b3f4b', dark: '#062530' },
  mustard: { hi: '#e0ae4c', mid: '#b3802c', lo: '#7a551c', dark: '#463011' },
  navy: { hi: '#346494', mid: '#1d4569', lo: '#122d4a', dark: '#091a2c' },
};
function drawContainerUnit(g, cx, baseY, w, h, pal, text, idx, r, INK) {
  g.save();
  g.translate(cx, baseY);
  // drop shadow on unit below
  g.fillStyle = 'rgba(0,0,0,.32)'; g.fillRect(-w / 2 + 6, -4, w - 8, 10);
  fillRR(g, -w / 2, -h, w, h, 7, linGrad(g, 0, -h, 0, 0, [[0, pal.hi], [0.2, pal.mid], [0.78, pal.lo], [1, pal.dark]]), INK, 5.5);
  g.save(); rrPath(g, -w / 2 + 4, -h + 4, w - 8, h - 8, 4); g.clip();
  // corrugation
  for (let x = -w / 2 + 9; x < w / 2 - 9; x += 20) {
    g.fillStyle = 'rgba(0,0,0,.17)'; g.fillRect(x, -h + 8, 5, h - 16);
    g.fillStyle = 'rgba(255,255,255,.085)'; g.fillRect(x + 5, -h + 8, 4, h - 16);
  }
  // top light & bottom shadow
  g.fillStyle = linGrad(g, 0, -h, 0, -h + 38, [[0, 'rgba(255,235,205,.26)'], [1, 'rgba(255,235,205,0)']]); g.fillRect(-w / 2, -h, w, 38);
  g.fillStyle = linGrad(g, 0, -34, 0, 0, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.48)']]); g.fillRect(-w / 2, -34, w, 34);
  // sliding light panel
  g.fillStyle = linGrad(g, -w / 2, 0, w / 2, 0, [[0, 'rgba(0,0,0,.28)'], [0.25, 'rgba(0,0,0,0)'], [0.75, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.3)']]);
  g.fillRect(-w / 2, -h, w, h);
  // rust weeping
  for (let i = 0; i < 4; i++) {
    const rx = -w / 2 + 30 + r() * (w - 120), len = 24 + r() * 44;
    g.fillStyle = linGrad(g, rx, -h, rx, -h + len, [[0, 'rgba(190,95,45,.42)'], [1, 'rgba(190,95,45,0)']]);
    g.fillRect(rx, -h + 6, 5 + r() * 5, len);
  }
  // stencil text
  const fsz = Math.min(h * 0.3, (w * 0.64) / (Math.max(4, text.length) * 0.57));
  label(g, text, -w * 0.07, -h * 0.54, { size: fsz, fill: 'rgba(242,234,216,.9)', font: FONT_COND, spacing: 2 });
  // sub markings
  label(g, 'NO. ' + String(100 + ((idx * 137) % 890)), -w * 0.37, -h * 0.2, { size: Math.max(9, h * 0.09), fill: 'rgba(242,234,216,.5)', font: FONT_MONO, align: 'left' });
  fillRR(g, w * 0.22, -h * 0.42, 48, 28, 3, 'rgba(246,200,80,.82)', 'rgba(20,16,16,.65)', 2.2);
  label(g, ['IMPOR', 'PROYEK', 'BANTUAN'][idx % 3], w * 0.22 + 24, -h * 0.42 + 14, { size: 8, fill: '#2a1a10', font: FONT_DISPLAY });
  // dents & scratches
  for (let i = 0; i < 3; i++) {
    const dx = -w / 2 + 30 + r() * (w - 100), dy = -h + 24 + r() * (h - 52);
    strokeLine(g, dx, dy, dx + 18 + r() * 26, dy + (r() - 0.5) * 10, 'rgba(255,235,205,.2)', 2);
  }
  // wet glints
  g.fillStyle = 'rgba(130,225,235,.08)'; g.fillRect(-w / 2, -h + 14, w, 4);
  g.restore();
  // rails
  fillRR(g, -w / 2 + 3, -h + 1, w - 6, 9, 4, pal.hi, INK, 3);
  fillRR(g, -w / 2 + 3, -11, w - 6, 10, 4, pal.dark, INK, 3);
  // corner castings
  for (const [ccx, ccy] of [[-w / 2 + 11, -h + 12], [w / 2 - 11, -h + 12], [-w / 2 + 11, -11], [w / 2 - 11, -11]]) {
    fillRR(g, ccx - 9, ccy - 8, 18, 16, 3, '#132530', INK, 3);
    fillCirc(g, ccx, ccy, 3, '#3a5866');
  }
  // door end cap on right
  const dw = Math.min(84, w * 0.21), dx = w / 2 - dw - 6;
  g.strokeStyle = INK; g.lineWidth = 4.5; g.beginPath(); g.moveTo(dx, -h + 8); g.lineTo(dx, -8); g.stroke();
  g.strokeStyle = 'rgba(255,235,210,.34)'; g.lineWidth = 2.4;
  for (const off of [16, dw - 16]) { g.beginPath(); g.moveTo(dx + off, -h + 12); g.lineTo(dx + off, -12); g.stroke(); }
  const lx = dx + dw * 0.52;
  g.strokeStyle = INK; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(lx, -h + 14); g.lineTo(lx, -14); g.stroke();
  g.strokeStyle = '#b9c7cc'; g.lineWidth = 2.8; g.beginPath(); g.moveTo(lx, -h + 14); g.lineTo(lx, -14); g.stroke();
  g.strokeStyle = INK; g.lineWidth = 5.5; g.beginPath(); g.moveTo(lx - 2, -h * 0.46); g.lineTo(lx - 20, -h * 0.46); g.stroke();
  g.strokeStyle = '#d6e1e4'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(lx - 2, -h * 0.46); g.lineTo(lx - 20, -h * 0.46); g.stroke();
  for (const hy of [-h * 0.8, -h * 0.22]) fillRR(g, dx + dw - 9, hy - 8, 9, 16, 2, '#0c1c25', INK, 2.2);
  // crisp outline
  g.strokeStyle = INK; g.lineWidth = 5.5; rrPath(g, -w / 2, -h, w, h, 7); g.stroke();
  g.restore();
}
function drawContainer(g, p, r) {
  const INK = '#041019';
  const v = (p.variant || 0) % 3;
  shadowBlob(g, 0, 236, 38, 0.56);
  if (v === 0) {
    drawContainerUnit(g, 0, 0, 430, 146, CONT_PAL.teal, 'BANTUAN', 1, r, INK);
    drawContainerUnit(g, -18, -146, 420, 142, CONT_PAL.red, 'IMPOR MEWAH', 2, r, INK);
    // tarp corner
    fillPoly(g, [[-228, -286], [-190, -296], [-176, -262], [-222, -258]], '#22495a', INK, 4);
  } else if (v === 1) {
    drawContainerUnit(g, 8, 0, 430, 144, CONT_PAL.navy, 'PROYEK', 3, r, INK);
    drawContainerUnit(g, -14, -144, 422, 142, CONT_PAL.mustard, 'BANTUAN', 4, r, INK);
    drawContainerUnit(g, 14, -286, 414, 140, CONT_PAL.teal, 'IMPOR MEWAH', 5, r, INK);
    // warning beacon on top corner
    fillRR(g, 188, -448, 14, 24, 4, '#1a2f3a', INK, 3);
    fillCirc(g, 195, -452, 8, '#ffb347', INK, 3);
  } else {
    drawContainerUnit(g, 0, 0, 438, 154, CONT_PAL.red, 'IMPOR MEWAH', 6, r, INK);
    // strapped crates on top
    drawWoodCrate(g, -110, -154, 74, 46, -0.03, ['#8b6a44', '#b08a5c', '#5a432a'], 'FRAGILE', r, INK);
    drawWoodCrate(g, -36, -154, 62, 38, 0.04, ['#7d6748', '#a38c64', '#4e3e2a'], 'APBN', r, INK);
    strokeLine(g, -150, -154, -150, -200, '#c9b086', 4);
  }
}

function drawCrane(g, p, r) {
  const INK = '#041018';
  const ST = '#0c2433', MID = '#164256', HI = '#2c6d82';
  const dir = (p.variant || 0) % 2 === 1 ? -1 : 1;
  shadowBlob(g, 0, 230, 26, 0.5);
  g.save();
  if (dir < 0) g.scale(-1, 1);
  // portal legs
  for (const s of [-1, 1]) {
    fillPoly(g, [[s * 158, 0], [s * 112, 0], [s * 74, -292], [s * 104, -292]], linGrad(g, s * 160, 0, s * 70, 0, [[0, '#081925'], [0.5, MID], [1, ST]]), INK, 5.5);
    // leg lattice
    for (let k = 0; k < 4; k++) {
      const y1 = -20 - k * 66, y2 = y1 - 66;
      const xa = lerp(s * 146, s * 80, (20 + k * 66) / 292), xb = lerp(s * 146, s * 80, (20 + (k + 1) * 66) / 292);
      strokeLine(g, xa - s * 22, y1, xb - s * 2, y2, 'rgba(90,170,190,.32)', 4);
      strokeLine(g, xb - s * 24, y2, xa - s * 2, y1, 'rgba(90,170,190,.22)', 3.5);
    }
    // foot block
    fillRR(g, s * 138 - 30, -16, 58, 20, 5, '#183746', INK, 4.5);
    // inner leg strut
    fillPoly(g, [[s * 104, -292], [s * 84, -292], [s * 94, -150], [s * 108, -150]], ST, INK, 4);
  }
  // portal cross beam
  fillRR(g, -198, -318, 396, 28, 6, linGrad(g, 0, -318, 0, -290, [[0, MID], [0.5, ST], [1, '#071621']]), INK, 5.5);
  // beam truss zigzag
  g.strokeStyle = HI; g.lineWidth = 3.5; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath();
  for (let i = 0; i <= 16; i++) { const bx = -188 + i * 23.5, by = i % 2 === 0 ? -313 : -295; if (i === 0) g.moveTo(bx, by); else g.lineTo(bx, by); }
  g.stroke();
  // hazard ends
  for (const s of [-1, 1]) {
    g.save(); g.beginPath(); g.rect(s * 180 - 18, -314, 36, 20); g.clip();
    g.fillStyle = '#c99a2e'; g.fillRect(s * 180 - 18, -314, 36, 20); g.fillStyle = '#0d1d26';
    for (let k = -2; k < 5; k++) fillPoly(g, [[s * 180 - 18 + k * 12, -294], [s * 180 - 12 + k * 12, -294], [s * 180 + 2 + k * 12, -314], [s * 180 - 4 + k * 12, -314]], '#0d1d26');
    g.restore();
  }
  // apex tower
  fillPoly(g, [[-42, -318], [42, -318], [16, -444], [-16, -444]], linGrad(g, -42, 0, 42, 0, [[0, ST], [0.5, MID], [1, '#081a26']]), INK, 5.5);
  for (let k = 0; k < 5; k++) {
    const y1 = -326 - k * 22, y2 = y1 - 22, xa = 40 - k * 5, xb = 35 - (k + 1) * 5;
    strokeLine(g, -xa, y1, xb, y2, 'rgba(110,190,210,.4)', 3.5); strokeLine(g, xa, y1, -xb, y2, 'rgba(110,190,210,.4)', 3.5);
  }
  // apex beacon housing
  fillRR(g, -6, -462, 12, 20, 3, '#1c3d4d', INK, 3.5);
  fillCirc(g, 0, -464, 7, '#ff4d4d', INK, 3.5);
  // boom girder
  fillRR(g, -330, -412, 662, 22, 5, linGrad(g, 0, -412, 0, -390, [[0, MID], [0.45, ST], [1, '#061520']]), INK, 5.5);
  strokeLine(g, -326, -390, 328, -390, INK, 5);
  strokeLine(g, -322, -408, 326, -408, 'rgba(90,180,205,.45)', 3);
  // boom truss
  g.strokeStyle = 'rgba(70,145,165,.65)'; g.lineWidth = 3; g.beginPath();
  for (let i = 0; i < 26; i++) { const bx = -320 + i * 25, by = i % 2 === 0 ? -404 : -392; if (i === 0) g.moveTo(bx, by); else g.lineTo(bx, by); }
  g.stroke();
  // counterweight at rear (right)
  fillRR(g, 236, -410, 78, 54, 6, linGrad(g, 0, -410, 0, -356, [[0, '#1e4455'], [1, '#0a1d29']]), INK, 5);
  for (let i = 0; i < 4; i++) strokeLine(g, 248 + i * 16, -402, 248 + i * 16, -362, 'rgba(100,180,200,.25)', 3);
  g.save(); g.translate(286, -382); g.scale(dir, 1);
  label(g, 'SWL', 0, 0, { size: 13, fill: 'rgba(230,210,160,.5)', font: FONT_COND });
  g.restore();
  // cables from apex
  g.strokeStyle = '#2a5a6d'; g.lineWidth = 3.5; g.lineCap = 'round';
  for (const tx of [-282, -160, 60, 248]) { g.beginPath(); g.moveTo(0, -450); g.lineTo(tx, -410); g.stroke(); }
  // cabin
  fillRR(g, 96, -386, 68, 58, 6, linGrad(g, 0, -386, 0, -328, [[0, '#1f4c5e'], [1, '#0d2836']]), INK, 5);
  fillRR(g, 104, -378, 34, 24, 4, '#ffcb68', INK, 3.5);
  fillRR(g, 144, -378, 12, 24, 3, '#234c5d', INK, 3);
  fillPoly(g, [[88, -330], [172, -330], [156, -318], [104, -318]], ST, INK, 4);
  // trolley + hanging spreader + container
  fillRR(g, -188, -394, 46, 16, 4, '#1b4354', INK, 4);
  strokeLine(g, -182, -378, -170, -300, '#2a5a6d', 3.5); strokeLine(g, -148, -378, -162, -300, '#2a5a6d', 3.5);
  fillRR(g, -196, -302, 74, 12, 4, '#c99a2e', INK, 4);
  // hanging container (side) — counter-mirror inside when crane is flipped so text stays readable
  g.save(); g.translate(-159, -216); g.rotate(0.02); if (dir < 0) g.scale(-1, 1);
  fillRR(g, -74, -78, 148, 74, 5, linGrad(g, 0, -78, 0, -4, [[0, '#b5392f'], [0.5, '#852521'], [1, '#4c1418']]), INK, 4.5);
  for (let x = -66; x < 68; x += 13) { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x, -74, 4, 64); g.fillStyle = 'rgba(255,220,190,.1)'; g.fillRect(x + 4, -74, 3, 64); }
  label(g, 'BANTUAN', 0, -42, { size: 22, fill: 'rgba(242,232,212,.85)', font: FONT_COND });
  g.strokeStyle = INK; g.lineWidth = 4.5; rrPath(g, -74, -78, 148, 74, 5); g.stroke();
  g.restore();
  strokeLine(g, -174, -82, -196, -66, '#2a5a6d', 3); strokeLine(g, -144, -82, -158, -66, '#2a5a6d', 3);
  // ladder on right leg
  g.strokeStyle = INK; g.lineWidth = 5;
  g.beginPath(); g.moveTo(74, -286); g.lineTo(116, -18); g.stroke();
  g.beginPath(); g.moveTo(92, -286); g.lineTo(132, -18); g.stroke();
  g.strokeStyle = '#2c6d82'; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(74, -286); g.lineTo(116, -18); g.stroke();
  g.beginPath(); g.moveTo(92, -286); g.lineTo(132, -18); g.stroke();
  for (let k = 0; k < 9; k++) {
    const yy = -32 - k * 28, xx = lerp(116, 74, (yy + 18) / -268);
    strokeLine(g, xx, yy, xx + 18, yy, '#2c6d82', 3.5);
  }
  // amber warning lamps on boom
  for (const lx of [-300, -90, 40, 306]) fillCirc(g, lx, -416, 5, '#ffb347', INK, 2.2);
  g.restore();
}
function fxCrane(g, p, t) {
  const dir = (p.variant || 0) % 2 === 1 ? -1 : 1;
  const ph = (p.seed || 1) * 1.3 + p.x * 0.012;
  const bl = 0.5 + 0.5 * Math.sin(t * 2.6 + ph);
  g.save();
  g.globalCompositeOperation = 'lighter';
  glowDot(g, 0, -464, 34, '#ff4040', 0.3 + bl * 0.55);
  fillCirc(g, 0, -464, 4.2, `rgba(255,170,150,${(0.4 + bl * 0.6).toFixed(3)})`);
  for (const lx of [-300, -90, 40, 306]) {
    const blink = 0.55 + 0.45 * Math.sin(t * 4.2 + ph + lx * 0.03);
    glowDot(g, lx * dir, -416, 17, '#ffb347', 0.3 + blink * 0.25);
  }
  glowDot(g, 130 * dir, -366, 28, '#ffcb68', 0.33 + 0.06 * Math.sin(t * 7 + ph));
  glowDot(g, -159 * dir, -260, 44, '#4bd6e6', 0.1 + 0.04 * Math.sin(t * 1.8 + ph));
  g.restore();
}

function drawWarehouse(g, p, r) {
  const INK = '#041019';
  const v = (p.variant || 0) % 3;
  shadowBlob(g, 0, 232, 26, 0.55);
  // body
  fillRR(g, -218, -236, 436, 230, 8, linGrad(g, 0, -236, 0, -6, [[0, '#1c4250'], [0.5, '#12313f'], [1, '#0a202c']]), INK, 6);
  for (let x = -206; x < 208; x += 18) strokeLine(g, x, -170, x, -10, 'rgba(0,0,0,.22)', 3);
  fillRR(g, -218, -24, 436, 18, 3, 'rgba(4,12,18,.5)');
  // roof
  fillPoly(g, [[-240, -238], [-214, -282], [214, -282], [240, -238]], linGrad(g, 0, -282, 0, -238, [[0, '#3c6774'], [1, '#1a3c4a']]), INK, 6);
  for (let i = 0; i < 14; i++) {
    const x = -210 + i * 31;
    strokeLine(g, x, -279, x + 14, -241, 'rgba(165,225,235,.16)', 3);
    strokeLine(g, x + 8, -279, x + 22, -241, 'rgba(0,0,0,.22)', 2.5);
  }
  fillRR(g, -242, -244, 484, 11, 4, '#0c1d27', INK, 4);
  // fascia sign
  fillRR(g, -166, -256, 332, 36, 6, '#0c202b', INK, 4.5);
  const signTxt = ['GUDANG', 'TERMINAL 3', 'GUDANG 02'][v];
  label(g, signTxt, 0, -238, { size: signTxt.length > 8 ? 22 : 26, fill: '#ffcf6a', font: FONT_DISPLAY, spacing: 2, stroke: '#2a1608', lw: 3 });
  // sliding door
  fillRR(g, -74, -198, 148, 190, 5, linGrad(g, 0, -198, 0, -8, [[0, '#23596b'], [1, '#0f2d3a']]), INK, 5);
  for (let i = 0; i < 6; i++) strokeLine(g, -62 + i * 25, -194, -62 + i * 25, -10, 'rgba(0,0,0,.24)', 3.5);
  strokeLine(g, -68, -190, -8, -12, 'rgba(180,225,235,.17)', 6);
  strokeLine(g, 68, -190, 8, -12, 'rgba(180,225,235,.17)', 6);
  g.save(); g.beginPath(); g.rect(-69, -32, 138, 26); g.clip();
  g.fillStyle = '#d7a530'; g.fillRect(-70, -32, 140, 26);
  for (let x = -86; x < 80; x += 28) fillPoly(g, [[x, -32], [x + 14, -32], [x + 28, -6], [x + 14, -6]], '#12222a');
  g.restore();
  fillRR(g, -26, -168, 52, 30, 4, '#ffca6a', INK, 3.5);
  strokeLine(g, 0, -168, 0, -138, '#3a2412', 3.5); strokeLine(g, -26, -153, 26, -153, '#3a2412', 2.5);
  // lit windows
  for (const wx of [-164, 122]) {
    fillRR(g, wx - 6, -172, 96, 10, 3, '#2c5462', INK, 3.5);
    fillRR(g, wx, -164, 84, 58, 4, '#ffbf5c', INK, 4.5);
    g.save(); rrPath(g, wx, -164, 84, 58, 4); g.clip();
    g.fillStyle = linGrad(g, 0, -164, 0, -106, [[0, '#ffe19a'], [1, '#d98a2c']]); g.fillRect(wx, -164, 84, 58);
    g.fillStyle = 'rgba(40,26,20,.62)'; g.fillRect(wx + 6, -132, 26, 26); g.fillRect(wx + 38, -144, 30, 38); g.fillRect(wx + 16, -150, 16, 18);
    fillPoly(g, [[wx + 4, -164], [wx + 24, -164], [wx + 4, -118]], 'rgba(255,246,220,.22)');
    strokeLine(g, wx + 42, -164, wx + 42, -106, INK, 5); strokeLine(g, wx, -136, wx + 84, -136, INK, 4);
    g.restore();
    fillRR(g, wx - 7, -110, 98, 9, 3, '#224653', INK, 3.5);
  }
  // pipes, vent, wall lamp
  strokeLine(g, -198, -88, -198, -14, '#0a1c26', 10); strokeLine(g, -198, -88, -198, -14, '#356375', 4.5);
  fillRR(g, 182, -92, 22, 78, 4, '#2b4f5c', INK, 4.5); fillRR(g, 176, -100, 34, 12, 3, '#1a3440', INK, 3.5);
  for (let k = 0; k < 3; k++) strokeLine(g, 184, -78 + k * 20, 202, -78 + k * 20, '#0b1c25', 3);
  fillRR(g, -16, -226, 32, 10, 4, '#284955', INK, 3.5);
  fillCirc(g, 0, -212, 9, '#ffd27a', INK, 3.5);
  // rust drips
  for (let i = 0; i < 5; i++) {
    const rx = -190 + r() * 380, len = 46 + r() * 40;
    g.fillStyle = linGrad(g, rx, -240, rx, -240 + len, [[0, 'rgba(190,96,42,.42)'], [1, 'rgba(190,96,42,0)']]);
    g.fillRect(rx, -240, 5, len);
  }
  label(g, ['01', '03', '02'][v], -188, -196, { size: 28, fill: 'rgba(230,210,160,.55)', font: FONT_COND });
  g.strokeStyle = 'rgba(160,220,235,.12)'; g.lineWidth = 2; g.strokeRect(-212, -230, 424, 218);
}
function fxWarehouse(g, p, t) {
  const ph = (p.seed || 1) + p.x * 0.01;
  g.save(); g.globalCompositeOperation = 'lighter';
  glowDot(g, 0, -212, 60, '#ffbf5c', 0.34 + 0.08 * Math.sin(t * 2.3 + ph));
  glowDot(g, -122, -136, 78, '#ffb347', 0.1 + 0.03 * Math.sin(t * 1.7 + ph));
  glowDot(g, 164, -136, 78, '#ffb347', 0.1 + 0.03 * Math.sin(t * 1.9 + ph + 1));
  g.restore();
}

function neonLayout(variant) {
  const v = (variant || 0) % 3;
  if (v === 0) {
    return {
      kind: 0, panel: [-170, -272, 340, 158], rad: 12, poles: [[-112, -114, 114], [112, -114, 114]],
      texts: [
        { t: 'DERMAGA', x: -4, y: -226, size: 54, font: FONT_DISPLAY, col: '#37e6e0', fill: '#dcffff', sw: 2.4 },
        { t: 'LINTAH', x: 0, y: -160, size: 64, font: FONT_COND, col: '#37e6e0', fill: '#dcffff', sw: 2.2 },
        { t: 'TANJUNG', x: -104, y: -126, size: 13, font: FONT_MONO, col: '#ff4d8d', fill: '#ffd6e5', sw: 2.4 },
        { t: '24 JAM', x: 104, y: -126, size: 13, font: FONT_MONO, col: '#ffb347', fill: '#ffe9c2', sw: 2.4 },
      ],
      lines: [
        { pts: [[-148, -193], [148, -193]], col: '#ff4d8d', w: 3.5, glow: 10 },
        { pts: [[-154, -259], [154, -259]], col: '#37e6e0', w: 3.5, glow: 12 },
        { pts: [[-154, -259], [-154, -120], [154, -120], [154, -259]], col: '#2cc9c4', w: 2.6, glow: 8 },
      ],
    };
  }
  if (v === 1) {
    return {
      kind: 1, panel: [-152, -248, 304, 166], rad: 12, poles: [[-106, -82, 82], [106, -82, 82]],
      texts: [
        { t: 'CUCI UANG', x: 0, y: -215, size: 43, font: FONT_DISPLAY, col: '#ff4d8d', fill: '#ffe3ee', sw: 2.4 },
        { t: '24 JAM', x: 0, y: -153, size: 62, font: FONT_DISPLAY, col: '#ffb347', fill: '#fff1c9', sw: 2.4 },
        { t: 'BUKA TERUS', x: 0, y: -101, size: 13, font: FONT_MONO, col: '#37e6e0', fill: '#d8ffff', sw: 2.6 },
      ],
      lines: [
        { pts: [[-134, -182], [134, -182]], col: '#ffb347', w: 3.2, glow: 10 },
        { pts: [[-136, -236], [136, -236]], col: '#ff4d8d', w: 3.6, glow: 11 },
        { pts: [[-136, -236], [-136, -94], [136, -94], [136, -236]], col: '#ff4d8d', w: 2.6, glow: 8 },
      ],
    };
  }
  const letters = ['L', 'I', 'N', 'T', 'A', 'H'];
  const texts = letters.map((ch, i) => ({
    t: ch, x: -6, y: -263 + i * 29.5, size: 34, font: FONT_DISPLAY,
    col: i === 2 || i === 4 ? '#ffb347' : '#37e6e0', fill: i === 2 || i === 4 ? '#fff1c9' : '#dcffff', sw: 2.2,
  }));
  return {
    kind: 2, panel: [-52, -286, 92, 214], rad: 10, poles: [[66, -286, 286]], footX: 66,
    texts, lines: [
      { pts: [[-40, -275], [28, -275], [28, -83], [-40, -83], [-40, -275]], col: '#ff4d8d', w: 2.6, glow: 9 },
      { pts: [[-40, -275], [-52, -275]], col: '#ff4d8d', w: 3, glow: 8 },
    ],
  };
}
function drawNeonSign(g, p, r) {
  const INK = '#041019';
  const L = neonLayout(p.variant);
  shadowBlob(g, 0, 100, 17, 0.48);
  // supports
  if (L.kind === 2) {
    fillRR(g, 58, -286, 16, 286, 5, linGrad(g, 58, 0, 74, 0, [[0, '#0c2230'], [0.5, '#245468'], [1, '#0a1b27']]), INK, 4.8);
    fillRR(g, 42, -10, 48, 12, 4, '#15313e', INK, 4);
    fillRR(g, -10, -287, 80, 12, 4, linGrad(g, 0, -287, 0, -275, [[0, '#245468'], [1, '#0c2230']]), INK, 4.2);
    strokeLine(g, 20, -270, 58, -232, INK, 7); strokeLine(g, 20, -270, 58, -232, '#245468', 3.5);
    strokeLine(g, 14, -92, 58, -130, INK, 7); strokeLine(g, 14, -92, 58, -130, '#245468', 3.5);
  } else {
    for (const [px, py, ph] of L.poles) {
      fillRR(g, px - 7, py + 4, 14, ph - 4, 4, linGrad(g, px - 7, 0, px + 7, 0, [[0, '#0b1f2c'], [0.5, '#26576b'], [1, '#0a1b27']]), INK, 4.6);
      fillRR(g, px - 19, -9, 38, 12, 4, '#15313e', INK, 4);
      strokeLine(g, px, py + 12, px + (px < 0 ? 34 : -34), py + 64, INK, 6.5);
      strokeLine(g, px, py + 12, px + (px < 0 ? 34 : -34), py + 64, '#245468', 3);
    }
  }
  // backing panel
  const [px, py, pw, ph] = L.panel;
  fillRR(g, px, py, pw, ph, L.rad, linGrad(g, 0, py, 0, py + ph, [[0, '#0e2433'], [0.5, '#0a1a27'], [1, '#07131d']]), INK, 5.5);
  fillRR(g, px + 8, py + 8, pw - 16, ph - 16, Math.max(3, L.rad - 4), null, 'rgba(60,110,128,.4)', 2.4);
  // mounting bolts & grime
  for (const [bx, by] of [[px + 14, py + 14], [px + pw - 14, py + 14], [px + 14, py + ph - 14], [px + pw - 14, py + ph - 14]]) fillCirc(g, bx, by, 3.2, '#3d6271', INK, 1.8);
  for (let i = 0; i < 3; i++) {
    const rx = px + 20 + r() * (pw - 40), len = 26 + r() * 44;
    g.fillStyle = linGrad(g, rx, py + 10, rx, py + 10 + len, [[0, 'rgba(170,90,50,.34)'], [1, 'rgba(170,90,50,0)']]);
    g.fillRect(rx, py + 10, 4, len);
  }
  // unlit tubes (dim)
  for (const ln of L.lines) strokePath(g, ln.pts, rgba(ln.col, 0.22), ln.w + 1.5);
  for (const it of L.texts) {
    label(g, it.t, it.x, it.y, { size: it.size, font: it.font, fill: rgba(it.col, 0.17), stroke: rgba(it.col, 0.35), lw: it.sw + 1.5 });
  }
  // cables & transformer
  if (L.kind === 2) {
    strokePath(g, [[70, -280], [92, -276], [98, -240], [84, -190]], '#1c3a4a', 3.2);
    fillRR(g, 82, -200, 18, 26, 4, '#1b3a4a', INK, 3.5);
  } else {
    const sx = L.kind === 0 ? -140 : -124;
    fillRR(g, sx, py + ph - 6, 28, 22, 4, '#1a3848', INK, 3.5);
    strokeLine(g, sx + 6, py + ph + 14, sx + 2, py + ph + 46, '#1a3848', 3);
    strokeLine(g, sx + 20, py + ph + 14, sx + 26, py + ph + 38, '#1a3848', 3);
  }
}
function fxNeonSign(g, p, t) {
  const L = neonLayout(p.variant);
  const v = L.kind;
  const ph = (p.seed || 1) * 1.37 + p.x * 0.017;
  let flick;
  if (v === 1) {
    const buzz = Math.sin(t * 19 + ph) * Math.sin(t * 4.7 + ph * 1.7);
    flick = buzz > 0.52 ? 0.22 : (Math.sin(t * 0.9 + ph) > 0.965 ? 0.4 : 0.9 + 0.1 * Math.sin(t * 47 + ph));
  } else if (v === 2) {
    flick = 0.9 + 0.1 * Math.sin(t * 11 + ph);
    if (((t * 0.37 + ph) % 3.7 + 3.7) % 3.7 < 0.09) flick = 0.42;
  } else {
    flick = 0.93 + 0.07 * Math.sin(t * 13 + ph);
    if (((t * 0.23 + ph) % 5.3 + 5.3) % 5.3 < 0.07) flick = 0.58;
  }
  g.save();
  g.lineCap = 'round'; g.lineJoin = 'round';
  // additive bloom in the panel area
  g.save(); g.globalCompositeOperation = 'lighter';
  const [px, py, pw, phh] = L.panel;
  glowDot(g, px + pw / 2, py + phh / 2, Math.max(pw, phh) * 0.62, L.lines[0].col, 0.075 * flick);
  g.restore();
  // bright lines
  for (const ln of L.lines) {
    g.save();
    g.shadowColor = ln.col; g.shadowBlur = ln.glow + 6;
    strokePath(g, ln.pts, ln.col, ln.w + 1.2);
    g.shadowBlur = 0;
    strokePath(g, ln.pts, 'rgba(255,255,255,.72)', Math.max(1, ln.w * 0.38));
    g.restore();
  }
  // lit letters
  for (let i = 0; i < L.texts.length; i++) {
    const it = L.texts[i];
    let inten = flick * (it.size < 16 ? 0.85 : 1);
    if (v === 2 && i === 3) inten *= 0.72 + 0.28 * Math.sin(t * 9 + ph) * Math.sin(t * 2.7);
    if (v === 1 && i === 2) inten *= 0.82 + 0.18 * Math.sin(t * 3.1 + ph);
    if (inten <= 0.02) continue;
    g.save();
    g.font = `${it.size}px ${it.font || FONT_DISPLAY}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.globalAlpha = Math.min(1, inten);
    g.shadowColor = it.col; g.shadowBlur = 20;
    g.strokeStyle = it.col; g.lineWidth = it.sw + 2.6; g.lineJoin = 'round';
    g.strokeText(it.t, it.x, it.y);
    g.shadowBlur = 7;
    g.lineWidth = it.sw; g.strokeStyle = it.col; g.strokeText(it.t, it.x, it.y);
    g.shadowBlur = 0;
    g.fillStyle = it.fill; g.fillText(it.t, it.x, it.y);
    g.restore();
  }
  g.restore();
}

const DRUM_PAL = [
  ['#bf5336', '#833121', '#3f1815'],
  ['#d0a23c', '#8c661f', '#493310'],
  ['#34698a', '#1d425f', '#0d2235'],
];
function drawDrumUnit(g, cx, baseY, w, h, pal, ink, r, rot = 0, labelTxt = 'OLI') {
  g.save(); g.translate(cx, baseY); g.rotate(rot);
  g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(3, 2, w * 0.52, 7, 0, 0, TAU); g.fill();
  fillRR(g, -w / 2, -h, w, h, w * 0.13, linGrad(g, -w / 2, 0, w / 2, 0, [[0, pal[2]], [0.28, pal[1]], [0.55, pal[0]], [0.82, pal[1]], [1, '#1c1114']]), ink, 4.8);
  // ribs
  for (const f of [0.68, 0.36]) {
    const ry = -h * f;
    fillRR(g, -w / 2 - 2, ry - 3.5, w + 4, 8, 3, linGrad(g, -w / 2, 0, w / 2, 0, [[0, pal[2]], [0.5, pal[0]], [1, '#261517']]), ink, 3);
  }
  // top rim
  fillEll(g, 0, -h, w / 2 + 1.5, 6.5, pal[1], ink, 3.8);
  fillEll(g, 0, -h, w / 2 - 5, 3.6, pal[0], null);
  // hazard label
  fillPoly(g, [[0, -h * 0.56 - 11], [13, -h * 0.56], [0, -h * 0.56 + 11], [-13, -h * 0.56]], 'rgba(240,206,110,.85)', 'rgba(35,22,12,.75)', 2);
  label(g, '!', 0, -h * 0.56, { size: 15, fill: '#2a1a12', font: FONT_DISPLAY });
  label(g, labelTxt, 0, -h * 0.26, { size: w * 0.22, fill: 'rgba(245,235,215,.68)', font: FONT_COND, spacing: 1 });
  // rust & dents
  fillEll(g, -w * 0.26, -h * 0.14, w * 0.16, h * 0.1, 'rgba(190,96,40,.42)');
  fillEll(g, w * 0.22, -h * 0.78, w * 0.14, h * 0.08, 'rgba(190,96,40,.35)');
  strokeLine(g, -w * 0.3, -h * 0.46, -w * 0.22, -h * 0.42, 'rgba(255,230,200,.25)', 2.5);
  // specular
  fillRR(g, -w * 0.3, -h + 10, 4, h - 22, 2, 'rgba(255,235,210,.14)');
  g.restore();
}
function drawDrum(g, p, r) {
  const INK = '#041019';
  const v = (p.variant || 0) % 3;
  shadowBlob(g, 0, 78, 15, 0.5);
  if (v === 0) {
    drawDrumUnit(g, -34, -2, 58, 86, DRUM_PAL[2], INK, r, -0.03, 'OLI');
    drawDrumUnit(g, 24, 0, 64, 96, DRUM_PAL[0], INK, r, 0.02, 'BBM');
    fillEll(g, 8, -4, 50, 9, 'rgba(6,10,16,.35)');
  } else if (v === 1) {
    drawDrumUnit(g, -36, -3, 56, 84, DRUM_PAL[1], INK, r, -0.04, 'IMPOR');
    drawDrumUnit(g, 34, -4, 56, 88, DRUM_PAL[2], INK, r, 0.03, 'OLI');
    drawDrumUnit(g, -2, 0, 60, 96, DRUM_PAL[0], INK, r, 0.01, 'BBM');
  } else {
    drawDrumUnit(g, 2, 0, 66, 102, DRUM_PAL[1], INK, r, v === 2 ? -0.05 : 0, 'BBM');
    // small jerrycan
    fillRR(g, 38, -34, 26, 32, 5, linGrad(g, 0, -34, 0, 0, [[0, '#3f7282'], [1, '#183845']]), INK, 3.8);
    fillRR(g, 45, -42, 10, 9, 2, '#3f7282', INK, 2.8);
    strokeLine(g, 50, -22, 56, -22, INK, 3);
    fillEll(g, 0, -2, 52, 9, 'rgba(6,10,16,.35)');
  }
}

function drawFishPile(g, x, y, w, r, INK) {
  // ice bed + fish poking out
  fillEll(g, x, y, w / 2, 9, '#bfe3ea', INK, 3.2);
  for (let i = 0; i < 8; i++) fillRR(g, x - w * 0.4 + r() * w * 0.75, y - 6 - r() * 6, 7 + r() * 7, 6 + r() * 5, 2, 'rgba(235,250,252,.85)', 'rgba(90,140,155,.5)', 1.4);
  // fish
  for (let i = 0; i < 3; i++) {
    g.save();
    g.translate(x - w * 0.28 + i * w * 0.27, y - 8 - i * 3); g.rotate(-0.7 + i * 0.36);
    g.fillStyle = linGrad(g, -16, 0, 16, 0, [[0, '#7fa0b4'], [0.5, '#c7d9e2'], [1, '#5e8199']]);
    g.beginPath(); g.ellipse(0, -20, 9, 24, 0, 0, TAU); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
    fillPoly(g, [[-8, -40], [0, -54], [8, -40]], '#8aa9ba', INK, 2.8);
    fillCirc(g, -2, -32, 2.2, INK);
    g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-3, -22); g.lineTo(-3, -8); g.stroke();
    g.restore();
  }
}
function drawFishBox(g, cx, baseY, w, h, rot, kind, text, r, INK) {
  g.save(); g.translate(cx, baseY); g.rotate(rot || 0);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(-w / 2 + 3, -h + 4, w, h);
  const pal = kind === 0 ? ['#dbe8ea', '#a9c2c9', '#7697a2'] : kind === 1 ? ['#4f8ea1', '#2f6b7e', '#1a4252'] : ['#e3d6bb', '#b8a685', '#7d6e56'];
  fillRR(g, -w / 2, -h, w, h, 6, linGrad(g, 0, -h, 0, 0, [[0, pal[0]], [0.55, pal[1]], [1, pal[2]]]), INK, 4.6);
  // lid rim
  fillRR(g, -w / 2 - 3, -h - 3, w + 6, 11, 4, pal[0], INK, 3.6);
  strokeLine(g, -w / 2 + 5, -h + 8, w / 2 - 5, -h + 8, 'rgba(30,42,48,.3)', 2.5);
  // side ribs
  for (const sx of [-w * 0.34, 0, w * 0.34]) strokeLine(g, sx, -h + 12, sx, -6, 'rgba(30,42,48,.2)', 3);
  // tape + label
  fillRR(g, -w * 0.34, -h * 0.5 - 14, w * 0.68, h * 0.34, 3, 'rgba(25,50,62,.62)', 'rgba(230,240,240,.3)', 1.8);
  label(g, text, 0, -h * 0.5 + 3, { size: Math.min(h * 0.25, (w * 0.62) / Math.max(4, text.length) / 0.58), fill: '#e8f1f0', font: FONT_COND, spacing: 1 });
  // water marks
  g.fillStyle = 'rgba(70,125,140,.22)'; g.fillRect(-w / 2 + 3, -8, w - 6, 5);
  g.restore();
}
function drawFishCrate(g, p, r) {
  const INK = '#041019';
  const v = (p.variant || 0) % 3;
  const texts = ['IKAN SEGAR', 'BANDENG', 'KERAPU'];
  shadowBlob(g, 0, 90, 16, 0.5);
  if (v === 0) {
    drawFishBox(g, -44, 0, 86, 72, -0.03, 0, 'IKAN SEGAR', r, INK);
    drawFishBox(g, 40, -2, 82, 78, 0.03, 1, 'BANDENG', r, INK);
    drawFishBox(g, -4, -74, 88, 52, 0.02, 0, 'FRESH', r, INK);
    drawFishPile(g, -2, -124, 64, r, INK);
  } else if (v === 1) {
    drawFishBox(g, -42, 0, 88, 76, -0.02, 1, 'KERAPU', r, INK);
    drawFishBox(g, 42, 0, 84, 68, 0.03, 2, 'IKAN', r, INK);
    drawFishBox(g, 0, -72, 90, 50, -0.02, 0, 'SEGAR', r, INK);
    drawFishPile(g, 2, -124, 62, r, INK);
  } else {
    drawFishBox(g, -38, 0, 86, 70, 0.02, 2, 'IKAN ASIN', r, INK);
    drawFishBox(g, -2, -70, 82, 54, -0.02, 1, 'BANDENG', r, INK);
    drawFishBox(g, 6, -124, 76, 46, 0.03, 0, 'SEGAR', r, INK);
    drawFishPile(g, -42, -66, 56, r, INK);
  }
  // spilled ice + water drip
  for (let i = 0; i < 5; i++) fillRR(g, -64 + r() * 128, -5 + r() * 4, 5 + r() * 5, 4 + r() * 4, 1.5, 'rgba(220,244,250,.8)', 'rgba(60,110,130,.6)', 1.2);
  fillEll(g, 0, -1, 72, 8, 'rgba(15,45,60,.23)');
}

function drawBollard(g, p, r) {
  const INK = '#041019';
  const v = (p.variant || 0) % 2;
  shadowBlob(g, 0, 50, 12, 0.5);
  // concrete plinth
  fillRR(g, -42, -17, 84, 18, 6, linGrad(g, 0, -17, 0, 0, [[0, '#4c6570'], [1, '#223842']]), INK, 4.5);
  g.save(); g.beginPath(); g.rect(-40, -11, 80, 8); g.clip(); g.fillStyle = '#c6962f'; g.fillRect(-42, -11, 84, 8);
  for (let x = -50; x < 46; x += 16) fillPoly(g, [[x, -3], [x + 7, -3], [x + 15, -11], [x + 8, -11]], '#14242d'); g.restore();
  // iron bollard
  fillRR(g, -16, -76, 32, 62, 9, linGrad(g, -16, 0, 16, 0, [[0, '#182830'], [0.35, '#48616e'], [0.62, '#2a414d'], [1, '#0e1a21']]), INK, 4.8);
  fillRR(g, -37, -90, 74, 26, 11, linGrad(g, 0, -92, 0, -64, [[0, '#5a7480'], [0.45, '#2e4652'], [1, '#12222b']]), INK, 4.8);
  fillCirc(g, -37, -77, 12, '#334b57', INK, 4.2);
  fillCirc(g, 37, -77, 12, '#334b57', INK, 4.2);
  // y-shaped horns
  fillPoly(g, [[-28, -86], [-34, -96], [-24, -96], [-19, -88]], '#48616e', INK, 3.5);
  fillPoly(g, [[28, -86], [34, -96], [24, -96], [19, -88]], '#48616e', INK, 3.5);
  // yellow band + rust
  fillRR(g, -17, -54, 34, 10, 3, '#d2a032', INK, 2.8);
  fillEll(g, 12, -30, 8, 12, 'rgba(180,88,40,.5)');
  fillEll(g, -22, -80, 8, 5, 'rgba(180,88,40,.45)');
  strokeLine(g, -9, -70, -9, -58, 'rgba(255,235,200,.4)', 2.5);
  fillCirc(g, -28, -4, 2.5, '#8ba3ae', INK, 1.5); fillCirc(g, 28, -4, 2.5, '#8ba3ae', INK, 1.5);
  // rope wraps
  g.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    g.beginPath(); g.ellipse(0, -46 + i * 7, 20, 5.5, 0.08, 0.1, Math.PI - 0.1);
    g.strokeStyle = INK; g.lineWidth = 7.5; g.stroke();
    g.strokeStyle = i % 2 ? '#b08e60' : '#c4a274'; g.lineWidth = 4.6; g.stroke();
  }
  if (v === 1) {
    // trailing rope
    g.beginPath(); g.moveTo(14, -30); g.quadraticCurveTo(48, -8, 78, -12);
    g.strokeStyle = INK; g.lineWidth = 8; g.stroke(); g.strokeStyle = '#bd9b6d'; g.lineWidth = 5; g.stroke();
    g.setLineDash([5, 8]); g.strokeStyle = 'rgba(60,40,24,.5)'; g.lineWidth = 2; g.stroke(); g.setLineDash([]);
  }
}

function drawRopeArc(g, cx, cy, rx, ry, a0, a1, main, hi, ink) {
  g.save(); g.lineCap = 'round';
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, a0, a1); g.strokeStyle = ink; g.lineWidth = 15; g.stroke();
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, a0, a1); g.strokeStyle = main; g.lineWidth = 10.5; g.stroke();
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, a0, a1); g.strokeStyle = hi; g.lineWidth = 3.2; g.setLineDash([7, 11]); g.stroke();
  g.setLineDash([]); g.restore();
}
function drawRopeCoil(g, p, r) {
  const INK = '#041019';
  const v = (p.variant || 0) % 2;
  shadowBlob(g, 0, 82, 16, 0.45);
  // wet shadow
  fillEll(g, 0, -2, 70, 14, 'rgba(6,20,30,.35)');
  // back half arcs then front half for layered coil look
  const main = '#bd9a6b', hi = '#e2c495';
  // trailing end
  g.lineCap = 'round';
  g.beginPath(); g.moveTo(v ? -50 : 56, -16);
  g.bezierCurveTo(v ? -86 : 90, -12, v ? -92 : 94, -36, v ? -66 : 66, -34);
  g.strokeStyle = INK; g.lineWidth = 15; g.stroke(); g.strokeStyle = main; g.lineWidth = 10.5; g.stroke();
  g.setLineDash([6, 10]); g.strokeStyle = hi; g.lineWidth = 3; g.stroke(); g.setLineDash([]);
  // coil loops (stack from outer to inner)
  drawRopeArc(g, 0, -20, 54, 19, 0, TAU, '#a98659', '#d4b486', INK);
  drawRopeArc(g, -2, -27, 48, 17, 0, TAU, main, hi, INK);
  drawRopeArc(g, 2, -34, 38, 14, 0, TAU, '#b39062', '#d9ba8c', INK);
  drawRopeArc(g, 0, -40, 27, 10.5, 0, TAU, main, hi, INK);
  drawRopeArc(g, 0, -45, 15, 6, 0, TAU, '#a98659', '#d4b486', INK);
  // loose inner end curling up
  strokePath(g, [[10, -46], [26, -54], [24, -66], [14, -70]], INK, 11);
  strokePath(g, [[10, -46], [26, -54], [24, -66], [14, -70]], main, 7);
  // braid ticks
  g.strokeStyle = 'rgba(70,45,25,.4)'; g.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU, ex = Math.cos(a) * 48, ey = -27 + Math.sin(a) * 17;
    strokeLine(g, ex - 3, ey - 3, ex + 3, ey + 3, 'rgba(70,45,25,.4)', 2);
  }
  if (v === 1) {
    // small orange buoy attached
    fillCirc(g, -62, -30, 15, linGrad(g, -74, -42, -50, -16, [[0, '#ffb057'], [0.6, '#d86d24'], [1, '#8c3a16']]), INK, 4);
    fillRR(g, -66, -34, 26, 7, 3, '#f0dfc0', INK, 2.5);
    strokeLine(g, -52, -22, -32, -28, INK, 5.5); strokeLine(g, -52, -22, -32, -28, main, 3);
  }
}

function drawForklift(g, p, r) {
  const INK = '#041019';
  const dir = (p.variant || 0) % 2 === 1 ? -1 : 1;
  shadowBlob(g, 0, 104, 17, 0.52);
  g.save();
  if (dir < 0) g.scale(-1, 1);
  // wheels
  for (const [wx, wy, wr] of [[-34, -30, 30], [52, -24, 24]]) {
    fillCirc(g, wx, wy, wr, '#12212a', INK, 5);
    fillCirc(g, wx, wy, wr * 0.56, '#5a6a70', INK, 3.5);
    fillCirc(g, wx, wy, wr * 0.24, '#c9a45a', INK, 3);
    fillCirc(g, wx, wy, wr * 0.1, INK);
  }
  // forks
  fillRR(g, -126, -22, 78, 9, 3, linGrad(g, 0, -22, 0, -13, [[0, '#93a5ab'], [1, '#3f5159']]), INK, 3.8);
  fillRR(g, -126, -42, 76, 9, 3, linGrad(g, 0, -42, 0, -33, [[0, '#7b8e95'], [1, '#33444c']]), INK, 3.8);
  fillPoly(g, [[-50, -42], [-40, -42], [-40, -13], [-50, -13]], '#5d7078', INK, 3.5);
  // mast rails
  for (const mx of [-72, -56]) {
    fillRR(g, mx, -178, 11, 172, 3, linGrad(g, mx, 0, mx + 11, 0, [[0, '#142a35'], [0.45, '#416171'], [1, '#0c1b24']]), INK, 4.2);
  }
  strokeLine(g, -74, -150, -54, -150, INK, 6); strokeLine(g, -74, -150, -54, -150, '#3d5c6a', 3);
  strokeLine(g, -74, -54, -54, -54, INK, 6); strokeLine(g, -74, -54, -54, -54, '#3d5c6a', 3);
  // body
  fillRR(g, -62, -98, 150, 62, 13, linGrad(g, 0, -98, 0, -36, [[0, '#f0b53a'], [0.5, '#d39122'], [1, '#8d5a16']]), INK, 5.5);
  fillRR(g, 66, -84, 30, 48, 8, '#3a4a52', INK, 4.5); // counterweight
  // hazard stripe rear
  g.save(); g.beginPath(); g.rect(68, -46, 28, 10); g.clip(); g.fillStyle = '#d7a530'; g.fillRect(64, -46, 36, 10);
  for (let x = 64; x < 100; x += 12) fillPoly(g, [[x, -36], [x + 6, -36], [x + 16, -46], [x + 10, -46]], '#14222a'); g.restore();
  // hood + seat + steering
  fillRR(g, 8, -120, 44, 26, 6, '#c68a22', INK, 4.5);
  fillRR(g, 20, -144, 28, 26, 6, '#223039', INK, 4.2);
  fillRR(g, 44, -164, 14, 48, 5, '#24343e', INK, 4);
  strokeLine(g, 0, -128, -12, -146, INK, 6); strokeLine(g, 0, -128, -12, -146, '#3e5562', 3);
  strokeLine(g, -24, -148, -2, -142, INK, 7);
  // overhead guard
  fillRR(g, -46, -178, 104, 10, 4, '#1b3442', INK, 4.5);
  for (const px of [-40, 4, 50]) { fillRR(g, px - 4, -172, 8, 60, 3, '#1b3442', INK, 3.8); }
  fillPoly(g, [[-46, -178], [-64, -160], [-58, -156], [-38, -172]], '#1b3442', INK, 4);
  // beacon + headlight
  fillRR(g, 2, -198, 16, 22, 5, '#1c323e', INK, 3.8);
  fillEll(g, 10, -200, 12, 13, '#ffb347', INK, 3.5);
  fillRR(g, -68, -134, 10, 18, 4, '#ffe19a', INK, 3.2);
  // side decal (counter-mirrored when facing right)
  g.save(); g.translate(30, -67); g.scale(dir, 1);
  label(g, 'APBN', 0, 0, { size: 22, fill: 'rgba(56,32,10,.78)', font: FONT_DISPLAY });
  g.restore();
  fillRR(g, -62, -80, 150, 5, 2, 'rgba(255,230,160,.25)');
  // grime & dents
  fillEll(g, 38, -44, 24, 8, 'rgba(40,24,12,.3)');
  fillEll(g, -38, -78, 13, 6, 'rgba(160,88,40,.45)');
  g.restore();
}
function fxForklift(g, p, t) {
  const dir = (p.variant || 0) % 2 === 1 ? -1 : 1;
  const ph = (p.seed || 1) * 1.7 + p.x * 0.02;
  const b = 0.55 + 0.45 * Math.sin(t * 4.4 + ph);
  g.save(); g.globalCompositeOperation = 'lighter';
  glowDot(g, 10 * dir, -202, 34, '#ffb347', 0.25 + b * 0.5);
  glowDot(g, -66 * dir, -126, 28, '#ffe19a', 0.26 + 0.05 * Math.sin(t * 6 + ph));
  g.restore();
}

// Boat is dynamic (bobbing + waving flag + lanterns).
function drawBoat(g, p, t) {
  const INK = '#041019';
  const v = (p.variant || 0) % 2;
  const ph = (p.seed || 1) * 1.4 + p.x * 0.01;
  const bob = Math.sin(t * 1.15 + ph) * 4.5;
  const tilt = Math.sin(t * 0.9 + ph * 1.3) * 0.018;
  const dir = v === 1 ? -1 : 1;
  const hullA = v === 0 ? '#1c5560' : '#7c2c25';
  const hullB = v === 0 ? '#0c2f3a' : '#3e1418';
  g.save();
  // water contact shadow / reflection (stays at base)
  fillEll(g, 0, 2, 200, 24, 'rgba(2,10,18,.5)');
  g.strokeStyle = 'rgba(140,225,235,.28)'; g.lineWidth = 3.5; g.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const ry = 12 + i * 8, off = Math.sin(t * 1.6 + i + ph) * 8;
    g.beginPath(); g.ellipse(off, ry, 170 - i * 22, 8 + i * 2, 0, 0.2, Math.PI - 0.2); g.stroke();
  }
  g.translate(0, bob); g.rotate(tilt);
  if (dir < 0) g.scale(-1, 1);
  // rigging lines
  g.strokeStyle = 'rgba(20,30,36,.85)'; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(-10, -210); g.lineTo(-176, -70); g.stroke();
  g.beginPath(); g.moveTo(-10, -210); g.lineTo(178, -64); g.stroke();
  g.beginPath(); g.moveTo(-10, -180); g.lineTo(48, -98); g.stroke();
  // hull
  g.beginPath();
  g.moveTo(-206, -94); g.quadraticCurveTo(-170, -70, -132, -52); g.lineTo(-84, -20);
  g.quadraticCurveTo(-30, 6, 60, 8); g.quadraticCurveTo(130, 4, 182, -42);
  g.quadraticCurveTo(202, -64, 212, -100); g.lineTo(186, -80); g.quadraticCurveTo(140, -58, 60, -52);
  g.lineTo(-112, -62); g.quadraticCurveTo(-160, -74, -190, -108); g.closePath();
  g.fillStyle = linGrad(g, 0, -100, 0, 12, [[0, hullA], [0.6, hullB], [1, '#071722']]); g.fill();
  g.strokeStyle = INK; g.lineWidth = 5.5; g.lineJoin = 'round'; g.stroke();
  // hull stripes + planks
  g.save();
  g.beginPath();
  g.moveTo(-206, -94); g.quadraticCurveTo(-170, -70, -132, -52); g.lineTo(-84, -20);
  g.quadraticCurveTo(-30, 6, 60, 8); g.quadraticCurveTo(130, 4, 182, -42);
  g.quadraticCurveTo(202, -64, 212, -100); g.lineTo(186, -80); g.quadraticCurveTo(140, -58, 60, -52);
  g.lineTo(-112, -62); g.quadraticCurveTo(-160, -74, -190, -108); g.closePath();
  g.clip();
  g.strokeStyle = 'rgba(230,196,120,.75)'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(-200, -86); g.quadraticCurveTo(-40, -28, 204, -86); g.stroke();
  g.strokeStyle = 'rgba(200,50,43,.8)'; g.lineWidth = 7;
  g.beginPath(); g.moveTo(-196, -72); g.quadraticCurveTo(-30, -10, 200, -70); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2.5;
  for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(-190, -60 + k * 16); g.quadraticCurveTo(-30, -4 + k * 15, 198, -52 + k * 12); g.stroke(); }
  g.fillStyle = 'rgba(130,220,235,.1)';
  fillPoly(g, [[-180, -70], [-90, -46], [-110, 22], [-200, -30]], 'rgba(130,220,235,.1)');
  g.restore();
  // name plate (counter-mirrored when boat faces right)
  g.save(); g.translate(-104, -34); g.rotate(-0.06); g.scale(dir, 1);
  label(g, v === 0 ? 'LINTAH 07' : 'REBUTAN 02', 0, 0, { size: 19, fill: '#f0dfc0', stroke: INK, lw: 4, font: FONT_COND });
  g.restore();
  // gunwale trim
  strokePath(g, [[-112, -62], [60, -52], [186, -80]], '#d9a441', 5);
  // deck structures
  fillRR(g, -86, -74, 62, 26, 5, '#6b452a', INK, 4); // fore deck crate
  fillRR(g, -74, -92, 38, 22, 4, '#8a5c36', INK, 3.5);
  // cabin
  fillRR(g, 46, -136, 112, 92, 8, linGrad(g, 0, -136, 0, -44, [[0, '#26606b'], [0.55, '#15414e'], [1, '#0b2632']]), INK, 5.5);
  // cabin roof
  fillPoly(g, [[34, -134], [48, -158], [166, -158], [180, -134]], linGrad(g, 0, -158, 0, -134, [[0, '#3f7a86'], [1, '#1c4a58']]), INK, 5);
  for (let i = 0; i < 5; i++) strokeLine(g, 58 + i * 24, -154, 54 + i * 26, -136, 'rgba(170,225,235,.18)', 2.5);
  // lit window
  fillRR(g, 78, -120, 46, 34, 4, '#ffca6a', INK, 3.8);
  strokeLine(g, 101, -120, 101, -86, INK, 3.5); strokeLine(g, 78, -103, 124, -103, INK, 3);
  fillRectSafe(g, 80, -118, 16, 12, 'rgba(255,246,214,.35)');
  // door + life ring
  fillRR(g, 134, -112, 18, 62, 3, '#0c2b37', INK, 3.5);
  g.beginPath(); g.arc(58, -74, 13, 0, TAU); g.strokeStyle = INK; g.lineWidth = 10; g.stroke();
  g.strokeStyle = '#e9dcc0'; g.lineWidth = 6; g.stroke();
  g.strokeStyle = '#c8322b'; g.lineWidth = 6; g.setLineDash([5, 9]); g.stroke(); g.setLineDash([]);
  // deck lantern at stern post
  fillRR(g, 168, -150, 8, 78, 3, '#5b3a24', INK, 3.5);
  strokeLine(g, 172, -148, 196, -160, INK, 5); strokeLine(g, 172, -148, 196, -160, '#8c6238', 2.5);
  strokeLine(g, 196, -160, 196, -140, '#201512', 2.5);
  fillEll(g, 196, -128, 11, 14, '#ffb347', INK, 3.5);
  fillRR(g, 190, -144, 12, 5, 2, '#7a3a22', INK, 2.4);
  // mast + boom
  fillPoly(g, [[-16, -50], [-7, -50], [-4, -222], [-13, -222]], linGrad(g, -16, 0, -4, 0, [[0, '#3d271a'], [0.55, '#9a6a3e'], [1, '#2e1c15']]), INK, 4.8);
  strokeLine(g, -10, -176, 92, -206, INK, 8); strokeLine(g, -10, -176, 92, -206, '#8a5c36', 4);
  fillCirc(g, -9, -224, 6, '#d9a441', INK, 3);
  // flag (waving)
  const fw = Math.sin(t * 3.1 + ph), fw2 = Math.sin(t * 3.1 + ph + 1.1);
  g.beginPath();
  g.moveTo(-6, -216);
  g.quadraticCurveTo(30, -226 + fw * 8, 72, -214 + fw2 * 12);
  g.lineTo(70, -190 + fw2 * 12);
  g.quadraticCurveTo(30, -198 + fw * 8, -6, -184); g.closePath();
  g.fillStyle = '#c8322b'; g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke();
  g.beginPath();
  g.moveTo(-6, -200 + fw * 3);
  g.quadraticCurveTo(30, -210 + fw * 7, 70, -202 + fw2 * 11);
  g.lineTo(70, -190 + fw2 * 12);
  g.quadraticCurveTo(30, -198 + fw * 8, -6, -184); g.closePath();
  g.fillStyle = '#f0dfc0'; g.fill(); g.strokeStyle = INK; g.lineWidth = 3.5; g.stroke();
  // hanging nets / fenders
  for (const fx of [-140, -60, 12]) {
    strokeLine(g, fx, -58, fx, -30, '#1c2c34', 2.5);
    fillEll(g, fx, -20, 9, 13, '#1e2b31', INK, 3.5);
    fillEll(g, fx, -20, 4, 7, '#3a4d54');
  }
  // bow post & anchor chain hint
  strokePath(g, [[-190, -108], [-202, -126], [-194, -140]], INK, 6);
  fillCirc(g, -194, -142, 6, '#d9a441', INK, 3);
  // deck clutter: coiled rope + bucket
  g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.ellipse(20, -62, 20, 7, 0, 0, TAU); g.stroke();
  g.strokeStyle = '#bd9a6b'; g.lineWidth = 4; g.stroke();
  fillRR(g, 8, -96, 22, 24, 4, '#3f6d7c', INK, 3.8);
  g.restore();
  // water glow + lantern glint (untransformed, using bob)
  g.save();
  g.globalCompositeOperation = 'lighter';
  const gx = 196 * dir;
  glowDot(g, gx, -128 + bob, 46, '#ffb347', 0.36 + 0.1 * Math.sin(t * 5.2 + ph));
  glowDot(g, 100 * dir, -103 + bob, 54, '#ffb85c', 0.16 + 0.04 * Math.sin(t * 2 + ph));
  glowDot(g, 0, 4, 150, '#37e6e0', 0.06 + 0.03 * Math.sin(t * 1.2 + ph));
  g.restore();
  g.restore();
}
function fillRectSafe(g, x, y, w, h, fill) { g.save(); g.fillStyle = fill; g.fillRect(x, y, w, h); g.restore(); }

// ---------------------------------------------------------------------------
// STAGE 3 PROP RENDERERS — MENARA ANGGARAN
// ---------------------------------------------------------------------------
const INK3 = '#120a0c';
function goldH(g, x0, x1) {
  return linGrad(g, x0, 0, x1, 0, [[0, '#8a5817'], [0.22, '#e0a334'], [0.5, '#ffe08a'], [0.72, '#f6b93b'], [1, '#8f5c18']]);
}
function goldV(g, y0, y1) {
  return linGrad(g, 0, y0, 0, y1, [[0, '#ffe6a0'], [0.28, '#f8bc40'], [0.68, '#d89426'], [1, '#7e4e13']]);
}
function obsidianV(g, y0, y1) {
  return linGrad(g, 0, y0, 0, y1, [[0, '#2a2138'], [0.55, '#17121f'], [1, '#0a0710']]);
}

function drawPillar(g, p, r) {
  const INK = INK3;
  const v = (p.variant || 0) % 2;
  shadowBlob(g, 0, 82, 21, 0.55);
  // stepped base
  fillRR(g, -76, -25, 152, 25, 6, linGrad(g, 0, -25, 0, 0, [[0, '#241c31'], [1, '#0a0710']]), INK, 5.5);
  fillRR(g, -64, -46, 128, 24, 5, obsidianV(g, -46, -22), INK, 5);
  strokeLine(g, -58, -41, 58, -41, 'rgba(246,185,59,.75)', 3);
  fillRR(g, -56, -62, 112, 18, 5, goldH(g, -56, 56), INK, 5);
  fillEll(g, 0, -62, 52, 11, '#c98c25', INK, 4.2);
  fillEll(g, 0, -64, 44, 8, goldH(g, -44, 44), null);
  // shaft
  const shaftTop = -392, shaftBot = -64;
  fillRR(g, -40, shaftTop, 80, shaftBot - shaftTop, 5, goldH(g, -40, 40), INK, 5.5);
  // fluting
  for (let x = -34; x <= 34; x += 11.3) {
    strokeLine(g, x, shaftTop + 8, x, shaftBot - 8, 'rgba(84,46,10,.34)', 4.5);
    strokeLine(g, x + 3.6, shaftTop + 8, x + 3.6, shaftBot - 8, 'rgba(255,238,184,.38)', 2.2);
  }
  // carved batik bands
  const band = (by, bh, bg) => {
    fillRR(g, -43, by, 86, bh, 4, bg, INK, 4.2);
    const cy = by + bh / 2;
    fillCirc(g, 0, cy, bh * 0.34, '#f6b93b', '#3a220c', 2.2);
    for (const sx of [-28, 28]) kawungMotif(g, sx, cy, bh * 0.33, '#d9a441', '#3a220c', '#8e1b1b', '#ffd97a', 1.8, Math.PI / 4);
    fillCirc(g, -36, cy, 2.6, '#ffe08a'); fillCirc(g, 36, cy, 2.6, '#ffe08a');
  };
  band(-164, 46, '#3f1220');
  band(-330, 44, '#1c1528');
  // crimson gems on bands
  fillEll(g, 0, -141, 7, 10, '#e23b2e', INK, 2.6); fillCirc(g, -2, -144, 2.4, 'rgba(255,226,180,.85)');
  // cracks / wear
  for (let i = 0; i < 4; i++) crackLine(g, -20 + r() * 40, -110 - r() * 180, 26 + r() * 30, r() * TAU, r, 'rgba(60,32,8,.5)', 1.8);
  // capital
  fillRR(g, -48, -404, 96, 15, 5, goldH(g, -48, 48), INK, 5);
  g.beginPath();
  g.moveTo(-42, -404); g.quadraticCurveTo(-62, -428, -76, -448); g.lineTo(-90, -462); g.lineTo(-88, -492);
  g.lineTo(88, -492); g.lineTo(90, -462); g.lineTo(76, -448); g.quadraticCurveTo(62, -428, 42, -404); g.closePath();
  g.fillStyle = goldH(g, -90, 90); g.fill(); g.strokeStyle = INK; g.lineWidth = 5.5; g.lineJoin = 'round'; g.stroke();
  // acanthus leaves
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      g.save(); g.scale(s, 1);
      fillPoly(g, [[16 + k * 16, -408], [22 + k * 16, -440 - k * 4], [34 + k * 14, -456], [34 + k * 15, -432 - k * 3], [24 + k * 16, -410]], k % 2 ? '#ffd36a' : '#e2a12e', 'rgba(70,38,8,.75)', 2.4);
      g.restore();
    }
    // volutes
    g.beginPath(); g.arc(s * 66, -472, 16, 0, TAU); g.fillStyle = '#e8aa35'; g.fill(); g.strokeStyle = INK; g.lineWidth = 4.5; g.stroke();
    g.beginPath(); g.arc(s * 66, -472, 9, 0.5, 5.2); g.strokeStyle = '#5c360d'; g.lineWidth = 3; g.stroke();
    fillCirc(g, s * 66, -472, 3.5, '#8e1b1b');
  }
  kawungMotif(g, 0, -452, 26, '#ffd36a', '#56300c', '#8e1b1b', '#ffe08a', 2.6, 0);
  // abacus
  fillRR(g, -82, -510, 164, 20, 5, obsidianV(g, -510, -490), INK, 5.2);
  strokeLine(g, -76, -505, 76, -505, 'rgba(246,185,59,.85)', 2.8);
  for (const sx of [-66, -44, 44, 66]) fillCirc(g, sx, -499, 3, '#f6b93b', INK, 1.4);
  // crown finials
  fillPoly(g, [[-48, -510], [-32, -530], [-18, -510]], '#e8aa35', INK, 4);
  fillPoly(g, [[-15, -510], [0, -538], [15, -510]], '#ffd36a', INK, 4);
  fillPoly(g, [[18, -510], [32, -530], [48, -510]], '#e8aa35', INK, 4);
  fillCirc(g, 0, -516, 5.5, '#e23b2e', INK, 2.4);
  // variant 1: chipped broken capital piece
  if (v === 1) {
    fillPoly(g, [[46, -492], [90, -492], [90, -454], [70, -462], [62, -446], [48, -466], [36, -472]], '#17121f', INK, 4.5);
    fillPoly(g, [[52, -488], [86, -488], [82, -468], [64, -462], [52, -472]], 'rgba(255,211,106,.25)');
    crackLine(g, 70, -368, 54, 1.9, r, 'rgba(40,20,6,.75)', 3);
    crackLine(g, 36, -492, 40, 1.2, r, 'rgba(30,15,5,.75)', 2.6);
  }
}

function drawGoldCoin(g, cx, cy, rx, ry, rot, ink = '#4b2e0b') {
  fillEll(g, cx, cy + ry * 0.45, rx * 1.04, ry * 1.02, 'rgba(0,0,0,.35)', null, 0, rot);
  fillEll(g, cx, cy, rx, ry, '#d18d22', ink, Math.max(1.4, rx * 0.17), rot);
  fillEll(g, cx - rx * 0.05, cy - ry * 0.16, rx * 0.82, ry * 0.76, '#f6b93b', null, 0, rot);
  fillEll(g, cx - rx * 0.22, cy - ry * 0.32, rx * 0.36, ry * 0.3, '#ffe08a', null, 0, rot);
}
function drawGoldBar(g, x, y, w, h, rot, ink = INK3) {
  g.save(); g.translate(x, y); g.rotate(rot || 0);
  // top face
  fillPoly(g, [[-w * 0.4, -h], [w * 0.4, -h], [w * 0.52, -h * 0.42], [-w * 0.52, -h * 0.42]], '#ffe08a', ink, 3.4);
  fillPoly(g, [[-w * 0.52, -h * 0.42], [w * 0.52, -h * 0.42], [w * 0.58, 0], [-w * 0.58, 0]], linGrad(g, -w * 0.55, 0, w * 0.55, 0, [[0, '#b97a1f'], [0.4, '#f6b93b'], [0.7, '#ffe08a'], [1, '#a86a18']]), ink, 3.6);
  fillPoly(g, [[-w * 0.3, -h * 0.86], [w * 0.3, -h * 0.86], [w * 0.38, -h * 0.56], [-w * 0.38, -h * 0.56]], 'rgba(255,250,220,.55)');
  label(g, '24K', 0, -h * 0.24, { size: Math.max(8, h * 0.34), fill: 'rgba(90,50,10,.78)', font: FONT_COND });
  g.restore();
}
function drawGoldpile(g, p, r) {
  const INK = INK3;
  const v = (p.variant || 0) % 3;
  shadowBlob(g, 0, 128, 24, 0.55);
  // pile mound silhouette
  const mound = () => {
    g.beginPath();
    g.moveTo(-122, -4);
    g.bezierCurveTo(-118, -46, -86, -86, -38, -108);
    g.bezierCurveTo(-18, -140, 20, -146, 44, -112);
    g.bezierCurveTo(86, -96, 120, -50, 124, -4);
    g.closePath();
  };
  mound(); g.fillStyle = linGrad(g, 0, -140, 0, 0, [[0, '#ffe08a'], [0.4, '#f0ad36'], [0.8, '#b8761e'], [1, '#7a4c12']]); g.fill();
  g.strokeStyle = INK; g.lineWidth = 5.5; g.lineJoin = 'round'; g.stroke();
  g.save(); mound(); g.clip();
  // layered coin rows
  for (let row = 0; row < 6; row++) {
    const yy = -12 - row * 20;
    for (let col = -5; col <= 5; col++) {
      const cx = col * 23 + (row % 2) * 11 + (r() - 0.5) * 5, cy = yy + (r() - 0.5) * 5;
      if (r() < 0.16) continue;
      drawGoldCoin(g, cx, cy, 11 + r() * 2, 5 + r() * 1.2, (r() - 0.5) * 0.5);
    }
  }
  // shading overlay
  g.fillStyle = linGrad(g, 0, -146, 0, 0, [[0, 'rgba(255,240,190,.22)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(30,14,6,.4)']]);
  g.fillRect(-140, -150, 280, 160);
  g.restore();
  // top treasure pieces per variant
  if (v === 0) {
    drawGoldBar(g, -36, -126, 68, 34, -0.14);
    drawGoldBar(g, 32, -138, 72, 36, 0.1);
    drawGoldBar(g, 2, -168, 64, 32, 0.02);
    fillEll(g, -56, -70, 16, 12, '#e23b2e', INK, 3.2, -0.3); // ruby
    fillCirc(g, -59, -73, 4, 'rgba(255,230,200,.7)');
  } else if (v === 1) {
    // treasure chalice + bars
    drawGoldBar(g, -48, -110, 66, 33, 0.2);
    drawGoldBar(g, 36, -104, 64, 32, -0.16);
    // chalice
    g.save(); g.translate(0, -110);
    fillPoly(g, [[-30, -44], [30, -44], [14, -16], [-14, -16]], goldH(g, -30, 30), INK, 3.8);
    fillEll(g, 0, -44, 30, 8, '#ffe08a', INK, 3.5);
    fillEll(g, 0, -44, 22, 5, '#8e1b1b');
    fillRR(g, -5, -16, 10, 20, 3, goldH(g, -5, 5), INK, 3.2);
    fillEll(g, 0, 5, 22, 7, goldH(g, -22, 22), INK, 3.5);
    fillCirc(g, -2, -37, 3.5, '#ff6d5c'); fillCirc(g, 7, -40, 3, '#ffd97a'); fillCirc(g, -10, -41, 2.5, '#4bd6e6');
    g.restore();
  } else {
    // small sack with APBN + bars
    g.save(); g.translate(10, -96);
    g.beginPath(); g.moveTo(-22, -46); g.bezierCurveTo(-56, -30, -54, 8, 0, 10); g.bezierCurveTo(54, 8, 56, -30, 22, -46); g.closePath();
    g.fillStyle = linGrad(g, -45, -50, 45, 10, [[0, '#e6cb98'], [0.55, '#b99863'], [1, '#7c603a']]); g.fill(); g.strokeStyle = INK; g.lineWidth = 4.2; g.stroke();
    fillPoly(g, [[-24, -46], [-20, -66], [-8, -54], [0, -70], [8, -54], [20, -66], [24, -46]], '#d3b782', INK, 3.8);
    strokeLine(g, -23, -44, 23, -44, '#c8322b', 5);
    label(g, 'APBN', 0, -16, { size: 21, fill: '#4a2c12', font: FONT_DISPLAY });
    g.restore();
    drawGoldBar(g, -58, -98, 58, 30, -0.2);
  }
  // scattered base coins
  for (let i = 0; i < 9; i++) {
    const cx = -108 + r() * 216, cy = -6 + r() * 5;
    if (Math.abs(cx) < 80 && r() < 0.4) continue;
    drawGoldCoin(g, cx, cy, 10 + r() * 2, 4.6 + r(), r() * 0.6);
  }
  // sparkle dots baked
  for (const [sx, sy] of [[-58, -120], [40, -148], [74, -80], [-84, -56]]) spark(g, sx, sy, 7, '#fff2c0', 0.8);
}
function fxGoldpile(g, p, t) {
  const ph = (p.seed || 1) * 1.3 + p.x * 0.02;
  const pts = [[-58, -122], [42, -150], [76, -82], [-82, -58], [4, -106]];
  for (let i = 0; i < pts.length; i++) {
    const tw = Math.pow(Math.max(0, Math.sin(t * (1.2 + i * 0.27) + ph + i * 1.3)), 5);
    if (tw > 0.05) spark(g, pts[i][0], pts[i][1], (7 + i) * (0.6 + tw * 0.6), '#fff2c0', tw * 0.9);
  }
  g.save(); g.globalCompositeOperation = 'lighter';
  glowDot(g, 0, -76, 100, '#ffcf68', 0.06 + 0.03 * Math.sin(t * 1.4 + ph));
  g.restore();
}

function drawThrone(g, p, r) {
  const INK = INK3;
  shadowBlob(g, 0, 204, 34, 0.6);
  // plinth steps
  fillRR(g, -188, -20, 376, 20, 7, linGrad(g, 0, -20, 0, 0, [[0, '#2a1f36'], [1, '#09060e']]), INK, 6);
  strokeLine(g, -176, -16, 176, -16, 'rgba(246,185,59,.65)', 2.8);
  fillRR(g, -156, -46, 312, 28, 7, linGrad(g, 0, -46, 0, -18, [[0, '#30243e'], [1, '#0d0a15']]), INK, 5.5);
  strokeLine(g, -146, -42, 146, -42, 'rgba(246,185,59,.5)', 2.4);
  for (let x = -136; x <= 136; x += 34) fillPoly(g, [[x - 6, -34], [x, -28], [x + 6, -34], [x, -40]], 'rgba(226,174,74,.6)');
  // side crown wings
  for (const s of [-1, 1]) {
    g.save(); g.scale(s, 1);
    fillPoly(g, [[-96, -92], [-156, -122], [-196, -176], [-212, -248], [-172, -226], [-156, -284], [-124, -218], [-106, -264], [-92, -172]], linGrad(g, -212, 0, -92, 0, [[0, '#7a4c12'], [0.4, '#e0a334'], [0.72, '#ffd36a'], [1, '#9c661c']]), INK, 6);
    // wing engravings
    strokePath(g, [[-104, -112], [-150, -142], [-184, -204]], 'rgba(80,44,10,.65)', 4);
    strokePath(g, [[-114, -190], [-142, -226], [-164, -258]], 'rgba(255,238,184,.5)', 3);
    fillPoly(g, [[-150, -242], [-174, -302], [-134, -266]], '#f6b93b', INK, 4);
    fillPoly(g, [[-160, -184], [-148, -216], [-128, -190], [-143, -172]], '#8e1b1b', INK, 3.4);
    g.restore();
  }
  // main crown-shaped back
  const backPts = [
    [-116, -60], [-128, -150], [-114, -258], [-144, -322], [-88, -304], [-78, -372], [-42, -322],
    [0, -430], [42, -322], [78, -372], [88, -304], [144, -322], [114, -258], [128, -150], [116, -60],
  ];
  fillPoly(g, backPts, linGrad(g, 0, -430, 0, -60, [[0, '#ffe08a'], [0.32, '#f6b93b'], [0.74, '#c58a26'], [1, '#7a4c12']]), INK, 7);
  // back bevel highlight strip
  strokePath(g, [[-108, -188], [-112, -256], [-124, -296]], 'rgba(255,244,200,.55)', 4);
  strokePath(g, [[108, -188], [112, -256], [124, -296]], 'rgba(70,38,8,.45)', 4);
  // filigree curves on back
  for (const s of [-1, 1]) {
    g.save(); g.scale(s, 1);
    strokePath(g, [[-108, -96], [-108, -160], [-100, -228]], 'rgba(84,46,10,.6)', 4);
    kawungMotif(g, -81, -196, 21, '#8e1b1b', '#4a270a', '#ffd36a', '#8e1b1b', 2.6, 0);
    fillCirc(g, -96, -266, 5, '#8e1b1b', '#3a1e08', 2);
    fillCirc(g, -60, -332, 4.5, '#8e1b1b', '#3a1e08', 2);
    g.restore();
  }
  // central back cushion
  fillRR(g, -62, -292, 124, 190, 18, linGrad(g, 0, -292, 0, -102, [[0, '#c22d2d'], [0.55, '#8e1b1b'], [1, '#4e0e12']]), INK, 5.5);
  fillRR(g, -52, -282, 104, 170, 13, null, 'rgba(255,211,106,.7)', 3.2);
  // tufting buttons
  for (let iy = 0; iy < 5; iy++) {
    for (let ix = 0; ix < 3; ix++) {
      const bx = -30 + ix * 30 + (iy % 2 ? 8 : -8), by = -258 + iy * 34;
      if (Math.abs(bx) > 44) continue;
      fillCirc(g, bx, by, 4, '#e2ae4a', '#4b270c', 2);
      strokeLine(g, bx - 9, by - 7, bx - 2, by - 2, 'rgba(255,170,120,.25)', 2);
      strokeLine(g, bx + 9, by - 7, bx + 2, by - 2, 'rgba(255,170,120,.25)', 2);
    }
  }
  // central top ruby
  fillEll(g, 0, -332, 25, 33, radGrad(g, -6, -342, 2, 34, [[0, '#ffb199'], [0.35, '#e23b2e'], [0.8, '#8e1b1b'], [1, '#4a0d12']]), INK, 6);
  fillEll(g, 0, -332, 14, 21, null, 'rgba(255,220,160,.55)', 2.4);
  fillCirc(g, -7, -344, 5, 'rgba(255,240,220,.75)');
  // gold prongs around ruby
  for (const [px, py, ang] of [[-31, -322, -0.5], [31, -322, 0.5], [0, -374, 0], [-28, -354, -0.3], [28, -354, 0.3]]) {
    g.save(); g.translate(px, py); g.rotate(ang);
    fillPoly(g, [[-7, 8], [0, -14], [7, 8]], '#ffd36a', INK, 3.2);
    g.restore();
  }
  // armrest pedestals
  for (const s of [-1, 1]) {
    g.save(); g.scale(s, 1);
    fillRR(g, -164, -130, 62, 88, 11, goldH(g, -164, -102), INK, 5.5);
    strokePath(g, [[-148, -116], [-134, -92], [-122, -112], [-110, -84]], 'rgba(84,46,10,.65)', 4);
    fillRR(g, -176, -150, 86, 22, 10, linGrad(g, 0, -150, 0, -128, [[0, '#ffe08a'], [0.5, '#e8aa35'], [1, '#8a5817']]), INK, 5.2);
    // beast head on armrest front
    fillCirc(g, -158, -128, 18, goldH(g, -176, -140), INK, 4.2);
    fillPoly(g, [[-170, -142], [-176, -162], [-158, -150]], '#e8aa35', INK, 3.4);
    fillPoly(g, [[-150, -146], [-142, -164], [-136, -140]], '#e8aa35', INK, 3.4);
    fillEll(g, -158, -112, 15, 11, '#ffd36a', INK, 3.6);
    fillCirc(g, -158, -119, 4.2, '#e23b2e', INK, 2);
    fillCirc(g, -160, -120, 1.4, 'rgba(255,240,220,.8)');
    fillRR(g, -163, -106, 10, 9, 2, '#f0dfc0', INK, 2.2);
    g.restore();
  }
  // seat cushion
  fillRR(g, -108, -122, 216, 42, 15, linGrad(g, 0, -122, 0, -80, [[0, '#d03532'], [0.55, '#8e1b1b'], [1, '#4a0d11']]), INK, 5.5);
  fillRR(g, -98, -116, 196, 26, 10, null, 'rgba(255,211,106,.6)', 2.6);
  for (const bx of [-60, 0, 60]) fillCirc(g, bx, -102, 4.5, '#e2ae4a', '#4b270c', 2);
  // front apron
  fillRR(g, -122, -84, 244, 40, 8, linGrad(g, 0, -84, 0, -44, [[0, '#2c2038'], [1, '#110d19']]), INK, 5);
  strokeLine(g, -112, -78, 112, -78, 'rgba(246,185,59,.75)', 2.6);
  kawungMotif(g, 0, -62, 20, '#f6b93b', '#3a2008', '#e23b2e', '#ffe08a', 2.2, Math.PI / 4);
  for (const sx of [-70, 70]) fillPoly(g, [[sx - 13, -63], [sx, -74], [sx + 13, -63], [sx, -52]], '#e2ae4a', INK, 2.6);
  // tattered crimson drapes at seat sides
  fillPoly(g, [[-112, -86], [-138, -72], [-130, -42], [-118, -54], [-114, -34], [-102, -58]], '#7c1418', INK, 3.8);
  fillPoly(g, [[112, -86], [138, -72], [130, -42], [118, -54], [114, -34], [102, -58]], '#7c1418', INK, 3.8);
  // little gold feet on plinth
  for (const fx of [-146, 146]) { fillRR(g, fx - 20, -52, 40, 14, 5, goldH(g, fx - 20, fx + 20), INK, 4); }
  // baked glints
  spark(g, -46, -410, 9, '#fff2c0', 0.85);
  spark(g, 86, -356, 7, '#fff2c0', 0.7);
}
function fxThrone(g, p, t) {
  const ph = (p.seed || 1) * 1.4 + p.x * 0.015;
  const pulse = 0.6 + 0.4 * Math.sin(t * 2.2 + ph);
  g.save();
  g.globalCompositeOperation = 'lighter';
  // ruby glow
  glowDot(g, 0, -332, 62 + pulse * 14, '#ff4d2e', 0.26 + pulse * 0.22);
  fillEll(g, -7 + 4 * Math.sin(t * 1.7 + ph), -344, 5, 7, `rgba(255,225,190,${(0.3 + pulse * 0.3).toFixed(3)})`);
  // beast eyes
  for (const s of [-1, 1]) {
    glowDot(g, s * 158, -119, 15, '#ff4030', 0.4 + 0.3 * Math.sin(t * 3.1 + ph + s));
    glowDot(g, s * 158, -119, 34, '#ff6a30', 0.1);
  }
  // golden aura behind crown
  glowDot(g, 0, -280, 240, '#ffbf4d', 0.06 + 0.035 * Math.sin(t * 1.3 + ph));
  // rising embers
  for (let i = 0; i < 6; i++) {
    const k = ((t * 0.26 + i * 0.17 + ph * 0.13) % 1 + 1) % 1;
    const ex = (i % 2 ? 1 : -1) * (70 + i * 17) + Math.sin(t * 1.2 + i * 2 + ph) * 16;
    const ey = -130 - k * 260;
    g.fillStyle = `rgba(255,170,70,${((1 - k) * 0.65).toFixed(3)})`;
    fillCirc(g, ex, ey, 2.6 * (1 - k * 0.5) + 1, `rgba(255,170,70,${((1 - k) * 0.65).toFixed(3)})`);
  }
  g.restore();
}

function drawMoneyBag(g, p, r) {
  const INK = INK3;
  const v = (p.variant || 0) % 3;
  const text = ['APBN', 'BANSOS', 'PROYEK'][v];
  const pal = [
    ['#e0c38c', '#b4935f', '#7a603c'],
    ['#c2433a', '#7e2222', '#470f15'],
    ['#4f9187', '#245b5b', '#103236'],
  ][v];
  shadowBlob(g, 0, 96, 20, 0.55);
  // coins at base
  for (const [cx, cy] of [[-70, -6], [-52, -2], [62, -7], [78, -3], [40, -2]]) drawGoldCoin(g, cx, cy, 11, 4.8, cx * 0.01);
  // sack body
  const bodyPath = () => {
    g.beginPath();
    g.moveTo(-28, -176);
    g.bezierCurveTo(-54, -162, -90, -126, -90, -74);
    g.bezierCurveTo(-94, -24, -58, -2, 0, -2);
    g.bezierCurveTo(58, -2, 94, -24, 90, -74);
    g.bezierCurveTo(90, -126, 54, -162, 28, -176);
    g.closePath();
  };
  bodyPath();
  g.fillStyle = linGrad(g, -70, -180, 70, -10, [[0, pal[0]], [0.5, pal[1]], [1, pal[2]]]); g.fill();
  g.strokeStyle = INK; g.lineWidth = 5.5; g.lineJoin = 'round'; g.stroke();
  g.save(); bodyPath(); g.clip();
  // form shading
  g.fillStyle = linGrad(g, -90, 0, 90, 0, [[0, 'rgba(255,245,220,.25)'], [0.45, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.38)']]);
  g.fillRect(-100, -190, 200, 200);
  g.fillStyle = linGrad(g, 0, -60, 0, 0, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.35)']]);
  g.fillRect(-100, -62, 200, 62);
  // creases
  strokePath(g, [[-44, -164], [-64, -120], [-58, -64]], 'rgba(40,24,12,.35)', 4);
  strokePath(g, [[42, -162], [66, -118], [58, -58]], 'rgba(40,24,12,.35)', 4);
  strokePath(g, [[-30, -166], [-34, -110], [-18, -42]], 'rgba(255,240,210,.22)', 3.5);
  // weave dots
  speckle(g, r, -90, -176, 180, 174, 150, 'rgba(30,18,10,.16)', 'rgba(255,240,210,.12)', 2.4);
  // sewn patch
  fillRR(g, 48, -58, 30, 26, 4, v === 0 ? 'rgba(120,84,46,.55)' : 'rgba(255,220,150,.25)', 'rgba(20,12,10,.55)', 2.2);
  for (let k = 0; k < 4; k++) strokeLine(g, 51, -54 + k * 6, 75, -54 + k * 6, 'rgba(20,12,10,.35)', 1.6);
  g.restore();
  // neck rope + ruffled top
  const ruff = () => {
    g.beginPath();
    g.moveTo(-31, -178);
    g.lineTo(-42, -206); g.lineTo(-22, -196); g.lineTo(-8, -218); g.lineTo(6, -198); g.lineTo(22, -214); g.lineTo(28, -192); g.lineTo(42, -200); g.lineTo(31, -178);
    g.closePath();
  };
  ruff();
  g.fillStyle = linGrad(g, -40, -214, 40, -178, [[0, pal[0]], [1, pal[2]]]); g.fill();
  g.strokeStyle = INK; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke();
  // folds on ruffle
  for (const fx of [-22, -4, 14, 26]) strokeLine(g, fx * 0.5, -180, fx, -204, 'rgba(30,18,12,.4)', 3);
  // gold rope tie
  fillRR(g, -34, -188, 68, 14, 7, goldH(g, -34, 34), INK, 4.2);
  for (let k = -24; k <= 24; k += 12) strokeLine(g, k, -186, k + 5, -176, 'rgba(80,44,10,.6)', 2.5);
  // label
  const tc = v === 0 ? '#4a2c12' : '#ffe3a0';
  label(g, text, 0, -92, { size: text.length > 5 ? 36 : 52, font: FONT_DISPLAY, fill: tc, stroke: v === 0 ? 'rgba(255,240,205,.4)' : 'rgba(40,12,8,.8)', lw: 4 });
  strokeLine(g, -48, -62, 48, -62, v === 0 ? 'rgba(74,44,18,.6)' : 'rgba(255,227,160,.65)', 3.5);
  // coin emblem top
  drawGoldCoin(g, 0, -134, 17, 15, 0);
  // sparkling coins
  drawGoldCoin(g, -44, -8, 12, 5.2, -0.2);
  drawGoldCoin(g, 34, -5, 12, 5.2, 0.3);
  spark(g, 18, -166, 8, '#fff2c0', 0.8);
}
function fxMoneyBag(g, p, t) {
  const ph = (p.seed || 1) * 1.4 + p.x * 0.02;
  const tw = Math.pow(Math.max(0, Math.sin(t * 1.6 + ph)), 5);
  if (tw > 0.05) spark(g, 26, -178, 11 * (0.6 + tw * 0.5), '#fff2c0', tw * 0.9);
  g.save(); g.globalCompositeOperation = 'lighter';
  glowDot(g, 0, -60, 86, '#ffbf4d', 0.05 + 0.025 * Math.sin(t * 1.5 + ph));
  g.restore();
}

function drawBrazier(g, p, r) {
  const INK = INK3;
  const v = (p.variant || 0) % 2;
  shadowBlob(g, 0, 72, 17, 0.55);
  // tripod legs
  const legCol = goldH(g, -14, 14);
  for (const pts of [[[-20, -96], [-46, -54], [-54, -10]], [[20, -96], [46, -54], [54, -10]], [[0, -96], [8, -46], [2, -8]]]) {
    strokePath(g, pts, INK, 19); strokePath(g, pts, v === 0 ? legCol : linGrad(g, -20, 0, 20, 0, [[0, '#3c2c46'], [0.5, '#7c5c8e'], [1, '#2a1c34']]), 12);
    strokePath(g, pts.map(q => [q[0] - 2, q[1] - 1]), 'rgba(255,236,184,.4)', 2.6);
    const end = pts[pts.length - 1];
    fillEll(g, end[0], end[1] - 2, 13, 8, v === 0 ? '#e2a12e' : '#35273f', INK, 3.8);
  }
  // decorative cross ring
  strokeLine(g, -32, -54, 32, -54, INK, 9); strokeLine(g, -32, -54, 32, -54, '#c58a26', 5);
  // bowl
  g.beginPath();
  g.moveTo(-64, -122); g.quadraticCurveTo(-58, -80, 0, -78); g.quadraticCurveTo(58, -80, 64, -122); g.closePath();
  g.fillStyle = linGrad(g, 0, -122, 0, -78, [[0, '#3a2a4a'], [0.6, '#1a1324'], [1, '#0b0812']]); g.fill();
  g.strokeStyle = INK; g.lineWidth = 5.5; g.lineJoin = 'round'; g.stroke();
  // gold rim
  fillEll(g, 0, -122, 66, 16, goldH(g, -66, 66), INK, 5);
  fillEll(g, 0, -122, 54, 11, '#170e0f', INK, 3.5);
  // embossed kawung & studs on bowl
  kawungMotif(g, 0, -104, 15, '#c58a26', '#0e0810', v === 0 ? '#7b3fe4' : '#e23b2e', '#ffd36a', 2, Math.PI / 4);
  for (const sx of [-44, 44]) { fillCirc(g, sx, -110, 4, '#e2ae4a', INK, 1.8); fillPosDiamond(g, sx, -94, 5, '#e2ae4a', INK); }
  // glowing coals
  for (let i = 0; i < 7; i++) {
    const cx = -38 + i * 12.3, cy = -122 + (i % 2) * 3;
    fillCirc(g, cx, cy, 4.5, i % 3 === 0 ? '#ffd15c' : v === 0 ? '#b87aff' : '#ff7a25', null);
  }
  // baked warm rim light on bowl
  g.strokeStyle = v === 0 ? 'rgba(160,100,255,.4)' : 'rgba(255,150,60,.45)'; g.lineWidth = 3;
  g.beginPath(); g.ellipse(0, -121, 58, 12, 0, 0.15, Math.PI - 0.15); g.stroke();
}
function fillPosDiamond(g, x, y, r, fill, ink) {
  fillPoly(g, [[x, y - r], [x + r, y], [x, y + r], [x - r, y]], fill, ink, 1.8);
}
function fxBrazier(g, p, t) {
  const ph = (p.seed || 1) * 1.5 + p.x * 0.02;
  const v = (p.variant || 0) % 2;
  const flick = 0.86 + 0.14 * Math.sin(t * 6.8 + ph) * Math.sin(t * 2.9 + ph * 0.7);
  g.save(); g.globalCompositeOperation = 'lighter';
  glowDot(g, 0, -140, 130, v === 0 ? '#b05cff' : '#ff8a2f', 0.3 * flick);
  glowDot(g, 0, -130, 70, '#ffcf68', 0.2 * flick);
  g.restore();
  const s1 = Math.sin(t * 5.1 + ph) * 9, s2 = Math.cos(t * 6.4 + ph * 1.2) * 7, s3 = Math.sin(t * 4.3 + ph * 0.8) * 6;
  if (v === 0) {
    drawFlameTongue(g, -18, -124, 44, 82 + s2, -8 + s1, 'rgba(120,62,226,.88)');
    drawFlameTongue(g, 20, -124, 40, 74 - s2, 9 + s3, 'rgba(142,74,245,.88)');
    drawFlameTongue(g, 2, -126, 54, 104 + s1 * 0.8, s1 * 0.7, '#9a4ff0');
    drawFlameTongue(g, 0, -126, 40, 80 + s2, s2 * 0.6, '#ff9c2c');
    drawFlameTongue(g, -2, -127, 27, 60 + s3, s1 * 0.4, '#ffd15c');
    drawFlameTongue(g, 0, -128, 13, 38 + s2 * 0.5, s1 * 0.2, '#fff4c2');
  } else {
    drawFlameTongue(g, -18, -124, 44, 78 + s2, -8 + s1, '#d93a1a');
    drawFlameTongue(g, 20, -124, 40, 68 - s2, 9 + s3, '#e7521e');
    drawFlameTongue(g, 0, -126, 56, 98 + s1 * 0.8, s1 * 0.7, '#f06a1f');
    drawFlameTongue(g, 2, -126, 40, 78 + s2, s2 * 0.6, '#ff9c2c');
    drawFlameTongue(g, 0, -127, 25, 56 + s3, s1 * 0.4, '#ffd15c');
    drawFlameTongue(g, 0, -128, 12, 36 + s2 * 0.5, s1 * 0.2, '#fff4c2');
  }
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const k = ((t * 0.5 + i * 0.19 + ph * 0.11) % 1 + 1) % 1;
    const sx = Math.sin(t * 2.1 + i * 2.4 + ph) * 34 * (0.4 + k), sy = -150 - k * 96;
    const col = v === 0 ? (i % 2 ? '#c79bff' : '#ffd27a') : (i % 2 ? '#ffd27a' : '#ff9a3c');
    g.fillStyle = rgba(col, (1 - k) * 0.85);
    fillCirc(g, sx, sy, 2.4 * (1 - k * 0.5) + 0.6, rgba(col, (1 - k) * 0.85));
  }
  g.restore();
}

function statuePlinth(g, r) {
  shadowBlob(g, 0, 130, 24, 0.58);
  fillRR(g, -122, -24, 244, 24, 7, linGrad(g, 0, -24, 0, 0, [[0, '#2a2038'], [1, '#09060f']]), INK3, 5.8);
  strokeLine(g, -112, -19, 112, -19, 'rgba(246,185,59,.7)', 2.8);
  fillRR(g, -96, -52, 192, 30, 6, linGrad(g, 0, -52, 0, -22, [[0, '#2f233f'], [1, '#0d0a15']]), INK3, 5);
  fillRR(g, -78, -68, 156, 18, 5, goldH(g, -78, 78), INK3, 4.8);
  for (let x = -62; x <= 62; x += 31) fillPosDiamond(g, x, -59, 5.5, '#3f1220', '#3a2008');
}
function drawStatueRat(g, r) {
  const INK = INK3;
  // tail
  g.beginPath(); g.moveTo(52, -92); g.bezierCurveTo(112, -86, 148, -58, 128, -40); g.bezierCurveTo(112, -30, 102, -46, 112, -52);
  g.strokeStyle = INK; g.lineWidth = 19; g.lineCap = 'round'; g.stroke();
  g.strokeStyle = '#e2a334'; g.lineWidth = 12; g.lineCap = 'round'; g.stroke();
  g.strokeStyle = 'rgba(255,236,184,.55)'; g.lineWidth = 4; g.stroke();
  // feet
  for (const s of [-1, 1]) {
    fillRR(g, s * 36 - 24, -84, 48, 24, 11, goldH(g, s * 36 - 25, s * 36 + 25), INK, 5);
    for (const tx of [-11, 0, 11]) { fillEll(g, s * 36 + tx - 8, -70, 5, 7, '#ffe08a', INK, 2.4); fillEll(g, s * 36 + tx + 8, -70, 5, 7, '#ffe08a', INK, 2.4); }
  }
  // torso
  g.beginPath(); g.ellipse(0, -148, 74, 86, 0, 0, TAU);
  g.fillStyle = radGrad(g, -26, -190, 8, 104, [[0, '#ffe6a0'], [0.45, '#f0ad36'], [0.82, '#b8761e'], [1, '#7a4c12']]); g.fill();
  g.strokeStyle = INK; g.lineWidth = 6; g.stroke();
  // coat lapels
  fillPoly(g, [[-36, -214], [-66, -184], [-46, -128], [-22, -160]], '#8a5817', INK, 4.5);
  fillPoly(g, [[36, -214], [66, -184], [46, -128], [22, -160]], '#8a5817', INK, 4.5);
  // belly plate + kawung + buttons
  fillEll(g, 0, -134, 44, 52, '#ffd36a', 'rgba(70,38,8,.55)', 3.4);
  kawungMotif(g, 0, -136, 27, '#f6b93b', '#4a270a', '#8e1b1b', '#ffe08a', 2.6, Math.PI / 4);
  for (const by of [-196, -176]) fillCirc(g, 0, by, 5, '#8e1b1b', INK, 2.2);
  // arm holding coin (left side, viewer left)
  strokePath(g, [[-58, -196], [-96, -232], [-116, -238]], INK, 30); strokePath(g, [[-58, -196], [-96, -232], [-116, -238]], '#e8aa35', 21);
  strokePath(g, [[-68, -202], [-98, -228]], 'rgba(255,238,184,.5)', 4);
  // coin in raised hand
  fillCirc(g, -120, -244, 33, INK);
  fillCirc(g, -120, -244, 29, radGrad(g, -128, -254, 3, 32, [[0, '#ffe6a0'], [0.55, '#f6b93b'], [1, '#a5691a']]), null);
  fillCirc(g, -120, -244, 23, null, '#7a4c12', 3.5);
  fillCirc(g, -120, -244, 17, null, 'rgba(255,238,184,.6)', 2);
  label(g, 'Rp', -120, -244, { size: 27, fill: '#5a340c', font: FONT_DISPLAY });
  // right arm on belly
  strokePath(g, [[60, -196], [86, -160], [46, -128]], INK, 30); strokePath(g, [[60, -196], [86, -160], [46, -128]], '#e8aa35', 21);
  strokePath(g, [[64, -190], [82, -162]], 'rgba(255,238,184,.45)', 4);
  fillCirc(g, 42, -126, 15, '#ffd36a', INK, 4.2);
  // ears
  for (const s of [-1, 1]) {
    fillCirc(g, s * 52, -306, 27, goldH(g, s * 52 - 27, s * 52 + 27), INK, 5.5);
    fillCirc(g, s * 52, -306, 15, '#b97a1f', 'rgba(50,26,6,.6)', 3);
    fillCirc(g, s * 50, -308, 7, '#e8aa35');
  }
  // head
  fillEll(g, 0, -264, 58, 52, radGrad(g, -18, -286, 6, 74, [[0, '#ffe6a0'], [0.5, '#f6b93b'], [1, '#b8761e']]), INK, 6);
  // snout/muzzle
  fillEll(g, 0, -242, 34, 24, '#ffe08a', INK, 4.6);
  fillEll(g, 0, -250, 11, 8, '#8e1b1b', INK, 2.8);
  // buck teeth
  fillRR(g, -9, -234, 8, 14, 2, '#fff3d6', INK, 2.6); fillRR(g, 1, -234, 8, 14, 2, '#fff3d6', INK, 2.6);
  // eyes
  for (const s of [-1, 1]) {
    fillEll(g, s * 24, -276, 10, 8, INK, null, 0, s * 0.25);
    fillCirc(g, s * 24, -276, 5.5, '#e23b2e'); fillCirc(g, s * 23 - s, -278, 2, 'rgba(255,235,210,.85)');
    strokeLine(g, s * 14, -288, s * 36, -282, INK, 4.5);
  }
  // whiskers
  for (const s of [-1, 1]) {
    for (const k of [-1, 0, 1]) strokeLine(g, s * 28, -244 + k * 3, s * 68, -250 + k * 11, 'rgba(50,28,10,.72)', 2.6);
  }
  // crown
  fillPoly(g, [[-44, -322], [-58, -366], [-30, -344], [-18, -388], [0, -350], [18, -392], [32, -344], [58, -368], [44, -322]], goldV(g, -392, -322), INK, 5);
  fillRR(g, -46, -334, 92, 22, 6, goldH(g, -46, 46), INK, 4.6);
  for (const [gx, col] of [[-28, '#4bd6e6'], [0, '#e23b2e'], [28, '#4bd6e6']]) { fillEll(g, gx, -323, 6, 7.5, col, INK, 2.4); fillCirc(g, gx - 2, -325, 1.8, 'rgba(255,255,255,.75)'); }
  fillCirc(g, -18, -382, 5, '#ffe08a', INK, 2.4); fillCirc(g, 18, -386, 5, '#ffe08a', INK, 2.4);
  // coins on plinth
  for (const [cx, cy] of [[-88, -66], [-64, -70], [86, -66], [66, -70], [46, -66]]) drawGoldCoin(g, cx, cy, 12, 5, cx * 0.01);
}
function drawStatuePig(g, r) {
  const INK = INK3;
  // coins & bars at base
  for (const [cx, cy] of [[-92, -66], [-68, -70], [86, -66], [64, -72]]) drawGoldCoin(g, cx, cy, 13, 5.4, cx * 0.01);
  drawGoldBar(g, -104, -68, 48, 22, -0.08);
  drawGoldBar(g, 102, -68, 46, 22, 0.1);
  // curly tail
  g.beginPath(); g.moveTo(92, -138); g.bezierCurveTo(126, -150, 138, -116, 118, -108); g.bezierCurveTo(104, -102, 98, -120, 112, -124);
  g.strokeStyle = INK; g.lineWidth = 15; g.lineCap = 'round'; g.stroke(); g.strokeStyle = '#f0ad36'; g.lineWidth = 9; g.stroke();
  g.strokeStyle = 'rgba(255,238,184,.5)'; g.lineWidth = 3; g.stroke();
  // legs
  for (const [lx, lw] of [[-70, 34], [-32, 30], [32, 30], [70, 34]]) {
    fillRR(g, lx - lw / 2, -92, lw, 30, 8, goldH(g, lx - lw / 2, lx + lw / 2), INK, 4.6);
    fillRR(g, lx - lw / 2 - 2, -72, lw + 4, 10, 4, '#8a5817', INK, 3.4);
  }
  // body
  g.beginPath(); g.ellipse(0, -148, 104, 82, 0, 0, TAU);
  g.fillStyle = radGrad(g, -34, -196, 8, 148, [[0, '#ffe6a0'], [0.42, '#f6b93b'], [0.8, '#c58522'], [1, '#7a4c12']]); g.fill();
  g.strokeStyle = INK; g.lineWidth = 6.5; g.stroke();
  // highlight arc on back
  g.beginPath(); g.ellipse(0, -148, 88, 68, 0, Math.PI * 1.08, Math.PI * 1.52); g.strokeStyle = 'rgba(255,246,206,.5)'; g.lineWidth = 5; g.lineCap = 'round'; g.stroke();
  // coin slot on back
  fillRR(g, -25, -218, 50, 10, 5, '#2a160c', INK, 3.6);
  fillRR(g, -19, -215, 38, 3, 1.5, 'rgba(255,225,150,.5)');
  // batik engraving on flank
  kawungMotif(g, -56, -136, 24, 'rgba(246,185,59,.75)', '#5a320c', 'rgba(142,27,27,.85)', '#ffe08a', 2.6, 0);
  // ears
  for (const s of [-1, 1]) {
    fillPoly(g, [[s * 42, -212], [s * 74, -262], [s * 86, -206]], goldH(g, s * 42, s * 86), INK, 5.4);
    fillPoly(g, [[s * 54, -214], [s * 72, -244], [s * 78, -210]], '#b3322a', 'rgba(50,20,8,.5)', 2.4);
  }
  // snout
  fillEll(g, 0, -124, 42, 32, goldH(g, -42, 42), INK, 5.8);
  fillEll(g, 0, -128, 31, 21, 'rgba(255,232,160,.45)', null);
  fillEll(g, -14, -124, 7.5, 11, '#5a2c0e', INK, 2.6); fillEll(g, 14, -124, 7.5, 11, '#5a2c0e', INK, 2.6);
  strokePath(g, [[-22, -102], [0, -94], [22, -102]], 'rgba(70,38,8,.75)', 4);
  // eyes
  for (const s of [-1, 1]) {
    fillEll(g, s * 46, -172, 10, 9, INK, null, 0, s * 0.2);
    fillCirc(g, s * 46, -172, 6, '#e23b2e'); fillCirc(g, s * 45 - s, -174, 2.2, 'rgba(255,235,210,.85)');
    strokeLine(g, s * 34, -190, s * 58, -184, '#5a320c', 4.5);
  }
  // cheeks
  fillEll(g, -66, -152, 13, 8, 'rgba(226,59,46,.35)'); fillEll(g, 66, -152, 13, 8, 'rgba(226,59,46,.35)');
  // crown
  fillPoly(g, [[-38, -224], [-52, -270], [-24, -248], [-10, -288], [0, -256], [10, -288], [24, -248], [52, -270], [38, -224]], goldV(g, -288, -224), INK, 5);
  fillRR(g, -40, -234, 80, 20, 6, goldH(g, -40, 40), INK, 4.5);
  for (const [gx, col] of [[-24, '#4bd6e6'], [0, '#e23b2e'], [24, '#4bd6e6']]) { fillEll(g, gx, -224, 5.5, 7, col, INK, 2.2); }
  fillCirc(g, -10, -278, 4.5, '#ffe08a', INK, 2.2); fillCirc(g, 10, -278, 4.5, '#ffe08a', INK, 2.2);
  spark(g, -58, -202, 8, '#fff2c0', 0.8);
}
function drawStatueGold(g, p, r) {
  const v = (p.variant || 0) % 2;
  statuePlinth(g, r);
  if (v === 0) drawStatueRat(g, r); else drawStatuePig(g, r);
}
function fxStatueGold(g, p, t) {
  const v = (p.variant || 0) % 2;
  const ph = (p.seed || 1) * 1.6 + p.x * 0.02;
  const pulse = 0.5 + 0.5 * Math.sin(t * 2.1 + ph);
  g.save(); g.globalCompositeOperation = 'lighter';
  glowDot(g, 0, v === 0 ? -170 : -170, 150, '#ffbf4d', 0.055 + pulse * 0.025);
  if (v === 0) {
    for (const s of [-1, 1]) glowDot(g, s * 24, -276, 13, '#ff4a30', 0.3 + pulse * 0.25);
  } else {
    for (const s of [-1, 1]) glowDot(g, s * 46, -172, 13, '#ff4a30', 0.3 + pulse * 0.25);
  }
  g.restore();
  const tw = Math.pow(Math.max(0, Math.sin(t * 1.5 + ph + 1)), 5);
  if (tw > 0.05) spark(g, v === 0 ? -120 : -58, v === 0 ? -276 : -204, 12 * (0.6 + tw * 0.5), '#fff2c0', tw * 0.85);
}

function drawRailing(g, p, r) {
  const INK = INK3;
  const v = (p.variant || 0) % 2;
  shadowBlob(g, 0, 172, 16, 0.5);
  // marble curb
  fillRR(g, -172, -18, 344, 19, 5, linGrad(g, 0, -18, 0, 0, [[0, '#2b213a'], [1, '#0b0812']]), INK, 4.8);
  strokeLine(g, -164, -13, 164, -13, 'rgba(246,185,59,.65)', 2.4);
  for (const jx of [-84, 0, 86]) strokeLine(g, jx, -17, jx, -1, 'rgba(0,0,0,.5)', 2.4);
  // glass panes (drawn behind rails/posts)
  const pane = (pts, alpha = 0.22) => {
    fillPoly(g, pts, `rgba(148,176,255,${alpha})`, 'rgba(220,232,255,.5)', 2.2);
    // diagonal glints clipped by approximate lighter shard lines
    const cx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3, cy = (pts[0][1] + pts[1][1] + pts[2][1]) / 3;
    strokeLine(g, cx - 18, cy - 12, cx + 8, cy + 12, 'rgba(255,255,255,.28)', 2.6);
    strokeLine(g, cx + 4, cy - 18, cx + 18, cy - 2, 'rgba(255,255,255,.18)', 2);
  };
  // left pane: intact-ish or smashed
  if (v === 0) {
    pane([[-152, -24], [-152, -88], [-98, -92], [-66, -86], [-66, -24]], 0.22);
    // chipped corner
    fillPoly(g, [[-152, -88], [-130, -90], [-152, -64]], 'rgba(10,8,18,.9)');
  } else {
    pane([[-152, -24], [-152, -62], [-130, -78], [-112, -48], [-94, -72], [-66, -34], [-66, -24]], 0.2);
  }
  // center pane shattered
  fillPoly(g, [[-52, -24], [-48, -62], [-36, -44], [-22, -82], [-8, -50], [6, -70], [18, -38], [34, -76], [44, -52], [44, -24]], 'rgba(160,186,255,.22)', 'rgba(224,236,255,.55)', 2.4);
  strokeLine(g, -22, -82, -12, -42, 'rgba(255,255,255,.3)', 2.4); strokeLine(g, -12, -42, -36, -44, 'rgba(255,255,255,.2)', 2);
  // right pane mostly intact with crack
  if (v === 0) pane([[58, -24], [58, -88], [150, -88], [150, -24]], 0.22);
  else {
    pane([[58, -24], [58, -80], [84, -86], [100, -52], [116, -70], [132, -38], [150, -58], [150, -24]], 0.2);
  }
  // crack lines
  strokePath(g, [[96, -86], [90, -64], [102, -48], [94, -30]], 'rgba(240,246,255,.5)', 2.2);
  // posts
  const posts = [[-162, 104, 0], [-58, 104, 0], [52, v === 0 ? 104 : 78, 0], [160, 104, 0]];
  for (const [px, ph, bend] of posts) {
    fillRR(g, px - 9, -18 - ph, 18, ph + 4, 4, goldH(g, px - 9, px + 9), INK, 4.4);
    fillRR(g, px - 14, -18 - ph - 6, 28, 12, 4, goldH(g, px - 14, px + 14), INK, 3.8);
    // finial ball + spear
    fillCirc(g, px, -18 - ph - 13, 8, '#ffd36a', INK, 3.4);
    fillPoly(g, [[px - 4, -18 - ph - 22], [px, -18 - ph - 36], [px + 4, -18 - ph - 22]], '#f6b93b', INK, 2.8);
    // highlight
    strokeLine(g, px - 4, -18 - ph + 8, px - 4, -30, 'rgba(255,246,206,.5)', 2.4);
  }
  // top rail left (broken at -22), right segment bent
  fillPoly(g, [[-174, -110], [-22, -110], [-30, -102], [-16, -96], [-28, -90], [-174, -90]], linGrad(g, 0, -110, 0, -90, [[0, '#ffe08a'], [0.5, '#e2a334'], [1, '#7f5014']]), INK, 4.6);
  if (v === 0) {
    fillRR(g, 36, -110, 140, 19, 6, linGrad(g, 0, -110, 0, -91, [[0, '#ffe08a'], [0.5, '#e2a334'], [1, '#7f5014']]), INK, 4.6);
  } else {
    g.save(); g.translate(36, -108); g.rotate(0.08);
    fillRR(g, 0, 0, 136, 19, 6, linGrad(g, 0, 0, 0, 19, [[0, '#ffe08a'], [0.5, '#e2a334'], [1, '#7f5014']]), INK, 4.6);
    g.restore();
  }
  // rail highlight lines & rivets
  strokeLine(g, -166, -104, -28, -104, 'rgba(255,248,214,.55)', 2.4);
  if (v === 0) strokeLine(g, 44, -104, 168, -104, 'rgba(255,248,214,.55)', 2.4);
  for (const rx of [-162, -58, 52, 160]) fillCirc(g, rx, -99, 3.2, '#7c4c12', INK, 1.6);
  // shards on curb & ground
  for (const [sx, sy, s] of [[-34, -16, 9], [26, -10, 7], [120, -12, 8], [-104, -8, 6], [68, -3, 5]]) {
    fillPoly(g, [[sx, sy - s * 1.4], [sx + s, sy], [sx - s * 0.4, sy + s * 0.6]], 'rgba(170,195,255,.38)', 'rgba(230,240,255,.65)', 1.6);
  }
  // gold dust / tiny coins at base
  for (const [cx, cy] of [[-140, -4], [96, -3], [150, -5]]) drawGoldCoin(g, cx, cy, 8, 3.4, cx * 0.02);
}

function drawVault(g, p, r) {
  const INK = INK3;
  const v = (p.variant || 0) % 2;
  shadowBlob(g, 0, 180, 26, 0.6);
  // base slab
  fillRR(g, -184, -18, 368, 20, 6, linGrad(g, 0, -18, 0, 0, [[0, '#2c223b'], [1, '#090610']]), INK, 5.5);
  strokeLine(g, -172, -13, 172, -13, 'rgba(246,185,59,.7)', 2.8);
  // facade frame
  fillRR(g, -170, -302, 340, 292, 15, linGrad(g, 0, -302, 0, -10, [[0, '#31253f'], [0.45, '#1d1629'], [1, '#0d0a15']]), INK, 6.5);
  fillRR(g, -158, -290, 316, 268, 11, null, '#d9a441', 3.6);
  fillRR(g, -148, -280, 296, 248, 8, null, 'rgba(255,224,150,.25)', 1.8);
  // frame rivets
  for (let i = 0; i < 8; i++) {
    for (const yy of [-286, -18]) fillCirc(g, -136 + i * 39, yy, 4, '#c99a45', INK, 1.8);
  }
  // filigree corners
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    g.save(); g.translate(sx * 144, sy === -1 ? -278 : -22); g.scale(sx, sy);
    strokePath(g, [[0, 24], [0, 6], [20, 0]], 'rgba(246,185,59,.7)', 3);
    fillCirc(g, 8, 8, 3, '#e2ae4a');
    g.restore();
  }
  // pediment crest
  fillPoly(g, [[-150, -300], [-104, -326], [0, -346], [104, -326], [150, -300]], goldV(g, -346, -300), INK, 6);
  strokePath(g, [[-126, -306], [-92, -324], [0, -338], [92, -324], [126, -306]], 'rgba(255,246,206,.55)', 3);
  // crest medallion (piggy/coin)
  fillCirc(g, 0, -314, 27, '#8e1b1b', INK, 4.6);
  fillCirc(g, 0, -314, 20, null, '#f6b93b', 3);
  label(g, 'Rp', 0, -313, { size: 26, fill: '#ffe08a', font: FONT_DISPLAY });
  for (const s of [-1, 1]) kawungMotif(g, s * 88, -316, 17, '#c58a26', '#4a270a', '#8e1b1b', '#ffe08a', 2, 0);
  // door cavity / opening
  if (v === 0) {
    // open cavity glowing
    fillCirc(g, -46, -162, 106, '#0a070d', INK, 6.5);
    g.save();
    g.beginPath(); g.arc(-46, -162, 101, 0, TAU); g.clip();
    g.fillStyle = radGrad(g, -34, -166, 6, 118, [[0, '#fff1bf'], [0.22, '#ffd166'], [0.48, '#f39a2c'], [0.75, '#8e3c12'], [1, '#1a0b0b']]);
    g.fillRect(-160, -272, 230, 220);
    // glowing interior: coin piles + bars silhouettes
    fillEll(g, -46, -66, 94, 38, '#8a4c12', null);
    fillEll(g, -62, -78, 66, 30, '#f6b93b', null);
    for (let i = 0; i < 16; i++) {
      const cx = -122 + r() * 144, cy = -74 - r() * 42;
      fillCirc(g, cx, cy, 8 + r() * 5, i % 2 ? '#ffe08a' : '#f0b03c', 'rgba(90,50,10,.6)', 2);
    }
    fillRR(g, -84, -122, 58, 20, 4, '#ffd36a', 'rgba(90,50,10,.6)', 2.6);
    fillRR(g, -60, -142, 52, 18, 4, '#ffe6a0', 'rgba(90,50,10,.6)', 2.6);
    // light rays
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 8; i++) {
      const a = -1.1 + i * 0.3 + r() * 0.1;
      fillPoly(g, [[-46, -162], [-46 + Math.cos(a) * 180, -162 + Math.sin(a) * 180], [-46 + Math.cos(a + 0.07) * 180, -162 + Math.sin(a + 0.07) * 180]], 'rgba(255,224,140,.14)');
    }
    g.restore();
    fillCirc(g, -46, -162, 101, null, '#f0bd52', 5);
    // door swung open to the right (perspective ellipse)
    g.save();
    g.translate(102, -162); g.scale(0.6, 1);
    fillCirc(g, 0, 0, 100, linGrad(g, -100, -100, 100, 100, [[0, '#ffe08a'], [0.35, '#e8aa35'], [0.7, '#b8761e'], [1, '#6b4210']]), INK, 10);
    g.restore();
    g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.ellipse(102, -162, 60, 100, 0, 0, TAU); g.stroke();
    g.strokeStyle = '#ffd36a'; g.lineWidth = 5; g.beginPath(); g.ellipse(102, -162, 51, 88, 0, 0, TAU); g.stroke();
    g.strokeStyle = '#6b4210'; g.lineWidth = 3.5; g.beginPath(); g.ellipse(102, -162, 40, 70, 0, 0, TAU); g.stroke();
    // door bolts / ribs
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      strokeLine(g, 102 + Math.cos(a) * 24, -162 + Math.sin(a) * 42, 102 + Math.cos(a) * 50, -162 + Math.sin(a) * 86, 'rgba(70,40,10,.65)', 5);
      fillCirc(g, 102 + Math.cos(a) * 51, -162 + Math.sin(a) * 87, 5, '#ffe08a', INK, 2.4);
    }
    // wheel on door
    g.save(); g.translate(102, -162); g.scale(0.64, 1);
    g.beginPath(); g.arc(0, 0, 28, 0, TAU); g.strokeStyle = INK; g.lineWidth = 9; g.stroke();
    g.strokeStyle = '#ffe3a0'; g.lineWidth = 4.5; g.stroke();
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.4; g.beginPath(); g.moveTo(Math.cos(a) * 27, Math.sin(a) * 27); g.lineTo(-Math.cos(a) * 27, -Math.sin(a) * 27); g.strokeStyle = INK; g.lineWidth = 7; g.stroke(); g.strokeStyle = '#e8b24a'; g.lineWidth = 3.5; g.stroke(); }
    g.restore();
    // soft gold spill
    g.save(); g.globalCompositeOperation = 'lighter';
    g.fillStyle = radGrad(g, -30, -150, 20, 220, [[0, 'rgba(255,200,90,.18)'], [0.5, 'rgba(255,150,50,.08)'], [1, 'rgba(255,150,50,0)']]);
    g.fillRect(-250, -350, 420, 360);
    g.restore();
    // door hinges
    for (const hy of [-230, -96]) fillRR(g, 40, hy - 10, 20, 20, 4, '#8a5817', INK, 3.4);
    // plaque below
    fillRR(g, -72, -46, 144, 22, 5, '#0d0a15', INK, 3.6);
    label(g, 'BANK APBN', 0, -35, { size: 15, fill: '#ffd36a', font: FONT_DISPLAY, spacing: 2 });
  } else {
    // closed round vault door
    fillCirc(g, 0, -162, 112, '#09060e', INK, 6.5);
    g.save(); g.translate(0, -162);
    fillCirc(g, 0, 0, 106, radGrad(g, -30, -34, 6, 140, [[0, '#ffe6a0'], [0.35, '#e8aa35'], [0.7, '#b8761e'], [1, '#5e3a0e']]), INK, 6.5);
    fillCirc(g, 0, 0, 94, null, '#7a4c12', 4.5);
    fillCirc(g, 0, 0, 84, null, '#ffd36a', 3.2);
    fillCirc(g, 0, 0, 72, '#3b2a4a', null);
    // radial lock bars
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + 0.18;
      g.save(); g.rotate(a);
      fillRR(g, 34, -9, 56, 18, 5, linGrad(g, 0, -9, 0, 9, [[0, '#ffe08a'], [0.5, '#d99a2e'], [1, '#7a4c12']]), INK, 3.6);
      fillCirc(g, 86, 0, 8, '#ffe3a0', INK, 3);
      g.restore();
    }
    // rivets rim
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; fillCirc(g, Math.cos(a) * 99, Math.sin(a) * 99, 4.2, '#ffe08a', INK, 2); }
    // central wheel
    fillCirc(g, 0, 0, 40, '#1c1528', INK, 4.5);
    fillCirc(g, 0, 0, 32, null, '#ffd36a', 4);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.35;
      g.beginPath(); g.moveTo(Math.cos(a) * 36, Math.sin(a) * 36); g.lineTo(Math.cos(a + Math.PI) * 36, Math.sin(a + Math.PI) * 36);
      g.strokeStyle = INK; g.lineWidth = 12; g.stroke(); g.strokeStyle = '#f6b93b'; g.lineWidth = 7.5; g.stroke();
      fillCirc(g, Math.cos(a) * 38, Math.sin(a) * 38, 7, '#ffe08a', INK, 3);
    }
    fillCirc(g, 0, 0, 15, radGrad(g, -4, -5, 1, 17, [[0, '#ffd0a0'], [0.5, '#e23b2e'], [1, '#7a1418']]), INK, 4);
    fillCirc(g, -4, -5, 4, 'rgba(255,240,220,.7)');
    // time lock dial
    fillRR(g, -20, 46, 40, 22, 5, '#0d0a15', INK, 3.2);
    label(g, 'APBN', 0, 57, { size: 13, fill: '#ffd36a', font: FONT_DISPLAY });
    // gold plate plaque
    fillRR(g, -64, 118, 128, 22, 5, '#0d0a15', INK, 3.8);
    label(g, 'KAS NEGARA', 0, 129, { size: 14, fill: '#ffd36a', font: FONT_DISPLAY, spacing: 2 });
    g.restore();
    // heavy side bolts
    for (const sx of [-118, 118]) for (const sy of [-218, -106]) fillRR(g, sx - 12, sy - 12, 24, 24, 5, goldH(g, sx - 12, sx + 12), INK, 3.6);
  }
  // crest highlight glint
  spark(g, 0, -338, 8, '#fff2c0', 0.85);
}
function fxVault(g, p, t) {
  const v = (p.variant || 0) % 2;
  const ph = (p.seed || 1) * 1.5 + p.x * 0.02;
  const pulse = 0.55 + 0.45 * Math.sin(t * 1.8 + ph);
  g.save(); g.globalCompositeOperation = 'lighter';
  if (v === 0) {
    glowDot(g, -34, -162, 130 + pulse * 18, '#ffb347', 0.16 + pulse * 0.12);
    glowDot(g, -34, -162, 50, '#ffe08a', 0.22 + pulse * 0.12);
    // floating coins
    for (let i = 0; i < 3; i++) {
      const k = ((t * 0.35 + i * 0.33 + ph) % 1 + 1) % 1;
      const cx = -86 + i * 38 + Math.sin(t * 2 + i + ph) * 9, cy = -128 - k * 62;
      g.fillStyle = `rgba(255,220,130,${((1 - k) * 0.6).toFixed(3)})`;
      g.beginPath(); g.ellipse(cx, cy, 7, 3, k * 3, 0, TAU); g.fill();
    }
  } else {
    glowDot(g, 0, -162, 70, '#ff6a3a', 0.1 + pulse * 0.06);
    const tw = Math.pow(Math.max(0, Math.sin(t * 1.7 + ph)), 5);
    if (tw > 0.05) spark(g, 0, -338, 12 * (0.6 + tw * 0.5), '#fff2c0', tw * 0.85);
  }
  g.restore();
}

function drawBannerTorn(g, p, t) {
  const INK = INK3;
  const ph = (p.seed || 1) * 1.5 + p.x * 0.013;
  const v = (p.variant || 0) % 2;
  shadowBlob(g, 0, 58, 12, 0.45);
  // plinth
  fillRR(g, -36, -16, 72, 18, 6, linGrad(g, 0, -16, 0, 2, [[0, '#2a2038'], [1, '#0a0710']]), INK, 5);
  fillRR(g, -26, -32, 52, 18, 5, goldH(g, -26, 26), INK, 4.6);
  // pole
  fillRR(g, -56, -376, 16, 348, 5, goldH(g, -56, -40), INK, 5.5);
  strokeLine(g, -51, -360, -51, -38, 'rgba(255,240,190,.45)', 2.6);
  fillCirc(g, -48, -382, 11, '#e8aa35', INK, 4.4);
  fillPoly(g, [[-56, -390], [-48, -408], [-40, -390]], '#ffd36a', INK, 3.8);
  // arm
  fillRR(g, -56, -356, 126, 11, 5, goldH(g, -56, 70), INK, 4.6);
  g.beginPath(); g.arc(68, -350, 9, 0.3, 5.6); g.strokeStyle = INK; g.lineWidth = 6; g.stroke();
  g.strokeStyle = '#f6b93b'; g.lineWidth = 3; g.stroke();
  // hanging tattered red-white strips
  const top = -346;
  const strips = [
    { x0: -38, x1: -12, len: 184, a: 0.2, whiteAt: 0.52 },
    { x0: -8, x1: 20, len: 212, a: 1.1, whiteAt: 0.5 },
    { x0: 24, x1: 48, len: 158, a: 2.0, whiteAt: 0.46 },
  ];
  for (let si = 0; si < strips.length; si++) {
    const st = strips[si];
    const N = 6, L = [], R = [];
    const waveAt = (f) => Math.sin(t * 2.2 + ph + st.a + f * 2.7) * (f * 11) + Math.sin(t * 3.3 + ph * 0.7 + st.a * 1.7 + f * 4.1) * (f * 3.5);
    for (let i = 0; i <= N; i++) {
      const f = i / N, y = top + f * st.len, ws = waveAt(f);
      L.push([st.x0 + 2 * f + ws, y]);
      R.push([st.x1 - 2 * f + ws, y]);
    }
    const wb = waveAt(1);
    const botPts = [
      [lerp(L[N][0], R[N][0], 0.15), R[N][1] + 18 + Math.sin(t * 3 + ph + si) * 4],
      [lerp(L[N][0], R[N][0], 0.42), R[N][1] + 4],
      [lerp(L[N][0], R[N][0], 0.62), R[N][1] + (v ? 22 : 14) + Math.cos(t * 2.6 + ph + si) * 4],
      [lerp(L[N][0], R[N][0], 0.86), R[N][1] + 7],
      [R[N][0], R[N][1] + 2],
    ];
    const pts = L.concat(botPts, R.slice().reverse());
    const trace = () => { polyPath(g, pts, true); };
    trace();
    g.fillStyle = linGrad(g, 0, top, 0, top + st.len, [[0, '#c8322b'], [0.6, '#9c2226'], [1, '#6e151b']]); g.fill();
    g.save(); trace(); g.clip();
    // white lower band, wavy top edge
    g.beginPath();
    const yW0 = top + st.len * st.whiteAt, yW1 = top + st.len;
    g.moveTo(st.x0 - 30, yW0 + waveAt(st.whiteAt) + 6);
    for (let i = 0; i <= 6; i++) {
      const f = st.whiteAt + (i / 6) * (1 - st.whiteAt), ws = waveAt(f);
      g.lineTo(lerp(st.x0, st.x1, i / 6) + ws, top + f * st.len);
    }
    g.lineTo(st.x1 + 30, yW1 + 40); g.lineTo(st.x0 - 30, yW1 + 40); g.closePath();
    g.fillStyle = linGrad(g, 0, yW0, 0, yW1 + 20, [[0, '#efe4cd'], [0.65, '#cfc0a4'], [1, '#998a74']]); g.fill();
    // fold shadows and lit edge
    for (let k = 0; k < 3; k++) {
      const f0 = 0.06 + k * 0.12, f1 = 0.94 - k * 0.08, ws0 = waveAt(f0), ws1 = waveAt(f1);
      strokeLine(g, lerp(st.x0, st.x1, 0.28 + k * 0.2) + ws0, top + f0 * st.len, lerp(st.x0, st.x1, 0.2 + k * 0.2) + ws1, top + f1 * st.len, 'rgba(40,12,12,.22)', 3);
      strokeLine(g, lerp(st.x0, st.x1, 0.2 + k * 0.22) + ws0, top + f0 * st.len, lerp(st.x0, st.x1, 0.12 + k * 0.22) + ws1, top + f1 * st.len, 'rgba(255,236,200,.16)', 2.4);
    }
    // top hem
    g.fillStyle = 'rgba(40,14,12,.35)'; g.fillRect(st.x0 - 20, top, 100, 8);
    // gold emblem on centre strip
    if (si === 1) {
      const fe = 0.3, we = waveAt(fe);
      kawungOutline(g, lerp(st.x0, st.x1, 0.5) + we, top + fe * st.len, 14, 'rgba(246,201,90,.9)', 2.4, Math.PI / 4);
    }
    // ragged tear shadows / holes
    if (si === 2) {
      const fh = 0.3, wh = waveAt(fh);
      fillEll(g, lerp(st.x0, st.x1, 0.55) + wh, top + fh * st.len, 5, 9, 'rgba(15,8,12,.85)', null, 0, 0.2);
    }
    g.restore();
    // ink outline
    trace(); g.strokeStyle = INK; g.lineWidth = 4.2; g.lineJoin = 'round'; g.stroke();
    // top rings attaching cloth to arm
    for (const rx of [st.x0 + 3, st.x1 - 3]) fillCirc(g, rx, top, 3.6, '#d9a441', INK, 2);
  }
  // small tassel whip at pole top
  const sw = Math.sin(t * 2.7 + ph) * 6;
  strokeLine(g, -48, -376, -62 + sw, -344, '#c8322b', 4);
}

// ---------------------------------------------------------------------------
// PROP REGISTRY + drawProp API
// ---------------------------------------------------------------------------
const PROP_DEFS = {
  // stage 1
  stall: { bounds: [-200, -352, 400, 388], draw: drawStall, fx: fxStall },
  banner: { bounds: [-112, -286, 224, 312], draw: drawBanner, fx: fxBanner },
  gerobak: { bounds: [-145, -275, 290, 300], draw: drawGerobak, fx: fxGerobak },
  becak: { bounds: [-158, -244, 316, 266], draw: drawBecak, fx: fxBecak },
  barrel_fire: { bounds: [-84, -226, 168, 252], draw: drawBarrelFire, fx: fxBarrelFire },
  crate_stack: { bounds: [-122, -236, 244, 264], draw: drawCrateStack },
  lantern_pole: { bounds: [-136, -496, 272, 522], draw: drawLanternPole, fx: fxLanternPole },
  tower_sign: { bounds: [-182, -412, 364, 438], draw: drawTowerSign, fx: fxTowerSign },
  tree: { bounds: [-202, -502, 404, 534], draw: drawTree },
  poster_wall: { bounds: [-186, -242, 372, 268], draw: drawPosterWall },
  pallet: { bounds: [-116, -142, 232, 164], draw: drawPallet },
  // stage 2
  container: { bounds: [-262, -462, 524, 494], draw: drawContainer },
  crane: { bounds: [-352, -498, 704, 524], draw: drawCrane, fx: fxCrane },
  warehouse: { bounds: [-256, -306, 512, 336], draw: drawWarehouse, fx: fxWarehouse },
  neon_sign: { bounds: [-202, -302, 404, 326], draw: drawNeonSign, fx: fxNeonSign },
  drum: { bounds: [-102, -134, 204, 156], draw: drawDrum },
  fish_crate: { bounds: [-108, -134, 216, 160], draw: drawFishCrate },
  bollard: { bounds: [-64, -102, 128, 124], draw: drawBollard },
  rope_coil: { bounds: [-94, -80, 188, 104], draw: drawRopeCoil },
  forklift: { bounds: [-132, -212, 264, 238], draw: drawForklift, fx: fxForklift },
  boat: { bounds: [-225, -238, 450, 278], direct: drawBoat },
  // stage 3
  pillar: { bounds: [-108, -542, 216, 568], draw: drawPillar },
  goldpile: { bounds: [-150, -182, 300, 212], draw: drawGoldpile, fx: fxGoldpile },
  throne: { bounds: [-236, -440, 472, 482], draw: drawThrone, fx: fxThrone },
  moneybag: { bounds: [-118, -224, 236, 250], draw: drawMoneyBag, fx: fxMoneyBag },
  banner_torn: { bounds: [-102, -412, 204, 436], direct: drawBannerTorn },
  brazier: { bounds: [-94, -240, 188, 264], draw: drawBrazier, fx: fxBrazier },
  statue_gold: { bounds: [-172, -404, 344, 434], draw: drawStatueGold, fx: fxStatueGold },
  railing: { bounds: [-192, -148, 384, 176], draw: drawRailing },
  vault: { bounds: [-208, -350, 416, 378], draw: drawVault, fx: fxVault },
};

const propSpriteCache = new Map();
function getPropSprite(prop, def) {
  if (typeof document === 'undefined') return null;
  const variant = prop.variant || 0;
  const seed = prop.seed || 1;
  const key = `${prop.type}|${variant}|${seed}`;
  let sp = propSpriteCache.get(key);
  if (sp) return sp;
  const [bx, by, bw, bh] = def.bounds;
  const R = bw * bh < 280000 ? 1.25 : 1;
  const c = document.createElement('canvas');
  c.width = Math.ceil(bw * R); c.height = Math.ceil(bh * R);
  const g = c.getContext('2d');
  g.scale(R, R);
  g.translate(-bx, -by);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const rng = mulberry32(hashStr(prop.type) + variant * 131 + seed * 977 + 17);
  def.draw(g, prop, rng);
  sp = { c, bx, by, bw, bh };
  propSpriteCache.set(key, sp);
  return sp;
}

export function drawProp(ctx, prop, time = 0) {
  if (!ctx || !prop) return;
  const def = PROP_DEFS[prop.type];
  const s = prop.s || 1;
  const t = Number.isFinite(time) ? time : 0;
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(s, s);
  if (!def) {
    // graceful fallback marker for unknown prop types
    fillRR(ctx, -24, -60, 48, 60, 6, '#3a2f3a', '#120c12', 4);
    ctx.restore();
    return;
  }
  if (def.direct) {
    def.direct(ctx, prop, t);
  } else {
    const sp = getPropSprite(prop, def);
    if (sp) {
      ctx.drawImage(sp.c, sp.bx, sp.by, sp.bw, sp.bh);
    } else {
      // non-DOM fallback
      ctx.save();
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      const rng = mulberry32(hashStr(prop.type) + (prop.variant || 0) * 131 + (prop.seed || 1) * 977 + 17);
      def.draw(ctx, prop, rng);
      ctx.restore();
    }
    if (def.fx) {
      ctx.save();
      def.fx(ctx, prop, t);
      ctx.restore();
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// AMBIENT SCREEN-SPACE FX (cached base overlays + pre-rendered soft sprites)
// ---------------------------------------------------------------------------
const radialSpriteCache = new Map();
function getRadialSprite(key, stops, size = 128) {
  if (typeof document === 'undefined') return null;
  let c = radialSpriteCache.get(key);
  if (c !== undefined) return c;
  c = document.createElement('canvas');
  c.width = size; c.height = size;
  const x = c.getContext('2d');
  if (!x) { radialSpriteCache.set(key, null); return null; }
  const gr = x.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  for (const s of stops) gr.addColorStop(s[0], s[1]);
  x.fillStyle = gr; x.fillRect(0, 0, size, size);
  radialSpriteCache.set(key, c);
  return c;
}
const SPR_SMOKE = () => getRadialSprite('smokeWarm', [[0, 'rgba(56,34,30,.78)'], [0.55, 'rgba(46,28,26,.42)'], [1, 'rgba(38,22,22,0)']], 96);
const SPR_SMOKE_TITLE = () => getRadialSprite('smokeTitle', [[0, 'rgba(6,17,23,.86)'], [0.55, 'rgba(9,21,28,.46)'], [1, 'rgba(10,22,29,0)']], 96);
const SPR_SMOKE_WARM = () => getRadialSprite('smokeWarmRim', [[0, 'rgba(255,128,58,.7)'], [0.55, 'rgba(255,120,55,.25)'], [1, 'rgba(255,115,50,0)']], 96);
const SPR_MIST = () => getRadialSprite('mistBlue', [[0, 'rgba(150,202,218,.72)'], [0.55, 'rgba(112,164,188,.34)'], [1, 'rgba(90,140,168,0)']], 96);
const SPR_WISP = () => getRadialSprite('wispViolet', [[0, 'rgba(104,76,180,.75)'], [0.6, 'rgba(74,55,136,.36)'], [1, 'rgba(52,40,104,0)']], 96);
const SPR_BLOOM_CYAN = () => getRadialSprite('bloomCyan', [[0, 'rgba(55,230,224,.62)'], [0.55, 'rgba(55,230,224,.22)'], [1, 'rgba(55,230,224,0)']], 96);
const SPR_BLOOM_PINK = () => getRadialSprite('bloomPink', [[0, 'rgba(255,77,141,.62)'], [0.55, 'rgba(255,77,141,.22)'], [1, 'rgba(255,77,141,0)']], 96);
const SPR_BLOOM_AMBER = () => getRadialSprite('bloomAmber', [[0, 'rgba(255,179,71,.58)'], [0.55, 'rgba(255,179,71,.2)'], [1, 'rgba(255,179,71,0)']], 96);

function drawSoftSprite(ctx, sp, x, y, rx, ry, alpha, comp = 'source-over') {
  if (!sp) return;
  ctx.save();
  ctx.globalCompositeOperation = comp;
  ctx.globalAlpha *= alpha;
  ctx.drawImage(sp, x - rx, y - ry, rx * 2, ry * 2);
  ctx.restore();
}

const ambientBaseCache = new Map();
function getAmbientBase(stageId, W, H) {
  if (typeof document === 'undefined') return null;
  const key = `${stageId}|${W}|${H}`;
  if (ambientBaseCache.has(key)) return ambientBaseCache.get(key);
  if (ambientBaseCache.size >= 7) ambientBaseCache.delete(ambientBaseCache.keys().next().value);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(W)); c.height = Math.max(1, Math.round(H));
  const g = c.getContext('2d');
  if (!g) { ambientBaseCache.set(key, null); return null; }
  if (stageId === 1) {
    // warm top-edge haze
    let tg = g.createLinearGradient(0, 0, 0, H * 0.22);
    tg.addColorStop(0, 'rgba(255,150,70,.09)'); tg.addColorStop(1, 'rgba(255,150,70,0)');
    g.fillStyle = tg; g.fillRect(0, 0, W, H * 0.22);
    drawVignette(g, W, H, 11, 6, 8, 0.6, 0.46, 0.76);
  } else if (stageId === 2) {
    drawVignette(g, W, H, 2, 8, 16, 0.7, 0.44, 0.74);
  } else {
    // top warm dais wash
    const wg = g.createRadialGradient(W * 0.5, H * 0.02, 20, W * 0.5, H * 0.02, W * 0.42);
    wg.addColorStop(0, 'rgba(255,185,85,.075)'); wg.addColorStop(0.5, 'rgba(255,160,70,.028)'); wg.addColorStop(1, 'rgba(255,160,70,0)');
    g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = wg; g.fillRect(0, 0, W, H * 0.6); g.restore();
    drawVignette(g, W, H, 6, 3, 14, 0.78, 0.4, 0.7);
    const bg = g.createLinearGradient(0, H * 0.82, 0, H);
    bg.addColorStop(0, 'rgba(4,2,10,0)'); bg.addColorStop(1, 'rgba(4,2,10,.42)');
    g.fillStyle = bg; g.fillRect(0, H * 0.82, W, H * 0.18);
  }
  ambientBaseCache.set(key, c);
  return c;
}
const shaftLayerCache = new Map();
function getStage1Shafts(W, H) {
  if (typeof document === 'undefined') return null;
  const key = `${W}|${H}`;
  if (shaftLayerCache.has(key)) return shaftLayerCache.get(key);
  if (shaftLayerCache.size >= 3) shaftLayerCache.delete(shaftLayerCache.keys().next().value);
  const u = Math.min(W / 1440, H / 900);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(W)); c.height = Math.max(1, Math.round(H));
  const g = c.getContext('2d');
  if (!g) { shaftLayerCache.set(key, null); return null; }
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) {
    const baseX = (0.1 + i * 0.26) * W;
    const topW = (92 + i * 20) * u, botW = (270 + i * 36) * u;
    const slope = -170 * u;
    const aPeak = 0.085;
    const strips = 7;
    for (let k = 0; k < strips; k++) {
      const f0 = k / strips, f1 = (k + 1) / strips, fm = (k + 0.5) / strips;
      const prof = Math.pow(Math.sin(Math.PI * fm), 1.7);
      const gr = g.createLinearGradient(0, 0, 0, H * 0.9);
      gr.addColorStop(0, `rgba(255,180,95,${(aPeak * prof).toFixed(4)})`);
      gr.addColorStop(0.42, `rgba(255,145,65,${(aPeak * prof * 0.55).toFixed(4)})`);
      gr.addColorStop(0.85, `rgba(255,120,50,${(aPeak * prof * 0.12).toFixed(4)})`);
      gr.addColorStop(1, 'rgba(255,120,50,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(baseX + (f0 - 0.5) * topW, -10); g.lineTo(baseX + (f1 - 0.5) * topW, -10);
      g.lineTo(baseX + slope + (f1 - 0.5) * botW, H * 0.9); g.lineTo(baseX + slope + (f0 - 0.5) * botW, H * 0.9);
      g.closePath(); g.fill();
    }
  }
  shaftLayerCache.set(key, c);
  return c;
}

const AMB_DATA = (() => {
  const r1 = mulberry32(5101);
  const stage1 = {
    embers: Array.from({ length: 44 }, () => ({ x: r1(), y: r1(), sp: 0.7 + r1() * 1.3, amp: 0.008 + r1() * 0.024, ph: r1() * TAU, sz: 1.2 + r1() * 2.4, drift: 0.01 + r1() * 0.035, col: r1() < 0.3 ? '#ffd27a' : r1() < 0.7 ? '#ff9a3c' : '#ff6a2a' })),
    ash: Array.from({ length: 28 }, () => ({ x: r1(), y: r1(), sp: 0.25 + r1() * 0.55, amp: 0.012 + r1() * 0.03, ph: r1() * TAU, sz: 0.9 + r1() * 1.8, drift: 0.012 + r1() * 0.02 })),
    smoke: Array.from({ length: 7 }, (_, i) => ({ x: r1(), y: 0.05 + r1() * 0.24 + (i === 5 ? 0.62 : 0), sp: 0.006 + r1() * 0.012, scale: 0.2 + r1() * 0.2, alpha: 0.1 + r1() * 0.08, ph: r1() * 6 })),
  };
  const r2 = mulberry32(5202);
  const stage2 = {
    rain: Array.from({ length: 86 }, () => ({ x: r2(), y: r2(), len: 14 + r2() * 34, sp: 0.75 + r2() * 0.8, sw: 0.1 + r2() * 0.12, a: 0.14 + r2() * 0.32, w: 0.8 + r2() * 1.3, depth: 0.5 + r2() * 0.8 })),
    mist: Array.from({ length: 8 }, () => ({ x: r2(), y: r2(), rx: 0.16 + r2() * 0.2, ry: 0.04 + r2() * 0.07, sp: 0.006 + r2() * 0.012, alpha: 0.05 + r2() * 0.07, ph: r2() * 6 })),
  };
  const r3 = mulberry32(5303);
  const stage3 = {
    embers: Array.from({ length: 28 }, () => ({ x: r3(), y: r3(), sp: 0.5 + r3() * 1.0, amp: 0.015 + r3() * 0.035, ph: r3() * TAU, sz: 1.2 + r3() * 2.2, drift: 0.012 + r3() * 0.03, col: r3() < 0.4 ? '#ffb04a' : r3() < 0.75 ? '#ffd97a' : '#c98cff' })),
    gold: Array.from({ length: 36 }, () => ({ x: r3(), y: r3(), sp: 0.25 + r3() * 0.55, amp: 0.006 + r3() * 0.02, ph: r3() * TAU, sz: 0.9 + r3() * 1.9, drift: 0.01 + r3() * 0.022, tw: 0.8 + r3() * 2.2 })),
    dust: Array.from({ length: 22 }, () => ({ x: r3(), y: r3(), sp: 0.06 + r3() * 0.16, amp: 0.012 + r3() * 0.022, ph: r3() * TAU, sz: 0.7 + r3() * 1.2 })),
    wisps: Array.from({ length: 4 }, () => ({ x: r3(), y: r3() * 0.22, rx: 0.24 + r3() * 0.2, ry: 0.07 + r3() * 0.07, sp: 0.004 + r3() * 0.008, ph: r3() * 6, alpha: 0.07 + r3() * 0.05 })),
  };
  return { 1: stage1, 2: stage2, 3: stage3 };
})();

function frac(v) { return v - Math.floor(v); }
function lightningEnv(t, period, phase) {
  const x = ((t + phase) % period + period) % period;
  let v = 0;
  if (x > 0.86 && x < 1.02) v = Math.exp(-Math.pow((x - 0.925) / 0.034, 2));
  if (x > 1.04 && x < 1.17) v = Math.max(v, 0.55 * Math.exp(-Math.pow((x - 1.095) / 0.03, 2)));
  return clamp(v, 0, 1);
}
function drawVignette(ctx, W, H, cr, cg, cb, strength, inner = 0.42, mid = 0.72) {
  ctx.save();
  const cx = W * 0.5, cy = H * 0.48;
  const rad = Math.hypot(W, H) * 0.62;
  const vg = ctx.createRadialGradient(cx, cy, rad * inner, cx, cy, rad);
  vg.addColorStop(0, `rgba(${cr},${cg},${cb},0)`);
  vg.addColorStop(mid, `rgba(${cr},${cg},${cb},${(strength * 0.36).toFixed(3)})`);
  vg.addColorStop(1, `rgba(${cr},${cg},${cb},${strength.toFixed(3)})`);
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
function miniBolt(g, pts, color, alpha, lw = 2.2) {
  if (alpha <= 0.02) return;
  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.shadowColor = color; g.shadowBlur = 12;
  g.strokeStyle = rgba(color, alpha * 0.55); g.lineWidth = lw * 2.6;
  polyPath(g, pts, false); g.stroke();
  g.shadowBlur = 5; g.strokeStyle = rgba('#ffffff', alpha); g.lineWidth = lw;
  polyPath(g, pts, false); g.stroke();
  g.restore();
}

export function drawAmbient(ctx, stageId, time, W, H, cam, zoom) {
  if (!ctx) return;
  const w = Number.isFinite(W) && W > 0 ? W : 1440;
  const h = Number.isFinite(H) && H > 0 ? H : 900;
  const t = Number.isFinite(time) ? time : 0;
  const sid = Number(stageId);
  const id = sid === 2 ? 2 : sid === 3 ? 3 : 1;
  const u = Math.min(w / 1440, h / 900);
  const A = AMB_DATA[id];
  const camX = cam && Number.isFinite(cam.x) ? cam.x : 0;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const baseOverlay = getAmbientBase(id, w, h);
  if (baseOverlay) ctx.drawImage(baseOverlay, 0, 0, w, h);

  if (id === 1) {
    // drifting smoke clouds near edges (pre-rendered soft sprite)
    const smokeSp = SPR_SMOKE();
    for (const s of A.smoke) {
      const sx = frac(s.x + t * s.sp) * (w + 500 * u) - 250 * u;
      const sy = s.y * h + Math.sin(t * 0.21 + s.ph) * 16 * u;
      const rx = s.scale * w, ry = s.scale * h * 0.42;
      drawSoftSprite(ctx, smokeSp, sx, sy, rx, ry, (s.alpha / 0.78) * (0.82 + 0.18 * Math.sin(t * 0.3 + s.ph)));
    }
    // warm light shafts from top (pre-rendered feathered layer, slow brightness pulse)
    const shafts = getStage1Shafts(w, h);
    if (shafts) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.86 + 0.14 * Math.sin(t * 0.37);
      ctx.drawImage(shafts, 0, 0, w, h);
      ctx.restore();
    }
    // drifting ash
    for (const p of A.ash) {
      const yy = frac(p.y + t * p.sp * 0.035);
      const xx = frac(p.x + t * p.drift * 0.06 + Math.sin(t * 0.5 + p.ph) * p.amp);
      const px = ((xx * w - camX * 0.04 * p.sp) % w + w) % w;
      ctx.fillStyle = `rgba(232,196,162,${(0.16 + 0.2 * Math.sin(t * 0.9 + p.ph)).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(px, yy * h, p.sz * u * 0.75, 0, TAU); ctx.fill();
    }
    // rising embers
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of A.embers) {
      const yy = frac(p.y - t * p.sp * 0.052);
      const xx = frac(p.x + t * p.drift * 0.05 + Math.sin(t * 0.62 + p.ph) * p.amp);
      const px = ((xx * w - camX * 0.06) % w + w) % w;
      const py = yy * h;
      const tw = 0.55 + 0.45 * Math.sin(t * (2.1 + p.sp) + p.ph * 2);
      glowDot(ctx, px, py, p.sz * 6.5 * u, p.col, 0.3 * tw);
      ctx.fillStyle = rgba(p.col, (0.55 + 0.4 * tw).toFixed(3));
      ctx.beginPath(); ctx.arc(px, py, p.sz * u, 0, TAU); ctx.fill();
      ctx.fillStyle = `rgba(255,244,210,${(0.4 * tw).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(px - p.sz * 0.25 * u, py - p.sz * 0.25 * u, p.sz * 0.42 * u, 0, TAU); ctx.fill();
    }
    ctx.restore();
  } else if (id === 2) {
    // colored wet-light bloom low on the screen edges (pre-rendered additive sprites)
    drawSoftSprite(ctx, SPR_BLOOM_CYAN(), w * 0.16, h * 0.96, 660 * u, 330 * u, 0.17, 'lighter');
    drawSoftSprite(ctx, SPR_BLOOM_PINK(), w * 0.82, h * 0.97, 700 * u, 350 * u, 0.17, 'lighter');
    drawSoftSprite(ctx, SPR_BLOOM_AMBER(), w * 0.5, h * 0.98, 560 * u, 280 * u, 0.13, 'lighter');
    // floating mist banks (pre-rendered sprite)
    const mistSp = SPR_MIST();
    for (const m of A.mist) {
      const mx = frac(m.x + t * m.sp) * (w + 500 * u) - 250 * u;
      const my = (m.y < 0.38 ? m.y : 0.62 + (m.y - 0.38) * 0.75) * h + Math.sin(t * 0.25 + m.ph) * 14 * u;
      const rx = m.rx * w, ry = m.ry * h + 26 * u;
      drawSoftSprite(ctx, mistSp, mx, my, rx, ry, (m.alpha / 0.7) * (0.82 + 0.18 * Math.sin(t * 0.36 + m.ph)));
    }
    // lightning flash (rare, doubled flicker) — subtle screen flash + distant bolt
    const flash = lightningEnv(t, 7.4, 2.1);
    if (flash > 0.015) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = radGrad(ctx, w * 0.26, h * 0.08, 10, w * 0.7, [[0, `rgba(180,215,255,${(flash * 0.2).toFixed(3)})`], [0.5, `rgba(110,160,235,${(flash * 0.08).toFixed(3)})`], [1, 'rgba(80,120,220,0)']]);
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      miniBolt(ctx, [[w * 0.3, -4], [w * 0.28, h * 0.06], [w * 0.288, h * 0.072], [w * 0.258, h * 0.135], [w * 0.268, h * 0.144], [w * 0.24, h * 0.21], [w * 0.246, h * 0.25]], '#bfe4ff', flash * 0.55, 2.4 * u);
    }
    // slanted rain streaks with mild parallax & two depth classes
    for (const p of A.rain) {
      const yy = frac(p.y + t * p.sp * 0.85);
      const px = ((frac(p.x - t * p.sp * p.sw * 0.5) * w - camX * 0.035 * p.depth) % w + w) % w;
      const py = yy * h;
      const len = p.len * u * p.depth;
      ctx.strokeStyle = `rgba(178,220,238,${(p.a * (0.7 + 0.3 * p.depth)).toFixed(3)})`;
      ctx.lineWidth = p.w * u * (0.7 + p.depth * 0.4);
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - len * 0.27, py + len); ctx.stroke();
    }
    // occasional deck rain-splash ticks near bottom
    ctx.strokeStyle = 'rgba(170,225,240,.28)'; ctx.lineWidth = 1.6 * u;
    for (let i = 0; i < 8; i++) {
      const age = frac(t * 0.9 + i * 0.173);
      const sx = frac(i * 0.137 + (i % 3) * 0.27) * w, sy = h * (0.78 + (i % 4) * 0.05);
      ctx.globalAlpha = (1 - age) * 0.55;
      ctx.beginPath(); ctx.ellipse(sx, sy, (3 + age * 13) * u, (1.2 + age * 4.5) * u, 0, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // overall lightning tint veil
    if (flash > 0.015) {
      ctx.fillStyle = `rgba(190,220,255,${(flash * 0.1).toFixed(3)})`; ctx.fillRect(0, 0, w, h);
    }
  } else {
    // violet storm wisps in corners (pre-rendered sprite; top wash + vignette are in base overlay)
    const wispSp = SPR_WISP();
    for (const s of A.wisps) {
      const sx = frac(s.x + t * s.sp) * (w + 400 * u) - 200 * u;
      const sy = s.y * h + Math.sin(t * 0.22 + s.ph) * 12 * u;
      const rx = s.rx * w, ry = s.ry * h + 28 * u;
      drawSoftSprite(ctx, wispSp, sx, sy, rx, ry, s.alpha / 0.75);
    }
    // lightning flash (rare)
    const flash = lightningEnv(t, 8.1, 0.7);
    if (flash > 0.015) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = radGrad(ctx, w * 0.86, h * 0.08, 10, w * 0.6, [[0, `rgba(195,175,255,${(flash * 0.2).toFixed(3)})`], [0.5, `rgba(140,110,240,${(flash * 0.08).toFixed(3)})`], [1, 'rgba(90,70,200,0)']]);
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      miniBolt(ctx, [[w * 0.84, -4], [w * 0.815, h * 0.055], [w * 0.826, h * 0.064], [w * 0.795, h * 0.118], [w * 0.806, h * 0.126], [w * 0.776, h * 0.182], [w * 0.784, h * 0.215]], '#e6d8ff', flash * 0.55, 2.4 * u);
    }
    // floating dust motifs
    for (const p of A.dust) {
      const yy = frac(p.y - t * p.sp * 0.03);
      const xx = frac(p.x + Math.sin(t * 0.35 + p.ph) * p.amp + t * 0.004);
      const px = ((xx * w - camX * 0.03) % w + w) % w;
      ctx.fillStyle = `rgba(255,220,150,${(0.14 + 0.16 * Math.sin(t * 0.8 + p.ph * 2)).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(px, yy * h, p.sz * u, 0, TAU); ctx.fill();
    }
    // golden dust motes / sparks
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of A.gold) {
      const yy = frac(p.y - t * p.sp * 0.045);
      const xx = frac(p.x + t * p.drift * 0.045 + Math.sin(t * 0.5 + p.ph) * p.amp);
      const px = ((xx * w - camX * 0.05) % w + w) % w;
      const py = yy * h;
      const tw = 0.5 + 0.5 * Math.sin(t * p.tw + p.ph);
      if (tw > 0.25) {
        glowDot(ctx, px, py, p.sz * 5.5 * u, '#ffcf68', 0.22 * tw);
        ctx.fillStyle = `rgba(255,226,150,${(0.35 + 0.55 * tw).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(px, py, p.sz * 0.85 * u, 0, TAU); ctx.fill();
        if (tw > 0.82) spark(ctx, px, py, p.sz * 4.2 * u, '#fff4c8', (tw - 0.82) * 4);
      }
    }
    // storm embers (swirl more)
    for (const p of A.embers) {
      const yy = frac(p.y - t * p.sp * 0.05);
      const xx = frac(p.x + t * p.drift * 0.06 + Math.sin(t * 0.8 + p.ph) * p.amp * 1.6);
      const px = ((xx * w - camX * 0.07) % w + w) % w;
      const py = yy * h;
      const tw = 0.5 + 0.5 * Math.sin(t * (2.4 + p.sp) + p.ph * 2);
      glowDot(ctx, px, py, p.sz * 6.5 * u, p.col, 0.28 * tw);
      ctx.fillStyle = rgba(p.col, (0.5 + 0.45 * tw).toFixed(3));
      ctx.beginPath(); ctx.arc(px, py, p.sz * 0.9 * u, 0, TAU); ctx.fill();
    }
    ctx.restore();
    if (flash > 0.015) {
      ctx.fillStyle = `rgba(190,175,255,${(flash * 0.09).toFixed(3)})`; ctx.fillRect(0, 0, w, h);
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// TITLE BACKDROP — Indonesian comic poster, pure procedural
// ---------------------------------------------------------------------------
const TITLE_W = 1440, TITLE_H = 900;
const titlePlateCache = new Map();

function titleBezierRibbon(g, pts, lw, color) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  g.bezierCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1], pts[3][0], pts[3][1]);
  g.strokeStyle = color; g.lineWidth = lw; g.lineCap = 'round'; g.stroke();
}
function drawTitleMonas(g) {
  const INK = '#030a0e';
  // glow behind flame
  g.save(); g.globalCompositeOperation = 'lighter';
  g.fillStyle = radGrad(g, 216, 334, 4, 118, [[0, 'rgba(255,190,90,.62)'], [0.4, 'rgba(255,120,45,.25)'], [1, 'rgba(255,100,40,0)']]);
  g.fillRect(80, 200, 280, 270);
  g.restore();
  // base steps
  fillRR(g, 160, 692, 112, 18, 4, '#08171d', INK, 3.5);
  fillRR(g, 178, 678, 76, 18, 3, '#0c1f26', INK, 3.2);
  // shaft
  fillPoly(g, [[182, 678], [201, 414], [201, 398], [231, 398], [231, 414], [250, 678]], linGrad(g, 180, 0, 252, 0, [[0, '#061319'], [0.55, '#0e242c'], [1, '#173841']]), INK, 4);
  // rim light strip on right
  fillPoly(g, [[231, 398], [231, 414], [250, 678], [242, 678], [225, 414], [225, 398]], 'rgba(232,128,58,.65)');
  fillPoly(g, [[201, 404], [201, 414], [182, 678], [190, 678], [207, 414]], 'rgba(120,190,205,.22)');
  // cup
  fillPoly(g, [[197, 362], [235, 362], [228, 398], [204, 398]], linGrad(g, 196, 0, 236, 0, [[0, '#0a1c23'], [0.55, '#15323a'], [1, '#2a4650']]), INK, 4);
  fillRR(g, 192, 356, 48, 10, 5, '#10262e', INK, 3.5);
  fillPoly(g, [[232, 362], [235, 362], [228, 398], [224, 398]], 'rgba(246,185,59,.55)');
  // flame
  g.save();
  g.beginPath();
  g.moveTo(216, 300); g.bezierCurveTo(224, 320, 242, 334, 236, 350); g.bezierCurveTo(232, 363, 224, 366, 216, 366);
  g.bezierCurveTo(208, 366, 200, 363, 196, 350); g.bezierCurveTo(190, 334, 210, 322, 216, 300); g.closePath();
  g.fillStyle = linGrad(g, 0, 300, 0, 366, [[0, '#fff3b8'], [0.4, '#ffbf4a'], [0.8, '#f26a22'], [1, '#b3261e']]); g.fill();
  g.strokeStyle = 'rgba(255,225,150,.7)'; g.lineWidth = 2.5; g.stroke();
  g.beginPath();
  g.moveTo(217, 326); g.bezierCurveTo(222, 338, 230, 345, 225, 356); g.bezierCurveTo(222, 362, 212, 362, 208, 354); g.bezierCurveTo(204, 344, 214, 336, 217, 326); g.closePath();
  g.fillStyle = '#ffe89a'; g.fill();
  g.restore();
}
function drawTitleTower(g, r) {
  const INK = '#08060a';
  const cx = 1118;
  // glow behind crown & shaft
  g.save(); g.globalCompositeOperation = 'lighter';
  g.fillStyle = radGrad(g, cx, 164, 16, 260, [[0, 'rgba(255,172,72,.36)'], [0.45, 'rgba(255,100,40,.14)'], [1, 'rgba(255,90,40,0)']]);
  g.fillRect(cx - 280, -120, 560, 600);
  g.fillStyle = radGrad(g, cx - 40, 470, 20, 400, [[0, 'rgba(255,140,55,.12)'], [1, 'rgba(255,120,40,0)']]);
  g.fillRect(cx - 450, 60, 820, 780);
  g.restore();
  // base tier helper
  const drawTier = (x0, x1, yT, yB) => {
    // drop shadow
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x0 + 8, yT + 10, x1 - x0, yB - yT);
    fillRR(g, x0, yT, x1 - x0, yB - yT, 5, linGrad(g, 0, yT, 0, yB, [[0, '#6f481a'], [0.42, '#3f2814'], [1, '#1b1212']]), INK, 4.5);
    const n = Math.max(4, Math.round((x1 - x0) / 34));
    for (let i = 0; i < n; i++) {
      const x = x0 + 10 + i * ((x1 - x0 - 20) / (n - 1));
      strokeLine(g, x, yT + 8, x, yB - 6, 'rgba(255,210,120,.26)', 3);
      strokeLine(g, x + 3, yT + 8, x + 3, yB - 6, 'rgba(0,0,0,.35)', 2);
    }
    fillRR(g, x0 - 6, yT - 5, x1 - x0 + 12, 11, 3, goldH(g, x0 - 6, x1 + 6), INK, 3.2);
    const nw = Math.floor((x1 - x0 - 34) / 26);
    for (let i = 0; i < nw; i++) {
      const wx = x0 + 19 + i * 26, wy = yT + 24, lit = r() < 0.72;
      fillRR(g, wx, wy, 13, 20, 4, lit ? (r() < 0.6 ? '#ffd66b' : '#ff8a2a') : '#161018', 'rgba(10,6,10,.85)', 2);
    }
    strokeLine(g, x0 + 4, yB - 17, x1 - 4, yB - 17, 'rgba(255,205,110,.32)', 2.5);
    // glowing slit windows smaller on edges
    for (let i = 0; i < 3; i++) fillRR(g, x0 + 12 + i * 12, yT + 52, 6, 11, 2, r() < 0.7 ? '#ffb03b' : '#100c12');
    for (let i = 0; i < 3; i++) fillRR(g, x1 - 30 + i * 7, yT + 52, 5, 11, 2, r() < 0.6 ? '#ff7a2a' : '#100c12');
  };
  drawTier(916, 1322, 746, 820);
  drawTier(954, 1284, 690, 754);
  drawTier(992, 1244, 636, 696);

  // entrance arch on base tier
  fillRR(g, 1072, 766, 92, 56, 10, radGrad(g, cx, 806, 4, 58, [[0, '#ffd66b'], [0.4, '#ff8a2a'], [0.8, '#6e1e1b'], [1, '#120a10']]), INK, 4.5);
  strokeLine(g, 1078, 812, 1078, 784, '#d9a441', 4); strokeLine(g, 1158, 812, 1158, 784, '#d9a441', 4);
  g.beginPath(); g.arc(cx, 784, 40, Math.PI, 0); g.strokeStyle = '#d9a441'; g.lineWidth = 4.5; g.stroke();

  // main shaft faces
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(cx - 66, 274, 190, 370);
  fillRR(g, 1028, 270, 44, 372, 0, linGrad(g, 1028, 0, 1072, 0, [[0, '#ffe9a6'], [0.35, '#f6b93b'], [0.78, '#bb7a22'], [1, '#7a4c16']]), INK, 4);
  fillRR(g, 1068, 270, 100, 372, 0, linGrad(g, 0, 270, 0, 642, [[0, '#5c3c18'], [0.35, '#3d2712'], [1, '#1e1414']]), INK, 4);
  fillRR(g, 1168, 270, 42, 372, 0, linGrad(g, 1168, 0, 1210, 0, [[0, '#2c1c16'], [0.5, '#1a1214'], [1, '#0b090f']]), INK, 4);
  // horizontal gold ribs
  for (let y = 334; y < 632; y += 56) {
    fillRR(g, 1024, y, 188, 7, 2, linGrad(g, 1024, 0, 1212, 0, [[0, '#ffe9a6'], [0.35, '#e2a334'], [0.72, '#8a5817'], [1, '#2a1a14']]), INK, 2.2);
  }
  // vertical ribs
  for (const x of [1034, 1068, 1168, 1204]) strokeLine(g, x, 274, x, 638, 'rgba(18,10,8,.6)', 3);
  // windows on centre face
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 3; col++) {
      const wx = cx - 37 + col * 27, wy = 302 + row * 32;
      const rr = r();
      const lit = rr < 0.8;
      const colr = rr < 0.32 ? '#ffd66b' : rr < 0.56 ? '#ffb03b' : rr < 0.72 ? '#ff7a2a' : '#e23b2e';
      fillRR(g, wx, wy, 15, 21, 4, lit ? colr : '#120d14', 'rgba(7,5,9,.9)', 2.2);
      if (lit) { g.fillStyle = 'rgba(255,246,210,.45)'; g.fillRect(wx + 3, wy + 3, 4, 14); }
    }
  }
  // windows on side faces
  for (let row = 0; row < 12; row++) fillRR(g, 1040, 296 + row * 28, 7, 14, 3, row % 3 === 0 ? '#fff0b0' : 'rgba(64,32,10,.6)');
  for (let row = 0; row < 9; row++) fillRR(g, 1182, 312 + row * 34, 9, 14, 3, r() < 0.42 ? '#ff9a3c' : '#0c0910');
  // glowing greed cracks
  strokePath(g, [[1068, 300], [1078, 418], [1068, 500], [1084, 612]], 'rgba(255,95,42,.72)', 2.6);
  strokePath(g, [[1168, 356], [1156, 460], [1166, 540], [1152, 614]], 'rgba(255,168,58,.58)', 2.4);
  strokePath(g, [[1042, 366], [1052, 452], [1044, 540]], 'rgba(90,30,14,.55)', 2.4);
  // base cornice of shaft
  fillRR(g, 1016, 628, 206, 17, 4, goldH(g, 1016, 1222), INK, 4);

  // shoulder collar
  fillRR(g, 1006, 256, 226, 35, 11, goldV(g, 256, 291), INK, 5);
  strokeLine(g, 1014, 264, 1224, 264, 'rgba(255,246,206,.62)', 3);
  for (let i = 0; i < 5; i++) { fillCirc(g, 1036 + i * 41, 275, 6, i === 2 ? '#e23b2e' : '#8e1b1b', INK, 2.4); fillCirc(g, 1034 + i * 41, 273, 1.8, 'rgba(255,255,255,.7)'); }
  // head base
  fillRR(g, 1044, 224, 150, 40, 12, linGrad(g, 0, 224, 0, 264, [[0, '#38221a'], [1, '#140d12']]), INK, 5);
  // glowing eyes
  g.save(); g.globalCompositeOperation = 'lighter';
  g.fillStyle = radGrad(g, cx, 246, 2, 46, [[0, 'rgba(255,205,95,.92)'], [0.4, 'rgba(255,85,42,.48)'], [1, 'rgba(255,60,30,0)']]);
  g.fillRect(cx - 52, 198, 104, 88);
  g.restore();
  fillEll(g, cx - 22, 246, 11.5, 5.6, '#ffd66b', INK, 2); fillEll(g, cx + 22, 246, 11.5, 5.6, '#ffd66b', INK, 2);
  fillCirc(g, cx - 22, 246, 2.6, '#e23b2e'); fillCirc(g, cx + 22, 246, 2.6, '#e23b2e');
  // crown prongs
  const prong = (pts, topCol = '#ffe9a6') => fillPoly(g, pts, linGrad(g, 0, 44, 0, 240, [[0, topCol], [0.42, '#f6b93b'], [0.82, '#c58522'], [1, '#7e4e13']]), INK, 5.2);
  prong([[1026, 226], [1028, 118], [1060, 196], [1078, 230]]);
  prong([[1056, 214], [1076, 88], [1101, 208]]);
  prong([[1092, 212], [1118, 44], [1144, 212]], '#fff2c0');
  prong([[1135, 208], [1160, 88], [1180, 214]]);
  prong([[1158, 230], [1176, 196], [1208, 118], [1210, 226]]);
  // inner facet shadows on prongs
  fillPoly(g, [[1118, 56], [1136, 208], [1118, 208]], 'rgba(90,48,10,.34)');
  fillPoly(g, [[1076, 102], [1090, 208], [1078, 208]], 'rgba(90,48,10,.3)');
  fillPoly(g, [[1160, 102], [1172, 208], [1160, 208]], 'rgba(90,48,10,.34)');
  // crown band
  fillRR(g, 1020, 198, 196, 42, 10, goldH(g, 1020, 1216), INK, 5.5);
  fillRR(g, 1028, 206, 180, 9, 4, 'rgba(255,246,206,.48)');
  for (const [gx, col] of [[1046, '#4bd6e6'], [1082, '#e23b2e'], [1118, '#e23b2e'], [1154, '#e23b2e'], [1190, '#4bd6e6']]) {
    fillEll(g, gx, 221, 8, 10, col, INK, 2.8); fillCirc(g, gx - 2, 218, 2.4, 'rgba(255,255,255,.8)');
  }
  // crown orb
  fillCirc(g, cx, 80, 13, radGrad(g, cx - 4, 74, 2, 16, [[0, '#fff6d0'], [0.5, '#ffb03b'], [1, '#e23b2e']]), INK, 4.5);
  fillCirc(g, cx, 48, 8, '#ffe08a', INK, 3.5);
  // prong highlight lines
  for (const [x1, y1, x2, y2] of [[1036, 196, 1034, 140], [1076, 194, 1078, 128], [1118, 190, 1118, 82], [1158, 194, 1158, 128], [1198, 198, 1202, 140]]) strokeLine(g, x1, y1, x2, y2, 'rgba(255,246,206,.55)', 3);

  // corruption tendrils wrapping the base
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  const tendrils = [
    [[900, 824], [934, 764], [1002, 784], [1040, 730], [1118, 762], [1162, 718], [1232, 750], [1306, 710]],
    [[870, 794], [920, 746], [954, 800], [1010, 772]],
    [[1342, 808], [1300, 770], [1264, 794], [1220, 740]],
    [[898, 826], [880, 786], [852, 780]],
  ];
  for (const pts of tendrils) { strokePath(g, pts, 'rgba(18,10,16,.88)', 17); strokePath(g, pts, 'rgba(104,24,28,.7)', 6); }
  for (const pts of tendrils) strokePath(g, pts.map(q => [q[0] + 2, q[1] - 5]), 'rgba(255,110,50,.22)', 2.5);
  g.restore();
}

function paintTitlePlate(g, r) {
  const W = TITLE_W, H = TITLE_H, SX = 985, SY = 362;
  g.lineJoin = 'round'; g.lineCap = 'round';
  // 1. sky gradient
  g.fillStyle = linGrad(g, 0, 0, 0, H, [[0, '#040a10'], [0.18, '#08161d'], [0.36, '#0e252c'], [0.52, '#193138'], [0.64, '#3a332d'], [0.74, '#6c3323'], [0.82, '#a24a22'], [0.88, '#c75b25'], [0.93, '#3f1b18'], [1, '#0c0a0d']]);
  g.fillRect(0, 0, W, H);
  g.fillStyle = radGrad(g, 110, 50, 10, 580, [[0, 'rgba(32,96,108,.44)'], [0.5, 'rgba(18,52,72,.2)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(0, 0, 780, 650);
  g.fillStyle = radGrad(g, 1290, 40, 10, 520, [[0, 'rgba(86,34,90,.34)'], [0.5, 'rgba(42,24,64,.16)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(700, 0, 800, 600);

  // diagonal speed hatch top corners
  g.save();
  g.strokeStyle = 'rgba(180,230,235,.045)'; g.lineWidth = 2;
  for (let i = 0; i < 30; i++) { g.beginPath(); g.moveTo(-40 + i * 22, -10); g.lineTo(-260 + i * 22, 430); g.stroke(); }
  for (let i = 0; i < 20; i++) { g.beginPath(); g.moveTo(1490 - i * 26, -10); g.lineTo(1680 - i * 26, 320); g.stroke(); }
  g.restore();

  // radial sun rays
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU + 0.12, w = 0.034 + (i % 3) * 0.013;
    fillPoly(g, [[SX, SY], [SX + Math.cos(a - w) * 1500, SY + Math.sin(a - w) * 1500], [SX + Math.cos(a + w) * 1500, SY + Math.sin(a + w) * 1500]], 'rgba(255,150,70,.038)');
  }
  g.fillStyle = radGrad(g, SX, SY, 120, 580, [[0, 'rgba(255,146,52,.48)'], [0.42, 'rgba(255,92,38,.2)'], [1, 'rgba(255,80,30,0)']]);
  g.fillRect(SX - 600, SY - 600, 1200, 1200);
  g.restore();

  // 2. sun disc
  g.save();
  g.beginPath(); g.arc(SX, SY, 236, 0, TAU); g.clip();
  g.fillStyle = radGrad(g, SX - 70, SY - 96, 18, 330, [[0, '#ffe88e'], [0.32, '#ffb03b'], [0.62, '#ff6a1f'], [0.86, '#d21f1f'], [1, '#8e1222']]);
  g.fillRect(SX - 250, SY - 250, 500, 500);
  // retro scan stripes in lower sun
  for (let i = 0; i < 7; i++) fillRR(g, SX - 250, SY + 26 + i * 31, 500, 6 + i * 1.4, 4, 'rgba(74,9,22,.52)');
  for (let i = 0; i < 8; i++) {
    const a = r() * TAU, rr = r() * 196;
    fillEll(g, SX + Math.cos(a) * rr, SY + Math.sin(a) * rr, 18 + r() * 46, 10 + r() * 24, 'rgba(110,18,24,.2)', null, 0, r() * 3);
  }
  // rim light
  g.beginPath(); g.arc(SX, SY, 226, Math.PI * 1.02, Math.PI * 1.68); g.strokeStyle = 'rgba(255,242,188,.68)'; g.lineWidth = 6; g.stroke();
  g.restore();

  // 3. background swirling clouds / smoke ribbons
  const ribbons = [
    [[-80, 220], [140, 120], [330, 220], [590, 132]],
    [[420, 110], [620, 52], [760, 140], [880, 94]],
    [[1180, 130], [1300, 70], [1400, 150], [1510, 96]],
    [[-60, 410], [90, 350], [200, 420], [360, 360]],
    [[560, 250], [700, 206], [790, 262], [900, 220]],
    [[1220, 250], [1320, 210], [1380, 280], [1500, 240]],
  ];
  for (let i = 0; i < ribbons.length; i++) {
    titleBezierRibbon(g, ribbons[i], 34 + (i % 3) * 8, 'rgba(5,16,22,.58)');
    titleBezierRibbon(g, ribbons[i].map(p => [p[0], p[1] + 12]), 5, i % 2 ? 'rgba(255,130,65,.15)' : 'rgba(80,150,165,.13)');
  }
  // clouds crossing sun (in front, dark + rim)
  fillEll(g, 842, 492, 372, 44, 'rgba(14,30,36,.78)', null, 0, -0.1);
  fillEll(g, 1090, 512, 310, 28, 'rgba(255,130,60,.24)', null, 0, -0.06);
  fillEll(g, 1172, 300, 286, 32, 'rgba(10,24,32,.62)', null, 0, 0.07);
  fillEll(g, 900, 256, 240, 22, 'rgba(8,22,30,.46)', null, 0, -0.05);
  fillEll(g, 990, 586, 360, 36, 'rgba(52,36,42,.55)', null, 0, 0.03);

  // 4. far skyline
  for (let x = -20; x < 1460;) {
    const w = 24 + r() * 48, h = 34 + r() * 112;
    g.fillStyle = r() < 0.5 ? '#16373d' : '#123037';
    g.fillRect(x, 680 - h, w, h + 12);
    if (r() < 0.35) g.fillRect(x + w * 0.45, 680 - h - 16, 3, 16);
    for (let k = 0; k < 4; k++) if (r() < 0.5) { g.fillStyle = 'rgba(255,180,90,.34)'; g.fillRect(x + 4 + r() * (w - 8), 680 - h + 6 + r() * (h - 12), 3, 4); }
    x += w + 2 + r() * 10;
  }
  g.fillStyle = linGrad(g, 0, 570, 0, 692, [[0, 'rgba(255,120,55,0)'], [1, 'rgba(255,125,55,.24)']]);
  g.fillRect(0, 570, W, 122);

  // 5. near skyline / financial district behind right
  for (let x = 1256; x < 1470;) {
    const w = 28 + r() * 34, h = 100 + r() * 150;
    g.fillStyle = ['#0b1c23', '#0d222a', '#09171d'][(r() * 3) | 0];
    g.fillRect(x, 806 - h, w, h);
    fillPoly(g, [[x, 806 - h], [x + w / 2, 806 - h - 16], [x + w, 806 - h]], '#0e242c');
    for (let wy = 806 - h + 12; wy < 792; wy += 16) for (let wx = x + 6; wx < x + w - 5; wx += 11) {
      if (r() < 0.3) { g.fillStyle = r() < 0.6 ? 'rgba(255,185,90,.6)' : 'rgba(80,225,225,.5)'; g.fillRect(wx, wy, 4, 5); }
    }
    x += w + 3 + r() * 9;
  }
  // low near skyline strip across whole poster (base 756)
  for (let x = -20; x < 1460;) {
    const w = 30 + r() * 52, h = 24 + r() * 62;
    g.fillStyle = ['#0b1d23', '#091920', '#0d2228'][(r() * 3) | 0];
    g.fillRect(x, 756 - h, w, h + 30);
    if (r() < 0.35) fillPoly(g, [[x - 4, 756 - h], [x + w / 2, 756 - h - 15], [x + w + 4, 756 - h]], '#0d2127');
    for (let k = 0; k < 5; k++) if (r() < 0.4) { g.fillStyle = r() < 0.75 ? 'rgba(255,170,80,.55)' : 'rgba(255,100,70,.5)'; g.fillRect(x + 5 + r() * (w - 10), 756 - h + 6 + r() * (h - 12), 4, 5); }
    x += w + 3 + r() * 12;
  }
  // warm haze rim above skyline
  g.fillStyle = linGrad(g, 0, 650, 0, 770, [[0, 'rgba(255,120,55,0)'], [1, 'rgba(255,120,55,.16)']]);
  g.fillRect(0, 650, W, 120);

  // 6. Monas-like obelisk
  drawTitleMonas(g);

  // 7. colossal corrupted golden tower
  drawTitleTower(g, r);

  // 8. foreground Jakarta roofs / warung silhouettes / street strip
  // smoke bank around tower base (front, low)
  for (let i = 0; i < 12; i++) {
    const cx = 880 + i * 42 + (r() - 0.5) * 30, cy = 832 + (r() - 0.5) * 18;
    fillEll(g, cx, cy, 74 + r() * 50, 26 + r() * 18, i % 3 === 0 ? '#2c1c1f' : '#0b181e');
  }
  fillEll(g, 960, 824, 320, 28, 'rgba(255,115,50,.14)');
  // left warung roofs
  const roofs = [[26, 812, 86, 48], [108, 826, 76, 42], [188, 808, 92, 54], [276, 832, 78, 40], [352, 842, 72, 34], [438, 850, 84, 30], [540, 856, 92, 26], [650, 862, 86, 24], [752, 864, 72, 22], [1206, 850, 86, 30], [1308, 842, 76, 36], [1392, 848, 74, 32]];
  for (const [rx, ry, rw, rh] of roofs) {
    g.fillStyle = '#061217'; g.fillRect(rx, ry, rw, 900 - ry);
    fillPoly(g, [[rx - 12, ry + 2], [rx + rw / 2, ry - rh], [rx + rw + 12, ry + 2]], ['#081a20', '#0a1f26', '#07161c'][(r() * 3) | 0], '#030a0d', 3);
    // warm rim on roof edge
    strokeLine(g, rx + rw / 2, ry - rh + 2, rx + rw + 10, ry + 1, 'rgba(232,120,55,.42)', 2.4);
    // roof tile ridges
    for (let k = 1; k < 3; k++) strokeLine(g, rx + (rw * k) / 4, ry - rh * (1 - k / 4) * 0.85, rx + rw * 0.15 + (rw * k) / 4, ry, 'rgba(0,0,0,.35)', 2);
    // tiny window
    if (r() < 0.6) { g.fillStyle = 'rgba(255,175,80,.72)'; g.fillRect(rx + rw * 0.42, ry + 16, 10, 12); g.fillStyle = 'rgba(255,175,80,.16)'; g.beginPath(); g.arc(rx + rw * 0.42 + 5, ry + 22, 22, 0, TAU); g.fill(); }
  }
  // warung poles + sagging cables left
  g.strokeStyle = '#051015'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(70, 760); g.lineTo(66, 866); g.stroke();
  g.beginPath(); g.moveTo(296, 742); g.lineTo(302, 866); g.stroke();
  g.lineWidth = 2.5; g.strokeStyle = 'rgba(4,12,16,.9)';
  g.beginPath(); g.moveTo(66, 764); g.quadraticCurveTo(180, 812, 300, 746); g.stroke();
  g.beginPath(); g.moveTo(300, 748); g.quadraticCurveTo(400, 790, 500, 770); g.stroke();
  // tiny hanging lanterns on cables
  for (const [lx, ly] of [[132, 788], [190, 796], [250, 780], [360, 782], [430, 784]]) {
    g.fillStyle = '#ff9a3c'; g.beginPath(); g.arc(lx, ly + 8, 5, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,150,60,.22)'; g.beginPath(); g.arc(lx, ly + 8, 16, 0, TAU); g.fill();
  }
  // foreground street / bottom slab
  g.fillStyle = linGrad(g, 0, 838, 0, 900, [[0, 'rgba(6,16,21,.2)'], [0.35, '#061117'], [1, '#02080b']]);
  g.fillRect(0, 838, W, 62);
  // diagonal specular streaks on dark foreground
  fillPoly(g, [[180, 900], [520, 860], [610, 860], [270, 900]], 'rgba(70,150,165,.07)');
  fillPoly(g, [[1040, 900], [1320, 858], [1380, 858], [1100, 900]], 'rgba(255,150,70,.07)');
  // foreground vertical poles right
  for (const [px, py] of [[1272, 790], [1392, 804]]) { g.strokeStyle = '#040d11'; g.lineWidth = 4; g.beginPath(); g.moveTo(px, py); g.lineTo(px - 3, 862); g.stroke(); }

  // 9. halftone textures (upper right & lower left)
  g.save();
  for (let j = 0; j < 13; j++) {
    for (let i = 0; i < 24; i++) {
      const x = 1048 + i * 16 + (j % 2) * 8, y = 16 + j * 14;
      const edge = clamp((x - 1048) / 392, 0, 1) * clamp(1 - y / 196, 0, 1) + clamp((j - 6) / 7, 0, 1) * 0.25;
      const rad = clamp(edge, 0, 1) * 4.2;
      if (rad > 0.5) { g.fillStyle = 'rgba(4,12,16,.5)'; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill(); }
    }
  }
  for (let j = 0; j < 10; j++) {
    for (let i = 0; i < 20; i++) {
      const x = 16 + i * 16 + (j % 2) * 8, y = 760 + j * 14;
      const edge = clamp(1 - i / 20, 0, 1) * clamp(1 - (y - 760) / 142, 0, 1);
      const rad = clamp(edge, 0, 1) * 4;
      if (rad > 0.5) { g.fillStyle = 'rgba(2,7,10,.55)'; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill(); }
    }
  }
  g.restore();

  // 10. calm/dark lower-center hero stage zone
  g.save();
  g.translate(688, 700); g.scale(1, 0.84);
  g.fillStyle = radGrad(g, 0, 0, 40, 400, [[0, 'rgba(3,9,12,.52)'], [0.55, 'rgba(3,9,12,.34)'], [1, 'rgba(3,9,12,0)']]);
  g.fillRect(-420, -420, 840, 840);
  g.restore();
  g.fillStyle = linGrad(g, 0, 610, 0, 900, [[0, 'rgba(3,8,11,0)'], [0.55, 'rgba(3,8,11,.3)'], [1, 'rgba(2,6,9,.66)']]);
  g.fillRect(0, 610, W, 290);

  // 11. final vignette + corner texture
  const vg = radGrad(g, W * 0.54, H * 0.44, 260, 920, [[0, 'rgba(2,6,9,0)'], [0.62, 'rgba(2,6,9,.24)'], [1, 'rgba(1,4,7,.82)']]);
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  // top edge dark cap
  g.fillStyle = linGrad(g, 0, 0, 0, 74, [[0, 'rgba(1,4,7,.62)'], [1, 'rgba(1,4,7,0)']]);
  g.fillRect(0, 0, W, 74);
}

const TITLE_P = (() => {
  const r = mulberry32(9090);
  const embers = Array.from({ length: 36 }, () => ({ x: r(), y: r(), sp: 0.55 + r() * 1.15, amp: 0.01 + r() * 0.028, ph: r() * TAU, sz: 1.2 + r() * 2.4, drift: 0.012 + r() * 0.03, col: r() < 0.34 ? '#ffd27a' : r() < 0.7 ? '#ff9a3c' : '#ff5a2a' }));
  const notes = Array.from({ length: 14 }, (_, i) => ({
    x: (i * 0.173 + r() * 0.07) % 1, y: 0.06 + r() * 0.62, sp: 0.014 + r() * 0.028, amp: 0.012 + r() * 0.026,
    ph: r() * TAU, fl: 0.9 + r() * 1.6, rotSp: (r() - 0.5) * 2.2, sz: 0.72 + r() * 0.6, kind: i % 3,
  }));
  const dust = Array.from({ length: 22 }, () => ({ x: r(), y: r(), sp: 0.08 + r() * 0.22, ph: r() * TAU, amp: 0.008 + r() * 0.018, sz: 0.6 + r() * 1.3 }));
  const smokes = Array.from({ length: 6 }, (_, i) => ({ x: r(), y: 0.05 + r() * 0.34, sp: 0.005 + r() * 0.012, rx: 0.16 + r() * 0.17, ry: 0.03 + r() * 0.042, a: 0.17 + r() * 0.13, ph: r() * 6, front: i >= 4 }));
  return { embers, notes, dust, smokes };
})();
const TITLE_BOLTS = [
  { period: 5.9, phase: 0.4, col: '#bfeaff', pts: [[372, -8], [338, 74], [356, 86], [302, 160], [322, 168], [276, 250], [292, 256], [262, 312]], branches: [[[322, 168], [360, 190], [372, 214]], [[302, 160], [270, 178], [252, 204]]] },
  { period: 7.1, phase: 3.2, col: '#ffeab0', pts: [[832, -10], [806, 52], [826, 62], [790, 118], [808, 124], [780, 178], [794, 184], [772, 222]], branches: [[[808, 124], [846, 142], [858, 168]]] },
  { period: 6.5, phase: 1.1, col: '#a8e4ff', pts: [[1368, 44], [1318, 96], [1336, 106], [1272, 156], [1290, 166], [1236, 204], [1250, 212], [1206, 242]], branches: [[[1272, 156], [1300, 190], [1304, 216]], [[1336, 106], [1378, 120], [1392, 140]]] },
];
function getTitlePlate(tw, th) {
  if (typeof document === 'undefined') return null;
  const key = `${tw}x${th}`;
  if (titlePlateCache.has(key)) return titlePlateCache.get(key);
  if (titlePlateCache.size >= 3) titlePlateCache.delete(titlePlateCache.keys().next().value);
  const c = document.createElement('canvas');
  c.width = tw; c.height = th;
  const g = c.getContext('2d');
  if (!g) { titlePlateCache.set(key, null); return null; }
  g.scale(tw / TITLE_W, th / TITLE_H);
  paintTitlePlate(g, mulberry32(9091));
  titlePlateCache.set(key, c);
  return c;
}

export function drawTitleBackdrop(ctx, W, H, time) {
  if (!ctx) return;
  const w = Number.isFinite(W) && W > 0 ? W : 1440;
  const h = Number.isFinite(H) && H > 0 ? H : 900;
  const t = Number.isFinite(time) ? time : 0;
  const sx = w / TITLE_W, sy = h / TITLE_H;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  ctx.scale(sx, sy);
  // static painted plate, cached at a resolution matching common targets (1:1 sampling at 1440x900 / 1920x1080)
  const tw = w <= 1500 ? 1440 : w <= 2000 ? 1920 : 2400;
  const th = tw === 1440 ? 900 : tw === 1920 ? 1080 : 1350;
  const plate = getTitlePlate(tw, th);
  if (plate) ctx.drawImage(plate, 0, 0, TITLE_W, TITLE_H);
  else paintTitlePlate(ctx, mulberry32(9091));

  // pulsing sun & crown glow (pre-rendered radial sprites, no per-frame gradients)
  const sunGlow = getGlowSprite('#ff8f3c');
  if (sunGlow) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.12 + 0.06 * Math.sin(t * 0.8);
    ctx.drawImage(sunGlow, 985 - 610, 362 - 610, 1220, 1220);
    ctx.globalAlpha = 0.17 + 0.09 * Math.sin(t * 1.25 + 0.6);
    ctx.drawImage(sunGlow, 1118 - 270, 160 - 270, 540, 540);
    ctx.restore();
  }

  // drifting parallax smoke wisps (pre-rendered soft sprites)
  const tSmoke = SPR_SMOKE_TITLE(), tSmokeWarm = SPR_SMOKE_WARM();
  for (const s of TITLE_P.smokes) {
    const cx = frac(s.x + t * s.sp) * (TITLE_W + 560) - 280;
    const cy = s.y * TITLE_H + Math.sin(t * 0.2 + s.ph) * 16;
    const rx = s.rx * TITLE_W, ry = s.ry * TITLE_H;
    const a = s.a * (0.82 + 0.18 * Math.sin(t * 0.33 + s.ph));
    drawSoftSprite(ctx, tSmoke, cx, cy, rx, ry, a / 0.86);
    drawSoftSprite(ctx, tSmokeWarm, cx + rx * 0.06, cy + ry * 0.24, rx * 0.5, ry * 0.5, a * 0.26, 'lighter');
  }

  // three jagged lightning accents (always faintly live, occasional flashes)
  for (let i = 0; i < TITLE_BOLTS.length; i++) {
    const b = TITLE_BOLTS[i];
    const env = lightningEnv(t, b.period, b.phase);
    const inten = 0.24 + 0.76 * env + 0.06 * Math.sin(t * 31 + i * 2.1);
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // layered additive strokes replace expensive shadowBlur (keeps title at 60fps)
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(b.col, inten * 0.1); ctx.lineWidth = 22;
    polyPath(ctx, b.pts, false); ctx.stroke();
    ctx.strokeStyle = rgba(b.col, inten * 0.24); ctx.lineWidth = 11;
    polyPath(ctx, b.pts, false); ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = rgba(b.col, inten * 0.88); ctx.lineWidth = 3.6;
    polyPath(ctx, b.pts, false); ctx.stroke();
    for (const br of b.branches) {
      ctx.lineWidth = 3.4; ctx.strokeStyle = rgba(b.col, inten * 0.26);
      polyPath(ctx, br, false); ctx.stroke();
      ctx.lineWidth = 2.1; ctx.strokeStyle = rgba(b.col, inten * 0.68);
      polyPath(ctx, br, false); ctx.stroke();
    }
    ctx.strokeStyle = `rgba(255,255,255,${(inten * 0.82).toFixed(3)})`; ctx.lineWidth = 1.6;
    polyPath(ctx, b.pts, false); ctx.stroke();
    // soft node glow at top strike point
    glowDot(ctx, b.pts[0][0], 12, 54, b.col, 0.25 * inten);
    ctx.restore();
  }

  // floating banknotes (tumbling, mid-depth)
  const noteCols = ['#d9d2a4', '#bfd0a2', '#e6d7a8'];
  for (const n of TITLE_P.notes) {
    const nx = frac(n.x + t * n.sp) * (TITLE_W + 180) - 90;
    const ny = n.y * TITLE_H + Math.sin(t * 0.85 + n.ph) * n.amp * TITLE_H;
    const flip = 0.28 + 0.72 * Math.abs(Math.cos(t * n.fl + n.ph));
    const rot = t * n.rotSp + n.ph;
    ctx.save();
    ctx.translate(nx, ny); ctx.rotate(rot); ctx.scale(n.sz, n.sz * flip);
    ctx.globalAlpha = 0.86;
    ctx.fillStyle = 'rgba(0,0,0,.28)'; fillRR(ctx, -16, -7, 37, 20, 3, 'rgba(0,0,0,.28)');
    fillRR(ctx, -18, -10, 36, 20, 3, noteCols[n.kind], 'rgba(14,22,18,.85)', 2.4);
    fillRR(ctx, -14, -6, 28, 12, 2, null, 'rgba(52,78,58,.55)', 1.6);
    fillEll(ctx, 0, 0, 5.5, 4.2, 'rgba(52,78,58,.5)');
    ctx.fillStyle = 'rgba(255,255,255,.22)'; fillRR(ctx, -15, -8, 30, 4, 2, 'rgba(255,255,255,.22)');
    ctx.restore();
  }
  // gold dust specks
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of TITLE_P.dust) {
    const dx = frac(p.x + t * p.sp * 0.05 + Math.sin(t * 0.4 + p.ph) * p.amp) * TITLE_W;
    const dy = frac(p.y - t * p.sp * 0.025) * TITLE_H;
    const tw = 0.45 + 0.55 * Math.sin(t * (1.1 + p.sp * 4) + p.ph);
    if (tw > 0.2) { ctx.fillStyle = `rgba(255,220,150,${(0.35 * tw).toFixed(3)})`; ctx.beginPath(); ctx.arc(dx, dy, p.sz, 0, TAU); ctx.fill(); }
  }
  // rising embers
  for (const p of TITLE_P.embers) {
    const yy = frac(p.y - t * p.sp * 0.05);
    const xx = frac(p.x + t * p.drift * 0.05 + Math.sin(t * 0.55 + p.ph) * p.amp);
    const px = xx * TITLE_W, py = yy * TITLE_H;
    const tw = 0.5 + 0.5 * Math.sin(t * (2.0 + p.sp) + p.ph * 2);
    glowDot(ctx, px, py, p.sz * 7, p.col, 0.3 * tw);
    ctx.fillStyle = rgba(p.col, (0.55 + 0.42 * tw).toFixed(3));
    ctx.beginPath(); ctx.arc(px, py, p.sz, 0, TAU); ctx.fill();
    ctx.fillStyle = `rgba(255,244,212,${(0.42 * tw).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(px - p.sz * 0.25, py - p.sz * 0.25, p.sz * 0.42, 0, TAU); ctx.fill();
  }
  ctx.restore();

  // gentle extra corner vignette to frame text-safe menus
  ctx.save();
  const vg = radGrad(ctx, TITLE_W * 0.54, TITLE_H * 0.46, 420, 950, [[0, 'rgba(1,5,8,0)'], [0.7, 'rgba(1,5,8,.12)'], [1, 'rgba(1,5,8,.42)']]);
  ctx.fillStyle = vg; ctx.fillRect(0, 0, TITLE_W, TITLE_H);
  ctx.restore();
  ctx.restore();
}
