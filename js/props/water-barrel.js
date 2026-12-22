// miniForestCamp · js/props/water-barrel.js
// Дождевая бочка, водосток с правого карниза, кран, ковш на верёвке, ведро,
// рукомойник на стойке с тазом, кувшином, мылом и полотенцем. Зона BARREL.
import * as THREE from 'three';
import {
  mesh, tube, canvasTexture, std, matte, makeRng, clamp, lerp, easeOutCubic, easeInOutCubic,
  TAU, instanced, merge, transformed, glowSprite,
} from '../core/kit.js';
import { repeatTexture } from '../core/textures.js';
import { BARREL } from '../core/layout.js';

// ---------------------------------------------------------------------------
// Локальные canvas-текстуры
// ---------------------------------------------------------------------------
function paintStaves(g, w, h) {
  const rng = makeRng(611);
  const cols = 16, cw = w / cols;
  g.fillStyle = '#6d4c2d'; g.fillRect(0, 0, w, h);
  for (let c = 0; c < cols; c++) {
    const x0 = c * cw;
    const tone = rng.pick(['#9a7247', '#8c6540', '#a67c4f', '#83603c', '#94704a', '#7c5a37', '#a07848']);
    g.fillStyle = tone; g.fillRect(x0 + 1.5, 0, cw - 3, h);
    const sh = g.createLinearGradient(x0, 0, x0 + cw, 0);
    sh.addColorStop(0, 'rgba(28,17,8,.45)'); sh.addColorStop(0.18, 'rgba(255,225,180,.10)');
    sh.addColorStop(0.5, 'rgba(255,230,190,.04)'); sh.addColorStop(0.85, 'rgba(255,225,180,.08)');
    sh.addColorStop(1, 'rgba(20,12,6,.5)');
    g.fillStyle = sh; g.fillRect(x0, 0, cw, h);
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = rng.chance(0.55) ? 'rgba(56,34,16,.30)' : 'rgba(236,200,146,.18)';
      g.lineWidth = rng.range(0.6, 2.2);
      const gx = x0 + rng.range(5, cw - 5);
      g.beginPath(); g.moveTo(gx, -4);
      for (let y = 0; y <= h; y += 40) g.lineTo(gx + Math.sin(y * 0.02 + c + i) * 3 + rng.jitter(1.5), y);
      g.stroke();
    }
    if (rng.chance(0.55)) {
      const kx = x0 + cw * 0.5 + rng.jitter(cw * 0.15), ky = rng.range(60, h - 60);
      for (let rr = 3; rr >= 1; rr--) {
        g.strokeStyle = rr === 1 ? 'rgba(45,26,12,.65)' : 'rgba(90,58,30,.4)';
        g.lineWidth = 1.2; g.beginPath(); g.ellipse(kx, ky, rr * 4.5, rr * 8, 0.1, 0, TAU); g.stroke();
      }
      g.fillStyle = 'rgba(42,24,11,.7)'; g.beginPath(); g.ellipse(kx, ky, 3.4, 6, 0.1, 0, TAU); g.fill();
    }
    g.fillStyle = 'rgba(22,13,6,.72)'; g.fillRect(x0 - 1, 0, 2.5, h);
    g.fillStyle = 'rgba(255,230,190,.14)'; g.fillRect(x0 + 2, 0, 1.5, h);
  }
  for (const fy of [0.1, 0.27, 0.51, 0.75, 0.95]) {
    const yy = h * fy;
    const gr = g.createLinearGradient(0, yy - 22, 0, yy + 22);
    gr.addColorStop(0, 'rgba(24,16,10,0)'); gr.addColorStop(0.5, 'rgba(24,16,10,.45)'); gr.addColorStop(1, 'rgba(24,16,10,0)');
    g.fillStyle = gr; g.fillRect(0, yy - 22, w, 44);
  }
  for (let i = 0; i < 30; i++) {
    const x = rng.range(0, w), y = rng.range(0, h * 0.7), len = rng.range(20, 110);
    const gr = g.createLinearGradient(x, y, x + rng.jitter(6), y + len);
    gr.addColorStop(0, rng.chance(0.5) ? 'rgba(30,22,14,.35)' : 'rgba(96,104,64,.22)'); gr.addColorStop(1, 'rgba(30,22,14,0)');
    g.strokeStyle = gr; g.lineWidth = rng.range(2, 6); g.beginPath(); g.moveTo(x, y); g.lineTo(x + rng.jitter(8), y + len); g.stroke();
  }
}

function paintWater(g, w, h) {
  const rng = makeRng(202);
  const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
  gr.addColorStop(0, '#1f3c3e'); gr.addColorStop(0.5, '#274b4c'); gr.addColorStop(0.86, '#3a6362'); gr.addColorStop(1, '#17302f');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    const x = rng.range(0, w), y = rng.range(0, h), r = rng.range(8, 46);
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, rng.chance(0.6) ? 'rgba(255,214,150,.20)' : 'rgba(170,215,205,.14)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 12; i++) {
    g.strokeStyle = 'rgba(200,230,220,.10)'; g.lineWidth = rng.range(1, 2.5);
    g.beginPath(); g.ellipse(rng.range(0, w), rng.range(0, h), rng.range(12, 60), rng.range(4, 20), rng.range(0, 3), 0, TAU); g.stroke();
  }
}

function paintMirror(g, w, h) {
  const rng = makeRng(303);
  const gr = g.createLinearGradient(0, 0, w * 0.4, h);
  gr.addColorStop(0, '#d7e1da'); gr.addColorStop(0.42, '#a9bfba'); gr.addColorStop(0.68, '#66807a'); gr.addColorStop(1, '#2f433d');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  // дальние деревья
  for (let i = 0; i < 9; i++) {
    const x = rng.range(-10, w + 10), hh = rng.range(h * 0.18, h * 0.42);
    g.fillStyle = 'rgba(34,52,42,.72)';
    g.beginPath(); g.moveTo(x, h); g.lineTo(x - hh * 0.22, h - hh * 0.5); g.lineTo(x - hh * 0.1, h - hh * 0.55);
    g.lineTo(x, h - hh); g.lineTo(x + hh * 0.12, h - hh * 0.55); g.lineTo(x + hh * 0.24, h - hh * 0.5); g.lineTo(x + hh * 0.3, h); g.closePath(); g.fill();
  }
  g.fillStyle = 'rgba(30,44,36,.9)'; g.fillRect(0, h * 0.82, w, h * 0.18);
  const hl = g.createLinearGradient(0, 0, w, h * 0.7);
  hl.addColorStop(0, 'rgba(255,250,235,.45)'); hl.addColorStop(0.35, 'rgba(255,250,235,0)');
  g.fillStyle = hl; g.beginPath(); g.moveTo(0, 0); g.lineTo(w * 0.62, 0); g.lineTo(w * 0.2, h * 0.75); g.lineTo(0, h * 0.75); g.closePath(); g.fill();
  for (let i = 0; i < 7; i++) {
    g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(rng.range(0, w), rng.range(0, h * 0.6)); g.lineTo(rng.range(0, w), rng.range(h * 0.5, h)); g.stroke();
  }
}

function paintPlaque(g, w, h) {
  const rng = makeRng(404);
  g.fillStyle = '#3a291a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 45; i++) {
    g.strokeStyle = rng.chance(0.5) ? 'rgba(18,11,6,.4)' : 'rgba(206,168,112,.15)';
    g.lineWidth = rng.range(0.7, 2.2);
    const y = rng.range(3, h - 3);
    g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + rng.jitter(3)); g.stroke();
  }
  g.strokeStyle = '#c6a066'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
  g.strokeStyle = 'rgba(20,12,6,.8)'; g.lineWidth = 1.5; g.strokeRect(11, 11, w - 22, h - 22);
  // капля
  g.fillStyle = '#9dc3c8';
  g.beginPath();
  g.moveTo(44, 28);
  g.bezierCurveTo(58, 48, 66, 58, 66, 68);
  g.bezierCurveTo(66, 82, 56, 90, 44, 90);
  g.bezierCurveTo(32, 90, 22, 82, 22, 68);
  g.bezierCurveTo(22, 58, 30, 48, 44, 28);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(37, 67, 5, 8, -0.5, 0, TAU); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 52px Georgia, "Times New Roman", serif';
  g.fillStyle = 'rgba(12,7,3,.65)'; g.fillText('ВОДА', 152 + 2, 50 + 2);
  g.fillStyle = '#f3e5c7'; g.fillText('ВОДА', 152, 50);
  g.font = 'italic 600 19px Georgia, "Times New Roman", serif';
  g.fillStyle = '#d5b27a'; g.fillText('дождевая', 152, 87);
}

function paintTowel(g, w, h) {
  const rng = makeRng(505);
  g.fillStyle = '#e9e0cb'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 4) { g.fillStyle = 'rgba(255,250,236,.25)'; g.fillRect(x, 0, 1, h); }
  for (let y = 0; y < h; y += 4) { g.fillStyle = 'rgba(96,84,64,.12)'; g.fillRect(0, y, w, 1); }
  for (let i = 0; i < 16; i++) {
    const x = rng.range(0, w), y = rng.range(0, h), r = rng.range(14, 60);
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, 'rgba(130,114,86,.13)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (const yy of [h * 0.76, h * 0.80, h * 0.88]) {
    g.fillStyle = yy === h * 0.88 ? 'rgba(154,62,48,.78)' : 'rgba(154,62,48,.6)';
    g.fillRect(0, yy, w, yy === h * 0.88 ? 7 : 12);
  }
  g.fillStyle = 'rgba(154,62,48,.6)';
  for (let i = 0; i < 16; i++) g.fillRect(i * 16 + 4, h * 0.84, 6, 8);
  for (let x = 0; x < w; x += 6) {
    g.strokeStyle = 'rgba(232,222,200,.9)'; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(x, h - 1); g.lineTo(x + rng.jitter(1.5), h - 1 - rng.range(8, 18)); g.stroke();
  }
  g.strokeStyle = 'rgba(86,72,52,.35)'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6);
}

// Брус между двумя точками — для слияния в общий BufferGeometry.
function beamGeo(a, b, r, seg) {
  const va = new THREE.Vector3(a[0], a[1], a[2]);
  const vb = new THREE.Vector3(b[0], b[1], b[2]);
  const d = vb.clone().sub(va);
  const len = d.length();
  const geo = new THREE.CylinderGeometry(r, r, len, seg || 6, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  geo.applyMatrix4(new THREE.Matrix4().compose(va.add(vb).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  return geo;
}

// ---------------------------------------------------------------------------
// buildWaterBarrel
// ---------------------------------------------------------------------------
export function buildWaterBarrel(ctx) {
  const M = ctx.materials, T = ctx.tex;
  const root = new THREE.Group();
  root.name = 'waterBarrel';
  const add = (o) => { root.add(o); return o; };
  const rng = makeRng(823);
  const pick = (arr) => arr[Math.floor(rng.next() * arr.length)];

  const BX = BARREL.x, BZ = BARREL.z;
  const BKX = BARREL.bucket.x, BKZ = BARREL.bucket.z;
  const WR = 0.305;

  // ---- материалы -------------------------------------------------------------
  const staveMat = std({ map: canvasTexture(1024, 512, paintStaves), roughness: 0.82 });
  const rimMat = std({ map: repeatTexture(T.woodFine, 2, 1), color: 0x9a7a56, roughness: 0.85 });
  const innerMat = std({ color: 0x3a2a1c, roughness: 0.95, side: THREE.BackSide });
  const hoopMat = std({ color: 0x4c4c46, metalness: 0.62, roughness: 0.6, side: THREE.DoubleSide });
  const rivetMat = std({ color: 0x8f938d, metalness: 0.72, roughness: 0.45 });
  const zincMat = std({ color: 0x6e7876, metalness: 0.58, roughness: 0.52, side: THREE.DoubleSide });
  const bucketMat = std({ color: 0x9aa5a2, metalness: 0.62, roughness: 0.44, side: THREE.DoubleSide });
  const brassMat = M.brass;
  const enamelMat = std({ color: 0xf1ecdf, roughness: 0.22, metalness: 0.05, side: THREE.DoubleSide });
  const blueMat = std({ color: 0x2f5266, roughness: 0.3, metalness: 0.1 });
  const ceramicMat = std({ color: 0xd8cdb4, roughness: 0.38 });
  const soapMat = matte(0xe6dcc2, { roughness: 0.55 });
  const loofahMat = matte(0xbfa074, { roughness: 1 });
  const linenMat = std({ map: repeatTexture(T.linen, 1, 1.5), color: 0xfff8ea, roughness: 0.96, side: THREE.DoubleSide });
  const towelMat = std({ map: canvasTexture(256, 512, paintTowel, { clamp: true }), roughness: 0.96, side: THREE.DoubleSide });
  const mirrorMat = std({ map: canvasTexture(160, 224, paintMirror, { clamp: true }), roughness: 0.16, metalness: 0.5 });
  const standWoodMat = std({ map: repeatTexture(T.woodFine, 1, 1.6), color: 0x8d6f52, roughness: 0.9 });
  const waterMat = std({ map: canvasTexture(256, 256, paintWater, { clamp: true }), roughness: 0.07, metalness: 0.22, transparent: true, opacity: 0.94 });
  const basinWaterMat = std({ color: 0x5c8785, roughness: 0.07, metalness: 0.25, transparent: true, opacity: 0.86 });
  const bucketWaterMat = std({ color: 0x476d6b, roughness: 0.08, metalness: 0.22, transparent: true, opacity: 0.9 });
  const streamMat = new THREE.MeshBasicMaterial({ color: 0xcfeae6, transparent: true, opacity: 0.5, depthWrite: false });
  const dropMat = std({ color: 0xd8f0ee, roughness: 0.05, metalness: 0.15, transparent: true, opacity: 0.82 });
  const leafMat = std({ color: 0x8a7a3e, roughness: 0.8, side: THREE.DoubleSide });
  const ironMat = M.iron, ropeMat = M.rope;

  const boxAt = (arr, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => arr.push(transformed(new THREE.BoxGeometry(w, h, d), { x, y, z, rx, ry, rz }));
  const addMerged = (geos, mat, name, parent = root, cast = true) => {
    if (!geos.length) return null;
    const m = mesh(merge(geos), mat, { name, cast, receive: true, parent });
    return m;
  };

  // ---- бочка: поддон, клёпки, обручи, вода ------------------------------------
  const barrel = new THREE.Group();
  barrel.name = 'barrel';
  barrel.position.set(BX, 0, BZ);
  add(barrel);
  const palletGeos = [];
  for (const pz of [-0.28, 0, 0.28]) boxAt(palletGeos, 0.98, 0.055, 0.24, 0, 0.03, pz, 0, rng.jitter(0.02), 0);
  boxAt(palletGeos, 0.1, 0.045, 0.84, -0.33, 0.008, 0);
  boxAt(palletGeos, 0.1, 0.045, 0.84, 0.33, 0.008, 0);
  addMerged(palletGeos, M.woodDark, 'barrelPallet', barrel);

  const profR = [[0.06, 0.355], [0.13, 0.40], [0.24, 0.432], [0.39, 0.452], [0.55, 0.46], [0.72, 0.452], [0.87, 0.432], [0.98, 0.40], [1.10, 0.365]];
  const rAt = (y) => {
    for (let i = 0; i < profR.length - 1; i++) {
      if (y <= profR[i + 1][0]) return profR[i][1] + (profR[i + 1][1] - profR[i][1]) * (y - profR[i][0]) / (profR[i + 1][0] - profR[i][0]);
    }
    return 0.365;
  };
  const body = mesh(new THREE.LatheGeometry(profR.map((p) => new THREE.Vector2(p[1], p[0])), 28), staveMat, { parent: barrel, name: 'barrelBody' });
  body.castShadow = true;
  mesh(new THREE.RingGeometry(0.325, 0.37, 28), rimMat, { y: 1.103, rx: -Math.PI / 2, parent: barrel, name: 'barrelRim' });
  mesh(new THREE.CylinderGeometry(0.322, 0.298, 0.28, 24, 1, true), innerMat, { y: 0.98, parent: barrel, cast: false, name: 'barrelInner' });
  const hoopGeos = [];
  const hoopY = [0.14, 0.31, 0.53, 0.76, 0.96], hoopH = [0.05, 0.06, 0.06, 0.06, 0.05];
  for (let i = 0; i < hoopY.length; i++) {
    const hr = rAt(hoopY[i]) + 0.007;
    hoopGeos.push(transformed(new THREE.CylinderGeometry(hr, hr, hoopH[i], 28, 1, true), { y: hoopY[i] }));
  }
  addMerged(hoopGeos, hoopMat, 'barrelHoops', barrel);
  const rivetGeos = [];
  for (let i = 0; i < hoopY.length; i++) {
    const hr = rAt(hoopY[i]) + 0.011;
    for (const a of [0.42, 0.98, 2.3]) {
      rivetGeos.push(transformed(new THREE.SphereGeometry(1, 6, 4), { x: Math.sin(a) * hr, y: hoopY[i], z: Math.cos(a) * hr, sx: 0.012, sy: 0.012, sz: 0.008, ry: a }));
    }
  }
  addMerged(rivetGeos, rivetMat, 'barrelRivets', barrel, false);

  // вода: сетка-диск с анимированными вершинами
  const W_RINGS = 5, W_SECT = 24;
  const wPos = [0, 0, 0], wUv = [0.5, 0.5], wIdx = [];
  for (let r = 1; r <= W_RINGS; r++) {
    const rr = WR * r / W_RINGS;
    for (let s = 0; s < W_SECT; s++) {
      const a = s / W_SECT * TAU, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      wPos.push(x, 0, z); wUv.push(0.5 + x / (2 * WR), 0.5 + z / (2 * WR));
    }
  }
  for (let s = 0; s < W_SECT; s++) wIdx.push(0, 1 + (s + 1) % W_SECT, 1 + s);
  for (let r = 0; r < W_RINGS - 1; r++) {
    for (let s = 0; s < W_SECT; s++) {
      const a = 1 + r * W_SECT + s, b = 1 + r * W_SECT + (s + 1) % W_SECT;
      wIdx.push(a, b, a + W_SECT, b, b + W_SECT, a + W_SECT);
    }
  }
  const waterGeo = new THREE.BufferGeometry();
  waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
  waterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wUv, 2));
  waterGeo.setIndex(wIdx);
  waterGeo.computeVertexNormals();
  const waterBase = new Float32Array(wPos);
  const waterMesh = mesh(waterGeo, waterMat, { y: 1.028, parent: barrel, name: 'barrelWater', cast: false, receive: false });
  const waterArr = waterGeo.attributes.position.array;

  // круги на воде
  const rings = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.84, 1.0, 30), new THREE.MeshBasicMaterial({
      color: 0xd9eee8, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
    }));
    m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 3; m.scale.set(0.05, 0.05, 1);
    add(m);
    rings.push({ mesh: m, active: false, age: 0, delay: 0, dur: 1, r0: 0.03, r1: 0.25, strength: 0.4, x: 0, z: 0 });
  }
  function triggerRing(x, z, r1, dur, strength, delay = 0) {
    let best = rings[0];
    for (const r of rings) if (!r.active || r.age - r.delay > r.dur * 0.5) { best = r; break; }
    best.active = true; best.age = 0; best.delay = delay; best.dur = dur; best.r0 = 0.025; best.r1 = r1; best.strength = strength; best.x = x; best.z = z;
    best.mesh.visible = false;
  }
  const inflowRing = mesh(new THREE.RingGeometry(0.8, 1.0, 26), new THREE.MeshBasicMaterial({ color: 0xd9eee8, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }), { x: BX - 0.16, y: 1.03, z: BZ + 0.02, rx: -Math.PI / 2, scale: [0.08, 0.08, 1], cast: false, receive: false, name: 'inflowRing' });
  add(inflowRing);

  // плавающие листья
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, -0.045); leafShape.quadraticCurveTo(0.036, 0, 0, 0.045); leafShape.quadraticCurveTo(-0.036, 0, 0, -0.045);
  const leafGeo = new THREE.ShapeGeometry(leafShape);
  const leaves = [];
  for (const [lx, lz, s, ph] of [[0.13, -0.1, 1, 0], [-0.19, 0.13, 0.8, 1.7], [0.02, 0.2, 0.7, 3.1]]) {
    const lm = mesh(leafGeo, leafMat, { x: BX + lx, y: 1.03, z: BZ + lz, cast: false, receive: false, name: 'floatingLeaf' });
    add(lm);
    leaves.push({ mesh: lm, bx: lx, bz: lz, s, ph });
  }

  // ---- кран с капелью ---------------------------------------------------------
  const tapAngle = 1.17;
  const ts = Math.sin(tapAngle), tc = Math.cos(tapAngle);
  const tapBungGeos = [], tapBrassGeos = [];
  tapBungGeos.push(beamGeo([BX + ts * 0.42, 0.42, BZ + tc * 0.42], [BX + ts * 0.50, 0.42, BZ + tc * 0.50], 0.05, 10));
  tapBrassGeos.push(beamGeo([BX + ts * 0.47, 0.42, BZ + tc * 0.47], [BX + ts * 0.56, 0.412, BZ + tc * 0.56], 0.021, 8));
  tapBrassGeos.push(beamGeo([BX + ts * 0.56, 0.412, BZ + tc * 0.56], [BX + ts * 0.565, 0.375, BZ + tc * 0.565], 0.014, 8));
  tapBrassGeos.push(transformed(new THREE.CylinderGeometry(0.011, 0.011, 0.07, 6), { x: BX + ts * 0.52, y: 0.475, z: BZ + tc * 0.52 }));
  boxAt(tapBrassGeos, 0.085, 0.016, 0.022, BX + ts * 0.52, 0.512, BZ + tc * 0.52, 0, -tapAngle, 0.1);
  addMerged(tapBungGeos, M.woodDark, 'tapBung');
  addMerged(tapBrassGeos, brassMat, 'tapBrass');
  const TAPX = BX + ts * 0.565, TAPZ = BZ + tc * 0.565, TAPY = 0.372;

  // ---- ведро ------------------------------------------------------------------
  const bucketG = new THREE.Group();
  bucketG.name = 'bucket';
  bucketG.position.set(BKX, 0, BKZ);
  add(bucketG);
  const bucketBody = mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.30, 18, 1, true), bucketMat, { y: 0.155, parent: bucketG, name: 'bucketBody' });
  bucketBody.castShadow = true;
  mesh(new THREE.CircleGeometry(0.13, 16), bucketMat, { y: 0.008, rx: -Math.PI / 2, parent: bucketG, cast: false });
  const bucketTrim = [];
  bucketTrim.push(transformed(new THREE.TorusGeometry(0.17, 0.011, 6, 22), { y: 0.305, rx: Math.PI / 2 }));
  bucketTrim.push(transformed(new THREE.TorusGeometry(0.158, 0.006, 5, 22), { y: 0.115, rx: Math.PI / 2 }));
  bucketTrim.push(transformed(new THREE.TorusGeometry(0.166, 0.006, 5, 22), { y: 0.235, rx: Math.PI / 2 }));
  mesh(merge(bucketTrim), bucketMat, { parent: bucketG, cast: true, name: 'bucketTrim' });
  const bailPts = [[-0.17, 0.30, 0], [-0.155, 0.40, 0.03], [-0.09, 0.475, 0.06], [0, 0.50, 0.075], [0.09, 0.475, 0.06], [0.155, 0.40, 0.03], [0.17, 0.30, 0]];
  const bail = tube(bucketG, bailPts, 0.0065, M.steel, { segments: 20, radialSegments: 5 });
  bail.castShadow = true;
  mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.1, 8), M.woodWarm, { x: 0, y: 0.5, z: 0.075, rz: Math.PI / 2, parent: bucketG });
  mesh(new THREE.CircleGeometry(0.158, 22), bucketWaterMat, { y: 0.208, rx: -Math.PI / 2, parent: bucketG, cast: false, name: 'bucketWater' });
  const bucketRing = mesh(new THREE.RingGeometry(0.8, 1.0, 20), new THREE.MeshBasicMaterial({ color: 0xd9eee8, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }), { x: TAPX, y: 0.211, z: TAPZ, rx: -Math.PI / 2, scale: [0.03, 0.03, 1], cast: false, receive: false, name: 'bucketRipple' });
  add(bucketRing);

  // ---- водосток: жёлоб по правому карнизу, стояк, деревянный лоток ------------
  const GX = 0.43, GY = 2.655, GZ0 = -4.55, GZ1 = 0.33, GLEN = GZ1 - GZ0, GMID = (GZ0 + GZ1) / 2;
  const zincGeos = [], ironGeos = [];
  boxAt(zincGeos, 0.13, 0.02, GLEN, GX, GY - 0.036, GMID);
  boxAt(zincGeos, 0.018, 0.08, GLEN, GX - 0.065, GY, GMID);
  boxAt(zincGeos, 0.018, 0.08, GLEN, GX + 0.065, GY, GMID);
  boxAt(zincGeos, 0.15, 0.09, 0.02, GX, GY, GZ0 - 0.005);
  for (let i = 0; i < 6; i++) {
    const z = GZ0 + 0.35 + i * 0.86;
    boxAt(ironGeos, 0.22, 0.022, 0.04, GX, GY - 0.062, z);
    boxAt(ironGeos, 0.022, 0.07, 0.04, GX - 0.11, GY - 0.03, z);
  }
  // стояк
  const PX = 0.455, PZ = 0.38;
  zincGeos.push(transformed(new THREE.CylinderGeometry(0.048, 0.048, 1.2, 12, 1), { x: PX, y: 2.02, z: PZ }));
  zincGeos.push(beamGeo([GX, GY - 0.02, GZ1 - 0.03], [PX, 2.6, PZ], 0.052, 10));
  zincGeos.push(transformed(new THREE.TorusGeometry(0.052, 0.009, 6, 14), { x: PX, y: 2.42, z: PZ, rx: Math.PI / 2 }));
  zincGeos.push(transformed(new THREE.TorusGeometry(0.052, 0.009, 6, 14), { x: PX, y: 1.74, z: PZ, rx: Math.PI / 2 }));
  zincGeos.push(beamGeo([PX, 1.44, PZ], [0.53, 1.365, PZ], 0.048, 10));
  addMerged(zincGeos, zincMat, 'gutterZinc');
  addMerged(ironGeos, ironMat, 'gutterBrackets');
  // вода в жёлобе
  const gutterWater = mesh(new THREE.BoxGeometry(0.09, 0.012, GLEN - 0.2), new THREE.MeshBasicMaterial({ color: 0x86b1ac, transparent: true, opacity: 0.62, depthWrite: false }), { x: GX, y: GY - 0.023, z: GMID, cast: false, receive: false, name: 'gutterWater' });
  add(gutterWater);
  for (const [lz, lx, ls] of [[-2.6, 0.01, 1], [-0.7, -0.015, 0.8], [-3.7, 0.02, 0.9]]) {
    const lm = mesh(leafGeo, leafMat, { x: GX + lx, y: GY - 0.013, z: lz, rx: -Math.PI / 2, rz: 0.8, cast: false, receive: false });
    lm.scale.setScalar(ls);
    add(lm);
  }
  // деревянный лоток к бочке
  const troughG = new THREE.Group();
  troughG.name = 'woodTrough';
  troughG.position.set(0.69, 1.29, 0.38);
  troughG.rotation.z = Math.atan2(-0.185, 0.4);
  add(troughG);
  const troughGeos = [];
  boxAt(troughGeos, 0.46, 0.024, 0.19, 0, 0, 0);
  boxAt(troughGeos, 0.46, 0.09, 0.022, 0, 0.05, 0.095);
  boxAt(troughGeos, 0.46, 0.09, 0.022, 0, 0.05, -0.095);
  boxAt(troughGeos, 0.022, 0.11, 0.2, -0.23, 0.05, 0);
  addMerged(troughGeos, M.woodWarm, 'troughWood', troughG);
  const troughStraps = [];
  for (const sx of [-0.16, 0.16]) boxAt(troughStraps, 0.03, 0.1, 0.22, sx, 0.03, 0);
  addMerged(troughStraps, ironMat, 'troughStraps', troughG, false);
  const troughWater = mesh(new THREE.BoxGeometry(0.4, 0.012, 0.115), new THREE.MeshBasicMaterial({ color: 0x8fbab5, transparent: true, opacity: 0.66, depthWrite: false }), { x: 0.01, y: 0.03, parent: troughG, cast: false, receive: false, name: 'troughWater' });
  // струйка из лотка в бочку
  const STX = 0.905, STZ = 0.39;
  const streamGeo = new THREE.CylinderGeometry(0.007, 0.011, 1, 6, 1);
  streamGeo.translate(0, 0.5, 0);
  const stream = mesh(streamGeo, streamMat, { x: STX, y: 1.028, z: STZ, scale: [1, 0.157, 1], name: 'troughStream', cast: false, receive: false });
  add(stream);

  // ---- рукомойник на стойке ----------------------------------------------------
  const standG = new THREE.Group();
  standG.name = 'washstand';
  standG.position.set(2.38, 0, 0.30);
  standG.rotation.y = 0.32;
  add(standG);
  const frameGeos = [];
  for (const sx of [-0.43, 0.43]) {
    boxAt(frameGeos, 0.065, 1.74, 0.065, sx, 0.87, 0);
    boxAt(frameGeos, 0.09, 0.05, 0.09, sx, 1.745, 0);
  }
  boxAt(frameGeos, 0.96, 0.06, 0.075, 0, 1.72, 0);
  boxAt(frameGeos, 0.86, 0.04, 0.05, 0, 0.27, 0);
  boxAt(frameGeos, 0.86, 0.045, 0.05, 0, 1.06, 0);
  boxAt(frameGeos, 0.86, 0.035, 0.36, 0, 0.955, 0.04);
  boxAt(frameGeos, 0.86, 0.03, 0.02, 0, 0.982, 0.225);
  boxAt(frameGeos, 0.82, 0.03, 0.3, 0, 0.44, 0.02);
  boxAt(frameGeos, 0.62, 0.64, 0.022, 0, 1.34, -0.125);
  frameGeos.push(beamGeo([-0.42, 0.80, -0.01], [-0.42, 0.935, 0.19], 0.018, 5));
  frameGeos.push(beamGeo([0.42, 0.80, -0.01], [0.42, 0.935, 0.19], 0.018, 5));
  frameGeos.push(beamGeo([-0.42, 0.36, -0.01], [-0.42, 0.43, 0.15], 0.016, 5));
  frameGeos.push(beamGeo([0.42, 0.36, -0.01], [0.42, 0.43, 0.15], 0.016, 5));
  const TBY = 1.56, TBZ = 0.205;
  frameGeos.push(beamGeo([-0.44, TBY, 0.02], [-0.44, TBY, TBZ], 0.014, 5));
  frameGeos.push(beamGeo([0.44, TBY, 0.02], [0.44, TBY, TBZ], 0.014, 5));
  frameGeos.push(beamGeo([-0.47, TBY, TBZ], [0.47, TBY, TBZ], 0.014, 6));
  // рамка зеркала
  const MX = -0.25, MY = 1.37, MZ = -0.1;
  boxAt(frameGeos, 0.25, 0.03, 0.04, MX, MY + 0.16, MZ);
  boxAt(frameGeos, 0.25, 0.03, 0.04, MX, MY - 0.16, MZ);
  boxAt(frameGeos, 0.03, 0.35, 0.04, MX - 0.11, MY, MZ);
  boxAt(frameGeos, 0.03, 0.35, 0.04, MX + 0.11, MY, MZ);
  addMerged(frameGeos, standWoodMat, 'washstandFrame', standG);
  const mirror = mesh(new THREE.PlaneGeometry(0.2, 0.29), mirrorMat, { x: MX, y: MY, z: MZ + 0.012, parent: standG, cast: false, name: 'mirror' });
  // крючок для полотенца
  const standIron = [];
  boxAt(standIron, 0.04, 0.03, 0.14, 0, 1.5, -0.06);
  addMerged(standIron, ironMat, 'tankBracket', standG, false);

  // таз
  const basinG = new THREE.Group();
  basinG.position.set(-0.02, 0.9725, 0.09);
  standG.add(basinG);
  const basinProf = [[0.055, 0.004], [0.16, 0.004], [0.205, 0.03], [0.235, 0.075], [0.25, 0.10]];
  mesh(new THREE.LatheGeometry(basinProf.map((p) => new THREE.Vector2(p[0], p[1])), 24), enamelMat, { parent: basinG, name: 'basin' });
  mesh(new THREE.CircleGeometry(0.16, 18), enamelMat, { y: 0.006, rx: -Math.PI / 2, parent: basinG, cast: false });
  mesh(new THREE.TorusGeometry(0.25, 0.009, 6, 26), blueMat, { y: 0.101, rx: Math.PI / 2, parent: basinG, name: 'basinRim' });
  mesh(new THREE.CircleGeometry(0.21, 22), basinWaterMat, { y: 0.047, rx: -Math.PI / 2, parent: basinG, cast: false, name: 'basinWater' });
  const basinRing = mesh(new THREE.RingGeometry(0.8, 1.0, 18), new THREE.MeshBasicMaterial({ color: 0xd9eee8, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }), { x: 0, y: 0.05, z: 0.02, rx: -Math.PI / 2, scale: [0.02, 0.02, 1], parent: basinG, cast: false, receive: false });
  basinRing.name = 'basinRipple';

  // рукомойник
  mesh(new THREE.CylinderGeometry(0.10, 0.112, 0.2, 16, 1), enamelMat, { y: 1.43, z: 0.01, parent: standG, name: 'washTank' });
  mesh(new THREE.CylinderGeometry(0.045, 0.10, 0.05, 16), enamelMat, { y: 1.555, z: 0.01, parent: standG });
  mesh(new THREE.SphereGeometry(0.022, 10, 8), brassMat, { y: 1.595, z: 0.01, parent: standG });
  mesh(new THREE.TorusGeometry(0.10, 0.006, 5, 22), blueMat, { y: 1.515, z: 0.01, rx: Math.PI / 2, parent: standG });
  mesh(new THREE.TorusGeometry(0.112, 0.006, 5, 22), blueMat, { y: 1.345, z: 0.01, rx: Math.PI / 2, parent: standG });
  const tankBrass = [];
  tankBrass.push(beamGeo([0, 1.335, 0.10], [0, 1.30, 0.17], 0.013, 7));
  tankBrass.push(transformed(new THREE.CylinderGeometry(0.011, 0.011, 0.035, 7), { x: 0, y: 1.29, z: 0.175 }));
  tankBrass.push(beamGeo([0, 1.41, 0.09], [0, 1.41, 0.15], 0.007, 5));
  boxAt(tankBrass, 0.07, 0.014, 0.014, 0, 1.41, 0.155);
  addMerged(tankBrass, brassMat, 'tankBrass', standG);

  // кувшин на нижней полке
  const jugG = new THREE.Group();
  jugG.position.set(-0.29, 0.455, 0.03);
  standG.add(jugG);
  const jugProf = [[0.03, 0], [0.07, 0.008], [0.088, 0.055], [0.086, 0.12], [0.06, 0.185], [0.045, 0.215], [0.052, 0.24]];
  const jug = mesh(new THREE.LatheGeometry(jugProf.map((p) => new THREE.Vector2(p[0], p[1])), 18), ceramicMat, { parent: jugG, name: 'jug' });
  jug.castShadow = true;
  mesh(new THREE.TorusGeometry(0.058, 0.012, 6, 14, Math.PI * 1.1), ceramicMat, { x: 0.058, y: 0.16, rz: -Math.PI * 0.55, parent: jugG, name: 'jugHandle' });
  mesh(new THREE.TorusGeometry(0.087, 0.005, 5, 20), blueMat, { y: 0.06, rx: Math.PI / 2, parent: jugG });
  mesh(new THREE.TorusGeometry(0.05, 0.005, 5, 16), blueMat, { y: 0.222, rx: Math.PI / 2, parent: jugG });

  // мыло, мочалка, кружка
  mesh(new THREE.BoxGeometry(0.13, 0.012, 0.085), blueMat, { x: 0.31, y: 0.977, z: 0.15, parent: standG, name: 'soapDish' });
  mesh(new THREE.BoxGeometry(0.082, 0.024, 0.052), soapMat, { x: 0.31, y: 0.994, z: 0.15, ry: 0.28, parent: standG, name: 'soap' });
  mesh(new THREE.SphereGeometry(1, 10, 8), loofahMat, { x: 0.395, y: 1.22, z: 0.085, sx: 0.05, sy: 0.075, sz: 0.05, parent: standG, name: 'loofah' });
  mesh(new THREE.TorusGeometry(0.042, 0.007, 5, 14), ropeMat, { x: 0.395, y: 1.295, z: 0.085, rx: Math.PI / 2, parent: standG });
  const loofahString = mesh(beamGeo([0.42, 1.34, 0.04], [0.398, 1.30, 0.08], 0.004, 4), ropeMat, { parent: standG, cast: false });
  loofahString.name = 'loofahString';
  mesh(new THREE.CylinderGeometry(0.042, 0.037, 0.08, 12, 1, true), enamelMat, { x: 0.27, y: 0.5, z: 0.1, parent: standG, name: 'standMug' });
  mesh(new THREE.CircleGeometry(0.037, 12), enamelMat, { x: 0.27, y: 0.462, z: 0.1, rx: -Math.PI / 2, parent: standG, cast: false });
  mesh(new THREE.TorusGeometry(0.042, 0.005, 5, 14), blueMat, { x: 0.27, y: 0.54, z: 0.1, rx: Math.PI / 2, parent: standG });
  mesh(new THREE.TorusGeometry(0.025, 0.005, 5, 10, Math.PI), blueMat, { x: 0.32, y: 0.5, z: 0.1, rz: -Math.PI / 2, parent: standG });

  // полотенце на перекладине
  mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.24, 10), linenMat, { x: 0.28, y: TBY, z: TBZ, rz: Math.PI / 2, parent: standG, name: 'towelFold' });
  mesh(new THREE.PlaneGeometry(0.24, 0.46, 4, 8), towelMat, { x: 0.28, y: 1.33, z: TBZ + 0.012, parent: standG, cast: true, name: 'towelFront' });
  mesh(new THREE.PlaneGeometry(0.24, 0.34), towelMat, { x: 0.28, y: 1.39, z: TBZ - 0.012, parent: standG, cast: false, name: 'towelBack' });

  // фонарь на стойке (свет по режиму)
  const lampPivot = new THREE.Group();
  lampPivot.name = 'washLantern';
  lampPivot.position.set(-0.47, 1.7, 0.05);
  standG.add(lampPivot);
  const lampChain = new THREE.CylinderGeometry(0.004, 0.004, 0.07, 4); lampChain.translate(0, -0.035, 0);
  mesh(lampChain, ironMat, { parent: lampPivot, cast: false });
  const miniParts = [];
  miniParts.push(transformed(new THREE.ConeGeometry(0.05, 0.035, 8), { y: -0.085 }));
  miniParts.push(transformed(new THREE.CylinderGeometry(0.045, 0.05, 0.018, 8), { y: -0.195 }));
  miniParts.push(transformed(new THREE.TorusGeometry(0.044, 0.004, 4, 12), { y: -0.105, rx: Math.PI / 2 }));
  miniParts.push(transformed(new THREE.TorusGeometry(0.047, 0.004, 4, 12), { y: -0.175, rx: Math.PI / 2 }));
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.5;
    miniParts.push(transformed(new THREE.CylinderGeometry(0.003, 0.003, 0.085, 4), { x: Math.cos(a) * 0.043, y: -0.14, z: Math.sin(a) * 0.043 }));
  }
  addMerged(miniParts, ironMat, 'washLanternMetal', lampPivot);
  const washLampMat = std({ color: 0x4a3215, emissive: 0xffb45c, emissiveIntensity: 2.2, roughness: 0.32, transparent: true, opacity: 0.93 });
  mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.08, 10), washLampMat, { y: -0.14, parent: lampPivot, cast: false, name: 'washLanternGlass' });
  const washGlow = glowSprite(lampPivot, T.glow, { color: 0xffb45c, opacity: 0.5, x: 0, y: -0.14, z: 0, scale: 0.62, renderOrder: 6 });
  const washLight = new THREE.PointLight(0xffb060, 1.6, 4.6, 2);
  washLight.position.set(0, -0.14, 0.04);
  lampPivot.add(washLight);

  // ---- ковш на верёвке (журавлик от стойки) ------------------------------------
  const armGeos = [];
  armGeos.push(beamGeo([1.97, 1.77, 0.43], [1.17, 1.86, 0.40], 0.028, 7));
  armGeos.push(beamGeo([1.94, 1.45, 0.43], [1.63, 1.81, 0.41], 0.018, 5));
  armGeos.push(beamGeo([1.17, 1.86, 0.40], [1.17, 1.83, 0.40], 0.012, 5));
  addMerged(armGeos, M.woodDark, 'dipperArm');
  const hookGeos = [transformed(new THREE.TorusGeometry(0.022, 0.006, 5, 12), { x: 1.16, y: 1.82, z: 0.40 })];
  addMerged(hookGeos, ironMat, 'dipperHook', root, false);
  const HOOKX = 1.16, HOOKY = 1.82, HOOKZ = 0.40;

  const dipperG = new THREE.Group();
  dipperG.name = 'dipper';
  dipperG.position.set(1.16, 1.13, 0.40);
  add(dipperG);
  const bowlProf = [[0.002, 0.0], [0.035, 0.005], [0.06, 0.028], [0.073, 0.06], [0.076, 0.082]];
  mesh(new THREE.LatheGeometry(bowlProf.map((p) => new THREE.Vector2(p[0], p[1])), 14), std({ map: repeatTexture(T.woodFine, 1, 1), color: 0xb98f60, roughness: 0.78, side: THREE.DoubleSide }), { parent: dipperG, name: 'dipperBowl' });
  mesh(new THREE.TorusGeometry(0.076, 0.008, 6, 18), M.woodWarm, { y: 0.082, rx: Math.PI / 2, parent: dipperG });
  mesh(beamGeo([0.062, 0.04, 0], [0.078, 0.29, 0], 0.013, 6), M.woodWarm, { parent: dipperG, name: 'dipperHandle' });
  mesh(new THREE.TorusGeometry(0.017, 0.005, 5, 10), ropeMat, { x: 0.078, y: 0.288, z: 0, parent: dipperG, cast: false });
  // верёвка: цилиндр 0..1 по Y, тянется от крюка к ручке
  const ropeGeo = new THREE.CylinderGeometry(0.006, 0.006, 1, 5, 1);
  ropeGeo.translate(0, 0.5, 0);
  const dipperRope = mesh(ropeGeo, ropeMat, { name: 'dipperRope', cast: true });
  add(dipperRope);
  const _up = new THREE.Vector3(0, 1, 0), _dir = new THREE.Vector3();
  // струя при выливании
  const pourGeo = new THREE.CylinderGeometry(0.006, 0.01, 1, 6, 1);
  pourGeo.translate(0, 0.5, 0);
  const pourStream = mesh(pourGeo, streamMat, { x: 1.225, y: 1.03, z: 0.405, name: 'pourStream', cast: false, receive: false });
  pourStream.visible = false;
  add(pourStream);
  // капли с ковша
  const scoopDrops = [];
  for (let i = 0; i < 3; i++) {
    const dm = mesh(new THREE.SphereGeometry(1, 6, 5), dropMat, { x: 1.2, y: 1.3, z: 0.4, cast: false, receive: false, name: 'scoopDrop' });
    dm.visible = false;
    add(dm);
    scoopDrops.push(dm);
  }

  // ---- вывеска «ВОДА» на бочке --------------------------------------------------
  const plaqueG = new THREE.Group();
  plaqueG.name = 'waterPlaque';
  plaqueG.position.set(BX, 0.80, BZ + 0.475);
  plaqueG.rotation.x = -0.08;
  add(plaqueG);
  const plaqueGeos = [];
  boxAt(plaqueGeos, 0.3, 0.145, 0.022, 0, 0, 0);
  const plaqueFrame = [];
  boxAt(plaqueFrame, 0.33, 0.025, 0.03, 0, 0.078, 0);
  boxAt(plaqueFrame, 0.33, 0.025, 0.03, 0, -0.078, 0);
  boxAt(plaqueFrame, 0.025, 0.175, 0.03, -0.152, 0, 0);
  boxAt(plaqueFrame, 0.025, 0.175, 0.03, 0.152, 0, 0);
  addMerged(plaqueGeos, M.woodDark, 'plaqueBoard', plaqueG);
  addMerged(plaqueFrame, M.woodDeep, 'plaqueFrame', plaqueG);
  const plaqueTex = canvasTexture(256, 112, paintPlaque, { clamp: true, anisotropy: 8 });
  mesh(new THREE.PlaneGeometry(0.28, 0.125), std({ map: plaqueTex, roughness: 0.86 }), { z: 0.012, parent: plaqueG, cast: false, name: 'plaqueFace' });
  const plaqueRopes = [];
  plaqueRopes.push(beamGeo([-0.13, 0.08, 0.0], [-0.13, 0.30, -0.115], 0.006, 4));
  plaqueRopes.push(beamGeo([0.13, 0.08, 0.0], [0.13, 0.30, -0.115], 0.006, 4));
  plaqueRopes.push(beamGeo([-0.13, 0.30, -0.115], [0.13, 0.30, -0.115], 0.006, 4));
  addMerged(plaqueRopes, ropeMat, 'plaqueRopes', plaqueG, false);

  // ---- капли: кран->ведро, лоток->бочка, рукомойник->таз ----------------------
  const drops = [];
  function addDrop(x0, y0, z0, x1, y1, z1, period, offset, size, water) {
    const m = mesh(new THREE.SphereGeometry(1, 6, 5), dropMat, { x: x0, y: y0, z: z0, cast: false, receive: false, name: 'drop' });
    m.scale.setScalar(size); m.visible = false;
    add(m);
    drops.push({ mesh: m, x0, y0, z0, x1, y1, z1, period, offset, size, water });
  }
  addDrop(TAPX, TAPY, TAPZ, TAPX - 0.005, 0.21, TAPZ, 1.1, 0, 0.0075, false);
  addDrop(TAPX, TAPY, TAPZ, TAPX - 0.005, 0.21, TAPZ, 1.1, 0.333, 0.0065, false);
  addDrop(TAPX, TAPY, TAPZ, TAPX - 0.005, 0.21, TAPZ, 1.1, 0.667, 0.007, false);
  addDrop(STX, 1.185, STZ, STX, 1.03, STZ, 1.45, 0.15, 0.0065, true);
  addDrop(STX, 1.185, STZ, STX, 1.03, STZ, 1.45, 0.65, 0.006, true);
  addDrop(2.432, 1.285, 0.457, 2.405, 1.022, 0.392, 1.8, 0.2, 0.0055, false);
  addDrop(2.432, 1.285, 0.457, 2.405, 1.022, 0.392, 1.8, 0.7, 0.005, false);

  // ---- трава и камни ------------------------------------------------------------
  const grassGeo = new THREE.ConeGeometry(0.015, 0.22, 4);
  grassGeo.translate(0, 0.11, 0);
  const grassCols = [0x6b7a43, 0x7c8a4d, 0x5c6c3b, 0x8a9257, 0x738247];
  const grassT = [];
  for (let i = 0; i < 26; i++) {
    const a = rng.range(0, TAU), rad = rng.range(0.55, 1.15);
    const gx = BX + Math.cos(a) * rad, gz = BZ + Math.sin(a) * rad * 0.8;
    if (Math.abs(gx - 2.38) < 0.5 && Math.abs(gz - 0.3) < 0.35) continue;
    grassT.push({ x: gx, y: 0, z: gz, rx: rng.jitter(0.25), ry: rng.range(0, TAU), rz: rng.jitter(0.3), sx: rng.range(0.7, 1.5), sy: rng.range(0.7, 1.5), sz: rng.range(0.7, 1.5), color: pick(grassCols) });
  }
  add(instanced(root, grassGeo, std({ roughness: 0.95, side: THREE.DoubleSide }), grassT, { name: 'barrelGrass', cast: false }));
  const stoneGeos = [];
  for (const [sx, sz, ss] of [[0.62, 0.16, 0.14], [1.5, 0.12, 0.1], [1.18, 0.86, 0.11], [1.9, 0.36, 0.09], [2.7, 0.16, 0.1]]) {
    stoneGeos.push(transformed(new THREE.SphereGeometry(1, 7, 5), { x: sx, y: 0.025, z: sz, ry: rng.range(0, TAU), sx: ss, sy: ss * 0.42, sz: ss * 0.8 }));
  }
  addMerged(stoneGeos, M.stoneDark, 'barrelStones', root, false);

  // ---- состояние ----------------------------------------------------------------
  let waterY = 1.028, dip = 0, scoopT = -1, scoopFlags = 0, lastMode = '';
  const DIP_REST = 1.13, DIP_HIGH = 1.33;

  function scoop() {
    if (scoopT >= 0) return false;
    scoopT = 0;
    scoopFlags = 0;
    return true;
  }

  function update(t, dt, state) {
    const step = Math.min(dt || 0.016, 0.05);
    const mode = (state && state.timeMode) || 'sunset';
    const night = mode === 'night' ? 1 : (mode === 'sunset' ? 0.42 : 0.1);
    if (mode !== lastMode) {
      lastMode = mode;
      waterMat.color.setHex(mode === 'night' ? 0x9fb2c2 : 0xdfe9e3);
      basinWaterMat.color.setHex(mode === 'night' ? 0x46616c : 0x5c8785);
      bucketWaterMat.color.setHex(mode === 'night' ? 0x374f57 : 0x476d6b);
      washGlow.material.opacity = 0.2 + night * 0.6;
    }
    washLampMat.emissiveIntensity = 0.85 + night * 2.5;
    washLight.intensity = 0.28 + night * 2.8;
    lampPivot.rotation.z = Math.sin(t * 1.1 + 0.5) * 0.035;

    // уровень воды: state.waterLiters + визуальный забор при scoop
    const liters = state && typeof state.waterLiters === 'number' ? state.waterLiters : 38;
    const dipTarget = (scoopT >= 0.55 && scoopT < 1.7) ? 0.03 : 0;
    dip += (dipTarget - dip) * Math.min(1, step * 3.2);
    const targetY = 0.87 + 0.2 * clamp(liters / 48, 0, 1) - dip;
    waterY += (targetY - waterY) * Math.min(1, step * 2.4);
    waterMesh.position.y = waterY;

    // рябь на воде (вершины)
    const nW = waterBase.length / 3;
    const amp = (state.raining ? 0.85 : 0.35) + dip * 14;
    for (let i = 0; i < nW; i++) {
      const x = waterBase[i * 3], z = waterBase[i * 3 + 2];
      const rr = Math.sqrt(x * x + z * z) / WR;
      const y = (Math.sin(t * 1.9 + x * 11 + z * 7) * 0.003 + Math.sin(t * 2.8 - x * 6 + z * 12) * 0.002) * amp * (0.35 + rr);
      waterArr[i * 3 + 1] = y;
    }
    waterGeo.attributes.position.needsUpdate = true;
    waterGeo.computeVertexNormals();

    // листья
    for (let i = 0; i < leaves.length; i++) {
      const lf = leaves[i];
      lf.mesh.position.set(BX + lf.bx + Math.sin(t * 0.27 + lf.ph) * 0.025, waterY + 0.005, BZ + lf.bz + Math.cos(t * 0.23 + lf.ph) * 0.02);
      lf.mesh.rotation.set(-Math.PI / 2, 0, lf.ph + Math.sin(t * 0.35 + lf.ph) * 0.5);
      lf.mesh.scale.setScalar(lf.s);
    }
    // круги
    for (const r of rings) {
      if (!r.active) continue;
      r.age += step;
      const p = (r.age - r.delay) / r.dur;
      if (p < 0) { r.mesh.visible = false; continue; }
      if (p >= 1) { r.active = false; r.mesh.visible = false; continue; }
      r.mesh.visible = true;
      const e = 1 - Math.pow(1 - p, 2.2);
      const sc = r.r0 + (r.r1 - r.r0) * e;
      r.mesh.position.set(BX + r.x, waterY + 0.004, BZ + r.z);
      r.mesh.scale.set(sc, sc, 1);
      r.mesh.material.opacity = r.strength * Math.pow(1 - p, 1.6);
    }
    // постоянная рябь от струи
    stream.visible = inflowRing.visible = gutterWater.visible = state.raining;
    inflowRing.position.y = waterY + 0.0035;
    const inf = 0.5 + 0.5 * Math.sin(t * 2.2);
    inflowRing.scale.set(0.075 + inf * 0.03, 0.075 + inf * 0.03, 1);
    inflowRing.material.opacity = 0.12 + inf * 0.12;
    // струя из лотка
    const streamH = Math.max(0.02, 1.185 - waterY);
    stream.position.y = waterY;
    stream.scale.set(1 + 0.12 * Math.sin(t * 8.3), streamH, 1 + 0.12 * Math.cos(t * 7.1));
    streamMat.opacity = 0.42 + 0.1 * Math.sin(t * 6.4);
    // рябь в ведре и тазе
    const bp = (t * 2.73) % 1;
    bucketRing.scale.set(0.02 + bp * 0.1, 0.02 + bp * 0.1, 1);
    bucketRing.material.opacity = (1 - bp) * 0.34;
    const ap = (t * 1.6 + 0.35) % 1;
    basinRing.scale.set(0.015 + ap * 0.075, 0.015 + ap * 0.075, 1);
    basinRing.material.opacity = (1 - ap) * 0.3;

    // капли
    for (const d of drops) {
      const p = ((t / d.period) + d.offset) % 1;
      if (p < 0.24 && (!d.water || state.raining)) {
        const q = p / 0.24;
        const ty = d.water ? waterY + 0.006 : d.y1;
        d.mesh.visible = true;
        d.mesh.position.set(d.x0 + (d.x1 - d.x0) * q, d.y0 + (ty - d.y0) * q * q, d.z0 + (d.z1 - d.z0) * q);
        d.mesh.scale.set(d.size * (0.7 + 0.4 * q), d.size * (1.25 + 0.9 * q), d.size * (0.7 + 0.4 * q));
      } else d.mesh.visible = false;
    }

    // ковш на верёвке
    let dY = DIP_REST, dRz = 0;
    if (scoopT >= 0) {
      scoopT += step;
      const dipLow = waterY - 0.025;
      if (scoopT < 0.55) dY = lerp(DIP_REST, dipLow, easeInOutCubic(scoopT / 0.55));
      else if (scoopT < 0.78) dY = dipLow;
      else if (scoopT < 1.22) {
        const p = (scoopT - 0.78) / 0.44;
        dY = lerp(dipLow, DIP_HIGH, easeOutCubic(p));
        dRz = -0.28 * easeInOutCubic(p);
      } else if (scoopT < 1.72) {
        const p = (scoopT - 1.22) / 0.5;
        dY = DIP_HIGH - 0.02 * Math.sin(p * Math.PI);
        dRz = lerp(-0.28, -1.08, easeInOutCubic(Math.min(1, p * 2.2)));
      } else if (scoopT < 2.35) {
        const p = (scoopT - 1.72) / 0.63;
        dY = lerp(DIP_HIGH, DIP_REST, easeInOutCubic(p));
        dRz = lerp(-1.08, 0, easeInOutCubic(p));
      } else {
        scoopT = -1;
        dY = DIP_REST; dRz = 0;
      }
      if (!(scoopFlags & 1) && scoopT >= 0.5) {
        scoopFlags |= 1;
        triggerRing(0.05, 0.02, 0.2, 1.05, 0.55, 0); triggerRing(0.05, 0.02, 0.24, 1.3, 0.38, 0.14);
      }
      if (!(scoopFlags & 2) && scoopT >= 1.2) {
        scoopFlags |= 2;
        triggerRing(0.05, 0.02, 0.2, 0.95, 0.55, 0); triggerRing(0.05, 0.02, 0.24, 1.2, 0.36, 0.12);
      }
      // струя при выливании
      const pouring = scoopT >= 1.24 && scoopT < 1.76;
      pourStream.visible = pouring;
      if (pouring) {
        const ph = Math.max(0.03, 1.26 - waterY);
        pourStream.position.y = waterY;
        pourStream.scale.set(1 + 0.15 * Math.sin(t * 11), ph, 1 + 0.15 * Math.cos(t * 9));
        pourStream.material.opacity = 0.46 + 0.12 * Math.sin(t * 7.7);
      }
      // капли с ковша
      for (let i = 0; i < scoopDrops.length; i++) {
        const p = (scoopT - 0.86 - i * 0.13) / 0.42;
        if (p > 0 && p < 1 && scoopT < 1.72) {
          const dm = scoopDrops[i];
          dm.visible = true;
          dm.position.set(1.19 + i * 0.025, dY - 0.04 - p * p * 0.24, 0.40 + (i - 1) * 0.015);
          dm.scale.set(0.006, 0.006 * (1 + p), 0.006);
        } else scoopDrops[i].visible = false;
      }
    } else if (pourStream.visible) {
      pourStream.visible = false;
      for (const dm of scoopDrops) dm.visible = false;
    }
    dipperG.position.y = dY;
    dipperG.rotation.z = dRz;
    placeRope();
  }

  function placeRope() {
    const cs = Math.cos(dipperG.rotation.z), sn = Math.sin(dipperG.rotation.z);
    const tipX = dipperG.position.x + 0.078 * cs - 0.29 * sn;
    const tipY = dipperG.position.y + 0.078 * sn + 0.29 * cs;
    const dx = tipX - HOOKX, dy = tipY - HOOKY, dz = 0.40 - HOOKZ;
    const rl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.001;
    dipperRope.position.set(HOOKX, HOOKY, HOOKZ);
    _dir.set(dx / rl, dy / rl, dz / rl);
    dipperRope.quaternion.setFromUnitVectors(_up, _dir);
    dipperRope.scale.set(1, rl, 1);
  }

  placeRope();
  return { group: root, update, api: { scoop } };
}
