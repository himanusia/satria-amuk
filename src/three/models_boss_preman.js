// SATRIA AMUK 3D — Stage 1 boss: PREMAN PASAR (Juragan Golok Kawasan).
// Procedural Three.js character rig. Units = legacy data px, Y up, feet at y=0, forward = +Z.
// API: createPreman3D() -> { group, height: 132, update(e, time, dt), dispose() }
import {
  THREE, TAU, clamp, lerp, easeOutCubic, easeInOut, damp,
  toonMat, basicMat, addOutline, canvasTexture, glowTexture,
  blobShadow, disposeObject,
} from './kit.js';

// ---------------------------------------------------------------------------
// Textures (lazy — created inside createPreman3D, never at module top level)
// ---------------------------------------------------------------------------
function makeStripeTexture() {
  return canvasTexture(64, 256, (ctx) => {
    const bands = ['#e23b2e', '#f4ecdd', '#e23b2e', '#f4ecdd', '#e23b2e', '#f4ecdd', '#e23b2e', '#f4ecdd'];
    const bh = 256 / bands.length;
    bands.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(0, i * bh, 64, bh + 1);
      // subtle ink seam + a touch of cloth shading at band edges
      ctx.fillStyle = 'rgba(26,14,10,0.14)';
      ctx.fillRect(0, i * bh, 64, 2.5);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(0, i * bh + 2.5, 64, 3);
    });
    // side seam line
    ctx.fillStyle = 'rgba(26,14,10,0.16)';
    ctx.fillRect(30, 0, 2, 256);
  });
}

function makeBatikTexture() {
  return canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#24130e';
    ctx.fillRect(0, 0, 256, 256);
    // woven slub
    for (let i = 0; i < 256; i += 6) {
      ctx.fillStyle = i % 12 === 0 ? 'rgba(255,215,170,0.035)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(0, i, 256, 1);
    }
    // kawung / batik petals, tiled 4x4
    const cell = 64;
    for (let j = -1; j < 5; j++) {
      for (let i = -1; i < 5; i++) {
        const cx = i * cell + (j % 2 === 0 ? 16 : 48);
        const cy = j * cell + 32;
        for (let k = 0; k < 4; k++) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(k * Math.PI / 2 + Math.PI / 4);
          ctx.beginPath();
          ctx.ellipse(11, 0, 12, 6.4, 0, 0, TAU);
          ctx.fillStyle = k % 2 === 0 ? 'rgba(196,128,48,0.86)' : 'rgba(150,86,34,0.82)';
          ctx.fill();
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = 'rgba(246,185,59,0.55)';
          ctx.stroke();
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(cx, cy, 3.6, 0, TAU);
        ctx.fillStyle = '#f6b93b';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy, 7.5, 0, TAU);
        ctx.strokeStyle = 'rgba(246,185,59,0.42)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // small dot between motifs
        ctx.beginPath();
        ctx.arc(cx + 32, cy + 32, 2.2, 0, TAU);
        ctx.fillStyle = 'rgba(246,185,59,0.55)';
        ctx.fill();
      }
    }
    // frame slub
    ctx.fillStyle = 'rgba(10,5,3,0.18)';
    ctx.fillRect(0, 0, 256, 3);
    ctx.fillRect(0, 253, 256, 3);
  });
}

function makeTattooTexture(sleeve = true) {
  return canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#b9774a';
    ctx.fillRect(0, 0, 256, 256);
    // subtle skin weave
    for (let y = 0; y < 256; y += 5) {
      ctx.fillStyle = y % 10 === 0 ? 'rgba(255,210,170,0.05)' : 'rgba(70,30,10,0.045)';
      ctx.fillRect(0, y, 256, 1.5);
    }
    const ink = '#1a0e0a';
    ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const band = (cy, h, zig) => {
      // solid border lines
      ctx.lineWidth = 7;
      ctx.beginPath();
      for (let x = -8; x <= 264; x += 32) {
        const yy = cy + Math.sin((x / 256) * TAU * 4) * 5;
        if (x === -8) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
      // zigzag between
      ctx.lineWidth = 6;
      ctx.beginPath();
      let up = true;
      const amp = h * 0.26;
      for (let x = 0; x <= 256; x += 16) {
        const yy = cy + (up ? -amp : amp) + Math.sin((x / 256) * TAU * 2) * 2;
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
        up = !up;
      }
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let x = 0; x <= 256; x += 32) {
        const yy = cy + (x % 64 === 0 ? 1 : -1) * h * 0.52;
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    };
    const hooks = (cy) => {
      ctx.lineWidth = 6;
      for (let i = 0; i < 4; i++) {
        const cx = i * 64 + 24;
        ctx.beginPath();
        ctx.arc(cx, cy, 12, 0.2, Math.PI * 1.45);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + 24, cy, 8, Math.PI, Math.PI * 2.4);
        ctx.stroke();
      }
    };
    if (sleeve) {
      band(42, 34);
      hooks(98);
      band(154, 34);
      band(216, 26);
      hooks(26);
    } else {
      band(76, 40);
      hooks(140);
      band(206, 20);
    }
    // keep wrapped edges inked
    ctx.fillStyle = 'rgba(26,14,10,0.35)';
    ctx.fillRect(0, 0, 3, 256);
    ctx.fillRect(253, 0, 3, 256);
  });
}

function makeBladeTexture() {
  return canvasTexture(160, 420, (ctx, W, H) => {
    // base steel gradient: spine (left) darker -> cutting edge (right) bright
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0.0, '#6c7884');
    g.addColorStop(0.16, '#96a3af');
    g.addColorStop(0.48, '#b9c5d0');
    g.addColorStop(0.8, '#d8e1e9');
    g.addColorStop(0.94, '#eef4f9');
    g.addColorStop(1.0, '#a8b5c1');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // blade-space -> canvas mapping (shape bbox x:-13..21, y:8..102)
    const P = (x, y) => [((x + 13) / 34) * W, (1 - (y - 8) / 94) * H];
    // spine shadow strip
    ctx.strokeStyle = 'rgba(40,48,58,0.35)';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    [P(-6, 16), P(-10, 44), P(-9, 62), P(-5, 80), P(1, 92)].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    // bright cutting edge highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.72)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    [P(6, 15), P(10.5, 27), P(14.5, 44), P(16.6, 58), P(17.4, 74), P(16, 88), P(11.7, 99)].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    ctx.strokeStyle = 'rgba(70,82,94,0.38)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W * 0.69, H * 0.03);
    ctx.bezierCurveTo(W * 0.76, H * 0.24, W * 0.8, H * 0.42, W * 0.79, H * 0.56);
    ctx.bezierCurveTo(W * 0.78, H * 0.7, W * 0.73, H * 0.85, W * 0.66, H * 0.97);
    ctx.stroke();
    // hamon-like light wave
    ctx.strokeStyle = 'rgba(255,255,255,0.32)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 30; i++) {
      const yy = 26 + i * 12.2;
      const xx = W * (0.58 + 0.06 * Math.sin(i * 0.9));
      if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    }
    ctx.stroke();
    // scratches
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 9; i++) {
      const sx = 28 + i * 12, sy = 66 + (i * 53) % 290;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 12, sy + 20); ctx.stroke();
    }
    // dark pitting near spine
    ctx.fillStyle = 'rgba(40,48,58,0.28)';
    for (let i = 0; i < 10; i++) {
      ctx.beginPath();
      ctx.arc(24 + (i * 37) % 34, 70 + (i * 71) % 300, 1.5 + (i % 3), 0, TAU);
      ctx.fill();
    }
    // gold rivets at base
    [[-2.6, 15.5], [1.8, 15.5]].forEach(([gx, gy]) => {
      const [x, y] = P(gx, gy);
      ctx.beginPath(); ctx.arc(x, y, 6, 0, TAU);
      ctx.fillStyle = '#b9791d'; ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#2b1a0c'; ctx.stroke();
      ctx.beginPath(); ctx.arc(x - 1.5, y - 1.8, 2, 0, TAU); ctx.fillStyle = '#ffe6a0'; ctx.fill();
    });
    // "Rp" engraving, slightly tilted with the blade
    ctx.save();
    ctx.translate(W * 0.50, H * 0.53);
    ctx.rotate(-0.10);
    ctx.font = '900 62px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(244,250,255,0.55)';
    ctx.strokeText('Rp', 1.8, 2.2);
    ctx.fillStyle = 'rgba(36,44,54,0.88)';
    ctx.fillText('Rp', 0, 0);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(20,26,34,0.65)';
    ctx.strokeText('Rp', 0, 0);
    // engraved flourish under Rp
    ctx.strokeStyle = 'rgba(36,44,54,0.72)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-34, 36); ctx.quadraticCurveTo(0, 46, 34, 36);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-24, -39); ctx.quadraticCurveTo(0, -32, 24, -39);
    ctx.stroke();
    ctx.restore();
    // border/edge darkening so the extruded bevel blends
    const eg = ctx.createLinearGradient(0, 0, 0, H);
    eg.addColorStop(0, 'rgba(30,38,48,0.2)');
    eg.addColorStop(0.18, 'rgba(30,38,48,0)');
    eg.addColorStop(0.86, 'rgba(30,38,48,0)');
    eg.addColorStop(1, 'rgba(30,38,48,0.24)');
    ctx.fillStyle = eg;
    ctx.fillRect(0, 0, W, H);
  });
}

function makeMedallionTexture() {
  return canvasTexture(256, 256, (ctx, W, H) => {
    const cx = W / 2, cy = H / 2;
    const bg = ctx.createRadialGradient(cx - 24, cy - 30, 8, cx, cy, 126);
    bg.addColorStop(0, '#5a2c14');
    bg.addColorStop(0.6, '#33170b');
    bg.addColorStop(1, '#1b0b06');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.lineWidth = 12; ctx.strokeStyle = '#f6b93b';
    ctx.beginPath(); ctx.arc(cx, cy, 114, 0, TAU); ctx.stroke();
    ctx.lineWidth = 4; ctx.strokeStyle = '#ffe39a';
    ctx.beginPath(); ctx.arc(cx, cy, 103, 0, TAU); ctx.stroke();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(246,185,59,0.65)';
    ctx.beginPath(); ctx.arc(cx, cy, 98, 0, TAU); ctx.stroke();
    // studs around rim
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 108, cy + Math.sin(a) * 108, 4, 0, TAU);
      ctx.fillStyle = '#ffe6a0'; ctx.fill();
    }
    ctx.font = '900 124px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 14; ctx.strokeStyle = '#1a0e0a';
    ctx.strokeText('Rp', cx, cy + 6);
    const tg = ctx.createLinearGradient(0, cy - 60, 0, cy + 60);
    tg.addColorStop(0, '#fff0b0');
    tg.addColorStop(0.5, '#ffd15c');
    tg.addColorStop(1, '#d98a1c');
    ctx.fillStyle = tg;
    ctx.fillText('Rp', cx, cy + 6);
    // tiny shine
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(cx - 34, cy - 38, 18, 7, -0.5, 0, TAU); ctx.fill();
  });
}

function makeTeethTexture() {
  return canvasTexture(128, 48, (ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fffaf0';
    ctx.strokeStyle = '#1a0e0a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(3, 5, W - 6, H - 10, 10);
    ctx.fill(); ctx.stroke();
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(26,14,10,0.85)';
    [0.25, 0.5, 0.75].forEach((u) => {
      ctx.beginPath(); ctx.moveTo(W * u, 7); ctx.lineTo(W * u, H - 7); ctx.stroke();
    });
    ctx.fillStyle = 'rgba(180,150,110,0.35)';
    ctx.fillRect(8, H - 12, W - 16, 5);
  });
}

function makePuffTexture() {
  return canvasTexture(96, 96, (ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    const blobs = [[48, 50, 30], [31, 43, 20], [64, 41, 21], [40, 62, 21], [62, 62, 18], [49, 34, 17]];
    blobs.forEach(([x, y, r]) => {
      const g = ctx.createRadialGradient(x, y, r * 0.12, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.68)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    });
  });
}

function makeStarTexture() {
  return canvasTexture(96, 96, (ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 38 : 17;
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffd15c';
    ctx.strokeStyle = '#1a0e0a';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 21 : 9;
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#fff3b0'; ctx.fill();
  });
}

function makeTrailTexture() {
  return canvasTexture(256, 64, (ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    // bright gold-white crescent: fades in from the tail, hard bright leading edge
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0.0, 'rgba(255,214,130,0)');
    g.addColorStop(0.16, 'rgba(255,206,116,0.34)');
    g.addColorStop(0.5, 'rgba(255,232,170,0.78)');
    g.addColorStop(0.84, 'rgba(255,250,236,0.98)');
    g.addColorStop(0.97, 'rgba(255,255,255,1)');
    g.addColorStop(1.0, 'rgba(255,255,255,0.35)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // fade the inner/outer rims so it reads as a tapered comet, not a flat ribbon
    const rim = ctx.createLinearGradient(0, 0, 0, H);
    rim.addColorStop(0.0, 'rgba(0,0,0,0)');
    rim.addColorStop(0.16, 'rgba(0,0,0,0.42)');
    rim.addColorStop(0.36, 'rgba(0,0,0,0.95)');
    rim.addColorStop(0.5, 'rgba(0,0,0,1)');
    rim.addColorStop(0.64, 'rgba(0,0,0,0.95)');
    rim.addColorStop(0.84, 'rgba(0,0,0,0.42)');
    rim.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = rim; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
    // gold fringe along the rims
    const gold = ctx.createLinearGradient(0, 0, 0, H);
    gold.addColorStop(0.0, 'rgba(246,160,40,0.8)');
    gold.addColorStop(0.2, 'rgba(246,170,55,0.55)');
    gold.addColorStop(0.42, 'rgba(246,185,59,0)');
    gold.addColorStop(0.58, 'rgba(246,185,59,0)');
    gold.addColorStop(0.8, 'rgba(246,170,55,0.55)');
    gold.addColorStop(1.0, 'rgba(246,160,40,0.8)');
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = gold; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
    // hot core streak
    const core = ctx.createLinearGradient(W * 0.25, 0, W, 0);
    core.addColorStop(0, 'rgba(255,255,255,0)');
    core.addColorStop(0.55, 'rgba(255,255,255,0.55)');
    core.addColorStop(1, 'rgba(255,255,255,0.98)');
    ctx.fillStyle = core;
    ctx.fillRect(W * 0.25, H * 0.43, W * 0.75, H * 0.14);
  });
}

// ---------------------------------------------------------------------------
// Pose vector — flat Float32Array of all animated scalar parameters
// ---------------------------------------------------------------------------
const IDX = {
  PX: 0, PY: 1, PZ: 2, TRX: 3, TRY: 4, TRZ: 5, HRX: 6, HRY: 7, HRZ: 8,
  HGX: 9, HGY: 10, HGZ: 11, EGX: 12, EGY: 13, EGZ: 14,
  BDX: 15, BDY: 16, BDZ: 17, BDR: 18,
  HFX: 19, HFY: 20, HFZ: 21, EFX: 22, EFY: 23, EFZ: 24,
  LRX: 25, LRY: 26, LRZ: 27, RRX: 28, RRY: 29, RRZ: 30,
  SPIN: 31, SLIDEZ: 32, SLIDEX: 33, MOUTH: 34, CHAINX: 35, CHAINZ: 36, BB: 37,
};
const { PX, PY, PZ, TRX, TRY, TRZ, HRX, HRY, HRZ, HGX, HGY, HGZ, EGX, EGY, EGZ,
  BDX, BDY, BDZ, BDR, HFX, HFY, HFZ, EFX, EFY, EFZ, LRX, LRY, LRZ, RRX, RRY, RRZ,
  SPIN, SLIDEZ, SLIDEX, MOUTH, CHAINX, CHAINZ, BB } = IDX;
const POSE_KEYS = Object.keys(IDX);
const NPOSE = POSE_KEYS.length;

const BASE_VALS = {
  PX: 0, PY: 0, PZ: 0, TRX: 0.03, TRY: 0, TRZ: 0,
  HRX: -0.05, HRY: -0.10, HRZ: 0,
  HGX: 26, HGY: 45, HGZ: 27, EGX: 1.0, EGY: -0.25, EGZ: -0.45,
  BDX: 0.36, BDY: 0.83, BDZ: -0.42, BDR: -0.12,
  HFX: -42, HFY: 21.5, HFZ: 16, EFX: -1.0, EFY: -0.25, EFZ: -0.25,
  LRX: -0.06, LRY: -0.18, LRZ: -0.12, RRX: 0.07, RRY: 0.18, RRZ: 0.12,
  SPIN: 0, SLIDEZ: 0, SLIDEX: 0, MOUTH: 0.06, CHAINX: 0, CHAINZ: 0, BB: 0,
};

function makePose(over) {
  const a = new Float32Array(NPOSE);
  for (let i = 0; i < NPOSE; i++) a[i] = BASE_VALS[POSE_KEYS[i]];
  if (over) for (const k in over) { if (Object.prototype.hasOwnProperty.call(over, k) && IDX[k] !== undefined) a[IDX[k]] = over[k]; }
  return a;
}
function copyPose(dst, src) { dst.set(src); return dst; }
function lerpPose(dst, a, b, t) {
  for (let i = 0; i < NPOSE; i++) dst[i] = a[i] + (b[i] - a[i]) * t;
  return dst;
}
function smoothstep(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
function sampleKeys(dst, keys, p) {
  const n = keys.length;
  if (p <= keys[0].p) return copyPose(dst, keys[0].pose);
  if (p >= keys[n - 1].p) return copyPose(dst, keys[n - 1].pose);
  for (let i = 0; i < n - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (p >= a.p && p <= b.p) {
      const u = smoothstep((p - a.p) / (b.p - a.p));
      return lerpPose(dst, a.pose, b.pose, u);
    }
  }
  return copyPose(dst, keys[n - 1].pose);
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------
export function createPreman3D() {
  const group = new THREE.Group();
  group.name = 'preman3D';

  // ---- custom textures (tracked for dispose) ----
  const stripeTex = makeStripeTexture();
  const batikTex = makeBatikTexture();
  const batikFlapTex = batikTex.clone(); batikFlapTex.wrapS = batikFlapTex.wrapT = THREE.RepeatWrapping; batikFlapTex.repeat.set(1.15, 2.1); batikFlapTex.needsUpdate = true;
  const kiltTex = batikTex.clone(); kiltTex.wrapS = kiltTex.wrapT = THREE.RepeatWrapping; kiltTex.needsUpdate = true;
  const sleeveTex = makeTattooTexture(true);
  const bandTex = makeTattooTexture(false);
  const bladeTex = makeBladeTexture();
  const medallionTex = makeMedallionTexture();
  const teethTex = makeTeethTexture();
  const puffTex = makePuffTexture();
  const starTex = makeStarTexture();
  const trailTex = makeTrailTexture();
  const ownedTextures = [stripeTex, batikTex, batikFlapTex, kiltTex, sleeveTex, bandTex, bladeTex, medallionTex, teethTex, puffTex, starTex, trailTex];

  // ---- materials ----
  const skinMat = toonMat(0xb9774a, { emissive: 0xff3a12, emissiveIntensity: 0 });
  const earMat = toonMat(0xa4653d);
  const stripeMat = toonMat(0xffffff, { map: stripeTex, emissive: 0xff2200, emissiveIntensity: 0 });
  const redMat = toonMat(0xe23b2e, { emissive: 0x8a1408, emissiveIntensity: 0.12 });
  const ribbonMat = toonMat(0xe23b2e, { emissive: 0x7a1208, emissiveIntensity: 0.2, side: THREE.DoubleSide });
  const blackMat = toonMat(0x1c1512);
  const capMat = toonMat(0x1f1815);
  const browMat = toonMat(0x1a120f);
  const mustacheMat = toonMat(0x1c1512);
  const goldMat = toonMat(0xf6b93b, { emissive: 0xffb000, emissiveIntensity: 0.06 });
  const goldDarkMat = toonMat(0x8a5a1e);
  const steelMat = toonMat(0xffffff, { map: bladeTex, emissive: 0xff3a12, emissiveIntensity: 0 });
  const vestMat = toonMat(0x2a1713, { side: THREE.DoubleSide });
  const lapelMat = toonMat(0x6e2b1d);
  const kiltMat = toonMat(0xffffff, { map: kiltTex, side: THREE.DoubleSide });
  const batikFlapMat = toonMat(0xffffff, { map: batikFlapTex, side: THREE.DoubleSide });
  const pantMat = toonMat(0x2c211d);
  const cuffMat = toonMat(0xcbb894);
  const strapMat = toonMat(0x4a2a1a);
  const soleMat = toonMat(0x36231a);
  const sleeveMat = toonMat(0xffffff, { map: sleeveTex });
  const bandMat = toonMat(0xffffff, { map: bandTex });
  const eyeMat = toonMat(0xfff8e8, { emissive: 0xff5a1e, emissiveIntensity: 0 });
  const pupilMat = basicMat(0x1a0e0a);
  const inkFlat = basicMat(0x1a0e0a, { side: THREE.DoubleSide });
  const teethMat = basicMat(0xffffff, { map: teethTex, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide });
  const tongueMat = toonMat(0xa3261e);
  const medalFaceMat = basicMat(0xffffff, { map: medallionTex, transparent: false, fog: false });
  const wrinkleInk = basicMat(0x1a0e0a);

  // ---- shared geometries ----
  const sphereG = new THREE.SphereGeometry(1, 22, 16);
  const sphereLo = new THREE.SphereGeometry(1, 10, 8);
  const sphereFoam = new THREE.SphereGeometry(1, 14, 10);
  const capGeo = new THREE.CylinderGeometry(12.3, 14.6, 10.5, 18);
  const capBandGeo = new THREE.CylinderGeometry(14.95, 15.05, 2.8, 20);
  const browGeo = new THREE.CapsuleGeometry(1.75, 5.8, 4, 8);
  const pantsGeo = new THREE.CylinderGeometry(11.2, 9.2, 30, 12);
  const cuffGeo = new THREE.CylinderGeometry(11.6, 11.0, 6.5, 12);
  const strapGeo = new THREE.BoxGeometry(14.8, 2.8, 3.6);
  const upperArmGeo = new THREE.CapsuleGeometry(8.4, 9.5, 6, 12);
  const foreArmGeo = new THREE.CapsuleGeometry(8.0, 10, 6, 12);
  const braceletGeo = new THREE.TorusGeometry(8.1, 1.7, 6, 16);
  const wristWrapGeo = new THREE.CylinderGeometry(8.5, 8.8, 5.4, 12);
  const ribbonGeo = new THREE.PlaneGeometry(3.9, 34);
  ribbonGeo.translate(0, -17, 0);
  const sashRibbonGeo = new THREE.PlaneGeometry(3.6, 21);
  sashRibbonGeo.translate(0, -10.5, 0);

  // ---- blob shadow ----
  const shadow = blobShadow(60, 26, 0.4);
  group.add(shadow);

  const spinRoot = new THREE.Group();
  spinRoot.name = 'spinRoot';
  group.add(spinRoot);

  // helper: add mesh
  function addMesh(parent, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, outlineScale = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    if (outlineScale) addOutline(m, outlineScale);
    parent.add(m);
    return m;
  }

  // ============================ LEGS =======================================
  const legL = new THREE.Group(); legL.position.set(-15.5, 45, 2.2); spinRoot.add(legL);
  const legR = new THREE.Group(); legR.position.set(15.5, 45, 2.2); spinRoot.add(legR);
  function buildLeg(root) {
    addMesh(root, pantsGeo, pantMat, 0, -15, 0, 1, 1, 1, 1.065);
    addMesh(root, cuffGeo, cuffMat, 0, -28.6, 0, 1, 1, 1, 1.075);
    addMesh(root, sphereG, skinMat, 0, -37.3, 5.0, 6.7, 5.6, 8.8, 1.065);
    addMesh(root, sphereG, soleMat, 0, -42.4, 4.8, 8.6, 2.6, 12.0, 1.06);
    const s1 = addMesh(root, strapGeo, strapMat, 0, -36.2, 8.9, 1, 1, 1, 0); s1.rotation.x = 0.2;
  }
  buildLeg(legL);
  buildLeg(legR);

  // ============================ TORSO ======================================
  const torso = new THREE.Group();
  torso.name = 'torso';
  torso.position.set(0, 42, 0);
  spinRoot.add(torso);

  // belly & chest — striped tank top
  const belly = addMesh(torso, sphereG, stripeMat, 0, 22, 10, 35, 29, 30, 1.024);
  const chest = addMesh(torso, sphereG, stripeMat, 0, 45, 2.5, 29, 17, 22, 1.032);

  // open dark vest shell (sphere with a wide front wedge removed so the belly never clips it)
  const vestGeo = new THREE.SphereGeometry(1, 28, 16, Math.PI / 2 + 0.84, TAU - 1.68, 0.1, Math.PI - 0.2);
  const vest = addMesh(torso, vestGeo, vestMat, 0, 26, 6, 38, 36, 33, 1.028);
  // lapel trim (sits proud along the vest opening)
  const lapelGeo = new THREE.BoxGeometry(4.4, 31, 3.4);
  const lapelL = addMesh(torso, lapelGeo, lapelMat, -26.0, 25.5, 28.6, 1, 1, 1, 0);
  lapelL.rotation.set(0.0, 0.62, -0.10);
  const lapelR = addMesh(torso, lapelGeo, lapelMat, 26.0, 25.5, 28.6, 1, 1, 1, 0);
  lapelR.rotation.set(0.0, -0.62, 0.10);

  // batik waist cloth (wrap + pointed front flap)
  const kiltWrapGeo = new THREE.CylinderGeometry(33.8, 36.8, 17, 22, 1, true);
  {
    // scale the cylinder's UVs so the kawung motifs stay roughly square on the wrap
    const kuv = kiltWrapGeo.attributes.uv;
    for (let i = 0; i < kuv.count; i++) kuv.setXY(i, kuv.getX(i) * 3.6, kuv.getY(i) * 0.34 + 0.2);
  }
  addMesh(torso, kiltWrapGeo, kiltMat, 0, -4.5, 3.5, 1, 1, 1, 0);
  const flapShape = new THREE.Shape();
  flapShape.moveTo(-8.6, 0);
  flapShape.lineTo(8.6, 0);
  flapShape.quadraticCurveTo(10.4, -12, 9.6, -18);
  flapShape.lineTo(0, -27);
  flapShape.lineTo(-9.6, -18);
  flapShape.quadraticCurveTo(-10.4, -12, -8.6, 0);
  const flapGeo = new THREE.ShapeGeometry(flapShape, 8);
  {
    const pos = flapGeo.attributes.position, uv = flapGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, clamp((pos.getX(i) + 10.5) / 21, 0, 1), clamp((pos.getY(i) + 27.5) / 28, 0, 1));
    }
    flapGeo.computeVertexNormals();
  }
  const flap = addMesh(torso, flapGeo, batikFlapMat, 0, -3.5, 39.3, 1.06, 1.03, 1);
  flap.rotation.x = -0.11;
  const flapInk = new THREE.Mesh(flapGeo, basicMat(0x1a0e0a, { side: THREE.DoubleSide }));
  flapInk.scale.set(1.075, 1.045, 1);
  flapInk.position.set(0, 0, -0.8);
  flapInk.userData.isOutline = true;
  flapInk.renderOrder = -1;
  flap.add(flapInk);
  // gold hem stud at flap tip
  addMesh(flap, sphereLo, goldMat, 0, -26.6, 0.45, 2.2, 2.2, 1.2, 0);

  // ============================ CHAIN + MEDALLION ==========================
  const chainGroup = new THREE.Group();
  chainGroup.position.set(0, 52, 12);
  torso.add(chainGroup);
  const chainPts = [
    [-19, 0, 1], [-24.5, -8, 8.5], [-20, -18, 20], [-10.5, -24, 26.5],
    [0, -26.5, 28.6],
    [10.5, -24, 26.5], [20, -18, 20], [24.5, -8, 8.5], [19, 0, 1],
  ];
  const chainCurve = new THREE.CatmullRomCurve3(chainPts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', 0.5);
  const chainGeo = new THREE.TubeGeometry(chainCurve, 40, 2.25, 7, false);
  addMesh(chainGroup, chainGeo, goldMat, 0, 0, 0, 1, 1, 1, 1.04);
  const medalBodyGeo = new THREE.CylinderGeometry(10, 10, 2.6, 22);
  const medalBody = addMesh(chainGroup, medalBodyGeo, goldMat, 0, -26.6, 28.9, 1, 1, 1, 1.085);
  medalBody.rotation.x = Math.PI / 2;
  const medalFace = new THREE.Mesh(new THREE.CircleGeometry(8.35, 26), medalFaceMat);
  medalFace.position.set(0, -26.6, 30.25);
  chainGroup.add(medalFace);

  // ============================ HEAD =======================================
  const headPivot = new THREE.Group();
  headPivot.name = 'headPivot';
  headPivot.position.set(0, 60, 5.5);
  torso.add(headPivot);

  const head = addMesh(headPivot, sphereG, skinMat, 0, 10, 6, 16.5, 14.2, 14.5, 1.05);
  const jowlL = addMesh(headPivot, sphereG, skinMat, -8.2, 5.0, 12.2, 8.2, 6.8, 7.2, 1.06);
  const jowlR = addMesh(headPivot, sphereG, skinMat, 8.2, 5.0, 12.2, 8.2, 6.8, 7.2, 1.06);
  const nose = addMesh(headPivot, sphereG, skinMat, 0, 10.4, 20.8, 4.7, 4.1, 4.9, 1.085);
  const earL = addMesh(headPivot, sphereG, earMat, -16.9, 10.2, 6.2, 3.9, 5.7, 3.4, 1.1);
  const earR = addMesh(headPivot, sphereG, earMat, 16.9, 10.2, 6.2, 3.9, 5.7, 3.4, 1.1);

  // eyes — slightly sunk under heavy brows
  const eyeL = addMesh(headPivot, sphereG, eyeMat, -5.9, 14.3, 18.5, 3.55, 3.05, 2.3, 1.11);
  const eyeR = addMesh(headPivot, sphereG, eyeMat, 5.9, 14.3, 18.5, 3.55, 3.05, 2.3, 1.11);
  const pupilL = addMesh(headPivot, sphereLo, pupilMat, -5.3, 13.95, 20.55, 1.5, 1.85, 1.05, 0);
  const pupilR = addMesh(headPivot, sphereLo, pupilMat, 5.3, 13.95, 20.55, 1.5, 1.85, 1.05, 0);
  // thick angry brows
  const browL = addMesh(headPivot, browGeo, browMat, -6.3, 18.75, 19.75, 1.0, 1.0, 1.0, 1.12);
  browL.rotation.z = Math.PI / 2 - 0.33;
  browL.rotation.x = -0.08;
  const browR = addMesh(headPivot, browGeo, browMat, 6.3, 18.75, 19.75, 1.0, 1.0, 1.0, 1.12);
  browR.rotation.z = Math.PI / 2 + 0.33;
  browR.rotation.x = -0.08;

  // handlebar mustache (two mirrored tubes, geometry centered so nothing shifts)
  function makeMustacheGeometry(mirror) {
    const s = mirror ? -1 : 1;
    const pts = [
      [0.7, 7.4, 21.9], [4.2, 8.2, 22.7], [8.7, 8.0, 21.9],
      [12.8, 9.0, 20.1], [14.9, 11.5, 18.4], [14.4, 13.5, 17.7],
    ].map((p) => new THREE.Vector3(p[0] * s, p[1], p[2]));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
    const g = new THREE.TubeGeometry(curve, 22, 2.15, 8, false);
    g.computeBoundingBox();
    const c = g.boundingBox.getCenter(new THREE.Vector3());
    g.translate(-c.x, -c.y, -c.z);
    return { geo: g, center: c };
  }
  const musL = makeMustacheGeometry(false);
  const musR = makeMustacheGeometry(true);
  const mustacheL = addMesh(headPivot, musL.geo, mustacheMat, musL.center.x, musL.center.y, musL.center.z);
  const mustacheR = addMesh(headPivot, musR.geo, mustacheMat, musR.center.x, musR.center.y, musR.center.z);

  // mouth (smug grin default, opens into roar)
  const mouthGrp = new THREE.Group();
  mouthGrp.position.set(0, 5.2, 20.25);
  headPivot.add(mouthGrp);
  const darkMouth = addMesh(mouthGrp, sphereLo, inkFlat, 0, 0, 0.4, 6.2, 1.95, 1.4);
  const teeth = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 2.75), teethMat);
  teeth.position.set(0, 0.15, 1.84);
  mouthGrp.add(teeth);
  const tongue = addMesh(mouthGrp, sphereLo, tongueMat, 0, -1.2, 1.2, 3.3, 1.4, 1.0);
  tongue.visible = false;

  // black peci cap with gold band + gold/red badge
  const cap = addMesh(headPivot, capGeo, capMat, 0, 24.65, 4.8, 1, 1, 1, 1.048);
  cap.rotation.x = -0.025;
  const capBand = addMesh(headPivot, capBandGeo, goldMat, 0, 20.2, 4.8, 1, 1, 1, 0);
  capBand.rotation.x = -0.025;
  const capBadge = addMesh(headPivot, sphereLo, goldMat, 0, 23.25, 19.2, 3.3, 3.9, 1.35, 0);
  const capGem = addMesh(headPivot, sphereLo, redMat, 0, 23.25, 20.35, 1.4, 1.65, 0.8, 0);

  // eye glow sprites (enrage)
  const eyeGlowMatL = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff5a1e, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false });
  const eyeGlowMatR = eyeGlowMatL.clone();
  const eyeGlowL = new THREE.Sprite(eyeGlowMatL); eyeGlowL.position.set(-5.9, 14.2, 23.0); eyeGlowL.scale.set(13, 13, 1); eyeGlowL.renderOrder = 6; headPivot.add(eyeGlowL);
  const eyeGlowR = new THREE.Sprite(eyeGlowMatR); eyeGlowR.position.set(5.9, 14.2, 23.0); eyeGlowR.scale.set(13, 13, 1); eyeGlowR.renderOrder = 6; headPivot.add(eyeGlowR);

  // ============================ ARMS =======================================
  const L1 = 22, L2 = 22;
  function buildArm(side, sleeveMaterial) {
    const root = new THREE.Group();
    root.position.set(side * 36, 52, 3);
    torso.add(root);
    addMesh(root, sphereG, skinMat, side * 2.2, 0.5, 0, 14.2, 12.7, 13.6, 1.055);
    addMesh(root, upperArmGeo, sleeveMaterial, 0, -10.2, 0, 1, 1, 1, 1.075);
    const elbow = new THREE.Group();
    elbow.position.set(0, -22, 0);
    root.add(elbow);
    addMesh(elbow, foreArmGeo, skinMat, 0, -10, 0, 1, 1, 1, 1.08);
    const hand = new THREE.Group();
    hand.position.set(0, -22, 0);
    elbow.add(hand);
    const handMesh = addMesh(hand, sphereLo, skinMat, 0, -2.0, 0.9, 9.4, 8.7, 9.5, 1.07);
    return { side, root, elbow, hand, handMesh };
  }
  const armG = buildArm(1, sleeveMat);
  const armF = buildArm(-1, bandMat);
  // fist arm: gold bracelet, red wrist sash + trailing ribbons
  const bracelet = addMesh(armF.elbow, braceletGeo, goldMat, 0, -19.4, 0, 1, 1, 1, 0);
  bracelet.rotation.x = Math.PI / 2;
  const wristWrap = addMesh(armF.elbow, wristWrapGeo, redMat, 0, -12.4, 0, 1, 1, 1, 1.07);
  const sashPivot = new THREE.Group();
  sashPivot.position.set(-6.8, -13.5, 2.2);
  armF.elbow.add(sashPivot);
  const sashRibA = addMesh(sashPivot, sashRibbonGeo, ribbonMat, 0, 0, 0);
  sashRibA.rotation.set(0.08, 0.3, 0.18);
  const sashRibB = addMesh(sashPivot, sashRibbonGeo, ribbonMat, -0.8, 0, 0.6);
  sashRibB.rotation.set(-0.05, -0.2, -0.1);
  sashRibB.scale.set(0.85, 0.85, 1);

  // ============================ GOLOK ======================================
  const weapon = new THREE.Group();
  weapon.name = 'golok';
  weapon.position.set(0, -2.0, 0.9);
  weapon.scale.setScalar(0.92);
  armG.hand.add(weapon);

  // curved blade shape (x = cutting-edge side, y = blade length)
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-5.2, 9);
  bladeShape.lineTo(4.8, 9);
  bladeShape.bezierCurveTo(11, 20, 15, 36, 17, 52);
  bladeShape.bezierCurveTo(20, 68, 20, 86, 11.8, 101);
  bladeShape.bezierCurveTo(4, 95, -4, 83, -8, 69);
  bladeShape.bezierCurveTo(-12, 55, -11.5, 34, -5.2, 9);
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 2.6, bevelEnabled: true, bevelThickness: 0.45, bevelSize: 0.55, bevelSegments: 1, steps: 1, curveSegments: 10,
  });
  bladeGeo.translate(0, 0, -1.3);
  {
    const pos = bladeGeo.attributes.position, uv = bladeGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, clamp((pos.getX(i) + 13) / 34, 0, 1), clamp((pos.getY(i) - 8) / 94, 0, 1));
    }
    uv.needsUpdate = true;
  }
  const blade = addMesh(weapon, bladeGeo, steelMat, 0, 0, 0, 1, 1, 1, 1.032);
  // guard, handle, pommel
  const guardGeo = new THREE.CylinderGeometry(3.9, 3.9, 17, 12);
  const guard = addMesh(weapon, guardGeo, goldMat, 0, 10.3, 0, 1, 1, 1, 1.1);
  guard.rotation.z = Math.PI / 2;
  const handleGeo = new THREE.CylinderGeometry(3.1, 3.5, 18, 12);
  addMesh(weapon, handleGeo, goldMat, 0, 0.8, 0, 1, 1, 1, 1.09);
  const gripGeo = new THREE.TorusGeometry(3.55, 0.95, 6, 12);
  const gripA = addMesh(weapon, gripGeo, goldDarkMat, 0, -2.8, 0, 1, 1, 1, 0); gripA.rotation.x = Math.PI / 2;
  const pommel = addMesh(weapon, sphereLo, goldMat, 0, -10.5, 0, 4.9, 4.3, 4.9, 1.1);
  // red ribbon tassel at pommel — lives in group space so it always hangs with gravity
  // (its anchor is re-derived from the pommel every frame in update()).
  const ribA = addMesh(group, ribbonGeo, ribbonMat, 22, 72, 38);
  const ribB = addMesh(group, ribbonGeo, ribbonMat, 25, 73, 37);
  ribB.scale.set(0.85, 0.86, 1);

  // ============================ FX (group space) ===========================
  const fxRoot = new THREE.Group(); fxRoot.name = 'premanFx'; group.add(fxRoot);

  function makeArcStrip(inner, outer, span, segs) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const s = i / segs;
      const phi = -span * (1 - s);
      const sx = Math.sin(phi), cz = Math.cos(phi);
      pos.push(sx * inner, 0, cz * inner, sx * outer, 0, cz * outer);
      uv.push(s, 0, s, 1);
    }
    for (let i = 0; i < segs; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  const slashArcGeo = makeArcStrip(56, 108, TAU * 0.66, 30);
  const sweepArcGeo = makeArcStrip(54, 110, TAU * 0.95, 46);
  const ringGeo = new THREE.RingGeometry(0.9, 1.0, 56);
  ringGeo.rotateX(-Math.PI / 2);
  const trailMat = basicMat(0xffe2a6, { map: trailTex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const trailMat2 = trailMat.clone();
  const slashArc = new THREE.Mesh(slashArcGeo, trailMat);
  slashArc.position.set(0, 68, 5); slashArc.visible = false; slashArc.renderOrder = 4; fxRoot.add(slashArc);
  const sweepArc = new THREE.Mesh(sweepArcGeo, trailMat2);
  sweepArc.position.set(0, 66, 3); sweepArc.visible = false; sweepArc.renderOrder = 4; fxRoot.add(sweepArc);

  // ringFx is shared by: windup telegraph, slam shockwave, roar shockwave, cast circle
  const ringFxMat = basicMat(0xffd27a, { transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const ringFx = new THREE.Mesh(ringGeo, ringFxMat);
  ringFx.position.set(0, 2.6, 4); ringFx.visible = false; ringFx.renderOrder = 3; fxRoot.add(ringFx);

  const rageRingMat = basicMat(0xff4a1e, { transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const rageRing = new THREE.Mesh(ringGeo, rageRingMat);
  rageRing.position.set(0, 2.2, 4); rageRing.visible = false; rageRing.renderOrder = 2; fxRoot.add(rageRing);

  // dust puffs (shared transparent toon material, individually scaled)
  const dustMat = toonMat(0xfff4e4, { transparent: true, opacity: 0, depthWrite: false, emissive: 0xfff0dd, emissiveIntensity: 0.5 });
  const dustPuffs = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(sphereFoam, dustMat);
    m.visible = false; m.frustumCulled = false;
    fxRoot.add(m); dustPuffs.push(m);
  }
  // soft cloud sprites layered behind the solid puffs for comic-book smoke silhouettes
  const cloudSprites = [];
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.SpriteMaterial({ map: puffTex, color: 0xfff0dc, transparent: true, opacity: 0, depthWrite: false, depthTest: true, fog: false });
    const s = new THREE.Sprite(mat);
    s.scale.set(40, 26, 1); s.visible = false; s.renderOrder = 2;
    fxRoot.add(s);
    cloudSprites.push({ sprite: s, mat });
  }

  // aura glows behind the body (depth-tested so they halo the silhouette)
  const auraBackMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff3a16, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false });
  const auraBack = new THREE.Sprite(auraBackMat); auraBack.position.set(0, 76, -32); auraBack.scale.set(205, 175, 1); auraBack.renderOrder = 0; group.add(auraBack);
  const auraGoldMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffb23a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false });
  const auraGold = new THREE.Sprite(auraGoldMat); auraGold.position.set(0, 104, -18); auraGold.scale.set(138, 138, 1); auraGold.renderOrder = 0; group.add(auraGold);

  // steam / idle smoke wisps
  const wispDefs = [
    { x: -27, y: 98, z: 0 }, { x: 27, y: 96, z: 2 }, { x: 0, y: 130, z: 4 },
    { x: -35, y: 64, z: 8 }, { x: 35, y: 68, z: 10 }, { x: 2, y: 112, z: -14 },
  ];
  const wisps = wispDefs.map((d, i) => {
    const mat = new THREE.SpriteMaterial({ map: puffTex, color: 0x4a3a32, transparent: true, opacity: 0, depthWrite: false, depthTest: true, fog: false });
    const s = new THREE.Sprite(mat);
    s.position.set(d.x, d.y, d.z);
    s.renderOrder = 2;
    group.add(s);
    return { sprite: s, mat, def: d, phase: (i * 0.173) % 1, outer: i >= 3 };
  });

  // dazed stars
  const starSprites = [];
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.SpriteMaterial({ map: starTex, transparent: true, opacity: 0, depthWrite: false, depthTest: false, fog: false });
    const s = new THREE.Sprite(mat);
    s.scale.set(14, 14, 1);
    s.visible = false; s.renderOrder = 7;
    group.add(s);
    starSprites.push({ sprite: s, mat });
  }

  // ============================ POSE LIBRARY ===============================
  const basePose = makePose();

  const windupPose = makePose({
    PY: -7, PX: 2, PZ: -3, TRX: -0.14, TRY: 0.42, TRZ: 0.03,
    HRX: -0.13, HRY: -0.33, HRZ: 0.04,
    HGX: 26, HGY: 79, HGZ: 5, EGX: 0.8, EGY: 0.15, EGZ: -0.5,
    BDX: 0.52, BDY: 0.74, BDZ: -0.43, BDR: 0.04,
    HFX: -30, HFY: 44, HFZ: 27, EFX: -1.0, EFY: -0.2, EFZ: -0.35,
    LRX: -0.2, LRY: -0.24, LRZ: -0.22, RRX: 0.18, RRY: 0.24, RRZ: 0.24,
    MOUTH: 0.28, CHAINX: -0.03, CHAINZ: -0.1, BB: 0.2,
  });

  const swipeKeys = [
    { p: 0.0, pose: makePose({ PY: -5, PX: 2, TRX: -0.1, TRY: 0.42, HRX: -0.09, HRY: -0.32, HGX: 26, HGY: 77, HGZ: 5, EGX: 0.8, EGY: 0.15, EGZ: -0.5, BDX: 0.52, BDY: 0.74, BDZ: -0.43, HFX: -30, HFY: 44, HFZ: 26, EFX: -1, EFY: -0.2, EFZ: -0.35, LRX: -0.18, LRY: -0.22, LRZ: -0.2, RRX: 0.16, RRY: 0.22, RRZ: 0.22, MOUTH: 0.25 }) },
    { p: 0.22, pose: makePose({ PY: -5, PX: 4, PZ: -2, TRX: -0.06, TRY: 0.78, TRZ: -0.08, HRX: -0.02, HRY: -0.55, HRZ: 0.04, HGX: 56, HGY: 56, HGZ: 8, EGX: 0.3, EGY: 0.1, EGZ: -1.0, BDX: 0.86, BDY: 0.28, BDZ: -0.42, BDR: 0.1, HFX: -30, HFY: 46, HFZ: 28, EFX: -1, EFY: -0.15, EFZ: -0.3, LRX: -0.16, LRY: -0.26, LRZ: -0.26, RRX: 0.2, RRY: 0.26, RRZ: 0.28, MOUTH: 0.45, CHAINZ: -0.15, BB: 0.2 }) },
    { p: 0.4, pose: makePose({ PY: -4, PX: 1, PZ: 3, TRX: 0.08, TRY: 0.15, TRZ: -0.04, HRX: -0.03, HRY: -0.12, HGX: 38, HGY: 48, HGZ: 24, EGX: 0.6, EGY: -0.1, EGZ: -0.5, BDX: 0.72, BDY: 0.08, BDZ: 0.69, BDR: 0.15, HFX: -40, HFY: 36, HFZ: 10, EFX: -1, EFY: -0.2, EFZ: -0.3, LRX: -0.24, LRY: -0.2, LRZ: -0.22, RRX: 0.22, RRY: 0.2, RRZ: 0.24, MOUTH: 0.55, CHAINZ: 0.1, BB: 0.5 }) },
    { p: 0.5, pose: makePose({ PY: -4, PX: 0, PZ: 6, TRX: 0.15, TRY: -0.5, TRZ: -0.08, HRX: -0.02, HRY: 0.32, HRZ: -0.04, HGX: 12, HGY: 44, HGZ: 36, EGX: 0.6, EGY: -0.2, EGZ: -0.4, BDX: -0.76, BDY: 0.02, BDZ: 0.64, BDR: 0.1, HFX: -42, HFY: 27, HFZ: -3, EFX: -1, EFY: -0.2, EFZ: -0.3, LRX: -0.28, LRY: -0.16, LRZ: -0.24, RRX: 0.24, RRY: 0.16, RRZ: 0.26, MOUTH: 0.55, CHAINZ: 0.16, BB: 0.6 }) },
    { p: 0.68, pose: makePose({ PY: -4, PX: -2, PZ: 6, TRX: 0.16, TRY: -0.72, TRZ: -0.05, HRX: -0.03, HRY: 0.42, HRZ: -0.02, HGX: -22, HGY: 38, HGZ: 23, EGX: 0.6, EGY: -0.2, EGZ: -0.4, BDX: -0.86, BDY: -0.03, BDZ: -0.28, BDR: 0.05, HFX: -38, HFY: 25, HFZ: 2, EFX: -1, EFY: -0.2, EFZ: -0.3, LRX: -0.24, LRY: -0.18, LRZ: -0.22, RRX: 0.22, RRY: 0.18, RRZ: 0.24, MOUTH: 0.4, CHAINZ: 0.08, BB: 0.3 }) },
    { p: 0.85, pose: makePose({ PY: -2, PX: -1, PZ: 3, TRX: 0.09, TRY: -0.3, HGX: 2, HGY: 42, HGZ: 28, EGX: 0.8, EGY: -0.2, EGZ: -0.4, BDX: -0.35, BDY: 0.35, BDZ: 0.04, HFX: -36, HFY: 23, HFZ: 9, LRX: -0.14, LRY: -0.18, LRZ: -0.16, RRX: 0.14, RRY: 0.18, RRZ: 0.16, MOUTH: 0.2 }) },
    { p: 1.0, pose: basePose },
  ];

  const slamRaise = makePose({
    PY: -4, PZ: -3, PX: 0, TRX: -0.18, TRY: 0.06, TRZ: 0.0, HRX: -0.15, HRY: -0.02,
    HGX: 14, HGY: 82, HGZ: 4, EGX: 0.9, EGY: 0.15, EGZ: -0.35,
    BDX: 0.22, BDY: 0.82, BDZ: -0.48, BDR: 0.0,
    HFX: 2, HFY: 78, HFZ: 10, EFX: -0.9, EFY: 0.15, EFZ: -0.35,
    LRX: -0.12, LRY: -0.18, LRZ: -0.18, RRX: 0.12, RRY: 0.18, RRZ: 0.18,
    MOUTH: 0.45, BB: 0.3,
  });
  const slamImpact = makePose({
    PY: -11, PZ: 2, TRX: 0.36, TRY: 0.10, TRZ: 0.02, PX: 0, HRX: -0.10, HRY: 0.06,
    HGX: 34, HGY: 24, HGZ: 4, EGX: 1.0, EGY: 0.0, EGZ: -0.5,
    BDX: 0.70, BDY: -0.338, BDZ: 0.629, BDR: 0.28,
    HFX: -28, HFY: 34, HFZ: 26, EFX: -1.0, EFY: -0.1, EFZ: -0.3,
    LRX: -0.24, LRY: -0.24, LRZ: -0.34, RRX: 0.22, RRY: 0.24, RRZ: 0.34,
    MOUTH: 0.82, CHAINX: -0.12, CHAINZ: 0.0, BB: -0.3,
  });
  const slamHold = makePose({
    PY: -10.4, PZ: 2, TRX: 0.33, TRY: 0.10, TRZ: 0.02, PX: 0, HRX: -0.08, HRY: 0.06,
    HGX: 34, HGY: 25, HGZ: 4.5, EGX: 1.0, EGY: 0.0, EGZ: -0.5,
    BDX: 0.70, BDY: -0.31, BDZ: 0.64, BDR: 0.28,
    HFX: -28, HFY: 35, HFZ: 26, EFX: -1.0, EFY: -0.1, EFZ: -0.3,
    LRX: -0.23, LRY: -0.24, LRZ: -0.33, RRX: 0.21, RRY: 0.24, RRZ: 0.33,
    MOUTH: 0.72, CHAINX: -0.10, CHAINZ: 0.0, BB: 0.2,
  });
  const slamRecover = makePose({
    PY: -5, PZ: 1, TRX: 0.16, TRY: 0.08, TRZ: 0.0, PX: 0, HRX: -0.07, HRY: -0.02,
    HGX: 32, HGY: 34, HGZ: 12, EGX: 1.0, EGY: -0.1, EGZ: -0.45,
    BDX: 0.56, BDY: 0.14, BDZ: 0.82, BDR: 0.12,
    HFX: -30, HFY: 24, HFZ: 18, EFX: -1, EFY: -0.2, EFZ: -0.3,
    LRX: -0.14, LRY: -0.2, LRZ: -0.2, RRX: 0.14, RRY: 0.2, RRZ: 0.2,
    MOUTH: 0.3, CHAINX: -0.05, BB: 0.1,
  });
  const slamKeys = [
    { p: 0.0, pose: windupPose },
    { p: 0.26, pose: slamRaise },
    { p: 0.47, pose: slamImpact },
    { p: 0.62, pose: slamHold },
    { p: 0.84, pose: slamRecover },
    { p: 1.0, pose: basePose },
  ];

  const chargePose = makePose({
    PY: -5, PZ: 1, TRX: 0.44, TRY: 0.42, TRZ: 0.0, HRX: -0.28, HRY: -0.36, HRZ: 0.02,
    HGX: 42, HGY: 22, HGZ: -20, EGX: 1.0, EGY: -0.15, EGZ: -0.5,
    BDX: 0.56, BDY: 0.02, BDZ: -0.83, BDR: 0.2,
    HFX: -16, HFY: 46, HFZ: 30, EFX: -1.0, EFY: -0.1, EFZ: -0.3,
    LRX: -0.06, LRY: -0.16, LRZ: -0.2, RRX: 0.06, RRY: 0.16, RRZ: 0.2,
    MOUTH: 0.66, CHAINX: -0.10, BB: 0.4,
  });

  const sweepCoil = makePose({
    PY: -5, PZ: -1, PX: 2, TRX: 0.10, TRY: 0.50, TRZ: -0.05, HRX: -0.04, HRY: -0.40, HRZ: 0.03,
    HGX: 50, HGY: 46, HGZ: 12, EGX: 0.4, EGY: 0.0, EGZ: -0.8,
    BDX: 0.86, BDY: 0.16, BDZ: -0.28, BDR: 0.05,
    HFX: -30, HFY: 42, HFZ: 24, EFX: -1, EFY: -0.15, EFZ: -0.3,
    LRX: -0.12, LRY: -0.22, LRZ: -0.24, RRX: 0.12, RRY: 0.22, RRZ: 0.26,
    MOUTH: 0.4, BB: 0.2,
  });
  const sweepPose = makePose({
    PY: -5, PZ: 0, PX: 0, TRX: 0.10, TRY: 0.18, TRZ: -0.06, HRX: -0.05, HRY: -0.16, HRZ: 0.02,
    HGX: 62, HGY: 45, HGZ: 16, EGX: 0.4, EGY: 0.0, EGZ: -0.8,
    BDX: 0.94, BDY: 0.06, BDZ: 0.34, BDR: 0.0,
    HFX: -40, HFY: 36, HFZ: 4, EFX: -1, EFY: -0.1, EFZ: -0.2,
    LRX: -0.12, LRY: -0.2, LRZ: -0.24, RRX: 0.12, RRY: 0.2, RRZ: 0.26,
    MOUTH: 0.55, CHAINX: 0.0, CHAINZ: 0.1, BB: 0.4,
  });
  const sweepRecover = makePose({
    PY: -3, PZ: 1, PX: 0, TRX: 0.07, TRY: 0.10, TRZ: -0.02, HRX: -0.05, HRY: -0.12, HRZ: 0.0,
    HGX: 38, HGY: 46, HGZ: 24, EGX: 0.7, EGY: -0.15, EGZ: -0.5,
    BDX: 0.62, BDY: 0.56, BDZ: -0.10, BDR: 0.0,
    HFX: -38, HFY: 28, HFZ: 12, EFX: -1, EFY: -0.2, EFZ: -0.25,
    LRX: -0.1, LRY: -0.2, LRZ: -0.18, RRX: 0.1, RRY: 0.2, RRZ: 0.18,
    MOUTH: 0.25, BB: 0.2,
  });
  const sweepKeys = [
    { p: 0.0, pose: basePose },
    { p: 0.14, pose: sweepCoil },
    { p: 0.24, pose: sweepPose },
    { p: 0.74, pose: sweepPose },
    { p: 0.88, pose: sweepRecover },
    { p: 1.0, pose: basePose },
  ];

  const castPose = makePose({
    PY: 2, PZ: 0, PX: 0, TRX: -0.14, TRY: 0.0, TRZ: 0.0, HRX: -0.28, HRY: 0.0, HRZ: 0.0,
    HGX: 26, HGY: 78, HGZ: 8, EGX: 0.9, EGY: 0.15, EGZ: -0.35,
    BDX: 0.10, BDY: 0.94, BDZ: -0.32, BDR: 0.0,
    HFX: -28, HFY: 72, HFZ: 12, EFX: -0.9, EFY: 0.15, EFZ: -0.3,
    LRX: -0.06, LRY: -0.15, LRZ: -0.10, RRX: 0.07, RRY: 0.15, RRZ: 0.10,
    MOUTH: 0.55, CHAINX: -0.02, BB: 0.3,
  });

  const roarPose = makePose({
    PY: 1, PZ: -2, PX: 0, TRX: -0.20, TRY: 0.0, TRZ: 0.0, HRX: -0.32, HRY: 0.0, HRZ: 0.0,
    HGX: 34, HGY: 72, HGZ: 10, EGX: 1.0, EGY: 0.1, EGZ: -0.45,
    BDX: 0.50, BDY: 0.78, BDZ: -0.37, BDR: 0.05,
    HFX: -66, HFY: 60, HFZ: 10, EFX: -1.0, EFY: 0.0, EFZ: -0.35,
    LRX: -0.10, LRY: -0.25, LRZ: -0.26, RRX: 0.10, RRY: 0.25, RRZ: 0.26,
    MOUTH: 1.0, CHAINX: -0.02, CHAINZ: 0.0, BB: 0.3,
  });

  const hitPose = makePose({
    PY: -2, PZ: -6, PX: 0, TRX: -0.26, TRY: -0.22, TRZ: 0.10, HRX: -0.30, HRY: -0.28, HRZ: 0.16,
    HGX: 39, HGY: 56, HGZ: 10, EGX: 1.0, EGY: 0.0, EGZ: -0.5,
    BDX: 0.44, BDY: 0.80, BDZ: -0.36, BDR: 0.1,
    HFX: -48, HFY: 40, HFZ: 18, EFX: -1.0, EFY: -0.15, EFZ: -0.3,
    LRX: -0.02, LRY: -0.2, LRZ: -0.18, RRX: 0.18, RRY: 0.2, RRZ: 0.16,
    MOUTH: 0.45, CHAINX: 0.0, CHAINZ: -0.08, BB: -0.3,
  });

  const staggerPose = makePose({
    PY: -5, PZ: 1, PX: 0, TRX: 0.14, TRY: 0.12, TRZ: 0.15, HRX: 0.20, HRY: 0.18, HRZ: 0.28,
    HGX: 34, HGY: 13, HGZ: 22, EGX: 1.0, EGY: -0.2, EGZ: -0.2,
    BDX: 0.67, BDY: -0.42, BDZ: 0.61, BDR: 0.1,
    HFX: -38, HFY: 12, HFZ: 12, EFX: -1.0, EFY: -0.1, EFZ: -0.2,
    LRX: -0.06, LRY: -0.24, LRZ: -0.22, RRX: 0.10, RRY: 0.24, RRZ: 0.24,
    MOUTH: 0.35, CHAINX: 0.03, BB: 0.2,
  });

  const spawnCrouch = makePose({
    PY: -19, PZ: 0, PX: 0, TRX: 0.36, TRY: 0.05, TRZ: 0.0, HRX: 0.22, HRY: 0.0, HRZ: 0.0,
    HGX: 36, HGY: 12, HGZ: 20, EGX: 1.0, EGY: -0.1, EGZ: -0.35,
    BDX: 0.56, BDY: 0.38, BDZ: -0.74, BDR: 0.05,
    HFX: -30, HFY: 10, HFZ: 26, EFX: -1.0, EFY: 0.0, EFZ: -0.2,
    LRX: -0.20, LRY: -0.32, LRZ: -0.42, RRX: 0.20, RRY: 0.32, RRZ: 0.42,
    MOUTH: 0.25, BB: -0.6,
  });
  const spawnRise = makePose({
    PY: -14, PZ: 0, PX: 0, TRX: 0.22, TRY: 0.05, TRZ: 0.0, HRX: -0.02, HRY: -0.05, HRZ: 0.0,
    HGX: 34, HGY: 24, HGZ: 22, EGX: 1.0, EGY: -0.1, EGZ: -0.4,
    BDX: 0.50, BDY: 0.46, BDZ: -0.56, BDR: 0.05,
    HFX: -32, HFY: 14, HFZ: 22, EFX: -1.0, EFY: -0.1, EFZ: -0.25,
    LRX: -0.16, LRY: -0.28, LRZ: -0.34, RRX: 0.16, RRY: 0.28, RRZ: 0.34,
    MOUTH: 0.3, BB: 0.2,
  });
  const spawnUp = makePose({
    PY: 2.5, PZ: 0, PX: 0, TRX: -0.03, TRY: 0.0, TRZ: 0.0, HRX: -0.08, HRY: -0.1, HRZ: 0.0,
    HGX: 26, HGY: 50, HGZ: 26, EGX: 1.0, EGY: -0.2, EGZ: -0.45,
    BDX: 0.34, BDY: 0.86, BDZ: -0.40, BDR: -0.12,
    HFX: -42, HFY: 26, HFZ: 16, EFX: -1.0, EFY: -0.2, EFZ: -0.25,
    LRX: -0.06, LRY: -0.16, LRZ: -0.15, RRX: 0.07, RRY: 0.16, RRZ: 0.15,
    MOUTH: 0.15, BB: 0.5,
  });
  const spawnSettle = makePose({
    PY: -1.5, PZ: 0, PX: 0, TRX: 0.045, TRY: 0.0, TRZ: 0.0, HRX: -0.055, HRY: -0.1, HRZ: 0.0,
    HGX: 26, HGY: 44.5, HGZ: 27, EGX: 1.0, EGY: -0.25, EGZ: -0.45,
    BDX: 0.36, BDY: 0.82, BDZ: -0.43, BDR: -0.12,
    HFX: -42, HFY: 20.5, HFZ: 16, EFX: -1.0, EFY: -0.25, EFZ: -0.25,
    LRX: -0.06, LRY: -0.18, LRZ: -0.125, RRX: 0.07, RRY: 0.18, RRZ: 0.125,
    MOUTH: 0.08, BB: -0.2,
  });
  const spawnKeys = [
    { p: 0.0, pose: spawnCrouch },
    { p: 0.30, pose: spawnRise },
    { p: 0.62, pose: spawnUp },
    { p: 0.82, pose: spawnSettle },
    { p: 1.0, pose: basePose },
  ];

  // ============================ STATE & SCRATCH ============================
  const cur = new Float32Array(NPOSE); cur.set(basePose);
  const tgt = new Float32Array(NPOSE);
  let animClock = 0;
  let prevAnim = '';
  let rageBlend = 0;
  let pupilRaged = false;
  let wispHex = -1;

  const _v = new THREE.Vector3(), _dir = new THREE.Vector3(), _pole = new THREE.Vector3(), _perp = new THREE.Vector3();
  const _E = new THREE.Vector3(), _T = new THREE.Vector3(), _dirSE = new THREE.Vector3(), _dirET = new THREE.Vector3();
  const DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);
  const _q1 = new THREE.Quaternion(), _qET = new THREE.Quaternion(), _qETg = new THREE.Quaternion(), _qInv = new THREE.Quaternion();
  const _bd = new THREE.Vector3(), _qDes = new THREE.Quaternion(), _qRoll = new THREE.Quaternion();
  const _qW = new THREE.Quaternion(), _qG = new THREE.Quaternion(), _qL = new THREE.Quaternion(), _dirW = new THREE.Vector3();
  const _pm = new THREE.Vector3();

  function solveArm(arm, hx, hy, hz, px, py, pz, outQET) {
    const S = arm.root.position;
    _v.set(hx - S.x, hy - S.y, hz - S.z);
    let d = _v.length();
    const maxD = L1 + L2 - 0.4, minD = 3.0;
    if (d > maxD) { _v.multiplyScalar(maxD / d); d = maxD; }
    else if (d < minD) { if (d < 1e-4) _v.set(0, -1, 0); _v.normalize().multiplyScalar(minD); d = minD; }
    _dir.copy(_v).multiplyScalar(1 / d);
    _pole.set(px, py, pz);
    const pd = _pole.dot(_dir);
    _perp.copy(_pole).addScaledVector(_dir, -pd);
    if (_perp.lengthSq() < 1e-5) {
      _perp.set(arm.side, -0.2, -0.5);
      _perp.addScaledVector(_dir, -_perp.dot(_dir));
    }
    _perp.normalize();
    const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    _E.copy(S).addScaledVector(_dir, L1 * cosA).addScaledVector(_perp, L1 * sinA);
    _dirSE.copy(_E).sub(S).normalize();
    _T.copy(S).addScaledVector(_dir, d);
    _dirET.copy(_T).sub(_E).normalize();
    _q1.setFromUnitVectors(DOWN, _dirSE);
    _qET.setFromUnitVectors(DOWN, _dirET);
    arm.root.quaternion.copy(_q1);
    _qInv.copy(_q1).invert();
    arm.elbow.quaternion.copy(_qInv).multiply(_qET);
    if (outQET) outQET.copy(_qET);
  }

  // ============================ TARGET POSE BUILDER ========================
  function computeTarget(anim, kind, p, t, sdt) {
    copyPose(tgt, basePose);
    const T = tgt;
    let fxEffort = 0;

    if (anim === 'idle') {
      const s1 = Math.sin(t * 1.7), s2 = Math.sin(t * 3.4), c2 = Math.cos(t * 3.4);
      T[TRY] = 0.085 * s1;
      T[TRZ] = 0.045 * s1;
      T[TRX] = 0.03 + 0.015 * s2;
      T[PX] = 2.2 * s1;
      T[PY] = -0.8 + 0.9 * s2;
      T[HRY] = -0.10 + 0.09 * Math.sin(t * 0.85 + 0.4);
      T[HRZ] = 0.045 * s1;
      T[HRX] = -0.05 + 0.02 * s2;
      T[HGX] = 26 + 2.0 * s1; T[HGY] = 45 + 1.7 * s2; T[HGZ] = 27 + 1.2 * c2;
      T[BDY] = 0.83 + 0.025 * s2;
      T[HFX] = -42 + 2.0 * s1; T[HFY] = 21.5 + 1.2 * s2; T[HFZ] = 16 - 2.0 * s1;
      T[BB] = 0.75 * s2;
      T[CHAINZ] = 0.075 * s1; T[CHAINX] = 0.03 * s2;
      // enraged idle: heavier, twitchy, snarling
      const ri = rageBlend;
      if (ri > 0.001) {
        const r2 = Math.sin(t * 4.8);
        T[PY] += -1.2 * ri + 0.9 * r2 * ri;
        T[TRX] += 0.055 * ri;
        T[HRX] += 0.055 * ri;
        T[HGY] += 3.0 * ri; T[HGX] += 2.0 * ri;
        T[BDX] += 0.05 * ri; T[BDY] -= 0.02 * ri;
        T[MOUTH] = lerp(T[MOUTH], 0.32 + 0.1 * r2, ri);
        T[HFY] += 3.0 * ri;
        T[PX] += 0.35 * Math.sin(t * 47) * ri;
        T[PY] += 0.28 * Math.sin(t * 43) * ri;
        T[BB] += 0.5 * r2 * ri;
      }
      fxEffort = 0.0;
    } else if (anim === 'walk') {
      const ph = t * 5.6;
      const s = Math.sin(ph), c = Math.cos(ph), ac = Math.abs(c);
      T[PX] = 3.2 * s;
      T[PY] = -1.4 + 2.4 * ac;
      T[TRZ] = 0.10 * s + 0.02;
      T[TRY] = 0.12 * s;
      T[TRX] = 0.07 + 0.035 * ac;
      T[HRX] = -0.05 + 0.03 * ac;
      T[HRY] = -0.08 - 0.10 * s;
      T[HRZ] = -0.07 * s;
      T[LRX] = -0.06 - 0.44 * s;
      T[RRX] = 0.07 + 0.44 * s;
      T[LRZ] = -0.13 - 0.06 * Math.max(0, s);
      T[RRZ] = 0.13 + 0.06 * Math.max(0, -s);
      T[HGX] = 26 + 3.0 * s; T[HGY] = 45 + 2.2 * ac; T[HGZ] = 27 + 1.5 * c;
      T[BDX] = 0.36 + 0.07 * s; T[BDY] = 0.83 + 0.04 * ac; T[BDZ] = -0.42;
      T[HFX] = -42 - 2.5 * s; T[HFY] = 21.5 + 2.0 * ac; T[HFZ] = 16 - 11.0 * s;
      T[BB] = 1.4 * Math.sin(ph * 2 + 0.4);
      T[CHAINZ] = 0.17 * s; T[CHAINX] = 0.05 * ac;
      T[MOUTH] = 0.12;
      fxEffort = 0.12;
    } else if (anim === 'windup') {
      const w = easeInOut(p);
      lerpPose(T, basePose, windupPose, w);
      const tr = Math.sin(t * 38 + p * 9) * w;
      T[TRY] += 0.018 * tr; T[HGX] += 0.7 * tr; T[HGY] += 0.5 * tr; T[BDX] += 0.02 * tr;
      T[PY] += 0.4 * Math.sin(t * 42) * w;
      T[MOUTH] = lerp(T[MOUTH], 0.42, w);
      fxEffort = 0.25 * w;
    } else if (anim === 'attack') {
      if (kind === 'slam') {
        sampleKeys(T, slamKeys, p);
      } else if (kind === 'charge') {
        copyPose(T, chargePose);
        const ph = t * 11.0;
        const s = Math.sin(ph), c = Math.cos(ph), ac = Math.abs(c);
        T[PY] = -5 + 2.4 * ac;
        T[TRX] = 0.44 + 0.05 * Math.abs(s);
        T[TRZ] = 0.06 * s;
        T[LRX] = -0.06 - 0.72 * s; T[RRX] = 0.06 + 0.72 * s;
        T[LRZ] = -0.20 - 0.06 * Math.max(0, s); T[RRZ] = 0.20 + 0.06 * Math.max(0, -s);
        T[HGY] += 2.2 * ac; T[HFY] += 2.0 * ac; T[HFZ] += 4.0 * s;
        T[BDX] += 0.05 * s; T[BDY] += 0.05 * ac;
        T[BB] = 1.3 * Math.sin(ph * 2);
        T[CHAINZ] += 0.14 * s;
        fxEffort = 0.55;
      } else if (kind === 'sweep') {
        sampleKeys(T, sweepKeys, p);
        T[SPIN] = -TAU * easeInOut(clamp((p - 0.14) / 0.64, 0, 1));
        T[BB] = 0.5 * Math.sin(t * 18) * (p > 0.14 && p < 0.8 ? 1 : 0);
        fxEffort = 0.4;
      } else if (kind === 'cast' || kind === 'summon') {
        copyPose(T, castPose);
        const s = Math.sin(t * 3.2);
        T[PY] = 2 + 2.0 * s;
        T[TRY] = 0.07 * Math.sin(t * 1.6);
        T[HGY] += 1.5 * Math.sin(t * 3.2 + 0.5); T[HFY] += 1.8 * Math.sin(t * 3.2 + 1.0);
        T[HFZ] += 2.0 * Math.sin(t * 1.6);
        T[BB] = 0.5 * Math.sin(t * 1.6 + 0.5);
        T[MOUTH] = 0.5 + 0.12 * Math.sin(t * 3.2);
        fxEffort = 0.6;
      } else if (kind === 'roar') {
        const r = p < 0.2 ? easeOutCubic(p / 0.2) : p < 0.78 ? 1 : 1 - easeInOut((p - 0.78) / 0.22);
        lerpPose(T, basePose, roarPose, r);
        T[TRX] += Math.sin(t * 38) * 0.012 * r;
        T[PY] += Math.sin(t * 19) * 0.5 * r;
        T[HGX] += 0.8 * Math.sin(t * 41) * r; T[HFX] += 0.8 * Math.sin(t * 37 + 1) * r;
        T[MOUTH] = lerp(T[MOUTH], 1.0, r);
        T[BB] += 0.5 * Math.sin(t * 20) * r;
        fxEffort = 0.8 * r;
      } else {
        // swipe (default)
        sampleKeys(T, swipeKeys, p);
        T[BB] += 0.3 * Math.sin(t * 15) * (p > 0.2 && p < 0.85 ? 1 : 0);
        fxEffort = 0.4;
      }
    } else if (anim === 'roar') {
      const r = p < 0.2 ? easeOutCubic(p / 0.2) : p < 0.78 ? 1 : 1 - easeInOut((p - 0.78) / 0.22);
      lerpPose(T, basePose, roarPose, r);
      T[TRX] += Math.sin(t * 38) * 0.012 * r;
      T[PY] += Math.sin(t * 19) * 0.5 * r;
      T[HGX] += 0.8 * Math.sin(t * 41) * r; T[HFX] += 0.8 * Math.sin(t * 37 + 1) * r;
      T[MOUTH] = lerp(T[MOUTH], 1.0, r);
      T[BB] += 0.5 * Math.sin(t * 20) * r;
      fxEffort = 0.8 * r;
    } else if (anim === 'hit') {
      const env = p < 0.16 ? easeOutCubic(p / 0.16) : p < 0.36 ? 1 : 1 - easeInOut((p - 0.36) / 0.64);
      lerpPose(T, basePose, hitPose, env);
      T[TRZ] += Math.sin(t * 22) * 0.03 * env;
      T[HRX] += Math.sin(t * 24) * 0.03 * env;
      T[MOUTH] = lerp(T[MOUTH], 0.5, env);
      fxEffort = 0.15 * env;
    } else if (anim === 'stagger') {
      const env = p < 0.14 ? easeOutCubic(p / 0.14) : p > 0.86 ? 1 - easeInOut((p - 0.86) / 0.14) : 1;
      lerpPose(T, basePose, staggerPose, env);
      const w = env;
      T[TRZ] += 0.11 * Math.sin(t * 6.2) * w;
      T[TRX] += 0.025 * Math.sin(t * 12.4) * w;
      T[HRZ] += 0.26 * Math.sin(t * 6.2 + 0.8) * w;
      T[HRY] += 0.22 * Math.cos(t * 6.2) * w;
      T[PY] += 0.8 * Math.sin(t * 12.4) * w;
      T[HGX] += 2.5 * Math.sin(t * 6.2 + 0.5) * w;
      T[HFX] += 2.5 * Math.sin(t * 6.2 + 1.7) * w;
      T[HFZ] += 2.2 * Math.sin(t * 6.2 + 2.4) * w;
      T[CHAINZ] += 0.09 * Math.sin(t * 6.2 + 0.6) * w;
      T[MOUTH] = lerp(T[MOUTH], 0.38, env);
      fxEffort = 0.2;
    } else if (anim === 'spawn') {
      sampleKeys(T, spawnKeys, p);
      fxEffort = 0.3 * (1 - p);
    } else if (anim === 'cast' || anim === 'summon') {
      copyPose(T, castPose);
      const s = Math.sin(t * 3.2);
      T[PY] = 2 + 2.0 * s;
      T[TRY] = 0.07 * Math.sin(t * 1.6);
      T[HGY] += 1.5 * Math.sin(t * 3.2 + 0.5); T[HFY] += 1.8 * Math.sin(t * 3.2 + 1.0);
      T[HFZ] += 2.0 * Math.sin(t * 1.6);
      T[BB] = 0.5 * Math.sin(t * 1.6 + 0.5);
      T[MOUTH] = 0.5 + 0.12 * Math.sin(t * 3.2);
      fxEffort = 0.6;
    } else if (anim === 'charge') {
      copyPose(T, chargePose);
      const ph = t * 11.0;
      const s = Math.sin(ph), c = Math.cos(ph), ac = Math.abs(c);
      T[PY] = -5 + 2.4 * ac;
      T[TRX] = 0.44 + 0.05 * Math.abs(s);
      T[LRX] = -0.06 - 0.72 * s; T[RRX] = 0.06 + 0.72 * s;
      T[HFZ] += 4.0 * s;
      T[BB] = 1.3 * Math.sin(ph * 2);
      fxEffort = 0.55;
    }
    return fxEffort;
  }

  // ============================ FX =========================================
  function updateFx(anim, kind, p, t, sdt, fxEffort) {
    const rage = rageBlend;
    const pulse = 0.5 + 0.5 * Math.sin(t * 6.5);
    // enrage emissives + eyes
    skinMat.emissiveIntensity = rage * 0.11;
    stripeMat.emissiveIntensity = rage * 0.17;
    goldMat.emissiveIntensity = 0.06 + rage * (0.5 + 0.25 * pulse);
    steelMat.emissiveIntensity = rage * (0.16 + 0.08 * pulse);
    ribbonMat.emissiveIntensity = 0.2 + rage * 0.4;
    eyeMat.emissiveIntensity = rage * (1.1 + 0.45 * pulse);
    if (!pupilRaged && rage > 0.5) { pupilMat.color.setHex(0xffd24a); pupilRaged = true; }
    else if (pupilRaged && rage <= 0.5) { pupilMat.color.setHex(0x1a0e0a); pupilRaged = false; }
    eyeGlowMatL.opacity = rage * (0.72 + 0.28 * Math.sin(t * 14));
    eyeGlowMatR.opacity = eyeGlowMatL.opacity;
    eyeGlowL.visible = eyeGlowR.visible = rage > 0.02;

    // aura sprites + ground ring
    auraBackMat.opacity = rage * (0.55 + 0.14 * Math.sin(t * 6.5));
    auraGoldMat.opacity = rage * (0.42 + 0.14 * Math.sin(t * 6.5 + 1.2));
    auraBack.visible = auraGold.visible = rage > 0.01;
    auraBack.scale.set(205 + 12 * pulse * rage, 175 + 12 * pulse * rage, 1);
    rageRing.visible = rage > 0.01;
    rageRingMat.opacity = rage * (0.42 + 0.18 * Math.sin(t * 6.5));
    const rscale = 58 + 4.5 * Math.sin(t * 6.5);
    rageRing.scale.set(rscale, 1, rscale);

    // wisps / steam
    const effort = clamp(Math.max(rage, fxEffort), 0, 1);
    const hex = rage > 0.35 ? 0xfff1dc : (fxEffort > 0.3 ? 0xe8d4be : 0x4a3a32);
    if (hex !== wispHex) {
      wispHex = hex;
      for (const w of wisps) w.mat.color.setHex(hex);
    }
    const wAmp = lerp(0.13, 0.55, effort);
    for (const w of wisps) {
      const cyc = ((t * lerp(0.34, 0.62, effort) + w.phase) % 1 + 1) % 1;
      const rise = 34 + 26 * effort;
      const d = w.def, o = w.outer;
      w.sprite.position.set(
        d.x + Math.sin(t * 1.7 + w.phase * 12) * 5 + (d.x >= 0 ? 1 : -1) * (6 + 8 * effort) * cyc,
        d.y + cyc * rise,
        d.z + Math.cos(t * 1.2 + w.phase * 9) * 4 - 4 * cyc
      );
      const sc = (15 + 25 * cyc + 12 * effort) * (o ? lerp(0.45, 1, effort) : 1);
      w.sprite.scale.set(sc, sc, 1);
      const fade = Math.pow(Math.sin(Math.PI * cyc), 1.05);
      w.mat.opacity = wAmp * fade * (o ? lerp(0.4, 1, effort) : 1);
    }

    // weapon ribbons flutter
    const ribAmp = 1 + (kind === 'charge' && anim === 'attack' ? 2.2 : 0) + (kind === 'sweep' && anim === 'attack' ? 2.5 : 0) + (anim === 'walk' ? 0.6 : 0) + rage * 0.7;
    ribA.rotation.x = 0.16 + Math.sin(t * 8.4) * 0.24 * ribAmp;
    ribA.rotation.y = 0.28 + Math.sin(t * 6.1 + 0.2) * 0.12 * ribAmp;
    ribA.rotation.z = -0.16 + Math.sin(t * 6.7 + 0.7) * 0.22 * ribAmp;
    ribB.rotation.x = 0.10 + Math.sin(t * 9.3 + 1.2) * 0.26 * ribAmp;
    ribB.rotation.y = -0.22 + Math.sin(t * 7.0 + 0.4) * 0.12 * ribAmp;
    ribB.rotation.z = 0.14 + Math.sin(t * 7.3 + 2.1) * 0.22 * ribAmp;
    const sashAmp = 1 + rage * 0.6 + (anim === 'walk' ? 0.6 : 0);
    sashRibA.rotation.x = 0.08 + Math.sin(t * 7.8 + 0.4) * 0.3 * sashAmp;
    sashRibA.rotation.z = 0.18 + Math.sin(t * 6.4) * 0.25 * sashAmp;
    sashRibB.rotation.x = -0.05 + Math.sin(t * 8.6 + 1.5) * 0.3 * sashAmp;
    sashRibB.rotation.z = -0.1 + Math.sin(t * 6.9 + 2.2) * 0.25 * sashAmp;

    // ---- default FX off ----
    let tele = 0, slash = 0, sweep = 0, ring = 0, ringScale = 30, ringOp = 0, dust = 0, starEnv = 0;
    let ringColor = 0xffd27a, ringX = 0, ringZ = 4, ringY = 2.6;
    let dustMode = '';

    // windup telegraph ring
    if (anim === 'windup') tele = clamp(p, 0, 1);

    if (anim === 'attack' && kind === 'swipe') {
      const un = clamp((p - 0.22) / 0.68, 0, 1);
      if (p > 0.22 && p < 0.92) slash = Math.pow(Math.sin(Math.PI * un), 0.7) * 0.98;
    }
    if (anim === 'attack' && kind === 'sweep') {
      const un = clamp((p - 0.13) / 0.72, 0, 1);
      if (p > 0.13 && p < 0.87) sweep = Math.pow(Math.sin(Math.PI * un), 0.6) * 0.96;
    }
    if (anim === 'attack' && kind === 'slam') {
      const q = (p - 0.46) / 0.36;
      if (q > 0 && q < 1) {
        ring = 1; ringColor = 0xffd98a; ringX = 72; ringZ = 50; ringY = 2.6;
        const e = easeOutCubic(q);
        ringScale = 9 + e * 36;
        ringOp = Math.pow(1 - q, 1.35) * 0.98;
        dustMode = 'slam';
        dust = Math.pow(Math.sin(Math.PI * Math.min(1, q * 1.15)), 0.65);
      }
    }
    if (anim === 'roar' || (anim === 'attack' && kind === 'roar')) {
      const q = (p - 0.12) / 0.74;
      if (q > 0 && q < 1) {
        ring = 1; ringColor = 0xffcf62; ringX = 0; ringZ = 4; ringY = 2.5;
        const e = easeOutCubic(q);
        ringScale = 30 + e * 80;
        ringOp = Math.pow(1 - q, 0.72) * 0.95;
      }
    }
    if (anim === 'cast' || anim === 'summon' || (anim === 'attack' && (kind === 'cast' || kind === 'summon'))) {
      ring = 1; ringColor = 0xffc24a; ringX = 0; ringZ = 4; ringY = 2.5;
      ringScale = 55 + 4 * Math.sin(t * 4.2);
      ringOp = 0.6 + 0.22 * Math.sin(t * 4.2);
    }
    if (anim === 'attack' && kind === 'charge') { dustMode = 'charge'; dust = 0.7; }
    if (anim === 'spawn') {
      const q = clamp(p / 0.55, 0, 1);
      if (p < 0.6) { dustMode = 'spawn'; dust = (1 - q * q * q) * Math.min(1, p / 0.05); }
    }

    // slash arc + sweep arc follow actual blade world direction
    if (slash > 0.01 || sweep > 0.01) {
      weapon.getWorldQuaternion(_qW);
      group.getWorldQuaternion(_qG);
      _qL.copy(_qG).invert().multiply(_qW);
      _dirW.set(0, 1, 0).applyQuaternion(_qL);
      const az = Math.atan2(_dirW.x, _dirW.z);
      if (slash > 0.01) {
        slashArc.visible = true;
        slashArc.rotation.y = az;
        trailMat.opacity = slash;
      } else slashArc.visible = false;
      if (sweep > 0.01) {
        sweepArc.visible = true;
        sweepArc.rotation.y = az;
        trailMat2.opacity = sweep;
      } else sweepArc.visible = false;
    } else { slashArc.visible = false; sweepArc.visible = false; }

    // ringFx: telegraph has priority, otherwise slam / roar / cast ring
    if (tele > 0.01) {
      const ts = 44 + easeInOut(tele) * 46 + 2.5 * Math.sin(t * 18);
      ringFx.visible = true;
      ringFxMat.color.setHex(0xffb23a);
      ringFxMat.opacity = Math.min(1, tele / 0.12) * (0.64 + 0.3 * tele + 0.18 * Math.sin(t * 18));
      ringFx.position.set(0, 2.4, 4);
      ringFx.scale.set(ts, 1, ts);
    } else if (ring && ringOp > 0.01) {
      ringFx.visible = true;
      ringFxMat.color.setHex(ringColor);
      ringFxMat.opacity = ringOp;
      ringFx.position.set(ringX, ringY, ringZ);
      ringFx.scale.set(ringScale, 1, ringScale);
    } else ringFx.visible = false;

    // dust puffs + soft cloud sprites
    dustMat.opacity = 0;
    for (const c of cloudSprites) { c.sprite.visible = false; c.mat.opacity = 0; }
    if (dust > 0.015 && dustMode) {
      dustMat.opacity = dust;
      if (dustMode === 'spawn') {
        const q = clamp(p / 0.55, 0, 1), e = easeOutCubic(q);
        const bob = Math.sin(Math.PI * q) * 5;
        for (let i = 0; i < dustPuffs.length; i++) {
          const a = 0.3 + (i / dustPuffs.length) * TAU + 0.25;
          const rad = 38 + e * 42;
          const sz = (6.3 + e * 5.0) * (0.86 + 0.28 * (i % 2));
          const m = dustPuffs[i];
          m.visible = true;
          m.position.set(Math.cos(a) * rad * 1.2, 4 + bob + (i % 2) * 3, 4 + Math.sin(a) * rad * 0.85);
          m.scale.set(sz, sz * 0.82, sz);
          const c = cloudSprites[i];
          c.sprite.visible = true;
          c.sprite.position.set(Math.cos(a + 0.3) * (rad + 8) * 1.2, 13 + bob * 1.4 + (i % 2) * 5, 4 + Math.sin(a + 0.3) * (rad + 8) * 0.85);
          const cs = 34 + e * 16 + (i % 2) * 8;
          c.sprite.scale.set(cs, cs * 0.68, 1);
          c.mat.opacity = dust * 0.68;
        }
      } else if (dustMode === 'slam') {
        const q = clamp((p - 0.46) / 0.36, 0, 1), e = easeOutCubic(q);
        for (let i = 0; i < dustPuffs.length; i++) {
          const a = 2.3 + i * 1.02;
          const rad = 5 + e * 14;
          const sz = (5.4 + e * 5.0) * (0.85 + 0.28 * (i % 2));
          const m = dustPuffs[i];
          m.visible = true;
          m.position.set(74 + Math.cos(a) * rad * 1.15, 4 + Math.sin(Math.PI * q) * 7 + (i % 2) * 2.5, 58 + Math.sin(a) * rad * 0.8);
          m.scale.set(sz, sz * 0.82, sz);
          const c = cloudSprites[i];
          c.sprite.visible = true;
          c.sprite.position.set(72 + Math.cos(a + 0.2) * (rad + 7) * 1.15, 16 + Math.sin(Math.PI * q) * 10, 60 + Math.sin(a + 0.2) * (rad + 7) * 0.8);
          const cs = 26 + e * 14 + (i % 2) * 6;
          c.sprite.scale.set(cs, cs * 0.66, 1);
          c.mat.opacity = dust * 0.72;
        }
      } else if (dustMode === 'charge') {
        const ph = t * 11.0;
        for (let i = 0; i < dustPuffs.length; i++) {
          const f = ((ph * 0.32 + i * 0.23) % 1 + 1) % 1;
          const sz = 6.5 + 5.5 * Math.sin(Math.PI * f);
          const m = dustPuffs[i];
          m.visible = true;
          m.position.set(-28 + i * 12 + Math.sin(ph + i * 1.4) * 5, 4 + 2.5 * Math.sin(Math.PI * f), -16 - f * 30);
          m.scale.set(sz, sz * 0.8, sz);
          const c = cloudSprites[i];
          c.sprite.visible = true;
          c.sprite.position.set(-22 + i * 12 + Math.sin(ph + i) * 5, 13 + 2 * Math.sin(Math.PI * f), -24 - f * 28);
          c.sprite.scale.set(32 + 8 * f, 21, 1);
          c.mat.opacity = Math.sin(Math.PI * f) * 0.5;
        }
        dustMat.opacity = dust * (0.68 + 0.2 * Math.sin(ph * 2));
      }
    }
    if (dust <= 0.015 || !dustMode) for (const m of dustPuffs) m.visible = false;

    // dazed stars
    if (anim === 'stagger') {
      starEnv = p < 0.14 ? easeOutCubic(p / 0.14) : p > 0.86 ? 1 - easeInOut((p - 0.86) / 0.14) : 1;
    }
    for (let i = 0; i < starSprites.length; i++) {
      const s = starSprites[i];
      s.sprite.visible = starEnv > 0.02;
      if (starEnv > 0.02) {
        const a = t * 3.0 + i * (TAU / starSprites.length);
        s.sprite.position.set(Math.cos(a) * 27, 144 + 5 * Math.sin(a * 2 + t * 2.2), 4 + Math.sin(a) * 21);
        const sc = 14 + 2.5 * Math.sin(t * 8 + i * 1.7);
        s.sprite.scale.set(sc, sc, 1);
        s.mat.opacity = starEnv * 0.97;
        s.mat.rotation = t * 2.4 + i * 0.7;
      }
    }
  }

  // ============================ UPDATE =====================================
  function update(e, time, dt) {
    e = e || {};
    const t = (typeof time === 'number' && isFinite(time)) ? time : 0;
    let sdt = (typeof dt === 'number' && isFinite(dt)) ? dt : 0.016;
    if (sdt < 0) sdt = 0; if (sdt > 0.08) sdt = 0.08;

    const anim = e.anim || 'idle';
    const kind = e.attackKind || '';
    animClock += sdt;
    if (anim !== prevAnim) { animClock = 0; prevAnim = anim; }
    const p = e.animT != null && isFinite(e.animT) ? clamp(e.animT, 0, 1) : clamp(animClock, 0, 1);

    // enrage smooth blend first (used for idle overlay + FX)
    const wantRage = !!(e.enraged || e.rage);
    rageBlend = damp(rageBlend, wantRage ? 1 : 0, sdt > 0 ? 7 : 1000, sdt || 0.016);

    const fxEffort = computeTarget(anim, kind, p, t, sdt);

    // smooth pose toward target
    const lambda = 17;
    const k = sdt > 0 ? 1 - Math.exp(-lambda * sdt) : 1;
    // SPIN: sweep drives the spin directly; other states unwind to nearest full turn
    if (anim === 'attack' && kind === 'sweep') {
      cur[SPIN] = tgt[SPIN];
    } else {
      // wrap current spin to nearest equivalent angle before settling to 0
      cur[SPIN] -= Math.round(cur[SPIN] / TAU) * TAU;
      cur[SPIN] += (tgt[SPIN] - cur[SPIN]) * k;
    }
    for (let i = 0; i < NPOSE; i++) {
      if (i === SPIN) continue;
      cur[i] += (tgt[i] - cur[i]) * k;
    }

    // ---- apply transforms ----
    spinRoot.rotation.y = cur[SPIN];
    spinRoot.position.set(cur[SLIDEX], 0, cur[SLIDEZ]);
    torso.position.set(cur[PX], 42 + cur[PY], cur[PZ]);
    torso.rotation.set(cur[TRX], cur[TRY], cur[TRZ]);
    headPivot.rotation.set(cur[HRX], cur[HRY], cur[HRZ]);
    legL.rotation.set(cur[LRX], cur[LRY], cur[LRZ]);
    legR.rotation.set(cur[RRX], cur[RRY], cur[RRZ]);

    // belly jiggle (keep the original ellipsoid proportions, wobble around them)
    const bb = cur[BB];
    const bs = 1 + bb * 0.028;
    belly.scale.set(35 * (1 - (bs - 1) * 0.45), 29 * bs, 30 * (1 + (bs - 1) * 0.75));
    chest.scale.set(29 * (1 - (bs - 1) * 0.25), 17 * bs, 22 * (1 + (bs - 1) * 0.35));

    // chain — stays laid on the belly; only a forward lean swings it gently away from the body
    chainGroup.rotation.x = cur[CHAINX] - Math.max(0, cur[TRX]) * 0.55 + Math.sin(t * 1.7 + 0.6) * 0.03;
    chainGroup.rotation.z = cur[CHAINZ] + Math.sin(t * 1.7) * 0.055;

    // mouth
    const mo = clamp(cur[MOUTH], 0, 1);
    darkMouth.scale.set(6.2, 1.95 + 4.25 * mo, 1.4);
    darkMouth.position.y = -0.9 * mo;
    teeth.position.y = 0.15 + 1.72 * mo;
    teeth.scale.y = 1 - 0.18 * mo;
    tongue.visible = mo > 0.22;
    tongue.position.y = -0.8 - 1.25 * mo;
    tongue.scale.y = 1.2 + 0.5 * mo;

    // arms IK + weapon aim
    solveArm(armG, cur[HGX], cur[HGY], cur[HGZ], cur[EGX], cur[EGY], cur[EGZ], _qETg);
    solveArm(armF, cur[HFX], cur[HFY], cur[HFZ], cur[EFX], cur[EFY], cur[EFZ], null);
    _bd.set(cur[BDX], cur[BDY], cur[BDZ]);
    if (_bd.lengthSq() < 1e-6) _bd.set(0, 1, 0);
    _bd.normalize();
    _qDes.setFromUnitVectors(UP, _bd);
    if (Math.abs(cur[BDR]) > 1e-4) { _qRoll.setFromAxisAngle(UP, cur[BDR]); _qDes.multiply(_qRoll); }
    _qInv.copy(_qETg).invert();
    weapon.quaternion.copy(_qInv).multiply(_qDes);

    // matrices needed by FX (slash arcs read blade direction via world quaternion)
    group.updateMatrixWorld(true);
    // keep the red tassel anchored to the golok guard, hanging with gravity in group space
    _pm.set(0, 8.5, 0).applyMatrix4(weapon.matrixWorld);
    group.worldToLocal(_pm);
    ribA.position.set(_pm.x - 1.4, _pm.y, _pm.z + 4.2);
    ribB.position.set(_pm.x + 1.6, _pm.y + 0.2, _pm.z + 3.6);
    updateFx(anim, kind, p, t, sdt, fxEffort);
  }

  function dispose() {
    disposeObject(group);
    for (const tex of ownedTextures) { try { tex.dispose(); } catch (_) { /* ignore */ } }
    group.clear();
    if (group.parent) group.parent.remove(group);
  }

  // initial pose application so the rig is valid before the first update()
  update({ anim: 'idle', animT: 0 }, 0, 1 / 60);

  return { group, height: 132, update, dispose };
}
