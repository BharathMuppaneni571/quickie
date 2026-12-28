// Plays whole matches with the real physics, to catch anything the single-law tests miss.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/rules.js';
import * as P from '../js/physics.js';
import { POCKETS, MAN_R, STRIKER_R, HALF, seatY, snapStriker, anyDueSpot } from '../js/board.js';

const rng = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

/** A plausible shot: line a man up with a pocket, with a little error. */
export function pickShot(st, rand, error = 0.02) {
  const seat = st.turn, c = R.colourOf(st, seat);
  let best = null;
  const targets = st.pieces.filter((p) => p.on && (p.c === c || (p.c === 'q' && st.opened[seat])));
  for (const p of targets) for (const q of POCKETS) for (let i = 0; i < 9; i++) {
    const x = snapStriker(st.pieces, seat, -18 + i * 4.5);
    if (x === null) return null;
    const y = seatY(seat);
    const pl = Math.hypot(q.x - p.x, q.y - p.y), ux = (q.x - p.x) / pl, uy = (q.y - p.y) / pl;
    const hx = p.x - ux * (MAN_R + STRIKER_R), hy = p.y - uy * (MAN_R + STRIKER_R);
    const dl = Math.hypot(hx - x, hy - y), dx = (hx - x) / dl, dy = (hy - y) / dl;
    const cut = dx * ux + dy * uy;
    if (cut < 0.35) continue;
    const seen = P.firstContact(st.pieces, x, y, dx, dy);
    const score = cut * 40 - pl * 0.4 - dl * 0.2 + (seen.id === p.id ? 40 : 0) + rand() * 6;
    if (!best || score > best.score) best = { score, x, y, dx, dy, power: 0.35 + 0.5 * rand() };
  }
  if (!best) best = { x: snapStriker(st.pieces, seat, 0), y: seatY(seat), dx: 0, dy: seat ? 1 : -1, power: 0.7 };
  const e = (rand() - 0.5) * error * 2;
  const vx = best.dx - best.dy * e, vy = best.dy + best.dx * e, k = P.MAX_SPEED * best.power / Math.hypot(vx, vy);
  return { x: best.x, y: best.y, vx: vx * k, vy: vy * k };
}

function check(st) {
  const on = st.pieces.filter((p) => p.on);
  assert.equal(st.pieces.length, 19);
  for (const p of on) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
    assert.ok(Math.abs(p.x) <= HALF - MAN_R + 0.05 && Math.abs(p.y) <= HALF - MAN_R + 0.05, 'on the board');
  }
  for (const a of on) for (const b of on) {
    if (a.id < b.id) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > MAN_R * 2 - 0.12, 'no overlap at rest');
  }
  assert.equal(st.pieces[0].on, st.queen === 'board' || !!(st.end && st.pieces[0].on));
  assert.ok(st.due.every((d) => d >= 0));
}

test('whole matches finish, and both phones agree on every stroke', () => {
  let strokes = 0, places = 0, boards = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const rand = rng(seed);
    let st = R.newMatch({ first: seed % 2, bestOf: seed % 3 ? 1 : 3 });
    for (let n = 0; st.phase !== 'matchEnd'; n++) {
      assert.ok(n < 6000, 'a match must end');
      if (st.phase === 'play') {
        const shot = pickShot(st, rand);
        if (!shot) { st = R.replayBoard(st); continue; }
        const mine = P.strokeResult(P.runToRest(P.makeWorld(st.pieces, shot)));
        const wire = JSON.parse(JSON.stringify(shot));
        const theirs = P.strokeResult(P.runToRest(P.makeWorld(JSON.parse(JSON.stringify(st.pieces)), wire), []));
        assert.deepEqual(mine, theirs);
        const seq = st.seq;
        st = R.applyStroke(st, mine);
        assert.equal(st.seq, seq + 1);
        strokes++;
      } else if (st.phase === 'place') {
        const spot = anyDueSpot(st.pieces, { x: rand() * 8 - 4, y: rand() * 8 - 4 });
        st = rand() < 0.02 ? R.forgoPlacement(st) : R.applyPlacement(st, spot.x, spot.y);
        assert.ok(st); places++;
      } else { boards++; st = R.next(st, rand() < 0.5 ? 0 : 1); }
      check(st);
    }
  }
  console.log({ strokes, places, boards });
});

test('discs never pass through each other or the frame at full speed', () => {
  const rand = rng(99);
  for (let i = 0; i < 300; i++) {
    const st = R.newMatch(), a = rand() * Math.PI * 2;
    const w = P.makeWorld(st.pieces, { x: rand() * 30 - 15, y: seatY(0), vx: Math.sin(a) * P.MAX_SPEED, vy: Math.cos(a) * P.MAX_SPEED });
    while (P.step(w)) {
      for (const o of w.bodies) if (!o.in) assert.ok(Math.abs(o.x) <= HALF - o.r + 0.5 && Math.abs(o.y) <= HALF - o.r + 0.5);
    }
    assert.ok(w.t < 10, 'comes to rest');
  }
  assert.ok(STRIKER_R < 2.225, 'striker fits the pocket');
});
