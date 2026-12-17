// SATRIA AMUK 3D — shared toolkit (toon materials, ink outlines, helpers).
// World units = legacy 2D data pixels: X right, Y up, Z = legacy 2D y (toward camera/south).
// Arena: x 0..2200, z 0..1400. Hero height ~112, grunts ~68-84, bosses 130-320.
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
export const easeInOut = (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };
export const damp = (cur, target, lambda, dt) => lerp(cur, target, 1 - Math.exp(-lambda * dt));

export function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Toon materials + inverted-hull ink outlines
// ---------------------------------------------------------------------------
const gradCache = new Map();
export function toonGradient(steps = [105, 178, 235, 255]) {
  const key = steps.join(',');
  if (gradCache.has(key)) return gradCache.get(key);
  const data = new Uint8Array(steps.length);
  for (let i = 0; i < steps.length; i++) data[i] = steps[i];
  const tex = new THREE.DataTexture(data, steps.length, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter; tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false; tex.needsUpdate = true;
  gradCache.set(key, tex);
  return tex;
}

/** Cel-shaded material. color: hex/string/number. opts: emissive, emissiveIntensity, transparent, opacity, side, depthWrite, map, gradientMap */
export function toonMat(color, opts = {}) {
  const { emissive, emissiveIntensity, transparent, opacity, side, depthWrite, map, gradientMap, alphaTest, fog } = opts;
  const mat = new THREE.MeshToonMaterial({
    color: new THREE.Color(color),
    gradientMap: gradientMap || toonGradient(),
  });
  if (emissive !== undefined) { mat.emissive = new THREE.Color(emissive); mat.emissiveIntensity = emissiveIntensity !== undefined ? emissiveIntensity : 1; }
  if (transparent) { mat.transparent = true; mat.opacity = opacity !== undefined ? opacity : 1; }
  if (side !== undefined) mat.side = side;
  if (depthWrite === false) mat.depthWrite = false;
  if (map) mat.map = map;
  if (alphaTest !== undefined) mat.alphaTest = alphaTest;
  if (fog === false) mat.fog = false;
  return mat;
}

/** Unlit flat material for glow, ink, sky, decals, sprites. */
export function basicMat(color, opts = {}) {
  const { transparent, opacity, side, depthWrite, map, blending, vertexColors, alphaTest, fog, toneMapped } = opts;
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color) });
  if (transparent) { mat.transparent = true; mat.opacity = opacity !== undefined ? opacity : 1; }
  if (side !== undefined) mat.side = side;
  if (depthWrite === false) mat.depthWrite = false;
  if (map) mat.map = map;
  if (blending !== undefined) mat.blending = blending;
  if (vertexColors) mat.vertexColors = true;
  if (alphaTest !== undefined) mat.alphaTest = alphaTest;
  if (fog === false) mat.fog = false;
  if (toneMapped !== undefined) mat.toneMapped = toneMapped;
  return mat;
}

const inkCache = new Map();
export function inkMat(color = 0x1a0e0a) {
  const key = String(color);
  if (inkCache.has(key)) return inkCache.get(key);
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), side: THREE.BackSide });
  inkCache.set(key, mat);
  return mat;
}

/** Adds an inverted-hull ink outline child to a mesh. Returns the outline mesh. */
export function addOutline(mesh, scale = 1.05, color = 0x1a0e0a, opts = {}) {
  const o = new THREE.Mesh(mesh.geometry, inkMat(color));
  if (Array.isArray(scale)) o.scale.set(scale[0], scale[1], scale[2]); else o.scale.setScalar(scale);
  o.renderOrder = opts.renderOrder !== undefined ? opts.renderOrder : -1;
  o.userData.isOutline = true;
  o.frustumCulled = mesh.frustumCulled;
  mesh.add(o);
  return o;
}

/**
 * Shorthand mesh builder.
 * part(new THREE.BoxGeometry(...), 0xff0000, {pos:[x,y,z], rot:[rx,ry,rz], scale:1|[...], outline:1.05, emissive:0x..., transparent, opacity})
 */
export function part(geometry, color, opts = {}) {
  const mat = color && color.isMaterial ? color : toonMat(color, opts);
  const m = new THREE.Mesh(geometry, mat);
  if (opts.pos) m.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
  if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  if (opts.scale !== undefined) { if (typeof opts.scale === 'number') m.scale.setScalar(opts.scale); else m.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]); }
  if (opts.outline) addOutline(m, typeof opts.outline === 'number' ? opts.outline : 1.05, opts.outlineColor);
  if (opts.name) m.name = opts.name;
  if (opts.renderOrder !== undefined) m.renderOrder = opts.renderOrder;
  return m;
}

// ---------------------------------------------------------------------------
// Geometry shorthands (low-poly, cheap, stylized)
// ---------------------------------------------------------------------------
export const G = {
  box: (w, h, d) => new THREE.BoxGeometry(w, h, d),
  sphere: (r, ws = 12, hs = 9) => new THREE.SphereGeometry(r, ws, hs),
  capsule: (r, len, cs = 5, rs = 9) => new THREE.CapsuleGeometry(r, len, cs, rs),
  cyl: (rt, rb, h, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg),
  cone: (r, h, seg = 10) => new THREE.ConeGeometry(r, h, seg),
  torus: (r, tube, rs = 6, ts = 14, arc = TAU) => new THREE.TorusGeometry(r, tube, rs, ts, arc),
  plane: (w, h) => new THREE.PlaneGeometry(w, h),
  circle: (r, seg = 24) => new THREE.CircleGeometry(r, seg),
  ring: (ri, ro, seg = 24) => new THREE.RingGeometry(ri, ro, seg),
  tetra: (r) => new THREE.TetrahedronGeometry(r),
  octa: (r) => new THREE.OctahedronGeometry(r),
  dodeca: (r) => new THREE.DodecahedronGeometry(r),
};

// ---------------------------------------------------------------------------
// Textures & FX helpers
// ---------------------------------------------------------------------------
export function canvasTexture(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  if (opts.srgb !== false) tex.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) { tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(opts.repeat[0], opts.repeat[1]); }
  if (opts.anisotropy) tex.anisotropy = opts.anisotropy;
  tex.needsUpdate = true;
  return tex;
}

let _glowTex = null;
export function glowTexture() {
  if (_glowTex) return _glowTex;
  _glowTex = canvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.28, 'rgba(255,255,255,0.72)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  return _glowTex;
}

export function glowSprite(color = 0xffd24a, size = 100, opacity = 0.9, blending = THREE.AdditiveBlending) {
  const mat = new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(color), transparent: true, opacity, blending, depthWrite: false, depthTest: false });
  const s = new THREE.Sprite(mat);
  s.scale.set(size, size, 1);
  return s;
}

export function blobShadow(rx = 42, rz = 18, opacity = 0.34, y = 1.2) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 24), basicMat(0x000000, { transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.scale.set(rx, rz, 1);
  m.position.y = y;
  m.renderOrder = 1;
  m.userData.isBlobShadow = true;
  return m;
}

/** Returns a textured plane (vertical billboard) with crisp text sign; origin bottom-center. */
export function signBanner(text, opts = {}) {
  const { w = 220, h = 90, bg = '#b3261f', fg = '#fff3d6', border = '#1a0e0a', font = '900 46px Anton, Impact, sans-serif', rot = 0, twoSided = true } = opts;
  const tex = canvasTexture(w, h, (ctx) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    if (opts.stripes) { ctx.fillStyle = 'rgba(0,0,0,.14)'; for (let x = -h; x < w; x += 28) { ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + h, 0); ctx.lineTo(x + h + 12, 0); ctx.lineTo(x + 12, h); ctx.fill(); } }
    ctx.strokeStyle = border; ctx.lineWidth = Math.max(4, h * 0.06); ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth);
    ctx.fillStyle = fg; ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lines = String(text).split('\n');
    lines.forEach((ln, i) => ctx.fillText(ln, w / 2, h / 2 + (i - (lines.length - 1) / 2) * (h * 0.36)));
  });
  const mat = basicMat(0xffffff, { map: tex, transparent: true, side: twoSided ? THREE.DoubleSide : THREE.FrontSide });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.scale.set(1, 1, 1);
  return mesh;
}

export function disposeObject(root) {
  if (!root) return;
  root.traverse((o) => {
    if (o.geometry && !o.userData.sharedGeometry) { try { o.geometry.dispose(); } catch (_) { /* ignore */ } }
    if (o.material && o.material.isMaterial && !o.userData.sharedMaterial) {
      // only dispose if not a cached shared ink material
      let shared = false;
      for (const m of inkCache.values()) if (m === o.material) shared = true;
      if (!shared) { try { o.material.dispose(); } catch (_) { /* ignore */ } }
    }
  });
}

export { THREE };
