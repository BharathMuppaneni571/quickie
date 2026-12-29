// The Ludo board: enamel and stone tiles set in a rosewood frame with brass, on a walnut table, and where every piece stands.

import { THREE, rng } from '../../shared/board/table.js';
import { studio, pictures, mesh, round, turned, cut, block, moulding, fuse, shaded, inward, planks, grounding } from '../../shared/board/studio.js';
import { trayLooks, makeDie, dye, makeTray, rosewood } from '../../shared/board/die.js';
import { CORNER, HOME, SAFE, square } from './rules.js';

const TAU = Math.PI * 2, run = (a, b) => Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => a + Math.sign(b - a) * i);
/** The track, clockwise from red's start, as [column, row] from the far left of fifteen by fifteen. */
export const TRACK = [...run(1, 5).map((x) => [x, 6]), ...run(5, 0).map((y) => [6, y]), [7, 0], ...run(0, 5).map((y) => [8, y]), ...run(9, 14).map((x) => [x, 6]), [14, 7], ...run(14, 9).map((x) => [x, 8]), ...run(9, 14).map((y) => [8, y]), [7, 14], ...run(14, 9).map((y) => [6, y]), ...run(5, 0).map((x) => [x, 8]), [0, 7], [0, 6]];
const LANE = [run(1, 5).map((x) => [x, 7]), run(1, 5).map((y) => [7, y]), run(13, 9).map((x) => [x, 7]), run(13, 9).map((y) => [7, y])];
const YARD = [[0, 0], [9, 0], [9, 9], [0, 9]], SEATS = [[1.75, 1.75], [3.25, 1.75], [1.75, 3.25], [3.25, 3.25]], INWARD = [[-1, 0], [0, -1], [1, 0], [0, 1]];
/** The four enamels: red, yellow, green, blue. Each corner takes the colour of whoever plays from it. */
const ENAMEL = ['#b3151f', '#e8a30c', '#0e7a3c', '#1450a8'];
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
  of.rose.push([moulding(round([[7.5, -0.2], [7.52, 0.34, 0.03], [7.58, 0.42, 0.04], [7.88, 0.42, 0.1], [8.08, 0.28, 0.14], [8.08, -0.9, 0.16], [7.9, -1.45]], 5), 0.05, 1.3), 0, y, 0]);
  of.brass.push([moulding([[7.68, 0.4], [7.68, 0.434], [7.74, 0.434], [7.74, 0.4]], 0.1, 1), 0, y, 0]);
  const plate = new THREE.Shape(); plate.moveTo(0, 0); plate.lineTo(0.72, 0); plate.quadraticCurveTo(0.27, 0.27, 0, 0.72); plate.closePath();
  for (const x of [-1, 1]) for (const z of [-1, 1]) of.brass.push([cut(plate, 0.03, 0.02), x * 7.99, y + 0.405, z * 7.99, x < 0 ? (z < 0 ? -Math.PI / 2 : 0) : (z < 0 ? Math.PI : Math.PI / 2)]);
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

/* ---------- tiles that give way ---------- */

// For each of the fifteen by fifteen squares: a colour, and how far it is pressed just now. The whole board is a few big shapes, so the graphics chip looks each corner's square up here.
const GRID = 15, pressed = new Float32Array(GRID * GRID * 4), dips = new THREE.DataTexture(pressed, GRID, GRID, THREE.RGBAFormat, THREE.FloatType), shade = new THREE.Color();
/** Press the tile at x, z, 0 to 1. It sinks, draws in and takes some of this colour. Below 0 it stands proud. */
function press(x, z, by, colour) { const i = (Math.round(z + 7) * GRID + Math.round(x + 7)) * 4; if (colour) { shade.set(colour); pressed[i] = shade.r; pressed[i + 1] = shade.g; pressed[i + 2] = shade.b; } pressed[i + 3] = by; dips.needsUpdate = true; }
function giving(m) {
  m.onBeforeCompile = (s) => {
    s.uniforms.dips = { value: dips };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform highp sampler2D dips; varying vec4 vDip;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vDip = vec4(0.0); ivec2 cell = ivec2(floor(position.xz + 7.5));
      if (cell.x >= 0 && cell.y >= 0 && cell.x < ${GRID} && cell.y < ${GRID}) { vDip = texelFetch(dips, cell, 0); vec2 mid = vec2(cell) - 7.0; transformed.y -= vDip.a * 0.2; transformed.xz = mid + (position.xz - mid) * (1.0 - vDip.a * 0.2); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vDip;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vDip.rgb, clamp(vDip.a, 0.0, 1.0) * 0.85);');
  };
  m.customProgramCacheKey = () => 'giving'; return m;
}

/* ---------- what it is made of ---------- */

let looks = null, brass = null, wood = null;
const polish = (o) => new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.08, ...o });
function materials() {
  const L = looks, ao = L['board-ao']; if (ao) ao.channel = 1; const shade = { aoMap: ao, aoMapIntensity: 1 }, slope = (k) => new THREE.Vector2(k, k);
  brass = new THREE.MeshStandardMaterial({ color: '#d0a04a', metalness: 1, roughness: 0.24 });
  wood = rosewood(L);
  return {
    stone: giving(polish({ map: L.stone, normalMap: L['stone-n'], roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.12, color: L.stone ? '#fff' : '#efe2c6', ...shade })),
    ivory: giving(new THREE.MeshStandardMaterial({ color: '#fbf1dc', roughness: 0.3 })), brass: giving(brass.clone()), rose: wood, ebony: new THREE.MeshStandardMaterial({ color: '#0d0806', roughness: 0.7 }),
    ...Object.fromEntries([0, 1, 2, 3].map((i) => [`glaze${i}`, giving(polish({ color: ENAMEL[CORNER.indexOf(i)], roughness: 0.32, clearcoatRoughness: 0.06, ...shade }))])),
  };
}

/* ---------- pieces ---------- */

const PAWN = round([[0, 0], [0.41, 0, 0.02], [0.43, 0.09, 0.05], [0.37, 0.2, 0.06], [0.24, 0.32, 0.1], [0.155, 0.62, 0.15], [0.175, 0.76]], 6), COLLAR = round([[0.1, 0.74], [0.285, 0.755, 0.03], [0.285, 0.825, 0.03], [0.1, 0.84]], 4), FOOT = round([[0.36, 0], [0.445, 0, 0.015], [0.445, 0.055, 0.02], [0.36, 0.06]], 2);
let pawn = null; const skins = [];
function makePiece(dye) {
  pawn ||= { body: fuse([[turned(PAWN, 40)], [new THREE.SphereGeometry(0.245, 32, 20), 0, 1.03, 0]]), trim: fuse([[turned(COLLAR, 40)], [turned(FOOT, 40)]]) };
  skins[dye] ||= polish({ map: looks[`pawn${dye}`], color: looks[`pawn${dye}`] ? '#fff' : ENAMEL[dye], roughness: 0.34, clearcoatRoughness: 0.04 });
  const m = mesh(pawn.body, skins[dye]); m.add(mesh(pawn.trim, brass), grounding(1.35)); return m;
}

/* ---------- places ---------- */

/** Where a piece stands at this place on its way. */
function where(seat, piece, at) {
  const c = CORNER[seat];
  if (at < 0) { const [X, Y] = YARD[c], [a, b] = SEATS[piece]; return { x: X + a - 7, y: BOWL, z: Y + b - 7, own: true }; }
  if (at === HOME) { const [dx, dz] = INWARD[c], o = (piece - 1.5) * 0.46; return { x: dx * 1.12 + dz * o, y: FACE + 0.05, z: dz * 1.12 + dx * o, s: 0.62, own: true }; }
  const [x, z] = at > 50 ? LANE[c][at - 51] : TRACK[square(seat, at)]; return { x: x - 7, z: z - 7 };
}

export const board = {
  half: 8.12, deck: true, tip: 78, die: 1.5, piece: 1.16, film: 1, ring: '#ffe9b8', where, makePiece, makeDie,
  async fetch() { const [own, tray] = await Promise.all([pictures(new URL('../img/look/', import.meta.url).href, ['stone', 'stone-n', 'walnut', 'walnut-n', 'pawn0', 'pawn1', 'pawn2', 'pawn3', 'board-ao']), trayLooks()]); looks = { ...own, ...tray }; },
  room: (gl) => studio(gl, { sun: [-6, 7.8, -5], reach: 17 }),
  /** The corners in the players' colours. */
  paint(view, dyes) { for (let i = 0; i < 4; i++) this.glaze[i].color.set(ENAMEL[dyes[CORNER.indexOf(i)]]); },
  build(view) {
    const M = materials(), g = view.group; view.face = FACE; view.high = FLOOR + 0.42; this.glaze = [0, 1, 2, 3].map((i) => M[`glaze${i}`]);
    for (const [k, shape] of Object.entries(carve())) { const o = mesh(shape, M[k]); o.castShadow = k === 'rose' || k.startsWith('glaze') || k === 'stone'; o.userData.shade = 'take'; g.add(o); }
    // The table, and the shade that gathers where the board stands on it.
    const r = rng(9), top = mesh(planks(90, 9, 6.7, r), new THREE.MeshStandardMaterial({ map: looks.walnut, normalMap: looks['walnut-n'], color: looks.walnut ? '#fff' : '#2a160c', roughness: 0.5, envMapIntensity: 0.55 })); top.castShadow = false; view.scene.add(top);
    const c = document.createElement('canvas'); c.width = c.height = 256; const q = c.getContext('2d'); q.shadowColor = '#000'; q.shadowBlur = 26; q.shadowOffsetX = 512; q.fillRect(-512 + 42, 42, 172, 172); const under = new THREE.Mesh(new THREE.PlaneGeometry(23.8, 23.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.85, depthWrite: false })); under.position.y = 0.01; view.scene.add(under);
    this.tray = makeTray(view, looks, brass, wood, 0.7);
  },
  /** The tray goes under the die wherever there is room for it. */
  placed() { this.tray.seat(); },
  under() { return this.tray?.lift ?? 0; },
  owner: dye,
  /** Turn the board so that this player's corner is near them, on the left. */
  turnFor: (seat) => ((CORNER[seat] + 1) % 4) * Math.PI / 2,
  /** Everything has been put in place at once, so the shields are too. */
  laid(view, g) { this.guards(view, g); pressed.fill(0); dips.needsUpdate = true; },
  async play(view, ev, before, after) {
    if (ev.k !== 'move') return;
    const { seat, piece, from, to, out } = ev, key = `${seat}:${piece}`, on = square(seat, to);
    this.guards(view, before, { but: key });
    await view.hop(key, from < 0 ? [where(seat, piece, 0)] : run(from + 1, to).map((at) => where(seat, piece, at)));
    if (SAFE.includes(on)) { view.sound.guard(); this.guards(view, after, { struck: on }); badge(view, view.dyes[seat], where(seat, piece, to)); await view.tween(380, () => {}); }
    if (out.length) { view.sound.thud(); navigator.vibrate?.(40); await Promise.all(out.map(([s, i]) => goBack(view, s, i, before.at[s][i]))); view.sound.tap(); }
    if (to === HOME) { view.sound.home(); const w = where(seat, piece, HOME); view.sparkle({ x: w.x, y: FACE, z: w.z }); }
  },
  /** A shield over every star that has somebody on it: one for the square, however many stand there. */
  guards(view, g, { but, struck } = {}) {
    const all = this.shields ||= new Map(), many = new Map();
    for (const s of g.seats) g.at[s].forEach((at, i) => { const q = square(s, at); if (SAFE.includes(q) && `${s}:${i}` !== but) many.set(q, (many.get(q) || 0) + 1); });
    for (const q of new Set([...all.keys(), ...many.keys()])) {
      const n = many.get(q) || 0; let m = all.get(q); if (!m && !n) continue;
      if (!m) { m = shield(); const [x, z] = TRACK[q]; m.position.set(x - 7, FACE, z - 7); all.set(q, m); view.group.add(m); }
      raise(view, m, n ? (n > 1 ? 0.76 : 0.6) : 0, q === struck);
    }
  },
};

/* ---------- a shield on the safe squares ---------- */

let dome = null;
/** Thin blue glass, clear in the middle and bright at its edge. A band of light runs up it as it closes. */
function shield() {
  dome ||= { bell: turned(round([[1, 0], [1, 1.05, 0.55], [0.72, 1.86, 0.5], [0, 2.02]], 10), 40), foot: new THREE.RingGeometry(0.86, 1.02, 48).rotateX(-Math.PI / 2) };
  const glow = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, uniforms: { k: { value: 0 }, sweep: { value: 9 } },
    vertexShader: 'varying vec3 n, v; varying float h; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); h = position.y; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec3 n, v; varying float h; uniform float k, sweep;
      void main() {
        float rim = pow(1.0 - abs(dot(normalize(n), normalize(v))), 2.2), band = exp(-pow((h - sweep) * 5.0, 2.0));
        gl_FragColor = vec4(mix(vec3(0.02, 0.36, 0.78), vec3(0.62, 0.93, 1.0), clamp(rim * 0.75 + band, 0.0, 1.0)), clamp(0.07 + rim * 0.8 + band * 0.75, 0.0, 0.92) * k);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(dome.bell, glow), foot = new THREE.Mesh(dome.foot, new THREE.MeshBasicMaterial({ color: '#1c8fe0', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  foot.position.y = 0.012; m.add(foot); m.renderOrder = 4; m.scale.setScalar(0.001); m.visible = false; m.userData = { size: 0, foot: foot.material, glow: glow.uniforms }; return m;
}
/** Bring a shield to this size, or take it away. When somebody has just landed it springs up and flashes. */
function raise(view, m, size, struck) {
  const u = m.userData; if (u.size === size && !struck) return;
  const from = u.size && m.scale.x, up = size || from * 0.8, mark = u.mark = {}, was = u.glow.k.value; u.size = size; m.visible = true;
  view.tween(struck ? 620 : 240, (t) => {
    if (u.mark !== mark) return; const e = Math.min(1, struck ? t * 2 : t), back = struck && !view.calm ? 1 + 2.2 * (e - 1) ** 3 + 1.2 * (e - 1) ** 2 : e * (2 - e);
    m.scale.setScalar(Math.max(0.001, from + (up - from) * back)); u.glow.k.value = was + ((size ? 1 : 0) - was) * e; u.foot.opacity = u.glow.k.value * 0.6; u.glow.sweep.value = struck && t < 1 ? t * 2.6 - 0.2 : 9;
    if (t === 1 && !size) m.visible = false;
  });
}
const badges = [];
/** A little shield in the player's colour, with a star, that pops up over the piece and fades. */
function badge(view, dye, at) {
  badges[dye] ||= (() => {
    const c = document.createElement('canvas'); c.width = c.height = 160; const q = c.getContext('2d'), form = () => { q.beginPath(); q.moveTo(80, 12); q.quadraticCurveTo(108, 32, 140, 32); q.quadraticCurveTo(144, 112, 80, 150); q.quadraticCurveTo(16, 112, 20, 32); q.quadraticCurveTo(52, 32, 80, 12); q.closePath(); };
    form(); q.fillStyle = ENAMEL[dye]; q.fill(); q.lineJoin = 'round'; q.lineWidth = 15; q.strokeStyle = '#3a1d0a'; q.stroke(); q.lineWidth = 9; q.strokeStyle = '#ffdf8f'; q.stroke();
    q.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, d = i % 2 ? 15 : 35; q[i ? 'lineTo' : 'moveTo'](80 + Math.cos(a) * d, 78 + Math.sin(a) * d); } q.closePath(); q.fillStyle = '#fff6dc'; q.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: badges[dye], transparent: true, depthTest: false, toneMapped: false })), still = view.calm; s.renderOrder = 6; view.group.add(s);
  view.tween(1050, (t) => {
    const e = Math.min(1, t / 0.3), k = still ? 1 : 1 + 2.7 * (e - 1) ** 3 + 1.7 * (e - 1) ** 2;
    s.scale.setScalar(Math.max(0.001, 1.35 * k)); s.position.set(at.x, FACE + (still ? 2.4 : 1.5 + 0.9 * e * (2 - e) + t * 0.25), at.z); s.material.opacity = t > 0.7 ? (1 - t) / 0.3 : 1; if (t === 1) { view.group.remove(s); s.material.dispose(); }
  });
}

/* ---------- sent back ---------- */

/** Back the way it came to its start, quickly however far that is, with every tile giving as it passes, then a hop into the yard. */
async function goBack(view, seat, piece, at) {
  const m = view.pieces.get(`${seat}:${piece}`), yard = where(seat, piece, -1), end = new THREE.Vector3(yard.x, yard.y, yard.z), n = at, size = view.set.piece;
  if (view.calm || n < 1) { await view.slide(m, end, 620, 3.2, size); return; }
  const way = run(at, 0).map((a) => where(seat, piece, a)), others = [...view.pieces.values()].filter((o) => o !== m).map((o) => o.position), high = way.map((w, i) => (i && others.some((o) => Math.hypot(o.x - w.x, o.z - w.z) < 0.45) ? 1.5 : 0.12));
  const pace = Math.min(78, Math.max(28, 1400 / n)), whole = pace * n, HOP = 380, GIVE = 420, s0 = m.scale.x, p0 = m.position.clone(); let last = 0;
  await view.tween(whole + HOP, (t) => {
    const ms = t * (whole + HOP), e = Math.min(1, ms / whole), u = Math.min(n, e * n), i = Math.min(n - 1, Math.floor(u)), f = u - i, a = i ? way[i] : p0, b = way[i + 1];
    if (ms < whole) {
      m.position.set(a.x + (b.x - a.x) * f, FACE + high[i] + (high[i + 1] - high[i]) * f + Math.sin(f * Math.PI) * 0.16, a.z + (b.z - a.z) * f); m.scale.setScalar(s0 + (size - s0) * e);
      m.rotation.set((b.z - a.z) * 0.22, 0, -(b.x - a.x) * 0.22);         // it leans the way it is dragged
    } else { const h = Math.min(1, (ms - whole) / HOP), k = h * h * (3 - 2 * h), w = way[n]; m.rotation.set(0, 0, 0); m.position.set(w.x + (end.x - w.x) * k, FACE + (end.y - FACE) * k + Math.sin(h * Math.PI) * 1.9, w.z + (end.z - w.z) * k); m.scale.setScalar(size); }
    // Each tile sinks as the piece comes onto it, then springs up past its place and settles.
    way.forEach((w, j) => { const age = (ms - j * pace) / GIVE; if (age >= 0 && age < 1.3) press(w.x, w.z, age >= 1 ? 0 : age < 0.22 ? age / 0.22 : Math.cos((age - 0.22) / 0.78 * Math.PI * 1.5) * (1 - age) ** 0.7, ENAMEL[view.dyes[seat]]); });
    if (i > last && ms < whole) { last = i; if (pace > 40 || i % 2) view.sound.back(i / n); }
    if (t === 1) { m.position.copy(end); for (const w of way) press(w.x, w.z, 0); }
  });
}
