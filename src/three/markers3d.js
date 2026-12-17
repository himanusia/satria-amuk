// SATRIA AMUK 3D — readability markers for a crowded musou brawl.
// Pools every mesh/sprite/material once in the constructor; update() is allocation-free.
// World units = 2D data px. Ground y = 0, X right, Z toward camera. angle = rotation.y (0 = +Z).
import * as THREE from 'three';
import { basicMat, glowTexture, G, mulberry32, clamp, lerp, damp, canvasTexture } from './kit.js';

const TAU = Math.PI * 2;

const DEF_PLAYER_COLOR = 0x62e8ff;
const DEF_TARGET_ACCENT = 0xfff2cc;
const DEF_ATTACK_COLOR = 0x72e8ff;

const TARGET_BASE_R = 34;   // segmented ring nominal radius
const BOSS_BASE_R = 100;    // boss ring geometries are authored at radius 100, then scaled
const PULSE_COUNT = 6;
const PULSE_LIFE = 0.35;
const PULSE_R0 = 20;
const PULSE_R1 = 80;
const SPARK_COUNT = 12;

const BOSS_VIOLET = 0x9a62ff;
const BOSS_GOLD = 0xffb23c;
const EXPOSED_MAIN = 0xb9ff3c;
const EXPOSED_HALO = 0x7dff6a;
const BOSS_TARGET_PRIMARY = 0xff5a26;
const BOSS_TARGET_ACCENT = 0xffe19a;
const TARGET_PRIMARY = 0xffd24a;

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const num = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

function addMat(color, opacity, depthTest = true) {
  const mat = basicMat(color, {
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  });
  mat.depthTest = depthTest;
  return mat;
}

function spriteAddMat(map, color, opacity, depthTest = false) {
  return new THREE.SpriteMaterial({
    map,
    color: new THREE.Color(color),
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest,
    fog: false,
    toneMapped: false,
  });
}

function mkMesh(geo, mat, name, role, renderOrder) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.userData.role = role;
  mesh.renderOrder = renderOrder;
  mesh.frustumCulled = false;
  return mesh;
}

// Lay a ring/sector geometry authored in XY flat on the ground, at height y.
function layFlat(mesh, y) {
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return mesh;
}

// Downward-pointing double chevron sprite art. Baked colors keep the white-hot
// core crisp even with additive blending (a tinted white texture would flatten it).
function makeChevronTexture(boss) {
  const pal = boss
    ? { top: '#ff5a28', topCore: '#fff1bc', low: '#ffb42e', lowCore: '#fff8dc', glow: '#ff7a22' }
    : { top: '#ffd34a', topCore: '#fffbe8', low: '#ffb63c', lowCore: '#fff3cc', glow: '#ffcf4a' };
  const tex = canvasTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const chevrons = [
      { pts: [[25, 22], [64, 54], [103, 22]], color: pal.top, core: pal.topCore, width: 13.5, alpha: 1 },
      { pts: [[33, 54], [64, 82], [95, 54]], color: pal.low, core: pal.lowCore, width: 12.0, alpha: 0.96 },
    ];
    const stroke = (pts, style, width, alpha) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      ctx.lineTo(pts[1][0], pts[1][1]);
      ctx.lineTo(pts[2][0], pts[2][1]);
      ctx.stroke();
      ctx.restore();
    };
    // Soft additive halo baked around the silhouette.
    for (const c of chevrons) {
      ctx.save();
      ctx.shadowColor = pal.glow;
      ctx.shadowBlur = 15;
      ctx.globalAlpha = 0.6;
      stroke(c.pts, pal.glow, 20, 0.55);
      ctx.restore();
    }
    // Saturated colored body.
    for (const c of chevrons) stroke(c.pts, c.color, c.width, c.alpha);
    // Hot inner highlight.
    for (const c of chevrons) stroke(c.pts, c.core, boss ? 4.0 : 3.6, 1);
  });
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// ---------- attack sector: unit outer radius, centered on local +Z (theta = 0) ----------
const SECTOR_SEGS = 36;

function writeSectorStrip(geo, inner, outer, arc) {
  const pos = geo.attributes.position.array;
  const half = arc * 0.5;
  for (let i = 0; i <= SECTOR_SEGS; i++) {
    const th = -half + (arc * i) / SECTOR_SEGS;
    const sx = Math.sin(th);
    const cz = Math.cos(th);
    const a = i * 6;
    pos[a] = sx * inner; pos[a + 1] = 0; pos[a + 2] = cz * inner;
    pos[a + 3] = sx * outer; pos[a + 4] = 0; pos[a + 5] = cz * outer;
  }
  geo.attributes.position.needsUpdate = true;
}

function makeSectorStrip(inner, outer, arc) {
  const geo = new THREE.BufferGeometry();
  const attr = new THREE.BufferAttribute(new Float32Array((SECTOR_SEGS + 1) * 6), 3);
  attr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', attr);
  const indices = new Uint16Array(SECTOR_SEGS * 6);
  for (let i = 0; i < SECTOR_SEGS; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    indices[i * 6] = a; indices[i * 6 + 1] = b; indices[i * 6 + 2] = c;
    indices[i * 6 + 3] = b; indices[i * 6 + 4] = d; indices[i * 6 + 5] = c;
  }
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  // Safe fixed bounds: frustum culling is off, but keep raycasts/bounds finite.
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1.25);
  writeSectorStrip(geo, inner, outer, arc);
  return geo;
}

export class Markers3D {
  /** @param {THREE.Scene} scene Scene to add the pooled marker group to. */
  constructor(scene) {
    this.scene = scene && typeof scene.add === 'function' ? scene : null;
    this.group = new THREE.Group();
    this.group.name = 'Markers3D';
    this._disposed = false;
    this._colA = new THREE.Color();
    this._colB = new THREE.Color();
    this._white = new THREE.Color(0xffffff);

    this._buildPlayer();
    this._buildTarget();
    this._buildBoss();
    this._buildAttack();
    this._buildPulses();

    if (this.scene) this.scene.add(this.group);
  }

  // =========================================================================
  // Construction (all pools allocated once)
  // =========================================================================
  _buildPlayer() {
    const root = new THREE.Group();
    root.name = 'player-root';
    root.visible = false;
    this.playerRoot = root;

    this.playerHaloMat = addMat(DEF_PLAYER_COLOR, 0.13);
    this.playerMainMat = addMat(DEF_PLAYER_COLOR, 0.8);
    this.playerCoreMat = addMat(0xd8f8ff, 0.55);
    this.playerUltHaloMat = addMat(DEF_PLAYER_COLOR, 0.17);
    this.playerUltMainMat = addMat(0xaef4ff, 0.85);

    this.playerHalo = layFlat(mkMesh(G.ring(27.5, 48.5, 72), this.playerHaloMat, 'player-halo', 'player-halo', 6), 2.25);
    this.playerMain = layFlat(mkMesh(G.ring(35.5, 39.2, 96), this.playerMainMat, 'player-main', 'player-main', 6), 2.5);
    this.playerCore = layFlat(mkMesh(G.ring(36.85, 38.15, 96), this.playerCoreMat, 'player-core', 'player-core', 6), 2.65);
    this.playerUltHalo = layFlat(mkMesh(G.ring(43.5, 60.5, 72), this.playerUltHaloMat, 'player-ult-halo', 'player-ult-halo', 6), 2.1);
    this.playerUltMain = layFlat(mkMesh(G.ring(49.2, 52.8, 96), this.playerUltMainMat, 'player-ult-main', 'player-ult-main', 6), 2.45);
    this.playerUltHalo.visible = false;
    this.playerUltMain.visible = false;

    root.add(this.playerHalo, this.playerMain, this.playerCore, this.playerUltHalo, this.playerUltMain);
    this.group.add(root);
  }

  _buildTarget() {
    const root = new THREE.Group();
    root.name = 'target-root';
    root.visible = false;
    this.targetRoot = root;

    const ground = new THREE.Group();
    ground.name = 'target-ground';
    this.targetGround = ground;
    root.add(ground);

    // --- rotating segmented ground reticle (nominal radius 34) ---
    this.targetHaloMat = addMat(TARGET_PRIMARY, 0.12);
    this.targetInnerMat = addMat(0xffe7a0, 0.32);
    this.targetSegMat = addMat(TARGET_PRIMARY, 0.88);
    this.targetAccentMat = addMat(DEF_TARGET_ACCENT, 0.8);

    this.targetHalo = layFlat(mkMesh(G.ring(26, 47, 72), this.targetHaloMat, 'target-halo', 'target-halo', 7), 2.1);
    this.targetInner = layFlat(mkMesh(G.ring(28.8, 30.0, 72), this.targetInnerMat, 'target-inner', 'target-inner', 7), 2.4);
    ground.add(this.targetHalo, this.targetInner);

    // 4 bold arcs (~1.1 rad each) with 4 offset fine accent arcs between them.
    const segGeo = new THREE.RingGeometry(31.3, 36.7, 15, 1, 0, 1.1);
    this.targetSegs = [];
    for (let i = 0; i < 4; i++) {
      const m = layFlat(mkMesh(segGeo, this.targetSegMat, `target-seg-${i}`, 'target-seg', 7), 2.65);
      m.userData.index = i;
      this.targetSegs.push(m);
      ground.add(m);
    }
    const accGeo = new THREE.RingGeometry(38.3, 40.2, 8, 1, 0, 0.44);
    this.targetAccents = [];
    for (let i = 0; i < 4; i++) {
      const m = layFlat(mkMesh(accGeo, this.targetAccentMat, `target-accent-${i}`, 'target-accent', 7), 2.75);
      m.userData.index = i;
      this.targetAccents.push(m);
      ground.add(m);
    }

    // --- floating chevron marker ---
    this.chevronGoldTex = makeChevronTexture(false);
    this.chevronBossTex = makeChevronTexture(true);
    const chevronRoot = new THREE.Group();
    chevronRoot.name = 'target-chevron-root';
    this.chevronRoot = chevronRoot;
    root.add(chevronRoot);

    this.chevronGlowMat = spriteAddMat(glowTexture(), 0xffcf5a, 0.24, false);
    this.chevronGoldMat = spriteAddMat(this.chevronGoldTex, 0xffffff, 0.96, false);
    this.chevronBossMat = spriteAddMat(this.chevronBossTex, 0xffffff, 1.0, false);

    this.chevronGlow = new THREE.Sprite(this.chevronGlowMat);
    this.chevronGlow.name = 'target-chevron-glow';
    this.chevronGlow.userData.role = 'target-chevron-glow';
    this.chevronGlow.renderOrder = 9;
    this.chevronGlow.frustumCulled = false;

    this.chevronSprite = new THREE.Sprite(this.chevronGoldMat);
    this.chevronSprite.name = 'target-chevron';
    this.chevronSprite.userData.role = 'target-chevron';
    this.chevronSprite.renderOrder = 10;
    this.chevronSprite.frustumCulled = false;

    chevronRoot.add(this.chevronGlow, this.chevronSprite);
    chevronRoot.visible = false;
    this.group.add(root);
  }

  _buildBoss() {
    const root = new THREE.Group();
    root.name = 'boss-root';
    root.visible = false;
    this.bossRoot = root;
    this._bossWasActive = false;
    this._bossPhaseMix = 0;
    this._exposedK = 0;

    // --- regular boss feet ring (scaled to boss.radius) ---
    const ring = new THREE.Group();
    ring.name = 'boss-ring';
    this.bossRing = ring;
    root.add(ring);

    this.bossHaloMat = addMat(BOSS_VIOLET, 0.11);
    this.bossMainMat = addMat(BOSS_VIOLET, 0.78);
    this.bossInnerMat = addMat(0xc9a8ff, 0.32);
    this.bossAccentMat = addMat(0xd9c2ff, 0.8);

    this.bossHalo = layFlat(mkMesh(G.ring(84, 114, 96), this.bossHaloMat, 'boss-halo', 'boss-halo', 7), 2.0);
    this.bossMain = layFlat(mkMesh(G.ring(97.6, 101.8, 128), this.bossMainMat, 'boss-main', 'boss-main', 7), 2.35);
    this.bossInner = layFlat(mkMesh(G.ring(89.0, 91.2, 96), this.bossInnerMat, 'boss-inner', 'boss-inner', 7), 2.2);
    ring.add(this.bossHalo, this.bossMain, this.bossInner);

    const accentGeo = new THREE.RingGeometry(104.2, 107.8, 7, 1, 0, 0.46);
    this.bossAccents = [];
    for (let i = 0; i < 6; i++) {
      const m = layFlat(mkMesh(accentGeo, this.bossAccentMat, `boss-accent-${i}`, 'boss-accent', 7), 2.3);
      m.userData.index = i;
      this.bossAccents.push(m);
      ring.add(m);
    }

    // --- exposed weak-point feet rings (intense gold-green) ---
    const feet = new THREE.Group();
    feet.name = 'exposed-feet';
    feet.visible = false;
    this.exposedFeet = feet;
    root.add(feet);

    this.exposedHaloMat = addMat(EXPOSED_HALO, 0.12);
    this.exposedMainMat = addMat(EXPOSED_MAIN, 0.9);
    this.exposedCoreMat = addMat(0xf6ffd4, 0.8);
    this.exposedDashMat = addMat(0xe2ff70, 0.84);

    this.exposedHalo = layFlat(mkMesh(G.ring(80, 112, 96), this.exposedHaloMat, 'exposed-halo', 'exposed-halo', 8), 2.05);
    this.exposedMain = layFlat(mkMesh(G.ring(92.5, 98.5, 128), this.exposedMainMat, 'exposed-main', 'exposed-main', 8), 2.55);
    this.exposedCore = layFlat(mkMesh(G.ring(95.1, 96.6, 128), this.exposedCoreMat, 'exposed-core', 'exposed-core', 8), 2.7);
    feet.add(this.exposedHalo, this.exposedMain, this.exposedCore);

    const expDashGeo = new THREE.RingGeometry(102.2, 106.6, 6, 1, 0, 0.34);
    this.exposedDashes = [];
    for (let i = 0; i < 8; i++) {
      const m = layFlat(mkMesh(expDashGeo, this.exposedDashMat, `exposed-dash-${i}`, 'exposed-dash', 8), 2.3);
      m.userData.index = i;
      this.exposedDashes.push(m);
      feet.add(m);
    }

    // --- exposed waist halo (drawn over the body, depthTest off so it always reads) ---
    const waist = new THREE.Group();
    waist.name = 'exposed-waist';
    waist.visible = false;
    this.exposedWaist = waist;
    root.add(waist);

    this.exposedWaistHaloMat = addMat(0x7dff72, 0.09, false);
    this.exposedWaistMainMat = addMat(0xbaff40, 0.7, false);
    this.exposedWaistCoreMat = addMat(0xf6ffd4, 0.68, false);
    this.exposedWaistDashMat = addMat(0xe8ff7c, 0.84, false);

    this.exposedWaistHalo = layFlat(mkMesh(G.ring(55, 88, 72), this.exposedWaistHaloMat, 'exposed-waist-halo', 'exposed-waist-halo', 9), 0);
    this.exposedWaistMain = layFlat(mkMesh(G.ring(68.4, 74.6, 96), this.exposedWaistMainMat, 'exposed-waist-main', 'exposed-waist-main', 9), 0.05);
    this.exposedWaistCore = layFlat(mkMesh(G.ring(70.8, 72.2, 96), this.exposedWaistCoreMat, 'exposed-waist-core', 'exposed-waist-core', 9), 0.1);
    waist.add(this.exposedWaistHalo, this.exposedWaistMain, this.exposedWaistCore);

    const wDashGeo = new THREE.RingGeometry(76.2, 80.2, 6, 1, 0, 0.58);
    this.exposedWaistDashes = [];
    for (let i = 0; i < 4; i++) {
      const m = layFlat(mkMesh(wDashGeo, this.exposedWaistDashMat, `exposed-waist-dash-${i}`, 'exposed-waist-dash', 9), 0.1);
      m.userData.index = i;
      this.exposedWaistDashes.push(m);
      waist.add(m);
    }

    // --- orbiting sparks (6 low around the feet, 6 around the waist) ---
    const rng = mulberry32(0x5fa2c);
    const sparkColors = [0xbaff42, 0xf6ffd4, 0xffd24a, 0x7dff8a];
    this.sparks = [];
    for (let i = 0; i < SPARK_COUNT; i++) {
      const isWaist = i >= 6;
      const j = i % 6;
      const mat = spriteAddMat(glowTexture(), sparkColors[i % sparkColors.length], 0.9, false);
      const sprite = new THREE.Sprite(mat);
      sprite.name = `exposed-spark-${i}`;
      sprite.userData.role = 'exposed-spark';
      sprite.renderOrder = 10;
      sprite.frustumCulled = false;
      sprite.visible = false;
      root.add(sprite);
      this.sparks.push({
        sprite,
        mat,
        waist: isWaist,
        baseAng: (j / 6) * TAU + (rng() - 0.5) * 0.5,
        speed: (j % 2 === 0 ? 1.35 : -1.05) * (isWaist ? 1.15 : 1.0) + (rng() - 0.5) * 0.25,
        radiusK: isWaist ? 0.665 + rng() * 0.07 : 0.9 + rng() * 0.1,
        yOff: isWaist ? (rng() - 0.5) * 22 : 8 + rng() * 20,
        yAmp: isWaist ? 4 + rng() * 4 : 3 + rng() * 4,
        size: isWaist ? 15 + rng() * 7 : 16 + rng() * 9,
        phase: rng() * TAU,
      });
    }

    this.group.add(root);
  }

  _buildAttack() {
    const root = new THREE.Group();
    root.name = 'attack-root';
    root.visible = false;
    this.attackRoot = root;
    this._attackArc = TAU;

    this.attackFillMat = addMat(DEF_ATTACK_COLOR, 0.1);
    this.attackRimMat = addMat(0xc8f6ff, 0.64);
    this.attackSideMat = addMat(0x9cefff, 0.34);

    this.attackFill = mkMesh(makeSectorStrip(0.06, 1.0, TAU), this.attackFillMat, 'attack-fill', 'attack-fill', 6);
    this.attackFill.position.y = 2.85;
    this.attackRim = mkMesh(makeSectorStrip(0.935, 1.0, TAU), this.attackRimMat, 'attack-rim', 'attack-rim', 6);
    this.attackRim.position.y = 3.15;
    root.add(this.attackFill, this.attackRim);

    // Two radial edge strips mounted in yaw pivots at +/- arc/2.
    const sideGeo = G.plane(1, 1);
    const mkSide = (name, pivot) => {
      const m = mkMesh(sideGeo, this.attackSideMat, name, 'attack-side', 6);
      m.rotation.x = -Math.PI / 2;
      pivot.add(m);
      root.add(pivot);
      return m;
    };
    this.attackPivotL = new THREE.Group();
    this.attackPivotR = new THREE.Group();
    this.attackPivotL.name = 'attack-pivot-l';
    this.attackPivotR.name = 'attack-pivot-r';
    this.attackSideL = mkSide('attack-side-l', this.attackPivotL);
    this.attackSideR = mkSide('attack-side-r', this.attackPivotR);

    this.group.add(root);
  }

  _buildPulses() {
    this._pulseCursor = 0;
    this.pulsePool = [];
    this._pulseRingGeo = G.ring(0.915, 1.0, 72);
    this._pulseHaloGeo = G.ring(0.6, 1.06, 56);
    for (let i = 0; i < PULSE_COUNT; i++) {
      const root = new THREE.Group();
      root.name = `pulse-${i}`;
      root.visible = false;
      const ringMat = addMat(0xffd24a, 0.95);
      const haloMat = addMat(0xffd24a, 0.16);
      const ring = layFlat(mkMesh(this._pulseRingGeo, ringMat, `pulse-ring-${i}`, 'pulse-ring', 8), 0);
      const halo = layFlat(mkMesh(this._pulseHaloGeo, haloMat, `pulse-halo-${i}`, 'pulse-halo', 8), -0.05);
      root.add(halo, ring);
      root.position.set(0, 2.7, 0);
      this.group.add(root);
      this.pulsePool.push({
        index: i, root, ring, halo, ringMat, haloMat,
        age: 0, active: false, x: 0, z: 0, color: 0xffd24a,
      });
    }
  }

  // =========================================================================
  // Public API
  // =========================================================================

  /**
   * Queue an expanding hit-confirm ring (20 -> 80 units over 0.35s). Pooled (6).
   * @param {number} x
   * @param {number} z
   * @param {number} [color=0xffd24a]
   */
  pulse(x, z, color = 0xffd24a) {
    if (this._disposed) return;
    const px = isNum(x) ? x : 0;
    const pz = isNum(z) ? z : 0;
    const col = isNum(color) ? color : 0xffd24a;

    // Prefer an inactive slot from the cursor; otherwise overwrite the oldest.
    let slot = null;
    for (let k = 0; k < PULSE_COUNT; k++) {
      const p = this.pulsePool[(this._pulseCursor + k) % PULSE_COUNT];
      if (!p.active) { slot = p; break; }
    }
    if (!slot) {
      let bestK = 0;
      let bestAge = -1;
      for (let k = 0; k < PULSE_COUNT; k++) {
        const p = this.pulsePool[(this._pulseCursor + k) % PULSE_COUNT];
        if (p.age > bestAge) { bestAge = p.age; bestK = k; }
      }
      slot = this.pulsePool[(this._pulseCursor + bestK) % PULSE_COUNT];
    }

    slot.active = true;
    slot.age = 0;
    slot.x = px;
    slot.z = pz;
    slot.color = col;
    slot.ringMat.color.setHex(col);
    slot.haloMat.color.setHex(col);
    slot.ringMat.opacity = 0.95;
    slot.haloMat.opacity = 0.16;
    slot.root.position.set(px, 2.7, pz);
    slot.root.visible = true;
    slot.ring.scale.set(PULSE_R0, PULSE_R0, 1);
    slot.halo.scale.set(PULSE_R0, PULSE_R0, 1);
    this._pulseCursor = (slot.index + 1) % PULSE_COUNT;
  }

  /**
   * Update all pooled markers. Allocation-free; tolerates null/missing data.
   * @param {number} dt seconds
   * @param {number} time seconds (drives sin pulses and spins)
   * @param {object|null} data
   */
  update(dt, time, data) {
    if (this._disposed) return;
    const sdt = isNum(dt) && dt > 0 ? dt : 0;
    const t = isNum(time) ? time : 0;
    const d = data && typeof data === 'object' ? data : null;

    this._updatePlayer(t, d ? d.player : null);
    this._updateTarget(t, d ? d.target : null, d ? d.boss : null);
    this._updateBoss(t, d ? d.boss : null, d ? d.target : null, sdt);
    this._updateAttack(t, d ? d.attack : null);
    this._updatePulses(sdt);
  }

  _updatePlayer(t, player) {
    if (!player || typeof player !== 'object' || !isNum(player.x) || !isNum(player.z)) {
      this.playerRoot.visible = false;
      this.playerUltHalo.visible = false;
      this.playerUltMain.visible = false;
      return;
    }
    const isUlt = !!player.ult;
    const isDash = !isUlt && !!player.dash;
    const col = isNum(player.color) ? player.color : DEF_PLAYER_COLOR;

    const spd = isUlt ? 11 : isDash ? 8.5 : 3.0;
    const amp = isUlt ? 0.03 : isDash ? 0.022 : 0.012;
    const s = 1 + amp * Math.sin(t * spd) + (isUlt ? 0.055 : 0);

    this.playerRoot.position.set(player.x, 0, player.z);
    this.playerRoot.scale.set(s, 1, s);
    this.playerRoot.visible = true;
    this.playerUltHalo.visible = isUlt;
    this.playerUltMain.visible = isUlt;

    const c = this._colA.setHex(col);
    this.playerHaloMat.color.copy(c);
    this.playerMainMat.color.copy(c);
    this.playerCoreMat.color.copy(c).lerp(this._white, 0.55);
    this.playerUltHaloMat.color.copy(c);
    this.playerUltMainMat.color.copy(c).lerp(this._white, 0.35);

    const p = 0.5 + 0.5 * Math.sin(t * spd + 0.9);
    this.playerHaloMat.opacity = (isUlt ? 0.2 : isDash ? 0.15 : 0.115) + 0.04 * p;
    this.playerMainMat.opacity = (isUlt ? 0.95 : isDash ? 0.86 : 0.78) + 0.1 * p;
    this.playerCoreMat.opacity = (isUlt ? 0.85 : isDash ? 0.65 : 0.52) + 0.15 * p;
    this.playerUltHaloMat.opacity = 0.17 + 0.07 * p;
    this.playerUltMainMat.opacity = 0.8 + 0.18 * p;
  }

  _updateTarget(t, target, boss) {
    if (!target || typeof target !== 'object' || !isNum(target.x) || !isNum(target.z)) {
      this.targetRoot.visible = false;
      this.targetGround.visible = false;
      this.chevronRoot.visible = false;
      this.chevronSprite.visible = false;
      this.chevronGlow.visible = false;
      return;
    }
    const isBoss = !!target.isBoss;
    const bossR = boss && isNum(boss.radius) && boss.radius > 0 ? boss.radius : 110;
    const radius = isBoss ? Math.max(46, bossR * 0.75) : TARGET_BASE_R;
    const s = radius / TARGET_BASE_R;

    this.targetRoot.position.set(target.x, 0, target.z);
    this.targetRoot.visible = true;
    this.targetGround.visible = true;
    this.chevronRoot.visible = true;
    this.targetGround.scale.set(s, 1, s);

    // Rotating segmented reticle.
    const spin = t * (isBoss ? 1.65 : 1.0);
    for (let i = 0; i < 4; i++) {
      this.targetSegs[i].rotation.z = i * (TAU / 4) + spin;
      this.targetAccents[i].rotation.z = (i + 0.5) * (TAU / 4) - spin * 0.7;
    }

    const p = 0.5 + 0.5 * Math.sin(t * (isBoss ? 5.0 : 4.0));
    if (isBoss) {
      this.targetSegMat.color.setHex(BOSS_TARGET_PRIMARY);
      this.targetAccentMat.color.setHex(BOSS_TARGET_ACCENT);
      this.targetHaloMat.color.setHex(0xff6a2c);
      this.targetInnerMat.color.setHex(0xffb13c);
      this.targetSegMat.opacity = 0.86 + 0.14 * p;
    } else {
      this.targetSegMat.color.setHex(TARGET_PRIMARY);
      this.targetHaloMat.color.setHex(TARGET_PRIMARY);
      this.targetInnerMat.color.setHex(0xffe7a0);
      this.targetAccentMat.color.setHex(num(target.color, DEF_TARGET_ACCENT)).lerp(this._white, 0.35);
      this.targetSegMat.opacity = 0.82 + 0.14 * p;
    }
    this.targetHaloMat.opacity = 0.09 + 0.04 * p;
    this.targetInnerMat.opacity = 0.26 + 0.12 * p;
    this.targetAccentMat.opacity = 0.66 + 0.26 * p;

    // Floating chevron.
    const wantMat = isBoss ? this.chevronBossMat : this.chevronGoldMat;
    if (this.chevronSprite.material !== wantMat) this.chevronSprite.material = wantMat;
    this.chevronSprite.visible = true;
    this.chevronGlow.visible = true;

    const baseH = isBoss ? num(target.height, 160) + 40 : 92;
    const bob = Math.sin(t * (isBoss ? 2.6 : 3.3)) * (isBoss ? 8 : 6);
    this.chevronRoot.position.set(0, baseH + bob, 0);
    const cp = 0.5 + 0.5 * Math.sin(t * 4.2 + 0.8);
    const cs = (isBoss ? 84 : 56) * (1 + 0.035 * Math.sin(t * 4.2 + 0.8));
    this.chevronSprite.scale.set(cs, cs, 1);
    this.chevronGlow.scale.set(cs * 1.85, cs * 1.85, 1);
    this.chevronGlowMat.color.setHex(isBoss ? 0xff7a2a : 0xffcf5a);
    this.chevronGlowMat.opacity = (isBoss ? 0.3 : 0.22) + 0.09 * cp;
  }

  _updateBoss(t, boss, target, sdt) {
    if (!boss || typeof boss !== 'object' || !isNum(boss.x) || !isNum(boss.z) || !isNum(boss.radius) || boss.radius <= 0) {
      this.bossRoot.visible = false;
      this.bossRing.visible = false;
      this.exposedFeet.visible = false;
      this.exposedWaist.visible = false;
      for (let i = 0; i < SPARK_COUNT; i++) this.sparks[i].sprite.visible = false;
      this._bossWasActive = false;
      this._bossPhaseMix = 0;
      this._exposedK = 0;
      return;
    }
    const R = clamp(boss.radius, 12, 520);
    const exposed = !!boss.exposed;
    const phaseTarget = num(boss.phase, 1) >= 2 ? 1 : 0;

    if (!this._bossWasActive) {
      this._bossPhaseMix = phaseTarget;
      this._exposedK = exposed ? 1 : 0;
      this._bossWasActive = true;
    } else {
      this._bossPhaseMix = damp(this._bossPhaseMix, phaseTarget, 7, sdt);
      this._exposedK = damp(this._exposedK, exposed ? 1 : 0, 16, sdt);
    }
    const pm = this._bossPhaseMix;
    const k = this._exposedK;

    this.bossRoot.position.set(boss.x, 0, boss.z);
    this.bossRoot.visible = true;
    this.bossRing.visible = true;

    // Regular boss feet ring: violet in phase 1, amber-gold in phase 2.
    const spd = lerp(2.2, 3.4, pm);
    const pulse = 0.5 + 0.5 * Math.sin(t * spd);
    const base = R / BOSS_BASE_R;
    const amp = lerp(0.018, 0.028, pm);
    const rs = base * (1 + amp * Math.sin(t * spd));
    this.bossRing.scale.set(rs, 1, rs);

    const primary = this._colA.setHex(BOSS_VIOLET).lerp(this._colB.setHex(BOSS_GOLD), pm);
    this.bossHaloMat.color.copy(primary);
    this.bossMainMat.color.copy(primary);
    this.bossInnerMat.color.copy(primary).lerp(this._white, 0.35);
    this.bossAccentMat.color.copy(primary).lerp(this._white, 0.45);

    // When exposed, step the regular ring back so the lime-gold weak-point ring owns the feet.
    const dim = 1 - 0.45 * k;
    this.bossHaloMat.opacity = (0.09 + 0.05 * pulse) * (1 - 0.55 * k);
    this.bossMainMat.opacity = (lerp(0.7, 0.82, pm) + 0.18 * pulse) * dim;
    this.bossInnerMat.opacity = (0.26 + 0.12 * pulse) * (1 - 0.65 * k);
    this.bossAccentMat.opacity = (0.72 + 0.22 * pulse) * (1 - 0.8 * k);

    const spin = t * lerp(0.5, 0.85, pm);
    for (let i = 0; i < 6; i++) this.bossAccents[i].rotation.z = i * (TAU / 6) + spin;

    // Exposed weak point: intense gold-green feet rings, waist halo, orbiting sparks.
    const expOn = k > 0.012;
    this.exposedFeet.visible = expOn;
    this.exposedWaist.visible = expOn;
    let waistY = 0;

    if (expOn) {
      if (target && target.isBoss && isNum(target.height) && target.height > 0) {
        waistY = clamp(target.height * 0.46, 46, 170);
      } else {
        waistY = clamp(R * 0.62, 46, 150);
      }

      // Feet rings.
      const eSin = Math.sin(t * 8.5);
      const eScale = base * (1 + 0.035 * eSin);
      this.exposedFeet.scale.set(eScale, 1, eScale);
      const ep = 0.5 + 0.5 * eSin;
      this.exposedHaloMat.opacity = (0.1 + 0.045 * ep) * k;
      this.exposedMainMat.opacity = (0.86 + 0.14 * ep) * k;
      this.exposedCoreMat.opacity = (0.72 + 0.2 * ep) * k;
      this.exposedDashMat.opacity = (0.78 + 0.22 * (0.5 + 0.5 * Math.sin(t * 13))) * k;
      const dashSpin = t * 1.7;
      for (let i = 0; i < 8; i++) this.exposedDashes[i].rotation.z = i * (TAU / 8) + dashSpin;

      // Waist halo (radius ~0.72R, wrapped around the torso with a slight tilt).
      this.exposedWaist.position.y = waistY;
      this.exposedWaist.scale.setScalar(base);
      this.exposedWaist.rotation.x = 0.08;
      const wp = 0.5 + 0.5 * Math.sin(t * 8.5 + 1.0);
      this.exposedWaistHaloMat.opacity = (0.06 + 0.035 * wp) * k;
      this.exposedWaistMainMat.opacity = (0.55 + 0.2 * wp) * k;
      this.exposedWaistCoreMat.opacity = (0.44 + 0.22 * wp) * k;
      this.exposedWaistDashMat.opacity = (0.66 + 0.26 * wp) * k;
      const wSpin = t * 1.25;
      for (let i = 0; i < 4; i++) this.exposedWaistDashes[i].rotation.z = i * (TAU / 4) - wSpin;

      // Orbiting sparks.
      for (let i = 0; i < SPARK_COUNT; i++) {
        const s = this.sparks[i];
        s.sprite.visible = true;
        const ang = s.baseAng + t * s.speed;
        const rr = R * s.radiusK;
        const sy = s.waist
          ? waistY + s.yOff + Math.sin(t * 3.9 + s.phase) * s.yAmp
          : s.yOff + 6 + Math.sin(t * 3.3 + s.phase) * s.yAmp;
        s.sprite.position.set(Math.cos(ang) * rr, sy, Math.sin(ang) * rr);
        const tw = 0.5 + 0.5 * Math.sin(t * 11.5 + s.phase);
        const sc = s.size * (0.78 + 0.32 * tw) * (0.55 + 0.45 * k);
        s.sprite.scale.set(sc, sc, 1);
        s.mat.opacity = (0.62 + 0.33 * tw) * k;
      }
    } else {
      for (let i = 0; i < SPARK_COUNT; i++) this.sparks[i].sprite.visible = false;
    }
  }

  _updateAttack(t, attack) {
    const active = !!(
      attack && typeof attack === 'object'
      && isNum(attack.x) && isNum(attack.z)
      && isNum(attack.life) && attack.life > 0
      && isNum(attack.reach) && attack.reach > 0
      && isNum(attack.arc) && attack.arc > 0
    );
    if (!active) {
      this.attackRoot.visible = false;
      this.attackFill.visible = false;
      this.attackRim.visible = false;
      this.attackSideL.visible = false;
      this.attackSideR.visible = false;
      return;
    }
    const fade = attack.life > 1 ? 1 : attack.life;
    const reach = clamp(attack.reach, 1, 2200);
    const arc = clamp(attack.arc, 0.06, TAU);
    const angle = isNum(attack.angle) ? attack.angle : 0;
    const col = isNum(attack.color) ? attack.color : DEF_ATTACK_COLOR;

    this.attackRoot.position.set(attack.x, 0, attack.z);
    this.attackRoot.rotation.y = angle;
    this.attackRoot.visible = true;
    this.attackFill.visible = true;
    this.attackRim.visible = true;
    this.attackSideL.visible = true;
    this.attackSideR.visible = true;

    this.attackFill.scale.set(reach, 1, reach);
    this.attackRim.scale.set(reach, 1, reach);

    const half = arc * 0.5;
    this.attackPivotL.rotation.y = -half;
    this.attackPivotR.rotation.y = half;
    const sideLen = reach * 0.84;
    const sideCenter = reach * 0.56;
    this.attackSideL.position.set(0, 3.05, sideCenter);
    this.attackSideR.position.set(0, 3.05, sideCenter);
    this.attackSideL.scale.set(3.2, sideLen, 1);
    this.attackSideR.scale.set(3.2, sideLen, 1);

    if (Math.abs(arc - this._attackArc) > 1e-4) {
      writeSectorStrip(this.attackFill.geometry, 0.06, 1.0, arc);
      writeSectorStrip(this.attackRim.geometry, 0.935, 1.0, arc);
      this._attackArc = arc;
    }

    this.attackFillMat.color.setHex(col);
    this.attackRimMat.color.setHex(col).lerp(this._white, 0.55);
    this.attackSideMat.color.setHex(col).lerp(this._white, 0.22);

    // Subtle: low-alpha fill, brighter rim/side edges, everything fades with life.
    const shimmer = 0.5 + 0.5 * Math.sin(t * 18);
    this.attackFillMat.opacity = 0.125 * fade * (0.88 + 0.12 * Math.sin(t * 8 + 1.3));
    this.attackRimMat.opacity = 0.68 * fade * (0.86 + 0.14 * shimmer);
    this.attackSideMat.opacity = 0.38 * fade * (0.85 + 0.15 * shimmer);
  }

  _updatePulses(sdt) {
    for (let i = 0; i < PULSE_COUNT; i++) {
      const p = this.pulsePool[i];
      if (!p.active) {
        if (p.root.visible) p.root.visible = false;
        continue;
      }
      p.age += sdt;
      const u = p.age / PULSE_LIFE;
      if (u >= 1) {
        p.active = false;
        p.root.visible = false;
        continue;
      }
      const e = 1 - Math.pow(1 - u, 3); // easeOutCubic: snappy hit confirmation
      const r = PULSE_R0 + (PULSE_R1 - PULSE_R0) * e;
      const fade = 1 - u;
      p.root.visible = true;
      p.root.position.set(p.x, 2.7, p.z);
      p.ring.scale.set(r, r, 1);
      p.halo.scale.set(r, r, 1);
      p.ringMat.opacity = 0.95 * fade;
      p.haloMat.opacity = 0.16 * fade;
    }
  }

  /** Remove from scene and release every pooled geometry, material and owned texture. */
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    const geos = new Set();
    const mats = new Set();
    this.group.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material && o.material.isMaterial) mats.add(o.material);
    });
    for (const g of geos) { try { g.dispose(); } catch (_) { /* ignore */ } }
    for (const m of mats) { try { m.dispose(); } catch (_) { /* ignore */ } }
    try { this.chevronGoldTex.dispose(); } catch (_) { /* ignore */ }
    try { this.chevronBossTex.dispose(); } catch (_) { /* ignore */ }

    for (const p of this.pulsePool) {
      p.active = false;
      p.root.visible = false;
    }
    this.group.visible = false;
    if (this.group.parent) this.group.parent.remove(this.group);
  }
}
