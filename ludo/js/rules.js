// The rules of Ludo. A game is plain data, so the same steps give the same game on every phone.
//
// A piece's place is how far it has gone: -1 waiting in the yard, 0 its own start, up to 50 round
// the track, 51 to 55 in its own colour, 56 home.

export const HOME = 56, ROUND = 52;
/** Which corner each seat plays from (0 red, 1 green, 2 yellow, 3 blue, clockwise), so that two players sit opposite. */
export const CORNER = [0, 2, 1, 3];
/** Starts and stars, counted round the track from red's start. */
export const SAFE = [0, 8, 13, 21, 26, 34, 39, 47];
export const LENGTHS = { full: 4, quick: 2 };

export const square = (seat, at) => (at >= 0 && at <= 50 ? (CORNER[seat] * 13 + at) % ROUND : null);
export const validOpts = (o) => !!o && Object.hasOwn(LENGTHS, o.pieces);

/** first: the seat that throws first. The quick game has two pieces each, one of them already out. */
export function newGame({ n, seats, opts, first }) {
  const order = [...seats].sort((a, b) => CORNER[a] - CORNER[b]), count = LENGTHS[opts.pieces];
  const at = [null, null, null, null]; for (const s of order) at[s] = Array.from({ length: count }, (_, i) => (count === 2 && i === 0 ? 0 : -1));
  return { n, seats: order, at, turn: order.includes(first) ? first : order[0], phase: 'roll', die: 0, sixes: 0, done: [], result: null, seq: 0, ev: null };
}

/** The pieces that can use this throw. */
export function choices(g) {
  if (g.phase !== 'move') return [];
  return g.at[g.turn].flatMap((at, i) => ((at < 0 ? g.die === 6 : at < HOME && at + g.die <= HOME) ? [i] : []));
}
export const landing = (at, die) => (at < 0 ? 0 : at + die);

/** Whoever would be sent back from a square: single pieces only, and never from a safe one. */
export function caught(g, seat, at) {
  const sq = square(seat, at); if (sq === null || SAFE.includes(sq)) return [];
  return g.seats.filter((s) => s !== seat).flatMap((s) => { const there = g.at[s].flatMap((a, i) => (square(s, a) === sq ? [i] : [])); return there.length === 1 ? [[s, there[0]]] : []; });
}

function pass(g) {
  let i = g.seats.indexOf(g.turn); do i = (i + 1) % g.seats.length; while (g.done.includes(g.seats[i]));
  return { ...g, turn: g.seats[i], phase: 'roll', sixes: 0 };
}

export function roll(g, die) {
  if (g.phase !== 'roll') return g;
  const sixes = die === 6 ? g.sixes + 1 : 0, next = { ...g, die, sixes, phase: 'move', seq: g.seq + 1, ev: { k: 'roll', seat: g.turn, die } };
  if (sixes === 3) return { ...pass(next), ev: { ...next.ev, lost: 'sixes' } };
  if (!choices(next).length) return { ...(die === 6 ? { ...next, phase: 'roll' } : pass(next)), ev: { ...next.ev, lost: 'stuck' } };
  return next;
}

export function move(g, piece) {
  if (!choices(g).includes(piece)) return g;
  const seat = g.turn, from = g.at[seat][piece], to = landing(from, g.die), out = caught(g, seat, to);
  const at = g.at.map((a, s) => a && a.map((v, i) => (s === seat && i === piece ? to : out.some(([q, j]) => q === s && j === i) ? -1 : v)));
  let next = { ...g, at, seq: g.seq + 1, ev: { k: 'move', seat, piece, from, to, out } };
  const finished = at[seat].every((v) => v === HOME);
  if (finished) {
    const done = [...g.done, seat], left = g.seats.filter((s) => !done.includes(s)); next = { ...next, done };
    if (left.length <= 1) return { ...next, phase: 'over', result: [...done, ...left] };
    return pass(next);
  }
  // A six, a capture or a piece brought home earns another throw.
  return g.die === 6 || out.length || to === HOME ? { ...next, phase: 'roll' } : pass(next);
}

/** Someone has gone for good: their pieces leave the board. */
export function withdraw(g, seat) {
  if (g.phase === 'over' || !g.seats.includes(seat) || g.done.includes(seat)) return g;
  const seats = g.seats.filter((s) => s !== seat), left = seats.filter((s) => !g.done.includes(s)), moved = g.turn === seat ? pass(g) : g;
  const next = { ...moved, seats, at: g.at.with(seat, null), seq: g.seq + 1, ev: { k: 'gone', seat } };
  return left.length <= 1 ? { ...next, phase: 'over', turn: left[0] ?? seats[0], result: [...g.done, ...left] } : next;
}

/** A sensible move for the computer. */
export function pick(g) {
  const seat = g.turn, near = (at) => { const sq = square(seat, at); if (sq === null || SAFE.includes(sq)) return 0; let n = 0; for (const s of g.seats) if (s !== seat) for (const a of g.at[s]) { const q = square(s, a); if (q !== null && ((sq - q + ROUND) % ROUND) <= 6) n++; } return n; };
  const worth = (i) => { const from = g.at[seat][i], to = landing(from, g.die), hit = caught(g, seat, to); return hit.reduce((v, [s, j]) => v + 60 + g.at[s][j], 0) + (to === HOME ? 55 : 0) + (from < 0 ? 40 : 0) + (to > 50 && from <= 50 ? 30 : 0) + (near(from) - near(to)) * 22 + (SAFE.includes(square(seat, to)) ? 14 : 0) - (SAFE.includes(square(seat, from)) ? 8 : 0) + to * 0.2; };
  return choices(g).sort((a, b) => worth(b) - worth(a))[0];
}
/** One piece per different outcome, so that a throw with only one real choice plays itself. */
export const distinct = (g) => { const seen = new Set(); return choices(g).filter((i) => { const v = g.at[g.turn][i]; return !seen.has(v) && seen.add(v); }); };

export function validGame(g) {
  const seat = (s) => Number.isInteger(s) && s >= 0 && s < 4, seats = (a) => Array.isArray(a) && a.length <= 4 && a.every(seat);
  return !!g && Number.isInteger(g.n) && Number.isInteger(g.seq) && seats(g.seats) && g.seats.length > 0 && seat(g.turn) && g.seats.includes(g.turn) && ['roll', 'move', 'over'].includes(g.phase) && Number.isInteger(g.die) && g.die >= 0 && g.die <= 6
    && Array.isArray(g.at) && g.at.length === 4 && g.at.every((a, s) => (a === null ? !g.seats.includes(s) : Array.isArray(a) && a.length <= 4 && a.every((v) => Number.isInteger(v) && v >= -1 && v <= HOME))) && g.seats.every((s) => g.at[s]) && seats(g.done) && (g.result === null || seats(g.result));
}
