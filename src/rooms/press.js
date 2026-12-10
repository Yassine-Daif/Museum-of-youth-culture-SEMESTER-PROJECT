// Room 7 · The Press (Clacton, Easter 1964). Same facts, other words: the visitor sets a front page from metal type,
// one calm word or one loud word per slot, and the page, the story and two die-cast miniatures (a Mod's scooter and a
// rocker's Triton, both Tripo models) follow the tone. Then the club's own photograph and a 1962 newsreel answer back.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { reduce, esc, html, $, $$, youtube } from './kit.js';
import { stops } from '../stops.js';
import './paper.css';
import './press.css';

// each slot: the calm word first, the loud one second
const SLOTS = [
  { id: 'who', words: ['Youngsters', 'Wild ones'] },
  { id: 'verb', words: ['visit', 'invade'] },
  { id: 'what', words: ['Scuffles', 'Riot'] },
];
const BODY = [
  'Young people on scooters and motorcycles spent the bank holiday in the town. The weather was cold and there was little to do. There was some trouble on the seafront and police made arrests.',
  'Young people on scooters and motorcycles spent the bank holiday in the town. As the cold day wore on, groups jostled on the seafront and some windows were broken. Police made arrests.',
  'Gangs of youths on scooters and motorcycles poured into the town for the holiday. As the day wore on, rival groups clashed on the seafront and windows were smashed. Police moved in.',
  'Hordes of leather-jacketed thugs and scooter gangs descended on the quiet resort. Terrified residents barricaded their doors as the mobs fought running battles along the seafront.',
];
// the same snapshot, captioned by the same desk
const CAPTIONS = [
  'Riders from the 59 Club on a day out at the coast.',
  'Motorcyclists arrive on the seafront for the holiday.',
  'Bikers gather on the front as the trouble starts.',
  'THE INVADERS: a leather gang rolls into town.',
];
const NEWSREEL = { yt: 'L1oJXhq0_7I', title: 'A church service for the ton-up boys, newsreel, 1962 (AP Archive)' };

export default async function press(ctx) {
  const { stage, b } = ctx;
  const photo = stops.find((s) => s.place === 'Clacton-on-Sea').then;
  const slot = (s) => `<span class="pr-slot" data-slot="${s.id}">${esc(s.words[0])}</span>`;
  const root = html(`
    <div class="pp pr">
      <div class="pp-stage">
        <div class="pp-plate pr-desk">
          <article class="pr-page" data-page data-heat="0">
            <header class="pr-mast">
              <p class="pr-mast-name">The Daily Specimen</p>
              <p class="pr-mast-line"><span>Tuesday 31 March 1964</span><span>A page you set yourself · not a real newspaper</span><span>3d</span></p>
            </header>
            <h4 class="pr-head">${slot(SLOTS[0])} ${slot(SLOTS[1])} Clacton</h4>
            <p class="pr-deck">${slot(SLOTS[2])} on the seafront as Easter crowds meet</p>
            <div class="pr-cols">
              <figure class="pr-photo">
                <p class="pr-stamp" aria-hidden="true">Exclusive</p>
                <img src="${photo.src}" alt="${esc(photo.title)}" loading="lazy" />
                <figcaption><span data-cap>${esc(CAPTIONS[0])}</span> <small>Photo: ${esc(photo.credit)}</small></figcaption>
              </figure>
              <p class="pr-body" data-body>${esc(BODY[0])}</p>
            </div>
          </article>
          <div class="pr-case" role="group" aria-label="Type case: choose the words of the headline">
            <p class="pr-case-title">Type case</p>
            ${SLOTS.map(
              (s) => `<div class="pr-row">${s.words
                .map((w, k) => `<button class="pr-slug${k ? ' is-loud' : ''}${k ? '' : ' is-set'}" type="button" data-set="${s.id}" data-k="${k}" aria-pressed="${k ? 'false' : 'true'}">${esc(w)}</button>`)
                .join('')}</div>`,
            ).join('')}
            <p class="pr-meter"><span>Calm</span><i data-meter></i><span>Panic</span></p>
          </div>
          <canvas class="pr-gl" data-gl aria-hidden="true"></canvas>
          <div class="pr-reel" data-reel>
            <button class="pr-run" type="button" data-run>Run the newsreel</button>
            <p class="pr-reel-cap">${esc(NEWSREEL.title)}</p>
          </div>
        </div>
      </div>
      <aside class="pp-label">
        <div class="pp-cartel">
          <p class="pp-kicker">Newspapers and newsreel</p>
          <h3 class="pp-name">Moral panic</h3>
          <p class="pp-meta">Clacton-on-Sea, Essex<br />Easter weekend, March 1964</p>
          <p class="pp-text">The facts on this desk never change. Only the words do. Set the headline, watch the story and the two little machines follow it, then look at the photograph the riders kept of the same weekend.</p>
          <p class="pp-credit">Photograph: ${esc(photo.credit)}. Newsreel: AP Archive. Scooter and Triton: 3D models generated with Tripo AI. The newspaper is a reconstruction.</p>
        </div>
        <div data-notes></div>
      </aside>
    </div>`);
  stage.append(root);
  ctx.notes($('[data-notes]', root), 'pr-notes');

  const page = $('[data-page]', root);
  const body = $('[data-body]', root);
  const meter = $('[data-meter]', root);
  const state = Object.fromEntries(SLOTS.map((s) => [s.id, 0]));
  const touched = new Set();
  const heat = () => Object.values(state).reduce((a, v) => a + v, 0);
  const minis = { scooter: null, triton: null, turn: 0 };

  function setWord(id, k) {
    const s = SLOTS.find((x) => x.id === id);
    state[id] = k;
    touched.add(id);
    const el = $(`[data-slot="${id}"]`, page);
    $$(`[data-set="${id}"]`, root).forEach((btn) => {
      const on = Number(btn.dataset.k) === k;
      btn.classList.toggle('is-set', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    // the slug drops into its line
    if (!reduce) gsap.fromTo(el, { y: -14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, ease: 'back.out(2)' });
    el.textContent = s.words[k];
    const h = heat();
    page.dataset.heat = h;
    body.textContent = BODY[h];
    $('[data-cap]', page).textContent = CAPTIONS[h];
    meter.style.setProperty('--k', h / SLOTS.length);
    gsap.to(minis, { turn: h / SLOTS.length, duration: reduce ? 0 : 0.9, ease: 'power2.inOut' });
    if (touched.size === SLOTS.length || h > 0) ctx.unlock(0);
    if (h === SLOTS.length) ctx.unlock(1);
  }
  $$('[data-set]', root).forEach((btn) => b.on(btn, 'click', () => setWord(btn.dataset.set, Number(btn.dataset.k))));

  b.on($('[data-run]', root), 'click', () => {
    const reel = $('[data-reel]', root);
    reel.classList.add('is-on');
    youtube(reel, NEWSREEL.yt, { title: NEWSREEL.title });
    ctx.unlock(2);
  });

  // ---------------------------------------------------------------- two miniatures on the desk
  const canvas = $('[data-gl]', root);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    canvas.remove();
    return null;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  scene.environment = env;
  scene.environmentIntensity = 0.6;
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 30);
  camera.position.set(0, 3.3, 9.2);
  camera.lookAt(0, 0.45, 0);
  const lamp = new THREE.SpotLight(0xffe2b8, 60, 0, 0.6, 0.7, 2);
  lamp.position.set(-2.5, 5, 3);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.0006;
  scene.add(lamp, new THREE.HemisphereLight(0xcdd6e6, 0x3a2a1c, 0.5));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.45 }));
  floor.receiveShadow = true;
  scene.add(floor);
  // the models are life-size in metres; the camera makes them toys
  const draco = new DRACOLoader().setDecoderPath('draco/');
  const loader = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
  b.add(() => {
    draco.dispose();
    env.dispose();
    renderer.dispose();
  });
  const add = (url, x) =>
    loader.loadAsync(url).then((g) => {
      const holder = new THREE.Group();
      holder.position.x = x;
      g.scene.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
      holder.add(g.scene);
      scene.add(holder);
      return holder;
    });
  Promise.all([add('models/scooter.glb', -1.25), add('models/triton-tripo.glb', 1.25)])
    .then(([sc, tr]) => {
      minis.scooter = sc;
      minis.triton = tr;
    })
    .catch((err) => console.error(err));

  function size() {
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
  // calm: parked side by side, both facing the reader; panic: turned to face each other, nose to nose
  b.raf((dt, t) => {
    const k = minis.turn;
    if (minis.scooter) {
      minis.scooter.rotation.y = THREE.MathUtils.lerp(-Math.PI / 2 + 0.5, 0, k); // Tripo models face +X
      minis.scooter.position.x = THREE.MathUtils.lerp(-1.2, -0.95, k);
    }
    if (minis.triton) {
      minis.triton.rotation.y = THREE.MathUtils.lerp(-Math.PI / 2 - 0.5, Math.PI, k);
      minis.triton.position.x = THREE.MathUtils.lerp(1.2, 0.98, k);
      minis.triton.position.y = k > 0.99 && !reduce ? Math.abs(Math.sin(t * 9)) * 0.03 : 0; // revving
    }
    renderer.render(scene, camera);
  });
  return null;
}
