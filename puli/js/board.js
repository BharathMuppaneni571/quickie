// The Puli Meka board: a grassy clearing in a rosewood frame. Sandy paths join the points, each ringed with stones. The
// goats wait in the bamboo pen on the left; the ones the tigers eat end up in the pen on the right. The animals are
// alive: goats graze and look up, tigers prowl, and a tiger that eats leaps and claws its goat down.
// The grass and paths are one picture, painted in code and saved.

import { THREE, rng } from '../../shared/board/table.js';
import { studio, pictures, lerp, mesh, round, turned, fuse, planks, grounding } from '../../shared/board/studio.js';
import { trayLooks, rosewood } from '../../shared/board/die.js';
import { breed, pelt, Beast } from './beast.js';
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

let herd = null; const rings = [], BIG = { tiger: 1.32, goat: 1.5 };
/** Each goat's coat: a picture and a tint. */
const COATS = [['goat-wild', 2, 1.6, 1.15], ['goat-pied', 1.25, 1.22, 1.15], ['goat-wild', 1.35, 0.95, 0.72], ['goat-pied', 1.5, 1, 0.62], ['goat-wild', 3.3, 3.15, 2.8]], WEARS = [0, 1, 2, 1, 4, 0, 3, 1, 2, 0, 1, 4, 3, 2, 1];
/** Which way each one stands when left alone; 0 looks straight out of the board. */
const SWAY = [0.7, -0.6, 1.1, -1, 0.35, -1.3, 0.85, -0.4, 1.4, -0.8, 0.5, -1.15, 1, -0.3, 0.6], PROWL = [-0.75, 0.6, 0.95];
const any = (a, b) => a + Math.random() * (b - a);
async function raise() {
  const base = new URL('../img/herd/', import.meta.url).href, [tiger, goat] = await Promise.all([breed(base, 'tiger', ['tiger']), breed(base, 'goat', ['goat-wild', 'goat-pied'])]);
  herd = { tiger, goat, stripes: pelt(tiger, 'tiger'), coats: COATS.map(([c, ...tint]) => pelt(goat, c, tint)), ring: turned(round([[0.98, 0], [0.96, 0.022, 0.01], [0.86, 0.022, 0.01], [0.84, 0]], 2), 52), floor: new THREE.CircleGeometry(0.83, 40).rotateX(-Math.PI / 2) };
}
/** Each stands on a ring in its player's colour, which is only there while it stands on a point. */
function makePiece(dye, seat, i, g) {
  const cat = seat === g.tiger, name = cat ? 'tiger' : 'goat', c = LACQUER[dye];
  rings[dye] ||= [new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, envMapIntensity: 0.6 }), new THREE.MeshStandardMaterial({ color: c, transparent: true, opacity: 0.26, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })];
  const m = new THREE.Group(), ring = mesh(herd.ring, rings[dye][0]), floor = mesh(herd.floor, rings[dye][1], 0, 0.006, 0), beast = new Beast(herd[name], cat ? herd.stripes : herd.coats[WEARS[i]]); ring.castShadow = floor.castShadow = false;
  m.ring = new THREE.Group(); m.ring.add(ring, floor); m.geometry = { dispose: () => beast.dispose() };          // what it alone uses, let go of with it
  beast.scale.setScalar(BIG[name]); beast.add(grounding(1.25)); m.add(m.ring, beast); m.beast = beast; m.cat = cat; m.sway = cat ? PROWL[i % 3] : SWAY[i % 15]; m.next = 0; m.goal = null; beast.play('idle', { fade: 0, at: i * 1.7 }); beast.pose(); return m;
}

/* ---------- the board ---------- */

export const board = {
  half: HALF, deep: DEEP, deck: true, bare: true, turns: true, tip: 57, wideTip: 57, die: 1, piece: 1, film: 1.12, where, makePiece,
  kind: (seat, i, g) => (seat === g.tiger ? 'tiger' : 'goat'),
  makeDie: () => new THREE.Group(),
  async fetch() { const [own, floor, tray] = await Promise.all([pictures(new URL('../img/look/', import.meta.url).href, ['grass']), pictures(new URL('../../daadi/img/look/', import.meta.url).href, ['walnut', 'walnut-n']), trayLooks(), herd || raise()]); looks = { ...own, ...floor, ...tray }; },
  room: (gl) => studio(gl, { sun: [-6, 9.5, -5], reach: 20 }),
  /** Everyone sees it the same way round; on a wide screen it lies on its side, the top to the left. */
  turnFor: (seat, view) => (view.land ? Math.PI / 2 : 0),
  placed(view) { this.lens = null; for (const m of view.pieces.values()) this.stand(view, m); },
  stand(view, m) { m.goal = null; m.beast.position.set(0, 0, 0); m.beast.rotation.y = m.sway - view.group.rotation.y; },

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

  /** They go about their day for as long as anyone looks, drawn no oftener than it takes. */
  live(view, now) {
    if (!view.g) return false; const busy = view.moves.length > 0; if (busy || view.dirty) this.woke = now; this.woke ??= now;
    const gap = now - (this.drawn ?? now - 40); if (!busy && gap < (now - this.woke > 120000 ? 62 : 38)) return false;
    this.drawn = now; const s = Math.min(0.1, gap / 1000); for (const m of view.pieces.values()) { if (!m.busy) this.mind(view, m, now, s); m.beast.tick(s); } return true;
  },
  /** Where an animal is on the board, or is going, wherever its point is. */
  spotOf(m, at = m.beast.position) { return { x: m.position.x + at.x * m.scale.x, z: m.position.z + at.z * m.scale.x }; },
  /** Somewhere to stroll to: about its own point, or anywhere in its pen, but not into somebody else. */
  outing(view, m) {
    const penned = m.scale.x < 0.9, room = penned ? 1.05 : m.cat ? 1.95 : 1.6, others = [...view.pieces.values()].filter((o) => o !== m && !o.busy).map((o) => this.spotOf(o, o.goal || o.beast.position));
    for (let i = 0; i < 12; i++) {
      let x, z; if (penned) { const side = Math.sign(m.position.x); z = any(-10.3, -1); x = side * any(1.6 + (z + 11.1) * 0.173 + 0.95, 6.3); } else { const a = any(0, TAU), far = any(0.25, m.cat ? 0.68 : 0.55); x = m.position.x + Math.sin(a) * far; z = m.position.z + Math.cos(a) * far; }
      const here = this.spotOf(m); if (Math.hypot(x - here.x, z - here.z) < 0.3 || (penned && Math.hypot(x - here.x, z - here.z) > 3.4) || others.some((o) => Math.hypot(o.x - x, o.z - z) < room)) continue;
      return { x: (x - m.position.x) / m.scale.x, z: (z - m.position.z) / m.scale.x };
    }
    return null;
  },
  /** What an animal does when it is left to itself. */
  mind(view, m, now, s) {
    const b = m.beast;
    if (m.goal) {                                                                      // on its way, turning as it walks
      const dx = m.goal.x - b.position.x, dz = m.goal.z - b.position.z, far = Math.hypot(dx, dz); let d = (Math.atan2(dx, dz) - b.rotation.y) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU;
      if (far < 0.07 || now > m.next) { m.goal = null; this.settleDown(m, now); return; }
      b.rotation.y += Math.sign(d) * Math.min(Math.abs(d), (m.cat ? 1.15 : 1.5) * s); b.look(Math.max(-0.5, Math.min(0.5, d * 0.5)), m.cat ? 0.08 : 0);
      const step = Math.min(far, m.pace * s * Math.max(0.12, Math.cos(d))); b.position.x += Math.sin(b.rotation.y) * step; b.position.z += Math.cos(b.rotation.y) * step; return;
    }
    if (now < m.next) return;
    if (Math.random() < (m.cat ? 0.85 : 0.5) && (m.goal = this.outing(view, m))) { const rate = m.cat ? 0.55 : any(0.8, 1.05), c = b.kind.clips.walk; m.pace = b.kind.stride * b.scale.x / c[2] * rate; m.next = now + 9000; b.play('walk', { rate, fade: 0.4 }); } else this.settleDown(m, now);
  },
  /** Stand a while: a tiger looks about, a goat grazes or looks up. */
  settleDown(m, now) {
    const b = m.beast; if (m.cat) { b.play('idle', { fade: 0.5 }); b.look(any(-0.8, 0.8), any(-0.05, 0.3)); m.next = now + any(900, 2600); }
    else if (Math.random() < 0.72) { b.play('graze', { fade: 0.6, rate: any(0.9, 1.25), at: any(1, 4) }); b.look(any(-0.3, 0.3)); m.next = now + any(2600, 6500); }
    else { b.play('idle', { fade: 0.5 }); b.look(any(-0.9, 0.9), any(-0.1, 0.1)); m.next = now + any(1000, 2400); }
  },
  /** Take it out of its daydream for a part to play, from wherever it has strolled to. */
  call(m) { const b = m.beast; m.busy = true; m.ring.visible = false; m.goal = null; m.position.x += b.position.x * m.scale.x; m.position.z += b.position.z * m.scale.x; b.position.set(0, 0, 0); b.look(0); return b; },
  /** Its ring opens under it where it has come to stand. */
  stood(view, m) { m.ring.visible = true; return view.tween(240, (t) => m.ring.scale.setScalar(0.3 + 0.7 * (1 - (1 - t) ** 2.5))); },
  free(m, wait = 700) { m.busy = false; m.next = performance.now() + wait; m.beast.play('idle', { fade: 0.4 }); },

  /* ---------- a step of the game ---------- */

  laid(view) {
    this.clear(view); this.run = (this.run || 0) + 1; this.near(view, 0); const now = performance.now();
    for (const [k, m] of view.pieces) { const [seat, i] = k.split(':'); m.busy = false; m.ring.visible = view.g.at[seat][i] >= 0; m.ring.scale.setScalar(1); m.rotation.set(0, 0, 0); m.next = now + 300 + (i * 733) % 2600; const b = m.beast; b.down = 0; b.look(0); this.stand(view, m); b.play(!m.cat && i % 3 !== 1 ? 'graze' : 'idle', { fade: 0, at: i * 1.3 + 1.5 }); b.pose(); }
  },
  /** The view hurries everything for whoever wants less motion. Animals walk at their own pace all the same; only the camera stays put. */
  slow: (view) => (view.calm ? 2 : 1),
  /** Turn on the spot, the shorter way round. */
  face(view, m, yaw, ms) { ms *= this.slow(view); const b = m.beast, a = b.rotation.y; let d = (yaw - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; if (Math.abs(d) < 0.03) return Promise.resolve(); return view.tween(ms * Math.min(1, 0.35 + Math.abs(d) / 2), (t) => { b.rotation.y = a + d * t * t * (3 - 2 * t); }); },
  /** Go there on foot. Feet keep to the ground they step on, so the legs follow the distance. */
  walk(view, m, to, ms, scale = m.scale.x, gait = 'walk') {
    const a = m.position.clone(), s = m.scale.x, b = m.beast, clip = b.kind.clips[gait], round = b.kind.stride * b.scale.x * (gait === 'run' ? 3.2 : 1), far = Math.hypot(to.x - a.x, to.z - a.z), from = b.now?.name === gait ? b.now.t : 0;
    return view.tween(ms * this.slow(view), (t) => { const e = t < 0.15 ? t * t / 0.255 : t > 0.85 ? 1 - (1 - t) ** 2 / 0.255 : (t - 0.075) / 0.85; m.position.lerpVectors(a, to, e); m.scale.setScalar(lerp(s, scale, e)); b.hold(gait, from + e * far / round * clip[2]); });
  },
  /** A scene goes on only while the same game is on the board. Whoever leaves in the middle of one never sees it again. */
  scene() { const run = this.run; return (part) => part.then(() => (run === this.run ? null : new Promise(() => {}))); },
  async play(view, ev, before, after) {
    if (!['place', 'step', 'eat'].includes(ev.k)) return;
    const m = view.pieces.get(`${ev.seat}:${ev.piece}`), b = this.call(m), to = view.spots(after).get(`${ev.seat}:${ev.piece}`), dx = to.v.x - m.position.x, dz = to.v.z - m.position.z, far = Math.hypot(dx, dz), way = Math.atan2(dx, dz), home = m.sway - view.group.rotation.y, dropped = far < 0.7, go = this.scene();
    if (ev.k === 'place') {                                                            // out of the pen and over the fence
      if (dropped) await go(view.slide(m, to.v, 110, 0, to.s)); else { this.face(view, m, way, 140); b.play('run', { fade: 0.12, rate: 1.1 }); await go(view.slide(m, to.v, 380 + far * 34, 1.5, to.s)); }
      view.sound.tap(); this.stood(view, m); this.free(m, dropped ? 200 : 500); this.face(view, m, home, 500); return;
    }
    if (ev.k === 'step') {
      if (dropped) await go(view.slide(m, to.v, 110, 0, to.s)); else { const slow = m.cat ? 560 : 400; this.face(view, m, way, m.cat ? 420 : 260); await go(this.walk(view, m, to.v, 260 + far * slow, to.s)); }
      view.sound.tap(); this.stood(view, m); this.free(m); this.face(view, m, home, m.cat ? 900 : 600); this.caught(view, before, after); return;
    }
    await go(this.eat(view, ev, before, after, m, to, dropped)); this.stood(view, m); this.free(m, 1500); this.face(view, m, home, 900);
  },
  /** The tiger goes low, leaps, and brings its claws down on the goat. */
  async eat(view, ev, before, after, m, to, dropped) {
    const seat = before.seats.find((s) => s !== before.tiger), prey = view.pieces.get(`${seat}:${ev.meal}`), pen = view.spots(after).get(`${seat}:${ev.meal}`), p = this.call(prey), b = m.beast, go = this.scene(), start = SPOT[ev.from ?? before.at[before.tiger][ev.piece]];
    // One that was dragged over goes back to where it leapt from.
    if (dropped) { const a = new V(start.x, FACE + 0.01, start.z); await go(view.slide(m, a, 220, 0.4, 1)); }
    const a = m.position.clone(), q = prey.position.clone(), way = Math.atan2(q.x - a.x, q.z - a.z), dir = new V(Math.sin(way), 0, Math.cos(way)), hit = q.clone().addScaledVector(dir, -1.42), turnTo = (yaw) => { let d = (yaw - p.rotation.y) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
    p.play('idle', { fade: 0.25 }); p.look(Math.max(-1.2, Math.min(1.2, turnTo(way + Math.PI))), -0.1); this.near(view, 1, a.clone().lerp(q, 0.72), way, 620); await go(this.face(view, m, way, 480));
    // Fall away from the paw, which comes across from the tiger's right.
    p.side = Math.sin(way + Math.PI / 2 - p.rotation.y) > 0 ? -1 : 1; let down = false;
    await go(view.tween(1720 * this.slow(view), (t) => {
      const s = t * 1.72, e = Math.min(1, Math.max(0, (s - 0.55) / 0.29)), f = Math.min(1, Math.max(0, (s - 1.12) / 0.3)); b.hold('strike', s, 0.12); m.position.lerpVectors(a, hit, e * e * (3 - 2 * e)); m.position.y = a.y + Math.sin(Math.PI * e) * 0.22;
      if (s > 1.12 && !down) { down = true; view.sound.thud(); navigator.vibrate?.([20, 30, 45]); this.claws(view, q, way); this.dust(view, q); p.look(0); }
      p.down = 1 - (1 - f) ** 2.2; prey.position.copy(q).addScaledVector(dir, 0.22 * p.down);
    }));
    // Off to the pen with it, while the tiger walks on to its own point.
    go(view.slide(prey, pen.v, 760, 2.2, pen.s)).then(() => { view.tween(260, (t) => { p.down = 1 - t; }); this.free(prey, 900); });
    this.near(view, 0, null, 0, 800); await go(this.walk(view, m, to.v, 300 + 310 * m.position.distanceTo(to.v), to.s));
  },
  /** Three claw marks that flash across where the paw came down. */
  claws(view, at, way) {
    if (view.calm) return; this.marks ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#fff'; for (const k of [-1, 0, 1]) { x.beginPath(); x.moveTo(22 + k * 6, 14 + Math.abs(k) * 12); x.quadraticCurveTo(70 + k * 26, 44 - k * 4, 88 + k * 26, 118 - Math.abs(k) * 14); x.quadraticCurveTo(58 + k * 25, 58 - k * 4, 22 + k * 6, 14 + Math.abs(k) * 12); x.fill(); } return new THREE.CanvasTexture(c); })();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), new THREE.MeshBasicMaterial({ map: this.marks, color: '#fff3d8', transparent: true, depthTest: false, depthWrite: false, toneMapped: false })); m.position.set(at.x, FACE + 0.75, at.z); m.quaternion.copy(view.group.quaternion).invert().multiply(view.cam.quaternion); m.renderOrder = 9; view.group.add(m);
    view.tween(420, (t) => { m.material.opacity = t < 0.15 ? t / 0.15 : 1 - ((t - 0.15) / 0.85) ** 1.4; m.scale.setScalar(0.8 + 0.3 * Math.min(1, t * 3)); if (t === 1) { view.group.remove(m); m.geometry.dispose(); m.material.dispose(); } });
  },
  dust(view, at) {
    if (view.calm) return; this.puff ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), d = x.createRadialGradient(16, 16, 0, 16, 16, 16); d.addColorStop(0, 'rgba(255,255,255,.8)'); d.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = d; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
    const look = new THREE.MeshBasicMaterial({ map: this.puff, color: '#c9b384', transparent: true, depthWrite: false }), shape = new THREE.PlaneGeometry(1, 1), set = new THREE.Group(); view.group.add(set);
    for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(shape, look), a = i / 9 * TAU + any(-0.3, 0.3); m.way = [Math.cos(a) * any(0.7, 1.3), any(0.15, 0.5), Math.sin(a) * any(0.7, 1.3)]; m.quaternion.copy(view.group.quaternion).invert().multiply(view.cam.quaternion); set.add(m); }
    view.tween(620, (t) => { const e = 1 - (1 - t) ** 2; for (const m of set.children) { m.position.set(at.x + m.way[0] * e, FACE + 0.1 + m.way[1] * e, at.z + m.way[2] * e); m.scale.setScalar(0.35 + e * 0.75); } look.opacity = 0.55 * (1 - t); if (t === 1) { view.group.remove(set); look.dispose(); shape.dispose(); } });
  },
  /** Come down close to a place on the board, side on to what goes on there, or stand back again. */
  near(view, to, at = null, way = 0, ms = 0) {
    const c = view.cam, go = (k) => {
      const m = this.lens ||= { d: c.position.length(), tip: Math.asin(c.position.y / c.position.length()), x: c.projectionMatrix.elements[8], y: c.projectionMatrix.elements[9] }, W = view.holder.clientWidth, H = view.holder.clientHeight, e = view.edge, half = Math.tan(c.fov * Math.PI / 360); this.zoom = k;
      const look = this.spot ? view.group.localToWorld(this.spot.clone()).setY(FACE + 0.6).multiplyScalar(k) : new V(), near = Math.max(2.6 / half, 2.9 / (half * W / H)), a = k * this.round, tip = lerp(m.tip, 0.5, k), d = m.d * (near / m.d) ** k;
      c.position.set(look.x + Math.sin(a) * Math.cos(tip) * d, look.y + Math.sin(tip) * d, look.z + Math.cos(a) * Math.cos(tip) * d); c.lookAt(look); c.updateMatrixWorld(); c.updateProjectionMatrix();
      const P = c.projectionMatrix; P.elements[8] = lerp(m.x, 1 - (e.l + e.r) / W, k); P.elements[9] = lerp(m.y, (e.t + e.b) / H - 1, k); c.projectionMatrixInverse.copy(P).invert(); view.dirty = true;
    }, from = this.zoom || 0;
    if (at) { this.spot = at; let a = way + view.group.rotation.y + Math.PI / 2; a -= Math.PI * Math.round(a / Math.PI); this.round = a * 0.8; }          // as far round as it takes to see it from the side, but never from behind
    if (from === to) return Promise.resolve(); if (!ms || view.calm) { go(ms ? 0 : to); return Promise.resolve(); } return view.tween(ms, (t) => go(lerp(from, to, t * t * (3 - 2 * t))));
  },
  /** A tiger that has just been shut in shakes its head. */
  caught(view, before, after) {
    const was = shut(before), now = shut(after).filter((p) => !was.includes(p)); if (!now.length) return; view.sound.home(); navigator.vibrate?.([30, 40, 30]);
    for (const p of now) { const m = view.pieces.get(`${after.tiger}:${after.at[after.tiger].indexOf(p)}`); view.sparkle({ x: SPOT[p].x, y: FACE + 0.4, z: SPOT[p].z }, 16); m.busy = true; m.goal = null; m.beast.play('idle', { fade: 0.2 }); view.tween(1100, (t) => { m.beast.yaw = m.beast.yawTo = Math.sin(t * TAU * 2.5) * 0.75 * (1 - t); m.beast.nodTo = 0.35 * (1 - t); }).then(() => this.free(m, 400)); }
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
    const w = this.now; for (const o of [...this.goals, ...this.inks, ...this.preys]) o.visible = false; w.sel = p; this.held.visible = p !== null; view.dirty = true; if (p === null) return;
    this.wakeUp(this.pieceAt(view, p)); this.held.position.set(SPOT[p].x, FACE + 0.06, SPOT[p].z);
    w.can.filter((c) => moveOf(c)[0] === p).forEach((c, i) => { const to = moveOf(c)[1], over = w.g.todo === 'hunt' ? overOf(p, to) : null; this.goal(i, to); if (over !== null) this.put(this.preys[i % 8], over, 0.12); });
  },
  /** The one chosen lifts its head and waits. */
  wakeUp(m) { m.goal = null; m.beast.play('idle', { fade: 0.3 }); m.beast.look(0); m.next = performance.now() + 5000; },
  clear(view) {
    if (!this.goals) return; this.now = this.drag = null; for (const o of [...this.goals, ...this.inks, ...this.rims, ...this.preys, this.held]) o.visible = false; view.dirty = true;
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
      if (!d.on) { d.on = true; this.held.visible = d.m.ring.visible = false; d.m.goal = null; d.m.busy = true; d.m.beast.position.set(0, 0, 0); d.m.beast.play('idle', { fade: 0.2 }); d.m.scale.setScalar(1.06); } const v = this.under(view, e.clientX, e.clientY); d.m.position.set(v.x, FACE + 0.6, v.z); view.dirty = true;
    });
    const done = (drop) => (e) => {
      const d = this.drag; if (!d || !e.isPrimary) return; if (!d.on) { this.drag = null; return; }
      const p = this.nearest(SPOT.map((_, i) => i), this.under(view, e.clientX, e.clientY), 1.35), c = drop && p !== null ? d.choice(p) : null; if (c !== null && this.now) { this.now.pick(c); return; }
      this.drag = null; const w = this.now; view.slide(d.m, d.home, 200, 0, d.size).then(() => { d.m.ring.visible = d.size === 1; this.free(d.m); if (w && this.now === w && w.sel !== null) this.select(view, w.sel); });
    };
    addEventListener('pointerup', done(true)); addEventListener('pointercancel', done(false));
  },
};
const ACROSS = ['far left', 'left', 'middle left', 'middle right', 'right', 'far right'];
/** What each point is called, for anyone who can't see the board. */
export const NAMES = ['the top', ...['first', 'second', 'third'].flatMap((r) => ACROSS.map((a) => `${r} row, ${a}`)), ...ACROSS.slice(1, 5).map((a) => `bottom row, ${a}`)];
