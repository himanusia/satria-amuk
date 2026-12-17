// SATRIA AMUK 3D — procedural projectile visuals.
// Convention: legacy data px units, Y up, projectile forward = +Z, group origin at projectile center.
// Game sets group.position + group.rotation.y = atan2(dirX, dirZ). Groups contain NO lights.
// All geometries / materials / textures are shared module-level caches, so spawning many
// projectiles (e.g. 15 suap orbs) is cheap; dispose() only detaches the instance.
import * as THREE from 'three';
import { G, TAU, toonMat, basicMat, addOutline, glowTexture, canvasTexture } from './kit.js';

const PI = Math.PI;
const HALF = PI / 2;

// ---------------------------------------------------------------------------
// Shared caches (geometry / material / texture) + tiny builder helpers
// ---------------------------------------------------------------------------
const _geo = new Map();
const _mat = new Map();
const _tex = new Map();
let _phase = 0.4;
function nextPhase() { _phase = (_phase + 1.6180339) % TAU; return _phase; }

function geo(key, make) {
  let g = _geo.get(key);
  if (!g) { g = make(); g.userData.sharedGeometry = true; _geo.set(key, g); }
  return g;
}
function mat(key, make) {
  let m = _mat.get(key);
  if (!m) { m = make(); m.userData.sharedMaterial = true; _mat.set(key, m); }
  return m;
}
function tex(key, make) {
  let t = _tex.get(key);
  if (!t) { t = make(); t.userData.shared = true; _tex.set(key, t); }
  return t;
}

function tm(key, color, emissive, emissiveIntensity, extra) {
  return mat('toon:' + key, () => toonMat(color, {
    emissive: emissive === undefined ? 0x000000 : emissive,
    emissiveIntensity: emissiveIntensity === undefined ? 1 : emissiveIntensity,
    ...(extra || {}),
  }));
}
function bm(key, color, opts) { return mat('basic:' + key, () => basicMat(color, opts || {})); }
function addMat(key, color, opacity, extra) {
  return mat('add:' + key, () => basicMat(color, {
    transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false,
    side: THREE.DoubleSide, fog: false, ...(extra || {}),
  }));
}

// Sprite materials are cached by colour+opacity; glow sprites always render additively on top.
function spriteMat(color, opacity) {
  return mat(`spr:${color}:${opacity}`, () => new THREE.SpriteMaterial({
    map: glowTexture(), color: new THREE.Color(color), transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false,
  }));
}
function sprite(color, size, opacity, pos) {
  const s = new THREE.Sprite(spriteMat(color, opacity));
  s.scale.set(size, size, 1);
  if (pos) s.position.set(pos[0], pos[1], pos[2]);
  s.renderOrder = 6;
  return s;
}
function addGlow(parent, color, size, opacity, pos) {
  const s = sprite(color, size, opacity, pos);
  parent.add(s);
  return s;
}

function mesh(geometry, material, pos, rot, scale) {
  const m = new THREE.Mesh(geometry, material);
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scale !== undefined) {
    if (typeof scale === 'number') m.scale.setScalar(scale);
    else m.scale.set(scale[0], scale[1], scale[2]);
  }
  return m;
}
function grp(parent, pos, rot) {
  const g = new THREE.Group();
  if (pos) g.position.set(pos[0], pos[1], pos[2]);
  if (rot) g.rotation.set(rot[0], rot[1], rot[2]);
  if (parent) parent.add(g);
  return g;
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------
// Extruded shape in XY plane, thickness along Z, centred on Z.
function geoXY(shape, depth) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, steps: 1, curveSegments: 6, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return g;
}
// Shape lies in XZ plane: shape.x -> world X, shape.y -> world +Z, thickness along Y.
function geoXZ(shape, depth) {
  const g = geoXY(shape, depth);
  g.rotateX(HALF);
  return g;
}
// Cylinder along +Z (radii at +Z / -Z ends).
function cylZ(rt, rb, h, seg = 7) { return G.cyl(rt, rb, h, seg).rotateX(HALF); }

// Barbed broadhead blade: tip at (0, len), barbs at (±hw, ~0.07 len), base at y=0.
function barbShape(len, hw) {
  const s = new THREE.Shape();
  s.moveTo(0, len);
  s.quadraticCurveTo(hw * 0.82, len * 0.54, hw, len * 0.07);
  s.lineTo(hw * 0.42, len * 0.27);
  s.lineTo(hw * 0.3, 0);
  s.lineTo(-hw * 0.3, 0);
  s.lineTo(-hw * 0.42, len * 0.27);
  s.lineTo(-hw, len * 0.07);
  s.quadraticCurveTo(-hw * 0.82, len * 0.54, 0, len);
  s.closePath();
  return s;
}

// Swept feather fin in fin-space: x = forward (+Z after mount), y = radial out.
function fletchShape(x0, x1, h) {
  const len = x1 - x0;
  const s = new THREE.Shape();
  s.moveTo(x0, 0.5);
  s.quadraticCurveTo(x0 - len * 0.03, h * 0.72, x0 + len * 0.17, h);
  s.lineTo(x0 + len * 0.43, h * 0.55);
  s.quadraticCurveTo(x0 + len * 0.52, h * 0.58, x0 + len * 0.63, h * 0.72);
  s.quadraticCurveTo(x1, h * 0.46, x1, 0.5);
  s.closePath();
  return s;
}

// Mounts fin layers radially around the Z axis. Layers: [{ geo, mat }].
function addFins(parent, layers, angles) {
  for (const ang of angles) {
    const pivot = new THREE.Group();
    pivot.rotation.z = ang;
    for (const L of layers) {
      const m = new THREE.Mesh(L.geo, L.mat);
      m.rotation.y = -HALF; // fin-space +X -> parent +Z
      pivot.add(m);
    }
    parent.add(pivot);
  }
}

// Curved tube lying along an arc centred on +Z (used for foam crests on the tidal wave).
function arcTubeGeo(R, tube, arc, tubular = 20, radial = 6) {
  const g = new THREE.TorusGeometry(R, tube, radial, tubular, arc);
  g.rotateX(HALF);
  g.rotateY(-arc / 2);
  return g;
}

// Flame teardrop lathe: base at y=0, tip at y=+1, max radius 1 (scale to size).
function flameGeo() {
  return geo('flame', () => new THREE.LatheGeometry([
    [0.0, 0.0], [0.52, 0.04], [0.88, 0.18], [1.0, 0.4], [0.84, 0.62], [0.52, 0.8], [0.18, 0.93], [0.0, 1.0],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 7));
}
function flameOuterMat(key, color = 0xff5a14, opacity = 0.6) { return addMat('flameO:' + key, color, opacity); }
function flameInnerMat(key, color = 0xffdc66, opacity = 0.8) { return addMat('flameI:' + key, color, opacity); }

// ---------------------------------------------------------------------------
// Canvas textures
// ---------------------------------------------------------------------------
function waveTexture() {
  return tex('wave', () => canvasTexture(128, 128, (ctx) => {
    const W = 128, H = 128;
    const img = ctx.createImageData(W, H);
    const d = img.data;
    for (let y = 0; y < H; y++) {
      const v = 1 - y / (H - 1); // 0 bottom -> 1 top (crest)
      for (let x = 0; x < W; x++) {
        const u = x / (W - 1);
        const edge = Math.pow(Math.sin(PI * u), 0.55);
        const streak = 0.5 + 0.35 * Math.sin(u * 46 + Math.sin(v * 9 + u * 19) * 1.4) + 0.2 * Math.sin(v * 22 + u * 58);
        let lum = 0.5 + 0.3 * v + 0.22 * streak;
        const foam = Math.pow(Math.max(0, v - 0.58) / 0.42, 1.6);
        lum = Math.min(1, Math.max(0, lum + foam * 0.6));
        let a = edge * (0.42 + 0.56 * v) * (0.84 + 0.16 * streak);
        a *= Math.min(1, (1 - v) * 5.5 + 0.06);
        a *= Math.min(1, v * 10 + 0.12);
        const i = (y * W + x) * 4;
        d[i] = d[i + 1] = d[i + 2] = Math.round(lum * 255);
        d[i + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  }));
}

// Vertical fade for comet-tail cones: bright at base (v=0, near the projectile), gone at apex (v=1).
function streakTexture() {
  return tex('streak', () => canvasTexture(32, 128, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    const d = img.data;
    for (let y = 0; y < h; y++) {
      const v = 1 - y / (h - 1); // 1 = canvas top = cone apex
      for (let x = 0; x < w; x++) {
        const u = x / (w - 1);
        const hx = Math.pow(Math.sin(PI * u), 1.3);
        const fade = Math.pow(1 - v, 1.7);
        const a = Math.max(0, Math.min(1, hx * fade * 1.15));
        const i = (y * w + x) * 4;
        d[i] = d[i + 1] = d[i + 2] = 255;
        d[i + 3] = Math.round(a * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  }));
}

function drawStar(ctx, cx, cy, r, points = 5, inset = 0.45) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = -HALF + (i / (points * 2)) * TAU;
    const rr = i % 2 === 0 ? r : r * inset;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawStamp(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = '#c42a1e';
  ctx.fillRect(x, y, w, h);
  // perforation notches
  ctx.fillStyle = '#f3e2ba';
  for (let i = 0; i < 5; i++) {
    const yy = y + (i + 0.5) * (h / 5);
    ctx.beginPath(); ctx.arc(x, yy, 2.6, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(x + w, yy, 2.6, 0, TAU); ctx.fill();
  }
  for (let i = 0; i < 4; i++) {
    const xx = x + (i + 0.5) * (w / 4);
    ctx.beginPath(); ctx.arc(xx, y, 2.6, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(xx, y + h, 2.6, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = '#ffe9b8'; ctx.lineWidth = 2.5;
  ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
  ctx.fillStyle = '#ffe9b8';
  drawStar(ctx, x + w / 2, y + h / 2 - 3, 11, 5);
  ctx.fillRect(x + 10, y + h - 15, w - 20, 3.5);
  ctx.restore();
}

function envBase(ctx, w, h) {
  const pg = ctx.createLinearGradient(0, 0, w, h);
  pg.addColorStop(0, '#f8ebc6');
  pg.addColorStop(0.55, '#f0dcae');
  pg.addColorStop(1, '#dcc18a');
  ctx.fillStyle = pg; ctx.fillRect(0, 0, w, h);
  // faint fibre lines
  ctx.strokeStyle = 'rgba(150,112,62,0.16)'; ctx.lineWidth = 1.5;
  for (let y = 14; y < h; y += 22) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y + 3); ctx.stroke(); }
}

function envBackTexture() {
  return tex('envBack', () => canvasTexture(256, 192, (ctx, w, h) => {
    envBase(ctx, w, h);
    // bottom folds
    ctx.strokeStyle = 'rgba(74,44,24,0.42)'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(6, h - 6); ctx.lineTo(126, 112); ctx.moveTo(w - 6, h - 6); ctx.lineTo(130, 112); ctx.stroke();
    // top flap
    ctx.beginPath(); ctx.moveTo(5, 5); ctx.lineTo(w / 2, 118); ctx.lineTo(w - 5, 5); ctx.closePath();
    ctx.fillStyle = 'rgba(120,86,44,0.24)'; ctx.fill();
    ctx.strokeStyle = '#4a2c18'; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
    // ink lines lower-left
    ctx.strokeStyle = '#3d2414'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(24, 144); ctx.lineTo(104, 144);
    ctx.moveTo(24, 160); ctx.lineTo(128, 160);
    ctx.moveTo(24, 176); ctx.lineTo(84, 176);
    ctx.stroke();
    drawStamp(ctx, w - 62, 14, 46, 56);
    // crisp inner edge
    ctx.strokeStyle = 'rgba(60,34,16,0.55)'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4);
  }));
}

function envFrontTexture() {
  return tex('envFront', () => canvasTexture(256, 192, (ctx, w, h) => {
    envBase(ctx, w, h);
    // header + address lines
    ctx.strokeStyle = '#3d2414'; ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(28, 42); ctx.lineTo(118, 42); ctx.stroke();
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(28, 82); ctx.lineTo(158, 82);
    ctx.moveTo(28, 106); ctx.lineTo(136, 106);
    ctx.moveTo(28, 130); ctx.lineTo(164, 130);
    ctx.moveTo(28, 154); ctx.lineTo(102, 154);
    ctx.stroke();
    // bullet points
    ctx.fillStyle = '#8a2a1a';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(18, 82 + i * 24, 4, 0, TAU); ctx.fill(); }
    drawStamp(ctx, w - 62, 16, 46, 56);
    // red seal ring watermark (front)
    ctx.strokeStyle = 'rgba(170,36,28,0.5)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(196, 140, 24, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(170,36,28,0.55)';
    drawStar(ctx, 196, 140, 14, 5); ctx.fill();
    ctx.strokeStyle = 'rgba(60,34,16,0.55)'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4);
  }));
}

function tex24k() {
  return tex('24k', () => canvasTexture(256, 144, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.font = '900 104px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    // embossed drop shadow
    ctx.fillStyle = 'rgba(56,30,2,0.92)';
    ctx.fillText('24K', w / 2 + 5, h / 2 + 9);
    // dark outline
    ctx.lineWidth = 18; ctx.strokeStyle = '#4a2a02';
    ctx.strokeText('24K', w / 2, h / 2 + 2);
    // bright gold fill
    const g = ctx.createLinearGradient(0, 18, 0, h - 18);
    g.addColorStop(0, '#fffdf0'); g.addColorStop(0.42, '#ffe680'); g.addColorStop(1, '#f5a812');
    ctx.fillStyle = g;
    ctx.fillText('24K', w / 2, h / 2 + 2);
    // top bevel line
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '900 104px Georgia, "Times New Roman", serif';
    ctx.save(); ctx.beginPath(); ctx.rect(0, 14, w, 42); ctx.clip();
    ctx.fillText('24K', w / 2 - 1.5, h / 2 + 1);
    ctx.restore();
  }));
}

function rpTexture() {
  return tex('rp', () => canvasTexture(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = 128, cy = 128;
    // coin face
    const g = ctx.createRadialGradient(100, 92, 8, cx, cy, 128);
    g.addColorStop(0, '#fff3ae'); g.addColorStop(0.38, '#ffd24e'); g.addColorStop(0.76, '#e99a16'); g.addColorStop(1, '#a8640c');
    ctx.beginPath(); ctx.arc(cx, cy, 124, 0, TAU); ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 16; ctx.strokeStyle = '#5a3404'; ctx.stroke();
    // inner ring
    ctx.beginPath(); ctx.arc(cx, cy, 98, 0, TAU); ctx.lineWidth = 5; ctx.strokeStyle = '#8a5510'; ctx.stroke();
    // beaded rim
    ctx.fillStyle = '#6b3d06';
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 111, cy + Math.sin(a) * 111, 4.6, 0, TAU); ctx.fill();
    }
    // Rp emblem
    ctx.font = '900 112px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(60,32,2,0.75)';
    ctx.fillText('Rp', cx + 4, cy + 11);
    ctx.lineWidth = 13; ctx.strokeStyle = '#4f2c03';
    ctx.strokeText('Rp', cx, cy + 4);
    const tg = ctx.createLinearGradient(0, cy - 52, 0, cy + 56);
    tg.addColorStop(0, '#fffbe0'); tg.addColorStop(0.5, '#ffe273'); tg.addColorStop(1, '#f4a61a');
    ctx.fillStyle = tg;
    ctx.fillText('Rp', cx, cy + 4);
    ctx.save(); ctx.beginPath(); ctx.rect(cx - 90, cy - 50, 180, 40); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText('Rp', cx - 1.5, cy + 3);
    ctx.restore();
    // small stars left/right of Rp
    ctx.fillStyle = '#5a3404';
    drawStar(ctx, 42, cy, 11, 5); ctx.fill();
    drawStar(ctx, 214, cy, 11, 5); ctx.fill();
  }));
}

// ---------------------------------------------------------------------------
// 1) arrow — Kenari basic arrow (~58 long)
// ---------------------------------------------------------------------------
function buildArrow() {
  const phase = nextPhase();
  const group = new THREE.Group();
  const rig = grp(group);

  // shaft (z -20 .. +17)
  rig.add(mesh(geo('arrShaft', () => cylZ(1.35, 1.35, 37, 6)), tm('arrShaft', 0xffc94a, 0xe08a10, 0.6), [0, 0, -1.5]));
  rig.add(mesh(geo('arrCore', () => cylZ(0.6, 0.6, 35, 5)), bm('whiteHot', 0xfff6cc, { fog: false }), [0, 0, -1.0]));
  rig.add(mesh(geo('arrSleeve', () => G.cyl(2.7, 2.2, 34, 7, 1, true).rotateX(HALF)), addMat('goldSleeve', 0xffb22e, 0.16), [0, 0, -3]));

  // head (z +15 .. +29)
  const head = mesh(geo('arrHead', () => geoXZ(barbShape(14, 5.0), 2.3)), tm('arrHead', 0xffeeb4, 0xffb82a, 0.8), [0, 0, 15]);
  addOutline(head, [1.16, 1.14, 1.07], 0x4a2604);
  rig.add(head);
  rig.add(mesh(geo('arrHeadCore', () => geoXZ(barbShape(9.4, 2.5), 2.9)), bm('whiteBlade', 0xffffff, { fog: false }), [0, 0, 18.6], null, [1, 1.3, 1]));

  // collars + nock
  rig.add(mesh(geo('arrCollar', () => cylZ(2.25, 2.25, 2.4, 8)), tm('goldDeep', 0xd98a16, 0x8a4a04, 0.5), [0, 0, 14.6]));
  rig.add(mesh(geo('arrBand', () => cylZ(2.05, 2.05, 1.6, 8)), tm('redBand', 0xc82a20, 0x7a0c08, 0.6), [0, 0, -12.6]));
  rig.add(mesh(geo('arrNock', () => G.cone(1.9, 3.4, 6).rotateX(-HALF)), tm('goldDeep'), [0, 0, -28.6]));

  // fletching (z -29 .. -13)
  addFins(rig, [
    { geo: geo('arrFin', () => geoXY(fletchShape(-29, -13, 6.4), 0.84)), mat: tm('arrFin', 0xe63a2a, 0xa8140c, 0.55) },
    { geo: geo('arrFinTrim', () => geoXY(fletchShape(-27.6, -16.5, 3.9), 1.2)), mat: tm('arrFinTrim', 0xffd45a, 0xffb022, 0.8) },
  ], [HALF, HALF + TAU / 3, HALF + 2 * TAU / 3]);

  // fading comet tail cone + additive glows
  const streakTex = streakTexture();
  rig.add(mesh(geo('arrStreak', () => G.cone(3.0, 36, 8, 1, true).rotateX(-HALF)),
    bm('arrStreak', 0xffc24a, { map: streakTex, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), [0, 0, -45]));
  const gCenter = addGlow(rig, 0xffc45a, 26, 0.42, [0, 0, -2]);
  const gHead = addGlow(rig, 0xfff6d0, 11, 0.65, [0, 0, 25]);
  const gTail = addGlow(rig, 0xffa028, 16, 0.35, [0, 0, -26]);

  return {
    group,
    update(dt, time) {
      const t = time + phase;
      rig.position.y = Math.sin(t * 9) * 0.9;
      rig.rotation.z = Math.sin(t * 5.2) * 0.07;
      rig.rotation.x = Math.sin(t * 6.8 + phase) * 0.045;
      gHead.scale.setScalar(10 + 3 * (0.5 + 0.5 * Math.sin(t * 15)));
      gTail.scale.setScalar(15 + 4 * Math.sin(t * 11));
      gCenter.scale.setScalar(25 + 3.5 * Math.sin(t * 8));
    },
  };
}

// ---------------------------------------------------------------------------
// 2) fireArrow — flaming arrow (~66 long) with trailing flame wisps
// ---------------------------------------------------------------------------
function buildFireArrow() {
  const phase = nextPhase();
  const group = new THREE.Group();
  const rig = grp(group);

  // shaft (z -25 .. +19)
  rig.add(mesh(geo('faShaft', () => cylZ(1.95, 1.95, 44, 6)), tm('faShaft', 0xf28a1e, 0xe0480a, 0.58), [0, 0, -3]));
  rig.add(mesh(geo('faCore', () => cylZ(0.85, 0.85, 42, 5)), bm('whiteHot', 0xfff2b0, { fog: false }), [0, 0, -2.5]));
  rig.add(mesh(geo('faSleeve', () => G.cyl(4.0, 3.0, 38, 7, 1, true).rotateX(HALF)), addMat('fireSleeve', 0xff7a1c, 0.17), [0, 0, -4]));

  // head (z +16 .. +33)
  const head = mesh(geo('faHead', () => geoXZ(barbShape(17, 6.6), 2.6)), tm('faHead', 0xff6a1a, 0xff3200, 0.62), [0, 0, 16]);
  addOutline(head, [1.15, 1.13, 1.07], 0x3a0c04);
  rig.add(head);
  rig.add(mesh(geo('faHeadCore', () => geoXZ(barbShape(11.6, 3.3), 3.3)), bm('whiteBlade', 0xffffff, { fog: false }), [0, 0, 19.4], null, [1, 1.1, 1]));
  rig.add(mesh(geo('faCollar', () => cylZ(3.0, 3.0, 2.8, 8)), tm('faCollar', 0x8a2a12, 0x5a1404, 0.6), [0, 0, 15.2]));

  // fiery fletching (z -33 .. -11)
  addFins(rig, [
    { geo: geo('faFin', () => geoXY(fletchShape(-33, -11, 10.0), 1.0)), mat: tm('faFin', 0xff4a12, 0xd82800, 0.55) },
    { geo: geo('faFinIn', () => geoXY(fletchShape(-31.5, -15.5, 6.4), 1.5)), mat: flameInnerMat('faFinIn', 0xffd45a, 0.72) },
  ], [HALF, HALF + TAU / 3, HALF + 2 * TAU / 3]);

  // trailing flame wisps (2 additive layers per wisp)
  const gF = flameGeo();
  const fOut = flameOuterMat('fa', 0xff5212, 0.56);
  const fIn = flameInnerMat('fa', 0xffd45a, 0.68);
  const wispSpecs = [
    { pos: [0, 0.5, -25], base: [5.6, 33, 5.6], lean: 0.04, splay: 0.0, speed: 11 },
    { pos: [-3.6, 1.5, -23], base: [4.2, 23, 4.2], lean: 0.16, splay: 0.3, speed: 13 },
    { pos: [3.6, -0.6, -24], base: [4.0, 25, 4.0], lean: 0.12, splay: -0.32, speed: 12.4 },
  ];
  const flames = wispSpecs.map((sp, i) => {
    const pivot = grp(rig, sp.pos);
    pivot.rotation.set(-HALF + sp.lean, 0, sp.splay);
    const outer = mesh(gF, fOut, [0, 0, 0], null, sp.base); outer.renderOrder = 3;
    const inner = mesh(gF, fIn, [0, 0.02, 0], null, [sp.base[0] * 0.55, sp.base[1] * 0.62, sp.base[2] * 0.55]); inner.renderOrder = 4;
    pivot.add(outer, inner);
    return { pivot, outer, sp, ph: i * 2.1 + phase };
  });

  // embers drifting off the tail
  const embers = [];
  for (let i = 0; i < 4; i++) {
    const s = sprite(i % 2 ? 0xffc24a : 0xff8a2a, 8, 0.85);
    rig.add(s);
    embers.push({ s, ph: i * 1.7 + phase, size: 7 + (i % 2) * 2 });
  }

  const gWarm = addGlow(rig, 0xff7a20, 54, 0.5, [0, 0, -6]);
  const gCore = addGlow(rig, 0xffd27a, 20, 0.55, [0, 0, 10]);
  const gTail = addGlow(rig, 0xff5a14, 34, 0.42, [0, 0, -34]);
  const gHead = addGlow(rig, 0xfff0b0, 13, 0.65, [0, 0, 28]);

  return {
    group,
    update(dt, time) {
      const t = time + phase;
      rig.position.y = Math.sin(t * 7.4) * 1.2;
      rig.rotation.z = Math.sin(t * 4.6) * 0.09;
      rig.rotation.x = Math.sin(t * 5.6 + phase) * 0.05;
      for (const f of flames) {
        const w = f.ph + time * f.sp.speed;
        f.pivot.rotation.z = f.sp.splay + Math.sin(w * 0.72) * 0.17;
        f.pivot.rotation.x = -HALF + f.sp.lean + Math.sin(w * 0.5) * 0.05;
        const k = 0.86 + 0.2 * Math.sin(w);
        f.outer.scale.set(f.sp.base[0] * (0.9 + 0.12 * Math.sin(w * 1.3 + 1)), f.sp.base[1] * k, f.sp.base[2] * (0.9 + 0.12 * Math.cos(w)));
      }
      for (const e of embers) {
        const u = ((time * 0.85 + e.ph * 0.31) % 1 + 1) % 1;
        e.s.position.set(Math.sin(e.ph * 2.3 + time * 4) * (2.5 + u * 5), 1.5 + Math.sin(time * 5 + e.ph) * 4 * (0.4 + u), -28 - u * 28);
        e.s.scale.setScalar(Math.max(0.5, e.size * (1 - u * 0.8)));
      }
      const p1 = 0.5 + 0.5 * Math.sin(time * 6 + phase);
      gWarm.scale.setScalar(51 + 9 * p1);
      gCore.scale.setScalar(19 + 5 * (0.5 + 0.5 * Math.sin(time * 13 + phase)));
      gTail.scale.setScalar(31 + 7 * Math.sin(time * 9 + phase * 2));
      gHead.scale.setScalar(12 + 4 * (0.5 + 0.5 * Math.sin(time * 16 + phase)));
    },
  };
}

// ---------------------------------------------------------------------------
// 3) sunArrow — huge blazing solar arrow (~105 long), flagship shot
// ---------------------------------------------------------------------------
function sunWingShape(mirror) {
  const pts = [
    [4, 2], [14, -3], [34, -20], [23, -18], [39, -36], [22, -27], [25, -54], [12, -37], [7.5, -47], [5, -25],
  ];
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => {
    const px = mirror ? -x : x;
    if (i === 0) s.moveTo(px, y); else s.lineTo(px, y);
  });
  s.closePath();
  return s;
}

function buildSunArrow() {
  const phase = nextPhase();
  const group = new THREE.Group();
  const rig = grp(group);

  // wings (tail solar flares) — built first so the shaft sits on top of them
  const wingMat = tm('saWing', 0xff9a1a, 0xff5a08, 0.85);
  const wingHot = addMat('saWingHot', 0xffd45a, 0.38);
  const wings = [];
  const mkHorizWing = (mirror) => {
    const key = mirror ? 'saWingHL' : 'saWingHR';
    const w = mesh(geo(key, () => geoXZ(sunWingShape(mirror), 2.8)), wingMat, [0, 0, -6]);
    addOutline(w, [1.06, 1.22, 1.06], 0x3a1204);
    rig.add(w);
    const g = mesh(geo(key + 'G', () => geoXZ(sunWingShape(mirror), 4.6)), wingHot, [0, 0, -6]); g.renderOrder = 2;
    rig.add(g);
    wings.push({ m: w, ph: mirror ? 1.2 : 0 });
  };
  mkHorizWing(false);
  mkHorizWing(true);
  // vertical wings (smaller, sun-burst)
  for (const dir of [1, -1]) {
    const pivot = grp(rig, [0, dir * 2, -3]);
    pivot.rotation.z = dir * HALF;
    pivot.scale.setScalar(0.62);
    const w = mesh(geo('saWingV', () => geoXZ(sunWingShape(false), 2.6)), wingMat, [0, 0, 0]);
    addOutline(w, [1.06, 1.22, 1.06], 0x3a1204);
    pivot.add(w);
    const g = mesh(geo('saWingVG', () => geoXZ(sunWingShape(false), 4.4)), wingHot, [0, 0, 0]); g.renderOrder = 2;
    pivot.add(g);
    wings.push({ m: w, ph: dir > 0 ? 2.1 : 3.3 });
  }

  // shaft (z -39 .. +33)
  rig.add(mesh(geo('saShaft', () => cylZ(3.5, 3.5, 72, 8)), tm('saShaft', 0xffd45a, 0xe08a10, 0.5), [0, 0, -3]));
  rig.add(mesh(geo('saCore', () => cylZ(1.8, 1.8, 70, 6)), bm('whiteHot', 0xfff2b0, { fog: false }), [0, 0, -2]));
  rig.add(mesh(geo('saSleeve', () => G.cyl(6.4, 4.4, 58, 8, 1, true).rotateX(HALF)), addMat('goldSleeveBig', 0xffc23a, 0.17), [0, 0, -8]));

  // crossguard
  rig.add(mesh(geo('saGuard', () => G.cyl(2.5, 2.5, 24, 8).rotateZ(HALF)), tm('saDeep', 0xd9880e, 0x8a4a04, 0.6), [0, 0, 20]));
  rig.add(mesh(geo('saGuardTipR', () => G.cone(3.0, 9, 6).rotateZ(-HALF)), tm('saDeep'), [17.2, 0, 20]));
  rig.add(mesh(geo('saGuardTipL', () => G.cone(3.0, 9, 6).rotateZ(HALF)), tm('saDeep'), [-17.2, 0, 20]));
  rig.add(mesh(geo('saGuardRing', () => G.torus(7.0, 2.0, 6, 16)), tm('saDeep'), [0, 0, 17.2]));

  // huge ornate head (z +22 .. +52)
  const head = mesh(geo('saHead', () => geoXZ(barbShape(30, 11.5), 3.4)), tm('saHead', 0xffd24a, 0xff9a14, 0.72), [0, 0, 22]);
  addOutline(head, [1.12, 1.1, 1.05], 0x3a1a04);
  rig.add(head);
  rig.add(mesh(geo('saHeadMid', () => geoXZ(barbShape(21, 6.4), 4.0)), tm('saHeadMid', 0xfff0b0, 0xffd24a, 1.0), [0, 0, 28]));
  rig.add(mesh(geo('saHeadCore', () => geoXZ(barbShape(14, 2.8), 4.8)), bm('whiteBlade', 0xffffff, { fog: false }), [0, 0, 36]));

  // spinning solar halo ring + studs around the shaft
  const ringPivot = grp(rig, [0, 0, 8]);
  const haloMat = tm('saHalo', 0xffe88a, 0xffb020, 0.9);
  ringPivot.add(mesh(geo('saHaloRing', () => G.torus(19, 1.3, 5, 28)), haloMat));
  const studGeo = geo('saHaloStud', () => G.octa(2.3));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    ringPivot.add(mesh(studGeo, haloMat, [Math.cos(a) * 19, Math.sin(a) * 19, 0]));
  }

  // orbiting tiny sparks
  const sparkSpecs = [
    [0xffe27a, 13, 16, 2.2, 0.0, 11, 4], [0xffa21e, 11, 19, -2.8, 1.1, 9, -6], [0xffffff, 9, 14, 3.3, 2.2, 13, 10],
    [0xffd24a, 12, 21, 2.5, 3.3, 8, -12], [0xff8a1e, 10, 17, -3.6, 4.4, 12, 0], [0xfff2b0, 8, 23, 2.9, 5.5, 7, 14],
  ];
  const sparks = sparkSpecs.map(([color, size, r, w, ph, zAmp, zBase]) => {
    const s = sprite(color, size, 0.9);
    rig.add(s);
    return { s, size, r, w, ph, zAmp, zBase };
  });

  // glows + halo sprites
  const gHalo = addGlow(rig, 0xffc23a, 122, 0.44, [0, 0, -10]);
  const gMid = addGlow(rig, 0xffe9a0, 56, 0.45, [0, 0, 2]);
  const gHead = addGlow(rig, 0xfff6d0, 24, 0.72, [0, 0, 44]);
  const gTail = addGlow(rig, 0xff9a1e, 56, 0.42, [0, 0, -40]);
  const gTipL = addGlow(rig, 0xffe9a0, 10, 0.6, [-21.5, 0, 20]);
  const gTipR = addGlow(rig, 0xffe9a0, 10, 0.6, [21.5, 0, 20]);

  return {
    group,
    update(dt, time) {
      const t = time + phase;
      rig.position.y = Math.sin(t * 3.6) * 1.5;
      rig.rotation.z = Math.sin(t * 1.8 + phase) * 0.16;
      rig.rotation.x = Math.sin(t * 2.3 + phase) * 0.06;
      ringPivot.rotation.z = t * 1.5;
      const rk = 1 + 0.06 * Math.sin(t * 5);
      ringPivot.scale.set(rk, rk, 1);
      const p = 0.5 + 0.5 * Math.sin(t * 7);
      gHalo.scale.setScalar(118 + 16 * p);
      gMid.scale.setScalar(54 + 9 * (1 - p));
      gHead.scale.setScalar(23 + 7 * (0.5 + 0.5 * Math.sin(t * 12)));
      gTail.scale.setScalar(52 + 10 * Math.sin(t * 8 + 1.2));
      gTipL.scale.setScalar(9 + 3.5 * (0.5 + 0.5 * Math.sin(t * 9)));
      gTipR.scale.setScalar(9 + 3.5 * (0.5 + 0.5 * Math.sin(t * 9 + 2)));
      for (const w of wings) {
        const k = 1 + 0.045 * Math.sin(t * 6.5 + w.ph);
        w.m.scale.set(k, 1, k);
      }
      for (const q of sparks) {
        const a = t * q.w + q.ph;
        q.s.position.set(Math.cos(a) * q.r, Math.sin(a * 1.3 + q.ph) * q.r * 0.55, q.zBase + Math.sin(a * 0.7 + q.ph) * q.zAmp);
        q.s.scale.setScalar(q.size * (0.78 + 0.32 * (0.5 + 0.5 * Math.sin(t * 8 + q.ph * 2))));
      }
    },
  };
}

// ---------------------------------------------------------------------------
// 4) waterWave — crescent tidal wave (~120 wide, ~80 tall, ~50 thick), crest +Z
// ---------------------------------------------------------------------------
function buildWaterWave() {
  const phase = nextPhase();
  const group = new THREE.Group();
  const rig = grp(group);
  const wave = grp(rig);
  wave.scale.z = 0.68;

  const waveTex = waveTexture();
  const defs = [
    { key: 'w1', R: 86, h: 80, arc: 1.46, tilt: 0.26, color: 0x2a78ff, op: 0.68, zo: -56 },
    { key: 'w2', R: 68, h: 68, arc: 1.2, tilt: 0.44, color: 0x3fc6ff, op: 0.8, zo: -46 },
    { key: 'w3', R: 50, h: 56, arc: 0.95, tilt: 0.62, color: 0xa8ecff, op: 0.88, zo: -38 },
  ];
  const shells = defs.map((d) => {
    const g = geo('wave:' + d.key, () => new THREE.CylinderGeometry(d.R * 1.07, d.R * 0.88, d.h, 14, 1, true, -d.arc / 2, d.arc));
    const m = mat('wave:' + d.key, () => basicMat(d.color, { map: waveTex, transparent: true, opacity: d.op, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    const pivot = grp(wave, null, [d.tilt, 0, 0]);
    const shell = mesh(g, m, [0, 0, d.zo]);
    shell.renderOrder = 1;
    pivot.add(shell);
    return { pivot, shell, def: d };
  });

  // foam crest tubes
  const outer = shells[0], mid = shells[1];
  const foamMat = tm('foam', 0xffffff, 0xa8e8ff, 0.65);
  const foamSoft = tm('foamSoft', 0xe6faff, 0x7ad8ff, 0.75);
  outer.pivot.add(mesh(geo('waveRim', () => arcTubeGeo(86 * 1.07, 3.9, 1.4, 22, 6)), foamMat, [0, 40, outer.def.zo]));
  mid.pivot.add(mesh(geo('waveRim2', () => arcTubeGeo(68 * 1.07, 2.8, 1.14, 18, 5)), foamSoft, [0, 33.5, mid.def.zo]));

  // foam puffs along the outer crest
  const puffGeo = geo('puff', () => G.sphere(1, 8, 6));
  const puffs = [];
  const N = 8;
  const rimR = 86 * 1.07;
  for (let i = 0; i < N; i++) {
    const th = (i / (N - 1) - 0.5) * 1.04;
    const c = Math.abs(i - (N - 1) / 2);
    const big = c < 0.6 ? 1.42 : c < 1.6 ? 1.16 : c < 2.6 ? 0.92 : 0.72;
    const sx = 5.5 * big, sy = 4.5 * big, sz = 6.3 * big;
    const p = mesh(puffGeo, foamMat, [rimR * Math.sin(th), 41.2 + (i % 2) * 1.5 + big, rimR * Math.cos(th) + outer.def.zo + 1.2], null, [sx, sy, sz]);
    p.rotation.y = -th;
    outer.pivot.add(p);
    puffs.push({ m: p, baseY: p.position.y, sx, sy, sz, ph: i * 0.9 + phase });
  }

  // bubbles rising through the wave
  const bubbles = [];
  for (let i = 0; i < 10; i++) {
    const s = sprite(0xcaf4ff, 8, 0.85);
    rig.add(s);
    bubbles.push({
      s, x: Math.sin(i * 2.3 + 0.7) * 52, zBase: -2 + Math.cos(i * 1.7) * 14,
      speed: 0.32 + (i % 4) * 0.09, off: (i / 10 + 0.13) % 1, size: 6 + (i % 3) * 2.6, sw: i * 1.3 + phase,
    });
  }

  const gBig = addGlow(rig, 0x2f9bff, 116, 0.42, [0, -4, -6]);
  const gMid = addGlow(rig, 0x7fe2ff, 68, 0.42, [0, 6, 2]);
  const gTop = addGlow(rig, 0xffffff, 34, 0.42, [0, 16, 10]);

  return {
    group,
    update(dt, time) {
      const t = time + phase;
      rig.position.y = Math.sin(t * 3.4) * 2.2;
      rig.rotation.z = Math.sin(t * 2.2) * 0.035;
      rig.rotation.y = Math.sin(t * 1.7 + phase) * 0.06;
      wave.position.z = Math.sin(t * 5) * 2.4;
      for (let i = 0; i < shells.length; i++) {
        const s = shells[i];
        s.pivot.rotation.x = s.def.tilt + Math.sin(t * 3.6 + i * 1.3) * 0.03;
        const k = 1 + 0.03 * Math.sin(t * 4.6 + i * 1.9);
        s.shell.scale.set(k, 1, 1);
      }
      for (const q of puffs) {
        const k = 1 + 0.13 * Math.sin(t * 7 + q.ph * 1.7);
        q.m.position.y = q.baseY + Math.sin(t * 6 + q.ph) * 1.5;
        q.m.scale.set(q.sx * k, q.sy * k, q.sz * k);
      }
      for (const b of bubbles) {
        const u = (((time * b.speed + b.off) % 1) + 1) % 1;
        b.s.position.set(b.x + Math.sin(t * 3 + b.sw) * 5, -34 + u * 74, b.zBase + Math.cos(t * 2.2 + b.sw) * 6);
        b.s.scale.setScalar(b.size * (0.5 + 0.55 * Math.sin(u * PI)));
      }
      const p = 0.5 + 0.5 * Math.sin(t * 4.2);
      gBig.scale.setScalar(112 + 12 * p);
      gMid.scale.setScalar(66 + 9 * (1 - p));
      gTop.scale.setScalar(32 + 7 * (0.5 + 0.5 * Math.sin(t * 8 + 1)));
    },
  };
}

// ---------------------------------------------------------------------------
// 5) amplop — burning envelope (~32 x 24 x 5), cream paper, ink, wax seal, flames
// ---------------------------------------------------------------------------
function buildAmplop() {
  const phase = nextPhase();
  const group = new THREE.Group();
  const rig = grp(group);
  const card = grp(rig);

  // paper body
  const body = mesh(geo('ampBody', () => new THREE.BoxGeometry(32, 24, 4.6)), tm('ampPaper', 0xf2e0b8, 0x6a4a1c, 0.28));
  addOutline(body, 1.06, 0x2a1608);
  card.add(body);

  // printed faces (canvas art)
  const faceGeo = geo('ampFace', () => new THREE.PlaneGeometry(31.2, 23.2));
  const backMat = mat('ampBack', () => basicMat(0xffffff, { map: envBackTexture(), fog: false }));
  const frontMat = mat('ampFront', () => basicMat(0xffffff, { map: envFrontTexture(), fog: false }));
  card.add(mesh(faceGeo, backMat, [0, 0, -2.34], [0, PI, 0]));
  card.add(mesh(faceGeo, frontMat, [0, 0, 2.34]));

  // 3D wax seal on the camera-facing side
  card.add(mesh(geo('ampSeal', () => cylZ(4.3, 4.6, 1.8, 12)), tm('ampWax', 0xb3221c, 0x5a0c08, 0.4), [0, -2.2, -3.1]));
  card.add(mesh(geo('ampSealStar', () => G.octa(1.9)), tm('goldDeep', 0xd98a16, 0x8a4a04, 0.5), [0, -2.2, -4.15], null, [1, 1, 0.45]));

  // charred burning top edge
  card.add(mesh(geo('ampChar', () => new THREE.BoxGeometry(32.6, 2.4, 4.95)), tm('ampChar', 0x2a140c, 0x5a200a, 0.35), [0, 11.85, 0]));
  const emberStrip = mesh(geo('ampEmber', () => new THREE.BoxGeometry(31.4, 0.9, 5.1)), addMat('ampEmber', 0xff8a24, 0.85), [0, 10.45, 0]);
  emberStrip.renderOrder = 3;
  card.add(emberStrip);
  card.add(mesh(geo('ampCharSide', () => new THREE.BoxGeometry(2.0, 19, 4.9)), tm('ampChar'), [15.65, -1.5, 0]));

  // flames licking off the trailing (top/side) edges: rotation.set(-lean, 0, splay)
  const gF = flameGeo();
  const fOut = flameOuterMat('amp', 0xff5210, 0.68);
  const fIn = flameInnerMat('amp', 0xffc83a, 0.72);
  const specs = [
    // x, y, z, sx, sy, lean (back toward -Z), splay (sideways: + = -X)
    [-13.5, 11.0, -0.4, 3.7, 13, 0.62, 0.3],
    [-6.5, 12.0, -0.2, 4.3, 17, 0.55, 0.12],
    [0.5, 11.8, -0.4, 5.0, 21, 0.6, 0.0],
    [7.5, 12.0, -0.2, 4.3, 17, 0.58, -0.14],
    [13.5, 11.2, -0.4, 3.7, 13, 0.66, -0.32],
    [16.4, 5.0, 0.4, 3.2, 13, 0.9, -1.05],
    [-16.3, 4.0, 0.6, 2.8, 10, 0.75, 0.95],
  ];
  const flames = specs.map((sp, i) => {
    const [x, y, z, sx, sy, lean, splay] = sp;
    const outer = mesh(gF, fOut, [x, y, z], [-lean, 0, splay], [sx, sy, sx]);
    outer.renderOrder = 3;
    const inner = mesh(gF, fIn, [0, 0.03, 0], null, [0.55, 0.62, 0.55]);
    inner.renderOrder = 4;
    outer.add(inner);
    card.add(outer);
    return { m: outer, sx, sy, lean, splay, ph: i * 1.37 + phase, speed: 11 + (i % 3) * 1.6 };
  });

  // floating embers
  const embers = [];
  for (let i = 0; i < 4; i++) {
    const s = sprite(i % 2 ? 0xffb347 : 0xff7a24, 8, 0.85);
    card.add(s);
    embers.push({ s, ph: i / 4 + phase * 0.1, size: 7.5 - (i % 2) * 1.5, x: -12 + i * 8 });
  }

  const gBurn = addGlow(card, 0xff7a1e, 60, 0.55, [0, 8, -5]);
  const gTop = addGlow(card, 0xffc45a, 30, 0.5, [0, 15, -1]);

  return {
    group,
    update(dt, time) {
      const t = time + phase;
      rig.position.y = Math.sin(t * 4.4) * 1.9;
      card.rotation.x = 0.1 + Math.sin(t * 1.7) * 0.12;
      card.rotation.y = 0.22 + Math.sin(t * 2.1) * 0.28;
      card.rotation.z = -0.14 + Math.sin(t * 2.7) * 0.13;
      for (const f of flames) {
        const w = f.ph + time * f.speed;
        f.m.rotation.z = f.splay + Math.sin(w * 0.7) * 0.15;
        f.m.rotation.x = -(f.lean + Math.sin(w * 0.55) * 0.08);
        f.m.scale.set(f.sx * (0.9 + 0.13 * Math.sin(w * 1.3)), f.sy * (0.84 + 0.24 * Math.sin(w)), f.sx * (0.9 + 0.13 * Math.cos(w)));
      }
      for (const e of embers) {
        const u = (((time * 0.8 + e.ph) % 1) + 1) % 1;
        e.s.position.set(e.x + Math.sin(e.ph * 5 + time * 4) * 5, 12 + u * 15, -3 - u * 20);
        e.s.scale.setScalar(Math.max(0.5, e.size * (1 - u * 0.72)));
      }
      const p = 0.5 + 0.5 * Math.sin(time * 8 + phase);
      gBurn.scale.setScalar(56 + 10 * p);
      gTop.scale.setScalar(28 + 7 * (1 - p));
    },
  };
}

// ---------------------------------------------------------------------------
// 6) goldbar — spinning 24K golden ingot (~44 wide x 24 tall x 20 deep)
// ---------------------------------------------------------------------------
function ingotGeo() {
  return geo('gbIngot', () => {
    const s = new THREE.Shape();
    s.moveTo(-19.5, -10); s.lineTo(19.5, -10); s.lineTo(14, 10); s.lineTo(-14, 10); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 15, steps: 1, bevelEnabled: true, bevelThickness: 2.4, bevelSize: 2.4, bevelSegments: 2 });
    g.translate(0, 0, -7.5);
    return g;
  });
}

function buildGoldbar() {
  const phase = nextPhase();
  const group = new THREE.Group();
  const rig = grp(group);
  const tilt = grp(rig, null, [0.18, 0, 0.06]);
  const spin = grp(tilt);

  const body = mesh(ingotGeo(), tm('gbGold', 0xf2ac1c, 0xa85c04, 0.24));
  addOutline(body, 1.055, 0x3a1e04);
  spin.add(body);

  const t24 = mat('gb24k', () => basicMat(0xffffff, { map: tex24k(), transparent: true, depthWrite: false, fog: false }));
  const plateFB = geo('gbPlateFB', () => new THREE.PlaneGeometry(28, 13.5));
  const pBack = mesh(plateFB, t24, [0, -0.3, -9.95], [0, PI, 0]); pBack.renderOrder = 2;
  const pFront = mesh(plateFB, t24, [0, -0.3, 9.95]); pFront.renderOrder = 2;
  // top plate laid flat; rotX(-90) + rotZ(180) so "24K" reads upright from behind/above
  const pTop = mesh(geo('gbPlateTop', () => new THREE.PlaneGeometry(23.5, 11.5)), t24, [0, 12.46, 0], [-HALF, 0, PI]); pTop.renderOrder = 2;
  spin.add(pBack, pFront, pTop);

  // spinning specular glint (kept on the top-right bevel so it never hides "24K") + warm glows
  const glint = addGlow(spin, 0xfff6c8, 14, 0.8, [14, 14.5, 3]);
  const glint2 = addGlow(spin, 0xffffff, 8, 0.65, [-15, -11, 5]);
  const gGold = addGlow(rig, 0xffb42e, 64, 0.5, [0, 0, -4]);
  const gWarm = addGlow(rig, 0xfff0b0, 26, 0.38, [0, 0, 2]);

  return {
    group,
    update(dt, time) {
      const t = time + phase;
      rig.position.y = Math.sin(t * 4.6) * 2.6;
      spin.rotation.y = t * 4.6;
      tilt.rotation.x = 0.18 + Math.sin(t * 2.2) * 0.08;
      tilt.rotation.z = 0.06 + Math.sin(t * 1.9 + 0.7) * 0.05;
      const p = 0.5 + 0.5 * Math.sin(t * 9);
      glint.scale.setScalar(11 + 6 * p);
      glint2.scale.setScalar(7 + 4 * (1 - p));
      gGold.scale.setScalar(62 + 8 * (0.5 + 0.5 * Math.sin(t * 5.2)));
      gWarm.scale.setScalar(24 + 5 * (0.5 + 0.5 * Math.sin(t * 7.5 + 1)));
    },
  };
}

// ---------------------------------------------------------------------------
// 7) suap — sinister bribe orb (~32 radius core, ~76 with ring): golden orb, Rp emblem,
//    dark gold ring, glowing orange core, orbiting sparks, red-gold additive halo.
// ---------------------------------------------------------------------------
function buildSuap() {
  const phase = nextPhase();
  const group = new THREE.Group();
  const rig = grp(group);

  // aura / inner core glows (kept soft over the orb so the Rp emblem stays readable;
  // many orbs overlap in bullet-hell patterns, so additive halos must stay restrained)
  const gRed = addGlow(rig, 0xff2a0c, 106, 0.52, [0, 0, -8]);
  const gGold = addGlow(rig, 0xff9a1e, 72, 0.36, [0, 0, 0]);
  const gCore = addGlow(rig, 0xff7a1e, 26, 0.24, [0, 0, 0]);
  const gHot = addGlow(rig, 0xffe08a, 10, 0.3, [0, 0, 2]);

  // orb + Rp medallion faces
  const orbSpin = grp(rig);
  const orb = mesh(geo('suapOrb', () => G.sphere(30, 18, 12)), tm('suapGold', 0xe8930e, 0x6a3802, 0.2), null, null, [1, 1, 0.84]);
  addOutline(orb, 1.05, 0x2e1604);
  orbSpin.add(orb);
  const rpGeo = geo('suapRp', () => new THREE.CircleGeometry(14.2, 22));
  const rpMat = mat('suapRp', () => basicMat(0xffffff, { map: rpTexture(), transparent: true, fog: false }));
  const rimGeo = geo('suapRim', () => G.torus(15.0, 1.6, 5, 20));
  const rimMat = tm('suapRim', 0x8a560a, 0x4a2a04, 0.5);
  orbSpin.add(mesh(rpGeo, rpMat, [0, 0, 25.4]));
  orbSpin.add(mesh(rimGeo, rimMat, [0, 0, 25.4]));
  orbSpin.add(mesh(rpGeo, rpMat, [0, 0, -25.4], [0, PI, 0]));
  orbSpin.add(mesh(rimGeo, rimMat, [0, 0, -25.4]));

  // dark gold ring (tilted Saturn-style) with studs
  const ringPivot = grp(rig, null, [1.22, 0, 0]);
  const ringMat = tm('suapRing', 0x7a4a06, 0x3a2002, 0.45);
  const ring = mesh(geo('suapRing', () => G.torus(39, 4.0, 6, 26)), ringMat);
  addOutline(ring, 1.06, 0x241002);
  ringPivot.add(ring);
  const ringStudMat = tm('suapStud', 0xffc83a, 0xff8a10, 0.7);
  const studGeo = geo('suapStud', () => G.octa(4.6));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    ringPivot.add(mesh(studGeo, ringStudMat, [Math.cos(a) * 39, Math.sin(a) * 39, 0]));
  }

  // orbiting sparks (red-gold)
  const sparkSpecs = [
    [0xffd85a, 11, 43, 2.6, 0.0], [0xff5a24, 9, 47, -3.0, 1.3], [0xffe9a0, 8, 41, 3.4, 2.4],
    [0xff7a2a, 10, 48, -2.4, 3.6], [0xffd24a, 7, 44, 2.9, 4.7],
  ];
  const sparks = sparkSpecs.map(([color, size, r, w, ph]) => {
    const s = sprite(color, size, 0.9);
    rig.add(s);
    return { s, size, r, w, ph };
  });

  return {
    group,
    update(dt, time) {
      const t = time + phase;
      rig.position.y = Math.sin(t * 2.8) * 2.4;
      orbSpin.rotation.set(0.16 + Math.sin(t * 1.3) * 0.08, t * 3.1, 0);
      ringPivot.rotation.set(1.22, 0, t * 1.7);
      const p = 0.5 + 0.5 * Math.sin(t * 6.5);
      gRed.scale.setScalar(104 + 14 * p);
      gGold.scale.setScalar(68 + 8 * (1 - p));
      gCore.scale.setScalar(25 + 4 * Math.sin(t * 9));
      gHot.scale.setScalar(10 + 2.5 * (0.5 + 0.5 * Math.sin(t * 11)));
      for (const q of sparks) {
        const a = t * q.w + q.ph;
        q.s.position.set(Math.cos(a) * q.r, Math.sin(a * 1.3 + q.ph) * 13, Math.sin(a) * q.r * 0.9);
        q.s.scale.setScalar(q.size * (0.8 + 0.3 * (0.5 + 0.5 * Math.sin(t * 8 + q.ph))));
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
const BUILDERS = {
  arrow: buildArrow,
  fireArrow: buildFireArrow,
  sunArrow: buildSunArrow,
  waterWave: buildWaterWave,
  amplop: buildAmplop,
  goldbar: buildGoldbar,
  suap: buildSuap,
};

export const PROJECTILE_KINDS = Object.keys(BUILDERS);

/**
 * Build a procedural 3D projectile.
 * @param {'arrow'|'fireArrow'|'sunArrow'|'waterWave'|'amplop'|'goldbar'|'suap'} kind
 * @returns {{ group: THREE.Group, update(dt: number, time: number): void, dispose(): void }}
 * group origin = projectile center, forward = +Z. Set group.position + group.rotation.y = atan2(dirX, dirZ).
 */
export function createProjectile3D(kind) {
  const build = BUILDERS[kind] || BUILDERS.arrow;
  const inst = build();
  const group = inst.group;
  let disposed = false;
  return {
    group,
    update(dt, time) {
      if (disposed) return;
      inst.update(dt, typeof time === 'number' ? time : 0);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      group.clear();
    },
  };
}
