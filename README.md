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

| Aksi | Keyboard / Mouse | Gamepad (standard mapping) | Sentuh (HP) |
| --- | --- | --- | --- |
| Jalan | `W A S D` / tombol panah | Left stick / D-pad | Joystick kiri (melayang) |
| Combo ringan (sampai 4 langkah) | `J` / Klik Kiri | X | **GEBRAK** — tap; tahan = kombo otomatis tiap ±170 ms |
| Jurus berat (tembus tameng) | `K` / Klik Kanan | Y | **BERAT** |
| Dash (kebal sesaat) | `Spasi` / `Shift` | A / B | **DASH** |
| Ngamuk (ultimate, saat gauge penuh) | `Q` / `E` | RB / RT | **NGAMUK** (menyala saat gauge penuh) |
| Ganti satria | `1` `2` `3` / `Tab` | LB / LT (siklus) | Tap kartu satria di HUD |
| Jeda | `Esc` / `P` | Start | `❚❚` di kanan atas |
| Bisu | `M` | — | `♪` di kanan atas |
| Pengaturan | `PENGATURAN` di judul & jeda | — | `PENGATURAN` di judul & jeda |

Arah serangan mengikuti arah gerak; saat berdiri diam, satria otomatis menghadap musuh atau bos terdekat. Klik mouse membidik ke arah kursor di arena.

## Mobile / HP

SATRIA AMUK bisa dimainkan langsung di HP dan tablet sentuh — game 3D yang sama, dengan kontrol dua jempol.

- **Kontrol sentuh** — joystick kiri-bawah yang *floating* (basis muncul di titik sentuh pertama) dan busur aksi kanan-bawah: **GEBRAK** (tombol utama; tahan untuk kombo otomatis tiap 170 ms), **BERAT**, **DASH**, dan **NGAMUK** yang menyala saat gauge penuh. Tap 3 kartu satria di kiri-atas HUD untuk ganti satria; tombol `❚❚` (jeda) dan `♪` (bisu) ada di kanan atas. Kontrol hanya aktif saat gameplay — otomatis nonaktif ketika jeda, modal terbuka, atau overlay rotasi tampil. Di Pengaturan, Kontrol Sentuh bisa dipaksa **Auto / On / Off** (On = selalu tampil, termasuk di desktop; Off = tidak pernah tampil).
- **Landscape-first, menu tetap portrait-friendly** — saat gameplay di portrait pada perangkat sentuh, overlay **"PUTAR HP-MU, BRO!"** muncul dengan tombol **TETAP MAIN**; selama overlay tampil, simulasi dan input dibekukan (kamera tetap merender frame beku). Menu (judul, cerita, pilih satria, brief, upgrade, hasil, modal) tidak pernah diblokir di portrait. Setelah HP kembali mendatar, overlay muncul lagi bila HP diputar ke portrait.
- **Hint pertama & Cara Bermain** — saat pertama kali masuk stage sebagai pemain sentuh, muncul toast cara pakai joystick & tombol, lalu tips tahan GEBRAK + BERAT; modal Cara Bermain punya bagian **Kontrol Sentuh (HP / Tablet)**.
- **Getaran (haptik)** — `navigator.vibrate` singkat saat GEBRAK (±6 ms), BERAT (±9 ms), NGAMUK (±10 ms), DASH tanpa getar; jeda minimum 20 ms; bisa dimatikan lewat Pengaturan → Getaran. Tidak bergetar di browser tanpa Vibration API (mis. iOS Safari).
- **PWA / Add to Home Screen** — `public/manifest.webmanifest` + ikon `public/icons/` (192, 512, maskable 512, apple-touch-icon 180) dan tautan `<link rel="manifest">` di `index.html`. Tanpa service worker (butuh koneksi). Pasang lewat menu browser: Chrome Android **⋮ → Instal aplikasi / Tambahkan ke Layar Utama**, iOS Safari **Bagikan → Tambahkan ke Layar Utama**; game terbuka standalone, orientasi landscape, tema `#120c0a`.
- **Safe-area / notch** — HUD, joystick, busur aksi, toast, taunt, dan layar menu memakai inset `env(safe-area-inset-*)` (`src/style.css` + `src/mobile.css`) supaya tombol dan teks tidak tertutup notch maupun home indicator. Di mode sentuh, minimap, skill bar kanan-bawah, dan hint keyboard disembunyikan agar layar lega.
- **Kualitas otomatis** — **Otomatis** memilih **HEMAT** di perangkat mobile atau CPU ≤4 inti, dan **TINGGI** di desktop. Profil HEMAT: DPR ≤1,0, pool partikel 620, cap horde 26. TINGGI di perangkat sentuh (pointer kasar): DPR ≤1,4, 860 partikel, cap horde 34; TINGGI desktop: DPR ≤1,75, 1.400 partikel, horde penuh (48–60). Governor DPR adaptif menurunkan resolusi bertahap (0,17 per 2,4 dtk, lantai 0,66×) bila FPS <40 dan menaikkannya kembali hanya di desktop non-HEMAT saat FPS >57,5. Pool partikel & cap horde baru berlaku di stage berikutnya; DPR langsung berlaku. (Cabang `auto` mobile di `Game3D.setQuality` memakai DPR ≤1,25 / 860 / 34.)

## Pengaturan

Panel **PENGATURAN** bisa dibuka dari layar judul maupun dari modal jeda (setelah ditutup, kembali ke jeda). Semua pilihan tersimpan otomatis di `localStorage` dengan key `satria_amuk_settings_v1` dan berlaku tanpa reload.

| Opsi | Pilihan | Efek |
| --- | --- | --- |
| Kualitas Grafis | Otomatis / Tinggi / Hemat | Otomatis → Hemat di perangkat mobile atau CPU ≤4 inti, selain itu Tinggi (panel menampilkan hasil efektifnya). Hemat = DPR 1,0, 620 partikel, horde ≤26; Tinggi di perangkat sentuh = DPR 1,4, 860 partikel, horde ≤34; Tinggi desktop = DPR 1,75, 1.400 partikel, horde penuh. |
| Kontrol Sentuh | Auto / On / Off | Auto = aktif hanya di perangkat sentuh; On = selalu tampil (termasuk desktop); Off = tidak pernah tampil. |
| Getaran (Haptik) | On / Off | Menyalakan/mematikan `navigator.vibrate` saat tombol aksi sentuh ditekan. |
| Guncangan Kamera | On / Off | Tersimpan di pengaturan dan disiarkan lewat event; saat ini belum tersambung ke redaman `cam.shake` di `Game3D` (guncangan kamera masih selalu aktif). |
| Layar Penuh | Masuk / Keluar layar penuh | `requestFullscreen()` untuk seluruh dokumen; tombol disembunyikan bila browser tidak mendukung (mis. iPhone Safari). |
| Suara | On / Off | Sinkron dengan tombol `♪` di judul/HUD dan tombol `M`. |
| Reset Pengaturan | tekan dua kali | Mengembalikan semua opsi ke bawaan dan menghapus key tersimpan. |

Panel memakai dialog modal dengan focus trap, navigasi panah untuk grup pilihan, dan `Esc` untuk menutup. Setiap perubahan disiarkan lewat `CustomEvent('satria:settings')` di `window`.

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
- **Hook debugging/QA:** `window.__satria` berisi `{ app, game, input, audio, hooks, title3, touch, settingsPanel }`; `game._perf` mencatat `{ calls, tris, fps }` dari `renderer.info` dan governor DPR.

## Tech Stack

| Lapisan | Teknologi |
| --- | --- |
| Build & dev server | Vite 8 (`base: './'`, target `es2020`) |
| Render 3D | Three.js 0.187 — `WebGLRenderer`, ACES Filmic tone mapping, `Fog`, `MeshToonMaterial`, geometri di-merge (`BufferGeometryUtils`) |
| Simulasi | JavaScript murni tanpa framework — `Game` 2D dipakai ulang sebagai otak gameplay, `Game3D` menimpa lapisan presentasi |
| Overlay damage number | Canvas 2D (`Overlay3D`) memproyeksikan koordinat dunia ke layar |
| UI & HUD | DOM + CSS (font lokal: Anton, Bangers, Bebas Neue, Plus Jakarta Sans) |
| Audio | WebAudio API prosedural (musik + SFX, tanpa file audio) |
| QA | Playwright (Chromium) — harness preview per modul + e2e + mobile/touch/PWA/settings |

## Arsitektur Singkat

`src/main3d.js` adalah shell aplikasi (layar, HUD, input loop, hooks, judul 3D). `src/three/game3d.js` mengextend `Game` dari `src/game.js`: seluruh aturan tempur, spawn, bos, dan upgrade tetap satu sumber di simulasi 2D, sementara `Game3D` memetakan state ke scene Three.js, rig, efek, kamera, dan overlay. Detail lengkap (diagram alur data, konvensi koordinat, siklus stage, tabel adapter FX, catatan performa, mobile & touch layer) ada di [`docs/3D_ARCHITECTURE.md`](docs/3D_ARCHITECTURE.md).

| Modul | Tanggung jawab |
| --- | --- |
| `index.html`, `src/style.css`, `src/mobile.css` | Kerangka layar/HUD/cut-in, desain UI; `mobile.css` = lapisan mobile (kontrol sentuh, overlay rotasi, splash boot, HUD responsif, safe-area) yang dimuat setelah `style.css` |
| `src/main3d.js` | Shell 3D: mesin layar, HUD, hooks, judul 3D, loop utama, pemilih `?2d=1`, integrasi kontrol sentuh, Pengaturan, overlay rotasi, boot splash |
| `src/main.js` | Shell 2D fallback (Canvas) |
| `src/game.js` | Simulasi musou: tempur, horde, token, bos, fase, upgrade, stage |
| `src/data.js`, `src/lore.js` | Statistik/parameter & seluruh teks, dialog, briefing, epilog |
| `src/input.js`, `src/touch.js` | Keyboard/mouse/gamepad + API input virtual (`virtualPress`, `setVirtualMove`); kontrol sentuh on-screen (`TouchControls`: joystick melayang, GEBRAK/BERAT/DASH/NGAMUK, haptik, sinkron state tombol) |
| `src/settings_panel.js`, `src/settings.css`, `src/mobile_copy.js` | Panel Pengaturan (kualitas, kontrol sentuh, getaran, guncangan kamera, layar penuh, suara, reset) + `localStorage` `satria_amuk_settings_v1`; salinan teks mobile, hint, label kualitas |
| `src/audio.js` | Mesin audio prosedural WebAudio (musik & SFX, `setMuted`/`isMuted`/`toggleMute`) |
| `src/art_*.js` | Seni vektor 2D (dipakai mode 2D + potret/kartu hero di UI 3D) |
| `src/three/game3d.js` | Jembatan simulasi → presentasi 3D: rig pool, adapter FX, kamera, render; profil kualitas (`setQuality`), governor DPR adaptif |
| `src/three/kit.js` | Toolkit toon/ink, geometri, tekstur kanvas, utilitas matematika |
| `src/three/world3d.js`, `world_stage1..3.js`, `title_scene.js` | Tiga arena 3D + diorama judul |
| `src/three/models_heroes.js`, `models_bosses.js` (+ 10 file model) | Facade dan rig prosedural 3 satria, 3 grunt, 4 bos |
| `src/three/fx_particles.js`, `fx_combat.js`, `fx_ultimates.js`, `markers3d.js`, `impact_frames.js` | Partikel ter-pool, telegraf/slash, ultimate, penanda lantai, comic impact frame (`hit`/`kill`/`switchBurst`) |
| `src/three/overlay3d.js`, `props3d.js`, `projectiles3d.js` | Floating text 2D, pickup/destructible, proyektil |
| `tests/` | Harness preview `3d_*_preview.html` + tes Playwright `3d_*_test.mjs`, `e2e3d.mjs`, `mobile_e2e.mjs`, `mobile_touch_test.mjs`, `mobile_boot_test.mjs`, `settings_test.mjs`, `pwa_manifest_check.mjs`, `e2e.mjs` |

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
| Favicon | `public/favicon.svg` | SVG | Plus alternate PNG `icons/icon-192.png` |
| Manifest PWA | `public/manifest.webmanifest` | 1,1 KB | `display: standalone`, `orientation: landscape`, 3 ikon + 2 screenshot, tema `#120c0a`; ditautkan di `index.html` |
| Ikon PWA | `public/icons/` | 4 PNG | `icon-192.png`, `icon-512.png`, `maskable-512.png`, `apple-touch-icon.png` (180×180) |

- URL live: **https://satria-amuk.plupin.com** · budget manifest: ≤18 MB, TTFI ≤25 dtk, 0 error (tercatat ±1,1 MB wire dan 0 error di `.plupin/checks.json`).
- Ulasan katalog (genre `action`, mode `solo`, rating `7+`, kontrol keyboard/mouse/gamepad, landscape, bahasa `id`) ada di `catalog` pada `public/plupin.json`.
- Cuplikan layar judul + gameplay untuk banner/cover dibuat dengan `tests/capture_art.mjs` lalu dikomposisi oleh `tests/compose_art.mjs` (butuh server Vite di port 5186).

## Testing

Tes berjalan dengan Playwright headless memakai Chromium bawaan Playwright (lihat `tests/browser.mjs`; `PLAYWRIGHT_CHROMIUM_EXECUTABLE` bisa dipakai untuk override path Chromium). Harness `3d_*_test.mjs` menyalakan server Vite sendiri bila belum ada, dan hasil screenshot masuk ke `tests/out/`.

```bash
npm install
npx playwright install chromium     # sekali saja bila browser Playwright belum terpasang
```

```bash
node tests/e2e3d.mjs            # alur penuh 3D: title → cerita → stage 1–3 → upgrade → bos → ending
node tests/3d_lodaya_test.mjs   # contoh harness satu modul (rig + contact sheet)
node tests/e2e.mjs              # regresi mode 2D (src/main.js)
node tests/mobile_e2e.mjs       # alur mobile 3D: HP landscape (touch, settings, kartu satria, jeda) + portrait rotate + regresi desktop
node tests/mobile_touch_test.mjs  # kontrol sentuh + input virtual (emulasi mobile 844×390)
node tests/pwa_manifest_check.mjs # validasi manifest + ikon PWA
```

- **Hero:** `3d_lodaya_test.mjs`, `3d_kenari_test.mjs`, `3d_baruna_test.mjs`
- **Grunt & bos:** `3d_tikus_test.mjs`, `3d_penjarah_test.mjs`, `3d_perisai_test.mjs`, `3d_preman_test.mjs`, `3d_taipan_test.mjs`, `3d_koruptor_test.mjs`, `3d_raksasa_test.mjs`
- **Dunia & judul:** `3d_world1_test.mjs`, `3d_world2_test.mjs`, `3d_world3_test.mjs`, `3d_title_test.mjs`
- **FX & sistem:** `3d_particles_test.mjs`, `3d_fxcombat_test.mjs`, `3d_fxult_test.mjs`, `3d_markers_test.mjs`, `3d_overlay_test.mjs`, `3d_impact_test.mjs`, `3d_props_test.mjs`, `3d_proj_test.mjs`, `3d_boot_test.mjs`, `3d_bossrush_test.mjs`, `3d_quick_test.mjs`
- **Mobile, Pengaturan & PWA:** `mobile_e2e.mjs` (HP landscape 844×390 + portrait + desktop), `mobile_touch_test.mjs` (harness `mobile_touch_preview.html`), `mobile_css_preview.mjs` (verifikasi CSS responsif HP/tablet/desktop), `settings_test.mjs` (harness `settings_preview.html`), `pwa_manifest_check.mjs`, `mobile_boot_test.mjs` (cek boot cepat), `perf_mobile_probe.mjs` (probe FPS di Vite port 5233)
- Setiap tes modul punya pasangan `tests/3d_*_preview.html` untuk inspeksi visual di browser (`3d_impact_preview.html` untuk impact frame).

## Riset & Referensi

- [`docs/RESEARCH3D.md`](docs/RESEARCH3D.md) — riset dan keputusan desain 3D: kamera chase, targeting, horde & attack token, readability toon/telegraf, fase bos, anggaran render, daftar sumber.
- [`docs/BASARA_FEEL.md`](docs/BASARA_FEEL.md) — catatan rasa pertarungan ala *Sengoku Basara*: kepadatan horde, power fantasy, dan spektakel gebrakan.
- [`docs/3D_ARCHITECTURE.md`](docs/3D_ARCHITECTURE.md) — arsitektur teknis 3D: alur data, koordinat, modul, lifecycle, adapter FX, performa.
- [`docs/QA3D_CHECKLIST.md`](docs/QA3D_CHECKLIST.md) — checklist QA 3D: boot/fallback, hero, horde, bos, kamera, HUD, performa, aksesibilitas.
- [`docs/MOBILE_UX.md`](docs/MOBILE_UX.md) — spesifikasi UX mobile & sentuh: zona layout, gestur & state kontrol, rencana kualitas, onboarding, matriks QA.
- [`docs/PWA.md`](docs/PWA.md) — aset PWA: manifest, ikon, perilaku instalasi Android/iOS, batasan, regenerasi ikon & verifikasi.
- Inspirasi genre: *Dynasty Warriors*, *Samurai Warriors*, *Warriors Orochi*, dan *Sengoku Basara* (manual resmi & diskusi komunitas); gelombang superhero Indonesia era 1950–70-an diolah menjadi tiga satria orisinal.

## Kredit, Lisensi & Disclaimer

- **Tim Jagat Satria** — ide cerita, naskah, pemrograman, ilustrasi/rig 3D, musik & suara dibuat secara prosedural. Font open-source: Anton, Bangers, Bebas Neue, Plus Jakarta Sans. Lisensi paket: [ISC](LICENSE).
- **Semua tokoh, tempat, dan peristiwa adalah fiksi orisinal.** Korupsi disindik sebagai kejahatan terhadap rakyat, bukan serangan terhadap individu atau kelompok nyata. Tidak ada karakter berhak cipta atau tokoh nyata yang digunakan.
- "Tidak ada tikus sungguhan yang terluka; kalau ada yang merasa tersindir, itu urusan hati nurani masing-masing."
