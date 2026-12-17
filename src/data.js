// SATRIA AMUK — mechanical data (heroes, stages, enemies, bosses, upgrades).
// Flavor text lives in src/lore.js.

export const STAGE_W = 2200;
export const STAGE_H = 1400;

export const FIELD = { x0: 80, y0: 180, x1: 2120, y1: 1350 };

export const HEROES = {
  lodaya: {
    id: 'lodaya',
    name: 'LODAYA',
    role: 'POWER',
    roleLabel: 'TIPE KEKUATAN',
    color: '#e23b2e',
    color2: '#f6b93b',
    glow: '#ff6b3d',
    hp: 680,
    speed: 258,
    attackMult: 1.0,
    defense: 0.86,
    dashMax: 1,
    dashCooldown: 0.82,
    heavyCooldown: 1.02,
    stats: { atk: 92, spd: 62, rng: 48 },
    light: [
      {
        name: 'Cakar Kanan', dur: 0.27, cancel: 0.13, sfx: 'swing1',
        hits: [{ t: 0.085, type: 'arc', reach: 124, arc: 2.05, dmg: 34, knock: 150, hitstop: 0.03, sfx: 'hit1', fx: 'claw', sweep: 1 }],
      },
      {
        name: 'Cakar Kiri', dur: 0.27, cancel: 0.13, sfx: 'swing2',
        hits: [{ t: 0.085, type: 'arc', reach: 124, arc: 2.05, dmg: 34, knock: 165, hitstop: 0.03, sfx: 'hit2', fx: 'claw', sweep: -1 }],
      },
      {
        name: 'Hantaman Maung', dur: 0.32, cancel: 0.175, sfx: 'swing3', move: { type: 'lunge', dist: 46, t0: 0.05, t1: 0.16 },
        hits: [{ t: 0.12, type: 'arc', reach: 136, arc: 1.55, dmg: 44, knock: 360, hitstop: 0.045, sfx: 'hit2', fx: 'heavy', sweep: 1 }],
      },
      {
        name: 'Pusaran Maung', dur: 0.47, cancel: 0.35, sfx: 'swing3', move: { type: 'lunge', dist: 30, t0: 0.05, t1: 0.2 },
        hits: [{ t: 0.16, type: 'circle', reach: 155, dmg: 74, knock: 480, launch: 205, hitstop: 0.075, sfx: 'hitHeavy', fx: 'spin' }],
      },
    ],
    heavy: {
      name: 'Terjang Maung', dur: 0.58, cancel: 0.42, cooldown: 1.02, armor: true, sfx: 'swing3', fxKind: 'heavy',
      move: { type: 'dash', dist: 248, t0: 0.06, t1: 0.29 },
      hits: [
        { t: 0.10, type: 'line', reach: 150, width: 150, dmg: 92, knock: 680, launch: 290, guardBreak: true, hitstop: 0.07, sfx: 'hitHeavy', fx: 'heavy', heavy: true },
        { t: 0.24, type: 'line', reach: 150, width: 150, dmg: 84, knock: 650, launch: 260, guardBreak: true, hitstop: 0.06, sfx: 'hitHeavy', fx: 'heavy', heavy: true },
        { t: 0.33, type: 'circle', reach: 132, dmg: 58, knock: 480, launch: 120, guardBreak: true, hitstop: 0.05, sfx: 'hitHeavy', fx: 'spin', heavy: true },
      ],
    },
    ult: {
      name: 'LODAYA NGAMUK!', kicker: 'SERANGAN NGAMUK', dur: 2.35, music: 'ult', ticks: [
        { t: 0.48, type: 'circle', r: 265, dmg: 135, knock: 240, hitstop: 0.06, fx: 'roar' },
        { t: 0.78, type: 'line', len: 500, width: 240, dmg: 190, knock: 420, launch: 240, hitstop: 0.06, fx: 'pounce' },
        { t: 1.08, type: 'circle', r: 390, dmg: 210, knock: 380, launch: 180, hitstop: 0.06, fx: 'claws' },
        { t: 1.40, type: 'circle', r: 440, dmg: 270, knock: 620, launch: 330, hitstop: 0.09, fx: 'claws' },
        { t: 1.74, type: 'circle', r: 470, dmg: 420, knock: 850, launch: 380, hitstop: 0.11, fx: 'final' },
      ],
    },
  },

  kenari: {
    id: 'kenari',
    name: 'KENARI',
    role: 'SPEED',
    roleLabel: 'TIPE KECEPATAN',
    color: '#f0b429',
    color2: '#0f8a80',
    glow: '#ffd166',
    hp: 500,
    speed: 310,
    attackMult: 0.94,
    defense: 1.0,
    dashMax: 2,
    dashCooldown: 0.62,
    heavyCooldown: 0.84,
    stats: { atk: 72, spd: 96, rng: 82 },
    light: [
      {
        name: 'Keris Kilat', dur: 0.23, cancel: 0.115, sfx: 'swing1',
        hits: [
          { t: 0.07, type: 'arc', reach: 102, arc: 2.15, dmg: 25, knock: 90, hitstop: 0.02, sfx: 'hit1', fx: 'slash', sweep: 1 },
          { t: 0.075, type: 'projectile', kind: 'arrow', count: 1, spread: 0, speed: 1080, dmg: 26, pierce: 1, life: 0.42, radius: 11, knock: 90, sfx: 'arrow' },
        ],
      },
      {
        name: 'Tendangan Kenari', dur: 0.24, cancel: 0.12, sfx: 'swing2',
        hits: [
          { t: 0.08, type: 'arc', reach: 108, arc: 2.2, dmg: 27, knock: 130, hitstop: 0.02, sfx: 'hit2', fx: 'slash', sweep: -1 },
          { t: 0.085, type: 'projectile', kind: 'arrow', count: 2, spread: 0.13, speed: 1080, dmg: 24, pierce: 1, life: 0.42, radius: 11, knock: 90, sfx: 'arrow' },
        ],
      },
      {
        name: 'Putaran Surya', dur: 0.28, cancel: 0.15, sfx: 'swing3', move: { type: 'lunge', dist: 36, t0: 0.03, t1: 0.12 },
        hits: [{ t: 0.09, type: 'arc', reach: 130, arc: 2.45, dmg: 36, knock: 270, hitstop: 0.035, sfx: 'hit2', fx: 'kick', sweep: 1 }],
      },
      {
        name: 'Panah Surya', dur: 0.45, cancel: 0.33, sfx: 'shoot',
        hits: [{ t: 0.13, type: 'projectile', kind: 'sunArrow', count: 1, spread: 0, speed: 1280, dmg: 86, pierce: 6, life: 0.62, radius: 20, knock: 380, launch: 195, guardBreak: true, hitstop: 0.05, sfx: 'shoot', fx: 'sun' }],
      },
    ],
    heavy: {
      name: 'Hujan Panah', dur: 0.52, cancel: 0.38, cooldown: 0.84, sfx: 'shoot', fxKind: 'heavy',
      move: { type: 'dash', dist: -52, t0: 0.02, t1: 0.12 },
      hits: [
        { t: 0.12, type: 'projectile', kind: 'fireArrow', count: 5, spread: 0.145, speed: 960, dmg: 64, pierce: 2, life: 0.64, radius: 15, knock: 290, launch: 110, guardBreak: true, hitstop: 0.04, sfx: 'shoot', fx: 'fire', heavy: true },
      ],
    },
    ult: {
      name: 'SERIBU SURYA!', kicker: 'SERANGAN NGAMUK', dur: 2.4, music: 'ult', ticks: [
        { t: 0.46, type: 'circle', r: 440, dmg: 145, knock: 200, hitstop: 0.04, fx: 'rain' },
        { t: 0.62, type: 'line', len: 720, width: 250, dmg: 250, knock: 520, launch: 200, hitstop: 0.07, fx: 'phoenix' },
        { t: 0.72, type: 'circle', r: 440, dmg: 145, knock: 200, launch: 120, hitstop: 0.04, fx: 'rain' },
        { t: 0.98, type: 'circle', r: 450, dmg: 150, knock: 220, launch: 150, hitstop: 0.04, fx: 'rain' },
        { t: 1.24, type: 'circle', r: 455, dmg: 155, knock: 240, launch: 180, hitstop: 0.04, fx: 'rain' },
        { t: 1.50, type: 'circle', r: 465, dmg: 165, knock: 300, launch: 220, hitstop: 0.05, fx: 'rain' },
        { t: 1.86, type: 'circle', r: 490, dmg: 430, knock: 780, launch: 360, hitstop: 0.11, fx: 'final' },
      ],
    },
  },

  baruna: {
    id: 'baruna',
    name: 'BARUNA',
    role: 'TECHNIQUE',
    roleLabel: 'TIPE TEKNIK',
    color: '#27b6d9',
    color2: '#f2c14e',
    glow: '#7ff3ff',
    hp: 570,
    speed: 270,
    attackMult: 1.04,
    defense: 0.95,
    dashMax: 1,
    dashCooldown: 0.72,
    heavyCooldown: 0.94,
    stats: { atk: 84, spd: 70, rng: 100 },
    light: [
      {
        name: 'Tusukan Trisula', dur: 0.28, cancel: 0.145, sfx: 'swing1',
        hits: [{ t: 0.09, type: 'line', reach: 190, width: 84, dmg: 38, knock: 150, hitstop: 0.03, sfx: 'hit1', fx: 'thrust' }],
      },
      {
        name: 'Sapuan Ombak', dur: 0.30, cancel: 0.155, sfx: 'swing2',
        hits: [{ t: 0.11, type: 'arc', reach: 172, arc: 2.45, dmg: 38, knock: 210, hitstop: 0.03, sfx: 'hit2', fx: 'sweep', sweep: 1 }],
      },
      {
        name: 'Hantaman Karang', dur: 0.32, cancel: 0.17, sfx: 'swing3',
        hits: [{ t: 0.115, type: 'arc', reach: 162, arc: 1.65, dmg: 46, knock: 200, launch: 245, hitstop: 0.04, sfx: 'hit2', fx: 'uppercut', sweep: 1 }],
      },
      {
        name: 'Pusaran Baruna', dur: 0.48, cancel: 0.345, sfx: 'wave',
        hits: [{ t: 0.16, type: 'circle', reach: 188, dmg: 78, knock: 310, launch: 185, pull: 0.35, hitstop: 0.07, sfx: 'hitHeavy', fx: 'whirlpool' }],
      },
    ],
    heavy: {
      name: 'Sambaran Beliung', dur: 0.58, cancel: 0.4, cooldown: 0.94, sfx: 'wave', fxKind: 'heavy',
      hits: [
        { t: 0.13, type: 'arc', reach: 152, arc: 1.9, dmg: 55, knock: 240, hitstop: 0.04, sfx: 'hit2', fx: 'sweep', heavy: true },
        { t: 0.15, type: 'projectile', kind: 'waterWave', count: 1, spread: 0, speed: 850, dmg: 106, pierce: 99, life: 0.78, radius: 56, knock: 470, launch: 170, guardBreak: true, hitstop: 0.06, sfx: 'wave', fx: 'wave', heavy: true },
      ],
    },
    ult: {
      name: 'BARUNA MURKA!', kicker: 'SERANGAN NGAMUK', dur: 2.42, music: 'ult', ticks: [
        { t: 0.46, type: 'circle', r: 445, dmg: 170, knock: 240, hitstop: 0.04, fx: 'wave' },
        { t: 0.76, type: 'line', len: 640, width: 260, dmg: 235, knock: 460, launch: 190, hitstop: 0.06, fx: 'tsunami' },
        { t: 1.02, type: 'line', len: 460, width: 270, dmg: 185, knock: 360, launch: 190, reverse: true, hitstop: 0.05, fx: 'tsunami' },
        { t: 1.36, type: 'circle', r: 470, dmg: 220, knock: 330, launch: 220, hitstop: 0.06, fx: 'lightning' },
        { t: 1.74, type: 'circle', r: 500, dmg: 430, knock: 800, launch: 380, hitstop: 0.11, fx: 'final' },
      ],
    },
  },
};

export const HERO_ORDER = ['lodaya', 'kenari', 'baruna'];

export const ENEMY_TYPES = {
  tikus: { kind: 'tikus', hp: 78, speed: 138, radius: 20, height: 64, score: 12, windup: 0.58, dmg: 12, range: 82, arc: 1.45, recover: 0.55, knock: 300, coinChance: 0.085, healChance: 0.016, orbChance: 0.012, stagger: 0.2 },
  penjarah: { kind: 'penjarah', hp: 64, speed: 146, radius: 19, height: 70, score: 16, windup: 0.62, dmg: 13, range: 620, minRange: 220, recover: 0.6, coinChance: 0.11, healChance: 0.02, orbChance: 0.02, stagger: 0.2, projKind: 'amplop', projSpeed: 560, projRadius: 15 },
  perisai: { kind: 'perisai', hp: 215, speed: 88, radius: 27, height: 82, score: 30, windup: 0.74, dmg: 20, range: 98, arc: 1.5, recover: 0.8, knock: 340, coinChance: 0.22, healChance: 0.05, orbChance: 0.04, stagger: 0.16, shield: true },
};

export const BOSSES = {
  preman: { kind: 'preman', loreKey: 'preman', hp: 2600, speed: 158, radius: 42, height: 128, score: 900, name: 'PREMAN PASAR', title: 'Juragan Golok Kawasan' },
  taipan: { kind: 'taipan', loreKey: 'taipan', hp: 4500, speed: 148, radius: 42, height: 138, score: 1500, name: 'TAIPAN', title: 'Raja Peti Kemas & Utang' },
  koruptor: { kind: 'koruptor', loreKey: 'koruptor', hp: 5400, hp2: 7600, speed: 150, radius: 44, height: 160, score: 5000, name: 'SANG KORUPTOR', title: 'Musuh Terakhir Rakyat' },
};

export const STAGES = {
  1: {
    id: 1, no: 'MISI 01', name: 'PASAR REBUTAN', music: 'stage1', boss: 'preman',
    quota: 120, maxAlive: 54, initial: 40, spawnBatch: 14, spawnInterval: 1.35,
    combo: { tikus: 0.78, penjarah: 0.12, perisai: 0.10 },
    hpMult: 1.0, dmgMult: 1.0, tokenGap: 0.22, rangedGap: 0.6,
    destructibles: [
      { type: 'crate', x: 420, y: 430, hp: 55 }, { type: 'crate', x: 470, y: 470, hp: 55 },
      { type: 'barrel', x: 1740, y: 430, hp: 45 }, { type: 'barrel', x: 1790, y: 465, hp: 45 },
      { type: 'crate', x: 360, y: 1080, hp: 55 }, { type: 'barrel', x: 1830, y: 1100, hp: 45 },
      { type: 'crate', x: 1100, y: 360, hp: 55 }, { type: 'crate', x: 1155, y: 345, hp: 55 },
      { type: 'barrel', x: 620, y: 760, hp: 45 }, { type: 'crate', x: 1620, y: 760, hp: 55 },
    ],
  },
  2: {
    id: 2, no: 'MISI 02', name: 'DERMAGA LINTAH', music: 'stage2', boss: 'taipan',
    quota: 160, maxAlive: 60, initial: 44, spawnBatch: 15, spawnInterval: 1.25,
    combo: { tikus: 0.52, penjarah: 0.22, perisai: 0.26 },
    hpMult: 1.08, dmgMult: 1.08, tokenGap: 0.19, rangedGap: 0.55,
    destructibles: [
      { type: 'barrel', x: 380, y: 420, hp: 45 }, { type: 'barrel', x: 430, y: 445, hp: 45 },
      { type: 'crate', x: 1800, y: 430, hp: 55 }, { type: 'crate', x: 1850, y: 460, hp: 55 },
      { type: 'barrel', x: 420, y: 1110, hp: 45 }, { type: 'crate', x: 1780, y: 1120, hp: 55 },
      { type: 'barrel', x: 1070, y: 320, hp: 45 }, { type: 'crate', x: 1130, y: 335, hp: 55 },
      { type: 'crate', x: 660, y: 790, hp: 55 }, { type: 'barrel', x: 1570, y: 770, hp: 45 },
    ],
  },
  3: {
    id: 3, no: 'MISI 03', name: 'MENARA ANGGARAN', music: 'stage3', boss: 'koruptor',
    quota: 90, maxAlive: 48, initial: 38, spawnBatch: 13, spawnInterval: 1.2,
    combo: { tikus: 0.44, penjarah: 0.24, perisai: 0.32 },
    hpMult: 1.15, dmgMult: 1.15, tokenGap: 0.17, rangedGap: 0.5,
    destructibles: [
      { type: 'urn', x: 420, y: 420, hp: 50 }, { type: 'urn', x: 470, y: 460, hp: 50 },
      { type: 'urn', x: 1790, y: 430, hp: 50 }, { type: 'goldpile', x: 1830, y: 470, hp: 70 },
      { type: 'urn', x: 400, y: 1100, hp: 50 }, { type: 'goldpile', x: 1800, y: 1120, hp: 70 },
      { type: 'urn', x: 1080, y: 400, hp: 50 }, { type: 'urn', x: 1140, y: 400, hp: 50 },
      { type: 'goldpile', x: 700, y: 800, hp: 70 }, { type: 'urn', x: 1520, y: 790, hp: 50 },
    ],
  },
};

export const UPGRADE_IDS = ['dmg', 'hp', 'musou', 'dash', 'crit', 'regen', 'magnet', 'heavy'];

export const DEFAULT_MODS = {
  dmgMult: 1,
  hpMult: 1,
  musouGain: 1,
  dashCdMult: 1,
  critChance: 0.06,
  critMult: 1.65,
  activeRegen: 0,
  standbyRegen: 2.5,
  magnetRadius: 120,
  healMult: 1,
  heavyCdMult: 1,
  heavyDmgMult: 1,
  taken: [],
};

export function rollUpgrades(count = 3) {
  const pool = UPGRADE_IDS.filter((id) => !stateTaken.has(id));
  // rollUpgrades is called by main; stateTaken is managed via applyUpgrade tracking in main.
  return pool.slice(0, count);
}
const stateTaken = new Set();

export const PICKUP_TYPES = {
  coin: { color: '#ffd24a', radius: 11 },
  heal: { color: '#59e38c', radius: 14 },
  orb: { color: '#7ff3ff', radius: 13 },
};

export const CALLOUT_KILLS = ['BONCOS!', 'AMBYAR!', 'GEDEBUK!', 'TUMBANG!', 'KABUR TERUS!', 'JLEB!', 'WUSH!', 'GEBRAK!'];
