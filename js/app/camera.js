// miniForestCamp · js/app/camera.js
// Атмосферная орбитальная камера: плавные пресеты, перетаскивание, колесо/щипок.
// Работает без OrbitControls — один небольшой класс, чтобы контролировать композицию.
import * as THREE from 'three';
import { VIEWS, overviewOnMobile } from '../core/layout.js';
import { clamp, easeInOutCubic } from '../core/kit.js';

function bottomSheet(w, h) {
  return w <= 760 && (w <= h || h > 500);
}

function sphericalFrom(pos, target) {
  const dx = pos[0] - target[0], dy = pos[1] - target[1], dz = pos[2] - target[2];
  const radius = Math.hypot(dx, dy, dz);
  const phi = Math.acos(clamp(dy / radius, -1, 1));
  const theta = Math.atan2(dx, dz);
  return { theta, phi, radius };
}

export function createCameraRig({ camera, dom, width, height, onChange }) {
  const state = {
    target: new THREE.Vector3(-0.35, 1.25, 0.35),
    theta: 0.72, phi: 1.1, radius: 27,
    minRadius: 4.2, maxRadius: 36,
    minPhi: 0.28, maxPhi: 1.42,
    tTheta: 0.72, tPhi: 1.1, tRadius: 27,
    tween: null,
    view: 'overview',
    width, height,
    dragging: false,
    pointers: new Map(),
    pinchDist: 0,
    enabled: true,
  };
  const tmpPos = new THREE.Vector3();

  function viewFor(name, w = state.width) {
    const v = VIEWS[name] || VIEWS.overview;
    if (bottomSheet(w, state.height)) {
      if (name === 'overview') return { ...overviewOnMobile(w / state.height), label: 'Обзор' };
      // На вертикальном экране горизонтальный угол зрения узкий: заметно отодвигаемся
      // и расширяем объектив, чтобы предметы не обрезались по бокам.
      const f = 2.05;
      const pos = [
        v.target[0] + (v.pos[0] - v.target[0]) * f,
        v.target[1] + (v.pos[1] - v.target[1]) * f + 0.42,
        v.target[2] + (v.pos[2] - v.target[2]) * f,
      ];
      return { ...v, pos, fov: (v.fov || 33) + 8 };
    }
    return v;
  }

  function applyCamera() {
    const sinPhi = Math.sin(state.phi);
    tmpPos.set(
      state.target.x + state.radius * sinPhi * Math.sin(state.theta),
      state.target.y + state.radius * Math.cos(state.phi),
      state.target.z + state.radius * sinPhi * Math.cos(state.theta),
    );
    camera.position.copy(tmpPos);
    camera.lookAt(state.target);
  }

  function emit(view = state.view) {
    if (typeof onChange === 'function') onChange(view);
  }

  function goTo(name, opts = {}) {
    const v = viewFor(name);
    const tgt = new THREE.Vector3(...v.target);
    const pos = new THREE.Vector3(...v.pos);
    if (opts.immediate || !opts.duration) {
      if (opts.immediate) {
        state.tween = null;
        state.target.copy(tgt);
        const s = sphericalFrom(v.pos, v.target);
        state.theta = state.tTheta = s.theta;
        state.phi = state.tPhi = s.phi;
        state.radius = state.tRadius = s.radius;
        camera.fov = v.fov || 33;
        camera.updateProjectionMatrix();
        applyCamera();
        state.view = name;
        emit(name);
        return;
      }
    }
    const fromPos = camera.position.clone();
    const fromTgt = state.target.clone();
    const fromFov = camera.fov;
    state.tween = {
      t: 0, dur: opts.duration ?? 1.35, fromPos, fromTgt, fromFov,
      toPos: pos, toTgt: tgt, toFov: v.fov || 33,
    };
    state.view = name;
    emit(name);
  }

  // Пересчитать сферические координаты из позиции во время tween.
  function syncSphericalFromCamera() {
    const s = sphericalFrom([camera.position.x, camera.position.y, camera.position.z], [state.target.x, state.target.y, state.target.z]);
    state.theta = state.tTheta = s.theta;
    state.phi = state.tPhi = clamp(s.phi, state.minPhi, state.maxPhi);
    state.radius = state.tRadius = s.radius;
  }

  function cancelTween() {
    if (!state.tween) return;
    state.tween = null;
    syncSphericalFromCamera();
  }

  function onPointerDown(e) {
    if (!state.enabled) return;
    if (e.button !== undefined && e.button > 0 && e.pointerType === 'mouse') return;
    if (e.pointerType === 'mouse') e.preventDefault();
    cancelTween();
    state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { dom.setPointerCapture?.(e.pointerId); } catch (_) { /* noop */ }
    if (state.pointers.size === 1) {
      state.dragging = true;
    } else if (state.pointers.size === 2) {
      const [a, b] = [...state.pointers.values()];
      state.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  }

  function onPointerMove(e) {
    if (!state.pointers.has(e.pointerId)) return;
    const prev = state.pointers.get(e.pointerId);
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    prev.x = e.clientX; prev.y = e.clientY;
    if (state.pointers.size === 1) {
      if (!state.dragging) return;
      const move = Math.hypot(dx, dy);
      if (move > 0) {
        state.tTheta -= dx * 0.0062;
        state.tPhi = clamp(state.tPhi - dy * 0.0048, state.minPhi, state.maxPhi);
        if (state.view !== 'free') { state.view = 'free'; emit('free'); }
      }
    } else if (state.pointers.size === 2) {
      const [a, b] = [...state.pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (state.pinchDist > 0) {
        const factor = state.pinchDist / Math.max(1, dist);
        state.tRadius = clamp(state.tRadius * factor, state.minRadius, state.maxRadius);
      }
      state.pinchDist = dist;
      if (state.view !== 'free') { state.view = 'free'; emit('free'); }
    }
  }

  function onPointerUp(e) {
    state.pointers.delete(e.pointerId);
    try { dom.releasePointerCapture?.(e.pointerId); } catch (_) { /* noop */ }
    if (state.pointers.size === 0) state.dragging = false;
    if (state.pointers.size === 1) {
      // после щипка продолжаем вращение одним пальцем
      state.pinchDist = 0;
    }
  }

  function onWheel(e) {
    if (!state.enabled) return;
    e.preventDefault();
    cancelTween();
    const delta = e.deltaMode === 1 ? e.deltaY * 18 : e.deltaY;
    const factor = Math.exp(clamp(delta, -240, 240) * 0.00115);
    state.tRadius = clamp(state.tRadius * factor, state.minRadius, state.maxRadius);
    if (state.view !== 'free') { state.view = 'free'; emit('free'); }
  }

  function onKey(e) {
    if (!state.enabled || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target && e.target.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    if (e.key === 'ArrowLeft') { state.tTheta -= 0.12; state.view = 'free'; emit('free'); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { state.tTheta += 0.12; state.view = 'free'; emit('free'); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { state.tPhi = clamp(state.tPhi - 0.07, state.minPhi, state.maxPhi); state.view = 'free'; emit('free'); e.preventDefault(); }
    else if (e.key === 'ArrowDown') { state.tPhi = clamp(state.tPhi + 0.07, state.minPhi, state.maxPhi); state.view = 'free'; emit('free'); e.preventDefault(); }
    else if (e.key === '+' || e.key === '=') { state.tRadius = clamp(state.tRadius * 0.9, state.minRadius, state.maxRadius); e.preventDefault(); }
    else if (e.key === '-' || e.key === '_') { state.tRadius = clamp(state.tRadius * 1.1, state.minRadius, state.maxRadius); e.preventDefault(); }
  }

  dom.style.touchAction = 'none';
  dom.addEventListener('pointerdown', onPointerDown);
  dom.addEventListener('pointermove', onPointerMove);
  dom.addEventListener('pointerup', onPointerUp);
  dom.addEventListener('pointercancel', onPointerUp);
  dom.addEventListener('wheel', onWheel, { passive: false });
  dom.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', onKey);

  // Смещаем проекцию, а не точку вращения. Предмет остаётся в свободной части экрана.
  let shiftTarget = 0, shiftCurrent = 0;
  function setPanelLift(amount) {
    shiftTarget = amount;
  }

  function applyShift() {
    const { width: w, height: h } = state;
    if (!shiftCurrent) camera.clearViewOffset();
    else if (bottomSheet(w, h)) camera.setViewOffset(w, h, 0, 0.175 * h * shiftCurrent, w, h);
    else camera.setViewOffset(w, h, Math.min(196, w * 0.21) * shiftCurrent, 0, w, h);
  }

  function update(dt) {
    const d = Math.min(dt, 0.05);
    if (state.tween) {
      const tw = state.tween;
      tw.t = Math.min(1, tw.t + d / tw.dur);
      const k = easeInOutCubic(tw.t);
      camera.position.lerpVectors(tw.fromPos, tw.toPos, k);
      state.target.lerpVectors(tw.fromTgt, tw.toTgt, k);
      camera.fov = tw.fromFov + (tw.toFov - tw.fromFov) * k;
      camera.updateProjectionMatrix();
      camera.lookAt(state.target);
      if (tw.t >= 1) {
        state.tween = null;
        const s = sphericalFrom(tw.toPos.toArray(), tw.toTgt.toArray());
        state.theta = state.tTheta = s.theta;
        state.phi = state.tPhi = s.phi;
        state.radius = state.tRadius = s.radius;
      }
    } else {
      const a = 1 - Math.exp(-9 * d);
      state.theta += (state.tTheta - state.theta) * a;
      state.phi += (state.tPhi - state.phi) * a;
      state.radius += (state.tRadius - state.radius) * a;
      // Нормализуем theta, чтобы не уходить в бесконечность.
      if (Math.abs(state.tTheta - state.theta) < 1e-4) state.theta = state.tTheta;
      applyCamera();
    }
    if (shiftCurrent !== shiftTarget) {
      shiftCurrent += (shiftTarget - shiftCurrent) * (1 - Math.exp(-8 * d));
      if (Math.abs(shiftCurrent - shiftTarget) < 0.002) shiftCurrent = shiftTarget;
      applyShift();
    }
  }

  function resize(w, h) {
    state.width = Math.max(1, w); state.height = Math.max(1, h);
    camera.aspect = state.width / state.height;
    applyShift();
    if (state.view !== 'free') goTo(state.view, { immediate: true });
  }

  function setOrbit(theta, phi, radius) {
    state.tween = null;
    state.tTheta = theta;
    state.tPhi = clamp(phi, state.minPhi, state.maxPhi);
    state.tRadius = clamp(radius, state.minRadius, state.maxRadius);
    state.theta = state.tTheta; state.phi = state.tPhi; state.radius = state.tRadius;
    state.view = 'free'; emit('free');
    applyCamera();
  }

  function getInfo() {
    return {
      view: state.view,
      theta: state.theta, phi: state.phi, radius: state.radius,
      target: state.target.toArray(), position: camera.position.toArray(), fov: camera.fov,
      tween: !!state.tween,
    };
  }

  // Начальная установка — сразу overview.
  goTo('overview', { immediate: true });
  camera.aspect = state.width / state.height;
  camera.updateProjectionMatrix();

  return {
    goTo, update, resize, setOrbit, getInfo, viewFor, setPanelLift,
    cancelTween,
    dispose() {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
    },
  };
}
