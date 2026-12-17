// SATRIA AMUK 3D — pooled 3D particle system (musou action FX).
// World units follow the 3D arena: X right, Y up, Z toward camera. One ParticleSystem3D instance
// owns fixed-capacity CPU pools + GPU buffers (Points shaders, billboarded instanced quads,
// InstancedMesh chunks/coins/bubbles) so gameplay bursts never allocate per particle.
//
//   const fx = new ParticleSystem3D(scene, { max: 1400 });
//   fx.burst(x, y, z, { type: 'spark', count: 18, colors: [0xffd24a, 0xffffff] });
//   fx.update(dt, time);   // every frame
//   fx.stats();            // { active, max }
//   fx.clear(); fx.dispose();
//
// burst opts: count=12, colors (hex/CSS/THREE.Color), speed, size, life, gravity, up, spread,
//   dirX/dirY/dirZ, cone, type='spark', floorY=0, drag, sizeVar, lifeVar, delay=0.
//   - with no dir: directions are isotropic; with dir: random cone of half-angle `cone` radians
//     around dir (cone=1 ≈ 57°, cone=0 = straight). `spread` scales random speed (0.32..1× speed),
//     `up` adds an upward kick. gravity pulls down along -Y (negative = buoyant).
//   - `size` is an approximate world-unit diameter. Omitted options use tasteful per-type
//     defaults (e.g. smoke 66, paper 38, rainarrow 26, bubble 22, coin 14, debris 14, spark 5);
//     point sprites (spark/ember/star/dot) are drawn at 5× size for hot, readable streaks/dots.
//   - colors default per type: bright gold/white for spark/star/coin, warm greys for smoke,
//     wood/metal for debris, cyan for bubble, near-white tints for the green/gold "Rp" notes.
//   - delay (seconds) holds a particle invisible before it starts; lifeVar/sizeVar are relative ±.
//   - solid types bounce/settle on y=floorY; smoke/embers float. rainarrow ignores speed/dir and
//     falls from y+315..380 onto (x, floorY, z) over `life` (≈0.35–0.55s), respecting delay.
//   - at capacity, the oldest live particles (across all types) are recycled automatically.
//   - optional ctor opts: { rng, viewportHeight } and fx.setViewportHeight(px) for offscreen targets.
//
// Types: spark | dot | ember | smoke | paper | debris | bubble | coin | star | rainarrow
import { THREE, canvasTexture, toonMat } from './kit.js';

const TAU = Math.PI * 2;
const PI = Math.PI;

const clampN = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerpN = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => {
  if (a === b) return x < a ? 0 : 1;
  const t = clampN((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const finite = (v, d) => (Number.isFinite(+v) ? +v : d);

const TYPE_LIST = ['spark', 'dot', 'ember', 'smoke', 'paper', 'debris', 'bubble', 'coin', 'star', 'rainarrow'];

// Per-type defaults are used whenever the matching burst() option is undefined. `size` is a
// diameter-ish world unit (point sprites multiply it by uPointScale=4 for a readable sprite).
const TYPE_DEF = {
  spark: {
    colors: [0xffd24a, 0xffffff, 0xff9a3a, 0xfff2b0], speed: 380, size: 5, life: 0.5,
    gravity: 600, up: 180, drag: 1.2, sizeVar: 0.5, lifeVar: 0.4, restitution: 0.38, friction: 0.62,
  },
  dot: {
    colors: [0xffd24a, 0xffffff, 0xff7a3a, 0x53d6ff], speed: 340, size: 6.0, life: 0.52,
    gravity: 760, up: 170, drag: 1.35, sizeVar: 0.45, lifeVar: 0.35, restitution: 0.3, friction: 0.55,
  },
  ember: {
    colors: [0xff8a24, 0xffbf45, 0xff5a1a, 0xffe08a], speed: 65, size: 5.2, life: 1.7,
    gravity: -38, up: 85, drag: 0.55, sizeVar: 0.45, lifeVar: 0.35,
  },
  smoke: {
    colors: [0xd2c1b0, 0xae9c8c, 0xe4d0b8, 0x958477], speed: 42, size: 66, life: 1.2,
    gravity: -22, up: 48, drag: 1.8, sizeVar: 0.3, lifeVar: 0.35,
  },
  paper: {
    colors: [0xffffff, 0xfff2c8, 0xd9ffe2, 0xffffff], speed: 190, size: 38, life: 1.75,
    gravity: 260, up: 320, drag: 1.45, sizeVar: 0.22, lifeVar: 0.22,
  },
  debris: {
    colors: [0xb9824a, 0x8f5f36, 0xa9b2bd, 0x6f7a85, 0x7a4f2c], speed: 320, size: 14, life: 1.15,
    gravity: 1100, up: 280, drag: 0.55, sizeVar: 0.4, lifeVar: 0.25, restitution: 0.42, friction: 0.68,
  },
  bubble: {
    colors: [0x7fe9ff, 0xaef7ff, 0x46d4ff], speed: 30, size: 22, life: 1.45,
    gravity: -95, up: 70, drag: 0.65, sizeVar: 0.35, lifeVar: 0.3,
  },
  coin: {
    colors: [0xffd24a, 0xffe680, 0xffb52e, 0xfff0a8], speed: 220, size: 14, life: 1.2,
    gravity: 1000, up: 410, drag: 0.45, sizeVar: 0.25, lifeVar: 0.22, restitution: 0.42, friction: 0.7,
  },
  star: {
    colors: [0xffe98a, 0xffd24a, 0xffffff, 0x9fe8ff], speed: 150, size: 10, life: 0.9,
    gravity: 60, up: 110, drag: 1.3, sizeVar: 0.35, lifeVar: 0.3, restitution: 0.2, friction: 0.6,
  },
  rainarrow: {
    colors: [0xffb23a, 0xff5a1a, 0xffe08a], speed: 0, size: 26, life: 0.45,
    gravity: 0, up: 0, drag: 0, sizeVar: 0.16, lifeVar: 0.16, floorY: 0,
  },
};

const POINT_SCALE = 5.0;

// ---------------------------------------------------------------------------
// CPU particle record (every field is initialized once → stable hidden class)
// ---------------------------------------------------------------------------
class Particle {
  constructor() {
    this.alive = false;
    this.serial = 0;
    this.type = 'spark';
    this.slot = 0;

    this.x = 0; this.y = 0; this.z = 0;
    this.ox = 0; this.oy = 0; this.oz = 0;
    this.tx = 0; this.ty = 0; this.tz = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;

    this.age = 0; this.life = 1; this.delayLeft = 0;
    this.size = 1;
    this.r = 1; this.g = 1; this.b = 1;

    this.gravity = 0; this.drag = 0; this.floorY = 0;
    this.restitution = 0.35; this.friction = 0.6;

    this.rot = 0; this.rotV = 0;
    this.tumble = 0; this.tumbleV = 0;
    this.spin = 0; this.spinV = 0;
    this.tilt = 0; this.roll = 0;

    this.phase = 0; this.freq = 0; this.wobble = 0;
    this.flutterAmp = 0; this.seed = 0; this.variant = 0;

    this.w = 1; this.h = 1; this.d = 1;
    this.rest = false; this.settled = false; this.restT = 0; this.bounces = 0;
  }
}

// ---------------------------------------------------------------------------
// Shaders — point sprites (additive sparks/embers/stars + opaque-ish toon dots)
// ---------------------------------------------------------------------------
const POINT_VERT = /* glsl */ `
attribute vec3 aColor;
attribute vec3 aVel;
attribute float aSize;
attribute float aAlpha;
attribute float aShape;
attribute float aAngle;
uniform float uViewportH;
uniform float uPointScale;
uniform float uMaxPoint;
varying vec3 vColor;
varying float vAlpha;
varying float vShape;
varying float vAngle;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float dist = max(1.0, -mv.z);
  float px = aSize * uPointScale * projectionMatrix[1][1] * uViewportH * 0.5 / dist;
  gl_PointSize = clamp(px, 1.0, uMaxPoint);
  vColor = aColor;
  vAlpha = aAlpha;
  vShape = aShape;
  float ang = aAngle;
  if (aShape < 0.5) {
    vec3 vv = (modelViewMatrix * vec4(aVel, 0.0)).xyz;
    vec2 vs = vec2(projectionMatrix[0][0] * vv.x, projectionMatrix[1][1] * vv.y);
    if (dot(vs, vs) > 1e-8) ang = atan(vs.y, vs.x);
  }
  vAngle = ang;
}
`;

const POINT_FRAG_ADD = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vShape;
varying float vAngle;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  p.y = -p.y;
  float c = cos(vAngle), s = sin(vAngle);
  p = mat2(c, -s, s, c) * (p * 2.0);
  float r = length(p);
  if (r > 1.08) discard;
  vec3 col;
  float a;
  if (vShape < 0.5) {
    // hot motion streak (long axis = +x, rotated to screen-space velocity)
    float ax = abs(p.x);
    float ay = abs(p.y);
    float ends = max(1.0 - ax * ax, 0.0);
    float halo = pow(ends, 1.25) * (1.0 - smoothstep(0.18, 0.96, ay));
    float core = exp(-ay * ay * 42.0) * pow(ends, 1.45);
    a = clamp(halo * 0.92 + core * 1.08, 0.0, 1.35);
    col = mix(vColor, vec3(1.0, 0.96, 0.82), clamp(core * 0.95 + halo * 0.1, 0.0, 1.0));
  } else if (vShape < 1.5) {
    // 4-point additive sparkle
    float armX = exp(-abs(p.y) * 15.0) * (1.0 - smoothstep(0.28, 1.0, abs(p.x)));
    float armY = exp(-abs(p.x) * 15.0) * (1.0 - smoothstep(0.28, 1.0, abs(p.y)));
    float diag = (exp(-abs(p.x - p.y) * 11.0) + exp(-abs(p.x + p.y) * 11.0)) * (1.0 - smoothstep(0.15, 1.0, r)) * 0.38;
    float glow = pow(max(1.0 - r, 0.0), 2.6) * 0.55;
    float core = 1.0 - smoothstep(0.06, 0.32, r);
    a = clamp(armX * 0.95 + armY * 0.95 + diag + glow + core * 1.05, 0.0, 1.35);
    col = mix(vColor, vec3(1.0, 0.98, 0.92), clamp(core * 0.55 + (armX + armY) * 0.06, 0.0, 0.9));
  } else {
    // soft glowing ember
    float halo = pow(max(1.0 - r, 0.0), 2.25);
    float core = 1.0 - smoothstep(0.06, 0.44, r);
    a = clamp(halo * 0.72 + core * 1.05, 0.0, 1.3);
    col = mix(vColor, vec3(1.0, 0.95, 0.78), clamp(core * 0.9, 0.0, 1.0));
  }
  float alpha = clamp(a * vAlpha, 0.0, 1.0);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const POINT_FRAG_NORM = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vAngle;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  p.y = -p.y;
  float r = length(p) * 2.0;
  if (r > 1.04) discard;
  float outline = 1.0 - smoothstep(0.86, 0.99, r);
  float inner = 1.0 - smoothstep(0.69, 0.82, r);
  float hi = 1.0 - smoothstep(0.04, 0.36, length(p - vec2(-0.15, 0.16)));
  vec3 ink = vec3(0.014, 0.008, 0.008);
  float shade = 1.0 - 0.16 * smoothstep(0.12, 0.8, length(p - vec2(0.14, -0.14)));
  vec3 col = mix(ink, vColor * shade, inner);
  col = mix(col, vec3(1.0), hi * 0.42 * inner);
  float alpha = outline * vAlpha;
  if (alpha < 0.008) discard;
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ---------------------------------------------------------------------------
// Billboards — smoke
// ---------------------------------------------------------------------------
const SMOKE_VERT = /* glsl */ `
attribute vec3 aPos;
attribute vec3 aColor;
attribute vec2 aSize;
attribute float aRot;
attribute float aAlpha;
attribute float aSeed;
uniform float uTime;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
void main() {
  vec4 mv = modelViewMatrix * vec4(aPos, 1.0);
  float c = cos(aRot), s = sin(aRot);
  vec2 q = position.xy;
  vec2 p = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * aSize;
  p *= 1.0 + 0.035 * sin(uTime * 3.0 + aSeed * 31.0);
  mv.xy += p;
  gl_Position = projectionMatrix * mv;
  vUv = uv;
  vColor = aColor;
  vAlpha = aAlpha;
  vSeed = aSeed;
}
`;

const SMOKE_FRAG = /* glsl */ `
uniform sampler2D uMap;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
void main() {
  vec2 uv = vUv;
  float flip = floor(vSeed * 4.0);
  if (flip == 1.0 || flip == 3.0) uv.x = 1.0 - uv.x;
  if (flip >= 2.0) uv.y = 1.0 - uv.y;
  vec4 t = texture2D(uMap, uv);
  float alpha = t.a * vAlpha;
  if (alpha < 0.004) discard;
  vec3 col = vColor * (0.95 + t.rgb * 1.15);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ---------------------------------------------------------------------------
// Billboards — fluttering banknotes (atlas: 0 green Rp, 1 gold Rp)
// ---------------------------------------------------------------------------
const PAPER_VERT = /* glsl */ `
attribute vec3 aPos;
attribute vec3 aColor;
attribute vec2 aSize;
attribute float aRot;
attribute float aAlpha;
attribute vec4 aParams; // x: variant, y: signed flip, z: bend phase, w: shade
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vShade;
varying float vBend;
void main() {
  vec4 mv = modelViewMatrix * vec4(aPos, 1.0);
  vec2 q = position.xy;
  float bend = sin((q.x + 0.5) * 3.14159265 + aParams.z * 6.28318) * 0.085;
  q.y += bend;
  q.x *= aParams.y;
  vec2 p = q * aSize;
  float c = cos(aRot), s = sin(aRot);
  vec2 rp = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
  mv.xy += rp;
  gl_Position = projectionMatrix * mv;
  float v = aParams.x;
  vUv = vec2(((uv.x * 0.97 + 0.015) + v) * 0.5, uv.y * 0.97 + 0.015);
  vColor = aColor;
  vAlpha = aAlpha;
  vShade = aParams.w;
  vBend = bend;
}
`;

const PAPER_FRAG = /* glsl */ `
uniform sampler2D uMap;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vShade;
varying float vBend;
void main() {
  vec4 t = texture2D(uMap, vUv);
  float alpha = t.a * vAlpha;
  if (alpha < 0.015) discard;
  vec3 col = t.rgb * vColor * vShade;
  col *= 1.0 + vBend * 1.7;
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ---------------------------------------------------------------------------
// Billboards — flaming rain arrows (procedural arrow + flame trail)
// ---------------------------------------------------------------------------
const ARROW_VERT = /* glsl */ `
attribute vec3 aPos;
attribute float aRot;
attribute float aSize;
attribute float aAlpha;
attribute float aSeed;
varying vec2 vUv;
varying float vAlpha;
varying float vSeed;
void main() {
  vec4 mv = modelViewMatrix * vec4(aPos, 1.0);
  vec2 q = position.xy;
  float c = cos(aRot), s = sin(aRot);
  vec2 p = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * vec2(aSize * 2.0, aSize * 6.6);
  mv.xy += p;
  gl_Position = projectionMatrix * mv;
  vUv = uv;
  vAlpha = aAlpha;
  vSeed = aSeed;
}
`;

const ARROW_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying float vAlpha;
varying float vSeed;
float arHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float arNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = arHash(i);
  float b = arHash(i + vec2(1.0, 0.0));
  float c = arHash(i + vec2(0.0, 1.0));
  float d = arHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float arFbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) {
    s += a * arNoise(p);
    p = p * 2.03 + vec2(11.7, 5.3);
    a *= 0.5;
  }
  return s;
}
void main() {
  float x = (vUv.x - 0.5) * 2.0;
  float y = vUv.y;
  float seed = vSeed;
  float t = clamp(y / 0.95, 0.0, 1.0);
  float ax = abs(x);

  // --- flame envelope / trail ---
  float sway = (arNoise(vec2(seed * 19.0, y * 5.0 - uTime * 2.2 - seed * 3.0)) - 0.5) * 0.34 * smoothstep(0.12, 0.85, y);
  float fx = x - sway;
  float fxa = abs(fx);
  float n = arFbm(vec2(fx * 3.4 + seed * 11.0, y * 6.5 - uTime * 5.5 - seed * 4.0));
  float width = mix(0.58, 0.045, pow(t, 0.8)) * (0.72 + 0.55 * n);
  float envY = smoothstep(0.07, 0.2, y) * (1.0 - smoothstep(0.88, 1.0, y));
  float ratio = fxa / max(width, 0.001);
  float body = (1.0 - smoothstep(0.15, 1.0, ratio)) * envY;
  float breaks = smoothstep(0.18, 0.64, n + (1.0 - t) * 0.42 - t * 0.18);
  float flame = body * mix(1.0, breaks, smoothstep(0.25, 0.82, t));
  float hot = 1.0 - smoothstep(0.0, 0.52, ratio);
  vec3 cOuter = vec3(1.0, 0.17, 0.02);
  vec3 cMid = vec3(1.0, 0.5, 0.08);
  vec3 cHot = vec3(1.0, 0.86, 0.46);
  vec3 flameCol = mix(cOuter, cMid, smoothstep(0.05, 0.62, hot + (1.0 - t) * 0.22));
  flameCol = mix(flameCol, cHot, smoothstep(0.6, 0.99, hot) * (1.0 - 0.72 * t));
  flameCol *= 0.84 + 0.42 * n;
  float tailFade = mix(1.0, 0.42, smoothstep(0.45, 1.0, t));
  float flameA = flame * tailFade * 0.96;
  float halo = (1.0 - smoothstep(0.0, 1.0, fxa * 1.15)) * smoothstep(0.04, 0.25, y) * (1.0 - smoothstep(0.72, 1.0, y)) * 0.22;

  // --- arrow silhouette (head points down / -y, fletching at top) ---
  float shaft = (1.0 - smoothstep(0.032, 0.052, ax)) * smoothstep(0.035, 0.06, y) * (1.0 - smoothstep(0.40, 0.46, y));
  float hy = clamp((y - 0.012) / 0.115, 0.0, 1.0);
  float headW = hy * 0.38;
  float headBand = smoothstep(0.010, 0.022, y) * (1.0 - smoothstep(0.115, 0.132, y));
  float head = headBand * (1.0 - smoothstep(headW - 0.012, headW + 0.018, ax));
  float fy = clamp((y - 0.31) / 0.17, 0.0, 1.0);
  float fBand = smoothstep(0.0, 0.12, y - 0.31) * (1.0 - smoothstep(0.44, 0.50, y));
  float fW = 0.125 * sin(fy * 3.14159) * (0.55 + 0.45 * fy);
  float fShape = 1.0 - smoothstep(fW - 0.025, fW + 0.02, abs(ax - 0.05));
  float feather = fBand * fShape * smoothstep(0.01, 0.05, ax + 0.02);
  float arrow = clamp(max(shaft, head) + feather * 0.72, 0.0, 1.0);
  vec3 arrowCol = mix(vec3(0.95, 0.62, 0.22), vec3(1.0, 0.97, 0.88), clamp(head * 0.95 + shaft * 0.6, 0.0, 1.0));
  arrowCol = mix(arrowCol, vec3(1.0, 0.48, 0.14), feather * 0.8);

  vec3 col = flameCol * flameA + vec3(1.0, 0.42, 0.10) * halo + arrowCol * arrow * 1.15;
  col *= vAlpha;
  if (max(col.r, max(col.g, col.b)) < 0.004) discard;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ---------------------------------------------------------------------------
// Instanced bubbles (fresnel glossy aqua spheres)
// ---------------------------------------------------------------------------
const BUBBLE_VERT = /* glsl */ `
attribute float aAlpha;
varying vec3 vColor;
varying float vAlpha;
varying vec3 vN;
varying vec3 vP;
void main() {
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  mat3 im = mat3(instanceMatrix[0].xyz, instanceMatrix[1].xyz, instanceMatrix[2].xyz);
  vN = normalize(mat3(modelMatrix) * im * normal);
  vP = wp.xyz;
  vColor = instanceColor;
  vAlpha = aAlpha;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const BUBBLE_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying vec3 vN;
varying vec3 vP;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vP);
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.0);
  vec3 L = normalize(vec3(-0.45, 0.8, 0.55));
  float diff = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 42.0);
  float sheen = pow(max(dot(N, H), 0.0), 8.0) * 0.25;
  vec3 col = mix(vColor * 0.35, vColor * 1.1, diff);
  col = mix(col, vec3(0.75, 0.98, 1.0), fres * 0.85);
  col += vec3(1.0) * (spec * 1.1 + sheen);
  float alpha = clamp(0.16 + fres * 0.72 + spec * 0.7 + sheen * 0.4, 0.0, 0.95) * vAlpha;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ---------------------------------------------------------------------------
// Procedural textures
// ---------------------------------------------------------------------------
function makeSmokeTexture() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const blob = (cx, cy, r, a) => {
      const g = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
      g.addColorStop(0, `rgba(255,255,255,${a})`);
      g.addColorStop(0.55, `rgba(255,255,255,${a * 0.55})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
    };
    // Soft billowing lobes
    blob(64, 62, 56, 0.82);
    blob(40, 54, 34, 0.7);
    blob(88, 56, 36, 0.68);
    blob(52, 82, 34, 0.62);
    blob(80, 84, 32, 0.58);
    blob(64, 38, 30, 0.62);
    blob(32, 74, 22, 0.42);
    blob(98, 76, 22, 0.4);
    // Keep shading inside the alpha mask
    ctx.globalCompositeOperation = 'source-atop';
    const shade = (cx, cy, r, c0, c1) => {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, c0); g.addColorStop(1, c1);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    };
    shade(44, 44, 44, 'rgba(255,250,238,0.38)', 'rgba(255,250,238,0)');
    shade(80, 88, 56, 'rgba(26,20,18,0.46)', 'rgba(26,20,18,0)');
    shade(56, 112, 34, 'rgba(20,16,14,0.42)', 'rgba(20,16,14,0)');
    shade(104, 46, 30, 'rgba(40,30,24,0.24)', 'rgba(40,30,24,0)');
    // subtle grain
    for (let i = 0; i < 46; i++) {
      const a = (i * 97.31) % 1, b = (i * 53.77) % 1;
      const x = 20 + a * 88, y = 20 + b * 88, rr = 4 + ((i * 7) % 9);
      const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
      g.addColorStop(0, i % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(18,14,12,0.14)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  });
}

function drawBanknote(ctx, x0, palette) {
  const W = 128, H = 64;
  const { bg, field, ink, accent, bright } = palette;
  ctx.save();
  ctx.translate(x0, 0);
  // silhouette
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(1.5, 3, W - 3, H - 6, 6); else ctx.rect(1.5, 3, W - 3, H - 6);
  ctx.fillStyle = bg; ctx.fill();
  ctx.lineWidth = 4.5; ctx.strokeStyle = ink; ctx.stroke();
  // inner field
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(7, 9, W - 14, H - 18, 3); else ctx.rect(7, 9, W - 14, H - 18);
  const g = ctx.createLinearGradient(8, 10, W - 8, H - 10);
  g.addColorStop(0, field[0]); g.addColorStop(0.55, field[1]); g.addColorStop(1, field[2]);
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = ink; ctx.stroke();
  // guilloche diagonal bands
  ctx.save();
  ctx.beginPath(); ctx.rect(9, 11, W - 18, H - 22); ctx.clip();
  ctx.globalAlpha = 0.18; ctx.strokeStyle = accent; ctx.lineWidth = 3;
  for (let i = -H; i < W; i += 11) { ctx.beginPath(); ctx.moveTo(i, H); ctx.lineTo(i + H, 0); ctx.stroke(); }
  ctx.restore();
  // centre medallion
  ctx.beginPath(); ctx.ellipse(74, 32, 35, 20, 0, 0, TAU);
  ctx.fillStyle = bright; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = ink; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(74, 32, 29, 15, 0, 0, TAU);
  ctx.lineWidth = 1.4; ctx.strokeStyle = accent; ctx.stroke();
  // "Rp" mark (kept heavy for legibility at small sizes)
  ctx.fillStyle = ink;
  ctx.font = '900 29px "Arial Black", Impact, Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('Rp', 74, 33.5);
  // left emblem: little star + stripes
  ctx.fillStyle = accent;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -PI / 2 + i * PI / 5, rr = i % 2 ? 4 : 9.5;
    ctx.lineTo(24 + Math.cos(a) * rr, 24 + Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = ink;
  ctx.fillRect(15, 40, 20, 3.2); ctx.fillRect(15, 46, 14, 3.2);
  // right denomination ticks
  ctx.fillStyle = ink;
  for (let i = 0; i < 3; i++) ctx.fillRect(106, 17 + i * 7, 9 - i * 2, 3.2);
  // corner dots
  ctx.fillStyle = ink;
  ctx.beginPath(); ctx.arc(13, 14, 2.4, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(W - 13, H - 14, 2.4, 0, TAU); ctx.fill();
  ctx.restore();
}

function makeBanknoteTexture() {
  return canvasTexture(256, 64, (ctx) => {
    ctx.clearRect(0, 0, 256, 64);
    drawBanknote(ctx, 0, {
      bg: '#f4e8bc', field: ['#2f8f5c', '#4fb778', '#77d196'], ink: '#10251a', accent: '#1c6e48', bright: '#ffe9a8',
    });
    drawBanknote(ctx, 128, {
      bg: '#f7dfa0', field: ['#d99a24', '#f2c551', '#ffe08d'], ink: '#3a230c', accent: '#9c5c14', bright: '#fff5cf',
    });
  });
}

// ---------------------------------------------------------------------------
// Per-type simulation (module-level functions, zero allocations)
// ---------------------------------------------------------------------------
function updateBallistic(p, dt, lift) {
  const gy = p.floorY + lift;
  if (p.settled) {
    const f = Math.exp(-7 * dt);
    p.vx *= f; p.vz *= f;
    p.x += p.vx * dt; p.z += p.vz * dt;
    p.y = gy;
    return;
  }
  p.vy -= p.gravity * dt;
  const k = p.drag > 0 ? Math.exp(-p.drag * dt) : 1;
  p.vx *= k; p.vy *= k; p.vz *= k;
  p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  if (p.y <= gy) {
    p.y = gy;
    if (p.vy < -48) {
      p.vy = -p.vy * p.restitution;
      p.vx *= p.friction; p.vz *= p.friction;
      p.bounces++;
    } else {
      p.vy = 0; p.settled = true;
    }
  }
}

function updateSpark(p, dt) { updateBallistic(p, dt, p.size * 0.75); }
function updateDot(p, dt) { updateBallistic(p, dt, p.size * 0.75); }
function updateStar(p, dt) {
  p.rot += p.rotV * dt;
  updateBallistic(p, dt, p.size * 0.85);
}

function updateEmber(p, dt) {
  p.vy -= p.gravity * dt;
  p.vx += Math.sin(p.age * p.freq + p.phase) * p.wobble * dt;
  p.vz += Math.cos(p.age * p.freq * 0.83 + p.phase * 1.4) * p.wobble * 0.8 * dt;
  const k = Math.exp(-p.drag * dt);
  p.vx *= k; p.vy *= k; p.vz *= k;
  p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  p.rot += p.rotV * dt;
  const gy = p.floorY + 3;
  if (p.y < gy) { p.y = gy; if (p.vy < 0) p.vy = -p.vy * 0.25; }
}

function updateSmoke(p, dt) {
  p.vy -= p.gravity * dt;
  p.vx += Math.sin(p.age * p.freq + p.phase) * p.wobble * dt;
  p.vz += Math.cos(p.age * p.freq * 0.8 + p.phase * 1.2) * p.wobble * dt;
  const k = Math.exp(-p.drag * dt);
  p.vx *= k; p.vy *= k; p.vz *= k;
  p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  p.rot += p.rotV * dt;
  const gy = p.floorY + p.size * 0.28;
  if (p.y < gy) { p.y = gy; if (p.vy < 0) p.vy = 0; }
}

function updatePaper(p, dt) {
  if (p.rest) {
    p.restT += dt;
    const k = Math.exp(-5 * dt);
    p.vx *= k; p.vz *= k;
    p.x += p.vx * dt; p.z += p.vz * dt;
    p.y = p.floorY + 1.8;
    const target = Math.sin(p.seed * TAU) * 0.35;
    let d = target - p.rot;
    while (d > PI) d -= TAU;
    while (d < -PI) d += TAU;
    p.rot += d * Math.min(1, dt * 10);
    return;
  }
  p.vy -= p.gravity * dt;
  const f1 = Math.sin(p.age * p.freq + p.phase);
  const f2 = Math.cos(p.age * p.freq * 0.73 + p.phase * 1.7);
  p.vx += f1 * p.flutterAmp * dt;
  p.vz += f2 * p.flutterAmp * 0.7 * dt;
  p.vy += (f1 * 0.3 + f2 * 0.15) * p.flutterAmp * 0.35 * dt;
  const k = Math.exp(-p.drag * dt);
  p.vx *= k; p.vy *= k; p.vz *= k;
  p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  p.rot += p.rotV * dt;
  p.tumble += p.tumbleV * dt;
  const gy = p.floorY + 1.8;
  if (p.y <= gy) {
    p.y = gy;
    if (p.vy < -130 && p.bounces < 1) {
      p.vy = -p.vy * 0.18;
      p.vx *= 0.5; p.vz *= 0.5;
      p.bounces++;
    } else {
      p.vy = 0; p.rest = true;
    }
  }
}

function updateDebris(p, dt) {
  if (p.rest) {
    const k = Math.exp(-9 * dt);
    p.vx *= k; p.vz *= k;
    p.x += p.vx * dt; p.z += p.vz * dt;
    p.y = p.floorY + p.size * 0.24;
    return;
  }
  p.vy -= p.gravity * dt;
  const k = Math.exp(-p.drag * dt);
  p.vx *= k; p.vy *= k; p.vz *= k;
  p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  p.rot += p.rotV * dt; p.tumble += p.tumbleV * dt; p.spin += p.spinV * dt;
  const gy = p.floorY + p.size * 0.24;
  if (p.y <= gy) {
    p.y = gy;
    if (p.vy < -120 && p.bounces < 2) {
      p.vy = -p.vy * p.restitution;
      p.vx *= p.friction; p.vz *= p.friction;
      p.rotV *= 0.6; p.tumbleV *= 0.6; p.spinV *= 0.6;
      p.bounces++;
    } else {
      p.vy = 0; p.rest = true; p.rotV = 0; p.tumbleV = 0; p.spinV = 0;
    }
  }
}

function updateBubble(p, dt) {
  p.vy -= p.gravity * dt;
  p.vx += Math.sin(p.age * p.freq + p.phase) * p.wobble * dt;
  p.vz += Math.cos(p.age * p.freq * 0.9 + p.phase * 1.3) * p.wobble * dt;
  const k = Math.exp(-p.drag * dt);
  p.vx *= k; p.vy *= k; p.vz *= k;
  p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  p.spin += p.spinV * dt;
  const gy = p.floorY + p.size * 0.55;
  if (p.y < gy) { p.y = gy; if (p.vy < 0) p.vy = -p.vy * 0.15; }
}

function updateCoin(p, dt) {
  const gy = p.floorY + p.size * 0.12;
  if (p.rest) {
    p.restT += dt;
    const k = Math.exp(-6 * dt);
    p.vx *= k; p.vz *= k;
    p.x += p.vx * dt; p.z += p.vz * dt;
    p.spin += p.spinV * dt;
    p.spinV *= Math.exp(-2.5 * dt);
    p.tilt += (-PI / 2 - p.tilt) * Math.min(1, dt * 13);
    p.y = gy;
    return;
  }
  p.tilt += (p.roll - p.tilt) * Math.min(1, dt * 9);
  p.vy -= p.gravity * dt;
  const k = Math.exp(-p.drag * dt);
  p.vx *= k; p.vy *= k; p.vz *= k;
  p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  p.spin += p.spinV * dt;
  if (p.y <= gy) {
    p.y = gy;
    if (p.vy < -135 && p.bounces < 2) {
      p.vy = -p.vy * p.restitution;
      p.vx *= p.friction; p.vz *= p.friction;
      p.bounces++;
    } else {
      p.vy = 0; p.vx *= 0.35; p.vz *= 0.35; p.rest = true;
    }
  }
}

const UPDATERS = {
  spark: updateSpark,
  dot: updateDot,
  ember: updateEmber,
  smoke: updateSmoke,
  paper: updatePaper,
  debris: updateDebris,
  bubble: updateBubble,
  coin: updateCoin,
  star: updateStar,
  rainarrow: null, // only ages; position is evaluated in the uploader
};

function bySerial(a, b) { return a.serial - b.serial; }

// ---------------------------------------------------------------------------
// GPU buffer helpers
// ---------------------------------------------------------------------------
function instancedQuad(capacity) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.instanceCount = 0;
  return geo;
}

function instAttr(array, itemSize) {
  return new THREE.InstancedBufferAttribute(array, itemSize).setUsage(THREE.DynamicDrawUsage);
}

// ---------------------------------------------------------------------------
// ParticleSystem3D
// ---------------------------------------------------------------------------
export class ParticleSystem3D {
  constructor(scene, opts = {}) {
    opts = opts || {};
    this.max = Math.max(8, Math.floor(finite(opts.max, 1400)));
    this._scene = scene || null;
    this._active = 0;
    this._serial = 0;
    this._time = 0;
    this._clock = 0;
    this._disposed = false;
    this._rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    this._viewportHeight = finite(opts.viewportHeight, 0) || 0;

    // CPU pools: typed slices of fixed Particle records (items[0..count-1] active)
    this._pools = Object.create(null);
    for (let t = 0; t < TYPE_LIST.length; t++) {
      const type = TYPE_LIST[t];
      const items = new Array(this.max);
      for (let i = 0; i < this.max; i++) items[i] = new Particle();
      this._pools[type] = { type, items, count: 0 };
    }
    this._evict = [];

    this.group = new THREE.Group();
    this.group.name = 'fx_particles_3d';

    const max = this.max;
    const mkUniforms = () => ({
      uViewportH: { value: this._getViewportHeight() },
      uPointScale: { value: POINT_SCALE },
      uMaxPoint: { value: 480 },
    });

    // ---- Point sprites: additive (spark/ember/star) ----
    const addGeo = new THREE.BufferGeometry();
    const addPos = new Float32Array(max * 3);
    const addCol = new Float32Array(max * 3);
    const addVel = new Float32Array(max * 3);
    const addSize = new Float32Array(max);
    const addAlpha = new Float32Array(max);
    const addShape = new Float32Array(max);
    const addAngle = new Float32Array(max);
    addGeo.setAttribute('position', new THREE.BufferAttribute(addPos, 3).setUsage(THREE.DynamicDrawUsage));
    addGeo.setAttribute('aColor', new THREE.BufferAttribute(addCol, 3).setUsage(THREE.DynamicDrawUsage));
    addGeo.setAttribute('aVel', new THREE.BufferAttribute(addVel, 3).setUsage(THREE.DynamicDrawUsage));
    addGeo.setAttribute('aSize', new THREE.BufferAttribute(addSize, 1).setUsage(THREE.DynamicDrawUsage));
    addGeo.setAttribute('aAlpha', new THREE.BufferAttribute(addAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    addGeo.setAttribute('aShape', new THREE.BufferAttribute(addShape, 1).setUsage(THREE.DynamicDrawUsage));
    addGeo.setAttribute('aAngle', new THREE.BufferAttribute(addAngle, 1).setUsage(THREE.DynamicDrawUsage));
    addGeo.setDrawRange(0, 0);
    const addMat = new THREE.ShaderMaterial({
      uniforms: mkUniforms(),
      vertexShader: POINT_VERT,
      fragmentShader: POINT_FRAG_ADD,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    });
    const addPoints = new THREE.Points(addGeo, addMat);
    addPoints.frustumCulled = false;
    addPoints.renderOrder = 16;
    addPoints.name = 'fx_add_points';
    this.group.add(addPoints);
    this._add = {
      mesh: addPoints, geo: addGeo, mat: addMat,
      pos: addPos, col: addCol, vel: addVel, size: addSize, alpha: addAlpha, shape: addShape, angle: addAngle,
    };

    // ---- Point sprites: normal blended toon dots ----
    const normGeo = new THREE.BufferGeometry();
    const normPos = new Float32Array(max * 3);
    const normCol = new Float32Array(max * 3);
    const normVel = new Float32Array(max * 3);
    const normSize = new Float32Array(max);
    const normAlpha = new Float32Array(max);
    const normShape = new Float32Array(max);
    const normAngle = new Float32Array(max);
    normGeo.setAttribute('position', new THREE.BufferAttribute(normPos, 3).setUsage(THREE.DynamicDrawUsage));
    normGeo.setAttribute('aColor', new THREE.BufferAttribute(normCol, 3).setUsage(THREE.DynamicDrawUsage));
    normGeo.setAttribute('aVel', new THREE.BufferAttribute(normVel, 3).setUsage(THREE.DynamicDrawUsage));
    normGeo.setAttribute('aSize', new THREE.BufferAttribute(normSize, 1).setUsage(THREE.DynamicDrawUsage));
    normGeo.setAttribute('aAlpha', new THREE.BufferAttribute(normAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    normGeo.setAttribute('aShape', new THREE.BufferAttribute(normShape, 1).setUsage(THREE.DynamicDrawUsage));
    normGeo.setAttribute('aAngle', new THREE.BufferAttribute(normAngle, 1).setUsage(THREE.DynamicDrawUsage));
    normGeo.setDrawRange(0, 0);
    const normMat = new THREE.ShaderMaterial({
      uniforms: mkUniforms(),
      vertexShader: POINT_VERT,
      fragmentShader: POINT_FRAG_NORM,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
    });
    const normPoints = new THREE.Points(normGeo, normMat);
    normPoints.frustumCulled = false;
    normPoints.renderOrder = 12;
    normPoints.name = 'fx_dot_points';
    this.group.add(normPoints);
    this._norm = {
      mesh: normPoints, geo: normGeo, mat: normMat,
      pos: normPos, col: normCol, vel: normVel, size: normSize, alpha: normAlpha, shape: normShape, angle: normAngle,
    };

    // ---- Textures ----
    this._smokeTex = makeSmokeTexture();
    this._paperTex = makeBanknoteTexture();

    // ---- Billboards: smoke ----
    {
      const geo = instancedQuad(max);
      const pos = new Float32Array(max * 3), col = new Float32Array(max * 3);
      const size = new Float32Array(max * 2), rot = new Float32Array(max), alpha = new Float32Array(max), seed = new Float32Array(max);
      const aPos = instAttr(pos, 3), aColor = instAttr(col, 3), aSize = instAttr(size, 2);
      const aRot = instAttr(rot, 1), aAlpha = instAttr(alpha, 1), aSeed = instAttr(seed, 1);
      geo.setAttribute('aPos', aPos); geo.setAttribute('aColor', aColor); geo.setAttribute('aSize', aSize);
      geo.setAttribute('aRot', aRot); geo.setAttribute('aAlpha', aAlpha); geo.setAttribute('aSeed', aSeed);
      const mat = new THREE.ShaderMaterial({
        uniforms: { uMap: { value: this._smokeTex }, uTime: { value: 0 } },
        vertexShader: SMOKE_VERT, fragmentShader: SMOKE_FRAG,
        transparent: true, depthWrite: false, depthTest: true, blending: THREE.NormalBlending,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false; mesh.renderOrder = 13; mesh.name = 'fx_smoke';
      this.group.add(mesh);
      this._smoke = {
        mesh, geo, mat, pos, col, size, rot, alpha, seed,
        attrs: [aPos, aColor, aSize, aRot, aAlpha, aSeed],
      };
    }

    // ---- Billboards: banknotes ----
    {
      const geo = instancedQuad(max);
      const pos = new Float32Array(max * 3), col = new Float32Array(max * 3);
      const size = new Float32Array(max * 2), rot = new Float32Array(max), alpha = new Float32Array(max), params = new Float32Array(max * 4);
      const aPos = instAttr(pos, 3), aColor = instAttr(col, 3), aSize = instAttr(size, 2);
      const aRot = instAttr(rot, 1), aAlpha = instAttr(alpha, 1), aParams = instAttr(params, 4);
      geo.setAttribute('aPos', aPos); geo.setAttribute('aColor', aColor); geo.setAttribute('aSize', aSize);
      geo.setAttribute('aRot', aRot); geo.setAttribute('aAlpha', aAlpha); geo.setAttribute('aParams', aParams);
      const mat = new THREE.ShaderMaterial({
        uniforms: { uMap: { value: this._paperTex } },
        vertexShader: PAPER_VERT, fragmentShader: PAPER_FRAG,
        transparent: true, depthWrite: false, depthTest: true, blending: THREE.NormalBlending,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false; mesh.renderOrder = 11; mesh.name = 'fx_paper';
      this.group.add(mesh);
      this._paper = {
        mesh, geo, mat, pos, col, size, rot, alpha, params,
        attrs: [aPos, aColor, aSize, aRot, aAlpha, aParams],
      };
    }

    // ---- Billboards: flaming rain arrows ----
    {
      const geo = instancedQuad(max);
      const pos = new Float32Array(max * 3), rot = new Float32Array(max), size = new Float32Array(max), alpha = new Float32Array(max), seed = new Float32Array(max);
      const aPos = instAttr(pos, 3), aRot = instAttr(rot, 1), aSize = instAttr(size, 1), aAlpha = instAttr(alpha, 1), aSeed = instAttr(seed, 1);
      geo.setAttribute('aPos', aPos); geo.setAttribute('aRot', aRot); geo.setAttribute('aSize', aSize);
      geo.setAttribute('aAlpha', aAlpha); geo.setAttribute('aSeed', aSeed);
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader: ARROW_VERT, fragmentShader: ARROW_FRAG,
        transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false; mesh.renderOrder = 15; mesh.name = 'fx_rainarrow';
      this.group.add(mesh);
      this._arrows = {
        mesh, geo, mat, pos, rot, size, alpha, seed,
        attrs: [aPos, aRot, aSize, aAlpha, aSeed],
      };
    }

    // ---- InstancedMesh: debris chunks ----
    {
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const mat = toonMat(0xffffff, { emissive: 0x14100c, emissiveIntensity: 0.5 });
      const mesh = new THREE.InstancedMesh(geo, mat, max);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.name = 'fx_debris';
      this.group.add(mesh);
      this._debris = { mesh, geo, mat };
    }

    // ---- InstancedMesh: spinning gold coins (lathe disc with raised rim) ----
    {
      const profile = [
        [0.0, -0.10], [0.68, -0.10], [0.82, -0.125], [0.94, -0.125],
        [1.0, -0.06], [1.0, 0.06], [0.94, 0.125], [0.82, 0.125],
        [0.68, 0.10], [0.0, 0.10],
      ].map(([r, y]) => new THREE.Vector2(r, y));
      const geo = new THREE.LatheGeometry(profile, 18);
      geo.rotateX(PI / 2);
      const mat = toonMat(0xffffff, { emissive: 0x7a4600, emissiveIntensity: 0.72 });
      const mesh = new THREE.InstancedMesh(geo, mat, max);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.name = 'fx_coin';
      this.group.add(mesh);
      this._coin = { mesh, geo, mat };
    }

    // ---- InstancedMesh: fresnel bubbles ----
    {
      const geo = new THREE.SphereGeometry(1, 14, 10);
      const bAlpha = instAttr(new Float32Array(max), 1);
      geo.setAttribute('aAlpha', bAlpha);
      const mat = new THREE.ShaderMaterial({
        vertexShader: BUBBLE_VERT, fragmentShader: BUBBLE_FRAG,
        transparent: true, depthWrite: false, depthTest: true, blending: THREE.NormalBlending,
      });
      const mesh = new THREE.InstancedMesh(geo, mat, max);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.renderOrder = 12;
      mesh.name = 'fx_bubble';
      this.group.add(mesh);
      this._bubble = { mesh, geo, mat, alphaAttr: bAlpha, alphaArr: bAlpha.array };
    }

    if (this._scene && typeof this._scene.add === 'function') this._scene.add(this.group);
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------
  burst(x, y, z, opts = {}) {
    if (this._disposed) return;
    opts = opts || {};
    const rnd = this._rng;
    const type = TYPE_DEF[opts.type] ? opts.type : 'spark';
    const cfg = TYPE_DEF[type];

    const rawCount = Math.floor(finite(opts.count, 12));
    const count = Math.max(0, Math.min(this.max, rawCount));
    if (count === 0) return;

    x = finite(x, 0); y = finite(y, 0); z = finite(z, 0);

    const speed = Math.max(0, finite(opts.speed, cfg.speed));
    const sizeBase = Math.max(0.05, finite(opts.size, cfg.size));
    const lifeBase = Math.max(0.03, finite(opts.life, cfg.life));
    const gravity = finite(opts.gravity, cfg.gravity);
    const up = finite(opts.up, cfg.up);
    const spread = Math.max(0, finite(opts.spread, 1));
    const dirX = finite(opts.dirX, 0), dirY = finite(opts.dirY, 0), dirZ = finite(opts.dirZ, 0);
    const cone = clampN(finite(opts.cone, 1), 0, PI);
    const floorY = finite(opts.floorY, cfg.floorY !== undefined ? cfg.floorY : 0);
    const drag = Math.max(0, finite(opts.drag, cfg.drag));
    const sizeVar = Math.max(0, finite(opts.sizeVar, cfg.sizeVar !== undefined ? cfg.sizeVar : 0.5));
    const lifeVar = Math.max(0, finite(opts.lifeVar, cfg.lifeVar !== undefined ? cfg.lifeVar : 0.4));
    const delay = Math.max(0, finite(opts.delay, 0));

    // Resolve colours once per burst into linear RGB.
    const rawCols = Array.isArray(opts.colors) && opts.colors.length ? opts.colors : cfg.colors;
    const pal = [];
    for (let i = 0; i < rawCols.length; i++) {
      _col.set(0xffffff);
      try { _col.set(rawCols[i]); } catch (_) { _col.set(0xffffff); }
      pal.push([_col.r, _col.g, _col.b]);
    }
    const palN = pal.length;

    // Cone basis (computed once per burst)
    const bl = Math.hypot(dirX, dirY, dirZ);
    const hasDir = bl > 1e-6;
    let ex = 0, ey = 0, ez = 0, bx = 0, by = 0, bz = 0, cx = 0, cy = 0, cz = 0, cosMax = -1, useCone = false;
    if (hasDir) {
      ex = dirX / bl; ey = dirY / bl; ez = dirZ / bl;
      if (Math.abs(ey) < 0.9) {
        const ul = Math.hypot(ez, ex) || 1;
        bx = ez / ul; by = 0; bz = -ex / ul;
      } else {
        const ul = Math.hypot(ez, ey) || 1;
        bx = 0; by = ez / ul; bz = -ey / ul;
      }
      cx = ey * bz - ez * by; cy = ez * bx - ex * bz; cz = ex * by - ey * bx;
      cosMax = Math.cos(cone);
      useCone = cone < PI - 0.02;
    }

    // Auto-degrade: evict oldest particles globally before pushing the new wave.
    this._makeRoom(count);

    const pool = this._pools[type];
    const isArrow = type === 'rainarrow';
    const restCfg = cfg.restitution !== undefined ? cfg.restitution : 0.35;
    const fricCfg = cfg.friction !== undefined ? cfg.friction : 0.6;

    for (let i = 0; i < count; i++) {
      const slot = pool.count++;
      const p = pool.items[slot];
      p.alive = true; p.type = type; p.slot = slot; p.serial = this._serial++;
      p.age = 0; p.delayLeft = delay;
      p.gravity = gravity; p.drag = drag; p.floorY = floorY;
      p.restitution = restCfg; p.friction = fricCfg;
      p.size = Math.max(0.25, sizeBase * (1 + (rnd() * 2 - 1) * sizeVar));
      p.life = Math.max(0.05, lifeBase * (1 + (rnd() * 2 - 1) * lifeVar));
      const baseC = i === 0 && palN > 1 ? 0 : Math.floor(rnd() * palN);
      const c = pal[baseC < 0 ? 0 : baseC >= palN ? palN - 1 : baseC];
      p.r = c[0]; p.g = c[1]; p.b = c[2];

      // reset per-type state
      p.rot = 0; p.rotV = 0; p.tumble = 0; p.tumbleV = 0; p.spin = 0; p.spinV = 0;
      p.tilt = 0; p.roll = 0; p.phase = 0; p.freq = 0; p.wobble = 0; p.flutterAmp = 0;
      p.seed = rnd(); p.variant = 0; p.w = 1; p.h = 1; p.d = 1;
      p.rest = false; p.settled = false; p.restT = 0; p.bounces = 0;

      if (isArrow) {
        // Fire arrows rain down from high above onto (x, floorY, z).
        const tx = x + (rnd() - 0.5) * 10;
        const tz = z + (rnd() - 0.5) * 10;
        const ox = tx + (rnd() - 0.5) * 78;
        const oz = tz + (rnd() - 0.5) * 50;
        const oy = y + 315 + rnd() * 65;
        p.tx = tx; p.ty = floorY; p.tz = tz;
        p.ox = ox; p.oy = oy; p.oz = oz;
        p.x = ox; p.y = oy; p.z = oz;
        p.vx = 0; p.vy = 0; p.vz = 0;
        p.roll = clampN(Math.atan2(tx - ox, oy - floorY), -0.3, 0.3);
        p.rot = p.roll;
        p.seed = rnd();
        p.alive = true;
        this._active++;
        continue;
      }

      // Random unit direction (isotropic or inside a cone around base dir)
      let nx, ny, nz;
      if (hasDir && useCone) {
        const ct = 1 - rnd() * (1 - cosMax);
        const st = Math.sqrt(Math.max(0, 1 - ct * ct));
        const az = rnd() * TAU, ca = Math.cos(az), sa = Math.sin(az);
        nx = ex * ct + (bx * ca + cx * sa) * st;
        ny = ey * ct + (by * ca + cy * sa) * st;
        nz = ez * ct + (bz * ca + cz * sa) * st;
      } else if (hasDir) {
        nx = ex; ny = ey; nz = ez;
      } else {
        const zz = rnd() * 2 - 1;
        const rr = Math.sqrt(Math.max(0, 1 - zz * zz));
        const az = rnd() * TAU;
        nx = rr * Math.cos(az); ny = zz; nz = rr * Math.sin(az);
      }

      const spd = speed * spread * (0.32 + 0.68 * rnd());
      p.vx = nx * spd;
      p.vy = ny * spd + up * (0.5 + 0.5 * rnd());
      p.vz = nz * spd;

      const off = type === 'smoke' ? p.size * 0.22 : type === 'paper' ? 6 : type === 'debris' ? 4 : type === 'coin' ? 4 : type === 'ember' ? 14 : type === 'bubble' ? p.size * 0.65 : 2;
      p.x = x + (rnd() * 2 - 1) * off;
      p.y = y + (rnd() * 2 - 1) * off * (type === 'ember' ? 1.4 : 1);
      p.z = z + (rnd() * 2 - 1) * off;

      switch (type) {
        case 'spark':
          p.phase = rnd() * TAU;
          break;
        case 'dot':
          p.rot = rnd() * TAU;
          break;
        case 'star':
          p.rot = rnd() * TAU; p.rotV = (rnd() * 2 - 1) * 4.5; p.phase = rnd() * TAU;
          break;
        case 'ember':
          p.phase = rnd() * TAU; p.freq = 2.2 + rnd() * 3.2; p.wobble = 180 + rnd() * 280;
          p.rot = rnd() * TAU; p.rotV = (rnd() * 2 - 1) * 1.2;
          break;
        case 'smoke':
          p.phase = rnd() * TAU; p.freq = 0.8 + rnd() * 1.4; p.wobble = 30 + rnd() * 55;
          p.rot = rnd() * TAU; p.rotV = (rnd() * 2 - 1) * 0.9; p.w = rnd();
          break;
        case 'paper':
          p.phase = rnd() * TAU; p.freq = 6.5 + rnd() * 5.5; p.flutterAmp = 900 + rnd() * 700;
          p.rot = rnd() * TAU; p.rotV = (rnd() * 2 - 1) * 3.4;
          p.tumble = rnd() * TAU; p.tumbleV = (rnd() < 0.5 ? -1 : 1) * (2.6 + rnd() * 3.4);
          p.variant = rnd() < 0.5 ? 0 : 1; p.w = rnd();
          break;
        case 'debris':
          p.rot = rnd() * TAU; p.rotV = (rnd() * 2 - 1) * 9;
          p.tumble = rnd() * TAU; p.tumbleV = (rnd() * 2 - 1) * 9;
          p.spin = rnd() * TAU; p.spinV = (rnd() * 2 - 1) * 9;
          p.w = 0.7 + rnd() * 0.8; p.h = 0.32 + rnd() * 0.38; p.d = 0.45 + rnd() * 0.55;
          break;
        case 'bubble':
          p.phase = rnd() * TAU; p.freq = 2.0 + rnd() * 2.5; p.wobble = 90 + rnd() * 130;
          p.spin = rnd() * TAU; p.spinV = (rnd() * 2 - 1) * 1.5;
          break;
        case 'coin':
          p.spin = rnd() * TAU; p.spinV = (rnd() < 0.5 ? -1 : 1) * (9 + rnd() * 8);
          p.roll = -0.34 + (rnd() * 2 - 1) * 0.22; p.tilt = 0;
          break;
        default:
          break;
      }

      p.alive = true;
      this._active++;
    }
  }

  update(dt, time) {
    if (this._disposed) return;
    dt = finite(dt, 0);
    if (dt < 0) dt = 0;
    if (dt > 0.1) dt = 0.1;
    const tt = Number.isFinite(time) ? time : this._clock;
    this._time = tt;
    this._clock += dt;

    // ---- simulate every pool ----
    for (let ti = 0; ti < TYPE_LIST.length; ti++) {
      const type = TYPE_LIST[ti];
      const pool = this._pools[type];
      if (pool.count === 0) continue;
      const updater = UPDATERS[type];
      const items = pool.items;
      for (let i = 0; i < pool.count; i++) {
        const p = items[i];
        if (p.delayLeft > 0) {
          p.delayLeft -= dt;
          if (p.delayLeft > 0) continue;
          // Start mid-step with the leftover delay as its first slice.
          const extra = -p.delayLeft;
          p.delayLeft = 0;
          p.age += extra;
          if (p.age >= p.life) {
            this._removeAt(pool, i);
            i--;
            continue;
          }
          if (updater) updater(p, extra);
          continue;
        }
        p.age += dt;
        if (p.age >= p.life) {
          this._removeAt(pool, i);
          i--;
          continue;
        }
        if (updater) updater(p, dt);
      }
    }

    this._upload(tt);
  }

  clear() {
    if (this._disposed) return;
    for (let ti = 0; ti < TYPE_LIST.length; ti++) {
      const pool = this._pools[TYPE_LIST[ti]];
      pool.count = 0;
    }
    this._active = 0;
    this._hideAll();
  }

  dispose() {
    if (this._disposed) return;
    this.clear();
    this._disposed = true;
    if (this.group.parent) this.group.parent.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) { try { o.geometry.dispose(); } catch (_) { /* ignore */ } }
      if (o.material) { try { o.material.dispose(); } catch (_) { /* ignore */ } }
    });
    if (this._smokeTex) { try { this._smokeTex.dispose(); } catch (_) { /* ignore */ } }
    if (this._paperTex) { try { this._paperTex.dispose(); } catch (_) { /* ignore */ } }
    for (let ti = 0; ti < TYPE_LIST.length; ti++) this._pools[TYPE_LIST[ti]].count = 0;
    this._evict.length = 0;
  }

  stats() {
    return { active: this._active, max: this.max };
  }

  /** Optional helper for renderers whose canvas height differs from window.innerHeight. */
  setViewportHeight(px) {
    const v = finite(px, 0);
    if (v > 0) this._viewportHeight = v;
  }

  // -------------------------------------------------------------------------
  // Internals
  // -------------------------------------------------------------------------
  _getViewportHeight() {
    if (this._viewportHeight > 0) return this._viewportHeight;
    if (typeof window !== 'undefined') {
      const h = (window.innerHeight || 900) * (window.devicePixelRatio || 1);
      return Math.max(64, h || 900);
    }
    return 900;
  }

  _removeAt(pool, i) {
    const last = pool.count - 1;
    const p = pool.items[i];
    if (i !== last) {
      const q = pool.items[last];
      pool.items[i] = q;
      q.slot = i;
    }
    pool.items[last] = p;
    pool.count = last;
    p.alive = false;
    p.slot = -1;
    this._active--;
  }

  _kill(p) {
    const pool = this._pools[p.type];
    const last = pool.count - 1;
    const idx = p.slot;
    if (idx < 0 || idx > last || pool.items[idx] !== p) return;
    if (idx !== last) {
      const q = pool.items[last];
      pool.items[idx] = q;
      q.slot = idx;
    }
    pool.items[last] = p;
    pool.count = last;
    p.alive = false;
    p.slot = -1;
    this._active--;
  }

  _makeRoom(n) {
    const overflow = this._active + n - this.max;
    if (overflow <= 0) return;
    const arr = this._evict;
    arr.length = 0;
    for (let ti = 0; ti < TYPE_LIST.length; ti++) {
      const pool = this._pools[TYPE_LIST[ti]];
      for (let i = 0; i < pool.count; i++) arr.push(pool.items[i]);
    }
    arr.sort(bySerial);
    const killN = Math.min(overflow, arr.length);
    for (let i = 0; i < killN; i++) this._kill(arr[i]);
    arr.length = 0;
  }

  _hideAll() {
    this._add.geo.setDrawRange(0, 0);
    this._norm.geo.setDrawRange(0, 0);
    this._smoke.geo.instanceCount = 0;
    this._paper.geo.instanceCount = 0;
    this._arrows.geo.instanceCount = 0;
    this._debris.mesh.count = 0;
    this._coin.mesh.count = 0;
    this._bubble.mesh.count = 0;
  }

  _upload(tt) {
    const viewH = this._getViewportHeight();
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : 1;
    const maxPoint = Math.min(300 * dpr, 512);
    const add = this._add;
    add.mat.uniforms.uViewportH.value = viewH;
    add.mat.uniforms.uMaxPoint.value = maxPoint;
    this._norm.mat.uniforms.uViewportH.value = viewH;
    this._norm.mat.uniforms.uMaxPoint.value = maxPoint;
    this._smoke.mat.uniforms.uTime.value = tt;
    this._arrows.mat.uniforms.uTime.value = tt;

    // ---------------- Additive points: spark + ember + star ----------------
    {
      const aPos = add.pos, aCol = add.col, aVel = add.vel, aSize = add.size, aAlpha = add.alpha, aShape = add.shape, aAngle = add.angle;
      let n = 0;
      // sparks
      {
        const pool = this._pools.spark, items = pool.items;
        for (let i = 0; i < pool.count; i++) {
          const p = items[i];
          if (p.delayLeft > 0) continue;
          const t = p.age / p.life;
          if (t >= 1) continue;
          const fadeIn = t < 0.06 ? t / 0.06 : 1;
          const alpha = fadeIn * Math.pow(1 - t, 1.15);
          if (alpha < 0.003) continue;
          const cool = sstep(0.3, 1.0, t) * 0.55;
          const o3 = n * 3, o1 = n;
          aPos[o3] = p.x; aPos[o3 + 1] = p.y; aPos[o3 + 2] = p.z;
          aCol[o3] = lerpN(p.r, 1.0, cool); aCol[o3 + 1] = lerpN(p.g, 0.30, cool); aCol[o3 + 2] = lerpN(p.b, 0.06, cool);
          aVel[o3] = p.vx; aVel[o3 + 1] = p.vy; aVel[o3 + 2] = p.vz;
          aSize[o1] = p.size * (1.0 - 0.32 * t) * (0.8 + 0.2 * Math.min(1, t * 12 + 0.35));
          aAlpha[o1] = alpha;
          aShape[o1] = 0.0;
          aAngle[o1] = 0.0;
          n++;
          if (n >= this.max) break;
        }
      }
      // embers
      if (n < this.max) {
        const pool = this._pools.ember, items = pool.items;
        for (let i = 0; i < pool.count; i++) {
          const p = items[i];
          if (p.delayLeft > 0) continue;
          const t = p.age / p.life;
          if (t >= 1) continue;
          const flick = 0.72 + 0.28 * Math.sin(p.age * (16 + p.seed * 12) + p.phase * 3.0);
          const alpha = sstep(0, 0.12, t) * (1 - sstep(0.55, 1.0, t)) * flick;
          if (alpha < 0.003) continue;
          const o3 = n * 3, o1 = n;
          aPos[o3] = p.x; aPos[o3 + 1] = p.y; aPos[o3 + 2] = p.z;
          aCol[o3] = p.r; aCol[o3 + 1] = p.g; aCol[o3 + 2] = p.b;
          aVel[o3] = 0; aVel[o3 + 1] = 0; aVel[o3 + 2] = 0;
          aSize[o1] = p.size * (0.75 + 0.35 * Math.min(1, t * 5)) * (1 - 0.3 * sstep(0.7, 1.0, t));
          aAlpha[o1] = alpha;
          aShape[o1] = 2.0;
          aAngle[o1] = p.rot;
          n++;
          if (n >= this.max) break;
        }
      }
      // stars
      if (n < this.max) {
        const pool = this._pools.star, items = pool.items;
        for (let i = 0; i < pool.count; i++) {
          const p = items[i];
          if (p.delayLeft > 0) continue;
          const t = p.age / p.life;
          if (t >= 1) continue;
          const pop = 0.6 + 0.4 * Math.min(1, t * 7);
          const twinkle = 0.72 + 0.28 * Math.sin(p.age * 22 + p.phase);
          const alpha = pop * Math.pow(1 - t, 0.85) * twinkle;
          if (alpha < 0.003) continue;
          const o3 = n * 3, o1 = n;
          aPos[o3] = p.x; aPos[o3 + 1] = p.y; aPos[o3 + 2] = p.z;
          aCol[o3] = p.r; aCol[o3 + 1] = p.g; aCol[o3 + 2] = p.b;
          aVel[o3] = 0; aVel[o3 + 1] = 0; aVel[o3 + 2] = 0;
          aSize[o1] = p.size * (0.65 + 0.55 * Math.sin(Math.min(1, t * 3.2) * PI * 0.5)) * (1 - 0.25 * sstep(0.75, 1.0, t));
          aAlpha[o1] = alpha;
          aShape[o1] = 1.0;
          aAngle[o1] = p.rot;
          n++;
          if (n >= this.max) break;
        }
      }
      add.geo.setDrawRange(0, n);
      if (n > 0) {
        add.geo.attributes.position.needsUpdate = true;
        add.geo.attributes.aColor.needsUpdate = true;
        add.geo.attributes.aVel.needsUpdate = true;
        add.geo.attributes.aSize.needsUpdate = true;
        add.geo.attributes.aAlpha.needsUpdate = true;
        add.geo.attributes.aShape.needsUpdate = true;
        add.geo.attributes.aAngle.needsUpdate = true;
      }
    }

    // ---------------- Normal points: chunky toon dots ----------------
    {
      const nm = this._norm;
      const nPos = nm.pos, nCol = nm.col, nSize = nm.size, nAlpha = nm.alpha, nShape = nm.shape, nAngle = nm.angle;
      let n = 0;
      const pool = this._pools.dot, items = pool.items;
      for (let i = 0; i < pool.count; i++) {
        const p = items[i];
        if (p.delayLeft > 0) continue;
        const t = p.age / p.life;
        if (t >= 1) continue;
        const alpha = 1 - sstep(0.64, 1.0, t);
        if (alpha < 0.004) continue;
        const o3 = n * 3, o1 = n;
        nPos[o3] = p.x; nPos[o3 + 1] = p.y; nPos[o3 + 2] = p.z;
        nCol[o3] = p.r; nCol[o3 + 1] = p.g; nCol[o3 + 2] = p.b;
        nSize[o1] = p.size * (0.68 + 0.32 * Math.min(1, t * 7)) * (1 - 0.18 * sstep(0.7, 1.0, t));
        nAlpha[o1] = alpha;
        nShape[o1] = 3.0;
        nAngle[o1] = p.rot;
        n++;
        if (n >= this.max) break;
      }
      nm.geo.setDrawRange(0, n);
      if (n > 0) {
        nm.geo.attributes.position.needsUpdate = true;
        nm.geo.attributes.aColor.needsUpdate = true;
        nm.geo.attributes.aSize.needsUpdate = true;
        nm.geo.attributes.aAlpha.needsUpdate = true;
        nm.geo.attributes.aShape.needsUpdate = true;
        nm.geo.attributes.aAngle.needsUpdate = true;
      }
    }

    // ---------------- Smoke billboards ----------------
    {
      const s = this._smoke;
      let n = 0;
      const pool = this._pools.smoke, items = pool.items;
      for (let i = 0; i < pool.count; i++) {
        const p = items[i];
        if (p.delayLeft > 0) continue;
        const t = p.age / p.life;
        if (t >= 1) continue;
        const alpha = sstep(0, 0.1, t) * (1 - sstep(0.46, 1.0, t)) * 0.86;
        if (alpha < 0.003) continue;
        const grow = 0.58 + 1.02 * (1 - Math.pow(1 - t, 2.05));
        const sz = p.size * grow;
        const o3 = n * 3, o2 = n * 2;
        s.pos[o3] = p.x; s.pos[o3 + 1] = p.y; s.pos[o3 + 2] = p.z;
        s.col[o3] = p.r; s.col[o3 + 1] = p.g; s.col[o3 + 2] = p.b;
        s.size[o2] = sz * (0.9 + 0.3 * p.w); s.size[o2 + 1] = sz * (1.05 - 0.2 * p.w);
        s.rot[n] = p.rot; s.alpha[n] = alpha; s.seed[n] = p.seed;
        n++;
        if (n >= this.max) break;
      }
      s.geo.instanceCount = n;
      if (n > 0) {
        for (let k = 0; k < s.attrs.length; k++) s.attrs[k].needsUpdate = true;
      }
    }

    // ---------------- Banknote billboards ----------------
    {
      const s = this._paper;
      let n = 0;
      const pool = this._pools.paper, items = pool.items;
      for (let i = 0; i < pool.count; i++) {
        const p = items[i];
        if (p.delayLeft > 0) continue;
        const t = p.age / p.life;
        if (t >= 1) continue;
        const alpha = 1 - sstep(0.86, 1.0, t);
        if (alpha < 0.004) continue;
        let w, h, rot, flip, bend, shade;
        if (p.rest) {
          w = p.size; h = p.size * 0.5 * 0.4; rot = p.rot;
          flip = 1; bend = 0.25; shade = 0.86;
        } else {
          w = p.size; h = p.size * 0.5; rot = p.rot;
          flip = Math.cos(p.tumble);
          if (flip >= 0 && flip < 0.34) flip = 0.34;
          else if (flip < 0 && flip > -0.34) flip = -0.34;
          bend = (p.seed + 0.28 * Math.sin(p.age * p.freq * 0.45 + p.phase)) % 1;
          shade = flip >= 0 ? 1.0 : 0.68 + 0.14 * Math.abs(flip);
        }
        const o3 = n * 3, o2 = n * 2, o4 = n * 4;
        s.pos[o3] = p.x; s.pos[o3 + 1] = p.y; s.pos[o3 + 2] = p.z;
        s.col[o3] = p.r; s.col[o3 + 1] = p.g; s.col[o3 + 2] = p.b;
        s.size[o2] = w; s.size[o2 + 1] = h;
        s.rot[n] = rot; s.alpha[n] = alpha;
        s.params[o4] = p.variant; s.params[o4 + 1] = flip; s.params[o4 + 2] = bend; s.params[o4 + 3] = shade;
        n++;
        if (n >= this.max) break;
      }
      s.geo.instanceCount = n;
      if (n > 0) {
        for (let k = 0; k < s.attrs.length; k++) s.attrs[k].needsUpdate = true;
      }
    }

    // ---------------- Rain arrows ----------------
    {
      const s = this._arrows;
      let n = 0;
      const pool = this._pools.rainarrow, items = pool.items;
      for (let i = 0; i < pool.count; i++) {
        const p = items[i];
        if (p.delayLeft > 0) continue;
        const k = clampN(p.age / p.life, 0, 1);
        if (k >= 1) continue;
        const f = Math.pow(k, 1.45);
        const alpha = sstep(0, 0.08, k) * (1 - sstep(0.93, 1.0, k));
        if (alpha < 0.004) continue;
        const o3 = n * 3;
        s.pos[o3] = p.ox + (p.tx - p.ox) * f;
        s.pos[o3 + 1] = p.oy + (p.ty - p.oy) * f;
        s.pos[o3 + 2] = p.oz + (p.tz - p.oz) * f;
        s.rot[n] = p.roll;
        s.size[n] = p.size * (1.0 + 0.12 * k);
        s.alpha[n] = alpha;
        s.seed[n] = p.seed;
        n++;
        if (n >= this.max) break;
      }
      s.geo.instanceCount = n;
      if (n > 0) {
        for (let k = 0; k < s.attrs.length; k++) s.attrs[k].needsUpdate = true;
      }
    }

    // ---------------- Debris chunks ----------------
    {
      const mesh = this._debris.mesh;
      const colArr = mesh.instanceColor.array;
      let n = 0;
      const pool = this._pools.debris, items = pool.items;
      for (let i = 0; i < pool.count; i++) {
        const p = items[i];
        if (p.delayLeft > 0) continue;
        const t = p.age / p.life;
        if (t >= 1) continue;
        _pos.set(p.x, p.y, p.z);
        _euler.set(p.rot, p.tumble, p.spin, 'XYZ');
        _quat.setFromEuler(_euler);
        _scale.set(p.w * p.size, p.h * p.size, p.d * p.size);
        _mat.compose(_pos, _quat, _scale);
        mesh.setMatrixAt(n, _mat);
        const o3 = n * 3;
        colArr[o3] = p.r; colArr[o3 + 1] = p.g; colArr[o3 + 2] = p.b;
        n++;
        if (n >= this.max) break;
      }
      mesh.count = n;
      if (n > 0) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
    }

    // ---------------- Coins ----------------
    {
      const mesh = this._coin.mesh;
      const colArr = mesh.instanceColor.array;
      let n = 0;
      const pool = this._pools.coin, items = pool.items;
      for (let i = 0; i < pool.count; i++) {
        const p = items[i];
        if (p.delayLeft > 0) continue;
        const t = p.age / p.life;
        if (t >= 1) continue;
        const pop = 0.55 + 0.45 * Math.min(1, p.age * 12);
        const out = 1 - sstep(0.84, 1.0, t);
        const sc = p.size * pop * out;
        if (sc <= 0.001) continue;
        _pos.set(p.x, p.y, p.z);
        _euler.set(p.tilt, p.spin, 0, 'YXZ');
        _quat.setFromEuler(_euler);
        _scale.set(sc, sc, sc);
        _mat.compose(_pos, _quat, _scale);
        mesh.setMatrixAt(n, _mat);
        const o3 = n * 3;
        colArr[o3] = p.r; colArr[o3 + 1] = p.g; colArr[o3 + 2] = p.b;
        n++;
        if (n >= this.max) break;
      }
      mesh.count = n;
      if (n > 0) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
    }

    // ---------------- Bubbles ----------------
    {
      const mesh = this._bubble.mesh;
      const colArr = mesh.instanceColor.array;
      const bAlpha = this._bubble.alphaArr;
      let n = 0;
      const pool = this._pools.bubble, items = pool.items;
      for (let i = 0; i < pool.count; i++) {
        const p = items[i];
        if (p.delayLeft > 0) continue;
        const t = p.age / p.life;
        if (t >= 1) continue;
        const grow = 0.35 + 0.65 * sstep(0, 0.16, t);
        const sc = p.size * 0.5 * grow * (1 - sstep(0.8, 1.0, t));
        if (sc <= 0.001) continue;
        const wob = 1 + 0.06 * Math.sin(p.age * p.freq * 2.2 + p.phase);
        _pos.set(p.x, p.y, p.z);
        _euler.set(0, p.spin, 0, 'YXZ');
        _quat.setFromEuler(_euler);
        _scale.set(sc / wob, sc * wob, sc / wob);
        _mat.compose(_pos, _quat, _scale);
        mesh.setMatrixAt(n, _mat);
        const o3 = n * 3;
        colArr[o3] = p.r; colArr[o3 + 1] = p.g; colArr[o3 + 2] = p.b;
        bAlpha[n] = sstep(0, 0.1, t) * (1 - sstep(0.78, 1.0, t));
        n++;
        if (n >= this.max) break;
      }
      mesh.count = n;
      if (n > 0) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
        this._bubble.alphaAttr.needsUpdate = true;
      }
    }
  }
}

// Shared scratch objects (used synchronously, never stored)
const _col = new THREE.Color();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _mat = new THREE.Matrix4();

export default ParticleSystem3D;
