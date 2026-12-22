// miniForestCamp · js/props/campfire.js — костровая зона «ЛЕСНОЙ КОРДОН»: очаг, пламя, тренога с ухой,
// чайник, решётка, посуда и снедь, брёвна-сиденья с пледом, пень-столик. Кадровая анимация — только в update().
import * as THREE from 'three';
import { group, mesh, beam, merge, transformed, canvasTexture, makeRng, clamp, lerp, damp, glowSprite, instanced, std, TAU } from '../core/kit.js';
import { FIRE, groundHeight } from '../core/layout.js';
const UP = new THREE.Vector3(0, 1, 0);
const DEG = Math.PI / 180;

// ---- геометрические помощники (только этап сборки) ---------------------------
function scaleUV(g, su, sv) {
  const uv = g.attributes.uv;
  if (!uv) return g;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return g;
}
function beamGeo(a, b, r1, r2 = r1, seg = 8) {
  const va = new THREE.Vector3(a[0], a[1], a[2]);
  const vb = new THREE.Vector3(b[0], b[1], b[2]);
  const d = vb.clone().sub(va);
  const g = new THREE.CylinderGeometry(r2, r1, d.length(), seg, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
  g.translate((va.x + vb.x) / 2, (va.y + vb.y) / 2, (va.z + vb.z) / 2);
  return g;
}
function lathe(profile, seg = 18) {
  return new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(p[0], p[1])), seg);
}
// Свисающая с бревна ткань: дуга вокруг оси бревна + складки. Локальная ось — Z.
function drapeGeo(R, halfLen, a0, a1, su = 10, sv = 10) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= sv; j++) {
    const v = j / sv, z = lerp(-halfLen, halfLen, v);
    for (let i = 0; i <= su; i++) {
      const u = i / su, a = lerp(a0, a1, u);
      const rad = R + 0.014 + 0.012 * Math.sin(v * 17 + a * 3.2) + 0.007 * Math.sin(v * 33 + 1.7);
      pos.push(Math.sin(a) * rad, Math.cos(a) * rad, z);
      uv.push(u * 2.4, v * 1.7);
    }
  }
  for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) {
    const a = j * (su + 1) + i, b = a + 1, c = a + su + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---- локальные canvas-текстуры -------------------------------------------------
function paintCut(g, w, h) {
  const c = w / 2, rng = makeRng(17);
  g.fillStyle = '#6d4c2f'; g.fillRect(0, 0, w, h);
  const rad = g.createRadialGradient(c * 0.9, c * 0.85, 4, c, c, c);
  rad.addColorStop(0, '#f2d9aa'); rad.addColorStop(0.45, '#dcb982'); rad.addColorStop(0.82, '#b98d58'); rad.addColorStop(1, '#6c4b2f');
  g.fillStyle = rad; g.beginPath(); g.arc(c, c, c - 2, 0, TAU); g.fill();
  for (let r = 7; r < c - 8; r += rng.range(5, 10)) {
    g.strokeStyle = 'rgba(96,62,31,' + rng.range(0.16, 0.42).toFixed(2) + ')'; g.lineWidth = rng.range(0.8, 2.2);
    g.beginPath();
    for (let a = 0; a <= 48; a++) {
      const ang = (a / 48) * TAU, rr = r + Math.sin(ang * 3 + r) * 2.2 + rng.jitter(0.8);
      const px = c + Math.cos(ang) * rr, py = c + Math.sin(ang) * rr * 0.94;
      if (a === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.stroke();
  }
  for (let i = 0; i < 7; i++) {
    let a = rng.range(0, TAU), r = rng.range(6, 24);
    g.strokeStyle = 'rgba(58,34,17,.68)'; g.lineWidth = rng.range(1, 2.4); g.beginPath(); g.moveTo(c, c);
    for (let k = 0; k < 5; k++) { r += rng.range(9, 20); a += rng.jitter(0.1); g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); }
    g.stroke();
  }
  g.fillStyle = 'rgba(235,198,140,.2)'; g.beginPath(); g.arc(c * 0.83, c * 0.79, c * 0.5, 0, TAU); g.fill();
  g.strokeStyle = '#58412a'; g.lineWidth = 14; g.beginPath(); g.arc(c, c, c - 6, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(225,188,130,.35)'; g.lineWidth = 2; g.beginPath(); g.arc(c, c, c - 16, 3.4, 5.4); g.stroke();
}
function paintAsh(g, w, h) {
  const c = w / 2, rng = makeRng(23);
  const bg = g.createRadialGradient(c, c, 10, c, c, c);
  bg.addColorStop(0, '#1d1714'); bg.addColorStop(0.55, '#392c22'); bg.addColorStop(0.88, '#57442f'); bg.addColorStop(1, '#6b513a');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 210; i++) {
    const a = rng.range(0, TAU), r = Math.sqrt(rng.next()) * c * 0.95;
    const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r, rr = rng.range(5, 40);
    const gr = g.createRadialGradient(x, y, 0, x, y, rr);
    const tone = rng.pick(['#8b8174', '#6e655b', '#a09585', '#4a4037', '#2a221c', '#c0b3a0']);
    gr.addColorStop(0, tone); gr.addColorStop(1, tone + '00');
    g.globalAlpha = rng.range(0.14, 0.5); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 260; i++) {
    const a = rng.range(0, TAU), r = Math.sqrt(rng.next()) * c * 0.75;
    const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r;
    g.fillStyle = rng.chance(0.82) ? 'rgba(26,21,17,.8)' : 'rgba(214,202,182,.55)';
    g.beginPath(); g.ellipse(x, y, rng.range(1, 5), rng.range(0.7, 2.4), rng.range(0, 3), 0, TAU); g.fill();
  }
  for (let i = 0; i < 54; i++) {
    const a = rng.range(0, TAU), r = Math.pow(rng.next(), 1.6) * c * 0.68;
    const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r, rr = rng.range(1.4, 4.4);
    const gr = g.createRadialGradient(x, y, 0, x, y, rr * 2.6);
    gr.addColorStop(0, 'rgba(255,190,90,.95)'); gr.addColorStop(0.4, 'rgba(255,120,40,.5)'); gr.addColorStop(1, 'rgba(255,80,20,0)');
    g.fillStyle = gr; g.fillRect(x - rr * 3, y - rr * 3, rr * 6, rr * 6);
  }
}
function paintScorch(g, w, h) {
  const c = w / 2;
  const gr = g.createRadialGradient(c, c, w * 0.27, c, c, c);
  gr.addColorStop(0, 'rgba(20,14,9,.62)'); gr.addColorStop(0.45, 'rgba(34,24,16,.42)');
  gr.addColorStop(0.8, 'rgba(46,34,22,.15)'); gr.addColorStop(1, 'rgba(46,34,22,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}
function paintBroth(g, w, h) {
  const rng = makeRng(37);
  g.fillStyle = '#a86a2b'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) {
    const x = rng.range(0, w), y = rng.range(0, h), r = rng.range(10, 52);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const tone = rng.pick(['#d08a3a', '#8e5520', '#e0a552', '#b06c2a', '#c47a30', '#7a4a1c']);
    gr.addColorStop(0, tone); gr.addColorStop(1, tone + '00');
    g.globalAlpha = rng.range(0.25, 0.6); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 18; i++) {
    g.save(); g.translate(rng.range(0, w), rng.range(0, h)); g.rotate(rng.range(0, TAU));
    g.fillStyle = rng.pick(['#e8d3a8', '#d9bd8a', '#f1e1bd']);
    g.beginPath(); g.ellipse(0, 0, rng.range(6, 15), rng.range(4, 9), 0, 0, TAU); g.fill(); g.restore();
  }
  for (let i = 0; i < 14; i++) {
    g.save(); g.translate(rng.range(0, w), rng.range(0, h)); g.rotate(rng.range(0, TAU));
    g.fillStyle = rng.pick(['#d98b35', '#c97a28', '#e09a42']); g.fillRect(-5, -5, 10, 10); g.restore();
  }
  for (let i = 0; i < 70; i++) {
    g.fillStyle = rng.chance(0.45) ? 'rgba(92,122,54,.85)' : 'rgba(250,238,200,.5)';
    g.beginPath(); g.ellipse(rng.range(0, w), rng.range(0, h), rng.range(0.8, 3.4), rng.range(0.5, 1.6), rng.range(0, 3), 0, TAU); g.fill();
  }
  for (let i = 0; i < 9; i++) {
    g.strokeStyle = 'rgba(255,224,150,.28)'; g.lineWidth = rng.range(1, 2.4);
    g.beginPath(); g.ellipse(rng.range(0, w), rng.range(0, h), rng.range(10, 30), rng.range(6, 16), 0, 0, TAU); g.stroke();
  }
}
function paintWicker(g, w, h) {
  g.fillStyle = '#3d2c17'; g.fillRect(0, 0, w, h);
  const rng = makeRng(43), rows = 8, rh = h / rows, cols = 8, cw = w / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw / 2);
    for (let c = -1; c < cols + 1; c++) {
      const x = c * cw + off, y = r * rh;
      const gr = g.createLinearGradient(0, y, 0, y + rh);
      gr.addColorStop(0, '#4b361c'); gr.addColorStop(0.3, rng.chance(0.5) ? '#b18d53' : '#9b7843');
      gr.addColorStop(0.72, '#876638'); gr.addColorStop(1, '#3c2a16');
      g.fillStyle = gr;
      g.beginPath(); g.ellipse(x + cw / 2, y + rh / 2, cw * 0.48, rh * 0.42, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(45,30,13,.5)'; g.lineWidth = 1.4; g.stroke();
    }
  }
  for (let i = 0; i < 20; i++) {
    g.strokeStyle = 'rgba(226,200,150,.16)'; g.lineWidth = rng.range(0.6, 1.6);
    const x = rng.range(0, w), y = rng.range(0, h);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + rng.range(10, 40), y + rng.jitter(3)); g.stroke();
  }
}

// ---- шейдеры пламени и частиц --------------------------------------------------
// Пламя — аддитивные плоскости с процедурным шумом: язык, ядро, отдельные прорехи.
function makeFlameMaterial(seed, hot) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uSeed: { value: seed }, uPower: { value: 1 },
      uSurge: { value: 0 }, uHot: { value: hot },
    },
    transparent: true, depthWrite: false, depthTest: true,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: [
      'uniform float uTime; uniform float uSeed; uniform float uSurge;',
      'varying vec2 vUv;',
      'void main() {',
      '  vUv = uv; vec3 p = position; float h = uv.y;',
      '  float sway = sin(uTime * (1.25 + uSeed * 0.6) + uSeed * 6.283 + h * 3.1) * 0.16 * h * h',
      '             + sin(uTime * 2.7 + uSeed * 11.0 + h * 5.3) * 0.05 * h * h;',
      '  p.x += sway * (1.0 + uSurge * 0.9);',
      '  p.z += sin(uTime * 1.9 + uSeed * 17.0 + h * 4.2) * 0.05 * h;',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
      '}',
    ].join('\n'),
    fragmentShader: [
      'uniform float uTime; uniform float uSeed; uniform float uPower; uniform float uSurge; uniform float uHot;',
      'varying vec2 vUv;',
      'float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
      'float vnoise(vec2 p) {',
      '  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);',
      '  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),',
      '             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);',
      '}',
      'float fbm(vec2 p) { float a = 0.5; float s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s; }',
      'void main() {',
      '  float t = uTime;',
      '  vec2 q = vec2((vUv.x - 0.5) * 2.0, vUv.y);',
      '  float rise = t * (1.15 + uSeed * 0.35);',
      '  float n1 = fbm(vec2(q.x * 1.9 + uSeed * 7.0, q.y * 2.3 - rise));',
      '  float n2 = fbm(vec2(q.x * 4.3 - uSeed * 3.0 + n1 * 0.9, q.y * 4.8 - rise * 2.3));',
      '  float sway = (n1 - 0.5) * 1.05 * (0.2 + q.y);',
      '  float width = mix(0.88, 0.06, pow(clamp(q.y, 0.0, 1.0), 0.8));',
      '  float d = abs(q.x + sway * 0.6) / max(width, 0.02);',
      '  float body = 1.0 - smoothstep(0.2, 1.0, d);',
      '  float holes = smoothstep(0.24, 0.55, n2 + 0.13);',
      '  float vert = smoothstep(0.0, 0.07, q.y) * (1.0 - smoothstep(0.55, 1.0, q.y + (n2 - 0.5) * 0.32));',
      '  float a = body * holes * vert;',
      '  float core = (1.0 - smoothstep(0.15, 0.8, d)) * (1.0 - smoothstep(0.04, 0.6, q.y)) * holes;',
      '  vec3 cOuter = vec3(1.0, 0.12, 0.012);',
      '  vec3 cMid = vec3(1.0, 0.42, 0.05);',
      '  vec3 cHot = vec3(1.0, 0.86, 0.5);',
      '  vec3 col = mix(cOuter, cMid, smoothstep(0.12, 0.55, a + core * 0.3));',
      '  col = mix(col, cHot, smoothstep(0.5, 0.95, core + uHot * 0.35));',
      '  float power = uPower * (0.85 + 0.4 * uSurge);',
      '  float alpha = clamp(a * power, 0.0, 1.0);',
      '  if (alpha < 0.004) discard;',
      '  gl_FragColor = vec4(col * (1.1 + 1.1 * core + 0.45 * uHot), alpha);',
      '}',
    ].join('\n'),
  });
}
// Частицы (искры, дым, пар) — Points с мировым размером и альфой на частицу.
function makeParticleMaterial(map, additive, uScale) {
  return new THREE.ShaderMaterial({
    uniforms: { uMap: { value: map }, uScale },
    transparent: true, depthWrite: false, depthTest: true,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: [
      'uniform float uScale;',
      'attribute float aSize; attribute float aAlpha; attribute vec3 aColor;',
      'varying float vAlpha; varying vec3 vColor;',
      'void main() {',
      '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
      '  gl_Position = projectionMatrix * mv;',
      '  gl_PointSize = clamp(aSize * uScale / max(0.45, -mv.z), 0.0, 120.0);',
      '  vAlpha = aAlpha; vColor = aColor;',
      '}',
    ].join('\n'),
    fragmentShader: additive ? [
      'uniform sampler2D uMap; varying float vAlpha; varying vec3 vColor;',
      'void main() {',
      '  vec4 t = texture2D(uMap, gl_PointCoord);',
      '  float a = t.a * vAlpha;',
      '  if (a < 0.008) discard;',
      '  gl_FragColor = vec4(vColor * (0.55 + t.rgb) * 1.55, a);',
      '}',
    ].join('\n') : [
      'uniform sampler2D uMap; varying float vAlpha; varying vec3 vColor;',
      'void main() {',
      '  vec4 t = texture2D(uMap, gl_PointCoord);',
      '  float a = t.a * vAlpha;',
      '  if (a < 0.004) discard;',
      '  gl_FragColor = vec4(vColor, a);',
      '}',
    ].join('\n'),
  });
}
export function buildCampfire(ctx) {
  const M = ctx.materials, tex = ctx.tex;
  const isMobile = !!(ctx.quality && (ctx.quality.isMobile || ctx.quality.level === 'low'));
  const rng = makeRng(20260622);
  const root = group('campfire');
  const BX = FIRE.x, BZ = FIRE.z, BY = groundHeight(BX, BZ);
  const SEATS = FIRE.seats;
  // Ключевые точки зоны (смещения от очага).
  // пень-столик · камень с доской · чайник на камне · корзина с грибами · ведро с золой
  const ST = { x: BX - 1.10, z: BZ + 1.11 }, SL = { x: BX + 1.00, z: BZ + 0.84 }, KX = BX + 0.58, KZ = BZ - 1.42;
  const BS = { x: BX - 1.51, z: BZ + 1.48 }, AB = { x: BX + 0.13, z: BZ - 1.71 };

  // ---- локальные текстуры и материалы -----------------------------------------
  const cutTex = canvasTexture(256, 256, paintCut, { clamp: true, anisotropy: 4 });
  const ashTex = canvasTexture(512, 512, paintAsh, { clamp: true, anisotropy: 4 });
  const scorchTex = canvasTexture(256, 256, paintScorch, { clamp: true, anisotropy: 2 });
  const brothTex = canvasTexture(256, 256, paintBroth, { anisotropy: 4 });
  const wickerTex = canvasTexture(256, 256, paintWicker, { anisotropy: 4 });
  wickerTex.repeat.set(2, 1);
  const cutMat = std({ map: cutTex, roughness: 0.86, color: 0xfff2dd }), stoneMat = std({ map: tex.stone, roughness: 1, flatShading: true });
  const barkMat = std({ map: tex.barkPine, color: 0xead6bd, roughness: 0.98 }), charMat = std({ map: tex.barkPine, color: 0x4a3a32, roughness: 1 });
  const stoneFlatMat = std({ map: tex.stone, color: 0xb6a58b, roughness: 1, flatShading: true });
  const coalMat = std({ color: 0x20140d, emissive: 0xff5a1c, emissiveIntensity: 2.2, roughness: 0.92 }), ashMat = std({ map: ashTex, roughness: 1 });
  const scorchMat = std({ map: scorchTex, transparent: true, depthWrite: false, roughness: 1 }), emberMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const sootMat = std({ color: 0x1d1b19, metalness: 0.5, roughness: 0.7 }), ceramicMat = std({ color: 0xe9dfc6, roughness: 0.38, side: THREE.DoubleSide });
  const blueMat = std({ color: 0x34515f, roughness: 0.42, side: THREE.DoubleSide }), coffeeMat = std({ color: 0x24140b, roughness: 0.3 });
  const boardMat = std({ map: tex.woodFine, color: 0xf2d9af, roughness: 0.7 }), fishMat = std({ color: 0xa49a7c, roughness: 0.34, metalness: 0.22 });
  const bellyMat = std({ color: 0xe4d8b7, roughness: 0.42, metalness: 0.12 }), capMat = std({ color: 0x9a5e30, roughness: 0.82 });
  const stemMat = std({ color: 0xe5d2ae, roughness: 0.9 }), herbMat = std({ color: 0x5f7a3a, roughness: 0.9 });
  const sausageMat = std({ color: 0x9c4a2a, roughness: 0.55, emissive: 0x301208, emissiveIntensity: 0.35 }), breadMat = std({ color: 0xc28a45, roughness: 0.82 });
  const wickerMat = std({ map: wickerTex, roughness: 0.94, side: THREE.DoubleSide }), bucketMat = std({ map: tex.woodFine, color: 0xa89173, roughness: 0.85, side: THREE.DoubleSide });
  const ashFillMat = std({ color: 0x8b857a, roughness: 1 }), pillowMat = std({ map: tex.canvas, color: 0xd9a781, roughness: 0.97 });
  const plaidMat = M.plaid.clone(); plaidMat.side = THREE.DoubleSide; plaidMat.needsUpdate = true;
  const ironMat = M.iron, copperMat = M.copper;

  // ---- накопители для слияния статики (1 материал = 1 draw call) ---------------
  const L = { bark: [], cut: [], stoneFlat: [], iron: [], soot: [], ceramic: [], blue: [], coffee: [], board: [], fish: [], belly: [], cap: [], stem: [], herb: [], bread: [], rope: [], coal: [], ashFill: [], linen: [], woodFine: [], woodDark: [], steel: [], black: [], bucket: [], plaid: [] };
  const put = (key, g, t) => { L[key].push(t ? transformed(g, t) : g); };
  // Бревно вдоль локальной оси Z с плоскими торцами-спилами.
  function addLog(x, y, z, len, r, ry) {
    const body = new THREE.CylinderGeometry(r * 0.93, r, len, 11, 1, false);
    body.rotateX(Math.PI / 2);
    scaleUV(body, Math.max(1.4, (TAU * r) / 0.34), Math.max(1.1, len / 0.5));
    put('bark', body, { x, y, z, ry });
    const off = len / 2 - 0.004;
    for (const s of [1, -1]) put('cut', new THREE.CircleGeometry(r * 0.925, 16), { x: x + Math.sin(ry) * off * s, y, z: z + Math.cos(ry) * off * s, ry: s > 0 ? ry : ry + Math.PI });
  }
  // Эмалированная кружка (синяя кромка, кофе внутри) и миска — в локальных осях.
  const CUP = [[0, 0], [0.041, 0], [0.046, 0.004], [0.054, 0.03], [0.058, 0.085], [0.058, 0.092], [0.055, 0.094], [0.052, 0.087], [0.049, 0.035], [0.041, 0.012], [0, 0.012]];
  const BOWL = [[0, 0], [0.05, 0], [0.07, 0.012], [0.092, 0.045], [0.1, 0.062], [0.097, 0.066], [0.088, 0.05], [0.068, 0.022], [0.048, 0.008], [0, 0.01]];
  function addMug(wx, baseY, wz, ry = 0) {
    put('ceramic', lathe(CUP, 16), { x: wx, y: baseY, z: wz, ry });
    const h = new THREE.TorusGeometry(0.032, 0.008, 6, 14, Math.PI * 1.3); h.rotateZ(-Math.PI * 0.62); h.translate(0.068, 0.05, 0);
    put('ceramic', h, { x: wx, y: baseY, z: wz, ry });
    const rim = new THREE.TorusGeometry(0.056, 0.0042, 5, 16); rim.rotateX(Math.PI / 2); rim.translate(0, 0.093, 0);
    put('blue', rim, { x: wx, y: baseY, z: wz, ry });
    const cof = new THREE.CircleGeometry(0.05, 14); cof.rotateX(-Math.PI / 2); cof.translate(0, 0.085, 0);
    put('coffee', cof, { x: wx, y: baseY, z: wz, ry });
  }
  function addBowl(wx, baseY, wz, s = 1, ry = 0) {
    put('ceramic', lathe(BOWL, 16), { x: wx, y: baseY, z: wz, ry, sx: s, sy: s, sz: s });
  }

  // ---- 1. Земля: вытоптанное пятно, зола, тёплый отсвет -----------------------
  const scorchGeo = new THREE.RingGeometry(0.66, 1.18, 34); scorchGeo.rotateX(-Math.PI / 2);
  root.add(mesh(scorchGeo, scorchMat, { x: BX, y: BY + 0.014, z: BZ, cast: false, receive: true, renderOrder: 1, name: 'scorched-earth' }));
  const ashGeo = new THREE.CircleGeometry(0.73, 30); ashGeo.rotateX(-Math.PI / 2);
  root.add(mesh(ashGeo, ashMat, { x: BX, y: BY + 0.028, z: BZ, cast: false, receive: true, name: 'ash-bed' }));
  const groundGlowMat = new THREE.MeshBasicMaterial({ map: tex.glow, color: 0xff7a30, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const glowGeo = new THREE.CircleGeometry(1.72, 30); glowGeo.rotateX(-Math.PI / 2);
  const groundGlow = mesh(glowGeo, groundGlowMat, { x: BX, y: BY + 0.036, z: BZ, cast: false, receive: false, renderOrder: 2, name: 'ground-glow' });
  root.add(groundGlow);

  // ---- 2. Каменное кольцо очага -----------------------------------------------
  const ringStones = [];
  const tones = ['#b3a58d', '#a2957f', '#8d8374', '#bcae95', '#988c78', '#7f7769'];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + rng.jitter(0.08), r = 0.86 + rng.jitter(0.03), sy = rng.range(0.105, 0.17);
    ringStones.push({ x: BX + Math.cos(a) * r, y: BY + sy * 0.52, z: BZ + Math.sin(a) * r, rx: rng.jitter(0.16), ry: a + rng.jitter(0.8), rz: rng.jitter(0.16), sx: rng.range(0.155, 0.225), sy, sz: rng.range(0.135, 0.19), color: rng.pick(tones) });
  }
  for (const [ad, r] of [[14, 1.2], [72, 1.14], [118, 1.3], [152, 1.22], [172, 1.16]]) {
    const a = ad * DEG, sy = rng.range(0.045, 0.075);
    ringStones.push({ x: BX + Math.cos(a) * r, y: BY + sy * 0.5, z: BZ + Math.sin(a) * r, rx: rng.jitter(0.3), ry: rng.range(0, TAU), rz: rng.jitter(0.3), sx: rng.range(0.06, 0.1), sy, sz: rng.range(0.055, 0.09), color: rng.pick(tones) });
  }
  instanced(root, new THREE.IcosahedronGeometry(1, 1), stoneMat, ringStones, { name: 'fire-ring-stones', cast: true, receive: true });
  put('stoneFlat', new THREE.CylinderGeometry(0.26, 0.31, 0.09, 9), { x: KX, y: BY + 0.045, z: KZ, ry: 0.4 });
  put('stoneFlat', new THREE.CylinderGeometry(0.31, 0.35, 0.075, 10), { x: SL.x, y: BY + 0.038, z: SL.z, ry: 0.3 });

  // ---- 3. Сиденья-брёвна (по FIRE.seats) + запасные дрова ---------------------
  const seatR = [0.2, 0.2, 0.165];
  for (let i = 0; i < SEATS.length; i++) {
    const s = SEATS[i];
    addLog(s.x, BY + seatR[i], s.z, s.len, seatR[i], s.ry);
  }
  addLog(BX - 0.77, BY + 0.08, BZ - 1.42, 0.64, 0.08, 1.35);
  addLog(BX - 0.76, BY + 0.08, BZ - 1.29, 0.6, 0.074, 1.28);
  addLog(BX - 0.77, BY + 0.205, BZ - 1.36, 0.62, 0.072, 1.32);

  // ---- 4. Пень-столик с кружками и миской -------------------------------------
  const stBody = new THREE.CylinderGeometry(0.205, 0.245, 0.4, 14, 1, true);
  scaleUV(stBody, 2.4, 1.4);
  put('bark', stBody, { x: ST.x, y: BY + 0.2, z: ST.z, ry: 0.3 });
  put('cut', new THREE.CircleGeometry(0.205, 20), { x: ST.x, y: BY + 0.402, z: ST.z, ry: 0.3 });
  put('bark', new THREE.TorusGeometry(0.208, 0.018, 6, 20), { x: ST.x, y: BY + 0.398, z: ST.z, rx: Math.PI / 2 });
  for (const [a, rr] of [[2.2, 0.34], [3.5, 0.31], [4.6, 0.33], [5.5, 0.31]]) {
    put('bark', beamGeo([ST.x + Math.cos(a) * 0.17, BY + 0.09, ST.z + Math.sin(a) * 0.17],
      [ST.x + Math.cos(a) * rr, BY + 0.015, ST.z + Math.sin(a) * rr], 0.058, 0.026, 7));
  }
  addMug(ST.x + 0.11, BY + 0.402, ST.z - 0.03, 0.3);
  addMug(ST.x - 0.105, BY + 0.402, ST.z + 0.02, 2.7);
  addBowl(ST.x + 0.015, BY + 0.402, ST.z + 0.115, 0.84, 0.2);
  put('woodFine', beamGeo([ST.x + 0.04, BY + 0.46, ST.z + 0.13], [ST.x + 0.14, BY + 0.49, ST.z + 0.2], 0.007, 0.006, 6));

  // ---- 5. Плед на переднем бревне, сложенный плед и подушка ---------------------
  const s2 = SEATS[1];
  const drape = drapeGeo(0.2, 0.42, -2.28, 1.02, 10, 10);
  drape.rotateY(s2.ry);
  drape.translate(s2.x + Math.sin(s2.ry) * -0.22, BY + 0.2, s2.z + Math.cos(s2.ry) * -0.22);
  root.add(mesh(drape, plaidMat, { name: 'plaid-blanket', cast: true, receive: true }));
  for (let k = 0; k < 9; k++) {
    const zl = -0.56 + k * 0.085, xl = Math.sin(-2.28) * 0.214;
    const wx = s2.x + xl * Math.cos(s2.ry) + zl * Math.sin(s2.ry);
    const wz = s2.z - xl * Math.sin(s2.ry) + zl * Math.cos(s2.ry);
    put('linen', new THREE.BoxGeometry(0.016, 0.06, 0.016), { x: wx, y: BY + 0.042, z: wz, ry: s2.ry + k * 0.2, rz: (k % 2 ? 0.12 : -0.1) });
  }
  put('plaid', new THREE.BoxGeometry(0.33, 0.05, 0.44), { x: -8.97, y: BY + 0.43, z: 2.84, ry: 0.12 });
  put('plaid', new THREE.BoxGeometry(0.3, 0.045, 0.4), { x: -8.95, y: BY + 0.475, z: 2.86, ry: 0.2 });
  root.add(mesh(new THREE.SphereGeometry(1, 16, 10), pillowMat, { x: -8.97, y: BY + 0.475, z: 4.0, ry: 0.2, rx: 0.04, rz: 0.1, sx: 0.2, sy: 0.085, sz: 0.165, name: 'pillow' }));

  // ---- 6. Прогоревшие брёвна, угли и тлеющий жар -------------------------------
  const burnLogs = [
    [[-0.38, 0.145, -0.05], [0.34, 0.225, 0.12], 0.072, 0.05],
    [[-0.27, 0.25, 0.27], [0.31, 0.155, -0.17], 0.06, 0.048],
    [[-0.1, 0.3, -0.27], [0.17, 0.28, 0.26], 0.052, 0.046],
    [[-0.36, 0.22, 0.2], [-0.04, 0.17, -0.24], 0.05, 0.042],
    [[0.06, 0.115, 0.28], [0.42, 0.1, 0.32], 0.046, 0.036],
  ];
  for (const [a, b, r1, r2] of burnLogs) {
    beam(root, [BX + a[0], BY + a[1], BZ + a[2]], [BX + b[0], BY + b[1], BZ + b[2]], r1, charMat, { r2, seg: 8, name: 'burning-log' });
  }
  for (let i = 0; i < 21; i++) {
    const a = rng.range(0, TAU), r = Math.pow(rng.next(), 0.75) * 0.46, s = rng.range(0.022, 0.052);
    put('coal', new THREE.IcosahedronGeometry(1, 0), { x: BX + Math.cos(a) * r, y: BY + 0.085 + rng.range(0, 0.05), z: BZ + Math.sin(a) * r, rx: rng.range(0, 3), ry: rng.range(0, 3), rz: rng.range(0, 3), sx: s * rng.range(0.9, 1.5), sy: s * rng.range(0.5, 0.9), sz: s * rng.range(0.9, 1.4) });
  }
  const emberGeo = new THREE.IcosahedronGeometry(1, 0);
  const emberT = [];
  const emberCols = ['#ffd88a', '#ffb04a', '#ff8a2e', '#ff6a1c', '#e8551a', '#ffc46a'];
  for (let i = 0; i < 34; i++) {
    const a = rng.range(0, TAU), r = Math.pow(rng.next(), 0.7) * 0.52, s = rng.range(0.022, 0.062) * (r < 0.25 ? 1.15 : 0.85);
    emberT.push({ x: BX + Math.cos(a) * r, y: BY + 0.075 + rng.range(0, 0.05), z: BZ + Math.sin(a) * r, rx: rng.range(0, 3), ry: rng.range(0, 3), rz: rng.range(0, 3), sx: s * rng.range(0.8, 1.5), sy: s * rng.range(0.45, 0.85), sz: s * rng.range(0.8, 1.4), color: rng.pick(emberCols) });
  }
  const embers = instanced(root, emberGeo, emberMat, emberT, { name: 'embers', cast: false, receive: false });
  embers.frustumCulled = false;

  // ---- 7. Пламя: пять аддитивных плоскостей (три внешних + два горячих ядра) ---
  const flameGroup = group('campfire-flames');
  flameGroup.position.set(BX, BY + 0.12, BZ);
  root.add(flameGroup);
  const flameGeo = new THREE.PlaneGeometry(0.98, 1.12, 1, 6);
  flameGeo.translate(0, 0.56, 0);
  const flameMats = [];
  for (let i = 0; i < 3; i++) {
    const mat = makeFlameMaterial(0.21 + i * 0.37, 0); flameMats.push(mat);
    const m = new THREE.Mesh(flameGeo, mat); m.rotation.y = (i * Math.PI) / 3; m.renderOrder = 6; m.frustumCulled = false; flameGroup.add(m);
  }
  for (let i = 0; i < 2; i++) {
    const mat = makeFlameMaterial(0.67 + i * 0.53, 1); flameMats.push(mat);
    const m = new THREE.Mesh(flameGeo, mat); m.rotation.y = Math.PI / 6 + (i * Math.PI) / 2; m.scale.set(0.52, 0.66, 1);
    m.position.set(i ? 0.08 : -0.07, 0.01, i ? 0.05 : -0.04); m.renderOrder = 7; m.frustumCulled = false; flameGroup.add(m);
  }
  const halo = glowSprite(root, tex.glow, { x: BX, y: BY + 0.62, z: BZ, color: 0xff7a30, opacity: 0.2, scale: 3.0, renderOrder: 4, name: 'fire-halo' });
  const coreGlow = glowSprite(root, tex.glow, { x: BX, y: BY + 0.38, z: BZ, color: 0xffc070, opacity: 0.5, scale: 0.9, renderOrder: 8, name: 'fire-core-glow' });
  const fireLight = new THREE.PointLight(0xff8638, 18, 10, 2);
  fireLight.position.set(BX, BY + 0.75, BZ);
  fireLight.castShadow = false; fireLight.name = 'fire-light';
  root.add(fireLight);

  // ---- 8. Тренога, цепь, чугунный котелок с ухой ---------------------------------
  const TOP = FIRE.tripodTopY;
  for (const a of [130 * DEG, 245 * DEG, 10 * DEG]) {
    const fx = BX + Math.cos(a) * 1.04, fz = BZ + Math.sin(a) * 1.04;
    put('iron', beamGeo([fx, BY + 0.01, fz], [BX, BY + TOP, BZ], 0.024, 0.016, 8));
    put('iron', new THREE.SphereGeometry(0.034, 8, 6), { x: fx, y: BY + 0.02, z: fz, sy: 0.55 });
  }
  put('rope', new THREE.TorusGeometry(0.045, 0.012, 6, 12), { x: BX, y: BY + TOP - 0.10, z: BZ, rx: Math.PI / 2 });
  put('rope', new THREE.TorusGeometry(0.036, 0.011, 6, 12), { x: BX, y: BY + TOP - 0.055, z: BZ, rx: Math.PI / 2 });
  for (let i = 0; i < 18; i++) put('iron', new THREE.TorusGeometry(0.023, 0.0065, 5, 9), { x: BX, y: BY + TOP - 0.16 - i * 0.049, z: BZ, ry: i % 2 ? Math.PI / 2 : 0 });
  put('iron', new THREE.TorusGeometry(0.03, 0.007, 5, 10), { x: BX, y: BY + 1.262, z: BZ, rx: Math.PI / 2 });
  const potProfile = [[0, 0], [0.165, 0], [0.215, 0.02], [0.262, 0.07], [0.288, 0.15], [0.296, 0.24], [0.285, 0.30], [0.30, 0.325], [0.318, 0.34], [0.305, 0.352], [0.285, 0.335], [0.27, 0.305], [0.268, 0.24], [0.258, 0.16], [0.23, 0.085], [0.16, 0.03], [0, 0.03]];
  put('soot', lathe(potProfile, 20), { x: BX, y: BY + 0.60, z: BZ });
  put('soot', new THREE.TorusGeometry(0.33, 0.012, 6, 26, Math.PI), { x: BX, y: BY + 0.945, z: BZ });
  for (const s of [1, -1]) put('soot', new THREE.SphereGeometry(0.024, 8, 6), { x: BX + s * 0.324, y: BY + 0.947, z: BZ });
  const soupMat = std({ map: brothTex, roughness: 0.3, emissive: 0x4a2208, emissiveIntensity: 0.25 });
  const soupGeo = new THREE.CircleGeometry(0.263, 24); soupGeo.rotateX(-Math.PI / 2);
  root.add(mesh(soupGeo, soupMat, { x: BX, y: BY + 0.848, z: BZ, cast: false, receive: true, name: 'fish-soup' }));
  const bubbleGeo = new THREE.SphereGeometry(1, 8, 6);
  const bubbleMat = std({ color: 0xffe1a8, roughness: 0.18, emissive: 0x7a4312, emissiveIntensity: 0.6, transparent: true, opacity: 0.82 });
  const bubbles = new THREE.InstancedMesh(bubbleGeo, bubbleMat, 8);
  bubbles.name = 'soup-bubbles'; bubbles.castShadow = false; bubbles.receiveShadow = false; bubbles.frustumCulled = false;
  bubbles.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(bubbles);
  const bubbleData = [];
  for (let i = 0; i < 8; i++) bubbleData.push({ r: 0.03 + rng.range(0, 0.19), a: rng.range(0, TAU), sp: rng.range(1.1, 2.2), ph: rng.range(0, TAU), s: rng.range(0.022, 0.042) });
  put('woodFine', new THREE.SphereGeometry(0.055, 10, 6, 0, TAU, Math.PI / 2, Math.PI / 2), { x: BX - 0.05, y: BY + 0.89, z: BZ + 0.09 });
  put('woodFine', beamGeo([BX - 0.05, BY + 0.89, BZ + 0.09], [BX + 0.36, BY + 1.17, BZ + 0.29], 0.014, 0.011, 7));

  // ---- 9. Медный чайник на плоском камне ----------------------------------------
  const kettleG = group('kettle');
  kettleG.position.set(KX, BY + 0.09, KZ); kettleG.rotation.y = -0.55; root.add(kettleG);
  const kProf = [[0, 0], [0.13, 0], [0.19, 0.02], [0.215, 0.08], [0.205, 0.15], [0.16, 0.21], [0.1, 0.25], [0.078, 0.262], [0.06, 0.265]];
  const kLid = new THREE.SphereGeometry(1, 14, 8); kLid.scale(0.1, 0.03, 0.1); kLid.translate(0, 0.268, 0);
  kettleG.add(mesh(merge([lathe(kProf, 18), beamGeo([0.16, 0.125, 0], [0.34, 0.255, 0], 0.032, 0.017, 8), beamGeo([0.3, 0.262, 0], [0.356, 0.29, 0], 0.02, 0.014, 8), kLid]), copperMat, { name: 'kettle-copper' }));
  const kHandle = new THREE.TorusGeometry(0.135, 0.011, 6, 20, Math.PI); kHandle.translate(0, 0.24, 0);
  const kKnob = new THREE.SphereGeometry(0.021, 8, 6); kKnob.translate(0, 0.302, 0);
  kettleG.add(mesh(merge([kHandle, kKnob]), ironMat, { name: 'kettle-iron' }));
  const KSPX = KX + 0.34 * Math.cos(-0.55) + 0.02, KSPZ = KZ - 0.34 * Math.sin(-0.55), KSPY = BY + 0.09 + 0.29;

  // ---- 10. Решётка-гриль на двух камнях с грибами и колбасками --------------------
  const GR_A = 105 * DEG, GR_R = 0.9;
  const grillG = group('grill');
  grillG.position.set(BX + Math.cos(GR_A) * GR_R, BY, BZ + Math.sin(GR_A) * GR_R);
  grillG.rotation.y = Math.PI / 2 - GR_A; root.add(grillG);
  const gi = [];
  for (let z = -0.15; z <= 0.151; z += 0.05) gi.push(transformed(new THREE.BoxGeometry(0.62, 0.012, 0.014), { y: 0.43, z }));
  for (const z of [-0.172, 0.172]) gi.push(transformed(new THREE.BoxGeometry(0.66, 0.022, 0.024), { y: 0.432, z }));
  for (const x of [-0.31, 0.31]) gi.push(transformed(new THREE.BoxGeometry(0.024, 0.022, 0.36), { y: 0.432, x }));
  for (const sx of [-1, 1]) {
    gi.push(beamGeo([sx * 0.275, 0, 0.172], [sx * 0.275, 0.43, 0.172], 0.014, 0.012, 7));
    gi.push(beamGeo([sx * 0.275, 0.13, -0.172], [sx * 0.275, 0.43, -0.172], 0.014, 0.012, 7));
  }
  grillG.add(mesh(merge(gi), ironMat, { name: 'grill-grate' }));
  const fsaus = [], fcaps = [], fstems = [];
  for (const [x, z, ry] of [[-0.11, 0.03, 0.12], [0.03, -0.02, -0.08]]) {
    const g = new THREE.CapsuleGeometry(0.021, 0.085, 4, 8); g.rotateZ(Math.PI / 2); g.rotateY(ry); g.translate(x, 0.462, z); fsaus.push(g);
  }
  for (const [x, z, r] of [[-0.23, -0.01, 0.043], [0.23, 0.04, 0.04]]) {
    const stem = new THREE.CylinderGeometry(r * 0.3, r * 0.38, 0.048, 8); stem.translate(x, 0.45, z); fstems.push(stem);
    const cap = new THREE.SphereGeometry(r, 10, 6, 0, TAU, 0, Math.PI / 2); cap.scale(1, 0.62, 1); cap.translate(x, 0.47, z); fcaps.push(cap);
  }
  grillG.add(mesh(merge(fsaus), sausageMat, { name: 'grill-sausages' }));
  grillG.add(mesh(merge(fcaps), capMat, { name: 'grill-mushroom-caps' }));
  grillG.add(mesh(merge(fstems), stemMat, { name: 'grill-mushroom-stems' }));

  // ---- 11. Камень-поднос: доска, форель, нож, соль/перец, хлеб, укроп --------------
  const BXb = SL.x - 0.02, BZb = SL.z - 0.03;
  put('board', new THREE.BoxGeometry(0.37, 0.026, 0.225), { x: BXb, y: BY + 0.092, z: BZb, ry: -0.18 });
  put('steel', new THREE.BoxGeometry(0.012, 0.003, 0.125), { x: BXb + 0.12, y: BY + 0.116, z: BZb + 0.075, ry: -0.75 });
  put('woodDark', new THREE.BoxGeometry(0.02, 0.02, 0.075), { x: BXb + 0.17, y: BY + 0.117, z: BZb + 0.12, ry: -0.75 });
  const fishYaw = 1.33, fishX = BXb - 0.035, fishZ = BZb - 0.01, fishY = BY + 0.134;
  {
    const half = 0.125, F = { x: fishX, y: fishY, z: fishZ, ry: fishYaw };
    const body = new THREE.SphereGeometry(1, 12, 8); body.scale(0.044, 0.03, half * 0.82); put('fish', body, F);
    const tail = new THREE.ConeGeometry(0.038, 0.07, 4, 1); tail.rotateX(Math.PI / 2); tail.scale(1, 0.36, 1); tail.translate(0, 0, -(half * 0.82 + 0.028)); put('fish', tail, F);
    const fin = new THREE.ConeGeometry(0.03, 0.055, 3, 1); fin.scale(0.28, 1, 1); fin.translate(0, 0.042, -half * 0.1); put('fish', fin, F);
    const belly = new THREE.SphereGeometry(1, 10, 6); belly.scale(0.035, 0.02, half * 0.7); belly.translate(0, -0.012, 0.01); put('belly', belly, F);
    for (const s of [1, -1]) { const eye = new THREE.SphereGeometry(0.008, 6, 5); eye.translate(s * 0.035, 0.012, half * 0.62); put('black', eye, F); }
  }
  for (let i = 0; i < 8; i++) {
    const leaf = new THREE.SphereGeometry(1, 6, 4); leaf.scale(0.022, 0.005, 0.011); leaf.rotateZ(rng.range(-0.4, 0.4));
    put('herb', leaf, { x: BXb - 0.15 + (i % 3) * 0.03 + rng.jitter(0.02), y: BY + 0.114 + (i % 2) * 0.006, z: BZb + 0.075 + rng.jitter(0.02), ry: rng.range(0, 3) });
  }
  put('ceramic', new THREE.CylinderGeometry(0.027, 0.03, 0.07, 10), { x: SL.x - 0.24, y: BY + 0.11, z: SL.z - 0.05 });
  put('board', new THREE.SphereGeometry(0.016, 8, 6), { x: SL.x - 0.24, y: BY + 0.157, z: SL.z - 0.05 });
  put('woodDark', new THREE.CylinderGeometry(0.028, 0.034, 0.095, 10), { x: SL.x - 0.2, y: BY + 0.123, z: SL.z + 0.1 });
  put('woodDark', new THREE.SphereGeometry(0.018, 8, 6), { x: SL.x - 0.2, y: BY + 0.183, z: SL.z + 0.1 });
  put('ceramic', new THREE.CylinderGeometry(0.085, 0.07, 0.014, 16), { x: SL.x + 0.19, y: BY + 0.082, z: SL.z + 0.14 });
  { const bread = new THREE.SphereGeometry(1, 12, 8); bread.scale(0.062, 0.036, 0.048); put('bread', bread, { x: SL.x + 0.19, y: BY + 0.128, z: SL.z + 0.14, ry: 0.5 }); }

  // ---- 12. Плетёная корзина с лесными грибами ------------------------------------
  const basket = group('mushroom-basket');
  basket.position.set(BS.x, BY, BS.z); root.add(basket);
  const wGeos = [lathe([[0, 0], [0.125, 0], [0.17, 0.02], [0.195, 0.09], [0.205, 0.17], [0.2, 0.2]], 16)];
  {
    const rim = new THREE.TorusGeometry(0.2, 0.014, 6, 20); rim.rotateX(Math.PI / 2); rim.translate(0, 0.2, 0); wGeos.push(rim);
    const handle = new THREE.TorusGeometry(0.175, 0.012, 6, 20, Math.PI); handle.rotateY(0.7); handle.translate(0, 0.2, 0); wGeos.push(handle);
  }
  basket.add(mesh(merge(wGeos), wickerMat, { name: 'basket-wicker' }));
  const bcaps = [], bstems = [];
  for (const [x, y, z, r] of [[-0.07, 0.16, 0.04, 0.06], [0.07, 0.17, -0.03, 0.07], [0.0, 0.23, 0.06, 0.062], [-0.09, 0.21, -0.07, 0.052], [0.06, 0.25, -0.07, 0.05]]) {
    const stem = new THREE.CylinderGeometry(r * 0.3, r * 0.4, 0.075, 8); stem.translate(x, y - 0.025, z); bstems.push(stem);
    const cap = new THREE.SphereGeometry(r, 10, 6, 0, TAU, 0, Math.PI / 2); cap.scale(1, 0.62, 1); cap.translate(x, y, z); bcaps.push(cap);
  }
  basket.add(mesh(merge(bcaps), capMat, { name: 'basket-mushroom-caps' }));
  basket.add(mesh(merge(bstems), stemMat, { name: 'basket-mushroom-stems' }));

  // ---- 13. Ведро с золой и совок ---------------------------------------------------
  put('bucket', lathe([[0, 0], [0.115, 0], [0.13, 0.04], [0.15, 0.14], [0.16, 0.25], [0.164, 0.262], [0.155, 0.264], [0.15, 0.25], [0.14, 0.14], [0.12, 0.045], [0.11, 0.02], [0, 0.02]], 16), { x: AB.x, y: BY + 0.005, z: AB.z });
  for (const [yy, rr] of [[0.07, 0.145], [0.2, 0.16]]) put('iron', new THREE.TorusGeometry(rr, 0.0075, 5, 18), { x: AB.x, y: BY + yy, z: AB.z, rx: Math.PI / 2 });
  put('iron', new THREE.TorusGeometry(0.162, 0.009, 6, 18, Math.PI), { x: AB.x, y: BY + 0.268, z: AB.z, ry: 0.5 });
  put('ashFill', new THREE.CircleGeometry(0.148, 16), { x: AB.x, y: BY + 0.222, z: AB.z, rx: -Math.PI / 2 });
  put('ashFill', new THREE.SphereGeometry(1, 10, 6), { x: AB.x, y: BY + 0.225, z: AB.z, sx: 0.105, sy: 0.04, sz: 0.105 });
  put('woodFine', beamGeo([AB.x + 0.04, BY + 0.225, AB.z + 0.01], [AB.x + 0.17, BY + 0.44, AB.z + 0.04], 0.012, 0.01, 7));
  put('steel', new THREE.BoxGeometry(0.06, 0.008, 0.05), { x: AB.x + 0.045, y: BY + 0.24, z: AB.z + 0.02, ry: 0.4, rx: -0.5 });

  // ---- 14. Кочерга у кольца (лежит на камне, ручка на земле) ---------------------
  put('iron', beamGeo([BX - 1.1, BY + 0.055, BZ - 0.62], [BX - 0.39, BY + 0.26, BZ - 0.71], 0.014, 0.011, 7));
  put('iron', new THREE.TorusGeometry(0.04, 0.011, 6, 12, Math.PI * 1.4), { x: BX - 1.12, y: BY + 0.075, z: BZ - 0.6 });
  put('iron', beamGeo([BX - 0.39, BY + 0.26, BZ - 0.71], [BX - 0.36, BY + 0.205, BZ - 0.74], 0.011, 0.01, 6));
  put('iron', beamGeo([BX - 0.36, BY + 0.205, BZ - 0.74], [BX - 0.41, BY + 0.2, BZ - 0.77], 0.01, 0.008, 6));

  // ---- 15. Слияние статики: 1 материал = 1 draw call ---------------------------
  const MATS = {
    bark: barkMat, cut: cutMat, stoneFlat: stoneFlatMat, iron: ironMat, soot: sootMat,
    ceramic: ceramicMat, blue: blueMat, coffee: coffeeMat, board: boardMat, fish: fishMat,
    belly: bellyMat, cap: capMat, stem: stemMat, herb: herbMat, bread: breadMat,
    rope: M.rope, coal: coalMat, ashFill: ashFillMat, linen: M.linen, woodFine: M.woodFine,
    woodDark: M.woodDark, steel: M.steel, black: coffeeMat, bucket: bucketMat, plaid: plaidMat,
  };
  for (const k of Object.keys(MATS)) {
    if (!L[k] || !L[k].length) continue;
    root.add(mesh(merge(L[k]), MATS[k], { name: 'cf-' + k, cast: true, receive: true }));
  }

  // ---- 16. Частицы: искры, дым, пар — пулы на Points с мировым размером ----------
  const uScale = { value: 600 };
  if (ctx.renderer && ctx.renderer.getSize) {
    const sizeV = new THREE.Vector2();
    ctx.renderer.getSize(sizeV);
    const pr = ctx.renderer.getPixelRatio ? ctx.renderer.getPixelRatio() : 1;
    uScale.value = Math.max(200, sizeV.y * pr * 0.5);
  }
  const sparkMat = makeParticleMaterial(tex.spark, true, uScale);
  const smokeMat = makeParticleMaterial(tex.smoke, false, uScale);
  const steamMat = makeParticleMaterial(tex.smoke, false, uScale);
  function makePool(n, material, name) {
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), alpha = new Float32Array(n);
    for (let i = 0; i < n; i++) pos[i * 3 + 1] = -50;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const points = new THREE.Points(geo, material);
    points.name = name; points.frustumCulled = false; points.renderOrder = 9;
    root.add(points);
    return { n, pos, col, size, alpha, geo };
  }
  const SN = isMobile ? 30 : 46, SMN = isMobile ? 12 : 20, STN = isMobile ? 10 : 16;
  const spark = makePool(SN, sparkMat, 'sparks');
  spark.vel = new Float32Array(SN * 3); spark.life = new Float32Array(SN); spark.max = new Float32Array(SN);
  const smoke = makePool(SMN, smokeMat, 'campfire-smoke');
  smoke.vel = new Float32Array(SMN * 3); smoke.life = new Float32Array(SMN); smoke.max = new Float32Array(SMN); smoke.base = new Float32Array(SMN);
  const steam = makePool(STN, steamMat, 'pot-steam');
  steam.vel = new Float32Array(STN * 3); steam.life = new Float32Array(STN); steam.max = new Float32Array(STN); steam.base = new Float32Array(STN);
  let sparkCursor = 0, smokeCursor = 0, steamCursor = 0;
  let sparkAcc = 0, smokeAcc = 0, steamAcc = 0;
  function spawnSpark(i, boost) {
    const a = Math.random() * TAU, rr = Math.sqrt(Math.random()) * 0.25, i3 = i * 3;
    spark.pos[i3] = BX + Math.cos(a) * rr; spark.pos[i3 + 1] = BY + 0.28 + Math.random() * 0.36; spark.pos[i3 + 2] = BZ + Math.sin(a) * rr;
    const spd = boost ? 1.4 : 1;
    spark.vel[i3] = (Math.random() - 0.5) * 0.4 * spd; spark.vel[i3 + 1] = (0.42 + Math.random() * 0.62) * spd; spark.vel[i3 + 2] = (Math.random() - 0.5) * 0.4 * spd;
    spark.max[i] = spark.life[i] = 0.6 + Math.random() * 1.4;
    spark.size[i] = 0.05 + Math.random() * 0.06 + (boost ? 0.022 : 0);
    spark.col[i3] = 1; spark.col[i3 + 1] = 0.55 + Math.random() * 0.35; spark.col[i3 + 2] = 0.15 + Math.random() * 0.22;
    spark.alpha[i] = 0.9;
  }
  function spawnSmoke(i) {
    const i3 = i * 3;
    smoke.pos[i3] = BX + (Math.random() - 0.5) * 0.2; smoke.pos[i3 + 1] = BY + 1.02 + Math.random() * 0.22; smoke.pos[i3 + 2] = BZ + (Math.random() - 0.5) * 0.2;
    smoke.vel[i3] = (Math.random() - 0.5) * 0.1; smoke.vel[i3 + 1] = 0.3 + Math.random() * 0.24; smoke.vel[i3 + 2] = (Math.random() - 0.5) * 0.1;
    smoke.max[i] = smoke.life[i] = 3.2 + Math.random() * 2.3;
    smoke.base[i] = 0.32 + Math.random() * 0.3; smoke.size[i] = smoke.base[i];
    const c = 0.6 + Math.random() * 0.2;
    smoke.col[i3] = c * 1.1; smoke.col[i3 + 1] = c; smoke.col[i3 + 2] = c * 0.9;
    smoke.alpha[i] = 0;
  }
  function spawnSteam(i) {
    const i3 = i * 3;
    if (Math.random() < 0.28) {
      steam.pos[i3] = KSPX + (Math.random() - 0.5) * 0.05; steam.pos[i3 + 1] = KSPY; steam.pos[i3 + 2] = KSPZ + (Math.random() - 0.5) * 0.05;
      steam.vel[i3] = (Math.random() - 0.5) * 0.08; steam.vel[i3 + 1] = 0.2 + Math.random() * 0.16; steam.vel[i3 + 2] = (Math.random() - 0.5) * 0.08;
      steam.base[i] = 0.08 + Math.random() * 0.08;
    } else {
      const a = Math.random() * TAU, rr = Math.sqrt(Math.random()) * 0.19;
      steam.pos[i3] = BX + Math.cos(a) * rr; steam.pos[i3 + 1] = BY + 0.87 + Math.random() * 0.03; steam.pos[i3 + 2] = BZ + Math.sin(a) * rr;
      steam.vel[i3] = (Math.random() - 0.5) * 0.08; steam.vel[i3 + 1] = 0.24 + Math.random() * 0.2; steam.vel[i3 + 2] = (Math.random() - 0.5) * 0.08;
      steam.base[i] = 0.11 + Math.random() * 0.08;
    }
    steam.max[i] = steam.life[i] = 1.3 + Math.random() * 1.2; steam.size[i] = steam.base[i];
    steam.col[i3] = 0.95; steam.col[i3 + 1] = 0.93; steam.col[i3 + 2] = 0.88; steam.alpha[i] = 0;
  }

  // ---- 17. Состояние, update(t, dt, state) и API --------------------------------
  let lit = ctx.state ? ctx.state.fireLit !== false : true;
  let lastStateLit = ctx.state && typeof ctx.state.fireLit === 'boolean' ? ctx.state.fireLit : null;
  let litAmount = lit ? 1 : 0;
  let surge = 0;
  const modeOf = (tm) => (tm === 'night' ? 1 : tm === 'day' ? 0.42 : 0.72);
  let modeTarget = modeOf(ctx.state && ctx.state.timeMode), mode = modeTarget;
  const bubbleDummy = new THREE.Object3D();
  function setLitInternal(on) {
    on = !!on;
    if (on === lit) return;
    lit = on;
    if (on) surge = Math.max(surge, 0.55);
  }
  function update(t, dt, state) {
    dt = clamp(dt || 0.016, 0, 0.05);
    if (state) {
      if (typeof state.fireLit === 'boolean' && state.fireLit !== lastStateLit) {
        lastStateLit = state.fireLit;
        setLitInternal(state.fireLit);
      }
      modeTarget = modeOf(state.timeMode);
    }
    mode = damp(mode, modeTarget, 1.6, dt);
    litAmount = damp(litAmount, lit ? 1 : 0, lit ? 2.3 : 3.1, dt);
    surge = Math.max(0, surge - dt * 0.85);
    const fk = 0.86 + 0.085 * Math.sin(t * 8.3) + 0.06 * Math.sin(t * 14.7 + 1.7) + 0.04 * Math.sin(t * 23.9 + 0.6) + 0.03 * Math.sin(t * 37.1 + 2.2);
    const flick = clamp(fk, 0.55, 1.2);
    // Пламя: сила, покачивание, лёгкий разворот всей группы.
    const power = litAmount * (0.6 + 0.46 * mode) * (0.82 + 0.3 * (flick - 0.8)) * (1 + surge * 0.55);
    for (let i = 0; i < flameMats.length; i++) {
      const u = flameMats[i].uniforms;
      u.uTime.value = t; u.uPower.value = power; u.uSurge.value = surge;
    }
    const fsy = 0.78 + 0.24 * litAmount + 0.15 * surge, fsxz = 0.94 + 0.08 * surge;
    flameGroup.scale.set(fsxz, fsy, fsxz);
    flameGroup.rotation.y = Math.sin(t * 0.23) * 0.06;
    // Один тёплый PointLight без теней + мерцание.
    fireLight.intensity = (litAmount * (8 + 15 * mode) + 0.6) * flick * (1 + 0.8 * surge);
    fireLight.position.set(BX + Math.sin(t * 5.3) * 0.035, BY + 0.74 + Math.sin(t * 6.9 + 1) * 0.045 + surge * 0.06, BZ + Math.sin(t * 4.7 + 2) * 0.035);
    // Аддитивные ореолы и отсвет на земле.
    halo.material.opacity = (0.15 + 0.2 * mode) * litAmount * flick * (1 + 0.35 * surge) + 0.02;
    const hs = 2.3 + 0.7 * litAmount + 0.5 * surge + 0.12 * Math.sin(t * 6.1);
    halo.scale.set(hs, hs, 1);
    coreGlow.material.opacity = 0.5 * litAmount * flick * (1 + 0.4 * surge);
    const cs = 0.65 + 0.35 * litAmount + 0.3 * surge;
    coreGlow.scale.set(cs, cs * 1.08, 1);
    groundGlow.material.opacity = (0.07 + 0.2 * litAmount * (0.5 + 0.5 * mode)) * flick;
    const gs = 0.9 + 0.12 * litAmount + 0.1 * surge;
    groundGlow.scale.set(gs, gs, gs);
    // Угли и угольки: тлеют даже после тушения.
    const eb = 0.32 + 0.72 * litAmount + 0.14 * (flick - 0.85) + 0.35 * surge;
    emberMat.color.setRGB(eb, eb, eb);
    coalMat.emissiveIntensity = 0.55 + 1.9 * litAmount + 0.35 * (flick - 0.85) + 1.2 * surge;
    // Уха: медленное течение бульона и пузырьки.
    brothTex.offset.x = Math.sin(t * 0.17) * 0.035;
    brothTex.offset.y = (t * 0.012) % 1;
    soupMat.emissiveIntensity = 0.12 + 0.2 * litAmount;
    for (let i = 0; i < bubbleData.length; i++) {
      const b = bubbleData[i], k = Math.sin(t * b.sp + b.ph);
      const s = k > 0 ? b.s * (0.35 + 0.65 * k) : 0.0001;
      bubbleDummy.position.set(BX + Math.cos(b.a) * b.r, BY + 0.855 + s * 0.3, BZ + Math.sin(b.a) * b.r);
      bubbleDummy.scale.set(s, s * 0.55, s);
      bubbleDummy.updateMatrix();
      bubbles.setMatrixAt(i, bubbleDummy.matrix);
    }
    bubbles.instanceMatrix.needsUpdate = true;
    // Искры.
    sparkAcc += dt * (litAmount * (isMobile ? 14 : 21) + surge * 34);
    let nEmit = Math.floor(sparkAcc); sparkAcc -= nEmit;
    while (nEmit-- > 0 && litAmount > 0.02) { sparkCursor = (sparkCursor + 1) % SN; spawnSpark(sparkCursor, false); }
    for (let i = 0; i < SN; i++) {
      const i3 = i * 3;
      if (spark.life[i] <= 0) { if (spark.alpha[i] !== 0) spark.alpha[i] = 0; continue; }
      spark.life[i] -= dt;
      if (spark.life[i] <= 0) { spark.alpha[i] = 0; spark.pos[i3 + 1] = -50; continue; }
      spark.vel[i3 + 1] -= 0.13 * dt;
      spark.vel[i3] += Math.sin(t * 2.6 + i * 1.9) * 0.42 * dt;
      spark.vel[i3 + 2] += Math.cos(t * 2.2 + i * 2.3) * 0.42 * dt;
      spark.pos[i3] += spark.vel[i3] * dt; spark.pos[i3 + 1] += spark.vel[i3 + 1] * dt; spark.pos[i3 + 2] += spark.vel[i3 + 2] * dt;
      const k = spark.life[i] / spark.max[i], tw = Math.sin(t * 11 + i * 2.2);
      spark.alpha[i] = Math.min(1, k * 2.2) * (0.6 + 0.4 * tw * tw) * (0.5 + 0.5 * Math.min(1, litAmount + surge));
    }
    spark.geo.attributes.position.needsUpdate = true; spark.geo.attributes.aAlpha.needsUpdate = true;
    spark.geo.attributes.aColor.needsUpdate = true; spark.geo.attributes.aSize.needsUpdate = true;
    // Дым: тонкая струя над пламенем, гуще при stoke; при тушении — «дымок».
    smokeAcc += dt * (litAmount * 4.6 + (lit ? 1.0 : 0.85) + surge * 4.0);
    let nSm = Math.floor(smokeAcc); smokeAcc -= nSm;
    while (nSm-- > 0) { smokeCursor = (smokeCursor + 1) % SMN; spawnSmoke(smokeCursor); }
    for (let i = 0; i < SMN; i++) {
      const i3 = i * 3;
      if (smoke.life[i] <= 0) { if (smoke.alpha[i] !== 0) smoke.alpha[i] = 0; continue; }
      smoke.life[i] -= dt;
      if (smoke.life[i] <= 0) { smoke.alpha[i] = 0; smoke.pos[i3 + 1] = -50; continue; }
      smoke.vel[i3] += (0.1 + Math.sin(t * 0.6 + i * 1.7) * 0.08) * dt;
      smoke.vel[i3 + 2] += Math.cos(t * 0.5 + i * 2.1) * 0.07 * dt;
      smoke.vel[i3 + 1] *= 1 - 0.12 * dt;
      smoke.pos[i3] += smoke.vel[i3] * dt; smoke.pos[i3 + 1] += smoke.vel[i3 + 1] * dt; smoke.pos[i3 + 2] += smoke.vel[i3 + 2] * dt;
      const age = 1 - smoke.life[i] / smoke.max[i];
      smoke.size[i] = smoke.base[i] + age * (1.05 + 0.25 * litAmount);
      smoke.alpha[i] = Math.pow(Math.sin(Math.PI * Math.min(1, age * 1.04)), 0.8) * 0.4 * (0.72 + 0.28 * mode);
    }
    smoke.geo.attributes.position.needsUpdate = true; smoke.geo.attributes.aAlpha.needsUpdate = true;
    smoke.geo.attributes.aColor.needsUpdate = true; smoke.geo.attributes.aSize.needsUpdate = true;
    // Пар над ухой и носиком чайника.
    steamAcc += dt * (litAmount * 5.6 + surge * 7.0);
    let nSt = Math.floor(steamAcc); steamAcc -= nSt;
    while (nSt-- > 0) { steamCursor = (steamCursor + 1) % STN; spawnSteam(steamCursor); }
    for (let i = 0; i < STN; i++) {
      const i3 = i * 3;
      if (steam.life[i] <= 0) { if (steam.alpha[i] !== 0) steam.alpha[i] = 0; continue; }
      steam.life[i] -= dt;
      if (steam.life[i] <= 0) { steam.alpha[i] = 0; steam.pos[i3 + 1] = -50; continue; }
      steam.vel[i3] += Math.sin(t * 1.1 + i * 2.0) * 0.06 * dt;
      steam.vel[i3 + 2] += Math.cos(t * 0.9 + i * 1.3) * 0.05 * dt;
      steam.pos[i3] += steam.vel[i3] * dt; steam.pos[i3 + 1] += steam.vel[i3 + 1] * dt; steam.pos[i3 + 2] += steam.vel[i3 + 2] * dt;
      const age = 1 - steam.life[i] / steam.max[i];
      steam.size[i] = steam.base[i] + age * 0.38;
      steam.alpha[i] = Math.pow(Math.sin(Math.PI * Math.min(1, age * 1.05)), 0.85) * 0.36 * (0.45 + 0.55 * litAmount);
    }
    steam.geo.attributes.position.needsUpdate = true; steam.geo.attributes.aAlpha.needsUpdate = true;
    steam.geo.attributes.aColor.needsUpdate = true; steam.geo.attributes.aSize.needsUpdate = true;
  }

  // ---- 18. Публичный API -------------------------------------------------------
  const api = {
    stoke() {
      if (!lit) setLitInternal(true);
      surge = Math.max(surge, 1);
      for (let i = 0; i < 22; i++) { sparkCursor = (sparkCursor + 1) % SN; spawnSpark(sparkCursor, true); }
      for (let i = 0; i < 4; i++) { smokeCursor = (smokeCursor + 1) % SMN; spawnSmoke(smokeCursor); }
      for (let i = 0; i < 6; i++) { steamCursor = (steamCursor + 1) % STN; spawnSteam(steamCursor); }
    },
    setLit(on) { setLitInternal(on); },
    isLit() { return lit; },
  };
  update(0, 0.016, ctx.state);
  return { group: root, update, api };
}
