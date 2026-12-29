import test from 'node:test'; import assert from 'node:assert/strict';
import * as R from '../js/rules.js';
const start = (three = 'step', level = 'hard') => R.newGame({ n: 1, seats: [0, 1], opts: { three, level }, first: 0 });
/** A board set by hand: the points each player holds. Coins that are neither there nor in hand have been taken. */
function set(a, b, { turn = 0, three = 'step', hand = [0, 0] } = {}) {
  const g = start(three), put = (l, h) => [...l, ...Array(h).fill(R.HAND), ...Array(9 - l.length - h).fill(R.TAKEN)], at = [put(a, hand[0]), put(b, hand[1]), null, null];
  return { ...g, at, lost: at.map((l) => (l ? l.flatMap((p, i) => (p === R.TAKEN ? [i] : [])) : [])), turn, todo: hand[turn] ? 'place' : 'slide' };
}
const go = (a, b) => a * 24 + b;

test('24 points, 16 lines, and every step goes both ways', () => {
  assert.equal(R.NEXT.flat().length, 64); assert.equal(R.LINES.length, 16); R.NEXT.forEach((l, p) => l.forEach((q) => assert.ok(R.NEXT[q].includes(p))));
  for (let p = 0; p < 24; p++) assert.equal(R.LINES.filter((l) => l.includes(p)).length, 2); for (const l of R.LINES) { assert.ok(R.NEXT[l[0]].includes(l[1])); assert.ok(R.NEXT[l[1]].includes(l[2])); }
});
test('coins go down one at a time, turn about, and only on free points', () => {
  let g = start(); assert.equal(R.choices(g).length, 24); g = R.move(g, 4); assert.equal(g.turn, 1); assert.equal(R.inHand(g, 0), 8); assert.equal(R.move(g, 4), g); assert.equal(R.choices(g).length, 23);
});
test('three in a line takes a coin, by the same player', () => {
  let g = start(); for (const p of [0, 8, 1, 12, 2]) g = R.move(g, p); assert.equal(g.todo, 'take'); assert.equal(g.turn, 0); assert.deepEqual(g.made, [[0, 1, 2]]); assert.deepEqual(R.choices(g).sort((a, b) => a - b), [8, 12]);
  g = R.move(g, 8); assert.equal(R.left(g, 1), 8); assert.equal(g.turn, 1); assert.equal(g.todo, 'place'); assert.deepEqual(g.lost[1], [8]);
});
test('a coin in a daadi is safe, unless there is no other', () => {
  let g = R.move(set([0, 1, 3, 9], [16, 17, 18, 21]), go(3, 2)); assert.deepEqual(R.choices(g), [21]);
  g = R.move(set([0, 1, 3, 9], [16, 17, 18]), go(3, 2)); assert.deepEqual(R.choices(g), [16, 17, 18]);
});
test('two lines at once still take one coin', () => { const g = R.move(set([0, 2, 9, 17, 7], [12, 14, 20, 22], { hand: [1, 0] }), 1); assert.equal(g.made.length, 2); assert.equal(R.move(g, 12).turn, 1); });
test('a slide goes one step along a line', () => { const g = set([0, 10, 20], [4, 12, 22]); assert.deepEqual(R.choices(g).filter((c) => c < 24), [go(0, 1), go(0, 7)]); assert.equal(R.move(g, go(0, 9)), g); });
test('with three coins left, jumping is a choice made before the game', () => {
  assert.equal(R.choices(set([0, 10, 20], [4, 12, 22])).length, 6); assert.equal(R.choices(set([0, 10, 20], [4, 12, 22], { three: 'jump' })).length, 3 * 18); assert.equal(R.choices(set([0, 10, 20, 23], [4, 12, 22], { three: 'jump' })).length < 20, true);
  assert.equal(R.choices(set([0, 10, 20], [4, 12, 22], { three: 'jump', hand: [1, 0] })).length, 18);
});
test('two coins left loses', () => { let g = R.move(set([0, 1, 3], [12, 14, 20]), go(3, 2)); g = R.move(g, 12); assert.equal(g.phase, 'over'); assert.deepEqual(g.result, [0, 1]); assert.equal(g.draw, null); assert.ok(R.validGame(g)); });
test('shut in on every side, with coins enough, loses too', () => {
  const shut = R.move(set([1, 6, 3, 13], [0, 2, 4]), go(6, 7)); assert.equal(shut.phase, 'move'); const all = R.move(set([1, 7, 3, 13], [0, 2, 4]), go(13, 5)); assert.equal(all.phase, 'over'); assert.ok(all.stuck); assert.deepEqual(all.result, [0, 1]);
});
test('the same position three times is a draw', () => {
  let g = set([0, 10, 20, 22], [4, 12, 16, 18]), k = 0; while (g.phase !== 'over' && k < 40) { const [a, b] = [[go(0, 7), go(4, 5)], [go(7, 0), go(5, 4)]][Math.floor(k / 2) % 2]; g = R.move(g, k % 2 ? b : a); k++; assert.ok(R.validGame(g)); }
  assert.equal(g.phase, 'over'); assert.equal(g.draw, 'again'); assert.equal(k, 9);
});
test('thirty moves each with nothing taken is a draw', () => { const g = R.move({ ...set([0, 10, 20], [4, 12, 22]), quiet: R.QUIET - 1 }, go(0, 1)); assert.equal(g.draw, 'quiet'); assert.ok(R.validGame(g)); });
test('someone who leaves gives the other the game', () => { const g = R.withdraw(start(), 0); assert.deepEqual(g.result, [1]); assert.equal(g.at[0], null); assert.ok(R.validGame(g)); });
test('whole games at random always end, and every state is one another phone accepts', () => {
  for (let z = 0; z < 60; z++) { let g = start(z % 2 ? 'jump' : 'step'), k = 0; while (g.phase !== 'over' && k++ < 900) { const c = R.choices(g), at = g.seq; g = R.move(g, c[Math.floor(Math.random() * c.length)]); assert.equal(g.seq, at + 1); assert.ok(R.validGame(JSON.parse(JSON.stringify(g)))); } assert.equal(g.phase, 'over'); }
});
test('nonsense from another phone is refused', () => {
  const g = R.move(R.move(start(), 0), 1); assert.ok(R.validGame(g)); for (const bad of [{ seats: [0, 0] }, { turn: 2 }, { at: null }, { at: g.at.with(1, [0, ...g.at[1].slice(1)]) }, { todo: 'x' }, { past: 'x' }, { lost: [[3], [], [], []] }, { ev: { k: 'slide', seat: 0, piece: 40 } }, { result: [3] }, { made: [[99, 1, 2]] }]) assert.ok(!R.validGame({ ...g, ...bad }), JSON.stringify(bad));
});
test('the computer makes a daadi, stops one, and always answers with something allowed', () => {
  let g = set([0, 1], [12, 14], { hand: [5, 5] }); assert.equal(R.pick(g, 60), 2); g = set([8, 21], [0, 1], { hand: [5, 5] }); assert.equal(R.pick(g, 60), 2);
  for (const level of ['easy', 'hard']) { let h = start('jump', level), k = 0; while (h.phase !== 'over' && k++ < 400) { const c = R.pick(h, 3); assert.ok(R.choices(h).includes(c)); h = R.move(h, c); } assert.equal(h.phase, 'over'); }
});
