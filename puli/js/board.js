// The Puli Meka board: a grassy clearing in a rosewood frame. Sandy paths join the points, each ringed with stones. The
// goats wait in the bamboo pen on the left; the ones the tigers eat end up in the pen on the right.
// The grass and paths are one picture, painted in code and saved.

import { THREE, rng } from '../../shared/board/table.js';
import { studio, pictures, mesh, round, turned, fuse, planks, grounding } from '../../shared/board/studio.js';
import { trayLooks, rosewood } from '../../shared/board/die.js';
import { tiger, goat } from './animals.js';
import { POINTS, HAND, points, moveOf, overOf, shut } from './rules.js';

const V = THREE.Vector3, TAU = Math.PI * 2, FACE = 1.5, HALF = 7.92, DEEP = 12.06, WIDE = 7.36, LONG = 11.5;
/** The four lacquers: red, yellow, green, blue. */
const LACQUER = ['#b81420', '#e9a20b', '#0e7a3c', '#174f9f'], GOLD = '#ffb01a';

/* ---------- places ---------- */

const TOP = -10.3, ROWS = [1.7, 4.6, 7.5, 10.35], SLOPE = 0.086, SIDE = 1.92;
/** Where each of the 23 points is, counted as the rules count them. */
export const SPOT = [{ x: 0, z: TOP }, ...ROWS.flatMap((z, r) => { const a = SLOPE * (z - TOP), four = [-3 * a, -a, a, 3 * a]; return (r < 3 ? [four[0] - SIDE, ...four, four[3] + SIDE] : four).map((x) => ({ x, z })); })];
const PEN = [[1.6, -11.1], [6.95, -11.1], [6.95, -0.1], [3.5, -0.1]];
/** Fifteen places in a pen, three to a row. */
const stall = (i, side) => ({ x: side * (6.2 - (i % 3) * 1.24), y: FACE + 0.01, z: -9.95 + Math.floor(i / 3) * 2.06, s: 0.68, own: true });
/** Where an animal is: on its point, waiting in one pen or eaten in the other. */
function where(seat, piece, at, g) { return at >= 0 ? { ...SPOT[at], y: FACE + 0.01, own: true } : at === HAND ? stall(piece, -1) : stall(g.eaten.indexOf(piece), 1); }

/* ---------- what it is made of ---------- */

let looks = null; const polish = (o) => new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.08, ...o });
/** An edge run round a board that is longer than it is wide, mitred at the corners. outline: [distance from the middle, height]. */
function rail(outline) {
  const pos = [], uv = [], idx = [], n = outline.length, more = DEEP - HALF;
  for (let q = 0; q < 4; q++) {
    const at = pos.length / 3, c = Math.cos(q * Math.PI / 2), s = Math.sin(q * Math.PI / 2), long = q % 2; let run = 0;
    outline.forEach(([r, y], i) => { if (i) run += Math.hypot(r - outline[i - 1][0], y - outline[i - 1][1]); for (const e of [-1, 1]) { const out = r + (long ? 0 : more), x = e * (r + (long ? more : 0)); pos.push(x * c + out * s, y, -x * s + out * c); uv.push(x * 0.05 + q * 0.37, run * 0.065 + q * 0.21); } });
    for (let i = 0; i < n - 1; i++) { const k = at + i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** The line of a pen's fence, cut off at the corners. */
function fenceLine(side) {
  const c = PEN.map(([x, z]) => new V(side * x, 0, z)), cut = 0.6, out = []; c.forEach((p, i) => { for (const q of [c[(i + 3) % 4], c[(i + 1) % 4]]) out.push(p.clone().lerp(q, cut / p.distanceTo(q))); });
  const line = []; out.forEach((p, i) => { const q = out[(i + 1) % out.length], n = Math.max(1, Math.round(p.distanceTo(q) / 1.25)); for (let k = 0; k < n; k++) line.push(p.clone().lerp(q, k / n)); }); return line;
}
function fence() {
  const r = rng(23), pole = new THREE.CylinderGeometry(0.085, 0.1, 1, 7), up = new V(0, 1, 0), parts = [], one = (at, dir, long, thin) => { const g = pole.clone(); g.applyMatrix4(new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromUnitVectors(up, dir.normalize()), new V(thin, long, thin))); parts.push([g]); };
  for (const side of [-1, 1]) { const line = fenceLine(side); line.forEach((p, i) => { const q = line[(i + 1) % line.length], mid = p.clone().lerp(q, 0.5), way = q.clone().sub(p), long = way.length() * 1.1; one(new V(p.x, FACE + 0.26, p.z), new V((r() - 0.5) * 0.1, 1, (r() - 0.5) * 0.1), 0.62 + r() * 0.1, 1); for (const y of [0.2, 0.42]) one(new V(mid.x, FACE + y, mid.z), way.clone(), long, 0.62); }); }
  return fuse(parts);
}
function stones() {
  const r = rng(23), ball = new THREE.IcosahedronGeometry(0.1, 1), kinds = [[], [], []]; ball.computeVertexNormals();
  for (const { x, z } of SPOT) for (let k = 0; k < 15; k++) { const a = (k + r() * 0.4) / 15 * TAU, g = ball.clone(); g.scale(0.9 + r() * 0.6, 0.55 + r() * 0.3, 0.8 + r() * 0.5); kinds[r() * 3 | 0].push([g, x + Math.cos(a) * 0.72, FACE + 0.02, z + Math.sin(a) * 0.72, r() * 6]); }
  return kinds.map(fuse);
}

/* ---------- the animals ---------- */

let herd = null; const skins = [], COATS = [0, 1, 3, 0, 2, 0, 1, 3, 0, 1, 0, 2, 3, 0, 1], SWAY = [0.18, -0.24, 0.3, -0.12, 0.26, -0.3, 0.08, -0.2, 0.32, -0.08, 0.22, -0.28, 0.12, -0.16, 0.28];
/** Each lies on a turned base in its player's colour, and can turn on it. */
function makePiece(dye, seat, i, g) {
  const cat = seat === g.tiger;
  herd ||= { base: turned(round([[0, 0], [0.86, 0, 0.05], [0.9, 0.08, 0.05], [0.84, 0.19, 0.06], [0, 0.19]], 4), 44), ring: new THREE.TorusGeometry(0.79, 0.022, 6, 44).rotateX(Math.PI / 2), pale: polish({ color: '#fff0cf', roughness: 0.4 }), fur: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, envMapIntensity: 0.75 }), goats: [] };
  skins[dye] ||= polish({ color: LACQUER[dye], roughness: 0.34, clearcoatRoughness: 0.1 });
  const coat = COATS[i], kind = cat ? herd.tiger ||= tiger() : herd.goats[coat] ||= goat(coat), m = mesh(herd.base.clone(), skins[dye]), beast = new THREE.Group();
  beast.add(mesh(kind.g, herd.fur), kind.eyes.clone()); beast.scale.setScalar(cat ? 0.84 : 0.82); beast.position.set(0, 0.2, 0); beast.rotation.order = 'YXZ'; m.add(beast, mesh(herd.ring, herd.pale, 0, 0.19, 0), grounding(2.3));
  m.beast = beast; m.sway = SWAY[(i * 4 + (cat ? 1 : 0)) % 15]; m.lift = 0; return m;
}

/* ---------- the board ---------- */

export const board = {
  half: HALF, deep: DEEP, deck: true, bare: true, turns: true, tip: 57, wideTip: 57, die: 1, piece: 1, film: 1.12, where, makePiece,
  kind: (seat, i, g) => (seat === g.tiger ? 'tiger' : 'goat'),
  makeDie: () => new THREE.Group(),
  async fetch() { const [own, floor, tray] = await Promise.all([pictures(new URL('../img/look/', import.meta.url).href, ['grass']), pictures(new URL('../../daadi/img/look/', import.meta.url).href, ['walnut', 'walnut-n']), trayLooks()]); looks = { ...own, ...floor, ...tray }; },
  room: (gl) => studio(gl, { sun: [-6, 9.5, -5], reach: 20 }),
  /** Everyone sees it the same way round; on a wide screen it lies on its side, the top to the left. */
  turnFor: (seat, view) => (view.land ? Math.PI / 2 : 0),
  /** Animals look at whoever is playing, whichever way the board lies. */
  placed(view) { for (const m of view.pieces.values()) this.look(view, m, m.sway); },
  look(view, m, yaw) { m.beast.rotation.set(-0.1, yaw - view.group.rotation.y, 0); },

  build(view) {
    const g = view.group, wood = rosewood(looks), brass = new THREE.MeshStandardMaterial({ color: '#dcae58', metalness: 1, roughness: 0.27 }), add = (shape, m, x = 0, y = 0, z = 0) => { const o = mesh(shape, m, x, y, z); g.add(o); return o; };
    view.face = FACE; view.high = FACE + 0.9;
    add(new THREE.PlaneGeometry(WIDE * 2, LONG * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: looks.grass, color: looks.grass ? '#fff' : '#4f7a2a', roughness: 0.95, envMapIntensity: 0.6 }), 0, FACE, 0).castShadow = false;
    add(fence(), new THREE.MeshStandardMaterial({ color: '#c39a55', roughness: 0.62 })); stones().forEach((s, i) => add(s, new THREE.MeshStandardMaterial({ color: ['#9a9488', '#b8ab96', '#7e7a72'][i], roughness: 0.85 })));
    add(rail(round([[7.34, -0.1], [7.35, 0.24, 0.04], [7.42, 0.34, 0.05], [7.7, 0.34, 0.1], [7.9, 0.18, 0.14], [7.9, -1, 0.16], [7.72, -1.5]], 5)), wood, 0, FACE, 0); add(rail([[7.5, 0.32], [7.5, 0.356], [7.56, 0.356], [7.56, 0.32]]), brass, 0, FACE, 0);
    const top = mesh(planks(90, 13, 6.7, rng(9)), new THREE.MeshStandardMaterial({ map: looks.walnut, normalMap: looks['walnut-n'], color: looks.walnut ? '#fff' : '#2a160c', roughness: 0.5, envMapIntensity: 0.55 })); top.castShadow = false; view.scene.add(top);

    // What lights up: rings round animals that can move and places they can go, and a dark ring round a goat in reach.
    const plain = (color, o = {}) => new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, ...o }), many = (n, shape, m) => Array.from({ length: n }, () => { const o = new THREE.Mesh(shape, m); o.visible = false; g.add(o); return o; });
    this.goals = many(POINTS, new THREE.TorusGeometry(0.62, 0.06, 8, 44).rotateX(Math.PI / 2), plain(GOLD)); this.inks = many(POINTS, new THREE.CylinderGeometry(0.3, 0.3, 0.03, 28), this.ink = plain('#000', { opacity: 0.8 }));
    this.rims = many(POINTS, new THREE.TorusGeometry(0.97, 0.055, 8, 48).rotateX(Math.PI / 2), plain(GOLD)); this.preys = many(8, new THREE.TorusGeometry(0.99, 0.09, 10, 48).rotateX(Math.PI / 2), plain('#160b06'));
    this.held = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.1, 12, 56).rotateX(Math.PI / 2), plain(GOLD)); this.held.visible = false; g.add(this.held);
    this.listen(view);
  },

  /** Now and then one of them looks round. */
  live(view, now) {
    if (view.calm || !view.g || view.moves.length) return false;
    this.glance ??= now + 1800; if (now < this.glance) return false; this.glance = now + 1600 + Math.random() * 2600;
    const out = [...view.pieces.entries()].filter(([k]) => { const [s, i] = k.split(':'); return view.g.at[s]?.[i] >= 0; }); if (!out.length) return false;
    const m = out[Math.floor(Math.random() * out.length)][1], far = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.3), from = m.beast.rotation.y; m.glancing = true;
    view.tween(1500, (t) => { if (m.glancing) m.beast.rotation.y = from + far * Math.sin(Math.PI * Math.min(1, t * 1.25)) ** 0.6; if (t === 1) m.glancing = false; }); return true;
  },

  /* ---------- a step of the game ---------- */

  laid(view) { this.clear(view); for (const m of view.pieces.values()) { m.glancing = false; m.beast.position.y = 0.2; this.look(view, m, m.sway); } },
  /** Turn on the spot, the shorter way round. */
  face(view, m, yaw, ms) { m.glancing = false; const a = m.beast.rotation.y; let d = (yaw - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return view.tween(ms, (t) => { m.beast.rotation.y = a + d * t * t * (3 - 2 * t); }); },
  async play(view, ev, before, after) {
    if (!['place', 'step', 'eat'].includes(ev.k)) return;
    const m = view.pieces.get(`${ev.seat}:${ev.piece}`), to = view.spots(after).get(`${ev.seat}:${ev.piece}`), dx = to.v.x - m.position.x, dz = to.v.z - m.position.z, far = Math.hypot(dx, dz), way = Math.atan2(dx, dz), home = m.sway - view.group.rotation.y, dropped = far < 0.7;
    if (ev.k === 'place') { await view.slide(m, to.v, dropped ? 110 : 420, dropped ? 0 : 2.2, to.s); view.sound.tap(); return; }
    if (!dropped) await this.face(view, m, way, 130);
    if (ev.k === 'step') {
      if (dropped) await view.slide(m, to.v, 110, 0, to.s); else if (ev.seat === before.tiger) await view.slide(m, to.v, 340, 0.12, to.s); else await view.hop(`${ev.seat}:${ev.piece}`, [new V(m.position.x + dx / 2, to.v.y, m.position.z + dz / 2), to.v], 150);
      view.sound.tap(); this.face(view, m, home, 220); this.caught(view, before, after); return;
    }
    const goatSeat = before.seats.find((s) => s !== before.tiger), prey = view.pieces.get(`${goatSeat}:${ev.meal}`), pen = view.spots(after).get(`${goatSeat}:${ev.meal}`), b = prey.beast, leap = view.slide(m, to.v, dropped ? 110 : 460, dropped ? 0 : 2.1, to.s);
    // The goat goes down as the tiger passes over it, and is carried off to the pen.
    view.tween(260, (t) => { b.rotation.z = Math.min(1, t * 1.2) * 1.25; }); await leap; view.sound.thud(); navigator.vibrate?.(35); view.sparkle({ x: prey.position.x, y: FACE + 0.3, z: prey.position.z }, 10);
    this.face(view, m, home, 240); await view.slide(prey, pen.v, 520, 2.4, pen.s); await view.tween(140, (t) => { b.rotation.z = 1.25 * (1 - t); });
  },
  /** A tiger that has just been shut in shakes its head. */
  caught(view, before, after) {
    const was = shut(before), now = shut(after).filter((p) => !was.includes(p)); if (!now.length) return; view.sound.home(); navigator.vibrate?.([30, 40, 30]);
    for (const p of now) { const m = view.pieces.get(`${after.tiger}:${after.at[after.tiger].indexOf(p)}`), a = m.sway - view.group.rotation.y; view.sparkle({ x: SPOT[p].x, y: FACE + 0.4, z: SPOT[p].z }, 16); view.tween(620, (t) => { m.beast.rotation.y = a + Math.sin(t * TAU * 2) * 0.3 * (1 - t); }); }
  },

  /* ---------- choosing ---------- */

  /** Show what can be done. Answers a list for the keyboard: [{id, text, at}]. */
  choose(view, g, can, pick) {
    this.clear(view); const seat = g.turn; this.now = { g, can, pick, seat, sel: null }; this.ink.color.set(LACQUER[view.dyes[seat]]);
    for (const [k, p] of view.spots(g)) { const m = view.pieces.get(k); m.position.copy(p.v); m.scale.setScalar(p.s); }
    if (g.todo === 'place') can.forEach((p, i) => this.goal(i, p)); else { this.movable().forEach((p, i) => this.put(this.rims[i], p, 0.05)); if (this.movable().length === 1) this.select(view, this.movable()[0]); }
    view.dirty = true;
    return can.map((c) => { const [from, to] = g.todo === 'place' ? [c, c] : moveOf(c), s = SPOT[to]; return { id: c, text: g.todo === 'place' ? `Place on ${NAMES[to]}` : `${NAMES[from]} to ${NAMES[to]}${g.todo === 'hunt' && overOf(from, to) !== null ? ', eating a goat' : ''}`, at: new V(s.x, FACE, s.z) }; });
  },
  put(o, p, up) { o.position.set(SPOT[p].x, FACE + up, SPOT[p].z); o.visible = true; },
  goal(i, p) { this.put(this.goals[i], p, 0.05); this.put(this.inks[i], p, 0.03); },
  movable() { return [...new Set(this.now.can.map((c) => moveOf(c)[0]))]; },
  pieceAt(view, p) { const { g, seat } = this.now; return view.pieces.get(`${seat}:${g.at[seat].indexOf(p)}`); },
  /** Pick this animal and show where it can go. */
  select(view, p) {
    const w = this.now; if (w.sel !== null) this.pieceAt(view, w.sel).position.y = FACE + 0.01; for (const o of [...this.goals, ...this.inks, ...this.preys]) o.visible = false; w.sel = p; this.held.visible = p !== null; view.dirty = true; if (p === null) return;
    this.pieceAt(view, p).position.y = FACE + 0.25; this.held.position.set(SPOT[p].x, FACE + 0.25, SPOT[p].z);
    w.can.filter((c) => moveOf(c)[0] === p).forEach((c, i) => { const to = moveOf(c)[1], over = w.g.todo === 'hunt' ? overOf(p, to) : null; this.goal(i, to); if (over !== null) this.put(this.preys[i % 8], over, 0.12); });
  },
  clear(view) {
    if (!this.goals) return; const w = this.now; if (w && w.sel !== null && !this.drag?.on) this.pieceAt(view, w.sel).position.y = FACE + 0.01;
    this.now = this.drag = null; for (const o of [...this.goals, ...this.inks, ...this.rims, ...this.preys, this.held]) o.visible = false; view.dirty = true;
  },
  /** The place on the board under a finger, in the board's own measure. `up` allows for how tall an animal stands. */
  under(view, x, y, up = 0.15) { const r = view.holder.getBoundingClientRect(), a = new V((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2, 0.5).unproject(view.cam), o = view.cam.position; a.sub(o); return view.group.worldToLocal(a.multiplyScalar((FACE + up - o.y) / a.y).add(o)); },
  nearest(list, v, reach = 1.3) { let best = null, near = reach; for (const p of list) { const d = Math.hypot(SPOT[p].x - v.x, SPOT[p].z - v.z); if (d < near) { near = d; best = p; } } return best; },
  /** The point tapped: a free one on the grass, or an animal anywhere on its body. */
  aimed(view, g, x, y) {
    const on = points(g), all = on.map((_, i) => i), low = this.under(view, x, y), high = this.under(view, x, y, 0.75), free = this.nearest(all.filter((p) => on[p] === null), low), full = this.nearest(all.filter((p) => on[p] !== null), high); if (free === null || full === null) return free ?? full;
    const d = (p, v) => Math.hypot(SPOT[p].x - v.x, SPOT[p].z - v.z); return d(free, low) <= d(full, high) ? free : full;
  },

  /** A finger comes down: choose straight away, or take hold of an animal to drag it. */
  tap(view, x, y) {
    const w = this.now; if (!w) return false; const { g, can, seat, pick } = w;
    if (g.todo === 'place') {
      const v = this.under(view, x, y); if (v.x < -1.6 && v.z < -0.1 && v.z > -11.6) { this.hold(view, view.pieces.get(`${seat}:${g.at[seat].lastIndexOf(HAND)}`), x, y, (p) => (can.includes(p) ? p : null)); return true; }
      const p = this.nearest(can, v); if (p !== null) { pick(p); return true; } if (this.nearest(SPOT.map((_, i) => i), v) !== null) view.onHint?.('That point is taken'); return false;
    }
    const p = this.aimed(view, g, x, y); if (p === null) return false;
    if (w.sel !== null && can.includes(w.sel * POINTS + p)) { pick(w.sel * POINTS + p); return true; }
    if (this.movable().includes(p)) { this.select(view, p); this.hold(view, this.pieceAt(view, p), x, y, (to) => (can.includes(p * POINTS + to) ? p * POINTS + to : null)); return true; }
    if (points(g)[p] === seat) view.onHint?.(g.todo === 'hunt' ? 'That tiger is shut in' : 'That goat has nowhere to go'); return false;
  },
  hold(view, m, x, y, choice) { this.drag = { m, x, y, choice, home: m.position.clone(), size: m.scale.x, on: false }; },
  listen(view) {
    addEventListener('pointermove', (e) => {
      const d = this.drag; if (!d || !this.now || !e.isPrimary) return; if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 9) return;
      if (!d.on) { d.on = true; this.held.visible = false; d.m.scale.setScalar(1.06); } const v = this.under(view, e.clientX, e.clientY); d.m.position.set(v.x, FACE + 0.6, v.z); view.dirty = true;
    });
    const done = (drop) => (e) => {
      const d = this.drag; if (!d || !e.isPrimary) return; if (!d.on) { this.drag = null; return; }
      const p = this.nearest(SPOT.map((_, i) => i), this.under(view, e.clientX, e.clientY), 1.35), c = drop && p !== null ? d.choice(p) : null; if (c !== null && this.now) { this.now.pick(c); return; }
      this.drag = null; const w = this.now; view.slide(d.m, d.home, 200, 0, d.size).then(() => { if (w && this.now === w && w.sel !== null) this.select(view, w.sel); });
    };
    addEventListener('pointerup', done(true)); addEventListener('pointercancel', done(false));
  },
};
const ACROSS = ['far left', 'left', 'middle left', 'middle right', 'right', 'far right'];
/** What each point is called, for anyone who can't see the board. */
export const NAMES = ['the top', ...['first', 'second', 'third'].flatMap((r) => ACROSS.map((a) => `${r} row, ${a}`)), ...ACROSS.slice(1, 5).map((a) => `bottom row, ${a}`)];
