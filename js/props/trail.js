// miniForestCamp · js/props/trail.js
// Тропа в лес: резной указатель-столб с читаемыми стрелками, столбики-фонарики
// вдоль TRAIL.lanterns (тёплое стекло + эмиссия + спрайт, без PointLight),
// каменная пирамидка, створные метки, следы путника и зверя, ленты и бубенец.
// Все огни управляются API setLights(on) / areLightsOn(); update(t, dt, state)
// мерцает, покачивает подвесы и плавно включает/выключает фонарики.
import * as THREE from 'three';
import {
  std, matte, canvasTexture, glowSprite, instanced as kitInstanced, merge, makeRng, clamp, damp, TAU,
} from '../core/kit.js';
import { TRAIL, PATHS, groundHeight, VIEWS } from '../core/layout.js';

const SIGN_YAW = 0.86;                 // лицом к обзорной камере и виду «Тропа»
const SEED = 0x7a11e;

// --- Мелкие помощники геометрии ------------------------------------------------
const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _s = new THREE.Vector3();
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler();

function limb(a, b, r0, r1, seg = 5) {
  _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = _a.length();
  if (len < 1e-4) return null;
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, true);
  _q.setFromUnitVectors(UP, _a.normalize());
  _b.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5);
  _m.compose(_b, _q, _s.set(1, 1, 1));
  g.applyMatrix4(_m);
  return g;
}

function place(geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  _e.set(rx, ry, rz); _q.setFromEuler(_e);
  _m.compose(_a.set(x, y, z), _q, _s.set(sx, sy, sz));
  geo.applyMatrix4(_m);
  return geo;
}

function uvScale(geo, su, sv) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return geo;
}

function addMesh(parent, geo, mat, name, cast = true, receive = true) {
  const m = new THREE.Mesh(geo, mat);
  m.name = name; m.castShadow = cast; m.receiveShadow = receive;
  parent.add(m);
  return m;
}

function matrixOf(x, y, z, rx = 0, ry = 0, rz = 0) {
  _e.set(rx, ry, rz); _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q, new THREE.Vector3(1, 1, 1));
}

// kit.instanced добавляет меш в группу только через opts.parent — оборачиваем.
function instanced(parent, geometry, material, transforms, opts = {}) {
  return kitInstanced(parent, geometry, material, transforms, { ...opts, parent });
}

// --- Текстовая атлас-карта для стрелок -----------------------------------------
function makeLabelAtlas() {
  const labels = ['К ДОМУ', 'К РЕКЕ', 'В ЛЕС', 'К КОСТРУ'];
  return canvasTexture(1024, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < labels.length; i++) {
      const cy = i * 128 + 64;
      const label = labels[i];
      g.save();
      g.font = '700 84px Georgia, "Times New Roman", serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      // Строка атласа 8:1, а дощечка ~3.5:1 — растягиваем вязь по X, чтобы
      // буквы на дощечке не были сжаты; длинные надписи вписываем в 850 px.
      const tw = Math.max(1, g.measureText(label).width);
      const k = Math.min(2.2, 850 / tw);
      g.translate(512, cy);
      g.scale(k, 1);
      g.fillStyle = 'rgba(250, 228, 186, 0.55)';
      g.fillText(label, 1.4, 4);
      g.fillStyle = '#2a190c';
      g.fillText(label, 0, 0);
      g.restore();
      // Тонкие росчерки и точки по краям — «резьба» по дереву; прижаты к тексту.
      const half = Math.min(430, (tw * k) / 2 + 24);
      g.strokeStyle = 'rgba(42, 25, 12, 0.62)';
      g.lineWidth = 5; g.lineCap = 'round';
      g.beginPath();
      g.moveTo(512 - half - 34, cy); g.lineTo(512 - half - 8, cy);
      g.moveTo(512 + half + 8, cy); g.lineTo(512 + half + 34, cy);
      g.stroke();
      g.fillStyle = 'rgba(42, 25, 12, 0.72)';
      g.beginPath(); g.arc(512 - half - 46, cy, 7, 0, TAU); g.arc(512 + half + 46, cy, 7, 0, TAU); g.fill();
    }
  }, { clamp: true, anisotropy: 8 });
}

// --- УКАЗАТЕЛЬ -----------------------------------------------------------------
const BOARDS = [
  { dir: 1, y: 2.1, len: 0.94, ry: 0.055, rz: 0.025 },
  { dir: 1, y: 1.83, len: 0.96, ry: -0.04, rz: -0.02 },
  { dir: -1, y: 1.56, len: 0.88, ry: 0.05, rz: 0.018 },
  { dir: -1, y: 1.29, len: 0.86, ry: -0.035, rz: -0.025 },
];

function boardShapeGeo(len, dir) {
  const L = len / 2, T = 0.155, h = 0.105;
  const raw = [
    [-L + 0.03, -h + 0.008], [-L, -h + 0.02], [-L, h - 0.02], [-L + 0.03, h - 0.008],
    [L - T - 0.04, h], [L - T + 0.02, h - 0.02], [L, 0.006], [L - T + 0.025, -h + 0.02], [L - T - 0.04, -h],
  ];
  const sh = new THREE.Shape();
  raw.forEach((p, i) => {
    const x = p[0] * dir;
    if (i === 0) sh.moveTo(x, p[1]); else sh.lineTo(x, p[1]);
  });
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1, curveSegments: 1 });
  geo.translate(0, 0, -0.025);
  return geo;
}

function buildSign(ctx, group, rng, stoneT) {
  const sx = TRAIL.sign.x, sz = TRAIL.sign.z;
  const sign = new THREE.Group();
  sign.name = 'signpost';
  sign.position.set(sx, groundHeight(sx, sz), sz);
  sign.rotation.y = SIGN_YAW;
  group.add(sign);
  const signM = matrixOf(sx, groundHeight(sx, sz), sz, 0, SIGN_YAW, 0);

  // ---- материалы указателя ----
  const woodFine = ctx.tex.woodFine;
  const matPost = std({ map: woodFine, color: 0xc9a988, roughness: 0.92 });
  const matBoard = std({ map: woodFine, color: 0xf2d6ac, roughness: 0.84 });
  const matCarved = std({ color: 0xefcf9a, roughness: 0.8 });
  const matIron = ctx.materials.iron || std({ color: 0x262a2b, metalness: 0.7, roughness: 0.55 });
  const matRope = ctx.materials.rope || std({ color: 0xb7a37c, roughness: 1 });
  const matSeed = matte(0xc49a52, { roughness: 0.95 });
  const matBrass = ctx.materials.brass || std({ color: 0xc29a56, metalness: 0.78, roughness: 0.34 });

  // ---- деревянный столб, козырёк, жердочки ----
  const postParts = [];
  postParts.push(uvScale(place(new THREE.CylinderGeometry(0.068, 0.106, 2.46, 8, 4, true), 0, 1.23, 0), 1.6, 3.2));
  postParts.push(uvScale(place(new THREE.CylinderGeometry(0.108, 0.118, 0.1, 8, 1, true), 0, 0.05, 0), 1.6, 0.6));
  // жердочка для лент (влево) и кормушки (вправо)
  postParts.push(limb([-0.05, 1.02, 0.03], [-0.42, 1.1, 0.075], 0.03, 0.021, 5));
  postParts.push(limb([-0.42, 1.1, 0.075], [-0.79, 1.185, 0.14], 0.021, 0.01, 5));
  postParts.push(limb([-0.64, 1.148, 0.113], [-0.7, 1.235, 0.15], 0.014, 0.006, 4));
  postParts.push(limb([0.06, 1.1, 0.03], [0.34, 1.14, 0.045], 0.026, 0.018, 5));
  postParts.push(limb([0.34, 1.14, 0.045], [0.52, 1.12, 0.05], 0.018, 0.009, 4));
  // кормушка: подвес, лоток с бортиками, двускатная крыша, верёвочки
  postParts.push(place(new THREE.BoxGeometry(0.27, 0.035, 0.19), 0.34, 0.86, 0.05));
  postParts.push(place(new THREE.BoxGeometry(0.27, 0.05, 0.018), 0.34, 0.895, 0.14));
  postParts.push(place(new THREE.BoxGeometry(0.27, 0.05, 0.018), 0.34, 0.895, -0.04));
  postParts.push(place(new THREE.BoxGeometry(0.018, 0.05, 0.19), 0.21, 0.895, 0.05));
  postParts.push(place(new THREE.BoxGeometry(0.018, 0.05, 0.19), 0.47, 0.895, 0.05));
  postParts.push(place(new THREE.BoxGeometry(0.25, 0.018, 0.125), 0.34, 1.015, 0.005, 0.62, 0, 0));
  postParts.push(place(new THREE.BoxGeometry(0.25, 0.018, 0.125), 0.34, 1.015, 0.095, -0.62, 0, 0));
  postParts.push(place(new THREE.CylinderGeometry(0.012, 0.012, 0.255, 5), 0.34, 1.055, 0.05, 0, 0, Math.PI / 2));
  postParts.push(limb([0.23, 0.885, 0.12], [0.23, 1.14, 0.05], 0.005, 0.005, 4));
  postParts.push(limb([0.45, 0.885, 0.12], [0.45, 1.14, 0.05], 0.005, 0.005, 4));
  postParts.push(limb([0.23, 0.885, -0.02], [0.23, 1.14, 0.03], 0.005, 0.005, 4));
  postParts.push(limb([0.45, 0.885, -0.02], [0.45, 1.14, 0.03], 0.005, 0.005, 4));
  // козырёк над столбом (двускатный)
  postParts.push(place(new THREE.BoxGeometry(0.44, 0.04, 0.38), -0.155, 2.625, 0.02, 0, 0, 0.62));
  postParts.push(place(new THREE.BoxGeometry(0.44, 0.04, 0.38), 0.155, 2.625, 0.02, 0, 0, -0.62));
  postParts.push(place(new THREE.CylinderGeometry(0.028, 0.028, 0.44, 6), 0, 2.765, 0.02, Math.PI / 2, 0, 0));
  // подзор у козырька — резной зубчатый фартук
  postParts.push(place(new THREE.BoxGeometry(0.3, 0.055, 0.028), 0, 2.505, 0.23));
  addMesh(sign, merge(postParts), matPost, 'sign-wood', true, true);

  // ---- дощечки-стрелки ----
  const boardParts = [];
  const labelParts = [];
  const ironParts = [];
  for (let i = 0; i < BOARDS.length; i++) {
    const B = BOARDS[i];
    const bx = B.dir * 0.31;
    const M = matrixOf(bx, B.y, 0.085, 0, B.ry, B.rz);
    const bg = boardShapeGeo(B.len, B.dir);
    bg.applyMatrix4(M);
    boardParts.push(bg);
    // текстовая табличка (строка атласа i)
    const tw = 0.62, th = 0.185;
    const tg = new THREE.PlaneGeometry(tw, th);
    const uv = tg.attributes.uv;
    for (let k = 0; k < uv.count; k++) {
      const v0 = uv.getY(k);
      uv.setY(k, (3 - i) * 0.25 + v0 * 0.25);
    }
    tg.translate(-B.dir * 0.055, 0, 0.034);
    tg.applyMatrix4(M);
    labelParts.push(tg);
    // кованые гвозди
    for (const ny of [-0.045, 0.045]) {
      const ng = new THREE.CylinderGeometry(0.013, 0.017, 0.018, 6);
      ng.rotateX(Math.PI / 2);
      ng.translate(-B.dir * 0.365, ny, 0.038);
      ng.applyMatrix4(M);
      ironParts.push(ng);
    }
  }
  addMesh(sign, merge(boardParts), matBoard, 'sign-boards', true, true);
  const atlas = makeLabelAtlas();
  const labelMat = new THREE.MeshStandardMaterial({
    map: atlas, transparent: true, alphaTest: 0.04, roughness: 0.92, metalness: 0,
    depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const labelMesh = addMesh(sign, merge(labelParts), labelMat, 'sign-labels', false, false);
  labelMesh.renderOrder = 4;

  // ---- кованые детали: бандаж, гвозди, крюк бубенца ----
  ironParts.push(place(new THREE.CylinderGeometry(0.114, 0.12, 0.075, 10, 1, true), 0, 0.2, 0, 0, 0, 0));
  for (let i = 0; i < 4; i++) {
    const a = i * TAU / 4 + 0.4;
    ironParts.push(place(new THREE.SphereGeometry(0.016, 6, 5), Math.cos(a) * 0.12, 0.2, Math.sin(a) * 0.12, 0, 0, 0, 1, 1, 1));
  }
  // крюк под бубенец у правого ската
  ironParts.push(limb([0.17, 2.52, 0.11], [0.25, 2.5, 0.11], 0.011, 0.008, 4));
  ironParts.push(limb([0.25, 2.5, 0.11], [0.255, 2.455, 0.11], 0.008, 0.006, 4));
  ironParts.push(place(new THREE.TorusGeometry(0.02, 0.006, 5, 12), 0.255, 2.44, 0.11, 0, 0, 0));
  addMesh(sign, merge(ironParts), matIron, 'sign-iron', true, true);

  // ---- верёвочные обмотки и узел ----
  const ropeParts = [];
  for (const y of [2.3, 2.325, 2.35]) ropeParts.push(place(new THREE.TorusGeometry(0.079, 0.012, 5, 14), 0, y, 0, Math.PI / 2, 0, 0));
  ropeParts.push(place(new THREE.SphereGeometry(0.028, 7, 6), 0.03, 2.31, 0.085, 0, 0, 0, 1, 0.85, 0.9));
  ropeParts.push(limb([0.04, 2.3, 0.095], [0.075, 2.13, 0.115], 0.012, 0.008, 4));
  ropeParts.push(limb([0.03, 2.3, 0.1], [0.01, 2.17, 0.12], 0.011, 0.007, 4));
  ropeParts.push(place(new THREE.TorusGeometry(0.031, 0.01, 5, 12), -0.06, 1.03, 0.035, 0.9, 0.3, 0.2));
  ropeParts.push(place(new THREE.TorusGeometry(0.024, 0.009, 5, 12), 0.08, 1.1, 0.03, 0.6, 0.2, 0.5));
  addMesh(sign, merge(ropeParts), matRope, 'sign-rope', true, true);

  // ---- резные листья на столбе ----
  function leafGeo(s, rot) {
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.09 * s);
    sh.bezierCurveTo(0.055 * s, -0.05 * s, 0.06 * s, 0.03 * s, 0, 0.095 * s);
    sh.bezierCurveTo(-0.06 * s, 0.03 * s, -0.055 * s, -0.05 * s, 0, -0.09 * s);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.009, bevelEnabled: false, curveSegments: 6 });
    g.translate(0, 0, 0);
    if (rot) g.rotateZ(rot);
    return g;
  }
  const carvedParts = [];
  carvedParts.push(place(leafGeo(1.0, 0.35), 0.01, 0.63, 0.094));
  carvedParts.push(place(leafGeo(0.82, -0.45), -0.045, 0.79, 0.088));
  carvedParts.push(place(leafGeo(0.66, 0.95), 0.05, 0.46, 0.098));
  carvedParts.push(place(new THREE.SphereGeometry(0.026, 8, 6), 0.0, 0.86, 0.092, 0, 0, 0, 1, 1.25, 0.7));
  carvedParts.push(place(new THREE.CylinderGeometry(0.012, 0.016, 0.16, 5), 0.04, 0.5, 0.094, 0, 0, 0.55));
  addMesh(sign, merge(carvedParts), matCarved, 'sign-carving', true, false);

  // ---- зёрнышки в кормушке ----
  const seedParts = [];
  for (let i = 0; i < 15; i++) {
    const gx = 0.34 + rng.range(-0.095, 0.095), gz = 0.05 + rng.range(-0.06, 0.06);
    seedParts.push(scaleSphere(gx, 0.888 + rng.range(0, 0.012), gz, rng.range(0.011, 0.017), rng.range(0.008, 0.013)));
  }
  addMesh(sign, merge(seedParts), matSeed, 'feeder-seeds', false, true);

  // ---- ленточки на жердочке (качаются в update) ----
  const ribbonMat = new THREE.MeshStandardMaterial({ map: ctx.tex.linen, vertexColors: true, side: THREE.DoubleSide, roughness: 0.96, metalness: 0 });
  const ribbonDefs = [
    { x: -0.36, y: 1.072, z: 0.062, len: 0.3, col: '#e0aa55', phase: 0.2 },
    { x: -0.52, y: 1.107, z: 0.092, len: 0.36, col: '#c26445', phase: 1.7 },
    { x: -0.67, y: 1.141, z: 0.121, len: 0.27, col: '#9eaa72', phase: 3.1 },
  ];
  const ribbons = [];
  for (const R of ribbonDefs) {
    const g = new THREE.PlaneGeometry(0.052, R.len, 1, 5);
    g.translate(0, -R.len / 2, 0);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) + 0.014 * Math.sin(pos.getY(i) * 18 + R.phase));
    const c = new THREE.Color(R.col);
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pivot = new THREE.Group();
    pivot.position.set(R.x, R.y, R.z);
    pivot.rotation.y = 0.35;
    const mesh = new THREE.Mesh(g, ribbonMat);
    mesh.name = 'sign-ribbon'; mesh.castShadow = true; mesh.receiveShadow = true;
    pivot.add(mesh);
    sign.add(pivot);
    ribbons.push({ pivot, phase: R.phase, base: R.phase * 0.1 });
  }

  // ---- бубенец на крюке ----
  const bellPivot = new THREE.Group();
  bellPivot.position.set(0.255, 2.44, 0.11);
  const bellParts = [];
  bellParts.push(place(new THREE.TorusGeometry(0.017, 0.005, 5, 10), 0, -0.012, 0, 0, Math.PI / 2, 0));
  bellParts.push(place(new THREE.TorusGeometry(0.02, 0.005, 5, 10), 0, -0.044, 0, 0, 0, 0));
  bellParts.push(place(new THREE.CylinderGeometry(0.022, 0.026, 0.04, 8, 1, true), 0, -0.075, 0));
  bellParts.push(place(new THREE.CylinderGeometry(0.026, 0.055, 0.085, 10, 1, true), 0, -0.137, 0));
  bellParts.push(place(new THREE.TorusGeometry(0.055, 0.008, 6, 14), 0, -0.18, 0, Math.PI / 2, 0, 0));
  bellParts.push(place(new THREE.SphereGeometry(0.016, 7, 6), 0.008, -0.205, 0.004));
  bellParts.push(place(new THREE.TorusGeometry(0.011, 0.005, 5, 10), 0, -0.205, 0));
  const bellMesh = addMesh(bellPivot, merge(bellParts), matBrass, 'sign-bell', true, true);
  sign.add(bellPivot);

  // ---- камни у основания столба (в общий инстанс камней) ----
  const base = [[-0.17, 0.11, 0.07], [0.16, 0.12, 0.1], [0.02, -0.18, 0.08], [0.19, 0.03, -0.09], [-0.12, 0.05, -0.14]];
  for (const [lx, lz, r] of base) {
    const p = new THREE.Vector3(lx, 0.035, lz).applyMatrix4(signM);
    stoneT.push({ x: p.x, y: groundHeight(p.x, p.z) + r * 0.32, z: p.z, rx: rng.jitter(0.2), ry: rng.range(0, TAU), rz: rng.jitter(0.2), sx: r * 1.15, sy: r * 0.72, sz: r * 1.0, color: rng.pick(['#cfc7b2', '#b6b09f', '#d8cfb9', '#a9a594']) });
  }

  return { sign, ribbons, bell: bellPivot };
}

function scaleSphere(x, y, z, r, sy) {
  const g = new THREE.SphereGeometry(r, 6, 5);
  return place(g, x, y, z, 0, 0, 0, 1, sy / r, 1);
}

// --- СТОЛБИКИ-ФОНАРИКИ --------------------------------------------------------
function buildLanterns(ctx, group, rng, stoneT) {
  const list = TRAIL.lanterns;
  const matPost = std({ map: ctx.tex.woodFine, color: 0xb99a7a, roughness: 0.92 });
  const matBand = std({ color: 0xdba750, roughness: 0.82 });
  const matIron = ctx.materials.ironRough || std({ color: 0x2e3334, metalness: 0.6, roughness: 0.62 });
  const frameMat = ctx.materials.iron || std({ color: 0x25292a, metalness: 0.68, roughness: 0.58 });

  // Шаблон столбика: слегка изогнутый восьмигранный кол, шапка-навершие.
  const postParts = [];
  const pg = new THREE.CylinderGeometry(0.046, 0.078, 1.4, 8, 4, true);
  pg.translate(0, 0.7, 0);
  const pp = pg.attributes.position;
  for (let i = 0; i < pp.count; i++) { const y = pp.getY(i), t = y / 1.4; pp.setX(i, pp.getX(i) + 0.03 * t * t); }
  pg.computeVertexNormals();
  uvScale(pg, 1.6, 2.6);
  postParts.push(pg);
  postParts.push(place(new THREE.ConeGeometry(0.062, 0.12, 8), 0.03, 1.45, 0));
  postParts.push(place(new THREE.CylinderGeometry(0.088, 0.098, 0.07, 8, 1, true), 0.0, 0.045, 0));
  const postGeo = merge(postParts);

  // Шаблон кронштейна: хомут, плечо-крюк, завиток, кольцо.
  const bracketParts = [];
  bracketParts.push(place(new THREE.CylinderGeometry(0.060, 0.066, 0.08, 8, 1, true), 0.012, 1.3, 0));
  bracketParts.push(limb([0.02, 1.33, 0], [0.17, 1.43, 0], 0.017, 0.013, 5));
  bracketParts.push(limb([0.17, 1.43, 0], [0.385, 1.45, 0], 0.013, 0.01, 5));
  bracketParts.push(limb([0.385, 1.45, 0], [0.37, 1.378, 0], 0.01, 0.008, 5));
  bracketParts.push(place(new THREE.TorusGeometry(0.042, 0.007, 5, 14), 0.205, 1.372, 0, 0, 0, 0));
  bracketParts.push(place(new THREE.TorusGeometry(0.031, 0.0075, 5, 14), 0.37, 1.335, 0, 0, 0, 0));
  const bracketGeo = merge(bracketParts);
  const bandGeo = place(new THREE.CylinderGeometry(0.062, 0.068, 0.085, 8, 1, true), 0.0, 0.9, 0);

  // Шаблоны подвесного фонаря (локальные координаты: 0 — точка подвеса).
  const frameParts = [];
  frameParts.push(place(new THREE.TorusGeometry(0.024, 0.006, 5, 12), 0, -0.02, 0, 0, 0, 0));
  frameParts.push(place(new THREE.TorusGeometry(0.026, 0.006, 5, 12), 0, -0.052, 0, 0, Math.PI / 2, 0));
  frameParts.push(place(new THREE.SphereGeometry(0.026, 7, 6), 0, -0.078, 0));
  frameParts.push(place(new THREE.ConeGeometry(0.135, 0.09, 6), 0, -0.112, 0, 0, Math.PI / 6, 0));
  frameParts.push(place(new THREE.CylinderGeometry(0.137, 0.142, 0.018, 6, 1, true), 0, -0.163, 0, 0, Math.PI / 6, 0));
  frameParts.push(place(new THREE.CylinderGeometry(0.098, 0.104, 0.028, 6, 1, true), 0, -0.182, 0, 0, Math.PI / 6, 0));
  for (let k = 0; k < 6; k++) {
    const a = k * TAU / 6;
    frameParts.push(limb([Math.cos(a) * 0.095, -0.18, Math.sin(a) * 0.095], [Math.cos(a) * 0.095, -0.43, Math.sin(a) * 0.095], 0.0075, 0.0075, 4));
    if (k % 2 === 0) {
      const a2 = a + TAU / 6;
      frameParts.push(limb([Math.cos(a) * 0.095, -0.42, Math.sin(a) * 0.095], [Math.cos(a2) * 0.095, -0.2, Math.sin(a2) * 0.095], 0.0042, 0.0042, 4));
    }
  }
  frameParts.push(place(new THREE.CylinderGeometry(0.102, 0.1, 0.03, 6, 1, true), 0, -0.435, 0, 0, Math.PI / 6, 0));
  frameParts.push(place(new THREE.CylinderGeometry(0.095, 0.055, 0.032, 6), 0, -0.466, 0));
  frameParts.push(place(new THREE.ConeGeometry(0.034, 0.085, 6), 0, -0.522, 0, Math.PI, 0, 0));
  frameParts.push(place(new THREE.SphereGeometry(0.018, 7, 5), 0, -0.575, 0));
  const frameGeo = merge(frameParts);

  const glassGeo = place(new THREE.CylinderGeometry(0.083, 0.096, 0.235, 6, 1, true), 0, -0.305, 0, 0, Math.PI / 6, 0);
  const coreParts = [];
  const coreBody = new THREE.SphereGeometry(0.038, 8, 6);
  place(coreBody, 0, -0.325, 0, 0, 0, 0, 1, 1.55, 1);
  coreParts.push(coreBody);
  coreParts.push(place(new THREE.ConeGeometry(0.02, 0.085, 6), 0, -0.268, 0));
  const coreGeo = merge(coreParts);

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xffe3b5, emissive: 0xffb258, emissiveIntensity: 1.5, roughness: 0.2, metalness: 0.0,
    transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffc77a, emissive: 0xffa144, emissiveIntensity: 3.6, roughness: 0.45, metalness: 0.0,
  });

  const postT = [], bracketT = [], bandT = [], lanterns = [];
  const camPos = VIEWS.overview.pos;
  const dummy = new THREE.Object3D();
  const hookLocal = new THREE.Vector3(0.37, 1.335, 0);

  for (let i = 0; i < list.length; i++) {
    const x = list[i][0], z = list[i][1];
    const gh = groundHeight(x, z);
    const dx = camPos[0] - x, dz = camPos[2] - z;
    const armYaw = Math.atan2(-dz, dx) + rng.range(-0.18, 0.18);   // плечо к зрителю
    const rx = rng.jitter(0.022), rz = rng.jitter(0.028);
    const sy = [1.0, 0.96, 1.05, 0.94, 1.07][i];
    const sx = rng.range(0.95, 1.06);
    const baseY = gh - 0.07;
    const T = { x, y: baseY, z, rx, ry: armYaw, rz, sx, sy, sz: sx, color: '#eae2d2' };
    postT.push(T); bracketT.push(T); bandT.push(T);
    dummy.position.set(x, baseY, z);
    dummy.rotation.set(rx, armYaw, rz);
    dummy.scale.set(sx, sy, sx);
    dummy.updateMatrix();
    const hook = hookLocal.clone().applyMatrix4(dummy.matrix);

    const pivot = new THREE.Group();
    pivot.name = 'lantern-' + i;
    pivot.position.copy(hook);
    pivot.rotation.y = Math.atan2(dx, dz);
    const swing = new THREE.Group();
    pivot.add(swing);
    group.add(pivot);

    const fmesh = addMesh(swing, frameGeo, frameMat, 'lantern-frame', true, true);
    fmesh.castShadow = true;
    const gmesh = addMesh(swing, glassGeo, glassMat, 'lantern-glass', false, false);
    gmesh.renderOrder = 2;
    const cmesh = addMesh(swing, coreGeo, coreMat, 'lantern-core', false, false);
    cmesh.renderOrder = 1;
    const spr = glowSprite(swing, ctx.tex.glow, {
      x: 0, y: -0.31, z: 0, color: 0xffb45c, opacity: 0.58, scale: 1.05,
      blending: THREE.AdditiveBlending, depthTest: true, toneMapped: false, renderOrder: 7, name: 'lantern-halo',
    });
    lanterns.push({ pivot, swing, sprite: spr, phase: i * 1.37 + 0.4 });

    // камешки у основания столбика
    for (let k = 0; k < 3; k++) {
      const a = k * TAU / 3 + rng.range(0, TAU);
      const rr = rng.range(0.08, 0.16);
      stoneT.push({
        x: x + Math.cos(a) * rr, y: gh + 0.025, z: z + Math.sin(a) * rr,
        rx: rng.jitter(0.2), ry: rng.range(0, TAU), rz: rng.jitter(0.2),
        sx: rng.range(0.07, 0.12), sy: rng.range(0.04, 0.065), sz: rng.range(0.06, 0.11),
        color: rng.pick(['#c9c1ad', '#a9a492', '#d6cbb5', '#b3ab98']),
      });
    }
  }

  instanced(group, postGeo, matPost, postT, { name: 'lantern-posts', cast: true, receive: true });
  instanced(group, bracketGeo, matIron, bracketT, { name: 'lantern-brackets', cast: true, receive: true });
  instanced(group, bandGeo, matBand, bandT, { name: 'lantern-bands', cast: false, receive: true });

  return { lanterns, glassMat, coreMat };
}

// --- КАМЕННАЯ ПИРАМИДКА --------------------------------------------------------
const CAIRN = { x: -6.3, z: 0.22 };

function buildCairn(rng, stones) {
  const gh = groundHeight(CAIRN.x, CAIRN.z);
  const layers = [
    [0.25, 0.06, 0.0, 0.0], [0.215, 0.185, 0.035, -0.02], [0.185, 0.3, -0.03, 0.025],
    [0.155, 0.405, 0.02, 0.015], [0.12, 0.49, -0.018, -0.012], [0.085, 0.56, 0.012, 0.01],
  ];
  for (let i = 0; i < layers.length; i++) {
    const [r, dy, ox, oz] = layers[i];
    stones.push({
      x: CAIRN.x + ox, y: gh + dy, z: CAIRN.z + oz,
      rx: rng.jitter(0.1), ry: rng.range(0, TAU), rz: rng.jitter(0.1),
      sx: r * rng.range(0.95, 1.14), sy: r * rng.range(0.58, 0.78), sz: r * rng.range(0.86, 1.04),
      color: ['#d9d1bd', '#bcb4a1', '#cfc4ad', '#b3ad9a', '#ddd3bc', '#c7bca4'][i],
    });
  }
  for (let i = 0; i < 5; i++) {
    const a = rng.range(0, TAU), d = rng.range(0.3, 0.46), r = rng.range(0.04, 0.075);
    stones.push({
      x: CAIRN.x + Math.cos(a) * d, y: gh + r * 0.45, z: CAIRN.z + Math.sin(a) * d,
      rx: rng.jitter(0.3), ry: rng.range(0, TAU), rz: rng.jitter(0.3),
      sx: r, sy: r * 0.7, sz: r * 0.92, color: rng.pick(['#c9c1ad', '#aba593', '#d6cbb5']),
    });
  }
}

// --- СТВОРНЫЕ КОЛЫШКИ С ОХРИСТЫМИ МЕТКАМИ --------------------------------------
const MARKERS = [
  { x: -3.51, z: 3.4, sy: 1.12, ryYaw: 0.78 },
  { x: -7.55, z: 0.31, sy: 0.96, ryYaw: 0.72 },
  { x: -10.75, z: 1.82, sy: 1.02, ryYaw: 0.7 },
];

function buildMarkers(ctx, group, rng, stoneT) {
  const matStake = std({ map: ctx.tex.woodFine, color: 0xc9aa84, roughness: 0.9 });
  const matBlaze = std({ color: 0xdfa94c, roughness: 0.8 });
  const parts = [];
  const pg = new THREE.CylinderGeometry(0.032, 0.048, 0.68, 7, 3, false);
  pg.translate(0, 0.34, 0);
  const pp = pg.attributes.position;
  for (let i = 0; i < pp.count; i++) { const y = pp.getY(i), t = y / 0.68; pp.setX(i, pp.getX(i) + 0.025 * t * t + 0.015 * t); }
  pg.computeVertexNormals();
  uvScale(pg, 1.3, 1.3);
  parts.push(pg);
  parts.push(place(new THREE.ConeGeometry(0.034, 0.085, 7), 0.047, 0.7, 0, 0, 0, -0.32));
  parts.push(limb([0.02, 0.5, 0.0], [0.12, 0.62, 0.012], 0.014, 0.007, 4));
  const stakeGeo = merge(parts);
  // Ромб-метка (повёрнутый квадрат) + светлая точка в центре.
  const blazeParts = [];
  blazeParts.push(place(new THREE.BoxGeometry(0.078, 0.078, 0.014), 0.012, 0.52, 0.047, 0, 0, Math.PI / 4));
  const blazeGeo = merge(blazeParts);
  const dotGeo = place(new THREE.CircleGeometry(0.013, 8), 0.012, 0.52, 0.055);
  const dotGeo2 = dotGeo; // один инстанс-шаблон

  const T = MARKERS.map((m) => ({
    x: m.x, y: groundHeight(m.x, m.z) - 0.05, z: m.z,
    rx: rng.jitter(0.03), ry: m.ryYaw + rng.jitter(0.15), rz: rng.jitter(0.035),
    sx: 1, sy: m.sy, sz: 1, color: '#efe7d6',
  }));
  instanced(group, stakeGeo, matStake, T, { name: 'trail-marker-stakes', cast: true, receive: true });
  instanced(group, blazeGeo, matBlaze, T, { name: 'trail-marker-blazes', cast: false, receive: true });
  instanced(group, dotGeo2, matte(0xf2e3bc, { roughness: 0.85 }), T, { name: 'trail-marker-dots', cast: false, receive: false });
  for (const m of MARKERS) {
    for (let k = 0; k < 2; k++) {
      const a = rng.range(0, TAU), d = rng.range(0.07, 0.14);
      stoneT.push({
        x: m.x + Math.cos(a) * d, y: groundHeight(m.x, m.z) + 0.025, z: m.z + Math.sin(a) * d,
        rx: rng.jitter(0.2), ry: rng.range(0, TAU), rz: rng.jitter(0.2),
        sx: rng.range(0.045, 0.07), sy: rng.range(0.03, 0.045), sz: rng.range(0.04, 0.065),
        color: rng.pick(['#c9c1ad', '#aba593', '#d6cbb5']),
      });
    }
  }
}

// --- СЛЕДЫ ---------------------------------------------------------------------
function samplePath(points) {
  const segs = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push({ a, b, L, s0: total });
    total += L;
  }
  return {
    total,
    at(s) {
      let g = segs[segs.length - 1];
      for (const seg of segs) { if (s <= seg.s0 + seg.L) { g = seg; break; } }
      const t = Math.max(0, Math.min(1, (s - g.s0) / g.L));
      return {
        x: g.a[0] + (g.b[0] - g.a[0]) * t, z: g.a[1] + (g.b[1] - g.a[1]) * t,
        dx: (g.b[0] - g.a[0]) / g.L, dz: (g.b[1] - g.a[1]) / g.L,
      };
    },
  };
}

function buildPrints(group, rng) {
  // Отпечаток подошвы: носок, пятка и поперечные протекторы.
  const parts = [];
  const toe = new THREE.CircleGeometry(1, 11); toe.rotateX(-Math.PI / 2); toe.scale(0.054, 1, 0.118); toe.translate(0, 0, 0.055); parts.push(toe);
  const heel = new THREE.CircleGeometry(1, 9); heel.rotateX(-Math.PI / 2); heel.scale(0.042, 1, 0.056); heel.translate(0, 0.001, -0.1); parts.push(heel);
  for (const zz of [0.115, 0.075, 0.035]) {
    parts.push(place(new THREE.BoxGeometry(0.078, 0.004, 0.016), 0, 0.006, zz));
  }
  parts.push(place(new THREE.BoxGeometry(0.064, 0.004, 0.014), 0, 0.006, -0.095));
  const bootGeo = merge(parts);
  const bootMat = std({ color: 0xffffff, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

  const path = samplePath(PATHS.intoForest);
  const bootT = [];
  for (let k = 0; k < 11; k++) {
    const s0 = 2.3 + k * 0.42;
    for (const side of [-1, 1]) {
      const p = path.at(s0 + (side > 0 ? 0.2 : 0));
      const off = side * 0.108 + rng.jitter(0.012);
      const x = p.x - p.dz * off, z = p.z + p.dx * off;
      bootT.push({
        x, y: groundHeight(x, z) + 0.017, z,
        ry: Math.atan2(p.dx, p.dz) + side * 0.1 + rng.jitter(0.06),
        rx: 0, rz: 0, sx: rng.range(0.86, 0.98), sy: 1, sz: rng.range(0.9, 1.04),
        color: rng.pick(['#66503a', '#584532', '#725c40', '#4f3d2c']),
      });
    }
  }
  instanced(group, bootGeo, bootMat, bootT, { name: 'boot-prints', cast: false, receive: true });

  // Мелкие парные следы косули, уходящие с тропы к пирамидке.
  const dparts = [];
  for (const [sx, rz] of [[-0.021, -0.22], [0.021, 0.22]]) {
    const g = new THREE.CircleGeometry(1, 8); g.rotateX(-Math.PI / 2); g.scale(0.02, 1, 0.046); g.translate(sx, 0, 0.02); g.rotateY(rz); dparts.push(g);
  }
  const deerGeo = merge(dparts);
  const deerT = [];
  for (let k = 0; k < 7; k++) {
    const u = k / 6;
    const cx = -5.05 - 0.92 * u + 0.12 * Math.sin(u * 3.4);
    const cz = 0.02 + 0.6 * u;
    const side = k % 2 ? 1 : -1;
    const tx = -0.92 + 0.4 * Math.cos(u * 3.4), tz = 0.6;
    const L = Math.hypot(tx, tz);
    const x = cx - (tz / L) * 0.06 * side, z = cz + (tx / L) * 0.06 * side;
    deerT.push({
      x, y: groundHeight(x, z) + 0.017, z, ry: Math.atan2(tx / L, tz / L) + rng.jitter(0.12),
      rx: 0, rz: 0, sx: rng.range(0.9, 1.08), sy: 1, sz: rng.range(0.9, 1.08),
      color: rng.pick(['#5a4733', '#66523b', '#4e3d2c']),
    });
  }
  instanced(group, deerGeo, bootMat, deerT, { name: 'deer-prints', cast: false, receive: true });
}

// --- СБОРКА --------------------------------------------------------------------
export function buildTrail(ctx) {
  const group = new THREE.Group();
  group.name = 'trail';
  const rng = makeRng(SEED);
  const stones = [];

  // Камни: пирамидка, основания столбов и указателя — один инстанс.
  buildCairn(rng, stones);
  const signRig = buildSign(ctx, group, rng, stones);
  const lampRig = buildLanterns(ctx, group, rng, stones);
  buildMarkers(ctx, group, rng, stones);
  buildPrints(group, rng);

  const stoneGeo = new THREE.IcosahedronGeometry(1, 1);
  const stoneMat = std({ map: ctx.tex.stone, color: 0xffffff, roughness: 1, flatShading: true });
  instanced(group, stoneGeo, stoneMat, stones, { name: 'trail-stones', cast: true, receive: true });

  // ---- состояние огней ----
  const initial = ctx.state ? ctx.state.trailLights !== false : true;
  let lightsOn = initial;
  let level = initial ? 1 : 0;
  const coreColOn = new THREE.Color(0xffc77a), coreColOff = new THREE.Color(0x3a2a19);
  const glassColOn = new THREE.Color(0xffe3b5), glassColOff = new THREE.Color(0x655b4c);
  const glassMat = lampRig.glassMat, coreMat = lampRig.coreMat;
  const lanterns = lampRig.lanterns;
  const ribbons = signRig.ribbons, bell = signRig.bell;

  function setLights(on) {
    lightsOn = !!on;
  }
  function areLightsOn() {
    return lightsOn;
  }

  function update(t, dt, state) {
    const step = Math.min(dt || 0.016, 0.05);
    level = damp(level, lightsOn ? 1 : 0, 6.5, step);
    const mode = state && state.timeMode ? state.timeMode : 'sunset';
    const modeK = mode === 'night' ? 1.0 : mode === 'day' ? 0.55 : 0.82;
    const glow = level * modeK;
    // Суммарное мерцание стекла и огонька.
    const fl = 0.88 + 0.08 * Math.sin(t * 6.4) + 0.04 * Math.sin(t * 11.3 + 1.1);
    glassMat.emissiveIntensity = 0.04 + 2.06 * glow * fl;
    glassMat.opacity = 0.34 + 0.32 * glow;
    glassMat.color.copy(glassColOff).lerp(glassColOn, glow);
    coreMat.emissiveIntensity = 4.4 * glow * (0.84 + 0.1 * Math.sin(t * 7.7) + 0.06 * Math.sin(t * 13.1 + 0.7));
    coreMat.color.copy(coreColOff).lerp(coreColOn, glow);

    for (let i = 0; i < lanterns.length; i++) {
      const L = lanterns[i];
      const ph = L.phase;
      const lf = 0.86 + 0.09 * Math.sin(t * 7.3 + ph) + 0.05 * Math.sin(t * 12.9 + ph * 2.3);
      const g = glow * lf;
      L.swing.rotation.z = 0.046 * Math.sin(t * 1.22 + ph) + 0.016 * Math.sin(t * 2.4 + ph * 2.1);
      L.swing.rotation.x = 0.03 * Math.sin(t * 0.93 + ph + 1.1);
      L.sprite.material.opacity = 0.62 * g;
      L.sprite.visible = g > 0.012;
      const sc = 0.86 + 0.22 * g + 0.06 * lf;
      L.sprite.scale.set(sc, sc, 1);
    }

    for (let i = 0; i < ribbons.length; i++) {
      const R = ribbons[i];
      R.pivot.rotation.z = R.base + 0.24 * Math.sin(t * 1.35 + R.phase) + 0.07 * Math.sin(t * 3.1 + R.phase * 1.7);
      R.pivot.rotation.x = 0.11 * Math.sin(t * 1.05 + R.phase + 0.6);
    }
    bell.rotation.z = 0.15 * Math.sin(t * 1.8 + 0.5) + 0.045 * Math.sin(t * 3.4 + 0.2);
    bell.rotation.x = 0.085 * Math.sin(t * 1.35 + 1.0);
  }

  let draws = 0, tris = 0, instances = 0;
  group.traverse((o) => {
    if (o.isInstancedMesh || o.isMesh) {
      draws++;
      const g = o.geometry;
      const n = (g.index ? g.index.count : g.attributes.position.count) / 3;
      const c = o.isInstancedMesh ? o.count : 1;
      tris += Math.round(n * c); instances += c;
    } else if (o.isSprite) { draws++; instances++; }
  });
  group.userData = {
    stats: { draws, tris, instances },
    lanterns: lanterns.length, ribbons: ribbons.length, markers: MARKERS.length,
    initialLights: initial,
  };

  return { group, update, api: { setLights, areLightsOn } };
}
