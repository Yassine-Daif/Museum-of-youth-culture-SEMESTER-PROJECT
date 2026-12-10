// Room 3 · The Jacket · Clothing
// Five real jackets, from a 1960s café to a 2014 reunion, each hung as a print under a lamp. The wearer is cut out of
// the photograph and stands off the print; every badge, slogan and stud is cut out along its own outline. When the
// lamp finds one it lifts off the leather (or lights up, if it is painted). Click it: it flies to the museum label.
// The jacket you choose is then worn by the rider on the map.
// Tech: CSS 3D (one perspective, preserve-3d layers pushed forward with translateZ and scaled back so they line up
// with the print at rest), SVG hit shapes traced on the photographs, GSAP for the flight, canvas 2D for the back patch.
// Assets: public/jackets/<id>/ (photo, subject matte, h-* cut-outs, z-* zooms), built by tools/jackets/make_jackets.py.
import './jacket.css';
import { gsap } from 'gsap';
import { html, $, $$, esc, reduce, fine, clamp, lerp } from './kit.js';
import { progress } from '../progress.js';
import { JACKETS, TAGS } from './jackets-data.js';

const BASE = 'jackets/';
const P = 1800; // perspective (px)
const Z_SUB = 54; // the wearer stands this far off the print
const Z_HOT = Z_SUB + 2;
const TILT = 6; // degrees, at the edge of the stage

export default async function jacket(ctx) {
  const { stage, b } = ctx;
  const geo = await fetch(`${BASE}jackets.json`).then((r) => r.json());
  const byId = Object.fromEntries(geo.map((g) => [g.id, g]));
  const list = JACKETS.filter((j) => byId[j.id]);
  const read = new Map(list.map((j) => [j.id, new Set()]));
  let cur = null;
  let sel = null;
  let worn = progress.jacketId || null;

  const root = html(`
    <div class="jk">
      <nav class="jk-rail" aria-label="Jackets">
        <ol>${list
          .map(
            (j, i) => `<li><button class="jk-thumb" type="button" data-pick="${i}" aria-pressed="false">
              <span class="jk-thumb-img"><img src="${BASE}${j.id}/thumb.webp" alt="" draggable="false" /></span>
              <span class="jk-thumb-name">${esc(j.name)}</span>
              <span class="jk-thumb-meta"><span>${esc(j.date)}</span><span data-count="${j.id}"></span></span>
            </button></li>`,
          )
          .join('')}</ol>
      </nav>
      <div class="jk-stage" data-stage>
        <div class="jk-hang" data-hang><div class="jk-print" data-print></div></div>
        <div class="jk-lamp" aria-hidden="true"></div>
        <p class="jk-hint" data-hint>${fine ? 'Move the lamp over the jacket. Click a badge or a slogan.' : 'Tap a badge or a slogan.'}</p>
      </div>
      <aside class="jk-label">
        <div class="jk-card">
          <header class="jk-head">
            <h3 class="jk-name" data-name></h3>
            <p class="jk-cap" data-cap></p>
          </header>
          <div class="jk-read" data-read aria-live="polite"></div>
          <p class="jk-tally" data-tally></p>
          <ul class="jk-marks" data-marks aria-label="Marks on this jacket"></ul>
          <p class="jk-credit" data-credit></p>
        </div>
        <button class="jk-wear" type="button" data-wear>Wear this jacket on the road</button>
        <div data-notes></div>
      </aside>
    </div>`);
  stage.append(root);
  ctx.notes($('[data-notes]', root), 'jk-notes');

  const stageEl = $('[data-stage]', root);
  const hang = $('[data-hang]', root);
  const print = $('[data-print]', root);
  const readEl = $('[data-read]', root);
  const marksEl = $('[data-marks]', root);
  const wearBtn = $('[data-wear]', root);
  stageEl.style.perspective = `${P}px`;

  // ---------------------------------------------------------------- one jacket on the wall
  const pct = (v, of) => `${((v / of) * 100).toFixed(3)}%`;
  const centre = (h) => h.paths[0].c || [h.box[0] + h.box[2] / 2, h.box[1] + h.box[3] / 2];

  function build(j) {
    const g = byId[j.id];
    const kS = (P - Z_SUB) / P;
    const kH = (P - Z_HOT) / P;
    const hots = g.hot.slice().sort((a, b) => b.box[2] * b.box[3] - a.box[2] * a.box[3]); // small ones on top
    const src = (f) => `${BASE}${j.id}/${f}.webp`;
    print.style.aspectRatio = `${g.w} / ${g.h}`;
    print.innerHTML = `
      <div class="jk-mount" aria-hidden="true"></div>
      <img class="jk-photo" src="${src('photo')}" alt="${esc(`${j.name}, ${j.date}. ${j.caption}`)}" draggable="false" />
      ${g.subject ? `<div class="jk-layer" style="transform:translateZ(${Z_SUB}px) scale(${kS})" aria-hidden="true">
        <img class="jk-sub" src="${src('subject')}" alt="" draggable="false" style="left:${pct(g.subject.x, g.w)};top:${pct(g.subject.y, g.h)};width:${pct(g.subject.w, g.w)}" />
      </div>` : ''}
      <div class="jk-layer jk-layer--hot" style="transform:translateZ(${Z_HOT}px) scale(${kH})">
        ${hots
          .map(
            (h) => `<div class="jk-cut jk-cut--${h.kind}" data-cut="${h.id}" style="left:${pct(h.box[0], g.w)};top:${pct(h.box[1], g.h)};width:${pct(h.box[2], g.w)};height:${pct(h.box[3], g.h)}">
              <i class="jk-shade" aria-hidden="true"><b style="-webkit-mask-image:url(${src(`h-${h.id}`)});mask-image:url(${src(`h-${h.id}`)})"></b></i><img src="${src(`h-${h.id}`)}" alt="" draggable="false" />
            </div>`,
          )
          .join('')}
        ${hots.map((h) => { const [x, y] = centre(h); return `<i class="jk-pip" data-pip="${h.id}" style="left:${pct(x, g.w)};top:${pct(y, g.h)}" aria-hidden="true"></i>`; }).join('')}
        <svg class="jk-hits" viewBox="0 0 ${g.w} ${g.h}" preserveAspectRatio="none" aria-hidden="true">
          ${hots
            .map(
              (h) => `<g class="jk-hit" data-hit="${h.id}">${h.paths
                .map((p) => `<path pathLength="1" d="${p.d}"${p.rot ? ` transform="rotate(${p.rot} ${p.c[0]} ${p.c[1]})"` : ''}/>`)
                .join('')}</g>`,
            )
            .join('')}
        </svg>
      </div>`;
    fit();
  }

  function fit() {
    if (!cur) return;
    const g = byId[cur.id];
    const r = stageEl.getBoundingClientRect();
    const padX = clamp(r.width * 0.07, 20, 70);
    const padY = clamp(r.height * 0.08, 24, 64);
    const k = Math.min((r.width - padX * 2) / g.w, (r.height - padY * 2) / g.h);
    print.style.width = `${Math.round(g.w * k)}px`;
    print.style.height = `${Math.round(g.h * k)}px`;
  }
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(fit);
    ro.observe(stageEl);
    b.add(() => ro.disconnect());
  } else b.on(window, 'resize', fit);

  // ---------------------------------------------------------------- the label
  function label() {
    const j = cur;
    const g = byId[j.id];
    const seen = read.get(j.id);
    $('[data-name]', root).textContent = `${j.name}, ${j.date}`;
    $('[data-cap]', root).textContent = j.caption;
    $('[data-credit]', root).textContent = j.credit;
    const all = seen.size === g.hot.length;
    $('[data-tally]', root).textContent = all ? `Every mark read: ${g.hot.length} of ${g.hot.length}.` : `${seen.size} of ${g.hot.length} marks read`;
    marksEl.innerHTML = g.hot
      .map((h) => {
        const d = j.hot[h.id];
        const r = seen.has(h.id);
        return `<li><button type="button" class="jk-mark${r ? ' is-read' : ''}${sel === h.id ? ' is-on' : ''}" data-mark="${h.id}" aria-pressed="${sel === h.id}">${esc(r ? d.t : d.o)}</button></li>`;
      })
      .join('');
    for (const jj of list) {
      const n = read.get(jj.id).size;
      const tot = byId[jj.id].hot.length;
      $(`[data-count="${jj.id}"]`, root).textContent = n ? `${n}/${tot}` : '';
    }
    $$('[data-pick]', root).forEach((el, i) => el.setAttribute('aria-pressed', String(list[i] === j)));
    wearBtn.textContent = worn === j.id ? 'Your rider wears this jacket' : 'Wear this jacket on the road';
    wearBtn.classList.toggle('is-worn', worn === j.id);
    $$('[data-pip]', print).forEach((p) => p.classList.toggle('is-read', seen.has(p.dataset.pip)));
  }

  function empty() {
    readEl.innerHTML = `<p class="jk-empty">A shop sold the jacket plain. Everything on it was added by its owner. Find a mark on the photograph to read it.</p>`;
  }

  // ---------------------------------------------------------------- lamp, tilt, hover
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  b.on(stageEl, 'pointermove', (e) => {
    const r = stageEl.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
    const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
    stageEl.style.setProperty('--lx', `${e.clientX - r.left}px`);
    stageEl.style.setProperty('--ly', `${e.clientY - r.top}px`);
    stageEl.classList.add('is-lit');
    if (fine && !reduce) {
      tilt.ty = clamp(nx, -1, 1) * TILT;
      tilt.tx = -clamp(ny, -1, 1) * TILT * 0.7;
    }
  });
  b.on(stageEl, 'pointerleave', () => {
    stageEl.classList.remove('is-lit');
    tilt.tx = tilt.ty = 0;
    hover(null);
  });
  if (!reduce)
    b.raf((dt) => {
      const a = 1 - Math.exp(-dt * 6);
      tilt.x = lerp(tilt.x, tilt.tx, a);
      tilt.y = lerp(tilt.y, tilt.ty, a);
      print.style.transform = `rotateX(${tilt.x.toFixed(3)}deg) rotateY(${tilt.y.toFixed(3)}deg)`;
    });

  let over = null;
  function hover(id) {
    if (over === id) return;
    if (over) $(`[data-cut="${over}"]`, print)?.classList.remove('is-up');
    over = id;
    if (id) $(`[data-cut="${id}"]`, print)?.classList.add('is-up');
    print.classList.toggle('is-focus', !!(id || sel));
  }
  b.on(print, 'pointerover', (e) => {
    const hit = e.target.closest?.('[data-hit]');
    hover(hit ? hit.dataset.hit : null);
  });
  b.on(print, 'pointerout', (e) => {
    if (!e.relatedTarget?.closest?.('[data-hit]')) hover(null);
  });
  b.on(print, 'click', (e) => {
    const hit = e.target.closest?.('[data-hit]');
    if (hit) select(hit.dataset.hit, true);
  });
  b.on(marksEl, 'click', (e) => {
    const m = e.target.closest('[data-mark]');
    if (m) select(m.dataset.mark, true);
  });

  // ---------------------------------------------------------------- reading a mark
  function select(id, fly) {
    const j = cur;
    const g = byId[j.id];
    const h = g.hot.find((x) => x.id === id);
    const d = j.hot[id];
    if (!h || !d) return;
    if (sel) $(`[data-cut="${sel}"]`, print)?.classList.remove('is-sel');
    sel = id;
    const cut = $(`[data-cut="${id}"]`, print);
    cut.classList.add('is-sel');
    print.classList.add('is-focus');
    $('[data-hint]', root).classList.add('is-gone');
    read.get(j.id).add(id);
    if (d.tag in TAGS) ctx.unlock(TAGS[d.tag]);

    readEl.innerHTML = `
      <figure class="jk-zoom" style="aspect-ratio:${h.box[2]} / ${h.box[3]}">
        <img src="${BASE}${j.id}/z-${id}.webp" alt="Detail: ${esc(d.t)}" />
      </figure>
      <h4 class="jk-t">${esc(d.t)}</h4>
      <p class="jk-obj">${esc(d.o)}</p>
      <p class="jk-x">${esc(d.x)}</p>`;
    label();
    if (!fly || reduce) return;

    // the cut-out leaves the photograph and lands on the label
    const fig = $('.jk-zoom', readEl);
    const from = $('img', cut).getBoundingClientRect();
    const to = fig.getBoundingClientRect();
    const box = root.getBoundingClientRect();
    if (!from.width || !to.width) return;
    const ghost = document.createElement('img');
    ghost.className = 'jk-ghost';
    ghost.src = $('img', cut).src;
    ghost.alt = '';
    Object.assign(ghost.style, { left: `${from.left - box.left}px`, top: `${from.top - box.top}px`, width: `${from.width}px`, height: `${from.height}px` });
    root.append(ghost);
    const s = Math.min(to.width / from.width, to.height / from.height);
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    gsap.set(fig, { opacity: 0 });
    gsap
      .timeline({ onComplete: () => ghost.remove() })
      .to(ghost, { scale: 1.12, rotation: -3, y: -10, duration: 0.28, ease: 'power2.out' })
      .to(ghost, { x: dx, y: dy, scale: s, rotation: 0, duration: 0.75, ease: 'power3.inOut' })
      .to(fig, { opacity: 1, duration: 0.3 }, '-=0.12')
      .to(ghost, { opacity: 0, duration: 0.25 }, '<');
    gsap.from($$('.jk-t, .jk-obj, .jk-x', readEl), { opacity: 0, y: 8, duration: 0.5, stagger: 0.06, delay: 0.55, ease: 'expo.out' });
  }

  // ---------------------------------------------------------------- choosing a jacket
  async function show(i, animate = true) {
    const j = list[i];
    if (cur === j) return;
    sel = null;
    over = null;
    if (animate && cur && !reduce) await gsap.to(hang, { rotationY: -70, opacity: 0, duration: 0.35, ease: 'power2.in' });
    cur = j;
    build(j);
    empty();
    label();
    if (!reduce) {
      gsap.fromTo(hang, { rotationY: animate ? 70 : 0, rotationX: animate ? 0 : 10, opacity: 0, y: animate ? 0 : 30 }, { rotationY: 0, rotationX: 0, y: 0, opacity: 1, duration: 0.9, ease: 'expo.out' });
      // show where the marks are, once
      print.classList.add('is-reveal');
      setTimeout(() => print.classList.remove('is-reveal'), 2600);
      gsap.fromTo($$('.jk-pip', print), { scale: 0 }, { scale: 1, duration: 0.5, stagger: 0.04, delay: 0.6, ease: 'back.out(3)' });
    }
  }
  b.on($('.jk-rail', root), 'click', (e) => {
    const t = e.target.closest('[data-pick]');
    if (t) show(+t.dataset.pick);
  });

  // ---------------------------------------------------------------- the rider wears it
  const loadImg = (src) =>
    new Promise((ok, no) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = no;
      im.src = src;
    });
  async function wear(j, announce) {
    const g = byId[j.id];
    const im = await loadImg(`${BASE}${j.id}/photo.webp`);
    const [fx, fy, fr] = j.wear;
    const cx = fx * g.w;
    const cy = fy * g.h;
    const r = fr * g.w;
    const full = document.createElement('canvas');
    full.width = full.height = 768;
    full.getContext('2d').drawImage(im, cx - r, cy - r, r * 2, r * 2, 0, 0, 768, 768);
    progress.jacketCanvas = full;
    progress.jacketId = j.id;
    const patch = document.createElement('canvas');
    patch.width = patch.height = 512;
    const c = patch.getContext('2d');
    c.fillStyle = '#161616';
    c.beginPath();
    c.arc(256, 256, 256, 0, Math.PI * 2);
    c.fill();
    c.save();
    c.clip();
    c.drawImage(full, 0, 0, 512, 512);
    c.restore();
    ctx.ride?.bike?.setPatch(patch);
    worn = j.id;
    label();
    if (announce) {
      ctx.say(`Your rider now wears the ${j.name} jacket.`);
      if (!reduce) gsap.fromTo(wearBtn, { scale: 0.94 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1, 0.5)' });
    }
  }
  b.on(wearBtn, 'click', () => wear(cur, true));

  await show(0, false);
  return () => {
    if (!worn && cur) wear(cur, false);
  };
}
