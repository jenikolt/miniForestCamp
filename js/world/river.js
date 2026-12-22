// miniForestCamp · js/world/river.js
// «Тихая заводь» — вода в русле RIVER (y = WORLD.waterY = -0.36).
// Лента по centerX/halfWidth с атрибутом глубины; GLSL, палитра и материал —
// в river-shader.js. Здесь: геометрия, планарное отражение (зеркальная камера +
// render target 512–768, oblique clip, обновление ТОЛЬКО при движении камеры или
// смене timeMode), плавающие листья/лепестки, капли всплеска, api.splash(x,z,strength).
// Модуль не добавляет группу в scene, не трогает scene.background/fog/environment,
// не создаёт второй renderer/rAF. Группа 'river', экспорт buildRiver(ctx).
import * as THREE from 'three';
import { RIVER, WORLD, groundHeight } from '../core/layout.js';
import { clamp, lerp, makeRng, TAU } from '../core/kit.js';
import { WATER_MODES, MAX_SPLASHES as SPLASH_SLOTS, createWaterUniforms, createWaterMaterial } from './river-shader.js';

const WATER_Y = WORLD.waterY;   // -0.36
const EDGE_MARGIN = 0.72;       // лента уходит под берег с запасом
const Z_PAD = 0.28;             // небольшой запас по концам русла
const CLIP_BIAS = 0.003;        // oblique near-plane bias
const FLOW_SPEED = 0.36;        // м/с, скорость адвекции в шейдере и у листьев

// ---- Вспомогательные функции билдера -----------------------------------------

function pickProfile(q) {
  const isMobile = !!(q && q.isMobile);
  const level = (q && q.level) || (isMobile ? 'medium' : 'high');
  if (isMobile) return { zSeg: 84, xSeg: 16, leaves: 18, petals: 8, drops: 12, reflW: 512, throttle: 120 };
  if (level === 'low') return { zSeg: 72, xSeg: 14, leaves: 16, petals: 6, drops: 10, reflW: 512, throttle: 140 };
  if (level === 'medium') return { zSeg: 96, xSeg: 20, leaves: 24, petals: 9, drops: 14, reflW: 640, throttle: 100 };
  return { zSeg: 124, xSeg: 26, leaves: 30, petals: 12, drops: 18, reflW: 768, throttle: 80 };
}

// Лента по руслу: x = centerX(z) + s*(halfWidth(z)+EDGE_MARGIN).
// Атрибут aDepth — настоящая глубина воды по groundHeight() (0 у берега, ~0.6 в русле).
function buildRibbonGeometry(zSeg, xSeg) {
  const zA = RIVER.z0 - Z_PAD;
  const zB = RIVER.z1 + Z_PAD;
  const cols = xSeg + 1;
  const rows = zSeg + 1;
  const count = cols * rows;
  const positions = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const depths = new Float32Array(count);
  const indices = new Uint16Array(zSeg * xSeg * 6);

  let vi = 0, ui = 0, di = 0;
  for (let r = 0; r < rows; r++) {
    const z = lerp(zA, zB, r / zSeg);
    const cx = RIVER.centerX(z);
    const hw = RIVER.halfWidth(z);
    for (let c = 0; c < cols; c++) {
      const s = (c / xSeg) * 2 - 1;
      const x = cx + s * (hw + EDGE_MARGIN);
      positions[vi++] = x;
      positions[vi++] = WATER_Y;
      positions[vi++] = z;
      uvs[ui++] = c / xSeg;
      uvs[ui++] = (z - zA) / (zB - zA);
      depths[di++] = clamp(WATER_Y - groundHeight(x, z), 0, 1.3);
    }
  }

  let ii = 0;
  for (let r = 0; r < zSeg; r++) {
    for (let c = 0; c < xSeg; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const cc = a + cols;
      const d = cc + 1;
      indices[ii++] = a; indices[ii++] = cc; indices[ii++] = b;
      indices[ii++] = b; indices[ii++] = cc; indices[ii++] = d;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  return geo;
}

// Лист: вытянутый силуэт с чуть загнутыми краями (плоская геометрия в XZ).
function makeLeafGeometry(len, wid, curl) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -len * 0.5);
  shape.bezierCurveTo(wid * 0.72, -len * 0.30, wid * 0.94, len * 0.16, 0, len * 0.5);
  shape.bezierCurveTo(-wid * 0.94, len * 0.16, -wid * 0.72, -len * 0.30, 0, -len * 0.5);
  const geo = new THREE.ShapeGeometry(shape, 5);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, curl * (x * x * 22 + z * z * 2.5));
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// Лепесток: небольшой овал.
function makePetalGeometry(len, wid) {
  const shape = new THREE.Shape();
  shape.absellipse(0, 0, wid * 0.5, len * 0.5, 0, TAU, false, 0);
  const geo = new THREE.ShapeGeometry(shape, 7);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

const LEAF_COLORS = [0x7f8f3a, 0xa49a3c, 0xc2a044, 0x8c6a2f, 0xd0a94c, 0x5f7a38, 0xb07a32, 0xd9b357];
const PETAL_COLORS = [0xf1ded0, 0xedc9b8, 0xf6e8cd, 0xe8bca6, 0xf3d6c7, 0xf7efe2];

function makeDrifter(rng) {
  return {
    z: rng.range(RIVER.z0 + 0.4, RIVER.z1 - 0.3),
    lon: rng.range(-0.72, 0.72),
    phase: rng.range(0, TAU),
    bob: rng.range(0.6, 1.4),
    speed: rng.range(0.75, 1.25),
    spin: rng.range(-0.35, 0.35),
    yaw: rng.range(0, TAU),
    scale: rng.range(0.75, 1.3),
    tilt: rng.range(-0.14, 0.14),
  };
}

// ---- Билдер -----------------------------------------------------------------

export function buildRiver(ctx) {
  const quality = (ctx && ctx.quality) || {};
  const profile = pickProfile(quality);
  const group = new THREE.Group();
  group.name = 'river';

  // --- Геометрия ленты --------------------------------------------------------
  const surfaceGeometry = buildRibbonGeometry(profile.zSeg, profile.xSeg);

  // --- Размер render target под пропорции кадра -------------------------------
  const cam = ctx && ctx.camera;
  const renderer = ctx && ctx.renderer;
  let aspect = 16 / 9;
  if (cam && Number.isFinite(cam.aspect) && cam.aspect > 0) aspect = cam.aspect;
  else if (renderer && renderer.domElement && renderer.domElement.height > 0) {
    aspect = renderer.domElement.width / renderer.domElement.height;
  }
  if (!Number.isFinite(aspect) || aspect <= 0) aspect = 16 / 9;
  aspect = clamp(aspect, 0.6, 2.6);
  const rtW = profile.reflW;
  const rtH = clamp(Math.round(rtW / aspect), 256, rtW);

  let halfFloatOk = false;
  try {
    const ext = renderer && renderer.extensions;
    halfFloatOk = !!(ext && (ext.has('EXT_color_buffer_half_float') || ext.has('EXT_color_buffer_float')));
  } catch (e) { halfFloatOk = false; }

  const reflectRT = new THREE.WebGLRenderTarget(rtW, rtH, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: halfFloatOk ? THREE.HalfFloatType : THREE.UnsignedByteType,
    depthBuffer: true,
    stencilBuffer: false,
    generateMipmaps: false,
  });
  reflectRT.texture.name = 'river.reflection';
  reflectRT.texture.wrapS = THREE.ClampToEdgeWrapping;
  reflectRT.texture.wrapT = THREE.ClampToEdgeWrapping;

  // --- Uniforms и материал (GLSL, палитра и фабрика — в river-shader.js) -------
  const uniforms = createWaterUniforms();
  const textureMatrix = new THREE.Matrix4();
  const splashVecs = Array.from({ length: SPLASH_SLOTS }, () => new THREE.Vector4(0, 0, -100, 0));
  uniforms.tReflect.value = reflectRT.texture;
  uniforms.uTexMatrix.value = textureMatrix;
  uniforms.uSplash.value = splashVecs;
  const sunDir = uniforms.uSunDir.value;

  const material = createWaterMaterial(uniforms);

  const surface = new THREE.Mesh(surfaceGeometry, material);
  surface.name = 'river.surface';
  surface.frustumCulled = false;   // лента длинная; волны живут в шейдере
  surface.renderOrder = 1;         // вода — раньше спрайтов/бликов
  surface.castShadow = false;
  surface.receiveShadow = false;
  surface.matrixAutoUpdate = false;
  surface.updateMatrix();
  group.add(surface);

  // --- Планарное отражение (адаптация three/addons Reflector под y = WATER_Y) --
  const virtualCamera = new THREE.PerspectiveCamera();
  virtualCamera.name = 'river.mirrorCamera';
  const planeNormal = new THREE.Vector3(0, 1, 0);
  const planePoint = new THREE.Vector3(0, WATER_Y, 0);
  const _camPos = new THREE.Vector3();
  const _rot = new THREE.Matrix4();
  const _lookAt = new THREE.Vector3();
  const _view = new THREE.Vector3();
  const _target = new THREE.Vector3();
  const _plane = new THREE.Plane();
  const _clip = new THREE.Vector4();
  const _q = new THREE.Vector4();
  const _proj = new THREE.Matrix4();

  let reflectOk = true;
  let reflectDirty = true;
  let reflectFrames = 0;
  let lastReflectMs = -1e9;
  let lastReflectMode = null;
  let lastReflectCam = null;
  const lastView = new Float32Array(16);
  const lastProj = new Float32Array(16);
  const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

  function updateVirtualCamera(camera) {
    _camPos.setFromMatrixPosition(camera.matrixWorld);
    _rot.extractRotation(camera.matrixWorld);

    // Зеркальная камера: отражаем позицию, взгляд и up относительно y = WATER_Y.
    _view.set(planePoint.x - _camPos.x, planePoint.y - _camPos.y, planePoint.z - _camPos.z);
    _view.reflect(planeNormal).negate().add(planePoint);

    _lookAt.set(0, 0, -1).applyMatrix4(_rot).add(_camPos);
    _target.set(planePoint.x - _lookAt.x, planePoint.y - _lookAt.y, planePoint.z - _lookAt.z);
    _target.reflect(planeNormal).negate().add(planePoint);

    virtualCamera.position.copy(_view);
    virtualCamera.up.set(0, 1, 0).applyMatrix4(_rot).reflect(planeNormal);
    virtualCamera.lookAt(_target);
    virtualCamera.near = camera.near;
    virtualCamera.far = camera.far;
    virtualCamera.updateMatrixWorld();
    virtualCamera.projectionMatrix.copy(camera.projectionMatrix);

    // uv для сэмплинга: clip -> [0..1].
    textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );
    textureMatrix.multiply(virtualCamera.projectionMatrix);
    textureMatrix.multiply(virtualCamera.matrixWorldInverse);

    // Oblique near-plane: отсекает всё, что ниже поверхности воды (Lengyel).
    _plane.setFromNormalAndCoplanarPoint(planeNormal, planePoint);
    _plane.applyMatrix4(virtualCamera.matrixWorldInverse);
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);

    const pm = virtualCamera.projectionMatrix;
    _q.x = (Math.sign(_clip.x) + pm.elements[8]) / pm.elements[0];
    _q.y = (Math.sign(_clip.y) + pm.elements[9]) / pm.elements[5];
    _q.z = -1.0;
    _q.w = (1.0 + pm.elements[10]) / pm.elements[14];
    _clip.multiplyScalar(2.0 / _clip.dot(_q));

    pm.elements[2] = _clip.x;
    pm.elements[6] = _clip.y;
    pm.elements[10] = _clip.z + 1.0 - CLIP_BIAS;
    pm.elements[14] = _clip.w;
  }

  function cameraChanged(camera) {
    if (camera !== lastReflectCam) return true;
    const v = camera.matrixWorld.elements;
    const p = camera.projectionMatrix.elements;
    for (let i = 0; i < 16; i++) {
      if (Math.abs(v[i] - lastView[i]) > 8e-4) return true;
      if (Math.abs(p[i] - lastProj[i]) > 3e-5) return true;
    }
    return false;
  }

  function drawReflection(r, scene, camera) {
    if (!reflectOk || !r || !scene || !camera || !camera.isPerspectiveCamera) return false;
    if (!r.getRenderTarget || !r.setRenderTarget) return false;
    // Камера под водой — зеркало бессмысленно; оставляем небо-фолбэк.
    if (camera.matrixWorld.elements[13] <= WATER_Y + 0.01) return false;

    updateVirtualCamera(camera);

    const prevRT = r.getRenderTarget();
    const prevXr = r.xr.enabled;
    const prevShadowAuto = r.shadowMap.autoUpdate;
    const prevShadowNeeds = r.shadowMap.needsUpdate;
    const prevAutoClear = r.autoClear;
    const prevVisible = surface.visible;
    const prevInfoAuto = r.info ? r.info.autoReset : undefined;
    let ok = true;

    try {
      // Воду не рисуем в отражении: скрываем поверхность на время внутреннего рендера.
      surface.visible = false;
      r.xr.enabled = false;
      // Тени уже посчитаны основным проходом этого кадра — не тратим второй shadow pass.
      r.shadowMap.autoUpdate = false;
      r.shadowMap.needsUpdate = false;
      r.setRenderTarget(reflectRT);
      if (r.state && r.state.buffers && r.state.buffers.depth) r.state.buffers.depth.setMask(true);
      if (prevAutoClear === false) r.clear();
      // Вложенный проход не должен сбрасывать renderer.info (иначе QA-счётчики
      // draw calls потеряют часть основного кадра) — копим счётчики за весь кадр.
      if (r.info) r.info.autoReset = false;
      r.render(scene, virtualCamera);
    } catch (err) {
      ok = false;
    } finally {
      surface.visible = prevVisible;
      r.xr.enabled = prevXr;
      r.shadowMap.autoUpdate = prevShadowAuto;
      r.shadowMap.needsUpdate = prevShadowNeeds;
      if (r.info && prevInfoAuto !== undefined) r.info.autoReset = prevInfoAuto;
      try { r.setRenderTarget(prevRT); } catch (e) { ok = false; }
      const vp = camera.viewport;
      if (vp !== undefined && r.state) r.state.viewport(vp);
    }

    if (!ok) {
      reflectOk = false;
      uniforms.uHasReflect.value = 0;
      return false;
    }

    const e = camera.matrixWorld.elements;
    const pe = camera.projectionMatrix.elements;
    for (let i = 0; i < 16; i++) { lastView[i] = e[i]; lastProj[i] = pe[i]; }
    lastReflectCam = camera;
    lastReflectMs = nowMs();
    reflectFrames++;
    uniforms.uHasReflect.value = 1;
    return true;
  }

  // Ключевой приём экономии: обновляем RT не в update(), а перед отрисовкой воды.
  // Проверяем только матрицы камеры (и флаг смены timeMode); при статичной камере —
  // ни одного лишнего прохода. При движении камеры — не чаще profile.throttle мс.
  surface.onBeforeRender = function (r, scene, camera) {
    if (!reflectOk) return;
    const mode = currentMode;
    const changed = reflectDirty || mode !== lastReflectMode || cameraChanged(camera);
    if (!changed) return;
    const now = nowMs();
    if (now - lastReflectMs < profile.throttle) return;
    if (drawReflection(r, scene, camera)) {
      reflectDirty = false;
      lastReflectMode = mode;
    }
  };

  // --- Плавающие листья и лепестки --------------------------------------------
  const driftRng = makeRng(0x5eed41);
  const driftMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.52, metalness: 0.0, side: THREE.DoubleSide,
  });
  driftMat.name = 'RiverDrift';

  const leafGeometry = makeLeafGeometry(0.20, 0.090, 0.35);
  const petalGeometry = makePetalGeometry(0.085, 0.060);
  const leafMesh = new THREE.InstancedMesh(leafGeometry, driftMat, profile.leaves);
  leafMesh.name = 'river.leaves';
  leafMesh.frustumCulled = false;
  leafMesh.castShadow = false;
  leafMesh.receiveShadow = false;
  leafMesh.renderOrder = 2;
  group.add(leafMesh);

  const petalMesh = new THREE.InstancedMesh(petalGeometry, driftMat, profile.petals);
  petalMesh.name = 'river.petals';
  petalMesh.frustumCulled = false;
  petalMesh.castShadow = false;
  petalMesh.receiveShadow = false;
  petalMesh.renderOrder = 2;
  group.add(petalMesh);

  const _tint = new THREE.Color();
  const leaves = [];
  for (let i = 0; i < profile.leaves; i++) {
    leaves.push(makeDrifter(driftRng));
    leafMesh.setColorAt(i, _tint.setHex(LEAF_COLORS[i % LEAF_COLORS.length]));
  }
  if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
  const petals = [];
  for (let i = 0; i < profile.petals; i++) {
    const p = makeDrifter(driftRng);
    p.scale *= 0.9;
    petals.push(p);
    petalMesh.setColorAt(i, _tint.setHex(PETAL_COLORS[i % PETAL_COLORS.length]));
  }
  if (petalMesh.instanceColor) petalMesh.instanceColor.needsUpdate = true;

  const _dummy = new THREE.Object3D();
  const _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);

  function updateDrifters(items, mesh, t, dt) {
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      it.z += dt * FLOW_SPEED * it.speed;
      if (it.z > RIVER.z1 - 0.35) {
        // Заворачиваем «по течению»: лист снова появляется вверху русла.
        it.z = RIVER.z0 + 0.25 + driftRng.range(0, 0.55);
        it.lon = driftRng.range(-0.72, 0.72);
        it.phase = driftRng.range(0, TAU);
        it.scale = driftRng.range(0.75, 1.25);
        it.speed = driftRng.range(0.75, 1.25);
        it.yaw = driftRng.range(0, TAU);
      }
      const hw = RIVER.halfWidth(it.z) - 0.32;
      const cx = RIVER.centerX(it.z);
      const x = cx + it.lon * hw + Math.sin(t * 0.42 + it.phase) * 0.11;
      const y = WATER_Y + 0.014 + Math.sin(t * 1.15 * it.bob + it.phase * 2.0) * 0.007;
      _dummy.position.set(x, y, it.z);
      _dummy.rotation.set(
        it.tilt * Math.sin(t * 0.9 + it.phase),
        it.yaw + t * it.spin + Math.sin(t * 0.3 + it.phase) * 0.25,
        it.tilt * Math.cos(t * 0.7 + it.phase) * 0.5
      );
      _dummy.scale.setScalar(it.scale);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  // --- Капли всплеска (пул инстансов) ------------------------------------------
  const dropCount = profile.drops;
  const dropGeo = new THREE.SphereGeometry(1, 6, 4);
  const dropMat = new THREE.MeshBasicMaterial({
    color: 0xf2fbf7, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: true,
  });
  dropMat.name = 'RiverDrops';
  const dropMesh = new THREE.InstancedMesh(dropGeo, dropMat, dropCount);
  dropMesh.name = 'river.drops';
  dropMesh.frustumCulled = false;
  dropMesh.castShadow = false;
  dropMesh.receiveShadow = false;
  dropMesh.renderOrder = 3;
  dropMesh.count = dropCount;
  for (let i = 0; i < dropCount; i++) dropMesh.setMatrixAt(i, _zeroMatrix);
  dropMesh.instanceMatrix.needsUpdate = true;
  group.add(dropMesh);

  const dX = new Float32Array(dropCount);
  const dY = new Float32Array(dropCount);
  const dZ = new Float32Array(dropCount);
  const dVX = new Float32Array(dropCount);
  const dVY = new Float32Array(dropCount);
  const dVZ = new Float32Array(dropCount);
  const dLife = new Float32Array(dropCount);
  const dMax = new Float32Array(dropCount);
  for (let i = 0; i < dropCount; i++) dY[i] = -10;

  function updateDrops(dt) {
    let any = false;
    for (let i = 0; i < dropCount; i++) {
      if (dLife[i] <= 0) continue;
      any = true;
      dLife[i] -= dt;
      dVY[i] -= 5.4 * dt;
      dX[i] += dVX[i] * dt;
      dY[i] += dVY[i] * dt;
      dZ[i] += dVZ[i] * dt;
      if (dLife[i] <= 0 || dY[i] < WATER_Y - 0.01) {
        dLife[i] = 0;
        _dummy.position.set(0, -10, 0);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(0.0001);
      } else {
        const k = dLife[i] / dMax[i];
        _dummy.position.set(dX[i], dY[i], dZ[i]);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(0.013 + 0.017 * k);
      }
      _dummy.updateMatrix();
      dropMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (any) dropMesh.instanceMatrix.needsUpdate = true;
  }

  // --- API: splash(x, z, strength = 1) -----------------------------------------
  let simTime = 0;
  let splashNext = 0;
  let dropNext = 0;
  const splashRng = makeRng(0xb00b5);

  function splash(x, z, strength = 1) {
    if (!Number.isFinite(x)) x = RIVER.centerX(4.2);
    if (!Number.isFinite(z)) z = 4.2;
    let s = Number.isFinite(strength) ? strength : 1;
    s = clamp(s, 0.25, 2.4);

    const v = splashVecs[splashNext % SPLASH_SLOTS];
    splashNext++;
    v.set(x, z, simTime, s);

    const n = Math.min(dropCount, Math.round(4 + 5 * s));
    for (let k = 0; k < n; k++) {
      const i = (dropNext + k) % dropCount;
      const a = splashRng.next() * TAU;
      const sp = (0.35 + 0.65 * splashRng.next()) * s;
      dX[i] = x + Math.cos(a) * 0.03;
      dY[i] = WATER_Y + 0.02;
      dZ[i] = z + Math.sin(a) * 0.03;
      dVX[i] = Math.cos(a) * sp;
      dVZ[i] = Math.sin(a) * sp * 0.7;
      dVY[i] = (0.9 + 0.9 * splashRng.next()) * Math.sqrt(s);
      dMax[i] = 0.42 + 0.32 * splashRng.next();
      dLife[i] = dMax[i];
    }
    dropNext = (dropNext + n) % dropCount;
  }

  // --- Режим времени суток ------------------------------------------------------
  let currentMode = '';

  function applyMode(mode) {
    const m = WATER_MODES[mode] || WATER_MODES.sunset;
    currentMode = WATER_MODES[mode] ? mode : 'sunset';
    uniforms.uDeep.value.setHex(m.deep);
    uniforms.uShallow.value.setHex(m.shallow);
    uniforms.uFoam.value.setHex(m.foam);
    uniforms.uSunColor.value.setHex(m.sun);
    uniforms.uAmbient.value.setHex(m.ambient);
    uniforms.uSkyLow.value.setHex(m.skyLow);
    uniforms.uSkyHigh.value.setHex(m.skyHigh);
    uniforms.uGlint.value = m.glint;
    uniforms.uFoamAmt.value = m.foamAmt;
    uniforms.uReflectBias.value = m.reflectBias;
    reflectDirty = true;             // отражение зависит от неба/света режима
  }

  // --- Солнце для бликов: видимое солнце из неба (skyDome.uSunDir) → иначе keySun ----
  // Блики собираются только в сторону этого направления (см. sunPath в шейдере).
  const FALLBACK_SUN = new THREE.Vector3(-0.9, 0.1, -0.22).normalize();
  sunDir.copy(FALLBACK_SUN);
  let sunLight = null;
  let skySunRef = null;
  let nextSunSearch = -1;
  const _sunPos = new THREE.Vector3();
  const _sunTarget = new THREE.Vector3();

  function trackSun(scene, t) {
    if ((!sunLight || !sunLight.parent || !skySunRef) && scene && t >= nextSunSearch) {
      nextSunSearch = t + 0.75;
      let found = null;
      let best = -1;
      let skyDir = null;
      scene.traverse((o) => {
        if (!skyDir && o.isMesh && o.name === 'skyDome' && o.material && o.material.uniforms && o.material.uniforms.uSunDir) {
          skyDir = o.material.uniforms.uSunDir.value;
        }
        if (!o.isDirectionalLight) return;
        const score = (o.name === 'keySun' ? 1000 : 0) + (o.castShadow ? 100 : 0) + (o.intensity || 0);
        if (score > best) { best = score; found = o; }
      });
      sunLight = found;
      skySunRef = skyDir && skyDir.isVector3 ? skyDir : null;
    }
    if (skySunRef) {
      _sunPos.copy(skySunRef);
      if (_sunPos.lengthSq() > 1e-8) {
        sunDir.copy(_sunPos).normalize();
        return;
      }
    }
    if (!sunLight) return;
    try {
      sunLight.getWorldPosition(_sunPos);
      if (sunLight.target) sunLight.target.getWorldPosition(_sunTarget);
      else _sunTarget.set(0, 0, 0);
      _sunPos.sub(_sunTarget);
      if (_sunPos.lengthSq() > 1e-8) {
        _sunPos.normalize();
        if (_sunPos.y < 0.34) { _sunPos.y = 0.34; _sunPos.normalize(); }
        sunDir.copy(_sunPos);
      }
    } catch (e) { /* свет мог быть заменён/удалён — остаёмся на fallback */ }
  }

  // --- update(t, dt, state) -----------------------------------------------------
  const initialMode = (ctx && ctx.state && ctx.state.timeMode) || 'sunset';
  const rainRng = makeRng(442);
  let raining = false, nextRipple = 0, refreshAt = Infinity;
  applyMode(initialMode);
  updateDrifters(leaves, leafMesh, 0, 0);
  updateDrifters(petals, petalMesh, 0, 0);

  function update(t, dt, state) {
    const time = Number.isFinite(t) ? t : simTime;
    const step = Number.isFinite(dt) ? clamp(dt, 0, 0.05) : 0.016;
    simTime = time;

    const mode = (state && state.timeMode) || initialMode;
    if (mode !== currentMode || raining !== state.raining) {
      if (mode !== currentMode) applyMode(mode);
      raining = state.raining;
      // После плавной смены света обновляем и отражение в неподвижной камере.
      refreshAt = time + 2.5;
    }
    if (time >= refreshAt) {
      reflectDirty = true;
      refreshAt = Infinity;
    }
    if (raining && time >= nextRipple) {
      const z = rainRng.range(RIVER.z0 + 0.6, RIVER.z1 - 0.6);
      const x = RIVER.centerX(z) + rainRng.range(-1.25, 1.25);
      splashVecs[splashNext++ % SPLASH_SLOTS].set(x, z, time, 0.32);
      nextRipple = time + rainRng.range(0.075, 0.15);
    }

    uniforms.uTime.value = time;
    if (ctx && ctx.scene) trackSun(ctx.scene, time);

    updateDrifters(leaves, leafMesh, time, step);
    updateDrifters(petals, petalMesh, time, step);
    updateDrops(step);
  }

  // --- Очистка (не обязательна, но полезна при пересборке сцены) -----------------
  function dispose() {
    reflectOk = false;
    surface.onBeforeRender = () => {};
    if (group.parent) group.parent.remove(group);
    if (reflectRT.dispose) reflectRT.dispose();
    surfaceGeometry.dispose();
    leafGeometry.dispose();
    petalGeometry.dispose();
    dropGeo.dispose();
    material.dispose();
    driftMat.dispose();
    dropMat.dispose();
  }

  group.userData.waterY = WATER_Y;
  group.userData.reflectionSize = [rtW, rtH];

  return {
    group,
    update,
    api: { splash, dispose },
  };
}