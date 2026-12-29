import test from 'node:test'; import assert from 'node:assert/strict';
import * as R from '../js/rules.js';
const game = (o = {}) => ({ ...R.newGame({ n: 1, seats: o.seats || [0, 1], opts: { pieces: 'full' }, first: 0 }), ...o });
const put = (g, seat, at) => ({ ...g, at: g.at.with(seat, at) });

test('two players sit opposite, and turns go clockwise', () => {
  assert.deepEqual(game().seats.map((s) => R.CORNER[s]), [0, 2]);
  assert.deepEqual(R.newGame({ n: 1, seats: [0, 1, 2, 3], opts: { pieces: 'full' } }).seats.map((s) => R.CORNER[s]), [0, 1, 2, 3]);
});
test('only a six brings a piece out, and a six throws again', () => {
  let g = R.roll(game(), 4); assert.equal(g.ev.lost, 'stuck'); assert.equal(g.turn, 1);
  g = R.roll(game(), 6); assert.deepEqual(R.choices(g), [0, 1, 2, 3]); assert.deepEqual(R.distinct(g), [0]);
  g = R.move(g, 2); assert.equal(g.at[0][2], 0); assert.equal(g.turn, 0); assert.equal(g.phase, 'roll');
});
test('the third six in a row is not played', () => {
  let g = put(game(), 0, [5, -1, -1, -1]); g = R.move(R.roll(g, 6), 0); g = R.move(R.roll(g, 6), 0); const at = g.at[0];
  g = R.roll(g, 6); assert.equal(g.ev.lost, 'sixes'); assert.equal(g.turn, 1); assert.deepEqual(g.at[0], at); assert.equal(g.sixes, 0);
});
test('sixes count afresh on the next turn', () => {
  let g = put(put(game(), 0, [5, -1, -1, -1]), 1, [5, -1, -1, -1]); g = R.move(R.roll(g, 6), 0); g = R.move(R.roll(g, 2), 0); assert.equal(g.turn, 1); assert.equal(g.sixes, 0);
});
test('landing on a single piece sends it back and throws again', () => {
  let g = put(put(game(), 0, [24, -1, -1, -1]), 1, [1, -1, -1, -1]); assert.equal(R.square(1, 1), 27);
  g = R.move(R.roll(g, 3), 0); assert.deepEqual(g.ev.out, [[1, 0]]); assert.equal(g.at[1][0], -1); assert.equal(g.turn, 0); assert.equal(g.phase, 'roll');
});
test('stars, starts and pairs are safe', () => {
  for (const sq of R.SAFE) { const at = (sq - 26 + 52) % 52; if (at > 50) continue; const g = put(game(), 1, [at, -1, -1, -1]); assert.deepEqual(R.caught(g, 0, sq), []); }
  const g = put(game(), 1, [1, 1, -1, -1]); assert.deepEqual(R.caught(g, 0, 27), []);
});
test('nobody meets anyone in the coloured lanes', () => { const g = put(put(game(), 0, [52, -1, -1, -1]), 1, [52, -1, -1, -1]); assert.deepEqual(R.caught(g, 0, 53), []); assert.equal(R.square(0, 51), null); });
test('home needs the exact number, and earns another throw', () => {
  let g = put(game(), 0, [53, 56, 56, 10]); assert.deepEqual(R.choices(R.roll(g, 5)), [3]); g = R.move(R.roll(g, 3), 0); assert.equal(g.at[0][0], R.HOME); assert.equal(g.turn, 0);
});
test('first home wins and the others play on for places', () => {
  let g = put(R.newGame({ n: 1, seats: [0, 1, 2], opts: { pieces: 'full' }, first: 0 }), 0, [54, 56, 56, 56]); g = R.move(R.roll(g, 2), 0); assert.deepEqual(g.done, [0]); assert.equal(g.phase, 'roll'); assert.equal(g.turn, 2);
  g = put(g, 2, [55, 56, 56, 56]); g = R.move(R.roll(g, 1), 0); assert.equal(g.phase, 'over'); assert.deepEqual(g.result, [0, 2, 1]);
});
test('a finished player is skipped', () => { let g = { ...game({}), ...R.newGame({ n: 1, seats: [0, 1, 2], opts: { pieces: 'full' }, first: 1 }), done: [0] }; g = R.roll(g, 2); assert.equal(g.turn, 2); });
test('someone who leaves takes their pieces along', () => {
  let g = R.newGame({ n: 1, seats: [0, 1, 2], opts: { pieces: 'quick' }, first: 1 }); g = R.withdraw(g, 1); assert.equal(g.at[1], null); assert.equal(g.turn, 0); assert.ok(R.validGame(g)); g = R.withdraw(g, 0); assert.equal(g.phase, 'over'); assert.deepEqual(g.result, [2]); assert.ok(R.validGame(g));
});
test('moves out of turn or out of reach change nothing', () => { const g = game(); assert.equal(R.move(g, 0), g); const r = R.roll(put(game(), 0, [3, -1, -1, -1]), 2); assert.equal(R.move(r, 1), r); assert.equal(R.roll(r, 3), r); });
test('whole games finish, stay valid and are fair', () => {
  const wins = [0, 0, 0, 0]; let turns = 0, s = 7; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let k = 0; k < 400; k++) { let g = R.newGame({ n: k, seats: [0, 1, 2, 3], opts: { pieces: k % 2 ? 'full' : 'quick' }, first: k % 4 }); let n = 0;
    while (g.phase !== 'over') { g = g.phase === 'roll' ? R.roll(g, 1 + Math.floor(rnd() * 6)) : R.move(g, R.pick(g)); assert.ok(++n < 6000); if (n % 50 === 0) assert.ok(R.validGame(g)); }
    assert.deepEqual([...g.result].sort(), [0, 1, 2, 3]); wins[g.result[0]]++; turns += n; }
  for (const w of wins) assert.ok(w > 60 && w < 140, wins.join());
});
test('nonsense from another phone is refused', () => { const g = game(); assert.ok(R.validGame(g)); for (const bad of [null, {}, { ...g, turn: 3 }, { ...g, at: [[1], null, null] }, { ...g, at: g.at.with(0, [99, 0, 0, 0]) }, { ...g, seats: [0, 9] }, { ...g, phase: 'x' }]) assert.ok(!R.validGame(bad)); });
