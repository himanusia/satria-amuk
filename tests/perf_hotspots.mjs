// Scratch hotspot attribution via scene traversal. Writes tests/out/perf_hotspots_raw.json
import { launch } from './browser.mjs';
import fs from 'node:fs';
const BASE = 'http://localhost:5233/';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const OUT = {}; const errs = [];

const ATTRIB = () => {
  window.__attrib2 = () => {
    const g = window.__satria.game, r = g.renderer3;
    const rootCat = new Map();
    const put = (o, cat) => { if (o) rootCat.set(o, cat); };
    put(g.world3?.current?.group, 'world');
    Object.values(g.heroRigs || {}).forEach(rg => { if (rg.group.visible) put(rg.group, 'hero'); });
    for (const k of ['tikus', 'penjarah', 'perisai']) for (const rg of g._gruntPools?.[k] || []) if (rg.group.visible) put(rg.group, 'grunts');
    if (g._bossRig?.group) put(g._bossRig.group, 'boss');
    for (const rg of g._destrRigs?.values() || []) if (rg.group.visible) put(rg.group, 'destructibles');
    for (const rg of g._pickupRigs?.values() || []) if (rg.group.visible) put(rg.group, 'pickups');
    for (const rg of g._projRigs?.values() || []) if (rg.group.visible) put(rg.group, 'projectiles');
    for (const rg of g._extraRigs || []) if (rg.group.visible) put(rg.group, 'extras');
    put(g.particles3?.group, 'particles');
    put(g.combatFx3?.root, 'combatFx');
    put(g.markers3?.group, 'markers');
    put(g.impact3?.group, 'impact');
    for (const fx of g.ultFx3?.effects || []) if (fx.root) put(fx.root, 'ultFx');
    // include disposed/unmapped direct scene children by routine
    const catOf = (o) => {
      let p = o;
      while (p.parent && p.parent !== g.scene && p.parent !== null) p = p.parent;
      if (p === g.scene) return 'other';
      return rootCat.get(p) || 'other';
    };
    const cats = {}; const roots = {}; const objCounts = {};
    const add = (o) => {
      let vis = true, p = o; while (p) { if (p.visible === false) { vis = false; break; } p = p.parent; }
      if (!vis) return;
      const cat = catOf(o);
      if (!cats[cat]) cats[cat] = { draws: 0, tris: 0, renderables: 0, meshes: 0, sprites: 0, points: 0, lines: 0, visibleGeo: 0, rootCount: 0, geoSet: new Set(), matSet: new Set() };
      const c = cats[cat];
      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      if (mats.length && mats.every(m => m && m.visible === false)) return;
      c.renderables++;
      if (o.isMesh) c.meshes++; if (o.isSprite) c.sprites++; if (o.isPoints) c.points++; if (o.isLine) c.lines++;
      for (const m of mats) if (m) c.matSet.add(m);
      let d = 1;
      if (o.isMesh || o.isPoints || o.isLine) {
        const geo = o.geometry;
        if (geo) {
          c.geoSet.add(geo);
          let tri = (geo.index ? geo.index.count : (geo.attributes?.position?.count || 0)) / 3;
          if (geo.drawRange && geo.drawRange.count !== Infinity) {
            const dr = geo.drawRange.count;
            const tot = geo.index ? geo.index.count : (geo.attributes?.position?.count || 0);
            tri *= Math.min(1, dr / Math.max(1, tot));
          }
          tri *= (o.isInstancedMesh ? o.count : 1);
          c.tris += tri;
          if (Array.isArray(o.material) && geo.groups?.length) d = geo.groups.filter(gr => { const m = o.material[gr.materialIndex]; return m && m.visible !== false; }).length || 1;
        }
      }
      c.draws += d;
    };
    // root counts
    const rootsByCat = {};
    for (const [root, cat] of rootCat) { (rootsByCat[cat] = rootsByCat[cat] || []).push(root); }
    g.scene.traverseVisible(add);
    // note: traverseVisible(add) already checks visible; add() redundantly checks
    for (const k of Object.keys(cats)) { delete cats[k].geoSet; delete cats[k].matSet; }
    for (const [cat, arr] of Object.entries(rootsByCat)) { if (cats[cat]) cats[cat].rootCount = arr.length; }
    const sumD = Object.values(cats).reduce((a, c) => a + c.draws, 0), sumT = Object.values(cats).reduce((a, c) => a + c.tris, 0);
    const pick = (m) => [...m.values()].map(rg => ({ name: rg.group?.name, draws: (() => { const root = rg.group; let d = 0, n = 0; root.traverseVisible(o => { if (o.isMesh || o.isSprite || o.isPoints || o.isLine) { n++; const mats = Array.isArray(o.material) ? o.material : [o.material]; if (mats.length && mats.every(x => x && x.visible === false)) return; d++; } }); return { draws: d, n }; })() }));
    const destrByType = {};
    for (const rg of g._destrRigs?.values() || []) { let d = 0; rg.group.traverseVisible(o => { if (o.isMesh || o.isSprite || o.isPoints) d++; }); const nm = rg.group.name || 'destr'; (destrByType[nm] = destrByType[nm] || { count: 0, draws: 0 }).count++; destrByType[nm].draws += d; }
    const pickups = [...(g._pickupRigs?.values() || [])].map(rg => { let d = 0, n = 0; rg.group.traverseVisible(o => { if (o.isMesh || o.isSprite || o.isPoints) { n++; d++; } }); return { name: rg.group.name, d, n }; });
    return {
      total: { calls: r.info.render.calls, tris: r.info.render.triangles, geoms: r.info.memory.geometries, tex: r.info.memory.textures, programs: r.info.programs?.length || 0 },
      traverseSum: { draws: sumD, tris: Math.round(sumT) }, cats,
      sceneChildren: g.scene.children.length,
      poolRigs: { tikus: g._gruntPools.tikus.map(r => ({ use: !!r.userData.inUse, vis: r.group.visible })), penjarah: g._gruntPools.penjarah.map(r => ({ use: !!r.userData.inUse, vis: r.group.visible })), perisai: g._gruntPools.perisai.map(r => ({ use: !!r.userData.inUse, vis: r.group.visible })) },
      gruntPoolSummary: Object.fromEntries(Object.entries(g._gruntPools).map(([k, v]) => [k, { total: v.length, inUse: v.filter(r => r.userData.inUse).length, visible: v.filter(r => r.group.visible).length }])),
      destrByType,
      pickups: { count: pickups.length, sumDraws: pickups.reduce((a, p) => a + p.d, 0), items: pickups.slice(0, 4) },
      pickupsLogical: g.pickups?.length,
      enemies: { alive: g.enemies.filter(e => !e.dead).length, total: g.enemies.length, counts: g.enemies.filter(e => !e.dead).reduce((a, e) => { a[e.kind] = (a[e.kind] || 0) + 1; return a; }, {}) },
      projectiles: { logical: g.projectiles?.length, rigs: g._projRigs?.size || 0 },
      fx: { logical: g.fx.length, particles: g.particles3?.stats(), combatActive: g.combatFx3?.activeCount, ultEffects: g.ultFx3?.effects?.length || 0 },
      heroRigs: Object.fromEntries(Object.entries(g.heroRigs || {}).map(([k, rg]) => { let d = 0, n = 0; rg.group.traverseVisible(o => { if (o.isMesh || o.isSprite || o.isPoints) { n++; d++; } }); return [k, { visible: rg.group.visible, draws: d, n }]; })),
    };
  };
};

const b = await launch();
const newPage = async (ctx) => { const p = await ctx.newPage(); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(`[${m.type()}] ${m.text().slice(0, 200)}`); }); p.on('pageerror', e => errs.push('pageerror ' + e.message.slice(0, 200))); await p.addInitScript(ATTRIB); return p; };
const logCat = (a) => ({ total: a.total, sum: a.traverseSum, cats: Object.fromEntries(Object.entries(a.cats).map(([k, v]) => [k, { dc: v.draws, tris: v.tris, objs: v.renderables, roots: v.rootCount }])), gruntPools: a.gruntPoolSummary, destr: a.destrByType, pickups: { count: a.pickupsLogical, rigs: a.pickups.count, drawSum: a.pickups.sumDraws, sample: a.pickups.items }, enemies: a.enemies, proj: a.projectiles, fx: a.fx, heroRigs: a.heroRigs });

// ===== Campaign horde + after ult =====
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const p = await newPage(ctx);
  await p.goto(BASE, { waitUntil: 'load' }); await p.waitForFunction(() => !!window.__satria, null, { timeout: 30000 }); await sleep(800);
  await p.click('#btn-start'); await p.waitForFunction(() => __satria.app.screen === 'story', null, { timeout: 5000 }); await sleep(350);
  await p.click('#btn-story-skip'); await p.waitForFunction(() => __satria.app.screen === 'select', null, { timeout: 5000 }); await sleep(450);
  await p.click('.hero-card[data-hero="lodaya"]'); await sleep(200); await p.click('#btn-deploy'); await p.waitForFunction(() => __satria.app.screen === 'brief', null, { timeout: 5000 }); await sleep(450);
  await p.click('#btn-mission-go'); await p.waitForFunction(() => __satria.app.screen === 'game' && __satria.game.state === 'playing', null, { timeout: 8000 }); await sleep(3500);
  OUT.horde = logCat(await p.evaluate(() => window.__attrib2()));
  await sleep(400);
  await p.evaluate(() => { __satria.game.team[__satria.game.activeId].musou = 100; }); await p.keyboard.press('KeyQ');
  await p.waitForFunction(() => __satria.game.stats.ultsUsed >= 1, null, { timeout: 6000 });
  await p.waitForFunction(() => !__satria.game.player.ult, null, { timeout: 12000 }).catch(() => {});
  await sleep(2500);
  OUT.afterUlt2_5s = logCat(await p.evaluate(() => window.__attrib2()));
  await sleep(5000);
  OUT.afterUlt7_5s = logCat(await p.evaluate(() => window.__attrib2()));
  await p.close(); await ctx.close();
  fs.writeFileSync('tests/out/perf_hotspots_raw.json', JSON.stringify(OUT, null, 1));
}

// ===== Bossrush phase 2 =====
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const p = await newPage(ctx);
  await p.goto(BASE, { waitUntil: 'load' }); await p.waitForFunction(() => !!window.__satria, null, { timeout: 30000 }); await sleep(800);
  await p.click('#btn-bossrush'); await p.waitForFunction(() => __satria.app.screen === 'select', null, { timeout: 5000 }); await sleep(450);
  await p.click('.hero-card[data-hero="baruna"]'); await sleep(200); await p.click('#btn-deploy');
  await p.waitForFunction(() => __satria.app.screen === 'game' && __satria.game.boss && __satria.game.boss.state !== 'intro', null, { timeout: 15000 });
  await sleep(1200);
  OUT.bossP1 = logCat(await p.evaluate(() => window.__attrib2()));
  for (let attempt = 0; attempt < 3; attempt++) {
    await p.evaluate(() => { const g = __satria.game, b = g.boss; if (!b) return; b.invuln = 0; b.hp = 5; g.applyPlayerHit(b, { dmg: 500, knock: 0, hitstop: 0.02, heavy: true }, { sx: g.player.x, sy: g.player.y, angle: 0, dirX: 1, dirY: 0, color: '#ffd24a', heroId: g.activeId }); });
    await sleep(500);
    const ph = await p.evaluate(() => { const b = __satria.game.boss; return b ? { phase: b.phase, state: b.state, hp: b.hp, dead: b.dead } : null; });
    console.log('phase attempt', attempt, JSON.stringify(ph));
    if (ph && (ph.phase === 2 || ph.dead)) break;
  }
  await p.waitForFunction(() => { const g = __satria.game; return g.boss && g.boss.phase === 2 && g.boss.state === 'idle'; }, null, { timeout: 20000 });
  await sleep(1200);
  OUT.bossP2 = logCat(await p.evaluate(() => window.__attrib2()));
  await sleep(1500);
  OUT.bossP2b = logCat(await p.evaluate(() => window.__attrib2()));
  await p.close(); await ctx.close();
}
OUT.errors = errs;
fs.writeFileSync('tests/out/perf_hotspots_raw.json', JSON.stringify(OUT, null, 1));
console.log(JSON.stringify(OUT, null, 1));
await b.close(); process.exit(0);
