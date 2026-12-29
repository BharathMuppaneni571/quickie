// The Business game: the board's own marks are for sale. Everyone strikes any coin, as in Points, but a coin
// that ends on somebody else's place is theirs. All of it is a pure state machine, like rules.js, which calls it.
//
// Money lives in st.biz. Nothing here is random on its own: the market follows a seed that travels with the game.

import { BASE_CIRCLE_X, BASE_Y, openingPieces } from './board.js';

export const START = 1000, RACK_AT = 3, FINE = 100, RAID = 150, RAIDS_TO_BUY = 3, TOP = 3, LOCK = 2, SECTOR_BONUS = 1.5;
export const COIN = { b: 50, w: 100, q: 300 };
export const SECTORS = [
  { name: 'Retail', at: [-1, -1], tint: '#e8475b' }, { name: 'Tech', at: [1, -1], tint: '#2f86ee' },
  { name: 'Real Estate', at: [-1, 1], tint: '#2fae66' }, { name: 'Manufacturing', at: [1, 1], tint: '#9a5be0' },
];
/** What each kind of place costs, and what it brings in each round at its first level. */
const KIND = { hole: { price: 300, pays: 36 }, arrow: { price: 180, pays: 22 }, circle: { price: 100, pays: 12 }, centre: { price: 700, pays: 70 } };
const NAMES = [
  ['Supermarket', 'Café street', 'Bakery', 'Book shop'], ['Data centre', 'App studio', 'Phone lab', 'Game studio'],
  ['Sky tower', 'Lake villas', 'Guest house', 'Flats'], ['Steel plant', 'Textile mill', 'Toy works', 'Cycle works'],
];
const HOLE = 34.775, ARROW = [12, 29.5];
/** Seventeen places: in each corner a hole, an arrow and two circles, and the centre. */
export const PLACES = [
  ...SECTORS.flatMap(({ at: [sx, sy] }, s) => [
    { kind: 'hole', x: sx * HOLE, y: sy * HOLE }, { kind: 'arrow', x: sx * 20.75, y: sy * 20.75 },
    { kind: 'circle', x: sx * BASE_CIRCLE_X, y: sy * BASE_Y }, { kind: 'circle', x: sx * BASE_Y, y: sy * BASE_CIRCLE_X },
  ].map((p, i) => ({ ...p, sector: s, name: NAMES[s][i], ...KIND[p.kind] }))),
  { kind: 'centre', x: 0, y: 0, sector: null, name: 'Stock exchange', ...KIND.centre },
].map((p, id) => ({ ...p, id }));
export const CENTRE = 16, CENTRE_REACH = 4;
/** The hole in pocket `k`: the board numbers its pockets the way the sectors are numbered. */
export const holeAt = (k) => PLACES[k * 4];

/** The place a coin lies on, or null. A finger gets more room (`near`). */
export function placeAt(x, y, near = 0) {
  if (Math.hypot(x, y) <= CENTRE_REACH + near) return PLACES[CENTRE];
  const s = (x > 0 ? 1 : 0) + (y > 0 ? 2 : 0), ax = Math.abs(x), ay = Math.abs(y), mine = PLACES.slice(s * 4, s * 4 + 4);
  if (Math.hypot(ax - HOLE, ay - HOLE) <= (near ? 4.5 : 2.2)) return mine[0];
  for (const c of [mine[2], mine[3]]) if (Math.hypot(x - c.x, y - c.y) <= 2.1 + near * 0.35) return c;
  const along = (ax + ay) / 2, off = Math.abs(ax - ay) / Math.SQRT2;
  return along >= ARROW[0] && along <= ARROW[1] && off <= 1.55 + near ? mine[1] : null;
}

/* ---------- money ---------- */

const round5 = (n) => Math.round(n / 5) * 5;
/** What a place has cost to bring to a level, and what the next one costs. */
export const upgradeCost = (id, level) => (level >= TOP ? null : round5(PLACES[id].price * (level === 1 ? 0.8 : 1.2)));
const putIn = (id, level) => PLACES[id].price + (level > 1 ? upgradeCost(id, 1) : 0) + (level > 2 ? upgradeCost(id, 2) : 0);
/** What it is worth today. */
export const valueOf = (st, id) => round5(putIn(id, st.biz.places[id].l) * st.biz.market / 100);
export const takeoverCost = (st, id) => valueOf(st, id) * 2;
/** The bonus on coins in a hole of your own. */
export const timesOf = (level) => [1, 2, 2.5, 3][level];
export const ownsSector = (st, s, seat) => PLACES.every((p) => p.sector !== s || st.biz.places[p.id].o === seat);
/** What a place pays its owner each round: more with each level, and half as much again when the whole sector is theirs. */
export function paysOf(st, id, level = st.biz.places[id].l, whole = null) {
  const p = PLACES[id], o = st.biz.places[id].o, all = whole ?? (p.sector !== null && o !== null && ownsSector(st, p.sector, o));
  return round5(p.pays * level * (all ? SECTOR_BONUS : 1) * st.biz.market / 100);
}
export const owned = (st, seat) => PLACES.filter((p) => st.biz.places[p.id].o === seat);
export const incomeOf = (st, seat) => owned(st, seat).reduce((n, p) => n + paysOf(st, p.id), 0);
export const worthOf = (st, seat) => st.biz.cash[seat] + owned(st, seat).reduce((n, p) => n + valueOf(st, p.id), 0);
/** What upgrades do for a player's strike: a longer aiming line from arrows, a surer striker from circles. */
export function helpOf(st, seat) {
  let sight = 0, grip = 0;
  for (const p of owned(st, seat)) { const up = st.biz.places[p.id].l - 1; if (p.kind === 'arrow') sight += up; if (p.kind === 'circle') grip += up; if (p.kind === 'centre') { sight += up; grip += up; } }
  return { sight: Math.min(4, sight), grip: Math.min(4, grip) };
}
const keepScores = (st) => { st.scores = st.scores.map((_, s) => worthOf(st, s)); };

export function open(n, { rounds = 12, seed = 1, first = 0 } = {}) {
  return {
    cash: Array(n).fill(START), places: PLACES.map(() => ({ o: null, l: 1, k: 0 })), round: 1, rounds, market: 100, seed: seed >>> 0, first,
    marks: Array.from({ length: n }, () => Array(n).fill(0)), dealt: false, raided: false, out: Array(n).fill(false), news: [],
  };
}
const tell = (st, e) => { st.log.push(e); st.biz.news = [...st.biz.news, e].slice(-8); };
const pay = (st, seat, n) => { st.biz.cash[seat] = Math.max(0, st.biz.cash[seat] + n); };

/** What this player could do with a place now: {what, price, why}. `why` says what stands in the way. */
export function offer(st, seat, id) {
  const b = st.biz, p = b.places[id], what = p.o === null ? 'buy' : p.o === seat ? 'upgrade' : 'takeover';
  const price = what === 'buy' ? PLACES[id].price : what === 'upgrade' ? upgradeCost(id, p.l) : takeoverCost(st, id);
  const why = price === null ? 'top' : what === 'takeover' && p.k > b.round ? 'locked' : st.phase !== 'play' || st.turn !== seat ? 'turn' : b.dealt ? 'dealt' : b.cash[seat] < price ? 'cash' : null;
  return { what, price, why };
}

/** Buy, upgrade or take over a place: one deal before each strike. */
export function deal(st, id) {
  const seat = st.turn, o = offer(st, seat, id), b = st.biz, p = b.places[id];
  if (o.why || b.out[seat]) return null;
  st.seq += 1; st.log = [];
  pay(st, seat, -o.price); b.dealt = true;
  const was = p.o;
  if (o.what === 'upgrade') {
    p.l += 1;
    const cleared = PLACES[id].kind === 'hole' && b.marks.some((row) => row[seat] > 0);
    if (cleared) for (const row of b.marks) row[seat] = 0;                       // a stronger hole forgets old raids
    tell(st, { t: 'upgrade', by: seat, p: id, n: o.price, l: p.l, cleared });
  } else {
    if (o.what === 'takeover') { pay(st, was, o.price); p.k = b.round + LOCK; }
    p.o = seat; tell(st, { t: o.what, by: seat, p: id, n: o.price, ...(was === null ? {} : { to: was }) });
  }
  keepScores(st);
  if (PLACES.every((q) => b.places[q.id].o === seat)) return finish(st, seat, 'monopoly');
  return st;
}

/* ---------- a strike ---------- */

/** `res` is what physics.strokeResult returns, `before` the coins as they lay. */
export function stroke(st, before, res, { toCentre, passOn }) {
  const b = st.biz, me = st.turn, at = (id) => st.pieces.find((p) => p.id === id);
  const S = res.striker, hole = S ? b.places[holeAt(res.holes.s).id] : null, rival = hole && hole.o !== null && hole.o !== me ? hole.o : null;
  const raid = rival !== null && res.touched && !b.raided, foul = S && (rival === null || !res.touched);
  let keep = false;
  st.broken = st.broken || res.touched;

  if (foul) {
    for (const id of res.men) toCentre(st, at(id));
    pay(st, me, -FINE); tell(st, { t: 'foul', by: me, n: FINE, back: res.men.length });
  } else {
    let mine = 0, best = 1; const theirs = {};
    for (const id of res.men) {
      const h = b.places[holeAt(res.holes[id]).id], v = COIN[at(id).c];
      if (h.o === null || h.o === me) { const times = h.o === me ? timesOf(h.l) : 1; mine += v * times; best = Math.max(best, times); } else theirs[h.o] = (theirs[h.o] || 0) + v;
    }
    if (mine) { pay(st, me, mine); keep = true; tell(st, { t: 'pocket', by: me, n: mine, x: best }); }
    for (const [o, v] of Object.entries(theirs)) { pay(st, Number(o), v); tell(st, { t: 'gift', by: me, to: Number(o), n: v }); }
  }
  if (raid) {
    const n = Math.min(RAID, b.cash[rival]); pay(st, rival, -n); pay(st, me, n); b.raided = true; keep = true;
    b.marks[me][rival] += 1; tell(st, { t: 'raid', by: me, to: rival, n, m: b.marks[me][rival] });
  }

  // A coin this strike left on somebody else's place belongs to them.
  const lost = {};
  for (const p of st.pieces) {
    const was = before.find((q) => q.id === p.id);
    if (!p.on || res.men.includes(p.id) || !was || Math.hypot(p.x - was.x, p.y - was.y) < 0.3) continue;
    const spot = placeAt(p.x, p.y), o = spot && b.places[spot.id].o;
    if (spot === null || o === null || o === me) continue;
    p.on = false; pay(st, o, COIN[p.c]); (lost[spot.id] ||= { o, n: 0, ids: [] }).n += COIN[p.c]; lost[spot.id].ids.push(p.id);
  }
  for (const [id, l] of Object.entries(lost)) tell(st, { t: 'taken', by: me, to: l.o, p: Number(id), n: l.n, ids: l.ids });

  if (raid && b.marks[me][rival] >= RAIDS_TO_BUY) buyOut(st, me, rival);
  if (st.pieces.filter((p) => p.on).length <= RACK_AT) { st.pieces = openingPieces(); st.broken = false; tell(st, { t: 'rack', by: me }); }
  b.dealt = false; keepScores(st);
  const left = b.out.flatMap((o, s) => (o ? [] : [s]));
  if (left.length === 1) return finish(st, left[0], 'buyout');
  if (PLACES.every((q) => b.places[q.id].o === me)) return finish(st, me, 'monopoly');
  if (!keep) { if (!st.log.length) st.log.push({ t: 'miss', by: me }); passOn(st); }
  return st;
}
function buyOut(st, me, them) {
  const b = st.biz;
  for (const p of b.places) if (p.o === them) { p.o = me; p.k = 0; }
  pay(st, me, b.cash[them]); b.cash[them] = 0; b.out[them] = true; tell(st, { t: 'buyout', by: me, to: them });
}

/** The turn has come to somebody new: count the round, move the market, and pay them what their places earned. */
export function turnBegins(st, from, n) {
  const b = st.biz, pos = (s) => (s - b.first + n) % n;
  b.dealt = b.raided = false;
  if (pos(st.turn) <= pos(from)) {
    if (b.round >= b.rounds) return finish(st, null, 'rounds');
    b.round += 1;
    b.seed = (Math.imul(b.seed, 1664525) + 1013904223) >>> 0;
    b.market = Math.max(80, Math.min(140, b.market + Math.floor(b.seed / 4294967296 * 16) - 6));
  }
  const n1 = incomeOf(st, st.turn);
  if (n1) { pay(st, st.turn, n1); tell(st, { t: 'income', by: st.turn, n: n1 }); }
  keepScores(st);
  return st;
}

export function finish(st, winner, why) {
  keepScores(st);
  const best = Math.max(...st.scores), top = st.scores.flatMap((v, i) => (v === best ? [i] : [])), won = winner ?? (top.length === 1 ? top[0] : null);
  st.end = { winner: won, points: won === null ? best : st.scores[won], why, by: st.turn };
  st.log.push({ t: 'boardEnd', by: st.turn });
  st.gameWinner = won; st.phase = 'matchEnd';
  return st;
}

/** Never trust what arrives: is this the money of a game for `n`? */
export function validBiz(b, n) {
  const num = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi, seat = (v) => Number.isInteger(v) && v >= 0 && v < n, all = (a, len, ok) => Array.isArray(a) && a.length === len && a.every(ok), flag = (v) => typeof v === 'boolean';
  return !!b && all(b.cash, n, (v) => num(v, 0, 1e7)) && all(b.places, PLACES.length, (p) => p && (p.o === null || seat(p.o)) && [1, 2, 3].includes(p.l) && num(p.k, 0, 99))
    && [8, 12, 20].includes(b.rounds) && num(b.round, 1, b.rounds) && num(b.market, 80, 140) && Number.isInteger(b.seed) && seat(b.first)
    && all(b.marks, n, (r) => all(r, n, (v) => num(v, 0, 9))) && flag(b.dealt) && flag(b.raided) && all(b.out, n, flag)
    && Array.isArray(b.news) && b.news.length <= 8 && b.news.every((e) => e && typeof e.t === 'string' && (e.by === undefined || seat(e.by)) && (e.to === undefined || seat(e.to)) && (e.p === undefined || !!PLACES[e.p]) && (e.n === undefined || num(e.n, 0, 1e7)));
}
