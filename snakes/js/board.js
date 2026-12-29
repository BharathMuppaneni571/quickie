// The Snakes and Ladders board: Vaikuntapali, 132 painted tiles with small moving pictures, in a teak box on an old mossy floor, with cane ladders and real snakes.

import { THREE, rng, lerp, canvas, texture } from '../../shared/board/table.js';
import { studio, pictures, mesh, round, turned, block, fuse, shaded, grounding } from '../../shared/board/studio.js';
import { trayLooks, makeDie, dye, makeTray, rosewood } from '../../shared/board/die.js';
import { LADDERS, SNAKES, LAST } from './rules.js';
import { Snake } from './snake.js';

const V = THREE.Vector3, TAU = Math.PI * 2, COLS = 11, ROWS = 12;
/** The middle of a square: 1 is near left, and the rows run back and forth. */
export const middle = (n) => { const r = Math.floor((n - 1) / COLS), c = (n - 1) % COLS; return { x: (r % 2 ? COLS - 1 - c : c) - 5, z: 6.36 - r }; };
// The painted board: how wide and deep it is, and how deep the row of arches at its far end.
const WIDTH = COLS, DEPTH = 13.72, TOP = DEPTH - ROWS;
// Heights above the floor: the tops of the tiles, and the top of the box round them.
const FACE = 1.05, RIM = 1.2, WIDE = 14, SEATS = ['#b3151f', '#e8a30c', '#0e7a3c', '#1450a8'];

/** Where each ladder stands: its two ends, each moved a little so that the numbers beside it stay clear. */
export const NUDGE = [[-0.16, -0.07, 0.15, 0.14], [0.12, -0.11, -0.23, 0.08], [0.12, 0.01, -0.08, 0.15], [0.22, 0.04, -0.24, 0.13], [-0.24, 0, 0.2, 0.12], [0.25, -0.05, -0.15, 0.1], [0.07, -0.11, -0.25, -0.07], [0.09, 0.05, -0.2, -0.16], [0.25, -0.17, 0.1, 0.18], [0.25, 0.07, -0.2, 0.18]];
const ladder = (i) => { const A = middle(LADDERS[i][0]), B = middle(LADDERS[i][1]), [a, b, c, d] = NUDGE[i]; return [{ x: A.x + a, z: A.z + b }, { x: B.x + c, z: B.z + d }]; };

/* ---------- the carving ---------- */

/** Every shape that stays still, gathered by what it is made of. */
export function carve() {
  const r = rng(8), of = { tile: [], teak: [], brass: [], pit: [], cane: [], rung: [], cord: [] }, X = WIDTH / 2, Z = DEPTH / 2;
  // The box: four moulded sides, mitred, and brass on the corners.
  const edge = round([[0.02, 0.72], [0.03, 1.12, 0.02], [0.07, 1.2, 0.03], [0.24, 1.2, 0.06], [0.34, 1.06, 0.08], [0.34, 0.6, 0.06], [0.4, 0.3, 0.06], [0.4, 0]], 4);
  const side = (long, half) => { const g = new THREE.BufferGeometry(), P = [], U = [], I = []; edge.forEach(([o, y], i) => { for (const q of [-1, 1]) { P.push(q * (long + o), y, half + o); U.push(q * (long + o) * 0.1, i * 0.05); } if (i) { const a = i * 2; I.push(a - 2, a, a - 1, a - 1, a, a + 1); } }); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); const flat = g.toNonIndexed(); flat.computeVertexNormals(); return flat; };
  for (const k of [0, 2]) of.teak.push([side(X, Z), 0, 0, 0, k * Math.PI / 2]); for (const k of [1, 3]) of.teak.push([side(Z, X), 0, 0, 0, k * Math.PI / 2]);
  const bead = new THREE.SphereGeometry(0.034, 8, 5), plate = block(0.42, 0.22, 0.42, 0.05, 2), boss = new THREE.SphereGeometry(0.095, 16, 10);
  for (const q of [-1, 1]) { for (let j = 0; j < 44; j++) of.brass.push([bead, (j - 21.5) * 0.24, RIM, q * (Z + 0.15)]); for (let j = 0; j < 55; j++) of.brass.push([bead, q * (X + 0.15), RIM, (j - 27) * 0.24]); for (const w of [-1, 1]) of.brass.push([plate, q * (X + 0.2), 1.15, w * (Z + 0.2)], [boss, q * (X + 0.2), 1.24, w * (Z + 0.2)]); }
  of.pit.push([new THREE.PlaneGeometry(WIDTH + 0.2, DEPTH + 0.2).rotateX(-Math.PI / 2), 0, 0.74, 0]);
  // Painted tiles, each a little loose in its place, and the arches in one long piece.
  const paint = (g, x, z) => { const P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, (P.getX(i) + x) / WIDTH + 0.5, 0.5 - (P.getZ(i) + z) / DEPTH); of.tile.push([g, x, FACE - 0.25, z]); };
  for (let n = 1; n <= LAST; n++) { const m = middle(n); paint(block(0.975, 0.5, 0.975, 0.035, 2), m.x, m.z); }
  paint(block(WIDTH - 0.03, 0.5, TOP - 0.03, 0.04, 2), 0, (TOP - DEPTH) / 2);
  // Ladders: cane rails, let-in rungs, lashed with red cord and capped with brass.
  const W = 0.18, rung = new THREE.CylinderGeometry(0.036, 0.036, W * 2 + 0.17, 10).rotateZ(Math.PI / 2), tie = new THREE.TorusGeometry(0.069, 0.014, 5, 12), cap = new THREE.CylinderGeometry(0.067, 0.067, 0.1, 14).rotateX(Math.PI / 2);
  for (const i of LADDERS.keys()) {
    const [A, B] = ladder(i), dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz) + 0.42, turn = Math.atan2(dx, dz), c = Math.cos(turn), s = Math.sin(turn), n = Math.max(3, Math.round(L / 0.42)), y = FACE + 0.08, u0 = r() * 5, rail = new THREE.CapsuleGeometry(0.057, L - 0.1, 5, 12).rotateX(Math.PI / 2);
    const put = (kind, g, x, h, z, uv) => of[kind].push([g, (A.x + B.x) / 2 + x * c + z * s, y + h, (A.z + B.z) / 2 - x * s + z * c, turn, uv]);
    for (const q of [1, -1]) { put('cane', rail, q * W, 0, 0, (u, v) => [v * L * 0.35 + u0 + q, u]); for (const e of [-1, 1]) put('brass', cap, q * W, 0, e * (L / 2 - 0.1)); }
    for (let i = 0; i < n; i++) { const z = lerp(-L / 2 + 0.3, L / 2 - 0.3, i / (n - 1)); put('rung', rung, 0, 0.062, z, (u, v) => [v * 0.3 + i * 0.37, u]); for (const q of [1, -1]) for (const k of [-0.05, 0, 0.05]) put('cord', tie, q * W, 0.012, z + k); }
  }
  return Object.fromEntries(Object.entries(of).map(([k, list]) => [k, shaded(fuse(list), WIDE)]));
}
/** The top of the cane at a point, for a snake to lie over. */
function cane(x, z, w) { for (const i of LADDERS.keys()) { const [A, B] = ladder(i), dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz), t = ((x - A.x) * dx + (z - A.z) * dz) / L, off = Math.abs((x - A.x) * dz - (z - A.z) * dx) / L; if (t > -0.35 - w && t < L + 0.35 + w && off < 0.27 + w) return 0.17; } return 0; }

/* ---------- what it is made of ---------- */

let looks = null, brass = null;
const soft = (o) => new THREE.MeshPhysicalMaterial({ clearcoat: 0.6, clearcoatRoughness: 0.3, ...o }), slope = (k) => new THREE.Vector2(k, k);
function materials() {
  const L = looks; brass = new THREE.MeshStandardMaterial({ color: '#c0913f', metalness: 1, roughness: 0.32 });
  const wood = { map: L.cane, normalMap: L['cane-n'], normalScale: slope(0.6) };
  return {
    tile: soft({ map: L.base, color: '#f2ece0', roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.22, envMapIntensity: 0.55 }),
    teak: soft({ map: L.teak, normalMap: L['teak-n'], normalScale: slope(0.7), roughness: 0.46, clearcoat: 0.35, color: L.teak ? '#fff' : '#4a2a14' }), brass,
    pit: new THREE.MeshStandardMaterial({ color: '#120c07', roughness: 1 }),
    cane: soft({ ...wood, roughness: 0.44, color: L.cane ? '#fff' : '#d9ac57' }), rung: soft({ ...wood, roughness: 0.5, clearcoat: 0.4, color: '#e6c79a' }), cord: new THREE.MeshStandardMaterial({ color: '#8f1d22', roughness: 0.9 }),
  };
}

/* ---------- the pictures that move ---------- */

let motions = []; const tick = { value: 0 };
/** Each moving part of a picture is one small card just above its tile. The graphics chip turns, slides and swells them all from the time alone. */
function moving(tile) {
  const n = motions.length, A = (k) => new Float32Array(n * 4 * k), pos = A(3), nor = A(3), uv = A(2), pivot = A(4), turn = A(3), slide = A(4), swell = A(4), clip = A(4), idx = [], SIZE = looks.sheet?.image?.width || 2048;
  motions.forEach((m, i) => {
    const [x0, y0, x1, y1, px, py, u0, v0, u1, v1, deg, hz, ph, spin] = m, X = (v) => v - WIDTH / 2, Z = (v) => v - DEPTH / 2;
    [[x0, y0, u0, v0], [x1, y0, u1, v0], [x1, y1, u1, v1], [x0, y1, u0, v1]].forEach(([x, y, u, v], j) => {
      const k = i * 4 + j; pos.set([X(x), FACE + 0.004 + i * 1.5e-5, Z(y)], k * 3); nor.set([0, 1, 0], k * 3); uv.set([u / SIZE, 1 - v / SIZE], k * 2); pivot.set([X(px), Z(py), spin, 0], k * 4);
      turn.set([deg * Math.PI / 180, hz, ph], k * 3); slide.set(m.slice(14, 18), k * 4); swell.set(m.slice(18, 22), k * 4); clip.set([X(m[22]), Z(m[23]), X(m[24]), Z(m[25])], k * 4);
    }); const k = i * 4; idx.push(k, k + 3, k + 1, k + 1, k + 3, k + 2);
  });
  const g = new THREE.BufferGeometry(); for (const [k, a, w] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['pivot', pivot, 4], ['turn', turn, 3], ['slide', slide, 4], ['swell', swell, 4], ['clip', clip, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, w)); g.setIndex(idx);
  const m = new THREE.MeshPhysicalMaterial({ map: looks.sheet, color: tile.color, transparent: true, depthWrite: false, roughness: tile.roughness, clearcoat: tile.clearcoat, clearcoatRoughness: tile.clearcoatRoughness, envMapIntensity: tile.envMapIntensity });
  m.onBeforeCompile = (s) => {
    s.uniforms.tick = tick;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform float tick; attribute vec4 pivot, slide, swell, clip; attribute vec3 turn; varying vec2 spot; varying vec4 edge;
      float wave(float hz, float at) { return sin((hz * tick + at) * 6.2831853); }`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vec2 q = (position.xz - pivot.xy) * (1.0 + swell.xy * wave(swell.z, swell.w)); float a = turn.x * wave(turn.y, turn.z) + mod(pivot.z * tick, 1.0) * 6.2831853, c = cos(a), d = sin(a);
      transformed.xz = pivot.xy + vec2(q.x * c - q.y * d, q.x * d + q.y * c) + slide.xy * wave(slide.z, slide.w); spot = transformed.xz; edge = clip;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 spot; varying vec4 edge;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (spot.x < edge.x || spot.y < edge.y || spot.x > edge.z || spot.y > edge.w) discard;');
  };
  const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.frustumCulled = false; o.renderOrder = 1; return o;
}

/* ---------- pieces ---------- */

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

/* ---------- places ---------- */

/** On each square, the spot with the most room between the snakes and ladders. */
const stand = new Map();
function findRoom(snakes) {
  const things = [...snakes.flatMap((s) => Array.from({ length: 60 }, (_, i) => { const p = s.spine.getPointAt(i / 59); return [p.x, p.z, s.girth(i / 59 * s.long).w + 0.05]; })), ...LADDERS.flatMap((_, i) => { const [A, B] = ladder(i), n = 40; return Array.from({ length: n }, (_, i) => [lerp(A.x, B.x, i / (n - 1)), lerp(A.z, B.z, i / (n - 1)), 0.36]); })];
  for (let n = 1; n <= LAST; n++) {
    const m = middle(n); let best = m, room = -9;
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const x = m.x + i * 0.08, z = m.z + j * 0.08; let d = 0.42; for (const [a, b, w] of things) d = Math.min(d, Math.hypot(a - x, b - z) - w); const score = d - Math.hypot(i, j) * 0.012; if (score > room) { room = score; best = { x, z }; } }
    stand.set(n, best);
  }
}
/** Before the first throw everyone waits on the near edge of the box. */
const where = (seat, piece, at) => (at === 0 ? { x: -4.8 + seat * 0.86, z: DEPTH / 2 + 0.17, y: RIM + 0.005, s: 0.6, own: true } : { ...(stand.get(at) || middle(at)) });

export const board = {
  half: 5.9, deep: 7.26, deck: true, die: 1.12, piece: 0.84, spread: 0.85, film: 1, ring: '#ffe9b8', where, makePiece, makeDie,
  async fetch() { const [own, tray] = await Promise.all([pictures(new URL('../img/look/', import.meta.url).href, ['teak', 'teak-n', 'cane', 'cane-n', 'flags', 'flags-n', 'mamba', 'mamba-n', 'naja', 'naja-n']), trayLooks()]), at = new URL('../img/board/', import.meta.url).href, art = await pictures(at, ['base', 'sheet']); looks = { ...own, ...tray, ...art }; motions = await (await fetch(`${at}parts.json?r=1`)).json(); },
  room: (gl) => studio(gl, { sun: [-5, 7.8, -5.5], reach: 13.5, back: '#0c0f0a', warm: '#ffe2ae', sky: '#dfeee2', earth: '#2c3322' }),
  build(view) {
    const M = materials(), g = view.group; view.face = FACE; view.high = RIM;
    for (const [k, shape] of Object.entries(carve())) { const o = mesh(shape, M[k]); o.castShadow = k !== 'tile' && k !== 'pit'; o.userData.shade = k === 'tile' || k === 'pit' ? 'take' : 'cast'; g.add(o); }
    this.parts = moving(M.tile); g.add(this.parts);
    this.snakes = SNAKES.map(([a, b], i) => { const s = new Snake(middle(a), middle(b), i, looks, cane); s.group.position.y = FACE + 0.005; s.body.userData.shade = s.head.children[0].userData.shade = 'cast'; g.add(s.group); return s; }); findRoom(this.snakes);

    // Old flagstones with moss in the joints, the shade that gathers under the box, and a few fallen leaves.
    const floor = new THREE.MeshStandardMaterial({ map: looks.flags, normalMap: looks['flags-n'], normalScale: slope(1.1), roughness: 0.88, envMapIntensity: 0.4, color: looks.flags ? '#fff' : '#4c4a3e' }); for (const t of [floor.map, floor.normalMap]) if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.offset.set(0.5, 0.5); }
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(84, 84).rotateX(-Math.PI / 2), floor); ground.receiveShadow = true; view.scene.add(ground);
    const u = canvas(256, 256, (q) => { q.shadowColor = '#000'; q.shadowBlur = 26; q.shadowOffsetX = 512; q.fillRect(-512 + 42, 42, 172, 172); }), under = new THREE.Mesh(new THREE.PlaneGeometry(18.4, 21.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(u), transparent: true, opacity: 0.9, depthWrite: false })); under.position.y = 0.01; view.scene.add(under);
    const r = rng(8), leaf = new THREE.PlaneGeometry(0.6, 1.1, 4, 8), P = leaf.attributes.position; for (let k = 0; k < P.count; k++) { const Y = P.getY(k) / 0.55, w = 0.26 * Math.abs(Math.sin(Math.min(1, Math.max(0, Y * 0.5 + 0.5)) ** 0.8 * Math.PI)), X = P.getX(k) / 0.3; P.setXYZ(k, X * w, Y * 0.55, Math.abs(X) * 0.09 + Y * Y * 0.05); } leaf.computeVertexNormals(); leaf.rotateX(-Math.PI / 2);
    const fallen = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ roughness: 0.65, side: THREE.DoubleSide }), 22), X = new THREE.Matrix4(), Q = new THREE.Quaternion(), tint = new THREE.Color(), DRY = ['#7a4a18', '#9c6a1e', '#5c6b22', '#8a3a14'];
    for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1, z = -13 + r() * 27, near = Math.abs(z) < 9, k = 0.8 + r() * 0.5; Q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.3, r() * 6, (r() - 0.5) * 0.3)); fallen.setMatrixAt(i, X.compose(new V(near ? s * (7.4 + r() * 5) : s * (3 + r() * 9), 0.05, z), Q, new V(k, k, k))); fallen.setColorAt(i, tint.set(DRY[i % 4])); } fallen.castShadow = fallen.receiveShadow = true; fallen.frustumCulled = false; view.scene.add(fallen);
    // Leaves high overhead, never seen, dapple the light round the edges.
    const high = new THREE.InstancedMesh(leaf, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, depthWrite: false }), 200), way = view.sun.position.clone().normalize(), CL = [[-13, -10], [-9.5, 6], [10, -9], [13.5, 3], [-12, 13], [10, 13]];
    for (let i = 0; i < 200; i++) { const [cx, cz] = CL[i % CL.length], a = r() * TAU, d = Math.sqrt(r()) * 4.6, k = 1 + r() * 0.8; Q.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)); high.setMatrixAt(i, X.compose(new V(cx + Math.cos(a) * d, 0, cz + Math.sin(a) * d).addScaledVector(way, 13 + r() * 3), Q, new V(k * 1.3, k, k))); } high.castShadow = true; high.frustumCulled = false; view.scene.add(high);
    this.tray = makeTray(view, looks, brass, rosewood(looks), 0.7);
  },
  placed() { this.tray.seat(); },
  under() { return this.tray?.lift ?? 0; },
  owner: dye,
  /** Thirty pictures a second is plenty for a snake at rest. */
  live(view, now) { if (view.calm || now - (this.was || 0) < 30) return false; this.was = now; for (const s of this.snakes) s.look(now / 1000); tick.value = now / 1000; return true; },
  async play(view, ev, before, after) {
    if (ev.k !== 'roll') return;
    const { seat, from, foot, to } = ev, key = `${seat}:0`, m = view.pieces.get(key);
    // Not the number that lets it in: the piece shakes its head and stays where it is.
    if (foot === from) { if (from === 0) await view.tween(380, (t) => { m.rotation.y = Math.sin(t * Math.PI * 4) * 0.6 * (1 - t); }); return; }
    await view.hop(key, Array.from({ length: foot - from }, (_, i) => (i === foot - from - 1 && foot !== to ? middle(foot) : where(seat, 0, from + i + 1))));
    if (from === 0 && after.enter) { view.sound.guard(); view.sparkle({ ...where(seat, 0, 1), y: FACE + 0.4 }, 16); }
    if (to > foot) {
      const [a, b] = ladder(LADDERS.findIndex(([q]) => q === foot)), n = Math.max(3, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 0.52));
      for (let i = 1; i <= n; i++) { await view.slide(m, new V(lerp(a.x, b.x, i / n), view.face + 0.21, lerp(a.z, b.z, i / n)), 130, 0.16); view.sound.rung(i); }
    } else if (to < foot) {
      const s = this.snakes[SNAKES.findIndex(([a]) => a === foot)], start = m.position.clone(); view.sound.hiss(1.3); navigator.vibrate?.(60);
      await view.tween(420, (t) => { s.roused = Math.sin(t * Math.PI / 2); m.position.y = view.face + s.roused * 0.5; });
      await view.tween(1150 + s.long * 170, (t) => { const e = t * t * (3 - 2 * t), d = e * s.long, q = s.at(d), top = s.girth(d); s.roused = 1 - clampUp(t * 3); m.position.set(lerp(start.x, q.p.x, Math.min(1, t * 5)), view.face + q.p.y + top.h * Math.min(1, t * 6), lerp(start.z, q.p.z, Math.min(1, t * 5))); m.rotation.set(0, e * 9, 0); });
      m.rotation.y = 0; s.roused = 0; view.sound.tap();
    }
    if (to === LAST) { view.sound.home(); const w = middle(LAST); view.sparkle({ x: w.x, y: FACE + 0.4, z: w.z }, 40); }
  },
};
const clampUp = (t) => Math.min(1, Math.max(0, t));
