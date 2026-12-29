// The rules of play, as a pure state machine: no drawing, no network.
// Numbers in comments are the Laws of Carrom. See README.md for the few that a
// two-dimensional phone game cannot express.
//
// Four kinds of game: 'classic' (the Laws, for two players or two pairs), 'race' (the same
// without the queen: first to clear nine), 'points' (any coin, everyone for themselves) and
// 'business' (points with the board's marks for sale: business.js).
//
// A seat is a player; a side is who they score for. Two players sit opposite each other.
// Four sit all round, numbered to the right, so partners are two seats apart.

import { openingPieces, centreSpot, anyDueSpot, dueSpotLegal } from './board.js';
import * as Biz from './business.js';

export const GAME_POINTS = 25;
export const QUEEN_POINTS = 3;
export const BOARDS = 8;
export const CLOCK_SECONDS = 15;
export const VALUE = { b: 10, w: 20, q: 50 };        // the points game
export const FOUL = 10;

const other = (side) => 1 - side;
const clone = (o) => JSON.parse(JSON.stringify(o));

export const kindOf = (st) => st.kind || 'classic';
/** Games where any coin counts and everyone plays for themselves. */
export const isSolo = (st) => ['points', 'business'].includes(kindOf(st));
export const seatsOf = (st) => st.n || 2;
export const isPairs = (st) => seatsOf(st) === 4 && !isSolo(st);
export const sideOf = (st, seat) => (isSolo(st) ? seat : seat % 2);
export const sidesOf = (st) => (isSolo(st) ? seatsOf(st) : 2);
/** Which side of the board a seat has: quarter turns to the right of seat 0. */
export const placeOf = (st, seat) => (seatsOf(st) === 4 ? seat : seat * 2);

/** first: the seat that won the toss and breaks. bestOf: 1 or 3 games (57).
 *  short: a classic game of one board. boards: how many a points game lasts.
 *  away: seats with nobody in them. */
export function newMatch({
  first = 0, bestOf = 1, clock = false, kind = 'classic', n = 2, short = false, boards = 1, away = null, rounds = 12, seed = 1,
} = {}) {
  const sides = isSolo({ kind }) ? n : 2, none = () => Array(sides).fill(0);
  const st = {
    v: 1, seq: 0, bestOf, clock,
    games: none(), gameNo: 1, firstOfGame: first,
    scores: none(), boardNo: 1,
  };
  if (kind !== 'classic' || n !== 2 || short) Object.assign(st, { v: 2, kind, n, short, boards });
  if (n === 4) st.away = away ? [...away] : Array(4).fill(false);
  startBoard(st, first);
  if (kind === 'business') openBusiness(st, rounds, seed);
  return st;
}

function openBusiness(st, rounds, seed) {
  st.biz = Biz.open(seatsOf(st), { rounds, seed, first: st.turn });
  st.queen = 'none';                                     // she is a coin like the others, worth more
  st.scores = st.scores.map(() => Biz.START);
}

/* ---------- whose go it is ---------- */

/** Who plays when it comes round to this seat: its owner, or in pairs their partner if they
 *  have gone. Null: nobody, so it is passed over. */
function standIn(st, seat) {
  if (st.biz?.out[seat]) return null;
  if (!st.away?.[seat]) return seat;
  const mate = (seat + 2) % 4;
  return isPairs(st) && !st.away[mate] ? mate : null;
}
function comesTo(st, seat) {
  const n = seatsOf(st);
  for (let i = 0; i < n; i++) {
    const slot = (seat + i) % n, who = standIn(st, slot);
    if (who !== null) { st.turn = who; if (n === 4) st.slot = slot; return; }
  }
}
/** The turn passes to the right (45, 70). */
const passOn = (st) => {
  const from = st.turn;
  comesTo(st, (st.slot ?? st.turn) + 1);
  if (st.biz) Biz.turnBegins(st, from, seatsOf(st));
};

/** Who puts back a coin that `side` owes: an opponent, the one who struck if it was them,
 *  otherwise the player on their right (doubles). */
function placerFor(st, side, near) {
  const n = seatsOf(st);
  for (let i = 0; i < n; i++) {
    const seat = (near + i) % n;
    if (sideOf(st, seat) !== side && !st.away?.[seat]) return seat;
  }
  return null;
}

function startBoard(st, breaker) {
  st.pieces = openingPieces();
  comesTo(st, breaker);
  st.breaker = st.slot ?? breaker;
  st.white = sideOf(st, st.turn);          // 43: the breaker plays white
  st.broken = false;
  st.tries = 0;
  st.due = st.scores.map(() => 0);         // dues still owed by each side
  st.opened = st.scores.map(() => false);  // has ever pocketed one of their own on this board
  st.queen = 'board';            // 'board' | 'cover' | the side that has her | 'none'
  if (kindOf(st) === 'race') { st.queen = 'none'; st.pieces[0].on = false; }
  st.toPlace = [];               // men waiting for the opponent to place them
  st.phase = 'play';             // 'play' | 'place' | 'boardEnd' | 'gameEnd' | 'matchEnd'
  st.end = null;
  st.log = [{ t: 'break', by: st.turn }];
  return st;
}

/** The colour a side plays. In the points game every coin is anyone's. */
const colour = (st, side) => (st.white === side ? 'w' : 'b');
export const colourOf = (st, seat) => (isSolo(st) ? null : colour(st, sideOf(st, seat)));
export const left = (st, side) => st.pieces.filter((p) => p.on && p.c === colour(st, side)).length;
/** Points still to be won on this board. */
export const pointsLeft = (st) => st.pieces.reduce((n, p) => n + (p.on || (p.c === 'q' && st.queen === 'cover') ? VALUE[p.c] : 0), 0);
/** Who has to act now, or null when either player may continue. */
export const actor = (st) => (st.phase === 'play' ? st.turn : st.phase === 'place' ? st.placing : null);

/** Apply a finished stroke. `res` is what physics.strokeResult returns. */
export function applyStroke(prev, res) {
  const st = clone(prev);
  st.seq += 1;
  st.log = [];
  const seat = st.turn, me = sideOf(st, seat), op = other(me);
  const say = (t, extra = {}) => st.log.push({ t, by: seat, ...extra });

  for (const p of st.pieces) {
    if (!p.on) continue;
    const at = res.at[p.id];
    if (at) { p.x = at.x; p.y = at.y; } else p.on = false;
  }

  if (st.biz) return Biz.stroke(st, prev.pieces, res, { toCentre, passOn });

  // The break: three tries to touch a man, then it passes across (44, 45).
  if (!st.broken) {
    if (!res.touched) {
      st.tries += 1;
      if (res.striker || st.tries >= 3) {
        passOn(st); st.tries = 0;
        say('breakPassed');
      } else say('breakAgain', { left: 3 - st.tries });
      return st;
    }
    st.broken = true;
  }

  const down = res.men.map((id) => st.pieces.find((p) => p.id === id));
  if (kindOf(st) === 'points') return pointsStroke(st, down, res.striker, say);

  const mine = colour(st, me), his = colour(st, op);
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

  if (queenBack) returnQueen(st);
  if (!keep) {
    passOn(st);
    if (!st.log.length) say('miss');
  }
  collectDues(st, me, back, seat);
  if (!st.toPlace.length) collectDues(st, op, [], seat);
  return st;
}

function toCentre(st, p) {
  const spot = centreSpot(st.pieces);
  p.on = true; p.x = spot.x; p.y = spot.y;
}
function returnQueen(st) { st.queen = 'board'; toCentre(st, st.pieces[0]); }

/** The points game: any coin counts for whoever sinks it, and the queen still needs a cover. */
function pointsStroke(st, down, S, say) {
  const me = st.turn, coins = down.filter((p) => p.c !== 'q');
  const queen = down.find((p) => p.c === 'q'), covering = st.queen === 'cover';
  const others = () => st.pieces.some((p) => p.on && p.c !== 'q');

  if (S) {                                   // everything from this strike comes back, and it costs points
    for (const p of coins) toCentre(st, p);
    if (queen || covering) returnQueen(st);
    fine(st, me);
    say('pointsStriker', { back: coins.length + (queen || covering ? 1 : 0) });
    passOn(st);
    return st;
  }
  const won = coins.reduce((n, p) => n + VALUE[p.c], 0);
  st.scores[me] += won;
  if (won) say('points', { n: won });
  let keep = coins.length > 0;
  if (queen || covering) {
    if (coins.length || (queen && !others())) {            // the last coin on the board needs no cover
      st.queen = me; st.scores[me] += VALUE.q; keep = true;
      say('queenPoints', { n: VALUE.q });
    } else if (queen) { st.queen = 'cover'; keep = true; say('queenDown'); }
    else { returnQueen(st); keep = false; say('queenBack'); }
  }
  if (!st.pieces.some((p) => p.on)) return finishPoints(st);
  if (!keep) { passOn(st); if (!st.log.length) say('miss'); }
  return st;
}
function fine(st, side) { st.scores[side] = Math.max(0, st.scores[side] - FOUL); }

function finishPoints(st) {
  const best = Math.max(...st.scores), top = st.scores.flatMap((v, i) => (v === best ? [i] : []));
  const winner = top.length === 1 ? top[0] : null;
  st.end = { winner, points: best, why: 'points', by: st.turn };
  st.log.push({ t: 'boardEnd', by: st.turn });
  st.gameWinner = winner;
  st.phase = st.boardNo >= st.boards ? 'matchEnd' : 'boardEnd';
  return st;
}

const queenValue = (st, winner) => (
  st.queen === winner && st.scores[winner] <= 21 ? QUEEN_POINTS : 0);   // 52, 53, 54

/** Queue men the opponent must put back: those just returned, plus any due they can now pay
 *  (72, 78a, 79, 83). */
function collectDues(st, side, returned, near) {
  const c = colour(st, side);
  const men = [...returned];
  const spare = st.pieces.filter((p) => !p.on && p.c === c && !men.includes(p.id));
  while (st.due[side] > 0 && spare.length) {
    men.push(spare.pop().id);
    st.due[side] -= 1;
  }
  if (!men.length) return;
  if (!anyDueSpot(st.pieces)) {              // 79: no room yet, so it stays owed
    st.due[side] += men.length;
    return;
  }
  st.toPlace = men;
  st.placing = placerFor(st, side, near);
  st.phase = 'place';
  if (st.placing === null) placeAll(st, side);           // nobody left to do it
}
function placeAll(st, side) {
  while (st.toPlace.length) {
    const spot = anyDueSpot(st.pieces);
    if (!spot) { st.due[side] += st.toPlace.length; st.toPlace = []; break; }
    const id = st.toPlace.shift(), man = st.pieces.find((p) => p.id === id);
    man.on = true; man.x = spot.x; man.y = spot.y;
  }
  st.phase = 'play';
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
  const payer = other(sideOf(st, st.placing));
  if (st.toPlace.length && !anyDueSpot(st.pieces)) {
    st.due[payer] += st.toPlace.length;
    st.toPlace = [];
  }
  if (!st.toPlace.length) {
    st.phase = 'play';
    collectDues(st, other(payer), [], st.placing);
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
  const seat = st.turn, me = sideOf(st, seat);
  st.log = [{ t: 'timeout', by: seat }];
  if (st.biz) { passOn(st); return st; }
  if (st.queen === 'cover') { returnQueen(st); st.log.push({ t: 'queenBack', by: seat }); }
  passOn(st);
  if (!st.broken) st.tries = 0;
  else if (kindOf(st) === 'points') fine(st, me);
  else { st.due[me] += 1; collectDues(st, me, [], seat); }
  return st;
}

/** Business: buy, upgrade or take over a place before a strike. Null when it can't be done. */
export const deal = (prev, id) => (prev.biz && prev.phase === 'play' && Biz.PLACES[id] ? Biz.deal(clone(prev), id) : null);

/* ---------- four players: somebody goes, or comes back ---------- */

/** Play on without a seat. Their go passes on, with no penalty. */
export function leaveOut(prev, seat) {
  if (seatsOf(prev) !== 4 || prev.away[seat] || prev.away.filter((a) => !a).length < 2) return null;
  const st = clone(prev);
  st.seq += 1;
  st.away[seat] = true;
  st.log = [{ t: 'away', by: seat }];
  if (st.phase === 'place' && st.placing === seat) {
    const side = other(sideOf(st, seat));
    st.placing = placerFor(st, side, seat);
    if (st.placing === null) placeAll(st, side);
  }
  if (st.turn === seat && (st.phase === 'play' || st.phase === 'place')) {
    if (st.queen === 'cover') { returnQueen(st); st.log.push({ t: 'queenBack', by: seat }); }
    if (!st.broken) st.tries = 0;
    const from = st.turn;
    comesTo(st, st.slot);
    if (st.biz) Biz.turnBegins(st, from, 4);
  }
  return st;
}
/** They're back: they play again from the next time their seat comes round. */
export function comeBack(prev, seat) {
  if (!prev.away?.[seat]) return null;
  const st = clone(prev);
  st.seq += 1;
  st.away[seat] = false;
  st.log = [{ t: 'back', by: seat }];
  return st;
}

/** 142: no legal spot for the striker, so the board is played again. */
export function replayBoard(prev) {
  const st = clone(prev);
  st.seq += 1;
  if (isSolo(st)) {                           // what is won already stands, so the go passes instead
    st.log = [{ t: 'noRoom', by: st.turn }];
    passOn(st);
    return st;
  }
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
  const winner = other(sideOf(st, seat));               // a points game only offers this to two
  st.end = { winner, points: 0, why: 'concede' };
  closeGame(st, winner);
  if (isSolo(st)) st.phase = 'matchEnd';
  return st;
}

function finish(st, winner, points, why, bonus = 0) {
  const by = st.turn;
  points = Math.min(points, 12);                         // 55
  if (kindOf(st) === 'race') points = left(st, other(winner));
  else st.scores[winner] += points;
  st.toPlace = [];
  st.due = [0, 0];                                       // 55: open dues lapse
  st.end = { winner, points, why, by, bonus };
  st.log.push({ t: 'boardEnd', by });
  st.phase = 'boardEnd';
  const [a, b] = st.scores;
  if (st.short || kindOf(st) === 'race' || st.scores[winner] >= GAME_POINTS) closeGame(st, winner);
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
    const breaker = st.boardNo > BOARDS ? toss : (st.breaker + 1) % seatsOf(st);   // 49, 56
    return startBoard(st, breaker);
  }
  if (st.phase === 'gameEnd' || st.phase === 'matchEnd') {
    const fresh = st.phase === 'matchEnd';
    st.seq += 1;
    if (fresh) { st.games = st.games.map(() => 0); st.gameNo = 1; } else st.gameNo += 1;
    st.scores = st.scores.map(() => 0);
    st.boardNo = 1;
    st.firstOfGame = (st.firstOfGame + 1) % seatsOf(st);                    // 49
    const rounds = st.biz?.rounds, seed = st.biz?.seed;
    delete st.biz;                           // nobody is out of the next game
    startBoard(st, st.firstOfGame);
    if (rounds) openBusiness(st, rounds, seed);
    return st;
  }
  return null;
}
