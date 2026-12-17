# SATRIA AMUK 3D — QA Checklist

> **Target build:** 3D Three.js (`npm run build && npm run preview`), Playwright Chromium headless + Chrome GPU manual. **Viewport wajib:** 1440×900 dan 1280×720 (otomatis DPR 1; manual DPR 1–2).
> **Hook QA:** `window.__satria` (di `main.js`) sudah mengekspos `{ app, game, input, audio, hooks }`; target integrasi 3D: tambah `mode: 'webgl'|'2d'|'fallback'` + `three = { renderer, info, fps, frameMs }` (hanya WebGL). State `game` sama seperti 2D (`state/stageId/activeId/team/quotaKills/stats/boss{phase,state,hp,exposedT}`).
> **Legenda:** `[A]` otomatis (assert Playwright; rencana `tests/e2e3d.mjs`), `[V]` visual/manual + screenshot, `[P]` perf trace. Regresi 2D: `node tests/e2e.mjs`. Catat temuan + viewport + stage + hero + `renderer.info`.

## 1. Boot, console, fallback

- [ ] [A] `GET /` 200; canvas WebGL2 ada; `__satria.mode === 'webgl'`; ukuran buffer = CSS × DPR (cap `game3d.js` 1,75; target tuning ≤1,5); tidak ada scrollbar.
- [ ] [A] 10 s di title: 0 `console.error`, 0 `pageerror`, 0 warning WebGL; `three.info.render.calls > 0`; jumlah `programs` stabil setelah frame ke-5.
- [ ] [A] `?2d=1`: `mode === '2d'`, hanya kanvas 2D, indikator/banner mode 2D tampil; title → stage 1 → pause → resume berjalan; tidak ada context WebGL dibuat.
- [ ] [V] Blokir `getContext('webgl2')` via init script / `--disable-gpu`: boot ke `mode === 'fallback'` + banner, seluruh alur tetap bisa dimainkan, bukan layar putih; reload normal kembali ke 3D.
- [ ] [V] Resize 1440×900 ↔ 1280×720 ↔ fullscreen saat title & gameplay: kanvas tajam, HUD tidak stretch/terpotong, tidak ada bocor memori.
- [ ] [A] `page.emulateMedia({ reducedMotion: 'reduce' })` terdeteksi saat boot; toggle tersimpan setelah reload (jika ada).

## 2. Title scene & alur menu

- [ ] [V] Title 3D hidup (roster/hero, cahaya, fog), tanpa flicker/objek menembus kamera; tombol `MULAI OPERASI`, `LANGSUNG BOSS`, `CARA BERMAIN`, `KREDIT`, `#btn-mute-title` berfungsi.
- [ ] [V] Title ≥55 fps desktop; varian reduced-motion tenang; teks tagline/logo terbaca di kedua viewport.
- [ ] [A] `#btn-start` → story 5 panel (`#btn-story-next`, `#btn-story-prev`, `#btn-story-skip`) → `#screen-select`; `#btn-select-back` kembali ke title.
- [ ] [A] Tiap hero (`.hero-card[data-hero="lodaya"]`, `"kenari"`, `"baruna"`) → `#btn-deploy` → brief misi 1 → `#btn-brief-back` → select; `#btn-mission-go` → stage 1 (loading ≤1,5 s, tanpa layar hitam).
- [ ] [A] `#btn-bossrush` → select berlabel boss rush → deploy → brief → stage 3 langsung bos tanpa wave; tidak ada layar upgrade di mode ini.
- [ ] [V] Modal `CARA BERMAIN` & `KREDIT`: buka/tutup via ✕, tombol bawah, `Esc`; fokus keyboard tidak bocor ke game; dari pause → `CARA BERMAIN` kembali ke pause; layout rapi di 1280×720.

## 3. Hero: Lodaya, Kenari, Baruna

- [ ] [A] Light (J/klik kiri) 4 langkah mengenai musuh; saat bergerak arah serangan ikut gerak; saat diam auto-face musuh terdekat; aiming mouse mengenai titik ground; combo & damage number naik, langkah ke-4 = finisher.
- [ ] [A] Heavy (K/klik kanan) tiap hero: pola unik (Lodaya dash, Kenari volley, Baruna wave), cooldown benar, guard-break tameng; **charged heavy** (tahan ≥0,30 s) mengeluarkan varian armor/ring/damage lebih besar.
- [ ] [A] Ultimate (Q/E): ditolak + toast jika gauge <100; saat 100 → cut-in ≤0,8 s, hero kebal, multi-tick dengan tick akhir terbesar, gauge reset, kamera kembali ke rig ≤0,5 s.
- [ ] [A] Switch (`1/2/3`, `Tab`): shockwave guard-break mengenai musuh sekitar, i-frame melindungi, cooldown 1,05 s menolak spam dengan toast; switch dalam 0,35 s setelah heavy/light ke-4 memicu Switch Combo; standby regen gauge; auto-switch saat hero tumbang.
- [ ] [A] Dash (Spasi/Shift): i-frame 0,18–0,22 s menembus proyektil & ground zone; cooldown/charge per hero (Kenari 2 charge); tidak keluar arena.
- [ ] [V] Tiap hero lolos uji siluet 64 px + palet di tengah 20+ musuh; trail/slash tidak menutupi telegraph musuh; tidak ada T-pose, animasi nyangkut, atau sliding setelah knockback/dash.

## 4. Musuh, horde, telegraph

- [ ] [A] Tikus Berdasi: mendekat, windup 0,58 s + fan/ring, menyerang, recovery; tidak menyerang tanpa token; HP 78 mati dalam 1–3 light; corpse fade lalu rig kembali ke pool (tanpa alokasi baru).
- [ ] [A] Bajing Loncat: menjaga jarak 220–620, cek LOS sebelum menembak, windup 0,62 s + lane/glow, proyektil amplop speed 560, gap ≥0,6 s; reposition saat terhalang; tidak menembak dari balik prop.
- [ ] [A] Oknum Perisai: light dari depan diblokir (spark, damage 0–10%); heavy/charged/ult/switch atau serangan belakang/samping menjebol tameng → stagger 0,8 s + damage penuh; speed 88; tidak bisa di-stun-lock dengan light.
- [ ] [A] Token: dengan 20+ musuh hidup, aktif bersamaan maksimal 2–3 melee + 1–2 ranged; maksimal 3 telegraph; token kembali saat stagger/mati; ranged gap ≥0,5 s; tidak ada deadlock (musuh dalam range diam >2 s).
- [ ] [V] Separation: musuh tidak saling tumpang tindih atau masuk ke hero/bos; koridor belakang hero ke kamera tidak penuh; musuh tanpa token strafe/orbit dengan animasi "siap", bukan diam kaku.
- [ ] [A] Spawn: batch 13–15 tiap 1,35/1,25/1,2 s; `alive` ≤ `maxAlive` 54/60/48; kuota 120/160/90; spawn di luar kerucut depan & radius ≥450; warning ≥0,35 s; spawn berhenti saat boss intro/transisi; adds bos ≤8–10.
- [ ] [A] Destructible (10 per stage) hancur oleh serangan, mengeluarkan pickup/koin, tidak menghalangi setelah hancur; pickup magnet/collect/heal/orb dan efek kartu upgrade bekerja.

## 5. Bos & fase

- [ ] [A] Preman Pasar (Stage 1): muncul saat kuota; intro; swipe/slam/charge/whirl punya ground telegraph; enrage ≤50% HP (bark, aura, damage ×1,08); mati → `#screen-upgrade`.
- [ ] [A] Taipan (Stage 2): cannon 3→4 volley, goldRain 4→5 gelombang, summon 6→7 adds, slam; zone akurat & recovery nyata; adds ikut token; enrage ≤50%; mati → upgrade.
- [ ] [A] Koruptor (Stage 3): HP 5400; summon ≤10; gavel/bribes/lari; HP 0 → transisi 3,2 s invuln (input terkunci, adds & proyektil musuh dibersihkan, banner/kamera); HUD ganti ke RAKSASA KORUPSI + bar 7600; grace ≥0,5 s.
- [ ] [A] Raksasa Korupsi: `tentacle`/`rain` membuka core 1,45–1,55 s; saat exposed boss tidak menyerang, core menyala + timer terlihat, damage ×1,5 (Baruna +15%); core tertutup jika tidak dipunish; mati → `#screen-end` "KORUPTOR TUMBANG!".
- [ ] [A] Boss rush: hanya Koruptor, musou awal 45, damage masuk ×0,9, HP fase 2 6080, tanpa wave; kalah → end `COBA LAGI` mengulang boss rush; menang → ending boss rush.
- [ ] [V] Tiap bos dikenali dari siluet; telegraph tidak tertutup badan bos/partikel/hero; bos keluar frame >1 s memicu indikator; kamera tidak nyangkut di mesh saat transisi.

## 6. Kamera & oklusi

- [ ] [V] Rig chase: tinggi ±560, jarak ±548, lookAt y ±78–86, FOV 47° (42–50); lookahead ±45/±34 clamp halus tanpa overshoot saat balik arah/dash/knockback; hero tetap di sepertiga bawah frame.
- [ ] [V] Dekat prop tinggi, dinding, bos, dan 4 pojok arena + tengah: sphere-sweep menarik kamera, tidak clip/tembus, tidak melihat void, kembali mulus; tidak pernah masuk mesh bos.
- [ ] [V] Lock-on bos (`F`/`R3`): ring/chevron muncul, bias look-at ke bos (15–20% default; hingga 50–60% saat lock-on) tanpa merebut input gerak; cycle target tidak flicker; lepas otomatis saat bos mati.
- [ ] [V] Shake & FOV punch: heavy +1–3°, ult +3–7° FOV, shake ≤10 unit (skala 2D dikalibrasi ulang, bukan ×2 mentah), reda ≤0,35 s, roll = 0; tidak bergetar saat pause/cut-in; kamera pasca-ult kembali ≤0,5 s.

## 7. HUD, pause, defeat, ending

- [ ] [A] HUD akurat terhadap state: HP/gauge hero aktif & standby, nama/tipe hero, progres objektif `kills/quota`, timer, skor, koin, combo rank, radar/indikator bos; tidak ada NaN/negatif.
- [ ] [A] Boss bar: nama, title, HP, fase/exposed/rage; berganti ke Raksasa Korupsi di fase 2; hilang saat bos mati; damage number terproyeksi benar, ≤32, tidak menutupi bar bos.
- [ ] [A] Pause (`Esc`/`P`/`#btn-pause`): timer & musuh benar-benar beku; resume melanjutkan; `ULANGI MISI` reset stage; `KELUAR KE MENU` ke title; auto-pause saat tab hidden; 5× pause/resume tanpa drift.
- [ ] [A] Defeat: seluruh hero tumbang → `#screen-end` kalah, `#btn-end-next` mengulang stage dengan state benar; tidak ada soft-lock.
- [ ] [A] Ending kampanye: epilog, rank, stats, `#btn-end-menu`/`#btn-end-next` berfungsi; upgrade 3 kartu → pilih 1 → efek terasa di stage berikutnya; semua layar rapi di 1440×900 & 1280×720.

## 8. Performa — 1440×900 & 1280×720

- [ ] [P] 30 s di stage 1/2/3 dengan 40–60 musuh + bos: avg FPS ≥58, p95 frame ≤20 ms (Chrome GPU desktop; headless dicatat terpisah); setelah warm-up 3 s tidak ada long task >100 ms.
- [ ] [P] `three.info.render.calls` tipikal ≤200, peak combat ≤300, hard cap 450; `triangles` ≤350k tipikal / ≤600k peak; `programs` stabil; catat angka untuk tiap viewport & stage.
- [ ] [P] `?quality=low`: DPR 1,0, outline grunt jauh mati, partikel ×0,5; FPS tidak lebih buruk dan telegraph/siluet tetap terbaca.
- [ ] [P] Memory: 5 siklus title → stage → title (atau restart); `three.info.memory.geometries/textures` kembali ke baseline ±5%; tidak ada `CONTEXT_LOST_WEBGL` atau heap naik terus.
- [ ] [P] Tab hidden 5 s lalu kembali: tidak ada lompatan waktu/simulasi (dt clamp), FPS pulih; resize saat gameplay tidak memicu reinit penuh/leak; title ≥55 fps.

## 9. Audio, aksesibilitas, reduced motion, 2D parity

- [ ] [A] Audio hanya mulai setelah gesture pertama; tidak ada error AudioContext; musik menu/stage/bos/ult/ending berganti; SFX windup, hit, guard-break, dash, ult, switch, phase terdengar.
- [ ] [A] Mute (`M`, `#btn-mute-title`, `#btn-mute-hud`): semua kanal senyap, ikon + `aria-pressed` sinkron, preferensi bertahan setelah reload; unmute memulihkan tanpa restart.
- [ ] [A] Reduced motion (OS/toggle): shake = 0, roll = 0, FOV punch ≤1,5°, lookahead ×0,5, orbit cut-in dilewati, cut-in ≤0,4 s; timing gameplay & telegraph tidak berubah.
- [ ] [V] Aksesibilitas: semua menu/modal bisa keyboard-only, fokus terlihat, tombol ikon punya `aria-label`, kontras teks cukup, tidak ada flash >3 Hz, cue tidak hanya bergantung warna (bentuk ring + suara).
- [ ] [V] Regresi `?2d=1`: title → select → stage 1–3 → ending, boss rush, pause, defeat, mute berjalan dengan state sama seperti build 2D.

## 10. Sign-off

- [ ] Suite otomatis (`tests/e2e3d.mjs`) hijau tanpa console error; screenshot dua viewport tersimpan untuk title, tiap stage, tiap bos (fase 1/2), cut-in ult, pause, end, dan fallback 2D.
- [ ] Tidak ada bug blocker/major terbuka; tabel performa (FPS, draw call, triangle, memory) terlampir; fallback `?2d=1` + WebGL diblokir terverifikasi.
