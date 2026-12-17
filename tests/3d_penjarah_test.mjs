// QA harness for BAJING LONCAT / PENJARAH 3D grunt.
// Verifies: zero console/page errors, mesh & draw-call budget, variants, animation states,
// smooth transitions, low-LOD outline skipping, dispose, 36-clone perf, and saves screenshots.
// Usage: node tests/3d_penjarah_test.mjs   (auto-starts Vite on :5205 if not already running)
import { launch } from './browser.mjs';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const PORT = 5205;
const BASE = `http://localhost:${PORT}/tests/3d_penjarah_preview.html`;

function portOpen(port) {
  return new Promise((resolve) => {
    const s = net.connect({ port, host: '127.0.0.1' });
    s.once('connect', () => { s.destroy(); resolve(true); });
    s.once('error', () => resolve(false));
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let viteProc = null;
async function ensureVite() {
  if (await portOpen(PORT)) return;
  viteProc = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--bypass-lock'], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, FORCE_COLOR: '0' },
  });
  let log = '';
  viteProc.stdout.on('data', (d) => { log += d.toString(); });
  viteProc.stderr.on('data', (d) => { log += d.toString(); });
  for (let i = 0; i < 80; i++) {
    if (await portOpen(PORT)) return;
    await sleep(150);
  }
  throw new Error('Vite failed to start on port ' + PORT + '\n' + log);
}

const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
}

async function main() {
  await ensureVite();
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 760 }, deviceScaleFactor: 1 });
  const errors = [];
  const warnings = [];
  const failedReqs = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
    else if (m.type() === 'warning') warnings.push(m.text());
  });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => failedReqs.push(r.url() + ' :: ' + (r.failure() && r.failure().errorText)));

  await page.goto(BASE + '#lineup', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__PENJARAH && window.__PENJARAH.ready, null, { timeout: 15000 });
  await page.waitForFunction(() => window.__PENJARAH.mode === 'lineup' && window.__PENJARAH.rigs.length === 21);

  // -------------------------------------------------------------------------
  // 1. Lineup: structure, mesh budget, sharing
  // -------------------------------------------------------------------------
  const lineup = await page.evaluate(() => {
    const P = window.__PENJARAH;
    const rigs = P.rigs;
    const stats = rigs.map((r) => P.meshStats(r.rig));
    const byVariant = [0, 1, 2].map((v) => stats[v * 7]);
    // sharing: two rigs of same variant (same row) share geometries and materials
    const a = rigs[0].rig, b = rigs[1].rig;
    const pa = a.group.userData.parts, pb = b.group.userData.parts;
    const c = rigs[14].rig, pc = c.group.userData.parts;
    return {
      rigCount: rigs.length,
      byVariant,
      sharedTorso: pa.torso.geometry === pb.torso.geometry,
      sharedMat: pa.torso.material === pb.torso.material,
      sharedSack: pa.sackMesh.geometry === pb.sackMesh.geometry,
      sharedWeaponMat: pa.launcher.material === pb.launcher.material,
      variantGeomDiffers: pa.torso.geometry !== pc.torso.geometry,
      shadowY: pa.shadow.position.y, shadowScale: [pa.shadow.scale.x, pa.shadow.scale.y],
      shadowOpacity: pa.shadow.material.opacity,
    };
  });
  check('lineup has 21 rigs (3 variants x 7 anims)', lineup.rigCount === 21, `rigs=${lineup.rigCount}`);
  for (let v = 0; v < 3; v++) {
    const s = lineup.byVariant[v];
    check(`variant ${v} drawables: 17 meshes + 1 sprite + 4 outlines = 22`,
      s.meshes === 17 && s.sprites === 1 && s.outlines === 4 && s.total === 22,
      JSON.stringify(s));
  }
  check('geometries & materials shared across same-variant instances',
    lineup.sharedTorso && lineup.sharedMat && lineup.sharedSack && lineup.sharedWeaponMat,
    `torsoGeo=${lineup.sharedTorso} torsoMat=${lineup.sharedMat} sackGeo=${lineup.sharedSack} weaponMat=${lineup.sharedWeaponMat}`);
  check('variants use distinct vertex-coloured geometries', lineup.variantGeomDiffers);
  check('blob shadow rx25/rz11 @ y0.6 opacity .3',
    lineup.shadowY === 0.6 && lineup.shadowScale[0] === 25 && lineup.shadowScale[1] === 11 && Math.abs(lineup.shadowOpacity - 0.3) < 1e-6,
    `y=${lineup.shadowY} scale=${lineup.shadowScale} op=${lineup.shadowOpacity}`);

  // Lineup screenshot (frozen showcase time so every column is in a hero moment)
  await page.evaluate(() => window.__PENJARAH.freeze(1.9));
  await sleep(800);
  await page.screenshot({ path: path.join(OUT, '3d_penjarah_lineup.png') });
  console.log('saved tests/out/3d_penjarah_lineup.png');

  // -------------------------------------------------------------------------
  // 2. Closeup screenshots
  // -------------------------------------------------------------------------
  await page.setViewportSize({ width: 1400, height: 780 });
  await page.evaluate(() => { window.__PENJARAH.setMode('closeup'); window.__PENJARAH.freeze(0.4); });
  await sleep(900);
  await page.screenshot({ path: path.join(OUT, '3d_penjarah_closeup.png') });
  console.log('saved tests/out/3d_penjarah_closeup.png');
  // alternate closeup pose for a second look (windup release burst)
  await page.evaluate(() => window.__PENJARAH.freeze(2.5));
  await sleep(700);
  await page.screenshot({ path: path.join(OUT, '3d_penjarah_closeup_b.png') });
  console.log('saved tests/out/3d_penjarah_closeup_b.png');

  // -------------------------------------------------------------------------
  // 3. Behaviour probes
  // -------------------------------------------------------------------------
  const probe = await page.evaluate(() => {
    const P = window.__PENJARAH;
    const pr = P.probe({ variant: 0 });
    const parts = pr.parts;
    const settle = (anim, animT, t = 0, frames = 140) => { for (let i = 0; i < frames; i++) pr.step(anim, animT, t, 0.016, 1); };
    const snap = () => ({
      pouchZ: +parts.pouch.position.z.toFixed(3),
      pouchY: +parts.pouch.position.y.toFixed(3),
      envS: +parts.envelope.scale.x.toFixed(3),
      envVis: parts.envelope.visible,
      glowS: +parts.glow.scale.x.toFixed(2),
      glowO: +parts.glow.material.opacity.toFixed(3),
      bodyZ: +parts.body.position.z.toFixed(3),
      bodyRX: +parts.body.rotation.x.toFixed(3),
      eye: parts.eyes.material.uuid,
      scaleY: +parts.all.scale.y.toFixed(3),
    });
    const out = {};
    settle('idle', 0, 0.6, 160);
    out.idle = snap();
    const idleEye = parts.eyes.material.uuid;
    const curHeldLeg = parts.legL.rotation.x;

    // one-frame transition idle -> windup (must blend, not snap)
    pr.step('windup', 0.98, 1.0, 0.016, 1);
    out.windup1 = snap();
    settle('windup', 0.98, 1.0, 160);
    out.windup = snap();
    out.windupEyeAngry = parts.eyes.material.uuid !== idleEye;

    // attack: early (still charged / firing) vs mid (recoil + envelope gone) vs late (reloaded)
    settle('attack', 0.02, 2.0, 160);
    out.attackEarly = snap();
    settle('attack', 0.14, 2.0, 160);
    out.attackMid = snap();
    settle('attack', 0.92, 2.0, 200);
    out.attackLate = snap();

    // hit
    settle('hit', 0.03, 2.0, 160);
    out.hit = snap();
    const hitEye = parts.eyes.material.uuid;

    // stagger wobble (two samples 0.35s apart)
    settle('stagger', 0, 2.0, 160);
    const sz1 = +parts.body.rotation.z.toFixed(3);
    pr.step('stagger', 0, 2.35, 0.016, 1);
    const sz2 = +parts.body.rotation.z.toFixed(3);
    out.stagger = { sz1, sz2, eyeDizzy: parts.eyes.material.uuid === hitEye };

    // spawn crouch -> pop
    settle('spawn', 0.05, 2.0, 160);
    out.spawnLow = snap();
    settle('spawn', 0.96, 2.0, 200);
    out.spawnEnd = snap();

    // walk cycle + begin transition from idle in one frame (smooth) + group invariant
    settle('idle', 0, 4.0, 160);
    pr.step('walk', 0, 4.3, 0.016, 1);
    const wStart = Math.abs(parts.legL.rotation.x - curHeldLeg);
    settle('walk', 0, 5.0, 160);
    let legLo = 1e9, legHi = -1e9, byLo = 1e9, byHi = -1e9;
    for (let i = 0; i < 16; i++) {
      pr.step('walk', 0, 6.0 + i * 0.04, 0.016, 1);
      const lv = parts.legL.rotation.x, byv = parts.body.position.y;
      if (lv < legLo) legLo = lv; if (lv > legHi) legHi = lv;
      if (byv < byLo) byLo = byv; if (byv > byHi) byHi = byv;
    }
    out.walk = { legRange: +(legHi - legLo).toFixed(3), bobRange: +(byHi - byLo).toFixed(3), firstFrame: +wStart.toFixed(3) };
    settle('idle', 0, 4.0, 160);
    out.groupInvariant = {
      pos: pr.rig.group.position.toArray(),
      rotY: pr.rig.group.rotation.y,
      rotX: pr.rig.group.rotation.x,
    };

    // NaN check across whole rig
    let bad = 0;
    pr.rig.group.updateMatrixWorld(true);
    pr.rig.group.traverse((o) => {
      const v = [o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z, o.scale.x, o.scale.y, o.scale.z];
      for (const n of v) if (!Number.isFinite(n)) bad++;
    });
    out.nonFinite = bad;
    out.stats = pr.stats;
    out.idleEye = idleEye;
    out.hitEye = hitEye;
    pr.dispose();

    // low LOD: skip outlines
    const lo = P.probe({ variant: 1, lod: 'low' });
    out.lowStats = lo.stats;
    const v1Hi = P.probe({ variant: 1 });
    out.hiStatsV1 = v1Hi.stats;
    out.eyeMatsDistinct = lo.parts.eyes.material !== pr.parts.eyes.material;
    v1Hi.dispose();

    // dispose removes from parent and freezes update
    P.scene.add(lo.rig.group);
    lo.dispose();
    let threw = false;
    try { lo.step('idle', 0, 1, 0.016, 2); } catch (e) { threw = true; }
    out.dispose = { parentNull: lo.rig.group.parent === null, threw };

    // variant palette check (baked vertex colours differ between variants)
    const colSum = (variant) => {
      const p = P.probe({ variant });
      const sums = {};
      for (const key of ['torso', 'headMesh', 'peci', 'sackMesh']) {
        const a = p.parts[key].geometry.getAttribute('color');
        let s = 0; for (let i = 0; i < a.array.length; i += 7) s += a.array[i];
        sums[key] = +s.toFixed(3);
      }
      p.dispose();
      return sums;
    };
    out.variantSum = [colSum(0), colSum(1), colSum(2)];
    return out;
  });

  check('idle: pouch at rest, glow calm, eyes sneaky',
    probe.idle.pouchZ < 1 && probe.idle.glowS < 22 && probe.idle.bodyZ === 0,
    `pouchZ=${probe.idle.pouchZ} glowS=${probe.idle.glowS} envS=${probe.idle.envS}`);
  check('transition idle->windup blends (1st frame partial, then full draw)',
    probe.windup1.pouchZ < probe.idle.pouchZ - 0.3 && probe.windup1.pouchZ > probe.windup.pouchZ + 1.0,
    `1-frame pouchZ=${probe.windup1.pouchZ} vs full=${probe.windup.pouchZ}`);
  check('windup: pouch pulled back > 9px, envelope swells, glow grows, eyes angry',
    probe.windup.pouchZ < -9 && probe.windup.envS > 1.85 && probe.windup.glowS > 42 && probe.windup.glowO > 0.85 && probe.windupEyeAngry,
    `pouchZ=${probe.windup.pouchZ} envS=${probe.windup.envS} glowS=${probe.windup.glowS} glowO=${probe.windup.glowO} angry=${probe.windupEyeAngry}`);
  check('attack early: envelope at launcher, body recoiling back',
    probe.attackEarly.envVis && probe.attackEarly.envS > 1.2 && probe.attackEarly.bodyZ < -1.5,
    `envS=${probe.attackEarly.envS} bodyZ=${probe.attackEarly.bodyZ} pouchZ=${probe.attackEarly.pouchZ}`);
  check('attack mid: envelope fired (hidden), big glow flash, strong recoil',
    !probe.attackMid.envVis && probe.attackMid.glowS > 26 && probe.attackMid.bodyZ < -2.0,
    `envVis=${probe.attackMid.envVis} glowS=${probe.attackMid.glowS} bodyZ=${probe.attackMid.bodyZ}`);
  check('attack late: envelope reloaded/visible, pose settled',
    probe.attackLate.envVis && Math.abs(probe.attackLate.envS - 1) < 0.12 && Math.abs(probe.attackLate.bodyZ) < 0.35,
    `envVisible=${probe.attackLate.envVis} envS=${probe.attackLate.envS} bodyZ=${probe.attackLate.bodyZ}`);
  check('hit: sharp backward recoil + dizzy eyes',
    probe.hit.bodyZ < -2.6 && probe.hitEye !== probe.idleEye,
    `bodyZ=${probe.hit.bodyZ} eyeChanged=${probe.hitEye !== probe.idleEye}`);
  check('stagger: wobbling body, dizzy eyes',
    Math.abs(probe.stagger.sz1 - probe.stagger.sz2) > 0.05 && probe.stagger.eyeDizzy,
    `rotZ ${probe.stagger.sz1} -> ${probe.stagger.sz2}`);
  check('spawn: squashed crouch at start, fully popped by end',
    probe.spawnLow.scaleY < 0.82 && probe.spawnEnd.scaleY > 0.985,
    `scaleY ${probe.spawnLow.scaleY} -> ${probe.spawnEnd.scaleY}`);
  check('walk: scamper stride & bounce oscillate, eases in smoothly',
    probe.walk.legRange > 0.6 && probe.walk.bobRange > 0.8 && probe.walk.firstFrame > 0.02,
    `legRange=${probe.walk.legRange} rad bobRange=${probe.walk.bobRange} firstFrame=${probe.walk.firstFrame}`);
  check('group position / rotation never touched by update',
    probe.groupInvariant.pos.every((n) => n === 0) && probe.groupInvariant.rotY === 0 && probe.groupInvariant.rotX === 0,
    JSON.stringify(probe.groupInvariant));
  check('no NaN transforms after full anim sweep', probe.nonFinite === 0, `nonFinite=${probe.nonFinite}`);
  check('lod:low skips outlines (0 outlines, 17 meshes + 1 sprite)',
    probe.lowStats.outlines === 0 && probe.lowStats.meshes === 17 && probe.lowStats.sprites === 1,
    JSON.stringify(probe.lowStats));
  check('dispose detaches group and disables update',
    probe.dispose.parentNull && !probe.dispose.threw,
    JSON.stringify(probe.dispose));
  const vs = probe.variantSum;
  const diff = (a, b) => Object.keys(a).reduce((s, k) => s + Math.abs(a[k] - b[k]), 0);
  const colDiff = diff(vs[0], vs[1]) > 5 && diff(vs[1], vs[2]) > 5 && diff(vs[0], vs[2]) > 5;
  check('all 3 variant palettes bake distinct colours (torso/head/peci/sack)',
    colDiff, JSON.stringify(vs));

  // -------------------------------------------------------------------------
  // 4. Perf: 36 clones
  // -------------------------------------------------------------------------
  await page.setViewportSize({ width: 1440, height: 860 });
  await page.evaluate(() => { window.__PENJARAH.freeze(null); window.__PENJARAH.setMode('perf'); });
  await sleep(900);
  const perf = await page.evaluate(() => window.__PENJARAH.startMeasure(180));
  console.log('\nPerf (36 clones, 180 frames):', JSON.stringify(perf, null, 2));
  await sleep(120);
  await page.screenshot({ path: path.join(OUT, '3d_penjarah_perf.png') });
  console.log('saved tests/out/3d_penjarah_perf.png');

  const expectedCalls = 36 * 22 + 2; // rigs (22 each) + floor + stage pool; minus fired/hidden envelopes
  check('36 clones render in expected draw-call budget',
    perf.calls <= expectedCalls + 6 && perf.calls >= 36 * 22 - 16 + 2,
    `calls=${perf.calls} (full budget ${expectedCalls}), tris=${perf.triangles}`);
  check('avg CPU frame cost well under 16.7ms', perf.avgCpuMs < 16.7, `avgCpu=${perf.avgCpuMs}ms p95=${perf.p95CpuMs}ms max=${perf.maxCpuMs}ms`);
  check('frame pacing (rAF avg)', perf.avgFrameMs < 40, `avgFrame=${perf.avgFrameMs}ms (${perf.fps} fps)`);

  // -------------------------------------------------------------------------
  // 5. Zero console / page errors
  // -------------------------------------------------------------------------
  const realErrors = errors.filter((e) => !/favicon/i.test(e));
  check('zero console/page errors', realErrors.length === 0, realErrors.slice(0, 4).join(' | ') || 'clean');
  check('zero failed network requests', failedReqs.length === 0, failedReqs.slice(0, 3).join(' | ') || 'clean');
  if (warnings.length) console.log('console warnings (non-fatal):', warnings.slice(0, 6));

  const summary = {
    when: new Date().toISOString(),
    perf, expectedCalls,
    lineupStats: lineup.byVariant,
    warnings: warnings.length,
    failures: results.filter((r) => !r.ok),
  };
  fs.writeFileSync(path.join(OUT, '3d_penjarah_report.json'), JSON.stringify(summary, null, 2));

  await browser.close();
  if (viteProc) { try { viteProc.kill('SIGTERM'); } catch (e) { /* ignore */ } }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) {
    console.error('FAILED:', failed.map((f) => f.name).join('; '));
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  if (viteProc) { try { viteProc.kill('SIGTERM'); } catch (e) { /* ignore */ } }
  process.exit(1);
});
