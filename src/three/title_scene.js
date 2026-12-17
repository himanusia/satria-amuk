// SATRIA AMUK 3D — Cinematic title-screen environment.
// Builds the dusk / night rooftop diorama: battlements platform with batik medallion,
// colossal corrupted "Menara Anggaran" (~650u) wrapped in golden corruption cracks,
// blood-orange striped sun + rays, Nusantara skyline, clouds, banknotes, embers, smoke,
// ribbon poles and braziers. The left ~55% of frame is intentionally calm (title UI sits there).
import * as THREE from 'three';
import { TAU, clamp, mulberry32, toonMat, basicMat, canvasTexture, glowTexture } from './kit.js';

const BG = 0x0d0a12;
const FOG = { color: 0x221327, near: 900, far: 3200 };
const CAMERA = { fov: 40, position: [-300, 46, 900], lookAt: [-282, 140, -300] };
const TX = -99, TZ = -560;              // tower centre
const SUN = { x: 54, y: 395, z: -1380, r: 310 };
const HERO_SLOTS = {
  lodaya: { pos: [-185, 0, 586], rotY: -0.05, scale: 1 },   // front-centre
  kenari: { pos: [-140, 0, 548], rotY: -0.24, scale: 1 },   // right / back
  baruna: { pos: [-217, 0, 552], rotY: 0.26, scale: 1 },    // left / back
};

export function buildTitleScene(scene) {
  const rnd = mulberry32(20261217);
  const textures = [];
  const makeTex = (w, h, draw, opts) => {
    const t = canvasTexture(w, h, draw, opts);
    textures.push(t);
    return t;
  };

  const group = new THREE.Group();
  group.name = 'title-scene';

  // -------------------------------------------------------------------------
  // small helpers
  // -------------------------------------------------------------------------
  const mkGlow = (color, size, opacity, depthTest = true) => {
    const mat = new THREE.SpriteMaterial({
      map: glowTexture(), color: new THREE.Color(color), transparent: true, opacity,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest, fog: false,
    });
    const s = new THREE.Sprite(mat);
    s.scale.set(size, size, 1);
    return s;
  };
  const mkPlane = (w, h, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    return m;
  };
  const dummy = new THREE.Object3D();
  const setInst = (inst, i, px, py, pz, sx, sy, sz, ry = 0, rx = 0, rz = 0) => {
    dummy.position.set(px, py, pz);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  };
  // Bake soft prism shading into vertex colours (basic-material cylinders otherwise look flat).
  const shadeRadial = (geo, lx = -0.42, lz = 0.907, base = 0.54, gain = 0.56, min = 0.36, max = 1.03) => {
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const r = Math.hypot(x, z) || 1;
      const d = (x / r) * lx + (z / r) * lz;
      const b = clamp(base + gain * d, min, max);
      col[i * 3] = b; col[i * 3 + 1] = b; col[i * 3 + 2] = b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo;
  };

  // =========================================================================
  // TEXTURES
  // =========================================================================

  // --- Sky backdrop gradient ---
  const skyTex = makeTex(1024, 1024, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.00, '#05040b');
    g.addColorStop(0.24, '#0a0815');
    g.addColorStop(0.36, '#100c1f');
    g.addColorStop(0.44, '#1a112c');
    g.addColorStop(0.50, '#281334');
    g.addColorStop(0.528, '#451a38');
    g.addColorStop(0.545, '#6e262b');
    g.addColorStop(0.555, '#a03c20');
    g.addColorStop(0.562, '#c85a1f');
    g.addColorStop(0.571, '#7e2c20');
    g.addColorStop(0.60, '#371728');
    g.addColorStop(0.66, '#1e1122');
    g.addColorStop(0.78, '#130d1a');
    g.addColorStop(1.00, '#0d0a12');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    // warm bloom concentrated behind the sun / tower (world x~54 -> u~0.49)
    const rg = c.createRadialGradient(w * 0.495, h * 0.556, 8, w * 0.495, h * 0.556, w * 0.30);
    rg.addColorStop(0, 'rgba(255,152,62,0.62)');
    rg.addColorStop(0.42, 'rgba(215,80,42,0.28)');
    rg.addColorStop(1, 'rgba(40,10,30,0)');
    c.fillStyle = rg; c.fillRect(0, 0, w, h);
    // darken the left half (title UI shade zone)
    const lg = c.createLinearGradient(w * 0.12, 0, w * 0.50, 0);
    lg.addColorStop(0, 'rgba(6,5,13,0.86)');
    lg.addColorStop(0.55, 'rgba(6,5,13,0.6)');
    lg.addColorStop(1, 'rgba(6,5,13,0)');
    c.fillStyle = lg; c.fillRect(0, 0, w, h);
    // subtle dusk banding
    for (let i = 0; i < 22; i++) {
      const y = h * (0.36 + i * 0.0105);
      c.fillStyle = `rgba(${i % 2 ? '255,140,80' : '8,5,18'},${0.015 + (i / 22) * 0.022})`;
      c.fillRect(w * 0.25, y, w * 0.5, 1.5 + i * 0.32);
    }
  });

  // --- Blood-orange striped sun ---
  const sunTex = makeTex(512, 512, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const cx = 256, cy = 256, R = 250;
    const g = c.createRadialGradient(cx - 10, cy - 80, 20, cx, cy, R);
    g.addColorStop(0.00, '#fff0c2');
    g.addColorStop(0.20, '#ffce6c');
    g.addColorStop(0.42, '#ff8c30');
    g.addColorStop(0.68, '#ee4a1f');
    g.addColorStop(0.90, '#b81c1c');
    g.addColorStop(1.00, '#8f1418');
    c.fillStyle = g;
    c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.fill();
    // retro horizontal cut stripes across the lower half
    c.globalCompositeOperation = 'destination-out';
    let y = cy + 6, gap = 20, th = 4;
    while (y < cy + R) {
      c.fillRect(0, y, w, th);
      y += gap + th;
      th += 2.2; gap += 1.5;
    }
    c.globalCompositeOperation = 'source-over';
  });

  // --- Sunburst rays ---
  const raysTex = makeTex(1024, 1024, (c, w, h) => {
    const r = mulberry32(71);
    c.clearRect(0, 0, w, h);
    const cx = 512, cy = 512;
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * TAU + (r() - 0.5) * 0.12;
      const wd = 0.012 + r() * 0.034;
      const len = 380 + r() * 140;
      const g = c.createRadialGradient(cx, cy, 150, cx, cy, len);
      const al = 0.14 + r() * 0.24;
      g.addColorStop(0, `rgba(255,195,110,${al})`);
      g.addColorStop(0.5, `rgba(255,125,55,${al * 0.55})`);
      g.addColorStop(1, 'rgba(255,80,30,0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * 150, cy + Math.sin(a) * 150);
      c.lineTo(cx + Math.cos(a - wd) * len, cy + Math.sin(a - wd) * len);
      c.lineTo(cx + Math.cos(a + wd) * len, cy + Math.sin(a + wd) * len);
      c.closePath(); c.fill();
    }
  });

  // --- Clouds ---
  const cloudMat = [];
  const makeCloudTex = (seed) => makeTex(512, 128, (c, w, h) => {
    const r = mulberry32(seed);
    c.clearRect(0, 0, w, h);
    const blobs = [];
    const n = 24 + Math.floor(r() * 8);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const arch = Math.pow(Math.sin(t * Math.PI), 0.75);
      const rad = (15 + r() * 19) * (0.55 + arch * 0.8);
      blobs.push({
        x: w * (0.07 + 0.86 * t) + (r() - 0.5) * 26,
        y: h * 0.52 - arch * 18 + (r() - 0.5) * 20,
        rad,
        sx: 2.1 + r() * 1.4,
      });
    }
    const blob = (b, offY, stops) => {
      c.save();
      c.translate(b.x, b.y + offY);
      c.scale(b.sx, 1);
      const g = c.createRadialGradient(0, 0, 1, 0, 0, b.rad);
      for (const [st, col] of stops) g.addColorStop(st, col);
      c.fillStyle = g;
      c.fillRect(-b.rad, -b.rad, b.rad * 2, b.rad * 2);
      c.restore();
    };
    // subtle warm under-lit rim
    for (const b of blobs) blob(b, 10, [[0, 'rgba(255,124,60,0.4)'], [0.5, 'rgba(190,70,48,0.18)'], [1, 'rgba(110,30,34,0)']]);
    // layered dark violet body
    for (const b of blobs) blob(b, -3, [[0, 'rgba(36,25,60,0.62)'], [0.55, 'rgba(24,16,44,0.4)'], [1, 'rgba(16,10,30,0)']]);
  });
  for (const s of [11, 29, 47]) {
    const t = makeCloudTex(s);
    cloudMat.push(basicMat(0xffffff, { map: t, transparent: true, depthWrite: false, fog: false, opacity: 0.85 }));
  }

  // --- Skyline silhouettes (canvas strips) ---
  const makeSkylineTex = (seed, o) => makeTex(2048, 256, (c, w, h) => {
    const r = mulberry32(seed);
    c.clearRect(0, 0, w, h);
    let x = -12;
    while (x < w + 10) {
      const bw = 20 + r() * 54;
      let bh = 24 + r() * 72;
      const kind = r();
      if (kind < 0.13) bh = 140 + r() * 102;
      else if (kind < 0.25) bh = 90 + r() * 48;
      bh = Math.min(bh, 244);
      const top = h - bh;
      c.fillStyle = r() < 0.5 ? o.body : o.body2;
      c.fillRect(x, top, bw, bh + 2);
      const roof = r();
      if (roof < 0.17) {                      // warung roof (wide triangle overhang)
        c.beginPath(); c.moveTo(x - 7, top + 2); c.lineTo(x + bw * 0.5, top - 15 - r() * 10); c.lineTo(x + bw + 7, top + 2); c.closePath(); c.fill();
      } else if (roof < 0.31) {               // stepped roof + mast
        c.fillRect(x + bw * 0.15, top - 8, bw * 0.7, 9);
        c.fillRect(x + bw * 0.3, top - 16, bw * 0.4, 8);
        c.fillRect(x + bw * 0.5 - 1.5, top - 32, 3, 16);
      } else if (roof < 0.46) {               // antenna crown
        c.fillRect(x + bw * 0.2, top - 5, bw * 0.6, 6);
        c.fillRect(x + bw * 0.5 - 1.5, top - 28 - r() * 18, 3, 30);
      } else if (roof < 0.55) {               // rooftop water tank
        c.fillRect(x + bw * 0.28, top - 11, 13, 11);
        c.fillRect(x + bw * 0.28 + 1.5, top - 5, 2, 5); c.fillRect(x + bw * 0.28 + 9.5, top - 5, 2, 5);
      } else if (roof < 0.63) {               // dome + spire
        c.beginPath(); c.arc(x + bw * 0.5, top, Math.min(12, bw * 0.3), Math.PI, 0); c.fill();
        c.fillRect(x + bw * 0.5 - 1.5, top - 28, 3, 16);
      }
      // tiny lit windows
      const cols = Math.max(1, Math.floor(bw / 8));
      const rows = Math.max(1, Math.floor(bh / 10));
      for (let iy = 0; iy < rows; iy++) for (let ix = 0; ix < cols; ix++) {
        if (r() > 0.24 * o.density) continue;
        c.globalAlpha = o.winAlpha * (0.5 + r() * 0.5);
        c.fillStyle = r() < 0.82 ? o.winA : o.winB;
        c.fillRect(x + 3 + ix * 8, top + 5 + iy * 10, 3.2, 4.6);
      }
      c.globalAlpha = 1;
      x += bw - 2 + r() * 9;
    }
    // tower cranes
    for (let i = 0; i < 5; i++) {
      const cx = 70 + r() * (w - 140);
      const ch = 118 + r() * 74;
      const cy = h - ch;
      c.fillStyle = o.body; c.fillRect(cx - 2.5, cy, 5, ch);
      const dir = r() < 0.5 ? 1 : -1;
      const jl = 62 + r() * 72;
      c.fillRect(Math.min(cx, cx + dir * jl), cy, jl, 4);
      c.fillRect(cx - dir * 16, cy + 2, 16, 3);
      c.strokeStyle = o.body; c.lineWidth = 2;
      c.beginPath(); c.moveTo(cx, cy - 17); c.lineTo(cx + dir * jl * 0.75, cy + 1); c.moveTo(cx, cy - 17); c.lineTo(cx - dir * 15, cy + 1); c.stroke();
      c.fillRect(cx + dir * jl - 7, cy - 8, 15, 9);
      c.beginPath(); c.moveTo(cx + dir * jl * 0.55, cy + 4); c.lineTo(cx + dir * jl * 0.55, cy + 24 + r() * 22); c.strokeStyle = o.body2; c.lineWidth = 1.6; c.stroke();
    }
    // Monas-style obelisks in the far haze
    for (const mx of o.monas || []) {
      c.fillStyle = o.body2;
      c.fillRect(mx - 22, h - 30, 44, 32);
      c.fillRect(mx - 14, h - 44, 28, 14);
      c.beginPath(); c.moveTo(mx - 7, h - 44); c.lineTo(mx - 4.5, h - 190); c.lineTo(mx + 4.5, h - 190); c.lineTo(mx + 7, h - 44); c.closePath(); c.fill();
      c.fillRect(mx - 10, h - 194, 20, 5);
      c.beginPath(); c.moveTo(mx - 8, h - 194); c.quadraticCurveTo(mx, h - 224, mx + 8, h - 194); c.closePath(); c.fill();
      c.globalAlpha = 0.85; c.fillStyle = o.winA; c.beginPath(); c.arc(mx, h - 201, 2.6, 0, TAU); c.fill(); c.globalAlpha = 1;
    }
  });
  const skyFarTex = makeSkylineTex(101, { body: '#4c2346', body2: '#3c1c3c', winA: '#ffc26a', winB: '#6adcdc', winAlpha: 0.85, density: 1.05, monas: [1620] });
  const skyNearTex = makeSkylineTex(202, { body: '#1f1329', body2: '#160e21', winA: '#ffb24a', winB: '#5ad2d2', winAlpha: 0.92, density: 1.12, monas: [300] });

  // --- Tower facade (8 bays x 3 floors, wraps twice around 8 faces) ---
  const facadeTex = makeTex(512, 512, (c, w, h) => {
    const r = mulberry32(777);
    // dark obsidian body — one large arched window per bay / floor (bay = octagon face)
    const bg = c.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#191229'); bg.addColorStop(0.5, '#120d21'); bg.addColorStop(1, '#0c0817');
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    const bays = 8, bw = w / bays;              // 64px bays
    for (let b = 0; b < bays; b++) {
      const px = b * bw;
      const pg = c.createLinearGradient(px, 0, px + bw, 0);
      pg.addColorStop(0, 'rgba(0,0,0,0.5)'); pg.addColorStop(0.5, 'rgba(100,80,160,0.12)'); pg.addColorStop(1, 'rgba(0,0,0,0.5)');
      c.fillStyle = pg; c.fillRect(px, 0, bw, h);
      // slim bronze pilasters on the bay joints (octagon corners)
      const gg = c.createLinearGradient(px - 2, 0, px + 2, 0);
      gg.addColorStop(0, '#24160a'); gg.addColorStop(0.5, '#b8862e'); gg.addColorStop(1, '#2e1c0c');
      c.fillStyle = gg; c.fillRect(px - 2, 0, 4, h);
    }
    const band = (y, bh) => {
      const g2 = c.createLinearGradient(0, y, 0, y + bh);
      g2.addColorStop(0, '#ffdc84'); g2.addColorStop(0.4, '#c88c2c'); g2.addColorStop(1, '#5e3a10');
      c.fillStyle = g2; c.fillRect(0, y, w, bh);
      for (let x = 10; x < w; x += 32) {
        c.fillStyle = '#33200a'; c.fillRect(x - 6, y + bh * 0.25, 6, bh * 0.5);
        c.fillStyle = '#c22a24'; c.fillRect(x + 4, y + bh * 0.3, 8, bh * 0.4);
      }
    };
    band(0, 22); band(h - 22, 22);
    c.fillStyle = '#8f1a22'; c.fillRect(0, 22, w, 4); c.fillRect(0, h - 26, w, 4);
    const rowH = (h - 52) / 3;
    for (let row = 0; row < 3; row++) {
      const ry = 26 + row * rowH;
      c.fillStyle = 'rgba(6,4,12,0.85)'; c.fillRect(0, ry + rowH - 7, w, 7);
      c.fillStyle = 'rgba(224,168,58,0.4)'; c.fillRect(0, ry + rowH - 9, w, 2);
      for (let b = 0; b < bays; b++) {
        const wx = b * bw + bw * 0.5, ww = 30, wh = rowH * 0.6, wy = ry + rowH * 0.19;
        const lit = r();
        // recessed stone frame
        const frame = (grow) => {
          const w2 = ww + grow, h2 = wh + grow;
          c.beginPath();
          c.moveTo(wx - w2 / 2, wy + h2 - grow / 2);
          c.lineTo(wx - w2 / 2, wy + w2 / 2);
          c.arc(wx, wy + w2 / 2, w2 / 2, Math.PI, 0);
          c.lineTo(wx + w2 / 2, wy + h2 - grow / 2);
          c.closePath();
        };
        frame(13); c.fillStyle = '#0a0713'; c.fill();
        frame(13); c.strokeStyle = '#7a5624'; c.lineWidth = 2.5; c.stroke();
        if (lit > 0.12) {
          const gl = c.createRadialGradient(wx, wy + wh * 0.5, 2, wx, wy + wh * 0.5, 58);
          gl.addColorStop(0, 'rgba(255,170,62,0.5)'); gl.addColorStop(1, 'rgba(255,120,30,0)');
          c.fillStyle = gl; c.fillRect(wx - 62, wy - 34, 124, wh + 68);
        }
        const arch = () => {
          c.beginPath();
          c.moveTo(wx - ww / 2, wy + wh);
          c.lineTo(wx - ww / 2, wy + ww / 2);
          c.arc(wx, wy + ww / 2, ww / 2, Math.PI, 0);
          c.lineTo(wx + ww / 2, wy + wh);
          c.closePath();
        };
        arch();
        if (lit > 0.14) {
          const wg = c.createLinearGradient(0, wy, 0, wy + wh);
          if (lit > 0.62) { wg.addColorStop(0, '#fff3bc'); wg.addColorStop(0.45, '#ffc44e'); wg.addColorStop(1, '#ff7a1e'); }
          else if (lit > 0.36) { wg.addColorStop(0, '#ffb650'); wg.addColorStop(1, '#b2491b'); }
          else { wg.addColorStop(0, '#c2682a'); wg.addColorStop(1, '#5a2414'); }
          c.fillStyle = wg;
        } else c.fillStyle = '#231626';
        c.fill();
        arch(); c.strokeStyle = '#f2b84a'; c.lineWidth = 3; c.stroke();
        if (lit > 0.14) {
          c.strokeStyle = 'rgba(38,15,10,0.8)'; c.lineWidth = 3;
          c.beginPath();
          c.moveTo(wx, wy + 3); c.lineTo(wx, wy + wh);
          c.moveTo(wx - ww / 2, wy + wh * 0.56); c.lineTo(wx + ww / 2, wy + wh * 0.56);
          c.stroke();
        }
      }
    }
    // golden corruption veins baked into the body
    const crack = (x0, y0, len, ang, wd) => {
      c.strokeStyle = '#ffd24a'; c.lineWidth = wd; c.lineCap = 'round'; c.lineJoin = 'round';
      c.shadowColor = '#ffb030'; c.shadowBlur = 12;
      c.beginPath(); c.moveTo(x0, y0);
      let x = x0, y = y0, a = ang;
      for (let i = 0; i < 9; i++) {
        a += (r() - 0.5) * 1.1; x += Math.cos(a) * len / 9; y += Math.sin(a) * len / 9; c.lineTo(x, y);
        if (r() < 0.4) { c.lineTo(x + Math.cos(a + 0.9) * 16, y + Math.sin(a + 0.9) * 16); c.moveTo(x, y); }
      }
      c.stroke(); c.shadowBlur = 0;
    };
    crack(28, 300, 110, 0.45, 4.5);
    crack(196, 110, 100, 1.15, 4);
    crack(388, 410, 110, -0.95, 4.5);
    crack(470, 190, 90, 2.1, 3.5);
  });

  const winOverlayTex = makeTex(512, 512, (c, w, h) => {
    const r = mulberry32(4242);
    c.clearRect(0, 0, w, h);
    const bays = 8, bw = w / bays, rowH = (h - 52) / 3;
    for (let row = 0; row < 3; row++) for (let b = 0; b < bays; b++) {
      if (r() < 0.2) continue;
      const ry = 26 + row * rowH, wx = b * bw + bw * 0.5, ww = 30, wh = rowH * 0.6, wy = ry + rowH * 0.19;
      const gl = c.createRadialGradient(wx, wy + wh * 0.45, 1, wx, wy + wh * 0.5, 62);
      gl.addColorStop(0, `rgba(255,212,112,${0.35 + r() * 0.4})`);
      gl.addColorStop(0.4, 'rgba(255,150,50,0.26)');
      gl.addColorStop(1, 'rgba(255,110,20,0)');
      c.fillStyle = gl; c.fillRect(wx - 64, wy - 34, 128, wh + 68);
      c.fillStyle = `rgba(255,236,176,${0.2 + r() * 0.42})`;
      c.beginPath();
      c.moveTo(wx - ww / 2, wy + wh);
      c.lineTo(wx - ww / 2, wy + ww / 2);
      c.arc(wx, wy + ww / 2, ww / 2, Math.PI, 0);
      c.lineTo(wx + ww / 2, wy + wh);
      c.closePath(); c.fill();
    }
  });

  // --- Pulsing corruption crack overlay ---
  const crackTex = makeTex(256, 400, (c, w, h) => {
    const r = mulberry32(31337);
    c.clearRect(0, 0, w, h);
    const vein = (x0, y0, x1, y1, wd, col) => {
      c.strokeStyle = col; c.lineWidth = wd; c.lineCap = 'round'; c.lineJoin = 'round';
      c.shadowColor = '#ff9a20'; c.shadowBlur = 14;
      c.beginPath(); c.moveTo(x0, y0);
      const st = 9; let px = x0, py = y0;
      for (let i = 1; i <= st; i++) {
        px = x0 + (x1 - x0) * i / st + (r() - 0.5) * 26;
        py = y0 + (y1 - y0) * i / st + (r() - 0.5) * 12;
        c.lineTo(px, py);
        if (r() < 0.55) { c.moveTo(px, py); c.lineTo(px + (r() - 0.5) * 56, py + 16 + r() * 26); c.moveTo(px, py); }
      }
      c.stroke();
    };
    vein(24, 16, 150, 380, 6.5, '#ffe08a');
    vein(150, 380, 232, 226, 4.5, '#ffc24a');
    vein(62, 410 - 110, 182, 108, 4, '#ffd76a');
    vein(182, 108, 236, 20, 3.5, '#ffe9a0');
    vein(104, 292, 22, 168, 3, '#ffb83a');
  });

  // --- Coin face ("Rp") ---
  const coinTex = makeTex(128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const cx = 64, cy = 64;
    const g = c.createRadialGradient(cx - 12, cy - 16, 4, cx, cy, 60);
    g.addColorStop(0, '#fff2b8'); g.addColorStop(0.45, '#ffd15c'); g.addColorStop(0.85, '#d08e28'); g.addColorStop(1, '#8a5514');
    c.fillStyle = g; c.beginPath(); c.arc(cx, cy, 60, 0, TAU); c.fill();
    c.strokeStyle = '#6a3c10'; c.lineWidth = 5; c.beginPath(); c.arc(cx, cy, 55, 0, TAU); c.stroke();
    c.strokeStyle = '#fff0b0'; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, 46, 0, TAU); c.stroke();
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU;
      c.fillStyle = '#7a4712';
      c.beginPath(); c.arc(cx + Math.cos(a) * 50.5, cy + Math.sin(a) * 50.5, 2.2, 0, TAU); c.fill();
    }
    c.fillStyle = '#5a2f0a'; c.font = '900 46px Georgia, "Times New Roman", serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('Rp', cx, cy + 3);
  });

  // --- Far skyline helper textures: mid-ground lit towers ---
  const makeWindowTex = (seed, base, litA, litB, cols, rows) => makeTex(128, 256, (c, w, h) => {
    const r = mulberry32(seed);
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, base); g.addColorStop(1, '#0e0a16');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    const rh = h / rows, cw = w / cols;
    for (let iy = 0; iy < rows; iy++) {
      c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(0, (iy + 1) * rh - 3, w, 3);
      for (let ix = 0; ix < cols; ix++) {
        if (r() < 0.42) continue;
        c.globalAlpha = 0.45 + r() * 0.55;
        c.fillStyle = r() < 0.42 ? litB : litA;
        c.fillRect(ix * cw + cw * 0.22, iy * rh + 5, cw * 0.56, rh - 11);
      }
    }
    c.globalAlpha = 1;
  });
  const cityTexA = makeWindowTex(31, '#1d1632', '#ffb64e', '#ff7e2c', 6, 12);
  const cityTexB = makeWindowTex(57, '#171129', '#ffc060', '#4fd0d0', 6, 14);

  // --- Batik medallion (1024) ---
  const medTex = makeTex(1024, 1024, (c, w, h) => {
    const cx = 512, cy = 512, R = 500;
    c.clearRect(0, 0, w, h);
    const circ = (r, fill, stroke, lw) => {
      c.beginPath(); c.arc(cx, cy, r, 0, TAU);
      if (fill) { c.fillStyle = fill; c.fill(); }
      if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
    };
    circ(R, '#16101f');
    circ(R - 2, '#e8b243');
    c.fillStyle = '#16101f';
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * TAU;
      c.save(); c.translate(cx + Math.cos(a) * (R - 12), cy + Math.sin(a) * (R - 12)); c.rotate(a + Math.PI / 2);
      c.fillRect(-2.5, -4.5, 5, 9); c.restore();
    }
    circ(R - 26, null, '#16101f', 4);
    circ(R - 30, '#8f1a22');
    c.fillStyle = '#ffd76a';
    for (let i = 0; i < 48; i++) {
      const a = (i + 0.5) / 48 * TAU;
      c.beginPath(); c.arc(cx + Math.cos(a) * (R - 46), cy + Math.sin(a) * (R - 46), 5, 0, TAU); c.fill();
    }
    circ(R - 62, '#e8b243');
    circ(R - 68, '#1a1224');
    for (let i = 0; i < 32; i++) {
      const a = i / 32 * TAU, px = cx + Math.cos(a) * (R - 100), py = cy + Math.sin(a) * (R - 100);
      c.save(); c.translate(px, py); c.rotate(a + Math.PI / 2);
      c.strokeStyle = i % 2 ? '#ffcf5a' : '#d94a32'; c.lineWidth = 3.5;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        c.beginPath(); c.ellipse(sx * 9, sy * 11, 8, 14, sx * sy * 0.6, 0, TAU); c.stroke();
      }
      c.restore();
    }
    circ(R - 140, '#e8b243');
    circ(R - 146, '#5a1220');
    for (let i = 0; i < 40; i++) {
      const a0 = i / 40 * TAU, a1 = (i + 0.55) / 40 * TAU, am = (a0 + a1) / 2;
      c.beginPath();
      c.moveTo(cx + Math.cos(a0) * (R - 150), cy + Math.sin(a0) * (R - 150));
      c.lineTo(cx + Math.cos(am) * (R - 192), cy + Math.sin(am) * (R - 192));
      c.lineTo(cx + Math.cos(a1) * (R - 150), cy + Math.sin(a1) * (R - 150));
      c.closePath(); c.fillStyle = '#f2b84a'; c.fill();
    }
    circ(R - 196, '#e8b243');
    circ(R - 202, '#1d1329');
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU;
      c.save(); c.translate(cx, cy); c.rotate(a);
      const petal = (len, wid, fill) => {
        const y0 = -R + 214;
        c.beginPath(); c.moveTo(0, y0);
        c.bezierCurveTo(wid, y0 + 66, wid * 0.9, y0 + len * 0.72, 0, y0 + len);
        c.bezierCurveTo(-wid * 0.9, y0 + len * 0.72, -wid, y0 + 66, 0, y0);
        c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = '#e8b243'; c.lineWidth = 4; c.stroke();
      };
      petal(152, 48, i % 2 ? '#8f1a22' : '#27203c');
      petal(104, 30, i % 2 ? '#e8b243' : '#a32028');
      c.restore();
    }
    for (let i = 0; i < 24; i++) {
      const a = (i + 0.5) / 24 * TAU;
      c.strokeStyle = 'rgba(232,178,67,0.5)'; c.lineWidth = 3;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * (R - 210), cy + Math.sin(a) * (R - 210));
      c.lineTo(cx + Math.cos(a) * (R - 286), cy + Math.sin(a) * (R - 286));
      c.stroke();
    }
    circ(206, '#e8b243');
    circ(198, '#5c1119');
    const ig = c.createRadialGradient(cx, cy - 24, 12, cx, cy, 190);
    ig.addColorStop(0, '#b3201f'); ig.addColorStop(0.7, '#7a1218'); ig.addColorStop(1, '#3c0b12');
    circ(190, ig);
    circ(180, null, '#ffd76a', 5);
    circ(166, null, 'rgba(255,215,106,0.5)', 2.5);
    c.fillStyle = '#f2b84a';
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU;
      c.save(); c.translate(cx + Math.cos(a) * 146, cy + Math.sin(a) * 146); c.rotate(a);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(20, -6); c.lineTo(20, 6); c.closePath(); c.fill(); c.restore();
    }
    c.fillStyle = '#ffe08a'; c.font = '900 170px Georgia, "Times New Roman", serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.shadowColor = '#ff9a2a'; c.shadowBlur = 24;
    c.fillText('Rp', cx, cy + 8);
    c.shadowBlur = 0;
  });

  // --- Stone floor tiles ---
  const floorTex = makeTex(512, 512, (c, w, h) => {
    const r = mulberry32(909);
    c.fillStyle = '#221a30'; c.fillRect(0, 0, w, h);
    const n = 4, s = w / n;
    for (let iy = 0; iy < n; iy++) for (let ix = 0; ix < n; ix++) {
      const off = (iy % 2) * s * 0.5;
      const v = 0.74 + r() * 0.5;
      c.fillStyle = `rgb(${Math.floor(50 * v)},${Math.floor(39 * v)},${Math.floor(70 * v)})`;
      c.fillRect((ix * s + off) % w, iy * s, s, s);
      if (off) c.fillRect((ix * s + off) % w - w, iy * s, s, s);
    }
    c.strokeStyle = 'rgba(8,5,15,0.85)'; c.lineWidth = 6;
    for (let i = 0; i <= n; i++) { c.beginPath(); c.moveTo(0, i * s); c.lineTo(w, i * s); c.stroke(); }
    for (let iy = 0; iy < n; iy++) {
      const off = (iy % 2) * s * 0.5;
      for (let k = -1; k <= n; k++) { c.beginPath(); c.moveTo(k * s + off, iy * s); c.lineTo(k * s + off, (iy + 1) * s); c.stroke(); }
    }
    for (let i = 0; i < 170; i++) {
      c.fillStyle = `rgba(${r() < 0.5 ? '255,200,120' : '0,0,0'},${0.035 + r() * 0.06})`;
      c.fillRect(r() * w, r() * h, 2 + r() * 3, 2 + r() * 3);
    }
    c.fillStyle = 'rgba(232,178,67,0.32)';
    for (let iy = 0; iy < n; iy++) for (let ix = 0; ix < n; ix++) {
      c.fillRect(ix * s + 8, iy * s + 8, 11, 3); c.fillRect(ix * s + 8, iy * s + 8, 3, 11);
    }
  }, { repeat: [11, 7.5], anisotropy: 4 });

  // --- Balustrade pierced fretwork panel ---
  const railTex = makeTex(128, 64, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#2a2039';
    c.fillRect(0, 0, w, 10); c.fillRect(0, h - 10, w, 10);
    c.fillRect(0, 0, 9, h); c.fillRect(w - 9, 0, 9, h);
    c.fillStyle = '#cf9a36'; c.fillRect(10, 9, w - 20, 2.5); c.fillRect(10, h - 11.5, w - 20, 2.5);
    c.strokeStyle = '#2a2039'; c.lineWidth = 8;
    c.beginPath(); c.arc(w / 2, h / 2, 15, 0, TAU); c.stroke();
    c.strokeStyle = '#c08c30'; c.lineWidth = 2;
    c.beginPath(); c.arc(w / 2, h / 2, 15, 0, TAU); c.stroke();
    c.fillStyle = '#a31f26'; c.beginPath(); c.arc(w / 2, h / 2, 4.5, 0, TAU); c.fill();
    c.fillStyle = '#dba83e';
    for (const dx of [25, w - 25]) {
      c.beginPath(); c.moveTo(dx, 20); c.lineTo(dx + 5, 32); c.lineTo(dx, 44); c.lineTo(dx - 5, 32); c.closePath(); c.fill();
    }
  }, { repeat: [44, 1] });

  // --- Tower hanging banner ---
  const bannerTex = makeTex(128, 384, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#8f1a22';
    c.beginPath(); c.moveTo(4, 0); c.lineTo(w - 4, 0); c.lineTo(w - 4, h - 10); c.lineTo(w / 2, h - 44); c.lineTo(4, h - 10); c.closePath(); c.fill();
    c.strokeStyle = '#f2b84a'; c.lineWidth = 6; c.stroke();
    c.strokeStyle = 'rgba(255,215,106,0.6)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(15, 11); c.lineTo(w - 15, 11); c.lineTo(w - 15, h - 32); c.lineTo(w / 2, h - 66); c.lineTo(15, h - 32); c.closePath(); c.stroke();
    c.fillStyle = '#f2b84a'; c.beginPath(); c.arc(w / 2, 86, 34, 0, TAU); c.fill();
    c.strokeStyle = '#6a3c10'; c.lineWidth = 4; c.beginPath(); c.arc(w / 2, 86, 25, 0, TAU); c.stroke();
    c.fillStyle = '#5a2f0a'; c.font = '900 30px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('Rp', w / 2, 89);
    c.fillStyle = '#f2b84a';
    for (let y = 146; y < h - 96; y += 34) {
      c.beginPath(); c.moveTo(w / 2, y); c.lineTo(w / 2 + 14, y + 12); c.lineTo(w / 2, y + 24); c.lineTo(w / 2 - 14, y + 12); c.closePath(); c.fill();
    }
  });

  // --- Red-white pole pennant ---
  const flagTex = makeTex(128, 80, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#c62224'; c.fillRect(0, 0, w, h / 2);
    c.fillStyle = '#f6efe2'; c.fillRect(0, h / 2, w, h / 2);
    c.fillStyle = '#f2b84a'; c.fillRect(0, 0, w, 5); c.fillRect(0, h - 5, w, 5);
  });

  // --- Banknote ---
  const noteTex = makeTex(128, 64, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#46b673'); g.addColorStop(1, '#1f7a49');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#0d4d2c'; c.lineWidth = 5; c.strokeRect(2.5, 2.5, w - 5, h - 5);
    c.strokeStyle = '#ffe08a'; c.lineWidth = 1.5; c.strokeRect(7, 7, w - 14, h - 14);
    c.fillStyle = 'rgba(255,224,138,0.9)'; c.beginPath(); c.arc(26, 32, 13, 0, TAU); c.fill();
    c.fillStyle = '#1f7a49'; c.beginPath(); c.arc(26, 32, 8, 0, TAU); c.fill();
    c.fillStyle = '#ffe08a'; c.beginPath(); c.arc(26, 32, 4, 0, TAU); c.fill();
    c.fillStyle = '#fff3c4'; c.font = '900 30px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('Rp', 80, 30);
    c.font = '700 9px Arial'; c.fillStyle = 'rgba(255,243,196,0.85)';
    c.fillText('100', 106, 53); c.fillText('100', 16, 12);
  });

  // --- Brazier flame tongue (billboard plane) ---
  const flameTex = makeTex(128, 192, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const glow = c.createRadialGradient(64, 176, 4, 64, 168, 62);
    glow.addColorStop(0, 'rgba(255,170,70,0.75)'); glow.addColorStop(0.5, 'rgba(255,110,40,0.25)'); glow.addColorStop(1, 'rgba(255,80,20,0)');
    c.fillStyle = glow; c.fillRect(0, 90, w, 102);
    const tongue = (cx, baseY, bw, bh, a) => {
      const g = c.createLinearGradient(0, baseY, 0, baseY - bh);
      g.addColorStop(0, `rgba(255,246,206,${a})`);
      g.addColorStop(0.3, `rgba(255,192,82,${a})`);
      g.addColorStop(0.65, `rgba(255,112,36,${a * 0.85})`);
      g.addColorStop(1, 'rgba(220,50,20,0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(cx, baseY);
      c.bezierCurveTo(cx + bw, baseY - bh * 0.1, cx + bw * 0.9, baseY - bh * 0.55, cx, baseY - bh);
      c.bezierCurveTo(cx - bw * 0.9, baseY - bh * 0.55, cx - bw, baseY - bh * 0.1, cx, baseY);
      c.closePath(); c.fill();
    };
    tongue(64, 186, 31, 170, 0.95);
    tongue(66, 184, 16, 110, 0.9);
  });
  const flameMat = basicMat(0xffffff, { map: flameTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });

  // --- Soft smoke puff ---
  const smokeTex = makeTex(128, 128, (c, w, h) => {
    const r = mulberry32(88);
    c.clearRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      const x = 64 + (r() - 0.5) * 46, y = 64 + (r() - 0.5) * 34, rad = 26 + r() * 24;
      const g = c.createRadialGradient(x, y, 2, x, y, rad);
      g.addColorStop(0, 'rgba(255,255,255,0.4)'); g.addColorStop(0.55, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  });

  // --- Lightning bolt ---
  const boltTex = makeTex(256, 512, (c, w, h) => {
    const r = mulberry32(555);
    c.clearRect(0, 0, w, h);
    const pts = [[128, 6]];
    let x = 128, y = 6;
    while (y < 470) {
      y += 34 + r() * 40; x += (r() - 0.5) * 120; x = clamp(x, 40, 216);
      pts.push([x, y]);
    }
    const branch = (from, n) => {
      let bx = pts[from][0], by = pts[from][1];
      for (let i = 0; i < n; i++) { bx += (r() - 0.2) * 54; by += 26 + r() * 26; c.lineTo(bx, by); }
    };
    const draw = (col, lw, blur) => {
      c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
      c.shadowColor = col; c.shadowBlur = blur;
      c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
      c.stroke();
      for (const idx of [4, 7]) {
        if (idx >= pts.length) continue;
        c.beginPath(); c.moveTo(pts[idx][0], pts[idx][1]); branch(idx, 3); c.stroke();
      }
    };
    draw('rgba(255,150,60,0.85)', 16, 34);
    draw('rgba(190,215,255,0.95)', 8, 20);
    draw('rgba(255,255,255,1)', 3.5, 6);
  });

  // =========================================================================
  // SKY + SUN + RAYS
  // =========================================================================
  const sky = mkPlane(9000, 4200, basicMat(0xffffff, { map: skyTex, fog: false, depthWrite: false }), 200, 250, -1620);
  sky.renderOrder = -10;
  group.add(sky);

  // stars
  const addStars = (count, seed, size, opacity) => {
    const r = mulberry32(seed);
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = -1700 + r() * 3200;
      pos[i * 3 + 1] = 520 + r() * 620;
      pos[i * 3 + 2] = -1560 + r() * 14;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xffe8d6, size, sizeAttenuation: true, transparent: true, opacity, depthWrite: false, fog: false });
    const pts = new THREE.Points(geo, mat);
    group.add(pts);
    return mat;
  };
  const starMats = [addStars(120, 3, 2.8, 0.62), addStars(34, 4, 5.0, 0.9)];

  // sun halos + rays sit BEHIND the disc so the striped sun stays crisp
  const sunHalo1 = mkGlow(0xff521c, 1400, 0.42); sunHalo1.position.set(SUN.x, SUN.y, SUN.z - 18);
  const sunHalo2 = mkGlow(0xffa23c, 720, 0.55); sunHalo2.position.set(SUN.x, SUN.y, SUN.z - 12);
  group.add(sunHalo1, sunHalo2);

  const rayMatA = basicMat(0xffffff, { map: raysTex, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const raysA = mkPlane(1900, 1900, rayMatA, SUN.x, SUN.y, SUN.z - 8);
  raysA.renderOrder = -5;
  const rayMatB = basicMat(0xffffff, { map: raysTex, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const raysB = mkPlane(1120, 1120, rayMatB, SUN.x, SUN.y, SUN.z - 4);
  raysB.renderOrder = -4;
  group.add(raysA, raysB);

  const sunMat = basicMat(0xffffff, { map: sunTex, transparent: true, fog: false, depthWrite: false });
  const sunMesh = mkPlane(SUN.r * 2, SUN.r * 2, sunMat, SUN.x, SUN.y, SUN.z);
  sunMesh.renderOrder = -3;
  group.add(sunMesh);

  // low horizon haze band (only near the horizon, not over the sun face)
  const hazeMat = new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(0xff6a2a), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const haze = new THREE.Sprite(hazeMat);
  haze.position.set(30, 70, -1170); haze.scale.set(2600, 300, 1);
  group.add(haze);

  // =========================================================================
  // CLOUDS
  // =========================================================================
  const clouds = [];
  const CLOUD_DEFS = [
    [-860, 660, -1330, 1100, 240, 0, 5.5],
    [-380, 800, -1340, 860, 190, 1, 4.2],
    [200, 838, -1310, 920, 185, 2, 5.2],
    [720, 740, -1325, 880, 200, 0, 6.5],
    [1080, 590, -1260, 720, 180, 1, 4.8],
    [-40, 612, -1345, 700, 150, 2, 6.0],
    [190, 300, -1352, 560, 100, 1, 8.5],
    [-1190, 750, -1300, 800, 190, 0, 4.4],
    [470, 468, -1340, 450, 92, 2, 7.2],
  ];
  for (const [x, y, z, w, h, mi, sp] of CLOUD_DEFS) {
    const m = mkPlane(w, h, cloudMat[mi], x, y, z);
    m.renderOrder = -1;
    group.add(m);
    clouds.push({ mesh: m, x0: x, sp, ph: rnd() * 10 });
  }

  // =========================================================================
  // SKYLINE PLANES + MID-GROUND 3D CITY
  // =========================================================================
  const skyFar = mkPlane(4400, 550, basicMat(0xffffff, { map: skyFarTex, transparent: true, depthWrite: false, fog: false, opacity: 0.95 }), -250, -170 + 275, -1180);
  skyFar.renderOrder = 1;
  const skyNear = mkPlane(3600, 450, basicMat(0xffffff, { map: skyNearTex, transparent: true, depthWrite: false, fog: false }), -280, -160 + 225, -950);
  skyNear.renderOrder = 2;
  group.add(skyFar, skyNear);

  const cityA = basicMat(0xffffff, { map: cityTexA });
  const cityB = basicMat(0xffffff, { map: cityTexB });
  const cityDark = basicMat(0x1c1428);
  const cityDark2 = basicMat(0x2a1b34);
  const cityBaseY = -150;
  const addCityBlock = (x, z, w, d, top, mat, cap = true) => {
    const h = top - cityBaseY;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, cityBaseY + h / 2, z);
    group.add(m);
    if (cap) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(w * 0.66, 9, d * 0.66), cityDark);
      c.position.set(x, top + 4.5, z); group.add(c);
    }
    return m;
  };
  addCityBlock(250, -840, 86, 70, 212, cityA);
  addCityBlock(370, -800, 104, 80, 302, cityB);
  addCityBlock(470, -770, 80, 64, 214, cityA);
  addCityBlock(520, -900, 96, 80, 412, cityB);
  addCityBlock(160, -880, 62, 58, 152, cityA);
  addCityBlock(-330, -860, 90, 70, 190, cityB);     // mostly behind the UI shade, adds depth
  // antennas on the two hero skyline towers
  for (const [ax, az, ay, ah] of [[520, -900, 412, 46], [370, -800, 302, 34], [250, -840, 212, 26]]) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(3, ah, 3), cityDark);
    a.position.set(ax, ay + ah / 2, az); group.add(a);
  }
  // construction crane (x ~ 405, z -740)
  const crane = new THREE.Group(); crane.position.set(405, 0, -742); group.add(crane);
  const cm = (gw, gh, gd, px, py, pz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(gw, gh, gd), cityDark); m.position.set(px, py, pz); crane.add(m); return m; };
  cm(6, 350, 6, 0, 45, 0);                    // mast (-130 .. 220)
  cm(158, 5, 5, -56, 218, 0);                 // jib toward the tower
  cm(46, 5, 5, 33, 220, 0);                   // counter-jib
  cm(2, 78, 2, -112, 177, 0);                 // hoist cable
  cm(10, 9, 8, -112, 134, 0);                 // hook block
  cm(4, 26, 4, 0, 240, 0);                    // apex
  // cables
  const cab1 = cm(2, 96, 2, -52, 258, 0); cab1.rotation.z = 1.05;
  const cab2 = cm(2, 48, 2, 34, 248, 0); cab2.rotation.z = -1.1;

  // 3D Monas-style obelisk (peeks above the balustrade left of the tower)
  const monas = new THREE.Group(); monas.position.set(-151, 0, -980); group.add(monas);
  const monasMat = basicMat(0x3d2742);
  const monasHi = basicMat(0x523158);
  const mAdd = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; monas.add(m); return m; };
  mAdd(new THREE.BoxGeometry(76, 28, 76), monasMat, -136);
  mAdd(new THREE.BoxGeometry(50, 24, 50), monasHi, -110);
  mAdd(new THREE.BoxGeometry(34, 8, 34), monasMat, -94);
  const stem = mAdd(new THREE.CylinderGeometry(11, 18, 250, 4), monasHi, 35); stem.rotation.y = Math.PI / 4;
  mAdd(new THREE.BoxGeometry(32, 7, 32), monasMat, 163);
  const monasFlameMat = toonMat(0xffc24a, { emissive: 0xff9a20, emissiveIntensity: 1.3 });
  const flame1 = mAdd(new THREE.SphereGeometry(10.5, 10, 8), monasFlameMat, 176); flame1.scale.set(1, 1.35, 1);
  mAdd(new THREE.ConeGeometry(7.5, 16, 6), monasFlameMat, 191);
  const monasGlow = mkGlow(0xffb040, 90, 0.5); monasGlow.position.set(-151, 182, -966); group.add(monasGlow);

  // =========================================================================
  // PLATFORM FLOOR + MEDALLION
  // =========================================================================
  const floor = mkPlane(1950, 1330, basicMat(0xd8cce6, { map: floorTex }), -325, 0, 285, -Math.PI / 2);
  group.add(floor);

  // warm reflection sheen on the stones
  const sheenMat = basicMat(0xff5a22, { map: glowTexture(), transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false });
  const sheen = mkPlane(1700, 1000, sheenMat, -20, 0.55, 60, -Math.PI / 2);
  sheen.renderOrder = 1;
  group.add(sheen);

  const medMat = basicMat(0xdccdc2, { map: medTex, alphaTest: 0.5 });
  const medallion = mkPlane(370, 370, medMat, -140, 0.25, 420, -Math.PI / 2);
  group.add(medallion);
  const medRingMat = basicMat(0xff7a2a, { transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false });
  const medRing = new THREE.Mesh(new THREE.RingGeometry(150, 178, 64), medRingMat);
  medRing.rotation.x = -Math.PI / 2; medRing.position.set(-140, 0.45, 420);
  medRing.renderOrder = 3;
  group.add(medRing);

  // =========================================================================
  // BALUSTRADE (far edge + right edge, instanced posts)
  // =========================================================================
  const railMat = basicMat(0xffffff, { map: railTex, alphaTest: 0.5, side: THREE.DoubleSide });
  const railTopMat = toonMat(0x322845, { emissive: 0x14101f, emissiveIntensity: 0.5 });
  const railGold = toonMat(0xd9a43c, { emissive: 0x5a3608, emissiveIntensity: 0.55 });
  const railX0 = -1300, railX1 = 650, railZ = -368;
  const railLen = railX1 - railX0, railCx = (railX0 + railX1) / 2;
  const railTop = new THREE.Mesh(new THREE.BoxGeometry(railLen, 6, 11), railTopMat);
  railTop.position.set(railCx, 31, railZ); group.add(railTop);
  const railBase = new THREE.Mesh(new THREE.BoxGeometry(railLen, 8, 13), railTopMat);
  railBase.position.set(railCx, 4, railZ); group.add(railBase);
  const railPanel = mkPlane(railLen, 22, basicMat(0xffffff, { map: railTex, alphaTest: 0.5, side: THREE.DoubleSide }), railCx, 19, railZ);
  group.add(railPanel);
  // right side rail (runs toward camera along +x edge)
  const rSideLen = 1330, rSideCz = 297;
  const rTop = new THREE.Mesh(new THREE.BoxGeometry(11, 6, rSideLen), railTopMat);
  rTop.position.set(railX1, 31, rSideCz); group.add(rTop);
  const rBase = new THREE.Mesh(new THREE.BoxGeometry(13, 8, rSideLen), railTopMat);
  rBase.position.set(railX1, 4, rSideCz); group.add(rBase);
  // posts + finials (instanced)
  const postXs = [];
  for (let x = railX0; x <= railX1 + 1; x += 78) postXs.push([x, railZ]);
  for (let z = railZ + 84; z <= 900; z += 84) postXs.push([railX1, z]);
  const postGeo = new THREE.BoxGeometry(11, 48, 11);
  const postInst = new THREE.InstancedMesh(postGeo, railTopMat, postXs.length);
  const finGeo = new THREE.OctahedronGeometry(8, 0);
  const postFinInst = new THREE.InstancedMesh(finGeo, railGold, postXs.length);
  postXs.forEach(([px, pz], i) => {
    setInst(postInst, i, px, 24, pz, 1, 1, 1);
    setInst(postFinInst, i, px, 55, pz, 0.9, 1.2, 0.9, Math.PI / 4);
  });
  postInst.instanceMatrix.needsUpdate = true; postFinInst.instanceMatrix.needsUpdate = true;
  group.add(postInst, postFinInst);

  // =========================================================================
  // MENARA ANGGARAN
  // =========================================================================
  const tower = new THREE.Group(); tower.position.set(TX, 0, TZ); group.add(tower);
  const goldMat = toonMat(0xe2a232, { emissive: 0x4a2a06, emissiveIntensity: 0.45 });
  const goldDim = toonMat(0xb47e26, { emissive: 0x3a1e05, emissiveIntensity: 0.42 });
  const goldBright = toonMat(0xffd05a, { emissive: 0xff8a1a, emissiveIntensity: 0.85 });
  const stoneMat = toonMat(0x281e3c, { emissive: 0x100b20, emissiveIntensity: 0.5 });
  const crimsonMat = toonMat(0xa12028, { emissive: 0x420808, emissiveIntensity: 0.65 });
  const bodyMat = basicMat(0xffffff, { map: facadeTex, vertexColors: true });
  const overlayMat = basicMat(0xffffff, { map: winOverlayTex, vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });

  // stepped ziggurat base
  for (const [w, bh, y] of [[318, 18, 9], [274, 20, 28], [232, 20, 48]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, bh, w * 0.9), stoneMat);
    m.position.y = y; tower.add(m);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 6, 4, w * 0.9 + 6), goldDim);
    trim.position.y = y + bh / 2 - 2; tower.add(trim);
  }

  // stacked octagonal tiers
  const TIERS = [
    { R: 118, h: 112, cy: 114 },
    { R: 104, h: 96, cy: 218 },
    { R: 91, h: 86, cy: 309 },
    { R: 78, h: 76, cy: 390 },
    { R: 66, h: 66, cy: 461 },
  ];
  for (const t of TIERS) {
    const geo = new THREE.CylinderGeometry(t.R, t.R, t.h, 8, 1, true, -Math.PI / 8, TAU);
    shadeRadial(geo);
    const m = new THREE.Mesh(geo, bodyMat); m.position.y = t.cy; tower.add(m);
    const o = new THREE.Mesh(geo, overlayMat); o.position.y = t.cy; o.scale.set(1.008, 1, 1.008); o.renderOrder = 3; tower.add(o);
  }

  // dark sanctum (eye chamber)
  const sancGeo = shadeRadial(new THREE.CylinderGeometry(70, 70, 54, 8, 1, true, -Math.PI / 8, TAU), -0.42, 0.907, 0.62, 0.52, 0.45, 1.25);
  const sanctum = new THREE.Mesh(sancGeo, basicMat(0x30204a, { vertexColors: true }));
  sanctum.position.y = 521; tower.add(sanctum);

  // gold cornices + merlon teeth + corner fins (instanced)
  const cornDefs = [
    { R: 122, h: 10, y: 58 }, { R: 111, h: 10, y: 170 }, { R: 98, h: 9, y: 266 },
    { R: 87, h: 8, y: 352 }, { R: 75, h: 8, y: 428 }, { R: 75, h: 8, y: 494 },
  ];
  const cornInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, false, -Math.PI / 8, TAU), goldMat, cornDefs.length);
  cornDefs.forEach((c, i) => setInst(cornInst, i, 0, c.y, 0, c.R, c.h, c.R));
  cornInst.instanceMatrix.needsUpdate = true; tower.add(cornInst);

  const teethInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), goldDim, cornDefs.length * 16);
  let tIdx = 0;
  for (const c of cornDefs) for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU - Math.PI / 8;
    setInst(teethInst, tIdx++, Math.sin(a) * (c.R - 2), c.y + c.h / 2 + 4, Math.cos(a) * (c.R - 2), 7, 8, 6, a);
  }
  teethInst.instanceMatrix.needsUpdate = true; tower.add(teethInst);

  const finDefs = [...TIERS, { R: 70, h: 56, cy: 521 }];
  const finInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), goldMat, finDefs.length * 8);
  let fIdx = 0;
  for (const t of finDefs) for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU - Math.PI / 8;
    setInst(finInst, fIdx++, Math.sin(a) * t.R * 0.985, t.cy, Math.cos(a) * t.R * 0.985, 8, t.h + 2, 8, a);
  }
  finInst.instanceMatrix.needsUpdate = true; tower.add(finInst);

  // guardian pylons at the front corners of the base
  for (const ang of [-Math.PI / 4, Math.PI / 4]) {
    const px = Math.sin(ang) * 148, pz = Math.cos(ang) * 148;
    const col = new THREE.Mesh(new THREE.BoxGeometry(30, 150, 28), stoneMat);
    col.position.set(px, 75, pz); col.rotation.y = ang; tower.add(col);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(23, 18, 4), goldMat);
    cap.position.set(px, 159, pz); cap.rotation.y = ang + Math.PI / 4; tower.add(cap);
    const slit = new THREE.Mesh(new THREE.PlaneGeometry(7, 64), basicMat(0xffb03a));
    const sx = px + Math.sin(ang) * 14.8, sz = pz + Math.cos(ang) * 14.8;
    slit.position.set(sx, 86, sz); slit.rotation.y = ang; tower.add(slit);
    const gs = mkGlow(0xff9a3a, 90, 0.5); gs.position.set(sx + Math.sin(ang) * 4, 86, sz + Math.cos(ang) * 4); tower.add(gs);
  }

  // crown collar + drum
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(82, 90, 14, 8, 1, false, -Math.PI / 8, TAU), goldMat);
  collar.position.y = 552; tower.add(collar);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(66, 72, 10, 8, 1, false, -Math.PI / 8, TAU), stoneMat);
  drum.position.y = 562; tower.add(drum);
  const collarGemMat = basicMat(0xff5a2a);
  for (const gx of [-26, 0, 26]) {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(6.5, 0), collarGemMat);
    gem.position.set(gx, 552, 84 + (gx === 0 ? 2 : -3)); tower.add(gem);
  }

  // crown: coin-topped spikes (instanced)
  const SPIKE_ARC = [-70, -45, -22, 0, 22, 45, 70];
  const SPIKE_H = [32, 42, 52, 60, 52, 42, 32];
  const spikeGeo = new THREE.ConeGeometry(1, 1, 6); spikeGeo.translate(0, 0.5, 0);
  const spikeInst = new THREE.InstancedMesh(spikeGeo, goldMat, SPIKE_ARC.length);
  const coinGeo = new THREE.CylinderGeometry(1, 1, 1, 18); coinGeo.rotateX(Math.PI / 2);
  const coinInst = new THREE.InstancedMesh(coinGeo, goldMat, SPIKE_ARC.length);
  const coinFaceMat = basicMat(0xffffff, { map: coinTex, alphaTest: 0.5 });
  const faceInst = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20), coinFaceMat, SPIKE_ARC.length);
  SPIKE_ARC.forEach((deg, i) => {
    const a = deg * Math.PI / 180, hSp = SPIKE_H[i], rr = 54;
    const x = Math.sin(a) * rr, z = Math.cos(a) * rr;
    const cs = deg === 0 ? 1.14 : 0.93;
    const coinY = 562 + hSp + 6, coinZ = z + 1.5;
    setInst(spikeInst, i, x, 562, z, 10.5, hSp + 2, 10.5, a);
    setInst(coinInst, i, x, coinY, coinZ, 17.5 * cs, 17.5 * cs, 5.5);
    setInst(faceInst, i, x, coinY, coinZ + 3.0, 16.5 * cs, 16.5 * cs, 1);
  });
  spikeInst.instanceMatrix.needsUpdate = true; coinInst.instanceMatrix.needsUpdate = true; faceInst.instanceMatrix.needsUpdate = true;
  tower.add(spikeInst, coinInst, faceInst);
  const crownGlow = mkGlow(0xffa838, 320, 0.24); crownGlow.position.set(0, 598, 22); tower.add(crownGlow);

  // the Eye of Anggaran (central red-gold gem)
  const eye = new THREE.Group(); eye.position.set(0, 521, 0); tower.add(eye);
  const eyeRing = new THREE.Mesh(new THREE.TorusGeometry(25, 5.5, 8, 26), goldMat);
  eyeRing.position.set(0, 0, 68.5); eyeRing.scale.set(1.34, 0.92, 1); eye.add(eyeRing);
  const eyeBack = new THREE.Mesh(new THREE.CircleGeometry(29, 24), basicMat(0x1c0810));
  eyeBack.position.set(0, 0, 66.8); eyeBack.scale.set(1.22, 0.76, 1); eye.add(eyeBack);
  const eyeSocket = new THREE.Mesh(new THREE.TorusGeometry(30, 2.4, 6, 26), crimsonMat);
  eyeSocket.position.set(0, 0, 67.6); eyeSocket.scale.set(1.38, 0.94, 1); eye.add(eyeSocket);
  const gemOuter = new THREE.Mesh(new THREE.SphereGeometry(16.5, 14, 10), basicMat(0xff5a18));
  gemOuter.position.set(0, 0, 70); gemOuter.scale.set(1.12, 0.82, 0.5); eye.add(gemOuter);
  const gemInner = new THREE.Mesh(new THREE.SphereGeometry(10.4, 12, 8), basicMat(0xffd35c));
  gemInner.position.set(0, 0, 72.8); gemInner.scale.set(1.05, 0.86, 0.5); eye.add(gemInner);
  const slit = mkPlane(3.1, 20, basicMat(0x1a0506), 0, 0, 75.8);
  eye.add(slit);
  const eyeGlowRed = mkGlow(0xff4a1e, 150, 0.66); eyeGlowRed.position.set(0, 0, 84); eye.add(eyeGlowRed);
  const eyeGlowCore = mkGlow(0xffd070, 54, 0.88); eyeGlowCore.position.set(0, 0, 86); eye.add(eyeGlowCore);
  for (const sgn of [-1, 1]) {
    const sg = new THREE.Mesh(new THREE.SphereGeometry(7, 10, 8), basicMat(0xff4a20));
    sg.position.set(sgn * 48.5, 0, 48.5); eye.add(sg);
    const gg = mkGlow(0xff6a2a, 48, 0.62); gg.position.set(sgn * 51, 0, 51); eye.add(gg);
  }

  // pulsing corruption crack planes on the front faces of the lower tiers
  const crackMats = [];
  for (const [R, h, cy, pw, ph] of [[118, 112, 114, 86, 104], [104, 96, 218, 75, 88], [91, 86, 309, 65, 77]]) {
    const cm = basicMat(0xffffff, { map: crackTex, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    crackMats.push(cm);
    const p = mkPlane(pw, ph, cm, 0, cy, R * 0.9238 + 1.6);
    p.renderOrder = 4;
    tower.add(p);
  }
  const baseCrackGlow = mkGlow(0xffb040, 110, 0.3); baseCrackGlow.position.set(-16, 86, 122); tower.add(baseCrackGlow);

  // hanging crimson banners
  const bannerMat = basicMat(0xffffff, { map: bannerTex, alphaTest: 0.5, side: THREE.DoubleSide });
  const banners = [];
  for (const sgn of [-1, 1]) {
    const b = mkPlane(26, 112, bannerMat, sgn * 54, 296, 96, 0, -sgn * 0.34, 0);
    tower.add(b);
    banners.push({ mesh: b, ph: sgn });
  }

  // orbiting golden shards
  const shards = [];
  for (let i = 0; i < 5; i++) {
    const sh = new THREE.Mesh(new THREE.OctahedronGeometry(5 + rnd() * 5, 0), goldBright);
    tower.add(sh);
    shards.push({ mesh: sh, a: rnd() * TAU, rad: 122 + rnd() * 38, y: 330 + rnd() * 280, sp: 0.18 + rnd() * 0.22, ph: rnd() * TAU });
  }

  // =========================================================================
  // RIBBON BANNER POLES (far left + far right)
  // =========================================================================
  const poleMat = toonMat(0x3a2418, { emissive: 0x1a0d06, emissiveIntensity: 0.5 });
  const ribbonRed = toonMat(0xc92226, { emissive: 0x5a0c0c, emissiveIntensity: 0.6 });
  const ribbonWhite = toonMat(0xf2e8d8, { emissive: 0x6a5a4a, emissiveIntensity: 0.45 });
  const flags = [];
  const addPole = (x, z, h, rot, flagSide = 1) => {
    const p = new THREE.Group(); p.position.set(x, 0, z); p.rotation.y = rot; group.add(p);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.8, h, 8), poleMat);
    shaft.position.y = h / 2; p.add(shaft);
    const baseCap = new THREE.Mesh(new THREE.CylinderGeometry(12, 15, 12, 8), stoneMat);
    baseCap.position.y = 6; p.add(baseCap);
    const ring1 = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.5, 6, 8), goldMat);
    ring1.position.y = 14; p.add(ring1);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(6, 24, 6), goldMat);
    tip.position.y = h + 12; p.add(tip);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(6.5, 10, 8), goldBright);
    orb.position.y = h - 4; p.add(orb);
    // double helix ribbons (red + white) coiled around the shaft
    const turns = 3.25, rTop = 14, rBot = 19, y0 = 34, y1 = h - 34;
    const mkRibbon = (phase, mat) => {
      const pts = [];
      for (let i = 0; i <= 64; i++) {
        const t = i / 64, a = phase + t * turns * TAU, rr = rBot + (rTop - rBot) * t;
        pts.push(new THREE.Vector3(Math.cos(a) * rr, y0 + (y1 - y0) * t, Math.sin(a) * rr));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const g = new THREE.TubeGeometry(curve, 96, 3.1, 5, false);
      const m = new THREE.Mesh(g, mat); p.add(m);
    };
    mkRibbon(0, ribbonRed);
    mkRibbon(Math.PI, ribbonWhite);
    // pennant flag
    const flag = mkPlane(42, 26, basicMat(0xffffff, { map: flagTex, alphaTest: 0.5, side: THREE.DoubleSide }), 21 * flagSide, h - 32, 0);
    p.add(flag);
    flags.push({ mesh: flag, ph: rnd() * 6 });
    // warm rim glow near top
    const gl = mkGlow(0xffb050, 60, 0.3); gl.position.set(0, h - 4, 0); p.add(gl);
    return p;
  };
  addPole(-238, 40, 182, 0.2, 1);
  addPole(232, -40, 262, -0.25, -1);

  // =========================================================================
  // STONE BRAZIERS
  // =========================================================================
  const brazierStone = toonMat(0x3a2a46, { emissive: 0x2a1512, emissiveIntensity: 0.6 });
  const poolMat = basicMat(0xff7a2a, { map: glowTexture(), transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false });
  const brazierAnims = [];
  const addBrazier = (x, z, s) => {
    const b = new THREE.Group(); b.position.set(x, 0, z); b.scale.setScalar(s); group.add(b);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(17, 21, 10, 8), brazierStone); plinth.position.y = 5; b.add(plinth);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(9, 13, 30, 8), brazierStone); stem.position.y = 25; b.add(stem);
    const knot = new THREE.Mesh(new THREE.CylinderGeometry(14, 10, 7, 8), goldMat); knot.position.y = 42; b.add(knot);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(25, 13, 16, 8), brazierStone); bowl.position.y = 54; b.add(bowl);
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(27, 25, 5, 8), goldMat); lip.position.y = 64; b.add(lip);
    const coals = new THREE.Mesh(new THREE.CircleGeometry(23, 16), basicMat(0xff9a2a)); coals.rotation.x = -Math.PI / 2; coals.position.y = 66.8; b.add(coals);
    const flameOuter = mkGlow(0xff6a22, 54, 0.42); flameOuter.position.set(0, 96, 3); b.add(flameOuter);
    const flameCore = mkGlow(0xffe09a, 20, 0.3); flameCore.position.set(0, 88, 4); b.add(flameCore);
    const fireA = mkPlane(36, 76, flameMat, 0, 105, 6); fireA.renderOrder = 5; b.add(fireA);
    const fireB = mkPlane(22, 52, flameMat, 6, 97, 7); fireB.renderOrder = 5; b.add(fireB);
    const pool = mkPlane(170, 100, poolMat, 0, 0.65, 6, -Math.PI / 2);
    pool.renderOrder = 1; b.add(pool);
    const light = new THREE.PointLight(0xff9438, 22000, 620, 2); light.position.set(0, 92, 22); b.add(light);
    brazierAnims.push({ b, flameOuter, flameCore, fireA, fireB, light, ph: rnd() * TAU });
  };
  addBrazier(-217, 320, 1.06);  // foreground brazier left of the trio, on the medallion rim
  addBrazier(-74, 460, 0.96);   // foreground brazier at the right edge, in front of the banner pole

  // =========================================================================
  // BANKNOTES
  // =========================================================================
  const noteMat = basicMat(0xd6ead0, { map: noteTex, side: THREE.DoubleSide });
  const noteGeo = new THREE.PlaneGeometry(1, 1);
  const notes = [];
  const NOTE_DEFS = [
    [-226, 292, 120], [-172, 250, 20], [-118, 300, 230], [-52, 258, 80], [-8, 208, 280],
    [-228, 164, 10], [-96, 126, 300], [14, 226, 200], [-176, 222, -40], [-64, 114, 170],
    [-268, 236, 260], [-26, 172, 310], [-206, 258, 210], [-92, 286, 40], [-244, 128, 180], [26, 128, 100],
    [30, 220, 260], [55, 140, 200], [-20, 270, 150], [-60, 165, 450],
  ];
  for (let i = 0; i < NOTE_DEFS.length; i++) {
    const [bx, by, bz] = NOTE_DEFS[i];
    const sc = 1 + rnd() * 0.42;
    const m = new THREE.Mesh(noteGeo, noteMat);
    m.position.set(bx, by, bz);
    m.scale.set(19 * sc, 10 * sc, 1);
    group.add(m);
    notes.push({
      mesh: m, bx, by, bz, ph: rnd() * TAU,
      ax: 8 + rnd() * 10, ay: 8 + rnd() * 9, az: 5 + rnd() * 6,
      sx: 0.32 + rnd() * 0.3, sy: 0.4 + rnd() * 0.34, sz: 0.24 + rnd() * 0.2,
      rx: rnd() * TAU, ry: rnd() * TAU, rz: rnd() * TAU,
      rsx: (rnd() - 0.5) * 0.9, rsy: (rnd() - 0.5) * 1.1,
    });
  }

  // =========================================================================
  // SMOKE AT TOWER BASE
  // =========================================================================
  const smokeDarkMat = new THREE.SpriteMaterial({ map: smokeTex, color: new THREE.Color(0x2c1c36), transparent: true, opacity: 0.52, depthWrite: false, fog: false });
  const smokeWarmMat = new THREE.SpriteMaterial({ map: smokeTex, color: new THREE.Color(0x6a3228), transparent: true, opacity: 0.42, depthWrite: false, fog: false });
  const smokeGoldMat = new THREE.SpriteMaterial({ map: smokeTex, color: new THREE.Color(0xff8a30), transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const smokeDefs = [
    [-250, 34, -462, 300, 160, 0, 16, 0.13], [52, 40, -460, 290, 155, 0, 14, 0.16],
    [-160, 26, -440, 330, 170, 1, 18, 0.11], [-30, 58, -446, 270, 150, 0, 13, 0.18],
    [-312, 46, -486, 280, 155, 1, 15, 0.15], [118, 62, -478, 270, 150, 0, 17, 0.12],
    [-99, 16, -412, 250, 130, 2, 12, 0.21], [-205, 64, -456, 220, 130, 2, 14, 0.17],
    [0, 86, -462, 210, 125, 2, 16, 0.15], [-130, 82, -482, 320, 160, 1, 12, 0.1],
    [82, 30, -430, 240, 135, 1, 13, 0.19], [-345, 20, -440, 230, 130, 0, 15, 0.14],
  ];
  const smokeAnims = [];
  for (const [x, y, z, w, h, mi, amp, sp] of smokeDefs) {
    const mat = mi === 0 ? smokeDarkMat : mi === 1 ? smokeWarmMat : smokeGoldMat;
    const s = new THREE.Sprite(mat);
    s.position.set(x, y, z); s.scale.set(w, h, 1);
    group.add(s);
    smokeAnims.push({ s, x0: x, y0: y, w, h, amp, sp, ph: rnd() * TAU });
  }

  // =========================================================================
  // EMBERS (Points)
  // =========================================================================
  const makeEmbers = (count, seed, color, size, opacity, xr, zr, yr, vy) => {
    const r = mulberry32(seed);
    const pos = new Float32Array(count * 3);
    const data = [];
    for (let i = 0; i < count; i++) {
      data.push({
        x: xr[0] + r() * (xr[1] - xr[0]),
        z: zr[0] + r() * (zr[1] - zr[0]),
        y0: r() * (yr[1] - yr[0]),
        vy: vy[0] + r() * (vy[1] - vy[0]),
        amp: 8 + r() * 24, ph: r() * TAU, sw: 0.25 + r() * 0.5,
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      map: glowTexture(), color: new THREE.Color(color), size, sizeAttenuation: true,
      transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    group.add(pts);
    return { geo, pos, data, yr, count };
  };
  const embersGold = makeEmbers(84, 611, 0xffc25a, 8.5, 0.95, [-470, 120], [-180, 740], [0, 470], [9, 30]);
  const embersRed = makeEmbers(28, 612, 0xff5a30, 7, 0.85, [-430, 100], [-100, 640], [0, 380], [6, 20]);

  // =========================================================================
  // GROUND SHADOWS UNDER HERO SLOTS
  // =========================================================================
  const blobMat = basicMat(0x000000, { map: glowTexture(), transparent: true, opacity: 0.55, depthWrite: false });
  for (const k of ['lodaya', 'kenari', 'baruna']) {
    const s = HERO_SLOTS[k];
    const blob = mkPlane(k === 'lodaya' ? 102 : 90, k === 'lodaya' ? 44 : 38, blobMat, s.pos[0], 0.45, s.pos[2] + 2, -Math.PI / 2);
    blob.renderOrder = 2;
    group.add(blob);
  }

  // =========================================================================
  // LIGHTNING
  // =========================================================================
  const boltMatA = basicMat(0xffffff, { map: boltTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false });
  const boltMatB = boltMatA.clone();
  const boltA = mkPlane(130, 340, boltMatA, 150, 700, -1150); boltA.renderOrder = 8;
  const boltB = mkPlane(130, 340, boltMatB, 330, 690, -1150); boltB.renderOrder = 8;
  boltA.visible = false; boltB.visible = false;
  const flashGlowMat = new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(0xcfe0ff), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const flashGlow = new THREE.Sprite(flashGlowMat);
  flashGlow.position.set(150, 740, -1140); flashGlow.scale.set(760, 400, 1);
  group.add(boltA, boltB, flashGlow);
  const flashLight = new THREE.DirectionalLight(0xb8ccff, 0);
  flashLight.position.set(-200, 700, -400);
  group.add(flashLight);
  const FLASH_PERIOD = 11.0;
  const FLASHES = [
    { at: 1.3, dur: 0.42, bolt: 0 },
    { at: 5.35, dur: 0.4, bolt: 1 },
    { at: 8.55, dur: 0.36, bolt: 0 },
  ];

  // =========================================================================
  // LIGHTS
  // =========================================================================
  const hemi = new THREE.HemisphereLight(0x8fc0e8, 0x5a2026, 0.78);
  const keyLight = new THREE.DirectionalLight(0xffb35a, 1.95);   // warm key / sun-bounce on fronts
  keyLight.position.set(-40, 420, 640);
  const fillLight = new THREE.DirectionalLight(0x45c2d6, 0.92);  // cool teal fill from front-left
  fillLight.position.set(-720, 260, 520);
  const rimLight = new THREE.DirectionalLight(0xff7a2a, 1.35);   // orange-gold rim from the tower/sun behind
  rimLight.position.set(160, 480, -780);
  const crimsonKick = new THREE.DirectionalLight(0xff3a2a, 0.5); // crimson kicker from the medallion below
  crimsonKick.position.set(-90, -260, 440);
  const crimsonGlow = new THREE.PointLight(0xff2e2e, 30000, 760, 2);
  crimsonGlow.position.set(-110, 22, 400);
  group.add(hemi, keyLight, fillLight, rimLight, crimsonKick, crimsonGlow, keyLight.target, fillLight.target, rimLight.target, crimsonKick.target);

  scene.add(group);

  // =========================================================================
  // UPDATE
  // =========================================================================
  let fallbackT = 0;
  const wrap = (v, lo, hi) => { const sp = hi - lo; return ((v - lo) % sp + sp) % sp + lo; };
  const camBase = CAMERA.position.slice();
  const lookBase = CAMERA.lookAt.slice();
  const camera = { fov: CAMERA.fov, position: camBase.slice(), lookAt: lookBase.slice() };

  function update(dt, time) {
    let t;
    if (typeof time === 'number' && isFinite(time)) t = time;
    else { fallbackT += (typeof dt === 'number' && isFinite(dt) ? dt : 0); t = fallbackT; }

    // slow cinematic camera bob (mutates the returned camera arrays in place)
    camera.position[0] = camBase[0] + Math.sin(t * 0.21) * 4.5 + Math.sin(t * 0.53) * 1.2;
    camera.position[1] = camBase[1] + Math.sin(t * 0.29) * 2.0;
    camera.position[2] = camBase[2] + Math.cos(t * 0.17) * 3.5;
    camera.lookAt[0] = lookBase[0] + Math.sin(t * 0.16) * 3.5;
    camera.lookAt[1] = lookBase[1] + Math.sin(t * 0.24) * 2.0;
    camera.lookAt[2] = lookBase[2];

    // sun pulse + rays
    const sp = 1 + 0.012 * Math.sin(t * 1.15);
    sunMesh.scale.setScalar(sp);
    sunHalo1.material.opacity = 0.36 + 0.09 * Math.sin(t * 1.15 + 0.4);
    sunHalo2.material.opacity = 0.48 + 0.09 * Math.sin(t * 1.15 + 1.2);
    raysA.rotation.z = t * 0.022;
    raysB.rotation.z = -t * 0.035 + 0.4;
    rayMatA.opacity = 0.44 + 0.07 * Math.sin(t * 0.8);
    hazeMat.opacity = 0.2 + 0.04 * Math.sin(t * 0.7);

    // stars twinkle
    starMats[0].opacity = 0.55 + 0.12 * Math.sin(t * 1.3);
    starMats[1].opacity = 0.8 + 0.14 * Math.sin(t * 1.7 + 1);

    // tower glow
    overlayMat.opacity = clamp(0.52 + 0.16 * Math.sin(t * 1.9) + 0.07 * Math.sin(t * 5.3 + 1.1), 0.22, 0.82);
    const bPulse = 0.95 + 0.05 * Math.sin(t * 0.9 + 0.5);
    bodyMat.color.setRGB(bPulse, bPulse * 0.985, bPulse * 0.97);
    crackMats.forEach((m, i) => { m.opacity = 0.42 + 0.22 * Math.sin(t * 2.4 + i * 1.3); });
    baseCrackGlow.material.opacity = 0.19 + 0.08 * Math.sin(t * 2.4 + 0.4);
    const eyePulse = 1 + 0.1 * Math.sin(t * 2.8);
    eyeGlowRed.scale.set(150 * eyePulse, 150 * eyePulse, 1);
    eyeGlowRed.material.opacity = 0.56 + 0.14 * Math.sin(t * 2.8);
    eyeGlowCore.scale.set(54 * (1 + 0.14 * Math.sin(t * 4.1)), 54 * (1 + 0.14 * Math.sin(t * 4.1)), 1);
    gemInner.scale.set(1.05 + 0.08 * Math.sin(t * 2.8), 0.86 + 0.1 * Math.sin(t * 2.8), 0.5);
    crownGlow.material.opacity = 0.18 + 0.06 * Math.sin(t * 1.6 + 2);
    coinFaceMat.color.setScalar(0.86 + 0.12 * Math.sin(t * 2.1 + 0.6));
    monasGlow.material.opacity = 0.38 + 0.1 * Math.sin(t * 1.4 + 1);
    for (const b of banners) b.mesh.rotation.z = Math.sin(t * 0.9 + b.ph) * 0.035;
    for (const sh of shards) {
      const a = sh.a + t * sh.sp;
      sh.mesh.position.set(Math.cos(a) * sh.rad, sh.y + Math.sin(t * 0.7 + sh.ph) * 9, Math.sin(a) * sh.rad * 0.8 + 10);
      sh.mesh.rotation.y = t * 0.8 + sh.ph; sh.mesh.rotation.x = t * 0.5 + sh.ph;
    }

    // clouds
    for (const c of clouds) {
      c.mesh.position.x = wrap(c.x0 + t * c.sp + c.ph * 40, -2200, 2100);
    }

    // medallion heartbeat
    medRingMat.opacity = 0.18 + 0.12 * Math.sin(t * 1.8);
    sheenMat.opacity = 0.14 + 0.04 * Math.sin(t * 1.8 + 0.8);

    // banknotes
    for (const n of notes) {
      n.mesh.position.set(
        n.bx + Math.sin(t * n.sx + n.ph) * n.ax,
        n.by + Math.sin(t * n.sy + n.ph * 1.4) * n.ay,
        n.bz + Math.cos(t * n.sz + n.ph) * n.az
      );
      n.mesh.rotation.set(n.rx + t * n.rsx, n.ry + t * n.rsy, n.rz + Math.sin(t * 0.6 + n.ph) * 0.45);
    }

    // smoke
    for (const s of smokeAnims) {
      s.s.position.x = s.x0 + Math.sin(t * s.sp + s.ph) * s.amp;
      s.s.position.y = s.y0 + Math.sin(t * s.sp * 1.6 + s.ph * 1.7) * 9;
      const k = 1 + 0.055 * Math.sin(t * s.sp * 2.2 + s.ph);
      s.s.scale.set(s.w * k, s.h * (2 - k), 1);
    }

    // embers
    for (const f of [embersGold, embersRed]) {
      const span = f.yr[1] - f.yr[0];
      for (let i = 0; i < f.count; i++) {
        const d = f.data[i];
        const y = f.yr[0] + ((d.y0 + t * d.vy) % span);
        f.pos[i * 3] = d.x + Math.sin(t * d.sw + d.ph) * d.amp;
        f.pos[i * 3 + 1] = y;
        f.pos[i * 3 + 2] = d.z + Math.cos(t * d.sw * 0.8 + d.ph) * d.amp * 0.5;
      }
      f.geo.attributes.position.needsUpdate = true;
    }

    // flags + braziers
    for (const f of flags) f.mesh.rotation.y = Math.sin(t * 2.1 + f.ph) * 0.28;
    for (const b of brazierAnims) {
      const fl = 1 + 0.12 * Math.sin(t * 10.5 + b.ph) + 0.07 * Math.sin(t * 17.3 + b.ph * 2.2);
      b.flameOuter.scale.set(54 * fl, 70 * fl, 1);
      b.flameCore.scale.set(20 * fl, 28 * fl, 1);
      b.flameCore.material.opacity = 0.28 + 0.08 * Math.sin(t * 9.1 + b.ph);
      b.fireA.scale.set(1 + 0.07 * Math.sin(t * 12.7 + b.ph), 1 + 0.15 * Math.sin(t * 9.3 + b.ph) + 0.07 * Math.sin(t * 21.1 + b.ph * 3), 1);
      b.fireA.rotation.z = 0.07 * Math.sin(t * 7.7 + b.ph);
      b.fireB.scale.set(1 + 0.1 * Math.sin(t * 14.1 + b.ph * 2), 1 + 0.18 * Math.sin(t * 11.3 + b.ph * 1.6), 1);
      b.fireB.rotation.z = -0.28 + 0.2 * Math.sin(t * 8.9 + b.ph * 1.7);
      b.light.intensity = 22000 * (0.82 + 0.18 * fl);
    }

    // lightning accents
    const p = ((t % FLASH_PERIOD) + FLASH_PERIOD) % FLASH_PERIOD;
    let env = 0, which = -1;
    for (const f of FLASHES) {
      const k = (p - f.at) / f.dur;
      if (k >= 0 && k <= 1) {
        const g = (x, c, s) => Math.exp(-(((x - c) / s) ** 2));
        const e = Math.max(g(k, 0.12, 0.07), 0.72 * g(k, 0.42, 0.06), 0.5 * g(k, 0.7, 0.05));
        if (e > env) { env = e; which = f.bolt; }
      }
    }
    boltA.visible = which === 0 && env > 0.02; boltB.visible = which === 1 && env > 0.02;
    boltMatA.opacity = boltA.visible ? env : 0;
    boltMatB.opacity = boltB.visible ? env : 0;
    flashGlowMat.opacity = env * 0.4;
    flashGlow.position.x = which === 1 ? 330 : 150;
    flashLight.intensity = env * 1.5;
  }

  // =========================================================================
  // DISPOSE
  // =========================================================================
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    scene.remove(group);
    const geos = new Set(), mats = new Set();
    group.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) { if (Array.isArray(o.material)) o.material.forEach((m) => mats.add(m)); else mats.add(o.material); }
    });
    geos.forEach((g) => { try { g.dispose(); } catch (_) { /* noop */ } });
    mats.forEach((m) => { try { m.dispose(); } catch (_) { /* noop */ } });
    textures.forEach((t) => { try { t.dispose(); } catch (_) { /* noop */ } });
  }

  // initial pose
  update(0, 0);

  return {
    group,
    update,
    dispose,
    camera,
    fog: { ...FOG },
    background: BG,
    heroSlots: {
      lodaya: { pos: HERO_SLOTS.lodaya.pos.slice(), rotY: HERO_SLOTS.lodaya.rotY, scale: HERO_SLOTS.lodaya.scale },
      kenari: { pos: HERO_SLOTS.kenari.pos.slice(), rotY: HERO_SLOTS.kenari.rotY, scale: HERO_SLOTS.kenari.scale },
      baruna: { pos: HERO_SLOTS.baruna.pos.slice(), rotY: HERO_SLOTS.baruna.rotY, scale: HERO_SLOTS.baruna.scale },
    },
  };
}
