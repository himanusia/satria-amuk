# SATRIA AMUK 3D — Arsitektur

Dokumen ini menjelaskan bagaimana build 3D (Three.js 0.187, WebGL2) disusun di atas simulasi musou 2D yang sama dengan prototipe Canvas. Prinsip utamanya: **gameplay tetap satu sumber di `src/game.js`; `src/three/` hanya lapisan presentasi.**

## 1. Alur data

```mermaid
flowchart TD
    IN[Input keyboard/mouse/gamepad<br/>src/input.js] --> SHELL[main3d.js<br/>frame loop · layar · HUD DOM · hooks]
    SHELL -->|actions / moveVector| SIM
    SHELL -->|startRun · startStage · applyUpgrade| SIM
    subgraph G3D["Game3D extends Game — src/three/game3d.js"]
        SIM[Game.update<br/>src/game.js: tempur · horde · bos · upgrade]
        SIM -->|state: player, enemies, boss,<br/>fx, particles, floaters, pickups, projectiles| ADP[Adapter presentasi 3D<br/>addFx · addFloater · spawnBurst]
        ADP --> SYNC[render / update3D<br/>sinkron entity → rig · kamera · marker]
    end
    ADP --> FX[CombatFX3D · UltimateFX3D<br/>ParticleSystem3D · Markers3D]
    SYNC --> SCENE[Scene Three.js<br/>World3D.stage · heroRigs · pool grunt · boss rig<br/>props3d · projectiles3d]
    SYNC --> OVL[Overlay3D — Canvas 2D<br/>damage number · combo callout]
    SYNC --> CAM[PerspectiveCamera chase<br/>updateCam3 · snapCam3]
    SCENE --> R3[WebGLRenderer · ACES tone mapping]
    CAM --> R3
    R3 --> CANVAS[canvas#game-canvas]
    OVL --> FXC[canvas#fx-canvas di atas WebGL, di bawah #hud]
    SIM -->|audio.playMusic / sfx| AUD[src/audio.js — WebAudio prosedural]
    SIM -->|hooks: onStageStart · onBossSpawn · onBossPhase2 ·<br/>onCoreExposed · onBossDefeated · onUlt · onStageEnd| SHELL
    SHELL --> HUD[HUD/layar DOM + cut-in CSS<br/>index.html · src/style.css]
    SHELL -.->|"layar bukan game"| TITLE[title_scene.js di canvas#menu-canvas<br/>renderer terpisah]
```

Loop frame (`main3d.js` → `frame()`): `input.poll()` → aksi global (mute, jeda) → bila layar `game` dan tidak dijeda: `game.update(dt)` → `game.render()` → `updateHud(dt)`; saat dijeda hanya `game.render()`; di layar menu `drawTitle3D(dt, t)`. `dt` di-clamp ≤ 0,05 dtk.

## 2. Konvensi koordinat

- **Satuan = piksel data legacy.** Arena `x 0..2200` (kanan), `z = y legacy 0..1400` (**+Z ke arah kamera/selatan**), **Y ke atas**, tanah `y = 0`. Area bermain `FIELD`: x 80..2120, z 180..1350.
- **Skala tinggi:** hero ±108–116 (Lodaya 116, Kenari 108, Baruna ±112), grunt 66–85, bos 132 (Preman), 142 (Taipan), ±179 (Koruptor), 320 (Raksasa Korupsi; inti di y ±190).
- **Arah hadap model:** forward lokal = **+Z**, kaki di `y = 0`. Kamera gameplay berada di belakang-atas hero: `(p.x, 486, p.z + 438)` memandang `(p.x, 82, p.z − 86)`, FOV 47° (jadi "atas layar" = −Z).
- **Konversi yaw** (sudut 2D `facing` diukur `cos → x`, `sin → z`):
  - Hero & FX ber-angle: `yawOf(f) = Math.PI/2 − f` (f=0 → +X, f=π/2 → +Z).
  - Grunt: `rotation.y = atan2(facingX, facingY)`; bos: `atan2(facingX, facingY || −1)`; proyektil: `atan2(vx, vy)`.
  - Di `fx_combat.js` / `fx_ultimates.js` / `markers3d.js`, `angle` adalah `rotation.y` (0 = +Z, π/2 = +X).
- Posisi entitas 2D `(e.x, e.y)` dipetakan ke dunia sebagai `(e.x, lift, e.y)`; `e.z` (launch) dipakai untuk ketinggian saat diluncurkan. Proyektil diberi tinggi tetap `PROJ_Y` (34–48).

## 3. Tanggung jawab modul `src/three/`

| File | Tanggung jawab |
| --- | --- |
| `kit.js` | Toolkit bersama: `toonGradient/toonMat` (4-step), `basicMat`, `inkMat` + `addOutline` (inverted hull, material di-cache), shorthand `G`/`part`, `canvasTexture`, `glowTexture/glowSprite`, `blobShadow`, `disposeObject`, `damp/ease*/mulberry32`. |
| `game3d.js` | `Game3D extends Game`: inisialisasi renderer/scene/kamera, `Overlay3D`, `World3D`, FSM stage (`prepareStage3D`/`clearStage3D`), pool rig grunt, swap rig bos, adapter FX, kamera chase, render loop, statistik `_perf`. |
| `world3d.js` | `World3D`: memuat `world_stage1/2/3` sesuai `stageId`, memasang/menghapus `scene.fog` & `scene.background`, meneruskan `update(dt, time)` dan `unload()`. |
| `world_stage1.js` | Arena *Pasar Rebutan*: pasar senja, lampu, bendera, pedagang, fog amber; `{ group, update, dispose, fog, background }`. |
| `world_stage2.js` | Arena *Dermaga Lintah*: pelabuhan malam hujan neon, kontainer, genangan; meta serupa. |
| `world_stage3.js` | Arena *Menara Anggaran*: atap istana/balairung emas dalam badai, petir, pilar; meta serupa. |
| `title_scene.js` | `buildTitleScene(scene)`: diorama judul (atap + Menara Anggaran ±650u, langit, uang terbang, bara); mengembalikan `{ group, update, dispose, camera, fog, background, heroSlots }`. |
| `models_heroes.js` | Facade `createHero3D(heroId)` → rig Lodaya/Kenari/Baruna. |
| `models_hero_lodaya.js` | Rig prosedural Lodaya (POWER): `{ group, height, update(anim, dt, time), dispose }`; animasi idle/run/attack/heavy/ult/dash/hit/down/victory. |
| `models_hero_kenari.js` | Rig prosedural Kenari (SPEED), tinggi 108. |
| `models_hero_baruna.js` | Rig prosedural Baruna (TECHNIQUE) dengan trisula dan bola air. |
| `models_bosses.js` | Facade `createGrunt3D(kind, variant, opts)` dan `createBoss3D(kind)`. |
| `models_grunt_tikus.js` | Rig Tikus Berdasi (3 varian, geometry merged + vertex color, `lod:'low'` melewatkan outline, ±18 draw call/rig). |
| `models_grunt_penjarah.js` | Rig Bajing Loncat (ranged, 3 varian; 18 call low-LOD / 22 high-LOD). |
| `models_grunt_perisai.js` | Rig Oknum Perisai (tameng besar; outline selektif). |
| `models_boss_preman.js` | Rig Preman Pasar (tinggi 132) — attack state dari entitas bos. |
| `models_boss_taipan.js` | Rig Taipan (tinggi 142) — meriam amplop, jubah, mahkota. |
| `models_boss_koruptor.js` | Rig Sang Koruptor fase 1 (±172, empat lengan, palu lelang). |
| `models_boss_raksasa.js` | Rig Raksasa Korupsi fase 2 (tinggi 320, inti korupsi di dada). |
| `fx_particles.js` | `ParticleSystem3D(scene, { max: 1400 })`: pool tetap + buffer GPU (Points shader, quad instanced, chunk/koin/gelembung); `burst(x, y, z, opts)`, `update`, `stats`, `clear`, `dispose`. |
| `fx_combat.js` | `CombatFX3D`: telegraf lantai `zone`, `pillar`, `laser`, plus `slash`, `lineslash`, `ring`, `flash`; mesh additive self-disposing. |
| `fx_ultimates.js` | `UltimateFX3D`: `tiger()`, `phoenix()`, `tsunami()`, `lightning()` — spektakel ultimate berdurasi sendiri. |
| `markers3d.js` | `Markers3D`: ring hero, ring target, ring bos (fase/exposed), sektor serangan, pulse; semua ter-pool, `update(dt, t, data)` bebas alokasi. |
| `overlay3d.js` | `Overlay3D`: proyeksi dunia → piksel CSS, floater damage/crit/callout di Canvas 2D (`MAX_FLOATERS = 90`, `addFloater`, `update`, `render`, `clearAll`). |
| `props3d.js` | `createPickup3D(type)` (coin/heal/orb) dan `createDestructible3D(type)` (crate/barrel/urn/goldpile); cache geometri/material module-level. |
| `projectiles3d.js` | `createProjectile3D(kind)` untuk `PROJECTILE_KINDS` (arrow, fireArrow, sunArrow, waterWave, amplop, goldbar, suap); semua geometri/material/texture di-cache. |

Di luar `src/three/`: `src/main3d.js` (shell, HUD, hooks, judul 3D), `src/game.js` (simulasi), `src/data.js`/`src/lore.js` (data & teks), `src/input.js`, `src/audio.js`, `src/art_*.js` (seni vektor 2D untuk potret/kartu hero dan mode `?2d=1`).

## 4. Siklus hidup satu stage

1. **Pemilihan & brief (DOM).** `main3d.js`: `onDeploy()` → `openBrief(stageId)`; tombol `GEBRAK!` memanggil `startCampaignFromBrief()` → bila run baru: `game.startRun(heroId, 'campaign')` lalu `launchStage(1, { healMode: 'none' })`. Mode boss rush: `startBossRush()` → `startRun(heroId, 'bossrush')` + `launchStage(3, { bossRush: true })`.
2. **`launchStage`** → `setScreen('game')` → `game.startStage(stageId, opts)`.
3. **`Game3D.startStage`** → `prepareStage3D(stageId)`: `clearStage3D()` (buang pool grunt, rig bos, map rig proyektil/pickup/destructible, semua FX, overlay) → `world3d.load(stageId)` → `ensureHeroRigs()` (buat 3 rig hero sekali, sembunyikan) → `new ParticleSystem3D`, `CombatFX3D`, `UltimateFX3D`, `Markers3D` → `overlay3.clearAll()`.
4. **`super.startStage`** (`Game`): reset state tim/entitas, spawn pemain, destructible, spawn awal atau `bossDelay` (boss rush), `hooks.onStageStart`, `audio.playMusic(...)`.
5. **`snapCam3()`** menaruh kamera tepat di belakang hero baru, lalu `world3.update(0, time)`.
6. **Loop:** `Game3D.update(dt)` = `super.update(dt)` (hitstop/slow-mo, AI, bos, spawner) lalu `update3D(dt)` (FX managers, world, pembersihan rig mati). `Game3D.render()` = `updateCam3` → update rig hero aktif, grunt/bos, destructible, pickup, proyektil (dibuat *lazy* saat pertama terlihat) → `markers3.update` → `renderer3.render` → `overlay3.render` → catat `_perf.calls/_perf.tris`. `main3d.js` menjalankan `updateHud(dt)` dan radar.
7. **Akhir stage:** simulasi masuk state `finishing`/`defeat` → `sendStageEnd(victory)` → `hooks.onStageEnd({ victory, final, stageId, stage, mode, stats, snapshot, ranks })`:
   - menang & bukan final → `showUpgrade(result, stageId + 1)` → `chooseUpgrade` → `game.applyUpgrade(id)` → `openBrief(nextStageId)`;
   - menang & final (`stageId === 3` atau `mode === 'bossrush'`) → `showEnding(result)` (epilog, rank, statistik);
   - kalah → `showDefeat(result)` → `COBA LAGI` mengulang stage dengan `stageStartStats` dan `healMode: 'full'`.
8. **Jeda:** `main3d.js` berhenti memanggil `update`, hanya `render()`, dan mematikan input game; stage berikutnya memicu `prepareStage3D` lagi (unload + cleanup).

## 5. Strategi rig & pool

- **Hero:** tiga rig dibuat sekali (`ensureHeroRigs`), hanya rig hero aktif yang `visible`; posisi/rotasi/anim (`idle, run, attack, heavy, ult, dash, hit, down, victory`) dihitung di `render()` dari state pemain.
- **Grunt:** pool per jenis `_gruntPools[kind]`. `acquireGruntRig(kind, variant % 3, { lod: 'low' })` mengambil rig dengan `userData.inUse === false` atau membuat baru; `releaseGruntRig` menyembunyikan dan memindahkannya ke `y = −500` (tanpa dispose sampai ganti stage). `addEnemy` di-override untuk memasang rig.
- **Bos:** satu rig aktif (`_bossRig`). `spawnBoss` menghamburkan grunt tersisa menjadi asap lalu `super.spawnBoss` + `attachBossRig`. Saat transisi fase, `triggerPhase2` memanggil `super.triggerPhase2(e)` lalu `attachBossRig(e)` lagi: rig lama di-dispose, rig baru (`raksasa`) dibuat.
- **Proyektil, pickup, destructible:** dibuat malas di `render()` dan disimpan di `Map` ber-key entitas; di-`dispose` saat entitas mati/kedaluwarsa.
- **Stage:** `clearStage3D()` + `world3d.unload()` membuang geometry/material/tekstur stage sebelumnya; material ink bersama tidak ikut di-dispose (`disposeObject`).

## 6. Pemetaan adapter FX (2D `addFx` → 3D)

`Game3D.addFx(fx)` menerjemahkan tipe FX simulasi 2D. `pillar` dan `laser` tetap diteruskan ke `super.addFx` karena membawa logika hazard (damage/timing).

| Tipe 2D | Tujuan 3D | Catatan |
| --- | --- | --- |
| `pillar`, `laser` | `super.addFx` + `combatFx3.pillar` / `combatFx3.laser` | Sudut dikonversi `yawOf(angle)` |
| `zone` | `combatFx3.zone` | circle/sector/line, `dur` mengisi progres telegraf |
| `slash` | `combatFx3.slash` | `style` dipetakan: claw, spin, enemy, kick, heavy, switch→heavy, lainnya `slash` |
| `lineslash` | `combatFx3.lineslash` | `phoenix` → `heavy` |
| `ring` | `combatFx3.ring` | ekspansi r → maxR |
| `flash` | `combatFx3.flash` | kilatan crit/ultimate di ketinggian |
| `muzzle`, `spark`, `charge` | `combatFx3.flash` / `ring` kecil | `muzzle` sunArrow lebih besar |
| `puff` | `particles3.burst` tipe `smoke` | warna tinta/cokelat |
| `arrowRain` | `particles3.burst` tipe `rainarrow` | per titik jatuh, mendukung `delay` |
| `tiger`, `phoenix`, `tsunami`, `lightning` | `ultFx3.*` | spektakel ultimate |
| `ghost`, `ghostBoss` | — | sengaja dilewati di 3D |

Adapter lain: `spawnHitSparks` → burst `spark` (+ `flash` saat crit); `spawnBurst` (`dot/spark/bubble/ember/paper`) → `particles3.burst`; `spawnDust` → smoke; `addParticle` (`paper`/`debris`) → `particles3.burst`; `addFloater` → `overlay3.addFloater` (y dunia 108, z = y − 8, non-crit/non-spesial dilewati bila floater aktif > 24).

## 7. Catatan performa

- **Renderer:** `ACESFilmicToneMapping`, exposure 1,12 (game) / 1,14 (judul), `SRGBColorSpace`, tanpa `shadowMap` (bayangan pakai `blobShadow`). DPR dibatasi 1,75 (game), 1,5 (judul), 2 (overlay); `camera.near 5`, `far 8000`; tiap stage punya `Fog` sendiri.
- **Horde:** rig grunt memakai geometry ter-merge + vertex color yang di-cache dan `lod: 'low'` (tanpa outline). Pool menghindari alokasi/dispose saat tempur, tetapi **bukan** `InstancedMesh` — draw call naik seiring jumlah grunt hidup (±18–22 per rig). Pantau `window.__satria.game._perf` (`renderer.info.render.calls/triangles`) di tengah horde dan turunkan `maxAlive`/tambah LOD bila perlu.
- **Partikel & FX:** `ParticleSystem3D` berkapasitas tetap 1.400 (CPU pool + buffer GPU, tanpa alokasi per partikel); `CombatFX3D`, `UltimateFX3D`, `Markers3D` membuat mesh sekali/self-dispose dan dibuang per stage. `Markers3D.update` bebas alokasi.
- **Overlay:** `Overlay3D` memakai Canvas 2D terpisah (`#fx-canvas`) dengan `MAX_FLOATERS = 90`; `game3d.addFloater` membatasi kepadatan normal (≤ 24 floater aktif) dan memendekkan umur (≤ 0,72 dtk) agar tidak menutupi HUD/bos.
- **Lain-lain:** `dt` di-clamp 0,05 dtk di loop, `Game3D.update`, dan `Game.update`; `world3d` memakai RNG ber-seed (`mulberry32`) dan menggabungkan geometri statis; `dt`/waktu dipakai untuk animasi prosedural sehingga tidak ada update per-frame untuk objek dunia yang jauh.

## 8. Tips ekstensi

- **Hero baru:** tambah entri di `HEROES` + `HERO_ORDER` (`src/data.js`), lore & kutipan di `src/lore.js`; buat `src/three/models_hero_<id>.js` dengan API `{ group, height, update(anim, dt, time), dispose }` dan daftarkan di `models_heroes.js`; tambah ke `ensureHeroRigs()` di `game3d.js`; bila punya ultimate khas, tambah metode di `UltimateFX3D`, tipe FX baru di `game.js` + cabang `addFx`; pasang slot di `heroSlots` `title_scene.js` dan seni kartu di `src/art_heroes.js`; buat harness `tests/3d_<id>_test.mjs` + `_preview.html`.
- **Bos baru:** tambah def di `BOSSES` dan entri stage (`src/data.js`) + `BOSS_LORE` (`src/lore.js`); buat `models_boss_<kind>.js` (API `{ group, update(e, time, dt), dispose }`) dan daftarkan di `createBoss3D` (`models_bosses.js`); rig dipasang otomatis oleh `attachBossRig`. Untuk transformasi fase 2, ikuti pola `triggerPhase2` (ganti `e.kind` lalu `attachBossRig`). Bila punya weak point, tambahkan flag `exposed` ke data `markers3.update` di `game3d.js`.
- **Stage baru:** tambah def di `STAGES` (`src/data.js`: kuota, komposisi, `destructibles`, bos, musik) dan brief di `lore.js`; buat `src/three/world_stageN.js` yang mengembalikan `{ group, update(dt, time), dispose, fog: { color, near, far }, background }` dan daftarkan di `World3D.load`; tambah track di `audio.js`; perbarui asumsi "3 misi" di `game.js` (`sendStageEnd`: `stageId === 3`) dan `main3d.js` (`total` di `fillPauseStats`), lalu perluas `tests/e2e3d.mjs`.
