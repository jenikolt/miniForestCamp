// miniForestCamp · js/props/cabin.js
// Сруб «Тихой заводи»: бревенчатые стены с выпусками, гонтовая крыша, окна, дверь,
// крыльцо, фонарь, труба с дымом, резная вывеска и оленьи рога. Всё процедурное.
import * as THREE from "three";
import { CABIN } from "../core/layout.js";
import {
  canvasTexture, repeatTexture, std, matte, makeRng, clamp, lerp, damp,
  merge, transformed, glowSprite, softSprite, TAU,
} from "../core/kit.js";

// ---- Мини-конструктор: копит геометрию по материалам и склеивает в один Mesh --------
function makeBaker() {
  const buckets = new Map();
  const raw = (key, geo) => { if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push(geo); return geo; };
  const put = (key, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => raw(key, transformed(geo, { x, y, z, rx, ry, rz, sx, sy, sz }));
  return {
    buckets, raw, put,
    box(key, w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return put(key, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz); },
    cyl(key, rt, rb, h, seg, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return put(key, new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, rx, ry, rz); },
    sphere(key, r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 10, segH = 7) { return put(key, new THREE.SphereGeometry(r, seg, segH), x, y, z, 0, 0, 0, sx, sy, sz); },
    cone(key, r, h, seg, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return put(key, new THREE.ConeGeometry(r, h, seg), x, y, z, rx, ry, rz); },
    torus(key, r, tube, seg, tub, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, arc = TAU) { return put(key, new THREE.TorusGeometry(r, tube, seg, tub, arc), x, y, z, rx, ry, rz); },
    build(parent, mats, opts = {}) {
      const out = [];
      for (const [key, geos] of buckets) {
        const mat = mats[key];
        if (!mat) throw new Error("cabin: нет материала для " + key);
        const m = new THREE.Mesh(merge(geos), mat);
        m.name = (opts.prefix || "") + key;
        m.castShadow = opts.cast ?? true;
        m.receiveShadow = opts.receive ?? true;
        parent.add(m); out.push(m);
      }
      buckets.clear();
      return out;
    },
  };
}

// Стержень/ветка/скоба между двумя точками (A → B) с сужением.
function rod(B, key, a, b, r, seg = 7, r2 = null) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = d.length(); if (len < 1e-4) return;
  const g = new THREE.CylinderGeometry(r2 ?? r, r, len, seg, 1, false);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  B.raw(key, g);
}

function rotTex(ctx, rot, rx = 1, ry = 1) {
  const t = repeatTexture(ctx.tex.woodFine, rx, ry);
  t.center.set(0.5, 0.5); t.rotation = rot; t.needsUpdate = true; return t;
}

// ---- Локальные canvas-текстуры ------------------------------------------------------
function paintEnd(g, w, h) {
  g.fillStyle = "#3f2c1e"; g.fillRect(0, 0, w, h);
  const c = w / 2, rng = makeRng(771);
  g.fillStyle = "#d2ae7e"; g.beginPath(); g.arc(c, c, w * 0.46, 0, TAU); g.fill();
  for (let r = w * 0.45; r > 4; r -= rng.range(5, 9)) {
    g.strokeStyle = rng.chance(0.35) ? "rgba(105,70,40,.55)" : "rgba(88,56,30,.34)";
    g.lineWidth = rng.range(1, 2.6); g.beginPath();
    for (let a = 0; a <= TAU + 0.05; a += 0.2) {
      const rr = r * (1 + 0.05 * Math.sin(a * 3 + r * 0.2));
      const px = c + Math.cos(a) * rr, py = c + Math.sin(a) * rr;
      if (a === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath(); g.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const a = rng.range(0, TAU); g.strokeStyle = "rgba(52,32,17,.58)"; g.lineWidth = rng.range(1, 2.6);
    g.beginPath(); g.moveTo(c + Math.cos(a) * w * 0.05, c + Math.sin(a) * w * 0.05);
    g.lineTo(c + Math.cos(a + rng.jitter(0.12)) * w * 0.43, c + Math.sin(a + rng.jitter(0.12)) * w * 0.43); g.stroke();
  }
  g.fillStyle = "rgba(46,29,16,.55)"; g.beginPath(); g.arc(c + rng.jitter(5), c + rng.jitter(5), w * 0.036, 0, TAU); g.fill();
  for (let i = 0; i < 60; i++) { g.fillStyle = rng.chance(0.5) ? "rgba(70,45,25,.24)" : "rgba(245,220,180,.2)"; g.fillRect(rng.range(0, w), rng.range(0, h), rng.range(1, 3), rng.range(1, 4)); }
}

function paintShingle(g, w, h) {
  const rng = makeRng(521);
  const bg = g.createLinearGradient(0, 0, w, 0);
  bg.addColorStop(0, "#b6a790"); bg.addColorStop(0.5, "#d6c8b2"); bg.addColorStop(1, "#a69780");
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 98; i++) {
    const y = rng.range(0, h), x = rng.range(-50, w), L = rng.range(60, 270);
    g.strokeStyle = rng.chance(0.55) ? "rgba(62,47,32,.3)" : "rgba(246,234,212,.3)";
    g.lineWidth = rng.range(0.7, 2.8); g.beginPath(); g.moveTo(x, y);
    g.bezierCurveTo(x + L * 0.3, y + rng.jitter(5), x + L * 0.6, y + rng.jitter(5), x + L, y + rng.jitter(3)); g.stroke();
  }
  for (let i = 0; i < 6; i++) { const x = rng.range(20, w - 110), y = rng.range(10, h - 10), L = rng.range(40, 120); g.strokeStyle = "rgba(45,33,22,.55)"; g.lineWidth = rng.range(1, 2.6); g.beginPath(); g.moveTo(x, y); g.lineTo(x + L, y + rng.jitter(3)); g.stroke(); }
  for (let i = 0; i < 5; i++) { g.fillStyle = "rgba(72,52,34,.42)"; g.beginPath(); g.ellipse(rng.range(20, w - 20), rng.range(20, h - 20), rng.range(3, 8), rng.range(2, 4), 0, 0, TAU); g.fill(); }
  const sh = g.createLinearGradient(0, 0, 0, h); sh.addColorStop(0, "rgba(38,28,18,.42)"); sh.addColorStop(0.12, "rgba(0,0,0,0)"); sh.addColorStop(0.88, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(38,28,18,.42)");
  g.fillStyle = sh; g.fillRect(0, 0, w, h);
}

function paintSign(g, w, h) {
  const rng = makeRng(903);
  const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, "#2e3d30"); bg.addColorStop(0.5, "#253226"); bg.addColorStop(1, "#182218");
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 84; i++) { const y = rng.range(0, h); g.strokeStyle = rng.chance(0.5) ? "rgba(12,18,12,.28)" : "rgba(155,160,110,.12)"; g.lineWidth = rng.range(0.8, 2.4); g.beginPath(); g.moveTo(rng.range(-30, w * 0.5), y); g.bezierCurveTo(w * 0.35, y + rng.jitter(4), w * 0.65, y + rng.jitter(4), w + rng.range(0, 30), y + rng.jitter(3)); g.stroke(); }
  g.strokeStyle = "#c9a45e"; g.lineWidth = 6; g.strokeRect(16, 16, w - 32, h - 32);
  g.strokeStyle = "rgba(201,164,94,.55)"; g.lineWidth = 2; g.strokeRect(28, 28, w - 56, h - 56);
  for (const [x, y] of [[36, 36], [w - 36, 36], [36, h - 36], [w - 36, h - 36]]) { g.fillStyle = "#d8b46b"; g.beginPath(); g.arc(x, y, 6.5, 0, TAU); g.fill(); g.strokeStyle = "rgba(30,32,20,.8)"; g.lineWidth = 2; g.stroke(); }
  g.textAlign = "center"; g.textBaseline = "middle";
  g.font = "bold 100px Georgia, serif";
  g.fillStyle = "rgba(5,10,6,.65)"; g.fillText("ТИХАЯ ЗАВОДЬ", w / 2 + 4, h / 2 + 8);
  const gr = g.createLinearGradient(0, 52, 0, h - 52); gr.addColorStop(0, "#fff3cf"); gr.addColorStop(0.48, "#eed18f"); gr.addColorStop(1, "#c59b55");
  g.fillStyle = gr; g.fillText("ТИХАЯ ЗАВОДЬ", w / 2, h / 2 + 2);
  g.fillStyle = "rgba(255,244,210,.6)"; g.beginPath(); g.arc(w * 0.085, h * 0.5, 4, 0, TAU); g.fill(); g.beginPath(); g.arc(w * 0.915, h * 0.5, 4, 0, TAU); g.fill();
}

function paintCurtain(g, x0, w, top, bottom, dark) {
  g.save(); g.beginPath(); g.moveTo(x0, top); g.lineTo(x0 + w, top);
  g.bezierCurveTo(x0 + w * 1.05, top + (bottom - top) * 0.36, x0 + w * 0.76, top + (bottom - top) * 0.72, x0 + w * 0.92, bottom);
  g.lineTo(x0 + w * 0.08, bottom);
  g.bezierCurveTo(x0 + w * 0.24, top + (bottom - top) * 0.68, x0 - w * 0.02, top + (bottom - top) * 0.32, x0, top);
  g.closePath(); g.clip();
  const gr = g.createLinearGradient(x0, 0, x0 + w, 0);
  if (dark) { gr.addColorStop(0, "#8b623d"); gr.addColorStop(0.35, "#d8b782"); gr.addColorStop(0.7, "#b28c5e"); gr.addColorStop(1, "#6f4a2e"); }
  else { gr.addColorStop(0, "#76512f"); gr.addColorStop(0.35, "#c7a06b"); gr.addColorStop(0.7, "#e6c99a"); gr.addColorStop(1, "#8f6944"); }
  g.fillStyle = gr; g.fillRect(x0 - 12, top, w + 24, bottom - top);
  for (let k = 1; k < 6; k++) { const x = x0 + w * k / 6; g.strokeStyle = "rgba(72,42,22,.3)"; g.lineWidth = rngLine(k); g.beginPath(); g.moveTo(x, top); g.quadraticCurveTo(x + Math.sin(k * 1.7) * 11, (top + bottom) / 2, x + Math.sin(k * 2.1) * 7, bottom); g.stroke(); }
  for (let k = 0; k < 4; k++) { const x = x0 + w * (0.14 + k * 0.25); g.strokeStyle = "rgba(255,238,200,.22)"; g.lineWidth = 3; g.beginPath(); g.moveTo(x, top); g.quadraticCurveTo(x + Math.sin(k * 2.3) * 8, (top + bottom) / 2, x + Math.sin(k * 1.9) * 5, bottom); g.stroke(); }
  g.restore();
}
function rngLine(k) { return 1.6 + (k % 3) * 0.7; }

// Тёплый интерьер: 0 — переднее окно, 1 — боковое окно, 2 — фон открытой двери.
function paintWarmRoom(g, w, h, variant = 0) {
  const rng = makeRng(variant === 1 ? 613 : variant === 2 ? 811 : 509);
  const cx = w * 0.5, cy = h * (variant === 2 ? 0.36 : 0.42);
  const bg = g.createRadialGradient(cx, cy, w * 0.03, cx, cy, w * 0.74);
  bg.addColorStop(0, "#ffe9b8"); bg.addColorStop(0.24, "#f9c679"); bg.addColorStop(0.5, "#d58c48"); bg.addColorStop(0.76, "#85502b"); bg.addColorStop(1, "#322015");
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = "rgba(46,26,13,.62)"; g.fillRect(0, 0, w, h * 0.055);
  for (let y = h * 0.1; y < h; y += h * 0.075) { g.fillStyle = "rgba(70,40,20,.2)"; g.fillRect(0, y, w, 3); g.fillStyle = "rgba(255,228,175,.1)"; g.fillRect(0, y + 3, w, 2); }
  // Маленькое дальнее окошко в глубине комнаты.
  const wx = w * (variant === 1 ? 0.56 : 0.36), wy = h * (variant === 2 ? 0.15 : 0.13), ww = w * 0.24, wh = h * 0.2;
  g.fillStyle = "rgba(58,34,18,.9)"; g.fillRect(wx - 12, wy - 12, ww + 24, wh + 24);
  const wg = g.createLinearGradient(wx, wy, wx, wy + wh); wg.addColorStop(0, "#ffe6ae"); wg.addColorStop(0.5, "#f3b469"); wg.addColorStop(1, "#b56533");
  g.fillStyle = wg; g.fillRect(wx, wy, ww, wh);
  g.strokeStyle = "rgba(60,34,18,.9)"; g.lineWidth = 5; g.beginPath(); g.moveTo(wx + ww / 2, wy); g.lineTo(wx + ww / 2, wy + wh); g.moveTo(wx, wy + wh / 2); g.lineTo(wx + ww, wy + wh / 2); g.stroke();
  g.fillStyle = "rgba(255,248,220,.5)"; g.beginPath(); g.ellipse(wx + ww * 0.28, wy + wh * 0.3, ww * 0.16, wh * 0.13, -0.4, 0, TAU); g.fill();
  // Полка с банками, бутылками и книгами.
  const sy = h * (variant === 1 ? 0.56 : 0.5), sx0 = w * 0.16, sx1 = w * 0.84;
  g.fillStyle = "rgba(44,25,13,.92)"; g.fillRect(sx0, sy, sx1 - sx0, 15); g.fillStyle = "rgba(255,222,160,.25)"; g.fillRect(sx0, sy, sx1 - sx0, 3);
  for (let i = 0; i < 9; i++) {
    const x = sx0 + 18 + i * (sx1 - sx0 - 36) / 8 + rng.jitter(7); const kind = rng.int(0, 3);
    const bw = kind === 1 ? rng.range(13, 20) : rng.range(20, 34), bh = kind === 2 ? rng.range(22, 32) : rng.range(38, 62);
    g.fillStyle = kind === 1 ? "rgba(204,163,82,.92)" : kind === 3 ? "rgba(86,48,43,.92)" : "rgba(47,31,23,.9)";
    if (kind === 1) { g.fillRect(x, sy - bh, bw, bh); g.fillStyle = "rgba(50,30,18,.85)"; g.fillRect(x + 2, sy - bh - 7, bw - 4, 8); }
    else if (kind === 2) { g.beginPath(); g.moveTo(x, sy); g.lineTo(x, sy - bh * 0.55); g.quadraticCurveTo(x + bw / 2, sy - bh * 1.15, x + bw, sy - bh * 0.55); g.lineTo(x + bw, sy); g.closePath(); g.fill(); g.fillStyle = "rgba(255,224,166,.3)"; g.fillRect(x + bw * 0.2, sy - bh * 0.55, 3, bh * 0.45); }
    else { g.fillRect(x, sy - bh, bw, bh); g.fillStyle = "rgba(255,226,170,.32)"; g.fillRect(x + 3, sy - bh + 4, 3, bh - 10); g.fillStyle = "rgba(240,221,185,.55)"; g.fillRect(x + 4, sy - bh * 0.55, bw - 8, 9); }
  }
  // Висящая лампа/пучок трав.
  if (variant !== 1) {
    g.strokeStyle = "rgba(35,21,11,.9)"; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, h * 0.2); g.stroke();
    g.fillStyle = "rgba(42,25,14,.94)"; g.beginPath(); g.moveTo(cx - 35, h * 0.29); g.lineTo(cx - 10, h * 0.2); g.lineTo(cx + 10, h * 0.2); g.lineTo(cx + 35, h * 0.29); g.closePath(); g.fill();
    const lg = g.createRadialGradient(cx, h * 0.3, 2, cx, h * 0.3, w * 0.14); lg.addColorStop(0, "rgba(255,250,215,.98)"); lg.addColorStop(0.25, "rgba(255,220,145,.8)"); lg.addColorStop(1, "rgba(255,170,70,0)"); g.fillStyle = lg; g.fillRect(cx - w * 0.16, h * 0.16, w * 0.32, h * 0.3);
  } else {
    g.strokeStyle = "rgba(48,31,17,.85)"; g.lineWidth = 4; g.beginPath(); g.moveTo(w * 0.78, 0); g.lineTo(w * 0.74, h * 0.16); g.stroke();
    for (let i = 0; i < 5; i++) { g.strokeStyle = i % 2 ? "rgba(136,109,59,.85)" : "rgba(100,82,44,.85)"; g.lineWidth = 5; g.beginPath(); g.moveTo(w * 0.74 + i * 7, h * 0.16); g.lineTo(w * 0.68 + i * 14, h * 0.27); g.stroke(); }
    g.fillStyle = "rgba(151,73,47,.85)"; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(w * 0.74 + i * 9, h * (0.2 + i * 0.017), 5, 10, 0.3, 0, TAU); g.fill(); }
  }
  // Стол у дальней стены с посудой и хлебом.
  const ty = h * 0.8;
  g.fillStyle = "rgba(48,28,15,.94)"; g.fillRect(w * 0.08, ty, w * 0.84, 20); g.fillRect(w * 0.14, ty + 20, 16, h * 0.2); g.fillRect(w * 0.82, ty + 20, 16, h * 0.2);
  g.fillStyle = "rgba(255,223,165,.22)"; g.fillRect(w * 0.08, ty, w * 0.84, 4);
  g.fillStyle = "rgba(52,31,17,.94)"; g.beginPath(); g.ellipse(w * 0.36, ty - 12, 42, 17, 0, 0, Math.PI); g.fill();
  g.fillStyle = "rgba(226,208,171,.88)"; g.beginPath(); g.ellipse(w * 0.36, ty - 13, 36, 12, 0, 0, Math.PI); g.fill();
  g.fillStyle = "rgba(209,167,98,.92)"; g.beginPath(); g.ellipse(w * 0.36, ty - 22, 18, 10, 0, Math.PI, TAU); g.fill();
  g.fillStyle = "rgba(64,39,23,.94)"; g.fillRect(w * 0.58, ty - 44, 30, 44); g.fillStyle = "rgba(232,210,168,.8)"; g.fillRect(w * 0.58, ty - 38, 30, 9); g.beginPath(); g.arc(w * 0.655, ty - 22, 12, 0, TAU); g.fill();
  g.fillStyle = "rgba(199,151,87,.92)"; g.beginPath(); g.ellipse(w * 0.7, ty - 8, 34, 13, 0.1, 0, TAU); g.fill(); g.fillStyle = "rgba(99,61,31,.7)"; g.beginPath(); g.ellipse(w * 0.7, ty - 11, 22, 6, 0.1, 0, TAU); g.fill();
  // Занавески по краям окна.
  paintCurtain(g, 0, w * 0.24, 0, h * (variant === 2 ? 0.8 : 0.85), true);
  paintCurtain(g, w * 0.76, w * 0.24, 0, h * (variant === 2 ? 0.8 : 0.85), false);
  const vg = g.createRadialGradient(cx, cy, w * 0.28, cx, cy, w * 0.76); vg.addColorStop(0, "rgba(22,12,6,0)"); vg.addColorStop(1, "rgba(22,12,6,.72)"); g.fillStyle = vg; g.fillRect(0, 0, w, h);
  // Дождевые капли и блик стекла.
  for (let i = 0; i < 12; i++) { g.fillStyle = "rgba(113,70,39,.18)"; g.beginPath(); g.ellipse(rng.range(w * 0.15, w * 0.85), rng.range(10, h * 0.8), rng.range(1, 3), rng.range(4, 15), 0, 0, TAU); g.fill(); }
  g.strokeStyle = "rgba(255,245,220,.18)"; g.lineWidth = 7; g.beginPath(); g.moveTo(w * 0.12, h * 0.1); g.lineTo(w * 0.48, h * 0.53); g.stroke();
}

function paintRug(g, w, h) {
  const rng = makeRng(119);
  g.fillStyle = "#7f3f30"; g.fillRect(0, 0, w, h);
  const bands = [["#d8c39a", 0.07], ["#3f5648", 0.13], ["#c18d4a", 0.2], ["#e4d3ae", 0.24], ["#7f3f30", 0.3], ["#d8c39a", 0.35], ["#3f5648", 0.65], ["#d8c39a", 0.7], ["#7f3f30", 0.76], ["#c18d4a", 0.8], ["#e4d3ae", 0.87], ["#3f5648", 0.93]];
  for (const [c, f] of bands) { g.fillStyle = c; g.fillRect(0, h * f, w, h * 0.05); }
  for (let i = 0; i < 12; i++) { const x = w * (0.16 + i * 0.062), y = h * 0.5, r = 9; g.fillStyle = i % 2 ? "#e4d3ae" : "#3f5648"; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.fill(); }
  for (let i = 0; i < 500; i++) { g.fillStyle = rng.chance(0.5) ? "rgba(30,18,10,.18)" : "rgba(255,238,205,.18)"; g.fillRect(rng.range(0, w), rng.range(0, h), rng.range(1, 5), 1.5); }
  for (let i = 0; i < 900; i++) { g.fillStyle = rng.chance(0.5) ? "rgba(28,17,10,.12)" : "rgba(255,240,210,.12)"; g.fillRect(rng.range(0, w), rng.range(0, h), 1.5, rng.range(2, 6)); }
  g.strokeStyle = "rgba(40,24,14,.55)"; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8);
}

// ---- Брёвна и конопатка --------------------------------------------------------------
function logX(B, key, x0, x1, y, z, r, cap0 = true, cap1 = true) {
  const len = x1 - x0, cx = (x0 + x1) / 2;
  const geo = new THREE.CylinderGeometry(r * 0.97, r, len, 14, 1, true);
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * len * 0.8);
  B.put(key, geo, cx, y, z, 0, 0, Math.PI / 2);
  if (cap0) B.put("end", new THREE.CircleGeometry(r * 0.97, 14), x0, y, z, 0, -Math.PI / 2);
  if (cap1) B.put("end", new THREE.CircleGeometry(r, 14), x1, y, z, 0, Math.PI / 2);
}
function logZ(B, key, z0, z1, y, x, r, cap0 = true, cap1 = true) {
  const len = z1 - z0, cz = (z0 + z1) / 2;
  const geo = new THREE.CylinderGeometry(r * 0.97, r, len, 14, 1, true);
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * len * 0.8);
  B.put(key, geo, x, y, cz, Math.PI / 2, 0, 0);
  if (cap0) B.put("end", new THREE.CircleGeometry(r, 14, Math.PI / 2), x, y, z0, 0, Math.PI);
  if (cap1) B.put("end", new THREE.CircleGeometry(r * 0.97, 14, Math.PI / 2), x, y, z1);
}
function collar(B, key, axis, x, y, z, r, h = 0.25) {
  const geo = new THREE.CylinderGeometry(r + 0.011, r + 0.014, h, 14, 1, true);
  if (axis === "x") B.put(key, geo, x, y, z, 0, 0, Math.PI / 2); else B.put(key, geo, x, y, z, Math.PI / 2, 0, 0);
}
function chinkBead(B, axis, x0, x1, y, c, r = 0.043) {
  const len = x1 - x0, mid = (x0 + x1) / 2;
  const geo = new THREE.CylinderGeometry(r, r * 0.92, len, 7, 1, true);
  if (axis === "x") B.put("chink", geo, mid, y, c, 0, 0, Math.PI / 2); else B.put("chink", geo, c, y, mid, Math.PI / 2, 0, 0);
}
function cutSegs(a, b, holes) {
  let segs = [[a, b]];
  for (const h of holes) {
    const out = [];
    for (const [u, v] of segs) {
      if (h[1] <= u || h[0] >= v) { out.push([u, v]); continue; }
      if (h[0] > u + 0.02) out.push([u, h[0]]);
      if (h[1] < v - 0.02) out.push([h[1], v]);
    }
    segs = out;
  }
  return segs;
}

export function buildCabin(ctx) {
  const group = new THREE.Group(); group.name = "cabin";
  const S = ctx.state || {};
  const rng = makeRng(1947);
  const B = makeBaker();

  // ===== Текстуры и материалы =======================================================
  const endTex = canvasTexture(128, 128, paintEnd);
  const shingleTex = canvasTexture(256, 256, paintShingle);
  const signTex = canvasTexture(1024, 256, paintSign);
  const frontWinTex = canvasTexture(512, 512, (c, w, h) => paintWarmRoom(c, w, h, 0), { clamp: true });
  const sideWinTex = canvasTexture(512, 512, (c, w, h) => paintWarmRoom(c, w, h, 1), { clamp: true });
  const roomTex = canvasTexture(512, 704, (c, w, h) => paintWarmRoom(c, w, h, 2), { clamp: true });
  const rugTex = canvasTexture(512, 256, paintRug, { clamp: true });
  const woodV = ctx.tex.woodFine, woodH = rotTex(ctx, Math.PI / 2);
  const gm = (c, map = woodV, rough = 0.85, extra = {}) => std({ map, color: c, roughness: rough, ...extra });
  const logA = gm(0xf0cf9f, woodV, 0.88), logB = gm(0xe2bc8b, woodV, 0.88), logC = gm(0xfbe0b8, woodV, 0.86);
  const matEnd = std({ map: endTex, color: 0xffefd0, roughness: 0.9 });
  const matNotch = gm(0x92704d, woodV, 0.94), matChink = matte(0xc9b58e, { roughness: 1 });
  const trimH = gm(0xedc999, woodH, 0.82), trimV = gm(0xedc999, woodV, 0.82);
  const trimPaleH = matte(0xe5d0aa, { roughness: 0.82 }), trimPaleV = matte(0xe3cca5, { roughness: 0.82 });
  const darkH = gm(0xab8357, woodH, 0.88), darkV = gm(0xa57d53, woodV, 0.88);
  const deckH = gm(0xdab383, woodH, 0.86), deckAlt = gm(0xc79d6d, woodH, 0.88), deckDark = gm(0x9c7650, woodH, 0.9);
  const roofWood = gm(0xb08a5c, woodH, 0.9), roofDark = gm(0x8b6945, woodH, 0.92);
  const shA = std({ map: shingleTex, color: 0xbca88f, roughness: 0.94 }), shB = std({ map: shingleTex, color: 0xa4907a, roughness: 0.95 });
  const shC = std({ map: shingleTex, color: 0xcdb99d, roughness: 0.93 }), shD = std({ map: shingleTex, color: 0x8d7d69, roughness: 0.96 });
  const shutter = matte(0x4c614b, { roughness: 0.82 }), shutterHi = matte(0x657d61, { roughness: 0.82 });
  const accent = matte(0xcba25f, { roughness: 0.64, metalness: 0.12 }), accentDark = matte(0x87673d, { roughness: 0.8 });
  const leafA = matte(0x3b5a36, { roughness: 0.92 }), leafB = matte(0x557545, { roughness: 0.92 }), leafC = matte(0x718b4f, { roughness: 0.92 });
  const soil = matte(0x3d2c1d, { roughness: 1 });
  const flower = (c) => matte(c, { roughness: 0.72 });
  const flRed = flower(0xbd4637), flOrange = flower(0xdc8734), flYellow = flower(0xe6c24b), flCream = flower(0xf1e3c7), flBlue = flower(0x6c87ad), flPink = flower(0xd89a90), flCore = flower(0xe4b242);
  const straw = matte(0xc3a15e, { roughness: 1 }), strawDark = matte(0x987743, { roughness: 1 }), twine = matte(0xba9c6d, { roughness: 1 });
  const antlerMat = std({ color: 0xdcc7a1, roughness: 0.72 }), antlerDark = std({ color: 0x8e7857, roughness: 0.82 });
  const mossA = matte(0x566a3c, { roughness: 1 }), mossB = matte(0x738451, { roughness: 1 });
  const birdBody = matte(0xe1cfa7, { roughness: 0.86 }), birdRoof = matte(0x4e644c, { roughness: 0.84 }), holeMat = matte(0x17130f, { roughness: 1 });
  const iron = ctx.materials.iron, ironRough = ctx.materials.ironRough, brass = ctx.materials.brass, copper = ctx.materials.copper;
  const stoneA = ctx.materials.stone, stoneB = ctx.materials.stoneDark, stoneC = ctx.materials.stoneWarm, stoneD = ctx.materials.stoneLight, mortar = matte(0x514a40, { roughness: 1 });
  const winFrontMat = new THREE.MeshStandardMaterial({ map: frontWinTex, emissiveMap: frontWinTex, emissive: new THREE.Color(0xffb466), emissiveIntensity: 1.1, color: 0xcdbba4, roughness: 0.62 });
  const winSideMat = new THREE.MeshStandardMaterial({ map: sideWinTex, emissiveMap: sideWinTex, emissive: new THREE.Color(0xffb466), emissiveIntensity: 1.1, color: 0xcdbba4, roughness: 0.62 });
  const backdropMat = new THREE.MeshStandardMaterial({ map: roomTex, emissiveMap: roomTex, emissive: new THREE.Color(0xffb666), emissiveIntensity: 1.25, color: 0xc9b59d, roughness: 0.66 });
  const mats = {
    logA, logB, logC, end: matEnd, notch: matNotch, chink: matChink, trimH, trimV, trimPaleH, trimPaleV, darkH, darkV,
    deckH, deckAlt, deckDark, roofWood, roofDark, shA, shB, shC, shD, shutter, shutterHi, accent, accentDark,
    iron, ironRough, brass, copper, stoneA, stoneB, stoneC, stoneD, mortar, mossA, mossB,
    leafA, leafB, leafC, soil, flRed, flOrange, flYellow, flCream, flBlue, flPink, flCore,
    straw, strawDark, twine, antlerMat, antlerDark, birdBody, birdRoof, holeMat,
  };

  // ===== Бутовый цоколь ===============================================================
  const FRONT_Z = -0.375, BACK_Z = -4.125, LEFT_X = -5.525, RIGHT_X = -0.275, LR = 0.125, ROW0 = 0.58, RSTEP = 0.265;
  B.box("mortar", 5.6, 0.38, 4.02, CABIN.cx, 0.18, CABIN.cz);
  // Подкладной брус обходит проём: чистый пол за порогом не утоплен в цоколе.
  for (const [a, b] of [[-5.67, -4.1], [-3.06, -0.13]]) B.box("darkH", b - a, 0.115, 0.29, (a + b) / 2, 0.42, FRONT_Z);
  B.box("darkH", 5.54, 0.115, 0.29, CABIN.cx, 0.42, BACK_Z);
  for (const x of [LEFT_X, RIGHT_X]) B.box("darkV", 0.26, 0.25, 3.78, x, 0.49, CABIN.cz);
  const stoneKeys = ["stoneA", "stoneB", "stoneC", "stoneD", "stoneA", "stoneB"];
  for (let c = 0; c < 3; c++) {
    const y = 0.075 + c * 0.137, hh = 0.132 + (c % 2) * 0.012;
    for (const [xa, xb, z] of [[-5.74, -4.15, -0.23], [-2.99, -0.03, -0.23], [-5.74, -0.03, -4.27]]) {
      let x = xa;
      while (x < xb - 0.05) {
        const w = Math.min(rng.range(0.2, 0.39), xb - x); if (w < 0.08) break;
        B.box(stoneKeys[rng.int(0, 5)], w - 0.012, hh, rng.range(0.1, 0.14), x + w / 2, y + rng.jitter(0.006), z + rng.jitter(0.01), rng.jitter(0.02), rng.jitter(0.03), rng.jitter(0.022));
        x += w;
      }
    }
    for (const [sx, xface] of [[-1, -5.67], [1, -0.1]]) {
      let z = -4.28;
      while (z < -0.3) {
        const w = Math.min(rng.range(0.22, 0.42), -0.3 - z); if (w < 0.08) break;
        B.box(stoneKeys[rng.int(0, 5)], rng.range(0.1, 0.13), hh, w - 0.012, xface + sx * rng.jitter(0.008), y + rng.jitter(0.006), z + w / 2, rng.jitter(0.02), rng.jitter(0.03), rng.jitter(0.022));
        z += w;
      }
    }
  }
  B.box("darkH", 1.18, 0.1, 0.26, -3.58, 0.3, -0.2);

  // ===== Бревенчатые стены: венцы, выпуски, чаши, конопатка ========================
  const rowR = (i) => LR * (i === 0 ? 1.06 : 1 + ((i % 3) - 1) * 0.018);
  for (let i = 0; i < 8; i++) {
    const y = ROW0 + i * RSTEP, rr = rowR(i), key = i % 5 === 3 ? "logC" : (i % 2 ? "logB" : "logA");
    const holes = [];
    if (y + rr * 0.82 > 0.34 && y - rr * 0.82 < 2.22) holes.push([-4.12, -3.04]);
    if (y > 1 && y < 2) holes.push([CABIN.frontWindowX - 0.59, CABIN.frontWindowX + 0.59]);
    const segs = cutSegs(-5.99, 0.19, holes);
    for (let k = 0; k < segs.length; k++) logX(B, key, segs[k][0], segs[k][1], y, FRONT_Z, rr, k === 0, k === segs.length - 1);
    logX(B, i % 2 ? "logA" : "logB", -5.99, 0.19, y, BACK_Z, rr, true, true);
    for (const xc of [LEFT_X, RIGHT_X]) { collar(B, "notch", "x", xc, y, FRONT_Z, rr); collar(B, "notch", "x", xc, y, BACK_Z, rr); }
  }
  for (let i = 0; i < 8; i++) {
    const y = ROW0 + RSTEP * (i + 0.5), rr = LR * (1 + ((i % 3) - 1) * 0.018), key = i % 5 === 2 ? "logC" : (i % 2 ? "logB" : "logA");
    logZ(B, i % 2 ? "logA" : "logB", -4.59, 0.09, y, LEFT_X, rr, true, true);
    const holes = [];
    if (y > 0.9 && y < 2.1) holes.push([CABIN.sideWindowZ - 0.49, CABIN.sideWindowZ + 0.49]);
    const segs = cutSegs(-4.59, 0.09, holes);
    for (let k = 0; k < segs.length; k++) logZ(B, key, segs[k][0], segs[k][1], y, RIGHT_X, rr, k === 0, k === segs.length - 1);
    for (const zc of [FRONT_Z, BACK_Z]) { collar(B, "notch", "z", LEFT_X, y, zc, rr); collar(B, "notch", "z", RIGHT_X, y, zc, rr); }
  }
  for (let k = 0; k < 7; k++) {
    const y = ROW0 + (k + 0.5) * RSTEP;
    const holes = [];
    if (y > 0.42 && y < 2.24) holes.push([-4.1, -3.06]);
    if (y > 1 && y < 2) holes.push([CABIN.frontWindowX - 0.59, CABIN.frontWindowX + 0.59]);
    for (const [u, v] of cutSegs(-5.94, 0.14, holes)) chinkBead(B, "x", u, v, y, FRONT_Z + 0.055);
    chinkBead(B, "x", -5.94, 0.14, y, BACK_Z - 0.055);
    const sy = y + RSTEP / 2;
    chinkBead(B, "z", -4.54, 0.04, sy, LEFT_X - 0.055);
    const slot = sy > 0.9 && sy < 2.1 ? [[CABIN.sideWindowZ - 0.49, CABIN.sideWindowZ + 0.49]] : [];
    for (const [u, v] of cutSegs(-4.54, 0.04, slot)) chinkBead(B, "z", u, v, sy, RIGHT_X + 0.055);
  }
  for (const [y, h] of [[0.92, 0.22], [2.095, 0.19]]) B.box("darkH", 0.235, h, 1, RIGHT_X, y, CABIN.sideWindowZ);
  for (const x of [LEFT_X, RIGHT_X]) B.box("darkV", 0.245, 0.31, 4.02, x, 2.8, CABIN.cz);
  const mossSpots = [[-5.86, 0.51, -0.265, 0.11], [-5.38, 0.47, -0.25, 0.08], [-4.5, 0.49, -0.24, 0.1], [-2.86, 0.47, -0.24, 0.09], [-2.2, 0.48, -0.24, 0.07], [-0.75, 0.5, -0.24, 0.1], [-0.18, 0.42, -0.17, 0.12], [-0.115, 0.47, -0.9, 0.1], [-0.105, 0.45, -1.7, 0.12], [-0.115, 0.5, -2.8, 0.09], [-0.105, 0.46, -3.7, 0.11], [-5.69, 0.47, -1.0, 0.1], [-5.68, 0.5, -2.2, 0.09], [-5.64, 0.39, -0.18, 0.1]];
  for (const [x, y, z, r] of mossSpots) { B.sphere(rng.chance(0.5) ? "mossA" : "mossB", r, x, y, z, 1.2, 0.55, 1, 8, 5); if (rng.chance(0.6)) B.sphere("mossB", r * 0.55, x + rng.jitter(r), y - 0.02, z + 0.02, 1.1, 0.6, 1, 7, 4); }

  // ===== Двускатная гонтовая крыша ===================================================
  const roofAngle = Math.atan2(1.6, 3.3), roofSlope = Math.hypot(3.3, 1.6);
  const roofMidZ = -2.22, roofDepth = 5.32;
  const roofMats = { roofWood, roofDark, shA, shB, shC, shD, trimH, accent, accentDark };
  for (const side of [-1, 1]) buildRoofPlane(group, roofMats, side, { x: CABIN.ridgeX, y: CABIN.ridgeY, z: roofMidZ, angle: roofAngle, slope: roofSlope, depth: roofDepth, courses: 10, seed: side < 0 ? 311 : 577, name: side < 0 ? "roofLeft" : "roofRight" });
  B.cyl("roofDark", 0.088, 0.096, 5.36, 12, -2.9, 4.395, -2.22, Math.PI / 2, 0, 0);
  for (let k = 0; k < 12; k++) B.box(k % 3 === 1 ? "shD" : "roofDark", 0.27, 0.034, roofDepth / 12 - 0.003, CABIN.ridgeX, 4.487, roofMidZ + (k - 5.5) * roofDepth / 12);
  const vane = buildVane(B, mats); group.add(vane);
  for (const z of [-3.85, -2.55, -1.25, 0.02]) { B.box("copper", 0.27, 0.018, 0.065, -2.9, 4.512, z); B.box("copper", 0.02, 0.17, 0.065, -3.025, 4.43, z); B.box("copper", 0.02, 0.17, 0.065, -2.775, 4.43, z); }
  // Мох на дранке.
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1, d = rng.range(0.55, 3.35), z = rng.range(-2.35, 0.42), s = rng.range(0.1, 0.23);
    B.put(i % 3 ? "mossB" : "mossA", new THREE.SphereGeometry(1, 8, 5), -2.9 + side * d * Math.cos(roofAngle), 4.34 - d * Math.sin(roofAngle), z, 0, 0, -side * roofAngle, s * 1.35, s * 0.3, s);
    if (i % 2 === 0) B.put("mossA", new THREE.SphereGeometry(1, 7, 4), -2.9 + side * (d + 0.08) * Math.cos(roofAngle), 4.34 - (d + 0.08) * Math.sin(roofAngle), z + 0.07, 0, 0, -side * roofAngle, s * 0.65, s * 0.24, s * 0.55);
  }
  // Резной конёк и площадка для рогов.
  B.box("roofDark", 0.13, 0.28, 0.13, -2.9, 4.56, 0.31);
  B.sphere("accentDark", 0.07, -2.9, 4.69, 0.31, 1, 1, 1, 10, 7);
  B.cyl("accentDark", 0.14, 0.17, 0.055, 12, -2.9, 4.37, 0.37, Math.PI / 2, 0, 0);
  B.torus("accent", 0.145, 0.018, 8, 20, -2.9, 4.37, 0.402, 0, 0, 0);
  addAntlers(B, rng);

  // ===== Фронтон, резная вывеска и солнечная розетка ================================
  const gable = new THREE.Shape();
  gable.moveTo(-2.75, 2.68); gable.lineTo(2.75, 2.68); gable.lineTo(2.75, 2.89);
  gable.lineTo(0, 4.22); gable.lineTo(-2.75, 2.89); gable.closePath();
  for (const side of [-1, 1]) {
    const z = side > 0 ? FRONT_Z : BACK_Z;
    B.put("roofDark", new THREE.ExtrudeGeometry(gable, { depth: 0.16, bevelEnabled: false }), CABIN.cx, 0, z - 0.08);
    for (let i = -9; i <= 9; i++) {
      const dx = i * 0.288, h = 1.51 - Math.abs(dx) * Math.tan(roofAngle);
      B.box(i % 3 ? "darkV" : "roofWood", 0.28, h, 0.072, CABIN.cx + dx, 2.68 + h / 2, z + side * 0.11);
    }
    B.box("darkH", 5.54, 0.21, 0.26, CABIN.cx, 2.62, z);
    B.box("roofWood", 5.54, 0.09, 0.08, CABIN.cx, 2.67, z + side * 0.142);
  }
  // Вывеска «ТИХАЯ ЗАВОДЬ».
  for (const x of [-3.98, -1.82]) B.box("darkH", 0.075, 0.09, 0.5, x, 3.61, -0.03);
  B.box("roofDark", 2.58, 0.68, 0.075, -2.9, 3.18, 0.19);
  B.box("trimH", 2.68, 0.055, 0.09, -2.9, 3.515, 0.225); B.box("trimH", 2.68, 0.055, 0.09, -2.9, 2.845, 0.225);
  B.box("trimV", 0.055, 0.7, 0.09, -4.23, 3.18, 0.225); B.box("trimV", 0.055, 0.7, 0.09, -1.57, 3.18, 0.225);
  for (const [x, y] of [[-4.19, 3.52], [-1.61, 3.52], [-4.19, 2.84], [-1.61, 2.84]]) B.sphere("brass", 0.028, x, y, 0.277, 1, 1, 0.7, 8, 6);
  for (const x of [-3.98, -1.82]) { rod(B, "iron", [x, 3.62, 0.2], [x, 3.5, 0.195], 0.018, 6); B.sphere("iron", 0.034, x, 3.62, 0.2, 1, 1, 0.7, 8, 5); B.torus("iron", 0.034, 0.009, 6, 12, x, 3.555, 0.198, 0, 0, 0); B.sphere("brass", 0.02, x, 3.515, 0.255, 1, 1, 0.8, 7, 5); }
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: new THREE.Color(0xffe3ac), emissiveIntensity: 0.2, roughness: 0.74 });
  const signFace = new THREE.Mesh(new THREE.PlaneGeometry(2.42, 0.61), signMat); signFace.name = "signТихаяЗаводь"; signFace.position.set(-2.9, 3.18, 0.231); group.add(signFace);
  // Резная солнечная розетка над вывеской.
  B.cyl("trimH", 0.22, 0.22, 0.06, 18, -2.9, 3.86, -0.17, Math.PI / 2, 0, 0);
  B.torus("trimH", 0.225, 0.042, 8, 22, -2.9, 3.86, -0.135);
  for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; B.box(k % 2 ? "accent" : "trimPaleH", 0.058, 0.15, 0.045, -2.9 + Math.cos(a) * 0.074, 3.86 + Math.sin(a) * 0.074, -0.132, 0, 0, a - Math.PI / 2); }
  B.sphere("accent", 0.066, -2.9, 3.86, -0.112, 1, 1, 0.65, 10, 7);

  // ===== Окна и цветочные ящики ====================================================
  const winMats = { trimH, trimV, trimPaleH, trimPaleV, darkH, darkV, accent, accentDark, iron, brass, roofWood, shutter, shutterHi };
  const frontWin = buildWindowAssembly(winMats, winFrontMat, "frontWindow"); frontWin.position.set(CABIN.frontWindowX, 0, CABIN.frontZ); group.add(frontWin);
  const sideWin = buildWindowAssembly(winMats, winSideMat, "sideWindow"); sideWin.position.set(CABIN.rightX, 0, CABIN.sideWindowZ); sideWin.rotation.y = Math.PI / 2; sideWin.scale.x = 0.83; group.add(sideWin);
  addPlanter(B, rng, frontWin);
  addPlanter(B, rng, sideWin);

  // ===== Дверной проём, наличник, порог и тёплый интерьер ============================
  for (const x of [-4.12, -3.04]) B.box("trimV", 0.12, 1.98, 0.408, x, 1.29, -0.3);
  B.box("trimH", 1.56, 0.16, 0.155, -3.58, 2.275, -0.168); B.box("trimH", 1.34, 0.075, 0.175, -3.58, 2.39, -0.172); B.box("trimH", 0.86, 0.07, 0.125, -3.58, 2.452, -0.155);
  for (const x of [-4.055, -3.105]) B.box("trimPaleV", 0.048, 1.83, 0.036, x, 1.3, -0.19);
  for (const y of [0.725, 1.865]) B.box("iron", 0.12, 0.058, 0.064, -4.11, y, -0.076);
  B.box("trimPaleH", 0.98, 0.034, 0.036, -3.58, 2.198, -0.082);
  for (const x of [-4.235, -2.925]) { B.cyl("accentDark", 0.062, 0.062, 0.035, 12, x, 2.29, -0.084, Math.PI / 2, 0, 0); B.sphere("accent", 0.034, x, 2.29, -0.06, 1, 1, 0.7, 8, 6); }
  for (const x of [-4.21, -2.95]) B.sphere("trimH", 0.052, x, 0.43, -0.105, 1, 1.15, 0.85, 8, 6);
  B.box("darkH", 1.14, 0.078, 0.34, -3.58, 0.343, -0.145); B.box("trimPaleH", 1.0, 0.02, 0.22, -3.58, 0.39, -0.115);
  B.box("iron", 0.96, 0.016, 0.03, -3.58, 0.385, 0.022);
  // --- Интерьер за дверью (виден при открытой двери).
  const innerShellMat = new THREE.MeshStandardMaterial({ color: 0x4b3220, roughness: 0.9, emissive: new THREE.Color(0x4b2a14), emissiveIntensity: 0.4 });
  const innerWood = std({ color: 0x3b2818, roughness: 0.84, emissive: new THREE.Color(0x2b170b), emissiveIntensity: 0.46 });
  const innerCeramic = std({ color: 0xe7d5b3, roughness: 0.55, emissive: new THREE.Color(0x6f4c29), emissiveIntensity: 0.36 });
  const innerCloth = std({ color: 0xd4bf96, roughness: 0.92, emissive: new THREE.Color(0x5a4225), emissiveIntensity: 0.32 });
  const innerCopper = std({ color: 0xb37b45, roughness: 0.45, metalness: 0.45, emissive: new THREE.Color(0x4c2b12), emissiveIntensity: 0.32 });
  const innerGlass = std({ color: 0xc9863e, roughness: 0.22, metalness: 0.1, emissive: new THREE.Color(0x9a5a2a), emissiveIntensity: 0.42 });
  const innerBulbMat = new THREE.MeshStandardMaterial({ color: 0xfff0c8, emissive: new THREE.Color(0xffc06a), emissiveIntensity: 2.4, roughness: 0.35 });
  const ig = new THREE.Group(); ig.name = "cabinInterior"; group.add(ig); const IB = makeBaker();
  const backPlate = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.98), backdropMat); backPlate.position.set(-3.58, 1.25, -1.24); ig.add(backPlate);
  IB.box("innerShell", 0.05, 2.02, 1.08, -4.13, 1.27, -0.74); IB.box("innerShell", 0.05, 2.02, 1.08, -3.03, 1.27, -0.74); IB.box("innerShell", 1.16, 0.05, 1.1, -3.58, 2.24, -0.74);
  IB.box("innerWood", 1.16, 0.04, 1.08, -3.58, 0.372, -0.74);
  for (let k = 0; k < 5; k++) IB.box("innerWood", 1.12, 0.012, 0.016, -3.58, 0.396, -0.38 - k * 0.21);
  // Тёплая обшивка левой стены — именно она видна в проём с ракурса «Домик».
  for (let k = 0; k < 5; k++) IB.box(k % 2 ? "innerWood" : "innerCloth", 0.028, 0.245, 1.0, -4.087, 0.52 + k * 0.275, -0.74);
  IB.box("innerWood", 0.036, 0.085, 1.02, -4.074, 0.98, -0.74);
  // Столик у левой стены: столешница, ножки, половичок и посуда.
  IB.box("innerWood", 0.54, 0.055, 0.34, -3.84, 1.02, -0.74); IB.box("innerCloth", 0.24, 0.014, 0.36, -3.82, 1.055, -0.74);
  for (const [x, z] of [[-4.07, -0.9], [-3.61, -0.9], [-4.07, -0.59], [-3.61, -0.59]]) IB.box("innerWood", 0.046, 0.61, 0.046, x, 0.705, z);
  IB.box("innerWood", 0.46, 0.07, 0.03, -3.84, 0.955, -0.91);
  IB.cyl("innerCeramic", 0.08, 0.05, 0.06, 12, -3.98, 1.08, -0.76); IB.sphere("innerCeramic", 0.052, -3.98, 1.115, -0.76, 1, 0.45, 1, 10, 6);
  IB.sphere("innerCopper", 0.078, -3.82, 1.11, -0.72, 1, 0.82, 1, 12, 8); IB.cyl("innerCopper", 0.033, 0.048, 0.035, 10, -3.82, 1.18, -0.72); IB.sphere("innerCopper", 0.025, -3.82, 1.21, -0.72, 1, 1, 1, 8, 5);
  rod(IB, "innerCopper", [-3.76, 1.1, -0.72], [-3.68, 1.155, -0.70], 0.021, 6, 0.014); IB.torus("innerCopper", 0.05, 0.012, 6, 14, -3.68, 1.11, -0.72, 0, 0, 0.3);
  for (const x of [-4.04, -3.66]) { IB.cyl("innerCeramic", 0.04, 0.034, 0.08, 10, x, 1.085, -0.64); IB.torus("innerCeramic", 0.027, 0.01, 6, 12, x + 0.046, 1.085, -0.64); }
  // Полка на левой стене с банками, бутылками и мисками.
  IB.box("innerWood", 0.16, 0.045, 0.62, -4.02, 1.58, -0.74); for (const z of [-0.98, -0.5]) IB.box("innerWood", 0.05, 0.175, 0.13, -4.06, 1.47, z);
  for (let k = 0; k < 5; k++) { const z = -1.0 + k * 0.12; if (k % 2) IB.cyl("innerGlass", 0.04, 0.05, 0.2 - (k % 3) * 0.025, 10, -4.01, 1.7 - (k % 3) * 0.012, z); else IB.box("innerCeramic", 0.09, 0.19 - (k % 3) * 0.028, 0.075, -4.01, 1.69 - (k % 3) * 0.014, z); IB.box("innerCopper", 0.082, 0.02, 0.07, -4.008, 1.795 - (k % 3) * 0.022, z); }
  // Подвесная лампа над столом — тёплый центр интерьера.
  rod(IB, "innerWood", [-3.78, 2.21, -0.66], [-3.78, 1.94, -0.66], 0.012, 6); IB.cyl("innerCopper", 0.035, 0.155, 0.13, 12, -3.78, 1.9, -0.66); IB.sphere("innerBulb", 0.062, -3.78, 1.83, -0.66, 1, 1.3, 1, 10, 7);
  IB.build(ig, { innerShell: innerShellMat, innerWood, innerCeramic, innerCloth, innerCopper, innerGlass, innerBulb: innerBulbMat }, { prefix: "int_" });
  const innerGlow = glowSprite(ig, ctx.tex.glow, { x: -3.78, y: 1.84, z: -0.57, scale: 0.62, color: 0xffb45c, opacity: 0.5, renderOrder: 4 });
  const spillTex = canvasTexture(128, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); gr.addColorStop(0, "rgba(255,255,255,.95)"); gr.addColorStop(0.45, "rgba(255,235,200,.5)"); gr.addColorStop(1, "rgba(255,200,120,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, { clamp: true });
  const spillMat = new THREE.MeshBasicMaterial({ map: spillTex, color: 0xffb15e, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.55), spillMat); spill.name = "doorLightSpill"; spill.rotation.x = -Math.PI / 2; spill.position.set(-3.5, 0.325, 0.68); spill.renderOrder = 2; group.add(spill);
  // Ось вращения проходит через штыри наружных петель, а не через край доски.
  const doorPivot = buildDoorLeaf(ctx, { iron, brass, accent }); doorPivot.name = "doorPivot"; doorPivot.position.set(-4.058, 0.405, -0.047); group.add(doorPivot);

  // ===== Крыльцо: бутовые тумбы, обвязка, настил и лестница =========================
  const { porchLeftX: x0, porchRightX: x1, frontZ: z0, porchFrontZ: z1, porchDeckY: dy } = CABIN;
  const dx = x1 - x0, dz = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  for (const x of [x0 + 0.13, -4.52, -3.06, -1.68, x1 - 0.13]) {
    for (const z of [z0 + 0.16, cz, z1 - 0.14]) {
      B.box("stoneB", 0.27, 0.095, 0.24, x, 0.028, z);
      B.box("stoneC", 0.227, 0.081, 0.208, x, 0.111, z);
    }
    B.box("deckDark", 0.145, 0.09, dz - 0.14, x, 0.19, cz);
  }
  for (const z of [z0 + 0.052, z1 - 0.052]) B.box("trimH", dx - 0.05, 0.125, 0.065, cx, 0.173, z);
  for (const x of [x0 + 0.052, x1 - 0.052]) B.box("trimV", 0.065, 0.125, dz - 0.16, x, 0.173, cz);
  for (let i = 0; i < 13; i++) {
    const z = z0 + (i + 0.5) * dz / 13;
    B.box(i % 4 === 1 ? "deckAlt" : i % 5 === 3 ? "deckDark" : "deckH", dx + rng.jitter(0.012), 0.068, dz / 13 - 0.006, cx, dy - 0.034, z);
    for (const x of [x0 + 0.13, x1 - 0.13]) B.cyl("ironRough", 0.009, 0.009, 0.004, 6, x, dy, z);
  }
  const step = (CABIN.stepsZ1 - z1) / 3, stairX = (CABIN.stepsX0 + CABIN.stepsX1) / 2;
  for (let k = 0; k < 3; k++) {
    const z = z1 + (k + 0.5) * step, top = dy * (3 - k) / 4;
    B.box("darkH", 1.21, top - 0.035, step, stairX, (top - 0.055) / 2, z);
    B.box(k === 1 ? "deckAlt" : "trimH", 1.26, 0.052, step + 0.016, stairX, top - 0.026, z + 0.008);
    B.cyl("trimH", 0.026, 0.026, 1.26, 8, stairX, top - 0.026, z + step / 2 + 0.012, 0, 0, Math.PI / 2);
    for (const x of [-2.88, -1.86]) B.box("ironRough", 0.018, 0.004, step - 0.06, x, top, z);
  }
  // Перила: передняя левая секция, короткая правая и боковая.
  for (const [x, w] of [[-4.5, 2.8], [-1.37, 0.58]]) { B.box("trimH", w, 0.08, 0.1, x, 1.17, 1.84); B.box("trimPaleH", w - 0.04, 0.018, 0.072, x, 1.215, 1.84); B.box("darkH", w, 0.06, 0.062, x, 0.475, 1.84); }
  B.box("trimH", 0.1, 0.08, 1.82, -5.895, 1.17, 0.94); B.box("trimPaleH", 0.072, 0.018, 1.78, -5.895, 1.215, 0.94); B.box("darkH", 0.062, 0.06, 1.82, -5.895, 0.475, 0.94);
  const spindle = (x, z) => { B.box("trimPaleV", 0.055, 0.09, 0.055, x, 0.535, z); B.cyl("trimH", 0.021, 0.027, 0.51, 8, x, 0.83, z); B.sphere("trimPaleV", 0.036, x, 0.86, z, 1, 1.25, 1, 8, 5); B.box("trimPaleV", 0.055, 0.08, 0.055, x, 1.1, z); };
  for (let x = -5.78; x < -3.14; x += 0.16) spindle(x + rng.jitter(0.012), 1.84);
  for (const x of [-1.55, -1.39, -1.23]) spindle(x, 1.84);
  for (let z = 0.25; z < 1.75; z += 0.168) spindle(-5.895, z);
  for (const [x, z, h] of [[-3.06, 1.84, 0.98], [-1.68, 1.84, 0.98], [-5.895, 0.1, 0.94]]) { B.box("trimH", 0.16, 0.1, 0.16, x, 0.35, z); B.box("trimV", 0.11, h, 0.11, x, 0.3 + h / 2, z); B.box("trimPaleH", 0.165, 0.045, 0.165, x, 0.3 + h + 0.022, z); B.cyl("trimH", 0.045, 0.06, 0.08, 10, x, 0.3 + h + 0.08, z); B.sphere("accentDark", 0.052, x, 0.3 + h + 0.135, z, 1, 1.1, 1, 10, 7); }
  // Столбы навеса, балка и подкосы.
  for (const px of [-5.94, -1.08]) { B.box("trimH", 0.21, 0.11, 0.21, px, 0.355, 1.83); B.box("trimV", 0.135, 1.66, 0.135, px, 1.23, 1.83); B.box("trimH", 0.2, 0.08, 0.2, px, 2.08, 1.83); B.box("trimPaleV", 0.038, 1.48, 0.018, px, 1.22, 1.902); }
  B.box("roofDark", 5.2, 0.14, 0.145, -3.51, 2.18, 1.83); B.box("trimH", 5.26, 0.04, 0.18, -3.51, 2.255, 1.83);
  B.box("roofDark", 5.18, 0.115, 0.18, -3.51, 2.505, -0.2);
  rod(B, "trimH", [-5.94, 1.5, 1.84], [-5.46, 2.15, 1.84], 0.052, 6, 0.042); rod(B, "trimH", [-1.08, 1.5, 1.84], [-1.56, 2.15, 1.84], 0.052, 6, 0.042);
  for (const px of [-6.11, -0.91]) { B.sphere("accentDark", 0.058, px, 2.19, 1.83, 1, 1, 1, 9, 6); B.box("trimH", 0.07, 0.11, 0.07, px, 2.085, 1.83); B.sphere("accent", 0.032, px, 2.035, 1.83, 1, 1, 1, 8, 5); }
  const canopy = buildLeanRoof(roofMats, { x0: -6.08, x1: -0.9, z0: -0.22, z1: 2.1, y0: 2.67, drop: 0.25, courses: 6, seed: 741, name: "porchCanopy" }); group.add(canopy);
  // Половик с бахромой и веник у двери.
  const rugMat = new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.97 });
  const rug = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.012, 0.6), rugMat); rug.name = "doorMat"; rug.position.set(-3.58, dy + 0.006, 0.66); rug.receiveShadow = true; group.add(rug);
  for (const sx of [-4.066, -3.094]) for (let k = 0; k < 10; k++) B.box("chink", 0.04, 0.008, 0.014, sx, dy + 0.004, 0.4 + k * 0.057, 0, rng.jitter(0.25), 0);
  rod(B, "trimH", [-2.74, 1.68, -0.235], [-2.86, 0.55, 0.08], 0.021, 8);
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; B.cone(k % 2 ? "strawDark" : "straw", 0.038, 0.33, 6, -2.86 + Math.cos(a) * 0.045, 0.466, 0.075 + Math.sin(a) * 0.036, -0.12 - Math.sin(a) * 0.15, 0, Math.cos(a) * 0.2); }
  B.torus("twine", 0.052, 0.012, 6, 12, -2.845, 0.612, 0.07, Math.PI / 2, 0, 0); B.torus("twine", 0.057, 0.011, 6, 12, -2.84, 0.578, 0.07, Math.PI / 2, 0, 0);

  // ===== Фонарь на кованом кронштейне у двери ========================================
  B.box("iron", 0.115, 0.28, 0.035, -2.8, 2.02, -0.228); B.sphere("brass", 0.032, -2.8, 2.175, -0.225, 1, 1, 0.7, 8, 5);
  rod(B, "iron", [-2.8, 2.17, -0.21], [-2.8, 2.17, 0.16], 0.023, 8, 0.017); rod(B, "iron", [-2.8, 2.17, 0.15], [-2.8, 2.105, 0.2], 0.017, 8, 0.012);
  rod(B, "iron", [-2.8, 1.94, -0.21], [-2.8, 2.155, 0.05], 0.015, 7);
  B.torus("iron", 0.07, 0.016, 6, 16, -2.8, 2.085, 0.015, 0, Math.PI / 2, 0, Math.PI * 1.45);
  B.cyl("iron", 0.034, 0.034, 0.02, 8, -2.8, 2.17, 0.075, 0, 0, Math.PI / 2);
  const lanternPivot = new THREE.Group(); lanternPivot.name = "lanternPivot"; lanternPivot.position.set(-2.8, 2.128, 0.195); group.add(lanternPivot);
  const lanternGlassMat = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, emissive: new THREE.Color(0xffb15a), emissiveIntensity: 1.8, roughness: 0.22, metalness: 0.05, transparent: true, opacity: 0.86, side: THREE.DoubleSide });
  const lanternCoreMat = new THREE.MeshStandardMaterial({ color: 0xfff2cf, emissive: new THREE.Color(0xffc46d), emissiveIntensity: 3, roughness: 0.4 });
  const LB = makeBaker();
  for (let k = 0; k < 3; k++) LB.torus("iron", 0.027, 0.007, 6, 12, 0, -0.032 - k * 0.055, 0, 0, k % 2 ? Math.PI / 2 : 0, 0);
  LB.torus("iron", 0.034, 0.008, 6, 14, 0, -0.195, 0, 0, 0, 0);
  LB.sphere("copper", 0.03, 0, -0.21, 0, 1, 1.2, 1, 9, 6); LB.cyl("iron", 0.03, 0.04, 0.045, 8, 0, -0.22, 0);
  LB.cyl("iron", 0.032, 0.128, 0.085, 8, 0, -0.275, 0); LB.torus("iron", 0.116, 0.013, 6, 18, 0, -0.32, 0, Math.PI / 2);
  for (const k of [0, 1, 2, 3]) { const a = k * Math.PI / 2 + Math.PI / 4; LB.box("iron", 0.015, 0.3, 0.015, Math.cos(a) * 0.099, -0.465, Math.sin(a) * 0.099); const b = k * Math.PI / 2; LB.box("iron", 0.012, 0.28, 0.012, Math.cos(b) * 0.106, -0.465, Math.sin(b) * 0.106); }
  LB.torus("iron", 0.108, 0.009, 6, 16, 0, -0.465, 0, Math.PI / 2);
  LB.cyl("lGlass", 0.096, 0.102, 0.27, 12, 0, -0.468, 0);
  LB.torus("iron", 0.112, 0.014, 6, 18, 0, -0.615, 0, Math.PI / 2); LB.cyl("copper", 0.108, 0.088, 0.075, 10, 0, -0.655, 0); LB.cyl("iron", 0.086, 0.098, 0.025, 10, 0, -0.7, 0);
  LB.sphere("copper", 0.03, 0, -0.722, 0, 1, 0.9, 1, 8, 5);
  LB.sphere("lCore", 0.043, 0, -0.46, 0, 1, 1.5, 1, 8, 7); LB.sphere("lCore", 0.027, 0, -0.43, 0, 1, 1.6, 1, 7, 5);
  LB.box("brass", 0.014, 0.055, 0.016, 0, -0.46, 0.112); LB.sphere("brass", 0.014, 0, -0.485, 0.122, 1, 1, 1, 7, 5);
  LB.build(lanternPivot, { iron, copper, brass, lGlass: lanternGlassMat, lCore: lanternCoreMat }, { prefix: "lantern_" });
  const lanternLight = new THREE.PointLight(0xffb15c, 6, 7, 1.8); lanternLight.name = "lanternLight"; lanternLight.position.set(-2.8, 1.79, 0.31); lanternLight.castShadow = false; group.add(lanternLight);
  const lanternGlow = glowSprite(group, ctx.tex.glow, { x: -2.8, y: 1.79, z: 0.25, scale: 1.5, color: 0xffb25a, opacity: 0.45, renderOrder: 8 }); lanternGlow.name = "lanternGlow";

  // ===== Каменная печная труба с искрогасителем ======================================
  const { chimneyX: CHX, chimneyZ: CHZ } = CABIN;
  B.box("mortar", 0.58, 2.73, 0.62, CHX, 1.345, CHZ); B.box("mortar", 0.46, 2.0, 0.48, CHX, 3.68, CHZ);
  const chimneyFaces = [{ ax: "x", xc: CHX + 0.31, zc: CHZ, w: 0.62, y0: 0.01, y1: 2.68 }];
  for (const s of [-1, 1]) {
    chimneyFaces.push({ ax: "z", xc: CHX, zc: CHZ + s * 0.33, w: 0.58, y0: 0.01, y1: 2.68 },
      { ax: "x", xc: CHX + s * 0.25, zc: CHZ, w: 0.48, y0: s > 0 ? 2.76 : 2.98, y1: 4.66 },
      { ax: "z", xc: CHX, zc: CHZ + s * 0.26, w: 0.46, y0: 2.76, y1: 4.66 });
    B.box("copper", 0.57, 0.035, 0.095, CHX, 2.854, CHZ + s * 0.31, 0, 0, -roofAngle);
  }
  B.box("copper", 0.12, 0.044, 0.71, CHX - 0.305, 3.005, CHZ, 0, 0, -roofAngle);
  for (const f of chimneyFaces) { let y = f.y0; while (y < f.y1 - 0.04) { const hh = Math.min(rng.range(0.15, 0.24), f.y1 - y); let off = -f.w / 2 + rng.range(0, 0.08); while (off < f.w / 2 - 0.05) { const bw = Math.min(rng.range(0.13, 0.27), f.w / 2 - off); if (bw < 0.07) break; const key = y > 4.28 ? (rng.chance(0.55) ? "stoneB" : "stoneC") : stoneKeys[Math.abs((y * 7 + off * 13 + f.w * 11) | 0) % 6]; const mid = off + bw / 2; if (f.ax === "x") B.box(key, 0.085, hh - 0.016, bw - 0.014, f.xc + rng.jitter(0.008), y + hh / 2, f.zc + mid, 0, rng.jitter(0.025), rng.jitter(0.02)); else B.box(key, bw - 0.014, hh - 0.016, 0.085, f.xc + mid, y + hh / 2, f.zc + rng.jitter(0.008), 0, rng.jitter(0.025), rng.jitter(0.02)); off += bw; } y += hh; } }
  B.box("stoneD", 0.68, 0.085, 0.68, CHX, 4.715, CHZ); B.box("stoneB", 0.6, 0.085, 0.6, CHX, 4.795, CHZ);
  B.box("ironRough", 0.64, 0.035, 0.68, CHX, 2.72, CHZ);
  B.cyl("ironRough", 0.19, 0.22, 0.06, 12, CHX, 4.856, CHZ);
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; B.cyl("iron", 0.012, 0.012, 0.35, 6, CHX + Math.cos(a) * 0.168, 5.04, CHZ + Math.sin(a) * 0.168); }
  for (const y of [4.95, 5.17]) B.torus("iron", 0.178, 0.017, 6, 18, CHX, y, CHZ, Math.PI / 2);
  B.cyl("iron", 0.045, 0.275, 0.14, 12, CHX, 5.27, CHZ); B.sphere("copper", 0.045, CHX, 5.35, CHZ, 1, 0.85, 1, 9, 6); B.torus("copper", 0.265, 0.015, 6, 18, CHX, 5.2, CHZ, Math.PI / 2);
  for (const [x, y, z, s] of [[0.0, 0.05, -2.84, 0.11], [0.34, 0.045, -2.87, 0.09], [0.48, 0.06, -2.72, 0.08], [-0.05, 0.05, -3.05, 0.09]]) B.sphere("mossA", s, x, y, z, 1.3, 0.6, 1, 8, 5);

  // ===== Скворечник на правой стене ==================================================
  const birdhouse = new THREE.Group(); birdhouse.name = "birdhouse"; birdhouse.position.set(-0.15, 2.31, -0.93); birdhouse.rotation.y = Math.PI / 2; group.add(birdhouse);
  const HB = makeBaker();
  HB.box("trimV", 0.075, 0.52, 0.045, -0.055, -0.05, 0.0); HB.box("trimH", 0.075, 0.045, 0.25, -0.055, -0.13, 0.11); HB.box("trimH", 0.075, 0.045, 0.06, -0.055, 0.11, 0.01);
  HB.box("body", 0.21, 0.25, 0.18, 0.002, 0.02, 0.15); HB.box("trimPaleH", 0.225, 0.035, 0.2, 0.002, -0.105, 0.15);
  for (const s of [-1, 1]) HB.box("roof", 0.19, 0.028, 0.24, s * 0.076, 0.168, 0.15, 0, 0, -s * 0.72); HB.box("roof", 0.035, 0.045, 0.245, 0.002, 0.225, 0.15);
  HB.cyl("hole", 0.048, 0.048, 0.024, 14, 0.002, 0.032, 0.245, Math.PI / 2, 0, 0); HB.torus("trimPaleH", 0.052, 0.011, 6, 16, 0.002, 0.032, 0.255);
  rod(HB, "trimH", [0.002, -0.035, 0.24], [0.002, -0.035, 0.35], 0.011, 7); HB.sphere("trimPaleH", 0.019, 0.002, -0.035, 0.352, 1, 1, 1, 8, 5);
  HB.box("iron", 0.05, 0.018, 0.05, 0.002, 0.258, 0.15); HB.torus("iron", 0.035, 0.008, 6, 12, 0.002, 0.25, 0.275, Math.PI / 2, 0, 0, Math.PI);
  HB.build(birdhouse, { trimV, trimH, trimPaleH, body: birdBody, roof: birdRoof, hole: holeMat, iron }, { prefix: "birdhouse_" });

  // ===== Сборка статики, тёплые блики, дым и API ======================================
  B.build(group, mats, { prefix: "cabin_" });
  const glowFront = glowSprite(group, ctx.tex.glow, { x: -1.48, y: 1.53, z: -0.005, scale: 1.6, color: 0xffbf6e, opacity: 0.07, renderOrder: 6 }); glowFront.name = "frontWindowGlow";
  const glowSide = glowSprite(group, ctx.tex.glow, { x: 0.055, y: 1.53, z: -2.05, scale: 1.6, color: 0xffbf6e, opacity: 0.07, renderOrder: 6 }); glowSide.name = "sideWindowGlow";
  const smoke = [];
  for (let i = 0; i < 8; i++) { const s = softSprite(group, ctx.tex.smoke, { x: 0.22, y: 5.42, z: -3.2, scale: 0.38, color: 0xdcd4c5, opacity: 0, renderOrder: 4 }); s.name = "chimneySmoke" + i; smoke.push({ s, ph: i / 8 }); }
  const DOOR_MAX = 1.22;
  let doorOn = !!S.doorOpen, lanternOn = S.lanternOn !== false;
  let doorAngle = doorOn ? -DOOR_MAX : 0, lanternMix = lanternOn ? 1 : 0, modeMix = modeToMix(S.timeMode);
  if (doorOn) doorPivot.rotation.y = -DOOR_MAX;
  const api = {
    setDoor(open) { doorOn = !!open; return doorOn; },
    setLantern(on) { lanternOn = !!on; return lanternOn; },
    isDoorOpen() { return doorOn; },
    isLanternOn() { return lanternOn; },
  };
  function update(t, dt, state) {
    dt = clamp(dt ?? 0.016, 0, 0.05);
    const mode = state && state.timeMode ? state.timeMode : "sunset";
    modeMix = damp(modeMix, modeToMix(mode), 1.6, dt);
    doorAngle = damp(doorAngle, doorOn ? -DOOR_MAX : 0, 5.0, dt);
    doorPivot.rotation.y = doorAngle;
    const wind = -0.37 + 0.65 * Math.sin(t * 0.57) + 0.23 * Math.sin(t * 1.42 + 0.9);
    vane.rotation.y = damp(vane.rotation.y, wind, 3.8, dt);
    const driftX = Math.cos(wind), driftZ = -Math.sin(wind);
    const openK = clamp(Math.abs(doorAngle) / DOOR_MAX, 0, 1);
    lanternMix = damp(lanternMix, lanternOn ? 1 : 0, 9, dt);
    const flick = 0.88 + 0.08 * Math.sin(t * 11.3) + 0.04 * Math.sin(t * 23.7 + 1.3);
    const winFlick = 1 + 0.035 * Math.sin(t * 2.1) + 0.02 * Math.sin(t * 5.3);
    lanternPivot.rotation.z = 0.05 * Math.sin(t * 1.12) + 0.018 * Math.sin(t * 1.87 + 0.7);
    lanternPivot.rotation.x = 0.03 * Math.sin(t * 0.83 + 1.1);
    lanternLight.intensity = lanternMix * flick * (2.2 + modeMix * 8.5);
    lanternGlassMat.emissiveIntensity = lanternMix * flick * (0.7 + modeMix * 1.7);
    lanternCoreMat.emissiveIntensity = lanternMix * flick * (1.1 + modeMix * 2.1);
    lanternCoreMat.color.setRGB(0.16 + 0.84 * lanternMix, 0.13 + 0.8 * lanternMix, 0.08 + 0.7 * lanternMix);
    lanternGlow.material.opacity = lanternMix * (0.16 + 0.32 * modeMix) * flick;
    const gs = 1.1 + modeMix * 0.55 + 0.07 * Math.sin(t * 9.1); lanternGlow.scale.set(gs, gs, 1);
    winFrontMat.emissiveIntensity = (0.45 + modeMix * 1.75) * winFlick;
    winSideMat.emissiveIntensity = (0.45 + modeMix * 1.75) * (1 + 0.035 * Math.sin(t * 2.1 + 0.8) + 0.02 * Math.sin(t * 5.3 + 1.6));
    backdropMat.emissiveIntensity = 0.8 + modeMix * 0.9 + 0.08 * Math.sin(t * 2.7);
    innerBulbMat.emissiveIntensity = (1.1 + modeMix * 1.9) * (0.9 + 0.1 * Math.sin(t * 4.3));
    innerGlow.material.opacity = (0.2 + modeMix * 0.3) * (0.88 + 0.12 * Math.sin(t * 4.1));
    spillMat.opacity = openK * (0.12 + modeMix * 0.44) * (0.9 + 0.1 * Math.sin(t * 2.3)); spill.visible = openK > 0.005;
    const wg = 0.04 + modeMix * 0.12;
    glowFront.material.opacity = wg * winFlick; glowFront.scale.set(1.5 + modeMix * 0.3, 1.5 + modeMix * 0.3, 1);
    glowSide.material.opacity = wg * (1 + 0.04 * Math.sin(t * 2.1 + 0.8)); glowSide.scale.set(1.5 + modeMix * 0.3, 1.5 + modeMix * 0.3, 1);
    for (let i = 0; i < smoke.length; i++) {
      const p = smoke[i], s = p.s, u = (t * 0.083 + p.ph) % 1, sc = 0.28 + u * 1.35;
      s.position.set(CHX + u * (1.08 + driftX * 0.2) + Math.sin(u * 7 + p.ph * 15) * 0.17, 5.42 + u * 1.8 + Math.sin(u * 5 + p.ph * 9) * 0.08, CHZ + u * (0.25 + driftZ * 0.45) + Math.cos(u * 4 + p.ph * 12) * 0.14);
      s.scale.set(sc, sc, 1);
      s.material.opacity = Math.pow(Math.sin(Math.PI * u), 1.35) * (0.2 + 0.08 * modeMix) * (0.86 + 0.14 * Math.sin(t * 0.8 + p.ph * 21));
    }
  }
  return { group, update, api };
}

function modeToMix(mode) { return mode === "night" ? 1 : mode === "day" ? 0 : 0.5; }

// Вся клумба в системе окна. Корни наружу от отлива, листья растут из узлов стебля.
function addPlanter(B, rng, win) {
  const P = makeBaker(), side = win.name === "sideWindow";
  P.box("trimH", 1.03, 0.18, 0.28, 0, 0.854, 0.24);
  P.box("soil", 0.975, 0.032, 0.23, 0, 0.941, 0.24);
  for (const y of [0.789, 0.936]) P.box("darkH", 1.06, 0.036, 0.035, 0, y, 0.38);
  for (const x of [-0.46, -0.23, 0, 0.23, 0.46]) P.box("trimV", 0.035, 0.153, 0.025, x, 0.863, 0.382);
  for (const x of [-0.39, 0.39]) {
    P.box("iron", 0.046, 0.21, 0.074, x, 0.718, -0.017);
    P.box("iron", 0.046, 0.033, 0.408, x, 0.75, 0.178);
    rod(P, "iron", [x, 0.63, 0], [x, 0.75, 0.31], 0.014);
    P.box("iron", 0.046, 0.17, 0.021, x, 0.815, 0.4);
    P.sphere("brass", 0.017, x, 0.88, 0.411);
  }
  const colors = side ? ["flBlue", "flCream", "flYellow", "flPink"] : ["flRed", "flCream", "flOrange", "flRed", "flYellow"];
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 0.104, h = rng.range(0.17, 0.25) + (i % 2) * 0.105, dx = x * 0.12 + rng.jitter(0.02), dz = rng.range(0.03, 0.12);
    const at = f => [x + f * dx, 0.946 + h * f, 0.282 + dz * f];
    const tip = at(1);
    rod(P, "leafB", at(0), tip, 0.009, 5, 0.006);
    for (const s of [-1, 1]) {
      const [lx, ly, lz] = at(s < 0 ? 0.23 : 0.45);
      P.put(i % 3 ? "leafB" : "leafC", new THREE.SphereGeometry(1, 7, 4), lx + s * 0.05, ly + 0.018, lz + 0.017, 0, -s * 0.33, s * 0.35, 0.079, 0.021, 0.043);
    }
    for (let p = 0; p < 6; p++) {
      const a = p * TAU / 6 + i;
      P.put(colors[i % colors.length], new THREE.SphereGeometry(1, 7, 4), tip[0] + Math.cos(a) * 0.037, tip[1] + Math.sin(a) * 0.037, tip[2], 0, 0, a, 0.031, 0.022, 0.017);
    }
    P.sphere("flCore", 0.023, tip[0], tip[1], tip[2] + 0.012, 1, 1, 0.78, 8, 5);
  }
  win.updateMatrix();
  for (const [key, geos] of P.buckets) for (const geo of geos) B.raw(key, geo.applyMatrix4(win.matrix));
}

// Флюгер-рыбка: неподвижная роза ветров, чеканная латунь поверх медного силуэта.
function buildVane(B, mats) {
  const x = CABIN.ridgeX, z = -2.55, y = 5.06;
  B.cyl("copper", 0.05, 0.133, 0.135, 10, x, 4.57, z);
  B.cyl("iron", 0.023, 0.033, 0.51, 10, x, 4.84, z);
  B.sphere("brass", 0.069, x, 4.72, z);
  for (const [dx, dz] of [[0.34, 0], [-0.34, 0], [0, 0.34], [0, -0.34]]) {
    rod(B, "iron", [x, 4.82, z], [x + dx, 4.82, z + dz], 0.014);
    B.sphere("brass", 0.032, x + dx, 4.82, z + dz);
  }
  const pivot = new THREE.Group(), V = makeBaker();
  pivot.name = "troutVane"; pivot.position.set(x, y, z);
  const plate = (key, pts) => {
    const outline = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
    V.put(key, new THREE.ExtrudeGeometry(outline, { depth: 0.032, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1 }), 0, 0, -0.016);
  };
  V.cyl("brass", 0.044, 0.05, 0.145, 10, 0, -0.025, 0);
  V.cyl("iron", 0.018, 0.018, 1.42, 8, 0, 0, 0, 0, 0, Math.PI / 2);
  plate("brass", [[-0.84, 0], [-0.57, 0.106], [-0.62, 0], [-0.57, -0.106]]);
  plate("copper", [[0.49, 0], [0.57, 0.098], [0.8, 0.098], [0.714, 0], [0.8, -0.098], [0.57, -0.098]]);
  for (const a of [-0.17, 0.16]) V.cyl("brass", 0.014, 0.014, 0.14, 7, a, 0.07, 0);
  plate("copper", [[-0.49, 0.226], [-0.39, 0.317], [-0.19, 0.39], [-0.046, 0.392], [0.1, 0.48], [0.087, 0.366], [0.345, 0.264], [0.537, 0.386], [0.471, 0.224], [0.537, 0.067], [0.345, 0.198], [0.124, 0.123], [0.16, 0.054], [-0.009, 0.107], [-0.23, 0.105], [-0.4, 0.164]]);
  for (const s of [-1, 1]) {
    V.sphere("brass", 0.041, -0.339, 0.262, s * 0.022, 1, 1, 0.42);
    V.sphere("iron", 0.022, -0.344, 0.264, s * 0.037, 1, 1, 0.45);
    V.torus("brass", 0.108, 0.011, 5, 12, -0.296, 0.234, s * 0.023, 0, 0, -1.13, 2.26);
    for (let k = 0; k < 6; k++) V.sphere("accent", 0.023 - 0.0016 * k, -0.117 + k * 0.073, 0.23 + Math.sin(k * 1.2) * 0.028, s * 0.022, 1, 1, 0.4, 7, 4);
  }
  V.build(pivot, mats, { prefix: "vane_", cast: false });
  return pivot;
}

// Оленьи рога над фронтоном: ветвящиеся рога с отростками, посаженные на щиток конька.
function addAntlers(B, rng) {
  for (const s of [-1, 1]) {
    const k = s > 0 ? 0.97 : 1.0;
    const P = (a, y, z = 0.385) => [-2.9 + s * a * k + rng.jitter(0.012), y + rng.jitter(0.01), z + rng.jitter(0.012)];
    const seg = (pts, r0, r1) => { for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; const ra = lerp(r0, r1, i / (pts.length - 1)), rb = lerp(r0, r1, (i + 1) / (pts.length - 1)); rod(B, "antlerMat", a, b, ra, 7, rb); B.sphere("antlerMat", rb * 1.05, b[0], b[1], b[2], 1, 1, 1, 7, 5); } };
    seg([P(0.04, 4.38, 0.425), P(0.065, 4.52, 0.42), P(0.16, 4.68, 0.41), P(0.32, 4.83, 0.40), P(0.5, 4.95, 0.385), P(0.64, 5.05, 0.37), P(0.74, 5.17, 0.36)], 0.054, 0.011);
    seg([P(0.1, 4.62, 0.42), P(0.075, 4.76, 0.415), P(0.05, 4.91, 0.41)], 0.035, 0.008);
    seg([P(0.27, 4.8, 0.405), P(0.25, 4.95, 0.4), P(0.265, 5.08, 0.39)], 0.03, 0.008);
    seg([P(0.45, 4.92, 0.39), P(0.47, 5.04, 0.38), P(0.455, 5.14, 0.37)], 0.027, 0.007);
    seg([P(0.6, 5.005, 0.372), P(0.74, 5.055, 0.365), P(0.84, 5.12, 0.355)], 0.025, 0.007);
    B.sphere("antlerDark", 0.068, -2.9 + s * 0.052, 4.415, 0.42, 1, 1.1, 0.9, 9, 6);
    B.torus("antlerDark", 0.062, 0.016, 6, 14, -2.9 + s * 0.06, 4.45, 0.42, Math.PI / 2, 0, 0);
  }
}

// Один скат основной крыши: локальная ось X — вниз по скату, Z — вдоль конька.
function buildRoofPlane(parent, mats, side, o) {
  const g = new THREE.Group(); g.name = o.name; g.position.set(o.x, o.y, o.z); g.rotation.z = -side * o.angle; parent.add(g);
  const R = makeBaker(), rng = makeRng(o.seed), S = o.slope, hd = o.depth / 2;
  R.box("roofWood", S - 0.04, 0.1, o.depth - 0.04, side * S / 2, -0.075, 0);
  const c0 = S - 0.255, c1 = 0.2, tones = ["shA", "shA", "shB", "shC", "shB", "shA", "shD", "shC"];
  for (let c = 0; c < o.courses; c++) {
    const d = c0 - (c0 - c1) * c / (o.courses - 1); let z = -hd + 0.035;
    while (z < hd - 0.06) { let w = rng.range(0.23, 0.36); if (z + w > hd - 0.02) w = hd - 0.02 - z; if (w < 0.09) break;
      R.box(tones[rng.int(0, tones.length - 1)], 0.54, 0.028, w - 0.008, side * (d + rng.jitter(0.016)), 0.006 + rng.jitter(0.0015), z + w / 2, 0, rng.jitter(0.012), side * 0.071); z += w; }
  }
  for (let k = 0; k < 9; k++) R.box("roofWood", S - 0.14, 0.095, 0.075, side * (S / 2 - 0.02), -0.17, -hd + 0.24 + k * (o.depth - 0.48) / 8);
  for (const d of [S * 0.42, S * 0.78]) R.box("roofDark", 0.085, 0.095, o.depth - 0.12, side * d, -0.255, 0);
  R.box("roofDark", 0.06, 0.145, o.depth, side * (S - 0.035), -0.08, 0);
  R.box("trimH", S - 0.05, 0.18, 0.06, side * S / 2, -0.045, hd - 0.02); R.box("accentDark", S - 0.26, 0.038, 0.07, side * S / 2, -0.145, hd - 0.012);
  for (const d of [0.36, 0.86, 1.36, 1.86, 2.36, 2.86, S - 0.2]) R.box("accent", 0.085, 0.085, 0.04, side * d, -0.178, hd - 0.006, 0, 0, Math.PI / 4);
  R.sphere("accentDark", 0.054, side * (S - 0.08), -0.2, hd - 0.012, 1, 1, 1, 8, 5);
  R.box("roofDark", S - 0.05, 0.17, 0.06, side * S / 2, -0.05, -hd + 0.02);
  R.build(g, mats, { prefix: o.name + "_" }); return g;
}

// Односкатный навес крыльца: локальная Z — вниз к переднему краю, X — вдоль крыльца.
function buildLeanRoof(mats, o) {
  const g = new THREE.Group(); g.name = o.name; const run = Math.hypot(o.z1 - o.z0, o.drop), W = o.x1 - o.x0, halfW = W / 2;
  g.position.set((o.x0 + o.x1) / 2, o.y0, o.z0); g.rotation.x = Math.atan2(o.drop, o.z1 - o.z0);
  const R = makeBaker(), rng = makeRng(o.seed), tones = ["shA", "shA", "shB", "shC", "shB", "shA", "shD", "shC"];
  R.box("roofWood", W - 0.04, 0.07, run - 0.02, 0, -0.05, run / 2);
  const c0 = run - 0.25, c1 = 0.16, step = (c0 - c1) / (o.courses - 1);
  for (let c = 0; c < o.courses; c++) { const zc = c0 - c * step; let x = -halfW + 0.04; while (x < halfW - 0.08) { let w = rng.range(0.22, 0.34); if (x + w > halfW - 0.04) w = halfW - 0.04 - x; if (w < 0.08) break; R.box(tones[rng.int(0, tones.length - 1)], w - 0.007, 0.028, 0.56, x + w / 2, 0.016 + rng.jitter(0.0015), zc + rng.jitter(0.012), -0.068, rng.jitter(0.01), 0); x += w; } }
  for (let k = 0; k < 9; k++) R.box("roofWood", 0.075, 0.1, run - 0.1, -halfW + 0.2 + k * (W - 0.4) / 8, -0.135, run / 2 + 0.02);
  for (const sx of [-1, 1]) R.box("trimH", 0.055, 0.145, run - 0.03, sx * (halfW - 0.025), -0.065, run / 2);
  R.box("trimH", W, 0.17, 0.06, 0, -0.06, run - 0.015); R.box("accentDark", W - 0.16, 0.04, 0.07, 0, -0.15, run - 0.005);
  for (const x of [-halfW + 0.25, -1.1, 0, 1.1, halfW - 0.25]) R.box("accent", 0.09, 0.09, 0.04, x, -0.18, run + 0.004, 0, 0, Math.PI / 4);
  for (const sx of [-1, 1]) R.sphere("accentDark", 0.058, sx * (halfW - 0.04), -0.15, run - 0.01, 1, 1, 1, 8, 5);
  R.build(g, mats, { prefix: o.name + "_" }); return g;
}

// Створка ставни: рама, жалюзи, кованые петли; dir = -1 — левая, +1 — правая.
function makeShutter(mats, dir) {
  const g = new THREE.Group(); g.name = dir < 0 ? "shutterLeft" : "shutterRight"; const B = makeBaker(); const W = 0.36, H = 0.94;
  B.box("shutterBack", W - 0.11, H - 0.14, 0.022, dir * W / 2, 0, 0);
  for (const xx of [0.045, W - 0.045]) B.box("shutter", 0.085, H, 0.045, dir * xx, 0, 0.022);
  for (const yy of [-H / 2 + 0.055, H / 2 - 0.055]) B.box("shutter", W - 0.13, 0.105, 0.045, dir * W / 2, yy, 0.022);
  for (let k = 0; k < 8; k++) B.box(k % 3 === 1 ? "shutterHi" : "shutter", W - 0.18, 0.074, 0.022, dir * W / 2, -H / 2 + 0.155 + k * 0.095, 0.04, -0.62, 0, 0);
  for (const yy of [-0.33, 0.3]) { B.box("iron", 0.25, 0.048, 0.02, dir * 0.13, yy, 0.064); B.box("iron", 0.08, 0.08, 0.02, dir * 0.26, yy, 0.064, 0, 0, Math.PI / 4); B.cyl("iron", 0.024, 0.024, 0.13, 8, 0, yy, 0.052); for (let k = 0; k < 3; k++) B.sphere("brass", 0.014, dir * (0.05 + k * 0.075), yy, 0.078, 1, 1, 0.7, 6, 4); }
  B.sphere("brass", 0.026, dir * (W - 0.08), -0.02, 0.076, 1, 1, 0.8, 8, 5); B.cyl("brass", 0.015, 0.018, 0.03, 6, dir * (W - 0.08), -0.02, 0.064, Math.PI / 2, 0, 0);
  B.box("shutterHi", 0.085, 0.085, 0.03, dir * W / 2, H / 2 + 0.035, 0.03, 0, 0, Math.PI / 4);
  B.build(g, mats, { prefix: "shutter_" }); return g;
}

// Оконный блок в локальных координатах: X — вдоль стены, Z — наружу, начало у облицовки.
function buildWindowAssembly(mats, winMat, name) {
  const g = new THREE.Group(); g.name = name; const wbMats = { ...mats, shutterBack: matte(0x26342c, { roughness: 0.9 }) }; const B = makeBaker();
  const back = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.94), winMat); back.name = name + "_interior"; back.position.set(0, 1.52, -0.175); g.add(back);
  for (const sx of [-0.585, 0.585]) B.box("darkH", 0.07, 0.99, 0.26, sx, 1.52, -0.126);
  for (const sy of [1.035, 2.005]) B.box("darkH", 1.2, 0.07, 0.26, 0, sy, -0.126);
  for (const sx of [-0.535, 0.535]) B.box("trimPaleV", 0.068, 0.9, 0.05, sx, 1.52, -0.06); for (const sy of [1.075, 1.965]) B.box("trimPaleH", 1.0, 0.065, 0.05, 0, sy, -0.06);
  B.box("trimPaleV", 0.034, 0.86, 0.04, 0, 1.52, -0.055); for (const sy of [1.34, 1.64]) B.box("trimPaleH", 0.96, 0.034, 0.04, 0, sy, -0.055);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.985, 0.845), new THREE.MeshStandardMaterial({ color: 0xc0d8d4, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false })); glass.name = name + "_glass"; glass.position.set(0, 1.52, -0.089); g.add(glass);
  // Резной наличник с кокошником, слёзником и фартуком.
  for (const sx of [-1, 1]) { B.box("trimV", 0.13, 1.11, 0.095, sx * 0.645, 1.525, 0.03); B.box("trimPaleV", 0.028, 1.02, 0.028, sx * 0.598, 1.52, 0.081); B.sphere("trimH", 0.055, sx * 0.71, 2.1, 0.044, 1, 1.15, 0.9, 9, 6); B.sphere("accentDark", 0.03, sx * 0.71, 2.18, 0.05, 1, 1.1, 0.9, 8, 5); }
  B.box("trimH", 1.62, 0.125, 0.11, 0, 2.07, 0.03); B.box("trimH", 1.24, 0.085, 0.1, 0, 2.165, 0.027); B.box("trimH", 0.78, 0.075, 0.09, 0, 2.238, 0.024);
  B.cyl("accentDark", 0.076, 0.076, 0.042, 14, 0, 2.245, 0.074, Math.PI / 2, 0, 0); B.torus("accent", 0.082, 0.016, 6, 18, 0, 2.245, 0.098); B.sphere("accent", 0.036, 0, 2.245, 0.106, 1, 1, 0.7, 8, 5);
  B.box("trimH", 1.45, 0.068, 0.26, 0, 1.025, 0.065); B.cyl("trimH", 0.033, 0.033, 1.45, 8, 0, 1.025, 0.19, 0, 0, Math.PI / 2);
  B.box("darkH", 1.1, 0.105, 0.06, 0, 0.925, 0.04); for (const dx of [-0.3, 0, 0.3]) { B.box("trimH", 0.06, 0.075, 0.04, dx, 0.855, 0.05); B.sphere("accent", 0.02, dx, 0.812, 0.058, 1, 1, 0.7, 7, 5); }
  for (const s of [-1, 1]) {
    const sh = makeShutter(wbMats, s), byChimney = name === "sideWindow" && s === 1;
    sh.position.set(s * 0.7, 1.53, 0.072); sh.rotation.y = -s * (byChimney ? 1.16 : 0.35); g.add(sh);
    for (const y of [1.2, 1.83]) B.box("iron", 0.062, 0.048, 0.083, s * 0.691, y, 0.088);
  }
  B.build(g, wbMats, { prefix: name + "_" }); return g;
}

// Дверное полотно: доски, филёнчатый набор, жиковины, кольцо, замочная скважина и накладка.
function buildDoorLeaf(ctx, bits) {
  const g = new THREE.Group(); g.name = "doorLeaf"; const B = makeBaker(); const wv = ctx.tex.woodFine, wh = rotTex(ctx, Math.PI / 2);
  const mats = { dwA: std({ map: wv, color: 0xe9c293, roughness: 0.85 }), dwB: std({ map: wv, color: 0xd9ad7b, roughness: 0.86 }), dwC: std({ map: wv, color: 0xf2d1a4, roughness: 0.84 }), dwD: std({ map: wv, color: 0xa67e54, roughness: 0.9 }), dwH: std({ map: wh, color: 0xb1885c, roughness: 0.88 }), hole: matte(0x15110d, { roughness: 1 }), iron: bits.iron, brass: bits.brass, accent: bits.accent };
  const W = 0.946, H = 1.775; B.box("dwD", W - 0.04, H - 0.05, 0.022, W / 2, H / 2, -0.026);
  const ws = [0.19, 0.183, 0.19, 0.183, 0.2], hs = [0, 0.008, 0.003, 0.01, 0.005]; let x = 0.006;
  for (let i = 0; i < 5; i++) { const h = H - hs[i]; B.box(["dwA", "dwC", "dwB", "dwA", "dwC"][i], ws[i] - 0.006, h, 0.05, x + ws[i] / 2, h / 2, 0); x += ws[i]; }
  for (const y of [0.32, 1.46]) B.box("dwH", W - 0.05, 0.09, 0.028, W / 2, y, 0.036); B.box("dwH", W - 0.12, 0.075, 0.026, W / 2, 1.71, 0.036);
  for (const y of [0.3, 1.52]) B.box("dwH", W - 0.06, 0.085, 0.028, W / 2, y, -0.05); B.box("dwH", W - 0.12, 0.075, 0.026, W / 2, 1.71, -0.05);
  { const dx = 0.68, dy = 1.18; B.box("dwH", Math.hypot(dx, dy), 0.085, 0.028, 0.48, 0.91, -0.051, 0, 0, Math.atan2(dy, dx)); }
  for (const y of [0.32, 1.46]) { B.box("iron", 0.6, 0.05, 0.02, 0.3, y, 0.061); B.box("iron", 0.078, 0.078, 0.02, 0.615, y, 0.061, 0, 0, Math.PI / 4); B.cyl("iron", 0.026, 0.026, 0.12, 8, 0.008, y, 0.047); B.sphere("iron", 0.03, 0.008, y + 0.068, 0.047, 1, 1, 1, 8, 5); B.sphere("iron", 0.03, 0.008, y - 0.068, 0.047, 1, 1, 1, 8, 5); for (let k = 0; k < 4; k++) B.sphere("brass", 0.014, 0.08 + k * 0.13, y, 0.074, 1, 1, 0.7, 6, 4); }
  B.box("iron", 0.9, 0.13, 0.024, W / 2, 0.095, 0.035); for (const dx of [-0.41, -0.14, 0.14, 0.41]) B.sphere("brass", 0.013, W / 2 + dx, 0.095, 0.047, 1, 1, 0.7, 6, 4);
  B.box("dwD", 0.084, 0.26, 0.019, 0.83, 0.96, 0.03);
  B.cyl("brass", 0.043, 0.043, 0.04, 10, W / 2, 1.12, 0.024, Math.PI / 2);
  B.box("dwD", 0.125, 0.125, 0.016, W * 0.5, 1.12, 0.04, 0, 0, Math.PI / 4); B.box("dwC", 0.08, 0.08, 0.018, W * 0.5, 1.12, 0.05, 0, 0, Math.PI / 4); B.sphere("brass", 0.02, W * 0.5, 1.12, 0.066, 1, 1, 0.7, 7, 5);
  B.box("brass", 0.07, 0.2, 0.018, 0.83, 0.94, 0.042); B.sphere("brass", 0.033, 0.83, 0.94, 0.056, 1, 1, 0.6, 8, 5); B.torus("iron", 0.067, 0.013, 8, 20, 0.83, 0.9, 0.078); B.sphere("iron", 0.022, 0.83, 0.962, 0.074, 1, 1, 1, 8, 5);
  B.cyl("brass", 0.032, 0.032, 0.018, 12, 0.83, 1.055, 0.048, Math.PI / 2, 0, 0); B.box("hole", 0.011, 0.03, 0.008, 0.83, 1.055, 0.061); B.sphere("hole", 0.015, 0.83, 1.067, 0.06, 1, 1, 0.5, 7, 5);
  for (const geos of B.buckets.values()) for (const geo of geos) geo.translate(-0.008, 0, -0.047);
  B.build(g, mats, { prefix: "door_", cast: false }); return g;
}

