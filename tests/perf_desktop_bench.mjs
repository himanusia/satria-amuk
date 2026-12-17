// Scratch perf benchmark — desktop 1440x900 DPR1. Writes JSON to tests/out/perf_desktop_raw.json
import { launch } from './browser.mjs';
import fs from 'node:fs';
const BASE = 'http://localhost:5233/';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const OUT = {};
const errs = [];

const SAMPLER = () => {
  window.__startSample = (ms, tag = '') => {
    window.__sampleResult = null;
    const g = window.__satria.game;
    const t0 = performance.now(); let last = t0; const ft = []; const rec = []; let n = 0;
    const snap = (now, d) => ({ t: +(now - t0).toFixed(0), ft: +d.toFixed(1), calls: g._perf.calls, tris: g._perf.tris, part: g.particles3 ? g.particles3.stats().active : 0, dpr: +g.dpr.toFixed(3), scale: +g._adaptiveScale.toFixed(2), fpsGov: g._perf.fps, alive: g.enemies.filter(e => !e.dead).length, proj: g.projectiles.length, fx: g.fx.length });
    rec.push(snap(t0, 0));
    function tick(now) {
      const d = now - last; last = now; ft.push(d); n++;
      rec.push(snap(now, d));
      if (now - t0 < ms) requestAnimationFrame(tick);
      else {
        const s = [...ft].sort((a, b) => a - b);
        const dur = now - t0;
        const sum = ft.reduce((a, b) => a + b, 0);
        const recs = rec.slice(1);
        const avg = (k) => +(recs.reduce((a, r) => a + (r[k] || 0), 0) / Math.max(1, recs.length)).toFixed(1);
        const max = (k) => Math.max(...recs.map(r => r[k] || 0));
        const pct = (q) => +s[Math.min(s.length - 1, Math.max(0, Math.ceil(q * s.length) - 1))].toFixed(2);
        const info = g.renderer3.info;
        window.__sampleResult = {
          tag, ms, frames: n, durMs: +dur.toFixed(0),
          fpsAvg: +(n / (dur / 1000)).toFixed(1),
          minFps: +(1000 / s[s.length - 1]).toFixed(1), maxFps: +(1000 / s[0]).toFixed(1),
          avgMs: +(sum / n).toFixed(2), p50Ms: pct(0.5), p95Ms: pct(0.95), p99Ms: pct(0.99), maxMs: +s[s.length - 1].toFixed(1),
          hitches25: ft.filter(x => x > 25).length, hitches50: ft.filter(x => x > 50).length,
          callsAvg: Math.round(avg('calls')), callsMax: max('calls'), trisAvg: Math.round(avg('tris')), trisMax: max('tris'),
          partMax: max('part'), partAvg: Math.round(avg('part')), aliveMax: max('alive'), aliveEnd: recs[recs.length - 1]?.alive,
          dprEnd: +g.dpr.toFixed(3), scaleEnd: +g._adaptiveScale.toFixed(2), govFps: g._perf.fps,
          mem: { geoms: info.memory.geometries, tex: info.memory.textures, programs: info.programs ? info.programs.length : 0 },
          state: { alive: g.enemies.filter(e => !e.dead).length, enemies: g.enemies.length, maxAlive: g.stage.maxAlive, spawned: g.spawned, kills: g.stats.kills, ultsUsed: g.stats.ultsUsed, ult: !!g.player.ult, boss: g.boss ? { kind: g.boss.kind, phase: g.boss.phase, state: g.boss.state, hp: Math.round(g.boss.hp) } : null },
          top: ft.map((d, i) => ({ ms: +d.toFixed(1), ...recs[i] })).sort((a, b) => b.ms - a.ms).slice(0, 8),
          rec,
        };
      }
    }
    requestAnimationFrame(tick);
  };
};

const ATTRIB = () => {
  window.__attrib = () => {
    const g = window.__satria.game, r = g.renderer3;
    const visibleRoots = (arr) => arr.filter(o => o && o.visible !== false && o.parent);
    const pool = (k) => (g._gruntPools?.[k] || []).map(r => r.group).filter(o => o.visible);
    const cats = {
      world: visibleRoots([g.world3?.current?.group]),
      hero: visibleRoots(Object.values(g.heroRigs || {}).map(r => r.group).filter(o => o.visible)),
      grunts: visibleRoots([...pool('tikus'), ...pool('penjarah'), ...pool('perisai')]),
      boss: visibleRoots([g._bossRig?.group]),
      destructibles: visibleRoots([...(g._destrRigs?.values() || [])].map(r => r.group)),
      pickups: visibleRoots([...(g._pickupRigs?.values() || [])].map(r => r.group)),
      projectiles: visibleRoots([...(g._projRigs?.values() || [])].map(r => r.group)),
      extras: visibleRoots([...g._extraRigs || []].map(r => r.group)),
      particles: visibleRoots([g.particles3?.group]),
      combatFx: visibleRoots([g.combatFx3?.root]),
      ultFx: visibleRoots((g.ultFx3?.effects || []).map(e => e.root)),
      markers: visibleRoots([g.markers3?.group]),
      impact: visibleRoots([g.impact3?.group]),
    };
    const meas = () => { g.render(); return { calls: r.info.render.calls, tris: r.info.render.triangles }; };
    const base = meas();
    const res = { base, cats: {}, sceneChildNames: g.scene.children.map(o => o.name || o.type).slice(0, 30) };
    for (const [k, roots] of Object.entries(cats)) {
      const was = roots.map(o => o.visible);
      roots.forEach(o => { o.visible = false; });
      const m = meas();
      roots.forEach((o, i) => { o.visible = was[i]; });
      const meshes = []; let drawsEst = 0, trisEst = 0;
      const seen = new Set();
      for (const root of roots) root.traverse(o => {
        if (o.isMesh || o.isPoints || o.isLine || o.isSprite) {
          if (!o.visible) return;
          let p = o, vis = true; while (p && p !== root.parent) { if (p.visible === false) { vis = false; break; } p = p.parent; }
          if (!vis) return;
          meshes.push(o);
          let d = 1;
          if (o.isMesh && Array.isArray(o.material) && o.geometry?.groups?.length) d = o.geometry.groups.length;
          drawsEst += d;
          const tri = o.geometry ? (o.geometry.index ? o.geometry.index.count : (o.geometry.attributes.position?.count || 0)) / 3 : 0;
          trisEst += tri * (o.isInstancedMesh ? o.count : 1);
        }
      });
      res.cats[k] = { roots: roots.length, dc: base.calls - m.calls, dTris: base.tris - m.tris, objs: meshes.length, drawsEst, trisEst: Math.round(trisEst) };
    }
    meas();
    const accounted = Object.values(res.cats).reduce((a, c) => a + c.dc, 0);
    res.unaccounted = base.calls - accounted;
    return res;
  };
};

const RIGINFO = () => {
  window.__rigInfo = (root) => {
    if (!root) return null;
    let meshes = 0, visMeshes = 0, draws = 0, tris = 0, materials = new Set(), geoms = new Set(), groups = 0, sprites = 0, points = 0, lines = 0, mats = 0, multiMat = 0;
    root.traverse(o => {
      if (o.isGroup) groups++;
      if (o.isMesh || o.isSprite || o.isPoints || o.isLine) {
        let vis = true, p = o; while (p) { if (p.visible === false) { vis = false; break; } p = p.parent; }
        if (!vis) return;
        visMeshes++;
        if (o.isMesh) meshes++;
        if (o.isSprite) sprites++;
        if (o.isPoints) points++;
        if (o.isLine) lines++;
        let d = 1;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        if (Array.isArray(o.material)) multiMat++;
        mats.forEach(m => materials.add(m));
        if (o.geometry) {
          geoms.add(o.geometry);
          const tri = (o.geometry.index ? o.geometry.index.count : (o.geometry.attributes.position?.count || 0)) / 3;
          if (Array.isArray(o.material) && o.geometry.groups?.length) d = o.geometry.groups.length;
          tris += tri * (o.isInstancedMesh ? o.count : 1);
        }
        draws += d;
      }
    });
    return { meshes, visMeshes, draws, tris: Math.round(tris), groups, sprites, points, lines, materials: materials.size, geoms: geoms.size, multiMat };
  };
};

const b = await launch();
async function newPage(ctx) {
  const p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(`[${m.type()}] ${m.text().slice(0, 260)}`); });
  p.on('pageerror', e => errs.push(`[pageerror] ${e.message.slice(0, 260)}`));
  await p.addInitScript(SAMPLER); await p.addInitScript(ATTRIB); await p.addInitScript(RIGINFO);
  return p;
}
const startSample = async (p, ms, tag) => { await p.evaluate(([ms, tag]) => window.__startSample(ms, tag), [ms, tag]); };
const getSample = async (p) => { await p.waitForFunction(() => window.__sampleResult !== null, null, { timeout: 30000 }); return await p.evaluate(() => window.__sampleResult); };
const stripRec = (s) => { const { rec, ...rest } = s; return rest; };

// ===================== DESKTOP CAMPAIGN =====================
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const p = await newPage(ctx);
  await p.goto(BASE, { waitUntil: 'load' });
  await p.waitForFunction(() => !!window.__satria, null, { polling: 'raf', timeout: 30000 });
  const tSatria = await p.evaluate(() => +performance.now().toFixed(0));
  await p.waitForFunction(() => !!window.__satria.title3, null, { polling: 'raf', timeout: 30000 });
  const tTitle = await p.evaluate(() => +performance.now().toFixed(0));
  await p.waitForFunction(() => { const b = document.getElementById('boot-splash'); return !b || b.classList.contains('done'); }, null, { polling: 'raf', timeout: 30000 });
  const tBootDone = await p.evaluate(() => +performance.now().toFixed(0));
  await p.waitForFunction(() => !document.getElementById('boot-splash'), null, { polling: 'raf', timeout: 30000 });
  const tBootGone = await p.evaluate(() => +performance.now().toFixed(0));
  const nav = await p.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { dcl: +n.domContentLoadedEventEnd.toFixed(0), load: +n.loadEventEnd.toFixed(0), fcp: +(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0).toFixed(0), resourceCount: performance.getEntriesByType('resource').length }; });
  await sleep(800);
  OUT.desktopTitle = { tSatria, tTitle, tBootDone, tBootGone, nav, state: await p.evaluate(() => { const s = __satria, g = s.game; return { screen: s.app.screen, quality: g.qualityMode, mobile: g.isMobileMode, dpr: g.dpr, isTouch: s.app.isTouch, cores: navigator.hardwareConcurrency, gl: (() => { const gl = g.renderer3.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); })() }; }) };

  await p.click('#btn-start'); await p.waitForFunction(() => __satria.app.screen === 'story', null, { timeout: 5000 }); await sleep(350);
  await p.click('#btn-story-skip'); await p.waitForFunction(() => __satria.app.screen === 'select', null, { timeout: 5000 }); await sleep(450);
  await p.click('.hero-card[data-hero="lodaya"]'); await sleep(250);
  await p.click('#btn-deploy'); await p.waitForFunction(() => __satria.app.screen === 'brief', null, { timeout: 5000 }); await sleep(500);
  await p.click('#btn-mission-go');
  await p.waitForFunction(() => __satria.app.screen === 'game' && __satria.game.state === 'playing', null, { timeout: 8000 });
  await sleep(3000);
  await startSample(p, 4000, 'd_stage1_horde'); const horde = await getSample(p);
  OUT.desktopStage1Horde = stripRec(horde);
  OUT.desktopStage1Horde.timeline = horde.rec.filter(r => r.ft > 25);
  OUT.desktopHordeState = await p.evaluate(() => { const g = __satria.game; return { hero: g.activeId, alive: g.enemies.filter(e => !e.dead).length, counts: g.enemies.reduce((a, e) => { const k = e.kind; a[k] = (a[k] || 0) + 1; return a; }, {}), poolSizes: Object.fromEntries(Object.entries(g._gruntPools).map(([k, v]) => [k, { total: v.length, inUse: v.filter(r => r.userData.inUse).length, meshes: v[0] ? (() => { let n = 0; v[0].group.traverse(o => { if (o.isMesh || o.isSprite || o.isPoints) n++; }); return n; })() : 0 }])), destroys: (g._destrRigs?.size || 0) }; });
  OUT.desktopHordeAttrib = await p.evaluate(() => window.__attrib());
  await sleep(300);

  // Lodaya ult
  await p.evaluate(() => { const g = __satria.game; g.team[g.activeId].musou = 100; });
  await startSample(p, 2300, 'd_lodaya_ult');
  await p.keyboard.press('KeyQ');
  const ult = await getSample(p);
  OUT.desktopLodayaUlt = stripRec(ult);
  OUT.desktopLodayaUlt.timeline = ult.rec.filter(r => r.ft > 25);
  OUT.desktopLodayaUlt.after = await p.evaluate(() => { const g = __satria.game; return { ultsUsed: g.stats.ultsUsed, kills: g.stats.kills, alive: g.enemies.filter(e => !e.dead).length, part: g.particles3.stats(), calls: g._perf.calls, tris: g._perf.tris }; });
  // wait until ult ends
  await p.waitForFunction(() => !__satria.game.player.ult, null, { timeout: 12000 }).catch(() => {});
  await sleep(600);
  await startSample(p, 2500, 'd_after_ult'); const afterUlt = await getSample(p); OUT.desktopAfterUlt = stripRec(afterUlt);

  // Normal 60fps governor check: sample 8s without throttle (governor warm window already over)
  await sleep(300);
  await startSample(p, 8000, 'd_governor_normal'); const gn = await getSample(p); OUT.desktopGovernorNormal = stripRec(gn);
  OUT.desktopGovernorNormal.scaleSeries = gn.rec.filter((_, i) => i % 30 === 0).map(r => ({ t: r.t, fpsGov: r.fpsGov, scale: r.scale, dpr: r.dpr }));
  await p.close(); await ctx.close();
}

// ===================== DESKTOP BOSSRUSH (Koruptor -> Raksasa phase 2) =====================
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const p = await newPage(ctx);
  await p.goto(BASE, { waitUntil: 'load' });
  await p.waitForFunction(() => !!window.__satria, null, { timeout: 30000 }); await sleep(700);
  await p.click('#btn-bossrush'); await p.waitForFunction(() => __satria.app.screen === 'select', null, { timeout: 5000 }); await sleep(400);
  await p.click('.hero-card[data-hero="baruna"]'); await sleep(250);
  await p.click('#btn-deploy');
  await p.waitForFunction(() => __satria.app.screen === 'game' && __satria.game.boss && __satria.game.boss.state !== 'intro', null, { timeout: 15000 });
  await sleep(1200);
  OUT.desktopBossP1 = await p.evaluate(() => { const g = __satria.game, b = g.boss; return { kind: b.kind, phase: b.phase, state: b.state, hero: g.activeId, rig: window.__rigInfo(b.rig?.group), calls: g._perf.calls, tris: g._perf.tris, alive: g.enemies.filter(e => !e.dead).length }; });
  await startSample(p, 2500, 'd_boss_p1'); const p1 = await getSample(p); OUT.desktopBossP1.sample = stripRec(p1);
  // trigger phase 2 via real hit
  await p.evaluate(() => { const g = __satria.game; const b = g.boss; b.invuln = 0; b.hp = 5; g.applyPlayerHit(b, { dmg: 500, knock: 0, hitstop: 0.02, heavy: true }, { sx: g.player.x, sy: g.player.y, angle: 0, dirX: 1, dirY: 0, color: '#ffd24a', heroId: g.activeId }); });
  await p.waitForFunction(() => { const g = __satria.game; return g.boss && g.boss.phase === 2 && g.boss.state === 'idle'; }, null, { timeout: 15000 });
  await sleep(1200);
  OUT.desktopBossP2 = await p.evaluate(() => { const g = __satria.game, b = g.boss; return { kind: b.kind, phase: b.phase, state: b.state, hero: g.activeId, rig: window.__rigInfo(b.rig?.group), calls: g._perf.calls, tris: g._perf.tris, alive: g.enemies.filter(e => !e.dead).length, worldRig: window.__rigInfo(g.world3?.current?.group), heroRig: window.__rigInfo(g.heroRigs?.[g.activeId]?.group) }; });
  await startSample(p, 3000, 'd_boss_p2'); const p2 = await getSample(p); OUT.desktopBossP2.sample = stripRec(p2); OUT.desktopBossP2.timeline = p2.rec.filter(r => r.ft > 25);
  OUT.desktopBossP2.attrib = await p.evaluate(() => window.__attrib());
  await p.close(); await ctx.close();
}

OUT.errors = errs;
fs.mkdirSync('tests/out', { recursive: true });
fs.writeFileSync('tests/out/perf_desktop_raw.json', JSON.stringify(OUT, null, 1));
console.log(JSON.stringify(OUT, (k, v) => k === 'timeline' && Array.isArray(v) && v.length > 12 ? v.slice(0, 12) : v, 1));
await b.close(); process.exit(0);
