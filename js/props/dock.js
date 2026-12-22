// miniForestCamp · js/props/dock.js
// Рыбацкий причал «Тихая заводь»: мостки на сваях, скамья с пледом и кружкой, снасти,
// ведро с уловом, ящик рыболова, сачок, табличка, лодка-плоскодонка на швартовах
// и удочка с живым поплавком. cast(): Promise<boolean> — заброс, ожидание, поклёвка,
// подсечка и вываживание; вся анимация идёт только из update(t, dt, state).
// Экспорт: buildDock(ctx) → { group, update, api }.
import * as THREE from 'three';
import {
  canvasTexture, std, makeRng, clamp, lerp, smoothstep, damp, easeOutCubic, easeInOutCubic,
  merge, instanced, glowSprite, TAU,
} from '../core/kit.js';
import { DOCK, WORLD, groundHeight } from '../core/layout.js';
import { buildBoat } from './boat.js';

// ---- Общие временные объекты и короткие фабрики геометрий (без new в update) ----------
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const _va = new THREE.Vector3(), _vb = new THREE.Vector3(), _vd = new THREE.Vector3();
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const PI = Math.PI, HALF = Math.PI / 2;
const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyG = (rt, rb, h, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg, 1);
const cyO = (rt, rb, h, seg = 12) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, true);
const spG = (r, ws = 10, hs = 8) => new THREE.SphereGeometry(r, ws, hs);
const toG = (R, t, rs = 6, ts = 14, arc = TAU) => new THREE.TorusGeometry(R, t, rs, ts, arc);
const coG = (r, h, seg = 8) => new THREE.ConeGeometry(r, h, seg, 1);

// Слияние статики по материалам: один mesh (draw call) на материал.
function makeMerger() {
  const map = new Map();
  const push = (mat, g) => { let a = map.get(mat); if (!a) { a = []; map.set(mat, a); } a.push(g); return g; };
  const add = (mat, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
    g.applyMatrix4(_m);
    return push(mat, g);
  };
  const rod = (mat, a, b, r0, r1 = r0, seg = 6) => {
    _va.set(a[0], a[1], a[2]); _vb.set(b[0], b[1], b[2]); _vd.copy(_vb).sub(_va);
    const len = _vd.length();
    const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1);
    g.applyQuaternion(_q.setFromUnitVectors(_up, _vd.normalize()));
    g.translate((_va.x + _vb.x) * 0.5, (_va.y + _vb.y) * 0.5, (_va.z + _vb.z) * 0.5);
    return push(mat, g);
  };
  const tube = (mat, pts, r, segs = 18, radial = 5) => {
    const path = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    return push(mat, new THREE.TubeGeometry(path, segs, r, radial, false));
  };
  const flush = (parent, noCast) => {
    for (const [mat, list] of map) {
      const mesh = new THREE.Mesh(merge(list), mat);
      mesh.name = mat.name || 'dock-part';
      mesh.castShadow = !(noCast && noCast.has(mat));
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
    map.clear();
  };
  return { add, rod, tube, flush };
}

// ---- Рыба: одна геометрия с vertex colors (тело, брюшко, хвост, плавники, глаза) -----
let _fishGeo = null;
function fishGeometry() {
  if (_fishGeo) return _fishGeo;
  const parts = [];
  const col = (g, hex) => {
    const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    parts.push(g);
  };
  let g = spG(1, 12, 8); g.scale(0.142, 0.058, 0.036); col(g, 0xe4b765);
  g = spG(1, 10, 6); g.scale(0.115, 0.034, 0.031); g.translate(-0.012, -0.030, 0); col(g, 0xffecc4);
  g = spG(1, 10, 6); g.scale(0.112, 0.034, 0.034); g.translate(0.004, 0.028, 0); col(g, 0x467268);
  g = coG(0.042, 0.062, 4); g.scale(1, 1, 0.18); g.rotateZ(0.64); g.translate(-0.02, 0.066, 0); col(g, 0xba5528);
  for (const sz of [-1, 1]) {
    g = spG(1, 8, 4); g.scale(0.069, 0.022, 0.009); g.rotateZ(sz * 0.52); g.translate(-0.166, -sz * 0.022, 0); col(g, 0xe26934);
    g = coG(0.028, 0.05, 4); g.scale(1, 1, 0.2); g.rotateZ(1.0); g.rotateY(sz * 0.5); g.translate(0.045, -0.022, sz * 0.034); col(g, 0xcc6029);
    for (let i = 0; i < 4; i++) {
      const x = 0.046 - 0.032 * i;
      g = spG(1, 5, 4); g.scale(0.006, 0.006, 0.003); g.translate(x, 0.009, sz * (0.036 - 0.94 * x * x)); col(g, 0x513630);
    }
    g = spG(0.0105, 6, 5); g.translate(0.086, 0.016, sz * 0.029); col(g, 0x17140f);            // глаз
    g = spG(0.004, 5, 4); g.translate(0.089, 0.020, sz * 0.033); col(g, 0xf2ead7);             // блик глаза
  }
  _fishGeo = merge(parts);
  return _fishGeo;
}

export function buildDock(ctx) {
  const tex = ctx.tex, M = ctx.materials;
  const rng = makeRng(611);
  const group = new THREE.Group(); group.name = 'dock';
  const deckTop = DOCK.deckY;      // 0.16 — верх настила
  const waterY = WORLD.waterY;     // -0.36
  const D = makeMerger();          // статика причала

  // =========================== 1. ТЕКСТУРЫ И МАТЕРИАЛЫ =========================
  const wickerTex = canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#5a4126'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      const off = ((y / 16) & 1) ? 16 : 0;
      for (let x = -32; x < w + 32; x += 32) {
        g.fillStyle = (Math.floor((x + off) / 32) & 1) ? '#b68a53' : '#9a7442';
        g.fillRect(x + off + 1, y + 2, 29, 12);
        g.fillStyle = 'rgba(255,232,184,.28)'; g.fillRect(x + off + 3, y + 3, 25, 2);
        g.fillStyle = 'rgba(28,17,7,.4)'; g.fillRect(x + off + 1, y + 12, 29, 2);
      }
    }
  });
  const netTex = canvasTexture(96, 96, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(238,226,196,.96)'; g.lineWidth = 2.6; g.lineCap = 'round';
    for (let i = -h; i < w + h; i += 16) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke();
      g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke();
    }
  });
  const signTex = canvasTexture(896, 300, (g, w, h) => {
    const r = makeRng(97);
    g.fillStyle = '#a7865b'; g.fillRect(0, 0, w, h);
    const rows = ['#b39163', '#a98659', '#ad8c60'];
    for (let i = 0; i < 3; i++) {
      const y0 = i * h / 3;
      g.fillStyle = rows[i]; g.fillRect(0, y0, w, h / 3);
      g.fillStyle = 'rgba(40,26,14,.55)'; g.fillRect(0, y0, w, 3); g.fillRect(0, y0 + h / 3 - 2, w, 2);
    }
    for (let i = 0; i < 90; i++) {
      const y = r.range(0, h), x = r.range(0, w), len = r.range(40, 260);
      g.strokeStyle = r.chance(0.5) ? 'rgba(80,55,30,.22)' : 'rgba(238,214,170,.2)';
      g.lineWidth = r.range(0.8, 2.6); g.beginPath(); g.moveTo(x, y);
      g.bezierCurveTo(x + len * 0.3, y + r.jitter(6), x + len * 0.7, y + r.jitter(6), x + len, y + r.jitter(3)); g.stroke();
    }
    g.fillStyle = '#2c4334'; g.fillRect(46, 30, w - 92, h - 60);
    g.strokeStyle = '#d9b477'; g.lineWidth = 5; g.strokeRect(60, 44, w - 120, h - 88);
    g.strokeStyle = 'rgba(217,180,119,.5)'; g.lineWidth = 2; g.strokeRect(70, 54, w - 140, h - 108);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(10,18,12,.62)'; g.font = '700 122px Georgia, serif';
    g.fillText('РЫБАЛКА', w / 2 + 4, 134);
    g.fillStyle = '#f4e7c6'; g.fillText('РЫБАЛКА', w / 2, 130);
    g.font = 'italic 600 40px Georgia, serif';
    g.fillStyle = '#e3bb78'; g.fillText('Т И Х А Я   З А В О Д Ь', w / 2, 224);
    for (let i = 0; i < 34; i++) {
      g.fillStyle = r.chance(0.5) ? 'rgba(232,216,186,.08)' : 'rgba(12,20,14,.14)';
      g.beginPath(); g.ellipse(r.range(0, w), r.range(0, h), r.range(4, 30), r.range(2, 9), r.jitter(0.6), 0, TAU); g.fill();
    }
  }, { clamp: true });

  const matDeck = std({ map: tex.woodFine, color: 0xffffff, roughness: 0.86 }); matDeck.name = 'deck';
  const matTimber = M.woodDark;
  const matLight = M.woodLight;
  const matWarm = M.woodWarm;
  const matDeep = M.woodDeep;
  const matWet = std({ map: tex.woodPlanks, color: 0x5f5648, roughness: 0.55 }); matWet.name = 'wet-piles';
  const matAlgae = std({ color: 0x5c6a41, roughness: 1 }); matAlgae.name = 'algae';
  const matEnamel = std({ color: 0xe9e1cc, roughness: 0.38, metalness: 0.12 }); matEnamel.name = 'enamel';
  const matZinc = std({ color: 0x99a19f, roughness: 0.45, metalness: 0.55, side: THREE.DoubleSide }); matZinc.name = 'zinc';
  const matVest = std({ map: tex.canvas, color: 0xd06a35, roughness: 0.95 }); matVest.name = 'vest-orange';
  const matWicker = std({ map: wickerTex, color: 0xffffff, roughness: 0.92 }); matWicker.name = 'wicker';
  const matNet = std({ map: netTex, color: 0xf2e6cd, roughness: 0.95, side: THREE.DoubleSide, transparent: true, opacity: 0.9, alphaTest: 0.25, depthWrite: false }); matNet.name = 'net';
  const matCane = std({ map: tex.woodFine, color: 0xcf9f5c, roughness: 0.52 }); matCane.name = 'cane';
  const matFloatRed = std({ color: 0xc4452b, roughness: 0.42, emissive: 0x3a0c05, emissiveIntensity: 0.3 }); matFloatRed.name = 'float-red';
  const matFloatWhite = std({ color: 0xece3cc, roughness: 0.5 }); matFloatWhite.name = 'float-white';
  const matLampGlass = std({ color: 0xffd9a0, emissive: 0xffb057, emissiveIntensity: 1.5, roughness: 0.25, transparent: true, opacity: 0.82 }); matLampGlass.name = 'lantern-glass';
  const matFlameCore = std({ color: 0xffe4b0, emissive: 0xffcf88, emissiveIntensity: 1.6, roughness: 0.4 }); matFlameCore.name = 'lantern-core';
  const matFish = std({ vertexColors: true, roughness: 0.36, metalness: 0.22 }); matFish.name = 'fish';
  const matWorm = std({ color: 0xd59a86, roughness: 0.7 }); matWorm.name = 'bait-worms';
  const matSoil = std({ color: 0x3b2b1d, roughness: 1 }); matSoil.name = 'bait-soil';
  const matBucketWater = std({ color: 0x2e4541, roughness: 0.12, metalness: 0.25 }); matBucketWater.name = 'bucket-water';
  const matCloth = std({ map: tex.canvas, color: 0xe6dcc4, roughness: 0.96 }); matCloth.name = 'cloth';
  const matSign = std({ map: signTex, roughness: 0.82 }); matSign.name = 'sign-board';
  const matPaper = M.paper;
  const matRope = M.rope, matIron = M.iron, matBrass = M.brass, matLeather = M.leather;

  // =========================== 2. НАСТИЛ (InstancedMesh) ========================
  const boardT = [];
  const TINTS = [0xfff6e8, 0xf7e9d4, 0xecd8bd, 0xfff2de, 0xe2cfb4, 0xf3e2ca, 0xd8c1a3];
  const tint = () => TINTS[Math.floor(rng.next() * TINTS.length)];
  const board = (cx, cz, w, l, top, color) => boardT.push({
    x: cx, y: top - 0.025, z: cz, sx: w, sy: 0.05, sz: l, ry: rng.jitter(0.012), rz: rng.jitter(0.004), color,
  });
  for (let i = 0; i < 11; i++) {   // проход 3.18 → 5.35: 11 досок с зазорами
    const cx = DOCK.x0 + (i + 0.5) * (DOCK.headX - DOCK.x0) / 11;
    board(cx, DOCK.z + rng.jitter(0.008), 0.168, 1.062 + rng.jitter(0.01), deckTop + rng.jitter(0.004), tint());
  }
  const hw = DOCK.headWidth;
  for (let i = 0; i < 6; i++) {    // голова 5.35 → 6.42: шире, часть досок — со стыком
    const cx = DOCK.headX + (i + 0.5) * (DOCK.x1 - DOCK.headX) / 6;
    if (i === 1 || i === 4) {
      board(cx, DOCK.z - hw * 0.252, 0.158, hw * 0.49, deckTop + rng.jitter(0.004), tint());
      board(cx, DOCK.z + hw * 0.254, 0.158, hw * 0.486, deckTop + rng.jitter(0.004), tint());
    } else {
      board(cx, DOCK.z + rng.jitter(0.006), 0.158, hw - 0.012, deckTop + rng.jitter(0.004), tint());
    }
  }
  for (let i = 0; i < 7; i++) board(3.345 + (i + 0.5) * 0.172, 3.70 + rng.jitter(0.004), 0.152, 0.34, 0.156, tint()); // выступ под скамью
  board(3.065, DOCK.z, 0.205, 0.95, 0.085, tint());   // верхняя ступенька
  board(2.875, DOCK.z, 0.17, 0.80, 0.046, tint());    // нижняя ступенька
  instanced(group, bx(1, 1, 1), matDeck, boardT, { name: 'deck-boards' });
  // Шляпки кованых гвоздей запекаются вместе с остальным железом.
  for (const b of boardT) {
    for (const sign of [-1, 1]) {
      D.add(matIron, cyG(0.009, 0.011, 0.005, 6), b.x, b.y + 0.026, b.z + sign * (b.sz / 2 - 0.077));
    }
  }

  // =========================== 3. СВАИ, ЛАГИ, ПЕРИЛА ==========================
  for (const zz of [DOCK.z - 0.38, DOCK.z, DOCK.z + 0.38]) D.add(matTimber, bx(2.12, 0.10, 0.07), 4.27, 0.06, zz);
  for (const zz of [3.53, 4.03, DOCK.z, 4.81, 5.31]) D.add(matTimber, bx(1.085, 0.10, 0.072), 5.865, 0.06, zz);
  for (const xx of [5.42, 6.32]) D.add(matTimber, bx(0.092, 0.095, 1.90), xx, -0.035, DOCK.z);
  for (const zz of [3.62, 3.84]) D.add(matTimber, bx(1.2, 0.085, 0.065), 3.95, 0.062, zz);
  const pile = (x, z, topY, r = 0.065, cap = false) => {
    const g0 = groundHeight(x, z);
    const base = g0 < waterY ? g0 - 0.18 : g0 - 0.12;
    const wl = waterY + 0.012;
    const wetTop = Math.max(base, Math.min(topY, wl));
    if (wetTop > base + 0.01) D.add(matWet, cyG(r * 0.95, r, wetTop - base, 9), x, (wetTop + base) * 0.5, z);
    if (base < wl - 0.02) D.add(matAlgae, toG(r + 0.014, 0.022, 5, 11), x, wl, z, HALF, 0, 0);
    const dry = topY - wetTop;
    if (dry > 0.01) D.add(matTimber, cyG(r, r * 1.03, dry, 9), x, (topY + wetTop) * 0.5, z);
    if (cap) D.add(matLight, cyG(r * 0.78, r * 1.08, 0.036, 8), x, topY + 0.016, z, rng.jitter(0.06), 0, rng.jitter(0.08));
  };
  pile(3.34, 4.90, 0.99, 0.048, true);       // береговой столб
  pile(4.62, 4.92, 0.99, 0.060, true);       // передние столбы перил
  pile(5.42, 5.31, 1.05, 0.072, true);       // угол «головы» (на нём спас. круг)
  pile(4.62, 3.92, 0.99, 0.060, true);       // задние столбы
  pile(5.42, 3.53, 1.00, 0.068, true);
  pile(6.32, 3.55, 0.99, 0.068, true);
  pile(6.32, 5.29, 0.60, 0.086, true);       // кнехт, к которому привязан нос лодки
  pile(4.72, 4.02, 0.112, 0.058);            // промежуточные опоры настила
  pile(4.72, 4.82, 0.112, 0.058);
  pile(6.36, 4.42, 0.112, 0.056);
  pile(4.44, 3.66, 0.104, 0.052);            // опоры выступа под скамью
  pile(3.44, 3.66, 0.104, 0.045);
  // укосины под настилом
  D.rod(matTimber, [4.72, -0.52, 4.93], [5.40, 0.0, 4.93], 0.024, 0.028);
  D.rod(matTimber, [5.44, -0.50, 5.29], [6.30, 0.03, 5.28], 0.024, 0.028);
  D.rod(matTimber, [4.72, -0.50, 3.96], [5.40, 0.0, 3.96], 0.024, 0.028);
  D.rod(matTimber, [5.44, -0.50, 3.56], [6.30, 0.03, 3.57], 0.024, 0.028);
  D.rod(matTimber, [4.44, -0.54, 3.63], [3.60, 0.0, 3.63], 0.022, 0.026);
  // поручни: верхний + средний + балясины
  const railRun = (ax, az, bx2, bz2) => {
    D.rod(matWarm, [ax, 0.948, az], [bx2, 0.948, bz2], 0.028, 0.026, 8);
    D.rod(matTimber, [ax, 0.588, az], [bx2, 0.588, bz2], 0.019, 0.019, 6);
    D.rod(matWarm, [ax, 0.26, az], [bx2, 0.26, bz2], 0.022, 0.022, 6);
  };
  const balusters = (ax, az, bx2, bz2, n, y0 = 0.265, y1 = 0.93, r = 0.011) => {
    for (let i = 1; i <= n; i++) {
      const u = i / (n + 1);
      D.add(matTimber, cyG(r, r * 1.04, y1 - y0, 6), lerp(ax, bx2, u), (y0 + y1) * 0.5, lerp(az, bz2, u));
    }
  };
  railRun(3.28, 4.90, 4.67, 4.925); balusters(3.37, 4.90, 4.60, 4.925, 5);
  railRun(4.62, 4.925, 5.45, 5.33); balusters(4.72, 4.97, 5.36, 5.29, 3);
  railRun(4.60, 3.93, 5.45, 3.53); balusters(4.68, 3.90, 5.38, 3.56, 3);
  railRun(5.40, 3.535, 6.36, 3.55); balusters(5.52, 3.535, 6.22, 3.55, 3);
  // ступеньки: подступенки и косынки
  D.add(matTimber, bx(0.035, 0.086, 0.96), 3.16, 0.043, 4.42);
  D.add(matTimber, bx(0.03, 0.05, 0.82), 2.955, 0.025, 4.42);
  D.add(matTimber, bx(0.24, 0.07, 0.06), 3.03, 0.045, 3.95);
  D.add(matTimber, bx(0.24, 0.07, 0.06), 3.03, 0.045, 4.89);

  // =========================== 4. СКАМЬЯ, ПЛЕД, КРУЖКА =========================
  for (const lx of [3.58, 4.32]) {
    D.add(matTimber, bx(0.055, 0.39, 0.055), lx, 0.35, 3.655);
    D.add(matTimber, bx(0.055, 0.39, 0.055), lx, 0.35, 3.915);
    D.add(matTimber, bx(0.055, 0.065, 0.34), lx, 0.515, 3.785);
    D.add(matTimber, bx(0.08, 0.028, 0.075), lx, 0.168, 3.655);
  }
  D.add(matTimber, bx(0.95, 0.062, 0.035), 3.95, 0.50, 3.905);      // передняя царга
  D.add(matWarm, bx(0.98, 0.044, 0.145), 3.96, 0.543, 3.715);       // сиденье: 2 доски
  D.add(matLight, bx(0.98, 0.044, 0.145), 3.96, 0.543, 3.86);
  for (const px of [3.58, 4.32]) {                                  // спинка
    D.add(matTimber, bx(0.05, 0.57, 0.046), px, 0.775, 3.638, -0.12, 0, 0);
    D.add(matBrass, spG(0.018, 8, 6), px, 1.05, 3.61);
  }
  D.add(matWarm, bx(1.0, 0.10, 0.028), 3.95, 0.982, 3.648, -0.12, 0, 0);
  D.add(matWarm, bx(1.0, 0.10, 0.028), 3.95, 0.845, 3.664, -0.12, 0, 0);
  // клетчатый плед: на сиденье, свисает спереди и перекинут через спинку
  D.add(M.plaid, bx(0.42, 0.022, 0.30), 4.21, 0.578, 3.80, 0.02, 0.03, 0.006);
  D.add(M.plaid, bx(0.42, 0.15, 0.02), 4.21, 0.52, 3.95, 0.16, 0, -0.03);
  D.add(M.plaid, bx(0.42, 0.465, 0.022), 4.21, 0.808, 3.699, -0.12, 0, 0);
  D.add(M.plaid, bx(0.42, 0.024, 0.11), 4.21, 1.041, 3.632, 0, 0, 0);
  D.add(M.plaid, bx(0.42, 0.118, 0.022), 4.21, 0.986, 3.586);
  for (let i = 0; i < 12; i++) {
    const x = 4.022 + i * 0.034;
    D.rod(matCloth, [x, 0.45, 3.943], [x + 0.003 * Math.sin(i), 0.411 + 0.006 * Math.cos(i * 3), 3.949], 0.004);
  }
  // эмалированная кружка с кофе на скамье
  D.add(matEnamel, cyO(0.046, 0.041, 0.092, 12), 3.68, 0.611, 3.86);
  D.add(matIron, toG(0.046, 0.005, 5, 16), 3.68, 0.658, 3.86, HALF, 0, 0);
  D.add(matSoil, cyG(0.044, 0.044, 0.004, 12), 3.68, 0.652, 3.86);
  D.add(matEnamel, toG(0.027, 0.0065, 5, 12, PI), 3.724, 0.617, 3.86, 0, 0, -HALF);

  // =========================== 5. ТАБЛИЧКА «РЫБАЛКА» ============================
  D.add(matTimber, cyG(0.042, 0.054, 1.34, 9), 2.96, 0.67, 3.63);
  D.add(matLight, cyG(0.055, 0.034, 0.05, 9), 2.96, 1.365, 3.63, 0, 0, 0.05);
  D.add(matTimber, bx(0.72, 0.05, 0.06), 2.98, 1.288, 3.69, 0, 0.30, 0);
  const signPivot = new THREE.Group(); signPivot.position.set(2.98, 1.245, 3.69); signPivot.rotation.y = 0.30;
  group.add(signPivot);
  signPivot.add(new THREE.Mesh(bx(0.86, 0.30, 0.032), matDeep));
  const signBack = signPivot.children[0]; signBack.position.set(0, -0.175, 0); signBack.castShadow = true; signBack.receiveShadow = true;
  const signPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.278), matSign);
  signPlane.position.set(0, -0.175, 0.0175); signPlane.receiveShadow = true; signPivot.add(signPlane);
  const signIron = new THREE.Mesh(merge([
    toG(0.033, 0.006, 5, 12).translate(-0.31, 0, 0), toG(0.033, 0.006, 5, 12).translate(0.31, 0, 0),
  ]), matIron);
  signIron.castShadow = true; signPivot.add(signIron);
  // костыль-крючок, на котором висит табличка
  D.rod(matIron, [2.98, 1.30, 3.66], [3.02, 1.32, 3.70], 0.009, 0.009);

  // =========================== 6. СПАСАТЕЛЬНЫЙ КРУГ ============================
  const lrX = 5.505, lrY = 0.66, lrZ = 5.382, lrYaw = 0.88;
  D.add(matFloatWhite, toG(0.185, 0.05, 8, 26), lrX, lrY, lrZ, 0, lrYaw, 0);
  for (let i = 0; i < 4; i++) D.add(matVest, toG(0.185, 0.055, 8, 5, 0.42), lrX, lrY, lrZ, 0, lrYaw, 0.16 + i * HALF);
  D.add(matRope, toG(0.086, 0.014, 5, 14), 5.42, 0.925, 5.31, HALF, 0, 0);
  D.rod(matRope, [5.42, 0.94, 5.31], [5.495, 0.862, 5.375], 0.011, 0.011);

  // =========================== 7. ФОНАРЬ НА КНЕХТЕ =============================
  const lx = 6.50, ly = 1.00, lz = 5.33;
  D.tube(matIron, [[6.32, 0.61, 5.29], [6.32, 0.90, 5.29], [6.335, 1.04, 5.292], [6.41, 1.11, 5.308], [6.50, 1.095, 5.325], [6.52, 1.018, 5.33], [lx, ly, lz]], 0.014, 18, 5);
  for (const s of [-1, 1]) {
    const x = lx + s * 0.058 * Math.cos(lrYaw), z = lz - s * 0.058 * Math.sin(lrYaw);
    D.rod(matIron, [x, ly - 0.058, z], [x, ly - 0.318, z], 0.006);
  }
  D.add(matIron, toG(0.058, 0.007, 5, 14, PI), lx, ly - 0.058, lz, 0, lrYaw, 0);        // дужка
  D.add(matIron, cyG(0.021, 0.024, 0.035, 8), lx, ly - 0.105, lz);                      // горелка
  D.add(matIron, coG(0.062, 0.052, 12), lx, ly - 0.152, lz);                            // колпак
  D.add(matIron, cyG(0.064, 0.07, 0.035, 12), lx, ly - 0.318, lz);                      // основание
  D.add(matIron, toG(0.064, 0.008, 5, 14), lx, ly - 0.335, lz, HALF, 0, 0);
  for (const gy of [-0.20, -0.27]) D.add(matIron, toG(0.054, 0.0035, 4, 14), lx, ly + gy, lz, HALF, 0, 0);
  for (const gy of [-0.235]) {
    D.add(matIron, toG(0.055, 0.0035, 4, 16), lx, ly + gy, lz, 0, lrYaw, 0);
    D.add(matIron, toG(0.055, 0.0035, 4, 16), lx, ly + gy, lz, 0, lrYaw + HALF, 0);
  }
  D.add(matLampGlass, cyG(0.036, 0.047, 0.115, 12), lx, ly - 0.238, lz);
  D.add(matFlameCore, spG(0.019, 8, 6), lx, ly - 0.245, lz, 0, 0, 0, 1, 1.7, 1);
  const lampGlow = glowSprite(group, tex.glow, { x: lx, y: ly - 0.24, z: lz, color: 0xffb469, opacity: 0.3, scale: 0.85, depthWrite: false, toneMapped: false, renderOrder: 6 });

  // =========================== 8. КОРЗИНА, ЯЩИК, ВЕДРО =========================
  // Плетёная корзина-короб у задних перил
  D.add(matWicker, cyG(0.152, 0.12, 0.25, 14), 5.62, 0.285, 3.68);
  D.add(matWicker, cyG(0.162, 0.162, 0.026, 14), 5.62, 0.418, 3.68);
  D.add(matWicker, cyG(0.155, 0.142, 0.03, 14), 5.62, 0.458, 3.68);
  D.add(matRope, toG(0.082, 0.012, 6, 14, PI), 5.62, 0.478, 3.68);
  D.add(matCloth, bx(0.11, 0.03, 0.085), 5.71, 0.428, 3.74, 0, 0.45, 0.14);

  // Ящик рыболова (задний правый угол «головы»)
  const tbX = 6.16, tbZ = 3.80, tbBot = 0.16;
  D.add(matWarm, bx(0.32, 0.09, 0.19), tbX, tbBot + 0.045, tbZ);
  D.add(matDeep, bx(0.348, 0.02, 0.214), tbX, tbBot + 0.092, tbZ);
  D.add(matWarm, bx(0.345, 0.035, 0.018), tbX, tbBot + 0.108, tbZ - 0.101);
  D.add(matWarm, bx(0.345, 0.035, 0.018), tbX, tbBot + 0.108, tbZ + 0.101);
  D.add(matWarm, bx(0.018, 0.035, 0.19), tbX - 0.163, tbBot + 0.108, tbZ);
  D.add(matWarm, bx(0.018, 0.035, 0.19), tbX + 0.163, tbBot + 0.108, tbZ);
  D.add(matBrass, bx(0.05, 0.036, 0.012), tbX, 0.25, tbZ + 0.102);
  D.add(matBrass, bx(0.02, 0.046, 0.014), tbX, 0.262, tbZ + 0.108);
  for (const sx of [-0.11, 0.11]) D.add(matBrass, cyG(0.011, 0.011, 0.055, 7), tbX + sx, 0.288, tbZ - 0.106, 0, 0, HALF);
  D.add(matWarm, bx(0.345, 0.028, 0.212), tbX, 0.392, tbZ - 0.112, -1.5, 0, 0);       // крышка поднята
  D.add(matPaper, new THREE.PlaneGeometry(0.28, 0.15).rotateX(HALF), tbX, 0.391, tbZ - 0.096, -1.5, 0, 0);
  // содержимое: блёсны, крючки, поплавки, моток лески
  D.add(matBrass, spG(1, 10, 6), tbX - 0.085, 0.265, tbZ - 0.045, 0, 0.5, 0, 0.046, 0.009, 0.022);
  D.add(matBrass, spG(1, 10, 6), tbX + 0.085, 0.268, tbZ + 0.035, 0, -0.6, 0.1, 0.042, 0.008, 0.02);
  D.add(matVest, spG(1, 8, 5), tbX - 0.03, 0.268, tbZ + 0.05, 0, 0.8, 0.2, 0.028, 0.008, 0.016);
  D.add(matFloatRed, spG(0.021, 8, 6), tbX + 0.02, 0.276, tbZ - 0.035, 0, 0, 0, 1, 0.8, 1);
  D.add(matFloatWhite, spG(0.019, 8, 6), tbX + 0.02, 0.259, tbZ - 0.035);
  D.add(matFloatWhite, toG(0.03, 0.006, 4, 12), tbX + 0.1, 0.262, tbZ - 0.055, HALF, 0, 0);
  for (const [hx, hz, hr] of [[-0.13, 0.03, 0.4], [-0.005, 0.07, 1.2], [0.085, -0.015, 2.2], [0.125, 0.065, 0.9], [-0.06, -0.01, 1.9]]) {
    D.add(matIron, toG(0.014, 0.0028, 4, 8, PI), tbX + hx, 0.268, tbZ + hz, 0, hr, 0.6);
  }
  for (const [fx, fz, fr] of [[-0.10, 0.065, 0.5], [0.065, 0.035, -0.7]]) D.add(matVest, coG(0.014, 0.05, 5), tbX + fx, 0.27, tbZ + fz, HALF, fr, 0);

  // Ведро с уловом
  const BX = 5.64, BZ = 4.86, bTop = 0.46;
  D.add(matZinc, cyO(0.142, 0.112, 0.30, 16), BX, 0.31, BZ);
  D.add(matZinc, cyG(0.115, 0.115, 0.012, 16), BX, 0.168, BZ);
  D.add(matIron, toG(0.143, 0.008, 5, 18), BX, bTop, BZ, HALF, 0, 0);
  D.add(matIron, toG(0.124, 0.006, 5, 18), BX, 0.24, BZ, HALF, 0, 0);
  D.add(matBucketWater, cyG(0.131, 0.131, 0.008, 16), BX, 0.405, BZ);
  D.add(matIron, toG(0.146, 0.007, 5, 16, PI), BX, bTop - 0.018, BZ, HALF, 0, 0);
  D.rod(matWarm, [BX - 0.041, 0.442, BZ + 0.142], [BX + 0.041, 0.442, BZ + 0.142], 0.014);
  for (const sx of [-0.143, 0.143]) D.add(matIron, bx(0.022, 0.03, 0.026), BX + sx, 0.445, BZ);
  const FISH_SLOTS = [
    [5.605, 0.385, 4.845, -1.22, 0.30, 0.92], [5.675, 0.40, 4.895, -1.35, -0.50, 0.96],
    [5.655, 0.375, 4.825, -1.12, 1.30, 0.84], [5.585, 0.395, 4.905, -1.45, 2.20, 0.88],
    [5.70, 0.385, 4.85, -1.25, -1.60, 0.82],
  ];
  const fGeo = fishGeometry(), bucketFish = [], FISH_SCALE = [];
  for (const [fx, fy, fz, fzr, fyr, fsc] of FISH_SLOTS) {
    const fm = new THREE.Mesh(fGeo, matFish);
    fm.position.set(fx, fy, fz); fm.rotation.set(0, fyr, fzr); fm.scale.setScalar(fsc);
    fm.castShadow = false; fm.receiveShadow = true; fm.visible = false; fm.name = 'bucket-fish';
    group.add(fm); bucketFish.push(fm); FISH_SCALE.push(fsc);
  }

  // Наживка: жестяная банка с землёй и червями, рядом — крышка
  D.add(matZinc, cyG(0.054, 0.05, 0.085, 12), 5.88, 0.2025, 5.12);
  D.add(matIron, toG(0.054, 0.005, 4, 14), 5.88, 0.245, 5.12, HALF, 0, 0);
  D.add(matSoil, cyG(0.047, 0.047, 0.01, 12), 5.88, 0.242, 5.12);
  D.tube(matWorm, [[5.86, 0.25, 5.105], [5.875, 0.262, 5.11], [5.89, 0.252, 5.125], [5.9, 0.262, 5.14]], 0.0075, 10, 5);
  D.tube(matWorm, [[5.905, 0.25, 5.105], [5.92, 0.26, 5.115], [5.93, 0.25, 5.105], [5.935, 0.26, 5.09]], 0.007, 10, 5);
  D.add(matZinc, cyG(0.057, 0.057, 0.008, 12), 5.955, 0.172, 5.19, 0.1, 0.5, 0.25);

  // Сачок лежит вдоль правого края «головы»: рукоять → обруч → сетка
  D.rod(matWarm, [6.29, 0.19, 4.50], [6.29, 0.212, 4.795], 0.016, 0.019, 7);
  D.rod(matLeather, [6.29, 0.189, 4.52], [6.29, 0.193, 4.60], 0.022, 0.022, 7);
  D.add(matBrass, spG(0.021, 8, 6), 6.29, 0.19, 4.492);
  D.add(matWarm, toG(0.123, 0.011, 6, 22), 6.29, 0.215, 4.92, HALF, 0, 0);
  const netBag = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 5, 0, TAU, HALF, HALF).scale(1, 0.39, 1).translate(6.29, 0.215, 4.92), matNet);
  netBag.name = 'net-bag'; netBag.castShadow = false; netBag.receiveShadow = true; group.add(netBag);

  // Бухта запасной верёвки на настиле у задних перил
  for (let i = 0; i < 4; i++) D.add(matRope, toG(0.044 + i * 0.029, 0.015, 6, 18), 4.88, 0.176, 4.07, HALF, 0, i * 0.4);
  D.tube(matRope, [[4.88, 0.19, 4.07], [4.97, 0.19, 4.1], [5.04, 0.178, 4.16], [5.055, 0.19, 4.24], [5.03, 0.2, 4.30]], 0.013, 12, 5);

  // =========================== 9. ЛОДКА-ПЛОСКОДОНКА ============================
  const updateBoat = buildBoat(group, makeMerger(), M, matWicker, matVest, matCloth);

  // =========================== 10. УДОЧКИ И РОГАТКА =============================
  const makeRod = (label) => {
    const yawG = new THREE.Group(), pitchG = new THREE.Group(); yawG.name = label; yawG.add(pitchG);
    const segLen = 0.52, joints = []; let cur = pitchG;
    for (let i = 0; i < 3; i++) {
      if (i > 0) { const j = new THREE.Group(); j.position.x = segLen; cur.add(j); cur = j; joints.push(j); }
      const r0 = 0.019 - i * 0.0042, r1 = r0 - 0.004;
      const sm = new THREE.Mesh(cyG(r1, r0, segLen + 0.012, 7).rotateZ(-HALF).translate(segLen * 0.5, 0, 0), matCane);
      sm.castShadow = true; sm.receiveShadow = true; cur.add(sm);
      if (i === 0) {
        const grip = new THREE.Mesh(cyG(0.024, 0.023, 0.24, 8).rotateZ(-HALF).translate(0.15, 0, 0), matLeather); grip.castShadow = true; cur.add(grip);
        const brass = merge([
          spG(0.026, 8, 6).translate(0.02, 0, 0),
          cyG(0.043, 0.043, 0.052, 12).rotateX(HALF).translate(0.31, -0.045, 0),
        ]);
        const bm = new THREE.Mesh(brass, matBrass); bm.castShadow = true; cur.add(bm);
        const iron = merge([
          cyG(0.055, 0.055, 0.01, 12).rotateX(HALF).translate(0.31, -0.045, -0.033),
          cyG(0.055, 0.055, 0.01, 12).rotateX(HALF).translate(0.31, -0.045, 0.033),
          bx(0.062, 0.012, 0.012).translate(0.365, -0.045, 0.05),
          bx(0.03, 0.028, 0.03).translate(0.288, -0.012, 0),
        ]);
        const im = new THREE.Mesh(iron, matIron); im.castShadow = true; cur.add(im);
        const knob = new THREE.Mesh(spG(0.015, 8, 6), matWarm); knob.position.set(0.4, -0.045, 0.058); knob.castShadow = true; cur.add(knob);
      }
    }
    const tip = new THREE.Group(); tip.position.x = segLen; cur.add(tip);
    return { root: yawG, pitch: pitchG, joints, tip };
  };
  const spare = makeRod('rod-spare');
  spare.root.position.set(5.92, 0.175, 3.78); spare.root.rotation.y = 2.02; spare.pitch.rotation.z = 1.235;
  spare.joints[0].rotation.z = -0.05; spare.joints[1].rotation.z = -0.09; group.add(spare.root);
  const rod = makeRod('rod-active');
  rod.root.position.set(5.78, 0.205, 4.52); group.add(rod.root);
  D.rod(matTimber, [6.115, 0.13, 4.642], [6.112, 0.345, 4.64], 0.016, 0.013, 6);   // рогатка-держатель
  D.rod(matTimber, [6.112, 0.335, 4.64], [6.096, 0.435, 4.684], 0.013, 0.009, 6);
  D.rod(matTimber, [6.112, 0.335, 4.64], [6.128, 0.435, 4.596], 0.013, 0.009, 6);
  D.add(matTimber, bx(0.09, 0.035, 0.075), 5.775, 0.177, 4.52);
  for (const wy of [0.40, 0.455]) D.add(matRope, toG(0.091, 0.016, 5, 16), 6.32, wy, 5.29, HALF, 0, 0);
  for (const wy of [0.47, 0.50]) D.add(matRope, toG(0.072, 0.014, 5, 14), 4.62, wy, 4.92, HALF);
  // Парные кранцы между торцом настила и планширем.
  for (const x of [5.59, 6.14]) {
    D.add(matIron, toG(0.023, 0.006, 5, 10), x, 0.166, 5.36, 0, HALF);
    D.tube(matRope, [[x, 0.182, 5.36], [x, 0.17, 5.415], [x, 0.128, 5.446], [x, 0.06, 5.446]], 0.009, 7);
    D.add(matFloatWhite, cyG(0.044, 0.044, 0.20), x, -0.07, 5.446);
    for (const y of [-0.17, 0.03]) D.add(matFloatWhite, spG(0.044, 10, 6), x, y, 5.446);
    for (const y of [-0.147, 0.007]) D.add(matFloatRed, cyG(0.046, 0.046, 0.026), x, y, 5.446);
  }
  D.add(matRope, toG(0.079, 0.014, 5, 14), 6.32, 0.86, 3.55, HALF, 0, 0);
  D.flush(group, new Set([matLampGlass, matFlameCore, matBrass, matWorm, matSoil, matBucketWater, matPaper, matEnamel]));

  // =========================== 11. ПОПЛАВОК, ЛЕСКА, ДИНАМИКА ==================
  const TARGET = { x: 7.05, y: waterY, z: 4.98 };
  const bobber = new THREE.Group(); bobber.name = 'float'; group.add(bobber);
  {
    const body = new THREE.Mesh(spG(0.034, 12, 9), matFloatWhite); body.scale.set(1, 1.5, 1); body.position.y = 0.030; body.castShadow = true; bobber.add(body);
    const redG = merge([
      new THREE.SphereGeometry(0.036, 12, 5, 0, TAU, 0, HALF).translate(0, 0.05, 0),
      cyG(0.0055, 0.007, 0.08, 6).translate(0, 0.125, 0),
      spG(0.0095, 8, 6).translate(0, 0.168, 0),
      toG(0.036, 0.006, 4, 14).rotateX(HALF).translate(0, 0.05, 0),
    ]);
    const red = new THREE.Mesh(redG, matFloatRed); red.castShadow = true; bobber.add(red);
  }
  bobber.position.set(TARGET.x, waterY, TARGET.z);
  const LINE_N = 14, linePos = new Float32Array((LINE_N + 1) * 3), lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3).setUsage(THREE.DynamicDrawUsage));
  const fishLine = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xf6eedb, transparent: true, opacity: 0.85, depthWrite: false }));
  fishLine.frustumCulled = false; fishLine.name = 'fishing-line'; group.add(fishLine);
  const catchFish = new THREE.Mesh(fGeo, matFish); catchFish.name = 'caught-fish'; catchFish.castShadow = false; catchFish.receiveShadow = true; catchFish.visible = false; group.add(catchFish);
  const jumpFish = new THREE.Mesh(fGeo, matFish);
  jumpFish.name = 'leaping-fish'; jumpFish.visible = false; group.add(jumpFish);
  const splash = ctx.river?.api.splash;
  // круги на воде (пул)
  const RIP_N = 7, ripGeo = new THREE.RingGeometry(0.7, 1, 22).rotateX(-HALF), rips = [];
  for (let i = 0; i < RIP_N; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xfff3d8, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(ripGeo, mat); m.visible = false; m.renderOrder = 4; m.frustumCulled = false; group.add(m);
    rips.push({ mesh: m, mat, on: false, age: 0, delay: 0, dur: 1, r0: 0.05, r1: 0.3, str: 1 });
  }
  let ripCur = 0;
  const ripple = (x, z, delay, dur, r0, r1, str) => {
    let k = -1;
    for (let i = 0; i < RIP_N; i++) { const j = (ripCur + i) % RIP_N; if (!rips[j].on) { k = j; break; } }
    if (k < 0) { k = ripCur; }
    ripCur = (k + 1) % RIP_N;
    const rp = rips[k]; rp.on = true; rp.age = 0; rp.delay = delay; rp.dur = dur; rp.r0 = r0; rp.r1 = r1; rp.str = str;
    rp.mesh.position.set(x, waterY + 0.012, z); rp.mesh.visible = false; rp.mat.opacity = 0;
  };

  // Форель играет в стороне от поплавка. Когда лодка на течении, прыжок
  // переносится за корму. Уже начатый прыжок завершается и при забросе.
  let leapT = -2.1, leapIndex = 0, fromX, fromZ, toX, toZ, peak, duration, heading, distance;
  function updateLeap(dt) {
    if (fishing && leapT < 0) { leapT = Math.min(leapT, -1.6); return; }
    const prev = leapT;
    leapT += dt;
    if (leapT < 0) return;
    if (prev < 0) {
      const far = afloatTarget || afloat > 0.15, reverse = leapIndex % 2;
      const ax = far ? 3.82 : 4.14, az = far ? 7.63 : 7.37;
      const endX = far ? 4.06 : 5.58, endZ = far ? 6.64 : 7.19;
      fromX = reverse ? endX : ax; fromZ = reverse ? endZ : az;
      toX = reverse ? ax : endX; toZ = reverse ? az : endZ;
      heading = Math.atan2(fromZ - toZ, toX - fromX);
      distance = Math.hypot(toX - fromX, toZ - fromZ);
      peak = reverse ? 0.46 : 0.63; duration = reverse ? 0.84 : 1;
      jumpFish.scale.setScalar(reverse ? 1.08 : 1.27);
      ripple(fromX, fromZ, 0, 0.62, 0.04, 0.24, 0.8);
    }
    const u = (leapT - 0.19) / duration;
    if (prev < 0.19 && leapT >= 0.19) splash?.(fromX, fromZ, 0.72);
    if (prev < 0.19 + duration && leapT >= 0.19 + duration) {
      splash?.(toX, toZ, 1.25);
      ripple(toX, toZ, 0, 1.12, 0.07, 0.46, 0.95);
      ripple(toX, toZ, 0.13, 0.97, 0.04, 0.34, 0.65);
    }
    if (u > 1.15) {
      jumpFish.visible = false;
      leapT = -4.5 - 1.25 * (leapIndex++ % 3);
    } else if (u > -0.11) {
      jumpFish.visible = true;
      jumpFish.position.set(lerp(fromX, toX, u), waterY + 4 * peak * u * (1 - u), lerp(fromZ, toZ, u));
      const flick = Math.sin(TAU * 3 * u);
      jumpFish.rotation.set(0.48 * Math.sin(TAU * u), heading + 0.16 * flick,
        Math.atan2(4 * peak * (1 - 2 * u), distance) + 0.09 * flick, 'YZX');
    }
  }

  // =========================== 12. СОСТОЯНИЕ И API ==============================
  let afloat = 0, afloatTarget = false, fishing = false, fishT = 0, phase = -1, castResolve = null;
  let fishCount = 1, popI = -1, popT = 0, modeCache = 'sunset';
  const applyFish = () => {
    for (let i = 0; i < bucketFish.length; i++) {
      bucketFish[i].visible = i < fishCount;
      bucketFish[i].scale.setScalar(FISH_SCALE[i]);
    }
  };
  applyFish();
  const addBucketFish = () => {
    const prev = fishCount; fishCount = Math.min(5, fishCount + 1); applyFish();
    if (fishCount > prev) { popI = fishCount - 1; popT = 0; }
  };
  const api = {
    cast() {
      if (fishing) return Promise.resolve(false);
      fishing = true; fishT = 0; phase = 0; catchFish.visible = false;
      return new Promise((resolve) => { castResolve = resolve; });
    },
    setBoatAfloat(on) { afloatTarget = !!on; return afloatTarget; },
    isBoatAfloat() { return afloatTarget; },
    isFishing() { return fishing; },
    setFishCount(n) {
      fishCount = clamp(Math.round(Number(n) || 0), 0, 5); popI = -1; applyFish(); return fishCount;
    },
  };
  // конец фаз анимации заброса, с: заброс 0.30 + 0.44, ожидание 1.80, поклёвка 0.42, подсечка 0.16,
  // вываживание 0.40 + 0.26 + 0.22 + 0.10 ⇒ итог 4.10 с.
  const E = [0.30, 0.74, 2.54, 2.96, 3.12, 3.52, 3.78, 4.00, 4.10];
  const LAUNCH = [6.58, 1.42, 4.72], HANG = [6.52, 0.74, 4.80], ABV = [5.68, 0.72, 4.86], HOK = [6.74, 0.13, 4.88];
  const baseYaw = -0.35, basePitch = 0.47;

  function update(t, dt, state) {
    dt = Math.min(0.05, Math.max(0, dt || 0));
    // ---------- лодка: плавно отходит к BOAT.drift и покачивается / возвращается
    afloat = damp(afloat, afloatTarget ? 1 : 0, 0.85, dt);
    updateBoat(t, afloat);
    updateLeap(dt);

    // ---------- удочка, поплавок, рыба
    let bobX = TARGET.x, bobY = waterY, bobZ = TARGET.z, bobTilt = 0.04 * Math.sin(t * 1.4);
    let yawOff = 0.012 * Math.sin(t * 0.7 + 1), pitchOff = 0.020 * Math.sin(t * 0.9) + 0.007 * Math.sin(t * 2.3 + 0.5);
    let bend = 0.03 + 0.022 * Math.sin(t * 1.1 + 0.6), sag = 0.095 + 0.012 * Math.sin(t * 0.8);
    if (!fishing) {
      bobX = TARGET.x + 0.012 * Math.sin(t * 0.55); bobZ = TARGET.z + 0.008 * Math.sin(t * 0.7 + 1);
      bobY = waterY + 0.004 * Math.sin(t * 1.9) + 0.005 * Math.sin(t * 3.1 + 0.4);
      if (catchFish.visible) catchFish.visible = false;
    } else {
      fishT += dt;
      let si = 0; while (si < E.length && fishT >= E[si]) si++;
      if (si !== phase) {
        phase = si;
        if (si === 2) {   // поплавок упал: всплеск и круги
          splash?.(TARGET.x, TARGET.z, 0.52);
          ripple(TARGET.x, TARGET.z, 0, 0.95, 0.06, 0.34, 1); ripple(TARGET.x, TARGET.z, 0.1, 1.05, 0.05, 0.25, 0.7);
          ripple(TARGET.x, TARGET.z, 0.95, 0.85, 0.04, 0.18, 0.5);
        } else if (si === 3) {
          ripple(TARGET.x, TARGET.z, 0, 0.55, 0.04, 0.24, 0.95); ripple(TARGET.x, TARGET.z, 0.16, 0.5, 0.035, 0.17, 0.7);
        } else if (si === 4) {
          splash?.(HOK[0], HOK[2], 0.92);
          ripple(HOK[0], HOK[2], 0, 0.72, 0.05, 0.32, 1);
        } else if (si === 8) {   // рыба упала в ведро
          ripple(TARGET.x, TARGET.z, 0.1, 0.85, 0.05, 0.3, 0.9);
          if (catchFish.visible) catchFish.visible = false;
          addBucketFish();
        }
      }
      if (si >= 9) {
        fishing = false; phase = -1; catchFish.visible = false;
        bobX = TARGET.x; bobY = waterY; bobZ = TARGET.z; yawOff = 0; pitchOff = 0; bend = 0; sag = 0.095;
        const done = castResolve; castResolve = null; if (done) done(true);
      } else if (si === 0) {           // замах
        const u = clamp(fishT / E[0]), e = easeInOutCubic(u);
        yawOff = 0.24 * e; pitchOff = 0.62 * easeOutCubic(u); bend = -0.17 * e;
        bobX = lerp(TARGET.x, LAUNCH[0], e); bobZ = lerp(TARGET.z, LAUNCH[2], e); bobY = lerp(TARGET.y, LAUNCH[1], e) + 0.20 * Math.sin(PI * u);
        sag = 0.02; bobTilt = -0.25 * e;
      } else if (si === 1) {           // полёт поплавка по дуге
        const u = clamp((fishT - E[0]) / (E[1] - E[0])), e = easeInOutCubic(u);
        yawOff = 0.24 - 0.40 * e; pitchOff = 0.62 - 0.98 * e; bend = -0.17 + 0.34 * Math.sin(PI * u);
        bobX = lerp(LAUNCH[0], TARGET.x, u); bobZ = lerp(LAUNCH[2], TARGET.z, u); bobY = lerp(LAUNCH[1], TARGET.y, u) + 0.55 * 4 * u * (1 - u);
        sag = 0.02 + 0.03 * u; bobTilt = 0.5 * (1 - u);
      } else if (si === 2) {           // ожидание поклёвки
        const v = fishT - E[1], rec = easeOutCubic(clamp(v / 0.5));
        yawOff = -0.16 * (1 - rec) + 0.012 * Math.sin(t * 0.7 + 1);
        pitchOff = -0.36 * (1 - rec) + 0.02 * Math.sin(t * 0.9);
        bend = -0.17 * (1 - rec) + 0.03 + 0.022 * Math.sin(t * 1.1);
        bobX = TARGET.x + 0.015 * Math.sin(t * 0.5); bobZ = TARGET.z + 0.01 * Math.sin(t * 0.63);
        bobY = waterY + 0.048 * Math.exp(-v * 7.5) * Math.sin(v * 26) + 0.006 * Math.sin(t * 2.1) + 0.004 * Math.sin(t * 3.3 + 0.5);
        sag = 0.095 - 0.03 * Math.exp(-v * 4); bobTilt = 0.05 * Math.sin(t * 2.4);
      } else if (si === 3) {           // поклёвка: поплавок ныряет, удилище вздрагивает
        const u = clamp((fishT - E[2]) / (E[3] - E[2])), d = smoothstep(0, 0.32, u);
        bobX = TARGET.x + 0.035 * Math.sin(u * 30) * d; bobZ = TARGET.z + 0.022 * Math.sin(u * 23 + 1) * d;
        bobY = waterY - 0.14 * d + 0.025 * Math.sin(u * 46) * d * Math.sin(PI * u);
        yawOff = 0.03 * Math.sin(u * 20) * d; pitchOff = 0.025 * Math.sin(u * 28) * d + 0.10 * smoothstep(0.72, 1, u);
        bend = 0.06 * Math.sin(u * 24) * d + 0.08 * smoothstep(0.7, 1, u); sag = 0.04; bobTilt = 0.55 * d;
      } else if (si === 4) {           // подсечка
        const u = clamp((fishT - E[3]) / (E[4] - E[3])), e = easeOutCubic(u);
        yawOff = 0.14 * e; pitchOff = 0.10 * (1 - e) + 0.72 * e; bend = 0.08 * (1 - e) - 0.42 * e;
        bobX = lerp(TARGET.x, HOK[0], e); bobZ = lerp(TARGET.z, HOK[2], e); bobY = lerp(waterY, HOK[1], e) + 0.36 * Math.sin(PI * u);
        sag = 0.025; bobTilt = -0.3;
      } else if (si === 5) {           // вываживание: рыба выходит из воды на леске
        const u = clamp((fishT - E[4]) / (E[5] - E[4])), e = easeInOutCubic(u);
        yawOff = lerp(0.14, 0.12, e); pitchOff = lerp(0.72, 0.48, e); bend = lerp(-0.42, -0.30, e);
        bobX = lerp(HOK[0], HANG[0], e); bobZ = lerp(HOK[2], HANG[2], e); bobY = lerp(HOK[1], HANG[1], e) + 0.12 * Math.sin(PI * u);
        sag = 0.025; bobTilt = -0.35;
        catchFish.visible = true;
        catchFish.position.set(lerp(6.76, 6.52, e), lerp(-0.30, 0.54, e) + 0.08 * Math.sin(PI * u), lerp(4.88, 4.80, e));
        catchFish.rotation.set(0, 0.5 * Math.sin(fishT * 9), HALF + 0.25 * Math.sin(fishT * 17) * (0.4 + 0.6 * e));
        catchFish.scale.setScalar(1);
      } else if (si === 6) {           // заносят над ведром
        const u = clamp((fishT - E[5]) / (E[6] - E[5])), e = easeInOutCubic(u);
        yawOff = lerp(0.12, 0.30, e); pitchOff = lerp(0.48, 0.30, e); bend = lerp(-0.30, -0.22, e);
        bobX = lerp(HANG[0], ABV[0], e); bobZ = lerp(HANG[2], ABV[2], e); bobY = lerp(HANG[1], ABV[1], e) + 0.24 * Math.sin(PI * u);
        sag = 0.025; bobTilt = -0.3;
        catchFish.position.set(lerp(6.52, 5.66, e), lerp(0.54, 0.50, e) + 0.14 * Math.sin(PI * u), lerp(4.80, 4.86, e));
        catchFish.rotation.set(0, 0.6 * Math.sin(fishT * 11 + 0.5), HALF + 0.3 * Math.sin(fishT * 19));
        catchFish.scale.setScalar(1);
      } else if (si === 7) {           // рыба падает в ведро, поплавок возвращается на воду
        const u = clamp((fishT - E[6]) / (E[7] - E[6])), e = easeInOutCubic(u);
        const u2 = clamp((fishT - E[6]) / (E[8] - E[6])), e2 = easeInOutCubic(u2);
        yawOff = lerp(0.30, 0.04, e); pitchOff = lerp(0.30, 0.02, e); bend = lerp(-0.22, 0.02, e);
        catchFish.position.set(lerp(5.66, 5.64, e), lerp(0.50, 0.33, e), 4.86);
        catchFish.rotation.set(0, 0.4 * Math.sin(fishT * 12), HALF - 0.2 * e);
        catchFish.scale.setScalar(1 - 0.22 * e); catchFish.visible = u < 1;
        bobX = lerp(ABV[0], TARGET.x, e2); bobZ = lerp(ABV[2], TARGET.z, e2); bobY = lerp(ABV[1], waterY, e2) + 0.28 * Math.sin(PI * e2);
        sag = 0.03; bobTilt = 0.35 * Math.sin(PI * e2);
      } else {                          // settle: поплавок дотягивает дугу до воды, удилище замирает
        const u = clamp((fishT - E[7]) / (E[8] - E[7])), rec = easeOutCubic(u);
        const u2 = clamp((fishT - E[6]) / (E[8] - E[6])), e2 = easeInOutCubic(u2);
        yawOff = 0.04 * (1 - rec); pitchOff = 0.02 * (1 - rec); bend = 0.02 * (1 - rec);
        bobX = lerp(ABV[0], TARGET.x, e2); bobZ = lerp(ABV[2], TARGET.z, e2); bobY = lerp(ABV[1], waterY, e2) + 0.28 * Math.sin(PI * e2);
        bobTilt = 0.35 * Math.sin(PI * e2); sag = 0.03 + 0.05 * u;
      }
    }
    // ---------- применяем позы
    rod.root.rotation.y = baseYaw + yawOff;
    rod.pitch.rotation.z = basePitch + pitchOff;
    rod.joints[0].rotation.z = bend * 0.62 + 0.01 * Math.sin(t * 1.3);
    rod.joints[1].rotation.z = bend * 1.05 + 0.018 * Math.sin(t * 1.3 + 0.5);
    bobber.position.set(bobX, bobY, bobZ);
    bobber.rotation.set(0.05 * Math.sin(t * 1.2 + 0.3), 0, bobTilt);
    rod.tip.getWorldPosition(_v2); group.worldToLocal(_v2);
    _v1.set(0, 0.168, 0).applyQuaternion(bobber.quaternion).add(bobber.position);
    const ex = _v1.x, ey = _v1.y, ez = _v1.z;
    for (let i = 0; i < LINE_N; i++) {
      const u = i / (LINE_N - 1);
      linePos[i * 3] = _v2.x + (ex - _v2.x) * u;
      linePos[i * 3 + 1] = _v2.y + (ey - _v2.y) * u - sag * 4 * u * (1 - u);
      linePos[i * 3 + 2] = _v2.z + (ez - _v2.z) * u;
    }
    const onHook = phase === 5 || phase === 6;
    if (onHook) {
      _v1.set(0.14, 0, 0).applyQuaternion(catchFish.quaternion).add(catchFish.position);
      _v1.toArray(linePos, LINE_N * 3);
    }
    lineGeo.setDrawRange(0, onHook ? LINE_N + 1 : LINE_N);
    lineGeo.attributes.position.needsUpdate = true;
    // ---------- круги на воде
    for (let i = 0; i < RIP_N; i++) {
      const rp = rips[i]; if (!rp.on) continue;
      rp.age += dt;
      if (rp.age < rp.delay) { rp.mesh.visible = false; continue; }
      const u = (rp.age - rp.delay) / rp.dur;
      if (u >= 1) { rp.on = false; rp.mesh.visible = false; rp.mat.opacity = 0; continue; }
      rp.mesh.visible = true;
      const sc = lerp(rp.r0, rp.r1, easeOutCubic(u)); rp.mesh.scale.set(sc, 1, sc);
      rp.mat.opacity = rp.str * 0.62 * Math.pow(1 - u, 1.6);
    }
    // ---------- фонарь: тёплая эмиссия и ореол (без PointLight), зависит от времени суток
    const mode = (state && state.timeMode) || modeCache; modeCache = mode;
    const night = mode === 'night', day = mode === 'day';
    const flick = 0.9 + 0.07 * Math.sin(t * 9.3) + 0.04 * Math.sin(t * 17.1 + 1.3);
    matLampGlass.emissiveIntensity = (night ? 2.4 : day ? 0.35 : 1.45) * flick;
    matFlameCore.emissiveIntensity = (night ? 2.2 : day ? 0.3 : 1.3) * flick;
    lampGlow.material.opacity = (night ? 0.62 : day ? 0.07 : 0.32) * (0.86 + 0.14 * flick);
    const gs = night ? 1.12 : day ? 0.62 : 0.86; lampGlow.scale.set(gs, gs, 1);
    // ---------- табличка чуть покачивается, новая рыба «выпрыгивает» в ведре
    signPivot.rotation.x = 0.034 * Math.sin(t * 1.05) + 0.011 * Math.sin(t * 2.1 + 0.6);
    if (popI >= 0) {
      popT += dt; const s = popT >= 0.3 ? 1 : 0.55 + 0.45 * easeOutCubic(popT / 0.3);
      bucketFish[popI].scale.setScalar(FISH_SCALE[popI] * s);
      if (popT >= 0.3) popI = -1;
    }
  }

  return { group, update, api };
}

