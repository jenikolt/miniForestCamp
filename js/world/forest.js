// miniForestCamp · js/world/forest.js
// Смешанный лес — обрамление диорамы «ЛЕСНОЙ КОРДОН».
// Сосны с рыжими верхними ветвями, ярусные ели, белоствольные берёзы,
// сухостои, валежник, пни и лесная подстилка. Всё процедурно, без сети.
//
// Деревья расставлены детерминированным ГПСЧ (SEED) по краям поляны:
// задняя кромка, левый склон, группа за поленницей и правый дальний берег.
// Кандидаты отбраковываются по isOpenArea / distanceToPath / riverDistance,
// а также по угловой видимости ключевых объектов с обзорной, лесной и
// костровой камер — лес не заслоняет сруб, костёр, мостки и указатель.
// Кроны качаются в вершинном шейдере (uTime): без пересчёта матриц на CPU.
import * as THREE from 'three';
import { std, merge, makeRng, clamp, TAU, canvasTexture, instanced as kitInstanced } from '../core/kit.js';
import { groundHeight, isOpenArea, distanceToPath, riverDistance, VIEWS } from '../core/layout.js';

const SEED = 0x5eedf0;
const UP = new THREE.Vector3(0, 1, 0);
const TINTS = ['#ecebdc', '#f3ead4', '#e1e8d8', '#f1e4cc', '#e7e6d6'];

// Ожидаемые высота и радиус кроны (для проверки перекрытия обзора).
const SPEC = {
  pine: { h: 8.55, r: 2.2 },
  spruce: { h: 7.45, r: 1.95 },
  birch: { h: 7.95, r: 1.75 },
};

// --- Данные расстановки --------------------------------------------------------
// Герои: крупная сосна у костровой поляны, берёза и ель на левом переднем плане,
// сосна за поленницей и две берёзы у левой кромки.
const HERO_TREES = [
  ['pine', -11.85, 3.35, 1.08], ['spruce', -10.55, 6.55, 1.0],
  ['pine', -7.75, -3.45, 1.06], ['birch', -11.95, -2.85, 0.96], ['birch', -11.55, 7.3, 0.94],
];

// Зоны добора. Квоты заданы в порядке «ель → сосна → берёза», чтобы широкие
// ели успели занять место раньше; ГПСЧ расходуется строго детерминированно.
const REGIONS = [
  { name: 'back', q: { pine: 8, spruce: 8, birch: 5 }, x0: -12.1, x1: 6.9, z0: -8.85, z1: -5.95, minPath: 1.35, minRiver: 1.42 },
  { name: 'left', q: { pine: 2, spruce: 3, birch: 2 }, x0: -12.25, x1: -10.55, z0: -5.72, z1: 0.9, minPath: 1.3, minRiver: 1.42 },
  { name: 'leftFront', q: { pine: 1, spruce: 1 }, x0: -12.2, x1: -11.1, z0: 3.1, z1: 5.1, minPath: 1.6, minRiver: 1.42 },
  { name: 'rightBank', q: { pine: 2, spruce: 1, birch: 2 }, x0: 9.2, x1: 12.25, z0: -5.2, z1: 0.15, minPath: 1.3, minRiver: 1.28 },
  { name: 'behindWood', q: { pine: 2, spruce: 2, birch: 1 }, x0: -11.9, x1: -6.8, z0: -5.5, z1: -3.2, minPath: 1.3, minRiver: 1.42 },
];

// Молодые ёлочки у кромки леса (0.25–0.35 от полного шаблона → 1.8–2.6 м).
const SAPLINGS = [
  [-11.2, 5.3], [-11.6, 4.3], [-10.9, -6.7], [6.1, -5.7],
  [9.8, -3.9], [10.7, -4.7], [11.5, -1.4], [-8.4, -6.7],
];

const SNAGS = [
  { x: -8.9, z: -6.9, s: 1.0, ry: 0.7 },
  { x: 6.05, z: -7.55, s: 0.84, ry: 2.4 },
];
const LOGS = [
  { x: -9.35, z: 8.0, ang: 0.03, len: 2.3, r: 0.18 },
  { x: 10.9, z: -0.7, ang: 2.62, len: 2.3, r: 0.2 },
  { x: -9.65, z: -7.0, ang: 0.0, len: 2.3, r: 0.16 },
];
const STUMPS = [
  { x: -10.92, z: 3.32, s: 0.92, ry: 0.6 },
  { x: -11.95, z: 5.25, s: 1.06, ry: 2.2 },
  { x: 11.4, z: -2.4, s: 0.9, ry: 3.7 },
];

// Ключевые точки, которые нельзя заслонять (имя, x, y, z).
const KEYS_OVERVIEW = [
  ['cabin', -2.9, 2.3, -2.0], ['cabinL', -5.0, 1.3, -0.5], ['cabinR', -0.6, 1.3, -0.5],
  ['fire', -7.35, 1.0, 3.55], ['seatL', -8.9, 0.5, 3.3], ['woodpile', -9.15, 1.3, -0.9],
  ['barrel', 1.06, 0.8, 0.38], ['cat', 0.7, 0.7, 1.5], ['dock', 5.2, 0.5, 4.4],
  ['boat', 5.2, 0.35, 5.7], ['sign', -4.72, 1.8, 2.78], ['pathEnd', -11.6, 0.4, -0.8],
];
const KEYS_TRAIL = [
  ['sign', -4.72, 1.8, 2.78], ['lan0', -6.45, 1.2, 1.42], ['lan1', -8.15, 1.1, 1.2],
  ['lan2', -9.72, 1.25, 1.42], ['lan3', -10.86, 0.95, 0.62], ['lan4', -11.45, 0.9, -0.42],
  ['fire', -7.35, 1.0, 3.55], ['woodpile', -9.15, 1.5, -0.9], ['cabin', -2.9, 2.2, -1.5],
];
const KEYS_FIRE = [
  ['fire', -7.35, 1.0, 3.55], ['seatL', -8.9, 0.6, 3.3], ['seatF', -7.2, 0.6, 5.0],
  ['sign', -4.72, 1.8, 2.78], ['woodpile', -9.15, 1.3, -0.9],
];

// --- Расстановка деревьев ------------------------------------------------------
function pairDistance(a, b) {
  if (a === 'spruce' && b === 'spruce') return 1.42;
  if (a === 'spruce' || b === 'spruce') return 1.3;
  if (a === 'pine' && b === 'pine') return 1.25;
  if (a === 'pine' || b === 'pine') return 1.12;
  return 1.0;
}

// Угловая проверка: не попадает ли крона дерева на луч «камера → объект».
function blockedByView(cam, keys, x, z, h, r) {
  const tx = x, ty = groundHeight(x, z) + h * 0.62, tz = z;
  const rAng = Math.atan2(r, Math.hypot(x - cam[0], z - cam[2]));
  for (const k of keys) {
    const ax = k[1] - cam[0], ay = k[2] - cam[1], az = k[3] - cam[2];
    const bx = tx - cam[0], by = ty - cam[1], bz = tz - cam[2];
    const da = Math.hypot(ax, ay, az), db = Math.hypot(bx, by, bz);
    const cos = clamp((ax * bx + ay * by + az * bz) / (da * db), -1, 1);
    if (da < db - 1.2 && Math.acos(cos) < rAng + 0.06) return true;
  }
  return false;
}

function placeTrees() {
  const rng = makeRng(SEED);
  const trees = HERO_TREES.map(([type, x, z, s]) => ({ type, x, z, s, h: SPEC[type].h * s }));

  const fits = (x, z, type, s, minPath, minRiver) => {
    if (x < -12.3 || x > 12.3 || z < -8.9 || z > 8.6) return false;
    if (isOpenArea(x, z)) return false;
    if (distanceToPath(x, z) < minPath) return false;
    if (riverDistance(x, z) < minRiver) return false;
    for (const t of trees) {
      const d = Math.hypot(t.x - x, t.z - z);
      const lim = pairDistance(type, t.type) * Math.min(1.1, 0.8 + 0.2 * (s + t.s));
      if (d < lim) return false;
    }
    return true;
  };

  for (const reg of REGIONS) {
    for (const type of ['spruce', 'pine', 'birch']) {
      const want = reg.q[type] || 0;
      let got = 0;
      for (let tt = 0; tt < 5000 && got < want; tt++) {
        const x = rng.range(reg.x0, reg.x1);
        const z = rng.range(reg.z0, reg.z1);
        const s = type === 'pine' ? rng.range(0.86, 1.16) : type === 'spruce' ? rng.range(0.86, 1.12) : rng.range(0.85, 1.12);
        if (!fits(x, z, type, s, reg.minPath ?? 1.3, reg.minRiver ?? 1.42)) continue;
        const h = SPEC[type].h * s, r = SPEC[type].r * s;
        if (blockedByView(VIEWS.overview.pos, KEYS_OVERVIEW, x, z, h, r)) continue;
        if (blockedByView(VIEWS.trail.pos, KEYS_TRAIL, x, z, h, r)) continue;
        if (blockedByView(VIEWS.fire.pos, KEYS_FIRE, x, z, h, r)) continue;
        trees.push({ type, x: +x.toFixed(2), z: +z.toFixed(2), s: +s.toFixed(2), h: +(SPEC[type].h * s).toFixed(2) });
        got++;
      }
    }
  }
  return { trees, rng };
}

// --- Маленькие помощники геометрии --------------------------------------------
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();

// Отрезок-цилиндр между двумя точками (ветви, корни, брёвна).
function limb(a, b, r0, r1, seg = 5, vRep = 1) {
  _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = _a.length();
  if (len < 1e-4) return null;
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, true);
  _q.setFromUnitVectors(UP, _a.normalize());
  _b.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5);
  _m.compose(_b, _q, _s.set(1, 1, 1));
  g.applyMatrix4(_m);
  if (vRep !== 1) {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * vRep);
  }
  return g;
}

// Позиционирование/масштаб геометрии на месте (build-time, не в update).
function place(geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _m.compose(_a.set(x, y, z), _q, _s.set(sx, sy, sz));
  geo.applyMatrix4(_m);
  return geo;
}

// Ствол: сужающийся цилиндр с изгибом, комлевым утолщением и UV-повтором коры.
function trunkGeometry(o) {
  const h = o.h, r0 = o.r0, r1 = o.r1, seg = o.seg ?? 9, rings = o.rings ?? 6;
  const bendX = o.bendX ?? 0, bendZ = o.bendZ ?? 0, flare = o.flare ?? 0.4;
  const g = new THREE.CylinderGeometry(r1, r0, h, seg, rings, true);
  g.translate(0, h / 2, 0);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), t = y / h;
    const fl = 1 + flare * Math.pow(Math.max(0, 1 - t * 6.5), 2);
    pos.setXYZ(i, pos.getX(i) * fl + bendX * t * t, y, pos.getZ(i) * fl + bendZ * t * t);
  }
  g.computeVertexNormals();
  const uv = g.attributes.uv, uR = o.uRep ?? 2, vR = o.vRep ?? 4;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uR, uv.getY(i) * vR);
  return g;
}

// Вершинные цвета: мягкий градиент «тень → солнце» по нормали и положению.
function tintGeo(geo, dark, light, bias = 0.48) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ny = nor ? nor.getY(i) : 0.3;
    const t = clamp(bias + ny * 0.34 + 0.2 * Math.sin(x * 3.1 + y * 2.3 + z * 3.7), 0, 1);
    c.copy(dark).lerp(light, t);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

// Округлая «подушка» листвы/хвои/мха.
function blobGeo(x, y, z, sx, sy, sz, ry, detail, dark, light) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  place(g, x, y, z, 0, ry, 0, sx, sy, sz);
  return tintGeo(g, dark, light);
}

// --- Сосна ---------------------------------------------------------------------
function buildPine(rng) {
  const trunkParts = [trunkGeometry({ h: 8.15, r0: 0.235, r1: 0.05, seg: 9, rings: 6, bendX: 0.22, bendZ: -0.14, flare: 0.6, uRep: 2, vRep: 4.2 })];
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5 + rng.jitter(0.28);
    const rr = 0.42 + rng.range(0, 0.2);
    trunkParts.push(limb([Math.cos(a) * 0.13, 0.32, Math.sin(a) * 0.13], [Math.cos(a) * rr, -0.08, Math.sin(a) * rr], 0.115, 0.05, 5, 1));
  }
  const boughs = [], needles = [], needlesLow = [];
  const dark = new THREE.Color('#3f5230'), light = new THREE.Color('#a2a665');
  const darkLow = new THREE.Color('#3a4d2e'), lightLow = new THREE.Color('#8b9258');
  const tiers = [
    [4.35, 4, 2.12, 0.2], [5.0, 5, 2.02, 0.75], [5.66, 5, 1.78, 0.15],
    [6.28, 4, 1.5, 0.6], [6.84, 4, 1.14, 0.1], [7.32, 3, 0.78, 0.5],
  ];
  for (let ti = 0; ti < tiers.length; ti++) {
    const y = tiers[ti][0], n = tiers[ti][1], len0 = tiers[ti][2], off = tiers[ti][3];
    for (let k = 0; k < n; k++) {
      const a = off + k * TAU / n + rng.jitter(0.12);
      const len = len0 * (0.9 + rng.range(0, 0.2));
      const ca = Math.cos(a), sa = Math.sin(a);
      const ey = y + 0.34 * len * 0.5 + rng.range(-0.06, 0.08);
      const mx = ca * len * 0.5, mz = sa * len * 0.5, my = y + (ey - y) * 0.42;
      boughs.push(limb([ca * 0.045, y, sa * 0.045], [mx, my, mz], 0.056, 0.032, 5, 1.2));
      boughs.push(limb([mx, my, mz], [ca * len, ey, sa * len], 0.032, 0.011, 5, 1.2));
      const a2 = a + (k % 2 ? 0.52 : -0.52);
      boughs.push(limb([mx, my, mz], [mx + Math.cos(a2) * len * 0.34, my + 0.1, mz + Math.sin(a2) * len * 0.34], 0.024, 0.008, 4, 1));
      const tx = ca * len * 0.96, tz = sa * len * 0.96;
      const lx = 0.44 + len * 0.155, ly = 0.3 + len * 0.03, lz = 0.34 + len * 0.07;
      needles.push(blobGeo(tx, ey + 0.06, tz, lx, ly, lz, -a, 1, dark, light));
      if (ti < 4) needlesLow.push(blobGeo(ca * len * 0.58, my + 0.17, sa * len * 0.58, lx * 0.7, ly * 0.92, lz * 0.68, -a + 0.22, 0, darkLow, lightLow));
    }
  }
  // Верхушка: три «шапки» хвои.
  needles.push(blobGeo(0.16, 7.66, -0.1, 0.42, 0.34, 0.42, 0.4, 1, dark, light));
  needles.push(blobGeo(0.2, 7.98, -0.13, 0.33, 0.36, 0.33, 1.3, 1, dark, light));
  needles.push(blobGeo(0.22, 8.24, -0.14, 0.23, 0.31, 0.23, 2.2, 1, dark, light));
  return { trunk: merge(trunkParts), boughs: merge(boughs), needles: merge(needles), needlesLow: merge(needlesLow) };
}

// --- Ель -----------------------------------------------------------------------
// «Лапа» — сложенная вдоль хребта зазубренная пластина, сужающаяся к концу
// и провисающая вниз. Веер таких лап по ярусам даёт объёмный силуэт ели.
function firBlade(len, width, droop, dark, light) {
  const N = 4;
  const pos = [], col = [], uv = [];
  const c = new THREE.Color();
  const put = (x, y, z, t, u, v) => {
    pos.push(x, y, z); uv.push(u, v);
    c.copy(dark).lerp(light, t); col.push(c.r, c.g, c.b);
  };
  const tri = (p1, p2, p3) => {
    for (const p of [p1, p2, p3]) put(p[0], p[1], p[2], p[3], p[4], p[5]);
  };
  const st = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    const w = Math.sin(Math.PI * Math.pow(s, 0.72));
    const tooth = (i % 2 === 0) ? 1 : 0.56;
    const hw = width * (0.1 + 0.9 * w) * (i === 0 || i === N ? 0.28 : tooth);
    const cx = s * len, cy = -droop * s * s;
    st.push({
      c: [cx, cy + 0.045 * (1 - s * 0.5), 0, 0.12 + 0.42 * s, s, 0.5],
      l: [cx, cy - hw * 0.24, -hw, 0.3 + 0.66 * s, s, 0],
      r: [cx, cy - hw * 0.24, hw, 0.3 + 0.66 * s, s, 1],
    });
  }
  for (let i = 0; i < N; i++) {
    const a = st[i], b = st[i + 1];
    tri(a.c, b.l, a.l); tri(a.c, b.c, b.l);
    tri(a.c, a.r, b.r); tri(a.c, b.r, b.c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function buildSpruce(rng) {
  const trunkParts = [trunkGeometry({ h: 7.1, r0: 0.21, r1: 0.03, seg: 8, rings: 5, bendX: 0.05, bendZ: 0.04, flare: 0.35, uRep: 2, vRep: 4 })];
  const parts = [];
  const dark = new THREE.Color('#2b412c'), light = new THREE.Color('#7d9152');
  const tiers = [
    [0.98, 8, 2.05, 0.56, 0.5], [1.62, 8, 1.98, 0.54, 0.46], [2.26, 8, 1.86, 0.52, 0.42],
    [2.9, 7, 1.66, 0.5, 0.38], [3.5, 7, 1.46, 0.46, 0.34], [4.06, 6, 1.24, 0.42, 0.3],
    [4.6, 6, 1.02, 0.38, 0.26], [5.1, 5, 0.82, 0.33, 0.22], [5.56, 5, 0.64, 0.28, 0.18],
    [5.98, 4, 0.48, 0.23, 0.13], [6.36, 4, 0.34, 0.19, 0.09],
  ];
  for (let ti = 0; ti < tiers.length; ti++) {
    const [y, n, len, width, droop] = tiers[ti];
    const off = (ti % 2) * Math.PI / n + rng.jitter(0.1);
    for (let k = 0; k < n; k++) {
      const a = off + k * TAU / n + rng.jitter(0.07);
      const ca = Math.cos(a), sa = Math.sin(a);
      const ll = len * (0.9 + rng.range(0, 0.18));
      const bl = firBlade(ll, width, droop, dark, light);
      place(bl, ca * 0.05, y + rng.jitter(0.03), sa * 0.05, 0, -a, 0);
      parts.push(bl);
      if (ti < 7) {
        const a2 = a + Math.PI / n;
        const bl2 = firBlade(ll * 0.62, width * 0.82, droop * 0.9, dark, light);
        place(bl2, Math.cos(a2) * 0.06, y - 0.17 + rng.jitter(0.02), Math.sin(a2) * 0.06, 0, -a2, 0);
        parts.push(bl2);
      }
    }
  }
  // Остроконечная макушка.
  const apex = new THREE.ConeGeometry(0.27, 0.86, 7, 1, true);
  apex.translate(0, 6.97, 0);
  tintGeo(apex, dark, light, 0.35);
  parts.push(apex);
  return { trunk: merge(trunkParts), boughs: merge(parts) };
}

// --- Берёза --------------------------------------------------------------------
function buildBirch(rng) {
  const H = 7.5, BX = 0.62, BZ = 0.26;
  const bend = (t) => [BX * t * t, t * H, BZ * t * t];
  const trunkParts = [trunkGeometry({ h: H, r0: 0.145, r1: 0.03, seg: 9, rings: 8, bendX: BX, bendZ: BZ, flare: 0.4, uRep: 2, vRep: 5.2 })];
  for (let i = 0; i < 4; i++) {
    const a = i * TAU / 4 + rng.jitter(0.4), rr = 0.3 + rng.range(0, 0.16);
    trunkParts.push(limb([Math.cos(a) * 0.09, 0.25, Math.sin(a) * 0.09], [Math.cos(a) * rr, -0.06, Math.sin(a) * rr], 0.075, 0.03, 4, 1));
  }
  const darkParts = [trunkGeometry({ h: 0.42, r0: 0.2, r1: 0.145, seg: 9, rings: 1, bendX: 0, bendZ: 0, flare: 0.4, uRep: 2, vRep: 0.8 })];
  const leaf = [];
  const leafDark = new THREE.Color('#5d6f36'), leafLight = new THREE.Color('#b2b96a');
  const catDark = new THREE.Color('#7c6a37'), catLight = new THREE.Color('#c4a35b');
  for (let i = 0; i < 7; i++) {
    const t = 0.46 + i * 0.072 + rng.range(-0.012, 0.012);
    const a = i * 2.399 + 0.5 + rng.jitter(0.25);
    const ca = Math.cos(a), sa = Math.sin(a);
    const len = 1.75 - i * 0.15 + rng.range(-0.1, 0.1);
    const bp = bend(t);
    const s0 = [bp[0] + ca * 0.03, bp[1], bp[2] + sa * 0.03];
    const mx = bp[0] + ca * len * 0.56, my = bp[1] + len * 0.42, mz = bp[2] + sa * len * 0.56;
    const ex = bp[0] + ca * len, ey = bp[1] + len * 0.5 - 0.12, ez = bp[2] + sa * len;
    darkParts.push(limb(s0, [mx, my, mz], 0.036, 0.02, 5, 1.4));
    darkParts.push(limb([mx, my, mz], [ex, ey, ez], 0.02, 0.007, 4, 1.4));
    const a2 = a + (i % 2 ? 0.62 : -0.62);
    const tx = mx + Math.cos(a2) * len * 0.42, ty = my + len * 0.12, tz = mz + Math.sin(a2) * len * 0.42;
    darkParts.push(limb([mx, my, mz], [tx, ty, tz], 0.016, 0.005, 4, 1.2));
    const sc = 0.78 - i * 0.04;
    leaf.push(blobGeo(ex + rng.jitter(0.12), ey + 0.05 + rng.jitter(0.1), ez + rng.jitter(0.12), 0.64 * sc, 0.48 * sc, 0.64 * sc, rng.range(0, TAU), 1, leafDark, leafLight));
    leaf.push(blobGeo(ex * 0.75 + mx * 0.25 + rng.jitter(0.2), (ey + my) * 0.5 + 0.16 + rng.jitter(0.12), ez * 0.75 + mz * 0.25 + rng.jitter(0.2), 0.52 * sc, 0.4 * sc, 0.52 * sc, rng.range(0, TAU), 1, leafDark, leafLight));
    leaf.push(blobGeo(tx, ty, tz, 0.48 * sc, 0.5 * sc, 0.48 * sc, rng.range(0, TAU), 1, leafDark, leafLight));
    if (i % 2 === 0) leaf.push(blobGeo(tx + rng.jitter(0.08), ty - 0.22, tz + rng.jitter(0.08), 0.05, 0.16, 0.05, 0, 0, catDark, catLight));
  }
  const tp = bend(0.94);
  leaf.push(blobGeo(tp[0] + 0.05, tp[1] + 0.22, tp[2] + 0.03, 0.6, 0.55, 0.6, 0.6, 1, leafDark, leafLight));
  leaf.push(blobGeo(tp[0] - 0.25, tp[1] - 0.1, tp[2] + 0.16, 0.46, 0.44, 0.46, 1.7, 1, leafDark, leafLight));
  leaf.push(blobGeo(tp[0] + 0.28, tp[1] - 0.25, tp[2] - 0.18, 0.42, 0.42, 0.42, 2.2, 1, leafDark, leafLight));
  return { trunk: merge(trunkParts), branches: merge(darkParts), foliage: merge(leaf) };
}

// --- Сухостой ------------------------------------------------------------------
function buildSnag(rng) {
  const parts = [trunkGeometry({ h: 5.5, r0: 0.25, r1: 0.1, seg: 8, rings: 5, bendX: 0.28, bendZ: 0.12, flare: 0.35, uRep: 2, vRep: 3.2 })];
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5 + rng.jitter(0.4);
    const rr = 0.05 + rng.range(0, 0.07);
    parts.push(limb([0.28 + Math.cos(a) * 0.07, 5.38, 0.12 + Math.sin(a) * 0.07], [0.28 + Math.cos(a) * rr, 5.74 + rng.range(0, 0.42), 0.12 + Math.sin(a) * rr], 0.045, 0.006, 4, 1));
  }
  const limbs = [[2.65, 1.25, 0.6], [3.3, 1.05, 2.0], [3.9, 0.95, 4.0], [4.45, 0.8, 1.1], [4.9, 0.62, 3.1]];
  for (const [y0, len, a] of limbs) {
    const ca = Math.cos(a), sa = Math.sin(a);
    const bx = 0.28 * Math.pow(y0 / 5.5, 2), bz = 0.12 * Math.pow(y0 / 5.5, 2);
    const mx = bx + ca * len * 0.5, my = y0 + len * 0.24, mz = bz + sa * len * 0.5;
    const ex = bx + ca * len, ey = y0 + len * 0.3 + 0.1, ez = bz + sa * len;
    parts.push(limb([bx, y0, bz], [mx, my, mz], 0.04, 0.024, 5, 1));
    parts.push(limb([mx, my, mz], [ex, ey, ez], 0.024, 0.007, 4, 1));
    const a2 = a + (y0 > 3.5 ? 0.65 : -0.65);
    parts.push(limb([mx, my, mz], [mx + Math.cos(a2) * len * 0.42, my + 0.28, mz + Math.sin(a2) * len * 0.42], 0.018, 0.005, 4, 1));
  }
  return merge(parts);
}

// --- Пни, валежник, подстилка ---------------------------------------------------
function makeRingTexture() {
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#c9a577'; g.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2;
    for (let r = 60; r > 4; r -= 7) {
      g.strokeStyle = r % 14 === 0 ? 'rgba(88,58,32,.5)' : 'rgba(120,84,48,.35)';
      g.lineWidth = r % 14 === 0 ? 2 : 1;
      g.beginPath(); g.ellipse(cx, cy, r, r * 0.92, 0.3, 0, TAU); g.stroke();
    }
    g.strokeStyle = 'rgba(60,38,20,.55)'; g.lineWidth = 1.4;
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + 0.2;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * 12, cy + Math.sin(a) * 11);
      g.lineTo(cx + Math.cos(a) * 58, cy + Math.sin(a) * 54); g.stroke();
    }
    const gr = g.createRadialGradient(cx - 18, cy - 18, 4, cx, cy, 64);
    gr.addColorStop(0, 'rgba(255,232,190,.35)'); gr.addColorStop(1, 'rgba(70,45,22,.25)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, { clamp: true });
}

function buildStumps(rng) {
  const bark = [trunkGeometry({ h: 0.58, r0: 0.33, r1: 0.275, seg: 9, rings: 2, bendX: 0.03, bendZ: 0.02, flare: 0.55, uRep: 2, vRep: 1.2 })];
  for (let i = 0; i < 4; i++) {
    const a = i * TAU / 4 + rng.jitter(0.35), rr = 0.46 + rng.range(0, 0.14);
    bark.push(limb([Math.cos(a) * 0.2, 0.22, Math.sin(a) * 0.2], [Math.cos(a) * rr, -0.05, Math.sin(a) * rr], 0.12, 0.05, 5, 1));
  }
  const top = new THREE.CircleGeometry(0.276, 14);
  top.rotateX(-Math.PI / 2);
  top.translate(0, 0.585, 0);
  return { bark: merge(bark), top };
}

function discAt(cx, cy, cz, nx, ny, nz, radius) {
  const g = new THREE.CircleGeometry(radius, 12);
  _q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _a.set(nx, ny, nz).normalize());
  _m.compose(_b.set(cx, cy, cz), _q, _s.set(1, 1, 1));
  g.applyMatrix4(_m);
  return g;
}

function buildLogs(rng) {
  const bark = [], cut = [];
  const moss = [], fungi = [];
  for (const L of LOGS) {
    const ca = Math.cos(L.ang), sa = Math.sin(L.ang);
    const half = L.len / 2;
    const ax = L.x - ca * half, az = L.z - sa * half, bx = L.x + ca * half, bz = L.z + sa * half;
    const ay = groundHeight(ax, az) + L.r * 0.72, by = groundHeight(bx, bz) + L.r * 0.72;
    const mx = L.x + rng.jitter(0.07), my = (ay + by) * 0.5 + 0.03, mz = L.z + rng.jitter(0.07);
    bark.push(limb([ax, ay, az], [mx, my, mz], L.r * 1.04, L.r * 0.98, 9, 2.4));
    bark.push(limb([mx, my, mz], [bx, by, bz], L.r * 0.98, L.r * 0.86, 9, 2.4));
    for (let i = 0; i < 3; i++) {
      const s = 0.16 + i * 0.3 + rng.range(-0.03, 0.03);
      const px = ax + (bx - ax) * s, pz = az + (bz - az) * s, py = ay + (by - ay) * s + L.r * 0.55;
      const side = i % 2 ? 1 : -1;
      bark.push(limb([px, py, pz], [px + side * rng.range(0.16, 0.36), py + rng.range(0.22, 0.48), pz + rng.range(-0.26, 0.26)], L.r * 0.32, 0.012, 5, 1));
    }
    const slope = (by - ay) / L.len;
    cut.push(discAt(bx + ca * 0.012, by, bz + sa * 0.012, ca, slope, sa, L.r * 0.86));
    cut.push(discAt(ax - ca * 0.01, ay, az - sa * 0.01, -ca, -slope, -sa, L.r * 0.78));
    for (const [s, off] of [[0.3, 0.12], [0.52, -0.15], [0.72, 0.08]]) {
      const px = ax + (bx - ax) * s + sa * off, pz = az + (bz - az) * s - ca * off;
      const py = groundHeight(px, pz) + L.r * 1.72;
      moss.push({ x: px, y: py, z: pz, ry: rng.range(0, TAU), rx: rng.jitter(0.12), rz: rng.jitter(0.12), sx: rng.range(0.26, 0.44), sy: rng.range(0.06, 0.11), sz: rng.range(0.2, 0.34) });
    }
    for (const s of [0.42, 0.62]) {
      const px = ax + (bx - ax) * s, pz = az + (bz - az) * s;
      fungi.push({ x: px + sa * (L.r + 0.01) * (s > 0.5 ? -1 : 1), y: groundHeight(px, pz) + L.r * 1.35, z: pz - ca * (L.r + 0.01) * (s > 0.5 ? -1 : 1), ry: rng.range(0, TAU), rz: 0.2 });
    }
  }
  return { bark: merge(bark), cut: merge(cut), moss, fungi };
}

function buildLitter(rng, trees) {
  const twigPieces = [];
  for (let i = 0; i < 3; i++) {
    const a = i * TAU / 3 + rng.jitter(0.4), l = 0.34 + rng.range(0, 0.2);
    twigPieces.push(limb([0, 0.012, 0], [Math.cos(a) * l, 0.025, Math.sin(a) * l], 0.013, 0.005, 4, 1));
  }
  const twigs = [];
  for (let i = 0; i < 16; i++) {
    const t = rng.pick(trees);
    const a = rng.range(0, TAU), d = rng.range(0.55, 1.9);
    const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
    if (riverDistance(x, z) < 0.75 || isOpenArea(x, z)) continue;
    twigs.push({ x, y: groundHeight(x, z) + 0.025, z, ry: rng.range(0, TAU), rx: rng.jitter(0.08), rz: rng.jitter(0.08), sx: rng.range(0.7, 1.25), sy: 1, sz: rng.range(0.7, 1.25), color: rng.pick(['#b49b78', '#8d7457', '#c0a582', '#9c8364']) });
  }
  const cones = [];
  for (const t of trees) {
    if (t.type !== 'pine') continue;
    const n = 1 + rng.int(0, 1);
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, TAU), d = rng.range(0.8, 2.3);
      const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
      if (riverDistance(x, z) < 0.7 || distanceToPath(x, z) < 0.7) continue;
      if (x < -12.2 || x > 12.2 || z < -8.8 || z > 8.3) continue;
      const s = rng.range(0.8, 1.3);
      cones.push({ x, y: groundHeight(x, z) + 0.04 * s, z, ry: rng.range(0, TAU), rx: Math.PI / 2, rz: rng.range(-0.3, 0.3), sx: s, sy: s, sz: s, color: rng.pick(['#7b5632', '#6a4829', '#8a6238', '#5e4227']) });
    }
  }
  return { twigGeo: merge(twigPieces), twigs, cones };
}

// --- Материалы и шейдер ветра --------------------------------------------------
function makeSway(base, key, amp, treeH, timeU) {
  const m = base.clone();
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeU;
    shader.uniforms.uSway = { value: amp };
    shader.uniforms.uTreeH = { value: treeH };
    shader.vertexShader = 'uniform float uTime;\nuniform float uSway;\nuniform float uTreeH;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', [
      '#include <begin_vertex>',
      '#ifdef USE_INSTANCING',
      '  float fwPhase = instanceMatrix[3].x * 1.37 + instanceMatrix[3].z * 2.11;',
      '  float fwK = clamp(transformed.y / uTreeH, 0.0, 1.0);',
      '  float fwW = fwK * fwK;',
      '  transformed.x += (sin(uTime * 0.85 + fwPhase) + 0.34 * sin(uTime * 2.17 + fwPhase * 1.7)) * uSway * fwW;',
      '  transformed.z += cos(uTime * 0.71 + fwPhase * 1.31) * uSway * 0.7 * fwW;',
      '#endif',
    ].join('\n'));
  };
  m.customProgramCacheKey = () => 'fw-sway-' + key;
  return m;
}

// kit.instanced добавляет меш в группу только через opts.parent — оборачиваем.
function instanced(parent, geometry, material, transforms, opts = {}) {
  return kitInstanced(parent, geometry, material, transforms, { ...opts, parent });
}

function collectStats(group) {
  let draws = 0, tris = 0, instances = 0;
  group.traverse((o) => {
    if (o.isInstancedMesh || o.isMesh) {
      draws++;
      const g = o.geometry;
      const n = (g.index ? g.index.count : g.attributes.position.count) / 3;
      const c = o.isInstancedMesh ? o.count : 1;
      tris += Math.round(n * c);
      instances += c;
    }
  });
  return { draws, tris, instances };
}

// --- Сборка ---------------------------------------------------------------------
export function buildForest(ctx) {
  const group = new THREE.Group();
  group.name = 'forest';
  const { trees, rng } = placeTrees();
  const timeU = { value: 0 };

  const pine = trees.filter((t) => t.type === 'pine');
  const spruce = trees.filter((t) => t.type === 'spruce');
  const birch = trees.filter((t) => t.type === 'birch');

  // Общие трансформации для всех частей дерева (ствол + крона совпадают).
  const treeTransforms = (list) => list.map((t) => ({
    x: t.x, y: groundHeight(t.x, t.z) - 0.02, z: t.z,
    rx: rng.jitter(0.018), ry: rng.range(0, TAU), rz: rng.jitter(0.024),
    sx: t.s * rng.range(0.95, 1.06), sy: t.s, sz: t.s * rng.range(0.95, 1.06),
    color: rng.pick(TINTS),
  }));
  const pineT = treeTransforms(pine);
  const spruceT = treeTransforms(spruce);
  const birchT = treeTransforms(birch);

  // Молодые ёлочки (добавляются к инстансам елей).
  for (const [x, z] of SAPLINGS) {
    const sy = rng.range(0.25, 0.35);
    spruceT.push({
      x, y: groundHeight(x, z) - 0.015, z, rx: rng.jitter(0.02), ry: rng.range(0, TAU), rz: rng.jitter(0.03),
      sx: sy * rng.range(0.92, 1.05), sy, sz: sy * rng.range(0.92, 1.05), color: rng.pick(TINTS),
    });
  }

  // --- Геометрия шаблонов ---
  const pineGeo = buildPine(rng);
  const spruceGeo = buildSpruce(rng);
  const birchGeo = buildBirch(rng);
  const snagGeo = buildSnag(rng);
  const stumpGeo = buildStumps(rng);
  const logGeo = buildLogs(rng);
  const litter = buildLitter(rng, trees);
  const ringTex = makeRingTexture();

  // --- Материалы ---
  const needleMat = makeSway(std({ color: 0xffffff, vertexColors: true, roughness: 0.9, flatShading: true }), 'pineNeedles', 0.15, 8.55, timeU);
  const needleLowMat = makeSway(std({ color: 0xffffff, vertexColors: true, roughness: 0.9, flatShading: true }), 'pineNeedlesLow', 0.13, 8.55, timeU);
  const pineTrunkMat = makeSway(std({ map: ctx.tex.barkPine, color: 0xd9b48e, roughness: 0.96 }), 'pineTrunk', 0.045, 8.15, timeU);
  const pineBoughMat = makeSway(std({ map: ctx.tex.barkPine, color: 0xe8a468, roughness: 0.92 }), 'pineBoughs', 0.1, 8.55, timeU);
  const spruceTrunkMat = makeSway(std({ map: ctx.tex.barkPine, color: 0xb9a48c, roughness: 0.96 }), 'spruceTrunk', 0.03, 7.45, timeU);
  const spruceBoughMat = makeSway(std({ color: 0xffffff, vertexColors: true, roughness: 0.93, side: THREE.DoubleSide }), 'spruceBoughs', 0.085, 7.45, timeU);
  const birchTrunkMat = makeSway(std({ map: ctx.tex.barkBirch, color: 0xf4efe4, roughness: 0.88 }), 'birchTrunk', 0.11, 7.5, timeU);
  const birchBranchMat = makeSway(std({ color: 0x65523f, roughness: 0.95 }), 'birchBranches', 0.16, 7.95, timeU);
  const birchFoliageMat = makeSway(std({ color: 0xffffff, vertexColors: true, roughness: 0.9, flatShading: true }), 'birchFoliage', 0.21, 7.95, timeU);

  const snagMat = std({ map: ctx.tex.barkPine, color: 0xa79a88, roughness: 1 });
  const logBarkMat = std({ map: ctx.tex.barkPine, color: 0x9c8874, roughness: 1 });
  const cutMat = std({ map: ringTex, color: 0xffffff, roughness: 0.9 });
  const stumpTopMat = std({ map: ringTex, color: 0xf2e2c4, roughness: 0.9 });
  const mossMat = std({ color: 0xffffff, roughness: 1, flatShading: true, vertexColors: false });
  const twigMat = std({ color: 0xffffff, roughness: 1 });
  const coneMat = std({ color: 0xffffff, roughness: 0.92, flatShading: true });
  const fungiMat = std({ color: 0xffffff, roughness: 0.8, flatShading: true });

  // --- Инстансы ---
  instanced(group, pineGeo.trunk, pineTrunkMat, pineT, { name: 'pine-trunks', cast: true, receive: true });
  instanced(group, pineGeo.boughs, pineBoughMat, pineT, { name: 'pine-boughs', cast: true, receive: true });
  instanced(group, pineGeo.needles, needleMat, pineT, { name: 'pine-needles', cast: true, receive: true });
  instanced(group, pineGeo.needlesLow, needleLowMat, pineT, { name: 'pine-needles-low', cast: true, receive: true });

  instanced(group, spruceGeo.trunk, spruceTrunkMat, spruceT, { name: 'spruce-trunks', cast: true, receive: true });
  instanced(group, spruceGeo.boughs, spruceBoughMat, spruceT, { name: 'spruce-boughs', cast: true, receive: true });

  instanced(group, birchGeo.trunk, birchTrunkMat, birchT, { name: 'birch-trunks', cast: true, receive: true });
  instanced(group, birchGeo.branches, birchBranchMat, birchT, { name: 'birch-branches', cast: true, receive: true });
  instanced(group, birchGeo.foliage, birchFoliageMat, birchT, { name: 'birch-foliage', cast: true, receive: true });

  // --- Сухостои ---
  const snagT = SNAGS.map((g) => ({
    x: g.x, y: groundHeight(g.x, g.z) - 0.02, z: g.z, rx: 0.02, ry: g.ry, rz: -0.025,
    sx: g.s, sy: g.s, sz: g.s, color: '#e6dfd2',
  }));
  instanced(group, snagGeo, snagMat, snagT, { name: 'snags', cast: true, receive: true });

  // --- Пни ---
  const stumpT = STUMPS.map((g) => ({
    x: g.x, y: groundHeight(g.x, g.z) - 0.03, z: g.z, rx: 0.015, ry: g.ry, rz: -0.02,
    sx: g.s, sy: g.s, sz: g.s, color: '#e9e1d2',
  }));
  instanced(group, stumpGeo.bark, snagMat, stumpT, { name: 'stump-bark', cast: true, receive: true });
  instanced(group, stumpGeo.top, stumpTopMat, stumpT, { name: 'stump-tops', cast: false, receive: true });

  // --- Валежник ---
  const logMesh = new THREE.Mesh(logGeo.bark, logBarkMat);
  logMesh.name = 'fallen-logs'; logMesh.castShadow = true; logMesh.receiveShadow = true;
  group.add(logMesh);
  const cutMesh = new THREE.Mesh(logGeo.cut, cutMat);
  cutMesh.name = 'log-cuts'; cutMesh.castShadow = false; cutMesh.receiveShadow = true;
  group.add(cutMesh);

  // --- Мох, грибы, подстилка ---
  const mossT = logGeo.moss.map((m) => ({ ...m, color: rng.pick(['#c9d3a2', '#b2bf8c', '#d7d8a9', '#a4b481', '#c1c794']) }));
  // Мох у комлей и на пнях.
  for (let i = 0; i < 10; i++) {
    const t = trees[(i * 4 + 1) % trees.length];
    const a = rng.range(0, TAU), d = rng.range(0.3, 0.6);
    const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
    mossT.push({ x, y: groundHeight(x, z) + 0.035, z, ry: rng.range(0, TAU), rx: 0, rz: 0, sx: rng.range(0.22, 0.42), sy: rng.range(0.05, 0.09), sz: rng.range(0.18, 0.32), color: rng.pick(['#bcc998', '#a6b684', '#d0d3a3']) });
  }
  for (const g of STUMPS) {
    mossT.push({ x: g.x + 0.14, y: groundHeight(g.x, g.z) + 0.57 * g.s, z: g.z - 0.1, ry: rng.range(0, TAU), rx: 0, rz: 0, sx: 0.16 * g.s, sy: 0.045, sz: 0.13 * g.s, color: '#bcc998' });
  }
  instanced(group, new THREE.IcosahedronGeometry(1, 1), mossMat, mossT, { name: 'moss-clumps', cast: false, receive: true });

  const fungusT = logGeo.fungi.map((f) => ({ ...f, sx: 0.11, sy: 0.04, sz: 0.08, color: rng.pick(['#cf9a58', '#ddd0ab', '#c58c4c', '#e0cfa6']) }));
  // Грибы-трутовики на сухостое.
  for (const g of SNAGS) {
    for (const dy of [1.85, 2.45, 3.05]) {
      const a = rng.range(0, TAU);
      fungusT.push({ x: g.x + Math.cos(a) * 0.26 * g.s, y: groundHeight(g.x, g.z) + dy * g.s, z: g.z + Math.sin(a) * 0.26 * g.s, ry: -a, rz: 0.15, sx: 0.1 * g.s, sy: 0.035, sz: 0.075 * g.s, color: rng.pick(['#cf9a58', '#ddd0ab', '#c58c4c']) });
    }
  }
  instanced(group, new THREE.SphereGeometry(1, 8, 4, 0, TAU, 0, Math.PI * 0.55), fungiMat, fungusT, { name: 'shelf-fungi', cast: false, receive: true });

  instanced(group, litter.twigGeo, twigMat, litter.twigs, { name: 'dead-twigs', cast: false, receive: true });
  instanced(group, new THREE.ConeGeometry(0.05, 0.15, 6), coneMat, litter.cones, { name: 'pine-cones', cast: false, receive: true });

  // --- Метаданные для QA/отчёта ---
  const stats = collectStats(group);
  group.userData = {
    trees: trees.map((t) => ({ type: t.type, x: t.x, z: t.z, s: t.s, h: t.h })),
    counts: { trees: trees.length, pines: pine.length, spruces: spruce.length, birches: birch.length, saplings: SAPLINGS.length, snags: SNAGS.length, logs: LOGS.length, stumps: STUMPS.length },
    stats,
  };

  function update(t, dt) {
    timeU.value = t;
  }
  return { group, update };
}
