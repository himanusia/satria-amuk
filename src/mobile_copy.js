// SATRIA AMUK — mobile & touch microcopy.
// Pure data module: no imports, no side effects. Game code imports strings from here.
// Voice: punchy Indonesian gaul, satu semesta dengan src/lore.js. Hint <= 70 karakter.

export const TOUCH_COPY = {
  // --- Rotate overlay (gameplay portrait) + portrait chip ---
  rotateKicker: 'MODE LANDSCAPE',
  rotateTitle: 'PUTAR HP-MU, BRO!',
  rotateBody: 'Gebrak horde & bos lebih leluasa kalau layar mendatar. Kontrol sentuh otomatis aktif di mode landscape.',
  rotateButton: 'TETAP MAIN',
  rotateAria: 'Putar HP ke mode mendatar biar kontrol lebih lega.',
  portraitChip: 'PORTRAIT · PUTAR HP BIAR LEBIH LEGA',

  // --- First-run & contextual hints (<= 70 chars) ---
  firstHint: 'Joystick kiri buat jalan · tombol kanan buat gebrak!',
  hintSwitch: 'Tap kartu satria di kiri atas buat ganti satria.',
  hintUlt: 'Gauge NGAMUK penuh? Tap tombol NGAMUK!',
  hintHeavy: 'Tahan tombol GEBRAK buat kombo otomatis. Tombol BERAT nembus tameng.',
  hintDash: 'Tombol DASH bikin kebal sesaat — tembus serangan merah!',
  hintPause: 'Tap ❚❚ di kanan atas buat jeda, ♪ buat bisu.',
  hintAim: 'Diem bentar? Satria otomatis bidik musuh terdekat.',

  // --- Loading ---
  loadingKicker: 'JAGAT SATRIA PRESENTS',
  loading: 'Menyiapkan medan gebrakan…',
  loadingSlow: 'Masih menyiapkan… sabar dikit, bro.',

  // --- Touch controls: labels & aria ---
  btnAttack: 'GEBRAK',
  btnHeavy: 'BERAT',
  btnDash: 'DASH',
  btnUlt: 'NGAMUK',
  ultReady: 'SIAP!',
  joystickAria: 'Joystick gerak. Geser ke segala arah, lepas buat berhenti.',
  attackAria: 'Gebrak: serangan ringan. Tahan buat kombo otomatis.',
  heavyAria: 'Berat: jurus berat, tembus tameng.',
  dashAria: 'Dash: kebal sesaat, tembus serangan merah.',
  ultAria: 'Ngamuk: ultimate kalau gauge penuh.',
  pauseAria: 'Jeda',
  muteAria: 'Bisu atau nyalakan suara',

  // --- Toasts / feedback ---
  touchOnToast: 'Kontrol sentuh aktif.',
  touchOffToast: 'Kontrol sentuh dimatikan.',
  ultReadyToast: 'Gauge NGAMUK penuh! Tap tombol NGAMUK!',
  ultNotReadyToast: 'Gauge NGAMUK belum penuh, bro!',
  switchCooldownToast: 'Sabar, bro! Ganti satria bentar lagi.',

  // --- Settings (title & pause) ---
  settingsKicker: 'ATUR RASA NYAMAN',
  settingsTitle: 'PENGATURAN',
  qualityLabel: 'KUALITAS GRAFIS',
  qualityNote: 'HP kentang? Pilih HEMAT — tetap bisa gebrak, FPS lebih adem.',
  touchLabel: 'Kontrol Sentuh',
  touchToggleOn: 'Kontrol Sentuh: AUTO',
  touchToggleOff: 'Kontrol Sentuh: OFF',
  touchNote: 'Joystick & tombol sentuh muncul otomatis di layar sentuh.',
  hapticOn: 'Getar: ON',
  hapticOff: 'Getar: OFF',
  fullscreenLabel: 'LAYAR PENUH',
  fullscreenDesc: 'Sembunyikan bilah browser biar layar lebih lega.',
  fullscreenOnToast: 'Layar penuh aktif!',
  fullscreenOffToast: 'Balik ke layar biasa.',
  fullscreenFailToast: 'Layar penuh nggak didukung browser ini.',

  // --- Install / Home Screen ---
  installHint: 'Tambahkan ke Home Screen buat main layar penuh!',
  installIosHint: 'Di iPhone: tap ikon Share, lalu pilih Add to Home Screen.',
  installAction: 'PASANG',
  installDismiss: 'NANTI AJA',
};

export const HOWTO_TOUCH = [
  {
    keys: 'Joystick kiri',
    title: 'Jalan',
    desc: 'Geser ke segala arah. Lepas untuk berhenti.',
  },
  {
    keys: 'Tombol GEBRAK',
    title: 'Combo Ringan',
    desc: 'Tap buat gebrak. Tahan = kombo otomatis sampai 4 langkah.',
  },
  {
    keys: 'Tombol BERAT',
    title: 'Jurus Berat',
    desc: 'Jurus khas satria, tembus tameng Oknum Perisai. Cooldown singkat.',
  },
  {
    keys: 'Tombol DASH',
    title: 'Dash',
    desc: 'Kebal sesaat — tembus serangan merah. Kenari bisa dua kali.',
  },
  {
    keys: 'Tombol NGAMUK',
    title: 'Ngamuk',
    desc: 'Nyala saat gauge penuh. Tap buat ngamuk ke seluruh medan!',
  },
  {
    keys: 'Tap kartu satria',
    title: 'Ganti Satria',
    desc: 'Kartu di kiri atas. Bikin gelombang kejut dan selamatkan satria yang terdesak.',
  },
  {
    keys: '❚❚ / ♪ kanan atas',
    title: 'Jeda & Bisu',
    desc: 'Tap ❚❚ buat jeda dan ♪ buat bisu. Es teh dulu, lalu lanjut gebrak.',
  },
  {
    keys: 'Putar HP',
    title: 'Mode Landscape',
    desc: 'Miringkan HP biar layar lebih lega. Portrait? Tap TETAP MAIN buat lanjut.',
  },
];

export const MOBILE_TIPS = [
  'Diem sebentar = auto-aim: satria langsung bidik musuh terdekat.',
  'Tombol NGAMUK menyala saat gauge penuh. Tap buat sapu kerumunan!',
  'Tahan tombol GEBRAK buat kombo otomatis; jempol kiri bebas atur posisi.',
  'Miringkan HP biar tombol lebih lega. Kepepet portrait? Tap TETAP MAIN.',
  'HP nge-lag? Set kualitas grafis ke HEMAT di pengaturan biar makin ngebut.',
  'Mau hemat baterai? Matikan getar dan pakai kualitas HEMAT.',
];

export const QUALITY_LABELS = {
  auto: 'OTOMATIS',
  high: 'TINGGI',
  low: 'HEMAT',
};

export const QUALITY_DESC = {
  auto: 'Deteksi perangkat otomatis (disarankan).',
  high: 'Visual maksimal, butuh perangkat kencang.',
  low: 'FPS lebih stabil di HP kelas menengah/bawah.',
};
