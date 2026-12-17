// SATRIA AMUK — app shell, menus, HUD & game loop.
import { Game3D } from './three/game3d.js';
import { Input } from './input.js';
import { TouchControls, isTouchCapable } from './touch.js';
import { SettingsPanel, loadSettings, saveSettings, effectiveQuality, touchEnabled, isMobileDevice } from './settings_panel.js';
import { TOUCH_COPY } from './mobile_copy.js';
import { audio } from './audio.js';
import { HEROES, HERO_ORDER, STAGES, STAGE_W, STAGE_H, UPGRADE_IDS } from './data.js';
import {
  LORE, HERO_LORE, ENEMY_LORE, BOSS_LORE, UPGRADES, CALLOUTS, RANKS, MOVE_CALLOUTS, TIPS,
} from './lore.js';
import { heroPortraitDataURL, heroFullDataURL } from './art_heroes.js';
import * as THREE from 'three';
import { createHero3D } from './three/models_heroes.js';
import { buildTitleScene } from './three/title_scene.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const fmtTime = (s) => {
  s = Math.max(0, Math.floor(s));
  const m = Math.floor(s / 60), ss = s % 60;
  return String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
};
const fmtNum = (n) => Math.round(n || 0).toLocaleString('id-ID');
const safeAudio = (method, ...args) => { try { if (audio[method]) return audio[method](...args); } catch (_) { /* ignore */ } };
const ensureAudio = () => { try { audio.init(); audio.unlock(); } catch (_) { /* ignore */ } };

const app = {
  screen: 'title',
  modal: null,
  runMode: 'campaign',
  selectedHero: 'lodaya',
  stage: 1,
  stageBossRush: false,
  storyMode: 'intro',
  storyIndex: 0,
  runStarted: false,
  paused: false,
  transitioning: false,
  upgradeChosen: false,
  stageStartStats: null,
  lastResult: null,
  currentUpgrades: [],
  howtoFromPause: false,
  lastQuip: '',
  lastEndMode: 'campaign',
  lastEndResult: null,
  settings: null,
  isTouch: false,
  touch: null,
  settingsPanel: null,
  rotateDismissed: false,
  touchHintShown: false,
  settingsFromPause: false,
  settingsClosedAt: -9999,
  _rotateShown: false,
};

let game = null;
let input = null;
let title3 = null;
const portraits = {};
const fullArts = {};
const D = {};
const hud = {
  activeId: null, ghostHp: 0, ghostId: null, bossGhost: 0, bossGhostId: null,
  lastPips: '', lastChips: '', lastBossKey: '', lastHudTimer: '', lastScore: '', lastCoins: '',
  lastObj: '', lastObjCount: '', lastObjPct: '', lastStageLabel: '', comboLast: -1, comboRankLast: '',
  overflowWarned: false, minimapT: 0,
};
const timers = { cutin: 0, bossCutin: 0, banner: 0, callout: 0, taunt: 0, hint: 0, toast: [] };
const menu = { canvas: null, ctx: null, w: 1, h: 1, dpr: 1, notes: [], lastT: 0 };

// ============================== BOOT ==============================
function boot() {
  menu.canvas = $('menu-canvas');
  app.settings = loadSettings();
  app.isTouch = touchEnabled(app.settings);
  document.body.classList.toggle('touch-mode', app.isTouch);
  const bootNote = document.querySelector('.boot-note'); if (bootNote && TOUCH_COPY.loading) bootNote.textContent = TOUCH_COPY.loading;
  resizeMenu();
  window.addEventListener('resize', () => {
    resizeMenu();
    updateRotateOverlay();
    if (window.innerWidth > window.innerHeight * 1.02) app.rotateDismissed = false;
  });
  window.addEventListener('orientationchange', () => setTimeout(() => {
    resizeMenu();
    if (window.innerWidth > window.innerHeight * 1.02) app.rotateDismissed = false;
    updateRotateOverlay();
  }, 140));

  // generate hero art data urls
  for (const id of HERO_ORDER) {
    try { portraits[id] = heroPortraitDataURL(id); } catch (e) { console.warn('portrait', id, e); portraits[id] = ''; }
    try { fullArts[id] = heroFullDataURL(id); } catch (e) { console.warn('full art', id, e); fullArts[id] = portraits[id]; }
  }

  $('title-tagline').textContent = LORE.tagline || 'Tiga Satria. Satu Nusantara. Nol Toleransi.';
  buildHeroCards();
  buildTeamCards();
  populateCredits();

  input = new Input($('game-canvas'));
  input.setGameActive(false);
  const hooks = makeHooks();
  const loreBundle = { LORE, HERO_LORE, ENEMY_LORE, BOSS_LORE, CALLOUTS, RANKS, MOVE_CALLOUTS, UPGRADES, TIPS };
  game = new Game3D($('game-canvas'), loreBundle, hooks);
  game.setInput(input);
  game.setQuality(effectiveQuality(app.settings), app.isTouch);
  try { app.touch = new TouchControls({ input, container: $('touch-controls') }); } catch (e) { console.warn('touch init', e); app.touch = null; }
  try {
    const spRoot = $('settings-panel');
    if (spRoot) app.settingsPanel = new SettingsPanel(spRoot, { audio, onClose: () => onSettingsClosed() });
  } catch (e) { console.warn('settings init', e); app.settingsPanel = null; }
  window.addEventListener('satria:settings', () => applySettings());
  applySettings(true);
  initTitle3D();

  wireEvents();
  selectHero('lodaya');
  setScreen('title');
  safeAudio('playMusic', 'menu');
  updateMuteButtons();
  // fade out boot splash once the 3D title has been created
  requestAnimationFrame(() => {
    const bs = $('boot-splash');
    if (bs) { bs.classList.add('done'); setTimeout(() => { if (bs.parentNode) bs.parentNode.removeChild(bs); }, 750); }
  });

  window.addEventListener('pointerdown', () => { ensureAudio(); }, { once: false, passive: true });
  window.addEventListener('keydown', () => { ensureAudio(); }, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && app.screen === 'game' && !app.paused && app.modal !== 'pause' && game.state === 'playing') openPause();
  });

  // expose for debugging / automated tests
  window.__satria = { app, get game() { return game; }, input, audio, hooks, get title3() { return title3; }, get touch() { return app.touch; }, get settingsPanel() { return app.settingsPanel; } };

  requestAnimationFrame(frame);
}


// ============================== MOBILE / SETTINGS HELPERS ==============================
function applySettings(silent = false) {
  try { app.settings = loadSettings(); } catch (e) { /* ignore */ }
  const s = app.settings || {};
  app.isTouch = typeof touchEnabled === 'function' ? touchEnabled(s) : (isTouchCapable() && s.touch !== 'off');
  document.body.classList.toggle('touch-mode', app.isTouch);
  if (game && game.setQuality) game.setQuality(effectiveQuality(s), app.isTouch);
  if (game) { game.shakeEnabled = s.shake !== false; if (s.shake === false) { try { game.cam.shake = 0; game.cam3.kick = 0; } catch (e) { /* ignore */ } } }
  try { if (audio && audio.setMuted) audio.setMuted(!!s.muted); } catch (e) { /* ignore */ }
  updateMuteButtons();
  if (app.settingsPanel && app.settingsPanel.refresh) { try { app.settingsPanel.refresh(); } catch (e) { /* ignore */ } }
  if (app.touch) { try { app.touch.setHaptics && app.touch.setHaptics(!!s.haptics); } catch (e) { /* ignore */ } }
  if (!silent) updateRotateOverlay();
}

function openSettingsPanel(fromPause = false) {
  if (!app.settingsPanel) return;
  app.settingsFromPause = !!(fromPause && app.screen === 'game' && app.paused);
  if (app.settingsFromPause) {
    const pn = $('screen-pause'); if (pn) pn.classList.remove('active');
    app.modal = null;
  }
  ensureAudio();
  app.settingsPanel.open();
}
function onSettingsClosed() {
  app.settingsClosedAt = performance.now();
  const backToPause = app.settingsFromPause;
  app.settingsFromPause = false;
  applySettings();
  if (backToPause && app.screen === 'game' && app.paused) openPauseModalOnly();
  updateRotateOverlay();
}

function isPortraitBlocked() {
  if (!app.isTouch || app.rotateDismissed) return false;
  return window.innerHeight > window.innerWidth * 1.02;
}
function updateRotateOverlay() {
  const el = $('rotate-overlay'); if (!el) return;
  const show = app.screen === 'game' && !app.paused && app.modal !== 'pause' && isPortraitBlocked();
  if (app._rotateShown === show) return;
  app._rotateShown = show;
  el.classList.toggle('show', show);
  el.setAttribute('aria-hidden', show ? 'false' : 'true');
}

// ============================== SCREEN MANAGEMENT ==============================
const MAIN_SCREENS = ['title', 'story', 'select', 'brief', 'upgrade', 'end'];
function setScreen(name) {
  app.screen = name;
  for (const s of MAIN_SCREENS) {
    const node = $('screen-' + s);
    if (node) node.classList.toggle('active', s === name);
  }
  for (const m of ['howto', 'credits', 'pause']) {
    const node = $('screen-' + m);
    if (node) node.classList.remove('active');
  }
  app.modal = null; app.howtoFromPause = false;
  const isGame = name === 'game';
  // overflow:hidden containers can still be scrolled programmatically/by focus; reset so the game layer sits at y=0
  $('app').scrollTop = 0;
  $('game-layer').classList.toggle('hidden', !isGame);
  $('hud').classList.toggle('hidden', !isGame);
  if (isGame) {
    requestAnimationFrame(() => game.resize());
    input.setGameActive(true);
  } else {
    input.setGameActive(false);
    $('hit-vignette').style.opacity = '0';
    $('lowhp-vignette').classList.remove('active');
    if (app.touch) { try { app.touch.setEnabled(false); } catch (e) { /* ignore */ } }
    app._touchOn = false;
  }
  updateRotateOverlay();
}

function withFade(fn) {
  if (app.transitioning) return;
  app.transitioning = true;
  const fade = $('fade-overlay');
  fade.classList.add('active');
  setTimeout(() => {
    try { fn(); } catch (e) { console.error(e); }
    setTimeout(() => { fade.classList.remove('active'); }, 40);
    setTimeout(() => { app.transitioning = false; }, 320);
  }, 230);
}

// ============================== TITLE 3D ==============================
function resizeMenu() {
  menu.w = window.innerWidth; menu.h = window.innerHeight;
  if (title3 && title3.renderer) {
    title3.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    title3.renderer.setSize(menu.w, menu.h, false);
    if (title3.camera) { title3.camera.aspect = menu.w / Math.max(1, menu.h); title3.camera.updateProjectionMatrix(); }
  }
}

function initTitle3D() {
  if (title3) return;
  try {
    const renderer = new THREE.WebGLRenderer({ canvas: menu.canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    const scene = new THREE.Scene();
    const meta = buildTitleScene(scene);
    if (meta.fog) scene.fog = new THREE.Fog(meta.fog.color, meta.fog.near, meta.fog.far);
    if (meta.background !== undefined) scene.background = new THREE.Color(meta.background);
    const cam = meta.camera || { fov: 40, position: [0, 150, 760], lookAt: [0, 120, 0] };
    const camera = new THREE.PerspectiveCamera(cam.fov || 40, 16 / 9, 5, 8000);
    const heroes = {};
    const slots = meta.heroSlots || {};
    for (const id of HERO_ORDER) {
      try {
        const rig = createHero3D(id);
        const slot = slots[id];
        if (slot) {
          const pos = slot.pos || slot.position || [0, 0, 0];
          rig.group.position.set(pos[0], pos[1], pos[2]);
          rig.group.rotation.y = slot.rotY !== undefined ? slot.rotY : (slot.rot !== undefined ? slot.rot : 0);
          if (slot.scale) rig.group.scale.setScalar(slot.scale);
        }
        scene.add(rig.group);
        heroes[id] = rig;
      } catch (e) { console.warn('title hero failed', id, e); }
    }
    title3 = { renderer, scene, camera, meta, heroes, baseFov: cam.fov || 40 };
    resizeMenu();
  } catch (e) {
    console.error('Title3D init failed', e);
    title3 = null;
  }
}

function drawTitle3D(dt, t) {
  if (!title3) return;
  const { renderer, scene, camera, meta, heroes } = title3;
  const W = window.innerWidth, H = Math.max(1, window.innerHeight);
  const camDef = meta.camera || { fov: 40, position: [0, 150, 760], lookAt: [0, 120, 0] };
  camera.aspect = W / H; camera.fov = title3.baseFov || 40; camera.updateProjectionMatrix();
  const bp = camDef.position, bl = camDef.lookAt;
  const px = input && input.mouse ? (input.mouse.x / Math.max(1, W) - 0.5) : 0;
  camera.position.set(bp[0] + Math.sin(t * 0.16) * 12 + px * 24, bp[1] + Math.sin(t * 0.21) * 6, bp[2] + Math.sin(t * 0.11) * 8);
  camera.lookAt(bl[0] + px * 9, bl[1] + Math.sin(t * 0.17) * 4, bl[2]);
  if (meta.update) { try { meta.update(dt, t); } catch (e) { /* ignore */ } }
  let i = 0;
  for (const id of Object.keys(heroes)) {
    const rig = heroes[id];
    try { rig.update({ state: 'idle', t, time: t + i * 1.7, moveT: 0 }, dt, t + i * 1.7); } catch (e) { /* ignore */ }
    i++;
  }
  renderer.render(scene, camera);
}

// ============================== HERO SELECT ==============================
function buildHeroCards() {
  const wrap = $('hero-cards');
  wrap.innerHTML = '';
  for (const id of HERO_ORDER) {
    const h = HEROES[id], hl = HERO_LORE[id];
    const moves = hl.moves || {};
    const card = document.createElement('article');
    card.className = 'hero-card';
    card.dataset.hero = id;
    card.style.setProperty('--hero-color', h.color);
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `Pilih ${hl.name}`);
    card.innerHTML = `
      <div class="hc-top"><span class="hc-type">${hl.role}</span><span class="hc-role">${hl.roleLabel}</span></div>
      <div class="hc-art"><div class="hc-glow"></div><img class="hc-full" src="${fullArts[id] || ''}" alt="${hl.name}" draggable="false"></div>
      <div class="hc-info">
        <div class="hc-name-row"><h3>${hl.name}</h3><img class="hc-portrait" src="${portraits[id] || ''}" alt="" draggable="false"></div>
        <div class="hc-alias">${hl.alias}</div>
        <p class="hc-quote">“${hl.quote}”</p>
        <div class="hc-stats">
          <div class="hc-stat"><span>ATK</span><div class="stat-track"><div class="stat-fill" style="width:${h.stats.atk}%"></div></div></div>
          <div class="hc-stat"><span>SPD</span><div class="stat-track"><div class="stat-fill" style="width:${h.stats.spd}%"></div></div></div>
          <div class="hc-stat"><span>JANGKAUAN</span><div class="stat-track"><div class="stat-fill" style="width:${h.stats.rng}%"></div></div></div>
        </div>
        <ul class="hc-moves">
          <li><b>COMBO</b><span>${(moves.light && moves.light.name) || 'Combo Ringan'}</span></li>
          <li><b>BERAT</b><span>${(moves.heavy && moves.heavy.name) || ''}</span></li>
          <li><b>NGAMUK</b><span>${(moves.ult && moves.ult.name) || ''}</span></li>
          <li><b>PASIF</b><span>${(moves.passive && moves.passive.name) || ''}</span></li>
        </ul>
      </div>
      <div class="hc-select-tag">✓ DIPILIH</div>`;
    card.addEventListener('click', () => { selectHero(id); safeAudio('sfx', 'uiClick'); });
    card.addEventListener('dblclick', () => { selectHero(id); onDeploy(); });
    card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectHero(id); onDeploy(); } });
    wrap.appendChild(card);
  }
}

function selectHero(id) {
  if (!HEROES[id]) return;
  app.selectedHero = id;
  document.querySelectorAll('.hero-card').forEach((c) => c.classList.toggle('selected', c.dataset.hero === id));
}

function updateSelectForMode() {
  const label = $('btn-deploy').querySelector('.btn-label');
  if (app.runMode === 'bossrush') label.textContent = 'GASKEUN! LAWAN KORUPTOR';
  else if (app.runStarted && app.stage > 1) label.textContent = `LANJUT MISI ${app.stage}`;
  else label.textContent = 'GASKEUN! MULAI MISI 1';
}

// ============================== STORY ==============================
const STORY_STAMPS = [
  { stamp: 'NUSANTARA 2099', quote: 'Kota seribu janji, tagihan seribu rupa.' },
  { stamp: 'RETAKAN LANGIT!', quote: 'Harga naik. Kesabaran turun.' },
  { stamp: 'CUKUP.', quote: 'Tiga roh bangun dari jeritan rakyat.' },
  { stamp: 'JAGAT SATRIA', quote: '“Mulai sekarang, yang bocor bukan cuma anggaran.”' },
  { stamp: 'GEBRAK!', quote: 'Tiga satria. Satu Nusantara. Nol toleransi.' },
];

function openStory() {
  app.storyMode = 'intro'; app.storyIndex = 0;
  $('story-dots').innerHTML = LORE.intro.map((_, i) => `<span class="dot${i === 0 ? ' active' : ''}" data-i="${i}"></span>`).join('');
  $('story-dots').querySelectorAll('.dot').forEach((d) => d.addEventListener('click', () => { app.storyIndex = +d.dataset.i; renderStory(); safeAudio('sfx', 'uiClick'); }));
  renderStory();
  setScreen('story');
  safeAudio('playMusic', 'menu');
}

function renderStory() {
  const i = app.storyIndex, p = LORE.intro[i] || {};
  const st = STORY_STAMPS[i] || STORY_STAMPS[0];
  $('story-art').dataset.panel = String(i);
  $('story-stamp').textContent = st.stamp;
  $('story-num').textContent = String(i + 1).padStart(2, '0');
  $('story-kicker').textContent = p.kicker || '';
  $('story-title').textContent = p.title || '';
  $('story-text').textContent = p.text || '';
  $('story-quote').textContent = st.quote;
  $('story-dots').querySelectorAll('.dot').forEach((d, k) => d.classList.toggle('active', k === i));
  $('btn-story-prev').style.visibility = i === 0 ? 'hidden' : 'visible';
  const last = i >= LORE.intro.length - 1;
  $('btn-story-next').innerHTML = last ? 'PILIH SATRIA <span aria-hidden="true">▶</span>' : 'LANJUT <span aria-hidden="true">▶</span>';
}

function storyNext() {
  if (app.storyIndex >= LORE.intro.length - 1) { finishStory(); return; }
  app.storyIndex++;
  renderStory();
  safeAudio('sfx', 'uiClick');
}
function storyPrev() { if (app.storyIndex > 0) { app.storyIndex--; renderStory(); safeAudio('sfx', 'uiBack'); } }
function finishStory() {
  safeAudio('sfx', 'confirm');
  app.runMode = 'campaign'; app.runStarted = false;
  withFade(() => { updateSelectForMode(); setScreen('select'); safeAudio('playMusic', 'menu'); });
}

// ============================== BRIEF / UPGRADE / END ==============================
function openBrief(stageId) {
  app.stage = stageId;
  const st = STAGES[stageId], b = LORE.stageBrief[stageId] || {};
  $('brief-no').textContent = b.no || st.no;
  $('brief-location').textContent = b.location || '';
  $('brief-time').textContent = b.time || '';
  $('brief-name').textContent = b.name || st.name;
  $('brief-text').textContent = b.text || '';
  $('brief-objective').textContent = b.objective || '';
  $('brief-tips').innerHTML = (b.tips || []).map((t) => `<li>${t}</li>`).join('');
  const label = $('btn-mission-go').querySelector('.btn-label');
  label.textContent = stageId === 1 && !app.runStarted ? 'GEBRAK!' : 'LANJUT GEBRAK!';
  updateSelectForMode();
  setScreen('brief');
  safeAudio('playMusic', 'menu');
}

function showUpgrade(result, nextStageId) {
  app.lastResult = result;
  app.upgradeChosen = false;
  const b = LORE.stageBrief[result.stageId] || {};
  $('upgrade-kicker').textContent = `${b.no || 'MISI'} SELESAI · ${b.name || ''} AMAN`;
  const avail = UPGRADE_IDS.filter((id) => !game.mods.taken.includes(id));
  // shuffle
  for (let i = avail.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [avail[i], avail[j]] = [avail[j], avail[i]]; }
  const chosen = avail.slice(0, 3);
  app.currentUpgrades = chosen;
  const colors = ['#f6b93b', '#17b8b0', '#e23b2e'];
  const wrap = $('upgrade-cards');
  wrap.innerHTML = chosen.map((id, i) => {
    const u = UPGRADES.find((x) => x.id === id) || { name: id, desc: '', flavor: '', icon: '★' };
    return `<button class="upgrade-card" data-id="${id}" style="--upgrade-c:${colors[i % 3]}">
      <div class="uc-rarity">BERKAH NUSANTARA</div>
      <div class="uc-icon">${u.icon || '★'}</div>
      <h3>${u.name}</h3>
      <p class="uc-desc">${u.desc}</p>
      <p class="uc-flavor">“${u.flavor || ''}”</p>
      <span class="uc-pick">PILIH BERKAH ▶</span>
    </button>`;
  }).join('');
  wrap.querySelectorAll('.upgrade-card').forEach((btn) => btn.addEventListener('click', () => chooseUpgrade(btn, nextStageId)));
  setScreen('upgrade');
  safeAudio('playMusic', 'menu');
  safeAudio('sfx', 'rankUp', { volume: 0.7 });
}

function chooseUpgrade(btn, nextStageId) {
  if (app.upgradeChosen) return;
  app.upgradeChosen = true;
  const id = btn.dataset.id;
  game.applyUpgrade(id);
  btn.classList.add('chosen');
  $('upgrade-cards').querySelectorAll('.upgrade-card').forEach((b) => { if (b !== btn) { b.classList.add('dimmed'); b.disabled = true; } });
  safeAudio('sfx', 'confirm');
  refreshBuffChips();
  setTimeout(() => {
    app.upgradeChosen = false;
    app.stage = nextStageId;
    withFade(() => openBrief(nextStageId));
  }, 720);
}

function statTile(label, value) { return `<div class="stat-tile"><span>${label}</span><b>${value}</b></div>`; }

function showEnding(result) {
  app.lastEndMode = result.mode || 'campaign';
  app.lastEndResult = result;
  const screen = $('screen-end');
  screen.classList.remove('defeat');
  $('end-rank').style.display = '';
  const s = result.stats;
  const ending = LORE.ending;
  const isBossRush = app.lastEndMode === 'bossrush';
  $('end-kicker').textContent = isBossRush ? 'BOSS RUSH SELESAI' : (ending.kicker || 'OPERASI SELESAI');
  $('end-title').textContent = isBossRush ? (BOSS_LORE.koruptor.defeatedBanner || 'KORUPTOR TUMBANG!') : (ending.title || 'KORUPTOR TUMBANG!');
  $('end-subtitle').textContent = isBossRush
    ? 'Satu lawan satu, tanpa bala bantuan. Sang Koruptor kini menunggu jadwal sidang — sambil membereskan berkasnya sendiri.'
    : (ending.text || '');
  const rk = (result.ranks && result.ranks.key) || 'A';
  const rl = RANKS[rk] || { label: 'PEJUANG RAKYAT', quote: '' };
  $('end-rank-letter').textContent = rk;
  $('end-rank-label').textContent = rl.label;
  $('end-rank-quote').textContent = `“${rl.quote}”`;
  $('end-stats').innerHTML = [
    statTile('WAKTU', fmtTime(s.time)),
    statTile('SKOR GEBRAKAN', fmtNum(s.score)),
    statTile('TUMBANG', fmtNum(s.kills)),
    statTile('COMBO MAKS', fmtNum(s.maxCombo) + ' HIT'),
    statTile('DUIT RAKYAT', fmtNum(s.coins)),
    statTile('DAMAGE DITERIMA', fmtNum(Math.round(s.damageTaken))),
  ].join('');
  const epi = isBossRush
    ? ['Koruptor tumbang lebih cepat dari janji kampanye. Rakyat menuntut es teh gratis untuk semua.', 'Coba juga Operasi Gebrak lengkap dari Pasar Rebutan sampai Menara Anggaran — dengan tiga misi, tiga bos, dan satu epilog legendaris.']
    : (ending.epilogue || []);
  $('end-epilogue').innerHTML = epi.map((p) => `<p>${p}</p>`).join('');
  $('btn-end-next').querySelector('.btn-label').textContent = isBossRush ? 'TANTANG ULANG' : 'MAINKAN LAGI';
  setScreen('end');
  safeAudio('playMusic', 'victory');
  safeAudio('sfx', 'confirm');
}

function showDefeat(result) {
  app.lastEndMode = result.mode || 'campaign';
  app.lastEndResult = result;
  const screen = $('screen-end');
  screen.classList.add('defeat');
  $('end-rank').style.display = 'none';
  const s = result.stats;
  $('end-kicker').textContent = 'OPERASI GAGAL';
  $('end-title').textContent = 'TUMBANG DULU, BRO!';
  $('end-subtitle').textContent = 'Belum rezeki. Tikus-tikus itu masih berkeliaran di sana — isi ulang es teh, tarik napas, lalu gebrak lagi.';
  $('end-stats').innerHTML = [
    statTile('WAKTU', fmtTime(s.time)),
    statTile('SKOR GEBRAKAN', fmtNum(s.score)),
    statTile('TUMBANG', fmtNum(s.kills)),
    statTile('COMBO MAKS', fmtNum(s.maxCombo) + ' HIT'),
    statTile('DUIT RAKYAT', fmtNum(s.coins)),
    statTile('DAMAGE DITERIMA', fmtNum(Math.round(s.damageTaken))),
  ].join('');
  const tips = [];
  const pool = (TIPS || []).slice();
  while (tips.length < 2 && pool.length) tips.push(pool.splice((Math.random() * pool.length) | 0, 1)[0]);
  $('end-epilogue').innerHTML = `<p><b>Tips sebelum coba lagi:</b> ${tips.join(' ')}</p>`;
  $('btn-end-next').querySelector('.btn-label').textContent = 'COBA LAGI';
  setScreen('end');
  safeAudio('playMusic', 'none');
  safeAudio('sfx', 'gameover');
}

// ============================== CREDITS ==============================
function populateCredits() {
  $('credits-lines').innerHTML = (LORE.credits.lines || []).map((l) => `<p>${l}</p>`).join('');
  $('credits-disclaimer').textContent = LORE.credits.disclaimer || '';
}

// ============================== MODALS / PAUSE ==============================
function openModal(name) {
  closeModalSilent();
  const node = $('screen-' + name);
  if (node) { node.classList.add('active'); app.modal = name; }
  safeAudio('sfx', 'uiClick');
}
function closeModalSilent() {
  for (const m of ['howto', 'credits', 'pause']) {
    const node = $('screen-' + m);
    if (node) node.classList.remove('active');
  }
  app.modal = null;
}
function closeModal(name) {
  if (app.modal !== name) return;
  safeAudio('sfx', 'uiBack');
  if (name === 'pause') { resumeGame(); return; }
  if (name === 'howto' && app.howtoFromPause) {
    app.howtoFromPause = false;
    $('screen-howto').classList.remove('active');
    app.modal = null;
    openPauseModalOnly();
    return;
  }
  closeModalSilent();
}

function openPause() {
  if (app.screen !== 'game' || app.paused || app.modal || game.state !== 'playing') return;
  app.paused = true;
  input.setGameActive(false);
  fillPauseStats();
  openPauseModalOnly();
  safeAudio('sfx', 'uiClick');
}
function openPauseModalOnly() {
  closeModalSilent();
  $('screen-pause').classList.add('active');
  app.modal = 'pause';
}
function fillPauseStats() {
  const b = LORE.stageBrief[game.stageId] || {};
  const total = app.runMode === 'bossrush' ? 1 : 3;
  const stageNo = app.runMode === 'bossrush' ? 'BOSS RUSH' : `${String(game.stageId).padStart(2, '0')} / 0${total}`;
  $('pause-stats').innerHTML = `
    <div><span>MISI</span><b>${stageNo}${app.runMode === 'bossrush' ? '' : ' · ' + (b.name || '')}</b></div>
    <div><span>TUMBANG</span><b>${fmtNum(game.stats.kills)}</b></div>
    <div><span>SKOR</span><b>${fmtNum(game.stats.score)}</b></div>`;
}
function resumeGame() {
  closeModalSilent();
  app.paused = false; app.howtoFromPause = false;
  input.setGameActive(true);
  safeAudio('sfx', 'uiClick');
}

// ============================== STAGE LAUNCH / RETRY ==============================
function resetHudRuntime() {
  hud.activeId = null; hud.ghostId = null; hud.ghostHp = 0; hud.bossGhostId = null; hud.bossGhost = 0;
  hud.lastChips = ''; hud.lastPips = ''; hud.lastBossKey = ''; hud.lastStageLabel = ''; hud.lastObj = '';
  hud.lastObjCount = ''; hud.lastObjPct = ''; hud.lastHudTimer = ''; hud.lastScore = ''; hud.lastCoins = '';
  hud.comboLast = -1; hud.comboRankLast = '';
  $('toast-stack').innerHTML = '';
  clearCutins();
  refreshBuffChips();
}

function launchStage(stageId, opts = {}) {
  const { bossRush = false, healMode = 'none' } = opts;
  app.stage = stageId; app.stageBossRush = bossRush; app.paused = false; app.runStarted = true;
  app.stageStartStats = { ...game.stats };
  hideModals();
  resetHudRuntime();
  setScreen('game');
  game.startStage(stageId, { bossRush, healMode });
  // stage label
  const b = LORE.stageBrief[stageId] || {};
  $('hud-stage-label').textContent = `${b.no || 'MISI'} · ${b.name || ''}`;
  // control hint auto-fade
  clearTimeout(timers.hint);
  $('control-hint').classList.remove('fade');
  timers.hint = setTimeout(() => $('control-hint').classList.add('fade'), 6500);
  updateRotateOverlay();
  if (app.isTouch && !app.touchHintShown) {
    app.touchHintShown = true;
    setTimeout(() => toast(TOUCH_COPY.firstHint || 'Joystick kiri buat jalan · tombol kanan buat gebrak!', 'gold'), 2400);
    setTimeout(() => toast(TOUCH_COPY.hintHeavy || 'Tahan tombol GEBRAK buat kombo otomatis. BERAT nembus tameng.', 'gold'), 9000);
  }
}

function hideModals() { closeModalSilent(); }

function startCampaignFromBrief() {
  if (app.runMode === 'bossrush') { startBossRush(); return; }
  if (!app.runStarted) {
    game.startRun(app.selectedHero, 'campaign');
    app.runStarted = true;
    app.stage = 1;
    launchStage(1, { healMode: 'none' });
  } else {
    const nextStage = app.stage || 1;
    launchStage(nextStage, { healMode: nextStage > 1 ? 'between' : 'none' });
  }
}

function startBossRush() {
  app.runMode = 'bossrush'; app.runStarted = true; app.stage = 3;
  game.startRun(app.selectedHero, 'bossrush');
  launchStage(3, { bossRush: true, healMode: 'none' });
}

// ============================== HOOKS ==============================
function showStageBanner(kicker, name, sub, dur = 2000) {
  const el = $('stage-banner');
  $('sb-kicker').textContent = kicker || '';
  $('sb-name').textContent = name || '';
  $('sb-sub').textContent = sub || '';
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(timers.banner);
  timers.banner = setTimeout(() => el.classList.remove('show'), dur + 50);
}
function showBossCutin({ kicker, name, title, quote }) {
  const el = $('boss-cutin');
  $('boss-cutin-kicker').textContent = kicker || 'MUSUH BESAR MUNCUL';
  $('boss-cutin-name').textContent = name || '';
  $('boss-cutin-title').textContent = title || '';
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(timers.bossCutin);
  timers.bossCutin = setTimeout(() => el.classList.remove('show'), 780);
  if (quote) {
    clearTimeout(timers.bossSpawnTaunt);
    timers.bossSpawnTaunt = setTimeout(() => {
      if (game && game.boss && !game.boss.dead && game.state === 'playing') showTaunt(quote, 3300);
    }, 980);
  }
}
function showUltCutin(heroId, name, quote) {
  const el = $('ult-cutin');
  el.style.setProperty('--cut-color', HEROES[heroId].color);
  $('ult-name').textContent = name || '';
  $('ult-quote').textContent = quote || '';
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(timers.cutin);
  timers.cutin = setTimeout(() => el.classList.remove('show'), 780);
}
function showComboCallout(text) {
  const el = $('combo-callout');
  el.textContent = text || '';
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(timers.callout);
  timers.callout = setTimeout(() => el.classList.remove('show'), 1300);
}
function showTaunt(text, dur = 3200) {
  if (!text) return;
  const el = $('boss-taunt');
  $('boss-taunt-text').textContent = `“${text}”`;
  el.classList.add('show');
  clearTimeout(timers.taunt);
  timers.taunt = setTimeout(() => el.classList.remove('show'), dur);
}
function toast(text, kind = '') {
  if (!text) return;
  const stack = $('toast-stack');
  const div = document.createElement('div');
  div.className = 'toast' + (kind ? ' ' + kind : '');
  div.textContent = text;
  stack.appendChild(div);
  while (stack.children.length > 3) stack.removeChild(stack.firstChild);
  setTimeout(() => { if (div.parentNode) div.parentNode.removeChild(div); }, 2050);
}
function clearCutins() {
  clearTimeout(timers.cutin); clearTimeout(timers.bossCutin); clearTimeout(timers.banner); clearTimeout(timers.callout); clearTimeout(timers.taunt);
  for (const id of ['ult-cutin', 'boss-cutin', 'stage-banner']) { const n = $(id); if (n) n.classList.remove('show'); }
  const ct = $('combo-callout'); if (ct) ct.classList.remove('show');
  const bt = $('boss-taunt'); if (bt) bt.classList.remove('show');
  const cb = $('combo-box'); if (cb) cb.classList.add('idle');
}
function refreshBuffChips() {
  if (!game) return;
  const key = game.mods.taken.join(',');
  if (key === hud.lastChips) return;
  hud.lastChips = key;
  $('buff-chips').innerHTML = game.mods.taken.map((id) => {
    const u = UPGRADES.find((x) => x.id === id);
    return u ? `<span>${u.icon || '★'} ${u.name}</span>` : '';
  }).join('');
}

function makeHooks() {
  return {
    onStageStart({ stage, stageId, bossRush }) {
      const b = LORE.stageBrief[stageId] || {};
      const kicker = bossRush ? 'BOSS RUSH' : (b.no || stage.no);
      const name = b.name || stage.name;
      const sub = bossRush ? 'SATU LAWAN SATU: SANG KORUPTOR' : 'GEBRAK SEMUA!';
      setTimeout(() => showStageBanner(kicker, name, sub), bossRush ? 50 : 60);
      resetHudRuntime();
      $('hud-stage-label').textContent = `${b.no || stage.no} · ${name}`;
    },
    onBossSpawn({ boss, rush }) {
      const bl = BOSS_LORE[boss.loreKey] || {};
      showBossCutin({
        kicker: rush ? 'BOSS RUSH · MUSUH TERAKHIR' : 'MUSUH BESAR MUNCUL',
        name: bl.name || boss.name, title: bl.title || boss.title, quote: bl.intro || '',
      });
      hud.bossGhost = boss.hp; hud.bossGhostId = boss;
    },
    onBossPhase2({ boss }) {
      const bl = BOSS_LORE.koruptor || {};
      showBossCutin({ kicker: 'FASE 2 · TRANSFORMASI', name: bl.phase2Name || boss.name, title: bl.phase2Title || boss.title, quote: bl.phase2 || '' });
      hud.bossGhost = boss.hp; hud.bossGhostId = boss;
      setTimeout(() => {
        if (!game || !game.boss || game.boss.phase !== 2) return;
        const lines = bl.phase2Lines || [];
        if (lines.length) showTaunt(pick(lines), 3600);
      }, 1200);
    },
    onBossEnrage({ boss }) {
      const bl = BOSS_LORE[boss.loreKey] || {};
      if (bl.phase2) showTaunt(bl.phase2, 3200);
      toast(`${bl.name || boss.name} MENGAMUK!`, 'bad');
    },
    onCoreExposed() { toast('INTI KORUPSI TERBUKA — SERANG SEKARANG!', 'gold'); },
    onBossDefeated({ boss, final }) {
      const bl = BOSS_LORE[boss.loreKey] || {};
      const name = boss.loreKey === 'koruptor' ? (bl.defeatedBanner || 'KORUPTOR TUMBANG!') : (bl.name || boss.name) + ' TUMBANG!';
      const sub = pick((CALLOUTS.bossDefeated || ['GEBRAKAN BERHASIL!']).filter((x) => !x.includes(boss.name || '###'))) || pick(CALLOUTS.bossDefeated || ['GEBRAKAN BERHASIL!']);
      setTimeout(() => showStageBanner(final ? 'OPERASI SELESAI' : 'BOSS TUMBANG', name, sub, 2000), 120);
    },
    onComboTier({ rank, text }) { showComboCallout(text); },
    onKillStreak({ combo }) { showComboCallout(`BONCOS ${combo}!`); },
    onKillQuip({ x, y }) {
      const list = (CALLOUTS.killQuips || ['BONCOS!']).filter((q) => q !== app.lastQuip);
      const q = pick(list);
      app.lastQuip = q;
      game.addFloater(x, y - 92, q, '#ffcf5c', { life: 0.78, size: 21, rise: 36 });
    },
    onUlt({ heroId, quote }) {
      const name = (MOVE_CALLOUTS[heroId] && MOVE_CALLOUTS[heroId].ult) || HEROES[heroId].ult.name;
      showUltCutin(heroId, name, quote);
    },
    onSwitch({ prev, next, forced }) {
      hud.ghostId = null;
      if (forced) toast(`${(HERO_LORE[next] && HERO_LORE[next].name) || next} MASUK GANTIKAN!`, 'gold');
      refreshBuffChips();
    },
    onPlayerDown({ heroId }) {
      toast(`${(HERO_LORE[heroId] && HERO_LORE[heroId].name) || heroId} TUMBANG!`, 'bad');
    },
    onMusouReady({ heroId }) {
      safeAudio('sfx', 'ultReady');
      toast(`NGAMUK SIAP! Tekan Q — ${(HERO_LORE[heroId] && HERO_LORE[heroId].name) || ''}`, 'gold');
    },
    onDenied(reason) {
      const msgs = {
        ult: 'Gauge NGAMUK belum penuh!',
        dash: 'Dash masih cooldown!',
        switchCd: 'Tunggu sebentar sebelum ganti satria!',
        switchDown: 'Satria itu sudah tumbang!',
      };
      if (msgs[reason]) { toast(msgs[reason], 'bad'); safeAudio('sfx', 'uiBack', { volume: 0.5 }); }
    },
    onHurt({ dmg }) {
      const v = clamp(0.5 + dmg / 80, 0.45, 0.95);
      $('hit-vignette').style.opacity = v.toFixed(2);
    },
    onDefeat() { /* stage end hook follows after the slow-mo beat */ },
    onStageEnd(result) {
      app.paused = false;
      input.setGameActive(false);
      clearCutins();
      app.lastEndResult = result;
      if (result.victory) {
        if (result.final) {
          withFade(() => showEnding(result));
        } else {
          withFade(() => showUpgrade(result, result.stageId + 1));
        }
      } else {
        withFade(() => showDefeat(result));
      }
    },
  };
}

// ============================== TEAM CARDS ==============================
function buildTeamCards() {
  const wrap = $('team-cards');
  wrap.innerHTML = '';
  HERO_ORDER.forEach((id, i) => {
    const hl = HERO_LORE[id], h = HEROES[id];
    const div = document.createElement('div');
    div.className = 'team-card';
    div.dataset.hero = id;
    div.style.setProperty('--hero-color', h.color);
    div.innerHTML = `<span class="tc-key">${i + 1}</span><img class="tc-portrait" src="${portraits[id] || ''}" alt="" draggable="false"><div class="tc-info"><b>${hl.name}</b><div class="tc-hp"><div class="tc-hp-fill" style="width:100%"></div></div></div><span class="tc-state">AKTIF</span>`;
    div.setAttribute('role', 'button');
    div.setAttribute('tabindex', '0');
    div.setAttribute('aria-label', `Ganti ke ${hl.name}`);
    const switchToThis = () => {
      if (!input) return;
      if (app.screen === 'game' && !app.paused && !app.modal) {
        input.virtualPress('Digit' + (i + 1));
        safeAudio('sfx', 'uiClick', { volume: 0.4 });
      }
    };
    div.addEventListener('click', switchToThis);
    div.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); switchToThis(); } });
    wrap.appendChild(div);
  });
}

// ============================== HUD UPDATE ==============================
function setText(node, value) {
  if (!node) return;
  if (node.__t !== value) { node.__t = value; node.textContent = value; }
}
function setWidth(node, pct) {
  if (!node) return;
  const v = clamp(pct, 0, 100).toFixed(1) + '%';
  if (node.__w !== v) { node.__w = v; node.style.width = v; }
}
function setHeight(node, pct) {
  if (!node) return;
  const v = clamp(pct, 0, 100).toFixed(1) + '%';
  if (node.__h !== v) { node.__h = v; node.style.height = v; }
}

function updateHud(dt) {
  if (!game || !game.team[game.activeId]) return;
  const id = game.activeId, def = HEROES[id], hs = game.team[id], hl = HERO_LORE[id] || {};

  // active hero header
  if (hud.activeId !== id) {
    hud.activeId = id; hud.ghostId = id; hud.ghostHp = hs.hp;
    $('hud-portrait').src = portraits[id] || '';
    $('hud-hero-name').textContent = hl.name || def.name;
    $('hud-hero-alias').textContent = hl.alias || '';
    $('hud-hero-type').textContent = hl.role || def.role;
    const heroPanel = document.querySelector('.hud-hero');
    if (heroPanel) { heroPanel.style.setProperty('--hero-color', def.color); const wrap = $('hud-portrait').parentElement; if (wrap) wrap.style.setProperty('--hero-color', def.color); }
  }

  // HP + ghost bar
  if (hud.ghostId !== id) { hud.ghostId = id; hud.ghostHp = hs.hp; }
  if (hud.ghostHp < hs.hp) hud.ghostHp = hs.hp;
  hud.ghostHp = Math.max(hs.hp, hud.ghostHp - (hs.maxHp * 0.45 + 20) * dt);
  const hpPct = hs.maxHp ? (hs.hp / hs.maxHp) * 100 : 0;
  setWidth($('hp-fill'), hpPct);
  setWidth($('hp-ghost'), hs.maxHp ? (hud.ghostHp / hs.maxHp) * 100 : 0);
  setText($('hp-text'), `${Math.max(0, Math.ceil(hs.hp))} / ${hs.maxHp}`);
  $('hp-fill').classList.toggle('low', hpPct < 30);
  $('lowhp-vignette').classList.toggle('active', hpPct < 30 && hs.alive);

  // Musou gauge
  const musou = hs.musou || 0;
  setWidth($('musou-fill'), musou);
  const full = musou >= 100;
  $('musou-bar').classList.toggle('full', full);
  setText($('musou-label'), full ? 'SIAP NGAMUK! [Q]' : 'NGAMUK');
  $('skill-ult').classList.toggle('ready', full);
  setHeight($('cd-ult'), full ? 0 : 100 - musou);

  // skills cooldown overlays
  const heavyCd = hs.heavyCd || 0;
  const heavyMax = (def.heavyCooldown || 1) * game.mods.heavyCdMult;
  setHeight($('cd-heavy'), heavyCd > 0 ? (heavyCd / heavyMax) * 100 : 0);
  document.querySelector('[data-skill="heavy"]').classList.toggle('cooling', heavyCd > 0);
  const dashReady = (hs.dashCharges || 0) > 0;
  const dashMax = (def.dashCooldown || 0.8) * game.mods.dashCdMult;
  setHeight($('cd-dash'), dashReady ? 0 : ((hs.dashCd || 0) / dashMax) * 100);
  document.querySelector('[data-skill="dash"]').classList.toggle('cooling', !dashReady);

  // hit vignette decay
  const hv = $('hit-vignette');
  const cur = parseFloat(hv.style.opacity || '0');
  if (cur > 0.01) hv.style.opacity = Math.max(0, cur - dt * 3.2).toFixed(2);
  const ff = $('fx-flash');
  if (ff) { const fo = (Math.min(1, Math.max(0, game.flash || 0)) * 0.72).toFixed(2); if (ff.__o !== fo) { ff.__o = fo; ff.style.opacity = fo; } }

  // objective / boss bar
  const boss = game.boss;
  if (boss && game.bossSpawned) {
    $('objective-panel').classList.add('hidden');
    $('boss-bar').classList.remove('hidden');
    const bkey = boss.name + '|' + boss.title + '|' + boss.phase;
    if (hud.lastBossKey !== bkey) {
      hud.lastBossKey = bkey;
      $('boss-name').textContent = boss.name;
      $('boss-title').textContent = boss.title;
      $('boss-phase').textContent = `FASE ${boss.phase}`;
      $('boss-bar').classList.toggle('phase2', boss.phase >= 2);
    }
    const hp2 = Math.max(0, boss.hp), pct2 = boss.maxHp ? (hp2 / boss.maxHp) * 100 : 0;
    if (hud.bossGhostId !== boss) { hud.bossGhostId = boss; hud.bossGhost = boss.hp; }
    if (hud.bossGhost < hp2) hud.bossGhost = hp2;
    hud.bossGhost = Math.max(hp2, hud.bossGhost - (boss.maxHp * 0.14 + 30) * dt);
    setWidth($('boss-hp-fill'), pct2);
    setWidth($('boss-hp-delay'), boss.maxHp ? (hud.bossGhost / boss.maxHp) * 100 : 0);
    const pipsKey = `${boss.loreKey === 'koruptor' ? 2 : 1}|${boss.phase}`;
    if (hud.lastPips !== pipsKey) {
      hud.lastPips = pipsKey;
      const total = boss.loreKey === 'koruptor' ? 2 : 1;
      let html = '';
      for (let i = 0; i < total; i++) html += `<i class="${i < boss.phase ? 'on' : ''}"></i>`;
      $('boss-pips').innerHTML = html;
    }
  } else {
    $('objective-panel').classList.remove('hidden');
    $('boss-bar').classList.add('hidden');
    const quota = game.stage.quota || 0;
    const k = Math.min(quota, game.quotaKills);
    const label = game.stage.bossRush ? 'Kalahkan Sang Koruptor!' : 'Gebrak pasukan Sindikat KKN';
    setText($('hud-objective-text'), label);
    setText($('hud-objective-count'), `${k}/${quota}`);
    setWidth($('objective-fill'), quota ? (k / quota) * 100 : 0);
    hud.lastBossKey = '';
  }

  // right meta
  setText($('hud-timer'), fmtTime(game.stats.time));
  setText($('hud-score'), fmtNum(game.stats.score));
  setText($('hud-coins'), fmtNum(game.stats.coins));

  // combo
  const combo = game.combo;
  const cb = $('combo-box');
  if (combo > 0) {
    cb.classList.remove('idle');
    setText($('combo-num'), String(combo));
    setText($('combo-rank'), game.comboRank());
    setWidth($('combo-decay-fill'), (game.comboTimer / game.comboWindow) * 100);
    cb.classList.toggle('hot', combo >= 60 && combo < 220);
    cb.classList.toggle('superhot', combo >= 220);
  } else {
    cb.classList.add('idle');
    cb.classList.remove('hot', 'superhot');
    setText($('combo-num'), '0');
    setText($('combo-rank'), 'C');
    setWidth($('combo-decay-fill'), 0);
  }

  // team cards
  const cards = $('team-cards').children;
  for (let i = 0; i < HERO_ORDER.length; i++) {
    const hid = HERO_ORDER[i], ts = game.team[hid], card = cards[i];
    if (!card) continue;
    const isActive = hid === id && ts.alive;
    card.classList.toggle('active', isActive);
    card.classList.toggle('down', !ts.alive);
    card.classList.toggle('ready', ts.alive && !isActive && ts.musou >= 100);
    const fill = card.querySelector('.tc-hp-fill');
    setWidth(fill, ts.maxHp ? (ts.hp / ts.maxHp) * 100 : 0);
    const state = card.querySelector('.tc-state');
    setText(state, !ts.alive ? 'TUMBANG' : isActive ? 'AKTIF' : ts.musou >= 100 ? 'SIAP!' : 'ISTIRAHAT');
  }

  // chip refresh
  refreshBuffChips();

  // minimap (throttled)
  hud.minimapT -= dt;
  if (hud.minimapT <= 0) { hud.minimapT = 0.045; drawMinimap(); }
}

function drawMinimap() {
  const c = $('minimap'); if (!c) return;
  const ctx = c.getContext('2d'), W = c.width, H = c.height;
  ctx.clearRect(0, 0, W, H);
  const pad = 16;
  ctx.fillStyle = 'rgba(14,9,7,0.86)'; ctx.fillRect(0, 0, W, H);
  // subtle grid
  ctx.strokeStyle = 'rgba(246,185,59,0.12)'; ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(pad + (W - pad * 2) * i / 4, pad); ctx.lineTo(pad + (W - pad * 2) * i / 4, H - pad); ctx.stroke(); ctx.beginPath(); ctx.moveTo(pad, pad + (H - pad * 2) * i / 4); ctx.lineTo(W - pad, pad + (H - pad * 2) * i / 4); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(246,185,59,0.5)'; ctx.lineWidth = 3; ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
  const sx = (W - pad * 2) / STAGE_W, sy = (H - pad * 2) / STAGE_H;
  const X = (x) => pad + x * sx, Y = (y) => pad + y * sy;
  // pickups
  for (const pk of game.pickups) {
    if (pk.dead) continue;
    ctx.fillStyle = pk.type === 'heal' ? '#6dff9c' : pk.type === 'orb' ? '#8ff6ff' : '#ffd24a';
    ctx.beginPath(); ctx.arc(X(pk.x), Y(pk.y), pk.type === 'coin' ? 2 : 3.5, 0, Math.PI * 2); ctx.fill();
  }
  // enemies
  for (const e of game.enemies) {
    if (e.dead) continue;
    if (e.isBoss) {
      if (e.hidden) continue;
      const r = e.kind === 'raksasa' ? 10 : 8;
      ctx.fillStyle = e.exposedT > 0 ? '#fff1b8' : '#ff5c3d'; ctx.strokeStyle = '#120c0a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(X(e.x), Y(e.y), r + Math.sin(game.time * 8) * 1.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff1b8'; ctx.beginPath(); ctx.arc(X(e.x), Y(e.y), 3, 0, Math.PI * 2); ctx.fill();
    } else {
      const col = e.spawnT > 0 ? 'rgba(255,120,90,0.45)' : e.kind === 'perisai' ? '#ffb13b' : e.kind === 'penjarah' ? '#ff8a6a' : '#ff5c4d';
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(e.x), Y(e.y), e.kind === 'perisai' ? 4 : 3, 0, Math.PI * 2); ctx.fill();
    }
  }
  // player
  const p = game.player;
  const px = X(p.x), py = Y(p.y);
  const pr = 6 + Math.sin(game.time * 7) * 1.2;
  ctx.strokeStyle = 'rgba(143,246,255,0.55)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(px, py, pr + 6, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#8ff6ff'; ctx.strokeStyle = '#0b1d24'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // facing notch
  ctx.strokeStyle = '#8ff6ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(px + Math.cos(p.facing) * 8, py + Math.sin(p.facing) * 8); ctx.lineTo(px + Math.cos(p.facing) * 15, py + Math.sin(p.facing) * 15); ctx.stroke();
}

// ============================== EVENTS ==============================
function onDeploy() {
  if (app.transitioning) return;
  safeAudio('sfx', 'confirm');
  if (app.runMode === 'bossrush') {
    withFade(() => startBossRush());
  } else {
    const target = app.runStarted ? (app.stage || 1) : 1;
    withFade(() => openBrief(target));
  }
}

function toggleMute() {
  ensureAudio();
  const m = audio.toggleMute();
  try { saveSettings({ muted: !!m }); app.settings = loadSettings(); } catch (e) { /* ignore */ }
  updateMuteButtons();
  if (!m) safeAudio('sfx', 'uiClick');
}
function updateMuteButtons() {
  let m = false;
  try { m = audio.isMuted(); } catch (_) { /* ignore */ }
  const t = $('btn-mute-title'); if (t) { t.textContent = m ? '♪ OFF' : '♪ ON'; t.setAttribute('aria-pressed', String(m)); }
  const h = $('btn-mute-hud'); if (h) { h.textContent = m ? '✕' : '♪'; h.setAttribute('aria-pressed', String(m)); }
}

function wireEvents() {
  const click = (id, fn) => { const n = $(id); if (n) n.addEventListener('click', (e) => { ensureAudio(); fn(e); }); };

  click('btn-start', () => { safeAudio('sfx', 'confirm'); app.runMode = 'campaign'; app.runStarted = false; app.stage = 1; updateSelectForMode(); withFade(() => openStory()); });
  click('btn-bossrush', () => { safeAudio('sfx', 'confirm'); app.runMode = 'bossrush'; app.runStarted = false; updateSelectForMode(); withFade(() => { setScreen('select'); safeAudio('playMusic', 'menu'); }); });
  click('btn-howto', () => openModal('howto'));
  click('btn-settings', () => openSettingsPanel(false));
  click('btn-pause-settings', () => openSettingsPanel(true));
  click('btn-rotate-dismiss', () => { app.rotateDismissed = true; updateRotateOverlay(); safeAudio('sfx', 'uiClick'); });
  click('btn-credits', () => openModal('credits'));
  click('btn-mute-title', () => toggleMute());
  click('btn-mute-hud', () => toggleMute());

  click('btn-deploy', () => onDeploy());
  click('btn-select-back', () => { safeAudio('sfx', 'uiBack'); if (app.runStarted) { /* abort current run? Return to title */ } withFade(() => { app.runMode = 'campaign'; app.runStarted = false; app.stage = 1; updateSelectForMode(); setScreen('title'); safeAudio('playMusic', 'menu'); }); });

  click('btn-story-next', () => storyNext());
  click('btn-story-prev', () => storyPrev());
  click('btn-story-skip', () => finishStory());

  click('btn-brief-back', () => { safeAudio('sfx', 'uiBack'); withFade(() => { updateSelectForMode(); setScreen('select'); }); });
  click('btn-mission-go', () => { safeAudio('sfx', 'confirm'); withFade(() => startCampaignFromBrief()); });

  click('btn-resume', () => resumeGame());
  click('btn-pause-restart', () => {
    if (app.transitioning) return;
    const stageId = game.stageId, bossRush = !!game.stage.bossRush;
    closeModalSilent();
    safeAudio('sfx', 'confirm');
    withFade(() => {
      if (app.stageStartStats) game.stats = { ...app.stageStartStats };
      resetHudRuntime();
      setScreen('game');
      game.startStage(stageId, { bossRush, healMode: 'full' });
      const b = LORE.stageBrief[stageId] || {};
      $('hud-stage-label').textContent = `${b.no || 'MISI'} · ${b.name || ''}`;
      app.paused = false;
    });
  });
  click('btn-pause-howto', () => {
    app.howtoFromPause = true;
    $('screen-pause').classList.remove('active'); app.modal = null;
    $('screen-howto').classList.add('active'); app.modal = 'howto';
  });
  click('btn-pause-quit', () => {
    closeModalSilent();
    safeAudio('sfx', 'uiBack');
    withFade(() => {
      app.paused = false;
      game.state = 'idle'; app.runMode = 'campaign'; app.runStarted = false; app.stage = 1;
      updateSelectForMode(); setScreen('title'); safeAudio('playMusic', 'menu');
    });
  });

  click('btn-end-menu', () => {
    safeAudio('sfx', 'uiBack');
    withFade(() => { game.state = 'idle'; app.runMode = 'campaign'; app.runStarted = false; app.stage = 1; updateSelectForMode(); setScreen('title'); safeAudio('playMusic', 'menu'); });
  });
  click('btn-end-next', () => {
    const res = app.lastEndResult;
    if (!res) return;
    safeAudio('sfx', 'confirm');
    if (!res.victory) {
      // retry the failed stage
      const stageId = res.stageId, bossRush = res.mode === 'bossrush';
      withFade(() => {
        if (app.stageStartStats) game.stats = { ...app.stageStartStats };
        app.runMode = bossRush ? 'bossrush' : 'campaign';
        // COBA LAGI must start again with the hero chosen for the run, not the last auto-switched one.
        game.activeId = HEROES[app.selectedHero] ? app.selectedHero : 'lodaya';
        resetHudRuntime();
        setScreen('game');
        game.startStage(stageId, { bossRush, healMode: 'full' });
        const b = LORE.stageBrief[stageId] || {};
        $('hud-stage-label').textContent = `${b.no || (bossRush ? 'BOSS RUSH' : 'MISI')} · ${b.name || ''}`;
      });
      return;
    }
    // victory → replay: pick a hero again
    const mode = app.lastEndMode;
    withFade(() => {
      game.state = 'idle';
      app.runMode = mode; app.runStarted = false; app.stage = 1;
      updateSelectForMode(); setScreen('select'); safeAudio('playMusic', 'menu');
    });
  });

  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.close));
  });
  for (const m of ['howto', 'credits', 'pause']) {
    const node = $('screen-' + m);
    if (node) node.addEventListener('mousedown', (e) => { if (e.target === node) closeModal(m); });
  }
  // clicking the pause / mute icon buttons shouldn't leak to canvas
  $('btn-pause').addEventListener('click', (e) => { e.stopPropagation(); openPause(); });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      // handled in loop via input.actions.pause too, but catch menu modals even if game inactive
    }
  });
}

// ============================== MAIN LOOP ==============================
let lastNow = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const t = now / 1000;
  let dt = lastNow ? (now - lastNow) / 1000 : 0.016;
  lastNow = now;
  dt = Math.min(Math.max(dt, 0), 0.05);

  let actions = {};
  try { actions = input.poll() || {}; } catch (_) { actions = {}; }

  if (actions.mute) toggleMute();
  if (actions.pause) {
    const settingsOpen = !!(app.settingsPanel && app.settingsPanel.isOpen && app.settingsPanel.isOpen());
    if (settingsOpen) { try { app.settingsPanel.close(); } catch (e) { /* ignore */ } }
    else if (performance.now() - (app.settingsClosedAt || -9999) < 180) { /* Esc just closed settings; swallow */ }
    else if (app._rotateShown) { app.rotateDismissed = true; updateRotateOverlay(); }
    else if (app.modal === 'pause') resumeGame();
    else if (app.modal === 'howto' || app.modal === 'credits') closeModal(app.modal);
    else if (app.screen === 'game' && !app.paused) openPause();
    else if (app.screen === 'story') finishStory();
    else if (app.screen === 'select' && !app.transitioning) { safeAudio('sfx', 'uiBack'); withFade(() => { setScreen('title'); safeAudio('playMusic', 'menu'); }); }
    else if (app.screen === 'brief' && !app.transitioning) { withFade(() => { updateSelectForMode(); setScreen('select'); }); }
  }

  // portrait gameplay overlay on touch devices (blocks simulation while visible)
  if (app.screen === 'game') updateRotateOverlay();
  const rotateBlock = app.screen === 'game' && !app.paused && app._rotateShown;

  // touch controls active only during unpaused gameplay without overlays
  const touchOn = !!(app.isTouch && app.touch && app.screen === 'game' && !app.paused && !app.modal && !rotateBlock);
  if (app.touch) {
    if (app._touchOn !== touchOn) { app._touchOn = touchOn; try { app.touch.setEnabled(touchOn); } catch (e) { /* ignore */ } }
    if (touchOn) { try { app.touch.update(game); } catch (e) { /* ignore */ } }
  }

  if (app.screen === 'game' && !app.paused && !rotateBlock) {
    try {
      game.update(dt);
      game.render();
      updateHud(dt);
    } catch (e) {
      if (!hud.overflowWarned) { hud.overflowWarned = true; console.error('game loop error', e); }
    }
  } else if (app.screen === 'game' && (app.paused || rotateBlock)) {
    // keep the frozen frame rendered behind modals / rotate overlay
    try { game.render(); } catch (_) { /* ignore */ }
  } else {
    drawTitle3D(dt, t);
  }
  input.endFrame();
}

if (new URLSearchParams(location.search).get('2d') === '1') {
  import('./main.js').catch((e) => console.error('2D fallback failed', e));
} else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
