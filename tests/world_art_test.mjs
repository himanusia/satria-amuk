// WORLD-ART visual + perf verification. Requires Vite on port 5196 (npx vite --port 5196 --strictPort).
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('tests/out');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'http://localhost:5196/tests/world_art_preview.html';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.WA && typeof window.WA.drawWorld === 'function', null, { timeout: 30000 });

// Rough performance measurements first (fresh 1440x900 canvas, best of 3 passes of 60 frames).
const perf = await page.evaluate(() => {
  const out = {};
  for (const stage of [1, 2, 3]) {
    let sub = 1e9, flu = 1e9;
    for (let rep = 0; rep < 3; rep++) {
      sub = Math.min(sub, window.WA.perf(stage, 60, false));
      flu = Math.min(flu, window.WA.perf(stage, 60, true));
    }
    out['stage' + stage + '_submit_ms'] = +sub.toFixed(2);
    out['stage' + stage + '_flushed_ms'] = +flu.toFixed(2);
  }
  let ts = 1e9, tf = 1e9;
  for (let rep = 0; rep < 3; rep++) {
    ts = Math.min(ts, window.WA.perfTitle(60, false));
    tf = Math.min(tf, window.WA.perfTitle(60, true));
  }
  out.title_submit_ms = +ts.toFixed(2);
  out.title_flushed_ms = +tf.toFixed(2);
  out.props = { 1: window.WA.STAGE_PROPS[1].length, 2: window.WA.STAGE_PROPS[2].length, 3: window.WA.STAGE_PROPS[3].length };
  return out;
});

const overviewZoom = Math.min(1440 / 2800, 900 / 2040);
const propCams = { 1: { x: 800, y: 470 }, 2: { x: 1100, y: 430 }, 3: { x: 1100, y: 420 } };

for (const stage of [1, 2, 3]) {
  // Gameplay framing: camera centered on (1100,700), zoom 1, 20 fake character silhouettes + ambient overlay.
  await page.evaluate(({ stage }) => {
    window.WA.drawWorld({ stage, W: 1440, H: 900, cam: { x: 1100, y: 700 }, zoom: 1, time: 3.4, sil: true, ambient: true });
  }, { stage });
  await page.locator('#c').screenshot({ path: path.join(OUT, `world_art_stage${stage}.png`) });

  // Full arena overview including set pieces / border decor.
  await page.evaluate(({ stage, zoom }) => {
    window.WA.drawWorld({ stage, W: 1440, H: 900, cam: { x: 1100, y: 680 }, zoom, time: 3.4, sil: false, ambient: true });
  }, { stage, zoom: overviewZoom });
  await page.locator('#c').screenshot({ path: path.join(OUT, `world_art_overview_stage${stage}.png`) });

  // Border / set-piece close-up (props readability & crispness).
  await page.evaluate(({ stage, cam }) => {
    window.WA.drawWorld({ stage, W: 1440, H: 900, cam, zoom: 1, time: 3.4, sil: false, ambient: true });
  }, { stage, cam: propCams[stage] });
  await page.locator('#c').screenshot({ path: path.join(OUT, `world_art_props_stage${stage}.png`) });
}

// Lightning flash frames (stage2 flash peak t≈6.225s, stage3 peak t≈8.325s).
await page.evaluate(() => window.WA.drawWorld({ stage: 2, W: 1440, H: 900, cam: { x: 1100, y: 700 }, zoom: 1, time: 6.225, sil: true, ambient: true }));
await page.locator('#c').screenshot({ path: path.join(OUT, 'world_art_stage2_flash.png') });
await page.evaluate(() => window.WA.drawWorld({ stage: 3, W: 1440, H: 900, cam: { x: 1100, y: 700 }, zoom: 1, time: 8.325, sil: true, ambient: true }));
await page.locator('#c').screenshot({ path: path.join(OUT, 'world_art_stage3_flash.png') });

// Title backdrop at 1440x900 and 1920x1080.
await page.setViewportSize({ width: 1440, height: 900 });
await page.evaluate(() => window.WA.drawTitle(1440, 900, 2.6));
await page.locator('#c').screenshot({ path: path.join(OUT, 'world_art_title_1440.png') });
await page.evaluate(() => window.WA.drawTitle(1440, 900, 6.425));
await page.locator('#c').screenshot({ path: path.join(OUT, 'world_art_title_flash.png') });

await page.setViewportSize({ width: 1920, height: 1080 });
await page.evaluate(() => window.WA.drawTitle(1920, 1080, 2.6));
await page.locator('#c').screenshot({ path: path.join(OUT, 'world_art_title_1920.png') });

// API shape guard.
const api = await page.evaluate(() => ({
  floor: typeof window.WA.drawFloor,
  props: typeof window.WA.drawProp,
  ambient: typeof window.WA.drawAmbient,
  title: typeof window.WA.drawTitleBackdrop,
  stageKeys: Object.keys(window.WA.STAGE_PROPS),
}));

await browser.close();

console.log('API:', JSON.stringify(api));
console.log('PERF (ms/frame, best of 3 x 60 frames, 1440x900, gameplay framing + 20 silhouettes + ambient):');
for (const stage of [1, 2, 3]) {
  console.log(`  stage${stage}: submit=${perf['stage' + stage + '_submit_ms']} ms, flushed=${perf['stage' + stage + '_flushed_ms']} ms`);
}
console.log(`  title: submit=${perf.title_submit_ms} ms, flushed=${perf.title_flushed_ms} ms`);
console.log('PROPS:', JSON.stringify(perf.props));
console.log('SCREENSHOTS:', fs.readdirSync(OUT).filter((f) => f.startsWith('world_art_')).sort().join(', '));
if (errors.length) {
  console.error('CONSOLE/PAGE ERRORS:\n' + errors.join('\n'));
  process.exit(1);
}
console.log('NO CONSOLE ERRORS');
