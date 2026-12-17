# SATRIA AMUK 3D — LIVE QA REPORT

- **URL:** https://satria-amuk.plupin.com/
- **Run:** 2026-12-17 11:36:06–11:38:12 WIB (desktop 1440×900 DPR1 + mobile 390×844 DPR2, headless Chromium via `tests/browser.mjs`)
- **Script:** `tests/qa3d_live.mjs` (raw data: `tests/out/qa3d_live_results.json`, log: `tests/out/qa3d_live_run.log`, 40 screenshots in `tests/out/qa_live_*.png`)
- **Bundle actually tested:** `assets/index-BAf-b2L8.js` (verified in recon immediately before the run; live HTML at run time used the pre-11:39 bundle)
- **⚠ Deploy timing caveat:** while this QA was running, the live site was redeployed at **11:39:08 WIB** to `assets/index-CckZpNxR.js` (new `game.js` / `game3d.js` / `main3d.js` / `visual polish` commits + `#fx-canvas` / `#fx-flash`). **The new bundle was NOT re-tested** because the deadline hit. Findings below are for `index-BAf-b2L8.js`; the one confirmed code bug below still exists in current `src/main3d.js`.

---

## 1. Verdict / Checklist

| Area | Result | Evidence |
|---|---|---|
| 1. Title load, `window.__satria`, zero console/page errors, 3D title (title3, 3 hero rigs, WebGL non-empty) | **PASS** | `qa_live_title.png`; 3 rigs in scene; canvas 88/100 sample pixels non-empty, 112 colors |
| 2. MULAI OPERASI → story → skip → select each hero card (exactly one `.selected`, `app.selectedHero` matches) → Lodaya → brief → GEBRAK → stage 1 | **PASS** | `qa_live_select_baruna.png`, `qa_live_brief.png`, `qa_live_gameplay.png` |
| 3. Real keyboard play (W/A/S/D, J×8 combo, K heavy, Space dash, Q ult with cut-in & mid-cast, switch 2 Kenari + J×6 + K, switch 3 Baruna + J×6 + K) | **PASS** | `qa_live_lodaya_combo.png`, `qa_live_lodaya_heavy.png`, `qa_live_lodaya_ult_cutin.png`, `qa_live_lodaya_ult_mid.png`, `qa_live_lodaya_ult_mid2.png`, `qa_live_kenari_fight.png`, `qa_live_baruna_fight.png` |
| 3b. HUD updates (hp text/fill, musou bar/label/full, timer, score, coins, objective, team cards active/down/state/hp) | **PASS** (see harness note) | Every sub-assertion passed; the only emitted HUD failure was an inverted assertion in the QA script (boss bar expected hidden while no boss) |
| 4. Pause (Escape) modal, frozen timer, stats, resume | **PASS** | `qa_live_pause.png`; time frozen at 20.598s, resumed 21.115s |
| 4a. Boss 1 Preman Pasar spawn/rig/attacks (whirl, swipe) → upgrade → brief 2 | **PASS** | `qa_live_boss1.png`, `qa_live_boss1_attack.png`, `qa_live_upgrade.png` |
| 4b. Stage 2 Taipan spawn/rig/attacks (cannon, goldRain) → upgrade → brief 3 | **PASS** | `qa_live_stage2_start.png`, `qa_live_boss2.png`, `qa_live_boss2_attack.png` |
| 4c. Stage 3 Koruptor phase 1 → transformation cut-in → Raksasa phase 2 (`boss.rig` exists, height 320, visible/in scene/on-screen, valid after 2.8s, attacks) → ending | **PASS** | `qa_live_koruptor_p1.png`, `qa_live_koruptor_transform.png`, `qa_live_raksasa_p2_spawn.png`, `qa_live_raksasa_p2.png`, `qa_live_raksasa_p2_attack.png`, `qa_live_ending.png` |
| 5. LANGSUNG BOSS (Kenari) → forced defeat of all 3 heroes → defeat screen with COBA LAGI & MENU UTAMA → retry | **PASS with 1 bug** | Defeat screen and retry loop work (`qa_live_defeat.png`, `qa_live_retry.png`), **but retry starts with Baruna, not selected Kenari** |
| 6. Mobile 390×844 DPR2: load, no errors, title usable, no horizontal overflow, CTA tap | **PASS** | `qa_live_mobile_title.png`, `qa_live_mobile_story.png`; `scrollWidth=390`, 0 offenders |
| 7. Perf numbers captured (FPS, frame time, draw calls, tris, renderer.info) | **PASS** | See §3 |
| Console errors / warnings / pageerrors / HTTP failures / crashes (desktop + mobile) | **PASS: 0 / 0 / 0 / 0 / 0** | Full run log + JSON |

Automated counter from script: **82 checks, 74 pass, 8 fail** — **7 of those 8 failures are QA-script false positives**, 1 is a real bug:
- 6 × HUD checks failed only on `boss bar hidden while boss spawned` → assertion was inverted in the script (no boss existed yet; boss bar correctly hidden). No actual HUD mismatch was reported.
- `stage1-start` and `switch-2-kenari` checked rig `.visible` on a single frame while the invulnerability blink (`invuln > 0`) makes the active rig flicker off for some frames. Screenshots and subsequent frames show the correct rig active; all other rigs hidden. Harness artifact.
- 1 × real failure: `retry-works` — selected hero not preserved (see §2.1).

---

## 2. Bugs / anomalies observed

### 2.1 [REAL — still present in current `src/main3d.js`] COBA LAGI restarts with the last auto-switched hero instead of the hero selected for the run
- **Severity:** Medium-low (user-visible state mismatch; gameplay continues).
- **Repro (verified live):**
  1. From title choose **LANGSUNG BOSS** → select **KENARI** → `GASKEUN! LAWAN KORUPTOR`.
  2. Lose all 3 heroes (in QA: set team HP low, `game.damagePlayer(9999, ...)` through Kenari → Lodaya → Baruna; defeat screen appears).
  3. Click **COBA LAGI**.
  4. **Expected:** restart boss rush with the selected hero `kenari` (HUD KENARI). **Actual:** restart with `game.activeId === "baruna"`, `hud-hero-name === "BARUNA"`, HUD/rig show Baruna; `app.selectedHero` is still `kenari`. Team is fully healed (680/500/570), kills reset to 0, boss respawns — retry logic otherwise works.
- **Evidence:** `tests/out/qa_live_defeat.png`, `tests/out/qa_live_retry.png`, `tests/out/qa3d_live_results.json` → `metrics.defeatTrace`, `metrics.retry`.
- **Likely cause:** `btn-end-next` non-victory path in `src/main3d.js` (≈ lines 1020–1036) calls `game.startStage(stageId, { bossRush, healMode: 'full' })` without resetting `activeId` to `app.selectedHero` / calling `startRun`. Same flaw applies to campaign defeat retry.
- **Exact failing check text:** `FAIL [5_defeat_retry] retry-works — screen=game gs=playing hero=baruna bossRush=true alive={"lodaya":true,"kenari":true,"baruna":true} hp={"lodaya":"680/680","kenari":"500/500","baruna":"570/570"} kills=0 hudName=BARUNA hudHidden=false`.

### 2.2 [Observed on tested bundle `BAf-b2L8`; likely addressed in new `CckZpNxR` — verify] Dozens of underlings remain visible around Koruptor P1 and Raksasa P2
- **Severity:** Medium if still present (visual clutter/readability during the final boss; no console errors; fight still completes).
- **Observed:** After forcing quota kills and waiting for the boss intro, `qa_live_koruptor_p1.png` shows ~30+ tikus/perisai/penjarah surrounding Sang Koruptor instead of a clear duel arena. After triggering phase 2 and waiting for Raksasa idle, `qa_live_raksasa_p2_spawn.png`, `qa_live_raksasa_p2.png`, and `qa_live_raksasa_p2_attack.png` still show the same large horde around the giant. (In the tested bundle, boss spawn did not appear to scatter/clear existing adds.)
- **Current source check (read-only):** current `src/three/game3d.js::spawnBoss()` now marks all non-boss enemies dead with smoke, and `src/game.js::triggerPhase2()` calls `clearAdds(true)`. This is likely the fix, but because live switched to `index-CckZpNxR.js` at 11:39:08 after this run ended, **it has not been verified on the live URL**.
- **QA script gap:** the run did not assert `aliveEnemies === 0` at boss intro / phase 2; add that assertion on re-test.

### 2.3 Console / page errors / warnings
- **None.** `console.error = 0`, `console.warning = 0`, `pageerror = 0`, `requestfailed = 0`, HTTP ≥400 = 0, crashes = 0 across both desktop and mobile sessions on `index-BAf-b2L8.js`. (This includes title, stage 1 horde + ult, all 3 heroes, pause, all 3 bosses, Raksasa transformation, ending, boss rush defeat, retry and mobile.)
- Exact error text to report: **none observed**.
- No `THREE.*` warnings, no WebGL warnings, no audio warnings.

---

## 3. Performance (desktop 1440×900, stage-1 fight, rAF window 3.18 s)

| Metric | Value |
|---|---|
| rAF frames / elapsed | 192 frames / 3183 ms |
| **FPS** | **60.0 fps** (avg frame **16.67 ms**, max frame **16.8 ms**) |
| `game._perf` draw calls during window | **avg 1,213.3**, max **1,290**, min **1,139** |
| `game._perf` triangles during window | **avg 695,412**, max **719,614**, min **647,108** |
| Renderer snapshot at end of window | calls **1,188**, triangles **704,054**, geometries **266**, textures **45**, programs **39** |
| Title 3D (`title3.renderer`) | calls **538**, tris **139,350**; 88/100 sampled pixels non-empty, 112 colors |
| Gameplay canvas initial sample | 240/240 sampled pixels non-empty, 86 colors, calls **1,093**, tris **596,160** |
| Mobile title 3D (390×844 DPR2 → buffer 585×1266) | 220/240 non-empty, 115 colors; FPS not measured on mobile |
| Page viewport | 1440×900 DPR1; mobile 390×844 DPR2 exact (`innerW=390, innerH=844, dpr=2`) |

Note: 60 fps headless says little about mid-range phones; the ~1.2k draw calls / ~0.7M tris per frame is heavy and worth watching for mobile gameplay.

---

## 4. Detailed PASS evidence (selected)

- **Title (1440×900):** `screen=title`, `title3` has `{renderer, scene, camera, meta, heroes, baseFov}`, heroes `lodaya/kenari/baruna` each with group in scene + update(); canvas 1440×900; buttons MULAI OPERASI (452×87 at 60,560), LANGSUNG BOSS, CARA BERMAIN, KREDIT visible. Screenshot `qa_live_title.png`.
- **Story/Select/Brief:** story title `KOTA SERIBU JANJI`; each hero card click yields `app.selectedHero=<id>` and exactly one `.hero-card.selected`; select label transition verified; brief `PASAR REBUTAN`, objective `Gebrak 120 Tikus Berdasi lalu habisi Preman Pasar`, 3 tips, button `GEBRAK!`.
- **Keyboard/combat:**
  - WASD movement: `KeyW dy=-121`, `KeyA dx=-86`, `KeyS dy=+88`, `KeyD dx=+82` (all `moving=true`).
  - Lodaya J×8: attacks light#0→#1→#2 chained, max combo 23, score 0→519, kills 14 (hits registered on horde).
  - Heavy K: `attackKind=heavy`, `heavyCd=0.92`.
  - Dash Space (holding D): `dash=true`, `dashCharges 1→0`, `invuln=0.22`, x moved 845→1053.
  - Musou grant 100 → HUD full (`musou-fill 100%`, `.full`, `.ready`, label `SIAP NGAMUK! [Q]`) → Q: `p.ult=true`, `ultsUsed=1`, cut-in `.show` with `LODAYA NGAMUK!`; after completion `p.ult=false`, kills 23→75, score 3,043, musou 1. Mid-cast screenshots show tiger/claw FX and final explosion.
  - Switch 2 → `activeId=kenari`, HUD KENARI, team card 2 AKTIF; J×6 + K: score 3,043→3,147, kills 75→78, projectiles 4. Switch 3 → `activeId=baruna`, HUD BARUNA, card 3 AKTIF; J×6 + K: score 3,280→3,729, kills 80→98, musou 48→88.
- **Pause:** Escape → `paused=true, modal=pause`, title `JEDA DULU, BRO`, stats `MISI 01 / 03 · PASAR REBUTAN / TUMBANG 98 / SKOR 3.729`; timer frozen exactly during 500 ms; resume button clears modal/paused and time advances.
- **Bosses / ending:**
  - Boss 1: `PREMAN PASAR`, kind `preman`, rig 132, hp 2600/2600, observed attacks `whirl`, `swipe`, player survived (Baruna 536/570). Defeat → upgrade 3 cards → brief stage 2.
  - Boss 2: `TAIPAN`, kind `taipan`, rig 142, hp 4500/4500, attacks `cannon`, `goldRain`. Defeat → upgrade 3 cards → brief stage 3.
  - Boss 3: `SANG KORUPTOR` phase 1 rig 172, hp 5400/5400, observed `gavel`. Phase 2 cut-in appeared (`.show`, kicker `FASE 2 · TRANSFORMASI`, name `RAKSASA KORUPSI`, title `Bapak Segala Anggaran`) and boss bar updated (`FASE 2`, `RAKSASA KORUPSI`).
  - **Raksasa check at first idle + 300 ms:** `boss.rig` exists, **`rig.height === 320`**, `group.visible=true`, `parent===scene`, `_bossRig===boss.rig`, `typeof rig.update==='function'`, scale [1,1,1], pos [1005.3, 0, 718.8]; NDC projections feet [-0.19,-0.16,0.99], mid [-0.20,0.21,0.99], top [-0.23,0.66,0.99] → all on-screen. Still exists/visible/height 320 after 2.8 s of fighting; observed `rain` attack.
  - Ending: `screen=end`, not `.defeat`; kicker `OPERASI SELESAI`, title `ES TEH UNTUK SEMUA`, rank `S / SATRIA SEJATI`, 6 stat tiles (WAKTU 00:51, SKOR 11.544, TUMBANG 101, COMBO MAKS 54 HIT, DUIT RAKYAT 7, DAMAGE DITERIMA 251), buttons `MENU UTAMA` and `MAINKAN LAGI`.
- **Defeat / retry:** after Kenari→Lodaya→Baruna down, `screen=end`, `.defeat`, kicker `OPERASI GAGAL`, title `TUMBANG DULU, BRO!`, `#end-rank` display none, 6 stat tiles, COBA LAGI (264×76 at 665,601) and MENU UTAMA (140×42 at 511,617) both visible/enabled. COBA LAGI → game playing, `bossRush=true`, all 3 alive, kills 0, HUD visible, boss respawns (SANG KORUPTOR intro) — only the hero mismatch in §2.1 is wrong.
- **Mobile (390×844 DPR2, `isMobile:true, hasTouch:true`):** 200 OK, title active, `innerW=390`, `dpr=2`, `scrollingElement.scrollWidth=390`, body=390, html=390, horizontal offenders=0; title3 with 3 heroes. Buttons: MULAI OPERASI 346×79 @ (22,457), LANGSUNG BOSS 346×61 @ (22,546), CARA BERMAIN 168×42 @ (22,619), KREDIT 168×42 @ (201,619), mute 61×44 @ (309,14) — all inside viewport with hit-test on top. Tap MULAI OPERASI → story `KOTA SERIBU JANJI`; `qa_live_mobile_story.png` (scrollW still 390). Zero console errors/warnings/pageerrors.

---

## 5. Top 5 prioritized fixes

1. **Fix retry hero state (real bug, confirmed live).** In `src/main3d.js` `btn-end-next` non-victory branch, reset `game.activeId` to `app.selectedHero` (and hero-specific rig/state) before `startStage`, or re-run a fresh `startRun` preserving current upgrade/stats handling; verify campaign and boss-rush retries when defeat happened after a hero auto-switch. Evidence `qa_live_retry.png` (HUD says BARUNA though KENARI was chosen).
2. **Re-test boss-arena add clearing on the current bundle.** `qa_live_koruptor_p1.png` and `qa_live_raksasa_p2*.png` from `index-BAf-b2L8.js` show a large horde surviving around Sang Koruptor and Raksasa; current source (`game3d.js::spawnBoss` + `game.js::triggerPhase2`) adds clearing, so assert `aliveEnemies === 0` at boss intro/phase-2 idle against `index-CckZpNxR.js` (or newer) before sign-off.
3. **Full smoke re-run on current `CckZpNxR` (or newer) bundle.** The live site redeployed at 11:39:08 after this run ended, adding the Basara-style feel hooks (`kickFov`, `#fx-flash`, `#fx-canvas`, kill-streak callouts, rig/FX polish). None of that was exercised on live yet; at minimum run `node tests/qa3d_live.mjs` once against the current deploy and scan for new console errors/warnings and FOV/flash visual defects.
4. **Performance budget for low-end/mobile.** Desktop stage-1 averages ~1,213 draw calls (max 1,290) and ~695k tris (max 720k) at 1440×900. Headless Chromium holds 60 fps, but mobile gameplay was not measured; if phones are a target, batch/merge static world & grunt materials, cut shadow/extra passes, or LOD grunts further, and run a mobile gameplay FPS pass.
5. **Fix QA harness assertions before the next run (test-only, not product).** In `tests/qa3d_live.mjs`: (a) `checkHud` boss-bar expectation is inverted (`if (!opts.allowBoss && h.bossBarHidden)` should be `!h.bossBarHidden`); (b) sample hero-rig visibility across several frames (or ignore invulnerability-blink frames) instead of a single frame; (c) add explicit `aliveEnemies` checks at each boss intro/phase-2 idle. This removes the 7 false failures and turns the horde observation into an automated assertion.

---

## 6. Artifacts

- Raw results: `tests/out/qa3d_live_results.json`
- Console log: `tests/out/qa3d_live_run.log`
- Key screenshots:
  - Title / mobile: `tests/out/qa_live_title.png`, `tests/out/qa_live_mobile_title.png`, `tests/out/qa_live_mobile_story.png`
  - Select/brief/gameplay: `qa_live_select_baruna.png`, `qa_live_brief.png`, `qa_live_gameplay.png`, `qa_live_lodaya_combo.png`, `qa_live_lodaya_heavy.png`, `qa_live_lodaya_ult_cutin.png`, `qa_live_lodaya_ult_mid.png`, `qa_live_lodaya_ult_mid2.png`, `qa_live_kenari_*.png`, `qa_live_baruna_*.png`, `qa_live_pause.png`
  - Bosses: `qa_live_boss1*.png`, `qa_live_upgrade.png`, `qa_live_stage2_start.png`, `qa_live_boss2*.png`, `qa_live_stage3_start.png`, `qa_live_koruptor_p1.png`, `qa_live_koruptor_transform.png`, `qa_live_raksasa_p2_spawn.png`, `qa_live_raksasa_p2.png`, `qa_live_raksasa_p2_attack.png`, `qa_live_raksasa_dying.png`, `qa_live_ending.png`
  - Defeat/retry: `qa_live_bossrush_select.png`, `qa_live_bossrush_start.png`, `qa_live_bossrush_boss.png`, `qa_live_defeat.png`, `qa_live_retry.png`
