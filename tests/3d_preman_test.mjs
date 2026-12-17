// Visual + API verification for the Preman Pasar 3D boss rig.
// Starts Vite on :5207 if needed, renders every required pose and saves tests/out/3d_preman_*.png
import { launch } from './browser.mjs';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'tests', 'out');
fs.mkdirSync(outDir, { recursive: true });
const base = 'http://127.0.0.1:5207';
const pageUrl = `${base}/tests/3d_preman_preview.html?shot=1`;

async function up() {
  try { const r = await fetch(`${base}/tests/3d_preman_preview.html`); return r.ok; } catch { return false; }
}
let viteProc = null;
if (!(await up())) {
  viteProc = spawn('npx', ['vite', '--port', '5207', '--strictPort', '--bypass-lock'], { cwd: root, stdio: 'ignore', detached: false });
  const t0 = Date.now();
  while (Date.now() - t0 < 30000 && !(await up())) await new Promise((r) => setTimeout(r, 300));
  if (!(await up())) { console.error('Vite failed to start on :5207'); process.exit(2); }
}

const REPORT = { startedAt: new Date().toISOString(), api: null, probes: {}, poses: [], errors: { console: [], page: [] }, pass: false };
const fails = [];
function check(cond, msg) { if (!cond) fails.push(msg); return cond; }

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: 1 });
const consoleErrors = [], pageErrors = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (err) => pageErrors.push(String(err)));

try {
  await page.goto(pageUrl, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForFunction(() => window.__studio && window.__studio.ready, null, { timeout: 30000 });
  await page.waitForTimeout(400);

  // ---- API / structural checks ----
  REPORT.api = await page.evaluate(async () => {
    const s = window.__studio, r = s.rig;
    const shadow = r.group.children.find((c) => c.userData && c.userData.isBlobShadow);
    const base = s.debug();
    const probe = await s.disposeProbe();
    return {
      keys: Object.keys(r).sort(),
      hasGroup: !!(r.group && r.group.isObject3D),
      height: r.height,
      shadow: shadow ? { rx: shadow.scale.x, rz: shadow.scale.y, opacity: shadow.material.opacity, y: shadow.position.y } : null,
      base,
      disposeProbe: probe,
      groupPos: r.group.position.toArray(),
      groupRotY: r.group.rotation.y,
    };
  });
  check(REPORT.api.hasGroup, 'rig.group missing');
  check(REPORT.api.height === 132, 'rig.height should be 132');
  check(['dispose', 'group', 'height', 'update'].every((k) => REPORT.api.keys.includes(k)), 'rig API keys mismatch: ' + REPORT.api.keys.join(','));
  check(REPORT.api.shadow && Math.abs(REPORT.api.shadow.rx - 60) < 0.01 && Math.abs(REPORT.api.shadow.rz - 26) < 0.01 && Math.abs(REPORT.api.shadow.opacity - 0.4) < 0.001, 'blob shadow params mismatch');
  check(REPORT.api.disposeProbe.ok, 'disposeProbe failed: ' + JSON.stringify(REPORT.api.disposeProbe));
  check(REPORT.api.groupPos.every((v) => v === 0) && REPORT.api.groupRotY === 0, 'initial group transform not identity');
  check(REPORT.api.base.meshes >= 40 && REPORT.api.base.meshes <= 70, 'mesh count out of expected 40-70 range: ' + REPORT.api.base.meshes);

  // ---- mean-colour probes: enrage should add red/gold light; swipe windup should change silhouette ----
  const idleMean = await page.evaluate(async () => {
    window.__studio.apply({ anim: 'idle', time: 1.25, frames: 60 });
    return window.__studio.meanColor();
  });
  const rageMean = await page.evaluate(async () => {
    window.__studio.apply({ anim: 'idle', time: 6.2, enraged: true, frames: 80 });
    return window.__studio.meanColor();
  });
  REPORT.probes.meanIdle = idleMean; REPORT.probes.meanEnraged = rageMean;
  check(rageMean[0] - idleMean[0] > 1.5, `enrage should raise red channel (idle ${idleMean.map((v) => v.toFixed(1))} vs enraged ${rageMean.map((v) => v.toFixed(1))})`);

  const windLo = await page.evaluate(async () => {
    return window.__studio.apply({ anim: 'windup', animT: 0.12, time: 1.0, frames: 40 }).box.max[1];
  });
  const windHi = await page.evaluate(async () => {
    return window.__studio.apply({ anim: 'windup', animT: 0.95, time: 1.0, frames: 40 }).box.max[1];
  });
  REPORT.probes.windupBoxTop = { low: windLo, high: windHi };
  check(windHi > windLo + 8, `windup should raise the golok: boxTop ${windLo.toFixed(1)} -> ${windHi.toFixed(1)}`);

  // ---- pose screenshots ----
  const poses = [
    { name: 'idle', label: 'IDLE', spec: { preset: 'idle', anim: 'idle', time: 1.25, cam: 'tight', frames: 54 } },
    { name: 'walk', label: 'WALK', spec: { preset: 'walk', anim: 'walk', time: 0.31, cam: 'tight', frames: 46 } },
    { name: 'windup', label: 'WINDUP', spec: { preset: 'windup', anim: 'windup', animT: 0.92, time: 3.1, frames: 48 } },
    { name: 'swipe', label: 'SWIPE', spec: { preset: 'swipe', anim: 'attack', attackKind: 'swipe', animT: 0.51, time: 1.0, frames: 30 } },
    { name: 'slam', label: 'SLAM', spec: { preset: 'slam', anim: 'attack', attackKind: 'slam', animT: 0.54, time: 1.0, frames: 30 } },
    { name: 'charge', label: 'CHARGE', spec: { preset: 'charge', anim: 'attack', attackKind: 'charge', animT: 0.3, time: 0.14, cam: 'tight', frames: 42 } },
    { name: 'sweep', label: 'SWEEP', spec: { preset: 'sweep', anim: 'attack', attackKind: 'sweep', animT: 0.64, time: 1.0, frames: 28 } },
    { name: 'roar', label: 'ROAR', spec: { preset: 'roar', anim: 'roar', animT: 0.45, time: 1.0, frames: 44 } },
    { name: 'enraged_idle', label: 'ENRAGED IDLE', spec: { preset: 'enraged', anim: 'idle', time: 6.2, enraged: true, cam: 'tight', frames: 76 } },
    { name: 'stagger', label: 'STAGGER', spec: { preset: 'stagger', anim: 'stagger', animT: 0.5, time: 0.8, frames: 44 } },
    { name: 'spawn', label: 'SPAWN', spec: { preset: 'spawn', anim: 'spawn', animT: 0.12, time: 1.0, frames: 34 } },
    { name: 'hit', label: 'HIT', spec: { preset: 'hit', anim: 'hit', animT: 0.22, time: 0.33, cam: 'tight', frames: 28 } },
    { name: 'cast', label: 'CAST', spec: { preset: 'cast', anim: 'attack', attackKind: 'cast', animT: 0.5, time: 1.4, frames: 46 } },
  ];
  for (const p of poses) {
    const info = await page.evaluate((sp) => window.__studio.apply(sp), p.spec);
    await page.waitForTimeout(90);
    const file = path.join(outDir, `3d_preman_${p.name}.png`);
    await page.screenshot({ path: file });
    const ok = check(info.groupPos.every((v) => v === 0) && info.groupRotY === 0, `${p.name}: rig.group transform was modified by update()`);
    check(fs.existsSync(file) && fs.statSync(file).size > 30000, `${p.name}: screenshot missing/tiny`);
    REPORT.poses.push({ name: p.name, file: path.relative(root, file), spec: p.spec, debug: info, transformUntouched: ok });
    console.log(`captured ${p.name.padEnd(13)} meshes=${info.meshes} outlines=${info.outlines} sprites=${info.sprites} boxTop=${info.box.max[1].toFixed(1)}`);
  }

  // ---- API accepts extra field combinations without error ----
  const extra = await page.evaluate(() => {
    const res = [];
    const s = window.__studio;
    res.push(s.apply({ anim: 'cast', animT: 0.4, time: 2.0, frames: 10 }));
    res.push(s.apply({ anim: 'summon', animT: 0.4, time: 2.0, frames: 10 }));
    res.push(s.apply({ anim: 'attack', attackKind: 'roar', animT: 0.5, time: 2.0, frames: 10 }));
    res.push(s.apply({ anim: 'attack', attackKind: 'sweep', animT: 0.99, time: 2.0, frames: 12 }));
    res.push(s.apply({ anim: 'idle', animT: 0, time: 3.0, frames: 12 }));
    return res.map((r) => ({ anim: r.anim, kind: r.attackKind, rotY: r.groupRotY, pos: r.groupPos }));
  });
  REPORT.probes.variants = extra;
  check(extra.every((v) => v.pos.every((n) => n === 0) && v.rotY === 0), 'variant update modified group transform');

  // reset to idle for final beauty state
  await page.evaluate(() => window.__studio.apply({ preset: 'idle', anim: 'idle', time: 1.25, frames: 50, label: 'IDLE' }));

  // ---- live (non-shot) page: controls, transitions, orbit of states all stay error-free ----
  const live = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const liveConsole = [], livePage = [];
  live.on('console', (m) => { if (m.type() === 'error') liveConsole.push(m.text()); });
  live.on('pageerror', (err) => livePage.push(String(err)));
  await live.goto(`${base}/tests/3d_preman_preview.html`, { waitUntil: 'networkidle', timeout: 30000 });
  await live.waitForFunction(() => window.__studio && window.__studio.ready, null, { timeout: 30000 });
  await live.waitForTimeout(500);
  const liveInfo = await live.evaluate(async () => {
    const out = { clicked: [], liveMoved: false, posesAdded: 0 };
    const btns = [...document.querySelectorAll('.controls button')];
    out.posesAdded = btns.length;
    for (const b of [btns[0], btns[1], btns[2], btns[3], btns[4]]) {
      if (!b) continue;
      b.click();
      await new Promise((r) => setTimeout(r, 240));
      out.clicked.push(b.dataset.preset);
    }
    const d = window.__studio.debug();
    out.liveMoved = d.box.max[1] > 150;
    out.liveState = { anim: d.anim, kind: d.attackKind, animT: d.animT, enraged: d.enraged, groupPos: d.groupPos, groupRotY: d.groupRotY };
    return out;
  });
  REPORT.probes.live = { info: liveInfo, consoleErrors: liveConsole.slice(), pageErrors: livePage.slice() };
  check(liveInfo.posesAdded >= 10, 'live page controls missing');
  check(liveConsole.length === 0, 'live console errors: ' + liveConsole.join(' | '));
  check(livePage.length === 0, 'live page errors: ' + livePage.join(' | '));
  check(!liveInfo.liveState || (liveInfo.liveState.groupPos.every((v) => v === 0) && liveInfo.liveState.groupRotY === 0), 'live update moved rig.group');
  await live.close();
} catch (err) {
  fails.push('exception: ' + (err && err.stack || err));
  REPORT.fatal = String(err && err.stack || err);
}

REPORT.errors.console = consoleErrors;
REPORT.errors.page = pageErrors;
check(consoleErrors.length === 0, 'console errors: ' + consoleErrors.join(' | '));
check(pageErrors.length === 0, 'page errors: ' + pageErrors.join(' | '));
REPORT.fails = fails;
REPORT.pass = fails.length === 0;
REPORT.finishedAt = new Date().toISOString();
fs.writeFileSync(path.join(outDir, '3d_preman_report.json'), JSON.stringify(REPORT, null, 2));

await browser.close();
if (viteProc) { try { viteProc.kill('SIGTERM'); } catch (_) { /* ignore */ } }

console.log(`\nAPI: height=${REPORT.api && REPORT.api.height} meshes=${REPORT.api && REPORT.api.base.meshes} outlines=${REPORT.api && REPORT.api.base.outlines} sprites=${REPORT.api && REPORT.api.base.sprites}`);
console.log(`Errors: console=${consoleErrors.length} page=${pageErrors.length}`);
if (fails.length) { console.error('FAIL:\n - ' + fails.join('\n - ')); process.exit(1); }
console.log('PASS — ' + REPORT.poses.length + ' pose screenshots written to tests/out/3d_preman_*.png');
