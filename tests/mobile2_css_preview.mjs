// SATRIA AMUK — mobile.css verification (screenshots + geometry/overflow checks).
// Run: node tests/mobile2_css_preview.mjs
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch } from './browser.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = fileURLToPath(new URL('./out/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const PORT = 5227;
const BASE = `http://localhost:${PORT}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

async function startServer() {
  try {
    const res = await fetch(BASE);
    if (res.ok) return { proc: null, reused: true };
  } catch (_) { /* not running */ }
  const proc = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--bypass-lock'], {
    cwd: ROOT, env: { ...process.env, E2E: '1' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('vite timeout')), 30000);
    const ok = (d) => /ready in|Local:/.test(String(d));
    proc.stdout.on('data', (d) => { if (ok(d)) { clearTimeout(t); resolve({ proc, reused: false }); } });
    proc.stderr.on('data', (d) => { if (ok(d)) { clearTimeout(t); resolve({ proc, reused: false }); } });
    proc.on('exit', (c) => { if (c && c !== 0) { clearTimeout(t); reject(new Error('vite exit ' + c)); } });
  });
}

// In-page geometry inspector (returns overlaps, offscreen elements, overflow)
function inspectPage() {
  const rect = (el) => {
    if (!el) return null;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return null;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1) };
  };
  const hit = (a, b, pad = 1) => {
    if (!a || !b) return 0;
    const w = Math.min(a.right, b.right) - Math.max(a.x, b.x);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y);
    if (w <= pad || h <= pad) return 0;
    return +(w * h).toFixed(0);
  };
  const pairsOverlap = (listA, listB, skipSame = true) => {
    const out = [];
    for (const a of listA) {
      for (const b of listB) {
        if (skipSame && a.name === b.name) continue;
        const area = hit(a.rect, b.rect);
        if (area > 0) out.push({ a: a.name, b: b.name, area });
      }
    }
    return out;
  };
  const collect = (sel, prefix) => {
    const arr = [];
    document.querySelectorAll(sel).forEach((el, i) => {
      const r = rect(el);
      if (r) arr.push({ name: `${prefix}${i ? '#' + i : ''}`, rect: r, el });
    });
    return arr;
  };

  const vw = window.innerWidth, vh = window.innerHeight;
  const res = { vw, vh, overflows: [], hudOverlaps: [], huds: {}, screen: null };

  const activeScreen = document.querySelector('.screen.active');
  if (activeScreen) {
    res.screen = {
      id: activeScreen.id,
      scrollW: activeScreen.scrollWidth, clientW: activeScreen.clientWidth,
      scrollH: activeScreen.scrollHeight, clientH: activeScreen.clientHeight,
      overflowX: activeScreen.scrollWidth > activeScreen.clientWidth + 1,
    };
  }
  if (document.documentElement.scrollWidth > vw + 1) res.overflows.push(`document ${document.documentElement.scrollWidth}>${vw}`);

  const tc = document.getElementById('touch-controls');
  const tcActive = !!(tc && tc.classList.contains('active') && getComputedStyle(tc).display !== 'none');
  if (tcActive) {
    const buttons = collect('.touch-btn', 'btn:');
    const stick = collect('.touch-stick-base', 'stick-base:');
    const knob = collect('.touch-stick-knob', 'knob:');
    const hudEls = [
      ...collect('.hud-hero', 'hero'),
      ...collect('.team-card', 'team:'),
      ...collect('.objective-panel', 'objective:'),
      ...collect('.boss-bar', 'bossbar:'),
      ...collect('.hud-meta', 'meta'),
      ...collect('.hud-corner-btns', 'cornerbtns'),
      ...collect('.combo-box', 'combo'),
      ...collect('.toast', 'toast:'),
      ...collect('.boss-taunt', 'taunt'),
      ...collect('.cutin.show', 'cutin'),
      ...collect('.stage-banner.show', 'stagebanner'),
    ].filter((h) => {
      if (h.name.startsWith('combo')) {
        const el = h.el; const cs = getComputedStyle(el);
        if (parseFloat(cs.opacity) < 0.3) return false;
      }
      if (h.name.startsWith('taunt')) { if (parseFloat(getComputedStyle(h.el).opacity) < 0.3) return false; }
      return true;
    });
    const controls = [...buttons, ...stick];
    res.hudOverlaps.push(...pairsOverlap(controls, hudEls));
    res.hudOverlaps.push(...pairsOverlap(buttons, stick));
    res.hudOverlaps.push(...pairsOverlap(hudEls, hudEls));
    // offscreen controls / HUD
    for (const c of [...buttons, ...stick, ...knob]) {
      if (c.rect.x < -2 || c.rect.right > vw + 2 || c.rect.y < -2 || c.rect.bottom > vh + 2) {
        res.overflows.push(`${c.name} offscreen ${JSON.stringify(c.rect)}`);
      }
    }
    res.huds = {
      buttons: Object.fromEntries(buttons.map((b) => [b.name, b.rect])),
      stick: stick[0]?.rect || null,
      knob: knob[0]?.rect || null,
      hero: res.huds.hero || hudEls.find((h) => h.name === 'hero')?.rect || null,
      team: hudEls.filter((h) => h.name.startsWith('team:')).map((h) => h.rect),
      objective: hudEls.find((h) => h.name.startsWith('objective'))?.rect || null,
      bossbar: hudEls.find((h) => h.name.startsWith('bossbar'))?.rect || null,
      meta: hudEls.find((h) => h.name.startsWith('meta'))?.rect || null,
      cornerbtns: hudEls.find((h) => h.name.startsWith('cornerbtns'))?.rect || null,
      combo: hudEls.find((h) => h.name.startsWith('combo'))?.rect || null,
      toast: hudEls.find((h) => h.name.startsWith('toast'))?.rect || null,
      taunt: hudEls.find((h) => h.name.startsWith('taunt'))?.rect || null,
    };
  }
  return res;
}

// Inspect active menu screen: key rects + horizontal overflow + menu vs topbar/footer collisions
function inspectMenu() {
  const rect = (sel) => {
    const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
    if (!el) return null;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return null;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1) };
  };
  const hit = (a, b) => {
    if (!a || !b) return 0;
    const w = Math.min(a.right, b.right) - Math.max(a.x, b.x);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y);
    return (w > 1 && h > 1) ? +(w * h).toFixed(0) : 0;
  };
  const vw = innerWidth, vh = innerHeight;
  const active = document.querySelector('.screen.active');
  const res = {
    screen: active?.id || null,
    scrollW: active?.scrollWidth, clientW: active?.clientWidth,
    scrollH: active?.scrollHeight, clientH: active?.clientHeight,
    overflowX: !!active && active.scrollWidth > active.clientWidth + 1,
    docOverflowX: document.documentElement.scrollWidth > vw + 1,
    issues: [],
  };
  if (active?.id === 'screen-title') {
    const topbar = rect('#screen-title .title-topbar');
    const content = rect('#screen-title .title-content');
    const kicker = rect('#screen-title .title-kicker');
    const menu = rect('#screen-title .title-menu');
    const footer = rect('#screen-title .title-footer');
    const btns = [...document.querySelectorAll('#screen-title .title-menu .btn')].map((b) => ({ label: b.textContent.trim().slice(0, 18), ...rect(b) }));
    res.title = { topbar, kicker, menu, footer, btns };
    for (const b of btns) {
      if (!b.w) { res.issues.push(`title btn missing: ${b.label}`); continue; }
      if (b.x < 0 || b.right > vw + 1 || b.bottom > (footer?.y ?? vh) + 1 || b.y < (topbar?.bottom ?? 0) - 6) res.issues.push(`title btn out of safe area: ${b.label} ${JSON.stringify(b)}`);
    }
    if (menu && footer && menu.bottom > footer.y + 1) res.issues.push(`title menu overlaps footer by ${(menu.bottom - footer.y).toFixed(1)}px`);
    if (kicker && topbar && kicker.y < topbar.bottom - 1) res.issues.push(`title kicker overlaps topbar by ${(topbar.bottom - kicker.y).toFixed(1)}px`);
  }
  if (active?.id === 'screen-story') {
    const panel = rect('.comic-panel'); const controls = rect('.story-controls'); const frame = rect('.story-frame');
    res.story = { panel, controls, frame };
    if (panel && frame && panel.bottom > frame.bottom + 1) res.issues.push('story panel overflows frame');
  }
  if (active?.id === 'screen-select') {
    const cards = [...document.querySelectorAll('.hero-card')].map((c) => rect(c));
    res.select = { cards, deploy: rect('#btn-deploy'), back: rect('#btn-select-back'), head: rect('.select-screen .screen-head') };
    if (res.select.deploy && res.select.deploy.right > vw + 1) res.issues.push('deploy offscreen');
  }
  if (active?.id === 'screen-brief') {
    res.brief = { card: rect('.brief-card'), actions: rect('.brief-actions'), go: rect('#btn-mission-go'), back: rect('#btn-brief-back') };
    if (res.brief.card && res.brief.card.right > vw + 1) res.issues.push('brief card offscreen');
  }
  if (active?.id === 'screen-upgrade') {
    const cards = [...document.querySelectorAll('.upgrade-card')].map((c) => rect(c));
    res.upgrade = { cards, head: rect('.upgrade-screen .screen-head') };
    for (const c of cards) if (c && c.right > vw + 1) res.issues.push('upgrade card offscreen');
    if (cards.length > 1 && cards[0] && cards[1] && hit(cards[0], cards[1]) > 0) res.issues.push('upgrade cards overlap');
  }
  if (active?.id === 'screen-end') {
    res.end = { card: rect('.end-card'), body: rect('.end-body'), stats: rect('.end-stats'), actions: rect('.end-actions'), next: rect('#btn-end-next'), menu: rect('#btn-end-menu'), defeat: active.classList.contains('defeat') };
    if (res.end.card && res.end.card.right > vw + 1) res.issues.push('end card offscreen');
  }
  if (active?.id === 'screen-howto' || active?.id === 'screen-credits' || active?.id === 'screen-pause') {
    const card = rect('.modal-card'); const actions = rect('.modal-actions');
    res.modal = { card, actions, close: rect('.modal-close'), touch: rect('#howto-touch'), stickyVisible: actions ? actions.y < vh && actions.bottom <= vh + 1 : null };
    if (card && card.right > vw + 1) res.issues.push('modal card offscreen horizontally');
    if (actions && (actions.bottom > vh + 1 || actions.y < 0)) res.issues.push(`modal actions not visible in viewport: ${JSON.stringify(actions)}`);
  }
  return res;
}

async function shot(page, name) {
  await page.screenshot({ path: OUT + name });
  return name;
}

async function tapSafe(page, sel) {
  const loc = page.locator(sel).first();
  await loc.tap({ timeout: 6000 }).catch(async () => { await loc.click({ timeout: 4000 }); });
}

async function bootSplashShot(browser, viewport, name) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: IPHONE_UA });
  const page = await ctx.newPage();
  await page.route('**/src/main3d.js', (route) => route.abort());
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await sleep(450);
  const info = await page.evaluate(() => {
    const g = (s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1) }; };
    const b = g('.boot-box'); const notes = g('.boot-note'); const bar = g('.boot-bar');
    return { vw: innerWidth, vh: innerHeight, box: b, bar, notes, fits: !!b && b.x >= 0 && b.y >= 0 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1, overflowX: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  await page.screenshot({ path: OUT + name });
  await ctx.close();
  return { name, ...info };
}

async function landscapeFlow(browser, report, errors) {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: IPHONE_UA });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('[landscape] pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('[landscape] console: ' + m.text().slice(0, 200)); });
  const client = await ctx.newCDPSession(page);
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__satria, null, { timeout: 30000 });
  await sleep(1900);

  await shot(page, 'mobile2_title_landscape_844x390.png');
  report.landTitle = await page.evaluate(inspectMenu);

  // settings from title
  await tapSafe(page, '#btn-settings');
  await sleep(450);
  await shot(page, 'mobile2_settings_landscape_844x390.png');
  report.landSettings = await page.evaluate(() => {
    const card = document.querySelector('#settings-panel .sp-card');
    const r = card?.getBoundingClientRect();
    return { open: !!(window.__satria.settingsPanel && window.__satria.settingsPanel.isOpen()), card: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom), right: Math.round(r.right) } : null, vw: innerWidth, vh: innerHeight };
  });
  await page.evaluate(() => { const b = document.querySelector('#settings-panel .sp-close'); if (b) b.click(); });
  await sleep(350);

  // start -> story -> select -> brief -> gameplay
  await tapSafe(page, '#btn-start'); await sleep(750);
  await shot(page, 'mobile2_story_landscape_844x390.png');
  report.landStory = await page.evaluate(inspectMenu);

  await tapSafe(page, '#btn-story-skip'); await sleep(850);
  await shot(page, 'mobile2_select_landscape_844x390.png');
  report.landSelect = await page.evaluate(inspectMenu);

  await tapSafe(page, '#btn-deploy'); await sleep(750);
  await shot(page, 'mobile2_brief_landscape_844x390.png');
  report.landBrief = await page.evaluate(inspectMenu);

  await tapSafe(page, '#btn-mission-go'); await sleep(3000);
  await shot(page, 'mobile2_game_landscape_844x390.png');
  report.landGame = await page.evaluate(inspectPage);
  report.landGameState = await page.evaluate(() => {
    const s = window.__satria; const tc = document.getElementById('touch-controls');
    return { screen: s.app.screen, touchActive: tc.classList.contains('active'), bodyTouch: document.body.classList.contains('touch-mode'), buttons: document.querySelectorAll('.touch-btn').length, fpsState: s.game.state };
  });

  // joystick drag + active shot
  const stick = await page.locator('#touch-stick').boundingBox();
  const sx = stick.x + stick.width * 0.42, sy = stick.y + stick.height * 0.62;
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy, id: 1 }] });
  for (let i = 1; i <= 5; i++) {
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sx + i * 5, y: sy - i * 9, id: 1 }] });
    await sleep(18);
  }
  await sleep(80);
  await shot(page, 'mobile2_stick_active_844x390.png');
  report.landStickActive = await page.evaluate(() => {
    const b = document.querySelector('.touch-stick-base').getBoundingClientRect();
    const k = document.querySelector('.touch-stick-knob').getBoundingClientRect();
    const active = document.querySelector('.touch-stick').classList.contains('active');
    return { active, base: { x: Math.round(b.x), y: Math.round(b.y), cx: Math.round(b.x + b.width / 2), cy: Math.round(b.y + b.height / 2) }, knob: { cx: Math.round(k.x + k.width / 2), cy: Math.round(k.y + k.height / 2) } };
  });
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(300);
  report.landStickReleased = await page.evaluate(() => {
    const b = document.querySelector('.touch-stick-base').getBoundingClientRect();
    const k = document.querySelector('.touch-stick-knob').getBoundingClientRect();
    return { active: document.querySelector('.touch-stick').classList.contains('active'), delta: Math.round(Math.hypot((b.x + b.width / 2) - (k.x + k.width / 2), (b.y + b.height / 2) - (k.y + k.height / 2))) };
  });

  // HUD stress: pause loop, force boss bar + combo + toast + taunt, button states (ready/cooling)
  await page.evaluate(() => {
    const s = window.__satria; s.app.paused = true;
    document.getElementById('touch-controls').classList.add('active');
    const bb = document.getElementById('boss-bar'); bb.classList.remove('hidden');
    document.getElementById('boss-name').textContent = 'SANG KORUPTOR';
    document.getElementById('boss-phase').textContent = 'FASE 3';
    const combo = document.getElementById('combo-box'); combo.classList.remove('idle'); combo.classList.add('hot');
    document.getElementById('combo-rank').textContent = 'SSS';
    document.getElementById('combo-num').textContent = '128';
    document.getElementById('combo-callout').textContent = 'LUAR BIASA!'; document.getElementById('combo-callout').classList.add('show');
    const toast = document.createElement('div'); toast.className = 'toast gold'; toast.textContent = 'NGAMUK SIAP! Tekan Q — LODAYA'; document.getElementById('toast-stack').appendChild(toast);
    const taunt = document.getElementById('boss-taunt'); taunt.classList.add('show'); document.getElementById('boss-taunt-text').textContent = 'Kalian mau ke mana, bocah? Sini saya gebrak!';
    const ult = document.querySelector('.touch-btn.touch-ult'); ult.classList.add('ready'); ult.classList.remove('cooling');
    document.querySelector('.touch-btn.touch-dash').classList.add('cooling');
    document.querySelector('.touch-btn.touch-heavy').classList.add('cooling');
    document.querySelector('.team-card[data-hero="kenari"]').classList.add('ready');
  });
  await sleep(250);
  await shot(page, 'mobile2_game_hudstress_844x390.png');
  report.landStress = await page.evaluate(inspectPage);
  report.touchStates = await page.evaluate(() => {
    const cs = (sel) => getComputedStyle(document.querySelector(sel));
    return {
      ultReadyFilter: cs('.touch-btn.touch-ult.ready').filter, ultReadyAnim: cs('.touch-btn.touch-ult.ready').animationName,
      dashCoolingFilter: cs('.touch-btn.touch-dash.cooling').filter,
      heavyCoolingFilter: cs('.touch-btn.touch-heavy.cooling').filter,
      attackTransformNone: cs('.touch-btn.touch-attack').transform,
    };
  });
  // locked layer visual
  await page.evaluate(() => document.querySelector('.touch-layer').classList.add('locked'));
  await sleep(250);
  report.touchLocked = await page.evaluate(() => { const l = document.querySelector('.touch-layer'); const cs = getComputedStyle(l); return { opacity: cs.opacity, pointerEvents: cs.pointerEvents }; });
  await page.evaluate(() => document.querySelector('.touch-layer').classList.remove('locked'));
  // resume loop, reset simulated DOM
  await page.evaluate(() => {
    const s = window.__satria; s.app.paused = false;
    document.querySelectorAll('.touch-btn .ready').forEach((b) => b.classList.remove('ready'));
    document.getElementById('boss-bar').classList.add('hidden');
    document.getElementById('boss-taunt').classList.remove('show');
  });
  await sleep(300);

  // pause + pause-settings
  await tapSafe(page, '#btn-pause'); await sleep(500);
  await shot(page, 'mobile2_pause_landscape_844x390.png');
  report.landPause = await page.evaluate(inspectMenu);
  await tapSafe(page, '#btn-pause-settings'); await sleep(500);
  await shot(page, 'mobile2_settings_from_pause_844x390.png');
  await page.evaluate(() => { const b = document.querySelector('#settings-panel .sp-close'); if (b) b.click(); });
  await sleep(500);
  report.landBackToPause = await page.evaluate(() => ({ modal: window.__satria.app.modal, paused: window.__satria.app.paused }));

  // upgrade via real hook
  await page.evaluate(() => {
    window.__satria.hooks.onStageEnd({ victory: true, final: false, stageId: 1, mode: 'campaign', stats: { time: 120, score: 45000, kills: 80, maxCombo: 42, coins: 120, damageTaken: 12 } });
  });
  await sleep(1100);
  await shot(page, 'mobile2_upgrade_landscape_844x390.png');
  report.landUpgrade = await page.evaluate(inspectMenu);
  report.landUpgradeText = await page.evaluate(() => document.getElementById('upgrade-kicker')?.textContent);

  // ending via real hook
  await page.evaluate(() => {
    window.__satria.hooks.onStageEnd({ victory: true, final: true, stageId: 3, mode: 'campaign', ranks: { key: 'S' }, stats: { time: 245, score: 128450, kills: 321, maxCombo: 87, coins: 540, damageTaken: 32 } });
  });
  await sleep(1200);
  await shot(page, 'mobile2_end_landscape_844x390.png');
  report.landEnd = await page.evaluate(inspectMenu);

  // howto modal (mock on top of stripped screens)
  await page.evaluate(() => {
    document.querySelectorAll('.screen.active').forEach((s) => s.classList.remove('active'));
    document.getElementById('screen-howto').classList.add('active');
  });
  await sleep(500);
  await shot(page, 'mobile2_howto_landscape_844x390.png');
  report.landHowto = await page.evaluate(inspectMenu);
  await page.evaluate(() => document.getElementById('screen-howto').scrollTo(0, 260));
  await sleep(250);
  await shot(page, 'mobile2_howto_scrolled_landscape_844x390.png');
  report.landHowtoScrolled = await page.evaluate(inspectMenu);

  // rotate overlay via viewport switch while in game: reload fresh quick game is faster via existing page? Use new quick page in same ctx.
  await page.close(); await ctx.close();
}

async function portraitFlow(browser, report, errors) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: IPHONE_UA });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('[portrait] pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('[portrait] console: ' + m.text().slice(0, 200)); });
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__satria, null, { timeout: 30000 });
  await sleep(1900);

  await shot(page, 'mobile2_title_390x844.png');
  report.portTitle = await page.evaluate(inspectMenu);

  // howto from title
  await tapSafe(page, '#btn-howto'); await sleep(550);
  await shot(page, 'mobile2_howto_390x844.png');
  report.portHowtoTop = await page.evaluate(inspectMenu);
  await page.evaluate(() => { const el = document.getElementById('howto-touch'); el.scrollIntoView({ block: 'center' }); });
  await sleep(300);
  await shot(page, 'mobile2_howto_touch_390x844.png');
  report.portHowtoTouch = await page.evaluate(inspectMenu);
  report.portHowtoTouchStyles = await page.evaluate(() => {
    const el = document.getElementById('howto-touch'); const cs = getComputedStyle(el); const grid = getComputedStyle(el.querySelector('.howto-touch-grid'));
    return { borderLeft: cs.borderLeftWidth + ' ' + cs.borderLeftColor, columns: grid.gridTemplateColumns, bg: cs.backgroundColor };
  });
  await tapSafe(page, '.howto-card .modal-close'); await sleep(450);

  // story -> select -> brief -> game
  await tapSafe(page, '#btn-start'); await sleep(800);
  await shot(page, 'mobile2_story_390x844.png');
  report.portStory = await page.evaluate(inspectMenu);
  await tapSafe(page, '#btn-story-skip'); await sleep(850);
  await shot(page, 'mobile2_select_390x844.png');
  report.portSelect = await page.evaluate(inspectMenu);
  // scroll to bottom of select to capture footer buttons
  await page.evaluate(() => { const s = document.getElementById('screen-select'); s.scrollTo(0, s.scrollHeight); });
  await sleep(250);
  await shot(page, 'mobile2_select_footer_390x844.png');
  report.portSelectBottom = await page.evaluate(inspectMenu);
  await tapSafe(page, '#btn-deploy'); await sleep(750);
  await shot(page, 'mobile2_brief_390x844.png');
  report.portBrief = await page.evaluate(inspectMenu);
  await tapSafe(page, '#btn-mission-go'); await sleep(1500);
  report.portRotateAfterStart = await page.evaluate(inspectMenu);
  await shot(page, 'mobile2_rotate_390x844.png');
  report.portRotateInfo = await page.evaluate(() => {
    const ov = document.getElementById('rotate-overlay'); const card = document.querySelector('.rotate-card'); const btn = document.getElementById('btn-rotate-dismiss');
    const r = card.getBoundingClientRect(); const b = btn.getBoundingClientRect(); const phone = getComputedStyle(document.querySelector('.rotate-phone')).animationName;
    return { shown: ov.classList.contains('show'), display: getComputedStyle(ov).display, z: getComputedStyle(ov).zIndex, card: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom), right: Math.round(r.right) }, btnH: Math.round(b.height), btnBottom: Math.round(b.bottom), vh: innerHeight, anim: phone };
  });
  await tapSafe(page, '#btn-rotate-dismiss'); await sleep(750);
  await shot(page, 'mobile2_game_portrait_390x844.png');
  report.portGame = await page.evaluate(inspectPage);
  // portrait HUD stress
  await page.evaluate(() => {
    const s = window.__satria; s.app.paused = true;
    document.getElementById('touch-controls').classList.add('active');
    const bb = document.getElementById('boss-bar'); bb.classList.remove('hidden');
    document.getElementById('boss-name').textContent = 'SANG KORUPTOR';
    const combo = document.getElementById('combo-box'); combo.classList.remove('idle'); combo.classList.add('hot');
    document.getElementById('combo-rank').textContent = 'SSS'; document.getElementById('combo-num').textContent = '128';
    document.getElementById('combo-callout').textContent = 'LUAR BIASA!'; document.getElementById('combo-callout').classList.add('show');
    const toast = document.createElement('div'); toast.className = 'toast gold'; toast.textContent = 'NGAMUK SIAP! Tekan Q — LODAYA'; document.getElementById('toast-stack').appendChild(toast);
    const taunt = document.getElementById('boss-taunt'); taunt.classList.add('show'); document.getElementById('boss-taunt-text').textContent = 'Kalian mau ke mana, bocah?';
  });
  await sleep(300);
  await shot(page, 'mobile2_game_hudstress_390x844.png');
  report.portStress = await page.evaluate(inspectPage);
  await page.evaluate(() => { const s = window.__satria; s.app.paused = false; });

  // upgrade portrait via hook
  await page.evaluate(() => { window.__satria.hooks.onStageEnd({ victory: true, final: false, stageId: 1, mode: 'campaign', stats: { time: 120, score: 45000, kills: 80, maxCombo: 42, coins: 120, damageTaken: 12 } }); });
  await sleep(1100);
  await shot(page, 'mobile2_upgrade_390x844.png');
  report.portUpgrade = await page.evaluate(inspectMenu);

  // ending portrait via hook
  await page.evaluate(() => { window.__satria.hooks.onStageEnd({ victory: true, final: true, stageId: 3, mode: 'campaign', ranks: { key: 'S' }, stats: { time: 245, score: 128450, kills: 321, maxCombo: 87, coins: 540, damageTaken: 32 } }); });
  await sleep(1200);
  await shot(page, 'mobile2_end_390x844.png');
  report.portEnd = await page.evaluate(inspectMenu);
  await page.evaluate(() => { const s = document.getElementById('screen-end'); s.scrollTo(0, s.scrollHeight); });
  await sleep(250);
  await shot(page, 'mobile2_end_footer_390x844.png');
  report.portEndBottom = await page.evaluate(inspectMenu);

  // defeat variant portrait
  await page.evaluate(() => { window.__satria.hooks.onStageEnd({ victory: false, final: true, stageId: 1, mode: 'campaign', stats: { time: 45, score: 1250, kills: 2, maxCombo: 2, coins: 10, damageTaken: 620 } }); });
  await sleep(1000);
  await shot(page, 'mobile2_end_defeat_390x844.png');
  report.portDefeat = await page.evaluate(inspectMenu);

  await page.close(); await ctx.close();
}

async function smallLandscapeFlow(browser, report, errors) {
  const ctx = await browser.newContext({ viewport: { width: 740, height: 360 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: IPHONE_UA });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('[740] pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('[740] console: ' + m.text().slice(0, 200)); });
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__satria, null, { timeout: 30000 });
  await sleep(1800);
  await shot(page, 'mobile2_title_740x360.png');
  report.smallTitle = await page.evaluate(inspectMenu);
  await tapSafe(page, '#btn-start'); await sleep(700);
  await tapSafe(page, '#btn-story-skip'); await sleep(800);
  await shot(page, 'mobile2_select_740x360.png');
  report.smallSelect = await page.evaluate(inspectMenu);
  await tapSafe(page, '#btn-deploy'); await sleep(700);
  await shot(page, 'mobile2_brief_740x360.png');
  report.smallBrief = await page.evaluate(inspectMenu);
  await tapSafe(page, '#btn-mission-go'); await sleep(3000);
  await shot(page, 'mobile2_game_740x360.png');
  report.smallGame = await page.evaluate(inspectPage);
  await page.evaluate(() => {
    const s = window.__satria; s.app.paused = true;
    document.getElementById('touch-controls').classList.add('active');
    const bb = document.getElementById('boss-bar'); bb.classList.remove('hidden');
    document.getElementById('boss-name').textContent = 'SANG KORUPTOR';
    const combo = document.getElementById('combo-box'); combo.classList.remove('idle'); combo.classList.add('hot');
    document.getElementById('combo-rank').textContent = 'SSS'; document.getElementById('combo-num').textContent = '128';
    document.getElementById('combo-callout').textContent = 'LUAR BIASA!'; document.getElementById('combo-callout').classList.add('show');
    const toast = document.createElement('div'); toast.className = 'toast gold'; toast.textContent = 'NGAMUK SIAP! Tekan Q — LODAYA'; document.getElementById('toast-stack').appendChild(toast);
    const taunt = document.getElementById('boss-taunt'); taunt.classList.add('show'); document.getElementById('boss-taunt-text').textContent = 'Kalian mau ke mana, bocah? Sini saya gebrak!';
  });
  await sleep(300);
  await shot(page, 'mobile2_game_hudstress_740x360.png');
  report.smallStress = await page.evaluate(inspectPage);
  await page.evaluate(() => { window.__satria.app.paused = false; window.__satria.hooks.onStageEnd({ victory: true, final: false, stageId: 1, mode: 'campaign', stats: { time: 100, score: 20000, kills: 50, maxCombo: 20, coins: 60, damageTaken: 10 } }); });
  await sleep(1100);
  await shot(page, 'mobile2_upgrade_740x360.png');
  report.smallUpgrade = await page.evaluate(inspectMenu);
  await page.close(); await ctx.close();
}

async function desktopFlow(browser, report, errors) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('[desktop] pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('[desktop] console: ' + m.text().slice(0, 200)); });
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__satria, null, { timeout: 30000 });
  await sleep(1900);
  await shot(page, 'mobile2_desktop_title_1440x900.png');
  report.desktop = await page.evaluate(() => {
    const s = window.__satria;
    const tc = document.getElementById('touch-controls');
    const menu = document.querySelector('#screen-title .title-menu')?.getBoundingClientRect();
    const content = document.querySelector('#screen-title .title-content')?.getBoundingClientRect();
    const logo = document.querySelector('#screen-title .logo-satria') ? getComputedStyle(document.querySelector('#screen-title .logo-satria')).fontSize : null;
    const hero = document.querySelector('#screen-title .title-menu .btn-hero');
    const hcs = hero ? getComputedStyle(hero) : null;
    return {
      touchMode: document.body.classList.contains('touch-mode'), touchDisplay: tc ? getComputedStyle(tc).display : null,
      logoFont: logo, heroHeight: hero ? Math.round(hero.getBoundingClientRect().height) : null,
      heroMinHeight: hcs?.minHeight, contentWidth: content ? Math.round(content.width) : null,
      menuWidth: menu ? Math.round(menu.width) : null, docOverflowX: document.documentElement.scrollWidth > innerWidth + 1,
      titleTopbarPad: getComputedStyle(document.querySelector('.title-topbar')).padding,
    };
  });
  await page.close(); await ctx.close();
}

async function rotateSwitchCheck(browser, report, errors) {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: IPHONE_UA });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('[rotate] pageerror: ' + e.message));
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__satria, null, { timeout: 30000 });
  await sleep(1600);
  await tapSafe(page, '#btn-bossrush'); await sleep(900);
  await shot(page, 'mobile2_select_bossrush_844x390.png');
  report.bossrushSelect = await page.evaluate(inspectMenu);
  await tapSafe(page, '#btn-deploy'); await sleep(3000);
  report.rotateGameReady = await page.evaluate(() => ({ screen: window.__satria.app.screen, state: window.__satria.game.state, touchActive: document.getElementById('touch-controls').classList.contains('active') }));
  await page.setViewportSize({ width: 390, height: 844 });
  await sleep(800);
  report.rotateSwitch = await page.evaluate(() => {
    const ov = document.getElementById('rotate-overlay');
    const r = document.querySelector('.rotate-card').getBoundingClientRect();
    const b = document.getElementById('btn-rotate-dismiss').getBoundingClientRect();
    return { shown: ov.classList.contains('show'), paused: window.__satria.app.paused, overlayScrollable: getComputedStyle(ov).overflowY, card: { x: Math.round(r.x), y: Math.round(r.y), right: Math.round(r.right), bottom: Math.round(r.bottom) }, btnH: Math.round(b.height), vh: innerHeight, touchActive: document.getElementById('touch-controls').classList.contains('active') };
  });
  await page.screenshot({ path: OUT + 'mobile2_rotate_switch_390x844.png' });
  await tapSafe(page, '#btn-rotate-dismiss'); await sleep(700);
  report.rotateDismissed = await page.evaluate(() => ({ shown: document.getElementById('rotate-overlay').classList.contains('show'), touchActive: document.getElementById('touch-controls').classList.contains('active') }));
  await page.setViewportSize({ width: 844, height: 390 }); await sleep(500);
  await page.close(); await ctx.close();
}

async function run() {
  const { proc, reused } = await startServer();
  const browser = await launch();
  const errors = [];
  const report = {};
  try {
    report.bootLandscape = await bootSplashShot(browser, { width: 844, height: 390 }, 'mobile2_boot_844x390.png');
    report.bootPortrait = await bootSplashShot(browser, { width: 390, height: 844 }, 'mobile2_boot_390x844.png');
    await desktopFlow(browser, report, errors);
    await landscapeFlow(browser, report, errors);
    await portraitFlow(browser, report, errors);
    await smallLandscapeFlow(browser, report, errors);
    await rotateSwitchCheck(browser, report, errors);
    report.errors = errors;
  } catch (e) {
    report.fatal = String(e && e.stack || e);
  }
  writeFileSync(OUT + 'mobile2_report.json', JSON.stringify(report, null, 1));
  // concise console summary
  const summarize = (name) => {
    const v = report[name];
    if (!v) return null;
    const out = { screen: v.screen, overflowX: v.overflowX };
    if (v.issues && v.issues.length) out.issues = v.issues;
    if (v.hudOverlaps && v.hudOverlaps.length) out.hudOverlaps = v.hudOverlaps;
    if (v.overflows && v.overflows.length) out.overflows = v.overflows;
    if (v.huds && v.huds.buttons) out.huds = v.huds;
    if (v.title) out.title = v.title;
    if (v.brief) out.brief = v.brief;
    if (v.end) out.end = v.end;
    if (v.modal) out.modal = v.modal;
    return out;
  };
  const summary = {};
  for (const k of Object.keys(report)) {
    if (k === 'errors' || k === 'fatal') continue;
    const s = summarize(k);
    summary[k] = s !== null ? s : report[k];
  }
  console.log(JSON.stringify(summary, null, 1));
  console.log('ERRORS', JSON.stringify(errors, null, 1));
  if (report.fatal) console.log('FATAL', report.fatal);
  await browser.close();
  if (proc) proc.kill('SIGTERM');
  process.exit(report.fatal || errors.length ? 1 : 0);
}
run().catch((e) => { console.error('MOBILE2 PREVIEW FAILED', e); process.exit(1); });
