// Two-dimensional carrom physics: sliding friction, spin, and impulse collisions.
//
// Both phones run every stroke themselves, so this file only uses + - * / and
// Math.sqrt. Those are exact in every browser, which keeps the two boards identical.

import {
  HALF, MAN_R, MAN_MASS, POCKETS, POCKET_R, STRIKER_R, STRIKER_MASS,
} from './board.js';

export const DT = 1 / 1200;
export const MAX_SPEED = 440;     // cm/s: a full stroke makes about three and a half runs
const DRAG = 112;                 // cm/s^2, polished ply with a little powder
const SPIN_DRAG = 150;            // cm/s^2 at the rim
const E_DISC = 0.93;              // bounce between discs
const E_WALL = 0.74;              // bounce off the frame
const MU_DISC = 0.09;             // rub between discs, which turns them
const MU_WALL = 0.16;
const REST = 0.6;                 // slower than this is standing still
const PASSES = 6;

export function makeWorld(pieces, striker) {
  const bodies = [];
  const add = (id, x, y, r, m) => bodies.push({
    id, x, y, r, im: 1 / m, ii: 2 / (m * r * r), vx: 0, vy: 0, w: 0, a: 0, in: false,
  });
  if (striker) {
    add('s', striker.x, striker.y, STRIKER_R, STRIKER_MASS);
    bodies[0].vx = striker.vx;
    bodies[0].vy = striker.vy;
    bodies[0].grip = 1 + 0.4 * (striker.grip || 0);     // Business: how much sooner it stops after its first hit
  }
  for (const p of pieces) if (p.on) add(p.id, p.x, p.y, MAN_R, MAN_MASS);
  return { bodies, t: 0, pocketed: [], touched: false, moving: true };
}

const bump = (events, type, x, y, power, id) => { if (events) events.push({ type, x, y, power, id }); };

function hitDiscs(world, a, b, events) {
  const dx = b.x - a.x, dy = b.y - a.y, s = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= s * s || d2 === 0) return false;
  const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
  if (a.id === 's') world.touched = true;
  // Push overlapping discs apart, the lighter one further.
  const push = (s - d) * 0.8 / (a.im + b.im);
  a.x -= nx * push * a.im; a.y -= ny * push * a.im;
  b.x += nx * push * b.im; b.y += ny * push * b.im;
  const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) return false;
  const e = vn > -4 ? 0 : E_DISC;
  const jn = -(1 + e) * vn / (a.im + b.im);
  a.vx -= jn * nx * a.im; a.vy -= jn * ny * a.im;
  b.vx += jn * nx * b.im; b.vy += jn * ny * b.im;
  // Rub along the contact.
  const tx = -ny, ty = nx;
  const vt = rvx * tx + rvy * ty - a.w * a.r - b.w * b.r;
  let jt = -vt / (a.im + b.im + a.ii * a.r * a.r + b.ii * b.r * b.r);
  const cap = MU_DISC * jn;
  if (jt > cap) jt = cap; else if (jt < -cap) jt = -cap;
  a.vx -= jt * tx * a.im; a.vy -= jt * ty * a.im;
  b.vx += jt * tx * b.im; b.vy += jt * ty * b.im;
  a.w -= jt * a.r * a.ii; b.w -= jt * b.r * b.ii;
  if (vn < -6) bump(events, a.id === 's' || b.id === 's' ? 'strike' : 'disc', (a.x + b.x) / 2, (a.y + b.y) / 2, -vn, b.id);
  return true;
}

function hitWall(o, nx, ny, depth, events) {
  o.x += nx * depth; o.y += ny * depth;
  const vn = o.vx * nx + o.vy * ny;
  if (vn >= 0) return;
  const jn = -(1 + (vn > -4 ? 0 : E_WALL)) * vn / o.im;
  o.vx += jn * nx * o.im; o.vy += jn * ny * o.im;
  const tx = -ny, ty = nx;
  const vt = o.vx * tx + o.vy * ty - o.w * o.r;
  let jt = -vt / (o.im + o.ii * o.r * o.r);
  const cap = MU_WALL * jn;
  if (jt > cap) jt = cap; else if (jt < -cap) jt = -cap;
  o.vx += jt * tx * o.im; o.vy += jt * ty * o.im;
  o.w -= jt * o.r * o.ii;
  if (vn < -6) bump(events, 'wall', o.x - nx * o.r, o.y - ny * o.r, -vn, o.id);
}

/** Advance one tick. Returns false once everything has come to rest (Law 123). */
export function step(world, events) {
  const live = world.bodies;
  let moving = false;
  for (const o of live) {
    if (o.in) continue;
    const v2 = o.vx * o.vx + o.vy * o.vy;
    if (v2 > 0) {
      const v = Math.sqrt(v2), nv = v - (o.id === 's' && world.touched ? DRAG * o.grip : DRAG) * DT;
      if (nv <= REST) { o.vx = 0; o.vy = 0; } else {
        const k = nv / v;
        o.vx *= k; o.vy *= k;
        o.x += o.vx * DT; o.y += o.vy * DT;
        moving = true;
      }
    }
    if (o.w !== 0) {
      const cut = SPIN_DRAG * DT / o.r;
      if (o.w > cut) o.w -= cut; else if (o.w < -cut) o.w += cut; else o.w = 0;
      o.a += o.w * DT;
    }
  }
  if (!moving) { world.moving = false; return false; }

  for (let pass = 0; pass < PASSES; pass++) {
    let any = false;
    for (let i = 0; i < live.length; i++) {
      const a = live[i];
      if (a.in) continue;
      for (let j = i + 1; j < live.length; j++) {
        const b = live[j];
        if (b.in) continue;
        const s = a.r + b.r, dx = b.x - a.x, dy = b.y - a.y;
        if (dx > s || dx < -s || dy > s || dy < -s) continue;
        if (hitDiscs(world, a, b, events)) any = true;
      }
    }
    if (!any) break;
  }

  for (const o of live) {
    if (o.in) continue;
    // A disc drops as soon as its centre passes the lip of a pocket.
    for (let k = 0; k < 4; k++) {
      const q = POCKETS[k], dx = o.x - q.x, dy = o.y - q.y;
      if (dx * dx + dy * dy < POCKET_R * POCKET_R) {
        o.in = true; o.hole = k;
        const v = Math.sqrt(o.vx * o.vx + o.vy * o.vy);
        world.pocketed.push(o.id);
        bump(events, 'pocket', o.x, o.y, v, o.id);
        if (events) Object.assign(events[events.length - 1], { vx: o.vx, vy: o.vy, a: o.a, pocket: k });
        break;
      }
    }
    if (o.in) continue;
    const lim = HALF - o.r;
    if (o.x > lim) hitWall(o, -1, 0, o.x - lim, events);
    else if (o.x < -lim) hitWall(o, 1, 0, -lim - o.x, events);
    if (o.y > lim) hitWall(o, 0, -1, o.y - lim, events);
    else if (o.y < -lim) hitWall(o, 0, 1, -lim - o.y, events);
  }
  world.t += DT;
  if (world.t > 30) { world.moving = false; return false; }
  return true;
}

export function runToRest(world, events) {
  while (step(world, events));
  return world;
}

/** What the rules need to know about a finished stroke. */
export function strokeResult(world) {
  const at = {}, holes = {};                // where each coin lies, and which pocket the others went down
  for (const o of world.bodies) if (o.in) holes[o.id] = o.hole; else if (o.id !== 's') at[o.id] = { x: o.x, y: o.y };
  return {
    at, holes,
    men: world.pocketed.filter((id) => id !== 's'),
    striker: world.pocketed.includes('s'),
    touched: world.touched,
  };
}

/** First thing the striker would meet along a straight line: used by the aiming guide. */
export function firstContact(pieces, x, y, dx, dy) {
  let best = { t: Infinity, id: null };
  for (const p of pieces) {
    if (!p.on) continue;
    const rx = p.x - x, ry = p.y - y, s = MAN_R + STRIKER_R;
    const b = rx * dx + ry * dy;
    if (b <= 0) continue;
    const c = rx * rx + ry * ry - s * s, disc = b * b - c;
    if (disc < 0) continue;
    const t = b - Math.sqrt(disc);
    if (t >= 0 && t < best.t) best = { t, id: p.id };
  }
  const lim = HALF - STRIKER_R;
  const tx = dx > 0 ? (lim - x) / dx : dx < 0 ? (-lim - x) / dx : Infinity;
  const ty = dy > 0 ? (lim - y) / dy : dy < 0 ? (-lim - y) / dy : Infinity;
  const wall = Math.min(tx, ty);
  if (wall < best.t) best = { t: wall, id: null };
  const hx = x + dx * best.t, hy = y + dy * best.t;
  if (best.id === null) return { x: hx, y: hy, id: null };
  const p = pieces.find((q) => q.id === best.id);
  const s = MAN_R + STRIKER_R;
  return { x: hx, y: hy, id: p.id, px: p.x, py: p.y, nx: (p.x - hx) / s, ny: (p.y - hy) / s };
}
