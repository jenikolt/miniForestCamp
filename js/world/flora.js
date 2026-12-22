// miniForestCamp · js/world/flora.js
// Полевая флора заимки «Лесной кордон»: луговые травы, полевые цветы (ромашки,
// лютики, колокольчики, иван-чай, клевер), папоротники, ягодные и лиственные
// кусты, грибы, камыш/рогоз у кромки воды, кувшинки на воде, мшистые камни и кочки.
// Всё процедурно, детерминированно и инстансами (~24 draw calls на модуль).
// Крупные растения не ставятся на isOpenArea и тропы; высота — по groundHeight(x,z);
// лилии и кувшинки лежат на воде y = WORLD.waterY. Группа НЕ добавляется в scene.
import * as THREE from 'three';
import { makeRng, clamp, TAU, instanced, std } from '../core/kit.js';
import {
  WORLD, RIVER, FIRE, BOAT, WOODPILE, TRAIL,
  groundHeight, isOpenArea, distanceToPath, riverDistance,
} from '../core/layout.js';

const SEED = 0x0f10a;
const WATER_Y = WORLD.waterY;
const UP = new THREE.Vector3(0, 1, 0);
const timeU = { value: 0 };

// ---- Цвет: hex -> линейный RGB-массив (vertex color) ----------------------------
function rgb(hex) { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; }
function mix3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

// ---- Сборщик геометрии: неиндексированные треугольники + цвет вершины -----------
function newBuilder() { return { pos: [], col: [] }; }
function tri(b, p0, p1, p2, c0, c1, c2) {
  b.pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
  b.col.push(c0[0], c0[1], c0[2], c1[0], c1[1], c1[2], c2[0], c2[1], c2[2]);
}
function quad(b, p0, p1, p2, p3, c0, c1, c2, c3) {
  tri(b, p0, p1, p2, c0, c1, c2);
  tri(b, p0, p2, p3, c0, c2, c3);
}
const _n = new THREE.Vector3();
function finishGeo(b, upBlend = 0.5) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  g.computeVertexNormals();
  if (upBlend > 0) {
    const n = g.attributes.normal;
    for (let i = 0; i < n.count; i++) {
      _n.set(n.getX(i), n.getY(i), n.getZ(i)).lerp(UP, upBlend).normalize();
      n.setXYZ(i, _n.x, _n.y, _n.z);
    }
  }
  g.computeBoundingSphere();
  return g;
}

// ---- Примитивы растений --------------------------------------------------------
// Тонкий стебель/ветка: призма между двумя точками (без крышек).
function addStem(b, x0, y0, z0, x1, y1, z1, r0, r1, c0, c1, sides = 4) {
  let ux = x1 - x0, uy = y1 - y0, uz = z1 - z0;
  const len = Math.hypot(ux, uy, uz) || 1e-4; ux /= len; uy /= len; uz /= len;
  let ax = 1, ay = 0, az = 0; if (Math.abs(ux) > 0.85) { ax = 0; az = 1; }
  let px = uy * az - uz * ay, py = uz * ax - ux * az, pz = ux * ay - uy * ax;
  const pl = Math.hypot(px, py, pz) || 1; px /= pl; py /= pl; pz /= pl;
  const qx = uy * pz - uz * py, qy = uz * px - ux * pz, qz = ux * py - uy * px;
  const r0s = [], r1s = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU, ca = Math.cos(a), sa = Math.sin(a);
    r0s.push([x0 + (px * ca + qx * sa) * r0, y0 + (py * ca + qy * sa) * r0, z0 + (pz * ca + qz * sa) * r0]);
    r1s.push([x1 + (px * ca + qx * sa) * r1, y1 + (py * ca + qy * sa) * r1, z1 + (pz * ca + qz * sa) * r1]);
  }
  for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; quad(b, r0s[i], r0s[j], r1s[j], r1s[i], c0, c0, c1, c1); }
}
// Изогнутая ланцетная травинка: 3 уровня ширины + острый кончик.
function addBlade(b, x, z, ang, h, lean, w0, cBase, cMid, cTip) {
  const dx = Math.cos(ang), dz = Math.sin(ang), px = -dz, pz = dx;
  const lv = [[0, 0, 1], [h * 0.52, lean * 0.28, 0.82], [h * 0.86, lean * 0.72, 0.46]];
  const cs = [cBase, cMid, cTip], rows = [];
  for (let k = 0; k < 3; k++) {
    const cx = x + dx * lv[k][1], cz = z + dz * lv[k][1], ww = w0 * lv[k][2];
    rows.push([[cx + px * ww, lv[k][0], cz + pz * ww], [cx - px * ww, lv[k][0], cz - pz * ww], cs[k]]);
  }
  for (let k = 0; k < 2; k++) quad(b, rows[k][0], rows[k][1], rows[k + 1][1], rows[k + 1][0], rows[k][2], rows[k][2], rows[k + 1][2], rows[k + 1][2]);
  tri(b, rows[2][0], rows[2][1], [x + dx * lean, h, z + dz * lean], rows[2][2], rows[2][2], cTip);
}
// Лепесток: ромбовидная пластинка от центра наружу с подъёмом.
function addPetal(b, cx, cy, cz, ang, len, wid, rise, c0, c1) {
  const dx = Math.cos(ang), dz = Math.sin(ang), px = -dz, pz = dx;
  const x0 = cx + dx * 0.008, z0 = cz + dz * 0.008, xm = cx + dx * len * 0.52, zm = cz + dz * len * 0.52;
  const y0 = cy, ym = cy + rise * 0.55, yt = cy + rise, w0 = wid * 0.4;
  const a = [x0 + px * w0, y0, z0 + pz * w0], bb = [x0 - px * w0, y0, z0 - pz * w0];
  const c = [xm - px * wid, ym, zm - pz * wid], d = [xm + px * wid, ym, zm + pz * wid];
  quad(b, a, bb, c, d, c0, c0, c0, c0);
  tri(b, d, c, [cx + dx * len, yt, cz + dz * len], c0, c0, c1);
}
// Лист/лепесток-ромб с наклоном: база -> два плеча -> кончик.
function addLeaf(b, x, y, z, ang, elev, len, wid, c0, c1) {
  const ce = Math.cos(elev), se = Math.sin(elev), dx = Math.cos(ang) * ce, dz = Math.sin(ang) * ce;
  const px = -Math.sin(ang), pz = Math.cos(ang);
  const mx = x + dx * len * 0.48, my = y + se * len * 0.48, mz = z + dz * len * 0.48;
  quad(b, [x, y, z], [mx + px * wid, my, mz + pz * wid], [x + dx * len, y + se * len, z + dz * len],
    [mx - px * wid, my, mz - pz * wid], c0, c0, c1, c0);
}
function addDome(b, x, y, z, r, h, c0, c1, sides = 6) {
  const ring = [];
  for (let i = 0; i < sides; i++) { const a = (i / sides) * TAU; ring.push([x + Math.cos(a) * r, y, z + Math.sin(a) * r]); }
  const top = [x, y + h, z];
  for (let i = 0; i < sides; i++) tri(b, ring[i], ring[(i + 1) % sides], top, c0, c0, c1);
}
function addBall(b, x, y, z, r, c0, c1, sides = 6) {
  const ring = [];
  for (let i = 0; i < sides; i++) { const a = (i / sides) * TAU; ring.push([x + Math.cos(a) * r, y, z + Math.sin(a) * r]); }
  const top = [x, y + r * 0.85, z], bot = [x, y - r * 0.8, z];
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    tri(b, ring[i], ring[j], top, c0, c0, c1);
    tri(b, ring[j], ring[i], bot, c0, c0, c0);
  }
}
// Колокольчик: раскрытая книзу чашечка из 5 лопастей.
function addBell(b, x, y, z, s, cTop, cMid, cTip) {
  const sides = 5, top = [], mid = [], tip = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU, ca = Math.cos(a), sa = Math.sin(a);
    top.push([x + ca * 0.012 * s, y, z + sa * 0.012 * s]);
    mid.push([x + ca * 0.044 * s, y - 0.05 * s, z + sa * 0.044 * s]);
    tip.push([x + ca * 0.058 * s, y - 0.078 * s, z + sa * 0.058 * s]);
  }
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    quad(b, top[i], top[j], mid[j], mid[i], cTop, cTop, cMid, cMid);
    tri(b, mid[i], mid[j], tip[i], cMid, cMid, cTip);
    tri(b, mid[j], tip[j], tip[i], cMid, cTip, cTip);
  }
}
// Шляпка гриба: купол из 3 колец + пластинки-подкладка снизу.
function addCap(b, x, y, z, r, h, cRim, cTop, cUnder, sides = 8) {
  const rings = [];
  for (let k = 0; k <= 3; k++) {
    const t = (k / 3) * 0.9, rr = r * Math.sqrt(Math.max(0, 1 - t * t)), yy = y + h * t, col = mix3(cRim, cTop, t), pts = [];
    for (let i = 0; i < sides; i++) { const a = (i / sides) * TAU; pts.push([x + Math.cos(a) * rr, yy, z + Math.sin(a) * rr]); }
    rings.push({ pts, col });
  }
  for (let k = 0; k < 3; k++) for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    quad(b, rings[k].pts[i], rings[k].pts[j], rings[k + 1].pts[j], rings[k + 1].pts[i], rings[k].col, rings[k].col, rings[k + 1].col, rings[k + 1].col);
  }
  const top = [x, y + h, z], inner = [], under = [x, y - 0.012, z];
  for (let i = 0; i < sides; i++) { const a = (i / sides) * TAU; inner.push([x + Math.cos(a) * r * 0.34, y - 0.004, z + Math.sin(a) * r * 0.34]); }
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    tri(b, rings[3].pts[i], rings[3].pts[j], top, rings[3].col, rings[3].col, cTop);
    tri(b, rings[0].pts[i], rings[0].pts[j], inner[j], cUnder, cUnder, cUnder);
    tri(b, rings[0].pts[i], inner[j], inner[i], cUnder, cUnder, cUnder);
    tri(b, inner[i], inner[j], under, cUnder, cUnder, cUnder);
  }
}
// Продолговатая головка рогоза с округлыми торцами.
function addCapsule(b, x, y, z, r, len, c0, c1, sides = 6) {
  const ys = [0, 0.12, 0.88, 1], rs = [0.55, 1, 1, 0.55], rings = [];
  for (let k = 0; k < 4; k++) {
    const col = mix3(c0, c1, ys[k]), pts = [];
    for (let i = 0; i < sides; i++) { const a = (i / sides) * TAU; pts.push([x + Math.cos(a) * r * rs[k], y + len * ys[k], z + Math.sin(a) * r * rs[k]]); }
    rings.push({ pts, col });
  }
  for (let k = 0; k < 3; k++) for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    quad(b, rings[k].pts[i], rings[k].pts[j], rings[k + 1].pts[j], rings[k + 1].pts[i], rings[k].col, rings[k].col, rings[k + 1].col, rings[k + 1].col);
  }
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    tri(b, rings[0].pts[i], rings[0].pts[j], [x, y - r * 0.45, z], c0, c0, c0);
    tri(b, rings[3].pts[i], rings[3].pts[j], [x, y + len + r * 0.45, z], c1, c1, c1);
  }
}

// ---- Прототипы растений (все — vertex-colored BufferGeometry) -------------------
function buildGrassGeo(seed, blades, height) {
  const rng = makeRng(seed), b = newBuilder();
  const b0 = rgb('#3d5323'), b1 = rgb('#5a6c2d'), m0 = rgb('#637a33'), m1 = rgb('#82943f'), t0 = rgb('#94a24c'), t1 = rgb('#c0bf70');
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * TAU + rng.jitter(0.5), r = rng.range(0.01, 0.075), t = rng.next();
    addBlade(b, Math.cos(a) * r, Math.sin(a) * r, a + rng.jitter(0.8), height * rng.range(0.62, 1.12), rng.range(0.05, 0.2), rng.range(0.011, 0.021),
      mix3(b0, b1, t), mix3(m0, m1, t), mix3(t0, t1, t));
  }
  return finishGeo(b, 0.62);
}

function buildDaisyGeo(seed) {
  const rng = makeRng(seed), b = newBuilder();
  const st0 = rgb('#42592a'), st1 = rgb('#6a8038'), lf0 = rgb('#4c682e'), lf1 = rgb('#7b913f');
  const wh = rgb('#f2eddb'), wt = rgb('#fffdf1'), gd0 = rgb('#c98d22'), gd1 = rgb('#f2c84c');
  const h = rng.range(0.27, 0.34), lx = rng.jitter(0.05), lz = rng.jitter(0.05);
  addStem(b, 0, 0, 0, lx, h, lz, 0.011, 0.007, st0, st1, 4);
  for (let i = 0; i < 3; i++) addLeaf(b, 0, 0.015, 0, rng.next() * TAU, rng.range(0.25, 0.55), rng.range(0.1, 0.16), rng.range(0.022, 0.036), lf0, lf1);
  for (let ring = 0; ring < 2; ring++) {
    const n = ring ? 7 : 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + ring * 0.38 + rng.jitter(0.1);
      addPetal(b, lx, h + 0.004, lz, a, rng.range(0.088, 0.112) * (ring ? 0.82 : 1), rng.range(0.022, 0.03), rng.range(0.008, 0.026), wh, wt);
    }
  }
  addDome(b, lx, h + 0.012, lz, 0.03, 0.028, gd0, gd1, 7);
  return finishGeo(b, 0.55);
}

function buildButtercupGeo(seed) {
  const rng = makeRng(seed), b = newBuilder();
  const st0 = rgb('#4a632b'), st1 = rgb('#7a8d3f'), lf0 = rgb('#567234'), lf1 = rgb('#8a9c48');
  const p0 = rgb('#e8b52c'), p1 = rgb('#f8dd63'), core = rgb('#b97f1f');
  const h = rng.range(0.2, 0.28), lx = rng.jitter(0.045), lz = rng.jitter(0.045);
  addStem(b, 0, 0, 0, lx, h, lz, 0.009, 0.006, st0, st1, 4);
  for (let i = 0; i < 2; i++) addLeaf(b, 0, 0.015, 0, rng.next() * TAU, rng.range(0.2, 0.5), rng.range(0.08, 0.13), rng.range(0.022, 0.034), lf0, lf1);
  for (let i = 0; i < 5; i++) addPetal(b, lx, h + 0.004, lz, (i / 5) * TAU + rng.jitter(0.15), rng.range(0.05, 0.064), rng.range(0.026, 0.034), rng.range(0.018, 0.03), p0, p1);
  addDome(b, lx, h + 0.01, lz, 0.016, 0.016, core, rgb('#e0aa32'), 6);
  // маленький бутон на боковом стебельке
  const bx = lx + rng.range(0.07, 0.12) * rng.sign(), bz = lz + rng.jitter(0.06), bh = h * rng.range(0.55, 0.7);
  addStem(b, 0.01, 0, 0, bx, bh, bz, 0.007, 0.005, st0, st1, 3);
  addDome(b, bx, bh, bz, 0.015, 0.02, p0, p1, 5);
  return finishGeo(b, 0.5);
}

function buildBluebellGeo(seed) {
  const rng = makeRng(seed), b = newBuilder();
  const st0 = rgb('#3f5629'), st1 = rgb('#6e8440'), lf0 = rgb('#48642f'), lf1 = rgb('#7d9346');
  const bt = rgb('#56488f'), bm = rgb('#7f6fbd'), btip = rgb('#b3a4e0');
  const H = rng.range(0.36, 0.46), lx = rng.range(-0.06, 0.08), lz = rng.range(-0.04, 0.04);
  addStem(b, 0, 0, 0, lx * 0.4, H * 0.62, lz * 0.4, 0.011, 0.008, st0, st1, 4);
  addStem(b, lx * 0.4, H * 0.62, lz * 0.4, lx, H, lz, 0.008, 0.005, st1, st1, 4);
  for (let i = 0; i < 3; i++) addLeaf(b, lx * 0.2, 0.03 + i * 0.045, lz * 0.2, rng.next() * TAU, rng.range(0.2, 0.5), rng.range(0.1, 0.17), rng.range(0.024, 0.038), lf0, lf1);
  for (let i = 0; i < 4; i++) {
    const t = 0.5 + (i / 3) * 0.46, sgn = i % 2 ? -1 : 1;
    const bx = lx * t + sgn * 0.035 * (0.5 + t * 0.5), by = H * (0.58 + 0.42 * t), bz = lz * t + sgn * 0.018;
    addStem(b, bx * 0.9, by + 0.02, bz * 0.9, bx, by, bz, 0.005, 0.004, st1, st1, 3);
    addBell(b, bx, by, bz, rng.range(0.9, 1.2), bt, bm, btip);
  }
  return finishGeo(b, 0.5);
}

function buildFireweedGeo(seed) {
  const rng = makeRng(seed), b = newBuilder();
  const st0 = rgb('#465a2c'), st1 = rgb('#7b8b43'), lf0 = rgb('#3f5c2e'), lf1 = rgb('#7b9548');
  const p0 = rgb('#a62d6e'), p1 = rgb('#e56aa4'), bud0 = rgb('#7d2d58'), bud1 = rgb('#c9578b');
  const H = rng.range(0.74, 0.98), lx = rng.range(-0.08, 0.1), lz = rng.range(-0.05, 0.05);
  addStem(b, 0, 0, 0, lx * 0.35, H * 0.5, lz * 0.35, 0.013, 0.01, st0, st1, 4);
  addStem(b, lx * 0.35, H * 0.5, lz * 0.35, lx, H, lz, 0.01, 0.005, st1, st1, 4);
  for (let i = 0; i < 7; i++) {
    const t = 0.12 + i * 0.085, px = lx * t, pz = lz * t, py = H * t;
    for (const side of [1, -1]) {
      const a = (i % 2 ? 0.5 : -0.5) + (side > 0 ? 0 : Math.PI) + rng.jitter(0.25);
      addLeaf(b, px, py, pz, a, rng.range(0.15, 0.45), rng.range(0.14, 0.22), rng.range(0.026, 0.038), lf0, lf1);
    }
  }
  for (let i = 0; i < 14; i++) {
    const t = 0.46 + (i / 13) * 0.54, py = H * t + rng.jitter(0.01), a = i * 2.399 + rng.jitter(0.3);
    const rad = rng.range(0.018, 0.05) * (1 - t * 0.45), bx = lx * t + Math.cos(a) * rad, bz = lz * t + Math.sin(a) * rad, fs = rng.range(0.8, 1.15);
    if (i > 10) { addDome(b, bx, py, bz, 0.014 * fs, 0.024 * fs, bud0, bud1, 5); continue; }
    for (let k = 0; k < 4; k++) addPetal(b, bx, py, bz, a + k * 1.57 + rng.jitter(0.2), 0.036 * fs, 0.016 * fs, rng.range(0.012, 0.026), p0, p1);
    addDome(b, bx, py + 0.004, bz, 0.01 * fs, 0.012 * fs, rgb('#d7c16a'), rgb('#f4e7a4'), 5);
  }
  return finishGeo(b, 0.55);
}

function buildCloverGeo(seed) {
  const rng = makeRng(seed), b = newBuilder();
  const st = rgb('#4e6a30'), lf0 = rgb('#4a6b31'), lf1 = rgb('#86a24c'), f0 = rgb('#e6b7c6'), f1 = rgb('#f6e6e6');
  for (let i = 0; i < 3; i++) {
    const a = rng.next() * TAU, r = rng.range(0.025, 0.06), x = Math.cos(a) * r, z = Math.sin(a) * r, h = rng.range(0.06, 0.11);
    addStem(b, x * 0.3, 0, z * 0.3, x, h, z, 0.005, 0.004, st, lf1, 3);
    for (let k = 0; k < 3; k++) addLeaf(b, x, h, z, k * TAU / 3 + rng.jitter(0.2), 0.25, rng.range(0.035, 0.05), rng.range(0.028, 0.038), lf0, lf1);
  }
  for (let i = 0; i < 2; i++) {
    const a = rng.next() * TAU, x = Math.cos(a) * 0.03, z = Math.sin(a) * 0.03, h = rng.range(0.085, 0.125);
    addStem(b, 0, 0, 0, x, h, z, 0.004, 0.003, st, lf1, 3);
    addBall(b, x, h, z, 0.022, f0, f1, 6);
  }
  return finishGeo(b, 0.55);
}

function buildFernGeo(seed) {
  const rng = makeRng(seed), b = newBuilder();
  const cs0 = rgb('#314a25'), cs1 = rgb('#577237'), cp0 = rgb('#35552a'), cp1 = rgb('#7e9a45');
  for (let f = 0; f < 9; f++) {
    const a = (f / 9) * TAU + rng.jitter(0.28), L = rng.range(0.4, 0.56), H = rng.range(0.42, 0.62);
    const ca = Math.cos(a), sa = Math.sin(a), px = -sa, pz = ca, tint = rng.next();
    const pb = mix3(cp0, rgb('#496b2e'), tint), pt = mix3(cp1, rgb('#9aaa56'), tint);
    const P = (t) => [ca * L * t, H * (1.85 * t - 1.38 * t * t) + 0.015, sa * L * t];
    let prev = null;
    for (let s = 0; s <= 5; s++) {
      const t = s / 5, p = P(t), w = 0.011 * (1 - t * 0.82);
      const l = [p[0] + px * w, p[1], p[2] + pz * w], r = [p[0] - px * w, p[1], p[2] - pz * w];
      if (prev) quad(b, prev[0], prev[1], r, l, cs1, cs1, cs1, cs1);
      prev = [l, r];
    }
    for (let s = 0; s < 8; s++) {
      const t = 0.16 + (s / 7) * 0.8, p = P(t), len = 0.155 * Math.sin(Math.PI * (0.12 + t * 0.82)) + 0.012;
      for (const side of [-1, 1]) {
        const sx = px * side, sz = pz * side;
        const b0 = [p[0] - ca * 0.02, p[1], p[2] - sa * 0.02], b1 = [p[0] + ca * 0.02, p[1], p[2] + sa * 0.02];
        const tip = [p[0] + sx * len + ca * len * 0.35, p[1] + 0.035 + len * 0.18, p[2] + sz * len + sa * len * 0.35];
        tri(b, b0, b1, tip, pb, pb, pt);
      }
    }
  }
  return finishGeo(b, 0.45);
}

function buildBushGeo(seed, kind) {
  const rng = makeRng(seed), b = newBuilder();
  const w0 = rgb('#3f3223'), w1 = rgb('#5c4a33');
  const pal = kind === 'berry' ? ['#3c592c', '#4d6a32', '#60793a', '#728841', '#87964b']
    : kind === 'juniper' ? ['#334f3f', '#3e5c47', '#4c6950', '#5c7658', '#6f8466']
    : ['#415f2d', '#526f33', '#657f3c', '#7a9047', '#8f9c52', '#a3a65c'];
  const cols = pal.map(rgb), ends = [], jun = kind === 'juniper';
  const nb = jun ? 7 : 6;
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * TAU + rng.jitter(0.55), reach = jun ? rng.range(0.1, 0.24) : rng.range(0.3, 0.5);
    const top = jun ? rng.range(0.42, 0.68) : rng.range(0.5, 0.82);
    const bx = Math.cos(a) * 0.045, bz = Math.sin(a) * 0.045, mx = Math.cos(a) * reach * 0.5, mz = Math.sin(a) * reach * 0.5, my = top * 0.52;
    const tx = Math.cos(a) * reach + rng.jitter(0.07), tz = Math.sin(a) * reach + rng.jitter(0.07), ty = top;
    addStem(b, bx, 0, bz, mx, my, mz, 0.025, 0.014, w0, w1, 5);
    addStem(b, mx, my, mz, tx, ty, tz, 0.014, 0.004, w1, w1, 4);
    ends.push([mx, my, mz, tx, ty, tz]);
  }
  for (const e of ends) {
    const n = jun ? 26 : 18;
    for (let k = 0; k < n; k++) {
      const along = rng.range(0.35, 1.08), x = e[0] + (e[3] - e[0]) * along + rng.jitter(0.16), y = e[1] + (e[4] - e[1]) * along + rng.jitter(0.13), z = e[2] + (e[5] - e[2]) * along + rng.jitter(0.16);
      const c = cols[Math.floor(rng.next() * cols.length)];
      if (jun) addLeaf(b, x, y, z, rng.next() * TAU, rng.range(-0.2, 0.9), rng.range(0.075, 0.12), rng.range(0.008, 0.014), c, mix3(c, rgb('#9aa885'), 0.45));
      else addLeaf(b, x, y, z, rng.next() * TAU, rng.range(-0.15, 0.8), rng.range(0.09, 0.15), rng.range(0.04, 0.065), c, mix3(c, rgb('#c2c77c'), 0.35));
    }
    for (let k = 0; k < 7; k++) {
      const x = e[3] + rng.jitter(0.11), y = e[4] + rng.range(-0.04, 0.14), z = e[5] + rng.jitter(0.11), c = cols[Math.floor(rng.next() * cols.length)];
      if (jun) addLeaf(b, x, y, z, rng.next() * TAU, rng.range(-0.2, 1.0), rng.range(0.07, 0.11), 0.011, c, mix3(c, rgb('#9aa885'), 0.4));
      else addLeaf(b, x, y, z, rng.next() * TAU, rng.range(-0.1, 0.85), rng.range(0.09, 0.14), rng.range(0.042, 0.06), c, mix3(c, rgb('#c2c77c'), 0.35));
    }
  }
  if (kind === 'berry') {
    const bc = ['#9e2e26', '#b63b2b', '#c84a2f', '#d05a37'].map(rgb);
    for (let k = 0; k < 20; k++) {
      const a = rng.next() * TAU, rr = rng.range(0.22, 0.5);
      addBall(b, Math.cos(a) * rr, rng.range(0.3, 0.78), Math.sin(a) * rr, rng.range(0.02, 0.032), bc[k % 4], bc[(k + 1) % 4], 5);
    }
  } else if (jun) {
    for (let k = 0; k < 9; k++) {
      const a = rng.next() * TAU, rr = rng.range(0.14, 0.34);
      addBall(b, Math.cos(a) * rr, rng.range(0.3, 0.58), Math.sin(a) * rr, 0.019, rgb('#39485e'), rgb('#52627a'), 5);
    }
  }
  return finishGeo(b, 0.5);
}

function buildBoletusGeo(seed) {
  const rng = makeRng(seed), b = newBuilder(), h = rng.range(0.095, 0.13);
  addStem(b, 0, 0, 0, rng.jitter(0.01), h, rng.jitter(0.01), 0.027, 0.019, rgb('#c8b58a'), rgb('#e8dab8'), 7);
  addCap(b, 0, h - 0.004, 0, rng.range(0.07, 0.088), rng.range(0.055, 0.075), rgb('#6d4323'), rgb('#a9743f'), rgb('#d6c18c'), 9);
  return finishGeo(b, 0.2);
}
function buildHoneyGeo(seed) {
  const rng = makeRng(seed), b = newBuilder();
  for (let i = 0; i < 4; i++) {
    const a = rng.next() * TAU, rr = rng.range(0.025, 0.075), x = Math.cos(a) * rr, z = Math.sin(a) * rr, h = rng.range(0.07, 0.12);
    addStem(b, x, 0, z, x + rng.jitter(0.015), h, z + rng.jitter(0.015), 0.011, 0.008, rgb('#b8a77f'), rgb('#e2d4b0'), 5);
    addCap(b, x, h, z, rng.range(0.032, 0.048), rng.range(0.025, 0.035), rgb('#8b5a25'), rgb('#d0a052'), rgb('#dcc893'), 7);
  }
  return finishGeo(b, 0.2);
}
function buildFlyGeo(seed) {
  const rng = makeRng(seed), b = newBuilder(), h = rng.range(0.11, 0.14);
  addStem(b, 0, 0, 0, rng.jitter(0.012), h, rng.jitter(0.012), 0.024, 0.015, rgb('#d7cbb2'), rgb('#f0e8d6'), 7);
  const cr = rng.range(0.075, 0.095), ch = rng.range(0.04, 0.052);
  addCap(b, 0, h - 0.006, 0, cr, ch, rgb('#9c2f26'), rgb('#d24a32'), rgb('#e6d8ba'), 9);
  for (let i = 0; i < 8; i++) {
    const a = rng.next() * TAU, rr = rng.range(0.2, 0.78) * cr, t = Math.sqrt(Math.max(0, 1 - (rr / cr) ** 2));
    addLeaf(b, Math.cos(a) * rr, h - 0.006 + ch * t + 0.004, Math.sin(a) * rr, rng.next() * TAU, 0.02, rng.range(0.018, 0.028), rng.range(0.012, 0.018), rgb('#f1e8d2'), rgb('#fff9ea'));
  }
  return finishGeo(b, 0.15);
}

function buildCattailGeo(seed) {
  const rng = makeRng(seed), b = newBuilder();
  const lb = rgb('#4c632b'), lm = rgb('#72853b'), lt = rgb('#a3ad5c'), sc = rgb('#788546');
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + rng.jitter(0.6);
    addBlade(b, Math.cos(a) * 0.025, Math.sin(a) * 0.025, a + rng.jitter(0.5), rng.range(0.62, 0.95), rng.range(0.14, 0.3), rng.range(0.012, 0.018), lb, lm, lt);
  }
  for (let i = 0; i < 2; i++) {
    const a = rng.next() * TAU, rr = rng.range(0.02, 0.055), x = Math.cos(a) * rr, z = Math.sin(a) * rr, h = rng.range(0.95, 1.25);
    addStem(b, x, 0, z, x + rng.jitter(0.04), h, z + rng.jitter(0.04), 0.009, 0.006, sc, lm, 4);
    addCapsule(b, x, h - 0.16, z, 0.028, 0.17, rgb('#4d3220'), rgb('#7a5330'), 6);
    addStem(b, x, h + 0.01, z, x + rng.jitter(0.02), h + 0.09, z + rng.jitter(0.02), 0.004, 0.001, rgb('#7a5330'), lt, 3);
  }
  return finishGeo(b, 0.55);
}
function buildReedGeo(seed) {
  const rng = makeRng(seed), b = newBuilder();
  const c0 = rgb('#465f2f'), c1 = rgb('#6f8643'), c2 = rgb('#a0aa5b');
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + rng.jitter(0.5);
    addBlade(b, Math.cos(a) * rng.range(0.01, 0.05), Math.sin(a) * rng.range(0.01, 0.05), a + rng.jitter(0.4), rng.range(0.55, 0.9), rng.range(0.1, 0.26), rng.range(0.008, 0.014), c0, c1, c2);
  }
  for (let i = 0; i < 2; i++) {
    const a = rng.next() * TAU, x = Math.cos(a) * 0.04, z = Math.sin(a) * 0.04, h = rng.range(0.8, 1.0);
    addStem(b, x, 0, z, x + rng.jitter(0.04), h, z + rng.jitter(0.04), 0.006, 0.003, c1, c2, 3);
    for (let k = 0; k < 5; k++) addLeaf(b, x, h - 0.02 + k * 0.018, z, rng.next() * TAU, rng.range(-0.1, 0.5), rng.range(0.06, 0.1), 0.012, rgb('#b9a36a'), rgb('#d8c692'));
  }
  return finishGeo(b, 0.6);
}

function buildLilyPadGeo() {
  const b = newBuilder(), ci = rgb('#3d5c31'), cm = rgb('#587540'), co = rgb('#7e984e'), sides = 16, notch = 0.42;
  const a0 = notch * 0.5, a1 = TAU - notch * 0.5;
  for (let i = 0; i < sides; i++) {
    const A = a0 + (a1 - a0) * (i / sides), B = a0 + (a1 - a0) * ((i + 1) / sides);
    const ra = 0.95 + 0.05 * Math.sin(i * 1.7), rb = 0.95 + 0.05 * Math.sin((i + 1) * 1.7);
    const cA = Math.cos(A), sA = Math.sin(A), cB = Math.cos(B), sB = Math.sin(B);
    const inA = [cA * 0.52 * ra, 0.008, sA * 0.52 * ra], inB = [cB * 0.52 * rb, 0.008, sB * 0.52 * rb];
    const outA = [cA * ra, 0.024, sA * ra], outB = [cB * rb, 0.024, sB * rb];
    tri(b, [0, 0.004, 0], inA, inB, ci, cm, cm);
    quad(b, inA, outA, outB, inB, cm, co, co, cm);
  }
  return finishGeo(b, 0.8);
}
function buildLilyFlowerGeo(seed) {
  const rng = makeRng(seed), b = newBuilder();
  const cb = rgb('#f4eddc'), ct = rgb('#fffdf4'), pk = rgb('#eeb6bf');
  for (let ring = 0; ring < 3; ring++) {
    const n = [8, 7, 5][ring], len0 = [0.09, 0.07, 0.045][ring], rise = [0.035, 0.055, 0.06][ring];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + ring * 0.33 + rng.jitter(0.12);
      addPetal(b, 0, 0.012, 0, a, len0 * rng.range(0.9, 1.1), rng.range(0.022, 0.032) * (1 - ring * 0.15), rise, cb, ring === 0 ? ct : pk);
    }
  }
  addBall(b, 0, 0.025, 0, 0.022, rgb('#d7a52a'), rgb('#f6dc6a'), 6);
  return finishGeo(b, 0.5);
}

function buildStoneGeo() {
  const g = new THREE.IcosahedronGeometry(1, 1), pos = g.attributes.position, col = new Float32Array(pos.count * 3);
  const r0 = rgb('#6f6c62'), r1 = rgb('#a29c8a'), m0 = rgb('#52642f'), m1 = rgb('#8b9950');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), k = 0.84 + 0.2 * Math.sin(x * 3.3 + y * 2.1 + z * 4.1);
    pos.setXYZ(i, x * k, y * 0.7 * k, z * k);
    const t = clamp((y + 0.8) / 1.6, 0, 1), moss = clamp((y - 0.1) / 0.45, 0, 1);
    const c = mix3(mix3(r0, r1, t), mix3(m0, m1, t), moss);
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
function buildMossGeo() {
  const g = new THREE.IcosahedronGeometry(1, 1), pos = g.attributes.position, col = new Float32Array(pos.count * 3);
  const c0 = rgb('#39471f'), c1 = rgb('#71853c'), c2 = rgb('#98a257');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), k = 0.9 + 0.12 * Math.sin(x * 5.1 + z * 4.3);
    pos.setXYZ(i, x * k, y * 0.42, z * k);
    const t = clamp((y + 0.9) / 1.8, 0, 1), c = mix3(c0, mix3(c1, c2, t), t);
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// ---- Материал с лёгким ветровым покачиванием вершин -----------------------------
function makeSway(key, amp, h) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeU;
    shader.uniforms.uAmp = { value: amp };
    shader.uniforms.uH = { value: h };
    shader.vertexShader = 'uniform float uTime;\nuniform float uAmp;\nuniform float uH;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', [
      '#include <begin_vertex>',
      '#ifdef USE_INSTANCING',
      '  float flPh = instanceMatrix[3].x * 1.91 + instanceMatrix[3].z * 2.37;',
      '  float flK = clamp(transformed.y / uH, 0.0, 1.0);',
      '  float flW = flK * flK;',
      '  transformed.x += (sin(uTime * 1.35 + flPh) + 0.35 * sin(uTime * 2.9 + flPh * 1.7)) * uAmp * flW;',
      '  transformed.z += cos(uTime * 1.07 + flPh * 1.3) * uAmp * 0.65 * flW;',
      '#endif',
    ].join('\n'));
    // Двусторонние листья: не разворачиваем нормаль по gl_FrontFacing — иначе изнанка чернеет.
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize( vNormal );\n');
  };
  m.customProgramCacheKey = () => 'flora-sway-' + key;
  return m;
}

// ---- Условия размещения --------------------------------------------------------
// Пятна застройки и крупных предметов, где трава и цветы не растут.
const FOOTPRINTS = [
  [-6.35, -4.55, 0.6, 2.12],   // сруб, крыльцо, свес крыши
  [-3.3, 2.0, -1.45, 3.1],     // ступени
  [-11.25, -1.85, -7.1, 0.05], // поленница
  [0.42, -0.2, 1.95, 1.2],     // бочка и ведро
  [0.35, 1.15, 2.5, 2.55],     // лежанка и миска кота
  [2.9, 3.7, 6.7, 5.08],       // мостки
  [-5.25, 2.3, -4.2, 3.2],     // указатель
];
function blockedAt(x, z, pad = 0) {
  for (const f of FOOTPRINTS) if (x > f[0] - pad && x < f[2] + pad && z > f[1] - pad && z < f[3] + pad) return true;
  if (Math.hypot(x - FIRE.x, z - FIRE.z) < 1.58 + pad) return true;
  for (const s of FIRE.seats) if (Math.hypot(x - s.x, z - s.z) < 0.92 + pad) return true;
  if (Math.hypot(x - WOODPILE.chopBlock.x, z - WOODPILE.chopBlock.z) < 0.72 + pad) return true;
  for (const l of TRAIL.lanterns) if (Math.hypot(x - l[0], z - l[1]) < 0.36 + pad) return true;
  if (Math.hypot(x - BOAT.x, z - BOAT.z) < 1.05 + pad) return true;
  if (Math.hypot(x - BOAT.drift.x, z - BOAT.drift.z) < 1.05 + pad) return true;
  return false;
}
function inWorld(x, z, margin = 0.3) {
  return x > WORLD.minX + margin && x < WORLD.maxX - margin && z > WORLD.minZ + margin && z < WORLD.maxZ - margin;
}
function meadowOk(x, z, minPath = 0.68, minRiver = 0.85) {
  return inWorld(x, z) && riverDistance(x, z) > minRiver && distanceToPath(x, z) > minPath && !blockedAt(x, z, 0.06);
}
function shadeOk(x, z) {
  return inWorld(x, z) && !isOpenArea(x, z) && distanceToPath(x, z) > 1.35 && riverDistance(x, z) > 1.25 && !blockedAt(x, z, 0.12);
}
function pickSpots(rng, count, accept, minDist = 0) {
  const out = [];
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 80; k++) {
      const x = rng.range(WORLD.minX + 0.35, WORLD.maxX - 0.35), z = rng.range(WORLD.minZ + 0.35, WORLD.maxZ - 0.35);
      if (!accept(x, z)) continue;
      if (minDist > 0) {
        let ok = true;
        for (const o of out) if ((o.x - x) ** 2 + (o.z - z) ** 2 < minDist * minDist) { ok = false; break; }
        if (!ok) continue;
      }
      out.push({ x, z });
      break;
    }
  }
  return out;
}
function clusterSpots(rng, centers, nMin, nMax, spread, accept) {
  const out = [];
  for (const c of centers) {
    const cx = c.x !== undefined ? c.x : c[0], cz = c.x !== undefined ? c.z : c[1], n = rng.int(nMin, nMax);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 16; k++) {
        const a = rng.next() * TAU, r = Math.sqrt(rng.next()) * spread, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        if (accept(x, z)) { out.push({ x, z }); break; }
      }
    }
  }
  return out;
}
function plantT(pts, rng, lo, hi, tints, sink = 0.006, tilt = 0.05) {
  return pts.map((p) => {
    const s = rng.range(lo, hi);
    return { x: p.x, y: groundHeight(p.x, p.z) - sink, z: p.z, ry: rng.next() * TAU, rx: rng.jitter(tilt), rz: rng.jitter(tilt), sx: s, sy: s * rng.range(0.9, 1.12), sz: s, color: rng.pick(tints) };
  });
}
function collectStats(group) {
  let draws = 0, tris = 0, instances = 0;
  group.traverse((o) => {
    if (o.isInstancedMesh || o.isMesh) {
      draws++;
      const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3, c = o.isInstancedMesh ? o.count : 1;
      tris += Math.round(n * c);
      instances += c;
    }
  });
  return { draws, tris, instances };
}

// ---- Сборка модуля -------------------------------------------------------------
export function buildFlora(ctx) {
  const group = new THREE.Group();
  group.name = 'flora';
  const rng = makeRng(SEED);
  const castBig = !ctx || !ctx.quality || !ctx.quality.isMobile;

  // Материалы: общий листовой с покачиванием, высокотравный, кустарниковый и жёсткий.
  const leafMat = makeSway('leaf', 0.045, 0.45);
  const tallMat = makeSway('tall', 0.07, 0.8);
  const bushMat = makeSway('bush', 0.018, 0.9);
  const solidMat = std({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  solidMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize( vNormal );\n');
  };
  solidMat.customProgramCacheKey = () => 'flora-solid';

  // ---- Трава: 840 луговых пучков + высокое разнотравье и осока на кочках --------
  const grassGeo = buildGrassGeo(101, 6, 0.34);
  const grassPts = pickSpots(rng, 840, (x, z) => meadowOk(x, z, 0.5, 0.6));
  const grassT = grassPts.map((p) => {
    const s = rng.range(0.7, 1.35);
    return { x: p.x, y: groundHeight(p.x, p.z) - 0.01, z: p.z, ry: rng.next() * TAU, sx: s * rng.range(0.95, 1.45), sy: s * rng.range(0.85, 1.3), sz: s * rng.range(0.95, 1.45),
      color: rng.pick(['#e7e4bd', '#d7e3b3', '#f0e7c2', '#c5d5a4', '#e3d7a8', '#bccf9f', '#efe3b0']) };
  });
  instanced(group, grassGeo, leafMat, grassT, { name: 'meadow-grass', cast: false, receive: true });

  const TUSSOCKS = [[-2.8, 4.9], [-1.6, 5.7], [0.6, 5.9], [-4.4, 5.6], [-6.0, 7.3], [1.3, 7.1], [-9.0, 6.7], [2.0, 5.0], [2.0, 6.9],
    [-0.4, 7.7], [-5.6, 6.2], [-10.4, 4.3], [-2.2, 6.7], [0.9, 6.4], [-4.8, 8.0]];
  const tallPts = pickSpots(rng, 150, (x, z) => meadowOk(x, z, 0.62, 0.8) && (z > 4.2 || !isOpenArea(x, z)));
  const tallT = tallPts.map((p) => {
    const w = rng.range(0.72, 1.05);
    return { x: p.x, y: groundHeight(p.x, p.z) - 0.012, z: p.z, ry: rng.next() * TAU, sx: w, sy: rng.range(1.65, 2.5), sz: w,
      color: rng.pick(['#f2edd0', '#e4e6bc', '#d9e2b0', '#f4e7bf', '#c9d8a5', '#e8d9a2']) };
  });
  for (const [x, z] of TUSSOCKS) for (let k = 0; k < 4; k++) {
    const a = rng.next() * TAU, r = rng.range(0.02, 0.13), w = rng.range(0.7, 1.0);
    tallT.push({ x: x + Math.cos(a) * r, y: groundHeight(x, z) + 0.025, z: z + Math.sin(a) * r, ry: rng.next() * TAU, sx: w, sy: rng.range(1.5, 2.1), sz: w,
      color: rng.pick(['#f2edd0', '#e4e6bc', '#d9e2b0', '#f4e7bf', '#c9d8a5', '#e8d9a2']) });
  }
  instanced(group, grassGeo, tallMat, tallT, { name: 'tall-sedge', cast: false, receive: true });

  // ---- Полевые цветы: 5 видов, 120–220 инстансов --------------------------------
  const daisyCenters = pickSpots(rng, 15, (x, z) => meadowOk(x, z, 0.78, 0.9) && (isOpenArea(x, z) || z > 4.5), 1.4);
  const daisyPts = clusterSpots(rng, daisyCenters, 3, 5, 0.72, (x, z) => meadowOk(x, z, 0.7, 0.9) && (isOpenArea(x, z) || z > 4.4));
  const daisyT = plantT(daisyPts, rng, 0.85, 1.2, ['#ffffff', '#fbf4dc', '#f2f0e8', '#fff4e6']);
  instanced(group, buildDaisyGeo(201), leafMat, daisyT, { name: 'daisies', cast: false, receive: true });

  const butterCenters = pickSpots(rng, 12, (x, z) => meadowOk(x, z, 0.8, 1.0) && riverDistance(x, z) < 3.8, 1.3);
  const butterPts = clusterSpots(rng, butterCenters, 3, 4, 0.7, (x, z) => meadowOk(x, z, 0.72, 0.88) && riverDistance(x, z) < 4.2);
  const butterT = plantT(butterPts, rng, 0.85, 1.25, ['#ffffff', '#fff0c8', '#f8e6a8']);
  instanced(group, buildButtercupGeo(202), leafMat, butterT, { name: 'buttercups', cast: false, receive: true });

  const bellCenters = pickSpots(rng, 9, shadeOk, 1.5);
  const bellPts = clusterSpots(rng, bellCenters, 3, 4, 0.65, (x, z) => shadeOk(x, z));
  const bellT = plantT(bellPts, rng, 0.85, 1.2, ['#ffffff', '#ece6ff', '#e2dcff', '#f5edff']);
  instanced(group, buildBluebellGeo(203), leafMat, bellT, { name: 'bluebells', cast: false, receive: true });

  const FIREWEED_PATCHES = [[-9.9, 5.8], [-7.9, 6.9], [-5.4, 6.9], [-2.2, 7.9], [1.9, 5.7], [-4.0, -6.2], [8.9, 7.6], [9.6, 2.9], [3.4, -5.0]];
  const firePts = clusterSpots(rng, FIREWEED_PATCHES, 3, 4, 0.55, (x, z) => inWorld(x, z) && !isOpenArea(x, z) && distanceToPath(x, z) > 1.2 && riverDistance(x, z) > 0.95 && !blockedAt(x, z, 0.1));
  const fireT = plantT(firePts, rng, 0.82, 1.15, ['#ffffff', '#ffe9f1', '#f5dcea', '#ffdfee'], 0.006, 0.04);
  instanced(group, buildFireweedGeo(204), tallMat, fireT, { name: 'fireweed', cast: false, receive: true });

  const cloverCenters = pickSpots(rng, 8, (x, z) => meadowOk(x, z, 0.72, 0.95) && (isOpenArea(x, z) || z > 4.5), 1.2);
  const cloverPts = clusterSpots(rng, cloverCenters, 3, 4, 0.65, (x, z) => meadowOk(x, z, 0.68, 0.92) && (isOpenArea(x, z) || z > 4.4));
  const cloverT = plantT(cloverPts, rng, 0.9, 1.3, ['#ffffff', '#fff0f0', '#f4e8e8']);
  instanced(group, buildCloverGeo(205), leafMat, cloverT, { name: 'clover', cast: false, receive: true });

  // ---- Папоротники в тени у кромки леса ----------------------------------------
  const FERN_SPOTS = [[-9.8, -3.8], [-8.6, -5.4], [1.8, -5.9], [4.2, -5.3], [6.3, -4.2], [-10.9, 4.7], [-10.3, 6.9], [8.8, 5.4], [8.2, 8.0], [-8.9, 7.9], [-0.9, 8.9]];
  const fernCenters = FERN_SPOTS.concat(pickSpots(rng, 3, shadeOk, 1.8).map((p) => [p.x, p.z]));
  const fernPts = clusterSpots(rng, fernCenters, 2, 3, 0.55, (x, z) => shadeOk(x, z) && groundHeight(x, z) > -0.08);
  const fernT = plantT(fernPts, rng, 0.85, 1.3, ['#ffffff', '#f0f5d8', '#e6f0cc', '#f5f2df', '#dfe9c4'], 0.02, 0.06);
  instanced(group, buildFernGeo(301), leafMat, fernT, { name: 'ferns', cast: castBig, receive: true });

  // ---- Кусты: ягодные, лиственные и можжевельник (только вне полян и троп) ------
  const BUSHES = [
    ['berry', -8.9, 6.4, 1.0], ['berry', -8.2, -5.0, 1.05], ['berry', 2.7, -6.3, 1.0], ['berry', 9.8, 3.9, 1.0], ['berry', 9.0, 7.7, 0.92], ['berry', -3.4, 8.4, 0.95],
    ['leaf', -7.6, 7.3, 1.0], ['leaf', -4.4, -5.6, 1.05], ['leaf', 4.7, -5.7, 1.0], ['leaf', 10.4, 1.6, 0.95], ['leaf', 1.9, 5.9, 0.9], ['leaf', -7.2, 8.2, 1.0],
    ['juniper', -5.4, 7.4, 1.0], ['juniper', 7.8, 8.7, 0.95], ['juniper', -10.9, 4.9, 1.0],
  ];
  const bushT = { berry: [], leaf: [], juniper: [] };
  for (const [kind, x, z, s] of BUSHES) {
    const sc = s * rng.range(0.88, 1.12);
    bushT[kind].push({ x, y: groundHeight(x, z) - 0.02, z, ry: rng.next() * TAU, sx: sc * rng.range(0.9, 1.15), sy: sc * rng.range(0.85, 1.1), sz: sc * rng.range(0.9, 1.15),
      color: rng.pick(['#ffffff', '#f0f2dd', '#e8efd2', '#f5efd9']) });
  }
  instanced(group, buildBushGeo(501, 'berry'), bushMat, bushT.berry, { name: 'berry-bushes', cast: castBig, receive: true });
  instanced(group, buildBushGeo(502, 'leaf'), bushMat, bushT.leaf, { name: 'leaf-bushes', cast: castBig, receive: true });
  instanced(group, buildBushGeo(503, 'juniper'), bushMat, bushT.juniper, { name: 'juniper-bushes', cast: castBig, receive: true });

  // ---- Грибы: боровики, опята, мухоморы — в тени у леса -------------------------
  const MUSHROOM_SPOTS = [
    [-9.8, -4.0, 'boletus'], [-7.2, -5.6, 'honey'], [-3.0, -5.8, 'boletus'], [1.6, -6.0, 'honey'], [4.9, -4.7, 'boletus'],
    [8.8, 6.6, 'fly'], [-9.8, 6.2, 'boletus'], [0.4, 8.4, 'honey'], [-11.2, 1.8, 'fly'],
  ];
  const mushT = { boletus: [], honey: [], fly: [] };
  const mushOk = (x, z) => inWorld(x, z) && distanceToPath(x, z) > 1.15 && riverDistance(x, z) > 1.35 && !blockedAt(x, z, 0.15) && groundHeight(x, z) > -0.08;
  for (const [cx, cz, kind] of MUSHROOM_SPOTS) {
    const n = kind === 'fly' ? 2 : rng.int(3, 5);
    let placed = 0;
    for (let k = 0; k < 20 && placed < n; k++) {
      const a = rng.next() * TAU, r = Math.sqrt(rng.next()) * 0.36, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (!mushOk(x, z)) continue;
      const s = rng.range(0.8, 1.28);
      mushT[kind].push({ x, y: groundHeight(x, z) - 0.005, z, ry: rng.next() * TAU, rx: rng.jitter(0.08), rz: rng.jitter(0.08), sx: s, sy: s * rng.range(0.9, 1.15), sz: s,
        color: rng.pick(['#ffffff', '#fff6e0', '#f3ead2', '#ffe9c9']) });
      placed++;
    }
  }
  instanced(group, buildBoletusGeo(601), solidMat, mushT.boletus, { name: 'boletus', cast: castBig, receive: true });
  instanced(group, buildHoneyGeo(602), solidMat, mushT.honey, { name: 'honey-fungi', cast: castBig, receive: true });
  instanced(group, buildFlyGeo(603), solidMat, mushT.fly, { name: 'fly-agaric', cast: castBig, receive: true });

  // ---- Камыш и рогоз вдоль обеих кромок воды -----------------------------------
  const catPts = [], reedPts = [];
  for (const side of [-1, 1]) {
    for (let z = -8.7; z <= 9.55; z += 0.24) {
      if (!rng.chance(0.84)) continue;
      const zz = z + rng.jitter(0.1), off = rng.range(0.1, 0.72);
      const x = RIVER.centerX(zz) + side * (RIVER.halfWidth(zz) + off);
      if (!inWorld(x, zz, 0.35) || blockedAt(x, zz, 0.14)) continue;
      if (groundHeight(x, zz) < -0.345) continue;
      if (side < 0 && zz > 3.35 && zz < 5.45 && x < 5.0) continue; // свободный подход к мосткам
      (rng.chance(0.44) ? catPts : reedPts).push({ x, z: zz });
    }
  }
  const catT = catPts.map((p) => {
    const s = rng.range(0.8, 1.2);
    return { x: p.x, y: groundHeight(p.x, p.z) - 0.01, z: p.z, ry: rng.next() * TAU, rx: rng.jitter(0.07), rz: rng.jitter(0.07), sx: s, sy: s * rng.range(0.85, 1.15), sz: s,
      color: rng.pick(['#ffffff', '#f1efd8', '#e8e6c8', '#f7f0dc']) };
  });
  const reedT = reedPts.map((p) => {
    const s = rng.range(0.8, 1.2);
    return { x: p.x, y: groundHeight(p.x, p.z) - 0.012, z: p.z, ry: rng.next() * TAU, rx: rng.jitter(0.07), rz: rng.jitter(0.07), sx: s, sy: s * rng.range(0.85, 1.15), sz: s,
      color: rng.pick(['#ffffff', '#e6efdc', '#dbe8d0', '#f2f4e2']) };
  });
  instanced(group, buildCattailGeo(701), tallMat, catT, { name: 'cattails', cast: castBig, receive: true });
  instanced(group, buildReedGeo(702), tallMat, reedT, { name: 'shore-reeds', cast: false, receive: true });

  // ---- Кувшинки на воде: листья-диски и цветы (вода y = WATER_Y) ---------------
  const LILY_CLUSTERS = [[8.9, -3.2, 9], [7.1, 1.0, 8], [6.4, 2.9, 7], [3.7, 6.2, 8], [3.05, 8.55, 8], [8.2, -1.2, 6], [9.4, -5.9, 8]];
  const padT = [], lilyT = [];
  const lilyOk = (x, z) => {
    if (!inWorld(x, z, 0.45)) return false;
    const rd = riverDistance(x, z);
    if (rd > -0.14 || rd < -1.25) return false;
    if (x > 2.85 && x < 6.75 && z > 3.65 && z < 5.12) return false;
    if (Math.hypot(x - BOAT.x, z - BOAT.z) < 1.1 || Math.hypot(x - BOAT.drift.x, z - BOAT.drift.z) < 1.0) return false;
    for (const p of padT) if ((p.x - x) ** 2 + (p.z - z) ** 2 < 0.03) return false;
    return true;
  };
  for (const [cx, cz, n] of LILY_CLUSTERS) {
    const cluster = [];
    for (let k = 0; k < n; k++) {
      for (let t = 0; t < 18; t++) {
        const a = rng.next() * TAU, r = Math.sqrt(rng.next()) * 0.72, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        if (!lilyOk(x, z)) continue;
        const s = rng.range(0.12, 0.25);
        const tr = { x, y: WATER_Y + 0.018 + rng.range(0, 0.004), z, ry: rng.next() * TAU, sx: s * rng.range(0.88, 1.1), sy: 1, sz: s * rng.range(0.88, 1.1),
          color: rng.pick(['#ffffff', '#e8f0d8', '#dce9cc', '#f2f3d9', '#d4e3c4', '#edf0d0']) };
        padT.push(tr); cluster.push(tr); break;
      }
    }
    for (const p of cluster.filter((q) => q.sx > 0.165).slice(0, rng.int(2, 3))) {
      const s = rng.range(0.82, 1.1);
      lilyT.push({ x: p.x + rng.jitter(0.015), y: WATER_Y + 0.03, z: p.z + rng.jitter(0.015), ry: rng.next() * TAU, sx: s, sy: s, sz: s,
        color: rng.pick(['#ffffff', '#fff1f1', '#ffe8ee', '#f8f4ea']) });
    }
  }
  instanced(group, buildLilyPadGeo(), solidMat, padT, { name: 'lily-pads', cast: false, receive: true });
  instanced(group, buildLilyFlowerGeo(801), solidMat, lilyT, { name: 'lily-flowers', cast: false, receive: true });

  // ---- Мшистые камни, моховые подушки и кочки ----------------------------------
  const STONES = [[-9.8, 5.6], [-6.4, 6.9], [-3.8, 6.5], [0.3, 7.3], [2.2, 5.9], [-10.6, -2.3], [-7.6, -4.6], [-2.0, -5.3],
    [3.0, -4.9], [6.0, -3.6], [9.6, 3.0], [10.2, 1.6], [9.2, 7.5], [-4.7, 7.4], [-11.2, 4.5], [1.2, 4.9]];
  const stoneT = STONES.map(([x, z]) => {
    const s = rng.range(0.75, 1.2);
    return { x, y: groundHeight(x, z) - 0.02, z, ry: rng.next() * TAU, sx: 0.24 * s * rng.range(0.85, 1.15), sy: 0.17 * s, sz: 0.22 * s * rng.range(0.85, 1.15),
      color: rng.pick(['#ffffff', '#f0ead9', '#e8e4d2', '#f5ecd8', '#dfe4d0']) };
  });
  instanced(group, buildStoneGeo(), solidMat, stoneT, { name: 'mossy-stones', cast: castBig, receive: true });

  const mossPts = [];
  for (const [x, z] of STONES) {
    if (mossPts.length >= 10) break;
    const a = rng.next() * TAU, r = rng.range(0.3, 0.46), mx = x + Math.cos(a) * r, mz = z + Math.sin(a) * r;
    if (inWorld(mx, mz) && distanceToPath(mx, mz) > 0.8 && riverDistance(mx, mz) > 1.0 && !blockedAt(mx, mz, 0.08)) mossPts.push({ x: mx, z: mz });
  }
  mossPts.push(...pickSpots(rng, 18, (x, z) => inWorld(x, z) && distanceToPath(x, z) > 0.85 && riverDistance(x, z) > 1.05 && !blockedAt(x, z, 0.08) && (!isOpenArea(x, z) || rng.chance(0.35)), 0.5));
  const mossT = mossPts.map((p) => {
    const s = rng.range(0.75, 1.3);
    return { x: p.x, y: groundHeight(p.x, p.z) + 0.004, z: p.z, ry: rng.next() * TAU, sx: 0.3 * s * rng.range(0.85, 1.15), sy: 0.1 * s, sz: 0.26 * s * rng.range(0.85, 1.15),
      color: rng.pick(['#ffffff', '#e7f0d8', '#d8e8c8', '#eef2d9', '#cfe0bf']) };
  });
  instanced(group, buildMossGeo(), solidMat, mossT, { name: 'moss-cushions', cast: false, receive: true });

  const tussockT = TUSSOCKS.map(([x, z]) => {
    const s = rng.range(0.85, 1.25);
    return { x, y: groundHeight(x, z) + 0.005, z, ry: rng.next() * TAU, sx: 0.28 * s * rng.range(0.85, 1.15), sy: 0.085 * s, sz: 0.24 * s * rng.range(0.85, 1.15),
      color: rng.pick(['#d9d3a0', '#c7c28c', '#e3d9ad', '#b9b884', '#d2ca98']) };
  });
  instanced(group, buildMossGeo(), solidMat, tussockT, { name: 'tussocks', cast: false, receive: true });

  // ---- Метаданные для QA и отчёта ----------------------------------------------
  const stats = collectStats(group);
  group.userData = {
    counts: {
      grass: grassT.length, tallGrass: tallT.length, flowers: daisyT.length + butterT.length + bellT.length + fireT.length + cloverT.length,
      daisies: daisyT.length, buttercups: butterT.length, bluebells: bellT.length, fireweed: fireT.length, clover: cloverT.length,
      ferns: fernT.length, bushes: BUSHES.length, mushrooms: mushT.boletus.length + mushT.honey.length + mushT.fly.length,
      cattails: catT.length, reeds: reedT.length, lilyPads: padT.length, lilyFlowers: lilyT.length,
      mossyStones: stoneT.length, mossCushions: mossT.length, tussocks: tussockT.length,
    },
    stats,
  };
  function update(t) { timeU.value = t; }
  return { group, update };
}
