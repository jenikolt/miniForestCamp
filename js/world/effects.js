// miniForestCamp · js/world/effects.js
// Живые мелочи: светлячки, бабочки, птицы, пылинки и редкие падающие листья.
// Всё на пулах/инстансах; стоимость кадра — минимальная.
import * as THREE from 'three';
import { clamp, lerp, makeRng, canvasTexture } from '../core/kit.js';

function wingTexture() {
  return canvasTexture(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    // Крыло: корень слева, округлый веер справа.
    g.beginPath();
    g.moveTo(8, 64);
    g.bezierCurveTo(18, 14, 78, 2, 118, 22);
    g.bezierCurveTo(126, 48, 112, 80, 86, 102);
    g.bezierCurveTo(60, 122, 30, 110, 8, 64);
    g.closePath();
    const grad = g.createLinearGradient(8, 60, 118, 60);
    grad.addColorStop(0, '#b45a22'); grad.addColorStop(0.42, '#f2b34a'); grad.addColorStop(0.8, '#ffe08a'); grad.addColorStop(1, '#f5c15a');
    g.fillStyle = grad; g.fill();
    g.lineWidth = 5; g.strokeStyle = 'rgba(52,32,18,.9)'; g.stroke();
    // Тёмная кайма и пятна.
    g.fillStyle = 'rgba(48,30,17,.9)';
    for (const [x, y, r] of [[106, 24, 6], [112, 44, 5], [106, 68, 6], [92, 90, 5], [72, 104, 4]]) {
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgba(255,247,207,.92)';
    for (const [x, y, r] of [[98, 30, 3.6], [100, 52, 3.2], [90, 76, 3], [72, 92, 2.5]]) {
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = 'rgba(79,48,23,.7)'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(10, 64); g.quadraticCurveTo(52, 48, 92, 38); g.stroke();
    g.beginPath(); g.moveTo(10, 64); g.quadraticCurveTo(44, 78, 78, 86); g.stroke();
  }, { clamp: true });
}

function leafTexture() {
  return canvasTexture(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.save(); g.translate(64, 64);
    g.beginPath();
    g.moveTo(0, -54);
    g.bezierCurveTo(38, -30, 42, 18, 0, 48);
    g.bezierCurveTo(-42, 18, -38, -30, 0, -54);
    g.closePath();
    const gr = g.createLinearGradient(-30, -40, 30, 40);
    gr.addColorStop(0, '#c9a44a'); gr.addColorStop(0.55, '#b78832'); gr.addColorStop(1, '#8d6327');
    g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(89,58,24,.8)'; g.lineWidth = 3; g.stroke();
    g.strokeStyle = 'rgba(86,58,28,.55)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, 46); g.lineTo(0, -48); g.stroke();
    for (let i = -3; i <= 3; i++) {
      g.beginPath(); g.moveTo(0, i * 11); g.lineTo(22, i * 11 + 13); g.moveTo(0, i * 11); g.lineTo(-22, i * 11 + 13); g.stroke();
    }
    g.restore();
  }, { clamp: true });
}

// Одна линия на каплю. Фаза, скорость и длина остаются в GPU-буфере.
function makeRain(mobile) {
  const count = mobile ? 1450 : 2800;
  const rng = makeRng(931);
  const positions = new Float32Array(count * 6);
  const motion = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    const x = rng.range(-12.4, 12.4), z = rng.range(-9, 9.7);
    const phase = rng.next(), speed = rng.range(6.6, 9.2);
    for (let tip = 0; tip < 2; tip++) {
      const k = i * 6 + tip * 3;
      positions[k] = x; positions[k + 1] = tip; positions[k + 2] = z;
      motion[k] = phase; motion[k + 1] = speed;
      motion[k + 2] = tip ? rng.range(0.1, 0.24) : 0;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('motion', new THREE.BufferAttribute(motion, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { seconds: { value: 0 }, strength: { value: 0 } },
    vertexShader: `
      attribute vec3 motion;
      uniform float seconds;
      varying float alpha;
      void main() {
        float y = mod(motion.x * 11.0 - seconds * motion.y, 11.0) - 0.36 + motion.z;
        float x = position.x - y * (0.105 + 0.024 * sin(seconds * 1.4));
        float z = position.z + y * 0.045;
        // Кровля сруба, козырёк крыльца и навес для дров.
        float floorY = -0.36;
        if (x > -6.25 && x < 0.44 && z > -4.85 && z < 0.3)
          floorY = 4.32 - abs(x + 2.9) * 0.49;
        else if (x > -6.12 && x < 0.43 && z >= 0.3 && z < 2.1)
          floorY = 2.68 - z * 0.17;
        else if (x > -11.2 && x < -7.1 && z > -1.95 && z < 0.15)
          floorY = 2.1 + (z + 0.86) * 0.205;
        vec4 mv = modelViewMatrix * vec4(x, y, z, 1.0);
        alpha = (1.0 - 0.88 * position.y) * smoothstep(floorY, floorY + 0.13, y)
              * smoothstep(0.6, 2.0, -mv.z) * (1.0 - smoothstep(8.5, 10.5, y));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float alpha;
      uniform float strength;
      void main() {
        gl_FragColor = vec4(0.76, 0.87, 0.93, alpha * strength);
      }`,
  });
  const drops = new THREE.LineSegments(geo, mat);
  drops.name = 'summerRain';
  drops.frustumCulled = false;
  drops.visible = false;
  drops.renderOrder = 8;
  return drops;
}

export function buildEffects(ctx) {
  const { tex } = ctx;
  const group = new THREE.Group();
  group.name = 'effects';
  const rng = makeRng(777);
  const rain = makeRain(ctx.quality.isMobile);
  group.add(rain);
  const modeTargets = { day: { fly: 0, dust: 0.34, butterfly: 1, birds: 1, leaves: 0.8 }, sunset: { fly: 0.34, dust: 0.5, butterfly: 0.9, birds: 0.8, leaves: 0.7 }, night: { fly: 1, dust: 0.16, butterfly: 0, birds: 0, leaves: 0.1 } };
  const cur = { fly: 0.3, dust: 0.4, butterfly: 0.9, birds: 0.8, leaves: 0.7 };

  // ---- Светлячки ----------------------------------------------------------------
  const FLY_N = 34;
  const flyPos = new Float32Array(FLY_N * 3);
  const flyCol = new Float32Array(FLY_N * 3);
  const flyBase = [];
  for (let i = 0; i < FLY_N; i++) {
    // Группы у костра, у бочки, на опушке.
    let x, z;
    if (i < 15) { x = -9.2 + rng.range(0, 5.5); z = 1.4 + rng.range(0, 4.6); }
    else if (i < 25) { x = -2.5 + rng.range(0, 6); z = 0.2 + rng.range(0, 4.5); }
    else { x = -10.8 + rng.range(0, 5.2); z = -1.5 + rng.range(0, 4.0); }
    const y = 0.45 + rng.range(0, 2.1);
    flyBase.push({ x, y, z, p: rng.range(0, 6.28), s: rng.range(0.25, 0.7), a: rng.range(0.3, 0.9), f: rng.range(0.35, 1.1) });
    flyPos[i * 3] = x; flyPos[i * 3 + 1] = y; flyPos[i * 3 + 2] = z;
  }
  const flyGeo = new THREE.BufferGeometry();
  flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3));
  flyGeo.setAttribute('color', new THREE.BufferAttribute(flyCol, 3));
  const flyMat = new THREE.PointsMaterial({
    map: tex.glow, color: 0xffdf8a, size: 0.55, sizeAttenuation: true,
    transparent: true, opacity: 0, vertexColors: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
  });
  const fireflies = new THREE.Points(flyGeo, flyMat);
  fireflies.name = 'fireflies';
  fireflies.frustumCulled = false;
  fireflies.renderOrder = 7;
  group.add(fireflies);

  // ---- Пыльца / солнечные искорки -----------------------------------------------
  const DUST_N = 64;
  const dustPos = new Float32Array(DUST_N * 3);
  for (let i = 0; i < DUST_N; i++) {
    dustPos[i * 3] = -11 + rng.range(0, 19);
    dustPos[i * 3 + 1] = 0.5 + rng.range(0, 4.4);
    dustPos[i * 3 + 2] = -5 + rng.range(0, 12);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: tex.glow, color: 0xffe6b0, size: 0.22, sizeAttenuation: true,
    transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.name = 'sunDust';
  dust.frustumCulled = false;
  dust.renderOrder = 6;
  group.add(dust);

  // ---- Бабочки ------------------------------------------------------------------
  const wingTex = wingTexture();
  const wingGeo = new THREE.PlaneGeometry(0.21, 0.17);
  wingGeo.rotateX(-Math.PI / 2);
  wingGeo.translate(0.105, 0, 0);
  const bfColors = [0xffffff, 0xffe3b0, 0xf6d3e4, 0xfff0c8, 0xe7d6ff, 0xffffff, 0xffe8bc];
  const butterflies = [];
  const bfSpots = [
    [-4.6, 0.95, 3.1, 1.5, 1.0], [-2.5, 1.0, 3.0, 1.2, 1.1], [-8.2, 0.95, 1.7, 1.3, 0.9],
    [-6.8, 1.1, 4.9, 1.4, 0.8], [2.35, 1.05, 2.55, 0.9, 0.7], [-10.2, 1.1, 1.1, 1.1, 0.8], [3.15, 1.15, 3.1, 0.8, 0.7],
  ];
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x30271e, roughness: 0.9 });
  for (let i = 0; i < bfSpots.length; i++) {
    const [cx, by, cz, ax, az] = bfSpots[i];
    const g = new THREE.Group();
    g.name = 'butterfly' + i;
    const mat = new THREE.MeshBasicMaterial({ map: wingTex, color: bfColors[i % bfColors.length], transparent: true, alphaTest: 0.18, side: THREE.DoubleSide, toneMapped: true });
    const rp = new THREE.Group(); const rm = new THREE.Mesh(wingGeo, mat); rp.add(rm);
    const lp = new THREE.Group(); const lm = new THREE.Mesh(wingGeo, mat); lm.scale.x = -1; lp.add(lm);
    g.add(rp, lp);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.012, 0.17, 5), bodyMat);
    body.rotation.x = Math.PI / 2;
    g.add(body);
    g.scale.setScalar(0.56 + (i % 3) * 0.07);
    group.add(g);
    butterflies.push({ g, rp, lp, cx, by, cz, ax, az, phase: rng.range(0, 6.28), speed: rng.range(0.45, 0.8), flap: rng.range(17, 24), mat });
  }

  // ---- Птицы (силуэты вдалеке) ---------------------------------------------------
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x2b2a26, side: THREE.DoubleSide, transparent: true, opacity: 0.78, fog: true });
  const birdGeo = new THREE.BufferGeometry();
  birdGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.16, -0.62, 0.14, -0.12, -0.2, 0, -0.04,
    0, 0, 0.16, 0.2, 0, -0.04, 0.62, 0.14, -0.12,
  ], 3));
  birdGeo.computeVertexNormals();
  const birds = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(birdGeo, birdMat);
    m.scale.setScalar(0.75 + i * 0.1);
    m.name = 'bird' + i;
    group.add(m);
    birds.push({ m, radius: 10 + i * 2.2, height: 9.5 + i * 1.1, cx: 1.5 - i * 0.6, cz: -2.0 - i, speed: 0.09 + i * 0.016, phase: i * 1.7, dir: i % 2 ? 1 : -1 });
  }

  // ---- Падающие листья ------------------------------------------------------------
  const leafTex = leafTexture();
  const leafGeo = new THREE.PlaneGeometry(0.17, 0.17);
  leafGeo.rotateX(-Math.PI / 2);
  const leafMat = new THREE.MeshBasicMaterial({ map: leafTex, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide, depthWrite: false, color: 0xffffff });
  const LEAF_N = 10;
  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, LEAF_N);
  leafMesh.name = 'fallingLeaves';
  leafMesh.castShadow = false; leafMesh.receiveShadow = false;
  leafMesh.frustumCulled = false;
  const leafData = [];
  for (let i = 0; i < LEAF_N; i++) {
    leafData.push({ x: -10.5 + rng.range(0, 5.0), z: -3 + rng.range(0, 5.5), y0: rng.range(2.8, 6.4), speed: rng.range(0.22, 0.46), phase: rng.range(0, 6.28), drift: rng.range(0.5, 1.5), sway: rng.range(0.4, 1.1), size: rng.range(0.7, 1.25) });
  }
  group.add(leafMesh);
  const dummy = new THREE.Object3D();

  const keys = Object.keys(cur);
  function update(t, dt, state) {
    const want = modeTargets[state.timeMode];
    const a = 1 - Math.exp(-1.6 * dt);
    for (const k of keys) {
      const target = state.raining && k !== 'leaves' ? 0 : want[k];
      cur[k] += (target - cur[k]) * a;
    }
    const { seconds, strength } = rain.material.uniforms;
    const opacity = state.timeMode === 'night' ? 0.21 : 0.38;
    strength.value += ((state.raining ? opacity : 0) - strength.value) * a;
    rain.visible = strength.value > 0.005;
    seconds.value = t;

    // Светлячки.
    fireflies.visible = cur.fly > 0.02;
    flyMat.opacity = cur.fly;
    if (fireflies.visible) {
      for (let i = 0; i < FLY_N; i++) {
        const b = flyBase[i];
        const px = b.x + Math.sin(t * b.s + b.p) * b.a + Math.sin(t * 0.31 + 0.2 + i) * 0.25;
        const py = b.y + Math.sin(t * b.s * 1.3 + i * 1.7) * 0.32;
        const pz = b.z + Math.cos(t * b.s * 0.8 + b.p * 1.3) * b.a;
        flyPos[i * 3] = px; flyPos[i * 3 + 1] = py; flyPos[i * 3 + 2] = pz;
        const glow = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * b.f * 2.2 + b.p * 4), 2.5);
        flyCol[i * 3] = glow; flyCol[i * 3 + 1] = glow * 0.88; flyCol[i * 3 + 2] = glow * 0.5;
      }
      flyGeo.attributes.position.needsUpdate = true;
      flyGeo.attributes.color.needsUpdate = true;
    }

    // Пылинки: медленно вращаем весь рой и слегка дышим.
    dustMat.opacity = cur.dust;
    dust.visible = cur.dust > 0.02;
    if (dust.visible) {
      dust.rotation.y = Math.sin(t * 0.035) * 0.12;
      dust.position.y = Math.sin(t * 0.21) * 0.15;
    }

    // Бабочки.
    for (const b of butterflies) {
      const vis = cur.butterfly > 0.03;
      b.g.visible = vis;
      if (!vis) continue;
      const ph = t * b.speed + b.phase;
      const x = b.cx + Math.sin(ph) * b.ax + Math.sin(ph * 2.3) * 0.35;
      const z = b.cz + Math.cos(ph * 0.82) * b.az;
      const y = b.by + Math.sin(ph * 2.1) * 0.26 + 0.12;
      const nx = b.cx + Math.sin(ph + 0.06) * b.ax + Math.sin((ph + 0.06) * 2.3) * 0.35;
      const nz = b.cz + Math.cos((ph + 0.06) * 0.82) * b.az;
      b.g.position.set(x, y, z);
      b.g.rotation.y = Math.atan2(nx - x, nz - z);
      const flap = 0.28 + 0.72 * Math.abs(Math.sin(t * b.flap + b.phase));
      b.rp.rotation.z = flap;
      b.lp.rotation.z = -flap;
      b.mat.opacity = clamp(cur.butterfly);
    }

    // Птицы.
    for (const b of birds) {
      const vis = cur.birds > 0.05;
      b.m.visible = vis;
      if (!vis) continue;
      const ang = t * b.speed * b.dir + b.phase;
      b.m.position.set(b.cx + Math.cos(ang) * b.radius, b.height + Math.sin(t * 0.37 + b.phase) * 0.55, b.cz + Math.sin(ang) * b.radius * 0.62);
      b.m.rotation.y = -ang * b.dir + (b.dir > 0 ? Math.PI : 0);
      b.m.rotation.z = 0.08 * Math.sin(t * 2.4 + b.phase);
      b.m.scale.y = 0.75 + 0.3 * Math.abs(Math.sin(t * 3.2 + b.phase));
      b.m.scale.x = b.m.scale.z = 0.75 + (b.phase % 1) * 0.3;
      birdMat.opacity = 0.78 * cur.birds;
    }

    // Листья.
    leafMesh.visible = cur.leaves > 0.03;
    if (leafMesh.visible) {
      for (let i = 0; i < LEAF_N; i++) {
        const d = leafData[i];
        const cyc = ((t * d.speed + d.phase) % 1 + 1) % 1;
        const y = lerp(0.12, d.y0, 1 - cyc);
        const x = d.x + Math.sin(t * 0.7 + d.phase) * d.sway + cyc * d.drift * 2.1;
        const z = d.z + Math.cos(t * 0.5 + d.phase) * d.sway * 0.7;
        dummy.position.set(x, y, z);
        dummy.rotation.set(Math.sin(t * 1.6 + d.phase) * 0.9 + cyc * 4.2, t * 0.7 + d.phase, Math.cos(t * 1.2 + d.phase) * 0.8);
        dummy.scale.setScalar(d.size * (cyc > 0.92 ? (1 - cyc) / 0.08 : Math.min(1, cyc / 0.08 + 0.2)));
        dummy.updateMatrix();
        leafMesh.setMatrixAt(i, dummy.matrix);
      }
      leafMesh.instanceMatrix.needsUpdate = true;
    }
  }

  return { group, update, get fireflies() { return cur.fly; }, get butterflies() { return cur.butterfly; } };
}
