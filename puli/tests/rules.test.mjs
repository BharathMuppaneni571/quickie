import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/rules.js';

const start = (o = {}) => R.newGame({ n: 1, seats: [0, 1], opts: { side: 'goats', need: '5', level: 'hard', ...o } });
/** A game with goats and tigers on these points, and the rest eaten or in hand. */
const set = (goats, tigers, more = {}) => { const g = start(more.opts), hand = more.hand ?? 0, gone = more.eaten ?? 0, at = [...Array(hand).fill(R.HAND), ...goats, ...Array(gone).fill(R.EATEN)]; assert.equal(at.length, R.GOATS); return { ...g, at: [at, tigers, null, null], eaten: Array.from({ length: gone }, (_, i) => R.GOATS - gone + i), turn: more.turn ?? 0, todo: more.turn === 1 ? 'hunt' : hand ? 'place' : 'move', seq: 40 }; };
const go = (g, from, to) => R.move(g, from * R.POINTS + to);

test('the board has 23 points and its paths run both ways', () => {
  assert.equal(R.NEXT.length, 23); R.NEXT.forEach((n, p) => n.forEach((q) => assert.ok(R.NEXT[q].includes(p))));
  assert.deepEqual([...R.NEXT[0]].sort((a, b) => a - b), [2, 3, 4, 5]); assert.equal(new Set(R.LINES.flat()).size, 23);
  assert.deepEqual([...R.NEXT[1]].sort((a, b) => a - b), [2, 7]); assert.deepEqual([...R.NEXT[9]].sort((a, b) => a - b), [3, 8, 10, 15]); assert.deepEqual([...R.NEXT[19]].sort((a, b) => a - b), [14, 20]);
});
test('leaps go straight over the next point', () => { for (const [p, l] of R.LEAPS.entries()) for (const [over, to] of l) { assert.ok(R.NEXT[p].includes(over) && R.NEXT[over].includes(to) && to !== p); assert.ok(R.LINES.some((q) => q.includes(p) && q.includes(over) && q.includes(to))); } });
test('goats go first, and the first seat plays what was chosen', () => {
  const a = start(), b = start({ side: 'tigers' }); assert.equal(a.turn, 0); assert.equal(a.tiger, 1); assert.deepEqual(a.at[1], [0, 3, 4]); assert.equal(b.turn, 1); assert.equal(b.tiger, 0); assert.equal(R.choices(a).length, 20);
});
test('goats stay put until all fifteen are out', () => { let g = R.move(start(), 1); assert.equal(g.todo, 'hunt'); g = go(g, 4, 5); assert.equal(g.todo, 'place'); assert.ok(R.choices(g).every((c) => c < 23)); assert.equal(R.inHand(g), 14); });
test('a tiger eats the goat it leaps over, and only straight on to a free point', () => {
  let g = R.move(start(), 9); const c = R.choices(g); assert.ok(c.includes(3 * 23 + 15)); g = go(g, 3, 15); assert.equal(g.ev.k, 'eat'); assert.equal(g.eaten.length, 1); assert.equal(g.at[0][g.ev.meal], R.EATEN); assert.equal(R.points(g)[9], null); assert.equal(g.turn, 0);
  const shutOut = set([9, 15, ...Array(0)], [3, 0, 4], { hand: 13, turn: 1 }); assert.ok(!R.choices(shutOut).includes(3 * 23 + 15));
  const tiger = set([], [3, 9, 0], { hand: 15, turn: 1 }); assert.ok(!R.choices(tiger).includes(3 * 23 + 15));
});
test('five goats eaten wins, or whatever number was chosen', () => {
  const near = (need) => go({ ...set([9], [3, 0, 4], { hand: 10, eaten: 4, turn: 1 }), need }, 3, 15);
  const five = near(5); assert.equal(five.phase, 'over'); assert.deepEqual(five.result, [1, 0]); assert.equal(near(7).phase, 'move');
});
test('goats win when no tiger can move', () => {
  // Three tigers in the left corner of the rows, every way out and every landing filled.
  const g = set([2, 3, 8, 9, 14, 15, 19, 20, 4, 10, 16, 21, 0], [1, 7, 13], { hand: 2 }); assert.equal(R.shut(g).length, 3);
  const open = { ...g, at: [g.at[0].map((p) => (p === 15 ? 11 : p)), g.at[1], null, null] }; assert.equal(R.shut(open).length, 2); const done = R.move(open, 15); assert.equal(done.phase, 'over'); assert.deepEqual(done.result, [0, 1]);
});
test('a position that comes round three times is a draw', () => {
  let g = set([1, 7, 13, 6, 12, 18, 19, 20, 21, 22], [0, 3, 4], { eaten: 4, hand: 1 }); g = R.move(g, 14); for (let i = 0; i < 40 && g.phase !== 'over'; i++) { const home = g.at[g.turn], from = g.turn === 1 ? (i % 4 < 2 ? 4 : 10) : i % 4 < 2 ? 14 : 8, to = g.turn === 1 ? (from === 4 ? 10 : 4) : from === 14 ? 8 : 14; g = R.move(g, home.includes(from) ? from * 23 + to : R.choices(g)[0]); } assert.equal(g.draw, 'again');
});
test('trial games keep to the rules on every step', () => {
  for (let k = 0; k < 12; k++) { let g = start({ need: ['5', '7', '10', '15'][k % 4], side: k % 2 ? 'goats' : 'tigers' }), n = 0; while (g.phase !== 'over' && n++ < 900) { const c = R.choices(g); assert.ok(c.length); const next = R.move(g, c[(n * 7 + k * 13) % c.length]); assert.notEqual(next, g); assert.ok(R.validGame(JSON.parse(JSON.stringify(next)))); g = next; } assert.equal(g.phase, 'over'); }
});
test('the computer takes a win and keeps out of reach', () => {
  const g = set([9], [3, 0, 4], { hand: 10, eaten: 4, turn: 1 }); assert.equal(R.pick(g, 60), 3 * 23 + 15);
  let s = start(); for (let i = 0; i < 6; i++) { s = R.move(s, R.pick(s, 60)); if (s.phase === 'over') break; } assert.equal(s.eaten.length, 0);
});
test('someone who leaves loses', () => { const g = R.withdraw(start(), 0); assert.equal(g.phase, 'over'); assert.deepEqual(g.result, [1]); assert.ok(R.validGame(g)); const h = R.withdraw(start(), 1); assert.deepEqual(h.result, [0]); assert.ok(R.validGame(h)); });
test('what other phones send is checked', () => {
  const g = R.move(start(), 9); assert.ok(R.validGame(g));
  for (const bad of [null, {}, { ...g, need: 3 }, { ...g, tiger: 5 }, { ...g, todo: 'place' }, { ...g, at: g.at.with(1, [0, 0, 4]) }, { ...g, at: g.at.with(1, [0, 3, -1]) }, { ...g, eaten: [2] }, { ...g, past: ['x'] }, { ...g, ev: { ...g.ev, to: 40 } }]) assert.ok(!R.validGame(bad));
  assert.ok(R.validOpts({ side: 'goats', need: '7', level: 'easy' })); assert.ok(!R.validOpts({ side: 'cows', need: '7', level: 'easy' })); assert.ok(!R.validOpts({ side: 'goats', need: '6', level: 'easy' }));
});
