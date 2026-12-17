// SATRIA AMUK 3D — Ultimate spectacle FX for the three heroes.
//   Lodaya  → tiger()     : colossal white-gold tiger spirit (roaring head, flame mane, reaching paws)
//   Kenari  → phoenix()   : giant radiant solar phoenix streaking forward
//   Baruna  → tsunami()   : towering crescent tidal wave wall
//             lightning() : sky-to-ground thunderbolt with branches + ground burst
//
// Conventions: world units = legacy 2D px; ground y = 0; +X right, +Z toward camera;
// every `angle` is rotation.y (0 = +Z forward). All effects are self-timed and cleaned up.
import * as THREE from 'three';
import {
  TAU, clamp, lerp, easeOutCubic, mulberry32, canvasTexture, glowTexture,
} from './kit.js';

// ---------------------------------------------------------------------------
// Small math / canvas helpers
// ---------------------------------------------------------------------------
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const easeOutBack = (t, s = 1.7) => {
  t = clamp(t, 0, 1);
  const u = t - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
};
const fadeTail = (t, start = 0.65) => 1 - smooth(clamp((t - start) / (1 - start), 0, 1));
const rgba = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

function polyPath(ctx, pts) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
    else ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
}

/** Draws a curved, pointed feather/flame plume into ctx. Returns { tip, spineAt }. */
function drawFeather(ctx, x0, y0, ang, len, width, bend, fill, stroke = null, lw = 10, steps = 20) {
  const ca = Math.cos(ang), sa = Math.sin(ang), nx = -sa, ny = ca;
  const spineAt = (t) => {
    const off = bend * len * Math.sin(Math.PI * t) * 0.5;
    return [x0 + ca * len * t + nx * off, y0 + sa * len * t + ny * off];
  };
  const halfAt = (t) => {
    if (t <= 0) return width * 0.14;
    if (t >= 1) return 0;
    return width * 0.62 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.68)), 0.62) * (1 - 0.2 * t) * Math.pow(1 - t, 0.22);
  };
  const left = [], right = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const sp = spineAt(t), off = bend * len * Math.sin(Math.PI * t) * 0.5;
    const sx = x0 + ca * len * t, sy = y0 + sa * len * t;
    const sx2 = sx + nx * off, sy2 = sy + ny * off;
    const h = halfAt(t);
    left.push([sx2 + nx * h, sy2 + ny * h]);
    if (i < steps) right.push([sx2 - nx * h, sy2 - ny * h]);
  }
  const pts = left.concat(right.reverse());
  const tip = spineAt(1);
  polyPath(ctx, pts);
  if (fill) {
    ctx.fillStyle = fill(tip, pts);
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  return { tip, spineAt, pts };
}

function featherGrad(ctx, x0, y0, tip, stops) {
  const g = ctx.createLinearGradient(x0, y0, tip[0], tip[1]);
  for (const [s, c] of stops) g.addColorStop(s, c);
  return g;
}

// ---------------------------------------------------------------------------
// LODAYA — white-gold tiger spirit textures
// ---------------------------------------------------------------------------
function paintTigerHead(ctx, W, H) {
  const ink = '#2a120b';
  const stripe = '#37170c';
  const both = (fn) => {
    for (const s of [1, -1]) {
      ctx.save();
      ctx.translate(512, 0); ctx.scale(s, 1); ctx.translate(-512, 0);
      fn();
      ctx.restore();
    }
  };
  const stroke = (pts, color, lw) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 3) {
      ctx.bezierCurveTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], pts[i + 2][0], pts[i + 2][1]);
    }
    ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.stroke();
  };
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  // ---- 1) chest / neck flame ruff (lowest layer, melts into ground fire)
  ctx.beginPath();
  ctx.moveTo(310, 830);
  ctx.quadraticCurveTo(258, 916, 266, 1032);
  ctx.quadraticCurveTo(326, 982, 376, 946);
  ctx.quadraticCurveTo(388, 1004, 420, 1036);
  ctx.quadraticCurveTo(452, 990, 474, 954);
  ctx.quadraticCurveTo(500, 1008, 512, 1040);
  ctx.quadraticCurveTo(524, 1008, 550, 954);
  ctx.quadraticCurveTo(572, 990, 604, 1036);
  ctx.quadraticCurveTo(636, 1004, 648, 946);
  ctx.quadraticCurveTo(698, 982, 758, 1032);
  ctx.quadraticCurveTo(766, 916, 714, 830);
  ctx.closePath();
  {
    const g = ctx.createLinearGradient(0, 830, 0, 1030);
    g.addColorStop(0, '#fff6e3'); g.addColorStop(0.55, '#ffe6b4'); g.addColorStop(1, '#ffc56a');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 17; ctx.stroke();
  }
  stroke([[512, 902], [502, 938], [492, 986], [474, 1022]], '#e7b97a', 13);
  stroke([[512, 902], [524, 938], [534, 986], [552, 1022]], '#e7b97a', 13);
  stroke([[392, 900], [352, 932], [322, 976], [296, 1012]], '#e7b97a', 12);
  stroke([[632, 900], [672, 932], [702, 976], [728, 1012]], '#e7b97a', 12);

  // ---- 2) cheek fur tufts (behind head base)
  both(() => {
    const tk = (build, gradEnd) => {
      ctx.beginPath(); build();
      const g = ctx.createLinearGradient(740, 400, 980, 820);
      g.addColorStop(0, '#fff8e8'); g.addColorStop(1, gradEnd);
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 17; ctx.stroke();
    };
    tk(() => { ctx.moveTo(742, 392); ctx.bezierCurveTo(838, 368, 930, 392, 996, 462); ctx.bezierCurveTo(932, 468, 880, 482, 834, 512); ctx.closePath(); }, '#edc993');
    tk(() => { ctx.moveTo(796, 564); ctx.bezierCurveTo(888, 562, 964, 620, 1004, 708); ctx.bezierCurveTo(930, 684, 874, 680, 818, 694); ctx.closePath(); }, '#e8bf86');
    tk(() => { ctx.moveTo(752, 704); ctx.bezierCurveTo(844, 748, 902, 826, 914, 928); ctx.bezierCurveTo(858, 884, 812, 866, 754, 858); ctx.closePath(); }, '#e2b77b');
    // small fur notches
    stroke([[842, 436], [882, 432], [918, 438], [944, 450]], '#e4bd86', 9);
    stroke([[848, 610], [888, 622], [926, 646], [950, 674]], '#dfb479', 9);
    stroke([[798, 766], [838, 796], [872, 842], [888, 892]], '#d9ac70', 9);
    // stripes on tufts
    stroke([[902, 420], [922, 436], [938, 452], [948, 470]], stripe, 17);
    stroke([[924, 636], [946, 664], [962, 688], [972, 712]], stripe, 17);
    stroke([[854, 826], [868, 854], [878, 886], [884, 912]], stripe, 17);
  });

  // ---- 3) ears
  both(() => {
    // outer ear
    ctx.beginPath();
    ctx.moveTo(636, 242);
    ctx.bezierCurveTo(662, 138, 750, 56, 838, 52);
    ctx.bezierCurveTo(894, 58, 926, 140, 912, 250);
    ctx.bezierCurveTo(902, 306, 880, 350, 850, 386);
    ctx.bezierCurveTo(788, 326, 716, 272, 636, 242);
    ctx.closePath();
    {
      const g = ctx.createLinearGradient(700, 80, 900, 380);
      g.addColorStop(0, '#fffbf0'); g.addColorStop(0.6, '#fff0d2'); g.addColorStop(1, '#eccb98');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 18; ctx.stroke();
    }
    // inner ear
    ctx.beginPath();
    ctx.moveTo(692, 232);
    ctx.bezierCurveTo(714, 160, 772, 106, 832, 100);
    ctx.bezierCurveTo(866, 110, 882, 172, 872, 246);
    ctx.bezierCurveTo(864, 290, 848, 324, 828, 348);
    ctx.bezierCurveTo(786, 302, 738, 260, 692, 232);
    ctx.closePath();
    {
      const g = ctx.createLinearGradient(760, 110, 840, 340);
      g.addColorStop(0, '#6e2a1f'); g.addColorStop(0.35, '#d86b48'); g.addColorStop(0.72, '#ffb56f'); g.addColorStop(1, '#ffe1a8');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 11; ctx.stroke();
    }
    // ear tuft wisps
    stroke([[836, 176], [824, 204], [816, 236], [818, 268]], '#fff8e8', 18);
    stroke([[862, 170], [852, 200], [844, 228], [840, 252]], '#f3d4a5', 11);
    stroke([[804, 174], [792, 204], [788, 228], [792, 250]], '#f7dcb0', 10);
  });

  // ---- 4) head base silhouette
  const headBase = () => {
    ctx.beginPath();
    ctx.moveTo(512, 148);
    ctx.bezierCurveTo(664, 148, 790, 232, 806, 414);
    ctx.bezierCurveTo(812, 502, 840, 596, 876, 664);
    ctx.bezierCurveTo(836, 670, 804, 664, 780, 650);
    ctx.bezierCurveTo(796, 732, 756, 824, 662, 868);
    ctx.bezierCurveTo(614, 902, 564, 920, 512, 920);
    ctx.bezierCurveTo(460, 920, 410, 902, 362, 868);
    ctx.bezierCurveTo(268, 824, 228, 732, 244, 650);
    ctx.bezierCurveTo(220, 664, 188, 670, 148, 664);
    ctx.bezierCurveTo(184, 596, 212, 502, 218, 414);
    ctx.bezierCurveTo(234, 232, 360, 148, 512, 148);
    ctx.closePath();
  };
  headBase();
  {
    const g = ctx.createLinearGradient(0, 150, 0, 930);
    g.addColorStop(0, '#fffdf7'); g.addColorStop(0.45, '#fff5e1'); g.addColorStop(1, '#f1d5a8');
    ctx.fillStyle = g; ctx.fill();
  }
  // soft interior shading clipped to head
  ctx.save();
  headBase(); ctx.clip();
  let sg = ctx.createRadialGradient(512, 470, 90, 512, 470, 470);
  sg.addColorStop(0, 'rgba(255,255,255,0.55)'); sg.addColorStop(0.62, 'rgba(255,246,225,0)'); sg.addColorStop(1, 'rgba(214,168,112,0.45)');
  ctx.fillStyle = sg; ctx.fillRect(0, 100, 1024, 880);
  sg = ctx.createRadialGradient(512, 700, 40, 512, 700, 320);
  sg.addColorStop(0, 'rgba(255,226,170,0.25)'); sg.addColorStop(1, 'rgba(255,226,170,0)');
  ctx.fillStyle = sg; ctx.fillRect(200, 400, 624, 560);
  // fur texture strokes
  const furr = mulberry32(771);
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    const x = 512 + side * (200 + furr() * 170);
    const y = 240 + furr() * 380;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + side * 24, y + 26, x + side * 16, y + 58);
    ctx.strokeStyle = `rgba(205,158,100,${0.14 + furr() * 0.12})`;
    ctx.lineWidth = 7 + furr() * 5; ctx.stroke();
  }
  ctx.restore();
  headBase();
  ctx.strokeStyle = ink; ctx.lineWidth = 19; ctx.stroke();

  // rim highlights inside the silhouette
  both(() => {
    stroke([[742, 394], [812, 420], [862, 478], [872, 564]], 'rgba(255,214,130,0.65)', 11);
    stroke([[542, 184], [606, 194], [672, 224], [724, 266]], 'rgba(255,255,255,0.85)', 12);
    stroke([[760, 690], [742, 760], [706, 818], [656, 852]], 'rgba(255,236,196,0.8)', 10);
  });

  // ---- 5) stripes
  // central "王" crown mark
  stroke([[432, 214], [468, 198], [556, 198], [594, 216]], stripe, 30);
  stroke([[450, 280], [484, 270], [538, 270], [574, 282]], stripe, 27);
  stroke([[468, 344], [492, 336], [530, 336], [556, 346]], stripe, 26);
  stroke([[512, 172], [516, 222], [508, 298], [512, 368]], stripe, 29);
  // small crown flares
  both(() => {
    stroke([[566, 182], [592, 190], [616, 208], [630, 232]], stripe, 22);
    stroke([[648, 186], [672, 226], [686, 270], [690, 316]], stripe, 27);
    stroke([[724, 212], [752, 256], [768, 300], [772, 346]], stripe, 25);
    stroke([[790, 314], [780, 358], [772, 400], [766, 444]], stripe, 22);
    // cheek stripes
    stroke([[842, 420], [794, 412], [744, 420], [700, 440]], stripe, 27);
    stroke([[860, 564], [808, 548], [752, 544], [704, 554]], stripe, 28);
    stroke([[838, 682], [792, 656], [750, 638], [708, 630]], stripe, 26);
    stroke([[758, 800], [728, 778], [700, 764], [676, 756]], stripe, 21);
  });

  // ---- 6) eyes (fierce amber)
  both(() => {
    // eye socket shadow
    ctx.beginPath();
    ctx.moveTo(558, 500); ctx.bezierCurveTo(590, 438, 672, 410, 734, 446);
    ctx.bezierCurveTo(730, 484, 692, 514, 644, 524);
    ctx.bezierCurveTo(608, 530, 576, 520, 558, 500); ctx.closePath();
    ctx.fillStyle = '#2a0f09'; ctx.fill();
    // eye almond
    const eye = () => {
      ctx.beginPath();
      ctx.moveTo(578, 494); ctx.bezierCurveTo(602, 448, 670, 428, 724, 454);
      ctx.bezierCurveTo(724, 476, 694, 502, 650, 512);
      ctx.bezierCurveTo(620, 518, 594, 510, 578, 494); ctx.closePath();
    };
    eye();
    const eg = ctx.createLinearGradient(580, 450, 700, 510);
    eg.addColorStop(0, '#fff8c6'); eg.addColorStop(0.55, '#ffd95a'); eg.addColorStop(1, '#ffad1f');
    ctx.fillStyle = eg; ctx.fill();
    ctx.save(); eye(); ctx.clip();
    // iris
    const ir = ctx.createRadialGradient(648, 472, 4, 648, 474, 44);
    ir.addColorStop(0, '#fffbe0'); ir.addColorStop(0.3, '#ffd541'); ir.addColorStop(0.7, '#ff9a12'); ir.addColorStop(1, '#b44b06');
    ctx.fillStyle = ir; ctx.beginPath(); ctx.arc(648, 472, 42, 0, TAU); ctx.fill();
    // radial iris streaks
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      ctx.beginPath(); ctx.moveTo(648 + Math.cos(a) * 16, 472 + Math.sin(a) * 16);
      ctx.lineTo(648 + Math.cos(a) * 38, 472 + Math.sin(a) * 38);
      ctx.strokeStyle = i % 2 ? 'rgba(255,245,180,0.55)' : 'rgba(150,55,0,0.35)'; ctx.lineWidth = 3; ctx.stroke();
    }
    // slit pupil
    ctx.fillStyle = '#190805';
    ctx.beginPath(); ctx.ellipse(648, 472, 12, 36, -0.06, 0, TAU); ctx.fill();
    // glints
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(631, 455, 9, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(662, 490, 4.5, 0, TAU); ctx.fill();
    ctx.restore();
    // heavy upper lid
    ctx.beginPath();
    ctx.moveTo(568, 494); ctx.bezierCurveTo(598, 440, 674, 418, 732, 448);
    ctx.strokeStyle = ink; ctx.lineWidth = 20; ctx.lineCap = 'round'; ctx.stroke();
    // lower lid
    ctx.beginPath();
    ctx.moveTo(586, 504); ctx.bezierCurveTo(620, 526, 692, 512, 722, 470);
    ctx.strokeStyle = ink; ctx.lineWidth = 12; ctx.stroke();
    // brow slash
    stroke([[560, 444], [590, 412], [648, 398], [700, 410]], stripe, 24);
  });

  // ---- 7) roaring mouth cavity
  const mouth = () => {
    ctx.beginPath();
    ctx.moveTo(370, 632);
    ctx.bezierCurveTo(420, 596, 604, 596, 654, 632);
    ctx.bezierCurveTo(676, 708, 646, 812, 512, 872);
    ctx.bezierCurveTo(378, 812, 348, 708, 370, 632);
    ctx.closePath();
  };
  mouth();
  {
    const g = ctx.createLinearGradient(0, 610, 0, 870);
    g.addColorStop(0, '#160407'); g.addColorStop(0.55, '#3b0910'); g.addColorStop(1, '#741522');
    ctx.fillStyle = g; ctx.fill();
  }
  ctx.save(); mouth(); ctx.clip();
  // throat fire glow
  let mg = ctx.createRadialGradient(512, 820, 10, 512, 810, 190);
  mg.addColorStop(0, 'rgba(255,150,52,0.92)'); mg.addColorStop(0.45, 'rgba(224,74,28,0.55)'); mg.addColorStop(1, 'rgba(120,20,16,0)');
  ctx.fillStyle = mg; ctx.fillRect(300, 590, 430, 300);
  // tongue
  ctx.beginPath();
  ctx.moveTo(512, 764); ctx.bezierCurveTo(562, 746, 604, 778, 594, 824);
  ctx.bezierCurveTo(576, 852, 544, 858, 512, 851);
  ctx.bezierCurveTo(480, 858, 448, 852, 430, 824);
  ctx.bezierCurveTo(420, 778, 462, 746, 512, 764); ctx.closePath();
  {
    const tg = ctx.createLinearGradient(0, 752, 0, 856);
    tg.addColorStop(0, '#ff8b78'); tg.addColorStop(0.5, '#f25150'); tg.addColorStop(1, '#c21f32');
    ctx.fillStyle = tg; ctx.fill(); ctx.strokeStyle = '#4a0710'; ctx.lineWidth = 9; ctx.stroke();
  }
  stroke([[512, 778], [504, 804], [506, 830], [512, 848]], '#8f1626', 6);
  stroke([[458, 790], [474, 800], [490, 804], [500, 804]], 'rgba(255,190,170,0.6)', 7);
  // lower teeth
  ctx.fillStyle = '#fff8e6'; ctx.strokeStyle = ink; ctx.lineWidth = 8;
  // lower canines
  both(() => {
    ctx.beginPath();
    ctx.moveTo(568, 842); ctx.bezierCurveTo(574, 808, 588, 772, 606, 744);
    ctx.bezierCurveTo(628, 776, 628, 820, 618, 850); ctx.closePath();
    const cg = ctx.createLinearGradient(570, 744, 620, 850);
    cg.addColorStop(0, '#fffef6'); cg.addColorStop(1, '#e9d0a2');
    ctx.fillStyle = cg; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 9; ctx.stroke();
  });
  for (const x of [512, 540, 568]) {
    ctx.beginPath(); ctx.roundRect(x - 12, 806, 24, 48, 9); ctx.fill(); ctx.stroke();
  }
  for (const x of [484, 456]) {
    ctx.beginPath(); ctx.roundRect(x - 12, 806, 24, 48, 9); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
  mouth();
  ctx.strokeStyle = ink; ctx.lineWidth = 17; ctx.stroke();

  // upper incisors (under the pads)
  both(() => {
    for (const x of [528, 556]) {
      ctx.beginPath();
      ctx.moveTo(x - 13, 624); ctx.lineTo(x + 13, 624); ctx.lineTo(x + 14, 666); ctx.lineTo(x, 680); ctx.lineTo(x - 14, 666); ctx.closePath();
      const g = ctx.createLinearGradient(0, 622, 0, 680);
      g.addColorStop(0, '#fffef6'); g.addColorStop(1, '#ecd3a5');
      ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 8; ctx.stroke();
    }
  });

  // ---- 8) muzzle pads
  both(() => {
    ctx.save();
    ctx.translate(622, 618); ctx.rotate(-0.08);
    ctx.beginPath(); ctx.ellipse(0, 0, 104, 78, 0, 0, TAU);
    const g = ctx.createLinearGradient(0, -78, 0, 78);
    g.addColorStop(0, '#fffdf7'); g.addColorStop(0.65, '#fbeed7'); g.addColorStop(1, '#e8c899');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 12; ctx.stroke();
    // whisker dots
    for (const [dx, dy] of [[8, -18], [38, -22], [66, -10], [0, 12], [30, 18], [62, 16]]) {
      ctx.beginPath(); ctx.arc(dx, dy, 6, 0, TAU); ctx.fillStyle = stripe; ctx.fill();
    }
    ctx.restore();
  });

  // upper fangs (drawn over pads / mouth)
  both(() => {
    ctx.beginPath();
    ctx.moveTo(584, 622);
    ctx.bezierCurveTo(618, 626, 646, 652, 640, 694);
    ctx.bezierCurveTo(634, 736, 610, 768, 580, 796);
    ctx.bezierCurveTo(588, 756, 584, 712, 566, 670);
    ctx.bezierCurveTo(562, 648, 568, 630, 584, 622);
    ctx.closePath();
    {
      const g = ctx.createLinearGradient(590, 624, 598, 796);
      g.addColorStop(0, '#fffef8'); g.addColorStop(0.55, '#fff5dc'); g.addColorStop(1, '#eccf9c');
      ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 11; ctx.stroke();
    }
    stroke([[588, 646], [609, 664], [614, 700], [603, 744]], 'rgba(255,255,255,0.9)', 7);
  });

  // ---- 9) nose + lips
  stroke([[512, 614], [514, 630], [510, 642], [512, 652]], ink, 10);
  both(() => {
    stroke([[512, 652], [482, 640], [438, 638], [396, 654]], ink, 11);
  });
  ctx.beginPath();
  ctx.moveTo(458, 552); ctx.bezierCurveTo(470, 530, 554, 530, 566, 552);
  ctx.bezierCurveTo(570, 576, 550, 602, 512, 616);
  ctx.bezierCurveTo(474, 602, 454, 576, 458, 552); ctx.closePath();
  {
    const g = ctx.createLinearGradient(0, 534, 0, 616);
    g.addColorStop(0, '#c46a58'); g.addColorStop(0.5, '#963c31'); g.addColorStop(1, '#68231f');
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 14; ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(494, 560, 22, 10, -0.25, 0, TAU); ctx.fillStyle = 'rgba(255,205,180,0.6)'; ctx.fill();
  both(() => {
    ctx.beginPath(); ctx.moveTo(530, 584); ctx.quadraticCurveTo(540, 578, 548, 588); ctx.strokeStyle = '#2a0c0a'; ctx.lineWidth = 8; ctx.stroke();
  });

  // ---- 10) whiskers
  both(() => {
    const whisk = [
      [[704, 606], [770, 584], [840, 574], [910, 580]],
      [[712, 630], [786, 622], [858, 632], [930, 658]],
      [[700, 654], [766, 662], [824, 692], [876, 740]],
    ];
    for (const w of whisk) {
      ctx.beginPath();
      ctx.moveTo(w[0][0], w[0][1]); ctx.bezierCurveTo(w[1][0], w[1][1], w[2][0], w[2][1], w[3][0], w[3][1]);
      ctx.strokeStyle = 'rgba(80,44,22,0.35)'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,252,240,0.96)'; ctx.lineWidth = 5; ctx.stroke();
    }
  });

  // subtle luminous rim on the brow/head silhouette
  both(() => {
    ctx.beginPath();
    ctx.moveTo(536, 158); ctx.bezierCurveTo(632, 164, 716, 202, 762, 264);
    ctx.strokeStyle = 'rgba(255,205,110,0.55)'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.stroke();
  });
}

function paintTigerMane(ctx, W, H, inner = false) {
  const cx = W / 2, cy = H / 2, R = W * 0.485;
  const rng = mulberry32(inner ? 90210 : 1337);
  ctx.clearRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';
  const base = ctx.createRadialGradient(cx, cy, R * 0.08, cx, cy, R * 0.72);
  if (inner) {
    base.addColorStop(0, 'rgba(255,252,226,0.95)'); base.addColorStop(0.45, 'rgba(255,214,92,0.72)');
    base.addColorStop(0.75, 'rgba(255,150,32,0.28)'); base.addColorStop(1, 'rgba(255,120,20,0)');
  } else {
    base.addColorStop(0, 'rgba(255,188,70,0.72)'); base.addColorStop(0.5, 'rgba(255,122,22,0.36)');
    base.addColorStop(0.82, 'rgba(255,80,12,0.14)'); base.addColorStop(1, 'rgba(255,70,10,0)');
  }
  ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);

  const count = inner ? 22 : 28;
  for (let k = 0; k < count; k++) {
    const a = (k / count) * TAU + (rng() - 0.5) * 0.1;
    const up = Math.max(0, -Math.sin(a));
    const long = (k % 2 === 0 ? 1 : 0.74) * (0.9 + rng() * 0.24) * (0.9 + 0.2 * up);
    const r0 = R * (inner ? 0.3 : 0.4);
    const outer = R * (inner ? 0.8 : 0.995) * long;
    const len = outer - r0;
    const bend = (rng() - 0.5) * 0.36 + (k % 2 ? 0.12 : -0.12);
    const wa = 0.085 + rng() * 0.065;
    const ta = a + bend * 0.55;
    const tip = [cx + Math.cos(ta) * outer, cy + Math.sin(ta) * outer];
    const b1 = [cx + Math.cos(a - wa) * r0, cy + Math.sin(a - wa) * r0];
    const b2 = [cx + Math.cos(a + wa) * r0, cy + Math.sin(a + wa) * r0];
    const c1 = [cx + Math.cos(a - wa * 1.25 + bend * 0.1) * (r0 + len * 0.55), cy + Math.sin(a - wa * 1.25 + bend * 0.1) * (r0 + len * 0.55)];
    const c2 = [cx + Math.cos(a + wa * 1.25 + bend * 0.2) * (r0 + len * 0.5), cy + Math.sin(a + wa * 1.25 + bend * 0.2) * (r0 + len * 0.5)];
    ctx.beginPath();
    ctx.moveTo(b1[0], b1[1]);
    ctx.quadraticCurveTo(c1[0], c1[1], tip[0], tip[1]);
    ctx.quadraticCurveTo(c2[0], c2[1], b2[0], b2[1]);
    ctx.closePath();
    const g = ctx.createLinearGradient(b1[0], b1[1], tip[0], tip[1]);
    if (inner) {
      g.addColorStop(0, 'rgba(255,252,224,0.98)'); g.addColorStop(0.5, 'rgba(255,214,92,0.9)'); g.addColorStop(1, 'rgba(255,146,30,0.12)');
    } else {
      g.addColorStop(0, 'rgba(255,178,54,0.9)'); g.addColorStop(0.55, 'rgba(255,108,18,0.78)'); g.addColorStop(1, 'rgba(255,62,10,0.1)');
    }
    ctx.shadowColor = inner ? 'rgba(255,220,120,0.9)' : 'rgba(255,126,24,0.9)';
    ctx.shadowBlur = inner ? 12 : 16;
    ctx.fillStyle = g; ctx.fill();
  }
  // detached embers / wisps
  const wn = inner ? 7 : 10;
  for (let i = 0; i < wn; i++) {
    const a = rng() * TAU, r = R * (0.7 + rng() * 0.26);
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    const len = 26 + rng() * 34, wa = 0.07 + rng() * 0.05;
    const tip = [x + Math.cos(a + 0.22) * len, y + Math.sin(a + 0.22) * len];
    const b1 = [x + Math.cos(a - wa) * 12, y + Math.sin(a - wa) * 12];
    const b2 = [x + Math.cos(a + wa) * 12, y + Math.sin(a + wa) * 12];
    ctx.beginPath(); ctx.moveTo(b1[0], b1[1]); ctx.quadraticCurveTo(x + Math.cos(a - 0.12) * len * 0.6, y + Math.sin(a - 0.12) * len * 0.6, tip[0], tip[1]); ctx.quadraticCurveTo(x + Math.cos(a + 0.14) * len * 0.5, y + Math.sin(a + 0.14) * len * 0.5, b2[0], b2[1]); ctx.closePath();
    ctx.fillStyle = inner ? 'rgba(255,236,160,0.85)' : 'rgba(255,160,48,0.8)';
    ctx.shadowBlur = 10; ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
  ctx.globalCompositeOperation = 'source-over';
}

function paintTigerPaw(ctx, W, H) {
  const ink = '#2a120b';
  const stripe = '#37170c';
  ctx.clearRect(0, 0, W, H);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  // forearm + palm silhouette
  const arm = () => {
    ctx.beginPath();
    ctx.moveTo(180, -14);
    ctx.bezierCurveTo(178, 78, 188, 144, 150, 186);
    ctx.bezierCurveTo(86, 216, 68, 300, 96, 356);
    ctx.bezierCurveTo(122, 418, 188, 456, 256, 456);
    ctx.bezierCurveTo(324, 456, 390, 418, 416, 356);
    ctx.bezierCurveTo(444, 300, 426, 216, 362, 186);
    ctx.bezierCurveTo(324, 144, 334, 78, 332, -14);
    ctx.closePath();
  };
  arm();
  {
    const g = ctx.createLinearGradient(0, 0, 0, 460);
    g.addColorStop(0, '#fff9ec'); g.addColorStop(0.55, '#fff0d6'); g.addColorStop(1, '#efd0a0');
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 20; ctx.stroke();
  }
  ctx.save(); arm(); ctx.clip();
  // forearm stripes
  for (const [y, lw] of [[42, 30], [106, 30], [166, 27]]) {
    ctx.beginPath();
    ctx.moveTo(166, y);
    ctx.bezierCurveTo(210, y + 22, 300, y + 22, 344, y - 2);
    ctx.strokeStyle = stripe; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.stroke();
  }
  // soft underside shading
  const sh = ctx.createRadialGradient(256, 340, 40, 256, 360, 220);
  sh.addColorStop(0, 'rgba(255,228,170,0.28)'); sh.addColorStop(1, 'rgba(210,160,96,0.35)');
  ctx.fillStyle = sh; ctx.fillRect(40, 170, 440, 320);
  ctx.restore();

  // toes (bumpy lobes along bottom)
  const toes = [
    [128, 388, 52, 72, -0.28, 6],
    [212, 402, 52, 78, -0.09, 3],
    [300, 402, 52, 78, 0.09, -3],
    [384, 388, 52, 72, 0.28, -6],
  ];
  for (const [cx, cy, rx, ry, rot] of toes) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    const g = ctx.createLinearGradient(0, -ry, 0, ry);
    g.addColorStop(0, '#fff7e8'); g.addColorStop(1, '#eccd9c');
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 16; ctx.stroke();
    // toe fur highlight
    ctx.beginPath(); ctx.ellipse(-10, -18, rx * 0.42, ry * 0.3, -0.3, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
    ctx.restore();
  }
  // crease lines between toes
  for (const x of [170, 256, 342]) {
    ctx.beginPath(); ctx.moveTo(x, 356); ctx.quadraticCurveTo(x + (x - 256) * 0.12, 396, x + (x - 256) * 0.2, 430);
    ctx.strokeStyle = 'rgba(42,18,11,0.55)'; ctx.lineWidth = 9; ctx.stroke();
  }

  // curved claws
  for (const [cx, cy, rx, ry, rot, tipDx] of toes) {
    const bx = cx + tipDx * 0.2, by = cy + 34;
    const tipX = cx + tipDx, tipY = 508;
    ctx.beginPath();
    ctx.moveTo(bx - 25, by - 6);
    ctx.bezierCurveTo(bx - 22, by + 30, tipX - 12 + tipDx * 0.2, tipY - 30, tipX, tipY);
    ctx.bezierCurveTo(tipX - 10 + tipDx * 0.3, tipY - 26, bx + 28, by + 20, bx + 25, by - 4);
    ctx.closePath();
    const g = ctx.createLinearGradient(bx, by, tipX, tipY);
    g.addColorStop(0, '#fffef8'); g.addColorStop(0.5, '#ffedc0'); g.addColorStop(1, '#d8ac6c');
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 11; ctx.stroke();
    // claw shine
    ctx.beginPath(); ctx.moveTo(bx - 12, by + 12); ctx.quadraticCurveTo(bx - 10, by + 36, tipX - 4, tipY - 24);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke();
  }

  // rim highlight along paw edges
  ctx.beginPath(); ctx.moveTo(106, 322); ctx.bezierCurveTo(118, 382, 154, 418, 196, 436);
  ctx.strokeStyle = 'rgba(255,212,126,0.8)'; ctx.lineWidth = 10; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(406, 322); ctx.bezierCurveTo(394, 382, 358, 418, 316, 436);
  ctx.strokeStyle = 'rgba(255,212,126,0.8)'; ctx.lineWidth = 10; ctx.stroke();
}

function paintFireRing(ctx, W, H) {
  ctx.clearRect(0, 0, W, H);
  const cx = W / 2, cy = H / 2, rng = mulberry32(9182);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  // soft ring core
  ctx.save();
  ctx.shadowColor = 'rgba(255,150,32,0.95)'; ctx.shadowBlur = 26;
  ctx.beginPath(); ctx.arc(cx, cy, 188, 0, TAU);
  ctx.strokeStyle = 'rgba(255,205,96,0.9)'; ctx.lineWidth = 20; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 196, 0, TAU);
  ctx.strokeStyle = 'rgba(255,122,24,0.55)'; ctx.lineWidth = 34; ctx.stroke();
  ctx.restore();
  // inner thin ring
  ctx.beginPath(); ctx.arc(cx, cy, 152, 0, TAU);
  ctx.strokeStyle = 'rgba(255,236,170,0.55)'; ctx.lineWidth = 6; ctx.stroke();
  // flame ticks pointing outward
  for (let k = 0; k < 54; k++) {
    const a = (k / 54) * TAU + (rng() - 0.5) * 0.12;
    const r0 = 188 + rng() * 10;
    const len = 24 + rng() * 48;
    const wa = 0.026 + rng() * 0.03;
    const ta = a + (rng() - 0.5) * 0.18;
    const tip = [cx + Math.cos(ta) * (r0 + len), cy + Math.sin(ta) * (r0 + len)];
    const b1 = [cx + Math.cos(a - wa) * r0, cy + Math.sin(a - wa) * r0];
    const b2 = [cx + Math.cos(a + wa) * r0, cy + Math.sin(a + wa) * r0];
    const c1 = [cx + Math.cos(a - wa * 1.4 + 0.04) * (r0 + len * 0.55), cy + Math.sin(a - wa * 1.4 + 0.04) * (r0 + len * 0.55)];
    const c2 = [cx + Math.cos(a + wa * 1.4 - 0.04) * (r0 + len * 0.5), cy + Math.sin(a + wa * 1.4 - 0.04) * (r0 + len * 0.5)];
    ctx.beginPath(); ctx.moveTo(b1[0], b1[1]); ctx.quadraticCurveTo(c1[0], c1[1], tip[0], tip[1]); ctx.quadraticCurveTo(c2[0], c2[1], b2[0], b2[1]); ctx.closePath();
    const g = ctx.createLinearGradient(b1[0], b1[1], tip[0], tip[1]);
    g.addColorStop(0, 'rgba(255,228,140,0.95)'); g.addColorStop(0.5, 'rgba(255,150,40,0.85)'); g.addColorStop(1, 'rgba(255,84,16,0.1)');
    ctx.fillStyle = g; ctx.shadowColor = 'rgba(255,130,26,0.9)'; ctx.shadowBlur = 10; ctx.fill();
  }
  // inner flame licks
  for (let k = 0; k < 22; k++) {
    const a = (k / 22) * TAU + 0.2 + (rng() - 0.5) * 0.2;
    const r0 = 162 + rng() * 14;
    const len = 14 + rng() * 20;
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, 4 + rng() * 4, 0, TAU);
    ctx.fillStyle = 'rgba(255,236,170,0.8)'; ctx.fill();
  }
  ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
  ctx.globalCompositeOperation = 'source-over';
}

// ---------------------------------------------------------------------------
// KENARI — solar phoenix textures
// ---------------------------------------------------------------------------
const PHOENIX_INK = '#3a0b07';

function paintWingLayer(ctx, W, H, cfg, glowOnly = false) {
  const { root, outer, coverts, seed } = cfg;
  const rng = mulberry32(seed || 7);
  ctx.clearRect(0, 0, W, H);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  const drawSet = (list, lw, translucent) => {
    for (const f of list) {
      const [angDeg, len, width, bend, cols] = f;
      const ang = angDeg * Math.PI / 180;
      const x0 = root[0] + (rng() - 0.5) * 8, y0 = root[1] + (rng() - 0.5) * 8;
      const grad = (tip) => featherGrad(ctx, x0, y0, tip, cols.map((c, i) => [i / (cols.length - 1), c]));
      if (glowOnly) {
        ctx.save();
        ctx.shadowColor = 'rgba(255,146,28,0.95)'; ctx.shadowBlur = 22;
        drawFeather(ctx, x0, y0, ang, len, width, bend, (tip) => featherGrad(ctx, x0, y0, tip, [[0, 'rgba(255,236,170,0.8)'], [0.45, 'rgba(255,172,62,0.62)'], [1, 'rgba(255,90,18,0.1)']]));
        ctx.restore();
      } else {
        const fg = grad;
        // dark under-stroke for extra contrast in bright arenas
        drawFeather(ctx, x0, y0, ang, len, width, bend, (tip) => fg(tip), PHOENIX_INK, lw + 6, 18);
        drawFeather(ctx, x0, y0, ang, len, width, bend, (tip) => fg(tip), null, 0, 18);
        // shaft
        const res = drawFeather(ctx, x0, y0, ang, len, width, bend, () => 'rgba(0,0,0,0)', null, 0, 8);
        if (!translucent) {
          ctx.beginPath();
          for (let i = 0; i <= 10; i++) {
            const p = res.spineAt(i / 12 + 0.04);
            if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
          }
          ctx.strokeStyle = 'rgba(255,240,184,0.62)'; ctx.lineWidth = Math.max(3, width * 0.055); ctx.stroke();
          // hot leading edge
          const p1 = res.spineAt(0.08), p2 = res.spineAt(0.5);
          ctx.beginPath();
          ctx.moveTo(p1[0], p1[1] - 3); ctx.lineTo(lerp(p1[0], p2[0], 0.6), lerp(p1[1], p2[1], 0.6));
          ctx.strokeStyle = 'rgba(255,255,240,0.32)'; ctx.lineWidth = 5; ctx.stroke();
        }
      }
    }
  };
  // back layer (darker under-feathers peeking out)
  if (!glowOnly) {
    drawSet(outer.back || [], 11, false);
    drawSet(coverts.back || [], 10, false);
  }
  drawSet(outer.main || outer, 11, false);
  drawSet(coverts.main || coverts, 9, false);
}

function makeUpperWingCfg() {
  return {
    root: [702, 566],
    seed: 1107,
    outer: {
      back: [
        [-173, 545, 92, -0.10, ['#c23a12', '#95230c', '#6b1409']],
        [-150, 650, 104, -0.08, ['#d84a14', '#a52a0d', '#701508']],
        [-126, 640, 100, -0.06, ['#e65c16', '#b2340d', '#781808']],
        [-100, 500, 88, -0.04, ['#f0761c', '#b83c0e', '#7a1a08']],
      ],
      main: [
        [-177, 492, 86, -0.08, ['#ffe58a', '#ff9c24', '#c92e10']],
        [-164, 576, 94, -0.07, ['#fff0b0', '#ffb22e', '#dc4a12']],
        [-150, 614, 98, -0.07, ['#fff3b6', '#ffab2c', '#d84511']],
        [-136, 612, 98, -0.06, ['#ffe995', '#ff9c24', '#d13a10']],
        [-122, 572, 94, -0.05, ['#ffe17e', '#ff901f', '#c9320e']],
        [-108, 508, 88, -0.04, ['#ffdc74', '#ff841b', '#bd2b0d']],
        [-95, 430, 82, -0.05, ['#ffd667', '#f77619', '#ab240c']],
        [-82, 352, 76, -0.06, ['#ffcb58', '#ec6817', '#9a1e0b']],
      ],
    },
    coverts: {
      main: [
        [-171, 268, 92, -0.05, ['#fff8d6', '#ffcc52', '#f2781c']],
        [-155, 302, 96, -0.04, ['#fffbe4', '#ffd766', '#f48b22']],
        [-139, 296, 94, -0.03, ['#fff8d6', '#ffcf58', '#e8741a']],
        [-123, 262, 90, -0.03, ['#ffefb6', '#ffc048', '#dc6316']],
        [-107, 214, 84, -0.02, ['#ffe8a0', '#ffae36', '#c94a12']],
      ],
    },
  };
}

function makeLowerWingCfg() {
  return {
    root: [596, 66],
    seed: 2203,
    outer: {
      back: [
        [174, 420, 80, 0.05, ['#b93210', '#8e200b', '#641208']],
        [136, 420, 82, 0.04, ['#d64a14', '#a02a0c', '#6c1608']],
        [112, 380, 76, 0.03, ['#e35a17', '#a9320d', '#701808']],
      ],
      main: [
        [168, 432, 78, 0.08, ['#ffe38a', '#ff9b24', '#cf3610']],
        [154, 456, 84, 0.07, ['#fff0b4', '#ffb132', '#df4b12']],
        [141, 448, 86, 0.06, ['#fff3ba', '#ffa52c', '#d94211']],
        [128, 420, 82, 0.05, ['#ffe995', '#ff9522', '#d03910']],
        [115, 378, 78, 0.04, ['#ffdf7c', '#ff841c', '#bd2b0e']],
        [101, 318, 72, 0.03, ['#ffd667', '#f67619', '#a9230c']],
      ],
    },
    coverts: {
      main: [
        [171, 205, 82, 0.03, ['#fffbe0', '#ffd25e', '#f0801d']],
        [149, 225, 86, 0.04, ['#fff6ce', '#ffc54c', '#e66a19']],
        [127, 212, 82, 0.03, ['#ffefb4', '#ffb63e', '#d65814']],
        [108, 170, 74, 0.02, ['#ffe49a', '#ffa230', '#c14611']],
      ],
    },
  };
}

function cubicAt(a, t) {
  const u = 1 - t;
  return [
    u * u * u * a[0] + 3 * u * u * t * a[2] + 3 * u * t * t * a[4] + t * t * t * a[6],
    u * u * u * a[1] + 3 * u * u * t * a[3] + 3 * u * t * t * a[5] + t * t * t * a[7],
  ];
}

/**
 * Cohesive swept wings: feathers are rooted along a curved leading-edge arc and fan outward
 * with a fairly narrow angular range, so the silhouette reads as a wing rather than a starburst.
 * Each entry: [tOnArc, angleDeg, length, width, bend, gradientColors]
 */
function paintArcWing(ctx, W, H, which, glowOnly) {
  ctx.clearRect(0, 0, W, H);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const D = Math.PI / 180;
  const upper = which === 'upper';
  const arc = upper ? [706, 560, 628, 330, 470, 130, 252, 62] : [606, 64, 452, 70, 262, 142, 82, 258];
  const back = upper ? [
    [0.25, 164, 430, 98, 0.03, ['#b5310f', '#8c1d0a', '#611008']],
    [0.40, 168, 480, 104, 0.025, ['#c83c11', '#96230b', '#681208']],
    [0.55, 173, 485, 104, 0.02, ['#d24513', '#9c270c', '#6d1408']],
    [0.70, 179, 445, 100, 0.015, ['#dc5014', '#a22c0c', '#701608']],
    [0.85, 186, 345, 94, 0.01, ['#e45b16', '#aa330d', '#741908']],
    [0.95, 190, 255, 86, 0, ['#e86618', '#b03a0e', '#781b08']],
  ] : [
    [0.22, 150, 330, 82, 0.03, ['#a92c0d', '#7e1909', '#591007']],
    [0.42, 140, 360, 86, 0.025, ['#bb3610', '#871f0a', '#5f1207']],
    [0.62, 128, 330, 84, 0.02, ['#c84012', '#90250b', '#651408']],
    [0.82, 118, 235, 76, 0.015, ['#d44b14', '#9a2b0c', '#691608']],
  ];
  const main = upper ? [
    [0.18, 154, 305, 86, 0.06, ['#fff0b2', '#ffab2a', '#d64411']],
    [0.30, 157, 390, 96, 0.05, ['#fff3ba', '#ffa528', '#da4611']],
    [0.43, 161, 438, 100, 0.04, ['#fff4bc', '#ff9f24', '#d84211']],
    [0.56, 166, 455, 102, 0.03, ['#ffecac', '#ff9420', '#cf3710']],
    [0.69, 172, 432, 98, 0.02, ['#ffe79a', '#ff8a1e', '#c52f0e']],
    [0.81, 180, 350, 92, 0.01, ['#ffe08a', '#ff7d1a', '#b8290c']],
    [0.92, 189, 285, 84, 0, ['#ffd97a', '#f57018', '#a8240c']],
  ] : [
    [0.12, 154, 265, 80, 0.05, ['#fff0b2', '#ffa528', '#d23d10']],
    [0.27, 146, 315, 86, 0.04, ['#fff2b6', '#ff9c24', '#cc360f']],
    [0.42, 138, 335, 88, 0.03, ['#ffeda8', '#ff9320', '#c3330e']],
    [0.57, 130, 330, 86, 0.03, ['#ffe89c', '#ff891d', '#b92c0d']],
    [0.72, 122, 280, 82, 0.02, ['#ffe08a', '#fa7c19', '#ad260c']],
    [0.86, 114, 225, 76, 0.02, ['#ffd878', '#ed6c16', '#9d200b']],
  ];
  const coverts = upper ? [
    [0.10, 146, 215, 88, 0.06, ['#fffbe4', '#ffd360', '#ef7a1c']],
    [0.24, 148, 240, 94, 0.05, ['#fffbe4', '#ffd868', '#f2821f']],
    [0.38, 152, 255, 94, 0.04, ['#fff9dc', '#ffd25a', '#ea741b']],
    [0.52, 156, 250, 92, 0.035, ['#fff6d2', '#ffca4e', '#e36817']],
    [0.66, 162, 235, 88, 0.03, ['#fff2c4', '#ffc144', '#db5c14']],
    [0.80, 170, 220, 84, 0.02, ['#ffefb8', '#ffb83a', '#cf5012']],
    [0.92, 180, 185, 78, 0.01, ['#ffe9a6', '#ffac30', '#c24510']],
  ] : [
    [0.15, 141, 170, 78, 0.05, ['#fffbe2', '#ffd360', '#ee7820']],
    [0.32, 136, 192, 82, 0.04, ['#fff9d8', '#ffcd56', '#e86e1b']],
    [0.50, 128, 200, 82, 0.035, ['#fff5cc', '#ffc44a', '#de6016']],
    [0.68, 120, 185, 78, 0.03, ['#ffefba', '#ffb83c', '#d05212']],
    [0.85, 112, 160, 72, 0.02, ['#ffe8a2', '#ffaa32', '#c24510']],
  ];
  const drawList = (list, lw) => {
    for (const f of list) {
      const [t, deg, len, width, bend, cols] = f;
      const [x0, y0] = cubicAt(arc, t);
      const ang = deg * D;
      if (glowOnly) {
        ctx.save();
        ctx.shadowColor = 'rgba(255,144,26,0.95)'; ctx.shadowBlur = 22;
        drawFeather(ctx, x0, y0, ang, len, width, bend,
          (tip) => featherGrad(ctx, x0, y0, tip, [[0, 'rgba(255,246,208,0.82)'], [0.45, 'rgba(255,182,66,0.62)'], [1, 'rgba(255,96,20,0.1)']]), null, 0, 18);
        ctx.restore();
      } else {
        const fill = (tip) => featherGrad(ctx, x0, y0, tip, cols.map((c, i) => [i / (cols.length - 1), c]));
        drawFeather(ctx, x0, y0, ang, len, width, bend, fill, PHOENIX_INK, lw, 20);
        // inner golden rim just inside the dark contour
        drawFeather(ctx, x0, y0, ang, len * 0.965, width * 0.86, bend, fill, 'rgba(255,206,110,0.35)', 5, 16);
        // shaft + hot glint near the root
        const res = drawFeather(ctx, x0, y0, ang, len, width, bend, () => 'rgba(0,0,0,0)', null, 0, 10);
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) {
          const p = res.spineAt(0.06 + (i / 8) * 0.74);
          if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
        }
        ctx.strokeStyle = 'rgba(255,243,196,0.6)'; ctx.lineWidth = Math.max(3, width * 0.055); ctx.lineCap = 'round'; ctx.stroke();
        const p1 = res.spineAt(0.09), p2 = res.spineAt(0.36);
        ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]);
        ctx.strokeStyle = 'rgba(255,255,242,0.3)'; ctx.lineWidth = Math.max(4, width * 0.09); ctx.lineCap = 'round'; ctx.stroke();
      }
    }
  };
  if (!glowOnly) {
    drawList(back, 12);
    drawList(main, 11);
    drawList(coverts, 10);
  } else {
    drawList(main, 11);
    drawList(coverts, 10);
  }
}

function paintWing(ctx, W, H, which, glow) {
  paintArcWing(ctx, W, H, which, glow);
}

function paintPhoenixTail(ctx, W, H) {
  ctx.clearRect(0, 0, W, H);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const x0 = W / 2, y0 = 22;
  // outer flame wisps flanking the main feather
  const wisp = (dx, len, width, cols) => {
    const x = x0 + dx;
    const g = (tip) => featherGrad(ctx, x, y0, tip, cols.map((c, i) => [i / (cols.length - 1), c]));
    drawFeather(ctx, x, y0, Math.PI / 2 + (dx < 0 ? -0.035 : 0.035), len, width, dx < 0 ? 0.06 : -0.06, (tip) => g(tip), PHOENIX_INK, 11, 20);
    drawFeather(ctx, x, y0, Math.PI / 2 + (dx < 0 ? -0.035 : 0.035), len, width, dx < 0 ? 0.06 : -0.06, (tip) => g(tip), null, 0, 20);
  };
  wisp(-18, 610, 100, ['#ffb42e', '#ff7a1c', '#c9280d']);
  wisp(18, 610, 100, ['#ffb42e', '#ff7a1c', '#c9280d']);
  // main long feather
  const main = () => {
    const ang = Math.PI / 2;
    const len = 700, width = 156, bend = 0.035;
    const cols = ['#fff7d2', '#ffd35e', '#ff9122', '#e03a11', '#9c1f0b'];
    const fill = (tip) => featherGrad(ctx, x0, y0, tip, cols.map((c, i) => [i / (cols.length - 1), c]));
    drawFeather(ctx, x0, y0, ang, len, width, bend, (tip) => fill(tip), PHOENIX_INK, 15, 26);
    const res = drawFeather(ctx, x0, y0, ang, len, width, bend, (tip) => fill(tip), null, 0, 26);
    // bright hot core
    drawFeather(ctx, x0, y0 + 20, ang, len * 0.74, width * 0.26, bend * 0.7, (tip) => featherGrad(ctx, x0, y0, tip, [[0, 'rgba(255,255,236,0.95)'], [0.55, 'rgba(255,226,116,0.85)'], [1, 'rgba(255,150,32,0)']]), null, 0, 18);
    // barbs along lower edge
    for (let k = 0; k < 7; k++) {
      const t = 0.34 + k * 0.082;
      const p = res.spineAt(t);
      const yy = p[1];
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x0 + s * (width * 0.42 * (1 - t * 0.55)), yy);
        ctx.quadraticCurveTo(x0 + s * width * 0.56, yy + 20, x0 + s * width * 0.62, yy + 48);
        ctx.strokeStyle = 'rgba(104,20,9,0.5)'; ctx.lineWidth = 8; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,214,110,0.35)'; ctx.lineWidth = 4; ctx.stroke();
      }
    }
    // shaft
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const p = res.spineAt(0.03 + (i / 14) * 0.84);
      if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
    }
    ctx.strokeStyle = 'rgba(255,246,200,0.72)'; ctx.lineWidth = 7; ctx.stroke();
  };
  main();
}

function paintPhoenixBody(ctx, W, H) {
  ctx.clearRect(0, 0, W, H);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(256, 38);
    ctx.bezierCurveTo(340, 44, 406, 122, 412, 242);
    ctx.bezierCurveTo(418, 360, 370, 492, 302, 602);
    ctx.bezierCurveTo(286, 644, 268, 696, 256, 736);
    ctx.bezierCurveTo(244, 696, 226, 644, 210, 602);
    ctx.bezierCurveTo(142, 492, 94, 360, 100, 242);
    ctx.bezierCurveTo(106, 122, 172, 44, 256, 38);
    ctx.closePath();
  };
  body();
  {
    const g = ctx.createLinearGradient(0, 38, 0, 736);
    g.addColorStop(0, '#fff4b8'); g.addColorStop(0.18, '#ffd35c'); g.addColorStop(0.48, '#ff9a26');
    g.addColorStop(0.76, '#ee5614'); g.addColorStop(1, '#a5220c');
    ctx.fillStyle = g; ctx.fill();
  }
  // plumage scallops clipped to body
  ctx.save(); body(); ctx.clip();
  // side shading
  let sg = ctx.createLinearGradient(96, 0, 416, 0);
  sg.addColorStop(0, 'rgba(128,24,8,0.5)'); sg.addColorStop(0.28, 'rgba(128,24,8,0)');
  sg.addColorStop(0.72, 'rgba(128,24,8,0)'); sg.addColorStop(1, 'rgba(128,24,8,0.5)');
  ctx.fillStyle = sg; ctx.fillRect(80, 20, 352, 740);
  // rows of overlapping breast feathers (filled scallops + ink + highlight)
  const rng = mulberry32(552);
  for (let r = 0; r < 9; r++) {
    const y = 128 + r * 52;
    const n = 4 + (r < 6 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const x = 106 + (i + 0.5) * (300 / n) + (r % 2 ? 15 : -15);
      const w = 43 + (r < 3 ? 11 : 0);
      ctx.beginPath();
      ctx.moveTo(x - w, y);
      ctx.bezierCurveTo(x - w * 0.96, y + 36, x - w * 0.46, y + 56, x, y + 62);
      ctx.bezierCurveTo(x + w * 0.46, y + 56, x + w * 0.96, y + 36, x + w, y);
      ctx.closePath();
      ctx.fillStyle = (i + r) % 2 ? 'rgba(255,232,138,0.24)' : 'rgba(186,66,16,0.26)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(104,25,8,0.66)'; ctx.lineWidth = 8; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - w * 0.82, y + 6);
      ctx.bezierCurveTo(x - w * 0.72, y + 30, x - w * 0.38, y + 44, x, y + 50);
      ctx.strokeStyle = 'rgba(255,240,184,0.62)'; ctx.lineWidth = 4.5; ctx.lineCap = 'round'; ctx.stroke();
    }
  }
  // white-hot core (kept below blow-out so the plumage reads)
  const core = ctx.createRadialGradient(256, 304, 8, 256, 310, 152);
  core.addColorStop(0, 'rgba(255,255,246,0.95)'); core.addColorStop(0.24, 'rgba(255,246,194,0.82)');
  core.addColorStop(0.56, 'rgba(255,206,92,0.3)'); core.addColorStop(1, 'rgba(255,170,50,0)');
  ctx.fillStyle = core; ctx.beginPath(); ctx.ellipse(256, 312, 94, 196, 0, 0, TAU); ctx.fill();
  // ember flecks
  for (let i = 0; i < 18; i++) {
    const x = 132 + rng() * 248, y = 170 + rng() * 420;
    ctx.beginPath(); ctx.arc(x, y, 2.5 + rng() * 4, 0, TAU);
    ctx.fillStyle = `rgba(255,250,214,${0.35 + rng() * 0.4})`; ctx.fill();
  }
  ctx.restore();
  // body ink outline
  body(); ctx.strokeStyle = PHOENIX_INK; ctx.lineWidth = 17; ctx.stroke();
  // inner warm rim
  ctx.save(); body(); ctx.clip();
  body(); ctx.strokeStyle = 'rgba(255,214,112,0.75)'; ctx.lineWidth = 9; ctx.stroke();
  ctx.restore();
  // shoulder tufts
  for (const s of [-1, 1]) {
    drawFeather(ctx, 256 + s * 20, 168, s > 0 ? -0.62 : Math.PI + 0.62, 150, 58, s * 0.14, (tip) => featherGrad(ctx, 256, 168, tip, [[0, '#fff8d8'], [0.55, '#ffd25c'], [1, '#f07c1c']]), PHOENIX_INK, 10, 16);
  }
}

function paintPhoenixHead(ctx, W, H) {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.translate(64, 48); // 640x480 canvas with breathing room around the 512x384 illustration
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const ink = PHOENIX_INK;
  // crest plumes sweeping back
  const crest = [
    [-171, 212, 52, 0.12, ['#ffe9a0', '#ffb236', '#dd5413']],
    [-157, 248, 60, 0.10, ['#fff2b8', '#ffc645', '#e86416']],
    [-142, 246, 62, 0.08, ['#fff7cf', '#ffd257', '#ea6a17']],
    [-127, 208, 56, 0.06, ['#ffedaa', '#ffc03e', '#dd5513']],
    [-112, 152, 50, 0.05, ['#ffe696', '#ffb436', '#c94710']],
  ];
  for (const [deg, len, width, bend, cols] of crest) {
    const ang = deg * Math.PI / 180;
    const x0 = 264, y0 = 172;
    const fill = (tip) => featherGrad(ctx, x0, y0, tip, cols.map((c, i) => [i / (cols.length - 1), c]));
    drawFeather(ctx, x0, y0, ang, len, width, bend, (tip) => fill(tip), ink, 11, 18);
    drawFeather(ctx, x0, y0, ang, len, width, bend, (tip) => fill(tip), null, 0, 18);
  }
  // mouth cavity
  ctx.beginPath();
  ctx.moveTo(382, 224); ctx.lineTo(498, 248); ctx.lineTo(468, 282); ctx.lineTo(380, 256); ctx.closePath();
  ctx.fillStyle = '#5a0c0a'; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 9; ctx.stroke();
  // fiery tongue glow inside the screech
  const tg = ctx.createRadialGradient(438, 256, 2, 438, 256, 42);
  tg.addColorStop(0, 'rgba(255,196,84,0.95)'); tg.addColorStop(0.6, 'rgba(240,86,26,0.6)'); tg.addColorStop(1, 'rgba(120,20,10,0)');
  ctx.fillStyle = tg; ctx.beginPath(); ctx.ellipse(436, 254, 38, 15, 0.32, 0, TAU); ctx.fill();
  // lower beak
  ctx.beginPath();
  ctx.moveTo(380, 250);
  ctx.bezierCurveTo(418, 256, 452, 262, 480, 276);
  ctx.bezierCurveTo(464, 300, 430, 308, 398, 292);
  ctx.bezierCurveTo(388, 282, 380, 266, 380, 250); ctx.closePath();
  {
    const g = ctx.createLinearGradient(386, 250, 474, 300);
    g.addColorStop(0, '#ffdf6a'); g.addColorStop(1, '#c65413');
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 10; ctx.stroke();
  }
  // head base
  const head = () => {
    ctx.beginPath();
    ctx.moveTo(306, 124);
    ctx.bezierCurveTo(372, 118, 418, 160, 424, 218);
    ctx.bezierCurveTo(428, 262, 408, 302, 364, 320);
    ctx.bezierCurveTo(326, 334, 278, 322, 250, 292);
    ctx.bezierCurveTo(222, 260, 220, 206, 244, 168);
    ctx.bezierCurveTo(260, 142, 280, 128, 306, 124); ctx.closePath();
  };
  head();
  {
    const g = ctx.createLinearGradient(240, 120, 360, 330);
    g.addColorStop(0, '#fff8d2'); g.addColorStop(0.45, '#ffd768'); g.addColorStop(1, '#f28c22');
    ctx.fillStyle = g; ctx.fill();
  }
  ctx.save(); head(); ctx.clip();
  // cheek white flare
  ctx.beginPath();
  ctx.moveTo(300, 200); ctx.bezierCurveTo(350, 184, 392, 206, 398, 244);
  ctx.bezierCurveTo(366, 252, 326, 250, 294, 226); ctx.closePath();
  ctx.fillStyle = 'rgba(255,251,232,0.9)'; ctx.fill();
  // crown stroke
  ctx.beginPath(); ctx.moveTo(268, 156); ctx.bezierCurveTo(312, 130, 366, 136, 402, 172);
  ctx.strokeStyle = 'rgba(230,102,22,0.55)'; ctx.lineWidth = 12; ctx.stroke();
  // cheek feather lines
  for (const [x, y] of [[272, 272], [300, 288], [330, 296]]) {
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 22, y + 12, x + 44, y + 8);
    ctx.strokeStyle = 'rgba(176,64,14,0.5)'; ctx.lineWidth = 6; ctx.stroke();
  }
  ctx.restore();
  head(); ctx.strokeStyle = ink; ctx.lineWidth = 13; ctx.stroke();
  // upper beak (hooked, screaming)
  ctx.beginPath();
  ctx.moveTo(378, 200);
  ctx.bezierCurveTo(428, 192, 492, 206, 526, 236);
  ctx.bezierCurveTo(522, 258, 502, 278, 468, 288);
  ctx.bezierCurveTo(462, 268, 448, 254, 428, 247);
  ctx.bezierCurveTo(406, 241, 388, 238, 372, 232); ctx.closePath();
  {
    const g = ctx.createLinearGradient(374, 196, 512, 280);
    g.addColorStop(0, '#fff6bc'); g.addColorStop(0.42, '#ffd257'); g.addColorStop(1, '#ec7418');
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 11; ctx.stroke();
  }
  // beak highlight + nostril + cere ridge
  ctx.beginPath(); ctx.moveTo(396, 212); ctx.bezierCurveTo(434, 206, 472, 218, 502, 238);
  ctx.strokeStyle = 'rgba(255,255,236,0.85)'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(422, 223, 8, 4.5, 0.22, 0, TAU); ctx.fillStyle = '#7a260c'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(470, 276); ctx.quadraticCurveTo(494, 264, 512, 242);
  ctx.strokeStyle = 'rgba(140,52,12,0.65)'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.stroke();
  // eye
  ctx.beginPath();
  ctx.moveTo(308, 198); ctx.bezierCurveTo(320, 176, 356, 172, 378, 192);
  ctx.bezierCurveTo(364, 212, 330, 216, 308, 198); ctx.closePath();
  ctx.fillStyle = '#fff9d8'; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 8; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.moveTo(312, 196); ctx.bezierCurveTo(324, 177, 356, 174, 376, 192); ctx.bezierCurveTo(362, 210, 332, 213, 312, 196); ctx.closePath(); ctx.clip();
  ctx.beginPath(); ctx.arc(348, 193, 12.5, 0, TAU); ctx.fillStyle = '#ff9d16'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(349, 193, 5, 10, 0, 0, TAU); ctx.fillStyle = '#180705'; ctx.fill();
  ctx.beginPath(); ctx.arc(344, 188, 3.8, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.restore();
  // fierce angled brow / eye slash
  ctx.beginPath(); ctx.moveTo(292, 164); ctx.quadraticCurveTo(338, 162, 390, 190);
  ctx.strokeStyle = '#611208'; ctx.lineWidth = 16; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(298, 170); ctx.quadraticCurveTo(338, 170, 378, 192);
  ctx.strokeStyle = '#e8701e'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke();
  // crown tuft on top (extra flame lock)
  drawFeather(ctx, 322, 138, -1.15, 112, 44, 0.12, (tip) => featherGrad(ctx, 322, 138, tip, [[0, '#fff8d2'], [0.55, '#ffd056'], [1, '#e45e14']]), ink, 9, 14);
  ctx.restore();
}

function paintPhoenixHalo(ctx, W, H) {
  ctx.clearRect(0, 0, W, H);
  const cx = W / 2, cy = H / 2, rng = mulberry32(31415);
  ctx.globalCompositeOperation = 'lighter';
  // soft inner bloom
  let g = ctx.createRadialGradient(cx, cy, 6, cx, cy, 372);
  g.addColorStop(0, 'rgba(255,248,206,0.82)'); g.addColorStop(0.22, 'rgba(255,208,92,0.5)');
  g.addColorStop(0.5, 'rgba(255,140,34,0.2)'); g.addColorStop(0.8, 'rgba(255,96,16,0.05)'); g.addColorStop(1, 'rgba(255,80,10,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // soft sun rays (fewer & shorter, so the wings stay the hero silhouette)
  const rays = 20;
  for (let k = 0; k < rays; k++) {
    const a = (k / rays) * TAU + (k % 2 ? 0.09 : -0.04);
    const long = k % 2 === 0 ? 312 : 272;
    const r0 = 208, wa = k % 2 === 0 ? 0.05 : 0.034;
    const tip = [cx + Math.cos(a + 0.04) * long, cy + Math.sin(a + 0.04) * long];
    const b1 = [cx + Math.cos(a - wa) * r0, cy + Math.sin(a - wa) * r0];
    const b2 = [cx + Math.cos(a + wa) * r0, cy + Math.sin(a + wa) * r0];
    ctx.beginPath(); ctx.moveTo(b1[0], b1[1]); ctx.lineTo(tip[0], tip[1]); ctx.lineTo(b2[0], b2[1]); ctx.closePath();
    const rg = ctx.createLinearGradient(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, tip[0], tip[1]);
    rg.addColorStop(0, 'rgba(255,226,140,0.5)'); rg.addColorStop(0.55, 'rgba(255,164,48,0.2)'); rg.addColorStop(1, 'rgba(255,110,20,0)');
    ctx.fillStyle = rg; ctx.fill();
  }
  // luminous ring band
  ctx.save();
  ctx.shadowColor = 'rgba(255,190,70,0.9)'; ctx.shadowBlur = 22;
  ctx.beginPath(); ctx.arc(cx, cy, 224, 0, TAU);
  ctx.strokeStyle = 'rgba(255,228,140,0.62)'; ctx.lineWidth = 16; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 252, 0, TAU);
  ctx.strokeStyle = 'rgba(255,160,48,0.34)'; ctx.lineWidth = 8; ctx.setLineDash([40, 26]); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  // dotted corona
  for (let k = 0; k < 28; k++) {
    const a = rng() * TAU, r = 268 + rng() * 34;
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.2 + rng() * 3.4, 0, TAU);
    ctx.fillStyle = `rgba(255,228,150,${0.25 + rng() * 0.4})`; ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}

// ---------------------------------------------------------------------------
// BARUNA — tsunami + lightning textures
// ---------------------------------------------------------------------------
function paintWaveTexture(ctx, W, H, pal, seed) {
  const rng = mulberry32(seed);
  ctx.clearRect(0, 0, W, H);
  // vertical water gradient (canvas top = crest bright, bottom = deep)
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, pal.bright); g.addColorStop(0.22, pal.mid); g.addColorStop(0.62, pal.midDeep || pal.mid);
  g.addColorStop(1, pal.deep);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  // luminous crest glow
  let rg = ctx.createRadialGradient(W * 0.5, H * 0.06, 20, W * 0.5, H * 0.12, W * 0.7);
  rg.addColorStop(0, pal.foam); rg.addColorStop(0.35, pal.glow); rg.addColorStop(1, 'rgba(20,90,170,0)');
  ctx.globalAlpha = 0.62; ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
  // dark abyss body bands
  for (let i = 0; i < 8; i++) {
    const x = (rng() - 0.2) * W * 0.7;
    ctx.beginPath();
    ctx.moveTo(x, H * 0.5);
    ctx.bezierCurveTo(x + 80, H * 0.62, x - 60, H * 0.8, x + 30, H + 20);
    ctx.lineTo(x + 170, H + 20);
    ctx.bezierCurveTo(x + 90, H * 0.8, x + 200, H * 0.62, x + 120, H * 0.5);
    ctx.closePath();
    ctx.fillStyle = pal.abyss; ctx.globalAlpha = 0.2 + rng() * 0.14; ctx.fill();
  }
  ctx.globalAlpha = 1;
  // flowing water streaks
  for (let i = 0; i < 64; i++) {
    const x = rng() * W, y = 40 + rng() * (H - 80);
    const len = 70 + rng() * 240;
    const sway = (rng() - 0.5) * 150;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + sway * 0.3, y + len * 0.35, x - sway * 0.4, y + len * 0.7, x + sway * 0.5, y + len);
    const light = rng() > 0.36;
    ctx.strokeStyle = light ? `rgba(225,252,255,${0.05 + rng() * 0.17})` : `rgba(4,30,90,${0.12 + rng() * 0.2})`;
    ctx.lineWidth = 1.5 + rng() * 10; ctx.lineCap = 'round'; ctx.stroke();
  }
  // swirling hook ribbons near the crest
  for (let i = 0; i < 12; i++) {
    const x = 80 + rng() * (W - 160), y = 70 + rng() * (H * 0.42);
    const r = 26 + rng() * 70;
    ctx.beginPath();
    ctx.arc(x, y, r, 0.15 * Math.PI, 0.95 * Math.PI);
    ctx.strokeStyle = `rgba(240,254,255,${0.12 + rng() * 0.22})`; ctx.lineWidth = 4 + rng() * 8; ctx.lineCap = 'round'; ctx.stroke();
  }
  // foamy top band
  for (let i = 0; i < 110; i++) {
    const x = rng() * W;
    const edge = Math.pow(Math.sin(Math.PI * clamp(x / W, 0.02, 0.98)), 0.5);
    const y = H * 0.03 + rng() * rng() * H * 0.32 * edge + (1 - edge) * H * 0.16;
    const r = 6 + rng() * 30;
    const fg = ctx.createRadialGradient(x - r * 0.25, y - r * 0.25, 1, x, y, r);
    fg.addColorStop(0, 'rgba(255,255,255,0.92)'); fg.addColorStop(0.55, 'rgba(225,251,255,0.55)'); fg.addColorStop(1, 'rgba(200,246,255,0)');
    ctx.fillStyle = fg; ctx.beginPath(); ctx.ellipse(x, y, r * (1 + rng() * 0.7), r * 0.72, rng() * 0.6, 0, TAU); ctx.fill();
  }
  // bubbles
  for (let i = 0; i < 46; i++) {
    const x = rng() * W, y = 30 + rng() * H * 0.72, r = 2 + rng() * 7;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = `rgba(235,253,255,${0.22 + rng() * 0.45})`; ctx.fill();
  }
  // deep foam spray down the face
  for (let i = 0; i < 24; i++) {
    const x = 60 + rng() * (W - 120), y = H * 0.24 + rng() * H * 0.42;
    const len = 40 + rng() * 120;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + (rng() - 0.5) * 30, y + len * 0.5, x + (rng() - 0.5) * 44, y + len);
    ctx.strokeStyle = `rgba(232,252,255,${0.1 + rng() * 0.17})`; ctx.lineWidth = 3 + rng() * 9; ctx.lineCap = 'round'; ctx.stroke();
  }
  ctx.restore();
  // fade side edges into alpha zero
  ctx.globalCompositeOperation = 'destination-in';
  const mg = ctx.createLinearGradient(0, 0, W, 0);
  mg.addColorStop(0, 'rgba(0,0,0,0)'); mg.addColorStop(0.11, 'rgba(0,0,0,1)');
  mg.addColorStop(0.89, 'rgba(0,0,0,1)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mg; ctx.fillRect(0, 0, W, H);
  // slightly transmissive bottom edge
  const bg = ctx.createLinearGradient(0, H * 0.7, 0, H);
  bg.addColorStop(0, 'rgba(255,255,255,1)'); bg.addColorStop(1, 'rgba(255,255,255,0.72)');
  ctx.fillStyle = bg; ctx.fillRect(0, H * 0.7, W, H * 0.3);
  ctx.globalCompositeOperation = 'source-over';
}

function paintWaveGlow(ctx, W, H, seed) {
  const rng = mulberry32(seed);
  ctx.clearRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  // crest highlight line following envelope
  const crestY = (x) => 26 + (1 - Math.pow(Math.sin(Math.PI * clamp(x / W, 0.03, 0.97)), 0.6)) * 130;
  for (let pass = 0; pass < 3; pass++) {
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const x = W * (0.08 + 0.84 * (i / 40));
      const y = crestY(x) + 10 + pass * 16 + Math.sin(i * 0.9 + pass) * 8;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = pass === 0 ? 'rgba(255,255,255,0.68)' : 'rgba(205,250,255,0.3)';
    ctx.lineWidth = [16, 10, 6][pass]; ctx.shadowColor = 'rgba(150,240,255,0.9)'; ctx.shadowBlur = 16; ctx.stroke();
  }
  // foam clumps near crest
  for (let i = 0; i < 80; i++) {
    const x = W * (0.08 + 0.84 * rng());
    const top = crestY(x);
    const y = top - 12 + rng() * (95 + 45 * rng());
    const r = 5 + rng() * 22;
    const fg = ctx.createRadialGradient(x, y, 1, x, y, r);
    fg.addColorStop(0, 'rgba(255,255,255,0.95)'); fg.addColorStop(0.55, 'rgba(215,250,255,0.5)'); fg.addColorStop(1, 'rgba(190,245,255,0)');
    ctx.fillStyle = fg; ctx.beginPath(); ctx.ellipse(x, y, r * (1 + rng() * 0.8), r * 0.7, rng() * 0.8, 0, TAU); ctx.fill();
  }
  // diagonal caustic streaks
  for (let i = 0; i < 38; i++) {
    const x = W * (0.07 + 0.86 * rng()), y = 120 + rng() * (H * 0.62);
    const len = 60 + rng() * 170, sway = (rng() - 0.5) * 90;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + sway, y + len * 0.5, x + sway * 0.45, y + len);
    ctx.strokeStyle = `rgba(210,250,255,${0.08 + rng() * 0.22})`; ctx.lineWidth = 3 + rng() * 9; ctx.stroke();
  }
  // bright bubbles
  for (let i = 0; i < 42; i++) {
    const x = W * (0.07 + 0.86 * rng()), y = 40 + rng() * H * 0.7, r = 2 + rng() * 5;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = `rgba(240,255,255,${0.4 + rng() * 0.5})`; ctx.fill();
  }
  // side mask
  ctx.globalCompositeOperation = 'destination-in';
  const mg = ctx.createLinearGradient(0, 0, W, 0);
  mg.addColorStop(0, 'rgba(0,0,0,0)'); mg.addColorStop(0.1, 'rgba(0,0,0,1)'); mg.addColorStop(0.9, 'rgba(0,0,0,1)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mg; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
}

// Brighter, broader water face for the v2 wave geometry (top of canvas = curling crest).
function paintWaveFace(ctx, W, H, pal, seed) {
  const rng = mulberry32(seed);
  ctx.clearRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, pal.bright); g.addColorStop(0.16, pal.glow); g.addColorStop(0.42, pal.mid);
  g.addColorStop(0.74, pal.midDeep); g.addColorStop(1, pal.deep);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  // translucent shallow-water light columns
  for (let i = 0; i < 8; i++) {
    const x = W * (0.06 + rng() * 0.88), w = 50 + rng() * 120;
    const lg = ctx.createLinearGradient(0, 0, 0, H);
    lg.addColorStop(0, 'rgba(255,255,255,0.4)'); lg.addColorStop(0.42, 'rgba(205,248,255,0.2)'); lg.addColorStop(1, 'rgba(120,205,255,0)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.moveTo(x - w * 0.4, 0); ctx.lineTo(x + w * 0.4, 0);
    ctx.quadraticCurveTo(x + w * 0.8, H * 0.5, x + w * 1.25, H); ctx.lineTo(x - w * 0.95, H);
    ctx.quadraticCurveTo(x - w * 0.2, H * 0.5, x - w * 0.4, 0); ctx.fill();
  }
  // deep-water bands at the base
  for (let i = 0; i < 11; i++) {
    const x = (rng() - 0.15) * W, w = 70 + rng() * 160;
    const lg = ctx.createLinearGradient(0, H * 0.42, 0, H);
    lg.addColorStop(0, 'rgba(4,28,96,0)'); lg.addColorStop(0.45, `rgba(4,26,92,${0.18 + rng() * 0.22})`); lg.addColorStop(1, 'rgba(3,18,72,0.6)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.moveTo(x, H * 0.36); ctx.bezierCurveTo(x + w * 0.45, H * 0.55, x - w * 0.3, H * 0.8, x + w * 0.35, H + 10);
    ctx.lineTo(x + w * 1.6, H + 10); ctx.bezierCurveTo(x + w * 0.95, H * 0.8, x + w * 1.85, H * 0.55, x + w * 1.2, H * 0.36); ctx.closePath(); ctx.fill();
  }
  // flowing current streaks
  for (let i = 0; i < 92; i++) {
    const x = rng() * W, y = rng() * H, len = 80 + rng() * 260, sway = (rng() - 0.5) * 170;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + sway * 0.4, y + len * 0.35, x - sway * 0.45, y + len * 0.7, x + sway * 0.35, y + len);
    const light = rng() > 0.3;
    ctx.strokeStyle = light ? `rgba(228,253,255,${0.07 + rng() * 0.24})` : `rgba(4,32,104,${0.13 + rng() * 0.22})`;
    ctx.lineWidth = 2 + rng() * 12; ctx.lineCap = 'round'; ctx.stroke();
  }
  // caustic arcs / swells
  for (let i = 0; i < 18; i++) {
    const x = W * (0.06 + rng() * 0.88), y = 40 + rng() * H * 0.56, r = 40 + rng() * 118;
    ctx.beginPath(); ctx.ellipse(x, y, r * 1.4, r * 0.45, rng() * 0.5 + 0.1, Math.PI * 0.08, Math.PI * 0.92);
    ctx.strokeStyle = `rgba(235,254,255,${0.12 + rng() * 0.26})`; ctx.lineWidth = 5 + rng() * 12; ctx.lineCap = 'round'; ctx.stroke();
  }
  // foam fingers cascading down from the crest
  for (let i = 0; i < 40; i++) {
    const x = W * (0.05 + rng() * 0.9), y0 = 10 + rng() * rng() * H * 0.28, len = 50 + rng() * 200, w = 5 + rng() * 16, s = (rng() - 0.5) * 54;
    const fg = ctx.createLinearGradient(0, y0, 0, y0 + len);
    fg.addColorStop(0, 'rgba(255,255,255,0.9)'); fg.addColorStop(0.45, 'rgba(228,252,255,0.58)'); fg.addColorStop(1, 'rgba(190,245,255,0)');
    ctx.strokeStyle = fg; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y0); ctx.quadraticCurveTo(x + s * 0.5, y0 + len * 0.5, x + s, y0 + len); ctx.stroke();
  }
  // dense foamy crest blobs
  for (let i = 0; i < 160; i++) {
    const x = rng() * W, topBand = Math.pow(rng(), 1.8), y = 8 + topBand * H * 0.36;
    const r = 6 + rng() * 28 * (1 - topBand * 0.55);
    const fg = ctx.createRadialGradient(x - r * 0.25, y - r * 0.25, 1, x, y, r);
    fg.addColorStop(0, 'rgba(255,255,255,0.98)'); fg.addColorStop(0.5, 'rgba(226,251,255,0.66)'); fg.addColorStop(1, 'rgba(198,245,255,0)');
    ctx.fillStyle = fg; ctx.beginPath(); ctx.ellipse(x, y, r * (1.1 + rng() * 0.8), r * 0.72, rng() * 0.8, 0, TAU); ctx.fill();
  }
  // crisp bubbles + glints
  for (let i = 0; i < 58; i++) {
    const x = rng() * W, y = 20 + rng() * H * 0.8, r = 2 + rng() * 7;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = `rgba(240,254,255,${0.24 + rng() * 0.5})`; ctx.fill();
  }
  for (let i = 0; i < 28; i++) {
    const x = rng() * W, y = H * (0.15 + rng() * 0.55), r = 3 + rng() * 12;
    ctx.fillStyle = 'rgba(255,255,255,0.72)'; ctx.beginPath(); ctx.ellipse(x, y, r * 1.8, r * 0.35, rng() * 0.5 - 0.25, 0, TAU); ctx.fill();
  }
  ctx.restore();
  // soft alpha fade on the side edges only
  ctx.globalCompositeOperation = 'destination-in';
  const mg = ctx.createLinearGradient(0, 0, W, 0);
  mg.addColorStop(0, 'rgba(0,0,0,0)'); mg.addColorStop(0.055, 'rgba(0,0,0,1)'); mg.addColorStop(0.945, 'rgba(0,0,0,1)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mg; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
}

function paintWaveSparkle(ctx, W, H, seed) {
  const rng = mulberry32(seed);
  ctx.clearRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  // crest glow bands
  for (let pass = 0; pass < 3; pass++) {
    ctx.beginPath();
    for (let i = 0; i <= 44; i++) {
      const x = W * (0.045 + 0.91 * (i / 44));
      const base = H * 0.055 + Math.sin((i / 44) * Math.PI * 3.2 + seed) * H * 0.022 + Math.sin((i / 44) * Math.PI * 7.1 + seed * 0.5) * H * 0.012;
      const y = base + pass * H * 0.035;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = pass === 0 ? 'rgba(255,255,255,0.78)' : pass === 1 ? 'rgba(214,251,255,0.42)' : 'rgba(170,240,255,0.24)';
    ctx.lineWidth = [28, 16, 8][pass]; ctx.shadowColor = 'rgba(160,240,255,0.9)'; ctx.shadowBlur = 20; ctx.stroke();
  }
  ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
  // foam cascades
  for (let i = 0; i < 60; i++) {
    const x = W * (0.05 + rng() * 0.9), y = H * (0.01 + rng() * rng() * 0.3), len = 36 + rng() * 165, sw = (rng() - 0.5) * 44;
    const fg = ctx.createLinearGradient(0, y, 0, y + len);
    fg.addColorStop(0, 'rgba(255,255,255,0.9)'); fg.addColorStop(0.5, 'rgba(205,250,255,0.5)'); fg.addColorStop(1, 'rgba(170,238,255,0)');
    ctx.strokeStyle = fg; ctx.lineWidth = 3 + rng() * 12;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + sw * 0.5, y + len * 0.5, x + sw, y + len); ctx.stroke();
  }
  // face caustic streaks
  for (let i = 0; i < 46; i++) {
    const x = W * (0.06 + 0.88 * rng()), y = H * (0.16 + 0.66 * rng()), len = 50 + rng() * 150, sw = (rng() - 0.5) * 90;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + sw, y + len * 0.5, x + sw * 0.45, y + len);
    ctx.strokeStyle = `rgba(205,250,255,${0.09 + rng() * 0.24})`; ctx.lineWidth = 2.5 + rng() * 8; ctx.stroke();
  }
  // bright bubbles
  for (let i = 0; i < 52; i++) {
    const x = W * (0.06 + 0.88 * rng()), y = H * (0.06 + 0.5 * rng()), r = 2 + rng() * 5.5;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = `rgba(244,255,255,${0.45 + rng() * 0.5})`; ctx.fill();
  }
  // side mask
  ctx.globalCompositeOperation = 'destination-in';
  const mg = ctx.createLinearGradient(0, 0, W, 0);
  mg.addColorStop(0, 'rgba(0,0,0,0)'); mg.addColorStop(0.055, 'rgba(0,0,0,1)'); mg.addColorStop(0.945, 'rgba(0,0,0,1)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mg; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
}

function paintFoamCrest(ctx, W, H) {
  ctx.clearRect(0, 0, W, H);
  const rng = mulberry32(7741);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(236,253,255,1)'); g.addColorStop(1, 'rgba(158,236,251,1)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    const x = rng() * W, y = H * (0.25 + rng() * 0.75), r = 4 + rng() * 13;
    for (const off of [-W, 0, W]) {
      ctx.beginPath(); ctx.ellipse(x + off, y, r * 1.7, r, 0, 0, TAU);
      ctx.fillStyle = rng() > 0.45 ? 'rgba(112,216,246,0.42)' : 'rgba(255,255,255,0.85)'; ctx.fill();
    }
  }
  for (let i = 0; i < 36; i++) {
    const x = rng() * W, y = rng() * H * 0.55, r = 3 + rng() * 10;
    for (const off of [-W, 0, W]) {
      ctx.beginPath(); ctx.arc(x + off, y, r, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.96)'; ctx.fill();
    }
  }
}

function paintFoamCluster(ctx, W, H, seed) {
  ctx.clearRect(0, 0, W, H);
  const rng = mulberry32(seed || 8123);
  const cx = W / 2, cy = H / 2;
  // soft cloud halo
  let halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, W * 0.46);
  halo.addColorStop(0, 'rgba(205,246,255,0.4)'); halo.addColorStop(0.55, 'rgba(180,238,255,0.16)'); halo.addColorStop(1, 'rgba(160,230,255,0)');
  ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
  // cluster of overlapping crisp bubbles/foam blobs
  const blobs = [];
  for (let i = 0; i < 26; i++) {
    const a = rng() * TAU, d = Math.pow(rng(), 0.65) * W * 0.33;
    blobs.push({ x: cx + Math.cos(a) * d * 1.08, y: cy + Math.sin(a) * d * 0.78, r: W * (0.045 + rng() * 0.085) });
  }
  blobs.sort((a, b) => b.r - a.r);
  for (const b of blobs) {
    const g = ctx.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.08, b.x, b.y, b.r);
    g.addColorStop(0, 'rgba(255,255,255,0.98)'); g.addColorStop(0.55, 'rgba(232,252,255,0.82)'); g.addColorStop(0.86, 'rgba(178,238,252,0.42)'); g.addColorStop(1, 'rgba(160,230,252,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
  }
  for (let i = 0; i < 12; i++) {
    const a = rng() * TAU, d = rng() * W * 0.36;
    const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.72, r = 3 + rng() * 9;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fill();
  }
}

function paintFoamStrip(ctx, W, H) {
  ctx.clearRect(0, 0, W, H);
  const rng = mulberry32(6611);
  // base soft white-aqua band
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(224,251,255,0.98)'); g.addColorStop(1, 'rgba(150,232,250,0.9)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) {
    const x = rng() * W, y = H * (0.5 + rng() * 0.5), r = 5 + rng() * 16;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = rng() > 0.5 ? 'rgba(126,224,248,0.5)' : 'rgba(255,255,255,0.85)'; ctx.fill();
  }
  for (let i = 0; i < 26; i++) {
    const x = rng() * W, y = rng() * H * 0.5, r = 4 + rng() * 11;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fill();
  }
}

function paintFoamBlob(ctx, W, H, seed) {
  ctx.clearRect(0, 0, W, H);
  const rng = mulberry32(seed || 8123);
  const cx = W / 2, cy = H / 2;
  // soft white cloud of bubbles (transparent bg)
  for (let i = 0; i < 26; i++) {
    const a = rng() * TAU, d = Math.pow(rng(), 0.7) * W * 0.34;
    const x = cx + Math.cos(a) * d * 1.12, y = cy + Math.sin(a) * d * 0.8;
    const r = W * (0.035 + rng() * 0.075);
    const g = ctx.createRadialGradient(x - r * 0.25, y - r * 0.25, 1, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.92)'); g.addColorStop(0.58, 'rgba(222,250,255,0.5)'); g.addColorStop(1, 'rgba(190,244,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  // crisp bubbles
  for (let i = 0; i < 10; i++) {
    const a = rng() * TAU, d = rng() * W * 0.3;
    const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.72, r = 3 + rng() * 7;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2.2; ctx.stroke();
  }
}

function paintWaveWake(ctx, W, H) {
  const rng = mulberry32(5150);
  ctx.clearRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';
  // broad soft water sheet
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(90,200,255,0.05)'); g.addColorStop(0.55, 'rgba(80,190,255,0.24)'); g.addColorStop(1, 'rgba(140,235,255,0.42)');
  const rg = ctx.createRadialGradient(W / 2, H * 0.96, 20, W / 2, H * 0.9, W * 0.62);
  rg.addColorStop(0, 'rgba(120,220,255,0.42)'); rg.addColorStop(0.55, 'rgba(70,175,255,0.16)'); rg.addColorStop(1, 'rgba(40,130,240,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  // long foam wake streaks flowing along V
  for (let i = 0; i < 54; i++) {
    const x = W * (0.08 + rng() * 0.84), y = H * (0.08 + rng() * 0.7), len = 50 + rng() * 220;
    const sway = (rng() - 0.5) * 48;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + sway, y + len * 0.33, x - sway, y + len * 0.66, x + sway * 0.4, y + len);
    ctx.strokeStyle = rng() > 0.3 ? `rgba(220,250,255,${0.1 + rng() * 0.32})` : `rgba(120,220,255,${0.15 + rng() * 0.25})`;
    ctx.lineWidth = 2 + rng() * 10; ctx.lineCap = 'round'; ctx.stroke();
  }
  // foam clusters
  for (let i = 0; i < 46; i++) {
    const x = W * (0.12 + rng() * 0.76), y = H * (0.28 + rng() * 0.68), r = 6 + rng() * 20;
    const fg = ctx.createRadialGradient(x, y, 1, x, y, r);
    fg.addColorStop(0, 'rgba(255,255,255,0.8)'); fg.addColorStop(0.5, 'rgba(200,246,255,0.36)'); fg.addColorStop(1, 'rgba(170,236,255,0)');
    ctx.fillStyle = fg; ctx.beginPath(); ctx.ellipse(x, y, r * 1.5, r * 0.7, rng() * 0.5, 0, TAU); ctx.fill();
  }
  // fade top/side edges
  ctx.globalCompositeOperation = 'destination-in';
  const mg = ctx.createLinearGradient(0, 0, 0, H);
  mg.addColorStop(0, 'rgba(0,0,0,0)'); mg.addColorStop(0.32, 'rgba(0,0,0,1)'); mg.addColorStop(1, 'rgba(0,0,0,0.9)');
  ctx.fillStyle = mg; ctx.fillRect(0, 0, W, H);
  const sg = ctx.createLinearGradient(0, 0, W, 0);
  sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(0.2, 'rgba(0,0,0,1)'); sg.addColorStop(0.8, 'rgba(0,0,0,1)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
  // organic oval mask so the wake sheet has no rectangular edges
  const oval = ctx.createRadialGradient(W * 0.5, H * 0.66, 30, W * 0.5, H * 0.66, W * 0.48);
  oval.addColorStop(0, 'rgba(0,0,0,1)'); oval.addColorStop(0.55, 'rgba(0,0,0,0.92)'); oval.addColorStop(0.82, 'rgba(0,0,0,0.42)'); oval.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = oval; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
}

function paintLightningGround(ctx, W, H) {
  ctx.clearRect(0, 0, W, H);
  const cx = W / 2, cy = H / 2, rng = mulberry32(1209);
  ctx.globalCompositeOperation = 'lighter';
  // radial flash
  let g = ctx.createRadialGradient(cx, cy, 2, cx, cy, W * 0.48);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(210,250,255,0.92)');
  g.addColorStop(0.32, 'rgba(96,220,255,0.5)'); g.addColorStop(0.6, 'rgba(30,130,255,0.16)'); g.addColorStop(1, 'rgba(10,60,200,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // shock rings
  ctx.save();
  ctx.shadowColor = 'rgba(120,230,255,0.95)'; ctx.shadowBlur = 18;
  ctx.beginPath(); ctx.arc(cx, cy, 132, 0.15, 0.95); ctx.strokeStyle = 'rgba(220,252,255,0.9)'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 132, Math.PI + 0.15, Math.PI + 0.95); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 48, 0.2, 1.0); ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 7; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 48, Math.PI + 0.2, Math.PI + 1.0); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 188, 0.15, 0.62); ctx.strokeStyle = 'rgba(110,220,255,0.55)'; ctx.lineWidth = 5; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 188, Math.PI + 0.15, Math.PI + 0.62); ctx.stroke();
  ctx.restore();
  // radial jagged sparks
  for (let k = 0; k < 34; k++) {
    const a = (k / 34) * TAU + (rng() - 0.5) * 0.12;
    const r0 = 30 + rng() * 20, len = 70 + rng() * 150;
    ctx.beginPath();
    let px = cx + Math.cos(a) * r0, py = cy + Math.sin(a) * r0;
    ctx.moveTo(px, py);
    for (let s = 1; s <= 4; s++) {
      const r = r0 + (len * s) / 4;
      const aa = a + (rng() - 0.5) * 0.2;
      px = cx + Math.cos(aa) * r; py = cy + Math.sin(aa) * r;
      ctx.lineTo(px, py);
    }
    const gg = ctx.createLinearGradient(cx, cy, px, py);
    gg.addColorStop(0, 'rgba(255,255,255,0.95)'); gg.addColorStop(0.5, 'rgba(150,240,255,0.8)'); gg.addColorStop(1, 'rgba(70,170,255,0)');
    ctx.strokeStyle = gg; ctx.lineWidth = 2 + rng() * 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(100,220,255,0.9)'; ctx.shadowBlur = 10; ctx.stroke();
  }
  ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
  // scattered hot dots
  for (let i = 0; i < 46; i++) {
    const a = rng() * TAU, r = 28 + rng() * 190;
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1.5 + rng() * 3.2, 0, TAU);
    ctx.fillStyle = `rgba(230,252,255,${0.45 + rng() * 0.5})`; ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}

// ---------------------------------------------------------------------------
// Parametric wave wall geometry
// ---------------------------------------------------------------------------
function wavePoint(u, v, o) {
  const s = u * 2 - 1;
  const seed = o.seed ?? 0;
  const pk = o.peakU ?? 0.5;
  // broad, multi-swell wall: edges stay tall (~55%) so the silhouette reads as a wall, not a dome
  const sw1 = 0.5 + 0.5 * Math.cos((u - pk) * Math.PI * 2.0);
  const sw2 = 0.5 + 0.5 * Math.cos((u - pk - 0.28) * Math.PI * 3.0 + (seed % 2 ? 0.55 : -0.35));
  const lumps = 1 + 0.03 * Math.sin(u * Math.PI * 4.2 + seed * 1.1) + 0.015 * Math.sin(u * Math.PI * 7.6 + seed * 1.9);
  // tall broad wall: shoulders stay above ~60% so it reads as a wall, crest churns in 2 swells
  const env = clamp((0.58 + 0.28 * sw1 + 0.16 * sw2) * lumps * (o.swell ?? 1), 0.5, 1.08);
  const h = o.height * env;
  // top rolls forward and slightly downward to form a breaking lip
  const roll = (o.roll ?? 0.13) * Math.pow(clamp((v - 0.66) / 0.34, 0, 1), 2.1);
  const y = h * (v - roll);
  const q = clamp((v - 0.58) / 0.42, 0, 1);
  const lip = (o.curl ?? 0.36) * h * q * q;
  const lean = (o.lean ?? 0.15) * h * Math.pow(v, 1.65);
  const wob = Math.sin(v * 5.2 + u * 4.4 + seed * 0.7) * (o.ripple ?? 3.5) * Math.sin(Math.PI * v);
  const x = (u - 0.5) * o.width * (0.95 + 0.075 * v) + wob * 0.6;
  const z = -(o.crescent ?? 0.24) * o.width * s * s + lean + lip + wob * 0.7;
  return { x, y, z, h, env };
}

function makeWaveGeometry(o) {
  const segX = o.segX ?? 28, segY = o.segY ?? 9;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= segY; j++) {
    const v = j / segY;
    for (let i = 0; i <= segX; i++) {
      const u = i / segX;
      const p = wavePoint(u, v, o);
      pos.push(p.x, p.y, p.z);
      uv.push(u, v);
    }
  }
  for (let j = 0; j < segY; j++) {
    for (let i = 0; i < segX; i++) {
      const a = j * (segX + 1) + i, b = a + 1, c = a + segX + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function makeCrestCurve(o, u0 = 0.055, u1 = 0.945, samples = 26) {
  const pts = [];
  for (let i = 0; i < samples; i++) {
    const u = lerp(u0, u1, i / (samples - 1));
    const p = wavePoint(u, 1, o);
    pts.push(new THREE.Vector3(p.x, p.y + 5, p.z + 6));
  }
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}

// ---------------------------------------------------------------------------
// Painted crescent wave walls (crisp illustrated silhouettes on bent planes)
// ---------------------------------------------------------------------------
function waveWallTopY(x, cfg) {
  let y = cfg.baseY;
  for (const p of cfg.peaks) {
    const d = (x - p.x) / p.w;
    y -= p.amp * Math.exp(-d * d);
  }
  y += (cfg.wobble ?? 9) * Math.sin(x * 0.017 + (cfg.seed ?? 0) * 1.3) + 5 * Math.sin(x * 0.043 + (cfg.seed ?? 0) * 1.9);
  return clamp(y, 18, cfg.H - 80);
}

function bez2(a, b, c, d, t) {
  const u = 1 - t;
  return [
    u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0],
    u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1],
  ];
}

function waveCurlArch(px, ty, S, dir) {
  const p0 = [px - dir * 1.04 * S, ty + 0.42 * S];
  const c1 = [px - dir * 1.02 * S, ty - 0.26 * S];
  const c2 = [px - dir * 0.45 * S, ty - 0.88 * S];
  const p1 = [px + dir * 0.12 * S, ty - 0.9 * S];
  const c3 = [px + dir * 0.8 * S, ty - 0.92 * S];
  const c4 = [px + dir * 1.2 * S, ty - 0.32 * S];
  const p2 = [px + dir * 1.22 * S, ty + 0.35 * S];
  return { p0, c1, c2, p1, c3, c4, p2 };
}

function traceCurlPath(ctx, px, ty, S, dir) {
  const a = waveCurlArch(px, ty, S, dir);
  ctx.moveTo(a.p0[0], a.p0[1]);
  ctx.bezierCurveTo(a.c1[0], a.c1[1], a.c2[0], a.c2[1], a.p1[0], a.p1[1]);
  ctx.bezierCurveTo(a.c3[0], a.c3[1], a.c4[0], a.c4[1], a.p2[0], a.p2[1]);
  ctx.bezierCurveTo(px + dir * 1.03 * S, ty + 0.05 * S, px + dir * 0.7 * S, ty - 0.16 * S, px + dir * 0.36 * S, ty - 0.12 * S);
  ctx.bezierCurveTo(px - dir * 0.08 * S, ty - 0.08 * S, px - dir * 0.36 * S, ty + 0.22 * S, px - dir * 0.55 * S, ty + 0.72 * S);
  ctx.closePath();
}

function drawFoamTalon(ctx, x, y, len, w, lean, fill) {
  ctx.beginPath();
  ctx.moveTo(x - w * 0.5, y);
  ctx.bezierCurveTo(x - w * 0.58, y + len * 0.4, x + lean * 0.55 - w * 0.2, y + len * 0.8, x + lean, y + len);
  ctx.bezierCurveTo(x + lean * 0.4 + w * 0.2, y + len * 0.58, x + w * 0.56, y + len * 0.3, x + w * 0.5, y);
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
}

function foamBlob2D(ctx, x, y, r, alpha = 1) {
  const g = ctx.createRadialGradient(x - r * 0.25, y - r * 0.28, 1, x, y, r);
  g.addColorStop(0, `rgba(255,255,255,${0.98 * alpha})`);
  g.addColorStop(0.52, `rgba(228,251,255,${0.72 * alpha})`);
  g.addColorStop(0.86, `rgba(196,244,255,${0.3 * alpha})`);
  g.addColorStop(1, 'rgba(180,238,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(x, y, r * 1.12, r * 0.86, 0, 0, TAU); ctx.fill();
}

function paintWaveWallBase(ctx, W, H, cfg) {
  const rng = mulberry32(cfg.seed * 97 + 13);
  const pal = cfg.pal;
  ctx.clearRect(0, 0, W, H);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  // ---- 1) main water body silhouette from the top contour down to the floor
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) {
      const y = waveWallTopY(x, cfg);
      if (x === 0) ctx.lineTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H); ctx.closePath();
  };
  body();
  {
    const g = ctx.createLinearGradient(0, 40, 0, H);
    g.addColorStop(0, pal.top); g.addColorStop(0.2, pal.glow); g.addColorStop(0.47, pal.mid);
    g.addColorStop(0.76, pal.midDeep); g.addColorStop(1, pal.deep);
    ctx.fillStyle = g; ctx.fill();
  }
  ctx.save(); body(); ctx.clip();
  // translucent vertical light columns
  for (let i = 0; i < 7; i++) {
    const x = W * (0.06 + rng() * 0.88), w = 46 + rng() * 110;
    const lg = ctx.createLinearGradient(0, 100, 0, H);
    lg.addColorStop(0, 'rgba(255,255,255,0.38)'); lg.addColorStop(0.45, 'rgba(200,247,255,0.17)'); lg.addColorStop(1, 'rgba(110,200,255,0)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.moveTo(x - w * 0.35, 80); ctx.lineTo(x + w * 0.35, 80);
    ctx.quadraticCurveTo(x + w * 0.75, H * 0.55, x + w * 1.15, H); ctx.lineTo(x - w * 0.9, H);
    ctx.quadraticCurveTo(x - w * 0.2, H * 0.55, x - w * 0.35, 80); ctx.fill();
  }
  // abyss bands near the base
  for (let i = 0; i < 10; i++) {
    const x = (rng() - 0.1) * W, w = 70 + rng() * 160;
    const lg = ctx.createLinearGradient(0, H * 0.42, 0, H);
    lg.addColorStop(0, 'rgba(4,26,94,0)'); lg.addColorStop(0.5, `rgba(4,26,94,${0.2 + rng() * 0.24})`); lg.addColorStop(1, 'rgba(3,18,74,0.64)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.moveTo(x, H * 0.4); ctx.bezierCurveTo(x + w * 0.45, H * 0.56, x - w * 0.3, H * 0.8, x + w * 0.35, H + 10);
    ctx.lineTo(x + w * 1.6, H + 10); ctx.bezierCurveTo(x + w * 0.95, H * 0.8, x + w * 1.85, H * 0.56, x + w * 1.2, H * 0.4); ctx.closePath(); ctx.fill();
  }
  // contour-following rolling water bands
  const bands = [
    [10, 18, 'rgba(255,255,255,0.62)'], [28, 9, 'rgba(214,251,255,0.5)'], [48, 15, 'rgba(7,56,138,0.24)'],
    [80, 22, 'rgba(214,251,255,0.17)'], [116, 18, 'rgba(6,44,118,0.26)'], [156, 26, 'rgba(196,247,255,0.12)'], [204, 30, 'rgba(5,38,108,0.24)'],
  ];
  for (const [off, lw, col] of bands) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 12) {
      const y = waveWallTopY(x, cfg) + off + Math.sin(x * 0.026 + off * 0.6 + cfg.seed) * (5 + off * 0.08);
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke();
  }
  // flowing current streaks
  for (let i = 0; i < 86; i++) {
    const x = rng() * W, y = 120 + rng() * H, len = 80 + rng() * 240, sway = (rng() - 0.5) * 150;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + sway * 0.4, y + len * 0.35, x - sway * 0.4, y + len * 0.7, x + sway * 0.3, y + len);
    const light = rng() > 0.32;
    ctx.strokeStyle = light ? `rgba(228,253,255,${0.07 + rng() * 0.22})` : `rgba(4,32,104,${0.12 + rng() * 0.2})`;
    ctx.lineWidth = 2 + rng() * 11; ctx.stroke();
  }
  // cascading foam fingers from the crest
  for (let i = 0; i < 40; i++) {
    const x = rng() * W, y0 = waveWallTopY(x, cfg) + rng() * 40, len = 46 + rng() * 180, w = 5 + rng() * 14, sw = (rng() - 0.5) * 48;
    const fg = ctx.createLinearGradient(0, y0, 0, y0 + len);
    fg.addColorStop(0, 'rgba(255,255,255,0.86)'); fg.addColorStop(0.42, 'rgba(226,251,255,0.5)'); fg.addColorStop(1, 'rgba(190,244,255,0)');
    ctx.strokeStyle = fg; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x, y0); ctx.quadraticCurveTo(x + sw * 0.5, y0 + len * 0.5, x + sw, y0 + len); ctx.stroke();
  }
  // dense foam cap just under the crest contour
  for (let i = 0; i < 180; i++) {
    const x = rng() * W, top = waveWallTopY(x, cfg), band = Math.pow(rng(), 1.7), y = top - 8 + band * 92;
    foamBlob2D(ctx, x, y, 7 + rng() * 24 * (1 - band * 0.45), 0.9);
  }
  // bubbles + glints
  for (let i = 0; i < 54; i++) {
    const x = rng() * W, y = 140 + rng() * H * 0.8, r = 2 + rng() * 7;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = `rgba(240,254,255,${0.26 + rng() * 0.48})`; ctx.fill();
  }
  for (let i = 0; i < 22; i++) {
    const x = rng() * W, y = 200 + rng() * 430, r = 3 + rng() * 11;
    ctx.fillStyle = 'rgba(255,255,255,0.68)'; ctx.beginPath(); ctx.ellipse(x, y, r * 1.8, r * 0.36, rng() * 0.5 - 0.25, 0, TAU); ctx.fill();
  }
  ctx.restore();

  // ---- 2) foam crest puffs along the main contour (outside the body, soft spilling edge)
  for (let i = 0; i < 150; i++) {
    const x = rng() * W, top = waveWallTopY(x, cfg);
    foamBlob2D(ctx, x, top + (rng() - 0.5) * 16, 6 + rng() * 18, 0.92);
  }

  // ---- 3) big breaking-wave hook crests with claws
  for (const p of cfg.peaks) {
    const ty = waveWallTopY(p.x, cfg);
    const S = p.S, dir = p.dir || 1;
    // hook water body
    ctx.beginPath(); traceCurlPath(ctx, p.x, ty, S, dir);
    {
      const cg = ctx.createLinearGradient(0, ty - 0.95 * S, 0, ty + 0.8 * S);
      cg.addColorStop(0, pal.top); cg.addColorStop(0.28, pal.glow); cg.addColorStop(0.62, pal.mid); cg.addColorStop(1, pal.midDeep);
      ctx.fillStyle = cg; ctx.fill();
    }
    ctx.save(); ctx.beginPath(); traceCurlPath(ctx, p.x, ty, S, dir); ctx.clip();
    // rolling streaks following the arch
    for (const [k, lw, col] of [[0.2, 14, 'rgba(255,255,255,0.35)'], [0.36, 10, 'rgba(6,52,132,0.3)'], [0.52, 14, 'rgba(220,251,255,0.22)'], [0.68, 16, 'rgba(6,44,118,0.3)']]) {
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) {
        const tt = i / 16;
        const x = p.x - dir * 1.0 * S + dir * 2.2 * S * tt;
        const y = ty - 0.9 * S * Math.sin(Math.PI * (0.12 + 0.86 * tt)) + S * k + S * 0.2;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke();
    }
    // foam spilling down inside the hook
    for (let i = 0; i < 18; i++) {
      const x = p.x + dir * (rng() * 1.6 - 0.7) * S, y = ty - 0.3 * S + rng() * 0.9 * S;
      foamBlob2D(ctx, x, y, 6 + rng() * 14, 0.85);
    }
    ctx.restore();
    // thick frothy rim on the outer arch
    const a = waveCurlArch(p.x, ty, S, dir);
    const cxm = p.x + dir * 0.12 * S, cym = ty + 0.18 * S;
    const archPts = [];
    for (let i = 0; i <= 10; i++) archPts.push(bez2(a.p0, a.c1, a.c2, a.p1, i / 10));
    for (let i = 1; i <= 13; i++) archPts.push(bez2(a.p1, a.c3, a.c4, a.p2, i / 13));
    for (let k = 0; k < 62; k++) {
      const i = Math.min(archPts.length - 1, (rng() * (archPts.length - 1)) | 0);
      const q = archPts[i];
      const nx = q[0] - cxm, ny = q[1] - cym, nl = Math.hypot(nx, ny) || 1;
      const rr = 11 + rng() * 22 + (p.S > 120 ? 5 : 0);
      foamBlob2D(ctx, q[0] + (nx / nl) * rr * 0.35 + (rng() - 0.5) * 10, q[1] + (ny / nl) * rr * 0.35 + (rng() - 0.5) * 10, rr, 0.96);
    }
    // foam talons hanging from the curling tip
    const tip = a.p2;
    for (let k = 0; k < 4; k++) {
      const back = k * S * 0.17;
      const x = tip[0] - dir * back * 0.86 + dir * 4;
      const y = tip[1] - back * 0.5 + 4;
      drawFoamTalon(ctx, x, y, (36 + rng() * 22) * (S / 120) * (1 - k * 0.11), (14 - k * 1.6) * (S / 120), dir * (8 + rng() * 9), '#f4feff');
      drawFoamTalon(ctx, x + dir * 3, y + 2, (20 + rng() * 16) * (S / 120) * (1 - k * 0.1), 8 * (S / 120), dir * (3 + rng() * 6), 'rgba(190,244,255,0.85)');
    }
    // spray droplets around the tip
    for (let k = 0; k < 14; k++) {
      const x = tip[0] + (rng() - 0.35) * S * 0.75, y = tip[1] + (rng() - 0.5) * S * 0.6;
      ctx.beginPath(); ctx.arc(x, y, 2 + rng() * 5, 0, TAU); ctx.fillStyle = `rgba(255,255,255,${0.5 + rng() * 0.45})`; ctx.fill();
    }
  }

  // ---- 4) alpha masks: soft sides + dissolve the base into the wake
  ctx.globalCompositeOperation = 'destination-in';
  const mg = ctx.createLinearGradient(0, 0, W, 0);
  mg.addColorStop(0, 'rgba(0,0,0,0)'); mg.addColorStop(0.06, 'rgba(0,0,0,1)'); mg.addColorStop(0.94, 'rgba(0,0,0,1)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mg; ctx.fillRect(0, 0, W, H);
  const bg = ctx.createLinearGradient(0, H * 0.84, 0, H);
  bg.addColorStop(0, 'rgba(0,0,0,1)'); bg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bg; ctx.fillRect(0, H * 0.84, W, H * 0.16);
  ctx.globalCompositeOperation = 'source-over';
}

function paintWaveWallGlow(ctx, W, H, cfg) {
  const rng = mulberry32(cfg.seed * 131 + 77);
  ctx.clearRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // luminous contour lines
  for (const [off, lw, col] of [[6, 16, 'rgba(255,255,255,0.62)'], [24, 10, 'rgba(190,246,255,0.36)'], [52, 8, 'rgba(140,232,255,0.2)']]) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 12) {
      const y = waveWallTopY(x, cfg) + off + Math.sin(x * 0.026 + off * 0.5 + cfg.seed) * 5;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.shadowColor = 'rgba(150,238,255,0.85)'; ctx.shadowBlur = 18; ctx.stroke();
  }
  ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
  // soft foam glow blobs along the crest
  for (let i = 0; i < 90; i++) {
    const x = rng() * W, y = waveWallTopY(x, cfg) + (rng() - 0.5) * 26;
    foamBlob2D(ctx, x, y, 8 + rng() * 20, 0.42);
  }
  // falling foam streaks
  for (let i = 0; i < 46; i++) {
    const x = rng() * W, y0 = waveWallTopY(x, cfg) + rng() * 40, len = 40 + rng() * 170, sw = (rng() - 0.5) * 44;
    const fg = ctx.createLinearGradient(0, y0, 0, y0 + len);
    fg.addColorStop(0, 'rgba(255,255,255,0.6)'); fg.addColorStop(0.5, 'rgba(200,248,255,0.28)'); fg.addColorStop(1, 'rgba(170,238,255,0)');
    ctx.strokeStyle = fg; ctx.lineWidth = 3 + rng() * 8;
    ctx.beginPath(); ctx.moveTo(x, y0); ctx.quadraticCurveTo(x + sw * 0.5, y0 + len * 0.5, x + sw, y0 + len); ctx.stroke();
  }
  // arch glow + bright rim around curls
  for (const p of cfg.peaks) {
    const ty = waveWallTopY(p.x, cfg), S = p.S, dir = p.dir || 1;
    const a = waveCurlArch(p.x, ty, S, dir);
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) { const q = bez2(a.p0, a.c1, a.c2, a.p1, i / 14); if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }
    for (let i = 1; i <= 16; i++) { const q = bez2(a.p1, a.c3, a.c4, a.p2, i / 16); ctx.lineTo(q[0], q[1]); }
    ctx.strokeStyle = 'rgba(235,253,255,0.47)'; ctx.lineWidth = Math.max(10, S * 0.12); ctx.shadowColor = 'rgba(170,242,255,0.9)'; ctx.shadowBlur = 20; ctx.stroke();
    ctx.shadowBlur = 0;
    for (let k = 0; k < 16; k++) {
      const t = rng();
      const q = t < 0.5 ? bez2(a.p0, a.c1, a.c2, a.p1, t * 2) : bez2(a.p1, a.c3, a.c4, a.p2, (t - 0.5) * 2);
      foamBlob2D(ctx, q[0] + (rng() - 0.5) * 20, q[1] - 6 + (rng() - 0.5) * 18, 10 + rng() * 16, 0.5);
    }
  }
  // face glints / bubbles
  for (let i = 0; i < 56; i++) {
    const x = rng() * W, y = 170 + rng() * H * 0.68, r = 2 + rng() * 5.5;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = `rgba(240,255,255,${0.4 + rng() * 0.5})`; ctx.fill();
  }
  // masks
  ctx.globalCompositeOperation = 'destination-in';
  const mg = ctx.createLinearGradient(0, 0, W, 0);
  mg.addColorStop(0, 'rgba(0,0,0,0)'); mg.addColorStop(0.06, 'rgba(0,0,0,1)'); mg.addColorStop(0.94, 'rgba(0,0,0,1)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mg; ctx.fillRect(0, 0, W, H);
  const bg = ctx.createLinearGradient(0, H * 0.82, 0, H);
  bg.addColorStop(0, 'rgba(0,0,0,1)'); bg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bg; ctx.fillRect(0, H * 0.82, W, H * 0.18);
  ctx.globalCompositeOperation = 'source-over';
}

function makeWaveWallGeometry(width, height, opts = {}) {
  const segX = opts.segX ?? 30;
  const geo = new THREE.PlaneGeometry(width, height, segX, 3);
  const pos = geo.attributes.position;
  const crescent = opts.crescent ?? 0.16, leanTop = opts.leanTop ?? 0.12;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y0 = pos.getY(i);
    const yn = y0 / height + 0.5;
    const xn = x / (width * 0.5);
    pos.setZ(i, -crescent * width * 0.5 * xn * xn + leanTop * height * yn * yn);
    pos.setY(i, y0 + height * 0.5);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function waveWallLocal(width, height, opts, u, canvasY, Hc = 768, Wc = 1024) {
  const yn = 1 - canvasY / Hc;
  const xn = u * 2 - 1;
  return {
    x: (u - 0.5) * width,
    y: yn * height,
    z: -(opts.crescent ?? 0.16) * width * 0.5 * xn * xn + (opts.leanTop ?? 0.12) * height * yn * yn,
  };
}

// Jagged lightning polyline from top → bottom
function makeBoltPoints(rng, top, bottom, opts = {}) {
  const steps = opts.steps ?? 12;
  const amp = opts.amp ?? 58;
  const endAmp = opts.endAmp ?? 0.2;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = new THREE.Vector3().lerpVectors(top, bottom, t);
    if (i > 0 && i < steps) {
      const env = lerp(1, endAmp, Math.pow(t, 1.35));
      p.x += (rng() * 2 - 1) * amp * env;
      p.z += (rng() * 2 - 1) * amp * 0.62 * env;
    }
    pts.push(p);
  }
  pts[0].copy(top); pts[steps].copy(bottom);
  return pts;
}

function makeBoltCurve(points) {
  const path = new THREE.CurvePath();
  for (let i = 0; i < points.length - 1; i++) path.add(new THREE.LineCurve3(points[i], points[i + 1]));
  return path;
}

function makeBoltBranch(rng, start, dir, len, steps = 5) {
  const pts = [start.clone()];
  const p = start.clone();
  const step = len / steps;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    p.x += dir.x * step * (0.75 + rng() * 0.5) + (rng() - 0.5) * 26;
    p.y -= step * (0.78 + rng() * 0.4);
    p.z += dir.z * step * (0.75 + rng() * 0.5) + (rng() - 0.5) * 20;
    p.y = Math.max(p.y, 16 + rng() * 18);
    pts.push(p.clone());
  }
  return pts;
}

// ---------------------------------------------------------------------------
// UltimateFX3D
// ---------------------------------------------------------------------------
export class UltimateFX3D {
  constructor(scene, particles = null) {
    this.scene = scene || null;
    this.particles = particles || null;
    this.effects = [];
    this._tex = new Map();
    this._disposed = false;
  }

  // ------------------------------ lifecycle helpers -----------------------
  _getTex(name, paint, w = 512, h = 512) {
    if (!this._tex.has(name)) {
      const tex = canvasTexture(w, h, (ctx) => paint(ctx, w, h));
      tex.anisotropy = 4;
      this._tex.set(name, tex);
    }
    return this._tex.get(name);
  }

  _trackMat(fx, mat, base = 1) {
    mat.transparent = true;
    mat.fog = false;
    mat.toneMapped = false;
    mat.userData.fxBase = base;
    mat.opacity = base;
    fx.mats.push(mat);
    return mat;
  }

  _mat(map, opts = {}) {
    const { color = 0xffffff, opacity = 1, additive = false, side = THREE.DoubleSide, depthTest = true, depthWrite = false } = opts;
    return new THREE.MeshBasicMaterial({
      map: map || null,
      color: new THREE.Color(color),
      transparent: true,
      opacity,
      side,
      depthTest,
      depthWrite,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      fog: false,
      toneMapped: false,
      vertexColors: !!opts.vertexColors,
    });
  }

  _sprite(fx, parent, { map, color = 0xffffff, size = 200, pos = [0, 0, 0], opacity = 0.8, order = 5, depthTest = false, blending = THREE.AdditiveBlending }) {
    const mat = new THREE.SpriteMaterial({
      map: map || glowTexture(), color: new THREE.Color(color), transparent: true, opacity,
      blending, depthWrite: false, depthTest, fog: false, toneMapped: false,
    });
    this._trackMat(fx, mat, opacity);
    const sp = new THREE.Sprite(mat);
    sp.scale.set(size, size, 1);
    sp.position.set(pos[0], pos[1], pos[2]);
    sp.renderOrder = order;
    if (parent) parent.add(sp);
    return sp;
  }

  _mesh(parent, geo, mat, order = 0, pos = null, rot = null) {
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = order;
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    if (parent) parent.add(m);
    return m;
  }

  _points(fx, parent, count, { color = 0xffffff, size = 30, sharp = false, additive = true, map = null, opacity = 0.95, order = 9, depthTest = true } = {}) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.PointsMaterial({
      map: map || glowTexture(), color: new THREE.Color(color), size, transparent: true, opacity,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, depthTest,
      vertexColors: true, sizeAttenuation: true, fog: false, toneMapped: false, alphaTest: sharp ? 0.02 : 0,
    });
    this._trackMat(fx, mat, opacity);
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = order;
    if (parent) parent.add(pts);
    return { points: pts, geo, mat, pos, col, count };
  }

  _birth(root, life, delay, update) {
    const fx = { root, life: Math.max(0.02, life), delay: Math.max(0, delay), age: 0, mats: [], update, textures: [] };
    root.visible = fx.delay <= 0;
    if (this.scene) this.scene.add(root);
    this.effects.push(fx);
    return fx;
  }

  _applyFade(fx, fade) {
    for (const m of fx.mats) m.opacity = (m.userData.fxBase ?? 1) * fade;
  }

  _burst(x, y, z, opts) {
    const p = this.particles;
    if (!p || typeof p.burst !== 'function') return;
    try { p.burst(x, y, z, opts); } catch (_) { /* optional external system */ }
  }

  _disposeEffect(fx) {
    if (!fx) return;
    if (fx.root && fx.root.parent) fx.root.parent.remove(fx.root);
    if (fx.root) {
      fx.root.traverse((o) => {
        if (o.geometry) { try { o.geometry.dispose(); } catch (_) { /* ignore */ } }
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) { try { m.dispose(); } catch (_) { /* ignore */ } }
        }
      });
    }
    if (fx.textures) for (const t of fx.textures) { try { t.dispose(); } catch (_) { /* ignore */ } }
    fx.mats.length = 0;
    fx.textures.length = 0;
  }

  // =========================================================================
  // LODAYA — White Tiger Spirit
  // =========================================================================
  tiger({ x = 0, z = 0, angle = 0, life = 1.0, scale = 1 } = {}) {
    if (this._disposed) return;
    const dur = Math.max(0.12, +life || 1.0);
    const S = Math.max(0.05, +scale || 1);
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    root.rotation.y = angle;

    const fx = this._birth(root, dur, 0, null);
    const glowMap = glowTexture();
    const fireRingTex = this._getTex('fireRing', paintFireRing, 512, 512);
    const headTex = this._getTex('tigerHead', paintTigerHead, 1024, 1024);
    const maneOuterTex = this._getTex('tigerManeOuter', (ctx, w, h) => paintTigerMane(ctx, w, h, false), 768, 768);
    const maneInnerTex = this._getTex('tigerManeInner', (ctx, w, h) => paintTigerMane(ctx, w, h, true), 768, 768);
    const pawTex = this._getTex('tigerPaw', paintTigerPaw, 512, 512);
    const rng = mulberry32(((Math.round(x) * 73 + Math.round(z) * 131 + 19) | 0) >>> 0);

    // ---- ground FX (root-local, y≈0)
    const ggMat = this._trackMat(fx, this._mat(glowMap, { color: 0xff9628, additive: true, opacity: 0.52 }), 0.52);
    const groundGlowMesh = this._mesh(root, new THREE.PlaneGeometry(760, 760), ggMat, 1, [0, 2.2, 128], [-Math.PI / 2, 0, 0]);

    const rings = [];
    const ringDefs = [
      { at: 0.0, dur: 0.62, max: 840, color: 0xffc850, order: 2, seedRot: 0.2, delay: 0.0 },
      { at: 0.0, dur: 0.68, max: 1040, color: 0xff8f24, order: 2, seedRot: 1.5, delay: 0.07 },
      { at: 0.0, dur: 0.72, max: 700, color: 0xffe49a, order: 3, seedRot: 2.7, delay: 0.17 },
    ];
    for (const rd of ringDefs) {
      const mat = this._trackMat(fx, this._mat(fireRingTex, { color: rd.color, additive: true, opacity: 1 }), 0.95);
      const mesh = this._mesh(root, new THREE.PlaneGeometry(1, 1), mat, rd.order, [0, 3.2 + rings.length * 1.1, 126], [-Math.PI / 2, 0, rd.seedRot]);
      rings.push({ mesh, mat, def: rd });
    }

    // ---- spirit group (pops, surges toward +Z)
    const spirit = new THREE.Group();
    spirit.position.set(0, 0, 120);
    root.add(spirit);

    // big back glow sprites (behind art layers)
    this._sprite(fx, spirit, { color: 0xff6414, size: 640, pos: [0, 190, -46], opacity: 0.32, order: 0 });
    this._sprite(fx, spirit, { color: 0xffc247, size: 500, pos: [0, 192, -34], opacity: 0.36, order: 1 });
    this._sprite(fx, spirit, { color: 0xfff3c8, size: 250, pos: [0, 190, -20], opacity: 0.26, order: 2 });

    // fire mane (two additive layers)
    const maneOuterMat = this._trackMat(fx, this._mat(maneOuterTex, { additive: true, opacity: 0.95 }), 0.95);
    const maneOuter = this._mesh(spirit, new THREE.PlaneGeometry(474, 474), maneOuterMat, 3, [0, 184, -18]);
    const maneInnerMat = this._trackMat(fx, this._mat(maneInnerTex, { additive: true, opacity: 0.92 }), 0.92);
    const maneInner = this._mesh(spirit, new THREE.PlaneGeometry(388, 388), maneInnerMat, 4, [0, 188, -11]);

    // 3D flame spikes arranged around the crown (flicker in length)
    const spikes = new THREE.Group();
    spikes.position.set(0, 188, -14);
    spirit.add(spikes);
    const spikeGeo = new THREE.ConeGeometry(1, 1, 5);
    spikeGeo.translate(0, 0.5, 0);
    const spikeMats = [
      this._trackMat(fx, this._mat(null, { color: 0xff8a1e, additive: true, opacity: 0.55 }), 0.55),
      this._trackMat(fx, this._mat(null, { color: 0xffd35c, additive: true, opacity: 0.62 }), 0.62),
    ];
    const spikeDefs = [];
    for (let i = 0; i < 11; i++) {
      const a = -Math.PI * 0.5 + (i - 5) * 0.25 + (rng() - 0.5) * 0.06;
      const r = 142 + rng() * 24;
      spikeDefs.push({ a, r, len: 92 + rng() * 70, w: 15 + rng() * 10, phase: rng() * 7, mat: spikeMats[i % 2], z: -18 + rng() * 12, order: 2 });
    }
    for (const sd of spikeDefs) {
      const m = new THREE.Mesh(spikeGeo, sd.mat);
      m.position.set(Math.cos(sd.a) * sd.r, Math.sin(sd.a) * sd.r, sd.z);
      m.rotation.z = sd.a - Math.PI / 2;
      m.scale.set(sd.w, sd.len, sd.w);
      m.renderOrder = sd.order;
      spikes.add(m);
      sd.mesh = m;
    }

    // paws group (reaching forward)
    const pawGeo = new THREE.PlaneGeometry(176, 176);
    const pawMatL = this._trackMat(fx, this._mat(pawTex, { opacity: 1 }), 1);
    const pawMatR = this._trackMat(fx, this._mat(pawTex, { opacity: 1 }), 1);
    const pawL = this._mesh(spirit, pawGeo, pawMatL, 8, [-112, 80, 36]);
    const pawR = this._mesh(spirit, pawGeo, pawMatR, 8, [112, 80, 36]);
    pawR.scale.x = -1;
    // additive glow pads behind paws + claw glints
    const pawGlowL = this._mesh(spirit, new THREE.PlaneGeometry(210, 210), this._trackMat(fx, this._mat(glowMap, { color: 0xffb33e, additive: true, opacity: 0.34 }), 0.34), 7, [-112, 80, 24]);
    const pawGlowR = this._mesh(spirit, new THREE.PlaneGeometry(210, 210), this._mat(glowMap, { color: 0xffb33e, additive: true, opacity: 0.34 }), 7, [112, 80, 24]);
    this._trackMat(fx, pawGlowR.material, 0.34);
    const claws = [];
    for (const s of [-1, 1]) {
      for (const cx of [-42, -14, 14, 42]) {
        const sp = this._sprite(fx, spirit, { color: 0xfff0bc, size: 44, pos: [s * 112 + cx, 38, 130], opacity: 0.72, order: 13 });
        claws.push({ sp, s, cx });
      }
    }

    // head (ink/body layer + additive emissive copy)
    const headGeo = new THREE.PlaneGeometry(362, 362);
    const headMat = this._trackMat(fx, this._mat(headTex, { opacity: 1 }), 1);
    const head = this._mesh(spirit, headGeo, headMat, 6, [0, 186, 0]);
    const headGlowMat = this._trackMat(fx, this._mat(headTex, { additive: true, opacity: 0.26 }), 0.26);
    const headGlow = this._mesh(spirit, headGeo, headGlowMat, 7, [0, 186, 1.6]);
    headGlow.scale.setScalar(1.004);

    // eye + mouth flares
    const eyeL = this._sprite(fx, spirit, { color: 0xffc63a, size: 66, pos: [-41, 200, 9], opacity: 0.82, order: 12 });
    const eyeR = this._sprite(fx, spirit, { color: 0xffc63a, size: 66, pos: [41, 200, 9], opacity: 0.82, order: 12 });
    const mouthGlow = this._sprite(fx, spirit, { color: 0xff8a22, size: 118, pos: [0, 96, 12], opacity: 0.45, order: 11 });

    // rising embers (Points)
    const emberCount = 40;
    const emb = this._points(fx, root, emberCount, { size: 34, opacity: 0.92, order: 9, depthTest: true });
    const embSeeds = [];
    const embPalette = [[1, 0.88, 0.58], [1, 0.72, 0.3], [1, 0.56, 0.2], [1, 0.96, 0.78]];
    for (let i = 0; i < emberCount; i++) {
      embSeeds.push({
        ang: rng() * TAU, r0: 80 + rng() * 170, rise: 170 + rng() * 230,
        speed: 0.55 + rng() * 0.6, phase: rng(), drift: (rng() - 0.5) * 90,
        col: embPalette[(rng() * embPalette.length) | 0], big: 0.5 + rng() * 0.8,
      });
    }
    // per-point size is uniform; encode brightness in color
    const emberBright = [];
    for (let i = 0; i < emberCount; i++) emberBright.push(embSeeds[i].big);

    let burst1 = false, burst2 = false;
    const fwdX = Math.sin(angle), fwdZ = Math.cos(angle);

    fx.update = (age, t, dt) => {
      const fade = fadeTail(t, 0.65);
      const appear = smooth(age / 0.055);
      const beat = clamp(age / Math.max(0.16, dur * 0.28), 0, 1);
      const pop = 0.6 + 0.42 * easeOutBack(beat, 1.55);
      const surge = 108 * easeOutCubic(clamp(age / (dur * 0.82), 0, 1));
      const leap = 26 * Math.sin(Math.PI * clamp(age / (dur * 0.86), 0, 1));
      const grow = 1 + 0.09 * (1 - fade);
      spirit.position.set(0, leap, 120 + surge);
      spirit.scale.setScalar(S * pop * grow);
      spirit.rotation.z = Math.sin(age * 12.5) * 0.013;
      spirit.rotation.x = -0.05 + Math.sin(age * 15) * 0.012;

      // mane flicker
      const f1 = 0.5 + 0.5 * Math.sin(age * 19.5);
      const f2 = 0.5 + 0.5 * Math.sin(age * 24.0 + 1.3);
      maneOuter.rotation.z = 0.1 + Math.sin(age * 8.5 + 0.4) * 0.07;
      maneOuter.scale.setScalar(1.0 + 0.05 * Math.sin(age * 18.5));
      maneInner.rotation.z = -0.12 + Math.sin(age * 10.5 + 1.6) * 0.08;
      maneInner.scale.setScalar(0.87 + 0.055 * Math.sin(age * 22.5 + 0.8));
      maneOuterMat.userData.fxBase = 0.9 + 0.1 * f1;
      maneInnerMat.userData.fxBase = 0.86 + 0.14 * f2;
      for (const sd of spikeDefs) {
        const pulse = 0.8 + 0.3 * (0.5 + 0.5 * Math.sin(age * 23 + sd.phase));
        sd.mesh.scale.set(sd.w * (1.05 - 0.14 * pulse), sd.len * pulse, sd.w);
      }
      spikeMats[0].userData.fxBase = 0.46 + 0.18 * f1;
      spikeMats[1].userData.fxBase = 0.52 + 0.18 * f2;

      // head breathing & paw reach
      head.scale.setScalar(1.0 + 0.014 * Math.sin(age * 17));
      headGlow.scale.setScalar(1.004 * (1.0 + 0.014 * Math.sin(age * 17)));
      headGlowMat.userData.fxBase = 0.22 + 0.1 * f1;
      const reach = easeOutCubic(clamp(age / (dur * 0.42), 0, 1));
      const reachZ = 28 + 104 * reach;
      const flutter = Math.sin(age * 15.5);
      const xSpread = 104 + 22 * reach;
      pawL.position.set(-xSpread, 72 + 12 * reach + 5 * Math.sin(age * 17.5), reachZ + 8 * Math.sin(age * 14));
      pawR.position.set(xSpread, 74 + 12 * reach + 5 * Math.sin(age * 17.5 + 1.2), reachZ - 8 * Math.sin(age * 14 + 0.5));
      pawL.rotation.set(-0.16, 0.26 + 0.04 * flutter, -0.1 - 0.14 * reach - 0.02 * flutter);
      pawR.rotation.set(-0.16, -0.26 - 0.04 * flutter, 0.1 + 0.14 * reach + 0.02 * flutter);
      pawL.scale.set(0.84 + 0.24 * reach, 0.84 + 0.24 * reach, 1);
      pawR.scale.set(-(0.84 + 0.24 * reach), 0.84 + 0.24 * reach, 1);
      pawGlowL.position.set(pawL.position.x, pawL.position.y + 4, pawL.position.z - 14);
      pawGlowR.position.set(pawR.position.x, pawR.position.y + 4, pawR.position.z - 14);
      pawGlowL.scale.setScalar((0.86 + 0.24 * reach) * (0.9 + 0.12 * f1));
      pawGlowR.scale.setScalar((0.86 + 0.24 * reach) * (0.9 + 0.12 * f2));
      for (const c of claws) {
        c.sp.position.set(c.s * xSpread + c.cx, (c.s < 0 ? pawL.position.y : pawR.position.y) - 42 + 3 * Math.sin(age * 22 + c.cx), (c.s < 0 ? pawL.position.z : pawR.position.z) + 12);
      }

      // eye / mouth flares
      const eyePulse = 0.76 + 0.2 * Math.sin(age * 25);
      eyeL.material.userData.fxBase = 0.86 * eyePulse + 0.1;
      eyeR.material.userData.fxBase = 0.86 * eyePulse + 0.1;
      const es = 58 + 10 * Math.sin(age * 21);
      eyeL.scale.set(es, es, 1); eyeR.scale.set(es, es, 1);
      mouthGlow.material.userData.fxBase = 0.36 + 0.18 * f2;

      // ground glow + rings
      const fadeGround = 1 - smooth(clamp(t / 0.9, 0, 1));
      ggMat.userData.fxBase = (0.4 + 0.16 * f1) * (0.55 + 0.45 * fadeGround);
      groundGlowMesh.position.z = 118 + surge * 0.35;
      groundGlowMesh.scale.setScalar(S * (0.9 + 0.16 * appear + 0.1 * reach));
      for (const r of rings) {
        const rr = (age - r.def.delay) / (dur * r.def.dur);
        if (rr < 0 || rr >= 1) { r.mesh.visible = false; continue; }
        r.mesh.visible = true;
        const e = easeOutCubic(rr);
        const size = lerp(190, r.def.max, e) * S;
        r.mesh.scale.set(size, size, 1);
        r.mesh.position.z = 124 + surge * 0.42 + 24 * rr;
        r.mesh.rotation.z = r.def.seedRot + rr * 1.1;
        r.mat.userData.fxBase = Math.pow(1 - rr, 1.35) * (0.75 + 0.25 * appear);
      }

      // embers
      const pa = emb.pos, pc = emb.col;
      for (let i = 0; i < emberCount; i++) {
        const p = embSeeds[i];
        const s = (age * p.speed + p.phase) % 1;
        const ang = p.ang + s * 0.6; // tiger embers: orbit outward and rise
        const rad = p.r0 * (0.65 + 0.45 * s);
        pa[i * 3] = Math.sin(ang) * rad + p.drift * s + surge * 0.35;
        pa[i * 3 + 1] = 14 + s * p.rise + leap * 0.3;
        pa[i * 3 + 2] = 120 + Math.cos(ang) * rad * 0.6 + 20 + s * 56 + surge * 0.72;
        const bright = Math.pow(Math.sin(Math.PI * clamp(s, 0, 1)), 0.75) * (0.55 + 0.45 * p.big);
        pc[i * 3] = p.col[0] * bright; pc[i * 3 + 1] = p.col[1] * bright; pc[i * 3 + 2] = p.col[2] * bright;
      }
      emb.geo.attributes.position.needsUpdate = true;
      emb.geo.attributes.color.needsUpdate = true;

      this._applyFade(fx, fade * appear);
      // light ground fade for rings separately handled via fxBase above.

      // optional external particle bursts
      if (!burst1) {
        burst1 = true;
        const lz = 120 + surge * 0.4;
        this._burst(x + fwdX * lz, 40, z + fwdZ * lz, { count: 20, color: 0xffc247, colors: [0xfff1c0, 0xffb23a, 0xff7a1e], speed: 280, spread: 1, size: 12, life: 0.65, gravity: -60, up: 0.4 });
      }
      if (!burst2 && age >= dur * 0.34) {
        burst2 = true;
        const lz = 120 + surge;
        this._burst(x + fwdX * lz, 120 * S, z + fwdZ * lz, { count: 16, color: 0xffe08a, colors: [0xfff6d8, 0xffd35a], speed: 220, spread: 1, size: 10, life: 0.5, gravity: -30, up: 0.5 });
      }
    };
    return fx;
  }

  // =========================================================================
  // KENARI — Solar Phoenix
  // =========================================================================
  phoenix({ x = 0, z = 0, angle = 0, life = 1.05 } = {}) {
    if (this._disposed) return;
    const dur = Math.max(0.12, +life || 1.05);
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    root.rotation.y = angle;
    const fx = this._birth(root, dur, 0, null);
    const glowMap = glowTexture();
    const fireRingTex = this._getTex('fireRing', paintFireRing, 512, 512);
    const haloMap = this._getTex('phoenixHalo', paintPhoenixHalo, 768, 768);
    const wingUpperTex = this._getTex('phoenixWingUpper', (ctx, w, h) => paintWing(ctx, w, h, 'upper', false), 768, 640);
    const wingUpperGlowTex = this._getTex('phoenixWingUpperGlow', (ctx, w, h) => paintWing(ctx, w, h, 'upper', true), 768, 640);
    const wingLowerTex = this._getTex('phoenixWingLower', (ctx, w, h) => paintWing(ctx, w, h, 'lower', false), 640, 448);
    const wingLowerGlowTex = this._getTex('phoenixWingLowerGlow', (ctx, w, h) => paintWing(ctx, w, h, 'lower', true), 640, 448);
    const bodyTex = this._getTex('phoenixBody', paintPhoenixBody, 512, 768);
    const headTex = this._getTex('phoenixHead', paintPhoenixHead, 640, 480);
    const tailTex = this._getTex('phoenixTail', paintPhoenixTail, 256, 768);
    const rng = mulberry32(((Math.round(x) * 53 + Math.round(z) * 97 + 7) | 0) >>> 0);

    // root-local ground light + spawn ring
    const groundGlow = this._mesh(root, new THREE.PlaneGeometry(660, 660),
      this._trackMat(fx, this._mat(glowMap, { color: 0xffa62e, additive: true, opacity: 0.4 }), 0.4), 1, [0, 2.2, 150], [-Math.PI / 2, 0, 0]);
    const spawnRingMat = this._trackMat(fx, this._mat(fireRingTex, { color: 0xffcb58, additive: true, opacity: 1 }), 0.9);
    const spawnRing = this._mesh(root, new THREE.PlaneGeometry(1, 1), spawnRingMat, 2, [0, 3.4, 130], [-Math.PI / 2, 0, 0.4]);

    const flight = new THREE.Group();
    flight.position.set(0, 168, 120);
    root.add(flight);

    // back glow sprites
    this._sprite(fx, flight, { color: 0xff5a12, size: 650, pos: [0, 16, -54], opacity: 0.3, order: 0 });
    this._sprite(fx, flight, { color: 0xffb93e, size: 500, pos: [0, 16, -42], opacity: 0.34, order: 1 });

    // halo plane (subtle solar disc + soft rays)
    const haloMat = this._trackMat(fx, this._mat(haloMap, { additive: true, opacity: 0.72 }), 0.72);
    const halo = this._mesh(flight, new THREE.PlaneGeometry(424, 424), haloMat, 2, [0, 18, -34]);

    // tail feathers (5 long trailing plumes streaming down/back from the tail base)
    const tailGeo = new THREE.PlaneGeometry(92, 250);
    tailGeo.translate(0, -125, 0);
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, -14, -3);
    flight.add(tailGroup);
    const tailDefs = [
      { z: -0.72, len: 142, sweep: 0.34, tint: 0xffc48a },
      { z: -0.37, len: 152, sweep: 0.24, tint: 0xffdc9e },
      { z: 0.0, len: 162, sweep: 0.16, tint: 0xffffff },
      { z: 0.37, len: 152, sweep: 0.24, tint: 0xffdc9e },
      { z: 0.72, len: 142, sweep: 0.34, tint: 0xffc48a },
    ];
    const tailMats = [];
    const tails = [];
    for (let i = 0; i < tailDefs.length; i++) {
      const td = tailDefs[i];
      const mat = this._trackMat(fx, this._mat(tailTex, { color: td.tint, opacity: 1 }), 1);
      tailMats.push(mat);
      const m = this._mesh(tailGroup, tailGeo, mat, 0, null, null);
      m.scale.set(td.len / 250, td.len / 250, 1);
      m.renderOrder = 9.2 + i * 0.01;
      tails.push({ mesh: m, def: td, idx: i });
    }

    // wings: two mirrored groups; each with lower feathers + upper feathers, each with additive glow copies
    const makeWing = () => {
      const g = new THREE.Group();
      const lowerSub = new THREE.Group();
      g.add(lowerSub);
      // lower (drooping) feathers — rooted at canvas (606, 64) of the 640x448 texture
      const lowerW = 200, lowerH = 140;
      const lowerPos = [-((606 - 320) * lowerW / 640), ((64 - 224) * lowerH / 448), -7];
      const lowerMat = this._trackMat(fx, this._mat(wingLowerTex, { opacity: 1 }), 1);
      const lowerMesh = this._mesh(lowerSub, new THREE.PlaneGeometry(lowerW, lowerH), lowerMat, 5, lowerPos);
      const lowerGlowMat = this._trackMat(fx, this._mat(wingLowerGlowTex, { additive: true, opacity: 0.38 }), 0.38);
      const lowerGlow = this._mesh(lowerSub, new THREE.PlaneGeometry(lowerW * 1.04, lowerH * 1.04), lowerGlowMat, 6, [lowerPos[0], lowerPos[1], lowerPos[2] + 1.5]);
      // upper (sweeping) feathers — rooted at canvas (706, 560) of the 768x640 texture
      const upW = 214, upH = 178.3;
      const upPos = [-((706 - 384) * upW / 768), ((560 - 320) * upH / 640), 0];
      const upperMat = this._trackMat(fx, this._mat(wingUpperTex, { opacity: 1 }), 1);
      const upperMesh = this._mesh(g, new THREE.PlaneGeometry(upW, upH), upperMat, 8, upPos);
      const upperGlowMat = this._trackMat(fx, this._mat(wingUpperGlowTex, { additive: true, opacity: 0.46 }), 0.46);
      const upperGlow = this._mesh(g, new THREE.PlaneGeometry(upW * 1.045, upH * 1.045), upperGlowMat, 9, [upPos[0], upPos[1], upPos[2] + 1.6]);
      return { g, lowerSub, lowerMesh, lowerGlow, upperMesh, upperGlow, lowerMat, lowerGlowMat, upperMat, upperGlowMat, lowerGlowBase: 0.38, upperGlowBase: 0.46 };
    };
    const wingL = makeWing();
    wingL.g.position.set(-18, 20, -2);
    flight.add(wingL.g);
    const wingR = makeWing();
    wingR.g.position.set(18, 20, -2);
    wingR.g.scale.x = -1;
    flight.add(wingR.g);

    // body
    const bodyGeo = new THREE.PlaneGeometry(126, 174);
    const bodyMat = this._trackMat(fx, this._mat(bodyTex, { opacity: 1 }), 1);
    const bodyMesh = this._mesh(flight, bodyGeo, bodyMat, 10, [0, 6, 5]);
    const bodyGlowMat = this._trackMat(fx, this._mat(bodyTex, { additive: true, opacity: 0.2 }), 0.2);
    const bodyGlow = this._mesh(flight, bodyGeo, bodyGlowMat, 11, [0, 6, 6.6]);
    bodyGlow.scale.setScalar(1.005);

    // hot core sprite
    const core = this._sprite(fx, flight, { color: 0xfff0b0, size: 104, pos: [0, 0, 12], opacity: 0.5, order: 12 });

    // head
    const headGeo = new THREE.PlaneGeometry(162, 121.5);
    const headMat = this._trackMat(fx, this._mat(headTex, { opacity: 1 }), 1);
    const headMesh = this._mesh(flight, headGeo, headMat, 13, [10, 85, 12]);
    const eyeGlow = this._sprite(fx, flight, { color: 0xffdc5a, size: 44, pos: [10 + 22, 84.5, 19], opacity: 0.82, order: 14 });

    // ember trail (root-local points, computed along flight path with lag)
    const trailCount = 88;
    const trail = this._points(fx, root, trailCount, { size: 64, opacity: 0.98, order: 12, depthTest: false });
    const trailSeeds = [];
    const trailPal = [[1, 0.9, 0.62], [1, 0.75, 0.32], [1, 0.58, 0.2], [0.98, 0.42, 0.14], [1, 0.95, 0.78]];
    for (let i = 0; i < trailCount; i++) {
      trailSeeds.push({
        phase: rng(), speed: 0.75 + rng() * 0.55,
        side: (rng() - 0.5) * 2, up: (rng() - 0.5) * 2, rise: 32 + rng() * 86,
        drift: (rng() - 0.5) * 90, col: trailPal[(rng() * trailPal.length) | 0], bright: 0.6 + rng() * 0.4,
      });
    }

    const fwdX = Math.sin(angle), fwdZ = Math.cos(angle);
    const flyZAt = (tt) => 118 + 180 * easeOutCubic(clamp(tt * 1.08, 0, 1));
    let burst1 = false, burst2 = false, burstT = 0;

    fx.update = (age, t, dt) => {
      const fade = fadeTail(t, 0.65);
      const appear = smooth(age / 0.075);
      const beat = clamp(age / Math.max(0.16, dur * 0.26), 0, 1);
      const pop = 0.78 + 0.3 * easeOutBack(beat, 1.5);
      const grow = 1 + 0.07 * (1 - fade);
      const tFly = clamp(age / dur, 0, 1);
      const flyZ = flyZAt(tFly);
      const bobX = Math.sin(age * 4.2) * 6;
      const bobY = 168 + Math.sin(age * 6.4) * 7 + 8 * Math.sin(Math.PI * clamp(age / (dur * 1.05), 0, 1));
      flight.position.set(bobX, bobY, flyZ);
      flight.scale.setScalar(pop * grow);
      flight.rotation.z = Math.sin(age * 3.6) * 0.025;
      flight.rotation.x = 0.035 * Math.sin(age * 5.2 + 0.6);

      // halo
      halo.rotation.z = age * 0.55;
      halo.scale.setScalar(1 + 0.035 * Math.sin(age * 8.5));
      haloMat.userData.fxBase = 0.62 + 0.13 * Math.sin(age * 9.5 + 0.4);

      // wings flap
      const flap = Math.sin(age * 11.4 + 0.35);
      const flapLag = Math.sin(age * 11.4 - 0.5);
      wingL.g.rotation.z = -0.11 - 0.24 * flap;
      wingR.g.rotation.z = 0.11 + 0.24 * flap;
      wingL.g.rotation.x = -0.08 + 0.08 * flap;
      wingR.g.rotation.x = -0.08 + 0.08 * flap;
      wingL.lowerSub.rotation.z = -0.07 + 0.15 * flapLag;
      wingR.lowerSub.rotation.z = -0.07 + 0.15 * flapLag;
      const glowPulse = 0.85 + 0.15 * Math.sin(age * 13 + 0.8);
      wingL.upperGlowMat.userData.fxBase = wingL.upperGlowBase * glowPulse;
      wingR.upperGlowMat.userData.fxBase = wingR.upperGlowBase * glowPulse;
      wingL.lowerGlowMat.userData.fxBase = wingL.lowerGlowBase * (0.8 + 0.2 * Math.sin(age * 13 - 0.4));
      wingR.lowerGlowMat.userData.fxBase = wingR.lowerGlowBase * (0.8 + 0.2 * Math.sin(age * 13 - 0.4));

      // tail sway
      tailGroup.rotation.z = Math.sin(age * 4.8 + 0.5) * 0.05;
      tailGroup.rotation.x = 0.05 * Math.sin(age * 5.6);
      for (const tl of tails) {
        const i = tl.idx;
        tl.mesh.rotation.z = tl.def.z + Math.sin(age * 9.2 + i * 1.25 + 0.4) * 0.075 * (1 + 0.25 * Math.abs(i - 2));
        tl.mesh.rotation.x = tl.def.sweep + Math.sin(age * 8.4 + i * 0.9) * 0.055;
      }

      // body / head / core pulses
      const pulse = 1 + 0.025 * Math.sin(age * 15);
      bodyMesh.scale.set(pulse, 1 + 0.03 * Math.sin(age * 15 + 0.4), 1);
      bodyGlow.scale.set(pulse * 1.005, (1 + 0.03 * Math.sin(age * 15 + 0.4)) * 1.005, 1);
      bodyGlowMat.userData.fxBase = 0.15 + 0.1 * (0.5 + 0.5 * Math.sin(age * 14 + 0.3));
      const cs = 96 + 16 * Math.sin(age * 15.5);
      core.scale.set(cs, cs, 1);
      core.material.userData.fxBase = 0.42 + 0.16 * Math.sin(age * 15.5 + 0.5);
      headMesh.rotation.z = Math.sin(age * 7.6) * 0.035;
      eyeGlow.material.userData.fxBase = 0.72 + 0.24 * Math.sin(age * 24);

      // ground light follows + spawn ring expands
      groundGlow.position.set(bobX * 0.7, 2.2, 128 + (flyZ - 120) * 0.86);
      groundGlow.scale.setScalar(0.9 + 0.2 * appear + 0.08 * Math.sin(age * 12));
      groundGlow.material.userData.fxBase = (0.34 + 0.08 * Math.sin(age * 12)) * (0.55 + 0.45 * fade);
      const sr = clamp(age / (dur * 0.78), 0, 1);
      const sSize = lerp(180, 860, easeOutCubic(sr));
      spawnRing.scale.set(sSize, sSize, 1);
      spawnRing.position.set(0, 3.4, 120 + 130 * easeOutCubic(sr));
      spawnRing.rotation.z = 0.4 + sr * 1.6;
      spawnRingMat.userData.fxBase = Math.pow(1 - sr, 1.25) * 0.9;
      spawnRing.visible = sr < 1;

      // ember trail
      const pa = trail.pos, pc = trail.col;
      for (let i = 0; i < trailCount; i++) {
        const p = trailSeeds[i];
        const tp = (age * p.speed + p.phase) % 1;
        const birth = age - tp / p.speed;
        if (birth < -0.02) {
          pc[i * 3] = 0; pc[i * 3 + 1] = 0; pc[i * 3 + 2] = 0;
          pa[i * 3] = 0; pa[i * 3 + 1] = -100; pa[i * 3 + 2] = 0;
          continue;
        }
        const tb = clamp(birth / dur, 0, 1);
        const fz = flyZAt(tb) - 8 - tp * 86;
        const spread = 272 + tp * 120;
        pa[i * 3] = p.side * spread * (0.55 + 0.45 * Math.sqrt(tp)) + p.drift * tp;
        pa[i * 3 + 1] = 172 + p.up * (52 + 46 * tp) + (p.rise * 0.55 - 28) * tp;
        pa[i * 3 + 2] = fz - 6 + p.side * 18;
        const b = Math.min(1.2, Math.pow(1 - tp, 0.72) * smooth(Math.min(1, (age - birth) / 0.03)) * p.bright * 1.15);
        pc[i * 3] = p.col[0] * b; pc[i * 3 + 1] = p.col[1] * b; pc[i * 3 + 2] = p.col[2] * b;
      }
      trail.geo.attributes.position.needsUpdate = true;
      trail.geo.attributes.color.needsUpdate = true;

      this._applyFade(fx, fade * appear);

      if (!burst1) {
        burst1 = true;
        this._burst(x + fwdX * 120, 30, z + fwdZ * 120, { count: 22, color: 0xffb43a, colors: [0xfff2b8, 0xffc247, 0xff7a1c], speed: 290, spread: 1, size: 12, life: 0.65, gravity: -50, up: 0.45 });
      }
      burstT += dt;
      if (!burst2 && age >= dur * 0.32) {
        burst2 = true;
        const lz = flyZ;
        this._burst(x + fwdX * lz, 172, z + fwdZ * lz, { count: 16, color: 0xffd35a, colors: [0xfff6d0, 0xffc84a, 0xff8a20], speed: 200, spread: 1, size: 10, life: 0.45, gravity: -20, up: 0.4 });
      }
    };
    return fx;
  }

  // =========================================================================
  // BARUNA — Tsunami
  // =========================================================================
  tsunami({ x = 0, z = 0, angle = 0, len = 640, width = 260, life = 0.8, reverse = false } = {}) {
    if (this._disposed) return;
    const dur = Math.max(0.12, +life || 0.8);
    const L = Math.max(140, +len || 640);
    const Wd = Math.max(90, +width || 260);
    const dir = angle + (reverse ? Math.PI : 0);
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    root.rotation.y = dir;
    const fx = this._birth(root, dur, 0, null);
    const glowMap = glowTexture();
    const foamSoftTex = this._getTex('foamSoft', (ctx, w, h) => paintFoamBlob(ctx, w, h, 9911), 256, 256);
    const wakeTex = this._getTex('waveWake', paintWaveWake, 768, 512);
    const rng = mulberry32(((Math.round(x) * 41 + Math.round(z) * 67 + Math.round(L) + 3) | 0) >>> 0);

    const travel = new THREE.Group();
    root.add(travel);
    const hs = 0.9 + 0.1 * (Wd / 260);

    // ground light pool + oval wake sheet
    const pool = this._mesh(travel, new THREE.PlaneGeometry(1500, 1500),
      this._trackMat(fx, this._mat(glowMap, { color: 0x35bfff, additive: true, opacity: 0.3 }), 0.3), 1, [0, 2.0, -80], [-Math.PI / 2, 0, 0]);
    const wakeClone = wakeTex.clone();
    wakeClone.wrapS = THREE.ClampToEdgeWrapping; wakeClone.wrapT = THREE.RepeatWrapping;
    wakeClone.needsUpdate = true;
    fx.textures.push(wakeClone);
    const wakeMat = this._trackMat(fx, this._mat(wakeClone, { color: 0xbfefff, additive: true, opacity: 0.52 }), 0.52);
    const wakeW = Wd * 1.82;
    const wake = this._mesh(travel, new THREE.PlaneGeometry(wakeW, 600), wakeMat, 2, [0, 3.2, -190], [-Math.PI / 2, 0, 0]);

    // four staggered painted wave walls (back → front); each has deep/cyan/bright palette, foam claws & curling hooks
    const palBright = { top: '#d8fcff', glow: '#8feeff', mid: '#2fc6f2', midDeep: '#1592de', deep: '#0b60ba', foam: '#ffffff' };
    const palCyan = { top: '#bdf5ff', glow: '#65dbfb', mid: '#1eacec', midDeep: '#1079cf', deep: '#0a4fa6', foam: '#f2feff' };
    const palDeep = { top: '#93dcff', glow: '#4bb8f4', mid: '#1b7cd8', midDeep: '#1156b0', deep: '#0b3b8c', foam: '#e0f7ff' };
    const wallDefs = [
      { name: 'back', x: 96, z: -252, wMul: 1.46, h: 380, order: 3, op: 0.96, glowOp: 0.46, sparkOp: 0.58, pal: palDeep,
        cfg: { W: 1024, H: 768, baseY: 464, seed: 11, wobble: 10, peaks: [{ x: 596, amp: 198, w: 205, S: 104, dir: -1 }] }, crescent: 0.16, leanTop: 0.08 },
      { name: 'left', x: -168, z: -136, wMul: 1.18, h: 332, order: 4, op: 0.98, glowOp: 0.5, sparkOp: 0.62, pal: palCyan,
        cfg: { W: 1024, H: 768, baseY: 452, seed: 23, wobble: 9, peaks: [{ x: 332, amp: 212, w: 175, S: 120, dir: 1 }, { x: 742, amp: 142, w: 150, S: 82, dir: 1 }] }, crescent: 0.17, leanTop: 0.09 },
      { name: 'main', x: -8, z: -8, wMul: 1.62, h: 438, order: 5, op: 1.0, glowOp: 0.56, sparkOp: 0.7, pal: palBright,
        cfg: { W: 1024, H: 768, baseY: 438, seed: 37, wobble: 10, peaks: [{ x: 400, amp: 238, w: 182, S: 138, dir: 1 }, { x: 772, amp: 168, w: 154, S: 96, dir: 1 }] }, crescent: 0.15, leanTop: 0.1 },
      { name: 'front', x: 174, z: 92, wMul: 1.02, h: 258, order: 6, op: 0.98, glowOp: 0.46, sparkOp: 0.56, pal: palCyan,
        cfg: { W: 1024, H: 768, baseY: 470, seed: 51, wobble: 8, peaks: [{ x: 566, amp: 176, w: 170, S: 94, dir: 1 }] }, crescent: 0.22, leanTop: 0.11 },
    ];
    const walls = [];
    for (let wi = 0; wi < wallDefs.length; wi++) {
      const wd = wallDefs[wi];
      if (!wd.cfg.pal) wd.cfg.pal = wd.pal;
      const worldW = Wd * wd.wMul, worldH = wd.h * hs;
      const opt = { crescent: wd.crescent, leanTop: wd.leanTop };
      const geo = makeWaveWallGeometry(worldW, worldH, { ...opt, segX: 30 });
      const artTex = this._getTex('waveArt_' + wd.name, (ctx, w, h) => paintWaveWallBase(ctx, w, h, wd.cfg), 1024, 768);
      const glowTex = this._getTex('waveGlow_' + wd.name, (ctx, w, h) => paintWaveWallGlow(ctx, w, h, wd.cfg), 1024, 768);
      const grp = new THREE.Group();
      grp.position.set(wd.x, 0, wd.z);
      travel.add(grp);
      // soft additive halo behind the silhouette
      const haloMat = this._trackMat(fx, this._mat(glowTex, { color: 0x9feaff, additive: true, opacity: wd.glowOp, side: THREE.DoubleSide }), wd.glowOp);
      const halo = this._mesh(grp, geo, haloMat, wd.order - 0.15, [0, -5, -6]);
      halo.scale.set(1.035, 1.03, 1);
      // crisp normal-blended water art
      const hullMat = this._trackMat(fx, this._mat(artTex, { opacity: wd.op, side: THREE.DoubleSide }), wd.op);
      this._mesh(grp, geo, hullMat, wd.order, [0, 0, 0]);
      // additive foam / sparkle overlay
      const sparkMat = this._trackMat(fx, this._mat(glowTex, { color: 0xf0feff, additive: true, opacity: wd.sparkOp, side: THREE.DoubleSide }), wd.sparkOp);
      this._mesh(grp, geo, sparkMat, wd.order + 0.2, [0, 0, 4]);
      walls.push({ grp, wd, cfg: wd.cfg, opt, worldW, worldH, hullMat, haloMat, sparkMat, baseX: wd.x, baseZ: wd.z, phase: wi * 1.63, op: wd.op, glowOp: wd.glowOp, sparkOp: wd.sparkOp });
    }

    // foam clouds hovering at the curling crests
    const foamClouds = [];
    const addCloud = (wall, u, canvasY, baseSize) => {
      const p = waveWallLocal(wall.worldW, wall.worldH, wall.opt, u, canvasY);
      const sp = this._sprite(fx, wall.grp, { map: foamSoftTex, color: 0xf4feff, size: 150, pos: [p.x, p.y + 10, p.z + 14], opacity: 0.62, order: 8, depthTest: false });
      foamClouds.push({ sp, baseX: p.x, baseY: p.y + 10, baseZ: p.z + 14, baseSize, phase: rng() * 6, op: 0.46 + rng() * 0.18 });
    };
    for (const wi of [2, 1, 3]) {
      const wall = walls[wi];
      for (const peak of wall.cfg.peaks) {
        const u = peak.x / 1024;
        const cy = Math.max(26, waveWallTopY(peak.x, wall.cfg) - peak.S * 0.42);
        addCloud(wall, u, cy, 118 + rng() * 52 + (wi === 2 ? 26 : 0));
      }
    }
    addCloud(walls[2], 0.61, waveWallTopY(0.61 * 1024, walls[2].cfg) - 8, 104 + rng() * 34);

    // crest spray points (mist & droplets kicked off the hooks)
    const sprayCount = 44;
    const spray = this._points(fx, travel, sprayCount, { map: foamSoftTex, size: 48, opacity: 0.9, order: 9, depthTest: false });
    const spraySeeds = [];
    for (let i = 0; i < sprayCount; i++) {
      const wallIdx = i < 10 ? 1 : i < 32 ? 2 : 3;
      const wall = walls[wallIdx];
      const u = 0.07 + rng() * 0.86;
      const px = u * 1024;
      const cy = Math.max(22, waveWallTopY(px, wall.cfg) - rng() * 24 - 4);
      const p = waveWallLocal(wall.worldW, wall.worldH, wall.opt, u, cy);
      spraySeeds.push({
        wall, bx: p.x + wall.baseX, by: p.y + 8, bz: p.z + wall.baseZ + 12,
        speed: 0.7 + rng() * 0.9, phase: rng(), rise: 26 + rng() * 68,
        driftX: (rng() - 0.5) * 48, fwd: 16 + rng() * 58, tint: 0.82 + rng() * 0.18,
      });
    }

    const fwdX = Math.sin(dir), fwdZ = Math.cos(dir);
    const travelStart = 50;
    let burst1 = false, burst2 = false, burst3 = false;

    fx.update = (age, t, dt) => {
      const fade = fadeTail(t, 0.65);
      const appear = smooth(age / Math.max(0.05, dur * 0.1));
      const growT = clamp(age / (dur * 0.28), 0, 1);
      const grow = easeOutBack(growT, 1.15);
      const growX = 0.72 + 0.28 * clamp(grow, 0, 1.06);
      const growY = 0.36 + 0.66 * clamp(grow, 0, 1.06);
      const p = clamp(age / dur, 0, 1);
      const travelT = Math.pow(p, 0.95);
      const zNow = travelStart + (L - travelStart) * travelT;
      travel.position.set(0, 0, zNow);
      travel.scale.set(growX * (1 + 0.03 * (1 - fade)), growY * (1 + 0.04 * (1 - fade)), 1);

      // each wall surges, rolls and breathes at its own rhythm
      for (const w of walls) {
        const ph = w.phase;
        w.grp.position.z = w.baseZ + Math.sin(age * 9.5 + ph) * 10 + Math.sin(age * 5.1 + ph * 2) * 5;
        w.grp.position.x = w.baseX + Math.sin(age * 7.2 + ph) * 8;
        w.grp.scale.y = 1 + 0.035 * Math.sin(age * 10.4 + ph);
        w.grp.rotation.z = 0.012 * Math.sin(age * 5.6 + ph * 1.1);
        w.hullMat.userData.fxBase = w.op * (0.95 + 0.05 * Math.sin(age * 12 + ph));
        w.haloMat.userData.fxBase = w.glowOp * (0.82 + 0.2 * Math.sin(age * 13 + ph + 0.4));
        w.sparkMat.userData.fxBase = w.sparkOp * (0.8 + 0.22 * Math.sin(age * 14 + ph + 0.8));
      }
      // wake + pool
      wakeClone.offset.y = (age * 1.65) % 1;
      wake.position.z = -190 + Math.sin(age * 7.5) * 12;
      wakeMat.userData.fxBase = 0.44 + 0.1 * Math.sin(age * 10);
      pool.position.z = -80 + Math.sin(age * 6.5) * 8;
      pool.material.userData.fxBase = (0.22 + 0.08 * Math.sin(age * 11)) * (0.6 + 0.4 * fade);

      // foam clouds
      for (const c of foamClouds) {
        c.sp.position.set(c.baseX + Math.sin(age * 7 + c.phase) * 13, c.baseY + Math.sin(age * 11 + c.phase) * 11 + 4, c.baseZ + 8 + Math.cos(age * 8 + c.phase) * 8);
        const sz = c.baseSize * (1 + 0.12 * Math.sin(age * 12 + c.phase));
        c.sp.scale.set(sz, sz * 0.78, 1);
        c.sp.material.userData.fxBase = c.op * (0.82 + 0.18 * Math.sin(age * 13 + c.phase * 1.3));
      }

      // spray points
      const pa = spray.pos, pc = spray.col;
      for (let i = 0; i < sprayCount; i++) {
        const s = spraySeeds[i];
        const cyc = (age * s.speed + s.phase) % 1;
        pa[i * 3] = s.bx + s.driftX * cyc + Math.sin(age * 5 + s.phase * 9) * 6;
        pa[i * 3 + 1] = s.by + cyc * s.rise - 22 * cyc * cyc;
        pa[i * 3 + 2] = s.bz + s.fwd * cyc;
        const b = Math.pow(1 - cyc, 1.05) * s.tint * (0.62 + 0.38 * Math.sin(Math.PI * clamp(cyc * 1.1, 0, 1)));
        pc[i * 3] = 0.9 * b; pc[i * 3 + 1] = 0.97 * b; pc[i * 3 + 2] = 1.0 * b;
      }
      spray.geo.attributes.position.needsUpdate = true;
      spray.geo.attributes.color.needsUpdate = true;

      this._applyFade(fx, fade * appear);

      // optional spray bursts at the moving crest
      const crestWX = x + fwdX * (zNow - 20), crestWZ = z + fwdZ * (zNow - 20);
      if (!burst1) {
        burst1 = true;
        this._burst(crestWX, 90, crestWZ, { count: 24, color: 0xbff4ff, colors: [0xffffff, 0xc8f6ff, 0x7fe2ff], speed: 300, spread: 1, size: 12, life: 0.6, gravity: 40, up: 0.5 });
      }
      if (!burst2 && age >= dur * 0.28) {
        burst2 = true;
        this._burst(crestWX, 250, crestWZ, { count: 20, color: 0xd8fbff, colors: [0xffffff, 0xbff2ff], speed: 260, spread: 1, size: 11, life: 0.5, gravity: 50, up: 0.4 });
      }
      if (!burst3 && age >= dur * 0.52) {
        burst3 = true;
        this._burst(crestWX, 200, crestWZ, { count: 16, color: 0xbff4ff, colors: [0xffffff, 0xaeeeff], speed: 240, spread: 1, size: 10, life: 0.45, gravity: 60, up: 0.4 });
      }
    };
    return fx;
  }

  // =========================================================================
  // BARUNA — Sky Lightning
  // =========================================================================
  lightning({ x = 0, z = 0, life = 0.42, delay = 0, seed = 1, color = 0xbff8ff } = {}) {
    if (this._disposed) return;
    const dur = Math.max(0.12, +life || 0.42);
    const dly = Math.max(0, +delay || 0);
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    const fx = this._birth(root, dur, dly, null);
    const baseColor = new THREE.Color(color);
    const glowMap = glowTexture();
    const groundTex = this._getTex('lightningGround', paintLightningGround, 512, 512);
    const rngSeed = (Math.round(seed * 7919 + x * 3 + z * 5) | 0) >>> 0;

    // ground flash disc + wide glow pool
    const poolMat = this._trackMat(fx, this._mat(glowMap, { color: baseColor.getHex(), additive: true, opacity: 0.38 }), 0.38);
    const pool = this._mesh(root, new THREE.PlaneGeometry(860, 860), poolMat, 5, [0, 2.3, 0], [-Math.PI / 2, 0, 0]);
    const discMat = this._trackMat(fx, this._mat(groundTex, { color: baseColor.getHex(), additive: true, opacity: 0.95 }), 0.95);
    const disc = this._mesh(root, new THREE.PlaneGeometry(430, 430), discMat, 8, [0, 3.2, 0], [-Math.PI / 2, 0, 0]);

    // glow sprites (impact bloom + mid-air bloom)
    const impactGlow = this._sprite(fx, root, { color: 0xffffff, size: 280, pos: [0, 52, 10], opacity: 0.85, order: 15 });
    const impactGlow2 = this._sprite(fx, root, { color: baseColor.getHex(), size: 520, pos: [0, 150, 0], opacity: 0.42, order: 14 });
    const midGlow = this._sprite(fx, root, { color: baseColor.getHex(), size: 200, pos: [70, 420, 40], opacity: 0.5, order: 14 });

    // radial sparks (Points, reset per strike)
    const sparkCount = 48;
    const sparks = this._points(fx, root, sparkCount, { size: 28, opacity: 0.95, order: 16, depthTest: false });
    const sparkSeeds = [];
    const srng = mulberry32(rngSeed ^ 0x9e3779b9);
    for (let i = 0; i < sparkCount; i++) {
      const a = srng() * TAU;
      const sp = 150 + srng() * 420;
      sparkSeeds.push({
        vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 60 + srng() * 320,
        col: srng() > 0.5 ? [1, 1, 1] : srng() > 0.4 ? [0.72, 0.95, 1] : [0.5, 0.86, 1],
        bright: 0.55 + srng() * 0.45, delay: srng() * 0.018,
      });
    }

    // bolt variants (built lazily, one visible at a time)
    const variants = [null, null, null];
    const topOffsets = [
      [132, 70], [-118, 84], [102, 118],
    ];
    const topPoints = topOffsets.map(([ox, oz]) => new THREE.Vector3(ox, 702 + (rngSeed % 23), oz));
    const bottomPoint = new THREE.Vector3(0, 0, 0);

    const buildVariant = (vi) => {
      if (variants[vi]) return variants[vi];
      const rng = mulberry32((rngSeed + vi * 977 + 13) >>> 0);
      const grp = new THREE.Group();
      grp.visible = false;
      grp.renderOrder = 12;
      root.add(grp);
      const matBase = this._trackMat(fx, this._mat(null, { color: 0x0b4f93, additive: false, opacity: 0.62 }), 0.62);
      const matHalo = this._trackMat(fx, this._mat(null, { color: baseColor.clone().multiplyScalar(0.9).getHex(), additive: true, opacity: 0.62 }), 0.62);
      const matMid = this._trackMat(fx, this._mat(null, { color: baseColor.getHex(), additive: true, opacity: 0.9 }), 0.9);
      const matCore = this._trackMat(fx, this._mat(null, { color: 0xffffff, additive: true, opacity: 1 }), 1);
      const matBranchHalo = this._trackMat(fx, this._mat(null, { color: baseColor.getHex(), additive: true, opacity: 0.6 }), 0.6);
      const matBranchCore = this._trackMat(fx, this._mat(null, { color: 0xffffff, additive: true, opacity: 0.96 }), 0.96);
      const top = topPoints[vi].clone();
      const mainPts = makeBoltPoints(rng, top, bottomPoint, { steps: 13, amp: 64, endAmp: 0.16 });
      const mainCurve = makeBoltCurve(mainPts);
      const mkTube = (curve, radius, mat, order, tubular = 86, radial = 6) => {
        const geo = new THREE.TubeGeometry(curve, tubular, radius, radial, false);
        const m = this._mesh(grp, geo, mat, order);
        return m;
      };
      // main bolt: deep-blue body + cyan halo + white core
      mkTube(mainCurve, 19, matBase, 11, 96, 6);
      mkTube(mainCurve, 12.5, matHalo, 12, 96, 6);
      mkTube(mainCurve, 5.4, matMid, 13, 96, 6);
      mkTube(mainCurve, 2.6, matCore, 14, 96, 6);
      // bright sprites along the main bolt for bloom
      const bloomPositions = [mainPts[2], mainPts[5], mainPts[8], mainPts[11]];
      const bloomSprites = [];
      for (let i = 0; i < bloomPositions.length; i++) {
        const p = bloomPositions[i];
        const sp = this._sprite(fx, grp, { color: i % 2 ? baseColor.getHex() : 0xffffff, size: i === 2 ? 250 : 185, pos: [p.x, p.y, p.z + 6], opacity: 0.6, order: 13 });
        bloomSprites.push(sp);
      }
      // branches: 4 main forks + occasional sub-fork
      const branchStarts = [2, 4, 6, 8];
      const branchDirs = [[1, 0.5], [-1, 0.45], [0.75, 0.7], [-0.8, -0.5]];
      for (let b = 0; b < 4; b++) {
        const sIdx = branchStarts[b];
        const start = mainPts[sIdx].clone();
        const len = 150 + rng() * 150;
        const d = branchDirs[(b + vi) % 4];
        const dir = new THREE.Vector3(d[0] * (0.7 + rng() * 0.5), 0, d[1] * (0.7 + rng() * 0.5));
        const pts = makeBoltBranch(rng, start, dir, len, 5);
        const curve = makeBoltCurve(pts);
        mkTube(curve, 6.2, matBranchHalo, 12, 32, 5);
        mkTube(curve, 2.2, matBranchCore, 14, 32, 5);
        // fork from branch midpoint
        if (b < 2 || rng() > 0.4) {
          const fStart = pts[2].clone();
          const fd = new THREE.Vector3(-dir.x * 0.8 + (rng() - 0.5) * 0.8, 0, (rng() - 0.3) * 0.9);
          const fPts = makeBoltBranch(rng, fStart, fd, 70 + rng() * 70, 3);
          const fCurve = makeBoltCurve(fPts);
          mkTube(fCurve, 3.4, matBranchHalo, 12, 18, 4);
          mkTube(fCurve, 1.3, matBranchCore, 14, 18, 4);
        }
      }
      const v = { grp, mats: { matBase, matHalo, matMid, matCore, matBranchHalo, matBranchCore }, bloomSprites, mainPts };
      variants[vi] = v;
      return v;
    };

    // strike table (normalized over active life): 3 quick flickers
    const strikes = [
      { a: 0.00, b: 0.385, peak: 1.0, v: 0 },
      { a: 0.46, b: 0.69, peak: 0.86, v: 1 },
      { a: 0.77, b: 0.93, peak: 0.66, v: 2 },
    ];
    let curVariant = -1;
    let lastStrike = -1;
    let lastStrikeAge = 0;
    let sparkT0 = 0;
    const fwd = { x: 0, z: 0 };

    fx.update = (age, t, dt, time, fxRef) => {
      // find active strike
      let strikeIdx = -1, sp = 0;
      for (let i = 0; i < strikes.length; i++) {
        const s = strikes[i];
        if (t >= s.a && t < s.b) { strikeIdx = i; sp = (t - s.a) / (s.b - s.a); break; }
      }
      if (strikeIdx !== -1 && strikeIdx !== lastStrike) {
        lastStrike = strikeIdx;
        lastStrikeAge = age - (t - strikes[strikeIdx].a) * dur;
        sparkT0 = age;
        const vi = strikes[strikeIdx].v;
        if (curVariant !== vi) {
          const v = buildVariant(vi);
          if (curVariant >= 0 && variants[curVariant]) variants[curVariant].grp.visible = false;
          curVariant = vi;
          v.grp.visible = true;
          // reposition mid glow on active bolt
          const bp = v.mainPts[4];
          midGlow.position.set(bp.x, bp.y, bp.z + 8);
        }
      }
      let env = 0;
      if (strikeIdx !== -1) {
        const s = strikes[strikeIdx];
        const attack = smooth(clamp(sp / 0.06, 0, 1));
        const micro = 0.9 + 0.1 * Math.sin(age * 95 + strikeIdx * 2.1);
        const decay = 1 - 0.28 * sp * sp;
        env = s.peak * attack * micro * decay;
      } else if (t >= 0.93) {
        env = 0.1 * Math.max(0, 1 - (t - 0.93) / 0.07);
      }
      const afterglow = strikeIdx === -1 && lastStrike >= 0 && t < 0.93 ? 0.16 : env;
      for (let i = 0; i < 3; i++) if (variants[i]) {
        variants[i].grp.visible = (i === curVariant) && env > 0.03;
      }
      // material brightness
      for (let i = 0; i < 3; i++) {
        const v = variants[i];
        if (!v) continue;
        const on = i === curVariant ? env : 0;
        v.mats.matBase.userData.fxBase = 0.56 * Math.min(1, on * 1.05);
        v.mats.matHalo.userData.fxBase = 0.6 * on;
        v.mats.matMid.userData.fxBase = 0.85 * on;
        v.mats.matCore.userData.fxBase = Math.min(1, on * 1.12);
        v.mats.matBranchHalo.userData.fxBase = 0.55 * Math.pow(on, 1.1);
        v.mats.matBranchCore.userData.fxBase = 0.95 * Math.min(1, on * 1.15);
        for (const spb of v.bloomSprites) {
          spb.material.userData.fxBase = 0.5 * on;
          spb.visible = on > 0.03;
        }
      }
      // ground flash: resets & expands on each strike
      const sinceStrike = strikeIdx !== -1 ? (t - strikes[strikeIdx].a) * dur : 1;
      const sProgress = strikeIdx !== -1 ? sp : 1;
      const gEnv = env > 0 ? env : afterglow;
      const discScale = lerp(0.62, 1.28, easeOutCubic(clamp(sProgress, 0, 1)));
      disc.scale.set(discScale, discScale, 1);
      disc.rotation.z = (lastStrike + 1) * 0.7 + sProgress * 0.35;
      discMat.userData.fxBase = 0.95 * gEnv;
      disc.visible = gEnv > 0.02;
      pool.material.userData.fxBase = 0.4 * gEnv;
      pool.scale.setScalar(0.85 + 0.3 * easeOutCubic(clamp(sProgress, 0, 1)));
      pool.visible = gEnv > 0.02;
      // glow sprites
      const fEnv = strikeIdx !== -1 ? env : afterglow * 0.7;
      impactGlow.material.userData.fxBase = 0.86 * fEnv;
      impactGlow2.material.userData.fxBase = 0.44 * fEnv;
      midGlow.material.userData.fxBase = 0.48 * (strikeIdx !== -1 ? env : 0);
      const igs = 250 + 80 * easeOutCubic(clamp(sProgress, 0, 1));
      impactGlow.scale.set(igs, igs, 1);
      impactGlow2.scale.set(470 + 90 * sProgress, 470 + 90 * sProgress, 1);
      midGlow.visible = strikeIdx !== -1 && env > 0.03;

      // radial sparks since last strike
      const sAge = age - sparkT0;
      const pa = sparks.pos, pc = sparks.col;
      for (let i = 0; i < sparkCount; i++) {
        const s = sparkSeeds[i];
        const tt = Math.max(0, sAge - s.delay);
        const drag = 1 - Math.exp(-tt * 4.2);
        const k = drag / 4.2;
        const px = s.vx * k;
        const pz = s.vz * k;
        const py = 10 + s.vy * k - 280 * tt * tt;
        const fade = clamp(1 - tt / 0.34, 0, 1) * clamp(tt / 0.02, 0, 1);
        const b = s.bright * fade * (strikeIdx !== -1 ? 0.55 + 0.45 * env : 0.15);
        pa[i * 3] = px; pa[i * 3 + 1] = Math.max(3, py); pa[i * 3 + 2] = pz;
        pc[i * 3] = s.col[0] * b; pc[i * 3 + 1] = s.col[1] * b; pc[i * 3 + 2] = s.col[2] * b;
      }
      sparks.geo.attributes.position.needsUpdate = true;
      sparks.geo.attributes.color.needsUpdate = true;
      sparks.mat.userData.fxBase = strikeIdx !== -1 ? 0.95 : 0.35;

      this._applyFade(fxRef, 1);

      if (strikeIdx !== -1 && age - lastStrikeAge < 0.035 && strikeIdx !== fx._burstStrike) {
        fx._burstStrike = strikeIdx;
        this._burst(x, 18, z, { count: 22, color: baseColor.getHex(), colors: [0xffffff, color, 0x66ccff], speed: 380, spread: 1, size: 11, life: 0.38, gravity: 180, up: 0.35 });
      }
    };
    fx._burstStrike = -1;
    return fx;
  }

  // =========================================================================
  // Update / dispose
  // =========================================================================
  update(dt = 0, time = 0) {
    if (this._disposed) return;
    const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    const tm = Number.isFinite(time) ? time : 0;
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.age += step;
      const active = fx.age - fx.delay;
      if (active < 0) { fx.root.visible = false; continue; }
      fx.root.visible = true;
      const t = fx.life > 0 ? active / fx.life : 1;
      if (t >= 1) {
        this.effects.splice(i, 1);
        this._disposeEffect(fx);
        continue;
      }
      fx.update(active, t, step, tm, fx);
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    for (const fx of this.effects) this._disposeEffect(fx);
    this.effects.length = 0;
    for (const tex of this._tex.values()) { try { tex.dispose(); } catch (_) { /* ignore */ } }
    this._tex.clear();
  }
}
