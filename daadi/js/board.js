// The Daadi board: white marble with lines of green stone and gold, a trough of green cloth for each player's coins,
// a rosewood frame, and lacquered coins. The face is one picture, painted in code and saved.

import { THREE, rng } from '../../shared/board/table.js';
import { studio, pictures, mesh, round, turned, cut, fuse, planks, grounding } from '../../shared/board/studio.js';
import { trayLooks, rosewood } from '../../shared/board/die.js';
import { HAND, points, rival, slideOf } from './rules.js';

const V = THREE.Vector3, TAU = Math.PI * 2, FACE = 1.5, HALF = 7.92, DEEP = 10.77;
const WIDE = 7.36, LONG = 10.21, TROUGH = { z: 9, w: 6.15, r: 0.93 }, REACH = 5.2;
/** The four lacquers: red, yellow, green, blue. */
const LACQUER = ['#b81420', '#e9a20b', '#0e7a3c', '#174f9f'], GOLD = '#ffb01a';

/* ---------- places ---------- */

const RING = [6.4, 4.3, 2.2], ROUND = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
/** Where each of the 24 points is, counted as the rules count them. */
export const SPOT = Array.from({ length: 24 }, (_, p) => { const r = RING[Math.floor(p / 8)], [x, z] = ROUND[p % 8]; return { x: x * r, z: z * r }; });
const side = (seat) => (seat === 0 ? 1 : -1);
/** Where a coin is: on its point, in its owner's trough, or in the trough of whoever took it. */
function where(seat, piece, at, g) {
  if (at >= 0) return { ...SPOT[at], y: FACE + 0.01, own: true };
  const other = g.seats.find((s) => s !== seat) ?? 1 - seat, owner = at === HAND ? seat : other, guest = owner === seat ? other : seat, d = side(owner);
  const hand = g.at[owner]?.filter((p) => p === HAND).length ?? 0, won = g.lost[guest].length, gap = Math.min(1.45, REACH * 2 / Math.max(1, hand + won - 1));
  const x = at === HAND ? REACH - g.at[seat].slice(0, piece).filter((p) => p === HAND).length * gap : g.lost[seat].indexOf(piece) * gap - REACH;
  return { x: x * d, z: TROUGH.z * d, y: FACE - 0.33, s: Math.min(0.9, gap / 1.58), own: true };
}

/* ---------- what it is made of ---------- */

let looks = null; const polish = (o) => new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.08, ...o });
const stadium = (a, b, z) => { const q = new THREE.Path(); q.moveTo(-a + b, z - b); q.lineTo(a - b, z - b); q.absarc(a - b, z, b, -Math.PI / 2, Math.PI / 2); q.lineTo(-a + b, z + b); q.absarc(-a + b, z, b, Math.PI / 2, Math.PI * 1.5); return q; };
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

/* ---------- coins ---------- */

let coin = null; const skins = [];
/** Turned and lacquered, with two pale rings let in. */
function makePiece(dye) {
  coin ||= {
    body: turned(round([[0, 0], [0.7, 0, 0.06], [0.78, 0.13, 0.12], [0.735, 0.31, 0.1], [0.6, 0.335, 0.03], [0.57, 0.295, 0.02], [0.53, 0.33, 0.03], [0.34, 0.35, 0.03], [0.31, 0.31, 0.02], [0.27, 0.345, 0.03], [0, 0.37]], 4), 48),
    rings: fuse([[new THREE.TorusGeometry(0.665, 0.028, 8, 48).rotateX(Math.PI / 2), 0, 0.322, 0], [new THREE.TorusGeometry(0.31, 0.024, 8, 32).rotateX(Math.PI / 2), 0, 0.325, 0]]), pale: polish({ color: '#fff0cf', roughness: 0.4 }),
  };
  skins[dye] ||= polish({ color: LACQUER[dye], roughness: 0.3, clearcoatRoughness: 0.05 });
  const m = mesh(coin.body.clone(), skins[dye]); m.add(mesh(coin.rings, coin.pale), grounding(2.1)); return m;
}

/* ---------- the board ---------- */

export const board = {
  half: HALF, deep: DEEP, deck: true, bare: true, turns: true, tip: 80, wideTip: 80, die: 1, piece: 1, film: 1.08, where, makePiece,
  makeDie: () => new THREE.Group(),
  async fetch() { const [own, tray] = await Promise.all([pictures(new URL('../img/look/', import.meta.url).href, ['face', 'walnut', 'walnut-n']), trayLooks()]); looks = { ...own, ...tray }; },
  room: (gl) => studio(gl, { sun: [-6, 9.5, -5], reach: 19 }),
  /** Each player's trough is on their own side; on a wide screen the board lies across it, with mine on the right. */
  turnFor: (seat, view) => (seat === 1 ? Math.PI : 0) + (view.land ? Math.PI / 2 : 0),

  build(view) {
    const g = view.group, wood = rosewood(looks), brass = new THREE.MeshStandardMaterial({ color: '#dcae58', metalness: 1, roughness: 0.27 }), add = (shape, m, x = 0, y = 0, z = 0) => { const o = mesh(shape, m, x, y, z); g.add(o); return o; };
    view.face = FACE; view.high = FACE + 0.34;
    const s = new THREE.Shape(); s.moveTo(-WIDE, -LONG); s.lineTo(WIDE, -LONG); s.lineTo(WIDE, LONG); s.lineTo(-WIDE, LONG); s.closePath(); for (const e of [-1, 1]) s.holes.push(stadium(TROUGH.w, TROUGH.r, e * TROUGH.z));
    const slab = cut(s, 0.42, 0, 1, 32), P = slab.attributes.position, U = slab.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) / WIDE / 2 + 0.5, 0.5 - P.getZ(i) / LONG / 2);
    add(slab, polish({ map: looks.face, color: looks.face ? '#fff' : '#f3eee2', roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.1, envMapIntensity: 0.7 }), 0, FACE - 0.42, 0);
    const lip = new THREE.Shape(stadium(TROUGH.w + 0.05, TROUGH.r + 0.05, 0).getPoints(32)); lip.holes.push(new THREE.Path(stadium(TROUGH.w - 0.03, TROUGH.r - 0.03, 0).getPoints(32)));
    const cloth = new THREE.MeshStandardMaterial({ map: looks.hide, normalMap: looks['hide-n'], color: looks.hide ? '#fff' : '#1e3e34', roughness: 0.8 });
    for (const e of [-1, 1]) { add(new THREE.PlaneGeometry(TROUGH.w * 2, TROUGH.r * 2).rotateX(-Math.PI / 2), cloth, 0, FACE - 0.34, e * TROUGH.z); add(cut(lip, 0.03, 0.015, 1, 32), brass, 0, FACE, e * TROUGH.z); }
    add(rail(round([[7.34, -0.1], [7.35, 0.24, 0.04], [7.42, 0.34, 0.05], [7.7, 0.34, 0.1], [7.9, 0.18, 0.14], [7.9, -1, 0.16], [7.72, -1.5]], 5)), wood, 0, FACE, 0); add(rail([[7.5, 0.32], [7.5, 0.356], [7.56, 0.356], [7.56, 0.32]]), brass, 0, FACE, 0);
    const top = mesh(planks(90, 13, 6.7, rng(9)), new THREE.MeshStandardMaterial({ map: looks.walnut, normalMap: looks['walnut-n'], color: looks.walnut ? '#fff' : '#2a160c', roughness: 0.5, envMapIntensity: 0.55 })); top.castShadow = false; view.scene.add(top);

    // What lights up: a bar along a line of three, and rings, dots and pale coins for what can be done.
    const halo = document.createElement('canvas'); halo.width = 256; halo.height = 64; { const q = halo.getContext('2d'), px = q.createImageData(256, 64); for (let i = 0; i < 64; i++) for (let j = 0; j < 256; j++) { const k = Math.max(0, 1 - Math.hypot(Math.max(0, Math.abs(j - 127.5) - 100) / 28, Math.abs(i - 31.5) / 32)); px.data.set([255, 176, 26, 235 * k * k], (i * 256 + j) * 4); } q.putImageData(px, 0, 0); }
    const plain = (color, o = {}) => new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, ...o }), glowing = plain('#fff', { map: new THREE.CanvasTexture(halo), depthWrite: false });
    this.bars = [0, 1].map(() => { const b = new THREE.Group(), h = new THREE.Mesh(new THREE.PlaneGeometry(1, 2.7).rotateX(-Math.PI / 2), glowing.clone()), c = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 0.24), plain(GOLD)); h.position.y = 0.012; h.renderOrder = 1; c.position.y = 0.03; b.add(h, c); b.visible = false; g.add(b); return b; });
    const many = (shape, m) => Array.from({ length: 24 }, () => { const o = new THREE.Mesh(shape, m); o.visible = false; g.add(o); return o; });
    this.dots = many(new THREE.CylinderGeometry(0.27, 0.27, 0.03, 28), this.ink = plain('#000', { opacity: 0.62 })); this.rims = many(new THREE.TorusGeometry(0.9, 0.055, 10, 48).rotateX(Math.PI / 2), plain(GOLD));
    this.marks = many(new THREE.TorusGeometry(0.98, 0.095, 10, 56).rotateX(Math.PI / 2), plain('#12100e')); this.ghosts = many(makePiece(0).geometry, this.pale = new THREE.MeshStandardMaterial({ roughness: 0.5, transparent: true, opacity: 0.5 }));
    this.held = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.1, 12, 56).rotateX(Math.PI / 2), plain(GOLD)); this.held.visible = false; g.add(this.held);
    this.listen(view);
  },

  /* ---------- a step of the game ---------- */

  laid(view, g) { this.clear(view); this.light(g.phase === 'move' && g.todo === 'take' ? g.made : []); },
  light(lines, k = 1) {
    this.bars.forEach((b, i) => {
      const l = lines[i]; b.visible = !!l; if (!l) return; const a = SPOT[l[0]], c = SPOT[l[2]], long = Math.hypot(c.x - a.x, c.z - a.z);
      b.position.set((a.x + c.x) / 2, FACE + 0.01, (a.z + c.z) / 2); b.rotation.y = Math.abs(c.z - a.z) > Math.abs(c.x - a.x) ? Math.PI / 2 : 0; b.children[0].scale.x = (long + 2.6) * k; b.children[1].scale.x = long * k; for (const o of b.children) o.material.opacity = k;
    });
  },
  async play(view, ev, before, after) {
    if (!['place', 'slide', 'take'].includes(ev.k)) return;
    const owner = ev.k === 'take' ? rival(before, ev.seat) : ev.seat, key = `${owner}:${ev.piece}`, m = view.pieces.get(key), to = view.spots(after).get(key), dist = Math.hypot(m.position.x - to.v.x, m.position.z - to.v.z);
    if (ev.k === 'take') {
      const { bars } = this; view.tween(260, (t) => { for (const b of bars) for (const o of b.children) o.material.opacity = 1 - t; if (t === 1) this.light([]); });
      navigator.vibrate?.(30); await view.slide(m, to.v, 480, 2.6, to.s); view.sound.thud(); return;
    }
    await view.slide(m, to.v, ev.k === 'place' ? 320 : dist > 2.6 ? 380 : dist < 0.7 ? 110 : 230, ev.k === 'place' ? 1.5 : dist > 4.3 ? 1.5 : 0.22, to.s); view.sound.tap();
    if (!ev.made) return;
    view.sound.home(); navigator.vibrate?.([30, 40, 30]); for (const l of after.made) view.sparkle({ x: SPOT[l[1]].x, y: FACE + 0.3, z: SPOT[l[1]].z }, 18);
    await view.tween(420, (t) => this.light(after.made, 1 - (1 - t) ** 3));
  },

  /* ---------- choosing ---------- */

  /** Show what can be done. Answers a list for the keyboard: [{id, text, at}]. */
  choose(view, g, can, pick) {
    this.clear(view); const seat = g.turn, dye = view.dyes[seat]; this.now = { g, can, pick, seat, sel: null }; this.ink.color.set(LACQUER[dye]); this.pale.color.set(LACQUER[dye]);
    for (const [k, p] of view.spots(g)) { const m = view.pieces.get(k); m.position.copy(p.v); m.scale.setScalar(p.s); }
    if (g.todo === 'place') can.forEach((p, i) => this.put(this.dots[i], p, 0.02));
    else if (g.todo === 'take') can.forEach((p, i) => this.put(this.marks[i], p, 0.12));
    else { this.movable().forEach((p, i) => this.put(this.rims[i], p, 0.05)); if (this.movable().length === 1) this.select(view, this.movable()[0]); }
    view.dirty = true;
    return can.map((c) => { const [from, to] = g.todo === 'slide' ? slideOf(c) : [c, c], s = SPOT[to]; return { id: c, text: g.todo === 'slide' ? `Slide ${NAMES[from]} to ${NAMES[to]}` : `${g.todo === 'take' ? 'Take' : 'Place on'} ${NAMES[to]}`, at: new V(s.x, FACE, s.z) }; });
  },
  put(o, p, up) { o.position.set(SPOT[p].x, FACE + up, SPOT[p].z); o.visible = true; },
  movable() { return [...new Set(this.now.can.map((c) => slideOf(c)[0]))]; },
  coinAt(view, p) { const { g, seat } = this.now, i = g.at[seat].indexOf(p); return view.pieces.get(`${seat}:${i}`); },
  /** Lift this coin and show where it can go. */
  select(view, p) {
    const w = this.now; if (w.sel !== null) this.coinAt(view, w.sel).position.y = FACE + 0.01; for (const o of this.ghosts) o.visible = false; w.sel = p; this.held.visible = p !== null; view.dirty = true; if (p === null) return;
    this.coinAt(view, p).position.y = FACE + 0.3; this.held.position.set(SPOT[p].x, FACE + 0.3, SPOT[p].z); w.can.filter((c) => slideOf(c)[0] === p).forEach((c, i) => { this.put(this.ghosts[i], slideOf(c)[1], 0.01); this.ghosts[i].scale.setScalar(0.88); });
  },
  clear(view) {
    if (!this.bars) return; const w = this.now; if (w && w.sel !== null && !this.drag?.on) this.coinAt(view, w.sel).position.y = FACE + 0.01;
    this.now = this.drag = null; for (const o of [...this.dots, ...this.rims, ...this.marks, ...this.ghosts, this.held]) o.visible = false; view.dirty = true;
  },
  /** The place on the board under a finger, in the board's own measure. */
  under(view, x, y) { const r = view.holder.getBoundingClientRect(), a = new V((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2, 0.5).unproject(view.cam), o = view.cam.position; a.sub(o); return view.group.worldToLocal(a.multiplyScalar((FACE + 0.15 - o.y) / a.y).add(o)); },
  nearest(list, v, reach) { let best = null, near = reach; for (const p of list) { const d = Math.hypot(SPOT[p].x - v.x, SPOT[p].z - v.z); if (d < near) { near = d; best = p; } } return best; },

  /** A finger comes down: choose straight away, or take hold of a coin to drag it. */
  tap(view, x, y) {
    const w = this.now; if (!w) return false; const v = this.under(view, x, y), { g, can, seat, pick } = w, wide = 1.3;
    if (g.todo === 'take') {
      const p = this.nearest(can, v, wide), on = points(g), all = this.nearest(on.flatMap((s, i) => (s === rival(g, seat) ? [i] : [])), v, wide); if (p !== null && p === all) { pick(p); return true; }
      if (all !== null) view.onHint?.('That coin is in a daadi, so it\'s safe'); return false;
    }
    if (g.todo === 'place') {
      if (Math.abs(v.z - TROUGH.z * side(seat)) < 1.2) { const i = g.at[seat].lastIndexOf(HAND); this.hold(view, view.pieces.get(`${seat}:${i}`), x, y, (p) => (can.includes(p) ? p : null)); return true; }
      const p = this.nearest(can, v, wide); if (p !== null) { pick(p); return true; } return false;
    }
    const p = this.nearest(SPOT.map((_, i) => i), v, wide); if (p === null) return false;
    if (w.sel !== null && can.includes(w.sel * 24 + p)) { pick(w.sel * 24 + p); return true; }
    if (this.movable().includes(p)) { this.select(view, p); this.hold(view, this.coinAt(view, p), x, y, (to) => (can.includes(p * 24 + to) ? p * 24 + to : null)); return true; }
    if (points(g)[p] === seat) view.onHint?.('That coin has nowhere to go'); return false;
  },
  hold(view, m, x, y, choice) { this.drag = { m, x, y, choice, home: m.position.clone(), size: m.scale.x, on: false }; },
  listen(view) {
    const nearTo = (e) => { const v = this.under(view, e.clientX, e.clientY); return { v, p: this.nearest(SPOT.map((_, i) => i), v, 1.35) }; };
    addEventListener('pointermove', (e) => {
      const d = this.drag; if (!d || !this.now || !e.isPrimary) return; if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 9) return;
      if (!d.on) { d.on = true; this.held.visible = false; d.m.scale.setScalar(1.06); } const { v } = nearTo(e); d.m.position.set(v.x, FACE + 0.75, v.z); view.dirty = true;
    });
    const done = (drop) => (e) => {
      const d = this.drag; if (!d || !e.isPrimary) return; if (!d.on) { this.drag = null; return; }
      const { p } = nearTo(e), c = drop && p !== null ? d.choice(p) : null; if (c !== null && this.now) { this.now.pick(c); return; }
      this.drag = null; const w = this.now; view.slide(d.m, d.home, 200, 0, d.size).then(() => { if (w && this.now === w && w.sel !== null) this.select(view, w.sel); });
    };
    addEventListener('pointerup', done(true)); addEventListener('pointercancel', done(false));
  },
};
const PLACES = ['far left', 'far middle', 'far right', 'right middle', 'near right', 'near middle', 'near left', 'left middle'];
/** What each point is called, for anyone who can't see the board. */
export const NAMES = Array.from({ length: 24 }, (_, p) => `${['outer', 'middle', 'inner'][Math.floor(p / 8)]} square, ${PLACES[p % 8]}`);
