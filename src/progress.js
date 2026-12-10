// What the visitor carries from room to room: badges earned, the jacket they finished, the run itself.
// Kept in memory only: nothing is stored or sent anywhere.

export const progress = {
  badges: new Set(), // room ids
  jacket: null, // { items: [...] } set by the jacket room
  jacketCanvas: null, // back panel, drawn by the jacket room
  ride: { miles: 0, top: 0, ton: false },
};

const F = {
  display: '"League Gothic", Impact, sans-serif',
  sign: '"Barlow Condensed", "Arial Narrow", sans-serif',
  serif: '"Libre Caslon Text", Georgia, serif',
  type: '"Courier Prime", "Courier New", monospace',
};

// ---------------------------------------------------------------- painters (canvas 2D, so badges can be sewn onto the 3D jacket)
function arcText(g, text, cx, cy, r, mid, { size, font = F.sign, weight = 700, color, spread = 0.13, inside = false }) {
  g.save();
  g.font = `${weight} ${size}px ${font}`;
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const chars = [...text];
  const step = spread;
  const start = mid - (step * (chars.length - 1)) / 2 * (inside ? -1 : 1);
  chars.forEach((ch, i) => {
    const a = start + i * step * (inside ? -1 : 1);
    g.save();
    g.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    g.rotate(a + (inside ? -Math.PI / 2 : Math.PI / 2));
    g.fillText(ch, 0, 0);
    g.restore();
  });
  g.restore();
}

function stitch(g, path, color = 'rgba(255,255,255,0.55)', w = 2) {
  g.save();
  g.setLineDash([w * 2.2, w * 1.6]);
  g.lineWidth = w;
  g.strokeStyle = color;
  path();
  g.stroke();
  g.restore();
}

// a round badge: rim, ring with lettering, field with a big word
function roundel(g, s, { rim, ring, ringText, field, big, bigColor, small, smallColor, bottom, ringInk }) {
  const r = s / 2;
  g.fillStyle = rim;
  g.beginPath(); g.arc(r, r, r * 0.98, 0, Math.PI * 2); g.fill();
  g.fillStyle = ring;
  g.beginPath(); g.arc(r, r, r * 0.9, 0, Math.PI * 2); g.fill();
  g.fillStyle = field;
  g.beginPath(); g.arc(r, r, r * 0.62, 0, Math.PI * 2); g.fill();
  if (ringText) arcText(g, ringText, r, r, r * 0.76, -Math.PI / 2, { size: s * 0.1, color: ringInk, spread: 0.2 });
  if (bottom) arcText(g, bottom, r, r, r * 0.76, Math.PI / 2, { size: s * 0.085, color: ringInk, spread: 0.19, inside: true });
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = bigColor;
  g.font = `400 ${s * 0.34}px ${F.display}`;
  g.fillText(big, r, r + (small ? -s * 0.04 : s * 0.01));
  if (small) {
    g.fillStyle = smallColor || bigColor;
    g.font = `700 ${s * 0.075}px ${F.sign}`;
    g.fillText(small, r, r + s * 0.17);
  }
  stitch(g, () => { g.beginPath(); g.arc(r, r, r * 0.94, 0, Math.PI * 2); }, 'rgba(0,0,0,0.35)', s * 0.008);
}

function shield(g, s, { fill, edge, top, big, ink }) {
  const w = s, h = s;
  const path = () => {
    g.beginPath();
    g.moveTo(w * 0.12, h * 0.08);
    g.lineTo(w * 0.88, h * 0.08);
    g.lineTo(w * 0.88, h * 0.5);
    g.quadraticCurveTo(w * 0.86, h * 0.82, w * 0.5, h * 0.95);
    g.quadraticCurveTo(w * 0.14, h * 0.82, w * 0.12, h * 0.5);
    g.closePath();
  };
  g.fillStyle = edge; path(); g.fill();
  g.save(); g.translate(w * 0.5, h * 0.5); g.scale(0.88, 0.88); g.translate(-w * 0.5, -h * 0.5); g.fillStyle = fill; path(); g.fill(); g.restore();
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 ${s * 0.09}px ${F.sign}`;
  g.fillText(top, w * 0.5, h * 0.24);
  g.font = `400 ${s * 0.3}px ${F.display}`;
  g.fillText(big, w * 0.5, h * 0.52);
  stitch(g, () => { g.save(); g.translate(w * 0.5, h * 0.5); g.scale(0.82, 0.82); g.translate(-w * 0.5, -h * 0.5); path(); g.restore(); }, 'rgba(255,255,255,0.4)', s * 0.008);
}

function tab(g, s, { fill, ink, lines, edge }) {
  const h = s * 0.46;
  const y = (s - h) / 2;
  g.fillStyle = edge;
  g.beginPath(); g.roundRect(s * 0.02, y, s * 0.96, h, s * 0.06); g.fill();
  g.fillStyle = fill;
  g.beginPath(); g.roundRect(s * 0.06, y + s * 0.04, s * 0.88, h - s * 0.08, s * 0.04); g.fill();
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (lines.length === 1) {
    g.font = `400 ${s * 0.22}px ${F.display}`;
    g.fillText(lines[0], s / 2, s / 2 + s * 0.01);
  } else {
    g.font = `700 ${s * 0.07}px ${F.sign}`;
    g.fillText(lines[0], s / 2, y + h * 0.27);
    g.font = `400 ${s * 0.19}px ${F.display}`;
    g.fillText(lines[1], s / 2, y + h * 0.64);
  }
  stitch(g, () => { g.beginPath(); g.roundRect(s * 0.09, y + s * 0.07, s * 0.82, h - s * 0.14, s * 0.03); }, 'rgba(0,0,0,0.3)', s * 0.007);
}

// ---------------------------------------------------------------- the eight room badges + the jacket room's stock
export const BADGES = {
  cafe: { name: 'All-nighter', kind: 'place', from: 'Room 1 · The Café', draw: (g, s) => roundel(g, s, { rim: '#111', ring: '#c8201e', ringText: 'ALL NIGHT', bottom: 'N.W.10', ringInk: '#f3eddc', field: '#f3eddc', big: 'ACE', bigColor: '#111', small: 'CAFE · A406' }) },
  jukebox: {
    name: 'Record race', kind: 'music', from: 'Room 2 · The Jukebox',
    draw: (g, s) => {
      const r = s / 2;
      g.fillStyle = '#0d0d0d'; g.beginPath(); g.arc(r, r, r * 0.97, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 1;
      for (let k = 0.42; k < 0.95; k += 0.035) { g.beginPath(); g.arc(r, r, r * k, 0, Math.PI * 2); g.stroke(); }
      g.fillStyle = '#d9a23a'; g.beginPath(); g.arc(r, r, r * 0.38, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.arc(r, r, r * 0.06, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2a1a08'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `400 ${s * 0.15}px ${F.display}`; g.fillText('45', r, r - s * 0.085);
      g.font = `700 ${s * 0.05}px ${F.sign}`; g.fillText('RECORD RACE', r, r + s * 0.09);
    },
  },
  jacket: { name: 'Hand-finished', kind: 'maker', from: 'Room 3 · The Jacket', draw: (g, s) => shield(g, s, { edge: '#9b9fa6', fill: '#141414', top: 'GT. PORTLAND ST.', big: 'W.1', ink: '#e8e2d0' }) },
  photo: { name: 'Contact sheet', kind: 'club', from: 'Room 4 · The Photograph', draw: (g, s) => roundel(g, s, { rim: '#f3eddc', ring: '#13336a', ringText: 'HACKNEY WICK', bottom: 'E.9', ringInk: '#f3eddc', field: '#f3eddc', big: '59', bigColor: '#13336a', small: 'CLUB MEMBER' }) },
  machine: {
    name: 'Triton', kind: 'machine', from: 'Room 5 · The Machine',
    draw: (g, s) => {
      const r = s / 2;
      g.fillStyle = '#b8962e';
      g.beginPath();
      g.moveTo(r, r - s * 0.16);
      for (const d of [-1, 1]) {
        g.moveTo(r, r - s * 0.12);
        g.bezierCurveTo(r + d * s * 0.2, r - s * 0.3, r + d * s * 0.42, r - s * 0.2, r + d * s * 0.49, r - s * 0.08);
        g.bezierCurveTo(r + d * s * 0.36, r - s * 0.08, r + d * s * 0.3, r + s * 0.04, r, r + s * 0.08);
      }
      g.fill();
      g.strokeStyle = '#6e5717'; g.lineWidth = s * 0.008;
      for (let k = 0; k < 5; k++) for (const d of [-1, 1]) { g.beginPath(); g.moveTo(r + d * s * (0.12 + k * 0.06), r - s * (0.06 + k * 0.025)); g.lineTo(r + d * s * (0.16 + k * 0.065), r + s * 0.02 - k * s * 0.012); g.stroke(); }
      g.fillStyle = '#121212'; g.beginPath(); g.roundRect(r - s * 0.24, r - s * 0.07, s * 0.48, s * 0.18, s * 0.03); g.fill();
      g.strokeStyle = '#b8962e'; g.lineWidth = s * 0.012; g.stroke();
      g.fillStyle = '#e9c860'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `400 ${s * 0.15}px ${F.display}`; g.fillText('TRITON', r, r + s * 0.025);
    },
  },
  memory: { name: 'Saturday night', kind: 'place', from: 'Room 6 · The Memory', draw: (g, s) => tab(g, s, { edge: '#1b1b1b', fill: '#e9dfc6', ink: '#1b1b1b', lines: ['SATURDAY NIGHT', 'CHELSEA BRIDGE'] }) },
  press: { name: 'Folk devil', kind: 'label', from: 'Room 7 · The Press', draw: (g, s) => shield(g, s, { edge: '#c8201e', fill: '#f2eee4', top: 'CLACTON · 1964', big: 'FOLK DEVIL', ink: '#111' }) },
  cinema: { name: 'Still riding', kind: 'legacy', from: 'Room 8 · The Screen', draw: (g, s) => roundel(g, s, { rim: '#c8201e', ring: '#111', ringText: 'STILL RIDING', bottom: '1969 · 2001', ringInk: '#f2a33a', field: '#f2a33a', big: 'ACE', bigColor: '#111', small: 'REOPENED' }) },
};

// patches anyone could buy or swap in the 1960s: the jacket room's tin of extras
export const STOCK = {
  ton: { name: 'The ton', kind: 'speed', draw: (g, s) => roundel(g, s, { rim: '#efe6cf', ring: '#b3241c', ringText: 'THE TON', bottom: 'M.P.H.', ringInk: '#efe6cf', field: '#b3241c', big: '100', bigColor: '#efe6cf' }) },
  tt: { name: 'Isle of Man TT', kind: 'circuit', draw: (g, s) => roundel(g, s, { rim: '#111', ring: '#f3eddc', ringText: 'ISLE OF MAN', bottom: 'T.T. RACES', ringInk: '#111', field: '#c8201e', big: 'TT', bigColor: '#f3eddc' }) },
  brands: { name: 'Brands Hatch', kind: 'circuit', draw: (g, s) => tab(g, s, { edge: '#0e3b22', fill: '#f3eddc', ink: '#0e3b22', lines: ['RACING CIRCUIT · KENT', 'BRANDS HATCH'] }) },
  twin: { name: 'British twin', kind: 'maker', draw: (g, s) => tab(g, s, { edge: '#111', fill: '#b8962e', ink: '#111', lines: ['650 c.c.'] }) },
  club: { name: 'North Circular M.C.', kind: 'club', draw: (g, s) => shield(g, s, { edge: '#f3eddc', fill: '#13336a', top: 'NORTH CIRCULAR', big: 'M.C.', ink: '#f3eddc' }) },
};

export function paintBadge(id, s = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  (BADGES[id] || STOCK[id]).draw(g, s);
  return c;
}

const urls = new Map();
export function badgeURL(id, s = 192) {
  const k = `${id}@${s}`;
  if (!urls.has(k)) urls.set(k, paintBadge(id, s).toDataURL());
  return urls.get(k);
}
