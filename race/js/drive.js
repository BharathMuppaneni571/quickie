// How a vehicle moves. Everything is measured along the road: d metres from the start
// line, x metres right of the middle, h the way the nose points against the road, and
// c the way it is really travelling, which lags behind the nose when it slides.

import { LENGTH, START, ROAD, bend, slope } from './track.js';

export const DT = 1 / 120;
/** Autos pull away and turn quicker; cars have the higher top speed. Over a lap it evens out. */
export const KINDS = {
  car: { top: 40, pull: 12.5, grip: 23, turn: 1.75, wide: 0.88, long: 3.9 },
  auto: { top: 36.7, pull: 15.5, grip: 26, turn: 2.15, wide: 0.72, long: 2.9 },
};
/** The bottle fills as you drive, a little quicker in a slide or tucked in behind someone, and goes off all at once. */
export const NITRO = { fill: 1 / 13, slide: 1 / 14, tow: 1 / 26, long: 2.4, top: 1.3, pull: 17 };
const HELP = 0.45;                       // share of each bend the vehicle takes by itself
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const place = (slot) => ({ d: -5 - 6.4 * slot, x: slot % 2 ? 2 : -2 });
export const vehicle = (kind, slot = 0) => ({ kind, ...place(slot), v: 0, h: 0, c: 0, st: 0, hit: 0, n: 0, burn: 0 });

/** One step. `edge` tells how far out the road's edges let you go: [left, right]. */
export function step(o, input, dt = DT, { edge = [-7.6, 7.6], wet = false, tow = false, go = true } = {}) {
  const K = KINDS[o.kind], s = START + o.d, k = bend(s), out = Math.abs(o.x) - (ROAD / 2 + 0.2);
  o.dirt = out > 0; o.hit = 0;
  const rough = out > 1.7 ? 0.5 : out > 0 ? 0.66 : 1, grip = K.grip * (o.dirt ? 0.72 : 1) * (wet ? 0.88 : 1);
  o.st += (clamp(input.steer, -1, 1) - o.st) * Math.min(1, dt * 8);

  const most = Math.min(K.turn * Math.min(1, 0.25 + o.v / 9), grip / Math.max(o.v, 5));
  let yaw = o.st * most + HELP * k * o.v - o.h * 1.5 * (1 - Math.abs(o.st));
  yaw = clamp(yaw, -most, most);

  const ds = o.v * Math.cos(o.c) * dt / (1 - o.x * k);
  o.h = clamp(o.h + yaw * dt - k * ds, -1.1, 1.1);
  o.c += (o.h - o.c) * Math.min(1, dt * (o.dirt ? 3.6 : wet ? 4.6 : 7.5)) - k * ds * 0.35;
  o.c = clamp(o.c, -1, 1);
  o.slip = o.h - o.c;

  if (go) {
    if (input.boost && o.n >= 1) { o.n = 0; o.burn = NITRO.long; }
    if (o.burn > 0) o.burn = Math.max(0, o.burn - dt);
    else o.n = Math.min(1, (o.n || 0) + dt * (NITRO.fill + (Math.abs(o.slip) > 0.14 && o.v > 12 && !o.dirt ? NITRO.slide : 0) + (tow ? NITRO.tow : 0)));
    const fire = o.burn > 0, top = K.top * rough * (tow ? 1.07 : 1) * (wet ? 0.97 : 1) * (fire ? NITRO.top : 1);
    if (input.brake) o.v -= 24 * (o.dirt ? 0.6 : 1) * dt;
    else o.v += o.v < top ? (K.pull * (1 - o.v / top) + (fire ? NITRO.pull * rough : 0)) * dt : -Math.min(o.v - top, 11 * dt);
    o.v -= (9.8 * 0.5 * slope(s) + o.v * Math.abs(o.slip) * 1.5) * dt;
    o.v = Math.max(o.v, input.brake ? 0 : 3);
  }
  o.d += ds;
  o.x += o.v * Math.sin(o.c) * dt;
  const w = K.wide, lo = edge[0] + w, hi = edge[1] - w;
  if (o.x < lo || o.x > hi) {
    const away = o.x < lo ? 1 : -1, into = Math.max(0, -away * Math.sin(o.c)) * o.v;
    o.x = clamp(o.x, lo, hi);
    if (into > 0.05) { o.hit = into; o.v *= 1 - Math.min(0.42, into * 0.03); o.c = away * Math.min(0.12, Math.abs(o.c) * 0.35); if (o.h * away < 0) o.h *= 0.2; }
    o.v -= Math.min(o.v * 0.4, 5) * dt;                // scraping along
  }
  return o;
}

/** Two vehicles may not share a space: `me` moves off, and trades a little speed. */
export function bump(me, other, dt = DT) {
  const A = KINDS[me.kind], B = KINDS[other.kind], dd = me.d - other.d, dx = me.x - other.x;
  const long = (A.long + B.long) / 2, wide = A.wide + B.wide, deepD = long - Math.abs(dd), deepX = wide - Math.abs(dx);
  if (deepD <= 0 || deepX <= 0) return 0;
  const side = dx === 0 ? (me.d > other.d ? 1 : -1) : Math.sign(dx);
  if (deepX * 1.6 < deepD) {
    me.x += side * deepX * Math.min(1, dt * 14);
    const into = Math.max(0, -side * me.v * Math.sin(me.c)); me.c += side * Math.min(0.1, into * 0.012 + 0.0008);
    return into * 0.7;
  }
  const into = dd < 0 ? me.v - other.v : other.v - me.v;
  me.d += Math.sign(dd || 1) * deepD * Math.min(1, dt * 10);
  if (into > 0) me.v += dd < 0 ? -into * 0.75 : into * 0.45;
  me.x += side * deepX * Math.min(1, dt * 1.2);
  return Math.max(0, into);
}

/** Close behind someone, out of the wind. */
export const inTow = (me, others) => me.v > 18 && others.some((o) => { const g = o.d - me.d; return g > 3.5 && g < 20 && Math.abs(o.x - me.x) < 1.5; });

/** A driver for practice races. skill 0..1; lane is where they like to be. */
export function autopilot(o, { skill = 1, lane = 0, wet = false } = {}) {
  const K = KINDS[o.kind], s = START + o.d, grip = K.grip * (0.62 + 0.24 * skill) * (wet ? 0.86 : 1); let brake = false;
  for (let j = 0; j < 70; j += 5) { const k = Math.abs(bend(s + j)), can = Math.sqrt(grip / Math.max(k, 0.004)); if (o.v * o.v > can * can + 2 * 17 * j) brake = true; }
  const ahead = bend(s + 14), aim = clamp(lane + ahead * 60, -3.4, 3.4), th = clamp((aim - o.x) * 0.085, -0.28, 0.28), k = bend(s + o.v * 0.12);
  const most = Math.min(K.turn * Math.min(1, 0.25 + o.v / 9), K.grip / Math.max(o.v, 5));
  // The bottle is for a straight, not a bend.
  let clear = o.n >= 1 && !brake && Math.abs(o.x) < ROAD / 2; for (let j = 0; clear && j < 125; j += 8) if (Math.abs(bend(s + j)) > 0.0085) clear = false;
  return { brake, boost: clear, steer: clamp((k * o.v * (1 - HELP) + (th - o.h) * 3.2) / most, -1, 1) };
}
