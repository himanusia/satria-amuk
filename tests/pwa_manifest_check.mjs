// PWA asset + manifest validator for Satria Amuk (tanpa dependensi / tanpa Playwright).
// Cek: public/manifest.webmanifest valid, semua ikon & screenshot ada dan dimensinya cocok
// dengan header PNG (IHDR bytes 16..24, big-endian), apple-touch-icon 180x180 opaque,
// dan maskable-512.png punya padding gelap #120c0a di zona luar + artwork di tengah.
//
// Jalankan: node tests/pwa_manifest_check.mjs   (exit 0 = semua PASS, 1 = ada FAIL)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const MANIFEST_PATH = path.join(PUBLIC, 'manifest.webmanifest');
const THEME = '#120c0a';
const THEME_RGB = [0x12, 0x0c, 0x0a];

let passed = 0;
const failures = [];
function ok(cond, msg, detail = '') {
  if (cond) {
    passed++;
    console.log(`  PASS  ${msg}${detail ? ` — ${detail}` : ''}`);
  } else {
    failures.push(msg);
    console.log(`  FAIL  ${msg}${detail ? ` — ${detail}` : ''}`);
  }
  return !!cond;
}
function section(title) {
  console.log(`\n== ${title} ==`);
}
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;

// ---------- PNG helpers ----------
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function parsePng(file) {
  if (!fs.existsSync(file)) return null;
  const buf = fs.readFileSync(file);
  if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIG)) return null;
  if (buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const bitDepth = buf[24];
  const colorType = buf[25];
  const interlace = buf[28];
  // cari chunk tRNS (transparansi pada PNG palette/grayscale)
  let hasTrns = false;
  let off = 8;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    if (type === 'tRNS') hasTrns = true;
    if (type === 'IEND') break;
    off += 12 + len;
  }
  const alpha = colorType === 4 || colorType === 6 || hasTrns;
  return { buf, width, height, bitDepth, colorType, interlace, alpha, size: buf.length };
}

// Decode PNG 8-bit RGB/RGBA non-interlaced (cukup untuk ikon hasil sips/Playwright).
function decodePng(png) {
  if (!png || png.bitDepth !== 8 || png.interlace !== 0) return null;
  if (png.colorType !== 2 && png.colorType !== 6) return null;
  const ch = png.colorType === 6 ? 4 : 3;
  const idat = [];
  let off = 8;
  while (off + 8 <= png.buf.length) {
    const len = png.buf.readUInt32BE(off);
    const type = png.buf.toString('ascii', off + 4, off + 8);
    if (type === 'IDAT') idat.push(png.buf.subarray(off + 8, off + 8 + len));
    if (type === 'IEND') break;
    off += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const W = png.width, H = png.height, stride = W * ch;
  const out = Buffer.alloc(stride * H);
  let pos = 0;
  for (let y = 0; y < H; y++) {
    const f = raw[pos++];
    const row = raw.subarray(pos, pos + stride);
    pos += stride;
    const cur = out.subarray(y * stride, (y + 1) * stride);
    const prev = y > 0 ? out.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? cur[x - ch] : 0;
      const b = prev ? prev[x] : 0;
      const c = prev && x >= ch ? prev[x - ch] : 0;
      let v = row[x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      cur[x] = v & 255;
    }
  }
  return { width: W, height: H, ch, data: out };
}

// Path relatif yang aman (harus tetap di dalam public/, tanpa leading slash / URL absolut)
function safePublicPath(src) {
  if (typeof src !== 'string' || !src) return { ok: false, why: 'src kosong' };
  if (/^[a-z][a-z0-9+.-]*:/i.test(src) || src.startsWith('//')) return { ok: false, why: 'URL absolut' };
  if (src.startsWith('/')) return { ok: false, why: 'path absolut (harus relatif terhadap manifest)' };
  const resolved = path.resolve(PUBLIC, src);
  if (resolved !== PUBLIC && !resolved.startsWith(PUBLIC + path.sep)) return { ok: false, why: 'keluar dari public/' };
  return { ok: true, file: resolved };
}

function checkRaster(src, sizes, opts = {}) {
  const p = safePublicPath(src);
  if (!ok(p.ok, `path relatif aman: ${src}`, p.why || '')) return null;
  if (!ok(fs.existsSync(p.file), `file ada: public/${src}`)) return null;
  const png = parsePng(p.file);
  if (!ok(!!png, `PNG valid: public/${src}`)) return null;
  const [w, h] = String(sizes).split('x').map(Number);
  ok(png.width === w && png.height === h, `dimensi ${src} = ${w}x${h}`, `terbaca ${png.width}x${png.height}`);
  const maxBytes = opts.maxBytes ?? 400 * 1024;
  ok(png.size > 0 && png.size <= maxBytes, `ukuran ${src} wajar`, `${kb(png.size)} (batas ${kb(maxBytes)})`);
  if (opts.opaque) ok(!png.alpha, `opaque (tanpa alpha): ${src}`, `colorType=${png.colorType}`);
  return png;
}

// ---------- 1. Manifest ----------
section('MANIFEST — public/manifest.webmanifest');
let manifest = null;
if (ok(fs.existsSync(MANIFEST_PATH), 'manifest.webmanifest ada')) {
  const raw = fs.readFileSync(MANIFEST_PATH, 'utf8');
  try {
    manifest = JSON.parse(raw);
    ok(true, 'JSON valid (JSON.parse)', `${Buffer.byteLength(raw, 'utf8')} byte`);
  } catch (e) {
    ok(false, 'JSON valid (JSON.parse)', e.message);
  }
}

if (manifest) {
  const eq = (key, val) => ok(JSON.stringify(manifest[key]) === JSON.stringify(val), `field "${key}"`, JSON.stringify(manifest[key]));
  eq('id', './');
  eq('name', 'Satria Amuk: Operasi Gebrak Koruptor');
  eq('short_name', 'Satria Amuk');
  ok(typeof manifest.description === 'string' && manifest.description.length >= 20, 'field "description" terisi', JSON.stringify(manifest.description));
  eq('lang', 'id');
  eq('dir', 'ltr');
  eq('start_url', './');
  eq('scope', './');
  eq('display', 'standalone');
  eq('display_override', ['fullscreen', 'standalone', 'minimal-ui']);
  eq('orientation', 'landscape');
  eq('background_color', THEME);
  eq('theme_color', THEME);
  eq('categories', ['games', 'action']);
  ok(/^#[0-9a-f]{6}$/i.test(manifest.background_color || ''), 'background_color hex valid', manifest.background_color);
  ok(/^#[0-9a-f]{6}$/i.test(manifest.theme_color || ''), 'theme_color hex valid', manifest.theme_color);
  ok(manifest.display_override[0] === 'fullscreen' && typeof manifest.display === 'string', 'display fallback ada saat display_override tak didukung', `display="${manifest.display}"`);

  section('IKON MANIFEST');
  ok(Array.isArray(manifest.icons), 'field "icons" berupa array', `${manifest.icons?.length ?? 0} entri`);
  const wantIcons = [
    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ];
  ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3, 'minimal 3 ikon (192 any, 512 any, 512 maskable)', `${manifest.icons?.length ?? 0} ikon`);
  for (const want of wantIcons) {
    const got = (manifest.icons || []).find((i) => i.src === want.src);
    if (!ok(!!got, `entri ikon ${want.src}`)) continue;
    ok(got.sizes === want.sizes, `  sizes ${want.src} = ${want.sizes}`, got.sizes);
    ok(got.type === want.type, `  type ${want.src} = ${want.type}`, got.type);
    ok(got.purpose === want.purpose, `  purpose ${want.src} = ${want.purpose}`, got.purpose);
    checkRaster(got.src, got.sizes, { opaque: true, maxBytes: 400 * 1024 });
  }
  // semua ikon yang dideklarasikan harus benar-benar ada & dimensinya cocok
  for (const icon of manifest.icons || []) {
    if (wantIcons.some((w) => w.src === icon.src)) continue;
    checkRaster(icon.src, icon.sizes, { opaque: icon.purpose !== 'any monochrome' });
  }

  section('SCREENSHOTS');
  ok(Array.isArray(manifest.screenshots) && manifest.screenshots.length >= 1, 'field "screenshots" berupa array', `${manifest.screenshots?.length ?? 0} entri`);
  const formFactors = new Set();
  for (const shot of manifest.screenshots || []) {
    ok(['wide', 'narrow'].includes(shot.form_factor), `form_factor "${shot.src}" valid`, shot.form_factor);
    ok(typeof shot.label === 'string' && shot.label.length > 0, `label "${shot.src}" terisi`, JSON.stringify(shot.label));
    ok(shot.type === 'image/png', `type "${shot.src}" = image/png`, shot.type);
    formFactors.add(shot.form_factor);
    checkRaster(shot.src, shot.sizes, { maxBytes: 1600 * 1024 });
  }
  ok(formFactors.has('wide'), 'ada screenshot "wide"', [...formFactors].join(', '));
  ok(formFactors.has('narrow'), 'ada screenshot "narrow"', [...formFactors].join(', '));
}

// ---------- 2. Apple touch icon ----------
section('APPLE TOUCH ICON');
const apple = checkRaster('icons/apple-touch-icon.png', '180x180', { opaque: true, maxBytes: 400 * 1024 });

// ---------- 3. Maskable safe zone ----------
section('MASKABLE-512 — padding #120c0a & artwork tengah');
const maskPng = parsePng(path.join(PUBLIC, 'icons/maskable-512.png'));
const maskImg = decodePng(maskPng);
if (ok(!!maskImg, 'maskable-512.png bisa didecode (8-bit RGB/RGBA)')) {
  const { width: W, height: H, ch, data } = maskImg;
  const at = (x, y) => {
    const i = (y * W + x) * ch;
    return [data[i], data[i + 1], data[i + 2]];
  };
  const near = (rgb, target, tol) => rgb.every((v, i) => Math.abs(v - target[i]) <= tol);
  ok(!maskPng.alpha, 'maskable opaque (tanpa alpha)', `colorType=${maskPng.colorType}`);

  const corners = [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]];
  const cornerVals = corners.map(([x, y]) => at(x, y));
  ok(cornerVals.every((c) => near(c, THEME_RGB, 4)), '4 sudut = #120c0a', cornerVals.map((c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('')).join(' '));

  // Zona luar 8% (≈ padding maskable) harus gelap #120c0a, bukan artwork.
  const band = Math.round(W * 0.08);
  let bandTotal = 0, bandBad = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (x >= band && x < W - band && y >= band && y < H - band) continue;
      bandTotal++;
      if (!near(at(x, y), THEME_RGB, 6)) bandBad++;
    }
  }
  ok(bandBad === 0, `padding luar ${band}px (${((band * 2 / W) * 100).toFixed(1)}%) seluruhnya #120c0a`, `${bandTotal} piksel diperiksa, ${bandBad} menyimpang`);

  // Tengah (60% area) harus berisi artwork: cukup banyak piksel terang & rata-rata jauh di atas background.
  const x0 = Math.round(W * 0.2), x1 = Math.round(W * 0.8), y0 = Math.round(H * 0.2), y1 = Math.round(H * 0.8);
  let sum = 0, n = 0, bright = 0, peak = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const [r, g, b] = at(x, y);
      const lum = (r + g + b) / 3;
      sum += lum; n++;
      if (lum > 110) bright++;
      if (lum > peak) peak = lum;
    }
  }
  const mean = sum / n;
  const brightFrac = bright / n;
  const bgLum = (THEME_RGB[0] + THEME_RGB[1] + THEME_RGB[2]) / 3;
  ok(mean > bgLum * 2.2, 'area tengah berisi artwork (rata-rata kecerahan > 2.2× background)', `rata-rata=${mean.toFixed(1)} vs bg=${bgLum.toFixed(1)}`);
  ok(brightFrac > 0.08, 'area tengah punya piksel terang artwork (judul/tokoh)', `${(brightFrac * 100).toFixed(1)}% piksel terang, puncak=${Math.round(peak)}`);
}

// ---------- 4. Info: tautan index.html (tidak menggagalkan test) ----------
section('INFO — tautan index.html (ditambahkan oleh lead, tidak wajib untuk test ini)');
const indexHtml = path.join(ROOT, 'index.html');
if (fs.existsSync(indexHtml)) {
  const html = fs.readFileSync(indexHtml, 'utf8');
  const hasManifest = /rel=["']manifest["']/.test(html);
  const hasApple = /rel=["']apple-touch-icon["']/.test(html);
  console.log(`  INFO  index.html ${hasManifest ? 'sudah' : 'BELUM'} menautkan manifest.webmanifest`);
  console.log(`  INFO  index.html ${hasApple ? 'sudah' : 'BELUM'} menautkan apple-touch-icon.png`);
  if (!hasManifest || !hasApple) console.log('  INFO  lihat docs/PWA.md untuk potongan <link> yang perlu ditambahkan.');
}

// ---------- Ringkasan ----------
console.log(`\nRingkasan: ${passed} PASS, ${failures.length} FAIL`);
if (failures.length) {
  console.log('Gagal:');
  for (const f of failures) console.log(`  - ${f}`);
  process.exit(1);
}
console.log('PASS — manifest & aset PWA Satria Amuk valid.');
