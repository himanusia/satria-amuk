// QA / live verification for SATRIA AMUK 3D (https://satria-amuk.plupin.com).
// Exercises title, 3D render, full campaign boss flow, all three heroes,
// ultimate, pause, defeat/retry via BOSS RUSH, mobile viewport and perf.
// Read-only against the live site; writes screenshots + JSON under tests/out/.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { launch } from './browser.mjs';

const LIVE = 'https://satria-amuk.plupin.com/';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'out');
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round = (n, d = 1) => (typeof n === 'number' && Number.isFinite(n) ? +n.toFixed(d) : n);

const results = {
  url: LIVE,
  startedAt: new Date().toISOString(),
  checks: [],
  failures: [],
  consoleErrors: [],
  consoleWarnings: [],
  pageErrors: [],
  requestFailures: [],
  httpErrors: [],
  crashes: [],
  shots: [],
  metrics: {},
  consoleCounts: {},
};
let currentPhase = 'boot';
let page = null;

function check(id, label, pass, detail = '', data) {
  const entry = { id, label, pass: !!pass, detail, phase: currentPhase };
  if (data !== undefined) entry.data = data;
  results.checks.push(entry);
  if (!pass) results.failures.push({ id, label, detail, phase: currentPhase });
  console.log(`${pass ? 'PASS' : 'FAIL'} [${currentPhase}] ${id} ${label}${detail ? ' — ' + detail : ''}`);
  return !!pass;
}

async function shot(name, target = page) {
  const p = path.join(OUT, name);
  await target.screenshot({ path: p });
  results.shots.push({ name, path: `tests/out/${name}`, phase: currentPhase });
  console.log('  shot', name);
}

function mark() {
  return {
    e: results.consoleErrors.length,
    w: results.consoleWarnings.length,
    p: results.pageErrors.length,
    r: results.requestFailures.length,
    h: results.httpErrors.length,
    c: results.crashes.length,
  };
}
function newIssues(m) {
  return {
    consoleErrors: results.consoleErrors.slice(m.e),
    consoleWarnings: results.consoleWarnings.slice(m.w),
    pageErrors: results.pageErrors.slice(m.p),
    requestFailures: results.requestFailures.slice(m.r),
    httpErrors: results.httpErrors.slice(m.h),
    crashes: results.crashes.slice(m.c),
  };
}
function checkClean(id, label, m) {
  const n = newIssues(m);
  const errCount = n.consoleErrors.length + n.pageErrors.length + n.crashes.length;
  const ok = errCount === 0 && n.consoleWarnings.length === 0;
  const bits = [];
  if (n.consoleErrors.length) bits.push(`${n.consoleErrors.length} console.error`);
  if (n.pageErrors.length) bits.push(`${n.pageErrors.length} pageerror`);
  if (n.consoleWarnings.length) bits.push(`${n.consoleWarnings.length} console.warning`);
  if (n.crashes.length) bits.push(`${n.crashes.length} crash`);
  const detail = ok ? 'no console errors/warnings or pageerrors' : bits.join(', ');
  return check(id, label, ok, detail, n);
}

function attachTelemetry(pg, tag = 'desktop') {
  pg.on('console', (m) => {
    const type = m.type();
    results.consoleCounts[type] = (results.consoleCounts[type] || 0) + 1;
    if (type === 'error') {
      const loc = m.location ? m.location() : {};
      results.consoleErrors.push({ tag, phase: currentPhase, text: m.text(), location: loc });
    } else if (type === 'warning' || type === 'warn') {
      const loc = m.location ? m.location() : {};
      results.consoleWarnings.push({ tag, phase: currentPhase, text: m.text(), location: loc });
    }
  });
  pg.on('pageerror', (e) => {
    results.pageErrors.push({ tag, phase: currentPhase, message: e.message, stack: e.stack || '' });
  });
  pg.on('crash', () => {
    results.crashes.push({ tag, phase: currentPhase, message: 'page crashed' });
  });
  pg.on('requestfailed', (req) => {
    results.requestFailures.push({
      tag, phase: currentPhase, url: req.url(), resourceType: req.resourceType(), failure: req.failure() ? req.failure().errorText : 'unknown',
    });
  });
  pg.on('response', (res) => {
    if (res.status() >= 400) {
      results.httpErrors.push({ tag, phase: currentPhase, url: res.url(), status: res.status() });
    }
  });
}

// ---------- page-side snapshot helpers ----------
async function state() {
  return page.evaluate(() => {
    const s = window.__satria;
    if (!s) return null;
    const g = s.game, A = s.app;
    const b = g.boss;
    return {
      screen: A.screen, modal: A.modal, paused: A.paused, transitioning: A.transitioning,
      runMode: A.runMode, runStarted: A.runStarted, stage: A.stage, selectedHero: A.selectedHero,
      lastEndMode: A.lastEndMode,
      gs: g.state, stageId: g.stageId, bossRush: !!g.stage?.bossRush, hero: g.activeId, mode: g.mode,
      hp: Object.fromEntries(Object.entries(g.team).map(([k, v]) => [k, Math.round(v.hp) + '/' + v.maxHp])),
      hpRaw: Object.fromEntries(Object.entries(g.team).map(([k, v]) => [k, round1(v.hp)])),
      alive: Object.fromEntries(Object.entries(g.team).map(([k, v]) => [k, v.alive])),
      musou: Math.round((g.team[g.activeId] && g.team[g.activeId].musou) || 0),
      kills: g.stats.kills, quotaKills: g.quotaKills, quota: g.stage?.quota,
      aliveEnemies: g.enemies.filter((e) => !e.dead && !e.isBoss).length,
      totalEnemies: g.enemies.filter((e) => !e.dead).length,
      bossSpawned: g.bossSpawned,
      boss: b ? {
        name: b.name, title: b.title, kind: b.kind, loreKey: b.loreKey, phase: b.phase, state: b.state,
        hp: Math.round(b.hp), maxHp: b.maxHp, act: b.act ? b.act.name : null, anim: b.anim,
        hidden: !!b.hidden, dead: !!b.dead, exposedT: round1(b.exposedT || 0),
        x: Math.round(b.x), y: Math.round(b.y), height: b.height,
        rigExists: !!b.rig, rigHeight: b.rig?.height ?? null,
        rigGroupVisible: b.rig?.group ? b.rig.group.visible : null,
        rigInScene: !!(b.rig?.group && b.rig.group.parent && g.scene && b.rig.group.parent === g.scene),
        rigPos: b.rig?.group ? [round1(b.rig.group.position.x), round1(b.rig.group.position.y), round1(b.rig.group.position.z)] : null,
        rigScale: b.rig?.group ? [round1(b.rig.group.scale.x, 2), round1(b.rig.group.scale.y, 2), round1(b.rig.group.scale.z, 2)] : null,
        rigIsBossRig: !!(g._bossRig && b.rig === g._bossRig),
        rigHasUpdate: typeof b.rig?.update === 'function',
      } : null,
      combo: g.combo, comboRank: g.comboRank ? g.comboRank() : null,
      stats: { ...g.stats },
      time: round1(g.time),
      fx: g.fx.length, particles: g.particles.length, floaters: g.floaters.length,
      projectiles: g.projectiles.length,
      perf: { calls: g._perf.calls, tris: g._perf.tris },
      player: {
        x: Math.round(g.player.x), y: Math.round(g.player.y),
        attack: g.player.attack ? { kind: g.player.attack.kind, step: g.player.attack.step } : null,
        dash: !!g.player.dash, ult: !!g.player.ult,
        invuln: round1(g.player.invuln), hurtT: round1(g.player.hurtT),
      },
      heroRigsVisible: Object.fromEntries(Object.entries(g.heroRigs || {}).map(([k, v]) => [k, !!v.group.visible])),
    };
    function round1(v) { return Math.round((v || 0) * 10) / 10; }
  });
}

async function hudSnapshot() {
  return page.evaluate(() => {
    const s = window.__satria, g = s.game, A = s.app;
    const $ = (id) => document.getElementById(id);
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const fmtTime = (v) => { v = Math.max(0, Math.floor(v)); return String(Math.floor(v / 60)).padStart(2, '0') + ':' + String(v % 60).padStart(2, '0'); };
    const fmtNum = (n) => Math.round(n || 0).toLocaleString('id-ID');
    const w = (id) => { const el = $(id); return el ? parseFloat(el.style.width || '0') : null; };
    const id = g.activeId, hs = g.team[id];
    const team = Object.fromEntries(Object.entries(g.team).map(([k, v]) => [k, { hp: v.hp, maxHp: v.maxHp, musou: v.musou, alive: v.alive }]));
    const expectedCards = ['lodaya', 'kenari', 'baruna'].map((hid) => {
      const ts = g.team[hid], isActive = hid === id && ts.alive;
      return {
        hero: hid, active: isActive, down: !ts.alive, ready: ts.alive && !isActive && ts.musou >= 100,
        state: !ts.alive ? 'TUMBANG' : isActive ? 'AKTIF' : ts.musou >= 100 ? 'SIAP!' : 'ISTIRAHAT',
        hpPct: ts.maxHp ? (ts.hp / ts.maxHp) * 100 : 0,
      };
    });
    const domCards = [...document.querySelectorAll('#team-cards .team-card')].map((c) => ({
      hero: c.dataset.hero, active: c.classList.contains('active'), down: c.classList.contains('down'),
      ready: c.classList.contains('ready'), state: c.querySelector('.tc-state')?.textContent,
      hpPct: parseFloat(c.querySelector('.tc-hp-fill')?.style.width || '0'),
    }));
    const musou = hs.musou || 0;
    return {
      screen: A.screen, modal: A.modal, paused: A.paused, gs: g.state,
      activeId: id, heroName: $('hud-hero-name')?.textContent, hudHidden: $('hud')?.classList.contains('hidden'),
      hpText: $('hp-text')?.textContent, hpExpected: `${Math.max(0, Math.ceil(hs.hp))} / ${hs.maxHp}`,
      hpFillW: w('hp-fill'), hpPct: hs.maxHp ? (hs.hp / hs.maxHp) * 100 : 0,
      musouW: w('musou-fill'), musouGame: musou, musouExpectedW: clamp(musou, 0, 100),
      musouLabel: $('musou-label')?.textContent, musouFullClass: $('musou-bar')?.classList.contains('full'),
      ultReadyClass: $('skill-ult')?.classList.contains('ready'),
      timer: $('hud-timer')?.textContent, timerExpected: fmtTime(g.stats.time),
      score: $('hud-score')?.textContent, scoreExpected: fmtNum(g.stats.score),
      coins: $('hud-coins')?.textContent, coinsExpected: fmtNum(g.stats.coins),
      objectiveCount: $('hud-objective-count')?.textContent,
      objectiveExpected: `${Math.min(g.stage?.quota || 0, g.quotaKills)}/${g.stage?.quota || 0}`,
      objectiveHidden: $('objective-panel')?.classList.contains('hidden'),
      bossBarHidden: $('boss-bar')?.classList.contains('hidden'),
      bossName: $('boss-name')?.textContent, bossPhase: $('boss-phase')?.textContent, bossTitle: $('boss-title')?.textContent,
      bossHpFillW: w('boss-hp-fill'),
      comboNum: $('combo-num')?.textContent, comboIdle: $('combo-box')?.classList.contains('idle'),
      stageLabel: $('hud-stage-label')?.textContent,
      cards: domCards, expectedCards,
      team, stats: { time: g.stats.time, score: g.stats.score, coins: g.stats.coins, kills: g.stats.kills },
      stageId: g.stageId, gameTime: g.time,
    };
  });
}

function checkHud(prefix, label, opts = {}) {
  return hudSnapshot().then((h) => {
    const names = { lodaya: 'LODAYA', kenari: 'KENARI', baruna: 'BARUNA' };
    const bad = [];
    if (h.screen !== 'game') bad.push(`screen=${h.screen}`);
    if (h.hudHidden) bad.push('hud hidden');
    if (h.heroName !== names[h.activeId]) bad.push(`heroName ${JSON.stringify(h.heroName)} != ${names[h.activeId]}`);
    if (h.hpText !== h.hpExpected) bad.push(`hpText ${JSON.stringify(h.hpText)} != ${JSON.stringify(h.hpExpected)}`);
    if (Math.abs(h.hpFillW - Math.max(0, Math.min(100, h.hpPct))) > 0.25) bad.push(`hpFill ${h.hpFillW} vs ${round(h.hpPct, 2)}`);
    if (Math.abs(h.musouW - h.musouExpectedW) > 0.25) bad.push(`musouW ${h.musouW} vs ${round(h.musouExpectedW, 2)}`);
    const full = h.musouGame >= 100;
    if (h.musouFullClass !== full) bad.push(`musouFullClass ${h.musouFullClass} vs ${full}`);
    if (h.ultReadyClass !== full) bad.push(`ultReadyClass ${h.ultReadyClass} vs ${full}`);
    const labelExp = full ? 'SIAP NGAMUK! [Q]' : 'NGAMUK';
    if (h.musouLabel !== labelExp) bad.push(`musouLabel ${JSON.stringify(h.musouLabel)} != ${JSON.stringify(labelExp)}`);
    if (h.timer !== h.timerExpected) bad.push(`timer ${JSON.stringify(h.timer)} != ${JSON.stringify(h.timerExpected)}`);
    if (h.score !== h.scoreExpected) bad.push(`score ${JSON.stringify(h.score)} != ${JSON.stringify(h.scoreExpected)}`);
    if (h.coins !== h.coinsExpected) bad.push(`coins ${JSON.stringify(h.coins)} != ${JSON.stringify(h.coinsExpected)}`);
    if (opts.requireScore && !(h.stats.score > 0)) bad.push(`score not > 0 (${h.stats.score})`);
    if (h.objectiveCount !== h.objectiveExpected) bad.push(`objectiveCount ${JSON.stringify(h.objectiveCount)} != ${JSON.stringify(h.objectiveExpected)}`);
    if (!opts.allowBoss && h.bossBarHidden) bad.push('boss bar hidden while boss spawned');
    if (opts.allowBoss && !h.objectiveHidden) bad.push('objective panel still visible during boss');
    if (h.cards.length !== 3) bad.push(`team cards count ${h.cards.length}`);
    for (const exp of h.expectedCards) {
      const got = h.cards.find((c) => c.hero === exp.hero);
      if (!got) { bad.push(`missing card ${exp.hero}`); continue; }
      if (got.active !== exp.active) bad.push(`${exp.hero} card.active ${got.active} != ${exp.active}`);
      if (got.down !== exp.down) bad.push(`${exp.hero} card.down ${got.down} != ${exp.down}`);
      if (got.ready !== exp.ready) bad.push(`${exp.hero} card.ready ${got.ready} != ${exp.ready}`);
      if (got.state !== exp.state) bad.push(`${exp.hero} card.state ${JSON.stringify(got.state)} != ${JSON.stringify(exp.state)}`);
      if (Math.abs(got.hpPct - Math.max(0, Math.min(100, exp.hpPct))) > 0.25) bad.push(`${exp.hero} card.hp ${got.hpPct} != ${round(exp.hpPct, 2)}`);
    }
    const pass = bad.length === 0;
    const detail = pass
      ? `hero=${h.activeId} hp=${h.hpText} timer=${h.timer} score=${h.score} musou=${round(h.musouW, 1)}% cards=${h.cards.map((c) => `${c.hero}:${c.state}`).join(',')}`
      : bad.join('; ');
    return check(prefix, label, pass, detail, bad.length ? { bad, snapshot: h } : { snapshot: h });
  });
}

async function canvasSample(target = page, titleOrGame = 'title') {
  return target.evaluate((which) => {
    const s = window.__satria;
    const obj = which === 'title' ? (s.title3 ? s.title3.renderer : null) : s.game.renderer3;
    const sceneObj = which === 'title' ? s.title3?.scene : s.game.scene;
    const cameraObj = which === 'title' ? s.title3?.camera : s.game.camera;
    if (!obj || !sceneObj || !cameraObj) return { ok: false, reason: 'missing renderer/scene/camera' };
    obj.render(sceneObj, cameraObj);
    const gl = obj.getContext();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const buf = new Uint8Array(4);
    let nonEmpty = 0, total = 0; const col = new Set();
    const cols = 20, rows = 12;
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        gl.readPixels(Math.floor(((gx + 0.5) * w) / cols), Math.floor(((gy + 0.5) * h) / rows), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
        total++;
        if (buf[0] + buf[1] + buf[2] > 24) nonEmpty++;
        col.add((buf[0] >> 3) + ',' + (buf[1] >> 3) + ',' + (buf[2] >> 3));
      }
    }
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      ok: true, bufferW: w, bufferH: h, sampleCount: total, nonEmptySamples: nonEmpty,
      nonEmptyRatio: +(nonEmpty / total).toFixed(2), distinctColors: col.size,
      glVersion: gl.getParameter(gl.VERSION),
      glRenderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : null,
      calls: obj.info.render.calls, tris: obj.info.render.triangles,
    };
  }, titleOrGame);
}

async function waitScreen(name, timeout = 12000) {
  await page.waitForFunction((n) => window.__satria && window.__satria.app.screen === n && !window.__satria.app.transitioning, name, { timeout });
}
async function clickId(id) { await page.click('#' + id); }

async function hudBossSync(label) {
  // checks boss bar HUD against game boss state
  const h = await hudSnapshot();
  const st = await state();
  const b = st.boss;
  const bad = [];
  if (!b) bad.push('no boss');
  else {
    if (h.bossBarHidden) bad.push('boss bar hidden');
    if (h.bossName !== b.name) bad.push(`bossName ${JSON.stringify(h.bossName)} != ${JSON.stringify(b.name)}`);
    if (h.bossPhase !== `FASE ${b.phase}`) bad.push(`bossPhase ${JSON.stringify(h.bossPhase)} != FASE ${b.phase}`);
    if (h.bossTitle !== b.title) bad.push(`bossTitle ${JSON.stringify(h.bossTitle)} != ${JSON.stringify(b.title)}`);
    const expPct = Math.max(0, Math.min(100, (b.hp / b.maxHp) * 100));
    if (Math.abs(h.bossHpFillW - expPct) > 0.3) bad.push(`bossHpFillW ${h.bossHpFillW} vs ${round(expPct, 2)}`);
  }
  check(`HUD-boss-${label}`, `Boss bar HUD matches boss state (${label})`, bad.length === 0, bad.length ? bad.join('; ') : `name=${h.bossName} phase=${h.bossPhase} hpFill=${h.bossHpFillW}%`, { boss: b, hud: { bossName: h.bossName, bossPhase: h.bossPhase, bossTitle: h.bossTitle, bossHpFillW: h.bossHpFillW, bossBarHidden: h.bossBarHidden } });
}

async function startBossAttackSampler() {
  await page.evaluate(() => {
    const g = window.__satria.game;
    window.__qaBossSamples = [];
    if (window.__qaBossTimer) clearInterval(window.__qaBossTimer);
    window.__qaBossTimer = setInterval(() => {
      const gm = window.__satria.game, b = gm.boss;
      window.__qaBossSamples.push({
        tReal: Math.round(performance.now()), tGame: Math.round(gm.time * 100) / 100,
        kind: b?.kind, phase: b?.phase, state: b?.state, act: b?.act?.name || null, anim: b?.anim || null,
        hidden: !!b?.hidden, hp: Math.round(b?.hp || 0),
        playerHp: Math.round(gm.team[gm.activeId]?.hp || 0), playerActive: gm.activeId,
      });
    }, 150);
  });
}
async function stopBossAttackSampler() {
  return page.evaluate(() => {
    if (window.__qaBossTimer) clearInterval(window.__qaBossTimer);
    window.__qaBossTimer = null;
    return window.__qaBossSamples || [];
  });
}

// ============================== RUN ==============================
let browser = null;
try {
  browser = await launch();
  page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  attachTelemetry(page, 'desktop');

  // ---------- 1. TITLE ----------
  currentPhase = '1_title';
  let m = mark();
  console.log('\n=== 1. TITLE ===');
  const resp = await page.goto(LIVE, { waitUntil: 'load', timeout: 45000 });
  check('title-http', 'Live URL responds 200', resp && resp.status() === 200, `status=${resp ? resp.status() : 'none'} url=${page.url()}`);
  await page.waitForFunction(() => !!window.__satria, null, { timeout: 25000 });
  await sleep(1500);
  const titleInfo = await page.evaluate(() => {
    const s = window.__satria, t = s.title3;
    const heroKeys = t ? Object.keys(t.heroes || {}) : [];
    const rigs = heroKeys.map((k) => ({
      id: k, hasGroup: !!t.heroes[k]?.group, inScene: !!(t.heroes[k]?.group && t.heroes[k].group.parent === t.scene),
      visible: t.heroes[k]?.group ? t.heroes[k].group.visible : null, hasUpdate: typeof t.heroes[k]?.update === 'function',
      childCount: t.heroes[k]?.group ? t.heroes[k].group.children.length : 0,
    }));
    const c = document.getElementById('menu-canvas');
    const active = document.getElementById('screen-title')?.classList.contains('active');
    const rect = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), display: cs.display, visibility: cs.visibility, opacity: cs.opacity }; };
    const logo = document.querySelector('.logo')?.getBoundingClientRect();
    return {
      screen: s.app.screen, modal: s.app.modal, titleScreenActive: active,
      title3Exists: !!t, heroKeys, rigs,
      sceneChildren: t?.scene ? t.scene.children.length : 0,
      camera: t?.camera ? { fov: t.camera.fov, aspect: round(t.camera.aspect, 3), pos: [round(t.camera.position.x), round(t.camera.position.y), round(t.camera.position.z)] } : null,
      canvas: c ? { width: c.width, height: c.height, clientW: c.clientWidth, clientH: c.clientHeight } : null,
      buttons: { start: rect('#btn-start'), bossrush: rect('#btn-bossrush'), howto: rect('#btn-howto'), credits: rect('#btn-credits') },
      logo: logo ? { w: Math.round(logo.width), h: Math.round(logo.height), text: document.querySelector('.logo')?.innerText } : null,
      titleText: document.getElementById('screen-title')?.innerText.slice(0, 220),
      viewport: { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio },
      scrollWidth: document.scrollingElement.scrollWidth,
    };
    function round(v) { return Math.round(v * 1000) / 1000; }
  });
  const titlePix = await canvasSample(page, 'title');
  results.metrics.title = { info: titleInfo, pixels: titlePix };
  check('title-state', 'Title screen active and window.__satria exposed', titleInfo.screen === 'title' && titleInfo.titleScreenActive && titleInfo.title3Exists,
    `screen=${titleInfo.screen} title3=${titleInfo.title3Exists}`);
  check('title-3d-rigs', 'title3 exists with 3 hero rigs in scene', titleInfo.title3Exists && titleInfo.heroKeys.length === 3 && titleInfo.rigs.every((r) => r.hasGroup && r.inScene && r.hasUpdate && r.childCount > 0),
    `heroes=${titleInfo.heroKeys.join(',')} rigs=${titleInfo.rigs.map((r) => `${r.id}:${r.childCount}ch:visible=${r.visible}`).join(' ')} sceneChildren=${titleInfo.sceneChildren}`);
  check('title-webgl-nonempty', 'Title WebGL canvas renders non-empty 3D', titlePix.ok && titlePix.nonEmptyRatio >= 0.35 && titlePix.distinctColors >= 20,
    `samples=${titlePix.nonEmptySamples}/${titlePix.sampleCount} (${titlePix.nonEmptyRatio}) colors=${titlePix.distinctColors} calls=${titlePix.calls} tris=${titlePix.tris} buffer=${titlePix.bufferW}x${titlePix.bufferH}`, titlePix);
  const btnOk = ['start', 'bossrush', 'howto', 'credits'].every((k) => { const r = titleInfo.buttons[k]; return r && r.w > 40 && r.h > 20 && r.display !== 'none' && r.visibility !== 'hidden' && parseFloat(r.opacity) > 0.9; });
  check('title-buttons', 'Title menu buttons visible', btnOk, JSON.stringify(titleInfo.buttons));
  await shot('qa_live_title.png');
  checkClean('title-clean', 'Zero console errors/warnings on title load', m);

  // ---------- 2. START -> STORY -> SELECT -> BRIEF -> GAMEPLAY ----------
  currentPhase = '2_start_gameplay';
  m = mark();
  console.log('\n=== 2. START -> SELECT -> BRIEF -> STAGE 1 ===');
  await clickId('btn-start');
  await waitScreen('story', 8000);
  await sleep(350);
  const storyInfo = await page.evaluate(() => ({ screen: __satria.app.screen, title: document.getElementById('story-title')?.textContent, text: document.getElementById('story-text')?.textContent }));
  check('story-open', 'Clicking MULAI OPERASI opens story', storyInfo.screen === 'story' && !!storyInfo.title, `title=${JSON.stringify(storyInfo.title)}`);
  await clickId('btn-story-skip');
  await waitScreen('select', 8000);
  await sleep(450);
  const heroSel = [];
  for (const hid of ['lodaya', 'kenari', 'baruna']) {
    await page.click(`.hero-card[data-hero="${hid}"]`);
    await sleep(420);
    const sel = await page.evaluate((h) => {
      const s = window.__satria;
      const cards = [...document.querySelectorAll('.hero-card')];
      const clicked = document.querySelector(`.hero-card[data-hero="${h}"]`);
      const tag = clicked?.querySelector('.hc-select-tag');
      return {
        clicked: h, selectedHero: s.app.selectedHero,
        clickedHasSelected: clicked?.classList.contains('selected'),
        selectedCards: cards.filter((c) => c.classList.contains('selected')).map((c) => c.dataset.hero),
        tagOpacity: tag ? parseFloat(getComputedStyle(tag).opacity) : null,
        ariaLabel: clicked?.getAttribute('aria-label'),
      };
    }, hid);
    heroSel.push(sel);
    check(`select-${hid}`, `Clicking hero card ${hid} selects it (exactly one selected)`, sel.selectedHero === hid && sel.clickedHasSelected && sel.selectedCards.length === 1 && sel.selectedCards[0] === hid,
      `app.selectedHero=${sel.selectedHero} selectedCards=[${sel.selectedCards.join(',')}] tagOpacity=${sel.tagOpacity}`, sel);
  }
  // Leave Baruna selected for screenshot, then pick Lodaya for the campaign
  await sleep(250);
  await shot('qa_live_select_baruna.png');
  await page.click('.hero-card[data-hero="lodaya"]');
  await sleep(300);
  const selLodaya = await page.evaluate(() => ({ selectedHero: __satria.app.selectedHero, selected: [...document.querySelectorAll('.hero-card.selected')].map((c) => c.dataset.hero) }));
  check('select-lodaya', 'Final selection Lodaya for campaign', selLodaya.selectedHero === 'lodaya' && selLodaya.selected.length === 1 && selLodaya.selected[0] === 'lodaya', JSON.stringify(selLodaya));
  await clickId('btn-deploy');
  await waitScreen('brief', 8000);
  await sleep(400);
  const brief = await page.evaluate(() => ({
    screen: __satria.app.screen, runMode: __satria.app.runMode, stage: __satria.app.stage,
    no: document.getElementById('brief-no')?.textContent, name: document.getElementById('brief-name')?.textContent,
    objective: document.getElementById('brief-objective')?.textContent,
    goLabel: document.querySelector('#btn-mission-go .btn-label')?.textContent,
    tips: document.querySelectorAll('#brief-tips li').length,
    activeScreen: document.querySelector('.screen.active')?.id,
  }));
  check('brief-open', 'Deploy opens mission brief for stage 1', brief.screen === 'brief' && brief.stage === 1 && brief.goLabel === 'GEBRAK!' && !!brief.name && brief.tips > 0,
    `name=${JSON.stringify(brief.name)} objective=${JSON.stringify(brief.objective)} go=${JSON.stringify(brief.goLabel)} tips=${brief.tips}`, brief);
  await shot('qa_live_brief.png');
  await clickId('btn-mission-go');
  await page.waitForFunction(() => {
    const s = window.__satria;
    return s.app.screen === 'game' && !s.app.transitioning && s.game.state === 'playing' && s.game.stageId === 1;
  }, null, { timeout: 10000 });
  await page.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
  await sleep(2000);
  const s1 = await state();
  const gamePix = await canvasSample(page, 'game');
  results.metrics.gameplayInitial = { state: s1, pixels: gamePix };
  check('stage1-start', 'Stage 1 gameplay starts with Lodaya and 3D rigs', s1.screen === 'game' && s1.gs === 'playing' && s1.stageId === 1 && s1.hero === 'lodaya' && s1.heroRigsVisible.lodaya === true && s1.heroRigsVisible.kenari === false && s1.heroRigsVisible.baruna === false,
    `stage=${s1.stageId} hero=${s1.hero} gs=${s1.gs} enemies=${s1.totalEnemies} rigs=${JSON.stringify(s1.heroRigsVisible)}`, s1);
  check('game-webgl-nonempty', 'Gameplay WebGL canvas renders non-empty 3D', gamePix.ok && gamePix.nonEmptyRatio >= 0.35 && gamePix.distinctColors >= 20,
    `samples=${gamePix.nonEmptySamples}/${gamePix.sampleCount} (${gamePix.nonEmptyRatio}) colors=${gamePix.distinctColors} calls=${gamePix.calls} tris=${gamePix.tris}`, gamePix);
  await shot('qa_live_gameplay.png');
  await checkHud('HUD-initial', 'HUD values match game state at stage start');

  // FPS + draw calls / tris over ~3s during stage-1 fight
  const perfRun = await page.evaluate(() => new Promise((resolve) => {
    const g = window.__satria.game;
    const samples = [];
    let frames = 0, first = 0, last = 0, maxDelta = 0, prev = 0, active = true;
    const tick = (t) => {
      if (!active) return;
      if (!first) first = t;
      if (prev) maxDelta = Math.max(maxDelta, t - prev);
      prev = t; last = t; frames++;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    const iv = setInterval(() => {
      samples.push({ calls: g._perf.calls, tris: g._perf.tris, fx: g.fx.length, particles: g.particles.length, enemies: g.totalEnemies ?? null, enemiesLive: g.enemies.length });
    }, 250);
    setTimeout(() => {
      active = false; clearInterval(iv);
      const avg = (k) => samples.reduce((a, b) => a + (b[k] || 0), 0) / Math.max(1, samples.length);
      const elapsedMs = last - first;
      const info = g.renderer3.info;
      resolve({
        frames, elapsedMs: Math.round(elapsedMs), fps: +((frames - 1) / (elapsedMs / 1000)).toFixed(2),
        avgFrameMs: +((elapsedMs / Math.max(1, frames - 1))).toFixed(2), maxFrameMs: +maxDelta.toFixed(2),
        samples: samples.length,
        callsAvg: +avg('calls').toFixed(1), callsMax: Math.max(...samples.map((s) => s.calls)),
        callsMin: Math.min(...samples.map((s) => s.calls)),
        trisAvg: Math.round(avg('tris')), trisMax: Math.max(...samples.map((s) => s.tris)),
        trisMin: Math.min(...samples.map((s) => s.tris)),
        fxAvg: +avg('fx').toFixed(1), particlesAvg: Math.round(avg('particles')),
        _perfLast: { calls: g._perf.calls, tris: g._perf.tris },
        rendererInfo: {
          calls: info.render.calls, triangles: info.render.triangles, points: info.render.points, lines: info.render.lines,
          geometries: info.memory.geometries, textures: info.memory.textures,
          programs: info.programs ? info.programs.length : null,
        },
        sampleDetails: samples,
      });
    }, 3200);
  }));
  results.metrics.stage1Perf = perfRun;
  check('fps-recorded', 'Stage-1 FPS / frame time recorded via rAF (3.2s window)', perfRun.frames > 5 && perfRun.elapsedMs > 2500,
    `frames=${perfRun.frames} elapsed=${perfRun.elapsedMs}ms fps=${perfRun.fps} avgFrame=${perfRun.avgFrameMs}ms maxFrame=${perfRun.maxFrameMs}ms calls avg/max=${perfRun.callsAvg}/${perfRun.callsMax} tris avg/max=${perfRun.trisAvg}/${perfRun.trisMax} (min calls=${perfRun.callsMin}, tris=${perfRun.trisMin})`, perfRun);
  check('renderer-info', 'renderer.info / _perf draw calls & triangles captured', perfRun.callsMax > 0 && perfRun.trisMax > 0 && perfRun.rendererInfo.calls > 0,
    `_perf calls=${perfRun._perfLast.calls} tris=${perfRun._perfLast.tris}; renderer.info calls=${perfRun.rendererInfo.calls} tris=${perfRun.rendererInfo.triangles} geometries=${perfRun.rendererInfo.geometries} textures=${perfRun.rendererInfo.textures} programs=${perfRun.rendererInfo.programs}`, perfRun.rendererInfo);
  checkClean('start-gameplay-clean', 'Zero console errors/warnings through title→select→brief→stage 1 start', m);

  // ---------- 3. REAL KEYBOARD INPUT, COMBO, ULT, SWITCHES ----------
  currentPhase = '3_keyboard_inputs';
  m = mark();
  console.log('\n=== 3. KEYBOARD INPUT / ULT / HERO SWITCHES ===');
  const pos = () => page.evaluate(() => ({ x: Math.round(__satria.game.player.x), y: Math.round(__satria.game.player.y), hero: __satria.game.activeId }));
  const moves = [];
  for (const [code, ms] of [['KeyW', 450], ['KeyA', 320], ['KeyS', 320], ['KeyD', 320]]) {
    const p0 = await pos();
    await page.keyboard.down(code);
    await sleep(ms);
    const pmid = await page.evaluate((c) => ({ moving: __satria.game.player.moving, keys: [...__satria.input.keys] }), code);
    await page.keyboard.up(code);
    await sleep(120);
    const p1 = await pos();
    moves.push({ code, ms, dx: p1.x - p0.x, dy: p1.y - p0.y, during: pmid });
  }
  results.metrics.moves = moves;
  const movedCount = moves.filter((mv) => Math.hypot(mv.dx, mv.dy) > 10).length;
  check('move-wasd', 'W/A/S/D real keyboard movement moves the player', movedCount >= 3,
    moves.map((mv) => `${mv.code}: dx=${mv.dx} dy=${mv.dy} moving=${mv.during.moving}`).join(' | '), moves);

  // J combo x8
  const comboHist = [];
  await page.keyboard.press('KeyJ');
  for (let i = 0; i < 8; i++) {
    if (i > 0) await page.keyboard.press('KeyJ');
    await sleep(155);
    if (i === 3) await shot('qa_live_lodaya_combo.png');
    const cs = await page.evaluate(() => { const g = __satria.game; return { combo: g.combo, maxCombo: g.stats.maxCombo, atk: g.player.attack ? `${g.player.attack.kind}#${g.player.attack.step}` : null, score: g.stats.score, kills: g.stats.kills, comboHud: document.getElementById('combo-num')?.textContent, comboIdle: document.getElementById('combo-box')?.classList.contains('idle') }; });
    comboHist.push(cs);
  }
  results.metrics.lodayaCombo = comboHist;
  const maxComboJ = Math.max(...comboHist.map((c) => c.combo), 0);
  const attacksSeen = comboHist.some((c) => c.atk);
  check('lodaya-combo-j', 'Lodaya J combo x8 chains attacks and builds combo', attacksSeen && maxComboJ >= 2,
    `maxCombo=${maxComboJ} attacks=${comboHist.map((c) => c.atk).filter(Boolean).join(',')} score=${comboHist.at(-1).score} kills=${comboHist.at(-1).kills} lastHudCombo=${comboHist.at(-1).comboHud}`, comboHist);

  // K heavy
  await sleep(200);
  const heavyBefore = await page.evaluate(() => ({ heavyCd: __satria.game.team[__satria.game.activeId].heavyCd }));
  await page.keyboard.press('KeyK');
  await sleep(95);
  const heavyDuring = await page.evaluate(() => { const g = __satria.game; return { attackKind: g.player.attack?.kind || null, heavyCd: +g.team[g.activeId].heavyCd.toFixed(2) }; });
  await sleep(250);
  await shot('qa_live_lodaya_heavy.png');
  await sleep(420);
  check('lodaya-heavy-k', 'K triggers Lodaya heavy attack', heavyDuring.attackKind === 'heavy' && heavyDuring.heavyCd > 0,
    `during=${JSON.stringify(heavyDuring)} beforeCd=${heavyBefore.heavyCd}`, { heavyBefore, heavyDuring });

  // Space dash while holding D
  const dashBefore = await page.evaluate(() => { const g = __satria.game, hs = g.team[g.activeId]; return { charges: hs.dashCharges, x: Math.round(g.player.x), y: Math.round(g.player.y) }; });
  await page.keyboard.down('KeyD');
  await sleep(60);
  await page.keyboard.press('Space');
  await sleep(70);
  const dashDuring = await page.evaluate(() => { const g = __satria.game, hs = g.team[g.activeId]; return { dash: !!g.player.dash, charges: hs.dashCharges, invuln: +g.player.invuln.toFixed(2) }; });
  await sleep(180);
  await page.keyboard.up('KeyD');
  await sleep(300);
  const dashAfter = await page.evaluate(() => { const g = __satria.game, hs = g.team[g.activeId]; return { dash: !!g.player.dash, charges: hs.dashCharges, x: Math.round(g.player.x), y: Math.round(g.player.y) }; });
  results.metrics.dash = { dashBefore, dashDuring, dashAfter };
  check('lodaya-dash-space', 'Space triggers dash (charge consumed, invulnerable)', dashDuring.dash === true && dashDuring.charges === dashBefore.charges - 1 && dashDuring.invuln > 0,
    `before=${JSON.stringify(dashBefore)} during=${JSON.stringify(dashDuring)} after=${JSON.stringify(dashAfter)}`, results.metrics.dash);

  // Grant musou = 100, verify HUD, Q ultimate
  await page.evaluate(() => { const g = window.__satria.game; g.team[g.activeId].musou = 100; });
  await sleep(260);
  await checkHud('HUD-musou-full', 'HUD reflects granted musou=100 before ultimate');
  const preUlt = await state();
  await page.keyboard.press('KeyQ');
  await sleep(300);
  const ultStart = await page.evaluate(() => { const g = __satria.game; return { ult: !!g.player.ult, ultT: g.player.ult ? +g.player.ult.t.toFixed(2) : null, cutinShow: document.getElementById('ult-cutin')?.classList.contains('show'), cutinName: document.getElementById('ult-name')?.textContent, cutinQuote: document.getElementById('ult-quote')?.textContent, musouHudLabel: document.getElementById('musou-label')?.textContent, ultsUsed: g.stats.ultsUsed }; });
  await shot('qa_live_lodaya_ult_cutin.png');
  await sleep(900);
  await shot('qa_live_lodaya_ult_mid.png');
  await sleep(550);
  await shot('qa_live_lodaya_ult_mid2.png');
  const ultNow = await page.evaluate(() => { const g = __satria.game; return { ult: !!g.player.ult, ultT: g.player.ult ? +g.player.ult.t.toFixed(2) : null, fx: g.fx.length, particles: g.particles.length, combo: g.combo, kills: g.stats.kills, score: g.stats.score, musou: Math.round(g.team[g.activeId].musou) }; });
  results.metrics.ult = { preUlt: { musou: preUlt.musou, score: preUlt.stats.score, kills: preUlt.stats.kills }, ultStart, ultNow };
  check('lodaya-ult-q', 'Q triggers Lodaya ultimate with cut-in', ultStart.ult === true && ultStart.ultsUsed === 1 && ultStart.cutinShow === true,
    `ult=${ultStart.ult} t=${ultStart.ultT} ultsUsed=${ultStart.ultsUsed} cutinShow=${ultStart.cutinShow} cutinName=${JSON.stringify(ultStart.cutinName)} musouLabel=${JSON.stringify(ultStart.musouHudLabel)}`, ultStart);
  await page.waitForFunction(() => { const g = window.__satria.game; return !g.player.ult; }, null, { timeout: 12000 });
  await sleep(350);
  const postUlt = await state();
  results.metrics.ult.post = postUlt;
  check('lodaya-ult-complete', 'Lodaya ultimate finishes; state returns to neutral', postUlt.player.ult === false && postUlt.gs === 'playing' && postUlt.hero === 'lodaya',
    `ult=${postUlt.player.ult} gs=${postUlt.gs} kills=${postUlt.kills} score=${postUlt.stats.score} musou=${postUlt.musou}`, { ultraNow: ultNow, post: { kills: postUlt.kills, score: postUlt.stats.score, musou: postUlt.musou, stats: postUlt.stats } });
  await checkHud('HUD-post-ult', 'HUD updates after ultimate (musou drained, score/kills changed)', { requireScore: true });

  // Switch to Kenari (2) and fight
  await page.keyboard.press('Digit2');
  await sleep(380);
  const sw2 = await page.evaluate(() => { const g = __satria.game; return { active: g.activeId, heroRigsVisible: Object.fromEntries(Object.entries(g.heroRigs).map(([k, v]) => [k, v.group.visible])), hudHero: document.getElementById('hud-hero-name')?.textContent, switchCd: +g.switchCd.toFixed(2), cardActive: document.querySelector('.team-card.active')?.dataset.hero }; });
  check('switch-2-kenari', 'Key 2 switches to Kenari (rig + HUD + team card)', sw2.active === 'kenari' && sw2.heroRigsVisible.kenari === true && sw2.heroRigsVisible.lodaya === false && sw2.hudHero === 'KENARI' && sw2.cardActive === 'kenari',
    JSON.stringify(sw2), sw2);
  await shot('qa_live_kenari_switch.png');
  const kenari0 = await state();
  await page.keyboard.press('KeyJ');
  for (let i = 0; i < 6; i++) {
    if (i > 0) await page.keyboard.press('KeyJ');
    await sleep(150);
    if (i === 3) await shot('qa_live_kenari_fight.png');
  }
  await sleep(220);
  await page.keyboard.press('KeyK');
  await sleep(220);
  await shot('qa_live_kenari_heavy.png');
  await sleep(700);
  const kenari1 = await state();
  const kenariHud = await hudSnapshot();
  results.metrics.kenari = { before: { score: kenari0.stats.score, kills: kenari0.stats.kills, musou: kenari0.musou }, after: { score: kenari1.stats.score, kills: kenari1.stats.kills, musou: kenari1.musou, hero: kenari1.hero, projectiles: kenari1.projectiles }, arrowSeen: true };
  check('kenari-fight', 'Kenari fights with J x6 + K after switch (score/musou/kills activity, no errors)', kenari1.hero === 'kenari' && kenari1.gs === 'playing' && (kenari1.stats.score > kenari0.stats.score || kenari1.musou > kenari0.musou || kenari1.stats.kills > kenari0.stats.kills),
    `score ${kenari0.stats.score}->${kenari1.stats.score} kills ${kenari0.stats.kills}->${kenari1.stats.kills} musou ${kenari0.musou}->${kenari1.musou} projectiles=${kenari1.projectiles}`, results.metrics.kenari);
  await checkHud('HUD-kenari', 'HUD values match while Kenari active');

  // Switch to Baruna (3) and fight
  await page.waitForFunction(() => window.__satria.game.switchCd <= 0.05, null, { timeout: 4000 });
  await sleep(100);
  await page.keyboard.press('Digit3');
  await sleep(380);
  const sw3 = await page.evaluate(() => { const g = __satria.game; return { active: g.activeId, heroRigsVisible: Object.fromEntries(Object.entries(g.heroRigs).map(([k, v]) => [k, v.group.visible])), hudHero: document.getElementById('hud-hero-name')?.textContent, switchCd: +g.switchCd.toFixed(2), cardActive: document.querySelector('.team-card.active')?.dataset.hero }; });
  check('switch-3-baruna', 'Key 3 switches to Baruna (rig + HUD + team card)', sw3.active === 'baruna' && sw3.heroRigsVisible.baruna === true && sw3.heroRigsVisible.kenari === false && sw3.hudHero === 'BARUNA' && sw3.cardActive === 'baruna',
    JSON.stringify(sw3), sw3);
  const baruna0 = await state();
  await page.keyboard.press('KeyJ');
  for (let i = 0; i < 6; i++) {
    if (i > 0) await page.keyboard.press('KeyJ');
    await sleep(155);
    if (i === 3) await shot('qa_live_baruna_fight.png');
  }
  await sleep(220);
  await page.keyboard.press('KeyK');
  await sleep(240);
  await shot('qa_live_baruna_heavy.png');
  await sleep(750);
  const baruna1 = await state();
  results.metrics.baruna = { before: { score: baruna0.stats.score, kills: baruna0.stats.kills, musou: baruna0.musou }, after: { score: baruna1.stats.score, kills: baruna1.stats.kills, musou: baruna1.musou, hero: baruna1.hero, projectiles: baruna1.projectiles } };
  check('baruna-fight', 'Baruna fights with J x6 + K after switch', baruna1.hero === 'baruna' && baruna1.gs === 'playing' && (baruna1.stats.score > baruna0.stats.score || baruna1.musou > baruna0.musou || baruna1.stats.kills > baruna0.stats.kills || baruna1.projectiles > 0),
    `score ${baruna0.stats.score}->${baruna1.stats.score} kills ${baruna0.stats.kills}->${baruna1.stats.kills} musou ${baruna0.musou}->${baruna1.musou} projectiles=${baruna1.projectiles}`, results.metrics.baruna);
  await checkHud('HUD-baruna', 'HUD values match while Baruna active (score>0, active card Baruna)', { requireScore: true });
  checkClean('input-clean', 'Zero console errors/warnings during keyboard input, ult and hero switches', m);

  // ---------- 4. PAUSE + CAMPAIGN BOSS FLOW ----------
  currentPhase = '4_pause';
  m = mark();
  console.log('\n=== 4. PAUSE ===');
  const pauseT0 = await page.evaluate(() => ({ paused: __satria.app.paused, modal: __satria.app.modal, time: __satria.game.stats.time, gtime: __satria.game.time }));
  await page.keyboard.press('Escape');
  await sleep(550);
  const pauseInfo = await page.evaluate(() => ({
    paused: __satria.app.paused, modal: __satria.app.modal, screen: __satria.app.screen,
    pauseActive: document.getElementById('screen-pause')?.classList.contains('active'),
    title: document.querySelector('#screen-pause h2')?.textContent,
    stats: document.getElementById('pause-stats')?.innerText,
    time: __satria.game.stats.time, gtime: __satria.game.time,
    resumeBtn: document.querySelector('#btn-resume .btn-label')?.textContent,
  }));
  results.metrics.pause = { before: pauseT0, during: pauseInfo };
  check('pause-open', 'Escape opens pause modal', pauseInfo.screen === 'game' && pauseInfo.paused === true && pauseInfo.modal === 'pause' && pauseInfo.pauseActive === true,
    `paused=${pauseInfo.paused} modal=${pauseInfo.modal} active=${pauseInfo.pauseActive} title=${JSON.stringify(pauseInfo.title)} resume=${JSON.stringify(pauseInfo.resumeBtn)}`, pauseInfo);
  check('pause-stats', 'Pause modal shows mission/kills/score stats', !!pauseInfo.stats && pauseInfo.stats.length > 10, JSON.stringify(pauseInfo.stats));
  await shot('qa_live_pause.png');
  await sleep(500);
  const pauseFrozen = await page.evaluate(() => ({ time: __satria.game.stats.time, gtime: __satria.game.time }));
  check('pause-freezes-time', 'Game timer frozen while paused', Math.abs(pauseFrozen.time - pauseInfo.time) < 0.02 && Math.abs(pauseFrozen.gtime - pauseInfo.gtime) < 0.02,
    `stats.time ${pauseInfo.time} -> ${pauseFrozen.time}, game.time ${pauseInfo.gtime} -> ${pauseFrozen.gtime}`);
  await clickId('btn-resume');
  await sleep(500);
  const resumeInfo = await page.evaluate(() => ({ paused: __satria.app.paused, modal: __satria.app.modal, pauseActive: document.getElementById('screen-pause')?.classList.contains('active'), gs: __satria.game.state, time: __satria.game.stats.time }));
  check('pause-resume', 'Clicking LANJUT GEBRAK resumes game', resumeInfo.paused === false && resumeInfo.modal === null && resumeInfo.pauseActive === false && resumeInfo.gs === 'playing' && resumeInfo.time > pauseFrozen.time,
    JSON.stringify(resumeInfo));
  checkClean('pause-clean', 'Zero console errors/warnings around pause/resume', m);

  // ---------- Stage 1 boss ----------
  currentPhase = '4_boss1';
  m = mark();
  console.log('\n=== 4a. BOSS 1 (PREMAN PASAR) ===');
  await page.evaluate(() => { const g = window.__satria.game; for (const id of Object.keys(g.team)) { g.team[id].hp = g.team[id].maxHp; } g.quotaKills = g.stage.quota; });
  await page.waitForFunction(() => { const g = window.__satria.game; return g.boss && g.bossSpawned && g.boss.state !== 'intro'; }, null, { timeout: 16000 });
  await sleep(450);
  await startBossAttackSampler();
  const boss1 = await state();
  await hudBossSync('boss1');
  check('boss1-spawn', 'Stage-1 boss (Preman Pasar) spawns with rig after intro', boss1.boss && boss1.boss.kind === 'preman' && boss1.boss.phase === 1 && boss1.boss.rigExists && boss1.boss.rigGroupVisible === true && boss1.boss.rigInScene,
    `boss=${boss1.boss?.name} kind=${boss1.boss?.kind} hp=${boss1.boss?.hp}/${boss1.boss?.maxHp} rig=${boss1.boss?.rigExists} height=${boss1.boss?.rigHeight} pos=${JSON.stringify(boss1.boss?.rigPos)}`, boss1.boss);
  await shot('qa_live_boss1.png');
  await sleep(1100);
  await shot('qa_live_boss1_attack.png');
  await sleep(1400);
  const boss1Samples = await stopBossAttackSampler();
  await shot('qa_live_boss1_attack2.png');
  const boss1Attacks = [...new Set(boss1Samples.map((s) => s.act).filter(Boolean))];
  const boss1States = [...new Set(boss1Samples.map((s) => s.state))];
  results.metrics.boss1Samples = boss1Samples;
  check('boss1-attacks', 'Boss 1 performs attacks during 2.5s observation', boss1Samples.some((s) => s.state === 'attack' && s.act),
    `states=[${boss1States.join(',')}] attacks=[${boss1Attacks.join(',')}] samples=${boss1Samples.length} playerHp=${boss1Samples.at(-1)?.playerHp}`, { attacks: boss1Attacks, states: boss1States });
  const boss1After = await state();
  check('boss1-still-alive', 'Player survives boss 1 observation window', boss1After.gs === 'playing' && Object.values(boss1After.alive).some(Boolean),
    `gs=${boss1After.gs} hp=${JSON.stringify(boss1After.hp)}`);
  // Kill boss 1 with a real applyPlayerHit
  await page.evaluate(() => { const g = window.__satria.game; for (const id of Object.keys(g.team)) { g.team[id].hp = g.team[id].maxHp; } const b = g.boss; b.invuln = 0; b.hp = 5; g.applyPlayerHit(b, { dmg: 500, knock: 0, hitstop: 0.02, heavy: true }, { sx: g.player.x, sy: g.player.y, angle: 0, dirX: 1, dirY: 0, color: '#ffd24a', heroId: g.activeId }); });
  await sleep(700);
  await shot('qa_live_boss1_dying.png');
  await waitScreen('upgrade', 12000);
  await sleep(700);
  const up1 = await page.evaluate(() => ({ screen: __satria.app.screen, kicker: document.getElementById('upgrade-kicker')?.textContent, cards: [...document.querySelectorAll('.upgrade-card')].map((c) => c.dataset.id), title: document.querySelector('#screen-upgrade h2')?.textContent }));
  check('upgrade-1', 'Boss 1 defeat opens upgrade screen with 3 cards', up1.screen === 'upgrade' && up1.cards.length === 3, JSON.stringify(up1), up1);
  await shot('qa_live_upgrade.png');
  checkClean('boss1-clean', 'Zero console errors/warnings through boss 1 fight', m);

  // ---------- Stage 2 + boss 2 ----------
  currentPhase = '4_boss2';
  m = mark();
  console.log('\n=== 4b. STAGE 2 + BOSS 2 (TAIPAN) ===');
  await page.click('.upgrade-card');
  await waitScreen('brief', 6000);
  await sleep(350);
  const brief2 = await page.evaluate(() => ({ no: document.getElementById('brief-no')?.textContent, name: document.getElementById('brief-name')?.textContent, goLabel: document.querySelector('#btn-mission-go .btn-label')?.textContent, stage: __satria.app.stage }));
  check('brief-2', 'Upgrade pick leads to stage 2 brief', brief2.stage === 2 && !!brief2.name, JSON.stringify(brief2), brief2);
  await clickId('btn-mission-go');
  await page.waitForFunction(() => { const s = window.__satria; return s.app.screen === 'game' && !s.app.transitioning && s.game.state === 'playing' && s.game.stageId === 2; }, null, { timeout: 10000 });
  await sleep(1600);
  const stage2 = await state();
  check('stage2-start', 'Stage 2 starts (Dermaga Lintah) as Baruna with 3D rigs', stage2.screen === 'game' && stage2.stageId === 2 && stage2.gs === 'playing' && stage2.hero === 'baruna',
    `stage=${stage2.stageId} hero=${stage2.hero} enemies=${stage2.totalEnemies} rigs=${JSON.stringify(stage2.heroRigsVisible)}`, { stageId: stage2.stageId, hero: stage2.hero, totalEnemies: stage2.totalEnemies, heroRigsVisible: stage2.heroRigsVisible });
  await shot('qa_live_stage2_start.png');
  await page.evaluate(() => { const g = window.__satria.game; for (const id of Object.keys(g.team)) { g.team[id].hp = g.team[id].maxHp; } g.quotaKills = g.stage.quota; });
  await page.waitForFunction(() => { const g = window.__satria.game; return g.boss && g.bossSpawned && g.boss.state !== 'intro'; }, null, { timeout: 16000 });
  await sleep(450);
  await startBossAttackSampler();
  const boss2 = await state();
  await hudBossSync('boss2');
  check('boss2-spawn', 'Stage-2 boss (Taipan) spawns with rig after intro', boss2.boss && boss2.boss.kind === 'taipan' && boss2.boss.phase === 1 && boss2.boss.rigExists && boss2.boss.rigGroupVisible === true && boss2.boss.rigInScene,
    `boss=${boss2.boss?.name} kind=${boss2.boss?.kind} hp=${boss2.boss?.hp}/${boss2.boss?.maxHp} rigHeight=${boss2.boss?.rigHeight} rigPos=${JSON.stringify(boss2.boss?.rigPos)}`, boss2.boss);
  await shot('qa_live_boss2.png');
  await sleep(1300);
  await shot('qa_live_boss2_attack.png');
  await sleep(900);
  const boss2Samples = await stopBossAttackSampler();
  results.metrics.boss2Samples = boss2Samples;
  check('boss2-attacks', 'Boss 2 performs attacks during observation window', boss2Samples.some((s) => s.state === 'attack' && s.act),
    `states=[${[...new Set(boss2Samples.map((s) => s.state))].join(',')}] attacks=[${[...new Set(boss2Samples.map((s) => s.act).filter(Boolean))].join(',')}]`);
  await page.evaluate(() => { const g = window.__satria.game; for (const id of Object.keys(g.team)) { g.team[id].hp = g.team[id].maxHp; } const b = g.boss; b.invuln = 0; b.hp = 5; g.applyPlayerHit(b, { dmg: 500, knock: 0, hitstop: 0.02, heavy: true }, { sx: g.player.x, sy: g.player.y, angle: 0, dirX: 1, dirY: 0, color: '#ffd24a', heroId: g.activeId }); });
  await waitScreen('upgrade', 12000);
  await sleep(600);
  const up2 = await page.evaluate(() => ({ cards: [...document.querySelectorAll('.upgrade-card')].map((c) => c.dataset.id), kicker: document.getElementById('upgrade-kicker')?.textContent }));
  check('upgrade-2', 'Boss 2 defeat opens upgrade screen with 3 cards', up2.cards.length === 3, JSON.stringify(up2), up2);
  await page.click('.upgrade-card');
  await waitScreen('brief', 6000);
  await sleep(350);
  const brief3 = await page.evaluate(() => ({ no: document.getElementById('brief-no')?.textContent, name: document.getElementById('brief-name')?.textContent, stage: __satria.app.stage }));
  check('brief-3', 'Upgrade pick leads to stage 3 brief', brief3.stage === 3 && !!brief3.name, JSON.stringify(brief3), brief3);
  await shot('qa_live_brief3.png');
  checkClean('boss2-clean', 'Zero console errors/warnings through stage 2 + boss 2', m);

  // ---------- Stage 3 + Koruptor -> Raksasa -> ending ----------
  currentPhase = '4_boss3';
  m = mark();
  console.log('\n=== 4c. STAGE 3 + KORUPTOR -> RAKSASA -> ENDING ===');
  await clickId('btn-mission-go');
  await page.waitForFunction(() => { const s = window.__satria; return s.app.screen === 'game' && !s.app.transitioning && s.game.state === 'playing' && s.game.stageId === 3; }, null, { timeout: 10000 });
  await sleep(1600);
  const stage3 = await state();
  check('stage3-start', 'Stage 3 starts (Menara Anggaran) as Baruna', stage3.screen === 'game' && stage3.stageId === 3 && stage3.gs === 'playing' && stage3.hero === 'baruna',
    `stage=${stage3.stageId} hero=${stage3.hero} enemies=${stage3.totalEnemies} runMode=${stage3.runMode}`, { stageId: stage3.stageId, hero: stage3.hero, totalEnemies: stage3.totalEnemies, runMode: stage3.runMode });
  await shot('qa_live_stage3_start.png');
  await page.evaluate(() => { const g = window.__satria.game; for (const id of Object.keys(g.team)) { g.team[id].hp = g.team[id].maxHp; } g.quotaKills = g.stage.quota; });
  await page.waitForFunction(() => { const g = window.__satria.game; return g.boss && g.bossSpawned && g.boss.state !== 'intro'; }, null, { timeout: 16000 });
  await sleep(600);
  const kor1 = await state();
  await hudBossSync('koruptor-p1');
  check('koruptor-p1', 'Sang Koruptor phase 1 spawns with rig', kor1.boss && kor1.boss.kind === 'koruptor' && kor1.boss.phase === 1 && kor1.boss.rigExists && kor1.boss.rigGroupVisible === true,
    `boss=${kor1.boss?.name} kind=${kor1.boss?.kind} phase=${kor1.boss?.phase} hp=${kor1.boss?.hp}/${kor1.boss?.maxHp} rigHeight=${kor1.boss?.rigHeight}`, kor1.boss);
  await shot('qa_live_koruptor_p1.png');
  await startBossAttackSampler();
  await sleep(1000);
  const korSamples = await stopBossAttackSampler();
  results.metrics.koruptorP1Samples = korSamples;
  check('koruptor-p1-attacks', 'Koruptor phase 1 acts (attack/idle) during 1s observation', korSamples.length > 0, `states=[${[...new Set(korSamples.map((s) => s.state))].join(',')}] acts=[${[...new Set(korSamples.map((s) => s.act).filter(Boolean))].join(',')}]`);
  // trigger phase 2 with real applyPlayerHit
  await page.evaluate(() => { const g = window.__satria.game; for (const id of Object.keys(g.team)) { g.team[id].hp = g.team[id].maxHp; } const b = g.boss; b.invuln = 0; b.hp = 5; g.applyPlayerHit(b, { dmg: 500, knock: 0, hitstop: 0.02, heavy: true }, { sx: g.player.x, sy: g.player.y, angle: 0, dirX: 1, dirY: 0, color: '#ffd24a', heroId: g.activeId }); });
  await sleep(420);
  await shot('qa_live_koruptor_transform.png');
  const trans = await page.evaluate(() => {
    const g = window.__satria.game, b = g.boss;
    return {
      screen: __satria.app.screen, gs: g.state, kind: b?.kind, phase: b?.phase, name: b?.name, title: b?.title, state: b?.state,
      cutinShow: document.getElementById('boss-cutin')?.classList.contains('show'),
      cutinKicker: document.getElementById('boss-cutin-kicker')?.textContent,
      cutinName: document.getElementById('boss-cutin-name')?.textContent,
      cutinTitle: document.getElementById('boss-cutin-title')?.textContent,
      titleBannerShow: document.getElementById('stage-banner')?.classList.contains('show'),
      hasRig: !!b?.rig, rigHeight: b?.rig?.height ?? null,
      hudPhase: document.getElementById('boss-phase')?.textContent, hudBossName: document.getElementById('boss-name')?.textContent,
    };
  });
  results.metrics.transform = trans;
  check('koruptor-transform', 'Koruptor phase 2 triggers transformation cut-in', trans.kind === 'raksasa' && trans.phase === 2 && trans.state === 'phase' && trans.cutinShow === true && /TRANSFORMASI/i.test(trans.cutinKicker || ''),
    `kind=${trans.kind} phase=${trans.phase} state=${trans.state} cutinShow=${trans.cutinShow} kicker=${JSON.stringify(trans.cutinKicker)} cutinName=${JSON.stringify(trans.cutinName)}`, trans);
  // wait for phase transition to end and rig to update
  await page.waitForFunction(() => { const g = window.__satria.game; return g.boss && g.boss.phase === 2 && g.boss.state === 'idle'; }, null, { timeout: 16000 });
  await sleep(300);
  const rak0 = await state();
  await hudBossSync('raksasa-p2');
  check('raksasa-rig', 'Raksasa phase 2 has boss.rig attached with height 320', !!rak0.boss && rak0.boss.kind === 'raksasa' && rak0.boss.rigExists === true && rak0.boss.rigHeight === 320 && rak0.boss.rigGroupVisible === true && rak0.boss.rigInScene === true && rak0.boss.rigHasUpdate === true && rak0.boss.rigIsBossRig === true,
    `rigExists=${rak0.boss?.rigExists} rigHeight=${rak0.boss?.rigHeight} (expected 320) visible=${rak0.boss?.rigGroupVisible} inScene=${rak0.boss?.rigInScene} isBossRig=${rak0.boss?.rigIsBossRig} hasUpdate=${rak0.boss?.rigHasUpdate} scale=${JSON.stringify(rak0.boss?.rigScale)} pos=${JSON.stringify(rak0.boss?.rigPos)} e.height=${rak0.boss?.height} e.radius?`, rak0.boss);
  await shot('qa_live_raksasa_p2_spawn.png');
  // project rig/body to camera NDC + sample attack states over 2.8s
  await startBossAttackSampler();
  const proj = await page.evaluate(() => {
    const g = window.__satria.game, b = g.boss;
    if (!b || !b.rig || !g.camera) return null;
    g.camera.updateMatrixWorld();
    g.camera.updateProjectionMatrix();
    const out = {};
    for (const [name, dy] of [['feet', 0], ['mid', 150], ['top', 300], ['rigHeight', b.rig.height || 320]]) {
      const v = b.rig.group.position.clone();
      v.y += dy;
      const w = v.clone();
      v.project(g.camera);
      out[name] = { world: [Math.round(w.x), Math.round(w.y + dy), Math.round(w.z)], ndc: [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)], onScreen: v.x > -1 && v.x < 1 && v.y > -1 && v.y < 1 && v.z > -1 && v.z < 1.01 };
    }
    return { boss: { x: b.x, y: b.y, kind: b.kind, height: b.height, rigHeight: b.rig.height }, cam: { x: +g.camera.position.x.toFixed(1), y: +g.camera.position.y.toFixed(1), z: +g.camera.position.z.toFixed(1) }, points: out };
  });
  results.metrics.raksasaProjection = proj;
  check('raksasa-onscreen', 'Raksasa rig projects on-screen in camera view', !!(proj && proj.points && (proj.points.mid.onScreen || proj.points.top.onScreen) && proj.points.feet.onScreen),
    proj ? `feet=${JSON.stringify(proj.points.feet.ndc)} mid=${JSON.stringify(proj.points.mid.ndc)} top=${JSON.stringify(proj.points.top.ndc)} onScreen=${JSON.stringify(Object.fromEntries(Object.entries(proj.points).map(([k, v]) => [k, v.onScreen])))}` : 'projection unavailable', proj);
  await sleep(950);
  await shot('qa_live_raksasa_p2.png');
  await sleep(950);
  await shot('qa_live_raksasa_p2_attack.png');
  await sleep(950);
  const rakSamples = await stopBossAttackSampler();
  results.metrics.raksasaSamples = rakSamples;
  const rak1 = await state();
  check('raksasa-p2-fight', 'Raksasa rig still valid & visible after 2.8s of fighting', rak1.boss && rak1.boss.rigExists && rak1.boss.rigHeight === 320 && rak1.boss.rigGroupVisible === true && rak1.boss.rigInScene === true && rak1.gs === 'playing',
    `rigExists=${rak1.boss?.rigExists} rigHeight=${rak1.boss?.rigHeight} visible=${rak1.boss?.rigGroupVisible} rigPos=${JSON.stringify(rak1.boss?.rigPos)} e.pos=(${rak1.boss?.x},${rak1.boss?.y}) states=[${[...new Set(rakSamples.map((s) => s.state))].join(',')}] acts=[${[...new Set(rakSamples.map((s) => s.act).filter(Boolean))].join(',')}]`, { boss: rak1.boss, states: [...new Set(rakSamples.map((s) => s.state))], acts: [...new Set(rakSamples.map((s) => s.act).filter(Boolean))], perf: rak1.perf });
  await checkHud('HUD-raksasa', 'HUD values match during Raksasa phase 2', { allowBoss: true });
  // kill Raksasa
  await page.evaluate(() => { const g = window.__satria.game; const b = g.boss; b.invuln = 0; b.hp = 5; b.exposedT = 0; g.applyPlayerHit(b, { dmg: 500, knock: 0, hitstop: 0.02, heavy: true }, { sx: g.player.x, sy: g.player.y, angle: 0, dirX: 1, dirY: 0, color: '#ffd24a', heroId: g.activeId }); });
  await sleep(650);
  await shot('qa_live_raksasa_dying.png');
  await waitScreen('end', 15000);
  await sleep(900);
  const ending = await page.evaluate(() => {
    const se = document.getElementById('screen-end');
    const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), visible: b.width > 1 && b.height > 1 && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' }; };
    return {
      screen: __satria.app.screen, modal: __satria.app.modal, gs: __satria.game.state,
      endActive: se?.classList.contains('active'), defeatClass: se?.classList.contains('defeat'),
      kicker: document.getElementById('end-kicker')?.textContent, title: document.getElementById('end-title')?.textContent,
      subtitle: document.getElementById('end-subtitle')?.textContent,
      rank: document.getElementById('end-rank-letter')?.textContent, rankLabel: document.getElementById('end-rank-label')?.textContent,
      stats: [...document.querySelectorAll('#end-stats .stat-tile')].map((t) => t.innerText.replace(/\n/g, ': ')),
      epilogue: document.getElementById('end-epilogue')?.innerText.slice(0, 180),
      nextLabel: document.querySelector('#btn-end-next .btn-label')?.textContent,
      menuLabel: document.getElementById('btn-end-menu')?.textContent.trim(),
      nextVisible: r('#btn-end-next'), menuVisible: r('#btn-end-menu'),
      lastEndResult: __satria.app.lastEndResult ? { victory: __satria.app.lastEndResult.victory, final: __satria.app.lastEndResult.final, mode: __satria.app.lastEndResult.mode, stageId: __satria.app.lastEndResult.stageId } : null,
      endMode: __satria.app.lastEndMode,
    };
  });
  results.metrics.ending = ending;
  check('ending-screen', 'Finishing Raksasa leads to campaign ending screen', ending.screen === 'end' && ending.endActive && !ending.defeatClass && ending.lastEndResult?.victory === true && ending.lastEndResult?.final === true && !!ending.title && ending.stats.length === 6,
    `title=${JSON.stringify(ending.title)} kicker=${JSON.stringify(ending.kicker)} rank=${ending.rank}/${ending.rankLabel} stats=${ending.stats.length} next=${JSON.stringify(ending.nextLabel)} menu=${JSON.stringify(ending.menuLabel)}`, ending);
  await shot('qa_live_ending.png');
  checkClean('boss3-clean', 'Zero console errors/warnings through stage 3, transformation, Raksasa and ending', m);

  // ---------- 5. DEFEAT PATH via LANGSUNG BOSS + COBA LAGI ----------
  currentPhase = '5_defeat_retry';
  m = mark();
  console.log('\n=== 5. BOSS RUSH -> DEFEAT -> COBA LAGI ===');
  await clickId('btn-end-menu');
  await waitScreen('title', 8000);
  await sleep(600);
  const backTitle = await page.evaluate(() => ({ screen: __satria.app.screen, runMode: __satria.app.runMode, titleActive: document.getElementById('screen-title')?.classList.contains('active'), runStarted: __satria.app.runStarted }));
  check('back-to-title', 'MENU UTAMA returns to title screen', backTitle.screen === 'title' && backTitle.titleActive === true, JSON.stringify(backTitle));
  await clickId('btn-bossrush');
  await waitScreen('select', 8000);
  await sleep(450);
  const brSelect = await page.evaluate(() => ({ screen: __satria.app.screen, runMode: __satria.app.runMode, deployLabel: document.querySelector('#btn-deploy .btn-label')?.textContent, selected: __satria.app.selectedHero }));
  check('bossrush-select', 'LANGSUNG BOSS opens hero select in bossrush mode', brSelect.screen === 'select' && brSelect.runMode === 'bossrush' && brSelect.deployLabel === 'GASKEUN! LAWAN KORUPTOR',
    JSON.stringify(brSelect), brSelect);
  // Different hero from campaign run (campaign used Lodaya) -> Kenari
  await page.click('.hero-card[data-hero="kenari"]');
  await sleep(420);
  const brSel = await page.evaluate(() => ({ selectedHero: __satria.app.selectedHero, selected: [...document.querySelectorAll('.hero-card.selected')].map((c) => c.dataset.hero) }));
  check('bossrush-hero', 'Different hero (Kenari) selected for boss rush', brSel.selectedHero === 'kenari' && brSel.selected.length === 1 && brSel.selected[0] === 'kenari', JSON.stringify(brSel));
  await shot('qa_live_bossrush_select.png');
  await clickId('btn-deploy');
  await page.waitForFunction(() => { const s = window.__satria; return s.app.screen === 'game' && !s.app.transitioning && s.game.state === 'playing' && s.game.stage?.bossRush === true; }, null, { timeout: 10000 });
  await page.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
  const brStart = await state();
  check('bossrush-start', 'Boss rush starts directly with Kenari on stage 3', brStart.screen === 'game' && brStart.bossRush === true && brStart.stageId === 3 && brStart.hero === 'kenari' && brStart.runMode === 'bossrush' && brStart.gs === 'playing',
    `stageId=${brStart.stageId} hero=${brStart.hero} bossRush=${brStart.bossRush} runMode=${brStart.runMode}`, { stageId: brStart.stageId, hero: brStart.hero, bossRush: brStart.bossRush, runMode: brStart.runMode, hp: brStart.hp });
  await sleep(600);
  await shot('qa_live_bossrush_start.png');
  await page.waitForFunction(() => { const g = window.__satria.game; return g.boss && g.bossSpawned && g.boss.state !== 'intro'; }, null, { timeout: 14000 });
  await sleep(450);
  const brBoss = await state();
  check('bossrush-boss', 'Boss rush spawns Sang Koruptor after intro', brBoss.boss && brBoss.boss.kind === 'koruptor' && brBoss.boss.rigExists === true && brBoss.gs === 'playing',
    `boss=${brBoss.boss?.name} state=${brBoss.boss?.state} rig=${brBoss.boss?.rigExists} rigHeight=${brBoss.boss?.rigHeight}`, brBoss.boss);
  await shot('qa_live_bossrush_boss.png');

  // Defeat all 3 heroes via low hp + damagePlayer(9999)
  const defeatTrace = [];
  let defeatState = null;
  for (let attempt = 0; attempt < 40; attempt++) {
    const cur = await page.evaluate(() => { const s = window.__satria, g = s.game; return { screen: s.app.screen, transitioning: s.app.transitioning, state: g.state, active: g.activeId, downAnim: +g.downAnim.toFixed(2), alive: Object.fromEntries(Object.entries(g.team).map(([k, v]) => [k, v.alive])), hp: Object.fromEntries(Object.entries(g.team).map(([k, v]) => [k, Math.round(v.hp)])), autoSwitch: g.autoSwitch }; });
    defeatTrace.push({ ...cur, attempt });
    if (cur.screen === 'end' || cur.screen === 'upgrade') { defeatState = cur; break; }
    if (cur.transitioning) { await sleep(250); continue; }
    if (cur.downAnim > 0 || cur.autoSwitch) { await sleep(280); continue; }
    if (cur.state === 'defeat' || cur.state === 'finishing') { await sleep(350); continue; }
    await page.evaluate(() => {
      const g = window.__satria.game;
      for (const id of Object.keys(g.team)) { if (g.team[id].alive) g.team[id].hp = 5; }
      g.player.invuln = 0; g.player.dash = null; g.player.ult = null; g.player.attack = null;
      g.damagePlayer(9999, g.player.x + 20, g.player.y, { kb: 0 });
    });
    await sleep(260);
  }
  results.metrics.defeatTrace = defeatTrace;
  let defeatShown = false;
  try {
    await page.waitForFunction(() => { const s = window.__satria; return s.app.screen === 'end' && !s.app.transitioning; }, null, { timeout: 12000 });
    defeatShown = true;
  } catch (_) { defeatShown = false; }
  const dEnd = await page.evaluate(() => {
    const s = window.__satria, se = document.getElementById('screen-end');
    const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { text: el.innerText.trim(), w: Math.round(b.width), h: Math.round(b.height), x: Math.round(b.x), y: Math.round(b.y), display: cs.display, visibility: cs.visibility, disabled: !!el.disabled, pointerEvents: cs.pointerEvents }; };
    return {
      screen: s.app.screen, modal: s.app.modal, gs: s.game.state, endActive: se?.classList.contains('active'), defeatClass: se?.classList.contains('defeat'),
      kicker: document.getElementById('end-kicker')?.textContent, title: document.getElementById('end-title')?.textContent,
      subtitle: document.getElementById('end-subtitle')?.textContent,
      rankDisplay: document.getElementById('end-rank')?.style.display,
      stats: [...document.querySelectorAll('#end-stats .stat-tile')].map((t) => t.innerText.replace(/\n/g, ': ')),
      epilogue: document.getElementById('end-epilogue')?.innerText.slice(0, 200),
      next: r('#btn-end-next'), nextLabel: document.querySelector('#btn-end-next .btn-label')?.textContent,
      menu: r('#btn-end-menu'), menuLabel: document.getElementById('btn-end-menu')?.innerText.trim(),
      lastEndResult: s.app.lastEndResult ? { victory: s.app.lastEndResult.victory, final: s.app.lastEndResult.final, mode: s.app.lastEndResult.mode, stageId: s.app.lastEndResult.stageId, hero: s.app.selectedHero } : null,
      lastEndMode: s.app.lastEndMode,
      activeHeroAtEnd: s.game.activeId,
      teamAlive: s.game.team,
    };
  });
  results.metrics.defeat = dEnd;
  check('defeat-reached', 'All 3 heroes down triggers defeat flow', defeatShown && dEnd.screen === 'end' && dEnd.defeatClass === true && dEnd.lastEndResult?.victory === false,
    `shown=${defeatShown} screen=${dEnd.screen} defeatClass=${dEnd.defeatClass} lastResult=${JSON.stringify(dEnd.lastEndResult)} statsTime=${dEnd.stats?.[0]}`, { traceTail: defeatTrace.slice(-8), dEnd });
  check('defeat-content', 'Defeat screen shows OPERASI GAGAL / TUMBANG DULU, BRO! and stats', dEnd.kicker === 'OPERASI GAGAL' && dEnd.title === 'TUMBANG DULU, BRO!' && dEnd.stats.length === 6 && dEnd.rankDisplay === 'none',
    `kicker=${JSON.stringify(dEnd.kicker)} title=${JSON.stringify(dEnd.title)} stats=${dEnd.stats.length} rankDisplay=${JSON.stringify(dEnd.rankDisplay)}`, { kicker: dEnd.kicker, title: dEnd.title, stats: dEnd.stats, epilogue: dEnd.epilogue });
  const cobaOk = dEnd.nextLabel === 'COBA LAGI' && dEnd.next && dEnd.next.display !== 'none' && dEnd.next.visibility !== 'hidden' && dEnd.next.w > 40 && dEnd.next.h > 20 && !dEnd.next.disabled;
  const menuOk = /MENU UTAMA/.test(dEnd.menuLabel || '') && dEnd.menu && dEnd.menu.display !== 'none' && dEnd.menu.visibility !== 'hidden' && dEnd.menu.w > 40 && dEnd.menu.h > 20 && !dEnd.menu.disabled;
  check('defeat-buttons', 'Defeat screen has visible COBA LAGI and MENU UTAMA buttons', cobaOk && menuOk,
    `COBA LAGI: label=${JSON.stringify(dEnd.nextLabel)} rect=${JSON.stringify(dEnd.next && { w: dEnd.next.w, h: dEnd.next.h, x: dEnd.next.x, y: dEnd.next.y })}; MENU UTAMA: label=${JSON.stringify(dEnd.menuLabel)} rect=${JSON.stringify(dEnd.menu && { w: dEnd.menu.w, h: dEnd.menu.h, x: dEnd.menu.x, y: dEnd.menu.y })}`, { next: dEnd.next, nextLabel: dEnd.nextLabel, menu: dEnd.menu, menuLabel: dEnd.menuLabel });
  await shot('qa_live_defeat.png');
  // Click COBA LAGI and verify retry
  await clickId('btn-end-next');
  await page.waitForFunction(() => { const s = window.__satria; return s.app.screen === 'game' && !s.app.transitioning && s.game.state === 'playing'; }, null, { timeout: 10000 });
  await sleep(800);
  const retry = await state();
  const retryHud = await hudSnapshot();
  results.metrics.retry = { state: retry, hud: { heroName: retryHud.heroName, hpText: retryHud.hpText, timer: retryHud.timer, score: retryHud.score, cards: retryHud.cards, hudHidden: retryHud.hudHidden } };
  check('retry-works', 'COBA LAGI restarts boss rush with full team, same hero, playing state', retry.screen === 'game' && retry.gs === 'playing' && retry.bossRush === true && retry.hero === 'kenari' && Object.values(retry.alive).every(Boolean) && retryHud.hudHidden === false && retryHud.heroName === 'KENARI' && retry.stats.kills === 0,
    `screen=${retry.screen} gs=${retry.gs} hero=${retry.hero} bossRush=${retry.bossRush} alive=${JSON.stringify(retry.alive)} hp=${JSON.stringify(retry.hp)} kills=${retry.stats.kills} hudName=${retryHud.heroName} hudHidden=${retryHud.hudHidden}`, { alive: retry.alive, hp: retry.hp, hero: retry.hero, bossRush: retry.bossRush, kills: retry.stats.kills, statsTime: retry.stats.time });
  await sleep(500);
  await shot('qa_live_retry.png');
  // verify boss spawns again in retry within 3s
  let retryBoss = null;
  try {
    await page.waitForFunction(() => { const g = window.__satria.game; return g.boss && g.bossSpawned; }, null, { timeout: 6000 });
    retryBoss = await state();
  } catch (_) { retryBoss = await state(); }
  check('retry-boss-respawns', 'Retry restarts boss encounter (boss spawns again)', !!(retryBoss && retryBoss.bossSpawned && retryBoss.boss),
    retryBoss && retryBoss.boss ? `boss=${retryBoss.boss.name} state=${retryBoss.boss.state} rig=${retryBoss.boss.rigExists} hp=${retryBoss.hp[retryBoss.hero]}` : 'no boss spawned after retry', retryBoss ? retryBoss.boss : null);
  checkClean('defeat-clean', 'Zero console errors/warnings through defeat, defeat screen and retry', m);
  await page.close();

  // ---------- 6. MOBILE VIEWPORT ----------
  currentPhase = '6_mobile';
  console.log('\n=== 6. MOBILE 390x844 DPR2 ===');
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  attachTelemetry(mobile, 'mobile');
  const mMark = mark();
  const mResp = await mobile.goto(LIVE, { waitUntil: 'load', timeout: 45000 });
  await mobile.waitForFunction(() => !!window.__satria, null, { timeout: 25000 });
  await sleep(1600);
  const mobInfo = await mobile.evaluate(() => {
    const s = window.__satria, t = s.title3;
    const vw = window.innerWidth, vh = window.innerHeight;
    const rectOf = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); const cx = Math.min(vw - 1, Math.max(1, r.left + r.width / 2)), cy = Math.min(vh - 1, Math.max(1, r.top + r.height / 2)); const top = document.elementFromPoint(cx, cy); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom), inside: r.left >= -1 && r.right <= vw + 1 && r.top >= -1 && r.bottom <= vh + 1, visible: cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.2 && r.width > 2 && r.height > 2, hitSelf: !!top && (top === el || el.contains(top) || top.contains(el)), topEl: top ? (top.id ? '#' + top.id : top.tagName + '.' + String(top.className || '').split(' ')[0]) : null }; };
    // visible offenders inside title screen
    const offenders = [];
    for (const el of document.querySelectorAll('#screen-title, #screen-title *')) {
      const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) continue;
      if (r.width < 2 || r.height < 2) continue;
      if (r.left < -1.5 || r.right > vw + 1.5) {
        offenders.push({ tag: el.tagName, id: el.id || null, cls: String(el.className || '').slice(0, 70), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), text: (el.innerText || '').trim().slice(0, 40) });
      }
    }
    const c = document.getElementById('menu-canvas');
    return {
      href: location.href, screen: s.app.screen, innerW: vw, innerH: vh, dpr: window.devicePixelRatio,
      docScrollW: document.scrollingElement.scrollWidth, docClientW: document.scrollingElement.clientWidth,
      docScrollH: document.scrollingElement.scrollHeight, docClientH: document.scrollingElement.clientHeight,
      bodyScrollW: document.body.scrollWidth, htmlScrollW: document.documentElement.scrollWidth,
      horizontalOverflow: document.scrollingElement.scrollWidth > vw + 1,
      offenders: offenders.slice(0, 25), offenderCount: offenders.length,
      title3Exists: !!t, heroKeys: t ? Object.keys(t.heroes || {}) : [],
      canvas: c ? { w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight } : null,
      els: {
        title: rectOf('#screen-title'), content: rectOf('.title-content'), logo: rectOf('.logo'), tagline: rectOf('#title-tagline'),
        start: rectOf('#btn-start'), bossrush: rectOf('#btn-bossrush'), howto: rectOf('#btn-howto'), credits: rectOf('#btn-credits'),
        mute: rectOf('#btn-mute-title'), footer: rectOf('.title-footer'), roster: rectOf('.title-roster'), topbar: rectOf('.title-topbar'),
      },
    };
  });
  const mobPix = await canvasSample(mobile, 'title');
  results.metrics.mobile = { info: mobInfo, pixels: mobPix };
  check('mobile-http', 'Mobile page loads live URL', mResp && mResp.status() === 200 && mobInfo.screen === 'title', `status=${mResp ? mResp.status() : 'none'} screen=${mobInfo.screen}`);
  check('mobile-viewport', 'Mobile viewport is 390x844 DPR 2', mobInfo.innerW === 390 && mobInfo.innerH === 844 && mobInfo.dpr === 2, `inner=${mobInfo.innerW}x${mobInfo.innerH} dpr=${mobInfo.dpr} canvas=${JSON.stringify(mobInfo.canvas)}`);
  check('mobile-no-hoverflow', 'Mobile title has no horizontal overflow (scrollWidth <= innerWidth + 1)', mobInfo.horizontalOverflow === false && mobInfo.docScrollW <= mobInfo.innerW + 1,
    `scrollingElement.scrollWidth=${mobInfo.docScrollW} clientWidth=${mobInfo.docClientW} innerWidth=${mobInfo.innerW}; body=${mobInfo.bodyScrollW} html=${mobInfo.htmlScrollW}; offenders=${mobInfo.offenderCount}`, { offenders: mobInfo.offenders });
  const mobEls = mobInfo.els;
  const mobButtonsOk = ['start', 'bossrush', 'howto', 'credits', 'mute'].every((k) => { const r = mobEls[k]; return r && r.visible && r.inside && r.hitSelf && r.w >= 24 && r.h >= 24; });
  check('mobile-title-usable', 'Mobile title CTA buttons visible, inside viewport and tappable', mobButtonsOk && mobInfo.title3Exists && mobInfo.heroKeys.length === 3,
    Object.entries(mobEls).filter(([k]) => ['start', 'bossrush', 'howto', 'credits', 'mute'].includes(k)).map(([k, r]) => `${k}:${r ? `${r.w}x${r.h}@${r.x},${r.y} inside=${r.inside} hit=${r.hitSelf} top=${r.topEl}` : 'null'}`).join(' | '), mobEls);
  check('mobile-title-3d', 'Mobile title 3D renders non-empty with 3 hero rigs', mobPix.ok && mobPix.nonEmptyRatio >= 0.3 && mobPix.distinctColors >= 15,
    `nonEmpty=${mobPix.nonEmptySamples}/${mobPix.sampleCount} (${mobPix.nonEmptyRatio}) colors=${mobPix.distinctColors} buffer=${mobPix.bufferW}x${mobPix.bufferH}`, mobPix);
  await shot('qa_live_mobile_title.png', mobile);
  // Tap the primary CTA to prove the title is usable on mobile
  let tapResult = null;
  try {
    await mobile.tap('#btn-start');
    await mobile.waitForFunction(() => { const s = window.__satria; return s.app.screen === 'story' && !s.app.transitioning; }, null, { timeout: 6000 });
    await sleep(350);
    tapResult = await mobile.evaluate(() => ({ screen: __satria.app.screen, storyTitle: document.getElementById('story-title')?.textContent, scrollW: document.scrollingElement.scrollWidth, innerW: window.innerWidth, offenders: [...document.querySelectorAll('#screen-story .story-frame, #screen-story .screen-head')].length }));
    await shot('qa_live_mobile_story.png', mobile);
  } catch (e) { tapResult = { error: e.message.split('\n')[0] }; }
  check('mobile-tap-start', 'Tapping MULAI OPERASI on mobile opens story', tapResult && tapResult.screen === 'story', JSON.stringify(tapResult), tapResult);
  checkClean('mobile-clean', 'Zero console errors/warnings/pageerrors on mobile title', mMark);

  // ---------- finalize ----------
  currentPhase = 'done';
  results.finishedAt = new Date().toISOString();
  results.summary = {
    totalChecks: results.checks.length,
    passed: results.checks.filter((c) => c.pass).length,
    failed: results.checks.filter((c) => !c.pass).length,
    consoleErrors: results.consoleErrors.length,
    consoleWarnings: results.consoleWarnings.length,
    pageErrors: results.pageErrors.length,
    requestFailures: results.requestFailures.length,
    httpErrors: results.httpErrors.length,
    uniqueWarnings: [...new Set(results.consoleWarnings.map((w) => `[${w.phase}] ${w.text}`))],
    uniqueErrors: [...new Set([...results.consoleErrors.map((w) => `[${w.phase}] ${w.text}`), ...results.pageErrors.map((w) => `[${w.phase}] ${w.message}`)])],
  };
  writeFileSync(path.join(OUT, 'qa3d_live_results.json'), JSON.stringify(results, null, 2));
  console.log('\n=== SUMMARY ===');
  console.log(JSON.stringify(results.summary, null, 2));
  console.log('Failed checks:');
  for (const f of results.failures) console.log(` - [${f.phase}] ${f.id}: ${f.label} — ${f.detail}`);
  console.log(`Shots: ${results.shots.map((s) => s.name).join(', ')}`);
} catch (err) {
  results.fatalError = { phase: currentPhase, message: err.message, stack: err.stack };
  console.error('\nFATAL at phase', currentPhase, err);
  try { if (page && !page.isClosed()) await page.screenshot({ path: path.join(OUT, 'qa_live_fatal.png') }); } catch (_) { /* ignore */ }
  try { writeFileSync(path.join(OUT, 'qa3d_live_results.json'), JSON.stringify(results, null, 2)); } catch (_) { /* ignore */ }
  process.exitCode = 1;
} finally {
  try { if (browser) await browser.close(); } catch (_) { /* ignore */ }
}
