// The buildings of the city. Each is one box: its windows, shops, stains and lamplight are drawn on it by the graphics chip,
// from two pictures made here, one of windows and one of what stands inside the shops.

import { THREE, TONE, rng, canvas, texture } from './geo.js';
import { time } from './ground.js';
const C = (h) => new THREE.Color(h), TAU = Math.PI * 2, box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/** One bay of a wall, and one shop, in metres. */
export const BAY = 3.1, FLOOR = 3.2, BASE = 4.25, SHOP = 4.6;

/* Windows: sixteen kinds as they look by day, clear where the wall shows, and under them the same sixteen as they glow at night. */
export const windowArt = () => texture(canvas(2048, 1024, (g) => {
  const r = rng(41), P = 256, both = (i, f) => { for (const lit of [0, 1]) { const x = (i % 8) * P, y = ((i >> 3) + lit * 2) * P; g.save(); g.beginPath(); g.rect(x + 2, y + 2, P - 4, P - 4); g.clip(); if (lit) { g.fillStyle = '#000'; g.fillRect(x, y, P, P); } g.setTransform(P / BAY, 0, 0, -P / FLOOR, x + P / 2, y + P); f(lit); g.restore(); } };
  const rect = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, arch = (x, y, w, h) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + h - w / 2); g.arc(x + w / 2, y + h - w / 2, w / 2, Math.PI, 0, true); g.lineTo(x + w, y); g.closePath(); };
  const fade = (x0, y0, x1, y1, ...c) => { const q = g.createLinearGradient(x0, y0, x1, y1); c.forEach((s, i) => q.addColorStop(i / (c.length - 1), s)); return q; };
  /** What is behind the glass: a dark room by day, a lit one by night. */
  const room = (lit, x, y, w, h, o) => {
    g.fillStyle = lit ? fade(x, y, x, y + h, ...(o.cool ? ['#4d6076', '#93aec6', '#dcecff'] : ['#6b3d17', '#c98238', '#ffdc9a'])) : fade(x, y, x + w * 0.5, y + h, '#10161c', '#1c2831', '#3f5564'); g.fillRect(x, y, w, h);
    if (lit && o.who) { g.fillStyle = 'rgba(30,14,6,.86)'; const X = x + w * o.who, k = h > 1.8 ? 1 : 0.72; g.beginPath(); g.ellipse(X, y + 1.52 * k, 0.11, 0.145, 0, 0, TAU); g.fill(); g.beginPath(); g.roundRect(X - 0.23, y - 0.1, 0.46, 1.42 * k, 0.18); g.fill(); }
    if (lit && o.fan) { g.fillStyle = 'rgba(50,26,10,.7)'; g.fillRect(x + w * 0.5 - 0.015, y + h - 0.3, 0.03, 0.3); g.fillRect(x + w * 0.5 - 0.42, y + h - 0.32, 0.84, 0.035); }
    if (lit && o.shelf) for (let k = 0; k < 3; k++) { g.fillStyle = 'rgba(60,30,12,.65)'; g.fillRect(x + w * 0.55, y + 0.45 + k * 0.32, w * 0.4, 0.03); for (let q = 0; q < 6; q++) g.fillRect(x + w * 0.56 + q * w * 0.06, y + 0.48 + k * 0.32, w * 0.04, 0.1 + r() * 0.14); }
    if (o.curtain) for (const s of [0, 1]) { const cw = w * o.curtain * (0.8 + r() * 0.35), X = s ? x + w - cw : x; g.fillStyle = lit ? (o.cloth || 'rgba(214,120,58,.92)') : 'rgba(168,150,128,.75)'; g.fillRect(X, y, cw, h); for (let k = 0; k < 7; k++) { g.fillStyle = k % 2 ? 'rgba(0,0,0,.20)' : 'rgba(255,240,210,.10)'; g.fillRect(X + k * cw / 7, y, cw / 14, h); } }
    if (o.blind) for (let k = 0; k < 14; k++) { g.fillStyle = lit ? 'rgba(40,22,10,.55)' : 'rgba(170,175,175,.5)'; g.fillRect(x, y + h - (k + 1) * h * o.blind / 14, w, h * o.blind / 34); }
    if (!lit) { g.fillStyle = 'rgba(210,228,238,.10)'; g.beginPath(); g.moveTo(x + w * 0.15, y); g.lineTo(x + w * 0.45, y); g.lineTo(x + w * 0.9, y + h); g.lineTo(x + w * 0.6, y + h); g.fill(); g.fillStyle = fade(x, y + h, x, y + h * 0.72, 'rgba(0,0,0,.62)', 'rgba(0,0,0,0)'); g.fillRect(x, y, w, h); }
  };
  const win = (lit, o) => {
    const { w, h, y = 0.95, n = 2, frame = '#efe9da', round } = o, x = -w / 2, bar = lit ? '#000' : frame;
    if (!lit) {
      g.fillStyle = 'rgba(0,0,0,.26)'; g.fillRect(x - 0.12, y - 0.34, w + 0.24, 0.34);             // the stain under the sill
      if (o.sur) { g.fillStyle = o.sur; if (round) { arch(x - 0.16, y - 0.06, w + 0.32, h + 0.22); g.fill(); } else g.fillRect(x - 0.14, y - 0.12, w + 0.28, h + 0.28); }
      if (o.shade) { rect('rgba(0,0,0,.30)', x - 0.3, y + h - 0.12, w + 0.6, 0.18); rect(o.shade, x - 0.34, y + h + 0.06, w + 0.68, 0.12); rect('rgba(255,255,255,.25)', x - 0.34, y + h + 0.15, w + 0.68, 0.03); }
      rect('#cfc6b2', x - 0.2, y - 0.1, w + 0.4, 0.09); rect('rgba(0,0,0,.35)', x - 0.2, y - 0.14, w + 0.4, 0.04);
    }
    g.save(); if (round) { arch(x, y, w, h); g.clip(); } room(lit, x, y, w, h, o);
    g.fillStyle = bar; for (let i = 0; i <= n; i++) g.fillRect(x + (i / n) * (w - 0.07), y, 0.07, h); g.fillRect(x, y, w, 0.07); g.fillRect(x, y + h - 0.07, w, 0.07); if (o.cross) g.fillRect(x, y + h * o.cross, w, 0.05);
    if (o.grille) { g.fillStyle = lit ? 'rgba(0,0,0,.85)' : '#2b2f33'; for (let i = 1; i < 5; i++) g.fillRect(x, y + i * h / 5, w, 0.028); for (let i = 1; i < 9; i++) g.fillRect(x + i * w / 9, y, 0.022, h); }
    g.restore();
    if (o.leaves) for (const s of [-1, 1]) { const lw = w / 2 - 0.02, X = s < 0 ? x - lw - 0.04 : x + w + 0.04; if (lit) continue; rect(o.leaves, X, y, lw, h); for (let k = 0; k < 13; k++) rect(k % 2 ? 'rgba(0,0,0,.28)' : 'rgba(255,255,255,.10)', X + 0.05, y + 0.06 + k * (h - 0.12) / 13, lw - 0.1, (h - 0.12) / 26); }
    if (o.shut && !lit) { rect(o.shut, x + 0.04, y + 0.05, w - 0.08, h - 0.1); for (let k = 0; k < 18; k++) rect(k % 2 ? 'rgba(0,0,0,.30)' : 'rgba(255,255,255,.10)', x + 0.1, y + 0.1 + k * (h - 0.2) / 18, w - 0.2, (h - 0.2) / 36); rect('rgba(0,0,0,.5)', -0.015, y, 0.03, h); }
    if (o.shut && lit) rect('#000', x, y, w, h);
    if (o.plants && !lit) { rect('#8a5236', x - 0.05, y - 0.02, w + 0.1, 0.18); for (let k = 0; k < 60; k++) { g.fillStyle = ['#3f6b2c', '#5d8a3a', '#2f5324', '#d9486a', '#f0b83a'][Math.floor(r() * (r() < 0.8 ? 3 : 5))]; g.beginPath(); g.ellipse(x + r() * w, y + 0.18 + r() * 0.28, 0.06, 0.045, r() * 3, 0, TAU); g.fill(); } }
  };
  const L = [
    { w: 1.25, h: 1.45, sur: '#efe6d2', leaves: '#2f6f5c', shade: '#d8cdb6', cross: 0.72 }, { w: 1.5, h: 1.45, n: 3, sur: '#e8dfca', shade: '#cfc4ae', grille: 1, curtain: 0.24 }, { w: 1.25, h: 1.45, sur: '#efe6d2', shut: '#7a4b2c', shade: '#d8cdb6' }, { w: 1.7, h: 1.4, n: 2, frame: '#c9ced1', shade: '#bdb6a6', curtain: 0.3, cloth: 'rgba(196,70,60,.9)' },
    { w: 1.2, h: 1.85, y: 0.75, round: 1, sur: '#f3ead6', cross: 0.62, who: 0.6 }, { w: 1.6, h: 1.45, n: 3, frame: '#6f4a2e', shade: '#a8583a', plants: 1, fan: 1 }, { w: 2.3, h: 1.45, n: 4, frame: '#d9dcdc', shade: '#c9c1b0', blind: 0.55, cool: 1 }, { w: 0.62, h: 0.62, y: 1.75, n: 1, sur: '#dcd3bf', cool: 1 },
    { w: 1.5, h: 2.35, y: 0.08, n: 2, frame: '#f1ead9', sur: '#d9cfb9', who: 0.35, curtain: 0.18 }, { w: 1.9, h: 2.3, y: 0.08, n: 3, frame: '#5b3a24', cross: 0.8, shelf: 1, fan: 1 }, { w: 1.5, h: 2.3, y: 0.08, n: 2, frame: '#d7dcdf', curtain: 0.38, cloth: 'rgba(70,130,150,.9)' }, { w: 1.2, h: 1.45, sur: '#f0e7d5', leaves: '#2c5f86', shade: '#dcd2bd', fan: 1, grille: 1 },
    { w: 2.8, h: 2.1, y: 0.6, n: 4, frame: '#3a4248', cool: 1, cross: 0.3, shelf: 1 }, { w: 2.8, h: 2.1, y: 0.6, n: 3, frame: '#3a4248', blind: 0.35, who: 0.7 },
  ];
  L.forEach((o, i) => both(i, (lit) => win(lit, o)));
  // A stairwell screened with pierced blocks, and a bare wall with a pipe.
  both(14, (lit) => { rect(lit ? '#000' : '#d8cdb6', -0.95, 0, 1.9, 3.2); for (let i = 0; i < 6; i++) for (let j = 0; j < 11; j++) { const X = -0.84 + i * 0.29, Y = 0.1 + j * 0.285; g.fillStyle = lit ? fade(0, 0, 0, 3.2, '#8a6a34', '#ffe6ac', '#6a4c22') : '#1d2226'; g.beginPath(); g.moveTo(X + 0.115, Y); g.lineTo(X + 0.23, Y + 0.115); g.lineTo(X + 0.115, Y + 0.23); g.lineTo(X, Y + 0.115); g.fill(); } });
  both(15, (lit) => { if (lit) return; rect('#6f675b', 0.5, 0, 0.11, 3.2); rect('rgba(255,255,255,.22)', 0.52, 0, 0.03, 3.2); rect('#5a5348', 0.46, 1.5, 0.19, 0.12); });
}), false);

/* Shops: eight walls of goods, and what stands at the front of each: counter, trays, somebody waiting to serve you. */
export const shopArt = () => texture(canvas(2048, 1024, (g) => {
  const r = rng(12), W = 512, H = 256, X = 4.3, Y = 2.65, pick = (a) => a[Math.floor(r() * a.length)], cell = (i, f) => { g.save(); const x = (i % 4) * W, y = (i >> 2) * H; g.beginPath(); g.rect(x, y, W, H); g.clip(); g.setTransform(W / X, 0, 0, -H / Y, x, y + H); f(); g.restore(); }, rect = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const wall = (a, b) => { const q = g.createLinearGradient(0, 0, 0, Y); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, X, Y); };
  const shelves = (ys, tall, wide, tones, wood = '#7a5230', x0 = 0.05, x1 = X - 0.05) => { for (const y of ys) { rect('rgba(30,14,4,.42)', x0, y, x1 - x0, tall * 1.12); for (let x = x0 + 0.03; x < x1 - wide[1];) { const w = wide[0] + r() * (wide[1] - wide[0]), run = 1 + Math.floor(r() * 5), c = pick(tones), h = tall * (0.55 + r() * 0.42); for (let k = 0; k < run && x < x1 - w; k++, x += w + 0.012) { rect(c, x, y, w, h); rect('rgba(255,255,255,.30)', x, y + h * 0.62, w, h * 0.16); rect('rgba(0,0,0,.30)', x + w * 0.8, y, w * 0.2, h); } x += r() < 0.2 ? 0.06 : 0.015; } rect(wood, x0, y - 0.05, x1 - x0, 0.05); rect('rgba(255,240,200,.35)', x0, y - 0.012, x1 - x0, 0.012); } };
  const BRIGHT = ['#d8322a', '#f2a51a', '#f4ead0', '#1f7f8f', '#e86a1e', '#f7d84a', '#3f8a3a', '#b3245a', '#fbf6e6'];
  cell(0, () => { wall('#c99a5a', '#f0cf96'); shelves([0.75, 1.18, 1.6, 2.02], 0.34, [0.07, 0.15], BRIGHT); for (let i = 0; i < 6; i++) { g.fillStyle = pick(['#d9c39a', '#c9ad7c', '#e6d5b0']); g.beginPath(); g.roundRect(0.12 + i * 0.7, 0, 0.6, 0.62, 0.16); g.fill(); g.fillStyle = pick(['#b5702a', '#e8d8a8', '#7a3a1c', '#d8b04a']); g.beginPath(); g.ellipse(0.42 + i * 0.7, 0.58, 0.25, 0.09, 0, 0, TAU); g.fill(); } });
  cell(1, () => { wall('#f3b45c', '#ffe7b4'); for (let i = 0; i < 6; i++) { rect('#fff3d2', 0.08 + i * 0.7, 1.25, 0.62, 1.2); rect('#d98a3a', 0.12 + i * 0.7, 1.3, 0.54, 1.1); } shelves([0.95, 1.4, 1.85], 0.26, [0.12, 0.2], ['#f29a2e', '#ffd25a', '#fff0cf', '#e2622a', '#8a3a1c', '#8fbf5a'], '#e9d2a0'); });
  cell(2, () => { wall('#b98a78', '#ead0bc'); for (const y of [0.1, 0.58, 1.06]) for (let i = 0; i < 9; i++) { let h = 0; while (h < 0.4) { const k = 0.05 + r() * 0.03; rect(pick(['#c21f3a', '#e8892a', '#f2c23a', '#1c8a7a', '#2a56b0', '#7a2a9a', '#e84a8a', '#f4ead6', '#3a7a34']), 0.08 + i * 0.465, y + h, 0.42, k - 0.008); h += k; } } for (let i = 0; i < 11; i++) { const c = pick(['#d8243f', '#f2a92a', '#17907f', '#3c4fc0', '#b52f9a', '#f05a2a']); rect(c, 0.08 + i * 0.385, 1.56, 0.34, 0.98); rect('#f4d06a', 0.08 + i * 0.385, 1.56, 0.34, 0.07); for (let k = 0; k < 4; k++) rect('rgba(0,0,0,.16)', 0.12 + i * 0.385 + k * 0.08, 1.56, 0.03, 0.98); } });
  cell(3, () => { wall('#8fb6d8', '#eaf6ff'); for (let j = 0; j < 4; j++) for (let i = 0; i < 12; i++) { rect('#f6fbff', 0.1 + i * 0.345, 0.55 + j * 0.5, 0.28, 0.42); rect(pick(['#17324a', '#2f79c0', '#e2447a', '#22a08a', '#f2a51a', '#20242a']), 0.16 + i * 0.345, 0.6 + j * 0.5, 0.16, 0.32); } rect('#1f6fb2', 0, 2.5, X, 0.15); });
  cell(4, () => { wall('#cfe2d6', '#f7fff9'); shelves([0.4, 0.76, 1.12, 1.48, 1.84, 2.18], 0.27, [0.05, 0.12], ['#ffffff', '#e8f4ee', '#3f9f7a', '#4a86c8', '#f2d24a', '#e86a5a', '#f6f6f2'], '#dfe8e2'); rect('#1f9a58', X / 2 - 0.09, 1.7, 0.18, 0.62); rect('#1f9a58', X / 2 - 0.31, 1.92, 0.62, 0.18); });
  cell(5, () => { wall('#a87a4a', '#e2bd86'); shelves([0.08, 0.52, 0.96, 1.4, 1.84, 2.24], 0.35, [0.03, 0.06], ['#7a2222', '#1d4a7a', '#e8dcc0', '#2f6a3c', '#c8842a', '#4a2a5a', '#b8402a', '#17202a'], '#6a4526'); });
  cell(6, () => { wall('#d89a52', '#ffe0a4'); for (let j = 0; j < 7; j++) for (let i = 0; i < 24; i++) rect((i + j) % 2 ? '#f6ead0' : '#cf7a3a', i * 0.18, j * 0.18, 0.172, 0.172); rect('#22302a', 0.3, 1.45, 1.4, 0.95); for (let k = 0; k < 6; k++) { rect('#f4ead0', 0.42, 2.2 - k * 0.13, 0.5 + r() * 0.35, 0.04); rect('#f2c24a', 1.38, 2.2 - k * 0.13, 0.18, 0.04); } shelves([1.45, 1.95], 0.3, [0.1, 0.18], ['#f2c24a', '#e8dcc0', '#c8842a', '#d8322a'], '#7a4a26', 1.95, 4.2); });
  cell(7, () => { wall('#8f8a7e', '#d9d2c0'); g.lineWidth = 0.035; for (let i = 0; i < 6; i++) { g.strokeStyle = '#1c1d20'; g.beginPath(); g.ellipse(0.45 + i * 0.7, 2.1, 0.3, 0.3, 0, 0, TAU); g.stroke(); g.strokeStyle = '#8f979c'; g.lineWidth = 0.012; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI; g.beginPath(); g.moveTo(0.45 + i * 0.7 - Math.cos(a) * 0.29, 2.1 - Math.sin(a) * 0.29); g.lineTo(0.45 + i * 0.7 + Math.cos(a) * 0.29, 2.1 + Math.sin(a) * 0.29); g.stroke(); } g.lineWidth = 0.035; } shelves([0.2, 0.65, 1.1], 0.36, [0.08, 0.2], ['#d8322a', '#1f6fb2', '#f2a51a', '#9aa2a8', '#2a2d32', '#e8dcc0'], '#4a4e54'); });
  // The fronts. They are clear above the counter, so that the goods behind show through.
  const who = (x, shirt, skin = '#8a5636', veil) => { g.fillStyle = shirt; g.beginPath(); g.roundRect(x - 0.23, 0.6, 0.46, 0.86, 0.16); g.fill(); g.beginPath(); g.roundRect(x - 0.31, 0.72, 0.13, 0.66, 0.06); g.fill(); g.beginPath(); g.roundRect(x + 0.18, 0.72, 0.13, 0.66, 0.06); g.fill(); g.fillStyle = skin; g.fillRect(x - 0.05, 1.4, 0.1, 0.14); g.beginPath(); g.ellipse(x, 1.62, 0.1, 0.13, 0, 0, TAU); g.fill(); g.fillStyle = veil || '#15100d'; g.beginPath(); g.ellipse(x, 1.69, 0.115, 0.1, 0, 0, Math.PI); g.fill(); g.fillRect(x - 0.112, 1.63, 0.03, 0.07); g.fillRect(x + 0.082, 1.63, 0.03, 0.07); };
  const counter = (c, top, x0 = 0.15, x1 = X - 0.15, h = 0.92) => { rect(c, x0, 0, x1 - x0, h); for (let k = 0; k < 7; k++) rect('rgba(0,0,0,.16)', x0 + (k + 0.05) * (x1 - x0) / 7, 0.08, (x1 - x0) / 7 * 0.9, h - 0.2); rect(top, x0 - 0.05, h - 0.04, x1 - x0 + 0.1, 0.07); }, bulb = (x) => { rect('#2a1a10', x - 0.008, 2.25, 0.016, 0.4); g.fillStyle = '#fffbe8'; g.beginPath(); g.ellipse(x, 2.2, 0.06, 0.08, 0, 0, TAU); g.fill(); };
  const heap = (x, y, c, n = 5) => { for (let j = 0; j < n; j++) for (let i = 0; i < n - j; i++) { g.fillStyle = c; g.beginPath(); g.arc(x + (i - (n - j - 1) / 2) * 0.085, y + 0.04 + j * 0.068, 0.044, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(x + (i - (n - j - 1) / 2) * 0.085 - 0.012, y + 0.055 + j * 0.068, 0.014, 0, TAU); g.fill(); } };
  cell(8, () => { who(2.7, '#e8e2d2'); counter('#8a5a34', '#c9a06a', 1.4); for (let i = 0; i < 7; i++) { rect('rgba(220,235,235,.85)', 1.6 + i * 0.36, 0.95, 0.2, 0.3); rect(pick(BRIGHT), 1.62 + i * 0.36, 0.96, 0.16, 0.18); rect('#c22a30', 1.6 + i * 0.36, 1.25, 0.2, 0.05); } for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) rect(pick(BRIGHT), 0.1 + i * 0.13, 1.5 + k * 0.3, 0.1, 0.24); bulb(2.1); });
  cell(9, () => { who(1.3, '#f4efe2'); who(3.0, '#b3245a', '#94603e'); rect('#7a2a1c', 0.1, 0, X - 0.2, 0.35); rect('rgba(255,236,190,.92)', 0.1, 0.35, X - 0.2, 0.72); for (let i = 0; i < 9; i++) for (const y of [0.4, 0.74]) heap(0.38 + i * 0.44, y, pick(['#f2961e', '#ffd04a', '#fff4dc', '#c8562a', '#7a3418', '#9cc25a']), 3); rect('#e9c46a', 0.05, 1.05, X - 0.1, 0.06); bulb(1); bulb(3.3); });
  cell(10, () => { who(2.2, '#1c5a86'); counter('#d9c9a8', '#fff4dc', 0.5, 3.8, 0.8); for (let i = 0; i < 4; i++) rect(pick(['#d8243f', '#f2a92a', '#17907f', '#7a2a9a']), 0.8 + i * 0.75, 0.83, 0.55, 0.09 + r() * 0.1); for (const x of [0.22, 4.05]) { rect(pick(['#e84a8a', '#1c8a7a']), x - 0.2, 0.5, 0.4, 1.25); g.fillStyle = '#d9b08a'; g.beginPath(); g.ellipse(x, 1.86, 0.09, 0.12, 0, 0, TAU); g.fill(); } });
  cell(11, () => { who(3.2, '#20242a'); counter('#dfe9f2', '#ffffff', 0.3); for (let i = 0; i < 9; i++) rect(pick(['#17324a', '#2f79c0', '#20242a']), 0.5 + i * 0.4, 0.5, 0.16, 0.28); });
  cell(12, () => { who(1.8, '#ffffff'); counter('#e9f3ee', '#3f9f7a', 0.2); for (let i = 0; i < 6; i++) rect(pick(['#ffffff', '#f2d24a', '#4a86c8']), 0.6 + i * 0.5, 0.95, 0.22, 0.16); });
  cell(13, () => { who(3.4, '#7a5a2a'); counter('#6a4526', '#a87a4a', 0.2, 2.9, 0.75); for (let i = 0; i < 8; i++) { let h = 0.78; const m = 2 + Math.floor(r() * 5); for (let k = 0; k < m; k++, h += 0.05) rect(pick(['#7a2222', '#1d4a7a', '#e8dcc0', '#2f6a3c', '#c8842a']), 0.32 + i * 0.32 + r() * 0.02, h, 0.26, 0.044); } });
  cell(14, () => { who(1.1, '#c8b48a'); who(2.9, '#3a7a5a', '#7a4a2e'); counter('#b5402a', '#d8d4c8', 0.2, 3.5, 0.9); g.fillStyle = '#c4c8ca'; g.beginPath(); g.roundRect(1.75, 0.93, 0.36, 0.3, 0.1); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(1.95 + Math.sin(k) * 0.06, 1.35 + k * 0.14, 0.07 + k * 0.025, 0.09, 0, 0, TAU); g.fill(); } for (let i = 0; i < 8; i++) rect('rgba(214,140,70,.95)', 2.2 + i * 0.12, 0.93, 0.075, 0.12); bulb(1.9); bulb(3.4); });
  cell(15, () => { who(3.6, '#33507a'); g.strokeStyle = '#17181a'; g.lineWidth = 0.05; for (const x of [0.6, 1.62]) { g.beginPath(); g.ellipse(x, 0.36, 0.33, 0.33, 0, 0, TAU); g.stroke(); } g.strokeStyle = '#d8322a'; g.lineWidth = 0.045; g.beginPath(); g.moveTo(0.6, 0.36); g.lineTo(0.9, 0.8); g.lineTo(1.45, 0.8); g.lineTo(1.12, 0.36); g.lineTo(0.9, 0.8); g.moveTo(1.62, 0.36); g.lineTo(1.42, 1.0); g.stroke(); });
}), false);

const HASH = 'float h1(float n){ return fract(sin(n)*43758.5453); } float h2(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }';
const ATTR = 'attribute vec4 spot, size, wall, more, shops;';
const PUT = 'vec3 stand(vec3 p){ p *= size.xyz; p.y += size.y*.5; float c = cos(spot.w), s = sin(spot.w); p.xz = mat2(c,-s,s,c)*p.xz; return p + spot.xyz; } vec3 turn(vec3 n){ float c = cos(spot.w), s = sin(spot.w); n.xz = mat2(c,-s,s,c)*n.xz; return n; }';
// Metres along the face from its left end as you look at it, metres up, the face's size; and which face it is.
const FACE = 'vec4 face(){ vec3 p = position*size.xyz; bool side = abs(normal.x) > .5; float w = side ? size.z : size.x; return vec4((side ? -p.z*sign(normal.x) : p.x*sign(normal.z)) + w*.5, p.y + size.y*.5, w, size.y); }';

/** The lamplight that lies on the ground, as a picture from above; `gleam` reads it anywhere. */
export const gleamCode = (G) => `uniform sampler2D tL; vec3 gleam(vec2 p){ return texture2D(tL, vec2(p.x - ${G.x.toFixed(1)}, ${G.z.toFixed(1)} - p.y)/${G.size.toFixed(1)} + .5).rgb; }`;

function geometry(list) {
  const b = box(1, 1, 1), g = new THREE.InstancedBufferGeometry(); g.index = b.index; for (const k of ['position', 'normal']) g.setAttribute(k, b.attributes[k]); g.instanceCount = list.length;
  const put = (name, f) => { const a = new Float32Array(list.length * 4); list.forEach((o, i) => a.set(f(o), i * 4)); g.setAttribute(name, new THREE.InstancedBufferAttribute(a, 4)); };
  put('spot', (o) => [o.x, o.y || 0, o.z, o.ry]); put('size', (o) => [o.w, o.h, o.d, o.seed]); put('wall', (o) => { const c = C(o.wall); return [c.r, c.g, c.b, o.sort]; }); put('more', (o) => [o.s || 0, o.way || 0, o.mask || 0, o.trim || 0]); put('shops', (o) => [0, 1, 2, 3].map((i) => o.shops?.[i] ?? -1));
  const s = new THREE.Sphere(); s.makeEmpty(); const v = new THREE.Vector3(); for (const o of list) { v.set(o.x, o.h / 2, o.z); s.union(new THREE.Sphere(v.clone(), Math.hypot(o.w, o.h, o.d) / 2)); } g.boundingSphere = s; return g;
}

/** Buildings along the road, near enough to be looked at. */
export function frontMaterial(M, A) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, envMapIntensity: M.glass ?? 0.8 }), glow = M.glow.toFixed(3);
  m.onBeforeCompile = (h) => {
    Object.assign(h.uniforms, { nt: { value: A.noise }, tW: { value: A.windows }, tS: { value: A.shops }, tL: { value: A.gleam.map }, uT: time, fine: A.fine });
    h.vertexShader = h.vertexShader.replace('#include <common>', `#include <common>\n${ATTR} varying vec4 vF; flat varying vec4 vC, vM, vS, vK; varying vec3 vP, vWN, vTan; ${PUT} ${FACE}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = turn(normal);').replace('#include <begin_vertex>', 'vec3 transformed = stand(position); vP = transformed; vWN = objectNormal; vTan = cross(vec3(0.,1.,0.), objectNormal); vF = face(); vC = wall; vM = more; vS = shops; vK = vec4(size.w, normal);');
    h.fragmentShader = h.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vF; flat varying vec4 vC, vM, vS, vK; varying vec3 vP, vWN, vTan; uniform sampler2D nt, tW, tS; uniform float uT, fine; vec3 shine; float rough; ${HASH} ${gleamCode(A.gleam)}
      const float LS = ${A.lamps.step.toFixed(4)};
      /* Street lamps on this side of the road, and fainter from over the way, light the wall from in front. */
      float lampOn(float s, float y, float away){ float e = mod(s + LS*.5, LS) - LS*.5, k = y - 7.4; float q = e*e + k*k + away*away; return away/(q*sqrt(q)); }
      vec4 pane(float id, vec2 f, vec2 dx, vec2 dy, float lit){ vec2 c = vec2(mod(id,8.), floor(id/8.)) ; return textureGrad(tW, vec2((c.x + clamp(f.x,.01,.99))/8., 1. - (c.y + lit*2. + 1. - clamp(f.y,.01,.99))/4.), dx, dy); }
      vec4 shop(float id, vec2 f, vec2 dx, vec2 dy){ vec2 c = vec2(mod(id,4.), floor(id/4.)); return textureGrad(tS, vec2((c.x + clamp(f.x,.006,.994))/4., 1. - (c.y + 1. - clamp(f.y,.01,.99))/4.), dx, dy); }`)
      .replace('#include <color_fragment>', `
      shine = vec3(0.); rough = .92; vec3 col; float u = vF.x, v = vF.y, sd = vK.x; vec3 n0 = vK.yzw; bool front = n0.z > .5; vec2 gx = dFdx(vec2(u,v)), gy = dFdy(vec2(u,v)); float px = max(abs(gx.y)+abs(gy.y), .002), pu = max(abs(gx.x)+abs(gy.x), .002);
      if (n0.y > .5) { vec3 t = texture2D(nt, vP.xz*.09).rgb; col = mix(vec3(.20,.18,.16), vec3(.34,.31,.27), t.r)*(.7+.5*t.g); }
      else {
        vec3 ga = texture2D(nt, vec2(u*.06 + sd*.37, v*.05 + sd*.11)).rgb; float run = texture2D(nt, vec2(u*.55 + sd*.7, v*.035)).g, base = vS.x > -.5 ? ${BASE.toFixed(2)} : .35, style = floor(h1(sd*1.7)*6.);
        float nx = max(1., floor(vF.z/${BAY.toFixed(1)})), cw = vF.z/nx, up = floor((vF.w - base - .85)/${FLOOR.toFixed(1)} + .01); vec2 q = vec2(u/cw, (v-base)/${FLOOR.toFixed(1)}), id = floor(q), f = fract(q); bool in1 = v > base && id.y < up;
        vec3 trim = vM.w < .5 ? vec3(.80,.75,.65) : vM.w < 1.5 ? vC.rgb*vC.rgb*.55 : vM.w < 2.5 ? vec3(.36,.13,.08) : vec3(.12,.24,.27); vec3 wall = front ? vC.rgb : mix(vC.rgb, vec3(dot(vC.rgb, vec3(.33))), .35)*.86;
        // How the front is laid out: bands at each floor, fins, painted panels, or cladding.
        float t = 0.; if (front && in1) { t = 1.-smoothstep(.055, .055+px/3.2, f.y); if (style == 1.) t = max(t, smoothstep(.445-pu/cw, .455, abs(f.x-.5))); else if (style == 2.) t = max(t, step(f.y,.27)*step(abs(f.x-.5),.34)); else if (style == 3.) t = max(t, step(.5, fract(id.x*.5))*.85); else if (style == 4.) { vec2 b = vec2(u*3.2 + .5*mod(floor(v*9.),2.), v*9.), bf = fract(b); float near = 1.-smoothstep(.3,.9,px*9.); wall *= mix(1., (.72 + .5*h2(floor(b)))*mix(.55,1.,step(.12,bf.y)*step(.06,bf.x)), near); } }
        if (v > base + up*${FLOOR.toFixed(1)}) { float c = v - base - up*${FLOOR.toFixed(1)}; t = max(t, 1.-smoothstep(.16,.18,c)); t = max(t, step(vF.w - .14, v)); }
        col = mix(wall, trim, t)*(.70 + .55*ga.r); col *= mix(1., mix(.52, 1., smoothstep(.22,.58, run)), smoothstep(0., 1., .35 + .65*smoothstep(3., 0., vF.w - v))); col = mix(col, col*vec3(.55,.50,.44), smoothstep(1.3,0.,v)*(.6+.5*ga.g)*step(base,1.));
        // Windows.
        if (in1) {
          float side = front ? 0. : 1., r1 = h2(vec2(id.x*3.1 + side*7., sd*5.3)), r2 = h2(id*1.7 + sd*3.1 + side*11.), r3 = h2(id + sd*7.7 + side*5.), bal = front ? step(.5, fract(floor(vM.z/exp2(id.x))*.5)) : 0.; float w = floor(r1*7.99); if (w > 6.5) w = 11.; if (vC.w > .5) w = r1 < .5 ? 12. : 13.; else if (bal > .5) w = 8. + floor(r1*2.99); else if (front && nx > 2.5 && id.x == floor(nx*h1(sd*2.9))) w = 14.; else if (!front && r1 < .5) w = r1 < .3 ? 7. : 15.;
          vec2 k = vec2(1./8./${BAY.toFixed(1)}, 1./4./${FLOOR.toFixed(1)}), wf = vec2((f.x-.5)*cw/${BAY.toFixed(1)}+.5, f.y); vec4 p = pane(w, wf, gx*k, gy*k, 0.); float glass = p.a*smoothstep(.12,.05,dot(p.rgb,vec3(.33))); col = mix(col, p.rgb*(.8+.3*ga.g), p.a); rough = mix(.92, .08, glass);
          if (bal > .5) col *= mix(.42, 1., smoothstep(1., .62, f.y));                              // under the balcony above
          float on = step(w > 13.5 ? .15 : .46, r3); if (on > .5) { vec3 L = pane(w, wf, gx*k, gy*k, 1.).rgb, tone = r2 < .52 ? vec3(1.,.90,.74) : r2 < .74 ? vec3(1.,.70,.42) : r2 < .9 ? vec3(.80,.95,1.) : vec3(1.,.62,.66); shine += L*tone*(.35 + .9*r2)*${(1.55).toFixed(2)}*${glow}; }
        }
        // Shops: a real room behind each opening, found by following the line of sight in.
        if (front && base > 1. && v < base) {
          float k = max(1., floor(vF.z/${SHOP.toFixed(1)})), sw = vF.z/k, j = min(floor(u/sw), k-1.), x = u - j*sw, code = j < .5 ? vS.x : j < 1.5 ? vS.y : j < 2.5 ? vS.z : vS.w, kind = mod(code, 16.), W = sw - .44, X = x - .22, Y = v - .32; col = mix(vC.rgb*.8, vec3(.42,.38,.33), .5)*(.6+.5*ga.r);
          if (v < .32) { col = vec3(.24,.22,.20)*(.7+.5*ga.g)*mix(.6,1.,step(.03,abs(v-.16))); }
          else if (X > 0. && X < W && Y < 2.65) {
            if (kind > 7.5) { float rib = fract(v*9.); col = mix(vec3(.30,.33,.35), kind > 11.5 ? vec3(.12,.30,.42) : kind > 9.5 ? vec3(.42,.12,.10) : vec3(.38,.36,.30), .6)*mix(.8, .55+.6*rib, 1.-smoothstep(.2,.8,px*9.))*(.6+.6*run); rough = .5; col = mix(col, vec3(.6,.55,.4), step(abs(Y-1.4),.32)*step(abs(X-W*.5),W*.3)*.35*step(.35,ga.b)); }
            else {
              vec3 rd = normalize(vP - cameraPosition), d = vec3(dot(rd, normalize(vTan)), rd.y, max(dot(rd, -vWN), .02)); const float DP = 2.7, HT = 2.65; vec2 g0 = vec2(1./4./W, 1./4./HT); vec3 room;
              float tb = DP/d.z, tx = (d.x > 0. ? W - X : -X)/(abs(d.x) < .001 ? .001 : d.x), ty = (d.y > 0. ? HT - Y : -Y)/(abs(d.y) < .001 ? .001 : d.y); if (fine < .5) { tb = 0.; tx = ty = 9.; }
              float far1 = tb < min(tx,ty) ? 1. : 0.; vec3 hit = vec3(X,Y,0.) + d*min(tb, min(tx,ty)); vec3 warm = kind == 3. || kind == 4. ? vec3(.86,.96,1.) : vec3(1.,.80,.52);
              if (tb <= min(tx,ty)) room = shop(kind, hit.xy/vec2(W,HT), gx*g0*1.25, gy*g0*1.25).rgb*1.15; else if (tx < ty) room = shop(kind, vec2(fract(hit.z/DP*.6 + .2), hit.y/HT), vec2(gx.x*3.+gx.y, gx.y)*g0, vec2(gy.x*3.+gy.y, gy.y)*g0).rgb*.62; else if (d.y > 0.) { float tube = smoothstep(.10,.05,abs(hit.z-1.2))*step(abs(hit.x-W*.5),W*.32); room = vec3(.50,.45,.38) + tube*4.; } else room = vec3(.26,.20,.16)*(.7+.5*step(.5,fract(hit.x*1.5))*step(.5,fract(hit.z*1.5)));
              room *= mix(1.15, .62, hit.z/DP)*(.70 + .45*hit.y/HT); float tc = .55/d.z; vec2 at1 = vec2(X,Y) + d.xy*tc*step(.5,fine); vec4 c = shop(kind + 8., at1/vec2(W,HT), gx*g0, gy*g0); c.a *= step(0.,at1.x)*step(at1.x,W)*step(0.,at1.y); room = mix(room, c.rgb*1.05, c.a);
              float edge = smoothstep(0.,.10,X)*smoothstep(0.,.10,W-X)*smoothstep(0.,.25,2.65-Y); col = room*.22*${(1 - M.glow * 0.55).toFixed(2)}; shine += room*warm*edge*(${(0.93 * M.glow + 0.25).toFixed(3)}); rough = 1.; } }
          else col *= .55 + .45*smoothstep(4.2,2.9,v);
        }
      }
      { vec3 L = vec3(0.); if (front) { float s = vM.x + (u - vF.z*.5)*vM.y; L = vec3(1.,.76,.47)*(lampOn(s + (vM.y < 0. ? LS*.5 : 0.), v, 6.2)*30. + lampOn(s + (vM.y < 0. ? 0. : LS*.5), v, 15.5)*26.); L += vec3(1.,.62,.32)*(vS.x > -.5 ? .16*exp(-max(v-3.9,0.)*.55) : .02); L += gleam(vP.xz + vWN.xz*2.2)*.42*exp(-v*.22); } else L = gleam(vP.xz + vWN.xz*2.)*1.1*exp(-v*.16); shine += col*L*${(M.glow * 1.0).toFixed(3)}; }
      diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += shine;');
  };
  m.customProgramCacheKey = () => `front${glow}`; return m;
}
/** The shadow a building throws, in the same place as the building. */
export function shadowMaterial() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.onBeforeCompile = (h) => { h.vertexShader = h.vertexShader.replace('#include <common>', `#include <common>\n${ATTR} ${PUT}`).replace('#include <begin_vertex>', 'vec3 transformed = stand(position);'); }; return m;
}
const AIR = (M) => ({ fogColor: { value: C(M.haze) }, fogDensity: { value: M.fog } });

/** Blocks and towers further off: rows of lit windows, crowns of light, and the glow of the streets round their feet. */
export function farMaterial(M, A, sunDir) {
  return new THREE.ShaderMaterial({ fog: true, uniforms: { ...AIR(M), nt: { value: A.noise }, sun: { value: sunDir }, sc: { value: C(M.sunC).multiplyScalar(M.sunI) }, sky: { value: C(M.mid).lerp(C(M.top), 0.4).multiplyScalar(M.sky) }, feet: { value: C(M.feet) }, uT: time },
    vertexShader: `${ATTR} varying vec4 vF; flat varying vec4 vC, vM, vK; varying vec3 vP, vWN, vAir; ${PUT} ${FACE} void main(){ vP = stand(position); vWN = turn(normal); vF = face(); vC = wall; vM = more; vK = vec4(size.w, normal); vAir = vP - cameraPosition; gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: `uniform sampler2D nt; uniform vec3 sun, sc, sky, feet; uniform float uT; varying vec4 vF; flat varying vec4 vC, vM, vK; varying vec3 vP, vWN;
      #include <fog_pars_fragment>
      ${HASH} void main(){ vec3 n = normalize(vWN); float u = vF.x, v = vF.y, sd = vK.x + vK.y*3. + vK.w*5.; vec3 col, shine = vec3(0.); bool glassy = vC.w > 2.5;
        if (vK.z > .5) col = vec3(.12);
        else {
          float cw = glassy ? 1.6 : 2.9, ch = glassy ? 3.7 : 3.2, nx = max(1., floor(vF.z/cw)); cw = vF.z/nx; vec2 q = vec2(u/cw, v/ch), id = floor(q), f = fract(q), aa = clamp(vec2(fwidth(u)/cw, fwidth(v)/ch), .001, 1.); float blur = smoothstep(.35, 1.2, max(aa.x,aa.y));
          vec2 lo = glassy ? vec2(.04,.12) : vec2(.24,.30), hi = glassy ? vec2(.96,.94) : vec2(.78,.80), e = smoothstep(lo-aa, lo+aa, f)*(1.-smoothstep(hi-aa, hi+aa, f)); float win = mix(e.x*e.y, (hi.x-lo.x)*(hi.y-lo.y), blur)*step(v, vF.w - 1.2);
          float r1 = h2(id + sd*7.3), r2 = h2(id*1.7 + sd*3.1), r3 = h1(id.y*1.3 + sd), on = glassy ? step(.60, r1*.55 + r3*.5) : step(.58, r1); on = mix(on, .42, smoothstep(1.2,3.,max(aa.x,aa.y)*2.));
          vec3 tone = r2 < .5 ? vec3(1.,.80,.50) : r2 < .8 ? vec3(1.,.63,.32) : vec3(.70,.88,1.); if (glassy) tone = mix(tone, h1(sd*9.1) < .5 ? vec3(.80,.92,1.) : vec3(1.,.86,.62), .65);
          vec3 wall = vC.rgb*(.72 + .4*texture2D(nt, vec2(u*.03+sd, v*.02)).r); if (glassy) wall *= .5; float band = smoothstep(.10+aa.y,.10,f.y)*(1.-blur); wall *= 1. + .35*band;
          vec3 pane = mix(vec3(.03,.045,.06), sky*.55, glassy ? .45 : .2)*(.65 + .7*mix(h2(id + sd*2.1), .5, blur))*(glassy ? .55 + .9*smoothstep(0., 1., v/vF.w + .25*(texture2D(nt, vec2(u*.012 + sd, v*.006)).r - .5)*2.) : 1.); vec3 a = mix(wall, pane, win*(1.-on*${M.glow.toFixed(2)})); col = a; shine = tone*(.30 + .95*r2*r2)*win*on*(1.-.35*step(.5,fract(f.x*2. + r2*3.))*(1.-blur))*${(1.25 * M.glow).toFixed(3)};
          // Some towers wear light: up the corners, or washed down from the crown.
          float dress = vM.x; vec3 dye = dress < 1.5 ? vec3(1.,.56,.18) : dress < 2.5 ? vec3(.12,.50,1.) : dress < 3.5 ? vec3(.75,.16,1.) : vec3(.10,.95,.62);
          if (dress > .5) { float edge = min(u, vF.z-u), w = max(fwidth(u), .001); shine += dye*(smoothstep(.45+w,.45,edge)*1.5 + exp(-(vF.w-v)*.13)*.30 + smoothstep(1.4,1.2,abs(vF.w-1.4-v))*.9)*${M.glow.toFixed(2)}; }
          shine += feet*mix(vec3(dot(wall,vec3(.33))), wall, .6)*exp(-v*.07)*${(0.62 * M.glow).toFixed(2)};
        }
        vec3 o = col*(sky*(${M.glow === 1 ? '.17' : M.glow ? '.24' : '.42 + .22*n.y'}) + sc*max(dot(n,sun),0.)*.318) + shine; gl_FragColor = vec4(o,1.);
        #include <fog_fragment>
      }` });
}

/** The same fronts upside down, as a wet road shows them: only what glows, and simply. */
export function mirrorMaterial(M, A) {
  return new THREE.ShaderMaterial({ side: THREE.BackSide, fog: true, uniforms: { ...AIR(M), tW: { value: A.windows }, tS: { value: A.shops }, tB: { value: A.signs }, sky: { value: C(M.mid).multiplyScalar(M.sky) } },
    vertexShader: `${ATTR} varying vec4 vF; flat varying vec4 vC, vM, vS, vK; varying vec3 vAir; ${PUT} ${FACE} void main(){ vec3 p = stand(position); vF = face(); vC = wall; vM = more; vS = shops; vK = vec4(size.w, normal); p.y = -p.y; vAir = p - cameraPosition; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform sampler2D tW, tS, tB; uniform vec3 sky; varying vec4 vF; flat varying vec4 vC, vM, vS, vK;
      #include <fog_pars_fragment>
      ${HASH} void main(){ float u = vF.x, v = vF.y, sd = vK.x, side = vK.w > .5 ? 0. : 1., base = vS.x > -.5 ? ${BASE.toFixed(2)} : .35; vec3 o = vC.rgb*(sky*.35 + vec3(1.,.7,.42)*.30*${M.glow.toFixed(2)}*exp(-abs(v-6.)*.16)*(1.-side*.7)); vec2 gx = dFdx(vec2(u,v)), gy = dFdy(vec2(u,v));
        float nx = max(1., floor(vF.z/${BAY.toFixed(1)})), cw = vF.z/nx; vec2 q = vec2(u/cw, (v-base)/${FLOOR.toFixed(1)}), id = floor(q), f = fract(q); float r1 = h2(vec2(id.x*3.1 + side*7., sd*5.3)), r2 = h2(id*1.7 + sd*3.1 + side*11.), r3 = h2(id + sd*7.7 + side*5.);
        if (v > base) { if (r3 > .46 && v < vF.w - 1.) { vec2 k = vec2(1./8./${BAY.toFixed(1)}, 1./4./${FLOOR.toFixed(1)}); o += textureGrad(tW, vec2((min(floor(r1*7.99),6.) + clamp(f.x,.02,.98))/8., 1. - (2. + 1. - clamp(f.y,.02,.98))/4.), gx*k*2., gy*k*2.).rgb*(.35+.9*r2)*1.5*${M.glow.toFixed(2)}; } }
        else if (side < .5 && base > 1.) { float k = max(1., floor(vF.z/${SHOP.toFixed(1)})), sw = vF.z/k, j = min(floor(u/sw), k-1.), x = fract(u/sw), code = j < .5 ? vS.x : j < 1.5 ? vS.y : j < 2.5 ? vS.z : vS.w, kind = mod(code,16.), b = floor(code/16.);
          if (v > 3.0) o += texture2D(tB, vec2((mod(b,2.) + clamp(x,.02,.98))*.5, 1. - (floor(b*.5) + 1. - clamp((v-3.02)/1.0,0.,1.))/16.), 1.).rgb*${(1.0 * M.glow).toFixed(2)};
          else if (kind < 7.5 && v > .3) o += textureLod(tS, vec2((mod(kind,4.) + x)/4., 1. - (floor(kind/4.) + 1. - clamp((v-.32)/2.65,.02,.98))/4.), 2.5).rgb*vec3(1.,.82,.56)*${(1.1 * M.glow).toFixed(2)}; }
        gl_FragColor = vec4(o*exp(-v*.012),1.);
        #include <fog_fragment>
      }` });
}
export function buildings(list, mat, { mirror = false, shadow = null } = {}) {
  const m = new THREE.Mesh(geometry(list), mat); m.matrixAutoUpdate = false; if (mirror) m.renderOrder = -5; else if (shadow) { m.castShadow = m.receiveShadow = true; m.customDepthMaterial = shadow; } return m;
}
