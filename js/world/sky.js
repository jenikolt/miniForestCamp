// miniForestCamp · js/world/sky.js
// Небо, свет и три настроения вечера: день, закат, ночь.
// Один ключевой DirectionalLight с тенями; остальное — заполняющий свет и эмиссия.
import * as THREE from 'three';
import { TAU, damp, canvasTexture, makeRng } from '../core/kit.js';

const MODES = {
  day: {
    top: 0x2f6e9d, mid: 0x7baecb, horizon: 0xdbe7dc, glow: 0xfff1cc, cloud: 0xffffff,
    cloudAmount: 0.62, sunGlow: 0.42, skySunDir: [-0.58, 0.52, -0.42],
    keyColor: 0xfff1d2, keyIntensity: 3.65, keyDir: [-0.58, 0.62, 0.52],
    hemiSky: 0xd1e7ff, hemiGround: 0x857b5a, hemiIntensity: 1.12,
    fillColor: 0xa7c8dd, fillIntensity: 0.34,
    fog: 0xc7dcd9, fogDensity: 0.0058, exposure: 1.0,
    stars: 0, moon: 0, fireflies: 0, env: 0.65, sunDisc: 1.0, cloudShadow: 0.9,
    backFar: 0x84a4ab, backMid: 0x638d87, backTrees: 0x36594b,
    rainSky: 0x829eaa, rainFog: 0xabbfc2,
  },
  sunset: {
    top: 0x294b66, mid: 0x6984a0, horizon: 0xefad72, glow: 0xffbe76, cloud: 0xffd9ba,
    cloudAmount: 0.62, sunGlow: 0.98, skySunDir: [-0.874, 0.026, -0.485],
    keyColor: 0xffc98a, keyIntensity: 3.3, keyDir: [-0.62, 0.52, 0.56],
    hemiSky: 0xb7d2e8, hemiGround: 0x6f5038, hemiIntensity: 0.94,
    fillColor: 0x9bb5dd, fillIntensity: 0.36,
    fog: 0xcdb08a, fogDensity: 0.0083, exposure: 1.1,
    stars: 0.08, moon: 0.22, fireflies: 0.45, env: 0.54, sunDisc: 1.15, cloudShadow: 0.85,
    backFar: 0x998e84, backMid: 0x617970, backTrees: 0x345348,
    rainSky: 0x667d94, rainFog: 0x9ca5ab,
  },
  night: {
    top: 0x071827, mid: 0x12334a, horizon: 0x304c67, glow: 0xb2c9e8, cloud: 0x819ab2,
    cloudAmount: 0.4, sunGlow: 0.12, skySunDir: [-0.85, -0.2, -0.25],
    keyColor: 0xa9c4f4, keyIntensity: 1.55, keyDir: [-0.5, 0.62, 0.5],
    hemiSky: 0x3a5b83, hemiGround: 0x27261f, hemiIntensity: 1.08,
    fillColor: 0x748fca, fillIntensity: 0.32,
    fog: 0x1b2f3d, fogDensity: 0.0088, exposure: 1.32,
    stars: 1, moon: 1, fireflies: 1, env: 0.33, sunDisc: 0.15, cloudShadow: 0.35,
    backFar: 0x2a4664, backMid: 0x193449, backTrees: 0x11283a,
    rainSky: 0x132339, rainFog: 0x263948,
  },
};

const SKY_VERT = [
  'varying vec3 vDir;',
  'void main() {',
  '  vec4 wp = modelMatrix * vec4(position, 1.0);',
  '  vDir = wp.xyz - cameraPosition;',
  '  gl_Position = projectionMatrix * viewMatrix * wp;',
  '}',
].join('\n');

// Билинейный шум с периодом 128: одна таблица для облаков и плывущего над лесом тумана.
function makeWeatherNoise() {
  const rng = makeRng(3701);
  const bytes = new Uint8Array(128 * 128);
  for (let i = 0; i < bytes.length; i++) bytes[i] = rng.int(0, 255);
  const tex = new THREE.DataTexture(bytes, 128, 128, THREE.RedFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const SKY_FRAG = [
  'varying vec3 vDir;',
  'uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uGlow; uniform vec3 uCloud;',
  'uniform vec3 uSunDir; uniform float uSunGlow; uniform float uSunDisc; uniform float uCloudAmount; uniform float uTime;',
  'uniform float uMoonOpacity; uniform vec3 uMoonDir;',
  'uniform sampler2D uNoise; uniform float uRain; uniform vec3 uBackTrees;',
  'float fbm(vec2 p) {',
  '  return texture2D(uNoise, p / 128.0).r * 0.56',
  '       + texture2D(uNoise, p / 64.0 + 0.37).r * 0.29',
  '       + texture2D(uNoise, p / 32.0 + 0.63).r * 0.15;',
  '}',
  'void main() {',
  '  vec3 d = normalize(vDir);',
  '  float h = d.y;',
  '  vec3 col = mix(uHorizon, uMid, smoothstep(-0.025, 0.14, h));',
  '  col = mix(col, uTop, smoothstep(0.11, 0.42, h));',
  '  // Тёплое свечение у горизонта (направление солнца/зари).',
  '  vec3 sd = normalize(uSunDir);',
  '  float sdot = max(dot(d, sd), 0.0);',
  '  float band = exp(-abs(h - 0.06) * 7.0);',
  '  col += uGlow * (band * pow(sdot, 2.2) * 0.24 + pow(sdot, 14.0) * 0.28) * uSunGlow;',
  '  col += uGlow * pow(sdot, 220.0) * uSunDisc * 2.6;',
  '  // Высокие перистые облака: проекция направления на плоскость.',
  '  if (h > -0.02) {',
  '    vec2 p = d.xz / (h + 0.24);',
  '    float n = fbm(p * vec2(2.1, 3.1) + vec2(uTime * 0.045, 0.0));',
  '    float n2 = fbm(p * vec2(5.2, 6.6) + vec2(uTime * 0.08, 1.7));',
  '    float cl = smoothstep(0.42, 0.84, n * 0.76 + n2 * 0.24 + 0.15 * uRain);',
  '    cl *= smoothstep(-0.02, 0.08, h) * (1.0 - smoothstep(0.55, 0.95, h));',
  '    col = mix(col, uCloud, cl * uCloudAmount);',
  '    // тёплый подбой облаков со стороны зари',
  '    col += uGlow * cl * pow(sdot, 2.0) * 0.3 * uSunGlow;',
  '  }',
  '  // Луна: мягкий диск с кратерами (только ночью).',
  '  if (uMoonOpacity > 0.001) {',
  '    float mdot = max(dot(d, uMoonDir), 0.0);',
  '    float halo = pow(mdot, 760.0) * 0.4 + pow(mdot, 85.0) * 0.12;',
  '    col += vec3(0.57, 0.71, 1.0) * halo * uMoonOpacity;',
  '    if (mdot > 0.9997) {',
  '      vec3 east = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)));',
  '      vec2 uv = vec2(dot(d, east), dot(d, cross(uMoonDir, east))) / 0.021;',
  '      float disc = 1.0 - smoothstep(0.95, 1.02, length(uv));',
  '      vec3 moon = mix(vec3(0.56, 0.68, 0.82), vec3(1.45, 1.36, 1.09), smoothstep(0.32, 0.65, fbm(uv * 4.1)));',
  '      col = mix(col, moon, disc * uMoonOpacity);',
  '    }',
  '  }',
  '  col = mix(uBackTrees * 0.31, col, smoothstep(-0.5, -0.14, h));',
  '  gl_FragColor = vec4(col, 1.0);',
  '  #include <tonemapping_fragment>',
  '  #include <colorspace_fragment>',
  '}',
].join('\n');

function makeStarfield(tex) {
  const rng = (() => { let s = 1907; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; })();
  const N = 460;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const az = rng() * Math.PI * 2;
    const el = i < 120 ? -0.115 + rng() * 0.135 : (i < 260 ? rng() * 0.085 + 0.012 : Math.pow(rng(), 0.7) * 0.86 + 0.025);
    const r = 150;
    pos[i * 3] = Math.cos(az) * Math.cos(el) * r;
    pos[i * 3 + 1] = Math.sin(el) * r;
    pos[i * 3 + 2] = Math.sin(az) * Math.cos(el) * r;
    const b = 0.45 + rng() * 0.55;
    const warm = rng() > 0.72;
    col[i * 3] = b * (warm ? 1.0 : 0.83);
    col[i * 3 + 1] = b * 0.9;
    col[i * 3 + 2] = b * (warm ? 0.72 : 1.0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    map: tex, size: 1.35, sizeAttenuation: true, vertexColors: true,
    transparent: true, opacity: 0, depthWrite: false, depthTest: true,
    blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.name = 'stars';
  pts.frustumCulled = false;
  pts.renderOrder = -90;
  return pts;
}

function makeEnvCanvas(mode) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  const p = MODES[mode];
  const topC = '#' + new THREE.Color(p.top).getHexString();
  const midC = '#' + new THREE.Color(p.mid).getHexString();
  const horC = '#' + new THREE.Color(p.horizon).getHexString();
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, topC); grd.addColorStop(0.42, midC); grd.addColorStop(0.5, horC);
  grd.addColorStop(0.56, '#5a4a34'); grd.addColorStop(0.72, '#3b3428'); grd.addColorStop(1, '#171a14');
  g.fillStyle = grd; g.fillRect(0, 0, 512, 256);
  // Солнечное/лунное пятно.
  const sunX = mode === 'night' ? 350 : 84;
  const sunY = mode === 'night' ? 86 : 122;
  const rg = g.createRadialGradient(sunX, sunY, 2, sunX, sunY, 70);
  rg.addColorStop(0, mode === 'night' ? 'rgba(190,210,255,1)' : 'rgba(255,228,168,1)');
  rg.addColorStop(0.2, mode === 'night' ? 'rgba(140,170,230,.55)' : 'rgba(255,190,110,.6)');
  rg.addColorStop(1, 'rgba(255,170,90,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 512, 256);
  // Тёмная полоса леса по горизонту.
  g.fillStyle = mode === 'night' ? 'rgba(7,15,17,.85)' : 'rgba(38,44,30,.7)';
  g.beginPath(); g.moveTo(0, 140);
  for (let x = 0; x <= 512; x += 8) g.lineTo(x, 132 + Math.sin(x * 0.09) * 8 + Math.sin(x * 0.031) * 12);
  g.lineTo(512, 256); g.lineTo(0, 256); g.closePath(); g.fill();
  return c;
}

// Четыре перекрывающихся ряда на одной бесшовной маске. Под деревьями в том же
// контуре остаётся сплошной склон; яркость задаёт глубину и просветы в кронах.
function paintForest(g, width, height) {
  const rng = makeRng(6137);
  const W = 2048, H = 512;
  g.scale(width / W, height / H);
  for (let row = 0; row < 4; row++) {
    const depth = 178 + row * 111;
    const floor = 197 - row * 39;
    const slope = x => depth + 18 * Math.sin(TAU * x / W * 3 + row * 2.4)
      + 8 * Math.cos(TAU * x / W * 7 - row);
    g.fillStyle = `rgb(${floor},0,0)`;
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) {
      const scrub = 4 * Math.sin(TAU * x / W * 61) + 2 * Math.sin(TAU * x / W * 139);
      g.lineTo(x, slope(x) - 17 + scrub);
    }
    g.lineTo(W, H);
    g.fill();
    for (let x = 0; x < W; x += rng.range(10, 25)) {
      const y = slope(x) + 10;
      const h = rng.range(68, 150) * (1 + row * 0.074);
      const r = h * rng.range(0.19, 0.29);
      const tone = Math.round(floor + rng.range(-32, 19));
      g.fillStyle = `rgb(${tone},0,0)`;
      const crown = new Path2D();
      if (rng.chance(0.22)) {
        // Рваные шапки лиственных деревьев среди пихт.
        crown.ellipse(0, -h * 0.51, r * 1.1, h * 0.26, 0, 0, TAU);
        for (let k = 0; k < 11; k++) {
          const cx = rng.jitter(r * 0.94), cy = -h * rng.range(0.35, 0.67);
          const size = rng.range(0.42, 0.91) * r;
          crown.moveTo(cx + size, cy);
          crown.arc(cx, cy, size, 0, TAU);
        }
      } else {
        const lean = rng.jitter(r * 0.26);
        for (const side of [-1, 1]) {
          crown.moveTo(lean, -h);
          for (let j = 1; j <= 9; j++) {
            const t = j / 9;
            const span = side * r * (0.21 + t * 0.79) * rng.range(0.75, 1.15);
            const cx = lean * (1 - t), cy = h * (t * 0.87 - 1);
            crown.lineTo(cx + span * 0.66, cy - h * 0.032);
            crown.lineTo(cx + span, cy + rng.jitter(0.022) * h);
            crown.lineTo(cx + span * 0.37, cy - h * 0.026);
          }
          crown.lineTo(0, -h * 0.16);
          crown.closePath();
        }
      }
      // Копируем только выступающие за шов кроны, не меняя последовательность ГПСЧ.
      g.save();
      g.translate(x, y);
      g.fillRect(-h * 0.016, -h * 0.58, h * 0.032, h * 0.59);
      g.fill(crown);
      if (x < 2 * r || x > W - 2 * r) {
        g.translate(x < W / 2 ? W : -W, 0);
        g.fillRect(-h * 0.016, -h * 0.58, h * 0.032, h * 0.59);
        g.fill(crown);
      }
      g.restore();
    }
  }
}

const RIDGE_VERT = `
  attribute float layer;
  uniform vec3 uBackFar, uBackMid, uBackTrees;
  varying vec2 vUv, vWind;
  varying vec3 vColor;
  varying float vLayer;

  void main() {
    vLayer = layer;
    vColor = layer < 0.5 ? uBackTrees : (layer < 1.5 ? uBackMid : uBackFar);
    vUv = uv;
    vWind = vec2(uv.x, position.y * 0.005 + layer * 0.27);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RIDGE_FRAG = `
  uniform sampler2D uForest, uNoise;
  uniform vec3 uFog, uBackTrees;
  uniform float uTime, uRain;
  varying vec2 vUv, vWind;
  varying vec3 vColor;
  varying float vLayer;

  void main() {
    vec4 trees = texture2D(uForest, vUv);
    if (trees.a < 0.42) discard;
    float shade = mix(0.64, 0.22 + trees.r * 1.21, smoothstep(0.0, 0.13, vUv.y));
    vec3 col = vColor * mix(shade, 1.0, vLayer * 0.34);

    // Два потока дымки на разной высоте. Координаты привязаны к миру, не к камере.
    vec2 wind = vec2(vWind.x * 0.25 + uTime * 0.003, vWind.y * 1.37);
    float wisp = texture2D(uNoise, wind * 3.0 - vec2(uTime * 0.004, 0.0)).r;
    wind += 0.004 * wisp;
    float mist = texture2D(uNoise, wind).r * 0.64
               + texture2D(uNoise, wind * 2.0 - vec2(uTime * 0.002, 0.0)).r * 0.36;
    float bank = smoothstep(-0.15, 0.33, vUv.y) * (1.0 - smoothstep(0.52, 1.0, vUv.y));
    float haze = (0.017 + 0.08 * smoothstep(0.23, 0.84, mist)) * bank;
    col = mix(col, uFog, haze + uRain * (0.075 + 0.04 * vLayer));
    col = mix(uBackTrees * 0.31, col, smoothstep(-0.67, 0.24, vUv.y + vLayer * 2.0));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Кольца идут от ближнего к дальнему, закрывают низ купола и рисуются одним мешем.
// Периодические гармоники и целые повторы маски замыкают каждый из трёх планов.
function buildBackdrop(uniforms, mobile) {
  const w = mobile ? 1024 : 2048;
  const mask = canvasTexture(w, w / 4, paintForest, { srgb: false, anisotropy: 1 });
  mask.wrapT = THREE.ClampToEdgeWrapping;
  const pos = [], uv = [], layers = [], idx = [];
  const segments = 256;
  const bands = [
    // радиус, отметка верхней границы, высота леса, повторы, фаза
    [49, 1.4, 22, 4, 1.7],
    [68, 6.8, 15, 8, 4.3],
    [92, 11.5, 11, 16, 0.4],
  ];
  for (let layer = 0; layer < bands.length; layer++) {
    const [r, level, height, repeats, phase] = bands[layer];
    for (let i = 0; i <= segments; i++) {
      const angle = TAU * (i % segments) / segments;
      const a = angle - 3.75;
      const crest = level - 2.2 * Math.cos(3 * a + phase) + 1.6 * Math.sin(6 * a - phase)
        + 0.68 * Math.sin(11 * a + phase) + 0.34 * Math.cos(23 * a + phase);
      const u = i * repeats / segments + phase;
      const x = Math.sin(angle) * r, z = Math.cos(angle) * r;
      const base = layers.length;
      pos.push(x, -94, z, x, crest - height, z, x, crest, z);
      uv.push(u, (-94 - crest) / height + 1, u, 0, u, 1);
      layers.push(layer, layer, layer);
      if (i < segments) {
        for (let k = base; k < base + 2; k++) idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('layer', new THREE.Float32BufferAttribute(layers, 1));
  geo.setIndex(idx);
  const material = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uForest: { value: mask } },
    vertexShader: RIDGE_VERT, fragmentShader: RIDGE_FRAG,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'backdrop';
  mesh.renderOrder = 20;
  return mesh;
}

export function buildSky(ctx) {
  const { scene, renderer, tex } = ctx;
  const group = new THREE.Group(); group.name = 'sky';

  // ---- Купол неба ---------------------------------------------------------------
  const uniforms = {
    uTop: { value: new THREE.Color(MODES.sunset.top) },
    uMid: { value: new THREE.Color(MODES.sunset.mid) },
    uHorizon: { value: new THREE.Color(MODES.sunset.horizon) },
    uGlow: { value: new THREE.Color(MODES.sunset.glow) },
    uCloud: { value: new THREE.Color(MODES.sunset.cloud) },
    uSunDir: { value: new THREE.Vector3(...MODES.sunset.skySunDir).normalize() },
    uMoonDir: { value: new THREE.Vector3(-0.57, 0.012, -0.82).normalize() },
    uFog: { value: new THREE.Color() },
    uBackFar: { value: new THREE.Color() },
    uBackMid: { value: new THREE.Color() },
    uBackTrees: { value: new THREE.Color() },
    uNoise: { value: makeWeatherNoise() },
    uRain: { value: ctx.state?.raining ? 1 : 0 },
    uSunGlow: { value: MODES.sunset.sunGlow },
    uSunDisc: { value: MODES.sunset.sunDisc },
    uCloudAmount: { value: MODES.sunset.cloudAmount },
    uMoonOpacity: { value: 0 },
    uTime: { value: 0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
    side: THREE.BackSide, depthWrite: false, depthTest: true,
    fog: false, toneMapped: true,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(150, 48, 24), skyMat);
  dome.name = 'skyDome';
  dome.frustumCulled = false;
  dome.renderOrder = 21;
  group.add(dome);

  // ---- Звёзды -------------------------------------------------------------------
  const stars = makeStarfield(tex.spark);
  group.add(stars);

  group.add(buildBackdrop(uniforms, ctx.quality?.isMobile || ctx.quality?.level === 'low'));

  // ---- Свет ---------------------------------------------------------------------
  const key = new THREE.DirectionalLight(MODES.sunset.keyColor, MODES.sunset.keyIntensity);
  key.name = 'keySun';
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 4;
  key.shadow.camera.far = 75;
  key.shadow.camera.left = -19;
  key.shadow.camera.right = 19;
  key.shadow.camera.top = 18;
  key.shadow.camera.bottom = -16;
  key.shadow.bias = -0.00035;
  key.shadow.normalBias = 0.035;
  key.shadow.radius = 2.2;
  key.target.position.set(0, 0.4, -0.4);
  group.add(key, key.target);

  const hemi = new THREE.HemisphereLight(MODES.sunset.hemiSky, MODES.sunset.hemiGround, MODES.sunset.hemiIntensity);
  hemi.name = 'skyFill';
  group.add(hemi);

  const fill = new THREE.DirectionalLight(MODES.sunset.fillColor, MODES.sunset.fillIntensity);
  fill.name = 'backFill';
  fill.position.set(14, 9, -15);
  fill.target.position.set(0, 1, 0);
  group.add(fill, fill.target);

  // ---- Окружение (PMREM) --------------------------------------------------------
  let pmrem = null;
  const envCache = {};
  function getEnv(mode) {
    if (envCache[mode]) return envCache[mode];
    try {
      if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
      const eq = new THREE.CanvasTexture(makeEnvCanvas(mode));
      eq.mapping = THREE.EquirectangularReflectionMapping;
      eq.colorSpace = THREE.SRGBColorSpace;
      eq.needsUpdate = true;
      const rt = pmrem.fromEquirectangular(eq);
      eq.dispose();
      envCache[mode] = rt.texture;
      return rt.texture;
    } catch (e) {
      return null;
    }
  }

  // ---- Текущее состояние (для плавного перехода) --------------------------------
  const cur = {
    top: new THREE.Color(), mid: new THREE.Color(), horizon: new THREE.Color(), glow: new THREE.Color(),
    rainSky: new THREE.Color(), rainFog: new THREE.Color(),
    cloud: new THREE.Color(), key: new THREE.Color(), hemiSky: new THREE.Color(), hemiGround: new THREE.Color(),
    fill: new THREE.Color(), fog: new THREE.Color(), backFar: new THREE.Color(), backMid: new THREE.Color(), backTrees: new THREE.Color(), skySunDir: new THREE.Vector3(),
    keyIntensity: 3, hemiIntensity: 1, fillIntensity: 0.3, fogDensity: 0.008, exposure: 1,
    stars: 0, moon: 0, fireflies: 0, env: 0.5, sunGlow: 1, cloudAmount: 0.5, sunDisc: 1,
  };
  const colors = ['top', 'mid', 'horizon', 'glow', 'cloud', 'rainSky', 'rainFog', 'key', 'hemiSky', 'hemiGround', 'fill', 'fog', 'backFar', 'backMid', 'backTrees'];
  const scalars = ['keyIntensity', 'hemiIntensity', 'fillIntensity', 'fogDensity', 'exposure', 'stars', 'moon', 'fireflies', 'env', 'sunGlow', 'cloudAmount', 'sunDisc'];
  const target = { ...cur, skySunDir: new THREE.Vector3() };
  for (const k of colors) target[k] = new THREE.Color();
  let mode = 'sunset';

  scene.background = new THREE.Color(MODES.sunset.horizon);
  scene.fog = new THREE.FogExp2(MODES.sunset.fog, MODES.sunset.fogDensity);

  function readTargets(name) {
    const p = MODES[name] || MODES.sunset;
    target.top.set(p.top); target.mid.set(p.mid); target.horizon.set(p.horizon); target.glow.set(p.glow); target.cloud.set(p.cloud);
    target.rainSky.set(p.rainSky); target.rainFog.set(p.rainFog);
    target.key.set(p.keyColor); target.hemiSky.set(p.hemiSky); target.hemiGround.set(p.hemiGround); target.fill.set(p.fillColor);
    target.fog.set(p.fog); target.backFar.set(p.backFar); target.backMid.set(p.backMid); target.backTrees.set(p.backTrees); target.skySunDir.set(...p.skySunDir).normalize();
    target.keyIntensity = p.keyIntensity; target.hemiIntensity = p.hemiIntensity; target.fillIntensity = p.fillIntensity;
    target.fogDensity = p.fogDensity; target.exposure = p.exposure; target.stars = p.stars; target.moon = p.moon;
    target.fireflies = p.fireflies; target.env = p.env; target.sunGlow = p.sunGlow; target.cloudAmount = p.cloudAmount;
    target.sunDisc = p.sunDisc;
  }

  const _kd = new THREE.Vector3();
  function copyTargetToCurrent() {
    for (const k of colors) cur[k].copy(target[k]);
    cur.skySunDir.copy(target.skySunDir);
    for (const k of scalars) cur[k] = target[k];
    applyCurrent();
  }

  function applyCurrent() {
    const rain = uniforms.uRain.value;
    uniforms.uTop.value.copy(cur.top).lerp(cur.rainSky, rain * 0.67);
    uniforms.uMid.value.copy(cur.mid).lerp(cur.rainSky, rain * 0.85);
    uniforms.uHorizon.value.copy(cur.horizon).lerp(cur.rainFog, rain * 0.85);
    uniforms.uGlow.value.copy(cur.glow);
    uniforms.uCloud.value.copy(cur.cloud).lerp(cur.rainSky, rain * 0.83);
    uniforms.uSunDir.value.copy(cur.skySunDir);
    uniforms.uSunGlow.value = cur.sunGlow * (1 - rain * 0.86);
    uniforms.uCloudAmount.value = cur.cloudAmount + 0.26 * rain;
    uniforms.uSunDisc.value = cur.sunDisc * (1 - rain * 0.98);
    uniforms.uMoonOpacity.value = cur.moon * (1 - rain * 0.99);
    key.color.copy(cur.key);
    key.intensity = cur.keyIntensity * (1 - rain * 0.43);
    _kd.set(...MODES[mode].keyDir).normalize();
    key.position.copy(_kd).multiplyScalar(32);
    hemi.color.copy(cur.hemiSky);
    hemi.groundColor.copy(cur.hemiGround);
    hemi.intensity = cur.hemiIntensity;
    fill.color.copy(cur.fill);
    fill.intensity = cur.fillIntensity;
    uniforms.uBackFar.value.copy(cur.backFar).lerp(cur.rainSky, rain * 0.55);
    uniforms.uBackMid.value.copy(cur.backMid).lerp(cur.rainSky, rain * 0.34);
    uniforms.uBackTrees.value.copy(cur.backTrees).lerp(cur.rainSky, rain * 0.1);
    scene.fog.color.copy(cur.fog).lerp(cur.rainFog, rain);
    uniforms.uFog.value.copy(scene.fog.color).lerp(uniforms.uHorizon.value, cur.stars * 0.68);
    scene.fog.density = cur.fogDensity + rain * 0.0047;
    if (scene.background && scene.background.isColor) scene.background.copy(uniforms.uHorizon.value);
    scene.environmentIntensity = cur.env;
    renderer.toneMappingExposure = cur.exposure;
    stars.material.opacity = cur.stars * (1 - rain * 0.98);
    stars.visible = stars.material.opacity > 0.01;
  }

  function setTimeMode(name, immediate = false) {
    if (!MODES[name]) name = 'sunset';
    mode = name;
    readTargets(name);
    const env = getEnv(name);
    if (env) scene.environment = env;
    if (immediate) copyTargetToCurrent();
  }

  setTimeMode('sunset', true);

  let lastMode = 'sunset';
  function update(t, dt, state) {
    if (state && state.timeMode && state.timeMode !== lastMode) {
      lastMode = state.timeMode;
      setTimeMode(state.timeMode, false);
    }
    uniforms.uTime.value = t;
    uniforms.uRain.value = damp(uniforms.uRain.value, state?.raining ? 1 : 0, 1.7, dt);
    const a = 1 - Math.exp(-2.1 * Math.min(dt, 0.05));
    for (const k of colors) cur[k].lerp(target[k], a);
    cur.skySunDir.lerp(target.skySunDir, a).normalize();
    for (const k of scalars) cur[k] += (target[k] - cur[k]) * a;
    applyCurrent();
  }

  return {
    group, update,
    api: {
      setTimeMode(name, immediate = false) {
        lastMode = name;
        if (ctx.state) ctx.state.timeMode = name;
        setTimeMode(name, immediate);
      },
      getTimeMode() { return mode; },
      get fireflies() { return cur.fireflies; },
      get stars() { return stars.material.opacity; },
    },
    lights: { key, hemi, fill },
  };
}
