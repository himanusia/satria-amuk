// Keyboard + mouse + gamepad input (plus virtual inputs from on-screen touch controls).
// Edge-triggered actions are polled once per frame.
const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyJ', 'KeyK', 'KeyQ', 'KeyE', 'Space', 'ShiftLeft', 'ShiftRight', 'Tab',
  'Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3', 'Escape', 'KeyP', 'KeyM',
]);

// Action codes the on-screen touch layer is allowed to inject via virtualPress().
export const VIRTUAL_PRESS_CODES = new Set([
  'KeyJ', 'KeyK', 'Space', 'KeyQ', 'KeyE',
  'Digit1', 'Digit2', 'Digit3', 'Escape', 'KeyP', 'KeyM',
]);

// True on phones / tablets (touch-first devices). Safe to call during SSR.
export function isTouchCapable() {
  try {
    if (typeof navigator === 'undefined') return false;
    const nav = navigator;
    const ua = String(nav.userAgent || '');
    const maxTouch = nav.maxTouchPoints || nav.msMaxTouchPoints || 0;
    const coarse = (typeof window !== 'undefined' && typeof window.matchMedia === 'function')
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
    if (maxTouch > 0 && coarse) return true;
    if (nav.userAgentData && nav.userAgentData.mobile) return true;
    if (/Android|iPhone|iPad|iPod|Mobile|Silk|Kindle|BlackBerry|Opera Mini|IEMobile/i.test(ua)) return true;
    // iPadOS 13+ reports a desktop "Macintosh" UA but exposes multi-touch.
    if (/Macintosh/i.test(ua) && maxTouch > 1) return true;
    return false;
  } catch (_) {
    return false;
  }
}

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pending = new Set();
    this.pendingSource = {};
    this.actions = {};
    this.mouse = { x: 0, y: 0, down: false };
    this.padState = {};
    this.gameActive = false;
    this.virtualMove = { x: 0, y: 0 };
    this._bound = [];
    this._attach();
  }

  _attach() {
    const on = (target, type, fn, opts) => {
      target.addEventListener(type, fn, opts);
      this._bound.push([target, type, fn, opts]);
    };

    on(window, 'keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (GAME_KEYS.has(e.code)) {
        if (this.gameActive) e.preventDefault();
        if (!e.repeat) {
          this.pending.add(e.code);
          this.pendingSource[e.code] = 'key';
        }
      }
      this.keys.add(e.code);
    });
    on(window, 'keyup', (e) => { this.keys.delete(e.code); });
    on(window, 'blur', () => { this.keys.clear(); this.mouse.down = false; });

    on(this.canvas, 'mousemove', (e) => {
      const r = this.canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
    });
    on(this.canvas, 'mousedown', (e) => {
      const r = this.canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
      if (e.button === 0) {
        this.pending.add('Mouse0');
        this.pendingSource.Mouse0 = 'mouse';
      } else if (e.button === 2) {
        this.pending.add('Mouse1');
        this.pendingSource.Mouse1 = 'mouse';
      }
      if (this.gameActive) e.preventDefault();
    });
    on(this.canvas, 'contextmenu', (e) => e.preventDefault());
  }

  setGameActive(flag) {
    this.gameActive = flag;
    if (!flag) {
      this.keys.clear();
      this.pending.clear();
      this.pendingSource = {};
      this.clearVirtualMove();
    }
  }

  // ---- Virtual input API (on-screen touch controls) ----

  // Analog movement vector, clamped to length 1. Merged after keyboard + gamepad in moveVector().
  setVirtualMove(x, y) {
    let vx = Number.isFinite(+x) ? +x : 0;
    let vy = Number.isFinite(+y) ? +y : 0;
    const len = Math.hypot(vx, vy);
    if (len > 1) { vx /= len; vy /= len; }
    this.virtualMove.x = vx;
    this.virtualMove.y = vy;
  }

  clearVirtualMove() {
    this.virtualMove.x = 0;
    this.virtualMove.y = 0;
  }

  // Inject a one-poll action edge, exactly like a key press. Never touches `keys`.
  virtualPress(code) {
    if (!code || !VIRTUAL_PRESS_CODES.has(code)) return false;
    this.pending.add(code);
    this.pendingSource[code] = 'touch';
    return true;
  }

  // Poll gamepad + collapse pending edges into actions. Called once per frame.
  poll() {
    const a = {
      attack: false, heavy: false, dash: false, ult: false, pause: false,
      switch1: false, switch2: false, switch3: false, switchCycle: false, mute: false,
      attackSource: 'key', heavySource: 'key',
    };
    const has = (c) => this.pending.has(c);
    if (has('KeyJ') || has('Mouse0')) {
      a.attack = true;
      a.attackSource = has('Mouse0') ? 'mouse' : 'key';
    }
    if (has('KeyK') || has('Mouse1')) {
      a.heavy = true;
      a.heavySource = has('Mouse1') ? 'mouse' : 'key';
    }
    if (has('Space') || has('ShiftLeft') || has('ShiftRight')) a.dash = true;
    if (has('KeyQ') || has('KeyE')) a.ult = true;
    if (has('Escape') || has('KeyP')) a.pause = true;
    if (has('Digit1') || has('Numpad1')) a.switch1 = true;
    if (has('Digit2') || has('Numpad2')) a.switch2 = true;
    if (has('Digit3') || has('Numpad3')) a.switch3 = true;
    if (has('Tab')) a.switchCycle = true;
    if (has('KeyM')) a.mute = true;

    // Gamepad (standard mapping)
    try {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      let pad = null;
      for (const p of pads) { if (p && p.connected) { pad = p; break; } }
      if (pad) {
        const btn = (i) => !!(pad.buttons[i] && (pad.buttons[i].pressed || pad.buttons[i].value > 0.5));
        const edge = (name, pressed) => {
          const prev = !!this.padState[name];
          this.padState[name] = pressed;
          return pressed && !prev;
        };
        if (edge('atk', btn(2))) { a.attack = true; a.attackSource = 'pad'; }
        if (edge('heavy', btn(3))) { a.heavy = true; a.heavySource = 'pad'; }
        if (edge('dash', btn(0) || btn(1))) a.dash = true;
        if (edge('ult', btn(5) || btn(7))) a.ult = true;
        if (edge('pause', btn(9))) a.pause = true;
        if (edge('cycle', btn(4) || btn(6))) a.switchCycle = true;
      }
    } catch (_) { /* gamepad unavailable */ }

    this.actions = a;
    return a;
  }

  endFrame() {
    this.pending.clear();
    this.pendingSource = {};
  }

  moveVector() {
    let x = 0, y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
    try {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const p of pads) {
        if (p && p.connected && p.axes && p.axes.length >= 2) {
          const ax = p.axes[0], ay = p.axes[1];
          if (Math.abs(ax) > 0.18) x += ax;
          if (Math.abs(ay) > 0.18) y += ay;
          if (p.buttons[14] && p.buttons[14].pressed) x -= 1;
          if (p.buttons[15] && p.buttons[15].pressed) x += 1;
          if (p.buttons[12] && p.buttons[12].pressed) y -= 1;
          if (p.buttons[13] && p.buttons[13].pressed) y += 1;
          break;
        }
      }
    } catch (_) { /* ignore */ }
    // Virtual (touch joystick) movement goes last; combined vectors are re-normalized below.
    x += this.virtualMove.x;
    y += this.virtualMove.y;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y, len: Math.min(1, len) };
  }

  destroy() {
    for (const [t, type, fn, opts] of this._bound) t.removeEventListener(type, fn, opts);
    this._bound = [];
    this.clearVirtualMove();
  }
}

// Convenience static mirror so callers can use either `isTouchCapable()` or `Input.isTouchCapable()`.
Input.isTouchCapable = isTouchCapable;
