// The monastery of the high pass, and the rock it stands on: one great crag, straight up out of the river.

import { THREE, rng, clamp, lerp, smooth, fbm, noise, at } from './geo.js';
import { CRAG } from './track.js';

/** The way its front looks: back along the start straight. */
const FX = -0.955, FZ = 0.296, TOP = 106, TURN = Math.atan2(FX, FZ);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
/** Its uneven top, going down in shelves towards the front. */
const crown = (x, z) => { const dx = x - CRAG.x, dz = z - CRAG.z, f = dx * FX + dz * FZ, c = dx * FZ - dz * FX, s = 21 * smooth(-1, 27, f); return TOP - s - 10 * smooth(9, 26, Math.abs(c)) - 13 * smooth(4, 22, -f) + (fbm(x * 0.12, z * 0.12, 2) - 0.5) * 2.4; };
const reach = (a) => 37 * (0.80 + 0.42 * fbm(Math.cos(a) * 2.1 + 5, Math.sin(a) * 2.1 + 9, 3));

/** One skin from the top to under the water: buttresses, gullies and beds of hard and soft stone. */
export function cragSkin() {
  const A = 216, rows = 104, cap = 14, edge = 0.66, P = new Float32Array(A * (rows + 1) * 3), C = new Float32Array(A * (rows + 1) * 3), I = [];
  for (let i = 0; i < A; i++) { const a = i / A * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), R = reach(a), brow = crown(CRAG.x + ca * R * edge, CRAG.z + sa * R * edge), foot = -6;
    for (let j = 0; j <= rows; j++) {
      const k = (j * A + i) * 3; let r, y, dark = 1;
      if (j <= cap) { r = R * edge * (j / cap) ** 0.8; y = crown(CRAG.x + ca * r, CRAG.z + sa * r); }
      else {
        const t = (j - cap) / (rows - cap); y = lerp(brow, foot, t);
        // Pillars run down it, beds run round it, and the whole leans back a little towards the top.
        const lean = y + ca * 3 + sa * 5, pillar = 1 - Math.abs(fbm(a * 5.1 + 3 + noise(y * 0.03, 8) * 0.5, y * 0.012 + 2, 3) * 2 - 1), bed = smooth(0.36, 0.60, noise(lean * 0.23, 4 + a * 0.35)) + 0.55 * smooth(0.4, 0.6, noise(lean * 0.71, 30 + a * 0.7)), chip = fbm(a * 22, y * 0.16, 3) - 0.5, out = smooth(0, 0.06, t);
        const gully = smooth(0.62, 0.86, pillar); r = R * edge + (R * 0.36) * (t * 0.55 + 0.45 * smooth(0.1, 1, fbm(t * 5 + a, 17, 2) * 0.5 + t * 0.7)) + out * ((bed - 0.6) * 2.5 + chip * 3.0 - gully * 5.6 + 1.4); y += chip * 0.8 * out; dark = 1 - 0.42 * gully - 0.16 * (1 - Math.min(1, bed));
      }
      P[k] = CRAG.x + ca * r; P[k + 1] = y; P[k + 2] = CRAG.z + sa * r; C[k] = C[k + 1] = C[k + 2] = clamp(dark * (0.86 + 0.14 * smooth(0, 60, y)));
      if (j < rows) { const q = j * A + i, w = j * A + (i + 1) % A; I.push(q, w, q + A, w, w + A, q + A); }
    } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}

/** White houses stepping up the shelves to a red hall under gilded roofs. Returns painted parts, lit windows, and high points to hang flags from. */
export function gompa() {
  const r = rng(4), P = [], L = [], tops = [], turn = (x, y, z) => at(x, y, z, 0, TURN), spot = (c, f) => [CRAG.x + FX * f + FZ * c, CRAG.z + FZ * f - FX * c];
  const tint = (c, h) => (x, y) => new THREE.Color(c).multiplyScalar(0.80 + 0.20 * clamp((y + h / 2) / 3));
  const block = (c, f, w, h, d, { colour = '#eee8da', y, band = '#7a231e', open = 0.55 } = {}) => {
    const [x, z] = spot(c, f), low = Math.min(...[[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].map(([a, b]) => crown(...spot(c + a * w / 2, f + b * d / 2)))), y0 = y ?? crown(x, z) + 0.4, m = turn(x, y0, z), foot = clamp(y0 - low + 2.2, 1.5, 7), put = (g, col, X, Y, Z, k) => P.push([g, col, m.clone().multiply(at(X, Y, Z, 0, k ?? 0))]);
    // Walls lean in towards the top; below the floor they go on down into the rock.
    const g = box(w, h + foot, d), Q = g.attributes.position; for (let i = 0; i < Q.count; i++) { const k = 1 - 0.075 * clamp((Q.getY(i) + (h + foot) / 2) / (h + foot)); Q.setX(i, Q.getX(i) * k); Q.setZ(i, Q.getZ(i) * k); } g.computeVertexNormals();
    put(g, tint(colour, h + foot), 0, (h - foot) / 2, 0); put(box(w * 0.945, 0.75, d * 0.945), band, 0, h + 0.1, 0); put(box(w * 0.965, 0.16, d * 0.965), '#efe7d3', 0, h + 0.52, 0); put(box(w * 0.90, 0.3, d * 0.90), '#5f4a38', 0, h - 0.42, 0);
    const wall = (wide, deep, ry) => { const cols = Math.max(1, Math.floor(wide / 1.9)), rows = Math.max(1, Math.floor((h - 0.4) / 2.7)); for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { if (r() < 0.12) continue; const X = (i - (cols - 1) / 2) * (wide * 0.82 / cols), Y = 1.5 + j * 2.7, back = deep / 2 * (1 - 0.075 * (Y + foot) / (h + foot)), q = m.clone().multiply(at(0, 0, 0, 0, ry)); P.push([box(1.12, 1.62, 0.1), '#241814', q.clone().multiply(at(X, Y, back + 0.03))], [box(1.36, 0.2, 0.42), band, q.clone().multiply(at(X, Y + 0.92, back + 0.14))], [box(1.3, 0.1, 0.3), '#efe7d3', q.clone().multiply(at(X, Y + 1.07, back + 0.12))]); if (r() < open) L.push([box(0.74, 1.22, 0.06), '#fff', q.clone().multiply(at(X, Y - 0.05, back + 0.08))]); } };
    wall(w, d, 0); wall(d, w, Math.PI / 2); wall(d, w, -Math.PI / 2); return { x, z, y: y0 + h, m, put, h };
  };
  const roof = (b, w, d, y) => { const g = new THREE.CylinderGeometry(0.30, 0.72, 1, 4, 3); g.rotateY(Math.PI / 4); const Q = g.attributes.position; for (let i = 0; i < Q.count; i++) { const v = Q.getY(i) + 0.5, k = 1 + 0.55 * (1 - v) ** 2.4 - 0.12; Q.setX(i, Q.getX(i) * k); Q.setZ(i, Q.getZ(i) * k); } g.computeVertexNormals(); g.scale(w, 2.0, d); b.put(g, '#e3a92a', 0, y + 1.0, 0); b.put(new THREE.CylinderGeometry(0.12, 0.3, 1.5, 8), '#f0c244', 0, y + 2.6, 0); b.put(new THREE.SphereGeometry(0.34, 10, 8), '#f3cb52', 0, y + 2.2, 0); };
  // The great hall, on top of everything.
  const base = block(0, -1, 19, 9.5, 11, { y: TOP - 2.5, open: 0.5 }), hall = block(0, -2.2, 14, 7.2, 8.6, { y: TOP + 7, colour: '#8c2a22', band: '#4c1814', open: 0.8 }), upper = block(0, -2.8, 7.4, 4.0, 6, { y: TOP + 14.2, colour: '#d99a2e', band: '#7a231e', open: 1 });
  roof(upper, 6.2, 5.2, 4.4); for (const c of [-1, 1]) { hall.put(new THREE.CylinderGeometry(0.42, 0.42, 1.7, 12), '#e6b032', c * 6.0, 8.4, 3.4); hall.put(new THREE.ConeGeometry(0.42, 0.7, 12), '#f0c244', c * 6.0, 9.6, 3.4); base.put(new THREE.CylinderGeometry(0.42, 0.42, 1.7, 12), '#5a1d18', c * 8.4, 10.8, 4.4); }
  const side = block(-14.5, 1, 10, 9, 9, { y: TOP - 5.5, open: 0.6 }), wing = block(14, 0.5, 9.5, 8, 9, { y: TOP - 5, colour: '#e9ddc0', open: 0.5 }), chapel = block(-13.5, -1.5, 6, 4.2, 6, { y: TOP + 3.5, colour: '#8c2a22', band: '#4c1814', open: 0.8 }); roof(chapel, 5, 5, 4.6);
  tops.push(upper, side, wing, chapel);
  // The town of cells below it, row under row.
  for (const [f, n, wide, up] of [[8.5, 6, 41, 7.5], [14, 7, 44, 6.4], [19, 6, 38, 5.8], [23.5, 5, 28, 5.2]]) for (let i = 0; i < n; i++) { const c = ((i + 0.5) / n - 0.5) * wide + (r() - 0.5) * 2.2, w = wide / n * (0.82 + r() * 0.34), h = up * (0.72 + r() * 0.6), F = f + (r() - 0.5) * 2.6, [x, z] = spot(c, F), a = Math.atan2(z - CRAG.z, x - CRAG.x); if (Math.hypot(x - CRAG.x, z - CRAG.z) > reach(a) * 0.66 - 3) continue; const b = block(c, F, w, h, 5 + r() * 2.4, { colour: r() < 0.16 ? '#dcb878' : r() < 0.1 ? '#8c2a22' : ['#f1ecdf', '#e8e0cf', '#f4f0e6'][Math.floor(r() * 3)], open: 0.45 }); if (i === 0 || i === n - 1) tops.push(b); }
  return { P, L, tops };
}
