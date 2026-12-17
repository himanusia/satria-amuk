// PROPS-3D verification: API contract, model bounds, hover/hitFlash behaviour,
// dispose safety, zero console/page errors + studio screenshots.
// Requires Vite on port 5220: npx vite --port 5220 --strictPort --bypass-lock
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';

const URL = 'http://localhost:5220/tests/3d_props_preview.html';
const OUT = path.resolve('tests/out');
fs.mkdirSync(OUT, { recursive: true });

const browser = await launch({
  args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-angle=metal'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.PROPS3D && window.PROPS3D.ready === true, null, { timeout: 30000 });

// ---------------------------------------------------------------------------
// 1) API + behavioural self-tests (run in page against the live module import)
// ---------------------------------------------------------------------------
const report = await page.evaluate(() => {
  const { createPickup3D, createDestructible3D } = window.PROPS3D.api;
  const THREE = window.PROPS3D.THREE;
  const fails = [];
  const ok = (cond, msg) => { if (!cond) fails.push(msg); };
  const out = { counts: {}, bounds: {}, hover: {}, coin: {}, hits: {}, dispose: null };

  const pickupTypes = ['coin', 'heal', 'orb'];
  const destTypes = ['crate', 'barrel', 'urn', 'goldpile'];
  const all = [...pickupTypes, ...destTypes];

  function modelOf(group) { return group.children.find((c) => c.name === 'model') || group; }

  function countObjects(group) {
    let meshes = 0, sprites = 0, outlines = 0, shadows = 0;
    group.traverse((o) => {
      if (o.isSprite) sprites++;
      else if (o.isMesh) {
        meshes++;
        if (o.userData.isOutline) outlines++;
        if (o.userData.isBlobShadow) shadows++;
      }
    });
    return { meshes, sprites, outlines, shadows, parts: meshes - outlines };
  }

  // Precise vertex bounds of the structural toon meshes in root-local space
  // (excludes ink hulls, unlit FX stars, decals & blob shadow).
  function structuralBounds(root) {
    const saved = {
      pos: root.position.clone(), quat: root.quaternion.clone(), scale: root.scale.clone(), name: root.name,
    };
    root.position.set(0, 0, 0); root.quaternion.identity(); root.scale.set(1, 1, 1);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    root.traverse((o) => {
      if (!o.isMesh || o.userData.isOutline || o.userData.isBlobShadow) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (!mats.some((m) => m && m.isMeshToonMaterial)) return;
      const pos = o.geometry && o.geometry.attributes && o.geometry.attributes.position;
      if (!pos) return;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        box.expandByPoint(v);
      }
    });
    root.position.copy(saved.pos); root.quaternion.copy(saved.quat); root.scale.copy(saved.scale);
    root.updateMatrixWorld(true);
    const s = new THREE.Vector3(); box.getSize(s);
    return { min: box.min.toArray(), max: box.max.toArray(), size: s.toArray() };
  }

  function finite(group) {
    group.updateMatrixWorld(true);
    let good = true;
    group.traverse((o) => { for (const v of o.matrixWorld.elements) if (!Number.isFinite(v)) good = false; });
    return good;
  }

  // --- pickups: construction, ownership, initial pose
  for (const type of pickupTypes) {
    const inst = createPickup3D(type);
    ok(inst && inst.group && inst.group.isObject3D, type + ': group missing');
    ok(typeof inst.update === 'function' && typeof inst.dispose === 'function', type + ': update/dispose missing');
    ok(Object.keys(inst).sort().join(',') === 'dispose,group,update', type + ': API keys unexpected ' + Object.keys(inst));
    const root = modelOf(inst.group);
    const c = countObjects(inst.group);
    out.counts[type] = c;
    ok(c.shadows === 1, type + ': expected own blobShadow');
    ok(c.sprites >= 1, type + ': expected glow sprite');
    ok(c.parts >= 4 && c.parts <= 22, type + ': part count out of range ' + c.parts);
    ok(c.sprites <= 3 && c.meshes + c.sprites <= 32, type + ': object count high ' + JSON.stringify(c));
    const b = structuralBounds(root);
    out.bounds[type] = b.size.map((x) => +x.toFixed(1));
    // initial hover (set at creation, before any update call)
    out.hover[type + '_init'] = +root.position.y.toFixed(2);
    if (type === 'coin') {
      ok(root.position.y >= 22 && root.position.y <= 34, 'coin: initial hover ' + root.position.y);
      ok(b.size[0] > 23 && b.size[0] < 29 && b.size[1] > 23 && b.size[1] < 29, 'coin: diameter odd ' + b.size);
      ok(b.size[2] > 6 && b.size[2] < 10.5, 'coin: thickness odd ' + b.size[2]);
    } else if (type === 'heal') {
      ok(root.position.y >= 9.5 && root.position.y <= 16.5, 'heal: hover base out of range ' + root.position.y);
      ok(b.size[1] > 48 && b.size[1] < 60, 'heal: height should be ~50-58 (cup+straw), got ' + b.size[1]);
      ok(b.size[0] > 26 && b.size[0] < 34, 'heal: width odd ' + b.size[0]);
    } else {
      ok(root.position.y >= 36 && root.position.y <= 48, 'orb: hover center out of range ' + root.position.y);
      ok(b.size[0] > 52 && b.size[0] < 76 && b.size[1] > 44 && b.size[1] < 74, 'orb: size odd ' + b.size);
    }
    ok(finite(inst.group), type + ': non-finite matrix after init');
    inst.dispose();
    inst.dispose(); // idempotent
  }

  // coin hover range + spin +4 rad/s contract
  {
    const coin = createPickup3D('coin');
    const root = modelOf(coin.group);
    const y0 = root.rotation.y;
    coin.update(0.016, 1.0);
    const rotA = root.rotation.y;
    coin.update(0.016, 1.016);
    out.coin.spinPer016 = +(root.rotation.y - rotA).toFixed(4);
    let minY = Infinity, maxY = -Infinity;
    for (let i = 1; i <= 120; i++) {
      coin.update(1 / 60, i / 60 * 2.2);
      minY = Math.min(minY, root.position.y); maxY = Math.max(maxY, root.position.y);
    }
    out.coin.hoverRange = [+minY.toFixed(2), +maxY.toFixed(2)];
    ok(minY >= 22 && maxY <= 34, 'coin: bob range must stay in 22..34, got ' + minY + '..' + maxY);
    ok(Math.abs(out.coin.spinPer016 - 0.064) < 0.002, 'coin: spin rate should be 4 rad/s, got ' + out.coin.spinPer016 + '/0.016s');
    ok(Math.abs(root.rotation.y - y0) > 1, 'coin: should spin over time');
    coin.dispose();
  }

  // heal hover + sway ranges
  {
    const heal = createPickup3D('heal');
    const root = modelOf(heal.group);
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < 150; i++) { heal.update(1 / 60, i / 40); minY = Math.min(minY, root.position.y); maxY = Math.max(maxY, root.position.y); }
    out.hover.heal = [+minY.toFixed(2), +maxY.toFixed(2)];
    ok(minY > 9 && maxY < 17, 'heal: hover range off ' + minY + '..' + maxY);
    heal.update(1 / 60, 0.2); // ensure it's alive after motion
    heal.dispose();
  }

  // orb hover
  {
    const orb = createPickup3D('orb');
    const root = modelOf(orb.group);
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < 150; i++) { orb.update(1 / 60, i / 40); minY = Math.min(minY, root.position.y); maxY = Math.max(maxY, root.position.y); }
    out.hover.orb = [+minY.toFixed(2), +maxY.toFixed(2)];
    ok(minY > 34 && maxY < 50, 'orb: hover range off ' + minY + '..' + maxY);
    orb.dispose();
  }

  // --- destructibles: construction, bounds, base on ground
  for (const type of destTypes) {
    const inst = createDestructible3D(type);
    ok(inst && inst.group && inst.group.isObject3D, type + ': group missing');
    ok(typeof inst.update === 'function' && typeof inst.dispose === 'function', type + ': update/dispose missing');
    ok(Object.keys(inst).sort().join(',') === 'dispose,group,update', type + ': API keys unexpected ' + Object.keys(inst));
    const root = modelOf(inst.group);
    const c = countObjects(inst.group);
    out.counts[type] = c;
    ok(c.shadows === 1, type + ': expected own blobShadow');
    ok(c.parts >= 7 && c.parts <= 22, type + ': part count out of range ' + c.parts);
    ok(c.meshes + c.sprites <= 34, type + ': object count high ' + JSON.stringify(c));
    const b = structuralBounds(root);
    out.bounds[type] = { size: b.size.map((x) => +x.toFixed(1)), minY: +b.min[1].toFixed(2), maxY: +b.max[1].toFixed(2) };
    ok(b.min[1] > -0.5 && b.min[1] < 2.5, type + ': base should rest on ground y=0, minY=' + b.min[1]);
    if (type === 'crate') ok(b.size[0] > 50 && b.size[0] < 56 && b.size[1] > 46 && b.size[1] < 53 && b.size[2] > 44 && b.size[2] < 52, 'crate: odd size ' + JSON.stringify(b.size));
    if (type === 'barrel') ok(b.size[1] > 49 && b.size[1] < 57 && b.size[0] > 37 && b.size[0] < 45, 'barrel: odd size ' + JSON.stringify(b.size));
    if (type === 'urn') ok(b.size[1] > 57 && b.size[1] < 67 && b.size[0] > 33 && b.size[0] < 47, 'urn: odd size ' + JSON.stringify(b.size));
    if (type === 'goldpile') ok(b.size[1] > 34 && b.size[1] < 43 && b.size[0] > 58 && b.size[0] < 75, 'goldpile: odd size ' + JSON.stringify(b.size));
    ok(finite(inst.group), type + ': non-finite matrix after init');
    inst.dispose();
    inst.dispose();
  }

  // --- hitFlash on every destructible: squash + wobble + emissive flash + recovery
  for (const type of destTypes) {
    const inst = createDestructible3D(type);
    const root = modelOf(inst.group);
    const flashSprite = root.children.find((o) => o.isSprite && o.renderOrder === 5);
    const toonMats = [];
    root.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshToonMaterial) toonMats.push(o.material); });
    ok(toonMats.length >= 2, type + ': expected toon materials');
    ok(!!flashSprite && flashSprite.visible === false, type + ': flash sprite should start hidden');

    // baseline at rest
    inst.update(0.016, 3.0, { hitFlash: 0, hpRatio: 1 });
    const base = {
      sx: root.scale.x, sy: root.scale.y, e: toonMats[0].emissive.getHex(), ei: toonMats[0].emissiveIntensity,
    };
    ok(Math.abs(base.sy - 1) < 0.02 && Math.abs(base.sx - 1) < 0.02, type + ': idle scale should be ~1, got ' + base.sx + ',' + base.sy);
    ok(flashSprite.visible === false, type + ': flash sprite visible at rest');

    // hit pose
    inst.update(0.016, 3.21, { hitFlash: 1, hpRatio: 1 });
    const hit = {
      sx: +root.scale.x.toFixed(3), sy: +root.scale.y.toFixed(3),
      rz: +root.rotation.z.toFixed(3), rx: +root.rotation.x.toFixed(3),
      emit: toonMats[0].emissive.getHex(), ei: +toonMats[0].emissiveIntensity.toFixed(2),
      sprite: +flashSprite.material.opacity.toFixed(2), spriteShown: flashSprite.visible,
    };
    out.hits[type] = hit;
    ok(root.scale.y < 0.9, type + ': hit should squash Y, got ' + root.scale.y);
    ok(root.scale.x > 1.06, type + ': hit should widen X, got ' + root.scale.x);
    ok(Math.abs(root.rotation.z) + Math.abs(root.rotation.x) > 0.01, type + ': hit should wobble rotation');
    ok(flashSprite.visible === true && flashSprite.material.opacity > 0.25, type + ': flash halo should show on hit');
    ok(hit.emit > 0xa8 && hit.ei > base.ei + 0.3, type + ': hit should white-flash emissive, got 0x' + hit.emit.toString(16) + ' / ' + hit.ei);

    // partial flash is weaker than full flash
    inst.update(0.016, 3.21, { hitFlash: 0.4, hpRatio: 1 });
    ok(toonMats[0].emissiveIntensity < base.ei + 0.6 && toonMats[0].emissiveIntensity > base.ei, type + ': partial flash should scale emissive');

    // wobble + flash decay back to baseline
    for (let i = 0; i < 70; i++) inst.update(1 / 60, 3.3 + i / 60, { hitFlash: 0, hpRatio: 1 });
    ok(toonMats[0].emissive.getHex() === base.e && Math.abs(toonMats[0].emissiveIntensity - base.ei) < 0.002, type + ': emissive should restore to base after flash');
    ok(Math.abs(root.scale.y - 1) < 0.02 && Math.abs(root.scale.x - 1) < 0.025, type + ': scale should recover, got ' + root.scale.x + ',' + root.scale.y);
    ok(flashSprite.visible === false, type + ': flash halo should hide when hitFlash=0');

    // hpRatio adds a subtle lean (and only that)
    inst.update(0.016, 4.9, { hitFlash: 0, hpRatio: 0.25 });
    out.hits[type].lean = +root.rotation.z.toFixed(4);
    ok(Math.abs(root.rotation.z) > 0.015 && Math.abs(root.rotation.z) < 0.05, type + ': hpRatio should add subtle lean, got ' + root.rotation.z);
    inst.update(0.016, 4.9, { hitFlash: 0, hpRatio: 1 });
    ok(Math.abs(root.rotation.z) < 0.012, type + ': lean should vanish at hpRatio=1, got ' + root.rotation.z);

    // missing / garbage info tolerated
    inst.update(0.016, 5.0, {});
    inst.update(undefined, undefined, undefined);
    ok(finite(inst.group), type + ': non-finite matrix after odd updates');
    inst.dispose();
  }

  // --- dispose safety: fresh instances disposed, shared caches still usable & scene unaffected
  {
    const temps = [];
    for (const t of all) temps.push(t === 'coin' || t === 'heal' || t === 'orb' ? createPickup3D(t) : createDestructible3D(t));
    for (const t of temps) t.update(0.016, 1, { hitFlash: 0.5, hpRatio: 0.8 });
    let threw = null;
    try { for (const t of temps) { t.dispose(); t.dispose(); } } catch (e) { threw = String(e); }
    try { for (const t of temps) t.update(0.016, 1, { hitFlash: 1, hpRatio: 0.5 }); } catch (e) { threw = threw || String(e); } // no-op after dispose
    let recreated = 0;
    try {
      for (const t of all) {
        const inst = t === 'coin' || t === 'heal' || t === 'orb' ? createPickup3D(t) : createDestructible3D(t);
        inst.update(0.016, 2, { hitFlash: 0, hpRatio: 1 });
        inst.dispose();
        recreated++;
      }
    } catch (e) { threw = threw || String(e); }
    out.dispose = { threw, recreated };
    ok(threw === null, 'dispose threw: ' + threw);
    ok(recreated === all.length, 'recreate after dispose failed');
  }

  // unknown types throw clear errors
  {
    let bad = 0;
    try { createPickup3D('nope'); } catch (e) { bad++; }
    try { createDestructible3D('nope'); } catch (e) { bad++; }
    ok(bad === 2, 'unknown types should throw');
  }

  return { fails, out };
});

// ---------------------------------------------------------------------------
// 2) Screenshots
// ---------------------------------------------------------------------------
const shots = [];
async function shot(name) {
  await page.screenshot({ path: path.join(OUT, name) });
  shots.push(name);
}

await page.evaluate(() => window.PROPS3D.lineup(2.2));
await shot('3d_props_lineup.png');
const infoLineup = await page.evaluate(() => window.PROPS3D.info());

await page.evaluate(() => window.PROPS3D.hitflash(1.155));
await shot('3d_props_hitflash.png');

await page.evaluate(() => window.PROPS3D.closeup('pickups', 2.2));
await shot('3d_props_closeup_pickups.png');

await page.evaluate(() => window.PROPS3D.closeup('destructibles', 2.2));
await shot('3d_props_closeup_destructibles.png');

await page.evaluate(() => window.PROPS3D.far(2.2));
await shot('3d_props_far.png');

// re-render lineup last (checks the scene still renders fine after all views + dispose tests)
await page.evaluate(() => window.PROPS3D.lineup(2.2));

// ---------------------------------------------------------------------------
// 3) Report
// ---------------------------------------------------------------------------
await browser.close();

console.log('COUNTS:', JSON.stringify(report.out.counts));
console.log('BOUNDS:', JSON.stringify(report.out.bounds));
console.log('HOVER init:', JSON.stringify({ coin: report.out.hover.coin_init, heal: report.out.hover.heal_init, orb: report.out.hover.orb_init }));
console.log('COIN:', JSON.stringify(report.out.coin), 'HEAL hover:', JSON.stringify(report.out.hover.heal), 'ORB hover:', JSON.stringify(report.out.hover.orb));
console.log('HITS:', JSON.stringify(report.out.hits));
console.log('DISPOSE:', JSON.stringify(report.out.dispose));
console.log('RENDER lineup:', JSON.stringify(infoLineup));
console.log('SHOTS:', shots.join(', '));

let failed = false;
if (report.fails.length) {
  failed = true;
  console.error('ASSERTION FAILURES (' + report.fails.length + '):\n - ' + report.fails.join('\n - '));
}
if (errors.length) {
  failed = true;
  console.error('CONSOLE/PAGE ERRORS:\n' + errors.join('\n'));
}
if (failed) process.exit(1);
console.log('ALL PROPS-3D CHECKS PASSED — NO CONSOLE ERRORS');
