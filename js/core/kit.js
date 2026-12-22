// miniForestCamp · js/core/kit.js
// Небольшой набор строительных помощников для процедурной миниатюры.
// Только чистые функции и обёртки над Three.js — без глобального состояния.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export { mergeGeometries };
export const TAU = Math.PI * 2;
export const PI = Math.PI;
export const DEG = Math.PI / 180;

// ---- Математика и случайность ------------------------------------------------
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a));
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const fract = (v) => v - Math.floor(v);
export const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));
export const dampAngle = (cur, target, lambda, dt) => {
  let d = (target - cur) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return cur + d * (1 - Math.exp(-lambda * dt));
};
export const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t), 3);
export const easeInOutCubic = (t) => {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

export function hash1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
export function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
// Гладкий value-noise 0..1.
export function noise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
export function fbm2(x, z, octaves = 4, gain = 0.5, lac = 2.03) {
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x * freq + i * 17.3, z * freq - i * 9.1);
    norm += amp; amp *= gain; freq *= lac;
  }
  return sum / norm;
}

// Простой детерминированный ГПСЧ (mulberry32) с удобными методами.
export function mulberry32(seed = 1) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function makeRng(seed = 1) {
  const next = mulberry32(seed);
  return {
    next,
    range: (a, b) => a + (b - a) * next(),
    int: (a, b) => Math.floor(a + (b - a + 1) * next()),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
    sign: () => (next() < 0.5 ? -1 : 1),
    jitter(amount = 1) { return (next() * 2 - 1) * amount; },
  };
}
export function pickWeighted(rng, items, weightOf = (x) => x.weight || 1) {
  let total = 0;
  for (const it of items) total += weightOf(it);
  let r = rng.next() * total;
  for (const it of items) { r -= weightOf(it); if (r <= 0) return it; }
  return items[items.length - 1];
}

// ---- Текстуры и цвета ---------------------------------------------------------
// Рисуем canvas и оборачиваем в CanvasTexture с разумными настройками.
export function canvasTexture(w, h, paint, opts = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d');
  paint(g, w, h, canvas);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (opts.repeat) tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  tex.anisotropy = opts.anisotropy ?? 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Клон текстуры с независимым повтором (общий canvas, свой repeat).
export function repeatTexture(texture, rx = 1, ry = 1) {
  const t = texture.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

export function srgb(hex) { return new THREE.Color(hex); }
export function colorMix(a, b, t) { return new THREE.Color(a).lerp(new THREE.Color(b), t); }

// ---- Материалы ----------------------------------------------------------------
// Обёртка над MeshStandardMaterial: приятная шероховатость по умолчанию.
export function std(opts = {}) {
  return new THREE.MeshStandardMaterial({
    roughness: 0.86, metalness: 0.0, ...opts,
  });
}
export function matte(color, opts = {}) { return std({ color, roughness: 0.94, ...opts }); }
export function woodMat(color, map = null, opts = {}) {
  return std({ color, map, roughness: 0.82, ...opts });
}
export function glowMat(color, intensity = 1.5, opts = {}) {
  return std({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.5, ...opts });
}
export function glassMat(opts = {}) {
  return new THREE.MeshStandardMaterial({
    color: 0x9fc5ce, roughness: 0.12, metalness: 0.1,
    transparent: true, opacity: 0.42, side: THREE.DoubleSide, ...opts,
  });
}

// ---- Геометрия и объекты ------------------------------------------------------
export function group(name = 'group', parent = null) {
  const g = new THREE.Group();
  g.name = name;
  if (parent) parent.add(g);
  return g;
}
// Псевдоним для модулей, где имя group конфликтует с локальными переменными.
export const newGroup = group;

export function mesh(geometry, material, opts = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.name = opts.name || '';
  m.position.set(opts.x ?? 0, opts.y ?? 0, opts.z ?? 0);
  m.rotation.set(opts.rx ?? 0, opts.ry ?? 0, opts.rz ?? 0);
  if (opts.scale !== undefined) {
    if (Array.isArray(opts.scale)) m.scale.set(...opts.scale);
    else m.scale.setScalar(opts.scale);
  } else {
    m.scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
  }
  m.castShadow = opts.cast ?? true;
  m.receiveShadow = opts.receive ?? true;
  if (opts.renderOrder !== undefined) m.renderOrder = opts.renderOrder;
  if (opts.parent) opts.parent.add(m);
  return m;
}

export function box(parent, w, h, d, material, x = 0, y = 0, z = 0, opts = {}) {
  const geo = new THREE.BoxGeometry(w, h, d);
  return mesh(geo, material, { ...opts, x, y, z, parent });
}

export function cyl(parent, rTop, rBottom, h, material, x = 0, y = 0, z = 0, opts = {}) {
  const seg = opts.seg ?? 12;
  const geo = new THREE.CylinderGeometry(rTop, rBottom, h, seg, opts.hSeg ?? 1, opts.open ?? false);
  return mesh(geo, material, { ...opts, x, y, z, parent });
}

export function sphere(parent, radius, material, x = 0, y = 0, z = 0, opts = {}) {
  const geo = new THREE.SphereGeometry(radius, opts.seg ?? 14, opts.segH ?? 10);
  return mesh(geo, material, { ...opts, x, y, z, parent });
}

export function plane(parent, w, h, material, x = 0, y = 0, z = 0, opts = {}) {
  const geo = new THREE.PlaneGeometry(w, h, opts.segW ?? 1, opts.segH ?? 1);
  return mesh(geo, material, { ...opts, x, y, z, parent, cast: opts.cast ?? false });
}

export function torus(parent, r, tube, material, x = 0, y = 0, z = 0, opts = {}) {
  const geo = new THREE.TorusGeometry(r, tube, opts.seg ?? 8, opts.tubularSeg ?? 20, opts.arc ?? TAU);
  return mesh(geo, material, { ...opts, x, y, z, parent });
}

export function cone(parent, r, h, material, x = 0, y = 0, z = 0, opts = {}) {
  const geo = new THREE.ConeGeometry(r, h, opts.seg ?? 10, opts.hSeg ?? 1, opts.open ?? false);
  return mesh(geo, material, { ...opts, x, y, z, parent });
}

// Брус/бревно/канат между двумя точками A и B (массивы [x,y,z] или Vector3).
const _up = new THREE.Vector3(0, 1, 0);
export function beam(parent, a, b, r, material, opts = {}) {
  const va = Array.isArray(a) ? new THREE.Vector3(...a) : a.clone();
  const vb = Array.isArray(b) ? new THREE.Vector3(...b) : b.clone();
  const dir = vb.clone().sub(va);
  const len = dir.length();
  if (len < 1e-5) return null;
  const r2 = opts.r2 ?? r;
  const seg = opts.seg ?? 7;
  const geo = opts.geo || new THREE.CylinderGeometry(r2, r, len, seg, opts.hSeg ?? 1, opts.open ?? false);
  const m = new THREE.Mesh(geo, material);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(_up, dir.normalize());
  m.name = opts.name || '';
  m.castShadow = opts.cast ?? true;
  m.receiveShadow = opts.receive ?? true;
  if (opts.parent) opts.parent.add(m);
  return m;
}

// Труба/шланг/верёвка по массиву точек.
export function tube(parent, points, radius, material, opts = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (Array.isArray(p) ? new THREE.Vector3(...p) : p)));
  const geo = new THREE.TubeGeometry(curve, opts.segments ?? 24, radius, opts.radialSegments ?? 5, opts.closed ?? false);
  return mesh(geo, material, { ...opts, parent });
}

// Кривая из Catmull-Rom для троп, верёвок, дыма.
export function smoothPath(points, samples = 32, tension = 0.5) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (Array.isArray(p) ? new THREE.Vector3(...p) : p)), false, 'catmullrom', tension);
  return curve.getPoints(samples);
}

export function setShadows(object, cast = true, receive = true) {
  object.traverse((o) => {
    if (o.isMesh || o.isInstancedMesh) { o.castShadow = cast; o.receiveShadow = receive; }
  });
  return object;
}

// Преобразовать геометрию и вернуть её (для последующего слияния).
export function transformed(geometry, t = {}) {
  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3(t.x ?? 0, t.y ?? 0, t.z ?? 0);
  const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0));
  const scl = new THREE.Vector3(t.sx ?? t.scale ?? 1, t.sy ?? t.scale ?? 1, t.sz ?? t.scale ?? 1);
  m.compose(pos, quat, scl);
  const g = geometry.clone();
  g.applyMatrix4(m);
  return g;
}

// Слить статические геометрии в одну (материал должен быть общим).
export function merge(geometries, useGroups = false) {
  const clean = geometries.filter(Boolean).map((g) => (g.index ? g.toNonIndexed() : g));
  return mergeGeometries(clean, useGroups);
}

// Инстансинг: transforms — массив {x,y,z,rx,ry,rz,sx,sy,sz,scale,color}.
export function instanced(parent, geometry, material, transforms, opts = {}) {
  const count = transforms.length;
  const im = new THREE.InstancedMesh(geometry, material, Math.max(1, count));
  im.name = opts.name || '';
  im.castShadow = opts.cast ?? true;
  im.receiveShadow = opts.receive ?? true;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const t = transforms[i];
    dummy.position.set(t.x ?? 0, t.y ?? 0, t.z ?? 0);
    dummy.rotation.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0);
    const s = t.scale ?? 1;
    dummy.scale.set(t.sx ?? s, t.sy ?? s, t.sz ?? s);
    dummy.updateMatrix();
    im.setMatrixAt(i, dummy.matrix);
    if (t.color !== undefined) im.setColorAt(i, color.set(t.color));
  }
  im.count = count;
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.computeBoundingSphere();
  const target = parent || opts.parent;
  if (target) target.add(im);
  return im;
}

// Дуговой сектор из плоского кольца (удобно для козырьков, троп, лепестков).
export function ringSector(innerR, outerR, a0, a1, segments = 12) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, a0, a1, false);
  shape.absarc(0, 0, innerR, a1, a0, true);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape, segments);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

// Плоский многоугольник по точкам [x,z] (для заплат, луж, половиков).
export function flatPolygon(points, y = 0) {
  const shape = new THREE.Shape();
  points.forEach((p, i) => { if (i === 0) shape.moveTo(p[0], -p[1]); else shape.lineTo(p[0], -p[1]); });
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y, 0);
  return geo;
}

// Радиальный мягкий спрайт (искры, дым, светлячки, блики).
export function glowSprite(parent, texture, opts = {}) {
  const mat = new THREE.SpriteMaterial({
    map: texture, color: opts.color ?? 0xffffff,
    transparent: true, opacity: opts.opacity ?? 1,
    blending: opts.blending ?? THREE.AdditiveBlending,
    depthWrite: false, depthTest: opts.depthTest ?? true,
    toneMapped: opts.toneMapped ?? false,
  });
  const s = new THREE.Sprite(mat);
  s.position.set(opts.x ?? 0, opts.y ?? 0, opts.z ?? 0);
  const sc = opts.scale ?? 1;
  s.scale.set(sc, sc, 1);
  s.renderOrder = opts.renderOrder ?? 5;
  s.name = opts.name || 'glow';
  if (parent) parent.add(s);
  return s;
}

// Мягкий круглый спрайт-дымка/облако (не аддитивный).
export function softSprite(parent, texture, opts = {}) {
  const mat = new THREE.SpriteMaterial({
    map: texture, color: opts.color ?? 0xffffff,
    transparent: true, opacity: opts.opacity ?? 1,
    depthWrite: false, depthTest: opts.depthTest ?? true,
    toneMapped: opts.toneMapped ?? true,
  });
  const s = new THREE.Sprite(mat);
  s.position.set(opts.x ?? 0, opts.y ?? 0, opts.z ?? 0);
  const sc = opts.scale ?? 1;
  s.scale.set(sc, sc, 1);
  s.renderOrder = opts.renderOrder ?? 3;
  s.name = opts.name || 'soft';
  if (parent) parent.add(s);
  return s;
}

// Обёртка для поиска объекта по имени внутри группы.
export function findByName(root, name) {
  let found = null;
  root.traverse((o) => { if (!found && o.name === name) found = o; });
  return found;
}

// Детерминированная точка в круге (для россыпей камней, цветов, искр).
export function discPoint(rng, radius) {
  const a = rng.next() * TAU, r = Math.sqrt(rng.next()) * radius;
  return [Math.cos(a) * r, Math.sin(a) * r];
}

export function setEmissive(material, color, intensity = 0, base = 0) {
  if (!material) return;
  if (material.emissive) material.emissive.set(color);
  material.emissiveIntensity = base + intensity;
  return material;
}

export function cloneMat(material, patch = {}) {
  const m = material.clone();
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'color' || k === 'emissive') m[k].set(v);
    else m[k] = v;
  }
  return m;
}

export const _v = new THREE.Vector3();
export const _v2 = new THREE.Vector3();
export const _q = new THREE.Quaternion();
