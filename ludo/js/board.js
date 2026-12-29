// The Ludo board: painted, framed, on a red oxide floor with a kolam round it, and where every piece stands.

import { THREE, COLOURS, rng, canvas, texture, petal, flower, wear, framed, flat } from '../../shared/board/table.js';
import { CORNER, HOME, SAFE, square } from './rules.js';

const TAU = Math.PI * 2, IN = '#f4e8cd', LINE = '#3a1d10';
const run = (a, b) => Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => a + Math.sign(b - a) * i);
/** The track, clockwise from red's start, as [column, row] from the far left of fifteen by fifteen. */
export const TRACK = [...run(1, 5).map((x) => [x, 6]), ...run(5, 0).map((y) => [6, y]), [7, 0], ...run(0, 5).map((y) => [8, y]), ...run(9, 14).map((x) => [x, 6]), [14, 7], ...run(14, 9).map((x) => [x, 8]), ...run(9, 14).map((y) => [8, y]), [7, 14], ...run(14, 9).map((y) => [6, y]), ...run(5, 0).map((x) => [x, 8]), [0, 7], [0, 6]];
const LANE = [run(1, 5).map((x) => [x, 7]), run(1, 5).map((y) => [7, y]), run(13, 9).map((x) => [x, 7]), run(13, 9).map((y) => [7, y])];
const YARD = [[0, 0], [9, 0], [9, 9], [0, 9]], SEATS = [[1.75, 1.75], [3.25, 1.75], [1.75, 3.25], [3.25, 3.25]], INWARD = [[-1, 0], [0, -1], [1, 0], [0, 1]];
/** The colour painted in each corner. */
const PAINT = [0, 1, 2, 3].map((c) => COLOURS[CORNER.indexOf(c)]);

function face(px) {
  return canvas(px, px, (g, w) => {
    const s = w / 15, at = (x, y) => [x * s, y * s]; g.fillStyle = IN; g.fillRect(0, 0, w, w); g.lineJoin = 'round';
    YARD.forEach(([X, Y], i) => {
      const { paint, dark, pale } = PAINT[i], x = X * s, y = Y * s, S = 6 * s, m = S / 2, r = s * 2.08;
      g.fillStyle = paint; g.fillRect(x, y, S, S); g.strokeStyle = dark; g.lineWidth = s * 0.07; g.strokeRect(x + s * 0.18, y + s * 0.18, S - s * 0.36, S - s * 0.36);
      // A block-printed border of little leaves, then the resting ground with its flower.
      g.fillStyle = pale; g.globalAlpha = 0.85;
      for (let k = 0; k < 13; k++) for (const [px2, py, a] of [[x + s * (0.5 + k * 0.417), y + s * 0.5, 0], [x + s * (0.5 + k * 0.417), y + S - s * 0.5, Math.PI], [x + s * 0.5, y + s * (0.5 + k * 0.417), -Math.PI / 2], [x + S - s * 0.5, y + s * (0.5 + k * 0.417), Math.PI / 2]]) { petal(g, px2, py, s * 0.19, s * 0.06, a - 1); petal(g, px2, py, s * 0.19, s * 0.06, a - 2.14); }
      g.globalAlpha = 1; g.fillStyle = IN; g.beginPath(); for (let k = 0; k <= 240; k++) { const a = k / 240 * TAU, q = r * (1 + 0.055 * Math.cos(a * 16)); g.lineTo(x + m + Math.cos(a) * q, y + m + Math.sin(a) * q); } g.fill(); g.strokeStyle = dark; g.lineWidth = s * 0.045; g.stroke();
      g.beginPath(); g.arc(x + m, y + m, r * 0.9, 0, TAU); g.strokeStyle = paint; g.stroke(); flower(g, x + m, y + m, s * 0.62, 12, paint, pale, dark);
      for (const [a, b] of SEATS) { g.fillStyle = pale; g.beginPath(); g.arc(x + (a + 0.5) * s, y + (b + 0.5) * s, s * 0.53, 0, TAU); g.fill(); g.lineWidth = s * 0.075; g.strokeStyle = paint; g.stroke(); }
    });
    const cell = (x, y, fill) => { const [a, b] = at(x, y); g.fillStyle = fill; g.fillRect(a, b, s, s); g.strokeStyle = LINE; g.globalAlpha = 0.75; g.lineWidth = s * 0.028; g.strokeRect(a, b, s, s); g.globalAlpha = 1; }, r = rng(6);
    TRACK.forEach(([x, y]) => cell(x, y, ['#f7edd6', '#f3e6c8', '#f6ead0'][Math.floor(r() * 3)]));
    LANE.forEach((row, i) => row.forEach(([x, y]) => { cell(x, y, PAINT[i].paint); flower(g, ...at(x + 0.5, y + 0.5), s * 0.2, 4, PAINT[i].pale); }));
    SAFE.forEach((k, j) => { const [x, y] = TRACK[k], i = Math.floor(j / 2), mid = at(x + 0.5, y + 0.5); if (j % 2 === 0) { cell(x, y, PAINT[i].paint); flower(g, ...mid, s * 0.41, 8, IN, PAINT[i].paint, IN); } else flower(g, ...mid, s * 0.43, 8, '#7a2a1a', '#e0a040', IN); });
    const c = 7.5 * s, q = 1.5 * s;
    INWARD.forEach(([dx, dy], i) => { g.fillStyle = PAINT[i].paint; g.beginPath(); g.moveTo(c, c); g.lineTo(c + (dx ? dx * q : -q), c + (dy ? dy * q : -q)); g.lineTo(c + (dx ? dx * q : q), c + (dy ? dy * q : q)); g.fill(); g.strokeStyle = IN; g.lineWidth = s * 0.05; g.stroke(); });
    g.fillStyle = IN; g.beginPath(); g.arc(c, c, s * 0.66, 0, TAU); g.fill(); flower(g, c, c, s * 0.62, 16, '#7a2a1a', '#e0a040', '#7a2a1a');
    g.strokeStyle = LINE; g.lineWidth = s * 0.05; g.strokeRect(6 * s, 6 * s, 3 * s, 3 * s); wear(g, w, w, 12, 1);
  });
}

/** Red oxide, polished by years of feet. */
const oxide = () => canvas(1024, 1024, (g, w) => {
  const r = rng(4); g.fillStyle = '#8c2f20'; g.fillRect(0, 0, w, w);
  for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * w, s = 30 + r() * 150; for (const [u, v] of [[0, 0], [w, 0], [-w, 0], [0, w], [0, -w]]) { const d = g.createRadialGradient(x + u, y + v, 0, x + u, y + v, s); d.addColorStop(0, i % 2 ? 'rgba(190,80,50,.10)' : 'rgba(60,12,8,.10)'); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(x + u - s, y + v - s, s * 2, s * 2); } }
  for (let i = 0; i < 5000; i++) { g.fillStyle = r() > 0.5 ? 'rgba(230,150,110,.10)' : 'rgba(40,8,4,.14)'; g.fillRect(r() * w, r() * w, 1 + r(), 1 + r()); }
});

/* The kolam: one looping line round a ring of dots. A big one round the board, a small one where the die falls. */
const chalk = (g) => { g.strokeStyle = g.fillStyle = 'rgba(250,244,232,.92)'; g.lineCap = 'round'; };
const border = () => canvas(2048, 2048, (g, w) => {
  const c = w / 2, n = 40, R = w * 0.41, m = (t) => 1 / (Math.abs(Math.cos(t)) ** 7 + Math.abs(Math.sin(t)) ** 7) ** (1 / 7); chalk(g); g.lineWidth = 7;
  for (const a of [0, Math.PI]) { g.beginPath(); for (let i = 0; i <= 900; i++) { const t = i / 900 * TAU, q = (R + Math.sin(t * n + a) * w * 0.02) * m(t); g.lineTo(c + Math.cos(t) * q, c + Math.sin(t) * q); } g.stroke(); }
  for (let i = 0; i < n * 2; i++) { const t = (i + 0.5) / (n * 2) * TAU, q = R * m(t); g.beginPath(); g.arc(c + Math.cos(t) * q, c + Math.sin(t) * q, 6, 0, TAU); g.fill(); }
});
const ring = () => canvas(768, 768, (g, w) => {
  const c = w / 2; chalk(g); g.lineWidth = 6;
  for (const [n, R, A] of [[16, 0.40, 0.035], [8, 0.29, 0.05]]) for (const f of [0, Math.PI]) { g.beginPath(); for (let i = 0; i <= 600; i++) { const t = i / 600 * TAU, q = (R + Math.sin(t * n + f) * A) * w; g.lineTo(c + Math.cos(t) * q, c + Math.sin(t) * q); } g.stroke(); }
  for (const [n, R, r] of [[32, 0.40, 5], [16, 0.29, 6], [16, 0.345, 4]]) for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * TAU; g.beginPath(); g.arc(c + Math.cos(t) * R * w, c + Math.sin(t) * R * w, r, 0, TAU); g.fill(); }
});

const spot = ([x, y]) => ({ x: x - 7, z: y - 7 });
/** Where a piece stands at this place on its way. */
function where(seat, piece, at) {
  const c = CORNER[seat];
  if (at < 0) { const [X, Y] = YARD[c], [a, b] = SEATS[piece]; return { x: X + a - 7, z: Y + b - 7, own: true }; }
  if (at === HOME) { const [dx, dz] = INWARD[c], o = (piece - 1.5) * 0.46; return { x: dx * 1.12 + dz * o, z: dz * 1.12 + dx * o, s: 0.62, own: true }; }
  return spot(at > 50 ? LANE[c][at - 51] : TRACK[square(seat, at)]);
}

export const board = {
  half: 8.25, die: 1.35, piece: 1.12, tile: 30, sun: [6, 13, -7], where,
  get floor() { return oxide(); },
  build(view) {
    const { group, y } = framed(face(2048), 15, { rim: 0.75, high: 0.55, seed: 5 }); view.group.add(group); view.face = y; view.high = 0.55;
    const drawn = (c, size) => { const m = flat(size, new THREE.MeshStandardMaterial({ map: texture(c), transparent: true, roughness: 0.95, depthWrite: false }), 0.008); m.receiveShadow = true; view.scene.add(m); return m; };
    this.border = drawn(border(), 26.5); this.ring = drawn(ring(), 5.2);
  },
  placed(view) { this.border.visible = view.land && view.holder.clientWidth > 1000; this.ring.visible = !view.tight && !this.border.visible; this.ring.position.set(view.dieAt.x, 0.008, view.dieAt.z); },
  /** Turn the board so that this player's corner is near them, on the left. */
  turnFor: (seat) => ((CORNER[seat] + 1) % 4) * Math.PI / 2,
  async play(view, ev) {
    if (ev.k !== 'move') return;
    const { seat, piece, from, to, out } = ev, key = `${seat}:${piece}`;
    await view.hop(key, from < 0 ? [where(seat, piece, 0)] : run(from + 1, to).map((at) => where(seat, piece, at)));
    if (out.length) {
      view.sound.thud(); navigator.vibrate?.(40);
      await Promise.all(out.map(([s, i]) => { const w = where(s, i, -1); return view.slide(view.pieces.get(`${s}:${i}`), new THREE.Vector3(w.x, view.face, w.z), 620, 3.2, view.set.piece); }));
      view.sound.tap();
    }
    if (to === HOME) view.sound.home();
  },
};
