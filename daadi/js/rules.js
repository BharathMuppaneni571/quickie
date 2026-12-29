// The rules of Daadi (Navakankari, nine men's morris). A game is plain data, so the same steps give the same game on every phone.
//
// The board is three squares, one inside another, joined at the middles of their sides. Its 24 points are counted
// round each square from the far left corner, the outer square first: 0 to 7, 8 to 15, 16 to 23.
// A coin is at one of them, or in its owner's hand (HAND), or taken (TAKEN).

export const COINS = 9, HAND = -1, TAKEN = -2, QUIET = 60;
const ALL = Array.from({ length: 24 }, (_, i) => i), ring = (p) => Math.floor(p / 8), step = (p) => p % 8;
/** The points one step away from each. */
export const NEXT = ALL.map((p) => { const r = ring(p) * 8, i = step(p), out = [r + (i + 1) % 8, r + (i + 7) % 8]; if (i % 2) { if (p >= 8) out.push(p - 8); if (p < 16) out.push(p + 8); } return out; });
/** The sixteen lines of three. */
export const LINES = [...[0, 8, 16].flatMap((r) => [0, 2, 4, 6].map((i) => [r + i, r + i + 1, r + (i + 2) % 8])), ...[1, 3, 5, 7].map((i) => [i, i + 8, i + 16])];
const THROUGH = ALL.map((p) => LINES.filter((l) => l.includes(p)));

export const validOpts = (o) => !!o && ['step', 'jump'].includes(o.three) && ['easy', 'hard'].includes(o.level);

/** first: the seat that begins. Whoever has the turn has something `todo`: place a coin, slide one, or take one of the other's. */
export function newGame({ n, seats, opts, first }) {
  const order = [...seats].sort((a, b) => a - b).slice(0, 2), at = [0, 1, 2, 3].map((s) => (order.includes(s) ? Array(COINS).fill(HAND) : null));
  return { n, seats: order, at, lost: [[], [], [], []], jump: opts.three === 'jump', level: opts.level, turn: order.includes(first) ? first : order[0], phase: 'move', todo: 'place', made: [], quiet: 0, past: [], die: 0, result: null, draw: null, seq: 0, ev: null };
}

export const rival = (g, seat) => g.seats.find((s) => s !== seat);
/** Who is on each point: a list of 24 seats, null where it is free. */
export function points(g) { const on = Array(24).fill(null); for (const s of g.seats) for (const p of g.at[s]) if (p >= 0) on[p] = s; return on; }
const count = (g, seat, f) => g.at[seat].filter(f).length;
export const inHand = (g, seat) => count(g, seat, (p) => p === HAND), onBoard = (g, seat) => count(g, seat, (p) => p >= 0), left = (g, seat) => count(g, seat, (p) => p !== TAKEN);
/** The lines through this point that are all one player's. */
export const madeAt = (on, p) => (on[p] === null ? [] : THROUGH[p].filter((l) => l.every((q) => on[q] === on[p])));
/** May this player jump anywhere? */
export const jumps = (g, seat) => g.jump && inHand(g, seat) === 0 && onBoard(g, seat) === 3;

/** What can be done now, each as one number: a point to place on or take from, or from * 24 + to for a slide. */
export function choices(g) {
  if (g.phase !== 'move') return [];
  const on = points(g), free = ALL.filter((p) => on[p] === null);
  if (g.todo === 'place') return free;
  if (g.todo === 'take') { const his = ALL.filter((p) => on[p] === rival(g, g.turn)), loose = his.filter((p) => !madeAt(on, p).length); return loose.length ? loose : his; }      // a coin in a daadi is safe while there is another
  const far = jumps(g, g.turn); return ALL.filter((p) => on[p] === g.turn).flatMap((p) => (far ? free : NEXT[p].filter((q) => on[q] === null)).map((q) => p * 24 + q));
}
export const distinct = choices;
export const slideOf = (c) => [Math.floor(c / 24), c % 24];

/** How the game stands, to see when the same thing comes round again. */
const stamp = (g) => points(g).map((s) => (s === null ? '.' : g.seats.indexOf(s))).join('') + g.seats.indexOf(g.turn);
const over = (g, win, draw = null) => ({ ...g, phase: 'over', result: win === null ? [...g.seats] : [win, ...g.seats.filter((s) => s !== win)], draw });
/** The other player's turn, unless that ends the game. `still`: nothing was placed or taken. */
function pass(g, still) {
  const seat = rival(g, g.turn), me = g.turn; let next = { ...g, turn: seat, todo: inHand(g, seat) ? 'place' : 'slide', quiet: still ? g.quiet + 1 : 0, past: still ? g.past : [] };
  if (left(next, seat) < 3) return { ...over(next, me), turn: me };
  if (!choices(next).length) return { ...over(next, me), turn: me, stuck: true };
  if (next.todo === 'slide') { const s = stamp(next), seen = next.past.filter((x) => x === s).length; next = { ...next, past: [...next.past, s] }; if (seen >= 2) return over(next, null, 'again'); if (next.quiet >= QUIET) return over(next, null, 'quiet'); }
  return next;
}

export function move(g, c) {
  if (!choices(g).includes(c)) return g;
  const seat = g.turn, seq = g.seq + 1;
  if (g.todo === 'take') {
    const other = rival(g, seat), piece = g.at[other].indexOf(c), next = { ...g, seq, at: g.at.with(other, g.at[other].with(piece, TAKEN)), lost: g.lost.with(other, [...g.lost[other], piece]), made: [], ev: { k: 'take', seat, piece, from: c } };
    return pass(next, false);
  }
  const placing = g.todo === 'place', [from, to] = placing ? [HAND, c] : slideOf(c), piece = g.at[seat].lastIndexOf(from), at = g.at.with(seat, g.at[seat].with(piece, to));
  const next = { ...g, seq, at }, made = madeAt(points(next), to); next.made = made; next.ev = { k: placing ? 'place' : 'slide', seat, piece, from, to, made: made.length };
  return made.length ? { ...next, todo: 'take' } : pass(next, !placing);
}
/** There is no die in this game. */
export const roll = (g) => g;

/** Someone has gone for good, so the other one wins. */
export function withdraw(g, seat) {
  if (g.phase === 'over' || !g.seats.includes(seat)) return g; const other = rival(g, seat);
  return { ...g, seats: [other], at: g.at.with(seat, null), turn: other, phase: 'over', result: [other], made: [], seq: g.seq + 1, ev: { k: 'gone', seat } };
}

/* ---------- the computer ---------- */

const PAIRS = ALL.map((p) => THROUGH[p].map((l) => l.filter((q) => q !== p)));
const ROOMY = NEXT.map((n) => n.length);
/** Looks ahead, with me as 1 and the other as 2. Taking a coin is a step of its own by the same player. */
class Mind {
  constructor(on, hand, jump, until) { Object.assign(this, { on, hand, jump, until, nodes: 0, out: false, have: [0, 0, 0] }); for (const s of on) this.have[s]++; }
  mill(p, w) { const on = this.on; for (const [a, b] of PAIRS[p]) if (on[a] === w && on[b] === w) return true; return false; }
  list(w, take) {
    const on = this.on, out = [];
    if (take) { const loose = []; for (let p = 0; p < 24; p++) if (on[p] === 3 - w) { out.push(p); if (!this.mill(p, 3 - w)) loose.push(p); } return loose.length ? loose : out; }
    if (this.hand[w]) { for (let p = 0; p < 24; p++) if (!on[p]) out.push(p); return out; }
    const far = this.jump && this.have[w] === 3; for (let p = 0; p < 24; p++) if (on[p] === w) { if (far) { for (let q = 0; q < 24; q++) if (!on[q]) out.push(p * 24 + q); } else for (const q of NEXT[p]) if (!on[q]) out.push(p * 24 + q); }
    return out;
  }
  /** How good this is for w. */
  worth(w) {
    const on = this.on, o = 3 - w; let v = ((this.have[w] + this.hand[w]) - (this.have[o] + this.hand[o])) * 100;
    for (const [a, b, c] of LINES) { let m = 0, t = 0; for (const p of [a, b, c]) { if (on[p] === w) m++; else if (on[p]) t++; } if (m === 3) v += 14; else if (t === 3) v -= 14; else if (m === 2 && !t) v += 16; else if (t === 2 && !m) v -= 16; }
    for (let p = 0; p < 24; p++) if (on[p]) { let free = 0; for (const q of NEXT[p]) if (!on[q]) free++; const k = free * 3 + ROOMY[p]; v += on[p] === w ? k : -k; }
    return v;
  }
  /** Do c for w, look on, and take it back. */
  try(c, w, take, depth, a, b) {
    const { on, hand, have } = this, o = 3 - w; let v;
    if (take) {
      on[c] = 0; have[o]--; v = have[o] + hand[o] < 3 ? 10000 + depth : -this.look(o, false, depth - 1, -b, -a); on[c] = o; have[o]++; return v;
    }
    const placing = hand[w] > 0, from = placing ? -1 : Math.floor(c / 24), to = placing ? c : c % 24; if (placing) { hand[w]--; have[w]++; } else on[from] = 0; const made = this.mill(to, w); on[to] = w;
    v = made ? this.look(w, true, depth, a, b) : -this.look(o, false, depth - 1, -b, -a);
    on[to] = 0; if (placing) { hand[w]++; have[w]--; } else on[from] = w; return v;
  }
  look(w, take, depth, a, b) {
    if ((++this.nodes & 511) === 0 && performance.now() > this.until) this.out = true; if (this.out) return 0;
    if (depth <= 0 && !take) return this.worth(w);
    const l = this.list(w, take); if (!l.length) return -10000 - depth;
    if (!take && depth > 1) { const s = new Map(l.map((c) => { const to = this.hand[w] ? c : c % 24, from = this.hand[w] ? -1 : Math.floor(c / 24); if (from >= 0) this.on[from] = 0; const k = (this.mill(to, w) ? 8 : 0) + (this.mill(to, 3 - w) ? 5 : 0) + ROOMY[to]; if (from >= 0) this.on[from] = w; return [c, k]; })); l.sort((x, y) => s.get(y) - s.get(x)); }
    let best = -1e6; for (const c of l) { const v = this.try(c, w, take, depth, a, b); if (this.out) return 0; if (v > best) best = v; if (v > a) a = v; if (a >= b) break; }
    return best;
  }
}
/** What the computer does. The easy one looks a step ahead and is sometimes careless; the hard one thinks for `ms`. */
export function pick(g, ms = 260) {
  const can = choices(g); if (can.length < 2) return can[0];
  const seat = g.turn, other = rival(g, seat), easy = g.level === 'easy', until = performance.now() + ms, take = g.todo === 'take';
  const fresh = () => new Mind(Uint8Array.from(points(g), (s) => (s === seat ? 1 : s === other ? 2 : 0)), [0, inHand(g, seat), inHand(g, other)], g.jump, easy ? Infinity : until);
  const order = can.map((c) => [c, Math.random()]).sort((a, b) => a[1] - b[1]).map(([c]) => c), again = new Map(order.map((c) => { if (take || g.todo === 'place') return [c, 0]; const n = move(g, c); return [c, g.past.filter((x) => x === stamp(n)).length]; }));
  if (easy && !take && Math.random() < 0.16) return order[0];
  let best = order;
  for (let depth = 1; depth <= (easy ? 2 : 24); depth++) {
    const m = fresh(), scored = []; let top = -1e6;
    for (const c of best) { const v = m.try(c, 1, take, depth, easy ? -1e6 : top - 1, 1e6) - again.get(c) * 24 + (easy ? Math.random() * 30 : 0); if (m.out) break; scored.push([c, v]); top = Math.max(top, v + again.get(c) * 24); }
    if (m.out) { if (scored.length > 1) { scored.sort((a, b) => b[1] - a[1]); return scored[0][0]; } break; }
    scored.sort((a, b) => b[1] - a[1]); best = scored.map(([c]) => c); if (scored[0][1] > 9000 || scored[0][1] < -9000 && depth > 3) break;
  }
  return best[0];
}

/* ---------- what other phones send ---------- */

export function validGame(g) {
  const seat = (s) => Number.isInteger(s) && s >= 0 && s < 4, whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, pt = (p) => whole(p, 0, 23);
  if (!g || !whole(g.n, 0, 1e6) || !whole(g.seq, 0, 1e6) || !Array.isArray(g.seats) || g.seats.length < 1 || g.seats.length > 2 || !g.seats.every(seat) || new Set(g.seats).size !== g.seats.length || !g.seats.includes(g.turn)) return false;
  if (!['move', 'over'].includes(g.phase) || (g.phase === 'move' && g.seats.length !== 2) || !['place', 'slide', 'take'].includes(g.todo) || typeof g.jump !== 'boolean' || !['easy', 'hard'].includes(g.level) || g.die !== 0) return false;
  if (!Array.isArray(g.at) || g.at.length !== 4 || !g.at.every((a, s) => (a === null ? !g.seats.includes(s) : g.seats.includes(s) && Array.isArray(a) && a.length === COINS && a.every((p) => whole(p, TAKEN, 23))))) return false;
  const used = g.seats.flatMap((s) => g.at[s].filter((p) => p >= 0)); if (new Set(used).size !== used.length) return false;
  if (!Array.isArray(g.lost) || g.lost.length !== 4 || !g.lost.every((l, s) => Array.isArray(l) && l.length <= COINS && (!g.seats.includes(s) || (l.length === g.at[s].filter((p) => p === TAKEN).length && new Set(l).size === l.length && l.every((i) => whole(i, 0, COINS - 1) && g.at[s][i] === TAKEN))))) return false;
  if (!Array.isArray(g.made) || g.made.length > 2 || !g.made.every((l) => Array.isArray(l) && l.length === 3 && l.every(pt)) || !whole(g.quiet, 0, QUIET) || !Array.isArray(g.past) || g.past.length > QUIET + 1 || !g.past.every((x) => typeof x === 'string' && x.length === 25)) return false;
  if (!(g.draw === null || g.draw === 'again' || g.draw === 'quiet') || !(g.result === null ? g.phase === 'move' : Array.isArray(g.result) && g.result.length > 0 && g.result.every((s) => g.seats.includes(s)))) return false;
  const e = g.ev; return e === null || (!!e && seat(e.seat) && (e.k === 'gone' || (['place', 'slide', 'take'].includes(e.k) && whole(e.piece, 0, COINS - 1) && whole(e.from, HAND, 23) && (e.k === 'take' || pt(e.to)))));
}
