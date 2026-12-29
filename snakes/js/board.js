// The Snakes and Ladders board: a hundred cut stones in a teak box, lashed cane ladders and real snakes, on an old mossy floor.

import { THREE, rng, lerp, canvas, texture } from '../../shared/board/table.js';
import { studio, pictures, mesh, round, turned, cut, block, moulding, fuse, shaded, grounding, seatDish } from '../../shared/board/studio.js';
import { LADDERS, SNAKES, LAST } from './rules.js';
import { Snake } from './snake.js';

const V = THREE.Vector3, TAU = Math.PI * 2;
/** The middle of a square: 1 is near left, and the rows run back and forth. */
export const middle = (n) => { const r = Math.floor((n - 1) / 10), c = (n - 1) % 10; return { x: (r % 2 ? 9 - c : c) - 4.5, z: 4.5 - r }; };
// Heights above the floor: the tops of the stones, and the top of the box round them.
const FACE = 1.05, RIM = 1.2, WIDE = 10.4, SEATS = ['#b3151f', '#e8a30c', '#0e7a3c', '#1450a8'];

/* ---------- the carving ---------- */

/** Every shape that stays still, gathered by what it is made of. */
export function carve() {
  const r = rng(8), of = { stone: [], teak: [], brass: [], gold: [], red: [], pit: [], cane: [], rung: [], cord: [] };
  of.teak.push([moulding(round([[5.02, 0.72], [5.03, 1.12, 0.03], [5.1, 1.2, 0.04], [5.62, 1.2, 0.1], [5.85, 1.04, 0.16], [5.85, 0.72, 0.1], [5.75, 0.64, 0.05], [5.75, 0.32, 0.05], [5.91, 0.22, 0.1], [5.91, 0]], 4), 0.09, 1.1)]);
  const bead = new THREE.SphereGeometry(0.05, 8, 5), plate = block(0.82, 0.22, 0.82, 0.06, 2), boss = new THREE.SphereGeometry(0.17, 16, 10);
  for (let k = 0; k < 4; k++) for (let j = 0; j < 42; j++) { const x = (j - 20.5) * 0.245, a = k * Math.PI / 2, z = 5.2; of.brass.push([bead, x * Math.cos(a) + z * Math.sin(a), RIM, -x * Math.sin(a) + z * Math.cos(a)]); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) of.brass.push([plate, x * 5.48, 1.15, z * 5.48], [boss, x * 5.48, 1.24, z * 5.48]);
  of.pit.push([new THREE.PlaneGeometry(10.2, 10.2).rotateX(-Math.PI / 2), 0, 0.74, 0]);
  // Each stone is set by hand, so no two are quite level.
  for (let n = 1; n < LAST; n++) {
    const m = middle(n), g = block(0.968, 0.5, 0.968, 0.045, 2); g.rotateX((r() - 0.5) * 0.012).rotateZ((r() - 0.5) * 0.012); const P = g.attributes.position, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) U.setXY(i, (P.getX(i) + m.x + 5) / 10, 1 - (P.getZ(i) + m.z + 5) / 10); of.stone.push([g, m.x, FACE - 0.265 + r() * 0.03, m.z]);
  }
  // The hundredth: a gilded sun on red enamel.
  const m = middle(LAST), ray = (long) => { const p = new THREE.Shape(); p.moveTo(0.24, 0.05); p.lineTo(long, 0); p.lineTo(0.24, -0.05); return cut(p, 0.03, 0.01, 1, 1); }, rays = [ray(0.45), ray(0.37)];
  of.red.push([block(0.97, 0.56, 0.97, 0.05, 2), m.x, FACE - 0.25, m.z]); for (let i = 0; i < 16; i++) of.gold.push([rays[i % 2], m.x, FACE + 0.02, m.z, i / 16 * TAU]);
  of.gold.push([turned(round([[0.25, 0], [0.2, 0.05, 0.03], [0, 0.05]], 4), 32), m.x, FACE + 0.04, m.z]);
  // Ladders: cane rails, let-in rungs, lashed with red cord and capped with brass.
  const W = 0.27, rung = new THREE.CylinderGeometry(0.047, 0.047, W * 2 + 0.24, 10).rotateZ(Math.PI / 2), tie = new THREE.TorusGeometry(0.089, 0.017, 5, 12), cap = new THREE.CylinderGeometry(0.086, 0.086, 0.12, 14).rotateX(Math.PI / 2);
  for (const [a, b] of LADDERS) {
    const A = middle(a), B = middle(b), dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz) + 0.62, turn = Math.atan2(dx, dz), c = Math.cos(turn), s = Math.sin(turn), n = Math.max(3, Math.round(L / 0.46)), y = FACE + 0.105, u0 = r() * 5, rail = new THREE.CapsuleGeometry(0.075, L - 0.1, 5, 12).rotateX(Math.PI / 2);
    const put = (kind, g, x, h, z, uv) => of[kind].push([g, (A.x + B.x) / 2 + x * c + z * s, y + h, (A.z + B.z) / 2 - x * s + z * c, turn, uv]);
    for (const q of [1, -1]) { put('cane', rail, q * W, 0, 0, (u, v) => [v * L * 0.35 + u0 + q, u]); for (const e of [-1, 1]) put('brass', cap, q * W, 0, e * (L / 2 - 0.1)); }
    for (let i = 0; i < n; i++) { const z = lerp(-L / 2 + 0.3, L / 2 - 0.3, i / (n - 1)); put('rung', rung, 0, 0.062, z, (u, v) => [v * 0.3 + i * 0.37, u]); for (const q of [1, -1]) for (const k of [-0.05, 0, 0.05]) put('cord', tie, q * W, 0.012, z + k); }
  }
  return Object.fromEntries(Object.entries(of).map(([k, list]) => [k, shaded(fuse(list), WIDE)]));
}
/** The top of the cane at a point, for a snake to lie over. */
function cane(x, z, w) { for (const [a, b] of LADDERS) { const A = middle(a), B = middle(b), dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz), t = ((x - A.x) * dx + (z - A.z) * dz) / L, off = Math.abs((x - A.x) * dz - (z - A.z) * dx) / L; if (t > -0.35 - w && t < L + 0.35 + w && off < 0.34 + w) return 0.215; } return 0; }

/* ---------- what it is made of ---------- */

let looks = null, brass = null;
const soft = (o) => new THREE.MeshPhysicalMaterial({ clearcoat: 0.6, clearcoatRoughness: 0.3, ...o }), slope = (k) => new THREE.Vector2(k, k);
function materials() {
  const L = looks, ao = L['board-ao']; if (ao) ao.channel = 1; const shade = { aoMap: ao, aoMapIntensity: 1 }; brass = new THREE.MeshStandardMaterial({ color: '#c0913f', metalness: 1, roughness: 0.32 });
  const wood = { map: L.cane, normalMap: L['cane-n'], normalScale: slope(0.6) };
  return {
    stone: new THREE.MeshStandardMaterial({ map: L.stones, normalMap: L['stones-n'], normalScale: slope(1), roughness: 0.62, envMapIntensity: 0.6, color: L.stones ? '#fff' : '#d9c9a4', ...shade }),
    teak: soft({ map: L.teak, normalMap: L['teak-n'], normalScale: slope(0.7), roughness: 0.46, clearcoat: 0.35, color: L.teak ? '#fff' : '#4a2a14' }), brass,
    gold: new THREE.MeshStandardMaterial({ color: '#e0ac45', metalness: 1, roughness: 0.26 }), red: soft({ color: '#8c1220', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 }), pit: new THREE.MeshStandardMaterial({ color: '#120c07', roughness: 1 }),
    cane: soft({ ...wood, roughness: 0.44, color: L.cane ? '#fff' : '#d9ac57' }), rung: soft({ ...wood, roughness: 0.5, clearcoat: 0.4, color: '#e6c79a' }), cord: new THREE.MeshStandardMaterial({ color: '#8f1d22', roughness: 0.9 }),
  };
}

/* ---------- pieces and die ---------- */

/** A little turned explorer: coat, scarf, face and hat. */
let man = null; const coats = [];
function makePiece(seat) {
  man ||= (() => {
    const hat = [[0.225, 0.955], ...Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI / 2; return [0.215 * Math.cos(a), 1.0 + 0.165 * Math.sin(a)]; })];
    return {
      coat: fuse([[turned(round([[0.4, 0, 0.02], [0.42, 0.08, 0.04], [0.34, 0.15, 0.05], [0.27, 0.4, 0.2], [0.24, 0.62, 0.12], [0.1, 0.72]], 5), 36)], [turned(hat, 32)]]),
      sand: fuse([[new THREE.TorusGeometry(0.15, 0.055, 10, 28).rotateX(Math.PI / 2), 0, 0.7, 0], [turned(round([[0.12, 0.905], [0.36, 0.9, 0.02], [0.37, 0.925, 0.012], [0.225, 0.965, 0.03], [0.12, 0.965]], 4), 36)]]),
      face: new THREE.SphereGeometry(0.2, 26, 18).translate(0, 0.88, 0), band: new THREE.CylinderGeometry(0.222, 0.228, 0.05, 32, 1, true).translate(0, 0.99, 0), foot: turned(round([[0.38, 0], [0.435, 0, 0.012], [0.435, 0.05, 0.02], [0.38, 0.055]], 2), 36),
      sandy: new THREE.MeshStandardMaterial({ color: '#e9d3a4', roughness: 0.6 }), skin: soft({ color: '#a8683c', roughness: 0.45, clearcoat: 0.4 }), dark: new THREE.MeshStandardMaterial({ color: '#3a1f10', roughness: 0.5 }),
    };
  })();
  coats[seat] ||= soft({ color: SEATS[seat], roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 });
  const m = mesh(man.coat, coats[seat]); m.add(mesh(man.sand, man.sandy), mesh(man.face, man.skin), mesh(man.band, man.dark), mesh(man.foot, brass), grounding(1.25)); return m;
}
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
/** Pale wood with burnt pips. The faces are where the shared die has them: 1 up, 6 down, 2 and 5 to the sides, 3 and 4 front and back. */
function makeDie(size) {
  const d = mesh(block(1, 1, 1, 0.13, 4), soft({ color: '#ecd9b0', roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.14 })), dot = new THREE.SphereGeometry(0.105, 16, 8).scale(1, 0.12, 1), M = new THREE.Matrix4(), E = new THREE.Euler(), ink = new THREE.MeshStandardMaterial({ color: '#2a1208', roughness: 0.4 });
  for (const [n, x, y, z] of [[1, 0, 0, 0], [6, Math.PI, 0, 0], [2, 0, 0, -Math.PI / 2], [5, 0, 0, Math.PI / 2], [3, Math.PI / 2, 0, 0], [4, -Math.PI / 2, 0, 0]]) { const p = new THREE.Mesh(fuse(PIPS[n].map(([a, b]) => [dot, a * 0.24, 0.5, b * 0.24])).applyMatrix4(M.makeRotationFromEuler(E.set(x, y, z))), ink); p.receiveShadow = true; d.add(p); }
  d.scale.setScalar(size); return d;
}

/* ---------- places ---------- */

/** On each square, the spot with the most room between the snakes and ladders. */
const stand = new Map();
function findRoom(snakes) {
  const things = [...snakes.flatMap((s) => Array.from({ length: 60 }, (_, i) => { const p = s.spine.getPointAt(i / 59); return [p.x, p.z, s.girth(i / 59 * s.long).w + 0.05]; })), ...LADDERS.flatMap(([a, b]) => { const A = middle(a), B = middle(b), n = 40; return Array.from({ length: n }, (_, i) => [lerp(A.x, B.x, i / (n - 1)), lerp(A.z, B.z, i / (n - 1)), 0.36]); })];
  for (let n = 1; n <= LAST; n++) {
    const m = middle(n); let best = m, room = -9;
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const x = m.x + i * 0.08, z = m.z + j * 0.08; let d = 0.42; for (const [a, b, w] of things) d = Math.min(d, Math.hypot(a - x, b - z) - w); const score = d - Math.hypot(i, j) * 0.012; if (score > room) { room = score; best = { x, z }; } }
    stand.set(n, best);
  }
}
/** Before the first throw everyone waits on the near edge of the box. */
const where = (seat, piece, at) => (at === 0 ? { x: -4.35 + seat * 0.86, z: 5.44, y: RIM + 0.005, s: 0.72, own: true } : { ...(stand.get(at) || middle(at)) });

const HOLD = 0.4;                                        // how high the throwing stone stands, for a die of one
export const board = {
  half: 5.92, die: 1, piece: 0.86, spread: 0.85, film: 1, ring: '#ffe9b8', where, makePiece, makeDie,
  async fetch() { looks = await pictures(new URL('../img/look/', import.meta.url).href, ['stones', 'stones-n', 'teak', 'teak-n', 'cane', 'cane-n', 'flags', 'flags-n', 'mamba', 'mamba-n', 'naja', 'naja-n', 'board-ao']); },
  room: (gl) => studio(gl, { sun: [-5, 7.8, -5.5], reach: 11.5, back: '#0c0f0a', warm: '#ffe2ae', sky: '#dfeee2', earth: '#2c3322' }),
  build(view) {
    const M = materials(), g = view.group; view.face = FACE; view.high = RIM;
    for (const [k, shape] of Object.entries(carve())) { const o = mesh(shape, M[k]); o.castShadow = k !== 'stone' && k !== 'pit'; o.userData.shade = k === 'stone' || k === 'pit' ? 'take' : 'cast'; g.add(o); }
    // Its number, on the sun.
    const c = canvas(128, 128, (q) => { q.fillStyle = '#5a0a14'; q.font = '800 59px "Anek Latin"'; if ('fontStretch' in q) q.fontStretch = 'condensed'; q.textAlign = 'center'; q.fillText(LAST, 64, 84); }), m = middle(LAST), n = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: texture(c), transparent: true, roughness: 0.5 })); n.position.set(m.x, FACE + 0.1, m.z); g.add(n);
    this.snakes = SNAKES.map(([a, b], i) => { const s = new Snake(middle(a), middle(b), i, looks, cane); s.group.position.y = FACE + 0.005; s.body.userData.shade = s.head.children[0].userData.shade = 'cast'; g.add(s.group); return s; }); findRoom(this.snakes);

    // Old flagstones with moss in the joints, the shade that gathers under the box, and a few fallen leaves.
    const floor = new THREE.MeshStandardMaterial({ map: looks.flags, normalMap: looks['flags-n'], normalScale: slope(1.1), roughness: 0.88, envMapIntensity: 0.4, color: looks.flags ? '#fff' : '#4c4a3e' }); for (const t of [floor.map, floor.normalMap]) if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.offset.set(0.5, 0.5); }
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(84, 84).rotateX(-Math.PI / 2), floor); ground.receiveShadow = true; view.scene.add(ground);
    const u = canvas(256, 256, (q) => { q.shadowColor = '#000'; q.shadowBlur = 26; q.shadowOffsetX = 512; q.fillRect(-512 + 42, 42, 172, 172); }), under = new THREE.Mesh(new THREE.PlaneGeometry(17.4, 17.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(u), transparent: true, opacity: 0.9, depthWrite: false })); under.position.y = 0.01; view.scene.add(under);
    const r = rng(8), leaf = new THREE.PlaneGeometry(0.6, 1.1, 4, 8), P = leaf.attributes.position; for (let k = 0; k < P.count; k++) { const Y = P.getY(k) / 0.55, w = 0.26 * Math.abs(Math.sin(Math.min(1, Math.max(0, Y * 0.5 + 0.5)) ** 0.8 * Math.PI)), X = P.getX(k) / 0.3; P.setXYZ(k, X * w, Y * 0.55, Math.abs(X) * 0.09 + Y * Y * 0.05); } leaf.computeVertexNormals(); leaf.rotateX(-Math.PI / 2);
    const fallen = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ roughness: 0.65, side: THREE.DoubleSide }), 22), X = new THREE.Matrix4(), Q = new THREE.Quaternion(), tint = new THREE.Color(), DRY = ['#7a4a18', '#9c6a1e', '#5c6b22', '#8a3a14'];
    for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1, z = -13 + r() * 27, near = Math.abs(z) < 7.2, k = 0.8 + r() * 0.5; Q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.3, r() * 6, (r() - 0.5) * 0.3)); fallen.setMatrixAt(i, X.compose(new V(near ? s * (6.6 + r() * 5) : s * (3 + r() * 9), 0.05, z), Q, new V(k, k, k))); fallen.setColorAt(i, tint.set(DRY[i % 4])); } fallen.castShadow = fallen.receiveShadow = true; fallen.frustumCulled = false; view.scene.add(fallen);
    // Leaves high overhead, never seen, dapple the light round the edges.
    const high = new THREE.InstancedMesh(leaf, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, depthWrite: false }), 200), way = view.sun.position.clone().normalize(), CL = [[-13, -10], [-9.5, 6], [10, -9], [13.5, 3], [-12, 13], [10, 13]];
    for (let i = 0; i < 200; i++) { const [cx, cz] = CL[i % CL.length], a = r() * TAU, d = Math.sqrt(r()) * 4.6, k = 1 + r() * 0.8; Q.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)); high.setMatrixAt(i, X.compose(new V(cx + Math.cos(a) * d, 0, cz + Math.sin(a) * d).addScaledVector(way, 13 + r() * 3), Q, new V(k * 1.3, k, k))); } high.castShadow = true; high.frustumCulled = false; view.scene.add(high);
    // A cut stone to throw on.
    const dish = this.dish = new THREE.Group(); dish.add(mesh(turned(round([[1.62, 0], [1.52, 0.4, 0.07], [1.24, 0.4, 0.05], [1.18, 0.3, 0.05], [0, 0.3]], 5), 56), new THREE.MeshStandardMaterial({ color: '#8c7f66', normalMap: looks['cane-n'], normalScale: slope(0.8), roughness: 0.7, envMapIntensity: 0.6 }))); view.scene.add(dish);
  },
  placed(view) { this.lift = seatDish(view, this.dish, 1.62) * HOLD * 0.75; },
  under() { return this.dish?.visible ? this.lift : 0; },
  /** Thirty pictures a second is plenty for a snake at rest. */
  live(view, now) { if (view.calm || now - (this.was || 0) < 30) return false; this.was = now; for (const s of this.snakes) s.look(now / 1000); return true; },
  async play(view, ev) {
    if (ev.k !== 'roll') return;
    const { seat, from, foot, to } = ev, key = `${seat}:0`; if (foot === from) return;
    await view.hop(key, Array.from({ length: foot - from }, (_, i) => (i === foot - from - 1 && foot !== to ? middle(foot) : where(seat, 0, from + i + 1))));
    if (to > foot) {
      const a = middle(foot), b = middle(to), n = Math.max(3, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 0.52)), m = view.pieces.get(key);
      for (let i = 1; i <= n; i++) { await view.slide(m, new V(lerp(a.x, b.x, i / n), view.face + 0.21, lerp(a.z, b.z, i / n)), 130, 0.16); view.sound.rung(i); }
    } else if (to < foot) {
      const s = this.snakes[SNAKES.findIndex(([a]) => a === foot)], m = view.pieces.get(key), start = m.position.clone(); view.sound.hiss(1.3); navigator.vibrate?.(60);
      await view.tween(420, (t) => { s.roused = Math.sin(t * Math.PI / 2); m.position.y = view.face + s.roused * 0.5; });
      await view.tween(1150 + s.long * 170, (t) => { const e = t * t * (3 - 2 * t), d = e * s.long, q = s.at(d), top = s.girth(d); s.roused = 1 - clampUp(t * 3); m.position.set(lerp(start.x, q.p.x, Math.min(1, t * 5)), view.face + q.p.y + top.h * Math.min(1, t * 6), lerp(start.z, q.p.z, Math.min(1, t * 5))); m.rotation.set(0, e * 9, 0); });
      m.rotation.y = 0; s.roused = 0; view.sound.tap();
    }
    if (to === LAST) { view.sound.home(); const w = middle(LAST); view.sparkle({ x: w.x, y: FACE + 0.4, z: w.z }, 40); }
  },
};
const clampUp = (t) => Math.min(1, Math.max(0, t));
