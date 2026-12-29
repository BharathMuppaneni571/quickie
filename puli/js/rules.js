// The rules of Puli Meka (Aadu Puli Aattam, tigers and goats). A game is plain data, so the same steps give the same game on every phone.
//
// The board has 23 points: 0 is the top, then three rows of six, each counted from the left (1 to 6, 7 to 12, 13 to 18),
// then a foot of four (19 to 22). Four lines come down from the top through the middle four of each row to the foot.
// An animal is at one of the points; a goat may also be waiting outside (HAND) or eaten (EATEN).

export const POINTS = 23, GOATS = 15, TIGERS = 3, HAND = -1, EATEN = -2, QUIET = 60, DENS = [0, 3, 4];
const ALL = Array.from({ length: POINTS }, (_, i) => i), row = (r) => ALL.slice(1 + r * 6, r < 3 ? 7 + r * 6 : 23);
export const LINES = [...[0, 1, 2, 3].map((k) => [0, 2 + k, 8 + k, 14 + k, 19 + k]), row(0), row(1), row(2), row(3), [1, 7, 13], [6, 12, 18]];
/** The points one step away from each. */
export const NEXT = ALL.map((p) => [...new Set(LINES.flatMap((l) => { const i = l.indexOf(p); return i < 0 ? [] : [l[i - 1], l[i + 1]].filter((q) => q !== undefined); }))]);
/** Where a tiger can leap from each: [over, to], straight along a line. */
export const LEAPS = ALL.map((p) => LINES.flatMap((l) => { const i = l.indexOf(p); return i < 0 ? [] : [[l[i - 1], l[i - 2]], [l[i + 1], l[i + 2]]].filter(([, to]) => to !== undefined); }));

export const NEEDS = [5, 7, 10, 15];
export const validOpts = (o) => !!o && ['goats', 'tigers'].includes(o.side) && NEEDS.map(String).includes(String(o.need)) && ['easy', 'hard'].includes(o.level);

/** opts.side is what the first seat plays. Goats always begin. Whoever has the turn has something `todo`: place a goat, move one, or hunt. */
export function newGame({ n, seats, opts }) {
  const order = [...seats].sort((a, b) => a - b).slice(0, 2), tiger = opts.side === 'tigers' ? order[0] : order[1], goat = order.find((s) => s !== tiger);
  return { n, seats: order, tiger, need: Number(opts.need), at: [0, 1, 2, 3].map((s) => (s === tiger ? [...DENS] : s === goat ? Array(GOATS).fill(HAND) : null)), eaten: [], level: opts.level, turn: goat, phase: 'move', todo: 'place', quiet: 0, past: [], draw: null, result: null, die: 0, seq: 0, ev: null };
}

export const rival = (g, seat) => g.seats.find((s) => s !== seat);
export const goatOf = (g) => g.seats.find((s) => s !== g.tiger);
/** Who is on each point: a list of seats, null where it is free. */
export function points(g) { const on = Array(POINTS).fill(null); for (const s of g.seats) for (const p of g.at[s]) if (p >= 0) on[p] = s; return on; }
export const inHand = (g) => g.at[goatOf(g)]?.filter((p) => p === HAND).length ?? 0;
/** Everywhere this animal can go: a goat one step, a tiger one step or over a goat. */
export function reach(g, p, on = points(g)) {
  const out = NEXT[p].filter((q) => on[q] === null); if (on[p] !== g.tiger) return out;
  return [...out, ...LEAPS[p].filter(([over, to]) => on[to] === null && on[over] !== null && on[over] !== g.tiger).map(([, to]) => to)];
}
/** Tigers with nowhere to go. */
export const shut = (g) => { const on = points(g); return (g.at[g.tiger] ?? []).filter((p) => !reach(g, p, on).length); };

/** What can be done now, each as one number: a point to place on, or from * 23 + to for a move. */
export function choices(g) {
  if (g.phase !== 'move') return []; const on = points(g); if (g.todo === 'place') return ALL.filter((p) => on[p] === null);
  return g.at[g.turn].filter((p) => p >= 0).sort((a, b) => a - b).flatMap((p) => reach(g, p, on).map((q) => p * POINTS + q));
}
export const distinct = choices;
export const moveOf = (c) => [Math.floor(c / POINTS), c % POINTS];
/** The point leapt over on the way from one to the other, or null for a step. */
export const overOf = (from, to) => (NEXT[from].includes(to) ? null : LEAPS[from].find(([, q]) => q === to)?.[0] ?? null);

/** How the game stands, to see when the same thing comes round again. */
const stamp = (g) => points(g).map((s) => (s === null ? '.' : s === g.tiger ? 'T' : 'g')).join('') + (g.turn === g.tiger ? 'T' : 'g');
const over = (g, win, draw = null) => ({ ...g, phase: 'over', result: win === null ? [...g.seats] : [win, ...g.seats.filter((s) => s !== win)], draw });
const todoOf = (g, seat) => (seat === g.tiger ? 'hunt' : inHand(g) ? 'place' : 'move');
/** The other player's turn, unless that ends the game. `still`: nothing was placed or eaten. */
function pass(g, still) {
  const goat = goatOf(g), seat = rival(g, g.turn); let next = { ...g, turn: seat, todo: todoOf(g, seat), quiet: still ? g.quiet + 1 : 0, past: still ? g.past : [] };
  if (g.eaten.length >= g.need) return { ...over(next, g.tiger), turn: g.turn };
  if (seat === g.tiger && !choices(next).length) return { ...over(next, goat), turn: g.turn };
  if (seat === goat && !choices(next).length) next = { ...next, turn: g.tiger, todo: 'hunt' };          // hemmed-in goats wait
  if (next.todo !== 'place' && !inHand(next)) { const s = stamp(next), seen = next.past.filter((x) => x === s).length; next = { ...next, past: [...next.past, s] }; if (seen >= 2) return over(next, null, 'again'); if (next.quiet >= QUIET) return over(next, null, 'quiet'); }
  return next;
}

export function move(g, c) {
  if (!choices(g).includes(c)) return g;
  const seat = g.turn, seq = g.seq + 1, placing = g.todo === 'place', [from, to] = placing ? [HAND, c] : moveOf(c), piece = g.at[seat].lastIndexOf(from), hop = g.todo === 'hunt' ? overOf(from, to) : null;
  let at = g.at.with(seat, g.at[seat].with(piece, to)), eaten = g.eaten, meal = null;
  if (hop !== null) { const goat = goatOf(g); meal = g.at[goat].indexOf(hop); at = at.with(goat, at[goat].with(meal, EATEN)); eaten = [...eaten, meal]; }
  return pass({ ...g, seq, at, eaten, ev: { k: placing ? 'place' : meal === null ? 'step' : 'eat', seat, piece, from, to, meal } }, !placing && meal === null);
}
/** There is no die in this game. */
export const roll = (g) => g;

/** Someone has gone for good, so the other one wins. */
export function withdraw(g, seat) {
  if (g.phase === 'over' || !g.seats.includes(seat)) return g; const other = rival(g, seat);
  return { ...g, seats: [other], at: g.at.with(seat, null), turn: other, phase: 'over', result: [other], seq: g.seq + 1, ev: { k: 'gone', seat } };
}

/* ---------- the computer ---------- */

/** Points no tiger can leap over. */
const SAFE = ALL.map((p) => !LEAPS.some((l) => l.some(([over]) => over === p)));
/** Looks ahead. 1 is a goat, 2 a tiger. */
class Mind {
  constructor(on, hand, eaten, need, until) { Object.assign(this, { on, hand, eaten, need, until, nodes: 0, out: false, seen: new Uint8Array(POINTS), line: new Uint8Array(POINTS * 2) }); }
  list(w) {
    const { on } = this, out = []; if (w === 1 && this.hand) { for (let p = 0; p < POINTS; p++) if (!on[p]) out.push(p); return out; }
    if (w === 2) for (let p = 0; p < POINTS; p++) if (on[p] === 2) for (const [o, to] of LEAPS[p]) if (on[o] === 1 && !on[to]) out.push(p * POINTS + to);
    for (let p = 0; p < POINTS; p++) if (on[p] === w) for (const q of NEXT[p]) if (!on[q]) out.push(p * POINTS + q);
    return out;
  }
  hungry() { const { on } = this; for (let p = 0; p < POINTS; p++) if (on[p] === 2) for (const [o, to] of LEAPS[p]) if (on[o] === 1 && !on[to]) return true; return false; }
  /** How much ground the tigers can still get to: the goats win by leaving them none. */
  room() { const { on, seen, line } = this; let n = 0, top = 0; seen.fill(0); for (let p = 0; p < POINTS; p++) if (on[p] === 2) line[top++] = p; while (top) for (const q of NEXT[line[--top]]) if (!on[q] && !seen[q]) { seen[q] = 1; n++; line[top++] = q; } return n; }
  /** How good this is for the goats. */
  worth() {
    const { on } = this; let v = -this.eaten * (150 + 260 / this.need) - Math.max(0, this.eaten - this.need + 2) * 90, meals = 0;
    for (let p = 0; p < POINTS; p++) {
      if (on[p] === 1) { v += SAFE[p] ? 5 : 0; let by = 0; for (const q of NEXT[p]) if (on[q] === 1) by++; v += by * 1.5; }
      else if (on[p] === 2) { let k = 0; for (const q of NEXT[p]) if (!on[q]) k++; let m = 0; for (const [o, to] of LEAPS[p]) if (on[o] === 1 && !on[to]) m++; meals += m; if (!k && !m) v += 95; else if (k + m === 1) v += 28; v -= Math.min(k, 3) * 7; }
    }
    return v - meals * 30 - this.room() * 9;
  }
  try(c, w, depth, a, b) {
    const { on } = this, placing = w === 1 && this.hand > 0, from = placing ? -1 : Math.floor(c / POINTS), to = placing ? c : c % POINTS, hop = w === 2 ? overOf(from, to) : null; let v;
    if (placing) this.hand--; else on[from] = 0; on[to] = w; if (hop !== null) { on[hop] = 0; this.eaten++; }
    v = this.eaten >= this.need ? 10000 + depth : -this.look(3 - w, depth - 1, -b, -a);
    if (hop !== null) { on[hop] = 1; this.eaten--; } on[to] = 0; if (placing) this.hand++; else on[from] = w; return v;
  }
  look(w, depth, a, b) {
    if ((++this.nodes & 511) === 0 && performance.now() > this.until) this.out = true; if (this.out) return 0;
    if (depth <= 0 && !(w === 2 && depth > -4 && this.hungry())) return w === 1 ? this.worth() : -this.worth();
    const l = this.list(w); if (!l.length) return w === 2 ? -10000 - depth : -this.look(2, depth - 1, -b, -a);
    let best = -1e6; for (const c of l) { const v = this.try(c, w, depth, a, b); if (this.out) return 0; if (v > best) best = v; if (v > a) a = v; if (a >= b) break; }
    return best;
  }
}
/** What the computer does. The easy one looks a step ahead and is sometimes careless; the hard one thinks for `ms`. */
export function pick(g, ms = 260) {
  const can = choices(g); if (can.length < 2) return can[0];
  const w = g.turn === g.tiger ? 2 : 1, bored = w === 1 ? 110 : 45, easy = g.level === 'easy', until = performance.now() + ms, fresh = () => new Mind(Uint8Array.from(points(g), (s) => (s === null ? 0 : s === g.tiger ? 2 : 1)), inHand(g), g.eaten.length, g.need, easy ? Infinity : until);
  const order = can.map((c) => [c, Math.random()]).sort((a, b) => a[1] - b[1]).map(([c]) => c), again = new Map(order.map((c) => [c, g.todo === 'place' ? 0 : g.past.filter((x) => x === stamp(move(g, c))).length]));
  if (easy && Math.random() < 0.14) return order[0];
  let best = order;
  for (let depth = 1; depth <= (easy ? 2 : 24); depth++) {
    const m = fresh(), scored = []; let top = -1e6;
    for (const c of best) { const v = m.try(c, w, depth, easy ? -1e6 : top - 1, 1e6) - again.get(c) * bored + (easy ? Math.random() * 34 : 0); if (m.out) break; scored.push([c, v]); top = Math.max(top, v + again.get(c) * bored); }
    if (m.out) { if (scored.length > 1) { scored.sort((a, b) => b[1] - a[1]); return scored[0][0]; } break; }
    scored.sort((a, b) => b[1] - a[1]); best = scored.map(([c]) => c); if (scored[0][1] > 9000 || (scored[0][1] < -9000 && depth > 3)) break;
  }
  return best[0];
}

/* ---------- what other phones send ---------- */

export function validGame(g) {
  const whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, seat = (s) => whole(s, 0, 3), pt = (p) => whole(p, 0, POINTS - 1);
  if (!g || !whole(g.n, 0, 1e6) || !whole(g.seq, 0, 1e6) || !Array.isArray(g.seats) || g.seats.length < 1 || g.seats.length > 2 || !g.seats.every(seat) || new Set(g.seats).size !== g.seats.length || !g.seats.includes(g.turn)) return false;
  if (!['move', 'over'].includes(g.phase) || !seat(g.tiger) || (g.phase === 'move' && (g.seats.length !== 2 || !g.seats.includes(g.tiger))) || !['place', 'move', 'hunt'].includes(g.todo) || !NEEDS.includes(g.need) || !['easy', 'hard'].includes(g.level) || g.die !== 0) return false;
  if (!Array.isArray(g.at) || g.at.length !== 4 || !g.at.every((a, s) => (a === null ? !g.seats.includes(s) : g.seats.includes(s) && Array.isArray(a) && a.length === (s === g.tiger ? TIGERS : GOATS) && a.every((p) => whole(p, s === g.tiger ? 0 : EATEN, POINTS - 1))))) return false;
  const used = g.seats.flatMap((s) => g.at[s].filter((p) => p >= 0)); if (new Set(used).size !== used.length) return false;
  if (!Array.isArray(g.eaten) || g.eaten.length > GOATS || new Set(g.eaten).size !== g.eaten.length || !g.eaten.every((i) => whole(i, 0, GOATS - 1))) return false;
  const goat = goatOf(g); if (goat !== undefined && (g.eaten.length !== g.at[goat].filter((p) => p === EATEN).length || !g.eaten.every((i) => g.at[goat][i] === EATEN))) return false;
  if (g.phase === 'move' && g.todo !== todoOf(g, g.turn)) return false;
  if (!whole(g.quiet, 0, QUIET) || !Array.isArray(g.past) || g.past.length > QUIET + 1 || !g.past.every((x) => typeof x === 'string' && x.length === POINTS + 1)) return false;
  if (!(g.draw === null || g.draw === 'again' || g.draw === 'quiet') || !(g.result === null ? g.phase === 'move' : Array.isArray(g.result) && g.result.length > 0 && g.result.every((s) => g.seats.includes(s)))) return false;
  const e = g.ev; return e === null || (!!e && seat(e.seat) && (e.k === 'gone' || (['place', 'step', 'eat'].includes(e.k) && whole(e.piece, 0, GOATS - 1) && whole(e.from, HAND, POINTS - 1) && pt(e.to) && (e.k === 'eat' ? whole(e.meal, 0, GOATS - 1) : e.meal === null))));
}
