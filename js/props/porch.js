// miniForestCamp · js/props/porch.js
// Обустроенный быт крыльца «Тихой заводи»: скамья с пледом и рюкзаком, одежда на вешалке,
// болотники и сапоги, столик с радиоприёмником, картой, котелком и термосом, корзина,
// ящик с припасами, фонарь «летучая мышь», сачок, удочка, гирлянды трав и подкова.
import * as THREE from "three";
import { CABIN, groundHeight } from "../core/layout.js";
import { canvasTexture, repeatTexture, std, matte, makeRng, clamp, lerp, damp, merge, transformed, glowSprite, softSprite, TAU } from "../core/kit.js";

// Мини-конструктор геометрии по материалам (см. cabin.js).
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
      for (const [key, geos] of buckets) {
        const mat = mats[key];
          if (!mat) throw new Error("porch: нет материала для " + key);
        const m = new THREE.Mesh(merge(geos), mat);
          m.name = (opts.prefix || "") + key;
          m.castShadow = opts.cast ?? true;
          m.receiveShadow = opts.receive ?? true;
          parent.add(m);
      }
      buckets.clear();
    },
  };
}
function rod(B, key, a, b, r, seg = 7, r2 = null) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = d.length();
    if (len < 1e-4) return;
  const g = new THREE.CylinderGeometry(r2 ?? r, r, len, seg, 1, false);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    B.raw(key, g);
}
function rotTex(ctx, rot, rx = 1, ry = 1) { const t = repeatTexture(ctx.tex.woodFine, rx, ry); t.center.set(0.5, 0.5); t.rotation = rot; t.needsUpdate = true; return t; }

// ---- Локальные canvas-текстуры -----------------------------------------------------
function paintWicker(g, w, h) {
  const rng = makeRng(223);
    g.fillStyle = "#b98b54";
    g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 22) {
    const gr = g.createLinearGradient(0, y, 0, y + 22);
      gr.addColorStop(0, "#7c562f");
      gr.addColorStop(0.22, "#d7b177");
      gr.addColorStop(0.56, "#c69c61");
      gr.addColorStop(0.84, "#8e6538");
      gr.addColorStop(1, "#6c4a27");
    g.fillStyle = gr;
      g.fillRect(0, y, w, 22);
    g.fillStyle = "rgba(55,35,16,.34)";
      g.fillRect(0, y, w, 3);
    for (let x = (Math.round(y / 22) % 2) * 18; x < w; x += 36) { g.fillStyle = "rgba(65,42,20,.5)"; g.fillRect(x, y + 1, 9, 20); g.fillStyle = "rgba(245,217,166,.28)"; g.fillRect(x + 9, y + 2, 3, 18); }
    g.fillStyle = "rgba(255,229,180,.18)";
      for (let x = 0; x < w; x += 11) g.fillRect(x + rng.jitter(3), y + 7 + rng.jitter(2), 6, 2);
  }
  for (let x = 0; x < w; x += 36) { g.fillStyle = "rgba(58,38,18,.36)"; g.fillRect(x, 0, 5, h); g.fillStyle = "rgba(255,231,185,.14)"; g.fillRect(x + 5, 0, 2, h); }
}
function paintMap(g, w, h) {
  const rng = makeRng(611);
  const bg = g.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#eadab6");
    bg.addColorStop(0.5, "#dfc99d");
    bg.addColorStop(1, "#d2b783");
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
  for (let i = 0; i < 120; i++) { g.fillStyle = rng.chance(0.5) ? "rgba(112,80,42,.09)" : "rgba(255,244,215,.16)"; g.beginPath(); g.arc(rng.range(0, w), rng.range(0, h), rng.range(3, 24), 0, TAU); g.fill(); }
  for (let i = 0; i < 9; i++) { g.strokeStyle = "rgba(128,97,53,.26)"; g.lineWidth = rng.range(1, 2); g.beginPath(); let x = rng.range(0, w), y = rng.range(0, h); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += rng.range(18, 60); y += rng.range(-22, 22); g.lineTo(x, y); } g.stroke(); }
  // Лесные массивы.
  for (const [cx, cy, r] of [[90, 100, 74], [155, 74, 54], [370, 100, 66], [430, 170, 52], [74, 280, 56], [330, 300, 68], [412, 304, 46]]) { for (let k = 0; k < 22; k++) { const a = rng.range(0, TAU), rr = Math.sqrt(rng.next()) * r; g.fillStyle = rng.chance(0.5) ? "rgba(91,113,72,.26)" : "rgba(70,94,60,.24)"; g.beginPath(); g.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, rng.range(10, 22), 0, TAU); g.fill(); } for (let k = 0; k < 7; k++) { const x = cx + rng.jitter(r), y = cy + rng.jitter(r); g.fillStyle = "rgba(49,73,48,.62)"; g.beginPath(); g.moveTo(x, y - 10); g.lineTo(x + 5, y + 3); g.lineTo(x - 5, y + 3); g.closePath(); g.fill(); } }
  // Излучина реки.
  g.lineCap = "round";
    g.lineJoin = "round";
  for (const [lw, col] of [[42, "rgba(93,126,126,.38)"], [30, "rgba(108,155,154,.78)"], [8, "rgba(190,222,214,.6)"]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(w * 0.95, h * 0.05); g.bezierCurveTo(w * 0.72, h * 0.28, w * 0.86, h * 0.5, w * 0.68, h * 0.68); g.bezierCurveTo(w * 0.56, h * 0.82, w * 0.44, h * 0.86, w * 0.3, h * 0.98); g.stroke(); }
  g.strokeStyle = "rgba(93,126,126,.55)";
    g.lineWidth = 3;
    for (const [x, y, l] of [[380, 108, 22], [396, 224, 26], [306, 326, 22]]) { g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + l * 0.4, y - 7, x + l * 0.7, y + 8, x + l, y); g.stroke(); }
  // Тропы и пометки.
  g.setLineDash([9, 8]);
    g.strokeStyle = "rgba(112,67,37,.85)";
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(205, 248);
    g.bezierCurveTo(180, 220, 242, 190, 232, 152);
    g.bezierCurveTo(226, 130, 276, 128, 302, 156);
    g.stroke();
    g.setLineDash([]);
  g.beginPath();
    g.arc(205, 248, 13, 0, TAU);
    g.fillStyle = "rgba(169,62,44,.9)";
    g.fill();
    g.strokeStyle = "#f1e0b9";
    g.lineWidth = 4;
    g.stroke();
    g.strokeStyle = "#f6e9ca";
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(205, 229);
    g.lineTo(205, 246);
    g.lineTo(217, 260);
    g.stroke();
  g.fillStyle = "#6c4a2a";
    g.fillRect(246, 98, 46, 32);
    g.beginPath();
    g.moveTo(238, 100);
    g.lineTo(269, 76);
    g.lineTo(300, 100);
    g.closePath();
    g.fillStyle = "rgba(80,54,30,.94)";
    g.fill();
    g.fillStyle = "#d4ad6b";
    g.fillRect(260, 110, 14, 20);
    g.fillStyle = "rgba(236,208,158,.9)";
    g.fillRect(256, 88, 26, 5);
  g.fillStyle = "rgba(57,43,26,.92)";
    g.textAlign = "center";
    g.font = "bold 27px Georgia, serif";
    g.fillText("ТИХАЯ ЗАВОДЬ", 268, 62);
  g.font = "italic 17px Georgia, serif";
    g.fillStyle = "rgba(76,55,32,.88)";
    g.fillText("охотничья заимка", 268, 80);
  g.save();
    g.translate(398, 196);
    g.rotate(0.96);
    g.font = "italic 15px Georgia, serif";
    g.fillStyle = "rgba(65,92,92,.9)";
    g.fillText("р. Тихая", 0, 0);
    g.restore();
  g.font = "14px Georgia, serif";
    g.fillStyle = "rgba(68,82,55,.85)";
    g.fillText("ельник", 108, 126);
    g.fillText("сосновый бор", 388, 112);
    g.fillText("к мосткам", 342, 360);
    g.fillText("тропа", 158, 206);
  // Роза ветров.
  g.save();
    g.translate(74, 64);
    for (let k = 0; k < 8; k++) { g.save(); g.rotate(k * Math.PI / 4); g.fillStyle = k % 2 ? "rgba(78,56,34,.65)" : "rgba(96,65,37,.9)"; g.beginPath(); g.moveTo(0, -k % 2 ? 17 : 27); g.lineTo(4.5, 0); g.lineTo(-4.5, 0); g.closePath(); g.fill(); g.restore(); } g.fillStyle = "#5f4027";
    g.beginPath();
    g.arc(0, 0, 4, 0, TAU);
    g.fill();
    g.font = "bold 17px Georgia, serif";
    g.fillStyle = "rgba(70,48,28,.95)";
    g.fillText("С", 0, -33);
    g.restore();
  // Рамка и сгибы.
  g.strokeStyle = "rgba(83,57,32,.75)";
    g.lineWidth = 3;
    g.strokeRect(9, 9, w - 18, h - 18);
    g.lineWidth = 1;
    g.strokeRect(15, 15, w - 30, h - 30);
  g.fillStyle = "rgba(76,52,30,.1)";
    g.fillRect(w / 2 - 2, 0, 4, h);
    g.fillRect(0, h / 2 - 2, w, 4);
    g.fillStyle = "rgba(255,248,228,.2)";
    g.fillRect(w / 2 + 2, 0, 2, h);
  const vg = g.createRadialGradient(w / 2, h / 2, w * 0.34, w / 2, h / 2, w * 0.72);
    vg.addColorStop(0, "rgba(66,42,20,0)");
    vg.addColorStop(1, "rgba(66,42,20,.35)");
    g.fillStyle = vg;
    g.fillRect(0, 0, w, h);
}
function paintDial(g, w, h) {
  const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#f2e8cb");
    bg.addColorStop(1, "#d8c59a");
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
  g.strokeStyle = "#4b3a25";
    g.lineWidth = 5;
    g.strokeRect(4, 4, w - 8, h - 8);
  g.fillStyle = "#4b3a25";
    g.font = "bold 15px Georgia, serif";
    g.textAlign = "left";
    g.fillText("СВ", 14, 24);
    g.textAlign = "right";
    g.fillText("УКВ", w - 12, 24);
  g.textAlign = "center";
    g.font = "10px Georgia, serif";
    g.fillText("ТИХАЯ ЗАВОДЬ", w / 2, h - 10);
  const x0 = 22, x1 = w - 22, y = h * 0.58;
    g.strokeStyle = "rgba(75,58,37,.7)";
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x0, y);
    g.lineTo(x1, y);
    g.stroke();
  for (let i = 0; i <= 28; i++) { const x = lerp(x0, x1, i / 28); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - (i % 4 === 0 ? 11 : 6)); g.stroke(); if (i % 4 === 0) { g.fillStyle = "#4b3a25"; g.font = "9px Georgia, serif"; g.fillText(String(56 + i), x, y + 15); } }
  g.strokeStyle = "#a33a2c";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(w * 0.64, y + 1);
    g.lineTo(w * 0.7, y - 17);
    g.stroke();
    g.fillStyle = "#a33a2c";
    g.beginPath();
    g.arc(w * 0.7, y - 17, 4, 0, TAU);
    g.fill();
}
function paintLabel(g, w, h) {
  g.fillStyle = "#e7d8b6";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(92,65,38,.7)";
    g.lineWidth = 4;
    g.strokeRect(5, 5, w - 10, h - 10);
  const rng = makeRng(17);
    for (let i = 0; i < 150; i++) { g.fillStyle = rng.chance(0.5) ? "rgba(100,74,42,.08)" : "rgba(255,248,224,.18)"; g.fillRect(rng.range(0, w), rng.range(0, h), rng.range(1, 4), 1); }
  g.fillStyle = "#4d3520";
    g.textAlign = "center";
    g.font = "bold 42px Georgia, serif";
    g.fillText("ЗАПАС", w / 2, 46);
    g.font = "17px Georgia, serif";
    g.fillStyle = "rgba(77,53,32,.86)";
    g.fillText("крупа · соль · сухари", w / 2, 75);
}
function paintNet(g, w, h) {
  g.clearRect(0, 0, w, h);
    g.strokeStyle = "rgba(204,198,160,.95)";
    g.lineWidth = 2.2;
  for (let k = -w; k < w * 2; k += 18) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h, h); g.stroke(); g.beginPath(); g.moveTo(k, 0); g.lineTo(k - h, h); g.stroke(); }
  g.fillStyle = "rgba(238,230,196,.95)";
    for (let y = 0; y <= h; y += 18) for (let x = ((y / 18) % 2) * 9; x <= w; x += 18) { g.beginPath(); g.arc(x, y, 2.1, 0, TAU); g.fill(); }
}

// Полоса ткани по профилю: точки [x,y] в плоскости XY, ширина по Z.
function drape(B, key, pts, zC, width) { for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy); B.box(key, len + 0.016, 0.028, width, (x0 + x1) / 2, (y0 + y1) / 2, zC, 0, 0, Math.atan2(dy, dx)); } }

export function buildPorch(ctx) {
  const group = new THREE.Group();
    group.name = "porch";
  const S = ctx.state || {}, M = ctx.materials, rng = makeRng(3201), B = makeBaker();
  const floor = CABIN.porchDeckY;
  const woodV = ctx.tex.woodFine, woodH = rotTex(ctx, Math.PI / 2);
  const gm = (c, map = woodV, rough = 0.86, extra = {}) => std({ map, color: c, roughness: rough, ...extra });
  // --- материалы -------------------------------------------------------------
  const trimH = gm(0xe6c292, woodH, 0.84), trimV = gm(0xe6c292, woodV, 0.84), trimDarkH = gm(0xa37c52, woodH, 0.9), trimDarkV = gm(0xa37c52, woodV, 0.9);
  const trimPaleH = matte(0xe7d2ab, { roughness: 0.82 }), trimPaleV = matte(0xe4cfa7, { roughness: 0.82 });
  const deckH = gm(0xd6af7f, woodH, 0.86), deckAlt = gm(0xc09869, woodH, 0.88), deckDark = gm(0x8e6c48, woodH, 0.9);
  const plaid = std({ map: ctx.tex.plaid, color: 0xfff0dd, roughness: 0.96 }), linen = std({ map: ctx.tex.linen, color: 0xfff3dc, roughness: 0.95 });
  const canvasCoat = std({ map: ctx.tex.canvas, color: 0xf8bb4e, roughness: 0.83 }), canvasCoatDark = std({ map: ctx.tex.canvas, color: 0xc08a38, roughness: 0.88 });
  const pack = std({ map: ctx.tex.canvas, color: 0xb4bd8d, roughness: 0.9 }), packDark = std({ map: ctx.tex.canvas, color: 0x7f8965, roughness: 0.92 });
  const rubber = std({ color: 0x3d4638, roughness: 0.52, metalness: 0.03 }), rubberDark = std({ color: 0x262b25, roughness: 0.6 }), soleMat = std({ color: 0x1b1d1a, roughness: 0.82 });
  const rubberBrown = std({ color: 0x4a3a2c, roughness: 0.56 }), mud = matte(0x54432f, { roughness: 1 });
  const leather = M.leather, leatherDark = M.leatherDark, iron = M.iron, ironRough = M.ironRough, brass = M.brass, copper = M.copper, steel = M.steel, rope = M.rope;
    const twine = matte(0xba9c6d, { roughness: 1 });
  const felt = std({ map: ctx.tex.linen, color: 0xd6c29a, roughness: 0.96 }), feltDark = std({ map: ctx.tex.linen, color: 0x9a835e, roughness: 0.96 });
  const wickerTex = canvasTexture(256, 256, paintWicker);
    const wicker = std({ map: repeatTexture(wickerTex, 2, 1), color: 0xffffff, roughness: 0.95 });
    const wickerDark = matte(0x775632, { roughness: 0.94 });
  const leafG = matte(0x56753f, { roughness: 0.93 }), leafPale = matte(0x8ea45e, { roughness: 0.93 }), leafDeep = matte(0x355238, { roughness: 0.94 });
  const cabbage = matte(0x9fb26e, { roughness: 0.9 }), potato = matte(0xb28a5d, { roughness: 0.94 }), carrot = matte(0xd27a38, { roughness: 0.86 });
  const mushCap = matte(0x8a5a3a, { roughness: 0.9 }), mushStem = matte(0xe2cfad, { roughness: 0.92 }), garlic = matte(0xe6d8b7, { roughness: 0.9 }), chili = matte(0xb53a2b, { roughness: 0.74 }), paperWrap = matte(0xd6bf94, { roughness: 0.95 });
  const enamelCream = std({ color: 0xe9dfc7, roughness: 0.4, metalness: 0.06 }), enamelBlue = std({ color: 0x416472, roughness: 0.42, metalness: 0.06 }), enamelRed = std({ color: 0xa44736, roughness: 0.46, metalness: 0.08 }), enamelDark = matte(0x2a2c29, { roughness: 0.6 });
  const radioWood = gm(0xc09362, woodH, 0.64), radioDark = matte(0x37271a, { roughness: 0.72 }), speakerCloth = std({ map: ctx.tex.canvas, color: 0x6d5a40, roughness: 0.96 });
  const castIron = std({ color: 0x2a2b2c, roughness: 0.6, metalness: 0.55 }), soot = matte(0x1e1c19, { roughness: 0.95 }), cork = matte(0xb99063, { roughness: 0.92 });
  const mapTex = canvasTexture(512, 384, paintMap, { clamp: true }), dialTex = canvasTexture(160, 96, paintDial, { clamp: true }), labelTex = canvasTexture(256, 96, paintLabel, { clamp: true });
  const netTex = canvasTexture(128, 128, paintNet);
    netTex.repeat.set(2, 1.4);
  const mapMat = new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.9, side: THREE.DoubleSide });
  const dialMat = new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.55, emissiveMap: dialTex, emissive: new THREE.Color(0xffc87a), emissiveIntensity: 0.22 });
  const labelMat = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.92 });
  const netMat = new THREE.MeshBasicMaterial({ map: netTex, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false, color: 0xd8d2b6 });
  const mats = { trimH, trimV, trimDarkH, trimDarkV, trimPaleH, trimPaleV, deckH, deckAlt, deckDark, plaid, linen, canvasCoat, canvasCoatDark, pack, packDark, rubber, rubberDark, rubberBrown, soleMat, mud, leather, leatherDark, iron, ironRough, brass, copper, steel, rope, twine, felt, feltDark, wicker, wickerDark, leafG, leafPale, leafDeep, cabbage, potato, carrot, mushCap, mushStem, garlic, chili, paperWrap, enamelCream, enamelBlue, enamelRed, enamelDark, radioWood, radioDark, speakerCloth, castIron, soot, cork };

  // ===== Скамья у левых перил: плед, подушки, рюкзак ================================
  for (let i = 0; i < 3; i++) B.box(i === 1 ? "deckAlt" : "deckH", 0.13, 0.05, 1.08, -5.765 + i * 0.14, 0.695, 0.86);
  B.box("trimDarkH", 0.036, 0.085, 1.0, -5.447, 0.652, 0.86);
  for (const lx of [-5.77, -5.455]) for (const lz of [0.37, 1.35]) B.box("trimV", 0.062, 0.4, 0.062, lx, 0.49, lz);
  B.box("trimDarkH", 0.045, 0.05, 1.0, -5.45, 0.455, 0.86);
  for (const lz of [0.263, 1.385]) { B.box("trimV", 0.06, 0.47, 0.07, -5.83, 0.885, lz); B.box("trimDarkH", 0.45, 0.046, 0.06, -5.60, 0.925, lz); B.box("trimV", 0.052, 0.23, 0.06, -5.445, 0.81, lz); B.sphere("trimDarkH", 0.038, -5.372, 0.925, lz, 1, 1, 0.9, 8, 5); }
  B.box("trimDarkH", 0.44, 0.06, 0.135, -5.635, 0.668, 0.292);
  for (const by of [0.84, 0.935, 1.03]) B.box("trimH", 0.032, 0.075, 1.06, -5.832, by, 0.86);
  B.box("trimH", 0.078, 0.052, 1.16, -5.832, 1.087, 0.86);
  // Клетчатый плед, перекинутый через спинку и свисающий с сиденья.
  drape(B, "plaid", [[-5.866, 1.122], [-5.795, 1.125], [-5.77, 0.995], [-5.74, 0.865], [-5.69, 0.775], [-5.55, 0.742], [-5.426, 0.735], [-5.407, 0.64], [-5.42, 0.51]], 0.86, 0.32);
  drape(B, "linen", [[-5.865, 1.125], [-5.804, 1.132]], 0.86, 0.325);
  for (let k = 0; k < 8; k++) B.box("linen", 0.018, 0.068, 0.021, -5.42 + rng.jitter(0.004), 0.484 + rng.jitter(0.005), 0.715 + k * 0.041, 0.1, 0, rng.jitter(0.14));
  // Сложенный плед, на котором стоит рюкзак.
  B.box("plaid", 0.33, 0.054, 0.36, -5.61, 0.746, 0.45);
    B.box("linen", 0.3, 0.024, 0.34, -5.606, 0.779, 0.45);
    B.box("plaid", 0.315, 0.042, 0.34, -5.6, 0.812, 0.455, 0, 0, 0.02);
  // Рюкзак: оливковый брезент, кожаные ремни, пряжки, скатка и кружка.
  B.sphere("pack", 1, -5.63, 1.015, 0.45, 0.088, 0.19, 0.158, 14, 10);
    B.box("packDark", 0.155, 0.17, 0.265, -5.628, 0.915, 0.45);
  B.box("packDark", 0.165, 0.04, 0.3, -5.625, 1.168, 0.45, 0, 0, 0.06);
    B.box("packDark", 0.038, 0.13, 0.21, -5.535, 0.94, 0.45);
  for (const z of [0.35, 0.55]) { B.box("leather", 0.022, 0.27, 0.04, -5.548, 1.04, z, 0, 0, 0.03); B.box("brass", 0.03, 0.04, 0.05, -5.535, 1.035, z); B.box("leather", 0.18, 0.022, 0.038, -5.61, 1.177, z, 0, 0, 0.06); }
  B.sphere("packDark", 1, -5.625, 0.955, 0.607, 0.062, 0.085, 0.036, 10, 7);
    B.box("leather", 0.09, 0.028, 0.022, -5.62, 1.008, 0.628);
    B.sphere("brass", 0.016, -5.62, 1.0, 0.642, 1, 1, 0.7, 8, 5);
  B.cyl("plaid", 0.047, 0.047, 0.285, 12, -5.63, 1.215, 0.46, Math.PI / 2, 0, 0);
    for (const z of [0.37, 0.55]) B.torus("leather", 0.048, 0.011, 6, 14, -5.63, 1.215, z);
  B.torus("leather", 0.045, 0.012, 6, 14, -5.665, 1.22, 0.45, 0, Math.PI / 2, 0, 1.4);
  B.cyl("enamelBlue", 0.04, 0.035, 0.07, 10, -5.54, 1.075, 0.62);
    B.torus("enamelBlue", 0.032, 0.01, 6, 12, -5.54, 1.1, 0.62, 0, 0, 0, Math.PI);
    B.torus("leather", 0.043, 0.011, 6, 14, -5.56, 1.075, 0.625, Math.PI / 2, 0, 0);
  // Клетчатая подушка с льняной окантовкой и пуговицей.
  B.put("linen", new THREE.SphereGeometry(1, 16, 10), -5.672, 0.878, 1.16, 0, 0.12, 0.32, 0.088, 0.185, 0.2);
  B.put("plaid", new THREE.SphereGeometry(1, 16, 10), -5.666, 0.878, 1.16, 0, 0.12, 0.32, 0.092, 0.176, 0.188);
  B.sphere("brass", 0.02, -5.584, 0.885, 1.16, 1, 1, 0.7, 8, 5);
    B.torus("brass", 0.024, 0.007, 6, 12, -5.588, 0.885, 1.16, 0, Math.PI / 2, 0.32);

  // ===== Вешалка у двери: куртка-дождевик, шляпа, болотники =========================
  B.box("trimH", 0.94, 0.09, 0.084, -4.88, 2.045, -0.18);
  for (const px of [-5.29, -4.51]) {
    B.box("iron", 0.05, 0.16, 0.03, px, 2.045, -0.13);
    B.cyl("iron", 0.016, 0.016, 0.19, 8, px, 2.045, -0.219, Math.PI / 2);
    B.sphere("brass", 0.018, px, 2.045, -0.117, 1, 1, 0.7, 7, 5);
  }
  for (const px of [-5.07, -4.84, -4.59]) { B.cyl("iron", 0.023, 0.014, 0.16, 8, px, 2.02, -0.07, Math.PI / 2); B.sphere("iron", 0.027, px, 2.02, 0.012, 1, 1, 1, 8, 5); }
  // Шляпа висит на кожаном ремешке.
  const hatG = new THREE.Group();
    hatG.name = "hat";
    hatG.position.set(-4.59, 1.79, -0.03);
    hatG.rotation.set(1.38, -0.08, -0.15);
    group.add(hatG);
    const HB = makeBaker();
  HB.cyl("felt", 0.19, 0.2, 0.024, 20, 0, 0, 0);
    HB.cyl("felt", 0.098, 0.118, 0.125, 16, 0, 0.073, 0);
    HB.sphere("felt", 1, 0, 0.14, 0, 0.096, 0.038, 0.102, 14, 7);
  HB.cyl("leatherDark", 0.116, 0.119, 0.034, 16, 0, 0.04, 0);
    HB.box("brass", 0.042, 0.036, 0.012, 0.045, 0.04, 0.118);
    HB.sphere("brass", 0.014, 0.045, 0.04, 0.127, 1, 1, 0.7, 7, 5);
  HB.box("feltDark", 0.07, 0.02, 0.2, 0.115, 0.095, -0.01, 0.16, 0.35, 0.28);
    HB.box("leafPale", 0.024, 0.012, 0.15, 0.081, 0.085, 0.05, 0.2, 0.55, 0.5);
    HB.box("leafDeep", 0.02, 0.01, 0.12, 0.062, 0.074, 0.07, 0.25, 0.62, 0.7);
  for (const s of [-1, 1]) rod(B, "leather", [-4.59 + s * 0.072, 1.939, -0.058], [-4.59, 2.044, -0.04], 0.01, 6);
  HB.build(hatG, { felt, feltDark, leatherDark, leather, brass, leafPale, leafDeep }, { prefix: "hat_" });
  // Куртка-дождевик на плечиках (качается на крючке).
  const coatPivot = new THREE.Group();
    coatPivot.name = "coat";
    coatPivot.position.set(-5.07, 2.005, -0.07);
    group.add(coatPivot);
    const CB = makeBaker();
  CB.box("canvasCoat", 0.38, 0.74, 0.11, 0, -0.48, 0.03);
    CB.sphere("canvasCoat", 1, 0, -0.115, 0.03, 0.225, 0.11, 0.095, 12, 7);
    CB.box("canvasCoatDark", 0.41, 0.085, 0.12, 0, -0.83, 0.035);
  for (const s of [-1, 1]) { CB.box("canvasCoat", 0.105, 0.55, 0.112, s * 0.225, -0.43, 0.03, 0, 0, s * 0.10); CB.box("canvasCoatDark", 0.11, 0.11, 0.12, s * 0.258, -0.72, 0.032, 0, 0, s * 0.08); CB.sphere("canvasCoat", 1, s * 0.27, -0.79, 0.04, 0.06, 0.05, 0.066, 9, 6); CB.box("leatherDark", 0.115, 0.028, 0.125, s * 0.251, -0.665, 0.032, 0, 0, s * 0.09); CB.box("leatherDark", 0.085, 0.13, 0.03, s * 0.155, -0.56, 0.09, 0, 0, s * 0.08); }
  CB.box("leatherDark", 0.31, 0.08, 0.125, 0, -0.075, 0.03);
    CB.box("canvasCoat", 0.15, 0.115, 0.05, -0.085, -0.06, 0.09, 0, 0, 0.22);
    CB.box("canvasCoat", 0.15, 0.115, 0.05, 0.085, -0.06, 0.09, 0, 0, -0.22);
  CB.box("plaid", 0.075, 0.7, 0.022, 0, -0.47, 0.089);
    CB.box("canvasCoatDark", 0.20, 0.06, 0.02, 0.095, -0.3, 0.092);
  for (const by of [-0.29, -0.47, -0.65]) { CB.sphere("brass", 0.018, 0.028, by, 0.104, 1, 1, 0.7, 8, 5); }
  CB.box("leatherDark", 0.385, 0.046, 0.122, 0, -0.45, 0.03);
    CB.box("brass", 0.05, 0.058, 0.018, 0.0, -0.45, 0.097);
    CB.box("brass", 0.026, 0.034, 0.022, 0.0, -0.45, 0.1);
  CB.torus("iron", 0.035, 0.008, 6, 14, 0, 0.0, 0.0, 0, 0, 0, Math.PI);
    rod(CB, "leather", [0, -0.02, 0.0], [0, -0.08, 0.02], 0.012, 6);
  CB.build(coatPivot, { canvasCoat, canvasCoatDark, plaid, leather, leatherDark, brass, iron }, { prefix: "coat_" });

  // ===== Болотники на просушке у стены ==============================================
  const waderG = new THREE.Group();
    waderG.name = "waders";
    waderG.position.set(-4.49, floor, 0.015);
    waderG.rotation.y = -0.08;
    group.add(waderG);
    const WB = makeBaker();
  for (const s of [-1, 1]) {
    WB.box("soleMat", 0.132, 0.034, 0.3, s * 0.088, 0.017, 0.075);
      WB.box("soleMat", 0.115, 0.026, 0.085, s * 0.088, 0.04, -0.035);
    WB.sphere("rubber", 1, s * 0.088, 0.085, 0.07, 0.068, 0.058, 0.14, 12, 8);
      WB.sphere("rubber", 1, s * 0.088, 0.078, 0.195, 0.065, 0.05, 0.065, 11, 7);
    WB.cyl("rubber", 0.066, 0.079, 0.76, 12, s * 0.088, 0.48, -0.01);
    for (const yy of [0.17, 0.25, 0.33]) WB.torus("rubberDark", 0.074, 0.011, 6, 14, s * 0.088, yy, -0.01, Math.PI / 2, 0, 0);
    WB.sphere("mud", 0.032, s * 0.088 + rng.jitter(0.03), 0.045, 0.2, 1.3, 0.5, 1.6, 7, 5);
  }
  WB.box("rubber", 0.36, 0.2, 0.145, 0, 0.895, -0.012);
    WB.box("rubberDark", 0.37, 0.035, 0.155, 0, 0.795, -0.012);
  WB.box("canvasCoatDark", 0.31, 0.205, 0.035, 0, 0.955, 0.072);
    WB.box("canvasCoat", 0.24, 0.085, 0.025, 0, 0.905, 0.092);
  WB.cyl("rubber", 0.062, 0.066, 0.37, 12, 0, 1.065, -0.012, 0, 0, Math.PI / 2);
    WB.torus("rubberDark", 0.058, 0.015, 6, 16, 0.15, 1.065, -0.012, 0, Math.PI / 2, 0);
    WB.torus("rubberDark", 0.058, 0.015, 6, 16, -0.15, 1.065, -0.012, 0, Math.PI / 2, 0);
  for (const s of [-1, 1]) { WB.box("canvasCoatDark", 0.045, 0.48, 0.022, s * 0.155, 0.82, 0.07, 0, 0, s * 0.11); WB.box("brass", 0.055, 0.036, 0.022, s * 0.16, 0.76, 0.082); WB.sphere("brass", 0.013, s * 0.16, 0.76, 0.094, 1, 1, 0.7, 7, 5); WB.box("leather", 0.032, 0.09, 0.014, s * 0.132, 1.025, 0.095, 0, 0, -s * 0.2); }
  WB.box("leather", 0.16, 0.03, 0.014, 0, 0.955, 0.074);
    WB.sphere("brass", 0.018, 0, 1.0, 0.094, 1, 1, 0.7, 8, 5);
  WB.build(waderG, { rubber, rubberDark, soleMat, mud, canvasCoat, canvasCoatDark, leather, brass }, { prefix: "waders_" });
  // ===== Резиновые сапоги у ступеней и свёрнутая верёвка ============================
  const bootMats = { rubber, rubberBrown, rubberDark, soleMat, sole: soleMat, canvasCoat, canvasCoatDark, mud, leather, brass };
  const bootA = makeBoot(bootMats, "rubber");
    bootA.position.set(-3.38, floor, 1.52);
    bootA.rotation.y = -0.2;
    group.add(bootA);
  const bootB = makeBoot(bootMats, "rubberBrown");
    bootB.position.set(-3.17, floor, 1.50);
    bootB.rotation.y = 0.26;
    group.add(bootB);
  for (const [x, z, r] of [[-3.3, 1.65, 0.16], [-3.13, 1.62, 0.12]]) B.put("mud", new THREE.SphereGeometry(1, 10, 4), x, 0.306, z, 0, 0, 0, r, 0.008, r * 0.7);
  const coilC = [-3.83, floor - 0.007, 1.51];
  for (let k = 0; k < 4; k++) B.torus(k % 2 ? "paperWrap" : "rope", 0.158 - k * 0.008, 0.027, 7, 22, coilC[0] + rng.jitter(0.012), coilC[1] + 0.034 + k * 0.044, coilC[2] + rng.jitter(0.014), Math.PI / 2, 0, rng.jitter(0.12));
  B.torus("rope", 0.055, 0.017, 6, 14, coilC[0] + 0.091, coilC[1] + 0.105, coilC[2] + 0.02, 0, 0.6, 0.2);
  rod(B, "rope", [-3.72, 0.33, 1.62], [-3.62, 0.318, 1.72], 0.025, 7, 0.022);
    rod(B, "rope", [-3.62, 0.318, 1.72], [-3.49, 0.314, 1.7], 0.022, 7, 0.019);
    rod(B, "rope", [-3.49, 0.314, 1.7], [-3.42, 0.312, 1.6], 0.019, 7, 0.014);

  // ===== Плетёная корзина с грибами и овощами =======================================
  const bx = -5.07, bz = 1.47;
  B.cyl("wicker", 0.228, 0.158, 0.27, 16, bx, 0.435, bz);
    B.torus("wickerDark", 0.228, 0.024, 8, 24, bx, 0.568, bz, Math.PI / 2, 0, 0);
    B.torus("wickerDark", 0.16, 0.02, 7, 20, bx, 0.31, bz, Math.PI / 2, 0, 0);
  for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; rod(B, "wickerDark", [bx + Math.cos(a) * 0.162, 0.315, bz + Math.sin(a) * 0.162], [bx + Math.cos(a) * 0.229, 0.562, bz + Math.sin(a) * 0.229], 0.009, 5); }
  B.torus("wickerDark", 0.205, 0.024, 7, 22, bx, 0.568, bz, 0, 0.52, 0, Math.PI);
    B.torus("rope", 0.206, 0.007, 6, 22, bx, 0.572, bz, 0, 0.52, 0, Math.PI);
  B.box("linen", 0.23, 0.028, 0.16, bx - 0.02, 0.578, bz + 0.085, -0.1, 0, 0.04);
    B.box("linen", 0.21, 0.16, 0.026, bx - 0.035, 0.505, bz + 0.17, 0.08, 0.1, 0.06);
  // Грибы, морковь, капуста и картофель в корзине.
  for (const [mx, my, mz, ms] of [[-5.14, 0.625, 1.46, 1.0], [-5.03, 0.64, 1.4, 0.85], [-5.0, 0.63, 1.54, 0.78]]) { B.cyl("mushStem", 0.022 * ms, 0.03 * ms, 0.095 * ms, 8, mx, my - 0.035, mz, rng.jitter(0.18), 0, rng.jitter(0.18)); B.sphere("mushCap", 1, mx, my + 0.025, mz, 0.07 * ms, 0.036 * ms, 0.07 * ms, 11, 6); B.sphere("mushStem", 0.03 * ms, mx, my + 0.05, mz, 1, 0.3, 1, 8, 4); }
  for (const [cx, cz, s] of [[-5.145, 1.58, 0.082], [-5.17, 1.52, 0.06]]) { B.sphere("cabbage", 1, cx, 0.625, cz, s, s * 0.85, s, 12, 8); for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.4; B.sphere("leafPale", 1, cx + Math.cos(a) * s * 0.55, 0.61, cz + Math.sin(a) * s * 0.55, s * 1.05, s * 0.35, s * 0.7, 8, 5); } }
  for (const [px, py, pz, s] of [[-4.985, 0.605, 1.37, 0.065], [-4.955, 0.59, 1.47, 0.058]]) B.sphere("potato", 1, px, py, pz, s, s * 0.72, s * 1.25, 9, 6);
  for (const [ax, ay, az, dx, dy, dz] of [[-5.09, 0.62, 1.45, 0.09, 0.06, -0.08], [-5.06, 0.63, 1.52, 0.1, 0.03, -0.03], [-5.0, 0.6, 1.47, 0.1, 0.04, 0.05]]) { rod(B, "carrot", [ax, ay, az], [ax + dx, ay + dy, az + dz], 0.028, 8, 0.007); for (let k = 0; k < 3; k++) rod(B, "leafG", [ax - dx * 0.1, ay - dy * 0.1, az - dz * 0.1], [ax - dx * 0.55 + rng.jitter(0.04), ay + 0.14 + rng.jitter(0.04), az - dz * 0.55 + rng.jitter(0.04)], 0.008, 5, 0.004); }

  // ===== Ящик с припасами у стены слева от двери =====================================
  const crateX = -5.015, crateZ = 0.093;
  for (const y of [0.345, 0.455, 0.565]) {
    for (const s of [-1, 1]) {
      B.box("deckAlt", 0.56, 0.085, 0.028, crateX, y, crateZ + s * 0.145);
      B.box("deckDark", 0.028, 0.085, 0.266, crateX + s * 0.265, y, crateZ);
    }
  }
  for (const dx of [-0.25, 0, 0.25]) for (const s of [-1, 1]) {
    B.box("trimDarkV", 0.042, 0.34, 0.034, crateX + dx, 0.47, crateZ + s * 0.16);
    for (const y of [0.36, 0.56]) B.sphere("ironRough", 0.012, crateX + dx, y, crateZ + s * 0.18, 1, 1, 0.6, 6, 4);
  }
  B.box("deckDark", 0.52, 0.032, 0.28, crateX, floor + 0.016, crateZ);
  B.box("paperWrap", 0.49, 0.19, 0.255, crateX, 0.425, crateZ);
  B.box("trimDarkH", 0.272, 0.112, 0.023, crateX, 0.455, crateZ + 0.185);
  const labelMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.094), labelMat);
  labelMesh.name = "crateLabel"; labelMesh.position.set(crateX, 0.455, crateZ + 0.198); group.add(labelMesh);
  for (const dx of [-0.155, 0.003]) {
    const x = crateX + dx;
    B.sphere("cabbage", 1, x, 0.585, crateZ + 0.02, 0.082, 0.074, 0.082, 12, 8);
    for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.5; B.sphere("leafPale", 1, x + Math.cos(a) * 0.04, 0.576, crateZ + 0.02 + Math.sin(a) * 0.04, 0.067, 0.032, 0.049, 8, 5); }
  }
  for (const dx of [0.102, 0.196]) B.sphere("potato", 1, crateX + dx, 0.556, crateZ + 0.069, 0.054, 0.042, 0.06, 9, 6);
  for (const z of [crateZ - 0.06, crateZ + 0.025]) {
    const stalk = [crateX + 0.025, 0.643, z];
    rod(B, "carrot", stalk, [crateX + 0.198, 0.585, z + 0.044], 0.026, 8, 0.006);
    for (let k = 0; k < 3; k++) rod(B, "leafG", stalk, [crateX - 0.025 + rng.jitter(0.04), 0.74 + rng.jitter(0.04), z + rng.jitter(0.04)], 0.008, 5, 0.004);
  }
  B.box("plaid", 0.17, 0.035, 0.2, crateX - 0.163, 0.664, crateZ, 0.06, 0.25, 0.05);
  B.box("linen", 0.16, 0.028, 0.19, crateX - 0.163, 0.691, crateZ, 0.1, 0.22, 0.04);
  B.cyl("enamelCream", 0.048, 0.048, 0.13, 12, crateX + 0.166, 0.583, crateZ - 0.075);
  B.cyl("enamelCream", 0.053, 0.053, 0.022, 12, crateX + 0.166, 0.657, crateZ - 0.075);
  B.torus("ironRough", 0.053, 0.008, 6, 14, crateX + 0.166, 0.652, crateZ - 0.075, Math.PI / 2);
  B.box("paperWrap", 0.07, 0.045, 0.012, crateX + 0.166, 0.585, crateZ - 0.025);

  // ===== Столик: радиоприёмник, котелок, термос, кружки, карта ========================
  const TX = -1.52, TY = 0.7425;
  for (let i = 0; i < 3; i++) B.box(i === 1 ? "deckAlt" : "deckH", 0.82, 0.045, 0.15, TX, TY - 0.0225, 0.505 + i * 0.155, 0, rng.jitter(0.006), 0);
  for (const x of [-1.89, -1.15]) for (const z of [0.47, 0.85]) B.box("trimV", 0.055, 0.41, 0.055, x, 0.50, z);
  for (const z of [0.47, 0.85]) B.box("trimH", 0.7, 0.06, 0.03, TX, 0.668, z);
  B.box("trimH", 0.71, 0.032, 0.032, TX, 0.46, 0.85);
    B.box("trimDarkH", 0.7, 0.072, 0.028, TX, 0.68, 0.872);
    B.sphere("brass", 0.019, TX, 0.68, 0.892, 1, 1, 0.7, 8, 5);
  B.box("trimDarkH", 0.65, 0.028, 0.25, TX, 0.70, 0.655);
  // Клетчатая салфетка, свисающая с переднего края (качается).
  const napkin = new THREE.Group();
    napkin.name = "napkin";
    napkin.position.set(-1.214, TY + 0.004, 0.89);
    group.add(napkin);
    const NB = makeBaker();
  NB.box("plaid", 0.19, 0.31, 0.018, 0, -0.145, 0.012);
    NB.box("linen", 0.196, 0.026, 0.02, 0, -0.292, 0.014);
    for (let k = 0; k < 7; k++) NB.box("linen", 0.018, 0.06, 0.012, -0.086 + k * 0.028, -0.335, 0.014, 0, 0, rng.jitter(0.12));
  B.box("plaid", 0.19, 0.009, 0.18, -1.214, TY + 0.004, 0.803);
  NB.build(napkin, { plaid, linen }, { prefix: "napkin_" });
  napkin.rotation.x = -0.12;
  // Радиоприёмник «Тихая заводь».
  const radioG = new THREE.Group();
    radioG.name = "radio";
    radioG.position.set(-1.49, TY, 0.60);
    radioG.rotation.y = 0.1;
    group.add(radioG);
    const RB = makeBaker();
  for (const [fx, fz] of [[-0.13, -0.045], [0.13, -0.045], [-0.13, 0.045], [0.13, 0.045]]) RB.cyl("radioDark", 0.017, 0.021, 0.03, 8, fx, 0.015, fz);
  RB.box("radioWood", 0.35, 0.225, 0.135, 0, 0.14, 0);
    RB.box("radioDark", 0.335, 0.195, 0.014, 0, 0.14, 0.07);
    RB.box("radioWood", 0.365, 0.026, 0.152, 0, 0.262, 0);
    RB.box("trimH", 0.34, 0.02, 0.006, 0, 0.218, 0.08);
  RB.box("speakerCloth", 0.166, 0.136, 0.008, -0.08, 0.14, 0.078);
    for (let k = 0; k < 6; k++) RB.box("brass", 0.17, 0.008, 0.014, -0.08, 0.079 + k * 0.025, 0.086);
    RB.torus("radioWood", 0.077, 0.012, 6, 18, -0.08, 0.14, 0.082);
    RB.torus("brass", 0.064, 0.003, 5, 16, -0.08, 0.14, 0.091);
  RB.box("brass", 0.122, 0.09, 0.012, 0.085, 0.182, 0.078);
    const dial = new THREE.Mesh(new THREE.PlaneGeometry(0.104, 0.064), dialMat);
    dial.name = "radioDial";
    dial.position.set(0.085, 0.182, 0.086);
    radioG.add(dial);
  for (const kx of [0.052, 0.118]) { RB.cyl("brass", 0.021, 0.021, 0.026, 10, kx, 0.106, 0.089, Math.PI / 2, 0, 0); RB.cyl("radioDark", 0.012, 0.012, 0.012, 8, kx, 0.106, 0.105, Math.PI / 2, 0, 0); RB.box("brass", 0.006, 0.005, 0.008, kx, 0.124, 0.104); }
  RB.box("brass", 0.085, 0.017, 0.006, 0.03, 0.058, 0.079);
    for (let k = 0; k < 3; k++) RB.sphere("radioDark", 0.004, 0.0 + k * 0.018, 0.058, 0.083, 1, 1, 1, 5, 3);
  RB.torus("leatherDark", 0.098, 0.014, 7, 18, 0, 0.268, 0, 0, 0, 0, Math.PI);
    RB.box("leatherDark", 0.03, 0.014, 0.14, 0.098, 0.268, 0);
  rod(RB, "steel", [0.13, 0.262, -0.045], [0.165, 0.46, -0.065], 0.007, 6, 0.005);
    rod(RB, "steel", [0.165, 0.46, -0.065], [0.195, 0.55, -0.075], 0.004, 6, 0.002);
    RB.sphere("brass", 0.011, 0.195, 0.55, -0.075, 1, 1, 1, 7, 5);
  RB.build(radioG, { radioWood, radioDark, speakerCloth, brass, leatherDark, steel, trimH }, { prefix: "radio_" });
  // Чугунный котелок на таганке.
  B.torus("castIron", 0.098, 0.012, 6, 18, -1.82, TY + 0.005, 0.575, Math.PI / 2, 0, 0);
  B.sphere("castIron", 1, -1.82, TY + 0.068, 0.575, 0.086, 0.068, 0.086, 14, 8);
    B.sphere("castIron", 1, -1.82, TY + 0.13, 0.575, 0.073, 0.03, 0.073, 12, 6);
    B.sphere("soot", 0.02, -1.82, TY + 0.168, 0.575, 1, 0.9, 1, 8, 5);
  rod(B, "castIron", [-1.748, TY + 0.073, 0.575], [-1.675, TY + 0.13, 0.585], 0.025, 8, 0.015);
    B.torus("castIron", 0.082, 0.012, 6, 16, -1.82, TY + 0.105, 0.575, 0, 0, 0, Math.PI);
    B.torus("soot", 0.084, 0.014, 6, 16, -1.82, TY + 0.008, 0.575, Math.PI / 2, 0, 0);
  // Термос с кружкой-крышкой.
  const thx = -1.21, thz = 0.575;
    B.cyl("enamelRed", 0.052, 0.057, 0.255, 14, thx, TY + 0.132, thz);
    B.cyl("steel", 0.055, 0.055, 0.04, 14, thx, TY + 0.02, thz);
    B.cyl("steel", 0.053, 0.057, 0.03, 14, thx, TY + 0.268, thz);
    B.cyl("enamelCream", 0.045, 0.047, 0.072, 14, thx, TY + 0.32, thz);
    B.torus("steel", 0.046, 0.007, 6, 14, thx, TY + 0.356, thz, Math.PI / 2, 0, 0);
    B.box("linen", 0.062, 0.06, 0.012, thx, TY + 0.15, thz + 0.054);
    B.box("enamelCream", 0.05, 0.018, 0.014, thx, TY + 0.165, thz + 0.058);
  B.torus("steel", 0.044, 0.009, 6, 16, thx + 0.06, TY + 0.15, thz, 0, 0, 0, Math.PI * 1.15);
  // Эмалированные кружки.
  const mug = (x, z, colorKey, base) => {
    B.put(colorKey, new THREE.CylinderGeometry(0.046, 0.039, 0.088, 14, 1, true), x, base + 0.044, z);
    B.torus(colorKey, 0.045, 0.006, 6, 16, x, base + 0.088, z, Math.PI / 2);
    B.cyl("soot", 0.045, 0.041, 0.012, 12, x, base + 0.075, z);
    B.torus(colorKey, 0.031, 0.008, 6, 14, x + 0.043, base + 0.046, z, 0, 0, -Math.PI / 2, Math.PI * 1.05);
    B.sphere("radioWood", 0.01, x - 0.02, base + 0.03, z + 0.037, 1, 1, 0.4, 6, 4);
  };
  mug(-1.74, 0.80, "enamelCream", TY);
  mug(-1.25, 0.815, "enamelBlue", TY + 0.009);
  // Карта на столе, компас и карандаш.
  B.box("leatherDark", 0.305, 0.016, 0.22, -1.47, TY + 0.01, 0.80, 0, 0.14, 0);
    for (let k = 0; k < 3; k++) B.box("paperWrap", 0.3, 0.004, 0.018, -1.46, TY + 0.019, 0.71 + k * 0.01, 0, 0.14, 0);
  const mapMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.215), mapMat);
    mapMesh.name = "map";
    mapMesh.rotation.set(-Math.PI / 2, 0, 0.15);
    mapMesh.position.set(-1.47, TY + 0.022, 0.805);
    mapMesh.receiveShadow = true;
    group.add(mapMesh);
  B.cyl("brass", 0.028, 0.03, 0.014, 14, -1.37, TY + 0.034, 0.855);
    B.cyl("enamelCream", 0.023, 0.023, 0.005, 12, -1.37, TY + 0.041, 0.855);
    B.box("chili", 0.006, 0.007, 0.042, -1.369, TY + 0.047, 0.855, 0, 0.55, 0);
    B.box("ironRough", 0.007, 0.006, 0.018, -1.368, TY + 0.047, 0.84, 0, 0.55, 0);
  rod(B, "carrot", [-1.87, TY + 0.007, 0.737], [-1.72, TY + 0.007, 0.722], 0.007, 6, 0.007);
    B.sphere("radioDark", 0.013, -1.714, TY + 0.007, 0.721, 1, 0.7, 1, 6, 4);
    B.cone("paperWrap", 0.007, 0.02, 6, -1.876, TY + 0.007, 0.738, 0, 0, Math.PI / 2);

  // ===== Фонарь «летучая мышь» на полу крыльца ======================================
  const hurricane = new THREE.Group();
    hurricane.name = "hurricaneLantern";
    hurricane.position.set(-0.84, floor, 0.42);
    hurricane.rotation.y = 0.38;
    group.add(hurricane);
    const HL = makeBaker();
  const hRedMat = std({ color: 0x9c3d2f, roughness: 0.46, metalness: 0.14 }), hIronMat = std({ color: 0x2a2927, roughness: 0.56, metalness: 0.5 });
  const hGlassMat = new THREE.MeshStandardMaterial({ color: 0xc78a42, emissive: new THREE.Color(0xffb45a), emissiveIntensity: 1.6, roughness: 0.18, metalness: 0.04, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });
  const hFlameMat = new THREE.MeshStandardMaterial({ color: 0xfff0c8, emissive: new THREE.Color(0xffb350), emissiveIntensity: 2.6, roughness: 0.4 });
  for (const [fx, fz] of [[-0.06, 0.045], [0.06, 0.045], [0, -0.07]]) HL.cyl("hIron", 0.016, 0.02, 0.02, 8, fx, 0.01, fz);
  HL.cyl("hRed", 0.082, 0.075, 0.105, 14, 0, 0.068, 0);
    HL.torus("hBrass", 0.081, 0.009, 6, 18, 0, 0.03, 0, Math.PI / 2, 0, 0);
    HL.torus("hBrass", 0.083, 0.008, 6, 18, 0, 0.108, 0, Math.PI / 2, 0, 0);
    HL.cyl("hBrass", 0.021, 0.023, 0.02, 8, 0.066, 0.113, 0.032);
  HL.cyl("hIron", 0.075, 0.086, 0.026, 12, 0, 0.137, 0);
    HL.torus("hIron", 0.07, 0.011, 6, 16, 0, 0.155, 0, Math.PI / 2, 0, 0);
  HL.sphere("hGlass", 1, 0, 0.222, 0, 0.068, 0.088, 0.068, 14, 9);
    HL.cyl("hGlass", 0.046, 0.064, 0.115, 14, 0, 0.292, 0);
    HL.cyl("hIron", 0.038, 0.05, 0.03, 12, 0, 0.352, 0);
  HL.sphere("hFlame", 0.022, 0, 0.237, 0, 1, 1.7, 1, 8, 6);
    HL.sphere("hFlame", 0.011, 0, 0.252, 0, 1, 2.1, 1, 7, 5);
  for (const s of [-1, 1]) { rod(HL, "hBrass", [s * 0.073, 0.118, 0], [s * 0.058, 0.235, 0], 0.01, 6); rod(HL, "hBrass", [s * 0.058, 0.235, 0], [s * 0.04, 0.355, 0], 0.008, 6); rod(HL, "hIron", [s * 0.056, 0.165, 0.032], [s * 0.05, 0.335, 0.02], 0.004, 5); rod(HL, "hIron", [s * 0.056, 0.165, -0.032], [s * 0.05, 0.335, -0.02], 0.004, 5); }
  HL.torus("hIron", 0.072, 0.004, 5, 18, 0, 0.205, 0, Math.PI / 2, 0, 0);
    HL.torus("hIron", 0.063, 0.004, 5, 18, 0, 0.29, 0, Math.PI / 2, 0, 0);
  HL.cyl("hIron", 0.028, 0.038, 0.06, 10, 0, 0.397, 0);
    HL.cyl("hIron", 0.046, 0.03, 0.035, 10, 0, 0.444, 0);
    HL.sphere("hBrass", 0.016, 0, 0.47, 0, 1, 1, 1, 8, 5);
  HL.torus("hIron", 0.088, 0.008, 6, 20, 0, 0.345, 0, 0, 0, 0, Math.PI);
    HL.cyl("trimV", 0.017, 0.017, 0.1, 8, 0, 0.436, 0, 0, 0, Math.PI / 2);
  HL.build(hurricane, { hRed: hRedMat, hGlass: hGlassMat, hFlame: hFlameMat, hIron: hIronMat, hBrass: brass, trimV }, { prefix: "hurricane_" });
  const hurricaneGlow = glowSprite(group, ctx.tex.glow, { x: -0.84, y: 0.59, z: 0.43, scale: 0.9, color: 0xffb35c, opacity: 0.3, renderOrder: 7 });
    hurricaneGlow.name = "hurricaneGlow";

  // ===== Сачок с сеткой у левого столба =============================================
  rod(B, "trimH", [-5.54, floor, 1.55], [-5.61, 0.9, 1.615], 0.024, 8, 0.019);
  rod(B, "iron", [-5.642, 1.16, 1.83], [-5.642, 1.16, 1.64], 0.012);
  B.torus("leather", 0.028, 0.009, 6, 12, -5.641, 1.16, 1.646, Math.PI / 2);
    rod(B, "trimH", [-5.61, 0.9, 1.615], [-5.67, 1.49, 1.685], 0.019, 8, 0.015);
    rod(B, "leatherDark", [-5.55, 0.37, 1.557], [-5.59, 0.63, 1.59], 0.027, 8, 0.024);
  const netG = new THREE.Group();
    netG.name = "landingNet";
    netG.position.set(-5.699, 1.68, 1.727);
    netG.rotation.set(0.2, 0.2, 0.14);
    group.add(netG);
    const NTB = makeBaker();
  NTB.torus("trimH", 0.19, 0.018, 8, 26, 0, 0, 0);
    NTB.torus("brass", 0.193, 0.006, 6, 26, 0, 0, 0.014);
    NTB.cyl("brass", 0.022, 0.027, 0.09, 10, 0, -0.22, 0);
  NTB.sphere("chili", 0.028, 0.17, 0.095, 0.024, 1, 1, 1, 9, 6);
    NTB.sphere("mushStem", 0.028, -0.17, 0.09, 0.03, 1, 1, 1, 9, 6);
    NTB.sphere("mushStem", 0.024, -0.16, 0.1, 0.055, 1, 1, 1, 8, 5);
  // Устье сетки лежит в плоскости обруча; мешок провисает к узлу.
  const meshBag = new THREE.CylinderGeometry(0.19, 0.018, 0.245, 20, 5, true);
  meshBag.rotateX(Math.PI / 2).translate(0, 0, -0.1225);
  const positions = meshBag.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const f = positions.getZ(i) / 0.245;
    positions.setY(i, positions.getY(i) + f * f * -0.32);
  }
  const netBag = new THREE.Mesh(meshBag, netMat);
  netBag.name = "netBag"; netBag.renderOrder = 2; netG.add(netBag);
  NTB.sphere("rope", 0.025, 0, -0.32, -0.245, 1, 1.2, 1, 8, 5);
  NTB.build(netG, { trimH, brass, chili, mushStem, rope }, { prefix: "net_" });

  // ===== Удочка у правой стены и поплавок на леске ==================================
  rod(B, "cork", [0.125, groundHeight(0.125, -0.62), -0.62], [0.072, 0.52, -0.66], 0.026, 10, 0.02);
  rod(B, "iron", [-0.23, 1.72, -0.75], [-0.073, 1.72, -0.75], 0.014);
  B.torus("leather", 0.022, 0.008, 6, 12, -0.073, 1.72, -0.75, Math.PI / 2);
  rod(B, "trimH", [0.072, 0.52, -0.66], [-0.02, 1.25, -0.715], 0.017, 8, 0.012);
    rod(B, "trimH", [-0.02, 1.25, -0.715], [-0.105, 2.02, -0.77], 0.012, 8, 0.006);
  for (const [y, z, r] of [[0.52, -0.662, 0.024], [1.25, -0.717, 0.016], [1.72, -0.752, 0.011]]) { const t = (y - 0.52) / (2.02 - 0.52); rod(B, "leatherDark", [0.072 + (-0.105 - 0.072) * t, y - 0.022, z - 0.002], [0.072 + (-0.105 - 0.072) * t, y + 0.022, z + 0.002], r, 8, r); }
  B.cyl("brass", 0.047, 0.047, 0.028, 14, 0.008, 0.8, -0.64, 0, 0, Math.PI / 2);
    B.cyl("radioDark", 0.034, 0.034, 0.034, 12, 0.008, 0.8, -0.64, 0, 0, Math.PI / 2);
    B.sphere("brass", 0.018, 0.04, 0.8, -0.64, 1, 1, 1, 8, 5);
    rod(B, "brass", [0.03, 0.8, -0.64], [0.052, 0.78, -0.6], 0.008, 6);
    B.sphere("radioDark", 0.015, 0.055, 0.777, -0.595, 1, 1, 1, 8, 5);
  for (const [gy, gz] of [[1.08, -0.705], [1.55, -0.74], [1.93, -0.763]]) B.torus("brass", 0.022, 0.005, 5, 12, 0.047 - (gy - 0.52) * 0.117, gy, gz + 0.012, 0.1, 0.2, 0.3);
  const lineG = new THREE.Group();
    lineG.name = "fishingLine";
    lineG.position.set(-0.105, 2.02, -0.77);
    group.add(lineG);
    const LB = makeBaker();
  let lp = [0, 0, 0];
    for (let k = 1; k <= 6; k++) { const q = [Math.sin(k * 0.7) * 0.018 * k / 6, -k * 0.085, 0.014 * k]; rod(LB, "linen", lp, q, 0.0035, 5); lp = q; }
  LB.sphere("chili", 1, lp[0], lp[1] - 0.03, lp[2], 0.016, 0.042, 0.016, 8, 6);
    LB.sphere("linen", 1, lp[0], lp[1] - 0.004, lp[2], 0.018, 0.018, 0.018, 8, 5);
    LB.sphere("chili", 1, lp[0], lp[1] + 0.028, lp[2], 0.008, 0.022, 0.008, 7, 5);
  LB.torus("ironRough", 0.012, 0.003, 5, 10, lp[0], lp[1] - 0.085, lp[2], 0, 0, 0.4, Math.PI * 1.3);
  LB.build(lineG, { linen, chili, ironRough }, { prefix: "line_" });
    lineG.rotation.set(0.05, 0, 0.04);

  // ===== Подкова над дверью =========================================================
  B.box("trimDarkH", 0.24, 0.205, 0.034, CABIN.doorX, 2.326, -0.077);
  B.torus("iron", 0.072, 0.017, 8, 28, CABIN.doorX, 2.317, -0.055, 1.92, Math.PI * 1.78);
  for (const sx of [-0.026, 0.026]) B.sphere("brass", 0.012, CABIN.doorX + sx, 2.384, -0.038, 1, 1, 0.7, 7, 5);
  B.sphere("brass", 0.011, CABIN.doorX, 2.245, -0.038, 1, 1, 0.7, 7, 5);

  // ===== Гирлянда сушёных трав, чеснока и перца над вешалкой ========================
  const g0 = [-5.5, 2.35, -0.165], g1 = [-4.94, 2.225, -0.125], g2 = [-4.38, 2.36, -0.165], gp = (t) => [(1 - t) ** 2 * g0[0] + 2 * (1 - t) * t * g1[0] + t * t * g2[0], (1 - t) ** 2 * g0[1] + 2 * (1 - t) * t * g1[1] + t * t * g2[1], (1 - t) ** 2 * g0[2] + 2 * (1 - t) * t * g1[2] + t * t * g2[2]];
  for (const [x, y, z] of [g0, g2]) {
    rod(B, "iron", [x, y, -0.33], [x, y, z], 0.012);
    B.sphere("brass", 0.019, x, y, z + 0.008, 1, 1, 0.7, 7, 5);
  }
  let gprev = gp(0);
    for (let i = 1; i <= 18; i++) { const p = gp(i / 18); rod(B, "rope", gprev, p, 0.009, 5); gprev = p; }
  for (const [t, kind] of [[0.15, "garlic"], [0.27, "chili"], [0.39, "mush"], [0.5, "wrap"], [0.61, "garlic"], [0.72, "mush"], [0.82, "chili"], [0.91, "mush"]]) {
    const p = gp(t);
    const hy = p[1] - 0.075, hz = p[2] + 0.018;
    rod(B, "twine", p, [p[0], hy - 0.01, hz], 0.005, 5);
    if (kind === "chili" || kind === "mush") rod(B, "twine", [p[0] - 0.035, hy, hz], [p[0] + 0.035, hy, hz], 0.006, 5);
    if (kind === "garlic") { for (let k = 0; k < 4; k++) { const a = k / 4 * TAU; B.sphere("garlic", 1, p[0] + Math.cos(a) * 0.021, hy - 0.03, hz + Math.sin(a) * 0.021, 0.027, 0.034, 0.027, 8, 6); } B.sphere("garlic", 1, p[0], hy - 0.02, hz, 0.026, 0.04, 0.026, 8, 6); B.cone("paperWrap", 0.012, 0.06, 6, p[0], hy + 0.025, hz, 0.1, 0, 0.15); }
    else if (kind === "chili") { for (let k = 0; k < 3; k++) { const ox = (k - 1) * 0.032; rod(B, "twine", [p[0] + ox, hy, hz], [p[0] + ox + 0.01, hy - 0.07, hz + 0.01], 0.004, 5); rod(B, "chili", [p[0] + ox + 0.01, hy - 0.07, hz + 0.01], [p[0] + ox + 0.022 + k * 0.008, hy - 0.15, hz + 0.022], 0.018, 8, 0.006); } }
    else if (kind === "mush") { for (let k = 0; k < 2; k++) { const ox = (k - 0.5) * 0.055; B.cyl("mushStem", 0.014, 0.019, 0.085, 8, p[0] + ox, hy - 0.04, hz + 0.01); B.sphere("mushCap", 1, p[0] + ox, hy - 0.082, hz + 0.012, 0.054, 0.028, 0.054, 10, 6); B.sphere("mushStem", 1, p[0] + ox, hy - 0.093, hz + 0.012, 0.04, 0.012, 0.04, 9, 5); } }
    else { B.cone("paperWrap", 0.06, 0.16, 9, p[0], hy - 0.075, hz, 0, 0, 0.06); B.torus("twine", 0.034, 0.01, 6, 12, p[0], hy - 0.02, hz, Math.PI / 2, 0, 0); B.cone("leafPale", 0.038, 0.09, 7, p[0] - 0.02, hy - 0.16, hz + 0.01, 0.15, 0, 0.35); }
  }

  // ===== Подвесные пучки трав и грибов (качаются) ===================================
  const hangers = [
    { obj: coatPivot, bz: 0.015, bx: 0, az: 0.034, ax: 0.018, spd: 1.05, ph: 0.6 },
    { obj: napkin, bz: 0, bx: -0.12, az: 0, ax: 0.07, spd: 1.55, ph: 1.2 },
    { obj: lineG, bz: 0.04, bx: 0.05, az: 0.03, ax: 0.03, spd: 0.85, ph: 2.1 },
  ];
  const herbA = new THREE.Group();
    herbA.name = "herbBundle";
    herbA.position.set(-5.2825, 2.316, 1.27);
    B.torus("iron", 0.024, 0.007, 6, 14, -5.2825, 2.316, 1.27);
    group.add(herbA);
    const AB = makeBaker();
  rod(AB, "rope", [0, 0, 0], [0, -0.18, 0], 0.006, 5);
    AB.torus("twine", 0.035, 0.012, 6, 14, 0, -0.19, 0, Math.PI / 2, 0, 0);
  AB.sphere("twine", 0.032, 0, -0.187, 0, 1, 0.6, 1, 8, 5);
  for (let k = 0; k < 9; k++) {
    const a = k / 9 * TAU + rng.jitter(0.25), r = rng.range(0.07, 0.15), len = rng.range(0.3, 0.46);
    const ex = Math.cos(a) * r, ez = Math.sin(a) * r;
    rod(AB, k % 3 ? "leafG" : "leafPale", [0, -0.17, 0], [ex, -0.17 - len, ez], 0.008, 5, 0.003);
    for (let j = 0; j < 4; j++) {
      const f = 0.35 + j * 0.17, angle = a + (j % 2 ? 1 : -1) * 0.95;
      AB.put(j % 2 ? "leafPale" : "leafG", new THREE.SphereGeometry(1, 7, 4),
        ex * f + 0.032 * Math.cos(angle), -0.19 - len * f, ez * f + 0.032 * Math.sin(angle), 0, -angle, -0.56, 0.06, 0.012, 0.025);
    }
    AB.sphere(k % 2 ? "paperWrap" : "leafPale", 1, ex, -0.17 - len, ez, 0.03, 0.036, 0.03, 7, 5);
  }
  AB.build(herbA, { rope, twine, leafG, leafPale, paperWrap }, { prefix: "herbA_" });
    hangers.push({ obj: herbA, bz: 0, bx: 0, az: 0.045, ax: 0.028, spd: 1.3, ph: 0.2 });
  const herbB = new THREE.Group();
    herbB.name = "garlicBundle";
    herbB.position.set(-1.1, 2.3, 1.42);
    B.torus("iron", 0.024, 0.007, 6, 14, -1.1, 2.3, 1.42);
    group.add(herbB);
    const BB = makeBaker();
  rod(BB, "rope", [0, 0, 0], [0, -0.14, 0], 0.007, 5);
    BB.torus("twine", 0.036, 0.011, 6, 14, 0, -0.15, 0, Math.PI / 2, 0, 0);
    BB.sphere("twine", 0.036, 0, -0.15, 0, 1, 0.55, 1, 8, 5);
  for (const [gy, gx, gz, gs] of [[-0.2, 0.0, 0.01, 1.0], [-0.29, -0.055, -0.01, 0.88], [-0.33, 0.055, 0.02, 0.82], [-0.4, 0.0, -0.025, 0.8]]) { rod(BB, "twine", [gx * 0.4, -0.15, 0], [gx, gy + 0.04, gz], 0.004, 5); for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + gy * 3; BB.sphere("garlic", 1, gx + Math.cos(a) * 0.02 * gs, gy + 0.01, gz + Math.sin(a) * 0.02 * gs, 0.03 * gs, 0.038 * gs, 0.03 * gs, 8, 6); } BB.sphere("garlic", 1, gx, gy, gz, 0.028 * gs, 0.045 * gs, 0.028 * gs, 8, 6); BB.cone("paperWrap", 0.011, 0.055, 6, gx, gy + 0.055, gz, 0.08, 0, 0.1); }
  for (let k = 0; k < 3; k++) { const ox = 0.09 + k * 0.02, yy = -0.22 - k * 0.045; rod(BB, "twine", [0.03, -0.15, 0.02], [ox, yy + 0.05, 0.04 + k * 0.012], 0.004, 5); rod(BB, "chili", [ox, yy + 0.05, 0.04 + k * 0.012], [ox + 0.035 + k * 0.01, yy, 0.06 + k * 0.012], 0.017, 8, 0.006); }
  for (const [mx, my, mz] of [[-0.07, -0.24, 0.05], [0.04, -0.31, 0.07], [-0.06, -0.38, 0.04]]) { rod(BB, "twine", [mx * 0.4, -0.16, 0.02], [mx, my + 0.04, mz], 0.004, 5); BB.cyl("mushStem", 0.014, 0.018, 0.07, 7, mx, my, mz); BB.sphere("mushCap", 1, mx, my - 0.035, mz, 0.05, 0.026, 0.05, 9, 6); }
  BB.build(herbB, { rope, twine, garlic, paperWrap, chili, mushStem, mushCap }, { prefix: "herbB_" });
    hangers.push({ obj: herbB, bz: 0, bx: 0, az: 0.04, ax: 0.05, spd: 1.15, ph: 1.9 });

  // ===== Сборка статики, пар и анимация ==============================================
  B.build(group, mats, { prefix: "porch_" });
  const steamBase = [{ x: -1.675, y: TY + 0.13, z: 0.585, ph: 0.0 }, { x: -1.74, y: TY + 0.09, z: 0.80, ph: 0.36 }, { x: -1.25, y: TY + 0.1, z: 0.815, ph: 0.68 }];
  const steam = steamBase.map((p) => softSprite(group, ctx.tex.smoke, { x: p.x, y: p.y, z: p.z, scale: 0.2, color: 0xfff1dc, opacity: 0, renderOrder: 5 }));
  let modeMix = S.timeMode === "night" ? 1 : S.timeMode === "day" ? 0 : 0.5;
  function update(t, dt, state) {
    dt = clamp(dt ?? 0.016, 0, 0.05);
    const tm = state && state.timeMode ? state.timeMode : "sunset";
    modeMix = damp(modeMix, tm === "night" ? 1 : tm === "day" ? 0 : 0.5, 1.6, dt);
    const f = 0.88 + 0.08 * Math.sin(t * 10.7 + 1.0) + 0.04 * Math.sin(t * 21.3 + 0.4);
    hGlassMat.emissiveIntensity = f * (0.7 + modeMix * 1.8);
    hFlameMat.emissiveIntensity = f * (1.3 + modeMix * 2.1);
    hurricaneGlow.material.opacity = f * (0.1 + modeMix * 0.34);
    const gs = 0.72 + modeMix * 0.42 + 0.06 * Math.sin(t * 8.3);
      hurricaneGlow.scale.set(gs, gs, 1);
    dialMat.emissiveIntensity = 0.16 + modeMix * 0.38;
    for (let i = 0; i < hangers.length; i++) {
      const h = hangers[i];
      h.obj.rotation.z = h.bz + h.az * Math.sin(t * h.spd + h.ph);
      h.obj.rotation.x = h.bx + h.ax * Math.sin(t * h.spd * 0.83 + h.ph * 1.7);
    }
    for (let i = 0; i < steam.length; i++) {
      const p = steamBase[i], s = steam[i], u = (t * 0.16 + p.ph) % 1, sc = 0.12 + u * 0.28;
      s.position.set(p.x + Math.sin(u * 6 + p.ph * 9) * 0.035, p.y + u * 0.3, p.z + Math.cos(u * 5 + p.ph * 7) * 0.03);
      s.scale.set(sc, sc, 1);
      s.material.opacity = Math.pow(Math.sin(Math.PI * u), 1.2) * (0.14 + 0.05 * modeMix);
    }
  }
  return { group, update };
}

// Резиновый сапог (локальное начало — на полу под пяткой).
function makeBoot(mats, rubberKey) {
  const g = new THREE.Group();
    g.name = "rubberBoot";
    const B = makeBaker();
  B.box("soleMat", 0.132, 0.036, 0.3, 0, 0.018, 0.055);
    B.box("soleMat", 0.115, 0.026, 0.085, 0, 0.042, -0.05);
  for (let k = 0; k < 5; k++) B.box("soleMat", 0.137, 0.022, 0.026, 0, 0.014, -0.06 + k * 0.062);
  B.sphere(rubberKey, 1, 0, 0.083, 0.045, 0.068, 0.06, 0.135, 12, 8);
    B.sphere(rubberKey, 1, 0, 0.075, 0.182, 0.064, 0.05, 0.064, 11, 7);
  B.cyl(rubberKey, 0.06, 0.071, 0.255, 12, 0, 0.225, -0.012);
    B.cyl("canvasCoat", 0.066, 0.066, 0.032, 12, 0, 0.34, -0.012);
    B.cyl("rubberDark", 0.067, 0.071, 0.038, 12, 0, 0.37, -0.012);
  for (const yy of [0.135, 0.16]) B.torus("rubberDark", 0.07, 0.009, 6, 14, 0, yy, -0.012, Math.PI / 2, 0, 0);
  B.torus("canvasCoatDark", 0.026, 0.007, 6, 12, 0, 0.36, -0.082, 0, 0, 0, Math.PI);
    B.box("leather", 0.045, 0.045, 0.012, 0, 0.26, 0.058);
    B.sphere("brass", 0.012, 0, 0.26, 0.066, 1, 1, 0.7, 7, 5);
  B.sphere("mud", 1, 0.02, 0.045, 0.18, 0.04, 0.03, 0.06, 7, 5);
    B.sphere("mud", 1, -0.035, 0.036, 0.1, 0.025, 0.02, 0.04, 6, 4);
  B.build(g, mats, { prefix: "boot_" });
    return g;
}

