// A race as data: who starts where, who is ahead, who has finished. The host's copy is the
// one that counts; everyone else is sent it.

import { LENGTH } from './track.js';
import { KINDS, vehicle } from './drive.js';

export const SEATS = 4;
export const MOODS = ['morning', 'monsoon', 'dusk', 'snow'];
/** The tracks, each with the weather it can have, its best look first. */
export const TRACKS = { hills: MOODS, pass: MOODS, city: ['dusk', 'morning', 'monsoon'], mine: ['dusk'], coast: ['morning', 'dusk', 'monsoon'] };
export const HOME = 'hills';              // the first track, and the one meant when none is named
export const LAPS = [1, 3, 5];
export const AFTER_FIRST = 45000;        // how long the others get once someone is home

/** grid[seat] is the starting place, 0 at the front, or null for someone not in this race. */
export function newRace({ n, laps, mood, place = HOME, seats, last = null, random = Math.random }) {
  let order = [...seats];
  if (last) {
    // Whoever did worst last time starts in front.
    const was = (s) => { const i = last.findIndex((r) => r.seat === s); return i < 0 ? 99 : i; };
    order.sort((a, b) => was(b) - was(a));
  } else for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const grid = Array(SEATS).fill(null); order.forEach((s, i) => { grid[s] = i; });
  return { n, laps, mood, place, at: null, grid, done: Array(SEATS).fill(null), result: null };
}
export const racing = (race) => race.grid.flatMap((g, s) => (g === null ? [] : [s]));
export const goal = (race) => race.laps * LENGTH;
export const lapOf = (race, d) => Math.min(race.laps, Math.max(1, Math.floor(d / LENGTH) + 1));
export const onGrid = (race, seat, kind) => vehicle(kind, race.grid[seat]);

/** Seats from first to last: those home by their time, then the rest by how far they got. */
export function standings(race, dist) {
  return racing(race).sort((a, b) => {
    const A = race.done[a], B = race.done[b];
    if (A !== null || B !== null) return (A ?? Infinity) - (B ?? Infinity);
    return (dist[b] ?? -1e9) - (dist[a] ?? -1e9);
  });
}
/** Is it over? `here`: seats still on the line. `now`: ms since the start. */
export function isOver(race, here, now) {
  const all = racing(race), home = all.filter((s) => race.done[s] !== null), out = all.filter((s) => race.done[s] === null && here[s]);
  if (!out.length) return home.length > 0 || !all.some((s) => here[s]);
  return home.length > 0 && now > Math.min(...home.map((s) => race.done[s])) + AFTER_FIRST;
}
export const finish = (race, dist) => ({ ...race, result: standings(race, dist).map((seat) => ({ seat, t: race.done[seat] })) });

/* ---------- never trust the shape of what arrives ---------- */
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const seat = (v) => Number.isInteger(v) && v >= 0 && v < SEATS;
const time = (v) => v === null || num(v, 0, 36e5);
export const validKind = (k) => Object.hasOwn(KINDS, k);
export const validOpts = (o) => !!o && Object.hasOwn(TRACKS, o.place ?? HOME) && TRACKS[o.place ?? HOME].includes(o.mood) && LAPS.includes(o.laps);
export function validRace(r) {
  return !!r && typeof r === 'object' && num(r.n, 1, 1e6) && validOpts(r) && (r.at === null || num(r.at, 1e12, 1e13))
    && Array.isArray(r.grid) && r.grid.length === SEATS && r.grid.every((g) => g === null || seat(g))
    && Array.isArray(r.done) && r.done.length === SEATS && r.done.every(time)
    && (r.result === null || (Array.isArray(r.result) && r.result.length <= SEATS && r.result.every((x) => x && seat(x.seat) && time(x.t))));
}
/** Where someone is, as sent: [d, x, v, h, c, steer, dirt, 1 for braking or 2 for nitro, when]. */
export const pack = (o, when) => [o.d, o.x, o.v, o.h, o.c, o.st].map((v) => Math.round(v * 1000) / 1000).concat(o.dirt ? 1 : 0, o.burn > 0 ? 2 : o.brake ? 1 : 0, Math.round(when));
export function unpack(a) {
  if (!Array.isArray(a) || a.length !== 9 || !num(a[0], -200, 1e5) || !num(a[1], -12, 12) || !num(a[2], 0, 80) || !num(a[3], -2, 2) || !num(a[4], -2, 2) || !num(a[5], -1.1, 1.1) || !num(a[8], -1e6, 36e5)) return null;
  return { d: a[0], x: a[1], v: a[2], h: a[3], c: a[4], st: a[5], slip: a[3] - a[4], dirt: a[6] === 1, brake: a[7] === 1, burn: a[7] === 2 ? 1 : 0, when: a[8] };
}

/* ---------- words ---------- */
export const nth = (i) => ['1st', '2nd', '3rd', '4th'][i];
export const clock = (ms) => { const t = Math.floor(ms / 100); return `${Math.floor(t / 600)}:${String(Math.floor(t / 10) % 60).padStart(2, '0')}.${t % 10}`; };
