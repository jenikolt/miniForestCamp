// miniForestCamp 路 js/world/terrain.js
// 袪械谢褜械褎 写懈芯褉邪屑褘 芦袥械褋薪芯泄 泻芯褉写芯薪禄: 褋械褌泻邪 锌芯 groundHeight(), 褋褉械蟹 锌芯 锌械褉懈屑械褌褉褍,
// 写械褉械胁褟薪薪褘泄 锌谢懈薪褌褍褋 褋 褌邪斜谢懈褔泻芯泄, 胁邪谢褍薪褘 懈 谐邪谢褜泻邪, 锌谢芯褋泻懈械 泻邪屑薪懈-褋褌褍锌械薪懈, 泻芯褉薪懈.
// 2048-泻邪薪胁邪褋 蟹械屑谢懈 懈 褌械泻褋褌褍褉邪 褋褉械蟹邪 卸懈胁褍褌 胁 terrain-texture.js.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  canvasTexture, makeRng, clamp, lerp, smoothstep, merge, std,
} from '../core/kit.js';
import {
  WORLD, RIVER, FIRE, BOAT, groundHeight, isOpenArea, distanceToPath,
} from '../core/layout.js';
import { createGroundTexture, createCutTexture, fbmF } from './terrain-texture.js';

const MINX = WORLD.minX, MAXX = WORLD.maxX, MINZ = WORLD.minZ, MAXZ = WORLD.maxZ;
const SPAN_X = MAXX - MINX, SPAN_Z = MAXZ - MINZ;
const WATER_Y = WORLD.waterY, BASE_Y = WORLD.baseBottomY;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------------
// 袙邪谢褍薪褘: [x, z, 褉邪写懈褍褋]. 袪邪褋褋褌邪胁谢械薪褘 褍 泻褉芯屑泻懈 胁芯写褘, 薪邪 锌芯谢褟薪械 懈 胁 谢械褋薪芯泄 芯锌褍褕泻械.
// 袨褌褋褞写邪 卸械 flora.js 斜械褉褢褌 泻邪屑薪懈 写谢褟 屑褏邪. 小褌褍锌械薪懈-锌谢懈褌褘 鈥?芯褌写械谢褜薪芯.
// ---------------------------------------------------------------------------------
export function rockCenterY(x, z, r) {
  const h = groundHeight(x, z);
  return Math.max(h + r * 0.25, WATER_Y - r * 0.34);
}

const ROCK_SPOTS = [
  // Правый берег и заводь (крупные — у воды, не на поляне)
  [5.15, 0.95, 0.28], [5.55, -0.75, 0.30], [4.86, 2.62, 0.24],
  [2.72, 7.35, 0.36], [1.53, 8.78, 0.28], [6.15, 8.55, 0.38], [3.05, 8.98, 0.24],
  // Правый берег
  [9.30, 0.80, 0.42], [9.75, 2.60, 0.36], [9.85, -2.40, 0.48], [11.85, -6.10, 0.52],
  [8.15, -5.15, 0.46], [7.15, -3.20, 0.32],
  // Лес по краям
  [5.30, -4.30, 0.50], [0.90, -5.60, 0.44], [-1.90, -6.00, 0.55], [-3.60, -5.90, 0.38],
  [-5.20, -5.30, 0.50], [-8.70, -4.40, 0.60], [-9.60, -3.20, 0.38], [-11.30, -2.60, 0.55],
  [-11.95, 3.20, 0.50], [-10.40, 5.90, 0.52], [-7.65, 7.35, 0.34], [-2.90, 8.10, 0.34],
  [0.55, 8.90, 0.34], [-10.60, -0.90, 0.32], [3.30, -3.30, 0.36], [10.60, 3.30, 0.30],
  [10.90, 1.20, 0.32], [10.35, 5.65, 0.44], [11.20, 7.90, 0.42],
  // У поляны костра — мелкие валуны
  [-9.90, 4.90, 0.28], [-5.05, 5.15, 0.24], [-4.55, 4.25, 0.18], [-7.10, -3.50, 0.32],
];

export const TERRAIN_ROCKS = ROCK_SPOTS.map((s) => ({
  x: s[0], z: s[1], r: s[2], y: rockCenterY(s[0], s[1], s[2]),
}));

export const TERRAIN_STEP_STONES = [
  { x: -2.22, z: 3.08, rx: 0.45, rz: 0.33, ry: 0.42 },
  { x: -1.72, z: 3.28, rx: 0.36, rz: 0.28, ry: -0.35 },
];

// ---------------------------------------------------------------------------------
// 小械褌泻邪 蟹械屑谢懈 140脳112 锌芯 groundHeight(); UV = 胁械褋褜 屑懈褉 0..1 (褌械泻褋褌褍褉邪-泻邪褉褌邪).
// ---------------------------------------------------------------------------------
function buildGroundMesh(texture) {
  const NX = 140, NZ = 112;
  const cols = NX + 1, rows = NZ + 1;
  const pos = new Float32Array(cols * rows * 3);
  const uv = new Float32Array(cols * rows * 2);
  const idx = new Uint32Array(NX * NZ * 6);
  let p = 0, u = 0;
  for (let iz = 0; iz < rows; iz++) {
    const z = lerp(MINZ, MAXZ, iz / NZ);
    for (let ix = 0; ix < cols; ix++) {
      const x = lerp(MINX, MAXX, ix / NX);
      pos[p++] = x; pos[p++] = groundHeight(x, z); pos[p++] = z;
      uv[u++] = ix / NX; uv[u++] = 1 - iz / NZ;
    }
  }
  let t = 0;
  for (let iz = 0; iz < NZ; iz++) {
    for (let ix = 0; ix < NX; ix++) {
      const a = iz * cols + ix, b = a + 1, c = a + cols, d = c + 1;
      idx[t++] = a; idx[t++] = c; idx[t++] = b;
      idx[t++] = c; idx[t++] = d; idx[t++] = b;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mat = std({ map: texture, roughness: 0.95, metalness: 0 });
  const m = new THREE.Mesh(geo, mat);
  m.name = 'ground';
  m.receiveShadow = true;
  m.castShadow = false;
  return m;
}

// ---------------------------------------------------------------------------------
// 小褉械蟹 锌芯 锌械褉懈屑械褌褉褍: 4 胁械褉褌懈泻邪谢褜薪褘械 锌芯谢芯褋褘 芯褌 蟹械屑谢懈 写芯 薪懈蟹邪, UV 胁 屑械褌褉邪褏.
// ---------------------------------------------------------------------------------
function buildCutWalls(cutTexture) {
  const pos = [], uvs = [], norms = [], inds = [];
  const tile = 5.4;
  const BOT = BASE_Y - 0.025;
  const addWall = (samples, nx, nz, uStart) => {
    const base = pos.length / 3;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      pos.push(s.x, s.top, s.z, s.x, BOT, s.z);
      uvs.push(uStart + s.u / tile, 1, uStart + s.u / tile, 0);
      norms.push(nx, 0, nz, nx, 0, nz);
    }
    for (let i = 0; i < samples.length - 1; i++) {
      const a = base + i * 2;
      inds.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  };
  // front (+Z), 褋谢械胁邪 薪邪锌褉邪胁芯 鈥?薪芯褉屑邪谢褜 +Z
  {
    const s = []; let acc = 0, prev = null;
    for (let i = 0; i <= 140; i++) {
      const x = lerp(MINX, MAXX, i / 140), z = MAXZ;
      if (prev) acc += Math.hypot(x - prev[0], z - prev[1]);
      s.push({ x, z, top: groundHeight(x, z), u: acc }); prev = [x, z];
    }
    addWall(s, 0, 1, 0);
  }
  // back (鈭抁), 褋锌褉邪胁邪 薪邪谢械胁芯
  {
    const s = []; let acc = 0, prev = null;
    for (let i = 0; i <= 140; i++) {
      const x = lerp(MAXX, MINX, i / 140), z = MINZ;
      if (prev) acc += Math.hypot(x - prev[0], z - prev[1]);
      s.push({ x, z, top: groundHeight(x, z), u: acc }); prev = [x, z];
    }
    addWall(s, 0, -1, 1.3);
  }
  // left (鈭扻): z 芯褌 MINZ 泻 MAXZ
  {
    const s = []; let acc = 0, prev = null;
    for (let i = 0; i <= 112; i++) {
      const z = lerp(MINZ, MAXZ, i / 112), x = MINX;
      if (prev) acc += Math.hypot(x - prev[0], z - prev[1]);
      s.push({ x, z, top: groundHeight(x, z), u: acc }); prev = [x, z];
    }
    addWall(s, -1, 0, 2.4);
  }
  // right (+X): z 芯褌 MAXZ 泻 MINZ
  {
    const s = []; let acc = 0, prev = null;
    for (let i = 0; i <= 112; i++) {
      const z = lerp(MAXZ, MINZ, i / 112), x = MAXX;
      if (prev) acc += Math.hypot(x - prev[0], z - prev[1]);
      s.push({ x, z, top: groundHeight(x, z), u: acc }); prev = [x, z];
    }
    addWall(s, 1, 0, 3.6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(norms), 3));
  geo.setIndex(inds);
  geo.computeBoundingSphere();
  const mat = std({ map: cutTexture, roughness: 0.97, metalness: 0 });
  const m = new THREE.Mesh(geo, mat);
  m.name = 'cutWalls';
  m.receiveShadow = true;
  m.castShadow = false;
  return m;
}

// ---------------------------------------------------------------------------------
// 袩谢懈薪褌褍褋-芯褋薪芯胁邪薪懈械: 写胁械 褋褌褍锌械薪懈 褌褢屑薪芯谐芯 写械褉械胁邪, 褌械薪械胁芯泄 蟹邪蟹芯褉, 锌谢懈褌邪 懈 褌邪斜谢懈褔泻邪.
// ---------------------------------------------------------------------------------
function paintFasciaTexture(g, W, H) {
  const rng = makeRng(0xFA5C1A);
  g.fillStyle = '#3e2c1d'; g.fillRect(0, 0, W, H);
  const rows = 3, rh = H / rows;
  const tones = ['#5a4130', '#4c3626', '#644a34', '#533b29', '#5e4431'];
  for (let r = 0; r < rows; r++) {
    let x = -rng.range(10, 120);
    while (x < W) {
      const bw = rng.range(W * 0.16, W * 0.3);
      const xa = Math.max(0, x), xb = Math.min(W, x + bw);
      if (xb > xa) {
        const gr = g.createLinearGradient(0, r * rh, 0, (r + 1) * rh);
        const c = tones[(rng.next() * tones.length) | 0];
        gr.addColorStop(0, c); gr.addColorStop(0.16, c); gr.addColorStop(0.85, c); gr.addColorStop(1, '#2c2016');
        g.fillStyle = gr; g.fillRect(xa, r * rh, xb - xa, rh);
        for (let k = 0; k < 26; k++) {
          const yy = r * rh + rng.range(3, rh - 3);
          g.strokeStyle = rng.chance(0.5) ? 'rgba(24,16,10,0.3)' : 'rgba(190,150,104,0.16)';
          g.lineWidth = rng.range(0.6, 1.8); g.beginPath();
          g.moveTo(xa + rng.range(0, 30), yy);
          g.bezierCurveTo(xa + (xb - xa) * 0.3, yy + rng.jitter(3), xa + (xb - xa) * 0.7, yy + rng.jitter(3), xb - rng.range(0, 30), yy + rng.jitter(2));
          g.stroke();
        }
        g.fillStyle = 'rgba(16,11,7,0.72)'; g.fillRect(xb - 1.5, r * rh, 3, rh);
        g.fillStyle = 'rgba(240,214,170,0.14)'; g.fillRect(xb - 3.5, r * rh, 1.5, rh);
        // 谢邪褌褍薪薪褘械 谐胁芯蟹写懈泻懈
        if (rng.chance(0.6)) {
          for (const nx of [xa + 10, xb - 12]) {
            g.fillStyle = 'rgba(186,150,84,0.8)'; g.beginPath(); g.arc(nx, r * rh + rh * 0.42, 2, 0, TAU); g.fill();
            g.fillStyle = 'rgba(255,236,180,0.5)'; g.beginPath(); g.arc(nx - 0.6, r * rh + rh * 0.42 - 0.6, 0.7, 0, TAU); g.fill();
          }
        }
      }
      x += bw;
    }
    g.fillStyle = 'rgba(14,10,6,0.55)'; g.fillRect(0, r * rh, W, 2);
  }
  for (let i = 0; i < 24; i++) {
    const x = rng.range(0, W), y = rng.range(0, H), r = rng.range(10, 50);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rng.chance(0.5) ? 'rgba(120,96,58,0.14)' : 'rgba(20,14,9,0.24)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function paintPlaqueTexture(g, W, H) {
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#2c2419'); gr.addColorStop(0.35, '#3d3020'); gr.addColorStop(0.62, '#4b3a24'); gr.addColorStop(1, '#2a2117');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // 褉邪屑泻邪
  g.strokeStyle = '#a9813f'; g.lineWidth = 4; g.strokeRect(7, 7, W - 14, H - 14);
  g.strokeStyle = 'rgba(255,225,160,0.38)'; g.lineWidth = 1.5; g.strokeRect(11, 11, W - 22, H - 22);
  g.strokeStyle = 'rgba(18,13,8,0.8)'; g.lineWidth = 1.5; g.strokeRect(4, 4, W - 8, H - 8);
  //袙懈薪褜械褌泻邪
  const vg = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, W * 0.55);
  vg.addColorStop(0, 'rgba(255,220,150,0.12)'); vg.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  // 孝械泻褋褌: 蟹邪谐芯谢芯胁芯泻 + 锌芯写蟹邪谐芯谢芯胁芯泻, 褋 谢褢谐泻懈屑 芦谐褉邪胁懈褉芯胁邪薪薪褘屑禄 褌懈褋薪械薪懈械屑.
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 40px Georgia, serif';
  g.fillStyle = 'rgba(10,7,4,0.85)'; g.fillText('袥袝小袧袨袡 袣袨袪袛袨袧', W / 2 + 2, H * 0.42 + 2);
  g.fillStyle = '#f1d79c'; g.fillText('袥袝小袧袨袡 袣袨袪袛袨袧', W / 2, H * 0.42);
  g.font = 'italic 19px Georgia, serif';
  g.fillStyle = 'rgba(10,7,4,0.8)'; g.fillText('孝袠啸袗携 袟袗袙袨袛鞋  路  袥袝孝袧携携 袟袗袠袦袣袗', W / 2 + 1, H * 0.75 + 1);
  g.fillStyle = '#cdbb90'; g.fillText('孝袠啸袗携 袟袗袙袨袛鞋  路  袥袝孝袧携携 袟袗袠袦袣袗', W / 2, H * 0.75);
  // 袥邪褌褍薪薪褘械 褕褍褉褍锌褘 锌芯 褍谐谢邪屑
  for (const [sx, sy] of [[22, 22], [W - 22, 22], [22, H - 22], [W - 22, H - 22]]) {
    g.fillStyle = '#1a140d'; g.beginPath(); g.arc(sx + 1, sy + 1.5, 5.5, 0, TAU); g.fill();
    g.fillStyle = '#c9a45e'; g.beginPath(); g.arc(sx, sy, 4.6, 0, TAU); g.fill();
    g.strokeStyle = '#4a371d'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(sx - 3, sy - 1.5); g.lineTo(sx + 3, sy + 1.5); g.stroke();
  }
}

function buildPlinth(ctx) {
  const grp = new THREE.Group(); grp.name = 'dioramaBase';
  const cx = (MINX + MAXX) / 2, cz = (MINZ + MAXZ) / 2;
  const fasciaTex = canvasTexture(1024, 128, paintFasciaTexture, { anisotropy: 4 });
  const matTop = std({ map: fasciaTex, color: 0xffffff, roughness: 0.72, metalness: 0.02 });
  const matLow = std({ map: fasciaTex, color: 0x9f927f, roughness: 0.8, metalness: 0.02 });
  const matFoot = std({ color: 0x17120e, roughness: 0.92 });
  const matGap = std({ color: 0x0e0b08, roughness: 0.96 });
  const addBox = (w, h, d, y, mat, name) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(cx, y, cz); m.name = name;
    m.castShadow = false; m.receiveShadow = true;
    grp.add(m); return m;
  };
  addBox(SPAN_X + 0.60, 0.26, SPAN_Z + 0.60, -1.59, matTop, 'plinthTop');
  addBox(SPAN_X + 0.64, 0.022, SPAN_Z + 0.64, -1.723, matGap, 'plinthGap');
  addBox(SPAN_X + 0.98, 0.15, SPAN_Z + 0.98, -1.795, matLow, 'plinthLow');
  addBox(SPAN_X + 1.04, 0.07, SPAN_Z + 1.04, -1.905, matFoot, 'plinthFoot');

  // 孝邪斜谢懈褔泻邪 薪邪 锌械褉械写薪械泄 谐褉邪薪懈.
  const plaqueTex = canvasTexture(1280, 72, paintPlaqueTexture, { clamp: true, anisotropy: 8 });
  const plaqueMat = std({ map: plaqueTex, roughness: 0.46, metalness: 0.34, color: 0xffffff });
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 0.276), plaqueMat);
  plaque.position.set(0.2, -1.585, MAXZ + 0.3 + 0.008);
  plaque.name = 'plaque';
  plaque.receiveShadow = false; plaque.castShadow = false;
  grp.add(plaque);
  return grp;
}

// ---------------------------------------------------------------------------------
// 袣邪屑薪懈: 谐械芯屑械褌褉懈褟 胁邪谢褍薪邪 (褕褍屑, 屑芯褏 胁 褑胁械褌邪褏 胁械褉褕懈薪), 谐邪谢褜泻邪, 锌谢懈褌褘-褋褌褍锌械薪懈.
// ---------------------------------------------------------------------------------
function buildRockGeometry(seed, detail, opts = {}) {
  const rng = makeRng(seed);
  let geo = new THREE.IcosahedronGeometry(1, detail);
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  geo = mergeVertices(geo, 1e-4);
  const pos = geo.attributes.position;
  const noiseOff = seed * 0.37;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = 0.82 + 0.42 * fbmF(x * 1.55 + noiseOff, z * 1.55 + y * 1.2 - noiseOff, 3);
    x *= k; z *= k;
    y *= k * (opts.flat ? 0.52 : 0.78);
    pos.setXYZ(i, x * 1.02, y, z * 0.97);
  }
  geo.computeVertexNormals();
  const nor = geo.attributes.normal;
  const col = new Float32Array(pos.count * 3);
  const cStone = new THREE.Color(0xd9d0bb);
  const cStoneWarm = new THREE.Color(0xcdbb9c);
  const cStoneCool = new THREE.Color(0xb7b8ae);
  const cMoss = new THREE.Color(opts.moss || 0x93a354);
  const cMossDark = new THREE.Color(0x5c7038);
  const cTmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ny = nor.getY(i);
    const n = fbmF(x * 2.3 + 31.7 + noiseOff, z * 2.3 - y * 2.1 + 5.2, 3);
    const n2 = fbmF(x * 5.5 - 3.3, z * 5.5 + y * 4.1 + noiseOff, 2);
    cTmp.copy(cStone).lerp(n > 0.5 ? cStoneWarm : cStoneCool, Math.abs(n - 0.5) * 1.4);
    if (opts.moss) {
      const mm = smoothstep(0.28, 0.72, ny) * smoothstep(0.34, 0.62, n * 0.75 + n2 * 0.25);
      cTmp.lerp(n2 > 0.5 ? cMoss : cMossDark, clamp(mm * 1.15));
    }
    const shade = 0.82 + n2 * 0.3;
    col[i * 3] = cTmp.r * shade; col[i * 3 + 1] = cTmp.g * shade; col[i * 3 + 2] = cTmp.b * shade;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) * 0.42 + pos.getZ(i) * 0.13 + 0.5;
    uv[i * 2 + 1] = pos.getZ(i) * 0.42 - pos.getY(i) * 0.2 + 0.5;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeBoundingSphere();
  return geo;
}

function buildPebbleGeometry(seed) {
  const rng = makeRng(seed);
  let geo = new THREE.IcosahedronGeometry(1, 1);
  geo.deleteAttribute('uv'); geo.deleteAttribute('normal');
  geo = mergeVertices(geo, 1e-4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = 0.86 + 0.3 * fbmF(x * 2.1 + 9.3, z * 2.1 + y * 1.7, 2);
    pos.setXYZ(i, x * k, y * k * 0.62, z * k);
  }
  geo.computeVertexNormals();
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color(0xcdc6b4), c2 = new THREE.Color(0xa9a492);
  for (let i = 0; i < pos.count; i++) {
    const t = fbmF(pos.getX(i) * 2.7 + 3.1, pos.getZ(i) * 2.7 + 1.7, 2);
    c.clone().lerp(c2, t).toArray(col, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) * 0.5 + 0.5; uv[i * 2 + 1] = pos.getZ(i) * 0.5 + 0.5;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

function buildSlabGeometry(seed, rx, rz, h) {
  const rng = makeRng(seed);
  const N = 16;
  const pos = [], col = [], uv = [];
  const cTop = new THREE.Color(0xd2c8b0), cRim = new THREE.Color(0x9a927f), cMoss = new THREE.Color(0x7c8c4b), cSide = new THREE.Color(0x766c5b);
  const rm = [];
  for (let i = 0; i < N; i++) rm.push(0.82 + rng.range(0, 0.34));
  const ringY = (i) => 0.035 + rng.range(0, 0.03);
  const push = (x, y, z, c) => {
    pos.push(x, y, z); col.push(c.r, c.g, c.b); uv.push(x * 1.6 + 0.5, z * 1.6 + 0.5);
  };
  const c = new THREE.Color();
  // 胁械褉褏薪褟褟 谐褉邪薪褜: 胁械械褉 褋 褑械薪褌褉芯屑
  for (let i = 0; i < N; i++) {
    const a0 = i / N * TAU, a1 = (i + 1) / N * TAU;
    const R0 = rm[i], R1 = rm[(i + 1) % N];
    const x0 = Math.cos(a0) * rx * R0, z0 = Math.sin(a0) * rz * R0;
    const x1 = Math.cos(a1) * rx * R1, z1 = Math.sin(a1) * rz * R1;
    c.copy(cTop).lerp(cRim, 0.35 + rng.next() * 0.3);
    const moss = rng.chance(0.4) ? 0.3 + rng.next() * 0.4 : 0;
    c.lerp(cMoss, moss);
    push(0, 0.07 + rng.range(-0.008, 0.01), 0, c.clone().lerp(cTop, 0.4));
    push(x0, ringY(i), z0, c);
    push(x1, ringY((i + 1) % N), z1, c);
  }
  // 斜芯泻芯胁懈薪邪
  for (let i = 0; i < N; i++) {
    const a0 = i / N * TAU, a1 = (i + 1) / N * TAU;
    const R0 = rm[i] * 0.97, R1 = rm[(i + 1) % N] * 0.97;
    const x0 = Math.cos(a0) * rx * R0, z0 = Math.sin(a0) * rz * R0;
    const x1 = Math.cos(a1) * rx * R1, z1 = Math.sin(a1) * rz * R1;
    const y0 = ringY(i) - 0.012, y1 = ringY((i + 1) % N) - 0.012;
    c.copy(cSide).lerp(cMoss, 0.25 + rng.next() * 0.25);
    push(x0, y0, z0, c); push(x1, y1, z1, c); push(x1, -0.04, z1, c);
    push(x0, y0, z0, c); push(x1, -0.04, z1, c); push(x0, -0.04, z0, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// ---------------------------------------------------------------------------------
// 小斜芯褉泻邪.
// ---------------------------------------------------------------------------------
export function buildTerrain(ctx) {
  const group = new THREE.Group();
  group.name = 'terrain';

  const aniso = Math.min(8, ctx.renderer?.capabilities?.getMaxAnisotropy?.() ?? 8);
  const groundTex = createGroundTexture(TERRAIN_ROCKS, TERRAIN_STEP_STONES, aniso);

  // --- 蟹械屑谢褟 懈 褋褉械蟹 ---
  group.add(buildGroundMesh(groundTex));

  group.add(buildCutWalls(createCutTexture(4)));

  // --- 锌谢懈薪褌褍褋 褋 褌邪斜谢懈褔泻芯泄 ---
  group.add(buildPlinth(ctx));

  // --- 屑邪褌械褉懈邪谢褘 泻邪屑薪械泄 ---
  const rockMat = std({ map: ctx.tex.stone, vertexColors: true, roughness: 0.97, metalness: 0 });
  rockMat.color.set(0xffffff);

  // --- 胁邪谢褍薪褘 ---
  const rockGeo = buildRockGeometry(411, 2, { moss: 0x9dab56 });
  const rockRng = makeRng(0xB01D);
  const rockTransforms = TERRAIN_ROCKS.map((rock) => {
    const sy = rock.r * rockRng.range(0.72, 0.92);
    const sx = rock.r * rockRng.range(0.94, 1.18);
    const sz = rock.r * rockRng.range(0.88, 1.12);
    return {
      x: rock.x, y: rock.y, z: rock.z,
      rx: rockRng.jitter(0.16), ry: rockRng.next() * TAU, rz: rockRng.jitter(0.16),
      sx, sy, sz,
      color: rockRng.pick(['#ffffff', '#f2ebdc', '#e6e2d6', '#faf4e6', '#e8dfcc']),
    };
  });
  const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockTransforms.length);
  {
    const dummy = new THREE.Object3D(); const color = new THREE.Color();
    for (let i = 0; i < rockTransforms.length; i++) {
      const t = rockTransforms[i];
      dummy.position.set(t.x, t.y, t.z); dummy.rotation.set(t.rx, t.ry, t.rz); dummy.scale.set(t.sx, t.sy, t.sz);
      dummy.updateMatrix(); rockMesh.setMatrixAt(i, dummy.matrix);
      rockMesh.setColorAt(i, color.set(t.color));
    }
    rockMesh.instanceMatrix.needsUpdate = true; if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
    rockMesh.computeBoundingSphere();
  }
  rockMesh.name = 'boulders'; rockMesh.castShadow = true; rockMesh.receiveShadow = true;
  group.add(rockMesh);

  // --- 谐邪谢褜泻邪: 斜械褉械谐, 褌褉芯锌褘, 锌芯谢褟薪褘, 胁泻芯锌邪薪薪褘械 泻邪屑薪懈 胁 褋褉械蟹械 ---
  const pebGeo = buildPebbleGeometry(733);
  const pebRng = makeRng(0x9EBB1E);
  const pebT = [];
  const addPeb = (x, y, z, s, color) => pebT.push({
    x, y, z, rx: pebRng.jitter(0.7), ry: pebRng.next() * TAU, rz: pebRng.jitter(0.7),
    sx: s * pebRng.range(0.8, 1.35), sy: s * pebRng.range(0.55, 0.95), sz: s * pebRng.range(0.7, 1.2),
    color,
  });
  const pebPalette = ['#f1eadb', '#d9d2c2', '#c9c4b8', '#efe5cf', '#bfb8a8', '#e6d9bd', '#c2b8a2', '#d6cfc0'];
  // 薪邪 斜械褉械谐褍 (锌芯 芯斜械 褋褌芯褉芯薪褘, 斜谢懈卸械 泻 褍褉械蟹褍)
  for (let i = 0; i < 96; i++) {
    const z = pebRng.range(MINZ + 0.5, MAXZ - 0.5);
    const side = pebRng.chance(0.5) ? -1 : 1;
    const sh = side < 0 ? RIVER.shoreLeft(z) : RIVER.shoreRight(z);
    const o = pebRng.range(-0.55, 0.35) * (side < 0 ? 1 : -1);
    const x = sh + o;
    if (x < MINX + 0.25 || x > MAXX - 0.25) continue;
    if (side < 0 && z > 3.9 && z < 5.0 && x < 6.4) continue;
    if (Math.hypot(x - BOAT.x, z - BOAT.z) < 0.8) continue;
    const s = pebRng.range(0.035, 0.11);
    addPeb(x, groundHeight(x, z) + s * 0.28, z, s, pebRng.pick(pebPalette));
  }
  // 胁写芯谢褜 褌褉芯锌 懈 薪邪 锌芯谢褟薪邪褏
  for (let i = 0; i < 120; i++) {
    const z = pebRng.range(MINZ + 0.6, MAXZ - 0.6), x = pebRng.range(MINX + 0.6, MAXX - 0.6);
    const dp = distanceToPath(x, z);
    if (dp > 0.55 || dp < 0.12) continue;
    if (Math.abs(x - RIVER.centerX(z)) - RIVER.halfWidth(z) < 0.6) continue;
    if (x > 2.2 && x < 6.8 && z > 3.5 && z < 5.2) continue;
    const s = pebRng.range(0.025, 0.065);
    addPeb(x, groundHeight(x, z) + s * 0.3, z, s, pebRng.pick(pebPalette));
  }
  for (let i = 0; i < 46; i++) {
    const a = pebRng.next() * TAU, rr = pebRng.range(1.2, 6.5);
    const x = -3.4 + Math.cos(a) * rr, z = 1.6 + Math.sin(a) * rr * 0.7;
    if (isOpenArea(x, z) && distanceToPath(x, z) < 0.6) continue;
    if (Math.hypot(x - FIRE.x, z - FIRE.z) < 1.25) continue;
    if (x < MINX + 0.4 || x > MAXX - 0.4 || z < MINZ + 0.4 || z > MAXZ - 0.4) continue;
    if (Math.abs(x - RIVER.centerX(z)) - RIVER.halfWidth(z) < 0.5) continue;
    const s = pebRng.range(0.022, 0.06);
    addPeb(x, groundHeight(x, z) + s * 0.3, z, s, pebRng.pick(pebPalette));
  }
  // 屑械谢泻懈械 褋锌褍褌薪懈泻懈 胁邪谢褍薪芯胁
  for (const rock of TERRAIN_ROCKS) {
    if (rock.r < 0.38) continue;
    const n = 1 + ((pebRng.next() * 3) | 0);
    for (let k = 0; k < n; k++) {
      const a = pebRng.next() * TAU, d = rock.r * pebRng.range(1.05, 1.55);
      const x = rock.x + Math.cos(a) * d, z = rock.z + Math.sin(a) * d;
      if (x < MINX + 0.25 || x > MAXX - 0.25 || z < MINZ + 0.25 || z > MAXZ - 0.25) continue;
      if (distanceToPath(x, z) < 0.55) continue;
      const s = pebRng.range(0.04, 0.1);
      addPeb(x, groundHeight(x, z) + s * 0.32, z, s, pebRng.pick(pebPalette));
    }
  }
  // 胁泻芯锌邪薪薪褘械 泻邪屑薪懈 胁 褋褉械蟹械: front, left, right
  for (let i = 0; i < 11; i++) {
    const x = pebRng.range(MINX + 0.6, MAXX - 0.6);
    const top = groundHeight(x, MAXZ);
    if (top < -0.5) continue;
    const y = pebRng.range(-1.32, top - 0.2);
    const s = pebRng.range(0.06, 0.17);
    addPeb(x, y, MAXZ + 0.005, s, pebRng.pick(pebPalette));
  }
  for (let i = 0; i < 7; i++) {
    const z = pebRng.range(MINZ + 0.6, MAXZ - 0.6);
    const top = groundHeight(MINX, z);
    const y = pebRng.range(-1.32, top - 0.2);
    const s = pebRng.range(0.07, 0.18);
    addPeb(MINX - 0.005, y, z, s, pebRng.pick(pebPalette));
  }
  for (let i = 0; i < 5; i++) {
    const z = pebRng.range(MINZ + 0.6, MAXZ - 0.6);
    const top = groundHeight(MAXX, z);
    const y = pebRng.range(-1.32, top - 0.2);
    const s = pebRng.range(0.06, 0.14);
    addPeb(MAXX + 0.005, y, z, s, pebRng.pick(pebPalette));
  }
  const pebMesh = new THREE.InstancedMesh(pebGeo, rockMat, pebT.length);
  {
    const dummy = new THREE.Object3D(); const color = new THREE.Color();
    for (let i = 0; i < pebT.length; i++) {
      const t = pebT[i];
      dummy.position.set(t.x, t.y, t.z); dummy.rotation.set(t.rx, t.ry, t.rz); dummy.scale.set(t.sx, t.sy, t.sz);
      dummy.updateMatrix(); pebMesh.setMatrixAt(i, dummy.matrix); pebMesh.setColorAt(i, color.set(t.color));
    }
    pebMesh.instanceMatrix.needsUpdate = true; if (pebMesh.instanceColor) pebMesh.instanceColor.needsUpdate = true;
    pebMesh.computeBoundingSphere();
  }
  pebMesh.name = 'pebbles'; pebMesh.castShadow = false; pebMesh.receiveShadow = true;
  group.add(pebMesh);

  // --- 锌谢芯褋泻懈械 泻邪屑薪懈-褋褌褍锌械薪懈 ---
  {
    const geos = TERRAIN_STEP_STONES.map((st, i) => {
      const geo = buildSlabGeometry(900 + i * 7, st.rx, st.rz, 0.1);
      geo.rotateY(st.ry);
      geo.translate(st.x, groundHeight(st.x, st.z) - 0.012, st.z);
      return geo;
    });
    const slabGeo = merge(geos);
    const slabMesh = new THREE.Mesh(slabGeo, rockMat);
    slabMesh.name = 'stepStones'; slabMesh.castShadow = true; slabMesh.receiveShadow = true;
    group.add(slabMesh);
  }

  // --- 泻芯褉薪懈, 褋胁懈褋邪褞褖懈械 褋 泻褉芯屑泻懈 褋褉械蟹邪 ---
  {
    const rootGeos = [];
    const rr = makeRng(0x50075);
    const rootMat = std({ color: 0x4d3823, roughness: 1 });
    const addRoot = (pts, rad) => {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      const g = new THREE.TubeGeometry(curve, 14, rad, 5, false);
      rootGeos.push(g);
    };
    for (let i = 0; i < 8; i++) {
      const x = rr.range(MINX + 1.2, MAXX - 1.4);
      const top = groundHeight(x, MAXZ);
      if (top < -0.25) continue;
      const drop = rr.range(0.28, 0.72);
      const j = rr.jitter(0.14);
      addRoot([
        [x + j, top + 0.02, MAXZ - 0.22],
        [x + rr.jitter(0.08), top - 0.015, MAXZ + 0.015],
        [x - rr.jitter(0.08), top - 0.1, MAXZ + 0.045],
        [x + j * 0.7, top - drop * 0.5, MAXZ + 0.05],
        [x - j * 0.5, top - drop, MAXZ + 0.04],
      ], rr.range(0.016, 0.034));
    }
    for (let i = 0; i < 4; i++) {
      const z = rr.range(MINZ + 1.5, MAXZ - 1.5);
      const top = groundHeight(MINX, z);
      const drop = rr.range(0.25, 0.6);
      const j = rr.jitter(0.12);
      addRoot([
        [MINX + 0.22, top + 0.02, z + j],
        [MINX - 0.015, top - 0.015, z + rr.jitter(0.07)],
        [MINX - 0.045, top - 0.1, z - rr.jitter(0.08)],
        [MINX - 0.05, top - drop * 0.5, z + j * 0.7],
        [MINX - 0.04, top - drop, z - j * 0.4],
      ], rr.range(0.015, 0.03));
    }
    if (rootGeos.length) {
      const rootMesh = new THREE.Mesh(merge(rootGeos), rootMat);
      rootMesh.name = 'cutRoots'; rootMesh.castShadow = false; rootMesh.receiveShadow = true;
      group.add(rootMesh);
    }
  }

  return {
    group,
    update(t) {
      // 袪械谢褜械褎 褋褌邪褌懈褔械薪. 袙芯写邪/褌械薪懈/褋胁械褌 鈥?薪械 薪邪褕邪 蟹芯薪邪.
    },
  };
}

