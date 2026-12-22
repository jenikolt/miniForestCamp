// miniForestCamp 路 js/world/terrain-texture.js
// 袩褉芯褑械写褍褉薪邪褟 芦泻邪褉褌邪禄 写懈芯褉邪屑褘 写谢褟 terrain.js: 2048-泻邪薪胁邪褋 蟹械屑谢懈 (屑褕懈褋褌邪褟 褌褉邪胁邪,
// 胁褘褌芯锌褌邪薪薪褘械 锌芯谢褟薪褘, 褌褉芯锌褘 锌芯 PATHS, 懈谢懈褋褌褘泄 斜械褉械谐, 褉褍褋谢芯) 懈 褌邪泄谢褟褖邪褟褋褟 褌械泻褋褌褍褉邪
// 褋褉械蟹邪 褋 谐褉褍薪褌芯屑, 泻芯褉薪褟屑懈 懈 胁泻芯锌邪薪薪褘屑懈 泻邪屑薪褟屑懈. 效懈褋褌邪褟 芯褌褉懈褋芯胁泻邪 胁 canvas 2D.
import * as THREE from 'three';
import { canvasTexture, makeRng, clamp, lerp, smoothstep } from '../core/kit.js';
import {
  WORLD, RIVER, FIRE, WOODPILE, BARREL, CAT, PATHS,
  isOpenArea, pointSegmentDistance,
} from '../core/layout.js';

const MINX = WORLD.minX, MAXX = WORLD.maxX, MINZ = WORLD.minZ, MAXZ = WORLD.maxZ;
const SPAN_X = MAXX - MINX, SPAN_Z = MAXZ - MINZ;
const TEX_W = 2048, TEX_H = 2048;
const MASK_W = 1024, MASK_H = 1024;
const TAU = Math.PI * 2;

// 袙褘褌芯锌褌邪薪薪褘械 蟹械屑谢褟薪褘械 锌褟褌薪邪: 褑械薪褌褉, 锌芯谢褍芯褋懈, 褋懈谢邪. 袣褉邪褟 褉邪蟹屑褘胁邪褞褌褋褟 褕褍屑芯屑.
const WORN = [
  { x: -2.85, z: 0.55, rx: 4.30, rz: 2.45, s: 0.80 },
  { x: -2.32, z: 3.20, rx: 1.25, rz: 0.80, s: 0.96 },
  { x: FIRE.x, z: FIRE.z, rx: 2.60, rz: 2.45, s: 0.95 },
  { x: -8.30, z: -0.62, rx: 3.20, rz: 1.60, s: 0.86 },
  { x: -6.72, z: -0.50, rx: 1.20, rz: 1.00, s: 1.00 },
  { x: 1.15, z: 1.15, rx: 1.80, rz: 1.55, s: 0.74 },
  { x: 3.22, z: 4.42, rx: 0.95, rz: 1.00, s: 0.92 },
  { x: -4.80, z: 2.62, rx: 1.15, rz: 0.85, s: 0.58 },
];

// ---------------------------------------------------------------------------------
// 袘褘褋褌褉褘泄 写械褌械褉屑懈薪懈褉芯胁邪薪薪褘泄 褕褍屑 (褌邪斜谢懈褔薪褘泄 value-noise) 鈥?写谢褟 褌械泻褋褌褍褉褘 懈 泻邪屑薪械泄.
// ---------------------------------------------------------------------------------
function makeField(seed) {
  const rng = makeRng(seed);
  const tab = new Float32Array(256 * 256);
  for (let i = 0; i < tab.length; i++) tab[i] = rng.next();
  return (x, z) => {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
    const x0 = ix & 255, z0 = iz & 255, x1 = (ix + 1) & 255, z1 = (iz + 1) & 255;
    const a = tab[(z0 << 8) | x0], b = tab[(z0 << 8) | x1];
    const c = tab[(z1 << 8) | x0], d = tab[(z1 << 8) | x1];
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  };
}
const fld = makeField(9173);
export function fbmF(x, z, oct = 3, gain = 0.5, lac = 2.03) {
  let amp = 0.5, f = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * fld(x * f + i * 17.3, z * f - i * 9.1);
    norm += amp; amp *= gain; f *= lac;
  }
  return sum / norm;
}

// ---------------------------------------------------------------------------------
// 孝褉芯锌褘: 褋谐谢邪卸械薪薪褘械 锌芯谢懈谢懈薪懈懈 PATHS + 屑邪褋泻邪 胁 锌懈泻褋械谢褟褏 1024脳1024.
// ---------------------------------------------------------------------------------
function buildPathDefs() {
  const src = [
    { name: 'toRiver', w: 0.44, pts: PATHS.toRiver },
    { name: 'intoForest', w: 0.43, pts: PATHS.intoForest },
    { name: 'fireSpur', w: 0.33, pts: PATHS.fireSpur },
    { name: 'woodSpur', w: 0.31, pts: PATHS.woodSpur },
    { name: 'steps', w: 0.44, pts: PATHS.steps },
  ];
  return src.map((d) => {
    const curve = new THREE.CatmullRomCurve3(
      d.pts.map((p) => new THREE.Vector3(p[0], 0, p[1])), false, 'catmullrom', 0.5);
    const len = curve.getLength();
    const pts = curve.getSpacedPoints(Math.max(8, Math.round(len * 9))).map((v) => ({ x: v.x, z: v.z }));
    return { name: d.name, w: d.w, len, pts };
  });
}

function fillPathMask(paths) {
  const mask = new Float32Array(MASK_W * MASK_H);
  const sx = MASK_W / SPAN_X, sz = MASK_H / SPAN_Z;
  for (const p of paths) {
    const w = p.w;
    for (let i = 0; i < p.pts.length - 1; i++) {
      const a = p.pts[i], b = p.pts[i + 1];
      const inf = w + 0.26;
      const x0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - inf - MINX) * sx));
      const x1 = Math.min(MASK_W - 1, Math.ceil((Math.max(a.x, b.x) + inf - MINX) * sx));
      const y0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - inf - MINZ) * sz));
      const y1 = Math.min(MASK_H - 1, Math.ceil((Math.max(a.z, b.z) + inf - MINZ) * sz));
      for (let py = y0; py <= y1; py++) {
        const z = MINZ + (py + 0.5) / sz;
        for (let px = x0; px <= x1; px++) {
          const x = MINX + (px + 0.5) / sx;
          const d = pointSegmentDistance(x, z, a.x, a.z, b.x, b.z);
          if (d < inf) {
            const t = clamp((w + 0.22 - d) / 0.46);
            const v = t * t * (3 - 2 * t);
            const k = py * MASK_W + px;
            if (v > mask[k]) mask[k] = v;
          }
        }
      }
    }
  }
  return mask;
}

function maskAt(mask, x, z) {
  const px = Math.floor((x - MINX) / SPAN_X * MASK_W);
  const pz = Math.floor((z - MINZ) / SPAN_Z * MASK_H);
  if (px < 0 || pz < 0 || px >= MASK_W || pz >= MASK_H) return 0;
  return mask[pz * MASK_W + px];
}

// ---------------------------------------------------------------------------------
// 孝械泻褋褌褍褉邪 褋褉械蟹邪: 褋谢芯懈褋褌邪褟 锌芯褔胁邪, 泻芯褉薪懈, 胁泻芯锌邪薪薪褘械 泻邪屑薪懈. 孝邪泄谢懈褌褋褟 锌芯 S, 锌芯 T 鈥?薪械褌.
// 袙械褉褏 泻邪薪胁邪褋邪 = 锌芯胁械褉褏薪芯褋褌褜 蟹械屑谢懈.
// ---------------------------------------------------------------------------------
function paintCutTexture(g, W, H) {
  const rng = makeRng(0xC075);
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0.00, '#241a11');
  bg.addColorStop(0.07, '#3a2a1b');
  bg.addColorStop(0.20, '#493624');
  bg.addColorStop(0.42, '#57422c');
  bg.addColorStop(0.62, '#6a5137');
  bg.addColorStop(0.82, '#5a4430');
  bg.addColorStop(1.00, '#33261a');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);

  // 袙芯谢薪懈褋褌褘械 锌褉芯褋谢芯泄泻懈 (锌械褉懈芯写懈褔械褋泻懈械 锌芯 X 鈥?褋褌褘泻褍褞褌褋褟 薪邪 泻褉邪褟褏).
  const layers = [
    [0.16, '#2c2015', 7, 0.55], [0.29, '#7a5e3f', 5, 0.28], [0.37, '#3a2a1c', 6, 0.4],
    [0.52, '#806645', 4, 0.22], [0.63, '#42301f', 8, 0.35], [0.78, '#786042', 5, 0.2],
    [0.9, '#2b1f15', 7, 0.45],
  ];
  for (const [fy, col, lw, al] of layers) {
    g.strokeStyle = col; g.globalAlpha = al; g.lineWidth = lw; g.lineCap = 'round';
    g.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const a = x / W * TAU;
      const y = fy * H + Math.sin(a * 2 + fy * 11) * (H * 0.035) + Math.sin(a * 5 + fy * 7) * (H * 0.018) + Math.sin(a * 11 + 1.3) * 2.2;
      if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
  }
  g.globalAlpha = 1;

  // 袣芯褉薪懈, 褋胁懈褋邪褞褖懈械 褋 胁械褉褏薪械谐芯 锌谢邪褋褌邪.
  for (let i = 0; i < 30; i++) {
    const x0 = rng.range(0, W);
    const len = rng.range(H * 0.2, H * 0.86);
    const w0 = rng.range(1.4, 5.2);
    const col = rng.pick(['#1e150e', '#3a2917', '#54391f', '#6b4a2a', '#2b1e13']);
    for (const dx of [-W, 0, W]) {
      g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round';
      let x = x0 + dx, y = -6;
      for (let s = 0; s < 9; s++) {
        const t = s / 9;
        const nx = x + rng.jitter(16) + Math.sin(t * 5 + i) * 10;
        const ny = y + len / 9;
        g.lineWidth = Math.max(0.7, w0 * (1 - t * 0.75));
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + rng.jitter(8), (y + ny) / 2, nx, ny); g.stroke();
        if (rng.chance(0.3)) {
          g.lineWidth = Math.max(0.6, w0 * 0.4);
          g.beginPath(); g.moveTo(nx, ny); g.lineTo(nx + rng.jitter(26), ny + rng.range(8, 30)); g.stroke();
        }
        x = nx; y = ny;
        if (y > H) break;
      }
    }
  }

  // 袣邪屑薪懈 胁 褉邪蟹褉械蟹械: 泻邪卸写褘泄 褉懈褋褍械褌褋褟 褋 写褍斜谢褟屑懈 锌芯 X 写谢褟 斜械褋褕芯胁薪芯褋褌懈.
  const stoneCols = ['#8d8678', '#7a7468', '#a09783', '#6a655c', '#b3a891', '#8a7a63', '#9c9483'];
  for (let i = 0; i < 54; i++) {
    const x = rng.range(0, W), y = rng.range(H * 0.27, H - 10);
    const rx = rng.range(7, 35), ry = rx * rng.range(0.42, 0.78);
    const rot = rng.jitter(0.6);
    const col = rng.pick(stoneCols);
    for (const dx of [-W, 0, W]) {
      g.save(); g.translate(x + dx, y); g.rotate(rot);
      g.fillStyle = 'rgba(18,13,9,0.55)';
      g.beginPath(); g.ellipse(2.5, 3.5, rx + 1.5, ry + 1.5, 0, 0, TAU); g.fill();
      g.fillStyle = col;
      g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,244,220,0.26)';
      g.beginPath(); g.ellipse(-rx * 0.22, -ry * 0.28, rx * 0.56, ry * 0.4, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(38,30,20,0.35)';
      g.beginPath(); g.ellipse(rx * 0.3, ry * 0.3, rx * 0.42, ry * 0.32, 0, 0, TAU); g.fill();
      g.restore();
    }
  }

  // 袦械谢泻邪褟 泻褉芯褕泻邪, 谐邪谢褜泻邪 懈 芯褉谐邪薪懈泻邪.
  for (let i = 0; i < 780; i++) {
    const x = rng.range(0, W), y = rng.range(0, H);
    const rad = rng.range(0.5, 2.4);
    g.fillStyle = rng.chance(0.5) ? 'rgba(200,180,148,0.28)' : 'rgba(22,16,11,0.4)';
    g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
  }
  // 孝褢屑薪邪褟 谐褍屑褍褋薪邪褟 泻褉芯屑泻邪 褋胁械褉褏褍 懈 褌械薪褜 褍 锌芯写芯褕胁褘.
  const top = g.createLinearGradient(0, 0, 0, H * 0.16);
  top.addColorStop(0, 'rgba(14,10,7,0.92)'); top.addColorStop(0.45, 'rgba(24,17,11,0.55)'); top.addColorStop(1, 'rgba(24,17,11,0)');
  g.fillStyle = top; g.fillRect(0, 0, W, H * 0.16);
  const bot = g.createLinearGradient(0, H * 0.86, 0, H);
  bot.addColorStop(0, 'rgba(12,9,6,0)'); bot.addColorStop(1, 'rgba(12,9,6,0.6)');
  g.fillStyle = bot; g.fillRect(0, H * 0.86, W, H * 0.14);
}

// ---------------------------------------------------------------------------------
// 2048-泻邪薪胁邪褋 蟹械屑谢懈. 袘邪蟹邪 褋褔懈褌邪械褌褋褟 锌芯锌懈泻褋械谢褜薪芯 (褌褉邪胁邪, 谢械褋薪邪褟 锌芯写褋褌懈谢泻邪, 锌芯谢褟薪褘,
// 褌褉芯锌褘, 斜械褉械谐, 褉褍褋谢芯), 蟹邪褌械屑 锌芯胁械褉褏 鈥?胁褘褋芯泻芯写械褌邪谢褜薪褘械 屑邪蟹泻懈, 谐邪谢褜泻邪 懈 褋谢械写褘.
// ---------------------------------------------------------------------------------
function paintGroundTexture(paths, pathMask, rocks, stones) {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W; canvas.height = TEX_H;
  const g = canvas.getContext('2d');

  // ---- 1. 袩懈泻褋械谢褜薪邪褟 斜邪蟹邪 1024脳1024 ----
  const base = document.createElement('canvas');
  base.width = MASK_W; base.height = MASK_H;
  const bg = base.getContext('2d');
  const img = bg.createImageData(MASK_W, MASK_H);
  const out = img.data;
  const clearMask = new Float32Array(MASK_W * MASK_H);
  const sxm = SPAN_X / MASK_W, szm = SPAN_Z / MASK_H;
  for (let py = 0; py < MASK_H; py++) {
    const z = MINZ + (py + 0.5) * szm;
    const cx = RIVER.centerX(z), hw = RIVER.halfWidth(z);
    for (let px = 0; px < MASK_W; px++) {
      const x = MINX + (px + 0.5) * sxm;
      const k = py * MASK_W + px;
      const pm = pathMask[k];
      const nb = fbmF(x * 0.21 + 3.1, z * 0.21 - 1.7, 3);
      const nm = fbmF(x * 0.63 + 11.4, z * 0.63 + 4.2, 3);
      const nf = fbmF(x * 2.1 - 2.3, z * 2.1 + 8.6, 2);
      const nh = fbmF(x * 0.37 - 8.1, z * 0.37 + 5.3, 2);
      const rd = Math.abs(x - cx) - hw;

      // 袙褘褌芯锌褌邪薪薪芯褋褌褜 (薪械褉芯胁薪褘泄 泻褉邪泄 蟹邪 褋褔褢褌 褕褍屑邪).
      let cm = 0;
      for (let s = 0; s < WORN.length; s++) {
        const w = WORN[s];
        const dx = (x - w.x) / w.rx, dz = (z - w.z) / w.rz;
        const rr = Math.sqrt(dx * dx + dz * dz) + (nm - 0.5) * 0.26;
        const t = clamp((1.07 - rr) / 0.40);
        const v = w.s * t * t * (3 - 2 * t);
        if (v > cm) cm = v;
      }
      clearMask[k] = cm;

      // --- 谢褍谐芯胁邪褟 褌褉邪胁邪: 褌褢屑薪芯-芯谢懈胁泻芯胁邪褟 鈫?褋芯谢薪械褔薪褘泄 屑芯褏
      let r = lerp(80, 112, nb) + (nm - 0.5) * 22 + (nf - 0.5) * 15;
      let gg = lerp(94, 125, nb) + (nm - 0.5) * 24 + (nf - 0.5) * 17;
      let b = lerp(46, 62, nb) + (nm - 0.5) * 10 + (nf - 0.5) * 9;
      const warm = smoothstep(0.56, 0.82, nh);
      r += warm * 22; gg += warm * 11; b += warm * 4;

      // --- 谢械褋薪邪褟 锌芯写褋褌懈谢泻邪: 褌械屑薪械械, 褋 懈谐谢邪屑懈 懈 斜褍褉芯泄 谢懈褋褌胁芯泄
      const openW = Math.max(pm, cm, smoothstep(1.05, 0.25, rd) * 0.9);
      const wild = smoothstep(0.40, 0.70, nb * 0.55 + nh * 0.45);
      const edgeBias = Math.max(smoothstep(-5.5, -6.6, z), smoothstep(-10.2, -11.4, x), smoothstep(9.7, 11.0, x));
      const forest = clamp((1 - openW) * (0.16 + 0.58 * wild + edgeBias * 0.55), 0, 1);
      const fr = 62 + 24 * nm + (nf - 0.5) * 12;
      const fg = 60 + 24 * nm + (nf - 0.5) * 10;
      const fb = 36 + 13 * nm + (nf - 0.5) * 6;
      r = lerp(r, fr, forest * 0.88); gg = lerp(gg, fg, forest * 0.88); b = lerp(b, fb, forest * 0.88);

      // --- 胁褘褌芯锌褌邪薪薪邪褟 蟹械屑谢褟
      const dcT = smoothstep(0.25, 0.82, nm + (nf - 0.5) * 0.2);
      const dnv = (nf - 0.5) * 16;
      const dr = lerp(104, 138, dcT) + dnv, dg = lerp(82, 113, dcT) + dnv * 0.86, db = lerp(56, 79, dcT) + dnv * 0.62;
      const dm = clamp(cm * 0.94);
      r = lerp(r, dr, dm); gg = lerp(gg, dg, dm); b = lerp(b, db, dm);

      // --- 蟹芯谢邪 锌芯写 泻芯褋褌褉懈褖械屑
      const fdist = Math.hypot(x - FIRE.x, z - FIRE.z);
      if (fdist < 1.45) {
        const at = smoothstep(1.45, 0.55, fdist) * 0.86;
        const av = 52 + (nf - 0.5) * 26 + (nm - 0.5) * 10;
        r = lerp(r, av, at); gg = lerp(gg, av * 0.96, at); b = lerp(b, av * 0.9, at);
      }

      // --- 褌褉芯锌邪: 锌谢芯褌薪邪褟, 褔褍褌褜 褋胁械褌谢械械 胁 褋械褉械写懈薪械, 褌褢屑薪褘泄 褉褘褏谢褘泄 泻褉邪泄
      if (pm > 0.002) {
        const core = smoothstep(0.58, 0.95, pm);
        const pn = (nm - 0.5) * 30 + (nf - 0.5) * 20;
        const pr = lerp(110, 150, core) + pn, pg = lerp(88, 123, core) + pn * 0.85, pb = lerp(60, 86, core) + pn * 0.62;
        r = lerp(r, pr, pm); gg = lerp(gg, pg, pm); b = lerp(b, pb, pm);
      }

      // --- 斜械褉械谐, 屑芯泻褉褘泄 懈谢, 褉褍褋谢芯
      if (rd < 1.08) {
        const shore = smoothstep(1.08, 0.42, rd) * smoothstep(-0.80, -0.10, rd);
        const wet = smoothstep(0.44, 0.02, rd);
        const water = smoothstep(0.02, -0.42, rd);
        const mm = smoothstep(0.32, 0.80, nm + (nf - 0.5) * 0.25);
        const mr = lerp(90, 126, mm) + (nf - 0.5) * 16, mg = lerp(78, 105, mm) + (nf - 0.5) * 12, mb = lerp(57, 76, mm) + (nf - 0.5) * 8;
        r = lerp(r, mr, shore * 0.90); gg = lerp(gg, mg, shore * 0.90); b = lerp(b, mb, shore * 0.90);
        r = lerp(r, 68 + (nf - 0.5) * 14, wet * 0.5); gg = lerp(gg, 60 + (nf - 0.5) * 12, wet * 0.5); b = lerp(b, 45 + (nf - 0.5) * 9, wet * 0.5);
        const rbMix = smoothstep(0.34, 0.82, nh + (nm - 0.5) * 0.2);
        const rr = lerp(54, 86, rbMix) + (nf - 0.5) * 16, rg = lerp(64, 88, rbMix) + (nf - 0.5) * 14, rbb = lerp(52, 68, rbMix) + (nf - 0.5) * 10;
        r = lerp(r, rr, water * 0.92); gg = lerp(gg, rg, water * 0.92); b = lerp(b, rbb, water * 0.92);
        if (water > 0.25 && nf > 0.58) {
          const st = smoothstep(0.58, 0.74, nf) * water * 0.55;
          r = lerp(r, 118, st); gg = lerp(gg, 112, st); b = lerp(b, 96, st);
        }
      }

      // 谢褢谐泻芯械 蟹械褉薪芯, 褔褌芯斜褘 薪械 斜褘谢芯 芦锌谢邪褋褌懈泻邪禄
      const grain = fld(x * 37.7, z * 41.3) - 0.5;
      r += grain * 10; gg += grain * 10; b += grain * 8;
      const o = k * 4;
      out[o] = clamp(r, 0, 255); out[o + 1] = clamp(gg, 0, 255); out[o + 2] = clamp(b, 0, 255); out[o + 3] = 255;
    }
  }
  bg.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(base, 0, 0, MASK_W, MASK_H, 0, 0, TEX_W, TEX_H);

  // ---- 2. 袙褘褋芯泻芯写械褌邪谢褜薪褘械 芯胁械褉谢械懈 胁 屑懈褉芯胁褘褏 泻芯芯褉写懈薪邪褌邪褏 ----
  const SX = TEX_W / SPAN_X, SZ = TEX_H / SPAN_Z;
  const toWorld = () => g.setTransform(SX, 0, 0, SZ, -MINX * SX, -MINZ * SZ);
  const toPix = () => g.setTransform(1, 0, 0, 1, 0, 0);
  const css = (c, a) => 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  const inWorld = (x, z, pad = 0.12) => x > MINX + pad && x < MAXX - pad && z > MINZ + pad && z < MAXZ - pad;
  const rdAt = (x, z) => Math.abs(x - RIVER.centerX(z)) - RIVER.halfWidth(z);

  // 袣褉褍锌薪褘械 屑褟谐泻懈械 锌褟褌薪邪: 褋芯谢薪械褔薪褘械 懈 屑褕懈褋褌褘械.
  toWorld();
  const rw = makeRng(1101);
  for (let i = 0; i < 90; i++) {
    const x = rw.range(MINX + 0.5, MAXX - 0.5), z = rw.range(MINZ + 0.5, MAXZ - 0.5);
    const rad = rw.range(0.6, 2.1);
    const gr = g.createRadialGradient(x, z, 0, x, z, rad);
    const lite = rw.chance(0.5);
    gr.addColorStop(0, lite ? 'rgba(206,200,126,0.11)' : 'rgba(22,38,20,0.13)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - rad, z - rad, rad * 2, rad * 2);
  }

  // ---- 孝褉邪胁邪: 褌褘褋褟褔懈 泻芯褉芯褌泻懈褏 屑邪蟹泻芯胁-褌褉邪胁懈薪芯泻 ----
  const greens = [[74, 92, 44], [92, 108, 52], [110, 122, 62], [128, 134, 72], [142, 136, 78], [60, 76, 40], [156, 148, 86]];
  const rgr = makeRng(2201);
  g.lineCap = 'round';
  for (let i = 0; i < 5200; i++) {
    const x = rgr.range(MINX + 0.12, MAXX - 0.12), z = rgr.range(MINZ + 0.12, MAXZ - 0.12);
    if (maskAt(pathMask, x, z) > 0.10) continue;
    if (maskAt(clearMask, x, z) > 0.34) continue;
    if (rdAt(x, z) < 0.62) continue;
    const col = greens[(rgr.next() * greens.length) | 0];
    const n = 2 + ((rgr.next() * 3) | 0);
    for (let b = 0; b < n; b++) {
      const bx = x + rgr.jitter(0.07), bz = z + rgr.jitter(0.06);
      const len = rgr.range(0.055, 0.15);
      const lean = rgr.jitter(0.09);
      g.strokeStyle = css(col, rgr.range(0.3, 0.62));
      g.lineWidth = rgr.range(0.008, 0.018);
      g.beginPath(); g.moveTo(bx, bz);
      g.quadraticCurveTo(bx + lean * 0.35, bz - len * 0.55, bx + lean, bz - len);
      g.stroke();
    }
  }

  // 袦褕懈褋褌褘械 锌芯写褍褕泻懈 薪邪 谢褍谐褍 懈 褍 泻邪屑薪械泄.
  const rmoss = makeRng(2302);
  for (let i = 0; i < 150; i++) {
    const x = rmoss.range(MINX + 0.3, MAXX - 0.3), z = rmoss.range(MINZ + 0.3, MAXZ - 0.3);
    if (maskAt(pathMask, x, z) > 0.16 || maskAt(clearMask, x, z) > 0.4 || rdAt(x, z) < 0.8) continue;
    const rad = rmoss.range(0.25, 0.8);
    const gr = g.createRadialGradient(x, z, 0, x, z, rad);
    gr.addColorStop(0, rmoss.chance(0.5) ? 'rgba(92,112,56,0.34)' : 'rgba(122,128,66,0.28)');
    gr.addColorStop(0.65, 'rgba(86,104,52,0.14)');
    gr.addColorStop(1, 'rgba(86,104,52,0)');
    g.fillStyle = gr; g.fillRect(x - rad, z - rad, rad * 2, rad * 2);
  }

  // ---- 袥械褋薪邪褟 锌芯写褋褌懈谢泻邪: 褏胁芯褟, 褋褍褏懈械 谢懈褋褌褜褟, 胁械褌芯褔泻懈 ----
  const rlit = makeRng(3303);
  const needles = [[96, 70, 42], [122, 90, 53], [78, 60, 38], [146, 112, 66], [112, 96, 60]];
  for (let i = 0; i < 3800; i++) {
    const x = rlit.range(MINX + 0.1, MAXX - 0.1), z = rlit.range(MINZ + 0.1, MAXZ - 0.1);
    if (isOpenArea(x, z)) continue;
    if (maskAt(pathMask, x, z) > 0.14 || maskAt(clearMask, x, z) > 0.42 || rdAt(x, z) < 0.75) continue;
    g.lineCap = 'round';
    if (rlit.chance(0.16)) {
      // 褋褍褏芯泄 谢懈褋褌芯泻 / 褔械褕褍泄泻邪 褕懈褕泻懈
      const lr = rlit.range(0.02, 0.055);
      g.save(); g.translate(x, z); g.rotate(rlit.next() * 6.28);
      g.fillStyle = css(rlit.pick([[150, 110, 58], [128, 92, 48], [168, 128, 68], [102, 74, 42]]), rlit.range(0.35, 0.62));
      g.beginPath(); g.ellipse(0, 0, lr, lr * 0.42, 0, 0, TAU); g.fill();
      g.restore();
      continue;
    }
    const n = 4 + ((rlit.next() * 4) | 0);
    for (let k = 0; k < n; k++) {
      const ang = rlit.next() * TAU;
      const len = rlit.range(0.07, 0.2);
      g.strokeStyle = css(rlit.pick(needles), rlit.range(0.28, 0.58));
      g.lineWidth = rlit.range(0.006, 0.012);
      g.beginPath(); g.moveTo(x + rlit.jitter(0.05), z + rlit.jitter(0.05));
      g.lineTo(x + Math.cos(ang) * len, z + Math.sin(ang) * len); g.stroke();
    }
  }
  const rtw = makeRng(3404);
  for (let i = 0; i < 46; i++) {
    const x = rtw.range(MINX + 0.4, MAXX - 0.4), z = rtw.range(MINZ + 0.4, MAXZ - 0.4);
    if (isOpenArea(x, z) || maskAt(pathMask, x, z) > 0.1) continue;
    const ang = rtw.next() * TAU, len = rtw.range(0.18, 0.48);
    g.strokeStyle = 'rgba(64,48,30,0.72)'; g.lineWidth = rtw.range(0.012, 0.024); g.lineCap = 'round';
    const ex = x + Math.cos(ang) * len, ez = z + Math.sin(ang) * len;
    g.beginPath(); g.moveTo(x, z); g.quadraticCurveTo((x + ex) / 2 + rtw.jitter(0.08), (z + ez) / 2 + rtw.jitter(0.08), ex, ez); g.stroke();
    g.lineWidth *= 0.55;
    g.beginPath(); g.moveTo((x + ex) / 2, (z + ez) / 2); g.lineTo((x + ex) / 2 + rtw.jitter(0.18), (z + ez) / 2 + rtw.jitter(0.18)); g.stroke();
  }

  // ---- 袦械谢泻懈械 锌芯谢械胁褘械 褑胁械褌芯褔泻懈, 芦胁褕懈褌褘械禄 胁 泻邪薪胁褍 (薪械 蟹邪屑械薪褟褞褌 3D-褑胁械褌褘) ----
  const rsp = makeRng(4404);
  const speckCols = [[238, 232, 205], [246, 222, 122], [232, 208, 190], [200, 192, 220], [250, 240, 220]];
  for (let i = 0; i < 1900; i++) {
    const x = rsp.range(MINX + 0.3, MAXX - 0.3), z = rsp.range(MINZ + 0.3, MAXZ - 0.3);
    if (maskAt(pathMask, x, z) > 0.06 || maskAt(clearMask, x, z) > 0.3 || rdAt(x, z) < 0.7) continue;
    if (rsp.chance(0.5) && isOpenArea(x, z) === false) continue;
    g.fillStyle = css(rsp.pick(speckCols), rsp.range(0.55, 0.9));
    g.beginPath(); g.arc(x, z, rsp.range(0.012, 0.03), 0, TAU); g.fill();
  }

  // ---- 袩芯谢褟薪褘: 蟹芯谢邪, 褖械锌邪, 褋谢械写褘, 屑芯泻褉褘械 锌褟褌薪邪 ----
  const rcl = makeRng(5505);
  // 泻芯褋褌褉懈褖械
  {
    const gr = g.createRadialGradient(FIRE.x, FIRE.z, 0.1, FIRE.x, FIRE.z, 1.15);
    gr.addColorStop(0, 'rgba(38,34,30,0.85)'); gr.addColorStop(0.55, 'rgba(58,52,44,0.55)'); gr.addColorStop(1, 'rgba(74,64,50,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(FIRE.x, FIRE.z, 1.15, 1.05, 0, 0, TAU); g.fill();
    for (let i = 0; i < 85; i++) {
      const a = rcl.next() * TAU, rr = Math.sqrt(rcl.next()) * 0.92;
      const x = FIRE.x + Math.cos(a) * rr, z = FIRE.z + Math.sin(a) * rr;
      const dark = rcl.chance(0.55);
      g.fillStyle = dark ? css([32, 28, 25], rcl.range(0.45, 0.85)) : css([176, 168, 150], rcl.range(0.3, 0.7));
      g.beginPath(); g.ellipse(x, z, rcl.range(0.012, 0.045), rcl.range(0.008, 0.03), rcl.next() * 3, 0, TAU); g.fill();
    }
    for (let i = 0; i < 10; i++) {
      const a = rcl.next() * TAU, rr = rcl.range(1.15, 1.75);
      g.strokeStyle = 'rgba(54,42,28,0.26)'; g.lineWidth = rcl.range(0.02, 0.05); g.lineCap = 'round';
      g.beginPath(); g.moveTo(FIRE.x + Math.cos(a) * 1.0, FIRE.z + Math.sin(a) * 1.0);
      g.lineTo(FIRE.x + Math.cos(a) * rr, FIRE.z + Math.sin(a) * rr); g.stroke();
    }
  }
  // 褖械锌邪 褍 泻芯谢芯写褘 懈 锌芯谢械薪薪懈褑褘
  const chips = [[214, 188, 140], [190, 158, 108], [232, 210, 170], [150, 120, 82], [120, 90, 58]];
  for (let i = 0; i < 64; i++) {
    const a = rcl.next() * TAU, rr = Math.sqrt(rcl.next()) * 1.05;
    const x = WOODPILE.chopBlock.x + Math.cos(a) * rr * 0.95, z = WOODPILE.chopBlock.z + Math.sin(a) * rr * 0.8;
    g.save(); g.translate(x, z); g.rotate(rcl.next() * TAU);
    g.fillStyle = css(rcl.pick(chips), rcl.range(0.65, 0.95));
    g.fillRect(-rcl.range(0.02, 0.06), -rcl.range(0.006, 0.014), rcl.range(0.04, 0.11), rcl.range(0.012, 0.028));
    g.restore();
  }
  for (let i = 0; i < 44; i++) {
    const x = rcl.range(-10.9, -7.2), z = rcl.range(-0.2, 0.45);
    g.save(); g.translate(x, z); g.rotate(rcl.jitter(0.9));
    g.fillStyle = css(rcl.pick(chips), rcl.range(0.45, 0.8));
    g.fillRect(-rcl.range(0.02, 0.05), -rcl.range(0.005, 0.012), rcl.range(0.03, 0.09), rcl.range(0.01, 0.022));
    g.restore();
  }
  for (let i = 0; i < 16; i++) {
    const x = rcl.range(-10.9, -7.3), z = rcl.range(-0.3, 0.35);
    g.fillStyle = css([78, 56, 36], rcl.range(0.4, 0.7));
    g.beginPath(); g.ellipse(x, z, rcl.range(0.03, 0.08), rcl.range(0.012, 0.025), rcl.next() * 3, 0, TAU); g.fill();
  }
  // 褋谢械写褘 褍 褋褌褍锌械薪械泄 懈 薪邪 褌褉芯锌械 泻 褉械泻械
  const boot = (x, z, ang, alpha) => {
    g.save(); g.translate(x, z); g.rotate(ang);
    g.fillStyle = 'rgba(52,38,24,' + alpha + ')';
    g.beginPath(); g.ellipse(0, 0, 0.15, 0.062, 0, 0, TAU); g.fill();
    g.globalAlpha = 0.55;
    g.beginPath(); g.ellipse(0.105, 0.0, 0.062, 0.045, 0, 0, TAU); g.fill();
    g.restore();
  };
  boot(-2.52, 3.5, 0.25, 0.32); boot(-2.28, 3.78, 0.35, 0.3); boot(-1.94, 4.06, 0.55, 0.27);
  boot(-2.86, 3.16, 0.15, 0.26); boot(-2.62, 2.96, 0.1, 0.22);
  boot(-0.72, 3.32, 0.0, 0.24); boot(-0.33, 3.4, 0.05, 0.2);
  boot(1.44, 3.52, 0.2, 0.2);
  // 屑芯泻褉芯械 锌褟褌薪芯 褍 斜芯褔泻懈 懈 屑懈褋泻懈
  for (const [bx, bz, br] of [[BARREL.x, BARREL.z, 0.62], [BARREL.bucket.x, BARREL.bucket.z, 0.3], [CAT.plate.x, CAT.plate.z, 0.34]]) {
    const gr = g.createRadialGradient(bx, bz, 0.02, bx, bz, br);
    gr.addColorStop(0, 'rgba(48,38,26,0.42)'); gr.addColorStop(0.7, 'rgba(62,48,32,0.22)'); gr.addColorStop(1, 'rgba(62,48,32,0)');
    g.fillStyle = gr; g.fillRect(bx - br, bz - br, br * 2, br * 2);
  }
  for (let i = 0; i < 9; i++) {
    const a = rcl.next() * TAU, rr = rcl.range(0.55, 1.0);
    g.strokeStyle = 'rgba(40,32,22,0.25)'; g.lineWidth = 0.02;
    g.beginPath(); g.moveTo(BARREL.x + Math.cos(a) * 0.42, BARREL.z + Math.sin(a) * 0.42);
    g.lineTo(BARREL.x + Math.cos(a) * rr, BARREL.z + Math.sin(a) * rr); g.stroke();
  }

  // ---- 孝褉芯锌褘: 泻芯谢械懈, 锌褘谢褜, 谐邪谢褜泻邪, 褋谢械写褘, 褌褉邪胁邪 锌芯 泻褉邪褟屑 ----
  for (let pi = 0; pi < paths.length; pi++) {
    const p = paths[pi];
    const rp = makeRng(7001 + pi * 17);
    const P = p.pts;
    const frame = (i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      let tx = b.x - a.x, tz = b.z - a.z;
      const l = Math.hypot(tx, tz) || 1;
      return { tx: tx / l, tz: tz / l, nx: -tz / l, nz: tx / l };
    };
    // 褉褘褏谢褘械 锌褟褌薪懈褋褌褘械 褍褔邪褋褌泻懈 懈 锌褘谢褜
    for (let i = 2; i < P.length - 2; i += 3) {
      if (rp.chance(0.55)) continue;
      const f = frame(i), o = rp.jitter(p.w * 0.55);
      const x = P[i].x + f.nx * o, z = P[i].z + f.nz * o;
      const rr = rp.range(0.12, 0.3);
      const gr = g.createRadialGradient(x, z, 0, x, z, rr);
      gr.addColorStop(0, rp.chance(0.55) ? 'rgba(190,164,122,0.26)' : 'rgba(76,58,38,0.25)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - rr, z - rr, rr * 2, rr * 2);
    }
    // 泻芯谢械懈 褌芯谢褜泻芯 褍 芯褋薪芯胁薪褘褏 褌褉芯锌
    if (p.name === 'toRiver' || p.name === 'intoForest') {
      for (const side of [-1, 1]) {
        g.strokeStyle = 'rgba(70,52,33,0.16)'; g.lineWidth = 0.06; g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath();
        for (let i = 0; i < P.length; i++) {
          const f = frame(i), o = side * 0.13;
          const x = P[i].x + f.nx * o, z = P[i].z + f.nz * o;
          if (i === 0) g.moveTo(x, z); else g.lineTo(x, z);
        }
        g.stroke();
      }
    }
    // 谐邪谢褜泻邪, 胁褌芯锌褌邪薪薪邪褟 胁 褌褉芯锌褍
    const nPeb = Math.round(p.len * 7);
    for (let i = 0; i < nPeb; i++) {
      const idx = 1 + ((rp.next() * (P.length - 2)) | 0);
      const f = frame(idx), o = rp.jitter(p.w * 0.86);
      const x = P[idx].x + f.nx * o + rp.jitter(0.05), z = P[idx].z + f.nz * o + rp.jitter(0.04);
      const rx = rp.range(0.018, 0.05);
      drawPebble(g, x, z, rx, rx * rp.range(0.6, 0.9), rp.next() * 3, rp.pick(pebCols), rp.range(0.55, 0.85));
    }
    // 褋谢械写褘: 锌邪褉褘 芯褌锌械褔邪褌泻芯胁 锌芯写芯褕胁 懈 泻芯锌褘褌邪 (褍 谢械褋薪芯泄 褌褉芯锌褘)
    if (p.name === 'toRiver' || p.name === 'intoForest' || p.name === 'fireSpur' || p.name === 'woodSpur') {
      const pairs = p.name === 'intoForest' ? 5 : 3;
      for (let q = 0; q < pairs; q++) {
        const idx = 2 + ((rp.next() * (P.length - 6)) | 0);
        const f = frame(idx);
        const ang = Math.atan2(f.tz, f.tx);
        const step = rp.range(0.28, 0.36);
        boot(P[idx].x + f.nx * 0.1, P[idx].z + f.nz * 0.1, ang + rp.jitter(0.12), 0.24);
        boot(P[idx].x + f.tx * step - f.nx * 0.1, P[idx].z + f.tz * step - f.nz * 0.1, ang + rp.jitter(0.12), 0.2);
      }
    }
    // 褌褉邪胁邪, 薪邪锌芯谢蟹邪褞褖邪褟 薪邪 泻褉芯屑泻褍 褌褉芯锌褘
    for (let i = 1; i < P.length - 1; i += 2) {
      const f = frame(i);
      for (const side of [-1, 1]) {
        if (!rp.chance(0.82)) continue;
        const o = side * (p.w + rp.range(0.02, 0.24));
        const x = P[i].x + f.nx * o + rp.jitter(0.05), z = P[i].z + f.nz * o + rp.jitter(0.05);
        const col = rp.pick(greens);
        for (let b = 0; b < 3; b++) {
          const len = rp.range(0.05, 0.12), lean = rp.jitter(0.09);
          g.strokeStyle = css(col, rp.range(0.4, 0.72));
          g.lineWidth = rp.range(0.007, 0.015);
          g.beginPath(); g.moveTo(x + rp.jitter(0.04), z + rp.jitter(0.04));
          g.quadraticCurveTo(x + lean * 0.4, z - len * 0.6, x + lean, z - len); g.stroke();
        }
      }
    }
    // 谢懈褋褌褜褟 懈 褏胁芯褟 薪邪 谢械褋薪芯泄 褌褉芯锌械
    if (p.name === 'intoForest') {
      for (let i = 0; i < 34; i++) {
        const idx = 2 + ((rp.next() * (P.length - 4)) | 0);
        const f = frame(idx), o = rp.jitter(p.w * 0.95);
        const x = P[idx].x + f.nx * o, z = P[idx].z + f.nz * o;
        g.save(); g.translate(x, z); g.rotate(rp.next() * TAU);
        g.fillStyle = css(rp.pick([[166, 124, 62], [140, 102, 50], [190, 154, 76], [120, 96, 50]]), rp.range(0.35, 0.65));
        g.beginPath(); g.ellipse(0, 0, rp.range(0.025, 0.05), rp.range(0.012, 0.022), 0, 0, TAU); g.fill();
        g.restore();
      }
      // 锌邪褉邪 泻芯褉薪械泄, 锌械褉械褋械泻邪褞褖懈褏 褌褉芯锌褍
      for (const at of [0.28, 0.62]) {
        const idx = Math.round(at * (P.length - 1));
        const f = frame(idx), w = p.w + 0.35;
        g.strokeStyle = 'rgba(72,52,32,0.72)'; g.lineWidth = 0.022; g.lineCap = 'round';
        g.beginPath();
        g.moveTo(P[idx].x + f.nx * w, P[idx].z + f.nz * w);
        g.quadraticCurveTo(P[idx].x + f.tx * 0.12, P[idx].z + f.tz * 0.12 + 0.05, P[idx].x - f.nx * w, P[idx].z - f.nz * w);
        g.stroke();
      }
    }
  }

  // ---- 袘械褉械谐: 屑芯泻褉邪褟 泻褉芯屑泻邪, 谐邪谢褜泻邪, 锌谢邪胁薪懈泻, 锌芯写胁芯写薪褘械 泻邪屑薪懈 ----
  const rsh = makeRng(8801);
  const drawShore = (z, side) => {
    if (side < 0) return { x: RIVER.shoreLeft(z), s: 1 }; // 褉械泻邪 锌褉邪胁械械
    return { x: RIVER.shoreRight(z), s: -1 };               // 褉械泻邪 谢械胁械械
  };
  // 胁邪谢懈泻 屑芯泻褉芯谐芯 懈谢邪 锌芯 褍褉械蟹褍
  for (const side of [-1, 1]) {
    for (let pass = 0; pass < 2; pass++) {
      g.strokeStyle = pass === 0 ? 'rgba(34,28,20,0.4)' : 'rgba(52,43,30,0.26)';
      g.lineWidth = pass === 0 ? 0.14 : 0.3;
      g.lineJoin = 'round'; g.lineCap = 'round';
      g.beginPath();
      for (let z = MINZ; z <= MAXZ + 0.001; z += 0.2) {
        const sh = drawShore(z, side);
        const x = sh.x - sh.s * (pass === 0 ? 0.02 : 0.12) + Math.sin(z * 4.3 + side) * 0.04;
        if (z === MINZ) g.moveTo(x, z); else g.lineTo(x, z);
      }
      g.stroke();
    }
  }
  // 褋褍褏懈械 胁械褌芯褔泻懈-锌谢邪胁薪懈泻 褍 胁芯写褘
  for (let i = 0; i < 14; i++) {
    const z = rsh.range(MINZ + 0.6, MAXZ - 0.6), side = rsh.chance(0.5) ? -1 : 1;
    const sh = drawShore(z, side);
    if (side < 0 && z > 3.5 && z < 5.5) continue;
    const x = sh.x - sh.s * rsh.range(0.18, 0.75);
    const ang = rsh.range(-0.5, 0.5) + (rsh.chance(0.5) ? 0 : Math.PI);
    const len = rsh.range(0.16, 0.48);
    g.strokeStyle = css(rsh.pick([[108, 86, 58], [88, 70, 48], [140, 116, 80]]), rsh.range(0.6, 0.86));
    g.lineWidth = rsh.range(0.018, 0.038); g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, z); g.lineTo(x + Math.cos(ang) * len, z + Math.sin(ang) * len); g.stroke();
    g.lineWidth = 0.012;
    g.beginPath(); g.moveTo(x + Math.cos(ang) * len * 0.5, z + Math.sin(ang) * len * 0.5);
    g.lineTo(x + Math.cos(ang + 0.7) * len * 0.85, z + Math.sin(ang + 0.7) * len * 0.85); g.stroke();
  }
  // 谐邪谢褜泻邪 胁写芯谢褜 褍褉械蟹邪 (懈 褔褍褌褜 胁 胁芯写械)
  for (let i = 0; i < 1250; i++) {
    const z = rsh.range(MINZ + 0.25, MAXZ - 0.25), side = rsh.chance(0.5) ? -1 : 1;
    const sh = drawShore(z, side);
    const o = rsh.range(-0.8, 0.5);
    const x = sh.x + sh.s * o;
    if (!inWorld(x, z, 0.1)) continue;
    if (side < 0 && z > 3.9 && z < 5.0 && x < 6.5) continue;
    if (Math.abs(o) > 0.55 && rsh.chance(0.45)) continue;
    const rx = rsh.range(0.022, 0.085) * (o > -0.1 && o < 0.5 ? 1.1 : 1);
    drawPebble(g, x, z, rx, rx * rsh.range(0.55, 0.9), rsh.next() * 3, rsh.pick(pebCols), rsh.range(0.65, 0.95));
  }
  // 锌芯写胁芯写薪褘械 泻邪屑薪懈 胁 褉褍褋谢械
  for (let i = 0; i < 150; i++) {
    const z = rsh.range(MINZ + 0.4, MAXZ - 0.4);
    const c = RIVER.centerX(z), hw = RIVER.halfWidth(z);
    const x = c + rsh.range(-hw * 0.85, hw * 0.85);
    if (Math.abs(x - c) < 0.2 && rsh.chance(0.5)) continue;
    drawPebble(g, x, z, rsh.range(0.04, 0.13), rsh.range(0.03, 0.08), rsh.next() * 3, rsh.pick(pebCols), rsh.range(0.3, 0.55));
  }

  // ---- 袣邪屑薪懈: 褌械薪褜-屑芯褏 锌芯写 胁邪谢褍薪邪屑懈 懈 褋褌褍锌械薪褟屑懈 ----
  for (const rock of rocks) {
    const rr = rock.r * 1.55;
    const gr = g.createRadialGradient(rock.x, rock.z + rock.r * 0.15, rock.r * 0.2, rock.x, rock.z + rock.r * 0.15, rr);
    gr.addColorStop(0, 'rgba(26,32,20,0.55)'); gr.addColorStop(0.55, 'rgba(38,46,26,0.3)'); gr.addColorStop(1, 'rgba(38,46,26,0)');
    g.fillStyle = gr; g.fillRect(rock.x - rr, rock.z - rr, rr * 2, rr * 2);
    for (let i = 0; i < 5; i++) {
      const a = rsh.next() * TAU, d = rock.r * rsh.range(0.85, 1.35);
      const x = rock.x + Math.cos(a) * d, z = rock.z + Math.sin(a) * d;
      drawPebble(g, x, z, rsh.range(0.025, 0.07), rsh.range(0.02, 0.05), rsh.next() * 3, rsh.pick(pebCols), 0.75);
    }
  }
  for (const st of stones) {
    const gr = g.createRadialGradient(st.x, st.z, 0.05, st.x, st.z, st.rx * 1.5);
    gr.addColorStop(0, 'rgba(34,30,22,0.5)'); gr.addColorStop(1, 'rgba(34,30,22,0)');
    g.fillStyle = gr; g.save(); g.translate(st.x, st.z); g.rotate(st.ry); g.scale(1, st.rz / st.rx);
    g.fillRect(-st.rx * 1.5, -st.rx * 1.5, st.rx * 3, st.rx * 3); g.restore();
  }

  // 袥褢谐泻邪褟 褌褢锌谢邪褟 锌芯写褋胁械褌泻邪 褑械薪褌褉邪 懈 蟹邪褌械屑薪械薪懈械 泻褉邪褢胁 鈥?谐谢褍斜懈薪邪 泻邪写褉邪.
  toWorld();
  {
    const gr = g.createRadialGradient(-1.2, 2.6, 1.5, -1.2, 2.6, 13.5);
    gr.addColorStop(0, 'rgba(255,226,160,0.10)'); gr.addColorStop(0.6, 'rgba(255,226,160,0.03)'); gr.addColorStop(1, 'rgba(255,226,160,0)');
    g.fillStyle = gr; g.fillRect(MINX, MINZ, SPAN_X, SPAN_Z);
    const vg = g.createLinearGradient(0, MINZ, 0, MINZ + 2.4);
    vg.addColorStop(0, 'rgba(18,24,14,0.34)'); vg.addColorStop(1, 'rgba(18,24,14,0)');
    g.fillStyle = vg; g.fillRect(MINX, MINZ, SPAN_X, 2.4);
  }
  toPix();

  const tex = canvasTexture(TEX_W, TEX_H, () => {}, { clamp: true, anisotropy: 8 });
  tex.image = canvas;
  tex.needsUpdate = true;
  return tex;
}

const pebCols = ['#9b968a', '#857f72', '#b3ab98', '#777268', '#a79d88', '#6f6b61', '#c1b7a0', '#8e887a'];
function drawPebble(g, x, z, rx, rz, rot, fill, alpha) {
  g.save();
  g.fillStyle = 'rgba(20,16,12,' + (0.34 * alpha) + ')';
  g.beginPath(); g.ellipse(x + rx * 0.34, z + rz * 0.55, rx * 1.02, rz * 1.04, rot, 0, TAU); g.fill();
  g.globalAlpha = alpha;
  g.fillStyle = fill; g.beginPath(); g.ellipse(x, z, rx, rz, rot, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,244,218,0.34)';
  g.beginPath(); g.ellipse(x - rx * 0.24, z - rz * 0.32, rx * 0.5, rz * 0.4, rot, 0, TAU); g.fill();
  g.fillStyle = 'rgba(40,32,22,0.28)';
  g.beginPath(); g.ellipse(x + rx * 0.3, z + rz * 0.32, rx * 0.42, rz * 0.32, rot, 0, TAU); g.fill();
  g.restore();
}


// ---------------------------------------------------------------------------------
// 袩褍斜谢懈褔薪褘械 芯斜褢褉褌泻懈 写谢褟 terrain.js.
// ---------------------------------------------------------------------------------
export function createGroundTexture(rocks, stones, anisotropy = 8) {
  const paths = buildPathDefs();
  const pathMask = fillPathMask(paths);
  const tex = paintGroundTexture(paths, pathMask, rocks, stones);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createCutTexture(anisotropy = 4) {
  const tex = canvasTexture(1024, 256, paintCutTexture, { anisotropy });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export const PEBBLE_COLORS = pebCols;
