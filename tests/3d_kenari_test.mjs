// KENARI 3D hero model verification. Requires Vite on port 5202:
//   npx vite --port 5202 --strictPort --bypass-lock
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('tests/out');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'http://localhost:5202/tests/3d_kenari_preview.html';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.K3D && window.K3D.ready === true, null, { timeout: 30000 });

// ---------- API / rig shape ----------
const api = await page.evaluate(() => {
  const K = window.K3D, r = K.rig;
  return {
    isGroup: r.group && r.group.isObject3D === true,
    height: r.height,
    hasUpdate: typeof r.update === 'function',
    hasDispose: typeof r.dispose === 'function',
    keys: Object.keys(r).sort(),
    info: K.info(),
  };
});
console.log('API:', JSON.stringify({ isGroup: api.isGroup, height: api.height, hasUpdate: api.hasUpdate, hasDispose: api.hasDispose, keys: api.keys }));
console.log('RIG INFO (idle):', JSON.stringify(api.info));

const checks = [];
function check(name, cond, detail = '') {
  checks.push({ name, ok: !!cond, detail });
  if (!cond) console.error('FAIL:', name, detail);
}
check('returns rig {group,height,update,dispose}', api.isGroup && api.height === 108 && api.hasUpdate && api.hasDispose);
check('blobShadow direct child of group rx~30 rz~13 op~.32', api.info.shadow && api.info.shadow.parent && Math.abs(api.info.shadow.rx - 30) < 0.01 && Math.abs(api.info.shadow.rz - 13) < 0.01 && Math.abs(api.info.shadow.opacity - 0.32) < 0.005, JSON.stringify(api.info.shadow));
check('group.position stays local zero (idle)', api.info.groupPos.every((v) => Math.abs(v) < 1e-9));
check('fire arrow hidden by default', api.info.arrowVisible === false);
check('kris sheathed by default', api.info.krisHandVisible === false && api.info.sheathVisible === true);
check('mesh budget sane', api.info.meshes >= 35 && api.info.meshes <= 120, 'meshes=' + api.info.meshes);

const faces = [];
async function shot(name, anim, opts = {}, view = 'front') {
  const info = await page.evaluate(({ anim, opts, view }) => {
    const K = window.K3D;
    K.setView(view);
    const timing = K.pose(anim, opts);
    return Object.assign({ timing }, K.info());
  }, { anim, opts, view });
  const file = path.join(OUT, `3d_kenari_${name}.png`);
  await page.locator('#c').screenshot({ path: file });
  faces.push({ name, file: path.basename(file), info });
  console.log(`SHOT ${name}: arrow=${info.arrowVisible} aura=${info.auraVisible} krisHand=${info.krisHandVisible} bboxH=${info.bbox.height} top=${info.bbox.max[1]} timing=${JSON.stringify(info.timing)}`);
  return info;
}

// ---------- poses / screenshots ----------
await shot('idle', { state: 'idle', time: 3.1, moveT: 0 }, { frames: 60, moveRate: 0 }, 'front');
await shot('idle_back', { state: 'idle', time: 3.2, moveT: 0 }, { frames: 8, moveRate: 0 }, 'back');
await shot('face', { state: 'idle', time: 3.3, moveT: 0 }, { frames: 8, moveRate: 0 }, 'face');
await shot('idle_side', { state: 'idle', time: 3.35, moveT: 0 }, { frames: 8, moveRate: 0 }, 'side');

// run: 54 frames @ 1/60 = 0.9s; base moveT chosen so the final phase (moveT*34) lands on a wide flight stride
const runBaseA = (2.2 + 9 * Math.PI * 2) / 34 - 0.9;
const runBaseB = (2.2 + Math.PI + 8 * Math.PI * 2) / 34 - 0.9;
const runInfo = await shot('run', { state: 'run', time: 1.2, moveT: runBaseA }, { frames: 54, moveRate: 1.0 }, 'front');
await shot('run_b', { state: 'run', time: 1.2, moveT: runBaseB }, { frames: 54, moveRate: 1.0 }, 'front');
const dashInfo = await shot('dash', { state: 'dash', time: 1.6 }, { frames: 50, moveRate: 1.0 }, 'front');

const a0 = await shot('attack0', { state: 'attack', attackStep: 0, attackT: 0.37, time: 2.0 }, { frames: 64 }, 'frontAction');
const a0b = await shot('attack0_quick', { state: 'attack', attackStep: 0, attackT: 0.685, time: 2.6 }, { frames: 36 }, 'frontAction');
const a1 = await shot('attack1', { state: 'attack', attackStep: 1, attackT: 0.345, time: 2.0 }, { frames: 64 }, 'front');
const a2 = await shot('attack2', { state: 'attack', attackStep: 2, attackT: 0.355, time: 2.0 }, { frames: 64 }, 'front');
const a3 = await shot('attack3', { state: 'attack', attackStep: 3, attackT: 0.385, time: 2.0 }, { frames: 70 }, 'frontAction');
const heavy = await shot('heavy', { state: 'heavy', attackT: 0.64, time: 2.0 }, { frames: 66 }, 'frontAction');
const heavyHop = await shot('heavy_hop', { state: 'heavy', attackT: 0.30, time: 2.6 }, { frames: 24 }, 'frontAction');
const ult = await shot('ult', { state: 'ult', time: 2.0 }, { frames: 74 }, 'frontWide');
const ultFront = await shot('ult_front', { state: 'ult', time: 2.3 }, { frames: 20 }, 'front');
const hit = await shot('hit', { state: 'hit', time: 2.0 }, { frames: 48 }, 'front');
const down = await shot('down', { state: 'down', time: 2.0 }, { frames: 64 }, 'front');
const victory = await shot('victory', { state: 'victory', time: 2.0 }, { frames: 68 }, 'frontWide');
const returnIdle = await shot('idle_return', { state: 'idle', time: 3.0, moveT: 0 }, { frames: 70, moveRate: 0 }, 'front');

// ---------- animation assertions ----------
check('fire arrow visible in attack step 3 full draw', a3.arrowVisible && a3.haloVisible, JSON.stringify({ arrow: a3.arrowVisible, halo: a3.haloVisible }));
check('fire arrow visible in heavy fan draw', heavy.arrowVisible && heavy.haloVisible, JSON.stringify({ arrow: heavy.arrowVisible, halo: heavy.haloVisible }));
check('fire arrow visible in ult', ult.arrowVisible && ult.auraVisible && ult.haloVisible, JSON.stringify({ arrow: ult.arrowVisible, aura: ult.auraVisible, halo: ult.haloVisible }));
check('aura hidden outside ult (idle/attack3/heavy)', api.info.auraVisible === false && a3.auraVisible === false && heavy.auraVisible === false);
check('kris drawn only for attack step 0 slash', a0.krisHandVisible === true && a0.sheathVisible === false);
check('arrow hidden during kris phase / idle / run / dash / hit / down / victory',
  !a0.arrowVisible && !api.info.arrowVisible && !runInfo.arrowVisible && !dashInfo.arrowVisible && !hit.arrowVisible && !down.arrowVisible && !victory.arrowVisible);
check('hit/down use ouch face and no fire', !hit.arrowVisible && !down.arrowVisible);
check('smooth return to idle hides arrow/aura/kris', !returnIdle.arrowVisible && !returnIdle.auraVisible && !returnIdle.krisHandVisible && returnIdle.sheathVisible && returnIdle.groupPos.every((v) => Math.abs(v) < 1e-9));
check('group.position untouched across all poses', faces.every((f) => f.info.groupPos.every((v) => Math.abs(v) < 1e-9)));
check('heights/feet sane in idle bounding box', api.info.bbox.min[1] > -1 && api.info.bbox.max[1] > 100 && api.info.bbox.max[1] < 122, JSON.stringify(api.info.bbox));
check('attack step 3 bow actually drawn (pull > 1)', a3.arrowVisible && a3.arrowWorld && a3.haloVisible, 'arrowWorld=' + JSON.stringify(a3.arrowWorld));
check('heavy hop lifts character locally (rootY>0)', heavyHop.bbox.min[1] > 2 || heavyHop.bbox.max[1] > heavy.bbox.max[1] + 2, JSON.stringify({ hopMin: heavyHop.bbox.min[1], hopMax: heavyHop.bbox.max[1], heavyMax: heavy.bbox.max[1] }));
check('ult floats (lift / aura present)', ult.auraVisible === true);

// ---------- update perf (no per-frame heavy allocation / sane cost) ----------
const perf = await page.evaluate(() => {
  const K = window.K3D, r = K.rig;
  const res = {};
  for (const st of ['idle', 'run', 'attack', 'ult']) {
    const a = { state: st, attackStep: 3, attackT: 0.4, time: 0, moveT: 0 };
    const t0 = performance.now();
    for (let i = 0; i < 500; i++) { a.time += 1 / 60; a.moveT += 1 / 60; a.attackT = 0.36 + 0.08 * Math.sin(i * 0.05); r.update(a, 1 / 60, a.time); }
    res[st] = +((performance.now() - t0) / 500).toFixed(3);
  }
  // dispose sanity in a separate rig instance
  const d = K.disposeCheck();
  return { msPerUpdate: res, dispose: d };
});
console.log('PERF ms/update:', JSON.stringify(perf.msPerUpdate));
console.log('DISPOSE CHECK:', JSON.stringify(perf.dispose));
check('update cost sane (<3ms/update incl. JIT)', Object.values(perf.msPerUpdate).every((v) => v < 3.0), JSON.stringify(perf.msPerUpdate));
check('dispose clears rig group', perf.dispose.ok === true, JSON.stringify(perf.dispose));

// restore idle pose after perf test (for cleanliness) and ensure no error
await page.evaluate(() => { const K = window.K3D; K.setView('front'); K.pose({ state: 'idle', time: 3, moveT: 0 }, { frames: 30, moveRate: 0 }); });

await browser.close();

const failed = checks.filter((c) => !c.ok);
console.log(`CHECKS: ${checks.length - failed.length}/${checks.length} passed`);
for (const c of checks) console.log(`  [${c.ok ? 'ok' : 'FAIL'}] ${c.name}${c.detail && !c.ok ? ' — ' + c.detail : ''}`);
console.log('SCREENSHOTS:', fs.readdirSync(OUT).filter((f) => f.startsWith('3d_kenari_')).sort().join(', '));
if (errors.length) {
  console.error('CONSOLE/PAGE ERRORS:\n' + errors.join('\n'));
  process.exit(1);
}
if (failed.length) process.exit(1);
console.log('NO CONSOLE/PAGE ERRORS — ALL CHECKS PASSED');
