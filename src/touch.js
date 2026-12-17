// SATRIA AMUK — on-screen touch controls (floating joystick + action buttons).
// Pure ES module, zero dependencies. Builds its DOM inside the provided container
// and forwards gestures to the shared Input instance through the virtual-input API.
import { isTouchCapable } from './input.js';

export { isTouchCapable };

const STICK_RADIUS = 52;       // px the knob can travel from the base center
const STICK_DEADZONE = 0.14;   // normalized magnitude below which movement is zero
const ATTACK_REPEAT_MS = 170;  // auto-combo repeat while Attack is held

// Order matches the DOM contract: ult, heavy, dash, attack.
const ACTION_DEFS = [
  { action: 'ult', cls: 'touch-ult', glyph: 'Q', label: 'NGAMUK', code: 'KeyQ', haptic: 10, aria: 'Ngamuk, jurus pamungkas' },
  { action: 'heavy', cls: 'touch-heavy', glyph: 'K', label: 'BERAT', code: 'KeyK', haptic: 9, aria: 'Serangan berat' },
  { action: 'dash', cls: 'touch-dash', glyph: '⤢', label: 'DASH', code: 'Space', haptic: 0, aria: 'Dash, menghindar cepat' },
  { action: 'attack', cls: 'touch-attack', glyph: 'J', label: 'GEBRAK', code: 'KeyJ', haptic: 6, aria: 'Serangan ringan / combo' },
];

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function stopEvent(e) {
  try { e.preventDefault(); } catch (_) { /* ignore */ }
  try { e.stopPropagation(); } catch (_) { /* ignore */ }
}

export class TouchControls {
  constructor({ input = null, container = null, onAction = null } = {}) {
    this.input = input || null;
    this.onAction = typeof onAction === 'function' ? onAction : null;
    if (container && typeof container === 'string' && typeof document !== 'undefined') {
      try { container = document.querySelector(container); } catch (_) { container = null; }
    }
    this.container = container || null;

    // Public: true while controls are enabled (setEnabled(true)).
    this.active = false;
    this.stickActive = false; // true while a pointer is dragging the joystick
    this.haptics = true;      // toggled by setHaptics(false) (settings panel)

    this.dom = null;
    this.layer = null;
    this.stickEl = null;
    this.baseEl = null;
    this.knobEl = null;
    this.buttons = {};      // action -> button element
    this._entries = {};     // action -> { el, action, code, haptic, pointerId, timer }
    this._pointerButtons = new Map(); // pointerId -> entry

    this._stick = { id: null, ox: 0, oy: 0 };
    this._listeners = [];
    this._state = { ult: null, dash: null, heavy: null, locked: null };
    this._destroyed = false;
    this._lastVibrate = 0;

    if (this.container && typeof document !== 'undefined' && this.container.ownerDocument) {
      this._build();
    }
  }

  // ------------------------------------------------------------------ DOM

  _build() {
    const doc = this.container.ownerDocument || document;
    const buttonsHtml = ACTION_DEFS.map((d) =>
      `<button type="button" class="touch-btn ${d.cls}" data-touch="${d.action}" tabindex="-1" aria-label="${d.aria}">` +
      `<span class="touch-btn-glyph">${d.glyph}</span><span class="touch-btn-label">${d.label}</span></button>`
    ).join('');

    this.container.innerHTML =
      '<div class="touch-layer">' +
        '<div class="touch-stick" id="touch-stick" aria-label="Joystick gerak">' +
          '<div class="touch-stick-base"><span class="touch-stick-label">GERAK</span></div>' +
          '<div class="touch-stick-knob"></div>' +
        '</div>' +
        `<div class="touch-actions" role="group" aria-label="Tombol aksi">${buttonsHtml}</div>` +
      '</div>';

    this.dom = this.container.firstElementChild;
    this.layer = this.container.querySelector('.touch-layer') || this.dom;
    this.stickEl = this.container.querySelector('.touch-stick');
    this.baseEl = this.container.querySelector('.touch-stick-base');
    this.knobEl = this.container.querySelector('.touch-stick-knob');

    const setNoSelect = (el) => {
      if (!el || !el.style) return;
      el.style.userSelect = 'none';
      el.style.webkitUserSelect = 'none';
      el.style.webkitTouchCallout = 'none';
      el.style.touchAction = 'none';
    };
    if (this.layer && this.layer.style) {
      this.layer.style.webkitTapHighlightColor = 'transparent';
      this.layer.style.touchAction = 'none';
    }
    setNoSelect(this.stickEl);
    setNoSelect(this.baseEl);
    setNoSelect(this.knobEl);

    for (const def of ACTION_DEFS) {
      const el = this.container.querySelector(`.touch-btn[data-touch="${def.action}"]`);
      if (!el) continue;
      setNoSelect(el);
      this.buttons[def.action] = el;
      this._entries[def.action] = {
        el, action: def.action, code: def.code, haptic: def.haptic, pointerId: null, timer: null,
      };
    }

    // Hidden / inactive until setEnabled(true).
    this.container.classList.remove('active');
    this.container.setAttribute('aria-hidden', 'true');

    this._bind(doc);
  }

  _on(target, type, fn, opts) {
    if (!target || typeof target.addEventListener !== 'function') return;
    target.addEventListener(type, fn, opts);
    this._listeners.push([target, type, fn, opts]);
  }

  _bind(doc) {
    const win = doc.defaultView || (typeof window !== 'undefined' ? window : null);
    const stick = this.stickEl;

    if (stick) {
      this._on(stick, 'pointerdown', (e) => this._onStickDown(e));
      this._on(stick, 'pointermove', (e) => this._onStickMove(e), { passive: false });
      this._on(stick, 'pointerup', (e) => this._onStickUp(e));
      this._on(stick, 'pointercancel', (e) => this._onStickUp(e));
      this._on(stick, 'lostpointercapture', (e) => this._onStickUp(e));
      this._on(stick, 'contextmenu', stopEvent);
    }

    for (const entry of Object.values(this._entries)) {
      const el = entry.el;
      this._on(el, 'pointerdown', (e) => this._onBtnDown(entry, e));
      this._on(el, 'pointerup', (e) => this._onBtnUp(entry, e));
      this._on(el, 'pointercancel', (e) => this._onBtnUp(entry, e));
      this._on(el, 'lostpointercapture', (e) => this._onBtnUp(entry, e));
      this._on(el, 'pointerleave', (e) => this._onBtnLeave(entry, e));
      // Swallow ghost clicks so touch never double-fires / activates anything else.
      this._on(el, 'click', stopEvent);
      this._on(el, 'contextmenu', stopEvent);
    }

    if (win) {
      // Window-level fallbacks: cover the case where pointer capture is unavailable or
      // a synthetic PointerEvent is dispatched straight at window/document.
      this._on(win, 'pointermove', (e) => this._onStickMove(e), { passive: false });
      this._on(win, 'pointerup', (e) => { this._onStickUp(e); this._onWindowBtnUp(e); });
      this._on(win, 'pointercancel', (e) => { this._onStickUp(e); this._onWindowBtnUp(e); });
      this._on(win, 'blur', () => { if (this.active) this._resetInputs(false); });
    }
  }

  // --------------------------------------------------------------- public API

  // Enable / disable the whole control layer. Disabling resets stick, buttons, captures
  // and the virtual movement vector.
  setEnabled(enabled) {
    const on = !!enabled;
    this.active = on;
    if (!this.container || !this.layer) {
      if (!on) this._setMove(0, 0);
      return;
    }
    this.container.classList.toggle('active', on);
    this.container.setAttribute('aria-hidden', on ? 'false' : 'true');
    if (!on) {
      this._resetInputs(true);
      this._setLocked(false);
      try {
        const doc = this.container.ownerDocument || document;
        const ae = doc && doc.activeElement;
        if (ae && typeof ae.blur === 'function' && this.layer.contains(ae)) ae.blur();
      } catch (_) { /* ignore */ }
    }
  }

  // Optional: settings panel can silence haptic feedback without disabling controls.
  setHaptics(enabled) {
    this.haptics = enabled !== false;
  }

  // Called every frame while enabled. Reflects game state on the action buttons.
  // DOM writes are cached and only happen when a state string actually changes.
  update(game) {
    if (!this.layer || !this.stickEl) return;
    if (!game || typeof game !== 'object') return;

    const team = game.team;
    const hs = team && game.activeId != null ? team[game.activeId] : null;
    if (!hs) {
      this._applyState({ ult: null, dash: null, heavy: null, locked: null });
      return;
    }

    const musou = hs.musou == null ? 0 : Number(hs.musou) || 0;
    const dashCharges = hs.dashCharges == null ? 1 : Number(hs.dashCharges) || 0;
    const heavyCd = hs.heavyCd == null ? 0 : Number(hs.heavyCd) || 0;

    this._applyState({
      ult: musou >= 100 ? 'ready' : 'cooling',
      dash: dashCharges <= 0 ? 'cooling' : 'ok',
      heavy: heavyCd > 0 ? 'cooling' : 'ok',
      locked: typeof game.state === 'string' ? game.state !== 'playing' : null,
    });
  }

  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this.active = false;
    this._resetInputs(true);
    for (const [t, type, fn, opts] of this._listeners) {
      try { t.removeEventListener(type, fn, opts); } catch (_) { /* ignore */ }
    }
    this._listeners = [];
    if (this.container) {
      try {
        this.container.classList.remove('active');
        this.container.setAttribute('aria-hidden', 'true');
      } catch (_) { /* ignore */ }
      if (this.layer && this.layer.parentNode === this.container) {
        try { this.container.removeChild(this.layer); } catch (_) { /* ignore */ }
      }
    }
    this.dom = null;
    this.layer = null;
    this.stickEl = null;
    this.baseEl = null;
    this.knobEl = null;
    this.buttons = {};
    this._entries = {};
    this._pointerButtons.clear();
  }

  // ------------------------------------------------------------ stick logic

  _onStickDown(e) {
    if (!this.active || this._stick.id !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (typeof e.button === 'number' && e.button !== 0) return;
    try { e.preventDefault(); } catch (_) { /* ignore */ }

    const rect = this.stickEl.getBoundingClientRect();
    const ax = clamp(e.clientX - rect.left, 0, Math.max(0, rect.width));
    const ay = clamp(e.clientY - rect.top, 0, Math.max(0, rect.height));

    const s = this._stick;
    s.id = e.pointerId;
    s.ox = e.clientX;
    s.oy = e.clientY;
    this.stickActive = true;

    try { this.stickEl.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointer */ }
    this.stickEl.classList.add('active');

    // Floating base: recenter on the pointerdown point; expose px offsets as CSS vars
    // on `.touch-stick` and anchor base + knob directly so no extra CSS is required.
    this.stickEl.style.setProperty('--sx', `${ax}px`);
    this.stickEl.style.setProperty('--sy', `${ay}px`);
    this.stickEl.style.setProperty('--kx', '0px');
    this.stickEl.style.setProperty('--ky', '0px');
    if (this.baseEl) {
      this.baseEl.style.left = `${ax}px`;
      this.baseEl.style.top = `${ay}px`;
    }
    if (this.knobEl) {
      this.knobEl.style.left = `${ax}px`;
      this.knobEl.style.top = `${ay}px`;
      this.knobEl.style.transition = 'none';
      this.knobEl.style.transform = 'translate(-50%, -50%)';
    }
    this._setMove(0, 0);
  }

  _onStickMove(e) {
    if (this._stick.id === null || e.pointerId !== this._stick.id) return;
    if (e.cancelable) { try { e.preventDefault(); } catch (_) { /* ignore */ } }
    const dx = e.clientX - this._stick.ox;
    const dy = e.clientY - this._stick.oy;
    this._applyStickDelta(dx, dy);
  }

  _applyStickDelta(rawDx, rawDy) {
    let dx = Number.isFinite(rawDx) ? rawDx : 0;
    let dy = Number.isFinite(rawDy) ? rawDy : 0;
    const dist = Math.hypot(dx, dy);
    if (dist > STICK_RADIUS) {
      dx = (dx / dist) * STICK_RADIUS;
      dy = (dy / dist) * STICK_RADIUS;
    }

    if (this.stickEl) {
      this.stickEl.style.setProperty('--kx', `${dx}px`);
      this.stickEl.style.setProperty('--ky', `${dy}px`);
    }
    if (this.knobEl) {
      this.knobEl.style.transition = 'none';
      this.knobEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    }

    const mag = Math.min(1, Math.hypot(dx, dy) / STICK_RADIUS);
    let nx = 0;
    let ny = 0;
    if (mag >= STICK_DEADZONE && mag > 0) {
      // Rescale past the deadzone so movement ramps smoothly from 0 to 1.
      const scaled = (mag - STICK_DEADZONE) / (1 - STICK_DEADZONE);
      const ux = dx / Math.hypot(dx, dy);
      const uy = dy / Math.hypot(dx, dy);
      nx = ux * scaled;
      ny = uy * scaled;
    }
    this._setMove(nx, ny);
  }

  _onStickUp(e) {
    if (this._stick.id === null || e.pointerId !== this._stick.id) return;
    const pid = this._stick.id;
    this._stick.id = null;
    this.stickActive = false;
    try {
      if (this.stickEl.hasPointerCapture && this.stickEl.hasPointerCapture(pid)) {
        this.stickEl.releasePointerCapture(pid);
      }
    } catch (_) { /* ignore */ }
    if (this.stickEl) this.stickEl.classList.remove('active');
    // Knob glides back to base center (CSS transition), virtual movement resets to 0.
    if (this.stickEl) {
      this.stickEl.style.setProperty('--kx', '0px');
      this.stickEl.style.setProperty('--ky', '0px');
    }
    if (this.knobEl) {
      this.knobEl.style.transition = '';
      this.knobEl.style.transform = 'translate(-50%, -50%)';
    }
    this._setMove(0, 0);
  }

  // ----------------------------------------------------------- buttons logic

  _onBtnDown(entry, e) {
    if (!this.active) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (typeof e.button === 'number' && e.button !== 0) return;
    // Only preventDefault here (no stopPropagation): the game unlocks audio on a window pointerdown.
    try { e.preventDefault(); } catch (_) { /* ignore */ }
    if (entry.pointerId !== null) return;

    entry.pointerId = e.pointerId;
    this._pointerButtons.set(e.pointerId, entry);
    try { entry.el.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointer */ }
    entry.el.classList.add('pressed');

    if (entry.haptic) this._vibrate(entry.haptic);
    this._fire(entry);

    // Hold Attack to keep mashing combos. Heavy/Dash/Ult fire once per press.
    if (entry.action === 'attack' && entry.timer === null) {
      entry.timer = setInterval(() => {
        if (entry.pointerId === null || !this.active) return;
        this._fire(entry);
      }, ATTACK_REPEAT_MS);
    }
  }

  _onBtnUp(entry, e) {
    if (entry.pointerId === null || e.pointerId !== entry.pointerId) return;
    this._releaseEntry(entry, true);
  }

  _onBtnLeave(entry, e) {
    if (entry.pointerId === null || e.pointerId !== entry.pointerId) return;
    let captured = false;
    try { captured = !!(entry.el.hasPointerCapture && entry.el.hasPointerCapture(e.pointerId)); } catch (_) { /* ignore */ }
    if (!captured) this._releaseEntry(entry, false);
  }

  _onWindowBtnUp(e) {
    const entry = this._pointerButtons.get(e.pointerId);
    if (entry && entry.pointerId === e.pointerId) this._releaseEntry(entry, true);
  }

  _releaseEntry(entry, releaseCapture) {
    const pid = entry.pointerId;
    entry.pointerId = null;
    if (entry.timer !== null) {
      clearInterval(entry.timer);
      entry.timer = null;
    }
    if (pid !== null) this._pointerButtons.delete(pid);
    try { entry.el.classList.remove('pressed'); } catch (_) { /* ignore */ }
    if (releaseCapture && pid !== null) {
      try {
        if (entry.el.hasPointerCapture && entry.el.hasPointerCapture(pid)) {
          entry.el.releasePointerCapture(pid);
        }
      } catch (_) { /* ignore */ }
    }
  }

  _fire(entry) {
    const code = entry.code;
    try {
      if (this.input && typeof this.input.virtualPress === 'function') {
        this.input.virtualPress(code);
      }
    } catch (_) { /* ignore */ }
    try {
      if (this.onAction) this.onAction(entry.action);
    } catch (_) { /* ignore */ }
  }

  _vibrate(ms) {
    try {
      if (!this.haptics) return;
      if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      if (now - this._lastVibrate < 20) return; // never buzz continuously
      this._lastVibrate = now;
      navigator.vibrate(ms);
    } catch (_) { /* ignore */ }
  }

  // ------------------------------------------------------------- state sync

  _applyState(next) {
    const prev = this._state;

    if (next.ult !== prev.ult) {
      prev.ult = next.ult;
      const el = this.buttons.ult;
      if (el) {
        el.classList.toggle('ready', next.ult === 'ready');
        el.classList.toggle('cooling', next.ult === 'cooling');
      }
    }
    if (next.dash !== prev.dash) {
      prev.dash = next.dash;
      const el = this.buttons.dash;
      if (el) el.classList.toggle('cooling', next.dash === 'cooling');
    }
    if (next.heavy !== prev.heavy) {
      prev.heavy = next.heavy;
      const el = this.buttons.heavy;
      if (el) el.classList.toggle('cooling', next.heavy === 'cooling');
    }
    if (next.locked !== prev.locked) {
      prev.locked = next.locked;
      this._setLocked(next.locked === true);
    }
  }

  _setLocked(locked) {
    if (this.layer) this.layer.classList.toggle('locked', !!locked);
    if (!locked) this._state.locked = false;
  }

  // ------------------------------------------------------------- reset paths

  _setMove(x, y) {
    try {
      if (!this.input) return;
      if (x === 0 && y === 0) {
        if (typeof this.input.clearVirtualMove === 'function') this.input.clearVirtualMove();
        else if (typeof this.input.setVirtualMove === 'function') this.input.setVirtualMove(0, 0);
      } else if (typeof this.input.setVirtualMove === 'function') {
        this.input.setVirtualMove(x, y);
      }
    } catch (_) { /* ignore */ }
  }

  _resetInputs(clearAnchor) {
    // Stick
    const s = this._stick;
    const pid = s.id;
    s.id = null;
    this.stickActive = false;
    if (pid !== null && this.stickEl) {
      try {
        if (this.stickEl.hasPointerCapture && this.stickEl.hasPointerCapture(pid)) {
          this.stickEl.releasePointerCapture(pid);
        }
      } catch (_) { /* ignore */ }
    }
    if (this.stickEl) this.stickEl.classList.remove('active');
    if (this.stickEl) {
      this.stickEl.style.setProperty('--kx', '0px');
      this.stickEl.style.setProperty('--ky', '0px');
    }
    if (clearAnchor && this.stickEl) {
      this.stickEl.style.removeProperty('--sx');
      this.stickEl.style.removeProperty('--sy');
      this.stickEl.style.removeProperty('--kx');
      this.stickEl.style.removeProperty('--ky');
      if (this.baseEl) { this.baseEl.style.left = ''; this.baseEl.style.top = ''; }
      if (this.knobEl) {
        this.knobEl.style.left = '';
        this.knobEl.style.top = '';
        this.knobEl.style.transition = '';
        this.knobEl.style.transform = '';
      }
    } else if (this.knobEl) {
      this.knobEl.style.transition = '';
      this.knobEl.style.transform = 'translate(-50%, -50%)';
    }

    // Buttons
    for (const entry of Object.values(this._entries)) {
      if (entry.pointerId !== null || entry.timer !== null) this._releaseEntry(entry, true);
      else if (entry.el) entry.el.classList.remove('pressed');
    }
    this._pointerButtons.clear();

    this._setMove(0, 0);
  }
}

TouchControls.isTouchCapable = isTouchCapable;
