// The die and the tray it is thrown into, the same in every board game: ivory with dots in the thrower's colour, on green hide in a rosewood ring.

import { THREE } from './table.js';
import { pictures, mesh, round, turned, block, fuse, seatDish } from './studio.js';

const polish = (o) => new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.08, ...o });
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
/** Dots for each seat, for a game that is over, and for the die between two turns, when it is nobody's. */
const DOTS = ['#c20f1c', '#d98a00', '#0a7a38', '#0f4fb4'], PLAIN = '#1a1210', BONE = '#f6ead2', IDLE = { bone: '#77736e', dots: '#3d3a38' };
// The tray's size and the depth of the hide in it, for a die of one.
const REACH = 2.62 / 1.36, HOLD = 0.135 / 1.36;

/** The hide and the rosewood, for whoever wants them. */
export const trayLooks = () => pictures(new URL('./look/', import.meta.url).href, ['hide', 'hide-n', 'rose', 'rose-n']);

/** Drilled pips. The faces: 1 up, 6 down, 2 and 5 to the sides, 3 and 4 front and back. */
export function makeDie(size) {
  const at = [[1, 0, 0, 0], [6, Math.PI, 0, 0], [2, 0, 0, -Math.PI / 2], [5, 0, 0, Math.PI / 2], [3, Math.PI / 2, 0, 0], [4, -Math.PI / 2, 0, 0]], d = mesh(block(1, 1, 1, 0.17, 4), polish({ color: BONE, roughness: 0.34, clearcoatRoughness: 0.05 })), dot = (R) => new THREE.SphereGeometry(R, 16, 8).scale(1, 0.12, 1), M = new THREE.Matrix4(), E = new THREE.Euler();
  const ink = d.ink = polish({ color: PLAIN, roughness: 0.25 });
  for (const [n, x, y, z] of at) { const g = fuse(PIPS[n].map(([a, b]) => [dot(n === 1 ? 0.15 : 0.105), a * 0.24, 0.5, b * 0.24])).applyMatrix4(M.makeRotationFromEuler(E.set(x, y, z))); const p = new THREE.Mesh(g, ink); p.receiveShadow = true; d.add(p); }
  d.scale.setScalar(size); return d;
}

/** The die belongs to this seat now, or to nobody between two turns. It changes over gently. */
export function dye(view, seat) {
  const d = view.die, ink = d.ink.color, bone = d.material.color, idle = seat === 'nobody', a = ink.clone(), b = bone.clone(), to = new THREE.Color(idle ? IDLE.dots : seat === null ? PLAIN : DOTS[seat]), on = new THREE.Color(idle ? IDLE.bone : BONE), mark = d.mark = {};
  view.tween(200, (t) => { if (d.mark === mark) { ink.lerpColors(a, to, t); bone.lerpColors(b, on, t); } });
}

/** The tray. `seat` puts it under the die wherever there is room, and `lift` is then how high the die lies. */
export function makeTray(view, looks, brass, wood, wide = 1) {
  const tray = new THREE.Group(), size = 1.36, part = (g, m, y = 0) => tray.add(mesh(g.scale(wide / size, 1 / size, wide / size), m, 0, y / size, 0));
  part(turned(round([[2.62, 0], [2.5, 0.62, 0.12], [2.18, 0.62, 0.1], [2, 0.12, 0.1], [0, 0.12]], 5), 64), wood); part(new THREE.TorusGeometry(2.33, 0.05, 10, 72).rotateX(Math.PI / 2), brass, 0.63);
  part(new THREE.CircleGeometry(2, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: looks.hide, normalMap: looks['hide-n'], normalScale: new THREE.Vector2(0.35, 0.35), color: looks.hide ? '#fff' : '#1e3e34', roughness: 0.75 }), 0.135);
  view.scene.add(tray); let high = 0;
  return { seat: () => { high = seatDish(view, tray, REACH * wide) * HOLD; }, get lift() { return tray.visible ? high : 0; } };
}
/** Rosewood under lacquer, as the tray and Ludo's frame have it. */
export const rosewood = (looks) => polish({ map: looks.rose, normalMap: looks['rose-n'], normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.34, color: looks.rose ? '#fff' : '#4a1a0e' });
