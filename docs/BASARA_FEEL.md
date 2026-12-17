# SATRIA AMUK 3D — Resep Rasa Basara (Game Feel Research + Audit)
> Riset + audit read-only `src/game.js`, `src/three/game3d.js`, `src/data.js`, `src/main3d.js`, `src/three/props3d.js`, `src/three/fx_*.js`. Tidak ada `src/` yang diubah. Nomor baris dicek dari kode saat ini, bisa bergeser kalau ada edit lain.
## 1. Resep rasa Basara (12 teknik + sumber)
| # | Teknik | Inti yang bikin juicy | Sumber |
|---|--------|----------------------|--------|
| 1 | **Hitstop berjenjang** | Freeze 2–5 frame utk light, 8–15 frame utk heavy/finisher; satu tabel per jenis serangan. | [Sakurai, Famitsu #490](https://sourcegaming.info/2015/11/11/thoughts-on-hitstop-sakurais-famitsu-column-vol-490-1/) · [gamedesign.gg/hit-stop](https://gamedesign.gg/glossary/hit-stop/) |
| 2 | **Jangan numpuk freeze di horde** | Musou memangkas hitstop di trash; pakai `max` bukan `sum`; freeze hanya saat ada target kena. | [Sakurai](https://sourcegaming.info/2015/11/11/thoughts-on-hitstop-sakurais-famitsu-column-vol-490-1/) · [gamedesign.gg](https://gamedesign.gg/glossary/hit-stop/) |
| 3 | **Kamera: shake pendek + FOV kick + recoil** | Shake 80–150 ms lalu decay; FOV punch 2–6°; recoil searah pukulan. | [MEKAI](https://mekaigames.com/devlog/game-feel-juice-checklist) · [Song, Gamasutra 2005](https://gamedeveloper.com/audio/improving-the-combat-impact-of-action-games) |
| 4 | **Hitstop ≠ slow-mo** | Slow-mo khusus finisher/boss phase/kill besar (0.22–0.4×, 0.2–0.9 s). | [Sakurai](https://sourcegaming.info/2015/11/11/thoughts-on-hitstop-sakurais-famitsu-column-vol-490-1/) · [arXiv 2208.06155](https://arxiv.org/html/2208.06155v3) |
| 5 | **3 fitur terkuat: hitstop, sound coherence, camera** | Studi 16 game action: kurang salah satu → impact feel rusak. | [arXiv 2208.06155](https://arxiv.org/html/2208.06155v3) |
| 6 | **Knockback + launch arc + tumble** | Musuh terlempar parabola, berputar, mental saat mendarat; makin berat makin tinggi. | [MEKAI](https://mekaigames.com/devlog/game-feel-juice-checklist) · [TVTropes Basara X](https://tvtropes.org/pmwiki/pmwiki.php/YMMV/SengokuBasaraX) |
| 7 | **Cancel = DNA Basara** | Basara 4: "every character can generally cancel any one of the hits"; Keiji infinite combo lewat cancel. | [Wikipedia: Sengoku Basara 4](https://en.wikipedia.org/wiki/Sengoku_Basara_4) · [Basara 3 Guide](https://sengokubasara.fandom.com/wiki/Sengoku_Basara_3/Character_Guide) |
| 8 | **Anticipation + squash & stretch** | Wind-up singkat, squash saat ancang-ancang, stretch saat lepas, balik idle cepat. | [MEKAI](https://mekaigames.com/devlog/game-feel-juice-checklist) |
| 9 | **Afterimage / weapon trail + impact frame** | Jejak gerakan (dash, heavy, ult) + 1 frame flash/ring di titik kontak. | [Song 2005](https://gamedeveloper.com/audio/improving-the-combat-impact-of-action-games) |
| 10 | **Audio berlapis** | Transien tajam + body + sub-bass, pitch ±7%, volume ikut damage, sinkron visual. | [arXiv 2208.06155](https://arxiv.org/html/2208.06155v3) · [MEKAI](https://mekaigames.com/devlog/game-feel-juice-checklist) |
| 11 | **Layar gelap + karakter/partikel menyala** | Dynasty Warriors menggelapkan layar sebelum special move (cut-in Basara = versi ramai). | [Song 2005](https://gamedeveloper.com/audio/improving-the-combat-impact-of-action-games) |
| 12 | **Slow-mo + freeze di finisher/multi-kill** | Momen terbesar dikunci slow-mo, zoom, flash layar, bunyi besar; efek di-layer bertahap. | [Juice it or lose it](https://www.youtube.com/watch?v=Fy0aCDmgnxg) · [MEKAI](https://mekaigames.com/devlog/game-feel-juice-checklist) |
## 2. Audit kita sekarang
**Sudah bagus (pertahankan):**
- **Hitstop global** (`Game.update` 213–222): sim beku, `rawDt` jalan → kamera & shake hidup saat freeze; `triggerHitstop` pakai `max` (405). Nilai `data.js`: light 0.02–0.045 (29–171), heavy 0.05–0.075, finisher light-4 0.075, ult tick 0.04–0.06, final 0.09–0.11; block 0.02; switch 0.055; boss phase2 0.18; boss mati 0.16.
- **Slow-mo**: ult start 0.55 s @0.32 (`tryUlt` 949), ult final 0.36 @0.4 (1004), phase2 0.85 @0.3 (1809), boss mati 1.65 @0.22 (1837), hero tumbang 0.62 @0.3 (1113); enrage tanpa slow-mo (1277–1285).
- **Kamera** (378–405, `updateCam3` 419–443): shake decay 52/s (cap 34), punch decay 0.32/s (cap 0.11); 3D: shake ×2.0/×1.6/×1.3 px, FOV = 47×(1+punch) → punch 0.085 hanya +4°, punch 0.006 nyaris nol.
- **Cut-in, callout, kill**: `#ult-cutin` (onUlt 680–683), `#boss-cutin` saat spawn & phase2 (651–657), combo callout (673), tier `lore.js` 292–299 = 25/60/120/220/350; kill quips cuma teks (673–678).
- **Switch** (`performSwitch` 717–746): 2 ring + flash 130 + burst 26 + AoE 72 dmg/launch 150/hitstop 0.055 + shake 10 + punch 0.035 + flash 0.22 + hitstop 0.035. **Ult** (`executeUltTick` 973–1006): shake final 22 / circle 8 / line 11, punch final 0.085 / lain 0.025, flash 0.55 + slow-mo di final; visual di `spawnUltVisuals` 1008–1072.
- **Launch & spark**: 1294–1298 → `vz = hit.launch`, g 2000, drag kb 1.8, tumble 11 rad/s (1932–1944); mendarat = dust 2 + `hit2` vol 0.22. `game3d.spawnHitSparks` 330–334 → spark 7 heavy / 5 light, crit +5 & flash r 62 life 0.16; destructible malah punya halo putih + wobble (`props3d.js` 971–1027).
- **Cancel**: light chain mulai `cancel` (≈0.5×dur, 45 ms setelah hit), heavy-blend di `cancel*0.65` (639); heavy→light mulai `sd.cancel` (0.38–0.42); dash (643) & switch (618–622) membatalkan attack kapan pun; buffer 0.32 s.
**Bolong / fall short:**
1. **Clamp 0.085** (1256) memotong hitstop final 0.09–0.11; **crit tanpa bonus hitstop**; durasi tidak dikuantisasi ke frame 60 Hz.
2. **`executeUltTick` dobel & buta**: fallback 0.045 (978) vs 0.03 (1002); shake/punch/hitstop tetap dipicu walau `targets` kosong — `fireAttackHit` (842, 858, 863) juga whiff-shake.
3. **`this.flash` tidak pernah dirender di 3D**: di-set di switch/ult final/phase2/killBoss/downActiveHero (744, 1004, 1809, 1837, 1113) tapi `game3d.js`/`overlay3d.js` tidak membacanya → "layar menyala" hilang total.
4. **Afterimage ghost mati di 3D**: `addGhost` (925–934) push `type:'ghost'` ke `this.fx` (digambar renderer 2D saja, 2840–2846); `game3d.addFx` 295–297 membuang `ghost`/`ghostBoss`. Dash (28 ms), heavy, ult (11 Hz), boss charge = tanpa jejak.
5. **FX tetap menua saat hitstop** (`update3D` 385–391 pakai `dt` penuh) → slash 0.22 s habis ~45% selama freeze 0.1 s; impact frame tak pernah tertahan.
6. **Musuh 3D tak berkedip/squash & audio 1 lapis**: `hitFlash` cuma dipakai boss untuk goyang 2 px (483); rig musuh tidak membacanya (grep = 0); heavy non-crit tanpa flash sprite; hit (1255) & kill (1331) cuma 1 `audio.sfx`.
7. **Kill datar**: `killEnemy` 1315–1337 tanpa shake/freeze/flash/multi-kill; burst 16 partikel.
8. **Launch rendah**: `vz` 380 → puncak `380²/4000 ≈ 36 px` (grunt ~76 px); landing dust 2, tanpa bunyi badan.
9. **Kamera minim**: tak ada FOV kick terpisah, roll, recoil, atau zoom-out phase2; `addShake(5)` cuma 10 px hilang dalam 0.1 s.
10. **Tak ada cut-in/flash ganti hero** (`onSwitch` 684–688 hanya toast forced), punch switch cuma 0.035; **combo** hanya 6 tier tanpa pulse tiap 50 & tier-up tanpa zoom/flash; **rig hero tanpa squash-stretch**/stretch dash.
## 3. Tuning cepat (prioritas) — total < 20 menit
### P0 — kerjakan dulu (dampak terbesar, risiko kecil)
**A. Hitstop berjenjang + anti-glue** — `src/game.js` 405, 1256, 978, 1002; `src/game3d.js` 330–334.
```js
triggerHitstop(seconds) { const q = Math.round(Math.max(0, seconds) * 60) / 60; this.hitstop = Math.max(this.hitstop, q); } // 405: kuantisasi 60 Hz
// 1256: light 0.025–0.033 | heavy 0.058–0.075 | finisher 0.09–0.10 | crit +0.017 | heavy +0.012 | crowd>2 +0.008
this.triggerHitstop(Math.min(0.12, (hit.hitstop || 0.025) + (crit ? 0.017 : 0) + (isHeavy ? 0.012 : 0) + ((meta.crowd || 0) > 2 ? 0.008 : 0)));
```
- Kirim `crowd: targets.length` di meta `applyPlayerHit` pada `executeUltTick` (992) & `fireAttackHit` (840, 856, 862).
- `executeUltTick`: fallback 978 → `tick.hitstop || 0.033`; baris 1002 → `if (tick.fx === 'final' || n > 0) this.triggerHitstop(tick.fx === 'final' ? 0.10 : (tick.hitstop || 0.033));` (`n = targets.length`). `fireAttackHit`: bungkus shake/punch dengan `if (targets.length)` + tambah `Math.min(6, targets.length * 0.7)` ke shake.
- Tier final: Kenari light 0.02 → 0.025 (`data.js` 84, 91); finisher 0.09–0.10; block 0.033; switch 0.067; trash non-heavy non-crit cap 0.033.
**B. Bekukan FX saat hitstop + hidupkan screen flash** — `src/three/game3d.js` 385–391; `src/main3d.js` ~808; `index.html` + `src/style.css`.
```js
const fxDt = this.hitstop > 0 ? dt * 0.12 : dt;   // game3d.js 385: particles3/combatFx3/ultFx pakai fxDt; overlay, world3, kamera tetap dt
const fe = document.getElementById('fx-flash'); if (fe) fe.style.opacity = (Math.min(1, game.flash || 0) * 0.8).toFixed(2); // main3d updateHud ~808 (setelah hit-vignette)
```
CSS `#fx-flash{position:absolute;inset:0;pointer-events:none;z-index:3;opacity:0;background:radial-gradient(circle at 50% 45%,#fff 0%,#ffe9a8 35%,rgba(255,180,60,0) 72%);mix-blend-mode:screen}`. `flash` decay 2.6/s → 0.26 ≈ 0.2 s, 0.8 ≈ 0.3 s.
**C. Flash + squash musuh tiap hit, spark lebih gemuk** — `src/three/game3d.js` 330–334, 483, 489–490.
```js
if (this.combatFx3) this.combatFx3.flash({ x, y: crit ? 74 : 58, z: y + 18, r: crit ? 62 : 34, color: crit ? 0xffe27a : cnum(color, 0xffd24a), life: crit ? 0.16 : 0.09 }); // spawnHitSparks 330–334: flash selalu
const hf = clamp(e.hitFlash || 0, 0, 1); g.scale.set(sc * (1 + 0.14 * hf), sc * (1 - 0.12 * hf), sc * (1 + 0.14 * hf)); // render grunt 489–490, setelah const sc
// boss 483: jitter 2 → 3.5 px + g.scale.setScalar(1 + 0.035 * (e.hitFlash || 0));
```
**D. Afterimage 3D + dash berasa** — `src/game.js` 889–923; `src/three/game3d.js` (timpa `addGhost`, update di `update3D`).
```js
addGhost(p, state) { // Game3D: clone rig hero, material additive, pool maks 4, fade opacity 0.38*(1 - t/life), life 0.3 ult / 0.2 lainnya
  this._ghosts3 = this._ghosts3 || []; const src = this.heroRigs[this.activeId]; if (!src) return;
  if (this._ghosts3.length >= 4) { const o = this._ghosts3.shift(); this.scene.remove(o.obj); o.mats.forEach((m) => m.dispose()); }
  const ghost = src.group.clone(true), mats = [];
  ghost.traverse((n) => { if (n.isMesh) { const m = new THREE.MeshBasicMaterial({ color: cnum(HEROES[this.activeId].glow), transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false }); n.material = m; mats.push(m); } });
  ghost.position.set(p.x, state === 'ult' ? 9 : 0, p.y); ghost.rotation.y = yawOf(p.facing); ghost.visible = true; this.scene.add(ghost);
  this._ghosts3.push({ obj: ghost, t: 0, life: state === 'ult' ? 0.3 : 0.2, mats });
} // update3D: g.t += dt; mats.opacity = 0.38 * Math.max(0, 1 - g.t / g.life); saat habis → scene.remove + dispose + buang dari array
```
`tryDash` 905–906: tambah `this.addShake(2.5); this.punchZoom(0.018);` + `spawnDust(p.x, p.y, 7)`; `updateDash` 921 interval ghost 0.028 → 0.04. (Alternatif hemat: burst ember 5 + flash r 40.)
**E. Launch & tumble lebih berat + landing impact** — `src/game.js` 1294–1298, 1932–1944.
```js
e.vz = hit.launch * 1.35;                                    // 1295: 380 → 513, puncak ~80 px dengan g 1650
e.vz -= 1650 * dt; e.tumble += dt * 14 * e.tumbleDir;        // 1933
// 1938–1940 saat mendarat: ganti spawnDust(e.x, e.y, 2) dengan:
this.spawnDust(e.x, e.y, 6); this.addFx({ type: 'ring', x: e.x, y: e.y, r: 8, maxR: 54, t: 0, life: 0.22, color: '#e9d8b8', width: 4 });
if (Math.hypot(e.x - p.x, e.y - p.y) < 260) this.addShake(1.8); audio.sfx('hit2', { volume: 0.34, pitch: 0.7 });
```
**F. Kill flash & multi-kill slow-mo** — `src/game.js` 1315–1337 (+ hook di `src/main3d.js`).
```js
this.addFx({ type: 'flash', x: e.x, y: e.y - 30, r: 46, t: 0, life: 0.12, color: '#ffe27a' }); this.addShake(2.5); // killEnemy setelah spawnBurst 1326
if (this.time - (this._killWinT ?? -9) > 0.42) { this._killWinT = this.time; this._killN = 0; }
if (++this._killN >= 3) { this._killWinT = -9; this._killN = 0;
  this.triggerSlowmo(0.24, 0.34); this.punchZoom(0.03); this.addShake(7); this.flash = Math.max(this.flash, 0.24);
  this.addFx({ type: 'ring', x: this.player.x, y: this.player.y, r: 40, maxR: 270, t: 0, life: 0.32, color: '#ffd24a', width: 10 });
  audio.sfx('rankUp', { volume: 0.55 }); audio.sfx('gong', { volume: 0.3 });
  if (this.hooks.onKillStreak) this.hooks.onKillStreak({ combo: this.combo }); }
// main3d.js hooks: onKillStreak({ combo }) { showComboCallout(`BONCOS ${combo}!`); } — single kill sengaja tanpa hitstop (anti-glue)
```
### P1 — 10 menit berikutnya
**G. Kamera: FOV kick, roll, recoil, multiplier shake** — `src/game.js` 378–405; `src/three/game3d.js` 434–442.
- `game.js`: tambah `fovKick(n) { this.cam.fovKick = Math.min(9, Math.max(this.cam.fovKick || 0, n)); }`; di `updateCamera` 389–390 ganti decay punch `0.32 → 0.5`, tambah `this.cam.fovKick = Math.max(0, (this.cam.fovKick || 0) - rawDt * 38); this.cam.kickX = (this.cam.kickX || 0) * Math.exp(-rawDt * 16); this.cam.kickZ = (this.cam.kickZ || 0) * Math.exp(-rawDt * 16);` (punch 0.07 habis 0.14 s; fovKick 6 habis 0.16 s).
- `game3d.updateCam3` 434–442: `sx` ×2.8, `sy` ×2.1, `sz` ×1.5; posisi X `+ (this.cam.kickX || 0)`, Z `+ (this.cam.kickZ || 0)`; setelah `lookAt`: `this.camera.rotation.z += -sx * 0.0009;`; `const fov = 47 * zoom + (this.cam.fovKick || 0);`.
- Pemicu: heavy `fovKick(2.2)`, crit `fovKick(1.5)`, finisher `fovKick(4)`, dash `fovKick(3)`, ult tick `fovKick(2.5)`, ult final `fovKick(6)`, switch `fovKick(5)`, phase2 `fovKick(9)`, killBoss `fovKick(8)`; recoil di `applyPlayerHit`: `this.cam.kickX = -meta.dirX * (isHeavy || crit ? 18 : 6); this.cam.kickZ = -meta.dirY * (isHeavy || crit ? 18 : 6);`.
**H. Cut-in flash ganti hero** — `src/game.js` 744; `src/main3d.js` 684–688 (`onSwitch`); `src/style.css` dekat `.cutin`.
- `performSwitch`: `punchZoom(0.055)` (dari 0.035), `addShake(12)`, `hitstop 0.055 → 0.067`, tambah `this.addFx({ type: 'flash', x: p.x, y: p.y - 40, r: 190, t: 0, life: 0.24, color: def.glow }); this.fovKick(5);`.
- `onSwitch`: set `#fx-flash` background radial `def.glow`, retrigger class `.switch-burst` (0.22 s, repeating-linear-gradient diagonal), lalu `showComboCallout(`${(HERO_LORE[next]?.name || next).toUpperCase()} MASUK!`)`.
**I. Combo milestone tiap 50 + tier-up lebih berasa** — `src/game.js` 356–372; `src/main3d.js` 673.
```js
if (this.combo > 0 && this.combo % 50 === 0) { this.punchZoom(0.015); this.addShake(2.5); this.flash = Math.max(this.flash, 0.12); // addCombo, setelah tier-up (370)
  audio.sfx('rankUp', { volume: 0.42, pitch: 1 + Math.min(0.5, this.combo / 1000) }); if (this.hooks.onComboMilestone) this.hooks.onComboMilestone({ combo: this.combo }); }
// tier-up (369): tambah this.punchZoom(0.03); this.flash = Math.max(this.flash, 0.18);
// main3d: onComboMilestone({ combo }) { const el = $('combo-callout'); el.classList.remove('show'); void el.offsetWidth; showComboCallout(`${combo} HIT!`); }
```
**J. Audio berlapis** — `src/game.js` 1255, 1004, 1331; cek `src/audio.js` ~1019 (`THR_GROUP`/`THR_GATE`).
```js
if (isHeavy || crit) audio.sfx('hitHeavy', { volume: 0.4, pitch: crit ? 0.82 : 0.9 });   // 1255 body/sub layer
if (crit) audio.sfx('crit', { volume: 0.34, pitch: 1.14 });                                 // transient layer
// 1004 ult final: audio.sfx('explosion', { volume: 0.5, pitch: 0.8 });  |  1331 kill: audio.sfx('crit', { volume: 0.22, pitch: rand(0.8, 1.15) });
```
Kalau `hitHeavy`/`hit1` berbagi grup throttle `hit` dan saling mute, pisahkan grup atau turunkan gate ke 35 ms.
**K. Rig hero squash-stretch + heavy cancel lebih awal** — `src/three/game3d.js` 450–472; `src/data.js` 45, 105, 159.
```js
let sy = 1, sxz = 1, sz = 1; // game3d.render, setelah rig.update (467)
if (p.attack) { const sd = p.attack.stepDef, a = clamp(p.attack.t / sd.dur, 0, 1), ht = ((sd.hits && sd.hits[0] && sd.hits[0].t) || 0.1) / sd.dur;
  if (a < ht) { const k = Math.sin(Math.PI * a / ht); sy = 1 - 0.08 * k; sxz = 1 + 0.06 * k; }                                   // ancang-ancang: squash
  else { const k = Math.exp(-(a - ht) * 14); sy = 1 - 0.04 * k; sz = 1 + 0.12 * k * (p.attack.kind === 'heavy' ? 1.3 : 1); } } // lepas: stretch
else if (p.dash) { const k = Math.sin(Math.PI * clamp(p.dash.t / p.dash.dur, 0, 1)); sy = 1 - 0.05 * k; sz = 1 + 0.18 * k; }
else if (p.ult) { sy = 1 + 0.03 * Math.sin(t * 18); }
rig.group.scale.set(sxz, sy, sz);
```
`data.js`: heavy `cancel` Lodaya 0.42→0.36, Kenari 0.38→0.32, Baruna 0.40→0.34 (mulai tepat setelah hit terakhir). Light→heavy `cancel*0.65` (639) sudah pas; dash-cancel & switch-cancel (643, 618–622) sudah bebas — jangan dikunci.
### P2 — polish kalau masih ada waktu
- **L. Ult & boss**: `tryUlt` 951 → `punchZoom(0.085)` + `this.fovKick(7)`; `executeUltTick` 1000 → shake non-final `+ Math.min(8, n * 0.8)`; `triggerPhase2` 1809 → `this.fovKick(9)`; `killBoss` 1837 → `this.fovKick(8)`.
- **M. Boss enrage** 1277–1285: tambah `this.triggerSlowmo(0.16, 0.45); this.flash = Math.max(this.flash, 0.3);`.
- **N. Halo hit flash musuh** (opsional, tiru `props3d.js` 971–1027): satu additive sprite putih per rig musuh, opacity = `e.hitFlash`.
## 4. QA feel checklist (10 item, verifikasi di live)
1. [ ] Light 1–3 nendang tapi tidak lengket: tiap hit = 2 frame beku (60 Hz), combo 4 langkah masuk < 1.6 s; tidak stutter di kerumunan 8+ musuh (hitstop `max`).
2. [ ] Finisher light ke-4 & heavy: beku ~5–6 frame, kamera kick (FOV + roll) balik < 0.2 s; tidak ada double-freeze aneh di ult.
3. [ ] Crit: angka emas `!`, flash lebih besar, suara rendah + transien tajam; heavy/crit memicu getaran kamera jelas di 1280×720.
4. [ ] Tiap musuh yang kena berkedip/nyala + squash sekejap; boss bergetar & sedikit membesar saat `hitFlash > 0`.
5. [ ] Dash: afterimage terlihat (2–3 siluet), dust, FOV kick, dan bisa cancel ke attack tanpa kehilangan input (buffer 0.32 s).
6. [ ] Heavy/finisher melempar musuh: puncak ≥ 1× tinggi grunt, berputar, mendarat dengan dust ring + bunyi badan + shake kecil; bisa di-juggle.
7. [ ] Kill: flash + shake kecil; 3 kill dalam < 0.45 s memicu slow-mo 0.24 s + ring emas + callout; membantai 20 musuh tidak memicu slow-mo beruntun.
8. [ ] Screen flash (`#fx-flash`) terlihat saat ult final, switch, phase2, boss mati, hero tumbang — ≤ 0.35 s, HUD tetap terbaca, layar tidak putih total.
9. [ ] Ganti hero: kilat warna hero + banner nama + FOV kick + ring; cooldown 1.05 s tetap menolak spam dengan toast; cut-in ult & boss ≤ 0.8 s, kamera balik ≤ 0.5 s.
10. [ ] Combo: tiap 50 hit ada pulse callout + suara; tier 25/60/120/220/350 memicu zoom + flash; fps tetap ≥ 55 saat 30+ partikel & 4 ghost aktif (cek `renderer.info.render.calls`).
