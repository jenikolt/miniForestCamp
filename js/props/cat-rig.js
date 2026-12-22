// Ерофей. Оси кота: +Z к носу, +Y вверх, начало на плоскости опоры.
import * as THREE from 'three';
import { TAU, canvasTexture, clamp, group, lerp, makeRng, merge, mesh, smoothstep, std } from '../core/kit.js';

// Контуры идут от крупа к шее или от подбородка к макушке. У каждого сечения
// своя ширина, глубина и смещение; UV непрерывен по всей спине и морде.
function loft(rows, alongBack = false, sides = 32) {
  const pos = [], uv = [], index = [];
  for (let i = 0; i < rows.length; i++) {
    const [axis, width, depth, offset = 0] = rows[i];
    for (let j = 0; j <= sides; j++) {
      const a = TAU * (j / sides - 0.5);
      const x = width * Math.sin(a), r = offset + depth * Math.cos(a);
      if (alongBack) pos.push(x, r, axis); else pos.push(x, axis, r);
      uv.push(j / sides, 1 - i / (rows.length - 1));
      if (!i || !j) continue;
      const p = i * (sides + 1) + j, q = p - sides - 1;
      if (alongBack) index.push(q - 1, p - 1, p, q - 1, p, q);
      else index.push(q - 1, p, p - 1, q - 1, q, p);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index); g.computeVertexNormals();
  return g;
}

function coat(g, w, h, face) {
  const rng = makeRng(face ? 73 : 41);
  const base = g.createLinearGradient(0, 0, face ? 0 : w, face ? h : 0);
  base.addColorStop(0, face ? '#f0e2c9' : '#e5d7bf');
  base.addColorStop(0.28, face ? '#bcafa0' : '#928c84');
  base.addColorStop(0.5, face ? '#a59c8d' : '#696561');
  base.addColorStop(0.72, face ? '#857f78' : '#928c84');
  base.addColorStop(1, face ? '#605d59' : '#e5d7bf');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  g.fillStyle = '#413e3a';
  if (face) {
    // М на лбу, тонкая подводка у внешних уголков глаз и штрихи на скулах.
    for (const s of [-1, 1]) {
      g.save(); g.translate(w / 2, 0); g.scale(s, 1);
      g.beginPath(); g.moveTo(0, 318); g.lineTo(13, 343); g.lineTo(21, 308);
      g.lineTo(41, 410); g.lineTo(72, h); g.lineTo(30, h); g.lineTo(17, 350);
      g.lineTo(0, 393); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(42, 353); g.lineTo(84, 470); g.lineTo(65, 452); g.fill();
      for (const [x, y, end] of [[52, 267, 340], [46, 209, 250], [57, 162, 175]]) {
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(100, y + 6, 166, end);
        g.quadraticCurveTo(105, end + 16, x, y); g.fill();
      }
      g.fillStyle = '#e6d5b9'; g.beginPath(); g.ellipse(32, 294, 21, 12, 0.3, 0, TAU); g.fill();
      g.restore();
    }
  } else {
    g.fillRect(249, 0, 14, h);
    for (const s of [-1, 1]) {
      g.save(); g.translate(w / 2, 0); g.scale(s, 1);
      for (let i = 0; i < 8; i++) {
        const y = 55 + i * 49, x = rng.range(108, 168);
        g.beginPath(); g.moveTo(0, y - 10); g.bezierCurveTo(65, y - 12, 78, y + 26, x, y - 5);
        g.quadraticCurveTo(85, y + 40, 58, y + 20); g.lineTo(106, y + 36);
        g.quadraticCurveTo(38, y + 26, 0, y + 10); g.fill();
      }
      // Светлый нагрудник с неровным краем, без наложенных друг на друга конусов.
      g.fillStyle = '#eee3cc'; g.beginPath(); g.moveTo(256, 169);
      g.quadraticCurveTo(216, 205, 200, 307); g.lineTo(181, 291); g.lineTo(169, 342);
      g.lineTo(147, 332); g.quadraticCurveTo(132, 412, 21, h); g.lineTo(256, h); g.fill(); g.restore();
    }
  }
  for (let i = 0; i < 6000; i++) {
    const x = rng.range(0, w), y = rng.range(0, h);
    g.strokeStyle = rng.chance(0.5) ? 'rgba(24,21,19,0.19)' : 'rgba(255,244,218,0.19)';
    g.lineWidth = rng.range(0.7, 2.2); g.beginPath(); g.moveTo(x, y);
    g.lineTo(x + (face ? (x - 256) * 0.06 : 0) + rng.jitter(2), y - rng.range(5, 20)); g.stroke();
  }
}

function oval(x, y, z, rx, ry, rz) {
  return new THREE.SphereGeometry(1, 16, 12).scale(rx, ry, rz).translate(x, y, z);
}

function earShell(side) {
  // Внутренний контур утоплен; у одного уха выщерблен наружный край.
  const outline = [[-0.058, 0], [-0.037, 0.039], [0.008, 0.093], [0.016, 0.097], [0.023, 0.091],
    [0.032, 0.068], [side < 0 ? 0.017 : 0.035, 0.061], [0.037, 0.055], [0.046, 0.019], [0.041, -0.022]];
  const pos = [], colors = [], indices = [], n = outline.length;
  const color = new THREE.Color();
  for (const [scale, z, tint] of [[0, -0.035, 0x7d7770], [1, 0, 0x49443f], [0.73, 0.009, 0x988b7e], [0.66, 0.008, 0xd89588], [0, -0.006, 0x955952]]) {
    for (let i = 0; i < n; i++) {
      const [x, y] = outline[i], k = pos.length / 3;
      pos.push(side * x * scale, lerp(0.032, y, scale), z - y * scale * 0.13);
      color.set(tint).toArray(colors, k * 3);
      if (k < n) continue;
      const next = i === n - 1 ? k - n + 1 : k + 1;
      indices.push(k - n, next - n, k, k, next - n, next);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices); geo.computeVertexNormals();
  return geo;
}

function buildHead(root, cream) {
  const head = group('catHead', root), jaw = group('catJaw', head);
  const fur = canvasTexture(512, 512, (g, w, h) => coat(g, w, h, true));
  const skull = loft([
    [-0.108, 0, 0, 0.035], [-0.098, 0.058, 0.059, 0.026], [-0.081, 0.089, 0.084, 0.015],
    [-0.058, 0.119, 0.098, 0.007], [-0.033, 0.134, 0.105], [-0.009, 0.135, 0.113],
    [0.015, 0.129, 0.112], [0.040, 0.123, 0.104], [0.062, 0.112, 0.094],
    [0.083, 0.098, 0.081], [0.1, 0.073, 0.062], [0.111, 0.045, 0.037], [0.117, 0, 0],
  ]);
  mesh(skull, std({ map: fur }), { parent: head, name: 'catHeadFur', cast: false });
  const eyes = [], ears = [], muzzle = [], marks = [], whiskers = [];
  const dark = std({ color: 0x251d1a });
  const iris = std({ color: 0xefad3b, roughness: 0.33, emissive: 0x925913 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x171312 });
  const shine = new THREE.MeshBasicMaterial({ color: 0xfff7e3, toneMapped: false });
  const shell = std({ vertexColors: true, side: THREE.DoubleSide });
  const pink = std({ color: 0xc36d68, roughness: 0.47 });
  const lid = oval(0, 0, 0, 0.036, 0.029, 0.013);
  const lens = oval(0, 0, 0.004, 0.030, 0.023, 0.012);
  for (const geo of [lid, lens]) {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (1 - 0.38 * Math.pow(p.getX(i) / 0.034, 2)));
    geo.computeVertexNormals();
  }
  const slit = oval(0, 0, 0, 0.0095, 0.021, 0.005);
  const gleam = oval(-0.006, 0.008, 0.019, 0.005, 0.005, 0.0025);
  for (const s of [-1, 1]) {
    const ear = mesh(earShell(s), shell, { parent: head, name: s < 0 ? 'catEarL' : 'catEarR', x: s * 0.077, y: 0.066, z: 0.028, cast: false });
    ears.push(ear);
    const eye = group(s < 0 ? 'catEyeL' : 'catEyeR', head);
    eye.position.set(s * 0.053, 0.012, 0.099);
    eye.rotation.set(-0.09, s * 0.41, s * 0.14);
    mesh(lid, dark, { parent: eye, cast: false });
    const irisMesh = mesh(lens, iris, { parent: eye, cast: false });
    const pupil = mesh(slit, pupilMat, { parent: irisMesh, cast: false, z: 0.015 });
    const glint = mesh(gleam, shine, { parent: irisMesh, cast: false });
    eyes.push({ eye, irisMesh, pupil, glint });
    muzzle.push(oval(s * 0.026, -0.047, 0.104, 0.042, 0.030, 0.032));
    for (const [x, y, z] of [[0.033, -0.041, 0.135], [0.047, -0.047, 0.131], [0.036, -0.056, 0.133]]) {
      marks.push(oval(s * x, y, z, 0.0024, 0.002, 0.0016));
    }
    const lip = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, -0.053, 0.129), new THREE.Vector3(s * 0.019, -0.078, 0.133), new THREE.Vector3(s * 0.039, -0.061, 0.13));
    marks.push(new THREE.TubeGeometry(lip, 8, 0.0021, 5));
    for (let j = -1; j <= 1; j++) {
      const w = new THREE.QuadraticBezierCurve3(new THREE.Vector3(s * 0.045, -0.048 + j * 0.008, 0.126),
        new THREE.Vector3(s * 0.132, -0.028 + j * 0.026, 0.135), new THREE.Vector3(s * (0.218 - j * j * 0.018), -0.058 + j * 0.046, 0.078));
      const pts = w.getPoints(6);
      for (let k = 1; k < pts.length; k++) whiskers.push(pts[k - 1], pts[k]);
    }
  }
  marks.push(oval(0, -0.044, 0.129, 0.002, 0.013, 0.002));
  mesh(merge(marks), dark, { parent: head, cast: false });
  mesh(merge(muzzle), cream, { parent: head, name: 'catMuzzle', cast: false });
  const nose = loft([[-0.037, 0, 0], [-0.034, 0.007, 0.008], [-0.021, 0.019, 0.011], [-0.016, 0.018, 0.008], [-0.014, 0, 0]], false, 16);
  mesh(nose, pink, { parent: head, z: 0.131, cast: false });
  jaw.position.set(0, -0.072, 0.067);
  mesh(oval(0, -0.005, 0.033, 0.039, 0.019, 0.026), cream, { parent: jaw, cast: false });
  const tongue = mesh(oval(0, 0, 0, 0.015, 0.005, 0.022), pink, { parent: jaw, cast: false });
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(whiskers),
    new THREE.LineBasicMaterial({ color: 0xfff5dc, transparent: true, opacity: 0.62, depthWrite: false }));
  lines.name = 'catWhiskers'; head.add(lines);
  function expression(t, pose, mode, look, groom, lick) {
    const { walk, pet, react, eat, happy, idle } = pose;
    const blink = Math.max(pulse(t % 4.7, 3.42, 3.53, 3.57, 3.69), pulse(t % 13, 7.3, 7.6, 7.88, 8.36));
    const close = Math.max(blink, pet, 0.88 * happy, 0.42 * eat, 0.65 * groom);
    const earsBack = Math.max(pet, react, 0.4 * eat);
    iris.emissiveIntensity = mode === 'night' ? 0.92 : mode === 'sunset' ? 0.52 : 0.29;
    for (let i = 0; i < 2; i++) {
      const { eye, irisMesh, pupil, glint } = eyes[i];
      eye.scale.y = 1 - 0.9 * close;
      irisMesh.visible = close < 0.82;
      pupil.scale.x = mode === 'night' ? 1.65 : mode === 'sunset' ? 1.13 : 0.82;
      glint.position.x = pupil.position.x = look * 0.011;
      const side = i ? 1 : -1;
      const twitch = pulse((t + i * 3.67) % 8.8, 1.26, 1.35, 1.39, 1.62);
      ears[i].rotation.set(-0.12 - 0.4 * earsBack - 0.19 * twitch, side * (0.20 + 0.46 * twitch) + look * idle,
        -side * (0.24 + earsBack * 0.52 + twitch * 0.29 + walk * 0.05));
    }
    const bite = clamp(0.48 + 0.52 * pose.bite) * eat;
    jaw.rotation.x = 0.31 * bite + 0.26 * lick;
    tongue.visible = bite + lick > 0.12;
    tongue.position.set(0, 0.009, 0.044 + 0.021 * bite + 0.036 * lick);
    lines.scale.x = 1 - 0.08 * eat + 0.025 * Math.sin(t * 3.8);
  }
  return { head, expression };
}

// Секции лап строятся один раз и переиспользуются попарно. Опора задаётся
// снизу вверх в координатах кота: поворот спины не проворачивает ступни.
function limb(parent, material, name, rows) {
  const geo = loft(rows, false, 14), colors = [], color = new THREE.Color();
  for (const row of rows) {
    color.set(row[4]);
    for (let j = 0; j <= 14; j++) colors.push(color.r, color.g, color.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const pair = new THREE.InstancedMesh(geo, material, 2);
  pair.name = name; pair.receiveShadow = true; pair.frustumCulled = false;
  pair.instanceMatrix.setUsage(THREE.DynamicDrawUsage); parent.add(pair);
  return pair;
}

function buildLegs(root, cream) {
  const fur = std({ vertexColors: true });
  const ash = 0x938b80, stripe = 0x514b44, white = 0xeee3cc;
  const upper = limb(root, fur, 'catFrontUpper', [
    [-0.18, 0, 0, 0, ash], [0, 0.037, 0.039, 0, ash], [0.13, 0.039, 0.041, 0, stripe],
    [0.25, 0.041, 0.043, 0, stripe], [0.34, 0.043, 0.045, 0, ash], [0.78, 0.052, 0.060, 0, ash],
    [1, 0.044, 0.050, 0, ash], [1.28, 0, 0, 0, ash],
  ]);
  const sock = limb(root, fur, 'catFrontSock', [
    [-0.09, 0, 0, 0, white], [0, 0.032, 0.030, 0, white], [0.25, 0.03, 0.031, 0, white],
    [0.54, 0.032, 0.033, 0, white], [0.61, 0.033, 0.034, 0, ash], [0.73, 0.035, 0.036, 0, stripe],
    [0.81, 0.036, 0.037, 0, stripe], [0.91, 0.037, 0.038, 0, ash], [1.07, 0.035, 0.036, 0, ash], [1.2, 0, 0, 0, ash],
  ]);
  const thigh = limb(root, fur, 'catHindThigh', [
    [-0.31, 0, 0, 0, ash], [-0.18, 0.044, 0.05, 0, ash], [0.16, 0.061, 0.081, 0, ash],
    [0.33, 0.068, 0.09, 0, stripe], [0.42, 0.07, 0.094, 0, stripe], [0.5, 0.071, 0.095, 0, ash],
    [0.72, 0.074, 0.098, 0, ash], [0.84, 0.073, 0.095, 0, stripe], [0.92, 0.069, 0.091, 0, stripe],
    [1.01, 0.063, 0.083, 0, ash], [1.21, 0.043, 0.056, 0, ash], [1.33, 0, 0, 0, ash],
  ]);
  const shin = limb(root, fur, 'catHindShin', [
    [-0.2, 0, 0, 0, ash], [0, 0.033, 0.036, 0, ash], [0.24, 0.036, 0.04, 0, ash],
    [0.42, 0.041, 0.046, 0, stripe], [0.56, 0.044, 0.049, 0, stripe], [0.67, 0.045, 0.052, 0, ash],
    [1, 0.048, 0.054, 0, ash], [1.22, 0, 0, 0, ash],
  ]);
  const hock = limb(root, fur, 'catHindSock', [
    [-0.15, 0, 0, 0, white], [0, 0.032, 0.03, 0, white], [0.32, 0.031, 0.03, 0, white],
    [0.44, 0.03, 0.028, 0, ash], [0.92, 0.034, 0.035, 0, ash], [1.18, 0.024, 0.025, 0, ash], [1.26, 0, 0, 0, ash],
  ]);
  const foot = merge([oval(0, 0.027, 0.01, 0.043, 0.027, 0.045),
    oval(-0.024, 0.019, 0.039, 0.018, 0.018, 0.024), oval(0, 0.02, 0.045, 0.019, 0.02, 0.023), oval(0.024, 0.019, 0.039, 0.018, 0.018, 0.024)]);
  const paws = new THREE.InstancedMesh(foot, cream, 4);
  paws.name = 'catPaws'; paws.frustumCulled = false; paws.receiveShadow = true;
  paws.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(paws);
  const part = new THREE.Object3D(), shoulder = new THREE.Vector3(), hip = new THREE.Vector3();
  const axis = new THREE.Vector3(0, 1, 0), direction = new THREE.Vector3();
  function link(pair, i, x, y, z, x1, y1, z1) {
    direction.set(x1 - x, y1 - y, z1 - z);
    part.position.set(x, y, z); part.scale.set(1, direction.length(), 1);
    part.quaternion.setFromUnitVectors(axis, direction.normalize());
    part.updateMatrix(); pair.setMatrixAt(i, part.matrix);
    if (i === 1) pair.instanceMatrix.needsUpdate = true;
  }
  function paw(i, x, y, z, tilt) {
    part.position.set(x, y, z); part.scale.setScalar(1); part.rotation.set(tilt, 0, 0);
    part.updateMatrix(); paws.setMatrixAt(i, part.matrix);
  }
  return function legs(body, pose, groom, lick) {
    const { sit, sniff, walk, phase, hop } = pose;
    const step = walk * (1 - hop), reach = Math.sin(phase) * 0.106 * step;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, stride = s * reach, lift = s * Math.cos(phase) * step;
      const wash = i ? 0 : groom;
      shoulder.set(s * 0.066, -0.032, 0.332).applyMatrix4(body.matrix);
      const x = s * (0.064 + 0.019 * sniff + 0.013 * wash);
      const y = 0.055 * Math.max(0, lift) + 0.066 * hop + wash * (0.251 + 0.009 * lick);
      const z = 0.156 + stride + 0.088 * hop + 0.052 * wash + 0.012 * sniff;
      const elbowY = lerp(shoulder.y, y + 0.035, 0.49) - wash * 0.105;
      const elbowZ = lerp(shoulder.z, z, 0.5) - 0.035 * (1 - sit) - 0.053 * sniff - wash * 0.064;
      link(upper, i, x, elbowY, elbowZ, shoulder.x, shoulder.y, shoulder.z);
      link(sock, i, x, y + 0.032, z, x, elbowY, elbowZ);
      paw(i, x, y, z, -0.48 * wash);

      hip.set(s * (0.081 + 0.015 * sit), 0.018, 0.034).applyMatrix4(body.matrix);
      const hx = s * (0.087 + 0.037 * sit), hy = 0.05 * Math.max(0, -lift) + 0.105 * hop;
      const hz = lerp(-0.166, 0.013, sit) - stride - 0.046 * hop;
      const ky = lerp(hip.y - 0.107, 0.105, sit) + hy * 0.54;
      const kz = lerp(-0.065, 0.026, sit) - stride * 0.41 + 0.016 * hop;
      const heelY = lerp(0.107, 0.045, sit) + hy * 0.88, heelZ = hz - lerp(0.062, 0.137, sit);
      link(thigh, i, hx, ky, kz, hip.x, hip.y, hip.z);
      link(shin, i, hx, heelY, heelZ, hx, ky, kz);
      link(hock, i, hx, hy + 0.029, hz, hx, heelY, heelZ);
      paw(i + 2, hx, hy, hz, 0);
    }
    paws.instanceMatrix.needsUpdate = true;
  };
}

// Одна непрерывная трубка. Базис сечения переносится вдоль оси, в том числе
// когда хвост поднимается вертикально; кольца окрашены в вершинах.
function buildTail(root) {
  const count = 32, sides = 10;
  const points = [], colors = [], indices = [], sin = [], cos = [];
  const color = new THREE.Color();
  for (let j = 0; j < sides; j++) { sin.push(Math.sin(TAU * j / sides)); cos.push(Math.cos(TAU * j / sides)); }
  for (let i = 0; i <= count; i++) {
    points.push(new THREE.Vector3());
    color.set(i > 27 || i % 6 < 3 ? 0x433e39 : 0x968d81);
    for (let j = 0; j < sides; j++) {
      colors.push(color.r, color.g, color.b);
      if (i === 0) continue;
      const k = i * sides + j, next = i * sides + (j + 1) % sides;
      indices.push(k - sides, next - sides, k, next - sides, next, k);
    }
  }
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array((count + 1) * sides * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const norm = new THREE.BufferAttribute(new Float32Array(pos.array.length), 3).setUsage(THREE.DynamicDrawUsage);
  geo.setIndex(indices); geo.setAttribute('position', pos); geo.setAttribute('normal', norm);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const tail = mesh(geo, std({ vertexColors: true }), { parent: root, name: 'catTail', cast: false });
  tail.frustumCulled = false;
  const tangent = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), normal = new THREE.Vector3();
  return function animateTail(t, body, pose) {
    const { sit, pet, react, happy, walk, phase, sniff } = pose;
    const up = Math.max(pet, react * 0.65, happy), curl = sit * (1 - up);
    points[0].set(0, 0.016, -0.083).applyMatrix4(body.matrix);
    const flick = pulse(t % 5.9, 2.1, 2.45, 2.59, 3.29);
    for (let i = 1; i <= count; i++) {
      const f = i / count, p = points[i - 1];
      const yaw = lerp(0.24 * Math.sin(t * 1.4 - 3 * f) + walk * 0.22 * Math.sin(phase - f),
        1.35 + 2.09 * smoothstep(0.04, 0.87, f), curl * curl) + 0.18 * Math.sin(t * 2.3) * f + sit * up * 0.95;
      const angle = lerp(0.53 + 0.54 * Math.sin(f * Math.PI) - 0.45 * sniff * f, 1.54 - 0.89 * smoothstep(0.72, 1, f), up);
      const pitch = lerp(angle, -0.30 * (1 - smoothstep(0.04, 0.28, f)), curl) + flick * smoothstep(0.62, 1, f) * 0.74;
      const step = 0.0165 * Math.cos(pitch);
      points[i].set(p.x + step * Math.sin(yaw), p.y + 0.0165 * Math.sin(pitch), p.z - step * Math.cos(yaw));
    }
    u.set(0, 0, 1);
    for (let i = 0; i <= count; i++) {
      const p = points[i], r = (0.041 - 0.009 * i / count) * (i === count ? 0 : i === count - 1 ? 0.8 : 1);
      tangent.subVectors(points[Math.min(i + 1, count)], points[Math.max(0, i - 1)]).normalize();
      v.crossVectors(tangent, u).normalize(); u.crossVectors(v, tangent);
      for (let j = 0; j < sides; j++) {
        normal.copy(u).multiplyScalar(cos[j]).addScaledVector(v, sin[j]);
        if (i > count - 2) normal.addScaledVector(tangent, i === count ? 8 : 0.6).normalize();
        const k = i * sides + j;
        norm.setXYZ(k, normal.x, normal.y, normal.z);
        pos.setXYZ(k, p.x + normal.x * r, p.y + normal.y * r, p.z + normal.z * r);
      }
    }
    pos.needsUpdate = norm.needsUpdate = true;
  };
}

function pulse(t, a, b, c, d) {
  return smoothstep(a, b, t) * (1 - smoothstep(c, d, t));
}

export function buildCatRig(root) {
  const body = group('catBody', root);
  const coatTex = canvasTexture(512, 512, (g, w, h) => coat(g, w, h, false));
  const torso = loft([
    [-0.121, 0, 0, 0.022], [-0.105, 0.063, 0.064, 0.022], [-0.075, 0.105, 0.10, 0.021],
    [-0.022, 0.134, 0.128, 0.016], [0.038, 0.144, 0.141, 0.01], [0.11, 0.142, 0.146, 0.006],
    [0.18, 0.132, 0.143], [0.26, 0.123, 0.14], [0.33, 0.119, 0.132, 0.004],
    [0.39, 0.109, 0.118, 0.018], [0.437, 0.096, 0.102, 0.047], [0.483, 0.076, 0.08, 0.074], [0.52, 0, 0, 0.087],
  ], true);
  const back = mesh(torso, std({ map: coatTex, roughness: 0.96 }), { parent: body, name: 'catTorsoFur', cast: false });
  const cream = std({ color: 0xeee3cc, roughness: 0.98 });
  const { head, expression } = buildHead(root, cream);
  const legs = buildLegs(root, cream), tail = buildTail(root);
  // Тени сцены запекаются один раз. Подвижная контактная тень не остаётся на
  // коврике, когда кот уходит к миске.
  const ao = canvasTexture(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 1, 32, 32, 32);
    grad.addColorStop(0, '#26160d'); grad.addColorStop(0.6, '#26160d88'); grad.addColorStop(1, '#26160d00');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  }, { clamp: true });
  const shade = mesh(new THREE.PlaneGeometry(0.53, 0.58), new THREE.MeshBasicMaterial({ map: ao, transparent: true, depthWrite: false }),
    { parent: root, name: 'catContact', rx: -Math.PI / 2, cast: false, receive: false, y: 0.002 });
  return function animateCat(t, pose, mode) {
    const { sit, idle, walk, phase, hop, dive, sniff, eat, fish, bite, pet, happy } = pose;
    const rhythm = t % 18, breath = Math.sin(2.2 * t);
    const groom = pulse(rhythm, 10.1, 10.66, 12.02, 12.55) * idle;
    const lick = pulse(rhythm, 10.55, 10.78, 11.92, 12.1) * (0.5 + 0.5 * Math.sin(t * 14)) * idle;
    const listen = pulse(rhythm, 2.1, 2.62, 4.03, 4.94) - pulse(rhythm, 6.32, 6.76, 8.2, 9.3);
    const look = (0.12 + 0.37 * listen + 0.065 * Math.sin(t * 0.94)) * idle;
    const sway = Math.sin(phase) * walk * (1 - hop);
    const bob = 0.012 * sway * sway + 0.003 * breath;
    body.position.set(0.007 * sway, lerp(0.297, 0.128, sit) - 0.039 * sniff + bob, lerp(-0.186, -0.137, sit));
    body.rotation.set(-0.8 * sit + 0.215 * sniff + dive - 0.041 * pet + 0.112 * groom, 0.041 * sway, 0.038 * sway + groom * 0.048);
    body.scale.set(1 + 0.012 * breath, 1 + 0.015 * breath, 1 + 0.027 * pet);
    body.updateMatrix();
    back.scale.z = 1 - 0.14 * groom;
    // При кормлении точка опоры головы — поверхность рыбы, а не шарнир шеи.
    // По мере уменьшения порции опускается и подбородок.
    head.position.set(0, 0.119, 0.466).applyMatrix4(body.matrix);
    const foodY = 0.192 + 0.067 * fish + 0.012 * bite * eat + (0.022 + 0.013 * Math.sin(t * 31)) * (1 - eat);
    head.position.y = lerp(head.position.y, foodY, sniff) + 0.014 * pet - 0.082 * groom - 0.012 * lick;
    head.position.z = lerp(head.position.z, 0.344, sniff) + 0.022 * groom + 0.011 * pet;
    head.position.x -= 0.037 * groom;
    head.rotation.set(-0.135 * sit + 0.81 * sniff + 0.034 * bite * eat + 0.54 * dive + 0.035 * sway
      + 0.034 * breath + 0.82 * groom + 0.08 * lick - 0.30 * pet - 0.33 * happy - 0.13 * listen * idle,
      look - 0.36 * groom + 0.09 * pet * Math.sin(t * 4.2),
      0.13 * listen * idle + 0.21 * pet * Math.sin(t * 3.2) + 0.048 * sway, 'YXZ');
    expression(t, pose, mode, look, groom, lick);
    legs(body, pose, groom, lick);
    tail(t, body, pose);
    shade.material.opacity = (0.39 + 0.24 * sit) * (1 - smoothstep(0, 0.2, hop));
  };
}
