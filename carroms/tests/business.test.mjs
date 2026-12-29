import test from 'node:test'; import assert from 'node:assert/strict';
import * as R from '../js/rules.js'; import * as B from '../js/business.js'; import { validState, validShot } from '../js/net.js'; import { makeWorld, runToRest, strokeResult } from '../js/physics.js'; import { baseSpot, snapStriker } from '../js/board.js';
const game = (n = 2, more = {}) => R.newMatch({ kind: 'business', n, first: 0, rounds: 8, seed: 5, ...more });
/** A strike by hand: what dropped where, and where the other coins ended. */
const strike = (st, { down = {}, striker = null, moved = {}, touched = true } = {}) => {
  const at = {}; for (const p of st.pieces) if (p.on && !(p.id in down)) at[p.id] = moved[p.id] || { x: p.x, y: p.y };
  return R.applyStroke(st, { at, men: Object.keys(down).map(Number), holes: { ...down, ...(striker === null ? {} : { s: striker }) }, striker: striker !== null, touched });
};
const give = (st, own) => { const g = JSON.parse(JSON.stringify(st)); for (const [id, [o, l = 1]] of Object.entries(own)) g.biz.places[id] = { o, l, k: 0 }; return g; };
const white = (st) => st.pieces.find((p) => p.c === 'w').id, black = (st) => st.pieces.find((p) => p.c === 'b').id;

test('seventeen places, four to a sector, and every one can be found on the board', () => {
  assert.equal(B.PLACES.length, 17); assert.equal(new Set(B.PLACES.map((p) => p.name)).size, 17);
  for (const p of B.PLACES) assert.equal(B.placeAt(p.x, p.y)?.id, p.id, p.name); assert.equal(B.placeAt(0, 20), null); assert.equal(B.placeAt(15, 25.26), null);
});
test('one deal before each strike, and never more than the cash', () => {
  let st = R.deal(game(), 0); assert.equal(st.biz.cash[0], B.START - 300); assert.equal(st.biz.places[0].o, 0); assert.equal(st.turn, 0); assert.equal(R.deal(st, 1), null);
  assert.equal(R.deal({ ...game(), biz: { ...game().biz, cash: [50, 1000] } }, 0), null); assert.equal(st.scores[0], B.START); assert.ok(validState(st));
});
test('coins pay their worth, and more in your own hole', () => {
  const st = game(), w = white(st), a = strike(st, { down: { [w]: 0 } }); assert.equal(a.biz.cash[0], 1100); assert.equal(a.turn, 0);
  assert.equal(strike(give(st, { 0: [0, 2] }), { down: { [w]: 0 } }).biz.cash[0], 1250);
});
test('a coin in somebody else\'s hole is theirs, and the turn passes', () => { const st = give(game(), { 0: [1] }), a = strike(st, { down: { [white(st)]: 0 } }); assert.equal(a.biz.cash[0], 1000); assert.equal(a.biz.cash[1], 1100 + B.incomeOf(a, 1)); assert.equal(a.turn, 1); });
test('a coin that stops on somebody else\'s place is taken; one that was lying there is not', () => {
  const st = give(game(), { 1: [1] }), id = black(st), spot = { x: B.PLACES[1].x, y: B.PLACES[1].y }, a = strike(st, { moved: { [id]: spot } });
  assert.equal(a.pieces.find((p) => p.id === id).on, false); assert.equal(a.log.find((e) => e.t === 'taken').to, 1);
  const lying = JSON.parse(JSON.stringify(st)); Object.assign(lying.pieces.find((p) => p.id === id), spot); assert.ok(strike(lying).pieces.find((p) => p.id === id).on);
  assert.ok(strike(give(game(), { 1: [0] }), { moved: { [id]: spot } }).pieces.find((p) => p.id === id).on, 'my own strike on my own place leaves it');
});
test('the striker: a fine, unless it goes off a coin into a rival\'s hole', () => {
  const st = game(), w = white(st), a = strike(st, { down: { [w]: 1 }, striker: 0 }); assert.equal(a.biz.cash[0], 900); assert.ok(a.pieces.find((p) => p.id === w).on); assert.equal(a.turn, 1);
  assert.equal(strike(give(st, { 0: [1] }), { striker: 0, touched: false }).biz.cash[0], 900); assert.equal(strike(give(st, { 0: [0] }), { striker: 0 }).biz.cash[0], 900);
});
test('three raids on one player buy them out, one to a turn, and a stronger hole forgets them', () => {
  let st = give(game(), { 0: [1], 5: [1] }); st = strike(st, { striker: 0 }); assert.equal(st.biz.marks[0][1], 1); assert.equal(st.biz.cash[0], 1150); assert.equal(st.turn, 0);
  st = strike(st, { striker: 0 }); assert.equal(st.biz.marks[0][1], 1); assert.equal(st.turn, 1);
  const up = R.deal(st, 0); assert.equal(up.biz.marks[0][1], 0);
  st = strike(st); st = strike(st, { striker: 0 }); st = strike(st); st = strike(st); assert.equal(st.turn, 0); st = strike(st, { striker: 0 });
  assert.equal(st.phase, 'matchEnd'); assert.equal(st.end.why, 'buyout'); assert.equal(st.end.winner, 0); assert.equal(st.biz.places[5].o, 0); assert.ok(validState(st));
});
test('with four, somebody bought out is passed over and the rest play on', () => {
  const st = give(game(4), { 0: [1] }); st.biz.marks[0][1] = 2; let a = strike(st, { striker: 0 }); assert.equal(a.phase, 'play'); assert.ok(a.biz.out[1]); a = strike(a); assert.equal(a.turn, 2); assert.ok(validState(a));
});
test('takeovers pay the owner, and hold for two rounds', () => {
  let st = give(game(), { 2: [1] }); st = R.deal(st, 2); assert.equal(st.biz.places[2].o, 0); assert.equal(st.biz.cash[0], 800); assert.equal(st.biz.cash[1], 1200); st = strike(st); assert.equal(B.offer(st, 1, 2).why, 'locked');
});
test('owning everything wins at once', () => { const st = give(game(), Object.fromEntries(B.PLACES.slice(1).map((p) => [p.id, [0]]))), a = R.deal(st, 0); assert.equal(a.end.why, 'monopoly'); assert.equal(a.end.winner, 0); });
test('a whole sector pays more, and upgrades help the strike', () => {
  const st = give(game(), { 0: [0], 1: [0, 3], 2: [0, 2], 3: [0] }); assert.equal(B.paysOf(st, 0), Math.round(36 * 1.5 / 5) * 5); assert.deepEqual(B.helpOf(st, 0), { sight: 2, grip: 1 });
});
test('a few coins left bring a fresh board', () => { const st = game(), left = JSON.parse(JSON.stringify(st)); left.pieces.forEach((p, i) => { p.on = i < 4; }); const a = strike(left, { down: { 3: 0 } }); assert.equal(a.pieces.filter((p) => p.on).length, 19); assert.equal(a.turn, 0); });
test('whole games end after their rounds, and every state is one another phone accepts', () => {
  for (const n of [2, 4]) for (let z = 0; z < 6; z++) {
    let st = game(n, { seed: z * 77 + 1, first: z % n }), s = z + 9, k = 0; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    while (st.phase !== 'matchEnd' && ++k < 400) {
      const can = B.PLACES.filter((p) => !B.offer(st, st.turn, p.id).why); if (can.length && rnd() < 0.8) st = R.deal(st, can[Math.floor(rnd() * can.length)].id); if (st.phase === 'matchEnd') break;
      const place = R.placeOf(st, st.turn), x = snapStriker(st.pieces, place, rnd() * 30 - 15), a = rnd() * 1.6 - 0.8 - place * Math.PI / 2, shot = { ...baseSpot(place, x), vx: Math.sin(a) * 380, vy: -Math.cos(a) * 380, grip: B.helpOf(st, st.turn).grip };
      assert.ok(validShot(shot)); st = R.applyStroke(st, strokeResult(runToRest(makeWorld(st.pieces, shot)))); assert.ok(validState(JSON.parse(JSON.stringify(st))), JSON.stringify(st.log)); assert.ok(st.biz.cash.every((c) => c >= 0));
    }
    assert.equal(st.phase, 'matchEnd'); assert.ok(R.next(st).biz.round === 1);
  }
});
test('nonsense from another phone is refused', () => { const st = game(); for (const bad of [{ biz: null }, { biz: { ...st.biz, cash: [1, -5] } }, { biz: { ...st.biz, rounds: 9 } }, { biz: { ...st.biz, places: [] } }, { biz: { ...st.biz, news: [{ t: 'buy', p: 99 }] } }]) assert.ok(!validState({ ...st, ...bad })); });
