// What the board games share: the light, a turned wooden piece, a die and a framed board.

import * as THREE from '../vendor/three.js';
export { THREE };
export const rng = (s) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

/** One for each seat: paint, its shadow, its pale. */
export const COLOURS = [
  { name: 'Red', paint: '#c4202b', dark: '#8d1019', pale: '#ffd9c9', ink: '#ffffff' },
  { name: 'Yellow', paint: '#f0a30e', dark: '#b96f02', pale: '#fff0c4', ink: '#3a1d04' },
  { name: 'Green', paint: '#17864a', dark: '#0c5a30', pale: '#d8f0cf', ink: '#ffffff' },
  { name: 'Blue', paint: '#1c62b4', dark: '#0f3f7d', pale: '#d3e6fb', ink: '#ffffff' },
];

/* ---------- painting ---------- */

export function canvas(w, h, paint) { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); return c; }
export function texture(c, repeat, colour = true) {
  const t = new THREE.CanvasTexture(c); if (colour) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
export function petal(g, x, y, l, w, a) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, -w, l, 0); g.quadraticCurveTo(l * 0.5, w, 0, 0); g.fill(); g.restore(); }
export function flower(g, x, y, r, n, colour, inner, middle) {
  g.fillStyle = colour; for (let i = 0; i < n; i++) petal(g, x, y, r, r * 0.36, (i / n) * TAU);
  if (inner) { g.fillStyle = inner; for (let i = 0; i < n; i++) petal(g, x, y, r * 0.62, r * 0.2, ((i + 0.5) / n) * TAU); }
  if (middle) { g.fillStyle = middle; g.beginPath(); g.arc(x, y, r * 0.17, 0, TAU); g.fill(); }
}
/** Worn paint: soft blotches, the drag of a brush, a little grit. */
export function wear(g, w, h, seed, k = 1) {
  const r = rng(seed), s1 = w / 2700;
  for (let i = 0; i < 160; i++) { const x = r() * w, y = r() * h, s = (40 + r() * 320) * s1, d = g.createRadialGradient(x, y, 0, x, y, s); d.addColorStop(0, r() > 0.5 ? `rgba(255,248,225,${0.06 * k})` : `rgba(60,30,10,${0.055 * k})`); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(x - s, y - s, s * 2, s * 2); }
  g.lineWidth = 1; for (let i = 0; i < 2000; i++) { const x = r() * w, y = r() * h; g.strokeStyle = r() > 0.5 ? `rgba(255,250,235,${0.05 * k})` : `rgba(50,25,8,${0.055 * k})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (20 + r() * 150) * s1, y + (r() - 0.5) * 3); g.stroke(); }
  for (let i = 0; i < 1300; i++) { g.fillStyle = `rgba(70,40,20,${r() * 0.16 * k})`; const d = 1 + r() * 2 * s1; g.fillRect(r() * w, r() * h, d, d); }
}
function teak(seed) {
  return canvas(1024, 256, (g, w, h) => {
    const r = rng(seed); g.fillStyle = '#5a2f17'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) { const y = r() * h, a = 3 + r() * 9, p = r() * 7; g.strokeStyle = r() > 0.55 ? '#7d4422' : '#3a1c0c'; g.globalAlpha = 0.1 + r() * 0.28; g.lineWidth = 0.6 + r() * 2.4; g.beginPath(); for (let x = 0; x <= w; x += 24) g.lineTo(x, y + Math.sin(x * 0.006 + p) * a + Math.sin(x * 0.021 + p * 2) * 1.5); g.stroke(); }
    g.globalAlpha = 1; g.fillStyle = 'rgba(25,10,4,.35)'; for (let i = 0; i < 900; i++) g.fillRect(r() * w, r() * h, 6 + r() * 16, 1);
  });
}

/* ---------- the room ---------- */

/** Light, floor and the soft shade of leaves on it, kept off the board so that every square reads clearly. */
export function buildRoom(gl, { floor, tile, sun: way, half }) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#2a130c');
  const pm = new THREE.PMREMGenerator(gl), around = new THREE.Scene(); around.background = new THREE.Color('#3b2b20');
  const lamp = (x, y, z, w, h, d, c, k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) })); m.position.set(x, y, z); around.add(m); };
  lamp(4, 12, -11, 9, 8, 0.4, '#fff1d8', 7); lamp(-13, 7, 2, 0.4, 7, 9, '#cfe2ff', 2.2); lamp(0, -8, 0, 60, 1, 60, '#6e3a22', 0.7);
  scene.environment = pm.fromScene(around, 0.035).texture; scene.environmentIntensity = 0.55; pm.dispose();
  const sun = new THREE.DirectionalLight('#ffe2b4', 3.6), reach = half * 1.95, c = sun.shadow.camera;
  sun.position.set(...way).multiplyScalar(half / 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
  c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 1; c.far = half * 8;
  scene.add(sun, new THREE.HemisphereLight('#dfe8f2', '#7a4528', 0.55));
  const wide = 90, ground = new THREE.Mesh(new THREE.PlaneGeometry(wide, wide), new THREE.MeshStandardMaterial({ map: texture(floor, [wide / tile, wide / tile]), roughness: 0.72, envMapIntensity: 0.6 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const sharp = canvas(1024, 1024, (g, w) => { const r = rng(23), mid = w / 2, k = w / (half * 8), z = w / 1400; g.fillStyle = 'rgb(30,8,4)'; for (let b = 0; b < 26; b++) { const e = r() * 7, R = (half * 1.24 + r() * half * 2.4) * k * 1.15; let x = mid + Math.cos(e) * R, y = mid + Math.sin(e) * R, a = 0.5 + (r() - 0.5) * 1.3; for (let i = 0; i < 17; i++) { x += Math.cos(a) * 21 * z; y += Math.sin(a) * 21 * z; a += (r() - 0.5) * 0.22; for (const s of [1, -1]) petal(g, x, y, (66 + r() * 34 - i * 2) * z, 12 * z, a + s * (0.75 + r() * 0.35)); } } });
  // Halving it and stretching it back softens the edges on every browser, with no filter.
  const soft = [512, 256, 128].reduce((from, n) => canvas(n, n, (g) => { g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, n, n); }), sharp);
  const shade = flat(half * 8, new THREE.MeshBasicMaterial({ map: texture(soft), transparent: true, opacity: 0.52, depthWrite: false }), 0.012); shade.renderOrder = 2; scene.add(shade);
  return { scene, sun };
}
/** Something drawn on the floor. */
export function flat(size, material, y) { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), material); m.rotation.x = -Math.PI / 2; m.position.y = y; return m; }

/** A flat board in a teak frame with mitred corners. `y` is the height of its face. */
export function framed(face, wide, { rim, high, seed }) {
  const group = new THREE.Group(), grain = texture(teak(seed)); grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  const wood = new THREE.MeshStandardMaterial({ map: grain, roughness: 0.44, envMapIntensity: 0.9 }), y = high - 0.13;
  const top = new THREE.Mesh(new THREE.PlaneGeometry(wide, wide), new THREE.MeshStandardMaterial({ map: texture(face), roughness: 0.56, envMapIntensity: 0.75 })); top.rotation.x = -Math.PI / 2; top.position.y = y; top.receiveShadow = true; group.add(top);
  const a = wide / 2, b = a + rim, outline = [[a, y], [a, high - 0.05], [a + 0.06, high], [b - 0.1, high], [b, high - 0.1], [b, 0]], pos = [], uv = [], idx = [];
  for (let s = 0; s < 4; s++) {
    const q = pos.length / 3, A = s * Math.PI / 2;
    outline.forEach(([r, h], i) => { for (const e of [-1, 1]) { const x = e * r; pos.push(x * Math.cos(A) + r * Math.sin(A), h, -x * Math.sin(A) + r * Math.cos(A)); uv.push(x / 9 + s * 0.31, i * 0.11 + s * 0.23); } });
    for (let i = 0; i < outline.length - 1; i++) { const k = q + i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g = g.toNonIndexed(); g.computeVertexNormals();
  const f = new THREE.Mesh(g, wood); f.castShadow = f.receiveShadow = true; group.add(f);
  return { group, y };
}

/* ---------- pieces ---------- */

const TURNED = [[0, 0], [0.35, 0], [0.375, 0.03], [0.375, 0.09], [0.345, 0.125], [0.30, 0.14], [0.285, 0.17], [0.30, 0.2], [0.27, 0.24], [0.2, 0.36], [0.155, 0.5], [0.135, 0.6], [0.15, 0.625], [0.205, 0.645], [0.215, 0.675], [0.2, 0.7], [0.145, 0.715], [0.17, 0.745], [0.215, 0.80], [0.235, 0.875], [0.22, 0.95], [0.175, 1.01], [0.105, 1.05], [0.05, 1.065], [0, 1.068]];
let turned = null, lacquer = null;
/** Turned wood in coloured lac, as the toymakers of Channapatna make it. */
export function makePiece({ paint, dark, pale }) {
  turned ||= (() => { const cv = new THREE.CatmullRomCurve3(TURNED.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'catmullrom', 0.25); return new THREE.LatheGeometry(Array.from({ length: 64 }, (_, i) => { const q = cv.getPointAt(i / 63); return new THREE.Vector2(Math.max(0, q.x), q.y); }), 28); })();
  lacquer ||= new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.1 });
  const g = turned.clone(), P = g.attributes.position, C = new Float32Array(P.count * 3), k = new THREE.Color();
  for (let i = 0; i < P.count; i++) { const y = P.getY(i), ring = (a, b) => y > a && y < b; k.set(ring(0.145, 0.205) || ring(0.625, 0.71) ? pale : ring(0.30, 0.325) || ring(0.345, 0.36) ? dark : paint); C.set([k.r, k.g, k.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  const m = new THREE.Mesh(g, lacquer); m.castShadow = m.receiveShadow = true; return m;
}

const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
const ROUNDING = 0.17;
export function makeDie(size) {
  const face = (n) => new THREE.MeshPhysicalMaterial({ roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.15, map: texture(canvas(128, 128, (g) => { g.fillStyle = '#fbf4e4'; g.fillRect(0, 0, 128, 128); for (const [x, y] of PIPS[n]) { const X = 64 + x * 29, Y = 64 + y * 29, R = n === 1 ? 17 : 12.5, d = g.createRadialGradient(X - 2, Y - 3, 1, X, Y, R); d.addColorStop(0, '#3d0508'); d.addColorStop(0.75, '#8d1019'); d.addColorStop(1, '#b8424a'); g.fillStyle = d; g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill(); } })) });
  const g = new THREE.BoxGeometry(1, 1, 1, 10, 10, 10), P = g.attributes.position, N = g.attributes.normal, v = new THREE.Vector3(), q = new THREE.Vector3(), n = new THREE.Vector3(), lo = new THREE.Vector3().setScalar(ROUNDING - 0.5), hi = lo.clone().negate();
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); q.copy(v).clamp(lo, hi); n.copy(v).sub(q); if (n.lengthSq() > 1e-9) n.normalize(); else n.fromBufferAttribute(N, i); q.addScaledVector(n, ROUNDING); P.setXYZ(i, q.x, q.y, q.z); N.setXYZ(i, n.x, n.y, n.z); }
  const m = new THREE.Mesh(g, [2, 5, 1, 6, 3, 4].map(face)); m.scale.setScalar(size); m.castShadow = m.receiveShadow = true; return m;
}
const UP = new THREE.Vector3(0, 1, 0), TIP = { 1: [0, 0, 0], 6: [Math.PI, 0, 0], 2: [0, 0, Math.PI / 2], 5: [0, 0, -Math.PI / 2], 3: [-Math.PI / 2, 0, 0], 4: [Math.PI / 2, 0, 0] };
/** The turn that puts a number on top. */
export const showing = (n, spin = 0) => new THREE.Quaternion().setFromAxisAngle(UP, spin).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...TIP[n])));
const axis = new THREE.Vector3();
/** How far a die's middle is from the floor when it touches it, tipped this way. */
export function resting(q, size) { let h = ROUNDING; for (const e of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) h += Math.abs(axis.set(...e).applyQuaternion(q).y) * (0.5 - ROUNDING); return h * size; }
