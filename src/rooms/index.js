// The room shell: opens out of the blue plaque, hosts one room module, hands out the badge.
// Each room is its own module (own scene, own CSS), loaded only when the visitor walks in.
import { gsap } from 'gsap';
import { rooms } from '../rooms.js';
import { stops } from '../stops.js';
import { progress, BADGES, badgeURL } from '../progress.js';
import { html, esc, bag, reduce, $, $$ } from './kit.js';

const modules = {
  cafe: () => import('./cafe.js'),
  jukebox: () => import('./jukebox.js'),
  jacket: () => import('./jacket.js'),
  photo: () => import('./photo.js'),
  machine: () => import('./machine.js'),
  memory: () => import('./memory.js'),
  press: () => import('./press.js'),
  cinema: () => import('./screen.js'),
};

// The heavy files of each room (models, big textures), fetched in the background at its stop, so the room opens at
// once. Only fetched, never changed: the browser keeps them and the room's own loaders find them there.
const WARM = {
  cafe: ['models/cafe.glb', 'models/pumps.glb', 'models/bike-lod.glb', 'models/rockers.glb', 'models/lorry.glb', 'tex/city.webp', 'tex/city-lights.webp',
    ...['road', 'forecourt', 'verge'].flatMap((k) => ['col', 'nor', 'rgh'].map((m) => `tex/${k}-${m}.webp`))],
  jukebox: ['models/jukebox.glb'],
  photo: ['rooms/darkroom.webp'],
  machine: ['models/garage.glb', 'models/triton-tripo.glb', 'machine/norvin.webp', 'machine/triton.webp'],
  memory: ['models/tape.glb'],
  press: ['models/scooter.glb', 'models/triton-tripo.glb'],
  cinema: ['models/tv.glb'],
};
const warmed = new Set();

export function createRooms({ ride, sound, soundMenu, soundButton, onClose }) {
  const dlg = document.getElementById('room');
  let live = null; // { b, destroy, from }

  dlg.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });

  function pocket() {
    return rooms
      .map((r) => {
        const has = progress.badges.has(r.id);
        return `<li class="rm-slot${has ? ' is-full' : ''}" data-slot="${r.id}" title="${esc(has ? BADGES[r.id].name : r.title)}">${has ? `<img src="${badgeURL(r.id, 96)}" alt="${esc(BADGES[r.id].name)} badge" />` : ''}</li>`;
      })
      .join('');
  }

  async function open(i, rect) {
    if (live) return;
    const room = rooms[i];
    const stopIdx = stops.findIndex((s) => s.room === i);
    const nextStop = stops[stopIdx + 1];
    const b = bag();
    dlg.className = `room room--${room.id}`;
    dlg.innerHTML = '';
    const shell = html(`
      <div class="rm">
        <header class="rm-bar">
          <div class="rm-id">
            <p class="rm-kicker">Room ${i + 1} of ${rooms.length} · <span>${esc(room.medium)}</span></p>
            <h2 class="rm-title" id="room-title">${esc(room.title)}</h2>
          </div>
          <p class="rm-q">${esc(room.question)}</p>
          <div class="rm-actions">
            <ol class="rm-pocket" aria-label="Badges collected">${pocket()}</ol>
            ${soundButton ? soundButton('rm-sound') : ''}
            <button class="rm-close" type="button" data-rm-close><span>Back to the road</span><kbd>Esc</kbd></button>
          </div>
        </header>
        <div class="rm-stage" data-rm-stage><p class="rm-loading">Opening the room…</p></div>
        <div class="rm-done" data-rm-done hidden>
          <img class="rm-done-badge" alt="" data-rm-done-badge />
          <p class="rm-done-text"><span data-rm-done-name></span> sewn on your jacket.</p>
          <button class="rm-next" type="button" data-rm-next>${nextStop ? `Ride on to ${esc(nextStop.place)}` : 'The end of the run'} <span aria-hidden="true">→</span></button>
          <button class="rm-stay" type="button" data-rm-stay>Stay a little</button>
        </div>
        <p class="sr" aria-live="polite" data-rm-say></p>
      </div>`);
    dlg.append(shell);
    dlg.showModal();
    soundMenu?.into(dlg);
    sound?.ui("open");
    const stage = $('[data-rm-stage]', shell);
    const sayEl = $('[data-rm-say]', shell);
    const say = (t) => {
      sayEl.textContent = '';
      requestAnimationFrame(() => (sayEl.textContent = t));
    };

    // opening: the plaque grows into the room
    const cx = rect ? rect.left + rect.width / 2 : innerWidth / 2;
    const cy = rect ? rect.top + rect.height / 2 : innerHeight / 2;
    live = { b, destroy: null, from: { cx, cy } };
    if (!reduce) await gsap.fromTo(dlg, { clipPath: `circle(${rect ? rect.width / 2 : 40}px at ${cx}px ${cy}px)` }, { clipPath: `circle(150% at ${cx}px ${cy}px)`, duration: 0.9, ease: 'power3.inOut', clearProps: 'clipPath' });

    const unlocked = new Set();
    const noteEls = [];
    let completed = progress.badges.has(room.id);

    const ctx = {
      room,
      index: i,
      stage,
      ride,
      sound,
      progress,
      b,
      say,
      // the reading notes, placed wherever the room wants them
      notes(container, cls = '') {
        const ol = html(`<ol class="rm-notes ${cls}">${room.reading
          .map(
            (n, k) => `<li class="rm-note is-locked" data-note="${k}">
              <span class="rm-note-n" aria-hidden="true">${k + 1}</span>
              <div class="rm-note-body">
                <p class="rm-note-hint"><span class="sr">Locked: </span>${esc(n.hint)}</p>
                <h3 class="rm-note-title">${esc(n.title)}</h3>
                <p class="rm-note-text">${esc(n.text)}</p>
              </div>
            </li>`,
          )
          .join('')}</ol>`);
        container.append(ol);
        noteEls.push(ol);
        unlocked.forEach((k) => openNote(ol, k, true));
        return ol;
      },
      unlock(k) {
        if (unlocked.has(k)) return;
        unlocked.add(k);
        noteEls.forEach((ol) => openNote(ol, k));
        say(`${room.reading[k].title}. ${room.reading[k].text}`);
        if (unlocked.size === room.reading.length) setTimeout(() => ctx.complete(), reduce ? 0 : 1400);
      },
      isUnlocked: (k) => unlocked.has(k),
      complete() {
        if (completed) return;
        completed = true;
        progress.badges.add(room.id);
        award();
      },
    };

    function openNote(ol, k, instant) {
      const li = $(`[data-note="${k}"]`, ol);
      if (!li || !li.classList.contains('is-locked')) return;
      li.classList.remove('is-locked');
      li.classList.add('is-open');
      if (!instant && !reduce) {
        gsap.fromTo($('.rm-note-body', li), { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.7, ease: 'expo.out' });
        gsap.fromTo($('.rm-note-n', li), { scale: 1.6 }, { scale: 1, duration: 0.6, ease: 'back.out(2)' });
      }
    }

    function award() {
      const done = $('[data-rm-done]', shell);
      $('[data-rm-done-badge]', shell).src = badgeURL(room.id, 256);
      $('[data-rm-done-name]', shell).textContent = `“${BADGES[room.id].name}”`;
      done.hidden = false;
      say(`Room complete. Badge “${BADGES[room.id].name}” sewn on your jacket.`);
      const slot = $(`[data-slot="${room.id}"]`, shell);
      slot.classList.add('is-full');
      slot.innerHTML = `<img src="${badgeURL(room.id, 96)}" alt="${esc(BADGES[room.id].name)} badge" />`;
      if (!reduce) {
        gsap.fromTo(done, { opacity: 0 }, { opacity: 1, duration: 0.4 });
        gsap.fromTo('.rm-done-badge', { scale: 0.2, rotate: -40 }, { scale: 1, rotate: 0, duration: 1.1, ease: 'elastic.out(1, 0.55)' });
        gsap.fromTo(slot, { scale: 2.2 }, { scale: 1, duration: 0.8, delay: 0.5, ease: 'back.out(2)' });
      }
      $('[data-rm-next]', shell).focus({ preventScroll: true });
    }

    b.on($('[data-rm-close]', shell), 'click', () => close());
    b.on($('[data-rm-next]', shell), 'click', () => close(nextStop ? 'ride' : 'credits'));
    b.on($('[data-rm-stay]', shell), 'click', () => {
      $('[data-rm-done]', shell).hidden = true;
      shell.classList.add('is-complete');
    });

    try {
      const mod = await modules[room.id]();
      stage.innerHTML = '';
      live.destroy = (await mod.default(ctx)) || null;
    } catch (err) {
      console.error(err);
      stage.innerHTML = '<p class="rm-loading">This room could not open. Check your connection and try again.</p>';
    }
    if (completed) shell.classList.add('is-complete');
  }

  async function close(after) {
    if (!live) return;
    const { b, destroy, from } = live;
    if (!reduce) await gsap.to(dlg, { clipPath: `circle(0px at ${from.cx}px ${from.cy}px)`, duration: 0.6, ease: 'power3.in' });
    try {
      destroy?.();
    } catch (err) {
      console.error(err);
    }
    b.clear();
    $$('iframe', dlg).forEach((f) => f.remove());
    soundMenu?.home();
    dlg.close();
    sound?.ui("close");
    gsap.set(dlg, { clearProps: 'clipPath' });
    dlg.innerHTML = '';
    live = null;
    onClose(after);
  }

  // after the stop has settled and the page is idle, one file after the other, at low priority
  function warm(i) {
    const room = rooms[i];
    if (!room || warmed.has(room.id) || navigator.connection?.saveData) return;
    warmed.add(room.id);
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200));
    setTimeout(
      () =>
        idle(async () => {
          modules[room.id]?.().catch(() => {});
          for (const url of WARM[room.id] || []) {
            await fetch(url, { priority: 'low' })
              .then((r) => r.ok && r.arrayBuffer())
              .catch(() => {});
          }
        }, { timeout: 3000 }),
      1500,
    );
  }

  return { open, close, warm };
}
