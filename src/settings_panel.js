// ==========================================================================
// SATRIA AMUK — Settings panel (self-contained, vanilla ES module, no imports)
// Persists to localStorage under 'satria_amuk_settings_v1' and broadcasts
// window CustomEvent('satria:settings', { detail: settings }) on every change.
// ==========================================================================

export const SETTINGS_KEY = 'satria_amuk_settings_v1';

export const DEFAULT_SETTINGS = {
  quality: 'auto',
  touch: 'auto',
  haptics: true,
  shake: true,
  muted: false,
};

const QUALITY_VALUES = ['auto', 'high', 'low'];
const TOUCH_VALUES = ['auto', 'on', 'off'];
const SETTINGS_EVENT = 'satria:settings';

let _panelUid = 0;

function _asBool(value, fallback) {
  return typeof value === 'boolean' ? value : fallback;
}

// Merge an arbitrary (possibly corrupt) object over a known-good base.
function _sanitize(raw, base) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    quality: QUALITY_VALUES.includes(src.quality) ? src.quality : base.quality,
    touch: TOUCH_VALUES.includes(src.touch) ? src.touch : base.touch,
    haptics: _asBool(src.haptics, base.haptics),
    shake: _asBool(src.shake, base.shake),
    muted: _asBool(src.muted, base.muted),
  };
}

function _readStored() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const text = localStorage.getItem(SETTINGS_KEY);
    if (!text) return null;
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (_) {
    return null;
  }
}

function _writeStored(settings) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return true;
  } catch (_) {
    return false;
  }
}

function _clearStored() {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(SETTINGS_KEY);
  } catch (_) {
    /* private mode / storage disabled */
  }
}

function _dispatch(settings) {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent(SETTINGS_EVENT, { detail: { ...settings } }));
    }
  } catch (_) {
    /* ignore */
  }
}

// ---- Public settings API ------------------------------------------------

/** Read persisted settings merged over defaults. Never throws (private mode safe). */
export function loadSettings() {
  return _sanitize(_readStored(), DEFAULT_SETTINGS);
}

/** Merge a partial patch over current settings, persist, broadcast, return updated settings. */
export function saveSettings(patch) {
  const current = loadSettings();
  const next = _sanitize(patch, current);
  _writeStored(next);
  _dispatch(next);
  return { ...next };
}

/** Clear persisted settings, restore defaults, broadcast, return defaults. */
export function resetSettings() {
  _clearStored();
  const next = { ...DEFAULT_SETTINGS };
  _dispatch(next);
  return { ...next };
}

/**
 * Device heuristic (no imports, guarded): touch + coarse pointer OR mobile UA
 * OR small screen with touch. A touch-enabled laptop with a fine pointer and
 * desktop UA is NOT treated as mobile.
 */
export function isMobileDevice() {
  try {
    if (typeof navigator === 'undefined') return false;
    const ua = String(navigator.userAgent || '');
    const mobileUA = /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile|Windows Phone|Silk|Kindle/i.test(ua);
    const maxTouch = Number(navigator.maxTouchPoints || navigator.msMaxTouchPoints || 0);
    const touch = maxTouch > 0 || (typeof window !== 'undefined' && 'ontouchstart' in window);
    let coarse = false;
    try {
      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        coarse = !!window.matchMedia('(pointer: coarse)').matches;
      }
    } catch (_) {
      coarse = false;
    }
    let small = false;
    if (typeof window !== 'undefined') {
      const w = Number(window.innerWidth) || 0;
      const h = Number(window.innerHeight) || 0;
      small = Math.min(w, h) <= 820;
    }
    return (touch && coarse) || mobileUA || (small && touch);
  } catch (_) {
    return false;
  }
}

function _isMobileDevice() {
  return isMobileDevice();
}

/** Resolved render quality: 'high' | 'low'. */
export function effectiveQuality(settings = loadSettings()) {
  const s = settings && typeof settings === 'object' ? settings : loadSettings();
  if (s.quality === 'high' || s.quality === 'low') return s.quality;
  try {
    if (_isMobileDevice()) return 'low';
    const cores = typeof navigator !== 'undefined' ? Number(navigator.hardwareConcurrency) : NaN;
    if (Number.isFinite(cores) && cores > 0 && cores <= 4) return 'low';
  } catch (_) {
    /* ignore */
  }
  return 'high';
}

/** Resolved touch-controls state. */
export function touchEnabled(settings = loadSettings()) {
  const s = settings && typeof settings === 'object' ? settings : loadSettings();
  if (s.touch === 'on') return true;
  if (s.touch === 'off') return false;
  return _isMobileDevice();
}

function _autoQualityReason() {
  try {
    if (_isMobileDevice()) return 'perangkat mobile';
    const cores = typeof navigator !== 'undefined' ? Number(navigator.hardwareConcurrency) : NaN;
    if (Number.isFinite(cores) && cores > 0 && cores <= 4) return 'CPU ≤ 4 inti';
  } catch (_) {
    /* ignore */
  }
  return 'perangkat kuat';
}

// ---- Panel ---------------------------------------------------------------

const DEFAULT_STATUS = 'Tersimpan otomatis di perangkat ini.';

export class SettingsPanel {
  /**
   * @param {Element|string} container host element where the overlay is appended
   * @param {{ onClose?: () => void, onOpen?: () => void, audio?: { isMuted?: () => boolean, setMuted?: (b: boolean) => void } }} [opts]
   */
  constructor(container, opts = {}) {
    const host = typeof container === 'string' ? document.querySelector(container) : container;
    if (!host || typeof host.appendChild !== 'function') {
      throw new Error('SettingsPanel: container element not found');
    }
    this.container = host;
    this.opts = opts || {};
    this.audio = this.opts.audio || null;
    this._open = false;
    this._destroyed = false;
    this._prevFocus = null;
    this._settings = loadSettings();
    this._resetArmed = false;
    this._resetTimer = 0;
    this._statusTimer = 0;
    this._id = 'sp-' + (++_panelUid);
    this._build();
    this._bind();
    this.refresh();
  }

  // ---- DOM ---------------------------------------------------------------

  _template() {
    const id = this._id;
    return `
<div class="sp-card" role="dialog" aria-modal="true" aria-labelledby="${id}-title" tabindex="-1">
  <header class="sp-head">
    <div class="sp-head-copy">
      <span class="sp-kicker" id="${id}-kicker"><i class="sp-kicker-bars" aria-hidden="true"></i>PENGATURAN</span>
      <h2 class="sp-title" id="${id}-title">ATUR GAME</h2>
    </div>
    <span class="sp-head-mark" aria-hidden="true"></span>
    <button type="button" class="settings-close sp-close" aria-label="Tutup pengaturan" title="Tutup (Esc)"><span aria-hidden="true">✕</span></button>
  </header>
  <div class="sp-body">
    <div class="sp-grid">

      <article class="sp-row sp-row--wide sp-row--quality" data-row="quality">
        <div class="sp-row-main">
          <div class="sp-row-head">
            <span class="sp-idx" aria-hidden="true">01</span>
            <div class="sp-row-copy">
              <h3 class="sp-label">Kualitas Grafis</h3>
              <p class="sp-desc">Pilih sesuai perangkatmu.</p>
            </div>
          </div>
          <div class="sp-seg" role="group" aria-label="Kualitas grafis" data-seg="quality">
            <button type="button" class="sp-seg-btn" data-sp="quality" data-value="auto" aria-pressed="true">OTOMATIS</button>
            <button type="button" class="sp-seg-btn" data-sp="quality" data-value="high" aria-pressed="false">TINGGI</button>
            <button type="button" class="sp-seg-btn" data-sp="quality" data-value="low" aria-pressed="false">HEMAT</button>
          </div>
        </div>
        <p class="sp-note" data-sp="quality-note" aria-live="polite"></p>
      </article>

      <article class="sp-row" data-row="touch">
        <div class="sp-row-main">
          <div class="sp-row-head">
            <span class="sp-idx" aria-hidden="true">02</span>
            <div class="sp-row-copy">
              <h3 class="sp-label">Kontrol Sentuh</h3>
              <p class="sp-desc">Tombol virtual di layar sentuh.</p>
            </div>
          </div>
          <div class="sp-seg" role="group" aria-label="Kontrol sentuh" data-seg="touch">
            <button type="button" class="sp-seg-btn" data-sp="touch" data-value="auto" aria-pressed="true">AUTO</button>
            <button type="button" class="sp-seg-btn" data-sp="touch" data-value="on" aria-pressed="false">ON</button>
            <button type="button" class="sp-seg-btn" data-sp="touch" data-value="off" aria-pressed="false">OFF</button>
          </div>
        </div>
        <p class="sp-note" data-sp="touch-note" aria-live="polite"></p>
      </article>

      <article class="sp-row" data-row="haptics">
        <div class="sp-row-main">
          <div class="sp-row-head">
            <span class="sp-idx" aria-hidden="true">03</span>
            <div class="sp-row-copy">
              <h3 class="sp-label">Getaran (Haptik)</h3>
              <p class="sp-desc">Getaran singkat saat aksi berat.</p>
            </div>
          </div>
          <button type="button" class="sp-toggle" data-sp="haptics" aria-pressed="true" aria-label="Getaran (haptik)">
            <span class="sp-toggle-knob" aria-hidden="true"></span>
            <span class="sp-toggle-txt" data-sp="haptics-txt" aria-hidden="true">ON</span>
          </button>
        </div>
        <p class="sp-note" data-sp="haptics-note" aria-live="polite"></p>
      </article>

      <article class="sp-row" data-row="shake">
        <div class="sp-row-main">
          <div class="sp-row-head">
            <span class="sp-idx" aria-hidden="true">04</span>
            <div class="sp-row-copy">
              <h3 class="sp-label">Guncangan Kamera</h3>
              <p class="sp-desc">Efek guncang saat hantaman keras.</p>
            </div>
          </div>
          <button type="button" class="sp-toggle" data-sp="shake" aria-pressed="true" aria-label="Guncangan kamera">
            <span class="sp-toggle-knob" aria-hidden="true"></span>
            <span class="sp-toggle-txt" data-sp="shake-txt" aria-hidden="true">ON</span>
          </button>
        </div>
        <p class="sp-note" data-sp="shake-note">Matikan kalau pusing/ingin lebih tenang.</p>
      </article>

      <article class="sp-row" data-row="fullscreen">
        <div class="sp-row-main">
          <div class="sp-row-head">
            <span class="sp-idx" aria-hidden="true">05</span>
            <div class="sp-row-copy">
              <h3 class="sp-label">Layar Penuh</h3>
              <p class="sp-desc">Main lebih fokus tanpa bilah browser.</p>
            </div>
          </div>
          <button type="button" class="sp-btn sp-btn--full" data-sp="fullscreen" aria-pressed="false">MASUK LAYAR PENUH</button>
        </div>
        <p class="sp-note" data-sp="fullscreen-note" aria-live="polite"></p>
      </article>

      <article class="sp-row sp-row--wide sp-row--sound" data-row="sound">
        <div class="sp-row-main">
          <div class="sp-row-head">
            <span class="sp-idx" aria-hidden="true">06</span>
            <div class="sp-row-copy">
              <h3 class="sp-label">Suara</h3>
              <p class="sp-desc">Musik &amp; efek suara game.</p>
            </div>
          </div>
          <button type="button" class="sp-btn sp-btn--sound" data-sp="mute" aria-pressed="false">♪ SUARA: ON</button>
        </div>
        <p class="sp-note" data-sp="mute-note" aria-live="polite"></p>
      </article>

    </div>
  </div>
  <footer class="sp-foot">
    <p class="sp-status" data-sp="status" role="status" aria-live="polite">${DEFAULT_STATUS}</p>
    <button type="button" class="sp-reset" data-action="reset">RESET PENGATURAN</button>
  </footer>
</div>`;
  }

  _build() {
    const overlay = document.createElement('div');
    overlay.className = 'settings-overlay sp-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML = this._template();
    this.container.appendChild(overlay);
    this.overlay = overlay;

    const q = (sel) => overlay.querySelector(sel);
    const qa = (sel) => Array.from(overlay.querySelectorAll(sel));
    this._els = {
      card: q('.sp-card'),
      close: q('.settings-close'),
      body: q('.sp-body'),
      status: q('[data-sp="status"]'),
      reset: q('[data-action="reset"]'),
      qualityRow: q('[data-row="quality"]'),
      qualityBtns: qa('[data-sp="quality"]'),
      qualityNote: q('[data-sp="quality-note"]'),
      touchBtns: qa('[data-sp="touch"]'),
      touchNote: q('[data-sp="touch-note"]'),
      hapticsBtn: q('[data-sp="haptics"]'),
      hapticsTxt: q('[data-sp="haptics-txt"]'),
      hapticsNote: q('[data-sp="haptics-note"]'),
      shakeBtn: q('[data-sp="shake"]'),
      shakeTxt: q('[data-sp="shake-txt"]'),
      shakeNote: q('[data-sp="shake-note"]'),
      fsBtn: q('[data-sp="fullscreen"]'),
      fsNote: q('[data-sp="fullscreen-note"]'),
      muteBtn: q('[data-sp="mute"]'),
      muteNote: q('[data-sp="mute-note"]'),
    };
  }

  _bind() {
    const els = this._els;
    const overlay = this.overlay;

    const NATIVE_KEYS = new Set(['Tab', 'Escape', 'Esc', 'Enter', ' ', 'Spacebar']);

    this._onKeyDown = (e) => {
      if (!this._open || this._destroyed) return;
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
        this.close();
        return;
      }
      if (e.key === 'Tab') {
        const items = this._focusables();
        if (items.length) {
          const first = items[0];
          const last = items[items.length - 1];
          const active = document.activeElement;
          if (!overlay.contains(active)) {
            e.preventDefault();
            (e.shiftKey ? last : first).focus();
          } else if (e.shiftKey && active === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && active === last) {
            e.preventDefault();
            first.focus();
          }
        }
        // Hide Tab from game hotkey listeners; native focus traversal still runs when not wrapping.
        e.stopPropagation();
        return;
      }
      // Arrow keys belong to the segmented control only while one of its buttons is focused
      // (the group handler stops propagation itself). Every other gameplay hotkey (WASD, M, P,
      // digits, …) is shielded so it cannot fire the game behind the panel.
      const inSeg = typeof e.key === 'string' && e.key.indexOf('Arrow') === 0 && document.activeElement &&
        document.activeElement.classList && document.activeElement.classList.contains('sp-seg-btn');
      if (!NATIVE_KEYS.has(e.key) && !inSeg && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.stopPropagation();
      }
    };

    this._onFsChange = () => {
      if (!this._destroyed) this._updateFullscreen();
    };

    this._onSettingsEvent = (e) => {
      if (this._destroyed) return;
      this._handleExternal(e && e.detail);
    };

    window.addEventListener('keydown', this._onKeyDown, true);
    document.addEventListener('fullscreenchange', this._onFsChange);
    window.addEventListener(SETTINGS_EVENT, this._onSettingsEvent);

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) this.close();
    });
    els.close.addEventListener('click', () => this.close());

    els.qualityBtns.forEach((btn) => btn.addEventListener('click', () => this._selectSegment(btn)));
    els.touchBtns.forEach((btn) => btn.addEventListener('click', () => this._selectSegment(btn)));

    // Arrow-key navigation inside each segmented group.
    overlay.querySelectorAll('.sp-seg').forEach((seg) => {
      seg.addEventListener('keydown', (e) => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
        const btns = Array.from(seg.querySelectorAll('.sp-seg-btn'));
        const i = btns.indexOf(document.activeElement);
        if (i < 0) return;
        e.preventDefault();
        e.stopPropagation();
        const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
        const next = btns[(i + dir + btns.length) % btns.length];
        next.focus();
        next.click();
      });
    });

    els.hapticsBtn.addEventListener('click', () => {
      const cur = !!(this._settings && this._settings.haptics);
      this._commit({ haptics: !cur });
    });
    els.shakeBtn.addEventListener('click', () => {
      const cur = !!(this._settings && this._settings.shake);
      this._commit({ shake: !cur });
    });
    els.fsBtn.addEventListener('click', () => {
      this._toggleFullscreen();
    });
    els.muteBtn.addEventListener('click', () => {
      this._toggleMute();
    });
    els.reset.addEventListener('click', () => {
      this._onResetClick();
    });
  }

  // ---- State helpers -----------------------------------------------------

  _focusables() {
    if (!this.overlay) return [];
    return Array.from(
      this.overlay.querySelectorAll('button:not([disabled]):not([hidden]), [href], [tabindex]:not([tabindex="-1"])')
    ).filter((el) => el.offsetParent !== null || el === document.activeElement);
  }

  _setStatus(text, isWarn = false) {
    const el = this._els && this._els.status;
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('is-warn', !!isWarn);
    el.classList.remove('is-fresh');
    void el.offsetWidth;
    el.classList.add('is-fresh');
    clearTimeout(this._statusTimer);
    this._statusTimer = setTimeout(() => {
      if (el && el.classList) el.classList.remove('is-fresh');
    }, 420);
  }

  _commit(patch) {
    const next = saveSettings(patch);
    this._settings = next;
    this._render();
    return next;
  }

  _selectSegment(btn) {
    const key = btn.dataset.sp;
    const value = btn.dataset.value;
    if (key !== 'quality' && key !== 'touch') return;
    const current = this._settings || loadSettings();
    if (current[key] === value) {
      this._render();
      return;
    }
    this._commit({ [key]: value });
  }

  // Called for every 'satria:settings' event (from this panel or elsewhere).
  _handleExternal(detail) {
    const current = this._settings || loadSettings();
    const next = _sanitize(detail, current);
    if (this.audio) {
      try {
        const curM = typeof this.audio.isMuted === 'function' ? this.audio.isMuted() : undefined;
        if (typeof curM === 'boolean' && curM !== next.muted && typeof this.audio.setMuted === 'function') {
          this.audio.setMuted(next.muted);
        }
      } catch (_) {
        /* ignore audio errors */
      }
    }
    this._settings = next;
    this._render();
  }

  _toggleMute() {
    const cur = !!(this._settings && this._settings.muted);
    const next = !cur;
    if (this.audio && typeof this.audio.setMuted === 'function') {
      try {
        this.audio.setMuted(next);
      } catch (_) {
        /* ignore audio errors */
      }
    }
    this._commit({ muted: next });
  }

  _fsSupported() {
    try {
      return (
        typeof document !== 'undefined' &&
        document.fullscreenEnabled !== false &&
        !!document.documentElement &&
        typeof document.documentElement.requestFullscreen === 'function'
      );
    } catch (_) {
      return false;
    }
  }

  _updateFullscreen() {
    const els = this._els;
    if (!els || !els.fsBtn) return;
    const supported = this._fsSupported();
    let active = false;
    try {
      active = !!(supported && document.fullscreenElement);
    } catch (_) {
      active = false;
    }
    els.fsBtn.hidden = !supported;
    els.fsBtn.disabled = !supported;
    els.fsBtn.textContent = active ? 'KELUAR LAYAR PENUH' : 'MASUK LAYAR PENUH';
    els.fsBtn.setAttribute('aria-pressed', String(active));
    els.fsBtn.classList.toggle('active', active);
    els.fsNote.classList.toggle('sp-note--warn', !supported);
    if (!supported) {
      els.fsNote.textContent = 'Layar penuh tidak didukung di browser ini.';
    } else if (active) {
      els.fsNote.textContent = 'Layar penuh aktif — tekan tombol atau Esc untuk keluar.';
    } else {
      els.fsNote.textContent = 'Isi seluruh layar tanpa bilah browser.';
    }
  }

  async _toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        if (typeof document.exitFullscreen === 'function') {
          const p = document.exitFullscreen();
          if (p && typeof p.then === 'function') await p;
        }
      } else if (typeof document.documentElement.requestFullscreen === 'function') {
        const p = document.documentElement.requestFullscreen();
        if (p && typeof p.then === 'function') await p;
      }
    } catch (_) {
      this._setStatus('Layar penuh tidak tersedia di browser ini.', true);
    }
    if (!this._destroyed) this._updateFullscreen();
  }

  _disarmReset() {
    clearTimeout(this._resetTimer);
    this._resetTimer = 0;
    this._resetArmed = false;
    const btn = this._els && this._els.reset;
    if (btn) {
      btn.classList.remove('armed');
      btn.textContent = 'RESET PENGATURAN';
    }
  }

  _onResetClick() {
    const btn = this._els.reset;
    if (!this._resetArmed) {
      this._resetArmed = true;
      btn.classList.add('armed');
      btn.textContent = 'YAKIN? TEKAN LAGI';
      this._setStatus('Tekan sekali lagi untuk mengembalikan semua pengaturan.', true);
      clearTimeout(this._resetTimer);
      this._resetTimer = setTimeout(() => {
        if (this._destroyed) return;
        this._disarmReset();
        this._setStatus(DEFAULT_STATUS);
      }, 3500);
      return;
    }
    this._disarmReset();
    const s = resetSettings(); // dispatches event → syncs audio mute + renders
    this._settings = s;
    this._render();
    this._setStatus('Pengaturan dikembalikan ke bawaan.');
  }

  // ---- Render ------------------------------------------------------------

  _render() {
    if (this._destroyed || !this._els) return;
    const s = this._settings || loadSettings();
    const els = this._els;

    // 1. Quality
    const eff = effectiveQuality(s);
    els.qualityRow.dataset.effective = eff;
    els.qualityBtns.forEach((b) => {
      const on = b.dataset.value === s.quality;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    if (s.quality === 'auto') {
      const reason = _autoQualityReason();
      els.qualityNote.innerHTML =
        eff === 'low'
          ? `Otomatis → <b>HEMAT</b> (${reason}) — FPS lebih stabil di HP kelas menengah.`
          : `Otomatis → <b>TINGGI</b> (${reason}) — Visual maksimal.`;
    } else if (s.quality === 'high') {
      els.qualityNote.innerHTML = 'Aktif: <b>TINGGI</b> — Visual maksimal.';
    } else {
      els.qualityNote.innerHTML = 'Aktif: <b>HEMAT</b> — FPS lebih stabil di HP kelas menengah.';
    }

    // 2. Touch controls
    els.touchBtns.forEach((b) => {
      const on = b.dataset.value === s.touch;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const touchOn = touchEnabled(s);
    if (s.touch === 'auto') {
      els.touchNote.innerHTML = touchOn
        ? 'Otomatis → <b>AKTIF</b> di perangkat sentuh.'
        : 'Otomatis → <b>NONAKTIF</b> — perangkat ini tanpa layar sentuh.';
    } else if (s.touch === 'on') {
      els.touchNote.innerHTML = 'Kontrol sentuh <b>selalu aktif</b>, termasuk di desktop.';
    } else {
      els.touchNote.innerHTML = 'Kontrol sentuh <b>dimatikan</b> di semua perangkat.';
    }

    // 3. Haptics
    els.hapticsBtn.classList.toggle('active', s.haptics);
    els.hapticsBtn.setAttribute('aria-pressed', String(s.haptics));
    els.hapticsTxt.textContent = s.haptics ? 'ON' : 'OFF';
    els.hapticsNote.textContent = touchOn
      ? s.haptics
        ? 'Aktif — perangkat sentuh bergetar saat aksi berat.'
        : 'Mati — tanpa getaran saat bermain.'
      : 'Kontrol sentuh nonaktif — getaran tidak berpengaruh.';

    // 4. Camera shake
    els.shakeBtn.classList.toggle('active', s.shake);
    els.shakeBtn.setAttribute('aria-pressed', String(s.shake));
    els.shakeTxt.textContent = s.shake ? 'ON' : 'OFF';
    els.shakeNote.textContent = s.shake
      ? 'Aktif. Matikan kalau pusing/ingin lebih tenang.'
      : 'Mati — kamera lebih tenang.';

    // 6. Sound
    const muted = !!s.muted;
    els.muteBtn.classList.toggle('active', muted);
    els.muteBtn.setAttribute('aria-pressed', String(muted));
    els.muteBtn.textContent = muted ? '♪ SUARA: OFF' : '♪ SUARA: ON';
    els.muteNote.textContent = muted
      ? 'Suara mati — musik & efek suara dibisukan.'
      : 'Suara nyala — musik & efek suara terdengar.';

    // 5. Fullscreen
    this._updateFullscreen();
  }

  // ---- Public API --------------------------------------------------------

  open() {
    if (this._destroyed) return;
    if (this._open) {
      this.refresh();
      this._focusClose();
      return;
    }
    this._prevFocus = document.activeElement && typeof document.activeElement.focus === 'function' ? document.activeElement : null;
    this._open = true;
    this._disarmReset();
    this.overlay.classList.add('open', 'active');
    this.overlay.setAttribute('aria-hidden', 'false');
    this.refresh();
    this._setStatus(DEFAULT_STATUS);
    void this.overlay.offsetWidth; // flush styles so focus lands on the visible close button
    this._focusClose();
    if (typeof this.opts.onOpen === 'function') {
      try {
        this.opts.onOpen();
      } catch (_) {
        /* ignore callback errors */
      }
    }
  }

  _focusClose() {
    const btn = this._els && this._els.close;
    if (!btn) return;
    try {
      btn.focus({ preventScroll: true });
    } catch (_) {
      try {
        btn.focus();
      } catch (__) {
        /* ignore */
      }
    }
  }

  close() {
    if (this._destroyed || !this._open) return;
    this._open = false;
    this._disarmReset();
    this.overlay.classList.remove('open', 'active');
    this.overlay.setAttribute('aria-hidden', 'true');
    try {
      if (this.overlay.contains(document.activeElement) && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
    } catch (_) {
      /* ignore */
    }
    const prev = this._prevFocus;
    this._prevFocus = null;
    if (prev && prev !== document.body && document.contains(prev) && typeof prev.focus === 'function') {
      try {
        prev.focus({ preventScroll: true });
      } catch (_) {
        /* ignore */
      }
    }
    if (typeof this.opts.onClose === 'function') {
      try {
        this.opts.onClose();
      } catch (_) {
        /* ignore callback errors */
      }
    }
  }

  toggle() {
    if (this._open) this.close();
    else this.open();
  }

  isOpen() {
    return !!this._open;
  }

  /** Reload settings from storage (and audio.isMuted, if provided) and re-render all controls. */
  refresh() {
    if (this._destroyed) return;
    let s = loadSettings();
    if (this.audio) {
      try {
        const am = typeof this.audio.isMuted === 'function' ? this.audio.isMuted() : undefined;
        if (typeof am === 'boolean' && am !== s.muted) {
          s = saveSettings({ muted: am }); // broadcasts; _handleExternal renders
          return;
        }
      } catch (_) {
        /* ignore audio errors */
      }
    }
    this._settings = s;
    this._render();
  }

  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this._open = false;
    clearTimeout(this._resetTimer);
    clearTimeout(this._statusTimer);
    try {
      window.removeEventListener('keydown', this._onKeyDown, true);
    } catch (_) {
      /* ignore */
    }
    try {
      document.removeEventListener('fullscreenchange', this._onFsChange);
    } catch (_) {
      /* ignore */
    }
    try {
      window.removeEventListener(SETTINGS_EVENT, this._onSettingsEvent);
    } catch (_) {
      /* ignore */
    }
    if (this.overlay && this.overlay.parentNode) this.overlay.parentNode.removeChild(this.overlay);
    this.overlay = null;
    this._els = null;
  }
}
