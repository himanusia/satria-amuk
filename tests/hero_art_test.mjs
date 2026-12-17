// Visual verification harness for src/art_heroes.js
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const URL = process.env.HERO_ART_URL || 'http://localhost:5198/tests/hero_art_preview.html';
const OUT = path.join(process.cwd(), 'tests/out');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Use an existing dev server on :5198, or start a private one for this test.
let ownServer = null;
async function serverUp() { try { const r = await fetch(URL); return r.ok; } catch { return false; } }
if (!(await serverUp())) {
  ownServer = spawn('npx', ['vite', '--port', '5198', '--strictPort', '--bypass-lock'], { cwd: process.cwd(), stdio: 'ignore' });
  let up = false;
  for (let i = 0; i < 48; i++) { await sleep(250); if (await serverUp()) { up = true; break; } }
  if (!up) { ownServer.kill('SIGTERM'); throw new Error('Could not start Vite on port 5198'); }
}

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1800, height: 1200 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__ready === true);

// quick export sanity check (functions + PNG dimensions + transparency)
const api = await page.evaluate(async () => {
  const a = window.art;
  const load = (src) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
  const info = {};
  for (const id of ['lodaya', 'kenari', 'baruna']) {
    const ps = a.heroPortraitDataURL(id), fs = a.heroFullDataURL(id);
    const pi = await load(ps), fi = await load(fs);
    const fc = document.createElement('canvas'); fc.width = fi.width; fc.height = fi.height;
    const fx = fc.getContext('2d'); fx.drawImage(fi, 0, 0);
    const corner = Array.from(fx.getImageData(2, 2, 1, 1).data);
    info[id] = { portrait: [pi.width, pi.height, ps.startsWith('data:image/png;base64,')], full: [fi.width, fi.height, fs.startsWith('data:image/png;base64,')], fullCornerAlpha: corner[3], lengths: [ps.length, fs.length] };
  }
  return {
    keys: Object.keys(a).sort(),
    colors: a.HERO_COLORS,
    info,
    hasAllFns: ['drawHero', 'heroPortraitDataURL', 'heroFullDataURL'].every((k) => typeof a[k] === 'function'),
  };
});
console.log('API:', JSON.stringify(api));
if (!api.hasAllFns) errors.push('missing exports');
for (const id of ['lodaya', 'kenari', 'baruna']) {
  const it = api.info[id];
  if (it.portrait[0] !== 256 || it.portrait[1] !== 256 || !it.portrait[2]) errors.push('bad portrait for ' + id);
  if (it.full[0] !== 420 || it.full[1] !== 520 || !it.full[2]) errors.push('bad full art for ' + id);
  if (it.fullCornerAlpha !== 0) errors.push('full art not transparent for ' + id);
}

// robustness: state preservation, no-throw across all states, idle bounds
const smoke = await page.evaluate(() => {
  const a = window.art;
  const failures = [];
  // 1) state leak test
  const c = document.createElement('canvas'); c.width = 360; c.height = 360;
  const ctx = c.getContext('2d');
  const snap = () => ({
    alpha: ctx.globalAlpha, lw: ctx.lineWidth, cap: ctx.lineCap, join: ctx.lineJoin,
    stroke: ctx.strokeStyle, fill: ctx.fillStyle, gco: ctx.globalCompositeOperation,
    tr: Array.from(ctx.getTransform().toJSON ? Object.values(ctx.getTransform().toJSON()) : [ctx.getTransform().a, ctx.getTransform().b, ctx.getTransform().c, ctx.getTransform().d, ctx.getTransform().e, ctx.getTransform().f]),
  });
  ctx.globalAlpha = 0.73; ctx.lineWidth = 5.25; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  ctx.strokeStyle = '#123456'; ctx.fillStyle = '#abcdef'; ctx.globalCompositeOperation = 'source-over';
  ctx.setTransform(1.1, 0.02, -0.02, 1.1, 40, 60);
  const before = JSON.stringify(snap());
  for (const id of ['lodaya', 'kenari', 'baruna']) {
    ctx.save(); ctx.translate(120, 320);
    a.drawHero(ctx, id, { state: 'attack', attackKind: 'heavy', attackT: 0.5 }, { time: 0.3, flash: 0.4, scale: 0.9, shadow: true, aura: true, alpha: 0.9 });
    ctx.restore();
  }
  const after = JSON.stringify(snap());
  const stateLeak = before !== after;

  // 2) exhaustive render smoke test
  const c2 = document.createElement('canvas'); c2.width = 220; c2.height = 240;
  const x2 = c2.getContext('2d', { willReadFrequently: true });
  const states = ['idle', 'run', 'attack', 'dash', 'ult', 'hit', 'down', 'victory', 'spawn'];
  const variants = [];
  for (const state of states) {
    variants.push({ state, time: 0.37, moveT: 0.11, t: 0.62, attackT: 0.48 });
  }
  for (const kind of ['light', 'heavy', 'switch']) {
    const maxStep = kind === 'light' ? 4 : 1;
    for (let step = 0; step < maxStep; step++) for (const at of [0, 0.15, 0.3, 0.44, 0.64, 0.8, 1]) {
      variants.push({ state: 'attack', attackKind: kind, attackStep: step, attackT: at, time: 0.33 });
    }
  }
  let draws = 0;
  for (const id of ['lodaya', 'kenari', 'baruna']) {
    for (const anim of variants) {
      for (const extra of [{}, { back: true }, { flash: 0.6 }, { aura: 0.8 }, { alpha: 0.5 }]) {
        try {
          x2.clearRect(0, 0, 220, 240);
          x2.save(); x2.translate(105, 212); x2.scale(1.1, 1.1);
          a.drawHero(x2, id, anim, { time: 0.42, shadow: true, ...extra });
          x2.restore();
          draws++;
        } catch (e) { failures.push(id + ' ' + JSON.stringify(anim) + ' ' + JSON.stringify(extra) + ': ' + e.message); }
      }
    }
  }
  // no-argument call must not throw
  try { x2.clearRect(0, 0, 220, 240); a.drawHero(x2, 'baruna'); draws++; } catch (e) { failures.push('no-arg: ' + e.message); }

  // 3) idle bounds (local units)
  const bounds = {};
  const c3 = document.createElement('canvas'); c3.width = 500; c3.height = 500;
  const x3 = c3.getContext('2d', { willReadFrequently: true });
  for (const id of ['lodaya', 'kenari', 'baruna']) {
    x3.clearRect(0, 0, 500, 500);
    x3.save(); x3.translate(250, 470);
    a.drawHero(x3, id, { state: 'idle', time: 0.45 }, { time: 0.45 });
    x3.restore();
    const d = x3.getImageData(0, 0, 500, 500).data;
    let minX = 999, maxX = -999, minY = 999, maxY = -999;
    for (let y = 0; y < 500; y++) for (let x = 0; x < 500; x++) {
      if (d[(y * 500 + x) * 4 + 3] > 24) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
    bounds[id] = { x0: minX - 250, x1: maxX - 250, top: minY - 470, bottom: maxY - 470, height: 470 - minY };
  }
  return { stateLeak, draws, failures: failures.slice(0, 5), failCount: failures.length, bounds };
});
console.log('SMOKE:', JSON.stringify(smoke));
if (smoke.stateLeak) errors.push('drawHero leaked canvas state');
if (smoke.failCount) errors.push('drawHero failures: ' + smoke.failCount + ' -> ' + smoke.failures[0]);

async function makeSheet(name, width, height, drawFn, arg) {
  await page.evaluate(async ({ width, height, drawSrc, arg }) => {
    const root = document.getElementById('root');
    root.innerHTML = '';
    const canvas = document.createElement('canvas');
    canvas.id = 'sheet';
    canvas.width = width; canvas.height = height;
    canvas.style.width = width + 'px'; canvas.style.height = height + 'px';
    root.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    // eslint-disable-next-line no-new-func
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    const fn = new AsyncFunction('ctx', 'art', 'arg', drawSrc);
    await fn(ctx, window.art, arg);
  }, { width, height, drawSrc: drawFn, arg });
  const el = await page.locator('#sheet');
  const file = path.join(OUT, `hero_art_${name}.png`);
  await el.screenshot({ path: file });
  console.log('saved', file);
}

const sharedBg = `
  const g = ctx.createLinearGradient(0,0,0,arg.h);
  g.addColorStop(0, '#221a22'); g.addColorStop(0.72, '#19131a'); g.addColorStop(1, '#0f0b11');
  ctx.fillStyle = g; ctx.fillRect(0,0,arg.w,arg.h);
  // subtle floor line texture
  const floor = ctx.createLinearGradient(0, arg.floorY - 10, 0, arg.h);
  floor.addColorStop(0, 'rgba(255,255,255,0.0)'); floor.addColorStop(0.2, 'rgba(255,255,255,0.045)'); floor.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = floor; ctx.fillRect(0, arg.floorY - 10, arg.w, arg.h - arg.floorY + 10);
`;

// 1) Hero lineup (idle, 3.5x)
await makeSheet('lineup', 1440, 560, `
  ${sharedBg}
  ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(0, 508, arg.w, 2);
  const ids = ['lodaya','kenari','baruna'];
  const names = ['LODAYA — Macan Putih Pasundan', 'KENARI — Dewi Panah Surya', 'BARUNA — Penguasa Samudra'];
  ids.forEach((id, i) => {
    const x = 240 + i * 480, y = 488;
    ctx.save(); ctx.translate(x, y);
    art.drawHero(ctx, id, { state: 'idle', time: 0.45 + i * 0.2 }, { time: 0.45 + i * 0.2, scale: 3.4, shadow: true, aura: false });
    ctx.restore();
    ctx.fillStyle = 'rgba(255,240,220,0.75)'; ctx.font = '600 15px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(names[i], x, 540);
  });
`, { w: 1440, h: 560, floorY: 500 });

// 2) Big zoom close-up of each hero in idle
await makeSheet('zoom', 1800, 760, `
  ${sharedBg}
  const ids = ['lodaya','kenari','baruna'];
  ids.forEach((id, i) => {
    const x = 310 + i * 590, y = 660;
    ctx.save(); ctx.translate(x, y);
    art.drawHero(ctx, id, { state: 'idle', time: 0.45 }, { time: 0.45, scale: 4.7, shadow: true });
    ctx.restore();
  });
`, { w: 1800, h: 760, floorY: 700 });

// helper to build pose grids
function poseGrid(heroId) {
  return `
    ${sharedBg}
    const cells = arg.cells;
    const cols = 4, rows = Math.ceil(cells.length / cols);
    const cw = arg.w / cols, ch = arg.h / rows;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let r = 1; r < rows; r++) ctx.fillRect(24, r * ch, arg.w - 48, 1);
    cells.forEach((cell, i) => {
      const rowH = arg.h / rows;
      const cx = (i % cols + 0.5) * cw;
      const cy = (Math.floor(i / cols) + 1) * rowH - 42;
      ctx.save();
      ctx.translate(cx, cy);
      art.drawHero(ctx, '${heroId}', cell.anim, { time: cell.time ?? 0.5, scale: cell.scale ?? 2.42, shadow: true, back: !!cell.back, aura: cell.aura ?? false, flash: cell.flash ?? 0 });
      ctx.restore();
      ctx.fillStyle = 'rgba(255,240,220,0.8)'; ctx.font = '600 15px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(cell.label, cx, (Math.floor(i / cols) + 1) * rowH - 14);
    });
  `;
}

const cellsLodaya = [
  { label: 'idle', anim: { state: 'idle', time: 0.4 }, time: 0.4 },
  { label: 'run', anim: { state: 'run', moveT: 0.08 }, time: 0.08 },
  { label: 'dash', anim: { state: 'dash', time: 0.2 }, time: 0.2 },
  { label: 'light 0 · claw slash', anim: { state: 'attack', attackKind: 'light', attackStep: 0, attackT: 0.5 } },
  { label: 'light 1 · left claw', anim: { state: 'attack', attackKind: 'light', attackStep: 1, attackT: 0.5 } },
  { label: 'light 2 · double palm', anim: { state: 'attack', attackKind: 'light', attackStep: 2, attackT: 0.5 } },
  { label: 'light 3 · spin flurry', anim: { state: 'attack', attackKind: 'light', attackStep: 3, attackT: 0.47 } },
  { label: 'heavy · claw charge', anim: { state: 'attack', attackKind: 'heavy', attackT: 0.5 } },
  { label: 'ult', anim: { state: 'ult', time: 0.5 }, time: 0.5 },
  { label: 'back', anim: { state: 'idle', time: 0.4 }, time: 0.4, back: true },
  { label: 'hit', anim: { state: 'hit', time: 0.2 }, time: 0.2 },
  { label: 'victory', anim: { state: 'victory', time: 0.4 }, time: 0.4 },
];
const cellsKenari = [
  { label: 'idle', anim: { state: 'idle', time: 0.4 }, time: 0.4 },
  { label: 'run', anim: { state: 'run', moveT: 0.06 }, time: 0.06 },
  { label: 'dash', anim: { state: 'dash', time: 0.2 }, time: 0.2 },
  { label: 'light 0 · kris slash', anim: { state: 'attack', attackKind: 'light', attackStep: 0, attackT: 0.5 } },
  { label: 'light 1 · bow-bash & kick', anim: { state: 'attack', attackKind: 'light', attackStep: 1, attackT: 0.5 } },
  { label: 'light 2 · bow shot', anim: { state: 'attack', attackKind: 'light', attackStep: 2, attackT: 0.47 } },
  { label: 'light 3 · sun arrow', anim: { state: 'attack', attackKind: 'light', attackStep: 3, attackT: 0.46 } },
  { label: 'heavy · fan volley', anim: { state: 'attack', attackKind: 'heavy', attackT: 0.5 } },
  { label: 'ult · arrow to sky', anim: { state: 'ult', time: 0.5 }, time: 0.5 },
  { label: 'back', anim: { state: 'idle', time: 0.4 }, time: 0.4, back: true },
  { label: 'hit', anim: { state: 'hit', time: 0.2 }, time: 0.2 },
  { label: 'victory', anim: { state: 'victory', time: 0.4 }, time: 0.4 },
];
const cellsBaruna = [
  { label: 'idle', anim: { state: 'idle', time: 0.4 }, time: 0.4 },
  { label: 'run', anim: { state: 'run', moveT: 0.09 }, time: 0.09 },
  { label: 'dash', anim: { state: 'dash', time: 0.2 }, time: 0.2 },
  { label: 'light 0 · thrust', anim: { state: 'attack', attackKind: 'light', attackStep: 0, attackT: 0.5 } },
  { label: 'light 1 · wide sweep', anim: { state: 'attack', attackKind: 'light', attackStep: 1, attackT: 0.5 } },
  { label: 'light 2 · uppercut', anim: { state: 'attack', attackKind: 'light', attackStep: 2, attackT: 0.5 } },
  { label: 'light 3 · tidal whirl', anim: { state: 'attack', attackKind: 'light', attackStep: 3, attackT: 0.47 } },
  { label: 'heavy · trident slam', anim: { state: 'attack', attackKind: 'heavy', attackT: 0.5 } },
  { label: 'ult', anim: { state: 'ult', time: 0.5 }, time: 0.5 },
  { label: 'back', anim: { state: 'idle', time: 0.4 }, time: 0.4, back: true },
  { label: 'down', anim: { state: 'down', time: 0.4 }, time: 0.4 },
  { label: 'victory', anim: { state: 'victory', time: 0.4 }, time: 0.4 },
];

for (const [id, cells] of [['lodaya', cellsLodaya], ['kenari', cellsKenari], ['baruna', cellsBaruna]]) {
  await makeSheet('poses_' + id, 1980, 1230, poseGrid(id), { w: 1980, h: 1230, cells, floorY: 1190 });
}

// 2b) Attack close-ups (light 0 & light 1) for each hero
await makeSheet('attacks', 1620, 1080, `
  const g = ctx.createLinearGradient(0,0,0,1080); g.addColorStop(0,'#211a22'); g.addColorStop(1,'#100c12'); ctx.fillStyle = g; ctx.fillRect(0,0,1620,1080);
  const ids = ['lodaya','kenari','baruna'];
  ids.forEach((id, c) => {
    for (let r = 0; r < 2; r++) {
      const cx = 270 + c * 540, cy = 470 + r * 520;
      ctx.save(); ctx.translate(cx, cy);
      art.drawHero(ctx, id, { state: 'attack', attackKind: 'light', attackStep: r, attackT: 0.47 }, { time: 0.5, scale: 2.95, shadow: true });
      ctx.restore();
      ctx.fillStyle = 'rgba(255,240,220,0.78)'; ctx.font = '600 15px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(ids[c] + ' · light ' + r, cx, 506 + r * 520);
    }
  });
`, {});

// 2c) Ouch faces close-up (hit / down)
await makeSheet('ouches', 1500, 560, `
  ctx.fillStyle = '#171219'; ctx.fillRect(0, 0, 1500, 560);
  const items = [['lodaya','hit'],['kenari','hit'],['baruna','hit']];
  items.forEach(([id, st], i) => {
    ctx.save();
    ctx.beginPath(); ctx.roundRect(30 + i * 490, 10, 460, 540, 18); ctx.clip();
    ctx.fillStyle = ['#3c1217','#113a36','#102a52'][i]; ctx.fillRect(30 + i * 490, 10, 460, 540);
    ctx.translate(236 + i * 490, 900);
    art.drawHero(ctx, id, { state: st, time: 0.2 }, { time: 0.2, scale: 7.4 });
    ctx.restore();
  });
`, {});

// 3) Portraits + 64px readability row
const portraits = await page.evaluate(() => ({
  lodaya: window.art.heroPortraitDataURL('lodaya'),
  kenari: window.art.heroPortraitDataURL('kenari'),
  baruna: window.art.heroPortraitDataURL('baruna'),
}));
await makeSheet('portraits', 1100, 460, `
  ctx.fillStyle = '#141017'; ctx.fillRect(0, 0, 1100, 460);
  const ids = ['lodaya','kenari','baruna'];
  const imgs = await Promise.all(ids.map(id => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.src = arg.portraits[id]; })));
  imgs.forEach((im, i) => {
    ctx.drawImage(im, 40 + i * 340, 30, 300, 300);
    // label chip + small 64px previews
    ctx.drawImage(im, 70 + i * 340, 356, 64, 64);
    ctx.drawImage(im, 150 + i * 340, 356, 64, 64);
    ctx.drawImage(im, 230 + i * 340, 356, 64, 64);
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = '600 16px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(ids[i].toUpperCase(), 190 + i * 340, 444);
  });
`, { portraits });
console.log('portrait data URLs captured');

// 4) Full body data URLs on dark cards
const fulls = await page.evaluate(() => ({
  lodaya: window.art.heroFullDataURL('lodaya'),
  kenari: window.art.heroFullDataURL('kenari'),
  baruna: window.art.heroFullDataURL('baruna'),
}));
fs.writeFileSync(path.join(OUT, 'hero_art_meta.json'), JSON.stringify({
  lengths: {
    portraits: Object.fromEntries(Object.entries(portraits).map(([k, v]) => [k, v.length])),
    fulls: Object.fromEntries(Object.entries(fulls).map(([k, v]) => [k, v.length])),
  },
}, null, 2));
await makeSheet('full', 1380, 620, `
  const g = ctx.createLinearGradient(0, 0, 1380, 620); g.addColorStop(0, '#1b1620'); g.addColorStop(1, '#0f0c12');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1380, 620);
  const ids = ['lodaya','kenari','baruna'];
  const imgs = await Promise.all(ids.map(id => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.src = arg.fulls[id]; })));
  imgs.forEach((im, i) => {
    const x = 30 + i * 450, y = 40, w = 420, h = 520;
    const cols = [['#5a1418', '#26101a'], ['#3e2f10', '#111f1e'], ['#0d2b52', '#0a1326']][i];
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10;
    const cg = ctx.createLinearGradient(x, y, x, y + h); cg.addColorStop(0, cols[0]); cg.addColorStop(1, cols[1]);
    ctx.fillStyle = cg; ctx.beginPath(); ctx.roundRect(x, y, w, h, 22); ctx.fill();
    ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 22); ctx.clip(); ctx.drawImage(im, x, y, w, h); ctx.restore();
    ctx.strokeStyle = 'rgba(255,220,160,0.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x + 1, y + 1, w - 2, h - 2, 21); ctx.stroke();
    ctx.fillStyle = 'rgba(255,245,230,0.85)'; ctx.font = '700 20px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(ids[i].toUpperCase(), x + w / 2, y + h + 36);
  });
`, { fulls });
console.log('full data URLs captured');

// 4b) Face / bust close-ups at 3x (no clip) for detail checks
await makeSheet('faces', 1500, 560, `
  ctx.fillStyle = '#171219'; ctx.fillRect(0, 0, 1500, 560);
  const ids = ['lodaya','kenari','baruna'];
  ids.forEach((id, i) => {
    ctx.save();
    ctx.beginPath(); ctx.roundRect(30 + i * 490, 10, 460, 540, 18); ctx.clip();
    ctx.fillStyle = ['#3c1217','#113a36','#102a52'][i]; ctx.fillRect(30 + i * 490, 10, 460, 540);
    ctx.translate(232 + i * 490, 925);
    art.drawHero(ctx, id, { state: 'idle', time: 0.45 }, { time: 0.45, scale: 7.4 });
    ctx.restore();
  });
`, {});

// 5) Hit flash + spawn + switch + down quick strip
await makeSheet('extras', 1500, 420, `
  ctx.fillStyle = '#151118'; ctx.fillRect(0, 0, 1500, 420);
  const items = [
    { id: 'lodaya', anim: { state: 'hit', time: 0.15 }, opts: { flash: 0.85 }, label: 'hit + flash' },
    { id: 'lodaya', anim: { state: 'spawn', t: 0.45 }, opts: {}, label: 'spawn' },
    { id: 'kenari', anim: { state: 'attack', attackKind: 'switch', attackT: 0.5 }, opts: {}, label: 'switch (spin)' },
    { id: 'kenari', anim: { state: 'down', time: 0.4 }, opts: {}, label: 'down' },
    { id: 'baruna', anim: { state: 'attack', attackKind: 'heavy', attackT: 0.47 }, opts: {}, label: 'baruna heavy (t=.47)' },
  ];
  items.forEach((it, i) => {
    const x = 150 + i * 300, y = 368;
    ctx.save(); ctx.translate(x, y);
    art.drawHero(ctx, it.id, it.anim, { time: 0.4, scale: 2.05, shadow: true, ...it.opts });
    ctx.restore();
    ctx.fillStyle = 'rgba(255,240,220,0.8)'; ctx.font = '600 14px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(it.label, x, 402);
  });
`, {});

if (errors.length) {
  console.log('ERRORS:', errors);
} else {
  console.log('No console/page errors.');
}
await browser.close();
if (ownServer) ownServer.kill('SIGTERM');
if (errors.length) process.exitCode = 1;
