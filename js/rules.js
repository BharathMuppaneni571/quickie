// The Laws of Carrom for singles, as a pure state machine: no drawing, no network.
// Numbers in comments are the law numbers. See README.md for the few that a
// two-dimensional phone game cannot express.

import { openingPieces, centreSpot, anyDueSpot, dueSpotLegal } from './board.js';

export const GAME_POINTS = 25;
export const QUEEN_POINTS = 3;
export const BOARDS = 8;
export const CLOCK_SECONDS = 15;

const other = (seat) => 1 - seat;
const clone = (o) => JSON.parse(JSON.stringify(o));

/** first: the seat that won the toss and breaks. bestOf: 1 or 3 games (57). */
export function newMatch({ first = 0, bestOf = 1, clock = false } = {}) {
  const st = {
    v: 1, seq: 0, bestOf, clock,
    games: [0, 0], gameNo: 1, firstOfGame: first,
    scores: [0, 0], boardNo: 1,
  };
  return startBoard(st, first);
}

function startBoard(st, breaker) {
  st.pieces = openingPieces();
  st.white = breaker;            // 43: the breaker plays white
  st.breaker = breaker;
  st.turn = breaker;
  st.broken = false;
  st.tries = 0;
  st.due = [0, 0];               // dues still owed by each seat
  st.opened = [false, false];    // has ever pocketed one of their own on this board
  st.queen = 'board';            // 'board' | 'cover' | 0 | 1
  st.toPlace = [];               // men waiting for the opponent to place them
  st.phase = 'play';             // 'play' | 'place' | 'boardEnd' | 'gameEnd' | 'matchEnd'
  st.end = null;
  st.log = [{ t: 'break', by: breaker }];
  return st;
}

export const colourOf = (st, seat) => (st.white === seat ? 'w' : 'b');
export const left = (st, seat) => st.pieces.filter((p) => p.on && p.c === colourOf(st, seat)).length;
export const placer = (st) => other(st.turn);
/** Who has to act now, or null when either player may continue. */
export const actor = (st) => (st.phase === 'play' ? st.turn : st.phase === 'place' ? st.placing : null);

/** Apply a finished stroke. `res` is what physics.strokeResult returns. */
export function applyStroke(prev, res) {
  const st = clone(prev);
  st.seq += 1;
  st.log = [];
  const me = st.turn, op = other(me);
  const mine = colourOf(st, me), his = colourOf(st, op);
  const say = (t, extra = {}) => st.log.push({ t, by: me, ...extra });

  for (const p of st.pieces) {
    if (!p.on) continue;
    const at = res.at[p.id];
    if (at) { p.x = at.x; p.y = at.y; } else p.on = false;
  }

  // The break: three tries to touch a man, then it passes across (44, 45).
  if (!st.broken) {
    if (!res.touched) {
      st.tries += 1;
      if (res.striker || st.tries >= 3) {
        st.turn = op; st.tries = 0;
        say('breakPassed');
      } else say('breakAgain', { left: 3 - st.tries });
      return st;
    }
    st.broken = true;
  }

  const down = res.men.map((id) => st.pieces.find((p) => p.id === id));
  const own = down.filter((p) => p.c === mine);
  const opp = down.filter((p) => p.c === his);
  const queen = down.find((p) => p.c === 'q');
  const S = res.striker;
  const covering = st.queen === 'cover';
  const ownLeft = left(st, me), oppLeft = left(st, op);
  const queenOut = st.queen === 'board' || covering;   // she is nobody's yet
  const wasOpened = st.opened[me];
  if (own.length) st.opened[me] = true;

  // ---- Strokes that finish the board (102 to 112) ----
  const ownDone = own.length > 0 && ownLeft === 0;
  const oppDone = opp.length > 0 && oppLeft === 0;
  const flat = (seat) => (st.scores[seat] >= 22 ? 1 : 3);
  const rest = (seat, men) => men + (st.scores[seat] >= 22 ? 0 : QUEEN_POINTS);

  if (oppDone && ownDone) {
    if (S) {
      if (st.queen === me) return finish(st, op, 1 + 1, 'bothLastStriker');            // 110
      return finish(st, op, flat(op) + 1, 'bothLastStriker');                          // 109, 112
    }
    if (queenOut && !queen && !covering) return finish(st, op, flat(op), 'queenLeft'); // 105
    if (queenOut) { st.queen = me; return finish(st, me, flat(me), 'bothCleared'); }       // 102, 104
    if (st.queen === me) return finish(st, me, flat(me), 'bothCleared');
    return finish(st, me, 1, 'bothCleared');
  }
  if (oppDone) {
    // A queen covered by this very stroke is settled; only an open one costs extra.
    if (queenOut && own.length && !S && (covering || (queen && !st.due[me]))) st.queen = me;
    else if (queenOut) return finish(st, op, rest(op, ownLeft) + (S ? 1 : 0), 'sankTheirLast'); // 103, 106, 111
    // The queen is settled, so the opponent has simply cleared their men.
    return finish(st, op, ownLeft + queenValue(st, op), 'cleared', queenValue(st, op));
  }
  if (ownDone) {
    if (st.queen === 'board' && !queen) return finish(st, op, flat(op) + (S ? 1 : 0), 'queenLeft'); // 107, 108
    if (!S) {
      if (queenOut) {
        // 95b still applies: a queen taken while a due is owed does not stand.
        if (queen && st.due[me] > 0) return finish(st, op, flat(op), 'queenLeft');
        st.queen = me;
      }
      return finish(st, me, oppLeft + queenValue(st, me), 'cleared', queenValue(st, me));
    }
    // With the striker, the last man comes back out (73, 98, 101).
  }

  // ---- Everything else ----
  let keep = own.length > 0;
  const back = [];
  let queenBack = false;

  if (own.length && !S) say('own', { n: own.length });
  if (opp.length) say('theirs', { n: opp.length });

  if (queen) {
    const early = !wasOpened && own.length === 0;       // 95a, 95d
    const owes = st.due[me] > 0;                        // 95b
    if (early || owes) {
      queenBack = true; keep = false;
      say(early ? 'queenEarly' : 'queenOwes');
    } else if (S) {                                     // 98, 99
      queenBack = true; keep = true;
      say('queenStriker');
    } else if (own.length) {                            // 97
      st.queen = me; say('queenCovered');
    } else {                                            // 92
      st.queen = 'cover'; keep = true; say('queenDown');
    }
  } else if (covering) {
    if (S && !own.length) { queenBack = true; keep = false; say('queenBack'); }   // 100
    else if (S) say('coverAgain');                                                // 101
    else if (own.length) { st.queen = me; say('queenCovered'); }
    else { queenBack = true; keep = false; say('queenBack'); }                    // 96
  }

  if (S) {                                              // 72 to 75
    st.due[me] += 1;
    for (const p of own) back.push(p.id);
    if (!own.length && !queen) keep = false;
    say('striker', { back: own.length });
  }

  if (queenBack) {
    st.queen = 'board';
    const q = st.pieces[0], spot = centreSpot(st.pieces);
    q.on = true; q.x = spot.x; q.y = spot.y;
  }

  if (!keep) {
    st.turn = op;
    if (!st.log.length) say('miss');
  }
  collectDues(st, me, back);
  if (!st.toPlace.length) collectDues(st, op, []);
  return st;
}

const queenValue = (st, winner) => (
  st.queen === winner && st.scores[winner] <= 21 ? QUEEN_POINTS : 0);   // 52, 53, 54

/** Queue men the opponent must put back: those just returned, plus any due they can now pay
 *  (72, 78a, 79, 83). */
function collectDues(st, seat, returned) {
  const colour = colourOf(st, seat);
  const men = [...returned];
  const spare = st.pieces.filter((p) => !p.on && p.c === colour && !men.includes(p.id));
  while (st.due[seat] > 0 && spare.length) {
    men.push(spare.pop().id);
    st.due[seat] -= 1;
  }
  if (!men.length) return;
  if (!anyDueSpot(st.pieces)) {              // 79: no room yet, so it stays owed
    st.due[seat] += men.length;
    return;
  }
  st.toPlace = men;
  st.placing = other(seat);
  st.phase = 'place';
}

/** The opponent puts one man down inside the outer circle. */
export function applyPlacement(prev, x, y) {
  if (prev.phase !== 'place' || !dueSpotLegal(prev.pieces, x, y)) return null;
  const st = clone(prev);
  st.seq += 1;
  st.log = [{ t: 'placed', by: st.placing }];
  const man = st.pieces.find((p) => p.id === st.toPlace[0]);
  man.on = true; man.x = x; man.y = y;
  st.toPlace.shift();
  const payer = other(st.placing);
  if (st.toPlace.length && !anyDueSpot(st.pieces)) {
    st.due[payer] += st.toPlace.length;
    st.toPlace = [];
  }
  if (!st.toPlace.length) {
    st.phase = 'play';
    collectDues(st, other(payer), []);
  }
  return st;
}

/** 87: a due may be let go, but only the whole of it. */
export function forgoPlacement(prev) {
  if (prev.phase !== 'place') return null;
  const st = clone(prev);
  st.seq += 1;
  st.log = [{ t: 'forgone', by: st.placing }];
  st.toPlace = [];
  st.phase = 'play';
  return st;
}

/** 50 and 64: out of time is a foul, so one man comes back and the turn passes. */
export function applyTimeout(prev) {
  if (prev.phase !== 'play') return null;
  const st = clone(prev);
  st.seq += 1;
  const me = st.turn;
  st.log = [{ t: 'timeout', by: me }];
  if (st.queen === 'cover') {
    const q = st.pieces[0], spot = centreSpot(st.pieces);
    st.queen = 'board'; q.on = true; q.x = spot.x; q.y = spot.y;
    st.log.push({ t: 'queenBack', by: me });
  }
  st.turn = other(me);
  if (st.broken) { st.due[me] += 1; collectDues(st, me, []); } else st.tries = 0;
  return st;
}

/** 142: no legal spot for the striker, so the board is played again. */
export function replayBoard(prev) {
  const st = clone(prev);
  st.seq += 1;
  const breaker = st.breaker;
  startBoard(st, breaker);
  st.log.unshift({ t: 'replay', by: breaker });
  return st;
}

/** 139: a player may concede the game at any stage. */
export function concede(prev, seat) {
  const st = clone(prev);
  if (st.phase === 'gameEnd' || st.phase === 'matchEnd') return null;
  st.seq += 1;
  st.log = [{ t: 'concede', by: seat }];
  st.toPlace = [];
  st.end = { winner: other(seat), points: 0, why: 'concede' };
  closeGame(st, other(seat));
  return st;
}

function finish(st, winner, points, why, bonus = 0) {
  const by = st.turn;
  points = Math.min(points, 12);                         // 55
  st.scores[winner] += points;
  st.toPlace = [];
  st.due = [0, 0];                                       // 55: open dues lapse
  st.end = { winner, points, why, by, bonus };
  st.log.push({ t: 'boardEnd', by });
  st.phase = 'boardEnd';
  const [a, b] = st.scores;
  if (st.scores[winner] >= GAME_POINTS) closeGame(st, winner);
  else if (st.boardNo >= BOARDS && a !== b) closeGame(st, a > b ? 0 : 1);   // 56
  return st;
}

function closeGame(st, winner) {
  st.games[winner] += 1;
  st.gameWinner = winner;
  st.phase = st.games[winner] > st.bestOf / 2 ? 'matchEnd' : 'gameEnd';
}

/** Move on after a board, a game or a match. `toss` only matters for an extra board (56). */
export function next(prev, toss = 0) {
  const st = clone(prev);
  if (st.phase === 'boardEnd') {
    st.seq += 1;
    st.boardNo += 1;
    const breaker = st.boardNo > BOARDS ? toss : other(st.breaker);         // 49, 56
    return startBoard(st, breaker);
  }
  if (st.phase === 'gameEnd' || st.phase === 'matchEnd') {
    const fresh = st.phase === 'matchEnd';
    st.seq += 1;
    if (fresh) { st.games = [0, 0]; st.gameNo = 1; } else st.gameNo += 1;
    st.scores = [0, 0];
    st.boardNo = 1;
    st.firstOfGame = other(st.firstOfGame);                                 // 49
    return startBoard(st, st.firstOfGame);
  }
  return null;
}
