# SATRIA AMUK — Operasi Gebrak Koruptor

Game amuk (musou / hack-and-slash) bertema satria superhero Indonesia orisinal melawan sindikat korupsi. Dibuat dengan Vite + Canvas 2D + WebAudio, tanpa aset eksternal — seluruh karakter, efek, musik, dan UI digambar/dibangkitkan secara prosedural.

> **Tagline:** Tiga Satria. Satu Nusantara. Nol Toleransi.

## Cara menjalankan

```bash
npm install
npm run dev        # buka http://localhost:5173
# atau
npm run build && npm run preview   # http://localhost:4173
```

## Kontrol

| Aksi | Keyboard / Mouse | Gamepad |
| --- | --- | --- |
| Jalan | `W A S D` / panah | Left stick / D-pad |
| Combo ringan (4 langkah) | `J` / Klik Kiri | X |
| Jurus berat (tembus tameng) | `K` / Klik Kanan | Y |
| Dash (kebal sesaat) | `Spasi` / `Shift` | A / B |
| Ngamuk (ultimate) | `Q` / `E` (saat gauge penuh) | RB / RT |
| Ganti satria | `1` `2` `3` / `Tab` | LB / RB |
| Jeda | `Esc` / `P` | Start |
| Bisu | `M` | — |

Arah serangan mengikuti arah gerak; saat berdiri diam, satria otomatis menghadap musuh terdekat. Klik mouse membidik ke arah kursor.

## Fitur

- **3 satria orisinal yang bisa diganti kapan saja**
  - **Lodaya** — Macan Putih Pasundan (POWER): combo cakar, Terjang Maung, ultimate *Lodaya Ngamuk*.
  - **Kenari** — Dewi Panah Surya (SPEED): keris + panah, Hujan Panah, ultimate *Seribu Surya*.
  - **Baruna** — Penguasa Samudra (TECHNIQUE): trisula jangkauan panjang, Sambaran Beliung, ultimate *Baruna Murka*.
  - Ganti satria di tengah pertempuran memicu gelombang kejut dan memberi kebal sesaat.
- **Musou horde combat** — puluhan musuh di layar (Tikus Berdasi, Bajing Loncat, Oknum Perisai), serangan telegraf, tameng yang hanya jebol oleh jurus berat/ultimate, knockback, launch & juggle, hitstop, screen shake, combo rank C → SSS.
- **3 misi + boss multi-fase**
  1. *Pasar Rebutan* — Preman Pasar (mengamuk di bawah 50% HP).
  2. *Dermaga Lintah* — Taipan (hujan emas, meriam amplop, memanggil anak buah).
  3. *Menara Anggaran* — Sang Koruptor, bertransformasi menjadi **Raksasa Korupsi** dengan inti korupsi yang bisa diserang saat terbuka.
- **Langsung Boss** — mode boss rush satu lawan satu melawan Sang Koruptor.
- **Berkah Nusantara** — pilih 1 dari 3 upgrade acak di antara misi (damage, HP, gauge NGAMUK, dash, crit, regen, magnet pickup, jurus berat).
- **Loot & lingkungan** — Duit Rakyat, Es Teh Manis (heal), Bola Semangat, serta peti/drum/guci/gundukan emas yang bisa dihancurkan.
- **Presentasi** — latar belakang judul animasi, komik pembuka 5 panel, 3 arena bertema (pasar senja, dermaga hujan neon, puncak menara badai emas), HUD lengkap dengan radar operasi, cut-in ultimate & bos, serta epilog akhir.
- **Audio prosedural** — musik gamelan × rock/electro untuk menu, tiga misi, bos, dan kemenangan; puluhan SFX sintetis.

## Struktur

```
index.html            Kerangka layar, HUD, cut-in
src/main.js           State mesin layar, menu, HUD, input loop, hooks
src/game.js           Simulasi & render game (tempur, musuh, bos, FX)
src/data.js           Statistik hero, musuh, bos, misi, upgrade
src/lore.js           Lore, dialog, briefing, callout, kredit
src/input.js          Keyboard/mouse/gamepad
src/audio.js          Mesin audio WebAudio prosedural
src/art_heroes.js     Seni vektor 3 satria + potret
src/art_enemies.js    Sprite cache grunt + bos hidup
src/art_world.js      Lantai, properti, ambient 3 arena, backdrop judul
src/style.css         Desain UI komik-wayang
tests/                Skrip QA Playwright + screenshot
```

## Riset & referensi desain

- **Musou**: kombinasi Normal Attack → Charge Attack, Hyper Attack, Switch Combo, Musou gauge, tipe Power/Technique/Speed (Warriors Orochi 4 web manual), power fantasy "1 vs 1000" dan pentingnya bos yang terasa seperti bos (diskusi komunitas Dynasty/Samurai Warriors & Sengoku Basara).
- **Lore**: gelombang superhero Indonesia era 1950–70-an (arkeotipe manusia super, roh Nusantara, pahlawan rakyat) diolah menjadi tiga satria orisinal; tidak memakai karakter berhak cipta atau tokoh nyata.

## Catatan

- Semua tokoh, tempat, dan peristiwa adalah fiksi orisinal. Korupsi disindir sebagai kejahatan terhadap rakyat, bukan serangan terhadap individu atau kelompok nyata.
- Dibuat untuk tantangan 3 jam — tanpa aset gambar/audio eksternal, hanya font open-source (Anton, Bangers, Bebas Neue, Plus Jakarta Sans).
