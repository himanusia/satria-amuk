// Mobile + touch + settings E2E for SATRIA AMUK 3D (lead QA harness).
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch } from './browser.mjs';

const OUT = fileURLToPath(new URL('./out/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const PORT = 5188;
const BASE = `http://localhost:${PORT}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function startServer() {
  const proc = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--bypass-lock'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { ...process.env, E2E: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('vite timeout')), 25000);
    const ok = (d) => /ready in|Local:/.test(String(d));
    proc.stdout.on('data', (d) => { if (ok(d)) { clearTimeout(t); resolve(proc); } });
    proc.stderr.on('data', (d) => { if (ok(d)) { clearTimeout(t); resolve(proc); } });
    proc.on('exit', (c) => { if (c && c !== 0) reject(new Error('vite exit ' + c)); });
  });
}

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

async function touchDrag(client, x0, y0, x1, y1, holdMs = 0, steps = 6, id = 1) {
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id }] });
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * t + (holdMs ? t * 30 : 0), y: y0 + (y1 - y0) * t, id }] });
    await sleep(16);
  }
  if (holdMs) await sleep(holdMs);
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function run() {
  const server = await startServer();
  const browser = await launch();
  const errors = [];
  const hookErrors = (page, tag) => {
    page.on('console', (m) => { if (m.type() === 'error') { errors.push(`[${tag}] console: ${m.text()}`); console.log(`[${tag}][err]`, m.text().slice(0, 300)); } });
    page.on('pageerror', (e) => { errors.push(`[${tag}] pageerror: ${e.message}`); console.log(`[${tag}][pageerror]`, e.message.slice(0, 300)); });
  };
  const report = {};

  // ===================== A. LANDSCAPE PHONE (TOUCH) =====================
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: IPHONE_UA });
  const page = await ctx.newPage();
  hookErrors(page, 'landscape');
  const client = await ctx.newCDPSession(page);
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__satria, null, { timeout: 30000 });
  await sleep(2200);
  report.boot = await page.evaluate(() => {
    const s = window.__satria;
    const bs = document.getElementById('boot-splash');
    const tc = document.getElementById('touch-controls');
    const ov = { w: document.documentElement.scrollWidth, iw: window.innerWidth };
    return { isTouch: s.app.isTouch, touchClass: document.body.classList.contains('touch-mode'), bootSplashGone: !bs || bs.classList.contains('done'), touchInDom: !!tc, overflowX: ov.w > ov.iw + 1, dpr: s.game.dpr, quality: s.game.qualityMode, mobile: s.game.isMobileMode, title3: !!s.title3, screen: s.app.screen };
  });
  await page.screenshot({ path: OUT + 'mobile_e2e_title_landscape.png' });

  // settings panel from title
  await page.tap('#btn-settings').catch(async () => { await page.click('#btn-settings'); });
  await sleep(500);
  await page.screenshot({ path: OUT + 'mobile_e2e_settings_landscape.png' });
  report.settingsOpen = await page.evaluate(() => !!(window.__satria.settingsPanel && window.__satria.settingsPanel.isOpen()));
  // close panel by tapping its close button
  await page.evaluate(() => { const b = document.querySelector('#settings-panel .sp-close'); if (b) b.click(); });
  await sleep(300);

  // flow to gameplay
  await page.tap('#btn-start'); await sleep(600);
  await page.tap('#btn-story-skip'); await sleep(900);
  await page.screenshot({ path: OUT + 'mobile_e2e_select_portraitish.png' });
  await page.tap('#btn-deploy'); await sleep(850);
  await page.screenshot({ path: OUT + 'mobile_e2e_brief.png' });
  await page.tap('#btn-mission-go'); await sleep(2800);
  report.stageStart = await page.evaluate(() => { const s = window.__satria, g = s.game; return { screen: s.app.screen, state: g.state, hero: g.activeId, alive: g.enemies.length, spawned: g.spawned, maxAlive: g.stage.maxAlive, touchActive: document.getElementById('touch-controls').classList.contains('active'), calls: g._perf.calls, tris: g._perf.tris, dpr: g.dpr, mobile: g.isMobileMode }; });
  await page.screenshot({ path: OUT + 'mobile_e2e_game_start.png' });

  // joystick drag: move up-left/up for 0.7s
  const stick = await page.locator('#touch-stick').boundingBox();
  const cx = stick.x + stick.width * 0.42, cy = stick.y + stick.height * 0.62;
  const before = await page.evaluate(() => ({ x: window.__satria.game.player.x, y: window.__satria.game.player.y }));
  await touchDrag(client, cx, cy, cx + 4, cy - 46, 650, 5, 1);
  await sleep(150);
  const afterMove = await page.evaluate(() => ({ x: window.__satria.game.player.x, y: window.__satria.game.player.y }));
  report.joystick = { before, after: afterMove, moved: Math.hypot(afterMove.x - before.x, afterMove.y - before.y) };

  // attack button hold (auto-repeat)
  const atk = await page.locator('.touch-btn[data-touch="attack"]').boundingBox();
  const ax = atk.x + atk.width / 2, ay = atk.y + atk.height / 2;
  const k0 = await page.evaluate(() => window.__satria.game.stats.kills);
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: ax, y: ay, id: 2 }] });
  await sleep(1100);
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(250);
  report.attack = await page.evaluate((k0) => { const g = window.__satria.game; return { kills: g.stats.kills, delta: g.stats.kills - k0, combo: g.combo, attacks: g.player.attack ? g.player.attack.kind : null }; }, k0);
  await page.screenshot({ path: OUT + 'mobile_e2e_fight.png' });

  // ultimate via button
  await page.evaluate(() => { const g = window.__satria.game; g.team[g.activeId].musou = 100; });
  await sleep(200);
  const ultBtn = await page.locator('.touch-btn[data-touch="ult"]').boundingBox();
  await page.touchscreen.tap(ultBtn.x + ultBtn.width / 2, ultBtn.y + ultBtn.height / 2);
  await sleep(700);
  await page.screenshot({ path: OUT + 'mobile_e2e_ult.png' });
  report.ult = await page.evaluate(() => { const g = window.__satria.game; return { ultsUsed: g.stats.ultsUsed, ultActive: !!g.player.ult, readyClass: document.querySelector('.touch-btn[data-touch="ult"]').classList.contains('ready') }; });
  await page.waitForFunction(() => { const g = window.__satria.game; return !g.player.ult; }, null, { timeout: 9000 }).catch(() => {});
  await sleep(200);

  // switch hero via team card tap
  const h0 = await page.evaluate(() => window.__satria.game.activeId);
  const card = await page.locator('.team-card[data-hero="kenari"]').boundingBox();
  if (card) { await page.touchscreen.tap(card.x + card.width / 2, card.y + card.height / 2); await sleep(500); }
  report.switchByCard = { before: h0, after: await page.evaluate(() => window.__satria.game.activeId), switches: await page.evaluate(() => window.__satria.game.stats.switches) };
  await page.screenshot({ path: OUT + 'mobile_e2e_switch.png' });

  // pause + resume via tap
  await page.tap('#btn-pause'); await sleep(450);
  await page.screenshot({ path: OUT + 'mobile_e2e_pause.png' });
  report.pause = await page.evaluate(() => ({ modal: window.__satria.app.modal, paused: window.__satria.app.paused }));
  await page.tap('#btn-resume'); await sleep(400);
  report.resume = await page.evaluate(() => ({ modal: window.__satria.app.modal, paused: window.__satria.app.paused }));

  // rotate overlay: switch viewport to portrait while in game
  await page.setViewportSize({ width: 390, height: 844 });
  await sleep(600);
  report.rotate = await page.evaluate(() => ({ shown: document.getElementById('rotate-overlay').classList.contains('show'), inner: [innerWidth, innerHeight] }));
  await page.screenshot({ path: OUT + 'mobile_e2e_rotate.png' });
  const tBefore = await page.evaluate(() => window.__satria.game.stats.time);
  await sleep(500);
  const tAfter = await page.evaluate(() => window.__satria.game.stats.time);
  report.rotatePaused = { tBefore, tAfter, frozen: Math.abs(tAfter - tBefore) < 0.08 };
  await page.tap('#btn-rotate-dismiss'); await sleep(700);
  report.rotateDismiss = await page.evaluate(() => ({ shown: document.getElementById('rotate-overlay').classList.contains('show'), paused: window.__satria.app.paused }));
  await page.screenshot({ path: OUT + 'mobile_e2e_portrait_game.png' });

  // perf sample in portrait gameplay (rAF)
  const fps = await page.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); function f() { n++; if (performance.now() - t0 < 1500) requestAnimationFrame(f); else res(Math.round(n / ((performance.now() - t0) / 1000))); } requestAnimationFrame(f); }));
  report.portraitFps = fps;
  await page.close(); await ctx.close();

  // ===================== B. DESKTOP (NON TOUCH) =====================
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p2 = await ctx2.newPage();
  hookErrors(p2, 'desktop');
  await p2.goto(BASE, { waitUntil: 'load' });
  await p2.waitForFunction(() => !!window.__satria, null, { timeout: 30000 });
  await sleep(1600);
  report.desktopBoot = await p2.evaluate(() => { const s = window.__satria; return { isTouch: s.app.isTouch, touchClass: document.body.classList.contains('touch-mode'), quality: s.game.qualityMode, mobile: s.game.isMobileMode, dpr: s.game.dpr, touchActive: document.getElementById('touch-controls').classList.contains('active') }; });
  await p2.screenshot({ path: OUT + 'mobile_e2e_desktop_title.png' });
  // open settings from title
  await p2.click('#btn-settings'); await sleep(450);
  await p2.screenshot({ path: OUT + 'mobile_e2e_desktop_settings.png' });
  report.desktopSettings = await p2.evaluate(() => !!(window.__satria.settingsPanel && window.__satria.settingsPanel.isOpen()));
  await p2.keyboard.press('Escape'); await sleep(300);
  report.desktopSettingsClosed = await p2.evaluate(() => !(window.__satria.settingsPanel && window.__satria.settingsPanel.isOpen()));
  // quick game start with keyboard only
  await p2.click('#btn-start'); await sleep(500); await p2.click('#btn-story-skip'); await sleep(800); await p2.click('#btn-deploy'); await sleep(800); await p2.click('#btn-mission-go'); await sleep(2400);
  await p2.keyboard.down('KeyW'); await sleep(900); await p2.keyboard.up('KeyW');
  for (let i = 0; i < 4; i++) { await p2.keyboard.press('KeyJ'); await sleep(130); }
  await sleep(350);
  report.desktopGame = await p2.evaluate(() => { const g = window.__satria.game; return { screen: window.__satria.app.screen, state: g.state, hero: g.activeId, kills: g.stats.kills, calls: g._perf.calls, dpr: g.dpr, touchActive: document.getElementById('touch-controls').classList.contains('active') }; });
  await p2.screenshot({ path: OUT + 'mobile_e2e_desktop_game.png' });
  await p2.close(); await ctx2.close();

  report.errors = errors;
  console.log(JSON.stringify(report, null, 1));
  await browser.close();
  server.kill('SIGTERM');
  process.exit(errors.length ? 1 : 0);
}
run().catch((e) => { console.error('MOBILE E2E FAILED', e); process.exit(1); });
