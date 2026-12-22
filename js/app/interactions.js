// miniForestCamp · js/app/interactions.js
// Состояние мира и все действия пользователя. UI только показывает и вызывает.
// Здесь же — журнал заимки, тосты, звук и синхронизация с API 3D-модулей.
import { HOTSPOT_MAP, JOURNAL_TASKS, TIME_MODES, HINTS } from './content.js';

export function createInitialState() {
  return {
    timeMode: 'sunset',
    soundOn: false,
    raining: false,
    lanternOn: true,
    doorOpen: false,
    fireLit: true,
    woodStock: 12,
    waterLiters: 38,
    fish: 1,
    fishCaught: 0,
    catFed: 0,
    catTrust: 0,
    trailLights: true,
    boatAfloat: false,
    fishing: 'idle',
    activeHotspot: null,
    panelOpen: false,
    journal: { door: false, stoke: false, chop: false, scoop: false, fish: false, feed: false, pet: false, boat: false, trail: false },
  };
}

const FISH_NAMES = ['окунь', 'карась', 'плотва', 'линь', 'ёрш', 'щука'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createInteractions(env) {
  const { state, world, camera, audio } = env;
  let rainSeconds = 0;
  let castInFlight = false;
  let fishIndex = 0;

  function ui() { return env.ui || null; }
  function toast(text, opts = {}) { ui()?.toast?.(text, opts); }
  function refresh() { ui()?.refreshAll?.(); }
  function flag(id) { if (id in state.journal) state.journal[id] = true; }

  function initWorld() {
    env.world.cabin?.api?.setDoor(state.doorOpen);
    env.world.cabin?.api?.setLantern(state.lanternOn);
    env.world.campfire?.api?.setLit(state.fireLit);
    env.world.trail?.api?.setLights(state.trailLights);
    env.world.dock?.api?.setBoatAfloat(state.boatAfloat);
    env.world.dock?.api?.setFishCount?.(state.fish);
    env.sky?.api?.setTimeMode(state.timeMode, true);
  }

  // ---- Доступные действия для карточки точки ------------------------------------
  function getActions(id) {
    const s = state;
    const woodLabel = s.woodStock > 0 ? 'Подбросить дров' : 'Дров нет — нужна поленница';
    switch (id) {
      case 'cabin':
        return [
          { id: 'door', label: s.doorOpen ? 'Прикрыть дверь' : 'Отворить дверь', primary: true, disabled: false, icon: 'door' },
          { id: 'lantern', label: s.lanternOn ? 'Погасить фонарь' : 'Зажечь фонарь', primary: false, disabled: false, icon: 'lantern' },
        ];
      case 'campfire':
        return [
          { id: 'stoke', label: woodLabel, primary: true, disabled: s.woodStock <= 0, icon: 'fire' },
          { id: 'fire', label: s.fireLit ? 'Потушить костёр' : 'Разжечь костёр', primary: false, disabled: false, icon: 'ember' },
        ];
      case 'woodpile':
        return [{ id: 'chop', label: 'Наколоть дров', primary: true, disabled: false, icon: 'axe', badge: '+3 полена' }];
      case 'barrel':
        return [{ id: 'scoop', label: 'Зачерпнуть воды', primary: true, disabled: s.waterLiters < 2, icon: 'drop', badge: '−2 л' }];
      case 'cat': {
        const noFish = s.fish <= 0;
        return [
          { id: 'feed', label: noFish ? 'Дать рыбу · улова нет' : 'Дать рыбу · улов ' + s.fish, primary: true, disabled: noFish, icon: 'fish', hint: noFish ? 'Сначала поймайте рыбу на причале.' : 'Ерофей любит свежую рыбу.' },
          { id: 'pet', label: 'Погладить Ерофея', primary: false, disabled: s.catTrust < 1, icon: 'heart', hint: s.catTrust < 1 ? 'Сначала угостите кота рыбой.' : 'Он уже вам доверяет.' },
        ];
      }
      case 'dock': {
        const busy = s.fishing !== 'idle' || castInFlight;
        return [{ id: 'cast', label: busy ? 'Поплавок на воде…' : (s.fishCaught > 0 ? 'Забросить удочку ещё раз' : 'Забросить удочку'), primary: true, disabled: busy, busy, icon: 'fish', badge: busy ? 'ждём клёва' : '+1 рыба' }];
      }
      case 'boat':
        return [{ id: 'boat', label: s.boatAfloat ? 'Причалить лодку' : 'Отвязать лодку', primary: true, disabled: false, icon: 'boat' }];
      case 'trail':
        return [{ id: 'trailLights', label: s.trailLights ? 'Погасить фонарики' : 'Зажечь фонарики', primary: true, disabled: false, icon: 'lantern' }];
      default:
        return [];
    }
  }

  // Короткая строка состояния для карточки.
  function getStatus(id) {
    const s = state;
    switch (id) {
      case 'cabin': return 'Дверь ' + (s.doorOpen ? 'открыта' : 'прикрыта') + ' · фонарь ' + (s.lanternOn ? 'горит' : 'погашен');
      case 'campfire': return (s.fireLit ? 'Огонь горит · уха кипит' : 'Угли тлеют · огонь погашен') + ' · дров ' + s.woodStock;
      case 'woodpile': return 'Запас дров: ' + s.woodStock + ' из 15';
      case 'barrel': return 'В бочке ' + s.waterLiters + ' л из 48';
      case 'cat': return 'Улов: ' + s.fish + ' · доверие ' + s.catTrust + '/3 · угощений ' + s.catFed;
      case 'dock': return s.fishing !== 'idle' ? 'Поплавок на воде — ждём поклёвки…' : 'Улов: ' + s.fish + ' · поймано за вечер: ' + s.fishCaught;
      case 'boat': return s.boatAfloat ? 'Лодка на воде, у поворота' : 'Лодка привязана у мостков';
      case 'trail': return 'Фонарики на тропе ' + (s.trailLights ? 'горят' : 'погашены');
      default: return '';
    }
  }

  function getJournal() {
    const tasks = JOURNAL_TASKS.map((t) => ({ ...t, done: !!state.journal[t.id] }));
    return { tasks, done: tasks.filter((t) => t.done).length, total: tasks.length };
  }

  // ---- Действия -----------------------------------------------------------------
  async function perform(id, actionId) {
    if (!HOTSPOT_MAP[id]) return { ok: false, reason: 'unknown' };
    const api = world[id]?.api || {};
    switch (actionId) {
      case 'door': {
        state.doorOpen = !state.doorOpen;
        api.setDoor?.(state.doorOpen);
        flag('door');
        audio.sfx.door();
        toast(state.doorOpen ? 'Дверь отворена. Из сеней тянет теплом и печным дымом.' : 'Дверь прикрыта. Заимка снова прячет тепло.', { tone: 'info' });
        refresh();
        return { ok: true };
      }
      case 'lantern': {
        state.lanternOn = !state.lanternOn;
        api.setLantern?.(state.lanternOn);
        audio.sfx.lantern();
        toast(state.lanternOn ? 'Фонарь у крыльца зажжён.' : 'Фонарь погашен — темнеет.', { tone: 'info' });
        refresh();
        return { ok: true };
      }
      case 'stoke': {
        if (state.woodStock <= 0) { toast(HINTS.noWood, { tone: 'warn' }); refresh(); return { ok: false, reason: 'no-wood' }; }
        state.woodStock -= 1;
        if (!state.fireLit) { state.fireLit = true; api.setLit?.(true); }
        api.stoke?.();
        flag('stoke');
        audio.sfx.stoke();
        toast('Полено легло в огонь — искры взлетели, уха забулькала громче.', { tone: 'good', icon: 'fire' });
        refresh();
        return { ok: true };
      }
      case 'fire': {
        state.fireLit = !state.fireLit;
        api.setLit?.(state.fireLit);
        if (state.fireLit) { audio.sfx.stoke(); toast('Костёр снова занялся. Пора ставить котелок ближе к жару.', { tone: 'good', icon: 'fire' }); }
        else { audio.sfx.extinguish(); toast('Костёр притушен. Угли ещё дышат белым дымком.', { tone: 'info' }); }
        refresh();
        return { ok: true };
      }
      case 'chop': {
        if (!api.chop()) return { ok: false, reason: 'busy' };
        const before = state.woodStock;
        state.woodStock = clamp(state.woodStock + 3, 0, 15);
        flag('chop');
        audio.sfx.chop();
        toast(before >= 15 ? HINTS.woodFull : 'Топор опустился на колоду — ещё три полена в запас.', { tone: 'good', icon: 'axe' });
        refresh();
        return { ok: true };
      }
      case 'scoop': {
        if (state.waterLiters < 2) { toast(HINTS.emptyBarrel, { tone: 'warn' }); return { ok: false, reason: 'no-water' }; }
        if (!api.scoop()) return { ok: false, reason: 'busy' };
        state.waterLiters -= 2;
        flag('scoop');
        audio.sfx.scoop();
        toast('Ковш воды — ледяная, отдаёт дубом. По бочке пошли круги.', { tone: 'good', icon: 'drop' });
        refresh();
        return { ok: true };
      }
      case 'feed': {
        if (state.fish <= 0) { toast(HINTS.noFish, { tone: 'warn' }); refresh(); return { ok: false, reason: 'no-fish' }; }
        const accepted = api.feed ? api.feed() : false;
        if (!accepted) { toast(HINTS.catBusy, { tone: 'info' }); return { ok: false, reason: 'busy' }; }
        state.fish -= 1;
        state.catFed += 1;
        state.catTrust = Math.max(1, clamp(state.catTrust + 1, 0, 3));
        flag('feed');
        audio.sfx.meow();
        world.dock?.api?.setFishCount?.(state.fish);
        // Мурчание — чуть позже, когда кот дойдёт до миски.
        setTimeout(() => { audio.sfx.purr(); }, 1500);
        toast('Ерофей принял рыбу. Кажется, теперь он вам доверяет.', { tone: 'good', icon: 'cat' });
        refresh();
        return { ok: true };
      }
      case 'pet': {
        if (state.catTrust < 1) { toast(HINTS.catNotReady, { tone: 'info' }); refresh(); return { ok: false, reason: 'trust' }; }
        api.pet?.();
        state.catTrust = clamp(state.catTrust + 1, 0, 3);
        flag('pet');
        audio.sfx.purr();
        audio.sfx.meow();
        toast('Ерофей жмурится и тихо урчит. Дикий кот всё-таки умеет быть домашним.', { tone: 'good', icon: 'heart' });
        refresh();
        return { ok: true };
      }
      case 'cast': {
        if (castInFlight || state.fishing !== 'idle') { toast(HINTS.fishBusy, { tone: 'info' }); return { ok: false, reason: 'busy' }; }
        castInFlight = true;
        state.fishing = 'casting';
        refresh();
        audio.sfx.splash();
        let caught = false;
        try {
          caught = !!(world.dock?.api?.cast && await world.dock.api.cast());
        } catch (e) {
          caught = false;
        }
        castInFlight = false;
        state.fishing = 'idle';
        if (caught) {
          state.fish += 1;
          state.fishCaught += 1;
          flag('fish');
          world.dock?.api?.setFishCount?.(state.fish);
          env.river?.api?.splash?.(5.95, 5.05, 1.2);
          audio.sfx.catch();
          const name = FISH_NAMES[fishIndex++ % FISH_NAMES.length];
          toast('Клёв! На крючке — ' + name + '. В ведре теперь ' + state.fish + ' рыбы.', { tone: 'good', icon: 'fish' });
        } else {
          toast('Поплавок вернулся пустым. Попробуйте ещё раз.', { tone: 'info', icon: 'fish' });
        }
        refresh();
        return { ok: caught };
      }
      case 'boat': {
        state.boatAfloat = !state.boatAfloat;
        api.setBoatAfloat?.(state.boatAfloat);
        if (state.boatAfloat) flag('boat');
        audio.sfx.boat();
        toast(state.boatAfloat ? 'Верёвка отдана — лодка медленно отходит по течению.' : 'Лодка снова причалена к мосткам.', { tone: 'info', icon: 'boat' });
        refresh();
        return { ok: true };
      }
      case 'trailLights': {
        state.trailLights = !state.trailLights;
        api.setLights?.(state.trailLights);
        flag('trail');
        audio.sfx.trail();
        toast(state.trailLights ? 'Фонарики на тропе зажглись — дорожка видна до самой делянки.' : 'Фонарики погасли. Тропа растворилась в сумерках.', { tone: 'info', icon: 'lantern' });
        refresh();
        return { ok: true };
      }
      default:
        return { ok: false, reason: 'unknown-action' };
    }
  }

  // ---- Время суток и звук --------------------------------------------------------
  function setTimeMode(mode, opts = {}) {
    if (!TIME_MODES.some((m) => m.id === mode)) return false;
    if (state.timeMode === mode) return true;
    state.timeMode = mode;
    env.sky?.api?.setTimeMode(mode, !!opts.immediate);
    if (typeof document !== 'undefined') document.body.dataset.time = mode;
    if (!opts.silent) {
      const tm = TIME_MODES.find((m) => m.id === mode);
      audio.sfx.ui();
      toast(tm ? tm.hint : 'Свет изменился.', { tone: 'info', icon: mode === 'night' ? 'moon' : mode === 'day' ? 'sun' : 'sunset' });
    }
    refresh();
    return true;
  }

  function setRain(on) {
    state.raining = on;
    audio.sfx.ui();
    toast(on ? 'Пошёл летний дождь. Вода с крыши стекает в бочку.' : 'Дождь стих.', { icon: 'drop' });
    refresh();
  }

  function updateRain(dt) {
    if (!state.raining || state.waterLiters >= 48) return;
    rainSeconds += dt;
    if (rainSeconds < 3) return;
    rainSeconds -= 3;
    state.waterLiters++;
    if (state.activeHotspot === 'barrel') ui().refreshPanelActions();
  }

  async function setSound(on) {
    state.soundOn = !!on;
    const ok = env.audio ? await env.audio.setEnabled(!!on) : false;
    if (on && !ok) {
      state.soundOn = false;
      toast('Звук недоступен в этом браузере.', { tone: 'warn' });
    } else if (!on) {
      toast('Звук выключен.', { tone: 'info' });
    } else {
      toast('Звук включён: река, ветер, птицы и треск костра.', { tone: 'info', icon: 'sound' });
    }
    refresh();
    return state.soundOn;
  }

  return { state, initWorld, getActions, getStatus, getJournal, perform, setTimeMode, setRain, updateRain, setSound };
}
