// Room 5 · The Machine · Customised object
// A lock-up garage on the road to the Salt Box café, at night, under one lamp. On the stand, a Norton Featherbed
// frame; on a crate, a Triumph twin; on the bench, the café-racer parts. Click a part and it flies into place.
// Every part you fit is shown on a real Triton photographed at the Ace Cafe. Then kick it into life and open the
// throttle until the tacho says you could do the ton.
// Tech: three.js. The garage is built in Blender from Tripo furniture and CC0 Poly Haven textures (tools/blender/garage.py, Draco);
// the Triton was generated with Tripo (image to 3D, by parts) and rebuilt for the web in tools/blender/triton_tripo.py:
// real finishes (chrome, polished alloy, black enamel, rubber, leather) instead of baked colour.
import './machine.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { html, $, $$, esc, reduce, fine, clamp, lerp } from './kit.js';

const BASE = 'machine/';
const CREDIT = 'Photos REDMAXSPEEDSHOP.COM, “2014 Ace Cafe reunion”, CC BY-SA 2.0, via Wikimedia Commons.';
const DEG = Math.PI / 180;
const CAFE = ['tank', 'seat', 'clipons', 'pipes'];

// what each part is, where it waits, and the real photograph that proves it
const PARTS = {
  engine: {
    nodes: ['engine'], rest: [1.4, 0, 0.95, -30],
    t: 'Triumph twin engine', o: 'Parallel twin, from a Triumph',
    x: 'Light, compact and powerful. The 650 cc Bonneville of 1959 had the favourite engine: builders took it from one bike and the frame from another.',
    z: 'z-engine', cap: 'The Triumph twin of a real Triton, Ace Cafe Reunion, 2014.',
  },
  tank: {
    nodes: ['tank'], rest: [-1.25, 0, -0.95, 20],
    t: 'Alloy racing tank', o: 'Hand-beaten aluminium',
    x: 'Long and slim, so the rider can grip it with his knees and tuck in behind it. Bare polished metal, like the racers on the Isle of Man.',
    z: 'z-tank', cap: 'The alloy tank of the same Triton.',
  },
  seat: {
    nodes: ['seat'], rest: [-2.62, 0, -1.6, 4],
    t: 'Racing seat', o: 'Single seat with a hump',
    x: 'A single seat: the hump at the back stops the rider sliding off when he opens the throttle.',
    z: 'z-seat', cap: 'A humped seat on a Norton-framed racer, Ace Cafe Reunion, 2014.',
  },
  clipons: {
    nodes: ['clipons'], rest: [-2.0, 0, -1.55, 90],
    t: 'Clip-ons', o: 'Low bars clamped to the forks',
    x: 'Handlebars clamped straight onto the fork legs, below the top yoke. The rider lies along the tank like a racer: hard work in town, perfect at a hundred miles an hour.',
    z: 'z-clipons', cap: 'Clip-ons and clocks on a Norvin, another hybrid: Vincent engine, Norton frame.',
  },
  pipes: {
    nodes: ['pipes'], rest: [1.25, 0, -1.25, 16],
    t: 'Swept-back pipes', o: 'Chromed exhausts',
    x: 'Pipes swept back along the frame, tucked in so they stay clear of the road when the bike leans into a bend.',
    z: 'z-pipes', cap: 'Swept-back pipes on the Norvin, Ace Cafe Reunion, 2014.',
  },
  frame: {
    nodes: [], fixed: true,
    t: 'Norton Featherbed frame', o: 'The rolling chassis: frame, forks and wheels from a Norton',
    x: 'Designed for Norton’s Manx racers in 1950 by the McCandless brothers. It handled so well that a works rider said it was like riding a featherbed.',
    z: 'z-frame', cap: 'The Featherbed frame of a real Triton, painted pale blue.',
  },
  kick: {
    nodes: [], fixed: true,
    t: 'Kick-start', o: 'Lever on the right',
    x: 'No electric starter: one hard kick on the lever turns the engine over. Then the whole café hears it.',
    z: 'z-kick', cap: 'Kick lever and footrest on a café racer, Ace Cafe Reunion, 2014.',
  },
};
const PRINTS = [
  { src: 'triton', w: 0.92, pos: [0.15, 1.62, -2.18], rot: -1.5, t: 'A real Triton', o: 'Ace Cafe Reunion, London, 2014', x: 'TRITON on the tank, a Triumph twin in a Norton frame painted pale blue, and the Ace Cafe sign behind. Half a century on, riders still build them.' },
  { src: 'norvin', w: 0.86, pos: [1.25, 1.5, -2.18], rot: 2, t: 'A Norvin', o: 'Ace Cafe Reunion, London, 2014', x: 'The Triton was not alone. A Vincent engine in a Norton frame made a Norvin; a Triumph engine in a BSA frame, a Tribsa. The best of two makers, bolted together.' },
];

export default async function machine(ctx) {
  const { stage, b } = ctx;
  const root = html(`
    <div class="mc">
      <div class="mc-stage">
        <div class="mc-plate" data-stage>
          <canvas class="mc-gl" data-gl aria-label="A garage at night: a Norton frame on its stand, an engine on a crate, parts on the bench. Drag to walk round."></canvas>
          <p class="mc-tip" data-tip hidden></p>
          <p class="mc-hint" data-hint>${fine ? 'Drag to walk round the bike. Click a part to fit it.' : 'Drag to walk round. Tap a part to fit it.'}</p>
        </div>
        <div class="mc-card" data-card>
          <p class="mc-card-no">Job no. 05</p>
          <p class="mc-card-title">Triton build</p>
          <ol class="mc-steps" data-steps>
            <li data-step="engine"><button type="button" data-fit="engine">Fit the Triumph engine in the Norton frame</button></li>
            <li data-step="cafe"><span>Fit the café-racer parts</span>
              <span class="mc-chips">${CAFE.map((id) => `<button type="button" data-fit="${id}">${esc(PARTS[id].t.replace('Alloy racing ', '').replace('Racing ', '').replace('Swept-back ', ''))}</button>`).join('')}</span></li>
            <li data-step="kick"><button type="button" data-kick disabled>Kick it into life</button></li>
            <li data-step="ton"><button type="button" data-throttle disabled>Hold to open the throttle</button>
              <span class="mc-rpm" data-rpm aria-live="off">0 rpm</span></li>
          </ol>
        </div>
      </div>
      <aside class="mc-label">
        <div class="mc-cartel">
          <h3 class="mc-name">Build a Triton</h3>
          <div class="mc-read" data-read>
            <p class="mc-empty">A lock-up on the road to the Salt Box café. On the stand, a Norton frame; on the crate, a Triumph engine; on the bench, the parts of a racer. Put them together.</p>
          </div>
          <p class="mc-credit">${CREDIT} Triton and garage furniture: 3D models generated with Tripo AI. Wall and floor textures: Poly Haven, CC0.</p>
        </div>
        <div data-notes></div>
      </aside>
    </div>`);
  stage.append(root);
  ctx.notes($('[data-notes]', root), 'mc-notes');
  const stageEl = $('[data-stage]', root);
  const canvas = $('[data-gl]', root);
  const tip = $('[data-tip]', root);
  const readEl = $('[data-read]', root);

  // ---------------------------------------------------------------- renderer, scene, light
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    stageEl.innerHTML = '<p class="rm-loading">This garage needs WebGL, which this browser cannot start.</p>';
    return null;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0907);
  scene.fog = new THREE.Fog(0x0b0907, 6.5, 13);
  // reflections are set per material: strong on the chrome, almost none on brick and wood
  const pm = new THREE.PMREMGenerator(renderer);
  const envMap = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  b.add(() => envMap.dispose());
  const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 40);
  camera.position.set(4.4, 2.3, 5.4);

  const bulb = new THREE.SpotLight(0xffb46a, 46, 0, 1.05, 0.85, 2);
  bulb.position.set(0.1, 1.9, 0);
  bulb.target.position.set(-0.1, 0, -0.2);
  bulb.castShadow = true;
  bulb.shadow.mapSize.set(1024, 1024);
  bulb.shadow.bias = -0.0015;
  bulb.shadow.radius = 4;
  const spill = new THREE.PointLight(0xffb46a, 2.2, 0, 2); // what escapes the shade and lights the ceiling
  spill.position.set(0.1, 1.98, 0);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe2b0 }));
  glow.position.copy(bulb.position);
  // cold street light through the open door, and a little bounce from the floor
  const door = new THREE.DirectionalLight(0x7f95c8, 0.28);
  door.position.set(4, 3, 6);
  scene.add(bulb, bulb.target, spill, glow, door, new THREE.HemisphereLight(0x2a3346, 0x1c1209, 0.16));

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(-0.2, 0.55, -0.5);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 1.5;
  controls.maxDistance = 5.8;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.46;
  controls.minAzimuthAngle = -0.45;
  controls.maxAzimuthAngle = 1.55;
  b.add(() => controls.dispose());

  // ---------------------------------------------------------------- load the garage and the bike
  const draco = new DRACOLoader().setDecoderPath('draco/');
  const loader = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
  b.add(() => draco.dispose());
  let garage, bike;
  try {
    [garage, bike] = await Promise.all([loader.loadAsync('models/garage.glb'), loader.loadAsync('models/triton-tripo.glb')]);
  } catch (err) {
    console.error(err);
    stageEl.insertAdjacentHTML('beforeend', '<p class="rm-loading">The garage could not load. Check your connection and try again.</p>');
    return null;
  }
  garage.scene.traverse((o) => {
    if (!o.isMesh) return;
    o.receiveShadow = true;
    o.castShadow = !/floor|wall/.test(o.name);
    for (const m of [o.material].flat()) Object.assign(m, { envMap, envMapIntensity: 0.06 });
  });
  garage.scene.updateMatrixWorld(true);
  // where a loose part waits: drop a ray onto the crate, stool, bench or floor
  const drop = new THREE.Raycaster();
  const surface = (x, z) => {
    drop.set(new THREE.Vector3(x, 3, z), new THREE.Vector3(0, -1, 0));
    const underLamp = (o) => { for (; o; o = o.parent) if (/lamp/i.test(o.name)) return true; return false; };
    const hit = drop.intersectObject(garage.scene, true).find((h) => !underLamp(h.object));
    return hit ? hit.point.y : 0;
  };
  scene.add(garage.scene);

  const model = bike.scene;
  const nodes = {};
  model.traverse((o) => {
    if (o.name) nodes[o.name] = o;
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.material = o.material.clone(); // highlights stay on one part
      Object.assign(o.material, { envMap, envMapIntensity: 0.55 });
    }
  });
  scene.add(model);
  model.updateMatrixWorld(true);

  // the wall: two real photographs pinned to the brick
  const tex = new THREE.TextureLoader();
  const prints = PRINTS.map((p, i) => {
    const g = new THREE.Group();
    const img = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.w * 0.72), new THREE.MeshStandardMaterial({ roughness: 0.6 }));
    tex.load(`${BASE}${p.src}.webp`, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      img.material.map = t;
      img.material.needsUpdate = true;
      img.scale.set(1, t.image.height / t.image.width / 0.72, 1);
    });
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(p.w + 0.06, p.w * 0.72 + 0.06), new THREE.MeshStandardMaterial({ color: 0xe9e2d0, roughness: 0.9 }));
    paper.position.z = -0.002;
    const tape = new THREE.MeshStandardMaterial({ color: 0xd9c9a0, roughness: 0.8, transparent: true, opacity: 0.85 });
    for (const sx of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.035), tape);
      strip.position.set(sx * (p.w / 2 - 0.02), p.w * 0.36 + 0.02, 0.002);
      strip.rotation.z = sx * 0.6;
      g.add(strip);
    }
    g.add(paper, img);
    g.position.set(...p.pos);
    g.rotation.z = p.rot * DEG;
    img.userData.print = i;
    paper.userData.print = i;
    scene.add(g);
    return img;
  });

  // ---------------------------------------------------------------- the parts: one carrier each, pivot at its centre
  const parts = {};
  for (const [id, def] of Object.entries(PARTS)) {
    if (def.fixed) continue;
    const list = def.nodes.map((n) => nodes[n]).filter(Boolean);
    const box = new THREE.Box3();
    list.forEach((n) => box.expandByObject(n));
    const home = box.getCenter(new THREE.Vector3());
    const g = new THREE.Group();
    g.position.copy(home);
    scene.add(g);
    g.updateMatrixWorld(true);
    list.forEach((n) => g.attach(n));
    g.traverse((o) => o.isMesh && (o.userData.part = id));
    // the waiting pose: turned, and standing on its surface
    const [x, , z, yaw] = def.rest;
    const y = surface(x, z);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw * DEG, 0));
    g.position.set(0, 0, 0);
    g.quaternion.copy(q);
    g.updateMatrixWorld(true);
    const rb = new THREE.Box3().setFromObject(g);
    const c = rb.getCenter(new THREE.Vector3());
    const rest = new THREE.Vector3(x - c.x, y - rb.min.y + 0.002, z - c.z);
    g.position.copy(rest);
    parts[id] = { id, g, home, rest, q, fitted: false, busy: false };
  }
  model.traverse((o) => o.isMesh && !o.userData.part && (o.userData.part = 'frame'));
  const kickNode = nodes.kickstart;
  const needle = nodes.needle_tacho;
  const pickables = [];
  scene.traverse((o) => o.isMesh && (o.userData.part || o.userData.print !== undefined) && pickables.push(o));

  // ---------------------------------------------------------------- resize, render
  function size() {
    const r = stageEl.getBoundingClientRect();
    renderer.setSize(Math.max(1, r.width), Math.max(1, r.height), false);
    camera.aspect = r.width / Math.max(1, r.height);
    camera.updateProjectionMatrix();
  }
  size();
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(size);
    ro.observe(stageEl);
    b.add(() => ro.disconnect());
  }

  const state = { running: false, rpm: 0, throttle: false, hot: 0, ton: false };
  const clock = new THREE.Clock();
  const chassis = model; // shakes when the engine runs
  b.raf((dt, t) => {
    controls.update();
    // the lamp sways a little on its flex
    bulb.position.x = 0.1 + Math.sin(t * 0.7) * 0.012;
    glow.position.x = bulb.position.x;
    if (state.running) {
      const target = state.throttle ? 7600 : 1050;
      state.rpm = lerp(state.rpm, target, 1 - Math.exp(-dt * (state.throttle ? 1.6 : 2.6)));
      const shake = 0.0012 + (state.rpm / 8000) * 0.0028;
      const s = Math.sin(t * (40 + state.rpm / 90));
      for (const p of [chassis, parts.engine.g, ...CAFE.map((id) => parts[id].g)]) p.position.y += s * shake * (p === chassis ? 1 : 0.6) - (p.userData.lastShake || 0);
      for (const p of [chassis, parts.engine.g, ...CAFE.map((id) => parts[id].g)]) p.userData.lastShake = s * shake * (p === chassis ? 1 : 0.6);
      ctx.sound?.set?.({ rpm: state.rpm, mph: 0, throttle: state.throttle });
      $('[data-rpm]', root).textContent = `${Math.round(state.rpm / 50) * 50} rpm`;
      if (state.rpm > 7000) {
        state.hot += dt;
        if (state.hot > 0.7 && !state.ton) ton();
      } else state.hot = 0;
      puff(dt);
    }
    if (needle) needle.rotation.set(0, (135 - clamp(state.rpm, 0, 8000) * 0.03375) * DEG, 0);
    renderer.render(scene, camera);
  });
  b.add(() => {
    renderer.dispose();
    pm.dispose();
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) [].concat(o.material).forEach((m) => { m.map?.dispose(); m.dispose(); });
    });
  });

  // camera comes in from the door
  if (!reduce) gsap.to(camera.position, { x: 1.3, y: 1.45, z: 3.9, duration: 2.4, ease: 'power3.inOut' });
  else camera.position.set(1.3, 1.45, 3.9);

  // ---------------------------------------------------------------- exhaust smoke
  const smokeTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(200,200,205,0.55)');
    r.addColorStop(1, 'rgba(200,200,205,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const puffs = [];
  let puffT = 0;
  function puff(dt) {
    puffT -= dt;
    if (puffT < 0 && parts.pipes.fitted) {
      puffT = state.throttle ? 0.05 : 0.22;
      for (const n of [nodes.silencer_left, nodes.silencer_right]) {
        if (!n) continue;
        const bb = new THREE.Box3().setFromObject(n);
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0.5 }));
        s.position.set(bb.min.x, bb.min.y + 0.05, (bb.min.z + bb.max.z) / 2);
        s.scale.setScalar(0.08);
        s.userData.v = new THREE.Vector3(-0.4 - Math.random() * 0.3, 0.15 + Math.random() * 0.1, (Math.random() - 0.5) * 0.2);
        s.userData.life = 0;
        scene.add(s);
        puffs.push(s);
      }
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const s = puffs[i];
      s.userData.life += dt;
      s.position.addScaledVector(s.userData.v, dt);
      s.scale.setScalar(0.08 + s.userData.life * 0.5);
      s.material.opacity = Math.max(0, 0.45 - s.userData.life * 0.3);
      if (s.userData.life > 1.6) {
        scene.remove(s);
        s.material.dispose();
        puffs.splice(i, 1);
      }
    }
  }

  // ---------------------------------------------------------------- pointing at things
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let hovered = null;
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    if (!hit) return null;
    const o = hit.object;
    if (o.userData.print !== undefined) return { print: o.userData.print };
    let id = o.userData.part;
    if (id === 'engine' && kickNode && isChildOf(o, kickNode) && parts.engine.fitted) id = 'kick';
    return { part: id };
  }
  const isChildOf = (o, p) => { for (let x = o; x; x = x.parent) if (x === p) return true; return false; };
  function glowPart(id, on) {
    const g = parts[id]?.g || (id === 'frame' ? model : id === 'kick' ? kickNode : null);
    if (!g) return;
    g.traverse((o) => {
      if (!o.isMesh || (id === 'frame' && o.userData.part !== 'frame')) return;
      o.material.emissive?.set(on ? 0x6b4512 : 0x000000);
    });
  }
  function hover(h, e) {
    const key = h ? (h.part ?? `print${h.print}`) : null;
    if (key !== hovered) {
      if (hovered && !hovered.startsWith('print')) glowPart(hovered, false);
      hovered = key;
      if (h?.part) glowPart(h.part, true);
    }
    canvas.style.cursor = h ? 'pointer' : 'grab';
    if (!h || !fine) return (tip.hidden = true);
    const p = h.part ? PARTS[h.part] : PRINTS[h.print];
    const loose = h.part && parts[h.part] && !parts[h.part].fitted;
    tip.textContent = loose ? `${p.t} · click to fit` : p.t;
    tip.hidden = false;
    const r = stageEl.getBoundingClientRect();
    tip.style.transform = `translate(${e.clientX - r.left + 16}px, ${e.clientY - r.top + 14}px)`;
  }
  let downAt = null;
  b.on(canvas, 'pointermove', (e) => hover(pick(e), e));
  b.on(canvas, 'pointerleave', () => hover(null));
  b.on(canvas, 'pointerdown', (e) => (downAt = [e.clientX, e.clientY]));
  b.on(canvas, 'pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return; // that was a drag
    const h = pick(e);
    if (!h) return;
    if (h.print !== undefined) return read(PRINTS[h.print], `${BASE}${PRINTS[h.print].src}.webp`);
    if (parts[h.part] && !parts[h.part].fitted) fit(h.part);
    else read(PARTS[h.part], `${BASE}${PARTS[h.part].z}.webp`, PARTS[h.part].cap);
  });

  // ---------------------------------------------------------------- the label
  function read(d, img, cap) {
    readEl.innerHTML = `
      <figure class="mc-zoom"><img src="${img}" alt="${esc(cap || d.t)}" />${cap ? `<figcaption>${esc(cap)}</figcaption>` : ''}</figure>
      <h4 class="mc-t">${esc(d.t)}</h4>
      <p class="mc-obj">${esc(d.o)}</p>
      <p class="mc-x">${esc(d.x)}</p>`;
    if (!reduce) gsap.from($$('.mc-zoom, .mc-t, .mc-obj, .mc-x', readEl), { opacity: 0, y: 10, duration: 0.55, stagger: 0.06, ease: 'expo.out' });
  }

  // ---------------------------------------------------------------- fitting a part
  const q0 = new THREE.Quaternion();
  function fit(id) {
    const p = parts[id];
    if (!p || p.fitted || p.busy || state.running) return;
    if (id !== 'engine' && !parts.engine.fitted) {
      ctx.say('The engine goes in first: everything else bolts round it.');
      flash('engine');
      return;
    }
    p.busy = true;
    $('[data-hint]', root).classList.add('is-gone');
    const from = p.g.position.clone();
    const qa = p.g.quaternion.clone();
    const peak = from.clone().lerp(p.home, 0.5);
    peak.y = Math.max(from.y, p.home.y) + (id === 'engine' ? 0.7 : 0.45);
    const a = new THREE.Vector3();
    const bq = new THREE.Vector3();
    const o = { t: 0 };
    read(PARTS[id], `${BASE}${PARTS[id].z}.webp`, PARTS[id].cap);
    gsap.to(o, {
      t: 1,
      duration: reduce ? 0.01 : id === 'engine' ? 2 : 1.4,
      ease: 'power2.inOut',
      onUpdate() {
        const t = o.t;
        a.copy(from).lerp(peak, t);
        bq.copy(peak).lerp(p.home, t);
        p.g.position.copy(a.lerp(bq, t));
        p.g.quaternion.slerpQuaternions(qa, q0, Math.min(1, t * 1.3));
      },
      onComplete() {
        p.g.position.copy(p.home);
        p.g.quaternion.identity();
        p.fitted = true;
        p.busy = false;
        // it drops home with a clunk the chassis feels
        if (!reduce) gsap.fromTo(model.position, { y: -0.012 }, { y: 0, duration: 0.5, ease: 'elastic.out(1, 0.4)' });
        done(id);
      },
    });
  }
  function flash(id) {
    if (reduce) return;
    glowPart(id, true);
    setTimeout(() => glowPart(id, hovered === id), 700);
  }
  function done(id) {
    const btn = $(`[data-fit="${id}"]`, root);
    btn?.classList.add('is-done');
    btn?.setAttribute('disabled', '');
    if (id === 'engine') {
      $('[data-step="engine"]', root).classList.add('is-done');
      ctx.unlock(0);
    }
    if (CAFE.every((k) => parts[k].fitted)) {
      $('[data-step="cafe"]', root).classList.add('is-done');
      ctx.unlock(1);
      $('[data-kick]', root).disabled = false;
      ctx.say('Every part is fitted. Kick it into life.');
    }
  }
  b.on($('[data-steps]', root), 'click', (e) => {
    const f = e.target.closest('[data-fit]');
    if (f) fit(f.dataset.fit);
  });

  // ---------------------------------------------------------------- kick, throttle, the ton
  async function kick() {
    if (state.running || !CAFE.every((k) => parts[k].fitted)) return;
    read(PARTS.kick, `${BASE}${PARTS.kick.z}.webp`, PARTS.kick.cap);
    if (kickNode && !reduce) {
      await gsap.timeline().to(kickNode.rotation, { z: 0.9, duration: 0.22, ease: 'power3.in' }).to(kickNode.rotation, { z: 0, duration: 0.45, ease: 'power2.out' });
    }
    ctx.sound?.kick?.();
    state.running = true;
    state.rpm = 2400;
    $('[data-step="kick"]', root).classList.add('is-done');
    $('[data-kick]', root).disabled = true;
    $('[data-throttle]', root).disabled = false;
    ctx.say('It catches. Now hold the throttle open.');
  }
  b.on($('[data-kick]', root), 'click', kick);
  const thr = $('[data-throttle]', root);
  const open = (v) => {
    if (!state.running) return;
    state.throttle = v;
    thr.classList.toggle('is-held', v);
  };
  b.on(thr, 'pointerdown', (e) => { e.preventDefault(); open(true); });
  b.on(thr, 'pointerup', () => open(false));
  b.on(thr, 'pointerleave', () => open(false));
  b.on(thr, 'keydown', (e) => (e.key === ' ' || e.key === 'Enter') && (e.preventDefault(), open(true)));
  b.on(thr, 'keyup', (e) => (e.key === ' ' || e.key === 'Enter') && open(false));
  function ton() {
    state.ton = true;
    $('[data-step="ton"]', root).classList.add('is-done');
    ctx.unlock(2);
    readEl.insertAdjacentHTML('afterbegin', '<p class="mc-ton">7,000 rpm: in top gear, a 650 twin is doing the ton.</p>');
  }

  return () => {
    if (state.running) ctx.sound?.off?.();
    puffs.forEach((s) => s.material.dispose());
  };
}
