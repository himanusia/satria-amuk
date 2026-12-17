// SANG KORUPTOR (phase 1 3D boss) visual + API verification.
// Requires Vite on port 5209: npx vite --port 5209 --strictPort --bypass-lock
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('tests/out');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'http://localhost:5209/tests/3d_koruptor_preview.html';

const SNAPS = [
  { name: 'idle', anim: 'idle', time: 1.1, steps: 64, label: 'IDLE — regal menace' },
  { name: 'idle_close', anim: 'idle', time: 1.1, steps: 30, close: 'face', label: 'IDLE — close-up: crown, eyes, grin' },
  { name: 'walk', anim: 'walk', animT: 0.3, steps: 66, label: 'WALK — gliding strut' },
  { name: 'windup_gavel', anim: 'windup', attackKind: 'gavel', animT: 1, steps: 58, label: 'WINDUP — gavel raised' },
  { name: 'slam', anim: 'attack', attackKind: 'gavel', animT: 0.36, steps: 58, label: 'ATTACK — gavel slam' },
  { name: 'windup_bribes', anim: 'windup', attackKind: 'bribes', animT: 1, steps: 58, label: 'WINDUP — bribes / cast' },
  { name: 'cast', anim: 'attack', attackKind: 'cast', animT: 0.34, steps: 58, label: 'ATTACK — cast burst' },
  { name: 'charge', anim: 'attack', attackKind: 'charge', animT: 0.5, steps: 58, label: 'ATTACK — charge lunge' },
  { name: 'roar', anim: 'roar', animT: 0.65, steps: 58, label: 'ROAR — crown & eyes flare' },
  { name: 'stagger', anim: 'stagger', animT: 0.5, steps: 58, label: 'STAGGER — slouched glitch' },
  { name: 'spawn', anim: 'spawn', animT: 0.2, steps: 26, label: 'SPAWN — rise from smoke' },
  { name: 'hit', anim: 'hit', animT: 0.15, steps: 40, label: 'HIT — recoil' },
  { name: 'windup_teleport', anim: 'windup', attackKind: 'teleport', animT: 0.9, steps: 52, label: 'WINDUP — teleport shimmer' },
  { name: 'summon', anim: 'attack', attackKind: 'summon', animT: 0.4, steps: 58, label: 'ATTACK — summon sweep' },
  { name: 'enraged', anim: 'idle', animT: 0, enraged: true, steps: 64, label: 'IDLE — enraged' },
];

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1120, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.KP && typeof window.KP.snap === 'function', null, { timeout: 30000 });

// API surface + lifecycle checks
const api = await page.evaluate(() => window.KP.checkApi());
console.log('API:', JSON.stringify(api));
if (!api.isGroup) throw new Error('rig.group is not a THREE.Group');
if (api.height !== 172) throw new Error('rig.height !== 172');
if (api.update !== 'function' || api.dispose !== 'function') throw new Error('missing update/dispose');
if (api.movedGroup) throw new Error('update() moved group position/rotation/scale');
if (api.shadowOpacity !== 0.42) throw new Error('blob shadow opacity != 0.42, got ' + api.shadowOpacity);
if (!(api.shadow && api.shadow[0] > 50 && api.shadow[0] < 75 && api.shadow[1] > 20 && api.shadow[1] < 36)) throw new Error('blob shadow scale off: ' + api.shadow);
if (!(api.disposeTest && api.disposeTest.added && api.disposeTest.removed)) throw new Error('dispose lifecycle failed: ' + JSON.stringify(api.disposeTest));

// Pose sweeps + screenshots
const probes = {};
const infos = {};
for (const s of SNAPS) {
  const res = await page.evaluate((spec) => window.KP.snap(spec), s);
  probes[s.name] = res.probe; infos[s.name] = res.info;
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.screenshot({ path: path.join(OUT, `3d_koruptor_${s.name}.png`) });
  console.log(`  snap ${s.name.padEnd(16)} calls=${String(res.info.calls).padStart(3)}  gavel=${JSON.stringify(res.probe.gavel)}  keris=${JSON.stringify(res.probe.keris)}  head=${JSON.stringify(res.probe.head)}`);
}

// Pose assertions (world-space probes; forward = +Z, up = +Y)
const P = probes;
const g = (n) => P[n].gavel, k = (n) => P[n].keris;
if (!(g('windup_gavel')[1] > 185)) throw new Error('windup gavel not overhead: ' + g('windup_gavel'));
if (!(g('slam')[1] < g('windup_gavel')[1] - 80)) throw new Error('slam did not drop gavel: ' + g('slam'));
if (!(g('slam')[2] > 70 && g('slam')[1] > 4)) throw new Error('slam gavel not forward/above floor: ' + g('slam'));
if (!(g('cast')[2] > 80 && k('cast')[2] > 80)) throw new Error('cast arms not thrust forward: ' + g('cast') + ' / ' + k('cast'));
if (!(k('windup_bribes')[1] > 160)) throw new Error('windup bribes keris not raised: ' + k('windup_bribes'));
if (!(k('charge')[2] > 90 || g('charge')[2] > 70) && !(P.charge.head[2] > 30)) throw new Error('charge not lunging forward: ' + g('charge') + ' / ' + k('charge') + ' / ' + P.charge.head);
if (!(g('roar')[1] > 130 && k('roar')[0] < -55 && g('roar')[0] > 55)) throw new Error('roar arms not spread: ' + g('roar') + ' / ' + k('roar'));
if (!(g('stagger')[1] < 110)) throw new Error('stagger arms not drooped: ' + g('stagger'));
if (!(P.enraged.crownScale > P.idle.crownScale && P.enraged.emblemScale > P.idle.emblemScale)) throw new Error('enraged did not flare crown/emblem');
if (!(P.roar.crownScale > P.idle.crownScale + 0.1 && P.roar.emblemScale > P.idle.emblemScale + 0.12)) throw new Error('roar did not flare crown/emblem');
if (!P.roar.haloOn) throw new Error('roar halo not visible');
if (P.idle.haloOn) throw new Error('idle halo should be hidden');
if (!(P.cast.haloOn && P.windup_bribes.haloOn)) throw new Error('windup bribes/cast halo missing');
if (!(P.spawn.head[1] < P.idle.head[1] - 20)) throw new Error('spawn did not start low: ' + P.spawn.head + ' vs ' + P.idle.head);
for (const n of Object.keys(P)) for (const key of ['gavel', 'keris', 'head', 'crown', 'emblem']) for (const v of P[n][key]) if (!Number.isFinite(v)) throw new Error(`non-finite probe ${n}.${key}`);

console.log('MODEL:', JSON.stringify(infos.idle));
console.log('PROBES:', JSON.stringify(probes, null, 0));

await browser.close();

const files = fs.readdirSync(OUT).filter((f) => f.startsWith('3d_koruptor_')).sort();
console.log('SCREENSHOTS (' + files.length + '):', files.join(', '));
if (errors.length) {
  console.error('CONSOLE/PAGE ERRORS:\n' + errors.join('\n'));
  process.exit(1);
}
console.log('NO CONSOLE ERRORS — ALL ASSERTIONS PASSED');
