// Scratch adaptive governor test: CDP CPU throttling x4 during stage-1 horde. Writes tests/out/perf_governor_raw.json
import { launch } from './browser.mjs';
import fs from 'node:fs';
const BASE = 'http://localhost:5233/';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const OUT = {}; const errs = [];

const INSTRUMENT = () => {
  window.__startGov = (ms, tag) => {
    window.__govResult = null;
    const g = window.__satria.game;
    const frames = []; const transitions = []; let last = null, t0 = null, prevScale = g._adaptiveScale, prevDpr = g.dpr;
    function tick(now) {
      if (t0 === null) { t0 = now; last = now; requestAnimationFrame(tick); return; }
      const ft = now - last; last = now;
      if (g._adaptiveScale !== prevScale || Math.abs(g.dpr - prevDpr) > 0.001) {
        transitions.push({ t: +(now - t0).toFixed(0), from: prevScale, to: +g._adaptiveScale.toFixed(2), dpr: +g.dpr.toFixed(3), govFps: g._perf.fps, calls: g._perf.calls });
        prevScale = g._adaptiveScale; prevDpr = g.dpr;
      }
      frames.push({ t: +(now - t0).toFixed(0), ft: +ft.toFixed(1), scale: +g._adaptiveScale.toFixed(2), dpr: +g.dpr.toFixed(3), govFps: g._perf.fps, calls: g._perf.calls, tris: g._perf.tris, alive: g.enemies.filter(e => !e.dead).length, part: g.particles3?.stats().active || 0 });
      if (now - t0 < ms) requestAnimationFrame(tick);
      else {
        const dur = now - t0; const s = frames.map(f => f.ft).sort((a, b) => a - b);
        // 1-second buckets
        const buckets = []; const nb = Math.ceil(dur / 1000);
        for (let b = 0; b < nb; b++) {
          const arr = frames.filter(f => f.t >= b * 1000 && f.t < (b + 1) * 1000);
          if (!arr.length) continue;
          const fs = arr.map(f => f.ft); const ss = [...fs].sort((a, b) => a - b); const span = arr[arr.length - 1].t - arr[0].t + arr[0].ft;
          buckets.push({ sec: b, frames: arr.length, fps: +(arr.length / (span / 1000)).toFixed(1), avgMs: +(fs.reduce((a, c) => a + c, 0) / arr.length).toFixed(1), p95Ms: +ss[Math.min(ss.length - 1, Math.floor(ss.length * 0.95))].toFixed(1), maxMs: +ss[ss.length - 1].toFixed(1), scaleEnd: arr[arr.length - 1].scale, dprEnd: arr[arr.length - 1].dpr, govFps: arr[arr.length - 1].govFps, callsAvg: Math.round(arr.reduce((a, f) => a + f.calls, 0) / arr.length), aliveMax: Math.max(...arr.map(f => f.alive)) });
        }
        window.__govResult = { tag, ms, durMs: +dur.toFixed(0), frames: frames.length, fpsAvg: +(frames.length / (dur / 1000)).toFixed(1), p50Ms: +s[Math.floor(s.length * 0.5)].toFixed(1), p95Ms: +s[Math.floor(s.length * 0.95)].toFixed(1), maxMs: +s[s.length - 1].toFixed(1), scaleStart: frames[0].scale, scaleEnd: frames[frames.length - 1].scale, dprStart: frames[0].dpr, dprEnd: frames[frames.length - 1].dpr, transitions, buckets, callsAvg: Math.round(frames.reduce((a, f) => a + f.calls, 0) / frames.length), trisAvg: Math.round(frames.reduce((a, f) => a + f.tris, 0) / frames.length), dpr: g.dpr, adaptiveScale: g._adaptiveScale, quality: g.qualityMode, mobile: g.isMobileMode, alive: g.enemies.filter(e => !e.dead).length, maxAlive: g.stage.maxAlive };
      }
    }
    requestAnimationFrame(tick);
  };
};

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(`[${m.type()}] ${m.text().slice(0, 200)}`); });
p.on('pageerror', e => errs.push('pageerror ' + e.message.slice(0, 200)));
await p.addInitScript(INSTRUMENT);
const client = await ctx.newCDPSession(p);
await p.goto(BASE, { waitUntil: 'load' }); await p.waitForFunction(() => !!window.__satria, null, { timeout: 30000 }); await sleep(800);
await p.click('#btn-start'); await p.waitForFunction(() => __satria.app.screen === 'story', null, { timeout: 5000 }); await sleep(350);
await p.click('#btn-story-skip'); await p.waitForFunction(() => __satria.app.screen === 'select', null, { timeout: 5000 }); await sleep(450);
await p.click('.hero-card[data-hero="lodaya"]'); await sleep(200); await p.click('#btn-deploy'); await p.waitForFunction(() => __satria.app.screen === 'brief', null, { timeout: 5000 }); await sleep(450);
await p.click('#btn-mission-go'); await p.waitForFunction(() => __satria.app.screen === 'game' && __satria.game.state === 'playing', null, { timeout: 8000 });
await sleep(3500);
const runGov = async (ms, tag) => { await p.evaluate(([ms, tag]) => window.__startGov(ms, tag), [ms, tag]); await p.waitForFunction(() => window.__govResult !== null, null, { timeout: ms + 60000 }); return await p.evaluate(() => window.__govResult); };

OUT.before = await p.evaluate(() => { const g = __satria.game; return { scale: g._adaptiveScale, dpr: g.dpr, govFps: g._perf.fps, calls: g._perf.calls, alive: g.enemies.filter(e => !e.dead).length }; });
OUT.baseline4s = await runGov(4000, 'baseline');
console.log('baseline', JSON.stringify(OUT.baseline4s.buckets));
await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
OUT.throttle4x_16s = await runGov(16000, 'throttle4x');
console.log('throttle buckets', JSON.stringify(OUT.throttle4x_16s.buckets)); console.log('transitions', JSON.stringify(OUT.throttle4x_16s.transitions));
await client.send('Emulation.setCPUThrottlingRate', { rate: 1 });
OUT.recovery8s = await runGov(8000, 'recovery');
console.log('recovery buckets', JSON.stringify(OUT.recovery8s.buckets)); console.log('transitions', JSON.stringify(OUT.recovery8s.transitions));
OUT.errors = errs;
fs.writeFileSync('tests/out/perf_governor_raw.json', JSON.stringify(OUT, null, 1));
await b.close(); process.exit(0);
