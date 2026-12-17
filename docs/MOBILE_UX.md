# SATRIA AMUK 3D — Mobile UX & Touch Spec

> **Cakupan:** pengalaman mobile/touch untuk game 3D (Three.js) di `src/main3d.js`, `src/input.js`, `src/style.css`, `index.html`.
> **Sumber teks:** semua string mobile ada di `src/mobile_copy.js` (`TOUCH_COPY`, `HOWTO_TOUCH`, `MOBILE_TIPS`, `QUALITY_LABELS`, `QUALITY_DESC`) — jangan hardcode ulang.
> **Prinsip:** landscape-first; satu jempol kiri untuk gerak, satu jempol kanan untuk aksi; menu tetap nyaman di portrait; tidak ada kontrol yang menutupi aksi penting.

## 1. Zona layout

Viewport acuan **landscape 844×390, 740×360, 667×375** dan **portrait 390×844**. Semua jarak memakai `env(safe-area-inset-*)` + gutter 8–12px; `#hud` tetap `pointer-events:none`, hanya kontrol yang `auto`.

| Zona | Posisi & ukuran | Isi / aturan |
| --- | --- | --- |
| Hero panel | Kiri atas, `top: safe+8px`, lebar 176–220px, tinggi 46–52px | Potret 40px, nama + tipe, bar HP & NGAMUK ramping; cukup 1 baris. |
| Ganti satria | Deretan 3 kartu tepat di bawah hero panel; tiap kartu ≥48×48px, gap 6px | Tap = switch; state aktif (border emas), siap (`SIAP!`), istirahat, tumbang. |
| Objektif / bos | Baris atas tengah, lebar `min(34vw, 300px)`; di 667px pakai grid 3 kolom agar tak menabrak kiri/kanan | Panel objektif misi atau boss bar (nama, fase, HP); judul bos disembunyikan di layar sempit. |
| Meta + jeda/bisu | Kanan atas: meta ringkas (WAKTU, SKOR, DUIT) + 2 tombol ikon 44×44px | `❚❚` jeda, `♪` bisu; `aria-pressed` sinkron; jarak antar tombol ≥8px. |
| Joystick | Kiri bawah; zona aktif selebar 50% layar; basis melayang Ø124px, knob Ø52px | Muncul di titik sentuh pertama (floating); anchor diam ±22px dari tepi kiri-bawah. |
| Aksi | Kanan bawah, klaster ±160×162px | GEBRAK Ø88px (primary, pojok), BERAT Ø62px (kiri), DASH Ø54px (kiri-atas), NGAMUK Ø66px (atas GEBRAK). |
| Combo ticker | Kanan tengah, `top: 28–32%`, lebar 96–150px | Rank + jumlah hit + decay; di bawah meta dan di atas klaster aksi agar tidak tertutup jempol. |
| Toast / taunt | Tengah-bawah, di atas kontrol: toast `bottom: safe+182px`, taunt `+36px` | Maks 2 baris, `max-width: min(46vw, 360px)`; tidak menutupi tombol atau joystick. |

- **667×375 (iPhone SE):** prioritaskan hero panel, kartu satria, joystick, dan 4 tombol aksi; label sekunder (alias hero, judul bos, label meta) boleh disembunyikan; minimap dimatikan di semua profil mobile.
- **Portrait 390×844:** baris atas = hero panel + kartu (kiri) & meta + jeda/bisu (kanan); objektif/boss turun jadi strip tipis penuh di bawahnya (±y 96px). Joystick & busur aksi tetap di pojok bawah dengan inset home indicator; ruang main vertikal lebih lega, tetapi belum dioptimalkan untuk satu tangan.
- **Overlay rotate:** menutup penuh gameplay dengan scrim gelap 85%, kartu komik berisi `rotateKicker` / `rotateTitle` / `rotateBody`, dan satu CTA `rotateButton` (≥48px, `aria-label` = `rotateAria`). Menu (title, story, select, brief, upgrade, end, modal) **tidak pernah** diblokir di portrait.

## 2. Gestur & state kontrol

| Kontrol | Gestur | Perilaku & state |
| --- | --- | --- |
| Joystick | Pointer down di zona kiri-bawah (floating), geser, lepas | Deadzone 14% (radius jelajah 52px, ±7px); ramp linear setelah deadzone; vektor dinormalisasi (diagonal tidak lebih cepat); knob di-clamp; lepas / `pointercancel` / blur = nol. |
| GEBRAK | Tap / tahan | `pointerdown` langsung 1 serangan ringan; tahan mengulang tiap **170ms** (interval tetap, bukan per frame); lepas = stop; tidak dobel-fire. |
| BERAT | Tap | Edge-trigger; overlay cooldown gelap + sisa waktu; ditolak saat cooling → shake ringan + getar pendek + toast. |
| DASH | Tap | Edge-trigger; charge Kenari (2) tampil sebagai 2 pip; i-frame 0,18–0,22 dtk; saat habis tombol redup. |
| NGAMUK | Tap | Terkunci bila gauge <100 (ring putus-putus); bila penuh tombol menyala emas, pulse ≤1 Hz + badge `SIAP!`; tap = cut-in, gauge reset. |
| Kartu satria | Tap | Switch satria + gelombang kejut; cooldown switch menolak dengan toast; state aktif/siap/tumbang memakai ikon + teks, bukan warna saja. |
| Jeda / bisu | Tap ikon kanan atas | Pause membekukan game & melepas semua pointer; auto-pause saat `visibilitychange`; `blur` mereset pointer; mute tersimpan. |
| Rotate overlay | Otomatis saat portrait + gameplay | Game & input dibekukan selama overlay tampil; `TETAP MAIN` menutup overlay untuk sesi itu dan menyisakan chip `portraitChip`; kembali ke landscape → overlay + chip hilang. |

- **State tombol:** `ready` → `pressed` (scale 0.94, ≤80ms) → `cooling` (isian cooldown dari atas, opacity 0.65) → `ready`; fokus keyboard tetap terlihat. Semua pointer memakai `setPointerCapture` + `touch-action:none`.
- **Haptics:** `navigator.vibrate` (no-op bila tak didukung): GEBRAK 6ms, BERAT 9ms, NGAMUK 10ms, DASH tanpa getar; jeda minimum 20ms antar getaran; hormati toggle `Getar`.
- **Hint pertama:** `firstHint` tampil sekali per perangkat (`satria_touch_hint_seen=1`), auto-fade 6,5 dtk. Hint kontekstual (`hintSwitch`, `hintHeavy`, `hintDash`, `hintUlt`, `hintPause`) muncul saat relevan, maksimal 1 sekaligus, tidak menumpuk toast.

## 3. Rencana kualitas & performa

**Deteksi mobile:** `matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && matchMedia('(hover: none)').matches)`; laptop touchscreen dengan mouse/trackpad utama tetap profil desktop. Kualitas disimpan di `localStorage` key `satria_quality` = `auto | high | low` (default `auto`, dibaca sebelum render pertama). Override QA `?quality=low|high|auto` berlaku untuk sesi itu tanpa menimpa preferensi tersimpan. Label & deskripsi UI dari `QUALITY_LABELS` / `QUALITY_DESC`.

| Setting | Efektif | DPR cap | Partikel | Horde aktif | Minimap | Shadow / outline |
| --- | --- | --- | --- | --- | --- | --- |
| `auto` | Desktop | 1,75 game / 1,5 title | 1.400 | 54/60/48 (tak berubah) | Tampil | Penuh seperti sekarang |
| `auto` | Mobile / tablet sentuh | **1,25** (game, title, overlay, fx) | **800** | **36** | **Disembunyikan** (render di-skip) | Blob shadow dikurangi (hanya hero + bos); outline grunt jauh dimatikan |
| `high` | Semua (visual maksimal) | 1,75 desktop / 1,4 sentuh | 1.400 | 54/60/48 | Tampil (kecuali lebar <700px) | Penuh |
| `low` (HEMAT) | Semua | 1,0 | 450 | 28 | Disembunyikan | Blob shadow off (hero/bos tetap), outline minimal, AA off bila perlu |

- **Kuota & pacing tidak berubah:** cap horde 36/28 hanya membatasi musuh hidup bersamaan; spawn batch, interval, token serang (maks 2–3 melee + 1–2 ranged), dan kuota 120/160/90 tetap. Bos & adds ikut dihitung dalam cap.
- **Preferensi tersimpan lain:** `satria_touch` (`auto | off`), `satria_haptics` (`1 | 0`), `satria_install_dismissed` (`1`). Semua akses `localStorage` dibungkus try/catch (mode privat tetap jalan dengan default).
- **Penerapan:** profil dibaca di `boot()` sebelum `initTitle3D()` / `Game3D.resize()`; ganti setting dari menu Pengaturan langsung mengganti DPR, budget partikel, cap horde, minimap, dan outline tanpa reload bila memungkinkan (fallback: terapkan di stage berikutnya + toast).
- **Target:** Auto/Hemat di HP mid-range (Chrome Android) rata-rata ≥30 fps, p95 frame ≤40ms, tanpa freeze >250ms; High ≥24 fps; Auto desktop tidak boleh regresi (tetap ≥55 fps).
- **Cara tes:** (1) Playwright/Chrome device toolbar `844×390`, DPR 2.75, `isMobile`, `hasTouch` → cek `renderer.getPixelRatio()` ≤1,25, `particles3.max` ≤800, jumlah musuh aktif ≤36, `#minimap` hidden; (2) `?quality=low` dan `?quality=high` → cek angka tabel + `localStorage.satria_quality` bertahan setelah reload; (3) 60 dtk stage 1 di HP Android mid-range asli + CPU throttle 4× → catat avg/p95 FPS; (4) desktop 1440×900 regresi.
- **Hook QA yang disarankan:** `window.__satria.mobile = { isTouch, quality, effectiveQuality, dpr, particleCap, hordeCap, minimap, fps }` dan `input.touch = { moveX, moveY, attackHeld }`.

## 4. Onboarding & aksesibilitas

- **First-run:** setelah stage pertama dimulai, tampilkan `firstHint` + label tombol; hint kontekstual menyusul saat pemain pertama kali menghadapi bos (`hintHeavy`), melihat serangan merah (`hintDash`), gauge penuh (`hintUlt`), atau membuka jeda (`hintPause`).
- **Cara Bermain:** di perangkat sentuh, modal CARA BERMAIN membuka tab **SENTUH** berisi 8 baris `HOWTO_TOUCH`; tab Keyboard/Gamepad tetap ada. Dari pause → howto → tutup kembali ke pause.
- **Tap target:** minimum **44×44px** (kartu satria 48px, jeda/bisu 44px, CTA modal ≥44px, tombol tutup ✕ 44px), jarak antar target ≥8px; tidak ada target yang tertutup notch atau home indicator.
- **Safe area & viewport:** `viewport-fit=cover` + padding `env(safe-area-inset-top/right/bottom/left)` di HUD, overlay, modal, joystick, dan busur aksi; uji notch kiri/kanan landscape dan home indicator bawah.
- **Reduced motion:** `prefers-reduced-motion: reduce` → matikan pulse tombol NGAMUK, shake tolak aksi, dan animasi chip; hint fade dipersingkat; getar ikut dimatikan kecuali dinyalakan manual.
- **Aksesibilitas:** tombol aksi `<button>` asli dengan `aria-label` dari `TOUCH_COPY` (key `*Aria`), toggle memakai `aria-pressed`; joystick punya instruksi sr-only; toast `aria-live="polite"`; modal `role="dialog" aria-modal="true"` + focus trap + Esc; state siap/tolak tidak hanya bergantung warna (badge `SIAP!`, ring, ikon); teks HUD di atas scrim gelap kontras ≥4,5:1; pulse emas ≤1 Hz (tanpa flash >3 Hz).
- **Layar penuh & install:** tombol `fullscreenLabel` memanggil `requestFullscreen()` (best-effort, toast sukses/gagal); bila API tak ada (iPhone Safari), arahkan ke `installHint` / `installIosHint`; banner install bisa ditutup (`installDismiss`).
- **Audio:** `AudioContext` baru di-unlock pada gesture sentuh pertama; tombol bisu kanan atas selalu terlihat saat gameplay.

## 5. Matriks QA

| # | Perangkat / viewport | Alur | Kriteria lulus |
| --- | --- | --- | --- |
| 1 | 844×390 DPR 2.75, notch kiri (iPhone 13/14) | Layout landscape | Semua zona §1 tidak tumpang tindih; target ≥44px; notch tak menutupi UI; `scrollWidth === innerWidth`; screenshot bersih. |
| 2 | 740×360 DPR 2 (Android mid) | Stage 1 selama 60 dtk, Auto | Profil mobile aktif: buffer ≤1,25× CSS, partikel ≤800, horde ≤36, minimap hidden; avg FPS ≥30; 0 `console.error`. |
| 3 | 667×375 DPR 2 (iPhone SE) | Kontrol lengkap | Joystick 8 arah + deadzone; GEBRAK repeat 170ms (±20ms); BERAT/DASH/NGAMUK sesuai state; kartu satria switch + cooldown; jeda beku. |
| 4 | 390×844 DPR 3 (portrait) | Menu → story → select → brief → game | Semua menu rapi & bisa scroll; overlay PUTAR HP muncul saat gameplay; `TETAP MAIN` menutup overlay + chip; rotasi ke landscape menghapus overlay; input tetap jalan. |
| 5 | Landscape 844×390 | Multi-touch 3 jari | Gerak + GEBRAK tahan + tap kartu bersamaan; lepas semua → nol drift; pause/blur mereset pointer. |
| 6 | 844×390, data bersih | First-run, hint, howto | `firstHint` muncul sekali lalu tersimpan; hint kontekstual tepat pemicu; tab SENTUH berisi 8 entri; pause → howto → pause. |
| 7 | 844×390 & 390×844 | Pause, mute, app hidden | Auto-pause saat hidden; suara bisu sinkron ikon + bertahan reload; tidak ada stuck attack setelah resume. |
| 8 | 844×390 | Kualitas Auto/High/Hemat + reload | Nilai tersimpan di `satria_quality`; angka sesuai tabel §3; `?quality=low` override tanpa menimpa preferensi. |
| 9 | 1024×768 DPR 2 (tablet sentuh) | Layout + kontrol | Profil mobile Auto (horde ≤36, minimap hidden); kontrol di pojok, tidak melebar; main normal. |
| 10 | Semua mobile | Aksesibilitas | `aria-label` lengkap; fokus modal terperangkap; reduced-motion mematikan pulse/shake; TalkBack/VoiceOver membaca tombol & toast. |
| 11 | 1440×900 desktop | Regresi | Layout & FPS tak berubah; kontrol sentuh tidak muncul; Auto = profil desktop; keyboard/mouse/gamepad tetap jalan. |

## 6. Batasan yang diketahui

- **Haptics:** iOS Safari belum mendukung Vibration API → getar tidak terasa di iPhone (tombol tetap berfungsi).
- **Fullscreen:** iPhone Safari tidak punya Fullscreen API; layar penuh hanya lewat Add to Home Screen (mode standalone).
- **Orientasi:** `screen.orientation.lock()` tidak didukung merata dan butuh fullscreen; overlay PUTAR HP + `TETAP MAIN` adalah jalur utama, bukan pemaksaan rotasi.
- **Portrait gameplay:** bisa dimainkan setelah `TETAP MAIN`, tetapi ergonomi dua jempol dirancang untuk landscape; tidak ada mode kidal/cermin di v1.
- **Ganti kualitas saat bertarung:** beberapa perubahan (rebuild material/outline) bisa baru terasa penuh di stage berikutnya atau setelah reload.
- **Multi-touch & gesture OS:** di atas 3–4 sentuhan atau area tepi layar, gesture sistem (home bar, control center) bisa merebut pointer; tidak ada remapping tombol.
- **Fallback 2D (`?2d=1`):** jalur regresi desktop; tidak termasuk cakupan QA touch ini.
