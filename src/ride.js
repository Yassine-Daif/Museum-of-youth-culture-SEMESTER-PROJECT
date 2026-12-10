// The run as a board game: a 1960s road atlas lies on the table, the Triton is the playing piece.
// Each leg is framed once (no camera chasing), the visitor holds a key or the plate to ride it in a few seconds,
// and the stops are real buttons on the map. Mockups: design/mockups/m0-board.jpg and m0-stop.jpg.
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { mapStyle, ink } from './mapstyle.js';
import { Bike3D } from './bike3d.js';

const rad = (d) => (d * Math.PI) / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const damp = (cur, to, rate, dt) => cur + (to - cur) * (1 - Math.exp(-rate * dt));
export function dist([x1, y1], [x2, y2]) {
  const kx = 111320 * Math.cos(rad((y1 + y2) / 2));
  return Math.hypot((x2 - x1) * kx, (y2 - y1) * 110540);
}
export function bearing([x1, y1], [x2, y2]) {
  const kx = Math.cos(rad((y1 + y2) / 2));
  return (Math.atan2((x2 - x1) * kx, y2 - y1) * 180) / Math.PI;
}
const turn = (from, to) => ((((to - from) % 360) + 540) % 360) - 180;

function prepare(coords) {
  const cum = [0];
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + dist(coords[i - 1], coords[i]));
  return { coords, cum, len: cum[cum.length - 1] };
}
function along(path, d) {
  const { coords, cum } = path;
  d = clamp(d, 0, path.len);
  let lo = 1;
  let hi = cum.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] < d) lo = mid + 1;
    else hi = mid;
  }
  const t = (d - cum[lo - 1]) / (cum[lo] - cum[lo - 1] || 1);
  const [x1, y1] = coords[lo - 1];
  const [x2, y2] = coords[lo];
  return { pt: [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t], i: lo };
}
const line = (coords) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } });
const lines = (list) => ({ type: 'FeatureCollection', features: list.filter((c) => c.length > 1).map(line) });

// the route's box with a margin of countryside: as far as the atlas lets itself be slid
function bounds(legs) {
  let [w, s, e, n] = [180, 90, -180, -90];
  for (const l of legs) for (const [x, y] of l.coords) [w, s, e, n] = [Math.min(w, x), Math.min(s, y), Math.max(e, x), Math.max(n, y)];
  return [[w - 0.35, s - 0.25], [e + 0.35, n + 0.25]];
}

const PITCH = 42; // the atlas seen from a chair at the table
const TOKEN = 24; // camera distance in bike lengths: fixes the size of the playing piece on screen
const PIECE_TILT = 22; // the piece is seen a little lower than the page, so it reads as a motorcycle, not a roof
const GEARS = [24, 44, 66, 120];

export class Ride {
  constructor({ mapEl, canvas, stops, legs }) {
    this.stops = stops;
    this.legs = legs.map((l) => ({ ...l, path: prepare(l.coords) }));
    this.done = 0;
    const s0 = stops[0].sv;
    this.map = new maplibregl.Map({
      container: mapEl,
      style: mapStyle,
      center: [s0.lng, s0.lat],
      zoom: 12,
      pitch: PITCH,
      // the visitor may slide the atlas and zoom it, but never tilt it, spin it or lose the route
      minZoom: 8.6,
      maxZoom: 14.5,
      maxBounds: bounds(this.legs),
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      keyboard: false,
      boxZoom: false,
      attributionControl: false,
      fadeDuration: 0,
    });
    this.map.touchZoomRotate.disableRotation();
    this.bike = new Bike3D(canvas);
    this.bike.darkness = 0;
    // a playing piece under a desk lamp: no headlamp halo on the paper
    const piece = this.bike.load('models/rider.glb').then(() => this.bike.glow && (this.bike.glow.visible = false));
    this.ready = Promise.all([new Promise((ok) => this.map.on('load', ok)).then(() => this.#layers()), piece]);
    this.st = { pt: [s0.lng, s0.lat], heading: 0, turn: 0, mph: 0, rpm: 0, gear: 1, kick: 0, lamp: 0.12 };
    this.ctl = { throttle: false, auto: false, skip: false };
    this.live = false;
    this.step = null;
    this.map.on('move', () => this.#draw());
    this.resize();
  }

  #layers() {
    const m = this.map;
    m.addSource('all', { type: 'geojson', data: lines(this.legs.map((l) => l.coords)) });
    m.addSource('done', { type: 'geojson', data: lines([]) });
    const round = { 'line-cap': 'round', 'line-join': 'round' };
    // the plan in pencil, the ridden road in red ink
    m.addLayer({ id: 'run-plan', type: 'line', source: 'all', layout: round, paint: { 'line-color': ink, 'line-opacity': 0.85, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 2.6, 14, 4.5], 'line-dasharray': [1.2, 1.4] } });
    m.addLayer({ id: 'run-ink', type: 'line', source: 'done', layout: round, paint: { 'line-color': '#a3161c', 'line-opacity': 0.92, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 3.5, 14, 7] } });
  }

  // HTML markers that follow the map: the stop buttons, and the fingerpost at the current stop
  marker(el, lngLat, anchor = 'center', offset = [0, 0]) {
    return new maplibregl.Marker({ element: el, anchor, offset }).setLngLat(lngLat).addTo(this.map);
  }

  resize() {
    const el = this.map.getContainer();
    this.view = { w: el.clientWidth, h: el.clientHeight };
    this.map.resize();
    this.bike.resize(this.view.w, this.view.h, this.view.h / 2);
    this.#draw();
  }

  // Frame some legs (or one stop) once, with room left for the panels: padding = { top, right, bottom, left }
  frame(legIdx, padding, { duration = 1200, at = null } = {}) {
    const pts = legIdx.flatMap((k) => this.legs[k]?.coords ?? []);
    if (at) pts.push(at);
    if (!pts.length) return Promise.resolve();
    const b = pts.reduce((bb, p) => bb.extend(p), new maplibregl.LngLatBounds(pts[0], pts[0]));
    const cam = this.map.cameraForBounds(b, { padding, maxZoom: 13.2 });
    if (!cam) return Promise.resolve();
    // a tilted page shows more road at the top, so pull back a touch and keep the bounds clear of the edges
    const opts = { center: cam.center, zoom: cam.zoom - 0.25, pitch: PITCH, bearing: 0, duration, essential: true };
    if (!duration) {
      this.map.jumpTo(opts);
      return Promise.resolve();
    }
    return new Promise((ok) => {
      this.map.once('moveend', ok);
      this.map.easeTo(opts);
    });
  }

  // ---------------------------------------------------------------- loop
  start() {
    if (this.live) return;
    this.live = true;
    this.last = performance.now();
    const frame = (now) => {
      if (!this.live) return;
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.step?.(dt);
      this.bike.update(dt, this.st);
      this.#draw();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  stop() {
    this.live = false;
  }
  #draw() {
    if (!this.bike?.loaded || !this.view) return;
    const { x, y } = this.map.project(this.st.pt);
    const fov = this.map.transform?.fovInRadians ?? rad(this.map.transform?.fov ?? 36.87);
    this.bike.setCamera({ bearing: this.map.getBearing(), pitch: this.map.getPitch() + PIECE_TILT, dist: TOKEN, fov, cx: x, cy: y });
    this.bike.render();
  }

  #paintDone(upto, partial) {
    const list = this.legs.slice(0, upto).map((l) => l.coords);
    if (partial) list.push(partial);
    this.map.getSource('done')?.setData(lines(list));
  }
  markRidden(n) {
    this.done = Math.max(this.done, n);
    this.#paintDone(this.done);
  }

  // ---------------------------------------------------------------- parked at stop i, facing the next road
  park(i) {
    const st = this.st;
    const leg = this.legs[Math.min(i, this.legs.length - 1)];
    if (i < this.legs.length) {
      st.pt = leg.coords[0];
      st.heading = bearing(leg.coords[0], along(leg.path, 400).pt);
    } else {
      st.pt = leg.coords[leg.coords.length - 1];
    }
    st.mph = 0;
    st.turn = 0;
    this.step = (dt) => {
      st.rpm = st.rpm > 100 ? damp(st.rpm, 950 + Math.sin(performance.now() / 90) * 40, 3, dt) : 0;
    };
    this.#draw();
  }

  // kick-start: lever down and back, engine catches
  async kick() {
    const st = this.st;
    for (const [to, ms] of [[1, 140], [0, 220], [1, 130], [0, 260]]) {
      const from = st.kick;
      const t0 = performance.now();
      await new Promise((ok) => {
        const f = (now) => {
          const k = Math.min(1, (now - t0) / ms);
          st.kick = from + (to - from) * k * k;
          k < 1 ? requestAnimationFrame(f) : ok();
        };
        requestAnimationFrame(f);
      });
    }
    st.rpm = 2600;
  }

  // ---------------------------------------------------------------- one leg: hold to ride, let go to coast
  // A leg takes `secs` seconds at full throttle, whatever its length on the map. opts.peak = top mph on this leg.
  // onTick({ p, mph, rpm, gear, shifted, ton, moving })
  ride(i, { peak = 80, secs } = {}, onTick) {
    const path = this.legs[i].path;
    const st = this.st;
    const ctl = this.ctl;
    const T = secs ?? clamp(5 + path.len / 9000, 6, 11);
    let v = 0; // 0..1 of full throttle speed
    let s = 0;
    let lastPaint = 0;
    let hitTon = false;
    ctl.skip = false;
    st.pt = path.coords[0];
    st.mph = 0;
    st.gear = 1;
    return new Promise((done) => {
      this.step = (dt) => {
        const prevGear = st.gear;
        const on = ctl.throttle || ctl.auto;
        const left = (path.len - s) / path.len;
        if (ctl.skip) s = path.len;
        // full throttle builds speed in about a second; off the throttle the bike coasts to a stop
        v = on ? Math.min(1, v + dt * 1.1) : Math.max(0, v - dt * 1.6);
        // roll gently into the last stretch so the stop never feels like a wall
        const brake = clamp(left / 0.08, 0.25, 1);
        s = Math.min(path.len, s + (v * brake * path.len * dt) / T);
        st.mph = v * brake * peak;
        const { pt, i: idx } = along(path, s);
        st.pt = pt;
        const look = along(path, s + path.len * 0.02 + 60).pt;
        const target = s >= path.len - 1 ? st.heading : bearing(pt, look);
        const prev = st.heading;
        st.heading = (st.heading + turn(st.heading, target) * (1 - Math.exp(-5 * dt)) + 360) % 360;
        st.turn = turn(prev, st.heading) / Math.max(dt, 1e-3);
        st.gear = Math.max(1, GEARS.findIndex((g) => st.mph < g) + 1 || 4);
        const lo = st.gear === 1 ? 0 : GEARS[st.gear - 2] - 4;
        const hi = GEARS[st.gear - 1];
        st.rpm = 1100 + clamp((st.mph - lo) / (hi - lo), 0, 1) * 5000 + (on ? 400 : 0);
        const ton = st.mph >= 99.5 && !hitTon;
        if (ton) hitTon = true;
        const now = performance.now();
        if (now - lastPaint > 80 || s >= path.len) {
          lastPaint = now;
          this.#paintDone(i, [...path.coords.slice(0, idx), pt]);
        }
        onTick?.({ p: s / path.len, mph: st.mph, rpm: st.rpm, gear: st.gear, shifted: st.gear - prevGear, ton, moving: v > 0.02 });
        if (s >= path.len) {
          this.markRidden(i + 1);
          this.park(i + 1);
          done();
        }
      };
    });
  }

  // jump between stops that are not neighbours: the piece slides along the real roads on the atlas
  travel(from, to, ms = 2200) {
    const st = this.st;
    const fwd = to > from;
    let coords = [];
    for (let k = Math.min(from, to); k < Math.max(from, to); k++) coords = coords.concat(this.legs[k].coords);
    if (!fwd) coords.reverse();
    const path = prepare(coords);
    const t0 = performance.now();
    return new Promise((ok) => {
      this.step = (dt) => {
        const k = ms ? Math.min(1, (performance.now() - t0) / ms) : 1;
        const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        const s = e * path.len;
        st.pt = along(path, s).pt;
        const target = bearing(st.pt, along(path, s + path.len * 0.03).pt);
        st.heading = (st.heading + turn(st.heading, target) * (1 - Math.exp(-6 * dt)) + 360) % 360;
        st.mph = 70 * Math.sin(Math.PI * k);
        st.rpm = 2000 + st.mph * 50;
        if (fwd) this.#paintDone(Math.max(this.done, from), coords.slice(0, Math.max(2, along(path, s).i)).concat([st.pt]));
        if (k >= 1) {
          if (fwd) this.markRidden(to);
          this.park(to);
          ok();
        }
      };
    });
  }
}
