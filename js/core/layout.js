// miniForestCamp · js/core/layout.js
// Единая геометрия мира: координаты, река, тропы, высоты и ракурсы.
// Мир: +X — вправо (к реке), +Z — к зрителю (к реке спереди), +Y — вверх.
// Все крупные объекты стоят на y≈0 в открытых полянах; лес растёт по краям.

export const WORLD = {
  minX: -12.5, maxX: 12.5,
  minZ: -9.2, maxZ: 9.8,
  waterY: -0.36,
  baseBottomY: -1.55,
  clearHeight: 0,
};

export const RIVER = {
  z0: -9.4, z1: 10.2,
  // Плавная излучина: сзади справа — к переднему центру.
  centerX(z) { return 7.8 - 0.38 * z - 0.008 * z * z; },
  halfWidth(z) { return 1.82 + 0.14 * Math.sin(z * 0.45); },
  // Нормаль к берегу (приблизительная, для течения).
  flowAngle(z) { return Math.atan2(-0.38 - 0.016 * z, 1); },
  shoreLeft(z) { return this.centerX(z) - this.halfWidth(z); },
  shoreRight(z) { return this.centerX(z) + this.halfWidth(z); },
};

export const CABIN = {
  // Сруб: передняя стена z = -0.25, задняя z = -4.25, фронтон смотрит на +Z.
  cx: -2.9, cz: -2.25,
  leftX: -5.65, rightX: -0.15,
  backZ: -4.25, frontZ: -0.25,
  ridgeX: -2.9,
  floorY: 0.22,
  wallTopY: 2.62,
  ridgeY: 4.32,
  eaveY: 2.72,
  roofOverhang: 0.55,
  // Крыльцо выступает вперёд; ступени — по центру.
  porchLeftX: -6.02, porchRightX: 0.32,
  porchFrontZ: 2.0,
  porchDeckY: 0.3,
  stepsX0: -2.98, stepsX1: -1.76,
  stepsZ0: 2.0, stepsZ1: 2.86,
  doorX: -3.58,
  frontWindowX: -1.48,
  sideWindowZ: -2.05,
  chimneyX: 0.22, chimneyZ: -3.2,
  ridgeTopY: 4.3,
};

export const FIRE = {
  x: -7.35, z: 3.55,
  radius: 1.02,
  // Места для сидения вокруг очага (центры и ориентация бревна по Z).
  seats: [
    { x: -8.98, z: 3.42, ry: 0.12, len: 1.9 },
    { x: -7.2, z: 5.04, ry: Math.PI / 2 + 0.08, len: 1.85 },
    { x: -5.95, z: 2.62, ry: 0.8, len: 1.1 },
  ],
  tripodTopY: 2.25,
  pot: { x: -7.35, z: 3.55, y: 0.75 },
};

export const WOODPILE = {
  cx: -9.15, cz: -0.9,
  width: 3.7, depth: 1.35,
  frontZ: -0.22, backZ: -1.58,
  roofTopY: 2.25,
  chopBlock: { x: -6.72, z: -0.52 },
  anchor: [-9.15, 1.65, -0.45],
};

export const BARREL = {
  x: 1.06, z: 0.38,
  radius: 0.42, height: 1.05,
  anchor: [1.06, 1.18, 0.38],
  bucket: { x: 1.72, z: 0.66 },
};

export const CAT = {
  name: 'Ерофей',
  // Кот отдыхает на краю крыльца (y задаёт модуль кота).
  home: { x: -0.06, z: 1.46 },
  // Миска/дощечка с рыбой — на траве справа от крыльца.
  plate: { x: 1.72, z: 1.62 },
  anchor: [0.76, 0.86, 1.55],
  bed: { x: 1.15, z: 2.08 },
};

export const DOCK = {
  // Мостки идут от левого берега вправо, поперёк реки.
  x0: 3.18, x1: 6.42, z: 4.42,
  width: 1.08,
  headX: 5.35, headWidth: 1.95,
  deckY: 0.16,
  anchor: [5.5, 1.05, 4.42],
  bench: { x: 3.95, z: 3.78 },
  rodSpot: { x: 5.96, z: 4.5 },
};

export const BOAT = {
  x: 5.18, z: 5.62,
  ry: -0.12,
  anchor: [5.18, 0.45, 5.62],
  // Куда уплывает лодка, если её отвязать.
  drift: { x: 5.5, z: 7.05 },
};

export const TRAIL = {
  sign: { x: -4.72, z: 2.78 },
  anchor: [-4.72, 2.1, 2.78],
  lanterns: [
    [-6.45, 1.42], [-8.15, 1.2], [-9.72, 1.42], [-10.86, 0.62], [-11.45, -0.42],
  ],
};

// Полилинии троп (x,z). Используются и для текстуры земли, и для расстановки.
export const PATHS = {
  toRiver: [
    [-2.37, 2.82], [-2.1, 3.2], [-1.2, 3.33], [0.05, 3.22], [1.1, 3.38],
    [2.05, 3.72], [2.82, 4.0], [3.32, 4.32],
  ],
  intoForest: [
    [-2.37, 2.82], [-3.25, 2.48], [-4.22, 2.32], [-5.15, 2.12], [-5.9, 1.66],
    [-6.72, 1.32], [-7.82, 1.24], [-8.92, 1.5], [-9.92, 1.33], [-10.76, 0.64],
    [-11.34, -0.28], [-11.82, -1.2],
  ],
  fireSpur: [
    [-4.86, 2.25], [-5.45, 2.56], [-6.02, 2.82], [-6.44, 3.02],
  ],
  woodSpur: [
    [-9.98, 1.34], [-9.72, 0.74], [-9.4, 0.2], [-9.22, -0.08],
  ],
  steps: [[-2.37, 2.82], [-2.37, 2.25]],
};

export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

// Детерминированный шум для рельефа и текстур (без внешних зависимостей).
function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function pointSegmentDistance(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  let t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

export function distanceToPath(x, z, only) {
  let best = Infinity;
  for (const [name, pts] of Object.entries(PATHS)) {
    if (only && name !== only) continue;
    for (let i = 0; i < pts.length - 1; i++) {
      const d = pointSegmentDistance(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      if (d < best) best = d;
    }
  }
  return best;
}

export function riverDistance(x, z) {
  return Math.abs(x - RIVER.centerX(z)) - RIVER.halfWidth(z);
}

// Открытые поляны и коридоры, где нельзя ставить деревья и крупный кустарник.
export function isOpenArea(x, z) {
  if (x > -7.2 && x < 1.7 && z > -5.5 && z < 3.0) return true;       // сруб + крыльцо
  if (Math.hypot(x - FIRE.x, z - FIRE.z) < 3.15) return true;       // поляна костра
  if (x > -11.5 && x < -6.0 && z > -2.5 && z < 1.0) return true;    // поленница и колка
  if (x > -0.6 && x < 3.2 && z > -0.45 && z < 3.0) return true;     // бочка, кот, миска
  if (x > 2.6 && x < 7.3 && z > 3.0 && z < 6.5) return true;        // мостки и лодка
  if (riverDistance(x, z) < 0.9) return true;                       // река и берег
  if (distanceToPath(x, z) < 1.08) return true;                     // тропы
  return false;
}

// Высота земли. Вся поляна — около нуля; сзади и слева поднимаются лесные склоны,
// русло реки опускается ниже уровня воды.
export function groundHeight(x, z) {
  const hw = RIVER.halfWidth(z);
  const d = Math.abs(x - RIVER.centerX(z));
  const bank = smoothstep(hw - 0.66, hw + 0.62, d); // 0 — русло, 1 — суша

  // Склоны по краям диорамы.
  let land = 0;
  land += smoothstep(0, 1, clamp((-z - 5.7) / 2.8, 0, 1)) * 0.95;
  land += smoothstep(0, 1, clamp((-x - 10.05) / 2.3, 0, 1)) * 0.55;
  land += smoothstep(0, 1, clamp((x - 9.7) / 2.6, 0, 1)) * 0.28;

  // Мягкая неровность только вне полян и троп.
  if (!isOpenArea(x, z)) {
    land += (vnoise(x * 0.62 + 13.4, z * 0.62 - 7.1) - 0.5) * 0.22;
  }

  // Русло: глубина около 0.95 м, с небольшими вариациями.
  const depth = -0.98 + 0.08 * Math.sin(x * 1.7 + z * 1.1) + 0.06 * vnoise(x * 1.9, z * 1.9);
  return lerp(depth, land, bank);
}

// Хелпер: точка на земле.
export function onGround(x, z, raise = 0) {
  return [x, groundHeight(x, z) + raise, z];
}

// Камера: сферические ракурсы. Позиция и цель в мировых координатах.
// fov подобран под 35–40° «диорамного» объектива; на мобильных main.js отодвигает камеру.
export const VIEWS = {
  overview: { pos: [16.6, 9.2, 19.6], target: [0.0, 2.2, -0.2], fov: 36, label: 'Обзор' },
  cabin:    { pos: [4.35, 3.95, 7.5], target: [-2.75, 2.05, 0.45], fov: 32, label: 'Домик' },
  fire:     { pos: [-0.55, 3.15, 9.15], target: [-7.1, 0.92, 3.45], fov: 32, label: 'Костёр' },
  woodpile: { pos: [-3.8, 3.6, 5.8], target: [-8.5, 0.9, -0.6], fov: 33, label: 'Поленница' },
  barrel:   { pos: [5.55, 3.2, 4.25], target: [1.32, 0.9, 0.5], fov: 33, label: 'Бочка' },
  cat:      { pos: [3.0, 1.78, 3.5], target: [0.85, 0.55, 1.6], fov: 38, label: 'Кот' },
  dock:     { pos: [10.95, 3.25, 9.35], target: [5.05, 0.12, 4.55], fov: 32, label: 'Причал' },
  boat:     { pos: [11.2, 2.45, 10.25], target: [5.05, 0.3, 5.5], fov: 32, label: 'Лодка' },
  trail:    { pos: [-0.9, 2.9, 6.6], target: [-8.15, 1.45, 0.65], fov: 33, label: 'Тропа' },
};

export function overviewOnMobile(aspect) {
  // Центр между крайними метками костра и причала, запас по ширине для узких телефонов.
  const fov = Math.max(39, 2 * Math.atan(0.17 / aspect) * 180 / Math.PI);
  return { pos: [18.5, 13.8, 25.15], target: [-2.4, 1.7, 1.55], fov };
}

// Точка интереса для меток-хотспотов (мировые координаты).
export const HOTSPOT_ANCHORS = {
  cabin: [-2.9, 3.35, 0.15],
  campfire: [-7.35, 1.5, 3.55],
  woodpile: WOODPILE.anchor,
  barrel: BARREL.anchor,
  cat: CAT.anchor,
  dock: DOCK.anchor,
  boat: BOAT.anchor,
  trail: TRAIL.anchor,
};
