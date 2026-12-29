import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/rules.js';
import { strikerSpotLegal, snapStriker, dueSpotLegal, anyDueSpot, BASE_CIRCLE_X, BASE_FREE_X } from '../js/board.js';

// Seat 0 breaks, so seat 0 is white. Ids: 0 is the queen.
const fresh = (over = {}) => {
  const st = R.newMatch({ first: 0 });
  st.broken = true;
  return Object.assign(st, over);
};
const ids = (st, c, n) => st.pieces.filter((p) => p.on && p.c === c).slice(0, n).map((p) => p.id);
const stroke = (st, men, { striker = false, touched = true } = {}) => {
  const at = {};
  for (const p of st.pieces) if (p.on && !men.includes(p.id)) at[p.id] = { x: p.x, y: p.y };
  return R.applyStroke(st, { at, men, striker, touched });
};
/** Take men off the board until each side has the given number left. */
const thin = (st, w, b, queen = true) => {
  for (const [c, n] of [['w', w], ['b', b]]) {
    const on = st.pieces.filter((p) => p.on && p.c === c);
    on.slice(n).forEach((p) => { p.on = false; });
    st.opened[c === 'w' ? st.white : 1 - st.white] = n < 9;
  }
  if (!queen) st.pieces[0].on = false;
  return st;
};
const has = (st, t) => st.log.some((e) => e.t === t);

test('opening: 9 white, 9 black, 1 queen, nothing overlapping', () => {
  const { pieces } = R.newMatch();
  assert.equal(pieces.filter((p) => p.c === 'w').length, 9);
  assert.equal(pieces.filter((p) => p.c === 'b').length, 9);
  for (const a of pieces) for (const b of pieces) {
    if (a.id < b.id) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 3.1);
    assert.ok(Math.hypot(a.x, a.y) + 1.55 <= 8.5, 'inside the outer circle');
  }
});

test('41, 43: breaker plays white', () => {
  const st = R.newMatch({ first: 1 });
  assert.equal(R.colourOf(st, 1), 'w');
  assert.equal(st.turn, 1);
});

test('45: three tries to break, then it passes and colours stay', () => {
  let st = R.newMatch({ first: 0 });
  st = stroke(st, [], { touched: false }); assert.equal(st.turn, 0);
  st = stroke(st, [], { touched: false }); assert.equal(st.turn, 0);
  st = stroke(st, [], { touched: false }); assert.equal(st.turn, 1);
  assert.equal(R.colourOf(st, 1), 'b');
  assert.equal(st.broken, false);
  st = stroke(st, [], { touched: false, striker: true });
  assert.equal(st.turn, 0); assert.deepEqual(st.due, [0, 0]);
});

test('48, 125: own man keeps the turn, a miss or their man passes it', () => {
  let st = stroke(fresh(), ids(fresh(), 'w', 1)); assert.equal(st.turn, 0);
  st = stroke(fresh(), []); assert.equal(st.turn, 1); assert.ok(has(st, 'miss'));
  st = stroke(fresh(), ids(fresh(), 'b', 1)); assert.equal(st.turn, 1); assert.equal(R.left(st, 1), 8);
  st = stroke(fresh(), [...ids(fresh(), 'w', 1), ...ids(fresh(), 'b', 1)]); assert.equal(st.turn, 0);
});

test('72: striker alone loses the turn; the due waits until a man can pay it', () => {
  let st = stroke(fresh(), [], { striker: true });
  assert.equal(st.turn, 1); assert.deepEqual(st.due, [1, 0]); assert.equal(st.phase, 'play');
  st.turn = 0;
  st = stroke(st, ids(st, 'w', 1));
  assert.equal(st.phase, 'play', 'full centre has no room, so it stays owed (79)');
  assert.deepEqual(st.due, [1, 0]);
});

test('72, 78a: a due is placed at once by the opponent when there is room', () => {
  let st = thin(fresh(), 5, 5);
  st = stroke(st, [], { striker: true });
  assert.equal(st.phase, 'place'); assert.equal(R.actor(st), 1); assert.equal(st.turn, 1);
  assert.equal(st.toPlace.length, 1); assert.deepEqual(st.due, [0, 0]);
  const spot = anyDueSpot(st.pieces);
  assert.equal(R.applyPlacement(st, 0, 0), null, '89: not on the centre circle');
  assert.equal(R.applyPlacement(st, 8, 0), null, '85: not outside the outer circle');
  st = R.applyPlacement(st, spot.x, spot.y);
  assert.equal(st.phase, 'play'); assert.equal(R.left(st, 0), 6); assert.equal(st.turn, 1);
});

test('73: striker with own man: that man and a due come out, turn stays', () => {
  let st = thin(fresh(), 5, 5);
  st = stroke(st, ids(st, 'w', 1), { striker: true });
  assert.equal(st.turn, 0); assert.equal(st.toPlace.length, 2); assert.equal(R.actor(st), 1);
});

test('74: striker with their man: it counts, a due comes out, turn passes', () => {
  let st = thin(fresh(), 5, 5);
  st = stroke(st, ids(st, 'b', 1), { striker: true });
  assert.equal(st.turn, 1); assert.equal(R.left(st, 1), 4); assert.equal(st.toPlace.length, 1);
});

test('75: striker with both colours keeps the turn', () => {
  let st = thin(fresh(), 5, 5);
  st = stroke(st, [...ids(st, 'w', 1), ...ids(st, 'b', 1)], { striker: true });
  assert.equal(st.turn, 0); assert.equal(st.toPlace.length, 2); assert.equal(R.left(st, 1), 4);
});

test('92, 95a: queen before any own man goes back and the turn is lost', () => {
  const st = stroke(fresh(), [0]);
  assert.equal(st.turn, 1); assert.equal(st.queen, 'board'); assert.ok(st.pieces[0].on);
});

test('95b: queen while a due is owed goes back', () => {
  const st0 = thin(fresh(), 8, 9); st0.due = [1, 0];
  const st = stroke(st0, [0]);
  assert.equal(st.turn, 1); assert.ok(has(st, 'queenOwes')); assert.ok(st.pieces[0].on);
});

test('95c: once dues have put all nine back, the queen may still be taken', () => {
  const st0 = fresh(); st0.opened[0] = true;
  const st = stroke(st0, [0]);
  assert.equal(st.queen, 'cover'); assert.equal(st.turn, 0);
});

test('97: queen and own man together count as covered', () => {
  const st = stroke(fresh(), [0, ...ids(fresh(), 'w', 1)]);
  assert.equal(st.queen, 0); assert.equal(st.turn, 0);
});

test('queen then cover, and 96: queen not covered goes back to the centre', () => {
  let st = stroke(thin(fresh(), 5, 5), [0]);
  assert.equal(st.queen, 'cover');
  const good = stroke(st, ids(st, 'w', 1)); assert.equal(good.queen, 0); assert.equal(good.turn, 0);
  const bad = stroke(st, []); assert.equal(bad.queen, 'board'); assert.ok(bad.pieces[0].on); assert.equal(bad.turn, 1);
  const theirs = stroke(st, ids(st, 'b', 1)); assert.equal(theirs.queen, 'board'); assert.equal(theirs.turn, 1);
});

test('98, 99: queen with the striker goes back, one due, turn stays', () => {
  let st = stroke(thin(fresh(), 5, 5), [0], { striker: true });
  assert.equal(st.turn, 0); assert.equal(st.queen, 'board'); assert.equal(st.toPlace.length, 1);
  const s2 = thin(fresh(), 5, 5);
  st = stroke(s2, [0, ...ids(s2, 'w', 1)], { striker: true });
  assert.equal(st.turn, 0); assert.equal(st.toPlace.length, 2); assert.ok(st.pieces[0].on);
});

test('95d: queen with the striker, all nine still up: due and turn lost', () => {
  const st = stroke(fresh(), [0], { striker: true });
  assert.equal(st.turn, 1); assert.deepEqual(st.due, [1, 0]); assert.ok(st.pieces[0].on);
});

test('100, 101: striker while covering', () => {
  const cov = stroke(thin(fresh(), 5, 5), [0]);
  let st = stroke(cov, [], { striker: true });
  assert.equal(st.turn, 1); assert.equal(st.queen, 'board'); assert.equal(st.toPlace.length, 1);
  st = stroke(cov, ids(cov, 'w', 1), { striker: true });
  assert.equal(st.turn, 0); assert.equal(st.queen, 'cover'); assert.equal(st.toPlace.length, 2);
});

test('52, 53, 54: scoring a cleared board', () => {
  let st0 = thin(fresh(), 1, 4, false); st0.queen = 0;
  let st = stroke(st0, ids(st0, 'w', 1)); assert.deepEqual(st.scores, [7, 0]); assert.equal(st.phase, 'boardEnd');
  st0 = thin(fresh(), 1, 4, false); st0.queen = 1;
  st = stroke(st0, ids(st0, 'w', 1)); assert.deepEqual(st.scores, [4, 0], 'loser covered her: no queen points');
  st0 = thin(fresh({ scores: [21, 0] }), 1, 1, false); st0.queen = 0;
  st = stroke(st0, ids(st0, 'w', 1)); assert.deepEqual(st.scores, [25, 0]);
  st0 = thin(fresh({ scores: [22, 0] }), 1, 1, false); st0.queen = 0;
  st = stroke(st0, ids(st0, 'w', 1)); assert.deepEqual(st.scores, [23, 0]);
});

test('pocketing their last man with the queen settled gives them the board', () => {
  const st0 = thin(fresh(), 4, 1, false); st0.queen = 1;
  const st = stroke(st0, ids(st0, 'b', 1)); assert.deepEqual(st.scores, [0, 7]);
});

test('102 to 112: finishing with the queen unsettled', () => {
  const end = (w, b, take, { striker = false, queen = 'board', scores = [0, 0] } = {}) => {
    const st0 = thin(fresh({ scores: [...scores] }), w, b, queen === 'board');
    st0.queen = queen;
    const men = [];
    if (take.includes('q')) men.push(0);
    if (take.includes('w')) men.push(...ids(st0, 'w', 1));
    if (take.includes('b')) men.push(...ids(st0, 'b', 1));
    return stroke(st0, men, { striker }).scores;
  };
  assert.deepEqual(end(1, 1, 'wb', { queen: 'cover' }), [3, 0], '102');
  assert.deepEqual(end(3, 1, 'b', { queen: 'cover' }), [0, 6], '103');
  assert.deepEqual(end(1, 1, 'qwb'), [3, 0], '104');
  assert.deepEqual(end(1, 1, 'wb'), [0, 3], '105');
  assert.deepEqual(end(3, 1, 'b'), [0, 6], '106');
  assert.deepEqual(end(3, 1, 'b', { scores: [0, 22] }), [0, 25], '106 at 22');
  assert.deepEqual(end(1, 3, 'w'), [0, 3], '107');
  assert.deepEqual(end(1, 3, 'w', { scores: [0, 22] }), [0, 23], '107 at 22');
  assert.deepEqual(end(1, 3, 'w', { striker: true }), [0, 4], '108');
  assert.deepEqual(end(1, 1, 'qwb', { striker: true }), [0, 4], '109');
  assert.deepEqual(end(1, 1, 'wb', { striker: true, queen: 0 }), [0, 2], '110');
  assert.deepEqual(end(3, 1, 'b', { striker: true }), [0, 7], '111');
  assert.deepEqual(end(1, 1, 'wb', { striker: true, queen: 1 }), [0, 4], '112');
  assert.deepEqual(end(1, 4, 'qw'), [7, 0], 'queen and last man together');
  assert.deepEqual(end(1, 4, 'w', { queen: 'cover' }), [7, 0], 'last man covers');
});

test('49: breaks alternate by board, and by game', () => {
  let st0 = thin(fresh(), 1, 4, false); st0.queen = 0;
  let st = R.next(stroke(st0, ids(st0, 'w', 1)));
  assert.equal(st.boardNo, 2); assert.equal(st.turn, 1); assert.equal(st.white, 1);
  st0 = thin(fresh({ scores: [20, 3], bestOf: 3 }), 1, 4, false); st0.queen = 0;
  st = stroke(st0, ids(st0, 'w', 1)); assert.equal(st.phase, 'gameEnd'); assert.deepEqual(st.games, [1, 0]);
  st = R.next(st); assert.equal(st.turn, 1); assert.deepEqual(st.scores, [0, 0]); assert.equal(st.gameNo, 2);
});

test('56, 57: eighth board decides, a tie plays on, best of three ends at two', () => {
  let st0 = thin(fresh({ scores: [3, 9], boardNo: 8 }), 1, 1, false); st0.queen = 0;
  let st = stroke(st0, ids(st0, 'w', 1)); assert.equal(st.phase, 'matchEnd'); assert.equal(st.gameWinner, 1);
  st0 = thin(fresh({ scores: [5, 9], boardNo: 8 }), 1, 1, false); st0.queen = 0;
  st = stroke(st0, ids(st0, 'w', 1)); assert.equal(st.phase, 'boardEnd');
  st = R.next(st, 1); assert.equal(st.turn, 1); assert.equal(st.boardNo, 9);
  st0 = thin(fresh({ scores: [24, 0], bestOf: 3, games: [1, 1], gameNo: 3 }), 1, 4, false); st0.queen = 0;
  assert.equal(stroke(st0, ids(st0, 'w', 1)).phase, 'matchEnd');
});

test('50, 64: running out of time costs a due and the turn', () => {
  const st = R.applyTimeout(thin(fresh(), 5, 5));
  assert.equal(st.turn, 1); assert.equal(st.toPlace.length, 1); assert.equal(R.actor(st), 1);
});

test('87: a due may be forgone whole; 139: a game may be conceded', () => {
  let st = stroke(thin(fresh(), 5, 5), [], { striker: true });
  st = R.forgoPlacement(st); assert.equal(st.phase, 'play'); assert.equal(R.left(st, 0), 5);
  st = R.concede(st, 0); assert.equal(st.gameWinner, 1); assert.equal(st.phase, 'matchEnd');
});

test('130: the striker covers a base circle fully or keeps off it', () => {
  assert.ok(strikerSpotLegal([], 0, 0));
  assert.ok(strikerSpotLegal([], 0, BASE_CIRCLE_X));
  assert.ok(!strikerSpotLegal([], 0, BASE_CIRCLE_X - 1));
  assert.equal(snapStriker([], 1, 21), BASE_CIRCLE_X);
  assert.equal(snapStriker([], 1, 19), BASE_FREE_X);
  assert.ok(!dueSpotLegal([], 0, 0));
});
