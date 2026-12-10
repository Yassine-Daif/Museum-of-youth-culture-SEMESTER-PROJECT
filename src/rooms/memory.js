// Room 6 · The Memory (Chelsea Bridge). Oral history: a tape recorder plays a remembered sentence while a
// snapshot from the same life comes back only where you look, and fades again as soon as you look away.
// The recorder is a Tripo model (tools/blender/tripo_web.py); the photograph is from the 59 Club archive.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import gsap from 'gsap';
import { reduce, fine, clamp, esc, html, $ } from './kit.js';
import { stops } from '../stops.js';
import './paper.css';
import './memory.css';

// the tape's timing follows the two readings picked in the sound lab (their lengths are in voices.json)
const QUOTE_AT = 2.2; // a little hiss, then the remembered sentence
const CELLS = [10, 7]; // the photograph is split in cells to measure how much you brought back

export default async function memory(ctx) {
  const { stage, b, room } = ctx;
  const photo = stops.find((s) => s.place === 'Chelsea Bridge').then;
  const root = html(`
    <div class="pp mm">
      <div class="pp-stage">
        <div class="pp-plate mm-plate">
          <figure class="mm-photo" data-photo>
            <img class="mm-blur" src="${photo.src}" alt="" draggable="false" />
            <img class="mm-sharp" src="${photo.src}" alt="${esc(photo.title)}" draggable="false" />
            <figcaption class="mm-tag" data-tag>${fine ? 'Move over the photograph to remember' : 'Touch the photograph to remember'}</figcaption>
          </figure>
          <canvas class="mm-gl" data-gl aria-hidden="true"></canvas>
          <div class="mm-sheet">
            <p class="mm-head"><span>Interview · ${esc(room.who)}</span><span class="mm-count" data-count>000</span></p>
            <p class="mm-line" data-line aria-live="polite"><span class="mm-typed" data-typed></span><span class="mm-caret" aria-hidden="true"></span></p>
            <p class="mm-after" data-after hidden>In short, he remembers everyone racing everywhere on big motorcycles, the freedom, and friends who shared the same outlook.</p>
            <div class="mm-deck">
              <button class="mm-key" type="button" data-play aria-pressed="false"><span class="mm-ico" aria-hidden="true"></span><span data-play-label>Play the tape</span></button>
              <div class="mm-time" aria-hidden="true"><span data-time></span></div>
              <span class="mm-clock" data-clock aria-hidden="true">0:00</span>
            </div>
          </div>
          <p class="pp-hint" data-hint>${fine ? 'Press play, then look at the photograph' : 'Press play, then touch the photograph'}</p>
        </div>
      </div>
      <aside class="pp-label">
        <div class="pp-cartel">
          <p class="pp-kicker">Oral history</p>
          <h3 class="pp-name">${esc(room.who.split(',')[0])}</h3>
          <p class="pp-meta">${esc(room.who.split(',').slice(1).join(',').trim() || '59 Club member')}<br />Remembering the 1960s, decades later<br />Source: Museum of Youth Culture</p>
          <p class="pp-text">An interview records a voice, not a fact. It keeps the places and the feeling of a ride, and lets dates, faces and order slip. Listen, then try to hold on to the picture.</p>
          <p class="pp-credit">Photograph: ${esc(photo.title)}, ${esc(photo.year)}. ${esc(photo.credit)}. Tape recorder: 3D model generated with Tripo AI. The voices are a synthetic reading (text-to-speech), not the interview recording.</p>
        </div>
        <div data-notes></div>
      </aside>
    </div>`);
  stage.append(root);
  ctx.notes($('[data-notes]', root), 'mm-notes');

  const plate = $('.mm-plate', root);
  const fig = $('[data-photo]', root);
  const sharp = $('.mm-sharp', root);
  const tag = $('[data-tag]', root);
  const typed = $('[data-typed]', root);
  const after = $('[data-after]', root);
  const count = $('[data-count]', root);
  const time = $('[data-time]', root);
  const clock = $('[data-clock]', root);
  const play = $('[data-play]', root);
  const playLabel = $('[data-play-label]', root);
  const hint = $('[data-hint]', root);
  const quote = `“…${room.quote}…”`;

  // ---------------------------------------------------------------- the photograph that fades
  const seen = new Set();
  const lens = { x: 0.5, y: 0.5, r: 0, target: 0, idle: 0 };
  function look(e) {
    const r = fig.getBoundingClientRect();
    lens.x = clamp((e.clientX - r.left) / r.width, 0, 1);
    lens.y = clamp((e.clientY - r.top) / r.height, 0, 1);
    lens.target = 1;
    lens.idle = 0;
    seen.add(`${Math.floor(lens.x * CELLS[0])},${Math.floor(lens.y * CELLS[1])}`);
    if (!ctx.isUnlocked(1) && seen.size >= CELLS[0] * CELLS[1] * 0.4) {
      ctx.unlock(1);
      tag.textContent = `${photo.title}, ${photo.year}. Not Chelsea: a trip to the TT. Memory keeps the journeys.`;
      tag.classList.add('is-read');
    }
  }
  b.on(fig, 'pointermove', look);
  b.on(fig, 'pointerdown', look);
  b.on(fig, 'pointerleave', () => (lens.target = 0));

  // ---------------------------------------------------------------- the tape recorder
  const canvas = $('[data-gl]', root);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    canvas.remove();
  }
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 20);
  let model = null;
  const reels = [];
  if (renderer) {
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const pm = new THREE.PMREMGenerator(renderer);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    scene.environment = env;
    scene.environmentIntensity = 0.35;
    b.add(() => env.dispose());
    // the desk lamp, warm, from the left; a cold edge from the window behind
    const lamp = new THREE.SpotLight(0xffc489, 9, 0, 0.7, 0.8, 2);
    lamp.position.set(0.5, 1.0, 0.75); // from the front right, so the shadow falls behind the machine, not on the photograph
    lamp.target.position.set(0, 0.1, 0);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(1024, 1024);
    lamp.shadow.bias = -0.0008;
    const rim = new THREE.DirectionalLight(0x8fa6d6, 0.9);
    rim.position.set(0.8, 0.6, -0.9);
    scene.add(lamp, lamp.target, rim, new THREE.HemisphereLight(0x39404e, 0x20160c, 0.25));
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.55 }));
    floor.receiveShadow = true;
    scene.add(floor);
    camera.position.set(0.26, 0.5, 1.66);

    const draco = new DRACOLoader().setDecoderPath('draco/');
    const loader = new GLTFLoader().setDRACOLoader(draco);
    b.add(() => draco.dispose());
    loader
      .loadAsync('models/tape.glb')
      .then((gltf) => {
        model = gltf.scene;
        model.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = o.receiveShadow = true;
          if (/reel/i.test(o.name)) reels.push(o);
        });
        model.rotation.y = -Math.PI / 2 + 0.45; // the machine faces +X in its file
        scene.add(model);
        if (!reduce) gsap.from(model.position, { y: 0.04, duration: 1, ease: 'power2.out' });
      })
      .catch((err) => console.error(err));
  }

  function size() {
    if (!renderer) return;
    const r = canvas.getBoundingClientRect();
    renderer.setSize(Math.max(1, r.width), Math.max(1, r.height), false);
    camera.aspect = r.width / Math.max(1, r.height);
    camera.updateProjectionMatrix();
  }
  size();
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(size);
    ro.observe(canvas);
    b.add(() => ro.disconnect());
  }

  // a little parallax: the desk follows the eye
  const eye = { x: 0, y: 0 };
  b.on(plate, 'pointermove', (e) => {
    const r = plate.getBoundingClientRect();
    eye.x = (e.clientX - r.left) / r.width - 0.5;
    eye.y = (e.clientY - r.top) / r.height - 0.5;
  });

  // ---------------------------------------------------------------- tape hiss, only if the visitor has sound on
  const sound = (on) => ctx.sound?.hiss?.(on);
  b.add(() => sound(false));

  // ---------------------------------------------------------------- the tape
  const tape = { t: 0, playing: false, done: false };
  // the reading on the tape: a synthetic British voice for the remembered words, another for the interviewer
  const lines = ctx.sound?.voiceLines?.() || { witness: { file: '', dur: 3.5 }, interviewer: { file: '', dur: 8 } };
  const TYPE_AT = [QUOTE_AT, QUOTE_AT + lines.witness.dur];
  const AFTER = TYPE_AT[1] + 1.2;
  const TAPE = AFTER + lines.interviewer.dur + 1.2;
  const reads = ctx.sound?.voice
    ? [
        { v: ctx.sound.voice(lines.witness.file), at: TYPE_AT[0], dur: lines.witness.dur },
        { v: ctx.sound.voice(lines.interviewer.file), at: AFTER, dur: lines.interviewer.dur },
      ]
    : [];
  b.add(() => reads.forEach((r) => r.v.stop()));
  // each reading plays while the tape is inside its stretch, from the right place
  function syncReads() {
    for (const r of reads) {
      const local = tape.t - r.at;
      const inside = tape.playing && local >= 0 && local < r.dur - 0.1;
      if (inside && r.v.el.paused && !r.v.el.ended) {
        r.v.el.currentTime = local;
        r.v.play().catch(() => {});
      } else if (!inside && !r.v.el.paused) r.v.pause();
    }
  }
  function setPlaying(on) {
    tape.playing = on;
    if (on && tape.done) reads.forEach((r) => r.v.stop());
    syncReads();
    play.setAttribute('aria-pressed', String(on));
    play.classList.toggle('is-on', on);
    playLabel.textContent = on ? 'Stop' : tape.done ? 'Play it again' : tape.t > 0 ? 'Carry on' : 'Play the tape';
    sound(on);
    if (on) {
      ctx.unlock(0);
      hint.classList.add('is-gone');
      if (tape.done) {
        tape.done = false;
        tape.t = 0;
        after.hidden = true;
      }
    }
  }
  b.on(play, 'click', () => setPlaying(!tape.playing));
  if (renderer) {
    const ray = new THREE.Raycaster();
    b.on(canvas, 'click', (e) => {
      if (!model) return;
      const r = canvas.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      if (ray.intersectObject(model, true).length) setPlaying(!tape.playing);
    });
  }

  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  b.raf((dt, t) => {
    if (tape.playing) {
      // a reading that is playing is the clock, so the words on screen stay with the words heard
      const on = reads.find((r) => !r.v.el.paused && r.v.el.currentTime > 0);
      tape.t = Math.min(TAPE, on ? on.at + on.v.el.currentTime : tape.t + dt);
      syncReads();
      const k = clamp((tape.t - TYPE_AT[0]) / (TYPE_AT[1] - TYPE_AT[0]), 0, 1);
      typed.textContent = quote.slice(0, Math.round(k * quote.length));
      if (tape.t > AFTER) after.hidden = false;
      count.textContent = String(Math.floor(tape.t * 7.3)).padStart(3, '0');
      if (tape.t >= TAPE) {
        tape.done = true;
        setPlaying(false);
        ctx.unlock(2);
      }
    }
    time.style.setProperty('--k', tape.t / TAPE);
    clock.textContent = fmt(tape.t);

    // the memory lens grows while you look and shrinks when you stop
    lens.idle += dt;
    if (lens.idle > 0.6) lens.target = 0;
    lens.r += (lens.target - lens.r) * (1 - Math.exp(-dt * (lens.target ? 5 : 1.4)));
    sharp.style.setProperty('--x', `${(lens.x * 100).toFixed(2)}%`);
    sharp.style.setProperty('--y', `${(lens.y * 100).toFixed(2)}%`);
    sharp.style.setProperty('--r', `${(lens.r * 30).toFixed(2)}%`);

    if (!renderer) return;
    const spin = tape.playing ? dt * 4.2 : 0;
    reels.forEach((m, i) => (m.rotation.x -= spin * (i ? 0.8 : 1.2)));
    camera.position.x += (0.26 + eye.x * 0.12 - camera.position.x) * 0.05;
    camera.position.y += (0.5 - eye.y * 0.08 - camera.position.y) * 0.05;
    camera.lookAt(0, 0.2, 0);
    if (model && !reduce) model.position.y = Math.sin(t * 2) * 0.0004 * (tape.playing ? 1 : 0);
    renderer.render(scene, camera);
  });

  return () => {
    renderer?.dispose();
    gsap.killTweensOf(model?.position);
  };
}
