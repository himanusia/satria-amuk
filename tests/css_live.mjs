// Live integration probe against the REAL app (main.js + art modules) on :5196.
// Captures real title / story / select / brief / gameplay screens to verify CSS against real content.
import { launch } from './browser.mjs';
import path from 'node:path';
const OUT = path.resolve('tests/out');
const URL = process.env.LIVE_URL || 'http://localhost:5196/';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
await page.goto(URL, { waitUntil: 'load' }).catch((e) => errors.push('GOTO: ' + e.message));
await page.waitForFunction(() => document.fonts.status === 'loaded', null, { timeout: 15000 }).catch(() => {});
await page.waitForTimeout(4000);
const shot = async (name) => { await page.screenshot({ path: path.join(OUT, name) }); console.log('saved', name); };
const state = () => page.evaluate(() => ({
  active: [...document.querySelectorAll('.screen.active')].map((s) => s.id),
  gameHidden: document.getElementById('game-layer').classList.contains('hidden'),
  cards: document.querySelectorAll('.hero-card').length,
  roster: (() => { const r = document.querySelector('.title-roster'); const cs = getComputedStyle(r); const b = r.getBoundingClientRect(); return { display: cs.display, opacity: cs.opacity, box: [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)] }; })(),
  portrait: (() => { const p = document.getElementById('hud-portrait'); return { srcLen: (p.getAttribute('src') || '').length, nw: p.naturalWidth, box: (() => { const b = p.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; })() }; })(),
  titleOpacity: getComputedStyle(document.getElementById('screen-title')).opacity,
  fade: getComputedStyle(document.getElementById('fade-overlay')).opacity,
}));
console.log('STATE title', JSON.stringify(await state()));
await shot('css_live_title.png');

const click = async (sel) => { const el = await page.$(sel); if (!el) { console.log('missing', sel); return false; } await el.click().catch((e) => console.log('clickfail', sel, e.message)); return true; };
// modals from title
if (await click('#btn-credits')) {
  await page.waitForTimeout(800);
  console.log('CREDITS metrics', JSON.stringify(await page.evaluate(() => { const s = document.getElementById('screen-credits'); return { sh: s.scrollHeight, ch: s.clientHeight, sw: s.scrollWidth, cw: s.clientWidth }; })));
  await shot('css_live_credits.png');
  await page.click('#screen-credits .modal-actions [data-close="credits"]');
  await page.waitForTimeout(500);
}
if (await click('#btn-howto')) {
  await page.waitForTimeout(800);
  await shot('css_live_howto.png');
  await page.click('#screen-howto .modal-actions [data-close="howto"]');
  await page.waitForTimeout(500);
}
if (await click('#btn-start')) {
  await page.waitForTimeout(1300);
  await shot('css_live_story.png');
  await page.click('#btn-story-next'); await page.waitForTimeout(500);
  await page.click('#btn-story-next'); await page.waitForTimeout(500);
  await shot('css_live_story_last.png');
  await click('#btn-story-skip');
  await page.waitForTimeout(1300);
  console.log('STATE select', JSON.stringify(await state()));
  await shot('css_live_select.png');
  await click('#btn-deploy');
  await page.waitForTimeout(1200);
  await shot('css_live_brief.png');
  await click('#btn-mission-go');
  await page.waitForTimeout(4200);
  console.log('STATE game', JSON.stringify(await state()));
  await shot('css_live_game.png');
  // pause modal via Esc / P key
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
  await shot('css_live_pause.png');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  // simulate some hits so HUD updates (just attack a bit)
  for (let i = 0; i < 6; i++) { await page.keyboard.press('j'); await page.waitForTimeout(120); }
  await page.keyboard.press('k'); await page.waitForTimeout(1800);
  console.log('STATE game2', JSON.stringify(await state()));
  await shot('css_live_game2.png');
}
console.log('ERRORS', JSON.stringify(errors.slice(0, 8), null, 1));
await browser.close();
