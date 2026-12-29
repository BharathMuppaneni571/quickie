import test from 'node:test'; import assert from 'node:assert/strict';
import * as R from '../js/rules.js';
const game = (at = [0, 0, null, null], exact = true) => ({ ...R.newGame({ n: 1, seats: [0, 1], opts: { finish: exact ? 'exact' : 'any' }, first: 0 }), at });
test('ladders go up, snakes go down, and no square starts two of them', () => {
  for (const [a, b] of R.LADDERS) assert.ok(b > a); for (const [a, b] of R.SNAKES) assert.ok(b < a);
  const ends = [...R.LADDERS, ...R.SNAKES].flat(); assert.equal(new Set(ends).size, ends.length); assert.ok(!ends.includes(100));
});
test('a throw moves on and passes the turn', () => { const g = R.roll(game(), 4); assert.equal(g.at[0], 4); assert.equal(g.turn, 1); });
test('ladders and snakes are taken at once', () => { let g = R.roll(game(), 3); assert.equal(g.at[0], 22); assert.deepEqual([g.ev.foot, g.ev.to], [3, 22]); g = R.roll(game([24, 0, null, null]), 2); assert.equal(g.at[0], 7); });
test('a six throws again', () => { assert.equal(R.roll(game(), 6).turn, 0); });
test('a hundred needs the exact number', () => { let g = R.roll(game([97, 0, null, null]), 5); assert.equal(g.at[0], 97); assert.equal(g.turn, 1); g = R.roll(game([97, 40, null, null]), 3); assert.equal(g.phase, 'over'); assert.deepEqual(g.result, [0, 1]); });
test('or any number, when that is what they chose', () => assert.equal(R.roll(game([97, 0, null, null], false), 5).phase, 'over'));
test('someone leaving', () => { let g = R.newGame({ n: 1, seats: [0, 1, 2], opts: { finish: 'exact' }, first: 0 }); g = R.withdraw(g, 0); assert.equal(g.turn, 1); assert.ok(R.validGame(g)); g = R.withdraw(g, 2); assert.equal(g.phase, 'over'); assert.deepEqual(g.result, [1]); assert.ok(R.validGame(g)); });
test('whole games finish and stay valid', () => { let s = 3; for (let k = 0; k < 300; k++) { let g = R.newGame({ n: k, seats: [0, 1, 2, 3], opts: { finish: 'exact' }, first: k % 4 }), n = 0; while (g.phase !== 'over') { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; g = R.roll(g, 1 + Math.floor(s / 4294967296 * 6)); assert.ok(R.validGame(g)); assert.ok(++n < 3000); } assert.equal(g.at[g.result[0]], 100); } });
test('nonsense from another phone is refused', () => { const g = game(); assert.ok(R.validGame(g)); for (const bad of [null, {}, { ...g, turn: 2 }, { ...g, at: [0, 101, null, null] }, { ...g, seats: [] }, { ...g, die: 9 }]) assert.ok(!R.validGame(bad)); });
