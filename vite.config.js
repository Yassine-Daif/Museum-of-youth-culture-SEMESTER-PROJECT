import { defineConfig } from 'vite';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const CONFIG = fileURLToPath(new URL('./src/audio-config.json', import.meta.url));
const num = (v, lo, hi) => Math.min(hi, Math.max(lo, Number(v) || 0));
const KINDS = ['hover', 'press', 'paper', 'pin', 'open', 'close', 'arrive'];
const BUSES = ['engine', 'wind', 'radio', 'lounge', 'ui', 'voice', 'fx'];

// The sound lab (lab.html) saves its settings here, in dev only: the file is rebuilt key by key from what
// the lab sends, so nothing but levels, sample paths and voice ids can reach it.
function soundLab() {
  return {
    name: 'sound-lab',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__lab/save', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          return res.end();
        }
        let body = '';
        req.on('data', (c) => (body += c).length > 20000 && req.destroy());
        req.on('end', () => {
          try {
            const j = JSON.parse(body);
            // a full set of settings or nothing: a partial post must never blank the file
            const full =
              typeof j.master === 'number' &&
              BUSES.every((k) => typeof j.bus?.[k] === 'number') &&
              typeof j.video === 'number' &&
              KINDS.every((k) => typeof j.ui?.[k]?.gain === 'number') &&
              typeof j.voice?.witness === 'string' &&
              typeof j.voice?.interviewer === 'string';
            if (!full) throw new Error('incomplete settings');
            const path = (f) => (typeof f === 'string' && /^audio\/ui\/[\w-]+\.mp3$/.test(f) ? f : '');
            const id = (v) => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : '');
            const out = {
              master: num(j.master, 0, 1),
              bus: Object.fromEntries(BUSES.map((k) => [k, num(j.bus?.[k], 0, 2)])),
              video: Math.round(num(j.video, 0, 100)),
              ui: Object.fromEntries(KINDS.map((k) => [k, { file: path(j.ui?.[k]?.file), gain: num(j.ui?.[k]?.gain, 0, 2) }])),
              voice: { witness: id(j.voice?.witness), interviewer: id(j.voice?.interviewer), tape: Boolean(j.voice?.tape) },
            };
            writeFileSync(CONFIG, JSON.stringify(out, null, 2) + '\n');
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: true }));
          } catch (err) {
            res.statusCode = 400;
            res.end(String(err.message));
          }
        });
      });
    },
  };
}

// Relative base so the build works from any sub-folder (VPS, GitHub Pages).
export default defineConfig({
  base: './',
  server: { port: 5199 },
  plugins: [soundLab()],
});
