// Scratch mobile emulation benchmark: AUTO (effective low), TINGGI (high), HEMAT (low). Writes tests/out/perf_mobile_raw.json
import { launch } from './browser.mjs';
import fs from 'node:fs';
const BASE = 'http://localhost:5233/';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const OUT = { scenarios: {}, errors: [] };

const SAMPLER = () => {
  window.__startSample = (ms, tag = '') => {
    window.__sampleResult = null;
    const g = window.__satria.game;
    let t0 = null, last = null; const ft = []; const rec = [];
    function tick(now) {
      if (t0 === null) { t0 = now; last = now; requestAnimationFrame(tick); return; }
      const d = now - last; last = now; ft.push(d);
      const ps = g.particles3 ? g.particles3.stats() : { active: 0, max: 0 };
      rec.push({ t: +(now - t0).toFixed(0), ft: +d.toFixed(1), calls: g._perf.calls, tris: g._perf.tris, part: ps.active, partMax: ps.max, dpr: +g.dpr.toFixed(3), scale: +g._adaptiveScale.toFixed(2), govFps: g._perf.fps, alive: g.enemies.filter(e => !e.dead).length });
      if (now - t0 < ms) requestAnimationFrame(tick);
      else {
        const s = [...ft].sort((a, b) => a - b); const dur = now - t0; const n = ft.length;
        const pct = (q) => +s[Math.min(n - 1, Math.max(0, Math.ceil(q * n) - 1))].toFixed(2);
        const recs = rec;
        const avg = (k) => +(recs.reduce((a, r) => a + (r[k] || 0), 0) / Math.max(1, recs.length)).toFixed(1);
        const max = (k) => Math.max(...recs.map(r => r[k] || 0));
        const info = g.renderer3.info;
        window.__sampleResult = {
          tag, ms, frames: n, durMs: +dur.toFixed(0), fpsAvg: +(n / (dur / 1000)).toFixed(1), minFps: +(1000 / s[s.length - 1]).toFixed(1),
          avgMs: +(ft.reduce((a, b) => a + b, 0) / n).toFixed(2), p50Ms: pct(0.5), p95Ms: pct(0.95), p99Ms: pct(0.99), maxMs: +s[s.length - 1].toFixed(1),
          hitches25: ft.filter(x => x > 25).length, hitches50: ft.filter(x => x > 50).length,
          callsAvg: Math.round(avg('calls')), callsMax: max('calls'), trisAvg: Math.round(avg('tris')), trisMax: max('tris'),
          partMax: max('part'), partAvg: Math.round(avg('part')), particleCap: recs[0]?.partMax, aliveMax: max('alive'), aliveEnd: recs[recs.length - 1]?.alive, maxAliveCap: g.stage.maxAlive, spawned: g.spawned,
          dpr: +g.dpr.toFixed(3), scale: +g._adaptiveScale.toFixed(2), dprCap: g._dprCap, quality: g.qualityMode, mobile: g.isMobileMode,
          mem: { geoms: info.memory.geometries, tex: info.memory.textures, programs: info.programs ? info.programs.length : 0 },
          counts: g.enemies.filter(e => !e.dead).reduce((a, e) => { a[e.kind] = (a[e.kind] || 0) + 1; return a; }, {}),
          pools: Object.fromEntries(Object.entries(g._gruntPools).map(([k, v]) => [k, { total: v.length, visible: v.filter(r => r.group.visible).length }])),
          log: g.enemies.length, top: recs.map(r => ({ ms: r.ft, ...r })).sort((a, b) => b.ms - a.ms).slice(0, 6),
          state: { screen: __satria.app.screen, hero: g.activeId, touch: !!g.isMobileMode, touchActive: document.getElementById('touch-controls')?.classList.contains('active') },
        };
      }
    }
    requestAnimationFrame(tick);
  };
};

const b = await launch();
async function runScenario(name, quality) {
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, userAgent: IPHONE_UA });
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { const s = `[${m.type()}] ${m.text().slice(0, 220)}`; errs.push(s); OUT.errors.push(`[${name}] ${s}`); } });
  p.on('pageerror', e => { const s = 'pageerror ' + e.message.slice(0, 220); errs.push(s); OUT.errors.push(`[${name}] ${s}`); });
  await p.addInitScript(SAMPLER);
  await p.addInitScript((q) => { try { if (q) localStorage.setItem('satria_amuk_settings_v1', JSON.stringify({ quality: q, touch: 'auto', haptics: true, shake: true, muted: false })); else localStorage.removeItem('satria_amuk_settings_v1'); } catch (e) {} }, quality || null);
  const tap = async (sel) => { try { await p.locator(sel).first().tap({ timeout: 2500, force: true }); } catch (e) { await p.evaluate((s) => { const n = document.querySelector(s); if (n) n.click(); }, sel); } };
  const tNav0 = Date.now();
  await p.goto(BASE, { waitUntil: 'load' });
  await p.waitForFunction(() => !!window.__satria, null, { polling: 'raf', timeout: 40000 });
  const tSatria = await p.evaluate(() => +performance.now().toFixed(0));
  await p.waitForFunction(() => !!window.__satria.title3, null, { polling: 'raf', timeout: 40000 });
  const tTitle = await p.evaluate(() => +performance.now().toFixed(0));
  await p.waitForFunction(() => { const b = document.getElementById('boot-splash'); return !b || b.classList.contains('done'); }, null, { polling: 'raf', timeout: 40000 });
  const tBootDone = await p.evaluate(() => +performance.now().toFixed(0));
  await p.waitForFunction(() => !document.getElementById('boot-splash'), null, { polling: 'raf', timeout: 40000 });
  const tBootGone = await p.evaluate(() => +performance.now().toFixed(0));
  const nav = await p.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { dcl: +n.domContentLoadedEventEnd.toFixed(0), load: +n.loadEventEnd.toFixed(0), fcp: +(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0).toFixed(0) }; });
  await sleep(900);
  const title = await p.evaluate(() => { const s = __satria, g = s.game; return { screen: s.app.screen, qualityMode: g.qualityMode, mobile: g.isMobileMode, dpr: g.dpr, dprCap: g._dprCap, isTouch: s.app.isTouch, inner: [innerWidth, innerHeight], touchActive: document.getElementById('touch-controls')?.classList.contains('active'), settings: s.app.settings, stored: (() => { try { return localStorage.getItem('satria_amuk_settings_v1'); } catch (e) { return null; } })() }; });
  await tap('#btn-start'); await p.waitForFunction(() => __satria.app.screen === 'story', null, { timeout: 8000 }); await sleep(400);
  await tap('#btn-story-skip'); await p.waitForFunction(() => __satria.app.screen === 'select', null, { timeout: 8000 }); await sleep(500);
  try { await tap('.hero-card[data-hero="lodaya"]'); await sleep(250); } catch (e) {}
  await tap('#btn-deploy'); await p.waitForFunction(() => __satria.app.screen === 'brief', null, { timeout: 8000 }); await sleep(550);
  const tGo = Date.now();
  await tap('#btn-mission-go');
  await p.waitForFunction(() => __satria.app.screen === 'game' && __satria.game.state === 'playing', null, { timeout: 12000 });
  const startMs = Date.now() - tGo;
  await sleep(3000);
  await p.evaluate(() => window.__startSample(4000, 'mobile'));
  await p.waitForFunction(() => window.__sampleResult !== null, null, { timeout: 30000 });
  const sample = await p.evaluate(() => window.__sampleResult);
  const res = { name, requested: quality || 'auto', titleLoad: { tSatria, tTitle, tBootDone, tBootGone, nav, wallTotalToSatria: Date.now() - tNav0 }, title, startMs, sample };
  OUT.scenarios[name] = res;
  console.log(name, JSON.stringify({ titleLoad: res.titleLoad, title, startMs, fps: sample.fpsAvg, p50: sample.p50Ms, p95: sample.p95Ms, maxMs: sample.maxMs, fpsMin: sample.minFps, hitches: [sample.hitches25, sample.hitches50], calls: [sample.callsAvg, sample.callsMax], tris: [sample.trisAvg, sample.trisMax], alive: [sample.aliveMax, sample.aliveEnd, sample.maxAliveCap], part: [sample.partMax, sample.particleCap], dpr: sample.dpr, dprCap: sample.dprCap, quality: sample.quality, mobile: sample.mobile, mem: sample.mem, pools: sample.pools, counts: sample.counts }));
  await p.close(); await ctx.close();
  return errs;
}

await runScenario('AUTO', null);
await runScenario('TINGGI', 'high');
await runScenario('HEMAT', 'low');

fs.writeFileSync('tests/out/perf_mobile_raw.json', JSON.stringify(OUT, null, 1));
console.log('ERRORS', JSON.stringify(OUT.errors));
await b.close(); process.exit(0);
