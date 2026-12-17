// Quick mobile boot smoke check: verifies touch heuristics, quality, touch controls & settings modules load.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch } from './browser.mjs';

mkdirSync(fileURLToPath(new URL('./out/', import.meta.url)), { recursive: true });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const PORT = 5189;
const proc = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: fileURLToPath(new URL('..', import.meta.url)), env: { ...process.env, E2E: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('vite timeout')), 25000);
  const on = (d) => { if (String(d).includes('Local:') || String(d).includes('ready in')) { clearTimeout(t); resolve(); } };
  proc.stdout.on('data', on); proc.stderr.on('data', on);
});
const b = await launch();
try {
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' });
  const p = await ctx.newPage();
  const errors = [];
  p.on('console', m => { if (m.type() === 'error') { errors.push(m.text()); console.log('[err]', m.text().slice(0, 300)); } if (m.type() === 'warning') console.log('[warn]', m.text().slice(0, 200)); });
  p.on('pageerror', e => { errors.push(e.message); console.log('[pageerror]', e.message.slice(0, 400)); });
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: 'load' });
  await p.waitForFunction(() => !!window.__satria, null, { timeout: 25000 }).catch(e => console.log('no boot', e.message.slice(0, 80)));
  await sleep(2200);
  const info = await p.evaluate(() => { const s = window.__satria; if (!s) return { boot: false }; const bs = document.getElementById('boot-splash'); return { boot: true, isTouch: s.app.isTouch, bodyTouch: document.body.classList.contains('touch-mode'), quality: s.game.qualityMode, mobile: s.game.isMobileMode, touchObj: !!s.app.touch, settingsPanel: !!s.app.settingsPanel, title3: !!s.title3, bootSplash: !!bs && !bs.classList.contains('done') && getComputedStyle(bs).display !== 'none' }; });
  console.log(JSON.stringify(info, null, 2));
  await p.screenshot({ path: 'tests/out/mobile_boot_nocss.png' });
  console.log('errors', JSON.stringify(errors));
  await b.close();
  proc.kill('SIGTERM');
  process.exit(errors.length ? 1 : 0);
} catch (e) {
  await b.close(); proc.kill('SIGTERM'); console.error(e); process.exit(1);
}
