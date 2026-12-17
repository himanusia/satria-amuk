// End-to-end smoke test for SATRIA AMUK. Requires art/audio/css workers to be done.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch } from './browser.mjs';

const OUT = fileURLToPath(new URL('./out/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const PORT = 5182;
const BASE = `http://localhost:${PORT}/`;

function startServer() {
  const proc = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: fileURLToPath(new URL('..', import.meta.url)), env: { ...process.env, E2E: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('vite timeout')), 20000);
    proc.stdout.on('data', (d) => { if (String(d).includes('ready in') || String(d).includes('Local:')) { clearTimeout(t); resolve(proc); } });
    proc.stderr.on('data', (d) => { const s = String(d); if (s.includes('ready in')) { clearTimeout(t); resolve(proc); } });
    proc.on('exit', (c) => { if (c && c !== 0) reject(new Error('vite exit ' + c)); });
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run() {
  const server = await startServer();
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') { errors.push('CONSOLE: ' + m.text()); console.log('  [console.error]', m.text()); } });
  page.on('pageerror', (e) => { errors.push('PAGEERROR: ' + e.message); console.log('  [pageerror]', e.message); });
  const shot = async (name) => { await page.screenshot({ path: OUT + 'e2e3d_' + name + '.png' }); console.log('shot', name); };
  const state = async () => page.evaluate(() => { const s = window.__satria; const g = s.game; return { screen: s.app.screen, modal: s.app.modal, paused: s.app.paused, runMode: s.app.runMode, stage: s.app.stage, gs: g.state, stageId: g.stageId, hero: g.activeId, hp: Object.fromEntries(Object.entries(g.team).map(([k, v]) => [k, Math.round(v.hp) + '/' + v.maxHp])), musou: Math.round(g.team[g.activeId]?.musou || 0), kills: g.stats.kills, quotaKills: g.quotaKills, alive: g.enemies.filter(e => !e.dead).length, boss: g.boss ? { name: g.boss.name, hp: Math.round(g.boss.hp), max: g.boss.maxHp, phase: g.boss.phase, state: g.boss.state, dead: g.boss.dead } : null, combo: g.combo, fx: g.fx.length, particles: g.particles.length, floaters: g.floaters.length, projectiles: g.projectiles.length, time: +g.time.toFixed(1), stats: g.stats }; });

  console.log('== load ==');
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__satria, null, { timeout: 20000 }).catch(() => {});
  await sleep(1400);
  console.log('title state', await state());
  await shot('title_1440');

  // click start → story
  console.log('== story ==');
  await page.click('#btn-start');
  await sleep(700);
  await shot('story_0');
  await page.click('#btn-story-next'); await sleep(250);
  await page.click('#btn-story-next'); await sleep(250);
  await shot('story_2');
  await page.click('#btn-story-skip'); await sleep(800);
  await shot('select');

  // select kenari, deploy
  console.log('== select → brief → stage 1 ==');
  await page.click('.hero-card[data-hero="kenari"]'); await sleep(350);
  await shot('select_kenari');
  await page.click('#btn-deploy'); await sleep(800);
  await shot('brief_1');
  await page.click('#btn-mission-go'); await sleep(1400);
  console.log('game start state', await state());
  await shot('game_start');

  // Let the game run a bit with simulated input
  await sleep(1300);
  await page.keyboard.down('KeyD'); await sleep(450); await page.keyboard.up('KeyD');
  await page.keyboard.press('KeyJ'); await sleep(120); await page.keyboard.press('KeyJ'); await sleep(120); await page.keyboard.press('KeyJ'); await sleep(120); await page.keyboard.press('KeyJ');
  await sleep(500);
  await page.keyboard.press('KeyK'); await sleep(600);
  await page.keyboard.down('KeyS'); await sleep(400); await page.keyboard.up('KeyS');
  await page.keyboard.press('Space'); await sleep(250);
  for (let i = 0; i < 6; i++) { await page.keyboard.press('KeyJ'); await sleep(110); }
  await sleep(400);
  console.log('after input', await state());
  await shot('game_fight_1');

  // grant musou + trigger ultimate via key, capture cutin + mid-ult
  await page.evaluate(() => { const g = window.__satria.game; g.team[g.activeId].musou = 100; });
  await sleep(150);
  await page.keyboard.press('KeyQ'); await sleep(380);
  await shot('game_ult_cutin');
  await sleep(650);
  await shot('game_ult_mid');
  await page.waitForFunction(() => { const g = window.__satria.game; return !g.player.ult; }, null, { timeout: 9000 });
  await sleep(250);
  console.log('after ult', await state());
  console.log('perf', await page.evaluate(() => { const g = window.__satria.game; return { calls: g._perf.calls, tris: g._perf.tris, stage: g.stageId, hasRenderer: !!g.renderer3, gl: g.renderer3 ? g.renderer3.getContext().getParameter(g.renderer3.getContext().VERSION) : null }; }));

  // switch hero + heavy
  await page.keyboard.press('Digit1'); await sleep(600);
  await page.keyboard.press('KeyK'); await sleep(500);
  await page.keyboard.press('KeyJ'); await sleep(150); await page.keyboard.press('KeyJ'); await sleep(150); await page.keyboard.press('KeyJ');
  await sleep(500);
  await shot('game_fight_2');
  console.log('after switch', await state());

  // Pause test
  console.log('== pause ==');
  await page.keyboard.press('Escape'); await sleep(500);
  await shot('pause');
  console.log('paused state', await state());
  await page.click('#btn-resume'); await sleep(300);

  // force boss 1 quickly
  console.log('== force boss 1 ==');
  await page.evaluate(() => { const g = window.__satria.game; g.quotaKills = g.stage.quota; });
  await page.waitForFunction(() => { const g = window.__satria.game; return g.boss && g.bossSpawned && g.boss.state !== 'intro'; }, null, { timeout: 15000 });
  await sleep(500);
  await state().then(s => console.log('boss1', JSON.stringify(s.boss)));
  await shot('boss1_fight');
  // let boss attack while we observe a bit
  await sleep(2200);
  await shot('boss1_fight2');
  console.log('boss1 state', await state());
  // kill boss with a real player hit after lowering hp
  await page.evaluate(() => { const g = window.__satria.game; const b = g.boss; b.invuln = 0; b.hp = 5; g.applyPlayerHit(b, { dmg: 500, knock: 0, hitstop: 0.02, heavy: true }, { sx: g.player.x, sy: g.player.y, angle: 0, dirX: 1, dirY: 0, color: '#ffd24a', heroId: g.activeId }); });
  await sleep(500);
  await shot('boss1_dying');
  await page.waitForFunction(() => window.__satria.app.screen === 'upgrade', null, { timeout: 12000 });
  await sleep(700);
  await shot('upgrade');
  console.log('upgrade state', await state());

  // pick first upgrade
  await page.click('.upgrade-card'); await sleep(1400);
  await shot('brief_2');
  console.log('brief2 state', await state());
  await page.click('#btn-mission-go'); await sleep(1200);
  console.log('stage2 start', await state());
  await shot('stage2_start');

  // force boss 2
  await page.evaluate(() => { const g = window.__satria.game; g.quotaKills = g.stage.quota; });
  await page.waitForFunction(() => { const g = window.__satria.game; return g.boss && g.bossSpawned && g.boss.state !== 'intro'; }, null, { timeout: 15000 });
  await sleep(1500);
  await shot('boss2_fight');
  console.log('boss2 state', await state());
  await page.evaluate(() => { const g = window.__satria.game; const b = g.boss; b.invuln = 0; b.hp = 5; g.applyPlayerHit(b, { dmg: 500, knock: 0, hitstop: 0.02, heavy: true }, { sx: g.player.x, sy: g.player.y, angle: 0, dirX: 1, dirY: 0, color: '#ffd24a', heroId: g.activeId }); });
  await page.waitForFunction(() => window.__satria.app.screen === 'upgrade', null, { timeout: 12000 });
  await sleep(600);
  await page.click('.upgrade-card'); await sleep(1400);
  await shot('brief_3');
  await page.click('#btn-mission-go'); await sleep(1200);
  await shot('stage3_start');
  console.log('stage3 start', await state());
  await page.evaluate(() => { const g = window.__satria.game; g.quotaKills = g.stage.quota; });
  await page.waitForFunction(() => { const g = window.__satria.game; return g.boss && g.bossSpawned && g.boss.state !== 'intro'; }, null, { timeout: 15000 });
  await sleep(800);
  await shot('boss3_phase1');
  console.log('boss3 p1', JSON.stringify((await state()).boss));
  // trigger phase 2 via real hit
  await page.evaluate(() => { const g = window.__satria.game; const b = g.boss; b.invuln = 0; b.hp = 10; g.applyPlayerHit(b, { dmg: 500, knock: 0, hitstop: 0.02, heavy: true }, { sx: g.player.x, sy: g.player.y, angle: 0, dirX: 1, dirY: 0, color: '#ffd24a', heroId: g.activeId }); });
  await sleep(700);
  await shot('boss3_transform');
  await page.waitForFunction(() => { const g = window.__satria.game; return g.boss && g.boss.phase === 2 && g.boss.state === 'idle'; }, null, { timeout: 12000 });
  await sleep(1200);
  await shot('boss3_phase2');
  console.log('boss3 p2', JSON.stringify((await state()).boss));
  await sleep(3500);
  await shot('boss3_phase2_fight');
  console.log('boss3 p2 fight', await state());
  // kill phase 2
  await page.evaluate(() => { const g = window.__satria.game; const b = g.boss; b.invuln = 0; b.hp = 5; b.exposedT = 0; g.applyPlayerHit(b, { dmg: 500, knock: 0, hitstop: 0.02, heavy: true }, { sx: g.player.x, sy: g.player.y, angle: 0, dirX: 1, dirY: 0, color: '#ffd24a', heroId: g.activeId }); });
  await sleep(600);
  await shot('boss3_dying');
  await page.waitForFunction(() => window.__satria.app.screen === 'end', null, { timeout: 15000 });
  await sleep(900);
  await shot('ending');
  console.log('ending state', await state());

  console.log('== errors (' + errors.length + ') ==');
  errors.slice(0, 30).forEach((e) => console.log(' -', e));
  await browser.close();
  server.kill('SIGTERM');
  process.exit(errors.length ? 1 : 0);
}
run().catch((e) => { console.error('E2E FAILED', e); process.exit(1); });
