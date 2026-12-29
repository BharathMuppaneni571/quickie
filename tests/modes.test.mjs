// Points, race, pairs and empty seats.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/rules.js';
import { baseSpot, fromPlace, BASE_Y } from '../js/board.js';

const stroke = (st, men = [], { striker = false, touched = true } = {}) => R.applyStroke(st, {
  at: Object.fromEntries(st.pieces.filter((p) => p.on && !men.includes(p.id)).map((p) => [p.id, { x: p.x, y: p.y }])),
  men, striker, touched,
});
const ids = (st, c, n) => st.pieces.filter((p) => p.on && p.c === c).slice(0, n).map((p) => p.id);
const points = (o = {}) => stroke(R.newMatch({ kind: 'points', ...o }));       // broken, a miss
/** Coins spread out along the far line, so there is room in the circle. */
const spread = (st) => { const s = structuredClone(st); s.pieces.forEach((p, i) => { p.x = i * 3.4 - 30; p.y = -30; }); return s; };
const only = (st, keep) => { const s = structuredClone(st); for (const p of s.pieces) p.on = keep.includes(p.id); return s; };

test('each place looks at the board from its own side', () => {
  assert.deepEqual(baseSpot(0, 5), { x: 5, y: BASE_Y });
  assert.deepEqual(baseSpot(1, 5), { x: BASE_Y, y: -5 });
  assert.deepEqual(baseSpot(2, 5), { x: -5, y: -BASE_Y });
  assert.deepEqual(baseSpot(3, 5), { x: -BASE_Y, y: 5 });
  assert.deepEqual(fromPlace(1, 0, -1), { x: -1, y: 0 });
});

test('two at the board sit opposite, four sit all round, and partners face each other', () => {
  const two = R.newMatch(), four = R.newMatch({ n: 4 }), all = R.newMatch({ n: 4, kind: 'points' });
  assert.deepEqual([0, 1].map((s) => R.placeOf(two, s)), [0, 2]);
  assert.deepEqual([0, 1, 2, 3].map((s) => R.placeOf(four, s)), [0, 1, 2, 3]);
  assert.deepEqual([0, 1, 2, 3].map((s) => R.sideOf(four, s)), [0, 1, 0, 1]);
  assert.deepEqual([0, 1, 2, 3].map((s) => R.sideOf(all, s)), [0, 1, 2, 3]);
  assert.equal(R.colourOf(four, 0), R.colourOf(four, 2));
});

test('the two-player game keeps the state it always had', () => {
  const st = R.newMatch();
  assert.equal(st.v, 1);
  for (const k of ['kind', 'n', 'away', 'slot', 'short']) assert.ok(!(k in st), k);
});

test('points: any coin counts, black 10 and white 20, and you strike again', () => {
  let st = points();
  const me = st.turn;
  st = stroke(st, [...ids(st, 'b', 1), ...ids(st, 'w', 2)]);
  assert.equal(st.scores[me], 50); assert.equal(st.turn, me);
  st = stroke(st); assert.equal(st.turn, 1 - me);
});

test('points: the queen is worth 50 once covered, by any coin', () => {
  let st = stroke(points(), [0]); const me = st.turn;
  assert.equal(st.queen, 'cover'); assert.equal(st.scores[me], 0);
  let ok = stroke(st, ids(st, 'b', 1));
  assert.equal(ok.scores[me], 60); assert.equal(ok.queen, me); assert.equal(ok.turn, me);
  const missed = stroke(st);
  assert.equal(missed.queen, 'board'); assert.ok(missed.pieces[0].on); assert.equal(missed.turn, 1 - me); assert.equal(missed.scores[me], 0);
  ok = stroke(points(), [0, ...ids(points(), 'w', 1)]); assert.equal(ok.scores[1], 70);
});

test('points: the striker costs 10, never below nothing, and that strike comes back', () => {
  let st = points(); const me = st.turn;
  st = stroke(st, ids(st, 'w', 1)); assert.equal(st.scores[me], 20);
  st = stroke(st, ids(st, 'w', 2), { striker: true });
  assert.equal(st.scores[me], 10); assert.equal(st.pieces.filter((p) => !p.on).length, 1); assert.equal(st.turn, 1 - me);
  st = stroke(st, [], { striker: true }); assert.equal(st.scores[1 - me], 0); assert.equal(st.phase, 'play');
  st = stroke(stroke(st, [0]), [], { striker: true }); assert.ok(st.pieces[0].on); assert.equal(st.queen, 'board');
});

test('points: the last coin needs no cover, and the most points wins', () => {
  let st = only(points(), [0]); st.scores = [100, 40];
  const me = st.turn; st = stroke(st, [0]);
  assert.equal(st.phase, 'matchEnd'); assert.equal(st.scores[me], [100, 40][me] + 50); assert.equal(st.end.winner, 0);
  st = only(points(), [0]); st.scores = [90, 40]; st = stroke(st, [0]);
  assert.equal(st.end.winner, null, 'level is a draw');
});

test('points: three boards add up, and the break goes round', () => {
  let st = only(points({ n: 4, boards: 3 }), [1]); st.queen = 2; const b = st.breaker;
  st = stroke(st, [1]); assert.equal(st.phase, 'boardEnd'); const kept = [...st.scores];
  st = R.next(st); assert.equal(st.boardNo, 2); assert.deepEqual(st.scores, kept); assert.equal(st.breaker, (b + 1) % 4);
});

test('points: out of time costs 10 and nothing goes back', () => {
  let st = points(); st.scores[st.turn] = 30; const me = st.turn;
  st = R.applyTimeout(st); assert.equal(st.scores[me], 20); assert.equal(st.phase, 'play'); assert.equal(st.turn, 1 - me);
});

test('race: no queen, and clearing your nine wins at once', () => {
  let st = stroke(R.newMatch({ kind: 'race' }));
  assert.ok(!st.pieces[0].on); assert.equal(st.queen, 'none');
  const c = R.colourOf(st, st.turn), mine = ids(st, c, 1)[0], me = st.turn;
  st = only(st, [mine, ...ids(st, c === 'w' ? 'b' : 'w', 4)]);
  st = stroke(st, [mine]); assert.equal(st.phase, 'matchEnd'); assert.equal(st.end.winner, me); assert.equal(st.end.points, 4);
});

test('race: sinking their last coin hands it to them, and the striker still costs a coin', () => {
  let st = stroke(R.newMatch({ kind: 'race', bestOf: 3 }));
  const me = st.turn, his = ids(st, R.colourOf(st, 1 - me), 1)[0];
  const end = stroke(only(st, [his, ...ids(st, R.colourOf(st, me), 3)]), [his]);
  assert.equal(end.end.winner, 1 - me); assert.equal(end.phase, 'gameEnd');
  st = stroke(spread(st), ids(st, R.colourOf(st, me), 1), { striker: true });
  assert.equal(st.phase, 'place'); assert.equal(st.placing, 1 - me);
});

test('one board of classic ends the game', () => {
  let st = stroke(R.newMatch({ short: true }));
  const me = st.turn, c = R.colourOf(st, me), last = ids(st, c, 1)[0];
  st = only(st, [last]); st.queen = 1 - me; st.opened = [true, true]; st.pieces[1].on = true;
  st = stroke(only(st, [last, ...ids(R.newMatch(), c === 'w' ? 'b' : 'w', 2)]), [last]);
  assert.equal(st.phase, 'matchEnd'); assert.equal(st.end.winner, me);
});

test('pairs: turns go round to the right, and a partner\'s coin is your own', () => {
  let st = R.newMatch({ n: 4, first: 2 });
  assert.equal(st.white, 0);
  st = stroke(st); assert.equal(st.turn, 3);
  st = stroke(st); assert.equal(st.turn, 0);
  st = stroke(st, ids(st, 'w', 1)); assert.equal(st.turn, 0); assert.ok(st.opened[0]);
  st = stroke(st); st = stroke(st); assert.equal(st.turn, 2);
  st = stroke(st, [0]); assert.equal(st.queen, 'cover', 'their partner\'s coin already opened the way');
  st = stroke(st, ids(st, 'w', 1)); assert.equal(st.queen, 0); assert.equal(st.turn, 2);
});

test('pairs: the player on the right puts back what a foul costs', () => {
  let st = stroke(R.newMatch({ n: 4 }));                  // 1 to strike, black
  st = stroke(spread(st), ids(st, 'b', 1), { striker: true });
  assert.equal(st.phase, 'place'); assert.equal(st.placing, 2);
});

test('pairs: the winners share the score', () => {
  let st = stroke(R.newMatch({ n: 4 }));
  const last = ids(st, 'b', 1)[0];
  st = only(st, [last, ...ids(st, 'w', 5)]); st.queen = 1;
  st = stroke(st, [last]); assert.deepEqual(st.scores, [0, 8]); assert.equal(st.end.by, 1);
});

test('someone goes: a partner stands in for pairs, others are passed over', () => {
  let st = stroke(R.newMatch({ n: 4 }));                  // 1 to strike
  st = R.leaveOut(st, 1); assert.equal(st.turn, 3);
  st = stroke(st); assert.equal(st.turn, 2);
  st = stroke(st); assert.equal(st.turn, 3);
  st = stroke(st); assert.equal(st.turn, 0);
  st = R.comeBack(st, 1); st = stroke(st); assert.equal(st.turn, 1);

  let p = points({ n: 4 }); assert.equal(p.turn, 1);
  p = R.leaveOut(p, 1); assert.equal(p.turn, 2);
  p = stroke(stroke(stroke(p))); assert.equal(p.turn, 2);
  p = R.comeBack(p, 1); p = stroke(stroke(stroke(p))); assert.equal(p.turn, 1);
});

test('someone goes while covering the queen or placing a coin', () => {
  let p = stroke(points({ n: 4 }), [0]); assert.equal(p.queen, 'cover');
  p = R.leaveOut(p, p.turn); assert.equal(p.queen, 'board'); assert.ok(p.pieces[0].on);

  let st = stroke(R.newMatch({ n: 4 }));
  st = stroke(spread(st), ids(st, 'b', 1), { striker: true }); assert.equal(st.placing, 2);
  st = R.leaveOut(st, 2); assert.equal(st.phase, 'place'); assert.equal(st.placing, 0);
  st = R.leaveOut(st, 0); assert.equal(st.phase, 'play'); assert.equal(R.left(st, 1), 9);
  assert.equal(R.leaveOut(R.leaveOut(st, 1), 3), null, 'somebody has to stay');
});
