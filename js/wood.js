// The board's timber, worked out pixel by pixel: how the grain runs, how the rail is
// rounded, and how the lamp above the middle of the board falls on both.

import { HALF, FRAME } from './board.js';

const FINEST = 1200;          // widest picture worked out in full; bigger screens stretch it
const WALL = 0.5;             // how much of the rail's inside face shows from above, cm
const LAMP = 62;              // height of the lamp, cm
const RIM = 2.2;              // radius of the frame's outer corners, cm

const mix = (a, b, t) => a + (b - a) * t;
const step01 = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };

/** Smooth noise from a fixed table, the same on every phone. */
function noiseTable(seed) {
  const N = 256, t = new Float32Array(N * N);
  let s = seed;
  for (let i = 0; i < t.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; t[i] = s / 4294967296; }
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let u = x - xi, v = y - yi;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) << 8, y1 = ((yi + 1) & 255) << 8;
    const a = t[y0 + x0], b = t[y0 + x1], c = t[y1 + x0], d = t[y1 + x1];
    return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v;
  };
}
const n1 = noiseTable(11), n2 = noiseTable(29), n3 = noiseTable(53);

let kept = null;              // the last picture, used again by any board no bigger than it

/** A square picture of the whole board, frame included, at least as fine as asked where it can be. */
export function timber(px) {
  const n = Math.min(px, FINEST);
  if (!kept || kept.width < n) kept = paint(n);
  return kept;
}

function paint(n) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d'), img = g.createImageData(n, n), out = img.data;
  const R = HALF + FRAME, cm = (R * 2) / n, fine = Math.min(1, 0.055 / cm);
  const col = [0, 0, 0];
  for (let j = 0, p = 0; j < n; j++) {
    const y = (j + 0.5) * cm - R;
    for (let i = 0; i < n; i++, p += 4) {
      const x = (i + 0.5) * cm - R;
      if (Math.abs(x) < HALF && Math.abs(y) < HALF) ply(x, y, col, fine); else rail(x, y, col, fine, R);
      out[p] = col[0]; out[p + 1] = col[1]; out[p + 2] = col[2]; out[p + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

/* Birch-faced ply under lacquer. The sheet is peeled from a turning log, so the figure is
   broad, wandering and pale, with fine dark pores drawn out along the grain. */
function ply(x, y, col, fine) {
  const sway = (n1(x * 0.045 + 9, y * 0.018 + 4) - 0.5) * 26 + (n2(x * 0.16, y * 0.05) - 0.5) * 5;
  const u = x + sway;
  const ring = u * 0.42 + n3(u * 0.12, y * 0.012) * 3;
  let f = ring - Math.floor(ring);                 // each year: a slow pale rise, then a quick dark edge
  f = f < 0.8 ? f / 0.8 : (1 - f) / 0.2;
  const cloud = n2(x * 0.06 + 40, y * 0.03 + 70);
  const fibre = n1(u * 7.5, y * 0.32) * 0.6 + n3(u * 17, y * 0.7) * 0.4;
  let pore = n2(u * 11 + 7, y * 1.1);
  pore = pore > 0.8 ? (pore - 0.8) * 5 : 0;
  // Ripple across the grain that catches the lamp.
  const curl = n3(x * 0.12 + 3, y * 0.75 + 15) - 0.5;

  let v = 0.97 + 0.06 * (cloud - 0.5) - 0.06 * f * f * (0.4 + cloud) + (0.085 * (fibre - 0.5) - 0.12 * pore) * fine + 0.035 * curl;
  // The lamp pools in the middle, and the lacquer gives a little of it back.
  const d2 = x * x + y * y;
  v *= 1.03 - d2 * 0.000052;
  const gloss = 15 * Math.exp(-d2 / 420) * (0.8 + 0.6 * curl);
  // Shadow the rail leaves at its foot.
  const e = HALF - Math.max(Math.abs(x), Math.abs(y));
  v *= 1 - 0.5 * Math.exp(-e * 3.4) - 0.17 * Math.exp(-e * 0.75);
  const warm = f * f * 0.5 + pore * 0.4 * fine;
  // Powder worked into the lacquer over years of play.
  const dust = 0.10 * step01(0.52, 0.9, n1(x * 0.09 + 80, y * 0.09 + 21) * 0.7 + n2(x * 0.5, y * 0.5) * 0.3) * step01(0, 9, e);
  col[0] = mix(250 * v + gloss, 252, dust);
  col[1] = mix((213 - 12 * warm) * v + gloss * 0.93, 243, dust);
  col[2] = mix((152 - 24 * warm) * v + gloss * 0.72, 224, dust);
}

/* Rosewood rail: four lengths mitred at the corners, rounded over on both edges, polished. */
function rail(x, y, col, fine, R) {
  const ax = Math.abs(x), ay = Math.abs(y), flat = ax > ay;
  // a runs along this length, u across it from the playing surface outwards.
  const a = flat ? y : x, u = Math.max(ax, ay) - HALF;
  const side = flat ? (x > 0 ? 1 : 3) : (y > 0 ? 2 : 0);
  // How far in from the outer edge, following the rounded corners.
  const qx = ax - (R - RIM), qy = ay - (R - RIM);
  const rim = qx > 0 && qy > 0 ? RIM - Math.sqrt(qx * qx + qy * qy) : R - Math.max(ax, ay);

  const s = side * 61.7, w = u + (n1(a * 0.05 + s, u * 0.3) - 0.5) * 2.6 + (n2(a * 0.18 + s, u * 0.6) - 0.5) * 0.7;
  const band = n2(w * 1.5 + s, a * 0.022 + s);
  const streak = n1(w * 4.6 + s, a * 0.05 + 7);
  const fibre = n3(w * 15 + s, a * 0.55);
  let pore = n1(w * 13 + s * 2, a * 0.8 + 31);
  pore = pore > 0.74 ? (pore - 0.74) * 3.8 : 0;
  const dark = step01(0.5, 0.78, streak) * 0.75 + step01(0.55, 0.85, band) * 0.35;
  let k = 0.80 + 0.5 * (band - 0.5) + (0.36 * (fibre - 0.5) - 0.42 * pore) * fine;
  let r = mix(142, 50, dark) * k, g = mix(66, 21, dark) * k, b = mix(38, 16, dark) * k;

  let light, shine = 0;
  if (u < WALL) {
    // The inside face, looking back at the lamp, warmed from below by the ply.
    const h = u / WALL;                            // 0 at the ply, 1 at the top edge
    light = mix(0.5, 1.02, h) * (0.55 + 0.45 * step01(0, 0.3, h));
    r += 20 * (1 - h) * h * 2; g += 11 * (1 - h) * h * 2;
  } else {
    // Which way the wood faces: tipped inwards at the inner edge, outwards at the outer one.
    const inner = 1 - Math.min(1, (u - WALL) / 0.85), outer = 1 - Math.max(0, Math.min(1, rim / 1.35));
    const tip = 1.25 * inner * inner - 1.45 * outer * outer - 0.05 * (u - WALL - 1.6) + (fibre - 0.5) * 0.05 * fine;
    const nIn = Math.sin(tip), nUp = Math.cos(tip);
    // Lamp over the centre; eye far above.
    const D = HALF + u, dist = Math.sqrt(D * D + a * a + LAMP * LAMP), lIn = D / dist, lUp = LAMP / dist;
    const lit = Math.max(0, nIn * lIn + nUp * lUp);
    light = 0.36 + 0.98 * lit;
    const hUp = lUp + 1, hl = Math.sqrt(lIn * lIn + hUp * hUp + (a / dist) * (a / dist));
    const spec = Math.max(0, (nIn * lIn + nUp * hUp) / hl);
    const s8 = spec ** 26, s60 = spec ** 140;
    const wear = 0.82 + 0.36 * n2(a * 0.35 + s, u * 1.3);
    shine = (42 * s8 + 120 * s60) * wear * (1 - 0.4 * pore);
    light *= 1 - 0.5 * outer ** 5;
  }
  // The mitre: end grain darkens at the joint, with a hairline where the lengths meet.
  const joint = Math.abs(ax - ay) * 0.7071;
  light *= 1 - 0.5 * Math.exp(-joint * joint * 160) - 0.1 * Math.exp(-joint * 2.2);
  light *= [1.0, 0.94, 1.04, 0.97][side];
  col[0] = r * light + shine; col[1] = g * light + shine * 0.86; col[2] = b * light + shine * 0.7;
}
