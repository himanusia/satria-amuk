// Browser verification for src/audio.js (SATRIA AMUK audio engine).
// Loads the real module source inside headless Chromium with counting AudioContext wrappers
// plus a non-invasive analyser tap on the master output, then exercises every track, every SFX,
// throttling, mute, crossfades, suspend/resume and stop behavior, and measures output levels.
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcPath = path.join(__dirname, '..', 'src', 'audio.js');
const src = fs.readFileSync(srcPath, 'utf8');

const stripped = src.replace(/export\s+const\s+audio\s*=/, 'const audio =');
if (stripped === src) {
  console.error('FAIL: could not find "export const audio =" in src/audio.js');
  process.exit(1);
}

const SFX_NAMES = [
  'uiHover', 'uiClick', 'uiBack', 'select', 'confirm',
  'swing1', 'swing2', 'swing3', 'hit1', 'hit2', 'hit3', 'hitHeavy', 'crit', 'block',
  'dash', 'jump', 'switch', 'ultReady', 'ultStart', 'ultHit', 'explosion',
  'shoot', 'arrow', 'wave', 'enemyDie', 'bossHit', 'bossSlam', 'bossRoar', 'telegraph',
  'coin', 'heal', 'pickup', 'hurt', 'heroDown', 'rankUp', 'bossDie', 'gong', 'victory',
  'gameover', 'spawn', 'lightning', 'laserCharge', 'laser',
];
const TRACKS = ['menu', 'stage1', 'stage2', 'stage3', 'boss', 'victory'];

const instrumented = `
(() => {
  'use strict';
  const RealAC = window.AudioContext || window.webkitAudioContext;
  window.__acCreated = 0; window.__osc = 0; window.__src = 0; window.__gain = 0; window.__filt = 0; window.__buf = 0; window.__lastAC = null;
  const taps = new WeakSet();
  const origConnect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...rest) {
    const r = origConnect.call(this, dest, ...rest);
    try {
      const c = this.context;
      if (dest === c.destination && c && !c.__tap && !taps.has(this) && typeof c.createAnalyser === 'function') {
        const an = c.createAnalyser();
        an.fftSize = 2048;
        taps.add(an);
        origConnect.call(this, an);
        origConnect.call(an, dest);
        c.__tap = an;
      }
    } catch (e) {}
    return r;
  };
  class CountingAC extends RealAC {
    constructor(...args) { super(...args); window.__acCreated++; window.__lastAC = this; }
    createOscillator() { window.__osc++; return super.createOscillator(); }
    createBufferSource() { window.__src++; return super.createBufferSource(); }
    createGain() { window.__gain++; return super.createGain(); }
    createBiquadFilter() { window.__filt++; return super.createBiquadFilter(); }
    createBuffer(...a) { window.__buf++; return super.createBuffer(...a); }
  }
  window.AudioContext = CountingAC;
  ${stripped}
  window.audio = audio;
})();
`;

const errors = [];
const browser = await launch();
let exitCode = 0;
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.setContent('<!doctype html><html><head><title>audio test</title></head><body></body></html>');
  await page.addScriptTag({ content: instrumented });

  const report = await page.evaluate(async ({ SFX_NAMES, TRACKS }) => {
    const R = { checks: [], failures: [], notes: {} };
    const ok = (name, cond, info) => {
      R.checks.push({ name, pass: !!cond, info: info == null ? '' : String(info) });
      if (!cond) R.failures.push(name + (info != null ? ' :: ' + info : ''));
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const counts = () => ({ osc: window.__osc, src: window.__src, total: window.__osc + window.__src, gain: window.__gain, filt: window.__filt });
    const measure = async (ms) => {
      const ac = window.__lastAC;
      const an = ac && ac.__tap;
      if (!an) return { peak: 0, rms: 0, samples: 0 };
      const buf = new Float32Array(an.fftSize);
      let peak = 0, sumSq = 0, n = 0, samples = 0;
      const tEnd = performance.now() + ms;
      while (performance.now() < tEnd) {
        an.getFloatTimeDomainData(buf);
        for (let i = 0; i < buf.length; i++) { const v = buf[i]; const a = Math.abs(v); if (a > peak) peak = a; sumSq += v * v; n++; }
        samples++;
        await wait(30);
      }
      return { peak: +peak.toFixed(3), rms: +Math.sqrt(sumSq / Math.max(1, n)).toFixed(4), samples };
    };

    // 1. No AudioContext created at import time
    ok('no AudioContext created at import', window.__acCreated === 0, 'created=' + window.__acCreated);

    // 2. API surface exact
    const expected = ['init', 'unlock', 'setMuted', 'toggleMute', 'isMuted', 'playMusic', 'stopMusic', 'setIntensity', 'sfx'];
    const keys = Object.keys(window.audio).sort();
    ok('API keys exact', JSON.stringify(keys) === JSON.stringify([...expected].sort()), keys.join(','));
    for (const m of expected) ok('api fn ' + m, typeof window.audio[m] === 'function');

    // 3. Safe before init: unknown sfx, bad args, playMusic remembers, stop before ctx
    let threw = false;
    try {
      audio.stopMusic();
      audio.playMusic('not-a-track');
      audio.setIntensity(0.8);
      audio.playMusic('menu'); // remembered before init
    } catch (e) { threw = true; }
    ok('pre-init calls safe', !threw);
    ok('still no AudioContext before init', window.__acCreated === 0, 'created=' + window.__acCreated);

    // 4. init from "desired track" memory; headless has autoplay allowed
    audio.init();
    audio.init();
    audio.unlock();
    await wait(600);
    if (window.__osc === 0) {
      window.dispatchEvent(new Event('pointerdown'));
      audio.unlock();
      await wait(600);
    }
    R.notes.acCreated = window.__acCreated;
    R.notes.acState = window.__lastAC ? window.__lastAC.state : 'none';
    ok('AudioContext lazily created once', window.__acCreated === 1, 'created=' + window.__acCreated);
    ok('remembered menu track started after init', window.__osc > 5, 'osc=' + window.__osc);
    ok('noise buffer cached', window.__buf <= 2, 'buffers=' + window.__buf);
    ok('master output tap present', !!(window.__lastAC && window.__lastAC.__tap));

    // 5. Each track plays ~1.2s: counts + measured RMS/peak
    R.notes.tracks = {};
    for (const tr of TRACKS) {
      const c0 = counts();
      audio.playMusic(tr);
      audio.setIntensity(0.35);
      const m = await measure(1250);
      const cMid = counts();
      audio.playMusic(tr); // same track again = no restart, must not throw
      await wait(tr === 'menu' ? 1700 : 120);
      audio.setIntensity(0.85);
      const c1 = counts();
      const delta = c1.total - c0.total;
      R.notes.tracks[tr] = { newNodes: delta, osc: c1.osc - c0.osc, noise: c1.src - c0.src, rms: m.rms, peak: m.peak };
      ok('track ' + tr + ' schedules notes', delta > 20, 'newNodes=' + delta);
      ok('track ' + tr + ' audible (rms/peak)', m.rms > 0.012 && m.peak > 0.08, `rms=${m.rms} peak=${m.peak}`);
      ok('track ' + tr + ' not clipping', m.peak <= 1.02, 'peak=' + m.peak);
    }
    audio.setIntensity(0.55);

    // 6. stopMusic stops scheduling (after pending fade window)
    audio.stopMusic();
    await wait(650);
    const s0 = counts();
    await wait(500);
    const s1 = counts();
    ok('stopMusic halts scheduler', s1.total - s0.total === 0, 'leaked=' + (s1.total - s0.total));
    audio.playMusic('none');
    await wait(200);
    ok('playMusic("none") keeps silence', counts().total - s1.total === 0);

    // 7. Unknown track does not start anything
    audio.playMusic('does-not-exist');
    await wait(250);
    ok('unknown track ignored', counts().total - s1.total === 0);

    // 8. Crossfade rapid switching & restart
    audio.playMusic('stage1');
    await wait(120);
    audio.playMusic('boss');
    await wait(80);
    audio.playMusic('stage3');
    await wait(80);
    audio.playMusic('victory');
    const mx = await measure(650);
    const x0 = counts();
    ok('rapid switching still produces audible music', x0.total > 0 && mx.rms > 0.01, `rms=${mx.rms} peak=${mx.peak}`);
    await wait(300);
    ok('music continues after rapid switches', counts().total - x0.total > 10);

    // 9. Mute API (+ analyser tap should see silence while muted once music continues)
    audio.setMuted(false);
    ok('setMuted(false) -> isMuted false', audio.isMuted() === false);
    audio.setMuted(true);
    ok('setMuted(true) -> isMuted true', audio.isMuted() === true);
    await wait(120);
    const mm = await measure(260);
    ok('muted master output is silent', mm.peak < 0.002, 'peak=' + mm.peak);
    const tm1 = audio.toggleMute();
    ok('toggleMute -> false', tm1 === false && audio.isMuted() === false);
    const tm2 = audio.toggleMute();
    ok('toggleMute -> true', tm2 === true && audio.isMuted() === true);
    audio.setMuted(false);
    ok('unmute works', audio.isMuted() === false);
    const mu = await measure(300);
    ok('unmuted output returns', mu.peak > 0.02, 'peak=' + mu.peak);
    audio.stopMusic();
    await wait(600);

    // 10. Every SFX plays (creates synth nodes) with no errors (spacing clears shared gates)
    R.notes.sfxNodes = {};
    R.notes.sfxLevels = {};
    const silent = [];
    for (const name of SFX_NAMES) {
      await wait(50);
      const c0 = counts();
      audio.sfx(name);
      const c1 = counts();
      const d = c1.total - c0.total;
      R.notes.sfxNodes[name] = d;
      if (d < 1) silent.push(name);
    }
    ok('all ' + SFX_NAMES.length + ' sfx create audio nodes', silent.length === 0, 'silent=' + silent.join(','));

    // Measure a few one-shot levels standalone
    for (const name of ['hit1', 'hitHeavy', 'ultHit', 'bossRoar', 'coin', 'laser', 'confirm', 'gong']) {
      await wait(120);
      audio.sfx(name);
      const m = await measure(name === 'gong' || name === 'confirm' ? 450 : 320);
      R.notes.sfxLevels[name] = { rms: m.rms, peak: m.peak };
      ok('sfx ' + name + ' audible & bounded', m.peak > 0.05 && m.peak <= 1.05, `rms=${m.rms} peak=${m.peak}`);
    }
    await wait(1700);

    // 11. Unknown names & weird opts never throw
    threw = false;
    try {
      audio.sfx('totallyUnknown'); audio.sfx(''); audio.sfx(null); audio.sfx(undefined); audio.sfx('toString');
      audio.sfx('hit1', { volume: 0.5, pitch: 1.3 });
      audio.sfx('hit1', { volume: 0, pitch: 0 });
      audio.sfx('hit1', { volume: 999, pitch: 99 });
      audio.sfx('hit1', { volume: 'abc', pitch: null });
      audio.sfx('hit1', null);
      audio.sfx('hit1', undefined);
      audio.sfx('coin', { volume: -3, pitch: -2 });
      audio.sfx('gong', { volume: 2, pitch: 0.5 });
    } catch (e) { threw = true; }
    ok('sfx bad args never throw', !threw);
    await wait(200);

    // 12. Throttling: rapid hit1/hit2/hit3 share gate (~28ms)
    await wait(60);
    const t0 = counts();
    for (let i = 0; i < 40; i++) audio.sfx(i % 3 === 0 ? 'hit1' : i % 3 === 1 ? 'hit2' : 'hit3');
    const t1 = counts();
    const hitNodes = t1.osc - t0.osc;
    R.notes.hitBurstOsc = hitNodes;
    ok('hit burst throttled', hitNodes >= 2 && hitNodes <= 12, 'osc=' + hitNodes + ' (unthrottled ~80)');
    await wait(60);
    const t2 = counts();
    audio.sfx('hit1');
    ok('hit plays again after gate', counts().osc - t2.osc >= 2, 'osc=' + (counts().osc - t2.osc));

    // coin gate ~40ms
    await wait(60);
    const c2 = counts();
    for (let i = 0; i < 20; i++) audio.sfx('coin');
    const coinOsc = counts().osc - c2.osc;
    R.notes.coinBurstOsc = coinOsc;
    ok('coin burst throttled', coinOsc <= 12, 'osc=' + coinOsc + ' (unthrottled ~80)');

    // 13. Important one-shots never throttled
    await wait(60);
    for (const big of ['ultHit', 'bossDie', 'confirm', 'victory', 'gameover', 'gong']) {
      const b0 = counts();
      audio.sfx(big);
      const b1 = counts();
      audio.sfx(big);
      const b2 = counts();
      ok('one-shot ' + big + ' not throttled', (b1.total - b0.total) > 0 && (b2.total - b1.total) > 0, `first=${b1.total - b0.total} second=${b2.total - b1.total}`);
    }
    await wait(2500);

    // 14. SFX while music plays (layering) + mute toggle mid-music
    audio.playMusic('boss');
    await wait(700);
    audio.sfx('hitHeavy');
    audio.sfx('crit');
    await wait(350);
    audio.setMuted(true);
    audio.sfx('hit1');
    await wait(150);
    audio.setMuted(false);
    await wait(200);
    audio.stopMusic();

    // 15. Music under suspended context: simulate suspend -> no queued burst, resume continues
    await wait(500);
    const ac = window.__lastAC;
    await ac.suspend();
    audio.playMusic('stage2');
    await wait(350);
    const sus0 = counts();
    await wait(300);
    const sus1 = counts();
    ok('suspended context does not queue notes', sus1.total - sus0.total === 0, 'queued=' + (sus1.total - sus0.total));
    await ac.resume();
    audio.unlock();
    await wait(700);
    ok('music resumes after unlock', counts().total - sus1.total > 10, 'new=' + (counts().total - sus1.total));
    audio.stopMusic();
    await wait(450);

    // 16. Closed context robustness
    await ac.close();
    threw = false;
    try {
      audio.sfx('hit1'); audio.playMusic('stage1'); audio.stopMusic(); audio.setIntensity(0.5); audio.toggleMute(); audio.isMuted(); audio.unlock();
    } catch (e) { threw = true; }
    ok('closed context calls never throw', !threw);
    audio.setMuted(false); // step 16's toggleMute flipped it on; reset before re-init

    // 17. Re-init after closed context
    const r0 = counts();
    audio.playMusic('victory');
    audio.init();
    await wait(900);
    ok('re-init after close makes new context', window.__acCreated === 2 && (counts().total - r0.total) > 10 && window.__lastAC.state === 'running', 'ac=' + window.__acCreated + ' state=' + (window.__lastAC ? window.__lastAC.state : '?') + ' new=' + (counts().total - r0.total));
    audio.stopMusic();
    await wait(500);

    // 18. Long-ish boss loop wrap check (crosses the 64-step / 6.0s loop boundary)
    audio.playMusic('boss');
    const wrapM = await measure(6800);
    ok('boss loop wraps cleanly over 6.8s', wrapM.rms > 0.02 && wrapM.peak <= 1.05, `rms=${wrapM.rms} peak=${wrapM.peak}`);
    audio.stopMusic();
    await wait(500);

    R.notes.finalOsc = window.__osc;
    R.notes.finalSrc = window.__src;
    await wait(300);
    return R;
  }, { SFX_NAMES, TRACKS });

  console.log('--- SATRIA AMUK audio engine: browser test ---');
  for (const c of report.checks) {
    console.log((c.pass ? 'PASS ' : 'FAIL ') + c.name + (c.info ? '  [' + c.info + ']' : ''));
  }
  console.log('\nNotes:', JSON.stringify(report.notes, null, 1));
  console.log('\nConsole/page errors:', errors.length);
  for (const e of errors) console.log('  ', e);

  if (report.failures.length || errors.length) {
    console.error('\nFAILED:', report.failures.length, 'checks,', errors.length, 'page errors');
    exitCode = 1;
  } else {
    console.log('\nALL', report.checks.length, 'CHECKS PASSED, ZERO PAGE/CONSOLE ERRORS');
  }
} catch (e) {
  console.error('TEST CRASH:', e);
  exitCode = 1;
} finally {
  await browser.close();
  process.exit(exitCode);
}
