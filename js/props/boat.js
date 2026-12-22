// Плоскодонка «Тихая заводь». Ось X от транца к носу, борт у причала — со стороны −Z.
import * as THREE from 'three';
import { BOAT, WORLD, DOCK } from '../core/layout.js';
import { TAU, lerp, std } from '../core/kit.js';

const HALF = Math.PI / 2;
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const ring = (r, t, arc = TAU) => new THREE.TorusGeometry(r, t, 5, 16, arc);
// Сечения: X, полуширина по планширю, высота борта, высота киля.
// Настил, банки, обшивка и палубы используют одни и те же линии шпангоутов.
const frames = [
  [-1, 0.298, 0.246, -0.084], [-0.82, 0.33, 0.234, -0.11], [-0.75, 0.341, 0.23, -0.12],
  [-0.51, 0.37, 0.22, -0.124], [-0.32, 0.383, 0.215, -0.124], [-0.12, 0.39, 0.212, -0.124],
  [0.12, 0.39, 0.212, -0.124], [0.3, 0.368, 0.22, -0.118], [0.48, 0.317, 0.234, -0.103],
  [0.53, 0.295, 0.24, -0.094], [0.69, 0.216, 0.264, -0.067], [0.83, 0.136, 0.29, -0.036],
  [0.935, 0.077, 0.306, -0.012], [1, 0.038, 0.31, -0.003],
];

// Сшиваем пары кромок по длине. Верхние поверхности идут от −Z к +Z.
function strip(rows, along = 0) {
  const pos = [], uv = [], index = [];
  for (let i = 0; i < rows.length; i++) {
    const [a, b] = rows[i];
    pos.push(...a, ...b);
    uv.push(a[along], 0, b[along], 1);
    if (i) {
      const p = i * 2 - 2;
      index.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function planking(B, M) {
  const wood = std({ map: M.woodFine.map, color: 0xe9b479, roughness: 0.74, side: THREE.DoubleSide });
  const paint = std({ color: 0x326456, roughness: 0.7, side: THREE.DoubleSide });
  const trim = M.cream.clone(); trim.side = THREE.DoubleSide;
  wood.name = 'hull'; paint.name = 'hull-band'; trim.name = 'hull-trim';
  // Тёмная зелёная краска и светлая ватерлиния — пояса обшивки, не накладные плоскости.
  const profile = frames.map(([x, w, top, bottom]) => [
    [x, top, w], [x, top - 0.088, w * 0.955], [x, top - 0.104, w * 0.947],
    [x, 0, w * 0.846], [x, bottom, w * 0.62],
  ]);
  const pair = ([x, y, w]) => [[x, y, -w], [x, y, w]];
  for (const sign of [-1, 1]) {
    for (const [j, mat] of [paint, trim, wood, wood].entries()) {
      B.add(mat, strip(profile.map((row) => {
        const [x, y, z] = row[j], [, y1, z1] = row[j + 1];
        const a = [x, y, z * sign], b = [x, y1, z1 * sign];
        return sign > 0 ? [a, b] : [b, a];
      })));
    }
    B.tube(M.woodDeep, frames.map(([x, w, top]) => [x, top + 0.009, sign * w]), 0.024, 30, 7);
    for (const [x, w, top] of frames.slice(1, -2)) {
      B.add(M.brass, new THREE.SphereGeometry(0.009, 6, 4), x, top - 0.045, sign * (w * 0.978 + 0.002));
    }
    // Восьмилучевая роза ветров на зелёном поясе.
    const star = new THREE.Shape();
    for (let j = 0; j < 16; j++) {
      const a = j * TAU / 16, r = j % 2 ? 0.013 : j % 4 ? 0.022 : 0.036;
      const x = 1.65 * r * Math.cos(a), y = r * Math.sin(a);
      if (j) star.lineTo(x, y); else star.moveTo(x, y);
    }
    star.closePath();
    B.add(trim, new THREE.ShapeGeometry(star), 0, 0.164, sign * 0.383, -0.197, sign > 0 ? 0 : Math.PI);
  }
  // Замыкаем обе оконечности по профилю, в том числе под водой.
  for (const i of [0, frames.length - 1]) {
    const rows = profile[i].map(pair);
    B.add(wood, strip(i ? rows : rows.reverse(), 1));
    const [x, w, top] = frames[i];
    B.rod(M.woodDeep, [x, top + 0.009, -w], [x, top + 0.009, w], 0.025, 0.025, 8);
  }
  B.add(wood, strip(profile.map((row) => pair(row[4]).reverse())));
  B.add(M.woodWarm, strip(profile.map((row) => pair(row[3]))));
  for (const z of [-0.136, 0, 0.136]) B.add(M.woodLight, box(1.34, 0.015, 0.126), -0.16, 0.007, z);

  // Скосы торцов банок повторяют развал и сужение борта, даже у носа.
  for (const [a, b] of [[2, 3], [5, 6], [9, 10]]) {
    const g = box(1, 1, 1), pos = g.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const [x, w, top] = frames[pos.getX(j) < 0 ? a : b];
      const y = pos.getY(j) > 0 ? 0.15 : 0.114;
      const z = w * lerp(0.846, 0.947, y / (top - 0.104)) - 0.009;
      pos.setXYZ(j, x, y, Math.sign(pos.getZ(j)) * z);
    }
    g.computeVertexNormals();
    B.add(M.woodLight, g);
    for (const i of [a, b]) {
      const [x, w, top] = frames[i];
      for (const sign of [-1, 1]) {
        B.rod(M.woodDeep, [x, 0, sign * (w * 0.846 - 0.019)], [x, top, sign * (w - 0.019)], 0.017, 0.016);
      }
    }
  }
  for (const ends of [frames.slice(0, 2), frames.slice(10)]) {
    B.add(M.woodWarm, strip(ends.map(([x, w, top]) => pair([x, top + 0.004, w]))));
    const [x, w, top] = ends[0][0] < 0 ? ends[1] : ends[0];
    B.rod(M.woodDeep, [x, top - 0.011, -w + 0.015], [x, top - 0.011, w - 0.015], 0.018, 0.018, 8);
  }
}

function equipment(B, M, wicker, vest, cloth) {
  // Вёсла уложены на банки лопастями к корме. Обмотки соосны древкам.
  for (const sign of [-1, 1]) {
    const z = (x) => sign * (0.174 - 0.08 * x);
    const shaft = (mat, a, b, r) => B.rod(mat, [a, 0.168, z(a)], [b, 0.168, z(b)], r, r, 8);
    shaft(M.woodWarm, -0.49, 0.659, 0.016);
    shaft(M.leather, 0.038, 0.13, 0.019);
    shaft(M.brass, 0.12, 0.134, 0.02);
    shaft(M.woodDeep, 0.538, 0.665, 0.019);
    const blade = new THREE.LatheGeometry([
      new THREE.Vector2(0, -0.79), new THREE.Vector2(0.052, -0.773),
      new THREE.Vector2(0.064, -0.708), new THREE.Vector2(0.055, -0.566),
      new THREE.Vector2(0.02, -0.45), new THREE.Vector2(0, -0.44),
    ], 8).rotateZ(-HALF).scale(1, 0.27, 1);
    B.add(M.woodLight, blade, 0, 0.168, z(0), 0, sign * 0.08);
    B.add(M.brass, ring(0.032, 0.008, Math.PI), 0, 0.287, sign * 0.39, 0, 0, Math.PI);
    B.add(M.iron, new THREE.CylinderGeometry(0.009, 0.014, 0.04, 7), 0, 0.24, sign * 0.39);
  }
  B.add(wicker, new THREE.CylinderGeometry(0.108, 0.091, 0.156, 14), 0.32, 0.093, 0);
  B.add(wicker, new THREE.CylinderGeometry(0.113, 0.113, 0.02, 14), 0.32, 0.18, 0);
  B.add(M.rope, ring(0.075, 0.011, Math.PI), 0.32, 0.188, 0);
  B.add(vest, box(0.22, 0.045, 0.26), -0.63, 0.172, 0);
  for (const x of [-0.688, -0.572]) B.add(vest, box(0.104, 0.046, 0.25), x, 0.216, 0);
  B.add(cloth, box(0.2, 0.033, 0.154), -0.632, 0.255, -0.024, 0, 0.06);
  for (const x of [-0.698, -0.565]) {
    B.add(M.leather, box(0.021, 0.009, 0.159), x, 0.274, -0.024);
    B.add(M.leather, box(0.021, 0.043, 0.009), x, 0.255, 0.054);
    B.add(M.brass, box(0.028, 0.017, 0.01), x, 0.253, 0.059);
  }
  // Бухта пенькового конца и два кнехта с обносами.
  for (let i = 0; i < 3; i++) B.add(M.rope, ring(0.035 + i * 0.02, 0.01), 0.793, 0.296, 0.036, HALF, 0, 0.16);
}

// Один раз строим топологию и единичное сечение. Каждый кадр меняются только
// положение центров и наклон колец в вертикальной плоскости швартова.
function mooring(group, B, M, name, cleat, post) {
  const [x, y, z] = cleat;
  B.add(M.brass, new THREE.CylinderGeometry(0.019, 0.023, 0.075, 8), x, y - 0.018, z);
  B.rod(M.brass, [x - 0.049, y + 0.018, z], [x + 0.049, y + 0.018, z], 0.013, 0.013);
  B.add(M.rope, ring(0.027, 0.011), x, y, z, HALF);
  const start = new THREE.Vector3(x, y, z - 0.026), p = new THREE.Vector3();
  const segs = 12, sides = 6, radius = 0.012;
  const pos = new THREE.BufferAttribute(new Float32Array((segs + 1) * sides * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const normal = new THREE.BufferAttribute(new Float32Array(pos.array.length), 3).setUsage(THREE.DynamicDrawUsage);
  const index = [], cos = [], sin = [];
  for (let j = 0; j < sides; j++) {
    cos.push(Math.cos(TAU * j / sides)); sin.push(Math.sin(TAU * j / sides));
    for (let i = 0; i < segs; i++) {
      const a = i * sides + j, b = i * sides + (j + 1) % sides;
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(index); g.setAttribute('position', pos); g.setAttribute('normal', normal);
  const mesh = new THREE.Mesh(g, M.rope);
  mesh.name = name; mesh.frustumCulled = false; group.add(mesh);
  return (matrix, sag) => {
    p.copy(start).applyMatrix4(matrix);
    const dx = post[0] - p.x, dy = post[1] - p.y, dz = post[2] - p.z;
    const length = Math.sqrt(dx * dx + dz * dz), ux = dx / length, uz = dz / length;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs, slope = dy - sag * 4 * (1 - 2 * u);
      const inv = 1 / Math.sqrt(length * length + slope * slope);
      const cx = p.x + dx * u, cy = p.y + dy * u - sag * 4 * u * (1 - u), cz = p.z + dz * u;
      for (let j = 0; j < sides; j++) {
        const k = i * sides + j, along = sin[j] * slope * inv;
        const nx = -uz * cos[j] + ux * along, ny = -length * inv * sin[j], nz = ux * cos[j] + uz * along;
        normal.setXYZ(k, nx, ny, nz);
        pos.setXYZ(k, cx + nx * radius, cy + ny * radius, cz + nz * radius);
      }
    }
    pos.needsUpdate = normal.needsUpdate = true;
  };
}

export function buildBoat(group, B, M, wicker, vest, cloth) {
  const boat = new THREE.Group(); boat.name = 'boat'; group.add(boat);
  planking(B, M);
  equipment(B, M, wicker, vest, cloth);
  const bow = mooring(group, B, M, 'mooring-bow', [0.85, 0.348, -0.085], [6.32, 0.455, 5.381]);
  const stern = mooring(group, B, M, 'mooring-stern', [-0.91, 0.293, -0.273], [4.62, 0.50, 4.992]);
  B.flush(boat);
  // Оставляем между планширем и краем мостков место для качки и кранцев.
  const berthZ = Math.max(BOAT.z, DOCK.z + DOCK.headWidth / 2 + 0.465);
  function update(t, afloat) {
    const wave = 0.62 + 0.38 * afloat;
    boat.position.set(
      lerp(BOAT.x, BOAT.drift.x - 0.05, afloat) + 0.022 * afloat * Math.sin(t * 0.55),
      WORLD.waterY + 0.075 + wave * (0.006 * Math.sin(t * 1.45) + 0.005 * Math.sin(t * 2.1 + 0.6)),
      lerp(berthZ, BOAT.drift.z - 0.01, afloat) + 0.035 * afloat * Math.sin(t * 0.62 + 0.4),
    );
    boat.rotation.set(0.024 * wave * Math.sin(t * 1.08 + 0.7),
      BOAT.ry + afloat * (0.38 + 0.022 * Math.sin(t * 0.8)), 0.032 * wave * Math.sin(t * 1.3 + 0.4));
    boat.updateMatrix();
    bow(boat.matrix, lerp(0.07, 0.026, afloat));
    stern(boat.matrix, lerp(0.092, 0.032, afloat));
  }
  update(0, 0);
  return update;
}
