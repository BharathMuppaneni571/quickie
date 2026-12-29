// Coconut palms and banana plants: leaves drawn once, laid on strips that bend, in a full, a lighter and a flat copy.

import { THREE, rng, canvas, texture, lerp, clamp } from './geo.js';
import { leafMaterial, flatten, twoFaces } from './plants.js';
const V = THREE.Vector3, TAU = Math.PI * 2, UP = new V(0, 1, 0);

/* One picture for the whole palm: a frond along the top, ringed bark under it, and a plain corner for the nuts. */
const PW = 1024, PH = 512, MID = 216, HALF = 210, BARK = [446, 504], PLAIN = [1000, 475];
const palmArt = () => canvas(PW, PH, (g) => {
  const r = rng(11), leaflet = (x, side, t, k) => {
    const len = HALF * (t < 0.1 ? lerp(0.35, 0.95, t / 0.1) : lerp(1, 0.30, ((t - 0.1) / 0.9) ** 1.7)) * (0.86 + r() * 0.16), a = lerp(1.32, 0.42, t ** 0.8) + (r() - 0.5) * 0.12, w = lerp(8.5, 4.6, t) * (0.85 + r() * 0.3), X = Math.cos(a), Y = Math.sin(a) * side;
    const ex = x + X * len / Math.sin(a) * 0.62, ey = MID + side * len, mx = x + X * len * 0.42, my = MID + Y * len * 0.52, nx = -Y * w, ny = X * w, tone = clamp(k + (r() - 0.5) * 0.3), G = g.createLinearGradient(x, MID, ex, ey);
    const c = [lerp(34, 122, tone), lerp(70, 160, tone), lerp(14, 40, tone)]; G.addColorStop(0, `rgb(${c.map((v) => v * 0.82 | 0)})`); G.addColorStop(0.6, `rgb(${c.map((v) => v | 0)})`); G.addColorStop(1, r() < 0.22 ? '#a8903c' : `rgb(${[c[0] * 1.22, c[1] * 1.10, c[2]].map((v) => v | 0)})`);
    g.fillStyle = G; g.beginPath(); g.moveTo(x - 3, MID); g.quadraticCurveTo(mx + nx, my + ny, ex, ey); g.quadraticCurveTo(mx - nx, my - ny, x + 5, MID); g.fill(); g.strokeStyle = 'rgba(222,226,140,.38)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, MID); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
  };
  for (const [n, k, o] of [[46, 0.22, 7], [60, 0.62, 0]]) for (let i = 0; i < n; i++) { const t = i / (n - 1), x = 44 + o + t * 948; for (const s of [-1, 1]) leaflet(x + r() * 5, s, t, k); }
  g.fillStyle = '#a7a54a'; g.beginPath(); g.moveTo(0, MID - 9); g.lineTo(1010, MID - 1.5); g.lineTo(1010, MID + 1.5); g.lineTo(0, MID + 9); g.fill(); g.fillStyle = 'rgba(70,80,24,.5)'; g.fillRect(0, MID + 2, 700, 3);
  // Bark: grey, with a dark ring wherever a frond once grew, and pale patches.
  g.fillStyle = '#9b8d79'; g.fillRect(0, 440, PW, 72); for (let i = 0; i < 900; i++) { const q = r(); g.fillStyle = q > 0.5 ? `rgba(196,184,160,${0.1 + r() * 0.25})` : `rgba(66,54,42,${0.1 + r() * 0.28})`; g.fillRect(r() * PW, 440 + r() * 72, 2 + r() * 9, 3 + r() * 14); }
  for (let x = 4; x < 980; x += 11 + r() * 5) { g.strokeStyle = `rgba(54,42,32,${0.55 + r() * 0.35})`; g.lineWidth = 2 + r() * 1.6; g.beginPath(); g.moveTo(x, 438); for (let y = 440; y <= 512; y += 12) g.lineTo(x + (r() - 0.5) * 4, y); g.stroke(); g.strokeStyle = 'rgba(214,202,178,.45)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x + 3.4, 440); g.lineTo(x + 3.4, 512); g.stroke(); }
  g.fillStyle = '#ffffff'; g.fillRect(984, 440, 40, 72);
});

/** Collects points with their own light, tone and place in the picture. */
function skinOf() {
  const P = [], N = [], U = [], C = [], I = [], v = (p, n, u, w, c) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); U.push(u, w); C.push(...c); return P.length / 3 - 1; };
  return { v, tri: (...a) => I.push(...a), quad: (a, b, c, d) => I.push(a, b, c, c, b, d), geo() { const g = new THREE.BufferGeometry(); for (const [n, a, w] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, w)); g.setIndex(I); return g; } };
}
/** One frond: it leaves the crown at `rise`, bends by `droop` along its length, and its leaflets hang from the rib on both sides. */
function frond(k, o, turn, rise, droop, L, seg, r, tint, wide = 0.2) {
  const p = o.clone(), side = new V(-Math.sin(turn), (r() - 0.5) * 0.5, Math.cos(turn)).normalize(), out = new V(Math.cos(turn), 0, Math.sin(turn)), n = new V(), a = new V(), rows = []; let e = rise;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, hang = lerp(0.30, 1.05, t) + (rise < 0 ? 0.35 : 0), W = L * wide * (t < 0.06 ? 0.5 : 1), shade = lerp(0.62, 1.12, Math.min(1, t * 1.6)), row = [];
    n.copy(out).multiplyScalar(-Math.sin(e)).addScaledVector(UP, Math.cos(e));
    for (const s of [-1, 1]) { const m = n.clone().multiplyScalar(0.75).addScaledVector(side, s * 0.42).addScaledVector(UP, 0.42).addScaledVector(out, 0.18).normalize(), c = tint.map((x) => x * shade); row.push(k.v(p, m, t, 1 - MID / PH, c)); a.copy(p).addScaledVector(side, s * W * Math.cos(hang)).addScaledVector(n, -W * Math.sin(hang) * 0.55); a.y -= W * Math.sin(hang) * 0.45; row.push(k.v(a, m, t, 1 - (MID + s * HALF) / PH, c.map((x) => x * 1.06))); }
    rows.push(row); const ds = L / seg; e -= droop * (0.45 + 1.1 * t) / seg; p.addScaledVector(out, Math.cos(e) * ds).addScaledVector(UP, Math.sin(e) * ds);
  }
  for (let i = 0; i < seg; i++) { const A = rows[i], B = rows[i + 1]; k.quad(A[0], B[0], A[1], B[1]); k.quad(A[2], A[3], B[2], B[3]); }
}
function trunk(k, path, r0, r1, round, seg) {
  const o = new V(), n = new V(); let was = null; for (let i = 0; i <= seg; i++) { const t = i / seg, R = lerp(r0, r1, t ** 0.7) + (t < 0.06 ? 0.010 * (1 - t / 0.06) : 0), row = []; path(t, o); for (let j = 0; j <= round; j++) { const a = j / round * TAU; n.set(Math.cos(a), 0.05, Math.sin(a)); const c = lerp(0.78, 0.95, clamp(t * 4)); row.push(k.v(o.clone().addScaledVector(n, R), n, t * 0.95, 1 - lerp(BARK[0], BARK[1], j / round) / PH, [c, c, c * 0.97])); } if (was) for (let j = 0; j < round; j++) k.quad(was[j], row[j], was[j + 1], row[j + 1]); was = row; }
}
/** A palm one unit tall: `lean` is how far its crown stands out from its foot. */
function palm(sd, lean, n, seg, round, tall, wide, nuts) {
  const r = rng(sd), k = skinOf(), top = new V(lean, 0.735, 0), path = (t, o) => o.set(lean * (t ** 1.7) + 0.012 * Math.sin(t * 5 + sd), -0.02 + 0.755 * t, 0.010 * Math.sin(t * 4 + sd * 2)); path(1, top);
  trunk(k, path, 0.0165, 0.0105, round, tall);
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, old = u > 0.93, tint = old ? [1.25, 0.86, 0.50] : u > 0.80 ? [1.18, 1.02, 0.7] : u < 0.18 ? [1.12, 1.15, 0.85] : [0.92 + r() * 0.16, 0.95 + r() * 0.12, 0.9];
    frond(k, top.clone().add(new V(0, 0.012 * (1 - u), 0)), i * 2.39996 + r() * 0.4, old ? -0.85 : lerp(1.36, -0.12, u ** 0.85) + (r() - 0.5) * 0.18, old ? 0.6 : lerp(0.75, 1.55, u) + (r() - 0.5) * 0.3, 0.375 * (0.72 + 0.36 * Math.sin(0.5 + u * 2.3)) * (0.92 + r() * 0.16), seg, r, tint, wide); }
  // Nuts in the crook of the lowest fronds.
  for (let i = 0; i < nuts; i++) { const a = i * 2.4 + r(), g = new THREE.IcosahedronGeometry(0.0145 + r() * 0.004, nuts > 6 ? 1 : 0), Q = g.attributes.position, o = new V(top.x + Math.cos(a) * (0.018 + r() * 0.016), top.y - 0.012 - r() * 0.030, top.z + Math.sin(a) * (0.018 + r() * 0.016)), c = new THREE.Color(r() < 0.55 ? '#86992f' : '#c08a34'), q = new V(), ix = []; for (let j = 0; j < Q.count; j++) { q.fromBufferAttribute(Q, j); const m = q.clone().normalize(), s = 0.62 + 0.4 * m.y; ix.push(k.v(q.setY(q.y * 1.25).add(o), m, PLAIN[0] / PW, 1 - PLAIN[1] / PH, [c.r * s, c.g * s, c.b * s])); } for (let j = 0; j < ix.length; j += 3) k.tri(ix[j], ix[j + 1], ix[j + 2]); }
  return k.geo();
}
/** A young palm: fronds straight from the ground. */
function young(sd, n, seg) { const r = rng(sd), k = skinOf(); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; frond(k, new V(0, 0.02, 0), i * 2.39996 + r() * 0.4, lerp(1.42, 0.62, u) + (r() - 0.5) * 0.15, lerp(0.7, 1.5, u), 0.92 * (0.75 + r() * 0.35), seg, r, [0.95 + r() * 0.2, 1.05, 0.85], 0.17); } return k.geo(); }

/* A banana leaf: one broad blade with a pale rib, torn by the wind. */
const bananaArt = () => canvas(512, 256, (g) => {
  const r = rng(6), G = g.createLinearGradient(0, 0, 512, 0); G.addColorStop(0, '#5f8a2c'); G.addColorStop(0.5, '#79a838'); G.addColorStop(1, '#93b544'); g.fillStyle = G; g.beginPath(); g.moveTo(30, 100); g.bezierCurveTo(90, -14, 380, -8, 506, 100); g.bezierCurveTo(380, 208, 90, 214, 30, 100); g.fill();
  g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 90; i++) { const x = 30 + i * 5.3; for (const s of [-1, 1]) { g.strokeStyle = i % 2 ? 'rgba(40,70,16,.30)' : 'rgba(190,214,110,.22)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 100); g.lineTo(x + 26, 100 + s * 108); g.stroke(); } }
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 22; i++) { const x = 70 + r() * 400, s = r() < 0.5 ? -1 : 1, l = 40 + r() * 60; g.beginPath(); g.moveTo(x + 27, 100 + s * 112); g.lineTo(x + 27 - l * 0.24, 100 + s * (112 - l)); g.lineTo(x + 31 + r() * 9, 100 + s * 112); g.fill(); }
  g.globalCompositeOperation = 'source-over'; g.fillStyle = '#c9d48a'; g.beginPath(); g.moveTo(0, 94); g.lineTo(500, 99); g.lineTo(0, 106); g.fill(); g.fillStyle = '#8a9a4c'; g.fillRect(0, 216, 512, 40); for (let i = 0; i < 90; i++) { g.fillStyle = r() < 0.5 ? 'rgba(80,60,30,.4)' : 'rgba(190,200,120,.3)'; g.fillRect(r() * 512, 216 + r() * 40, 30 + r() * 80, 2 + r() * 4); }
});
function banana(sd, n, seg) {
  const r = rng(sd), k = skinOf(), row = [], stems = n > 8 ? 3 : 1;
  for (let q = 0; q < stems; q++) { const f = q ? new V(Math.cos(q * 2.6 + sd) * 0.24, 0, Math.sin(q * 2.6 + sd) * 0.24) : new V(), h = q ? 0.26 + r() * 0.1 : 0.46, m = Math.round(n / stems); let was = null; for (const t of [0, 1]) { const now = []; for (let j = 0; j <= 6; j++) { const a = j / 6 * TAU, nn = new V(Math.cos(a), 0.1, Math.sin(a)); now.push(k.v(f.clone().add(new V(0, -0.03 + t * h, 0)).addScaledVector(nn, lerp(0.042, 0.022, t) * (q ? 0.7 : 1)), nn, t, 1 - lerp(220, 252, j / 6) / 256, [0.8, 0.8, 0.8])); } if (was) for (let j = 0; j < 6; j++) k.quad(was[j], now[j], was[j + 1], now[j + 1]); was = now; }
    for (let i = 0; i < m; i++) { const u = (i + 0.5) / m, turn = i * 2.4 + q + r() * 0.5, L = (q ? 0.42 : 0.62) * (0.8 + r() * 0.3), out = new V(Math.cos(turn), 0, Math.sin(turn)), side = new V(-Math.sin(turn), (r() - 0.5) * 0.7, Math.cos(turn)).normalize(), p = f.clone().add(new V(0, h - 0.04, 0)); let e = lerp(1.42, 0.55, u), was2 = null; for (let j = 0; j <= seg; j++) { const t = j / seg, nn = out.clone().multiplyScalar(-Math.sin(e)).addScaledVector(UP, Math.cos(e)), W = L * 0.23, now = []; for (const s of [-1, 0, 1]) { const m2 = nn.clone().addScaledVector(side, s * 0.4).addScaledVector(UP, 0.4).normalize(), a = p.clone().addScaledVector(side, s * W * 0.93).addScaledVector(nn, s ? W * 0.30 : 0), c = lerp(0.7, 1.1, t) * (s ? 1 : 0.95); now.push(k.v(a, m2, t, 1 - (100 + s * 110) / 256, [c, c, c * 0.9])); } if (was2) { k.quad(was2[0], now[0], was2[1], now[1]); k.quad(was2[1], now[1], was2[2], now[2]); } was2 = now; const ds = L / seg; e -= lerp(1.3, 2.0, u) * (0.3 + 1.2 * t) / seg; p.addScaledVector(out, Math.cos(e) * ds).addScaledVector(UP, Math.sin(e) * ds); } } }
  return k.geo();
}

export function makePalms(gl, sun) {
  const map = texture(palmArt(), false), leaf = texture(bananaArt(), false), M = leafMaterial(map, { sun, sway: 2.0, flap: 0.22 }), B = leafMaterial(leaf, { sun, sway: 2.4, flap: 0.12 }), kinds = {};
  [[3, 0.05], [8, 0.17], [21, 0.27]].forEach(([sd, lean], i) => {
    const full = palm(sd, lean, 27, 9, 10, 16, 0.2, 9), mid = palm(sd, lean, 16, 3, 5, 5, 0.26, 0), flat = leafMaterial(flatten(gl, full, map, 0.62, 256, 256), { flat: true, sun, sway: 1.4 });
    kinds[`palm${i}`] = [[[full, M]], [[mid, M]], [[twoFaces(0.62), flat]]];
  });
  kinds.young = [[[young(5, 11, 7), M]], [[young(5, 7, 3), M]]]; kinds.banana = [[[banana(4, 17, 7), B]], [[banana(4, 8, 3), B]]];
  return kinds;
}
