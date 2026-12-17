// Mobile touch controls verification: tests/mobile_touch_test.mjs
// Serves tests/mobile_touch_preview.html on its own Vite port (5223) and exercises
// src/input.js virtual input + src/touch.js TouchControls under mobile emulation.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5223;
const URL = `http://localhost:${PORT}/tests/mobile_touch_preview.html`;
const OUT_DIR = path.join(ROOT, 'tests', 'out');
const SHOT = path.join(OUT_DIR, 'mobile_touch_preview.png');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
let failures = 0;
function check(cond, msg, extra) {
  const ok = !!cond;
  if (!ok) failures++;
  results.push({ ok, msg, extra });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}${extra !== undefined ? `  ${typeof extra === 'string' ? extra : JSON.stringify(extra)}` : ''}`);
}
const near = (a, b, eps = 0.02) => Math.abs(a - b) <= eps;

// ---------------------------------------------------------------- Vite server
const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--bypass-lock'], {
  cwd: ROOT,
  env: { ...process.env, E2E: '1' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let viteLog = '';
vite.stdout.on('data', (d) => { viteLog += String(d); });
vite.stderr.on('data', (d) => { viteLog += String(d); });

async function waitServer() {
  const t0 = Date.now();
  while (Date.now() - t0 < 25000) {
    try {
      const r = await fetch(URL);
      if (r.ok) return true;
    } catch (_) { /* retry */ }
    await sleep(250);
  }
  return false;
}

function attachErrorCollectors(page, errors) {
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
}

const consoleErrors = [];
let browser;

try {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const up = await waitServer();
  if (!up) throw new Error(`Vite did not start on ${PORT}.\n${viteLog.slice(-800)}`);
  console.log(`Vite ready on ${PORT}`);

  browser = await launch();

  // ============================================================ MOBILE CONTEXT
  const mobile = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const page = await mobile.newPage();
  attachErrorCollectors(page, consoleErrors);
  page.on('dialog', (d) => d.dismiss());
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__touchTest);
  await sleep(150);

  // ---------------------------------------------------------------- TEST 1: import/instantiate/DOM contract
  console.log('\n--- 1. Import, instantiate, DOM contract, isTouchCapable under mobile emulation ---');
  const t1 = await page.evaluate(() => {
    const t = window.__touchTest;
    const c = t.controls;
    const q = (s) => document.querySelector(s);
    const btns = [...document.querySelectorAll('.touch-actions .touch-btn')].map((b) => ({
      touch: b.dataset.touch,
      cls: b.className,
      glyph: b.querySelector('.touch-btn-glyph')?.textContent,
      label: b.querySelector('.touch-btn-label')?.textContent,
      aria: b.getAttribute('aria-label'),
      type: b.getAttribute('type'),
    }));
    return {
      isTouch: t.isTouchCapable(),
      active: c.active,
      stickActive: c.stickActive,
      containerActive: q('#touch-controls').classList.contains('active'),
      ariaHidden: q('#touch-controls').getAttribute('aria-hidden'),
      layer: !!q('#touch-controls .touch-layer'),
      stick: !!q('#touch-controls .touch-layer .touch-stick#touch-stick'),
      stickLabel: q('#touch-controls .touch-stick-label')?.textContent,
      stickAria: q('#touch-stick')?.getAttribute('aria-label'),
      base: !!q('#touch-stick .touch-stick-base'),
      knob: !!q('#touch-stick .touch-stick-knob'),
      actions: !!q('.touch-layer .touch-actions'),
      btns,
      nav: { maxTouchPoints: navigator.maxTouchPoints, coarse: matchMedia('(pointer: coarse)').matches, ua: navigator.userAgent },
    };
  });
  console.log('env:', JSON.stringify(t1.nav));
  check(t1.isTouch === true, 'isTouchCapable() is true under mobile emulation (844x390, hasTouch, isMobile)');
  check(t1.active === true && t1.containerActive === true && t1.ariaHidden === 'false', 'controls.active true, container .active + aria-hidden=false after setEnabled(true)');
  check(t1.layer && t1.stick && t1.base && t1.knob && t1.actions, 'DOM contract: .touch-layer > #touch-stick(.touch-stick-base+.touch-stick-knob) + .touch-actions');
  check(t1.stickLabel === 'GERAK' && t1.stickAria === 'Joystick gerak', 'stick label GERAK + aria-label "Joystick gerak"');
  check(t1.btns.length === 4 && t1.btns.map((b) => b.touch).join(',') === 'ult,heavy,dash,attack', 'four action buttons in order ult,heavy,dash,attack');
  check(
    t1.btns[0].glyph === 'Q' && t1.btns[0].label === 'NGAMUK' &&
    t1.btns[1].glyph === 'K' && t1.btns[1].label === 'BERAT' &&
    t1.btns[2].glyph === '⤢' && t1.btns[2].label === 'DASH' &&
    t1.btns[3].glyph === 'J' && t1.btns[3].label === 'GEBRAK',
    'button glyphs/labels match contract (Q NGAMUK, K BERAT, ⤢ DASH, J GEBRAK)'
  );
  check(t1.btns.every((b) => b.type === 'button' && b.aria && b.aria.length > 3), 'buttons have type=button and aria-label', t1.btns.map((b) => b.aria).join(' | '));

  // Desktop context: isTouchCapable false
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const dpage = await desktop.newPage();
  attachErrorCollectors(dpage, consoleErrors);
  await dpage.goto(URL, { waitUntil: 'load' });
  await dpage.waitForFunction(() => !!window.__touchTest);
  const dTouch = await dpage.evaluate(() => ({
    isTouch: window.__touchTest.isTouchCapable(),
    maxTouchPoints: navigator.maxTouchPoints,
    coarse: matchMedia('(pointer: coarse)').matches,
  }));
  console.log('desktop env:', JSON.stringify(dTouch));
  check(dTouch.isTouch === false, 'isTouchCapable() is false on desktop (no touch, fine pointer)');
  await desktop.close();

  // ---------------------------------------------------------------- geometry helpers
  const stickBox = await page.locator('#touch-stick').boundingBox();
  const btnBox = async (action) => page.locator(`.touch-btn[data-touch="${action}"]`).boundingBox();
  const attackBox = await btnBox('attack');
  const heavyBox = await btnBox('heavy');
  const dashBox = await btnBox('dash');
  const ultBox = await btnBox('ult');
  const center = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  console.log('stick zone:', JSON.stringify(stickBox), 'attack:', JSON.stringify(attackBox));
  check(stickBox.width > 250 && stickBox.width < 380 && stickBox.height > 170 && stickBox.height < 260, 'stick zone is generous bottom-left (≈40% x 62% of 844x390)', `${Math.round(stickBox.width)}x${Math.round(stickBox.height)} @ (${Math.round(stickBox.x)},${Math.round(stickBox.y)})`);
  check(attackBox.width >= heavyBox.width && attackBox.width >= dashBox.width && attackBox.width >= ultBox.width, 'Attack button is the largest');

  const start = { x: stickBox.x + 120, y: stickBox.y + stickBox.height - 86 };

  // ---------------------------------------------------------------- TEST 2: joystick
  console.log('\n--- 2. Floating joystick (mouse pointer = allowed/testable) ---');
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  const sDown = await page.evaluate(({ x, y }) => {
    const t = window.__touchTest;
    const el = document.getElementById('touch-stick');
    const rect = el.getBoundingClientRect();
    const base = el.querySelector('.touch-stick-base').getBoundingClientRect();
    return {
      stickActive: t.controls.stickActive,
      cls: el.classList.contains('active'),
      sx: el.style.getPropertyValue('--sx'), sy: el.style.getPropertyValue('--sy'),
      expectedSx: x - rect.left, expectedSy: y - rect.top,
      baseCx: base.left + base.width / 2, baseCy: base.top + base.height / 2,
      move: t.input.moveVector(),
    };
  }, start);
  check(sDown.stickActive && sDown.cls, 'pointerdown on stick engages joystick');
  check(near(sDown.baseCx, start.x, 2) && near(sDown.baseCy, start.y, 2), 'floating base recenters on pointerdown point', `base center=${sDown.baseCx.toFixed(1)},${sDown.baseCy.toFixed(1)} vs pointer=${start.x},${start.y}`);
  check(/^-?[\d.]+px$/.test(sDown.sx) && /^-?[\d.]+px$/.test(sDown.sy) && near(parseFloat(sDown.sx), sDown.expectedSx, 0.6) && near(parseFloat(sDown.sy), sDown.expectedSy, 0.6), 'CSS vars --sx/--sy set to px offsets on .touch-stick', `${sDown.sx}/${sDown.sy} vs ${sDown.expectedSx.toFixed(2)}/${sDown.expectedSy.toFixed(2)}`);
  check(sDown.move.x === 0 && sDown.move.y === 0, 'moveVector is zero at pointerdown (no drift)');

  // deadzone: +5px right → still zero
  await page.mouse.move(start.x + 5, start.y, { steps: 2 });
  const sDead = await page.evaluate(() => window.__touchTest.input.moveVector());
  check(Math.abs(sDead.x) < 1e-6 && Math.abs(sDead.y) < 1e-6, 'deadzone: 5px drag stays at 0,0', JSON.stringify(sDead));

  // drag right beyond deadzone: +22px → partial magnitude
  await page.mouse.move(start.x + 22, start.y, { steps: 2 });
  const sPart = await page.evaluate(() => ({ mv: window.__touchTest.input.moveVector(), kx: document.getElementById('touch-stick').style.getPropertyValue('--kx') }));
  const expectPart = ((22 / 52) - 0.14) / (1 - 0.14);
  check(sPart.mv.x > 0.15 && sPart.mv.x < 0.5 && near(sPart.mv.y, 0, 0.001), 'partial drag gives proportional analog magnitude', `x=${sPart.mv.x.toFixed(3)} (expected ≈${expectPart.toFixed(3)})`);
  check(sPart.kx === '22px', 'knob offset CSS var --kx follows pointer', sPart.kx);

  // drag far right: +90px → clamped to radius 52, normalized 1
  await page.mouse.move(start.x + 90, start.y, { steps: 5 });
  const sRight = await page.evaluate(() => {
    const el = document.getElementById('touch-stick');
    const knob = el.querySelector('.touch-stick-knob').getBoundingClientRect();
    return { mv: window.__touchTest.input.moveVector(), kx: el.style.getPropertyValue('--kx'), ky: el.style.getPropertyValue('--ky'), transform: el.querySelector('.touch-stick-knob').style.transform, knobCx: knob.left + knob.width / 2 };
  });
  check(sRight.mv.x > 0.5 && near(sRight.mv.x, 1, 0.001) && near(sRight.mv.y, 0, 0.001) && sRight.mv.len === 1, 'drag far right → moveVector x≈1, y≈0 (full speed)', JSON.stringify(sRight.mv));
  check(sRight.kx === '52px' && sRight.ky === '0px', 'knob clamped to 52px radius from base', `${sRight.kx}/${sRight.ky}`);
  check(near(sRight.knobCx, start.x + 52, 2), 'knob visually follows pointer at max radius', `knob cx=${sRight.knobCx.toFixed(1)} vs expected ${(start.x + 52).toFixed(1)}`);

  // diagonal drag: normalized length 1
  await page.mouse.move(start.x + 70, start.y + 70, { steps: 4 });
  const sDiag = await page.evaluate(() => window.__touchTest.input.moveVector());
  check(near(Math.hypot(sDiag.x, sDiag.y), 1, 0.01) && sDiag.x > 0.6 && sDiag.y > 0.6, 'diagonal drag normalized to length 1', JSON.stringify(sDiag));

  // release → resets
  await page.mouse.up();
  const sUp = await page.evaluate(() => {
    const t = window.__touchTest;
    const el = document.getElementById('touch-stick');
    return {
      mv: t.input.moveVector(), stickActive: t.controls.stickActive, cls: el.classList.contains('active'),
      transform: el.querySelector('.touch-stick-knob').style.transform, kx: el.style.getPropertyValue('--kx'),
      virtualMove: { ...t.input.virtualMove },
    };
  });
  await sleep(220);
  const sUp2 = await page.evaluate(() => {
    const el = document.getElementById('touch-stick');
    const knob = el.querySelector('.touch-stick-knob').getBoundingClientRect();
    const base = el.querySelector('.touch-stick-base').getBoundingClientRect();
    return { knobCx: knob.left + knob.width / 2, knobCy: knob.top + knob.height / 2, baseCx: base.left + base.width / 2, baseCy: base.top + base.height / 2 };
  });
  check(sUp.mv.x === 0 && sUp.mv.y === 0 && sUp.virtualMove.x === 0 && sUp.virtualMove.y === 0, 'pointerup resets moveVector and input.virtualMove to 0,0');
  check(sUp.stickActive === false && sUp.cls === false && sUp.kx === '0px', 'pointerup clears stick active state and knob offset');
  check(sUp.transform === 'translate(-50%, -50%)', 'knob transform resets to center on release', sUp.transform);
  check(near(sUp2.knobCx, sUp2.baseCx, 1) && near(sUp2.knobCy, sUp2.baseCy, 1), 'after transition knob sits at base center', JSON.stringify(sUp2));

  // ---------------------------------------------------------------- TEST 3: buttons + touchscreen tap
  console.log('\n--- 3. Action buttons (Page.touchscreen.tap under touch emulation) ---');
  await page.evaluate(() => { window.__touchTest.actions.length = 0; });
  const ac = center(attackBox);
  await page.touchscreen.tap(ac.x, ac.y);
  await sleep(60);
  const tapAttack = await page.evaluate(() => ({ a: window.__touchTest.poll(), actions: window.__touchTest.actions.map((x) => x.action), pressed: document.querySelector('.touch-attack').classList.contains('pressed'), keys: [...window.__touchTest.input.keys], pending: [...window.__touchTest.input.pending] }));
  check(tapAttack.a.attack === true, 'touchscreen.tap on Attack → poll().attack true');
  check(tapAttack.actions.length === 1 && tapAttack.actions[0] === 'attack', 'touchscreen.tap on Attack → onAction("attack") fired once', JSON.stringify(tapAttack.actions));
  check(tapAttack.pressed === false, '.pressed removed after tap release');
  check(tapAttack.keys.length === 0, 'virtual press never adds codes to input.keys');

  // Each remaining button fires exactly one action for a press (down, 300ms wait, up).
  for (const [action, key, box] of [['heavy', 'heavy', heavyBox], ['dash', 'dash', dashBox], ['ult', 'ult', ultBox]]) {
    await page.evaluate(() => { window.__touchTest.actions.length = 0; window.__touchTest.resetCounts(); window.__touchTest.startPolling(16); });
    const p = center(box);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await sleep(320);
    const held = await page.evaluate((sel) => ({ pressed: document.querySelector(`.touch-btn[data-touch="${sel}"]`).classList.contains('pressed'), disabled: window.__touchTest.controls.active }), action);
    await page.mouse.up();
    await sleep(40);
    const res = await page.evaluate(() => { window.__touchTest.stopPolling(); return { counts: { ...window.__touchTest.counts }, actions: window.__touchTest.actions.map((x) => x.action) }; });
    check(res.counts[action] === 1 && res.actions.length === 1 && res.actions[0] === action, `${action}: single fire per press (no auto-repeat)`, JSON.stringify(res));
    check(held.pressed === true, `${action}: .pressed applied while held`);
  }

  // ---------------------------------------------------------------- TEST 4: Attack auto-repeat (hold via mouse)
  console.log('\n--- 4. Attack hold auto-combo repeat ---');
  await page.evaluate(() => { window.__touchTest.actions.length = 0; window.__touchTest.resetCounts(); window.__touchTest.startPolling(16); });
  await page.mouse.move(ac.x, ac.y);
  await page.mouse.down();
  await sleep(80);
  const midHold = await page.evaluate(() => ({
    pressed: document.querySelector('.touch-attack').classList.contains('pressed'),
    attackNow: (() => { const a = window.__touchTest.input.actions; return a.attack; })(),
  }));
  check(midHold.pressed === true, 'Attack button gets .pressed while held');
  await sleep(600);
  const whileHeld = await page.evaluate(() => ({ counts: { ...window.__touchTest.counts }, actions: window.__touchTest.actions.map((x) => x.action) }));
  await page.mouse.up();
  await sleep(60);
  const afterHold = await page.evaluate(() => { window.__touchTest.stopPolling(); return { counts: { ...window.__touchTest.counts }, actions: window.__touchTest.actions.map((x) => x.action), pressed: document.querySelector('.touch-attack').classList.contains('pressed') }; });
  const heldAtkActions = afterHold.actions.filter((a) => a === 'attack').length;
  check(afterHold.counts.attack >= 3, `holding Attack ~700ms auto-repeats ≥3 presses (KeyJ)`, `count=${afterHold.counts.attack}`);
  check(heldAtkActions === afterHold.counts.attack && heldAtkActions >= 3, 'onAction("attack") fires for every repeat', `actions=${heldAtkActions}`);
  check(afterHold.pressed === false, '.pressed removed on pointerup after hold');
  check(afterHold.counts.heavy === 0 && afterHold.counts.dash === 0 && afterHold.counts.ult === 0, 'holding Attack does not trigger other actions');
  const postRelease = await page.evaluate(async () => {
    window.__touchTest.resetCounts();
    window.__touchTest.startPolling(16);
    await new Promise((r) => setTimeout(r, 260));
    window.__touchTest.stopPolling();
    return { ...window.__touchTest.counts };
  });
  check(postRelease.attack === 0, 'auto-repeat stops completely after release', JSON.stringify(postRelease));

  // Release on pointercancel stops repeat
  await page.evaluate(() => { window.__touchTest.actions.length = 0; window.__touchTest.resetCounts(); window.__touchTest.startPolling(16); });
  await page.mouse.move(ac.x, ac.y);
  await page.mouse.down();
  await sleep(120);
  await page.evaluate(() => {
    const el = document.querySelector('.touch-attack');
    el.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, pointerType: 'mouse', bubbles: true }));
  });
  await page.mouse.up();
  await sleep(420);
  const afterCancel = await page.evaluate(() => { window.__touchTest.stopPolling(); return { counts: { ...window.__touchTest.counts }, pressed: document.querySelector('.touch-attack').classList.contains('pressed') }; });
  check(afterCancel.counts.attack === 1 && afterCancel.pressed === false, 'pointercancel stops attack auto-repeat and clears .pressed', JSON.stringify(afterCancel));

  // ---------------------------------------------------------------- TEST 5: multi-touch
  console.log('\n--- 5. Multi-touch: stick + attack concurrently ---');
  // 5a: synthetic PointerEvents with distinct pointerIds (touch pointerType)
  const multi = await page.evaluate(async ({ sx, sy, ax, ay }) => {
    const t = window.__touchTest;
    t.actions.length = 0;
    t.input.endFrame();
    const stick = document.getElementById('touch-stick');
    const attack = document.querySelector('.touch-attack');
    const fire = (el, type, id, x, y) => el.dispatchEvent(new PointerEvent(type, {
      pointerId: id, pointerType: 'touch', isPrimary: id === 101, bubbles: true, cancelable: true,
      clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1,
    }));
    const out = {};
    fire(stick, 'pointerdown', 101, sx, sy);
    out.afterStickDown = { mv: t.input.moveVector(), stickActive: t.controls.stickActive };
    fire(stick, 'pointermove', 101, sx + 70, sy - 60);
    out.stickMoved = t.input.moveVector();
    fire(attack, 'pointerdown', 102, ax, ay);
    out.bothDown = { mv: t.input.moveVector(), pressed: attack.classList.contains('pressed'), stickActive: t.controls.stickActive };
    out.pollWhileBoth = t.poll();
    // unrelated pointer moving must not affect stick or attack
    fire(document.body, 'pointermove', 999, 10, 10);
    out.afterUnrelated = { mv: t.input.moveVector(), pressed: attack.classList.contains('pressed') };
    // second pointer on stick must be ignored (stick owned by pointer 101)
    fire(stick, 'pointerdown', 103, sx + 20, sy);
    fire(stick, 'pointermove', 103, sx - 40, sy);
    out.afterSecondStickPtr = t.input.moveVector();
    fire(attack, 'pointerup', 102, ax, ay);
    out.attackUp = { pressed: attack.classList.contains('pressed'), mv: t.input.moveVector(), stickActive: t.controls.stickActive };
    fire(stick, 'pointerup', 101, sx + 70, sy - 60);
    out.allUp = { mv: t.input.moveVector(), stickActive: t.controls.stickActive, stickCls: stick.classList.contains('active'), actions: t.actions.map((a) => a.action) };
    out.pollAfter = t.poll();
    return out;
  }, { sx: start.x, sy: start.y, ax: ac.x, ay: ac.y });
  check(multi.afterStickDown.stickActive && multi.stickMoved.x > 0.5 && multi.stickMoved.y < -0.4, 'multi-touch: stick pointer 101 moves (up-right)', JSON.stringify(multi.stickMoved));
  check(multi.bothDown.pressed && multi.bothDown.stickActive && multi.bothDown.mv.x > 0.5, 'multi-touch: second finger presses Attack while stick stays engaged');
  check(multi.pollWhileBoth.attack === true && multi.attackUp.mv.x > 0.5 && multi.attackUp.stickActive, 'multi-touch: attack polled true while movement keeps its vector');
  check(near(multi.afterUnrelated.mv.x, multi.bothDown.mv.x, 1e-6) && multi.afterUnrelated.pressed, 'unrelated pointerId events are ignored');
  check(near(multi.afterSecondStickPtr.x, multi.stickMoved.x, 1e-6) && near(multi.afterSecondStickPtr.y, multi.stickMoved.y, 1e-6), 'second pointer on stick is ignored while first owns it');
  check(!multi.attackUp.pressed && multi.attackUp.stickActive, 'releasing Attack pointer removes .pressed but stick stays active');
  check(multi.allUp.mv.x === 0 && multi.allUp.mv.y === 0 && !multi.allUp.stickActive && !multi.allUp.stickCls, 'releasing stick resets movement and stick state');
  check(multi.allUp.actions.length === 1 && multi.allUp.actions[0] === 'attack' && multi.pollAfter.attack === false, 'multi-touch: exactly one attack action, cleared after poll');

  // 5b: real two-finger touch through CDP Input.dispatchTouchEvent
  const cdp = await mobile.newCDPSession(page);
  const cdpMulti = await (async () => {
    await page.evaluate(() => { const t = window.__touchTest; t.actions.length = 0; t.input.endFrame(); });
    const p1 = { x: Math.round(start.x), y: Math.round(start.y), id: 1 };
    const p2 = { x: Math.round(ac.x), y: Math.round(ac.y), id: 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p1, p2] });
    await sleep(40);
    const down = await page.evaluate(() => ({
      stickActive: window.__touchTest.controls.stickActive,
      pressed: document.querySelector('.touch-attack').classList.contains('pressed'),
    }));
    const p1m = { x: p1.x + 74, y: p1.y - 8, id: 1 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p1m, p2] });
    await sleep(60);
    const moved = await page.evaluate(() => {
      const el = document.getElementById('touch-stick');
      return {
        mv: window.__touchTest.input.moveVector(),
        stickActive: window.__touchTest.controls.stickActive,
        pressed: document.querySelector('.touch-attack').classList.contains('pressed'),
        kx: parseFloat(el.style.getPropertyValue('--kx')),
      };
    });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(60);
    const up = await page.evaluate(() => ({
      mv: window.__touchTest.input.moveVector(),
      stickActive: window.__touchTest.controls.stickActive,
      pressed: document.querySelector('.touch-attack').classList.contains('pressed'),
      actions: window.__touchTest.actions.map((a) => a.action),
      a: window.__touchTest.poll(),
    }));
    return { down, moved, up };
  })();
  check(cdpMulti.down.stickActive === true && cdpMulti.down.pressed === true, 'real 2-finger touchStart: stick engaged + Attack pressed simultaneously', JSON.stringify(cdpMulti.down));
  check(cdpMulti.moved.mv.x > 0.5 && cdpMulti.moved.pressed === true && cdpMulti.moved.stickActive === true && cdpMulti.moved.kx > 45, 'real 2-finger touchMove: stick moves while Attack stays held', JSON.stringify(cdpMulti.moved));
  check(cdpMulti.up.mv.x === 0 && cdpMulti.up.mv.y === 0 && !cdpMulti.up.stickActive && !cdpMulti.up.pressed, 'real touchEnd releases both controls cleanly');
  check(cdpMulti.up.a.attack === true && cdpMulti.up.actions.includes('attack'), 'real touch: Attack action polled true after release');

  // 5c: real touch hold auto-repeat via CDP
  const cdpHold = await (async () => {
    await page.evaluate(() => { const t = window.__touchTest; t.actions.length = 0; t.input.endFrame(); t.resetCounts(); t.startPolling(16); });
    const p = { x: Math.round(ac.x), y: Math.round(ac.y), id: 3 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
    await sleep(620);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(60);
    return page.evaluate(() => { window.__touchTest.stopPolling(); return { counts: { ...window.__touchTest.counts }, pressed: document.querySelector('.touch-attack').classList.contains('pressed') }; });
  })();
  check(cdpHold.counts.attack >= 3 && cdpHold.pressed === false, 'real touch hold on Attack auto-repeats ≥3 presses in 620ms and releases cleanly', JSON.stringify(cdpHold.counts));

  // ---------------------------------------------------------------- TEST 6: input.js virtual API
  console.log('\n--- 6. input.js virtual API + merging ---');
  const api = await page.evaluate(() => {
    const input = window.__touchTest.input;
    const out = {};
    input.endFrame();
    // clamp
    input.setVirtualMove(3, 4);
    out.clamp = input.moveVector();
    // negative clamp
    input.setVirtualMove(-6, -8);
    out.clampNeg = input.moveVector();
    // NaN safety
    input.setVirtualMove(NaN, undefined);
    out.nan = input.moveVector();
    // zero-length object still fine
    input.setVirtualMove(0.3, 0.4);
    out.analog = input.moveVector();
    input.clearVirtualMove();
    out.cleared = input.moveVector();
    // virtualPress codes
    const codes = {
      KeyJ: 'attack', KeyK: 'heavy', Space: 'dash', KeyQ: 'ult', KeyE: 'ult',
      Digit1: 'switch1', Digit2: 'switch2', Digit3: 'switch3', Escape: 'pause', KeyP: 'pause', KeyM: 'mute',
    };
    out.presses = {};
    out.sources = {};
    for (const [code, action] of Object.entries(codes)) {
      input.endFrame();
      const accepted = input.virtualPress(code);
      out.sources[code] = input.pendingSource[code];
      const a = input.poll();
      out.presses[code] = { accepted, action: a[action] === true, keysHas: input.keys.has(code) };
    }
    input.endFrame();
    out.invalid = { foo: input.virtualPress('FooBar'), empty: input.virtualPress(''), nul: input.virtualPress(null), keyW: input.virtualPress('KeyW') };
    out.invalidPending = [...input.pending];
    // setGameActive(false) clears pending + virtual move
    input.setVirtualMove(0.8, 0.2);
    input.virtualPress('KeyJ');
    input.setGameActive(false);
    out.inactive = { mv: input.moveVector(), pending: [...input.pending], virtualMove: { ...input.virtualMove }, keys: [...input.keys] };
    input.setGameActive(true);
    // keyboard + virtual merge (normalized)
    return out;
  });
  check(near(api.clamp.x, 0.6) && near(api.clamp.y, 0.8) && api.clamp.len === 1, 'setVirtualMove(3,4) clamps length to 1 → (0.6, 0.8)', JSON.stringify(api.clamp));
  check(near(api.clampNeg.x, -0.6) && near(api.clampNeg.y, -0.8), 'setVirtualMove(-6,-8) clamps to (-0.6, -0.8)');
  check(api.nan.x === 0 && api.nan.y === 0, 'setVirtualMove(NaN, undefined) is sanitized to 0,0');
  check(near(api.analog.x, 0.3) && near(api.analog.y, 0.4) && near(api.analog.len, 0.5), 'setVirtualMove preserves sub-unit analog vector (0.3, 0.4)');
  check(api.cleared.x === 0 && api.cleared.y === 0, 'clearVirtualMove() zeroes movement');
  const pressOk = Object.entries(api.presses).every(([, v]) => v.accepted === true && v.action === true && v.keysHas === false);
  check(pressOk, 'virtualPress supports KeyJ, KeyK, Space, KeyQ/E, Digit1-3, Escape, KeyP, KeyM and never touches keys', JSON.stringify(api.presses));
  check(Object.values(api.sources).every((s) => s === 'touch'), 'pendingSource records "touch" for virtual presses');
  check(api.invalid.foo === false && api.invalid.empty === false && api.invalid.nul === false && api.invalid.keyW === false && api.invalidPending.length === 0, 'virtualPress rejects unknown / movement codes');
  check(api.inactive.mv.x === 0 && api.inactive.mv.y === 0 && api.inactive.pending.length === 0 && api.inactive.virtualMove.x === 0 && api.inactive.keys.length === 0, 'setGameActive(false) clears virtual move and pending');
  check(typeof api.presses.KeyJ === 'object', 'poll results shaped as expected');

  // Keyboard + gamepad merge: KeyD (x=+1) + virtual (0,1) → normalized (0.707, 0.707)
  await page.keyboard.down('KeyD');
  await sleep(30);
  const kbOnly = await page.evaluate(() => window.__touchTest.input.moveVector());
  await page.evaluate(() => window.__touchTest.input.setVirtualMove(0, 1));
  const kbPlusVirt = await page.evaluate(() => window.__touchTest.input.moveVector());
  await page.evaluate(() => window.__touchTest.input.clearVirtualMove());
  const kbAfter = await page.evaluate(() => window.__touchTest.input.moveVector());
  await page.keyboard.up('KeyD');
  await sleep(30);
  const kbUp = await page.evaluate(() => window.__touchTest.input.moveVector());
  check(near(kbOnly.x, 1) && near(kbOnly.y, 0), 'keyboard KeyD → moveVector (1, 0)');
  check(near(kbPlusVirt.x, Math.SQRT1_2, 0.001) && near(kbPlusVirt.y, Math.SQRT1_2, 0.001) && kbPlusVirt.len === 1, 'keyboard + virtual move merge and re-normalize to (0.707, 0.707)', JSON.stringify(kbPlusVirt));
  check(near(kbAfter.x, 1) && kbAfter.y === 0 && kbAfter.len === 1, 'clearVirtualMove leaves keyboard movement intact', JSON.stringify(kbAfter));
  check(kbUp.x === 0 && kbUp.y === 0, 'keyboard release returns to zero');

  // ---------------------------------------------------------------- TEST 7: setEnabled(false/true)
  console.log('\n--- 7. setEnabled(false) / re-enable ---');
  const dis = await page.evaluate(async ({ sx, sy, ax, ay }) => {
    const t = window.__touchTest;
    const stick = document.getElementById('touch-stick');
    const attack = document.querySelector('.touch-attack');
    t.actions.length = 0;
    t.input.endFrame();
    // engage stick + hold attack, then disable mid-gesture
    stick.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 201, pointerType: 'touch', bubbles: true, cancelable: true, clientX: sx, clientY: sy, button: 0 }));
    stick.dispatchEvent(new PointerEvent('pointermove', { pointerId: 201, pointerType: 'touch', bubbles: true, cancelable: true, clientX: sx + 60, clientY: sy, button: 0 }));
    attack.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 202, pointerType: 'touch', bubbles: true, cancelable: true, clientX: ax, clientY: ay, button: 0 }));
    const before = { mv: t.input.moveVector(), pressed: attack.classList.contains('pressed'), stickActive: t.controls.stickActive, active: t.controls.active };
    t.controls.setEnabled(false);
    const container = document.getElementById('touch-controls');
    const after = {
      active: t.controls.active,
      stickActive: t.controls.stickActive,
      cls: container.classList.contains('active'),
      aria: container.getAttribute('aria-hidden'),
      mv: t.input.moveVector(),
      virtualMove: { ...t.input.virtualMove },
      pressed: attack.classList.contains('pressed'),
      stickCls: stick.classList.contains('active'),
      sxVar: stick.style.getPropertyValue('--sx'),
      visibility: getComputedStyle(container).visibility,
      opacity: getComputedStyle(container).opacity,
      locked: document.querySelector('.touch-layer').classList.contains('locked'),
    };
    // pointer events while disabled must be ignored
    t.actions.length = 0; t.input.endFrame();
    attack.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 203, pointerType: 'touch', bubbles: true, cancelable: true, clientX: ax, clientY: ay, button: 0 }));
    stick.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 204, pointerType: 'touch', bubbles: true, cancelable: true, clientX: sx, clientY: sy, button: 0 }));
    stick.dispatchEvent(new PointerEvent('pointermove', { pointerId: 204, pointerType: 'touch', bubbles: true, cancelable: true, clientX: sx + 60, clientY: sy, button: 0 }));
    const ignored = { poll: t.poll(), actions: t.actions.length, mv: t.input.moveVector(), stickActive: t.controls.stickActive };
    // re-enable
    t.controls.setEnabled(true);
    const re = { active: t.controls.active, cls: container.classList.contains('active'), aria: container.getAttribute('aria-hidden'), mv: t.input.moveVector() };
    attack.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 205, pointerType: 'touch', bubbles: true, cancelable: true, clientX: ax, clientY: ay, button: 0 }));
    attack.dispatchEvent(new PointerEvent('pointerup', { pointerId: 205, pointerType: 'touch', bubbles: true, cancelable: true, clientX: ax, clientY: ay, button: 0 }));
    const reWorks = { poll: t.poll(), actions: t.actions.map((a) => a.action) };
    return { before, after, ignored, re, reWorks };
  }, { sx: start.x, sy: start.y, ax: ac.x, ay: ac.y });
  check(dis.before.mv.x > 0.5 && dis.before.pressed && dis.before.stickActive && dis.before.active, 'precondition: stick + attack engaged before disable');
  check(dis.after.active === false && dis.after.cls === false && dis.after.aria === 'true', 'setEnabled(false): controls.active=false, container .active removed, aria-hidden=true');
  check(dis.after.visibility === 'hidden' || dis.after.opacity === '0', 'setEnabled(false): layer is hidden (visibility/opacity)', `${dis.after.visibility}/${dis.after.opacity}`);
  check(dis.after.stickActive === false && dis.after.mv.x === 0 && dis.after.mv.y === 0 && dis.after.virtualMove.x === 0, 'setEnabled(false): stick reset + virtual move cleared');
  check(dis.after.pressed === false && dis.after.stickCls === false && dis.after.sxVar === '' && dis.after.locked === false, 'setEnabled(false): pressed/stick classes cleared, anchor vars reset, locked removed');
  check(dis.ignored.poll.attack === false && dis.ignored.actions === 0 && dis.ignored.mv.x === 0 && dis.ignored.stickActive === false, 'disabled controls ignore pointer input completely', JSON.stringify(dis.ignored));
  check(dis.re.active === true && dis.re.cls === true && dis.re.aria === 'false' && dis.reWorks.poll.attack === true && dis.reWorks.actions[0] === 'attack', 'setEnabled(true) restores .active, aria-hidden=false and input handling');

  // ---------------------------------------------------------------- TEST 8: update(game) states + cache
  console.log('\n--- 8. update(game) button states, locking, DOM-write cache ---');
  const st = await page.evaluate(async () => {
    const t = window.__touchTest;
    const c = t.controls;
    const q = (s) => document.querySelector(s);
    const snap = () => ({
      ultReady: q('.touch-ult').classList.contains('ready'),
      ultCooling: q('.touch-ult').classList.contains('cooling'),
      heavyCooling: q('.touch-heavy').classList.contains('cooling'),
      dashCooling: q('.touch-dash').classList.contains('cooling'),
      attackPressed: q('.touch-attack').classList.contains('pressed'),
      locked: q('.touch-layer').classList.contains('locked'),
    });
    const mk = (patch = {}, activeId = 'lodaya', state = 'playing') => ({
      state, activeId,
      team: {
        lodaya: { musou: 100, dashCharges: 2, heavyCd: 0, ...(activeId === 'lodaya' ? patch : {}) },
        kenari: { musou: 30, dashCharges: 0, heavyCd: 0.6, ...(activeId === 'kenari' ? patch : {}) },
        baruna: { musou: 99.9, dashCharges: 1, heavyCd: 0, ...(activeId === 'baruna' ? patch : {}) },
      },
    });
    const out = {};
    c.update(mk());
    out.full = snap();
    c.update(mk({}, 'lodaya', 'defeat'));
    c.update({ ...mk(), state: 'finishing' });
    out.finishing = snap();
    c.update(mk({}, 'kenari'));
    out.kenari = snap();
    c.update(mk({ musou: 99.9, dashCharges: 0, heavyCd: 0.01 }, 'lodaya'));
    out.edge = snap();
    c.update(mk({ musou: 100, dashCharges: 1, heavyCd: 0 }, 'baruna'));
    out.baruna = snap();
    c.update(mk({}, 'baruna'));
    out.barunaReady = snap();
    // missing fields tolerated
    c.update({ state: 'playing', activeId: 'x', team: { x: {} } });
    out.emptyHero = snap();
    // missing active hero → neutral
    c.update({ state: 'playing', activeId: 'nope', team: { lodaya: { musou: 100 } } });
    out.missingHero = snap();
    // calls with missing/bad game must not throw
    let threw = null;
    try { c.update(); c.update(null); c.update({}); c.update('nope'); c.update({ state: 'playing' }); } catch (e) { threw = String(e); }
    out.threw = threw;
    out.afterBad = snap();
    // lock / unlock
    c.update(mk({}, 'lodaya', 'playing'));
    c.update(mk({}, 'lodaya', 'defeat'));
    out.lockedDefeat = snap();
    c.update(mk({}, 'lodaya', 'playing'));
    out.unlocked = snap();
    // DOM write caching: no attribute mutations when state is unchanged
    let mutations = 0;
    const obs = new MutationObserver((list) => { mutations += list.length; });
    obs.observe(q('.touch-actions'), { subtree: true, attributes: true, attributeFilter: ['class'] });
    for (let i = 0; i < 40; i++) c.update(mk());
    await new Promise((r) => setTimeout(r, 0));
    obs.disconnect();
    out.mutations = mutations;
    // ensure update() never touches Attack .pressed
    const attack = q('.touch-attack');
    attack.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 301, pointerType: 'touch', bubbles: true, cancelable: true, clientX: 1, clientY: 1, button: 0 }));
    c.update(mk());
    c.update(mk({}, 'kenari'));
    out.attackStillPressed = attack.classList.contains('pressed');
    attack.dispatchEvent(new PointerEvent('pointerup', { pointerId: 301, pointerType: 'touch', bubbles: true, cancelable: true, clientX: 1, clientY: 1, button: 0 }));
    t.input.endFrame();
    return out;
  });
  check(st.full.ultReady && !st.full.ultCooling && !st.full.dashCooling && !st.full.heavyCooling && !st.full.locked, 'update: musou=100 → ult .ready (not .cooling); dash/heavy ready; not locked', JSON.stringify(st.full));
  check(st.finishing.locked === true, 'update: game.state !== "playing" (finishing) adds .locked to .touch-layer');
  check(!st.kenari.ultReady && st.kenari.ultCooling && st.kenari.dashCooling && st.kenari.heavyCooling, 'update: active hero kenari (musou 30, dash 0, heavyCd .6) → ult .cooling, dash .cooling, heavy .cooling', JSON.stringify(st.kenari));
  check(!st.edge.ultReady && st.edge.ultCooling && st.edge.dashCooling && st.edge.heavyCooling, 'update: edge values (musou 99.9, heavyCd 0.01) still cooling');
  check(st.baruna.ultReady && st.baruna.ultCooling === false && st.baruna.dashCooling === false, 'update: baruna (musou 100, dash 1) → ult ready, dash cooling removed');
  check(!st.emptyHero.ultReady && st.emptyHero.ultCooling && st.emptyHero.dashCooling === false && st.emptyHero.heavyCooling === false, 'update: missing hero fields tolerated (musou 0 → cooling only)');
  check(!st.missingHero.ultReady && !st.missingHero.ultCooling && !st.missingHero.dashCooling && !st.missingHero.heavyCooling, 'update: unknown activeId clears state classes safely');
  check(st.threw === null, 'update() tolerates undefined / null / malformed game without throwing');
  check(st.lockedDefeat.locked === true && st.unlocked.locked === false, 'update: .locked toggles with game.state (defeat → locked, playing → unlocked)');
  check(st.mutations === 0, 'update() caches state: 40 identical frames cause 0 class mutations', `mutations=${st.mutations}`);
  check(st.attackStillPressed === true, 'update() never touches Attack .pressed');

  // ---------------------------------------------------------------- TEST 9: robustness / lifecycle
  console.log('\n--- 9. Constructor edge cases + destroy() ---');
  const lifecycle = await page.evaluate(async () => {
    const mod = await import('/src/touch.js');
    const { TouchControls, isTouchCapable } = mod;
    const input = window.__touchTest.input;
    const out = { hasExport: typeof TouchControls === 'function' && typeof isTouchCapable === 'function', hasCtorExport: typeof mod.TouchControls };
    let threw = null;
    try {
      const a = new TouchControls({});
      a.setEnabled(true); a.update(null); a.setEnabled(false); a.destroy(); a.destroy();
      const b = new TouchControls({ input, container: null, onAction: 'not-a-function' });
      b.setEnabled(true); b.update({ state: 'playing', activeId: 'x', team: { x: { musou: 100, dashCharges: 1, heavyCd: 0 } } }); b.setEnabled(false); b.destroy();
      const c = new TouchControls();
      c.setEnabled(true); c.update(); c.destroy();
    } catch (e) { threw = String(e); }
    out.threw = threw;
    // destroy removes built DOM and listeners
    const host = document.createElement('div');
    host.id = 'touch-temp';
    host.style.cssText = 'position:absolute;left:0;top:0;width:300px;height:200px;';
    document.getElementById('game-layer').appendChild(host);
    const acts = [];
    const tmp = new TouchControls({ input, container: host, onAction: (a) => acts.push(a) });
    tmp.setEnabled(true);
    const built = host.children.length === 1 && !!host.querySelector('.touch-layer') && host.querySelectorAll('.touch-btn').length === 4;
    const activeBefore = host.classList.contains('active');
    out.hapticsApi = { has: typeof tmp.setHaptics === 'function', def: tmp.haptics };
    tmp.setHaptics(false); out.hapticsApi.off = tmp.haptics;
    tmp.setHaptics(true); out.hapticsApi.on = tmp.haptics;
    tmp.destroy();
    out.built = built;
    out.activeBefore = activeBefore;
    out.afterDestroy = { children: host.children.length, active: host.classList.contains('active'), aria: host.getAttribute('aria-hidden'), activeFlag: tmp.active };
    // clicking old references must not call onAction after destroy
    input.endFrame();
    tmp.setEnabled(true);
    out.afterDestroyReenable = { children: host.children.length, moves: input.moveVector() };
    host.remove();
    return out;
  });
  check(lifecycle.hasExport === true, 'touch.js exports TouchControls and isTouchCapable', JSON.stringify(lifecycle.afterDestroy));
  check(lifecycle.threw === null, 'constructor/update/destroy tolerate missing container, input, onAction and double-destroy');
  check(lifecycle.built && lifecycle.activeBefore && lifecycle.afterDestroy.children === 0 && lifecycle.afterDestroy.active === false && lifecycle.afterDestroy.aria === 'true' && lifecycle.afterDestroy.activeFlag === false, 'destroy() removes built DOM, clears .active/aria-hidden and active flag', JSON.stringify(lifecycle.afterDestroy));
  check(lifecycle.afterDestroyReenable.children === 0, 'controls stay inert after destroy (setEnabled does not rebuild or throw)');
  check(lifecycle.hapticsApi.has && lifecycle.hapticsApi.def === true && lifecycle.hapticsApi.off === false && lifecycle.hapticsApi.on === true, 'optional setHaptics(false/true) toggles haptics (integration hook, default on)', JSON.stringify(lifecycle.hapticsApi));

  // ---------------------------------------------------------------- TEST 10: portrait smoke
  console.log('\n--- 10. Portrait orientation smoke test (390x844) ---');
  const portrait = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const ppage = await portrait.newPage();
  attachErrorCollectors(ppage, consoleErrors);
  await ppage.goto(URL, { waitUntil: 'load' });
  await ppage.waitForFunction(() => !!window.__touchTest);
  await sleep(120);
  const pbox = await ppage.locator('.touch-btn[data-touch="attack"]').boundingBox();
  const pstick = await ppage.locator('#touch-stick').boundingBox();
  await ppage.touchscreen.tap(pbox.x + pbox.width / 2, pbox.y + pbox.height / 2);
  await sleep(60);
  const pres = await ppage.evaluate(() => ({ a: window.__touchTest.poll(), actions: window.__touchTest.actions.map((x) => x.action), isTouch: window.__touchTest.isTouchCapable(), vw: innerWidth, vh: innerHeight, overflowX: document.documentElement.scrollWidth > innerWidth }));
  check(pres.isTouch === true && pres.a.attack === true && pres.actions[0] === 'attack', 'portrait: controls work (tap Attack → attack polled)');
  check(pbox.x >= 0 && pbox.y >= 0 && pbox.x + pbox.width <= 390 && pbox.y + pbox.height <= 844, 'portrait: Attack button fully on-screen', JSON.stringify({ x: Math.round(pbox.x), y: Math.round(pbox.y), w: Math.round(pbox.width), h: Math.round(pbox.height), stick: { w: Math.round(pstick.width), h: Math.round(pstick.height) } }));
  check(pres.overflowX === false, 'portrait: no horizontal overflow');
  await portrait.close();

  // ---------------------------------------------------------------- Screenshot (final clean state)
  console.log('\n--- Screenshot ---');
  await page.evaluate(() => {
    const t = window.__touchTest;
    t.stopPolling();
    t.actions.length = 0;
    t.input.endFrame();
    t.controls.setEnabled(false);
    t.controls.setEnabled(true);
    const g = t.game;
    g.state = 'playing'; g.activeId = 'lodaya';
    g.team.lodaya.musou = 100; g.team.lodaya.dashCharges = 2; g.team.lodaya.heavyCd = 0;
    t.controls.update(g);
  });
  await sleep(350);
  await page.screenshot({ path: SHOT });
  const shotOk = fs.existsSync(SHOT) && fs.statSync(SHOT).size > 10000;
  check(shotOk, `screenshot saved: tests/out/mobile_touch_preview.png (${fs.existsSync(SHOT) ? fs.statSync(SHOT).size : 0} bytes)`);

  // Also capture an action shot (dragging stick + pressed attack) for visual sanity, not required.
  const shot2 = path.join(OUT_DIR, 'mobile_touch_action.png');
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 44, start.y - 20, { steps: 4 });
  await sleep(40);
  await page.screenshot({ path: shot2 });
  await page.mouse.up();

  // ---------------------------------------------------------------- Console errors
  console.log('\n--- Console / page errors ---');
  check(consoleErrors.length === 0, 'zero console errors and zero page errors across all pages', consoleErrors.length ? consoleErrors : 'none');
  if (consoleErrors.length) console.log(consoleErrors.join('\n'));

  await mobile.close();
} catch (e) {
  failures++;
  console.error('TEST HARNESS ERROR:', e && e.stack ? e.stack : e);
} finally {
  try { if (browser) await browser.close(); } catch (_) { /* ignore */ }
  try { vite.kill('SIGTERM'); } catch (_) { /* ignore */ }
}

const passed = results.filter((r) => r.ok).length;
console.log(`\n===== RESULT: ${passed}/${results.length} checks passed, ${failures} failed =====`);
if (failures) {
  console.log('Failed checks:');
  for (const r of results.filter((x) => !x.ok)) console.log(' -', r.msg, r.extra !== undefined ? JSON.stringify(r.extra) : '');
}
process.exit(failures ? 1 : 0);
