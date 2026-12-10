// The museum's mix. Every sound has its own bus, and all buses meet in one safety limiter. The files are
// loudness-matched offline (ffmpeg loudnorm, -18 LUFS; interface sounds peak-normalised), so the levels in
// audio-config.json are the whole balance of the site. That file is written by the sound lab (lab.html, dev only).
//
// Engine: a twin idling (Work With Sounds / Technical Museum of Slovenia, CC BY 4.0), looped and pitched with the revs.
// Start-up: a parallel twin catching (OllemanW, CC BY-SA 3.0). Lounge: "Backbay Lounge", Kevin MacLeod (incompetech.com, CC BY 4.0).
// Radio: 78 rpm transfers from the Internet Archive's Great 78 Project. Interface sounds: Kenney audio packs (CC0).
// Voices: Microsoft Edge neural voices and Kokoro, listed in voices.json. The wind is filtered noise.
import CONFIG from './audio-config.json';
import VOICES from './voices.json';

export { VOICES };
export const UI_KINDS = ['hover', 'press', 'paper', 'pin', 'open', 'close', 'arrive'];
// the visitor's three levels, in dB over the mix set in the lab (which is "quiet"). Measured on the meter:
// quiet puts the voices near -41 dBFS RMS, normal near -20 (a website, a podcast), loud near -14 (a YouTube video).
// The limiter holds every peak under full scale in all three.
export const LEVELS = { quiet: 0, normal: 21, loud: 27 };
export const VOICE_LEVELS = { off: 0, soft: 0.5, normal: 1, loud: 2 };
const PREFS = 'tonups-sound';

export const RADIO = [
  { file: 'audio/radio-denim.mp3', song: 'Black Denim Trousers and Motorcycle Boots', artist: 'The Cheers', year: 1955 },
  { file: 'audio/radio-bebop.mp3', song: 'Be-Bop-A-Lula', artist: 'Gene Vincent and His Blue Caps', year: 1956 },
  { file: 'audio/radio-maybellene.mp3', song: 'Maybellene', artist: 'Chuck Berry', year: 1955 },
  { file: 'audio/radio-clock.mp3', song: 'Rock Around the Clock', artist: 'Bill Haley and His Comets', year: 1954 },
];

function loopFrom(ctx, buf, a, b, xf = 0.3) {
  const sr = buf.sampleRate;
  const s0 = Math.round(a * sr);
  const N = Math.round((b - a) * sr) - Math.round(xf * sr);
  const X = Math.round(xf * sr);
  const out = ctx.createBuffer(buf.numberOfChannels, N, sr);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const src = buf.getChannelData(c);
    const dst = out.getChannelData(c);
    for (let i = 0; i < N; i++) dst[i] = src[s0 + i];
    // the start fades in over what would have followed the end, so the wrap is seamless
    for (let i = 0; i < X; i++) {
      const t = i / X;
      dst[i] = src[s0 + i] * Math.sqrt(t) + src[s0 + N + i] * Math.sqrt(1 - t);
    }
  }
  return out;
}

function noise(ctx, seconds, brownian = false) {
  const b = ctx.createBuffer(1, Math.round(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    d[i] = brownian ? (last = (last + 0.02 * w) / 1.02) * 3.5 : w;
  }
  return b;
}

class Sound {
  constructor() {
    this.on = false;
    this.cfg = structuredClone(CONFIG);
    this.volume = this.cfg.master;
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(PREFS)) || {};
    } catch {}
    this.preset = saved.level in LEVELS ? saved.level : 'quiet';
    this.voices = saved.voices in VOICE_LEVELS ? saved.voices : 'normal';
    this.buffers = new Map();
    this.gen = 0; // bumped by every kick and off, so a late kick never restarts an engine already switched off
    this.running = false;
    this.mode = 'board'; // board | ride | room
    this.media = 0; // videos or voices playing: music steps aside
    this.track = 0;
    this.listeners = new Set();
  }

  // ---------------------------------------------------------------- graph
  async #setup() {
    if (this.ctx) return this.loaded;
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    // a safety limiter only: Chromium's compressor adds its own make-up gain (+10.7 dB at a -20 dB threshold,
    // measured), so the threshold sits near full scale (+1.7 dB) and a trim takes that back off
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -3;
    limit.knee.value = 0;
    limit.ratio.value = 20;
    limit.attack.value = 0.003;
    limit.release.value = 0.25;
    const trim = ctx.createGain();
    trim.gain.value = 0.82;
    this.master.connect(limit).connect(trim).connect(ctx.destination);
    this.meter = ctx.createAnalyser();
    this.meter.fftSize = 2048;
    trim.connect(this.meter);
    this.bus = {};
    for (const k of ['engine', 'wind', 'radio', 'lounge', 'ui', 'voice', 'fx']) {
      const g = ctx.createGain();
      g.gain.value = k === 'radio' || k === 'lounge' ? 0 : this.#busLevel(k);
      g.connect(this.master);
      this.bus[k] = g;
    }
    for (const k of UI_KINDS) if (this.cfg.ui[k]?.file) this.#buffer(this.cfg.ui[k].file);
    this.radioEl = this.#stream(RADIO[0].file, this.bus.radio, 'none');
    this.radioEl.addEventListener('ended', () => this.#tune(this.track + 1, true));
    this.loungeEl = this.#stream('audio/lounge.mp3', this.bus.lounge);
    this.loungeEl.loop = true;
    this.loaded = Promise.all(
      ['engine-idle', 'engine-start'].map(async (k) => {
        const data = await fetch(`audio/${k}.mp3`).then((r) => r.arrayBuffer());
        return ctx.decodeAudioData(data);
      }),
    ).then(([idle, start]) => {
      this.start = start;
      this.#engine(loopFrom(ctx, idle, 14, 26));
    });
    return this.loaded;
  }

  // a short sample, fetched and decoded once
  #buffer(file) {
    if (!this.buffers.has(file)) {
      const p = fetch(file)
        .then((r) => r.arrayBuffer())
        .then((d) => this.ctx.decodeAudioData(d))
        .then((buf) => (p.buf = buf))
        .catch(() => null);
      this.buffers.set(file, p);
    }
    return this.buffers.get(file);
  }

  #stream(src, bus, preload = 'auto') {
    const el = new Audio();
    el.preload = preload;
    el.src = src;
    this.ctx.createMediaElementSource(el).connect(bus);
    return el;
  }

  #engine(loop) {
    const ctx = this.ctx;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 900;
    this.tone.Q.value = 0.7;
    this.engine = ctx.createBufferSource();
    this.engine.buffer = loop;
    this.engine.loop = true;
    this.engine.playbackRate.value = 0.85;
    this.engine.connect(this.tone).connect(this.engineGain).connect(this.bus.engine);
    this.engine.start();
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 500;
    this.windFilter.Q.value = 0.5;
    const wind = ctx.createBufferSource();
    wind.buffer = noise(ctx, 3, true);
    wind.loop = true;
    wind.connect(this.windFilter).connect(this.windGain).connect(this.bus.wind);
    wind.start();
  }

  // ---------------------------------------------------------------- switch and level
  async enable() {
    this.on = true;
    // the context is made and resumed inside the click (browsers only allow it there), then the engine files are awaited
    const ready = this.#setup();
    await this.ctx.resume();
    await ready;
    this.master.gain.setTargetAtTime(this.gain, this.ctx.currentTime, 0.3);
    this.#music();
  }
  disable() {
    this.on = false;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    setTimeout(() => !this.on && (this.radioEl.pause(), this.loungeEl.pause()), 400);
  }
  // the master gain: the lab's mix, raised by the visitor's level
  get gain() {
    return this.volume * 10 ** (LEVELS[this.preset] / 20);
  }
  #busLevel(k) {
    return (this.cfg.bus[k] ?? 0.4) * (k === 'voice' ? VOICE_LEVELS[this.voices] : 1);
  }
  setVolume(v) {
    this.volume = v;
    this.#level();
  }
  setLevel(name, save = true) {
    if (!(name in LEVELS)) return;
    this.preset = name;
    this.#level(save);
  }
  setVoices(name, save = true) {
    if (!(name in VOICE_LEVELS)) return;
    this.voices = name;
    if (this.ctx) this.bus.voice.gain.setTargetAtTime(this.#busLevel('voice'), this.ctx.currentTime, 0.05);
    this.#level(save);
  }
  #level(save) {
    if (this.ctx && this.on) this.master.gain.setTargetAtTime(this.gain, this.ctx.currentTime, 0.05);
    if (save) {
      try {
        localStorage.setItem(PREFS, JSON.stringify({ level: this.preset, voices: this.voices }));
      } catch {}
    }
    for (const f of this.listeners) f();
  }

  // ---------------------------------------------------------------- music: lounge at the stops, the radio on the road
  setMode(m) {
    this.mode = m;
    this.#music();
  }
  // a video or a voice starts or stops: the music steps aside for it
  focus(on) {
    this.media = Math.max(0, this.media + (on ? 1 : -1));
    this.#music();
  }
  #music() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const quiet = this.media > 0;
    const radio = this.on && this.mode === 'ride' && !quiet;
    const lounge = this.on && !quiet && (this.mode === 'board' || this.mode === 'room');
    this.bus.radio.gain.setTargetAtTime(radio ? this.cfg.bus.radio : 0, t, radio ? 0.25 : 0.4);
    this.bus.lounge.gain.setTargetAtTime(lounge ? this.cfg.bus.lounge * (this.mode === 'room' ? 0.6 : 1) : 0, t, 0.8);
    clearTimeout(this.pauseT);
    if (radio) this.radioEl.play().catch(() => {});
    if (lounge) this.loungeEl.play().catch(() => {});
    // paused once faded, so the radio picks up where it stopped on the next stretch of road
    this.pauseT = setTimeout(() => {
      if (!radio) this.radioEl.pause();
      if (!lounge) this.loungeEl.pause();
    }, 2000);
  }
  #tune(i, play) {
    this.track = (i + RADIO.length) % RADIO.length;
    this.radioEl.src = RADIO[this.track].file;
    if (play && this.mode === 'ride') this.radioEl.play().catch(() => {});
    for (const f of this.listeners) f();
  }
  nextTrack() {
    if (this.ctx) this.#tune(this.track + 1, true);
  }
  get nowPlaying() {
    return RADIO[this.track];
  }
  onChange(f) {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }

  // ---------------------------------------------------------------- YouTube: players start at a level that matches the site
  videoLevel() {
    return Math.min(100, Math.max(1, Math.round(this.gain * this.cfg.video)));
  }

  // ---------------------------------------------------------------- the lab changes the config live
  apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const k of ['engine', 'wind', 'ui', 'voice', 'fx']) this.bus[k].gain.setTargetAtTime(this.#busLevel(k), t, 0.05);
    this.#music();
    const h = this.listening;
    if (h) h.g.gain.setTargetAtTime((this.cfg.bus[h.bus] ?? 0.5) * h.gain, t, 0.05);
    for (const k of UI_KINDS) if (this.cfg.ui[k]?.file) this.#buffer(this.cfg.ui[k].file);
    for (const f of this.listeners) f();
  }
  // the output level now, in dBFS (RMS), for the lab's meter
  level() {
    if (!this.meter) return -120;
    const d = (this.levelBuf ||= new Float32Array(this.meter.fftSize));
    this.meter.getFloatTimeDomainData(d);
    let s = 0;
    for (const x of d) s += x * x;
    return 10 * Math.log10(s / d.length + 1e-12);
  }

  // ---------------------------------------------------------------- engine
  async kick() {
    const gen = ++this.gen;
    if (!this.on) return;
    await this.loaded;
    // switched off (or kicked again) while the samples were loading: nothing to start
    if (gen !== this.gen || !this.on) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource();
    const g = ctx.createGain();
    s.buffer = this.start;
    s.connect(g).connect(this.bus.engine);
    g.gain.setValueAtTime(0.9, t);
    g.gain.setTargetAtTime(0, t + 2.4, 0.4);
    s.start(t, 0, 3.95);
    this.startGain = g;
    const e = this.engineGain.gain;
    e.cancelScheduledValues(t);
    e.setValueAtTime(e.value, t);
    e.setTargetAtTime(0.5, t + 1.2, 0.35);
    this.running = true;
  }
  // called every frame while the engine runs
  set({ rpm = 1000, mph = 0, throttle = false }) {
    if (!this.ctx || !this.on || !this.running || !this.engine) return;
    const t = this.ctx.currentTime;
    const r = Math.max(0, rpm) / 1000;
    // a slow uneven wobble, so the loop never sounds like a loop
    const wob = Math.sin(t * 1.7) * 0.012 + Math.sin(t * 0.43) * 0.018;
    this.engine.playbackRate.setTargetAtTime(0.78 + r * 0.27 + wob, t, 0.06);
    this.tone.frequency.setTargetAtTime(700 + r * 380 + (throttle ? 1200 : 0), t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.45 + Math.min(r, 7) * 0.03 + (throttle ? 0.08 : 0), t, 0.1);
    const w = Math.min(1.2, mph / 100);
    this.windGain.gain.setTargetAtTime(w * w * 0.6, t, 0.2);
    this.windFilter.frequency.setTargetAtTime(350 + w * 800, t, 0.2);
  }
  // gear change: the revs drop and the engine breathes for a moment
  shift() {
    if (!this.ctx || !this.on || !this.running) return;
    const g = this.engineGain.gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(g.value * 0.5, t + 0.06);
    g.linearRampToValueAtTime(g.value, t + 0.22);
  }
  // switch off: the engine winds down, silence at the stop
  off() {
    this.gen++;
    this.running = false;
    if (!this.ctx || !this.engineGain) return;
    const t = this.ctx.currentTime;
    // everything still scheduled is dropped first: a pending "idle at 0.5" from kick() must not come back
    for (const p of [this.engineGain.gain, this.windGain.gain, this.engine.playbackRate]) {
      p.cancelScheduledValues(t);
      p.setValueAtTime(p.value, t);
    }
    this.engine.playbackRate.setTargetAtTime(0.55, t, 0.3);
    this.engineGain.gain.setTargetAtTime(0, t + 0.15, 0.25);
    this.windGain.gain.setTargetAtTime(0, t, 0.3);
  }

  // ---------------------------------------------------------------- interface: recorded samples (Kenney, CC0)
  ui(kind) {
    if (!this.ctx || !this.on) return;
    const now = performance.now();
    if (kind === 'hover' && now - (this.lastHover || 0) < 70) return;
    if (kind === 'hover') this.lastHover = now;
    const c = this.cfg.ui[kind];
    if (c?.file) this.play(c.file, c.gain);
  }
  // one sample on the interface bus; skipped (not delayed) if it is not decoded yet, so it never lands late
  play(file, gain = 0.5) {
    if (!this.ctx || !this.on) return;
    const p = this.#buffer(file);
    if (!p.buf) return;
    const s = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    s.buffer = p.buf;
    s.playbackRate.value = 0.97 + Math.random() * 0.06; // never twice exactly the same
    g.gain.value = gain;
    s.connect(g).connect(this.bus.ui);
    s.start();
  }
  // for the lab: wait for the sample, then play it
  async preview(file, gain) {
    if (!this.ctx) return;
    await this.#buffer(file);
    this.play(file, gain);
  }

  // ---------------------------------------------------------------- a recorded voice on its own bus; the music steps aside
  // ---------------------------------------------------------------- tape hiss and motor hum (room 6), on the effects bus
  hiss(on) {
    if (!this.ctx || !this.on) return;
    const ac = this.ctx;
    if (on && !this.hissNodes) {
      const src = ac.createBufferSource();
      src.buffer = this.hissBuf ||= noise(ac, 2);
      src.loop = true;
      const band = ac.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 5200;
      band.Q.value = 0.6;
      const motor = ac.createOscillator();
      motor.frequency.value = 50;
      const mg = ac.createGain();
      mg.gain.value = 0.024;
      const g = ac.createGain();
      g.gain.value = 0;
      src.connect(band).connect(g);
      motor.connect(mg).connect(g);
      g.connect(this.bus.fx);
      src.start();
      motor.start();
      g.gain.setTargetAtTime(0.09, ac.currentTime, 0.2);
      this.hissNodes = { src, motor, g };
    } else if (!on && this.hissNodes) {
      const h = this.hissNodes;
      this.hissNodes = null;
      h.g.gain.setTargetAtTime(0, ac.currentTime, 0.08);
      setTimeout(() => (h.src.stop(), h.motor.stop()), 400);
    }
  }

  // ---------------------------------------------------------------- the lab's player: any file, at the level of its bus
  listen(file, bus = 'fx', gain = 1) {
    this.listening?.stop();
    if (!this.ctx || !this.on) return null;
    const el = new Audio(file);
    const g = this.ctx.createGain();
    g.gain.value = (this.cfg.bus[bus] ?? 0.5) * gain;
    this.ctx.createMediaElementSource(el).connect(g).connect(this.master);
    const h = {
      el,
      g,
      bus,
      gain,
      stop: () => {
        el.pause();
        g.disconnect();
        if (this.listening === h) this.listening = null;
      },
    };
    el.addEventListener('ended', () => h.stop());
    el.play().catch(() => {});
    this.listening = h;
    return h;
  }
  // the wind alone, as it blows at about 70 mph
  windTest(on) {
    if (!this.ctx || !this.windGain) return;
    const t = this.ctx.currentTime;
    this.windFilter.frequency.setTargetAtTime(on ? 900 : 350, t, 0.2);
    this.windGain.gain.setTargetAtTime(on ? 0.3 : 0, t, 0.2);
  }

  // the two readings on the memory tape, as picked in the lab
  voiceLines() {
    const find = (id) => VOICES.find((v) => v.id === id) || VOICES[0];
    return { witness: find(this.cfg.voice.witness).quote, interviewer: find(this.cfg.voice.interviewer).after };
  }
  voice(src) {
    const el = new Audio(src);
    el.preload = 'auto';
    let wired = false;
    let held = false;
    const hold = (on) => {
      if (on !== held) {
        held = on;
        this.focus(on);
      }
    };
    el.addEventListener('play', () => hold(true));
    el.addEventListener('pause', () => hold(false));
    el.addEventListener('ended', () => hold(false));
    return {
      el,
      play: async () => {
        if (this.ctx && !wired) {
          let node = this.ctx.createMediaElementSource(el);
          if (this.cfg.voice.tape) {
            // the band of a domestic tape recorder
            for (const [type, f] of [['highpass', 200], ['lowpass', 5000]]) {
              const flt = this.ctx.createBiquadFilter();
              flt.type = type;
              flt.frequency.value = f;
              node = node.connect(flt);
            }
          }
          node.connect(this.bus.voice);
          wired = true;
        }
        // no mix yet (the visitor rides in silence): the element plays at the level the mix would give it
        if (!this.ctx) el.volume = Math.min(1, this.#busLevel('voice') * this.gain * 0.82);
        return el.play();
      },
      pause: () => el.pause(),
      stop: () => {
        el.pause();
        el.currentTime = 0;
        hold(false);
      },
    };
  }
}

export const sound = new Sound();
