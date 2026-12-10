import '@fontsource/league-gothic/400.css';
import '@fontsource/barlow-condensed/400.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/libre-caslon-text/400.css';
import '@fontsource/libre-caslon-text/400-italic.css';
import '@fontsource/libre-caslon-text/700.css';
import '@fontsource/courier-prime/400.css';
import '@fontsource/courier-prime/700.css';
import './css/base.css';
import './css/hud.css';
import './css/rooms.css';

import { gsap } from 'gsap';
import { stops, legNotes } from './stops.js';
import { rooms } from './rooms.js';
import { sound } from './audio.js';
import { createSoundMenu, soundButton } from './soundmenu.js';
import { Ride } from './ride.js';
import { createRooms } from './rooms/index.js';
import { progress } from './progress.js';

// The run, as a board game on a 1960s road atlas (mockups: design/mockups/m0-board.jpg, m0-stop.jpg).
// Three moments only: at a stop (the museum card), riding a leg (hold to ride), and inside a room.

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = matchMedia('(max-width: 860px)');
const body = document.body;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
// distances read like an old fingerpost: whole miles and quarters
const miles = (m) => {
  const q = Math.round(m * 4) / 4;
  const whole = Math.floor(q);
  const frac = { 0: '', 0.25: '¼', 0.5: '½', 0.75: '¾' }[q - whole];
  return `${whole || (frac ? '' : 0)}${frac}`;
};

const ui = Object.fromEntries(
  ['map', 'bike', 'dots', 'card', 'stopn', 'plate', 'place', 'area', 'why', 'then-img', 'now', 'then-year', 'then-title', 'then-medium', 'then-look', 'then-credit',
    'then-elsewhere', 'enter', 'room-n', 'room-title', 'next', 'back', 'note', 'note-title', 'note-text', 'throttle', 'ride-all', 'radio', 'radio-now', 'bar', 'leg', 'mph', 'road', 'skip',
    'sound', 'sound-label', 'credit-line', 'announce'].map((k) => [k.replace(/-(\w)/g, (_, c) => c.toUpperCase()), $(`[data-${k}]`)]),
);
ui.intro = $('#intro');
ui.creditsDlg = $('#credits');

const legs = await fetch('route/legs.json').then((r) => r.json());
for (const leg of legs) {
  // the road name under the plate only changes for roads ridden long enough to be read
  const min = Math.max(800, leg.metres * 0.06);
  const ends = [...leg.roads.slice(1).map(([at]) => at), leg.metres];
  const kept = leg.roads.filter(([at], k) => k === 0 || ends[k] - at >= min);
  leg.signs = kept.filter(([, ref], k) => k === 0 || ref !== kept[k - 1][1]);
}
const LAST = stops.length - 1;

const state = { at: 0, reached: 0, mode: 'intro', busy: false };
const say = (t) => {
  ui.announce.textContent = '';
  requestAnimationFrame(() => (ui.announce.textContent = t));
};
const credit = (t) => (ui.creditLine.textContent = t);
function setMode(m) {
  state.mode = m;
  body.classList.toggle('is-riding', m === 'riding');
  body.classList.toggle('is-travel', m === 'travel');
  body.classList.toggle('is-stop', m === 'stop' || m === 'room');
  body.classList.toggle('is-room', m === 'room');
  sound.setMode(m === 'riding' ? 'ride' : m === 'room' ? 'room' : 'board');
  // nothing on the board runs behind a room: the piece and its loop sleep until the visitor comes back
  if (m === 'room') ride.stop();
  else if (!ride.live) ride.start();
  const free = m === 'stop';
  for (const h of ['dragPan', 'scrollZoom', 'doubleClickZoom', 'touchZoomRotate']) ride.map[h][free ? 'enable' : 'disable']();
  if (free) ride.map.touchZoomRotate.disableRotation();
  paintMarkers();
}

// ---------------------------------------------------------------- sound
function syncSound() {
  ui.sound.setAttribute('aria-pressed', String(sound.on));
  ui.soundLabel.textContent = sound.on ? 'Sound on' : 'Sound off';
  body.classList.toggle('is-muted', !sound.on);
  soundMenu.paint();
}
async function setSound(on) {
  if (on === sound.on) return;
  if (on) {
    await sound.enable();
    if (state.mode === 'riding') sound.kick();
  } else sound.disable();
  syncSound();
}
ui.sound.addEventListener('click', () => setSound(!sound.on));
// the sound menu: three levels for the whole museum, and the voices on their own
const soundMenu = createSoundMenu({ setSound });
// the radio on the road: what is playing, and a knob to change the record
const paintRadio = () => {
  const r = sound.nowPlaying;
  ui.radioNow.textContent = `${r.artist}, “${r.song}” (${r.year})`;
};
paintRadio();
sound.onChange(paintRadio);
ui.radio.addEventListener('click', () => sound.nextTrack());

// interface sounds: a light tick under the pointer, a knock on press (mouse only, never on touch scrolls)
let lastTick = null;
addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const t = e.target.closest?.('button:not(:disabled), a[href], [role="button"], input[type="range"]');
  if (t && t !== lastTick) sound.ui(t.matches('.mk-n') ? 'pin' : 'hover');
  lastTick = t;
});
addEventListener('pointerdown', (e) => {
  if (e.target.closest?.('button:not(:disabled), a[href], [role="button"]')) sound.ui('press');
});

// ---------------------------------------------------------------- the board
const ride = new Ride({ mapEl: ui.map, canvas: ui.bike, stops, legs });
if (import.meta.env.DEV) Object.assign(window, { __ride: ride, __gsap: gsap, __sound: sound });

// room left on the map for the panels, so the road is never under the card or the plate
function pad(kind) {
  const w = innerWidth;
  const h = innerHeight;
  if (narrow.matches) {
    const bottom = { stop: h * 0.56, intro: h * 0.6, ride: 190 }[kind];
    return { top: 80, bottom, left: 36, right: 36 };
  }
  if (kind === 'stop') return { top: 110, bottom: 90, left: 90, right: Math.min(440, w * 0.34) + 110 };
  if (kind === 'intro') return { top: 110, bottom: 90, left: Math.min(540, Math.max(360, w * 0.33)) + 90, right: 90 };
  return { top: 120, bottom: 200, left: 110, right: 110 };
}
const legsBetween = (a, b) => Array.from({ length: Math.max(1, Math.abs(b - a)) }, (_, k) => Math.min(a, b) + k);
const legAt = (i) => Math.min(i, legs.length - 1);
const frameStop = (i, kind, ms = 1000) => ride.frame([legAt(i)], pad(kind), { duration: reduce ? 0 : ms });

// stop buttons on the atlas (the Ace is both stop 1 and stop 8: one pin, two numbers)
const places = new Map();
stops.forEach((s, i) => places.set(s.place, [...(places.get(s.place) || []), i]));
for (const idx of places.values()) {
  const s = stops[idx[0]];
  const el = document.createElement('div');
  el.className = 'mk';
  el.innerHTML = `${idx.map((i) => `<button type="button" class="mk-n" data-go="${i}">${i + 1}</button>`).join('')}<span class="mk-name">${esc(s.place)}</span>`;
  ride.marker(el, [s.sv.lng, s.sv.lat]);
}
function paintMarkers() {
  $$('[data-go]').forEach((b) => {
    const i = Number(b.dataset.go);
    const open = state.mode === 'stop' && i !== state.at && i <= state.reached + 1;
    b.classList.toggle('is-done', i <= state.reached);
    b.classList.toggle('is-here', i === state.at);
    b.classList.toggle('is-next', i === state.reached + 1);
    b.disabled = !open;
    b.setAttribute('aria-label', `Stop ${i + 1}: ${stops[i].place}${i === state.at ? ' (you are here)' : i > state.reached + 1 ? ' (ride the stops before it first)' : ''}`);
  });
}
ui.map.addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]');
  if (b && !b.disabled) go(Number(b.dataset.go));
});

// the fingerpost planted at the current stop
const post = document.createElement('div');
post.className = 'post';
post.setAttribute('aria-hidden', 'true');
let postMarker = null;
function plantPost(i) {
  const s = stops[i];
  const p = stops[i - 1];
  const n = stops[i + 1];
  const back = p ? `<button class="post-arm post-arm--back" type="button" data-post-back aria-label="Back to ${esc(p.place)}"><b>${miles(legs[i - 1].miles)}</b>${esc(p.place)}</button>` : `<span class="post-arm post-arm--back">${esc(s.place)}</span>`;
  const to = n
    ? `<button class="post-arm post-arm--to" type="button" data-post-next aria-label="Ride on to ${esc(n.place)}">${esc(n.place)}<b>${miles(legs[i].miles)}</b></button>`
    : `<button class="post-arm post-arm--to" type="button" data-post-next>Credits</button>`;
  post.innerHTML = back + to;
  postMarker ??= ride.marker(post, [s.sv.lng, s.sv.lat], 'bottom', [-92, -4]);
  postMarker.setLngLat([s.sv.lng, s.sv.lat]);
  post.classList.remove('is-up');
  requestAnimationFrame(() => requestAnimationFrame(() => post.classList.add('is-up')));
}
post.addEventListener('click', (e) => {
  if (state.mode !== 'stop' || state.busy) return;
  if (e.target.closest('[data-post-next]')) next();
  else if (e.target.closest('[data-post-back]')) go(state.at - 1);
});

// progress dots, top right
ui.dots.innerHTML = stops.map((s, i) => `<li data-dot="${i}"><span class="sr">Stop ${i + 1}, ${esc(s.place)}</span></li>`).join('');
function paintDots() {
  $$('[data-dot]').forEach((d, i) => {
    d.classList.toggle('is-done', i <= state.reached);
    d.classList.toggle('is-here', i === state.at);
  });
}

// ---------------------------------------------------------------- the museum card at a stop
const svURL = ({ lat, lng, h }) => `https://www.google.com/maps?layer=c&cbll=${lat},${lng}&cbp=12,${h},0,0,0&output=svembed`;
const svLink = ({ lat, lng, h }) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}&heading=${h}`;
function setView(v) {
  const s = stops[state.at];
  const now = v === 'now';
  $$('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
  ui.thenImg.hidden = now;
  ui.now.hidden = !now;
  // Street View only loads when asked for: it is slow, and it is the part we do not control
  if (now && !ui.now.firstChild) {
    ui.now.innerHTML = `<iframe src="${svURL(s.sv)}" title="Street View today: ${esc(s.place)}, ${esc(s.area)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allow="accelerometer; gyroscope; fullscreen" allowfullscreen></iframe><a class="now-link" href="${svLink(s.sv)}" target="_blank" rel="noopener">Open in Google Maps</a>`;
  }
  credit(now ? 'Street View © Google' : `Archive: ${s.then.credit}`);
}
$$('[data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

function paintStop(i) {
  const s = stops[i];
  const r = rooms[s.room];
  const t = s.then;
  ui.stopn.textContent = `Stop ${i + 1} of ${stops.length}`;
  ui.plate.textContent = [s.plate.street, s.plate.district].filter(Boolean).join(', ');
  ui.place.textContent = s.place;
  ui.area.textContent = s.area;
  ui.why.textContent = s.why;
  ui.roomN.textContent = s.room + 1;
  ui.roomTitle.textContent = r.title;
  ui.enter.setAttribute('aria-label', `Enter room ${s.room + 1}: ${r.title}, ${r.medium}`);
  ui.thenImg.src = t.src;
  ui.thenImg.alt = `${t.title}, ${t.year}. ${t.credit}.`;
  ui.thenYear.textContent = t.year;
  ui.thenTitle.textContent = t.title;
  ui.thenMedium.textContent = t.medium;
  ui.thenLook.textContent = t.look;
  ui.thenCredit.textContent = t.credit;
  ui.thenElsewhere.hidden = !t.elsewhere;
  if (t.elsewhere) ui.thenElsewhere.innerHTML = `${esc(t.elsewhere.text)} <a href="${t.elsewhere.href}" target="_blank" rel="noopener">See it at the London Museum</a>`;
  ui.now.innerHTML = '';
  const n = stops[i + 1];
  ui.next.innerHTML = i === LAST ? 'The end of the run: credits <kbd>→</kbd>' : `Ride on to <b>${esc(n.place)}</b> · ${miles(legs[i].miles)} mi <kbd>→</kbd>`;
  ui.back.hidden = i === 0;
  if (i > 0) ui.back.innerHTML = `<kbd>←</kbd> Back to ${esc(stops[i - 1].place)}`;
  setView('then');
}

function arrive(i) {
  state.at = i;
  state.reached = Math.max(state.reached, i);
  paintStop(i);
  plantPost(i);
  paintDots();
  setMode('stop');
  state.busy = false;
  frameStop(i, 'stop');
  sound.ui('arrive');
  setTimeout(() => sound.ui('paper'), 120);
  const s = stops[i];
  roomShell.warm(s.room);
  say(`Stop ${i + 1} of ${stops.length}: ${s.place}, ${s.area}. Press E to enter room ${s.room + 1}, ${rooms[s.room].title}. Right arrow to ride on.`);
  if (!reduce) gsap.fromTo(ui.card, { x: narrow.matches ? 0 : 36, y: narrow.matches ? 40 : 0, opacity: 0 }, { x: 0, y: 0, opacity: 1, duration: 0.7, ease: 'expo.out' });
  // then its contents settle one after the other, like a label being read
  if (!reduce) gsap.from(ui.card.querySelectorAll('.card-body > *, .card-foot > *'), { y: 14, opacity: 0, duration: 0.6, stagger: 0.05, delay: 0.15, ease: 'power3.out', clearProps: 'all' });
  ui.enter.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- riding a leg: hold to ride
const held = new Set();
const syncCtl = () => {
  ride.ctl.throttle = held.size > 0;
  ui.throttle.classList.toggle('is-held', ride.ctl.throttle);
  ui.rideAll.classList.toggle('is-held', ride.ctl.auto);
  body.classList.toggle('is-moving', ride.ctl.throttle || ride.ctl.auto);
};
let downAt = 0;
ui.throttle.addEventListener('pointerdown', (e) => {
  if (state.mode !== 'riding' || e.button > 0) return;
  e.preventDefault();
  ui.throttle.setPointerCapture?.(e.pointerId);
  downAt = performance.now();
  held.add('pointer');
  syncCtl();
});
const release = () => {
  if (!held.delete('pointer')) return;
  if (performance.now() - downAt < 260) ride.ctl.auto = true; // a quick tap rides the whole leg
  syncCtl();
};
ui.throttle.addEventListener('pointerup', release);
ui.throttle.addEventListener('pointercancel', release);
// keyboard "click" on the focused plate (Enter): ride the whole leg
ui.throttle.addEventListener('click', (e) => {
  if (e.detail !== 0 || state.mode !== 'riding') return;
  ride.ctl.auto = true;
  syncCtl();
});
ui.rideAll.addEventListener('click', () => {
  if (state.mode !== 'riding') return;
  ride.ctl.auto = true;
  syncCtl();
});
ui.skip.addEventListener('click', () => (ride.ctl.skip = true));

function note(title, text) {
  ui.noteTitle.textContent = title;
  ui.noteText.textContent = text;
  ui.note.classList.add('is-on');
  if (!reduce) gsap.fromTo(ui.note, { y: -16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, ease: 'expo.out' });
}

async function rideLeg() {
  if (state.busy || state.at >= LAST) return;
  state.busy = true;
  const from = state.at;
  const leg = legs[from];
  const info = legNotes[from];
  const dest = stops[from + 1];
  held.clear();
  ride.ctl.auto = false;
  syncCtl();
  post.classList.remove('is-up');
  setMode('riding');
  ui.leg.textContent = `${stops[from].place} to ${dest.place}, ${miles(leg.miles)} miles`;
  ui.road.textContent = leg.signs[0]?.[1] || leg.main[0];
  ui.bar.style.transform = 'scaleX(0)';
  ui.mph.textContent = '0';
  credit('Map data © OpenStreetMap contributors · Tiles OpenFreeMap · Routes OSRM');
  ride.frame([from], pad('ride'), { duration: reduce ? 0 : 900 });
  ui.rideAll.focus({ preventScroll: true });
  say(`Riding to ${dest.place}, ${Math.round(leg.miles)} miles. Press Ride there to go, or hold the throttle button. Escape skips to the stop.`);
  sound.kick();
  let road = '';
  let shown = -1;
  await ride.ride(from, { peak: info.peak }, ({ p, mph, rpm, shifted, ton }) => {
    ui.bar.style.transform = `scaleX(${p})`;
    ui.mph.textContent = Math.round(mph);
    const real = p * leg.metres;
    const cur = [...leg.signs].reverse().find(([at]) => at <= real)?.[1] || leg.main[0];
    if (cur !== road) ui.road.textContent = road = cur;
    sound.set({ rpm, mph, throttle: ride.ctl.throttle || ride.ctl.auto });
    if (shifted > 0) sound.shift();
    progress.ride.top = Math.max(progress.ride.top, mph);
    const k = info.notes.findLastIndex(([at]) => p >= at);
    if (k !== shown && k >= 0 && p < 0.97) {
      shown = k;
      note(info.notes[k][1], info.notes[k][2]);
    }
    if (ton) {
      progress.ride.ton = true;
      body.classList.add('is-ton');
      say('The ton: one hundred miles an hour.');
      setTimeout(() => body.classList.remove('is-ton'), 2600);
    }
  });
  ui.note.classList.remove('is-on');
  progress.ride.miles += leg.miles;
  held.clear();
  ride.ctl.auto = false;
  syncCtl();
  sound.off();
  arrive(from + 1);
}

// back to a stop already ridden, or on to the next one: the piece slides along the roads
async function travelTo(i) {
  state.busy = true;
  const from = state.at;
  post.classList.remove('is-up');
  setMode('travel');
  ride.frame(legsBetween(from, i), pad('ride'), { duration: reduce ? 0 : 800 });
  say(`Travelling to ${stops[i].place}.`);
  sound.kick();
  await ride.travel(from, i, reduce ? 0 : 2000);
  sound.off();
  arrive(i);
}
function go(i) {
  if (state.mode !== 'stop' || state.busy || i === state.at || i < 0 || i > LAST || i > state.reached + 1) return;
  if (i === state.at + 1 && i > state.reached) return rideLeg();
  travelTo(i);
}
const next = () => (state.at === LAST ? openCredits() : go(state.at + 1));
ui.next.addEventListener('click', next);
ui.back.addEventListener('click', () => go(state.at - 1));

// ---------------------------------------------------------------- rooms
const roomShell = createRooms({
  ride,
  sound,
  soundMenu,
  soundButton,
  onClose: (after) => {
    setMode('stop');
    if (after === 'ride') return next();
    if (after === 'credits') return openCredits();
    ui.enter.focus({ preventScroll: true });
  },
});
if (import.meta.env.DEV) window.__openRoom = (i) => roomShell.open(i);
ui.enter.addEventListener('click', () => {
  if (state.mode !== 'stop' || state.busy) return;
  setMode('room');
  roomShell.open(stops[state.at].room, ui.enter.getBoundingClientRect());
});

// ---------------------------------------------------------------- credits sheet
function openCredits() {
  if (!ui.creditsDlg.open) ui.creditsDlg.showModal();
}
$$('[data-open-credits]').forEach((b) => b.addEventListener('click', openCredits));
$$('.sheet').forEach((d) => d.addEventListener('click', (e) => (e.target === d || e.target.closest('[data-close]')) && d.close()));

// ---------------------------------------------------------------- keyboard
const typing = (e) => e.target.closest?.('input, textarea, select, [contenteditable]');
const dialogOpen = () => $$('dialog').some((d) => d.open);
const THROTTLE = ['Space', 'KeyW', 'ArrowUp'];
addEventListener('keydown', (e) => {
  if (typing(e) || dialogOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
  if (state.mode === 'riding') {
    if (THROTTLE.includes(e.code)) {
      e.preventDefault();
      held.add(e.code);
      syncCtl();
    } else if (e.key === 'Escape') ride.ctl.skip = true;
    return;
  }
  if (state.mode !== 'stop' || state.busy) return;
  const k = e.key.toLowerCase();
  if (k === 'e') ui.enter.click();
  else if (k === 'r') setView(ui.now.hidden ? 'now' : 'then');
  else if (e.key === 'ArrowRight' || k === 'n') {
    e.preventDefault();
    next();
  } else if (e.key === 'ArrowLeft' && state.at > 0) {
    e.preventDefault();
    go(state.at - 1);
  }
});
addEventListener('keyup', (e) => {
  if (!THROTTLE.includes(e.code)) return;
  if (state.mode === 'riding') e.preventDefault(); // no button "click" from the space bar
  held.delete(e.code);
  syncCtl();
});
addEventListener('blur', () => {
  held.clear();
  syncCtl();
});
let resizing = 0;
addEventListener('resize', () => {
  ride.resize();
  clearTimeout(resizing);
  resizing = setTimeout(() => {
    if (state.mode === 'riding' || state.mode === 'travel') return;
    frameStop(state.at, state.mode === 'intro' ? 'intro' : 'stop', 0);
  }, 150);
});

// ---------------------------------------------------------------- intro: the Triton waits outside the Ace
paintStop(0);
paintDots();
paintMarkers();
credit('Map data © OpenStreetMap contributors · Tiles OpenFreeMap');
ride.ready
  .then(() => {
    ride.park(0);
    frameStop(0, 'intro', 0);
    ride.start();
  })
  .catch((err) => console.error(err))
  .finally(() => body.classList.add('is-loaded'));

async function start(withSound, btn) {
  if (state.mode !== 'intro') return;
  state.mode = 'starting';
  // quicker than the map and the Triton: the button says it is working, and the run waits for them
  const early = !body.classList.contains('is-loaded');
  if (early) btn?.setAttribute('aria-busy', 'true');
  // the sound starts inside the click itself (browsers ask for that)
  if (withSound) await sound.enable().catch(() => sound.disable());
  syncSound();
  if (early) await ride.ready.catch(() => {});
  btn?.removeAttribute('aria-busy');
  ui.intro.classList.add('is-leaving');
  ride.st.rpm = 1;
  sound.kick();
  ride.kick();
  await wait(reduce ? 0 : 700);
  sound.off();
  ui.intro.hidden = true;
  body.classList.remove('is-intro');
  arrive(0);
}
ui.intro.addEventListener('click', (e) => {
  const b = e.target.closest('[data-start]');
  if (b) start(b.dataset.start === 'sound', b);
});
