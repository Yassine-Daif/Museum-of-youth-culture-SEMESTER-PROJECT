// The Triton in three.js, drawn over the MapLibre map.
// The camera copies the map's pitch, bearing, field of view and padded centre, so the bike stands on the road;
// ride.js sizes it from the map scale. A sodium street-lamp casts a real shadow on the road, the tyres press dark
// contact patches into it and the machine shivers with the road surface. The night is a shader on the ground plane:
// dark paper everywhere except the headlamp beam, a halo round the machine and the red of the tail lamp.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const damp = (cur, to, rate, dt) => cur + (to - cur) * (1 - Math.exp(-rate * dt));

// additive light that never touches the canvas alpha: the glow is added on top of the map below
const ADD = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

function radial(size, stops) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([at, col]) => grd.addColorStop(at, col));
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The ground reaches the horizon, but a few huge triangles interpolate positions badly near the bike
// (a visible seam). A polar grid whose rings grow geometrically keeps small triangles where the light is.
function groundDisc(rings = 34, seg = 72) {
  const pos = [0, 0, 0];
  const idx = [];
  for (let i = 1; i <= rings; i++) {
    const r = 0.18 * Math.pow(1.62, i - 1);
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
    }
  }
  const at = (i, j) => 1 + (i - 1) * seg + (j % seg);
  for (let j = 0; j < seg; j++) idx.push(0, at(1, j + 1), at(1, j));
  for (let i = 1; i < rings; i++) {
    for (let j = 0; j < seg; j++) {
      const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j), d = at(i + 1, j + 1);
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

// Default back patch: a painted "ton" roundel. The jacket room replaces it with the visitor's own design.
export function drawPatch(ctx, size = 512) {
  const r = size / 2;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#efe6cf';
  ctx.beginPath(); ctx.arc(r, r, r * 0.98, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b3241c';
  ctx.beginPath(); ctx.arc(r, r, r * 0.9, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#efe6cf'; ctx.lineWidth = size * 0.012; ctx.setLineDash([size * 0.02, size * 0.014]);
  ctx.beginPath(); ctx.arc(r, r, r * 0.84, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#efe6cf';
  ctx.font = `${size * 0.34}px "League Gothic", Impact, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('100', r, r * 1.02);
  ctx.font = `${size * 0.085}px "Barlow Condensed", sans-serif`;
  const ring = (text, start, radius, dir) => {
    const step = (dir * 0.155) / (size / 512) * (512 / size);
    [...text].forEach((ch, i) => {
      const a = start + i * step;
      ctx.save(); ctx.translate(r + Math.cos(a) * radius, r + Math.sin(a) * radius); ctx.rotate(a + (dir > 0 ? Math.PI / 2 : -Math.PI / 2)); ctx.fillText(ch, 0, 0); ctx.restore();
    });
  };
  ring('THE TON', -Math.PI / 2 - 0.155 * 3, r * 0.66, 1);
  ring('MPH', Math.PI / 2 + 0.155, r * 0.66, -1);
}

export class Bike3D {
  constructor(canvas) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.toneMapping = THREE.AgXToneMapping;
    r.toneMappingExposure = 1.15;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.setClearColor(0x000000, 0);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36.87, 1, 0.05, 600000);
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.5;
    const moon = new THREE.DirectionalLight(0xa9bbff, 1.1);
    moon.position.set(-3, 9, -4);
    const sodium = new THREE.DirectionalLight(0xffa04a, 2.6);
    sodium.position.set(-4.2, 5.2, 3.4);
    sodium.castShadow = true;
    const sc = sodium.shadow.camera;
    sc.left = -2.6; sc.right = 2.6; sc.top = 2.6; sc.bottom = -2.6; sc.near = 0.5; sc.far = 16;
    sodium.shadow.mapSize.set(1024, 1024);
    sodium.shadow.bias = -0.0006;
    sodium.shadow.normalBias = 0.02;
    sodium.shadow.radius = 3; // soft edge (PCF)
    this.scene.add(moon, sodium, new THREE.HemisphereLight(0x5d6d90, 0x1d140b, 0.5));

    this.rig = new THREE.Group();
    this.lean = new THREE.Group();
    this.rig.add(this.lean);
    this.scene.add(this.rig);
    this.#ground();

    this.patchCanvas = document.createElement('canvas');
    this.patchCanvas.width = this.patchCanvas.height = 512;
    this.patchTex = new THREE.CanvasTexture(this.patchCanvas);
    this.patchTex.colorSpace = THREE.SRGBColorSpace;
    this.patchTex.flipY = false;

    this.s = { heading: 0, lean: 0, steer: 0, wheel: 0, mph: 0, rpm: 900, kick: 0, time: 0, lamp: 1 };
    this.qSteer = new THREE.Quaternion();
    this.yAxis = new THREE.Vector3(0, 1, 0);
    this.view = { w: 1, h: 1, cy: 0.5 };
  }

  #ground() {
    const uniforms = { uFwd: { value: new THREE.Vector2(1, 0) }, uDark: { value: 0.8 }, uLamp: { value: 1 }, uTime: { value: 0 } };
    const vert = /* glsl */ `varying vec2 vP; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`;
    const beam = /* glsl */ `
      uniform vec2 uFwd; uniform float uLamp; varying vec2 vP;
      float lightAt(){
        vec2 f = normalize(uFwd); vec2 r = vec2(-f.y, f.x);
        float a = dot(vP, f), s = dot(vP, r);
        float cone = smoothstep(0.2, 2.2, a) * (1.0 - smoothstep(0.55, 1.0, abs(s) / (0.7 + a * 0.36))) * exp(-a / 22.0);
        float halo = exp(-dot(vP, vP) / 5.0);
        return clamp(cone * 1.25 * uLamp + halo * 0.6, 0.0, 1.0);
      }
      float tailAt(){
        vec2 f = normalize(uFwd); vec2 r = vec2(-f.y, f.x);
        float a = dot(vP, f) + 1.1, s = dot(vP, r);
        return exp(-(a * a / 0.9 + s * s / 0.5));
      }`;
    const dark = new THREE.Mesh(
      groundDisc(),
      new THREE.ShaderMaterial({
        uniforms, transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide,
        vertexShader: vert,
        fragmentShader: `uniform float uDark; ${beam}
          void main(){ float l = lightAt(); float d = length(vP);
            float a = uDark * (1.0 - l) * (0.92 + 0.08 * smoothstep(40.0, 400.0, d));
            gl_FragColor = vec4(vec3(0.015, 0.02, 0.04) * a, a); }`,
      }),
    );
    const glow = new THREE.Mesh(
      dark.geometry,
      new THREE.ShaderMaterial({
        uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...ADD,
        vertexShader: vert,
        fragmentShader: `${beam}
          void main(){ vec3 c = vec3(1.0, 0.78, 0.45) * lightAt() * 0.13 + vec3(0.9, 0.05, 0.02) * tailAt() * 0.16;
            gl_FragColor = vec4(c, 0.0); }`,
      }),
    );
    dark.renderOrder = -3;
    glow.renderOrder = -2;
    // grounding, from soft to hard: an ambient-occlusion pool under the machine, the lamp's cast shadow
    // (shadow map on an invisible receiver) and two tight contact patches where the tyres meet the tarmac
    const blob = radial(128, [[0, 'rgba(0,0,0,0.85)'], [0.55, 'rgba(0,0,0,0.35)'], [1, 'rgba(0,0,0,0)']]);
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(2.7, 0.95).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, opacity: 0.7 }),
    );
    pool.position.y = 0.002;
    pool.renderOrder = -1;
    const cast = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2),
      new THREE.ShadowMaterial({ color: 0x07060a, opacity: 0.62, depthWrite: false }),
    );
    cast.receiveShadow = true;
    cast.position.y = 0.003;
    cast.renderOrder = -1;
    this.rig.add(pool);
    this.scene.add(cast);
    for (const x of [-0.71, 0.71]) {
      const tyre = new THREE.Mesh(
        new THREE.PlaneGeometry(0.42, 0.2).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, opacity: 0.95 }),
      );
      tyre.position.set(x, 0.004, 0);
      tyre.renderOrder = -1;
      this.lean.add(tyre);
    }
    this.scene.add(dark, glow);
    this.groundU = uniforms;
    this.darkMat = dark.material;
  }

  async load(url) {
    const draco = new DRACOLoader().setDecoderPath('draco/').preload();
    const gltf = await new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
    draco.dispose();
    // rider.glb: the rider and his Triton generated with Tripo AI, front along +X, centred, wheels split out by
    // tools/blender/rider_parts.py so they can turn
    const m = (this.model = gltf.scene);
    this.parts = {};
    m.traverse((o) => {
      if (o.name) this.parts[o.name] = o;
      if (o.isMesh) o.castShadow = true;
    });
    // anchors measured on a side view of the model: headlamp lens, tail lamp, the middle of the rider's back
    const at = (name, x, y) => {
      const o = new THREE.Object3D();
      o.name = name;
      o.position.set(x, y, 0);
      m.add(o);
      return (this.parts[name] = o);
    };
    at('headlamp', 0.74, 0.85);
    at('tail_lamp', -0.84, 0.78);
    // the visitor's back patch (room 3) on the jacket, the back leaning forward about 26 degrees
    const a = 26 * DEG;
    const up = new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
    const nrm = new THREE.Vector3(-Math.sin(a), Math.cos(a), 0);
    const geo = new THREE.PlaneGeometry(0.15, 0.15);
    const uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - uv.getY(k)); // the canvas texture is not flipped
    const patch = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: this.patchTex, roughness: 0.85, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }));
    patch.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), up, nrm));
    patch.position.set(-0.164, 1.132, 0).addScaledVector(nrm, 0.012);
    patch.name = 'back_patch';
    m.add(patch);
    drawPatch(this.patchCanvas.getContext('2d'));
    this.patchTex.needsUpdate = true;
    this.lean.add(m);

    // headlamp: soft sprite on the lens + a faint shaft of light in the night air
    const lamp = this.parts.headlamp;
    if (lamp) {
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial(128, [[0, 'rgba(255,240,205,1)'], [0.18, 'rgba(255,214,150,0.55)'], [1, 'rgba(255,190,110,0)']]), ...ADD, depthWrite: false }));
      glow.material.premultipliedAlpha = true;
      glow.scale.setScalar(0.75);
      glow.position.set(0.03, 0, 0);
      lamp.add(glow);
      const shaft = new THREE.Mesh(
        new THREE.ConeGeometry(1.6, 7, 40, 1, true).translate(0, -3.5, 0).rotateZ(Math.PI / 2),
        new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, ...ADD, side: THREE.DoubleSide,
          uniforms: { uLamp: this.groundU.uLamp },
          vertexShader: 'varying float vX; void main(){ vX = position.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
          fragmentShader: 'uniform float uLamp; varying float vX; void main(){ float a = smoothstep(7.0, 0.0, vX) * smoothstep(0.0, 0.35, vX) * 0.09 * uLamp; gl_FragColor = vec4(vec3(1.0, 0.82, 0.55) * a, 0.0); }',
        }),
      );
      shaft.rotation.z = -0.1;
      lamp.add(shaft);
      this.glow = glow;
    }
    const tail = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial(64, [[0, 'rgba(255,60,40,1)'], [0.3, 'rgba(255,20,10,0.4)'], [1, 'rgba(255,0,0,0)']]), ...ADD, depthWrite: false }));
    tail.material.premultipliedAlpha = true;
    tail.scale.setScalar(0.17);
    this.parts.tail_lamp.add(tail);
    this.loaded = true;
    return this;
  }

  setPatch(source) {
    const g = this.patchCanvas.getContext('2d');
    g.clearRect(0, 0, 512, 512);
    g.drawImage(source, 0, 0, 512, 512);
    this.patchTex.needsUpdate = true;
  }

  resize(w, h, cy) {
    this.renderer.setSize(w, h, false);
    this.view = { w, h, cy };
  }

  // bearing & pitch in degrees (map convention), dist = camera distance in bike units, fov = map vertical fov (radians)
  // cx, cy = where the bike stands on screen (CSS px); the camera still looks straight at it, through an off-centre window
  setCamera({ bearing, pitch, dist, fov, cx = this.view.w / 2, cy = this.view.cy }) {
    const cam = this.camera;
    const { w, h } = this.view;
    const b = bearing * DEG;
    const p = clamp(pitch, 0, 85) * DEG;
    const f = new THREE.Vector3(Math.sin(b), 0, -Math.cos(b));
    cam.position.copy(f).multiplyScalar(-dist * Math.sin(p)).setY(dist * Math.cos(p));
    cam.up.copy(f).multiplyScalar(Math.cos(p)).setY(Math.sin(p));
    cam.lookAt(0, 0, 0);
    const focal = (0.5 * h) / Math.tan(fov / 2);
    const W = 2 * Math.max(cx, w - cx, 1);
    const H = 2 * Math.max(cy, h - cy, 1);
    cam.fov = (2 * Math.atan(H / 2 / focal)) / DEG;
    cam.aspect = W / H;
    cam.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, w, h);
    cam.updateProjectionMatrix();
  }

  // heading in degrees (map bearing of the road), turn = deg/s, mph, rpm
  update(dt, { heading, turn = 0, mph = 0, rpm = 900, lamp = 1, kick = 0 }) {
    const s = this.s;
    s.time += dt;
    s.heading = heading;
    this.rig.rotation.y = (90 - heading) * DEG;
    s.lean = damp(s.lean, clamp(turn * mph * 0.00042, -0.5, 0.5), 5, dt);
    this.lean.rotation.x = s.lean;
    s.steer = damp(s.steer, clamp(-turn * 0.006, -0.3, 0.3), 6, dt);
    const P = this.parts || {};
    if (P.front_end) {
      // steer about the fork's own axis: rest (rake) rotation, then a turn about local Y
      this.frontRest ??= P.front_end.quaternion.clone();
      P.front_end.quaternion.copy(this.frontRest).multiply(this.qSteer.setFromAxisAngle(this.yAxis, s.steer));
    }
    s.wheel += Math.min(mph * 0.55, 40) * dt;
    if (P.wheel_front) P.wheel_front.rotation.z = -s.wheel;
    if (P.wheel_rear) P.wheel_rear.rotation.z = -s.wheel;
    if (P.kickstart) P.kickstart.rotation.z = -kick * 1.1;
    // a little life: the engine shakes the machine at a standstill, the road surface works the suspension when moving
    const t = s.time;
    const road = clamp(mph / 90, 0, 1.2);
    const idle = mph < 2 && rpm > 300 ? 1 : 0;
    this.lean.position.y = idle * Math.sin(t * 70) * 0.0025 + road * (Math.sin(t * 23.1) * 0.6 + Math.sin(t * 37.7) * 0.4) * 0.006;
    this.lean.rotation.z = road * (Math.sin(t * 17.3) + Math.sin(t * 29.9 + 1.3) * 0.5) * 0.0035;
    s.lamp = damp(s.lamp, lamp, 4, dt);
    this.groundU.uLamp.value = s.lamp;
    this.groundU.uFwd.value.set(Math.sin(heading * DEG), -Math.cos(heading * DEG));
    if (this.glow) this.glow.material.opacity = 0.35 + s.lamp * 0.65;
  }

  set darkness(v) {
    this.groundU.uDark.value = v;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
