// miniForestCamp · js/props/cat.js
// Ерофей — дикий серый полосатый кот-хозяин заимки. Сидит на войлочной лежанке
// у CAT.home на крыльце, по feed() идёт к жестяной миске у CAT.plate и ест рыбу,
// по pet() жмурится, тянется к руке и поднимает хвост трубой.
// Модель и локальная пластика — cat-rig.js; здесь маршрут, реквизит и события.
import * as THREE from 'three';
import { CAT, CABIN, groundHeight } from '../core/layout.js';
import { clamp, lerp, smoothstep, damp, makeRng, canvasTexture, std, group as makeCatGroup, merge, TAU } from '../core/kit.js';
import { buildCatRig } from './cat-rig.js';

// ---- Точки мира и тайминги сценария ------------------------------------------
const HOME_YAW = 0.76;
const EAT_YAW = 1.50;
const HOME_X = CAT.home.x - Math.sin(HOME_YAW) * 0.10;
const HOME_Z = CAT.home.z - Math.cos(HOME_YAW) * 0.10;
const HOME_Y = CABIN.porchDeckY + 0.040;
const EAT_X = CAT.plate.x - Math.sin(EAT_YAW) * 0.42;
const EAT_Z = CAT.plate.z - Math.cos(EAT_YAW) * 0.42;
const PLATE_Y = groundHeight(CAT.plate.x, CAT.plate.z);
const BED_Y = groundHeight(CAT.bed.x, CAT.bed.z);
const T_RISE = 0.34, T_WALK = 1.00, T_SNIFF = 0.40, T_EAT = 1.86, T_HAPPY = 0.36, T_BACK = 0.96;
const P_WALK = T_RISE;                    // 0.34 — встал, пошёл
const P_SNIFF = P_WALK + T_WALK;          // 1.34 — пришёл, на миске появляется рыба
const P_EAT = P_SNIFF + T_SNIFF;          // 1.74 — начал есть
const P_HAPPY = P_EAT + T_EAT;            // 3.60 — рыба съедена, довольная поза
const P_BACK = P_HAPPY + T_HAPPY;         // 3.96 — потопал домой
const P_END = P_BACK + T_BACK;            // 4.92 — сценарий завершён
const PET_DUR = 2.3;

// ---- Canvas-текстуры ----------------------------------------------------------
function paintFish(g, w, h) {
  const rng = makeRng(9);
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#3c4a39'); gr.addColorStop(0.28, '#6b7a56');
  gr.addColorStop(0.52, '#c8b892'); gr.addColorStop(0.76, '#d9c7a2'); gr.addColorStop(1, '#ece0c3');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(190,110,96,0.55)'; g.fillRect(0, h * 0.46, w, h * 0.15);
  for (let i = 0; i < 170; i++) {
    g.fillStyle = rng.chance(0.5) ? 'rgba(30,36,26,0.5)' : 'rgba(240,230,200,0.32)';
    g.beginPath(); g.arc(rng.range(0, w), rng.range(0, h * 0.62), rng.range(0.7, 2.6), 0, TAU); g.fill();
  }
  // Чешуйки.
  g.strokeStyle = 'rgba(46,54,38,0.22)'; g.lineWidth = 1;
  for (let y = h * 0.3; y < h; y += 6) {
    for (let x = 4; x < w; x += 8) {
      g.beginPath(); g.arc(x + ((y / 6) % 2) * 4, y, 4, 0.2, Math.PI - 0.2); g.stroke();
    }
  }
}
function paintHeart(g, w, h) {
  g.clearRect(0, 0, w, h);
  const cx = w / 2;
  g.save();
  g.shadowColor = 'rgba(255,120,140,0.9)'; g.shadowBlur = 8;
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#ffe0e4'); gr.addColorStop(0.45, '#ff7d93'); gr.addColorStop(1, '#e83d60');
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(cx, h * 0.88);
  g.bezierCurveTo(w * 0.05, h * 0.56, w * 0.10, h * 0.12, cx, h * 0.30);
  g.bezierCurveTo(w * 0.90, h * 0.12, w * 0.95, h * 0.56, cx, h * 0.88);
  g.closePath(); g.fill();
  g.restore();
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.beginPath(); g.ellipse(w * 0.33, h * 0.34, w * 0.07, h * 0.045, -0.5, 0, TAU); g.fill();
}
function paintPlaque(g, w, h) {
  const rng = makeRng(5);
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#7c5a36'); gr.addColorStop(0.5, '#906b42'); gr.addColorStop(1, '#6a4b2c');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    g.strokeStyle = rng.chance(0.5) ? 'rgba(48,32,18,0.25)' : 'rgba(228,200,154,0.18)';
    g.lineWidth = rng.range(0.6, 2);
    const y = rng.range(0, h);
    g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + rng.jitter(4)); g.stroke();
  }
  g.strokeStyle = 'rgba(236,214,170,0.5)'; g.lineWidth = 4; g.strokeRect(7, 7, w - 14, h - 14);
  g.fillStyle = '#f3e4c4'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 46px Georgia, "Times New Roman", serif';
  g.fillText('ЕРОФЕЙ', w / 2, h / 2 + 3);
}

// ---- Мелкие геометрические помощники -----------------------------------------
function S(sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.SphereGeometry(1, 14, 10);
  g.scale(sx, sy, sz);
  if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  g.translate(x, y, z);
  return g;
}
function CN(r, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 7, sz = 1) {
  const g = new THREE.ConeGeometry(r, h, seg);
  if (sz !== 1) g.scale(1, 1, sz);
  if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  g.translate(x, y, z);
  return g;
}
function addMerged(parent, geos, mat, opts = {}) {
  const m = new THREE.Mesh(merge(geos), mat);
  m.name = opts.name || '';
  m.castShadow = opts.cast ?? true; m.receiveShadow = opts.receive ?? true;
  parent.add(m);
  return m;
}
function addMesh(parent, geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.cast ?? true; m.receiveShadow = opts.receive ?? true;
  if (opts.x !== undefined || opts.y !== undefined || opts.z !== undefined) m.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
  if (opts.rx || opts.ry || opts.rz) m.rotation.set(opts.rx || 0, opts.ry || 0, opts.rz || 0);
  parent.add(m);
  return m;
}

export function buildCat(ctx) {
  const root = new THREE.Group(); root.name = 'cat';
  const M = ctx.materials || {};

  // ---- текстуры и материалы --------------------------------------------------
  const fishTex = canvasTexture(128, 64, paintFish, { anisotropy: 2 });
  const heartTex = canvasTexture(64, 64, paintHeart, { clamp: true, anisotropy: 1 });
  const plaqueTex = canvasTexture(256, 96, paintPlaque, { clamp: true, anisotropy: 4 });
  let sparkTex = ctx.tex && ctx.tex.spark;
  if (!sparkTex) {
    sparkTex = canvasTexture(64, 64, (g, w, h) => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,246,210,1)'); gr.addColorStop(0.3, 'rgba(255,200,110,0.7)');
      gr.addColorStop(1, 'rgba(255,160,60,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, { clamp: true });
  }
  const tinMat = std({ color: 0xa8aba4, metalness: 0.72, roughness: 0.42 });
  const ringMat = std({ color: 0x473d32, roughness: 0.96 });
  const enamelMat = std({ color: 0xd8ccb4, roughness: 0.34, metalness: 0.05 }); const finMat = std({ color: 0x59644a, roughness: 0.7 });
  const fishEyeMat = std({ color: 0x14120f, roughness: 0.25 }); const lemonMat = std({ color: 0xe4bf4a, roughness: 0.55 });
  const greenMat = std({ color: 0x5f7a3f, roughness: 0.85 }); const fishMat = std({ map: fishTex, roughness: 0.42, metalness: 0.08 });
  const feltMat = std({ color: 0x8c5a3c, roughness: 1 }); const feltTopMat = std({ color: 0xc4965f, roughness: 1 });
  const trimMat = std({ color: 0xe4d4b2, roughness: 1 }); const weaveMat = std({ map: (ctx.tex && ctx.tex.canvas) || null, color: 0xb88a55, roughness: 1 });
  const cushionMat = std({ color: 0xb9a273, roughness: 1 }); const plaqueWoodMat = std({ color: 0x5a3e25, roughness: 0.9 });
  const plaqueMat = new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.85 });

  // ================= СТАТИКА: лежанка, миска, рыба, табличка ==================
  // Войлочный коврик на крыльце у CAT.home.
  const matG = makeCatGroup('catMat', root);
  matG.position.set(HOME_X, CABIN.porchDeckY, HOME_Z);
  matG.rotation.y = HOME_YAW;
  {
    const g1 = new THREE.CylinderGeometry(0.375, 0.39, 0.026, 26); g1.scale(1, 1, 0.86);
    addMesh(matG, g1, feltMat, { y: 0.013, cast: false });
    const g2 = new THREE.CylinderGeometry(0.335, 0.345, 0.016, 26); g2.scale(1, 1, 0.86);
    addMesh(matG, g2, feltTopMat, { y: 0.032, cast: false });
    const g3 = new THREE.TorusGeometry(0.33, 0.012, 6, 28); g3.rotateX(Math.PI / 2); g3.scale(1, 1, 0.86);
    addMesh(matG, g3, trimMat, { y: 0.039, cast: false });
  }
  // Плетёная лежанка на траве в CAT.bed.
  const bedG = makeCatGroup('catBed', root);
  bedG.position.set(CAT.bed.x, BED_Y, CAT.bed.z);
  bedG.rotation.y = 0.22;
  {
    const rim = new THREE.TorusGeometry(0.255, 0.055, 9, 28); rim.rotateX(Math.PI / 2); rim.scale(1, 1, 0.78);
    addMesh(bedG, rim, weaveMat, { y: 0.085 });
    const base = new THREE.CylinderGeometry(0.25, 0.225, 0.06, 24); base.scale(1, 1, 0.78);
    addMesh(bedG, base, weaveMat, { y: 0.035 });
    addMerged(bedG, [S(0.228, 0.062, 0.168, 0, 0.075, 0)], cushionMat, { name: 'catBedCushion' });
    const blanket = new THREE.BoxGeometry(0.24, 0.022, 0.15);
    addMesh(bedG, blanket, M.plaid || trimMat, { x: 0.03, y: 0.112, z: 0.085, rx: -0.12, ry: 0.2 });
  }
  // Жестяная миска в CAT.plate.
  const plateG = makeCatGroup('catPlate', root);
  plateG.position.set(CAT.plate.x, PLATE_Y, CAT.plate.z);
  plateG.rotation.y = 0.3;
  {
    const dish = new THREE.CylinderGeometry(0.162, 0.115, 0.034, 26); dish.scale(1, 1, 0.9);
    addMesh(plateG, dish, tinMat, { y: 0.02 });
    const rim = new THREE.TorusGeometry(0.16, 0.013, 7, 28); rim.rotateX(Math.PI / 2); rim.scale(1, 1, 0.9);
    addMesh(plateG, rim, tinMat, { y: 0.039 });
    const inner = new THREE.CylinderGeometry(0.132, 0.132, 0.007, 26); inner.scale(1, 1, 0.9);
    addMesh(plateG, inner, enamelMat, { y: 0.039, cast: false });
    const ring = new THREE.TorusGeometry(0.145, 0.004, 5, 28); ring.rotateX(Math.PI / 2); ring.scale(1, 1, 0.9);
    addMesh(plateG, ring, ringMat, { y: 0.049, cast: false });
  }
  // Рыба на миске (появляется в feed()).
  const fishG = makeCatGroup('catFish', plateG);
  fishG.position.set(-0.03, 0.046, 0.0);
  fishG.rotation.y = 0.42;
  fishG.visible = false;
  {
    const body = new THREE.SphereGeometry(1, 18, 12); body.scale(0.105, 0.033, 0.038); body.translate(0.012, 0.032, 0);
    addMesh(fishG, body, fishMat, {});
    addMerged(fishG, [
      CN(0.042, 0.076, -0.108, 0.039, 0, 0, 0, -Math.PI / 2, 3, 0.16),
      CN(0.026, 0.046, 0.0, 0.073, 0, 0, 0, 0.34, 3, 0.16),
    ], finMat, { name: 'catFishFins' });
    addMerged(fishG, [
      S(0.008, 0.008, 0.006, 0.083, 0.044, 0.024),
      S(0.008, 0.008, 0.006, 0.083, 0.044, -0.024),
    ], fishEyeMat, { cast: false });
    const lemon = new THREE.CylinderGeometry(0.027, 0.027, 0.008, 18);
    addMesh(fishG, lemon, lemonMat, { x: 0.076, y: 0.002, z: 0.065, cast: false });
    addMerged(fishG, [
      S(0.030, 0.006, 0.014, -0.030, 0.006, 0.055, 0, 0.4, 0.12),
      S(0.026, 0.006, 0.012, -0.004, 0.005, 0.074, 0, -0.3, -0.09),
    ], greenMat, { cast: false, name: 'catFishGreens' });
  }
  // Деревянная табличка «ЕРОФЕЙ» у лежанки.
  const signG = makeCatGroup('catPlaque', root);
  signG.position.set(0.70, BED_Y, 2.36);
  signG.rotation.y = 0.78;
  {
    addMesh(signG, new THREE.CylinderGeometry(0.014, 0.017, 0.34, 7), plaqueWoodMat, { y: 0.17, z: -0.012 });
    addMesh(signG, new THREE.BoxGeometry(0.255, 0.098, 0.016), plaqueWoodMat, { y: 0.335 });
    addMesh(signG, new THREE.PlaneGeometry(0.243, 0.086), plaqueMat, { y: 0.335, z: 0.0095, cast: false });
  }

  // ================= КОТ: РИГ ==================================================
  const catPivot = makeCatGroup('catPivot', root);
  const animateCat = buildCatRig(catPivot);

  // ================= ЧАСТИЦЫ: сердечки и искры ================================
  const hearts = [];
  for (let i = 0; i < 10; i++) {
    const m = new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false, toneMapped: false });
    const sp = new THREE.Sprite(m);
    sp.visible = false; sp.renderOrder = 20; sp.name = 'catHeart';
    root.add(sp);
    hearts.push({ sp, m, on: false, t: 0, dur: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, sz: 0.09, ph: 0, sw: 0.03 });
  }
  const sparks = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.SpriteMaterial({ map: sparkTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd58a, toneMapped: false });
    const sp = new THREE.Sprite(m);
    sp.visible = false; sp.renderOrder = 19; sp.name = 'catSpark';
    root.add(sp);
    sparks.push({ sp, m, on: false, t: 0, dur: 0.6, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, sz: 0.07 });
  }
  let heartCur = 0, sparkCur = 0, rndState = { s: 0x9e3779b9 };
  function rnd() {
    rndState.s = (Math.imul(rndState.s, 1664525) + 1013904223) >>> 0;
    return rndState.s / 4294967296;
  }
  function emitHeart(x, y, z, big) {
    const h = hearts[heartCur]; heartCur = (heartCur + 1) % hearts.length;
    h.on = true; h.t = 0; h.dur = 1.0 + rnd() * 0.5;
    h.x = x + (rnd() - 0.5) * 0.18; h.y = y + (rnd() - 0.5) * 0.06; h.z = z + (rnd() - 0.5) * 0.18;
    h.vx = (rnd() - 0.5) * 0.14; h.vy = 0.26 + rnd() * 0.16; h.vz = (rnd() - 0.5) * 0.14;
    h.sz = (big ? 0.115 : 0.075) + rnd() * 0.035; h.ph = rnd() * TAU; h.sw = 0.025 + rnd() * 0.03;
    h.m.opacity = 0; h.sp.visible = true;
  }
  function emitSpark(x, y, z, big) {
    const s = sparks[sparkCur]; sparkCur = (sparkCur + 1) % sparks.length;
    s.on = true; s.t = 0; s.dur = 0.45 + rnd() * 0.35;
    s.x = x + (rnd() - 0.5) * 0.1; s.y = y; s.z = z + (rnd() - 0.5) * 0.1;
    const a = rnd() * TAU, sp = 0.12 + rnd() * 0.2;
    s.vx = Math.cos(a) * sp; s.vz = Math.sin(a) * sp; s.vy = 0.25 + rnd() * 0.3;
    s.sz = (big ? 0.09 : 0.05) + rnd() * 0.035;
    s.m.opacity = 0; s.sp.visible = true;
  }
  // ---- состояние анимации ----------------------------------------------------
  let mode = 'idle', feedT = 0, petT = -1;
  let yaw = HOME_YAW, px = HOME_X, py = HOME_Y, pz = HOME_Z;
  let prevFishOn = false, prevHappy = false, prevBack = false;
  let heartAcc = 0, sparkAcc = 0, petHeartAcc = 0, fishPop = 0;
  const pose = {
    sit: 1, walk: 0, phase: 0, hop: 0, dive: 0, sniff: 0, eat: 0, bite: 0, fish: 0, happy: 0,
    pet: 0, react: 0, idle: 1,
  };

  // К миске идём по пологой дуге. Высота отделена от пути по земле, поэтому
  // прыжок не заставляет кота тормозить у края настила или разворачиваться в воздухе.
  function followPath(u, returning) {
    const lift = smoothstep(0.20, 0.39, u) * (1 - smoothstep(0.39, 0.63, u));
    const drop = smoothstep(0.34, 0.63, u);
    const deck = lerp(HOME_Y, CABIN.porchDeckY, smoothstep(0.10, 0.23, u));
    px = lerp(HOME_X, EAT_X, u);
    pz = lerp(HOME_Z, EAT_Z, u) + 0.125 * Math.sin(Math.PI * u);
    py = lerp(deck, PLATE_Y, drop) + lift * 0.105;
    pose.hop = lift;
    pose.dive = lift * (returning ? -0.32 : 0.30);
    const heading = Math.atan2(EAT_X - HOME_X, EAT_Z - HOME_Z + 0.125 * Math.PI * Math.cos(Math.PI * u));
    if (returning) {
      // Два поворота на месте, а не движение задом в конце маршрута.
      const back = (feedT - P_BACK) / T_BACK;
      yaw = lerp(EAT_YAW, heading + Math.PI, smoothstep(-0.15, 0.10, back));
      yaw = lerp(yaw, HOME_YAW, smoothstep(0.77, 1, back));
      pose.phase = back * TAU * 3.5;
      pose.walk = smoothstep(-0.12, 0.10, back) * (1 - smoothstep(0.91, 1, back));
    } else {
      yaw = lerp(HOME_YAW, heading, smoothstep(0, 0.19, u));
      yaw = lerp(yaw, EAT_YAW, smoothstep(0.75, 1, u));
      pose.phase = u * TAU * 3;
      pose.walk = smoothstep(0, 0.09, u) * (1 - smoothstep(0.89, 1, u));
    }
  }

  const api = {
    feed() {
      if (mode !== 'idle') return false;
      mode = 'feed'; feedT = 0; petT = -1; pose.react = 0;
      heartAcc = 0; sparkAcc = 0; prevFishOn = false; prevHappy = false; prevBack = false;
      return true;
    },
    pet() {
      if (mode === 'feed') {
        pose.react = 1;
        emitHeart(px + Math.sin(yaw) * 0.30, py + 0.55, pz + Math.cos(yaw) * 0.30, false);
        emitHeart(px + Math.sin(yaw) * 0.16, py + 0.64, pz + Math.cos(yaw) * 0.16, true);
        emitSpark(px + Math.sin(yaw) * 0.34, py + 0.42, pz + Math.cos(yaw) * 0.34, false);
        return true;
      }
      petT = 0; petHeartAcc = 0;
      emitHeart(px + Math.sin(yaw) * 0.20, py + 0.64, pz + Math.cos(yaw) * 0.20, true);
      emitHeart(px + Math.sin(yaw) * 0.08, py + 0.72, pz + Math.cos(yaw) * 0.08, false);
      return true;
    },
  };

  // ---- главный тик -------------------------------------------------------------
  function update(t, dt, state) {
    dt = Math.min(Math.max(dt || 0, 0), 0.05);
    if (mode === 'feed') {
      feedT += dt;
      if (feedT >= P_END) { mode = 'idle'; feedT = 0; }
    }
    const idle = mode === 'idle';
    const fishOn = feedT >= P_SNIFF && feedT < P_HAPPY;
    const e = clamp((feedT - P_EAT) / T_EAT);
    const fishS = 1 - 0.93 * smoothstep(0.02, 0.96, e);
    if (petT >= 0) { petT += dt; if (petT > PET_DUR) petT = -1; }
    pose.pet = damp(pose.pet, petT >= 0 ? 1 : 0, 8, dt);
    pose.react = Math.max(0, pose.react - dt / 1.2);
    pose.idle = damp(pose.idle, idle ? 1 - pose.pet : 0, 12, dt);
    pose.sit = 1 - smoothstep(0, T_RISE, feedT) + smoothstep(P_BACK + T_BACK * 0.82, P_END, feedT);
    pose.sniff = smoothstep(P_SNIFF, P_SNIFF + 0.28, feedT) * (1 - smoothstep(P_HAPPY, P_HAPPY + 0.23, feedT));
    pose.eat = smoothstep(P_EAT - 0.12, P_EAT, feedT) * (1 - smoothstep(P_HAPPY, P_HAPPY + 0.14, feedT));
    pose.bite = Math.sin(e * TAU * 4);
    pose.fish = fishS;
    pose.happy = smoothstep(P_HAPPY, P_HAPPY + 0.18, feedT) * (1 - smoothstep(P_BACK, P_BACK + 0.14, feedT));
    pose.walk = pose.phase = pose.hop = pose.dive = 0;
    if (feedT < P_WALK) {
      px = HOME_X; py = HOME_Y; pz = HOME_Z; yaw = HOME_YAW;
    } else if (feedT < P_SNIFF) {
      followPath((feedT - P_WALK) / T_WALK, false);
    } else if (feedT < P_BACK - 0.15 * T_BACK) {
      px = EAT_X; py = PLATE_Y; pz = EAT_Z; yaw = EAT_YAW;
    } else {
      const back = (feedT - P_BACK) / T_BACK;
      followPath(1 - clamp((back - 0.08) / 0.78), true);
    }
    catPivot.position.set(px, py, pz);
    catPivot.rotation.y = yaw;
    animateCat(t, pose, state?.timeMode);

    // рыба на миске: всплывает, уменьшается по мере поедания
    if (fishOn) {
      if (!fishG.visible) { fishG.visible = true; fishPop = 0; }
      fishPop = Math.min(1, fishPop + dt * 6);
      const fs = (0.001 + fishS) * (0.6 + 0.4 * fishPop) * (1 + 0.22 * Math.sin(fishPop * Math.PI));
      fishG.scale.set(fs, fs * (0.85 + 0.15 * fishPop), fs);
      fishG.rotation.z = 0.06 * Math.sin(t * 21) * (1 - fishS);
    } else if (fishG.visible) {
      fishG.visible = false; fishPop = 0;
    }
    // события: сердечки и искры
    const fwdX = Math.sin(yaw), fwdZ = Math.cos(yaw);
    const hx = px + fwdX * 0.22, hy = py + 0.64, hz = pz + fwdZ * 0.22;
    if (pose.pet > 0.2) {
      petHeartAcc += dt;
      if (petHeartAcc > 0.34) {
        petHeartAcc = 0;
        emitHeart(hx, hy + 0.08, hz, rnd() > 0.5);
        if (rnd() > 0.45) emitSpark(px + fwdX * 0.3 + (rnd() - 0.5) * 0.25, py + 0.44, pz + fwdZ * 0.3, false);
      }
    } else petHeartAcc = 0;
    if (mode === 'feed') {
      if (fishOn && !prevFishOn) {
        for (let i = 0; i < 3; i++) emitSpark(CAT.plate.x + (rnd() - 0.5) * 0.2, PLATE_Y + 0.13 + rnd() * 0.07, CAT.plate.z + (rnd() - 0.5) * 0.2, i === 0);
      }
      if (fishOn && feedT >= P_EAT) {
        heartAcc += dt;
        if (heartAcc > 0.44) { heartAcc = 0; emitHeart(hx + (rnd() - 0.5) * 0.16, hy - 0.12, hz + (rnd() - 0.5) * 0.16, false); }
        sparkAcc += dt;
        if (sparkAcc > 0.3) { sparkAcc = 0; emitSpark(px + fwdX * 0.5 + (rnd() - 0.5) * 0.14, py + 0.16 + rnd() * 0.07, pz + fwdZ * 0.5 + (rnd() - 0.5) * 0.14, false); }
      }
      const happyNow = feedT >= P_HAPPY && feedT < P_BACK;
      if (happyNow && !prevHappy) {
        for (let i = 0; i < 4; i++) emitHeart(hx + (rnd() - 0.5) * 0.28, hy + rnd() * 0.14, hz + (rnd() - 0.5) * 0.28, i < 2);
        for (let i = 0; i < 3; i++) emitSpark(hx + (rnd() - 0.5) * 0.3, hy + 0.04, hz + (rnd() - 0.5) * 0.3, i === 0);
      }
      prevHappy = happyNow;
      const backNow = feedT >= P_BACK;
      if (backNow && !prevBack) emitHeart(hx, hy, hz, true);
      prevBack = backNow;
    } else { prevHappy = false; prevBack = false; }
    prevFishOn = fishOn;
    // пул сердечек
    for (let i = 0; i < hearts.length; i++) {
      const h = hearts[i];
      if (!h.on) continue;
      h.t += dt;
      const k = h.t / h.dur;
      if (k >= 1) { h.on = false; h.sp.visible = false; continue; }
      h.x += h.vx * dt; h.y += h.vy * dt; h.z += h.vz * dt; h.vy -= 0.05 * dt;
      const sc = h.sz * (0.5 + 0.5 * Math.min(1, k / 0.16)) * (1 + 0.07 * Math.sin(h.t * 8 + h.ph));
      h.sp.position.set(h.x + Math.sin(h.t * 5 + h.ph) * h.sw, h.y, h.z);
      h.sp.scale.set(sc, sc, 1);
      h.m.opacity = Math.min(1, k * 7) * (1 - smoothstep(0.62, 1, k));
      h.m.rotation = Math.sin(h.t * 2.2 + h.ph) * 0.18;
    }
    // пул искр
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      if (!s.on) continue;
      s.t += dt;
      const k = s.t / s.dur;
      if (k >= 1) { s.on = false; s.sp.visible = false; continue; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.vy -= 0.35 * dt;
      const sc = s.sz * (1 - 0.4 * k) * (1 + 0.3 * Math.sin(s.t * 22));
      s.sp.position.set(s.x, s.y, s.z);
      s.sp.scale.set(sc, sc, 1);
      s.m.opacity = (1 - k) * (1 - k);
    }
  }
  update(0, 0, null);
  return { group: root, update, api };
}