import { launch } from './browser.mjs';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const b = await launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
p.on('console', m => { if (m.type() === 'error') { errs.push(m.text()); console.log('[err]', m.text().slice(0, 400)); } else if (m.type() === 'warning') console.log('[warn]', m.text().slice(0, 300)); });
p.on('pageerror', e => { errs.push(e.message); console.log('[pageerror]', e.message.slice(0, 500), (e.stack || '').split('\n').slice(0, 3).join(' | ')); });
await p.goto('http://localhost:5183/tests/3d_game3d_quick.html', { waitUntil: 'load' });
await p.waitForFunction(() => window.__ready, null, { timeout: 20000 });
console.log('ready');
await p.evaluate(() => { const { game, input } = window.__q; game.startRun('lodaya', 'campaign'); game.startStage(1, { healMode: 'none' }); input.setGameActive(true); let last = performance.now(); window.__frames = 0; function tick(now) { requestAnimationFrame(tick); const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; try { input.poll(); game.update(dt); game.render(); input.endFrame(); window.__frames++; } catch (e) { if (!window.__loopErr) { window.__loopErr = String(e.stack || e); console.log('LOOPERR ' + window.__loopErr); } } } requestAnimationFrame(tick); });
await sleep(3500);
await p.screenshot({ path: 'tests/out/quick3d_start.png' });
console.log('state1', await p.evaluate(() => { const { game } = window.__q; return { frames: window.__frames, loopErr: window.__loopErr || null, time: +game.time.toFixed(2), enemies: game.enemies.length, kills: game.stats.kills, hero: game.activeId, perf: game._perf, hp: game.team[game.activeId].hp, calls: game.renderer3.info.render.calls, tris: game.renderer3.info.render.triangles }; }));
// walk up + attack
await p.keyboard.down('KeyW'); await sleep(3300); await p.keyboard.up('KeyW');
for (let i = 0; i < 6; i++) { await p.keyboard.press('KeyJ'); await sleep(130); }
await p.keyboard.press('KeyK'); await sleep(700);
await p.screenshot({ path: 'tests/out/quick3d_fight.png' });
console.log('state2', await p.evaluate(() => { const { game } = window.__q; return { frames: window.__frames, loopErr: window.__loopErr || null, time: +game.time.toFixed(2), enemies: game.enemies.length, kills: game.stats.kills, combo: game.combo, perf: game._perf, hp: game.team[game.activeId].hp, calls: game.renderer3.info.render.calls, tris: game.renderer3.info.render.triangles, player: { x: Math.round(game.player.x), y: Math.round(game.player.y) } }; }));
await p.evaluate(() => { const { game } = window.__q; game.team[game.activeId].musou = 100; });
await p.keyboard.press('KeyQ'); await sleep(700);
await p.screenshot({ path: 'tests/out/quick3d_ult.png' });
await sleep(2500);
console.log('state3', await p.evaluate(() => { const { game } = window.__q; return { time: +game.time.toFixed(2), kills: game.stats.kills, ults: game.stats.ultsUsed, ult: !!game.player.ult, loopErr: window.__loopErr || null, perf: game._perf }; }));
await p.screenshot({ path: 'tests/out/quick3d_afterult.png' });
console.log('ERRORS', errs.length, errs.slice(0, 5));
await b.close(); process.exit(0);
