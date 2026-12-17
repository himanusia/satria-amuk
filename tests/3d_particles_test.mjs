// 3D PARTICLE SYSTEM verification. Requires Vite on port 5216:
//   npx vite --port 5216 --strictPort --bypass-lock
// Run: node tests/3d_particles_test.mjs
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const OUT = path.resolve('tests/out');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'http://localhost:5216/tests/3d_particles_preview.html';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.PP && window.fx, null, { timeout: 30000 });
await page.evaluate(() => window.PP.pause());

// ---------------------------------------------------------------------------
// 1. API shape, pooling, delay, eviction, NaN-safety, floor, clear, dispose
// ---------------------------------------------------------------------------
const api = await page.evaluate(async () => {
  const { ParticleSystem3D } = await import('/src/three/fx_particles.js');
  const THREE = window.PP.THREE;
  let seed = 123456789;
  const rng = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const scene = new THREE.Scene();
  const fx = new ParticleSystem3D(scene, { max: 80, rng });
  const types = ['spark', 'dot', 'ember', 'smoke', 'paper', 'debris', 'bubble', 'coin', 'star', 'rainarrow'];
  const out = {};
  out.methods = Object.fromEntries(['burst', 'update', 'clear', 'dispose', 'stats'].map((k) => [k, typeof fx[k]]));
  out.defaultMax = new ParticleSystem3D(new THREE.Scene()).max;
  out.initial = fx.stats();
  out.groupAdded = scene.children.length === 1 && scene.children[0].name === 'fx_particles_3d';

  // every type bursts cleanly with default opts; all CPU + GPU floats stay finite
  const finiteCheck = () => {
    for (const type of types) {
      const pool = fx._pools[type];
      for (let i = 0; i < pool.count; i++) {
        const p = pool.items[i];
        if (![p.x, p.y, p.z, p.vx, p.vy, p.vz, p.age, p.life, p.size, p.r, p.g, p.b].every(Number.isFinite)) return false;
      }
    }
    for (const g of [fx._add, fx._norm, fx._smoke, fx._paper, fx._arrows]) {
      for (const attr of Object.values(g.geo.attributes)) {
        const a = attr.array;
        for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false;
      }
    }
    return true;
  };
  let allTypesFinite = true;
  out.perType = {};
  for (const type of types) {
    fx.clear();
    fx.burst(12, 70, -6, { type, count: 9 });
    let peak = 0;
    for (let i = 0; i < 70; i++) {
      fx.update(1 / 60, i / 60);
      if (fx.stats().active > peak) peak = fx.stats().active;
    }
    if (!finiteCheck()) allTypesFinite = false;
    out.perType[type] = peak;
  }
  out.allTypesFinite = allTypesFinite;

  // delay respected: hidden until delay passes
  fx.clear();
  fx.burst(0, 50, 0, { type: 'dot', count: 5, delay: 0.2, life: 1 });
  fx.update(1 / 60, 0); fx.update(1 / 60, 1 / 60); fx.update(1 / 60, 2 / 60);
  out.delayHidden = fx.stats().active === 5 && fx._norm.geo.drawRange.count === 0;
  for (let i = 0; i < 12; i++) fx.update(1 / 60, 3 / 60 + i / 60);
  out.delayShown = fx._norm.geo.drawRange.count === 5;

  // rainarrow delay: absent before start, visible in flight, gone after delay + life
  fx.clear();
  fx.burst(20, 0, 30, { type: 'rainarrow', count: 1, delay: 0.2, life: 0.4, lifeVar: 0, floorY: 5 });
  fx.update(1 / 60, 0); fx.update(1 / 60, 1 / 60); fx.update(1 / 60, 2 / 60);
  const arrowBefore = fx._arrows.geo.instanceCount;
  for (let i = 0; i < 12; i++) fx.update(1 / 60, 0.05 + i / 60);
  const arrowMid = fx._arrows.geo.instanceCount;
  const arrowY = fx._arrows.pos[1];
  for (let i = 0; i < 28; i++) fx.update(1 / 60, 0.3 + i / 60);
  out.rainArrow = { arrowBefore, arrowMid, arrowY, activeAfter: fx.stats().active, instanceAfter: fx._arrows.geo.instanceCount };

  // eviction: oldest particles globally are reused at cap
  fx.clear();
  fx.burst(0, 50, 0, { type: 'spark', count: 50 });
  fx.burst(0, 50, 0, { type: 'dot', count: 50 });
  out.evict = { ...fx.stats(), spark: fx._pools.spark.count, dot: fx._pools.dot.count };
  fx.burst(0, 50, 0, { type: 'coin', count: 500 });
  let totalPool = 0;
  for (const type of types) totalPool += fx._pools[type].count;
  out.overCap = { ...fx.stats(), coin: fx._pools.coin.count, totalPool };

  // absurd inputs + floor collision
  fx.clear();
  fx.burst(5, 50, 5, { type: 'coin', count: 12, floorY: 12, life: 2.2, lifeVar: 0 });
  fx.burst(NaN, 30, undefined, { type: 'paper', count: 6, life: 1.2, floorY: 4 });
  fx.burst(0, 10, 0, { type: 'debris', count: -5 });
  fx.burst(0, 10, 0, { type: 'smoke', count: 0 });
  fx.burst(0, 10, 0, { type: 'bogus', count: 5, colors: ['nope', 0x123456], cone: 99, spread: -3, drag: -2, size: -10 });
  for (let i = 0; i < 120; i++) fx.update(1 / 60, i / 60);
  const coinPool = fx._pools.coin;
  out.floor = {
    activeCoins: coinPool.count,
    minY: Math.min(...coinPool.items.slice(0, coinPool.count).map((p) => p.y)),
    allResting: coinPool.items.slice(0, coinPool.count).every((p) => p.rest),
    paperFloorOk: fx._pools.paper.count === 0 || fx._pools.paper.items.slice(0, fx._pools.paper.count).every((p) => p.y >= 4),
    finite: finiteCheck(),
  };

  // 20 bursts of 10 in a single frame, then simulate; still capped at max
  fx.clear();
  const manyTypes = ['spark', 'dot', 'ember', 'smoke', 'paper', 'debris', 'bubble', 'coin', 'star', 'rainarrow'];
  for (let k = 0; k < 20; k++) fx.burst(-40 + k * 4, 45, 0, { type: manyTypes[k % 10], count: 10, life: 0.7 });
  out.afterManyBursts = fx.stats();
  for (let i = 0; i < 8; i++) fx.update(1 / 60, i / 60);
  out.afterManyBursts.finite = finiteCheck();

  // clear hides everything
  fx.clear();
  out.cleared = {
    ...fx.stats(),
    addPoints: fx._add.geo.drawRange.count,
    normPoints: fx._norm.geo.drawRange.count,
    smoke: fx._smoke.geo.instanceCount,
    paper: fx._paper.geo.instanceCount,
    arrows: fx._arrows.geo.instanceCount,
    debris: fx._debris.mesh.count,
    coin: fx._coin.mesh.count,
    bubble: fx._bubble.mesh.count,
  };

  // update tolerates bad dt/time
  fx.burst(0, 40, 0, { type: 'star', count: 4 });
  fx.update(NaN, undefined); fx.update(-1, 'x'); fx.update(0.016);
  out.afterBadDt = fx.stats().active;

  // dispose removes objects from the scene and is safe / idempotent
  fx.dispose();
  out.disposed = { sceneChildren: scene.children.length, stats: fx.stats() };
  let disposeSafe = true;
  try { fx.burst(0, 0, 0, { count: 3 }); fx.update(1 / 60, 0); fx.clear(); fx.dispose(); } catch (_) { disposeSafe = false; }
  out.disposeSafe = disposeSafe;
  return out;
});

assert.deepEqual(api.methods, { burst: 'function', update: 'function', clear: 'function', dispose: 'function', stats: 'function' });
assert.equal(api.defaultMax, 1400);
assert.deepEqual(api.initial, { active: 0, max: 80 });
assert.equal(api.groupAdded, true);
assert.equal(api.allTypesFinite, true, 'all particle + GPU buffer values must be finite for every type');
for (const [type, peak] of Object.entries(api.perType)) assert.ok(peak > 0, `type ${type} emitted particles`);
assert.equal(api.delayHidden, true, 'delayed particles must be hidden/counted before delay elapses');
assert.equal(api.delayShown, true, 'delayed particles must render after delay');
assert.equal(api.rainArrow.arrowBefore, 0);
assert.equal(api.rainArrow.arrowMid, 1);
assert.ok(api.rainArrow.arrowY > 5 && api.rainArrow.arrowY < 380, 'rainarrow falls toward floor target');
assert.equal(api.rainArrow.activeAfter, 0);
assert.equal(api.rainArrow.instanceAfter, 0);
assert.deepEqual(api.evict, { active: 80, max: 80, spark: 30, dot: 50 });
assert.deepEqual(api.overCap, { active: 80, max: 80, coin: 80, totalPool: 80 });
assert.equal(api.floor.activeCoins, 12);
assert.ok(api.floor.minY >= 12 - 1e-3, `coins respect floorY (minY=${api.floor.minY})`);
assert.equal(api.floor.allResting, true, 'coins settle/rest on the floor');
assert.equal(api.floor.paperFloorOk, true);
assert.equal(api.floor.finite, true);
assert.equal(api.afterManyBursts.active, 80);
assert.equal(api.afterManyBursts.finite, true);
assert.deepEqual(api.cleared, { active: 0, max: 80, addPoints: 0, normPoints: 0, smoke: 0, paper: 0, arrows: 0, debris: 0, coin: 0, bubble: 0 });
assert.equal(api.afterBadDt, 4);
assert.equal(api.disposed.sceneChildren, 0);
assert.deepEqual(api.disposed.stats, { active: 0, max: 80 });
assert.equal(api.disposeSafe, true);

console.log('API CHECKS: OK');
console.log('  methods:', Object.keys(api.methods).join(', '), '| default max:', api.defaultMax);
console.log('  per-type peak active (9-particle burst):', JSON.stringify(api.perType));
console.log('  delay/eviction/floor/many-bursts/clear/dispose: OK');

// ---------------------------------------------------------------------------
// 2. Preview scene: scripted 6s showcase, screenshots, type coverage
// ---------------------------------------------------------------------------
await page.evaluate(() => {
  window.__seenTypes = {};
  const orig = window.fx.burst.bind(window.fx);
  window.fx.burst = (...args) => {
    const t = (args[3] && args[3].type) || 'spark';
    window.__seenTypes[t] = (window.__seenTypes[t] || 0) + 1;
    return orig(...args);
  };
});

const shots = [
  { t: 1.2, file: '3d_particles_peak_1_2.png', note: 'combo hit: sparks, dots, stars, embers, smoke, first banknotes/coins' },
  { t: 2.4, file: '3d_particles_peak_2_4.png', note: 'crate break payouts: debris, dust smoke, banknotes, coins' },
  { t: 3.4, file: '3d_particles_heal_bubbles_3_4.png', note: 'heal sparkle (stars/embers) + bubble bloom' },
  { t: 4.2, file: '3d_particles_peak_4_2.png', note: 'Kenari ultimate fire-arrow rain mid-fall' },
  { t: 4.5, file: '3d_particles_arrow_impacts_4_5.png', note: 'arrow impacts: sparks, dots, embers, smoke' },
  { t: 5.3, file: '3d_particles_loot_5_3.png', note: 'victory spoils: banknotes, coins, stars' },
];
const shotStates = [];
for (const s of shots) {
  const st = await page.evaluate((t) => {
    const time = window.PP.seek(t);
    const sm = window.PP.scene.getObjectByName('fx_smoke');
    return {
      time,
      stats: window.fx.stats(),
      caption: document.getElementById('cap').textContent,
      sub: document.getElementById('sub').textContent,
      smokeInstances: sm.geometry.instanceCount,
      glError: window.PP.renderer.getContext().getError(),
    };
  }, s.t);
  await page.screenshot({ path: path.join(OUT, s.file) });
  shotStates.push({ ...s, ...st });
  assert.ok(Math.abs(st.time - s.t) < 1e-6, `seek(${s.t}) reached target time`);
  assert.ok(st.stats.active > 0, `active particles at t=${s.t}`);
  assert.ok(st.stats.active <= st.stats.max, 'active never exceeds cap');
  assert.equal(st.glError, 0, `no GL errors at t=${s.t}`);
}

// full 6s coverage: every type emitted, no cap overflow, all live
const coverage = await page.evaluate(() => {
  window.PP.seek(6.0);
  const samples = [];
  // walk through the sequence with fresh seek sampling max active along the way
  let maxActive = 0;
  for (let t = 0.2; t <= 6.001; t += 0.2) {
    window.PP.seek(t);
    const a = window.fx.stats().active;
    if (a > maxActive) maxActive = a;
    samples.push(a);
  }
  window.PP.seek(6.0);
  const p = window.fx._pools;
  return {
    time: window.PP.getTime(),
    seen: window.__seenTypes,
    activeAt6: window.fx.stats().active,
    maxActive,
    errorsAt6: window.PP.renderer.getContext().getError(),
    poolTotalAt6: Object.keys(p).reduce((s, k) => s + p[k].count, 0),
    captions: document.getElementById('cap').textContent,
  };
});
for (const type of ['spark', 'dot', 'ember', 'smoke', 'paper', 'debris', 'bubble', 'coin', 'star', 'rainarrow']) {
  assert.ok(coverage.seen[type] > 0, `preview emits type ${type}`);
}
assert.ok(coverage.maxActive > 50 && coverage.maxActive < 1400, `sequence peaks within capacity (peak=${coverage.maxActive})`);
assert.ok(coverage.activeAt6 > 0, 'particles still alive at end of 6s sequence');
assert.equal(coverage.poolTotalAt6, coverage.activeAt6, 'pool counts match active counter');
assert.equal(coverage.errorsAt6, 0);

// real-time auto-play loop advances on its own
const live = await page.evaluate(async () => {
  window.PP.seek(0);
  window.PP.play();
  await new Promise((r) => setTimeout(r, 450));
  const t = window.PP.getTime();
  window.PP.pause();
  return { time: t, playing: window.PP.playing };
});
assert.ok(live.time > 0.1, `auto-play advances sim time (t=${live.time})`);
assert.equal(live.playing, false);

console.log('PREVIEW SEQUENCE: OK');
for (const s of shotStates) {
  console.log(`  t=${s.t.toFixed(2)}s  active=${String(s.stats.active).padStart(3)}/${s.stats.max}  smoke=${String(s.smokeInstances).padStart(2)}  cap="${s.caption}"  -> ${s.file}`);
}
console.log('  burst counts by type:', JSON.stringify(coverage.seen));
console.log(`  peak active across 6s sample: ${coverage.maxActive} | active @6.0s: ${coverage.activeAt6} | realtime loop advanced to ${live.time.toFixed(2)}s`);

// ---------------------------------------------------------------------------
// 3. Stress: 1200 live particles, 120 frames, update time + renderer.info
// ---------------------------------------------------------------------------
const stress = await page.evaluate(() => window.PP.stress(1200, 120));
assert.equal(stress.activeBefore, 1200, 'stress starts with 1200 live particles');
assert.equal(stress.activeAfter, 1200, 'all 1200 remain alive through the 120-frame window');
assert.ok(Number.isFinite(stress.avgUpdateMs) && stress.avgUpdateMs < 5, `avg update time reasonable (${stress.avgUpdateMs} ms)`);
assert.ok(stress.p95UpdateMs < 5, 'p95 update time reasonable');
assert.ok(stress.renderInfo.calls > 20, 'renderer draws scene');
assert.equal(stress.renderInfo.points, 480, 'spark+ember+star+dot point sprites in one draw each');
assert.ok(stress.renderInfo.triangles > 30000, 'instanced debris/coins/bubbles + scene rendered');
assert.ok(stress.renderInfo.textures >= 4, 'procedural textures tracked');
assert.equal(stress.particleRenderInfo.calls, 8, 'particle system renders in 8 fixed GPU draws (one per buffer)');
assert.ok(stress.particleRenderInfo.points >= 480, 'stress draws all point sprites');
assert.ok(stress.particleRenderInfo.triangles > 50000, 'instanced debris, coins and bubbles drawn');
const stressGl = await page.evaluate(() => window.PP.renderer.getContext().getError());
assert.equal(stressGl, 0, 'no GL errors after stress');

console.log('STRESS (1200 particles, 120 frames):');
console.log(`  active: ${stress.activeBefore} -> ${stress.activeAfter} | avg update=${stress.avgUpdateMs} ms  p95=${stress.p95UpdateMs} ms  max=${stress.maxUpdateMs} ms  avg update+render=${stress.avgFullFrameMs} ms`);
console.log('  renderer.info (full preview scene):', JSON.stringify(stress.renderInfo));
console.log('  particle-only draws:', JSON.stringify(stress.particleRenderInfo));

// ---------------------------------------------------------------------------
// 4. Errors / screenshot list
// ---------------------------------------------------------------------------
if (errors.length) {
  console.error('CONSOLE/PAGE ERRORS:\n' + errors.join('\n'));
  await browser.close();
  process.exit(1);
}
await browser.close();
console.log('SCREENSHOTS:', shots.map((s) => s.file).join(', '));
console.log('NO CONSOLE/PAGE ERRORS');
