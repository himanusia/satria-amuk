import { launch } from './browser.mjs';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const b = await launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const errs = [];
p.on('console', m => { if (m.type() === 'error') { errs.push(m.text()); console.log('[err]', m.text().slice(0, 200)); } });
p.on('pageerror', e => { errs.push(e.message); console.log('[pageerror]', e.message.slice(0, 300)); });
await p.goto('http://localhost:5186/', { waitUntil: 'load' });
await p.waitForFunction(() => !!window.__satria, null, { timeout: 25000 });
await sleep(3200);
await p.screenshot({ path: 'tests/out/title_ui_hd.png' });
await p.evaluate(() => { for (const s of ['screen-title']) document.getElementById(s).style.display = 'none'; document.getElementById('menu-shade').style.display = 'none'; });
await sleep(600);
await p.screenshot({ path: 'tests/out/keyart_title.png' });
// gameplay capture
await p.reload({ waitUntil: 'load' });
await p.waitForFunction(() => !!window.__satria, null, { timeout: 25000 });
await sleep(1200);
await p.click('#btn-start'); await sleep(500); await p.click('#btn-story-skip'); await sleep(800);
await p.click('#btn-deploy'); await sleep(800); await p.click('#btn-mission-go'); await sleep(2500);
await p.keyboard.down('KeyW'); await sleep(1400); await p.keyboard.up('KeyW');
for (let i = 0; i < 4; i++) { await p.keyboard.press('KeyJ'); await sleep(150); }
await sleep(180); await p.screenshot({ path: 'tests/out/keyart_gameplay.png' });
await p.waitForFunction(() => { const g = window.__satria.game; return g.enemies.length > 5; }, null, { timeout: 5000 }).catch(() => {});
console.log('done errs', errs.length, await p.evaluate(() => { const g = window.__satria.game; return { stage: g.stageId, hero: g.activeId, kills: g.stats.kills, calls: g._perf.calls, tris: g._perf.tris, x: Math.round(g.player.x), y: Math.round(g.player.y) }; }));
await b.close(); process.exit(0);
