// miniForestCamp · js/core/textures.js
// Процедурные текстуры ядра: дерево, кора, кровля, ткань, земля, свет и дым.
// Всё рисуется на canvas при запуске — ни одного внешнего файла и запроса в сеть.
import * as THREE from 'three';
import { canvasTexture, makeRng, clamp, lerp, noise2, fbm2, TAU } from './kit.js';

function fillBase(g, w, h, color) { g.fillStyle = color; g.fillRect(0, 0, w, h); }

function grainStroke(g, rng, x0, y0, x1, y1, amp, color, alpha, width) {
  g.save();
  g.strokeStyle = color;
  g.globalAlpha = alpha;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.beginPath();
  const steps = 6 + Math.floor(rng.next() * 5);
  g.moveTo(x0, y0);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = lerp(x0, x1, t);
    const y = lerp(y0, y1, t) + Math.sin(t * Math.PI * (1 + rng.next())) * amp + rng.jitter(amp * 0.4);
    g.lineTo(x, y);
  }
  g.stroke();
  g.restore();
}

function paintWoodPlanks(g, w, h, seed = 7) {
  const rng = makeRng(seed);
  fillBase(g, w, h, '#ad8a62');
  const rows = 6;
  const rowH = h / rows;
  const tones = ['#b8956c', '#a98762', '#c09d73', '#a17f5a', '#b28e66', '#b59269'];
  for (let r = 0; r < rows; r++) {
    const y0 = Math.round(r * rowH);
    const y1 = Math.round((r + 1) * rowH);
    // Несколько досок в ряду со смещёнными стыками.
    let x = -rng.range(20, 140);
    while (x < w) {
      const bw = rng.range(w * 0.28, w * 0.48);
      const xa = Math.round(x), xb = Math.round(x + bw);
      const base = tones[rng.int(0, tones.length - 1)];
      const grad = g.createLinearGradient(0, y0, 0, y1);
      grad.addColorStop(0, base);
      grad.addColorStop(0.45, '#c2a179');
      grad.addColorStop(1, base);
      g.fillStyle = grad;
      g.fillRect(xa, y0, xb - xa, y1 - y0);
      // Продольные волокна.
      for (let i = 0; i < 22; i++) {
        const gy = lerp(y0 + 6, y1 - 6, rng.next());
        grainStroke(g, rng, xa + 4, gy, xb - 4, gy + rng.jitter(3), rng.range(2, 7),
          rng.chance(0.5) ? '#6f5236' : '#e2c9a5', rng.range(0.07, 0.24), rng.range(0.7, 2.1));
      }
      // Сучки.
      if (rng.chance(0.55)) {
        const kx = rng.range(xa + 35, xb - 35), ky = rng.range(y0 + 25, y1 - 25);
        for (let ring = 4; ring >= 1; ring--) {
          g.strokeStyle = ring === 1 ? 'rgba(72,49,29,.55)' : 'rgba(105,78,49,.3)';
          g.lineWidth = 1.2;
          g.beginPath();
          g.ellipse(kx, ky, ring * 4.4, ring * 1.9, rng.jitter(0.2), 0, TAU);
          g.stroke();
        }
        g.fillStyle = 'rgba(58,38,22,.7)';
        g.beginPath(); g.ellipse(kx, ky, 4, 2, 0, 0, TAU); g.fill();
      }
      // Тёмный стык досок.
      g.fillStyle = 'rgba(47,31,18,.62)';
      g.fillRect(xb - 2, y0, 3, y1 - y0);
      g.fillStyle = 'rgba(255,236,199,.22)';
      g.fillRect(xa, y0 + 1, 2, y1 - y0 - 2);
      // Гвозди у стыка.
      for (const ny of [y0 + rowH * 0.24, y0 + rowH * 0.76]) {
        if (rng.chance(0.55)) {
          g.fillStyle = 'rgba(49,42,35,.7)';
          g.beginPath(); g.arc(xb - 14, ny, 2.2, 0, TAU); g.fill();
          g.fillStyle = 'rgba(230,215,185,.35)';
          g.beginPath(); g.arc(xb - 14.7, ny - 0.8, 0.8, 0, TAU); g.fill();
        }
      }
      x = xb;
    }
    // Тень в шве ряда.
    const sg = g.createLinearGradient(0, y0, 0, y0 + 13);
    sg.addColorStop(0, 'rgba(35,24,13,.72)');
    sg.addColorStop(1, 'rgba(35,24,13,0)');
    g.fillStyle = sg; g.fillRect(0, y0, w, 14);
    g.fillStyle = 'rgba(255,234,201,.16)'; g.fillRect(0, y0 + 12, w, 2);
    g.fillStyle = 'rgba(30,20,10,.42)'; g.fillRect(0, y1 - 4, w, 4);
  }
  // Лёгкая патина и потёртости.
  for (let i = 0; i < 45; i++) {
    const x = rng.range(0, w), y = rng.range(0, h), r = rng.range(10, 65);
    const rad = g.createRadialGradient(x, y, 0, x, y, r);
    rad.addColorStop(0, rng.chance(0.5) ? 'rgba(94,103,66,.11)' : 'rgba(235,219,189,.12)');
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rad; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function paintWoodFine(g, w, h, seed = 13) {
  const rng = makeRng(seed);
  const grad = g.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#b89366'); grad.addColorStop(0.5, '#c8a77d'); grad.addColorStop(1, '#af8a60');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 150; i++) {
    const x = rng.range(0, w);
    grainStroke(g, rng, x, -10, x + rng.jitter(12), h + 10, rng.range(1, 5),
      rng.chance(0.55) ? '#6c4e31' : '#ecd5b3', rng.range(0.05, 0.25), rng.range(0.6, 2.2));
  }
  for (let k = 0; k < 5; k++) {
    const kx = rng.range(40, w - 40), ky = rng.range(40, h - 40);
    for (let r = 5; r >= 1; r--) {
      g.strokeStyle = r === 1 ? 'rgba(70,48,27,.55)' : 'rgba(110,80,48,.28)';
      g.lineWidth = 1.3;
      g.beginPath(); g.ellipse(kx, ky, r * 6, r * 2.6, 0.15, 0, TAU); g.stroke();
    }
  }
  // Мелкие поры.
  for (let i = 0; i < 900; i++) {
    g.fillStyle = rng.chance(0.5) ? 'rgba(75,52,31,.18)' : 'rgba(255,238,206,.16)';
    g.fillRect(rng.range(0, w), rng.range(0, h), rng.range(1, 3), rng.range(1, 5));
  }
}

function paintBarkPine(g, w, h, seed = 21) {
  const rng = makeRng(seed);
  const bg = g.createLinearGradient(0, 0, w, 0);
  bg.addColorStop(0, '#3d2f23'); bg.addColorStop(0.35, '#5b4734'); bg.addColorStop(0.62, '#4a3829'); bg.addColorStop(1, '#33261d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  // Крупные чешуи коры — перекрывающиеся пласты.
  const count = 190;
  for (let i = 0; i < count; i++) {
    const x = rng.range(0, w), y = rng.range(0, h);
    const rw = rng.range(14, 45), rh = rng.range(28, 96);
    const shade = rng.int(0, 3);
    const cols = ['#6a5340', '#54402f', '#7a6048', '#463526'];
    g.fillStyle = cols[shade];
    g.globalAlpha = rng.range(0.55, 0.95);
    g.beginPath();
    g.ellipse(x, y, rw, rh, rng.jitter(0.18), 0, TAU);
    g.fill();
    // Верхний световой мазок.
    g.globalAlpha = 0.25;
    g.strokeStyle = '#b09272';
    g.lineWidth = rng.range(1, 3);
    g.beginPath(); g.ellipse(x - rw * 0.2, y - rh * 0.18, rw * 0.62, rh * 0.6, 0.1, Math.PI * 1.05, Math.PI * 1.9); g.stroke();
  }
  // Глубокие трещины.
  for (let i = 0; i < 55; i++) {
    const x = rng.range(0, w), y = rng.range(0, h);
    g.strokeStyle = 'rgba(22,15,10,.72)'; g.lineWidth = rng.range(1.4, 4); g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y);
    let cx = x, cy = y;
    for (let k = 0; k < 5; k++) { cx += rng.jitter(6); cy += rng.range(8, 24); g.lineTo(cx, cy); }
    g.stroke();
  }
  // Лишайник.
  for (let i = 0; i < 28; i++) {
    const x = rng.range(0, w), y = rng.range(0, h), r = rng.range(6, 28);
    const rad = g.createRadialGradient(x, y, 0, x, y, r);
    rad.addColorStop(0, 'rgba(142,151,105,.36)'); rad.addColorStop(1, 'rgba(142,151,105,0)');
    g.fillStyle = rad; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function paintBarkBirch(g, w, h, seed = 31) {
  const rng = makeRng(seed);
  const bg = g.createLinearGradient(0, 0, w, 0);
  bg.addColorStop(0, '#cfc8b9'); bg.addColorStop(0.3, '#ece6d8'); bg.addColorStop(0.58, '#ddd6c6'); bg.addColorStop(1, '#c2bbab');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  // Мягкие вертикальные тени и шелушение.
  for (let i = 0; i < 18; i++) {
    const x = rng.range(0, w), ww = rng.range(20, 75);
    const gr = g.createLinearGradient(x, 0, x + ww, 0);
    gr.addColorStop(0, 'rgba(120,110,93,0)'); gr.addColorStop(0.5, 'rgba(120,110,93,.18)'); gr.addColorStop(1, 'rgba(120,110,93,0)');
    g.fillStyle = gr; g.fillRect(x, 0, ww, h);
  }
  for (let i = 0; i < 40; i++) {
    const x = rng.range(0, w), y = rng.range(0, h);
    const ww = rng.range(18, 92), hh = rng.range(10, 30);
    g.save(); g.translate(x, y); g.rotate(rng.jitter(0.15));
    g.fillStyle = 'rgba(58,52,44,.78)';
    g.beginPath(); g.ellipse(0, 0, ww, hh * 0.28, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(130,118,100,.5)';
    g.beginPath(); g.ellipse(ww * 0.15, hh * 0.25, ww * 0.85, hh * 0.35, 0, 0, TAU); g.fill();
    g.restore();
  }
  // Чёрточки-чечевички.
  for (let i = 0; i < 120; i++) {
    const x = rng.range(0, w), y = rng.range(0, h);
    g.strokeStyle = 'rgba(43,38,31,.7)'; g.lineWidth = rng.range(0.7, 2.3); g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + rng.range(5, 26), y + rng.jitter(2)); g.stroke();
  }
  // Тёмные наросты.
  for (let i = 0; i < 4; i++) {
    const x = rng.range(60, w - 60), y = rng.range(60, h - 60);
    g.fillStyle = '#3b342c';
    g.beginPath(); g.ellipse(x, y, rng.range(16, 34), rng.range(18, 42), rng.jitter(0.4), 0, TAU); g.fill();
    g.strokeStyle = 'rgba(180,168,148,.4)'; g.lineWidth = 2;
    g.beginPath(); g.ellipse(x - 4, y - 4, rng.range(12, 26), rng.range(14, 30), 0.2, 0, TAU); g.stroke();
  }
}

function paintRoofShingle(g, w, h, seed = 41) {
  const rng = makeRng(seed);
  fillBase(g, w, h, '#51463a');
  const rows = 8, rh = h / rows;
  const pal = ['#776654', '#675948', '#84715b', '#5c5042', '#6f6250', '#8a7660', '#5a5147'];
  for (let row = rows - 1; row >= 0; row--) {
    const y0 = row * rh;
    let x = -rng.range(10, 45);
    while (x < w + 10) {
      const sw = rng.range(42, 86);
      const col = pal[rng.int(0, pal.length - 1)];
      const top = y0 - 4, bot = y0 + rh + (row === rows - 1 ? 0 : rng.range(4, 12));
      const gr = g.createLinearGradient(0, top, 0, bot);
      gr.addColorStop(0, col); gr.addColorStop(0.5, col); gr.addColorStop(1, '#3d342a');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x, top); g.lineTo(x + sw, top);
      g.lineTo(x + sw - rng.range(0, 6), bot); g.lineTo(x + rng.range(0, 6), bot);
      g.closePath(); g.fill();
      // Продольные прожилки.
      for (let k = 0; k < 5; k++) {
        const gx = x + rng.range(4, sw - 4);
        g.strokeStyle = rng.chance(0.5) ? 'rgba(34,27,20,.3)' : 'rgba(224,207,180,.14)';
        g.lineWidth = rng.range(0.7, 1.8);
        g.beginPath(); g.moveTo(gx, top + 4); g.lineTo(gx + rng.jitter(4), bot - 2); g.stroke();
      }
      g.fillStyle = 'rgba(25,19,13,.55)'; g.fillRect(x + sw - 2, top, 3, bot - top);
      x += sw;
    }
    // Тень под краем ряда.
    const sh = g.createLinearGradient(0, y0, 0, y0 + 22);
    sh.addColorStop(0, 'rgba(17,13,9,.66)'); sh.addColorStop(1, 'rgba(17,13,9,0)');
    g.fillStyle = sh; g.fillRect(0, y0, w, 22);
    g.fillStyle = 'rgba(236,216,180,.12)'; g.fillRect(0, y0 + 1, w, 2);
  }
  // Мох и лишайник.
  for (let i = 0; i < 70; i++) {
    const x = rng.range(0, w), y = rng.range(0, h), r = rng.range(8, 38);
    const rad = g.createRadialGradient(x, y, 0, x, y, r);
    rad.addColorStop(0, rng.chance(0.62) ? 'rgba(91,102,58,.5)' : 'rgba(178,162,122,.3)');
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rad; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Мелкие иголки/пятна.
  for (let i = 0; i < 140; i++) {
    g.fillStyle = rng.chance(0.5) ? 'rgba(35,28,20,.3)' : 'rgba(223,204,165,.18)';
    g.beginPath(); g.arc(rng.range(0, w), rng.range(0, h), rng.range(1, 4), 0, TAU); g.fill();
  }
}

function paintRoofMetal(g, w, h, seed = 51) {
  const rng = makeRng(seed);
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#687366'); bg.addColorStop(0.5, '#5a675c'); bg.addColorStop(1, '#4a544a');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  const ribs = 18, rw = w / ribs;
  for (let i = 0; i < ribs; i++) {
    const gr = g.createLinearGradient(i * rw, 0, (i + 1) * rw, 0);
    gr.addColorStop(0, 'rgba(22,27,22,.62)');
    gr.addColorStop(0.28, 'rgba(172,186,164,.28)');
    gr.addColorStop(0.5, 'rgba(225,230,210,.25)');
    gr.addColorStop(0.68, 'rgba(88,101,86,.25)');
    gr.addColorStop(1, 'rgba(17,21,17,.68)');
    g.fillStyle = gr; g.fillRect(i * rw, 0, rw + 1, h);
  }
  // Ржавые потёки.
  for (let i = 0; i < 22; i++) {
    const x = rng.range(0, w), y = rng.range(0, h * 0.55), len = rng.range(40, 230);
    const gr = g.createLinearGradient(x, y, x + rng.jitter(10), y + len);
    gr.addColorStop(0, 'rgba(128,73,37,.55)'); gr.addColorStop(0.5, 'rgba(111,64,35,.28)'); gr.addColorStop(1, 'rgba(90,58,36,0)');
    g.strokeStyle = gr; g.lineWidth = rng.range(2, 9); g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + rng.jitter(8), y + len * 0.3, x + rng.jitter(15), y + len * 0.7, x + rng.jitter(20), y + len); g.stroke();
  }
  // Царапины и мох.
  for (let i = 0; i < 26; i++) {
    g.strokeStyle = rng.chance(0.5) ? 'rgba(210,213,190,.25)' : 'rgba(34,39,31,.35)';
    g.lineWidth = rng.range(0.6, 1.6);
    const x = rng.range(0, w), y = rng.range(0, h);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + rng.jitter(30), y + rng.range(10, 80)); g.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const x = rng.range(0, w), y = rng.range(0, h), r = rng.range(10, 40);
    const rad = g.createRadialGradient(x, y, 0, x, y, r);
    rad.addColorStop(0, 'rgba(96,108,63,.35)'); rad.addColorStop(1, 'rgba(96,108,63,0)');
    g.fillStyle = rad; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function paintStone(g, w, h, seed = 61) {
  const rng = makeRng(seed);
  fillBase(g, w, h, '#8e8a80');
  for (let i = 0; i < 240; i++) {
    const x = rng.range(0, w), y = rng.range(0, h), r = rng.range(6, 48);
    const tone = rng.pick(['#a6a195', '#78756c', '#b4ad9e', '#696860', '#9b9486', '#c0b8a6']);
    const rad = g.createRadialGradient(x, y, 0, x, y, r);
    rad.addColorStop(0, tone); rad.addColorStop(1, tone + '00');
    g.globalAlpha = rng.range(0.25, 0.7);
    g.fillStyle = rad; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 650; i++) {
    g.fillStyle = rng.chance(0.5) ? 'rgba(45,42,36,.35)' : 'rgba(236,226,203,.35)';
    g.beginPath(); g.arc(rng.range(0, w), rng.range(0, h), rng.range(0.5, 2.2), 0, TAU); g.fill();
  }
  for (let i = 0; i < 16; i++) {
    g.strokeStyle = 'rgba(50,46,39,.38)'; g.lineWidth = rng.range(0.7, 2);
    let x = rng.range(0, w), y = rng.range(0, h);
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += rng.jitter(28); y += rng.range(6, 28); g.lineTo(x, y); }
    g.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const x = rng.range(0, w), y = rng.range(0, h), r = rng.range(18, 60);
    const rad = g.createRadialGradient(x, y, 0, x, y, r);
    rad.addColorStop(0, 'rgba(104,114,70,.34)'); rad.addColorStop(1, 'rgba(104,114,70,0)');
    g.fillStyle = rad; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function paintSoil(g, w, h, seed = 71) {
  const rng = makeRng(seed);
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#5e4a35'); bg.addColorStop(0.35, '#4f3d2c'); bg.addColorStop(0.75, '#443326'); bg.addColorStop(1, '#33271d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    const y = rng.range(0, h), hh = rng.range(4, 26);
    g.fillStyle = rng.chance(0.5) ? 'rgba(126,100,69,.24)' : 'rgba(30,22,15,.32)';
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w; x += 42) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 8 + rng.jitter(4));
    g.lineTo(w, y + hh); g.lineTo(0, y + hh); g.closePath(); g.fill();
  }
  // Камни и корни в разрезе.
  for (let i = 0; i < 42; i++) {
    const x = rng.range(0, w), y = rng.range(20, h - 20), rx = rng.range(6, 26), ry = rx * rng.range(0.5, 0.85);
    g.fillStyle = rng.pick(['#77736a', '#8a857a', '#625e55', '#9a9180']);
    g.beginPath(); g.ellipse(x, y, rx, ry, rng.jitter(0.5), 0, TAU); g.fill();
    g.strokeStyle = 'rgba(28,22,16,.55)'; g.lineWidth = 1.5; g.stroke();
    g.strokeStyle = 'rgba(236,226,200,.25)'; g.lineWidth = 2;
    g.beginPath(); g.ellipse(x - rx * 0.22, y - ry * 0.25, rx * 0.5, ry * 0.43, 0, Math.PI * 1.05, Math.PI * 1.8); g.stroke();
  }
  for (let i = 0; i < 28; i++) {
    g.strokeStyle = 'rgba(113,81,47,.6)'; g.lineWidth = rng.range(1, 3.5); g.lineCap = 'round';
    let x = rng.range(0, w), y = rng.range(0, h * 0.55);
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += rng.jitter(20); y += rng.range(10, 30); g.lineTo(x, y); }
    g.stroke();
  }
  for (let i = 0; i < 500; i++) {
    g.fillStyle = rng.chance(0.5) ? 'rgba(159,129,88,.22)' : 'rgba(24,17,11,.35)';
    g.fillRect(rng.range(0, w), rng.range(0, h), rng.range(1, 3), rng.range(1, 3));
  }
}

function paintCanvas(g, w, h, seed = 81) {
  const rng = makeRng(seed);
  fillBase(g, w, h, '#c6bca3');
  // Переплетение нитей.
  for (let x = 0; x < w; x += 4) {
    g.fillStyle = (Math.floor(x / 4) % 2 === 0) ? 'rgba(255,247,223,.16)' : 'rgba(68,57,40,.12)';
    g.fillRect(x, 0, 2, h);
  }
  for (let y = 0; y < h; y += 4) {
    g.fillStyle = (Math.floor(y / 4) % 2 === 0) ? 'rgba(58,48,32,.16)' : 'rgba(255,244,214,.14)';
    g.fillRect(0, y, w, 2);
  }
  for (let i = 0; i < 40; i++) {
    const x = rng.range(0, w), y = rng.range(0, h), r = rng.range(20, 100);
    const rad = g.createRadialGradient(x, y, 0, x, y, r);
    rad.addColorStop(0, rng.chance(0.5) ? 'rgba(93,82,58,.16)' : 'rgba(236,224,193,.16)');
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rad; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Потертости и складки.
  for (let i = 0; i < 8; i++) {
    g.strokeStyle = 'rgba(74,61,41,.2)'; g.lineWidth = rng.range(1, 3);
    const x = rng.range(0, w);
    g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + rng.jitter(30), h * 0.3, x + rng.jitter(30), h * 0.6, x + rng.jitter(16), h); g.stroke();
  }
}

function paintPlaid(g, w, h, seed = 91) {
  fillBase(g, w, h, '#9a4335');
  const step = 64;
  for (let x = 0; x < w; x += step) {
    g.fillStyle = 'rgba(37,64,46,.62)'; g.fillRect(x + 8, 0, 28, h);
    g.fillStyle = 'rgba(240,215,169,.65)'; g.fillRect(x + 42, 0, 4, h);
    g.fillStyle = 'rgba(35,26,22,.4)'; g.fillRect(x + 48, 0, 2, h);
  }
  g.globalCompositeOperation = 'multiply';
  for (let y = 0; y < h; y += step) {
    g.fillStyle = 'rgba(38,66,47,.7)'; g.fillRect(0, y + 8, w, 28);
    g.fillStyle = 'rgba(244,222,176,.85)'; g.fillRect(0, y + 42, w, 4);
  }
  g.globalCompositeOperation = 'source-over';
  // Мелкая шерстяная фактура.
  const rng = makeRng(seed);
  for (let i = 0; i < 2400; i++) {
    g.fillStyle = rng.chance(0.5) ? 'rgba(255,238,207,.14)' : 'rgba(22,18,14,.14)';
    g.fillRect(rng.range(0, w), rng.range(0, h), rng.range(1, 4), 1);
  }
}

function paintLinen(g, w, h, seed = 101) {
  const rng = makeRng(seed);
  fillBase(g, w, h, '#ded8c8');
  for (let x = 0; x < w; x += 3) { g.fillStyle = 'rgba(255,251,237,.18)'; g.fillRect(x, 0, 1, h); }
  for (let y = 0; y < h; y += 3) { g.fillStyle = 'rgba(86,79,64,.11)'; g.fillRect(0, y, w, 1); }
  for (let i = 0; i < 22; i++) {
    const x = rng.range(0, w), y = rng.range(0, h), r = rng.range(16, 70);
    const rad = g.createRadialGradient(x, y, 0, x, y, r);
    rad.addColorStop(0, 'rgba(130,116,90,.15)'); rad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rad; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 8; i++) {
    g.strokeStyle = 'rgba(100,89,71,.2)'; g.lineWidth = rng.range(1, 2);
    const y = rng.range(0, h);
    g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + rng.jitter(10)); g.stroke();
  }
}

function paintPaper(g, w, h, seed = 111) {
  const rng = makeRng(seed);
  fillBase(g, w, h, '#e7d9bc');
  for (let i = 0; i < 90; i++) {
    const x = rng.range(0, w), y = rng.range(0, h), r = rng.range(20, 160);
    const rad = g.createRadialGradient(x, y, 0, x, y, r);
    rad.addColorStop(0, rng.chance(0.5) ? 'rgba(150,112,63,.13)' : 'rgba(255,248,225,.3)');
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rad; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 900; i++) {
    g.strokeStyle = rng.chance(0.5) ? 'rgba(106,83,52,.17)' : 'rgba(255,250,234,.28)';
    g.lineWidth = rng.range(0.4, 1.4);
    const x = rng.range(0, w), y = rng.range(0, h);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + rng.range(3, 28), y + rng.jitter(5)); g.stroke();
  }
  // Пятна и сгибы.
  for (let i = 0; i < 8; i++) {
    const x = rng.range(0, w), y = rng.range(0, h), r = rng.range(8, 38);
    const rad = g.createRadialGradient(x, y, 0, x, y, r);
    rad.addColorStop(0, 'rgba(131,96,53,.22)'); rad.addColorStop(1, 'rgba(131,96,53,0)');
    g.fillStyle = rad; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function paintGlow(g, w, h) {
  const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.16, 'rgba(255,255,255,.94)');
  gr.addColorStop(0.38, 'rgba(255,255,255,.52)');
  gr.addColorStop(0.68, 'rgba(255,255,255,.15)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}

function paintSmoke(g, w, h, seed = 121) {
  const rng = makeRng(seed);
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (x - w / 2) / (w / 2), dy = (y - h / 2) / (h / 2);
    const d = Math.sqrt(dx * dx + dy * dy);
    const n = fbm2(x * 0.024 + 3.1, y * 0.024 - 7.4, 4, 0.55, 2.1);
    const a = clamp((1 - d) * 1.9, 0, 1) ** 1.5 * (0.4 + 0.72 * n);
    const i = (y * w + x) * 4;
    img.data[i] = 245; img.data[i + 1] = 240; img.data[i + 2] = 230; img.data[i + 3] = Math.round(clamp(a) * 255);
  }
  g.putImageData(img, 0, 0);
  void rng;
}

function paintSpark(g, w, h) {
  const c = w / 2;
  const gr = g.createRadialGradient(c, c, 0, c, c, c);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.12, 'rgba(255,244,190,.98)');
  gr.addColorStop(0.32, 'rgba(255,190,95,.65)');
  gr.addColorStop(0.62, 'rgba(255,140,50,.16)');
  gr.addColorStop(1, 'rgba(255,120,30,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = 'rgba(255,235,190,.7)';
  g.lineWidth = 2.4;
  g.beginPath(); g.moveTo(c - 25, c); g.lineTo(c + 25, c); g.moveTo(c, c - 25); g.lineTo(c, c + 25); g.stroke();
  g.beginPath(); g.moveTo(c - 14, c - 14); g.lineTo(c + 14, c + 14); g.moveTo(c + 14, c - 14); g.lineTo(c - 14, c + 14); g.stroke();
}

// Текстура-подложка для круглой земляной/каменной площадки.
function paintDirt(g, w, h, seed = 131) {
  const rng = makeRng(seed);
  fillBase(g, w, h, '#7a6445');
  for (let i = 0; i < 220; i++) {
    const x = rng.range(0, w), y = rng.range(0, h), r = rng.range(8, 70);
    const rad = g.createRadialGradient(x, y, 0, x, y, r);
    const tone = rng.pick(['#8d7551', '#695538', '#a18a62', '#5a4831', '#7f6e50']);
    rad.addColorStop(0, tone); rad.addColorStop(1, tone + '00');
    g.globalAlpha = rng.range(0.3, 0.7); g.fillStyle = rad; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 380; i++) {
    g.fillStyle = rng.chance(0.5) ? 'rgba(53,40,25,.55)' : 'rgba(210,187,143,.4)';
    g.beginPath(); g.ellipse(rng.range(0, w), rng.range(0, h), rng.range(0.6, 4), rng.range(0.5, 2), rng.next() * 3, 0, TAU); g.fill();
  }
  for (let i = 0; i < 12; i++) {
    g.strokeStyle = 'rgba(52,39,25,.4)'; g.lineWidth = rng.range(0.7, 2);
    g.beginPath();
    let x = rng.range(0, w), y = rng.range(0, h);
    g.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += rng.jitter(16); y += rng.range(6, 26); g.lineTo(x, y); }
    g.stroke();
  }
}

export function createCoreTextures(renderer = null) {
  const aniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() ?? 4);
  const make = (w, h, paint, opts = {}) => canvasTexture(w, h, paint, { anisotropy: aniso, ...opts });
  const tex = {
    woodPlanks: make(1024, 1024, paintWoodPlanks),
    woodFine: make(512, 512, paintWoodFine),
    barkPine: make(512, 1024, paintBarkPine),
    barkBirch: make(512, 1024, paintBarkBirch),
    roofShingle: make(1024, 1024, paintRoofShingle),
    roofMetal: make(512, 512, paintRoofMetal),
    stone: make(512, 512, paintStone),
    soil: make(512, 512, paintSoil),
    canvas: make(512, 512, paintCanvas),
    plaid: make(512, 512, paintPlaid),
    linen: make(256, 256, paintLinen),
    paper: make(512, 512, paintPaper),
    dirt: make(512, 512, paintDirt),
    glow: make(256, 256, paintGlow, { clamp: true }),
    smoke: make(256, 256, paintSmoke, { clamp: true }),
    spark: make(128, 128, paintSpark, { clamp: true }),
  };
  // Текстуры-карты для повторения: caller может клонировать и менять repeat.
  tex.make = make;
  return tex;
}

// Клонировать текстуру с нужным повтором (общий canvas, свой repeat).
export function repeatTexture(texture, rx = 1, ry = 1) {
  const t = texture.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}
