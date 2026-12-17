// SATRIA AMUK 3D — 2D overlay renderer for floating combat text.
// Draws comic-HUD floaters (damage numbers, crits, callouts, kill quips) on a
// 2D canvas stacked over the WebGL canvas, projecting Three.js world positions
// to CSS pixels. No DOM access outside the canvas passed to the constructor.
import * as THREE from 'three';

export const MAX_FLOATERS = 90;

const DEFAULT_COLOR = '#fff7e8';
const CRIT_COLOR = '#ffd24a';
const INK = 'rgba(18,10,8,0.95)';
const FONT_STACK = 'Bangers, Anton, sans-serif';
const TAU = Math.PI * 2;
const CRIT_SIZE_MULT = 1.55;
const CRIT_STROKE_MULT = 0.25; // relative to the (already enlarged) crit font size → 0.39× base size
const NORMAL_STROKE_MULT = 0.28;
const POP_WINDOW = 0.12;
const POP_POWER = 4;
const FADE_START = 0.72; // fade over the last 28%
const CULL_MARGIN = 640; // CSS px outside the canvas before skipping a floater

const _v = new THREE.Vector3();

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Project assuming camera.matrixWorldInverse is already current.
function projectInto(x, y, z, camera, W, H, out) {
  out.x = 0;
  out.y = 0;
  out.visible = false;
  if (!camera || !camera.projectionMatrix || !camera.matrixWorldInverse) return out;
  if (!(W > 0) || !(H > 0)) return out;

  // View-space position (one reusable vector, no allocations).
  _v.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);

  // Clip-space w. For perspective cameras w = -viewZ, so w <= 0 means the
  // point sits on or behind the camera plane; ortho cameras always have w = 1.
  const pe = camera.projectionMatrix.elements;
  const w = pe[3] * _v.x + pe[7] * _v.y + pe[11] * _v.z + pe[15];
  if (!(w > 1e-6)) return out;

  // Clip -> NDC (applyMatrix4 divides by w).
  _v.applyMatrix4(camera.projectionMatrix);
  const nx = _v.x;
  const ny = _v.y;
  const nz = _v.z;
  // nz > 1: beyond the far plane (or behind an ortho camera);
  // nz < -1: in front of the near plane / behind the camera.
  if (!Number.isFinite(nx) || !Number.isFinite(ny) || !(nz <= 1) || nz < -1) return out;

  out.x = (nx * 0.5 + 0.5) * W;
  out.y = (-ny * 0.5 + 0.5) * H;
  out.visible = true;
  return out;
}

/**
 * Project a Three.js world point to overlay CSS pixels.
 * Writes into `out` (or a fresh object) and returns it: { x, y, visible }.
 * Invisible when behind the camera (w < 0 / ndc.z outside [-1, 1]).
 */
export function projectPoint(x, y, z, camera, W, H, out) {
  const o = out || { x: 0, y: 0, visible: false };
  if (camera && typeof camera.updateMatrixWorld === 'function') camera.updateMatrixWorld();
  return projectInto(x, y, z, camera, W, H, o);
}

function star4Path(ctx, cx, cy, r, innerRatio, rot) {
  ctx.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = rot + k * (TAU / 8) - Math.PI / 2;
    const rad = k & 1 ? r * innerRatio : r;
    const px = cx + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export class Overlay3D {
  /** @param {HTMLCanvasElement} canvas 2D canvas (#fx-canvas) covering the game viewport */
  constructor(canvas) {
    this.canvas = canvas || null;
    this.ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    this.W = this.ctx && canvas.width > 0 ? canvas.width : 0;
    this.H = this.ctx && canvas.height > 0 ? canvas.height : 0;
    this.dpr = 1;
    this._floaters = [];
    this._pool = [];
    this._rng = mulberry32(0x51a71a);
    this._out = { x: 0, y: 0, visible: false };
    if (this.ctx) this.ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** Resize backing store to CSS size * dpr and reset the base transform. */
  resize(width, height, dpr = 1) {
    const w = Number.isFinite(width) && width > 0 ? width : 0;
    const h = Number.isFinite(height) && height > 0 ? height : 0;
    const d = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
    this.W = w;
    this.H = h;
    this.dpr = d;
    const c = this.canvas;
    if (!c) return;
    c.width = Math.max(1, Math.round(w * d));
    c.height = Math.max(1, Math.round(h * d));
    const ctx = this.ctx;
    if (ctx) {
      // Setting canvas.width/height resets context state, so restore ours.
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.globalAlpha = 1;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.miterLimit = 2;
    }
  }

  /** Clear the whole canvas (CSS-pixel extents under the dpr transform). */
  clear() {
    const ctx = this.ctx;
    if (!ctx) return;
    const d = this.dpr;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, this.W, this.H);
  }

  /**
   * Queue a floater. opts: { text, x, y, z, color='#fff7e8', size=20, life=0.6,
   * rise=52, crit=false, stroke=true, world=true }. Empty text is ignored.
   * crit defaults the color to #ffd24a, enlarges the text (×1.55), thickens the
   * ink stroke and adds a star burst; an explicit color still wins.
   * world=false treats x/y as CSS pixels (no camera needed).
   * Drops the oldest floater when MAX_FLOATERS (90) is reached. Returns the floater or null.
   */
  addFloater(opts) {
    if (!opts) return null;
    const raw = opts.text;
    if (raw === undefined || raw === null) return null;
    const text = String(raw);
    if (text.trim() === '') return null;

    const crit = !!opts.crit;
    const x = Number.isFinite(opts.x) ? opts.x : 0;
    const y = Number.isFinite(opts.y) ? opts.y : 0;
    const z = Number.isFinite(opts.z) ? opts.z : 0;
    const size = Number.isFinite(opts.size) && opts.size > 0 ? opts.size : 20;
    const life = Number.isFinite(opts.life) && opts.life > 0 ? opts.life : 0.6;
    const rise = Number.isFinite(opts.rise) ? opts.rise : 52;
    const color = typeof opts.color === 'string' && opts.color ? opts.color : crit ? CRIT_COLOR : DEFAULT_COLOR;
    const stroke = opts.stroke !== false;
    const world = opts.world !== false;

    const list = this._floaters;
    if (list.length >= MAX_FLOATERS) {
      const oldest = list.shift();
      if (oldest) this._recycle(oldest);
    }

    const r1 = this._rng();
    const r2 = this._rng();
    let f = this._pool.pop();
    if (!f) f = {};
    f.text = text;
    f.x = x;
    f.y = y;
    f.z = z;
    f.color = color;
    f.size = size;
    f.life = life;
    f.rise = rise;
    f.crit = crit;
    f.stroke = stroke;
    f.world = world;
    f.t = 0;
    f.jitter = (r1 * 2 - 1) * size * (crit ? 0.24 : 0.2);
    f.seed = r2 * TAU;
    list.push(f);
    return f;
  }

  /** Advance timers by dt seconds and drop expired floaters. */
  update(dt) {
    const list = this._floaters;
    const n = list.length;
    if (!n) return;
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    let w = 0;
    for (let i = 0; i < n; i++) {
      const f = list[i];
      f.t += dt;
      if (f.t < f.life) list[w++] = f;
      else this._recycle(f);
    }
    list.length = w;
  }

  /** Clear + project + draw all live floaters. `time` drives sway and star spin. */
  render(camera, time = 0) {
    const ctx = this.ctx;
    if (!ctx) return;
    this.clear();
    const list = this._floaters;
    const W = this.W;
    const H = this.H;
    if (!list.length || !(W > 0) || !(H > 0)) return;

    const d = this.dpr;
    const tm = Number.isFinite(time) ? time : 0;
    let camReady = false;
    if (camera && typeof camera.updateMatrixWorld === 'function') {
      camera.updateMatrixWorld();
      camReady = true;
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.miterLimit = 2;
    ctx.strokeStyle = INK;

    const out = this._out;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      const rawP = f.t / f.life;
      const p = rawP < 0 ? 0 : rawP > 1 ? 1 : rawP;

      let sx;
      let sy;
      if (f.world) {
        if (!camReady) continue;
        projectInto(f.x, f.y, f.z, camera, W, H, out);
        if (!out.visible) continue;
        sx = out.x;
        sy = out.y;
      } else {
        sx = f.x;
        sy = f.y;
      }

      const crit = f.crit;
      const fs = crit ? f.size * CRIT_SIZE_MULT : f.size;
      sy -= easeOutCubic(p) * f.rise;
      sx += f.jitter + Math.sin(f.seed + tm * 6) * (crit ? 3.2 : 2.2);
      if (sx < -CULL_MARGIN || sx > W + CULL_MARGIN || sy < -CULL_MARGIN || sy > H + CULL_MARGIN) continue;

      const alpha = p > FADE_START ? Math.max(0, 1 - (p - FADE_START) / (1 - FADE_START)) : 1;
      if (alpha <= 0.004) continue;

      const pop = 1 + Math.max(0, POP_WINDOW - f.t) * POP_POWER;
      const s = d * pop;
      ctx.setTransform(s, 0, 0, s, d * sx, d * sy);
      ctx.font = `900 ${fs.toFixed(2)}px ${FONT_STACK}`;

      // Ink fades a touch faster than the fill (alpha²) so the semi-transparent
      // outline never bleeds through the fill and muddies it late in life.
      const inkAlpha = alpha * alpha;

      if (crit) {
        // Small comic star burst hugging the crit number.
        const tw = ctx.measureText(f.text).width;
        const burst = 1 + Math.max(0, 0.14 - f.t) * 3;
        const rot = tm * 1.4 + f.seed;
        ctx.globalAlpha = inkAlpha;
        ctx.lineWidth = Math.max(2.5, fs * 0.16);
        ctx.strokeStyle = INK;
        star4Path(ctx, (-tw * 0.5 - fs * 0.38) * burst, -fs * 0.48 * burst, fs * 0.46 * burst, 0.36, rot + 0.2);
        ctx.fillStyle = '#fff3b8';
        ctx.fill();
        ctx.globalAlpha = alpha;
        ctx.stroke();
        ctx.globalAlpha = inkAlpha;
        star4Path(ctx, (tw * 0.5 + fs * 0.34) * burst, -fs * 0.38 * burst, fs * 0.36 * burst, 0.36, -rot * 0.8 + 0.5);
        ctx.fillStyle = '#ffe27a';
        ctx.fill();
        ctx.globalAlpha = alpha;
        ctx.stroke();
        ctx.globalAlpha = inkAlpha;
        star4Path(ctx, (tw * 0.5 + fs * 0.5) * burst, fs * 0.4 * burst, fs * 0.26 * burst, 0.4, rot * 1.27 + 1.1);
        ctx.fillStyle = '#fff3b8';
        ctx.fill();
        ctx.globalAlpha = alpha;
        ctx.stroke();
        ctx.globalAlpha = inkAlpha;
        star4Path(ctx, (-tw * 0.5 - fs * 0.3) * burst, fs * 0.5 * burst, fs * 0.22 * burst, 0.4, -rot + 0.9);
        ctx.fillStyle = '#ffe27a';
        ctx.fill();
        ctx.globalAlpha = alpha;
        ctx.stroke();
        ctx.globalAlpha = inkAlpha;
      } else {
        ctx.globalAlpha = inkAlpha;
      }

      if (f.stroke) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(4, fs * (crit ? CRIT_STROKE_MULT : NORMAL_STROKE_MULT));
        ctx.strokeText(f.text, 0, 0);
      }
      ctx.globalAlpha = alpha;
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
    }

    // Leave the context in its clean base state.
    ctx.globalAlpha = 1;
    ctx.setTransform(d, 0, 0, d, 0, 0);
  }

  /** Remove all live floaters. */
  clearAll() {
    const list = this._floaters;
    for (let i = 0; i < list.length; i++) this._recycle(list[i]);
    list.length = 0;
  }

  /** Number of live floaters. */
  count() {
    return this._floaters.length;
  }

  _recycle(f) {
    f.text = '';
    const pool = this._pool;
    if (pool.length < MAX_FLOATERS) pool.push(f);
  }
}
