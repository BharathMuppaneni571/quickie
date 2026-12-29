// The Snakes and Ladders board: painted squares, bamboo ladders and living snakes, on a floor of old patterned tiles.

import { THREE, rng, canvas, texture, petal, flower, wear, framed, lerp } from '../../shared/board/table.js';
import { LADDERS, SNAKES, LAST } from './rules.js';
import { Snake, ORDER } from './snake.js';

const V = THREE.Vector3, TAU = Math.PI * 2;
/** The middle of a square: 1 is near left, and the rows run back and forth. */
export const middle = (n) => { const r = Math.floor((n - 1) / 10), c = (n - 1) % 10; return { x: (r % 2 ? 9 - c : c) - 4.5, z: 4.5 - r }; };

function face(px) {
  return canvas(px, px, (g, w) => {
    const s = w / 10, tones = ['#edcd86', '#b9d29a', '#eaa972', '#a3cdc9', '#f1e2ba'], ink = '#321505';
    for (let n = 1; n <= LAST; n++) {
      const { x: X, z: Z } = middle(n), x = (X + 4.5) * s, y = (Z + 4.5) * s, cx = x + s * 0.62, cy = y + s * 0.62, m = (n * 7) % 5;
      g.fillStyle = tones[(Math.round(X + 4.5) * 2 + Math.round(Z + 4.5) * 3) % 5]; g.fillRect(x, y, s, s); g.strokeStyle = 'rgba(255,248,226,.8)'; g.lineWidth = s * 0.028; g.strokeRect(x + s * 0.055, y + s * 0.055, s * 0.89, s * 0.89);
      // Small painted motifs, so that no two rows look alike.
      g.globalAlpha = 0.42;
      if (m === 0) flower(g, cx, cy, s * 0.2, 8, '#a8432c', '#e8b04a', '#5b2412');
      else if (m === 1) { g.fillStyle = '#4f7a45'; for (let i = -2; i <= 2; i++) petal(g, cx, cy + s * 0.18, s * 0.34, s * 0.06, -Math.PI / 2 + i * 0.42); }
      else if (m === 2) flower(g, cx, cy, s * 0.18, 5, '#c9762e', null, '#7a2a1a');
      else if (m === 3) { g.strokeStyle = '#2f6a6b'; g.lineWidth = s * 0.022; for (let i = 1; i < 4; i++) { g.beginPath(); g.arc(cx, cy + s * 0.12, s * 0.07 * i, Math.PI, 0); g.stroke(); } }
      else { g.fillStyle = '#7a4a86'; g.save(); g.translate(cx, cy); g.rotate(0.78); g.fillRect(-s * 0.1, -s * 0.1, s * 0.2, s * 0.2); g.restore(); }
      g.globalAlpha = 1; g.fillStyle = ink; g.font = `750 ${s * 0.36}px "Anek Latin", sans-serif`; if ('fontStretch' in g) g.fontStretch = 'condensed'; g.textAlign = 'left'; g.fillText(n, x + s * 0.11, y + s * 0.38); g.strokeStyle = 'rgba(67,35,15,.65)'; g.lineWidth = s * 0.02; g.strokeRect(x, y, s, s);
    }
    const { x: X, z: Z } = middle(LAST), x = (X + 5) * s, y = (Z + 5) * s; g.fillStyle = '#b3152f'; g.fillRect(x - s / 2, y - s / 2, s, s); flower(g, x, y, s * 0.46, 12, '#f0b43c', '#f7e6b8', '#b3152f');
    g.fillStyle = '#fff3d2'; g.font = `800 ${s * 0.42}px "Anek Latin", sans-serif`; g.textAlign = 'center'; g.strokeStyle = '#7a0f1f'; g.lineWidth = s * 0.09; g.lineJoin = 'round'; g.strokeText(LAST, x, y + s * 0.15); g.fillText(LAST, x, y + s * 0.15); wear(g, w, w, 31, 1.1);
  });
}

/** Handmade cement tiles, as they are made in Athangudi. */
const tiles = () => canvas(1024, 1024, (g, w) => {
  const s = w / 2, r = rng(8);
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
    const x = i * s, y = j * s, m = s / 2; g.save(); g.beginPath(); g.rect(x, y, s, s); g.clip(); g.fillStyle = '#d9c39a'; g.fillRect(x, y, s, s);
    for (const [cx, cy] of [[x, y], [x + s, y], [x, y + s], [x + s, y + s]]) { g.fillStyle = '#2f5d52'; g.beginPath(); g.arc(cx, cy, s * 0.40, 0, TAU); g.fill(); g.fillStyle = '#e2cfa8'; g.beginPath(); g.arc(cx, cy, s * 0.345, 0, TAU); g.fill(); flower(g, cx, cy, s * 0.325, 8, '#96402a', '#cf8a3c', '#2f5d52'); }
    flower(g, x + m, y + m, s * 0.34, 4, '#96402a'); g.translate(x + m, y + m); g.rotate(Math.PI / 4); flower(g, 0, 0, s * 0.2, 4, '#2f5d52', null, '#d9a24a'); g.restore();
    g.strokeStyle = 'rgba(70,52,34,.55)'; g.lineWidth = 3; g.strokeRect(x, y, s, s); g.fillStyle = `rgba(${r() > 0.5 ? '255,240,210' : '60,30,10'},${r() * 0.09})`; g.fillRect(x, y, s, s);
  }
  wear(g, w, w, 21, 1.6);
});

/** Every ladder in one shape, so that a phone draws them in one go. */
function ladders(y) {
  const pos = [], nor = [], col = [], tint = new THREE.Color(), M = new THREE.Matrix4(), N = new THREE.Matrix4(), v = new V(), r = rng(3);
  const add = (geo, colour, m) => { const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, Q = g.attributes.normal; N.extractRotation(m); tint.set(colour); const k = 0.86 + r() * 0.24; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(Q, i).applyMatrix4(N); nor.push(v.x, v.y, v.z); col.push(tint.r * k, tint.g * k, tint.b * k); } };
  const at = (x, h, z, rx = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, h, z), W = 0.27;
  const knot = new THREE.TorusGeometry(0.066, 0.013, 5, 12), tie = new THREE.TorusGeometry(0.078, 0.014, 5, 12), rung = new THREE.CylinderGeometry(0.042, 0.042, W * 2 + 0.2, 8);
  for (const [a, b] of LADDERS) {
    const A = middle(a), B = middle(b), dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz) + 0.5, G = new THREE.Matrix4().makeRotationY(Math.atan2(dx, dz)).setPosition((A.x + B.x) / 2, y + 0.08, (A.z + B.z) / 2), put = (geo, c, m) => add(geo, c, M.multiplyMatrices(G, m)), n = Math.max(3, Math.round(L / 0.52));
    for (const s of [1, -1]) { put(new THREE.CylinderGeometry(0.062, 0.07, L, 10), '#d9ac57', at(s * W, 0, 0, Math.PI / 2)); for (let z = -L / 2 + 0.3; z < L / 2; z += 0.72) put(knot, '#8f5f20', at(s * W, 0, z + (s > 0 ? 0.2 : 0))); }
    for (let i = 0; i < n; i++) { const z = lerp(-L / 2 + 0.24, L / 2 - 0.24, i / (n - 1)); put(rung, '#cf9d49', at(0, 0.075, z, 0, Math.PI / 2)); for (const s of [1, -1]) for (const k of [-1, 1]) put(tie, '#b3152f', at(s * W, 0.035, z + k * 0.03)); }
  }
  const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 })); m.castShadow = m.receiveShadow = true; return m;
}

/** The top of the bamboo at a point, for a snake to lie over. */
function bamboo(x, z, w) { for (const [a, b] of LADDERS) { const A = middle(a), B = middle(b), dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz), t = ((x - A.x) * dx + (z - A.z) * dz) / L, off = Math.abs((x - A.x) * dz - (z - A.z) * dx) / L; if (t > -0.3 - w && t < L + 0.3 + w && off < 0.32 + w) return 0.185; } return 0; }

/** On each square, the spot with the most room between the snakes and ladders. */
const stand = new Map();
function findRoom(snakes) {
  const things = [...snakes.flatMap((s) => Array.from({ length: 60 }, (_, i) => { const p = s.spine.getPointAt(i / 59); return [p.x, p.z, s.girth(i / 59 * s.long).w + 0.05]; })), ...LADDERS.flatMap(([a, b]) => { const A = middle(a), B = middle(b), n = 40; return Array.from({ length: n }, (_, i) => [lerp(A.x, B.x, i / (n - 1)), lerp(A.z, B.z, i / (n - 1)), 0.33]); })];
  for (let n = 1; n <= LAST; n++) {
    const m = middle(n); let best = m, room = -9;
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const x = m.x + i * 0.08, z = m.z + j * 0.08; let d = 0.42; for (const [a, b, w] of things) d = Math.min(d, Math.hypot(a - x, b - z) - w); const score = d - Math.hypot(i, j) * 0.012; if (score > room) { room = score; best = { x, z }; } }
    stand.set(n, best);
  }
}

/** Before the first throw everyone waits on the near edge of the frame. */
const where = (seat, piece, at) => (at === 0 ? { x: -4.5 + seat * 0.82, z: 5.28, y: 0.42, s: 0.82, own: true } : { ...(stand.get(at) || middle(at)) });

export const board = {
  half: 5.55, die: 1, piece: 0.86, spread: 0.85, tile: 7.2, sun: [-6, 13, -6], where,
  get floor() { return tiles(); },
  build(view) {
    const { group, y } = framed(face(2048), 10, { rim: 0.55, high: 0.42, seed: 9 }); view.group.add(group); view.face = y; view.high = 0.42; group.add(ladders(y));
    this.snakes = SNAKES.map(([a, b], i) => { const s = new Snake(middle(a), middle(b), ORDER[i], i, bamboo); s.group.position.y = y; group.add(s.group); return s; }); findRoom(this.snakes);
  },
  /** Thirty pictures a second is plenty for a snake at rest. */
  live(view, now) { if (view.calm || now - (this.was || 0) < 30) return false; this.was = now; for (const s of this.snakes) s.look(now / 1000); return true; },
  async play(view, ev) {
    if (ev.k !== 'roll') return;
    const { seat, from, foot, to } = ev, key = `${seat}:0`; if (foot === from) return;
    await view.hop(key, Array.from({ length: foot - from }, (_, i) => (i === foot - from - 1 && foot !== to ? middle(foot) : where(seat, 0, from + i + 1))));
    if (to > foot) {
      const a = middle(foot), b = middle(to), n = Math.max(3, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 0.52)), m = view.pieces.get(key);
      for (let i = 1; i <= n; i++) { await view.slide(m, new V(lerp(a.x, b.x, i / n), view.face + 0.16, lerp(a.z, b.z, i / n)), 130, 0.16); view.sound.rung(i); }
    } else if (to < foot) {
      const s = this.snakes[SNAKES.findIndex(([a]) => a === foot)], m = view.pieces.get(key), start = m.position.clone(); view.sound.hiss(1.3); navigator.vibrate?.(60);
      await view.tween(420, (t) => { s.roused = Math.sin(t * Math.PI / 2); m.position.y = view.face + s.roused * 0.42; });
      await view.tween(1150 + s.long * 170, (t) => { const e = t * t * (3 - 2 * t), d = e * s.long, q = s.at(d, 0, 0), top = s.girth(d); s.roused = 1 - clampUp(t * 3); m.position.set(lerp(start.x, q.p.x, Math.min(1, t * 5)), view.face + q.p.y + (top.h + top.b) * Math.min(1, t * 6), lerp(start.z, q.p.z, Math.min(1, t * 5))); m.rotation.set(0, e * 9, 0); });
      m.rotation.y = 0; s.roused = 0; view.sound.tap();
    }
    if (to === LAST) view.sound.home();
  },
};
const clampUp = (t) => Math.min(1, Math.max(0, t));
