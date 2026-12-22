// miniForestCamp · js/props/firewood.js
// Навес с поленницей, колода для рубки, топор, пила, корзина с растопкой.
// Зона WOODPILE. Статика сшита в merge/InstancedMesh; update — синусы, тент, чипы.
import * as THREE from 'three';
import {
  mesh, tube, canvasTexture, std, matte, makeRng, clamp, lerp, easeOutCubic,
  easeInOutCubic, TAU, instanced, merge, transformed, glowSprite,
} from '../core/kit.js';
import { repeatTexture } from '../core/textures.js';
import { WOODPILE } from '../core/layout.js';
// ---------------------------------------------------------------------------
// Локальные canvas-текстуры
// ---------------------------------------------------------------------------
function paintEndGrain(g, w, h) {
  const rng = makeRng(311), c = w / 2;
  g.fillStyle = '#c9a271'; g.fillRect(0, 0, w, h);
  const bg = g.createRadialGradient(c, c, 2, c, c, c);
  bg.addColorStop(0, '#ecd0a0'); bg.addColorStop(0.35, '#d9b57f'); bg.addColorStop(0.72, '#c59c68');
  bg.addColorStop(0.93, '#9d7345'); bg.addColorStop(1, '#5d3f27');
  g.fillStyle = bg; g.beginPath(); g.arc(c, c, c, 0, TAU); g.fill();
  for (let i = 0; i < 16; i++) {
    const r = 7 + i * 7.6 + rng.jitter(1.4);
    g.strokeStyle = i % 2 ? 'rgba(105,70,38,.34)' : 'rgba(250,230,190,.28)';
    g.lineWidth = 1 + (i % 3) * 0.55; g.beginPath();
    for (let k = 0; k <= 32; k++) {
      const a = (k / 32) * TAU;
      const rr = r * (1 + 0.05 * Math.sin(a * 3 + i * 0.8) + 0.025 * Math.sin(a * 5 - i * 1.7));
      const x = c + Math.cos(a) * rr, y = c + Math.sin(a) * rr;
      if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath(); g.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const a = rng.range(0, TAU), r0 = rng.range(6, 26), r1 = rng.range(84, 121);
    g.strokeStyle = 'rgba(56,35,19,.72)'; g.lineWidth = rng.range(1.1, 2.8); g.lineCap = 'round';
    g.beginPath(); g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
    let aa = a;
    for (let s = 1; s <= 5; s++) { aa += rng.jitter(0.09); const rr = lerp(r0, r1, s / 5); g.lineTo(c + Math.cos(aa) * rr, c + Math.sin(aa) * rr); }
    g.stroke();
  }
  for (let i = 0; i < 320; i++) {
    const a = rng.range(0, TAU), rr = Math.sqrt(rng.next()) * c * 0.94;
    g.fillStyle = rng.chance(0.5) ? 'rgba(70,45,24,.26)' : 'rgba(255,240,208,.22)';
    g.fillRect(c + Math.cos(a) * rr, c + Math.sin(a) * rr, rng.range(0.8, 2.2), rng.range(0.8, 2.6));
  }
  g.strokeStyle = '#5a3c25'; g.lineWidth = 9; g.beginPath(); g.arc(c, c, c - 4.5, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(30,20,12,.65)'; g.lineWidth = 2.5; g.beginPath(); g.arc(c, c, c - 1.5, 0, TAU); g.stroke();
}
function paintSign(g, w, h) {
  const rng = makeRng(77);
  g.fillStyle = '#3b2a1b'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#493424'; g.fillRect(0, 1, w, h / 2 - 2);
  g.fillStyle = '#402d1d'; g.fillRect(0, h / 2 + 1, w, h / 2 - 2);
  for (let i = 0; i < 110; i++) {
    g.strokeStyle = rng.chance(0.5) ? 'rgba(20,12,6,.36)' : 'rgba(196,156,104,.15)';
    g.lineWidth = rng.range(0.6, 2.4);
    const y = rng.range(4, h - 4);
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 3 + rng.jitter(2));
    g.stroke();
  }
  g.strokeStyle = '#c9a468'; g.lineWidth = 5; g.strokeRect(8, 8, w - 16, h - 16);
  g.strokeStyle = 'rgba(25,15,8,.8)'; g.lineWidth = 2; g.strokeRect(14, 14, w - 28, h - 28);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 94px Georgia, "Times New Roman", serif';
  g.fillStyle = 'rgba(14,8,4,.65)'; g.fillText('ДРОВА', w / 2 + 3, h / 2 - 1);
  g.fillStyle = '#f7e9ca'; g.fillText('ДРОВА', w / 2, h / 2 - 5);
  g.font = 'italic 600 23px Georgia, "Times New Roman", serif';
  g.fillStyle = '#d8b77e'; g.fillText('берёза · сосна · сухие', w / 2, h - 27);
  g.strokeStyle = '#d8b77e'; g.lineWidth = 2; g.beginPath();
  g.moveTo(36, h - 27); g.lineTo(104, h - 27); g.moveTo(w - 104, h - 27); g.lineTo(w - 36, h - 27); g.stroke();
  for (const sx of [28, w - 28]) {
    g.fillStyle = '#c9a468';
    g.beginPath(); g.arc(sx, 28, 3.2, 0, TAU); g.fill();
    g.beginPath(); g.arc(sx, h - 28, 3.2, 0, TAU); g.fill();
  }
}
function paintWicker(g, w, h) {
  const rng = makeRng(55);
  g.fillStyle = '#6b4e2c'; g.fillRect(0, 0, w, h);
  const rows = 10, cols = 12, cw = w / cols, rh = h / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const odd = (r + c) % 2 === 0;
    g.fillStyle = odd ? '#a17d4c' : '#7c5d35';
    g.beginPath(); g.roundRect(c * cw + 1, r * rh + 2, cw - 2, rh - 4, 4); g.fill();
    g.fillStyle = odd ? 'rgba(242,214,156,.28)' : 'rgba(30,18,8,.28)'; g.fillRect(c * cw + 3, r * rh + 3, cw - 6, 2);
    g.fillStyle = 'rgba(34,20,8,.3)'; g.fillRect(c * cw + 3, r * rh + rh - 5, cw - 6, 2);
  }
  for (let c = 0; c <= cols; c++) { g.fillStyle = 'rgba(40,26,12,.55)'; g.fillRect(c * cw - 1.5, 0, 3, h); }
  for (let i = 0; i < 40; i++) {
    g.fillStyle = rng.chance(0.5) ? 'rgba(240,214,160,.1)' : 'rgba(20,12,5,.14)';
    g.fillRect(rng.range(0, w), rng.range(0, h), rng.range(2, 14), rng.range(1, 5));
  }
}
function paintSawdust(g, w, h) {
  const rng = makeRng(91);
  g.clearRect(0, 0, w, h);
  for (let i = 0; i < 1600; i++) {
    const a = rng.next() * TAU, r = Math.pow(rng.next(), 0.68) * w * 0.48;
    const x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r * 0.8;
    const alpha = (1 - r / (w * 0.48)) * rng.range(0.25, 0.8);
    g.fillStyle = rng.chance(0.5) ? 'rgba(228,200,146,' + alpha.toFixed(3) + ')' : 'rgba(146,110,64,' + alpha.toFixed(3) + ')';
    g.beginPath(); g.ellipse(x, y, rng.range(1, 4.5), rng.range(0.7, 1.8), rng.next() * 3, 0, TAU); g.fill();
  }
}
// Брус/бревно между двумя точками — для слияния в общий BufferGeometry.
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
// buildFirewood
// ---------------------------------------------------------------------------
export function buildFirewood(ctx) {
  const M = ctx.materials, T = ctx.tex;
  const root = new THREE.Group();
  root.name = 'firewood';
  const add = (o) => { root.add(o); return o; };
  const rng = makeRng(417);
  const pick = (arr) => arr[Math.floor(rng.next() * arr.length)];
  const CX = WOODPILE.cx, CZ = WOODPILE.cz;
  const BLKX = WOODPILE.chopBlock.x, BLKZ = WOODPILE.chopBlock.z;
  const HW = 1.84, FZ = -0.08, BZP = -1.76;
  const pxL = CX - HW, pxR = CX + HW;
  const SLOPE = -0.2026;
  const roofY = (z) => 2.0995 + 0.2054 * (z + 0.86);
  // ---- материалы ------------------------------------------------------------
  const endTex = canvasTexture(256, 256, paintEndGrain, { clamp: true });
  const endMat = std({ map: endTex, roughness: 0.9 });
  const splitMat = std({ map: repeatTexture(T.woodFine, 1, 1), roughness: 0.9, side: THREE.DoubleSide });
  const barkLogMat = std({ map: repeatTexture(T.barkPine, 1.15, 0.8), roughness: 1 });
  const blockBarkMat = std({ map: repeatTexture(T.barkPine, 1.6, 0.55), color: 0xcdb9a2, roughness: 1 });
  const postMat = std({ map: repeatTexture(T.woodFine, 1, 1.4), color: 0x7e6247, roughness: 0.9 });
  const boardMat = std({ map: repeatTexture(T.woodFine, 1.2, 1.1), color: 0x8a6d50, roughness: 0.92 });
  const roofMat = std({ map: repeatTexture(T.roofShingle, 2.0, 1.35), color: 0xf2eadc, roughness: 0.96 });
  const tarpMat = std({ map: repeatTexture(T.canvas, 1.4, 2.2), color: 0xd9c9a6, roughness: 0.97, side: THREE.DoubleSide });
  const wickerMat = std({ map: canvasTexture(256, 256, paintWicker), roughness: 0.95, side: THREE.DoubleSide });
  const handleMat = std({ map: repeatTexture(T.woodFine, 0.6, 1.2), color: 0xd9bb90, roughness: 0.68 });
  const enamelMat = std({ color: 0xe9e3d2, roughness: 0.3, metalness: 0.08, side: THREE.DoubleSide });
  const blueRimMat = std({ color: 0x31536a, roughness: 0.35, metalness: 0.15 });
  const shingleMat = std({ roughness: 0.95 }), mossMat = std({ roughness: 1 }), chipMat = std({ roughness: 0.9 });
  const grassMat = std({ roughness: 0.95, side: THREE.DoubleSide });
  const cutMat = matte(0x4a3421, { roughness: 0.95 }), rustMat = matte(0x7a4a2a, { roughness: 0.95 });
  const steelMat = M.steel, ironMat = M.iron, ropeMat = M.rope;
  // ---- сшивка статики -------------------------------------------------------
  const postGeos = [], boardGeos = [], ropeGeos = [], stoneGeos = [], ironGeos = [], cutGeos = [];
  const boxAt = (arr, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => arr.push(transformed(new THREE.BoxGeometry(w, h, d), { x, y, z, rx, ry, rz }));
  const cylAt = (arr, rt, rb, hh, seg, x, y, z, rx = 0, ry = 0, rz = 0) => arr.push(transformed(new THREE.CylinderGeometry(rt, rb, hh, seg), { x, y, z, rx, ry, rz }));
  // ---- стойки, балки, обвязка ------------------------------------------------
  boxAt(postGeos, 0.14, 2.06, 0.14, pxL, 1.03, FZ, 0, 0.04, 0.015);
  boxAt(postGeos, 0.14, 2.06, 0.14, pxR, 1.03, FZ, 0, -0.03, -0.02);
  boxAt(postGeos, 0.13, 1.74, 0.13, pxL, 0.87, BZP, 0, 0.02, 0);
  boxAt(postGeos, 0.13, 1.74, 0.13, pxR, 0.87, BZP, 0, -0.02, 0);
  boxAt(postGeos, 4.12, 0.14, 0.15, CX, 2.045, FZ);
  boxAt(postGeos, 4.10, 0.12, 0.13, CX, 1.71, BZP);
  postGeos.push(beamGeo([pxL, 2.10, -0.02], [pxL, 1.74, -1.82], 0.052, 6));
  postGeos.push(beamGeo([pxR, 2.10, -0.02], [pxR, 1.74, -1.82], 0.052, 6));
  postGeos.push(beamGeo([pxL + 0.02, 1.40, FZ + 0.01], [pxL + 0.52, 1.99, FZ], 0.036, 6));
  postGeos.push(beamGeo([pxR - 0.02, 1.40, FZ + 0.01], [pxR - 0.52, 1.99, FZ], 0.036, 6));
  postGeos.push(beamGeo([pxL + 0.02, 1.22, BZP], [pxL + 0.46, 1.68, BZP], 0.032, 6));
  postGeos.push(beamGeo([pxR - 0.02, 1.22, BZP], [pxR - 0.46, 1.68, BZP], 0.032, 6));
  // стропила
  for (const rx of [CX - 1.80, CX - 0.90, CX, CX + 0.90, CX + 1.80]) {
    boxAt(postGeos, 0.07, 0.09, 2.32, rx, 2.006, -0.86, SLOPE);
  }
  // передняя и задняя ветровые доски
  boxAt(postGeos, 4.40, 0.085, 0.035, CX, 2.285, 0.286, SLOPE);
  boxAt(postGeos, 4.40, 0.08, 0.035, CX, 1.818, -2.0, SLOPE);
  // ---- задняя стенка и боковины ----------------------------------------------
  for (let i = 0; i < 8; i++) {
    const bw = 0.435;
    const bx = CX - 1.78 + 0.2175 + i * 0.446;
    boxAt(boardGeos, bw, 1.62 + rng.jitter(0.03), 0.036, bx, 0.87 + rng.jitter(0.015), -1.71, 0, 0, rng.jitter(0.008));
  }
  boxAt(postGeos, 3.56, 0.07, 0.05, CX, 0.46, -1.735);
  boxAt(postGeos, 3.56, 0.07, 0.05, CX, 1.25, -1.735);
  for (let i = 0; i < 4; i++) {
    const bz = -1.50 + i * 0.435;
    boxAt(boardGeos, 0.038, 1.58 + rng.jitter(0.03), 0.42, pxL + 0.02, 0.87, bz, 0, 0, rng.jitter(0.01));
  }
  boxAt(postGeos, 0.045, 0.07, 1.58, pxL + 0.045, 1.30, -1.02);
  boxAt(postGeos, 0.045, 0.07, 1.58, pxL + 0.045, 0.62, -1.02);
  boxAt(boardGeos, 0.04, 0.18, 1.52, pxR - 0.01, 0.20, -0.92);
  boxAt(boardGeos, 0.04, 0.92, 0.44, pxR - 0.01, 0.66, -1.50);
  boxAt(postGeos, 0.05, 0.07, 1.48, pxR - 0.02, 1.14, -0.95);
  // ---- каменные подкладки под стойки + камни --------------------------------
  for (const [sx, sz] of [[pxL, FZ], [pxR, FZ], [pxL, BZP], [pxR, BZP]]) {
    stoneGeos.push(transformed(new THREE.BoxGeometry(0.26, 0.10, 0.26), { x: sx + rng.jitter(0.02), y: 0.05, z: sz + rng.jitter(0.02), ry: rng.jitter(0.25) }));
  }
  for (let i = 0; i < 9; i++) {
    const a = rng.range(0, TAU), rad = rng.range(0.2, 0.7);
    const sx = (i % 2 ? pxL : pxR) + Math.cos(a) * rad * 0.5;
    const sz = (i < 4 ? FZ : BZP) + Math.sin(a) * rad * 0.7;
    stoneGeos.push(transformed(new THREE.SphereGeometry(1, 7, 5), { x: sx, y: 0.03, z: sz, ry: rng.range(0, TAU), sx: rng.range(0.08, 0.19), sy: rng.range(0.04, 0.08), sz: rng.range(0.07, 0.16) }));
  }
  // крепёж, гвозди, скобы
  for (const sx of [pxL, pxR]) {
    cylAt(ironGeos, 0.012, 0.012, 0.025, 6, sx, 2.045, FZ + 0.078, Math.PI / 2);
    cylAt(ironGeos, 0.012, 0.012, 0.025, 6, sx, 1.71, BZP + 0.07, Math.PI / 2);
  }
  boxAt(ironGeos, 0.16, 0.028, 0.02, pxL, 2.10, FZ + 0.08);
  boxAt(ironGeos, 0.16, 0.028, 0.02, pxR, 2.10, FZ + 0.08);
  const addMerged = (geos, mat, name, cast = true) => {
    if (!geos.length) return null;
    return add(mesh(merge(geos), mat, { name, cast, receive: true }));
  };
  addMerged(postGeos, postMat, 'timber');
  addMerged(boardGeos, boardMat, 'boards');
  addMerged(stoneGeos, M.stoneDark, 'footings');
  addMerged(ironGeos, ironMat, 'ironware');
  // ---- крыша: основа, дранка, мох, трава -------------------------------------
  add(mesh(new THREE.BoxGeometry(4.38, 0.05, 2.32), roofMat, { x: CX, y: 2.075, z: -0.86, rx: SLOPE, name: 'roof' }));
  const shingleT = [];
  const shingleCols = [0x8a7660, 0x6f5d4a, 0x7d6a55, 0x9a866d, 0x655647, 0x84725d, 0x76644f];
  for (const rowZ of [0.13, -0.33, -0.79]) {
    let x = CX - 2.13 + rng.range(0, 0.08);
    while (x < CX + 2.13) {
      const ww = rng.range(0.15, 0.24);
      const zz = rowZ + rng.jitter(0.025);
      if (!rng.chance(0.08)) {
        shingleT.push({
          x: x + ww / 2, y: roofY(zz) + 0.021, z: zz,
          rx: SLOPE - 0.015, ry: rng.jitter(0.03), rz: rng.jitter(0.025),
          sx: ww - 0.012, sy: 0.022, sz: rng.range(0.24, 0.32), color: pick(shingleCols),
        });
      }
      x += ww + 0.006;
    }
  }
  add(instanced(root, new THREE.BoxGeometry(1, 1, 1), shingleMat, shingleT, { name: 'shingles', cast: true }));
  const mossCols = [0x5f6e43, 0x6d7a4c, 0x4f5d3a, 0x7b8556, 0x59683d, 0x858d58];
  const mossT = [];
  for (let i = 0; i < 22; i++) {
    const x = CX + rng.range(-2.06, 2.06);
    const z = rng.range(-1.9, 0.2);
    mossT.push({ x, y: roofY(z) + 0.03, z, ry: rng.range(0, TAU), sx: rng.range(0.08, 0.23), sy: rng.range(0.022, 0.05), sz: rng.range(0.07, 0.18), color: pick(mossCols) });
  }
  for (let i = 0; i < 12; i++) {
    const a = rng.range(0, TAU), rad = rng.range(0.3, 1.0);
    const gx = (i % 2 ? pxL : pxR) + Math.cos(a) * rad * 0.45;
    const gz = (i < 6 ? FZ : BZP) + Math.sin(a) * rad * 0.7;
    mossT.push({ x: gx, y: 0.02, z: gz, ry: rng.range(0, TAU), sx: rng.range(0.08, 0.2), sy: rng.range(0.02, 0.04), sz: rng.range(0.07, 0.16), color: pick(mossCols) });
  }
  for (let i = 0; i < 8; i++) {
    const a = i * 0.8 + 0.3, rad = 0.33 + rng.range(0, 0.06);
    mossT.push({ x: BLKX + Math.cos(a) * rad, y: 0.02, z: BLKZ + Math.sin(a) * rad, ry: a, sx: rng.range(0.07, 0.13), sy: 0.03, sz: rng.range(0.06, 0.1), color: pick(mossCols) });
  }
  add(instanced(root, new THREE.SphereGeometry(1, 8, 5), mossMat, mossT, { name: 'moss', cast: false }));
  const grassGeo = new THREE.ConeGeometry(0.016, 0.24, 4);
  grassGeo.translate(0, 0.12, 0);
  const grassCols = [0x6b7a43, 0x7c8a4d, 0x5c6c3b, 0x8a9257, 0x738247];
  const grassT = [];
  for (let i = 0; i < 34; i++) {
    let x, z, y = 0;
    if (i < 14) { x = CX + rng.range(-2.1, 2.1); z = rng.range(-1.95, 0.24); y = roofY(z) + 0.02; }
    else {
      const side = i % 2 ? pxL : pxR;
      x = side + rng.jitter(0.28); z = rng.range(-1.9, 0.15);
      if (Math.abs(z) < 0.05) z += 0.1;
    }
    grassT.push({ x, y, z, rx: rng.jitter(0.28), ry: rng.range(0, TAU), rz: rng.jitter(0.3), sx: rng.range(0.7, 1.5), sy: rng.range(0.7, 1.5), sz: rng.range(0.7, 1.5), color: pick(grassCols) });
  }
  add(instanced(root, grassGeo, grassMat, grassT, { name: 'grass', cast: false }));
  // ---- свёрнутый тент на крыше -----------------------------------------------
  const roll = mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.18, 12, 1), tarpMat, { x: CX + 1.24, y: roofY(-0.42) + 0.085, z: -0.42, rz: Math.PI / 2, name: 'tarpRoll' });
  add(roll);
  for (const dx of [-0.34, 0.32]) {
    ropeGeos.push(transformed(new THREE.TorusGeometry(0.092, 0.009, 5, 16), { x: CX + 1.24 + dx, y: roofY(-0.42) + 0.085, z: -0.42, ry: Math.PI / 2 }));
  }
  // свисающий угол тента
  const tarpTail = mesh(new THREE.PlaneGeometry(0.34, 0.42, 1, 4), tarpMat, { x: CX + 1.78, y: roofY(0.16) - 0.18, z: 0.24, rx: -0.12, ry: 0.15, name: 'tarpTail' });
  add(tarpTail);
  // ---- парусина-занавес на левом краю (покачивается) --------------------------
  const flapW = 0.68, flapH = 1.0;
  const flapGeo = new THREE.PlaneGeometry(flapW, flapH, 6, 9);
  const flap = mesh(flapGeo, tarpMat, { x: CX - 1.45, y: 1.42, z: 0.065, name: 'canvasFlap' });
  flap.castShadow = true;
  add(flap);
  const flapBase = flapGeo.attributes.position.array.slice();
  // верёвка и планка над занавесью
  ropeGeos.push(transformed(new THREE.CylinderGeometry(0.014, 0.014, 0.8, 6), { x: CX - 1.45, y: 1.94, z: 0.075, rz: Math.PI / 2 }));
  boxAt(postGeos, 0.74, 0.035, 0.05, CX - 1.45, 1.925, 0.065);
  // ---- вывеска «ДРОВА» --------------------------------------------------------
  const signG = new THREE.Group();
  signG.name = 'sign';
  signG.position.set(CX + 0.75, 1.965, 0.04);
  add(signG);
  for (const dx of [-0.29, 0.29]) {
    const rp = mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.075, 5), ropeMat, { x: dx, y: -0.037, z: 0, parent: signG });
    rp.castShadow = false;
  }
  const signBoard = mesh(new THREE.BoxGeometry(0.78, 0.265, 0.035), postMat, { x: 0, y: -0.165, z: 0, parent: signG });
  signBoard.castShadow = true;
  const signFrameGeos = [];
  boxAt(signFrameGeos, 0.82, 0.035, 0.05, 0, -0.027, 0);
  boxAt(signFrameGeos, 0.82, 0.035, 0.05, 0, -0.303, 0);
  boxAt(signFrameGeos, 0.035, 0.31, 0.05, -0.393, -0.165, 0);
  boxAt(signFrameGeos, 0.035, 0.31, 0.05, 0.393, -0.165, 0);
  const signFrame = mesh(merge(signFrameGeos), postMat, { parent: signG, cast: true });
  signFrame.name = 'signFrame';
  const signTex = canvasTexture(512, 176, paintSign, { clamp: true, anisotropy: 8 });
  const signFace = mesh(new THREE.PlaneGeometry(0.745, 0.245), std({ map: signTex, roughness: 0.86 }), { x: 0, y: -0.165, z: 0.0185, parent: signG, cast: false });
  signFace.name = 'signFace';
  // ---- дрова: геометрия полена-половинки --------------------------------------
  const barkGeo = new THREE.CylinderGeometry(1, 1, 1, 7, 1, true, Math.PI / 2, Math.PI);
  barkGeo.rotateX(Math.PI / 2);
  const cutGeo = new THREE.PlaneGeometry(2, 1);
  cutGeo.rotateX(-Math.PI / 2);
  const capGeo = new THREE.CircleGeometry(1, 8, 0, Math.PI);
  capGeo.translate(0, 0, 0.5);
  const barkT = [], cutT = [], capT = [];
  const barkCols = [0xf2e2d0, 0xe2cfba, 0xd6c0a8, 0xfff0dc, 0xcdb79e, 0xe8d6c0];
  const capCols = [0xfff0d6, 0xf3ddb8, 0xe7cba0, 0xd9b98c, 0xfbe8c4, 0xeed6ad];
  const cutCols = [0xf7e6c8, 0xe9d2ae, 0xfff2da, 0xddc29a, 0xf2deb9];
  const dim = (hex, f) => {
    const c = new THREE.Color(hex).multiplyScalar(f);
    return c.getHex();
  };
  function pushLog(xc, yb, zc, r, len, flip, tilt, yaw, shade) {
    const rz = flip ? Math.PI + tilt : tilt;
    barkT.push({ x: xc, y: yb, z: zc, rz, ry: yaw, sx: r, sy: r, sz: len, color: dim(pick(barkCols), shade) });
    cutT.push({ x: xc, y: yb, z: zc, rz, ry: yaw, sx: r, sy: r, sz: len, color: dim(pick(cutCols), shade) });
    capT.push({ x: xc, y: yb, z: zc, rz, ry: yaw, sx: r, sy: r, sz: len, color: dim(pick(capCols), shade) });
  }
  const rowsR = [0.094, 0.08, 0.09, 0.074, 0.098, 0.084, 0.09, 0.076, 0.088, 0.082, 0.095, 0.08, 0.09, 0.084, 0.078, 0.086, 0.08];
  const rowYs = [];
  let yy = 0.105;
  for (let r = 0; r < rowsR.length; r++) { rowYs.push(yy); yy += rowsR[r] + 0.004; }
  const X0 = CX - 1.73, X1 = CX + 1.73;
  const frontHole = (row, x) => (row <= 1 && x > -8.62) || (row >= 5 && row <= 7 && x < -10.42) || (row >= 9 && row <= 11 && x > -9.7 && x < -9.2) || (row === 14 && (x < -10.25 || x > -8.2)) || (row === 15 && (x < -9.85 || x > -8.55)) || (row === 16 && (x < -9.6 || x > -8.85));
  const backHole = (row, x) => (row >= 14 && (x < -10.0 || x > -8.4)) || (row >= 8 && row <= 9 && x > -8.3 && x < -7.95) || (row <= 1 && x > -8.0);
  for (let row = 0; row < rowsR.length; row++) {
    const baseR = rowsR[row];
    const y0 = rowYs[row];
    let x = X0 + (row % 2 ? 0.085 : 0);
    while (x < X1 - 0.07) {
      const r = clamp(baseR + rng.jitter(0.007), 0.06, 0.11);
      const gap = rng.range(0.006, 0.02);
      if (x + 2 * r > X1) break;
      const xc = x + r;
      x += 2 * r + gap;
      if (frontHole(row, xc)) continue;
      const len = rng.range(0.6, 0.68);
      const flip = rng.chance(row > 12 ? 0.28 : 0.12);
      const tilt = rng.jitter(0.05);
      const yaw = rng.jitter(0.055);
      const zc = -0.60 + rng.jitter(0.032);
      pushLog(xc, y0 + (flip ? r : 0) + 0.002, zc, r, len, flip, tilt, yaw, 1);
    }
  }
  for (let row = 0; row < rowsR.length - 1; row++) {
    const baseR = rowsR[row];
    const y0 = rowYs[row];
    let x = X0 + (row % 2 ? 0 : 0.085);
    while (x < X1 - 0.07) {
      const r = clamp(baseR + rng.jitter(0.006), 0.06, 0.11);
      const gap = rng.range(0.006, 0.02);
      if (x + 2 * r > X1) break;
      const xc = x + r;
      x += 2 * r + gap;
      if (backHole(row, xc)) continue;
      const len = rng.range(0.58, 0.64);
      const flip = rng.chance(0.1);
      const zc = -1.25 + rng.jitter(0.025);
      pushLog(xc, y0 + (flip ? r : 0) + 0.002, zc, r, len, flip, rng.jitter(0.04), rng.jitter(0.04), 0.74);
    }
  }
  // пара колотых поленьев, брошенных у колоды
  pushLog(-6.32, 0.03, -0.02, 0.082, 0.62, false, 0.02, 0.95, 1);
  pushLog(-6.48, 0.03, 0.14, 0.075, 0.58, true, 0.03, 1.1, 0.96);
  pushLog(-6.95, 0.03, 0.16, 0.085, 0.64, false, 0.01, 0.22, 1);
  add(instanced(root, barkGeo, barkLogMat, barkT, { name: 'logsBark' }));
  add(instanced(root, cutGeo, splitMat, cutT, { name: 'logsSplit' }));
  add(instanced(root, capGeo, endMat, capT, { name: 'logsEnds' }));
  // ---- колода, полено, топор ---------------------------------------------------
  const blockG = new THREE.Group();
  blockG.name = 'chopBlock';
  blockG.position.set(BLKX, 0, BLKZ);
  add(blockG);
  const blockMesh = mesh(new THREE.CylinderGeometry(0.30, 0.335, 0.46, 16, 2), [blockBarkMat, endMat, endMat], { y: 0.23, parent: blockG, name: 'stump' });
  blockMesh.castShadow = true;
  const blockTop = mesh(new THREE.CircleGeometry(0.292, 18), endMat, { y: 0.463, rx: -Math.PI / 2, rz: 0.6, parent: blockG, cast: false });
  blockTop.name = 'stumpTop';
  // корневые наросты
  const rootGeos = [];
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + 0.4;
    rootGeos.push(transformed(new THREE.ConeGeometry(0.075, 0.2, 6), { x: Math.cos(a) * 0.31, y: 0.09, z: Math.sin(a) * 0.31, rx: Math.sin(a) * 0.6, rz: -Math.cos(a) * 0.6, ry: a }));
  }
  const blockRoots = mesh(merge(rootGeos), blockBarkMat, { parent: blockG, name: 'stumpRoots' });
  blockRoots.castShadow = true;
  // зарубки на пне
  boxAt(cutGeos, 0.018, 0.006, 0.2, -0.11, 0.468, 0.04, 0, 0.6);
  boxAt(cutGeos, 0.016, 0.006, 0.17, -0.06, 0.468, -0.08, 0, -0.35);
  boxAt(cutGeos, 0.014, 0.006, 0.12, 0.1, 0.468, 0.13, 0, 1.1);
  // полено на колоде (целое) и половинки
  const billetG = new THREE.Group();
  billetG.position.set(0, 0.46, 0);
  blockG.add(billetG);
  const billet = mesh(new THREE.CylinderGeometry(0.112, 0.118, 0.24, 14, 1), [blockBarkMat, endMat, endMat], { y: 0.12, parent: billetG, name: 'billet' });
  billet.castShadow = true;
  const billetCrack = mesh(new THREE.BoxGeometry(0.014, 0.006, 0.2), cutMat, { y: 0.242, parent: billetG, rx: 0, ry: 0.5, cast: false });
  billetCrack.name = 'billetCrack';
  const halvesG = new THREE.Group();
  halvesG.position.set(0, 0.46, 0);
  halvesG.visible = false;
  blockG.add(halvesG);
  function makeHalf(sign) {
    const grp = new THREE.Group();
    const tg = new THREE.CylinderGeometry(0.112, 0.118, 0.24, 7, 1, false, sign < 0 ? Math.PI : 0, Math.PI);
    tg.translate(0, 0.12, 0);
    const bm = new THREE.Mesh(tg, [blockBarkMat, endMat, endMat]);
    bm.castShadow = true; bm.receiveShadow = true;
    grp.add(bm);
    const pg = new THREE.PlaneGeometry(0.232, 0.24);
    pg.rotateY(sign < 0 ? Math.PI / 2 : -Math.PI / 2);
    pg.translate(0, 0.12, 0);
    const fm = new THREE.Mesh(pg, splitMat);
    fm.castShadow = false; fm.receiveShadow = true;
    grp.add(fm);
    return grp;
  }
  const halfL = makeHalf(-1);
  const halfR = makeHalf(1);
  halvesG.add(halfL, halfR);
  // топор: рукоять + клин + ржавчина; качается вокруг точки хвата
  const axe = new THREE.Group();
  axe.name = 'axe';
  const REST = 2.60, RAISE = 0.16;
  axe.position.set(BLKX + 0.22, 1.47, BLKZ + 0.02);
  axe.rotation.z = REST;
  add(axe);
  const axeBody = new THREE.Group();
  axeBody.rotation.y = 0.15;
  axe.add(axeBody);
  const handleGeo = new THREE.CylinderGeometry(0.023, 0.034, 0.82, 8, 2);
  handleGeo.translate(0, 0.41, 0);
  const handleMesh = mesh(handleGeo, handleMat, { parent: axeBody, name: 'axeHandle' });
  handleMesh.castShadow = true;
  const grip = mesh(new THREE.CylinderGeometry(0.036, 0.039, 0.17, 8, 1), M.leather, { y: 0.09, parent: axeBody });
  grip.castShadow = true;
  const gripRopes = [];
  for (const gy of [0.03, 0.09, 0.15]) {
    gripRopes.push(transformed(new THREE.TorusGeometry(0.039, 0.0045, 5, 14), { y: gy, rx: Math.PI / 2 }));
  }
  const gripRopeMesh = mesh(merge(gripRopes), ropeMat, { parent: axeBody, cast: false });
  gripRopeMesh.name = 'axeGripRope';
  const headParts = [];
  boxAt(headParts, 0.058, 0.115, 0.052, 0.035, 0.77, 0);
  boxAt(headParts, 0.12, 0.13, 0.048, -0.055, 0.77, 0);
  boxAt(headParts, 0.09, 0.178, 0.022, -0.152, 0.77, 0);
  boxAt(headParts, 0.02, 0.195, 0.009, -0.204, 0.77, 0);
  cylAt(headParts, 0.036, 0.036, 0.16, 8, 0, 0.77, 0);
  boxAt(headParts, 0.022, 0.05, 0.026, 0, 0.85, 0);
  const axeHead = mesh(merge(headParts), steelMat, { parent: axeBody, name: 'axeHead' });
  axeHead.castShadow = true;
  const axeRust = [];
  boxAt(axeRust, 0.07, 0.075, 0.002, -0.09, 0.745, 0.0252);
  boxAt(axeRust, 0.05, 0.06, 0.002, -0.155, 0.80, 0.0125);
  boxAt(axeRust, 0.045, 0.05, 0.002, -0.06, 0.79, -0.0252);
  boxAt(axeRust, 0.03, 0.06, 0.002, 0.035, 0.77, 0.0268);
  const axeRustMesh = mesh(merge(axeRust), rustMat, { parent: axeBody, cast: false });
  axeRustMesh.name = 'axeRust';
  // клин для колки и кружка на пне
  const wedgeParts = [];
  wedgeParts.push(transformed(new THREE.CylinderGeometry(0.012, 0.043, 0.15, 4), { x: -0.17, y: 0.53, z: 0.12, ry: 0.5, rz: 0.16 }));
  const wedgeMesh = mesh(merge(wedgeParts), steelMat, { parent: blockG, name: 'splittingWedge' });
  wedgeMesh.castShadow = true;
  const wedgeRust = mesh(new THREE.BoxGeometry(0.03, 0.04, 0.03), rustMat, { parent: blockG, x: -0.175, y: 0.555, z: 0.125, ry: 0.5, cast: false });
  const mugG = new THREE.Group(); mugG.position.set(0.19, 0.464, -0.13); mugG.rotation.y = -0.4; blockG.add(mugG);
  const mugBody = mesh(new THREE.CylinderGeometry(0.046, 0.04, 0.09, 12, 1, true), enamelMat, { y: 0.047, parent: mugG });
  mugBody.castShadow = true;
  mesh(new THREE.CircleGeometry(0.04, 12), enamelMat, { y: 0.004, rx: -Math.PI / 2, parent: mugG, cast: false });
  mesh(new THREE.TorusGeometry(0.046, 0.005, 5, 16), blueRimMat, { y: 0.092, rx: Math.PI / 2, parent: mugG });
  mesh(new THREE.TorusGeometry(0.028, 0.006, 5, 12, Math.PI), blueRimMat, { x: 0.056, y: 0.05, parent: mugG, rz: -Math.PI / 2 });
  // ---- пила-ножовка на передней правой стойке ---------------------------------
  const sawG = new THREE.Group();
  sawG.name = 'handsaw';
  sawG.position.set(pxR - 0.005, 0.80, 0.062);
  sawG.rotation.y = -0.16;
  add(sawG);
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.045, 0); bladeShape.lineTo(0.028, 0);
  for (let i = 0; i < 16; i++) { const y0 = i * 0.029; bladeShape.lineTo(0.058, y0 + 0.012); bladeShape.lineTo(0.031, y0 + 0.025); }
  bladeShape.lineTo(0.047, 0.47); bladeShape.lineTo(-0.05, 0.50); bladeShape.closePath();
  const sawBlade = mesh(new THREE.ShapeGeometry(bladeShape), std({ color: 0xaeb6b4, metalness: 0.8, roughness: 0.42, side: THREE.DoubleSide }), { z: 0.016, parent: sawG, name: 'sawBlade' });
  sawBlade.castShadow = true;
  const sawHandleShape = new THREE.Shape();
  sawHandleShape.moveTo(-0.058, 0.475); sawHandleShape.lineTo(0.052, 0.475); sawHandleShape.lineTo(0.06, 0.56);
  sawHandleShape.quadraticCurveTo(0.07, 0.64, 0.02, 0.64); sawHandleShape.lineTo(-0.052, 0.64);
  sawHandleShape.quadraticCurveTo(-0.075, 0.63, -0.07, 0.57); sawHandleShape.closePath();
  const sawHole = new THREE.Path(); sawHole.absarc(-0.004, 0.575, 0.022, 0, TAU, true); sawHandleShape.holes.push(sawHole);
  const sawHandle = mesh(new THREE.ExtrudeGeometry(sawHandleShape, { depth: 0.03, bevelEnabled: false }), handleMat, { parent: sawG, name: 'sawHandle' });
  sawHandle.castShadow = true;
  mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 6), ironMat, { x: -0.004, y: 0.575, z: 0.03, rx: Math.PI / 2, parent: sawG });
  const sawRust = mesh(new THREE.PlaneGeometry(0.05, 0.09), rustMat, { x: -0.02, y: 0.22, z: 0.018, parent: sawG, cast: false });
  // ---- фонарь под передней балкой ---------------------------------------------
  const lanternPivot = new THREE.Group();
  lanternPivot.name = 'lantern';
  lanternPivot.position.set(CX + 1.30, 1.962, 0.015);
  add(lanternPivot);
  const chainGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.11, 5);
  chainGeo.translate(0, -0.055, 0);
  mesh(chainGeo, ironMat, { parent: lanternPivot, cast: false });
  const lampParts = [];
  lampParts.push(transformed(new THREE.ConeGeometry(0.08, 0.055, 10), { y: -0.155 }));
  lampParts.push(transformed(new THREE.CylinderGeometry(0.034, 0.045, 0.04, 8), { y: -0.125 }));
  lampParts.push(transformed(new THREE.TorusGeometry(0.03, 0.006, 5, 12), { y: -0.10 }));
  lampParts.push(transformed(new THREE.CylinderGeometry(0.072, 0.082, 0.035, 10), { y: -0.36 }));
  lampParts.push(transformed(new THREE.CylinderGeometry(0.085, 0.085, 0.014, 10), { y: -0.382 }));
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; lampParts.push(transformed(new THREE.CylinderGeometry(0.005, 0.005, 0.15, 4), { x: Math.cos(a) * 0.068, y: -0.275, z: Math.sin(a) * 0.068 })); }
  lampParts.push(transformed(new THREE.TorusGeometry(0.07, 0.0045, 4, 14), { y: -0.208, rx: Math.PI / 2 }));
  lampParts.push(transformed(new THREE.TorusGeometry(0.074, 0.0045, 4, 14), { y: -0.338, rx: Math.PI / 2 }));
  const lampMetal = mesh(merge(lampParts), ironMat, { parent: lanternPivot, cast: true });
  lampMetal.name = 'lanternMetal';
  const lampGlassMat = std({ color: 0x4a3215, emissive: 0xffb45c, emissiveIntensity: 2.2, roughness: 0.32, transparent: true, opacity: 0.93 });
  const lampGlass = mesh(new THREE.CylinderGeometry(0.05, 0.062, 0.15, 12, 1), lampGlassMat, { y: -0.275, parent: lanternPivot, name: 'lanternGlass' });
  lampGlass.castShadow = false;
  const lampCoreMat = new THREE.MeshBasicMaterial({ color: 0xffd08a, transparent: true, opacity: 0.95, toneMapped: false });
  const lampCore = mesh(new THREE.SphereGeometry(0.02, 8, 6), lampCoreMat, { y: -0.285, parent: lanternPivot, cast: false, receive: false });
  const lampGlow = glowSprite(lanternPivot, T.glow, { color: 0xffb45c, opacity: 0.55, x: 0, y: -0.275, z: 0, scale: 0.95, renderOrder: 6 });
  const lampLight = new THREE.PointLight(0xffb060, 2.0, 5.2, 2);
  lampLight.position.set(0, -0.275, 0.04);
  lanternPivot.add(lampLight);
  // ---- моток верёвки на левой стойке ------------------------------------------
  for (let i = 0; i < 3; i++) ropeGeos.push(transformed(new THREE.TorusGeometry(0.105 - i * 0.006, 0.012, 6, 20), { x: pxL, y: 1.25, z: 0.05 + i * 0.022, rz: 0.08 * i }));
  cylAt(postGeos, 0.012, 0.015, 0.13, 6, pxL, 1.31, 0.07, Math.PI / 2);
  // ---- корзина с растопкой, береста, вязанка -----------------------------------
  const basketG = new THREE.Group();
  basketG.name = 'kindlingBasket';
  basketG.position.set(-7.62, 0, 0.0);
  add(basketG);
  const basketBody = mesh(new THREE.CylinderGeometry(0.235, 0.175, 0.27, 16, 1, true), wickerMat, { y: 0.135, parent: basketG });
  basketBody.castShadow = true;
  mesh(new THREE.CircleGeometry(0.175, 16), wickerMat, { y: 0.012, rx: -Math.PI / 2, parent: basketG, cast: false });
  mesh(new THREE.TorusGeometry(0.235, 0.02, 6, 22), wickerMat, { y: 0.27, rx: Math.PI / 2, parent: basketG });
  const handlePts = [];
  for (let i = 0; i <= 8; i++) { const a = Math.PI * i / 8; handlePts.push([Math.cos(a) * 0.235, 0.27 + Math.sin(a) * 0.16, 0]); }
  const basketHandle = tube(basketG, handlePts, 0.011, ropeMat, { segments: 14, radialSegments: 5 });
  basketHandle.castShadow = true;
  const kindleT = [];
  const kindleCols = [0xe4c79a, 0xc9a373, 0xb08a5d, 0xf0d9b2, 0x9c7a50, 0xd9bf95, 0x7c6044];
  for (let i = 0; i < 17; i++) {
    const a = rng.range(0, TAU), rad = rng.range(0, 0.12);
    kindleT.push({ x: Math.cos(a) * rad, y: 0.34 + rng.range(0, 0.07), z: Math.sin(a) * rad, rx: rng.jitter(0.28), ry: rng.range(0, TAU), rz: rng.jitter(0.32), sx: rng.range(0.018, 0.03), sy: rng.range(0.24, 0.4), sz: rng.range(0.018, 0.03), color: pick(kindleCols) });
  }
  const kindleMesh = instanced(basketG, new THREE.BoxGeometry(1, 1, 1), std({ color: 0xffffff, roughness: 0.92 }), kindleT, { name: 'kindling' });
  kindleMesh.castShadow = true;
  // береста в корзине и на земле
  const birchMat = M.birch;
  function barkCurl(parent, x, y, z, r, len, ry, rz, rx) {
    return mesh(new THREE.CylinderGeometry(r, r * 0.92, len, 7, 1, true, 0, Math.PI * 1.35), birchMat, { x, y, z, rx: rx ?? Math.PI / 2, ry, rz, parent, cast: true });
  }
  barkCurl(basketG, 0.03, 0.34, 0.02, 0.042, 0.2, 0.4, 0.25, 1.35);
  barkCurl(basketG, -0.07, 0.33, -0.05, 0.036, 0.18, 1.3, -0.3, 1.2);
  barkCurl(root, -8.06, 0.05, 0.07, 0.05, 0.22, 0.3, 0.15, Math.PI / 2);
  barkCurl(root, -7.98, 0.045, -0.14, 0.042, 0.19, 1.5, -0.2, Math.PI / 2);
  barkCurl(root, -7.24, 0.045, 0.12, 0.04, 0.2, 2.2, 0.2, Math.PI / 2);
  // вязанка хвороста у корзины
  const bundleG = new THREE.Group();
  bundleG.position.set(-8.0, 0.045, 0.28);
  bundleG.rotation.y = 0.5;
  add(bundleG);
  const bundleT = [];
  for (let i = 0; i < 7; i++) {
    bundleT.push({ x: rng.jitter(0.02), y: 0.05 + (i % 3) * 0.035, z: rng.jitter(0.02), rx: 0.03, ry: rng.jitter(0.05), rz: Math.PI / 2 + rng.jitter(0.04), sx: 0.02, sy: 0.42 + rng.range(0, 0.08), sz: 0.02, color: pick(kindleCols) });
  }
  instanced(bundleG, new THREE.BoxGeometry(1, 1, 1), std({ color: 0xffffff, roughness: 0.92 }), bundleT, { name: 'kindlingBundle' });
  for (const dx of [-0.11, 0.11]) mesh(new THREE.TorusGeometry(0.06, 0.008, 5, 12), ropeMat, { x: dx, y: 0.085, z: 0, rx: Math.PI / 2, parent: bundleG, cast: false });
  // ---- чурбаки (круглые неколотые) ---------------------------------------------
  const roundBark = [], roundCaps = [];
  function roundLog(x, y, z, r, len, rx = Math.PI / 2, ry = 0, rz = 0) {
    const t = { x, y, z, rx, ry, rz };
    roundBark.push(transformed(new THREE.CylinderGeometry(r * 0.95, r, len, 12, 1, true), t));
    const top = new THREE.CircleGeometry(r * 0.95, 12); top.rotateX(-Math.PI / 2); top.translate(0, len / 2, 0);
    const bot = new THREE.CircleGeometry(r, 12); bot.rotateX(Math.PI / 2); bot.translate(0, -len / 2, 0);
    roundCaps.push(transformed(top, t), transformed(bot, t));
  }
  roundLog(-6.18, 0.20, -1.08, 0.14, 0.4, 0, 0.25, 0.02);
  roundLog(-5.99, 0.18, -0.34, 0.12, 0.36, 0, -0.4, -0.03);
  roundLog(-5.90, 0.105, -0.82, 0.105, 0.52, Math.PI / 2, 0.55, 0);
  roundLog(-6.42, 0.10, -1.36, 0.10, 0.5, Math.PI / 2, 1.25, 0.02);
  // круглые поленья сверху поленницы (видны торцы)
  roundLog(-10.15, 1.54, -0.62, 0.098, 0.62, Math.PI / 2, 0.06, 0.02);
  roundLog(-9.8, 1.625, -0.66, 0.09, 0.6, Math.PI / 2, -0.05, -0.03);
  roundLog(-9.45, 1.70, -0.60, 0.082, 0.58, Math.PI / 2, 0.1, 0.02);
  roundLog(-9.62, 1.855, -0.62, 0.085, 0.58, Math.PI / 2, 0.35, -0.02);
  addMerged(roundBark, blockBarkMat, 'roundLogsBark');
  addMerged(roundCaps, endMat, 'roundLogsEnds');
  // ---- щепа, опилки ------------------------------------------------------------
  const sawTex = canvasTexture(256, 256, paintSawdust, { clamp: true });
  const sawMesh = mesh(new THREE.PlaneGeometry(1.9, 1.55), std({ map: sawTex, transparent: true, depthWrite: false, roughness: 1 }), { x: BLKX + 0.04, y: 0.012, z: BLKZ + 0.14, rx: -Math.PI / 2, rz: 0.3, cast: false, receive: false, name: 'sawdust' });
  sawMesh.renderOrder = 1;
  add(sawMesh);
  const chipCols = [0xe8d2ac, 0xd4b88c, 0xf2e0be, 0xb99b73, 0xcdb188, 0x9a7c56, 0xe0c69c];
  const staticChips = [];
  for (let i = 0; i < 54; i++) {
    const a = rng.range(0, TAU), rad = 0.18 + Math.pow(rng.next(), 0.7) * 0.78;
    const cx2 = BLKX + Math.cos(a) * rad * 1.15;
    const cz2 = BLKZ + 0.06 + Math.sin(a) * rad * 0.95;
    staticChips.push({ x: cx2, y: 0.011 + rng.range(0, 0.012), z: cz2, rx: rng.jitter(0.12), ry: rng.range(0, TAU), rz: rng.jitter(0.15), sx: rng.range(0.025, 0.075), sy: rng.range(0.006, 0.014), sz: rng.range(0.03, 0.1), color: pick(chipCols) });
  }
  for (let i = 0; i < 10; i++) {
    const a = rng.range(0, TAU), rad = rng.range(0.06, 0.28);
    staticChips.push({ x: BLKX + Math.cos(a) * rad, y: 0.471, z: BLKZ + Math.sin(a) * rad, rx: rng.jitter(0.1), ry: rng.range(0, TAU), rz: rng.jitter(0.1), sx: rng.range(0.02, 0.05), sy: 0.008, sz: rng.range(0.025, 0.06), color: pick(chipCols) });
  }
  add(instanced(root, new THREE.BoxGeometry(1, 1, 1), chipMat, staticChips, { name: 'chipsStatic', cast: false }));
  // ---- пул летящих щепок -------------------------------------------------------
  const CHIPS = 20;
  const chips = [];
  for (let i = 0; i < CHIPS; i++) {
    const a = (i / CHIPS) * TAU + rng.jitter(0.3);
    const sp = rng.range(0.5, 1.5);
    chips.push({
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, w: rng.range(0.025, 0.065), h: rng.range(0.008, 0.016), d: rng.range(0.04, 0.11),
      x0: BLKX + Math.cos(a) * rng.range(0.01, 0.12), y0: 0.69 + rng.range(0, 0.03), z0: BLKZ + Math.sin(a) * rng.range(0.01, 0.12), vx0: Math.cos(a) * sp * rng.range(0.7, 1.7), vy0: rng.range(1.4, 2.9), vz0: Math.sin(a) * sp * 0.9 + rng.range(0.1, 0.7),
      wx0: rng.jitter(9), wy0: rng.jitter(9), wz0: rng.jitter(9), color: pick(chipCols),
    });
  }
  const flyMesh = instanced(root, new THREE.BoxGeometry(1, 1, 1), chipMat, chips, { name: 'chipsFly', cast: false });
  flyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  flyMesh.frustumCulled = false;
  const chipDummy = new THREE.Object3D();
  // ---- пыль от удара -----------------------------------------------------------
  const dust = glowSprite(root, T.smoke, { color: 0xd8c6a8, opacity: 0, x: BLKX, y: 0.74, z: BLKZ + 0.06, scale: 0.6, blending: THREE.NormalBlending, depthWrite: false, renderOrder: 4, toneMapped: true });
  dust.name = 'chopDust';
  // ---- финальная сборка сшитых мелочей ---------------------------------------
  addMerged(ropeGeos, ropeMat, 'ropes');
  addMerged(cutGeos, cutMat, 'cutMarks', false);
  // ---- состояние анимации -------------------------------------------------------
  let chopT = -1, impactDone = false, chipT = -1, dustAge = -1;
  function resetHalves() {
    halfL.position.set(0, 0, 0); halfL.rotation.set(0, 0, 0); halfR.position.set(0, 0, 0); halfR.rotation.set(0, 0, 0);
    halvesG.visible = false; billetG.visible = true; blockG.position.y = 0;
    chipT = -1; flyMesh.count = 0; dustAge = -1; dust.material.opacity = 0;
  }
  function chop() {
    if (chopT >= 0) return false;
    chopT = 0;
    impactDone = false;
    resetHalves();
    return true;
  }
  function doImpact() {
    billetG.visible = false;
    halvesG.visible = true;
    chipT = 0;
    dustAge = 0;
    for (let i = 0; i < CHIPS; i++) {
      const c = chips[i];
      c.x = c.x0; c.y = c.y0; c.z = c.z0; c.vx = c.vx0; c.vy = c.vy0; c.vz = c.vz0;
      c.rx = rng.range(0, TAU); c.ry = rng.range(0, TAU); c.rz = rng.range(0, TAU); c.wx = c.wx0; c.wy = c.wy0; c.wz = c.wz0;
    }
    flyMesh.count = CHIPS;
  }
  function update(t, dt, state) {
    const step = Math.min(dt || 0.016, 0.05);
    const mode = (state && state.timeMode) || 'sunset';
    const night = mode === 'night' ? 1 : (mode === 'sunset' ? 0.42 : 0.1);
    // фонарь: покачивание + свет по режиму
    lanternPivot.rotation.z = Math.sin(t * 1.05) * 0.055 + Math.sin(t * 0.43 + 1.2) * 0.02;
    lanternPivot.rotation.x = Math.sin(t * 0.83 + 0.6) * 0.025;
    lampGlassMat.emissiveIntensity = 0.85 + night * 2.5;
    lampCoreMat.opacity = 0.55 + night * 0.45;
    lampGlow.material.opacity = 0.22 + night * 0.62;
    lampLight.intensity = 0.3 + night * 3.0;
    // вывеска
    signG.rotation.z = Math.sin(t * 1.15 + 0.4) * 0.026 + Math.sin(t * 0.5) * 0.01;
    // парусина
    const fa = flapGeo.attributes.position.array;
    for (let i = 0; i < fa.length; i += 3) {
      const bx = flapBase[i], by = flapBase[i + 1];
      const d = clamp((flapH * 0.5 - by) / flapH, 0, 1);
      fa[i + 2] = flapBase[i + 2] + d * 0.05 * Math.sin(t * 1.5 + bx * 3.2 + 0.4) + d * d * 0.028 * Math.sin(t * 2.45 + bx * 6.0);
    }
    flapGeo.attributes.position.needsUpdate = true;
    flapGeo.computeVertexNormals();
    // топор и раскол
    if (chopT >= 0) {
      chopT += step;
      let th;
      if (chopT < 0.5) th = lerp(REST, RAISE, easeInOutCubic(chopT / 0.5));
      else if (chopT < 0.62) { const p = (chopT - 0.5) / 0.12; th = lerp(RAISE, REST + 0.055, p * p); }
      else if (chopT < 0.8) th = lerp(REST + 0.055, REST, easeOutCubic((chopT - 0.62) / 0.18));
      else th = REST;
      axe.rotation.z = th;
      if (!impactDone && chopT >= 0.62) {
        impactDone = true;
        doImpact();
      }
      if (impactDone) {
        const ht = chopT - 0.62;
        const p = clamp(ht / 0.62, 0, 1);
        const e = easeOutCubic(p);
        halfL.position.set(-0.085 * e, 0.07 * e, -0.02 * e);
        halfL.rotation.z = -1.02 * e;
        halfR.position.set(0.1 * e, 0.075 * e, 0.03 * e);
        halfR.rotation.z = 1.12 * e;
        const b = Math.max(0, 1 - ht / 0.24);
        blockG.position.y = -0.012 * Math.sin(ht * 42) * b;
        if (dustAge >= 0) {
          dustAge += step;
          const dp = dustAge / 0.62;
          if (dp >= 1) { dust.material.opacity = 0; }
          else {
            dust.material.opacity = (1 - dp) * 0.34 * Math.min(1, dp * 8);
            dust.scale.setScalar(0.5 + dp * 0.95);
            dust.position.y = 0.72 + dp * 0.32;
          }
        }
      }
      if (chopT >= 1.5) {
        chopT = -1;
        blockG.position.y = 0;
      }
    }
    // щепки
    if (chipT >= 0) {
      chipT += step;
      for (let i = 0; i < CHIPS; i++) {
        const c = chips[i];
        c.vy -= 9.2 * step;
        c.x += c.vx * step;
        c.y += c.vy * step;
        c.z += c.vz * step;
        if (c.y < 0.012) {
          c.y = 0.012;
          c.vy = -c.vy * 0.32;
          c.vx *= 0.55; c.vz *= 0.55;
          c.wx *= 0.4; c.wy *= 0.4; c.wz *= 0.4;
          if (Math.abs(c.vy) < 0.35) c.vy = 0;
        }
        c.rx += c.wx * step;
        c.ry += c.wy * step;
        c.rz += c.wz * step;
        chipDummy.position.set(c.x, c.y, c.z);
        chipDummy.rotation.set(c.rx, c.ry, c.rz);
        chipDummy.scale.set(c.w, c.h, c.d);
        chipDummy.updateMatrix();
        flyMesh.setMatrixAt(i, chipDummy.matrix);
      }
      flyMesh.instanceMatrix.needsUpdate = true;
      if (chipT > 3.0) chipT = -1;
    }
  }
  // начальная раскладка половинок (скрыты)
  resetHalves();
  return { group: root, update, api: { chop } };
}