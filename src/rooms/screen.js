// Room 8 · The Screen · Cinema and legacy. A rainy night in the café: the set in the corner (a Tripo model) shows
// the myth (The Wild One) or the riders next door (The Leather Boys), picked from two film cans. Then the reel of
// years runs from 1953 to the Ace reopening in 2001.
// Tech: three.js (Tripo television, the film plays in an iframe pinned to the projected screen), canvas rain, GSAP.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { progress } from '../progress.js';
import { reduce, esc, html, $, $$, youtube, fitCanvas } from './kit.js';
import './paper.css';
import './screen.css';

// the glass of the set, measured on an orthographic front view of tv.glb, once the model faces +Z
const GLASS = { x0: -0.266, x1: 0.17, y0: 0.42, y1: 0.717, z: 0.185 };

export default async function screen(ctx) {
  const { room, stage, b } = ctx;
  const root = html(`
    <div class="pp sc">
      <div class="pp-stage">
        <div class="pp-plate sc-plate">
          <div class="sc-scene" data-scene>
            <div class="sc-window" aria-hidden="true">
              <span class="sc-neon">Café</span>
              <canvas class="sc-rain" data-rain></canvas>
            </div>
            <div class="sc-floor" aria-hidden="true"></div>
            <canvas class="sc-gl" data-gl aria-hidden="true"></canvas>
            <div class="sc-tube" data-tube hidden></div>
            <p class="sc-listing" data-listing><span class="sc-listing-k">Tonight on the set</span>Pick a ticket to switch it on.</p>
            <div class="sc-tickets" role="group" aria-label="Choose a film">
              ${room.films
                .map(
                  (f, k) => `<button class="sc-ticket" type="button" data-film="${k}" style="--can:${f.can}" aria-pressed="false">
                    <span class="sc-ticket-stub">${k ? 'B' : 'A'}</span>
                    <span class="sc-ticket-body"><b>${esc(f.title)}</b><i>${f.year} · ${esc(f.who)}</i></span>
                  </button>`,
                )
                .join('')}
            </div>
          </div>
          <div class="sc-reel">
            <button class="sc-run" type="button" data-run>Run the reel of years</button>
            <ol class="sc-strip" data-strip tabindex="0" aria-label="The reel of years, 1953 to 2001">
              ${room.timeline.map(([y, t, d]) => `<li class="sc-frame"><b>${y}</b><strong>${esc(t)}</strong><span>${esc(d)}</span></li>`).join('')}
            </ol>
          </div>
        </div>
      </div>
      <aside class="pp-label">
        <div class="pp-cartel">
          <p class="pp-kicker">${esc(room.medium)}</p>
          <h3 class="pp-name">Myth or reality</h3>
          <p class="pp-meta">The Wild One, USA, 1953<br />The Leather Boys, Britain, 1964</p>
          <p class="pp-text">Two films, two ways of looking at riders. One sells a legend, the other films the young couple next door. Watch a little of each, then run the reel to see what stayed.</p>
          <p class="pp-credit">Film extracts: YouTube. Television: 3D model generated with Tripo AI.</p>
        </div>
        <div class="sc-night">
          <p class="sc-night-k">Your night on the road</p>
          <dl>
            <div><dt>Miles ridden</dt><dd>${Math.round(progress.ride.miles)}</dd></div>
            <div><dt>Top speed</dt><dd>${Math.round(progress.ride.top)} mph</dd></div>
            <div><dt>The ton</dt><dd>${progress.ride.ton ? 'Done' : 'Not yet'}</dd></div>
          </dl>
          <p class="sc-night-end">Roads change. The pull of the open road does not.</p>
        </div>
        <div data-notes></div>
      </aside>
    </div>`);
  stage.append(root);
  ctx.notes($('[data-notes]', root), 'sc-notes');

  // ---------------------------------------------------------------- rain on the window
  const rain = $('[data-rain]', root);
  const rg = rain.getContext('2d');
  const drops = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), v: 0.15 + Math.random() * 0.5, r: 0.6 + Math.random() * 1.8 }));
  const beads = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 2.2 }));
  function drawRain(dt) {
    const w = rain.width, h = rain.height;
    rg.clearRect(0, 0, w, h);
    rg.fillStyle = 'rgba(210, 225, 255, 0.28)';
    for (const d of beads) {
      rg.beginPath();
      rg.arc(d.x * w, d.y * h, d.r * devicePixelRatio, 0, 7);
      rg.fill();
    }
    rg.strokeStyle = 'rgba(200, 215, 245, 0.32)';
    rg.lineCap = 'round';
    for (const d of drops) {
      if (!reduce) d.y += d.v * dt;
      if (d.y > 1.05) Object.assign(d, { y: -0.05, x: Math.random() });
      rg.lineWidth = d.r * devicePixelRatio;
      rg.beginPath();
      rg.moveTo(d.x * w, d.y * h);
      rg.lineTo(d.x * w + 1, d.y * h - d.v * 46 * devicePixelRatio);
      rg.stroke();
    }
  }

  // ---------------------------------------------------------------- the set in the corner
  const scene3 = $('[data-scene]', root);
  const canvas = $('[data-gl]', root);
  const tube = $('[data-tube]', root);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    canvas.remove();
  }
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 30);
  // framed on the set once it is loaded: the television is the room, so it takes most of the picture
  const camBase = new THREE.Vector3(0.3, 0.62, 2.2);
  const look = new THREE.Vector3(0.2, 0.45, 0);
  const tvBox = new THREE.Box3(new THREE.Vector3(-0.33, 0, -0.25), new THREE.Vector3(0.33, 0.9, 0.25));
  function frame() {
    const c = tvBox.getCenter(new THREE.Vector3());
    const sz = tvBox.getSize(new THREE.Vector3());
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    // tall enough for 80% of the height, narrow screens: wide enough for 70% of the width
    // on tall screens the listing sits above and the tickets below, so the set keeps the middle half
    const tall = camera.aspect < 1.1;
    const d = Math.max(sz.y / (tall ? 0.58 : 0.8) / 2 / tan, sz.x / (tall ? 0.62 : 0.7) / 2 / tan / camera.aspect) + sz.z / 2;
    const half = d * tan * camera.aspect;
    // the set sits left of centre on wide plates, leaving the window and the tickets their side
    const shift = camera.aspect > 1.1 ? 0.3 * half : 0;
    look.set(c.x + shift, c.y - sz.y * 0.04, 0);
    camBase.set(c.x + shift + 0.12, c.y + sz.y * 0.12, d);
  }
  const scene = new THREE.Scene();
  const glow = new THREE.PointLight(0x9fb8ff, 0, 3, 2);
  glow.position.set(-0.05, 0.57, 0.6);
  if (renderer) {
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const pm = new THREE.PMREMGenerator(renderer);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    scene.environment = env;
    scene.environmentIntensity = 0.28;
    // a warm café lamp from the left, the cold street through the window from the right
    const lamp = new THREE.SpotLight(0xffb873, 22, 0, 0.7, 0.8, 2);
    lamp.position.set(-1.6, 2.4, 1.6);
    lamp.target.position.set(0, 0.4, 0);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(1024, 1024);
    lamp.shadow.bias = -0.0005;
    const street = new THREE.DirectionalLight(0x6f86c4, 0.6);
    street.position.set(2, 1.5, -1);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.55 }));
    floor.receiveShadow = true;
    scene.add(lamp, lamp.target, street, glow, floor, new THREE.HemisphereLight(0x6a5a4a, 0x0b0806, 0.3));
    const draco = new DRACOLoader().setDecoderPath('draco/');
    new GLTFLoader()
      .setDRACOLoader(draco)
      .loadAsync('models/tv.glb')
      .then((g) => {
        const tv = g.scene;
        tv.rotation.y = -Math.PI / 2; // Tripo models face +X
        tv.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
        scene.add(tv);
        tvBox.setFromObject(tv);
        frame();
      })
      .catch((err) => console.error(err))
      .finally(() => draco.dispose());
    b.add(() => {
      env.dispose();
      renderer.dispose();
    });
  }
  camera.position.copy(camBase);

  const corners = [
    new THREE.Vector3(GLASS.x0, GLASS.y1, GLASS.z),
    new THREE.Vector3(GLASS.x1, GLASS.y1, GLASS.z),
    new THREE.Vector3(GLASS.x0, GLASS.y0, GLASS.z),
    new THREE.Vector3(GLASS.x1, GLASS.y0, GLASS.z),
  ];
  const v = new THREE.Vector3();
  function pinTube(w, h) {
    let l = Infinity, t = Infinity, r = -Infinity, bt = -Infinity;
    for (const c of corners) {
      v.copy(c).project(camera);
      const x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h;
      l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); bt = Math.max(bt, y);
    }
    tube.style.cssText = `left:${l}px;top:${t}px;width:${r - l}px;height:${bt - t}px`;
  }

  let W = 1, H = 1;
  function size() {
    const r = scene3.getBoundingClientRect();
    W = Math.max(1, r.width);
    H = Math.max(1, r.height);
    renderer?.setSize(W, H, false);
    camera.aspect = W / H;
    frame();
    camera.updateProjectionMatrix();
    fitCanvas(rain);
  }
  size();
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(size);
    ro.observe(scene3);
    b.add(() => ro.disconnect());
  }
  const mouse = { x: 0, y: 0 };
  b.on(scene3, 'pointermove', (e) => {
    const r = scene3.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
  });
  const st = { on: -1, warm: 0 };
  b.raf((dt, t) => {
    drawRain(dt);
    if (!reduce) {
      camera.position.x += (camBase.x + mouse.x * 0.08 - camera.position.x) * 0.06;
      camera.position.y += (camBase.y - mouse.y * 0.04 - camera.position.y) * 0.06;
      camera.position.z += (camBase.z - camera.position.z) * 0.06;
    }
    camera.lookAt(look);
    camera.updateMatrixWorld();
    // the picture flickers on the floor and the cabinet
    glow.intensity = st.warm * (1.4 + Math.sin(t * 23) * 0.25 + Math.sin(t * 7.3) * 0.35);
    pinTube(W, H);
    renderer?.render(scene, camera);
  });

  // ---------------------------------------------------------------- two cans, one set
  function show(k) {
    if (k === st.on) return;
    st.on = k;
    const f = room.films[k];
    $$('[data-film]', root).forEach((btn, i) => {
      btn.classList.toggle('is-on', i === k);
      btn.setAttribute('aria-pressed', String(i === k));
    });
    $('[data-listing]', root).innerHTML = `<span class="sc-listing-k">Now showing · ${f.year}</span><b>${esc(f.title)}</b>${esc(f.note)}`;
    tube.hidden = false;
    youtube(tube, f.yt, { title: `${f.title} (${f.year})` });
    // valve set warming up: a bright line opens into the picture
    if (!reduce) gsap.fromTo(tube, { scaleY: 0.02, filter: 'brightness(3)' }, { scaleY: 1, filter: 'brightness(1)', duration: 0.7, ease: 'power3.out' });
    gsap.to(st, { warm: 1, duration: reduce ? 0 : 0.8 });
    ctx.unlock(k);
  }
  $$('[data-film]', root).forEach((btn) => b.on(btn, 'click', () => show(Number(btn.dataset.film))));

  // ---------------------------------------------------------------- the reel of years
  const strip = $('[data-strip]', root);
  const frames = $$('.sc-frame', strip);
  function onReel() {
    // the frame in the gate moves from the first to the last as the strip runs
    const max = Math.max(1, strip.scrollWidth - strip.clientWidth);
    const k = Math.round((strip.scrollLeft / max) * (frames.length - 1));
    frames.forEach((fr, i) => fr.classList.toggle('is-lit', i === k));
    if (strip.scrollLeft >= max - 4) ctx.unlock(2);
  }
  b.on(strip, 'scroll', onReel, { passive: true });
  onReel();
  let reelTl;
  b.on($('[data-run]', root), 'click', () => {
    reelTl?.kill();
    strip.scrollLeft = 0;
    const end = strip.scrollWidth - strip.clientWidth;
    reelTl = gsap.to(strip, { scrollLeft: end, duration: reduce ? 0 : frames.length * 1.3, ease: 'none', onComplete: onReel });
  });
  b.on(strip, 'pointerdown', () => reelTl?.kill());
  b.add(() => reelTl?.kill());
  return null;
}
