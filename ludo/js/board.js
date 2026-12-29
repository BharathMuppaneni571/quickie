// The Ludo board: enamel and stone tiles set in a rosewood frame with brass, on a walnut table, and where every piece stands.

import { THREE, rng } from '../../shared/board/table.js';
import { studio, pictures, mesh, round, turned, cut, block, moulding, fuse, shaded, inward, planks, grounding, seatDish } from '../../shared/board/studio.js';
import { CORNER, HOME, SAFE, square } from './rules.js';

const TAU = Math.PI * 2, run = (a, b) => Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => a + Math.sign(b - a) * i);
/** The track, clockwise from red's start, as [column, row] from the far left of fifteen by fifteen. */
export const TRACK = [...run(1, 5).map((x) => [x, 6]), ...run(5, 0).map((y) => [6, y]), [7, 0], ...run(0, 5).map((y) => [8, y]), ...run(9, 14).map((x) => [x, 6]), [14, 7], ...run(14, 9).map((x) => [x, 8]), ...run(9, 14).map((y) => [8, y]), [7, 14], ...run(14, 9).map((y) => [6, y]), ...run(5, 0).map((x) => [x, 8]), [0, 7], [0, 6]];
const LANE = [run(1, 5).map((x) => [x, 7]), run(1, 5).map((y) => [7, y]), run(13, 9).map((x) => [x, 7]), run(13, 9).map((y) => [7, y])];
const YARD = [[0, 0], [9, 0], [9, 9], [0, 9]], SEATS = [[1.75, 1.75], [3.25, 1.75], [1.75, 3.25], [3.25, 3.25]], INWARD = [[-1, 0], [0, -1], [1, 0], [0, 1]];
/** Enamel for each seat, and by corner: far left, far right, near right, near left. */
const ENAMEL = ['#b3151f', '#e8a30c', '#0e7a3c', '#1450a8'], PAINT = [0, 1, 2, 3].map((c) => ENAMEL[CORNER.indexOf(c)]);
// Heights from the bottom of the frame: the bed, the bottom of a yard, the top of the tiles.
const FLOOR = 1.45, BOWL = FLOOR + 0.055, FACE = FLOOR + 0.2, WIDE = 18.4;

/* ---------- the carving ---------- */

/** Every shape of the board, gathered by what it is made of. */
export function carve() {
  const r = rng(5), of = { stone: [], ivory: [], brass: [], ebony: [], rose: [], glaze0: [], glaze1: [], glaze2: [], glaze3: [] }, y = FLOOR;
  const rounded = (q, w, rad) => { q.moveTo(-w + rad, -w); q.lineTo(w - rad, -w); q.absarc(w - rad, -w + rad, rad, -Math.PI / 2, 0); q.lineTo(w, w - rad); q.absarc(w - rad, w - rad, rad, 0, Math.PI / 2); q.lineTo(-w + rad, w); q.absarc(-w + rad, w - rad, rad, Math.PI / 2, Math.PI); q.lineTo(-w, -w + rad); q.absarc(-w + rad, -w + rad, rad, Math.PI, Math.PI * 1.5); return q; };
  const star = (R, q, n, h, b) => { const s = new THREE.Shape(); for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU - Math.PI / 2, d = i % 2 ? q : R; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d); } return cut(s, h, b, 2, 1); };
  const vein = () => { const a = r() * 5, b = r() * 5; return (u, v) => [u * 0.24 + a, v * 0.24 + b]; };

  // The frame, a line of brass let into it, and brass on its corners.
  of.rose.push([moulding(round([[7.5, -0.2], [7.52, 0.34, 0.03], [7.62, 0.42, 0.04], [8.35, 0.42, 0.16], [8.85, 0.26, 0.28], [8.85, -0.9, 0.3], [8.5, -1.45]], 5), 0.05, 1.3), 0, y, 0]);
  of.brass.push([moulding([[7.86, 0.4], [7.86, 0.434], [7.95, 0.434], [7.95, 0.4]], 0.1, 1), 0, y, 0]);
  const plate = new THREE.Shape(); plate.moveTo(0, 0); plate.lineTo(1.35, 0); plate.quadraticCurveTo(0.5, 0.5, 0, 1.35); plate.closePath();
  for (const x of [-1, 1]) for (const z of [-1, 1]) of.brass.push([cut(plate, 0.03, 0.02), x * 8.62, y + 0.405, z * 8.62, x < 0 ? (z < 0 ? -Math.PI / 2 : 0) : (z < 0 ? Math.PI : Math.PI / 2)]);
  of.ebony.push([new THREE.PlaneGeometry(15.2, 15.2).rotateX(-Math.PI / 2), 0, y - 0.02, 0]);

  // The way round, the coloured lanes, stars where nobody can be sent back, and arrows home.
  const tile = block(0.955, 0.34, 0.955, 0.055, 2), safe = star(0.33, 0.15, 5, 0.012, 0.014), arrow = new THREE.Shape(); arrow.moveTo(0.2, 0); arrow.lineTo(-0.12, 0.2); arrow.lineTo(-0.03, 0); arrow.lineTo(-0.12, -0.2); arrow.closePath(); const point = cut(arrow, 0.012, 0.012);
  TRACK.forEach(([x, z], i) => { const j = SAFE.indexOf(i), own = j >= 0 && j % 2 === 0; of[own ? `glaze${j / 2}` : 'stone'].push([tile, x - 7, FACE - 0.17 + (r() - 0.5) * 0.012, z - 7, 0, own ? undefined : vein()]); if (j >= 0) of[own ? 'ivory' : 'brass'].push([safe, x - 7, FACE + 0.005, z - 7]); });
  LANE.forEach((row, i) => row.forEach(([x, z]) => { const [dx, dz] = INWARD[i]; of[`glaze${i}`].push([tile, x - 7, FACE - 0.17, z - 7]); of.ivory.push([point, x - 7, FACE + 0.004, z - 7, Math.atan2(dz, -dx)]); }));

  // Four yards: a raised block round a sunken bowl, with a ringed place for each piece.
  const body = rounded(new THREE.Shape(), 2.97, 0.12); body.holes.push(new THREE.Path().absarc(0, 0, 2.18, 0, TAU, true)); const slab = cut(body, 0.26, 0.055, 3, 40), wall = inward(new THREE.CylinderGeometry(2.18, 2.18, 0.36, 64, 1, true));
  const line = rounded(new THREE.Shape(), 2.72, 0.1); line.holes.push(rounded(new THREE.Path(), 2.68, 0.08)); const inlay = cut(line, 0.012, 0, 1, 4), lip = new THREE.TorusGeometry(2.18, 0.05, 10, 72).rotateX(Math.PI / 2), ring = new THREE.TorusGeometry(0.5, 0.045, 8, 40).rotateX(Math.PI / 2), pad = new THREE.CylinderGeometry(0.47, 0.47, 0.03, 32);
  const leaf = new THREE.Shape(); leaf.moveTo(0.08, 0); leaf.quadraticCurveTo(0.3, 0.13, 0.52, 0); leaf.quadraticCurveTo(0.3, -0.13, 0.08, 0); const petal = cut(leaf, 0.006, 0.006, 1, 6), ground = new THREE.CircleGeometry(2.2, 64).rotateX(-Math.PI / 2);
  YARD.forEach(([X, Z], i) => {
    const x = X - 4.5, z = Z - 4.5, own = of[`glaze${i}`], a = r() * 5, b = r() * 5;
    own.push([slab, x, y, z], [wall, x, y + 0.18, z]); of.brass.push([lip, x, y + 0.36, z], [inlay, x, y + 0.265, z]); of.stone.push([ground, x, y + 0.03, z, 0, (u, v) => [u * 1.1 + a, v * 1.1 + b]]);
    for (let k = 0; k < 8; k++) (k % 2 ? of.brass : own).push([petal, x, y + 0.032, z, k / 8 * TAU]);
    for (const [p, q] of SEATS) { own.push([pad, x + p - 2.5, y + 0.04, z + q - 2.5]); of.brass.push([ring, x + p - 2.5, y + 0.05, z + q - 2.5]); }
  });

  // Home: four wedges round a brass sun.
  const wedge = new THREE.Shape(); wedge.moveTo(0.09, 0); wedge.lineTo(1.47, 1.39); wedge.lineTo(1.47, -1.39); wedge.closePath(); const part = cut(wedge, 0.3, 0.05, 3);
  INWARD.forEach(([dx, dz], i) => of[`glaze${i}`].push([part, 0, y - 0.1, 0, Math.atan2(-dz, dx)]));
  of.brass.push([turned(round([[0.44, -0.02], [0.42, 0.02], [0.3, 0.09, 0.06], [0, 0.1]], 5), 40), 0, FACE, 0], [star(0.72, 0.4, 16, 0.02, 0.02), 0, FACE, 0]);
  return Object.fromEntries(Object.entries(of).map(([k, parts]) => [k, shaded(fuse(parts), WIDE)]));
}
export const SPREAD = WIDE;

/* ---------- what it is made of ---------- */

let looks = null, brass = null, rosewood = null;
const polish = (o) => new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.08, ...o });
function materials() {
  const L = looks, ao = L['board-ao']; if (ao) ao.channel = 1; const shade = { aoMap: ao, aoMapIntensity: 1 }, slope = (k) => new THREE.Vector2(k, k);
  brass = new THREE.MeshStandardMaterial({ color: '#d0a04a', metalness: 1, roughness: 0.24 });
  rosewood = polish({ map: L.rose, normalMap: L['rose-n'], normalScale: slope(0.5), roughness: 0.34, color: L.rose ? '#fff' : '#4a1a0e' });
  return {
    stone: polish({ map: L.stone, normalMap: L['stone-n'], roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.12, color: L.stone ? '#fff' : '#efe2c6', ...shade }),
    ivory: new THREE.MeshStandardMaterial({ color: '#fbf1dc', roughness: 0.3 }), brass, rose: rosewood, ebony: new THREE.MeshStandardMaterial({ color: '#0d0806', roughness: 0.7 }),
    ...Object.fromEntries(PAINT.map((c, i) => [`glaze${i}`, polish({ color: c, roughness: 0.32, clearcoatRoughness: 0.06, ...shade })])),
  };
}

/* ---------- pieces and die ---------- */

const PAWN = round([[0, 0], [0.41, 0, 0.02], [0.43, 0.09, 0.05], [0.37, 0.2, 0.06], [0.24, 0.32, 0.1], [0.155, 0.62, 0.15], [0.175, 0.76]], 6), COLLAR = round([[0.1, 0.74], [0.285, 0.755, 0.03], [0.285, 0.825, 0.03], [0.1, 0.84]], 4), FOOT = round([[0.36, 0], [0.445, 0, 0.015], [0.445, 0.055, 0.02], [0.36, 0.06]], 2);
let pawn = null; const skins = [];
function makePiece(seat) {
  pawn ||= { body: fuse([[turned(PAWN, 40)], [new THREE.SphereGeometry(0.245, 32, 20), 0, 1.03, 0]]), trim: fuse([[turned(COLLAR, 40)], [turned(FOOT, 40)]]) };
  skins[seat] ||= polish({ map: looks[`pawn${seat}`], color: looks[`pawn${seat}`] ? '#fff' : ENAMEL[seat], roughness: 0.34, clearcoatRoughness: 0.04 });
  const m = mesh(pawn.body, skins[seat]); m.add(mesh(pawn.trim, brass), grounding(1.35)); return m;
}
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
const INK = '#1a1210', PIP = ['#c20f1c', '#d98a00', '#0a7a38', '#0f4fb4'];
/** Ivory, with drilled pips in the colour of whoever is throwing. The faces are where the shared die has them: 1 up, 6 down, 2 and 5 to the sides, 3 and 4 front and back. */
function makeDie(size) {
  const at = [[1, 0, 0, 0], [6, Math.PI, 0, 0], [2, 0, 0, -Math.PI / 2], [5, 0, 0, Math.PI / 2], [3, Math.PI / 2, 0, 0], [4, -Math.PI / 2, 0, 0]], d = mesh(block(1, 1, 1, 0.17, 4), polish({ color: '#f6ead2', roughness: 0.34, clearcoatRoughness: 0.05 })), dot = (R) => new THREE.SphereGeometry(R, 16, 8).scale(1, 0.12, 1), M = new THREE.Matrix4(), E = new THREE.Euler();
  const ink = d.ink = polish({ color: INK, roughness: 0.25 });
  for (const [n, x, y, z] of at) { const g = fuse(PIPS[n].map(([a, b]) => [dot(n === 1 ? 0.15 : 0.105), a * 0.24, 0.5, b * 0.24])).applyMatrix4(M.makeRotationFromEuler(E.set(x, y, z))); const p = new THREE.Mesh(g, ink); p.receiveShadow = true; d.add(p); }
  d.scale.setScalar(size); return d;
}

/* ---------- places ---------- */

/** Where a piece stands at this place on its way. */
function where(seat, piece, at) {
  const c = CORNER[seat];
  if (at < 0) { const [X, Y] = YARD[c], [a, b] = SEATS[piece]; return { x: X + a - 7, y: BOWL, z: Y + b - 7, own: true }; }
  if (at === HOME) { const [dx, dz] = INWARD[c], o = (piece - 1.5) * 0.46; return { x: dx * 1.12 + dz * o, y: FACE + 0.05, z: dz * 1.12 + dx * o, s: 0.62, own: true }; }
  const [x, z] = at > 50 ? LANE[c][at - 51] : TRACK[square(seat, at)]; return { x: x - 7, z: z - 7 };
}
const HOLD = 0.135 / 1.36;          // how thick the dish is under the die, for a die of one

export const board = {
  half: 8.85, die: 1.35, piece: 1.16, film: 1, ring: '#ffe9b8', where, makePiece, makeDie,
  async fetch() { looks = await pictures(new URL('../img/look/', import.meta.url).href, ['stone', 'stone-n', 'rose', 'rose-n', 'walnut', 'walnut-n', 'hide', 'hide-n', 'pawn0', 'pawn1', 'pawn2', 'pawn3', 'board-ao']); },
  room: (gl) => studio(gl, { sun: [-6, 7.8, -5], reach: 17 }),
  build(view) {
    const M = materials(), g = view.group; view.face = FACE; view.high = FLOOR + 0.42;
    for (const [k, shape] of Object.entries(carve())) { const o = mesh(shape, M[k]); o.castShadow = k === 'rose' || k.startsWith('glaze') || k === 'stone'; o.userData.shade = 'take'; g.add(o); }
    // The table, and the shade that gathers where the board stands on it.
    const r = rng(9), top = mesh(planks(90, 9, 6.7, r), new THREE.MeshStandardMaterial({ map: looks.walnut, normalMap: looks['walnut-n'], color: looks.walnut ? '#fff' : '#2a160c', roughness: 0.5, envMapIntensity: 0.55 })); top.castShadow = false; view.scene.add(top);
    const c = document.createElement('canvas'); c.width = c.height = 256; const q = c.getContext('2d'); q.shadowColor = '#000'; q.shadowBlur = 26; q.shadowOffsetX = 512; q.fillRect(-512 + 42, 42, 172, 172); const under = new THREE.Mesh(new THREE.PlaneGeometry(26, 26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.85, depthWrite: false })); under.position.y = 0.01; view.scene.add(under);
    // A dish to throw into.
    const dish = this.dish = new THREE.Group(); dish.add(mesh(turned(round([[2.62, 0], [2.5, 0.62, 0.12], [2.18, 0.62, 0.1], [2, 0.12, 0.1], [0, 0.12]], 5), 64), rosewood), mesh(new THREE.TorusGeometry(2.33, 0.05, 10, 72).rotateX(Math.PI / 2), brass, 0, 0.63, 0), mesh(new THREE.CircleGeometry(2, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: looks.hide, normalMap: looks['hide-n'], normalScale: new THREE.Vector2(0.35, 0.35), color: looks.hide ? '#fff' : '#1e3e34', roughness: 0.75 }), 0, 0.135, 0)); for (const o of dish.children) o.geometry.scale(1 / 1.36, 1 / 1.36, 1 / 1.36), o.position.divideScalar(1.36); view.scene.add(dish);
  },
  /** The dish goes under the die wherever there is room for it. */
  placed(view) { this.lift = seatDish(view, this.dish, 2.62 / 1.36) * HOLD; },
  /** The die belongs to this player now. */
  owner(view, seat) { view.die.ink.color.set(seat === null ? INK : PIP[seat]); },
  under() { return this.dish?.visible ? this.lift : 0; },
  /** Turn the board so that this player's corner is near them, on the left. */
  turnFor: (seat) => ((CORNER[seat] + 1) % 4) * Math.PI / 2,
  async play(view, ev) {
    if (ev.k !== 'move') return;
    const { seat, piece, from, to, out } = ev, key = `${seat}:${piece}`;
    await view.hop(key, from < 0 ? [where(seat, piece, 0)] : run(from + 1, to).map((at) => where(seat, piece, at)));
    if (out.length) {
      view.sound.thud(); navigator.vibrate?.(40);
      await Promise.all(out.map(([s, i]) => { const w = where(s, i, -1); return view.slide(view.pieces.get(`${s}:${i}`), new THREE.Vector3(w.x, w.y, w.z), 620, 3.2, view.set.piece); }));
      view.sound.tap();
    }
    if (to === HOME) { view.sound.home(); const w = where(seat, piece, HOME); view.sparkle({ x: w.x, y: FACE, z: w.z }); }
  },
};
