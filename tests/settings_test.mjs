// SATRIA AMUK — Settings panel verification.
// Target: tests/settings_preview.html, served by Vite on port 5225.
//   E2E=1 npx vite --port 5225 --strictPort --bypass-lock
// The test auto-starts Vite on 5225 if nothing is listening there, so it can also
// be run directly with `node tests/settings_test.mjs`.
import { launch } from './browser.mjs';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 5225;
const BASE = `http://localhost:${PORT}`;
const URL = `${BASE}/tests/settings_preview.html`;
const OUT = path.resolve('tests/out');
fs.mkdirSync(OUT, { recursive: true });

let viteProc = null;
async function reachable() {
  try {
    const r = await fetch(URL);
    return r.ok;
  } catch (_) {
    return false;
  }
}
async function ensureServer() {
  if (await reachable()) return;
  const viteBin = path.resolve('node_modules/vite/bin/vite.js');
  viteProc = spawn(process.execPath, [viteBin, '--port', String(PORT), '--strictPort', '--bypass-lock'], {
    env: { ...process.env, E2E: '1' },
    stdio: 'ignore',
    detached: true,
  });
  for (let i = 0; i < 100; i++) {
    if (await reachable()) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Vite did not become reachable on port ${PORT}`);
}

const fails = [];
let passCount = 0;
function check(cond, msg, detail) {
  if (cond) {
    passCount += 1;
  } else {
    const extra = detail !== undefined ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : '';
    fails.push(msg + extra);
    console.error('  ✗ ' + msg + extra);
  }
}
function eq(actual, expected, msg) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  check(ok, msg, ok ? undefined : { got: actual, want: expected });
}
function section(name) {
  console.log('\n— ' + name);
}
const near = (a, b, tol = 1.5) => Math.abs(a - b) <= tol;

const DESKTOP_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';

const browser = await launch();
const allErrors = [];
function watch(page, tag) {
  page.on('console', (m) => {
    if (m.type() === 'error') allErrors.push(`[${tag}] console: ${m.text()}`);
  });
  page.on('pageerror', (e) => allErrors.push(`[${tag}] pageerror: ${e.message}`));
}
async function openPreview(ctxOpts, tag, initScript) {
  const ctx = await browser.newContext(ctxOpts);
  if (initScript) await ctx.addInitScript(initScript);
  const page = await ctx.newPage();
  watch(page, tag);
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.SP_TEST && window.SP_TEST.panel, null, { timeout: 15000 });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => {
    window.__snap = () => {
      const T = window.SP_TEST;
      const $ = (s) => document.querySelector(s);
      const store = JSON.parse(localStorage.getItem('satria_amuk_settings_v1') || 'null');
      const segState = (k) => Array.from(document.querySelectorAll(`.sp-seg-btn[data-sp="${k}"]`)).map((b) => `${b.dataset.value}:${b.classList.contains('active') ? 'A' : '-'}:${b.getAttribute('aria-pressed')}`);
      const tog = (k) => {
        const b = $(`[data-sp="${k}"]`);
        return { pressed: b.getAttribute('aria-pressed'), active: b.classList.contains('active'), txt: $(`[data-sp="${k}-txt"]`).textContent };
      };
      const muteBtn = $('[data-sp="mute"]');
      const fsBtn = $('[data-sp="fullscreen"]');
      return {
        store,
        events: T.logs.events.length,
        lastEvent: T.logs.events[T.logs.events.length - 1] || null,
        audioCalls: T.logs.audio.slice(),
        audioMuted: T.mockAudio.isMuted(),
        quality: segState('quality'),
        qualityNote: $('[data-sp="quality-note"]').textContent,
        qualityEff: $('[data-row="quality"]').dataset.effective || '',
        touch: segState('touch'),
        touchNote: $('[data-sp="touch-note"]').textContent,
        haptics: tog('haptics'),
        hapticsNote: $('[data-sp="haptics-note"]').textContent,
        shake: tog('shake'),
        shakeNote: $('[data-sp="shake-note"]').textContent,
        mute: { text: muteBtn.textContent.trim(), pressed: muteBtn.getAttribute('aria-pressed'), active: muteBtn.classList.contains('active') },
        muteNote: $('[data-sp="mute-note"]').textContent,
        fs: { hidden: fsBtn.hidden, disabled: fsBtn.disabled, text: fsBtn.textContent.trim(), pressed: fsBtn.getAttribute('aria-pressed'), active: fsBtn.classList.contains('active') },
        fsNote: $('[data-sp="fullscreen-note"]').textContent,
        status: $('[data-sp="status"]').textContent,
        statusWarn: $('[data-sp="status"]').classList.contains('is-warn'),
        resetText: $('[data-action="reset"]').textContent.trim(),
        resetArmed: $('[data-action="reset"]').classList.contains('armed'),
        isOpen: T.panel.isOpen(),
        onOpen: T.logs.onOpen,
        onClose: T.logs.onClose,
        bgEsc: T.logs.bgEsc,
      };
    };
  });
  return { ctx, page };
}

try {
  await ensureServer();

  // ======================================================================
  // 1. API SHAPE, DEFAULTS, PERSISTENCE, GUARDS
  // ======================================================================
  section('API shape & defaults');
  const { ctx: ctxA, page: pageA } = await openPreview({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, 'desktop');

  const shape = await pageA.evaluate(() => {
    const T = window.SP_TEST;
    const m = T.mod;
    return {
      exports: Object.keys(m).sort(),
      defaults: m.DEFAULT_SETTINGS,
      types: {
        load: typeof m.loadSettings,
        save: typeof m.saveSettings,
        reset: typeof m.resetSettings,
        isMobile: typeof m.isMobileDevice,
        eff: typeof m.effectiveQuality,
        touch: typeof m.touchEnabled,
        panel: typeof m.SettingsPanel,
      },
      methods: ['open', 'close', 'toggle', 'isOpen', 'refresh', 'destroy'].map((k) => typeof T.panel[k]),
      storedAtBoot: localStorage.getItem('satria_amuk_settings_v1'),
      defaultsUntouched: JSON.stringify(T.loadSettings()) === JSON.stringify(m.DEFAULT_SETTINGS),
    };
  });
  for (const k of ['DEFAULT_SETTINGS', 'SettingsPanel', 'effectiveQuality', 'isMobileDevice', 'loadSettings', 'resetSettings', 'saveSettings', 'touchEnabled']) {
    check(shape.exports.includes(k), `module exports ${k}`);
  }
  eq(shape.defaults, { quality: 'auto', touch: 'auto', haptics: true, shake: true, muted: false }, 'DEFAULT_SETTINGS exact shape');
  check(Object.values(shape.types).every((t) => t === 'function'), 'exported functions present');
  check(shape.methods.every((t) => t === 'function'), 'SettingsPanel methods present');
  check(shape.storedAtBoot === null, 'fresh load leaves storage empty', shape.storedAtBoot);
  check(shape.defaultsUntouched, 'loadSettings() equals defaults on fresh load');

  section('Persistence, validation, private-mode guards');
  const per = await pageA.evaluate(() => {
    const T = window.SP_TEST;
    const log = T.logs;
    const out = {};
    localStorage.removeItem('satria_amuk_settings_v1');
    log.events.length = 0;

    out.initial = T.loadSettings();

    // saveSettings partial merge + event + storage
    let n = log.events.length;
    out.saved1 = T.saveSettings({ quality: 'low' });
    out.ev1 = log.events.length - n;
    out.detail1 = log.events[log.events.length - 1];
    out.raw1 = JSON.parse(localStorage.getItem('satria_amuk_settings_v1'));

    n = log.events.length;
    out.saved2 = T.saveSettings({ haptics: false, touch: 'on' });
    out.ev2 = log.events.length - n;
    out.raw2 = JSON.parse(localStorage.getItem('satria_amuk_settings_v1'));
    out.load2 = T.loadSettings();

    // invalid patch values keep current values, unknown keys dropped
    out.savedBad = T.saveSettings({ quality: 'ultra', touch: 'maybe', haptics: 'yes', shake: 0, muted: 'no', junk: 1 });
    out.badKeys = Object.keys(out.savedBad).sort();
    out.rawBad = JSON.parse(localStorage.getItem('satria_amuk_settings_v1'));

    // load merged over defaults from partial / corrupt storage
    localStorage.setItem('satria_amuk_settings_v1', JSON.stringify({ quality: 'high' }));
    out.partialLoad = T.loadSettings();
    localStorage.setItem('satria_amuk_settings_v1', '{not json');
    out.corruptLoad = T.loadSettings();
    localStorage.setItem('satria_amuk_settings_v1', '42');
    out.numberLoad = T.loadSettings();
    localStorage.setItem('satria_amuk_settings_v1', JSON.stringify({ quality: 'nope', touch: 'nope', haptics: 0, shake: null, muted: 'x' }));
    out.bogusLoad = T.loadSettings();

    // reset
    localStorage.setItem('satria_amuk_settings_v1', JSON.stringify({ quality: 'high', touch: 'on', haptics: false, shake: false, muted: true }));
    n = log.events.length;
    out.resetRet = T.resetSettings();
    out.resetEv = log.events.length - n;
    out.resetDetail = log.events[log.events.length - 1];
    out.resetCleared = localStorage.getItem('satria_amuk_settings_v1') === null;
    out.afterResetLoad = T.loadSettings();

    // private-mode guards: storage throws -> no exceptions, still returns/broadcasts
    const origGet = Storage.prototype.getItem;
    const origSet = Storage.prototype.setItem;
    const origRem = Storage.prototype.removeItem;
    let threw = null;
    let guardSave = null;
    let guardLoad = null;
    let guardReset = null;
    try {
      Storage.prototype.getItem = function () { throw new Error('SecurityError'); };
      Storage.prototype.setItem = function () { throw new Error('QuotaExceededError'); };
      Storage.prototype.removeItem = function () { throw new Error('SecurityError'); };
      guardLoad = T.loadSettings();
      n = log.events.length;
      guardSave = T.saveSettings({ shake: false });
      out.guardSaveEv = log.events.length - n;
      guardReset = T.resetSettings();
    } catch (e) {
      threw = String(e);
    } finally {
      Storage.prototype.getItem = origGet;
      Storage.prototype.setItem = origSet;
      Storage.prototype.removeItem = origRem;
    }
    out.guardThrew = threw;
    out.guardLoad = guardLoad;
    out.guardSave = guardSave;
    out.guardReset = guardReset;

    // cleanup for UI tests
    localStorage.removeItem('satria_amuk_settings_v1');
    log.events.length = 0;
    return out;
  });

  eq(per.initial, { quality: 'auto', touch: 'auto', haptics: true, shake: true, muted: false }, 'fresh loadSettings = defaults');
  eq(per.saved1, { quality: 'low', touch: 'auto', haptics: true, shake: true, muted: false }, 'saveSettings({quality:low}) merges over defaults');
  eq(per.ev1, 1, 'saveSettings dispatches exactly one satria:settings event');
  eq(per.detail1, per.saved1, 'event.detail matches returned settings');
  eq(per.raw1, per.saved1, 'localStorage key satria_amuk_settings_v1 holds saved JSON');
  eq(per.saved2, { quality: 'low', touch: 'on', haptics: false, shake: true, muted: false }, 'second partial patch preserves earlier fields');
  eq(per.ev2, 1, 'second save dispatches one event');
  eq(per.raw2, per.saved2, 'storage updated after second save');
  eq(per.load2, per.saved2, 'loadSettings reads back persisted values');
  eq(per.savedBad, { quality: 'low', touch: 'on', haptics: false, shake: true, muted: false }, 'invalid/typed-wrong patch fields ignored');
  eq(per.badKeys, ['haptics', 'muted', 'quality', 'shake', 'touch'], 'saved object has exactly the five known keys');
  eq(per.rawBad, per.savedBad, 'sanitized values persisted');
  eq(per.partialLoad, { quality: 'high', touch: 'auto', haptics: true, shake: true, muted: false }, 'partial stored object merged over defaults');
  eq(per.corruptLoad, per.initial, 'corrupt JSON falls back to defaults');
  eq(per.numberLoad, per.initial, 'non-object JSON falls back to defaults');
  eq(per.bogusLoad, per.initial, 'bogus stored values fall back to defaults');
  eq(per.resetRet, per.initial, 'resetSettings returns defaults');
  eq(per.resetEv, 1, 'resetSettings dispatches one event');
  eq(per.resetDetail, per.initial, 'reset event detail = defaults');
  check(per.resetCleared, 'resetSettings removes localStorage key');
  eq(per.afterResetLoad, per.initial, 'loadSettings = defaults after reset');
  check(per.guardThrew === null, 'storage-exception guards never throw', per.guardThrew);
  eq(per.guardLoad, per.initial, 'loadSettings survives throwing storage');
  eq(per.guardSave, { quality: 'auto', touch: 'auto', haptics: true, shake: false, muted: false }, 'saveSettings still merges/returns with throwing storage');
  eq(per.guardSaveEv, 1, 'saveSettings still dispatches with throwing storage');
  eq(per.guardReset, per.initial, 'resetSettings survives throwing storage');

  // ======================================================================
  // 2. DEVICE HEURISTIC: isMobileDevice / effectiveQuality / touchEnabled
  // ======================================================================
  section('Device heuristic (mocked UA / pointer / touch / cores / screen)');
  const heur = await pageA.evaluate(() => {
    const T = window.SP_TEST;
    const realMM = window.matchMedia;
    const orig = {
      ua: Object.getOwnPropertyDescriptor(navigator, 'userAgent'),
      cores: Object.getOwnPropertyDescriptor(navigator, 'hardwareConcurrency'),
      touch: Object.getOwnPropertyDescriptor(navigator, 'maxTouchPoints'),
      iw: Object.getOwnPropertyDescriptor(window, 'innerWidth'),
      ih: Object.getOwnPropertyDescriptor(window, 'innerHeight'),
    };
    const restoreProp = (obj, prop, desc) => { try { if (desc) Object.defineProperty(obj, prop, desc); else delete obj[prop]; } catch (_) {} };
    const out = { cases: {}, errors: [] };
    function setEnv(env) {
      try {
        Object.defineProperty(navigator, 'userAgent', { configurable: true, value: env.ua });
        Object.defineProperty(navigator, 'hardwareConcurrency', { configurable: true, value: env.cores });
        Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: env.touch });
        window.matchMedia = (q) => ({ matches: q.includes('coarse') ? !!env.coarse : false, media: q, addEventListener() {}, removeEventListener() {} });
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: env.w });
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: env.h });
      } catch (e) {
        out.errors.push(String(e));
      }
    }
    function probe(name, env) {
      setEnv(env);
      out.cases[name] = {
        mobile: T.isMobileDevice(),
        autoQ: T.effectiveQuality({ quality: 'auto', touch: 'auto', haptics: true, shake: true, muted: false }),
        highQ: T.effectiveQuality({ quality: 'high' }),
        lowQ: T.effectiveQuality({ quality: 'low' }),
        autoTouch: T.touchEnabled({ touch: 'auto' }),
        onTouch: T.touchEnabled({ touch: 'on' }),
        offTouch: T.touchEnabled({ touch: 'off' }),
        defaultQ: (() => { localStorage.setItem('satria_amuk_settings_v1', JSON.stringify({ quality: 'auto', touch: 'auto', haptics: true, shake: true, muted: false })); return T.effectiveQuality(); })(),
        defaultTouch: T.touchEnabled(),
      };
    }
    const desktopUA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';
    const androidUA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36';
    const iphoneUA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';

    probe('desktopStrong', { ua: desktopUA, cores: 8, touch: 0, coarse: false, w: 1440, h: 900 });
    probe('desktopCores4', { ua: desktopUA, cores: 4, touch: 0, coarse: false, w: 1440, h: 900 });
    probe('desktopCores2', { ua: desktopUA, cores: 2, touch: 0, coarse: false, w: 1440, h: 900 });
    probe('desktopCoresUndef', { ua: desktopUA, cores: undefined, touch: 0, coarse: false, w: 1440, h: 900 });
    probe('androidHighCores', { ua: androidUA, cores: 8, touch: 5, coarse: true, w: 844, h: 390 });
    probe('iphoneUAOnly', { ua: iphoneUA, cores: 8, touch: 0, coarse: false, w: 1440, h: 900 });
    probe('touchCoarseOnly', { ua: desktopUA, cores: 8, touch: 5, coarse: true, w: 1440, h: 900 });
    probe('smallScreenTouchOnly', { ua: desktopUA, cores: 8, touch: 5, coarse: false, w: 390, h: 844 });
    probe('touchLaptopFinePointer', { ua: desktopUA, cores: 8, touch: 10, coarse: false, w: 1440, h: 900 });
    probe('tabletTouchCoarse', { ua: desktopUA, cores: 8, touch: 5, coarse: true, w: 1024, h: 768 });

    // restore
    window.matchMedia = realMM;
    restoreProp(navigator, 'userAgent', orig.ua);
    restoreProp(navigator, 'hardwareConcurrency', orig.cores);
    restoreProp(navigator, 'maxTouchPoints', orig.touch);
    restoreProp(window, 'innerWidth', orig.iw);
    restoreProp(window, 'innerHeight', orig.ih);
    localStorage.removeItem('satria_amuk_settings_v1');
    T.resetSettings();
    T.logs.events.length = 0;
    return out;
  });
  check(heur.errors.length === 0, 'environment mocking works in Chromium', heur.errors);
  const H = heur.cases;
  check(H.desktopStrong && H.desktopStrong.mobile === false, 'desktop strong: not mobile');
  check(H.desktopStrong.autoQ === 'high' && H.desktopStrong.defaultQ === 'high', 'desktop strong: auto quality = high (incl. default arg)');
  check(H.desktopStrong.highQ === 'high' && H.desktopStrong.lowQ === 'low', 'explicit high/low always respected');
  check(H.desktopStrong.autoTouch === false && H.desktopStrong.defaultTouch === false, 'desktop strong: auto touch = false');
  check(H.desktopStrong.onTouch === true && H.desktopStrong.offTouch === false, 'touch on/off overrides device');
  check(H.desktopCores4.mobile === false && H.desktopCores4.autoQ === 'low', 'hardwareConcurrency=4 auto quality = low');
  check(H.desktopCores2.autoQ === 'low', 'hardwareConcurrency=2 auto quality = low');
  check(H.desktopCoresUndef.autoQ === 'high', 'undefined hardwareConcurrency auto quality = high');
  check(H.androidHighCores.mobile === true && H.androidHighCores.autoQ === 'low', 'Android UA: mobile, auto quality = low despite 8 cores');
  check(H.androidHighCores.highQ === 'high' && H.androidHighCores.lowQ === 'low', 'Android: manual quality overrides apply');
  check(H.androidHighCores.autoTouch === true && H.androidHighCores.offTouch === false && H.androidHighCores.onTouch === true, 'Android: touch auto=true, off=false, on=true');
  check(H.iphoneUAOnly.mobile === true && H.iphoneUAOnly.autoQ === 'low', 'iPhone UA alone => mobile + low');
  check(H.touchCoarseOnly.mobile === true && H.touchCoarseOnly.autoQ === 'low', 'touch + coarse pointer => mobile + low');
  check(H.smallScreenTouchOnly.mobile === true && H.smallScreenTouchOnly.autoQ === 'low', 'small screen + touch => mobile + low');
  check(H.touchLaptopFinePointer.mobile === false && H.touchLaptopFinePointer.autoQ === 'high', 'touch laptop (fine pointer, desktop UA, large screen) => high');
  check(H.touchLaptopFinePointer.autoTouch === false, 'touch laptop auto touch = false');
  check(H.tabletTouchCoarse.mobile === true && H.tabletTouchCoarse.autoQ === 'low', 'tablet touch+coarse => mobile + low');

  // ======================================================================
  // 3. PANEL UI: open/close, controls, persistence, events, audio, reset
  // ======================================================================
  section('Desktop 1440×900 — open/close, focus, tap targets');
  // Deterministic desktop env: 8 cores, fine pointer, desktop UA
  await pageA.evaluate((ua) => {
    Object.defineProperty(navigator, 'userAgent', { configurable: true, value: ua });
    Object.defineProperty(navigator, 'hardwareConcurrency', { configurable: true, value: 8 });
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 0 });
    window.SP_TEST.panel.refresh();
    window.SP_TEST.logs.events.length = 0;
    window.SP_TEST.logs.audio.length = 0;
    window.SP_TEST.logs.onOpen = 0;
    window.SP_TEST.logs.onClose = 0;
    window.SP_TEST.logs.bgEsc = 0;
  }, DESKTOP_UA);

  const closedSnap = await pageA.evaluate(() => {
    const o = document.querySelector('.settings-overlay');
    const cs = getComputedStyle(o);
    const cnt = document.querySelectorAll('.settings-overlay').length;
    return { isOpen: window.SP_TEST.panel.isOpen(), cls: o.className, visibility: cs.visibility, opacity: cs.opacity, z: cs.zIndex, pos: cs.position, aria: o.getAttribute('aria-hidden'), cnt, hasClose: !!o.querySelector('.settings-close'), kicker: o.querySelector('.sp-kicker').textContent.trim(), title: o.querySelector('.sp-title').textContent.trim(), titleFont: getComputedStyle(o.querySelector('.sp-title')).fontFamily };
  });
  check(closedSnap.isOpen === false, 'panel starts closed');
  check(closedSnap.cls.includes('settings-overlay') && !closedSnap.cls.split(/\s+/).includes('open') && !closedSnap.cls.split(/\s+/).includes('active'), 'closed overlay lacks .open/.active');
  check(closedSnap.visibility === 'hidden' && closedSnap.opacity === '0', 'closed overlay hidden (visibility/opacity)', closedSnap);
  check(closedSnap.z === '55' && closedSnap.pos === 'fixed', 'overlay fixed with z-index 55', { z: closedSnap.z, pos: closedSnap.pos });
  check(closedSnap.aria === 'true', 'closed overlay aria-hidden=true');
  check(closedSnap.cnt === 1 && closedSnap.hasClose, 'overlay appended once to container with .settings-close');
  check(closedSnap.kicker === 'PENGATURAN' && closedSnap.title === 'ATUR GAME', 'kicker PENGATURAN + title ATUR GAME');
  check(/Anton/i.test(closedSnap.titleFont), 'title uses Anton', closedSnap.titleFont);

  await pageA.focus('#pv-settings');
  await pageA.evaluate(() => window.SP_TEST.panel.open());
  await pageA.waitForTimeout(420);

  const openSnap = await pageA.evaluate(() => {
    const T = window.SP_TEST;
    const o = document.querySelector('.settings-overlay');
    const cs = getComputedStyle(o);
    const r = o.getBoundingClientRect();
    const card = document.querySelector('.sp-card').getBoundingClientRect();
    const close = document.querySelector('.settings-close').getBoundingClientRect();
    const btns = Array.from(o.querySelectorAll('button')).filter((b) => b.offsetParent !== null).map((b) => { const q = b.getBoundingClientRect(); return { t: b.textContent.trim().slice(0, 20), w: Math.round(q.width), h: Math.round(q.height) }; });
    return {
      isOpen: T.panel.isOpen(),
      cls: o.className,
      aria: o.getAttribute('aria-hidden'),
      visibility: cs.visibility,
      opacity: cs.opacity,
      overlayRect: { x: r.x, y: r.y, w: r.width, h: r.height },
      vw: innerWidth, vh: innerHeight,
      card: { x: card.x, y: card.y, w: card.width, h: card.height },
      close: { x: close.x, y: close.y, w: close.width, h: close.height },
      activeIsClose: document.activeElement === o.querySelector('.settings-close'),
      activeClass: document.activeElement && document.activeElement.className,
      onOpen: T.logs.onOpen,
      snap: window.__snap(),
      btns,
    };
  });
  check(openSnap.isOpen === true, 'open() sets isOpen true');
  check(openSnap.cls.includes('open') && openSnap.cls.includes('active'), 'open() adds .open and .active');
  check(openSnap.aria === 'false', 'open overlay aria-hidden=false');
  check(openSnap.visibility === 'visible' && openSnap.opacity === '1', 'open overlay visible', { v: openSnap.visibility, o: openSnap.opacity });
  check(near(openSnap.overlayRect.x, 0) && near(openSnap.overlayRect.y, 0) && near(openSnap.overlayRect.w, openSnap.vw) && near(openSnap.overlayRect.h, openSnap.vh), 'overlay covers full viewport (fixed inset 0)', openSnap.overlayRect);
  check(openSnap.activeIsClose, 'open() focuses .settings-close', openSnap.activeClass);
  check(openSnap.onOpen === 1, 'onOpen callback fired once', openSnap.onOpen);
  check(openSnap.close.w >= 44 && openSnap.close.h >= 44, 'close button ≥ 44px tap target', openSnap.close);
  const smallTargets = openSnap.btns.filter((b) => b.w < 44 || b.h < 44);
  check(smallTargets.length === 0, 'all visible controls have ≥ 44px tap targets', smallTargets);
  check(openSnap.btns.length >= 10, 'expected interactive controls present', openSnap.btns.length);

  const d0 = openSnap.snap;
  eq(d0.quality, ['auto:A:true', 'high:-:false', 'low:-:false'], 'default: OTOMATIS active + aria-pressed');
  eq(d0.touch, ['auto:A:true', 'on:-:false', 'off:-:false'], 'default: touch AUTO active');
  eq(d0.haptics, { pressed: 'true', active: true, txt: 'ON' }, 'default: haptics ON');
  eq(d0.shake, { pressed: 'true', active: true, txt: 'ON' }, 'default: shake ON');
  eq(d0.mute.text, '♪ SUARA: ON', 'default mute button label');
  eq(d0.mute.pressed, 'false', 'default mute aria-pressed=false');
  check(d0.qualityNote.includes('Otomatis → TINGGI (perangkat kuat)') && d0.qualityNote.includes('Visual maksimal'), 'auto quality note shows effective TINGGI + reason', d0.qualityNote);
  check(d0.touchNote.includes('NONAKTIF'), 'desktop auto touch note shows NONAKTIF', d0.touchNote);
  check(d0.hapticsNote.includes('nonaktif'), 'haptics note reflects touch disabled on desktop', d0.hapticsNote);
  check(d0.shakeNote.includes('Matikan kalau pusing/ingin lebih tenang'), 'shake note mentions pusing/lebih tenang', d0.shakeNote);
  eq(d0.status, 'Tersimpan otomatis di perangkat ini.', 'default footer status');
  eq(d0.resetText, 'RESET PENGATURAN', 'reset label');

  section('Quality segments');
  await pageA.click('[data-sp="quality"][data-value="high"]');
  let s = await pageA.evaluate(() => window.__snap());
  eq(s.quality, ['auto:-:false', 'high:A:true', 'low:-:false'], 'TINGGI click: active + aria-pressed move');
  eq(s.store && s.store.quality, 'high', 'TINGGI persisted');
  eq(s.lastEvent && s.lastEvent.quality, 'high', 'TINGGI dispatches satria:settings(high)');
  eq(s.events, 1, 'TINGGI click dispatches one event');
  check(s.qualityNote === 'Aktif: TINGGI — Visual maksimal.', 'high note = Aktif: TINGGI — Visual maksimal.', s.qualityNote);
  eq(s.qualityEff, 'high', 'quality row data-effective=high');

  await pageA.click('[data-sp="quality"][data-value="low"]');
  s = await pageA.evaluate(() => window.__snap());
  eq(s.quality, ['auto:-:false', 'high:-:false', 'low:A:true'], 'HEMAT click: active state');
  eq(s.store.quality, 'low', 'HEMAT persisted');
  eq(s.lastEvent.quality, 'low', 'HEMAT dispatches event');
  check(s.qualityNote.includes('FPS lebih stabil di HP kelas menengah'), 'low note mentions FPS lebih stabil di HP kelas menengah', s.qualityNote);
  eq(s.qualityEff, 'low', 'quality row data-effective=low');

  await pageA.click('[data-sp="quality"][data-value="auto"]');
  s = await pageA.evaluate(() => window.__snap());
  eq(s.quality, ['auto:A:true', 'high:-:false', 'low:-:false'], 'OTOMATIS click: active state');
  eq(s.store.quality, 'auto', 'OTOMATIS persisted');
  eq(s.lastEvent.quality, 'auto', 'OTOMATIS dispatches event');
  check(s.qualityNote.includes('Otomatis → TINGGI') && s.qualityNote.includes('Visual maksimal'), 'auto note dynamic on desktop', s.qualityNote);
  const evBeforeSame = s.events;
  await pageA.click('[data-sp="quality"][data-value="auto"]');
  s = await pageA.evaluate(() => window.__snap());
  eq(s.events, evBeforeSame, 'clicking already-active segment does not spam events');
  eq(s.quality, ['auto:A:true', 'high:-:false', 'low:-:false'], 'active state intact after re-click');

  section('Touch segments + haptics note coupling');
  await pageA.click('[data-sp="touch"][data-value="on"]');
  s = await pageA.evaluate(() => window.__snap());
  eq(s.touch, ['auto:-:false', 'on:A:true', 'off:-:false'], 'touch ON active');
  eq(s.store.touch, 'on', 'touch ON persisted');
  eq(s.lastEvent.touch, 'on', 'touch ON event dispatched');
  check(s.touchNote.includes('selalu aktif'), 'touch ON note', s.touchNote);
  check(s.hapticsNote.includes('bergetar') && !s.hapticsNote.includes('nonaktif'), 'haptics note becomes meaningful when touch forced on', s.hapticsNote);

  await pageA.click('[data-sp="touch"][data-value="off"]');
  s = await pageA.evaluate(() => window.__snap());
  eq(s.touch, ['auto:-:false', 'on:-:false', 'off:A:true'], 'touch OFF active');
  eq(s.store.touch, 'off', 'touch OFF persisted');
  check(s.touchNote.includes('dimatikan'), 'touch OFF note', s.touchNote);
  check(s.hapticsNote.includes('nonaktif'), 'haptics note nonaktif when touch OFF', s.hapticsNote);

  await pageA.click('[data-sp="touch"][data-value="auto"]');
  s = await pageA.evaluate(() => window.__snap());
  eq(s.touch, ['auto:A:true', 'on:-:false', 'off:-:false'], 'touch AUTO active again');
  eq(s.store.touch, 'auto', 'touch AUTO persisted');

  section('Toggles: haptics & camera shake');
  await pageA.click('[data-sp="haptics"]');
  s = await pageA.evaluate(() => window.__snap());
  eq(s.haptics, { pressed: 'false', active: false, txt: 'OFF' }, 'haptics toggle OFF state');
  eq(s.store.haptics, false, 'haptics false persisted');
  eq(s.lastEvent.haptics, false, 'haptics event dispatched');
  await pageA.click('[data-sp="haptics"]');
  s = await pageA.evaluate(() => window.__snap());
  eq(s.haptics, { pressed: 'true', active: true, txt: 'ON' }, 'haptics toggle back ON');
  eq(s.store.haptics, true, 'haptics true persisted');

  await pageA.click('[data-sp="shake"]');
  s = await pageA.evaluate(() => window.__snap());
  eq(s.shake, { pressed: 'false', active: false, txt: 'OFF' }, 'shake toggle OFF state');
  eq(s.store.shake, false, 'shake false persisted');
  eq(s.lastEvent.shake, false, 'shake event dispatched');
  check(s.shakeNote !== '' && s.shakeNote.toLowerCase().includes('mati'), 'shake OFF note updates', s.shakeNote);
  await pageA.click('[data-sp="shake"]');
  s = await pageA.evaluate(() => window.__snap());
  eq(s.shake, { pressed: 'true', active: true, txt: 'ON' }, 'shake toggle back ON');
  eq(s.store.shake, true, 'shake true persisted');
  check(s.shakeNote.includes('Matikan kalau pusing/ingin lebih tenang'), 'shake ON note restored', s.shakeNote);

  section('Keyboard: arrow keys in segmented controls, focus trap');
  await pageA.focus('[data-sp="quality"][data-value="auto"]');
  await pageA.keyboard.press('ArrowRight');
  s = await pageA.evaluate(() => ({ snap: window.__snap(), focus: document.activeElement && document.activeElement.dataset && document.activeElement.dataset.value }));
  eq(s.snap.quality, ['auto:-:false', 'high:A:true', 'low:-:false'], 'ArrowRight selects TINGGI');
  eq(s.focus, 'high', 'ArrowRight moves focus to TINGGI');
  eq(s.snap.store.quality, 'high', 'ArrowRight persists quality');
  await pageA.keyboard.press('ArrowLeft');
  s = await pageA.evaluate(() => ({ snap: window.__snap(), focus: document.activeElement && document.activeElement.dataset && document.activeElement.dataset.value }));
  eq(s.snap.quality, ['auto:A:true', 'high:-:false', 'low:-:false'], 'ArrowLeft returns to OTOMATIS');
  eq(s.focus, 'auto', 'ArrowLeft moves focus to OTOMATIS');
  eq(s.snap.store.quality, 'auto', 'ArrowLeft persists quality');

  // focus trap
  await pageA.focus('[data-action="reset"]');
  await pageA.keyboard.press('Tab');
  let trap = await pageA.evaluate(() => ({ isClose: document.activeElement === document.querySelector('.settings-close'), inside: document.querySelector('.settings-overlay').contains(document.activeElement) }));
  check(trap.isClose && trap.inside, 'Tab from last control wraps to close button (focus trapped)', trap);
  await pageA.keyboard.press('Shift+Tab');
  trap = await pageA.evaluate(() => ({ isReset: document.activeElement === document.querySelector('[data-action="reset"]'), inside: document.querySelector('.settings-overlay').contains(document.activeElement) }));
  check(trap.isReset && trap.inside, 'Shift+Tab from first control wraps to reset button', trap);

  // non-boundary Tab moves focus natively and does not leak to game hotkey listeners
  await pageA.evaluate(() => { window.SP_TEST.logs.bgKeys.length = 0; document.querySelector('.settings-close').focus(); });
  await pageA.keyboard.press('Tab');
  trap = await pageA.evaluate(() => ({ isFirstSeg: document.activeElement === document.querySelector('[data-sp="quality"][data-value="auto"]'), inside: document.querySelector('.settings-overlay').contains(document.activeElement), bg: window.SP_TEST.logs.bgKeys.slice() }));
  check(trap.isFirstSeg && trap.inside, 'Tab from close button moves focus to first segment button', trap);
  eq(trap.bg, [], 'Tab is not leaked to background/game key listeners');

  // gameplay hotkeys are shielded while the panel is open
  await pageA.evaluate(() => { window.SP_TEST.logs.bgKeys.length = 0; document.querySelector('.settings-close').focus(); });
  for (const k of ['m', 'p', 'w', '1', 'ArrowDown']) await pageA.keyboard.press(k);
  let shielded = await pageA.evaluate(() => ({ keys: window.SP_TEST.logs.bgKeys.slice(), snap: window.__snap() }));
  eq(shielded.keys, [], 'gameplay hotkeys (m/p/w/1/ArrowDown off a segment) do not leak to game handlers while open');
  check(shielded.snap.isOpen === true && shielded.snap.mute.text === '♪ SUARA: ON', 'panel stays open and unchanged after shielded hotkeys', { open: shielded.snap.isOpen, mute: shielded.snap.mute.text });
  // arrows inside a segment are consumed by the segment (never leak) and move selection
  await pageA.evaluate(() => { window.SP_TEST.logs.bgKeys.length = 0; document.querySelector('[data-sp="quality"][data-value="auto"]').focus(); });
  await pageA.keyboard.press('ArrowRight');
  shielded = await pageA.evaluate(() => ({ keys: window.SP_TEST.logs.bgKeys.slice(), snap: window.__snap() }));
  eq(shielded.keys, [], 'ArrowRight inside segment does not leak to background handlers');
  eq(shielded.snap.quality, ['auto:-:false', 'high:A:true', 'low:-:false'], 'ArrowRight inside segment selects TINGGI');
  await pageA.keyboard.press('ArrowLeft');
  shielded = await pageA.evaluate(() => window.__snap());
  eq(shielded.quality, ['auto:A:true', 'high:-:false', 'low:-:false'], 'ArrowLeft inside segment returns to OTOMATIS');
  eq(shielded.store.quality, 'auto', 'quality back to auto before mute tests');

  section('Sound toggle + audio sync + refresh');
  await pageA.evaluate(() => { window.SP_TEST.logs.audio.length = 0; });
  await pageA.click('[data-sp="mute"]');
  s = await pageA.evaluate(() => window.__snap());
  eq(s.mute, { text: '♪ SUARA: OFF', pressed: 'true', active: true }, 'mute ON state: label OFF, aria-pressed true, .active');
  eq(s.audioMuted, true, 'audio.setMuted(true) called');
  eq(s.audioCalls, [{ fn: 'setMuted', value: true }], 'audio.setMuted called once with true');
  eq(s.store.muted, true, 'muted true persisted');
  eq(s.lastEvent.muted, true, 'muted event dispatched');
  check(s.muteNote.includes('dibisukan'), 'mute note reflects muted', s.muteNote);

  await pageA.click('[data-sp="mute"]');
  s = await pageA.evaluate(() => window.__snap());
  eq(s.mute, { text: '♪ SUARA: ON', pressed: 'false', active: false }, 'unmute state: label ON, aria-pressed false');
  eq(s.audioMuted, false, 'audio.setMuted(false) called');
  eq(s.audioCalls[1], { fn: 'setMuted', value: false }, 'second audio.setMuted call is false');
  eq(s.store.muted, false, 'muted false persisted');
  eq(s.lastEvent.muted, false, 'muted false event dispatched');

  // Mute toggled elsewhere via audio API only -> panel.refresh() picks it up + persists
  const ref1 = await pageA.evaluate(() => {
    const T = window.SP_TEST;
    T.mockAudio._muted = true; // simulated external toggle
    T.logs.audio.length = 0;
    T.panel.refresh();
    return { snap: window.__snap(), raw: JSON.parse(localStorage.getItem('satria_amuk_settings_v1') || 'null'), audioCalls: T.logs.audio.slice() };
  });
  eq(ref1.snap.mute, { text: '♪ SUARA: OFF', pressed: 'true', active: true }, 'refresh() after external audio mute shows OFF');
  eq(ref1.raw && ref1.raw.muted, true, 'refresh() persists audio.isMuted() into settings');
  eq(ref1.audioCalls, [], 'refresh() does not redundantly re-call setMuted when already synced');

  // External persisted mute change -> panel listens to satria:settings and syncs audio
  const ref2 = await pageA.evaluate(() => {
    const T = window.SP_TEST;
    T.mockAudio._muted = false;
    T.logs.audio.length = 0;
    T.saveSettings({ muted: true });
    return { snap: window.__snap(), audioCalls: T.logs.audio.slice() };
  });
  eq(ref2.snap.mute.text, '♪ SUARA: OFF', 'external satria:settings(muted:true) re-renders mute row');
  check(ref2.snap.audioMuted === true && ref2.audioCalls.some((c) => c.value === true), 'external muted:true syncs audio.setMuted(true)', ref2.audioCalls);

  // refresh() reloads fields from storage (audio + storage agree on muted:false here)
  const ref3 = await pageA.evaluate(() => {
    const T = window.SP_TEST;
    T.mockAudio._muted = false;
    localStorage.setItem('satria_amuk_settings_v1', JSON.stringify({ quality: 'high', touch: 'off', haptics: false, shake: false, muted: false }));
    T.panel.refresh();
    return window.__snap();
  });
  eq(ref3.quality, ['auto:-:false', 'high:A:true', 'low:-:false'], 'refresh() reloads quality from storage');
  eq(ref3.touch, ['auto:-:false', 'on:-:false', 'off:A:true'], 'refresh() reloads touch from storage');
  eq(ref3.haptics, { pressed: 'false', active: false, txt: 'OFF' }, 'refresh() reloads haptics from storage');
  eq(ref3.shake, { pressed: 'false', active: false, txt: 'OFF' }, 'refresh() reloads shake from storage');
  eq(ref3.mute, { text: '♪ SUARA: ON', pressed: 'false', active: false }, 'refresh() renders muted:false from storage');
  eq(ref3.audioMuted, false, 'audio remains unmuted after refresh');

  // refresh() with storage muted:false but audio still muted -> audio stays source of truth and is persisted
  const ref4 = await pageA.evaluate(() => {
    const T = window.SP_TEST;
    T.mockAudio._muted = true;
    localStorage.setItem('satria_amuk_settings_v1', JSON.stringify({ quality: 'auto', touch: 'auto', haptics: true, shake: true, muted: false }));
    T.panel.refresh();
    return { snap: window.__snap(), raw: JSON.parse(localStorage.getItem('satria_amuk_settings_v1') || 'null') };
  });
  eq(ref4.snap.mute, { text: '♪ SUARA: OFF', pressed: 'true', active: true }, 'refresh(): audio.isMuted() wins over stale stored muted flag');
  eq(ref4.raw && ref4.raw.muted, true, 'refresh(): reconciled mute state persisted');

  // cleanup to defaults for fullscreen/reset tests
  await pageA.evaluate(() => { window.SP_TEST.resetSettings(); window.SP_TEST.panel.refresh(); window.SP_TEST.logs.events.length = 0; window.SP_TEST.logs.audio.length = 0; });

  section('Fullscreen (guarded calls, label sync, unsupported state)');
  const fsInfo = await pageA.evaluate(() => {
    const T = window.SP_TEST;
    const supported = typeof document.documentElement.requestFullscreen === 'function' && document.fullscreenEnabled !== false;
    window.__fs = { req: 0, exit: 0, fsEl: null, rejectNext: false };
    window.__fsOrig = {
      reqDesc: Object.getOwnPropertyDescriptor(document.documentElement, 'requestFullscreen'),
      exitDesc: Object.getOwnPropertyDescriptor(document, 'exitFullscreen'),
      feDesc: Object.getOwnPropertyDescriptor(document, 'fullscreenElement'),
      enDesc: Object.getOwnPropertyDescriptor(document, 'fullscreenEnabled'),
      protoReq: document.documentElement.requestFullscreen,
      protoExit: document.exitFullscreen,
    };
    window.__restoreFs = () => {
      const o = window.__fsOrig;
      const restore = (obj, prop, desc) => { try { if (desc) Object.defineProperty(obj, prop, desc); else delete obj[prop]; } catch (_) {} };
      restore(document.documentElement, 'requestFullscreen', o.reqDesc);
      restore(document, 'exitFullscreen', o.exitDesc);
      restore(document, 'fullscreenElement', o.feDesc);
      restore(document, 'fullscreenEnabled', o.enDesc);
    };
    if (supported) {
      document.documentElement.requestFullscreen = function () {
        window.__fs.req += 1;
        if (window.__fs.rejectNext) { window.__fs.rejectNext = false; return Promise.reject(new Error('denied')); }
        window.__fs.fsEl = document.documentElement;
        document.dispatchEvent(new Event('fullscreenchange'));
        return Promise.resolve();
      };
      document.exitFullscreen = function () {
        window.__fs.exit += 1;
        window.__fs.fsEl = null;
        document.dispatchEvent(new Event('fullscreenchange'));
        return Promise.resolve();
      };
      Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => window.__fs.fsEl });
    }
    return { supported, snap: window.__snap() };
  });
  check(fsInfo.supported, 'headless Chromium exposes Fullscreen API');
  eq(fsInfo.snap.fs.hidden, false, 'fullscreen button visible when supported');
  eq(fsInfo.snap.fs.text, 'MASUK LAYAR PENUH', 'fullscreen idle label');
  eq(fsInfo.snap.fs.pressed, 'false', 'fullscreen idle aria-pressed');

  await pageA.click('[data-sp="fullscreen"]');
  await pageA.waitForTimeout(60);
  s = await pageA.evaluate(() => ({ snap: window.__snap(), fs: window.__fs }));
  eq(s.fs.req, 1, 'click calls documentElement.requestFullscreen once');
  eq(s.snap.fs.text, 'KELUAR LAYAR PENUH', 'label flips to KELUAR LAYAR PENUH');
  eq(s.snap.fs.pressed, 'true', 'fullscreen active aria-pressed=true');
  eq(s.snap.fs.active, true, 'fullscreen active .active state');
  check(s.snap.fsNote.includes('aktif'), 'fullscreen active note', s.snap.fsNote);

  await pageA.click('[data-sp="fullscreen"]');
  await pageA.waitForTimeout(60);
  s = await pageA.evaluate(() => ({ snap: window.__snap(), fs: window.__fs }));
  eq(s.fs.exit, 1, 'click calls document.exitFullscreen once');
  eq(s.snap.fs.text, 'MASUK LAYAR PENUH', 'label returns to MASUK LAYAR PENUH');
  eq(s.snap.fs.pressed, 'false', 'fullscreen aria-pressed=false after exit');
  eq(s.snap.fs.active, false, 'fullscreen .active removed after exit');

  // rejection is caught, status explains, no unhandled rejection
  await pageA.evaluate(() => { window.__fs.rejectNext = true; });
  await pageA.click('[data-sp="fullscreen"]');
  await pageA.waitForTimeout(80);
  s = await pageA.evaluate(() => ({ snap: window.__snap(), fs: window.__fs }));
  check(s.fs.req === 2, 'rejecting requestFullscreen still counted', s.fs.req);
  check(s.snap.status.includes('Layar penuh tidak tersedia'), 'rejected fullscreen shows guarded status message', s.snap.status);
  eq(s.snap.fs.text, 'MASUK LAYAR PENUH', 'label stays idle after rejection');

  // unsupported: hide/disable button + warning note
  const fsUnsup = await pageA.evaluate(() => {
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false });
    Object.defineProperty(document.documentElement, 'requestFullscreen', { configurable: true, value: undefined });
    window.SP_TEST.panel.refresh();
    const snap = window.__snap();
    const btn = document.querySelector('[data-sp="fullscreen"]');
    const rect = btn.getBoundingClientRect();
    const visible = btn.offsetParent !== null && rect.width > 0 && rect.height > 0;
    // restore + refresh
    window.__restoreFs();
    window.SP_TEST.panel.refresh();
    return { snap, visible, restored: window.__snap() };
  });
  check(fsUnsup.snap.fs.hidden === true && fsUnsup.snap.fs.disabled === true, 'unsupported: fullscreen button hidden + disabled', fsUnsup.snap.fs);
  check(fsUnsup.visible === false, 'unsupported: button not rendered visibly');
  check(fsUnsup.snap.fsNote.includes('tidak didukung'), 'unsupported: note explains not supported', fsUnsup.snap.fsNote);
  check(fsUnsup.snap.fsNote.includes('tidak didukung') && fsUnsup.restored.fs.hidden === false && fsUnsup.restored.fs.disabled === false && fsUnsup.restored.fs.text === 'MASUK LAYAR PENUH', 'restoring support brings fullscreen button back', fsUnsup.restored.fs);

  section('Reset flow (two-step confirm, storage clear, audio sync, auto-disarm)');
  // set non-defaults through the UI
  await pageA.click('[data-sp="quality"][data-value="low"]');
  await pageA.click('[data-sp="touch"][data-value="on"]');
  await pageA.click('[data-sp="haptics"]'); // -> false
  await pageA.click('[data-sp="shake"]'); // -> false
  await pageA.click('[data-sp="mute"]'); // -> muted true
  s = await pageA.evaluate(() => window.__snap());
  eq(s.store, { quality: 'low', touch: 'on', haptics: false, shake: false, muted: true }, 'non-default settings staged before reset');
  eq(s.audioMuted, true, 'audio muted before reset');
  await pageA.evaluate(() => { window.SP_TEST.logs.events.length = 0; window.SP_TEST.logs.audio.length = 0; });

  await pageA.click('[data-action="reset"]');
  s = await pageA.evaluate(() => window.__snap());
  eq(s.resetText, 'YAKIN? TEKAN LAGI', 'first reset click arms confirmation label');
  eq(s.resetArmed, true, 'first reset click adds .armed');
  check(s.status.includes('Tekan sekali lagi'), 'first reset click shows confirm hint', s.status);
  eq(s.events, 0, 'first reset click does not dispatch');
  eq(s.store, { quality: 'low', touch: 'on', haptics: false, shake: false, muted: true }, 'first reset click leaves settings untouched');

  await pageA.click('[data-action="reset"]');
  await pageA.waitForTimeout(60);
  s = await pageA.evaluate(() => ({ snap: window.__snap(), raw: localStorage.getItem('satria_amuk_settings_v1') }));
  check(s.raw === null, 'second reset click clears localStorage key', s.raw);
  eq(s.snap.events, 1, 'second reset click dispatches one event');
  eq(s.snap.lastEvent, { quality: 'auto', touch: 'auto', haptics: true, shake: true, muted: false }, 'reset event detail = defaults');
  eq(s.snap.quality, ['auto:A:true', 'high:-:false', 'low:-:false'], 'reset restores OTOMATIS');
  eq(s.snap.touch, ['auto:A:true', 'on:-:false', 'off:-:false'], 'reset restores AUTO touch');
  eq(s.snap.haptics, { pressed: 'true', active: true, txt: 'ON' }, 'reset restores haptics ON');
  eq(s.snap.shake, { pressed: 'true', active: true, txt: 'ON' }, 'reset restores shake ON');
  eq(s.snap.mute, { text: '♪ SUARA: ON', pressed: 'false', active: false }, 'reset restores sound ON');
  eq(s.snap.audioMuted, false, 'reset unmutes audio through audio.setMuted');
  check(s.snap.audioCalls.some((c) => c.fn === 'setMuted' && c.value === false), 'reset calls audio.setMuted(false)', s.snap.audioCalls);
  eq(s.snap.resetText, 'RESET PENGATURAN', 'reset label restored after confirm');
  eq(s.snap.resetArmed, false, 'armed class removed after confirm');
  check(s.snap.status.includes('dikembalikan ke bawaan'), 'status confirms reset', s.snap.status);
  check(s.snap.qualityNote.includes('Otomatis → TINGGI'), 'quality note re-rendered after reset', s.snap.qualityNote);

  // two-step confirm auto-disarms after 3.5s
  await pageA.click('[data-action="reset"]');
  s = await pageA.evaluate(() => window.__snap());
  eq(s.resetArmed, true, 'reset armed again for timeout test');
  await pageA.waitForTimeout(3700);
  s = await pageA.evaluate(() => window.__snap());
  eq(s.resetArmed, false, 'armed state auto-disarms after 3.5s');
  eq(s.resetText, 'RESET PENGATURAN', 'label returns after auto-disarm');
  eq(s.status, 'Tersimpan otomatis di perangkat ini.', 'status resets after auto-disarm');
  eq(s.events, 1, 'auto-disarm does not trigger reset');

  section('Close paths: backdrop, Esc, close button, toggle, callbacks, focus restore');
  // click inside card must not close
  await pageA.click('.sp-title');
  s = await pageA.evaluate(() => window.__snap());
  eq(s.isOpen, true, 'clicking card content does not close panel');
  // backdrop click
  await pageA.mouse.click(8, 8);
  await pageA.waitForTimeout(120);
  s = await pageA.evaluate(() => ({ snap: window.__snap(), cls: document.querySelector('.settings-overlay').className, aria: document.querySelector('.settings-overlay').getAttribute('aria-hidden'), active: document.activeElement && document.activeElement.id }));
  eq(s.snap.isOpen, false, 'backdrop click closes panel');
  check(!s.cls.split(/\s+/).includes('open') && !s.cls.split(/\s+/).includes('active'), 'backdrop close removes .open/.active', s.cls);
  eq(s.aria, 'true', 'backdrop close sets aria-hidden=true');
  eq(s.snap.onClose, 1, 'onClose fired once on backdrop close');
  eq(s.active, 'pv-settings', 'focus restored to previously focused element after close', s.active);

  // toggle() open, Esc close, Escape must not leak to background handlers
  await pageA.evaluate(() => window.SP_TEST.panel.toggle());
  await pageA.waitForTimeout(80);
  s = await pageA.evaluate(() => ({ snap: window.__snap(), activeIsClose: document.activeElement === document.querySelector('.settings-close') }));
  eq(s.snap.isOpen, true, 'toggle() opens closed panel');
  eq(s.snap.onOpen, 2, 'onOpen fired on second open');
  check(s.activeIsClose, 'focus returns to close button on reopen');
  await pageA.keyboard.press('Escape');
  await pageA.waitForTimeout(120);
  s = await pageA.evaluate(() => window.__snap());
  eq(s.isOpen, false, 'Escape closes panel');
  eq(s.onClose, 2, 'onClose fired on Escape close');
  eq(s.bgEsc, 0, 'Escape is consumed by open panel (does not leak to game handlers)', s.bgEsc);
  // after close, Escape passes through again
  await pageA.keyboard.press('Escape');
  s = await pageA.evaluate(() => window.__snap());
  eq(s.bgEsc, 1, 'Escape reaches background handlers when panel is closed', s.bgEsc);

  // close button
  await pageA.evaluate(() => window.SP_TEST.panel.toggle());
  await pageA.waitForTimeout(80);
  await pageA.click('.settings-close');
  await pageA.waitForTimeout(120);
  s = await pageA.evaluate(() => window.__snap());
  eq(s.isOpen, false, 'close button closes panel');
  eq(s.onClose, 3, 'onClose fired on close button');

  // double close no-op, toggle twice
  await pageA.evaluate(() => { const T = window.SP_TEST; T.panel.close(); T.panel.toggle(); });
  await pageA.waitForTimeout(80);
  s = await pageA.evaluate(() => window.__snap());
  check(s.isOpen === true && s.onOpen === 4 && s.onClose === 3, 'close() while closed is a no-op; toggle opens again', { open: s.isOpen, o: s.onOpen, c: s.onClose });
  await pageA.evaluate(() => window.SP_TEST.panel.toggle());
  await pageA.waitForTimeout(80);
  s = await pageA.evaluate(() => window.__snap());
  check(s.isOpen === false && s.onClose === 4, 'toggle() closes open panel', { open: s.isOpen, c: s.onClose });

  section('destroy()');
  const destroyRes = await pageA.evaluate(() => {
    const T = window.SP_TEST;
    const p = T.makePanel({ audio: T.mockAudio });
    p.open();
    const before = document.querySelectorAll('.settings-overlay').length;
    p.destroy();
    const after = document.querySelectorAll('.settings-overlay').length;
    let threw = null;
    try { p.close(); p.refresh(); p.toggle(); p.open(); } catch (e) { threw = String(e); }
    let badCtor = false;
    try { new T.SettingsPanel(null); } catch (_) { badCtor = true; }
    // cleanup extra host
    const hosts = document.querySelectorAll('#extra-panel-host, [id="extra-panel-host"]');
    hosts.forEach((h) => { if (!h.querySelector('.settings-overlay')) h.remove(); });
    return { before, after, isOpen: p.isOpen(), threw, badCtor, countNow: document.querySelectorAll('.settings-overlay').length };
  });
  eq(destroyRes.before, 2, 'second panel appends its own overlay');
  eq(destroyRes.after, 1, 'destroy() removes overlay from DOM');
  eq(destroyRes.isOpen, false, 'destroy() leaves isOpen false');
  check(destroyRes.threw === null, 'methods after destroy() are safe no-ops', destroyRes.threw);
  check(destroyRes.badCtor, 'constructor throws with invalid container');
  eq(destroyRes.countNow, 1, 'only main overlay remains after cleanup');

  // main panel still functional after second panel destroyed
  await pageA.evaluate(() => window.SP_TEST.panel.open());
  await pageA.waitForTimeout(80);
  await pageA.keyboard.press('Escape');
  await pageA.waitForTimeout(80);
  s = await pageA.evaluate(() => window.__snap());
  eq(s.isOpen, false, 'main panel still opens/closes after other panel destroyed');

  await ctxA.close();

  // ======================================================================
  // 4. RESPONSIVE LAYOUTS + SCREENSHOTS
  // ======================================================================
  async function measureLayout(page) {
    return page.evaluate(() => {
      const r = (el) => { const b = el.getBoundingClientRect(); return { x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1), r: +(b.x + b.width).toFixed(1), b: +(b.y + b.height).toFixed(1) }; };
      const $ = (s) => document.querySelector(s);
      const body = $('.sp-body');
      const btns = Array.from(document.querySelectorAll('.settings-overlay button')).filter((b) => !b.hidden && b.getClientRects().length).map((b) => { const q = b.getBoundingClientRect(); return { t: b.textContent.trim().slice(0, 18), w: Math.round(q.width * 10) / 10, h: Math.round(q.height * 10) / 10 }; });
      const row = (name) => r($(`[data-row="${name}"]`));
      const qRow = $('[data-row="quality"]');
      const qHead = qRow.querySelector('.sp-row-head');
      return {
        vw: innerWidth, vh: innerHeight,
        docW: document.documentElement.scrollWidth,
        docH: document.documentElement.scrollHeight,
        card: r($('.sp-card')),
        head: r($('.sp-head')),
        close: r($('.settings-close')),
        titleFont: parseFloat(getComputedStyle($('.sp-title')).fontSize),
        rows: { quality: row('quality'), touch: row('touch'), haptics: row('haptics'), shake: row('shake'), fullscreen: row('fullscreen'), sound: row('sound') },
        qSeg: r($('[data-row="quality"] .sp-seg')),
        qHead: r(qHead),
        touchSeg: r($('[data-row="touch"] .sp-seg')),
        footer: r($('.sp-foot')),
        reset: r($('.sp-reset')),
        body: { ch: body.clientHeight, sh: body.scrollHeight, top: body.scrollTop, overflowY: getComputedStyle(body).overflowY },
        btns,
        qualityNote: $('[data-sp="quality-note"]').textContent,
        touchNote: $('[data-sp="touch-note"]').textContent,
        autoActive: $('[data-sp="quality"][data-value="auto"]').classList.contains('active'),
        z: getComputedStyle($('.settings-overlay')).zIndex,
      };
    });
  }

  section('Desktop 1440×900 layout + screenshot');
  const { ctx: ctxD, page: pageD } = await openPreview({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, 'desktop-shot');
  await pageD.evaluate((ua) => {
    Object.defineProperty(navigator, 'userAgent', { configurable: true, value: ua });
    Object.defineProperty(navigator, 'hardwareConcurrency', { configurable: true, value: 8 });
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 0 });
    window.SP_TEST.panel.open();
  }, DESKTOP_UA);
  await pageD.waitForTimeout(520);
  await pageD.screenshot({ path: path.join(OUT, 'settings_desktop.png') });
  const Ld = await measureLayout(pageD);
  check(Ld.vw === 1440 && Ld.vh === 900, 'desktop viewport 1440×900', [Ld.vw, Ld.vh]);
  check(Ld.card.w <= 621 && Ld.card.w >= 560, 'desktop card max-width ~620px', Ld.card.w);
  check(near(Ld.card.x + Ld.card.w / 2, 720, 2), 'desktop card horizontally centered', Ld.card.x + Ld.card.w / 2);
  check(near(Ld.card.y + Ld.card.h / 2, 450, 2), 'desktop card vertically centered', Ld.card.y + Ld.card.h / 2);
  check(Ld.card.h <= 900 * 0.90 + 1, 'desktop card height ≤ 90dvh', Ld.card.h);
  check(Ld.card.y >= 0 && Ld.card.b <= 900 && Ld.card.x >= 0 && Ld.card.r <= 1440, 'desktop card fully inside viewport', Ld.card);
  check(Ld.docW <= 1440, 'desktop no horizontal overflow', Ld.docW);
  check(Ld.body.sh <= Ld.body.ch + 1, 'desktop card needs no internal scroll', { sh: Ld.body.sh, ch: Ld.body.ch });
  check(near(Ld.rows.touch.y, Ld.rows.haptics.y, 2) && Ld.rows.haptics.x > Ld.rows.touch.r - 1, 'desktop 2-col: touch & haptics side by side (same top)', { t: Ld.rows.touch, h: Ld.rows.haptics });
  check(near(Ld.rows.shake.y, Ld.rows.fullscreen.y, 2) && Ld.rows.fullscreen.x > Ld.rows.shake.r - 1, 'desktop 2-col: shake & fullscreen side by side', { s: Ld.rows.shake, f: Ld.rows.fullscreen });
  check(Ld.rows.quality.w > Ld.rows.touch.w * 1.7, 'desktop: quality row spans both columns', { q: Ld.rows.quality.w, t: Ld.rows.touch.w });
  check(Ld.rows.sound.w > Ld.rows.touch.w * 1.7, 'desktop: sound row spans both columns', { s: Ld.rows.sound.w, t: Ld.rows.touch.w });
  check(Ld.qSeg.w >= 240 && Ld.qSeg.y < Ld.qHead.b + 30 && Ld.qSeg.x > Ld.qHead.x + 100, 'desktop quality: segment sits to the right of the label', { seg: Ld.qSeg, head: Ld.qHead });
  check(Ld.btns.every((b) => b.w >= 44 && b.h >= 44), 'desktop: all controls ≥ 44px', Ld.btns.filter((b) => b.w < 44 || b.h < 44));
  check(Ld.close.b <= Ld.head.b + 0.5 && Ld.close.r <= Ld.card.r, 'desktop: close button inside header', { close: Ld.close, head: Ld.head });
  eq(Ld.z, '55', 'desktop overlay z-index 55');
  check(Ld.titleFont >= 36, 'desktop title sizeable', Ld.titleFont);
  await ctxD.close();

  section('Landscape phone 844×390 layout + screenshot');
  const { ctx: ctxL, page: pageL } = await openPreview({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true }, 'landscape');
  await pageL.evaluate(() => window.SP_TEST.panel.open());
  await pageL.waitForTimeout(520);
  await pageL.screenshot({ path: path.join(OUT, 'settings_landscape.png') });
  const Ll = await measureLayout(pageL);
  check(Ll.vw === 844 && Ll.vh === 390, 'landscape viewport 844×390', [Ll.vw, Ll.vh]);
  check(Ll.card.w <= 760.5 && Ll.card.w >= 700, 'landscape card max-width ~760px', Ll.card.w);
  check(Ll.card.h <= 390 * 0.92 + 1, 'landscape card height ≤ 92dvh', Ll.card.h);
  check(Ll.card.y >= 0 && Ll.card.b <= 390 && Ll.card.x >= 0 && Ll.card.r <= 844, 'landscape card fully inside viewport', Ll.card);
  check(Ll.docW <= 844, 'landscape no horizontal overflow', Ll.docW);
  check(Ll.body.overflowY === 'auto' || Ll.body.overflowY === 'scroll', 'landscape body scrolls internally', Ll.body.overflowY);
  check(Ll.body.sh > Ll.body.ch + 20, 'landscape content taller than body (scroll needed)', { sh: Ll.body.sh, ch: Ll.body.ch });
  check(Ll.body.ch >= 170, 'landscape body keeps usable scroll viewport', Ll.body.ch);
  check(Ll.titleFont < 32, 'landscape title smaller', Ll.titleFont);
  check(Ll.close.b <= Ll.head.b + 0.5 && Ll.close.r <= Ll.card.r && Ll.close.h >= 44 && Ll.close.w >= 44, 'landscape close button fits inside header at ≥44px', { close: Ll.close, head: Ll.head });
  check(Ll.footer.b <= Ll.card.b - 2 && Ll.footer.y >= Ll.head.b - 1, 'landscape footer pinned inside card below body', { footer: Ll.footer, card: Ll.card, head: Ll.head });
  check(Ll.reset.h >= 44 && Ll.reset.b <= Ll.card.b, 'landscape reset button visible in pinned footer', Ll.reset);
  check(Ll.btns.every((b) => b.w >= 44 && b.h >= 44), 'landscape: all controls ≥ 44px', Ll.btns.filter((b) => b.w < 44 || b.h < 44));
  check(Ll.rows.touch.w < Ll.rows.quality.w * 0.75 && near(Ll.rows.touch.y, Ll.rows.haptics.y, 2), 'landscape: compact 2-col rows under wide quality row', { q: Ll.rows.quality, t: Ll.rows.touch, h: Ll.rows.haptics });
  check(Ll.qualityNote.includes('HEMAT (perangkat mobile)'), 'landscape mobile: auto quality note shows HEMAT (perangkat mobile)', Ll.qualityNote);
  check(Ll.touchNote.includes('AKTIF di perangkat sentuh'), 'landscape mobile: touch note shows AKTIF di perangkat sentuh', Ll.touchNote);
  const smallL = Ll.btns.filter((b) => b.w < 44 || b.h < 44);
  check(smallL.length === 0, 'landscape controls meet 44px tap targets (detail)', smallL);

  // scroll body to bottom: rest of rows + reset reachable
  await pageL.evaluate(() => { const b = document.querySelector('.sp-body'); b.scrollTop = b.scrollHeight; });
  await pageL.waitForTimeout(250);
  const LlBottom = await pageL.evaluate(() => {
    const b = document.querySelector('.sp-body');
    const $ = (s) => document.querySelector(s);
    const rr = (e) => { const q = e.getBoundingClientRect(); return { y: q.y, b: q.bottom }; };
    return { top: b.scrollTop, max: b.scrollHeight - b.clientHeight, sound: rr($('[data-row="sound"]')), fs: rr($('[data-row="fullscreen"]')), body: rr(b) };
  });
  check(LlBottom.top > 50 && near(LlBottom.top, LlBottom.max, 2), 'landscape body scrolls to the end', LlBottom);
  check(LlBottom.sound.b <= LlBottom.body.b + 1 && LlBottom.sound.y >= LlBottom.body.y - 1, 'landscape: sound row reachable by scrolling', LlBottom);
  await pageL.screenshot({ path: path.join(OUT, 'settings_landscape_scrolled.png') });
  // touch interaction on mobile
  await pageL.evaluate(() => { const b = document.querySelector('.sp-body'); b.scrollTop = 0; });
  await pageL.waitForTimeout(150);
  await pageL.tap('[data-sp="quality"][data-value="high"]');
  await pageL.waitForTimeout(80);
  let ls = await pageL.evaluate(() => window.__snap());
  eq(ls.quality, ['auto:-:false', 'high:A:true', 'low:-:false'], 'landscape tap selects TINGGI');
  eq(ls.store.quality, 'high', 'landscape tap persists quality');
  check(ls.qualityNote.includes('Visual maksimal'), 'landscape note updates after tap', ls.qualityNote);
  await pageL.tap('[data-sp="quality"][data-value="auto"]');
  await pageL.waitForTimeout(80);
  await ctxL.close();

  section('Portrait phone 390×844 layout + screenshot');
  const { ctx: ctxP, page: pageP } = await openPreview({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, 'portrait');
  await pageP.evaluate(() => window.SP_TEST.panel.open());
  await pageP.waitForTimeout(520);
  await pageP.screenshot({ path: path.join(OUT, 'settings_portrait.png') });
  const Lp = await measureLayout(pageP);
  check(Lp.vw === 390 && Lp.vh === 844, 'portrait viewport 390×844 (no layout overflow zoom)', [Lp.vw, Lp.vh]);
  check(Lp.card.x >= 0 && Lp.card.r <= 390 && Lp.card.y >= 0 && Lp.card.b <= 844, 'portrait card fully inside viewport', Lp.card);
  check(Lp.card.w >= 360 && Lp.card.w <= 371, 'portrait card fills width with 10px gutters', Lp.card.w);
  check(Lp.card.h <= 844 * 0.92 + 1, 'portrait card height ≤ 92dvh', Lp.card.h);
  check(Lp.docW <= 390, 'portrait no horizontal overflow', Lp.docW);
  check(near(Lp.card.x + Lp.card.w / 2, 195, 2), 'portrait card horizontally centered', Lp.card.x + Lp.card.w / 2);
  // single column: each row stacked
  const order = ['quality', 'touch', 'haptics', 'shake', 'fullscreen', 'sound'];
  let stacked = true;
  for (let i = 1; i < order.length; i++) {
    const prev = Lp.rows[order[i - 1]], cur = Lp.rows[order[i]];
    if (!(cur.y >= prev.b - 1 && near(cur.x, prev.x, 1.5) && near(cur.w, prev.w, 1.5))) stacked = false;
  }
  check(stacked, 'portrait: all rows stacked in one column', Lp.rows);
  check(Lp.rows.haptics.y >= Lp.rows.touch.b - 1, 'portrait: haptics sits below touch (single column)');
  // label above controls + full-width controls
  check(Lp.qSeg.y >= Lp.qHead.b - 1, 'portrait quality: label above full-width segment control', { seg: Lp.qSeg, head: Lp.qHead });
  check(near(Lp.qSeg.x, Lp.rows.quality.x + 2, 16) || Lp.qSeg.x < Lp.rows.quality.x + 26, 'portrait quality segment stretches across row', { seg: Lp.qSeg, row: Lp.rows.quality });
  check(Lp.qSeg.w >= Lp.rows.quality.w - 40, 'portrait quality segment nearly full row width', { seg: Lp.qSeg.w, row: Lp.rows.quality.w });
  check(Lp.touchSeg.w >= Lp.rows.touch.w - 40, 'portrait touch segment nearly full row width', { seg: Lp.touchSeg.w, row: Lp.rows.touch.w });
  check(Lp.reset.w >= Lp.footer.w - 40, 'portrait reset button full width in footer', { reset: Lp.reset.w, footer: Lp.footer.w });
  check(Lp.body.overflowY === 'auto' || Lp.body.overflowY === 'scroll', 'portrait body scrolls internally', Lp.body.overflowY);
  check(Lp.body.sh > Lp.body.ch + 50, 'portrait content scrolls inside card', { sh: Lp.body.sh, ch: Lp.body.ch });
  check(Lp.footer.b <= Lp.card.b - 2 && Lp.reset.b <= Lp.card.b, 'portrait footer pinned inside card', { footer: Lp.footer, card: Lp.card });
  check(Lp.close.w >= 44 && Lp.close.h >= 44 && Lp.close.b <= Lp.head.b + 0.5, 'portrait close button ≥44px inside header', { close: Lp.close, head: Lp.head });
  check(Lp.btns.every((b) => b.w >= 44 && b.h >= 44), 'portrait: all controls ≥ 44px', Lp.btns.filter((b) => b.w < 44 || b.h < 44));
  check(Lp.qualityNote.includes('HEMAT (perangkat mobile)'), 'portrait mobile: auto quality note shows perangkat mobile', Lp.qualityNote);
  // scroll to bottom + screenshot + tap mute
  await pageP.evaluate(() => { const b = document.querySelector('.sp-body'); b.scrollTop = b.scrollHeight; });
  await pageP.waitForTimeout(250);
  const LpBottom = await pageP.evaluate(() => {
    const b = document.querySelector('.sp-body');
    const $ = (s) => document.querySelector(s);
    const rr = (e) => { const q = e.getBoundingClientRect(); return { y: q.y, b: q.bottom }; };
    return { top: b.scrollTop, max: b.scrollHeight - b.clientHeight, sound: rr($('[data-row="sound"]')), body: rr(b) };
  });
  check(LpBottom.top > 100 && near(LpBottom.top, LpBottom.max, 2), 'portrait body scrolls to the end', LpBottom);
  check(LpBottom.sound.b <= LpBottom.body.b + 1, 'portrait: sound row reachable by scrolling', LpBottom);
  await pageP.screenshot({ path: path.join(OUT, 'settings_portrait_scrolled.png') });
  await pageP.tap('[data-sp="mute"]');
  await pageP.waitForTimeout(250);
  let ps = await pageP.evaluate(() => window.__snap());
  eq(ps.mute, { text: '♪ SUARA: OFF', pressed: 'true', active: true }, 'portrait tap toggles mute to OFF');
  eq(ps.audioMuted, true, 'portrait tap mutes mock audio');
  eq(ps.store.muted, true, 'portrait tap persists muted');
  await pageP.tap('[data-sp="mute"]');
  await pageP.waitForTimeout(150);
  // tap backdrop to close on mobile
  const backdrop = await pageP.evaluate(() => { const c = document.querySelector('.sp-card').getBoundingClientRect(); return { cardTop: c.top, cardBottom: c.bottom }; });
  check(backdrop.cardTop > 12 && backdrop.cardBottom < 844 - 12, 'portrait card leaves tappable backdrop margins', backdrop);
  await pageP.touchscreen.tap(195, 5);
  await pageP.waitForTimeout(150);
  ps = await pageP.evaluate(() => window.__snap());
  eq(ps.isOpen, false, 'portrait: tapping backdrop closes panel');
  eq(ps.onClose, 1, 'portrait: onClose fired from touch backdrop tap');
  await ctxP.close();

  // ======================================================================
  // 5. ZERO ERRORS
  // ======================================================================
  section('Console / page errors');
  check(allErrors.length === 0, 'zero console errors / page errors across all runs', allErrors);
} catch (err) {
  fails.push('TEST CRASH: ' + (err && err.stack ? err.stack : String(err)));
  console.error(err);
} finally {
  await browser.close();
  if (viteProc) {
    try { process.kill(-viteProc.pid, 'SIGTERM'); } catch (_) {
      try { viteProc.kill('SIGTERM'); } catch (__) { /* ignore */ }
    }
  }
}

console.log('\n========================================');
if (fails.length) {
  console.log(`SETTINGS TESTS: ${fails.length} FAILED, ${passCount} passed`);
  fails.forEach((f) => console.log(' - ' + f));
  process.exit(1);
} else {
  console.log(`SETTINGS TESTS: ALL ${passCount} CHECKS PASSED`);
  process.exit(0);
}
