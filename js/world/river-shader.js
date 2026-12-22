// miniForestCamp · js/world/river-shader.js
// GLSL, палитра по времени суток и фабрика ShaderMaterial для воды (river.js).
// Вода считается в линейном HDR: тонмаппинг и colorspace — в конце фрагмента,
// fog-чанки three — в конце (fog: true). Сэмпл tReflect линеен (RT без тонмаппинга).
// Вода: глубина/отмели, пена у берега, френель, 5 бегущих волн, круги splash(),
// спекуляр + искры ряби. Uniform uTexMatrix — проективная uv-матрица отражения.
import * as THREE from 'three';

// Палитра воды по времени суток. Цвета заданы в sRGB; Color.setHex переведёт их
// в линейное рабочее пространство, в котором считает шейдер (ACES — уже на выходе).
export const WATER_MODES = {
  day: {
    deep: 0x0a3838, shallow: 0x3e836d, foam: 0xe9f3e2, sun: 0xfff4dc,
    ambient: 0x93b8b0, skyLow: 0xc4dcd8, skyHigh: 0x6c9ec4,
    glint: 0.18, foamAmt: 0.5, reflectBias: 0.125,
  },
  sunset: {
    deep: 0x082f31, shallow: 0x3b7862, foam: 0xffe6c2, sun: 0xffb26a,
    ambient: 0x9a977a, skyLow: 0xf1bd83, skyHigh: 0x5f7896,
    glint: 0.75, foamAmt: 0.55, reflectBias: 0.16,
  },
  night: {
    deep: 0x05161c, shallow: 0x123236, foam: 0x93aeb6, sun: 0x9db7e0,
    ambient: 0x354e5c, skyLow: 0x1b2b3b, skyHigh: 0x07101c,
    glint: 0.3, foamAmt: 0.35, reflectBias: 0.12,
  },
};
// ---- GLSL -------------------------------------------------------------------

const VERT = `
uniform mat4 uTexMatrix;
attribute float aDepth;

varying vec3 vWorld;
varying float vDepth;
varying vec4 vRefl;

#include <fog_pars_vertex>

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vDepth = aDepth;
  vRefl = uTexMatrix * world;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG = `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uFoam;
uniform vec3 uAmbient;
uniform vec3 uSkyLow;
uniform vec3 uSkyHigh;
uniform sampler2D tReflect;
uniform float uHasReflect;
uniform float uDistort;
uniform float uGlint;
uniform float uFoamAmt;
uniform float uReflectBias;
uniform vec4 uSplash[8];

varying vec3 vWorld;
varying float vDepth;
varying vec4 vRefl;

#include <common>
#include <fog_pars_fragment>

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm3(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(11.7, 5.3);
    a *= 0.5;
  }
  return s / 0.875;
}

// Сумма бегущих волн. Возвращает градиент высоты по (x,z), посчитанный
// аналитически (наклон = -grad), без конечных разностей и без текстур.
vec2 waveGrad(vec2 q, float t, float lod) {
  vec2 g = vec2(0.0);
  vec2 d;
  float ph;

  d = vec2(-0.300, 0.954); ph = dot(d, q) * 3.35 + t * 0.65;        g += d * 0.030 * cos(ph);
  d = vec2(0.968, 0.251);  ph = dot(d, q) * 6.10 + t * 1.35 + 1.7;  g += d * 0.032 * cos(ph);
  d = vec2(-0.771, 0.637); ph = dot(d, q) * 11.2 - t * 2.05 + 4.1;  g += d * 0.018 * cos(ph);
  d = vec2(0.285, 0.958);  ph = dot(d, q) * 18.4 + t * 2.85 + 2.2;  g += d * 0.008 * lod * lod * cos(ph);
  d = vec2(0.861, -0.508); ph = dot(d, q) * 31.0 - t * 4.10 + 0.6;  g += d * 0.003 * lod * lod * cos(ph);

  // Вдали мелкая рябь гаснет быстро (lod^2 у коротких волн) — обзор спокойный.
  g *= mix(0.55, 1.0, lod);
  return g;
}

void main() {
  vec2 p = vWorld.xz;
  float t = uTime;
  float depth = clamp(vDepth, 0.0, 1.3);
  float camDist = length(cameraPosition - vWorld);
  float lod = 1.0 - smoothstep(11.0, 30.0, camDist);

  // Течение: сносит рябь и пену вдоль русла (по касательной к centerX(z)).
  vec2 flow = normalize(vec2(-0.38 - 0.016 * vWorld.z, 1.0));
  vec2 q = p - flow * (0.36 * t);

  vec2 g = waveGrad(q, t, lod);

  // --- Круги от splash(x, z, strength): до 8 активных очагов -----------------
  vec2 gs = vec2(0.0);
  float ringFoam = 0.0;
  float ringGlow = 0.0;
  for (int i = 0; i < 8; i++) {
    vec4 sp = uSplash[i];
    float age = t - sp.z;
    if (sp.w > 0.001 && age > 0.0 && age < 3.2) {
      vec2 dv = p - sp.xy;
      float r = sqrt(dot(dv, dv)) + 0.0001;
      vec2 dir = dv / r;
      float w = 0.075 + age * 0.095;
      float x = (r - (0.04 + age * 0.56)) / w;
      float env = exp(-x * x) * exp(-age * 0.95) * sp.w;
      float cs = cos(x * 5.0);
      float sn = sin(x * 5.0);
      // d/dr от env(x)*cos(5x) — даёт нормальную волну-кольцо.
      gs += dir * (env * (-2.0 * x * cs - 5.0 * sn) * 0.0115 / w);
      ringFoam += max(cs, 0.0) * env;
      // Второе, внутреннее кольцо — быстро гаснет.
      float x2 = (r - (0.025 + age * 0.30)) / (w * 0.62);
      float env2 = exp(-x2 * x2) * exp(-age * 1.25) * sp.w;
      ringFoam += max(cos(x2 * 5.0), 0.0) * env2 * 0.5;
      // Короткая вспышка в центре в момент всплеска.
      ringGlow += exp(-r * r / (0.02 + age * 0.16)) * exp(-age * 2.3) * sp.w;
    }
  }
  g += gs;

  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 V = normalize(cameraPosition - vWorld);
  // Для френеля нормаль чуть сглажена: рябь модулирует отражение мягче, без «полос».
  float ndv = clamp(dot(normalize(mix(N, vec3(0.0, 1.0, 0.0), 0.45)), V), 0.0, 1.0);

  // Френель с художественной добавкой: отражение читается и с обзорной камеры.
  float fres = clamp(uReflectBias + 1.30 * pow(1.0 - ndv, 3.3), 0.0, 0.94);

  vec3 R = reflect(-V, N);
  vec3 sky = mix(uSkyLow, uSkyHigh, clamp(R.y * 1.7 + 0.1, 0.0, 1.0));
  vec3 refl = sky;
  if (uHasReflect > 0.5) {
    vec2 ruv = vRefl.xy / max(vRefl.w, 0.0001);
    ruv += g * uDistort;
    ruv += vec2(sin(t * 0.55 + vWorld.z * 1.3), cos(t * 0.47 + vWorld.x * 1.1)) * 0.0012;
    vec3 r0 = texture2D(tReflect, clamp(ruv, vec2(0.002), vec2(0.998))).rgb;
    vec3 r1 = texture2D(tReflect, clamp(ruv + vec2(g.x, g.y) * 0.075 + vec2(0.0, 0.006), vec2(0.002), vec2(0.998))).rgb;
    refl = mix(r0, r1, 0.42);
  }

  // --- Цвет воды: глубина, отмели, лёгкие каустики ---------------------------
  float deepMix = smoothstep(0.03, 0.62, depth);
  vec3 base = mix(uShallow, uDeep, deepMix);
  float ca = vnoise(q * 5.2 + g * 4.0 + vec2(t * 0.25, -t * 0.18));
  base += uShallow * (ca - 0.35) * (1.0 - deepMix) * 0.45;

  // --- Пена у берега и светлые плёнки на течении ----------------------------
  // Пена — только тонкая прерывистая кромка у самого берега (плюс круги splash()).
  float fn = fbm3(q * 3.4 + vec2(0.0, 2.3));
  float shore = 1.0 - smoothstep(0.0, 0.10, depth);
  float edgeFoam = shore * smoothstep(0.42, 0.82, fn + shore * 0.34);
  edgeFoam *= 0.62 + 0.38 * sin(q.y * 3.1 - t * 1.35 + fn * 3.0);
  float foam = clamp(edgeFoam * uFoamAmt + ringFoam * 0.9 + ringGlow * 0.4, 0.0, 1.0);

  vec3 col = mix(base, refl, fres);
  col = mix(col, uFoam, foam * 0.82);

  // --- Солнечные блики: только компактно в сторону видимого солнца (R ~ L) --------
  vec3 L = normalize(uSunDir);
  vec3 H = normalize(L + V);
  float nh = max(dot(N, H), 0.0);
  float narrow = pow(nh, 190.0);
  float wide = pow(nh, 7.0);
  float sunPath = smoothstep(0.78, 0.98, dot(R, L));
  float tw = 0.5 + 0.5 * smoothstep(0.45, 0.85, vnoise(p * 6.5 + vec2(t * 0.8, -t * 0.65)));
  vec3 spec = uSunColor * (narrow * 1.6 * tw + wide * 0.09) * uGlint * (0.06 + 0.94 * sunPath);

  // Искры ряби: гладкая интерференция косинусов с noise-варпом; только на солнечной дорожке.
  vec2 qw = p + (vec2(vnoise(p * 2.3 + vec2(t * 0.21, 0.0)), vnoise(p * 2.3 + vec2(5.2, -t * 0.17))) - 0.5) * 0.50;
  float c1 = cos(dot(qw, vec2(21.0, 13.0)) + t * 4.4);
  float c2 = cos(dot(qw, vec2(-13.0, 27.0)) - t * 5.2 + 2.1);
  float c3 = cos(dot(qw, vec2(9.0, -31.0)) + t * 6.1 + 0.7);
  float spark = pow(max(0.0, c1 * c2) * (0.55 + 0.45 * c3), 14.0);
  float glitEnv = 0.30 + 0.70 * smoothstep(0.25, 0.75, vnoise(p * 1.3 + vec2(t * 0.15, -t * 0.1)));
  float glit = spark * glitEnv * smoothstep(0.02, 0.25, fres) * uGlint * mix(0.20, 1.0, lod)
    * (0.06 + 0.94 * sunPath) * 0.5;

  col += spec;
  col += uSunColor * (glit * 0.9 + ringGlow * 0.35);
  col += uAmbient * (0.012 + 0.045 * pow(1.0 - ndv, 2.5));

  // --- Прозрачность: у берега — почти невидимая плёнка, в русле — глубокая ---
  float alpha = mix(0.30, 0.93, smoothstep(0.0, 0.5, depth));
  alpha = mix(alpha, 1.0, fres * 0.5);
  alpha = clamp(alpha + foam * 0.7 + narrow * 0.25, 0.0, 1.0);
  alpha *= smoothstep(0.0, 0.045, depth);

  gl_FragColor = vec4(col, alpha);

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

// ---- Фабрика uniforms и материала ---------------------------------------------

export const MAX_SPLASHES = 8;

// Fog-униформы кладём рядом со своими: material.fog = true, и рендерер сам обновит
// fogColor/fogNear/fogFar/fogDensity (работает и с Fog, и с FogExp2).
export function createWaterUniforms() {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.62, 0.52, 0.56).normalize() },
      uSunColor: { value: new THREE.Color(0xffb26a) },
      uDeep: { value: new THREE.Color(0x0d383e) },
      uShallow: { value: new THREE.Color(0x4c806d) },
      uFoam: { value: new THREE.Color(0xffe6c2) },
      uAmbient: { value: new THREE.Color(0x9a977a) },
      uSkyLow: { value: new THREE.Color(0xf1bd83) },
      uSkyHigh: { value: new THREE.Color(0x5f7896) },
      uGlint: { value: 1.25 },
      uFoamAmt: { value: 0.9 },
      uReflectBias: { value: 0.16 },
      uDistort: { value: 0.022 },
      uHasReflect: { value: 0 },
      tReflect: { value: null },
      uTexMatrix: { value: new THREE.Matrix4() },
      uSplash: { value: Array.from({ length: MAX_SPLASHES }, () => new THREE.Vector4(0, 0, -100, 0)) },
    },
  ]);
  // Ссылки на объекты, которые river.js обновляет вживую (важно после merge/clone).
  uniforms.tReflect.value = null;
  uniforms.uTexMatrix.value = new THREE.Matrix4();
  uniforms.uSplash.value = Array.from({ length: MAX_SPLASHES }, () => new THREE.Vector4(0, 0, -100, 0));
  return uniforms;
}

export function createWaterMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    name: 'RiverWater',
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
    side: THREE.FrontSide,
    fog: true,
    toneMapped: true,
  });
}

export { VERT as RIVER_VERT, FRAG as RIVER_FRAG };
