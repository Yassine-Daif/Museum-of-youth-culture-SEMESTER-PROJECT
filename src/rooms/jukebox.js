// Room 2 · The Jukebox · Recorded music
// The café jukebox (a Tripo model): press a selection and the 45 is lifted out of the dome and turns in front of you.
// Then the record race: how fast must you ride 3½ miles before the song ends?
// Tech: three.js (Tripo jukebox, records with canvas-drawn grooves and labels), GSAP timelines, YouTube nocookie.
import './jukebox.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { gsap } from 'gsap';
import { html, $, $$, esc, youtube, reduce, clamp } from './kit.js';

const R = 0.875; // a 7-inch single, in decimetres
const HOLE = 0.19;
const T = 0.022;
const MILES = 3.5;
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const needed = (secs) => MILES / (secs / 3600);

function labelTexture(track, k) {
  const s = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  const r = s / 2;
  // vinyl with grooves: fine rings of varying sheen, a smooth lead-in and run-out
  g.fillStyle = '#0b0b0c';
  g.fillRect(0, 0, s, s);
  for (let rr = r * 0.5; rr < r * 0.985; rr += 1.6) {
    const band = Math.sin(rr * 0.09) * 0.5 + Math.sin(rr * 0.013) * 0.5;
    g.strokeStyle = `rgba(255,255,255,${0.025 + band * 0.02 + (rr > r * 0.93 ? 0.03 : 0)})`;
    g.lineWidth = 0.8;
    g.beginPath(); g.arc(r, r, rr, 0, Math.PI * 2); g.stroke();
  }
  g.fillStyle = '#060606';
  g.beginPath(); g.arc(r, r, r * 0.52, 0, Math.PI * 2); g.fill();
  // paper label
  const col = track ? track.label : ['#5b4636', '#2e4a3c', '#4b3b5c', '#6a5a3a'][k % 4];
  g.fillStyle = col;
  g.beginPath(); g.arc(r, r, r * 0.47, 0, Math.PI * 2); g.fill();
  const dark = track && track.label === '#e9e2cf';
  const ink = dark ? '#1a1a1a' : '#f6efdc';
  g.strokeStyle = ink;
  g.globalAlpha = 0.6;
  g.lineWidth = 3;
  g.beginPath(); g.arc(r, r, r * 0.44, 0, Math.PI * 2); g.stroke();
  g.globalAlpha = 1;
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 30px "Barlow Condensed", sans-serif';
  g.fillText('45 R.P.M.', r, r - r * 0.34);
  if (track) {
    g.font = '400 64px "League Gothic", Impact, sans-serif';
    const title = track.song.toUpperCase();
    const words = title.split(' ');
    const mid = Math.ceil(words.length / 2);
    const lines = title.length > 14 ? [words.slice(0, mid).join(' '), words.slice(mid).join(' ')] : [title];
    lines.forEach((l, i) => g.fillText(l, r, r + r * 0.24 + i * 62 - (lines.length - 1) * 20));
    g.font = '700 30px "Barlow Condensed", sans-serif';
    g.fillText(track.artist.toUpperCase(), r, r + r * 0.24 + lines.length * 52 + 6);
    g.font = '700 26px "Courier Prime", monospace';
    g.fillText(`${track.year} · ${fmt(track.secs)}`, r - r * 0.3, r);
    g.fillText(['A1', 'A2', 'B1', 'B2'][k], r + r * 0.3, r);
  }
  // the big jukebox centre hole is cut in the geometry
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function makeRecord(track, k) {
  const grp = new THREE.Group();
  const map = labelTexture(track, k);
  const top = new THREE.MeshPhysicalMaterial({ map, roughness: 0.38, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.25 });
  const ringGeo = new THREE.RingGeometry(HOLE, R, 96, 1);
  const a = new THREE.Mesh(ringGeo, top);
  a.rotation.x = -Math.PI / 2;
  a.position.y = T / 2;
  const b = new THREE.Mesh(ringGeo, top);
  b.rotation.x = Math.PI / 2;
  b.position.y = -T / 2;
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x080808, roughness: 0.5 });
  const edge = new THREE.Mesh(new THREE.CylinderGeometry(R, R, T, 96, 1, true), edgeMat);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(HOLE, HOLE, T, 48, 1, true), edgeMat);
  inner.material = edgeMat.clone();
  inner.material.side = THREE.BackSide;
  grp.add(a, b, edge, inner);
  grp.traverse((o) => o.isMesh && (o.castShadow = true));
  return grp;
}

export default async function jukebox(ctx) {
  const { stage, b, room } = ctx;
  const tracks = room.tracks;
  const root = html(`
    <div class="jb">
      <div class="jb-view">
        <canvas class="jb-gl" aria-hidden="true"></canvas>
        <p class="jb-load" data-jb-load><span>Wheeling the jukebox in</span><b data-jb-pct>0%</b></p>
        <p class="jb-how" data-jb-how>Drag to walk round it · scroll or pinch to look closer</p>
        <div class="jb-select" role="group" aria-label="Jukebox selections">
          ${tracks
            .map(
              (t, k) => `<button class="jb-strip" type="button" data-pick="${k}" aria-label="Play ${esc(t.song)} by ${esc(t.artist)}, ${t.year}">
                <span class="jb-code">${['A1', 'A2', 'B1', 'B2'][k]}</span>
                <span class="jb-strip-paper"><span class="jb-song">${esc(t.song)}</span><span class="jb-artist">${esc(t.artist)}</span></span>
              </button>`,
            )
            .join('')}
        </div>
        <p class="jb-coin" data-coin>Press a selection</p>
      </div>
      <aside class="jb-side">
        <section class="jb-now" aria-live="polite">
          <p class="jb-label">Now playing</p>
          <div class="jb-video" data-video><p class="jb-video-empty">The record you pick plays here.</p></div>
          <p class="jb-note" data-note></p>
        </section>
        <section class="jb-race" data-race>
          <p class="jb-label">Record race · 3½ miles before the last chord</p>
          <p class="jb-race-q" data-race-q>Pick a record to set the clock.</p>
          <div class="jb-race-ctrl">
            <label class="jb-speed"><span>Your average speed</span><b data-mph>70 mph</b>
              <input type="range" min="30" max="120" step="1" value="70" data-speed disabled />
            </label>
            <button class="jb-go" type="button" data-race-go disabled>Race</button>
          </div>
          <div class="jb-bars" aria-hidden="true">
            <div class="jb-bar jb-bar--song"><span>Song</span><i data-bar-song></i></div>
            <div class="jb-bar jb-bar--you"><span>You</span><i data-bar-you></i></div>
          </div>
          <p class="jb-verdict" data-verdict></p>
        </section>
        <div class="jb-notes" data-notes></div>
      </aside>
    </div>`);
  stage.append(root);
  ctx.notes($('[data-notes]', root), 'jb-notes-list');

  // ---------------------------------------------------------------- three.js scene: the café's jukebox, the Tripo model at full detail
  // The machine is the point of the room, so it keeps all its 395,000 triangles and its 4K colour and relief maps
  // (meshopt-compressed by Tripo, 7 MB). To pay for it, the scene only draws when something moves:
  // the camera, a record, the lights of a playing machine. Idle, the GPU rests.
  const canvas = $('.jb-gl', root);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // the light and the machine never move: one shadow pass is enough
  renderer.shadowMap.needsUpdate = true;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.75;
  pm.dispose();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.02, 30);
  camera.position.set(0.35, 0.85, 3.7);
  const look = new THREE.Vector3(0, 0.62, 0);

  const warm = new THREE.SpotLight(0xffc27a, 34, 0, 0.6, 0.7, 2);
  warm.position.set(-1.2, 3.2, 2.2);
  warm.target.position.set(0, 0.7, 0);
  warm.castShadow = true;
  warm.shadow.mapSize.set(2048, 2048);
  warm.shadow.bias = -0.0004;
  const fill = new THREE.DirectionalLight(0xdfe6ff, 0.6);
  fill.position.set(2.5, 1.6, 2.5);
  // the coloured light the jukebox throws on the café floor
  const rim = new THREE.PointLight(0xff3b2a, 2.5, 4, 2);
  rim.position.set(0.8, 1.0, 0.45);
  const rim2 = new THREE.PointLight(0x3f7dff, 2, 4, 2);
  rim2.position.set(-0.8, 1.0, 0.45);
  scene.add(warm, warm.target, fill, rim, rim2, new THREE.HemisphereLight(0x8a6a50, 0x120c09, 0.35));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.5 }));
  floor.receiveShadow = true;
  scene.add(floor);

  // walk round the machine and lean in to read it, within a café's reach
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(look);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 0.55;
  controls.maxDistance = 4.4;
  controls.minPolarAngle = 0.55;
  controls.maxPolarAngle = 1.62;
  controls.minAzimuthAngle = -1.15;
  controls.maxAzimuthAngle = 1.15;
  controls.zoomSpeed = 0.8;
  controls.rotateSpeed = 0.6;
  controls.zoomToCursor = true; // lean in towards the detail under the pointer
  const reach = new THREE.Box3(new THREE.Vector3(-0.45, 0.15, -0.2), new THREE.Vector3(0.45, 1.45, 0.3));
  // leaning in also lowers the eye towards what the visitor is looking at
  let dirty = 2;
  const wake = () => (dirty = Math.max(dirty, 2));
  controls.addEventListener('change', () => {
    reach.clampPoint(controls.target, controls.target); // the eye may wander over the machine, never off it
    wake();
  });
  controls.addEventListener('start', () => $('[data-jb-how]', root).classList.add('is-gone'));

  const pct = $('[data-jb-pct]', root);
  const loading = $('[data-jb-load]', root);
  new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync('models/jukebox.glb', (e) => e.total && (pct.textContent = `${Math.round((e.loaded / e.total) * 100)}%`))
    .then((g) => {
      const machine = g.scene;
      const aniso = renderer.capabilities.getMaxAnisotropy();
      machine.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = o.receiveShadow = true;
        const m = o.material;
        for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap]) if (t) t.anisotropy = aniso;
        m.envMapIntensity = 1;
      });
      // stood on the floor, 1.55 m tall, centred, facing the visitor (Tripo models face +X)
      machine.rotation.y = -Math.PI / 2;
      machine.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(machine);
      const sz = box.getSize(new THREE.Vector3());
      const k = 1.55 / sz.y;
      machine.scale.setScalar(k);
      const c = box.getCenter(new THREE.Vector3());
      machine.position.set(-c.x * k, -box.min.y * k, -c.z * k);
      scene.add(machine);
      renderer.compile(scene, camera);
      renderer.shadowMap.needsUpdate = true;
      loading.classList.add('is-gone');
      wake();
    })
    .catch((err) => {
      console.error(err);
      loading.querySelector('span').textContent = 'The jukebox could not be brought in';
    });

  // the single in play is lifted out of the dome and held up to the light, turning at 45 rpm
  const DOME = new THREE.Vector3(0, 1.3, 0.1);
  const SHOW = new THREE.Vector3(-0.78, 0.9, 1.15);
  const records = tracks.map((tr, k) => {
    const holder = new THREE.Group();
    const disc = makeRecord(tr, k);
    disc.scale.setScalar(0.15);
    holder.add(disc);
    holder.rotation.set(Math.PI / 2 - 0.25, 0, -0.3); // face the visitor, tipped back a little
    holder.visible = false;
    scene.add(holder);
    return { holder, disc };
  });

  // ---------------------------------------------------------------- sizing and render on demand
  function size() {
    const r = canvas.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / Math.max(1, r.height);
    camera.updateProjectionMatrix();
    wake();
  }
  size();
  const ro = new ResizeObserver(size);
  ro.observe(canvas);
  b.add(() => {
    ro.disconnect();
    controls.dispose();
    scene.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      for (const t of Object.values(o.material)) t?.isTexture && t.dispose();
      o.material.dispose();
    });
    renderer.dispose();
  });

  const st = { playing: -1, spinning: 0, played: new Set(), busy: false };
  b.raf((dt, t) => {
    controls.update();
    const live = st.playing >= 0 || records.some((r) => gsap.isTweening(r.holder.position));
    if (!live && dirty <= 0) return;
    dirty--;
    if (st.playing >= 0) records[st.playing].disc.rotation.y -= st.spinning * dt * Math.PI * 1.5; // 45 rpm
    rim.intensity = 2.5 + (st.playing >= 0 ? Math.sin(t * 1.7) * 0.8 : 0);
    rim2.intensity = 2 + (st.playing >= 0 ? Math.cos(t * 1.3) * 0.7 : 0);
    renderer.render(scene, camera);
  });

  // ---------------------------------------------------------------- the mechanism
  async function play(k) {
    if (st.busy || k === st.playing) return;
    st.busy = true;
    go.disabled = true;
    raceTl?.kill();
    $$('[data-pick]', root).forEach((btn, i) => btn.classList.toggle('is-on', i === k));
    $('[data-coin]', root).textContent = `Selection ${['A1', 'A2', 'B1', 'B2'][k]}`;
    const d = reduce ? 0 : 1;
    if (st.playing >= 0) {
      const old = records[st.playing].holder;
      gsap.to(st, { spinning: 0, duration: 0.4 * d });
      await gsap
        .timeline()
        .to(old.position, { x: DOME.x, y: DOME.y, z: DOME.z, duration: 0.6 * d, ease: 'power2.in' })
        .to(old.scale, { x: 0.2, y: 0.2, z: 0.2, duration: 0.6 * d, ease: 'power2.in' }, 0);
      old.visible = false;
    }
    const { holder } = records[k];
    holder.position.copy(DOME);
    holder.scale.setScalar(0.2);
    holder.visible = true;
    await gsap
      .timeline()
      .to(holder.position, { x: SHOW.x, y: SHOW.y, z: SHOW.z, duration: 1.1 * d, ease: 'power3.out' })
      .to(holder.scale, { x: 1, y: 1, z: 1, duration: 1.1 * d, ease: 'power3.out' }, 0);
    gsap.to(st, { spinning: 1, duration: 0.6 * d });
    st.playing = k;
    st.busy = false;
    const tr = tracks[k];
    youtube($('[data-video]', root), tr.yt, { title: `${tr.song}, ${tr.artist} (${tr.year})` });
    $('[data-note]', root).innerHTML = `<b>${esc(tr.song)}</b> · ${esc(tr.artist)}, ${tr.year} · ${fmt(tr.secs)}<br>${esc(tr.note)}`;
    st.played.add(k);
    ctx.unlock(0);
    if (st.played.size >= 2) ctx.unlock(2);
    setRace(k);
  }
  $$('[data-pick]', root).forEach((btn) => b.on(btn, 'click', () => play(Number(btn.dataset.pick))));

  // ---------------------------------------------------------------- the record race
  const speed = $('[data-speed]', root);
  const go = $('[data-race-go]', root);
  const barSong = $('[data-bar-song]', root);
  const barYou = $('[data-bar-you]', root);
  function setRace(k) {
    const tr = tracks[k];
    const need = needed(tr.secs);
    $('[data-race-q]', root).innerHTML = `<b>${esc(tr.song)}</b> lasts <b>${fmt(tr.secs)}</b>. To cover 3½ miles before it ends you need to average <b class="jb-need">${Math.round(need)} mph</b>${need >= 95 ? ': the ton.' : '.'}`;
    speed.disabled = false;
    go.disabled = false;
    $('[data-verdict]', root).textContent = '';
    gsap.set([barSong, barYou], { scaleX: 0 });
  }
  b.on(speed, 'input', () => ($('[data-mph]', root).textContent = `${speed.value} mph`));
  let raceTl = null;
  b.on(go, 'click', () => {
    if (st.playing < 0) return;
    const tr = tracks[st.playing];
    const mph = Number(speed.value);
    const yours = (MILES / mph) * 3600; // seconds
    const longest = Math.max(yours, tr.secs);
    const D = reduce ? 0.01 : 4.5;
    raceTl?.kill();
    gsap.set([barSong, barYou], { scaleX: 0 });
    raceTl = gsap.timeline({
      onComplete: () => {
        const diff = Math.round(tr.secs - yours);
        $('[data-verdict]', root).textContent =
          diff >= 0
            ? `Back ${diff} seconds before the last chord, at ${mph} mph.${mph >= 100 ? ' You did the ton.' : ''}`
            : `The record ended ${-diff} seconds before you got back. Try ${Math.ceil(needed(tr.secs))} mph or more.`;
        ctx.unlock(1);
      },
    });
    raceTl.to(barSong, { scaleX: 1, duration: (tr.secs / longest) * D, ease: 'none' }, 0).to(barYou, { scaleX: 1, duration: (yours / longest) * D, ease: 'none' }, 0);
  });

  return () => {
    raceTl?.kill();
    ro.disconnect();
    renderer.dispose();
    scene.traverse((o) => {
      if (o.isMesh) {
        o.geometry.dispose();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
          m.map?.dispose();
          m.dispose();
        });
      }
    });
    pm.dispose();
  };
}
