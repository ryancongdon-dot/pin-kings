// audio.js — procedural sound (Web Audio, no asset files). Exposes `GameAudio`.
// Created lazily on the first user gesture (PLAY / THROW) to satisfy autoplay
// policy. Swap these out later for licensed samples behind the same play() API.
const GameAudio = (() => {
  'use strict';
  let ctx = null, master = null;
  // sound + music switches persist across every screen
  const SKEY = 'pinkings_audio_v1';
  let opt = { sfx: true, music: true, track: 0 };
  try { const o = JSON.parse(localStorage.getItem(SKEY)); if (o) opt = Object.assign(opt, o); } catch (e) { /* ignore */ }
  const keep = () => { try { localStorage.setItem(SKEY, JSON.stringify(opt)); } catch (e) { /* ignore */ } };

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.45;
        master.connect(ctx.destination);
      } catch (e) { ctx = null; return; }
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  function noiseBuffer(dur) {
    const n = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  // ball rolling on wood: filtered noise that swells then fades
  function roll(secs) {
    const dur = Math.max(1.2, Math.min(4.5, secs || 1.5)), t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.25);
    g.gain.exponentialRampToValueAtTime(0.12, t0 + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(lp); lp.connect(g); g.connect(master);
    src.start(t0); src.stop(t0 + dur);
  }

  // pins struck: a short impact burst + a few wooden clacks
  function hit(strength) {
    const k = Math.max(0.2, Math.min(1, strength == null ? 1 : strength));
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(0.2);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 700 + 300 * k; bp.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.5 * k, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(t0); src.stop(t0 + 0.21);
    woodKnock(t0, 0.2 * k, 150 + Math.random() * 40);
  }
  // one pin knocking against wood: a low, soft-edged thump (never a tick)
  function woodKnock(t, gain, freq) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.05);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.16);
  }
  // pins clattering into each other and the deck
  function clack(strength) {
    const k = Math.max(0.15, Math.min(1, strength == null ? 0.5 : strength));
    woodKnock(ctx.currentTime, 0.12 * k, 240 + Math.random() * 200);
  }

  // strike: quick bright arpeggio
  function strike() {
    const t0 = ctx.currentTime;
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => {
      const t = t0 + i * 0.08;
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g); g.connect(master);
      o.start(t); o.stop(t + 0.24);
    });
  }

  // short synth voice used by the UI blips and jingles
  function tone(freq, dur, type, gain, when, slideTo) {
    const t = ctx.currentTime + (when || 0);
    const o = ctx.createOscillator(); o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.1, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function burst(dur, freq, gain, type) {
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer(dur);
    const f = ctx.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.012, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master); src.start(t0); src.stop(t0 + dur + 0.01);
  }
  const SFX = {
    roll, hit, clack, strike,
    blip: () => tone(620 + Math.random() * 80, 0.03, 'square', 0.025),
    tick: () => tone(440, 0.04, 'square', 0.05),
    note: (i) => tone([330, 415, 494, 659][i | 0] || 440, 0.24, 'triangle', 0.14),
    select: () => { tone(523, 0.06, 'square', 0.07); tone(784, 0.09, 'square', 0.07, 0.06); },
    back: () => tone(330, 0.07, 'square', 0.06, 0, 220),
    coin: () => { tone(988, 0.07, 'square', 0.08); tone(1319, 0.22, 'square', 0.08, 0.07); },
    buy: () => { tone(659, 0.07, 'square', 0.08); tone(880, 0.07, 'square', 0.08, 0.07); tone(1319, 0.25, 'square', 0.08, 0.14); },
    error: () => { tone(160, 0.12, 'sawtooth', 0.08); tone(120, 0.16, 'sawtooth', 0.08, 0.1); },
    ding: () => { tone(1568, 0.5, 'sine', 0.12); tone(2093, 0.4, 'sine', 0.05, 0.01); },
    good: () => { tone(659, 0.08, 'triangle', 0.12); tone(988, 0.16, 'triangle', 0.12, 0.08); },
    bad: () => tone(196, 0.25, 'triangle', 0.12, 0, 130),
    zap: () => { tone(1400, 0.12, 'sawtooth', 0.06, 0, 300); burst(0.08, 3000, 0.12, 'highpass'); },
    sizzle: () => burst(0.5, 5200, 0.08, 'highpass'),
    whoosh: () => burst(0.22, 700, 0.14),
    step: () => burst(0.06, 220, 0.03, 'lowpass'),
    fanfare: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i === 6 ? 0.5 : 0.13, 'square', 0.1, i * 0.12)),
    lose: () => [392, 349, 311, 262].forEach((f, i) => tone(f, i === 3 ? 0.5 : 0.18, 'triangle', 0.12, i * 0.18)),
  };
  function play(name, arg) {
    if (!opt.sfx) return;
    ensure();
    if (!ctx || !SFX[name]) return;
    try { SFX[name](arg); } catch (e) { /* audio is never worth a crash */ }
  }

  // ---- chill lo-fi background loop (procedural, quiet) ----
  let musicOn = false, musicTimer = null, musicGain = null;
  // Track 0: mellow Dm lo-fi (the alley at rest). Track 1: brighter jukebox
  // shuffle in G. Track 2: late-night neon in A minor.
  const TRACKS = [
    { name: 'Lane Dust', bpm: 84, bass: [73.42, 73.42, 58.27, 58.27], lead: [293.66, 349.23, 440.0, 392.0, 349.23, 293.66, 261.63, 293.66] },
    { name: 'Jukebox Shuffle', bpm: 104, bass: [98.0, 123.47, 130.81, 146.83], lead: [392.0, 493.88, 587.33, 659.25, 587.33, 493.88, 440.0, 392.0] },
    { name: 'Neon After Hours', bpm: 92, bass: [55.0, 55.0, 65.41, 49.0], lead: [440.0, 523.25, 659.25, 587.33, 523.25, 440.0, 392.0, 329.63] },
  ];
  let BEAT = 60 / TRACKS[0].bpm, BASS = TRACKS[0].bass, LEAD = TRACKS[0].lead;
  function useTrack(i) { const t = TRACKS[i % TRACKS.length]; BEAT = 60 / t.bpm; BASS = t.bass; LEAD = t.lead; }
  function scheduleBar(t0, bar) {
    const swing = BEAT * 0.08;
    // bass: one warm note per half-bar
    for (let h = 0; h < 2; h++) {
      const f = BASS[(bar * 2 + h) % BASS.length];
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ctx.createGain();
      const t = t0 + h * 2 * BEAT;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.10, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2 * BEAT * 0.9);
      o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + 2 * BEAT);
    }
    // plucks: airy triangle melody, skips beats for space
    for (let s = 0; s < 8; s++) {
      if ((bar + s) % 3 === 1) continue;
      const f = LEAD[(bar * 3 + s) % LEAD.length];
      const t = t0 + s * (BEAT / 2) + (s % 2 ? swing : 0);
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + 0.55);
    }
    // a brushed backbeat: faded in and out so it never reads as a tick
    for (const s of [1, 3]) {
      const t = t0 + s * BEAT;
      const src = ctx.createBufferSource(); src.buffer = noiseBuffer(0.2);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.012, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      src.connect(bp); bp.connect(g); g.connect(musicGain);
      src.start(t); src.stop(t + 0.2);
    }
  }
  function startMusic() {
    if (!opt.music) return;
    ensure();
    if (!ctx || musicOn) return;
    musicOn = true;
    useTrack(opt.track || 0);
    if (!musicGain) { musicGain = ctx.createGain(); musicGain.gain.value = 0.5; musicGain.connect(master); }
    let bar = 0;
    let nextT = ctx.currentTime + 0.1;
    const barLen = 4 * BEAT;
    const tick = () => {
      if (!musicOn) return;
      if (nextT < ctx.currentTime) nextT = ctx.currentTime + 0.1;
      while (nextT < ctx.currentTime + barLen * 1.5) { scheduleBar(nextT, bar); bar = (bar + 1) % 64; nextT += barLen; }
      musicTimer = setTimeout(tick, barLen * 500);
    };
    tick();
  }
  function stopMusic() { musicOn = false; clearTimeout(musicTimer); }

  return {
    play, startMusic, stopMusic,
    resume: ensure,
    toggle() { const on = !(opt.sfx || opt.music); opt.sfx = opt.music = on; keep(); if (!on) stopMusic(); return on; },
    get enabled() { return opt.sfx || opt.music; },
    get sfx() { return opt.sfx; }, get music() { return opt.music; },
    setSfx(on) { opt.sfx = !!on; keep(); },
    setMusic(on) { opt.music = !!on; keep(); if (on) startMusic(); else stopMusic(); },
    get track() { return opt.track || 0; },
    get trackName() { return TRACKS[(opt.track || 0) % TRACKS.length].name; },
    nextTrack() { opt.track = ((opt.track || 0) + 1) % TRACKS.length; keep(); if (musicOn) { stopMusic(); setTimeout(startMusic, 60); } return TRACKS[opt.track].name; },
    setTrack(i) { opt.track = i % TRACKS.length; keep(); if (musicOn) { stopMusic(); setTimeout(startMusic, 60); } },
  };
})();

// expose on window so `window.GameAudio` guards work (top-level const isn't global)
if (typeof window !== 'undefined') window.GameAudio = GameAudio;
