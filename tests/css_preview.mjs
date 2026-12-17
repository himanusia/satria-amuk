// CSS visual verification for SATRIA AMUK — mock content + screenshots.
// Usage: node tests/css_preview.mjs   (expects vite on :5195)
import { launch } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';

const URL = process.env.PREVIEW_URL || 'http://localhost:5195/';
const OUT = path.resolve('tests/out');
fs.mkdirSync(OUT, { recursive: true });

const svg = (s) => 'data:image/svg+xml;utf8,' + encodeURIComponent(s.replace(/\s+/g, ' ').trim());

function fullArt(c, c2, kind) {
  const body = kind === 'lodaya'
    ? `<path d="M130 96 L86 118 L44 168 L58 196 L96 164 L100 238 L84 338 L52 398 L96 398 L128 320 L160 398 L204 398 L174 336 L162 236 L170 160 L206 196 L220 166 L178 116 Z" fill="url(#g)" stroke="#120c0a" stroke-width="7" stroke-linejoin="round"/>
       <circle cx="130" cy="62" r="34" fill="${c2}" stroke="#120c0a" stroke-width="7"/>
       <path d="M98 44 L78 20 L112 34 Z M162 44 L182 20 L148 34 Z" fill="${c2}" stroke="#120c0a" stroke-width="6" stroke-linejoin="round"/>
       <path d="M114 60 L126 66 M146 60 L134 66" stroke="#120c0a" stroke-width="6" stroke-linecap="round"/>
       <path d="M110 168 L150 220 M152 160 L118 214" stroke="#120c0a" stroke-width="12" stroke-linecap="round" opacity=".55"/>`
    : kind === 'kenari'
    ? `<path d="M130 96 L92 122 L52 150 L48 178 L98 160 L104 230 L112 300 L86 398 L120 398 L134 320 L160 398 L196 398 L160 300 L166 228 L172 158 L212 148 L226 112 L178 118 Z" fill="url(#g)" stroke="#120c0a" stroke-width="7" stroke-linejoin="round"/>
       <circle cx="132" cy="60" r="32" fill="${c2}" stroke="#120c0a" stroke-width="7"/>
       <path d="M100 42 Q132 12 164 42 Q150 26 132 30 Q114 26 100 42 Z" fill="#120c0a"/>
       <path d="M116 60 L127 66 M148 60 L137 66" stroke="#120c0a" stroke-width="6" stroke-linecap="round"/>
       <path d="M232 40 L240 40 L238 300 L232 300 Z" fill="#120c0a"/><path d="M236 60 L196 92 M236 60 L268 100 M236 60 L206 34" stroke="#f5ead8" stroke-width="5" stroke-linecap="round"/>`
    : `<path d="M130 98 L84 122 L40 168 L54 194 L98 162 L96 236 L70 336 L40 392 L84 396 L126 316 L170 396 L212 388 L178 330 L164 234 L172 160 L210 170 L228 138 L180 114 Z" fill="url(#g)" stroke="#120c0a" stroke-width="7" stroke-linejoin="round"/>
       <circle cx="130" cy="62" r="33" fill="${c2}" stroke="#120c0a" stroke-width="7"/>
       <path d="M96 50 Q130 26 164 50 L166 38 Q130 16 94 38 Z" fill="${c}" stroke="#120c0a" stroke-width="6"/>
       <path d="M114 62 L126 68 M146 62 L134 68" stroke="#120c0a" stroke-width="6" stroke-linecap="round"/>
       <path d="M104 170 Q130 190 156 170" stroke="#120c0a" stroke-width="22" fill="none" stroke-linecap="round" opacity=".45"/>`;
  return svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 420">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3d6"/><stop offset=".3" stop-color="${c}"/><stop offset="1" stop-color="#1b110e"/></linearGradient>
    </defs>
    ${body}
  </svg>`);
}
function portrait(c, letter) {
  return svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
    <defs><radialGradient id="p" cx=".38" cy=".28" r=".9"><stop offset="0" stop-color="#fff3d6"/><stop offset=".45" stop-color="${c}"/><stop offset="1" stop-color="#3a1a12"/></radialGradient></defs>
    <rect width="120" height="120" fill="url(#p)"/>
    <circle cx="60" cy="46" r="23" fill="#f5ead8" stroke="#120c0a" stroke-width="5"/>
    <path d="M20 122 Q24 82 60 80 Q96 82 100 122 Z" fill="#1b110e" stroke="#120c0a" stroke-width="5"/>
    <path d="M46 46 L52 50 M74 46 L68 50" stroke="#120c0a" stroke-width="4" stroke-linecap="round"/>
    <text x="98" y="28" font-family="Anton, sans-serif" font-size="24" fill="#120c0a" text-anchor="middle">${letter}</text>
  </svg>`);
}

const HEROES = [
  {
    id: 'lodaya', color: '#e23b2e', type: 'POWER', role: 'TIPE KEKUATAN', name: 'LODAYA', alias: 'Macan Putih Pasundan',
    quote: '"Korupsi sedikit? Cakar saya tidak pernah sedikit."',
    stats: [['ATK', 94], ['DEF', 76], ['SPD', 80]],
    moves: [['Combo', 'Cakar Rangkas'], ['Berat', 'Terjang Macan'], ['Dash', 'Lodaya Kilat'], ['Ngamuk', 'Amuk Pasundan']],
  },
  {
    id: 'kenari', color: '#f0b429', type: 'SPEED', role: 'TIPE KECEPATAN', name: 'KENARI', alias: 'Dewi Panah Surya',
    quote: '"Satu panah, seribu tikus berdasi kena."',
    stats: [['ATK', 86], ['DEF', 60], ['SPD', 97]],
    moves: [['Combo', 'Bulu Panah'], ['Berat', 'Surya Kencana'], ['Dash', 'Kepak Kenari'], ['Ngamuk', 'Hujan Panah Surya']],
  },
  {
    id: 'baruna', color: '#27b6d9', type: 'TECHNIQUE', role: 'TIPE TEKNIK', name: 'BARUNA', alias: 'Penguasa Samudra',
    quote: '"Tenang seperti laut, menghantam seperti badai."',
    stats: [['ATK', 80], ['DEF', 90], ['SPD', 72]],
    moves: [['Combo', 'Cambuk Ombak'], ['Berat', 'Palu Samudra'], ['Dash', 'Arus Cepat'], ['Ngamuk', 'Tsunami Nusantara']],
  },
];

const ART = {};
for (const h of HEROES) {
  ART[h.id] = { full: fullArt(h.color, h.color, h.id), portrait: portrait(h.color, h.name[0]) };
}

const STORY = [
  { panel: 0, kicker: 'NUSANTARA, 2099', title: 'Negeri Kaya, Rakyat Tercekik', stamp: 'NUSANTARA 2099', num: '01',
    text: 'Tanahnya subur, lautnya luas, rakyatnya pekerja keras. Tapi uang negara menguap ke kantong para tikus berdasi. Harga sembako meroket, rakyat menjerit, sementara istana berpesta.',
    quote: '"Kekayaan Nusantara habis dilahap korupsi."' },
  { panel: 1, kicker: 'SANG PENGUASA', title: 'Sang Koruptor Menguasai Istana', stamp: 'SERANG!', num: '02',
    text: 'Sang Koruptor dan sindikatnya mengendalikan hukum, media, dan preman pasar. Siapa pun yang melawan dibungkam.',
    quote: '"Hukum bisa diatur, asal amplopnya tebal."' },
  { panel: 2, kicker: 'SINDIKAT TIKUS BERDASI', title: 'Duit Rakyat Jadi Jamuan Mereka', stamp: 'KORUPSI!', num: '03',
    text: 'Proyek fiktif, mark-up anggaran, dan suap berjamaah. Setiap rupiah yang dicuri adalah sekolah, puskesmas, dan masa depan yang hilang.',
    quote: '"Makan uang rakyat, sisakan remah-remah."' },
  { panel: 3, kicker: 'RAKYAT BANGKIT', title: 'Gorengan di Tangan, Keberanian di Dada', stamp: 'GEBRAK!', num: '04',
    text: 'Dari warung ke warung, dari gang ke alun-alun, rakyat bersuara. Mereka butuh pahlawan yang berani turun tangan.',
    quote: '"Cukup sudah! Saatnya gebrak!"' },
  { panel: 4, kicker: 'TIGA SATRIA DATANG', title: 'Lodaya. Kenari. Baruna.', stamp: 'AMUK!', num: '05',
    text: 'Tiga satria pewaris kekuatan Nusantara bangkit. Macan Putih Pasundan, Dewi Panah Surya, dan Penguasa Samudra bersumpah: tidak ada toleransi bagi koruptor.',
    quote: '"Satu gebrakan. Nol toleransi."' },
];

const B = {
  heroHTML: (h) => `
    <article class="hero-card" data-hero="${h.id}" style="--hero-color:${h.color}">
      <div class="hc-top"><span class="hc-type">${h.type}</span><span class="hc-role">${h.role}</span></div>
      <div class="hc-art"><div class="hc-glow"></div><img class="hc-full" src="${ART[h.id].full}" alt=""></div>
      <div class="hc-info">
        <div class="hc-name-row"><h3>${h.name}</h3><img class="hc-portrait" src="${ART[h.id].portrait}" alt=""></div>
        <div class="hc-alias">${h.alias}</div>
        <p class="hc-quote">${h.quote}</p>
        <div class="hc-stats">${h.stats.map(([k, v]) => `<div class="hc-stat"><span>${k}</span><div class="stat-track"><div class="stat-fill" style="width:${v}%"></div></div></div>`).join('')}</div>
        <ul class="hc-moves">${h.moves.map(([k, v]) => `<li><b>${k}</b><span>${v}</span></li>`).join('')}</ul>
      </div>
      <div class="hc-select-tag">✓ DIPILIH</div>
    </article>`,
};

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
await page.route('**/@vite/client', (route) => route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* hmr disabled for deterministic screenshots */' }));
await page.route('**/src/main.js', (route) => route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* mocked for css preview */' }));
await page.goto(URL, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);

const fontInfo = await page.evaluate(() => ({
  anton: document.fonts.check('20px Anton'),
  bangers: document.fonts.check('20px Bangers'),
  bebas: document.fonts.check('20px "Bebas Neue"'),
  jakarta: document.fonts.check('20px "Plus Jakarta Sans"'),
  status: document.fonts.status,
}));
console.log('FONTS', JSON.stringify(fontInfo));

// ---------- inject mock content ----------
await page.evaluate(({ heroes, story, art }) => {
  const $ = (s) => document.querySelector(s);

  // story panel helper
  window.__setStory = (i) => {
    const p = story[i];
    $('#story-art').setAttribute('data-panel', p.panel);
    $('#story-stamp').textContent = p.stamp;
    $('#story-num').textContent = p.num;
    $('#story-kicker').textContent = p.kicker;
    $('#story-title').textContent = p.title;
    $('#story-text').textContent = p.text;
    $('#story-quote').textContent = p.quote;
    $('#story-dots').innerHTML = story.map((_, k) => `<button class="dot${k === i ? ' active' : ''}" aria-label="Panel ${k + 1}"></button>`).join('');
  };
  window.__setStory(0);

  // brief
  $('#brief-no').textContent = 'MISI 01';
  $('#brief-location').textContent = 'Pasar Rebutan, Jakarta';
  $('#brief-time').textContent = 'Senja';
  $('#brief-name').textContent = 'PASAR REBUTAN';
  $('#brief-text').textContent = 'Preman bayaran Sang Koruptor menguasai pasar dan memalak pedagang. Gebrak semua tikus berdasi, hancurkan barang bukti, dan tumbangkan juragan golok yang menjaga kawasan.';
  $('#brief-objective').textContent = 'Kalahkan 120 tikus berdasi dan tumbangkan Preman Pasar tanpa membiarkan satu pun satria tumbang.';
  $('#brief-tips').innerHTML = [
    'Hajar Oknum Perisai pakai jurus berat atau serang dari belakang.',
    'Hancurkan peti dan drum untuk bonus Duit Rakyat serta Es Teh.',
    'Ganti satria saat combo tinggi untuk ledakan kejut area.',
  ].map((t) => `<li>${t}</li>`).join('');

  // upgrade
  const upgrades = [
    { c: '#f6b93b', rarity: 'BERKAH NUSANTARA', icon: '⚔', title: 'Otak Baja', desc: '+25% damage semua jurus berat dan combo finisher.', flavor: '"Pikiran setajam keris, hati sekuat baja."' },
    { c: '#e23b2e', rarity: 'BERKAH LELUHUR', icon: '🔥', title: 'Darah Pewaris', desc: 'HP maksimal +150 dan regenerasi saat combo di atas 30.', flavor: '"Api perjuangan tak pernah padam."' },
    { c: '#17b8b0', rarity: 'BERKAH SAMUDRA', icon: '🛡', title: 'Kulit Karang', desc: 'Kurangi damage masuk 15% dan kebal saat dash.', flavor: '"Tenang di permukaan, kokoh di dasar."' },
  ];
  $('#upgrade-cards').innerHTML = upgrades.map((u) => `
    <button class="upgrade-card" style="--upgrade-c:${u.c}">
      <div class="uc-rarity">${u.rarity}</div>
      <div class="uc-icon">${u.icon}</div>
      <h3>${u.title}</h3>
      <p class="uc-desc">${u.desc}</p>
      <p class="uc-flavor">${u.flavor}</p>
      <span class="uc-pick">PILIH BERKAH ▶</span>
    </button>`).join('');

  // credits
  $('#credits-lines').innerHTML = [
    ['Ide & Desain Game', 'Jagat Satria'],
    ['Pemrograman', 'Tim Operasi Gebrak'],
    ['Karakter & Animasi', 'Studio Wayang Komik'],
    ['Musik & Efek Suara', 'Gamelan Distorsi'],
    ['Suara Satria', 'Rakyat Nusantara'],
  ].map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
  $('#credits-disclaimer').textContent = 'Karya orisinal untuk hiburan rakyat. Semua tokoh, satria, dan tikus berdasi dalam game ini adalah fiksi belaka.';

  // pause stats
  $('#pause-stats').innerHTML = [
    ['WAKTU', '02:37'], ['SKOR', '48.120'], ['TUMBANG', '34'],
  ].map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');

  // HUD team cards
  const team = [
    { id: 'lodaya', color: '#e23b2e', name: 'LODAYA', cls: 'active', state: 'AKTIF', hp: 68 },
    { id: 'kenari', color: '#f0b429', name: 'KENARI', cls: 'ready', state: 'SIAP', hp: 100 },
    { id: 'baruna', color: '#27b6d9', name: 'BARUNA', cls: 'down', state: 'TUMBANG', hp: 0 },
  ];
  $('#team-cards').innerHTML = team.map((t) => `
    <div class="team-card ${t.cls}" data-hero="${t.id}" style="--hero-color:${t.color}">
      <span class="tc-key">${t.id === 'lodaya' ? 1 : t.id === 'kenari' ? 2 : 3}</span>
      <img class="tc-portrait" src="${art[t.id].portrait}" alt="">
      <div class="tc-info"><b>${t.name}</b><div class="tc-hp"><div class="tc-hp-fill" style="width:${t.hp}%"></div></div></div>
      <span class="tc-state">${t.state}</span>
    </div>`).join('');

  // HUD base data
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
  $('#combo-box').classList.add('hot');
  $('#combo-num').textContent = '47';
  $('#combo-rank').textContent = 'A';
  $('#combo-decay-fill').style.width = '62%';
  $('#combo-callout').textContent = 'GENGS!!';
  $('#combo-callout').classList.add('show');
  $('#cd-heavy').style.height = '60%';
  document.querySelector('.skill[data-skill="heavy"]').classList.add('cooling');
  $('#cd-ult').style.height = '0%';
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
}, { heroes: HEROES, story: STORY, heroHTML: null, art: ART });

// Build hero cards with images (needs closures from Node, do it in a second evaluate)
await page.evaluate(({ heroes, art }) => {
  const cards = heroes.map((h) => `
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
  document.querySelector('#hero-cards').innerHTML = cards;
  document.querySelector('.hero-card[data-hero="lodaya"]').classList.add('selected');
}, { heroes: HEROES, art: ART });

// draw a rough hero-backdrop on #menu-canvas so title legibility is tested against artwork
await page.evaluate(({ art }) => {
  const c = document.getElementById('menu-canvas');
  const r = c.getBoundingClientRect();
  c.width = r.width * 2; c.height = r.height * 2;
  const x = c.getContext('2d');
  x.scale(2, 2);
  const w = r.width, h = r.height;
  const g = x.createRadialGradient(w * 0.74, h * 0.48, 20, w * 0.74, h * 0.48, w * 0.46);
  g.addColorStop(0, 'rgba(255,207,92,.42)'); g.addColorStop(0.45, 'rgba(226,59,46,.28)'); g.addColorStop(1, 'rgba(13,9,8,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  // silhouettes
  const imgs = ['baruna', 'kenari', 'lodaya'].map((id) => { const im = new Image(); im.src = art[id].full; return im; });
  const heights = [520, 470, 660];
  const xs = [w * 0.88, w * 0.72, w * 0.80];
  const ys = [h * 0.99, h * 0.99, h * 0.99];
  imgs.forEach((im, i) => {
    const hh = heights[i], ww = hh * (260 / 420);
    x.globalAlpha = i === 2 ? 0.97 : 0.8;
    x.drawImage(im, xs[i] - ww / 2, ys[i] - hh, ww, hh);
  });
  x.globalAlpha = 1;
  // floor glow
  const fg = x.createLinearGradient(0, h - 90, 0, h);
  fg.addColorStop(0, 'rgba(13,9,8,0)'); fg.addColorStop(1, 'rgba(13,9,8,.95)');
  x.fillStyle = fg; x.fillRect(w * 0.5, h - 90, w * 0.5, 90);
}, { art: ART });

const shot = async (name, opts = {}) => {
  await page.screenshot({ path: path.join(OUT, name), ...opts });
  console.log('saved', name);
};
const showScreen = async (id) => {
  await page.evaluate((id) => {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    document.getElementById('game-layer').classList.add('hidden');
    const s = document.getElementById(id);
    s.classList.add('active');
    s.scrollTop = 0;
  }, id);
  await page.waitForTimeout(750);
};
const hideAll = async () => {
  await page.evaluate(() => {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    document.getElementById('game-layer').classList.remove('hidden');
    document.getElementById('hud').classList.remove('hidden');
  });
  await page.waitForTimeout(350);
};
const pauseAnim = () => page.addStyleTag({ content: '*,*::before,*::after{animation-play-state:paused!important}' });
let pauseTag = null;
const unpause = async () => { if (pauseTag) { await pauseTag.evaluate((el) => el.remove()); pauseTag = null; } };
const metrics = async (label) => {
  const m = await page.evaluate(() => {
    const active = document.querySelector('.screen.active');
    const app = document.getElementById('app');
    const out = { docOverflowX: document.documentElement.scrollWidth - window.innerWidth, appOverflowX: app.scrollWidth - app.clientWidth };
    if (active) {
      out.screen = active.id;
      out.scrollH = active.scrollHeight; out.clientH = active.clientHeight;
      out.scrollW = active.scrollWidth; out.clientW = active.clientWidth;
      out.overY = active.scrollHeight - active.clientHeight;
    }
    return out;
  });
  console.log('METRICS', label, JSON.stringify(m));
  return m;
};

// ---------- TITLE 1440x900 ----------
await page.waitForTimeout(1200);
await metrics('title 1440x900');
await shot('css_title_1440.png');

// ---------- STORY ----------
await showScreen('screen-story');
await metrics('story 1440x900');
await shot('css_story_0.png');
await page.evaluate(() => window.__setStory(4));
await page.waitForTimeout(700);
await shot('css_story_4.png');
await page.evaluate(() => window.__setStory(2));
await page.waitForTimeout(700);
await shot('css_story_2.png');
await page.evaluate(() => window.__setStory(0));

// ---------- SELECT ----------
await showScreen('screen-select');
await metrics('select 1440x900');
await shot('css_select_1440.png');
await page.hover('.hero-card[data-hero="kenari"]');
await page.waitForTimeout(420);
await shot('css_select_hover.png');
await page.mouse.move(4, 4);

// ---------- BRIEF ----------
await showScreen('screen-brief');
await metrics('brief 1440x900');
await shot('css_brief_1440.png');

// ---------- UPGRADE ----------
await showScreen('screen-upgrade');
await metrics('upgrade 1440x900');
await shot('css_upgrade_1440.png');
await page.hover('.upgrade-card:nth-child(1)');
await page.waitForTimeout(420);
await shot('css_upgrade_hover.png');
await page.mouse.move(4, 4);
await page.evaluate(() => document.querySelector('.upgrade-card:nth-child(2)').classList.add('chosen'));
await page.waitForTimeout(420);
await shot('css_upgrade_chosen.png');
await page.evaluate(() => document.querySelector('.upgrade-card:nth-child(2)').classList.remove('chosen'));

// ---------- END victory ----------
await page.evaluate(() => {
  const s = document.getElementById('screen-end');
  s.classList.remove('defeat');
  document.getElementById('end-kicker').textContent = 'HASIL OPERASI · MISI 05';
  document.getElementById('end-title').textContent = 'KORUPTOR TUMBANG!';
  document.getElementById('end-subtitle').textContent = 'Sang Koruptor digelandang ke pengadilan rakyat. Duit rakyat kembali ke rakyat. Nusantara bersorak!';
  document.getElementById('end-rank-letter').textContent = 'S';
  document.getElementById('end-rank-label').textContent = 'SATRIA SEJATI';
  document.getElementById('end-rank-quote').textContent = '"Gebrakanmu bikin tikus berdasi kabur ke luar negeri."';
  document.getElementById('end-stats').innerHTML = [
    ['WAKTU', '04:12'], ['SKOR GEBRAKAN', '128.450'], ['TUMBANG', '128'],
    ['COMBO MAKS', '99 HIT'], ['DUIT RAKYAT', '1.250.000'], ['DAMAGE DITERIMA', '240'],
  ].map(([a, b]) => `<div class="stat-tile"><span>${a}</span><b>${b}</b></div>`).join('');
  document.getElementById('end-epilogue').innerHTML = '<p>Dari pasar rebutan sampai menara istana, gaung gebrakanmu terdengar ke seluruh penjuru negeri. Para tikus berdasi gemetar tiap mendengar nama Satria Amuk.</p><p>Namun di balik jeruji, Sang Koruptor hanya tersenyum. "Kalian hanya menangkap satu tikus..."</p>';
  document.querySelector('#btn-end-next .btn-label').textContent = 'LANJUTKAN';
});
await showScreen('screen-end');
await metrics('end-victory 1440x900');
await shot('css_end_victory.png');

// ---------- END defeat ----------
await page.evaluate(() => {
  // mirrors main.js showDefeat(): .defeat on #screen-end, #end-rank display:none, 6 stat tiles
  const s = document.getElementById('screen-end');
  s.classList.add('defeat');
  document.getElementById('end-rank').style.display = 'none';
  document.getElementById('end-kicker').textContent = 'OPERASI GAGAL';
  document.getElementById('end-title').textContent = 'TUMBANG DULU, BRO!';
  document.getElementById('end-subtitle').textContent = 'Belum rezeki. Tikus-tikus itu masih berkeliaran di sana — isi ulang es teh, tarik napas, lalu gebrak lagi.';
  document.getElementById('end-stats').innerHTML = [
    ['WAKTU', '01:48'], ['SKOR GEBRAKAN', '12.300'], ['TUMBANG', '3'],
    ['COMBO MAKS', '31 HIT'], ['DUIT RAKYAT', 'Rp 145.000'], ['DAMAGE DITERIMA', '840'],
  ].map(([a, b]) => `<div class="stat-tile"><span>${a}</span><b>${b}</b></div>`).join('');
  document.getElementById('end-epilogue').innerHTML = '<p><b>Tips sebelum coba lagi:</b> Hancurkan peti dan drum untuk bonus Duit Rakyat. Ganti satria saat combo tinggi untuk ledakan kejut area.</p>';
  document.querySelector('#btn-end-next .btn-label').textContent = 'COBA LAGI';
});
await showScreen('screen-end');
await metrics('end-defeat 1440x900');
await shot('css_end_defeat.png');
await page.evaluate(() => {
  document.getElementById('screen-end').classList.remove('defeat');
  document.getElementById('end-rank').style.display = '';
  document.getElementById('end-epilogue').innerHTML = '';
});
await showScreen('screen-end');
await shot('css_end_victory_compact.png');

// ---------- HOWTO ----------
await showScreen('screen-howto');
await metrics('howto 1440x900');
await shot('css_howto.png');

// ---------- CREDITS ----------
await showScreen('screen-credits');
await metrics('credits 1440x900');
await shot('css_credits.png');

// ---------- PAUSE ----------
await page.evaluate(() => { document.getElementById('screen-end').classList.remove('active'); document.getElementById('game-layer').classList.remove('hidden'); });
await showScreen('screen-pause');
await metrics('pause 1440x900');
await shot('css_pause.png');

// ---------- HUD mock A (objective + combo hot + toast) ----------
await hideAll();
await page.evaluate(() => {
  document.getElementById('boss-bar').classList.add('hidden');
  document.getElementById('objective-panel').classList.remove('hidden');
  document.getElementById('combo-box').classList.remove('superhot', 'idle');
  document.getElementById('combo-box').classList.add('hot');
  document.getElementById('boss-taunt').classList.remove('show');
  document.getElementById('lowhp-vignette').classList.remove('active');
  document.getElementById('toast-stack').innerHTML = '';
});
await page.waitForTimeout(600);
await page.evaluate(() => {
  // start toast animation after taunt has faded
  const st = document.getElementById('toast-stack');
  st.innerHTML = '<div class="toast">+ Rp 2.500 · DUIT RAKYAT</div>';
});
await page.waitForTimeout(230);
const dbgA = await page.evaluate(() => ({
  taunt: getComputedStyle(document.getElementById('boss-taunt')).opacity,
  toast: getComputedStyle(document.querySelector('.toast')).opacity,
}));
console.log('HUD A state', JSON.stringify(dbgA));
pauseTag = await pauseAnim();
await shot('css_hud_a.png');
await unpause();

// ---------- HUD mock B (boss phase 2, superhot combo, low HP, taunt) ----------
await page.evaluate(() => {
  document.getElementById('boss-bar').classList.remove('hidden');
  document.getElementById('objective-panel').classList.add('hidden');
  document.getElementById('boss-bar').classList.remove('phase1');
  document.getElementById('boss-bar').classList.add('phase2');
  document.getElementById('boss-phase').textContent = 'FASE 2';
  document.getElementById('boss-name').textContent = 'SANG KORUPTOR';
  document.getElementById('boss-title').textContent = 'Penguasa Gelap Nusantara';
  document.getElementById('boss-hp-fill').style.width = '58%';
  document.getElementById('boss-hp-delay').style.width = '67%';
  document.getElementById('boss-pips').innerHTML = '<i></i><i></i><i></i>';
  document.getElementById('combo-box').classList.remove('hot');
  document.getElementById('combo-box').classList.add('superhot');
  document.getElementById('combo-num').textContent = '128';
  document.getElementById('combo-rank').textContent = 'SSS';
  document.getElementById('combo-callout').textContent = 'LUAR BIASA!!';
  document.getElementById('combo-decay-fill').style.width = '38%';
  document.getElementById('hp-fill').style.width = '16%';
  document.getElementById('hp-ghost').style.width = '22%';
  document.getElementById('hp-text').textContent = '98 / 620';
  document.querySelector('.hp-bar').classList.add('low');
  document.getElementById('lowhp-vignette').classList.add('active');
  document.getElementById('hit-vignette').style.opacity = '0.6';
  document.getElementById('toast-stack').innerHTML = '<div class="toast bad">KENA HANTAM! -84</div>';
  document.getElementById('boss-taunt').classList.add('show');
});
await page.waitForTimeout(450);
pauseTag = await pauseAnim();
await shot('css_hud_boss.png');
await unpause();
await page.evaluate(() => {
  document.getElementById('hit-vignette').style.opacity = '';
  document.getElementById('lowhp-vignette').classList.remove('active');
  document.querySelector('.hp-bar').classList.remove('low');
  document.getElementById('hp-fill').style.width = '68%';
  document.getElementById('hp-ghost').style.width = '68%';
  document.getElementById('hp-text').textContent = '420 / 620';
  document.getElementById('combo-callout').classList.remove('show');
});

// ---------- ULT CUT-IN ----------
await page.evaluate(() => {
  document.getElementById('boss-bar').classList.add('hidden');
  document.getElementById('objective-panel').classList.remove('hidden');
  document.getElementById('combo-box').classList.add('idle');
  document.getElementById('combo-box').classList.remove('superhot');
  document.getElementById('boss-taunt').classList.remove('show');
  const u = document.getElementById('ult-cutin');
  u.style.setProperty('--cut-color', '#e23b2e');
  document.getElementById('ult-name').textContent = 'LODAYA NGAMUK!';
  document.getElementById('ult-quote').textContent = '"Cakar Rangkas! Amuk Pasundan!"';
  u.classList.remove('show');
  void u.offsetWidth;
  u.classList.add('show');
});
await page.waitForTimeout(300);
pauseTag = await pauseAnim();
await shot('css_cutin_ult.png');
await unpause();
await page.evaluate(() => document.getElementById('ult-cutin').classList.remove('show'));
await page.waitForTimeout(200);

// ---------- BOSS CUT-IN ----------
await page.evaluate(() => {
  const b = document.getElementById('boss-cutin');
  document.getElementById('boss-cutin-kicker').textContent = 'MUSUH BESAR MUNCUL';
  document.getElementById('boss-cutin-name').textContent = 'SANG KORUPTOR';
  document.getElementById('boss-cutin-title').textContent = '"Penguasa Gelap Nusantara"';
  b.classList.remove('show');
  void b.offsetWidth;
  b.classList.add('show');
});
await page.waitForTimeout(310);
pauseTag = await pauseAnim();
await shot('css_cutin_boss.png');
await unpause();
await page.evaluate(() => document.getElementById('boss-cutin').classList.remove('show'));
await page.waitForTimeout(200);

// ---------- STAGE BANNER ----------
await page.evaluate(() => {
  const s = document.getElementById('stage-banner');
  document.getElementById('sb-kicker').textContent = 'MISI 01';
  document.getElementById('sb-name').textContent = 'PASAR REBUTAN';
  document.getElementById('sb-sub').textContent = 'GEBRAK SEMUA TIKUS BERDASI!';
  s.classList.remove('show');
  void s.offsetWidth;
  s.classList.add('show');
});
await page.waitForTimeout(480);
pauseTag = await pauseAnim();
await shot('css_stage_banner.png');
await unpause();
await page.evaluate(() => document.getElementById('stage-banner').classList.remove('show'));

// ---------- OTHER VIEWPORTS ----------
await showScreen('screen-title');
await page.setViewportSize({ width: 1280, height: 720 });
await page.waitForTimeout(700);
await metrics('title 1280x720');
await shot('css_title_1280.png');

await page.setViewportSize({ width: 1920, height: 1080 });
await page.waitForTimeout(500);
await metrics('title 1920x1080');
await shot('css_title_1920.png');

await page.setViewportSize({ width: 1024, height: 720 });
await page.waitForTimeout(500);
await metrics('title 1024x720');
await shot('css_title_1024.png');

await page.setViewportSize({ width: 820, height: 760 });
await page.waitForTimeout(500);
await metrics('title 820x760');
await shot('css_title_820.png');

await page.setViewportSize({ width: 1280, height: 700 });
await showScreen('screen-title');
await page.waitForTimeout(600);
await metrics('title 1280x700');
await shot('css_title_1280x700.png');
await showScreen('screen-select');
await metrics('select 1280x700');
await shot('css_select_1280x700.png');

await page.setViewportSize({ width: 1280, height: 720 });
await showScreen('screen-select');
await metrics('select 1280x720');
await shot('css_select_1280.png');

await page.setViewportSize({ width: 1024, height: 720 });
await page.waitForTimeout(500);
await metrics('select 1024x720');
await shot('css_select_1024.png');

await page.setViewportSize({ width: 820, height: 900 });
await page.waitForTimeout(500);
await metrics('select 820x900');
await shot('css_select_820.png');

await page.setViewportSize({ width: 1280, height: 720 });
await showScreen('screen-upgrade');
await metrics('upgrade 1280x720');
await shot('css_upgrade_1280.png');

await showScreen('screen-end');
await page.evaluate(() => { document.getElementById('end-title').textContent = 'KORUPTOR TUMBANG!'; document.getElementById('end-rank-letter').textContent = 'S'; });
await metrics('end 1280x720');
await shot('css_end_1280.png');

await showScreen('screen-brief');
await metrics('brief 1280x720');
await shot('css_brief_1280.png');

await page.setViewportSize({ width: 1280, height: 720 });
await showScreen('screen-howto');
await metrics('howto 1280x720');
await shot('css_howto_1280.png');

await page.setViewportSize({ width: 1280, height: 720 });
await hideAll();
await page.evaluate(() => {
  document.getElementById('objective-panel').classList.remove('hidden');
  document.getElementById('boss-bar').classList.add('hidden');
  document.getElementById('combo-box').classList.remove('idle', 'superhot');
  document.getElementById('combo-callout').classList.add('show');
  document.getElementById('skill-ult').classList.add('ready');
  document.getElementById('boss-taunt').classList.remove('show');
  document.getElementById('toast-stack').innerHTML = '<div class="toast gold">NGAMUK SIAP! TEKAN Q</div>';
});
await page.waitForTimeout(320);
pauseTag = await pauseAnim();
await shot('css_hud_1280.png');
await unpause();

// ---------- small-viewport audit for every screen ----------
for (const [w, h] of [[1024, 720], [820, 760]]) {
  await page.setViewportSize({ width: w, height: h });
  for (const id of ['screen-story', 'screen-select', 'screen-brief', 'screen-upgrade', 'screen-end', 'screen-howto', 'screen-credits', 'screen-pause']) {
    await showScreen(id);
    await metrics(`${id} ${w}x${h}`);
    if (w === 820 && ['screen-story', 'screen-howto', 'screen-pause'].includes(id)) {
      await shot(`css_${id.replace('screen-', '')}_820.png`);
    }
  }
}

console.log('ERRORS', JSON.stringify(errors, null, 1));
await browser.close();
