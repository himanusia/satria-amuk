// SATRIA AMUK 3D — comic impact-frame layer (pooled, self-timed, zero-allocation hot path).
// Sharp white/gold starburst flashes, radial speed lines, shock rings and pop-in
// onomatopoeia ("BAM!", "POW!", "GEBRAK!", "BONCOS!", "TUMBANG!", "GANTI!" ...).
// World units = legacy 2D px: X right, Y up, Z toward camera. Sprites billboard to the camera,
// render over characters (renderOrder 44-50, depthTest false) with unlit, un-tonemapped materials.
//
//   const fx = new ImpactFrames3D(scene);
//   fx.hit({ x, y: 62, z, color: 0xffd24a, crit, heavy, big });
//   fx.kill({ x, y: 58, z, color: 0xffd24a });
//   fx.switchBurst({ x, z, color: 0xffd24a });
//   fx.update(dt, time);   // call every frame
//   fx.dispose();
import * as THREE from 'three';
import { TAU, clamp, easeOutCubic, mulberry32, canvasTexture } from './kit.js';

export const IMPACT_POOL = 24;
export const WORD_POOL = 10;
export const SWITCH_POOL = 6;
export const SPEED_POOL = 8;
export const WORD_MIN_GAP = 0.18;   // seconds between automatic comic words
export const WORD_MAX_ACTIVE = 2;   // at most 2 automatic words on screen at once
export const WORD_FONT = '900 96px Bangers, Anton, Impact, sans-serif';

const INK = '#140b08';
const INK_DEEP = '#0f0705';
const WHITE = new THREE.Color(0xffffff);
const EMPTY_OPTS = Object.freeze({});

// Draw-order band (above CombatFX3D which tops out around 39-40).
const RO = {
  speed: 44,
  star: 45,
  core: 46,
  switchRing: 47,
  switchCore: 48,
  word: 50,
};

// Word tables (indexed uniformly; HIT_WORDS weights GEBRAK! / BAM! / POW! / WUSH!).
const HIT_WORDS = ['BAM!', 'POW!', 'GEBRAK!', 'GEBRAK!', 'WUSH!'];
const KILL_WORDS = ['BONCOS!', 'TUMBANG!', 'JLEB!', 'KABUR!'];
const SWITCH_WORDS = ['GANTI!', 'BAM!'];
const ALL_WORDS = ['BAM!', 'POW!', 'GEBRAK!', 'WUSH!', 'BONCOS!', 'TUMBANG!', 'JLEB!', 'KABUR!', 'GANTI!'];

const HIT_WORD_CHANCE = 0.30;
const KILL_WORD_CHANCE = 0.35;
const SWITCH_WORD_GANTI_CHANCE = 0.86;

function setColor(c, hex) {
  if (typeof hex === 'number') c.setHex(hex);
  else c.set(hex);
}

function makeSpriteMat(map, blending) {
  return new THREE.SpriteMaterial({
    map,
    color: 0xffffff,
    transparent: true,
    opacity: 1,
    blending,
    depthTest: false,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
}

// ---------------------------------------------------------------------------
// Generated textures (module-lifetime cache, built lazily on first construct)
// ---------------------------------------------------------------------------
function makeStarTexture(seed, spikes, baseRot, kind) {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const rng = mulberry32(seed);
    const cx = 256, cy = 256, R = 182;
    ctx.clearRect(0, 0, w, h);
    const tipA = new Float32Array(spikes), tipR = new Float32Array(spikes);
    const valA = new Float32Array(spikes), valR = new Float32Array(spikes);
    const step = TAU / spikes;
    for (let i = 0; i < spikes; i++) {
      tipA[i] = baseRot + i * step + (rng() - 0.5) * step * 0.26;
      let rf;
      if (i === 0) rf = 1.0;
      else if (kind === 'cardinal' && i % 3 === 0) rf = 0.92 + rng() * 0.08;
      else rf = 0.64 + rng() * 0.34;
      tipR[i] = R * rf;
      valA[i] = baseRot + (i + 0.5) * step + (rng() - 0.5) * step * 0.12;
      valR[i] = R * (0.30 + rng() * 0.10);
    }
    const fillPoly = (tipMul, valAdd, color) => {
      ctx.beginPath();
      for (let i = 0; i < spikes; i++) {
        const tx = cx + Math.cos(tipA[i]) * tipR[i] * tipMul;
        const ty = cy + Math.sin(tipA[i]) * tipR[i] * tipMul;
        if (i === 0) ctx.moveTo(tx, ty); else ctx.lineTo(tx, ty);
        const vx = cx + Math.cos(valA[i]) * (valR[i] + valAdd);
        const vy = cy + Math.sin(valA[i]) * (valR[i] + valAdd);
        ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    };
    // Ink underlay enlarged at tips & valleys (razor sharp, no miter artefacts).
    fillPoly(1.10, 12, INK);
    // White fill — tinted per-spawn via material.color.
    fillPoly(1.0, 0, '#ffffff');
  });
}

function makeCoreTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const c = 128;
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(c, c, 0, c, c, 118);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.16, 'rgba(255,252,240,0.98)');
    g.addColorStop(0.34, 'rgba(255,242,206,0.55)');
    g.addColorStop(0.62, 'rgba(255,228,172,0.14)');
    g.addColorStop(1, 'rgba(255,222,160,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const ray = (ang, len, half) => {
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate(ang);
      const lg = ctx.createLinearGradient(0, 0, len, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0.98)');
      lg.addColorStop(0.45, 'rgba(255,250,235,0.76)');
      lg.addColorStop(1, 'rgba(255,245,220,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(0, -half);
      ctx.lineTo(len, 0);
      ctx.lineTo(0, half);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    ray(0, 124, 8); ray(Math.PI, 124, 8); ray(Math.PI / 2, 124, 8); ray(-Math.PI / 2, 124, 8);
    ray(Math.PI / 4, 92, 5); ray(3 * Math.PI / 4, 92, 5); ray(-Math.PI / 4, 92, 5); ray(-3 * Math.PI / 4, 92, 5);
  });
}

function makeSpeedlinesTexture(seed) {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const rng = mulberry32(seed);
    const c = 256;
    ctx.clearRect(0, 0, w, h);
    // Long, needle-thin manga focus lines: widest near the rim, tapering inward.
    const N = 64;
    for (let i = 0; i < N; i++) {
      const ang = (i / N) * TAU + (rng() - 0.5) * 0.07;
      const r0 = 512 * (0.50 + rng() * 0.26);
      const r1 = 252 + rng() * 3;
      const wOut = 1.0 + rng() * 1.5;
      const alpha = 0.55 + rng() * 0.45;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const nx = -sa, ny = ca;
      ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(c + ca * r0, c + sa * r0);
      ctx.lineTo(c + ca * r1 + nx * wOut, c + sa * r1 + ny * wOut);
      ctx.lineTo(c + ca * (r1 + 4), c + sa * (r1 + 4));
      ctx.lineTo(c + ca * r1 - nx * wOut, c + sa * r1 - ny * wOut);
      ctx.closePath();
      ctx.fill();
      // hairline continuation inward (keeps the burst sharp, no shard confetti)
      if (rng() < 0.5) {
        const r0b = r0 - 14 - rng() * 36;
        ctx.strokeStyle = `rgba(255,255,255,${(alpha * 0.5).toFixed(3)})`;
        ctx.lineWidth = 0.7 + rng() * 0.6;
        ctx.beginPath();
        ctx.moveTo(c + ca * r0b, c + sa * r0b);
        ctx.lineTo(c + ca * r0, c + sa * r0);
        ctx.stroke();
      }
    }
  });
}

// Comic shock ring: white band + 16 outer spikes + 8 inner notches, thick ink underlay.
function makeRingTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const c = 256;
    ctx.clearRect(0, 0, w, h);
    const shape = (color, pad) => {
      ctx.save();
      ctx.translate(c, c);
      ctx.fillStyle = color;
      // ring band
      ctx.beginPath();
      ctx.arc(0, 0, 188 + pad, 0, TAU, false);
      ctx.arc(0, 0, 162 - pad, 0, TAU, true);
      ctx.closePath();
      ctx.fill();
      // outer spikes
      const N = 16;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * TAU + 0.10;
        const half = 0.056 + pad * 0.004;
        const extra = i % 4 === 0 ? 12 : i % 2 === 0 ? 4 : 0;
        const tip = 206 + extra + pad;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a - half) * (178 - pad), Math.sin(a - half) * (178 - pad));
        ctx.lineTo(Math.cos(a) * tip, Math.sin(a) * tip);
        ctx.lineTo(Math.cos(a + half) * (178 - pad), Math.sin(a + half) * (178 - pad));
        ctx.closePath();
        ctx.fill();
      }
      // inner notches
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + 0.36;
        const half = 0.072 + pad * 0.004;
        const tip = 146 - pad * 1.2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a - half) * (176 + pad), Math.sin(a - half) * (176 + pad));
        ctx.lineTo(Math.cos(a) * tip, Math.sin(a) * tip);
        ctx.lineTo(Math.cos(a + half) * (176 + pad), Math.sin(a + half) * (176 + pad));
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    };
    shape(INK, 11);
    shape('#ffffff', 0);
  });
}

// Additive partner for the shock ring: hot centre glow + crisp ring + hairline rays.
function makeRingAddTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const c = 128;
    ctx.clearRect(0, 0, w, h);
    let g = ctx.createRadialGradient(c, c, 0, c, c, 124);
    g.addColorStop(0, 'rgba(255,255,255,0.88)');
    g.addColorStop(0.22, 'rgba(255,250,235,0.52)');
    g.addColorStop(0.50, 'rgba(255,240,210,0.12)');
    g.addColorStop(1, 'rgba(255,240,210,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    g = ctx.createRadialGradient(c, c, 0, c, c, 124);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.67, 'rgba(255,255,255,0)');
    g.addColorStop(0.705, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.76, 'rgba(255,248,225,0.9)');
    g.addColorStop(0.82, 'rgba(255,235,190,0.28)');
    g.addColorStop(0.90, 'rgba(255,235,190,0)');
    g.addColorStop(1, 'rgba(255,235,190,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.12;
      const ca = Math.cos(a), sa = Math.sin(a);
      const rg = ctx.createLinearGradient(c + ca * 86, c + sa * 86, c + ca * 124, c + sa * 124);
      rg.addColorStop(0, 'rgba(255,255,255,0.85)');
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = rg;
      ctx.lineWidth = i % 2 ? 2 : 3;
      ctx.beginPath();
      ctx.moveTo(c + ca * 86, c + sa * 86);
      ctx.lineTo(c + ca * 124, c + sa * 124);
      ctx.stroke();
    }
  });
}

// Comic onomatopoeia: thick dark ink outline + offset ink shadow + bright near-white fill
// (material.color tints it gold / hero colour at spawn).
function drawWord(ctx, w, h, word) {
  const cx = w * 0.5, cy = h * 0.5 + 2;
  const H = 192;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.font = WORD_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = ctx.measureText(word).width || 1;
  const fit = Math.min(1, (w - 92) / tw);
  ctx.translate(cx, cy);
  ctx.scale(fit, fit);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // 1) offset ink shadow block
  ctx.strokeStyle = INK_DEEP;
  ctx.lineWidth = 26;
  ctx.strokeText(word, 6, 8);
  ctx.fillStyle = INK_DEEP;
  ctx.fillText(word, 6, 8);
  // 2) main ink outline
  ctx.strokeStyle = '#170c08';
  ctx.lineWidth = 24;
  ctx.strokeText(word, 0, 0);
  // 3) bright fill (slightly warm gradient so tint yields white-to-gold body)
  const g = ctx.createLinearGradient(0, -58 * (H / 192), 0, 46 * (H / 192));
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.46, '#fffaea');
  g.addColorStop(1, '#ecd6a6');
  ctx.fillStyle = g;
  ctx.fillText(word, 0, 0);
  ctx.restore();
}

function measureWordWidth(word) {
  const probe = measureWordWidth._ctx || (measureWordWidth._ctx = document.createElement('canvas').getContext('2d'));
  probe.font = WORD_FONT;
  const tw = probe.measureText(word).width || 240;
  return Math.min(1024, Math.max(288, Math.ceil((tw + 140) / 32) * 32));
}

let _texCache = null;
function buildTextures() {
  if (_texCache) return _texCache;
  if (typeof document === 'undefined') return null;

  const stars = [
    makeStarTexture(0x51a7, 10, -Math.PI / 2, 'alt'),
    makeStarTexture(0x51b8, 12, -Math.PI / 2 + 0.14, 'cardinal'),
    makeStarTexture(0x51c9, 8, -Math.PI / 2 + 0.35, 'alt'),
  ];
  const core = makeCoreTexture();
  const speed = [makeSpeedlinesTexture(0x9e11), makeSpeedlinesTexture(0x9e22)];
  const ring = makeRingTexture();
  const ringAdd = makeRingAddTexture();

  const wordTex = {};
  const wordAspect = {};
  const wordCanvas = {};
  for (let i = 0; i < ALL_WORDS.length; i++) {
    const word = ALL_WORDS[i];
    const w = measureWordWidth(word);
    const h = 192;
    wordCanvas[word] = { w, h };
    wordAspect[word] = w / h;
    wordTex[word] = canvasTexture(w, h, (ctx) => drawWord(ctx, w, h, word));
  }

  _texCache = { stars, core, speed, ring, ringAdd, wordTex, wordAspect, wordCanvas };
  return _texCache;
}

// ---------------------------------------------------------------------------
// ImpactFrames3D
// ---------------------------------------------------------------------------
export class ImpactFrames3D {
  constructor(scene) {
    this.scene = scene || null;
    this.group = new THREE.Group();
    this.group.name = 'impact-frames';
    if (this.scene && typeof this.scene.add === 'function') this.scene.add(this.group);

    this._disposed = false;
    this._time = 0;
    this._seq = 0;
    this._lastWordTime = -100;
    this._rng = mulberry32(0x1f3a7c);
    this._nImpacts = 0;
    this._nWords = 0;
    this._nSpeeds = 0;
    this._nSwitches = 0;
    this._spriteCount = 0;
    this._impacts = [];
    this._words = [];
    this._speeds = [];
    this._switches = [];

    const T = buildTextures();
    this._tex = T;
    if (!T) return; // headless / SSR: group exists, calls no-op.

    // --- impact slots: ink+fill starburst (normal) + white-hot core/rays (additive)
    for (let i = 0; i < IMPACT_POOL; i++) {
      const starMat = makeSpriteMat(T.stars[0], THREE.NormalBlending);
      const coreMat = makeSpriteMat(T.core, THREE.AdditiveBlending);
      const star = new THREE.Sprite(starMat);
      star.renderOrder = RO.star;
      star.visible = false;
      star.userData.kind = 'impactStar';
      const core = new THREE.Sprite(coreMat);
      core.renderOrder = RO.core;
      core.visible = false;
      core.userData.kind = 'impactCore';
      this.group.add(star, core);
      this._impacts.push({
        active: false, seq: 0, age: 0, life: 0.13, x: 0, y: 0, z: 0,
        scale: 100, coreScale: 86, rot: 0, spin: 0, spinCore: 0,
        star, core, starMat, coreMat,
      });
    }

    // --- radial speed-line slots (additive)
    for (let i = 0; i < SPEED_POOL; i++) {
      const mat = makeSpriteMat(T.speed[0], THREE.AdditiveBlending);
      const sprite = new THREE.Sprite(mat);
      sprite.renderOrder = RO.speed;
      sprite.visible = false;
      sprite.userData.kind = 'speedlines';
      this.group.add(sprite);
      this._speeds.push({
        active: false, seq: 0, age: 0, life: 0.2, x: 0, y: 0, z: 0,
        scale: 300, rot: 0, spin: 0, sprite, mat,
      });
    }

    // --- hero-switch shock ring slots: ink+fill ring (normal) + glow ring (additive)
    for (let i = 0; i < SWITCH_POOL; i++) {
      const ringMat = makeSpriteMat(T.ring, THREE.NormalBlending);
      const coreMat = makeSpriteMat(T.ringAdd, THREE.AdditiveBlending);
      const ring = new THREE.Sprite(ringMat);
      ring.renderOrder = RO.switchRing;
      ring.visible = false;
      ring.userData.kind = 'switchRing';
      const core = new THREE.Sprite(coreMat);
      core.renderOrder = RO.switchCore;
      core.visible = false;
      core.userData.kind = 'switchCore';
      this.group.add(ring, core);
      this._switches.push({
        active: false, seq: 0, age: 0, life: 0.28, x: 0, y: 64, z: 0,
        size: 234, rot: 0, spin: 0, ring, core, ringMat, coreMat,
      });
    }

    // --- comic word slots
    for (let i = 0; i < WORD_POOL; i++) {
      const mat = makeSpriteMat(T.wordTex['BAM!'], THREE.NormalBlending);
      const sprite = new THREE.Sprite(mat);
      sprite.renderOrder = RO.word;
      sprite.visible = false;
      sprite.userData.kind = 'word';
      this.group.add(sprite);
      this._words.push({
        active: false, seq: 0, age: 0, life: 0.24, x: 0, y: 0, z: 0,
        height: 130, width: 300, dx: 0, dy: 12, sprite, mat,
      });
    }

    this._spriteCount = this.group.children.length;

    // If the comic font finishes loading after construction, redraw word canvases once.
    if (typeof document !== 'undefined' && document.fonts) {
      let ready = false;
      try { ready = typeof document.fonts.check === 'function' && document.fonts.check(WORD_FONT); } catch (_) { ready = false; }
      if (!ready && typeof document.fonts.load === 'function') {
        try {
          const p = document.fonts.load('900 96px Bangers', 'BAM!');
          if (p && typeof p.then === 'function') {
            p.then(() => {
              if (this._disposed || !this._tex) return;
              this._redrawWordTextures();
            }).catch(() => {});
          }
        } catch (_) { /* fonts unavailable: keep fallback rendering */ }
      }
    }
  }

  _redrawWordTextures() {
    const T = this._tex;
    if (!T) return;
    for (let i = 0; i < ALL_WORDS.length; i++) {
      const word = ALL_WORDS[i];
      const tex = T.wordTex[word];
      const c = tex && tex.image;
      const dims = T.wordCanvas[word];
      if (!c || !dims) continue;
      const ctx = c.getContext('2d');
      if (!ctx) continue;
      drawWord(ctx, dims.w, dims.h, word);
      tex.needsUpdate = true;
    }
  }

  get activeCount() {
    return this._nImpacts + this._nWords + this._nSpeeds + this._nSwitches;
  }

  /** Debug / test stats (not needed for gameplay). */
  stats() {
    return {
      impacts: this._nImpacts,
      words: this._nWords,
      speedlines: this._nSpeeds,
      switches: this._nSwitches,
      active: this.activeCount,
      sprites: this._spriteCount,
      time: this._time,
      lastWordAt: this._lastWordTime,
      pools: { impacts: IMPACT_POOL, words: WORD_POOL, speedlines: SPEED_POOL, switches: SWITCH_POOL },
    };
  }

  // -------------------------------------------------------------------------
  // Pool helpers (zero-allocation: returns an existing slot object, oldest active if full)
  // -------------------------------------------------------------------------
  _pick(pool) {
    let oldest = null;
    for (let i = 0; i < pool.length; i++) {
      const s = pool[i];
      if (!s.active) return s;
      if (oldest === null || s.seq < oldest.seq) oldest = s;
    }
    return oldest;
  }

  _evictOldestWord() {
    let oldest = null;
    for (let i = 0; i < this._words.length; i++) {
      const s = this._words[i];
      if (s.active && (oldest === null || s.seq < oldest.seq)) oldest = s;
    }
    if (oldest) {
      oldest.active = false;
      oldest.sprite.visible = false;
      this._nWords--;
    }
  }

  // -------------------------------------------------------------------------
  // Low-level spawners
  // -------------------------------------------------------------------------
  _spawnImpact(x, y, z, baseScale, life, colorHex, variant, lighten) {
    const T = this._tex;
    const rng = this._rng;
    const s = this._pick(this._impacts);
    if (!s.active) this._nImpacts++;
    s.active = true;
    s.seq = ++this._seq;
    s.age = 0;
    s.life = life;
    s.x = x; s.y = y; s.z = z;
    s.scale = baseScale;
    s.coreScale = baseScale * 0.86;
    s.rot = rng() * TAU;
    const dir = rng() < 0.5 ? -1 : 1;
    s.spin = dir * (0.26 + rng() * 0.34);
    s.spinCore = -dir * (0.5 + rng() * 0.5);

    const tex = T.stars[variant] || T.stars[0];
    if (s.starMat.map !== tex) s.starMat.map = tex;
    setColor(s.starMat.color, colorHex);
    if (lighten > 0) s.starMat.color.lerp(WHITE, lighten);
    s.starMat.opacity = 1;
    s.starMat.rotation = s.rot;
    s.star.position.set(x, y, z);
    s.star.scale.set(baseScale, baseScale, 1);
    s.star.visible = true;

    setColor(s.coreMat.color, colorHex);
    s.coreMat.color.lerp(WHITE, 0.8);
    s.coreMat.opacity = 0.96;
    s.coreMat.rotation = s.rot * -0.4;
    s.core.position.set(x, y, z);
    s.core.scale.set(s.coreScale * 0.5, s.coreScale * 0.5, 1);
    s.core.visible = true;
  }

  _spawnSpeed(x, y, z, scale, life, colorHex, lighten, dir) {
    const T = this._tex;
    const rng = this._rng;
    const sp = this._pick(this._speeds);
    if (!sp.active) this._nSpeeds++;
    sp.active = true;
    sp.seq = ++this._seq;
    sp.age = 0;
    sp.life = life;
    sp.x = x; sp.y = y; sp.z = z;
    sp.scale = scale;
    sp.rot = rng() * TAU;
    sp.spin = dir * (0.45 + rng() * 0.35);

    const tex = T.speed[rng() < 0.5 ? 0 : 1];
    if (sp.mat.map !== tex) sp.mat.map = tex;
    setColor(sp.mat.color, colorHex);
    sp.mat.color.lerp(WHITE, lighten);
    sp.mat.opacity = 0.92;
    sp.mat.rotation = sp.rot;
    sp.sprite.position.set(x, y, z);
    sp.sprite.scale.set(scale * 0.55, scale * 0.55, 1);
    sp.sprite.visible = true;
  }

  _spawnWord(word, x, y, z, colorHex, height, life) {
    const T = this._tex;
    const rng = this._rng;
    const tex = T.wordTex[word] || T.wordTex['BAM!'];
    const aspect = T.wordAspect[word] || 2;
    const s = this._pick(this._words);
    if (!s.active) this._nWords++;
    s.active = true;
    s.seq = ++this._seq;
    s.age = 0;
    s.life = life;
    s.height = height;
    s.width = height * aspect;
    s.x = x + (rng() - 0.5) * 10;
    s.y = y;
    s.z = z;
    s.dx = (rng() - 0.5) * 14;
    s.dy = 10 + height * 0.08;

    if (s.mat.map !== tex) s.mat.map = tex;
    setColor(s.mat.color, colorHex);
    s.mat.color.lerp(WHITE, 0.2);
    s.mat.rotation = (rng() * 2 - 1) * 0.1745; // ±10°
    s.mat.opacity = 1;
    s.sprite.position.set(s.x, s.y, s.z);
    s.sprite.scale.set(s.width * 0.5, height * 0.5, 1);
    s.sprite.visible = true;
    this._lastWordTime = this._time;
  }

  _maybeWord(list, x, y, z, colorHex, height, chance) {
    if (this._time - this._lastWordTime < WORD_MIN_GAP) return false;
    if (this._nWords >= WORD_MAX_ACTIVE) return false;
    const rng = this._rng;
    if (rng() >= chance) return false;
    const word = list[Math.floor(rng() * list.length) % list.length];
    this._spawnWord(word, x, y, z, colorHex, height, 0.215 + rng() * 0.05);
    return true;
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  /** Small/medium impact starburst; crit/heavy/big → larger burst + speed lines + 30% word. */
  hit(opts) {
    if (this._disposed || !this._tex) return;
    const o = opts || EMPTY_OPTS;
    const x = o.x !== undefined ? o.x : 0;
    const y = o.y !== undefined ? o.y : 62;
    const z = o.z !== undefined ? o.z : 0;
    const color = o.color !== undefined ? o.color : 0xffd24a;
    const crit = !!o.crit, heavy = !!o.heavy, big = !!o.big;
    const isBig = crit || heavy || big;
    const rng = this._rng;

    let mult = 1;
    if (isBig) {
      let flags = 0;
      if (crit) { mult = 1.65; flags++; }
      if (heavy) { if (1.55 > mult) mult = 1.55; flags++; }
      if (big) { if (1.8 > mult) mult = 1.8; flags++; }
      if (flags > 1) mult += (flags - 1) * 0.09;
    }
    const baseScale = (isBig ? 112 : 98) * (0.92 + rng() * 0.16) * mult;
    const life = isBig ? 0.168 + rng() * 0.028 : 0.115 + rng() * 0.032;
    const px = x + (rng() - 0.5) * (isBig ? 12 : 9);
    const py = y + (rng() - 0.5) * (isBig ? 12 : 9);
    const variant = isBig ? 1 : (rng() < 0.5 ? 0 : 2);

    this._spawnImpact(px, py, z, baseScale, life, color, variant, isBig ? 0.12 : 0.04);

    if (isBig) {
      this._spawnSpeed(px, py, z, baseScale * 2.45, life + 0.035, color, 0.5, 1);
      if (big || (crit && rng() < 0.6)) {
        this._spawnSpeed(px, py, z, baseScale * 1.95, life + 0.05, color, 0.62, -1);
      }
      const wordH = big ? 160 : 142;
      this._maybeWord(HIT_WORDS, px, py + baseScale * 0.38 + wordH * 0.30, z + 4, color, wordH, HIT_WORD_CHANCE);
    }
  }

  /** Defeat puff: compact starburst + 35% comic word ("BONCOS!", "TUMBANG!" ...). */
  kill(opts) {
    if (this._disposed || !this._tex) return;
    const o = opts || EMPTY_OPTS;
    const x = o.x !== undefined ? o.x : 0;
    const y = o.y !== undefined ? o.y : 58;
    const z = o.z !== undefined ? o.z : 0;
    const color = o.color !== undefined ? o.color : 0xffd24a;
    const rng = this._rng;

    const baseScale = 84 * (0.90 + rng() * 0.20);
    const life = 0.112 + rng() * 0.032;
    const px = x + (rng() - 0.5) * 10;
    const py = y + (rng() - 0.5) * 8;
    const variant = rng() < 0.5 ? 0 : 2;
    this._spawnImpact(px, py, z, baseScale, life, color, variant, 0.10);
    this._maybeWord(KILL_WORDS, px, py + baseScale * 0.52 + 28, z + 4, color, 128, KILL_WORD_CHANCE);
  }

  /** Hero-switch shock: bright ring starburst + speed lines + forced "GANTI!" (or "BAM!"). */
  switchBurst(opts) {
    if (this._disposed || !this._tex) return;
    const o = opts || EMPTY_OPTS;
    const x = o.x !== undefined ? o.x : 0;
    const z = o.z !== undefined ? o.z : 0;
    const color = o.color !== undefined ? o.color : 0xffd24a;
    const rng = this._rng;
    const T = this._tex;
    const y = 64;
    const size = 234 * (0.95 + rng() * 0.08);

    const s = this._pick(this._switches);
    if (!s.active) this._nSwitches++;
    s.active = true;
    s.seq = ++this._seq;
    s.age = 0;
    s.life = 0.28;
    s.x = x; s.y = y; s.z = z;
    s.size = size;
    s.rot = rng() * TAU;
    const dir = rng() < 0.5 ? -1 : 1;
    s.spin = dir * (0.55 + rng() * 0.35);

    if (s.ringMat.map !== T.ring) s.ringMat.map = T.ring;
    setColor(s.ringMat.color, color);
    s.ringMat.color.lerp(WHITE, 0.06);
    s.ringMat.opacity = 1;
    s.ringMat.rotation = s.rot;
    s.ring.position.set(x, y, z);
    s.ring.scale.set(size * 0.42, size * 0.42, 1);
    s.ring.visible = true;

    setColor(s.coreMat.color, color);
    s.coreMat.color.lerp(WHITE, 0.72);
    s.coreMat.opacity = 0.95;
    s.coreMat.rotation = s.rot * -0.5;
    s.core.position.set(x, y, z);
    s.core.scale.set(size * 0.55, size * 0.55, 1);
    s.core.visible = true;

    this._spawnSpeed(x, y, z, size * 2.25, 0.28, color, 0.56, 1);
    this._spawnSpeed(x, y, z, size * 1.85, 0.30, color, 0.66, -1);

    if (this._nWords >= WORD_MAX_ACTIVE) this._evictOldestWord();
    const word = rng() < SWITCH_WORD_GANTI_CHANCE ? SWITCH_WORDS[0] : SWITCH_WORDS[1];
    const wordH = 190;
    this._spawnWord(word, x, y + size * 0.34 + wordH * 0.24, z + 8, color, wordH, 0.262 + rng() * 0.018);
  }

  /** Advance all active frames; expired slots are released back into their pools. */
  update(dt, time) {
    if (this._disposed || !this._tex) return;
    if (!(dt > 0)) dt = 0;
    this._time += dt;

    const impacts = this._impacts;
    for (let i = 0; i < impacts.length; i++) {
      const s = impacts[i];
      if (!s.active) continue;
      s.age += dt;
      const t = s.age / s.life;
      if (t >= 1) {
        s.active = false;
        this._nImpacts--;
        s.star.visible = false;
        s.core.visible = false;
        continue;
      }
      const pop = t < 0.30 ? 0.50 + 0.70 * easeOutCubic(t / 0.30) : 1.20 - 0.16 * easeOutCubic((t - 0.30) / 0.45);
      const sc = s.scale * pop;
      s.star.scale.set(sc, sc, 1);
      s.starMat.rotation = s.rot + s.spin * easeOutCubic(t);
      s.starMat.opacity = t > 0.52 ? 1 - Math.pow((t - 0.52) / 0.48, 1.25) : 1;

      const cpop = t < 0.26 ? 0.50 + 0.72 * easeOutCubic(t / 0.26) : 1.22 - 0.22 * easeOutCubic((t - 0.26) / 0.50);
      const csc = s.coreScale * cpop;
      s.core.scale.set(csc, csc, 1);
      s.coreMat.rotation = s.rot * -0.4 + s.spinCore * easeOutCubic(t);
      s.coreMat.opacity = t < 0.38 ? 0.96 : 0.96 * Math.pow(1 - (t - 0.38) / 0.62, 1.45);
    }

    const speeds = this._speeds;
    for (let i = 0; i < speeds.length; i++) {
      const s = speeds[i];
      if (!s.active) continue;
      s.age += dt;
      const t = s.age / s.life;
      if (t >= 1) {
        s.active = false;
        this._nSpeeds--;
        s.sprite.visible = false;
        continue;
      }
      const e = easeOutCubic(t < 0.55 ? t / 0.55 : 1);
      const sc = s.scale * (0.55 + 0.95 * e);
      s.sprite.scale.set(sc, sc, 1);
      s.mat.rotation = s.rot + s.spin * e;
      s.mat.opacity = 0.92 * Math.pow(1 - t, 1.35);
    }

    const switches = this._switches;
    for (let i = 0; i < switches.length; i++) {
      const s = switches[i];
      if (!s.active) continue;
      s.age += dt;
      const t = s.age / s.life;
      if (t >= 1) {
        s.active = false;
        this._nSwitches--;
        s.ring.visible = false;
        s.core.visible = false;
        continue;
      }
      const e = easeOutCubic(t < 0.62 ? t / 0.62 : 1);
      const rp = 0.42 + 0.94 * e;
      const rs = s.size * rp;
      s.ring.scale.set(rs, rs, 1);
      s.ringMat.rotation = s.rot + s.spin * e;
      s.ringMat.opacity = t > 0.42 ? Math.pow(1 - (t - 0.42) / 0.58, 1.25) : 1;

      const cpop = 0.55 + 0.80 * easeOutCubic(t < 0.45 ? t / 0.45 : 1);
      const cs = s.size * cpop;
      s.core.scale.set(cs, cs, 1);
      s.coreMat.rotation = s.rot * -0.5 - s.spin * 0.7 * e;
      s.coreMat.opacity = 0.95 * Math.pow(1 - t, 1.35);
    }

    const words = this._words;
    for (let i = 0; i < words.length; i++) {
      const s = words[i];
      if (!s.active) continue;
      s.age += dt;
      const t = s.age / s.life;
      if (t >= 1) {
        s.active = false;
        this._nWords--;
        s.sprite.visible = false;
        continue;
      }
      const pop = t < 0.30 ? 0.50 + 0.65 * easeOutCubic(t / 0.30) : 1.15 - 0.15 * easeOutCubic((t - 0.30) / 0.34);
      s.sprite.scale.set(s.width * pop, s.height * pop, 1);
      const dr = easeOutCubic(t);
      s.sprite.position.set(s.x + s.dx * dr, s.y + s.dy * dr, s.z);
      s.mat.opacity = t > 0.60 ? 1 - Math.pow((t - 0.60) / 0.40, 1.25) : 1;
    }
  }

  /** Remove group from the scene and release per-instance GPU materials. */
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    for (let i = 0; i < this._impacts.length; i++) {
      const s = this._impacts[i];
      s.active = false; s.star.visible = false; s.core.visible = false;
      s.starMat.dispose(); s.coreMat.dispose();
    }
    for (let i = 0; i < this._speeds.length; i++) {
      const s = this._speeds[i];
      s.active = false; s.sprite.visible = false; s.mat.dispose();
    }
    for (let i = 0; i < this._switches.length; i++) {
      const s = this._switches[i];
      s.active = false; s.ring.visible = false; s.core.visible = false;
      s.ringMat.dispose(); s.coreMat.dispose();
    }
    for (let i = 0; i < this._words.length; i++) {
      const s = this._words[i];
      s.active = false; s.sprite.visible = false; s.mat.dispose();
    }
    this._nImpacts = 0; this._nWords = 0; this._nSpeeds = 0; this._nSwitches = 0;
    if (this.group.parent) this.group.parent.remove(this.group);
    if (typeof this.group.clear === 'function') this.group.clear();
    else this.group.children.length = 0;
    this._spriteCount = 0;
  }
}

export default ImpactFrames3D;
