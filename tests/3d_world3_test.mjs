// STAGE 3 — MENARA ANGGARAN visual + perf verification.
// Requires Vite on port 5213: npx vite --port 5213 --strictPort --bypass-lock
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('tests/out');
fs.mkdirSync(OUT, { recursive: true });
const URL = process.env.STAGE3_URL || 'http://localhost:5213/tests/3d_world3_preview.html';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => {
  const err = r.failure()?.errorText || '';
  // Vite HMR dependency-optimize reloads abort in-flight module requests; ignore only those.
  if (!/ERR_ABORTED/.test(err)) errors.push('requestfailed: ' + r.url() + ' ' + err);
});

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.STAGE3 && window.STAGE3.ready === true, null, { timeout: 30000 });
const info = await page.evaluate(() => { window.STAGE3.pause(); return window.STAGE3.info(); });

const shots = [];
async function shot(view, time, file) {
  const r = await page.evaluate(({ view, time }) => window.STAGE3.renderAt(time, view), { view, time });
  await page.waitForTimeout(60);
  const p = path.join(OUT, file);
  await page.locator('#c').screenshot({ path: p });
  shots.push({ file, view, time, ...r, bytes: fs.statSync(p).size });
  return r;
}

await shot('gameplay', 3.4, '3d_world3_gameplay.png');
await shot('overview', 3.4, '3d_world3_overview.png');
await shot('boss', 3.4, '3d_world3_boss.png');
await shot('east', 3.4, '3d_world3_east.png');
await shot('hero', 3.4, '3d_world3_throne.png');

// Lightning schedule sampling (update only, no renders).
const flash = await page.evaluate(() => {
  let peak = 0, peakT = 0, prev = 0; const events = [];
  for (let t = 0; t <= 42; t += 0.02) {
    const o = window.STAGE3.sampleBolt(t);
    if (o > peak) { peak = o; peakT = t; }
    if (o > 0.5 && prev <= 0.5) events.push(+t.toFixed(2));
    prev = o;
  }
  // group double-pulse flicker into single strike events
  const strikes = [];
  for (const t of events) { if (!strikes.length || t - strikes[strikes.length - 1] > 0.7) strikes.push(t); }
  return { peak: +peak.toFixed(3), peakT: +peakT.toFixed(2), events, strikes };
});
await shot('gameplay', flash.peakT, '3d_world3_flash.png');

// Perf: update loop + final render stats.
const perf = await page.evaluate(() => {
  const upd = window.STAGE3.perfUpdate(1500);
  const upd2 = window.STAGE3.perfUpdate(1500);
  const rc = window.STAGE3.renderAt(3.4, 'boss');
  const st = window.STAGE3.stats();
  return { updateMsPerCall: +Math.min(upd, upd2).toFixed(4), render: rc, stats: st };
});
const disposeTest = await page.evaluate(() => window.STAGE3.testDispose());

await browser.close();

// ---- assertions ----
const fail = [];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
if (!same(info.apiKeys, ['background', 'dispose', 'fog', 'group', 'update'])) fail.push('API keys mismatch: ' + info.apiKeys.join(','));
if (!info.types.group || info.types.update !== 'function' || info.types.dispose !== 'function') fail.push('API types wrong');
if (!info.isSceneChild) fail.push('group not attached to scene');
if (!same(info.fog, { color: 0x241433, near: 2400, far: 4200 })) fail.push('fog mismatch');
if (info.background !== 0x120b18) fail.push('background mismatch');
if (info.exposure !== 1.15) fail.push('exposure mismatch');
if (info.boltCount !== 3) fail.push('expected 3 lightning bolts');
if (flash.peak < 0.9) fail.push('lightning flash too weak: ' + flash.peak);
if (flash.strikes.length < 5) fail.push('too few lightning strikes: ' + flash.strikes.length);
const gaps = flash.strikes.slice(1).map((t, i) => +(t - flash.strikes[i]).toFixed(2));
if (gaps.some((g) => g < 4.9 || g > 8.2)) fail.push('lightning gaps outside ~5-8s: ' + gaps.join(','));
if (!(perf.updateMsPerCall < 2.5)) fail.push('update too slow: ' + perf.updateMsPerCall);
if (perf.stats.calls > 120) fail.push('too many draw calls: ' + perf.stats.calls);
if (disposeTest.after !== 0 || disposeTest.afterKids !== 0) fail.push('dispose did not clean scene/group');
if (errors.length) fail.push('console/page errors: ' + errors.join(' | '));

console.log('API:', JSON.stringify(info));
console.log('SHOTS:', JSON.stringify(shots));
console.log('FLASH:', JSON.stringify({ peak: flash.peak, peakT: flash.peakT, strikes: flash.strikes.length, starts: flash.strikes, gaps }));
console.log('PERF:', JSON.stringify(perf));
console.log('DISPOSE:', JSON.stringify(disposeTest));
if (fail.length) {
  console.error('FAIL:\n- ' + fail.join('\n- '));
  process.exit(1);
}
console.log('ALL CHECKS PASSED — NO CONSOLE/PAGE ERRORS');
