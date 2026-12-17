// Studio harness for src/three/props3d.js — renders the 7 models in a lineup on a
// warm dark ground plane with a 112-tall hero capsule dummy for scale.
// Verified by tests/3d_props_test.mjs (Vite on port 5220).
import * as THREE from 'three';
import { toonMat, basicMat, addOutline, canvasTexture } from '/src/three/kit.js';
import { createPickup3D, createDestructible3D } from '/src/three/props3d.js';

const W = 1600, H = 900;
const stage = document.getElementById('stage');
const canvasWrap = document.getElementById('canvasWrap');
const labelsEl = document.getElementById('labels');
const modeCap = document.getElementById('modeCap');

// ---------------------------------------------------------------------------
// Renderer / scene / camera
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
canvasWrap.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = canvasTexture(512, 288, (ctx, w, h) => {
  const g = ctx.createRadialGradient(w * 0.5, h * 0.42, 8, w * 0.5, h * 0.46, w * 0.64);
  g.addColorStop(0, '#2b1912'); g.addColorStop(0.45, '#1a100c'); g.addColorStop(1, '#0b0605');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
});
scene.fog = new THREE.Fog(0x120b09, 1500, 2700);

const camera = new THREE.PerspectiveCamera(30, W / H, 5, 9000);

// lights — warm key from upper-left-front (matches prop shine marks), cool rim from back-right.
// Tuned so the top toon band lands near ~1.0x albedo (rich saturated colors, not washed out).
scene.add(new THREE.HemisphereLight(0xffe6cc, 0x3a2530, 0.72));
const keyLight = new THREE.DirectionalLight(0xfff0dc, 2.18);
keyLight.position.set(-260, 430, 540);
scene.add(keyLight);
const rimLight = new THREE.DirectionalLight(0x8fc2ff, 0.5);
rimLight.position.set(300, 240, -400);
scene.add(rimLight);
const fillLight = new THREE.DirectionalLight(0xffc89a, 0.26);
fillLight.position.set(360, 120, 360);
scene.add(fillLight);

// ---------------------------------------------------------------------------
// Warm dark studio ground with a soft light pool
// ---------------------------------------------------------------------------
{
  const groundGeo = new THREE.PlaneGeometry(9000, 7000);
  const groundMat = new THREE.MeshBasicMaterial({ color: 0x1e1412 });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -600);
  scene.add(ground);

  const poolTex = canvasTexture(512, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(1, 0.5);
    const g = ctx.createRadialGradient(0, 0, 12, 0, 0, 250);
    g.addColorStop(0, 'rgba(150,99,66,0.95)');
    g.addColorStop(0.42, 'rgba(104,67,47,0.62)');
    g.addColorStop(0.78, 'rgba(62,39,30,0.26)');
    g.addColorStop(1, 'rgba(30,18,15,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 250, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  });
  const poolMat = basicMat(0xffffff, { map: poolTex, transparent: true, depthWrite: false, fog: false });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1850, 900), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(-10, 0.25, -6);
  pool.renderOrder = -2;
  scene.add(pool);

  // faint inner pool for extra punch under the lineup
  const pool2 = new THREE.Mesh(new THREE.PlaneGeometry(1050, 420), poolMat);
  pool2.rotation.x = -Math.PI / 2;
  pool2.position.set(-12, 0.35, 14);
  pool2.renderOrder = -1;
  pool2.material = poolMat;
  scene.add(pool2);
}

// ---------------------------------------------------------------------------
// 112-tall capsule dummy
// ---------------------------------------------------------------------------
function makeDummy() {
  const g = new THREE.Group();
  g.name = 'dummy';
  const capGeo = new THREE.CapsuleGeometry(18, 76, 6, 16);
  const capMat = toonMat(0x6f8aa6, { emissive: 0x182838, emissiveIntensity: 0.32 });
  const body = new THREE.Mesh(capGeo, capMat);
  body.position.y = 56;
  addOutline(body, 1.045);
  g.add(body);

  // head band marker (reads as "stand-in hero")
  const bandGeo = new THREE.TorusGeometry(18.3, 1.35, 6, 22);
  bandGeo.rotateX(Math.PI / 2);
  const bandMat = toonMat(0xffe6bd, { emissive: 0x6b4a1f, emissiveIntensity: 0.35 });
  const band = new THREE.Mesh(bandGeo, bandMat);
  band.position.y = 95;
  addOutline(band, 1.09);
  g.add(band);

  // shadow
  const shGeo = new THREE.CircleGeometry(1, 24);
  const shMat = basicMat(0x000000, { transparent: true, opacity: 0.34, depthWrite: false });
  const sh = new THREE.Mesh(shGeo, shMat);
  sh.rotation.x = -Math.PI / 2;
  sh.scale.set(27, 15, 1);
  sh.position.y = 1.2;
  sh.renderOrder = 0;
  sh.userData.isBlobShadow = true;
  g.add(sh);
  return g;
}

// ---------------------------------------------------------------------------
// Lineup
// ---------------------------------------------------------------------------
const items = [
  { key: 'dummy', x: -338, tag: 'HERO', sub: 'skala 112 px', anchor: [-338, 0, 30] },
  { key: 'coin', x: -252, tag: 'Duit Rakyat', sub: 'coin · ⌀26', anchor: [-252, 0, 30] },
  { key: 'heal', x: -168, tag: 'Es Teh Manis', sub: 'heal · 38 tinggi', anchor: [-168, 0, 30] },
  { key: 'orb', x: -82, tag: 'Bola Semangat', sub: 'orb · r26', anchor: [-82, 0, 30] },
  { key: 'crate', x: 14, tag: 'Peti Bantuan', sub: 'crate · 52×48', anchor: [14, 0, 30] },
  { key: 'barrel', x: 108, tag: 'Drum Minyak', sub: 'barrel · ⌀38×52', anchor: [108, 0, 30] },
  { key: 'urn', x: 196, tag: 'Guci Emas', sub: 'urn · 34×60', anchor: [196, 0, 30] },
  { key: 'goldpile', x: 300, tag: 'Tumpukan Emas', sub: 'goldpile · 64×38', anchor: [300, 0, 30] },
];

const dummy = makeDummy();
dummy.position.x = -338;
scene.add(dummy);

const coin = createPickup3D('coin');
const heal = createPickup3D('heal');
const orb = createPickup3D('orb');
const crate = createDestructible3D('crate');
const barrel = createDestructible3D('barrel');
const urn = createDestructible3D('urn');
const goldpile = createDestructible3D('goldpile');

const placed = {
  coin: { inst: coin, x: -252 },
  heal: { inst: heal, x: -168 },
  orb: { inst: orb, x: -82 },
  crate: { inst: crate, x: 14 },
  barrel: { inst: barrel, x: 108 },
  urn: { inst: urn, x: 196 },
  goldpile: { inst: goldpile, x: 300 },
};
for (const k of Object.keys(placed)) {
  placed[k].inst.group.position.set(placed[k].x, 0, 0);
  scene.add(placed[k].inst.group);
}

// DOM tags
const tags = {};
for (const it of items) {
  const el = document.createElement('div');
  el.className = 'tag' + (it.key === 'dummy' ? ' hero' : '');
  const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = it.tag;
  const sb = document.createElement('div'); sb.className = 'sb'; sb.textContent = it.sub;
  el.appendChild(nm); el.appendChild(sb);
  labelsEl.appendChild(el);
  tags[it.key] = { el, sb, it, baseSub: it.sub, sub: it.sub };
}

function updateTags(project) {
  for (const it of items) {
    const t = tags[it.key];
    const v = new THREE.Vector3(it.anchor[0], it.anchor[1] - 6, it.anchor[2]).project(camera);
    const sx = (v.x * 0.5 + 0.5) * W;
    const sy = (-v.y * 0.5 + 0.5) * H + 8;
    const visible = v.z < 1 && sx > -80 && sx < W + 80 && sy > -40 && sy < H + 40;
    t.el.style.display = visible ? 'block' : 'none';
    t.el.style.left = sx.toFixed(1) + 'px';
    t.el.style.top = sy.toFixed(1) + 'px';
  }
}

// ---------------------------------------------------------------------------
// Views & modes
// ---------------------------------------------------------------------------
const VIEWS = {
  lineup: { fov: 30, pos: [36, 322, 808], target: [-10, 40, 0] },
  pickups: { fov: 30, pos: [-131, 177.5, 242], target: [-159, 40, 0] },
  destructibles: { fov: 30, pos: [203, 198, 377], target: [166, 30, 0] },
  far: { fov: 44, pos: [26, 405, 650], target: [-14, 34, 0] },
};

function setView(name) {
  const v = VIEWS[name] || VIEWS.lineup;
  camera.fov = v.fov;
  camera.position.set(v.pos[0], v.pos[1], v.pos[2]);
  camera.lookAt(v.target[0], v.target[1], v.target[2]);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
}

const HIT_VALUES = { crate: 1.0, barrel: 0.82, urn: 0.68, goldpile: 0.92 };
const HP_VALUES = { crate: 0.55, barrel: 0.7, urn: 0.6, goldpile: 0.5 };

function renderAll(t, hitMode) {
  coin.update(1 / 60, t);
  heal.update(1 / 60, t);
  orb.update(1 / 60, t);
  for (const k of ['crate', 'barrel', 'urn', 'goldpile']) {
    if (hitMode) placed[k].inst.update(0, t, { hitFlash: HIT_VALUES[k], hpRatio: HP_VALUES[k] });
    else placed[k].inst.update(1 / 60, t, { hitFlash: 0, hpRatio: 1 });
  }
  renderer.render(scene, camera);
}

function applyHitTags(hitMode) {
  for (const it of items) {
    const t = tags[it.key];
    if (hitMode && HIT_VALUES[it.key] !== undefined) {
      t.el.classList.add('hit');
      t.sb.textContent = `hitFlash ${HIT_VALUES[it.key].toFixed(2)} · hp ${Math.round(HP_VALUES[it.key] * 100)}%`;
    } else {
      t.el.classList.remove('hit');
      t.sb.textContent = t.baseSub;
    }
  }
}

const MODE_CAPS = {
  lineup: 'Lineup — <b>7 model + dummy hero 112 px</b> pada skala data asli · pickup hover/bob di atas blob shadow · semua label menghadap kamera 3/4 gameplay.',
  hit: 'Pose <b>hitFlash</b> — crate 1.00 · barrel 0.82 · urn 0.68 · goldpile 0.92 (+ hpRatio 0.5–0.7): squash &amp; jitter rotasi + flash emissive putih + halo aditif; material kembali normal saat hitFlash = 0.',
  pickups: 'Close-up <b>pickup</b> — Duit Rakyat (koin emas emboss “Rp”, spin Y 4 rad/s), Es Teh Manis (cup transparan, teh amber, es batu, tutup bening+ring emas, sedotan merah, pita “ES TEH”, ring heal), Bola Semangat (bola energi sian, bintang emas, halo berduri mengorbit).',
  destructibles: 'Close-up <b>destructible</b> — Peti Bantuan (papan kayu, label “BANTUAN”, retak), Drum Minyak (rusuk baja, pita hazard emas, label “AWAS!”, kilap), Guci Emas (lathe, kuping ukur, permata merah, shine), Tumpukan Emas (gundukan koin bertekstur, batang emas stempel “24K”, kilau).',
  far: 'Uji keterbacaan jarak gameplay — kamera lebih jauh & FOV 44: silhouette, warna aksen, dan kilau tetap terbaca tanpa label.',
};

function fitStage() {
  const s = Math.min(window.innerWidth / W, window.innerHeight / H);
  const ox = (window.innerWidth - W * s) / 2, oy = (window.innerHeight - H * s) / 2;
  stage.style.transform = `translate(${ox}px, ${oy}px) scale(${s})`;
}
window.addEventListener('resize', fitStage);
fitStage();

function present(viewName, modeName, t) {
  setView(viewName);
  const hitMode = modeName === 'hit';
  renderAll(t, hitMode);
  applyHitTags(hitMode);
  stage.classList.toggle('nolabels', viewName !== 'lineup');
  modeCap.innerHTML = MODE_CAPS[modeName] || MODE_CAPS.lineup;
  updateTags();
}

window.PROPS3D = {
  ready: true,
  W, H,
  THREE,
  api: { createPickup3D, createDestructible3D },
  instances: { coin, heal, orb, crate, barrel, urn, goldpile, dummy },
  get camera() { return camera; },
  lineup(t = 2.2) { present('lineup', 'lineup', t); },
  hitflash(t = 1.15) { present('lineup', 'hit', t); },
  closeup(which = 'pickups', t = 2.2) {
    if (which === 'destructibles') present('destructibles', 'destructibles', t);
    else present('pickups', 'pickups', t);
  },
  far(t = 2.2) { present('far', 'far', t); },
  info() {
    const r = renderer.info.render;
    return { calls: r.calls, triangles: r.triangles, points: r.points, lines: r.lines, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures };
  },
};

// First paint (default lineup) so the page is never blank.
present('lineup', 'lineup', 2.2);
