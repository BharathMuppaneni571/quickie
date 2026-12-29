// The rules of Snakes and Ladders. A game is plain data, so the same steps give the same game on every phone.

export const LAST = 132;
export const LADDERS = [[16, 28], [19, 40], [30, 58], [41, 62], [52, 73], [63, 83], [65, 105], [74, 97], [79, 101], [87, 114]];
export const SNAKES = [[26, 3], [47, 25], [55, 12], [61, 38], [75, 10], [110, 88], [106, 1], [117, 95], [121, 99]];
export const LEADS = new Map([...LADDERS, ...SNAKES]);
/** `enter` is the number that lets a piece on to the board, '1' to '6'. '0', or none in a game saved before there was a choice, starts everyone straight away. */
export const validOpts = (o) => !!o && (o.finish === 'exact' || o.finish === 'any') && (o.enter === undefined || (typeof o.enter === 'string' && /^[0-6]$/.test(o.enter)));

export function newGame({ n, seats, opts, first }) {
  const order = [...seats].sort((a, b) => a - b), at = [0, 1, 2, 3].map((s) => (order.includes(s) ? 0 : null));
  return { n, seats: order, at, exact: opts.finish === 'exact', enter: Number(opts.enter ?? 0), turn: order.includes(first) ? first : order[0], phase: 'roll', die: 0, result: null, seq: 0, ev: null };
}
const after = (g) => ({ ...g, turn: g.seats[(g.seats.indexOf(g.turn) + 1) % g.seats.length] });

/** Still off the board, until they throw the number that lets them in. */
export const waiting = (g, seat) => !!g.enter && g.at[seat] === 0;
/** Where a throw puts the piece down, before any ladder or snake. The number that lets it in puts it on 1. */
function landing(g, die) {
  const from = g.at[g.turn];
  if (waiting(g, g.turn)) return die === g.enter ? 1 : 0;
  return from + die <= LAST ? from + die : g.exact ? from : LAST;
}

/** A throw moves the piece at once: there is nothing to choose. */
export function roll(g, die) {
  if (g.phase !== 'roll') return g;
  const seat = g.turn, from = g.at[seat], foot = landing(g, die), to = LEADS.get(foot) ?? foot;
  const next = { ...g, die, at: g.at.with(seat, to), seq: g.seq + 1, ev: { k: 'roll', seat, die, from, foot, to } };
  if (to === LAST) return { ...next, phase: 'over', result: [seat, ...g.seats.filter((s) => s !== seat).sort((a, b) => next.at[b] - next.at[a])] };
  return die === 6 ? next : after(next);
}
export const choices = () => [], distinct = () => [], pick = () => null, move = (g) => g;

export function withdraw(g, seat) {
  if (g.phase === 'over' || !g.seats.includes(seat)) return g;
  const moved = g.turn === seat ? after(g) : g, seats = g.seats.filter((s) => s !== seat), next = { ...moved, seats, at: g.at.with(seat, null), seq: g.seq + 1, ev: { k: 'gone', seat } };
  return seats.length <= 1 ? { ...next, phase: 'over', turn: seats[0], result: seats } : next;
}
export function validGame(g) {
  const seats = (a) => Array.isArray(a) && a.length > 0 && a.length <= 4 && a.every((s) => Number.isInteger(s) && s >= 0 && s < 4);
  return !!g && Number.isInteger(g.n) && Number.isInteger(g.seq) && seats(g.seats) && g.seats.includes(g.turn) && (g.phase === 'roll' || g.phase === 'over') && Number.isInteger(g.die) && g.die >= 0 && g.die <= 6 && (g.enter === undefined || (Number.isInteger(g.enter) && g.enter >= 0 && g.enter <= 6))
    && Array.isArray(g.at) && g.at.length === 4 && g.at.every((v, s) => (v === null ? !g.seats.includes(s) : Number.isInteger(v) && v >= 0 && v <= LAST)) && g.seats.every((s) => g.at[s] !== null) && (g.result === null || seats(g.result));
}
