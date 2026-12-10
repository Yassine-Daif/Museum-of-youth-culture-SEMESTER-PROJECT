// Room 1 · The Café · Place
// "A night at the Ace": drag the hand of the café clock from 6 pm to dawn. The forecourt fills up to a thousand
// bikes, lorries pass on the North Circular, and after midnight a rider leaves for a record race.
// Tech: three.js. The café, the pumps, the lorry, the riders and the bikes are Tripo AI models (the parked bikes
// are one instanced, lightened Triton); the hour drives the sky, the lights, the crowd and the traffic.
// SVG clock with pointer + keyboard control.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import './paper.css';
import './cafe.css';
import { gsap } from 'gsap';
import { html, $, clamp, lerp, reduce } from './kit.js';

const TAU = Math.PI * 2;
// bikes on the forecourt through the night (hours after 6 pm → count); Osgerby: up to a thousand on a busy evening
const CROWD = [[0, 14], [1, 60], [2, 210], [3, 520], [4, 1000], [5, 880], [6, 640], [7, 380], [8, 210], [9, 110], [10, 60], [11, 30], [12, 12]];
const crowdAt = (t) => {
  for (let i = 1; i < CROWD.length; i++) {
    if (t <= CROWD[i][0]) {
      const [t0, a] = CROWD[i - 1];
      const [t1, b] = CROWD[i];
      const k = (t - t0) / (t1 - t0);
      return a + (b - a) * (k * k * (3 - 2 * k));
    }
  }
  return 12;
};
const STEPS = [2, 4, 6, 12]; // 8 pm, 10 pm, midnight, 6 am → reading notes

// sky colours along the night
const SKY = [
  [0, ['#2c2a4a', '#b0624a', '#e9a35c']],
  [1.5, ['#151a33', '#3d3155', '#7a4b55']],
  [3, ['#070a15', '#0e1426', '#1b2034']],
  [9.5, ['#070a15', '#0e1426', '#1b2034']],
  [11, ['#1b2340', '#4a4466', '#9a6a72']],
  [12, ['#4b5a86', '#c28a86', '#f2c38f']],
];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, k) => {
  const A = hex(a);
  const B = hex(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',')})`;
};
function skyAt(t) {
  for (let i = 1; i < SKY.length; i++) {
    if (t <= SKY[i][0]) {
      const k = (t - SKY[i - 1][0]) / (SKY[i][0] - SKY[i - 1][0]);
      return SKY[i][1].map((c, j) => mix(SKY[i - 1][1][j], c, k));
    }
  }
  return SKY[SKY.length - 1][1];
}
const darkAt = (t) => clamp(Math.min(t / 2.2, (12 - t) / 1.6), 0, 1); // 0 = daylight-ish, 1 = deep night

function rand(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

export default async function cafe(ctx) {
  const { stage, b } = ctx;
  const root = html(`
    <div class="pp cf">
      <div class="pp-stage">
        <div class="pp-plate cf-plate" data-plate>
          <canvas class="cf-gl" aria-hidden="true"></canvas>
          <div class="cafe-clock-wrap">
            <div class="cafe-clock" role="slider" tabindex="0" aria-label="Time of night at the Ace Cafe. Drag the hour hand, or use the arrow keys." aria-valuemin="18" aria-valuemax="30" aria-valuenow="18" aria-valuetext="6 pm" data-clock>
              <svg viewBox="0 0 200 200" aria-hidden="true">
                <defs>
                  <radialGradient id="cc-rim" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#a7abb2"/><stop offset=".62" stop-color="#eef0f2"/><stop offset="1" stop-color="#4a4e55"/></radialGradient>
                  <radialGradient id="cc-face" cx="50%" cy="42%" r="65%"><stop offset="0" stop-color="#fbf6e8"/><stop offset="1" stop-color="#e3d6b6"/></radialGradient>
                  <linearGradient id="cc-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient>
                </defs>
                <circle cx="100" cy="100" r="99" fill="url(#cc-rim)"/>
                <circle cx="100" cy="100" r="89" fill="url(#cc-face)"/>
                <g class="cc-ticks"></g>
                <text class="cc-brand" x="100" y="66">TRANSPORT CAFE</text>
                <text class="cc-sub" x="100" y="140">OPEN ALL NIGHT</text>
                <g data-hour><path d="M100 112 L95.5 100 L100 50 L104.5 100 Z" fill="#141414"/></g>
                <g data-min><path d="M100 114 L97.5 100 L100 22 L102.5 100 Z" fill="#141414"/></g>
                <g data-sec><line x1="100" y1="118" x2="100" y2="24" stroke="#c8201e" stroke-width="1.6"/></g>
                <circle cx="100" cy="100" r="5.5" fill="#c8201e" stroke="#141414" stroke-width="1.5"/>
                <circle cx="100" cy="100" r="89" fill="url(#cc-glass)" pointer-events="none"/>
              </svg>
              <span class="cafe-grip" aria-hidden="true">Drag the hand</span>
            </div>
            <p class="cafe-read"><span class="cafe-time" data-time>6:00 pm</span><span class="cafe-count"><b data-count>14</b> bikes outside</span></p>
            <button class="cafe-play" type="button" data-play>Play the night <span aria-hidden="true">▸</span></button>
          </div>
          <p class="cafe-race" data-race aria-hidden="true"><span>Record race</span> one single · 3½ miles · back before the last chord</p>
        </div>
      </div>
      <aside class="pp-label">
        <div class="pp-cartel">
          <p class="pp-kicker">Place</p>
          <h3 class="pp-name">The Ace Cafe</h3>
          <p class="pp-meta">North Circular Road, London NW10<br />Transport café, open 24 hours<br />Busiest years: late 1950s to 1960s</p>
          <p class="pp-text">A café by a petrol station on London’s ring road, built for lorry drivers and taken over by the young. Turn the clock and watch one night go by.</p>
          <p class="pp-credit">Café, pumps, lorry, riders and motorcycles: 3D models generated with Tripo AI. A reconstruction, not a survey of the building.</p>
        </div>
        <div data-notes></div>
      </aside>
    </div>`);
  stage.append(root);
  ctx.notes($('[data-notes]', root), 'cafe-notes');

  const clock = $('[data-clock]', root);
  const svg = $('svg', clock);
  const hourHand = $('[data-hour]', svg);
  const minHand = $('[data-min]', svg);
  const secHand = $('[data-sec]', svg);
  const ui = { time: $('[data-time]', root), count: $('[data-count]', root), race: $('[data-race]', root) };

  // dial ticks
  const ticks = $('.cc-ticks', svg);
  let tk = '';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * TAU;
    const big = i % 5 === 0;
    const r1 = big ? 76 : 81;
    tk += `<line x1="${100 + Math.sin(a) * r1}" y1="${100 - Math.cos(a) * r1}" x2="${100 + Math.sin(a) * 85}" y2="${100 - Math.cos(a) * 85}" stroke="#1b1b1b" stroke-width="${big ? 3 : 1}"/>`;
    if (big) tk += `<text x="${100 + Math.sin(a) * 64}" y="${100 - Math.cos(a) * 64 + 6}">${i / 5 || 12}</text>`;
  }
  ticks.innerHTML = tk;

  // ---------------------------------------------------------------- state
  const st = { t: 0, shown: 0, raced: false, race: -1 };
  const label = (t) => {
    const h24 = (18 + t) % 24;
    const h = Math.floor(h24);
    const m = Math.floor((h24 - h) * 60);
    const h12 = h % 12 || 12;
    return `${h12}:${String(m).padStart(2, '0')} ${h >= 12 && h < 24 ? 'pm' : 'am'}`;
  };
  function setT(t) {
    st.t = clamp(t, 0, 12);
    const hr = (6 + st.t) % 12; // the dial starts at six
    hourHand.setAttribute('transform', `rotate(${hr * 30} 100 100)`);
    minHand.setAttribute('transform', `rotate(${(st.t % 1) * 360} 100 100)`);
    ui.time.textContent = label(st.t);
    clock.setAttribute('aria-valuenow', String(18 + st.t));
    clock.setAttribute('aria-valuetext', label(st.t));
    STEPS.forEach((s, k) => st.t >= s - 0.001 && ctx.unlock(k));
    if (st.t >= 6 && !st.raced) {
      st.raced = true;
      st.race = 0;
    }
  }

  // ---------------------------------------------------------------- clock control: drag the hour hand round
  let grab = null;
  const angleOf = (e) => {
    const r = clock.getBoundingClientRect();
    return Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2)));
  };
  b.on(clock, 'pointerdown', (e) => {
    grab = { a: angleOf(e), id: e.pointerId };
    clock.setPointerCapture(e.pointerId);
    clock.classList.add('is-grab');
    playing?.kill();
  });
  b.on(clock, 'pointermove', (e) => {
    if (!grab || e.pointerId !== grab.id) return;
    const a = angleOf(e);
    let d = a - grab.a;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    grab.a = a;
    setT(st.t + (d / TAU) * 12);
  });
  const release = () => {
    grab = null;
    clock.classList.remove('is-grab');
  };
  b.on(clock, 'pointerup', release);
  b.on(clock, 'pointercancel', release);
  b.on(clock, 'keydown', (e) => {
    const step = { ArrowRight: 0.25, ArrowUp: 0.25, ArrowLeft: -0.25, ArrowDown: -0.25, PageUp: 1, PageDown: -1, Home: -12, End: 12 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    setT(st.t + step);
  });
  let playing = null;
  b.on($('[data-play]', root), 'click', () => {
    playing?.kill();
    const o = { t: st.t >= 11.9 ? 0 : st.t };
    playing = gsap.to(o, { t: 12, duration: reduce ? 0.01 : (12 - o.t) * 2.2, ease: 'none', onUpdate: () => setT(o.t) });
  });
  b.add(() => playing?.kill());


  // ---------------------------------------------------------------- the forecourt in three.js
  const plate = $('[data-plate]', root);
  const canvas = $('.cf-gl', root);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    canvas.remove();
  }
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 160);
  const camBase = new THREE.Vector3(4.5, 2.5, 13.5);
  const look = new THREE.Vector3(0, 2, -6);
  camera.position.copy(camBase);
  const fog = new THREE.Fog(0x0e1426, 30, 90);
  scene.fog = fog;
  const hemi = new THREE.HemisphereLight(0x8090b8, 0x1a1410, 0.6);
  const moon = new THREE.DirectionalLight(0xbfcbe8, 1);
  moon.position.set(-20, 30, 10);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -20, right: 20, top: 14, bottom: -14, near: 1, far: 80 });
  moon.shadow.bias = -0.0005;
  // the café's windows and two sodium lamps over the road
  const windows = [-5, 0, 5].map((x) => {
    const l = new THREE.PointLight(0xffc27a, 0, 14, 1.6);
    l.position.set(x, 2.2, -6.2);
    return l;
  });
  const sodium = [-9, 9].map((x) => {
    const l = new THREE.SpotLight(0xffa64a, 0, 30, 0.9, 0.6, 1.4);
    l.position.set(x, 8, 2);
    l.target.position.set(x, 0, -1);
    scene.add(l.target);
    return l;
  });
  scene.add(hemi, moon, ...windows, ...sodium);

  // ground, with photographed surfaces (Poly Haven, CC0). World z: grass behind the café to z -13, the concrete
  // forecourt to z 1, the tarmac of the North Circular from z 1 to 8, the verge beyond it.
  const texLoader = new THREE.TextureLoader();
  const aniso = Math.min(8, renderer ? renderer.capabilities.getMaxAnisotropy() : 1);
  const textures = [];
  const tex = (url, rx = 1, ry = 1, srgb = false) => {
    const t = texLoader.load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    textures.push(t);
    return t;
  };
  const surface = (name, rx, ry, extra = {}) =>
    new THREE.MeshStandardMaterial({
      map: tex(`tex/${name}-col.webp`, rx, ry, true),
      normalMap: tex(`tex/${name}-nor.webp`, rx, ry),
      roughnessMap: tex(`tex/${name}-rgh.webp`, rx, ry),
      metalness: 0,
      ...extra,
    });
  const strip = (w, z0, z1, mat, y = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, z1 - z0).rotateX(-Math.PI / 2), mat);
    m.position.set(0, y, (z0 + z1) / 2);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const grass = surface('verge', 20, 4.5, { color: 0x8a8f7a });
  strip(150, -60, -13, grass);
  strip(90, -13, 1, surface('forecourt', 10, 1.55, { color: 0xd2ccbf, normalScale: new THREE.Vector2(2, 2) }));
  // tarmac, a little wet: the sodium lamps catch in it at night
  strip(90, 1, 8, surface('road', 30, 2.3, { color: 0xa3a09a, roughness: 0.8, normalScale: new THREE.Vector2(2.2, 2.2) }));
  strip(150, 8, 40, grass);
  // the white dashes down the middle, and the kerbs either side of the road
  const dash = (() => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 8;
    const g = c.getContext('2d');
    g.fillStyle = '#e8e2d0';
    g.fillRect(0, 0, 40, 8);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(30, 1);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    textures.push(t);
    return t;
  })();
  const line = strip(90, 4.43, 4.57, new THREE.MeshStandardMaterial({ map: dash, alphaMap: dash, transparent: true, roughness: 0.7, depthWrite: false }), 0.004);
  line.renderOrder = 1;
  // wear that reads from across the road: tyre paths, oil, patched tar and cracks on the road; expansion joints,
  // oil stains and tyre marks on the forecourt. Drawn once on a canvas laid over the photographed surface.
  const wear = (w, d, px, draw) => {
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = Math.round((2048 * d) / w);
    const g = c.getContext('2d');
    const R = rand(px);
    const X = (x) => ((x + w / 2) / w) * c.width; // world x to canvas
    const Z = (z) => (z / d) * c.height; // world z from the strip's near edge
    draw(g, R, X, Z, c);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    textures.push(t);
    return new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
  };
  const blot = (g, x, y, r, col) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, col);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.ellipse(x, y, r, r * 0.7, 0, 0, 7);
    g.fill();
  };
  const crack = (g, R, x, y, len) => {
    g.beginPath();
    g.moveTo(x, y);
    for (let i = 0; i < 8; i++) g.lineTo((x += (R() - 0.3) * len), (y += (R() - 0.5) * len * 0.4));
    g.stroke();
  };
  // the road: z 1 (near the café) to 8, two lanes
  const roadWear = wear(90, 7, 64, (g, R, X, Z, c) => {
    for (const z of [0.75, 2.25, 4.75, 6.25]) {
      // a wheel path: darker and smoother, never quite straight
      for (let x = -45; x < 45; x += 0.5) blot(g, X(x), Z(z + Math.sin(x * 0.21) * 0.12), 34, `rgba(12,12,14,${0.05 + R() * 0.05})`);
    }
    for (const z of [1.5, 5.5]) for (let x = -45; x < 45; x += 0.7) blot(g, X(x), Z(z), 16 + R() * 18, `rgba(20,16,10,${0.04 + R() * 0.08})`);
    for (let i = 0; i < 26; i++) {
      // patched tar, newer and darker, or older and paler
      const x = -45 + R() * 90, z = R() * 6.4, wd = 0.6 + R() * 2.2, dp = 0.4 + R() * 1.2;
      g.fillStyle = R() < 0.6 ? `rgba(8,8,10,${0.18 + R() * 0.15})` : `rgba(150,146,138,${0.08 + R() * 0.08})`;
      g.fillRect(X(x), Z(z), (wd / 90) * c.width, (dp / 7) * c.height);
    }
    g.strokeStyle = 'rgba(5,5,6,0.5)';
    g.lineWidth = 1.4;
    for (let i = 0; i < 40; i++) crack(g, R, X(-45 + R() * 90), Z(R() * 7), 14);
  });
  const roadOver = strip(90, 1, 8, roadWear, 0.002);
  roadOver.renderOrder = 1;
  // the forecourt: z -13 to 1
  const yardWear = wear(90, 14, 1959, (g, R, X, Z, c) => {
    g.strokeStyle = 'rgba(10,9,8,0.45)';
    g.lineWidth = 2;
    for (let x = -45; x <= 45; x += 4.5) {
      g.beginPath();
      g.moveTo(X(x), 0);
      g.lineTo(X(x), c.height);
      g.stroke();
    }
    for (let z = 0; z <= 14; z += 4.5) {
      g.beginPath();
      g.moveTo(0, Z(z));
      g.lineTo(c.width, Z(z));
      g.stroke();
    }
    // oil where the bikes and lorries stand: by the pumps, along the café front
    for (let i = 0; i < 70; i++) {
      const byPumps = i < 25;
      const x = byPumps ? -11 + (R() - 0.5) * 9 : -8 + R() * 16;
      const z = byPumps ? 8.4 + (R() - 0.5) * 6 : 5 + R() * 4;
      blot(g, X(x), Z(z), 6 + R() * 26, `rgba(14,11,8,${0.12 + R() * 0.25})`);
    }
    g.strokeStyle = 'rgba(12,12,12,0.16)';
    g.lineWidth = 9;
    for (let i = 0; i < 10; i++) {
      // tyre marks swinging in from the road
      const x = -30 + R() * 60;
      g.beginPath();
      g.moveTo(X(x), c.height);
      g.bezierCurveTo(X(x + 2), Z(10), X(x + 5 + R() * 4), Z(8), X(x + 7 + R() * 6), Z(5 + R() * 3));
      g.stroke();
    }
    g.strokeStyle = 'rgba(5,5,6,0.4)';
    g.lineWidth = 1.2;
    for (let i = 0; i < 30; i++) crack(g, R, X(-45 + R() * 90), Z(R() * 14), 10);
  });
  const yardOver = strip(90, -13, 1, yardWear, 0.002);
  yardOver.renderOrder = 1;
  const kerbMat = new THREE.MeshStandardMaterial({ color: 0x6f6b64, roughness: 0.9 });
  for (const z of [1, 8]) {
    const k = new THREE.Mesh(new THREE.BoxGeometry(90, 0.12, 0.28), kerbMat);
    k.position.set(0, 0.06, z);
    k.castShadow = k.receiveShadow = true;
    scene.add(k);
  }

  // the town behind the café: north-west London around 1960 (image generated with Tripo AI). Its sky is cut out, so
  // the clock's sky shows above the roofs, and its windows light up as the night comes.
  const cityTex = tex('tex/city.webp', 1, 1, true);
  const lightsTex = tex('tex/city-lights.webp', 1, 1, true);
  // set well back, and mirrored at both ends so the town runs past the edges of the view
  for (const t of [cityTex, lightsTex]) {
    t.wrapS = THREE.MirroredRepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.repeat.set(2, 1);
    t.offset.set(-0.5, 0);
  }
  const cityGeo = new THREE.PlaneGeometry(114, 19.2).translate(0, 9.6 - 0.3, 0);
  const cityMat = new THREE.MeshBasicMaterial({ map: cityTex, transparent: true, depthWrite: false, fog: false });
  const lightsMat = new THREE.MeshBasicMaterial({ map: lightsTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 });
  const city = new THREE.Group();
  city.add(new THREE.Mesh(cityGeo, cityMat), new THREE.Mesh(cityGeo, lightsMat));
  city.position.set(4, 0, -54);
  city.children.forEach((m) => (m.renderOrder = -1));
  scene.add(city);

  if (renderer) {
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const pm = new THREE.PMREMGenerator(renderer);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    scene.environment = env;
    b.add(() => {
      env.dispose();
      textures.forEach((t) => t.dispose());
      renderer.dispose();
    });
  }

  const draco = new DRACOLoader().setDecoderPath('draco/');
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const load = (url) => loader.loadAsync(url).then((g) => {
    g.scene.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
    return g.scene;
  });
  // Tripo models face +X: a quarter turn makes them face the road (+Z)
  const put = (obj, x, z, ry = -Math.PI / 2) => {
    obj.position.set(x, 0, z);
    obj.rotation.y = ry;
    scene.add(obj);
    return obj;
  };

  // the parked bikes: one lightened Triton, instanced on the forecourt, filled from the café door outwards
  const R = rand(1959);
  const spots = [];
  for (let row = 0; row < 4; row++) {
    for (let x = -13.5; x <= 13.5; x += 1.05) {
      if (Math.abs(x + 11) < 2.2 && row < 2) continue; // the pumps
      spots.push({ x: x + (R() - 0.5) * 0.25, z: -5.6 + row * 1.55 + (R() - 0.5) * 0.3, ry: Math.PI / 2 + (R() - 0.5) * 0.35 + (row % 2 ? Math.PI : 0), d: Math.abs(x) * 0.6 + row * 2 + R() * 6 });
    }
  }
  spots.sort((a, b2) => a.d - b2.d);
  const MAX = spots.length;
  const bikes = [];
  const people = [];
  let lorry = null;
  let racer = null;
  Promise.all([
    load('models/cafe.glb').then((m) => put(m, 0, -9)),
    load('models/pumps.glb').then((m) => put(m, -11, -4.6)),
    load('models/bike-lod.glb').then((m) => {
      const mtx = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const one = new THREE.Vector3(1, 1, 1);
      m.updateMatrixWorld(true);
      m.traverse((o) => {
        if (!o.isMesh) return;
        const im = new THREE.InstancedMesh(o.geometry.clone().applyMatrix4(o.matrixWorld), o.material, MAX);
        im.castShadow = true;
        spots.forEach((s, i) => im.setMatrixAt(i, mtx.compose(new THREE.Vector3(s.x, 0, s.z), q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, s.ry), one)));
        im.count = 0;
        scene.add(im);
        bikes.push(im);
      });
    }),
    load('models/rockers.glb').then((m) => {
      // groups of friends among the machines, more of them as the night fills up
      [[-3.2, -6.4, 0.2, 40], [4.5, -2.7, -0.6, 150], [-7.5, -1.2, 0.5, 300], [9.5, -5.9, -0.3, 500], [1.2, -0.4, 2.4, 700]].forEach(([x, z, ry, n]) => {
        const c = m.clone();
        put(c, x, z, -Math.PI / 2 + ry);
        c.userData.from = n;
        people.push(c);
      });
    }),
    load('models/lorry.glb').then((m) => (lorry = put(m, -40, 3, 0))),
    load('models/rider.glb').then((m) => {
      racer = put(m, 2.6, -2.2, Math.PI / 2);
      racer.visible = false;
    }),
  ])
    .catch((err) => console.error(err))
    .finally(() => draco.dispose());

  // ---------------------------------------------------------------- sizing, parallax, the night going by
  function size() {
    const r = plate.getBoundingClientRect();
    renderer?.setSize(Math.max(1, r.width), Math.max(1, r.height), false);
    camera.aspect = r.width / Math.max(1, r.height);
    camera.position.z = camBase.z * clamp(1.5 / camera.aspect, 1, 1.6);
    camera.updateProjectionMatrix();
  }
  size();
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(size);
    ro.observe(plate);
    b.add(() => ro.disconnect());
  }
  const mouse = { x: 0, y: 0 };
  b.on(plate, 'pointermove', (e) => {
    const r = plate.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
  });
  const cTop = new THREE.Color();
  const cLow = new THREE.Color();
  let lorryX = -40;
  b.raf((dt, time) => {
    const t = st.t;
    const dark = darkAt(t);
    const [s0, s1, s2] = skyAt(t);
    plate.style.background = `linear-gradient(180deg, ${s0} 0%, ${s1} 38%, ${s2} 62%)`;
    cTop.set(s1);
    cLow.set(s2);
    fog.color.copy(cLow).multiplyScalar(0.55);
    hemi.color.copy(cTop);
    hemi.intensity = lerp(1.1, 0.22, dark);
    moon.color.copy(cLow).lerp(new THREE.Color(0xbfcbe8), dark);
    moon.intensity = lerp(1.6, 0.35, dark);
    if (scene.environment) scene.environmentIntensity = lerp(0.6, 0.12, dark);
    windows.forEach((l) => (l.intensity = lerp(4, 22, dark)));
    // the town fades into the dusk, then its windows come on
    const lit = lerp(0.82, 0.26, dark);
    cityMat.color.setRGB(lit * lerp(1, 0.8, dark), lit * lerp(1, 0.86, dark), lit);
    lightsMat.opacity = clamp((dark - 0.35) / 0.45, 0, 1);
    sodium.forEach((l) => (l.intensity = dark * 260));
    // the crowd
    const n = crowdAt(t);
    const visible = Math.round(clamp(n / 1000, 0, 1) * MAX);
    bikes.forEach((im) => (im.count = Math.max(2, visible)));
    people.forEach((p) => (p.visible = n >= p.userData.from));
    // lorries on the North Circular, all night
    if (lorry) {
      lorryX += dt * (reduce ? 0 : 11);
      if (lorryX > 45) lorryX = -45;
      lorry.position.x = lorryX;
    }
    // after midnight a rider leaves for a record race: out of the forecourt, onto the road, gone
    if (racer && st.race >= 0) {
      st.race += dt / 7;
      const p = st.race;
      racer.visible = p < 1;
      if (p < 0.25) {
        const k = p / 0.25;
        racer.position.set(2.6 + k * 1.2, 0, lerp(-2.2, 5.6, k * k));
        racer.rotation.y = lerp(Math.PI / 2, 0, k);
      } else {
        const k = (p - 0.25) / 0.75;
        racer.position.set(3.8 + k * k * 60, 0, 5.6);
        racer.rotation.y = 0;
      }
      if (p >= 1) st.race = -1;
    }
    ui.race.classList.toggle('is-on', st.race >= 0);
    // camera breathes with the pointer
    if (!reduce) {
      camera.position.x += (camBase.x + mouse.x * 1.2 - camera.position.x) * 0.04;
      camera.position.y += (camBase.y - mouse.y * 0.5 - camera.position.y) * 0.04;
    }
    camera.lookAt(look);
    renderer?.render(scene, camera);
    // readouts
    const shown = Math.round(lerp(st.shown, n, 0.15));
    st.shown = shown;
    ui.count.textContent = shown.toLocaleString('en-GB');
    secHand.setAttribute('transform', `rotate(${(time * 6) % 360} 100 100)`);
  });

  setT(0);
  if (!reduce) gsap.from(clock, { rotate: -25, scale: 0.85, opacity: 0, duration: 1, ease: 'back.out(1.6)', delay: 0.1 });
  clock.focus({ preventScroll: true });
}
