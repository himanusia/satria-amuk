# PWA / Mobile Assets — Satria Amuk

Status: **aset & manifest siap** (test: `82 PASS, 0 FAIL`). Worker aset tidak mengubah `index.html`, `src/`, maupun `package.json`; tautan `<link>` di bagian 2 sudah ditambahkan lead di `index.html` (dan langsung terdeteksi oleh test).

Tujuan: pengguna Android/iOS bisa **"Tambahkan ke Layar Utama" / "Instal aplikasi"** dan membuka game sebagai app standalone (tanpa address bar), dengan ikon & splash yang benar.

## 1. Yang ditambahkan

| File | Ukuran | Isi |
|---|---|---|
| `public/manifest.webmanifest` | 1,1 KB | Manifest installable: `name`, `short_name`, `start_url`/`scope` relatif `./`, `display: standalone` + `display_override`, `orientation: landscape`, warna `#120c0a`, 3 ikon, 2 screenshot |
| `public/icons/icon-192.png` | 57.0 KB | 192×192, opaque, dari `art/cover.png` (`sips -z 192 192`) — indikator installability Chrome |
| `public/icons/icon-512.png` | 239.6 KB | 512×512, opaque, salinan identik `art/cover.png` — ikon utama/splash |
| `public/icons/maskable-512.png` | 187.5 KB | 512×512, opaque, `purpose: maskable`: latar `#120c0a`, artwork 388px (≈76%) di tengah dengan bingkai emas & sudut membulat; seluruh konten penting (menara, judul, tagline, tokoh) berada di dalam safe zone lingkaran 80% |
| `public/icons/apple-touch-icon.png` | 51.4 KB | 180×180, opaque, dari `art/cover.png` (`sips -z 180 180`) — ikon iOS |
| `tests/pwa_manifest_check.mjs` | — | Validator tanpa dependensi: JSON manifest, field wajib, keberadaan file, dimensi PNG (IHDR), ukuran, opaque, padding gelap & artwork maskable |

Semua ikon < 250 KB (batas ideal 400 KB). Screenshot memakai aset yang sudah ada: `art/banner.png` (1280×720, wide) dan `art/cover.png` (512×512, narrow). Semua path di manifest relatif (`./`, `icons/...`, `art/...`) sehingga aman di root maupun subpath.

## 2. Tautan yang perlu ditambahkan di `index.html`

Sisipkan di `<head>` (dekat `<link rel="icon" ...>` yang sudah ada di baris 15–16). Tiga baris pertama wajib; sisanya opsional:

```html
<!-- Wajib untuk PWA / Add to Home Screen -->
<link rel="manifest" href="./manifest.webmanifest" />
<link rel="icon" type="image/png" sizes="192x192" href="./icons/icon-192.png" />
<link rel="apple-touch-icon" href="./icons/apple-touch-icon.png" />

<!-- Opsional: warna UI browser & status bar -->
<meta name="theme-color" content="#120c0a" />
<meta name="mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
<meta name="apple-mobile-web-app-title" content="Satria Amuk" />
```

Jangan hapus `favicon.svg` yang lama; `icon-192.png` melengkapinya untuk browser/perangkat yang tidak membaca SVG. Setelah `index.html` ditautkan, test akan menampilkan `index.html sudah menautkan ...` (informasi saja, bukan syarat lulus).

## 3. Perilaku instalasi

**Android (Chrome / Edge / Samsung Internet)**
- Buka `https://satria-amuk.plupin.com` → menu **⋮** → **Instal aplikasi** / **Tambahkan ke Layar Utama**.
- Dengan manifest + ikon 192 & 512 yang valid, Chrome memasangnya sebagai WebAPK: ikon adaptif diambil dari `maskable-512.png` (aman untuk mask lingkaran/squircle/persegi membulat), nama **Satria Amuk**, splash screen berlatar `#120c0a`, orientasi landscape, layar penuh (`display_override: fullscreen → standalone → minimal-ui`), tanpa address bar.
- Entri `screenshots` dipakai Chrome untuk bottom sheet instalasi yang lebih kaya (banner wide + sampul).

**iOS / iPadOS (Safari)**
- Buka situs di Safari → tombol **Bagikan** → **Tambahkan ke Layar Utama**.
- Safari memakai `apple-touch-icon.png` 180×180 (opaque; iOS membulatkan sudutnya otomatis) dan nama dari manifest / `apple-mobile-web-app-title`. Setelah ditambahkan, game terbuka standalone tanpa chrome Safari.

**Desktop (Chrome / Edge, opsional)**
- Ikon instal di address bar / menu **Instal Satria Amuk…** muncul karena manifest memenuhi syarat `standalone` + ikon 192/512.

## 4. Batasan

- **Tanpa service worker / offline**: tidak ada cache aset. Game selalu dimuat dari host statis Plupin (`public/` disalin ke root `dist/`); tanpa koneksi game tidak bisa dibuka. Karena itu tombol install kustom via `beforeinstallprompt` tidak diandalkan — arahkan pengguna ke menu browser.
- **iOS**: splash screen memakai tampilan default (belum ada `apple-touch-startup-image`); kunci orientasi landscape di manifest dihormati Android, tetapi bisa diabaikan iOS pada beberapa versi iPhone.
- **Screenshot "narrow"** memakai `art/cover.png` 512×512 (persegi) karena belum ada tangkapan portrait khusus. Manifest tetap valid; jika nanti ada PNG potret (mis. 1080×1920), ganti `src`/`sizes` entri `narrow` di manifest.
- **Content-Type**: `manifest.webmanifest` harus tersaji 200 dari host (idealnya `application/manifest+json`). Cek setelah deploy dengan `curl -sI https://satria-amuk.plupin.com/manifest.webmanifest`.

## 5. Regenerasi ikon

Dari root repo (butuh `sips` bawaan macOS dan Playwright Chromium yang sudah dipakai `tests/browser.mjs`):

```bash
mkdir -p public/icons

# icon-512: salinan identik cover 512x512
cp public/art/cover.png public/icons/icon-512.png

# icon-192 & apple-touch-icon (opaque, tanpa alpha)
sips -z 192 192 public/art/cover.png --out public/icons/icon-192.png >/dev/null
sips -z 180 180 public/art/cover.png --out public/icons/apple-touch-icon.png >/dev/null
```

`maskable-512.png` dirender lewat Playwright (HTML 512×512, `deviceScaleFactor: 1`, latar `#120c0a`, artwork 388px ≈ 76% di tengah). Simpan skrip berikut sebagai `/tmp/make_maskable.mjs`, lalu jalankan `node /tmp/make_maskable.mjs` dari root repo:

```js
// Simpan sebagai /tmp/make_maskable.mjs lalu jalankan dari root repo: node /tmp/make_maskable.mjs
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const { launch } = await import(pathToFileURL(process.cwd() + '/tests/browser.mjs').href);
const cover = 'data:image/png;base64,' + fs.readFileSync('public/art/cover.png').toString('base64');

const html = `<!doctype html><html><head><style>
  html,body{margin:0;width:512px;height:512px;overflow:hidden;background:#120c0a}
  .stage{position:relative;width:512px;height:512px;background:radial-gradient(circle at 50% 46%,#26150e 0%,#180e0b 44%,#120c0a 70%)}
  .badge{position:absolute;left:59px;top:59px;width:394px;height:394px;box-sizing:border-box;padding:3px;border-radius:51px;
    background:linear-gradient(180deg,#ffe08a 0%,#f6b93b 56%,#c9862a 100%);
    box-shadow:0 12px 28px rgba(0,0,0,.62),0 0 0 1px rgba(0,0,0,.35)}
  .art{position:relative;width:388px;height:388px;border-radius:48px;overflow:hidden;background:#120c0a}
  .art img{display:block;width:388px;height:388px;object-fit:cover}
  .art::after{content:"";position:absolute;inset:0;border-radius:48px;box-shadow:inset 0 0 0 2px rgba(18,12,10,.55)}
</style></head><body><div class="stage"><div class="badge"><div class="art"><img src="${cover}" alt=""></div></div></div></body></html>`;

const b = await launch();
const p = await b.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 1 });
await p.setContent(html, { waitUntil: 'load' });
await p.evaluate(() => document.querySelector('img').decode());
await p.screenshot({ path: 'public/icons/maskable-512.png', clip: { x: 0, y: 0, width: 512, height: 512 } });
await b.close();
console.log('OK public/icons/maskable-512.png');
```

Skrip di atas sudah diuji: menghasilkan `maskable-512.png` yang identik byte-per-byte dengan file saat ini. Jika `art/cover.png` berubah, ulangi seluruh langkah lalu jalankan validator.

## 6. Verifikasi

```bash
node tests/pwa_manifest_check.mjs
```

Yang diperiksa (82 assertion):

- **Manifest**: ada, `JSON.parse` valid, field `id`, `name`, `short_name`, `description`, `lang`, `dir`, `start_url`, `scope`, `display`, `display_override`, `orientation`, `background_color`, `theme_color`, `categories` sesuai; semua `src` relatif & aman (tidak keluar dari `public/`).
- **Ikon manifest**: 3 entri (192 any, 512 any, 512 maskable) — `sizes`/`type`/`purpose` cocok dengan file; PNG valid; dimensi dari header IHDR (bytes 16–24, big-endian) sama dengan `sizes`; file ≤ 400 KB; opaque (tanpa alpha).
- **Screenshots**: `wide` & `narrow` ada, `form_factor`/`label`/`type` valid, `art/banner.png` = 1280×720, `art/cover.png` = 512×512, ukuran wajar.
- **Apple touch icon**: `public/icons/apple-touch-icon.png` ada, PNG 180×180, opaque, ≤ 400 KB.
- **Maskable safe zone**: decode piksel `maskable-512.png` — 4 sudut & seluruh bingkai luar 8% (41 px) tepat `#120c0a`; area tengah 60% terbukti berisi artwork (rata-rata kecerahan 71.8 vs background 13.3; 27.2% piksel terang).
- **Info**: status tautan manifest/apple-touch-icon di `index.html` (tidak menggagalkan test).

## 7. Checklist deploy untuk lead

1. Tambahkan `<link>` di `index.html` (bagian 2).
2. Build & deploy ke Plupin, lalu cek:
   ```bash
   curl -sI https://satria-amuk.plupin.com/manifest.webmanifest   # harus 200
   curl -sI https://satria-amuk.plupin.com/icons/maskable-512.png # harus 200, image/png
   ```
3. Di Chrome desktop: DevTools → **Application → Manifest** (tanpa error, ikon & screenshot tampil) → **Lighthouse** (PWA installable).
4. Uji nyata: Android Chrome (menu ⋮ → Instal aplikasi) dan iOS Safari (Bagikan → Tambahkan ke Layar Utama).
