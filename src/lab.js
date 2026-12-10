// The sound lab (dev only, lab.html): every sound of the site to listen to one by one, every level, interface
// sample and voice. "Enregistrer" sends the settings to the dev server, which writes src/audio-config.json.
import '@fontsource/league-gothic/400.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/libre-caslon-text/400.css';
import '@fontsource/courier-prime/400.css';
import './css/lab.css';
import { sound, VOICES, UI_KINDS, RADIO } from './audio.js';
import UI_SOUNDS from './ui-sounds.json';
import { rooms } from './rooms.js';
import { youtube } from './rooms/kit.js';

const $ = (s, r = document) => r.querySelector(s);
// the lab tunes the base mix, which is the site's "quiet" level, with the voices as they are
sound.setLevel('quiet', false);
sound.setVoices('normal', false);
const cfg = sound.cfg;
const pct = (v) => `${Math.round(v * 100)} %`;
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const clock = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '…');

const BUSES = [
  ['engine', 'Moteur', 'Le moteur pendant les trajets et dans la salle 4.', 1],
  ['wind', 'Vent', 'Le vent en roulant, monte avec la vitesse.', 0.5],
  ['radio', 'Radio', 'Les 78 tours pendant les trajets.', 1],
  ['lounge', 'Ambiance', 'La musique douce aux arrêts et dans les salles.', 0.5],
  ['ui', 'Interface', 'Tous les sons de boutons et d’interactions.', 1],
  ['voice', 'Voix', 'La bande de la salle 6.', 1.5],
  ['fx', 'Effets', 'Souffle et ronflement du magnétophone (salle 6).', 1],
];
const KIND = {
  hover: ['Survol d’un bouton', 'Très discret, il revient souvent.'],
  press: ['Clic sur un bouton', 'Rouler, entrer, la radio, etc.'],
  paper: ['La fiche arrive', 'Quand la moto s’arrête et que la fiche du lieu glisse.'],
  pin: ['Survol d’une étape', 'Les ronds numérotés sur la carte.'],
  open: ['Entrée dans une salle', 'À l’ouverture d’une salle.'],
  close: ['Sortie d’une salle', 'Retour à la route.'],
  arrive: ['Arrivée à une étape', 'La moto arrive à un lieu.'],
};
const uiLabel = (file) => Object.values(UI_SOUNDS).flat().find((s) => s.file === file)?.label || 'Aucun son';
const voiceOf = (id) => VOICES.find((v) => v.id === id) || VOICES[0];

function needSound() {
  if (sound.on) return true;
  status.textContent = 'Active le son d’abord (bouton en haut).';
  onBtn.classList.add('is-nudge');
  setTimeout(() => onBtn.classList.remove('is-nudge'), 600);
  return false;
}

// ---------------------------------------------------------------- switch, master, meter, save
const status = $('[data-status]');
const onBtn = $('[data-on]');
onBtn.addEventListener('click', async () => {
  if (sound.on) {
    stopAll();
    sound.disable();
  } else {
    await sound.enable();
    sound.setMode('lab');
    status.textContent = '';
  }
  onBtn.setAttribute('aria-pressed', String(sound.on));
  onBtn.textContent = sound.on ? 'Couper le son' : 'Activer le son';
});
const master = $('[data-master]');
master.value = sound.volume;
const paintMaster = () => ($('[data-master-v]').textContent = pct(sound.volume));
master.addEventListener('input', () => {
  sound.setVolume(Number(master.value));
  paintMaster();
});
paintMaster();

const meter = $('[data-meter]');
const meterV = $('[data-meter-v]');
let peak = -120;
if (sessionStorage.getItem('lab-saved')) {
  status.textContent = 'Enregistré dans src/audio-config.json. Le site utilise déjà ces réglages.';
  sessionStorage.removeItem('lab-saved');
}
$('[data-save]').addEventListener('click', async () => {
  status.textContent = 'Enregistrement…';
  const body = JSON.stringify({ ...cfg, master: sound.volume });
  const r = await fetch('/__lab/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).catch(() => null);
  if (r?.ok) {
    sessionStorage.setItem('lab-saved', '1');
    status.textContent = 'Enregistré dans src/audio-config.json. Le site utilise déjà ces réglages.';
  } else status.textContent = 'Échec de l’enregistrement : le serveur de dev (npm run dev) tourne-t-il ?';
});
$('[data-reset]').addEventListener('click', () => location.reload());

// ---------------------------------------------------------------- one thing plays at a time
let current = null; // { btn, stop(), el? }
function stopAll() {
  current?.stop();
  current = null;
}
function start(btn, stop, el) {
  stopAll();
  current = { btn, stop, el };
  btn.classList.add('is-playing');
  btn.setAttribute('aria-pressed', 'true');
  const done = () => {
    btn.classList.remove('is-playing');
    btn.setAttribute('aria-pressed', 'false');
    btn.style.removeProperty('--k');
    const t = btn.closest('[data-row]')?.querySelector('[data-t]');
    if (t && el) t.textContent = clock(el.duration);
  };
  const s = current.stop;
  current.stop = () => {
    s();
    done();
  };
  el?.addEventListener('ended', () => current?.el === el && stopAll(), { once: true });
}
function playFile(btn, file, bus, gain = 1) {
  if (current?.btn === btn) return stopAll();
  if (!needSound()) return;
  const h = sound.listen(file, bus, gain);
  if (h) start(btn, () => h.stop(), h.el);
}

(function tick() {
  const db = sound.on ? sound.level() : -120;
  peak = Math.max(db, peak - 0.6);
  meter.style.transform = `scaleX(${Math.max(0, Math.min(1, (peak + 60) / 60))})`;
  meter.parentElement.classList.toggle('is-hot', peak > -14);
  meterV.textContent = peak < -90 ? '— dB' : `${peak.toFixed(0)} dB`;
  // progress of the file that plays
  const el = current?.el;
  if (el && el.duration) {
    current.btn.style.setProperty('--k', el.currentTime / el.duration);
    const t = current.btn.closest('[data-row]')?.querySelector('[data-t]');
    if (t) t.textContent = `${clock(el.currentTime)} / ${clock(el.duration)}`;
  }
  requestAnimationFrame(tick);
})();

// ---------------------------------------------------------------- 1. every sound of the site
const jukebox = rooms.find((r) => r.id === 'jukebox');
const cinema = rooms.find((r) => r.id === 'cinema');
const LIB = [
  {
    group: 'Pendant les trajets',
    items: [
      { name: 'Moteur au ralenti', where: 'Trajets et salle 4 : le site le fait varier avec le régime', src: 'Work With Sounds / Musée technique de Slovénie, CC BY 4.0', file: 'audio/engine-idle.mp3', bus: 'engine' },
      { name: 'Démarrage au kick', where: 'Au départ de chaque trajet, salle 4', src: 'OllemanW, CC BY-SA 3.0', file: 'audio/engine-start.mp3', bus: 'engine' },
      { name: 'Vent', where: 'Trajets, monte avec la vitesse', src: 'Généré dans le navigateur (bruit filtré)', synth: 'wind' },
      ...RADIO.map((r) => ({ name: `Radio : « ${r.song} »`, where: 'Trajets, sur la radio', src: `${r.artist}, ${r.year} · 78 tours, Internet Archive`, file: r.file, bus: 'radio' })),
    ],
  },
  {
    group: 'Aux arrêts et dans les salles',
    items: [{ name: 'Ambiance « Backbay Lounge »', where: 'Aux arrêts, plus bas dans les salles', src: 'Kevin MacLeod, CC BY 4.0', file: 'audio/lounge.mp3', bus: 'lounge' }],
  },
  {
    group: 'Interface (le son choisi pour chaque interaction)',
    items: UI_KINDS.map((k) => ({ name: KIND[k][0], where: KIND[k][1], src: () => `${uiLabel(cfg.ui[k]?.file)} · Kenney, CC0`, file: () => cfg.ui[k]?.file, gain: () => cfg.ui[k]?.gain ?? 0.5, bus: 'ui' })),
  },
  {
    group: 'Salle 6 · la bande',
    items: [
      { name: 'Souffle et ronflement du magnétophone', where: 'Pendant la lecture de la bande', src: 'Généré dans le navigateur', synth: 'hiss' },
      { name: 'Voix du témoin (choix actuel)', where: 'La phrase de Dick Bennett', src: () => `${voiceOf(cfg.voice.witness).label} · ${voiceOf(cfg.voice.witness).engine}`, file: () => voiceOf(cfg.voice.witness).quote.file, bus: 'voice', voice: true },
      { name: 'Voix de l’intervieweur (choix actuel)', where: 'Le résumé de l’interview', src: () => `${voiceOf(cfg.voice.interviewer).label} · ${voiceOf(cfg.voice.interviewer).engine}`, file: () => voiceOf(cfg.voice.interviewer).after.file, bus: 'voice', voice: true },
    ],
  },
  {
    group: 'Vidéos YouTube (le son vient de YouTube)',
    items: [
      ...jukebox.tracks.map((t) => ({ name: `Juke-box : « ${t.song} »`, where: 'Salle 2, le juke-box', src: `${t.artist}, ${t.year}`, yt: t.yt })),
      ...cinema.films.map((f) => ({ name: `Télé : ${f.title}`, where: 'Salle 8, la télé', src: `${f.who}, ${f.year}`, yt: f.yt })),
      // the newsreel id lives in rooms/press.js
      { name: 'Actualités filmées, 1962', where: 'Salle 7, la presse', src: 'AP Archive', yt: 'L1oJXhq0_7I' },
    ],
  },
];
const val = (v) => (typeof v === 'function' ? v() : v);
const lib = $('[data-library]');
function paintLibrary() {
  lib.innerHTML = LIB.map(
    (g, gi) => `<h3>${g.group}</h3><div class="lab-lib-list">${g.items
      .map(
        (it, i) => `<div class="lab-lib-row" data-row>
          <button type="button" class="lab-play-big" data-lib="${gi}:${i}" aria-pressed="false" aria-label="Écouter ${esc(it.name)}"><span></span></button>
          <div><b>${esc(it.name)}</b><small>${esc(it.where)}</small></div>
          <small class="lab-lib-src">${esc(val(it.src))}</small>
          <span class="lab-lib-t" data-t>${it.yt ? 'vidéo' : it.synth ? 'en continu' : ''}</span>
        </div>`,
      )
      .join('')}</div>`,
  ).join('');
}
paintLibrary();
lib.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-lib]');
  if (!btn) return;
  const [gi, i] = btn.dataset.lib.split(':').map(Number);
  const it = LIB[gi].items[i];
  if (it.yt) {
    stopAll();
    playVideo(it.yt, it.name);
    return;
  }
  if (it.synth) {
    if (current?.btn === btn) return stopAll();
    if (!needSound()) return;
    const on = (v) => (it.synth === 'wind' ? sound.windTest(v) : sound.hiss(v));
    on(true);
    start(btn, () => on(false));
    return;
  }
  playFile(btn, val(it.file), it.bus, val(it.gain) ?? 1);
});

// ---------------------------------------------------------------- 2. levels
const busRows = $('[data-buses]');
for (const [k, name, help, max] of BUSES) {
  const row = document.createElement('div');
  row.className = 'lab-row';
  row.innerHTML = `<div class="lab-row-name"><b>${name}</b><small>${help}</small></div>
    <input type="range" min="0" max="${max}" step="0.01" value="${cfg.bus[k] ?? 0.5}" aria-label="${name}" />
    <output>${pct(cfg.bus[k] ?? 0.5)}</output>`;
  const input = row.querySelector('input');
  input.addEventListener('input', () => {
    cfg.bus[k] = Number(input.value);
    row.querySelector('output').textContent = pct(cfg.bus[k]);
    sound.apply(); // a file playing in the library follows its bus at once
  });
  busRows.append(row);
}

// ---------------------------------------------------------------- 3. engine and wind, as on the road
const eng = { on: false };
const rpm = $('[data-rpm]');
const mph = $('[data-mph]');
const thr = $('[data-throttle]');
const paintEngine = () => {
  $('[data-rpm-v]').textContent = `${rpm.value} tr/min`;
  $('[data-mph-v]').textContent = `${mph.value} mph`;
};
[rpm, mph].forEach((i) => i.addEventListener('input', paintEngine));
paintEngine();
const engBtn = $('[data-engine]');
engBtn.addEventListener('click', () => {
  if (!eng.on && !needSound()) return;
  eng.on = !eng.on;
  if (eng.on) sound.kick();
  else sound.off();
  engBtn.setAttribute('aria-pressed', String(eng.on));
  engBtn.textContent = eng.on ? 'Couper le moteur' : 'Démarrer le moteur';
});
(function drive() {
  if (eng.on) sound.set({ rpm: Number(rpm.value), mph: Number(mph.value), throttle: thr.checked });
  requestAnimationFrame(drive);
})();

// ---------------------------------------------------------------- 4. interface samples: every candidate can be heard
const uiBox = $('[data-ui]');
for (const k of UI_KINDS) {
  const [title, help] = KIND[k];
  const block = document.createElement('div');
  block.className = 'lab-kind';
  const gain0 = cfg.ui[k]?.gain ?? 0.5;
  block.innerHTML = `<div class="lab-kind-head">
      <div class="lab-row-name"><b>${title}</b><small>${help}</small></div>
      <label class="lab-kind-gain"><span>Niveau</span><input type="range" min="0" max="1.5" step="0.01" value="${gain0}" aria-label="Niveau ${title}" /><output>${pct(gain0)}</output></label>
    </div>
    <div class="lab-pills">
      ${[{ file: '', label: 'Aucun son' }, ...UI_SOUNDS[k]]
        .map(
          (s) => `<div class="lab-pill" data-row>
            <label><input type="radio" name="ui-${k}" value="${s.file}" ${cfg.ui[k]?.file === s.file ? 'checked' : ''} /><span>${esc(s.label)}</span></label>
            ${s.file ? `<button type="button" class="lab-play-small" data-file="${s.file}" aria-pressed="false" aria-label="Écouter ${esc(s.label)}"><span></span></button>` : ''}
          </div>`,
        )
        .join('')}
    </div>`;
  const gain = block.querySelector('input[type=range]');
  gain.addEventListener('input', () => {
    cfg.ui[k] = { file: cfg.ui[k]?.file || '', gain: Number(gain.value) };
    block.querySelector('output').textContent = pct(cfg.ui[k].gain);
  });
  block.addEventListener('change', (e) => {
    if (e.target.type !== 'radio') return;
    cfg.ui[k] = { file: e.target.value, gain: Number(gain.value) };
    sound.apply();
    paintLibrary();
    const b = e.target.closest('.lab-pill').querySelector('[data-file]');
    if (b) playFile(b, b.dataset.file, 'ui', Number(gain.value));
  });
  block.addEventListener('click', (e) => {
    const b = e.target.closest('[data-file]');
    if (b) playFile(b, b.dataset.file, 'ui', Number(gain.value));
  });
  uiBox.append(block);
}

// ---------------------------------------------------------------- 5. voices
for (const role of ['witness', 'interviewer']) {
  const list = $(`[data-voices="${role}"]`);
  for (const v of VOICES) {
    const line = role === 'witness' ? v.quote : v.after;
    const item = document.createElement('div');
    item.className = 'lab-voice';
    item.dataset.row = '';
    item.innerHTML = `<label><input type="radio" name="${role}" value="${v.id}" ${cfg.voice[role] === v.id ? 'checked' : ''} />
        <span><b>${esc(v.label)}</b><small>${esc(v.engine)} · <span data-t>${line.dur.toFixed(1)} s</span></small></span></label>
      <button type="button" class="lab-play-small" aria-pressed="false" aria-label="Écouter ${esc(v.label)}"><span></span></button>`;
    const btn = item.querySelector('button');
    const say = () => {
      if (current?.btn === btn) return stopAll();
      if (!needSound()) return;
      const h = sound.voice(line.file);
      h.play().catch(() => {});
      start(btn, () => h.stop(), h.el);
    };
    item.querySelector('input').addEventListener('change', () => {
      cfg.voice[role] = v.id;
      paintLibrary();
      say();
    });
    btn.addEventListener('click', say);
    list.append(item);
  }
}
const tape = $('[data-tape]');
tape.checked = cfg.voice.tape;
tape.addEventListener('change', () => (cfg.voice.tape = tape.checked));
const tapeBtn = $('[data-tape-play]');
tapeBtn.addEventListener('click', () => {
  if (current?.btn === tapeBtn) return stopAll();
  if (!needSound()) return;
  const { witness, interviewer } = sound.voiceLines();
  const a = sound.voice(witness.file);
  const b = sound.voice(interviewer.file);
  let timer;
  a.play().catch(() => {});
  sound.hiss(true);
  a.el.addEventListener('ended', () => (timer = setTimeout(() => b.play().catch(() => {}), 1200)), { once: true });
  b.el.addEventListener('ended', () => current?.btn === tapeBtn && stopAll(), { once: true });
  start(tapeBtn, () => {
    clearTimeout(timer);
    a.stop();
    b.stop();
    sound.hiss(false);
  });
});

// ---------------------------------------------------------------- 6. YouTube
const video = $('[data-video]');
video.value = cfg.video;
const paintVideo = () => ($('[data-video-v]').textContent = `${cfg.video} / 100 (envoyé à YouTube : ${sound.videoLevel()})`);
video.addEventListener('input', () => {
  cfg.video = Number(video.value);
  sound.apply();
  paintVideo();
});
sound.onChange(paintVideo);
paintVideo();
function playVideo(id, name, autoplay = true) {
  $('[data-tube-now]').textContent = name;
  youtube($('[data-tube]'), id, { autoplay, title: name });
  if (autoplay) $('#tube').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
playVideo(jukebox.tracks[0].yt, `Juke-box : « ${jukebox.tracks[0].song} »`, false);
if (import.meta.env.DEV) window.__sound = sound;
