// SATRIA AMUK — procedural WebAudio engine (gamelan x rock/electronic soundtrack + arcade SFX).
// Pure synthesis: oscillators, filters, gain envelopes, waveshapers and one cached noise buffer.
// No external assets, no imports, no timers or AudioContext created at import time.

const hasWindow = typeof window !== 'undefined';
const AC = hasWindow ? (window.AudioContext || window.webkitAudioContext) : null;

const STORAGE_KEY = 'satria_amuk_muted_v1';
const LOOKAHEAD = 0.12;   // seconds of 16th-steps queued ahead
const TICK_MS = 25;       // scheduler interval
const MUSIC_FADE_IN = 0.35;
const MUSIC_FADE_OUT = 0.3;
const MUSIC_BUS_GAIN = 0.3;
const SFX_BUS_GAIN = 0.9;

let ctx = null;
let masterIn = null, masterOut = null, comp = null, limiter = null;
let musicTone = null, musicBus = null, sfxBus = null;
let noiseBuf = null;
let curves = null;

let muted = false;
let mutedLoaded = false;
let intensity = 0.55;

let desiredTrack = 'none';
let active = null;
let schedTimer = null;

// ---------------------------------------------------------------------------
// Small utilities
// ---------------------------------------------------------------------------
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const pos = (x) => Math.max(0.0001, x);
const rnd = (a, b) => a + Math.random() * (b - a);
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Scale helper: maps a scale-degree index to a (possibly fractional) MIDI note.
// Negative degrees and octaves wrap automatically.
function mkScale(scale, root) {
  const n = scale.length;
  return (d) => root + 12 * Math.floor(d / n) + scale[((d % n) + n) % n];
}

function noiseSrc(t, dur) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  const off = Math.random() * Math.max(0.01, (noiseBuf ? noiseBuf.duration : 1) - 0.05);
  s.start(t, off);
  s.stop(t + dur + 0.03);
  return s;
}

function mkGain(v) {
  const g = ctx.createGain();
  g.gain.value = v;
  return g;
}

function mkFilter(type, freq, q) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  if (q != null) f.Q.value = q;
  return f;
}

function makeNoiseBuffer() {
  const len = Math.floor(ctx.sampleRate * 2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

function getCurve(kind) {
  if (!curves) curves = {};
  if (!curves[kind]) {
    const k = kind === 'hard' ? 7 : 3.2;
    const n = 1024;
    const c = new Float32Array(n);
    const norm = Math.tanh(k);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      c[i] = Math.tanh(k * x) / norm;
    }
    curves[kind] = c;
  }
  return curves[kind];
}

const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

// ---------------------------------------------------------------------------
// Instruments (all route into `out` at time `t`)
// ---------------------------------------------------------------------------

function instKick(t, out, { vol = 1, pitch = 1, decay = 0.27, click = 0.55 } = {}) {
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(158 * pitch, t);
  o.frequency.exponentialRampToValueAtTime(62 * pitch, t + 0.085);
  o.frequency.exponentialRampToValueAtTime(47 * pitch, t + decay);
  const g = mkGain(0);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(pos(vol), t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  o.connect(g); g.connect(out);
  o.start(t); o.stop(t + decay + 0.03);
  // knock body so the kick reads on small speakers
  const b = ctx.createOscillator();
  b.type = 'triangle';
  b.frequency.setValueAtTime(270 * pitch, t);
  b.frequency.exponentialRampToValueAtTime(115 * pitch, t + 0.065);
  const bg = mkGain(0);
  bg.gain.setValueAtTime(0.0001, t);
  bg.gain.linearRampToValueAtTime(pos(vol * 0.5), t + 0.003);
  bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
  b.connect(bg); bg.connect(out);
  b.start(t); b.stop(t + 0.12);
  if (click > 0) {
    const s = noiseSrc(t, 0.03);
    const f = mkFilter('highpass', 1600, 0.7);
    const cg = mkGain(0);
    cg.gain.setValueAtTime(pos(vol * click * 0.2), t);
    cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);
    s.connect(f); f.connect(cg); cg.connect(out);
  }
}

function instSnare(t, out, { vol = 1, pitch = 1 } = {}) {
  const s = noiseSrc(t, 0.34);
  const hp = mkFilter('highpass', 1100 * pitch, 0.7);
  const bp = mkFilter('bandpass', 2100 * pitch, 0.7);
  const ng = mkGain(0);
  ng.gain.setValueAtTime(0.0001, t);
  ng.gain.linearRampToValueAtTime(pos(vol * 0.64), t + 0.002);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
  s.connect(hp); hp.connect(bp); bp.connect(ng); ng.connect(out);

  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(215 * pitch, t);
  o.frequency.exponentialRampToValueAtTime(138 * pitch, t + 0.08);
  const og = mkGain(0);
  og.gain.setValueAtTime(0.0001, t);
  og.gain.linearRampToValueAtTime(pos(vol * 0.36), t + 0.003);
  og.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  o.connect(og); og.connect(out);
  o.start(t); o.stop(t + 0.2);
}

function instHat(t, out, { vol = 1, open = false, pitch = 1 } = {}) {
  const dec = open ? 0.34 : 0.075;
  const s = noiseSrc(t, dec + 0.04);
  const hp = mkFilter('highpass', 5200 * pitch, 0.8);
  const lp = mkFilter('lowpass', 11200, 0.7);
  const g = mkGain(0);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(pos(vol * 0.42), t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
  s.connect(hp); hp.connect(lp); lp.connect(g); g.connect(out);
}

function instBass(t, out, midi, { dur = 0.12, vol = 0.9, bright = 0.5, dist = 0.6, sub = 0.55, type = 'sawtooth' } = {}) {
  const f = mtof(midi);
  const mix = mkGain(0.5);
  const o1 = ctx.createOscillator();
  o1.type = type;
  o1.frequency.setValueAtTime(f, t);
  const g1 = mkGain(0.64);
  o1.connect(g1); g1.connect(mix);
  const o2 = ctx.createOscillator();
  o2.type = 'square';
  o2.frequency.setValueAtTime(f, t);
  o2.detune.setValueAtTime(5, t);
  const g2 = mkGain(0.36);
  o2.connect(g2); g2.connect(mix);

  const lp = mkFilter('lowpass', 500, 3.2);
  lp.frequency.setValueAtTime(200 + bright * 1750, t);
  lp.frequency.exponentialRampToValueAtTime(120 + bright * 560, t + Math.max(0.09, dur));
  mix.connect(lp);

  let last = lp;
  if (dist > 0) {
    const ws = ctx.createWaveShaper();
    ws.curve = getCurve('soft');
    ws.oversample = '2x';
    lp.connect(ws);
    last = ws;
  }
  const env = mkGain(0);
  const end = t + Math.max(0.06, dur);
  const peak = vol * 0.27;
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(pos(peak), t + 0.006);
  env.gain.setValueAtTime(pos(peak), Math.max(t + 0.012, end - 0.02));
  env.gain.exponentialRampToValueAtTime(0.0001, end + 0.045);
  last.connect(env);

  const so = ctx.createOscillator();
  so.type = 'sine';
  so.frequency.setValueAtTime(f, t);
  const sg = mkGain(0.14 * sub);
  so.connect(sg); sg.connect(env);
  env.connect(out);

  const stopAt = end + 0.08;
  o1.start(t); o2.start(t); so.start(t);
  o1.stop(stopAt); o2.stop(stopAt); so.stop(stopAt);
}

// Metallophone: additive inharmonic partials + detuned beating pair + mallet click.
function instSaron(t, out, midi, { vol = 0.9, decay = 0.27, bright = 0.9, click = 1 } = {}) {
  const f = mtof(midi) * (1 + (Math.random() - 0.5) * 0.004);
  const master = mkGain(vol * 0.46);
  const lp = mkFilter('lowpass', clamp(f * 5.6, 2600, 6400), 0.6);
  lp.connect(master); master.connect(out);
  const parts = [
    ['sine', 1, 1.0, 1.0],
    ['triangle', 1.004, 0.4, 0.9],
    ['sine', 2.0, 0.28, 0.6],
    ['sine', 2.76, 0.17 * bright, 0.4],
    ['sine', 5.4, 0.06 * bright, 0.22],
  ];
  for (const [type, r, g0, ds] of parts) {
    if (g0 <= 0.001) continue;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f * r * (1 + (Math.random() - 0.5) * 0.003), t);
    const g = ctx.createGain();
    const e = t + Math.max(0.04, decay * ds * 1.2);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(g0, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, e);
    o.connect(g); g.connect(lp);
    o.start(t); o.stop(e + 0.02);
  }
  if (click > 0) {
    const s = noiseSrc(t, 0.025);
    const bp = mkFilter('bandpass', clamp(f * 2.4, 1200, 5200), 1.2);
    const cg = mkGain(0);
    cg.gain.setValueAtTime(pos(vol * 0.13 * click), t);
    cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.016);
    s.connect(bp); bp.connect(cg); cg.connect(out);
  }
}

// Gong ageng / kempul: low pitched inharmonic cluster, slow decay, shimmer + air swell.
function instGong(t, out, { freq = 52, vol = 0.75, decay = 2.4, bright = 0.5 } = {}) {
  const lp = mkFilter('lowpass', 1350 + 950 * bright, 0.6);
  const env = mkGain(0.45 * vol);
  lp.connect(env); env.connect(out);
  const parts = [
    [1.0, 0.95, 1.0], [1.48, 0.5, 0.9], [2.03, 0.42, 0.8], [2.62, 0.3, 0.65],
    [3.25, 0.2, 0.52], [4.1, 0.05 + 0.13 * bright, 0.4], [5.35, 0.02 + 0.09 * bright, 0.3],
    [6.85, 0.06 * bright, 0.22],
  ];
  for (const [r, g0, ds] of parts) {
    if (g0 <= 0.001) continue;
    const o = ctx.createOscillator();
    o.type = 'sine';
    const fr = freq * r * (1 + (Math.random() - 0.5) * 0.006);
    o.frequency.setValueAtTime(fr * 1.035, t);
    o.frequency.exponentialRampToValueAtTime(fr, t + 0.16);
    const e = t + Math.max(0.1, decay * ds);
    const pg = ctx.createGain();
    pg.gain.setValueAtTime(0.0001, t);
    pg.gain.linearRampToValueAtTime(g0, t + 0.012);
    pg.gain.exponentialRampToValueAtTime(0.0001, e);
    o.connect(pg); pg.connect(lp);
    o.start(t); o.stop(e + 0.05);
  }
  // beating pair for shimmer
  const o2 = ctx.createOscillator();
  o2.type = 'sine';
  o2.frequency.setValueAtTime(freq * 1.011, t);
  o2.frequency.exponentialRampToValueAtTime(freq * 1.006, t + 0.4);
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.0001, t);
  g2.gain.linearRampToValueAtTime(0.34, t + 0.02);
  g2.gain.exponentialRampToValueAtTime(0.0001, t + decay * 0.85);
  o2.connect(g2); g2.connect(lp);
  o2.start(t); o2.stop(t + decay * 0.85 + 0.05);
  // airy mallet swell
  const sd = Math.max(0.35, Math.min(1.3, decay * 0.5));
  const s = noiseSrc(t, sd);
  const bp = mkFilter('bandpass', 360, 0.6);
  const sg = mkGain(0);
  sg.gain.setValueAtTime(0.0001, t);
  sg.gain.linearRampToValueAtTime(pos(0.11 * vol), t + 0.03);
  sg.gain.exponentialRampToValueAtTime(0.0001, t + sd);
  s.connect(bp); bp.connect(sg); sg.connect(out);
}

// Kendang: 'd' dung (low), 't' tak (high), 'h' dah (mid), 'k' ket (ghost).
function instKendang(t, out, kind = 't', { vol = 0.85 } = {}) {
  const table = {
    d: { f0: 112, f1: 66, dec: 0.24, tone: 0.62, nf: 240, nq: 1.6, nv: 0.3, nd: 0.06, wave: 'sine' },
    t: { f0: 265, f1: 195, dec: 0.06, tone: 0.3, nf: 1500, nq: 1.8, nv: 0.34, nd: 0.04, wave: 'triangle' },
    h: { f0: 175, f1: 118, dec: 0.11, tone: 0.42, nf: 760, nq: 1.8, nv: 0.3, nd: 0.05, wave: 'triangle' },
    k: { f0: 320, f1: 250, dec: 0.035, tone: 0.2, nf: 2200, nq: 2.0, nv: 0.22, nd: 0.025, wave: 'sine' },
  };
  const p = table[kind] || table.t;
  const jit = rnd(0.97, 1.03);
  const o = ctx.createOscillator();
  o.type = p.wave;
  o.frequency.setValueAtTime(p.f0 * jit, t);
  o.frequency.exponentialRampToValueAtTime(p.f1 * jit, t + p.dec * 0.55);
  const g = mkGain(0);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(pos(vol * p.tone * 0.72), t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + p.dec);
  o.connect(g); g.connect(out);
  o.start(t); o.stop(t + p.dec + 0.03);

  const s = noiseSrc(t, p.nd + 0.02);
  const bp = mkFilter('bandpass', p.nf * jit, p.nq);
  const ng = mkGain(0);
  ng.gain.setValueAtTime(pos(vol * p.nv), t);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + p.nd);
  s.connect(bp); bp.connect(ng); ng.connect(out);
}

// Suling: sine + triangle, delayed vibrato, breath noise.
function instSuling(t, out, midi, { dur = 0.6, vol = 0.75 } = {}) {
  const f = mtof(midi);
  const end = t + Math.max(0.12, dur);
  const lp = mkFilter('lowpass', 2300, 0.5);
  const env = mkGain(0);
  const a = Math.min(0.085, dur * 0.32);
  const peak = vol * 0.4;
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(pos(peak), t + a);
  env.gain.setValueAtTime(pos(peak * 0.86), Math.max(t + a + 0.005, end - 0.05));
  env.gain.exponentialRampToValueAtTime(0.0001, end + 0.17);
  lp.connect(env); env.connect(out);

  const o1 = ctx.createOscillator();
  o1.type = 'sine';
  o1.frequency.setValueAtTime(f, t);
  const g1 = mkGain(0.62);
  o1.connect(g1); g1.connect(lp);
  const o2 = ctx.createOscillator();
  o2.type = 'triangle';
  o2.frequency.setValueAtTime(f * 1.003, t);
  const g2 = mkGain(0.26);
  o2.connect(g2); g2.connect(lp);

  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(5.2, t);
  const lg = mkGain(0);
  const vOn = t + Math.min(0.14, dur * 0.35);
  const vFull = t + Math.min(0.5, Math.max(0.2, dur * 0.65));
  lg.gain.setValueAtTime(0, t);
  lg.gain.setValueAtTime(0, vOn);
  lg.gain.linearRampToValueAtTime(15, vFull);
  lfo.connect(lg); lg.connect(o1.detune); lg.connect(o2.detune);

  const stopAt = end + 0.24;
  o1.start(t); o2.start(t); lfo.start(t);
  o1.stop(stopAt); o2.stop(stopAt); lfo.stop(stopAt);

  // breath
  const s = noiseSrc(t, dur + 0.2);
  const bp = mkFilter('bandpass', f * 2.1, 1.1);
  const bg = mkGain(0);
  bg.gain.setValueAtTime(0.0001, t);
  bg.gain.linearRampToValueAtTime(pos(vol * 0.11), t + Math.min(0.07, dur * 0.3));
  bg.gain.setValueAtTime(pos(vol * 0.08), Math.max(t + 0.08, end - 0.05));
  bg.gain.exponentialRampToValueAtTime(0.0001, end + 0.12);
  s.connect(bp); bp.connect(bg); bg.connect(out);
}

// Warm pad or choir-ish formant pad.
function instPad(t, out, midis, { dur = 1.2, vol = 0.7, cutoff = 950, attack = 0.45, release = 0.9, kind = 'warm' } = {}) {
  const notes = midis && midis.length ? midis : [48];
  const n = notes.length;
  const a = Math.min(attack, Math.max(0.05, dur * 0.6));
  const env = mkGain(0);
  const peak = vol * (kind === 'choir' ? 0.36 : 0.42) / Math.sqrt(n);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(pos(peak), t + a);
  env.gain.setValueAtTime(pos(peak), t + Math.max(a + 0.01, dur));
  env.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.02, dur) + release);
  env.connect(out);

  const mix = mkGain(1);
  const lp = mkFilter('lowpass', cutoff, 0.6);
  mix.connect(lp);
  let formant = false;
  if (kind === 'choir') {
    lp.frequency.value = Math.max(cutoff, 2500);
    const lg = mkGain(0.38);
    lp.connect(lg); lg.connect(env);
    const bp1 = mkFilter('bandpass', 760, 1.1);
    const g1 = mkGain(1.5);
    mix.connect(bp1); bp1.connect(g1); g1.connect(env);
    const bp2 = mkFilter('bandpass', 1180, 1.5);
    const g2 = mkGain(1.25);
    mix.connect(bp2); bp2.connect(g2); g2.connect(env);
    formant = true;
  } else {
    lp.connect(env);
  }

  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = kind === 'choir' ? 5.0 : 3.2;
  const lfoG = mkGain(kind === 'choir' ? 7 : 3);
  lfo.connect(lfoG);
  const stopAt = t + Math.max(a + 0.02, dur) + release + 0.12;

  for (let i = 0; i < n; i++) {
    const f = mtof(notes[i]);
    const defs = formant
      ? [['triangle', 0.34, -4], ['sawtooth', 0.2, 6]]
      : [['sawtooth', 0.26, -8], ['sawtooth', 0.26, 8], ['triangle', 0.2, 0]];
    for (const [type, gain, det] of defs) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      o.detune.setValueAtTime(det + rnd(-2, 2), t);
      lfoG.connect(o.detune);
      const g = mkGain(gain);
      o.connect(g); g.connect(mix);
      o.start(t); o.stop(stopAt);
    }
  }
  lfo.start(t); lfo.stop(stopAt);
}

function instStab(t, out, midis, { dur = 0.2, vol = 0.8, bright = 0.7 } = {}) {
  const notes = midis && midis.length ? midis : [48];
  const n = notes.length;
  const end = t + Math.max(0.05, dur);
  const env = mkGain(0);
  const peak = vol * 0.48 / Math.sqrt(n);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(pos(peak), t + 0.006);
  env.gain.setValueAtTime(pos(peak), end);
  env.gain.exponentialRampToValueAtTime(0.0001, end + 0.12);
  const lp = mkFilter('lowpass', 1800, 1.2);
  lp.frequency.setValueAtTime(500 + 3400 * bright, t);
  lp.frequency.exponentialRampToValueAtTime(280 + 500 * bright, t + Math.max(0.06, dur) + 0.08);
  const mix = mkGain(0.4);
  const stopAt = end + 0.18;
  for (const m of notes) {
    const f = mtof(m);
    for (const det of [-7, 7]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, t);
      o.detune.setValueAtTime(det, t);
      o.connect(mix);
      o.start(t); o.stop(stopAt);
    }
  }
  mix.connect(lp); lp.connect(env); env.connect(out);
}

function instArp(t, out, midi, { dur = 0.1, vol = 0.55, bright = 0.55 } = {}) {
  const f = mtof(midi);
  const end = t + Math.max(0.06, dur);
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(f, t);
  const o2 = ctx.createOscillator();
  o2.type = 'square';
  o2.frequency.setValueAtTime(f * 2, t);
  o2.detune.setValueAtTime(3, t);
  const mix = mkGain(0.5);
  const g2 = mkGain(0.2);
  o.connect(mix); o2.connect(g2); g2.connect(mix);
  const lp = mkFilter('lowpass', clamp(f * 3.0, 800, 3200) * (0.6 + bright * 0.8), 1.0);
  const env = mkGain(0);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(pos(vol * 0.62), t + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0001, end);
  mix.connect(lp); lp.connect(env); env.connect(out);
  o.start(t); o2.start(t); o.stop(end + 0.03); o2.stop(end + 0.03);
}

function instLead(t, out, midi, { dur = 0.16, vol = 0.6, bright = 0.55 } = {}) {
  const f = mtof(midi);
  const end = t + Math.max(0.06, dur);
  const mix = mkGain(0.32);
  const stopAt = end + 0.12;
  for (const [type, det, g0] of [['sawtooth', -8, 0.7], ['sawtooth', 8, 0.7], ['square', 0, 0.4]]) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.detune.setValueAtTime(det, t);
    const g = mkGain(g0);
    o.connect(g); g.connect(mix);
    o.start(t); o.stop(stopAt);
  }
  const lp = mkFilter('lowpass', 1200, 2.2);
  lp.frequency.setValueAtTime(350 + bright * 2000, t);
  lp.frequency.exponentialRampToValueAtTime(260 + bright * 300, t + dur + 0.05);
  const ws = ctx.createWaveShaper();
  ws.curve = getCurve('soft');
  ws.oversample = '2x';
  const env = mkGain(0);
  const peak = vol * 0.5;
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(pos(peak), t + 0.005);
  env.gain.setValueAtTime(pos(peak), Math.max(t + 0.012, end - 0.01));
  env.gain.exponentialRampToValueAtTime(0.0001, end + 0.07);
  mix.connect(lp); lp.connect(ws); ws.connect(env); env.connect(out);
}

function instMetal(t, out, { freq = 950, vol = 0.3, decay = 0.1 } = {}) {
  const lp = mkFilter('lowpass', 5200, 0.7);
  const env = mkGain(vol * 0.32);
  lp.connect(env); env.connect(out);
  const parts = [[1, 0.7, 1.0], [1.59, 0.45, 0.7], [2.14, 0.32, 0.55], [2.65, 0.2, 0.4], [3.42, 0.12, 0.3]];
  for (const [r, g0, ds] of parts) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * r * rnd(0.99, 1.01), t);
    const g = ctx.createGain();
    const e = t + Math.max(0.03, decay * ds);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(g0, t + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0001, e);
    o.connect(g); g.connect(lp);
    o.start(t); o.stop(e + 0.02);
  }
  const s = noiseSrc(t, 0.03);
  const bp = mkFilter('bandpass', clamp(freq * 2.4, 900, 6000), 2.0);
  const ng = mkGain(0);
  ng.gain.setValueAtTime(pos(vol * 0.22), t);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);
  s.connect(bp); bp.connect(ng); ng.connect(out);
}

function instCrash(t, out, { vol = 0.5, decay = 0.9 } = {}) {
  const s = noiseSrc(t, decay + 0.1);
  const hp = mkFilter('highpass', 2600, 0.7);
  const lp = mkFilter('lowpass', 8200, 0.7);
  const g = mkGain(0);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(pos(vol * 0.3), t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  s.connect(hp); hp.connect(lp); lp.connect(g); g.connect(out);
}

function instWash(t, out, { vol = 0.5, decay = 1.9, freq = 600 } = {}) {
  const s = noiseSrc(t, decay + 0.1);
  const bp = mkFilter('bandpass', freq, 0.6);
  const lp = mkFilter('lowpass', 2200, 0.6);
  const g = mkGain(0);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(pos(vol * 0.14), t + 0.55);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  s.connect(bp); bp.connect(lp); lp.connect(g); g.connect(out);
}

function instDrone(t, out, midi, { dur = 2, vol = 0.6 } = {}) {
  const f = mtof(midi);
  const end = t + Math.max(0.3, dur);
  const lp = mkFilter('lowpass', 380, 0.6);
  const env = mkGain(0);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(pos(vol * 0.3), t + 0.35);
  env.gain.setValueAtTime(pos(vol * 0.27), end);
  env.gain.exponentialRampToValueAtTime(0.0001, end + 0.65);
  lp.connect(env); env.connect(out);
  const stopAt = end + 0.72;
  const defs = [['sine', 1, 0.8], ['sine', 1.004, 0.35], ['triangle', 2, 0.14]];
  for (const [type, r, g0] of defs) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f * r, t);
    const g = mkGain(g0);
    o.connect(g); g.connect(lp);
    o.start(t); o.stop(stopAt);
  }
}

// ---------------------------------------------------------------------------
// SFX building blocks
// ---------------------------------------------------------------------------

function sfxTone(t, { type = 'sine', f0 = 440, f1 = null, dur = 0.2, vol = 0.3, a = 0.003, lp = null, delay = 0 } = {}) {
  const tt = t + delay;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(10, f0), tt);
  if (f1 != null) o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), tt + Math.max(0.01, dur * 0.9));
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, tt);
  g.gain.linearRampToValueAtTime(pos(vol), tt + Math.min(a, dur * 0.9));
  g.gain.exponentialRampToValueAtTime(0.0001, tt + dur);
  let last = o;
  if (lp) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lp;
    last.connect(f);
    last = f;
  }
  last.connect(g); g.connect(sfxBus);
  o.start(tt); o.stop(tt + dur + 0.04);
}

function sfxNoise(t, { dur = 0.2, vol = 0.3, type = 'bandpass', f0 = 1000, f1 = null, q = 0.8, a = 0.004 } = {}) {
  const s = noiseSrc(t, dur + 0.05);
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(Math.max(20, f0), t);
  if (f1 != null) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + Math.max(0.012, dur * 0.92));
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(pos(vol), t + Math.min(a, dur * 0.9));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(sfxBus);
}

function sfxSwing(t, f0, f1, dur, vol, p, q) {
  const k = p * rnd(0.92, 1.1);
  sfxNoise(t, { dur, vol, f0: f0 * k, f1: f1 * k, q, a: dur * 0.22 });
  sfxNoise(t + 0.015, { dur: dur * 0.85, vol: vol * 0.5, type: 'highpass', f0: 2200 * k, f1: 1200 * k, q: 0.7, a: dur * 0.3 });
}

function sfxRiser(t, dur, f0, f1, vol, { toneVol = 0.3, noiseVol = 0.24, type = 'sawtooth' } = {}) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(20, f0), t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 2;
  lp.frequency.setValueAtTime(300, t);
  lp.frequency.exponentialRampToValueAtTime(4200, t + dur);
  const tonePeak = Math.max(0.0002, toneVol * vol);
  const g = ctx.createGain();
  g.gain.setValueAtTime(pos(tonePeak * 0.03), t);
  g.gain.exponentialRampToValueAtTime(tonePeak, t + dur * 0.96);
  g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.045);
  o.connect(lp); lp.connect(g); g.connect(sfxBus);
  o.start(t); o.stop(t + dur + 0.07);

  const s = noiseSrc(t, dur + 0.06);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 0.9;
  bp.frequency.setValueAtTime(400, t);
  bp.frequency.exponentialRampToValueAtTime(5200, t + dur);
  const noisePeak = Math.max(0.0002, noiseVol * vol);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(pos(noisePeak * 0.03), t);
  ng.gain.exponentialRampToValueAtTime(noisePeak, t + dur * 0.97);
  ng.gain.linearRampToValueAtTime(0.0001, t + dur + 0.035);
  s.connect(bp); bp.connect(ng); ng.connect(sfxBus);
}

function hitCore(t, v, k, f, dec, nf) {
  const kk = k * rnd(0.94, 1.06);
  sfxNoise(t, { dur: 0.065, vol: 0.42 * v, f0: nf * kk, f1: nf * kk * 0.35, q: 0.9, a: 0.002 });
  sfxTone(t, { type: 'sine', f0: f * 2.1 * kk, f1: 48 * kk, dur: dec + 0.06, vol: 0.62 * v, a: 0.002 });
  sfxTone(t, { type: 'triangle', f0: 270 * kk, f1: 70 * kk, dur: 0.1, vol: 0.26 * v, a: 0.002 });
  sfxNoise(t, { dur: 0.11, vol: 0.2 * v, type: 'lowpass', f0: 750 * kk, f1: 160, a: 0.01 });
}

// Monstrous low growl (saw + sub saw through shaper + formants + AM, with noise breath).
function growl(t, dur, f0, f1, v) {
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(f0, t);
  o.frequency.linearRampToValueAtTime(f1, t + dur * 0.4);
  o.frequency.linearRampToValueAtTime(f0 * 0.84, t + dur);
  const o2 = ctx.createOscillator();
  o2.type = 'sawtooth';
  o2.frequency.setValueAtTime(f0 * 0.5, t);
  o2.frequency.linearRampToValueAtTime(f1 * 0.5, t + dur * 0.5);
  o2.frequency.linearRampToValueAtTime(f0 * 0.43, t + dur);

  const ws = ctx.createWaveShaper();
  ws.curve = getCurve('hard');
  ws.oversample = '2x';
  const mix = mkGain(0.42);
  o.connect(ws); o2.connect(ws); ws.connect(mix);
  const lp = mkFilter('lowpass', 520, 3.0);
  const lp2 = mkFilter('lowpass', 1100, 1.4);
  mix.connect(lp); lp.connect(lp2);

  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(27, t);
  lfo.frequency.linearRampToValueAtTime(18, t + dur);
  const lfoG = mkGain(0.34);
  lfo.connect(lfoG);

  const am = mkGain(0.64);
  lfoG.connect(am.gain);
  lp2.connect(am);

  const env = mkGain(0);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(pos(v * 0.55), t + 0.09);
  env.gain.setValueAtTime(pos(v * 0.55), t + dur * 0.72);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  am.connect(env);

  const bp = mkFilter('bandpass', 360, 1.3);
  const bpg = mkGain(1.5);
  lp2.connect(bp); bp.connect(bpg); bpg.connect(env);
  env.connect(sfxBus);

  // breath growl (band-limited noise with its own AM wobble + envelope)
  const s = noiseSrc(t, dur + 0.05);
  const nbp = mkFilter('bandpass', 420, 0.7);
  const ng = mkGain(1.25);
  const lfoN = mkGain(0.5);
  lfo.connect(lfoN); lfoN.connect(ng.gain);
  const nEnv = mkGain(0);
  nEnv.gain.setValueAtTime(0.0001, t);
  nEnv.gain.linearRampToValueAtTime(pos(v * 0.72), t + 0.08);
  nEnv.gain.setValueAtTime(pos(v * 0.72), t + dur * 0.7);
  nEnv.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(nbp); nbp.connect(ng); ng.connect(nEnv); nEnv.connect(sfxBus);

  o.start(t); o2.start(t); lfo.start(t);
  o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
}

// ---------------------------------------------------------------------------
// SFX library (name -> synth)
// ---------------------------------------------------------------------------
const SFX = {
  uiHover(t, { v, p }) {
    sfxTone(t, { type: 'sine', f0: 1300 * p, f1: 1750 * p, dur: 0.045, vol: 0.1 * v, a: 0.002 });
  },
  uiClick(t, { v, p }) {
    sfxTone(t, { type: 'triangle', f0: 540 * p, f1: 230 * p, dur: 0.06, vol: 0.24 * v, a: 0.002 });
    sfxNoise(t, { dur: 0.03, vol: 0.08 * v, type: 'highpass', f0: 2800 * p, a: 0.002 });
  },
  uiBack(t, { v, p }) {
    sfxTone(t, { type: 'sine', f0: 500 * p, f1: 190 * p, dur: 0.12, vol: 0.26 * v, a: 0.003 });
    sfxTone(t, { type: 'triangle', f0: 250 * p, f1: 140 * p, dur: 0.1, vol: 0.13 * v, a: 0.003 });
  },
  select(t, { v, p }) {
    const ms = 12 * Math.log2(p);
    [84, 86, 88, 91, 93].forEach((m, i) => instSaron(t + i * 0.055, sfxBus, m + ms, { vol: 0.9 * v, decay: 0.34, bright: 0.9 }));
    sfxTone(t + 0.2, { type: 'sine', f0: 1568 * p, f1: 2349 * p, dur: 0.3, vol: 0.1 * v, a: 0.01 });
    sfxNoise(t + 0.05, { dur: 0.35, vol: 0.06 * v, type: 'highpass', f0: 5200, a: 0.1 });
  },
  confirm(t, { v, p }) {
    const ms = 12 * Math.log2(p);
    instStab(t, sfxBus, [48, 55, 60, 64, 67].map((m) => m + ms), { dur: 0.45, vol: 1.15 * v, bright: 0.95 });
    sfxRiser(t, 0.32, 180 * p, 1100 * p, v * 0.9, { toneVol: 0.22, noiseVol: 0.18 });
    instGong(t + 0.02, sfxBus, { freq: 54 * p, vol: 1.35 * v, decay: 2.1, bright: 0.75 });
    instSaron(t + 0.14, sfxBus, 84 + ms, { vol: 0.9 * v, decay: 0.45 });
    instSaron(t + 0.22, sfxBus, 88 + ms, { vol: 0.9 * v, decay: 0.45 });
    instSaron(t + 0.3, sfxBus, 91 + ms, { vol: 0.95 * v, decay: 0.55 });
    sfxNoise(t + 0.03, { dur: 0.55, vol: 0.16 * v, type: 'highpass', f0: 3600, a: 0.01 });
  },
  swing1(t, { v, p }) { sfxSwing(t, 900, 300, 0.17, 0.22 * v, p, 1.5); },
  swing2(t, { v, p }) { sfxSwing(t, 1250, 420, 0.15, 0.21 * v, p, 1.7); },
  swing3(t, { v, p }) { sfxSwing(t, 1700, 560, 0.13, 0.2 * v, p, 1.9); },
  hit1(t, { v, p }) { hitCore(t, v, p * 1.06, 150, 0.16, 1900); },
  hit2(t, { v, p }) { hitCore(t, v, p * 0.93, 128, 0.175, 2300); },
  hit3(t, { v, p }) { hitCore(t, v, p * 0.82, 108, 0.195, 1500); },
  hitHeavy(t, { v, p }) {
    const k = p * rnd(0.95, 1.05);
    sfxTone(t, { type: 'sine', f0: 130 * k, f1: 34 * k, dur: 0.5, vol: 0.85 * v, a: 0.003 });
    sfxTone(t, { type: 'triangle', f0: 90 * k, f1: 42 * k, dur: 0.32, vol: 0.35 * v, a: 0.003 });
    sfxNoise(t, { dur: 0.3, vol: 0.5 * v, type: 'lowpass', f0: 1600 * k, f1: 150, q: 1.2, a: 0.003 });
    sfxNoise(t, { dur: 0.09, vol: 0.32 * v, f0: 2800 * k, f1: 700, q: 0.8, a: 0.002 });
    sfxTone(t + 0.07, { type: 'sine', f0: 70 * k, f1: 30 * k, dur: 0.32, vol: 0.4 * v, a: 0.01 });
  },
  crit(t, { v, p }) {
    const k = p * rnd(0.96, 1.05);
    hitCore(t, v * 0.95, k, 158, 0.17, 2100);
    const base = 1850 * k;
    [1, 1.5, 2.0, 2.67].forEach((r, i) => sfxTone(t, { type: 'sine', f0: base * r, dur: 0.38 - i * 0.05, vol: 0.17 * v, a: 0.002 }));
    sfxNoise(t, { dur: 0.14, vol: 0.13 * v, type: 'highpass', f0: 4800, a: 0.002 });
    instSaron(t, sfxBus, 96 + 12 * Math.log2(p), { vol: 0.55 * v, decay: 0.4, bright: 1 });
  },
  block(t, { v, p }) {
    const k = p * rnd(0.95, 1.06);
    const fs = [610, 1010, 1630, 2290, 3100];
    const ds = [0.24, 0.2, 0.15, 0.11, 0.08];
    fs.forEach((f, i) => sfxTone(t, { type: i < 2 ? 'triangle' : 'sine', f0: f * k, dur: ds[i], vol: 0.15 * v, a: 0.0015 }));
    sfxNoise(t, { dur: 0.055, vol: 0.3 * v, f0: 2600 * k, q: 2.0, a: 0.001 });
    sfxTone(t, { type: 'sine', f0: 190 * k, f1: 95 * k, dur: 0.09, vol: 0.2 * v, a: 0.002 });
  },
  dash(t, { v, p }) {
    sfxNoise(t, { dur: 0.3, vol: 0.42 * v, f0: 1700 * p, f1: 360 * p, q: 1.3, a: 0.055 });
    sfxNoise(t, { dur: 0.26, vol: 0.22 * v, type: 'lowpass', f0: 520 * p, f1: 180, a: 0.04 });
  },
  jump(t, { v, p }) {
    sfxTone(t, { type: 'triangle', f0: 185 * p, f1: 590 * p, dur: 0.17, vol: 0.34 * v, a: 0.004 });
    sfxTone(t, { type: 'sine', f0: 92 * p, f1: 295 * p, dur: 0.17, vol: 0.2 * v, a: 0.004 });
    sfxNoise(t, { dur: 0.12, vol: 0.12 * v, f0: 900 * p, f1: 2600 * p, q: 1.0, a: 0.02 });
  },
  switch(t, { v, p }) {
    [520, 780, 1040, 1560].forEach((f, i) => sfxTone(t + i * 0.04, { type: 'sine', f0: f * p, f1: f * 1.45 * p, dur: 0.1, vol: 0.17 * v, a: 0.004 }));
    sfxNoise(t, { dur: 0.2, vol: 0.2 * v, f0: 1200 * p, f1: 4600 * p, q: 1.2, a: 0.05 });
    const i2 = t + 0.18;
    sfxTone(i2, { type: 'sine', f0: 150 * p, f1: 48 * p, dur: 0.26, vol: 0.55 * v, a: 0.002 });
    sfxNoise(i2, { dur: 0.08, vol: 0.3 * v, f0: 2200 * p, f1: 600, q: 0.8, a: 0.002 });
    instSaron(i2, sfxBus, 88 + 12 * Math.log2(p), { vol: 0.6 * v, decay: 0.3 });
  },
  ultReady(t, { v, p }) {
    [659, 880, 1109, 1319, 1760].forEach((f, i) => {
      const tt = t + i * 0.075;
      sfxTone(tt, { type: 'sine', f0: f * p, dur: 0.7, vol: 0.17 * v, a: 0.004 });
      sfxTone(tt, { type: 'triangle', f0: f * 1.005 * p, dur: 0.45, vol: 0.08 * v, a: 0.004 });
      sfxTone(tt, { type: 'sine', f0: f * 2.76 * p, dur: 0.2, vol: 0.05 * v, a: 0.002 });
    });
    sfxNoise(t + 0.1, { dur: 0.6, vol: 0.07 * v, type: 'highpass', f0: 5200, a: 0.15 });
    sfxTone(t, { type: 'sine', f0: 220 * p, f1: 440 * p, dur: 0.5, vol: 0.15 * v, a: 0.1 });
  },
  ultStart(t, { v, p }) {
    sfxRiser(t, 0.62, 70 * p, 620 * p, v, { toneVol: 0.3, noiseVol: 0.26, type: 'sawtooth' });
    const h = t + 0.6;
    instGong(h, sfxBus, { freq: 52 * p, vol: 1.5 * v, decay: 2.3, bright: 0.8 });
    instCrash(h, sfxBus, { vol: 1.1 * v, decay: 1.0 });
    sfxTone(h, { type: 'sine', f0: 105 * p, f1: 27 * p, dur: 0.65, vol: 0.75 * v, a: 0.003 });
    sfxNoise(h, { dur: 0.3, vol: 0.35 * v, type: 'lowpass', f0: 1600, f1: 120, a: 0.003 });
    instSaron(h + 0.02, sfxBus, 84, { vol: 0.8 * v, decay: 0.5 });
    instSaron(h + 0.1, sfxBus, 91, { vol: 0.8 * v, decay: 0.6 });
  },
  ultHit(t, { v, p }) {
    const k = p;
    sfxTone(t, { type: 'sine', f0: 100 * k, f1: 24 * k, dur: 0.95, vol: 0.95 * v, a: 0.003 });
    sfxNoise(t, { dur: 0.9, vol: 0.62 * v, type: 'lowpass', f0: 2600 * k, f1: 95, q: 0.9, a: 0.004 });
    sfxNoise(t, { dur: 0.38, vol: 0.5 * v, f0: 1900 * k, f1: 260, q: 0.7, a: 0.003 });
    sfxNoise(t, { dur: 0.28, vol: 0.24 * v, type: 'highpass', f0: 2800, a: 0.004 });
    sfxTone(t + 0.09, { type: 'sine', f0: 74 * k, f1: 26 * k, dur: 0.7, vol: 0.55 * v, a: 0.01 });
    sfxNoise(t + 0.22, { dur: 0.6, vol: 0.34 * v, type: 'lowpass', f0: 700, f1: 110, q: 0.8, a: 0.03 });
    [86, 91, 93, 98].forEach((m, i) => instSaron(t + 0.16 + i * 0.13, sfxBus, m, { vol: 0.5 * v, decay: 0.3, bright: 1 }));
    instGong(t + 0.02, sfxBus, { freq: 44 * k, vol: 1.0 * v, decay: 1.8, bright: 0.9 });
  },
  explosion(t, { v, p }) {
    const k = p * rnd(0.92, 1.08);
    sfxTone(t, { type: 'sine', f0: 125 * k, f1: 34 * k, dur: 0.52, vol: 0.72 * v, a: 0.003 });
    sfxNoise(t, { dur: 0.78, vol: 0.56 * v, type: 'lowpass', f0: 2400 * k, f1: 150, q: 0.9, a: 0.004 });
    sfxNoise(t, { dur: 0.24, vol: 0.4 * v, f0: 950 * k, f1: 190, q: 0.7, a: 0.003 });
    sfxNoise(t + 0.12, { dur: 0.5, vol: 0.22 * v, type: 'lowpass', f0: 520 * k, f1: 110, a: 0.03 });
  },
  shoot(t, { v, p }) {
    sfxTone(t, { type: 'sawtooth', f0: 390 * p, f1: 150 * p, dur: 0.095, vol: 0.26 * v, a: 0.002, lp: 1900 });
    sfxNoise(t, { dur: 0.07, vol: 0.28 * v, f0: 2700 * p, f1: 900 * p, q: 1.4, a: 0.002 });
    sfxNoise(t, { dur: 0.04, vol: 0.14 * v, type: 'highpass', f0: 3800 * p, a: 0.001 });
  },
  arrow(t, { v, p }) {
    sfxNoise(t, { dur: 0.21, vol: 0.3 * v, f0: 3600 * p, f1: 1350 * p, q: 3.2, a: 0.012 });
    sfxTone(t, { type: 'sine', f0: 2500 * p, f1: 1650 * p, dur: 0.19, vol: 0.11 * v, a: 0.012 });
    sfxNoise(t, { dur: 0.05, vol: 0.14 * v, type: 'highpass', f0: 4500 * p, a: 0.002 });
  },
  wave(t, { v, p }) {
    sfxNoise(t, { dur: 0.42, vol: 0.3 * v, f0: 360 * p, f1: 2000 * p, q: 1.3, a: 0.11 });
    sfxNoise(t + 0.2, { dur: 0.42, vol: 0.24 * v, f0: 2000 * p, f1: 480 * p, q: 1.3, a: 0.02 });
    sfxTone(t, { type: 'sine', f0: 190 * p, f1: 720 * p, dur: 0.42, vol: 0.14 * v, a: 0.08 });
    sfxTone(t + 0.18, { type: 'triangle', f0: 380 * p, f1: 1150 * p, dur: 0.4, vol: 0.1 * v, a: 0.05 });
  },
  enemyDie(t, { v, p }) {
    const k = p * rnd(0.9, 1.12);
    sfxTone(t, { type: 'sine', f0: 660 * k, f1: 125 * k, dur: 0.075, vol: 0.42 * v, a: 0.002 });
    sfxNoise(t + 0.01, { dur: 0.3, vol: 0.34 * v, type: 'lowpass', f0: 1700 * k, f1: 240, q: 0.8, a: 0.006 });
    sfxTone(t + 0.07, { type: 'sine', f0: 280 * k, f1: 520 * k, dur: 0.055, vol: 0.18 * v, a: 0.002 });
    sfxTone(t + 0.13, { type: 'sine', f0: 380 * k, f1: 720 * k, dur: 0.05, vol: 0.14 * v, a: 0.002 });
  },
  bossHit(t, { v, p }) {
    const k = p * rnd(0.94, 1.06);
    sfxTone(t, { type: 'sine', f0: 125 * k, f1: 36 * k, dur: 0.34, vol: 0.78 * v, a: 0.003 });
    sfxNoise(t, { dur: 0.2, vol: 0.4 * v, type: 'lowpass', f0: 680 * k, f1: 130, q: 1.0, a: 0.003 });
    sfxTone(t, { type: 'triangle', f0: 250 * k, f1: 88 * k, dur: 0.12, vol: 0.3 * v, a: 0.002 });
    sfxTone(t, { type: 'sine', f0: 300 * k, dur: 0.1, vol: 0.1 * v, a: 0.002 });
  },
  bossSlam(t, { v, p }) {
    const k = p;
    sfxNoise(t, { dur: 0.06, vol: 0.28 * v, type: 'highpass', f0: 2600, a: 0.001 });
    sfxTone(t, { type: 'sine', f0: 82 * k, f1: 24 * k, dur: 0.95, vol: 0.95 * v, a: 0.003 });
    sfxNoise(t, { dur: 0.85, vol: 0.6 * v, type: 'lowpass', f0: 1900 * k, f1: 65, q: 1.1, a: 0.004 });
    sfxNoise(t, { dur: 0.3, vol: 0.42 * v, f0: 720 * k, f1: 140, q: 0.7, a: 0.003 });
    sfxNoise(t + 0.06, { dur: 1.25, vol: 0.5 * v, type: 'lowpass', f0: 130, q: 0.6, a: 0.08 });
    sfxTone(t + 0.12, { type: 'sine', f0: 58 * k, f1: 28 * k, dur: 0.8, vol: 0.45 * v, a: 0.02 });
  },
  bossRoar(t, { v, p }) {
    const k = p * rnd(0.94, 1.06);
    growl(t, 1.05, 70 * k, 56 * k, v);
  },
  telegraph(t, { v, p }) {
    sfxTone(t, { type: 'square', f0: 930 * p, dur: 0.085, vol: 0.13 * v, a: 0.003, lp: 2400 });
    sfxTone(t + 0.13, { type: 'square', f0: 1180 * p, dur: 0.085, vol: 0.13 * v, a: 0.003, lp: 2600 });
  },
  coin(t, { v, p }) {
    const k = p * rnd(0.93, 1.1);
    sfxTone(t, { type: 'square', f0: 988 * k, dur: 0.07, vol: 0.13 * v, a: 0.002, lp: 4500 });
    sfxTone(t + 0.065, { type: 'square', f0: 1319 * k, dur: 0.42, vol: 0.13 * v, a: 0.002, lp: 5000 });
    sfxTone(t + 0.065, { type: 'sine', f0: 1319 * k, dur: 0.36, vol: 0.16 * v, a: 0.002 });
    sfxTone(t + 0.065, { type: 'sine', f0: 2637 * k, dur: 0.2, vol: 0.06 * v, a: 0.002 });
  },
  heal(t, { v, p }) {
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => {
      const tt = t + i * 0.062;
      sfxTone(tt, { type: 'triangle', f0: f * p, f1: f * 1.03 * p, dur: 0.13, vol: 0.1 * v, a: 0.008 });
      sfxTone(tt, { type: 'sine', f0: f * 2 * p, dur: 0.1, vol: 0.08 * v, a: 0.006 });
      sfxTone(tt, { type: 'sine', f0: f * 0.5 * p, f1: f * 0.7 * p, dur: 0.06, vol: 0.12 * v, a: 0.002 });
    });
    sfxNoise(t, { dur: 0.5, vol: 0.06 * v, type: 'highpass', f0: 5200, a: 0.15 });
  },
  pickup(t, { v, p }) {
    const k = p * rnd(0.95, 1.08);
    [1568, 2093, 2637].forEach((f, i) => sfxTone(t + i * 0.045, { type: 'sine', f0: f * k, dur: 0.17, vol: 0.14 * v, a: 0.002 }));
    sfxNoise(t, { dur: 0.16, vol: 0.06 * v, type: 'highpass', f0: 6000, a: 0.01 });
  },
  hurt(t, { v, p }) {
    const k = p * rnd(0.94, 1.06);
    sfxTone(t, { type: 'sawtooth', f0: 225 * k, f1: 85 * k, dur: 0.17, vol: 0.26 * v, a: 0.003, lp: 1250 });
    sfxTone(t, { type: 'square', f0: 238 * k, f1: 96 * k, dur: 0.14, vol: 0.14 * v, a: 0.003, lp: 900 });
    sfxNoise(t, { dur: 0.085, vol: 0.3 * v, f0: 620 * k, f1: 240, q: 0.8, a: 0.002 });
    sfxTone(t, { type: 'sine', f0: 135 * k, f1: 48 * k, dur: 0.22, vol: 0.46 * v, a: 0.003 });
  },
  heroDown(t, { v, p }) {
    const k = p;
    sfxTone(t, { type: 'sawtooth', f0: 520 * k, f1: 105 * k, dur: 0.95, vol: 0.22 * v, a: 0.01, lp: 1000 });
    sfxTone(t, { type: 'triangle', f0: 260 * k, f1: 52 * k, dur: 0.95, vol: 0.2 * v, a: 0.01 });
    sfxTone(t + 0.55, { type: 'sine', f0: 95 * k, f1: 38 * k, dur: 0.3, vol: 0.35 * v, a: 0.005 });
  },
  rankUp(t, { v, p }) {
    const ms = 12 * Math.log2(p);
    [76, 79, 84, 88].forEach((m, i) => instSaron(t + i * 0.07, sfxBus, m + ms, { vol: 0.85 * v, decay: 0.36, bright: 0.95 }));
    sfxNoise(t, { dur: 0.36, vol: 0.15 * v, f0: 900 * p, f1: 5200 * p, q: 1.0, a: 0.14 });
    sfxTone(t + 0.2, { type: 'sine', f0: 880 * p, f1: 1760 * p, dur: 0.32, vol: 0.13 * v, a: 0.01 });
  },
  bossDie(t, { v, p }) {
    const k = p;
    sfxTone(t, { type: 'sine', f0: 95 * k, f1: 24 * k, dur: 1.2, vol: 0.95 * v, a: 0.004 });
    sfxNoise(t, { dur: 1.15, vol: 0.6 * v, type: 'lowpass', f0: 2600 * k, f1: 90, q: 0.9, a: 0.005 });
    sfxNoise(t, { dur: 0.35, vol: 0.45 * v, f0: 2000 * k, f1: 300, q: 0.7, a: 0.003 });
    [0.24, 0.5, 0.8, 1.08].forEach((d, i) => {
      const kk = k * (1.08 - i * 0.09) * rnd(0.9, 1.1);
      const vv = v * (0.62 - i * 0.07);
      sfxTone(t + d, { type: 'sine', f0: 120 * kk, f1: 32 * kk, dur: 0.45, vol: 0.6 * vv, a: 0.004 });
      sfxNoise(t + d, { dur: 0.55, vol: 0.5 * vv, type: 'lowpass', f0: 1900 * kk, f1: 130, q: 0.8, a: 0.005 });
      sfxNoise(t + d, { dur: 0.2, vol: 0.3 * vv, f0: 1000 * kk, f1: 240, q: 0.8, a: 0.003 });
    });
    sfxNoise(t + 0.1, { dur: 2.0, vol: 0.45 * v, type: 'lowpass', f0: 120, q: 0.6, a: 0.15 });
    [84, 88, 91, 96, 100].forEach((m, i) => instSaron(t + 1.15 + i * 0.13, sfxBus, m, { vol: 0.55 * v, decay: 0.55, bright: 1 }));
    sfxNoise(t + 1.2, { dur: 0.8, vol: 0.1 * v, type: 'highpass', f0: 5200, a: 0.2 });
    instGong(t + 1.45, sfxBus, { freq: 46 * k, vol: 0.8 * v, decay: 1.6, bright: 0.6 });
  },
  gong(t, { v, p }) {
    instGong(t, sfxBus, { freq: 52 * p, vol: 1.45 * v, decay: 2.6, bright: 0.7 });
    instWash(t, sfxBus, { vol: 1.0 * v, decay: 2.0 });
  },
  victory(t, { v, p }) {
    const ms = 12 * Math.log2(p);
    instStab(t, sfxBus, [60, 64, 67, 72].map((m) => m + ms), { dur: 0.35, vol: 1.0 * v, bright: 0.9 });
    [72, 76, 79, 84, 88, 91].forEach((m, i) => instSaron(t + [0, 0.08, 0.16, 0.24, 0.38, 0.52][i], sfxBus, m + ms, { vol: 0.85 * v, decay: 0.48 - i * 0.02, bright: 0.95 }));
    instGong(t + 0.02, sfxBus, { freq: 54 * p, vol: 1.05 * v, decay: 2.0, bright: 0.75 });
    instCrash(t + 0.22, sfxBus, { vol: 0.9 * v, decay: 0.9 });
    instStab(t + 0.38, sfxBus, [65, 69, 72, 77].map((m) => m + ms), { dur: 0.5, vol: 0.85 * v, bright: 0.85 });
    instSaron(t + 0.66, sfxBus, 96 + ms, { vol: 0.8 * v, decay: 0.6, bright: 1 });
    instSaron(t + 0.74, sfxBus, 91 + ms, { vol: 0.6 * v, decay: 0.6 });
  },
  gameover(t, { v, p }) {
    const k = p;
    instGong(t, sfxBus, { freq: 44 * k, vol: 1.2 * v, decay: 2.6, bright: 0.45 });
    [62, 60, 57, 53].forEach((m, i) => {
      const tt = t + 0.18 + i * 0.32;
      instLead(tt, sfxBus, m + 12 * Math.log2(p), { dur: 0.42, vol: 0.5 * v, bright: 0.3 });
      sfxTone(tt, { type: 'triangle', f0: mtof(m - 12) * k, dur: 0.45, vol: 0.16 * v, a: 0.02, lp: 700 });
    });
    instGong(t + 1.25, sfxBus, { freq: 36 * k, vol: 1.0 * v, decay: 2.4, bright: 0.35 });
  },
  spawn(t, { v, p }) {
    const k = p;
    sfxNoise(t, { dur: 0.24, vol: 0.3 * v, f0: 260 * k, f1: 980 * k, q: 1.0, a: 0.05 });
    sfxNoise(t + 0.14, { dur: 0.3, vol: 0.26 * v, f0: 950 * k, f1: 210 * k, q: 0.9, a: 0.02 });
    sfxTone(t, { type: 'sine', f0: 165 * k, f1: 65 * k, dur: 0.24, vol: 0.4 * v, a: 0.008 });
    sfxTone(t + 0.18, { type: 'sine', f0: 420 * k, f1: 780 * k, dur: 0.07, vol: 0.1 * v, a: 0.004 });
  },
  lightning(t, { v, p }) {
    const k = p;
    sfxNoise(t, { dur: 0.075, vol: 0.55 * v, type: 'highpass', f0: 1800 * k, a: 0.001 });
    sfxNoise(t + 0.045, { dur: 0.13, vol: 0.42 * v, f0: 3200 * k, f1: 800, q: 1.0, a: 0.001 });
    sfxTone(t, { type: 'sawtooth', f0: 1800 * k, f1: 130 * k, dur: 0.13, vol: 0.2 * v, a: 0.001, lp: 3600 });
    sfxNoise(t + 0.04, { dur: 1.1, vol: 0.5 * v, type: 'lowpass', f0: 150, q: 0.6, a: 0.04 });
    sfxTone(t + 0.05, { type: 'sine', f0: 64 * k, f1: 34 * k, dur: 0.55, vol: 0.42 * v, a: 0.01 });
  },
  laserCharge(t, { v, p }) {
    const d = 0.7;
    sfxRiser(t, d, 110 * p, 880 * p, v, { toneVol: 0.24, noiseVol: 0.14, type: 'sawtooth' });
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(220 * p, t);
    o.frequency.exponentialRampToValueAtTime(1760 * p, t + d);
    const lp = mkFilter('lowpass', 2600, 2);
    const g = mkGain(0);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(pos(0.09 * v), t + d * 0.96);
    g.gain.linearRampToValueAtTime(0.0001, t + d + 0.03);
    o.connect(lp); lp.connect(g); g.connect(sfxBus);
    o.start(t); o.stop(t + d + 0.06);
  },
  laser(t, { v, p }) {
    const k = p * rnd(0.95, 1.05);
    sfxTone(t, { type: 'sawtooth', f0: 1450 * k, f1: 190 * k, dur: 0.3, vol: 0.32 * v, a: 0.002, lp: 3600 });
    sfxTone(t, { type: 'square', f0: 720 * k, f1: 130 * k, dur: 0.26, vol: 0.18 * v, a: 0.002, lp: 2200 });
    sfxNoise(t, { dur: 0.24, vol: 0.3 * v, f0: 3200 * k, f1: 800, q: 1.0, a: 0.002 });
    sfxTone(t, { type: 'sine', f0: 95 * k, f1: 52 * k, dur: 0.26, vol: 0.34 * v, a: 0.003 });
    sfxTone(t + 0.09, { type: 'sawtooth', f0: 980 * k, f1: 170 * k, dur: 0.2, vol: 0.2 * v, a: 0.002, lp: 2800 });
  },
};

// Throttling: shared gates for rapid repeats. Big one-shots are never gated.
const THR_GROUP = {
  hit1: 'hit', hit2: 'hit', hit3: 'hit', swing1: 'swing', swing2: 'swing', swing3: 'swing',
  shoot: 'proj', arrow: 'proj',
};
const THR_GATE = {
  hit: 28, swing: 26, coin: 40, block: 45, pickup: 35, uiHover: 22, uiClick: 25, uiBack: 30,
  telegraph: 80, proj: 40, enemyDie: 30, hurt: 60, crit: 45, explosion: 55, lightning: 80,
  spawn: 40, laser: 60, heal: 60, wave: 70, bossHit: 50, bossSlam: 130, dash: 50, jump: 50,
};
const lastPlayed = new Map();

// ---------------------------------------------------------------------------
// Pattern helpers + track composition
// ---------------------------------------------------------------------------
function D(s) {
  return Array.from(s, (c) => (c === 'X' ? 1 : c === 'x' ? 0.82 : c === 'o' ? 0.5 : c === '-' ? 0.3 : null));
}
// Sparse pattern: entries [step, value] or [step, ...values] (array slot).
function mk(len, entries) {
  const a = new Array(len).fill(null);
  for (const e of entries) a[e[0]] = e.length === 2 ? e[1] : e.slice(1);
  return a;
}
// Melodic line from bars of 16 slots: null = rest, number = degree, [deg, len, vel] = custom.
function nline(bars, len = 1.4, vel = 0.9) {
  const out = new Array(bars.length * 16).fill(null);
  for (let b = 0; b < bars.length; b++) {
    for (let i = 0; i < 16; i++) {
      const v = bars[b][i];
      if (v == null) continue;
      out[b * 16 + i] = Array.isArray(v) ? [v[0], v[1] == null ? len : v[1], v[2] == null ? vel : v[2]] : [v, len, vel];
    }
  }
  return out;
}

function makeHandlers(cfg) {
  const S = mkScale(cfg.scale, cfg.saronRoot == null ? 74 : cfg.saronRoot);
  const P = mkScale(cfg.scale, cfg.pekingRoot == null ? (cfg.saronRoot == null ? 74 : cfg.saronRoot) + 12 : cfg.pekingRoot);
  const B = mkScale(cfg.scale, cfg.bassRoot == null ? 38 : cfg.bassRoot);
  const T = mkScale(cfg.scale, cfg.stabRoot == null ? 50 : cfg.stabRoot);
  const Dp = mkScale(cfg.scale, cfg.padRoot == null ? 50 : cfg.padRoot);
  const A = mkScale(cfg.scale, cfg.arpRoot == null ? 45 : cfg.arpRoot);
  const Sl = mkScale(cfg.scale, cfg.sulingRoot == null ? 69 : cfg.sulingRoot);
  const Ld = mkScale(cfg.scale, cfg.leadRoot == null ? (cfg.saronRoot == null ? 74 : cfg.saronRoot) : cfg.leadRoot);
  const kO = cfg.kickOpts || {}, sO = cfg.snareOpts || {}, hO = cfg.hatOpts || {}, bO = cfg.bassOpts || {};
  return {
    kick: (t, o, v) => instKick(t, o, { vol: 0.72 * v, ...kO }),
    snare: (t, o, v) => instSnare(t, o, { vol: 0.88 * v, ...sO }),
    hat: (t, o, v) => instHat(t, o, { vol: 0.86 * v * (0.72 + 0.5 * intensity), ...hO }),
    ohat: (t, o, v) => instHat(t, o, { vol: 0.55 * v * (0.7 + 0.45 * intensity), open: true, ...hO }),
    kendang: (t, o, slot) => instKendang(t, o, slot[0], { vol: 0.85 * slot[1] }),
    gong: (t, o, v) => instGong(t, o, { vol: 0.78 * v, freq: cfg.gongFreq == null ? 51 : cfg.gongFreq, decay: cfg.gongDecay == null ? 2.5 : cfg.gongDecay, bright: 0.5 }),
    kempul: (t, o, v) => instGong(t, o, { vol: 0.55 * v, freq: cfg.kempulFreq == null ? 106 : cfg.kempulFreq, decay: 1.1, bright: 0.7 }),
    crash: (t, o, v) => instCrash(t, o, { vol: 0.5 * v, decay: 0.85 }),
    wash: (t, o, v) => instWash(t, o, { vol: v, decay: 1.9 }),
    bass: (t, o, slot, tr) => {
      const deg = slot[0], len = slot[1], vel = slot[2];
      instBass(t, o, B(deg), { dur: Math.max(0.06, len * tr.dur * (cfg.bassGate == null ? 0.92 : cfg.bassGate)), vol: vel * (cfg.bassVol == null ? 0.92 : cfg.bassVol), ...bO });
    },
    sub: (t, o, slot, tr) => {
      const deg = slot[0], len = slot[1], vel = slot[2];
      instDrone(t, o, B(deg), { dur: len * tr.dur, vol: vel });
    },
    arp: (t, o, slot, tr) => {
      const deg = slot[0], len = slot[1], vel = slot[2];
      instArp(t, o, A(deg), { dur: Math.max(0.07, len * tr.dur * 1.1), vol: vel * 0.66, bright: cfg.arpBright == null ? 0.55 : cfg.arpBright });
    },
    saron: (t, o, slot) => {
      const ns = Array.isArray(slot) ? slot : [slot];
      const base = (cfg.saronVol == null ? 0.85 : cfg.saronVol) * (ns.length > 1 ? 0.62 : 1);
      for (const d of ns) instSaron(t, o, S(d), { vol: base, decay: cfg.saronDecay == null ? 0.27 : cfg.saronDecay, bright: cfg.saronBright == null ? 0.85 : cfg.saronBright });
    },
    peking: (t, o, slot) => {
      const ns = Array.isArray(slot) ? slot : [slot];
      const base = (cfg.pekingVol == null ? 0.42 : cfg.pekingVol) * (0.75 + 0.4 * intensity);
      for (const d of ns) instSaron(t, o, P(d), { vol: base, decay: cfg.pekingDecay == null ? 0.13 : cfg.pekingDecay, bright: 0.8 });
    },
    lead: (t, o, slot, tr) => {
      const ns = Array.isArray(slot) ? slot : [slot];
      for (const d of ns) instLead(t, o, Ld(d), { dur: tr.dur * 1.7, vol: cfg.leadVol == null ? 0.6 : cfg.leadVol, bright: cfg.leadBright == null ? 0.55 : cfg.leadBright });
    },
    stab: (t, o, slot, tr) => {
      instStab(t, o, slot.map((d) => T(d)), { dur: (cfg.stabDur == null ? 1.6 : cfg.stabDur) * tr.dur, vol: cfg.stabVol == null ? 0.8 : cfg.stabVol, bright: cfg.stabBright == null ? 0.7 : cfg.stabBright });
    },
    pad: (t, o, slot, tr) => {
      const lead = cfg.padLead == null ? 0.25 : cfg.padLead;
      instPad(t, o, slot.notes.map((d) => Dp(d)), {
        dur: Math.max(0.35, slot.len * tr.dur - lead),
        vol: (slot.vel == null ? 1 : slot.vel) * (cfg.padVol == null ? 0.75 : cfg.padVol),
        cutoff: cfg.padCutoff == null ? 950 : cfg.padCutoff,
        attack: cfg.padAttack == null ? 0.4 : cfg.padAttack,
        release: cfg.padRelease == null ? 0.8 : cfg.padRelease,
        kind: cfg.padKind == null ? 'warm' : cfg.padKind,
      });
    },
    suling: (t, o, slot, tr) => {
      const deg = slot[0], len = slot[1], vel = slot[2];
      instSuling(t, o, Sl(deg), { dur: Math.max(0.12, len * tr.dur * 0.94), vol: vel * (cfg.sulingVol == null ? 0.75 : cfg.sulingVol) });
    },
    metal: (t, o, v, tr, step) => instMetal(t, o, {
      freq: (step % 4 < 2 ? 880 : 1120) * (cfg.metalMul == null ? 1 : cfg.metalMul) * rnd(0.98, 1.02),
      vol: v * (cfg.metalVol == null ? 0.62 : cfg.metalVol),
      decay: 0.11,
    }),
  };
}

function buildTracks() {
  const T = {};
  const SL = [0, 2.2, 4.9, 7.1, 9.2];          // slendro-ish (5 tone, stretched octave)
  const PHR = [0, 1.2, 3.3, 5.1, 7.0, 8.2, 10.1]; // dark pelog / phrygian
  const HM = [0, 2, 3, 5, 7, 8, 11];          // harmonic minor (tense, epic)
  const BS = [0, 1, 3, 5, 6, 8, 10];          // boss scale (phrygian + tritone color)
  const MP = [0, 2, 4, 7, 9];                 // major pentatonic

  // ---------------- MENU : "Prelude of the Archipelago" (100 BPM, 9.6s loop) ----------------
  {
    const h = makeHandlers({
      scale: SL, saronRoot: 69, bassRoot: 33, stabRoot: 57, padRoot: 57, sulingRoot: 69,
      kickOpts: { decay: 0.3, pitch: 0.95 }, hatOpts: { pitch: 0.9 },
      saronVol: 0.8, saronDecay: 0.5, saronBright: 0.75,
      padVol: 0.98, padCutoff: 980, padAttack: 0.6, padRelease: 1.0, padLead: 0.6,
      sulingVol: 0.92, gongFreq: 57, gongDecay: 2.6, kempulFreq: 112,
    });
    T.menu = {
      bpm: 100, steps: 64, h,
      patterns: {
        gong: mk(64, [[0, 0.82], [32, 0.72]]),
        kempul: mk(64, [[16, 0.5], [48, 0.5]]),
        wash: mk(64, [[0, 0.55], [32, 0.6]]),
        pad: mk(64, [
          [0, { notes: [0, 3], len: 16 }], [16, { notes: [0, 2, 3], len: 16 }],
          [32, { notes: [1, 4], len: 16 }], [48, { notes: [0, 3, 5], len: 16 }],
        ]),
        sub: mk(64, [[0, [0, 16, 0.5]], [16, [0, 16, 0.52]], [32, [1, 16, 0.46]], [48, [0, 16, 0.6]]]),
        kendang: mk(64, [
          [0, 'd', 0.85], [8, 'h', 0.5], [12, 't', 0.45], [14, 'h', 0.45],
          [16, 'd', 0.8], [22, 't', 0.45], [24, 'h', 0.5], [28, 't', 0.45], [30, 't', 0.4],
          [32, 'd', 0.85], [40, 'h', 0.5], [44, 't', 0.45], [46, 'h', 0.45],
          [48, 'd', 0.8], [52, 't', 0.45], [54, 'h', 0.5], [56, 'h', 0.55], [58, 't', 0.45], [60, 'd', 0.7], [62, 't', 0.5],
        ]),
        saron: mk(64, [
          [20, 2], [23, 3], [26, 4], [30, 3],
          [36, 4], [39, 3], [42, 2], [45, 1],
          [50, 2], [53, 3], [56, 2], [60, 0],
        ]),
        suling: mk(64, [
          [8, [0, 4, 0.9]], [12, [1, 2, 0.85]], [14, [2, 2, 0.9]],
          [16, [3, 4, 0.95]], [20, [4, 2, 0.95]], [22, [3, 2, 0.85]], [24, [2, 4, 0.9]], [28, [1, 4, 0.85]],
          [32, [0, 2, 0.85]], [34, [1, 2, 0.85]], [36, [2, 4, 0.9]], [40, [4, 2, 0.95]], [42, [3, 2, 0.9]], [44, [2, 4, 0.88]],
          [48, [3, 6, 0.95]], [54, [2, 2, 0.85]], [56, [1, 2, 0.8]], [58, [0, 6, 0.85]],
        ]),
      },
    };
  }

  // ---------------- STAGE 1 : "Gebrak Pasar" (138 BPM, 6.96s loop) ----------------
  {
    const h = makeHandlers({
      scale: SL, saronRoot: 74, pekingRoot: 86, bassRoot: 38, stabRoot: 62, padRoot: 50,
      kickOpts: { pitch: 1.0, decay: 0.26 }, bassOpts: { bright: 0.62, dist: 0.55, sub: 0.36 },
      bassVol: 0.84, saronVol: 0.96, pekingVol: 0.48, stabVol: 0.8, padVol: 0.6, padCutoff: 1050,
      gongFreq: 52, kempulFreq: 108,
    });
    const pkBar = [0, null, 1, 0, 2, null, 1, 0, 0, null, 1, 0, 2, 1, 0, null];
    T.stage1 = {
      bpm: 138, steps: 64, h,
      patterns: {
        kick: [...D('X.....x.x..x....'), ...D('X..x..x...x..x..'), ...D('X.....x.x..x....'), ...D('X..x..x...x.x.x.')],
        snare: [...D('....X.......X...'), ...D('....X..o....X...'), ...D('....X.......X...'), ...D('....X..o....X.ox')],
        hat: [...D('XoxoxoxoXoxoxoxo'), ...D('XoxoxoxoXoxoxoxo'), ...D('XoxoxoxoXoxoxoxo'), ...D('XoxoxoxoXoxoxoxo')],
        ohat: [...D('......x.......x.'), ...D('......x.......x.'), ...D('......x.......x.'), ...D('......x.....x.x.')],
        crash: mk(64, [[0, 0.55], [32, 0.5]]),
        gong: mk(64, [[0, 0.85], [32, 0.8]]),
        kempul: mk(64, [[16, 0.55], [48, 0.55]]),
        kendang: mk(64, [
          [2, 't', 0.5], [3, 'd', 0.65], [7, 't', 0.5], [10, 'd', 0.6], [11, 't', 0.45], [15, 't', 0.55],
          [18, 't', 0.5], [19, 'd', 0.65], [23, 't', 0.5], [26, 'd', 0.6], [27, 't', 0.45], [30, 'd', 0.7], [31, 't', 0.5],
          [34, 't', 0.5], [35, 'd', 0.65], [39, 't', 0.5], [42, 'd', 0.6], [43, 't', 0.45], [47, 't', 0.55],
          [50, 't', 0.5], [51, 'd', 0.65], [55, 't', 0.5], [58, 'd', 0.65], [59, 't', 0.6], [60, 't', 0.75], [61, 't', 0.8], [62, 'd', 0.9], [63, 't', 0.75],
        ]),
        bass: nline([
          [0, null, 0, 0, null, 0, null, 3, 0, null, 0, 0, null, 2, 0, 1],
          [0, null, 0, 0, null, 0, null, 3, 0, null, 0, 0, null, 0, 4, 3],
          [2, null, 2, 2, null, 2, null, 5, 2, null, 2, 2, null, 4, 2, 3],
          [3, null, 3, 3, null, 3, null, 5, 4, null, 4, 4, null, 2, 1, 0],
        ], 1.5, 0.9),
        saron: mk(64, [
          // Riff A
          [0, 0], [2, 1], [3, 2], [4, 3], [6, 2], [7, 1], [8, 0], [10, -1], [11, 0], [12, 1], [14, 2], [15, 1],
          [16, 0], [18, 1], [19, 2], [20, 3], [22, 4], [23, 3], [24, 2], [25, 1], [26, 0], [27, 1], [28, 2], [30, 0],
          // Riff B
          [32, 3], [34, 4], [35, 3], [36, 2], [38, 1], [39, 2], [40, 3], [42, 4], [43, 3], [44, 2], [45, 1], [46, 0],
          [48, 1], [49, 2], [50, 3], [52, 4], [53, 3], [54, 2], [55, 1], [56, 0], [58, 2], [59, 1], [60, 0],
        ]),
        peking: [...pkBar, ...pkBar, ...pkBar, ...[0, null, 1, 0, 2, null, 1, 0, 0, 1, 2, 1, 3, 2, 1, 0]],
        stab: mk(64, [
          [0, [0, 2, 3]], [6, [0, 2, 3]], [20, [0, 2, 3]], [28, [0, 3, 5]],
          [32, [2, 4, 5]], [38, [2, 4, 5]], [48, [3, 5, 6]], [54, [3, 5, 6]], [60, [2, 4, 5]],
        ]),
        pad: mk(64, [
          [0, { notes: [0, 3], len: 16 }], [16, { notes: [0, 3], len: 16 }],
          [32, { notes: [2, 5], len: 16 }], [48, { notes: [3, 5, 6], len: 16 }],
        ]),
      },
    };
  }

  // ---------------- STAGE 2 : "Pelabuhan Gelap" (144 BPM, 6.67s loop) ----------------
  {
    const h = makeHandlers({
      scale: PHR, saronRoot: 64, pekingRoot: 76, bassRoot: 40, stabRoot: 64, padRoot: 52,
      kickOpts: { pitch: 0.94, decay: 0.3 }, snareOpts: { pitch: 0.92 }, hatOpts: { pitch: 1.08 },
      bassOpts: { bright: 0.54, dist: 0.9, sub: 0.28 }, bassVol: 0.88,
      saronVol: 0.96, saronBright: 0.75, saronDecay: 0.25, pekingVol: 0.48,
      stabVol: 0.8, stabBright: 0.6, padVol: 0.66, padCutoff: 980,
      gongFreq: 49, kempulFreq: 98, metalVol: 0.72,
    });
    const pkBar = [3, null, 3, 4, 5, null, 4, 3, 3, null, 3, 4, 5, 4, 3, 4];
    T.stage2 = {
      bpm: 144, steps: 64, h,
      patterns: {
        kick: [...D('X..x..X.x.X..x..'), ...D('X..x..X...x.X.x.'), ...D('X..x..X.x.X..x..'), ...D('X..x..X.x.X..x.x')],
        snare: [...D('....X.......X...'), ...D('....X..o....X...'), ...D('....X.......X...'), ...D('....X..o....X.xx')],
        hat: [...D('xoxoxoxoxoxoxoxo'), ...D('xoxoxoxoxoxoxoxo'), ...D('xoxoxoxoxoxoxoxo'), ...D('xoxoxoxoxoxoxoxo')],
        ohat: mk(64, [[14, 0.6], [30, 0.6], [46, 0.65], [62, 0.6]]),
        crash: mk(64, [[0, 0.5], [32, 0.45]]),
        gong: mk(64, [[0, 0.88], [32, 0.82]]),
        kempul: mk(64, [[16, 0.55], [48, 0.55]]),
        metal: [...D('..x...x...x...x.'), ...D('..x...x...x...x.'), ...D('..x...x...x...x.'), ...D('..x...x...x.x.x.')],
        kendang: mk(64, [
          [1, 't', 0.45], [2, 'h', 0.55], [5, 't', 0.55], [7, 'd', 0.75], [10, 't', 0.5], [11, 'h', 0.55], [14, 't', 0.55],
          [17, 't', 0.45], [18, 'h', 0.55], [21, 't', 0.55], [23, 'd', 0.75], [26, 't', 0.5], [28, 'd', 0.6], [29, 't', 0.5], [30, 'h', 0.6],
          [33, 't', 0.45], [34, 'h', 0.55], [37, 't', 0.55], [39, 'd', 0.75], [42, 't', 0.5], [43, 'h', 0.55], [46, 't', 0.55],
          [49, 't', 0.45], [50, 'h', 0.55], [53, 't', 0.55], [55, 'd', 0.75], [58, 't', 0.5], [60, 't', 0.65], [61, 't', 0.7], [62, 'd', 0.85], [63, 't', 0.7],
        ]),
        bass: nline([
          [0, null, 0, 0, 0, null, 0, 1, 0, null, 0, 0, 0, null, 0, 1],
          [0, null, 0, 0, 0, null, 0, 1, 0, null, 0, 3, 0, 1, 0, 3],
          [1, null, 1, 1, 1, null, 1, 2, 1, null, 1, 1, 1, null, 1, 2],
          [0, null, 0, 0, 0, null, 0, 1, 0, null, 0, 0, 6, null, 6, 5],
        ], 1.15, 0.9),
        saron: mk(64, [
          [0, [7, 9]], [2, 7], [3, 9], [4, 8], [6, 7], [8, 6], [10, 7], [11, 8], [12, 7], [14, 7],
          [16, [7, 9]], [18, 7], [19, 9], [20, 10], [22, 9], [24, 8], [26, 9], [27, 10], [28, 9], [30, 8], [31, 7],
          [32, [9, 11]], [34, 10], [35, 9], [36, 8], [38, 7], [40, 9], [42, 10], [43, 9], [44, 8], [45, 7], [46, 6],
          [48, [7, 9]], [50, 8], [51, 7], [52, 6], [54, 5], [56, 7], [57, 8], [58, 9], [60, 10], [61, 9], [62, 8],
        ]),
        peking: [...pkBar, ...pkBar, ...pkBar, ...[3, null, 3, 4, 5, null, 4, 3, 6, 5, 4, 3, 4, 5, 6, 7]],
        stab: mk(64, [
          [0, [0, 2, 3]], [6, [0, 2, 3]], [11, [0, 2, 3]], [20, [0, 2, 3]], [27, [0, 2, 4]],
          [32, [1, 3, 5]], [38, [1, 3, 5]], [43, [1, 3, 5]], [52, [0, 2, 3]], [58, [0, 2, 6]],
        ]),
        pad: mk(64, [
          [0, { notes: [0, 2, 3], len: 16 }], [16, { notes: [0, 2, 3], len: 16 }],
          [32, { notes: [1, 3, 5], len: 16 }], [48, { notes: [0, 2, 6], len: 16 }],
        ]),
      },
    };
  }

  // ---------------- STAGE 3 : "Menara Terakhir" (150 BPM, 6.4s loop) ----------------
  {
    const h = makeHandlers({
      scale: HM, saronRoot: 69, pekingRoot: 81, bassRoot: 45, stabRoot: 57, padRoot: 57, arpRoot: 45,
      kickOpts: { pitch: 1.02, decay: 0.29, click: 0.65 },
      bassOpts: { bright: 0.6, dist: 0.7, sub: 0.28 }, bassVol: 0.92,
      saronVol: 0.92, saronDecay: 0.24, pekingVol: 0.46,
      stabVol: 0.84, padVol: 0.62, padCutoff: 1350, padKind: 'choir', padAttack: 0.3, padRelease: 0.7,
      arpBright: 0.58, gongFreq: 50, gongDecay: 2.6, kempulFreq: 104,
    });
    // Rising arpeggio over i - VI - III+ - V (Am - F - C+ - E)
    const roots3 = [0, 5, 2, 4];
    const shape = [7, 9, 11, 14, 12, 14, 16, 18, 7, 9, 11, 14, 16, 18, 19, 21];
    const arp = new Array(64).fill(null);
    for (let b = 0; b < 4; b++) {
      for (let i = 0; i < 16; i++) arp[b * 16 + i] = [roots3[b] + shape[i], 1, 0.5 + 0.03 * i];
    }
    const pkBar = [0, null, 2, 1, 0, null, 4, 2, 0, null, 2, 1, 3, 2, 1, 2];
    T.stage3 = {
      bpm: 150, steps: 64, h,
      patterns: {
        kick: [...D('X..xX...X..xX...'), ...D('X..xX...X..xX.x.'), ...D('X..xX...X..xX...'), ...D('X..xX...X.x.X.x.')],
        snare: [...D('....X.......X...'), ...D('....X.......X.o.'), ...D('....X.......X...'), ...D('....X..o....X.xx')],
        hat: [...D('X.x.X.x.X.x.X.x.'), ...D('X.x.X.x.X.x.X.x.'), ...D('X.x.X.x.X.x.X.x.'), ...D('X.x.X.x.X.x.X.x.')],
        ohat: [...D('..x...x...x...x.'), ...D('..x...x...x...x.'), ...D('..x...x...x...x.'), ...D('..x...x...x.x.x.')],
        crash: mk(64, [[0, 0.55], [32, 0.5]]),
        gong: mk(64, [[0, 0.92], [32, 0.86]]),
        kempul: mk(64, [[16, 0.5], [24, 0.55], [48, 0.5], [56, 0.6]]),
        kendang: mk(64, [
          [2, 't', 0.45], [6, 't', 0.45], [10, 'd', 0.6], [14, 't', 0.45],
          [18, 't', 0.45], [22, 't', 0.45], [26, 'd', 0.6], [30, 't', 0.5],
          [34, 't', 0.45], [38, 't', 0.45], [42, 'd', 0.6], [46, 't', 0.45],
          [50, 't', 0.45], [54, 't', 0.45], [58, 'd', 0.65], [60, 't', 0.65], [61, 't', 0.7], [62, 'd', 0.8], [63, 't', 0.7],
        ]),
        bass: nline([
          [0, null, 0, 0, null, 0, 0, null, 0, null, 0, 0, null, 0, 0, 4],
          [5, null, 5, 5, null, 5, 5, null, 5, null, 5, 5, null, 5, 5, 7],
          [2, null, 2, 2, null, 2, 2, null, 2, null, 2, 2, null, 2, 2, 5],
          [4, null, 4, 4, null, 4, 4, null, 4, null, 4, 4, null, 4, 6, 7],
        ], 1.15, 0.92),
        arp,
        saron: mk(64, [
          [0, 7], [2, 7], [3, 9], [4, 8], [6, 7], [8, 4], [10, 5], [12, 7],
          [16, 9], [18, 9], [19, 10], [20, 9], [22, 8], [24, 7], [26, 8], [28, 6],
          [32, 7], [34, 7], [35, 9], [36, 8], [38, 7], [40, 4], [42, 5], [44, 6], [46, 7],
          [48, 8], [50, 9], [52, 10], [54, 9], [56, 8], [57, 7], [58, 6], [60, 7],
        ]),
        peking: [...pkBar, ...pkBar, ...pkBar, ...[0, null, 2, 1, 0, null, 4, 2, 3, 2, 1, 0, 2, 3, 4, 5]],
        stab: mk(64, [
          [0, [0, 2, 4]], [8, [0, 2, 4]], [20, [5, 7, 9]], [28, [5, 7, 9]],
          [32, [2, 4, 6]], [40, [2, 4, 6]], [48, [4, 6, 8]], [56, [4, 6, 8]], [60, [6, 8, 10]],
        ]),
        pad: mk(64, [
          [0, { notes: [0, 2, 4, 7], len: 16 }], [16, { notes: [5, 7, 9, 12], len: 16 }],
          [32, { notes: [2, 4, 6, 9], len: 16 }], [48, { notes: [4, 6, 8, 11], len: 16 }],
        ]),
      },
    };
  }

  // ---------------- BOSS : "Raja Koruptor" (160 BPM, 6.0s loop) ----------------
  {
    const h = makeHandlers({
      scale: BS, saronRoot: 74, leadRoot: 62, pekingRoot: 74, bassRoot: 38, stabRoot: 50, padRoot: 50,
      kickOpts: { pitch: 1.04, decay: 0.24, click: 0.7 }, snareOpts: { pitch: 1.04 }, hatOpts: { pitch: 1.12 },
      bassOpts: { bright: 0.58, dist: 1.0, sub: 0.34, type: 'sawtooth' }, bassVol: 0.95, bassGate: 0.82,
      saronVol: 0.95, saronDecay: 0.21, saronBright: 0.8, leadVol: 0.7, leadBright: 0.6,
      pekingVol: 0.46, pekingDecay: 0.105, stabVol: 0.86, stabDur: 1.2,
      padVol: 0.62, padCutoff: 820, padKind: 'choir', padAttack: 0.25, padRelease: 0.6,
      gongFreq: 50, gongDecay: 2.4, kempulFreq: 102,
    });
    const riff = mk(64, [
      [0, 7], [2, 7], [3, 8], [4, 7], [6, 6], [8, 7], [10, 7], [11, 8], [12, 9], [14, 8],
      [16, 7], [18, 7], [19, 8], [20, 7], [22, 6], [24, 10], [26, 9], [27, 8], [28, 7], [30, 6],
      [32, 7], [34, 7], [35, 8], [36, 7], [38, 6], [40, 7], [42, 7], [43, 8], [44, 7], [45, 6], [46, 4],
      [48, 5], [50, 6], [52, 7], [53, 8], [54, 7], [56, 6], [58, 8], [60, 9], [61, 8], [62, 7],
    ]);
    const pkBar = [7, null, 7, 8, 7, null, 6, 7, 7, null, 7, 8, 9, null, 8, 6];
    T.boss = {
      bpm: 160, steps: 64, h,
      patterns: {
        kick: [...D('X.x.X.x.X.x.X.xx'), ...D('X.x.X.x.X.x.Xx.x'), ...D('X.x.X.x.X.x.X.xx'), ...D('X.x.X.x.X.x.Xxxx')],
        snare: [...D('....X.......X...'), ...D('....X..o....X.o.'), ...D('....X.......X...'), ...D('....X..o....X.xx')],
        hat: [...D('xoxoxoxoxoxoxoxo'), ...D('xoxoxoxoxoxoxoxo'), ...D('xoxoxoxoxoxoxoxo'), ...D('xoxoxoxoxoxoxoxo')],
        ohat: [...D('..x...x...x...x.'), ...D('..x...x...x...x.'), ...D('..x...x...x...x.'), ...D('..x...x...x.x.x.')],
        crash: mk(64, [[0, 0.6], [32, 0.55], [56, 0.5]]),
        gong: mk(64, [[0, 0.95], [32, 0.9], [56, 0.65]]),
        kempul: mk(64, [[16, 0.55], [24, 0.45], [40, 0.45], [48, 0.6]]),
        kendang: mk(64, [
          [2, 't', 0.5], [3, 'h', 0.55], [6, 't', 0.5], [7, 'd', 0.7], [10, 't', 0.5], [11, 'h', 0.55], [14, 't', 0.55], [15, 'd', 0.7],
          [18, 't', 0.5], [19, 'h', 0.55], [22, 't', 0.5], [23, 'd', 0.7], [26, 't', 0.5], [28, 'h', 0.6], [29, 'h', 0.6], [30, 'd', 0.75], [31, 't', 0.6],
          [34, 't', 0.5], [35, 'h', 0.55], [38, 't', 0.5], [39, 'd', 0.7], [42, 't', 0.5], [43, 'h', 0.55], [46, 't', 0.55], [47, 'd', 0.7],
          [50, 't', 0.5], [51, 'h', 0.55], [54, 't', 0.5], [55, 'd', 0.7], [58, 't', 0.55], [60, 't', 0.7], [61, 't', 0.75], [62, 'd', 0.9], [63, 't', 0.75],
        ]),
        bass: nline([
          [0, null, 0, 0, 0, null, 0, 0, 0, null, 0, 0, 0, 0, 4, 0],
          [1, null, 1, 1, 1, null, 1, 1, 0, null, 0, 0, 0, 0, 1, 0],
          [0, null, 0, 0, 0, null, 0, 0, 0, null, 0, 0, 0, 5, 4, 3],
          [6, null, 6, 6, 6, null, 6, 6, 1, null, 1, 1, 0, null, 0, 0],
        ], 1.0, 0.95),
        lead: riff,
        saron: riff,
        peking: [...pkBar, ...pkBar, ...pkBar, ...[7, null, 7, 8, 7, null, 6, 7, 9, null, 8, 7, 8, 7, 6, 4]],
        stab: mk(64, [
          [0, [0, 3, 7]], [6, [0, 3, 7]], [14, [0, 3, 7]], [20, [0, 3, 7]], [22, [0, 4, 7]], [30, [0, 4, 7]],
          [32, [0, 3, 7]], [38, [0, 3, 7]], [46, [0, 4, 7]], [52, [0, 4, 7]], [54, [0, 4, 7]], [60, [0, 4, 7]], [62, [0, 4, 7]],
        ]),
        pad: mk(64, [
          [0, { notes: [0, 2, 7], len: 16 }], [16, { notes: [1, 3, 8], len: 16 }],
          [32, { notes: [0, 2, 7], len: 16 }], [48, { notes: [0, 2, 7], len: 8 }], [56, { notes: [1, 3, 8], len: 8 }],
        ]),
      },
    };
  }

  // ---------------- VICTORY : "Kemenangan" (120 BPM, 8.0s loop) ----------------
  {
    const h = makeHandlers({
      scale: MP, saronRoot: 72, pekingRoot: 84, bassRoot: 36, stabRoot: 60, padRoot: 60,
      kickOpts: { pitch: 1.0, decay: 0.25 }, hatOpts: { pitch: 1.0 },
      bassOpts: { bright: 0.68, dist: 0.45, sub: 0.24 }, bassVol: 0.72,
      saronVol: 0.98, saronDecay: 0.3, saronBright: 0.95, pekingVol: 0.48,
      stabVol: 0.86, stabBright: 0.85, padVol: 0.64, padCutoff: 1250,
      gongFreq: 54, gongDecay: 2.3, kempulFreq: 112,
    });
    const pkBar = [0, null, 1, 2, 0, null, 3, 2, 0, null, 1, 2, 3, 2, 1, 0];
    T.victory = {
      bpm: 120, steps: 64, h,
      patterns: {
        kick: [...D('X...X...X...X...'), ...D('X...X...X..xX...'), ...D('X...X...X...X...'), ...D('X...X...X...X.x.')],
        snare: [...D('....X.......X...'), ...D('....X.......X..o'), ...D('....X.......X...'), ...D('....X...o.o.XxXX')],
        hat: [...D('XoxoxoxoXoxoxoxo'), ...D('XoxoxoxoXoxoxoxo'), ...D('XoxoxoxoXoxoxoxo'), ...D('XoxoxoxoXoxoxoxo')],
        ohat: [...D('..x...x...x...x.'), ...D('..x...x...x...x.'), ...D('..x...x...x...x.'), ...D('..x...x...x.x.x.')],
        crash: mk(64, [[0, 0.55], [32, 0.5], [48, 0.5]]),
        gong: mk(64, [[0, 0.9], [32, 0.82], [48, 0.68]]),
        kempul: mk(64, [[16, 0.5], [24, 0.35], [40, 0.45], [56, 0.55]]),
        kendang: mk(64, [
          [6, 't', 0.45], [14, 't', 0.45],
          [22, 't', 0.45], [28, 'h', 0.55], [29, 'h', 0.55], [30, 'd', 0.7], [31, 't', 0.55],
          [38, 't', 0.45], [46, 't', 0.45],
          [54, 't', 0.5], [56, 't', 0.6], [58, 't', 0.65], [60, 'd', 0.8], [61, 'd', 0.75], [62, 't', 0.7], [63, 't', 0.75],
        ]),
        bass: nline([
          [0, null, 0, null, 0, null, 0, 0, 0, null, 0, null, 0, 0, 3, 0],
          [0, null, 0, null, 0, null, 0, 0, 0, null, 0, null, 0, 2, 3, 4],
          [3, null, 3, null, 3, null, 3, 3, 3, null, 3, null, 3, 4, 5, 4],
          [0, null, 0, null, 0, null, 0, 0, 0, null, 0, null, 0, 4, 3, 0],
        ], 1.5, 0.85),
        saron: mk(64, [
          [0, 0], [2, 2], [3, 3], [5, 4], [6, 3], [7, 2], [8, 0], [10, 2], [11, 3], [13, 4], [14, 3],
          [16, 4], [18, 5], [19, 4], [20, 3], [22, 4], [24, 3], [26, 2], [27, 3], [28, 4], [30, 3],
          [32, 5], [34, 4], [35, 5], [36, 6], [38, 5], [40, 4], [42, 3], [43, 4], [44, 5], [46, 6], [47, 5],
          [48, 7], [50, 6], [51, 5], [52, 4], [53, 3], [54, 2], [56, 3], [57, 4], [58, 5],
        ]),
        peking: [...pkBar, ...pkBar, ...pkBar, ...[0, null, 1, 2, 0, null, 3, 2, 0, 1, 2, 3, 2, 1, 0, null]],
        stab: mk(64, [
          [0, [0, 2, 3]], [6, [0, 2, 3]], [20, [0, 2, 3]], [28, [0, 2, 3]],
          [32, [3, 5, 6]], [38, [3, 5, 6]], [48, [0, 2, 3]], [54, [0, 2, 3]], [60, [0, 2, 3]],
        ]),
        pad: mk(64, [
          [0, { notes: [0, 2, 3], len: 16 }], [16, { notes: [0, 2, 3], len: 16 }],
          [32, { notes: [3, 5, 6], len: 16 }], [48, { notes: [0, 2, 3, 5], len: 16 }],
        ]),
      },
    };
  }

  return T;
}

let _tracks = null;
function tracks() {
  if (!_tracks) _tracks = buildTracks();
  return _tracks;
}

// ---------------------------------------------------------------------------
// Master chain / lifecycle
// ---------------------------------------------------------------------------
function musicCutoff() {
  return 1500 + intensity * 5200;
}

function loadMuted() {
  if (mutedLoaded) return;
  mutedLoaded = true;
  try {
    const s = localStorage.getItem(STORAGE_KEY);
    if (s === '1') muted = true;
    else if (s === '0') muted = false;
  } catch (e) { /* storage unavailable */ }
}

function saveMuted() {
  try { localStorage.setItem(STORAGE_KEY, muted ? '1' : '0'); } catch (e) { /* ignore */ }
}

function applyMute() {
  if (!ctx || !masterOut) return;
  try {
    const t = ctx.currentTime;
    masterOut.gain.cancelScheduledValues(t);
    masterOut.gain.setTargetAtTime(muted ? 0 : 1, t, 0.015);
  } catch (e) { /* ignore */ }
}

function buildMaster() {
  masterIn = ctx.createGain();
  masterIn.gain.value = 1;
  comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.knee.value = 10;
  comp.ratio.value = 3.5;
  comp.attack.value = 0.005;
  comp.release.value = 0.16;
  limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -2;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.07;
  masterOut = ctx.createGain();
  masterOut.gain.value = muted ? 0 : 1;
  masterIn.connect(comp);
  comp.connect(limiter);
  limiter.connect(masterOut);
  masterOut.connect(ctx.destination);

  musicTone = ctx.createBiquadFilter();
  musicTone.type = 'lowpass';
  musicTone.frequency.value = musicCutoff();
  musicTone.Q.value = 0.5;
  musicBus = ctx.createGain();
  musicBus.gain.value = MUSIC_BUS_GAIN;
  musicTone.connect(musicBus);
  musicBus.connect(masterIn);

  sfxBus = ctx.createGain();
  sfxBus.gain.value = SFX_BUS_GAIN;
  sfxBus.connect(masterIn);

  noiseBuf = makeNoiseBuffer();
}

function init() {
  try {
    loadMuted();
    if (ctx && ctx.state === 'closed') {
      // Context was closed externally; drop stale references so a fresh one can be built.
      if (schedTimer) { clearInterval(schedTimer); schedTimer = null; }
      active = null;
      ctx = null;
      noiseBuf = null;
    }
    if (!ctx) {
      if (!AC) return false;
      ctx = new AC({ latencyHint: 'interactive' });
      buildMaster();
    }
    if (ctx.state === 'suspended') {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
    if (desiredTrack !== 'none' && (!active || active.name !== desiredTrack) && ctx.state !== 'closed') {
      startTrack(desiredTrack);
    }
  } catch (e) { /* never throw from public API */ }
  return true;
}

function unlock() {
  try {
    init();
    if (ctx && ctx.state === 'suspended') {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
    if (ctx && ctx.state === 'running' && desiredTrack !== 'none' && (!active || active.name !== desiredTrack)) {
      startTrack(desiredTrack);
    }
  } catch (e) { /* ignore */ }
}

function setMuted(b) {
  try {
    loadMuted();
    muted = !!b;
    saveMuted();
    applyMute();
  } catch (e) { /* ignore */ }
}

function toggleMute() {
  try {
    loadMuted();
    setMuted(!muted);
  } catch (e) { /* ignore */ }
  return muted;
}

function isMuted() {
  try { loadMuted(); } catch (e) { /* ignore */ }
  return muted;
}

// ---------------------------------------------------------------------------
// Music scheduler
// ---------------------------------------------------------------------------
function fadeOutActive(a, fade) {
  a.dead = true;
  try {
    const t = ctx.currentTime;
    const g = a.out.gain;
    if (typeof g.cancelAndHoldAtTime === 'function') {
      g.cancelAndHoldAtTime(t);
    } else {
      g.cancelScheduledValues(t);
      g.setValueAtTime(Math.max(0.0001, g.value), t);
    }
    g.linearRampToValueAtTime(0.0001, t + fade);
  } catch (e) { /* ignore */ }
  const ms = Math.ceil((fade + 0.3) * 1000);
  setTimeout(() => { try { a.out.disconnect(); } catch (e) { /* ignore */ } }, ms);
}

function renderStep(tr, step, t) {
  const p = tr.def.patterns;
  const h = tr.def.h;
  for (const k in p) {
    const slot = p[k][step];
    if (slot == null) continue;
    const fn = h[k];
    if (!fn) continue;
    try { fn(t, tr.out, slot, tr, step); } catch (e) { /* isolate one bad voice */ }
  }
}

function scheduleTick() {
  try {
    if (!active || !ctx || active.dead) return;
    if (ctx.state === 'closed') {
      if (schedTimer) { clearInterval(schedTimer); schedTimer = null; }
      active = null;
      return;
    }
    if (ctx.state !== 'running') {
      // Do not queue notes while suspended; restart the grid cleanly once resumed.
      active.nextTime = ctx.currentTime + 0.06;
      return;
    }
    const now = ctx.currentTime;
    if (active.nextTime < now - 0.03) active.nextTime = now + 0.05;
    const horizon = now + LOOKAHEAD;
    let guard = 0;
    while (active.nextTime < horizon && guard++ < 8) {
      renderStep(active, active.step, active.nextTime);
      active.nextTime += active.dur;
      active.step = (active.step + 1) % active.def.steps;
    }
  } catch (e) { /* ignore */ }
}

function startTrack(name) {
  const def = tracks()[name];
  if (!def || !ctx) return;
  if (schedTimer) { clearInterval(schedTimer); schedTimer = null; }
  if (active) fadeOutActive(active, MUSIC_FADE_OUT);
  const out = ctx.createGain();
  const t0 = ctx.currentTime;
  out.gain.setValueAtTime(0.0001, t0);
  out.gain.linearRampToValueAtTime(1, t0 + MUSIC_FADE_IN);
  out.connect(musicTone);
  active = { name, def, out, step: 0, nextTime: t0 + 0.06, dur: 60 / def.bpm / 4, dead: false };
  schedTimer = setInterval(scheduleTick, TICK_MS);
  scheduleTick();
}

function playMusic(track) {
  try {
    const name = track == null ? 'none' : String(track);
    if (name === 'none' || name === 'stop') { stopMusic(); return; }
    const all = tracks();
    if (!all[name]) return;
    if (name === desiredTrack && active && active.name === name) return;
    desiredTrack = name;
    if (!ctx) return; // remembered; started by init()
    if (ctx.state === 'closed') return;
    startTrack(name);
  } catch (e) { /* ignore */ }
}

function stopMusic() {
  try {
    desiredTrack = 'none';
    if (schedTimer) { clearInterval(schedTimer); schedTimer = null; }
    if (active && ctx) fadeOutActive(active, MUSIC_FADE_OUT);
    active = null;
  } catch (e) { /* ignore */ }
}

function setIntensity(v) {
  try {
    const n = Number(v);
    if (!isFinite(n)) return;
    intensity = clamp(n, 0, 1);
    if (ctx && musicTone) {
      const t = ctx.currentTime;
      musicTone.frequency.cancelScheduledValues(t);
      musicTone.frequency.setTargetAtTime(musicCutoff(), t, 0.08);
    }
  } catch (e) { /* ignore */ }
}

function sfx(name, opts = {}) {
  try {
    const fn = SFX[name];
    if (!fn) return;
    if (!ctx) init();
    if (!ctx || ctx.state !== 'running') return;
    const o = opts && typeof opts === 'object' ? opts : {};
    const vRaw = o.volume == null ? 1 : Number(o.volume);
    const pRaw = o.pitch == null ? 1 : Number(o.pitch);
    const v = clamp(isFinite(vRaw) ? vRaw : 1, 0, 4);
    const p = clamp(isFinite(pRaw) ? pRaw : 1, 0.35, 2.8);
    const gk = THR_GROUP[name] || name;
    const gate = THR_GATE[gk] || 0;
    if (gate > 0) {
      const tNow = nowMs();
      const last = lastPlayed.get(gk);
      if (last != null && tNow - last < gate) return;
      lastPlayed.set(gk, tNow);
    }
    fn(ctx.currentTime + 0.006, { v, p });
  } catch (e) { /* unknown names / bad opts never throw */ }
}

// ---------------------------------------------------------------------------
// Public API (exact)
// ---------------------------------------------------------------------------
export const audio = {
  init,
  unlock,
  setMuted,
  toggleMute,
  isMuted,
  playMusic,
  stopMusic,
  setIntensity,
  sfx,
};
