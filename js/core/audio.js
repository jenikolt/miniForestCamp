// miniForestCamp · js/core/audio.js
// Живой звук без файлов: WebAudio синтезирует реку, ветер, птиц, треск костра,
// а также короткие эффекты для действий. По умолчанию звук выключен.

function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

export function createAudio() {
  let ac = null;
  let master = null, ambBus = null, sfxBus = null;
  let noiseBuf = null;
  let enabled = false;
  let started = false;
  let riverGain = null, windGain = null, padGain = null;
  let rainGain, raining = false;
  let birdTimer = 2.2, crackleTimer = 0.4, cricketTimer = 0.8, dropTimer = 1.2;
  let rnd = 12345;
  const next = () => { rnd = (rnd * 16807) % 2147483647; return (rnd - 1) / 2147483646; };

  function setup() {
    if (ac) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ac = new AC();
      master = ac.createGain(); master.gain.value = 0.0001;
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 22; comp.ratio.value = 5; comp.attack.value = 0.01; comp.release.value = 0.25;
      master.connect(comp); comp.connect(ac.destination);
      ambBus = ac.createGain(); ambBus.gain.value = 1; ambBus.connect(master);
      sfxBus = ac.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);

      // Буфер белого шума (2 секунды) — основа для воды, ветра, огня.
      const len = Math.floor(ac.sampleRate * 2);
      noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      // --- Река: розоватый шум через полосовой фильтр ---
      const riverSrc = ac.createBufferSource(); riverSrc.buffer = noiseBuf; riverSrc.loop = true;
      const rBP = ac.createBiquadFilter(); rBP.type = 'bandpass'; rBP.frequency.value = 820; rBP.Q.value = 0.55;
      const rLP = ac.createBiquadFilter(); rLP.type = 'lowpass'; rLP.frequency.value = 2300;
      riverGain = ac.createGain(); riverGain.gain.value = 0.0001;
      riverSrc.connect(rBP); rBP.connect(rLP); rLP.connect(riverGain); riverGain.connect(ambBus);
      const rLfo = ac.createOscillator(); rLfo.frequency.value = 0.13;
      const rLfoGain = ac.createGain(); rLfoGain.gain.value = 0.014;
      rLfo.connect(rLfoGain); rLfoGain.connect(riverGain.gain);
      rLfo.start(); riverSrc.start();
      riverGain.gain.setTargetAtTime(0.05, ac.currentTime, 0.7);

      // --- Ветер: низкочастотный шум ---
      const windSrc = ac.createBufferSource(); windSrc.buffer = noiseBuf; windSrc.loop = true; windSrc.playbackRate.value = 0.82;
      const wLP = ac.createBiquadFilter(); wLP.type = 'lowpass'; wLP.frequency.value = 320; wLP.Q.value = 0.7;
      windGain = ac.createGain(); windGain.gain.value = 0.0001;
      windSrc.connect(wLP); wLP.connect(windGain); windGain.connect(ambBus);
      const wLfo = ac.createOscillator(); wLfo.frequency.value = 0.085;
      const wLfoGain = ac.createGain(); wLfoGain.gain.value = 0.016;
      wLfo.connect(wLfoGain); wLfoGain.connect(windGain.gain);
      wLfo.start(); windSrc.start();
      windGain.gain.setTargetAtTime(0.034, ac.currentTime, 0.8);

      // Шорох дождя в листве, выше по частоте, чем шум реки.
      const rain = ac.createBufferSource();
      rain.buffer = noiseBuf; rain.loop = true; rain.playbackRate.value = 1.14;
      const canopy = ac.createBiquadFilter();
      canopy.type = 'bandpass'; canopy.frequency.value = 3700; canopy.Q.value = 0.58;
      rainGain = ac.createGain(); rainGain.gain.value = 0;
      rain.connect(canopy).connect(rainGain).connect(ambBus);
      rain.start();

      // --- Тихий тёплый пэд (две ноты) ---
      padGain = ac.createGain(); padGain.gain.value = 0.0001; padGain.connect(ambBus);
      for (const [f, v] of [[midi(50), 0.016], [midi(57), 0.012], [midi(62), 0.007]]) {
        const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
        const g = ac.createGain(); g.gain.value = v;
        o.connect(g); g.connect(padGain); o.start();
        const lfo = ac.createOscillator(); lfo.frequency.value = 0.05 + next() * 0.04;
        const lg = ac.createGain(); lg.gain.value = v * 0.55; lfo.connect(lg); lg.connect(g.gain); lfo.start();
      }
      padGain.gain.setTargetAtTime(0.032, ac.currentTime, 1.2);
      started = true;
      return true;
    } catch (e) {
      ac = null;
      return false;
    }
  }

  async function setEnabled(on) {
    enabled = !!on;
    if (enabled) {
      if (!setup()) { enabled = false; return false; }
      try { if (ac.state === 'suspended') await ac.resume(); } catch (e) { /* noop */ }
      master.gain.cancelScheduledValues(ac.currentTime);
      master.gain.setTargetAtTime(0.8, ac.currentTime, 0.22);
    } else if (ac) {
      master.gain.cancelScheduledValues(ac.currentTime);
      master.gain.setTargetAtTime(0.0001, ac.currentTime, 0.16);
    }
    return enabled;
  }

  // Короткий шумовой всплеск с огибающей.
  function noiseBurst({ dur = 0.25, type = 'bandpass', freq = 1000, q = 0.8, gain = 0.15, attack = 0.005, when = 0, bus = sfxBus, sweepTo = 0, pan = 0 }) {
    if (!ac || !enabled) return;
    const t0 = ac.currentTime + when;
    const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    src.playbackRate.value = 0.8 + next() * 0.4;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), t0 + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g);
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(bus); }
    else g.connect(bus);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }

  function tone({ freq = 440, freqTo = 0, type = 'sine', dur = 0.2, gain = 0.08, when = 0, attack = 0.008, bus = sfxBus, pan = 0 }) {
    if (!ac || !enabled) return;
    const t0 = ac.currentTime + when;
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (freqTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), t0 + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(bus); }
    else g.connect(bus);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  function birdChirp() {
    if (!ac || !enabled) return;
    const base = 1900 + next() * 1400;
    const n = 2 + Math.floor(next() * 3);
    const pan = next() * 1.4 - 0.7;
    for (let i = 0; i < n; i++) {
      const w = i * (0.085 + next() * 0.03);
      tone({ freq: base * (0.92 + next() * 0.2), freqTo: base * (1.2 + next() * 0.35), dur: 0.075 + next() * 0.05, gain: 0.022 + next() * 0.015, when: w, pan, attack: 0.012 });
    }
  }

  function cricketChirp() {
    if (!ac || !enabled) return;
    const base = 3900 + next() * 500;
    for (let i = 0; i < 4; i++) {
      tone({ freq: base, dur: 0.035, gain: 0.008, when: i * 0.075, pan: next() * 1.2 - 0.6, attack: 0.008 });
    }
  }

  function fireCrackle() {
    if (!ac || !enabled || !noiseBuf) return;
    const n = 1 + Math.floor(next() * 3);
    for (let i = 0; i < n; i++) {
      noiseBurst({ dur: 0.025 + next() * 0.05, type: 'bandpass', freq: 900 + next() * 2600, q: 1.2 + next() * 2.0, gain: 0.022 + next() * 0.045, when: next() * 0.16, pan: -0.45 + next() * 0.25, attack: 0.002 });
    }
  }

  function waterDrop() {
    if (!ac || !enabled) return;
    const base = 700 + next() * 500;
    tone({ freq: base, freqTo: base * 1.9, dur: 0.12, gain: 0.035, when: next() * 0.1, pan: 0.28, attack: 0.004 });
  }

  function update(dt, state) {
    if (!started || !enabled || !ac) return;
    const d = Math.min(dt, 0.1);
    if (raining !== state.raining) {
      raining = state.raining;
      rainGain.gain.setTargetAtTime(raining ? 0.055 : 0, ac.currentTime, 0.45);
    }
    birdTimer -= d;
    if (birdTimer <= 0) {
      const hour = state?.timeMode === 'night' ? 0.25 : 1;
      if (!raining && next() < 0.9 * hour) birdChirp();
      birdTimer = 2.4 + next() * 4.8;
    }
    if (state?.fireLit) {
      crackleTimer -= d;
      if (crackleTimer <= 0) { fireCrackle(); crackleTimer = 0.28 + next() * 0.95; }
    }
    if (state?.timeMode === 'night') {
      cricketTimer -= d;
      if (cricketTimer <= 0) { cricketChirp(); cricketTimer = 0.55 + next() * 1.3; }
    }
    dropTimer -= d;
    if (dropTimer <= 0) { waterDrop(); dropTimer = raining ? 0.22 + next() * 0.8 : 1.8 + next() * 3.5; }
  }

  // ---- Публичные эффекты --------------------------------------------------------
  const sfx = {
    ui() { tone({ freq: 760, freqTo: 620, dur: 0.06, gain: 0.025, attack: 0.003 }); },
    stoke() { noiseBurst({ dur: 0.75, type: 'lowpass', freq: 480, sweepTo: 160, gain: 0.16, attack: 0.08 }); tone({ freq: 68, freqTo: 42, dur: 0.5, gain: 0.11, attack: 0.03 }); for (let i = 0; i < 5; i++) noiseBurst({ dur: 0.04, freq: 1400 + next() * 2000, gain: 0.04 + next() * 0.03, when: 0.12 + next() * 0.6 }); },
    extinguish() { noiseBurst({ dur: 1.2, type: 'bandpass', freq: 2400, sweepTo: 500, q: 0.6, gain: 0.09, attack: 0.15 }); tone({ freq: 120, freqTo: 55, dur: 0.5, gain: 0.03, attack: 0.05 }); },
    chop() { tone({ freq: 150, freqTo: 58, dur: 0.16, gain: 0.18, attack: 0.003 }); noiseBurst({ dur: 0.09, type: 'bandpass', freq: 1600, q: 1.2, gain: 0.14, attack: 0.002 }); noiseBurst({ dur: 0.2, type: 'highpass', freq: 2600, gain: 0.035, when: 0.03 }); },
    scoop() { noiseBurst({ dur: 0.7, type: 'bandpass', freq: 1100, sweepTo: 500, q: 0.8, gain: 0.09, attack: 0.05 }); for (let i = 0; i < 4; i++) tone({ freq: 900 + next() * 600, freqTo: 1500 + next() * 500, dur: 0.09, gain: 0.028, when: 0.3 + i * 0.12 }); },
    catch() { noiseBurst({ dur: 0.4, type: 'bandpass', freq: 900, sweepTo: 2200, q: 0.7, gain: 0.12, attack: 0.01 }); tone({ freq: 660, dur: 0.12, gain: 0.05, when: 0.08 }); tone({ freq: 880, dur: 0.16, gain: 0.055, when: 0.2 }); },
    splash() { noiseBurst({ dur: 0.5, type: 'bandpass', freq: 700, sweepTo: 1500, q: 0.7, gain: 0.13, attack: 0.02 }); },
    purr() {
      if (!ac || !enabled) return;
      const t0 = ac.currentTime;
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 26;
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 170;
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.085, t0 + 0.12); g.gain.setValueAtTime(0.085, t0 + 1.5); g.gain.linearRampToValueAtTime(0.0001, t0 + 2.0);
      const lfo = ac.createOscillator(); lfo.frequency.value = 23; const lg = ac.createGain(); lg.gain.value = 0.05; lfo.connect(lg); lg.connect(g.gain);
      o.connect(f); f.connect(g); g.connect(ambBus); o.start(t0); lfo.start(t0); o.stop(t0 + 2.1); lfo.stop(t0 + 2.1);
    },
    meow() { tone({ freq: 520, freqTo: 760, type: 'triangle', dur: 0.22, gain: 0.045, attack: 0.04 }); tone({ freq: 760, freqTo: 430, type: 'triangle', dur: 0.36, gain: 0.04, when: 0.2, attack: 0.03 }); },
    door() { tone({ freq: 150, freqTo: 230, type: 'sawtooth', dur: 0.55, gain: 0.018, attack: 0.1 }); noiseBurst({ dur: 0.2, freq: 1700, q: 2, gain: 0.02, attack: 0.02 }); tone({ freq: 180, freqTo: 120, dur: 0.2, type: 'triangle', gain: 0.045, when: 0.65 }); },
    lantern() { tone({ freq: 1200, freqTo: 880, dur: 0.06, gain: 0.03, attack: 0.002 }); noiseBurst({ dur: 0.06, type: 'highpass', freq: 3000, gain: 0.02 }); },
    boat() { tone({ freq: 95, freqTo: 72, type: 'sawtooth', dur: 0.6, gain: 0.035, attack: 0.15 }); noiseBurst({ dur: 0.7, type: 'bandpass', freq: 600, sweepTo: 1100, q: 0.7, gain: 0.065, when: 0.2, attack: 0.08 }); },
    trail() { tone({ freq: 1174, dur: 0.26, gain: 0.04, attack: 0.01 }); tone({ freq: 1568, dur: 0.3, gain: 0.035, when: 0.11 }); tone({ freq: 1976, dur: 0.35, gain: 0.025, when: 0.22 }); },
    success() { tone({ freq: 523, dur: 0.25, gain: 0.05 }); tone({ freq: 659, dur: 0.3, gain: 0.045, when: 0.12 }); tone({ freq: 784, dur: 0.42, gain: 0.045, when: 0.25 }); },
  };

  return {
    setEnabled, update, sfx,
    get enabled() { return enabled; },
    get available() { return !!(window.AudioContext || window.webkitAudioContext); },
    async unlock() { if (enabled) { if (!ac) setup(); try { await ac?.resume?.(); } catch (e) { /* noop */ } } },
  };
}
