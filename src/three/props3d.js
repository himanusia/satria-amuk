// SATRIA AMUK 3D — procedural pickup & destructible prop models.
// Units = legacy data px, Y up, origin at ground contact (base y = 0).
// Models front-face +Z (toward the 3rd-person gameplay camera).
// Geometry / texture / shared-material caches are module level; per-instance
// state (bob phase, hit flash, per-instance toon materials) lives in closures.
//
// API:
//   createPickup3D(type)      type: 'coin' | 'heal' | 'orb'   -> { group, update(dt, time), dispose() }
//   createDestructible3D(type) type: 'crate' | 'barrel' | 'urn' | 'goldpile'
//                              -> { group, update(dt, time, info), dispose() }
//   info = { hitFlash: 0..1, hpRatio: 0..1 }

import * as THREE from 'three';
import {
  toonMat, basicMat, addOutline, canvasTexture, glowSprite,
  TAU, clamp, mulberry32,
} from './kit.js';

const FONT_COND = 'Impact, "Arial Black", "Archivo Black", sans-serif';
const FONT_BLACK = '"Arial Black", "Arial Bold", Impact, sans-serif';
const FONT_UI = '"Arial Black", Impact, sans-serif';

// ---------------------------------------------------------------------------
// Caches (shared, never disposed by instances)
// ---------------------------------------------------------------------------
const _geo = new Map();
function cacheGeo(key, make) {
  let g = _geo.get(key);
  if (!g) { g = make(); g.userData.sharedGeometry = true; _geo.set(key, g); }
  return g;
}

const _mats = new Map();
function cacheMat(key, make) {
  let m = _mats.get(key);
  if (!m) { m = make(); m.userData.sharedMaterial = true; _mats.set(key, m); }
  return m;
}

const _tex = new Map();
function cacheTex(key, make) {
  let t = _tex.get(key);
  if (!t) { t = make(); t.userData.sharedMap = true; _tex.set(key, t); }
  return t;
}

function sharedToon(key, color, opts) { return cacheMat('t:' + key, () => toonMat(color, opts)); }
function sharedBasic(key, color, opts) { return cacheMat('b:' + key, () => basicMat(color, opts)); }

// ---------------------------------------------------------------------------
// Small builders
// ---------------------------------------------------------------------------
function mesh(geometry, material, o = {}) {
  const m = new THREE.Mesh(geometry, material);
  if (o.pos) m.position.set(o.pos[0], o.pos[1], o.pos[2]);
  if (o.rot) m.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
  if (o.scale !== undefined) {
    if (typeof o.scale === 'number') m.scale.setScalar(o.scale);
    else m.scale.set(o.scale[0], o.scale[1], o.scale[2]);
  }
  if (o.outline) addOutline(m, typeof o.outline === 'number' ? o.outline : 1.05);
  if (o.order !== undefined) m.renderOrder = o.order;
  if (o.name) m.name = o.name;
  return m;
}

const shadowGeo = cacheGeo('shadow.circle', () => new THREE.CircleGeometry(1, 24));
function makeShadow(rx, rz, opacity = 0.34, y = 1.2) {
  const mat = cacheMat('shadow.' + opacity, () => basicMat(0x000000, { transparent: true, opacity, depthWrite: false }));
  const m = new THREE.Mesh(shadowGeo, mat);
  m.rotation.x = -Math.PI / 2;
  m.scale.set(rx, rz, 1);
  m.position.y = y;
  m.renderOrder = 0;
  m.userData.isBlobShadow = true;
  return m;
}

/** 4-point sparkle star (outer points on the cardinal axes unless rotated). */
function starGeoMake(outer, inner, depth, bevel) {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 2 + (i / 8) * TAU;
    const r = (i % 2 === 0) ? outer : inner;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth, steps: 1, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 1,
  });
  g.translate(0, 0, -depth / 2);
  return g;
}

function disposeGroup(root) {
  if (!root) return;
  const geos = new Set();
  const mats = new Set();
  root.traverse((o) => {
    if (o.geometry && !o.geometry.userData.sharedGeometry) geos.add(o.geometry);
    if (o.userData && o.userData.isOutline) return;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of list) {
      if (m && m.isMaterial && !m.userData.sharedMaterial) mats.add(m);
    }
  });
  for (const g of geos) { try { g.dispose(); } catch (_) { /* ignore */ } }
  for (const m of mats) { try { m.dispose(); } catch (_) { /* ignore */ } }
}

// ---------------------------------------------------------------------------
// Canvas textures (cached)
// ---------------------------------------------------------------------------
function fontToWidth(ctx, text, targetW, weight, family) {
  ctx.font = `${weight} 100px ${family}`;
  const w = ctx.measureText(text).width || 1;
  const size = Math.max(8, Math.floor(100 * targetW / w));
  ctx.font = `${weight} ${size}px ${family}`;
  return size;
}

function starPath(ctx, cx, cy, rOut, rIn, points = 5, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? rOut : rIn;
    const a = rot + (i / (points * 2)) * TAU;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function texCrateWood() {
  return cacheTex('crateWood', () => canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#b2743a'; ctx.fillRect(0, 0, w, h);
    const rows = 4, rh = h / rows;
    const rnd = mulberry32(913);
    const cols = ['#b97b40', '#ac6c33', '#c08246', '#b07138'];
    for (let i = 0; i < rows; i++) {
      ctx.fillStyle = cols[i]; ctx.fillRect(0, i * rh, w, rh);
      for (let k = 0; k < 7; k++) {
        const y = i * rh + 9 + rnd() * (rh - 18);
        ctx.strokeStyle = `rgba(96,55,24,${(0.14 + rnd() * 0.16).toFixed(3)})`;
        ctx.lineWidth = 1.5 + rnd() * 1.5;
        ctx.beginPath();
        const ph = rnd() * 10, amp = 2 + rnd() * 3;
        ctx.moveTo(0, y);
        for (let x = 16; x <= w; x += 16) ctx.lineTo(x, y + Math.sin(x * 0.05 + ph) * amp);
        ctx.stroke();
      }
      if (i % 2 === 0) {
        ctx.strokeStyle = 'rgba(86,48,20,.42)'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.ellipse(64 + rnd() * 128, i * rh + rh * 0.5, 8, 4.2, 0, 0, TAU); ctx.stroke();
      }
      // dark plank groove + top bevel light
      ctx.fillStyle = '#4a2a12'; ctx.fillRect(0, i * rh - 2.5, w, 5);
      ctx.fillStyle = 'rgba(255,226,172,.24)'; ctx.fillRect(0, i * rh + 2.8, w, 2.6);
      // nails
      for (const nx of [14, w - 14]) {
        ctx.fillStyle = '#3c2210'; ctx.beginPath(); ctx.arc(nx, i * rh + rh * 0.5, 3.8, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,232,186,.55)'; ctx.beginPath(); ctx.arc(nx - 1.2, i * rh + rh * 0.5 - 1.2, 1.2, 0, TAU); ctx.fill();
      }
    }
    ctx.strokeStyle = 'rgba(58,28,10,.55)'; ctx.lineWidth = 8; ctx.strokeRect(4, 4, w - 8, h - 8);
  }));
}

function texCrateLabel() {
  return cacheTex('crateLabel', () => canvasTexture(256, 150, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // paper sheet
    ctx.fillStyle = '#f8eed6';
    ctx.beginPath(); ctx.roundRect(6, 6, w - 12, h - 12, 10); ctx.fill();
    // paper crease + tint
    ctx.fillStyle = 'rgba(196,158,102,.22)'; ctx.fillRect(14, 70, w - 28, 2);
    // borders
    ctx.strokeStyle = '#2c180c'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.roundRect(10, 10, w - 20, h - 20, 8); ctx.stroke();
    ctx.strokeStyle = '#b3261f'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.roundRect(19, 19, w - 38, h - 38, 5); ctx.stroke();
    // red star
    starPath(ctx, w / 2, 45, 15, 6.3, 5); ctx.fillStyle = '#c8261f'; ctx.fill();
    ctx.strokeStyle = '#7c140f'; ctx.lineWidth = 2; ctx.stroke();
    // BANTUAN
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    fontToWidth(ctx, 'BANTUAN', 192, 900, FONT_COND);
    ctx.strokeStyle = '#f8eed6'; ctx.lineWidth = 7; ctx.strokeText('BANTUAN', w / 2, 92);
    ctx.fillStyle = '#2b1609'; ctx.fillText('BANTUAN', w / 2, 92);
    // subline
    fontToWidth(ctx, 'UNTUK RAKYAT', 142, 900, FONT_UI);
    ctx.fillStyle = '#a52a1c'; ctx.fillText('UNTUK RAKYAT', w / 2, 124);
    // tape strips at top-left & bottom-right corners
    ctx.fillStyle = 'rgba(224,190,130,0.8)';
    ctx.save(); ctx.translate(22, 17); ctx.rotate(-0.62); ctx.fillRect(-20, -8, 42, 16); ctx.restore();
    ctx.save(); ctx.translate(w - 22, h - 17); ctx.rotate(-0.62); ctx.fillRect(-22, -8, 42, 16); ctx.restore();
  }));
}

function texCrack() {
  return cacheTex('crack', () => canvasTexture(64, 140, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#2a1408'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(34, 5); ctx.lineTo(22, 33); ctx.lineTo(40, 57); ctx.lineTo(24, 85); ctx.lineTo(34, 110); ctx.lineTo(22, 135); ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(40, 57); ctx.lineTo(56, 71); ctx.moveTo(24, 85); ctx.lineTo(8, 98); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,222,170,0.5)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(40, 8); ctx.lineTo(28, 33); ctx.lineTo(46, 57); ctx.stroke();
  }));
}

function texCoinFace(mirror) {
  return cacheTex('coinFace.' + (mirror ? 'b' : 'f'), () => canvasTexture(256, 256, (ctx, w, h) => {
    const c = w / 2;
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    if (mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); }
    // base gold disc
    const g = ctx.createRadialGradient(c - 30, c - 36, 8, c, c, 130);
    g.addColorStop(0, '#fff4a4'); g.addColorStop(0.34, '#ffd23f'); g.addColorStop(0.78, '#f3a71f'); g.addColorStop(1, '#c67a0c');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c, c, 128, 0, TAU); ctx.fill();
    // rim rings
    ctx.strokeStyle = '#7a4508'; ctx.lineWidth = 11; ctx.beginPath(); ctx.arc(c, c, 120, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#b8730f'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(c, c, 108, 0, TAU); ctx.stroke();
    // beaded inner ring
    ctx.fillStyle = '#a3620c';
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      ctx.beginPath(); ctx.arc(c + Math.cos(a) * 98, c + Math.sin(a) * 98, 3.1, 0, TAU); ctx.fill();
    }
    // shine arc upper-left
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(c, c, 88, -2.65, -1.75); ctx.stroke();
    // bottom star
    starPath(ctx, c, 187, 16.5, 6.8, 5); ctx.fillStyle = '#6b3a06'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,244,180,.9)'; ctx.lineWidth = 2.5; ctx.stroke();
    // big Rp with embossed bevel
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    fontToWidth(ctx, 'Rp', 146, 900, FONT_COND);
    ctx.strokeStyle = '#fff3b4'; ctx.lineWidth = 15; ctx.strokeText('Rp', c - 3.5, 97);
    ctx.fillStyle = '#fff3b4'; ctx.fillText('Rp', c - 3.5, 97);
    ctx.strokeStyle = '#3a1c03'; ctx.lineWidth = 12; ctx.strokeText('Rp', c + 0.5, 103);
    ctx.fillStyle = '#5a2c06'; ctx.fillText('Rp', c + 0.5, 103);
    ctx.restore();
  }));
}

function texEsTeh() {
  return cacheTex('esTeh', () => canvasTexture(1024, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#25bd5f'); g.addColorStop(0.5, '#159c4b'); g.addColorStop(1, '#0c7d3c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // subtle diagonal sheen
    ctx.fillStyle = 'rgba(255,255,255,.075)';
    for (let x = -h; x < w + h; x += 96) {
      ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + 34, h); ctx.lineTo(x + h + 34, 0); ctx.lineTo(x + h, 0); ctx.closePath(); ctx.fill();
    }
    // gold + dark green trims
    ctx.fillStyle = '#ffd24a'; ctx.fillRect(0, 0, w, 8); ctx.fillRect(0, h - 8, w, 8);
    ctx.fillStyle = '#07451f'; ctx.fillRect(0, 8, w, 4); ctx.fillRect(0, h - 12, w, 4);
    // star separators (wrap at 0/512/1024)
    for (const cx of [0, 512, 1024]) {
      starPath(ctx, cx, 65, 15, 6.4, 5);
      ctx.fillStyle = '#fff8de'; ctx.fill();
      ctx.strokeStyle = '#07451f'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke();
    }
    // ES TEH x2 — kept narrow enough (268/1024 of the circumference) that both
    // words stay readable on the curved front half of the cup.
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    fontToWidth(ctx, 'ES TEH', 268, 900, FONT_COND);
    for (const cx of [256, 768]) {
      ctx.strokeStyle = '#053d1c'; ctx.lineWidth = 14; ctx.strokeText('ES TEH', cx, 67);
      ctx.fillStyle = '#fff8de'; ctx.fillText('ES TEH', cx, 67);
    }
    // small cream dots flanking each word for extra band detail
    ctx.fillStyle = '#ffe27a';
    for (const cx of [256, 768]) {
      for (const sx of [-160, 160]) { ctx.beginPath(); ctx.arc(cx + sx, 67, 5, 0, TAU); ctx.fill(); }
    }
  }));
}

function texBarHazard() {
  return cacheTex('barrelHazard', () => canvasTexture(1024, 64, (ctx, w, h) => {
    ctx.fillStyle = '#ffcf3a'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1d120c';
    for (let x = -128; x < w + 128; x += 128) {
      ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + 52, h); ctx.lineTo(x + 64 + 52, 0); ctx.lineTo(x + 64, 0); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#2a1608'; ctx.fillRect(0, 0, w, 5); ctx.fillRect(0, h - 5, w, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.34)'; ctx.fillRect(0, 5, w, 2.5);
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(0, h - 9, w, 4);
  }));
}

function texBarLabel() {
  return cacheTex('barrelLabel', () => canvasTexture(256, 224, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#ffe066';
    ctx.beginPath(); ctx.roundRect(5, 5, w - 10, h - 10, 22); ctx.fill();
    ctx.strokeStyle = '#2a1608'; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.roundRect(9, 9, w - 18, h - 18, 19); ctx.stroke();
    // warning triangle
    const tx = w / 2, ty = 66;
    ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(tx, ty - 41); ctx.lineTo(tx + 45, ty + 33); ctx.lineTo(tx - 45, ty + 33); ctx.closePath();
    ctx.fillStyle = '#2a1608'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(tx, ty - 26); ctx.lineTo(tx + 31, ty + 24); ctx.lineTo(tx - 31, ty + 24); ctx.closePath();
    ctx.fillStyle = '#ffe57a'; ctx.fill();
    ctx.fillStyle = '#2a1608'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `900 40px ${FONT_COND}`; ctx.fillText('!', tx, ty + 2);
    // AWAS!
    fontToWidth(ctx, 'AWAS!', 172, 900, FONT_COND);
    ctx.strokeStyle = '#ffe57a'; ctx.lineWidth = 11; ctx.strokeText('AWAS!', tx, 147);
    ctx.fillStyle = '#2a1608'; ctx.fillText('AWAS!', tx, 147);
    // subline
    fontToWidth(ctx, 'MUDAH MELEDAK', 172, 900, FONT_COND);
    ctx.fillStyle = '#9c1f1a'; ctx.fillText('MUDAH MELEDAK', tx, 192);
  }));
}

function texGoldMound() {
  return cacheTex('goldMound', () => canvasTexture(512, 256, (ctx, w, h) => {
    // warm gold base (canvas top = mound pole, bottom = rim)
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#dc8d12'); bg.addColorStop(0.45, '#eea61c'); bg.addColorStop(1, '#d3860e');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    const rnd = mulberry32(4471);
    const cols = ['#f6b324', '#ffc83c', '#e9a018', '#ffd257', '#f2ad1f'];
    const rows = 11, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y0 = r * rh + rh * 0.52;
      const v = y0 / h;
      const xs = 0.3 + 0.7 * Math.sin(v * Math.PI / 2);   // foreshorten near the pole
      const count = 13;
      for (let i = 0; i < count; i++) {
        const baseX = ((i + (r % 2 ? 0.5 : 0)) / count) * w + (rnd() - 0.5) * 12;
        const y = y0 + (rnd() - 0.5) * 4;
        const rad = 15 + rnd() * 5;
        const rot = (rnd() - 0.5) * 0.7;
        const col = cols[(i + r * 3) % cols.length];
        for (const ox of [-w, 0, w]) {
          ctx.save();
          ctx.translate(baseX + ox, y);
          ctx.scale(xs, 1);
          ctx.rotate(rot);
          ctx.beginPath(); ctx.ellipse(0, 0, rad, rad * 0.86, 0, 0, TAU);
          ctx.fillStyle = col; ctx.fill();
          ctx.lineWidth = 5; ctx.strokeStyle = '#6a3c08'; ctx.stroke();
          ctx.beginPath(); ctx.ellipse(0, 0, rad * 0.62, rad * 0.52, 0, 0, TAU);
          ctx.lineWidth = 2.4; ctx.strokeStyle = 'rgba(112,64,8,0.72)'; ctx.stroke();
          // tiny embossed diamond instead of a dot (reads as coin stamp, not an eye)
          ctx.save(); ctx.rotate(Math.PI / 4);
          const ds = rad * 0.17;
          ctx.fillStyle = 'rgba(112,64,8,0.6)'; ctx.fillRect(-ds, -ds, ds * 2, ds * 2);
          ctx.restore();
          ctx.strokeStyle = 'rgba(255,245,190,0.72)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.ellipse(-rad * 0.1, -rad * 0.1, rad * 0.55, rad * 0.45, 0, -2.6, -1.5); ctx.stroke();
          ctx.restore();
        }
      }
    }
  }));
}

function texBarDecal() {
  return cacheTex('barDecal', () => canvasTexture(288, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // big stamped "24K" filling the bar's top face
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.font = `900 100px ${FONT_COND}`;
    const w100 = ctx.measureText('24K').width || 150;
    const stretch = Math.min(1.6, 258 / w100);
    ctx.save();
    ctx.translate(w / 2, 68);
    ctx.scale(stretch, 1);
    ctx.font = `900 116px ${FONT_COND}`;
    ctx.strokeStyle = 'rgba(255,246,190,0.95)'; ctx.lineWidth = 13; ctx.strokeText('24K', -3, -3.5);
    ctx.strokeStyle = '#4a2403'; ctx.lineWidth = 9; ctx.strokeText('24K', 2, 1.5);
    ctx.fillStyle = '#6a3606'; ctx.fillText('24K', 2, 1.5);
    ctx.restore();
  }));
}

function texSmallCoin() {
  return cacheTex('smallCoin', () => canvasTexture(128, 128, (ctx, w, h) => {
    const c = w / 2, r = c;
    // base covers the whole square so cap corners never show transparency
    ctx.fillStyle = '#f7b526'; ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(c - 14, c - 16, 4, c, c, r);
    g.addColorStop(0, '#fff09a'); g.addColorStop(0.4, '#ffd044'); g.addColorStop(0.82, '#f3aa1d'); g.addColorStop(1, '#d68c10');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c, c, r, 0, TAU); ctx.fill();
    // raised rim + inner ring
    ctx.strokeStyle = '#7a4508'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(c, c, 56, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#b8730f'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(c, c, 45, 0, TAU); ctx.stroke();
    // shine arc
    ctx.strokeStyle = 'rgba(255,252,214,0.75)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(c, c, 37, -2.55, -1.75); ctx.stroke();
    // embossed Rp
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    fontToWidth(ctx, 'Rp', 50, 900, FONT_COND);
    ctx.strokeStyle = '#fff3b4'; ctx.lineWidth = 5; ctx.strokeText('Rp', c - 1.5, c - 3);
    ctx.strokeStyle = '#4a2403'; ctx.lineWidth = 5; ctx.strokeText('Rp', c + 0.5, c + 1.5);
    ctx.fillStyle = '#6a3606'; ctx.fillText('Rp', c + 0.5, c + 1.5);
  }));
}

// ---------------------------------------------------------------------------
// PICKUPS
// ---------------------------------------------------------------------------
const _pickSeq = { coin: 0, heal: 0, orb: 0 };

function createCoin() {
  const phase = (_pickSeq.coin++ * 2.399) % TAU;
  const group = new THREE.Group();
  group.name = 'pickup:coin';
  group.add(makeShadow(15, 7, 0.32));

  const root = new THREE.Group();
  root.name = 'model';
  root.rotation.y = phase;
  group.add(root);

  const goldMat = sharedToon('coin.gold', 0xffc233, { emissive: 0x6b3c00, emissiveIntensity: 0.26 });
  const rimMat = sharedToon('coin.rim', 0xf2a11d, { emissive: 0x5a3200, emissiveIntensity: 0.24 });
  const bodyGeo = cacheGeo('coin.body', () => {
    const g = new THREE.CylinderGeometry(11.6, 11.6, 5, 24, 1);
    g.rotateX(Math.PI / 2);
    return g;
  });
  const rimGeo = cacheGeo('coin.rim', () => new THREE.TorusGeometry(10.8, 1.35, 7, 28));
  const faceGeo = cacheGeo('coin.face', () => new THREE.CircleGeometry(9.72, 28));
  const faceMatF = cacheMat('coin.faceF', () => basicMat(0xffffff, { map: texCoinFace(false) }));
  const faceMatB = cacheMat('coin.faceB', () => basicMat(0xffffff, { map: texCoinFace(true) }));

  root.add(
    mesh(bodyGeo, goldMat, { outline: 1.075 }),
    mesh(rimGeo, rimMat, { pos: [0, 0, 2.55], outline: 1.07 }),
    mesh(rimGeo, rimMat, { pos: [0, 0, -2.55], outline: 1.07 }),
    mesh(faceGeo, faceMatF, { pos: [0, 0, 2.68] }),
    mesh(faceGeo, faceMatB, { pos: [0, 0, -2.68], rot: [0, Math.PI, 0] }),
  );
  const glow = glowSprite(0xffb42c, 68, 0.42);
  glow.renderOrder = 3;
  root.add(glow);

  const shadow = group.children[0];
  let disposed = false, spin = 0;
  function update(dt, time) {
    if (disposed) return;
    const d = clamp(typeof dt === 'number' && Number.isFinite(dt) ? dt : 0, 0, 0.1);
    const t = typeof time === 'number' && Number.isFinite(time) ? time : 0;
    spin += d * 4;
    root.rotation.y = phase + spin;           // spins around Y at 4 rad/s
    const bob = Math.sin(t * 3.1 + phase) * 4.2;
    root.position.y = 28.5 + bob;             // hovers ~24.3 .. 32.7 above ground
    const g = 0.5 + 0.5 * Math.sin(t * 5.4 + phase);
    const gs = 62 + g * 14;
    glow.scale.set(gs, gs, 1);
    glow.material.opacity = 0.34 + g * 0.16;
    const sh = 1 - (bob / 4.2) * 0.05;
    shadow.scale.set(15 * sh, 7 * sh, 1);
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    disposeGroup(group);
  }
  update(0, 0);
  return { group, update, dispose };
}

function createHeal() {
  const phase = (_pickSeq.heal++ * 2.399) % TAU;
  const group = new THREE.Group();
  group.name = 'pickup:heal';
  group.add(makeShadow(19, 9.5, 0.32));

  // spinning healing ring arcs on the ground
  const ringGroup = new THREE.Group();
  ringGroup.position.y = 2.3;
  group.add(ringGroup);
  const ringGeo = cacheGeo('heal.ringArc', () => {
    const g = new THREE.TorusGeometry(18.2, 1.05, 5, 16, 2.0);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  const ringMat = cacheMat('heal.ringMat', () => basicMat(0x8cffab, { transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
  const arc1 = mesh(ringGeo, ringMat, { order: 2 });
  const arc2 = mesh(ringGeo, ringMat, { order: 2 });
  arc2.rotation.y = Math.PI;
  ringGroup.add(arc1, arc2);

  const root = new THREE.Group();
  root.name = 'model';
  group.add(root);

  const teaMat = sharedToon('heal.tea', 0x8f3c0c, { emissive: 0x381000, emissiveIntensity: 0.22 });
  const teaTopMat = sharedToon('heal.teaTop', 0xbd6a1c, { emissive: 0x422000, emissiveIntensity: 0.22 });
  const shellMat = sharedToon('heal.shell', 0xeefaff, { transparent: true, opacity: 0.17, depthWrite: false, side: THREE.DoubleSide, emissive: 0x9fd8ff, emissiveIntensity: 0.16 });
  const capMat = sharedToon('heal.lidCap', 0xe8f8ff, { transparent: true, opacity: 0.22, depthWrite: false, emissive: 0xa8dcff, emissiveIntensity: 0.2 });
  const baseMat = sharedToon('heal.base', 0xf4fbff, { emissive: 0x9fc4d8, emissiveIntensity: 0.15 });
  const lidRingMat = sharedToon('heal.lidRing', 0xffc233, { emissive: 0x6b3f00, emissiveIntensity: 0.3 });
  const strawMat = sharedToon('heal.straw', 0xf23b2e, { emissive: 0x5a0d08, emissiveIntensity: 0.3 });
  const iceMat = sharedToon('heal.ice', 0xe4f6ff, { emissive: 0x9fd9f0, emissiveIntensity: 0.35 });
  const labelMat = cacheMat('heal.labelMat', () => basicMat(0xffffff, { map: texEsTeh() }));

  const teaGeo = cacheGeo('heal.tea', () => new THREE.CylinderGeometry(12.45, 9.15, 30.2, 20, 1));
  const surfaceGeo = cacheGeo('heal.surface', () => { const g = new THREE.CircleGeometry(12.3, 20); g.rotateX(-Math.PI / 2); return g; });
  const baseGeo = cacheGeo('heal.base', () => new THREE.CylinderGeometry(9.85, 9.3, 1.8, 20, 1));
  const shellGeo = cacheGeo('heal.shell', () => new THREE.CylinderGeometry(13.45, 9.75, 35.2, 20, 1, true));
  const capGeo = cacheGeo('heal.lidCap', () => new THREE.CylinderGeometry(14.2, 14.2, 1.7, 20, 1));
  const lidRingGeo = cacheGeo('heal.lidRing', () => { const g = new THREE.TorusGeometry(14.25, 1.4, 7, 28); g.rotateX(Math.PI / 2); return g; });
  const strawGeo = cacheGeo('heal.straw', () => new THREE.CylinderGeometry(1.8, 1.8, 24, 12, 1));
  const labelGeo = cacheGeo('heal.label', () => new THREE.CylinderGeometry(12.3, 11.2, 9.8, 20, 1, true));
  const iceGeo = cacheGeo('heal.ice', () => new THREE.BoxGeometry(4.8, 4.8, 4.8));

  root.add(
    mesh(baseGeo, baseMat, { pos: [0, 0.9, 0], outline: 1.06 }),
    mesh(teaGeo, teaMat, { pos: [0, 16.5, 0], outline: 1.035 }),
    mesh(surfaceGeo, teaTopMat, { pos: [0, 31.68, 0] }),
    mesh(shellGeo, shellMat, { pos: [0, 17.6, 0], order: 1 }),
    mesh(capGeo, capMat, { pos: [0, 35.9, 0], order: 1 }),
    mesh(lidRingGeo, lidRingMat, { pos: [0, 35.85, 0], outline: 1.075 }),
    mesh(strawGeo, strawMat, { pos: [5.0, 43.3, 0.4], rot: [0.12, 0, -0.27], outline: 1.14 }),
    mesh(labelGeo, labelMat, { pos: [0, 17.3, 0], rot: [0, -Math.PI / 2, 0] }),
  );

  // ice cubes floating at the tea surface
  const iceDefs = [
    // x, y, z, size, rx, ry, rz
    [-5.7, 31.75, 2.5, 0.88, 0.22, 0.5, 0.18],
    [0.3, 32.05, 5.3, 0.92, 0.38, 0.12, 0.3],
    [5.7, 31.7, 2.0, 0.84, 0.16, 0.55, 0.12],
    [-2.3, 31.95, -3.3, 0.88, 0.34, 0.2, 0.38],
    [3.9, 31.65, -4.9, 0.82, 0.14, 0.45, 0.26],
  ];
  for (const c of iceDefs) {
    root.add(mesh(iceGeo, iceMat, { pos: [c[0], c[1], c[2]], rot: [c[4], c[5], c[6]], scale: c[3], outline: 1.1 }));
  }

  const glow = glowSprite(0x63ff90, 76, 0.5);
  glow.position.set(0, -5.5, 0);      // sits around the base of the hovering cup
  glow.renderOrder = 3;
  root.add(glow);

  let disposed = false;
  function update(dt, time) {
    if (disposed) return;
    const t = typeof time === 'number' && Number.isFinite(time) ? time : 0;
    root.position.y = 13 + Math.sin(t * 2.5 + phase) * 2.8;
    // gentle yaw sway keeps the "ES TEH" band facing the camera most of the time
    root.rotation.set(Math.sin(t * 1.9 + phase) * 0.04, Math.sin(t * 1.15 + phase) * 0.42, Math.sin(t * 2.3 + phase) * 0.105);
    const g = 0.5 + 0.5 * Math.sin(t * 4.4 + phase);
    const gs = 72 + 12 * g;
    glow.scale.set(gs, gs, 1);
    glow.material.opacity = 0.36 + 0.18 * g;
    ringGroup.rotation.y = t * 1.5 + phase;
    const rs = 1 + 0.07 * Math.sin(t * 3.8 + phase);
    ringGroup.scale.set(rs, 1, rs);
    void dt;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    disposeGroup(group);
  }
  update(0, 0);
  return { group, update, dispose };
}

function createOrb() {
  const phase = (_pickSeq.orb++ * 2.399) % TAU;
  const group = new THREE.Group();
  group.name = 'pickup:orb';
  group.add(makeShadow(26, 12, 0.32));

  const root = new THREE.Group();
  root.name = 'model';
  group.add(root);

  const shellMat = cacheMat('orb.shellMat', () => toonMat(0x1ab2e0, { transparent: true, opacity: 0.5, depthWrite: false, emissive: 0x075f88, emissiveIntensity: 0.55 }));
  const coreMat = cacheMat('orb.coreMat', () => toonMat(0x8ff3ff, { transparent: true, opacity: 0.42, depthWrite: false, emissive: 0x55d4f2, emissiveIntensity: 0.7 }));
  // transparent:true (opacity 1) + renderOrder 3 draws the inner star AFTER the
  // glassy shell/core layers so it stays crisp gold instead of washing out cyan.
  const starMat = cacheMat('orb.starMat', () => basicMat(0xffd84a, { transparent: true, opacity: 1, depthWrite: false }));
  const starHiMat = cacheMat('orb.starHiMat', () => basicMat(0xfff3c2, { transparent: true, opacity: 1, depthWrite: false }));
  const ringMat = sharedToon('orb.ringMat', 0xffc233, { emissive: 0x7a4600, emissiveIntensity: 0.4 });
  const spikeMat = sharedToon('orb.spikeMat', 0xffd84a, { emissive: 0x8a5400, emissiveIntensity: 0.38 });

  const shellGeo = cacheGeo('orb.shell', () => new THREE.SphereGeometry(25, 26, 18));
  const coreGeo = cacheGeo('orb.core', () => new THREE.SphereGeometry(11.5, 18, 12));
  const starGeo = cacheGeo('orb.star', () => starGeoMake(14.2, 4.5, 3.2, 0.8));
  const ringGeo = cacheGeo('orb.ring', () => { const g = new THREE.TorusGeometry(29.8, 1.5, 7, 34); g.rotateX(Math.PI / 2); return g; });
  const spikeGeo = cacheGeo('orb.spike', () => new THREE.ConeGeometry(2.1, 5.4, 6, 1));

  const shell = mesh(shellGeo, shellMat, { outline: 1.055, order: 1 });
  const core = mesh(coreGeo, coreMat, { order: 2 });
  const star = mesh(starGeo, starMat, { order: 3 });
  const starHi = mesh(starGeo, starHiMat, { scale: 0.5, pos: [0, 0, -2.4], order: 3 });
  root.add(shell, core, star, starHi);

  // orbiting spiked gold halo
  const orbitTilt = new THREE.Group();
  const orbitSpin = new THREE.Group();
  orbitTilt.add(orbitSpin);
  root.add(orbitTilt);
  orbitSpin.add(mesh(ringGeo, ringMat, { outline: 1.06 }));
  for (let i = 0; i < 4; i++) {
    const pv = new THREE.Group();
    pv.rotation.y = i * (Math.PI / 2) + Math.PI / 4;
    pv.add(mesh(spikeGeo, spikeMat, { pos: [31.4, 0, 0], rot: [0, 0, -Math.PI / 2] }));
    orbitSpin.add(pv);
  }

  const glowCyan = glowSprite(0x4fe4ff, 100, 0.4);
  glowCyan.renderOrder = 5;
  root.add(glowCyan);
  const glowGold = glowSprite(0xffeaa0, 42, 0.28);
  glowGold.renderOrder = 6;
  root.add(glowGold);

  let disposed = false;
  function update(dt, time) {
    if (disposed) return;
    const t = typeof time === 'number' && Number.isFinite(time) ? time : 0;
    root.position.y = 42 + Math.sin(t * 2.3 + phase) * 4.0;    // center hovers 38..46
    const ps = 1 + 0.045 * Math.sin(t * 5.2 + phase);
    root.scale.setScalar(ps);
    star.rotation.z = t * 1.5 + phase;
    const ss = 1 + 0.09 * Math.sin(t * 6.2 + phase);
    star.scale.setScalar(ss);
    starHi.rotation.z = -(t * 2.2 + phase);
    starHi.scale.setScalar(0.55 + 0.12 * Math.sin(t * 6.2 + phase + 0.6));
    orbitSpin.rotation.y = t * 1.9;
    orbitTilt.rotation.x = 0.62 + Math.sin(t * 1.3 + phase) * 0.1;
    orbitTilt.rotation.z = 0.34 + Math.cos(t * 1.1 + phase) * 0.08;
    const g = 0.5 + 0.5 * Math.sin(t * 4.6 + phase);
    const cs = 86 + 14 * g;
    glowCyan.scale.set(cs, cs, 1);
    glowCyan.material.opacity = 0.24 + 0.14 * g;
    const cg = 1 - g;
    const gs2 = 28 + 12 * cg;
    glowGold.scale.set(gs2, gs2, 1);
    glowGold.material.opacity = 0.1 + 0.1 * cg;
    void dt;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    disposeGroup(group);
  }
  update(0, 0);
  return { group, update, dispose };
}

export function createPickup3D(type) {
  if (type === 'coin') return createCoin();
  if (type === 'heal') return createHeal();
  if (type === 'orb') return createOrb();
  throw new Error('createPickup3D: unknown type "' + type + '"');
}

// ---------------------------------------------------------------------------
// DESTRUCTIBLES
// ---------------------------------------------------------------------------
let _destSeq = 0;
const FLASH_COLOR = new THREE.Color(0xfff4dc);

function newKit(root) {
  const kit = {
    root,
    flashMats: [],
    shadow: null,
    glowSize: 108,
    glowY: 27,
    breath: 0,
    fx: null,
  };
  // per-instance toon material tracked for hit-flash emissive
  kit.mat = (color, opts = {}) => {
    const m = toonMat(color, opts);
    kit.flashMats.push({ mat: m, base: m.emissive.clone(), baseI: m.emissiveIntensity });
    return m;
  };
  return kit;
}

// --- crate: wooden aid crate 52 x 48 x 48 ---------------------------------
function buildCrate(kit) {
  const root = kit.root;
  const coreMat = kit.mat(0xffffff, { map: texCrateWood(), emissive: 0x2e1606, emissiveIntensity: 0.06 });
  const woodLight = kit.mat(0xcf8e4e, { emissive: 0x3a1e08, emissiveIntensity: 0.06 });
  const woodMid = kit.mat(0xac6c36, { emissive: 0x2e1606, emissiveIntensity: 0.05 });
  const woodBrace = kit.mat(0xc08044, { emissive: 0x351b08, emissiveIntensity: 0.05 });

  const coreGeo = cacheGeo('crate.core', () => new THREE.BoxGeometry(46, 46, 42));
  const postGeo = cacheGeo('crate.post', () => new THREE.BoxGeometry(5.5, 48, 5.5));
  const xRailGeo = cacheGeo('crate.xRail', () => new THREE.BoxGeometry(41, 5.5, 5.5));
  const zRailGeo = cacheGeo('crate.zRail', () => new THREE.BoxGeometry(5.5, 5.5, 37));
  const braceGeo = cacheGeo('crate.brace', () => new THREE.BoxGeometry(2.6, 49, 4.6));
  const labelGeo = cacheGeo('crate.labelGeo', () => new THREE.PlaneGeometry(25, 14.6));
  const crackGeo = cacheGeo('crate.crackGeo', () => new THREE.PlaneGeometry(7.6, 17));

  root.add(mesh(coreGeo, coreMat, { pos: [0, 24, 0], outline: 1.028 }));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      root.add(mesh(postGeo, woodLight, { pos: [sx * 23.25, 24, sz * 21.25], outline: 1.07 }));
    }
  }
  for (const sz of [-1, 1]) {
    root.add(mesh(xRailGeo, woodLight, { pos: [0, 45.25, sz * 21.25], outline: 1.07 }));
    root.add(mesh(xRailGeo, woodMid, { pos: [0, 2.75, sz * 21.25] }));
  }
  for (const sx of [-1, 1]) {
    root.add(mesh(zRailGeo, woodLight, { pos: [sx * 23.25, 45.25, 0], outline: 1.07 }));
    root.add(mesh(zRailGeo, woodMid, { pos: [sx * 23.25, 2.75, 0] }));
  }
  root.add(mesh(braceGeo, woodBrace, { pos: [23.55, 24, 0], rot: [0.81, 0, 0], outline: 1.05 }));
  root.add(mesh(braceGeo, woodBrace, { pos: [-23.55, 24, 0], rot: [-0.81, 0, 0], outline: 1.05 }));

  const labelMat = cacheMat('tex:crateLabel', () => basicMat(0xffffff, { map: texCrateLabel(), alphaTest: 0.45 }));
  const crackMat = cacheMat('tex:crack', () => basicMat(0xffffff, { map: texCrack(), alphaTest: 0.4 }));
  root.add(mesh(labelGeo, labelMat, { pos: [0.6, 26.1, 21.38] }));
  root.add(mesh(crackGeo, crackMat, { pos: [-16.1, 12.6, 21.32], rot: [0, 0, 0.08] }));

  kit.shadow = makeShadow(38, 24, 0.34);
  kit.group.add(kit.shadow);
  kit.glowSize = 112; kit.glowY = 27;
}

// --- barrel: steel oil drum ~38 x 52 --------------------------------------
function buildBarrel(kit) {
  const root = kit.root;
  const bodyMat = kit.mat(0xe4472a, { emissive: 0x4a0f06, emissiveIntensity: 0.12 });
  const capMat = kit.mat(0xf57a44, { emissive: 0x5a1c0a, emissiveIntensity: 0.12 });
  const ribMat = kit.mat(0x76231a, { emissive: 0x240805, emissiveIntensity: 0.08 });
  const bungMat = kit.mat(0xffcf3a, { emissive: 0x6b3f00, emissiveIntensity: 0.3 });

  const bodyGeo = cacheGeo('barrel.body', () => new THREE.CylinderGeometry(18.2, 18.2, 50, 18, 1));
  const capGeo = cacheGeo('barrel.cap', () => new THREE.CylinderGeometry(16.9, 17.3, 2.6, 18, 1));
  const rimGeo = cacheGeo('barrel.rim', () => { const g = new THREE.TorusGeometry(18.4, 1.4, 7, 26); g.rotateX(Math.PI / 2); return g; });
  const ribGeo = cacheGeo('barrel.rib', () => { const g = new THREE.TorusGeometry(18.4, 1.25, 7, 26); g.rotateX(Math.PI / 2); return g; });
  const bungGeo = cacheGeo('barrel.bung', () => new THREE.CylinderGeometry(4.0, 4.0, 1.6, 12, 1));
  const hazardGeo = cacheGeo('barrel.hazardGeo', () => new THREE.CylinderGeometry(18.34, 18.34, 9.2, 22, 1, true));
  const labelGeo = cacheGeo('barrel.labelGeo', () => new THREE.CylinderGeometry(18.42, 18.42, 12.0, 8, 1, true, -0.365, 0.73));
  const sheenGeo = cacheGeo('barrel.sheenGeo', () => new THREE.CylinderGeometry(18.36, 18.36, 42, 3, 1, true, -1.13, 0.3));

  root.add(
    mesh(bodyGeo, bodyMat, { pos: [0, 25, 0], outline: 1.045 }),
    mesh(rimGeo, ribMat, { pos: [0, 1.7, 0], outline: 1.06 }),
    mesh(rimGeo, ribMat, { pos: [0, 50.0, 0], outline: 1.06 }),
    mesh(ribGeo, ribMat, { pos: [0, 16.5, 0], outline: 1.06 }),
    mesh(ribGeo, ribMat, { pos: [0, 35.0, 0], outline: 1.06 }),
    mesh(capGeo, capMat, { pos: [0, 49.9, 0] }),
    mesh(bungGeo, bungMat, { pos: [5.6, 51.4, 3.4], outline: 1.15 }),
  );

  const hazardMat = cacheMat('tex:barrelHazard', () => basicMat(0xffffff, { map: texBarHazard() }));
  root.add(mesh(hazardGeo, hazardMat, { pos: [0, 25.8, 0] }));
  const labelMat = cacheMat('tex:barrelLabel', () => basicMat(0xffffff, { map: texBarLabel() }));
  root.add(mesh(labelGeo, labelMat, { pos: [0, 42.9, 0] }));
  const sheenMat = cacheMat('barrel.sheenMat', () => basicMat(0xffd9c0, { transparent: true, opacity: 0.34, depthWrite: false }));
  root.add(mesh(sheenGeo, sheenMat, { pos: [0, 26.5, 0], order: 2 }));

  kit.shadow = makeShadow(27, 16, 0.34);
  kit.group.add(kit.shadow);
  kit.glowSize = 102; kit.glowY = 27;
}

// --- urn: ornate golden pot 34 x 60 with handles, red gem & shine ---------
function buildUrn(kit) {
  const root = kit.root;
  const goldMat = kit.mat(0xf5b02a, { emissive: 0x5c3300, emissiveIntensity: 0.24 });
  const goldHi = kit.mat(0xffd355, { emissive: 0x6b4000, emissiveIntensity: 0.28 });
  const goldDeep = kit.mat(0xc98216, { emissive: 0x3a2000, emissiveIntensity: 0.14 });
  const gemMat = kit.mat(0xe8202a, { emissive: 0xff2a2a, emissiveIntensity: 0.45 });

  const profile = [
    [0.01, 0], [9.4, 0], [11.2, 1.0], [11.6, 2.7], [10.5, 4.3], [8.4, 5.8], [7.8, 8.2],
    [10.4, 9.9], [13.6, 13.2], [16.1, 18.0], [17.0, 23.8], [16.3, 29.4], [14.0, 34.4], [10.8, 38.2],
    [8.6, 41.0], [7.5, 43.8], [7.5, 46.2],
    [9.0, 47.8], [11.6, 49.2], [13.0, 51.2], [12.9, 52.9], [11.6, 53.8], [10.3, 53.6],
  ];
  const bodyGeo = cacheGeo('urn.body', () => new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(p[0], p[1])), 20));
  root.add(mesh(bodyGeo, goldMat, { outline: 1.048 }));

  const ringG = (R, tube, seg) => cacheGeo('urn.ring.' + R + '.' + tube + '.' + seg, () => {
    const g = new THREE.TorusGeometry(R, tube, 7, seg); g.rotateX(Math.PI / 2); return g;
  });
  root.add(
    mesh(ringG(11.2, 1.25, 24), goldHi, { pos: [0, 2.3, 0], outline: 1.08 }),      // foot ring
    mesh(ringG(16.0, 0.95, 28), goldDeep, { pos: [0, 30.0, 0], outline: 1.07 }),  // belly belt
    mesh(ringG(8.1, 1.18, 22), goldHi, { pos: [0, 46.6, 0], outline: 1.09 }),      // neck collar
    mesh(ringG(12.55, 1.1, 24), goldHi, { pos: [0, 52.55, 0], outline: 1.07 }),   // lip ring
  );

  // curled ear handles (tubes along hand-shaped curves)
  const handleCurve = (sx) => new THREE.CatmullRomCurve3([
    new THREE.Vector3(sx * 9.6, 37.6, 0), new THREE.Vector3(sx * 14.0, 38.0, 0), new THREE.Vector3(sx * 17.8, 42.2, 0),
    new THREE.Vector3(sx * 17.0, 46.6, 0), new THREE.Vector3(sx * 12.2, 49.2, 0), new THREE.Vector3(sx * 8.2, 49.6, 0),
  ], false, 'catmullrom', 0.5);
  const handleR = cacheGeo('urn.handleR', () => new THREE.TubeGeometry(handleCurve(1), 22, 1.45, 8, false));
  const handleL = cacheGeo('urn.handleL', () => new THREE.TubeGeometry(handleCurve(-1), 22, 1.45, 8, false));
  root.add(
    mesh(handleR, goldHi, { outline: 1.065 }),
    mesh(handleL, goldHi, { outline: 1.065 }),
  );

  // lid dome + finial knob
  const domeGeo = cacheGeo('urn.dome', () => {
    const g = new THREE.SphereGeometry(10.6, 18, 8, 0, TAU, 0, Math.PI / 2); g.scale(1, 0.38, 1); return g;
  });
  const stemGeo = cacheGeo('urn.stem', () => new THREE.CylinderGeometry(2.0, 2.9, 2.2, 10, 1));
  const knobGeo = cacheGeo('urn.knob', () => new THREE.SphereGeometry(2.9, 14, 10));
  root.add(
    mesh(domeGeo, goldHi, { pos: [0, 53.25, 0], outline: 1.07 }),
    mesh(stemGeo, goldDeep, { pos: [0, 57.4, 0], outline: 1.12 }),
    mesh(knobGeo, goldHi, { pos: [0, 59.5, 0], outline: 1.1 }),
  );

  // red gem emblem with gold bezel + white glint
  const gemGeo = cacheGeo('urn.gem', () => { const g = new THREE.OctahedronGeometry(4.5, 0); g.scale(1.0, 1.18, 0.62); return g; });
  const bezelGeo = cacheGeo('urn.bezel', () => new THREE.TorusGeometry(5.3, 1.1, 7, 22));
  const glintGeo = cacheGeo('urn.glint', () => new THREE.OctahedronGeometry(0.85, 0));
  const whiteMat = sharedBasic('white', 0xffffff);
  root.add(
    mesh(bezelGeo, goldHi, { pos: [0, 23.8, 16.6], outline: 1.07 }),
    mesh(gemGeo, gemMat, { pos: [0, 23.8, 16.35] }),
    mesh(glintGeo, whiteMat, { pos: [-1.15, 25.2, 19.02], scale: [1.0, 1.4, 0.5] }),
  );

  // glossy shine strips hugging the upper-left belly
  const shineMat = cacheMat('urn.shineMat', () => basicMat(0xfff3bf, { transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  const shineGeo = cacheGeo('urn.shineGeo', () => new THREE.SphereGeometry(1, 10, 8));
  const shine1 = mesh(shineGeo, shineMat, { pos: [-9.0, 29.6, 13.2], scale: [1.05, 3.2, 0.42], order: 2 });
  shine1.rotation.order = 'YXZ'; shine1.rotation.set(-0.43, -0.60, 0);
  const shine2 = mesh(shineGeo, shineMat, { pos: [-4.95, 35.8, 11.75], scale: [0.82, 1.65, 0.38], order: 2 });
  shine2.rotation.order = 'YXZ'; shine2.rotation.set(-0.70, -0.40, 0);
  root.add(shine1, shine2);

  kit.shadow = makeShadow(25, 14, 0.34);
  kit.group.add(kit.shadow);
  kit.glowSize = 104; kit.glowY = 30; kit.breath = 0.005;
}

// --- goldpile: coin mound 64+ wide x 38 tall, gold bar, sparkles ----------
function buildGoldpile(kit) {
  const root = kit.root;
  const moundMat = kit.mat(0xffffff, { map: texGoldMound(), emissive: 0x4a2800, emissiveIntensity: 0.16 });
  const coinMatA = kit.mat(0xffc62f, { emissive: 0x6e3c00, emissiveIntensity: 0.2 });
  const coinMatB = kit.mat(0xf5b122, { emissive: 0x623400, emissiveIntensity: 0.17 });
  const barMat = kit.mat(0xffd447, { emissive: 0x7a4600, emissiveIntensity: 0.26 });

  const moundGeo = cacheGeo('gold.mound', () => {
    const g = new THREE.SphereGeometry(28, 22, 10, 0, TAU, 0, Math.PI / 2); g.scale(1, 1.15, 1); return g;
  });
  const coinGeo = cacheGeo('gold.coin', () => new THREE.CylinderGeometry(5.7, 5.7, 2.1, 14, 1));
  const barGeo = cacheGeo('gold.bar', () => {
    const s = new THREE.Shape();
    s.moveTo(-7.6, 0); s.lineTo(7.6, 0); s.lineTo(6.0, 5.4); s.lineTo(-6.0, 5.4); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 14.4, steps: 1, bevelEnabled: true, bevelThickness: 0.55, bevelSize: 0.55, bevelSegments: 1, curveSegments: 1,
    });
    g.translate(0, 0, -7.2);
    return g;
  });
  const decalGeo = cacheGeo('gold.decalGeo', () => new THREE.PlaneGeometry(11.8, 5.2));
  const decalMat = cacheMat('tex:barDecal', () => basicMat(0xffffff, { map: texBarDecal(), alphaTest: 0.4 }));
  const coinFaceMat = cacheMat('gold.coinFaceMat', () => basicMat(0xffffff, { map: texSmallCoin() }));
  const sparkGeo = cacheGeo('gold.spark', () => starGeoMake(6.2, 1.9, 0.9, 0.28));
  const sparkMat = sharedBasic('gold.sparkMat', 0xfff5c0);

  root.add(mesh(moundGeo, moundMat, { outline: 1.05 }));

  // spilled coins around the base (x, y, z, rx, ry, rz, scale)
  const coins = [
    [0.5, 1.28, 30.2, 0, 0.4, 0, 1.0],
    [21.0, 1.26, 21.4, 0, 1.3, 0.04, 0.97],
    [29.0, 1.26, 6.4, 0.05, 2.1, 0, 0.98],
    [12.4, 1.28, -27.4, 0, 1.9, 0, 0.97],
    [-8.2, 1.28, -29.4, 0, 0.5, 0.03, 1.0],
    [-29.2, 1.26, 5.6, -0.05, 1.1, 0, 0.98],
    [-18.2, 1.28, 23.6, 0, 2.8, 0, 0.95],
    // curly leaning coins resting on the pile base
    [11.5, 5.7, 26.4, 1.08, 0.2, 0.04, 1.0],
    [-12.6, 5.2, 25.6, 1.0, -0.28, -0.05, 0.94],
  ];
  for (let i = 0; i < coins.length; i++) {
    const c = coins[i];
    // CylinderGeometry material groups: [side, top cap, bottom cap] — embossed "Rp" caps
    const mats = [i % 2 ? coinMatB : coinMatA, coinFaceMat, coinFaceMat];
    root.add(mesh(coinGeo, mats, {
      pos: [c[0], c[1], c[2]], rot: [c[3], c[4], c[5]], scale: c[6], outline: 1.12,
    }));
  }

  // little gold bar with "24K" stamp decal, resting on the mound apex
  const barMesh = mesh(barGeo, barMat, { pos: [0.3, 31.65, 0.2], rot: [0, 1.36, 0], outline: 1.06 });
  // decal reads along the bar's length (bar local Z) and faces up
  const decal = mesh(decalGeo, decalMat, { pos: [0, 6.0, 0], rot: [-Math.PI / 2, 0, -Math.PI / 2] });
  barMesh.add(decal);
  root.add(barMesh);

  // twinkling 4-point sparkles + additive glints
  const starDefs = [
    { pos: [-10.0, 40.2, 2.0], base: 0.85, speed: 2.2, rate: 5.2, ph: 0.3 },
    { pos: [22.0, 25.5, 11.0], base: 0.68, speed: 2.8, rate: 4.4, ph: 1.7 },
    { pos: [-25.0, 13.0, 12.5], base: 0.56, speed: 3.4, rate: 3.8, ph: 2.9 },
  ];
  const stars = [];
  for (const s of starDefs) {
    const m = mesh(sparkGeo, sparkMat, { pos: s.pos, scale: s.base });
    root.add(m);
    stars.push({ mesh: m, base: s.base, speed: s.speed, rate: s.rate, ph: s.ph });
  }
  const glintDefs = [
    { color: 0xfff6c8, size: 30, pos: [-10.0, 40.2, 2.0], rate: 5.2, ph: 0.3 },
    { color: 0xffe07a, size: 24, pos: [22.0, 25.5, 11.0], rate: 4.4, ph: 1.7 },
    { color: 0xffe98f, size: 22, pos: [-25.0, 13.0, 12.5], rate: 3.8, ph: 2.9 },
    { color: 0xfff2b0, size: 18, pos: [7.4, 39.8, 3.0], rate: 6.1, ph: 4.2 },
  ];
  const glints = [];
  for (const g of glintDefs) {
    const sprite = glowSprite(g.color, g.size, 0.3);
    sprite.position.set(g.pos[0], g.pos[1], g.pos[2]);
    sprite.renderOrder = 4;
    root.add(sprite);
    glints.push({ sprite, base: g.size, rate: g.rate, ph: g.ph });
  }

  kit.fx = (t) => {
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const tw = 0.5 + 0.5 * Math.sin(t * s.rate + s.ph);
      s.mesh.scale.setScalar(s.base * (0.22 + 0.95 * tw * tw));
      s.mesh.rotation.z = t * s.speed + s.ph;
    }
    for (let i = 0; i < glints.length; i++) {
      const g = glints[i];
      const tw = 0.5 + 0.5 * Math.sin(t * g.rate + g.ph);
      const sz = g.base * (0.6 + 0.55 * tw);
      g.sprite.scale.set(sz, sz, 1);
      g.sprite.material.opacity = 0.14 + 0.72 * tw * tw;
    }
  };

  kit.shadow = makeShadow(38, 24, 0.36);
  kit.group.add(kit.shadow);
  kit.glowSize = 118; kit.glowY = 20; kit.breath = 0.005;
}

const D_BUILDERS = { crate: buildCrate, barrel: buildBarrel, urn: buildUrn, goldpile: buildGoldpile };

export function createDestructible3D(type) {
  const build = D_BUILDERS[type];
  if (!build) throw new Error('createDestructible3D: unknown type "' + type + '"');

  const group = new THREE.Group();
  group.name = 'destructible:' + type;
  const root = new THREE.Group();
  root.name = 'model';
  group.add(root);

  const kit = newKit(root);
  kit.group = group;
  build(kit);
  if (!kit.shadow) { kit.shadow = makeShadow(34, 22, 0.34); group.add(kit.shadow); }

  // white-ish additive hit flash halo (enabled only while hitFlash > 0)
  const flashSprite = glowSprite(0xfff3d6, kit.glowSize, 0);
  flashSprite.position.set(0, kit.glowY, 0);
  flashSprite.renderOrder = 5;
  flashSprite.visible = false;
  root.add(flashSprite);

  const phase = (_destSeq++ * 1.9) % TAU;
  const breath = kit.breath || 0;
  const flashMats = kit.flashMats;
  const fx = kit.fx;
  let wob = 0;
  let lastFlash = -1;
  let disposed = false;

  function update(dt, time, info) {
    if (disposed) return;
    info = info || {};
    const step = clamp(typeof dt === 'number' && Number.isFinite(dt) ? dt : 0, 0, 0.1);
    const hit = clamp(typeof info.hitFlash === 'number' && Number.isFinite(info.hitFlash) ? info.hitFlash : 0, 0, 1);
    const hp = clamp(typeof info.hpRatio === 'number' && Number.isFinite(info.hpRatio) ? info.hpRatio : 1, 0, 1);
    const t = typeof time === 'number' && Number.isFinite(time) ? time : 0;

    // hit wobble envelope: instant on hit, quick decay after hitFlash relaxes
    wob = Math.max(hit, wob * Math.exp(-step * 10));
    const sw = Math.sin(t * 40) * wob;
    const widen = 1 + 0.11 * wob + 0.025 * sw;
    const squash = Math.max(0.55, 1 - 0.17 * wob - 0.035 * sw);
    const br = 1 + breath * Math.sin(t * 1.9 + phase);
    root.scale.set(widen * br, squash * br, widen * br);
    const lean = (1 - hp) * 0.035;
    root.rotation.z = 0.075 * wob * Math.sin(t * 37) + lean;
    root.rotation.x = 0.055 * wob * Math.sin(t * 43 + 0.8);
    root.rotation.y = 0.05 * wob * Math.sin(t * 31 + 0.4);

    // white-ish emissive flash (restore base emissive when flash ends)
    if (Math.abs(hit - lastFlash) > 0.002 || (hit === 0 && lastFlash !== 0)) {
      for (let i = 0; i < flashMats.length; i++) {
        const e = flashMats[i];
        e.mat.emissive.copy(e.base).lerp(FLASH_COLOR, hit * 0.8);
        e.mat.emissiveIntensity = e.baseI + hit * 0.6;
      }
      lastFlash = hit;
    }
    const show = hit > 0.006;
    flashSprite.visible = show;
    if (show) flashSprite.material.opacity = Math.min(0.42, hit * 0.36);
    if (fx) fx(t, { hit, hp, wob });
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    disposeGroup(group);
  }

  update(0, 0, { hitFlash: 0, hpRatio: 1 });
  return { group, update, dispose };
}
