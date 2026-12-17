// Mobile / responsive CSS verification for SATRIA AMUK.
// Loads the real index.html via Vite (main3d.js mocked so no WebGL boots), injects
// realistic mock content + the REAL TouchControls module, and captures screenshots +
// overflow / collision probes at phone, tablet and desktop viewports.
//
// Usage: E2E=1 npx vite --port 5224 --strictPort --bypass-lock &   (from repo root)
//        node tests/mobile_css_preview.mjs
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';

const URL = process.env.PREVIEW_URL || 'http://localhost:5224/';
const OUT = path.resolve('tests/out');
fs.mkdirSync(OUT, { recursive: true });

/* ---------------- mock art ---------------- */
const svg = (s) => 'data:image/svg+xml;utf8,' + encodeURIComponent(s.replace(/\s+/g, ' ').trim());
function fullArt(c, c2, kind) {
  const body = kind === 'lodaya'
    ? `<path d="M130 96 L86 118 L44 168 L58 196 L96 164 L100 238 L84 338 L52 398 L96 398 L128 320 L160 398 L204 398 L174 336 L162 236 L170 160 L206 196 L220 166 L178 116 Z" fill="url(#g)" stroke="#120c0a" stroke-width="7" stroke-linejoin="round"/><circle cx="130" cy="62" r="34" fill="${c2}" stroke="#120c0a" stroke-width="7"/><path d="M98 44 L78 20 L112 34 Z M162 44 L182 20 L148 34 Z" fill="${c2}" stroke="#120c0a" stroke-width="6" stroke-linejoin="round"/><path d="M114 60 L126 66 M146 60 L134 66" stroke="#120c0a" stroke-width="6" stroke-linecap="round"/><path d="M110 168 L150 220 M152 160 L118 214" stroke="#120c0a" stroke-width="12" stroke-linecap="round" opacity=".55"/>`
    : kind === 'kenari'
    ? `<path d="M130 96 L92 122 L52 150 L48 178 L98 160 L104 230 L112 300 L86 398 L120 398 L134 320 L160 398 L196 398 L160 300 L166 228 L172 158 L212 148 L226 112 L178 118 Z" fill="url(#g)" stroke="#120c0a" stroke-width="7" stroke-linejoin="round"/><circle cx="132" cy="60" r="32" fill="${c2}" stroke="#120c0a" stroke-width="7"/><path d="M100 42 Q132 12 164 42 Q150 26 132 30 Q114 26 100 42 Z" fill="#120c0a"/><path d="M116 60 L127 66 M148 60 L137 66" stroke="#120c0a" stroke-width="6" stroke-linecap="round"/><path d="M232 40 L240 40 L238 300 L232 300 Z" fill="#120c0a"/><path d="M236 60 L196 92 M236 60 L268 100 M236 60 L206 34" fill="none" stroke="#f5ead8" stroke-width="5" stroke-linecap="round"/>`
    : `<path d="M130 98 L84 122 L40 168 L54 194 L98 162 L96 236 L70 336 L40 392 L84 396 L126 316 L170 396 L212 388 L178 330 L164 234 L172 160 L210 170 L228 138 L180 114 Z" fill="url(#g)" stroke="#120c0a" stroke-width="7" stroke-linejoin="round"/><circle cx="130" cy="62" r="33" fill="${c2}" stroke="#120c0a" stroke-width="7"/><path d="M96 50 Q130 26 164 50 L166 38 Q130 16 94 38 Z" fill="${c}" stroke="#120c0a" stroke-width="6"/><path d="M114 62 L126 68 M146 62 L134 68" stroke="#120c0a" stroke-width="6" stroke-linecap="round"/><path d="M104 170 Q130 190 156 170" stroke="#120c0a" stroke-width="22" fill="none" stroke-linecap="round" opacity=".45"/>`;
  return svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 420"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3d6"/><stop offset=".3" stop-color="${c}"/><stop offset="1" stop-color="#1b110e"/></linearGradient></defs>${body}</svg>`);
}
function portrait(c, letter) {
  return svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><radialGradient id="p" cx=".38" cy=".28" r=".9"><stop offset="0" stop-color="#fff3d6"/><stop offset=".45" stop-color="${c}"/><stop offset="1" stop-color="#3a1a12"/></radialGradient></defs><rect width="120" height="120" fill="url(#p)"/><circle cx="60" cy="46" r="23" fill="#f5ead8" stroke="#120c0a" stroke-width="5"/><path d="M20 122 Q24 82 60 80 Q96 82 100 122 Z" fill="#1b110e" stroke="#120c0a" stroke-width="5"/><path d="M46 46 L52 50 M74 46 L68 50" stroke="#120c0a" stroke-width="4" stroke-linecap="round"/><text x="98" y="28" font-family="Anton, sans-serif" font-size="24" fill="#120c0a" text-anchor="middle">${letter}</text></svg>`);
}
const HEROES = [
  { id: 'lodaya', color: '#e23b2e', type: 'POWER', role: 'TIPE KEKUATAN', name: 'LODAYA', alias: 'Macan Putih Pasundan', quote: '"Korupsi sedikit? Cakar saya tidak pernah sedikit."', stats: [['ATK', 94], ['DEF', 76], ['SPD', 80]], moves: [['Combo', 'Cakar Rangkas'], ['Berat', 'Terjang Macan'], ['Dash', 'Lodaya Kilat'], ['Ngamuk', 'Amuk Pasundan']] },
  { id: 'kenari', color: '#f0b429', type: 'SPEED', role: 'TIPE KECEPATAN', name: 'KENARI', alias: 'Dewi Panah Surya', quote: '"Satu panah, seribu tikus berdasi kena."', stats: [['ATK', 86], ['DEF', 60], ['SPD', 97]], moves: [['Combo', 'Bulu Panah'], ['Berat', 'Surya Kencana'], ['Dash', 'Kepak Kenari'], ['Ngamuk', 'Hujan Panah Surya']] },
  { id: 'baruna', color: '#27b6d9', type: 'TECHNIQUE', role: 'TIPE TEKNIK', name: 'BARUNA', alias: 'Penguasa Samudra', quote: '"Tenang seperti laut, menghantam seperti badai."', stats: [['ATK', 80], ['DEF', 90], ['SPD', 72]], moves: [['Combo', 'Cambuk Ombak'], ['Berat', 'Palu Samudra'], ['Dash', 'Arus Cepat'], ['Ngamuk', 'Tsunami Nusantara']] },
];
const ART = {};
for (const h of HEROES) ART[h.id] = { full: fullArt(h.color, h.color, h.id), portrait: portrait(h.color, h.name[0]) };

/* ---------------- helpers ---------------- */
const errors = [];
const results = [];
const fail = (msg) => { results.push(['FAIL', msg]); console.log('  ✗ FAIL', msg); };
const ok = (msg) => { results.push(['ok', msg]); };

function attach(page) {
  page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
}

async function newPage(browser, viewport, { touch = false } = {}) {
  const ctx = await browser.newContext({
    viewport, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch,
  });
  const page = await ctx.newPage();
  attach(page);
  await page.route('**/@vite/client', (route) => route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* hmr off */' }));
  // serve style.css straight from disk so E2E-mode Vite (watch disabled) never caches a stale copy
  await page.route('**/src/style.css', (route) => route.fulfill({ status: 200, contentType: 'text/css', body: fs.readFileSync(path.resolve('src/style.css'), 'utf8') }));
  await page.route('**/src/main3d.js', (route) => route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* main3d mocked for deterministic css preview */' }));
  // While the lead's emergency src/mobile.css is linked after style.css, it overrides
  // this stylesheet with !important. MOBILE_CSS=1 tests the combined stack; default
  // validates src/style.css standalone.
  if (process.env.MOBILE_CSS !== '1') {
    await page.route('**/src/mobile.css', (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '/* neutralised in style.css standalone test */' }));
  }
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(350);
  return { ctx, page };
}

async function injectMocks(page) {
  await page.evaluate(({ heroes, art }) => {
    const $ = (s) => document.querySelector(s);
    // ---------- story ----------
    const STORY = [
      { panel: 0, kicker: 'NUSANTARA, 2099', title: 'Negeri Kaya, Rakyat Tercekik', stamp: 'NUSANTARA 2099', num: '01', text: 'Tanahnya subur, lautnya luas, rakyatnya pekerja keras. Tapi uang negara menguap ke kantong para tikus berdasi. Harga sembako meroket, rakyat menjerit, sementara istana berpesta.', quote: '"Kekayaan Nusantara habis dilahap korupsi."' },
      { panel: 2, kicker: 'SINDIKAT TIKUS BERDASI', title: 'Duit Rakyat Jadi Jamuan Mereka', stamp: 'KORUPSI!', num: '03', text: 'Proyek fiktif, mark-up anggaran, dan suap berjamaah. Setiap rupiah yang dicuri adalah sekolah, puskesmas, dan masa depan yang hilang.', quote: '"Makan uang rakyat, sisakan remah-remah."' },
      { panel: 4, kicker: 'TIGA SATRIA DATANG', title: 'Lodaya. Kenari. Baruna.', stamp: 'AMUK!', num: '05', text: 'Tiga satria pewaris kekuatan Nusantara bangkit. Macan Putih Pasundan, Dewi Panah Surya, dan Penguasa Samudra bersumpah: tidak ada toleransi bagi koruptor.', quote: '"Satu gebrakan. Nol toleransi."' },
    ];
    window.__setStory = (i) => {
      const p = STORY[i];
      const artEl = $('#story-art');
      artEl.setAttribute('data-panel', p.panel);
      artEl.classList.remove('panel-art'); void artEl.offsetWidth; artEl.classList.add('panel-art');
      $('#story-stamp').textContent = p.stamp;
      $('#story-num').textContent = p.num;
      $('#story-kicker').textContent = p.kicker;
      $('#story-title').textContent = p.title;
      $('#story-text').textContent = p.text;
      $('#story-quote').textContent = p.quote;
      $('#story-dots').innerHTML = STORY.map((_, k) => `<button class="dot${k === i ? ' active' : ''}" aria-label="Panel ${k + 1}"></button>`).join('');
    };
    window.__setStory(0);

    // ---------- hero cards ----------
    $('#hero-cards').innerHTML = heroes.map((h) => `
      <article class="hero-card" data-hero="${h.id}" style="--hero-color:${h.color}">
        <div class="hc-top"><span class="hc-type">${h.type}</span><span class="hc-role">${h.role}</span></div>
        <div class="hc-art"><div class="hc-glow"></div><img class="hc-full" src="${art[h.id].full}" alt=""></div>
        <div class="hc-info">
          <div class="hc-name-row"><h3>${h.name}</h3><img class="hc-portrait" src="${art[h.id].portrait}" alt=""></div>
          <div class="hc-alias">${h.alias}</div>
          <p class="hc-quote">${h.quote}</p>
          <div class="hc-stats">${h.stats.map(([k, v]) => `<div class="hc-stat"><span>${k}</span><div class="stat-track"><div class="stat-fill" style="width:${v}%"></div></div></div>`).join('')}</div>
          <ul class="hc-moves">${h.moves.map(([k, v]) => `<li><b>${k}</b><span>${v}</span></li>`).join('')}</ul>
        </div>
        <div class="hc-select-tag">✓ DIPILIH</div>
      </article>`).join('');
    document.querySelector('.hero-card[data-hero="lodaya"]').classList.add('selected');

    // ---------- brief ----------
    $('#brief-no').textContent = 'MISI 01';
    $('#brief-location').textContent = 'Pasar Rebutan, Jakarta';
    $('#brief-time').textContent = 'Senja';
    $('#brief-name').textContent = 'PASAR REBUTAN';
    $('#brief-text').textContent = 'Preman bayaran Sang Koruptor menguasai pasar dan memalak pedagang. Gebrak semua tikus berdasi, hancurkan barang bukti, dan tumbangkan juragan golok yang menjaga kawasan.';
    $('#brief-objective').textContent = 'Kalahkan 120 tikus berdasi dan tumbangkan Preman Pasar tanpa membiarkan satu pun satria tumbang.';
    $('#brief-tips').innerHTML = ['Hajar Oknum Perisai pakai jurus berat atau serang dari belakang.', 'Hancurkan peti dan drum untuk bonus Duit Rakyat serta Es Teh.', 'Ganti satria saat combo tinggi untuk ledakan kejut area.'].map((t) => `<li>${t}</li>`).join('');

    // ---------- upgrade ----------
    const ups = [
      { c: '#f6b93b', rarity: 'BERKAH NUSANTARA', icon: '⚔', title: 'Otak Baja', desc: '+25% damage semua jurus berat dan combo finisher.', flavor: '"Pikiran setajam keris, hati sekuat baja."' },
      { c: '#e23b2e', rarity: 'BERKAH LELUHUR', icon: '🔥', title: 'Darah Pewaris', desc: 'HP maksimal +150 dan regenerasi saat combo di atas 30.', flavor: '"Api perjuangan tak pernah padam."' },
      { c: '#17b8b0', rarity: 'BERKAH SAMUDRA', icon: '🛡', title: 'Kulit Karang', desc: 'Kurangi damage masuk 15% dan kebal saat dash.', flavor: '"Tenang di permukaan, kokoh di dasar."' },
    ];
    $('#upgrade-cards').innerHTML = ups.map((u) => `<button class="upgrade-card" style="--upgrade-c:${u.c}"><div class="uc-rarity">${u.rarity}</div><div class="uc-icon">${u.icon}</div><h3>${u.title}</h3><p class="uc-desc">${u.desc}</p><p class="uc-flavor">${u.flavor}</p><span class="uc-pick">PILIH BERKAH ▶</span></button>`).join('');

    // ---------- credits / pause ----------
    $('#credits-lines').innerHTML = [['Ide & Desain Game', 'Jagat Satria'], ['Pemrograman', 'Tim Operasi Gebrak'], ['Karakter & Animasi', 'Studio Wayang Komik'], ['Musik & Efek Suara', 'Gamelan Distorsi'], ['Suara Satria', 'Rakyat Nusantara']].map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
    $('#credits-disclaimer').textContent = 'Karya orisinal untuk hiburan rakyat. Semua tokoh, satria, dan tikus berdasi dalam game ini adalah fiksi belaka.';
    $('#pause-stats').innerHTML = [['WAKTU', '02:37'], ['SKOR', '48.120'], ['TUMBANG', '34']].map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');

    // ---------- end (victory) ----------
    $('#end-kicker').textContent = 'HASIL OPERASI · MISI 05';
    $('#end-title').textContent = 'KORUPTOR TUMBANG!';
    $('#end-subtitle').textContent = 'Sang Koruptor digelandang ke pengadilan rakyat. Duit rakyat kembali ke rakyat. Nusantara bersorak!';
    $('#end-rank-letter').textContent = 'S';
    $('#end-rank-label').textContent = 'SATRIA SEJATI';
    $('#end-rank-quote').textContent = '"Gebrakanmu bikin tikus berdasi kabur ke luar negeri."';
    $('#end-stats').innerHTML = [['WAKTU', '04:12'], ['SKOR GEBRAKAN', '128.450'], ['TUMBANG', '128'], ['COMBO MAKS', '99 HIT'], ['DUIT RAKYAT', '1.250.000'], ['DAMAGE DITERIMA', '240']].map(([a, b]) => `<div class="stat-tile"><span>${a}</span><b>${b}</b></div>`).join('');
    $('#end-epilogue').innerHTML = '<p>Dari pasar rebutan sampai menara istana, gaung gebrakanmu terdengar ke seluruh penjuru negeri. Para tikus berdasi gemetar tiap mendengar nama Satria Amuk.</p><p>Namun di balik jeruji, Sang Koruptor hanya tersenyum. "Kalian hanya menangkap satu tikus..."</p>';
    document.querySelector('#btn-end-next .btn-label').textContent = 'LANJUTKAN';

    // ---------- HUD base ----------
    const team = [
      { id: 'lodaya', color: '#e23b2e', name: 'LODAYA', cls: 'active', state: 'AKTIF', hp: 68 },
      { id: 'kenari', color: '#f0b429', name: 'KENARI', cls: 'ready', state: 'SIAP', hp: 100 },
      { id: 'baruna', color: '#27b6d9', name: 'BARUNA', cls: 'down', state: 'TUMBANG', hp: 0 },
    ];
    $('#team-cards').innerHTML = team.map((t, i) => `<div class="team-card ${t.cls}" data-hero="${t.id}" role="button" tabindex="0" style="--hero-color:${t.color}"><span class="tc-key">${i + 1}</span><img class="tc-portrait" src="${art[t.id].portrait}" alt=""><div class="tc-info"><b>${t.name}</b><div class="tc-hp"><div class="tc-hp-fill" style="width:${t.hp}%"></div></div></div><span class="tc-state">${t.state}</span></div>`).join('');
    $('#hud-portrait').src = art.lodaya.portrait;
    $('#hp-fill').style.width = '68%';
    $('#hp-ghost').style.width = '80%';
    $('#hp-text').textContent = '420 / 620';
    $('#musou-fill').style.width = '100%';
    $('#musou-bar').classList.add('full');
    $('#buff-chips').innerHTML = '<span class="buff-chip">SEMANGAT +15%</span><span class="buff-chip crimson">Darah Pewaris</span>';
    $('#hud-timer').textContent = '02:37';
    $('#hud-score').textContent = '048120';
    $('#hud-coins').textContent = '12.480';
    $('#hud-stage-label').textContent = 'MISI 01 · PASAR REBUTAN';
    $('#hud-objective-text').textContent = 'Gebrak Tikus Berdasi';
    $('#hud-objective-count').textContent = '42/120';
    $('#objective-fill').style.width = '35%';
    $('#boss-name').textContent = 'PREMAN PASAR';
    $('#boss-phase').textContent = 'FASE 1';
    $('#boss-hp-fill').style.width = '72%';
    $('#boss-hp-delay').style.width = '80%';
    $('#boss-pips').innerHTML = '<i class="on"></i><i class="on"></i><i></i>';
    $('#combo-box').classList.add('hot');
    $('#combo-num').textContent = '47';
    $('#combo-rank').textContent = 'A';
    $('#combo-decay-fill').style.width = '62%';
    $('#combo-callout').textContent = 'GENGS!!';
    $('#combo-callout').classList.add('show');
    $('#cd-heavy').style.height = '60%';
    document.querySelector('.skill[data-skill="heavy"]').classList.add('cooling');
    $('#skill-ult').classList.add('ready');
    $('#toast-stack').innerHTML = '<div class="toast">+ Rp 2.500 · DUIT RAKYAT</div>';
    $('#boss-taunt-text').textContent = '"Kau mau lawan siapa, bocah ingusan?!"';
    $('#boss-taunt').classList.add('show');
    // minimap mock
    const mm = $('#minimap');
    const mx = mm.getContext('2d');
    mx.fillStyle = '#0c1917'; mx.fillRect(0, 0, 300, 200);
    mx.strokeStyle = 'rgba(246,185,59,.5)'; mx.lineWidth = 4; mx.strokeRect(20, 20, 260, 160);
    mx.fillStyle = 'rgba(226,59,46,.78)';
    [[80, 70], [130, 120], [190, 80], [220, 140], [100, 150], [160, 50]].forEach(([x, y]) => { mx.beginPath(); mx.arc(x, y, 9, 0, 7); mx.fill(); });
    mx.fillStyle = '#ffcf5c'; mx.beginPath(); mx.arc(150, 105, 14, 0, 7); mx.fill(); mx.strokeStyle = '#120c0a'; mx.lineWidth = 4; mx.stroke();

    // backdrop painting for the title canvas
    const c = document.getElementById('menu-canvas');
    const r = c.getBoundingClientRect();
    c.width = Math.max(2, r.width * 2); c.height = Math.max(2, r.height * 2);
    const x = c.getContext('2d');
    x.scale(2, 2);
    const w = r.width, h = r.height;
    const g = x.createRadialGradient(w * 0.74, h * 0.48, 20, w * 0.74, h * 0.48, w * 0.46);
    g.addColorStop(0, 'rgba(255,207,92,.42)'); g.addColorStop(0.45, 'rgba(226,59,46,.28)'); g.addColorStop(1, 'rgba(13,9,8,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    const imgs = ['baruna', 'kenari', 'lodaya'].map((id) => { const im = new Image(); im.src = art[id].full; return im; });
    const heights = [520, 470, 660];
    const xs = [w * 0.88, w * 0.72, w * 0.80];
    imgs.forEach((im, i) => {
      const hh = Math.min(heights[i], h * 0.86), ww = hh * (260 / 420);
      x.globalAlpha = i === 2 ? 0.97 : 0.8;
      x.drawImage(im, xs[i] - ww / 2, h - hh, ww, hh);
    });
    x.globalAlpha = 1;
  }, { heroes: HEROES, art: ART });

  // extra freeze CSS for deterministic screenshots (toasts / cut-ins)
  await page.addStyleTag({ content: `
    .toast { animation: none !important; opacity: 1 !important; }
    #ult-cutin.show, #boss-cutin.show, #stage-banner.show { animation: none !important; opacity: 1 !important; visibility: visible !important; }
    #ult-cutin.show .cutin-slash, #boss-cutin.show .cutin-slash { animation: none !important; clip-path: inset(0 0 0 0) !important; }
    #ult-cutin.show .cutin-content > *, #boss-cutin.show .cutin-content > *, #stage-banner.show .sb-kicker, #stage-banner.show .sb-name, #stage-banner.show .sb-sub { animation: none !important; opacity: 1 !important; }
    #stage-banner.show::before { animation: none !important; transform: skewY(-2.2deg) scaleX(1) !important; }
  ` });

  // build the REAL touch controls DOM via the real module (falls back to static markup)
  const touchOk = await page.evaluate(async () => {
    try {
      const mod = await import('/src/touch.js');
      const tc = new mod.TouchControls({ container: document.getElementById('touch-controls') });
      window.__tc = tc;
      return !!document.querySelector('#touch-controls .touch-btn.touch-attack');
    } catch (e) {
      console.warn('touch module import failed', e);
      return false;
    }
  });
  if (!touchOk) {
    await page.evaluate(() => {
      document.getElementById('touch-controls').innerHTML = '<div class="touch-layer"><div class="touch-stick" id="touch-stick"><div class="touch-stick-base"><span class="touch-stick-label">GERAK</span></div><div class="touch-stick-knob"></div></div><div class="touch-actions"><button type="button" class="touch-btn touch-ult" data-touch="ult"><span class="touch-btn-glyph">Q</span><span class="touch-btn-label">NGAMUK</span></button><button type="button" class="touch-btn touch-heavy" data-touch="heavy"><span class="touch-btn-glyph">K</span><span class="touch-btn-label">BERAT</span></button><button type="button" class="touch-btn touch-dash" data-touch="dash"><span class="touch-btn-glyph">⤢</span><span class="touch-btn-label">DASH</span></button><button type="button" class="touch-btn touch-attack" data-touch="attack"><span class="touch-btn-glyph">J</span><span class="touch-btn-label">GEBRAK</span></button></div></div>';
    });
  }
  console.log('touch controls built via real touch.js:', touchOk);
}

async function showScreen(page, id) {
  await page.evaluate((id) => {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    document.getElementById('game-layer').classList.add('hidden');
    document.getElementById('rotate-overlay').classList.remove('show');
    if (window.__tc) window.__tc.setEnabled(false);
    const s = document.getElementById(id);
    s.classList.add('active');
    s.scrollTop = 0;
    const card = s.querySelector('.modal-card, .brief-card, .end-card');
    if (card) card.scrollTop = 0;
  }, id);
  await page.waitForTimeout(520);
}
async function showGame(page, { boss = true } = {}) {
  await page.evaluate((boss) => {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    document.getElementById('game-layer').classList.remove('hidden');
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('rotate-overlay').classList.remove('show');
    document.getElementById('boss-bar').classList.toggle('hidden', !boss);
    document.getElementById('objective-panel').classList.toggle('hidden', boss);
    if (window.__tc) {
      const on = document.body.classList.contains('touch-mode');
      window.__tc.setEnabled(on);
      if (on) {
        window.__tc.update({ team: { 0: { musou: 100, dashCharges: 1, heavyCd: 2 } }, activeId: 0, state: 'playing' });
        // reset any floating stick anchor left by previous probes
        window.__tc._resetInputs(true);
      }
    }
  }, boss);
  await page.waitForTimeout(260);
}

async function checkOverflow(page, label) {
  const m = await page.evaluate(() => {
    const ae = document.activeElement;
    const active = document.querySelector('.screen.active');
    const out = {
      doc: document.documentElement.scrollWidth - window.innerWidth,
      body: document.body.scrollWidth - window.innerWidth,
      app: document.getElementById('app').scrollWidth - document.getElementById('app').clientWidth,
    };
    if (active) {
      out.screen = active.id;
      out.screenX = active.scrollWidth - active.clientWidth;
      out.scrollable = active.scrollHeight - active.clientHeight;
    }
    return out;
  });
  const bad = [];
  if (m.doc > 1) bad.push(`doc overflowX ${m.doc}`);
  if (m.body > 1) bad.push(`body overflowX ${m.body}`);
  if (m.app > 1) bad.push(`app overflowX ${m.app}`);
  if (m.screenX > 1) bad.push(`${m.screen} overflowX ${m.screenX}`);
  if (bad.length) fail(`${label}: ${bad.join(', ')}`); else ok(`${label} no overflow (scrollY ${m.scrollable ?? 0})`);
  return m;
}

async function reachable(page, label, selectors, { allowScroll = true } = {}) {
  const res = await page.evaluate(({ selectors, allowScroll }) => {
    const out = [];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (!el) { out.push({ sel, ok: false, why: 'missing' }); continue; }
      if (allowScroll) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      const inside = r.width > 0 && r.height > 0 && r.left >= -1 && r.right <= window.innerWidth + 1 && r.top >= -1 && r.bottom <= window.innerHeight + 1;
      out.push({ sel, ok: inside, r: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] });
    }
    return out;
  }, { selectors, allowScroll });
  const bad = res.filter((r) => !r.ok);
  if (bad.length) fail(`${label} unreachable: ${bad.map((b) => `${b.sel} ${JSON.stringify(b.r || b.why)}`).join(' | ')}`);
  else ok(`${label} controls reachable`);
  return res;
}

async function probeHud(page, label) {
  const res = await page.evaluate(() => {
    const rect = (s) => { const el = document.querySelector(s); if (!el) return null; const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return null; const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return null; return { s, l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
    const R = {};
    const sels = {
      hero: '.hud-hero', topleft: '.hud-topleft', objective: '.objective-panel', boss: '#boss-bar', topcenter: '.hud-topcenter',
      meta: '.hud-meta', corner: '.hud-corner-btns', topright: '.hud-topright', team: '#team-cards', teamCard: '.team-card',
      combo: '#combo-box', taunt: '#boss-taunt', toast: '#toast-stack', hint: '#control-hint', skills: '.hud-bottomright',
      stick: '.touch-stick-base', knob: '.touch-stick-knob', actions: '.touch-actions',
      attack: '.touch-attack', heavy: '.touch-heavy', dash: '.touch-dash', ult: '.touch-ult', minimap: '.minimap-wrap',
    };
    for (const [k, s] of Object.entries(sels)) R[k] = rect(s);
    const pairs = [
      ['hero', 'objective'], ['hero', 'boss'], ['hero', 'meta'], ['hero', 'team'], ['topleft', 'topcenter'],
      ['topcenter', 'meta'], ['topcenter', 'corner'], ['topcenter', 'team'], ['boss', 'meta'], ['boss', 'corner'], ['boss', 'combo'],
      ['team', 'objective'], ['team', 'boss'], ['team', 'combo'], ['team', 'attack'], ['team', 'heavy'], ['team', 'dash'], ['team', 'ult'],
      ['team', 'taunt'], ['team', 'toast'], ['team', 'stick'], ['corner', 'team'],
      ['combo', 'meta'], ['combo', 'corner'], ['combo', 'ult'], ['combo', 'heavy'], ['combo', 'attack'], ['combo', 'dash'],
      ['taunt', 'attack'], ['taunt', 'heavy'], ['taunt', 'dash'], ['taunt', 'ult'], ['taunt', 'stick'], ['taunt', 'toast'], ['taunt', 'combo'], ['taunt', 'team'],
      ['toast', 'attack'], ['toast', 'dash'], ['toast', 'ult'], ['toast', 'stick'],
      ['attack', 'heavy'], ['attack', 'dash'], ['attack', 'ult'], ['heavy', 'dash'], ['heavy', 'ult'], ['dash', 'ult'],
      ['stick', 'attack'], ['stick', 'dash'], ['stick', 'ult'], ['stick', 'heavy'],
    ];
    const hits = [];
    for (const [a, b] of pairs) {
      const A = R[a], B = R[b];
      if (!A || !B) continue;
      const ix = Math.min(A.r, B.r) - Math.max(A.l, B.l);
      const iy = Math.min(A.b, B.b) - Math.max(A.t, B.t);
      if (ix > 1.5 && iy > 1.5) hits.push(`${a}×${b} ${Math.round(ix)}×${Math.round(iy)}`);
    }
    const oob = [];
    const vw = window.innerWidth, vh = window.innerHeight;
    for (const k of ['hero', 'objective', 'boss', 'meta', 'corner', 'team', 'combo', 'attack', 'heavy', 'dash', 'ult', 'stick']) {
      const A = R[k]; if (!A) continue;
      if (A.l < -1 || A.t < -1 || A.r > vw + 1 || A.b > vh + 1) oob.push(`${k} [${Math.round(A.l)},${Math.round(A.t)},${Math.round(A.r)},${Math.round(A.b)}]`);
    }
    // knob centered on base at rest
    let knobOff = null;
    if (R.stick && R.knob) {
      const dx = (R.knob.l + R.knob.r) / 2 - (R.stick.l + R.stick.r) / 2;
      const dy = (R.knob.t + R.knob.b) / 2 - (R.stick.t + R.stick.b) / 2;
      knobOff = Math.round(Math.hypot(dx, dy));
    }
    const vis = { hint: !!R.hint, skills: !!R.skills, minimap: !!R.minimap, taunt: !!R.taunt, toast: !!R.toast };
    return { hits, oob, knobOff, R, vis, sizes: { stick: R.stick && Math.round(R.stick.w), attack: R.attack && Math.round(R.attack.w), heavy: R.heavy && Math.round(R.heavy.w), dash: R.dash && Math.round(R.dash.w), ult: R.ult && Math.round(R.ult.w), combo: R.combo && [Math.round(R.combo.w), Math.round(R.combo.h)] } };
  });
  if (res.hits.length || res.oob.length) fail(`${label} collisions: ${res.hits.join(', ') || '-'} | oob: ${res.oob.join(', ') || '-'}`);
  else ok(`${label} no HUD collisions`);
  if (res.knobOff !== null && res.knobOff > 2) fail(`${label} knob off-center by ${res.knobOff}px`);
  console.log('   sizes', JSON.stringify(res.sizes), 'knobOff', res.knobOff, 'vis', JSON.stringify(res.vis));
  return res;
}

const browser = await launch();
const touch = await newPage(browser, { width: 390, height: 844 }, { touch: true });
const tp = touch.page;

/* ============ 1. BOOT SPLASH ============ */
console.log('\n== boot splash ==');
await tp.screenshot({ path: path.join(OUT, 'mobile_css_boot_390x844.png') });
await tp.setViewportSize({ width: 844, height: 390 });
await tp.waitForTimeout(150);
await tp.screenshot({ path: path.join(OUT, 'mobile_css_boot_844x390.png') });
const bootInfo = await tp.evaluate(() => {
  const b = document.getElementById('boot-splash');
  const r = b.querySelector('.boot-box').getBoundingClientRect();
  return { z: getComputedStyle(b).zIndex, pos: getComputedStyle(b).position, box: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], logoFont: getComputedStyle(b.querySelector('.boot-logo')).fontFamily };
});
console.log('   boot', JSON.stringify(bootInfo));
await tp.evaluate(() => document.getElementById('boot-splash').classList.add('done'));
await tp.waitForTimeout(650);
const bootDone = await tp.evaluate(() => { const cs = getComputedStyle(document.getElementById('boot-splash')); return { opacity: cs.opacity, visibility: cs.visibility, pe: cs.pointerEvents }; });
if (bootDone.opacity !== '0' || bootDone.visibility !== 'hidden') fail(`boot splash .done not hidden: ${JSON.stringify(bootDone)}`); else ok('boot splash .done hides overlay');

await injectMocks(tp);
await tp.evaluate(() => document.body.classList.add('touch-mode'));

/* ============ 2. TITLE ============ */
console.log('\n== title ==');
await tp.setViewportSize({ width: 844, height: 390 });
await showScreen(tp, 'screen-title');
await checkOverflow(tp, 'title 844x390');
await tp.screenshot({ path: path.join(OUT, 'mobile_css_title_844x390.png') });
await reachable(tp, 'title 844x390', ['#btn-start', '#btn-bossrush', '#btn-howto', '#btn-credits', '#btn-mute-title']);
await tp.evaluate(() => { document.getElementById('screen-title').scrollTop = 0; });
for (const [w, h] of [[812, 375], [740, 360], [667, 375], [568, 320], [932, 430]]) {
  await tp.setViewportSize({ width: w, height: h });
  await showScreen(tp, 'screen-title');
  await checkOverflow(tp, `title ${w}x${h}`);
  await reachable(tp, `title ${w}x${h}`, ['#btn-start', '#btn-bossrush', '#btn-howto', '#btn-credits']);
  await tp.evaluate(() => { document.getElementById('screen-title').scrollTop = 0; });
  if (w === 667 || w === 568) await tp.screenshot({ path: path.join(OUT, `mobile_css_title_${w}x${h}.png`) });
}
for (const [w, h] of [[390, 844], [360, 640], [412, 915]]) {
  await tp.setViewportSize({ width: w, height: h });
  await showScreen(tp, 'screen-title');
  await checkOverflow(tp, `title ${w}x${h}`);
  await reachable(tp, `title ${w}x${h}`, ['#btn-start', '#btn-bossrush', '#btn-howto', '#btn-credits', '#btn-mute-title']);
  if (w !== 412) await tp.screenshot({ path: path.join(OUT, `mobile_css_title_${w}x${h}.png`) });
}

/* ============ 3. STORY ============ */
console.log('\n== story ==');
await tp.setViewportSize({ width: 844, height: 390 });
await showScreen(tp, 'screen-story');
await checkOverflow(tp, 'story 844x390');
await reachable(tp, 'story 844x390', ['.story-dots', '#btn-story-skip', '#btn-story-prev', '#btn-story-next'], { allowScroll: false });
await tp.screenshot({ path: path.join(OUT, 'mobile_css_story_844x390.png') });
for (const [w, h] of [[667, 375], [740, 360]]) {
  await tp.setViewportSize({ width: w, height: h });
  await showScreen(tp, 'screen-story');
  await checkOverflow(tp, `story ${w}x${h}`);
  await reachable(tp, `story ${w}x${h}`, ['.story-dots', '#btn-story-skip', '#btn-story-prev', '#btn-story-next'], { allowScroll: false });
  if (w === 667) await tp.screenshot({ path: path.join(OUT, `mobile_css_story_${w}x${h}.png`) });
}
await tp.setViewportSize({ width: 390, height: 844 });
await showScreen(tp, 'screen-story');
let m = await checkOverflow(tp, 'story 390x844');
console.log('   story 390x844 scrollable by', m.scrollable, 'px');
await tp.screenshot({ path: path.join(OUT, 'mobile_css_story_390x844.png') });
await reachable(tp, 'story 390x844', ['.story-dots', '#btn-story-skip', '#btn-story-prev', '#btn-story-next'], { allowScroll: true });
await tp.evaluate(() => { document.getElementById('screen-story').scrollTop = 0; });
await tp.waitForTimeout(200);
await tp.screenshot({ path: path.join(OUT, 'mobile_css_story_390x844_top.png') });

/* ============ 4. HERO SELECT ============ */
console.log('\n== select ==');
await showScreen(tp, 'screen-select');
await checkOverflow(tp, 'select 390x844');
// sticky deploy must be visible right away & after scrolling to bottom
const stickyTop = await tp.evaluate(() => { const r = document.getElementById('btn-deploy').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, vh: innerHeight }; });
if (stickyTop.bottom > stickyTop.vh + 1 || stickyTop.top < 0) fail(`select 390x844 #btn-deploy not visible at top: ${JSON.stringify(stickyTop)}`); else ok('select 390x844 deploy sticky visible at top');
await tp.screenshot({ path: path.join(OUT, 'mobile_css_select_390x844.png') });
await tp.evaluate(() => { const s = document.getElementById('screen-select'); s.scrollTop = s.scrollHeight; });
await tp.waitForTimeout(250);
await tp.screenshot({ path: path.join(OUT, 'mobile_css_select_390x844_bottom.png') });
await reachable(tp, 'select 390x844 bottom', ['#btn-select-back', '#btn-deploy'], { allowScroll: false });
await checkOverflow(tp, 'select 390x844 bottom');
for (const [w, h] of [[844, 390], [667, 375], [360, 640]]) {
  await tp.setViewportSize({ width: w, height: h });
  await showScreen(tp, 'screen-select');
  await checkOverflow(tp, `select ${w}x${h}`);
  await reachable(tp, `select ${w}x${h}`, ['#btn-select-back', '#btn-deploy'], { allowScroll: false });
  await tp.screenshot({ path: path.join(OUT, `mobile_css_select_${w}x${h}.png`) });
  await tp.evaluate(() => { const s = document.getElementById('screen-select'); s.scrollTop = s.scrollHeight; });
  await tp.waitForTimeout(200);
  await checkOverflow(tp, `select ${w}x${h} bottom`);
  await reachable(tp, `select ${w}x${h} bottom`, ['#btn-select-back', '#btn-deploy'], { allowScroll: false });
  if (w === 844) await tp.screenshot({ path: path.join(OUT, `mobile_css_select_${w}x${h}_bottom.png`) });
}

/* ============ 5. BRIEF ============ */
console.log('\n== brief ==');
for (const [w, h] of [[390, 844], [844, 390], [667, 375], [360, 640]]) {
  await tp.setViewportSize({ width: w, height: h });
  await showScreen(tp, 'screen-brief');
  await checkOverflow(tp, `brief ${w}x${h}`);
  await reachable(tp, `brief ${w}x${h}`, ['#btn-brief-back', '#btn-mission-go']);
  if (w === 390 || w === 844) {
    await tp.evaluate(() => { document.getElementById('screen-brief').scrollTop = 0; });
    await tp.waitForTimeout(150);
    await tp.screenshot({ path: path.join(OUT, `mobile_css_brief_${w}x${h}.png`) });
  }
}

/* ============ 6. UPGRADE ============ */
console.log('\n== upgrade ==');
for (const [w, h] of [[390, 844], [360, 640], [844, 390], [667, 375]]) {
  await tp.setViewportSize({ width: w, height: h });
  await showScreen(tp, 'screen-upgrade');
  const top1 = await tp.evaluate(() => document.querySelector('#screen-upgrade .screen-head').getBoundingClientRect().top);
  const m2 = await checkOverflow(tp, `upgrade ${w}x${h}`);
  if (top1 < -1) fail(`upgrade ${w}x${h} header clipped at top (${Math.round(top1)})`); else ok(`upgrade ${w}x${h} header visible at scrollTop 0`);
  if (w === 390 || w === 844) await tp.screenshot({ path: path.join(OUT, `mobile_css_upgrade_${w}x${h}.png`) });
  if (w === 360) await tp.screenshot({ path: path.join(OUT, `mobile_css_upgrade_${w}x${h}.png`) });
}

/* ============ 7. END VICTORY ============ */
console.log('\n== end ==');
for (const [w, h] of [[390, 844], [844, 390], [667, 375], [360, 640]]) {
  await tp.setViewportSize({ width: w, height: h });
  await showScreen(tp, 'screen-end');
  await checkOverflow(tp, `end ${w}x${h}`);
  await reachable(tp, `end ${w}x${h}`, ['#btn-end-menu', '#btn-end-next'], { allowScroll: w < 700 && h > 500 ? true : false });
  if (w === 390 || w === 844 || w === 667) {
    await tp.evaluate(() => { document.getElementById('screen-end').scrollTop = 0; });
    await tp.waitForTimeout(150);
    await tp.screenshot({ path: path.join(OUT, `mobile_css_end_${w}x${h}.png`) });
  }
}

/* ============ 8. MODALS (howto / credits / pause) ============ */
console.log('\n== modals ==');
for (const [w, h] of [[390, 844], [844, 390], [667, 375]]) {
  await tp.setViewportSize({ width: w, height: h });
  await showScreen(tp, 'screen-howto');
  await checkOverflow(tp, `howto ${w}x${h}`);
  // card scroll + close/siap reachable
  const hw = await tp.evaluate(() => {
    const card = document.querySelector('#screen-howto .modal-card');
    const r = card.getBoundingClientRect();
    const btn = card.querySelector('.modal-actions .btn');
    card.scrollTop = card.scrollHeight;
    const rb = btn.getBoundingClientRect();
    const close = card.querySelector('.modal-close').getBoundingClientRect();
    const out = { cardH: Math.round(r.height), vh: innerHeight, cardScrollable: card.scrollHeight - card.clientHeight, siap: [Math.round(rb.top), Math.round(rb.bottom)], closeTop: [Math.round(close.top), Math.round(close.bottom)] };
    card.scrollTop = 0;
    return out;
  });
  console.log('   howto', w + 'x' + h, JSON.stringify(hw));
  if (hw.cardH > hw.vh || hw.siap[1] > hw.vh + 1) fail(`howto ${w}x${h} SIAP button not reachable (${JSON.stringify(hw)})`); else ok(`howto ${w}x${h} card scroll + SIAP reachable`);
  if (w === 390 || w === 844) await tp.screenshot({ path: path.join(OUT, `mobile_css_howto_${w}x${h}.png`) });
  if (w === 390) {
    await tp.evaluate(() => { const c = document.querySelector('#screen-howto .modal-card'); c.scrollTop = c.scrollHeight; });
    await tp.waitForTimeout(150);
    await tp.screenshot({ path: path.join(OUT, 'mobile_css_howto_390x844_bottom.png') });
  }
}
// howto-touch block (appended for touch play: h4 + .howto-touch-grid + .howto-touch-note)
await tp.setViewportSize({ width: 390, height: 844 });
await showScreen(tp, 'screen-howto');
await tp.evaluate(() => {
  const card = document.querySelector('#screen-howto .modal-card');
  const box = document.createElement('div');
  box.className = 'howto-touch';
  box.innerHTML = `<h4>KONTROL SENTUH</h4><div class="howto-touch-grid">${[['Joystick kiri', 'Geser ke segala arah. Lepas untuk berhenti.'], ['Tombol GEBRAK', 'Tahan untuk gebrak beruntun sampai 4 langkah.'], ['Tombol BERAT', 'Jurus berat, tembus tameng & cooldown singkat.'], ['Tombol DASH', 'Kebal sesaat — tembus serangan merah.'], ['Tombol NGAMUK', 'Ultimate saat gauge emas penuh.'], ['Kartu Satria', 'Tap kartu di kiri atas untuk ganti satria.']].map(([t, d]) => `<div><b>${t}</b><span>${d}</span></div>`).join('')}</div><p class="howto-touch-note"><b>Tips:</b> semua tombol bisa ditekan bersamaan — geser joystick sambil menahan GEBRAK!</p>`;
  card.insertBefore(box, card.querySelector('.modal-actions'));
});
await tp.waitForTimeout(150);
const hwTouch = await tp.evaluate(() => {
  const card = document.querySelector('#screen-howto .modal-card');
  const r = card.getBoundingClientRect();
  const before = card.scrollHeight;
  const box = card.querySelector('.howto-touch').getBoundingClientRect();
  return { cardH: Math.round(r.height), vh: innerHeight, scrollable: card.scrollHeight - card.clientHeight, boxW: Math.round(box.width), cardScrollW: card.scrollWidth - card.clientWidth, before };
});
if (hwTouch.cardH > hwTouch.vh || hwTouch.cardScrollW > 1) fail(`howto-touch 390x844 overflow: ${JSON.stringify(hwTouch)}`); else ok('howto-touch block fits inside scrollable howto card');
await tp.evaluate(() => { const c = document.querySelector('#screen-howto .modal-card'); c.scrollTop = c.scrollHeight; });
await tp.waitForTimeout(150);
await tp.screenshot({ path: path.join(OUT, 'mobile_css_howto_touch_390x844.png') });
await tp.setViewportSize({ width: 844, height: 390 });
await tp.waitForTimeout(250);
await tp.screenshot({ path: path.join(OUT, 'mobile_css_howto_touch_844x390.png') });
await tp.evaluate(() => { const b = document.querySelector('#screen-howto .howto-touch'); if (b) b.remove(); });

await tp.setViewportSize({ width: 390, height: 844 });
await showScreen(tp, 'screen-credits');
await checkOverflow(tp, 'credits 390x844');
await tp.screenshot({ path: path.join(OUT, 'mobile_css_credits_390x844.png') });
await showScreen(tp, 'screen-pause');
await checkOverflow(tp, 'pause 390x844');
await reachable(tp, 'pause 390x844', ['#btn-resume', '#btn-pause-restart', '#btn-pause-howto', '#btn-pause-settings', '#btn-pause-quit'], { allowScroll: true });
await tp.evaluate(() => { const c = document.querySelector('#screen-pause .modal-card'); c.scrollTop = 0; });
await tp.waitForTimeout(150);
await tp.screenshot({ path: path.join(OUT, 'mobile_css_pause_390x844.png') });
await tp.setViewportSize({ width: 844, height: 390 });
await showScreen(tp, 'screen-pause');
await checkOverflow(tp, 'pause 844x390');
await tp.screenshot({ path: path.join(OUT, 'mobile_css_pause_844x390.png') });
await reachable(tp, 'pause 844x390', ['#btn-resume', '#btn-pause-restart', '#btn-pause-howto', '#btn-pause-settings', '#btn-pause-quit'], { allowScroll: true });

/* ============ 9. ROTATE OVERLAY ============ */
console.log('\n== rotate overlay ==');
await tp.setViewportSize({ width: 390, height: 844 });
await tp.evaluate(() => { document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active')); document.getElementById('rotate-overlay').classList.add('show'); });
await tp.waitForTimeout(450);
const rotInfo = await tp.evaluate(() => {
  const o = document.getElementById('rotate-overlay'); const cs = getComputedStyle(o); const r = o.querySelector('.rotate-card').getBoundingClientRect();
  const b = document.getElementById('btn-rotate-dismiss').getBoundingClientRect();
  return { display: cs.display, z: cs.zIndex, card: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], btn: [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)], vh: innerHeight, icon: getComputedStyle(o.querySelector('.rotate-phone')).animationName };
});
console.log('   rotate', JSON.stringify(rotInfo));
if (rotInfo.display !== 'flex' || rotInfo.btn[3] > rotInfo.vh + 1) fail(`rotate overlay layout problem: ${JSON.stringify(rotInfo)}`); else ok('rotate overlay .show visible & card fits');
await tp.screenshot({ path: path.join(OUT, 'mobile_css_rotate_390x844.png') });
// default hidden check
await tp.evaluate(() => document.getElementById('rotate-overlay').classList.remove('show'));
const rotHidden = await tp.evaluate(() => getComputedStyle(document.getElementById('rotate-overlay')).display);
if (rotHidden !== 'none') fail('rotate overlay not hidden by default'); else ok('rotate overlay hidden by default');

/* ============ 10. GAMEPLAY HUD — LANDSCAPE TOUCH ============ */
console.log('\n== HUD landscape (touch) ==');
for (const [w, h] of [[844, 390], [812, 375], [740, 360], [667, 375], [568, 320], [932, 430]]) {
  await tp.setViewportSize({ width: w, height: h });
  await showGame(tp, { boss: true });
  const p = await probeHud(tp, `HUD ${w}x${h} boss`);
  if (p.vis.hint || p.vis.skills || p.vis.minimap) fail(`HUD ${w}x${h}: desktop-only HUD visible ${JSON.stringify(p.vis)}`);
  if ([844, 740, 667, 568, 932].includes(w)) await tp.screenshot({ path: path.join(OUT, `mobile_css_hud_${w}x${h}.png`) });
  if (w === 844 || w === 667) {
    await showGame(tp, { boss: false });
    await probeHud(tp, `HUD ${w}x${h} objective-only`);
    if (w === 844) await tp.screenshot({ path: path.join(OUT, `mobile_css_hud_${w}x${h}_noboss.png`) });
  }
}

/* ============ 11. GAMEPLAY HUD — PORTRAIT TOUCH ============ */
console.log('\n== HUD portrait (touch) ==');
for (const [w, h] of [[390, 844], [360, 640], [412, 915]]) {
  await tp.setViewportSize({ width: w, height: h });
  await showGame(tp, { boss: true });
  const p = await probeHud(tp, `HUD ${w}x${h} boss`);
  if (p.vis.hint || p.vis.skills || p.vis.minimap) fail(`HUD ${w}x${h}: desktop-only HUD visible ${JSON.stringify(p.vis)}`);
  await tp.screenshot({ path: path.join(OUT, `mobile_css_hud_${w}x${h}.png`) });
  if (w === 390) {
    await showGame(tp, { boss: false });
    await probeHud(tp, `HUD ${w}x${h} objective-only`);
  }
}
// floating joystick behaviour with real touch.js: press inside zone → base & knob recenter on pointer
await tp.setViewportSize({ width: 844, height: 390 });
await showGame(tp, { boss: true });
const stickMove = await tp.evaluate(() => {
  const stick = document.querySelector('.touch-stick');
  const base = document.querySelector('.touch-stick-base');
  const knob = document.querySelector('.touch-stick-knob');
  const zr = stick.getBoundingClientRect();
  const px = zr.left + zr.width * 0.45, py = zr.top + zr.height * 0.55;
  stick.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 77, pointerType: 'touch', isPrimary: true, clientX: px, clientY: py, button: 0 }));
  const br = base.getBoundingClientRect();
  const kr = knob.getBoundingClientRect();
  const out = {
    baseCenter: [Math.round((br.left + br.right) / 2 - px), Math.round((br.top + br.bottom) / 2 - py)],
    knobCenter: [Math.round((kr.left + kr.right) / 2 - px), Math.round((kr.top + kr.bottom) / 2 - py)],
    baseSize: Math.round(br.width),
  };
  window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, pointerId: 77, pointerType: 'touch', isPrimary: true, clientX: px + 30, clientY: py - 10 }));
  const br2 = base.getBoundingClientRect();
  const kr2 = knob.getBoundingClientRect();
  out.knobDelta = [Math.round((kr2.left + kr2.right) / 2 - (br2.left + br2.right) / 2), Math.round((kr2.top + kr2.bottom) / 2 - (br2.top + br2.bottom) / 2)];
  out.activeClass = stick.classList.contains('active');
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 77, pointerType: 'touch', isPrimary: true, clientX: px + 30, clientY: py - 10 }));
  return out;
});
console.log('   floating stick', JSON.stringify(stickMove));
if (Math.abs(stickMove.baseCenter[0]) > 2 || Math.abs(stickMove.baseCenter[1]) > 2 || Math.abs(stickMove.knobCenter[0]) > 2 || Math.abs(stickMove.knobCenter[1]) > 2) fail(`floating stick not centered on pointer: ${JSON.stringify(stickMove)}`); else ok('floating stick: base & knob recenter on pointer');
if (Math.abs(stickMove.knobDelta[0] - 30) > 3 || Math.abs(stickMove.knobDelta[1] + 10) > 3) fail(`stick knob drag delta wrong: ${JSON.stringify(stickMove.knobDelta)}`); else ok('stick knob follows drag delta');
await tp.evaluate(() => { if (window.__tc) window.__tc._resetInputs(true); });
// button pressed state via real pointer event
const btnProbe = await tp.evaluate(() => {
  const b = document.querySelector('.touch-attack');
  b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 88, pointerType: 'touch', isPrimary: true, button: 0 }));
  const pressed = b.classList.contains('pressed');
  const tf = getComputedStyle(b).transform;
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 88, pointerType: 'touch', isPrimary: true }));
  return { pressed, released: !b.classList.contains('pressed'), tf };
});
if (!btnProbe.pressed || !btnProbe.released) fail(`touch button pressed class lifecycle broken: ${JSON.stringify(btnProbe)}`); else ok('touch button .pressed toggles on pointerdown/up');

/* ============ 12. CUT-INS + STAGE BANNER ============ */
console.log('\n== cut-ins / banner ==');
for (const [w, h] of [[844, 390], [667, 375]]) {
  await tp.setViewportSize({ width: w, height: h });
  await showGame(tp, { boss: true });
  await tp.evaluate(() => {
    document.getElementById('ult-cutin').classList.add('show');
    document.getElementById('ult-name').textContent = 'LODAYA NGAMUK!';
    document.getElementById('ult-quote').textContent = '"Cakar Macan Putih sudah ditunggu rakyat!"';
  });
  await tp.waitForTimeout(150);
  const cut = await tp.evaluate(() => {
    const q = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; };
    return { name: q('#ult-cutin .cutin-name'), quote: q('#ult-cutin .cutin-quote'), slash: q('#ult-cutin .cutin-slash'), vw: innerWidth, vh: innerHeight };
  });
  if (cut.name[0] < 0 || cut.name[2] > w + 1 || cut.quote[2] > w + 1 || cut.name[3] > h || cut.quote[3] > h) fail(`ult cutin ${w}x${h} overflows: ${JSON.stringify(cut)}`); else ok(`ult cutin ${w}x${h} fits viewport`);
  await tp.screenshot({ path: path.join(OUT, `mobile_css_cutin_${w}x${h}.png`) });
  await tp.evaluate(() => {
    document.getElementById('ult-cutin').classList.remove('show');
    document.getElementById('boss-cutin').classList.add('show');
    document.getElementById('boss-cutin-name').textContent = 'SANG KORUPTOR';
    document.getElementById('boss-cutin-title').textContent = 'Penguasa Istana yang Tamak';
  });
  await tp.waitForTimeout(150);
  await tp.screenshot({ path: path.join(OUT, `mobile_css_bosscutin_${w}x${h}.png`) });
  await tp.evaluate(() => {
    document.getElementById('boss-cutin').classList.remove('show');
    document.getElementById('stage-banner').classList.add('show');
    document.getElementById('sb-kicker').textContent = 'MISI 01';
    document.getElementById('sb-name').textContent = 'PASAR REBUTAN';
    document.getElementById('sb-sub').textContent = 'GEBRAK SEMUA!';
  });
  await tp.waitForTimeout(150);
  await tp.screenshot({ path: path.join(OUT, `mobile_css_banner_${w}x${h}.png`) });
  await tp.evaluate(() => document.getElementById('stage-banner').classList.remove('show'));
}

await touch.ctx.close();

/* ============ 13. DESKTOP REGRESSION ============ */
console.log('\n== desktop ==');
const desk = await newPage(browser, { width: 1280, height: 720 }, { touch: false });
const dp = desk.page;
await dp.evaluate(() => document.getElementById('boot-splash').classList.add('done'));
await injectMocks(dp);
for (const [w, h] of [[1280, 720], [1024, 600], [1440, 900]]) {
  await dp.setViewportSize({ width: w, height: h });
  await showScreen(dp, 'screen-title');
  await checkOverflow(dp, `desktop title ${w}x${h}`);
  if (w !== 1440) await dp.screenshot({ path: path.join(OUT, `mobile_css_desktop_title_${w}x${h}.png`) });
  await showGame(dp, { boss: true });
  await dp.evaluate(() => { document.getElementById('control-hint').classList.remove('fade'); });
  // desktop: report layout facts without the strict touch-HUD collision assertions
  const dres = await dp.evaluate(() => {
    const rc = (s) => { const el = document.querySelector(s); if (!el) return null; const cs = getComputedStyle(el); if (cs.display === 'none') return null; const r = el.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; };
    return { hero: rc('.hud-hero'), boss: rc('#boss-bar'), hint: rc('#control-hint'), skills: rc('.skill-bar'), minimap: rc('.minimap-wrap') };
  });
  console.log('   desktop HUD', w + 'x' + h, JSON.stringify(dres));
  if (!dres.skills) fail(`desktop HUD ${w}x${h} skillbar hidden`);
  if (w >= 1180 && !dres.hint) fail(`desktop HUD ${w}x${h} control hint hidden at wide desktop`);
  if (dres.hero && dres.boss && dres.hero[2] > dres.boss[0] + 1) console.log(`   note: desktop hero/boss overlap ${dres.hero[2] - dres.boss[0]}px at ${w}x${h}`);
  await dp.screenshot({ path: path.join(OUT, `mobile_css_desktop_hud_${w}x${h}.png`) });
}
// touch controls must never show without body.touch-mode
const hiddenOnDesktop = await dp.evaluate(() => {
  const tc = document.getElementById('touch-controls');
  tc.classList.add('active');
  const d = getComputedStyle(tc).display;
  tc.classList.remove('active');
  return d;
});
if (hiddenOnDesktop !== 'none') fail('touch-controls visible on desktop without body.touch-mode'); else ok('touch-controls hidden on desktop (body:not(.touch-mode))');
await desk.ctx.close();

await browser.close();

console.log('\n================ SUMMARY ================');
const fails = results.filter((r) => r[0] === 'FAIL');
console.log(`checks: ${results.length - fails.length} ok, ${fails.length} failed; console errors: ${errors.length}`);
for (const f of fails) console.log('FAIL:', f[1]);
for (const e of errors) console.log('ERR:', e);
if (fails.length || errors.length) process.exitCode = 1;
