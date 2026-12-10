// Room 4 · The Photograph · Documentary photography
// A darkroom bench under the red safelight (a photograph generated with Tripo, the print itself is archival). Rock the developing tray and the 59 Club's own print comes up out of the
// white paper, unevenly, the way chemistry does it. Then the contact sheet on the light box: run the loupe over the
// frames, ring the one you would print with a grease pencil, and print it.
// Tech: a canvas "paper" mask driven by a noise field (the photograph is never read as pixels, so it
// can stay on the museum's server), an SVG displacement filter for the liquid, a CSS loupe, SVG pencil strokes.
import './paper.css';
import './photo.css';
import { gsap } from 'gsap';
import { html, $, $$, esc, clamp, reduce, drag } from './kit.js';
import { MOYC } from '../rooms.js';

const FRAMES = [
  { src: `${MOYC}/2025/05/59-Club_-FN0004-1536x1073.jpg`, title: 'Group of bikers, members of the 59 Club' },
  { src: `${MOYC}/2025/05/59-Club_-FN0068-1536x1181.jpg`, title: 'Biker youths at a snack bar' },
  { src: `${MOYC}/2019/11/59_Club_Archive-1536x1285.jpg`, title: 'Bikers and rockers on their machines at the Ace Cafe' },
  { src: `${MOYC}/2025/05/59-Club_-FN0251-1536x1003.jpg`, title: 'Biker wearing a pinned jacket' },
  { src: `${MOYC}/2019/11/img036-1536x1060.jpg`, title: 'Bikers with badges at the Isle of Man TT races' },
];

// value noise for the uneven development
function noiseField(w, h, seed = 4) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const grid = (gw, gh) => Array.from({ length: (gw + 1) * (gh + 1) }, rnd);
  const octave = (gw, gh) => {
    const g = grid(gw, gh);
    return (x, y) => {
      const fx = (x / w) * gw, fy = (y / h) * gh;
      const ix = Math.floor(fx), iy = Math.floor(fy);
      const tx = fx - ix, ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const at = (i, j) => g[j * (gw + 1) + i];
      const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * sx;
      const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * sx;
      return a + (b - a) * sy;
    };
  };
  const o1 = octave(5, 4), o2 = octave(12, 9), o3 = octave(30, 22);
  const f = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // edges develop first: the developer reaches them sooner as the tray rocks
    const ex = Math.min(x, w - 1 - x) / w, ey = Math.min(y, h - 1 - y) / h;
    const edge = 1 - Math.min(1, Math.min(ex, ey) * 5);
    f[y * w + x] = o1(x, y) * 0.55 + o2(x, y) * 0.3 + o3(x, y) * 0.15 - edge * 0.25;
  }
  return f;
}

export default async function photo(ctx) {
  const { stage, b } = ctx;
  const root = html(`
    <div class="pp ph">
      <div class="pp-stage">
        <div class="pp-plate ph-plate">
          <div class="ph-bench" data-bench>
            <img class="ph-bg" src="rooms/darkroom.webp" alt="" draggable="false" />
            <svg class="ph-defs" aria-hidden="true" width="0" height="0"><filter id="ph-liquid"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.03" numOctaves="2" seed="2" data-turb/><feDisplacementMap in="SourceGraphic" scale="0" data-disp/></filter></svg>
            <div class="ph-tray" data-tray role="slider" tabindex="0" aria-label="Developing tray. Drag left and right, or press the arrow keys, to rock it." aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-valuetext="Blank paper">
              <div class="ph-liquid">
                <div class="ph-print" data-print>
                  <img alt="" data-print-img draggable="false" />
                  <canvas class="ph-paper" data-paper aria-hidden="true"></canvas>
                </div>
                <span class="ph-sheen" data-sheen aria-hidden="true"></span>
              </div>
            </div>
            <div class="ph-dev">
              <p class="ph-dev-label"><span data-dev-text>Rock the tray</span><b data-dev-pct>0%</b></p>
              <div class="ph-meter" aria-hidden="true"><i data-dev-bar></i><span class="ph-meter-ok"></span></div>
              <button class="ph-fix" type="button" data-fix disabled>Into the fixer</button>
            </div>
            <div class="ph-sheet" data-sheet>
              ${FRAMES.map((f, i) => `<button class="ph-frame" type="button" data-frame="${i}" aria-label="Frame ${i * 2 + 4}: ${esc(f.title)}. Ring it to print it.">
                  <img src="${f.src}" alt="" loading="lazy" draggable="false" />
                  <span class="ph-num">${i * 2 + 4}</span>
                  <svg class="ph-ring" viewBox="0 0 100 70" preserveAspectRatio="none" aria-hidden="true"><path d="M8 30 C 6 8, 40 2, 62 4 C 92 6, 98 30, 92 50 C 84 68, 30 70, 12 58 C 2 50, 6 26, 30 12" pathLength="1"/></svg>
                </button>`).join('')}
              <p class="ph-edge" aria-hidden="true">SAFETY FILM</p>
            </div>
            <div class="ph-loupe" data-loupe aria-hidden="true"></div>
          </div>
          <p class="pp-hint ph-pick" data-pick-text>Rock the tray, then ring a frame on the strip</p>
          <button class="ph-print-btn" type="button" data-reprint hidden>Print the ringed frame</button>
        </div>
      </div>
      <aside class="pp-label">
        <div class="pp-cartel">
          <p class="pp-kicker">Documentary photography</p>
          <h3 class="pp-name">Seen from inside</h3>
          <p class="pp-meta"><span data-cap></span><br />59 Club Archive, 1960s<br />Museum of Youth Culture</p>
          <p class="pp-text">Members photographed each other: on the road, at the club, at the races. In the darkroom a print comes up slowly, and whoever holds the camera chooses the frame. Develop one, then choose another from the strip.</p>
          <p class="pp-credit">Photographs: 59 Club Archive / Museum of Youth Culture. Darkroom bench: image generated with Tripo AI (GPT Image), no archive value.</p>
        </div>
        <div data-notes></div>
      </aside>
    </div>`);
  stage.append(root);
  ctx.notes($('[data-notes]', root), 'ph-notes');

  const tray = $('[data-tray]', root);
  const img = $('[data-print-img]', root);
  const paper = $('[data-paper]', root);
  const pg = paper.getContext('2d');
  const disp = $('[data-disp]', root);
  const turb = $('[data-turb]', root);
  const sheen = $('[data-sheen]', root);
  const fix = $('[data-fix]', root);
  const devBar = $('[data-dev-bar]', root);
  const devText = $('[data-dev-text]', root);
  const devPct = $('[data-dev-pct]', root);

  // the paper mask: small, scaled up smoothly
  const PW = 120, PH = 84;
  paper.width = PW;
  paper.height = PH;
  const field = noiseField(PW, PH);
  const imgData = pg.createImageData(PW, PH);

  const st = { dev: 0, energy: 0, tilt: 0, fixed: false, frame: 0, ringed: -1, wave: 0 };
  function loadFrame(i) {
    st.frame = i;
    st.dev = 0;
    st.fixed = false;
    img.src = FRAMES[i].src;
    img.alt = `${FRAMES[i].title}, 59 Club Archive, Museum of Youth Culture.`;
    $('[data-cap]', root).textContent = `Frame ${i * 2 + 4}: ${FRAMES[i].title}`;
    fix.disabled = true;
    fix.textContent = 'Into the fixer';
    tray.classList.remove('is-fixed');
  }
  loadFrame(0);

  function paintPaper() {
    const d = st.dev;
    const px = imgData.data;
    for (let i = 0; i < field.length; i++) {
      // paper stays white where the developer has not yet worked
      const a = clamp((field[i] - (d * 1.45 - 0.35)) * 3.2, 0, 1);
      px[i * 4] = 246;
      px[i * 4 + 1] = 242;
      px[i * 4 + 2] = 234;
      px[i * 4 + 3] = a * 255;
    }
    pg.putImageData(imgData, 0, 0);
    // the image itself: from ghostly to full, then too dark if left too long
    const over = Math.max(0, d - 1.05);
    img.style.filter = `grayscale(1) contrast(${0.6 + Math.min(d, 1) * 0.5 + over * 0.6}) brightness(${Math.max(0.35, 1.9 - Math.min(d, 1) * 0.95 - over * 1.4)})`;
  }

  // ---------------------------------------------------------------- rocking the tray
  const rock = (v) => {
    if (st.fixed) return;
    st.energy = clamp(st.energy + Math.abs(v), 0, 3);
    st.tilt = clamp(st.tilt + v * 0.6, -8, 8);
  };
  drag(tray, {
    start: () => tray.classList.add('is-rocking'),
    move: (e, dx) => rock(dx / 40),
    end: () => tray.classList.remove('is-rocking'),
  }, b);
  b.on(tray, 'keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      rock(e.key === 'ArrowLeft' ? -1.4 : 1.4);
    }
  });

  b.raf((dt, t) => {
    // developer works while the liquid moves; it slowly keeps working on its own
    if (!st.fixed) {
      st.dev = clamp(st.dev + dt * (0.008 + st.energy * 0.07), 0, 1.4);
      st.energy *= Math.pow(0.25, dt);
    }
    st.tilt *= Math.pow(0.06, dt);
    st.wave += dt * (1 + st.energy * 3);
    tray.style.setProperty('--tilt', `${st.tilt.toFixed(2)}deg`);
    sheen.style.transform = `translateX(${(-st.tilt * 9).toFixed(1)}%)`;
    disp.setAttribute('scale', (st.energy * 7).toFixed(2));
    turb.setAttribute('baseFrequency', `${(0.012 + Math.sin(st.wave) * 0.002).toFixed(4)} ${(0.03 + Math.cos(st.wave * 0.7) * 0.004).toFixed(4)}`);
    paintPaper();
    const pct = Math.round(Math.min(st.dev, 1.4) * 100);
    devBar.style.transform = `scaleX(${Math.min(st.dev / 1.4, 1)})`;
    devPct.textContent = `${Math.min(pct, 140)}%`;
    const label = st.fixed ? 'Fixed: the image will stay' : st.dev < 0.2 ? 'Rock the tray' : st.dev < 0.85 ? 'Coming up…' : st.dev <= 1.1 ? 'Ready: into the fixer' : 'Too long: it is going dark';
    if (devText.textContent !== label) devText.textContent = label;
    tray.setAttribute('aria-valuenow', String(Math.min(100, pct)));
    tray.setAttribute('aria-valuetext', label);
    if (st.dev >= 0.85 && fix.disabled && !st.fixed) fix.disabled = false;
  });

  b.on(fix, 'click', () => {
    st.fixed = true;
    st.energy = 0;
    fix.disabled = true;
    fix.textContent = 'In the fixer';
    tray.classList.add('is-fixed');
    ctx.unlock(0);
    ctx.say(st.dev > 1.1 ? 'Fixed. A little dark: it stayed too long in the developer.' : 'Fixed. The print is safe in the light now.');
    if (!reduce) gsap.fromTo('.ph-print', { scale: 1.03 }, { scale: 1, duration: 0.8, ease: 'expo.out' });
  });

  // ---------------------------------------------------------------- the light box: loupe and grease pencil
  const sheet = $('[data-sheet]', root);
  const loupe = $('[data-loupe]', root);
  let loupeTime = 0;
  let lastMove = 0;
  b.on(sheet, 'pointermove', (e) => {
    const fr = e.target.closest('.ph-frame:not(.ph-frame--fogged)');
    const host = $('[data-bench]', root).getBoundingClientRect();
    if (!fr) {
      loupe.classList.remove('is-on');
      return;
    }
    const r = fr.getBoundingClientRect();
    const u = (e.clientX - r.left) / r.width;
    const v = (e.clientY - r.top) / r.height;
    const Z = 4;
    loupe.classList.add('is-on');
    loupe.style.left = `${e.clientX - host.left}px`;
    loupe.style.top = `${e.clientY - host.top}px`;
    loupe.style.backgroundImage = `url("${FRAMES[fr.dataset.frame].src}")`;
    loupe.style.backgroundSize = `${r.width * Z}px ${r.height * Z}px`;
    loupe.style.backgroundPosition = `${-(u * r.width * Z - loupe.offsetWidth / 2)}px ${-(v * r.height * Z - loupe.offsetHeight / 2)}px`;
    const now = performance.now();
    if (lastMove && now - lastMove < 200) loupeTime += now - lastMove;
    lastMove = now;
    if (loupeTime > 1600) ctx.unlock(2);
  });
  b.on(sheet, 'pointerleave', () => loupe.classList.remove('is-on'));

  $$('[data-frame]', root).forEach((btn) =>
    b.on(btn, 'click', () => {
      const i = Number(btn.dataset.frame);
      $$('[data-frame]', root).forEach((x) => x.classList.toggle('is-ringed', x === btn));
      st.ringed = i;
      const path = $('.ph-ring path', btn);
      if (!reduce) gsap.fromTo(path, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.7, ease: 'power2.inOut' });
      $('[data-pick-text]', root).textContent = `Frame ${i * 2 + 4} ringed: ${FRAMES[i].title}.`;
      const re = $('[data-reprint]', root);
      re.hidden = i === st.frame && !st.fixed;
      ctx.unlock(1);
      // a keyboard visitor cannot hover: ringing a frame also counts as a close look
      if (btn.matches(':focus-visible')) ctx.unlock(2);
    }),
  );
  b.on($('[data-reprint]', root), 'click', () => {
    if (st.ringed < 0) return;
    loadFrame(st.ringed);
    $('[data-reprint]', root).hidden = true;
    tray.focus({ preventScroll: true });
    ctx.say(`New sheet of paper in the developer: ${FRAMES[st.ringed].title}. Rock the tray.`);
  });

  tray.focus({ preventScroll: true });
}
