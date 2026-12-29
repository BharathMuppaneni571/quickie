// The studio: one lamp, soft fill, polished things to reflect, and the film look. Boards that are carved
// rather than painted are lit here. Shade in the corners is worked out beforehand and kept in a small picture.

import * as THREE from '../vendor/three.js';
export { THREE };

const C = THREE.ShaderChunk, V = THREE.Vector3;
C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
  vec3 x = color * toneMappingExposure * .78;
  x = pow( clamp( ( x * ( 2.51 * x + .03 ) ) / ( x * ( 2.43 * x + .59 ) + .14 ), 0., 1. ), vec3( .4545 ) );
  x = max( mix( vec3( dot( x, vec3( .2126, .7152, .0722 ) ) ), x, 1.06 ), 0. );
  return pow( mix( x, x * x * ( 3. - 2. * x ), .176 ), vec3( 2.2 ) ); }`);

/* ---------- shapes ---------- */

export const lerp = (a, b, t) => a + (b - a) * t;
export const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
/** A line of points [x, y, corner radius] with its corners rounded off. */
export function round(pts, k = 4) {
  const out = [];
  pts.forEach((p, i) => {
    const r = p[2] || 0; if (!r || i === 0 || i === pts.length - 1) { out.push([p[0], p[1]]); return; }
    const a = pts[i - 1], b = pts[i + 1], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const A = [p[0] + (a[0] - p[0]) / la * r, p[1] + (a[1] - p[1]) / la * r], B = [p[0] + (b[0] - p[0]) / lb * r, p[1] + (b[1] - p[1]) / lb * r];
    for (let j = 0; j <= k; j++) { const t = j / k, q = 1 - t; out.push([q * q * A[0] + 2 * t * q * p[0] + t * t * B[0], q * q * A[1] + 2 * t * q * p[1] + t * t * B[1]]); }
  });
  return out;
}
/** Turned on a lathe, from the bottom up. */
export const turned = (pts, seg = 48) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
/** Cut from a sheet and laid flat, with its upper edge eased. */
export const cut = (shape, depth, bevel = 0, seg = 2, curve = 32) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: curve }).rotateX(-Math.PI / 2);
/** A block with soft edges: width, height, depth, radius. */
export function block(w, h, d, r, seg = 3) {
  const n = seg * 2 + 2, g = new THREE.BoxGeometry(w, h, d, n, n, n), P = g.attributes.position, N = g.attributes.normal, p = new V(), q = new V(), m = new V();
  const place = (v, half) => { const i = Math.round((v / (half * 2) + 0.5) * n); if (i <= seg) return -half + r * (1 - Math.cos(i / seg * Math.PI / 2)); if (i >= n - seg) return half - r * (1 - Math.cos((n - i) / seg * Math.PI / 2)); return v < 0 ? -half + r : half - r; };
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i); p.set(place(p.x, w / 2), place(p.y, h / 2), place(p.z, d / 2)); q.copy(p).clamp(m.set(r - w / 2, r - h / 2, r - d / 2), new V(w / 2 - r, h / 2 - r, d / 2 - r)); m.copy(p).sub(q);
    if (m.lengthSq() > 1e-10) { m.normalize(); p.copy(q).addScaledVector(m, r); } else m.fromBufferAttribute(N, i); P.setXYZ(i, p.x, p.y, p.z); N.setXYZ(i, m.x, m.y, m.z);
  }
  return g;
}
/** An edge run round a square and mitred at the corners. outline: [distance from the middle, height]. */
export function moulding(outline, scale, bend) {
  const pos = [], uv = [], idx = [], n = outline.length;
  for (let s = 0; s < 4; s++) {
    const q = pos.length / 3, c = Math.cos(s * Math.PI / 2), d = Math.sin(s * Math.PI / 2); let run = 0;
    outline.forEach(([r, y], i) => { if (i) run += Math.hypot(r - outline[i - 1][0], y - outline[i - 1][1]); for (const e of [-1, 1]) { const x = e * r; pos.push(x * c + r * d, y, -x * d + r * c); uv.push(x * scale + s * 0.37, run * scale * bend + s * 0.21); } });
    for (let i = 0; i < n - 1; i++) { const k = q + i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Many shapes of one material as a single one, so that they are drawn in one go. parts: [geometry, x, y, z, turn, uv(u, v)?] */
export function fuse(parts) {
  const P = [], N = [], U = [], I = [], M = new THREE.Matrix4(), p = new V();
  for (const [g, x = 0, y = 0, z = 0, ry = 0, uv] of parts) {
    const at = P.length / 3, a = g.attributes; M.makeRotationY(ry).setPosition(x, y, z);
    for (let i = 0; i < a.position.count; i++) { p.fromBufferAttribute(a.position, i).applyMatrix4(M); P.push(p.x, p.y, p.z); p.fromBufferAttribute(a.normal, i).transformDirection(M); N.push(p.x, p.y, p.z); const u = a.uv.getX(i), v = a.uv.getY(i); if (uv) U.push(...uv(u, v)); else U.push(u, v); }
    if (g.index) for (const i of g.index.array) I.push(at + i); else for (let i = 0; i < a.position.count; i++) I.push(at + i);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
/** Lay the corner-shade picture over a shape from straight above. `wide` is how much of the board the picture covers. */
export function shaded(g, wide) { const P = g.attributes.position, U = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { U[i * 2] = P.getX(i) / wide + 0.5; U[i * 2 + 1] = 0.5 - P.getZ(i) / wide; } g.setAttribute('uv1', new THREE.BufferAttribute(U, 2)); return g; }

/* ---------- surfaces ---------- */

/** Fetch pictures by name. A picture that ends in -n is a map of slopes, and -ao one of shade; neither is a colour. */
export function pictures(base, names) {
  return Promise.all(names.map((n) => new Promise((done) => {
    const im = new Image(), t = new THREE.Texture(im); if (!/-(n|ao)$/.test(n)) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 8;
    im.onload = () => { t.needsUpdate = true; done([n, t]); }; im.onerror = () => done([n, null]);       // without it the plain colour does
    im.src = new URL(`${n}.webp?r=1`, base).href;
  }))).then(Object.fromEntries);
}

/* ---------- the room ---------- */

/** One warm key lamp over the far left corner, a cool fill, and softboxes to shine in polished things. */
export function studio(gl, { sun: way, reach, back = '#120d0a', warm = '#ffe0b4', sky = '#eef0f6', earth = '#4a3626' }) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(back);
  const pm = new THREE.PMREMGenerator(gl), around = new THREE.Scene(); around.background = new THREE.Color('#0b0a09');
  for (const [p, size, c, k] of [[[-30, 60, -95], [95, 34, 1], '#fff0dc', 6], [[85, 50, 10], [16, 60, 1], '#dfeaff', 3], [[-90, 40, 30], [14, 50, 1], '#ffd9ab', 2.4], [[0, 95, 20], [60, 60, 1], '#ffffff', 0.9]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) })); m.position.set(...p); m.lookAt(0, 0, 0); around.add(m); }
  scene.environment = pm.fromScene(around, 0.012, 0.1, 200).texture; pm.dispose();
  const sun = new THREE.DirectionalLight(warm, 3), s = sun.shadow, c = s.camera; sun.position.set(...way).normalize().multiplyScalar(reach * 3); sun.castShadow = true; s.mapSize.set(2048, 2048); s.bias = -0.0004; s.normalBias = 0.03; s.radius = 3.2;
  c.left = c.bottom = -reach; c.right = c.top = reach; c.near = reach; c.far = reach * 5;
  const fill = new THREE.DirectionalLight('#cfe0ff', 0.3); fill.position.set(8, 5.5, 3.5);
  scene.add(sun, fill, new THREE.HemisphereLight(sky, earth, 0.52));
  return { scene, sun };
}
/** Stand a dish of this radius under the die wherever there is room for it. Answers how large it came out, for a die of one. */
export function seatDish(view, dish, radius) {
  const k = view.dieSize, a = view.screen(view.dieAt), b = view.screen(view.dieAt.clone().add(new V(radius * k, 0, 0))), px = Math.abs(b.x - a.x), W = view.holder.clientWidth;
  const room = view.land ? Math.min(W - a.x, a.x - view.edge.r) - 4 : view.tight ? 0 : view.diePx[1] - view.edge.b - (view.set.deck ? 5 : 27), fit = Math.min(1, room / px);
  dish.visible = fit > (view.land ? 0.99 : 0.7); dish.position.copy(view.dieAt).setY(0); dish.scale.setScalar(k * fit); view.holder.parentElement.style.setProperty('--dish', `${dish.visible ? Math.round(px * fit) : 0}px`); return k * fit;
}
/** The dark patch right where something stands, which a lamp's shadow alone leaves out. */
let spot = null;
export function grounding(size) {
  spot ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), d = g.createRadialGradient(32, 32, 8, 32, 32, 32); d.addColorStop(0, 'rgba(0,0,0,.62)'); d.addColorStop(0.45, 'rgba(0,0,0,.26)'); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(0, 0, 64, 64); return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); })();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), spot); m.position.y = 0.012; m.renderOrder = 1; return m;
}

/** A turn inside out, for the wall of a bowl. */
export function inward(g) { const N = g.attributes.normal, I = g.index.array; for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; return g; }
/** Boards for a table top: long planks side by side, their upper face at 0. */
export function planks(wide, count, deep, rand) { return fuse(Array.from({ length: count }, (_, i) => { const a = rand() * 7, b = rand() * 7; return [block(wide, 1, deep - 0.02, 0.05, 1), (rand() - 0.5) * 6, -0.5, (i - (count - 1) / 2) * deep, 0, (u, v) => [u * 1.6 + a, v * 0.3 + b]]; })); }
