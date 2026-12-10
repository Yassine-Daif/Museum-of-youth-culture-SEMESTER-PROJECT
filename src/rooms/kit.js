import { sound } from '../audio.js';
// Small helpers shared by the room modules.
export const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const fine = matchMedia('(pointer: fine)').matches;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function html(str) {
  const t = document.createElement('template');
  t.innerHTML = str.trim();
  return t.content.firstElementChild;
}
export const $ = (s, el) => el.querySelector(s);
export const $$ = (s, el) => [...el.querySelectorAll(s)];

// listeners that are removed when the room closes
export function bag() {
  const offs = [];
  return {
    on(el, ev, fn, opt) {
      el.addEventListener(ev, fn, opt);
      offs.push(() => el.removeEventListener(ev, fn, opt));
    },
    raf(fn) {
      let id = 0;
      let last = performance.now();
      const loop = (t) => {
        const dt = Math.min(0.05, (t - last) / 1000);
        last = t;
        fn(dt, t / 1000);
        id = requestAnimationFrame(loop);
      };
      id = requestAnimationFrame(loop);
      offs.push(() => cancelAnimationFrame(id));
    },
    add(fn) {
      offs.push(fn);
    },
    clear() {
      offs.splice(0).forEach((f) => f());
    },
  };
}

// a canvas that follows its element's size at device pixel ratio
export function fitCanvas(c, max = 2) {
  const dpr = Math.min(devicePixelRatio || 1, max);
  const r = c.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width * dpr));
  const h = Math.max(1, Math.round(r.height * dpr));
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return { w, h, dpr };
}

// a privacy-enhanced YouTube player inside el; resolves when the iframe exists.
// YouTube starts at full volume: the IFrame API is told the site's level as soon as the player listens,
// and the site's music steps aside while it plays.
export function youtube(el, id, { autoplay = true, title = 'Video' } = {}) {
  el.innerHTML = '';
  const f = document.createElement('iframe');
  f.src = `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(location.origin)}${autoplay ? '&autoplay=1' : ''}`;
  f.title = title;
  f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  f.allowFullscreen = true;
  f.referrerPolicy = 'strict-origin-when-cross-origin';
  const send = (func, args = []) => f.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args, id: 1, channel: 'widget' }), '*');
  const level = () => send('setVolume', [sound.videoLevel()]);
  f.addEventListener('load', () => {
    f.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*');
    level();
    // the player only obeys once it is ready: say it again while it wakes
    for (const ms of [250, 700, 1500, 3000]) setTimeout(level, ms);
  });
  const off = sound.onChange(level);
  sound.focus(true);
  // released when the player leaves the page (the room closes or another record replaces it)
  const gone = new MutationObserver(() => {
    if (f.isConnected) return;
    gone.disconnect();
    off();
    sound.focus(false);
  });
  gone.observe(document.body, { childList: true, subtree: true });
  el.append(f);
  return f;
}

// pointer drag helper (mouse, pen, touch)
export function drag(el, { start, move, end }, b) {
  let on = null;
  b.on(el, 'pointerdown', (e) => {
    if (e.button > 0) return;
    on = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
    el.setPointerCapture(e.pointerId);
    start?.(e, on);
  });
  b.on(el, 'pointermove', (e) => {
    if (!on || e.pointerId !== on.id) return;
    const dx = e.clientX - on.x;
    const dy = e.clientY - on.y;
    on.x = e.clientX;
    on.y = e.clientY;
    move?.(e, dx, dy, on);
  });
  const stop = (e) => {
    if (!on || e.pointerId !== on.id) return;
    end?.(e, on);
    on = null;
  };
  b.on(el, 'pointerup', stop);
  b.on(el, 'pointercancel', stop);
}
