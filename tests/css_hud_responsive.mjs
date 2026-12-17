// Quick HUD responsive probe (1024x720, 820x760, 900x600) with mock state.
import { launch } from './browser.mjs';
import path from 'node:path';
const OUT = path.resolve('tests/out');
const svg = (s) => 'data:image/svg+xml;utf8,' + encodeURIComponent(s.replace(/\s+/g, ' ').trim());
const portrait = (c) => svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="${c}"/><circle cx="60" cy="46" r="23" fill="#f5ead8" stroke="#120c0a" stroke-width="5"/><path d="M20 122 Q24 82 60 80 Q96 82 100 122 Z" fill="#1b110e"/></svg>`);

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 720 } });
await page.route('**/@vite/client', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
await page.route('**/src/main.js', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
await page.goto('http://localhost:5195/', { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.evaluate((p) => {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  document.getElementById('game-layer').classList.remove('hidden');
  document.getElementById('hud').classList.remove('hidden');
  const $ = (s) => document.querySelector(s);
  $('#hud-portrait').src = p.lodaya;
  $('#hp-fill').style.width = '68%'; $('#hp-ghost').style.width = '80%'; $('#hp-text').textContent = '420 / 620';
  $('#musou-fill').style.width = '100%'; $('#musou-bar').classList.add('full');
  $('#buff-chips').innerHTML = '<span class="buff-chip">SEMANGAT +15%</span>';
  $('#hud-timer').textContent = '02:37'; $('#hud-score').textContent = '048120'; $('#hud-coins').textContent = '12.480';
  $('#hud-stage-label').textContent = 'MISI 01 · PASAR REBUTAN'; $('#hud-objective-text').textContent = 'Gebrak Tikus Berdasi';
  $('#hud-objective-count').textContent = '42/120'; $('#objective-fill').style.width = '35%';
  $('#combo-box').classList.add('hot'); $('#combo-num').textContent = '47'; $('#combo-rank').textContent = 'A';
  $('#combo-decay-fill').style.width = '62%'; $('#combo-callout').textContent = 'GENGS!!'; $('#combo-callout').classList.add('show');
  $('#cd-heavy').style.height = '60%'; $('.skill[data-skill="heavy"]').classList.add('cooling');
  $('#skill-ult').classList.add('ready');
  $('#team-cards').innerHTML = [['lodaya', '#e23b2e', 'LODAYA', 'active', 'AKTIF', 68, 1], ['kenari', '#f0b429', 'KENARI', 'ready', 'SIAP', 100, 2], ['baruna', '#27b6d9', 'BARUNA', 'down', 'TUMBANG', 0, 3]]
    .map(([id, c, n, cls, st, hp, k]) => `<div class="team-card ${cls}" data-hero="${id}" style="--hero-color:${c}"><span class="tc-key">${k}</span><img class="tc-portrait" src="${p[id]}"><div class="tc-info"><b>${n}</b><div class="tc-hp"><div class="tc-hp-fill" style="width:${hp}%"></div></div></div><span class="tc-state">${st}</span></div>`).join('');
}, { lodaya: portrait('#e23b2e'), kenari: portrait('#f0b429'), baruna: portrait('#27b6d9') });
await page.addStyleTag({ content: '*,*::before,*::after{animation-play-state:paused!important}' });
for (const [w, h] of [[1024, 720], [820, 760], [900, 700]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(300);
  // report overlaps among HUD blocks
  const boxes = await page.evaluate(() => {
    const sels = ['.hud-topleft', '.hud-topcenter', '.hud-topright', '.combo-box', '.hud-bottomleft', '.hud-bottomright', '.control-hint'];
    const out = {};
    for (const s of sels) {
      const el = document.querySelector(s);
      if (!el) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || el.offsetParent === null) continue;
      const r = el.getBoundingClientRect();
      out[s] = [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)];
    }
    return out;
  });
  console.log(w + 'x' + h, JSON.stringify(boxes));
  await page.screenshot({ path: path.join(OUT, `css_hud_${w}.png`) });
}
await browser.close();
