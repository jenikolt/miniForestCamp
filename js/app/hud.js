// miniForestCamp · js/app/hud.js
// Интерфейс: загрузчик, метки, карточка места, журнал, помощь, тосты и переключатели.
import {
  HOTSPOTS, HOTSPOT_MAP, TIME_MODES, CAMERA_NAV, JOURNAL_NOTES, HELP_SECTIONS, HINTS, BRAND, LOAD_STEPS,
} from './content.js';
import { ICON, icon } from './icons.js';

const JOURNAL_TARGET = {
  door: 'cabin', stoke: 'campfire', chop: 'woodpile', scoop: 'barrel', fish: 'dock',
  feed: 'cat', pet: 'cat', boat: 'boat', trail: 'trail',
};

export function createHud({ state, interactions, hotspots, camera, audio, env }) {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const app = $('#app');
  const stage = $('#stage');
  const panel = $('#panel');
  const timeSwitch = $('#timeSwitch');
  const viewNav = $('#viewNav');
  const modalRoot = $('#modalRoot');
  const toastsEl = $('#toasts');
  const loader = $('#loader');
  const soundBtn = $('#soundBtn');
  const rainBtn = $('#rainBtn');
  const journalBtn = $('#journalBtn');
  const helpBtn = $('#helpBtn');
  const brandHome = $('#brandHome');
  const journalBadge = $('#journalBadge');
  const controlsHint = $('#controlsHint');
  const captionTime = $('#captionTime');
  const captionWeather = $('#captionWeather');

  let activeModal = null;
  let lastFocus = null;
  let panelBusy = false;
  let toastSeq = 0;
  let lastHotspotTrigger = null;
  let loadingDone = false;
  let modalTimer = null;

  // ---- Статичные вставки --------------------------------------------------------
  $('.brand-mark').innerHTML = ICON.emblem;
  $('.loader-emblem').innerHTML = ICON.emblem;
  $('.loader-overline').textContent = BRAND.overline;
  $('.loader-title').textContent = BRAND.title;
  $('.loader-place').textContent = BRAND.place;
  $('.brand-overline').textContent = BRAND.overline;
  $('.brand-title').textContent = BRAND.title;
  $('.brand-sub').textContent = BRAND.place;
  $('.caption-main').textContent = BRAND.place;
  $('.caption-sub-text').textContent = 'летняя заимка';

  // ---- Переключатель времени суток ---------------------------------------------
  timeSwitch.innerHTML = TIME_MODES.map((m) =>
    '<button type="button" class="time-btn" data-mode="' + m.id + '" aria-pressed="false" title="' + m.hint + '">' +
    '<span class="time-ico">' + icon(m.id) + '</span><span class="time-label">' + m.label + '</span></button>'
  ).join('');

  // ---- Нижняя навигация по ракурсам ---------------------------------------------
  viewNav.innerHTML = CAMERA_NAV.map((n) =>
    '<button type="button" class="view-btn" data-view="' + n.view + '"><span class="view-num">' + n.num + '</span><span class="view-label">' + n.label + '</span></button>'
  ).join('');

  // ---- Модальные окна -----------------------------------------------------------
  modalRoot.innerHTML = [
    '<div class="modal" id="journalModal" role="dialog" aria-modal="true" aria-labelledby="journalTitle" hidden>',
    '  <div class="modal-backdrop" data-close-modal="1"></div>',
    '  <div class="modal-card journal-card" role="document"></div>',
    '</div>',
    '<div class="modal" id="helpModal" role="dialog" aria-modal="true" aria-labelledby="helpTitle" hidden>',
    '  <div class="modal-backdrop" data-close-modal="1"></div>',
    '  <div class="modal-card help-card" role="document"></div>',
    '</div>',
  ].join('\n');

  // ---- Тосты --------------------------------------------------------------------
  function toast(message, opts = {}) {
    if (!toastsEl || !message) return;
    while (toastsEl.children.length >= 3) toastsEl.firstElementChild?.remove();
    const tone = opts.tone || 'info';
    const el = document.createElement('div');
    el.className = 'toast toast--' + tone;
    el.setAttribute('role', 'status');
    const ico = opts.icon && ICON[opts.icon] ? opts.icon : 'leaf';
    el.innerHTML = '<span class="toast-icon">' + icon(ico) + '</span><span class="toast-text"></span>';
    $('.toast-text', el).textContent = message;
    toastsEl.appendChild(el);
    const id = ++toastSeq;
    el.dataset.toast = String(id);
    requestAnimationFrame(() => el.classList.add('is-in'));
    const dur = opts.duration ?? Math.min(6200, 3000 + message.length * 22);
    setTimeout(() => {
      el.classList.remove('is-in');
      el.classList.add('is-out');
      setTimeout(() => { el.remove(); }, 450);
    }, dur);
  }

  // ---- Карточка места ------------------------------------------------------------
  function panelTemplate(h) {
    const details = h.details.map((d) => '<div class="detail-row"><dt>' + d.k + '</dt><dd>' + d.v + '</dd></div>').join('');
    return [
      '<div class="panel-head">',
      '  <div class="panel-heading">',
      '    <span class="panel-eyebrow"><span class="panel-num">' + h.num + '</span><span class="panel-rule"></span><span>' + h.kicker + '</span></span>',
      '    <h2 id="panelTitle">' + h.title + '</h2>',
      '  </div>',
      '  <button type="button" class="panel-close icon-button" data-close-panel="1" aria-label="Закрыть карточку">' + icon('close') + '</button>',
      '</div>',
      '<div class="panel-scroll" id="panelScroll">',
      '  <p class="panel-lead">' + h.lead + '</p>',
      '  <p class="panel-body">' + h.body + '</p>',
      '  <dl class="panel-details">' + details + '</dl>',
      '  <p class="panel-tip"><span class="panel-tip-ico">' + icon('leaf') + '</span><span>' + h.tip + '</span></p>',
      '</div>',
      '<div class="panel-foot">',
      '  <div class="panel-status-row"><span class="status-label">Сейчас</span><span class="panel-status" id="panelStatus"></span></div>',
      '  <div class="panel-actions" id="panelActions"></div>',
      '  <p class="action-hint" id="actionHint"></p>',
      '</div>',
    ].join('\n');
  }

  function actionButton(a) {
    return '<button type="button" class="action-btn ' + (a.primary ? 'is-primary' : 'is-secondary') + (a.busy ? ' is-busy' : '') + '" data-action="' + a.id + '"' + (a.disabled ? ' disabled' : '') + (a.busy ? ' aria-busy="true"' : '') + '>' +
      '<span class="action-ico">' + icon(a.icon || 'spark') + '</span>' +
      '<span class="action-label">' + a.label + '</span>' +
      (a.badge ? '<span class="action-badge">' + a.badge + '</span>' : '') +
      (a.primary ? '<span class="action-arrow">' + icon('arrow') + '</span>' : '') +
      '</button>';
  }

  function refreshPanelActions() {
    if (!state.panelOpen || !state.activeHotspot) return;
    const id = state.activeHotspot;
    const actions = interactions.getActions(id);
    const status = interactions.getStatus(id);
    const statusEl = $('#panelStatus');
    const actionsEl = $('#panelActions');
    const hintEl = $('#actionHint');
    if (statusEl) statusEl.textContent = status;
    if (actionsEl) {
      actionsEl.innerHTML = actions.map((a) => actionButton(panelBusy ? { ...a, disabled: true, busy: a.busy || true } : a)).join('');
    }
    if (hintEl) {
      const hints = actions.filter((a) => a.disabled && a.hint).map((a) => a.hint);
      hintEl.textContent = hints.join(' ');
      hintEl.style.display = hints.length ? '' : 'none';
    }
    panel.dataset.hotspot = id;
  }

  function openHotspot(id, opts = {}) {
    const h = HOTSPOT_MAP[id];
    if (!h) return;
    if (activeModal) closeModal({ restoreFocus: false });
    panelBusy = false;
    state.activeHotspot = id;
    state.panelOpen = true;
    hotspots.setActive(id);
    hotspots.setVisible(true);
    panel.innerHTML = panelTemplate(h);
    panel.scrollTop = 0;
    panel.classList.add('is-open');
    panel.removeAttribute('aria-hidden');
    panel.inert = false;
    app.classList.add('has-panel');
    refreshPanelActions();
    if (opts.fromNav !== true) camera.goTo(h.camera);
    camera.setPanelLift(1);
    if (!opts.silent) audio.sfx.ui();
    const sc = $('#panelScroll'); if (sc) sc.scrollTop = 0;
    if (document.activeElement && document.activeElement.classList?.contains('hotspot')) lastHotspotTrigger = document.activeElement;
    const closeBtn = $('.panel-close', panel);
    if (closeBtn && !opts.keepFocus) closeBtn.focus({ preventScroll: true });
  }

  function closePanel(opts = {}) {
    if (!state.panelOpen) return;
    state.panelOpen = false;
    state.activeHotspot = null;
    panel.classList.remove('is-open');
    panel.setAttribute('aria-hidden', 'true');
    panel.inert = true;
    app.classList.remove('has-panel');
    hotspots.setActive(null);
    camera.setPanelLift(0);
    if (!opts.silent) audio.sfx.ui();
    if (lastHotspotTrigger && document.contains(lastHotspotTrigger) && opts.restoreFocus !== false) {
      try { lastHotspotTrigger.focus({ preventScroll: true }); } catch (e) { /* noop */ }
    }
    lastHotspotTrigger = null;
  }

  async function handleAction(actionId, button) {
    if (panelBusy || !state.activeHotspot) return;
    const id = state.activeHotspot;
    panelBusy = true;
    $$('.action-btn', panel).forEach((b) => { b.disabled = true; });
    button?.classList.add('is-loading');
    try {
      await interactions.perform(id, actionId);
    } finally {
      panelBusy = false;
      refreshPanelActions();
    }
  }

  // ---- Модальные окна: журнал и помощь --------------------------------------------
  function lockModal(name) {
    activeModal = name;
    const el = $('#' + name + 'Modal');
    if (!el) return;
    el.hidden = false;
    app.classList.add('has-modal');
    document.body.classList.add('has-modal');
    clearTimeout(modalTimer);
    const closeBtn = $('.modal-close', el);
    if (closeBtn) closeBtn.focus({ preventScroll: true });
  }

  function closeModal(opts = {}) {
    if (!activeModal) return;
    const el = $('#' + activeModal + 'Modal');
    if (el) el.hidden = true;
    activeModal = null;
    app.classList.remove('has-modal');
    document.body.classList.remove('has-modal');
    if (opts.restoreFocus !== false && lastFocus && document.contains(lastFocus)) {
      try { lastFocus.focus({ preventScroll: true }); } catch (e) { /* noop */ }
    }
    lastFocus = null;
  }

  function openJournal() {
    lastFocus = document.activeElement;
    renderJournal();
    lockModal('journal');
    audio.sfx.ui();
  }

  function journalTaskRow(t) {
    const target = JOURNAL_TARGET[t.id] || 'cabin';
    return '<button type="button" class="journal-task' + (t.done ? ' is-done' : '') + '" data-journal-target="' + target + '">' +
      '<span class="task-check">' + (t.done ? icon('check') : '') + '</span>' +
      '<span class="task-body"><span class="task-label">' + t.label + '</span><span class="task-hint">' + t.hint + '</span></span>' +
      '<span class="task-go">' + icon('arrow') + '</span></button>';
  }

  function renderJournal() {
    const modal = $('#journalModal');
    if (!modal) return;
    const j = interactions.getJournal();
    const pct = Math.round((j.done / j.total) * 100);
    const card = $('.modal-card', modal);
    const doneTxt = j.done === 0 ? 'Пока ничего не отмечено. Начните с костра.' : j.done === j.total ? 'Все дела переделаны — можно просто смотреть на огонь.' : 'Хорошее начало. Ещё немного — и вечер удался.';
    const monthly = 'Июль · Тихая заводь';
    card.innerHTML = [
      '<div class="modal-head">',
      '  <div>',
      '    <p class="modal-eyebrow">ПОЛЕВОЙ ЖУРНАЛ · ' + monthly.toUpperCase() + '</p>',
      '    <h2 id="journalTitle">Дела на заимке</h2>',
      '  </div>',
      '  <button type="button" class="modal-close icon-button" data-close-modal="1" aria-label="Закрыть журнал">' + icon('close') + '</button>',
      '</div>',
      '<div class="journal-layout">',
      '  <section class="journal-main" aria-label="Список дел">',
      '    <div class="journal-progress">',
      '      <div class="journal-ring" style="--p:' + pct + '"><span>' + j.done + '<small>/' + j.total + '</small></span></div>',
      '      <div class="journal-progress-text"><strong>' + (j.done === j.total ? 'Вечер удался' : 'Освоено ' + pct + '%') + '</strong><span>' + doneTxt + '</span></div>',
      '    </div>',
      '    <div class="journal-tasks">' + j.tasks.map(journalTaskRow).join('') + '</div>',
      '  </section>',
      '  <aside class="journal-side">',
      '    <div class="journal-side-block">',
      '      <p class="side-title">Заметки на полях</p>',
      '      <ol class="journal-notes">' + JOURNAL_NOTES.map((n) => '<li>' + n + '</li>').join('') + '</ol>',
      '    </div>',
      '    <div class="journal-side-block journal-stats">',
      '      <p class="side-title">Сейчас на заимке</p>',
      '      <div class="stat-grid">',
      '        <div><span>В бочке</span><strong>' + state.waterLiters + ' л</strong></div>',
      '        <div><span>Дров</span><strong>' + state.woodStock + ' шт.</strong></div>',
      '        <div><span>Улов</span><strong>' + state.fish + ' рыб.</strong></div>',
      '        <div><span>Ерофей</span><strong>' + (state.catTrust >= 2 ? 'друг' : state.catTrust === 1 ? 'доверяет' : 'присматривается') + '</strong></div>',
      '      </div>',
      '    </div>',
      '  </aside>',
      '</div>',
      '<div class="modal-foot">',
      '  <span class="modal-foot-note">' + icon('info') + ' Записи живут до перезагрузки страницы. Нажмите на дело, чтобы перейти к месту.</span>',
      '  <button type="button" class="modal-primary" data-close-modal="1">Вернуться к закату' + icon('arrow') + '</button>',
      '</div>',
    ].join('\n');
  }

  function openHelp() {
    lastFocus = document.activeElement;
    renderHelp();
    lockModal('help');
    audio.sfx.ui();
  }

  function renderHelp() {
    const modal = $('#helpModal');
    if (!modal) return;
    const card = $('.modal-card', modal);
    card.innerHTML = [
      '<div class="modal-head">',
      '  <div>',
      '    <p class="modal-eyebrow">ПАМЯТКА ГОСТЮ ЗАИМКИ</p>',
      '    <h2 id="helpTitle">Как осмотреться</h2>',
      '  </div>',
      '  <button type="button" class="modal-close icon-button" data-close-modal="1" aria-label="Закрыть памятку">' + icon('close') + '</button>',
      '</div>',
      '<div class="help-grid">',
      HELP_SECTIONS.map((sec, i) => '<section class="help-section"><span class="help-num">0' + (i + 1) + '</span><h3>' + sec.title + '</h3><ul>' + sec.lines.map((l) => '<li>' + icon('leaf') + '<span>' + l + '</span></li>').join('') + '</ul></section>').join(''),
      '</div>',
      '<div class="modal-foot">',
      '  <span class="modal-foot-note">' + icon('spark') + ' Совет: включите звук и ночь — тогда заимка выглядит совсем иначе.</span>',
      '  <button type="button" class="modal-primary" data-close-modal="1">Понятно, иду смотреть' + icon('arrow') + '</button>',
      '</div>',
    ].join('\n');
  }

  // ---- Обновление состояний -------------------------------------------------------
  function refreshTime() {
    const mode = state.timeMode;
    document.body.dataset.time = mode;
    $$('.time-btn', timeSwitch).forEach((b) => {
      const on = b.dataset.mode === mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const tm = TIME_MODES.find((m) => m.id === mode) || TIME_MODES[1];
    if (captionTime) captionTime.textContent = tm.time;
    rainBtn.setAttribute('aria-pressed', String(state.raining));
    if (captionWeather) captionWeather.textContent = state.raining ? 'летний дождь' : tm.weather;
  }

  function refreshSound() {
    if (!soundBtn) return;
    soundBtn.classList.toggle('is-on', !!state.soundOn);
    soundBtn.setAttribute('aria-pressed', state.soundOn ? 'true' : 'false');
    soundBtn.setAttribute('aria-label', state.soundOn ? 'Выключить звук' : 'Включить звук');
    const lbl = $('.chip-label', soundBtn);
    if (lbl) lbl.textContent = state.soundOn ? 'Звук вкл.' : 'Звук';
    const icoEl = $('.chip-ico', soundBtn);
    if (icoEl) icoEl.innerHTML = icon(state.soundOn ? 'soundOn' : 'soundOff');
  }

  function refreshJournalBadge() {
    const j = interactions.getJournal();
    if (journalBadge) journalBadge.textContent = j.done + '/' + j.total;
    if (journalBtn) {
      journalBtn.classList.toggle('has-progress', j.done > 0);
      journalBtn.classList.toggle('is-complete', j.done === j.total && j.total > 0);
      journalBtn.setAttribute('aria-label', 'Журнал заимки: выполнено ' + j.done + ' из ' + j.total);
    }
  }

  function refreshHint() {
    if (!controlsHint) return;
    controlsHint.textContent = window.innerWidth < 760 ? HINTS.dragMobile : HINTS.dragDesktop;
  }

  function refreshAll() {
    refreshTime();
    refreshSound();
    refreshJournalBadge();
    refreshPanelActions();
    refreshHint();
    if (activeModal === 'journal') renderJournal();
  }

  // ---- Камера и навигация ---------------------------------------------------------
  function onCameraView(view) {
    $$('.view-btn', viewNav).forEach((b) => {
      const on = b.dataset.view === view;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  function goToView(view) {
    audio.sfx.ui();
    if (state.panelOpen) closePanel({ silent: true, restoreFocus: false });
    hotspots.setVisible(true);
    camera.goTo(view);
  }

  // ---- События ------------------------------------------------------------------
  timeSwitch.addEventListener('click', (e) => {
    const btn = e.target.closest('.time-btn');
    if (!btn || !btn.dataset.mode) return;
    if (btn.dataset.mode === state.timeMode) return;
    interactions.setTimeMode(btn.dataset.mode);
    refreshAll();
  });

  viewNav.addEventListener('click', (e) => {
    const btn = e.target.closest('.view-btn');
    if (!btn) return;
    goToView(btn.dataset.view);
  });

  rainBtn.addEventListener('click', () => interactions.setRain(!state.raining));

  soundBtn.addEventListener('click', async () => {
    await interactions.setSound(!state.soundOn);
    refreshAll();
  });

  journalBtn.addEventListener('click', openJournal);
  helpBtn.addEventListener('click', openHelp);

  brandHome.addEventListener('click', () => {
    audio.sfx.ui();
    if (activeModal) closeModal();
    if (state.panelOpen) closePanel({ silent: true, restoreFocus: false });
    camera.goTo('overview');
  });

  panel.addEventListener('click', (e) => {
    if (e.target.closest('[data-close-panel]')) { closePanel(); return; }
    const btn = e.target.closest('[data-action]');
    if (btn && !btn.disabled) handleAction(btn.dataset.action, btn);
  });

  modalRoot.addEventListener('click', (e) => {
    const close = e.target.closest('[data-close-modal]');
    if (close) { closeModal(); return; }
    const task = e.target.closest('.journal-task');
    if (task) {
      const target = task.dataset.journalTarget;
      closeModal({ restoreFocus: false });
      if (target) openHotspot(target);
    }
  });

  // Клик по пустой сцене (без перетаскивания) закрывает карточку.
  let downX = 0, downY = 0, downT = 0;
  stage.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; downT = performance.now(); });
  stage.addEventListener('pointerup', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (state.panelOpen && Math.hypot(e.clientX - downX, e.clientY - downY) < 6 && performance.now() - downT < 450) closePanel({ silent: true });
  });

  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    if (e.key === 'Escape') {
      if (activeModal) { e.preventDefault(); closeModal(); }
      else if (state.panelOpen) { e.preventDefault(); closePanel(); }
      return;
    }
    if (activeModal) {
      if (e.key === 'Tab') {
        const modal = $('#' + activeModal + 'Modal');
        const items = $$('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])', modal).filter((el) => el.offsetParent !== null);
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
      return;
    }
    if (/^[1-8]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const h = HOTSPOTS[Number(e.key) - 1];
      if (h) { e.preventDefault(); openHotspot(h.id); }
    } else if (e.key === '?' || e.key === 'h' || e.key === 'р' || e.key === 'Р') {
      e.preventDefault(); openHelp();
    } else if (e.key === 'j' || e.key === 'о' || e.key === 'О') {
      e.preventDefault(); openJournal();
    }
  });

  window.addEventListener('resize', refreshHint);

  // ---- Загрузчик ------------------------------------------------------------------
  function setLoading(progress, stepIndex = 0) {
    const p = Math.max(0, Math.min(1, progress));
    const step = Math.min(7, Math.max(0, stepIndex));
    const fill = $('#loaderFill'); const pct = $('#loaderPercent'); const label = $('#loaderStep'); const note = $('#loaderNote');
    if (fill) fill.style.width = (p * 100).toFixed(1) + '%';
    if (pct) pct.textContent = Math.round(p * 100) + '%';
    if (label) label.textContent = step === 7 && p >= 1 ? 'Готово — заходите' : (LOAD_STEPS[step]?.label || '') + '…';
    if (note) note.textContent = LOAD_STEPS[step]?.note || '';
    const prog = $('#loaderProgress'); if (prog) prog.setAttribute('aria-valuenow', String(Math.round(p * 100)));
  }

  function finishLoading() {
    if (loadingDone) return;
    loadingDone = true;
    setLoading(1, 7);
    document.body.dataset.ready = 'true';
    app.classList.add('is-ready');
    if (loader) { loader.classList.add('is-done'); loader.setAttribute('aria-hidden', 'true'); }
    setTimeout(() => { if (loader) loader.hidden = true; }, 1050);
    setTimeout(() => {
      if (state.panelOpen || activeModal) return;
      toast('Закат над Тихой заводью. Нажмите на метку — начнём осмотр.', { tone: 'info', icon: 'sunset', duration: 5600 });
    }, 1150);
  }

  // ---- Старт ----------------------------------------------------------------------
  setLoading(0, 0);
  refreshAll();
  if (camera?.getInfo) onCameraView(camera.getInfo().view);

  return {
    toast, setLoading, finishLoading, refreshAll, refreshPanelActions,
    openHotspot, closePanel, openJournal, openHelp, closeModal, goToView, onCameraView,
    get activeModal() { return activeModal; },
    get panelBusy() { return panelBusy; },
  };
}

