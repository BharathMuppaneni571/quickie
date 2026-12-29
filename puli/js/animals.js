// The tiger and the goat. Each is carved in code from smooth shapes that melt into one another, then painted point by
// point: there is no model and no picture to download. `carve` finds the skin of a shape and `tint` gives it its coat.

import { THREE } from '../../shared/board/table.js';
const { min, max, abs, sqrt, hypot, sin, cos, exp, PI } = Math, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const ball = (x, y, z, a, b = a, c = a, turn = 0) => { const co = cos(turn), si = sin(turn); return (X, Y, Z) => { let u = X - x, v = Y - y, w = Z - z; if (turn) { const q = v * co + w * si; w = w * co - v * si; v = q; } const k0 = sqrt((u / a) ** 2 + (v / b) ** 2 + (w / c) ** 2), k1 = sqrt((u / a / a) ** 2 + (v / b / b) ** 2 + (w / c / c) ** 2); return k1 < 1e-6 ? -min(a, b, c) : k0 * (k0 - 1) / k1; }; };
const limb = (p, q, r, s = r) => { const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; return (X, Y, Z) => { const u = X - p[0], v = Y - p[1], w = Z - p[2], t = clamp((u * d[0] + v * d[1] + w * d[2]) / L); return hypot(u - d[0] * t, v - d[1] * t, w - d[2] * t) - mix(r, s, t); }; };
const rope = (pts, r) => pts.slice(1).map((q, i) => limb(pts[i], q, r(i / (pts.length - 1)), r((i + 1) / (pts.length - 1))));
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
/** parts: [f, softness], each melted into what came before; a negative softness cuts it away. Left and right are both made from one side with `twin`. */
const body = (parts) => (x, y, z) => { let d = 9; for (const [f, k, twin] of parts) { const v = f(twin ? abs(x) : x, y, z); d = k < 0 ? -smin(-d, v, -k) : smin(d, v, k); } return d; };
/** Surface nets: a mesh of the zero level inside a box, with cells of size h. */
function carve(f, [x0, y0, z0], [x1, y1, z1], h) {
  const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nz = Math.ceil((z1 - z0) / h) + 1, S = nx * ny, V = new Float32Array(S * nz), at = new Int32Array(S * nz).fill(-1), P = [], I = [];
  for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let l = 0; l < nx; l++, i++) V[i] = f(x0 + l * h, y0 + j * h, z0 + k * h);
  const C = [0, 1, nx, nx + 1, S, S + 1, S + nx, S + nx + 1], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], O = C.map((_, c) => [c & 1, c >> 1 & 1, c >> 2 & 1]);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let l = 0; l < nx - 1; l++) { const i = l + j * nx + k * S; let m = 0; for (let c = 0; c < 8; c++) if (V[i + C[c]] < 0) m |= 1 << c; if (!m || m === 255) continue; let n = 0, a = 0, b = 0, d = 0; for (const [p, q] of E) { if ((m >> p & 1) === (m >> q & 1)) continue; const u = V[i + C[p]], t = u / (u - V[i + C[q]]); a += O[p][0] + (O[q][0] - O[p][0]) * t; b += O[p][1] + (O[q][1] - O[p][1]) * t; d += O[p][2] + (O[q][2] - O[p][2]) * t; n++; } at[i] = P.length / 3; P.push(x0 + (l + a / n) * h, y0 + (j + b / n) * h, z0 + (k + d / n) * h); }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let l = 1; l < nx - 1; l++) { const i = l + j * nx + k * S, s = V[i] < 0; for (const [u, v, w] of [[1, nx, S], [nx, S, 1], [S, 1, nx]]) { if ((V[i + u] < 0) === s) continue; const a = at[i], b = at[i - v], c = at[i - v - w], d = at[i - w]; if (s) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c); } }
  const N = new Float32Array(P.length), e = 0.004;
  for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; let a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e); const l = hypot(a, b, c) || 1; a /= l; b /= l; c /= l; N[i] = a; N[i + 1] = b; N[i + 2] = c; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(I); return g;
}
/** The same skin with colours from paint(x, y, z, normal). */
function tint(skin, paint) {
  const P = skin.attributes.position.array, N = skin.attributes.normal.array, K = new Float32Array(P.length), col = new THREE.Color(), g = new THREE.BufferGeometry();
  for (let i = 0; i < P.length; i += 3) { col.setRGB(...paint(P[i], P[i + 1], P[i + 2], [N[i], N[i + 1], N[i + 2]]), THREE.SRGBColorSpace); K[i] = col.r; K[i + 1] = col.g; K[i + 2] = col.b; }
  g.setAttribute('position', skin.attributes.position); g.setAttribute('normal', skin.attributes.normal); g.setAttribute('color', new THREE.BufferAttribute(K, 3)); g.setIndex(skin.index); return g;
}
const hash = (x, y, z) => { const n = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
const mist = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (t) => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), w = s(z - k); let r = 0; for (let c = 0; c < 8; c++) { const a = c & 1, b = c >> 1 & 1, d = c >> 2 & 1; r += hash(i + a, j + b, k + d) * (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w); } return r; };
const over = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
const hair = (x, y, z, c, k = 0.05) => { const n = (mist(x * 26, y * 26, z * 9) - 0.5) * k * 2 + (mist(x * 5, y * 5, z * 5) - 0.5) * k; return [c[0] + n, c[1] + n * 0.9, c[2] + n * 0.7]; };

/* ---------- a tiger lying with its head up ---------- */
const HX = [0, 1.2, 0.86];
export function tiger(h = 0.045) {
  const f = body([
    [limb([0, 0.5, -0.85], [0, 0.56, 0.35], 0.42, 0.44), 0.1], [ball(0.34, 0.5, 0.36, 0.22, 0.4, 0.34), 0.22, 1], [ball(0.37, 0.4, -0.78, 0.25, 0.39, 0.46), 0.2, 1],
    [limb([0.56, 0.13, -0.95], [0.6, 0.12, -0.32], 0.12, 0.11), 0.12, 1], [ball(0.6, 0.11, -0.2, 0.15, 0.11, 0.19), 0.08, 1],
    [limb([0.36, 0.3, 0.5], [0.33, 0.15, 1.28], 0.19, 0.14), 0.16, 1], [ball(0.33, 0.13, 1.4, 0.18, 0.13, 0.21), 0.08, 1], [limb([0.27, 0.12, 1.6], [0.27, 0.05, 1.62], 0.012), -0.05, 1], [limb([0.39, 0.12, 1.6], [0.39, 0.05, 1.62], 0.012), -0.05, 1],
    [limb([0, 0.72, 0.42], [0, 1.08, 0.72], 0.4, 0.36), 0.2],
    [ball(HX[0], HX[1], HX[2], 0.43, 0.38, 0.4), 0.14], [ball(0.32, 1.08, 0.82, 0.17, 0.27, 0.22), 0.14, 1], [ball(0, 1.3, 1.08, 0.13, 0.13, 0.22), 0.14], [ball(0.1, 1.07, 1.24, 0.155, 0.13, 0.14), 0.07, 1], [ball(0, 0.94, 1.16, 0.13, 0.08, 0.12), 0.07],
    [ball(0.31, 1.55, 0.76, 0.14, 0.17, 0.075), 0.07, 1], [ball(0.31, 1.56, 0.84, 0.085, 0.11, 0.05), -0.04, 1], [ball(0.175, 1.28, 1.2, 0.075, 0.06, 0.07), -0.06, 1],
    ...rope([[0, 0.42, -1.2], [0.2, 0.22, -1.42], [0.55, 0.12, -1.42], [0.86, 0.1, -1.15], [0.95, 0.1, -0.75], [0.93, 0.12, -0.4], [0.84, 0.2, -0.16]], (t) => 0.11 - t * 0.015).map((r) => [r, 0.05]),
  ]);
  const ORANGE = hex('#d8832c'), DEEP = hex('#b5520f'), CREAM = hex('#f6ead2'), INK = hex('#17100c'), PINK = hex('#c46a5a');
  const paint = (x, y, z, n) => {
    const ax = abs(x), head = z > 0.52 && y > 0.86, tail = z < -1.18 || (x > 0.74 && y < 0.32 && z < 0), leg = !tail && !head && y < 0.32; let c = over(ORANGE, DEEP, step(0.4, 1, n[1]) * 0.5);
    if (head) {
      const hx = ax / 0.43, hy = (y - HX[1]) / 0.38, wob = (mist(x * 9, y * 9, z * 9) - 0.5) * 0.12;
      c = over(c, CREAM, max(step(0.09, 0.02, hypot((ax - 0.19) / 1.4, y - 1.385) - 0.035), step(-0.06, -0.26, hy + wob - step(0.35, 0.8, hx) * 0.1) * step(0.72, 1.0, z), step(0.62, 0.78, hx) * step(0.25, -0.05, hy)));
      let k = 0; const top = step(1.36, 1.44, y); for (const [o, w] of [[0, 0.03], [0.1, 0.024], [0.2, 0.02]]) k = max(k, step(w, w * 0.45, abs(ax - o - (y - 1.4) * 0.35 * (o ? 1 : 0))) * top * step(1.0, 0.94, abs((z - 0.8) / 0.5)));
      const arc = hypot(ax, (y - 1.18) * 1.05); for (const r of [0.36, 0.45, 0.54]) k = max(k, step(0.028, 0.012, abs(arc - r + wob * 0.25)) * step(0.55, 0.75, hx) * step(1.05, 0.9, z)); k = max(k, step(0.022, 0.01, abs(z - 0.62 + (y - 1.2) * 0.3 + wob * 0.4)) * step(0.3, 0.5, abs(hy) + hx * 0.4));
      const ex = ax - 0.175, ey = y - 1.28; k = max(k, step(0.03, 0.012, abs(hypot(ex, ey * 1.25) - 0.085)) * step(1.02, 1.1, z), step(0.02, 0.006, abs(ax - 0.1 - (1.24 - y) * 0.1)) * step(1.27, 1.22, y) * step(1.12, 1.18, y) * 0.75);
      if (y > 1.43 && ax > 0.17) { const back = n[2] < 0.1; k = back ? step(0.12, 0.05, hypot(ax - 0.31, y - 1.58) - 0.03) < 0.5 ? 1 : 0 : max(0, step(0.09, 0.12, hypot((ax - 0.31) * 0.95, (y - 1.55) * 0.8)) * 0.9); if (!back) c = over(c, CREAM, step(0.11, 0.07, hypot(ax - 0.31, y - 1.55))); }
      c = over(c, INK, k);
      const nose = step(0.012, -0.012, max(ax - 0.02 - (y - 1.105) * 0.75, abs(y - 1.15) - 0.05)) * step(1.24, 1.28, z); c = over(c, PINK, nose);
      c = over(c, INK, max(step(0.014, 0.005, ax) * step(1.09, 1.06, y) * step(0.99, 1.02, y) * step(1.22, 1.28, z), step(0.018, 0.006, abs(y - 0.985 - ax * 0.35)) * step(0.2, 0.17, ax) * step(1.16, 1.22, z)));
      for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) c = over(c, INK, step(0.014, 0.006, hypot(ax - 0.1 - q * 0.04, y - 1.09 + r * 0.035)) * step(1.25, 1.29, z) * 0.8);
      return hair(x, y, z, c, 0.035);
    }
    const under = tail ? 0 : leg ? step(0.2, -0.4, n[0] * Math.sign(x)) * 0.8 : max(step(0.34, 0.16, y) * step(0.4, 0.2, ax), step(0.75, 0.95, z + n[2] * 0.2) * step(0.3, 0.12, ax)); c = over(c, CREAM, under);
    // Stripes: bands that wander, split and thin out toward the belly.
    const w = mist(x * 2.6 + 3, y * 2.4, z * 2.2) - 0.5, w2 = mist(x * 7, y * 5, z * 6 + 7) - 0.5; let k;
    if (tail) { const run = z < -1.18 && x < 0.5 ? x * 2.2 - y : z * 1.6; k = step(0.05, 0.25, sin(run * 11)) ; if (z > -0.3) k = 1; }
    else if (leg) k = step(0.45, 0.62, sin(z * 17 + w * 5 + ax * 3)) * step(1.25, 1.1, z) * step(-0.1, 0.3, n[1] + abs(n[0]) * 0.6);
    else { const s = sin(z * 15.5 + w * 6 + sin(ax * 5) * 0.9 + (y - 0.6) * 1.6), thin = mix(0.12, 0.72, step(0.75, 0.22, y)) + w2 * 0.5; k = step(thin, thin + 0.18, s) * step(0.1, 0.25, y); k *= 1 - step(0.92, 1.1, z); }
    return hair(x, y, z, over(c, INK, k), 0.045);
  };
  const g = tint(carve(f, [-0.85, -0.03, -1.6], [1.12, 1.8, 1.7], h), paint), eyes = new THREE.Group();
  const iris = new THREE.MeshPhysicalMaterial({ color: '#a87a14', roughness: 0.25, clearcoat: 1 }), black = new THREE.MeshPhysicalMaterial({ color: '#0a0705', roughness: 0.2, clearcoat: 1 });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.066, 24, 18), iris); e.position.set(s * 0.175, 1.28, 1.15); const p = new THREE.Mesh(new THREE.SphereGeometry(0.036, 18, 14), black); p.position.set(s * 0.17, 1.285, 1.2); eyes.add(e, p); }
  return { g, eyes };
}

/* ---------- a goat lying with its legs tucked in ---------- */
let hide = null;
/** coat: 0 white with brown, 1 brown, 2 black, 3 fawn. */
export function goat(coat = 0, h = 0.052) {
  const horn = [[0.1, 1.38, 0.52], [0.14, 1.53, 0.43], [0.2, 1.6, 0.28], [0.27, 1.57, 0.12], [0.33, 1.45, 0.02]];
  const f = body([
    [limb([0, 0.44, -0.62], [0, 0.47, 0.2], 0.38, 0.35), 0.1], [ball(0, 0.36, -0.2, 0.44, 0.33, 0.55), 0.2], [ball(0.28, 0.36, -0.58, 0.2, 0.33, 0.33), 0.16, 1], [ball(0.24, 0.42, 0.24, 0.17, 0.32, 0.25), 0.16, 1],
    [limb([0.4, 0.11, -0.62], [0.45, 0.09, -0.12], 0.09, 0.07), 0.08, 1], [ball(0.45, 0.08, -0.04, 0.075, 0.07, 0.1), 0.03, 1], [limb([0.27, 0.16, 0.4], [0.27, 0.1, 0.74], 0.11, 0.09), 0.1, 1], [limb([0.27, 0.1, 0.74], [0.3, 0.07, 0.42], 0.08, 0.06), 0.04, 1],
    [limb([0, 0.62, 0.22], [0, 1.16, 0.48], 0.25, 0.17), 0.18],
    [ball(0, 1.25, 0.56, 0.19, 0.19, 0.22), 0.1], [limb([0, 1.2, 0.62], [0, 1.03, 0.95], 0.155, 0.1), 0.08], [ball(0, 1.0, 0.97, 0.105, 0.09, 0.09), 0.05], [ball(0.13, 1.27, 0.62, 0.07, 0.06, 0.08), 0.06, 1],
    [limb([0, 0.95, 0.86], [0, 0.72, 0.84], 0.055, 0.015), 0.05],
    [ball(0.36, 1.18, 0.48, 0.21, 0.055, 0.09, 0.3), 0.06, 1], [ball(0.38, 1.21, 0.51, 0.15, 0.03, 0.05, 0.3), -0.03, 1],
    ...rope(horn, (t) => 0.085 - t * 0.06).map((r) => [r, 0.02, 1]), [limb([0, 0.62, -0.95], [0, 0.82, -1.12], 0.08, 0.05), 0.08],
  ]);
  const COATS = [['#f1e7d6', '#f8f2e6', '#7a4a28'], ['#8a5228', '#e8d3b0', '#5a3014'], ['#2b221d', '#d9cbb6', '#15100d'], ['#cda06a', '#f3e6cd', '#7c4c22']], [A, B, C] = COATS[coat].map(hex), HORN = hex('#6d5a45'), PINK = hex('#d59a8a'), INK = hex('#17100c');
  const paint = (x, y, z, n) => {
    const ax = abs(x), w = mist(x * 2.2 + coat * 9, y * 2.2, z * 2.2); let c = A;
    c = over(c, C, step(0.56, 0.62, w) * (coat === 1 || coat === 2 ? 0.3 : 0.92) * step(0.95, 0.8, y)); c = over(c, B, step(0.3, 0.12, y) * 0.8);
    const isHorn = (y > 1.43 && z < 0.56) || (ax > 0.24 && y > 1.36 && z < 0.3);
    if (isHorn) { const r = sin((y * 1.1 - z * 1.5) * 34) * 0.5 + 0.5; return hair(x, y, z, over(HORN, hex('#3a2c20'), r * 0.6), 0.03); }
    if (y > 0.9 && z > 0.4) { c = over(c, B, step(0.055, 0.03, ax) * step(0.55, 0.65, z) * (coat ? 0.85 : 0)); if (coat === 0) c = over(c, C, step(0.09, 0.13, ax) * step(1.36, 1.28, y) * step(1.05, 1.12, y) * step(0.45, 0.6, z) * 0.85);
      if (ax > 0.22 && y > 1.05) c = over(c, PINK, step(0.15, 0.4, n[2]) * 0.55); c = over(c, over(PINK, INK, coat === 2 ? 0.8 : 0.25), step(0.98, 1.02, z)); c = over(c, INK, step(0.022, 0.012, hypot(ax - 0.05, y - 1.03)) * step(1, 1.03, z) + step(0.013, 0.006, abs(y - 0.965)) * step(0.98, 1.0, z)); }
    if ((ax > 0.36 && y < 0.18 && z > -0.1) || (y < 0.17 && z > 0.3 && z < 0.44)) c = over(c, hex('#3a2a1e'), 0.85);
    return hair(x, y, z, c, 0.05);
  };
  hide ||= carve(f, [-0.66, -0.03, -1.25], [0.66, 1.92, 1.12], h); const g = tint(hide, paint), eyes = new THREE.Group(), iris = new THREE.MeshPhysicalMaterial({ color: '#7d5a1e', roughness: 0.25, clearcoat: 1 }), black = new THREE.MeshPhysicalMaterial({ color: '#0a0705', roughness: 0.2, clearcoat: 1 });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 20, 14), iris); e.position.set(s * 0.155, 1.275, 0.665); const p = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), black); p.scale.set(1, 0.6, 1.3); p.position.set(s * 0.183, 1.28, 0.69); eyes.add(e, p); }
  return { g, eyes };
}
