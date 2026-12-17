# SATRIA AMUK — Operasi Gebrak Koruptor

> **Tiga Satria. Satu Nusantara. Nol Toleransi.**

Game amuk (*musou* / hack-and-slash) **3D** bertema satria superhero orisinal Indonesia melawan sindikat korupsi. Gebrak gelombang horde di tiga arena, kalahkan empat wujud bos, dan rebut kembali es teh untuk rakyat — langsung di browser, tanpa unduhan.

[![Banner SATRIA AMUK](public/art/banner.png)](https://satria-amuk.plupin.com)

**Main sekarang:** [satria-amuk.plupin.com](https://satria-amuk.plupin.com) · **Kode sumber:** [github.com/himanusia/satria-amuk](https://github.com/himanusia/satria-amuk)

## Apa itu SATRIA AMUK?

Nusantara 2099. Harga naik, kesabaran rakyat habis, dan tiga roh satria bangkit untuk menggebrak sindikat KKN. Kamu memilih satu dari tiga satria, bertarung melawan puluhan musuh sekaligus, mengganti satria di tengah combo, dan menghadapi bos multi-fase di ujung tiap misi.

| | |
| --- | --- |
| **Satria (bisa diganti kapan saja)** | **Lodaya** — Macan Putih Pasundan (POWER), ultimate *Lodaya Ngamuk* · **Kenari** — Dewi Panah Surya (SPEED), ultimate *Seribu Surya* · **Baruna** — Penguasa Samudra (TECHNIQUE), ultimate *Baruna Murka* |
| **3 misi + 4 wujud bos** | 1. *Pasar Rebutan* — Preman Pasar (mengamuk di bawah 50% HP) · 2. *Dermaga Lintah* — Taipan (meriam amplop, hujan emas, memanggil anak buah) · 3. *Menara Anggaran* — Sang Koruptor, yang bertransformasi menjadi **Raksasa Korupsi** dengan inti korupsi yang bisa diserang saat terbuka |
| **Mode lain** | **Langsung Boss** — boss rush satu lawan satu melawan Sang Koruptor · **Berkah Nusantara** — pilih 1 dari 3 upgrade acak di antara misi (damage, HP, gauge NGAMUK, dash, crit, regen, magnet, jurus berat) · **Epilog** *"Es Teh untuk Semua"* dengan peringkat S–D |
| **Musuh** | Tikus Berdasi (melee), Bajing Loncat (ranged, proyektil amplop), Oknum Perisai (tameng depan — jebol dengan jurus berat, serangan belakang, atau NGAMUK) |

## Kontrol

| Aksi | Keyboard / Mouse | Gamepad (standard mapping) |
| --- | --- | --- |
| Jalan | `W A S D` / tombol panah | Left stick / D-pad |
| Combo ringan (sampai 4 langkah) | `J` / Klik Kiri | X |
| Jurus berat (tembus tameng) | `K` / Klik Kanan | Y |
| Dash (kebal sesaat) | `Spasi` / `Shift` | A / B |
| Ngamuk (ultimate, saat gauge penuh) | `Q` / `E` | RB / RT |
| Ganti satria | `1` `2` `3` / `Tab` | LB / LT (siklus) |
| Jeda | `Esc` / `P` | Start |
| Bisu | `M` | — |

Arah serangan mengikuti arah gerak; saat berdiri diam, satria otomatis menghadap musuh atau bos terdekat. Klik mouse membidik ke arah kursor di arena.

## Fitur 3D

- **Gaya komik-wayang 3D** — `MeshToonMaterial` 4-step + *inverted-hull ink outline* untuk siluet tebal, blob shadow, material/tekstur prosedural yang di-cache. Seluruh model, efek, dan tekstur dibangkitkan dari kode; tidak ada aset gambar atau audio eksternal.
- **Horde musou** — kuota 120/160/90 tumbang per misi, hingga 48–60 musuh aktif, spawn bergelombang dengan peringatan tinta, *attack token* agar musuh menyerang bergiliran, knockback, launch, hitstop, dan combo rank C → SSS.
- **Telegraf yang terbaca** — zona bahaya di lantai (lingkaran, kerucut, jalur, pilar, laser) sinkron dengan *windup* musuh, ditambah penanda lantai untuk hero, target terkunci, ring bos, dan busur serangan.
- **Ultimate layar-bergetar** — *cut-in* komik di UI, kamera *punch*, dan spektakel 3D: Macan Putih raksasa (Lodaya), Phoenix Surya + hujan panah (Kenari), tsunami + petir (Baruna).
- **Kamera chase sinematik** — mengikuti hero dari belakang-atas (FOV 47°), *lookahead* kecepatan, bias ke bos (lebih kuat saat Raksasa Korupsi), *screen shake* dan FOV punch dari simulasi.
- **Title 3D hidup** — diorama atap Menara Anggaran saat senja dengan tiga satria di pedestal, parallax kamera mengikuti kursor, dan komposisi kiri yang tenang untuk menu.
- **Bos panggung** — rig penuh untuk Preman Pasar, Taipan, Sang Koruptor, dan Raksasa Korupsi; Koruptor berganti rig saat transisi fase 2, inti korupsi menyala dan terbuka sebagai jendela *punish*.
- **Audio prosedural** — WebAudio menggubah musik gamelan × rock/electro untuk menu, tiga misi, bos, dan kemenangan, plus puluhan SFX sintetis.
- **HUD & UI** — seluruh layar (judul, komik pembuka 5 panel, pilih satria, briefing, upgrade, hasil/epilog, jeda, cara bermain, kredit) adalah DOM/CSS; angka damage, teks crit, dan *kill quip* digambar di Canvas 2D overlay di atas WebGL, sementara panggilan combo dan *cut-in* tetap DOM.
- **Fallback 2D** — prototipe Canvas 2D lama tetap bisa dimainkan lewat `?2d=1`.

## Cara Menjalankan Lokal

Butuh Node.js 20.19+ (atau 22.12+) dan browser dengan WebGL2.

```bash
npm install
npm run dev                         # http://localhost:5173
# atau build produksi:
npm run build && npm run preview    # http://localhost:4173
```

- **Mode 2D (fallback):** buka `http://localhost:5173/?2d=1` — memuat `src/main.js` + `Game` 2D Canvas tanpa membuat konteks WebGL.
- **Hook debugging/QA:** `window.__satria` berisi `{ app, game, input, audio, hooks, title3 }`; `game._perf` mencatat `{ calls, tris }` dari `renderer.info`.

## Tech Stack

| Lapisan | Teknologi |
| --- | --- |
| Build & dev server | Vite 8 (`base: './'`, target `es2020`) |
| Render 3D | Three.js 0.187 — `WebGLRenderer`, ACES Filmic tone mapping, `Fog`, `MeshToonMaterial`, geometri di-merge (`BufferGeometryUtils`) |
| Simulasi | JavaScript murni tanpa framework — `Game` 2D dipakai ulang sebagai otak gameplay, `Game3D` menimpa lapisan presentasi |
| Overlay damage number | Canvas 2D (`Overlay3D`) memproyeksikan koordinat dunia ke layar |
| UI & HUD | DOM + CSS (font lokal: Anton, Bangers, Bebas Neue, Plus Jakarta Sans) |
| Audio | WebAudio API prosedural (musik + SFX, tanpa file audio) |
| QA | Playwright (Chromium) — harness preview per modul + e2e |

## Arsitektur Singkat

`src/main3d.js` adalah shell aplikasi (layar, HUD, input loop, hooks, judul 3D). `src/three/game3d.js` mengextend `Game` dari `src/game.js`: seluruh aturan tempur, spawn, bos, dan upgrade tetap satu sumber di simulasi 2D, sementara `Game3D` memetakan state ke scene Three.js, rig, efek, kamera, dan overlay. Detail lengkap (diagram alur data, konvensi koordinat, siklus stage, tabel adapter FX, catatan performa) ada di [`docs/3D_ARCHITECTURE.md`](docs/3D_ARCHITECTURE.md).

| Modul | Tanggung jawab |
| --- | --- |
| `index.html`, `src/style.css` | Kerangka layar/HUD/cut-in, desain UI |
| `src/main3d.js` | Shell 3D: mesin layar, HUD, hooks, judul 3D, loop utama, pemilih `?2d=1` |
| `src/main.js` | Shell 2D fallback (Canvas) |
| `src/game.js` | Simulasi musou: tempur, horde, token, bos, fase, upgrade, stage |
| `src/data.js`, `src/lore.js` | Statistik/parameter & seluruh teks, dialog, briefing, epilog |
| `src/input.js`, `src/audio.js` | Keyboard/mouse/gamepad; mesin audio prosedural |
| `src/art_*.js` | Seni vektor 2D (dipakai mode 2D + potret/kartu hero di UI 3D) |
| `src/three/game3d.js` | Jembatan simulasi → presentasi 3D: rig pool, adapter FX, kamera, render |
| `src/three/kit.js` | Toolkit toon/ink, geometri, tekstur kanvas, utilitas matematika |
| `src/three/world3d.js`, `world_stage1..3.js`, `title_scene.js` | Tiga arena 3D + diorama judul |
| `src/three/models_heroes.js`, `models_bosses.js` (+ 10 file model) | Facade dan rig prosedural 3 satria, 3 grunt, 4 bos |
| `src/three/fx_particles.js`, `fx_combat.js`, `fx_ultimates.js`, `markers3d.js` | Partikel ter-pool, telegraf/slash, ultimate, penanda lantai |
| `src/three/overlay3d.js`, `props3d.js`, `projectiles3d.js` | Floating text 2D, pickup/destructible, proyektil |
| `tests/` | Harness preview `3d_*_preview.html` + tes Playwright `3d_*_test.mjs`, `e2e3d.mjs`, `e2e.mjs` |

## Deployment — Plupin & Katalog

Build statis di-deploy ke Plupin dengan `plupin up ./dist`. Manifest ada di [`public/plupin.json`](public/plupin.json) (id `satria-amuk`, `engine: "3d"`, `routing: "static"`, `entry: "index.html"`, `authority: "host"`, `maxPlayers: 1`) dan otomatis tersalin ke `dist/` saat build.

```bash
npm run build
plupin up ./dist
```

Aset katalog dan metadata di `public/`:

| Aset | Lokasi | Ukuran | Catatan |
| --- | --- | --- | --- |
| Banner katalog | `public/art/banner.png` | 1280×720 | Dirujuk `catalog.banner` di `plupin.json` |
| Cover katalog | `public/art/cover.png` | 512×512 | Dirujuk `catalog.cover`; juga alternate icon |
| Gambar OG/Twitter | `public/art/og.png` | 1200×630 | `og:image` → `https://satria-amuk.plupin.com/art/og.png` |
| Favicon | `public/favicon.svg` | SVG | Plus alternate PNG `art/cover.png` |

- URL live: **https://satria-amuk.plupin.com** · budget manifest: ≤18 MB, TTFI ≤25 dtk, 0 error (tercatat ±1,1 MB wire dan 0 error di `.plupin/checks.json`).
- Ulasan katalog (genre `action`, mode `solo`, rating `7+`, kontrol keyboard/mouse/gamepad, landscape, bahasa `id`) ada di `catalog` pada `public/plupin.json`.
- Cuplikan layar judul + gameplay untuk banner/cover dibuat dengan `tests/capture_art.mjs` lalu dikomposisi oleh `tests/compose_art.mjs` (butuh server Vite di port 5186).

## Testing

Tes berjalan dengan Playwright headless (Chromium di cache lokal, lihat `tests/browser.mjs`); harness `3d_*_test.mjs` menyalakan server Vite sendiri bila belum ada, dan hasil screenshot masuk ke `tests/out/`.

```bash
node tests/e2e3d.mjs            # alur penuh 3D: title → cerita → stage 1–3 → upgrade → bos → ending
node tests/3d_lodaya_test.mjs   # contoh harness satu modul (rig + contact sheet)
node tests/e2e.mjs              # regresi mode 2D (src/main.js)
```

- **Hero:** `3d_lodaya_test.mjs`, `3d_kenari_test.mjs`, `3d_baruna_test.mjs`
- **Grunt & bos:** `3d_tikus_test.mjs`, `3d_penjarah_test.mjs`, `3d_perisai_test.mjs`, `3d_preman_test.mjs`, `3d_taipan_test.mjs`, `3d_koruptor_test.mjs`, `3d_raksasa_test.mjs`
- **Dunia & judul:** `3d_world1_test.mjs`, `3d_world2_test.mjs`, `3d_world3_test.mjs`, `3d_title_test.mjs`
- **FX & sistem:** `3d_particles_test.mjs`, `3d_fxcombat_test.mjs`, `3d_fxult_test.mjs`, `3d_markers_test.mjs`, `3d_overlay_test.mjs`, `3d_props_test.mjs`, `3d_proj_test.mjs`, `3d_boot_test.mjs`, `3d_bossrush_test.mjs`, `3d_quick_test.mjs`
- Setiap tes modul punya pasangan `tests/3d_*_preview.html` untuk inspeksi visual di browser.

## Riset & Referensi

- [`docs/RESEARCH3D.md`](docs/RESEARCH3D.md) — riset dan keputusan desain 3D: kamera chase, targeting, horde & attack token, readability toon/telegraf, fase bos, anggaran render, daftar sumber.
- [`docs/BASARA_FEEL.md`](docs/BASARA_FEEL.md) — catatan rasa pertarungan ala *Sengoku Basara*: kepadatan horde, power fantasy, dan spektakel gebrakan.
- [`docs/3D_ARCHITECTURE.md`](docs/3D_ARCHITECTURE.md) — arsitektur teknis 3D: alur data, koordinat, modul, lifecycle, adapter FX, performa.
- [`docs/QA3D_CHECKLIST.md`](docs/QA3D_CHECKLIST.md) — checklist QA 3D: boot/fallback, hero, horde, bos, kamera, HUD, performa, aksesibilitas.
- Inspirasi genre: *Dynasty Warriors*, *Samurai Warriors*, *Warriors Orochi*, dan *Sengoku Basara* (manual resmi & diskusi komunitas); gelombang superhero Indonesia era 1950–70-an diolah menjadi tiga satria orisinal.

## Kredit, Lisensi & Disclaimer

- **Tim Jagat Satria** — ide cerita, naskah, pemrograman, ilustrasi/rig 3D, musik & suara dibuat secara prosedural. Font open-source: Anton, Bangers, Bebas Neue, Plus Jakarta Sans. Lisensi paket: ISC.
- **Semua tokoh, tempat, dan peristiwa adalah fiksi orisinal.** Korupsi disindik sebagai kejahatan terhadap rakyat, bukan serangan terhadap individu atau kelompok nyata. Tidak ada karakter berhak cipta atau tokoh nyata yang digunakan.
- "Tidak ada tikus sungguhan yang terluka; kalau ada yang merasa tersindir, itu urusan hati nurani masing-masing."
