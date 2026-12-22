// miniForestCamp · js/main.js
// Точка сборки: рендерер, пошаговая загрузка, свет, мир, камера, интерфейс и QA-API.
import * as THREE from 'three';
import { createCoreTextures } from './core/textures.js';
import { createMaterials } from './core/materials.js';
import { createAudio } from './core/audio.js';
import { buildSky } from './world/sky.js';
import { buildTerrain } from './world/terrain.js';
import { buildFlora } from './world/flora.js';
import { buildRiver } from './world/river.js';
import { buildForest } from './world/forest.js';
import { buildEffects } from './world/effects.js';
import { buildCabin } from './props/cabin.js';
import { buildPorch } from './props/porch.js';
import { buildCampfire } from './props/campfire.js';
import { buildFirewood } from './props/firewood.js';
import { buildWaterBarrel } from './props/water-barrel.js';
import { buildDock } from './props/dock.js';
import { buildTrail } from './props/trail.js';
import { buildCat } from './props/cat.js';
import { createCameraRig } from './app/camera.js';
import { createHotspots } from './app/hotspots.js';
import { createInteractions, createInitialState } from './app/interactions.js';
import { createHud } from './app/hud.js';

const canvas = document.getElementById('stage');
const state = createInitialState();
const audio = createAudio();
const world = {};
let renderer, scene, camera, cameraRig, sky, effects, river;
let hotspots = null, hud = null, interactions = null, env = null;
let ready = false, buildError = null;
let manual = false, rafId = 0, simTime = 0;
let lastFrame = 0, frameBudget = 1000 / 34;
let baseDpr = 1, dpr = 1;
let slowStreak = 0, fastStreak = 0;
let width = Math.max(1, window.innerWidth), height = Math.max(1, window.innerHeight);
const isMobile = Math.min(width, height) <= 760 || matchMedia('(pointer: coarse)').matches;
const timings = {};
let updateList = [];
let shadowFrames = 0;

const nextFrame = () => new Promise((resolve) => {
  let done = false;
  const finish = () => { if (!done) { done = true; resolve(); } };
  requestAnimationFrame(() => setTimeout(finish, 0));
  setTimeout(finish, 180);
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function addHandle(key, handle, aliases = []) {
  if (!handle) return handle;
  world[key] = handle;
  for (const a of aliases) world[a] = handle;
  if (handle.group) scene.add(handle.group);
  return handle;
}

// ---- Сборка по шагам -----------------------------------------------------------
async function buildWorld() {
  const stepFns = [
    async () => {
      const tex = createCoreTextures(renderer);
      const materials = createMaterials(tex);
      env.tex = tex; env.materials = materials;
      sky = buildSky(env);
      env.sky = sky;
      addHandle('sky', sky);
      addHandle('terrain', buildTerrain(env));
    },
    async () => {
      addHandle('cabin', buildCabin(env));
      addHandle('porch', buildPorch(env));
    },
    async () => {
      addHandle('woodpile', buildFirewood(env), ['firewood']);
      addHandle('barrel', buildWaterBarrel(env), ['waterBarrel']);
    },
    async () => {
      addHandle('campfire', buildCampfire(env));
    },
    async () => {
      addHandle('forest', buildForest(env));
      addHandle('flora', buildFlora(env));
      addHandle('trail', buildTrail(env));
    },
    async () => {
      river = buildRiver(env);
      env.river = river;
      addHandle('river', river);
      const dock = buildDock(env);
      addHandle('dock', dock, ['boat']);
    },
    async () => {
      addHandle('cat', buildCat(env));
      effects = buildEffects(env);
      env.effects = effects;
      addHandle('effects', effects);
    },
    async () => {
      // Порядок обновления: сначала камера, затем свет, вода, объекты и мелочи.
      updateList = [sky, world.river, world.terrain, world.forest, world.flora, world.trail,
        world.cabin, world.porch, world.campfire, world.woodpile, world.barrel, world.dock, world.cat, world.effects].filter(Boolean);
      interactions.initWorld();
      cameraRig.goTo('overview', { immediate: true });
      renderer.shadowMap.needsUpdate = true;
      shadowFrames = 2;
    },
  ];

  for (let i = 0; i < stepFns.length; i++) {
    hud.setLoading((i + 0.08) / stepFns.length, i);
    await nextFrame();
    const t0 = performance.now();
    await stepFns[i]();
    timings['step' + i] = Math.round(performance.now() - t0);
    hud.setLoading((i + 0.96) / stepFns.length, i);
    await nextFrame();
  }
  hud.setLoading(1, 7);
}

// ---- Симуляция -----------------------------------------------------------------
function simulate(dt, dom = true) {
  const d = Math.min(0.05, Math.max(0.0001, dt));
  simTime += d;
  cameraRig.update(d);
  interactions.updateRain(d);
  for (let i = 0; i < updateList.length; i++) {
    const h = updateList[i];
    if (h && typeof h.update === 'function') {
      try { h.update(simTime, d, state); } catch (e) { if (!buildError) { buildError = String(e && e.stack || e); console.error('[miniForestCamp] update error:', e); } }
    }
  }
  audio.update(d, state);
  if (dom && hotspots) hotspots.update(camera);
  // Тени пересчитываем только в первых кадрах и по событиям (autoUpdate=false).
  if (shadowFrames > 0) { renderer.shadowMap.needsUpdate = true; shadowFrames--; }
}

function renderFrame() {
  renderer.render(scene, camera);
}

function adaptQuality(elapsedMs) {
  if (manual || !ready) return;
  if (elapsedMs > 42) { slowStreak++; fastStreak = 0; }
  else if (elapsedMs < frameBudget + 7) { fastStreak++; slowStreak = 0; }
  else { fastStreak = slowStreak = 0; }
  if (slowStreak >= 14 && dpr > 0.78) {
    dpr = Math.max(0.75, dpr - 0.22);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    slowStreak = 0;
  } else if (fastStreak >= 120 && dpr < baseDpr) {
    dpr = Math.min(baseDpr, dpr + 0.12);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    fastStreak = 0;
  }
}

function loop(now) {
  if (manual) return;
  rafId = requestAnimationFrame(loop);
  if (document.hidden) { lastFrame = 0; return; }
  if (!lastFrame) { lastFrame = now; return; }
  const elapsed = now - lastFrame;
  if (elapsed < frameBudget - 1.5) return;
  lastFrame = now;
  const dt = Math.min(0.05, elapsed / 1000);
  simulate(dt, true);
  renderFrame();
  adaptQuality(elapsed);
}

function startLoop() {
  if (!rafId && !manual) { lastFrame = 0; rafId = requestAnimationFrame(loop); }
}

function stopLoop() {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = 0;
  lastFrame = 0;
}

// ---- Размер и адаптивность -------------------------------------------------------
function applyViewport(w, h) {
  width = Math.max(1, Math.floor(w)); height = Math.max(1, Math.floor(h));
  renderer.setPixelRatio(dpr);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  cameraRig.resize(width, height);
}

function onResize() {
  const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
  if (w === width && h === height) return;
  applyViewport(w, h);
  if (manual) renderFrame();
}

// ---- Ошибки загрузки -------------------------------------------------------------
function failBuild(err) {
  buildError = String(err && err.stack || err);
  console.error('[miniForestCamp] build failed:', err);
  const label = document.getElementById('loaderStep');
  const note = document.getElementById('loaderNote');
  const pct = document.getElementById('loaderPercent');
  if (label) label.textContent = 'Не удалось собрать поляну';
  if (note) note.textContent = String(err && err.message || err).slice(0, 140);
  if (pct) pct.textContent = '!';
  document.body.dataset.error = buildError;
}

// ---- QA-API ---------------------------------------------------------------------
function countScene() {
  let meshes = 0, lights = 0, points = 0, sprites = 0, instanced = 0, tris = 0;
  scene.traverse((o) => {
    if (o.isMesh) {
      meshes++;
      if (o.isInstancedMesh) instanced++;
      const g = o.geometry;
      if (g) {
        const count = g.index ? g.index.count : (g.attributes?.position?.count || 0);
        tris += (count / 3) * (o.isInstancedMesh ? o.count : 1);
      }
    }
    if (o.isLight) lights++;
    if (o.isPoints) points++;
    if (o.isSprite) sprites++;
  });
  return { meshes, instanced, lights, points, sprites, trianglesRaw: Math.round(tris) };
}

const qa = {
  version: '1.0.0',
  ready: () => ready,
  error: () => buildError,
  state, world,
  get env() { return env; },
  get audio() { return audio; },
  get sky() { return sky; },
  get effects() { return effects; },
  get river() { return river; },
  get camera() { return cameraRig; },
  get hud() { return hud; },
  get interactions() { return interactions; },
  get hotspots() { return hotspots; },
  get renderer() { return renderer; },
  get scene() { return scene; },
  get threeCamera() { return camera; },
  timings,
  setManual(on = true) {
    manual = !!on;
    if (manual) { stopLoop(); } else { startLoop(); }
    return manual;
  },
  setFpsCap(n) { frameBudget = 1000 / Math.max(10, Math.min(60, n || 34)); return frameBudget; },
  advance(seconds, opts = {}) {
    const fps = opts.fps || 30;
    const n = Math.max(1, Math.round(seconds * fps));
    const dom = opts.dom !== false;
    const dt = seconds / n;
    for (let i = 0; i < n; i++) simulate(dt, dom);
    if (opts.render) renderFrame();
    return simTime;
  },
  step(dt, count = 1, opts = {}) {
    for (let i = 0; i < count; i++) simulate(dt, opts.dom !== false);
    if (opts.render) renderFrame();
    return simTime;
  },
  render() { renderFrame(); return this.stats(); },
  stats() {
    const r = renderer.info.render;
    const objects = countScene();
    return {
      calls: r.calls, triangles: r.triangles, lines: r.lines, points: r.points,
      geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
      programs: renderer.info.programs ? renderer.info.programs.length : null,
      ...objects, pixelRatio: dpr, width, height, simTime: Math.round(simTime * 100) / 100,
    };
  },
  measureLogic(seconds = 2, fps = 30) {
    const t0 = performance.now();
    this.advance(seconds, { fps, dom: false });
    return { ms: Math.round((performance.now() - t0) * 100) / 100, seconds, fps };
  },
  setDpr(n) {
    dpr = Math.max(0.5, Math.min(2, Number(n) || 1));
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    if (manual) renderFrame();
    return dpr;
  },
  resetDpr() { dpr = baseDpr; renderer.setPixelRatio(dpr); renderer.setSize(width, height, false); return dpr; },
  time(mode, immediate = true) { return interactions.setTimeMode(mode, { immediate, silent: true }); },
  view(name, immediate = true) { cameraRig.goTo(name, { immediate }); },
  open(id) { hud.openHotspot(id, { silent: true }); hotspots.update(camera); return state.activeHotspot; },
  close() { hud.closePanel({ silent: true, restoreFocus: false }); return true; },
  action(id, action) { return interactions.perform(id, action); },
  journalOpen() { hud.openJournal(); return hud.activeModal; },
  helpOpen() { hud.openHelp(); return hud.activeModal; },
  closeModal() { hud.closeModal(); return hud.activeModal; },
  toast(msg, opts) { hud.toast(msg, opts); },
  refreshDom() { hotspots.update(camera); hud.refreshAll(); },
  async settle(seconds = 1.5, fps = 30) {
    this.advance(seconds, { fps, dom: true });
    return simTime;
  },
  exportState() { return JSON.parse(JSON.stringify(state)); },
};
window.__MINIFOREST__ = qa;

// ---- Запуск ---------------------------------------------------------------------
async function boot() {
  try {
    if (!window.WebGL2RenderingContext) throw new Error('Нужен WebGL 2. Обновите браузер или iOS.');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.setClearColor(0x857d68, 1);

    baseDpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.5);
    dpr = baseDpr;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(33, width / height, 0.1, 420);
    camera.position.set(17.4, 10.9, 18.9);
    camera.lookAt(-0.35, 1.25, 0.35);

    env = { scene, camera, renderer, state, world, audio, tex: null, materials: null, quality: { level: 'high', isMobile }, sky: null, river: null, effects: null };
    cameraRig = createCameraRig({
      camera, dom: canvas, width, height,
      onChange: (view) => { if (hud) hud.onCameraView(view); },
    });
    interactions = createInteractions(env);
    env.interactions = interactions;
    hotspots = createHotspots({ container: document.getElementById('hotspots'), camera, onSelect: (id) => hud.openHotspot(id) });
    hud = createHud({ state, interactions, hotspots, camera: cameraRig, audio, env });
    env.hud = hud;
    env.ui = hud;
    window.__MINIFOREST_HUD__ = hud;

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(onResize, 120));
    document.addEventListener('visibilitychange', () => { lastFrame = 0; });
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      stopLoop();
      hud.toast('Графика приостановлена. Ждём восстановления WebGL…', { tone: 'warn' });
    });
    canvas.addEventListener('webglcontextrestored', () => {
      if (!ready) return;
      shadowFrames = 2;
      if (manual) renderFrame();
      else startLoop();
    });

    // Шрифты для надписей на текстурах и в интерфейсе.
    try {
      await Promise.race([document.fonts.ready, sleep(1500)]);
      await Promise.race([
        Promise.allSettled([
          document.fonts.load('500 12px "Manrope"', 'Костёр поленница Ерофей'),
          document.fonts.load('500 12px "JetBrains Mono"', 'ТИХАЯ ЗАВОДЬ 01'),
        ]),
        sleep(1400),
      ]);
    } catch (e) { /* шрифты не критичны */ }

    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    const tBoot = performance.now();
    await nextFrame();
    await buildWorld();
    timings.total = Math.round(performance.now() - tBoot);

    // Первый кадр и тени.
    simulate(1 / 60, true);
    renderFrame();
    renderer.shadowMap.needsUpdate = true;
    simulate(1 / 60, true);
    renderFrame();
    renderer.shadowMap.needsUpdate = false;

    startLoop();

    ready = true;
    hud.finishLoading();
    document.body.dataset.ready = 'true';
    window.__MINIFOREST_READY__ = true;
    // Короткая задержка, чтобы загрузчик успел раствориться в первом кадре.
    console.info('[miniForestCamp] ready in ' + timings.total + ' ms');
  } catch (err) {
    failBuild(err);
  }
}

if (location.protocol !== 'file:' && 'serviceWorker' in navigator && document.querySelector('link[rel="manifest"]')) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(error => {
    console.warn('Офлайн-запуск недоступен:', error);
  });
}

boot();

// Для отладки из консоли.
window.__MINIFOREST_ERROR__ = () => buildError;
