import { THREE, clamp, lerp, smooth, fbm, noise } from './geo.js';
export const ROAD = 9.6;                 // metres, kerb to kerb
const P = [[-120, 6, 150], [-40, 6, 152], [42, 6, 149], [112, 8, 133], [166, 12, 95], [176, 16, 45], [142, 20, 8], [88, 23, 4], [46, 26, -24], [60, 30, -62], [112, 34, -72], [166, 38, -86], [190, 42, -130], [152, 46, -172], [86, 47, -166], [30, 45, -132], [-20, 42, -120], [-70, 38, -146], [-126, 33, -132], [-152, 28, -82], [-116, 23, -40], [-74, 19, -12], [-92, 15, 32], [-150, 11, 46], [-198, 8, 84], [-184, 6, 132]];
export const curve = new THREE.CatmullRomCurve3(P.map(([x, y, z]) => new THREE.Vector3(x, y, z)), true, 'centripetal');
curve.arcLengthDivisions = 1200;
export const LENGTH = curve.getLength();
export const N = Math.round(LENGTH / 2);
const up = new THREE.Vector3(0, 1, 0);
/** Every two metres: where the road is, which way it runs, which way is right, and how it leans. */
export const S = Array.from({ length: N }, (_, i) => {
  const u = i / N, p = curve.getPointAt(u), t = curve.getTangentAt(u), r = new THREE.Vector3().crossVectors(t, up).normalize();
  return { p, t, r, u };
});
for (let i = 0; i < N; i++) { const a = S[(i + N - 4) % N].t, b = S[(i + 4) % N].t; const turn = a.x * b.z - a.z * b.x; S[i].turn = turn; }
for (let i = 0; i < N; i++) { let s = 0; for (let k = -6; k <= 6; k++) s += S[(i + k + N) % N].turn; S[i].bank = clamp(-s / 13 * 0.42, -0.13, 0.13); S[i].k = 0; for (let k = -2; k <= 2; k++) S[i].k += S[(i + k + N) % N].turn / 5 / (8 * LENGTH / N); }
/** A point beside the road: s metres along, x metres right of the middle. */
export function onRoad(s, x = 0, lift = 0) {
  const f = ((s / LENGTH) % 1 + 1) % 1 * N, i = Math.floor(f) % N, j = (i + 1) % N, k = f - Math.floor(f), A = S[i], B = S[j];
  const p = A.p.clone().lerp(B.p, k), t = A.t.clone().lerp(B.t, k).normalize(), r = A.r.clone().lerp(B.r, k).normalize(), bank = lerp(A.bank, B.bank, k);
  const side = r.clone().multiplyScalar(Math.cos(bank)).addScaledVector(up, -Math.sin(bank)), n = new THREE.Vector3().crossVectors(side, t).normalize();
  p.addScaledVector(side, x).addScaledVector(n, lift);
  return { p, t, r: side, n, m: new THREE.Matrix4().makeBasis(side.clone().negate(), n, t).setPosition(p) };
}
export const wild = (x, z) => {
  const climb = smooth(140, -190, z);
  let h = 5 + climb * 50 + (fbm(x * 0.0085 + 3, z * 0.0085 + 8, 4) - 0.42) * lerp(8, 74, climb);
  h += smooth(150, 330, Math.abs(x)) * 34 * smooth(190, 60, z) * (0.4 + fbm(x * 0.012, z * 0.012, 3));
  h += smooth(-170, -330, z) * 46;
  h -= smooth(172, 236, z) * 13;                       // down to the lake
  return h;
};
export const LAKE = 1.6;
/** How sharply the road turns at s metres: per metre, right is positive. */
export function bend(s) { const f = ((s / LENGTH) % 1 + 1) % 1 * N, i = Math.floor(f), k = f - i; return lerp(S[i % N].k, S[(i + 1) % N].k, k); }
export const slope = (s) => S[Math.floor(((s / LENGTH) % 1 + 1) % 1 * N) % N].t.y;
export const START = 58;                 // the line is this far into the town street
export const inTown = (s) => { const q = ((s % LENGTH) + LENGTH) % LENGTH; return q < 178; };
export function ground(x, z) {
  // Far from any road a sixth of the samples says the same thing, much sooner.
  let d2 = 1e9, near = 0;
  for (let i = 0; i < N; i += 6) { const p = S[i].p, dx = p.x - x, dz = p.z - z, q = dx * dx + dz * dz; if (q < d2) { d2 = q; near = i; } }
  const step = d2 > 4900 ? 6 : 1; let sw = 0, sh = 0;
  for (let i = 0; i < N; i += step) { const p = S[i].p, dx = p.x - x, dz = p.z - z, q = dx * dx + dz * dz; if (q < d2) { d2 = q; near = i; } const w = 1 / ((q + 6) * (q + 6) * (q + 6)); sw += w; sh += w * p.y; }
  const d = Math.sqrt(d2), road = sh / sw, open = smooth(ROAD / 2 + 2.5, 52, d);
  let h = lerp(road, wild(x, z), open) + (fbm(x * 0.07, z * 0.07, 2) - 0.5) * 2.4 * smooth(7, 22, d);
  // Next to the road the land follows its lean and stays just under it.
  const A = S[near], dx = x - A.p.x, dz = z - A.p.z, side = dx * A.r.x + dz * A.r.z, along = dx * A.t.x + dz * A.t.z;
  const deck = A.p.y + A.t.y * along - Math.sin(A.bank) * clamp(side, -7, 7);
  h = lerp(deck - lerp(0.75, 0.12, smooth(4.6, 7.4, d)), h, smooth(6.6, 13, d));
  return { h, d };
}
export function gridGround(size, n) {                 // sampled once, then looked up
  const H = new Float32Array((n + 1) * (n + 1)), D = new Float32Array(H.length), st = size / n;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const g = ground(i * st - size / 2, j * st - size / 2); H[j * (n + 1) + i] = g.h; D[j * (n + 1) + i] = g.d; }
  const look = (A) => (x, z) => { const fx = clamp((x + size / 2) / st, 0, n - 0.001), fz = clamp((z + size / 2) / st, 0, n - 0.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * (n + 1) + i; return lerp(lerp(A[k], A[k + 1], u), lerp(A[k + n + 1], A[k + n + 2], u), v); };
  return { H, D, st, h: look(H), d: look(D) };
}
