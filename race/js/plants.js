import { THREE, rng, join, at, canvas, texture, lerp, clamp, fbm } from './geo.js';
const V = THREE.Vector3;
const leafTex = (seed, tones, shape) => texture(canvas(512, 512, (g) => {
  const r = rng(seed); g.clearRect(0, 0, 512, 512);
  for (let i = 0; i < shape.n; i++) { const a = r() * 7, d = Math.pow(r(), 0.6) * shape.spread, x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d; g.save(); g.translate(x, y); g.rotate(a + (r() - 0.5) * 2); g.fillStyle = tones[Math.floor((i / shape.n * 0.75 + r() * 0.25) * tones.length)]; g.beginPath(); const l = shape.l * (0.7 + r() * 0.6), w = shape.w * (0.7 + r() * 0.6); g.moveTo(-l, 0); g.quadraticCurveTo(0, -w, l, 0); g.quadraticCurveTo(0, w, -l, 0); g.fill(); g.restore(); }
}), false);
const frondTex = () => texture(canvas(512, 256, (g) => {
  const r = rng(5); g.lineCap = 'round';
  for (const s of [1, -1]) for (let i = 0; i < 74; i++) { const x = 14 + i * 6.6, len = 112 * Math.sin(Math.min(1, (i + 6) / 26) * 1.57) * (1 - Math.pow(i / 78, 3)) * (0.85 + r() * 0.2); g.strokeStyle = ['#4b6d1f', '#5f8428', '#7a9a35', '#3d5c1c'][Math.floor(r() * 4)]; g.lineWidth = 5.4; g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + 12, 128 + s * len * 0.6, x + 26, 128 + s * len); g.stroke(); }
  g.strokeStyle = '#a3a55a'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 128); g.lineTo(505, 128); g.stroke();
}), false);
const leafMat = (map, extra = {}) => { const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.5, ...extra });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
   #ifdef USE_INSTANCING
   vec3 wp0 = (instanceMatrix * vec4(0.,0.,0.,1.)).xyz; float sw = sin(uT*1.6 + wp0.x*.3 + wp0.z*.2 + position.y*.6)*.03*max(position.y-1.,0.)*.35; transformed.x += sw; transformed.z += sw*.6;
   #endif`); s.uniforms.uT = time;
   // Cards light by their given normal on both faces, so a crown reads as one round mass.
   s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);'); }; return m; };
export const time = { value: 0 };

let lite = false;                        // building the copies seen from far away
function crown(r, clumps, per, size, tone) {        // clumps: [x,y,z,radius]
  if (lite) { per = Math.max(3, Math.round(per / 3.2)); size *= 1.6; }
  const quad = new THREE.PlaneGeometry(1, 1), out = []; let cx = 0, cy = 0, cz = 0; for (const c of clumps) { cx += c[0] / clumps.length; cy += c[1] / clumps.length; cz += c[2] / clumps.length; }
  const lo = Math.min(...clumps.map((c) => c[1] - c[3])), hi = Math.max(...clumps.map((c) => c[1] + c[3]));
  for (const [x, y, z, R] of clumps) for (let i = 0; i < per; i++) {
    const u = r() * 2 - 1, a = r() * 6.283, q = Math.sqrt(1 - u * u), d = R * (0.62 + r() * 0.38), n = new V(q * Math.cos(a), u, q * Math.sin(a));
    const p = new V(x, y, z).addScaledVector(n, d), s = size * (0.75 + r() * 0.5); const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)).scale(new V(s, s, s)).setPosition(p);
    const g = quad.clone().applyMatrix4(m); const nn = n.clone().multiplyScalar(0.7).add(new V(p.x - cx, (p.y - cy) * 1.1 + 0.3 * R, p.z - cz).normalize()).normalize(); const N = g.attributes.normal; for (let k = 0; k < 4; k++) N.setXYZ(k, nn.x, nn.y, nn.z);
    const sh = lerp(0.42, 1.08, clamp((p.y - lo) / (hi - lo) * 0.75 + (n.y + 1) * 0.17)) * (0.88 + r() * 0.24); out.push([g, new THREE.Color(tone).multiplyScalar(sh)]);
  }
  return out;
}
const bark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
const trunk = (pts, r0, r1, c) => {
  const cv = new THREE.CatmullRomCurve3(pts.map((p) => new V(...p))), along = lite ? 2 : 6, round = lite ? 4 : 6, g = new THREE.TubeGeometry(cv, along, 1, round), P = g.attributes.position;
  for (let i = 0; i <= along; i++) { const o = cv.getPointAt(i / along), k = lerp(r0, r1, i / along) * (i === 0 ? 1.35 : 1); for (let j = 0; j <= round; j++) { const q = i * (round + 1) + j; P.setXYZ(q, o.x + (P.getX(q) - o.x) * k, o.y + (P.getY(q) - o.y) * k, o.z + (P.getZ(q) - o.z) * k); } }
  return [g, c];
};

export function makePlants() {
  const r = rng(11);
  const broad = leafTex(3, ['#2f4d18', '#3f6420', '#527a29', '#6d9434', '#88ab45'], { n: 150, spread: 205, l: 44, w: 26 });
  const fine = leafTex(8, ['#4a6030', '#5e7a3c', '#78934e', '#93a968'], { n: 230, spread: 215, l: 34, w: 9 });
  const flower = leafTex(12, ['#4c6a24', '#5d7e2c', '#d8255f', '#ea3a78', '#f2609a'], { n: 200, spread: 210, l: 24, w: 20 });
  const grass = texture(canvas(256, 256, (g) => { const q = rng(4); for (let i = 0; i < 90; i++) { const x = 20 + q() * 216, h = 90 + q() * 150; g.strokeStyle = ['#5d7a2a', '#7d9738', '#a0ab4c', '#4a6524', '#b9b465'][Math.floor(q() * 5)]; g.lineWidth = 3 + q() * 4; g.beginPath(); g.moveTo(x, 256); g.quadraticCurveTo(x + (q() - 0.5) * 20, 256 - h * 0.6, x + (q() - 0.5) * 90, 256 - h); g.stroke(); } }), false);
  const leafy = { broad: leafMat(broad), fine: leafMat(fine), flower: leafMat(flower), grass: leafMat(grass, { alphaTest: 0.3 }), frond: leafMat(frondTex(), { alphaTest: 0.35 }) };
  let teaMat = null;
  const shapes = () => {
  const kinds = {};
  // Big spreading rain tree.
  { const c = [[0, 7.2, 0, 2.4], [2.9, 6.6, 0.8, 2.1], [-2.8, 6.8, 0.5, 2.2], [0.6, 6.6, 2.9, 2.0], [-0.5, 6.7, -2.9, 2.1], [2.2, 7.6, -2.0, 1.8], [-2.2, 7.7, 2.2, 1.8], [4.4, 5.9, -1, 1.5], [-4.3, 6.0, -1, 1.5]];
    kinds.rain = [[join(crown(r, c, 26, 2.1, '#dfe8c0')), leafy.broad], [join([trunk([[0, -0.6, 0], [0.15, 1.6, 0], [-0.1, 3.4, 0.1], [0, 5.6, 0]], 0.42, 0.22, '#5d4a38'), trunk([[0, 2.6, 0], [1.4, 4.4, 0.4], [2.9, 6.2, 0.8]], 0.2, 0.08, '#5d4a38'), trunk([[0, 2.8, 0], [-1.3, 4.6, 0.2], [-2.8, 6.3, 0.5]], 0.2, 0.08, '#5d4a38'), trunk([[0, 3, 0], [0.3, 4.8, 1.4], [0.6, 6.2, 2.8]], 0.16, 0.07, '#5d4a38')]), bark]]; }
  // Tall silver oak, the shade tree of tea gardens.
  { const c = []; for (let i = 0; i < 9; i++) { const y = 4 + i * 1.15, w = 1.5 * (1 - i / 12), a = i * 2.4; c.push([Math.cos(a) * w * 0.8, y, Math.sin(a) * w * 0.8, w * 0.95]); }
    kinds.oak = [[join(crown(r, c, 13, 1.35, '#c4d2ae')), leafy.fine], [join([trunk([[0, -0.6, 0], [0.1, 4, 0], [0, 8, 0.05], [0, 12.6, 0]], 0.2, 0.05, '#7c7263')]), bark]]; }
  { const c = [[0, 2.6, 0, 1.5], [1.2, 2.2, 0.4, 1.1], [-1.1, 2.3, -0.3, 1.2], [0.1, 3.5, 0.2, 1.1]];
    kinds.mango = [[join(crown(r, c, 26, 1.35, '#cfdcae')), leafy.broad], [join([trunk([[0, -0.5, 0], [0.05, 0.8, 0], [0, 2.4, 0]], 0.2, 0.12, '#54432f')]), bark]]; }
  { kinds.bush = [[join(crown(r, [[0, 0.35, 0, 0.6], [0.6, 0.25, 0.2, 0.45], [-0.55, 0.25, -0.1, 0.5]], 14, 0.85, '#d6dfb0')), leafy.broad]]; kinds.flower = [[join(crown(r, [[0, 0.7, 0, 0.8], [0.8, 0.5, 0.2, 0.6], [-0.8, 0.55, -0.1, 0.65]], 22, 0.8, '#ffffff')), leafy.flower]]; }
  // Coconut palm.
  { const top = new V(1.15, 8.6, 0.2), parts = [], q = rng(31); for (let i = 0; i < (lite ? 11 : 17); i++) { const a = i * 2.399, lift = lerp(1.0, -0.75, i / (lite ? 11 : 17)), L = 3.7, g = new THREE.PlaneGeometry(L, 1.7, lite ? 3 : 7, 2); const P = g.attributes.position, N = g.attributes.normal; for (let k = 0; k < P.count; k++) { const x = P.getX(k) + L / 2, w = P.getY(k), t = x / L; const y = Math.sin(lift) * x - t * t * 1.9 - Math.abs(w) * 0.45, h = Math.cos(lift) * x * (1 - t * 0.12); P.setXYZ(k, top.x + Math.cos(a) * h - Math.sin(a) * w, top.y + y, top.z + Math.sin(a) * h + Math.cos(a) * w); const nn = new V(Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35).normalize(); N.setXYZ(k, nn.x, nn.y, nn.z); } parts.push([g, new THREE.Color('#e6eebc').multiplyScalar(lerp(1.05, 0.6, i / 17) * (0.9 + q() * 0.2))]); }
    const nuts = []; for (let i = 0; i < 6; i++) nuts.push([new THREE.SphereGeometry(0.16, 8, 6), '#8a7a2c', at(top.x + Math.cos(i * 1.05) * 0.3, top.y - 0.28, top.z + Math.sin(i * 1.05) * 0.3)]);
    kinds.palm = [[join(parts), leafy.frond], [join([trunk([[0, -0.6, 0], [0.12, 2.4, 0], [0.5, 5.4, 0.1], [1.15, 8.6, 0.2]], 0.17, 0.1, '#8b7a64'), ...nuts]), bark]]; }
  { const g = []; for (let i = 0; i < 3; i++) { const q = new THREE.PlaneGeometry(1.1, 0.62); q.translate(0, 0.27, 0); q.rotateY(i * 1.05); const N = q.attributes.normal; for (let k = 0; k < 4; k++) N.setXYZ(k, 0, 1, 0); g.push([q, (x, y) => new THREE.Color('#fff').multiplyScalar(lerp(0.55, 1.05, clamp(y / 0.5)))]); } kinds.grass = [[join(g), leafy.grass]]; }
  // Tea: clipped flat on top, leafy skin.
  { const g0 = new THREE.SphereGeometry(1, lite ? 6 : 11, lite ? 3 : 5, 0, 6.2832, 0, 2.0), P = g0.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), n = 1 + (fbm(x * 2.2 + 4, z * 2.2 + y * 2 + 9, 2) - 0.5) * 0.34; P.setXYZ(i, x * n, Math.min(0.46, y * 0.8) * n, z * n); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', P); const uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv[i * 2] = P.getX(i) * 0.5 + P.getY(i) * 0.3; uv[i * 2 + 1] = P.getZ(i) * 0.5 + P.getY(i) * 0.4; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const nm = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { const v = new V(P.getX(i), P.getY(i) * 1.8, P.getZ(i)).normalize(); nm.set([v.x, v.y, v.z], i * 3); } g.setAttribute('normal', new THREE.BufferAttribute(nm, 3)); g.setIndex(g0.index);
    teaMat ||= new THREE.MeshStandardMaterial({ map: texture(canvas(512, 512, (c) => { const q = rng(77); c.fillStyle = '#35521a'; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 2600; i++) { const x = q() * 512, y = q() * 512, a = q() * 7, l = 7 + q() * 9; for (const [ox, oy] of [[0, 0], [512, 0], [0, 512], [-512, 0], [0, -512]]) { c.save(); c.translate(x + ox, y + oy); c.rotate(a); c.fillStyle = ['#3d6020', '#55802a', '#6f9c34', '#8fb944', '#a9cc58'][Math.min(4, Math.floor(i / 2600 * 3.4 + q() * 1.6))]; c.beginPath(); c.moveTo(-l, 0); c.quadraticCurveTo(0, -l * 0.55, l, 0); c.quadraticCurveTo(0, l * 0.55, -l, 0); c.fill(); c.restore(); } } })), vertexColors: true, roughness: 0.72, envMapIntensity: 0.6 });
    kinds.tea = [[join([[g, (x, y) => new THREE.Color('#ffffff').multiplyScalar(lerp(0.32, 1.0, clamp((y + 0.35) / 0.75)))]]), teaMat]]; }
  return kinds;
  };
  const near = shapes(); lite = true; const far = shapes(); lite = false;
  return { near, far };
}
/** Put many copies in the scene, split into squares, each with a full and a light copy, so
 *  that only what is in view is drawn and only what is close is drawn in full. `reach`: metres
 *  to the end of the full copy and to the end of the light one. */
export function scatter(scene, near, far, list, { cell = 60, shadow = true, reach = [80, 1e4] } = {}) {
  const cells = new Map(), out = []; for (const it of list) { const k = Math.floor(it.x / cell) + ',' + Math.floor(it.z / cell); (cells.get(k) || cells.set(k, []).get(k)).push(it); }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(), tint = new THREE.Color();
  for (const L of cells.values()) {
    const copy = (kind, casts) => kind.map(([g, mat]) => {
      const im = new THREE.InstancedMesh(g, mat, L.length);
      L.forEach((o, i) => { e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); q.setFromEuler(e); m.compose(new V(o.x, o.y, o.z), q, new V(o.sx ?? o.s, o.sy ?? o.s, o.sz ?? o.s)); im.setMatrixAt(i, m); c.set('#fff').multiplyScalar(o.tone ?? 1); if (o.tint) c.lerp(tint.set(o.tint), 0.35); im.setColorAt(i, c); });
      im.castShadow = casts; im.receiveShadow = true; im.matrixAutoUpdate = false; im.computeBoundingSphere(); scene.add(im); return im;
    });
    let x = 0, z = 0; for (const o of L) { x += o.x / L.length; z += o.z / L.length; }
    out.push({ x, z, reach, full: copy(near, shadow), lite: far ? copy(far, shadow) : [] });
  }
  return out;
}
export function chooseCopies(cells, x, z, far) {
  for (const c of cells) { const d = Math.hypot(c.x - x, c.z - z) / far, a = d < c.reach[0], b = !a && d < c.reach[1]; for (const m of c.full) m.visible = a; for (const m of c.lite) m.visible = b; }
}
