// Enemy art verification: screenshots every sheet, checks API/state hygiene and horde performance.
// Run: node tests/enemy_art_test.mjs
import { launch } from './browser.mjs';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'out');
const PORT = 5197;
const BASE = `http://localhost:${PORT}/tests/enemy_art_preview.html`;
fs.mkdirSync(OUT, { recursive: true });

async function up() {
  try {
    const r = await fetch(BASE, { signal: AbortSignal.timeout(1500) });
    return r.ok;
  } catch { return false; }
}

let server = null;
async function ensureServer() {
  if (await up()) return;
  console.log('· starting Vite dev server on port', PORT);
  server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--bypass-lock'], {
    cwd: ROOT, stdio: 'ignore', detached: false,
  });
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 250));
    if (await up()) return;
  }
  throw new Error('Vite dev server did not start on port ' + PORT);
}

const results = { shots: [], checks: [], errors: [] };
function check(name, ok, detail) {
  results.checks.push({ name, ok: !!ok, detail });
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) results.errors.push(name + (detail ? ': ' + detail : ''));
}

await ensureServer();
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1900, height: 1700 }, deviceScaleFactor: 1 });
const runtimeErrors = [];
page.on('pageerror', (e) => runtimeErrors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') runtimeErrors.push('console: ' + m.text()); });

async function open(view) {
  await page.goto(`${BASE}?view=${view}`, { waitUntil: 'load' });
  await page.waitForFunction('window.__ready === true', { timeout: 25000 });
  const errs = await page.evaluate(() => window.__errors || []);
  return errs;
}

async function shot(view, file) {
  const errs = await open(view);
  await page.locator('#stage').screenshot({ path: path.join(OUT, file) });
  const combined = [...errs, ...runtimeErrors.splice(0)];
  check(`view "${view}" has no errors`, combined.length === 0, combined.join(' | ') || 'clean');
  results.shots.push(file);
}

try {
  console.log('\n[1] Screenshot sheets');
  await shot('grunts', 'enemy_art_grunts.png');
  await shot('preman_sheet', 'enemy_art_preman_sheet.png');
  await shot('taipan_sheet', 'enemy_art_taipan_sheet.png');
  await shot('koruptor_sheet', 'enemy_art_koruptor_sheet.png');
  await shot('raksasa_sheet', 'enemy_art_raksasa_sheet.png');
  await shot('bosses', 'enemy_art_bosses.png');
  await shot('portraits', 'enemy_art_portraits.png');
  await shot('grunt_variants', 'enemy_art_grunt_variants.png');

  console.log('\n[2] Horde performance (64 cached grunts, measured over 150 rAF frames)');
  {
    const errs = await open('horde');
    await page.waitForFunction('window.__hordeDone === true', { timeout: 30000 });
    const perf = await page.evaluate(() => window.__hordePerf);
    await page.locator('#stage').screenshot({ path: path.join(OUT, 'enemy_art_horde.png') });
    results.shots.push('enemy_art_horde.png');
    results.perf = perf;
    const combined = [...errs, ...runtimeErrors.splice(0)];
    check('horde view has no errors', combined.length === 0, combined.join(' | ') || 'clean');
    check('horde has 64 grunts', perf && perf.enemies === 64, JSON.stringify(perf));
    check('horde avg draw < 8 ms/frame (60fps budget)', perf && perf.avgMs < 8, `${perf.avgMs.toFixed(2)} ms/frame, ~${perf.fps.toFixed(0)} fps in software canvas`);
  }

  console.log('\n[3] API, heights, state hygiene, robustness');
  const api = await page.evaluate(async () => {
    const mod = await import('/src/art_enemies.js');
    const heights = {};
    for (const k of ['tikus', 'penjarah', 'perisai', 'preman', 'taipan', 'koruptor', 'raksasa']) heights[k] = mod.getEnemyHeight(k);
    const expected = { tikus: 64, penjarah: 70, perisai: 82, preman: 128, taipan: 138, koruptor: 160, raksasa: 300 };
    const heightsOk = Object.keys(expected).every((k) => heights[k] === expected[k]);

    // state hygiene: caller state + transform + nested save depth must survive every draw call
    const c = document.createElement('canvas'); c.width = 900; c.height = 900;
    const ctx = c.getContext('2d');
    const kinds = ['tikus', 'penjarah', 'perisai', 'preman', 'taipan', 'koruptor', 'raksasa'];
    const anims = ['idle', 'walk', 'windup', 'attack', 'hit', 'stagger', 'spawn', 'dead', 'cast', 'slam', 'roar', 'stunned', 'phase'];
    const attackKinds = ['swipe', 'slam', 'charge', 'cast', 'shoot', 'sweep', 'stab', 'roar', 'summon', 'teleport', 'rain', 'laser'];
    let drawError = null;
    let stateOk = true;
    let stateDetail = '';
    let framesDrawn = 0;
    try {
      for (const kind of kinds) {
        for (const anim of anims) {
          for (const ak of attackKinds) {
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, 900, 900);
            ctx.translate(450, 860);
            ctx.scale(1.7, 1.7);
            const before = {
              lw: ctx.lineWidth, ss: ctx.strokeStyle, fs: ctx.fillStyle, ga: ctx.globalAlpha,
              lj: ctx.lineJoin, lc: ctx.lineCap, gco: ctx.globalCompositeOperation, font: ctx.font,
              dash: ctx.getLineDash().join(','), depth: 1,
            };
            ctx.lineWidth = 7.25; ctx.strokeStyle = '#123456'; ctx.fillStyle = '#abcdef'; ctx.globalAlpha = 0.61;
            ctx.lineJoin = 'miter'; ctx.lineCap = 'butt'; ctx.globalCompositeOperation = 'source-over'; ctx.font = '11px serif';
            before.lw = ctx.lineWidth; before.ss = ctx.strokeStyle; before.fs = ctx.fillStyle; before.ga = ctx.globalAlpha;
            before.lj = ctx.lineJoin; before.lc = ctx.lineCap; before.gco = ctx.globalCompositeOperation; before.font = ctx.font;
            mod.drawEnemy(ctx, {
              kind, variant: (framesDrawn % 3), anim, animT: (framesDrawn % 10) / 10,
              attackKind: ak, aura: 0.8, rage: framesDrawn % 2 === 0, phase: 1, hpRatio: 0.5,
            }, 0.37 + framesDrawn * 0.013);
            const afterT = ctx.getTransform();
            const after = {
              lw: ctx.lineWidth, ss: ctx.strokeStyle, fs: ctx.fillStyle, ga: ctx.globalAlpha,
              lj: ctx.lineJoin, lc: ctx.lineCap, gco: ctx.globalCompositeOperation, font: ctx.font,
              dash: ctx.getLineDash().join(','),
            };
            const near = (a, b) => Math.abs(a - b) < 1e-4;
            const tOk = near(afterT.a, 1.7) && near(afterT.d, 1.7) && near(afterT.b, 0) && near(afterT.c, 0) && near(afterT.e, 450) && near(afterT.f, 860);
            const sOk = Object.keys(after).every((k) => String(after[k]) === String(before[k]));
            if (!tOk || !sOk) { stateOk = false; stateDetail = `${kind}/${anim}/${ak}: ${JSON.stringify({ before, after, t: [afterT.a, afterT.d, afterT.e, afterT.f] })}`; break; }
            ctx.restore();
            framesDrawn++;
          }
          if (!stateOk) break;
        }
        if (!stateOk) break;
      }
    } catch (e) { drawError = String(e && e.stack || e); }

    // invalid / mojibake inputs must not throw
    try {
      mod.drawEnemy(ctx, null, 0);
      mod.drawEnemy(ctx, {}, 0);
      mod.drawEnemy(ctx, { kind: 'unknown' }, 0);
      mod.drawEnemy(ctx, { kind: 'koruptor', phase: 2, anim: 'attack', attackKind: 'rain', animT: 0.5 }, 0.4);
      mod.drawEnemyPortrait(ctx, 'tikus', 80, 80, 64, 0);
      mod.drawEnemyPortrait(ctx, 'raksasa', 80, 80, 64, 0);
    } catch (e) { drawError = drawError || ('robustness: ' + e.message); }

    // phase 2 alias: kind 'koruptor' + phase 2 should match raksasa (different pixels from phase 1)
    const sample = (opts) => {
      const cv = document.createElement('canvas'); cv.width = 700; cv.height = 700;
      const x = cv.getContext('2d'); x.translate(350, 660); x.scale(1.4, 1.4);
      mod.drawEnemy(x, opts, 0.5);
      const d = x.getImageData(0, 0, 700, 700).data;
      let sum = 0, ink = 0;
      for (let i = 3; i < d.length; i += 4) { if (d[i] > 40) { ink++; sum += d[i - 3] + d[i - 2] + d[i - 1]; } }
      return { ink, sum };
    };
    const k1 = sample({ kind: 'koruptor', phase: 1, anim: 'idle' });
    const k2 = sample({ kind: 'koruptor', phase: 2, anim: 'idle' });
    const rk = sample({ kind: 'raksasa', anim: 'idle' });
    const phase2Ok = k2.ink > 3000 && Math.abs(k2.ink - rk.ink) / rk.ink < 0.35 && k1.ink > 1500;

    const exportsOk = typeof mod.drawEnemy === 'function' && typeof mod.getEnemyHeight === 'function' && typeof mod.drawEnemyPortrait === 'function';
    return { exportsOk, heights, heightsOk, stateOk, stateDetail, drawError, framesDrawn, phase2Ok, k1: k1.ink, k2: k2.ink, rk: rk.ink };
  });
  check('exports present (drawEnemy, getEnemyHeight, drawEnemyPortrait)', api.exportsOk);
  check('getEnemyHeight matches spec', api.heightsOk, JSON.stringify(api.heights));
  check('no exceptions across all kinds × anims × attackKinds + invalid inputs', !api.drawError, api.drawError || `${api.framesDrawn} draws`);
  check('ctx state + transform + save/restore stack preserved', api.stateOk, api.stateDetail || 'clean');
  check('koruptor phase 2 alias draws raksasa-scale final form', api.phase2Ok, `p1=${api.k1}px, p2=${api.k2}px, raksasa=${api.rk}px`);

  console.log('\n[4] Extra views smoke check');
  for (const v of ['grunts_alt']) {
    const errs = await open(v);
    const combined = [...errs, ...runtimeErrors.splice(0)];
    check(`view "${v}" has no errors`, combined.length === 0, combined.join(' | ') || 'clean');
  }

  console.log('\n[5] Final runtime error check');
  check('no runtime page/console errors overall', runtimeErrors.length === 0, runtimeErrors.join(' | ') || 'clean');

  results.ok = results.errors.length === 0;
  fs.writeFileSync(path.join(OUT, 'enemy_art_report.json'), JSON.stringify(results, null, 2));
  console.log('\n' + (results.ok ? '✅ ALL CHECKS PASSED' : '❌ FAILURES: ' + results.errors.join(' ; ')));
  console.log('perf:', results.perf);
  console.log('screenshots:', results.shots.map((f) => 'tests/out/' + f).join(', '));
} finally {
  await browser.close();
  if (server) { try { server.kill('SIGTERM'); } catch {} }
}
process.exit(results.ok ? 0 : 1);
