// miniForestCamp · tools/qa.mjs
// Полный Playwright-QA: file:// без сервера, интеракции, mobile, standalone, CPU и скриншоты.
// Запуск: node tools/qa.mjs                 — index.html по file:// (desktop + mobile + standalone)
//         node tools/qa.mjs --standalone    — только standalone-файл
//         node tools/qa.mjs --no-mobile     — без мобильного прогона
// Нагрузка на CPU щадящая: после готовности rAF ставится на паузу, симуляция двигается вручную.
import { chromium } from 'playwright-core';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'screenshots');
const QA_DIR = path.join(ROOT, 'qa');
await mkdir(SHOTS, { recursive: true });
await mkdir(QA_DIR, { recursive: true });
const ONLY_STANDALONE = process.argv.includes('--standalone');
const NO_MOBILE = process.argv.includes('--no-mobile');
const REPORT_NAME = ONLY_STANDALONE ? 'qa-standalone-report.json' : 'qa-report.json';
const INDEX_URL = pathToFileURL(path.join(ROOT, 'index.html')).href;
const STANDALONE_URL = pathToFileURL(path.join(ROOT, 'miniForestCamp-standalone.html')).href;
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const CHROME = CHROME_CANDIDATES.find((p) => existsSync(p));
if (!CHROME) { console.error('Chrome/Edge не найден. Задайте CHROME_PATH.'); process.exit(2); }

const report = {
  startedAt: new Date().toISOString(), chrome: CHROME, urls: {}, checks: [], failures: [],
  consoleErrors: [], pageErrors: [], failedRequests: [], networkRequests: [], data: {},
};
const logLines = [];
function say(s) { console.log(s); logLines.push(s); }
function check(name, ok, detail = '') {
  const row = { name, ok: !!ok, detail: String(detail || '') };
  report.checks.push(row);
  if (!ok) { report.failures.push(name + (detail ? ' — ' + detail : '')); say('  FAIL  ' + name + (detail ? ' — ' + detail : '')); }
  else say('  ok    ' + name + (detail ? ' — ' + detail : ''));
  return !!ok;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BROWSER_ARGS = [
  '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
  '--disable-dev-shm-usage', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--force-color-profile=srgb',
];
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: BROWSER_ARGS });

function attach(page, tag) {
  page.on('console', (m) => {
    if (m.type() === 'error') report.consoleErrors.push(tag + ': ' + m.text());
    if (m.type() === 'warning' && /WebGL|shader|three/i.test(m.text())) say('  warn[' + tag + ']: ' + m.text().slice(0, 180));
  });
  page.on('pageerror', (e) => report.pageErrors.push(tag + ': ' + e.message));
  page.on('requestfailed', (r) => report.failedRequests.push(tag + ': ' + r.url() + ' ' + (r.failure()?.errorText || '')));
  page.on('request', (r) => { if (r.url().startsWith('http')) report.networkRequests.push(tag + ': ' + r.url()); });
}

async function makePage(contextOpts, tag) {
  const context = await browser.newContext({ locale: 'ru-RU', ...contextOpts });
  const page = await context.newPage();
  attach(page, tag);
  return { context, page };
}

async function ready(page, tag) {
  await page.goto(tag === 'standalone' ? STANDALONE_URL : INDEX_URL, { waitUntil: 'load', timeout: 60000 });
  // Скриншот загрузчика, пока он ещё виден (если сборка успела — не критично).
  if (tag === 'desktop') {
    try {
      const visible = await page.evaluate(() => { const l = document.getElementById('loader'); return !!l && !l.hidden && !l.classList.contains('is-done'); });
      if (visible) await page.screenshot({ path: path.join(SHOTS, '00-loader.png') });
    } catch (e) { /* noop */ }
  }
  try {
    await page.waitForFunction(() => window.__MINIFOREST__ && window.__MINIFOREST__.ready(), null, { timeout: 90000 });
  } catch (e) {
    const diag = await page.evaluate(() => ({ err: window.__MINIFOREST__?.error?.(), step: document.getElementById('loaderStep')?.textContent, note: document.getElementById('loaderNote')?.textContent })).catch(() => null);
    say('  READY FAIL ' + JSON.stringify(diag));
    throw e;
  }
  await page.waitForFunction(() => { const l = document.getElementById('loader'); return !l || l.hidden || getComputedStyle(l).visibility === 'hidden'; }, null, { timeout: 8000 }).catch(() => {});
  await page.evaluate(() => window.__MINIFOREST__.setManual(true));
  await page.waitForTimeout(140);
}

async function advance(page, sec = 1.6, opts = {}) {
  await page.evaluate(([s, o]) => window.__MINIFOREST__.advance(s, o), [sec, { fps: 30, dom: true, ...opts }]);
}
async function clearToasts(page) {
  await page.evaluate(() => document.querySelectorAll('.toast').forEach((e) => e.remove()));
}
async function shot(page, name) {
  await page.evaluate(() => { const q = window.__MINIFOREST__; q.advance(0.034, { fps: 30, dom: true }); q.render(); });
  await page.waitForTimeout(380);
  await page.screenshot({ path: path.join(SHOTS, name) });
  say('  shot  ' + name);
}
async function resetOverview(page) {
  await page.evaluate(() => { const q = window.__MINIFOREST__; q.close(); q.closeModal(); q.setDpr(1.5); q.camera.goTo('overview', { immediate: true }); q.advance(0.2, { fps: 30, dom: true }); q.render(); });
  await clearToasts(page);
  await page.waitForTimeout(70);
}
async function openHotspot(page, id) {
  await page.evaluate(() => { const q = window.__MINIFOREST__; q.close(); q.closeModal(); q.camera.goTo('overview', { immediate: true }); q.advance(0.22, { fps: 30, dom: true }); });
  await clearToasts(page);
  await page.locator('#hotspots .hotspot[data-id="' + id + '"]').click();
  await advance(page, 1.85);
  await clearToasts(page);
  await page.waitForTimeout(70);
}
async function panelInfo(page) {
  return page.evaluate(() => {
    const p = document.querySelector('#panel'); if (!p) return null;
    const r = p.getBoundingClientRect();
    const actions = [...p.querySelectorAll('.action-btn')].map((b) => ({ id: b.dataset.action, label: b.querySelector('.action-label')?.textContent || '', disabled: b.disabled, visible: b.offsetParent !== null, rect: (() => { const q = b.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; })() }));
    return {
      open: p.classList.contains('is-open'), ariaHidden: p.getAttribute('aria-hidden'), title: p.querySelector('h2')?.textContent || '',
      num: p.querySelector('.panel-num')?.textContent || '', status: p.querySelector('#panelStatus')?.textContent || '',
      actions, rect: { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom },
      inView: r.x >= -1 && r.y >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1,
      scrollH: p.querySelector('#panelScroll')?.scrollHeight || 0, clientH: p.querySelector('#panelScroll')?.clientHeight || 0,
      appHasPanel: document.querySelector('#app').classList.contains('has-panel'),
    };
  });
}
async function stateOf(page) { return page.evaluate(() => JSON.parse(JSON.stringify(window.__MINIFOREST__.state))); }
async function clickAction(page, id) {
  await page.locator('#panel .action-btn[data-action="' + id + '"]').click();
  await page.waitForTimeout(90);
}
async function closePanel(page) {
  const btn = page.locator('#panel .panel-close');
  if (await btn.count()) { await btn.click(); await page.waitForTimeout(70); }
}
async function metrics(page) { return page.evaluate(() => window.__MINIFOREST__.render()); }

const results = { desktop: null, mobile: null, standalone: null };

// ============================ DESKTOP =========================================
if (!ONLY_STANDALONE) {
  say('\n=== DESKTOP 1440×900 · file://index.html ===');
  report.urls.index = INDEX_URL;
  const { context, page } = await makePage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, 'desktop');
  await ready(page, 'desktop');
  await page.evaluate(() => { const q = window.__MINIFOREST__; q.setDpr(1.5); q.advance(2.4, { fps: 30, dom: true }); q.render(); });
  await clearToasts(page);

  const boot = await page.evaluate(() => ({
    error: window.__MINIFOREST__.error(), ready: window.__MINIFOREST__.ready(),
    timings: window.__MINIFOREST__.timings,
    loaderHidden: (() => { const l = document.getElementById('loader'); return !!l && l.hidden; })(),
    title: document.title, brand: document.querySelector('.brand-title')?.textContent,
    hotspots: document.querySelectorAll('#hotspots .hotspot').length,
    timeBtns: [...document.querySelectorAll('.time-btn')].map((b) => b.dataset.mode),
    navBtns: [...document.querySelectorAll('.view-btn')].map((b) => b.dataset.view),
    state: JSON.parse(JSON.stringify(window.__MINIFOREST__.state)),
    three: window.__MINIFOREST__.renderer ? 'ok' : 'missing',
    webgl2: (() => { try { return window.__MINIFOREST__.renderer.capabilities.isWebGL2; } catch (e) { return false; } })(),
  }));
  results.desktop = { boot };
  report.data.desktop = results.desktop;
  check('Страница открыта по file:// без сервера и загрузилась', boot.ready && !boot.error, boot.error || boot.title);
  check('Загрузчик скрыт после готовности', boot.loaderHidden);
  check('WebGL2-рендерер создан', boot.three === 'ok' && boot.webgl2);
  check('Название и бренд на месте', boot.brand === 'Лесной кордон' && boot.title.includes('Лесной кордон'));
  check('8 меток, 3 режима времени, 5 ракурсов', boot.hotspots === 8 && boot.timeBtns.join(',') === 'day,sunset,night' && boot.navBtns.length === 5, boot.hotspots + ' / ' + boot.timeBtns.join(',') + ' / ' + boot.navBtns.join(','));
  check('Начальное состояние соответствует сценарию', boot.state.fireLit === true && boot.state.woodStock === 12 && boot.state.fish === 1 && boot.state.catTrust === 0 && boot.state.timeMode === 'sunset', JSON.stringify({ wood: boot.state.woodStock, fish: boot.state.fish, time: boot.state.timeMode }));
  await shot(page, '01-overview-sunset.png');

  const layout = await page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, right: b.right, bottom: b.bottom }; };
    const marks = [...document.querySelectorAll('#hotspots .hotspot')].filter((e) => !e.classList.contains('is-off')).map((e) => { const b = e.getBoundingClientRect(); return { id: e.dataset.id, x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; });
    return { sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight, brand: r('.brand'), controls: r('.top-controls'), nav: r('.view-nav'), marks, hint: document.querySelector('#controlsHint')?.textContent };
  });
  results.desktop.layout = layout;
  check('Нет горизонтального переполнения', layout.sw <= layout.iw + 1 && layout.sh <= layout.ih + 1, layout.sw + '×' + layout.sh);
  check('Шапка не перекрывает элементы управления', layout.brand && layout.controls && layout.brand.right < layout.controls.x + 2, layout.brand?.right + ' < ' + layout.controls?.x);
  check('Все 8 меток видны в обзоре', layout.marks.length === 8, layout.marks.map((m) => m.id).join(','));
  check('Нижняя навигация в пределах экрана', layout.nav && layout.nav.x >= 0 && layout.nav.right <= layout.iw && layout.nav.bottom <= layout.ih, JSON.stringify(layout.nav));

  // ---- Базовые метрики рендера -------------------------------------------------
  const baseStats = await page.evaluate(() => { const q = window.__MINIFOREST__; q.advance(0.05, { fps: 30, dom: true }); const st = q.render(); return { st, review: q.world.river ? 'river ok' : 'no river', lights: q.world.sky?.lights ? true : false }; });
  const st0 = baseStats.st;
  results.desktop.statsOverview = st0;
  check('Draw calls в разумном бюджете', st0.calls <= 1200, 'calls=' + st0.calls + ', triangles=' + st0.triangles + ', lights=' + st0.lights + ', programs=' + st0.programs);
  check('Треугольники в разумном бюджете', st0.triangles <= 1600000, String(st0.triangles));
  check('Источников света не больше 10', st0.lights <= 10, 'lights=' + st0.lights);
  check('Текстур и геометрий — умеренно', st0.textures <= 90 && st0.geometries <= 800, 'textures=' + st0.textures + ', geometries=' + st0.geometries);

  // ---- 01. Сруб: дверь и фонарь -------------------------------------------------
  await openHotspot(page, 'cabin');
  let pi = await panelInfo(page);
  check('Карточка «Сруб» открывается по клику на метку', pi && pi.open && pi.title === 'Сруб с крыльцом' && pi.num === '01', pi?.title);
  check('Карточка целиком в экране, действия видны', pi.inView && pi.actions.length === 2 && pi.actions.every((a) => a.visible), JSON.stringify(pi.rect));
  check('Кнопки сруба: дверь и фонарь', pi.actions.map((a) => a.id).join(',') === 'door,lantern');
  await shot(page, '02-cabin-panel.png');
  await clickAction(page, 'door');
  await advance(page, 0.9); await clearToasts(page); await shot(page, '03-cabin-door-open.png');
  let s = await stateOf(page);
  let api = await page.evaluate(() => ({ open: window.__MINIFOREST__.world.cabin.api.isDoorOpen(), lantern: window.__MINIFOREST__.world.cabin.api.isLanternOn() }));
  check('Действие «Отворить дверь» меняет состояние и 3D-API', s.doorOpen === true && api.open === true && s.journal.door === true);
  await clickAction(page, 'lantern');
  await advance(page, 0.4);
  s = await stateOf(page); api = await page.evaluate(() => ({ open: window.__MINIFOREST__.world.cabin.api.isDoorOpen(), lantern: window.__MINIFOREST__.world.cabin.api.isLanternOn() }));
  check('Фонарь выключается через API', s.lanternOn === false && api.lantern === false);
  await clickAction(page, 'lantern'); await advance(page, 0.3);
  s = await stateOf(page);
  check('Фонарь снова включается', s.lanternOn === true);
  await closePanel(page);
  check('Карточка закрывается', (await panelInfo(page)).open === false);

  // ---- 02. Костёр ---------------------------------------------------------------
  await openHotspot(page, 'campfire');
  pi = await panelInfo(page);
  check('Карточка «Костёр» и две кнопки', pi.open && pi.title === 'Костёр под треногой' && pi.num === '02' && pi.actions.length === 2, pi.title);
  await shot(page, '04-campfire.png');
  await clickAction(page, 'stoke'); await advance(page, 0.7); await clearToasts(page);
  s = await stateOf(page);
  let fireApi = await page.evaluate(() => window.__MINIFOREST__.world.campfire.api.isLit());
  check('«Подбросить дров»: расход дров, искры, огонь горит', s.woodStock === 11 && s.journal.stoke === true && s.fireLit === true && fireApi === true, 'wood=' + s.woodStock);
  await shot(page, '05-campfire-stoked.png');
  await clickAction(page, 'fire'); await advance(page, 0.9); await clearToasts(page);
  s = await stateOf(page); fireApi = await page.evaluate(() => window.__MINIFOREST__.world.campfire.api.isLit());
  check('Костёр тушится', s.fireLit === false && fireApi === false);
  await shot(page, '06-campfire-out.png');
  await clickAction(page, 'fire'); await advance(page, 0.8); await clearToasts(page);
  s = await stateOf(page); fireApi = await page.evaluate(() => window.__MINIFOREST__.world.campfire.api.isLit());
  check('Костёр снова разжигается', s.fireLit === true && fireApi === true);
  await closePanel(page);

  // ---- 03. Поленница ------------------------------------------------------------
  await openHotspot(page, 'woodpile');
  pi = await panelInfo(page);
  check('Карточка «Поленница» открывается', pi.open && pi.title === 'Поленница под навесом' && pi.num === '03', pi.title);
  await clickAction(page, 'chop'); await advance(page, 1.2); await clearToasts(page);
  s = await stateOf(page);
  check('«Наколоть дров» пополняет запас (+3)', s.woodStock === 14 && s.journal.chop === true, 'wood=' + s.woodStock);
  const chipsOk = await page.evaluate(() => {
    const chips = window.__MINIFOREST__.scene.getObjectByName('chipsFly');
    return chips.count > 0 && chips.instanceMatrix.count >= chips.count && chips.instanceMatrix.array.every(Number.isFinite);
  });
  check('После удара у каждой летящей щепки есть матрица', chipsOk);
  await clickAction(page, 'chop');
  check('Повтор до конца замаха не даёт лишних дров', (await stateOf(page)).woodStock === s.woodStock);
  await shot(page, '07-woodpile.png');
  await closePanel(page);

  // ---- 04. Бочка -----------------------------------------------------------------
  await openHotspot(page, 'barrel');
  pi = await panelInfo(page);
  check('Карточка «Бочка» открывается', pi.open && pi.title === 'Дождевая бочка' && pi.num === '04', pi.title);
  await clickAction(page, 'scoop'); await advance(page, 0.9); await clearToasts(page);
  s = await stateOf(page);
  check('«Зачерпнуть воды» уменьшает уровень воды', s.waterLiters === 36 && s.journal.scoop === true, 'water=' + s.waterLiters);
  await shot(page, '08-barrel.png');
  await clickAction(page, 'scoop');
  check('Повтор во время подъёма ковша не расходует воду', (await stateOf(page)).waterLiters === s.waterLiters);
  await page.locator('#rainBtn').click();
  await advance(page, 3.2);
  check('Под дождём вода прибывает в бочке и в карточке', (await stateOf(page)).waterLiters === 37 && (await panelInfo(page)).status.includes('37 л'));
  await advance(page, 36);
  check('Бочка не переливается', (await stateOf(page)).waterLiters === 48);
  await closePanel(page);
  await resetOverview(page);
  await shot(page, '28-rain.png');
  await page.locator('#rainBtn').click();
  await openHotspot(page, 'barrel');
  await clickAction(page, 'scoop');
  await advance(page, 4);
  check('После дождя расход воды снова постоянный', (await stateOf(page)).waterLiters === 46);
  await closePanel(page);

  // ---- 05. Кот Ерофей ------------------------------------------------------------
  await openHotspot(page, 'cat');
  pi = await panelInfo(page);
  check('Карточка «Кот Ерофей» открывается', pi.open && pi.title === 'Дикий кот Ерофей' && pi.num === '05', pi.title);
  const petBefore = pi.actions.find((a) => a.id === 'pet');
  check('«Погладить» заблокировано до угощения', petBefore && petBefore.disabled === true);
  await shot(page, '09-cat-before.png');
  await clickAction(page, 'feed');
  await page.waitForTimeout(120);
  await advance(page, 2.55); await clearToasts(page); await shot(page, '10a-cat-feeding.png');
  await advance(page, 2.8); await clearToasts(page); await shot(page, '10-cat-fed.png');
  s = await stateOf(page); pi = await panelInfo(page);
  const petAfter = pi.actions.find((a) => a.id === 'pet');
  check('Угощение рыбой: −1 рыба, доверие выросло, журнал отмечен', s.fish === 0 && s.catFed === 1 && s.catTrust >= 1 && s.journal.feed === true, 'fish=' + s.fish + ', trust=' + s.catTrust);
  check('После угощения «Погладить» доступно', petAfter && petAfter.disabled === false);
  await clickAction(page, 'pet'); await advance(page, 1.3); await clearToasts(page); await shot(page, '11-cat-petted.png');
  s = await stateOf(page);
  check('Поглаживание кота отмечает доверие и журнал', s.catTrust >= 2 && s.journal.pet === true, 'trust=' + s.catTrust);
  await closePanel(page);

  // ---- 06. Причал и рыбалка ------------------------------------------------------
  await openHotspot(page, 'dock');
  pi = await panelInfo(page);
  check('Карточка «Рыбацкий причал» открывается', pi.open && pi.title === 'Рыбацкий причал' && pi.num === '06', pi.title);
  await shot(page, '12-dock.png');
  await clickAction(page, 'cast');
  await page.waitForTimeout(150);
  const castStart = await page.evaluate(() => ({ fishing: window.__MINIFOREST__.state.fishing, disabled: document.querySelector('#panel [data-action="cast"]')?.disabled, label: document.querySelector('#panel [data-action="cast"] .action-label')?.textContent }));
  check('Заброс запускает состояние ловли и блокирует кнопку', castStart.fishing === 'casting' && castStart.disabled === true, JSON.stringify(castStart));
  await shot(page, '13-dock-casting.png');
  await page.evaluate(async () => { const q = window.__MINIFOREST__; q.advance(5.5, { fps: 30, dom: true }); await new Promise((r) => setTimeout(r, 90)); q.advance(0.5, { fps: 30, dom: true }); });
  await page.waitForTimeout(160);
  await clearToasts(page);
  s = await stateOf(page);
  check('Рыбалка завершается поимкой: +1 рыба, +1 в улове, журнал', s.fishing === 'idle' && s.fish === 1 && s.fishCaught === 1 && s.journal.fish === true, JSON.stringify({ fishing: s.fishing, fish: s.fish, caught: s.fishCaught }));
  await shot(page, '14-dock-caught.png');
  await closePanel(page);

  // ---- 07. Лодка -----------------------------------------------------------------
  await openHotspot(page, 'boat');
  pi = await panelInfo(page);
  check('Карточка «Лодка у мостков» открывается', pi.open && pi.title === 'Лодка у мостков' && pi.num === '07', pi.title);
  await clickAction(page, 'boat'); await advance(page, 4.4); await clearToasts(page); await shot(page, '15-boat-afloat.png');
  s = await stateOf(page); let boatApi = await page.evaluate(() => window.__MINIFOREST__.world.dock.api.isBoatAfloat());
  check('«Отвязать лодку»: лодка отходит, состояние и API совпадают', s.boatAfloat === true && boatApi === true && s.journal.boat === true);
  await clickAction(page, 'boat'); await advance(page, 4.4); await clearToasts(page);
  s = await stateOf(page); boatApi = await page.evaluate(() => window.__MINIFOREST__.world.dock.api.isBoatAfloat());
  check('«Причалить лодку» возвращает её к мосткам', s.boatAfloat === false && boatApi === false);
  await closePanel(page);

  // ---- 08. Тропа -----------------------------------------------------------------
  await openHotspot(page, 'trail');
  pi = await panelInfo(page);
  check('Карточка «Тропа в лес» открывается', pi.open && pi.title === 'Тропа в лес' && pi.num === '08', pi.title);
  await clickAction(page, 'trailLights'); await advance(page, 0.7); await clearToasts(page);
  s = await stateOf(page); let lightsApi = await page.evaluate(() => window.__MINIFOREST__.world.trail.api.areLightsOn());
  check('Фонарики на тропе гаснут', s.trailLights === false && lightsApi === false && s.journal.trail === true);
  await shot(page, '16-trail-lights-off.png');
  await clickAction(page, 'trailLights'); await advance(page, 0.7); await clearToasts(page);
  s = await stateOf(page); lightsApi = await page.evaluate(() => window.__MINIFOREST__.world.trail.api.areLightsOn());
  check('Фонарики на тропе снова зажигаются', s.trailLights === true && lightsApi === true);
  await closePanel(page);

  // ---- Время суток ----------------------------------------------------------------
  await resetOverview(page);
  await page.locator('.time-btn[data-mode="day"]').click();
  await advance(page, 4.2); await clearToasts(page); await shot(page, '17-day-overview.png');
  s = await stateOf(page);
  check('Переключатель «День» меняет состояние, небо и активную кнопку', s.timeMode === 'day' && (await page.evaluate(() => window.__MINIFOREST__.sky.api.getTimeMode())) === 'day' && (await page.evaluate(() => document.querySelector('.time-btn.is-active')?.dataset.mode)) === 'day');
  await page.locator('.time-btn[data-mode="night"]').click();
  await advance(page, 4.2); await clearToasts(page); await shot(page, '18-night-overview.png');
  s = await stateOf(page);
  check('Переключатель «Ночь» меняет состояние, небо и активную кнопку', s.timeMode === 'night' && (await page.evaluate(() => window.__MINIFOREST__.sky.api.getTimeMode())) === 'night' && (await page.evaluate(() => document.querySelector('.time-btn.is-active')?.dataset.mode)) === 'night');
  await openHotspot(page, 'campfire');
  await advance(page, 0.8); await clearToasts(page); await shot(page, '19-night-campfire.png');
  await closePanel(page);
  await resetOverview(page);
  await page.locator('.time-btn[data-mode="sunset"]').click();
  await advance(page, 4.2); await clearToasts(page);
  s = await stateOf(page);
  check('Возврат к закату', s.timeMode === 'sunset');

  // ---- Журнал и памятка ------------------------------------------------------------
  await page.locator('#journalBtn').click();
  await page.waitForTimeout(260);
  await clearToasts(page);
  await page.screenshot({ path: path.join(SHOTS, '20-journal.png') });
  say('  shot  20-journal.png');
  const journal = await page.evaluate(() => {
    const m = document.querySelector('#journalModal'); const c = m.querySelector('.modal-card'); const r = c.getBoundingClientRect();
    const tasks = [...m.querySelectorAll('.journal-task')];
    return { open: !m.hidden, title: m.querySelector('#journalTitle')?.textContent, tasks: tasks.length, done: tasks.filter((t) => t.classList.contains('is-done')).length, badge: document.querySelector('#journalBadge')?.textContent, inView: r.x >= 0 && r.y >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, fitsW: c.scrollWidth <= c.clientWidth + 1, card: { x: r.x, y: r.y, w: r.width, h: r.height } };
  });
  results.desktop.journal = journal;
  check('Журнал открывается и показывает 9 дел', journal.open && journal.tasks === 9 && journal.title === 'Дела на заимке', JSON.stringify({ tasks: journal.tasks, done: journal.done }));
  check('Все 9 дел отмечены после сценария', journal.done === 9 && journal.badge === '9/9', 'done=' + journal.done + ', badge=' + journal.badge);
  check('Журнал помещается в экран без горизонтального скролла', journal.inView && journal.fitsW, JSON.stringify(journal.card));
  await page.keyboard.press('Escape'); await page.waitForTimeout(180);
  check('Esc закрывает журнал', await page.evaluate(() => document.querySelector('#journalModal').hidden === true));
  await page.locator('#helpBtn').click(); await page.waitForTimeout(260);
  await page.screenshot({ path: path.join(SHOTS, '21-help.png') }); say('  shot  21-help.png');
  check('Памятка открывается', await page.evaluate(() => !document.querySelector('#helpModal').hidden && !!document.querySelector('#helpModal #helpTitle')));
  await page.keyboard.press('Escape'); await page.waitForTimeout(160);
  check('Esc закрывает памятку', await page.evaluate(() => document.querySelector('#helpModal').hidden === true));

  // ---- Камера: вкладка, перетаскивание, колесо --------------------------------------
  await page.locator('.view-btn[data-view="cabin"]').click();
  await advance(page, 1.9);
  let cam = await page.evaluate(() => ({ info: window.__MINIFOREST__.camera.getInfo(), active: document.querySelector('.view-btn.is-active')?.dataset.view }));
  check('Вкладка ракурса «Домик» двигает камеру', cam.info.view === 'cabin' && cam.active === 'cabin' && cam.info.tween === false, JSON.stringify(cam.info.position.map((v) => +v.toFixed(1))));
  const theta0 = cam.info.theta;
  await page.mouse.move(700, 470); await page.mouse.down(); await page.mouse.move(780, 490, { steps: 9 }); await page.mouse.up();
  await advance(page, 0.8);
  cam = await page.evaluate(() => window.__MINIFOREST__.camera.getInfo());
  check('Перетаскивание вращает камеру и переводит её в свободный режим', Math.abs(cam.theta - theta0) > 0.15 && cam.view === 'free', 'Δθ=' + (cam.theta - theta0).toFixed(2));
  const rad0 = cam.radius;
  await page.mouse.move(700, 470); await page.mouse.wheel(0, -420); await advance(page, 0.6);
  cam = await page.evaluate(() => window.__MINIFOREST__.camera.getInfo());
  check('Колесо приближает камеру', cam.radius < rad0 - 0.5, rad0.toFixed(1) + ' → ' + cam.radius.toFixed(1));

  // ---- Звук ------------------------------------------------------------------------
  await page.locator('#soundBtn').click(); await page.waitForTimeout(450);
  const sndOn = await page.evaluate(() => ({ on: window.__MINIFOREST__.state.soundOn, enabled: !!window.__MINIFOREST__.audio.enabled, pressed: document.querySelector('#soundBtn').getAttribute('aria-pressed') }));
  check('Кнопка звука включает WebAudio-эмбиент', sndOn.on === true && sndOn.enabled === true && sndOn.pressed === 'true', JSON.stringify(sndOn));
  await page.locator('#soundBtn').click(); await page.waitForTimeout(300);
  check('Кнопка звука выключает звук', (await stateOf(page)).soundOn === false);
  await clearToasts(page);

  // ---- CPU: логика и рендер ---------------------------------------------------------
  await resetOverview(page);
  const perf = await page.evaluate(() => {
    const q = window.__MINIFOREST__;
    q.advance(0.5, { fps: 30, dom: false });
    const t0 = performance.now(); q.advance(6, { fps: 30, dom: false }); const logicMs = performance.now() - t0;
    const t1 = performance.now(); q.advance(6, { fps: 30, dom: true }); const logicDomMs = performance.now() - t1;
    q.render();
    return { logicMs, logicDomMs, perSimSecond: logicMs / 6, steps: 180 };
  });
  results.desktop.perf = perf;
  const stats = await metrics(page);
  results.desktop.statsFinal = stats;
  await shot(page, '22-overview-final.png');
  check('Логика 6 секунд симуляции (180 шагов) укладывается в бюджет CPU', perf.logicMs < 700, perf.logicMs.toFixed(1) + ' мс; ' + perf.perSimSecond.toFixed(1) + ' мс/с симуляции');
  check('Логика с обновлением DOM тоже дешёвая', perf.logicDomMs < 1500, perf.logicDomMs.toFixed(1) + ' мс за 180 шагов');
  check('Итоговые draw calls / треугольники в бюджете', stats.calls <= 1200 && stats.triangles <= 1600000, 'calls=' + stats.calls + ', tris=' + stats.triangles + ', lights=' + stats.lights + ', textures=' + stats.textures + ', programs=' + stats.programs);
  await context.close();

  // ============================ MOBILE ========================================
  if (!NO_MOBILE) {
    say('\n=== MOBILE 390×844 · file://index.html ===');
    const mob = await makePage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, 'mobile');
    const mp = mob.page;
    await ready(mp, 'mobile');
    await mp.evaluate(() => { const q = window.__MINIFOREST__; q.setDpr(1.5); q.advance(2.4, { fps: 30, dom: true }); q.render(); });
    await clearToasts(mp);
    await shot(mp, '23-mobile-overview.png');
    const ml = await mp.evaluate(() => {
      const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), right: Math.round(b.right), bottom: Math.round(b.bottom) }; };
      const marks = [...document.querySelectorAll('#hotspots .hotspot')].filter((e) => !e.classList.contains('is-off')).map((e) => { const b = e.getBoundingClientRect(); return { id: e.dataset.id, x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; });
      return { sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight, brand: r('.brand'), controls: r('.top-controls'), time: r('#timeSwitch'), nav: r('.view-nav'), marks, labels: getComputedStyle(document.querySelector('.hotspot-label')).display, cw: document.querySelector('#stage').clientWidth, ch: document.querySelector('#stage').clientHeight, cam: window.__MINIFOREST__.camera.getInfo() };
    });
    results.mobile = { layout: ml };
    report.data.mobile = results.mobile;
    check('Мобильная вёрстка без горизонтального переполнения', ml.sw <= ml.iw + 1 && ml.sh <= ml.ih + 1 && ml.cw === 390 && ml.ch === 844, JSON.stringify({ sw: ml.sw, iw: ml.iw, canvas: ml.cw + '×' + ml.ch }));
    check('Мобильная шапка и переключатели в экране', ml.brand.x >= 0 && ml.controls.right <= ml.iw + 1 && ml.time.right <= ml.iw + 1 && ml.nav.x >= 0 && ml.nav.right <= ml.iw, JSON.stringify({ brand: ml.brand, controls: ml.controls, nav: ml.nav }));
    check('На мобильном доступны все восемь меток без подписей', ml.labels === 'none' && ml.marks.length === 8, 'visible pins=' + ml.marks.length);
    check('Мобильная камера начинает с отодвинутого обзора', ml.cam.view === 'overview' && ml.cam.radius > 30, 'radius=' + ml.cam.radius.toFixed(1));

    // Открываем кота на мобильном (ключевой сценарий с рыбой).
    await mp.locator('#hotspots .hotspot[data-id="cat"]').click();
    await advance(mp, 1.85); await clearToasts(mp); await mp.waitForTimeout(120);
    await shot(mp, '24-mobile-panel-cat.png');
    const mpPanel = await panelInfo(mp);
    results.mobile.panel = mpPanel;
    check('Мобильная карточка открывается как нижняя шторка', mpPanel.open && mpPanel.title === 'Дикий кот Ерофей' && mpPanel.rect.y > 100 && mpPanel.rect.bottom <= 845, JSON.stringify(mpPanel.rect));
    check('Мобильная карточка и кнопки не выходят за экран', mpPanel.inView && mpPanel.actions.every((a) => a.visible && a.rect.x >= 0 && a.rect.x + a.rect.w <= 391), mpPanel.actions.map((a) => a.id + ':' + Math.round(a.rect.y)).join(','));
    await clickAction(mp, 'feed');
    await advance(mp, 5.2); await clearToasts(mp); await mp.waitForTimeout(70);
    await shot(mp, '25-mobile-cat-fed.png');
    s = await stateOf(mp);
    check('Кормление кота работает на мобильном', s.fish === 0 && s.catTrust >= 1 && s.journal.feed === true);
    await closePanel(mp);
    check('Мобильная шторка закрывается, метки возвращаются', await mp.evaluate(() => !document.querySelector('#panel').classList.contains('is-open') && !document.querySelector('#app').classList.contains('has-panel')));

    await mp.locator('#journalBtn').click(); await mp.waitForTimeout(280);
    await mp.screenshot({ path: path.join(SHOTS, '26-mobile-journal.png') }); say('  shot  26-mobile-journal.png');
    const mj = await mp.evaluate(() => { const m = document.querySelector('#journalModal'); const c = m.querySelector('.modal-card'); const r = c.getBoundingClientRect(); return { open: !m.hidden, inView: r.x >= 0 && r.y >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, fitsW: c.scrollWidth <= c.clientWidth + 1, h: Math.round(r.height), scroll: c.scrollHeight <= c.clientHeight + 2 }; });
    check('Мобильный журнал открывается и вписан в экран', mj.open && mj.inView && mj.fitsW, JSON.stringify(mj));
    await mp.keyboard.press('Escape'); await mp.waitForTimeout(160);
    check('Мобильный журнал закрывается по Esc', await mp.evaluate(() => document.querySelector('#journalModal').hidden === true));
    results.mobile.errors = { console: report.consoleErrors.filter((e) => e.startsWith('mobile:')).length, page: report.pageErrors.filter((e) => e.startsWith('mobile:')).length };
    await mob.context.close();
  }

  // ============================ STANDALONE ====================================
  say('\n=== STANDALONE · miniForestCamp-standalone.html ===');
  const st = await makePage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, 'standalone');
  const sp = st.page;
  await ready(sp, 'standalone');
  await sp.evaluate(() => { const q = window.__MINIFOREST__; q.setDpr(1.5); q.advance(2.4, { fps: 30, dom: true }); q.render(); });
  await clearToasts(sp);
  await shot(sp, '27-standalone-overview.png');
  const standalone = await sp.evaluate(() => ({
    error: window.__MINIFOREST__.error(), ready: window.__MINIFOREST__.ready(),
    scripts: document.querySelectorAll('script[src]').length, links: document.querySelectorAll('link[rel="stylesheet"]').length,
    styles: document.querySelectorAll('style').length, inlineScripts: document.querySelectorAll('script:not([src])').length,
    hotspots: document.querySelectorAll('#hotspots .hotspot').length,
    state: JSON.parse(JSON.stringify(window.__MINIFOREST__.state)),
    externalRefs: [...document.querySelectorAll('[src],[href]')].map((e) => e.getAttribute('src') || e.getAttribute('href')).filter((u) => u && /^(https?:)?\/\//.test(u)).length,
    font: document.fonts.check('500 12px "Manrope"', 'Кордон'),
  }));
  results.standalone = standalone;
  report.data.standalone = standalone;
  report.urls.standalone = STANDALONE_URL;
  check('Standalone-файл открывается по file:// и готов', standalone.ready && !standalone.error, standalone.error || 'ok');
  check('Standalone не тянет внешние CSS/JS', standalone.scripts === 0 && standalone.links === 0 && standalone.inlineScripts >= 1 && standalone.styles >= 1, JSON.stringify({ scripts: standalone.scripts, links: standalone.links, styles: standalone.styles }));
  check('Standalone не содержит внешних ссылок', standalone.externalRefs === 0);
  check('В standalone 8 меток и локальный шрифт', standalone.hotspots === 8 && standalone.font === true, 'font=' + standalone.font);
  const stStats = await sp.evaluate(() => window.__MINIFOREST__.render());
  results.standalone.stats = stStats;
  check('Standalone рендерит сцену в бюджете', stStats.calls > 0 && stStats.calls <= 1200, 'calls=' + stStats.calls + ', tris=' + stStats.triangles);
  await st.context.close();
}

// ============================ ТОЛЬКО STANDALONE ===============================
if (ONLY_STANDALONE) {
  say('\n=== STANDALONE ONLY ===');
  report.urls.standalone = STANDALONE_URL;
  const st = await makePage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, 'standalone');
  const sp = st.page;
  await ready(sp, 'standalone');
  await sp.evaluate(() => { const q = window.__MINIFOREST__; q.setDpr(1.5); q.advance(2.4, { fps: 30, dom: true }); q.render(); });
  await clearToasts(sp);
  await shot(sp, '27-standalone-overview.png');
  const standalone = await sp.evaluate(() => ({
    error: window.__MINIFOREST__.error(), ready: window.__MINIFOREST__.ready(),
    scripts: document.querySelectorAll('script[src]').length, links: document.querySelectorAll('link[rel="stylesheet"]').length,
    styles: document.querySelectorAll('style').length, inlineScripts: document.querySelectorAll('script:not([src])').length,
    hotspots: document.querySelectorAll('#hotspots .hotspot').length,
    state: JSON.parse(JSON.stringify(window.__MINIFOREST__.state)),
    externalRefs: [...document.querySelectorAll('[src],[href]')].map((e) => e.getAttribute('src') || e.getAttribute('href')).filter((u) => u && /^(https?:)?\/\//.test(u)).length,
    font: document.fonts.check('500 12px "Manrope"', 'Кордон'),
  }));
  results.standalone = standalone;
  report.data.standalone = standalone;
  check('Standalone-файл открывается по file:// и готов', standalone.ready && !standalone.error, standalone.error || 'ok');
  check('Standalone не тянет внешние CSS/JS', standalone.scripts === 0 && standalone.links === 0 && standalone.inlineScripts >= 1 && standalone.styles >= 1, JSON.stringify({ scripts: standalone.scripts, links: standalone.links, styles: standalone.styles }));
  check('Standalone не содержит внешних ссылок', standalone.externalRefs === 0);
  check('В standalone 8 меток и локальный шрифт', standalone.hotspots === 8 && standalone.font === true, 'font=' + standalone.font);
  const stStats = await sp.evaluate(() => window.__MINIFOREST__.render());
  check('Standalone рендерит сцену в бюджете', stStats.calls > 0 && stStats.calls <= 1200, 'calls=' + stStats.calls + ', tris=' + stStats.triangles);
  await st.context.close();
}

// ============================ ОБЩИЕ ПРОВЕРКИ =================================
say('\n=== ОБЩИЕ ПРОВЕРКИ ===');
const totalHttp = report.networkRequests.length;
check('Во время работы нет HTTP(S)-запросов (всё офлайн)', totalHttp === 0, report.networkRequests.slice(0, 3).join(' | '));
check('Нет ошибок в консоли', report.consoleErrors.length === 0, report.consoleErrors.slice(0, 3).join(' | '));
check('Нет необработанных исключений страницы', report.pageErrors.length === 0, report.pageErrors.slice(0, 3).join(' | '));
check('Нет неудачных запросов ресурсов', report.failedRequests.length === 0, report.failedRequests.slice(0, 3).join(' | '));

report.finishedAt = new Date().toISOString();
report.passed = report.checks.filter((c) => c.ok).length;
report.total = report.checks.length;
report.log = logLines;
await writeFile(path.join(QA_DIR, REPORT_NAME), JSON.stringify(report, null, 2), 'utf8');
await writeFile(path.join(QA_DIR, 'qa-log.txt'), logLines.join('\n') + '\n', 'utf8');
say('\n=== ИТОГ: ' + report.passed + ' / ' + report.total + ' проверок пройдено ===');
if (report.failures.length) {
  say('Провалы:');
  for (const f of report.failures) say('  ✗ ' + f);
}
if (results.desktop?.statsOverview) {
  const d = results.desktop;
  say('Desktop: calls=' + d.statsOverview.calls + ', tris=' + d.statsOverview.triangles + ', lights=' + d.statsOverview.lights + ', textures=' + d.statsOverview.textures + ', programs=' + d.statsOverview.programs + '; CPU logic=' + (d.perf?.logicMs?.toFixed(1) ?? '—') + ' ms / 6 s sim; boot=' + (d.boot.timings.total ?? '—') + ' ms');
}
say('Отчёт: qa/' + REPORT_NAME);
await browser.close();
process.exit(report.failures.length ? 1 : 0);
