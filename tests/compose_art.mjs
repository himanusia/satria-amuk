import { launch } from './browser.mjs';
import fs from 'node:fs';
const ART = 'http://localhost:5186/tests/out/keyart_title.png';
const font = (f) => `@font-face{font-family:'Anton';src:url('http://localhost:5186/src/assets/fonts/Anton.ttf');}`;
const css = `
@font-face{font-family:'Anton';src:url('http://localhost:5186/src/assets/fonts/Anton.ttf');}
@font-face{font-family:'Bangers';src:url('http://localhost:5186/src/assets/fonts/Bangers.ttf');}
@font-face{font-family:'Bebas';src:url('http://localhost:5186/src/assets/fonts/BebasNeue.ttf');}
@font-face{font-family:'Jakarta';font-weight:700;src:url('http://localhost:5186/src/assets/fonts/JakartaBold.ttf');}
@font-face{font-family:'Jakarta';font-weight:800;src:url('http://localhost:5186/src/assets/fonts/JakartaExtraBold.ttf');}
*{box-sizing:border-box;margin:0;padding:0}html,body{width:100%;height:100%;overflow:hidden;background:#0d0807}
.stage{position:relative;width:100%;height:100%;overflow:hidden;font-family:'Jakarta',sans-serif;color:#f5ead8}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.shade{position:absolute;inset:0}
.logo{position:absolute;display:flex;flex-direction:column;align-items:flex-start}
.kicker{font-family:'Bebas';letter-spacing:.2em;background:linear-gradient(180deg,#ffe08a,#f6b93b);color:#1a0e0a;padding:.28em .9em .18em;border:3px solid #1a0e0a;box-shadow:4px 4px 0 #000;transform:rotate(-1.5deg) skewX(-6deg);font-size:26px;line-height:1;margin-bottom:10px;font-weight:400}
.satria{font-family:'Anton';color:#f5ead8;line-height:.82;letter-spacing:.01em;text-shadow:.035em .035em 0 #120c0a,.07em .07em 0 #120c0a,.095em .095em 0 #6e1712;}
.amuk{font-family:'Anton';line-height:.82;background:linear-gradient(180deg,#fff1b8 0%,#ffcf5c 42%,#f6a52a 70%,#ef7f1e 100%);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-stroke:.045em #120c0a;paint-order:stroke fill;filter:drop-shadow(.055em .06em 0 #9c1f1a) drop-shadow(.09em .09em 0 rgba(0,0,0,.65));position:relative}
.bang{color:#e23b2e;-webkit-text-stroke:.04em #120c0a;margin-left:.02em}
.sub{display:flex;align-items:center;gap:0;margin-top:14px;font-family:'Anton';font-size:24px;letter-spacing:.02em;text-transform:uppercase;filter:drop-shadow(4px 4px 0 rgba(0,0,0,.8))}
.sub .op{background:#f5ead8;color:#1a0e0a;padding:6px 16px 4px;clip-path:polygon(0 0,100% 0,93% 100%,0 100%);font-size:.82em;letter-spacing:.08em}
.sub .gb{background:#e23b2e;color:#fff3d6;padding:6px 18px 4px 20px;border-left:3px solid #120c0a}
.tag{font-family:'Jakarta';font-weight:700;font-size:17px;color:#f5ead8;opacity:.9;margin-top:14px;border-left:5px solid #f6b93b;padding-left:12px;text-shadow:0 2px 6px #000}
.row{display:flex;gap:10px;margin-top:16px}
.pill{font-family:'Bebas';font-size:19px;letter-spacing:.12em;padding:5px 14px 3px;border:2px solid #f6b93b;background:rgba(16,10,8,.78);color:#ffd88a;clip-path:polygon(6px 0,100% 0,calc(100% - 6px) 100%,0 100%)}
/* COVER 512 */
.cover .bg{object-position:82% 42%;transform:scale(1.04)}
.cover .shade{background:linear-gradient(180deg,rgba(10,6,5,.05) 0%,rgba(10,6,5,.25) 42%,rgba(10,6,5,.9) 78%,#0d0807 100%),linear-gradient(90deg,rgba(10,6,5,.55) 0%,transparent 45%)}
.cover .logo{left:26px;right:24px;bottom:24px;align-items:center;text-align:center}
.cover .satria{font-size:86px}.cover .amuk{font-size:86px}
.cover .sub{font-size:20px;margin-top:10px}.cover .kicker{font-size:19px;margin-bottom:6px}
.cover .tag{font-size:13px;border-left:none;padding-left:0;margin-top:10px;opacity:.85}
.cover .row{margin-top:12px}.cover .pill{font-size:15px;padding:4px 10px 2px}
/* BANNER / OG */
.wide .bg{object-position:50% 46%}
.wide .shade{background:linear-gradient(90deg,rgba(10,6,5,.96) 0%,rgba(10,6,5,.86) 28%,rgba(10,6,5,.5) 50%,rgba(10,6,5,0) 72%),linear-gradient(180deg,rgba(10,6,5,.35) 0%,transparent 22%,transparent 76%,rgba(10,6,5,.72) 100%)}
.wide .logo{left:66px;top:50%;transform:translateY(-54%)}
.wide .satria{font-size:178px}.wide .amuk{font-size:178px}
.wide .tag{font-size:24px;margin-top:22px}
.wide .row{margin-top:24px}.wide .pill{font-size:24px;padding:6px 18px 4px}
.wide .stamp{position:absolute;right:56px;bottom:44px;font-family:'Bangers';font-size:34px;letter-spacing:.06em;color:#fff3d6;background:rgba(226,59,46,.92);border:3px solid #120c0a;box-shadow:5px 5px 0 #120c0a;padding:8px 22px 5px;transform:rotate(-4deg);clip-path:polygon(8px 0,100% 0,calc(100% - 8px) 100%,0 100%)}
.og .logo{left:56px}.og .satria,.og .amuk{font-size:160px}.og .tag{font-size:22px}.og .pill{font-size:22px}.og .logo{top:50%;transform:translateY(-52%)}
`;
const html = (cls, w, h) => `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body><div class="stage ${cls}" style="width:${w}px;height:${h}px">
<img class="bg" src="${ART}"><div class="shade"></div>
<div class="logo">
  ${cls==='cover' ? `<div class="kicker">★ MUSOU 3D ANTI-KORUPSI ★</div>` : `<div class="kicker">★ GAME AMUK MUSOU 3D · KARYA RAKYAT ★</div>`}
  <div class="satria">SATRIA</div><div class="amuk">AMUK<span class="bang">!</span></div>
  <div class="sub"><span class="op">OPERASI</span><span class="gb">GEBRAK KORUPTOR</span></div>
  ${cls==='cover' ? `<div class="tag">Tiga Satria. Satu Nusantara. Nol Toleransi.</div>` : `<div class="tag">Tiga Satria. Satu Nusantara. Nol Toleransi.</div>`}
  <div class="row"><span class="pill">3 SATRIA</span><span class="pill">HORDE MUSOU</span><span class="pill">BOSS KORUPTOR</span></div>
</div>
${cls!=='cover' ? `<div class="stamp">GRATIS · LANGSUNG MAIN!</div>` : ''}
</div></body></html>`;

const b = await launch();
async function shot(cls, w, h, out, dsf=1) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dsf });
  await p.goto('http://localhost:5186/tests/3d_overlay_preview.html', { waitUntil: 'domcontentloaded' }).catch(()=>{});
  await p.setContent(html(cls, w, h), { waitUntil: 'load' });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(500);
  await p.screenshot({ path: out, clip: { x: 0, y: 0, width: w, height: h } });
  console.log('wrote', out);
  await p.close();
}
await shot('cover', 512, 512, 'public/art/cover.png', 1);
await shot('wide', 1280, 720, 'public/art/banner.png', 1);
await shot('og', 1200, 630, 'public/art/og.png', 1);
await b.close(); process.exit(0);
