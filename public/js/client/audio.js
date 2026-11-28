/* The Castle: synthesised sound. No samples: every effect and the score are built from oscillators and noise.
   audio.init() must be called from a user gesture. Everything is a safe no-op before that or where audio is unavailable. */
(function (root) {
  'use strict';
  const C = root.CASTLE;
  const A = C.audio = { ready: false, vol: { master: 0.9, music: 0.5, sfx: 0.8 }, muted: false };
  let ac = null, master, musicBus, sfxBus, verb, noiseBuf, drone = null, timer = 0, mood = 'silence', nextBar = 0, barIndex = 0, amb = null;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  A.init = function () {
    if (ac || typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ac = new AC(); } catch (e) { ac = null; return; }
    master = ac.createGain(); master.gain.value = A.muted ? 0 : A.vol.master; master.connect(ac.destination);
    musicBus = ac.createGain(); musicBus.gain.value = A.vol.music;
    sfxBus = ac.createGain(); sfxBus.gain.value = A.vol.sfx;
    verb = ac.createConvolver();
    const len = Math.floor(ac.sampleRate * 3.2), ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    verb.buffer = ir;
    const wet = ac.createGain(); wet.gain.value = 0.55; verb.connect(wet); wet.connect(master);
    const sfxSend = ac.createGain(); sfxSend.gain.value = 0.3;
    musicBus.connect(master); musicBus.connect(verb); sfxBus.connect(master); sfxBus.connect(sfxSend); sfxSend.connect(verb);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    A.ready = true;
    timer = setInterval(schedule, 200);
  };
  A.resume = () => { if (ac && ac.state === 'suspended') ac.resume().catch(() => {}); };
  A.suspend = () => { if (ac && ac.state === 'running') ac.suspend().catch(() => {}); };
  A.set = (kind, v) => { A.vol[kind] = v; if (!ac) return; const t = ac.currentTime; if (kind === 'master') master.gain.setTargetAtTime(A.muted ? 0 : v, t, 0.05); if (kind === 'music') musicBus.gain.setTargetAtTime(v, t, 0.05); if (kind === 'sfx') sfxBus.gain.setTargetAtTime(v, t, 0.05); };
  A.mute = on => { A.muted = !!on; if (ac) master.gain.setTargetAtTime(on ? 0 : A.vol.master, ac.currentTime, 0.05); };

  /* ---------- building blocks ---------- */
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function tone(type, f, t, a, peak, d, bus, detune, glideTo) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + a + d);
    if (detune) o.detune.value = detune;
    env(g, t, a, peak, d); o.connect(g); g.connect(bus || sfxBus); o.start(t); o.stop(t + a + d + 0.05);
  }
  function hiss(t, dur, peak, type, f, q, bus, sweepTo) {
    const s = ac.createBufferSource(), flt = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; s.loop = true; flt.type = type; flt.frequency.setValueAtTime(f, t); if (sweepTo) flt.frequency.exponentialRampToValueAtTime(sweepTo, t + dur); flt.Q.value = q || 0.7;
    env(g, t, 0.006, peak, dur); s.connect(flt); flt.connect(g); g.connect(bus || sfxBus); s.start(t, Math.random()); s.stop(t + dur + 0.1);
  }
  function bell(t, f, peak, long) {
    [[0.5, 0.5, 1.6], [1, 1, 1.3], [1.19, 0.45, 1], [1.5, 0.3, 0.8], [2, 0.5, 0.7], [2.51, 0.2, 0.5], [3.01, 0.15, 0.4]].forEach(p => tone('sine', f * p[0], t, 0.004, peak * p[1], (long || 1.6) * p[2]));
  }
  const FX = {
    tick: t => tone('sine', 1250, t, 0.002, 0.12, 0.04),
    click: t => hiss(t, 0.03, 0.3, 'highpass', 2200, 0.8),
    thud: t => { tone('sine', 95, t, 0.004, 0.7, 0.2, null, 0, 48); hiss(t, 0.09, 0.25, 'lowpass', 300, 0.6); },
    coin: t => { tone('sine', 1318, t, 0.003, 0.2, 0.3); tone('sine', 1976, t + 0.05, 0.003, 0.16, 0.35); },
    bell: (t, o) => bell(t, (o && o.freq) || 392, 0.28, (o && o.long) || 1.6),
    page: t => hiss(t, 0.22, 0.2, 'bandpass', 1800, 0.8, null, 4200),
    quill: t => { hiss(t, 0.12, 0.12, 'bandpass', 3200, 2); hiss(t + 0.14, 0.16, 0.1, 'bandpass', 2600, 2); },
    lock: t => { FX.thud(t); hiss(t + 0.16, 0.03, 0.35, 'highpass', 1800, 1); tone('square', 180, t + 0.16, 0.002, 0.08, 0.06); },
    seal: t => { hiss(t, 0.05, 0.5, 'bandpass', 2400, 1.5); FX.thud(t + 0.03); },
    door: t => { tone('sawtooth', 70, t, 0.2, 0.08, 0.7, null, 0, 130); hiss(t, 0.8, 0.05, 'bandpass', 500, 4, null, 900); },
    step: t => { hiss(t, 0.07, 0.2, 'lowpass', 500, 0.7); },
    heartbeat: t => { tone('sine', 62, t, 0.01, 0.6, 0.16, null, 0, 40); tone('sine', 58, t + 0.26, 0.01, 0.45, 0.18, null, 0, 38); },
    reveal: t => { tone('sine', 55, t, 0.02, 0.8, 1.6, null, 0, 36); tone('sawtooth', 110, t, 0.9, 0.06, 0.8); hiss(t, 1.4, 0.08, 'lowpass', 400, 0.5); },
    thunder: t => { hiss(t, 2.6, 0.5, 'lowpass', 180, 0.4, null, 60); hiss(t + 0.1, 0.5, 0.25, 'lowpass', 900, 0.4, null, 200); },
    whoosh: t => hiss(t, 0.5, 0.18, 'bandpass', 300, 1.2, null, 2400),
    success: t => { [392, 494, 587, 784].forEach((f, i) => bell(t + i * 0.13, f, 0.16, 1.2)); },
    fail: t => { tone('sawtooth', 196, t, 0.02, 0.14, 0.7, null, -8, 150); tone('sawtooth', 185, t, 0.02, 0.14, 0.8, null, 6, 139); FX.thud(t + 0.05); },
    vote: t => { hiss(t, 0.1, 0.14, 'bandpass', 2000, 1.5); tone('sine', 220, t + 0.05, 0.004, 0.12, 0.25); },
    flame: t => hiss(t, 0.6, 0.12, 'bandpass', 900, 0.8, null, 300)
  };
  A.sfx = function (name, opts) { if (!A.ready || !FX[name]) return; try { A.resume(); FX[name](ac.currentTime + 0.01, opts); } catch (e) {} };
  A.tone = function (f, dur, type, gain) { if (!A.ready) return; try { A.resume(); tone(type || 'sine', f, ac.currentTime + 0.01, 0.005, gain || 0.2, dur || 0.3); } catch (e) {} };
  A.bellAt = function (f, long) { if (!A.ready) return; try { A.resume(); bell(ac.currentTime + 0.01, f, 0.3, long || 1.6); } catch (e) {} };

  /* ---------- score: slow minor-key pads over a drone, with sparse piano and a pulse when things tighten ---------- */
  const CH = { i: [0, 3, 7], iv: [5, 8, 12], v: [7, 10, 14], VI: [8, 12, 15], III: [3, 7, 10], VII: [10, 14, 17], ii: [2, 5, 8] };
  const MOODS = {
    silence: null,
    title: { bar: 7, prog: ['i', 'VI', 'III', 'VII'], pad: 0.05, drone: 0.05, piano: 0.5, pulse: 0 },
    castle: { bar: 8, prog: ['i', 'iv', 'i', 'VI'], pad: 0.036, drone: 0.035, piano: 0.35, pulse: 0 },
    mission: { bar: 4, prog: ['i', 'VII', 'VI', 'VII'], pad: 0.034, drone: 0.03, piano: 0.2, pulse: 4 },
    roundtable: { bar: 6, prog: ['i', 'i', 'iv', 'v'], pad: 0.036, drone: 0.05, piano: 0.12, pulse: 2 },
    night: { bar: 9, prog: ['i', 'VI', 'ii', 'i'], pad: 0.028, drone: 0.06, piano: 0.3, pulse: 0 },
    finale: { bar: 5, prog: ['i', 'VI', 'III', 'v'], pad: 0.05, drone: 0.05, piano: 0.3, pulse: 2 }
  };
  const ROOT = 38; /* D2 */
  function pad(t, midi, dur, peak) {
    [-7, 7].forEach(det => {
      const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
      o.type = 'sawtooth'; o.frequency.value = hz(midi); o.detune.value = det;
      f.type = 'lowpass'; f.frequency.value = 700 + Math.random() * 500; f.Q.value = 0.4;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 1.8); g.gain.setValueAtTime(peak, t + Math.max(1.9, dur - 0.5)); g.gain.linearRampToValueAtTime(0.0001, t + dur + 2.4);
      o.connect(f); f.connect(g); g.connect(musicBus); o.start(t); o.stop(t + dur + 2.6);
    });
  }
  function piano(t, midi, peak) { tone('triangle', hz(midi), t, 0.005, peak, 2.4, musicBus); tone('sine', hz(midi) * 2, t, 0.005, peak * 0.3, 1.2, musicBus); }
  function setDrone(level) {
    if (!drone) {
      const g = ac.createGain(), f = ac.createBiquadFilter(); g.gain.value = 0.0001; f.type = 'lowpass'; f.frequency.value = 220; f.Q.value = 0.8;
      const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 70; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
      [0, 9, -1200].forEach(det => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(ROOT); o.detune.value = det; o.connect(f); o.start(); });
      f.connect(g); g.connect(musicBus); drone = g;
    }
    drone.gain.setTargetAtTime(Math.max(0.0001, level), ac.currentTime, 1.5);
  }
  function schedule() {
    if (!A.ready || ac.state !== 'running') return;
    const m = MOODS[mood], now = ac.currentTime;
    if (!m) { if (drone) setDrone(0); return; }
    if (nextBar < now) nextBar = now + 0.1;
    while (nextBar < now + 0.6) {
      const ch = CH[m.prog[barIndex % m.prog.length]], t = nextBar;
      [ROOT + 12 + ch[0], ROOT + 12 + ch[2], ROOT + 24 + ch[1], ROOT + 24 + ch[0]].forEach(n => pad(t, n, m.bar, m.pad));
      for (let k = 0; k < 3; k++) if (Math.random() < m.piano) piano(t + Math.random() * m.bar, ROOT + 36 + ch[Math.floor(Math.random() * 3)] + (Math.random() < 0.3 ? 12 : 0), 0.05);
      for (let k = 0; k < m.pulse; k++) { const pt = t + k * (m.bar / m.pulse); tone('sine', hz(ROOT), pt, 0.01, 0.16, 0.3, musicBus, 0, hz(ROOT) * 0.7); }
      nextBar += m.bar; barIndex++;
    }
  }
  A.music = function (name) { if (!MOODS.hasOwnProperty(name)) name = 'silence'; if (name === mood) return; mood = name; if (!A.ready) return; nextBar = 0; setDrone(MOODS[name] ? MOODS[name].drone : 0); };
  A.mood = () => mood;

  /* ---------- room tone: rain, wind, fire or hall ---------- */
  A.ambience = function (kind) {
    if (!A.ready) return;
    const t = ac.currentTime;
    if (amb) { amb.g.gain.setTargetAtTime(0.0001, t, 0.6); const old = amb; setTimeout(() => { try { old.s.stop(); } catch (e) {} }, 3000); amb = null; }
    const P = { rain: ['highpass', 1800, 0.5, 0.05], wind: ['bandpass', 380, 1.2, 0.06], fire: ['bandpass', 900, 0.6, 0.035], hall: ['lowpass', 240, 0.5, 0.05] }[kind];
    if (!P) return;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = P[0]; f.frequency.value = P[1]; f.Q.value = P[2]; g.gain.value = 0.0001; g.gain.setTargetAtTime(P[3], t, 1.2);
    if (kind === 'wind' || kind === 'fire') { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = kind === 'wind' ? 0.13 : 3.1; lg.gain.value = kind === 'wind' ? 220 : 260; l.connect(lg); lg.connect(f.frequency); l.start(); }
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start();
    amb = { s, g };
  };
})(typeof window !== 'undefined' ? window : globalThis);
