// SATRIA AMUK 3D — LODAYA hero rig verification + contact sheet.
// Usage: node tests/3d_lodaya_test.mjs  (self-hosts Vite on :5201 if not already running)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { launch } from './browser.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'out');
const PORT = 5201;
const PREVIEW_URL = `http://127.0.0.1:${PORT}/tests/3d_lodaya_preview.html`;
const TAU = Math.PI * 2;

let failures = 0;
const notes = [];
function assert(cond, msg) {
  if (cond) { console.log(`  ok  ${msg}`); }
  else { failures++; console.error(`FAIL  ${msg}`); }
}
const near = (v, target, eps, msg) => assert(Math.abs(v - target) <= eps, `${msg} (got ${v}, expected ${target} ±${eps})`);

async function serverUp() {
  try {
    const r = await fetch(PREVIEW_URL, { signal: AbortSignal.timeout(1500) });
    return r.ok;
  } catch { return false; }
}
async function ensureServer() {
  if (await serverUp()) { console.log('• reusing Vite server on :' + PORT); return null; }
  console.log('• starting Vite (E2E=1) on :' + PORT + ' ...');
  const proc = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--bypass-lock'], {
    cwd: ROOT, env: { ...process.env, E2E: '1' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  proc.stdout.on('data', (d) => { log += String(d); });
  proc.stderr.on('data', (d) => { log += String(d); });
  const start = Date.now();
  while (Date.now() - start < 30000) {
    if (log.includes('Local:')) break;
    await new Promise((r) => setTimeout(r, 150));
  }
  for (let i = 0; i < 60; i++) {
    if (await serverUp()) return proc;
    await new Promise((r) => setTimeout(r, 200));
  }
  proc.kill('SIGTERM');
  throw new Error('Vite did not become ready on :' + PORT + '\n' + log);
}

function pngSize(buf) {
  // PNG IHDR width/height at bytes 16..23
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await ensureServer();
  const browser = await launch();
  let context, page, compPage;
  try {
    context = await browser.newContext({ viewport: { width: 960, height: 720 }, deviceScaleFactor: 1 });
    page = await context.newPage();
    const pageErrors = [], consoleErrors = [], failedRequests = [];
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('requestfailed', (r) => { if (!r.url().startsWith('data:')) failedRequests.push(`${r.url()} — ${r.failure()?.errorText}`); });

    await page.goto(PREVIEW_URL, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__lodaya && window.__lodaya.ready === true, null, { timeout: 15000 });

    console.log('\n[1] API & structure');
    const stats = await page.evaluate(() => window.__lodaya.stats());
    console.log('  stats:', JSON.stringify(stats));
    near(stats.height, 116, 0.001, 'rig.height === 116');
    assert(!!stats.shadow, 'contains own blobShadow');
    if (stats.shadow) {
      near(stats.shadow.rx, 34, 0.01, 'shadow rx ~34');
      near(stats.shadow.rz, 15, 0.01, 'shadow rz ~15');
      near(stats.shadow.opacity, 0.34, 0.002, 'shadow opacity ~0.34');
    }
    assert(stats.meshes >= 40 && stats.meshes <= 110, `mesh count reasonable incl. outlines (${stats.meshes})`);
    assert(stats.outlines >= 14, `inverted-hull ink outlines present (${stats.outlines})`);
    assert(stats.sprites >= 3, `aura sprites present (${stats.sprites})`);
    assert(stats.groupPos.every((v) => v === 0), 'group.position starts at origin');

    console.log('\n[2] API tolerates missing args / no top-level DOM');
    const threw = await page.evaluate(() => {
      try {
        const r = window.__lodaya.rig;
        r.update();
        r.update({});
        r.update({ state: 'run' }, 1 / 60, 0.1);
        r.update({ state: 'ult' });
        r.update({ state: 'attack', attackStep: 2, attackT: 0.5 }, 1 / 60, 0.2);
        r.update({ state: 'unknown' }, 0, 0.3);
        return null;
      } catch (e) { return String(e && e.stack || e); }
    });
    assert(threw === null, 'update() accepts undefined anim/dt/time' + (threw ? ' — ' + threw : ''));

    console.log('\n[3] Idle settle, bounds & return-to-idle');
    await page.evaluate(() => { window.__lodaya.setView('front'); window.__lodaya.simulate({ state: 'idle', seconds: 2.5, timeStart: 0 }); });
    const bounds = await page.evaluate(() => window.__lodaya.bodyBounds());
    console.log('  idle bounds:', JSON.stringify(bounds));
    assert(bounds.max[1] >= 111 && bounds.max[1] <= 120, `visual top ≈ height target (${bounds.max[1].toFixed(2)})`);
    assert(bounds.min[1] >= -2 && bounds.min[1] <= 3, `feet on ground plane (min y ${bounds.min[1].toFixed(2)})`);
    assert(bounds.max[0] - bounds.min[0] > 35, 'broad silhouette width');
    const pIdle = await page.evaluate(() => window.__lodaya.probe());
    assert(pIdle.groupPos.every((v) => v === 0), 'group.position untouched by idle update');
    assert(pIdle.auraVisible === 0, 'aura hidden in idle');
    assert(pIdle.emissive !== null && pIdle.emissive < 0.25, `claws cool in idle (emissive ${pIdle.emissive})`);

    console.log('\n[4] Run cycle (8Hz) with moving moveT');
    const runSamples = await page.evaluate(() => {
      const L = window.__lodaya, rig = L.rig;
      const out = [];
      let t = 5.0;
      for (let i = 0; i < 120; i++) {
        t += 1 / 60;
        rig.update({ state: 'run', moveT: t, t: 0, time: t }, 1 / 60, t);
        if (i === 29 || i === 37 || i === 45 || i === 119) out.push(L.probe());
      }
      L.render();
      return out;
    });
    const legDelta = Math.abs(runSamples[0].joints.legL[0] - runSamples[1].joints.legL[0]);
    const armDelta = Math.abs(runSamples[0].joints.armR[0] - runSamples[1].joints.armR[0]);
    assert(legDelta > 0.15, `run legs cycle over time (ΔlegL=${legDelta.toFixed(2)})`);
    assert(armDelta > 0.1, `run arms swing (ΔarmR=${armDelta.toFixed(2)})`);
    assert(runSamples.every((s) => s.groupPos.every((v) => v === 0)), 'group.position untouched by run');
    // transition back to idle must settle smoothly and fully
    const returnProbe = await page.evaluate(() => {
      const L = window.__lodaya;
      L.simulate({ state: 'idle', seconds: 1.5, timeStart: 8 });
      return L.probe();
    });
    assert(Math.abs(returnProbe.joints.armR[0] - (-0.28)) < 0.25, `run returns smoothly to idle arm pose (armR.x=${returnProbe.joints.armR[0]})`);
    near(returnProbe.motionRotY, 0, 0.001, 'spin cleared after run');

    console.log('\n[5] Attack step 3 spin plumbing');
    const spinProbe = await page.evaluate(() => {
      const L = window.__lodaya;
      L.simulate({ state: 'attack', step: 3, seconds: 0.6, holdAt: 1.0, hold: 0.5, timeStart: 9 });
      return L.probe();
    });
    near(spinProbe.motionRotY, TAU, 0.01, 'attack step 3 completes full 360° spin (≡ 2π)');
    const spinAfter = await page.evaluate(() => {
      const L = window.__lodaya;
      L.simulate({ state: 'idle', seconds: 0.8, timeStart: 10.2 });
      return L.probe();
    });
    near(spinAfter.motionRotY, 0, 0.001, 'spin resets cleanly on return to idle (no backward twirl)');

    console.log('\n[6] Pose gallery screenshots');
    const probes = {};
    async function shot(name, view, spec) {
      await page.evaluate(({ view, spec }) => {
        const L = window.__lodaya;
        L.setView(view);
        return L.simulate(spec);
      }, { view, spec });
      const file = path.join(OUT, `3d_lodaya_${name}.png`);
      const buf = await page.locator('#stage').screenshot({ path: file });
      const sz = pngSize(buf);
      assert(sz.w === 960 && sz.h === 720, `screenshot ${name} 960x720 (${sz.w}x${sz.h})`);
      probes[name] = await page.evaluate(() => window.__lodaya.probe());
      return file;
    }

    const shots = [
      ['idle_front', 'front', { state: 'idle', seconds: 3.0, timeStart: 0.2 }],
      ['idle_back', 'back', { state: 'idle', seconds: 0.6, timeStart: 3.2 }],
      ['run', 'action', { state: 'run', seconds: 1.25, timeStart: 4.0, moveT: 0.033 }],
      ['dash', 'action', { state: 'dash', seconds: 1.25, timeStart: 5.5 }],
      ['attack0', 'action', { state: 'attack', step: 0, seconds: 0.72, holdAt: 0.60, hold: 0.85, timeStart: 7.0 }],
      ['attack1', 'front', { state: 'attack', step: 1, seconds: 0.72, holdAt: 0.60, hold: 0.85, timeStart: 8.8 }],
      ['attack2', 'action', { state: 'attack', step: 2, seconds: 0.74, holdAt: 0.60, hold: 0.85, timeStart: 10.6 }],
      ['attack3', 'front', { state: 'attack', step: 3, seconds: 0.70, holdAt: 0.56, hold: 0.85, timeStart: 12.4 }],
      ['heavy', 'action', { state: 'heavy', seconds: 1.4, timeStart: 14.2 }],
      ['ult', 'front', { state: 'ult', seconds: 1.9, timeStart: 16.0 }],
      ['hit', 'front', { state: 'hit', seconds: 0.45, timeStart: 18.2 }],
      ['down', 'front', { state: 'down', seconds: 1.35, timeStart: 19.0 }],
      ['victory', 'front', { state: 'victory', seconds: 1.35, timeStart: 20.6 }],
    ];
    const files = {};
    for (const [name, view, spec] of shots) {
      files[name] = await shot(name, view, spec);
      console.log(`  shot ${name} -> ${path.relative(ROOT, files[name])}`);
    }

    console.log('\n[7] Animation quality checks from gallery probes');
    // Distinct attack poses
    const diff = (a, b, joint) => Math.hypot(...a.joints[joint].slice(0, 3).map((v, i) => v - b.joints[joint][i]));
    assert(diff(probes.attack0, probes.attack1, 'armR') > 0.6, `attack 0 vs 1: right arm pose distinct (Δ=${diff(probes.attack0, probes.attack1, 'armR').toFixed(2)})`);
    assert(diff(probes.attack0, probes.attack1, 'armL') > 0.6, `attack 0 vs 1: left arm pose distinct (Δ=${diff(probes.attack0, probes.attack1, 'armL').toFixed(2)})`);
    assert(diff(probes.attack2, probes.attack0, 'armL') > 0.5 && diff(probes.attack2, probes.attack1, 'armR') > 0.5, 'attack 2 double-palm differs from single slashes');
    assert(probes.attack3.motionRotY > 2.0 && probes.attack3.motionRotY < TAU - 0.15, `attack 3 mid-strike is mid-spin (rotY=${probes.attack3.motionRotY})`);
    assert(Math.abs(probes.attack3.joints.torso[1]) < 0.45, 'attack 3 torso near neutral during flurry');
    assert(Math.abs(probes.attack0.joints.torso[1]) > 0.16, `attack 0 torso twist during strike (${probes.attack0.joints.torso[1]})`);
    // Heavy / dash / ult
    assert(probes.heavy.motionY < -5 && probes.dash.motionY < -5, `heavy & dash are low pose (heavy y=${probes.heavy.motionY}, dash y=${probes.dash.motionY})`);
    assert(Math.abs(probes.heavy.joints.torso[0]) > 0.5, `heavy leans forward (${probes.heavy.joints.torso[0]})`);
    assert(probes.ult.motionY > 6, `ult floats/rises (motionY=${probes.ult.motionY})`);
    assert(probes.ult.emissive > 0.7, `ult claws blaze emissive (${probes.ult.emissive})`);
    assert(probes.ult.auraVisible >= 3, `ult gold aura sprites visible (${probes.ult.auraVisible})`);
    assert(probes.hit.motionZ < -2, `hit recoils backward (rootZ=${probes.hit.motionZ})`);
    assert(probes.down.motionY < -15, `down kneels low (motionY=${probes.down.motionY})`);
    assert(Math.abs(probes.down.joints.kneeR[0]) > 1.5, `down right knee folds (${probes.down.joints.kneeR[0]})`);
    assert(probes.victory.joints.armR[0] < -2.2 && probes.victory.joints.armL[0] < -2.2, 'victory raises both claws');
    assert(Object.values(probes).every((p) => p.groupPos.every((v) => v === 0)), 'group.position remains untouched in every state');

    // Smooth return to idle after victory
    const backToIdle = await page.evaluate(() => {
      const L = window.__lodaya;
      L.setView('front');
      L.simulate({ state: 'idle', seconds: 2.0, timeStart: 22.5 });
      return L.probe();
    });
    assert(backToIdle.auraVisible === 0, 'aura fades out on return to idle');
    assert(backToIdle.emissive < 0.25, `claws cool on return to idle (${backToIdle.emissive})`);
    assert(Math.abs(backToIdle.joints.armR[0] - (-0.28)) < 0.25 && Math.abs(backToIdle.joints.armL[0] - (-0.34)) < 0.25, 'victory returns smoothly to idle guard pose');
    near(backToIdle.shadowOpacity, 0.34, 0.02, 'blob shadow opacity restored in idle');

    console.log('\n[8] Contact sheet composite');
    const tiles = [
      ['idle_front', 'LODAYA — HEROIC IDLE'], ['idle_back', 'BACK VIEW — TIGER TAIL & CREST'],
      ['run', 'RUN — 8Hz STRIDE'], ['dash', 'DASH — LOW LUNGE'],
      ['attack0', 'ATTACK 0 — RIGHT CLAW SLASH'], ['attack3', 'ATTACK 3 — SPINNING FLURRY'],
      ['attack2', 'ATTACK 2 — DOUBLE PALM LUNGE'], ['heavy', 'HEAVY — TIGER CLAW CHARGE'],
      ['ult', 'ULT — MACAN PUTIH ROAR'], ['hit', 'HIT — RECOIL'],
      ['down', 'DOWN — KNEEL'], ['victory', 'VICTORY — CLAWS RAISED'],
    ];
    const dataUrls = tiles.map(([name]) => 'data:image/png;base64,' + fs.readFileSync(files[name]).toString('base64'));
    compPage = await context.newPage();
    await compPage.setContent('<!doctype html><html><body style="margin:0;background:#041214"></body></html>');
    const dataUrl = await compPage.evaluate(async ({ tiles, dataUrls }) => {
      const cols = 4, rows = 3, TW = 480, TH = 360, HEAD = 68, W = cols * TW, H = rows * TH + HEAD;
      const imgs = await Promise.all(dataUrls.map((u) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = u; })));
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#04171a'; ctx.fillRect(0, 0, W, H);
      // header band
      const hg = ctx.createLinearGradient(0, 0, W, 0);
      hg.addColorStop(0, '#061c1f'); hg.addColorStop(0.5, '#0d3336'); hg.addColorStop(1, '#061c1f');
      ctx.fillStyle = hg; ctx.fillRect(0, 0, W, HEAD);
      ctx.fillStyle = '#f6b93b'; ctx.fillRect(0, HEAD - 4, W, 4);
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f4ecdd'; ctx.font = '900 27px system-ui, -apple-system, Segoe UI, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('SATRIA AMUK 3D  /  LODAYA', 26, HEAD / 2 + 1);
      const tw = ctx.measureText('SATRIA AMUK 3D  /  LODAYA').width;
      ctx.fillStyle = '#e23b2e'; ctx.fillRect(26 + tw + 16, HEAD / 2 - 3, 42, 6);
      ctx.fillStyle = '#9fd9d2'; ctx.font = '700 15px system-ui, -apple-system, Segoe UI, sans-serif'; ctx.textAlign = 'right';
      ctx.fillText('MACAN PUTIH PASUNDAN  ·  POWER BRAWLER  ·  PROCEDURAL THREE.JS RIG', W - 26, HEAD / 2 + 2);
      for (let i = 0; i < tiles.length; i++) {
        const col = i % cols, row = (i / cols) | 0, x = col * TW, y = HEAD + row * TH;
        ctx.drawImage(imgs[i], x, y, TW, TH);
        // label plate
        const g = ctx.createLinearGradient(0, y + TH - 74, 0, y + TH);
        g.addColorStop(0, 'rgba(3,14,15,0)'); g.addColorStop(1, 'rgba(3,14,15,0.92)');
        ctx.fillStyle = g; ctx.fillRect(x, y + TH - 74, TW, 74);
        ctx.fillStyle = '#f6b93b'; ctx.font = '900 13px system-ui, sans-serif'; ctx.textAlign = 'left';
        ctx.fillText(String(i + 1).padStart(2, '0'), x + 18, y + TH - 22);
        ctx.fillStyle = '#f4ecdd'; ctx.font = '800 17px system-ui, -apple-system, Segoe UI, sans-serif';
        ctx.fillText(tiles[i][1], x + 48, y + TH - 21);
        ctx.strokeStyle = 'rgba(246,185,59,0.28)'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, TW - 2, TH - 2);
      }
      return { url: c.toDataURL('image/png'), w: W, h: H };
    }, { tiles, dataUrls });
    const contactBuf = Buffer.from(dataUrl.url.split(',')[1], 'base64');
    const contactPath = path.join(OUT, '3d_lodaya_contact.png');
    fs.writeFileSync(contactPath, contactBuf);
    const csz = pngSize(contactBuf);
    assert(csz.w === 1920 && csz.h === 1148, `contact sheet 1920x1148 (${csz.w}x${csz.h})`);
    assert(contactBuf.length > 200000, `contact sheet has image content (${(contactBuf.length / 1024).toFixed(0)} KiB)`);
    console.log('  contact sheet ->', path.relative(ROOT, contactPath));

    console.log('\n[9] Dispose safety');
    const disp = await page.evaluate(async () => {
      const mod = await import('/src/three/models_hero_lodaya.js');
      const g = mod.createLodaya3D();
      g.update({ state: 'ult' }, 1 / 60, 0.2);
      const before = g.group.children.length;
      g.dispose();
      const after = g.group.children.length;
      const main = window.__lodaya.rig;
      main.dispose();
      const mainAfter = main.group.children.length;
      window.__lodaya.render();
      return { before, after, mainAfter, height: g.height };
    });
    assert(disp.before > 0 && disp.after === 0, 'dispose() clears a fresh rig group');
    assert(disp.mainAfter === 0, 'dispose() clears the preview rig group');
    near(disp.height, 116, 0.001, 'disposed rig keeps height contract');

    console.log('\n[10] Console / page errors');
    assert(pageErrors.length === 0, 'zero page errors' + (pageErrors.length ? ' — ' + pageErrors.join(' | ') : ''));
    assert(consoleErrors.length === 0, 'zero console errors' + (consoleErrors.length ? ' — ' + consoleErrors.join(' | ') : ''));
    assert(failedRequests.length === 0, 'zero failed requests' + (failedRequests.length ? ' — ' + failedRequests.join(' | ') : ''));

    notes.push(`meshes=${stats.meshes} (${stats.visibleMeshes} shaded + ${stats.outlines} ink outlines), sprites=${stats.sprites}, materials=${stats.materials}, triangles≈${Math.round(stats.tris)}`);
    notes.push(`idle bounds: min [${bounds.min.map((v) => v.toFixed(1)).join(', ')}] max [${bounds.max.map((v) => v.toFixed(1)).join(', ')}]`);
    notes.push(`contact sheet: ${path.relative(ROOT, contactPath)}`);

    console.log('\n================ SUMMARY ================');
    for (const n of notes) console.log('• ' + n);
    if (failures) { console.error(`\nRESULT: FAIL (${failures} failing assertions)`); process.exitCode = 1; }
    else { console.log('\nRESULT: PASS — all assertions green, screenshots written to tests/out/3d_lodaya_*.png'); }
  } finally {
    try { if (compPage) await compPage.close(); } catch { /* noop */ }
    try { if (context) await context.close(); } catch { /* noop */ }
    try { await browser.close(); } catch { /* noop */ }
    if (server) { try { server.kill('SIGTERM'); } catch { /* noop */ } }
  }
}

main().catch((e) => { console.error('TEST CRASH:', e && e.stack || e); process.exitCode = 1; });
