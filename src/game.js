// SATRIA AMUK — core game simulation & renderer.
import {
  HEROES, HERO_ORDER, ENEMY_TYPES, BOSSES, STAGES, DEFAULT_MODS, UPGRADE_IDS,
  STAGE_W, STAGE_H, FIELD,
} from './data.js';
import { drawHero } from './art_heroes.js';
import { drawEnemy, getEnemyHeight } from './art_enemies.js';
import { drawFloor, STAGE_PROPS, drawProp, drawAmbient } from './art_world.js';
import { audio } from './audio.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const angDiff = (a, b) => {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

const DEFAULT_TIERS = [
  { min: 0, rank: 'C', text: '' },
  { min: 25, rank: 'B', text: 'MANTAP!' },
  { min: 60, rank: 'A', text: 'GACOR!' },
  { min: 120, rank: 'S', text: 'AMBYAR!' },
  { min: 220, rank: 'SS', text: 'TANPA AMPUN!' },
  { min: 350, rank: 'SSS', text: 'LEGENDA!' },
];

export class Game {
  constructor(canvas, lore = {}, hooks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.lore = lore || {};
    this.hooks = hooks || {};
    this.tiers = (this.lore.CALLOUTS && this.lore.CALLOUTS.comboTiers) || DEFAULT_TIERS;
    this.input = null;

    this.W = 1; this.H = 1; this.dpr = 1; this.baseZoom = 1;
    this.state = 'idle';
    this.time = 0;
    this.timeScale = 1;
    this.slowmo = 0; this.slowmoScale = 1;
    this.hitstop = 0;
    this.flash = 0;
    this.mode = 'campaign';
    this.stageId = 1;
    this.stage = { ...STAGES[1], bossRush: false };
    this.mods = { ...DEFAULT_MODS, taken: [] };
    this.team = {};
    this.activeId = 'lodaya';
    this.stats = this.freshStats();
    this.combo = 0; this.comboTimer = 0; this.rankIdx = 0; this.comboWindow = 1.8;
    this.switchCd = 0; this.downAnim = 0; this.autoSwitch = null;
    this.boss = null; this.bossSpawned = false; this.bossDelay = undefined; this.quotaKills = 0; this.spawned = 0; this.spawnTimer = 0;
    this.finishTimer = 0; this.finishSent = false; this.defeatTimer = 0; this.defeatSent = false;
    this.ultFx = null;
    this.calloutSeq = 0;
    this.lastHurtToast = -99; this.lastUltDenied = -99; this.lastDashDenied = -99; this.lastSwitchDenied = -99;
    this.lastKillQuip = -99;
    this.cam = { x: STAGE_W / 2, y: STAGE_H / 2, shake: 0, punch: 0, sx: 0, sy: 0 };
    this.player = this.makePlayer(STAGE_W / 2, STAGE_H * 0.7);
    this.enemies = []; this.projectiles = []; this.fx = []; this.particles = []; this.floaters = []; this.pickups = []; this.destructibles = [];
    this.grid = new Map();
    this.initialized = false;
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.resize();
  }

  destroy() { window.removeEventListener('resize', this._onResize); }
  setInput(input) { this.input = input; }
  setLore(lore) {
    this.lore = lore || {};
    this.tiers = (this.lore.CALLOUTS && this.lore.CALLOUTS.comboTiers) || DEFAULT_TIERS;
  }
  freshStats() {
    return { time: 0, kills: 0, score: 0, coins: 0, maxCombo: 0, damageTaken: 0, ultsUsed: 0, switches: 0, bossesDown: 0 };
  }
  makePlayer(x, y) {
    return {
      x, y, vx: 0, vy: 0, fx: 1, fy: 0, fxSign: 1, back: false, facing: -Math.PI / 2,
      radius: 25, moveT: 0, moving: false, invuln: 0, hurtT: 0,
      attack: null, buffer: null, dash: null, ult: null,
      heavyArmor: 0, ghostT: 0,
    };
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth || 1280;
    const h = this.canvas.clientHeight || window.innerHeight || 720;
    if (w < 2 || h < 2) return;
    this.W = w; this.H = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.baseZoom = clamp(Math.max(w / 1400, h / 810), 0.72, 2.2);
  }

  // ============================== RUN / STAGE LIFECYCLE ==============================
  startRun(heroId, mode = 'campaign') {
    this.mode = mode;
    this.activeId = HEROES[heroId] ? heroId : 'lodaya';
    this.mods = { ...DEFAULT_MODS, taken: [] };
    this.team = {};
    for (const id of HERO_ORDER) {
      const def = HEROES[id];
      this.team[id] = {
        hp: def.hp, maxHp: def.hp, musou: mode === 'bossrush' ? 45 : 0, alive: true,
        dashCharges: def.dashMax, dashCd: 0, heavyCd: 0,
      };
    }
    this.stats = this.freshStats();
    this.bossRushRun = mode === 'bossrush';
  }

  applyUpgrade(id) {
    if (!UPGRADE_IDS.includes(id) || this.mods.taken.includes(id)) return false;
    this.mods.taken.push(id);
    const m = this.mods;
    switch (id) {
      case 'dmg': m.dmgMult *= 1.25; break;
      case 'hp':
        m.hpMult *= 1.3;
        for (const hid of HERO_ORDER) {
          const hs = this.team[hid];
          const oldMax = hs.maxHp;
          hs.maxHp = Math.round(HEROES[hid].hp * m.hpMult);
          if (hs.alive) hs.hp = Math.min(hs.maxHp, hs.hp + Math.round(hs.maxHp * 0.35));
        }
        break;
      case 'musou': m.musouGain *= 1.35; break;
      case 'dash': m.dashCdMult *= 0.65; break;
      case 'crit': m.critChance += 0.20; break;
      case 'regen': m.activeRegen += 4; m.standbyRegen += 6.5; break;
      case 'magnet': m.magnetRadius *= 2.2; m.healMult *= 1.3; break;
      case 'heavy': m.heavyCdMult *= 0.7; m.heavyDmgMult *= 1.2; break;
      default: break;
    }
    return true;
  }

  snapshotTeam() {
    const out = {};
    for (const id of HERO_ORDER) {
      const hs = this.team[id];
      out[id] = { hp: Math.max(0, Math.round(hs.hp)), maxHp: hs.maxHp, musou: Math.round(hs.musou), alive: hs.alive };
    }
    return out;
  }

  startStage(stageId, opts = {}) {
    const bossRush = opts.bossRush !== undefined ? !!opts.bossRush : this.mode === 'bossrush';
    const healMode = opts.healMode || 'none';
    this.stageId = stageId;
    this.stage = { ...STAGES[stageId], bossRush };
    if (this.mode === 'bossrush') this.stage.bossRush = true;

    this.time = 0;
    this.state = 'playing';
    this.hitstop = 0; this.slowmo = 0; this.slowmoScale = 1; this.flash = 0;
    this.enemies = []; this.projectiles = []; this.fx = []; this.particles = []; this.floaters = []; this.pickups = [];
    this.boss = null; this.bossSpawned = false; this.bossDelay = undefined; this.quotaKills = 0; this.spawned = 0; this.spawnTimer = 0.3;
    this.meleeTokenAt = 0; this.rangedTokenAt = 0;
    this.combo = 0; this.comboTimer = 0; this.rankIdx = 0;
    this.switchCd = 0; this.downAnim = 0; this.autoSwitch = null;
    this.finishTimer = 0; this.finishSent = false; this.defeatTimer = 0; this.defeatSent = false;
    this.ultFx = null;
    this.lastHurtToast = -99; this.lastUltDenied = -99; this.lastDashDenied = -99; this.lastSwitchDenied = -99; this.lastKillQuip = -99;

    for (const hid of HERO_ORDER) {
      const def = HEROES[hid]; const hs = this.team[hid];
      hs.maxHp = Math.round(def.hp * this.mods.hpMult);
      if (healMode === 'full') {
        hs.alive = true; hs.hp = hs.maxHp; hs.musou = Math.max(hs.musou, 35);
      } else if (healMode === 'between') {
        if (!hs.alive) { hs.alive = true; hs.hp = Math.round(hs.maxHp * 0.5); }
        else hs.hp = Math.min(hs.maxHp, hs.hp + Math.round(hs.maxHp * 0.35));
        hs.musou = Math.max(hs.musou, 20);
      }
      hs.alive = true;
      hs.hp = Math.max(1, Math.min(hs.maxHp, hs.hp));
      hs.dashCharges = def.dashMax; hs.dashCd = 0; hs.heavyCd = 0; hs.readyNotified = false;
    }
    if (!this.team[this.activeId] || !this.team[this.activeId].alive) {
      this.activeId = HERO_ORDER.find((id) => this.team[id].alive) || 'lodaya';
    }

    this.player = this.makePlayer(STAGE_W / 2, STAGE_H * 0.7);
    this.cam = { x: STAGE_W / 2, y: STAGE_H * 0.62, shake: 0, punch: 0, sx: 0, sy: 0 };
    this.cam.x = clamp(this.player.x, Math.min(this.W / (2 * this.baseZoom), STAGE_W / 2), Math.max(STAGE_W - this.W / (2 * this.baseZoom), STAGE_W / 2));

    this.destructibles = (this.stage.destructibles || []).map((d, i) => ({
      ...d, maxHp: d.hp, r: 30, dead: false, hitFlash: 0, t: 0, seed: i * 7.13, isDestructible: true,
    }));

    if (this.stage.bossRush) {
      this.bossDelay = 1.0;
    } else {
      this.spawnInitial();
    }

    if (this.hooks.onStageStart) this.hooks.onStageStart({ stage: this.stage, stageId, bossRush: this.stage.bossRush });
    audio.init();
    audio.playMusic(this.stage.bossRush ? 'boss' : this.stage.music);
  }

  // ============================== MAIN UPDATE ==============================
  update(rawDt) {
    rawDt = Math.min(Math.max(rawDt, 0), 0.05);
    if (this.state === 'idle') return;

    // Camera keeps feeling alive during hitstop.
    if (this.hitstop > 0) {
      this.hitstop -= rawDt;
      this.updateCamera(rawDt);
      return;
    }

    let scale = 1;
    if (this.slowmo > 0) {
      this.slowmo -= rawDt;
      scale = this.slowmoScale;
      if (this.slowmo <= 0) scale = 1;
    }
    const dt = rawDt * scale;

    if (this.state === 'finishing') {
      this.finishTimer -= rawDt;
      if (this.finishTimer <= 0 && !this.finishSent) {
        this.finishSent = true;
        this.sendStageEnd(true);
        return;
      }
    } else if (this.state === 'defeat') {
      this.defeatTimer -= rawDt;
      if (this.defeatTimer <= 0 && !this.defeatSent) {
        this.defeatSent = true;
        this.sendStageEnd(false);
        return;
      }
    }

    this.time += dt;
    this.flash = Math.max(0, this.flash - rawDt * 2.6);

    this.rebuildGrid();
    this.updateTimers(dt);

    if (this.state === 'playing') {
      this.updatePlayer(dt);
    } else {
      // Finishing / defeat: settle player pose and effects.
      this.player.vx = 0; this.player.vy = 0;
      if (this.state === 'finishing') {
        this.facingNearest();
        this.facingNearest();
      }
    }
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateFx(dt);
    this.updatePickups(dt);
    if (this.state === 'playing') this.updateSpawner(dt);
    this.updateFloaters(dt);
    this.updateCamera(rawDt);

    // cleanup dead entities
    if (this.enemies.some((e) => e.dead)) this.enemies = this.enemies.filter((e) => !e.dead);
    if (this.projectiles.some((p) => p.dead)) this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  sendStageEnd(victory) {
    const final = this.mode === 'bossrush' || this.stageId === 3;
    if (this.hooks.onStageEnd) {
      this.hooks.onStageEnd({
        victory, final, stageId: this.stageId, stage: this.stage, mode: this.mode,
        stats: { ...this.stats }, snapshot: this.snapshotTeam(),
        ranks: this.computeRank(),
      });
    }
  }

  computeRank() {
    const s = this.stats;
    const perf = s.score / 900 + s.maxCombo / 35 - s.damageTaken / 180 - s.time / 150 + (s.bossesDown * 1.2);
    let key = 'D';
    if (perf >= 13) key = 'S';
    else if (perf >= 9) key = 'A';
    else if (perf >= 5.5) key = 'B';
    else if (perf >= 2.5) key = 'C';
    return { key, perf };
  }

  onStageEndDispatched() { /* hook for external callers */ }

  updateTimers(dt) {
    if (this.state === 'playing') this.stats.time += dt;
    const p = this.player;
    p.invuln = Math.max(0, p.invuln - dt);
    p.hurtT = Math.max(0, p.hurtT - dt);
    this.switchCd = Math.max(0, this.switchCd - dt);
    if (this.state !== 'playing') return;

    // combo decay
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.resetCombo();
    }

    // per-hero timers
    for (const hid of HERO_ORDER) {
      const def = HEROES[hid]; const hs = this.team[hid];
      if (!hs.alive) continue;
      hs.heavyCd = Math.max(0, hs.heavyCd - dt);
      if (hs.dashCharges < def.dashMax) {
        hs.dashCd -= dt;
        if (hs.dashCd <= 0) {
          hs.dashCharges++;
          hs.dashCd = hs.dashCharges < def.dashMax ? def.dashCooldown * this.mods.dashCdMult : 0;
        }
      }
      if (hid === this.activeId) {
        if (this.mods.activeRegen > 0) hs.hp = Math.min(hs.maxHp, hs.hp + this.mods.activeRegen * dt);
        if (hs.musou >= 100 && !hs.readyNotified) {
          hs.readyNotified = true;
          if (this.hooks.onMusouReady) this.hooks.onMusouReady({ heroId: hid });
        }
      } else {
        hs.hp = Math.min(hs.maxHp, hs.hp + this.mods.standbyRegen * dt);
        hs.musou = Math.min(100, hs.musou + (1.5 + Math.min(2, this.combo * 0.012)) * dt * this.mods.musouGain);
      }
    }

    // auto-switch after a hero falls
    if (this.downAnim > 0) {
      this.downAnim -= dt;
      if (this.downAnim <= 0 && this.autoSwitch) {
        const next = this.autoSwitch;
        this.autoSwitch = null;
        this.performSwitch(next, true);
      }
    }

    // combo callout timers handled by DOM
  }

  resetCombo() {
    this.combo = 0; this.comboTimer = 0; this.rankIdx = 0;
  }

  addCombo(n = 1) {
    this.combo += n;
    this.comboTimer = this.comboWindow;
    if (this.combo > this.stats.maxCombo) this.stats.maxCombo = this.combo;
    let idx = 0;
    for (let i = 0; i < this.tiers.length; i++) if (this.combo >= this.tiers[i].min) idx = i;
    if (idx > this.rankIdx) {
      this.rankIdx = idx;
      const t = this.tiers[idx];
      if (t && t.text) {
        this.stats.score += 80 * idx;
        if (this.hooks.onComboTier) this.hooks.onComboTier({ rank: t.rank, text: t.text, combo: this.combo, idx });
        audio.sfx('rankUp', { volume: 0.75 });
        this.addShake(3);
      }
    }
  }

  comboRank() {
    return (this.tiers[this.rankIdx] && this.tiers[this.rankIdx].rank) || 'C';
  }

  updateCamera(rawDt) {
    const p = this.player;
    const zoom = this.camZoom();
    const halfW = this.W / (2 * zoom), halfH = this.H / (2 * zoom);
    const tx = p.x + clamp(p.vx * 0.16, -80, 80);
    const ty = p.y + clamp(p.vy * 0.16, -64, 64);
    const minX = Math.min(halfW, STAGE_W / 2), maxX = Math.max(STAGE_W - halfW, STAGE_W / 2);
    const minY = Math.min(halfH, STAGE_H / 2), maxY = Math.max(STAGE_H - halfH, STAGE_H / 2);
    const k = 1 - Math.exp(-rawDt * 5.2);
    this.cam.x += (clamp(tx, minX, maxX) - this.cam.x) * k;
    this.cam.y += (clamp(ty, minY, maxY) - this.cam.y) * k;
    this.cam.shake = Math.max(0, this.cam.shake - rawDt * 52);
    this.cam.punch = Math.max(0, this.cam.punch - rawDt * 0.32);
    const sh = this.cam.shake;
    this.cam.sx = sh ? Math.sin(this.time * 97 + 1.3) * sh + Math.sin(this.time * 61) * sh * 0.4 : 0;
    this.cam.sy = sh ? Math.cos(this.time * 83) * sh + Math.cos(this.time * 53 + 0.4) * sh * 0.4 : 0;
  }

  camZoom() {
    return this.baseZoom * (1 + this.cam.punch);
  }

  addShake(n) { this.cam.shake = Math.min(34, Math.max(this.cam.shake, n)); }
  punchZoom(n) { this.cam.punch = Math.min(0.11, Math.max(this.cam.punch, n)); }
  triggerSlowmo(duration, scale = 0.3) {
    if (duration >= this.slowmo) { this.slowmo = duration; this.slowmoScale = scale; }
  }
  triggerHitstop(seconds) {
    const q = Math.round(Math.max(0, seconds) * 60) / 60; // 60 Hz frame-quantized freeze frames
    this.hitstop = Math.max(this.hitstop, q);
  }

  // ============================== GRID ==============================
  rebuildGrid() {
    this.grid.clear();
    const cs = 92;
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      const k = ((e.x / cs) | 0) + ',' + ((e.y / cs) | 0);
      let arr = this.grid.get(k);
      if (!arr) { arr = []; this.grid.set(k, arr); }
      arr.push(e);
    }
  }
  queryGrid(x, y, r) {
    const cs = 92;
    const x0 = ((x - r) / cs) | 0, x1 = ((x + r) / cs) | 0;
    const y0 = ((y - r) / cs) | 0, y1 = ((y + r) / cs) | 0;
    const out = [];
    for (let ix = x0; ix <= x1; ix++) {
      for (let iy = y0; iy <= y1; iy++) {
        const arr = this.grid.get(ix + ',' + iy);
        if (arr) for (const e of arr) out.push(e);
      }
    }
    return out;
  }

  // ============================== SPAWNER ==============================
  spawnInitial() {
    const st = this.stage, p = this.player;
    const n = Math.min(st.initial, st.quota);
    for (let i = 0; i < n; i++) {
      const kind = this.rollEnemyKind();
      let x, y;
      if (i < n * 0.45) {
        const a = (i / (n * 0.45)) * TAU + rand(-0.2, 0.2);
        const r = rand(250, 420);
        x = p.x + Math.cos(a) * r; y = p.y + Math.sin(a) * r * 0.85;
      } else {
        const cl = i % 5;
        const a = (Math.floor(i / 5) / Math.ceil(n / 5)) * TAU + rand(-0.3, 0.3);
        const r = rand(520, 760);
        x = p.x + Math.cos(a) * r + (cl - 2) * 46 + rand(-16, 16);
        y = p.y + Math.sin(a) * r * 0.8 + ((cl % 2) - 0.5) * 50 + rand(-14, 14);
      }
      x = clamp(x, FIELD.x0 + 50, FIELD.x1 - 50); y = clamp(y, FIELD.y0 + 50, FIELD.y1 - 50);
      if (Math.hypot(x - p.x, y - p.y) < 190) { x = clamp(p.x + rand(-1, 1) * 380 || 300, FIELD.x0 + 50, FIELD.x1 - 50); y = clamp(p.y - 360, FIELD.y0 + 50, FIELD.y1 - 50); }
      this.addEnemy(kind, x, y, { spawnT: rand(0.35, 0.95) });
    }
    this.spawned = n;
  }

  rollEnemyKind() {
    const c = this.stage.combo || { tikus: 1 };
    let total = 0; for (const k in c) total += c[k];
    let r = Math.random() * total;
    for (const k in c) { r -= c[k]; if (r <= 0) return k; }
    return 'tikus';
  }

  spawnWave(n) {
    const p = this.player;
    const st = this.stage;
    const nb = Math.max(1, Math.ceil(n / 6));
    const firstAng = rand(TAU);
    for (let i = 0; i < n; i++) {
      const squad = i % nb;
      const a = firstAng + squad * (TAU / nb) + rand(-0.35, 0.35);
      const r = rand(520, 740);
      let x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r * 0.82;
      if (x < FIELD.x0 + 40 || x > FIELD.x1 - 40 || y < FIELD.y0 + 40 || y > FIELD.y1 - 40) {
        // pick a far arena point
        x = rand(FIELD.x0 + 80, FIELD.x1 - 80); y = rand(FIELD.y0 + 80, FIELD.y1 - 80);
        if (Math.hypot(x - p.x, y - p.y) < 340) { x = clamp(p.x + (p.x < STAGE_W / 2 ? 1 : -1) * rand(430, 650), FIELD.x0 + 60, FIELD.x1 - 60); }
      }
      x = clamp(x + rand(-54, 54), FIELD.x0 + 40, FIELD.x1 - 40);
      y = clamp(y + rand(-46, 46), FIELD.y0 + 40, FIELD.y1 - 40);
      this.addEnemy(this.rollEnemyKind(), x, y, { spawnT: rand(0.35, 0.75) });
    }
  }

  updateSpawner(dt) {
    const st = this.stage;
    if (st.bossRush) {
      if (!this.bossSpawned) {
        this.bossDelay -= dt;
        if (this.bossDelay <= 0) this.spawnBoss(st.boss);
      }
      return;
    }
    if (!this.bossSpawned) {
      const aliveCount = this.enemies.filter((e) => !e.isBoss && !e.dead).length;
      if (this.spawned < st.quota && aliveCount < st.maxAlive) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          const n = Math.min(st.spawnBatch, st.quota - this.spawned, Math.max(1, st.maxAlive - aliveCount + 4));
          if (n > 0) { this.spawnWave(n); this.spawned += n; }
          this.spawnTimer = st.spawnInterval * rand(0.85, 1.2);
        }
      }
      if (this.quotaKills >= st.quota) {
        if (this.bossDelay === undefined) this.bossDelay = 0.55;
        this.bossDelay -= dt;
        if (this.bossDelay <= 0) this.spawnBoss(st.boss);
      }
    }
  }

  countAdds() {
    let c = 0;
    for (const e of this.enemies) if (!e.dead && !e.isBoss) c++;
    return c;
  }

  addEnemy(kind, x, y, opts = {}) {
    const type = ENEMY_TYPES[kind];
    if (!type) return null;
    const hp = Math.round(type.hp * this.stage.hpMult * (opts.hpMult || 1));
    const e = {
      kind, isBoss: false, x, y, radius: type.radius, height: type.height,
      hp, maxHp: hp, speed: type.speed, score: type.score,
      state: 'spawn', stateT: 0, spawnT: opts.spawnT ?? 0.55, windup: type.windup, recover: type.recover,
      attackCd: rand(0.5, 1.8), attackAngle: 0, facingX: 0, facingY: 1, flip: false,
      kbx: 0, kby: 0, z: 0, vz: 0, launched: false, tumble: 0, tumbleDir: 1,
      hitFlash: 0, slotAngle: rand(TAU), slotDist: rand(98, 152), orbitDir: Math.random() < 0.5 ? 1 : -1,
      variant: (Math.random() * 3) | 0, anim: 'spawn', animT: 0, attackKind: '', dead: false,
      id: (this._nextEnemyId = (this._nextEnemyId || 0) + 1),
    };
    if (kind === 'penjarah') { e.slotDist = rand(300, 470); e.orbitDir *= 0.6; }
    if (kind === 'perisai') { e.slotDist = rand(122, 158); }
    this.enemies.push(e);
    this.addFx({ type: 'puff', x, y: y - 20, t: 0, life: 0.45, size: e.height * 0.9 });
    return e;
  }

  spawnAddsAround(x, y, kinds, spread = 240, spawnT = 0.65) {
    const p = this.player;
    let spawned = 0;
    for (let i = 0; i < kinds.length; i++) {
      if (this.countAdds() >= 14) break;
      const a = rand(TAU), r = rand(70, spread);
      let ex = clamp(x + Math.cos(a) * r, FIELD.x0 + 40, FIELD.x1 - 40);
      let ey = clamp(y + Math.sin(a) * r * 0.8, FIELD.y0 + 40, FIELD.y1 - 40);
      if (Math.hypot(ex - p.x, ey - p.y) < 90) { ex += Math.cos(a) * 150; ey += Math.sin(a) * 130; }
      this.addEnemy(kinds[i], clamp(ex, FIELD.x0 + 40, FIELD.x1 - 40), clamp(ey, FIELD.y0 + 40, FIELD.y1 - 40), { spawnT: spawnT + rand(0, 0.25) });
      spawned++;
    }
    if (spawned) audio.sfx('spawn', { volume: 0.7 });
    return spawned;
  }

  // ============================== PLAYER ==============================
  setFacing(ang) {
    const p = this.player;
    p.facing = ang;
    p.fx = Math.cos(ang); p.fy = Math.sin(ang);
    p.back = p.fy < -0.48;
    if (Math.abs(p.fx) > 0.14) p.fxSign = p.fx < 0 ? -1 : 1;
  }

  aimFromMouse() {
    if (!this.input) return null;
    const m = this.input.mouse;
    const zoom = this.camZoom();
    const wx = this.cam.x + (m.x - this.W / 2) / zoom;
    const wy = this.cam.y + (m.y - this.H / 2) / zoom;
    const dx = wx - this.player.x, dy = wy - this.player.y;
    if (Math.hypot(dx, dy) < 18) return null;
    return Math.atan2(dy, dx);
  }

  nearestTarget(fromX = this.player.x, fromY = this.player.y, maxDist = 520) {
    const cands = this.queryGrid(fromX, fromY, maxDist);
    let best = null, bestD = maxDist + 1;
    for (const e of cands) {
      if (e.dead || e.spawnT > 0.25 || (e.isBoss && (e.hidden || e.state === 'dead'))) continue;
      const d = Math.hypot(e.x - fromX, e.y - fromY) - (e.isBoss ? 40 : 0);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  computeAim(source, mv) {
    if (source === 'mouse') { const a = this.aimFromMouse(); if (a !== null) return a; }
    if (mv && mv.len > 0.22) return Math.atan2(mv.y, mv.x);
    const t = this.nearestTarget(this.player.x, this.player.y, 520);
    if (t) return Math.atan2(t.y - this.player.y, t.x - this.player.x);
    return this.player.facing;
  }

  softAim() {
    const t = this.nearestTarget(this.player.x, this.player.y, 215);
    if (t) this.setFacing(Math.atan2(t.y - this.player.y, t.x - this.player.x));
  }

  aimNearest(maxDist = 700) {
    const t = this.nearestTarget(this.player.x, this.player.y, maxDist);
    if (t) this.setFacing(Math.atan2(t.y - this.player.y, t.x - this.player.x));
    return t;
  }

  facingNearest() {
    const p = this.player;
    const t = this.nearestTarget(p.x, p.y, 900);
    if (t) { const a = Math.atan2(t.y - p.y, t.x - p.x); this.setFacing(a); }
  }

  updatePlayer(dt) {
    const p = this.player, inp = this.input, A = (inp && inp.actions) || {};
    const mv = inp ? inp.moveVector() : { x: 0, y: 0, len: 0 };
    if (this.downAnim > 0) { p.vx = 0; p.vy = 0; p.moving = false; return; }

    // hero switch inputs
    let target = null;
    if (A.switch1) target = 'lodaya';
    else if (A.switch2) target = 'kenari';
    else if (A.switch3) target = 'baruna';
    else if (A.switchCycle) target = this.nextAliveHero();
    if (target && this.requestSwitch(target)) return;

    if (p.ult) { this.updateUlt(dt); return; }

    if (p.dash) {
      if (A.attack) p.buffer = { type: 'light', at: this.time, source: A.attackSource };
      if (A.heavy) p.buffer = { type: 'heavy', at: this.time, source: A.heavySource };
      this.updateDash(dt);
      return;
    }

    if (p.attack) {
      if (A.attack) p.buffer = { type: 'light', at: this.time, source: A.attackSource };
      if (A.heavy) {
        const atk = p.attack, hs = this.team[this.activeId];
        if (atk.kind === 'light' && atk.t >= atk.stepDef.cancel * 0.65 && hs.heavyCd <= 0) {
          p.buffer = null;
          this.startAttack('heavy', A.heavySource, mv);
          return;
        }
        p.buffer = { type: 'heavy', at: this.time, source: A.heavySource };
      }
      if (A.dash && this.tryDash(mv)) return;
      if (A.ult && this.tryUlt()) return;
      this.updateAttack(dt, mv);
      return;
    }

    // free actions
    if (A.ult && this.tryUlt()) return;
    if (A.dash && this.tryDash(mv)) return;
    if (A.attack && this.startAttack('light', A.attackSource, mv)) return;
    if (A.heavy && this.startAttack('heavy', A.heavySource, mv)) return;

    // movement
    const def = HEROES[this.activeId];
    if (mv.len > 0.08) {
      p.vx = mv.x * def.speed; p.vy = mv.y * def.speed;
      p.x = clamp(p.x + p.vx * dt, FIELD.x0, FIELD.x1);
      p.y = clamp(p.y + p.vy * dt, FIELD.y0, FIELD.y1);
      p.moving = true;
      p.moveT += dt * (0.8 + 0.35 * mv.len);
      this.setFacing(Math.atan2(mv.y, mv.x));
    } else {
      p.vx = 0; p.vy = 0; p.moving = false;
    }
    this.pushOutOfBoss(p);

    // buffered action after dash / combo end
    if (p.buffer) {
      if (this.time - p.buffer.at <= 0.26) {
        const b = p.buffer; p.buffer = null;
        if (b.type === 'light') this.startAttack('light', b.source, mv);
        else if (b.type === 'heavy') this.startAttack('heavy', b.source, mv);
      } else p.buffer = null;
    }
  }

  pushOutOfBoss(p) {
    for (const e of this.enemies) {
      if (!e.isBoss || e.dead || e.hidden) continue;
      const dx = p.x - e.x, dy = p.y - e.y; const d = Math.hypot(dx, dy) || 1;
      const min = (e.kind === 'raksasa' ? 82 : 40) + 24;
      if (d < min) { p.x = clamp(e.x + (dx / d) * min, FIELD.x0, FIELD.x1); p.y = clamp(e.y + (dy / d) * min, FIELD.y0, FIELD.y1); }
    }
  }

  nextAliveHero() {
    const idx = HERO_ORDER.indexOf(this.activeId);
    for (let i = 1; i <= HERO_ORDER.length; i++) {
      const id = HERO_ORDER[(idx + i) % HERO_ORDER.length];
      if (id !== this.activeId && this.team[id].alive) return id;
    }
    return null;
  }

  requestSwitch(targetId) {
    const p = this.player;
    if (!targetId || targetId === this.activeId) return false;
    if (this.downAnim > 0 || p.ult) return false;
    if (this.switchCd > 0) {
      if (this.time - this.lastSwitchDenied > 0.7) { this.lastSwitchDenied = this.time; this.hooks.onDenied && this.hooks.onDenied('switchCd'); }
      return false;
    }
    const hs = this.team[targetId];
    if (!hs || !hs.alive) {
      if (this.time - this.lastSwitchDenied > 0.7) { this.lastSwitchDenied = this.time; this.hooks.onDenied && this.hooks.onDenied('switchDown'); }
      return false;
    }
    this.performSwitch(targetId, false);
    return true;
  }

  performSwitch(nextId, forced = false) {
    const prev = this.activeId, p = this.player, def = HEROES[nextId];
    if (prev === nextId) return;
    this.activeId = nextId;
    p.attack = null; p.dash = null; p.buffer = null; p.ult = null;
    p.invuln = Math.max(p.invuln, forced ? 1.9 : 0.8);
    p.hurtT = 0;
    this.switchCd = 1.05;
    this.stats.switches++;
    this.ultFx = null;

    this.addFx({ type: 'ring', x: p.x, y: p.y, r: 24, maxR: 198, t: 0, life: 0.38, color: def.glow, width: 13 });
    this.addFx({ type: 'ring', x: p.x, y: p.y, r: 12, maxR: 118, t: 0, life: 0.24, color: '#ffffff', width: 5 });
    this.addFx({ type: 'flash', x: p.x, y: p.y - 40, r: 130, t: 0, life: 0.22, color: def.glow });
    this.spawnBurst(p.x, p.y - 30, 26, [def.color, def.glow, '#ffffff'], { speed: 460, size: 5 });

    const hitDef = { dmg: 72, knock: 450, launch: 150, guardBreak: true, hitstop: 0.055, sfx: 'hitHeavy', fx: 'switch', musou: 1.5, isSwitch: true };
    const targets = this.targetsCircle(p.x, p.y, 188);
    for (const e of targets) {
      let ang = p.facing;
      if (!e.isDestructible) {
        const dx = e.x - p.x, dy = e.y - p.y; const d = Math.hypot(dx, dy) || 1;
        ang = d < 6 ? p.facing : Math.atan2(dy, dx);
      }
      this.applyPlayerHit(e, hitDef, { sx: p.x, sy: p.y, angle: p.facing, dirX: Math.cos(ang), dirY: Math.sin(ang), color: def.glow, heroId: nextId });
    }
    audio.sfx('switch');
    this.addShake(10); this.punchZoom(0.035); this.flash = Math.max(this.flash, 0.22); this.triggerHitstop(0.035);
    if (this.hooks.onSwitch) this.hooks.onSwitch({ prev, next: nextId, forced });
  }

  startAttack(kind, source, mv) {
    const p = this.player, def = HEROES[this.activeId], hs = this.team[this.activeId];
    if (this.downAnim > 0 || p.ult || this.state !== 'playing') return false;
    if (kind === 'heavy' && hs.heavyCd > 0) return false;
    const stepDef = kind === 'heavy' ? def.heavy : def.light[0];
    const aim = this.computeAim(source, mv);
    this.setFacing(aim);
    p.attack = {
      kind, step: 0, t: 0, stepDef, hitIdx: 0, buffer: null,
      moveDirX: Math.cos(p.facing), moveDirY: Math.sin(p.facing), moved: 0,
      armor: kind === 'heavy' && !!stepDef.armor, trailT: 0,
    };
    p.buffer = null; p.dash = null;
    if (kind === 'heavy') {
      hs.heavyCd = def.heavyCooldown * this.mods.heavyCdMult;
      this.addFx({ type: 'charge', x: p.x, y: p.y, angle: p.facing, t: 0, life: 0.3, color: def.glow });
      audio.sfx('swing3', { volume: 0.5 });
    } else {
      audio.sfx(stepDef.sfx || 'swing1', { volume: 0.55 });
    }
    return true;
  }

  updateAttack(dt, mv) {
    const p = this.player, atk = p.attack, def = HEROES[this.activeId], hs = this.team[this.activeId];
    atk.t += dt;
    const sd = atk.stepDef;
    if (sd.move) {
      const m = sd.move;
      const prog = m.type === 'dash' ? clamp((atk.t - m.t0) / (m.t1 - m.t0), 0, 1) : easeOutCubic(clamp((atk.t - m.t0) / (m.t1 - m.t0), 0, 1));
      const targetDist = m.dist * prog;
      const delta = targetDist - atk.moved;
      if (Math.abs(delta) > 0.001) {
        const ox = p.x, oy = p.y;
        p.x = clamp(p.x + atk.moveDirX * delta, FIELD.x0, FIELD.x1);
        p.y = clamp(p.y + atk.moveDirY * delta, FIELD.y0, FIELD.y1);
        atk.moved += Math.hypot(p.x - ox, p.y - oy) * Math.sign(delta);
        if (atk.kind === 'heavy') {
          atk.trailT -= dt;
          if (atk.trailT <= 0) { atk.trailT = 0.045; this.spawnDust(p.x, p.y, 1); this.addGhost(p, 'attack'); }
        }
      }
      if (atk.kind === 'heavy') { p.vx = atk.moveDirX * 620; p.vy = atk.moveDirY * 620; }
    } else { p.vx = 0; p.vy = 0; }

    while (atk.hitIdx < sd.hits.length && atk.t >= sd.hits[atk.hitIdx].t) {
      const hit = sd.hits[atk.hitIdx];
      atk.hitIdx++;
      this.fireAttackHit(hit, atk);
    }

    if (p.buffer && this.time - p.buffer.at > 0.32) p.buffer = null;

    if (p.buffer && atk.t >= sd.cancel) {
      const b = p.buffer;
      if (atk.kind === 'light') {
        if (b.type === 'light' && atk.step + 1 < def.light.length) {
          p.buffer = null;
          atk.step++;
          atk.t = Math.max(0, atk.t - sd.cancel) * 0.6;
          atk.stepDef = def.light[atk.step];
          atk.hitIdx = 0; atk.moved = 0; atk.trailT = 0;
          if (b.source === 'mouse') { const a = this.aimFromMouse(); if (a !== null) this.setFacing(a); }
          else this.softAim();
          atk.moveDirX = Math.cos(p.facing); atk.moveDirY = Math.sin(p.facing);
          audio.sfx(atk.stepDef.sfx || 'swing1', { volume: 0.5 });
        } else if (b.type === 'heavy' && hs.heavyCd <= 0) {
          p.buffer = null;
          this.startAttack('heavy', b.source, mv);
          return;
        }
      } else if (atk.kind === 'heavy' && b.type === 'light') {
        p.buffer = null;
        this.startAttack('light', b.source, mv);
        return;
      }
    }

    if (atk.t >= sd.dur) {
      p.attack = null;
      p.vx = 0; p.vy = 0;
    }
  }

  fireAttackHit(hit, atk) {
    const p = this.player, hero = HEROES[this.activeId], color = hero.glow, facing = p.facing;
    const metaBase = { sx: p.x, sy: p.y, angle: facing, color, heroId: this.activeId };
    if (hit.type === 'arc') {
      this.addFx({ type: 'slash', x: p.x, y: p.y, angle: facing, arc: hit.arc, reach: hit.reach, t: 0, life: 0.22, color, sweep: hit.sweep || 1, style: hit.fx || 'slash' });
      const targets = this.targetsArc(p.x, p.y, facing, hit.reach, hit.arc);
      for (const e of targets) {
        const ang = hit.fx === 'spin' ? Math.atan2(e.y - p.y, e.x - p.x) : facing;
        this.applyPlayerHit(e, hit, { ...metaBase, dirX: Math.cos(ang), dirY: Math.sin(ang) });
      }
      this.addShake(hit.hitstop > 0.05 ? 5 : 2); this.punchZoom(0.006);
    } else if (hit.type === 'circle') {
      this.addFx({ type: 'ring', x: p.x, y: p.y, r: 26, maxR: hit.reach + 8, t: 0, life: 0.34, color, width: hit.hitstop > 0.06 ? 9 : 6 });
      if (hit.fx === 'spin') this.addFx({ type: 'slash', x: p.x, y: p.y, angle: facing, arc: TAU, reach: hit.reach * 0.95, t: 0, life: 0.26, color: '#ffffff', sweep: 1, style: 'spin' });
      if (hit.fx === 'whirlpool') {
        this.addFx({ type: 'ring', x: p.x, y: p.y, r: 150, maxR: 30, t: 0, life: 0.36, color: '#7ff3ff', width: 8 });
        this.addFx({ type: 'ring', x: p.x, y: p.y, r: 40, maxR: hit.reach, t: 0, life: 0.4, color: '#27b6d9', width: 5 });
        this.spawnBurst(p.x, p.y - 10, 14, ['#7ff3ff', '#bff8ff', '#27b6d9'], { speed: 340, size: 4, type: 'bubble', z: 10 });
      }
      const targets = this.targetsCircle(p.x, p.y, hit.reach);
      for (const e of targets) {
        const ang = Math.atan2(e.y - p.y, e.x - p.x);
        const dx = Math.cos(ang), dy = Math.sin(ang);
        const m = hit.pull ? { ...metaBase, dirX: -dx, dirY: -dy, pull: true } : { ...metaBase, dirX: dx, dirY: dy };
        this.applyPlayerHit(e, hit, m);
      }
      this.addShake(hit.hitstop > 0.06 ? 8 : 4);
    } else if (hit.type === 'line') {
      this.addFx({ type: 'lineslash', x: p.x, y: p.y, angle: facing, len: hit.reach, width: hit.width, t: 0, life: 0.24, color, style: hit.fx || 'thrust' });
      const targets = this.targetsLine(p.x, p.y, facing, hit.reach, hit.width);
      for (const e of targets) this.applyPlayerHit(e, hit, { ...metaBase, dirX: Math.cos(facing), dirY: Math.sin(facing) });
      this.addShake(hit.hitstop > 0.05 ? 7 : 3);
    } else if (hit.type === 'projectile') {
      this.spawnPlayerProjectiles(hit, facing);
      this.addFx({ type: 'muzzle', x: p.x + Math.cos(facing) * 36, y: p.y + Math.sin(facing) * 36, angle: facing, t: 0, life: 0.18, color, kind: hit.kind });
      audio.sfx(hit.sfx || 'shoot', { volume: 0.7 });
      this.addShake(2);
    }
  }

  spawnPlayerProjectiles(hit, facing) {
    const p = this.player, def = HEROES[this.activeId];
    const count = hit.count || 1, spread = hit.spread || 0;
    for (let i = 0; i < count; i++) {
      const off = count === 1 ? 0 : (i - (count - 1) / 2) * spread;
      const ang = facing + off + rand(-0.012, 0.012);
      const spd = hit.speed * rand(0.96, 1.04);
      this.projectiles.push({
        team: 'player', kind: hit.kind, x: p.x + Math.cos(ang) * 34, y: p.y + Math.sin(ang) * 34,
        angle: ang, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, speed: spd,
        radius: hit.radius || 12, dmg: hit.dmg, life: hit.life || 0.6, t: 0, pierce: hit.pierce || 1,
        knock: hit.knock || 100, launch: hit.launch || 0, guardBreak: !!hit.guardBreak, heavy: !!hit.heavy,
        hitstop: hit.hitstop || 0, hitSet: new Set(), heroId: this.activeId, color: def.glow, trailT: 0, dead: false,
      });
    }
  }

  tryDash(mv) {
    const p = this.player, hs = this.team[this.activeId], def = HEROES[this.activeId];
    if (p.ult || p.dash || this.downAnim > 0) return false;
    if (hs.dashCharges <= 0) {
      if (this.time - this.lastDashDenied > 0.8) { this.lastDashDenied = this.time; this.hooks.onDenied && this.hooks.onDenied('dash'); }
      return false;
    }
    let dx = p.fx, dy = p.fy;
    if (mv && mv.len > 0.2) { dx = mv.x; dy = mv.y; }
    const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    hs.dashCharges--;
    if (hs.dashCd <= 0) hs.dashCd = def.dashCooldown * this.mods.dashCdMult;
    p.attack = null; p.buffer = null;
    p.dash = { t: 0, dur: 0.16, dx, dy, dist: 170 * (this.activeId === 'kenari' ? 1.08 : 1), sx: p.x, sy: p.y, ghostT: 0 };
    p.invuln = Math.max(p.invuln, 0.29);
    this.setFacing(Math.atan2(dy, dx));
    audio.sfx('dash', { volume: 0.55 });
    this.spawnDust(p.x, p.y, 4);
    return true;
  }

  updateDash(dt) {
    const p = this.player, d = p.dash;
    d.t += dt;
    const prog = clamp(d.t / d.dur, 0, 1);
    const e = easeOutCubic(prog);
    const px = p.x, py = p.y;
    p.x = clamp(d.sx + d.dx * d.dist * e, FIELD.x0, FIELD.x1);
    p.y = clamp(d.sy + d.dy * d.dist * e, FIELD.y0, FIELD.y1);
    p.vx = (p.x - px) / Math.max(dt, 0.001); p.vy = (p.y - py) / Math.max(dt, 0.001);
    p.moving = true; p.moveT += dt * 1.5;
    d.ghostT -= dt;
    if (d.ghostT <= 0) { d.ghostT = 0.028; this.addGhost(p, 'dash'); }
    if (d.t >= d.dur) { p.dash = null; p.vx = 0; p.vy = 0; }
  }

  addGhost(p, state) {
    const atk = p.attack;
    this.fx.push({
      type: 'ghost', x: p.x, y: p.y - (state === 'ult' ? 9 : 0), heroId: this.activeId, flip: p.fxSign,
      back: p.back && state !== 'ult', state: state === 'ult' ? 'ult' : 'attack',
      attackKind: atk ? atk.kind : 'light', attackStep: atk ? atk.step : 0,
      attackT: atk ? clamp(atk.t / atk.stepDef.dur, 0, 1) : 0,
      t: 0, life: state === 'ult' ? 0.34 : 0.22, color: HEROES[this.activeId].glow,
    });
  }

  tryUlt() {
    const p = this.player, hs = this.team[this.activeId], def = HEROES[this.activeId];
    if (p.ult || p.dash || this.downAnim > 0 || this.state !== 'playing') return false;
    if (hs.musou < 100) {
      if (this.time - this.lastUltDenied > 0.8) { this.lastUltDenied = this.time; this.hooks.onDenied && this.hooks.onDenied('ult', hs.musou); }
      return false;
    }
    hs.musou = 0; hs.readyNotified = false;
    p.attack = null; p.dash = null; p.buffer = null; p.moving = false;
    p.ult = { t: 0, tick: 0, def: def.ult };
    this.stats.ultsUsed++;
    this.aimNearest(900);
    p.invuln = def.ult.dur + 0.35;
    this.triggerSlowmo(0.55, 0.32); this.triggerHitstop(0.05);
    audio.sfx('ultStart'); audio.sfx('gong', { volume: 0.65 });
    this.addShake(12); this.punchZoom(0.07); this.flash = Math.max(this.flash, 0.26);
    this.ultFx = { heroId: this.activeId, x: p.x, y: p.y, t: 0 };
    if (this.hooks.onUlt) {
      const hl = (this.lore.HERO_LORE && this.lore.HERO_LORE[this.activeId]) || {};
      this.hooks.onUlt({ heroId: this.activeId, ult: def.ult, hero: def, quote: hl.quote || '', moveName: (hl.moves && hl.moves.ult && hl.moves.ult.name) || def.ult.name });
    }
    return true;
  }

  updateUlt(dt) {
    const p = this.player, u = p.ult, def = HEROES[this.activeId];
    u.t += dt;
    if (this.ultFx) { this.ultFx.t = u.t; this.ultFx.x = p.x; this.ultFx.y = p.y; }
    while (u.tick < def.ult.ticks.length && u.t >= def.ult.ticks[u.tick].t) {
      const tick = def.ult.ticks[u.tick]; u.tick++;
      this.executeUltTick(tick);
    }
    if (Math.floor(u.t * 11) !== Math.floor((u.t - dt) * 11)) this.addGhost(p, 'ult');
    p.vx = 0; p.vy = 0; p.moving = false;
    if (u.t >= def.ult.dur) { p.ult = null; this.ultFx = null; }
  }

  executeUltTick(tick) {
    const p = this.player, heroId = this.activeId, def = HEROES[heroId];
    const facing = p.facing + (tick.reverse ? Math.PI : 0);
    const hit = {
      dmg: tick.dmg, knock: tick.knock || 420, launch: tick.launch || 0, guardBreak: true,
      hitstop: tick.hitstop || 0.045, sfx: tick.fx === 'final' ? 'ultHit' : 'hitHeavy', fx: tick.fx, musou: 0, isUlt: true,
    };
    const targets = tick.type === 'circle' ? this.targetsCircle(p.x, p.y, tick.r) : this.targetsLine(p.x, p.y, facing, tick.len, tick.width);
    if (this.ultFx) this.ultFx.targets = targets.length;
    for (const e of targets) {
      let ang, dx, dy;
      if (tick.type === 'line') { ang = facing; dx = Math.cos(ang); dy = Math.sin(ang); }
      else {
        if (e.isDestructible) { ang = facing; dx = Math.cos(ang); dy = Math.sin(ang); }
        else {
          const ddx = e.x - p.x, ddy = e.y - p.y; const d = Math.hypot(ddx, ddy);
          ang = d < 5 ? facing : Math.atan2(ddy, ddx);
          dx = Math.cos(ang); dy = Math.sin(ang);
        }
      }
      this.applyPlayerHit(e, hit, { sx: p.x, sy: p.y, angle: facing, dirX: dx, dirY: dy, color: def.glow, heroId, isUlt: true });
    }
    if (tick.fx === 'pounce') {
      p.x = clamp(p.x + Math.cos(p.facing) * 95, FIELD.x0, FIELD.x1);
      p.y = clamp(p.y + Math.sin(p.facing) * 95, FIELD.y0, FIELD.y1);
    }
    if (this.ultFx) { this.ultFx.x = p.x; this.ultFx.y = p.y; }
    this.spawnUltVisuals(heroId, tick, facing);
    this.addShake(tick.fx === 'final' ? 22 : tick.type === 'circle' ? 8 : 11);
    this.punchZoom(tick.fx === 'final' ? 0.085 : 0.025);
    this.triggerHitstop(tick.hitstop || 0.03);
    if (tick.fx === 'final') {
      audio.sfx('ultHit'); this.flash = Math.max(this.flash, 0.55); this.triggerSlowmo(0.36, 0.4);
    }
  }

  spawnUltVisuals(heroId, tick, facing) {
    const p = this.player, hero = HEROES[heroId], color = hero.glow, fx = tick.fx;
    const fxName = heroId === 'lodaya' ? ['#ffd24a', '#ff7b3d', '#fff6e0'] : heroId === 'kenari' ? ['#ffe27a', '#ff9a2e', '#fff6e0'] : ['#7ff3ff', '#2f9dff', '#eaffff'];
    if (fx === 'roar') {
      this.addFx({ type: 'ring', x: p.x, y: p.y, r: 40, maxR: 300, t: 0, life: 0.42, color, width: 16 });
      this.addFx({ type: 'ring', x: p.x, y: p.y, r: 20, maxR: 210, t: 0, life: 0.3, color: '#ffffff', width: 7 });
      this.spawnBurst(p.x, p.y - 40, 26, fxName, { speed: 560, size: 5 });
    } else if (fx === 'pounce') {
      const ox = p.x + Math.cos(p.facing) * 130, oy = p.y + Math.sin(p.facing) * 130;
      this.addFx({ type: 'tiger', x: ox, y: oy, angle: p.facing, t: 0, life: 0.95 });
      for (let i = -1; i <= 1; i++) {
        this.addFx({ type: 'slash', x: p.x + Math.cos(p.facing) * 60, y: p.y + Math.sin(p.facing) * 60, angle: p.facing + i * 0.22, arc: 1.4, reach: tick.len + 40, t: 0, life: 0.3, color: '#ffd24a', sweep: i % 2 ? -1 : 1, style: 'claw' });
      }
      this.spawnBurst(ox, oy - 50, 30, fxName, { speed: 520, size: 6 });
    } else if (fx === 'claws') {
      for (let i = 0; i < 5; i++) {
        const a = facing + (i - 2) * 0.55 + 0.2;
        this.addFx({ type: 'slash', x: p.x, y: p.y, angle: a, arc: 1.9, reach: 340 + (i % 2) * 90, t: 0, life: 0.3 + i * 0.015, color: i % 2 ? '#fff1c2' : '#ff8b3d', sweep: i % 2 ? 1 : -1, style: 'claw' });
      }
      this.addFx({ type: 'ring', x: p.x, y: p.y, r: 60, maxR: tick.r || 400, t: 0, life: 0.38, color, width: 12 });
      this.spawnBurst(p.x, p.y - 30, 34, fxName, { speed: 650, size: 6 });
    } else if (fx === 'rain') {
      const spots = 20;
      for (let i = 0; i < spots; i++) {
        const a = rand(TAU), r = Math.sqrt(Math.random()) * 420;
        const ax = p.x + Math.cos(a) * r, ay = p.y + Math.sin(a) * r * 0.86;
        this.addFx({ type: 'arrowRain', x: ax, y: ay, t: 0, life: 0.42 + rand(0.12), delay: rand(0, 0.22), color: i % 3 ? '#ffb13b' : '#ffe27a' });
        if (i % 4 === 0) this.addFx({ type: 'ring', x: ax, y: ay, r: 6, maxR: 62, t: 0, life: 0.32, color: '#ffb13b', width: 4, delay: 0.18 });
      }
      this.spawnBurst(p.x, p.y - 220, 16, fxName, { speed: 220, size: 5, type: 'ember', z: 80, grav: 260 });
      this.addFx({ type: 'ring', x: p.x, y: p.y, r: 50, maxR: tick.r || 430, t: 0, life: 0.4, color, width: 6 });
    } else if (fx === 'phoenix') {
      const ox = p.x + Math.cos(p.facing) * 170, oy = p.y + Math.sin(p.facing) * 170;
      this.addFx({ type: 'phoenix', x: ox, y: oy, angle: p.facing, t: 0, life: 1.05 });
      this.addFx({ type: 'lineslash', x: p.x, y: p.y, angle: p.facing, len: tick.len, width: tick.width, t: 0, life: 0.36, color: '#ffb13b', style: 'phoenix' });
      this.spawnBurst(ox, oy - 50, 32, fxName, { speed: 550, size: 6 });
    } else if (fx === 'wave') {
      this.addFx({ type: 'ring', x: p.x, y: p.y, r: 40, maxR: 470, t: 0, life: 0.46, color: '#4fe3e0', width: 16 });
      this.addFx({ type: 'ring', x: p.x, y: p.y, r: 20, maxR: 330, t: 0, life: 0.34, color: '#ffffff', width: 6 });
      this.spawnBurst(p.x, p.y - 10, 26, ['#7ff3ff', '#bff8ff', '#2f9dff'], { speed: 520, size: 5, type: 'bubble', z: 12 });
    } else if (fx === 'tsunami') {
      this.addFx({ type: 'tsunami', x: p.x, y: p.y, angle: facing, len: tick.len, width: tick.width, t: 0, life: 0.78, reverse: !!tick.reverse });
      this.spawnBurst(p.x + Math.cos(facing) * 120, p.y + Math.sin(facing) * 120, 22, ['#7ff3ff', '#eaffff', '#2f9dff'], { speed: 480, size: 5, type: 'bubble', z: 20 });
    } else if (fx === 'lightning') {
      for (let i = 0; i < 6; i++) {
        const a = rand(TAU), r = i === 0 ? 0 : rand(120, 430);
        this.addFx({ type: 'lightning', x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.85, t: 0, life: 0.38, delay: i * 0.035, seed: rand(100), color: i % 2 ? '#bff8ff' : '#ffd24a' });
      }
      this.addFx({ type: 'flash', x: p.x, y: p.y - 60, r: 330, t: 0, life: 0.3, color: '#9ff6ff' });
      this.addFx({ type: 'ring', x: p.x, y: p.y, r: 80, maxR: 490, t: 0, life: 0.4, color: '#7ff3ff', width: 10 });
    } else if (fx === 'final') {
      this.addFx({ type: 'ring', x: p.x, y: p.y, r: 60, maxR: 560, t: 0, life: 0.55, color: '#ffffff', width: 22 });
      this.addFx({ type: 'ring', x: p.x, y: p.y, r: 40, maxR: 500, t: 0, life: 0.5, color, width: 16 });
      this.addFx({ type: 'flash', x: p.x, y: p.y - 40, r: 420, t: 0, life: 0.4, color });
      this.spawnBurst(p.x, p.y - 40, 64, fxName, { speed: 820, size: 7, z: 16 });
      if (heroId === 'kenari') {
        for (let i = 0; i < 26; i++) { const a = rand(TAU), r = Math.sqrt(Math.random()) * 450; this.addFx({ type: 'arrowRain', x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.85, t: 0, life: 0.5, delay: rand(0, 0.16), color: '#ffe27a' }); }
      } else if (heroId === 'baruna') {
        for (let i = 0; i < 9; i++) { const a = rand(TAU), r = i === 0 ? 0 : rand(150, 440); this.addFx({ type: 'lightning', x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.85, t: 0, life: 0.42, delay: rand(0, 0.12), seed: rand(100), color: '#bff8ff' }); }
      } else {
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + rand(-0.2, 0.2); this.addFx({ type: 'slash', x: p.x, y: p.y, angle: a, arc: 1.6, reach: 440, t: 0, life: 0.36, color: i % 2 ? '#ffd24a' : '#fff6e0', sweep: i % 2 ? 1 : -1, style: 'claw' }); }
        this.addFx({ type: 'tiger', x: p.x, y: p.y, angle: p.facing, t: 0, life: 1.15, scale: 1.25 });
      }
    }
  }

  damagePlayer(amount, sx, sy, opts = {}) {
    const p = this.player;
    if (this.state !== 'playing' || this.downAnim > 0) return false;
    if (p.invuln > 0 || p.dash || p.ult) return false;
    const hs = this.team[this.activeId], def = HEROES[this.activeId];
    if (!hs.alive) return false;
    let dmg = amount * (this.stage.bossRush ? 0.9 : this.stage.dmgMult) * def.defense;
    const armored = !!(p.attack && p.attack.armor);
    if (armored) dmg *= 0.8;
    dmg = Math.max(1, Math.round(dmg));
    hs.hp -= dmg;
    this.stats.damageTaken += dmg;
    hs.musou = Math.min(100, hs.musou + dmg * 0.22 * this.mods.musouGain * (this.activeId === 'lodaya' ? 1.5 : 1));
    p.invuln = Math.max(p.invuln, 0.72);
    p.hurtT = 0.32;
    if (!armored) { p.attack = null; p.buffer = null; }
    if (!armored) {
      const a = Math.atan2(p.y - sy, p.x - sx);
      const kb = opts.kb || 300;
      const dist = Math.min(70, kb * 0.055);
      p.x = clamp(p.x + Math.cos(a) * dist, FIELD.x0, FIELD.x1);
      p.y = clamp(p.y + Math.sin(a) * dist, FIELD.y0, FIELD.y1);
    }
    this.resetCombo();
    this.addFloater(p.x + rand(-10, 10), p.y - 68, `-${dmg}`, '#ff5c4d', { life: 0.8, size: 22, rise: 56 });
    this.spawnBurst(p.x, p.y - 36, 10, ['#ff6b4d', '#ffd24a', '#ffffff'], { speed: 300, size: 4 });
    audio.sfx('hurt', { volume: 0.8 });
    this.addShake(armored ? 6 : 11); this.punchZoom(0.02);
    if (this.hooks.onHurt) this.hooks.onHurt({ dmg, hp: hs.hp, maxHp: hs.maxHp });
    if (hs.hp <= 0) { hs.hp = 0; this.downActiveHero(); }
    return true;
  }

  downActiveHero() {
    const prev = this.activeId, hs = this.team[prev], p = this.player;
    hs.alive = false; hs.hp = 0;
    p.attack = null; p.ult = null; p.dash = null; p.buffer = null; p.invuln = 3.0;
    this.ultFx = null;
    this.resetCombo();
    this.addShake(16); this.flash = Math.max(this.flash, 0.32); this.triggerSlowmo(0.62, 0.3);
    audio.sfx('heroDown', { volume: 0.9 });
    this.addFx({ type: 'ring', x: p.x, y: p.y, r: 20, maxR: 210, t: 0, life: 0.45, color: HEROES[prev].color, width: 10 });
    this.spawnBurst(p.x, p.y - 40, 30, [HEROES[prev].color, '#ffffff', '#ffd24a'], { speed: 420, size: 5 });
    if (this.hooks.onPlayerDown) this.hooks.onPlayerDown({ heroId: prev });
    const next = HERO_ORDER.find((id) => id !== prev && this.team[id].alive);
    if (next) { this.autoSwitch = next; this.downAnim = 0.66; }
    else this.triggerDefeat();
  }

  triggerDefeat() {
    this.state = 'defeat';
    this.defeatTimer = 1.6; this.defeatSent = false;
    this.player.invuln = 99; this.ultFx = null;
    audio.stopMusic(); audio.sfx('gameover');
    this.triggerSlowmo(1.2, 0.3); this.addShake(14);
    if (this.hooks.onDefeat) this.hooks.onDefeat();
  }

  // ============================== TARGET QUERIES & DAMAGE ==============================
  targetsArc(x, y, angle, reach, arc) {
    const res = [];
    for (const e of this.queryGrid(x, y, reach + 96)) {
      if (e.dead || e.spawnT > 0.25) continue;
      if (e.isBoss && (e.hidden || e.state === 'dead')) continue;
      const dx = e.x - x, dy = e.y - y, d = Math.hypot(dx, dy), rr = e.radius || 20;
      if (d > reach + rr * 0.85) continue;
      if (d > rr * 0.6) {
        const da = Math.abs(angDiff(Math.atan2(dy, dx), angle));
        if (da > arc / 2 + 0.17) continue;
      }
      res.push(e);
    }
    for (const d of this.destructibles) {
      if (d.dead) continue;
      const dx = d.x - x, dy = d.y - y, dist = Math.hypot(dx, dy);
      if (dist > reach + d.r * 0.85) continue;
      if (dist > 14 && Math.abs(angDiff(Math.atan2(dy, dx), angle)) > arc / 2 + 0.24) continue;
      res.push(d);
    }
    return res;
  }

  targetsCircle(x, y, r) {
    const res = [];
    for (const e of this.queryGrid(x, y, r + 100)) {
      if (e.dead || e.spawnT > 0.25) continue;
      if (e.isBoss && (e.hidden || e.state === 'dead')) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      const rr = e.radius || 20;
      if (d <= r + rr * (e.isBoss ? 0.55 : 0.68)) res.push(e);
    }
    for (const d of this.destructibles) {
      if (d.dead) continue;
      if (Math.hypot(d.x - x, d.y - y) <= r + d.r * 0.72) res.push(d);
    }
    return res;
  }

  targetsLine(x, y, angle, len, width) {
    const res = [];
    const ux = Math.cos(angle), uy = Math.sin(angle);
    const mx = x + ux * len * 0.5, my = y + uy * len * 0.5;
    const qr = len * 0.5 + width * 0.5 + 100;
    for (const e of this.queryGrid(mx, my, qr)) {
      if (e.dead || e.spawnT > 0.25) continue;
      if (e.isBoss && (e.hidden || e.state === 'dead')) continue;
      const px = e.x - x, py = e.y - y, rr = e.radius || 20;
      const fwd = px * ux + py * uy, side = Math.abs(px * uy - py * ux);
      if (fwd < -rr * 0.5 || fwd > len + rr * 0.65) continue;
      if (side > width / 2 + rr * 0.8) continue;
      res.push(e);
    }
    for (const d of this.destructibles) {
      if (d.dead) continue;
      const px = d.x - x, py = d.y - y;
      const fwd = px * ux + py * uy, side = Math.abs(px * uy - py * ux);
      if (fwd < -d.r * 0.5 || fwd > len + d.r * 0.6) continue;
      if (side > width / 2 + d.r * 0.8) continue;
      res.push(d);
    }
    return res;
  }

  isImmune(e) {
    return e.isBoss && (e.invuln > 0 || e.state === 'intro' || e.state === 'phase' || e.state === 'dead' || e.hidden);
  }

  applyPlayerHit(e, hit, meta) {
    if (!e || e.dead) return 'none';
    if (e.isDestructible) { this.damageDestructible(e, hit, meta); return 'hit'; }
    if (e.spawnT > 0.25) return 'none';
    if (this.isImmune(e)) {
      if (this.time - (e.immuneToastT || -9) > 0.6) {
        e.immuneToastT = this.time;
        this.addFloater(e.x, e.y - e.height - 16, 'KEBAL!', '#ffe9a8', { life: 0.5, size: 19, rise: 26 });
        audio.sfx('block', { volume: 0.3, pitch: 0.7 });
      }
      return 'immune';
    }

    // Shield guards frontal non-breaking hits while ready.
    if (!e.isBoss && e.kind === 'perisai' && !hit.guardBreak && !e.launched && e.state !== 'hit' && e.state !== 'stagger') {
      const facingAng = Math.atan2(e.facingY, e.facingX);
      const attackerAng = Math.atan2(meta.sy - e.y, meta.sx - e.x);
      const blockable = e.state === 'chase' || e.state === 'recover' || e.state === 'spawn';
      if (blockable && Math.cos(angDiff(attackerAng, facingAng)) > 0.2) {
        this.addFx({ type: 'spark', x: e.x + Math.cos(facingAng) * 24, y: e.y - 40, t: 0, life: 0.22, color: '#ffe27a' });
        if (Math.random() < 0.45) this.addFloater(e.x, e.y - e.height - 6, 'TANG!', '#dbe6f2', { life: 0.42, size: 17, rise: 24 });
        audio.sfx('block', { volume: 0.45, pitch: rand(0.9, 1.1) });
        this.triggerHitstop(0.02);
        return 'blocked';
      }
    }

    const heroId = meta.heroId || this.activeId;
    const heroDef = HEROES[heroId] || HEROES[this.activeId];
    const hs = this.team[heroId] || this.team[this.activeId];
    const isHeavy = !!hit.heavy;
    const isUlt = !!hit.isUlt;
    let dmg = hit.dmg * heroDef.attackMult * this.mods.dmgMult;
    if (isHeavy) dmg *= this.mods.heavyDmgMult;
    if (!isUlt && isHeavy) dmg *= e.isBoss ? 1.12 : 1.04;
    if (heroId === 'baruna' && (e.launched || e.z > 6 || e.state === 'stagger' || e.state === 'windup' || (e.isBoss && e.exposedT > 0))) dmg *= 1.15;
    let critChance = this.mods.critChance + (heroId === 'kenari' && (e.launched || e.z > 6) ? 0.18 : 0);
    if (isUlt) critChance *= 0.35;
    const crit = Math.random() < critChance;
    if (crit) dmg *= this.mods.critMult;
    if (e.isBoss && e.exposedT > 0) dmg *= 1.5;
    dmg = Math.max(1, Math.round(dmg));

    e.hp -= dmg;
    e.hitFlash = 1;

    this.addCombo(1);
    this.stats.score += Math.round(dmg * 0.12);
    const fsize = crit ? 25 : dmg >= 150 ? 20 : dmg >= 80 ? 18 : 16;
    const maxFloaters = isUlt ? 46 : 60;
    if (crit || this.floaters.length < maxFloaters) {
      this.addFloater(e.x + rand(-20, 20), e.y - (e.isBoss ? Math.min(120, e.height * 0.55) : 58) - rand(0, 10), `${dmg}${crit ? '!' : ''}`, crit ? '#ffd24a' : isUlt ? '#fff1b8' : '#fff7e8', { life: crit ? 0.62 : 0.5, size: fsize, crit, rise: 46 });
    }
    if (crit) this.addFx({ type: 'flash', x: e.x, y: e.y - (e.isBoss ? 70 : 38), r: e.isBoss ? 96 : 54, t: 0, life: 0.18, color: '#ffe27a' });
    audio.sfx(crit ? 'crit' : (hit.sfx || 'hit1'), { volume: clamp(0.3 + dmg / 280, 0.28, 0.82), pitch: rand(0.93, 1.08) });
    // tiered hitstop: light 0.025-0.033 / heavy 0.06-0.075 / finisher 0.09-0.11; crit +0.017; crowd +0.008
    const crowd = meta.crowd || 0;
    const hsTier = Math.min(0.12, (hit.hitstop || 0.025) + (crit ? 0.017 : 0) + (isHeavy ? 0.012 : 0) + (crowd > 2 ? 0.008 : 0));
    this.triggerHitstop(hsTier);
    this.addShake(Math.min(9, 1.4 + dmg * 0.024));
    if (dmg > 70) this.punchZoom(0.01);
    this.spawnHitSparks(e.x + rand(-10, 10), e.y - (e.isBoss ? 70 : 38), crit ? '#ffe27a' : (meta.color || '#ffd24a'), crit ? 11 : (isHeavy ? 7 : 5), crit);

    if (hs && hs.alive) {
      const gain = (hit.musou !== undefined ? hit.musou : (isHeavy ? 1.7 : 0.85)) * this.mods.musouGain * (heroId === 'lodaya' ? 1.12 : 1) * (1 + Math.min(1.2, this.combo * 0.003));
      hs.musou = Math.min(100, hs.musou + gain);
      if (hs.musou >= 100 && !hs.readyNotified) {
        hs.readyNotified = true;
        if (heroId === this.activeId && this.hooks.onMusouReady) this.hooks.onMusouReady({ heroId });
      }
    }

    if (e.isBoss) {
      if (e.hp <= 0) {
        e.hp = 0;
        if (e.kind === 'koruptor' && e.phase === 1) { this.triggerPhase2(e); return 'phase'; }
        this.killBoss(e); return 'kill';
      }
      // Preman / Taipan enrage at half health
      if (!e.enraged && (e.kind === 'preman' || e.kind === 'taipan') && e.hp <= e.maxHp * 0.5) {
        e.enraged = true; e.rage = true;
        e.attackCd = Math.min(e.attackCd, 0.4);
        this.addFx({ type: 'ring', x: e.x, y: e.y, r: 30, maxR: 320, t: 0, life: 0.55, color: '#ff5c3d', width: 16 });
        this.addFx({ type: 'flash', x: e.x, y: e.y - 60, r: 220, t: 0, life: 0.4, color: '#ff8b3d' });
        this.spawnBurst(e.x, e.y - 50, 28, ['#ff5c3d', '#ffd24a', '#ffffff'], { speed: 520, size: 6, z: 24 });
        this.addShake(14); this.punchZoom(0.035); audio.sfx('bossRoar', { volume: 0.75 });
        if (this.hooks.onBossEnrage) this.hooks.onBossEnrage({ boss: e });
      }
      return crit ? 'crit' : 'hit';
    }

    if (e.hp <= 0) { this.killEnemy(e, meta); return 'kill'; }

    // Reactions
    let dx = meta.dirX, dy = meta.dirY;
    if (dx === undefined || dy === undefined) { const a = meta.angle || 0; dx = Math.cos(a); dy = Math.sin(a); }
    if (hit.launch && hit.launch > 0) {
      e.launched = true; e.state = 'launched'; e.z = Math.max(4, e.z || 0); e.vz = hit.launch * 1.22;
      const kbm = Math.max(hit.knock || 300, 280);
      e.kbx = dx * kbm; e.kby = dy * kbm; e.tumble = 0; e.tumbleDir = Math.random() < 0.5 ? -1 : 1;
      e.anim = 'hit'; e.animT = 0;
    } else {
      const kbm = hit.knock || 0;
      e.kbx = dx * kbm; e.kby = dy * kbm;
      if (e.kind === 'perisai' && hit.guardBreak) {
        const wasStagger = e.state === 'stagger';
        e.state = 'stagger'; e.stateT = 1.35; e.anim = 'stagger'; e.animT = 0;
        if (!wasStagger && !isUlt && hit.heavy && Math.random() < 0.5) this.addFloater(e.x, e.y - e.height - 4, 'TAMENG PECAH!', '#ffe9a8', { life: 0.5, size: 16, rise: 24 });
      } else if (e.state === 'stagger') {
        e.stateT = Math.max(e.stateT, 0.4);
      } else {
        e.state = 'hit'; e.stateT = hit.stun || (isHeavy ? 0.3 : 0.2); e.anim = 'hit'; e.animT = 0;
      }
    }
    return crit ? 'crit' : 'hit';
  }

  killEnemy(e, meta) {
    if (e.dead) return;
    e.dead = true;
    this.stats.kills++;
    this.quotaKills++;
    const mult = 1 + Math.min(2, this.combo * 0.004);
    const pts = Math.round(e.score * mult);
    this.stats.score += pts;
    const cols = e.kind === 'tikus' ? ['#5c6470', '#c73a2e', '#f4e8d2', '#ffd24a']
      : e.kind === 'penjarah' ? ['#7c7a3a', '#d7a64a', '#e8dcc2', '#ff9a3d']
      : ['#2b2b36', '#f6b93b', '#ffd24a', '#f4e8d2'];
    this.spawnBurst(e.x, e.y - 30, 16, cols, { speed: 390, size: 5 });
    for (let i = 0; i < 3; i++) {
      this.addParticle({ type: 'paper', x: e.x + rand(-10, 10), y: e.y - 30, z: rand(10, 50), vx: rand(-170, 170), vy: rand(-120, 80), vz: rand(160, 340), life: rand(0.6, 1.1), size: rand(9, 14), color: '#e9f5d0', grav: 420 });
    }
    this.addFx({ type: 'puff', x: e.x, y: e.y - 24, t: 0, life: 0.38, size: e.height * 0.85 });
    audio.sfx('enemyDie', { volume: 0.5, pitch: rand(0.85, 1.2) });
    this.dropLoot(e.x, e.y, e.kind);
    if (this.time - this.lastKillQuip > 3.4 && Math.random() < 0.32 && this.hooks.onKillQuip) {
      this.lastKillQuip = this.time;
      this.hooks.onKillQuip({ x: e.x, y: e.y });
    }
  }

  dropLoot(x, y, kind = 'tikus') {
    const type = ENEMY_TYPES[kind] || ENEMY_TYPES.tikus;
    const roll = (p) => Math.random() < p;
    if (roll(type.coinChance)) this.spawnPickup(x + rand(-14, 14), y + rand(-10, 10), 'coin');
    if (roll(type.healChance)) this.spawnPickup(x + rand(-14, 14), y + rand(-10, 10), 'heal');
    if (roll(type.orbChance)) this.spawnPickup(x + rand(-14, 14), y + rand(-10, 10), 'orb');
  }

  spawnPickup(x, y, type) {
    this.pickups.push({
      x: clamp(x, FIELD.x0 + 20, FIELD.x1 - 20), y: clamp(y, FIELD.y0 + 20, FIELD.y1 - 20),
      type, t: 0, vx: rand(-110, 110), vy: rand(-80, 80), z: 14, vz: rand(130, 240), dead: false, phase: rand(6),
    });
  }

  spawnBossLoot(x, y) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      this.pickups.push({ x: x + Math.cos(a) * rand(50, 110), y: y + Math.sin(a) * rand(40, 90), type: 'coin', t: 0, vx: Math.cos(a) * rand(180, 320), vy: Math.sin(a) * rand(150, 260), z: 20, vz: rand(240, 420), dead: false, phase: rand(6) });
    }
    this.spawnPickup(x - 44, y + 30, 'heal');
    this.spawnPickup(x + 44, y + 30, 'heal');
    this.spawnPickup(x, y + 54, 'orb');
  }

  damageDestructible(d, hit, meta) {
    if (d.dead) return;
    d.hp -= (hit.dmg || 30) * (hit.isUlt ? 1.6 : 1) * (hit.heavy ? 1.15 : 1);
    d.hitFlash = 1;
    if (d.hp <= 0) {
      d.dead = true;
      this.stats.score += 25;
      const cols = d.type === 'barrel' ? ['#c7432f', '#8d2a22', '#f6b93b', '#ffe9a8'] : d.type === 'urn' || d.type === 'goldpile' ? ['#f6b93b', '#ffd97a', '#fff3c4', '#8a5a16'] : ['#9a6a3a', '#c18b54', '#5e3a1f', '#ffe9a8'];
      for (let i = 0; i < 14; i++) this.addParticle({ type: 'debris', x: d.x + rand(-16, 16), y: d.y - rand(4, 26), z: rand(10, 40), vx: rand(-260, 260), vy: rand(-200, 120), vz: rand(200, 440), life: rand(0.5, 0.9), size: rand(5, 10), color: pick(cols), grav: 900, vr: rand(-10, 10) });
      this.addFx({ type: 'puff', x: d.x, y: d.y - 20, t: 0, life: 0.35, size: 70 });
      audio.sfx('explosion', { volume: 0.45, pitch: rand(1.1, 1.3) });
      this.addShake(5);
      const nCoins = d.type === 'goldpile' ? 4 : 2;
      for (let i = 0; i < nCoins; i++) this.spawnPickup(d.x + rand(-24, 24), d.y + rand(-16, 16), 'coin');
      if (Math.random() < 0.32) this.spawnPickup(d.x, d.y + 10, 'heal');
      else if (Math.random() < 0.22) this.spawnPickup(d.x, d.y + 10, 'orb');
    } else {
      this.spawnHitSparks(d.x + rand(-8, 8), d.y - 22, '#ffd24a', 4, false);
      audio.sfx('block', { volume: 0.28, pitch: 1.25 });
    }
  }

  // ============================== FX / PARTICLES / FLOATERS HELPERS ==============================
  addFx(fx) {
    if (!fx) return;
    if (fx.t === undefined) fx.t = 0;
    if (fx.delay === undefined) fx.delay = 0;
    this.fx.push(fx);
  }

  addParticle(p) {
    if (this.particles.length > 900) this.particles.splice(0, 80);
    this.particles.push({
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0.5, maxLife: 0.5, size: 4, color: '#ffffff',
      type: 'dot', grav: 0, drag: 0, rot: 0, vr: 0, delay: 0, seed: Math.random() * TAU, ...p, maxLife: p.life || 0.5,
    });
  }

  addFloater(x, y, text, color = '#fff7e8', opts = {}) {
    if (this.floaters.length > 78) this.floaters.shift();
    this.floaters.push({ x, y, text: String(text), color, t: 0, life: opts.life || 0.62, size: opts.size || 19, rise: opts.rise || 46, crit: !!opts.crit, seed: Math.random() * TAU });
  }

  spawnHitSparks(x, y, color, count = 6, crit = false) {
    for (let i = 0; i < count; i++) {
      const a = rand(TAU), sp = rand(180, crit ? 600 : 400);
      this.addParticle({
        type: 'spark', x, y, z: rand(0, 18), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(50, 240),
        life: rand(0.16, 0.32), size: rand(2, 3.8), color: i % 3 === 0 ? '#ffffff' : color, grav: 380, drag: 2.2,
      });
    }
  }

  spawnBurst(x, y, count, colors, opts = {}) {
    for (let i = 0; i < count; i++) {
      const a = rand(TAU), sp = (opts.speed || 380) * rand(0.35, 1.15);
      this.addParticle({
        type: opts.type || 'dot', x: x + rand(-6, 6), y: y + rand(-6, 6), z: (opts.z !== undefined ? opts.z : 24) + rand(-8, 16),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8, vz: (opts.vz !== undefined ? opts.vz : rand(60, 260)),
        life: rand(0.3, 0.66), size: (opts.size || 5) * rand(0.65, 1.2), color: pick(colors),
        grav: opts.grav !== undefined ? opts.grav : 460, drag: 1.4, vr: rand(-8, 8), rot: rand(TAU),
      });
    }
  }

  spawnDust(x, y, n = 2) {
    for (let i = 0; i < n; i++) {
      this.addParticle({ type: 'smoke', x: x + rand(-12, 12), y: y + rand(-6, 8), z: rand(0, 12), vx: rand(-50, 50), vy: rand(-30, 20), vz: rand(10, 50), life: rand(0.35, 0.6), size: rand(14, 24), color: '#d9c2a0', grav: -20, drag: 2 });
    }
  }

  // ============================== BOSSES ==============================
  makeBoss(kind, x, y, opts = {}) {
    const cfg = BOSSES[kind];
    const rush = !!opts.rush;
    const mult = rush ? 0.8 : 1;
    const hp = Math.round(cfg.hp * mult);
    return {
      kind, bossType: kind, isBoss: true, loreKey: cfg.loreKey, name: cfg.name, title: cfg.title,
      x, y, radius: cfg.radius, height: cfg.height, speed: cfg.speed, phase: 1, rush,
      hp, maxHp: hp, score: cfg.score, state: 'intro', stateT: 0, introDur: rush ? 1.6 : 2.4,
      attackCd: 0.6, lastAttack: '', act: null, exposedT: 0, invuln: 99, hidden: false, enraged: false, rage: false, dead: false,
      facingX: 0, facingY: 1, flip: false, hitFlash: 0, spawnT: 0, anim: 'roar', animT: 0,
      attackKind: '', attackT: 0, kbx: 0, kby: 0, immuneToastT: -9, aura: 1, phaseDur: 3.1, laserDir: 1,
      baseHpMult: mult, spawnT: 0,
    };
  }

  spawnBoss(kind) {
    if (this.bossSpawned) return;
    this.bossSpawned = true; this.bossDelay = 0;
    const rush = !!this.stage.bossRush;
    const p = this.player;
    // Appear on-screen in front of the player (above them), clamped to the arena.
    let bx = clamp(p.x + rand(-170, 170), FIELD.x0 + 90, FIELD.x1 - 90);
    let by = p.y - rand(300, 350);
    if (by < FIELD.y0 + 120) by = clamp(p.y + rand(280, 330), FIELD.y0 + 120, FIELD.y1 - 150);
    if (Math.hypot(bx - p.x, by - p.y) < 220) bx = clamp(p.x + (p.x < STAGE_W / 2 ? 260 : -260), FIELD.x0 + 90, FIELD.x1 - 90);
    by = clamp(by, FIELD.y0 + 90, FIELD.y1 - 150);
    const e = this.makeBoss(kind, bx, by, { rush });
    e.facingX = Math.sign(p.x - bx) || 1; e.facingY = 1; e.flip = e.facingX < 0;
    this.enemies.push(e); this.boss = e;
    this.addFx({ type: 'ring', x: bx, y: by, r: 30, maxR: 330, t: 0, life: 0.62, color: '#ff5c3d', width: 15 });
    this.addFx({ type: 'ring', x: bx, y: by, r: 20, maxR: 220, t: 0, life: 0.42, color: '#ffd24a', width: 8 });
    this.addFx({ type: 'puff', x: bx, y: by - 50, t: 0, life: 0.65, size: 270 });
    this.addFx({ type: 'flash', x: bx, y: by - 60, r: 260, t: 0, life: 0.4, color: '#ffb13b' });
    this.spawnBurst(bx, by - 60, 34, ['#ff5c3d', '#ffd24a', '#2a1a15', '#ffffff'], { speed: 540, size: 6 });
    this.addShake(16); this.punchZoom(0.05);
    audio.playMusic('boss'); audio.sfx('bossRoar'); audio.sfx('gong');
    this.triggerSlowmo(0.45, 0.35);
    if (this.hooks.onBossSpawn) this.hooks.onBossSpawn({ boss: e, rush, stage: this.stage });
  }

  bossChooseAttack(e, dist) {
    let opts;
    const adds = this.countAdds();
    if (e.kind === 'preman') {
      opts = [
        { n: 'swipe', w: dist < 200 ? 4.5 : 0.15 },
        { n: 'slam', w: dist < 560 ? 3.1 : 1.2 },
        { n: 'charge', w: dist > 170 ? 2.3 : 0.35 },
        { n: 'whirl', w: dist < 310 ? 2.6 : 0.25 },
      ];
    } else if (e.kind === 'taipan') {
      opts = [
        { n: 'slam', w: dist < 230 ? 4.6 : 0.25 },
        { n: 'cannon', w: dist > 150 ? 3.0 : 0.7 },
        { n: 'goldRain', w: 2.7 },
        { n: 'summon', w: adds < 8 ? 1.0 : 0 },
      ];
    } else if (e.kind === 'koruptor') {
      opts = [
        { n: 'gavel', w: dist < 290 ? 4.0 : 1.3 },
        { n: 'bribes', w: dist > 130 ? 2.6 : 0.8 },
        { n: 'lari', w: 1.9 },
        { n: 'summon', w: adds < 10 ? 0.9 : 0 },
      ];
    } else {
      opts = [
        { n: 'tentacle', w: 3.25 },
        { n: 'rain', w: 2.65 },
        { n: 'sweep', w: 2.35 },
        { n: 'summon', w: adds < 8 ? 0.8 : 0 },
      ];
    }
    for (const o of opts) if (o.n === e.lastAttack) o.w *= 0.07;
    const total = opts.reduce((s, o) => s + o.w, 0);
    let r = Math.random() * total, chosen = opts[0].n;
    for (const o of opts) { r -= o.w; if (r <= 0) { chosen = o.n; break; } }
    this.startBossAttack(e, chosen);
  }

  startBossAttack(e, name) {
    const p = this.player, mult = e.enraged ? 1.08 : 1;
    const act = { name, t: 0, dur: 1.2, recover: 0.7, expose: 0, events: [], update: null, charge: null, dash: null, attackAngle: 0 };
    e.lastAttack = name; e.state = 'attack'; e.act = act; e.anim = 'windup'; e.attackKind = name; e.attackT = 0; e.animT = 0;
    e.rage = !!e.enraged;
    const ev = (t, fn) => act.events.push({ t, fn });
    const facePlayer = () => { const a = Math.atan2(p.y - e.y, p.x - e.x); e.facingX = Math.cos(a); e.facingY = Math.sin(a); e.flip = e.facingX < 0; return a; };
    const zoneCircle = (x, y, r, dur, color = '#ff5136') => this.addFx({ type: 'zone', shape: 'circle', x, y, r, t: 0, dur, color });
    const zoneLine = (x, y, angle, len, width, dur, color = '#ff5136') => this.addFx({ type: 'zone', shape: 'line', x, y, angle, len, width, t: 0, dur, color });
    const zoneCone = (x, y, angle, r, arc, dur, color = '#ff5136') => this.addFx({ type: 'zone', shape: 'cone', x, y, angle, r, arc, t: 0, dur, color });
    const slashFX = (x, y, angle, reach, color = '#ff5c3d') => this.addFx({ type: 'slash', x, y, angle, arc: 1.75, reach, t: 0, life: 0.24, color, sweep: 1, style: 'enemy' });
    const inCone = (x, y, angle, range, arc) => {
      const dx = p.x - x, dy = p.y - y; const d = Math.hypot(dx, dy);
      return d <= range + 18 && Math.abs(angDiff(Math.atan2(dy, dx), angle)) <= arc / 2 + 0.14;
    };

    if (name === 'swipe') {
      act.attackAngle = facePlayer(); act.dur = 0.98; act.recover = 0.56;
      zoneCone(e.x, e.y, act.attackAngle, 138, 1.72, 0.56);
      ev(0.56, () => {
        e.anim = 'attack'; e.attackKind = 'swipe'; e.attackT = 0.65;
        slashFX(e.x, e.y, act.attackAngle, 140);
        audio.sfx('swing2', { volume: 0.7, pitch: 0.75 });
        if (inCone(e.x, e.y, act.attackAngle, 140, 1.72)) this.damagePlayer(25 * mult, e.x, e.y, { kb: 430 });
      });
    } else if (name === 'slam') {
      const isTai = e.kind === 'taipan';
      const tx = clamp(p.x + p.vx * 0.12, FIELD.x0 + 30, FIELD.x1 - 30), ty = clamp(p.y + p.vy * 0.12, FIELD.y0 + 30, FIELD.y1 - 30);
      const r = isTai ? 168 : 160, delay = isTai ? 0.86 : 0.84;
      facePlayer(); act.dur = delay + 0.42; act.recover = isTai ? 0.74 : 0.7; act.attackKind = 'slam';
      zoneCircle(tx, ty, r, delay, isTai ? '#ffd24a' : '#ff5136');
      ev(delay, () => {
        e.anim = 'attack'; e.attackKind = 'slam'; e.attackT = 0.6;
        if (Math.hypot(p.x - tx, p.y - ty) <= r + 16) this.damagePlayer((isTai ? 31 : 29) * mult, tx, ty, { kb: 560 });
        this.bossExplosion(tx, ty, r, isTai ? '#ffd24a' : '#ff8b3d');
        audio.sfx('bossSlam', { volume: 0.9 });
        this.addShake(15); this.punchZoom(0.02);
      });
    } else if (name === 'charge') {
      act.attackAngle = facePlayer(); act.dur = 1.26; act.recover = 0.8; act.attackKind = 'charge';
      zoneLine(e.x, e.y, act.attackAngle, 560, 106, 0.62);
      ev(0.62, () => {
        e.anim = 'attack'; e.attackKind = 'charge'; e.attackT = 0.5;
        audio.sfx('swing3', { volume: 0.7, pitch: 0.7 });
        act.charge = { left: 540, hit: false, angle: act.attackAngle, speed: 920 };
      });
      act.update = (dt) => {
        if (!act.charge) return;
        const c = act.charge;
        const step = Math.min(c.left, c.speed * dt);
        const ox = e.x, oy = e.y;
        e.x = clamp(e.x + Math.cos(c.angle) * step, FIELD.x0 + 40, FIELD.x1 - 40);
        e.y = clamp(e.y + Math.sin(c.angle) * step, FIELD.y0 + 50, FIELD.y1 - 40);
        const moved = Math.hypot(e.x - ox, e.y - oy);
        c.left -= moved || step;
        if (Math.random() < 0.5) this.spawnDust(e.x, e.y + 10, 1);
        if (!c.hit && Math.hypot(p.x - e.x, p.y - e.y) < e.radius + 36) {
          c.hit = true;
          this.damagePlayer(27 * mult, e.x - Math.cos(c.angle) * 40, e.y - Math.sin(c.angle) * 40, { kb: 660 });
        }
        if (moved < 1) c.left = 0;
        if (c.left <= 0) act.t = Math.max(act.t, act.dur - 0.05);
      };
    } else if (name === 'whirl') {
      facePlayer(); act.dur = 1.62; act.recover = 0.72; act.attackKind = 'sweep';
      zoneCircle(e.x, e.y, 176, 0.5, '#ff5136');
      for (let k = 0; k < 4; k++) {
        ev(0.5 + k * 0.28, () => {
          e.anim = 'attack'; e.attackKind = 'sweep'; e.attackT = 0.5;
          this.addFx({ type: 'slash', x: e.x, y: e.y, angle: e.attackAngle + k * 1.4, arc: 2.2, reach: 176, t: 0, life: 0.26, color: '#ff8b3d', sweep: 1, style: 'spin' });
          this.addFx({ type: 'ring', x: e.x, y: e.y, r: 30, maxR: 182, t: 0, life: 0.28, color: '#ffb13b', width: 7 });
          audio.sfx('swing2', { volume: 0.65, pitch: 0.8 + k * 0.05 });
          if (Math.hypot(p.x - e.x, p.y - e.y) <= 184) this.damagePlayer(16 * mult, e.x, e.y, { kb: 420 });
        });
      }
      act.update = (dt) => {
        if (act.t < 0.5) return;
        const a = Math.atan2(p.y - e.y, p.x - e.x);
        e.x = clamp(e.x + Math.cos(a) * 138 * dt, FIELD.x0 + 40, FIELD.x1 - 40);
        e.y = clamp(e.y + Math.sin(a) * 138 * dt, FIELD.y0 + 50, FIELD.y1 - 40);
      };
    } else if (name === 'cannon') {
      act.attackAngle = facePlayer(); act.dur = 1.3; act.recover = 0.7; act.attackKind = 'cannon';
      zoneLine(e.x, e.y, act.attackAngle, 720, 96, 0.62, '#ffd24a');
      const volleys = e.enraged ? 4 : 3;
      for (let v = 0; v < volleys; v++) {
        ev(0.6 + v * 0.19, () => {
          e.anim = 'attack'; e.attackKind = 'cannon'; e.attackT = 0.5 + v * 0.15;
          const offs = e.enraged ? [-0.16, 0, 0.16] : [-0.13, 0, 0.13];
          for (const off of offs) {
            const a = act.attackAngle + off;
            this.spawnEnemyProjectileAt(e.x + Math.cos(a) * 52, e.y + Math.sin(a) * 52 - 10, a, 'goldbar', { speed: 660, dmg: 16 * mult, radius: 18, life: 1.25 });
          }
          audio.sfx('shoot', { volume: 0.55, pitch: 0.65 });
          this.addShake(3);
        });
      }
    } else if (name === 'goldRain') {
      facePlayer(); act.dur = 1.8; act.recover = 0.84; act.attackKind = 'goldRain';
      ev(0.46, () => { e.anim = 'attack'; e.attackKind = 'goldRain'; e.attackT = 0.4; audio.sfx('gong', { volume: 0.45 }); });
      const waves = e.enraged ? 5 : 4;
      for (let w = 0; w < waves; w++) {
        ev(0.5 + w * 0.17, () => {
          for (let j = 0; j < 2; j++) {
            const tx = w === 0 && j === 0 ? p.x + p.vx * 0.1 : p.x + rand(-280, 280);
            const ty = w === 0 && j === 0 ? p.y + p.vy * 0.1 : p.y + rand(-220, 220);
            this.spawnPillar(tx, ty, 84, 0.86, 21 * mult);
          }
          audio.sfx('telegraph', { volume: 0.22, pitch: 1.4 });
        });
      }
    } else if (name === 'gavel') {
      const tx = clamp(p.x + p.vx * 0.1, FIELD.x0 + 30, FIELD.x1 - 30), ty = clamp(p.y + p.vy * 0.1, FIELD.y0 + 30, FIELD.y1 - 30);
      facePlayer(); act.dur = 1.27; act.recover = 0.76; act.attackKind = 'slam';
      zoneCircle(tx, ty, 158, 0.84, '#ffd24a');
      ev(0.84, () => {
        e.anim = 'attack'; e.attackKind = 'slam'; e.attackT = 0.6;
        if (Math.hypot(p.x - tx, p.y - ty) <= 158 + 16) this.damagePlayer(31 * mult, tx, ty, { kb: 600 });
        this.bossExplosion(tx, ty, 158, '#ffd24a');
        audio.sfx('bossSlam', { volume: 0.95 });
        this.addShake(16); this.punchZoom(0.02);
      });
    } else if (name === 'bribes') {
      act.attackAngle = facePlayer(); act.dur = 1.36; act.recover = 0.68; act.attackKind = 'cast';
      const offs3 = e.enraged ? [-0.46, -0.23, 0, 0.23, 0.46] : [-0.31, 0, 0.31];
      for (const off of offs3) zoneLine(e.x, e.y, act.attackAngle + off, 720, 58, 0.58, '#ffd24a');
      for (let w = 0; w < 3; w++) {
        ev(0.58 + w * 0.2, () => {
          e.anim = 'attack'; e.attackKind = 'cast'; e.attackT = 0.5 + w * 0.15;
          for (const off of offs3) {
            const a = act.attackAngle + off;
            this.spawnEnemyProjectileAt(e.x + Math.cos(a) * 46, e.y + Math.sin(a) * 46 - 10, a, 'suap', { speed: 480, dmg: 17 * mult, radius: 18, life: 2.2 });
          }
          audio.sfx('shoot', { volume: 0.5, pitch: 0.6 });
          this.addShake(3);
        });
      }
    } else if (name === 'lari') {
      facePlayer(); act.dur = 1.78; act.recover = 0.85; act.attackKind = 'teleport';
      ev(0.26, () => {
        e.hidden = true;
        this.addFx({ type: 'puff', x: e.x, y: e.y - 50, t: 0, life: 0.45, size: 190 });
        this.spawnBurst(e.x, e.y - 50, 18, ['#ffd24a', '#ffb13b', '#2a1a15', '#ffffff'], { speed: 440, size: 5 });
        audio.sfx('spawn', { volume: 0.8, pitch: 0.7 });
      });
      ev(0.5, () => {
        const a = Math.atan2(e.y - p.y, e.x - p.x) + rand(-1.15, 1.15);
        const r = 335;
        e.x = clamp(p.x + Math.cos(a) * r, FIELD.x0 + 60, FIELD.x1 - 60);
        e.y = clamp(p.y + Math.sin(a) * r * 0.82, FIELD.y0 + 60, FIELD.y1 - 60);
        e.hidden = false; e.anim = 'idle'; e.attackKind = 'charge';
        const da = Math.atan2(p.y - e.y, p.x - e.x);
        e.facingX = Math.cos(da); e.facingY = Math.sin(da); e.flip = e.facingX < 0;
        act.dash = { angle: da, left: 590, hit: false, speed: 1500, started: false };
        zoneLine(e.x, e.y, da, 650, 112, 0.66, '#ffd24a');
        this.addFx({ type: 'puff', x: e.x, y: e.y - 50, t: 0, life: 0.42, size: 180 });
        this.addFx({ type: 'ring', x: e.x, y: e.y, r: 20, maxR: 150, t: 0, life: 0.3, color: '#ffd24a', width: 7 });
        audio.sfx('telegraph', { volume: 0.4, pitch: 0.8 });
      });
      ev(1.16, () => {
        e.anim = 'attack'; e.attackKind = 'charge'; e.attackT = 0.55;
        audio.sfx('swing3', { volume: 0.8, pitch: 0.65 });
        if (act.dash) act.dash.started = true;
      });
      act.update = (dt) => {
        if (!act.dash || !act.dash.started) return;
        const d = act.dash;
        const step = Math.min(d.left, d.speed * dt);
        const ox = e.x, oy = e.y;
        e.x = clamp(e.x + Math.cos(d.angle) * step, FIELD.x0 + 50, FIELD.x1 - 50);
        e.y = clamp(e.y + Math.sin(d.angle) * step, FIELD.y0 + 60, FIELD.y1 - 50);
        d.left -= Math.hypot(e.x - ox, e.y - oy) || step;
        if (Math.random() < 0.6) this.addFx({ type: 'ghostBoss', x: e.x, y: e.y, kind: e.kind, t: 0, life: 0.22, flip: e.flip });
        if (!d.hit && Math.hypot(p.x - e.x, p.y - e.y) < e.radius + 38) {
          d.hit = true;
          this.damagePlayer(30 * mult, e.x - Math.cos(d.angle) * 50, e.y - Math.sin(d.angle) * 50, { kb: 660 });
        }
        if (d.left <= 0) act.t = Math.max(act.t, act.dur - 0.05);
      };
    } else if (name === 'summon') {
      facePlayer(); const bossKind = e.kind;
      act.dur = 0.98; act.recover = bossKind === 'raksasa' ? 0.74 : 0.68; act.attackKind = 'summon';
      ev(0.48, () => {
        e.anim = 'attack'; e.attackKind = 'summon'; e.attackT = 0.55;
        if (bossKind === 'taipan') this.spawnAddsAround(e.x, e.y, ['perisai', 'perisai', 'penjarah', 'penjarah', 'tikus', 'tikus', 'tikus'].slice(0, e.enraged ? 7 : 6), 300, 0.65);
        else if (bossKind === 'koruptor') this.spawnAddsAround(p.x, p.y, ['tikus', 'tikus', 'tikus', 'penjarah', 'penjarah', 'perisai'], 270, 0.7);
        else this.spawnAddsAround(e.x, e.y, ['perisai', 'perisai', 'penjarah', 'penjarah', 'tikus', 'tikus'], 330, 0.7);
      });
    } else if (name === 'tentacle') {
      facePlayer(); act.dur = 1.72; act.recover = 0.9; act.expose = 1.45; act.attackKind = 'slam';
      ev(0.55, () => {
        e.anim = 'attack'; e.attackKind = 'slam'; e.attackT = 0.5;
        this.addFx({ type: 'ring', x: e.x, y: e.y, r: 80, maxR: 360, t: 0, life: 0.4, color: '#ffb13b', width: 12 });
        audio.sfx('bossRoar', { volume: 0.55, pitch: 0.8 });
        for (let k = 0; k < 7; k++) {
          ev(0.55 + k * 0.115, () => {
            let tx, ty;
            if (k === 0) { tx = p.x + p.vx * 0.12; ty = p.y + p.vy * 0.1; }
            else if (k === 1) { tx = p.x + rand(-110, 110); ty = p.y + rand(-90, 90); }
            else { const a = rand(TAU), r = rand(120, 320); tx = p.x + Math.cos(a) * r; ty = p.y + Math.sin(a) * r * 0.82; }
            this.spawnPillar(tx, ty, 104, 0.85, 25 * mult);
          });
        }
      });
    } else if (name === 'rain') {
      facePlayer(); act.dur = 2.05; act.recover = 1.0; act.expose = 1.55; act.attackKind = 'rain';
      ev(0.55, () => {
        e.anim = 'attack'; e.attackKind = 'rain'; e.attackT = 0.5;
        audio.sfx('gong', { volume: 0.5, pitch: 0.75 });
        this.spawnPillar(p.x + p.vx * 0.1, p.y + p.vy * 0.1, 86, 1.12, 22 * mult);
        this.spawnPillar(p.x + rand(-50, 50), p.y + rand(-40, 40), 82, 1.0, 22 * mult);
        for (let i = 0; i < 12; i++) {
          ev(0.58 + i * 0.058, () => {
            const a = rand(TAU), r = Math.sqrt(Math.random()) * 360;
            this.spawnPillar(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.82, 82, 1.12, 22 * mult);
          });
        }
        for (let i = 0; i < 5; i++) {
          ev(1.02 + i * 0.055, () => {
            const a = rand(TAU), r = rand(40, 290);
            this.spawnPillar(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.82, 80, 0.92, 22 * mult);
          });
        }
      });
    } else if (name === 'sweep') {
      facePlayer(); act.dur = 2.36; act.recover = 0.95; act.expose = 1.65; act.attackKind = 'laser';
      ev(0.62, () => {
        e.anim = 'attack'; e.attackKind = 'laser'; e.attackT = 0.5;
        const base = Math.atan2(p.y - e.y, p.x - e.x);
        const dir = e.laserDir || 1; e.laserDir = -dir;
        this.addFx({ type: 'laser', x: e.x, y: e.y, angle0: base - 1.06 * dir, angle1: base + 1.06 * dir, t: 0, dur: 1.58, activeFrom: 0.26, width: 122, len: 1260, color: '#ffd24a', hitDone: false });
        audio.sfx('laserCharge'); audio.sfx('bossRoar', { volume: 0.45, pitch: 1.1 });
        this.addFx({ type: 'ring', x: e.x, y: e.y, r: 60, maxR: 280, t: 0, life: 0.5, color: '#ffd24a', width: 10 });
      });
      ev(0.9, () => { audio.sfx('laser'); });
    }
  }

  bossExplosion(x, y, r, color = '#ffb13b') {
    this.addFx({ type: 'ring', x, y, r: 26, maxR: r + 44, t: 0, life: 0.45, color, width: 15 });
    this.addFx({ type: 'ring', x, y, r: 14, maxR: r * 0.7, t: 0, life: 0.3, color: '#ffffff', width: 7 });
    this.addFx({ type: 'flash', x, y: y - 40, r: r * 0.95, t: 0, life: 0.26, color });
    this.spawnBurst(x, y - 10, 30, [color, '#fff1b8', '#ff7b3d', '#ffffff'], { speed: 620, size: 6, z: 20 });
    for (let i = 0; i < 8; i++) this.addParticle({ type: 'debris', x: x + rand(-r * 0.4, r * 0.4), y: y + rand(-20, 20), z: 10, vx: rand(-280, 280), vy: rand(-220, 100), vz: rand(260, 520), life: rand(0.5, 0.9), size: rand(6, 11), color: i % 2 ? '#2b1c16' : color, grav: 1000, vr: rand(-10, 10) });
  }

  spawnPillar(x, y, r, delay, dmg) {
    x = clamp(x, FIELD.x0 + 30, FIELD.x1 - 30); y = clamp(y, FIELD.y0 + 30, FIELD.y1 - 30);
    this.addFx({ type: 'pillar', x, y, r, t: 0, delay, dmg, exploded: false });
  }

  spawnEnemyProjectileAt(x, y, angle, kind, opts = {}) {
    const speed = opts.speed || 520;
    this.projectiles.push({
      team: 'enemy', kind, x, y, angle, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, speed,
      radius: opts.radius || 16, dmg: opts.dmg || 15, life: opts.life || 2.2, t: 0, hitDone: false,
      knock: opts.knock || 260, dead: false, trailT: 0, color: opts.color || '#ffd24a', spin: rand(TAU), dead: false,
    });
  }

  clearAdds(poof = false) {
    for (const e of this.enemies) {
      if (!e.isBoss && !e.dead) {
        e.dead = true;
        if (poof) {
          this.addFx({ type: 'puff', x: e.x, y: e.y - 20, t: 0, life: 0.42, size: e.height * 0.85 });
          this.spawnBurst(e.x, e.y - 25, 8, ['#ffe9a8', '#f6b93b', '#ffffff', '#5c6470'], { speed: 300, size: 4 });
        }
      }
    }
  }

  triggerPhase2(e) {
    const bl = (this.lore.BOSS_LORE && this.lore.BOSS_LORE.koruptor) || {};
    e.phase = 2; e.bossType = 'raksasa'; e.kind = 'raksasa';
    e.name = bl.phase2Name || 'RAKSASA KORUPSI';
    e.title = bl.phase2Title || 'Bapak Segala Anggaran';
    const hp2 = Math.round(BOSSES.koruptor.hp2 * (e.rush ? 0.8 : 1));
    e.maxHp = hp2; e.hp = hp2; e.radius = 84; e.height = 300; e.speed = 102;
    e.phaseDur = 3.2; e.state = 'phase'; e.stateT = 0; e.invuln = 99; e.act = null; e.exposedT = 0;
    e.enraged = true; e.rage = true; e.anim = 'roar'; e.animT = 0; e.hitFlash = 0; e.hidden = false; e.spawnT = 0;
    e.attackKind = ''; e.attackT = 0; e.lastAttack = '';
    this.clearAdds(true);
    this.projectiles = this.projectiles.filter((p) => p.team === 'player');
    this.fx = this.fx.filter((f) => f.type !== 'pillar' && f.type !== 'laser');
    const p = this.player;
    this.addFx({ type: 'ring', x: e.x, y: e.y, r: 30, maxR: 600, t: 0, life: 0.85, color: '#ffd24a', width: 24 });
    this.addFx({ type: 'ring', x: e.x, y: e.y, r: 20, maxR: 440, t: 0, life: 0.68, color: '#ff5c3d', width: 15 });
    this.addFx({ type: 'flash', x: e.x, y: e.y - 100, r: 480, t: 0, life: 0.7, color: '#ffd24a' });
    for (let i = 0; i < 5; i++) this.addFx({ type: 'puff', x: e.x + rand(-140, 140), y: e.y - rand(20, 160), t: 0, life: 0.8 + rand(0.35), size: rand(170, 270) });
    this.spawnBurst(e.x, e.y - 90, 70, ['#ffd24a', '#ff5c3d', '#9c1f1a', '#ffffff'], { speed: 820, size: 7, z: 30 });
    this.addFx({ type: 'lightning', x: e.x - 90, y: e.y - 10, t: 0, life: 0.42, seed: 31, color: '#ffd24a' });
    this.addFx({ type: 'lightning', x: e.x + 95, y: e.y - 10, t: 0, life: 0.48, delay: 0.12, seed: 77, color: '#fff1b8' });
    this.triggerSlowmo(0.85, 0.3); this.triggerHitstop(0.18); this.addShake(26); this.punchZoom(0.09); this.flash = Math.max(this.flash, 0.72);
    audio.sfx('bossRoar'); audio.sfx('gong'); audio.sfx('explosion');
    // push player out if swallowed by boss radius
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
    if (d < 170) { p.x = clamp(e.x + (dx / d) * 190, FIELD.x0, FIELD.x1); p.y = clamp(e.y + (dy / d) * 170, FIELD.y0, FIELD.y1); }
    if (this.hooks.onBossPhase2) this.hooks.onBossPhase2({ boss: e });
  }

  killBoss(e) {
    if (e.dead) return;
    e.dead = true; e.hp = 0; e.state = 'dead';
    this.stats.kills++; this.stats.bossesDown++;
    const mult = 1 + Math.min(2, this.combo * 0.004);
    const pts = Math.round(e.score * mult);
    this.stats.score += pts;
    this.addFloater(e.x, e.y - (e.kind === 'raksasa' ? 190 : 120), `+${pts}`, '#ffe27a', { life: 1.1, size: 32, crit: true, rise: 66 });
    this.addFx({ type: 'ring', x: e.x, y: e.y, r: 30, maxR: 580, t: 0, life: 0.9, color: '#ffd24a', width: 24 });
    this.addFx({ type: 'ring', x: e.x, y: e.y, r: 20, maxR: 430, t: 0, life: 0.62, color: '#ffffff', width: 12 });
    this.addFx({ type: 'flash', x: e.x, y: e.y - 70, r: 440, t: 0, life: 0.62, color: '#fff1b8' });
    for (let i = 0; i < 4; i++) this.addFx({ type: 'puff', x: e.x + rand(-110, 110), y: e.y - rand(20, 130), t: 0, life: 0.85 + rand(0.4), size: rand(150, 250) });
    this.spawnBurst(e.x, e.y - 70, 72, ['#ffd24a', '#ff7b3d', '#ffffff', '#9c1f1a'], { speed: 840, size: 7, z: 30 });
    for (let i = 0; i < 16; i++) this.addParticle({ type: 'paper', x: e.x + rand(-60, 60), y: e.y - rand(20, 100), z: rand(20, 90), vx: rand(-330, 330), vy: rand(-250, 170), vz: rand(280, 640), life: rand(1.0, 1.9), size: rand(10, 16), color: pick(['#e9f5d0', '#ffd24a', '#f5ead8']), grav: 360, vr: rand(-8, 8) });
    this.clearAdds(true);
    this.projectiles = this.projectiles.filter((pr) => pr.team === 'player');
    this.fx = this.fx.filter((f) => f.type !== 'pillar' && f.type !== 'laser');
    this.state = 'finishing'; this.finishTimer = 1.95; this.finishSent = false;
    const p = this.player; p.attack = null; p.dash = null; p.ult = null; p.buffer = null; p.invuln = 99; p.vx = 0; p.vy = 0; p.hurtT = 0;
    this.ultFx = null;
    this.triggerSlowmo(1.65, 0.22); this.triggerHitstop(0.16); this.addShake(28); this.punchZoom(0.09); this.flash = Math.max(this.flash, 0.8);
    audio.sfx('bossDie'); audio.playMusic('victory');
    this.spawnBossLoot(e.x, e.y);
    if (this.hooks.onBossDefeated) this.hooks.onBossDefeated({ boss: e, final: this.mode === 'bossrush' || this.stageId === 3 });
  }

  updateBoss(e, dt) {
    e.animT += dt;
    e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
    const p = this.player;
    const dx = p.x - e.x, dy = p.y - e.y, dist = Math.hypot(dx, dy) || 1;

    e.rage = !!e.enraged;
    if (e.state === 'intro') {
      e.stateT += dt;
      e.facingX = dx / dist; e.facingY = dy / dist; if (Math.abs(e.facingX) > 0.1) e.flip = e.facingX < 0;
      e.anim = e.stateT < e.introDur * 0.62 ? 'roar' : 'idle';
      e.animT = clamp(e.stateT / (e.introDur * 0.55), 0, 1);
      if (e.stateT >= e.introDur) { e.state = 'idle'; e.stateT = 0; e.attackCd = 0.45; e.invuln = 0; e.anim = 'idle'; e.animT = 0.5; }
      return;
    }
    if (e.state === 'phase') {
      e.stateT += dt;
      e.anim = 'roar'; e.invuln = 99;
      e.animT = clamp(e.stateT / (e.phaseDur * 0.55), 0, 1);
      if (e.stateT >= e.phaseDur) { e.state = 'idle'; e.stateT = 0; e.invuln = 0; e.attackCd = 0.55; e.anim = 'idle'; e.animT = 0.5; e.attackKind = ''; }
      return;
    }
    if (e.state === 'dead') return;

    if (e.state === 'attack' && e.act) {
      const act = e.act;
      act.t += dt;
      while (act.events.length && act.t >= act.events[0].t) {
        const evn = act.events.shift();
        evn.fn();
      }
      if (act.update) act.update(dt, act);
      e.attackT = clamp(act.t / Math.max(0.2, act.dur), 0, 1);
      e.animT = clamp(act.t / Math.max(0.45, act.dur * 0.5), 0, 1);
      if (act.t >= act.dur) {
        const expose = act.expose || 0, recover = act.recover || 0.7;
        e.act = null; e.state = 'idle'; e.attackKind = ''; e.attackT = 0;
        e.anim = expose > 0 ? 'stagger' : 'idle';
        e.exposedT = expose;
        e.attackCd = recover;
        if (expose > 0 && this.hooks.onCoreExposed) this.hooks.onCoreExposed({ boss: e, time: expose });
      }
      if (Math.abs(e.facingX) > 0.1) e.flip = e.facingX < 0;
      return;
    }

    // idle / exposed
    if (e.exposedT > 0) {
      e.exposedT -= dt;
      e.anim = 'stagger';
      e.attackCd = Math.max(e.attackCd, e.exposedT + 0.1);
      e.facingX = dx / dist; e.facingY = dy / dist; if (Math.abs(e.facingX) > 0.1) e.flip = e.facingX < 0;
      return;
    }

    e.facingX = dx / dist; e.facingY = dy / dist; if (Math.abs(e.facingX) > 0.1) e.flip = e.facingX < 0;
    e.anim = 'idle';
    const want = e.kind === 'raksasa' ? 280 : 240;
    let mv = 0;
    if (dist > want + 50) mv = e.speed; else if (dist < want - 80 && e.kind !== 'raksasa') mv = -e.speed * 0.45;
    if (e.kind === 'raksasa') mv = dist > 300 ? 70 : 0;
    if (mv !== 0) {
      const sp = mv * dt;
      e.x = clamp(e.x + (dx / dist) * sp, FIELD.x0 + 50, FIELD.x1 - 50);
      e.y = clamp(e.y + (dy / dist) * sp, FIELD.y0 + 60, FIELD.y1 - 50);
    }
    const minD = (e.kind === 'raksasa' ? 86 : 44) + p.radius;
    if (dist < minD) {
      const push = minD - dist;
      p.x = clamp(p.x + (dx / dist) * push * 0.6, FIELD.x0, FIELD.x1);
      p.y = clamp(p.y + (dy / dist) * push * 0.6, FIELD.y0, FIELD.y1);
    }
    e.attackCd -= dt;
    if (e.attackCd <= 0) this.bossChooseAttack(e, dist);
  }

  // ============================== ENEMY AI ==============================
  updateEnemies(dt) {
    const p = this.player;
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.animT += dt * (e.anim === 'walk' ? 2.05 : 1);
      e.hitFlash = Math.max(0, e.hitFlash - dt * 6);
      if (e.isBoss) { this.updateBoss(e, dt); continue; }
      if (e.spawnT > 0) {
        e.spawnT -= dt; e.anim = 'spawn';
        if (e.spawnT <= 0) { e.state = 'chase'; e.anim = 'idle'; e.animT = 0; }
        continue;
      }
      if (e.launched) {
        e.z += e.vz * dt; e.vz -= 2000 * dt; e.tumble += dt * 11 * e.tumbleDir;
        e.x = clamp(e.x + e.kbx * dt, FIELD.x0, FIELD.x1);
        e.y = clamp(e.y + e.kby * dt, FIELD.y0, FIELD.y1);
        const dr = Math.exp(-dt * 1.8); e.kbx *= dr; e.kby *= dr;
        if (e.z <= 0 && e.vz < 0) {
          e.z = 0; e.vz = 0; e.launched = false; e.tumble = 0;
          e.state = 'hit'; e.stateT = 0.28; e.anim = 'hit'; e.animT = 0;
          this.spawnDust(e.x, e.y, 5);
          this.addFx({ type: 'ring', x: e.x, y: e.y, r: 8, maxR: 54, t: 0, life: 0.22, color: '#e9d8b8', width: 4 });
          if (Math.hypot(e.x - p.x, e.y - p.y) < 280) this.addShake(1.8);
          audio.sfx('hit2', { volume: 0.3, pitch: 0.72 });
        }
        continue;
      }
      // grounded knockback
      e.x = clamp(e.x + e.kbx * dt, FIELD.x0, FIELD.x1);
      e.y = clamp(e.y + e.kby * dt, FIELD.y0, FIELD.y1);
      const dr = Math.exp(-dt * 7); e.kbx *= dr; e.kby *= dr;

      const dx = p.x - e.x, dy = p.y - e.y, dist = Math.hypot(dx, dy) || 1, ux = dx / dist, uy = dy / dist;
      const type = ENEMY_TYPES[e.kind];

      if (e.state === 'hit' || e.state === 'stagger') {
        e.stateT -= dt;
        e.anim = e.state === 'stagger' ? 'stagger' : 'hit';
        if (e.stateT <= 0) { e.state = 'chase'; e.stateT = 0; e.attackCd = Math.max(e.attackCd, 0.3); e.anim = 'idle'; e.animT = 0; }
      } else if (e.state === 'chase') {
        e.attackCd -= dt;
        let moved = 0;
        if (e.kind === 'penjarah') {
          e.slotAngle += e.orbitDir * 0.18 * dt;
          if (dist < 240) {
            const sp = e.speed * 1.05; e.x -= ux * sp * dt; e.y -= uy * sp * dt; moved = sp;
          } else if (dist > 580) {
            const sp = e.speed * 0.8; e.x += ux * sp * dt; e.y += uy * sp * dt; moved = sp;
          } else {
            const tx = p.x + Math.cos(e.slotAngle) * 360, ty = p.y + Math.sin(e.slotAngle) * 330;
            const ddx = tx - e.x, ddy = ty - e.y, dd = Math.hypot(ddx, ddy) || 1;
            const sp = Math.min(e.speed, dd * 2.4);
            e.x += (ddx / dd) * sp * dt; e.y += (ddy / dd) * sp * dt; moved = sp;
          }
          e.facingX = ux; e.facingY = uy; if (Math.abs(e.facingX) > 0.15) e.flip = e.facingX < 0;
          e.anim = moved > 20 ? 'walk' : 'idle';
          if (e.attackCd <= 0 && dist < 610 && dist > 170 && this.time >= this.rangedTokenAt) {
            this.rangedTokenAt = this.time + this.stage.rangedGap * rand(0.8, 1.3);
            e.state = 'windup'; e.stateT = 0; e.attackAngle = Math.atan2(dy, dx); e.anim = 'windup'; e.animT = 0;
            e.attackCd = rand(2.3, 3.5);
            audio.sfx('telegraph', { volume: 0.2, pitch: 1.3 });
          }
        } else {
          e.slotAngle += e.orbitDir * (e.kind === 'perisai' ? 0.07 : 0.12) * dt;
          const wantR = e.kind === 'perisai' ? (112 + (e.slotDist - 122) * 0.4) : (e.slotDist + 18);
          // Keep the camera-side (south, +y) corridor mostly clear: grunts flank and fight from the sides/north.
          const sideX = Math.cos(e.slotAngle) >= 0 ? 1 : -1;
          const ky = clamp(Math.sin(e.slotAngle), -0.42, 0.3);
          const kx = sideX * Math.sqrt(Math.max(0.05, 1 - ky * ky));
          const tx = p.x + kx * wantR, ty = p.y + ky * wantR * 0.82;
          const ddx = tx - e.x, ddy = ty - e.y, dd = Math.hypot(ddx, ddy) || 1;
          const sp = Math.min(e.speed, dd * 4.2);
          if (dd > 4) { e.x += (ddx / dd) * sp * dt; e.y += (ddy / dd) * sp * dt; }
          moved = sp;
          e.facingX = ux; e.facingY = uy; if (Math.abs(e.facingX) > 0.15) e.flip = e.facingX < 0;
          e.anim = moved > 16 ? 'walk' : 'idle';
          if (dist < Math.max(type.range + 44, wantR + 14) && e.attackCd <= 0 && this.time >= this.meleeTokenAt) {
            this.meleeTokenAt = this.time + this.stage.tokenGap * rand(0.85, 1.25);
            e.state = 'windup'; e.stateT = 0; e.attackAngle = Math.atan2(dy, dx); e.anim = 'windup'; e.animT = 0;
            e.attackCd = rand(0.9, 2.0);
            audio.sfx('telegraph', { volume: 0.15, pitch: rand(1.1, 1.4) });
          }
        }
      } else if (e.state === 'windup') {
        e.stateT += dt;
        e.anim = 'windup'; e.animT = clamp(e.stateT / e.windup, 0, 1);
        e.facingX = Math.cos(e.attackAngle); e.facingY = Math.sin(e.attackAngle); if (Math.abs(e.facingX) > 0.1) e.flip = e.facingX < 0;
        // step in during the wind-up so grunts close the ring gap before striking
        if (e.kind !== 'penjarah' && dist > (type.range * 0.72) && e.stateT < e.windup * 0.72) {
          const stepIn = e.speed * (e.kind === 'perisai' ? 0.75 : 1.15) * dt;
          e.x += ux * stepIn; e.y += uy * stepIn;
        }
        if (e.stateT >= e.windup) {
          e.state = 'attack'; e.stateT = 0; e.anim = 'attack'; e.animT = 0;
          if (e.kind === 'penjarah') {
            this.spawnEnemyProjectileAt(e.x + Math.cos(e.attackAngle) * 28, e.y + Math.sin(e.attackAngle) * 28 - 8, e.attackAngle, 'amplop', { speed: type.projSpeed, dmg: type.dmg, radius: type.projRadius, life: 2.4 });
            audio.sfx('shoot', { volume: 0.5, pitch: 0.85 });
          } else {
            const dxp = p.x - e.x, dyp = p.y - e.y, dp = Math.hypot(dxp, dyp) || 1;
            this.addFx({ type: 'slash', x: e.x, y: e.y, angle: e.attackAngle, arc: type.arc, reach: type.range + 10, t: 0, life: 0.2, color: '#ff6b4d', sweep: 1, style: 'enemy' });
            audio.sfx('swing2', { volume: 0.42, pitch: 0.9 });
            if (dp <= type.range + 20 && Math.abs(angDiff(Math.atan2(dyp, dxp), e.attackAngle)) <= type.arc / 2 + 0.17) {
              this.damagePlayer(type.dmg, e.x, e.y, { kb: type.knock });
            }
          }
        }
      } else if (e.state === 'attack') {
        e.stateT += dt; e.anim = 'attack'; e.animT = clamp(e.stateT / 0.2, 0, 1);
        if (e.stateT >= 0.2) { e.state = 'recover'; e.stateT = 0; e.anim = 'idle'; }
      } else if (e.state === 'recover') {
        e.stateT += dt; e.anim = 'idle';
        if (e.stateT >= e.recover) { e.state = 'chase'; e.stateT = 0; e.attackCd = Math.min(e.attackCd, rand(0.4, 1.1)); }
      }
      e.x = clamp(e.x, FIELD.x0, FIELD.x1); e.y = clamp(e.y, FIELD.y0, FIELD.y1);
    }
    this.separateEnemies();
  }

  separateEnemies() {
    const p = this.player, cs = 92;
    const map = new Map();
    for (const e of this.enemies) {
      if (e.dead || e.isBoss || e.spawnT > 0 || e.launched) continue;
      const k = ((e.x / cs) | 0) + ',' + ((e.y / cs) | 0);
      let arr = map.get(k); if (!arr) { arr = []; map.set(k, arr); }
      arr.push(e);
    }
    for (const e of this.enemies) {
      if (e.dead || e.isBoss || e.spawnT > 0 || e.launched) continue;
      const ix = (e.x / cs) | 0, iy = (e.y / cs) | 0;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const arr = map.get((ix + dx) + ',' + (iy + dy)); if (!arr) continue;
          for (const o of arr) {
            if (o === e || e.id > o.id) continue;
            const ddx = o.x - e.x, ddy = o.y - e.y; const d = Math.hypot(ddx, ddy);
            const minD = (e.radius + o.radius) * 1.02;
            if (d > 0.01 && d < minD) {
              const push = (minD - d) * 0.5, nx = ddx / d, ny = ddy / d;
              e.x -= nx * push; e.y -= ny * push * 0.72;
              o.x += nx * push; o.y += ny * push * 0.72;
            }
          }
        }
      }
    }
    // keep grunts from stacking on the player
    for (const e of this.enemies) {
      if (e.dead || e.isBoss || e.spawnT > 0 || e.launched) continue;
      const pdx = e.x - p.x, pdy = e.y - p.y, pd = Math.hypot(pdx, pdy);
      const minP = e.radius + 42;
      if (pd > 0.01 && pd < minP) { e.x += (pdx / pd) * (minP - pd) * 0.85; e.y += (pdy / pd) * (minP - pd) * 0.85; }
      e.x = clamp(e.x, FIELD.x0, FIELD.x1); e.y = clamp(e.y, FIELD.y0, FIELD.y1);
    }
  }

  // ============================== PROJECTILES ==============================
  updateProjectiles(dt) {
    const p = this.player;
    for (const pr of this.projectiles) {
      if (pr.dead) continue;
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.t += dt; pr.life -= dt;
      pr.trailT -= dt;
      if (pr.trailT <= 0) {
        pr.trailT = 0.03;
        if (pr.team === 'player') {
          if (pr.kind === 'sunArrow' || pr.kind === 'fireArrow') {
            this.addParticle({ type: 'ember', x: pr.x + rand(-6, 6), y: pr.y + rand(-8, 8), z: rand(10, 28), vx: rand(-40, 40), vy: rand(-30, 30), vz: rand(20, 80), life: rand(0.18, 0.34), size: rand(3, 5.5), color: pr.kind === 'sunArrow' ? '#ffe27a' : '#ff9a3d', grav: -20 });
          } else if (pr.kind === 'waterWave') {
            this.addParticle({ type: 'bubble', x: pr.x + rand(-34, 34), y: pr.y + rand(-20, 20), z: rand(6, 20), vx: rand(-60, 60) - pr.vx * 0.08, vy: rand(-40, 40), vz: rand(10, 60), life: rand(0.2, 0.38), size: rand(3, 6), color: '#bff8ff', grav: 0 });
          }
        } else if (pr.kind === 'amplop' || pr.kind === 'suap') {
          this.addParticle({ type: 'ember', x: pr.x + rand(-5, 5), y: pr.y + rand(-5, 5), z: rand(8, 22), vx: rand(-30, 30), vy: rand(-20, 20), vz: rand(10, 50), life: rand(0.15, 0.3), size: rand(2.5, 4.5), color: pr.kind === 'suap' ? '#ffe27a' : '#ff7b3d', grav: -10 });
        }
      }
      if (pr.life <= 0 || pr.x < -140 || pr.x > STAGE_W + 140 || pr.y < -140 || pr.y > STAGE_H + 140) { pr.dead = true; continue; }

      if (pr.team === 'player') {
        const cands = this.queryGrid(pr.x, pr.y, pr.radius + 110);
        for (const e of cands) {
          if (e.dead || e.spawnT > 0.25 || pr.hitSet.has(e)) continue;
          if (e.isBoss && (e.hidden || e.state === 'dead')) continue;
          const rr = pr.radius + (e.radius || 20) * 0.8;
          if (Math.hypot(e.x - pr.x, e.y - pr.y) <= rr) {
            pr.hitSet.add(e);
            const ang = Math.atan2(pr.vy, pr.vx);
            const res = this.applyPlayerHit(e, {
              dmg: pr.dmg, knock: pr.knock, launch: pr.launch, guardBreak: pr.guardBreak, heavy: pr.heavy,
              hitstop: pr.hitstop, sfx: 'hit2', fx: 'arrow', musou: pr.kind === 'sunArrow' ? 1.3 : 0.75, isProjectile: true,
            }, { sx: pr.x - Math.cos(ang) * 40, sy: pr.y - Math.sin(ang) * 40, angle: ang, dirX: Math.cos(ang), dirY: Math.sin(ang), color: pr.color, heroId: pr.heroId, isProjectile: true });
            if (res === 'hit' || res === 'crit' || res === 'kill' || res === 'phase') {
              this.addFx({ type: 'flash', x: e.x, y: e.y - (e.isBoss ? 60 : 30), r: pr.kind === 'sunArrow' ? 90 : 46, t: 0, life: 0.18, color: pr.color });
              if (pr.hitSet.size >= pr.pierce) { pr.dead = true; break; }
            } else if (res === 'blocked') {
              pr.dead = true; break;
            }
          }
        }
        if (!pr.dead) {
          for (const d of this.destructibles) {
            if (d.dead || pr.hitSet.has(d)) continue;
            if (Math.hypot(d.x - pr.x, d.y - pr.y) <= pr.radius + d.r * 0.8) {
              pr.hitSet.add(d);
              const ang = Math.atan2(pr.vy, pr.vx);
              this.applyPlayerHit(d, { dmg: pr.dmg, heavy: pr.heavy }, { sx: pr.x - Math.cos(ang) * 40, sy: pr.y - Math.sin(ang) * 40, angle: ang, dirX: Math.cos(ang), dirY: Math.sin(ang), color: pr.color, heroId: pr.heroId });
              if (pr.hitSet.size >= pr.pierce) { pr.dead = true; break; }
            }
          }
        }
      } else if (!pr.hitDone) {
        const d = Math.hypot(p.x - pr.x, p.y - pr.y);
        if (d <= pr.radius + p.radius * 0.85 + 4) {
          if (this.damagePlayer(pr.dmg, pr.x - pr.vx * 0.06, pr.y - pr.vy * 0.06, { kb: pr.knock })) {
            pr.hitDone = true; pr.dead = true;
            this.addFx({ type: 'flash', x: pr.x, y: pr.y - 16, r: 54, t: 0, life: 0.18, color: '#ffb13b' });
            this.spawnBurst(pr.x, pr.y - 16, 10, ['#ffd24a', '#ff7b3d', '#ffffff'], { speed: 300, size: 4 });
          }
        }
      }
    }
    if (this.projectiles.some((pr) => pr.dead)) this.projectiles = this.projectiles.filter((pr) => !pr.dead);
  }

  // ============================== PICKUPS ==============================
  updatePickups(dt) {
    const p = this.player, m = this.mods;
    for (const pk of this.pickups) {
      if (pk.dead) continue;
      pk.t += dt;
      if (pk.t > 16) { pk.dead = true; continue; }
      // bounce physics
      pk.z += pk.vz * dt; pk.vz -= 760 * dt;
      if (pk.z < 0) { pk.z = 0; pk.vz = Math.abs(pk.vz) > 60 ? -pk.vz * 0.35 : 0; pk.vx *= 0.6; pk.vy *= 0.6; }
      pk.x += pk.vx * dt; pk.y += pk.vy * dt;
      pk.vx *= Math.exp(-dt * 2.2); pk.vy *= Math.exp(-dt * 2.2);
      pk.x = clamp(pk.x, FIELD.x0, FIELD.x1); pk.y = clamp(pk.y, FIELD.y0, FIELD.y1);
      const dx = p.x - pk.x, dy = p.y - pk.y, d = Math.hypot(dx, dy) || 1;
      if (pk.t > 0.28 && d < m.magnetRadius) {
        const pull = 1500 * dt;
        pk.x += (dx / d) * pull; pk.y += (dy / d) * pull;
        if (pk.t > 0.35) pk.z = Math.max(pk.z, 16 + Math.min(20, (m.magnetRadius - d) * 0.04));
      }
      if (pk.t > 0.34 && d < 40) {
        pk.dead = true;
        if (pk.type === 'coin') {
          this.stats.coins++; this.stats.score += 5;
          const hs = this.team[this.activeId]; if (hs) hs.musou = Math.min(100, hs.musou + 1.4 * m.musouGain);
          audio.sfx('coin', { volume: 0.42, pitch: rand(0.95, 1.12) });
          this.spawnBurst(pk.x, pk.y - 16, 5, ['#ffd24a', '#fff1b8', '#ffffff'], { speed: 150, size: 3 });
        } else if (pk.type === 'heal') {
          const hs = this.team[this.activeId];
          const amt = Math.round(hs.maxHp * 0.20 * m.healMult);
          if (hs.alive) hs.hp = Math.min(hs.maxHp, hs.hp + amt);
          this.addFloater(p.x, p.y - 74, `ES TEH! +${amt} HP`, '#7dffa6', { life: 0.9, size: 21, rise: 44 });
          audio.sfx('heal', { volume: 0.7 });
          this.spawnBurst(pk.x, pk.y - 20, 14, ['#7dffa6', '#bfffd4', '#ffffff', '#ffd24a'], { speed: 260, size: 4 });
          if (this.hooks.onPickup) this.hooks.onPickup({ type: 'heal', amount: amt });
        } else if (pk.type === 'orb') {
          const hs = this.team[this.activeId]; if (hs) hs.musou = Math.min(100, hs.musou + 24 * m.musouGain);
          this.addFloater(p.x, p.y - 74, 'SEMANGAT +24', '#8ff6ff', { life: 0.8, size: 19, rise: 42 });
          audio.sfx('pickup', { volume: 0.6 });
          this.spawnBurst(pk.x, pk.y - 20, 12, ['#8ff6ff', '#ffffff', '#27b6d9'], { speed: 260, size: 4 });
        }
      }
    }
    if (this.pickups.some((pk) => pk.dead)) this.pickups = this.pickups.filter((pk) => !pk.dead);
  }

  // ============================== FX UPDATE ==============================
  pillarExplode(f) {
    const p = this.player;
    if (Math.hypot(p.x - f.x, p.y - f.y) <= f.r + 14) this.damagePlayer(f.dmg, f.x, f.y, { kb: 470 });
    this.addShake(Math.min(12, 4 + f.r * 0.04));
    audio.sfx('bossSlam', { volume: 0.4, pitch: rand(1.05, 1.3) });
    this.spawnBurst(f.x, f.y - 6, 14, ['#ffd24a', '#ff8b3d', '#fff1b8', '#ff5c3d'], { speed: 480, size: 5, z: 10 });
    for (let i = 0; i < 5; i++) {
      this.addParticle({ type: 'smoke', x: f.x + rand(-f.r * 0.5, f.r * 0.5), y: f.y + rand(-f.r * 0.3, f.r * 0.3), z: rand(0, 20), vx: rand(-60, 60), vy: rand(-40, 20), vz: rand(40, 120), life: rand(0.45, 0.75), size: rand(24, 42), color: '#ffb13b', grav: -30, drag: 1.5 });
    }
  }

  updateFx(dt) {
    for (const d of this.destructibles) { d.hitFlash = Math.max(0, d.hitFlash - dt * 6); d.t += dt; }

    const startLen = this.fx.length; const keep = [];
    for (let i = 0; i < startLen; i++) {
      const f = this.fx[i];
      if (f.delay > 0) { f.delay -= dt; keep.push(f); continue; }
      f.t += dt;
      if (f.type === 'pillar') {
        if (!f.exploded && f.t >= f.delay) { f.exploded = true; this.pillarExplode(f); }
        if (f.t < f.delay + 0.48) keep.push(f);
        continue;
      }
      if (f.type === 'laser') {
        if (f.t >= f.activeFrom && !f.hitDone) {
          const prog = clamp((f.t - f.activeFrom) / Math.max(0.001, f.dur - f.activeFrom), 0, 1);
          const ang = lerp(f.angle0, f.angle1, easeInOut(prog));
          const ux = Math.cos(ang), uy = Math.sin(ang);
          const px = this.player.x - f.x, py = this.player.y - f.y;
          const proj = px * ux + py * uy, side = Math.abs(px * uy - py * ux);
          if (proj > -20 && proj < f.len && side < f.width / 2 + 16) {
            const hx = f.x + ux * Math.max(0, proj - 40), hy = f.y + uy * Math.max(0, proj - 40);
            if (this.damagePlayer(28, hx, hy, { kb: 540 })) f.hitDone = true;
          }
        }
        if (f.t < f.dur) keep.push(f);
        continue;
      }
      if (f.t < f.life) keep.push(f);
    }
    this.fx = keep.concat(this.fx.slice(startLen));

    const pStart = this.particles.length; const pk = [];
    for (let i = 0; i < pStart; i++) {
      const q = this.particles[i];
      if (q.delay > 0) { q.delay -= dt; pk.push(q); continue; }
      q.life -= dt; if (q.life <= 0) continue;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.vz -= q.grav * dt;
      if (q.drag) { const dr = Math.exp(-q.drag * dt); q.vx *= dr; q.vy *= dr; }
      if (q.z < 0) {
        q.z = 0; q.vz = Math.abs(q.vz) * 0.25; q.vx *= 0.6; q.vy *= 0.6;
        if (q.type === 'spark' || q.type === 'debris') q.life = Math.min(q.life, 0.14);
      }
      q.rot += q.vr * dt;
      pk.push(q);
    }
    this.particles = pk.concat(this.particles.slice(pStart));
    if (this.particles.length > 1050) this.particles.splice(0, this.particles.length - 1050);
    if (this.floaters.length > 90) this.floaters.splice(0, this.floaters.length - 90);
  }

  updateFloaters(dt) {
    if (!this.floaters.length) return;
    const out = [];
    for (const f of this.floaters) {
      f.t += dt;
      if (f.t < f.life) out.push(f);
    }
    this.floaters = out;
  }

  // ============================== RENDER ==============================
  render() {
    const ctx = this.ctx, W = this.W, H = this.H;
    if (W < 2 || H < 2) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
    ctx.fillStyle = '#080605'; ctx.fillRect(0, 0, W, H);

    const zoom = this.camZoom();
    ctx.save();
    ctx.translate(W / 2 + this.cam.sx, H / 2 + this.cam.sy);
    ctx.scale(zoom, zoom);
    ctx.translate(-this.cam.x, -this.cam.y);

    drawFloor(ctx, this.stageId, this.time);
    this.drawGroundFx(ctx);
    this.drawShadows(ctx);

    const list = [];
    const props = STAGE_PROPS[this.stageId] || STAGE_PROPS[String(this.stageId)] || [];
    for (const prop of props) list.push({ y: prop.y + (prop.sortY || 0), kind: 'prop', ref: prop });
    for (const d of this.destructibles) if (!d.dead) list.push({ y: d.y, kind: 'destructible', ref: d });
    for (const pk of this.pickups) if (!pk.dead) list.push({ y: pk.y, kind: 'pickup', ref: pk });
    for (const e of this.enemies) if (!e.dead) list.push({ y: e.y, kind: 'enemy', ref: e });
    list.push({ y: this.player.y, kind: 'player' });
    list.sort((a, b) => a.y - b.y);

    for (const item of list) {
      ctx.save();
      if (item.kind === 'prop') drawProp(ctx, item.ref, this.time);
      else if (item.kind === 'destructible') this.drawDestructible(ctx, item.ref);
      else if (item.kind === 'pickup') this.drawPickup(ctx, item.ref);
      else if (item.kind === 'enemy') this.drawEnemyEntity(ctx, item.ref);
      else this.drawPlayerEntity(ctx);
      ctx.restore();
    }

    this.drawProjectiles(ctx);
    this.drawAirFx(ctx);
    this.drawMarkers(ctx);
    this.drawFloaters(ctx);
    ctx.restore();

    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
    drawAmbient(ctx, this.stageId, this.time, W, H, { x: this.cam.x, y: this.cam.y }, zoom);
    if (this.flash > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,236,200,${Math.min(0.75, this.flash * 0.6)})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  drawShadows(ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.isBoss) {
        if (e.hidden) continue;
        const rx = (e.kind === 'raksasa' ? 112 : e.radius * 1.5);
        ctx.beginPath(); ctx.ellipse(e.x, e.y + 3, rx, rx * 0.36, 0, 0, TAU); ctx.fill();
      } else {
        const k = e.launched ? clamp(1 - e.z / 320, 0.35, 1) : 1;
        ctx.beginPath(); ctx.ellipse(e.x, e.y + 2, e.radius * 1.2 * k, e.radius * 0.48 * k, 0, 0, TAU); ctx.fill();
      }
    }
    const p = this.player;
    ctx.globalAlpha = p.ult ? 0.25 : 0.34;
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 2, p.ult ? 34 : 30, 11, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }

  drawPlayerEntity(ctx) {
    const p = this.player, id = this.activeId, hs = this.team[id];
    const anim = { state: 'idle', t: this.time, time: this.time, moveT: p.moveT, attackKind: 'light', attackStep: 0, attackT: 0 };
    let lift = 0;
    if (this.downAnim > 0 || this.state === 'defeat') {
      anim.state = 'down';
    } else if (p.ult) {
      anim.state = 'ult'; anim.t = p.ult.t; lift = 9 + Math.sin(this.time * 6) * 3;
    } else if (p.dash) {
      anim.state = 'dash'; anim.t = p.dash.t;
    } else if (p.attack) {
      anim.state = 'attack'; anim.attackKind = p.attack.kind; anim.attackStep = p.attack.step;
      anim.attackT = clamp(p.attack.t / p.attack.stepDef.dur, 0, 1); anim.t = p.attack.t;
    } else if (p.hurtT > 0) {
      anim.state = 'hit'; anim.t = p.hurtT;
    } else if (this.state === 'finishing') {
      anim.state = 'victory'; anim.t = this.time;
    } else if (p.moving) {
      anim.state = 'run';
    }
    ctx.translate(p.x, p.y - lift);
    ctx.scale(p.fxSign, 1);
    const blink = p.invuln > 0 && !p.dash && !p.ult && this.downAnim <= 0 && this.state === 'playing';
    const alpha = blink ? (0.66 + 0.24 * Math.sin(this.time * 42)) * (this.downAnim > 0 ? 0.55 : 1) : 1;
    const flash = p.hurtT > 0 ? Math.min(0.85, p.hurtT * 2.7) : 0;
    const score = (window.__satriaPerf = (window.__satriaPerf || 0));
    drawHero(ctx, id, anim, {
      back: p.back && !p.ult && anim.state !== 'down' && anim.state !== 'victory',
      flash, alpha, time: this.time,
      aura: !!(hs && hs.musou >= 100),
    });
  }

  drawEnemyEntity(ctx, e) {
    if (e.dead) return;
    if (e.isBoss) {
      if (e.hidden) return;
      const headY = -e.height * 0.46;
      if (e.exposedT > 0 || e.state === 'phase') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const grd = ctx.createRadialGradient(e.x, e.y + headY, 10, e.x, e.y + headY, e.height * 0.85);
        grd.addColorStop(0, 'rgba(255,228,130,0.55)'); grd.addColorStop(0.5, 'rgba(255,150,50,0.25)'); grd.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(e.x, e.y + headY, e.height * 0.85, 0, TAU); ctx.fill();
        ctx.restore();
      }
      ctx.translate(e.x, e.y);
      ctx.save();
      ctx.scale(e.flip ? -1 : 1, 1);
      if (e.hitFlash > 0.06) ctx.filter = 'brightness(2.05) saturate(0.75)';
      if (e.state === 'phase') {
        const t = e.stateT / e.phaseDur;
        const pulse = 1 + Math.sin(this.time * 22) * 0.025 * (1 - t);
        ctx.scale(pulse, pulse);
      }
      drawEnemy(ctx, e, this.time);
      ctx.restore();
      if (e.exposedT > 0) {
        const cy = -e.height * 0.48;
        const pulse = 0.8 + 0.2 * Math.sin(this.time * 13);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(255,236,150,${0.34 * pulse})`;
        ctx.beginPath(); ctx.arc(0, cy, 44 * pulse, 0, TAU); ctx.fill();
        ctx.strokeStyle = `rgba(255,240,170,${0.9 * pulse})`; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(0, cy, 34 * pulse, 0, TAU); ctx.stroke();
        ctx.restore();
      }
      return;
    }
    ctx.translate(e.x, e.y - (e.z || 0));
    if (e.launched) {
      ctx.translate(0, -34); ctx.rotate(e.tumble); ctx.translate(0, 34);
    }
    ctx.scale(e.flip ? -1 : 1, 1);
    if (e.hitFlash > 0.08) ctx.filter = 'brightness(2.1) saturate(0.55)';
    if (e.state === 'windup' && e.animT < 0.35) {
      // tiny heartbeat scale punch
      const k = 1 + Math.sin(this.time * 30) * 0.025;
      ctx.scale(k, k);
    }
    drawEnemy(ctx, e, this.time);
  }

  drawMarkers(ctx) {
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const e of this.enemies) {
      if (e.dead || e.isBoss || e.state !== 'windup' || e.spawnT > 0) continue;
      const x = e.x, y = e.y - e.height - 24 - Math.sin(this.time * 18) * 3;
      const col = e.kind === 'penjarah' ? '#ffb13b' : e.kind === 'perisai' ? '#ff5c3d' : '#ffe27a';
      const r = 12;
      ctx.save();
      ctx.translate(x, y); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = col; ctx.strokeStyle = '#1a100c'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.rect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44); ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#1a100c'; ctx.font = '900 21px Bangers, Anton, sans-serif';
      ctx.fillText('!', x, y + 1);
    }
    ctx.restore();
  }

  drawDestructible(ctx, d) {
    ctx.translate(d.x, d.y);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(0, 2, 28, 10, 0, 0, TAU); ctx.fill();
    const sh = d.hitFlash > 0 ? Math.sin(this.time * 70) * 3 * d.hitFlash : 0;
    ctx.translate(sh, 0);
    const ink = '#1a100c';
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const hurt = d.hp < d.maxHp * 0.55;
    if (d.type === 'crate') {
      // wooden aid crate
      ctx.fillStyle = '#b87a3f'; ctx.strokeStyle = ink; ctx.lineWidth = 3.5;
      rr(ctx, -26, -46, 52, 44, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d59a5b'; rr(ctx, -22, -42, 44, 9, 3); ctx.fill();
      ctx.fillStyle = '#8f5d2f'; ctx.fillRect(-24, -25, 48, 5); ctx.fillRect(-24, -13, 48, 5);
      ctx.strokeStyle = ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-22, -38); ctx.lineTo(22, -8); ctx.moveTo(22, -38); ctx.lineTo(-22, -8); ctx.stroke();
      ctx.fillStyle = '#f5ead8'; ctx.strokeStyle = ink; ctx.lineWidth = 2; rr(ctx, -17, -33, 34, 16, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#9c1f1a'; ctx.font = '900 11px "Plus Jakarta Sans", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('BANTUAN', 0, -24.5);
      if (hurt) { ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(8, -46); ctx.lineTo(4, -33); ctx.lineTo(12, -28); ctx.lineTo(7, -16); ctx.stroke(); }
    } else if (d.type === 'barrel') {
      ctx.fillStyle = '#b3372b'; ctx.strokeStyle = ink; ctx.lineWidth = 3.5;
      rr(ctx, -19, -50, 38, 48, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d95843'; rr(ctx, -15, -47, 10, 42, 4); ctx.fill();
      ctx.fillStyle = '#2b1c16'; ctx.fillRect(-19, -41, 38, 6); ctx.fillRect(-19, -15, 38, 6);
      ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.strokeRect(-19, -41, 38, 6); ctx.strokeRect(-19, -15, 38, 6);
      ctx.fillStyle = '#f6b93b'; rr(ctx, -13, -31, 26, 12, 2); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 1.8; ctx.stroke();
      // hazard stripes
      ctx.strokeStyle = ink; ctx.lineWidth = 2.2; for (let i = -10; i <= 8; i += 6) { ctx.beginPath(); ctx.moveTo(i, -30); ctx.lineTo(i + 4, -20); ctx.stroke(); }
      if (hurt) { ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(2, -50); ctx.lineTo(6, -35); ctx.lineTo(-1, -26); ctx.stroke(); }
    } else if (d.type === 'urn') {
      ctx.fillStyle = '#e0a52f'; ctx.strokeStyle = ink; ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-10, -56); ctx.lineTo(10, -56); ctx.lineTo(8, -46);
      ctx.bezierCurveTo(24, -40, 26, -18, 14, -6);
      ctx.lineTo(-14, -6); ctx.bezierCurveTo(-26, -18, -24, -40, -8, -46); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd66b'; ctx.beginPath(); ctx.ellipse(-9, -30, 5, 12, 0.25, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#8a5a16'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-19, -26); ctx.quadraticCurveTo(0, -16, 19, -26); ctx.stroke();
      ctx.fillStyle = '#9c1f1a'; ctx.beginPath(); ctx.arc(0, -32, 5, 0, TAU); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#f2c14e'; ctx.fillRect(-7, -60, 14, 5); ctx.strokeStyle = ink; ctx.strokeRect(-7, -60, 14, 5);
      if (hurt) { ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(10, -44); ctx.lineTo(3, -34); ctx.lineTo(11, -28); ctx.stroke(); }
    } else { // goldpile
      ctx.fillStyle = '#7a4f18'; ctx.strokeStyle = ink; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(-28, -2); ctx.quadraticCurveTo(-24, -26, -4, -28); ctx.quadraticCurveTo(8, -42, 18, -22); ctx.quadraticCurveTo(30, -20, 28, -2); ctx.closePath(); ctx.fill(); ctx.stroke();
      for (let i = 0; i < 9; i++) {
        const cx = -18 + (i % 5) * 9 + (i > 4 ? 5 : 0), cy = -8 - Math.floor(i / 5) * 9 - (i % 2) * 4;
        ctx.fillStyle = i % 2 ? '#ffd24a' : '#f6b93b'; ctx.beginPath(); ctx.ellipse(cx, cy, 7, 4, -0.2, 0, TAU); ctx.fill();
        ctx.strokeStyle = ink; ctx.lineWidth = 1.8; ctx.stroke();
      }
      // little gold bar
      ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.moveTo(-6, -36); ctx.lineTo(14, -36); ctx.lineTo(18, -26); ctx.lineTo(-10, -26); ctx.closePath(); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 2.5; ctx.stroke();
      const tw = 0.5 + 0.5 * Math.sin(this.time * 5 + d.seed);
      ctx.fillStyle = `rgba(255,255,255,${0.35 + tw * 0.55})`; star4(ctx, 17, -38, 5 + tw * 3);
    }
    if (d.hitFlash > 0.05) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,255,255,${Math.min(0.55, d.hitFlash * 0.5)})`;
      ctx.beginPath(); ctx.ellipse(0, -26, 28, 26, 0, 0, TAU); ctx.fill(); ctx.restore();
    }
  }

  drawPickup(ctx, pk) {
    const bob = Math.sin(pk.t * 5 + pk.phase) * 2.5;
    ctx.translate(pk.x, pk.y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(0, 1, 13, 5, 0, 0, TAU); ctx.fill();
    const z = pk.z + 14 + bob;
    ctx.translate(0, -z);
    const ink = '#1a100c'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const glow = pk.type === 'coin' ? 'rgba(255,214,90,' : pk.type === 'heal' ? 'rgba(110,255,160,' : 'rgba(140,240,255,';
    if (pk.t < 15.2 || Math.sin(pk.t * 24) > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const grd = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
      grd.addColorStop(0, glow + '0.5)'); grd.addColorStop(1, glow + '0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(0, 0, 30, 0, TAU); ctx.fill();
      ctx.restore();
    }
    if (pk.type === 'coin') {
      const sx = 0.55 + 0.45 * Math.abs(Math.cos(pk.t * 4.2 + pk.phase));
      ctx.save(); ctx.scale(sx, 1);
      ctx.fillStyle = '#f6b93b'; ctx.strokeStyle = ink; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.arc(-2, -2, 7, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#9c6b16'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#9c6b16'; ctx.font = '900 11px Anton, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('Rp', 0, 1);
      ctx.restore();
    } else if (pk.type === 'heal') {
      // es teh manis
      ctx.strokeStyle = ink; ctx.lineWidth = 3.2;
      // straw
      ctx.strokeStyle = '#e23b2e'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(4, -12); ctx.lineTo(12, -30); ctx.stroke();
      ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(4, -12); ctx.lineTo(12, -30); ctx.stroke();
      // cup
      ctx.fillStyle = '#f7efe2'; ctx.strokeStyle = ink; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-13, -13); ctx.lineTo(13, -13); ctx.lineTo(9, 15); ctx.lineTo(-9, 15); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#b5651d'; ctx.beginPath(); ctx.moveTo(-11.5, -6); ctx.lineTo(11.5, -6); ctx.lineTo(8, 13); ctx.lineTo(-8, 13); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.38)'; rr(ctx, -8, -4, 4, 14, 2); ctx.fill();
      // ice cubes
      ctx.fillStyle = '#f5ead8'; ctx.strokeStyle = '#8a4b16'; ctx.lineWidth = 1.5;
      rr(ctx, -5, -4, 7, 6, 1.5); ctx.fill(); ctx.stroke(); rr(ctx, 2, 1, 6, 5, 1.5); ctx.fill(); ctx.stroke();
      // lid
      ctx.fillStyle = '#f6b93b'; ctx.strokeStyle = ink; ctx.lineWidth = 2.8; rr(ctx, -15, -19, 30, 7, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f7efe2'; ctx.beginPath(); ctx.arc(-13, 0, 4, 0, TAU); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#2f7d4c'; ctx.font = '900 8px "Plus Jakarta Sans", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('ES TEH', 0, 9);
    } else {
      const pulse = 1 + Math.sin(pk.t * 9) * 0.1;
      ctx.scale(pulse, pulse);
      ctx.fillStyle = '#27b6d9'; ctx.strokeStyle = ink; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#8ff6ff'; ctx.beginPath(); ctx.arc(-3, -3, 6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff6d8'; star4(ctx, 0, 0, 7);
      ctx.fillStyle = '#1a100c'; ctx.beginPath(); ctx.arc(-3.5, 0.5, 1.5, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(3.5, 0.5, 1.5, 0, TAU); ctx.fill();
    }
  }

  drawProjectiles(ctx) {
    for (const pr of this.projectiles) {
      if (pr.dead) continue;
      const ang = Math.atan2(pr.vy, pr.vx);
      ctx.save();
      if (pr.kind === 'arrow' || pr.kind === 'fireArrow' || pr.kind === 'sunArrow') {
        const big = pr.kind === 'sunArrow';
        ctx.translate(pr.x, pr.y - 30);
        ctx.rotate(ang);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(big ? 0 : 2, 0, 1, big ? 0 : 2, 0, big ? 54 : 26);
        g.addColorStop(0, big ? 'rgba(255,225,120,0.85)' : 'rgba(255,170,80,0.65)');
        g.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(big ? 0 : 2, 0, big ? 54 : 26, 0, TAU); ctx.fill();
        // streaks
        ctx.fillStyle = big ? 'rgba(255,200,90,0.75)' : 'rgba(255,160,70,0.55)';
        ctx.beginPath(); ctx.moveTo(-60, -6); ctx.lineTo(8, -3); ctx.lineTo(8, 3); ctx.lineTo(-60, 6); ctx.closePath(); ctx.fill();
        ctx.restore();
        // shaft
        ctx.strokeStyle = '#1a100c'; ctx.lineWidth = big ? 7 : 4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(big ? -34 : -22, 0); ctx.lineTo(big ? 18 : 12, 0); ctx.stroke();
        ctx.strokeStyle = big ? '#ffe27a' : pr.kind === 'fireArrow' ? '#ff9a3d' : '#ffd24a'; ctx.lineWidth = big ? 4 : 2.2;
        ctx.beginPath(); ctx.moveTo(big ? -34 : -22, 0); ctx.lineTo(big ? 18 : 12, 0); ctx.stroke();
        // head
        ctx.fillStyle = big ? '#fff6d8' : '#ffe9a8'; ctx.strokeStyle = '#1a100c'; ctx.lineWidth = big ? 3 : 2;
        ctx.beginPath(); ctx.moveTo(big ? 34 : 21, 0); ctx.lineTo(big ? 12 : 6, big ? -9 : -6); ctx.lineTo(big ? 17 : 9, 0); ctx.lineTo(big ? 12 : 6, big ? 9 : 6); ctx.closePath(); ctx.fill(); ctx.stroke();
        // fletching
        ctx.fillStyle = pr.kind === 'sunArrow' ? '#e23b2e' : '#ffd24a';
        ctx.beginPath(); ctx.moveTo(big ? -28 : -18, 0); ctx.lineTo(big ? -42 : -28, big ? -9 : -6); ctx.lineTo(big ? -34 : -24, 0); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(big ? -28 : -18, 0); ctx.lineTo(big ? -42 : -28, big ? 9 : 6); ctx.lineTo(big ? -34 : -24, 0); ctx.closePath(); ctx.fill();
      } else if (pr.kind === 'waterWave') {
        ctx.translate(pr.x, pr.y - 18);
        ctx.rotate(ang);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 74);
        g.addColorStop(0, 'rgba(127,243,255,0.55)'); g.addColorStop(1, 'rgba(39,182,217,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 74, 0, TAU); ctx.fill();
        ctx.restore();
        for (let i = 3; i >= 0; i--) {
          const off = i * 20;
          ctx.strokeStyle = i === 0 ? '#eaffff' : i === 1 ? '#7ff3ff' : '#2f9dff';
          ctx.lineWidth = 16 - i * 2.5; ctx.lineCap = 'round';
          ctx.globalAlpha = 0.88 - i * 0.16;
          ctx.beginPath(); ctx.moveTo(-20 + off - 22, -56); ctx.quadraticCurveTo(34 + off, -22, -10 + off - 16, 0); ctx.quadraticCurveTo(34 + off, 22, -20 + off - 22, 56); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#eaffff';
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-18 + i * 10 + Math.sin(pr.t * 20 + i) * 4, -44 + i * 28, 4 + (i % 2) * 2, 0, TAU); ctx.fill(); }
      } else if (pr.kind === 'amplop') {
        ctx.translate(pr.x, pr.y - 34 + Math.sin(pr.t * 12) * 3);
        ctx.rotate(pr.spin + pr.t * 7);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
        g.addColorStop(0, 'rgba(255,150,60,0.7)'); g.addColorStop(1, 'rgba(255,80,40,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 34, 0, TAU); ctx.fill(); ctx.restore();
        ctx.fillStyle = '#f5ead8'; ctx.strokeStyle = '#1a100c'; ctx.lineWidth = 2.8; rr(ctx, -16, -11, 32, 22, 3); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#b3372b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-15, -9); ctx.lineTo(0, 3); ctx.lineTo(15, -9); ctx.stroke();
        ctx.fillStyle = '#e23b2e'; ctx.beginPath(); ctx.arc(0, 3, 4, 0, TAU); ctx.fill();
        // flame
        ctx.fillStyle = '#ff9a3d'; ctx.beginPath(); ctx.moveTo(11, -12); ctx.quadraticCurveTo(20, -24, 16, -30); ctx.quadraticCurveTo(26, -22, 19, -8); ctx.closePath(); ctx.fill();
      } else if (pr.kind === 'goldbar') {
        ctx.translate(pr.x, pr.y - 30);
        ctx.rotate(pr.spin + pr.t * 7);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 38);
        g.addColorStop(0, 'rgba(255,214,90,0.6)'); g.addColorStop(1, 'rgba(255,180,60,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 38, 0, TAU); ctx.fill(); ctx.restore();
        ctx.fillStyle = '#f6b93b'; ctx.strokeStyle = '#1a100c'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-19, -8); ctx.lineTo(19, -8); ctx.lineTo(13, 9); ctx.lineTo(-13, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.moveTo(-13, -8); ctx.lineTo(13, -8); ctx.lineTo(9, -2); ctx.lineTo(-9, -2); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#9c6b16'; ctx.font = '900 9px Anton, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('24K', 0, 4);
      } else if (pr.kind === 'suap') {
        ctx.translate(pr.x, pr.y - 34 + Math.sin(pr.t * 8 + pr.spin) * 4);
        const pulse = 1 + Math.sin(pr.t * 10 + pr.spin) * 0.08;
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 40);
        g.addColorStop(0, 'rgba(255,220,100,0.9)'); g.addColorStop(0.5, 'rgba(255,120,50,0.4)'); g.addColorStop(1, 'rgba(255,80,40,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 40, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,230,150,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 22 * pulse, 0, TAU); ctx.stroke();
        ctx.restore();
        ctx.scale(pulse, pulse);
        ctx.fillStyle = '#f6b93b'; ctx.strokeStyle = '#1a100c'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff1b8'; ctx.beginPath(); ctx.arc(-3, -3, 6, 0, TAU); ctx.fill();
        ctx.fillStyle = '#7a2a12'; ctx.font = '900 14px Anton, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('Rp', 0, 1);
      } else {
        ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(pr.x, pr.y - 24, pr.radius, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }

  drawGroundFx(ctx) {
    for (const f of this.fx) {
      if (f.delay > 0) continue;
      if (f.type === 'zone') {
        const p = clamp(f.t / f.dur, 0, 1);
        const col = f.color || '#ff5136';
        const a = 0.10 + 0.14 * p, sa = 0.55 + 0.35 * Math.sin(this.time * 16) * 0.5;
        ctx.save();
        if (f.shape === 'circle') {
          ctx.fillStyle = rgba(col, a); ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r, f.r * 0.78, 0, 0, TAU); ctx.fill();
          ctx.strokeStyle = rgba(col, 0.85); ctx.lineWidth = 4.5; ctx.stroke();
          ctx.strokeStyle = rgba('#ffffff', 0.35 + 0.2 * Math.sin(this.time * 15)); ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r * (1 - p * 0.7), f.r * 0.78 * (1 - p * 0.7), 0, 0, TAU); ctx.stroke();
          ctx.strokeStyle = rgba(col, 0.45); ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r * 0.55, f.r * 0.78 * 0.55, 0, 0, TAU); ctx.stroke();
        } else if (f.shape === 'cone') {
          ctx.translate(f.x, f.y); ctx.scale(1, 0.8);
          ctx.fillStyle = rgba(col, a + 0.04);
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, f.r, f.angle - f.arc / 2, f.angle + f.arc / 2); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = rgba(col, 0.85); ctx.lineWidth = 4.5; ctx.stroke();
          ctx.strokeStyle = rgba('#ffffff', 0.35); ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(0, 0, f.r * (1 - p * 0.55), f.angle - f.arc / 2 * 0.75, f.angle + f.arc / 2 * 0.75); ctx.stroke();
        } else if (f.shape === 'line') {
          ctx.translate(f.x, f.y); ctx.scale(1, 0.8); ctx.rotate(f.angle);
          const g = ctx.createLinearGradient(0, 0, f.len, 0);
          g.addColorStop(0, rgba(col, a + 0.12)); g.addColorStop(1, rgba(col, a * 0.45));
          ctx.fillStyle = g; rr(ctx, 0, -f.width / 2, f.len, f.width, 12); ctx.fill();
          ctx.strokeStyle = rgba(col, 0.85); ctx.lineWidth = 4.5; ctx.setLineDash([26, 14]); ctx.lineDashOffset = -this.time * 90; ctx.stroke(); ctx.setLineDash([]);
          ctx.strokeStyle = rgba('#ffffff', 0.35 + 0.25 * Math.sin(this.time * 16)); ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(f.len - 16, 0); ctx.stroke();
          // chevrons
          for (let k = 0; k < 3; k++) {
            const u = ((this.time * 280 + k * f.len / 3) % f.len);
            ctx.globalAlpha = 0.5; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.moveTo(u - 16, -f.width * 0.22); ctx.lineTo(u + 8, 0); ctx.lineTo(u - 16, f.width * 0.22); ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      } else if (f.type === 'pillar') {
        ctx.save();
        if (!f.exploded) {
          const p = clamp(f.t / f.delay, 0, 1);
          ctx.fillStyle = rgba('#ff5c3d', 0.12 + 0.17 * p);
          ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r, f.r * 0.78, 0, 0, TAU); ctx.fill();
          ctx.strokeStyle = '#ff6b45'; ctx.lineWidth = 5; ctx.stroke();
          ctx.strokeStyle = rgba('#fff1b8', 0.55 + 0.25 * Math.sin(this.time * 22)); ctx.lineWidth = 3;
          const rr0 = f.r * (1 - p * 0.82) + 8;
          ctx.beginPath(); ctx.ellipse(f.x, f.y, rr0, rr0 * 0.78, 0, 0, TAU); ctx.stroke();
          // warning diamond
          ctx.save(); ctx.translate(f.x, f.y - 8); ctx.rotate(this.time * 1.8 + f.x * 0.01); ctx.strokeStyle = rgba('#ffd24a', 0.8); ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(16, 0); ctx.lineTo(0, 16); ctx.lineTo(-16, 0); ctx.closePath(); ctx.stroke(); ctx.restore();
        } else {
          const e = clamp((f.t - f.delay) / 0.48, 0, 1);
          const r = f.r * (0.72 + 0.5 * easeOutCubic(e));
          ctx.globalCompositeOperation = 'lighter';
          const g = ctx.createRadialGradient(f.x, f.y - 10, 4, f.x, f.y - 10, r);
          g.addColorStop(0, `rgba(255,248,220,${0.9 * (1 - e)})`); g.addColorStop(0.45, `rgba(255,170,70,${0.65 * (1 - e)})`); g.addColorStop(1, 'rgba(255,90,40,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(f.x, f.y, r, r * 0.8, 0, 0, TAU); ctx.fill();
          ctx.strokeStyle = `rgba(255,220,140,${0.8 * (1 - e)})`; ctx.lineWidth = 7 * (1 - e) + 2;
          ctx.beginPath(); ctx.ellipse(f.x, f.y, r, r * 0.8, 0, 0, TAU); ctx.stroke();
        }
        ctx.restore();
      } else if (f.type === 'laser') {
        ctx.save();
        if (f.t < f.activeFrom) {
          ctx.translate(f.x, f.y); ctx.rotate(f.angle0); ctx.scale(1, 0.84);
          const a = 0.16 + 0.1 * Math.sin(this.time * 30);
          const g = ctx.createLinearGradient(0, 0, f.len, 0); g.addColorStop(0, `rgba(255,210,74,${a + 0.1})`); g.addColorStop(1, `rgba(255,120,50,${a * 0.4})`);
          ctx.fillStyle = g; rr(ctx, 0, -f.width / 2, f.len, f.width, 16); ctx.fill();
          ctx.strokeStyle = 'rgba(255,220,120,0.8)'; ctx.lineWidth = 4; ctx.setLineDash([24, 14]); ctx.lineDashOffset = -this.time * 120; ctx.stroke(); ctx.setLineDash([]);
        } else {
          const prog = clamp((f.t - f.activeFrom) / Math.max(0.001, f.dur - f.activeFrom), 0, 1);
          const ang = lerp(f.angle0, f.angle1, easeInOut(prog));
          const fade = prog > 0.86 ? clamp(1 - (prog - 0.86) / 0.14, 0, 1) : 1;
          ctx.translate(f.x, f.y); ctx.rotate(ang); ctx.scale(1, 0.86);
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = `rgba(255,150,50,${0.22 * fade})`; rr(ctx, 0, -f.width * 0.7, f.len, f.width * 1.4, 30); ctx.fill();
          ctx.fillStyle = `rgba(255,200,70,${0.55 * fade})`; rr(ctx, 0, -f.width * 0.42, f.len, f.width * 0.84, 24); ctx.fill();
          ctx.fillStyle = `rgba(255,244,200,${0.95 * fade})`; rr(ctx, 0, -f.width * 0.18, f.len, f.width * 0.36, 16); ctx.fill();
          ctx.fillStyle = `rgba(255,255,255,${0.95 * fade})`; rr(ctx, 0, -f.width * 0.06, f.len, f.width * 0.12, 10); ctx.fill();
          // flickering streaks
          ctx.strokeStyle = `rgba(255,255,255,${0.5 * fade})`; ctx.lineWidth = 3;
          for (let k = 0; k < 4; k++) { const yy = -f.width * 0.3 + ((k * 17 + this.time * 600) % (f.width * 0.6)); ctx.beginPath(); ctx.moveTo((k * 191 + this.time * 1400) % f.len, yy); ctx.lineTo(((k * 191 + this.time * 1400) % f.len) + 60, yy); ctx.stroke(); }
        }
        ctx.restore();
      } else if (f.type === 'ring') {
        if (f.ringLayer !== 'air') {
          const p = clamp(f.t / f.life, 0, 1);
          const r = lerp(f.r, f.maxR, easeOutCubic(p));
          const a = 1 - p;
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = rgba(f.color || '#ffd24a', 0.95 * a); ctx.lineWidth = Math.max(1, (f.width || 6) * (1 - p * 0.55));
          ctx.beginPath(); ctx.ellipse(f.x, f.y, r, r * 0.8, 0, 0, TAU); ctx.stroke();
          ctx.strokeStyle = rgba('#ffffff', 0.55 * a); ctx.lineWidth = Math.max(1, (f.width || 6) * 0.3 * (1 - p));
          ctx.beginPath(); ctx.ellipse(f.x, f.y, r, r * 0.8, 0, 0, TAU); ctx.stroke();
          ctx.restore();
        }
      }
    }
  }

  drawAirFx(ctx) {
    for (const f of this.fx) {
      if (f.delay > 0) continue;
      const p = f.life ? clamp(f.t / f.life, 0, 1) : 0;
      const fade = 1 - p;
      if (f.type === 'slash') {
        const col = f.color || '#ffd24a';
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(f.x, f.y - 20); ctx.scale(1, 0.76); ctx.rotate(f.angle);
        const grow = 0.72 + 0.28 * easeOutCubic(Math.min(1, p * 2.2));
        const sweep = f.sweep || 1;
        const drawArc = (rad, w, color, alpha, extra) => {
          ctx.strokeStyle = color; ctx.globalAlpha = alpha; ctx.lineWidth = w; ctx.lineCap = 'round';
          ctx.beginPath();
          if (sweep > 0) ctx.arc(0, 0, rad, -f.arc / 2, f.arc / 2 - (extra || 0));
          else ctx.arc(0, 0, rad, f.arc / 2, -f.arc / 2 + (extra || 0), true);
          ctx.stroke();
        };
        if (f.style === 'claw') {
          for (let k = -1; k <= 1; k++) {
            ctx.save(); ctx.rotate(k * 0.13);
            drawArc((f.reach) * grow + k * 10, 26 * fade + 6, col, 0.25 * fade);
            drawArc(f.reach * grow + k * 10, 9 * fade + 2, '#fff6e0', 0.92 * fade);
            drawArc(f.reach * 0.78 * grow, 5 * fade + 1, col, 0.7 * fade);
            ctx.restore();
          }
        } else if (f.style === 'spin') {
          for (let k = 0; k < 3; k++) {
            ctx.save(); ctx.rotate(k * TAU / 3 + p * 2.2);
            drawArc(f.reach * grow, 22 * fade + 5, col, 0.3 * fade, 0.9);
            drawArc(f.reach * grow, 8 * fade + 2, '#ffffff', 0.88 * fade, 1.2);
            ctx.restore();
          }
        } else {
          drawArc(f.reach * grow, 28 * fade + 8, col, 0.26 * fade, 0.15);
          drawArc(f.reach * grow, 13 * fade + 3, col, 0.62 * fade, 0.3);
          drawArc(f.reach * grow, 5 * fade + 1.5, '#ffffff', 0.95 * fade, 0.45);
          drawArc(f.reach * 0.76 * grow, 4 * fade + 1, col, 0.6 * fade, 0.35);
        }
        ctx.restore();
      } else if (f.type === 'lineslash') {
        const col = f.color || '#ffd24a';
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.translate(f.x, f.y - 18); ctx.scale(1, 0.78); ctx.rotate(f.angle);
        const grow = easeOutCubic(Math.min(1, p * 2.4));
        const len = f.len * (0.55 + 0.45 * grow);
        const w = f.width * (1 - p * 0.45);
        const grd = ctx.createLinearGradient(0, 0, len, 0);
        grd.addColorStop(0, rgba(col, 0.05 * fade)); grd.addColorStop(0.35, rgba(col, 0.55 * fade)); grd.addColorStop(0.86, rgba('#ffffff', 0.85 * fade)); grd.addColorStop(1, rgba('#ffffff', 0));
        ctx.fillStyle = grd;
        if (f.style === 'thrust') { ctx.beginPath(); ctx.moveTo(0, -w * 0.18); ctx.quadraticCurveTo(len * 0.55, -w * 0.34, len, 0); ctx.quadraticCurveTo(len * 0.55, w * 0.34, 0, w * 0.18); ctx.closePath(); ctx.fill(); }
        else { ctx.beginPath(); ctx.moveTo(0, -w * 0.36); ctx.quadraticCurveTo(len * 0.5, -w * 0.52, len, -w * 0.12); ctx.lineTo(len, w * 0.12); ctx.quadraticCurveTo(len * 0.5, w * 0.52, 0, w * 0.36); ctx.closePath(); ctx.fill(); }
        ctx.fillStyle = rgba('#ffffff', 0.55 * fade); ctx.beginPath(); ctx.moveTo(0, -w * 0.05); ctx.lineTo(len, 0); ctx.lineTo(0, w * 0.05); ctx.closePath(); ctx.fill();
        if (f.style === 'heavy' || f.style === 'phoenix') {
          for (let k = -1; k <= 1; k++) {
            ctx.strokeStyle = rgba(col, 0.6 * fade); ctx.lineWidth = 5 * fade + 1;
            ctx.beginPath(); ctx.moveTo(20, k * w * 0.28); ctx.lineTo(len * 0.85, k * w * 0.42); ctx.stroke();
          }
        }
        ctx.restore();
      } else if (f.type === 'flash') {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const r = (f.r || 80) * (0.55 + 0.55 * easeOutCubic(p));
        const g = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, r);
        g.addColorStop(0, rgba('#ffffff', 0.85 * fade * fade)); g.addColorStop(0.45, rgba(f.color || '#ffd24a', 0.55 * fade * fade)); g.addColorStop(1, rgba(f.color || '#ffd24a', 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, TAU); ctx.fill();
        ctx.restore();
      } else if (f.type === 'muzzle') {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(f.x, f.y - 24); ctx.rotate(f.angle);
        ctx.globalAlpha = fade;
        const g = ctx.createRadialGradient(0, 0, 1, 0, 0, f.kind === 'sunArrow' ? 40 : 26);
        g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.4, rgba(f.color || '#ffd24a', 0.75)); g.addColorStop(1, rgba(f.color || '#ffd24a', 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(10, 0, f.kind === 'sunArrow' ? 48 : 30, f.kind === 'sunArrow' ? 22 : 14, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = rgba('#ffffff', 0.9 * fade); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(4, -9); ctx.lineTo(34, -20); ctx.moveTo(4, 9); ctx.lineTo(34, 20); ctx.stroke();
        ctx.restore();
      } else if (f.type === 'charge') {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.translate(f.x, f.y); ctx.scale(1, 0.75);
        ctx.strokeStyle = rgba(f.color || '#ffd24a', 0.75 * fade); ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(0, 0, 22 + p * 40, 0, TAU); ctx.stroke();
        ctx.strokeStyle = rgba('#ffffff', 0.6 * fade); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, 12 + p * 24, 0, TAU); ctx.stroke();
        ctx.restore();
      } else if (f.type === 'puff') {
        ctx.save();
        const base = f.size || 80;
        for (let i = 0; i < 5; i++) {
          const a = i * 1.26 + 0.4;
          const rr0 = base * (0.18 + p * 0.36) * (i === 0 ? 1 : 0.75);
          const cx = f.x + Math.cos(a) * base * 0.28 * (0.4 + p * 0.8);
          const cy = f.y + Math.sin(a) * base * 0.2 * (0.4 + p * 0.8) - p * 22;
          ctx.fillStyle = i % 2 ? `rgba(42,28,22,${0.55 * fade})` : `rgba(92,66,48,${0.4 * fade})`;
          ctx.beginPath(); ctx.arc(cx, cy, rr0, 0, TAU); ctx.fill();
        }
        ctx.restore();
      } else if (f.type === 'spark') {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(f.x, f.y); ctx.globalAlpha = fade;
        ctx.fillStyle = '#ffffff'; star4(ctx, 0, 0, 22 * (0.5 + p));
        ctx.strokeStyle = f.color || '#ffd24a'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, 12 + p * 20, 0, TAU); ctx.stroke();
        ctx.restore();
      } else if (f.type === 'ghost') {
        ctx.save(); ctx.globalAlpha = 0.42 * fade;
        ctx.translate(f.x, f.y); ctx.scale(f.flip, 1);
        drawHero(ctx, f.heroId, { state: f.state, attackKind: f.attackKind, attackStep: f.attackStep, attackT: f.attackT, t: p, time: this.time, moveT: 0 }, { alpha: 0.5 * fade, back: !!f.back, time: this.time });
        ctx.restore();
      } else if (f.type === 'ghostBoss') {
        ctx.save(); ctx.globalAlpha = 0.28 * fade;
        ctx.translate(f.x, f.y); ctx.scale(f.flip ? -1 : 1, 1);
        drawEnemy(ctx, { kind: f.kind, anim: 'attack', attackKind: 'charge', attackT: 0.5, phase: 1, variant: 0 }, this.time);
        ctx.restore();
      } else if (f.type === 'tiger') {
        drawTigerFx(ctx, f, p, fade, this.time);
      } else if (f.type === 'phoenix') {
        drawPhoenixFx(ctx, f, p, fade, this.time);
      } else if (f.type === 'tsunami') {
        drawTsunamiFx(ctx, f, p, fade, this.time);
      } else if (f.type === 'lightning') {
        drawLightningFx(ctx, f, p, fade, this.time);
      } else if (f.type === 'arrowRain') {
        const x = f.x, y = f.y;
        // ground marker
        ctx.save();
        ctx.strokeStyle = rgba(f.color || '#ffb13b', 0.55 * (0.4 + p * 0.6)); ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(x, y, 26, 13, 0, 0, TAU); ctx.stroke();
        ctx.globalCompositeOperation = 'lighter';
        const yy = y - 360 * (1 - easeOutCubic(p)) + 20;
        ctx.strokeStyle = rgba(f.color || '#ffb13b', 0.5 * fade); ctx.lineWidth = 12; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x - 46, yy - 120); ctx.lineTo(x, yy); ctx.stroke();
        ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(x - 40, yy - 104); ctx.lineTo(x, yy); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(x + 10, yy + 12); ctx.lineTo(x - 10, yy - 2); ctx.lineTo(x + 4, yy - 8); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
    // particles
    this.drawParticles(ctx);
  }

  drawParticles(ctx) {
    for (const q of this.particles) {
      if (q.delay > 0) continue;
      const a = clamp(q.life / Math.max(0.06, q.maxLife), 0, 1);
      const yy = q.y - q.z;
      if (q.type === 'spark') {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a;
        ctx.strokeStyle = q.color; ctx.lineWidth = q.size; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(q.x, yy); ctx.lineTo(q.x - q.vx * 0.028, yy - q.vy * 0.028 - q.vz * 0.022); ctx.stroke();
        ctx.restore();
      } else if (q.type === 'paper') {
        ctx.save(); ctx.translate(q.x, yy); ctx.rotate(q.rot); ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.sin(q.rot * 1.5 + q.seed)));
        ctx.globalAlpha = Math.min(1, a * 1.6);
        ctx.fillStyle = q.color; ctx.strokeStyle = 'rgba(40,50,30,0.65)'; ctx.lineWidth = 1.5;
        rr(ctx, -q.size * 0.6, -q.size * 0.34, q.size * 1.2, q.size * 0.68, 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(60,90,50,0.5)'; ctx.fillRect(-q.size * 0.34, -q.size * 0.12, q.size * 0.36, q.size * 0.24);
        ctx.restore();
      } else if (q.type === 'smoke') {
        ctx.save(); ctx.globalAlpha = a * 0.6; ctx.fillStyle = q.color;
        ctx.beginPath(); ctx.arc(q.x, yy, q.size * (1.25 - a * 0.4), 0, TAU); ctx.fill(); ctx.restore();
      } else if (q.type === 'bubble') {
        ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = q.color; ctx.fillStyle = rgba(q.color, 0.22); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(q.x, yy, q.size, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(q.x - q.size * 0.3, yy - q.size * 0.3, q.size * 0.24, 0, TAU); ctx.fill(); ctx.restore();
      } else if (q.type === 'debris') {
        ctx.save(); ctx.translate(q.x, yy); ctx.rotate(q.rot); ctx.globalAlpha = Math.min(1, a * 1.5);
        ctx.fillStyle = q.color; ctx.strokeStyle = '#1a100c'; ctx.lineWidth = 2;
        rr(ctx, -q.size * 0.5, -q.size * 0.34, q.size, q.size * 0.68, 1.5); ctx.fill(); ctx.stroke(); ctx.restore();
      } else if (q.type === 'ember') {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a;
        ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(q.x, yy, q.size * (0.5 + a * 0.5), 0, TAU); ctx.fill();
        ctx.globalAlpha = a * 0.4; ctx.beginPath(); ctx.arc(q.x, yy, q.size * 1.8, 0, TAU); ctx.fill(); ctx.restore();
      } else if (q.type === 'star') {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.fillStyle = q.color; star4(ctx, q.x, yy, q.size * (0.6 + a)); ctx.restore();
      } else {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * 0.95; ctx.fillStyle = q.color;
        ctx.beginPath(); ctx.arc(q.x, yy, q.size * (0.55 + a * 0.45), 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
  }

  drawFloaters(ctx) {
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const f of this.floaters) {
      const p = clamp(f.t / f.life, 0, 1);
      const pop = f.t < 0.12 ? 1 + (1 - f.t / 0.12) * 0.55 : 1;
      const rise = easeOutCubic(p) * f.rise;
      const x = f.x + Math.sin(f.seed + f.t * 6) * 4, y = f.y - rise;
      const alpha = p > 0.72 ? clamp(1 - (p - 0.72) / 0.28, 0, 1) : 1;
      ctx.save();
      ctx.translate(x, y); ctx.scale(pop, pop); ctx.globalAlpha = alpha;
      ctx.font = `900 ${f.size}px Bangers, Anton, sans-serif`;
      ctx.strokeStyle = 'rgba(18,10,8,0.95)'; ctx.lineWidth = Math.max(4, f.size * 0.28);
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color; ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }
}

// ============================== SMALL DRAW HELPERS ==============================
function rgba(hex, a) {
  if (!hex || hex[0] !== '#') return hex || `rgba(255,255,255,${a})`;
  let h = hex.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad); ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad); ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function star4(ctx, x, y, r, r2) {
  const inner = r2 !== undefined ? r2 : r * 0.34;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU - Math.PI / 2;
    const rad = i % 2 === 0 ? r : inner;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
}

function drawTigerFx(ctx, f, p, fade, time) {
  const scale = (0.7 + 0.5 * easeOutCubic(Math.min(1, p * 1.7))) * (f.scale || 1);
  const alpha = p > 0.62 ? clamp((1 - p) / 0.38, 0, 1) : clamp(p * 7, 0, 1);
  const x = f.x + Math.sin(time * 3) * 6, y = f.y - 96 - easeOutCubic(p) * 30;
  ctx.save();
  ctx.translate(x, y); ctx.scale(scale, scale); ctx.globalAlpha = alpha;
  // blazing aura spikes
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, 0, 20, 0, 0, 170);
  g.addColorStop(0, 'rgba(255,236,170,0.75)'); g.addColorStop(0.5, 'rgba(255,140,50,0.35)'); g.addColorStop(1, 'rgba(255,90,30,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 170, 0, TAU); ctx.fill();
  for (let i = 0; i < 18; i++) {
    ctx.save(); ctx.rotate((i / 18) * TAU + Math.sin(time * 5 + i) * 0.08);
    const len = 120 + (i % 3) * 22 + Math.sin(time * 9 + i * 2) * 10;
    ctx.fillStyle = i % 2 ? 'rgba(255,150,50,0.5)' : 'rgba(255,210,100,0.42)';
    ctx.beginPath(); ctx.moveTo(70, -12); ctx.lineTo(len, 0); ctx.lineTo(70, 12); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // ears
  const ink = '#2a130a';
  ctx.lineJoin = 'round'; ctx.lineWidth = 4.5; ctx.strokeStyle = ink;
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath(); ctx.moveTo(-58, -46); ctx.lineTo(-44, -88); ctx.lineTo(-18, -56); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(58, -46); ctx.lineTo(44, -88); ctx.lineTo(18, -56); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ff8b4a';
  ctx.beginPath(); ctx.moveTo(-50, -52); ctx.lineTo(-43, -76); ctx.lineTo(-28, -56); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(50, -52); ctx.lineTo(43, -76); ctx.lineTo(28, -56); ctx.closePath(); ctx.fill();
  // spiky mane ring
  ctx.fillStyle = '#ffb13b';
  ctx.beginPath();
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    const rad = i % 2 === 0 ? 86 + Math.sin(time * 8 + i) * 4 : 66;
    const px = Math.cos(a) * rad, py = Math.sin(a) * rad * 0.92 + 4;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // cheek fur tufts
  ctx.fillStyle = '#fff6e2';
  ctx.beginPath(); ctx.moveTo(-58, 6); ctx.lineTo(-90, 18); ctx.lineTo(-66, 30); ctx.lineTo(-92, 46); ctx.lineTo(-48, 46); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(58, 6); ctx.lineTo(90, 18); ctx.lineTo(66, 30); ctx.lineTo(92, 46); ctx.lineTo(48, 46); ctx.closePath(); ctx.fill(); ctx.stroke();
  // face
  ctx.fillStyle = '#fff6e2';
  ctx.beginPath(); ctx.ellipse(0, 6, 62, 58, 0, 0, TAU); ctx.fill(); ctx.stroke();
  // forehead stripes
  ctx.strokeStyle = '#b5651d'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-14, -46); ctx.lineTo(-8, -26); ctx.moveTo(0, -50); ctx.lineTo(0, -24); ctx.moveTo(14, -46); ctx.lineTo(8, -26); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-58, -4); ctx.lineTo(-38, 2); ctx.moveTo(-60, 12); ctx.lineTo(-42, 16); ctx.moveTo(58, -4); ctx.lineTo(38, 2); ctx.moveTo(60, 12); ctx.lineTo(42, 16); ctx.stroke();
  // eyes
  ctx.fillStyle = '#ffd24a'; ctx.strokeStyle = ink; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.ellipse(-25, 2, 15, 10, -0.28, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(25, 2, 15, 10, 0.28, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#1c0f0a';
  ctx.beginPath(); ctx.ellipse(-23, 2, 5, 8, -0.2, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(23, 2, 5, 8, 0.2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-28, -2, 2.6, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(18, -2, 2.6, 0, TAU); ctx.fill();
  // angry brows
  ctx.strokeStyle = '#3a1c0d'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(-44, -14); ctx.lineTo(-12, -4); ctx.moveTo(44, -14); ctx.lineTo(12, -4); ctx.stroke();
  // nose
  ctx.fillStyle = '#e8856b'; ctx.strokeStyle = ink; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(-10, 20); ctx.lineTo(10, 20); ctx.lineTo(0, 31); ctx.closePath(); ctx.fill(); ctx.stroke();
  // roaring mouth
  ctx.fillStyle = '#4a0f12'; ctx.strokeStyle = ink; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-30, 38); ctx.quadraticCurveTo(0, 34, 30, 38); ctx.quadraticCurveTo(22, 68, 0, 70); ctx.quadraticCurveTo(-22, 68, -30, 38); ctx.closePath(); ctx.fill(); ctx.stroke();
  // fangs
  ctx.fillStyle = '#fffdf4';
  ctx.beginPath(); ctx.moveTo(-24, 40); ctx.lineTo(-17, 58); ctx.lineTo(-10, 40); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(24, 40); ctx.lineTo(17, 58); ctx.lineTo(10, 40); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-6, 40); ctx.lineTo(-2, 51); ctx.lineTo(2, 40); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(6, 40); ctx.lineTo(2, 51); ctx.lineTo(-2, 40); ctx.closePath(); ctx.fill();
  // tongue hint
  ctx.fillStyle = '#ff6b5c'; ctx.beginPath(); ctx.ellipse(0, 60, 10, 5, 0, 0, TAU); ctx.fill();
  // whiskers
  ctx.strokeStyle = '#fff6e2'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(s * 48, 34); ctx.lineTo(s * 90, 28); ctx.moveTo(s * 48, 42); ctx.lineTo(s * 88, 48); ctx.stroke();
  }
  ctx.restore();
}

function drawPhoenixFx(ctx, f, p, fade, time) {
  const scale = 0.72 + 0.55 * easeOutCubic(Math.min(1, p * 1.9));
  const alpha = p > 0.6 ? clamp((1 - p) / 0.4, 0, 1) : clamp(p * 7, 0, 1);
  const x = f.x + Math.sin(time * 4) * 8, y = f.y - 128 - easeOutCubic(p) * 36;
  ctx.save();
  ctx.translate(x, y); ctx.scale(scale, scale); ctx.globalAlpha = alpha;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, 0, 20, 0, 0, 210);
  g.addColorStop(0, 'rgba(255,238,170,0.8)'); g.addColorStop(0.5, 'rgba(255,130,50,0.36)'); g.addColorStop(1, 'rgba(255,90,30,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 210, 0, TAU); ctx.fill();
  ctx.restore();
  // wings (4 layered feather arcs each side)
  const wingCols = ['#e23b2e', '#ff7b2e', '#ffb13b', '#ffe27a'];
  for (const side of [-1, 1]) {
    for (let k = 3; k >= 0; k--) {
      const span = 176 - k * 24 + Math.sin(time * 9 + k) * 6;
      const lift = -48 - k * 22;
      ctx.fillStyle = wingCols[k];
      ctx.beginPath();
      ctx.moveTo(side * 16, -6);
      ctx.quadraticCurveTo(side * (span * 0.42), lift - 92, side * span, lift - 10 + k * 14);
      ctx.quadraticCurveTo(side * (span * 0.72), lift + 36, side * (span * 0.74), lift + 58 + k * 8);
      ctx.quadraticCurveTo(side * (span * 0.42), lift + 26, side * 14, 26 + k * 6);
      ctx.closePath(); ctx.fill();
    }
    // feather lines
    ctx.strokeStyle = 'rgba(255,246,224,0.8)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      ctx.beginPath(); ctx.moveTo(side * 26, 4); ctx.quadraticCurveTo(side * (70 + k * 28), -46 - k * 14, side * (150 + k * 8), -20 - k * 22); ctx.stroke();
    }
  }
  // tail feathers
  for (let k = -2; k <= 2; k++) {
    ctx.save(); ctx.translate(k * 14, 34); ctx.rotate(k * 0.2 + Math.sin(time * 6 + k) * 0.08);
    ctx.fillStyle = k % 2 ? '#ff9a2e' : '#ffd24a';
    ctx.beginPath(); ctx.moveTo(-9, 0); ctx.quadraticCurveTo(-18, 54, 0, 96 + Math.abs(k) * 8); ctx.quadraticCurveTo(18, 54, 9, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // body
  const ink = '#2a130a'; ctx.lineJoin = 'round'; ctx.strokeStyle = ink; ctx.lineWidth = 4.5;
  ctx.fillStyle = '#ffcf5c';
  ctx.beginPath(); ctx.ellipse(0, 4, 26, 40, 0, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff3d0'; ctx.beginPath(); ctx.ellipse(0, 14, 14, 24, 0, 0, TAU); ctx.fill();
  // head + crest
  ctx.fillStyle = '#ffb13b';
  ctx.beginPath(); ctx.moveTo(-10, -30); ctx.quadraticCurveTo(-28, -70, -6, -58); ctx.quadraticCurveTo(-2, -82, 8, -58); ctx.quadraticCurveTo(26, -68, 12, -30); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff3d0'; ctx.beginPath(); ctx.ellipse(0, -34, 19, 21, 0, 0, TAU); ctx.fill(); ctx.stroke();
  // beak
  ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.moveTo(12, -38); ctx.lineTo(38, -28); ctx.lineTo(10, -22); ctx.closePath(); ctx.fill(); ctx.stroke();
  // eye
  ctx.fillStyle = '#1c0f0a'; ctx.beginPath(); ctx.ellipse(6, -38, 3.6, 5, 0.2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(7, -40, 1.4, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawTsunamiFx(ctx, f, p, fade, time) {
  const alpha = clamp(fade * 1.6, 0, 1);
  const u0 = easeOutCubic(p) * f.len * 0.86;
  const hw = (f.width || 260) * 0.56;
  ctx.save();
  ctx.translate(f.x, f.y - 16); ctx.scale(1, 0.76); ctx.rotate(f.angle);
  // base surge
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(0, 0, f.len, 0);
  g.addColorStop(0, `rgba(60,170,255,${0.05 * alpha})`); g.addColorStop(Math.min(0.98, Math.max(0.02, u0 / f.len)), `rgba(80,220,255,${0.34 * alpha})`); g.addColorStop(Math.min(1, u0 / f.len + 0.04), `rgba(230,255,255,${0.5 * alpha})`); g.addColorStop(1, 'rgba(47,157,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(Math.max(0, u0 - 240), -hw); ctx.quadraticCurveTo(u0 + 60, -hw * 0.3, u0 + 30, 0); ctx.quadraticCurveTo(u0 + 60, hw * 0.3, Math.max(0, u0 - 240), hw); ctx.closePath(); ctx.fill();
  ctx.restore();
  // crescent wave crests
  for (let i = 3; i >= 0; i--) {
    const u = u0 - i * 46 + Math.sin(time * 14 + i) * 6;
    const w = f.width * (1 - i * 0.1);
    const a = alpha * (1 - i * 0.18);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(60,190,255,${0.3 * a})`; ctx.lineWidth = 34 - i * 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(u - 50, -hw); ctx.bezierCurveTo(u + 44, -hw * 0.5, u + 44, hw * 0.5, u - 50, hw); ctx.stroke();
    ctx.strokeStyle = i === 0 ? `rgba(240,255,255,${0.95 * a})` : `rgba(140,240,255,${0.85 * a})`; ctx.lineWidth = 12 - i * 2;
    ctx.beginPath(); ctx.moveTo(u - 50, -hw); ctx.bezierCurveTo(u + 44, -hw * 0.5, u + 44, hw * 0.5, u - 50, hw); ctx.stroke();
    // curling foam tips
    ctx.fillStyle = `rgba(240,255,255,${0.85 * a})`;
    for (let k = 0; k < 5; k++) {
      const vy = -hw + (k / 4) * w;
      ctx.beginPath(); ctx.arc(u + 18 - Math.pow((k / 4 - 0.5) * 2, 2) * 26, vy * 0.92, 6 + (k % 2) * 3, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

function drawLightningFx(ctx, f, p, fade, time) {
  const alpha = clamp((1 - p) * 1.4, 0, 1);
  const seed = f.seed || 1;
  const rnd = (i) => { const v = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453; return v - Math.floor(v); };
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // ground glow
  const gg = ctx.createRadialGradient(f.x, f.y, 4, f.x, f.y, 98);
  gg.addColorStop(0, rgba(f.color || '#bff8ff', 0.55 * alpha)); gg.addColorStop(0.5, rgba('#3aa7ff', 0.25 * alpha)); gg.addColorStop(1, 'rgba(60,160,255,0)');
  ctx.fillStyle = gg; ctx.beginPath(); ctx.ellipse(f.x, f.y, 98, 52, 0, 0, TAU); ctx.fill();
  // bolt path
  const pts = [[f.x + (rnd(0) - 0.5) * 90, f.y - 640]];
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    pts.push([f.x + (rnd(i) - 0.5) * 84 * (1 - t * 0.6) + (i === 10 ? 0 : 0), f.y - 640 * (1 - t)]);
  }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [w, col, a] of [[22, f.color || '#7ff3ff', 0.3], [10, '#dffcff', 0.85], [4, '#ffffff', 1]]) {
    ctx.strokeStyle = rgba(col, a * alpha); ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  }
  // branches
  for (let b = 0; b < 2; b++) {
    const from = pts[3 + b * 2];
    const dir = b === 0 ? -1 : 1;
    ctx.strokeStyle = rgba('#dffcff', 0.75 * alpha); ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(from[0], from[1]);
    ctx.lineTo(from[0] + dir * (50 + rnd(b + 20) * 40), from[1] + 36);
    ctx.lineTo(from[0] + dir * (76 + rnd(b + 30) * 46), from[1] + 92);
    ctx.stroke();
  }
  ctx.restore();
}
