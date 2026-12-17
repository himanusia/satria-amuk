import { launch } from './browser.mjs';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const b = await launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errs=[]; p.on('console', m => { if (m.type()==='error'||m.type()==='warning') { errs.push(m.type()+': '+m.text()); console.log('[c]', m.type(), m.text().slice(0,200)); } });
p.on('pageerror', e => console.log('[pageerror]', e.message));
await p.goto('http://localhost:5233/', { waitUntil: 'load' });
await p.waitForFunction(() => !!window.__satria, null, { timeout: 30000 });
console.log('boot', await p.evaluate(() => ({ screen: __satria.app.screen, q: __satria.game.qualityMode, mobile: __satria.game.isMobileMode, dpr: __satria.game.dpr, isTouch: __satria.app.isTouch, cores: navigator.hardwareConcurrency, gl: (()=>{const g=__satria.game.renderer3.getContext(); const e=g.getExtension('WEBGL_debug_renderer_info'); return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER);})() })));
await sleep(1000);
await p.click('#btn-start'); await sleep(400); await p.click('#btn-story-skip'); await sleep(600);
console.log('select?', await p.evaluate(() => ({ screen: __satria.app.screen, card: !!document.querySelector('.hero-card[data-hero="lodaya"]') })));
await p.click('.hero-card[data-hero="lodaya"]'); await sleep(250); await p.click('#btn-deploy'); await sleep(600); await p.click('#btn-mission-go'); await sleep(3200);
const sample = async (ms=3000) => p.evaluate((ms) => new Promise(res => {
  const g = window.__satria.game; const ft=[]; let last=performance.now(); const t0=last; let callsSum=0, n=0, maxCalls=0, maxTris=0, maxPart=0;
  function f(now){ const ftv=now-last; last=now; ft.push(ftv); n++; callsSum+=g._perf.calls; maxCalls=Math.max(maxCalls,g._perf.calls); maxTris=Math.max(maxTris,g._perf.tris); try{const s=g.particles3.stats(); if(s.active>maxPart)maxPart=s.active;}catch(e){}
    if (now-t0<ms) requestAnimationFrame(f); else { const s=[...ft].sort((a,b)=>a-b); const sum=ft.reduce((a,b)=>a+b,0); res({ frames:n, dur:+(now-t0).toFixed(1), fps:+(n/((now-t0)/1000)).toFixed(1), avgMs:+(sum/n).toFixed(2), p95:+(s[Math.floor(s.length*0.95)].toFixed(2)), maxMs:+s[s.length-1].toFixed(2), avgCalls:Math.round(callsSum/n), maxCalls, maxTris, maxPart, dpr:g.dpr, scale:g._adaptiveScale, q:g.qualityMode, mobile:g.isMobileMode, alive:g.enemies.filter(e=>!e.dead).length, enemies:g.enemies.length, stage:g.stageId, maxAlive:g.stage.maxAlive, parts:g.particles3.stats(), info:{calls:g.renderer3.info.render.calls,tris:g.renderer3.info.render.triangles,geoms:g.renderer3.info.memory.geometries,tex:g.renderer3.info.memory.textures,progs:g.renderer3.info.programs.length} }); } }
  requestAnimationFrame(f);
}), ms);
console.log('stage1', JSON.stringify(await sample(3000)));
await p.evaluate(() => { const g=__satria.game; g.team[g.activeId].musou=100; });
await p.keyboard.press('KeyQ'); await sleep(250);
console.log('ult', JSON.stringify(await sample(2000)));
await b.close(); process.exit(0);
