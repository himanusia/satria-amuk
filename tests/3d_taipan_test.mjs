// Visual + API verification harness for src/three/models_boss_taipan.js
// Usage: node tests/3d_taipan_test.mjs
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const PORT = 5208;
const URL = process.env.TAIPAN_3D_URL || `http://localhost:${PORT}/tests/3d_taipan_preview.html`;
const OUT = path.join(process.cwd(), 'tests/out');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ownServer = null;
async function serverUp() { try { const r = await fetch(URL); return r.ok; } catch { return false; } }
if (!(await serverUp())) {
  ownServer = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: process.cwd(), stdio: 'ignore' });
  let up = false;
  for (let i = 0; i < 60; i++) { await sleep(250); if (await serverUp()) { up = true; break; } }
  if (!up) { ownServer.kill('SIGTERM'); throw new Error(`Could not start Vite on port ${PORT}`); }
}

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 1100 }, deviceScaleFactor: 1 });
const errors = [];
const failed = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => failed.push(r.url() + ' :: ' + (r.failure() && r.failure().errorText)));

try {
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  // Warm-up reload: Vite may discover the addons dependency on first hit and do a full reload
  // (aborting in-flight module requests). Record a clean second load for error assertions.
  await sleep(650);
  failed.length = 0; errors.length = 0;
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  await sleep(250);

  // ---- API surface + props
  const api = await page.evaluate(() => {
    const T = window.__taipan;
    const rig = T.rig;
    const d = T.debug();
    return {
      keys: Object.keys(rig).sort(),
      height: rig.height,
      groupIsObject3D: !!(rig.group && rig.group.isObject3D),
      updateFn: typeof rig.update, disposeFn: typeof rig.dispose,
      debug: d,
      threeRev: T.THREE.REVISION,
    };
  });
  console.log('API:', JSON.stringify({ keys: api.keys, height: api.height, groupIsObject3D: api.groupIsObject3D, updateFn: api.updateFn, disposeFn: api.disposeFn, threeRev: api.threeRev }));
  console.log('COUNTS:', JSON.stringify({ meshes: api.debug.meshes, outlines: api.debug.outlines, sprites: api.debug.sprites, bbox: api.debug.bbox, shadow: api.debug.shadow }));

  const checks = [];
  const check = (name, ok, detail = '') => { checks.push({ name, ok, detail }); if (!ok) errors.push('CHECK FAILED: ' + name + (detail ? ' :: ' + detail : '')); };
  check('api keys', ['dispose', 'group', 'height', 'update'].every((k) => api.keys.includes(k)), api.keys.join(','));
  check('height 142', api.height === 142);
  check('group is Object3D', api.groupIsObject3D);
  check('update/dispose functions', api.updateFn === 'function' && api.disposeFn === 'function');
  check('mesh count 40-75', api.debug.meshes >= 40 && api.debug.meshes <= 75, 'meshes=' + api.debug.meshes);
  check('blob shadow present rx~58 rz~26 opacity .4', !!api.debug.shadow && api.debug.shadow.blob && Math.abs(api.debug.shadow.sx - 58) < 2 && Math.abs(api.debug.shadow.sy - 26) < 2 && Math.abs(api.debug.shadow.op - 0.4) < 0.01, JSON.stringify(api.debug.shadow));
  check('feet near ground / height near 142', api.debug.bbox.min[1] > -6 && api.debug.bbox.min[1] < 8 && api.debug.bbox.max[1] > 132 && api.debug.bbox.max[1] < 154, JSON.stringify(api.debug.bbox));

  // ---- screenshot states (mandatory + extras)
  const STATES = [
    { name: 'idle', state: { anim: 'idle', animT: 0.2, attackKind: '', enraged: false }, settle: 1.5 },
    { name: 'walk', state: { anim: 'walk', animT: 0.25, attackKind: '', enraged: false }, settle: 1.2 },
    { name: 'windup_shoot', state: { anim: 'windup', animT: 0.9, attackKind: 'shoot', enraged: false }, settle: 1.4 },
    { name: 'shoot_attack', state: { anim: 'attack', animT: 0.10, attackKind: 'shoot', enraged: false }, settle: 1.3 },
    { name: 'windup_slam', state: { anim: 'windup', animT: 0.86, attackKind: 'slam', enraged: false }, settle: 1.4 },
    { name: 'slam_attack', state: { anim: 'attack', animT: 0.32, attackKind: 'slam', enraged: false }, settle: 1.3 },
    { name: 'windup_cast', state: { anim: 'windup', animT: 0.86, attackKind: 'rain', enraged: false }, settle: 1.4 },
    { name: 'cast_rain', state: { anim: 'attack', animT: 0.5, attackKind: 'rain', enraged: false }, settle: 1.3 },
    { name: 'roar', state: { anim: 'roar', animT: 0.5, attackKind: '', enraged: false }, settle: 1.4 },
    { name: 'enraged', state: { anim: 'idle', animT: 0.2, attackKind: '', enraged: true }, settle: 1.6 },
    { name: 'stagger', state: { anim: 'stagger', animT: 0.4, attackKind: '', enraged: false }, settle: 1.3 },
    { name: 'spawn', state: { anim: 'spawn', animT: 0.12, attackKind: '', enraged: false }, settle: 1.2 },
    { name: 'hit', state: { anim: 'hit', animT: 0.2, attackKind: '', enraged: false }, settle: 1.2 },
    { name: 'summon', state: { anim: 'attack', animT: 0.22, attackKind: 'summon', enraged: false }, settle: 1.3 },
    { name: 'enraged_cannon', state: { anim: 'attack', animT: 0.1, attackKind: 'cannon', enraged: true }, settle: 1.5 },
  ];

  const diagnostics = {};
  for (const it of STATES) {
    await page.evaluate(({ state, settle }) => {
      window.__taipan.setState(state);
      window.__taipan.settle(settle);
    }, it);
    await sleep(320); // let HUD badge/caption transitions finish before capture
    const file = path.join(OUT, `3d_taipan_${it.name}.png`);
    await page.screenshot({ path: file });
    diagnostics[it.name] = await page.evaluate(() => window.__taipan.debug());
    console.log('saved', path.relative(process.cwd(), file));
  }

  // ---- behavioural assertions from diagnostics
  const dIdle = await (async () => {
    await page.evaluate(() => { window.__taipan.setState({ anim: 'idle', animT: 0.2, attackKind: '', enraged: false }); window.__taipan.settle(1.5); });
    return page.evaluate(() => window.__taipan.debug());
  })();
  check('idle no aura', !dIdle.auraVisible);
  check('idle no shock ring', !dIdle.shockVisible);

  const dWinShoot = diagnostics['windup_shoot'];
  check('windup shoot: cannon aimed forward (+Z of model)', dWinShoot.muzzleWorld[2] > 70, JSON.stringify(dWinShoot.muzzleWorld));
  check('windup shoot: muzzle not overhead', dWinShoot.muzzleWorld[1] < 110, JSON.stringify(dWinShoot.muzzleWorld));

  const dShoot = diagnostics['shoot_attack'];
  check('shoot: muzzle kicked up/back vs windup', dShoot.muzzleWorld[1] > dWinShoot.muzzleWorld[1] + 5, `${dShoot.muzzleWorld[1]} vs ${dWinShoot.muzzleWorld[1]}`);

  const dWinSlam = diagnostics['windup_slam'];
  check('windup slam: cannon overhead', dWinSlam.muzzleWorld[1] > 130, JSON.stringify(dWinSlam.muzzleWorld));

  const dSlam = diagnostics['slam_attack'];
  check('slam: muzzle hits ground (y near 0)', Math.abs(dSlam.muzzleWorld[1]) < 16, 'muzzle.y=' + dSlam.muzzleWorld[1].toFixed(2));
  check('slam: shock ring visible & expanded', dSlam.shockVisible && dSlam.shockScale > 28, `scale=${dSlam.shockScale}`);

  const dCast = diagnostics['cast_rain'];
  check('cast/rain: cannon raised high', dCast.muzzleWorld[1] > 145, 'muzzle.y=' + dCast.muzzleWorld[1].toFixed(2));
  check('cast/rain: arms/cannon skyward, no ground shock', !dCast.shockVisible);

  const dRoar = diagnostics['roar'];
  check('roar: cannon hoisted high beside him', dRoar.muzzleWorld[1] > 115, 'muzzle.y=' + dRoar.muzzleWorld[1].toFixed(2));

  const dRage = diagnostics['enraged'];
  check('enraged: aura visible', dRage.auraVisible);
  check('enraged: bbox sane', dRage.bbox.max[1] > 136, JSON.stringify(dRage.bbox));

  const dSpawn = diagnostics['spawn'];
  check('spawn: shock ring visible', dSpawn.shockVisible);
  check('spawn: crown lowers (crouch)', dSpawn.bbox.max[1] < dIdle.bbox.max[1] - 4, `${dSpawn.bbox.max[1].toFixed(1)} vs ${dIdle.bbox.max[1].toFixed(1)}`);

  check('group never moved / rotated by update', dSlam.groupPos.every((v) => Math.abs(v) < 1e-6) && Math.abs(dSlam.groupRotY) < 1e-6, JSON.stringify({ p: dSlam.groupPos, ry: dSlam.groupRotY }));

  // ---- smooth transition / no-throw stress across every anim & kind
  const stress = await page.evaluate(() => {
    const T = window.__taipan, rig = T.rig;
    const anims = ['idle', 'walk', 'windup', 'attack', 'hit', 'stagger', 'spawn', 'roar', 'bogus'];
    const kinds = ['', 'slam', 'shoot', 'cannon', 'rain', 'goldRain', 'cast', 'summon'];
    let n = 0, bad = 0;
    const orig = { x: rig.group.position.x, y: rig.group.position.y, z: rig.group.position.z, ry: rig.group.rotation.y };
    for (const anim of anims) for (const kind of kinds) {
      for (const k of [0, 0.12, 0.32, 0.6, 0.95, 1]) {
        try {
          rig.update({ anim, animT: k, attackKind: kind, enraged: (n % 7 === 0), rage: (n % 11 === 0) }, 0.2 + n * 0.017, 1 / 60);
          n++;
        } catch (e) { bad++; if (bad < 4) console.error('stress err', anim, kind, k, e.message); }
      }
    }
    rig.update(undefined, 1.2, 1 / 60);
    const moved = Math.abs(rig.group.position.x - orig.x) + Math.abs(rig.group.position.y - orig.y) + Math.abs(rig.group.position.z - orig.z) + Math.abs(rig.group.rotation.y - orig.ry);
    return { n, bad, moved };
  });
  console.log('STRESS:', JSON.stringify(stress));
  check('stress: updates no-throw', stress.bad === 0, `bad=${stress.bad}/${stress.n}`);
  check('stress: group transform untouched', stress.moved < 1e-9, 'moved=' + stress.moved);

  // ---- dispose
  const disp = await page.evaluate(() => {
    try { window.__taipan.rig.dispose(); window.__taipan.rig.dispose(); return { ok: true }; } catch (e) { return { ok: false, msg: e.message }; }
  });
  check('dispose() safe (idempotent)', disp.ok, disp.msg || '');

  await sleep(150);
  if (failed.length) errors.push('failed requests: ' + failed.join(', '));
  console.log('CHECKS:', checks.map((c) => `${c.ok ? 'PASS' : 'FAIL'} ${c.name}`).join('\n  '));
  if (errors.length) console.log('ERRORS:\n' + errors.join('\n')); else console.log('No console/page errors. No failed requests.');
  fs.writeFileSync(path.join(OUT, '3d_taipan_report.json'), JSON.stringify({ api, checks, diagnostics: Object.fromEntries(Object.entries(diagnostics).map(([k, v]) => [k, { bbox: v.bbox, muzzleWorld: v.muzzleWorld, auraVisible: v.auraVisible, shockVisible: v.shockVisible, shockScale: v.shockScale }])), stress, errors }, null, 2));
} catch (err) {
  errors.push('HARNESS: ' + (err && err.stack || err));
  console.log('ERRORS:\n' + errors.join('\n'));
} finally {
  await browser.close();
  if (ownServer) ownServer.kill('SIGTERM');
}
if (errors.length) process.exitCode = 1;
