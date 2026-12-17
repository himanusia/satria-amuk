// SATRIA AMUK 3D — Game3D extends the 2D simulation (src/game.js) and replaces
// the entire presentation layer with Three.js: 3D world, character rigs, FX, camera.
import * as THREE from 'three';
import { Game } from '../game.js';
import { audio } from '../audio.js';
import { HEROES, FIELD, STAGE_W, STAGE_H } from '../data.js';
import { clamp, lerp, damp, easeInOut } from './kit.js';
import { createHero3D } from './models_heroes.js';
import { createGrunt3D, createBoss3D } from './models_bosses.js';
import { World3D } from './world3d.js';
import { ParticleSystem3D } from './fx_particles.js';
import { CombatFX3D } from './fx_combat.js';
import { UltimateFX3D } from './fx_ultimates.js';
import { Overlay3D } from './overlay3d.js';
import { createPickup3D, createDestructible3D } from './props3d.js';
import { createProjectile3D } from './projectiles3d.js';
import { Markers3D } from './markers3d.js';
import { ImpactFrames3D } from './impact_frames.js';

const yawOf = (facing2d) => Math.PI / 2 - facing2d;
const cnum = (c, fallback = 0xffffff) => {
  if (typeof c === 'number') return c;
  if (typeof c === 'string' && c[0] === '#') { const n = parseInt(c.slice(1), 16); return Number.isFinite(n) ? n : fallback; }
  return fallback;
};
const cnumArr = (arr) => (arr || []).map((c) => cnum(c));

export class Game3D extends Game {
  constructor(canvas, lore = {}, hooks = {}) {
    const dummy = document.createElement('canvas');
    super(dummy, lore, hooks);
    this.ready3 = false;
    this.canvas3 = canvas;
    this.init3D();
    this.ready3 = true;
    this.resize();
  }

  init3D() {
    const renderer = new THREE.WebGLRenderer({ canvas: this.canvas3, antialias: true, powerPreference: 'high-performance', alpha: false });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setClearColor(0x0b0808, 1);
    this.renderer3 = renderer;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(47, 16 / 9, 5, 8000);
    this.camera.position.set(1100, 560, 1500);
    this.camera.lookAt(1100, 80, 900);
    this.scene.add(this.camera);

    // overlay 2D canvas for floating combat text
    let fxCanvas = document.getElementById('fx-canvas');
    if (!fxCanvas) {
      fxCanvas = document.createElement('canvas');
      fxCanvas.id = 'fx-canvas';
      const layer = document.getElementById('game-layer') || document.body;
      const hud = document.getElementById('hud');
      if (hud && hud.parentNode === layer) layer.insertBefore(fxCanvas, hud);
      else layer.appendChild(fxCanvas);
    }
    fxCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;';
    const ctx = fxCanvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
    this.overlay3 = new Overlay3D(fxCanvas);
    this.fxCanvas = fxCanvas;

    this.world3 = new World3D(this.scene);
    this.heroRigs = {};
    this.heroRigsReady = false;
    this._gruntPools = { tikus: [], penjarah: [], perisai: [] };
    this._bossRig = null; this._bossRigRef = null;
    this._projRigs = new Map();
    this._pickupRigs = new Map();
    this._destrRigs = new Map();
    this._extraRigs = new Set();
    this.cam3 = { x: 1100, y: 560, z: 1500, lx: 1100, ly: 80, lz: 900 };
    this._dt3 = 0.016;
    this._perf = { calls: 0, tris: 0, fps: 0, frames: 0, t: 0 };
    // quality / mobile adaptation
    this.qualityMode = 'auto';
    this.isMobileMode = false;
    this._dprCap = 1.75;
    this.shakeEnabled = true;
    this._adaptiveScale = 1;
    this._fpsFrames = 0; this._fpsTime = 0; this._fpsWarm = 3.0; this._fps = 60;
    this.impact3 = null;
  }

  setQuality(quality = 'auto', mobile = false) {
    this.qualityMode = quality;
    this.isMobileMode = !!mobile || quality === 'low';
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    if (quality === 'low') this._dprCap = 1.0;
    else if (quality === 'high') this._dprCap = coarse ? 1.4 : 1.75;
    else this._dprCap = this.isMobileMode ? 1.25 : 1.75;
    this._adaptiveScale = 1;
    this.resize();
  }

  setInput(input) { this.input = input; }

  resize() {
    if (!this.ready3 || !this.renderer3) return;
    const c = this.canvas3;
    const w = c.clientWidth || window.innerWidth || 1280;
    const h = c.clientHeight || window.innerHeight || 720;
    if (w < 2 || h < 2) return;
    this.W = w; this.H = h;
    const base = Math.min(window.devicePixelRatio || 1, this._dprCap || 1.75);
    this.dpr = Math.max(0.6, base * (this._adaptiveScale || 1));
    this.renderer3.setPixelRatio(this.dpr);
    this.renderer3.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.overlay3) this.overlay3.resize(w, h, Math.max(1, Math.min(window.devicePixelRatio || 1, 2) * (this._adaptiveScale || 1)));
  }

  destroy() {
    super.destroy();
    try {
      this.clearStage3D();
      if (this.world3) this.world3.unload();
      if (this.renderer3) this.renderer3.dispose();
      if (this.overlay3 && this.overlay3.dispose) this.overlay3.dispose();
    } catch (e) { console.warn('destroy3d', e); }
  }

  // ---------------- 3D stage lifecycle ----------------
  ensureHeroRigs() {
    if (this.heroRigsReady) return;
    for (const id of ['lodaya', 'kenari', 'baruna']) {
      try {
        const rig = createHero3D(id);
        rig.group.visible = false;
        this.scene.add(rig.group);
        this.heroRigs[id] = rig;
      } catch (e) { console.warn('hero rig failed', id, e); }
    }
    this.heroRigsReady = true;
  }

  disposeRig(rig) {
    if (!rig) return;
    try {
      if (rig.group && rig.group.parent) rig.group.parent.remove(rig.group);
      if (rig.dispose) rig.dispose();
    } catch (e) { /* ignore */ }
  }

  clearStage3D() {
    // pooled grunts
    for (const kind of Object.keys(this._gruntPools)) {
      for (const rig of this._gruntPools[kind]) this.disposeRig(rig);
      this._gruntPools[kind] = [];
    }
    if (this._bossRig) { this.disposeRig(this._bossRig); this._bossRig = null; this._bossRigRef = null; }
    if (this._projRigs) { for (const rig of this._projRigs.values()) this.disposeRig(rig); this._projRigs.clear(); }
    if (this._pickupRigs) { for (const rig of this._pickupRigs.values()) this.disposeRig(rig); this._pickupRigs.clear(); }
    if (this._destrRigs) { for (const rig of this._destrRigs.values()) this.disposeRig(rig); this._destrRigs.clear(); }
    for (const rig of this._extraRigs || []) this.disposeRig(rig);
    if (this._extraRigs) this._extraRigs.clear();
    // FX managers
    try { if (this.combatFx3) this.combatFx3.dispose(); } catch (e) { /* ignore */ }
    try { if (this.ultFx3) this.ultFx3.dispose(); } catch (e) { /* ignore */ }
    try { if (this.particles3) this.particles3.dispose(); } catch (e) { /* ignore */ }
    try { if (this.markers3) this.markers3.dispose(); } catch (e) { /* ignore */ }
    try { if (this.impact3) this.impact3.dispose(); } catch (e) { /* ignore */ }
    this.combatFx3 = null; this.ultFx3 = null; this.particles3 = null; this.markers3 = null; this.impact3 = null;
    if (this.overlay3) this.overlay3.clearAll();
  }

  prepareStage3D(stageId) {
    this.clearStage3D();
    this.world3.load(stageId);
    this.ensureHeroRigs();
    for (const id of Object.keys(this.heroRigs)) this.heroRigs[id].group.visible = false;
    const particleMax = this.qualityMode === 'low' ? 620 : this.isMobileMode ? 860 : 1400;
    this.particles3 = new ParticleSystem3D(this.scene, { max: particleMax });
    this.combatFx3 = new CombatFX3D(this.scene, this.particles3);
    this.ultFx3 = new UltimateFX3D(this.scene, this.particles3);
    try { this.markers3 = new Markers3D(this.scene); } catch (e) { console.warn('markers init', e); this.markers3 = null; }
    try { this.impact3 = new ImpactFrames3D(this.scene); } catch (e) { console.warn('impact init', e); this.impact3 = null; }
    if (this.overlay3) this.overlay3.clearAll();
  }

  startStage(stageId, opts = {}) {
    this.prepareStage3D(stageId);
    super.startStage(stageId, opts);
    // mobile / low quality horde cap (keeps 60fps on phones)
    if (this.isMobileMode && this.stage && !this.stage.bossRush) {
      const cap = this.qualityMode === 'low' ? 26 : 34;
      this.stage.maxAlive = Math.min(this.stage.maxAlive, cap);
      const maxInitial = cap + 2;
      if (this.enemies.length > maxInitial) {
        let removed = 0;
        for (let i = maxInitial; i < this.enemies.length; i++) {
          if (!this.enemies[i].isBoss) { this.enemies[i].dead = true; removed++; }
        }
        this.spawned = Math.max(0, this.spawned - removed);
      }
    }
    // snap 3D camera to the freshly spawned player
    this.snapCam3();
    if (this.world3 && this.world3.meta && this.world3.meta.update) this.world3.update(0, this.time);
  }

  snapCam3() {
    const p = this.player;
    const c = this.cam3;
    c.x = p.x; c.y = 486; c.z = p.y + 438; c.lx = p.x; c.ly = 82; c.lz = p.y - 95;
    this.camera.position.set(c.x, c.y, c.z);
    this.camera.lookAt(c.lx, c.ly, c.lz);
  }

  // ---------------- rigs ----------------
  acquireGruntRig(kind, variant) {
    const pool = this._gruntPools[kind] || (this._gruntPools[kind] = []);
    let rig = pool.find((r) => !r.userData.inUse);
    if (!rig) {
      rig = createGrunt3D(kind, variant % 3, { lod: 'low' });
      rig.userData = rig.userData || {};
      rig.userData.inUse = false;
      this.scene.add(rig.group);
      pool.push(rig);
    }
    rig.userData.inUse = true;
    rig.group.visible = true;
    return rig;
  }

  releaseGruntRig(e) {
    if (!e.rig) return;
    e.rig.userData.inUse = false;
    e.rig.group.visible = false;
    e.rig.group.position.set(0, -500, 0);
    e.rig = null;
  }

  addEnemy(kind, x, y, opts = {}) {
    const e = super.addEnemy(kind, x, y, opts);
    if (!e) return e;
    try {
      const rig = this.acquireGruntRig(kind, e.variant || 0);
      e.rig = rig;
      rig.group.position.set(e.x, 0, e.y);
      rig.group.rotation.y = Math.PI;
    } catch (err) { if (!this._warnedGrunt) { this._warnedGrunt = true; console.warn('grunt rig failed', kind, err); } }
    return e;
  }

  // ---------------- Basara-style feel hooks ----------------
  kickFov(deg) { if (this.cam3) this.cam3.kick = Math.max(this.cam3.kick || 0, deg); }

  tryDash(mv) {
    const ok = super.tryDash(mv);
    if (ok) {
      this.kickFov(2.6); this.addShake(2.2); this.punchZoom(0.012);
      if (this.particles3) {
        const p = this.player, c = HEROES[this.activeId].glow;
        this.particles3.burst(p.x, 26, p.y, { type: 'smoke', count: 5, colors: [0xd9c2a0, 0xb7a184, 0x9d8a70], speed: 170, size: 26, life: 0.4, gravity: -10, up: 30, spread: 0.9 });
        this.particles3.burst(p.x, 54, p.y, { type: 'spark', count: 7, colors: [cnum(c, 0xffd24a), 0xffffff], speed: 260, size: 4.5, life: 0.24, gravity: 0, up: 30, spread: 0.8 });
      }
    }
    return ok;
  }

  startAttack(kind, source, mv) {
    const ok = super.startAttack(kind, source, mv);
    if (ok && kind === 'heavy') {
      this.kickFov(3.4); this.addShake(4);
      const p = this.player, c = HEROES[this.activeId].glow;
      if (this.combatFx3) this.combatFx3.ring({ x: p.x, z: p.y, r: 18, maxR: 82, color: cnum(c, 0xffd24a), width: 7, life: 0.28, y: 4 });
      if (this.particles3) this.particles3.burst(p.x, 40, p.y, { type: 'spark', count: 8, colors: [cnum(c, 0xffd24a), 0xffffff], speed: 280, size: 4.8, life: 0.26, gravity: 60, up: 60, spread: 0.9 });
    }
    return ok;
  }

  performSwitch(nextId, forced = false) {
    const prev = this.activeId;
    super.performSwitch(nextId, forced);
    if (this.activeId !== prev) {
      this.kickFov(4.6);
      if (this.impact3) { try { this.impact3.switchBurst({ x: this.player.x, z: this.player.y, color: cnum(HEROES[nextId].glow, 0xffd24a) }); } catch (e) { /* ignore */ } }
    }
  }

  spawnBoss(kind) {
    // Underlings scatter in a puff of ink smoke so boss duels stay readable in 3D.
    for (const e of this.enemies) {
      if (!e.isBoss && !e.dead) {
        e.dead = true;
        if (this.particles3) this.particles3.burst(e.x, 34, e.y, { type: 'smoke', count: 5, colors: [0x2a1c16, 0x6b4a36, 0xd9b98a], speed: 170, size: 32, life: 0.5, gravity: -20, up: 70, spread: 0.8 });
      }
    }
    super.spawnBoss(kind);
    if (this.boss) this.attachBossRig(this.boss);
  }

  attachBossRig(e) {
    if (this._bossRig) { this.disposeRig(this._bossRig); this._bossRig = null; }
    try {
      const rig = createBoss3D(e.kind);
      rig.group.position.set(e.x, 0, e.y);
      rig.group.rotation.y = Math.atan2(e.facingX || 0, e.facingY || -1);
      this.scene.add(rig.group);
      e.rig = rig;
      this._bossRig = rig; this._bossRigRef = e;
    } catch (err) { console.warn('boss rig failed', e.kind, err); }
  }

  triggerPhase2(e) {
    super.triggerPhase2(e);
    this.attachBossRig(e);
    this.kickFov(6.5);
  }

  killBoss(e) {
    super.killBoss(e);
    this.kickFov(7.5);
  }

  // ---------------- FX adapters ----------------
  addFx(fx) {
    if (!fx) return;
    const type = fx.type;
    // hazard logic lives in Game (damage + timing) — mirror visuals into 3D.
    if (type === 'pillar') {
      super.addFx(fx);
      if (this.combatFx3) this.combatFx3.pillar({ x: fx.x, z: fx.y, r: fx.r, delay: fx.delay, color: 0xffb13b });
      return;
    }
    if (type === 'laser') {
      super.addFx(fx);
      if (this.combatFx3) this.combatFx3.laser({ x: fx.x, z: fx.y, angle0: yawOf(fx.angle0), angle1: yawOf(fx.angle1), dur: fx.dur, activeFrom: fx.activeFrom, width: fx.width, len: fx.len, color: cnum(fx.color, 0xffd24a) });
      return;
    }
    if (!this.combatFx3 || !this.particles3) return;
    const col = cnum(fx.color, 0xffd24a);
    switch (type) {
      case 'zone':
        this.combatFx3.zone({ shape: fx.shape, x: fx.x, z: fx.y, r: fx.r, arc: fx.arc, len: fx.len, width: fx.width, angle: yawOf(fx.angle || 0), color: col, dur: fx.dur || 0.8 });
        break;
      case 'slash': {
        const st = this.mapSlashStyle(fx.style);
        this.combatFx3.slash({
          x: fx.x, z: fx.y, y: 14, angle: yawOf(fx.angle || 0), arc: fx.arc, reach: fx.reach, color: col,
          sweep: fx.sweep || 1, style: st, life: fx.life || 0.22,
        });
        if (st === 'heavy' && this.impact3) {
          const hx = fx.x + Math.cos(fx.angle || 0) * Math.min(90, (fx.reach || 130) * 0.55);
          const hz = fx.y + Math.sin(fx.angle || 0) * Math.min(90, (fx.reach || 130) * 0.55);
          try { this.impact3.hit({ x: hx, y: 74, z: hz + 16, color: col, crit: false, heavy: true, big: true }); } catch (err) { /* ignore */ }
        }
        break;
      }
      case 'lineslash':
        this.combatFx3.lineslash({
          x: fx.x, z: fx.y, y: 14, angle: yawOf(fx.angle || 0), len: fx.len, width: fx.width, color: col,
          style: fx.style === 'phoenix' ? 'heavy' : (fx.style || 'thrust'), life: Math.max(0.22, fx.life || 0.24),
        });
        break;
      case 'ring':
        if ((fx.maxR || 0) >= 260) this.kickFov(2.6);
        this.combatFx3.ring({ x: fx.x, z: fx.y, r: fx.r, maxR: fx.maxR, color: col, width: fx.width || 8, life: fx.life || 0.34, y: 5 });
        break;
      case 'flash':
        if ((fx.r || 0) >= 180) this.kickFov(3.2);
        this.combatFx3.flash({ x: fx.x, y: 70, z: fx.y + 24, r: fx.r || 90, color: col, life: fx.life || 0.22 });
        break;
      case 'puff':
        this.particles3.burst(fx.x, 30, fx.y, { type: 'smoke', count: 9, colors: [0x2a1c16, 0x5c4230, 0x9b7a5a], speed: Math.max(90, (fx.size || 80) * 1.1), size: Math.max(20, (fx.size || 80) * 0.42), life: Math.max(0.38, fx.life || 0.45), gravity: -20, up: 60, spread: 0.9 });
        break;
      case 'muzzle':
        this.combatFx3.flash({ x: fx.x, y: 46, z: fx.y + 20, r: fx.kind === 'sunArrow' ? 70 : 44, color: col, life: 0.16 });
        break;
      case 'charge':
        this.combatFx3.ring({ x: fx.x, z: fx.y, r: 22, maxR: 75, color: col, width: 5, life: 0.28, y: 4 });
        break;
      case 'spark':
        this.combatFx3.flash({ x: fx.x, y: 62, z: fx.y + 24, r: 46, color: col, life: 0.18 });
        break;
      case 'ghost':
        if (this.particles3) {
          this.particles3.burst(fx.x, 56, fx.y, { type: 'ember', count: 2, colors: [col, 0xffffff], speed: 40, size: 5.5, life: 0.26, gravity: 0, up: 34, spread: 0.5 });
        }
        break;
      case 'ghostBoss':
        break;
      case 'tiger':
        this.kickFov(5.2);
        if (this.ultFx3) this.ultFx3.tiger({ x: fx.x, z: fx.y, angle: yawOf(fx.angle || 0), life: fx.life || 1.0, scale: fx.scale || 1 });
        break;
      case 'phoenix':
        this.kickFov(4.6);
        if (this.ultFx3) this.ultFx3.phoenix({ x: fx.x, z: fx.y, angle: yawOf(fx.angle || 0), life: fx.life || 1.05 });
        break;
      case 'tsunami':
        this.kickFov(4.8);
        if (this.ultFx3) this.ultFx3.tsunami({ x: fx.x, z: fx.y, angle: yawOf(fx.angle || 0), len: fx.len, width: fx.width, life: fx.life || 0.8, reverse: false });
        break;
      case 'lightning':
        this.kickFov(3.4);
        if (this.ultFx3) this.ultFx3.lightning({ x: fx.x, z: fx.y, life: fx.life || 0.42, delay: fx.delay || 0, seed: fx.seed || 1, color: col });
        break;
      case 'arrowRain':
        this.particles3.burst(fx.x, 0, fx.y, { type: 'rainarrow', count: 3, colors: [col, 0xfff6e0, col], speed: 0, size: 16, life: (fx.life || 0.45) + 0.12, delay: fx.delay || 0, gravity: 0, up: 0, spread: 0.04 });
        break;
      default:
        break;
    }
  }

  mapSlashStyle(style) {
    switch (style) {
      case 'claw': return 'claw';
      case 'spin': return 'spin';
      case 'enemy': return 'enemy';
      case 'kick': return 'kick';
      case 'heavy': return 'heavy';
      case 'switch': return 'heavy';
      default: return 'slash';
    }
  }

  spawnHitSparks(x, y, color, count = 6, crit = false) {
    if (!this.particles3) return;
    this.particles3.burst(x, 62, y, { type: 'spark', count: crit ? count + 5 : count + 2, colors: [cnum(color, 0xffd24a), 0xffffff, cnum(color, 0xffd24a)], speed: crit ? 560 : 430, size: crit ? 5.6 : 4.4, life: 0.26, gravity: 540, up: 160, spread: 1 });
    if (this.combatFx3) this.combatFx3.flash({ x, y: crit ? 74 : 58, z: y + 18, r: crit ? 64 : 34, color: crit ? 0xffe27a : cnum(color, 0xffd24a), life: crit ? 0.16 : 0.09 });
    if (this.impact3 && (crit || Math.random() < 0.42)) {
      try { this.impact3.hit({ x, y: crit ? 82 : 66, z: y + 14, color: cnum(color, 0xffd24a), crit, heavy: false, big: crit }); } catch (err) { /* ignore */ }
    }
  }

  spawnBurst(x, y, count, colors, opts = {}) {
    if (!this.particles3) return;
    let type = opts.type === 'dot' ? 'dot' : 'spark';
    if (opts.type === 'bubble') type = 'bubble';
    else if (opts.type === 'ember') type = 'ember';
    else if (opts.type === 'paper') type = 'paper';
    else if (opts.type === 'spark' || opts.type === 'star') type = 'spark';
    this.particles3.burst(x, (opts.z !== undefined ? opts.z : 20) + 36, y, {
      count: Math.max(3, Math.round(count * 0.72)), colors: cnumArr(colors), speed: (opts.speed || 380) * 1.1, size: (opts.size || 5) * (type === 'dot' ? 0.5 : 0.95), life: 0.5,
      gravity: opts.grav !== undefined ? opts.grav : 470, up: 165, type, spread: 1,
    });
  }

  spawnDust(x, y, n = 2) {
    if (!this.particles3) return;
    this.particles3.burst(x, 10, y, { type: 'smoke', count: Math.max(2, n), colors: [0xd9c2a0, 0xb7a184, 0x9d8a70], speed: 110, size: 28, life: 0.5, gravity: -20, up: 36, spread: 0.8 });
  }

  addParticle(p) {
    if (!p || !this.particles3) return;
    const col = cnum(p.color, 0xffe27a);
    if (p.type === 'paper') {
      this.particles3.burst(p.x, 54, p.y, { type: 'paper', count: 1, colors: [col, 0xe9f5d0, 0xffd24a], speed: 190, size: (p.size || 12) * 1.25, life: Math.max(0.7, p.life || 0.9), gravity: 280, up: 250, spread: 1 });
    } else if (p.type === 'debris') {
      this.particles3.burst(p.x, 44, p.y, { type: 'debris', count: 1, colors: [col, 0x9a6a3a, 0x5e3a1f], speed: 300, size: p.size || 8, life: 0.7, gravity: 900, up: 260, spread: 1 });
    }
  }

  addFloater(x, y, text, color = '#fff7e8', opts = {}) {
    if (!this.overlay3) return;
    const str = String(text);
    const crit = !!opts.crit;
    const special = str.startsWith('+') || str.includes('ES TEH') || str.includes('NGAMUK') || str.includes('TAMENG') || str.includes('SEMANGAT');
    if (!crit && !special && this.overlay3.count() > 24) return;
    const raw = opts.size || 18;
    const size = crit ? Math.min(23, raw) : clamp(raw * 0.78, 11, 17);
    this.overlay3.addFloater({
      text: str, x, y: 108, z: y - 8, color,
      size, life: Math.min(0.72, opts.life || 0.56), rise: (opts.rise || 46) * 1.05, crit,
    });
  }

  // ---------------- update ----------------
  update(rawDt) {
    this._dt3 = Math.min(0.05, Math.max(0.0001, rawDt || 0.016));
    // adaptive resolution governor (auto / mobile): steps DPR down if FPS drops below 40
    if (this._fpsWarm > 0) { this._fpsWarm -= this._dt3; }
    else {
      this._fpsFrames++; this._fpsTime += this._dt3;
      if (this._fpsTime >= 2.4) {
        const fps = this._fpsFrames / this._fpsTime;
        this._fps = fps; this._perf.fps = Math.round(fps);
        this._fpsFrames = 0; this._fpsTime = 0;
        if (fps < 40 && this._adaptiveScale > 0.66) {
          this._adaptiveScale = Math.max(0.66, this._adaptiveScale - 0.17);
          this.resize();
        } else if (fps > 57.5 && !this.isMobileMode && this.qualityMode !== 'low' && this._adaptiveScale < 1) {
          this._adaptiveScale = Math.min(1, this._adaptiveScale + 0.17);
          this.resize();
        }
      }
    }
    super.update(rawDt);
    this.update3D(this._dt3);
  }

  killEnemy(e, meta) {
    super.killEnemy(e, meta);
    this.addShake(2.4);
    if (this.impact3) { try { this.impact3.kill({ x: e.x, z: e.y, color: 0xffd24a }); } catch (err) { /* ignore */ } }
    if (this.combatFx3 && Math.random() < 0.45) this.combatFx3.flash({ x: e.x, y: 58, z: e.y + 16, r: 36, color: 0xffe27a, life: 0.1 });
    // multi-kill slow-mo (Basara-style "boncos" beat)
    const win = 0.44;
    if (this.time - (this._killWinT ?? -9) > win) { this._killWinT = this.time; this._killN = 0; }
    this._killN = (this._killN || 0) + 1;
    if (this._killN >= 3) {
      this._killWinT = -9; this._killN = 0;
      this.triggerSlowmo(0.22, 0.34); this.punchZoom(0.03); this.addShake(7); this.flash = Math.max(this.flash, 0.22);
      if (this.combatFx3) this.combatFx3.ring({ x: this.player.x, z: this.player.y, r: 40, maxR: 270, color: 0xffd24a, width: 10, life: 0.32, y: 5 });
      try { audio.sfx('rankUp', { volume: 0.5 }); audio.sfx('gong', { volume: 0.26 }); } catch (e) { /* ignore */ }
      if (this.hooks.onKillStreak) this.hooks.onKillStreak({ combo: this.combo });
    }
  }

  update3D(dt) {
    // fx managers — freeze-frame during hitstop for crunchy Basara impacts
    const fxDt = this.hitstop > 0 ? dt * 0.1 : dt;
    try { if (this.particles3) this.particles3.update(fxDt, this.time); } catch (e) { if (!this._warnP) { this._warnP = true; console.warn('particles', e); } }
    try { if (this.combatFx3) this.combatFx3.update(fxDt, this.time); } catch (e) { if (!this._warnC) { this._warnC = true; console.warn('combatFx', e); } }
    try { if (this.ultFx3) this.ultFx3.update(fxDt, this.time); } catch (e) { if (!this._warnU) { this._warnU = true; console.warn('ultFx', e); } }
    try { if (this.impact3) this.impact3.update(fxDt, this.time); } catch (e) { /* ignore */ }
    if (this.overlay3) this.overlay3.update(dt);
    if (this.world3) this.world3.update(dt, this.time);

    // cleanup dead rigs
    for (const e of this.enemies) {
      if (e.dead && e.rig) {
        if (e.isBoss) {
          if (this._bossRig === e.rig) { this.disposeRig(e.rig); this._bossRig = null; this._bossRigRef = null; }
          e.rig = null;
        } else this.releaseGruntRig(e);
      }
    }
    if (this._bossRigRef && (this._bossRigRef.dead || this._bossRigRef.hp <= 0)) {
      if (this.state === 'finishing') { /* keep visible until explosion fade? hide once finishing */ }
    }
    for (const d of this.destructibles || []) {
      if (d.dead && this._destrRigs && this._destrRigs.has(d)) {
        this.disposeRig(this._destrRigs.get(d)); this._destrRigs.delete(d);
      }
    }
    for (const [pk, rig] of this._pickupRigs || []) {
      if (pk.dead || pk.t > 17) { this.disposeRig(rig); this._pickupRigs.delete(pk); }
    }
    for (const [pr, rig] of this._projRigs || []) {
      if (pr.dead || pr.life <= 0) { this.disposeRig(rig); this._projRigs.delete(pr); }
    }
  }

  // ---------------- camera & render ----------------
  updateCam3(dt) {
    const p = this.player, c = this.cam3;
    const boss = this.boss && !this.boss.dead ? this.boss : null;
    const narrow = this.W / Math.max(1, this.H) < 1.15;
    const cb = narrow ? 1.28 : 1; // pull camera back on narrow / portrait viewports
    const lookAheadX = clamp(p.vx * 0.16, -45, 45), lookAheadZ = clamp(p.vy * 0.12, -34, 34);
    let lookX = p.x + lookAheadX, lookZ = p.y - 86 + lookAheadZ;
    if (boss) {
      const k = boss.kind === 'raksasa' ? 0.2 : 0.15;
      lookX += (boss.x - p.x) * k;
      lookZ += (boss.y - p.y) * k - (boss.kind === 'raksasa' ? 28 : 0);
    }
    let desX = p.x + lookAheadX * 0.45, desY = 486 * cb, desZ = p.y + 438 * cb;
    let lookY = 82 + (boss && boss.kind === 'raksasa' ? 42 : 0);
    let k1 = 1 - Math.exp(-dt * 4.6), k2 = 1 - Math.exp(-dt * 5.6);
    // cinematic adjustments: ultimate push-in, boss phase-2 reveal, victory/defeat framing
    if (p.ult) {
      desY = 432 * cb; desZ = p.y + 376 * cb; lookZ -= 26; k1 = 1 - Math.exp(-dt * 7.5);
    } else if (this.state === 'finishing') {
      desY = 398 * cb; desZ = p.y + 342 * cb; lookZ = p.y - 30; lookX = p.x; lookY = 92; k1 = 1 - Math.exp(-dt * 2.6); k2 = 1 - Math.exp(-dt * 3.2);
    } else if (this.state === 'defeat') {
      desY = 540 * cb; desZ = p.y + 520 * cb; lookY = 96; k1 = 1 - Math.exp(-dt * 1.8);
    } else if (boss && boss.state === 'phase') {
      lookX = lerp(p.x, boss.x, 0.65); lookZ = lerp(p.y - 90, boss.y, 0.65); lookY = 150; desY = 540 * cb; desZ = p.y + 530 * cb; desX = lerp(p.x, boss.x, 0.35); k1 = 1 - Math.exp(-dt * 4.0); k2 = 1 - Math.exp(-dt * 4.6);
    }
    c.x = lerp(c.x, desX, k1); c.y = lerp(c.y, desY, k1); c.z = lerp(c.z, desZ, k1);
    c.lx = lerp(c.lx, lookX, k2); c.ly = lerp(c.ly, lookY, k1 * 0.85); c.lz = lerp(c.lz, lookZ, k2);

    const sh = this.shakeEnabled === false ? 0 : (this.cam.shake || 0);
    const sx = sh ? (Math.sin(this.time * 97 + 1.3) * sh + Math.sin(this.time * 61) * sh * 0.4) * 2.0 : 0;
    const sy = sh ? (Math.cos(this.time * 83) * sh + Math.cos(this.time * 53 + 0.4) * sh * 0.4) * 1.6 : 0;
    const sz = sh ? Math.sin(this.time * 71 + 0.6) * sh * 1.3 : 0;
    this.camera.position.set(c.x + sx, c.y + sy, c.z + sz);
    this.camera.lookAt(c.lx + sx * 0.4, c.ly + sy * 0.4, c.lz);
    if (sh > 0.1) this.camera.rotation.z += -sx * 0.0009;
    const zoom = 1 + (this.cam.punch || 0);
    c.kick = damp(c.kick || 0, 0, 7.5, dt);
    const fov = 47 * zoom + (c.kick || 0) + (narrow ? 8 : 0);
    if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
  }

  render() {
    if (!this.ready3 || !this.renderer3) return;
    const dt = this._dt3 || 0.016, t = this.time;
    this.updateCam3(dt);

    // ----- hero rigs -----
    const id = this.activeId, p = this.player, dtR = dt;
    for (const hid of Object.keys(this.heroRigs)) {
      const rig = this.heroRigs[hid];
      if (hid !== id) { rig.group.visible = false; continue; }
      const anim = { state: 'idle', t, time: t, moveT: p.moveT, attackKind: 'light', attackStep: 0, attackT: 0 };
      let lift = 0;
      if (this.downAnim > 0 || this.state === 'defeat') anim.state = 'down';
      else if (p.ult) { anim.state = 'ult'; anim.t = p.ult.t; lift = 9 + Math.sin(t * 6) * 3; }
      else if (p.dash) { anim.state = 'dash'; anim.t = p.dash.t; }
      else if (p.attack) {
        anim.state = p.attack.kind === 'heavy' ? 'heavy' : 'attack';
        anim.attackKind = p.attack.kind; anim.attackStep = p.attack.step;
        anim.attackT = clamp(p.attack.t / p.attack.stepDef.dur, 0, 1); anim.t = p.attack.t;
      } else if (p.hurtT > 0) { anim.state = 'hit'; anim.t = p.hurtT; }
      else if (this.state === 'finishing') anim.state = 'victory';
      else if (p.moving) anim.state = 'run';
      try { rig.update(anim, dtR, t); } catch (e) { if (!this._warnH) { this._warnH = true; console.warn('hero update', e); } }
      rig.group.position.set(p.x, lift, p.y);
      rig.group.rotation.y = yawOf(p.facing);
      const blink = p.invuln > 0 && !p.dash && !p.ult && this.downAnim <= 0 && this.state === 'playing';
      rig.group.visible = !(blink && Math.sin(t * 42) < -0.15);
    }

    // ----- enemies & bosses -----
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.isBoss) {
        if (!e.rig) continue;
        const g = e.rig.group;
        g.position.set(e.x, 0, e.y);
        g.rotation.y = Math.atan2(e.facingX || 0, e.facingY || -1);
        g.visible = !e.hidden;
        const bhf = clamp(e.hitFlash || 0, 0, 1);
        if (bhf > 0.35) g.position.x += Math.sin(t * 90) * 3.2 * bhf;
        g.scale.setScalar(1 + 0.03 * bhf);
        try { e.rig.update(e, t, dtR); } catch (err) { if (!this._warnB) { this._warnB = true; console.warn('boss update', err); } }
      } else if (e.rig) {
        const g = e.rig.group;
        g.position.set(e.x, e.launched ? (e.z || 0) : 0, e.y);
        g.rotation.y = Math.atan2(e.facingX || 0, e.facingY || 1);
        const sc = e.spawnT > 0 ? 0.82 + 0.18 * (1 - clamp(e.spawnT / 0.55, 0, 1)) : 1;
        const hf = clamp(e.hitFlash || 0, 0, 1);
        g.scale.set(sc * (1 + 0.13 * hf), sc * (1 - 0.11 * hf), sc * (1 + 0.13 * hf));
        g.visible = true;
        try { e.rig.update(e, t, dtR); } catch (err) { if (!this._warnG) { this._warnG = true; console.warn('grunt update', err); } }
      }
    }

    // ----- destructibles -----
    for (const d of this.destructibles || []) {
      if (d.dead) continue;
      let rig = this._destrRigs.get(d);
      if (!rig) {
        try { rig = createDestructible3D(d.type); rig.group.position.set(d.x, 0, d.y); this.scene.add(rig.group); this._destrRigs.set(d, rig); } catch (e) { if (!this._warnD) { this._warnD = true; console.warn('destr rig', e); } continue; }
      }
      try { if (rig.update) rig.update(dtR, t, { hitFlash: d.hitFlash || 0, hpRatio: clamp(d.hp / d.maxHp, 0, 1) }); } catch (e) { /* ignore */ }
    }

    // ----- pickups -----
    for (const pk of this.pickups) {
      if (pk.dead) continue;
      let rig = this._pickupRigs.get(pk);
      if (!rig) {
        try { rig = createPickup3D(pk.type); rig.group.position.set(pk.x, 0, pk.y); this.scene.add(rig.group); this._pickupRigs.set(pk, rig); } catch (e) { continue; }
      }
      rig.group.position.set(pk.x, 0, pk.y);
      try { if (rig.update) rig.update(dtR, t + (pk.phase || 0)); } catch (e) { /* ignore */ }
    }

    // ----- projectiles -----
    const PROJ_Y = { arrow: 34, fireArrow: 36, sunArrow: 44, waterWave: 42, amplop: 46, goldbar: 40, suap: 48 };
    for (const pr of this.projectiles) {
      if (pr.dead) continue;
      let rig = this._projRigs.get(pr);
      if (!rig) {
        try { rig = createProjectile3D(pr.kind); this.scene.add(rig.group); this._projRigs.set(pr, rig); } catch (e) { continue; }
      }
      rig.group.position.set(pr.x, PROJ_Y[pr.kind] || 36, pr.y);
      rig.group.rotation.y = Math.atan2(pr.vx, pr.vy);
      try { if (rig.update) rig.update(dtR, t); } catch (e) { /* ignore */ }
    }

    // ----- ground readability markers -----
    if (this.markers3) {
      try {
        let targetData = null;
        const tgt = this.state === 'playing' || this.state === 'finishing' ? this.nearestTarget(p.x, p.y, 620) : null;
        if (tgt && tgt !== this.boss) targetData = { x: tgt.x, z: tgt.y, color: tgt.kind === 'perisai' ? 0xffb13b : 0xffd24a, isBoss: false, height: tgt.height || 76 };
        const b = this.boss && !this.boss.dead && this.boss.state !== 'dead' && !this.boss.hidden ? this.boss : null;
        const bossData = b ? { x: b.x, z: b.y, radius: b.radius, phase: b.phase, exposed: (b.exposedT || 0) > 0 } : null;
        if (b) targetData = { x: b.x, z: b.y, color: 0xff5c3d, isBoss: true, height: b.height || 140 };
        let atkData = null;
        if (p.attack && p.attack.stepDef) {
          const sd = p.attack.stepDef, h = sd.hits && sd.hits[0];
          let reach = 120, arc = 1.8;
          if (h) {
            if (h.type === 'arc') { reach = h.reach; arc = h.arc; }
            else if (h.type === 'circle') { reach = h.reach; arc = Math.PI * 2; }
            else if (h.type === 'line') { reach = h.reach; arc = 0.95; }
            else if (h.type === 'projectile') { reach = 190; arc = 0.72; }
          }
          atkData = { x: p.x, z: p.y, angle: yawOf(p.facing), reach: Math.min(225, reach), arc, color: cnum(HEROES[this.activeId].glow), life: clamp(1 - p.attack.t / sd.dur, 0.15, 1) };
        }
        this.markers3.update(dt, t, {
          player: { x: p.x, z: p.y, color: cnum(HEROES[this.activeId].color), dash: !!p.dash, ult: !!p.ult },
          target: targetData, boss: bossData, attack: atkData,
        });
      } catch (e) { if (!this._warnM) { this._warnM = true; console.warn('markers update', e); } }
    }

    this.renderer3.render(this.scene, this.camera);
    if (this.overlay3) { try { this.overlay3.render(this.camera, t); } catch (e) { if (!this._warnO) { this._warnO = true; console.warn('overlay render', e); } } }
    const info = this.renderer3.info;
    this._perf.calls = info.render.calls; this._perf.tris = info.render.triangles;
  }
}
