import { THREE, clamp, lerp, smooth, fbm, noise } from './geo.js';
export const ROAD = 9.6;                 // metres, kerb to kerb
/** The routes. Each starts with a straight of 180 metres or so, where the line is. */
const ROUTES = {
  hills: [[-120, 6, 150], [-40, 6, 152], [42, 6, 149], [112, 8, 133], [166, 12, 95], [176, 16, 45], [142, 20, 8], [88, 23, 4], [46, 26, -24], [60, 30, -62], [112, 34, -72], [166, 38, -86], [190, 42, -130], [152, 46, -172], [86, 47, -166], [30, 45, -132], [-20, 42, -120], [-70, 38, -146], [-126, 33, -132], [-152, 28, -82], [-116, 23, -40], [-74, 19, -12], [-92, 15, 32], [-150, 11, 46], [-198, 8, 84], [-184, 6, 132]],
  pass: [[-150, 27.5, 172], [-80, 24.5, 176], [0, 24, 174], [66, 25, 166], [124, 29, 146], [160, 34, 112], [146, 39, 82], [98, 43, 74], [40, 47, 76], [-16, 51, 68], [-38, 56, 42], [-14, 60, 8], [44, 65, 12], [104, 71, 20], [156, 77, 6], [170, 82, -34], [132, 87, -62], [66, 92, -60], [8, 96, -74], [-14, 99, -112], [-46, 100, -146], [-98, 95, -152], [-146, 86.5, -128], [-166, 78.5, -84], [-152, 71, -40], [-162, 63, 6], [-196, 54.5, 44], [-212, 46, 88], [-200, 36.5, 140]],
  city: [[-150, 0, 150], [-60, 0, 151], [30, 0, 150], [112, 0, 150], [150, 0, 128], [156, 0, 80], [140, 0, 44], [96, 0, 30], [52, 2, 28], [12, 6, 16], [-4, 9, -22], [-2, 9, -72], [14, 8, -120], [58, 4, -150], [112, 0, -154], [160, 0, -136], [214, 0, -140], [236, 0, -176], [214, 0, -214], [150, 0, -222], [40, 0, -222], [-60, 0, -220], [-112, 0, -204], [-124, 0, -160], [-108, 0, -112], [-120, 0, -66], [-168, 0, -48], [-206, 0, -16], [-208, 0, 60], [-204, 0, 120], [-186, 0, 144]],
  coast: [[-250, 3.4, 170], [-160, 3.4, 171], [-74, 3.3, 169], [-22, 3.2, 156], [22, 3.2, 126], [64, 3.2, 100], [114, 3.3, 92], [162, 3.8, 103], [204, 5.8, 110], [238, 9.5, 88], [252, 15, 44], [260, 20, -2], [276, 24.5, -44], [262, 27, -84], [222, 26, -100], [192, 23.5, -124], [181, 20.5, -166], [190, 17.5, -210], [174, 14.4, -250], [130, 11.4, -264], [84, 8.8, -244], [42, 6.8, -214], [-6, 5, -186], [-50, 3.7, -140], [-96, 3.1, -98], [-156, 2.7, -84], [-216, 2.7, -92], [-262, 2.8, -62], [-262, 2.9, -8], [-258, 3, 42], [-286, 3.2, 92], [-286, 3.4, 144]],
  mine: [[-150, 20, 140], [-70, 20, 142], [10, 19, 140], [72, 17, 126], [104, 13, 88], [90, 9, 44], [46, 6, 22], [-10, 4, 18], [-58, 2, 0], [-70, 1, -44], [-36, 0, -84], [30, 0, -96], [92, 1, -92], [142, 4, -112], [152, 8, -160], [112, 12, -196], [40, 15, -204], [-40, 17, -196], [-112, 18, -172], [-152, 18, -120], [-160, 18, -56], [-176, 19, 10], [-206, 20, 62], [-206, 20, 114], [-184, 20, 136]],
};
const V3 = THREE.Vector3;
export const LAKE = 1.6;
/* The road that is laid now. These change together, when another place is chosen. */
export let place = null, curve, LENGTH, N, S;
/** Where the road goes over a gorge on a bridge, from and to in metres. */
export let SPAN = null;
const up = new THREE.Vector3(0, 1, 0);
/** Lay the road of a place. S holds, every two metres: where the road is, which way it runs, which way is right, and how it leans. */
export function lay(name) {
  if (name === place) return;
  place = name; SPAN = name === 'pass' ? [1304, 1342] : null; curve = new THREE.CatmullRomCurve3(ROUTES[name].map(([x, y, z]) => new V3(x, y, z)), true, 'centripetal'); curve.arcLengthDivisions = 1200;
  LENGTH = curve.getLength(); N = Math.round(LENGTH / 2);
  S = Array.from({ length: N }, (_, i) => { const u = i / N, p = curve.getPointAt(u), t = curve.getTangentAt(u), r = new V3().crossVectors(t, up).normalize(); return { p, t, r, u }; });
  for (let i = 0; i < N; i++) { const a = S[(i + N - 4) % N].t, b = S[(i + 4) % N].t; S[i].turn = a.x * b.z - a.z * b.x; }
  const lean = name === 'city' ? 0 : 0.42;
  for (let i = 0; i < N; i++) { let s = 0; for (let k = -6; k <= 6; k++) s += S[(i + k + N) % N].turn; S[i].bank = clamp(-s / 13 * lean, -0.13, 0.13); S[i].k = 0; for (let k = -2; k <= 2; k++) S[i].k += S[(i + k + N) % N].turn / 5 / (8 * LENGTH / N); }
  // Where the road goes over water it leaves the land and stands on a bridge: 1 on the bridge, 0 off it.
  for (const q of S) { q.out = name === 'coast' ? shore(q.p.x, q.p.z) : 0; q.over = name === 'coast' ? smooth(1, -0.6, q.out) : 0; }
}
/** A point beside the road: s metres along, x metres right of the middle. */
export function onRoad(s, x = 0, lift = 0) {
  const f = ((s / LENGTH) % 1 + 1) % 1 * N, i = Math.floor(f) % N, j = (i + 1) % N, k = f - Math.floor(f), A = S[i], B = S[j];
  const p = A.p.clone().lerp(B.p, k), t = A.t.clone().lerp(B.t, k).normalize(), r = A.r.clone().lerp(B.r, k).normalize(), bank = lerp(A.bank, B.bank, k);
  const side = r.clone().multiplyScalar(Math.cos(bank)).addScaledVector(up, -Math.sin(bank)), n = new THREE.Vector3().crossVectors(side, t).normalize();
  p.addScaledVector(side, x).addScaledVector(n, lift);
  return { p, t, r: side, n, m: new THREE.Matrix4().makeBasis(side.clone().negate(), n, t).setPosition(p) };
}
const hills = (x, z) => {
  const climb = smooth(140, -190, z);
  let h = 5 + climb * 50 + (fbm(x * 0.0085 + 3, z * 0.0085 + 8, 4) - 0.42) * lerp(8, 74, climb);
  h += smooth(150, 330, Math.abs(x)) * 34 * smooth(190, 60, z) * (0.4 + fbm(x * 0.012, z * 0.012, 3));
  h += smooth(-170, -330, z) * 46;
  h -= smooth(172, 236, z) * 13;                       // down to the lake
  return h;
};
/** Bare mountains: ribs of rock that climb to the north, and a river far below in the south. */
const ribs = (x, z, n) => { let s = 0, a = 0.5, w = 1; for (let i = 0; i < n; i++) { const wx = x + (noise(z * 1.7 + 31, x * 1.3) - 0.5) * 0.9, wz = z + (noise(x * 1.7 + 5, z * 1.3 + 17) - 0.5) * 0.9; let q = 1 - Math.abs(noise(wx, wz) * 2 - 1); q = q * (0.55 + 0.45 * q) * w; s += q * a; w = clamp(0.25 + q * 1.1); x = x * 2.07 + 13.7; z = z * 2.07 + 7.1; a *= 0.44; } return s; };
/** How far (x, z) is from a line of points, and how much of the line is behind it there. */
const beside = (L, x, z) => { let best = 1e9, run = 0; for (let i = 0; i + 1 < L.length; i++) { const [ax, az] = L[i], bx = L[i + 1][0] - ax, bz = L[i + 1][1] - az, k = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz)), d = Math.hypot(x - ax - bx * k, z - az - bz * k); if (d < best) { best = d; run = i + k; } } return [best, run]; };
/** Where the river runs: a deep gorge in the east, under the monastery, and a wider valley in the west. */
const EAST = [[262, -290], [238, -230], [226, -130], [230, -50], [216, 10], [199, 66], [206, 130], [200, 190], [190, 280]], WEST = [[-300, -290], [-285, -180], [-268, -90], [-262, -10], [-288, 70], [-292, 150], [-270, 280]];
/** The side stream: it falls off the hill, runs under the iron bridge and down to the west. [x, z, bed] */
export const STREAM = [[-114, -30, 47], [-134, -26, 45], [-158, -20, 42], [-190, -16, 28], [-222, -14, 13], [-262, -10, 0]];
/** Where the monastery's rock stands. */
export const CRAG = { x: 248, z: 92, r: 42 };
/** Rock walls close by the road on its uphill side, and drops (below 0) right beside it: from, to, side, height. */
export const BANKS = [[425, 520, 1, 13], [640, 704, -1, 17], [905, 1000, 1, 22], [1170, 1236, -1, 15], [1346, 1440, -1, 17], [196, 330, 1, -12], [352, 415, -1, -12], [716, 850, 1, -30], [985, 1060, -1, -20], [1160, 1290, 1, -26], [1352, 1500, 1, -20]];
const bare = (x, z) => {
  const out = Math.max(smooth(-130, -290, z), smooth(290, 370, Math.abs(x)) * smooth(240, 150, z)), rib = ribs(x * 0.0072 + 4.3, z * 0.0072 + 9.1, 5) - 0.44;
  let h = 24 + clamp(175 - z, -4, 300) * 0.268 + rib * lerp(26, 150, out) + smooth(-130, -330, z) * 95;
  h = lerp(h, 34 + rib * 40, smooth(215, 250, x) * smooth(-120, 0, z) * (1 - smooth(300, 370, x))); h += smooth(300, 380, x) * 26;
  h = Math.max(h, 62 - Math.hypot(x - CRAG.x, z - CRAG.z) * 1.02); return h - smooth(184, 214, z + (rib - 0.1) * 30 + (noise(x * 0.021, 4) - 0.5) * 34) * 46;
};
/** The terraced fields behind the hamlet: 1 where they are, 0 outside. */
export const fields = (x, z) => smooth(-122, -108, x + (noise(z * 0.08, 5) - 0.5) * 16) * smooth(98, 84, x + (noise(z * 0.08, 9) - 0.5) * 20) * smooth(108, 116, z) * smooth(163, 158, z);
export const TERRACE = 2.4;
/** The gorges, cut into whatever the hills and the road have made. */
const cut = (x, z, h) => {
  const rough = (fbm(x * 0.045 + 2, z * 0.045, 3) - 0.5) * 9, a = beside(EAST, x, z)[0] + rough, b = beside(WEST, x, z)[0] + rough * 1.6; h = Math.min(h, LAKE - 4 + Math.max(0, a - 9) * 1.9, LAKE - 4 + Math.max(0, b - 13) * 1.2);
  if (x < -90 && x > -290 && Math.abs(z + 20) < 70) { const [d, run] = beside(STREAM, x, z), i = Math.min(Math.floor(run), STREAM.length - 2), bed = lerp(STREAM[i][2], STREAM[i + 1][2], run - i); h = Math.min(h, bed + Math.max(0, d - 3.4 + rough * 0.25) * 2.3); }
  return h;
};
/** A tropical headland: the line where the land meets the sea, going round it from the west, and the still water behind. */
const LINE = [[-318, 104], [-318, 152], [-306, 192], [-252, 206], [-160, 207], [-88, 203], [-36, 188], [0, 160], [36, 134], [70, 117], [114, 109], [160, 120], [193, 131], [226, 123], [249, 103], [263, 75], [270, 49], [274, 22], [281, 0], [300, -26], [322, -46], [346, -74], [340, -100], [300, -108], [246, -114], [225, -120], [209, -133], [201, -149], [199, -168], [205, -190], [208, -226], [208, -262], [214, -320], [236, -378], [292, -424], [366, -452], [430, -500], [480, -660], [640, -900], [900, -1500], [-52, -1500], [-52, -430], [-30, -330], [-36, -262], [-62, -200], [-90, -148], [-118, -114], [-162, -108], [-218, -118], [-276, -98], [-296, -62], [-288, -20], [-286, 26], [-300, 62]];
const EDGE = (() => { const c = new THREE.CatmullRomCurve3(LINE.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal'), n = 170, P = []; for (let i = 0; i < n; i++) { const p = c.getPoint(i / n); P.push(p.x, p.z); } return P; })();
/** Metres inland from the nearest water: less than nothing out on it. */
export function shore(x, z) {
  let d = 1e12, inside = false;
  for (let i = 0, n = EDGE.length, ax = EDGE[n - 2], az = EDGE[n - 1]; i < n; i += 2) {
    const bx = EDGE[i], bz = EDGE[i + 1], ux = bx - ax, uz = bz - az, t = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz)), qx = ax + ux * t - x, qz = az + uz * t - z; d = Math.min(d, qx * qx + qz * qz);
    if ((az > z) !== (bz > z) && x < ux * (z - az) / uz + ax) inside = !inside; ax = bx; az = bz;
  }
  let e = inside ? Math.sqrt(d) : -Math.sqrt(d);
  e = Math.max(e, Math.min(-430 - x + (noise(z * 0.013, 3) - 0.5) * 50, 236 - z + (noise(x * 0.01, 8) - 0.5) * 30, 900), Math.min(-338 - z + (noise(x * 0.012, 5) - 0.5) * 60, 40 - x));   // the far banks
  const t = clamp(((x + 130) * 90 + (z + 176) * 111) / 20421), lane = Math.hypot(x + 130 - 90 * t, z + 176 - 111 * t) - 15, pond = Math.hypot((x + 24) / 1.7, z + 42) - 32;   // the channel under the bridge, and the pond it feeds
  return Math.min(e, lane, pond) + (fbm(x * 0.045 + 9, z * 0.045, 3) - 0.5) * 7;
}
/** 1 on the still backwater, 0 on the open sea. */
export const still = (x, z) => Math.max(smooth(214, 160, z) * smooth(-270, -300, x), smooth(60, 20, z) * smooth(66, 34, x));
/** How much of a bridge the road is at s metres. */
export const bridge = (s) => { const f = ((s / LENGTH) % 1 + 1) % 1 * N, i = Math.floor(f); return lerp(S[i % N].over, S[(i + 1) % N].over, f - i); };
/** The rice fields lie flat, a step below the road. */
export const RICE = 1.05;
export const paddy = (x, z) => { const w = (noise(x * 0.03, z * 0.03) - 0.5) * 16; return smooth(0, 9, Math.min(x + 247 + w * 0.4, -106 - x + w, z + 70 + w * 0.4, 96 - z + w)); };
const coast = (x, z) => {
  const e = shore(x, z), calm = still(x, z), high = smooth(-60, 260, x - 0.9 * Math.max(0, z + 20)) * lerp(1, 0.25, smooth(-250, -330, z)), n = fbm(x * 0.016 + 4, z * 0.016 + 6, 4) - 0.45;
  let top = 2.5 + high * 25 + n * lerp(2.2, 20, high) + smooth(60, 220, e) * smooth(-270, -400, z) * smooth(-60, 60, x) * 60 * (0.3 + n) + smooth(130, 50, Math.hypot(x - 352, z + 512)) * 30;
  top = lerp(Math.max(top, 2.2), RICE - 0.35, paddy(x, z));
  const bank = lerp(Math.max(-2.2, e * 0.12 - 1), top, smooth(-3.5, 4.5, e)); if (calm > 0.99) return bank;
  const beach = e < 0 ? Math.max(-9, e * 0.085) : e * 0.085 + e * e * 0.0009, bluff = smooth(9, 17, top), rib = (fbm(x * 0.09, z * 0.09, 3) - 0.5) * 9;
  return lerp(lerp(Math.min(beach, top, beach * 0.6 + 1.3), lerp(Math.max(-8, -1.4 + e * 0.2), top, smooth(-1, 8, e + rib * 0.7) * 0.9 + 0.1 * smooth(7, 24, e)), bluff), bank, calm);
};
export const wild = (x, z) => place === 'coast' ? coast(x, z) : place === 'pass' ? cut(x, z, bare(x, z)) : hills(x, z);
lay('hills');
/** How sharply the road turns at s metres: per metre, right is positive. */
export function bend(s) { const f = ((s / LENGTH) % 1 + 1) % 1 * N, i = Math.floor(f), k = f - i; return lerp(S[i % N].k, S[(i + 1) % N].k, k); }
export const slope = (s) => S[Math.floor(((s / LENGTH) % 1 + 1) % 1 * N) % N].t.y;
export const START = 58;                 // the line is this far into the town street
export const inTown = (s) => { const q = ((s % LENGTH) + LENGTH) % LENGTH; return q < 178; };
export function ground(x, z) {
  // Far from any road a sixth of the samples says the same thing, much sooner.
  let d2 = 1e9, near = 0; const pass = place === 'pass';
  for (let i = 0; i < N; i += 6) { const p = S[i].p, dx = p.x - x, dz = p.z - z, q = dx * dx + dz * dz; if (q < d2) { d2 = q; near = i; } }
  const step = d2 > 4900 ? 6 : 1, own = S[near].p.y; let sw = 0, sh = 0;
  // On the pass the lower road wins ground from the one above it, so that the upper one stands over a drop.
  for (let i = 0; i < N; i += step) { const p = S[i].p, dx = p.x - x, dz = p.z - z, q = dx * dx + dz * dz; if (q < d2) { d2 = q; near = i; } if (pass && q > 12 * d2 + 900) continue; let w = 1 / ((q + 6) * (q + 6) * (q + 6)); if (pass) w *= w * Math.exp(clamp((own - p.y) * 0.75, -10, 10)); sw += w; sh += w * p.y; }
  const d = Math.sqrt(d2), road = sh / sw, sea = place === 'coast', out = sea && d < 90 ? shore(x, z) : 0, open = pass ? smooth(15, 62, d) : smooth(ROAD / 2 + 2.5, sea ? lerp(26, 19, smooth(5, 9, road)) : 52, d);
  let land = pass ? bare(x, z) : wild(x, z);
  // Nothing may stand between the road and its view of the sea.
  if (sea && d < 90) { const over = S[near].out - out; land = lerp(land, Math.min(land, road - 1 - 0.34 * Math.max(0, over)), smooth(0, 6, over) * smooth(66, 46, out) * smooth(90, 55, d)); }
  let h = lerp(road, land, open) + (fbm(x * 0.07, z * 0.07, 2) - 0.5) * (sea ? 0.5 : 2.4) * smooth(7, 22, d);
  // Next to the road the land follows its lean and stays just under it.
  const A = S[near], dx = x - A.p.x, dz = z - A.p.z, side = dx * A.r.x + dz * A.r.z, along = dx * A.t.x + dz * A.t.z;
  const deck = A.p.y + A.t.y * along - Math.sin(A.bank) * clamp(side, -7, 7);
  let by = smooth(6.6, 13, d);
  if (pass) {
    const s = near / N * LENGTH;
    for (const [a, b, sd, H] of BANKS) if (sd * side > 0 && d < 52) { const e = Math.min(26, (b - a) * 0.4), k = smooth(a, a + e, s) * smooth(b, b - e, s) * smooth(52, 28, d), to = A.p.y + H * (0.72 + 0.6 * fbm(s * 0.045, d * 0.03, 3)); if (k) h = H > 0 ? Math.max(h, lerp(h, to, k * smooth(8.2, 14, d))) : Math.min(h, lerp(h, to, k * smooth(6.4, 19, d))); }
    const f = fields(x, z); if (f) { const q = h / TERRACE, k = Math.floor(q); h = lerp(h, (k + smooth(0.62, 0.98, q - k)) * TERRACE, f); }
    h = cut(x, z, h); by = Math.max(smooth(6, 10.5, d), smooth(SPAN[0] - 1, SPAN[0] + 2, s) * smooth(SPAN[1] + 1, SPAN[1] - 2, s));
  }
  h = lerp(deck - lerp(0.75, 0.12, smooth(4.6, 7.4, d)), h, by);
  if (A.over) h = lerp(h, land, A.over);
  return { h, d };
}
export function gridGround(size, n) {                 // sampled once, then looked up
  const H = new Float32Array((n + 1) * (n + 1)), D = new Float32Array(H.length), st = size / n;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const g = ground(i * st - size / 2, j * st - size / 2); H[j * (n + 1) + i] = g.h; D[j * (n + 1) + i] = g.d; }
  const look = (A) => (x, z) => { const fx = clamp((x + size / 2) / st, 0, n - 0.001), fz = clamp((z + size / 2) / st, 0, n - 0.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * (n + 1) + i; return lerp(lerp(A[k], A[k + 1], u), lerp(A[k + n + 1], A[k + n + 2], u), v); };
  return { H, D, st, h: look(H), d: look(D) };
}
