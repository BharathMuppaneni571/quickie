// The Business game on screen: sectors and places on the board, the money on top, the places I own below,
// and the sheets for looking at one place or at everything there is to buy. The rules are in business.js.

import * as B from './business.js';
import { HALF, POCKETS } from './board.js';
import { newsOf } from './words.js';

const TAU = Math.PI * 2, GOLD = '#ffcf4a', FOR_SALE = '#fff4dc';
export const money = (n) => `${n < 0 ? '-' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const button = (cls, text, go) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', go); return b; };
const KIND = { hole: 'hole', arrow: 'arrow', circle: 'circle', centre: 'Centre circle' };
/** "Retail arrow" */
export const kindName = (p) => (p.sector === null ? KIND.centre : `${B.SECTORS[p.sector].name} ${KIND[p.kind]}`);

/* ---------- on the board ---------- */

/** Where a price tag goes: beside its place, clear of the lines. Board centimetres. */
const TAGS = B.PLACES.map((p) => {
  const sx = Math.sign(p.x), sy = Math.sign(p.y);
  if (p.kind === 'centre') return [0, 6.1];
  if (p.kind === 'hole') return [p.x - sx * 6.4, p.y];
  if (p.kind === 'arrow') return [sx * 14.6, sy * 14.6];
  return Math.abs(p.y) > Math.abs(p.x) ? [p.x - sx * 5.6, p.y] : [p.x, p.y - sy * 4.4];
});

/** Everything the business adds under the coins. Painted once, and again only when something about it changes. */
export class Marks {
  constructor(table) { this.table = table; this.st = null; this.paint = []; this.tags = null; this.floats = []; this.gold = []; this.sheet = null; this.key = ''; }

  /** `paint`: the colour of each seat. `tags`: price tags to show, a set of place ids, or null. */
  show(st, paint, tags) { this.st = st; this.paint = paint; this.tags = tags; }

  under(g, k, angle) {
    if (!this.st) return;
    const quarter = Math.round(angle / (Math.PI / 2)), px = Math.round(HALF * 2 * k), b = this.st.biz;
    const key = [px, ((quarter % 4) + 4) % 4, b.places.map((p) => `${p.o ?? '-'}${p.l}`).join(''), this.paint.join(), this.tags ? [...this.tags].join() : ''].join('|');
    if (key !== this.key) { this.key = key; this.sheet = this.make(px, k, quarter * Math.PI / 2); }
    g.drawImage(this.sheet, -px / 2, -px / 2);
  }

  make(px, k, angle) {
    const c = document.createElement('canvas'); c.width = c.height = px;
    const g = c.getContext('2d'), b = this.st.biz; g.translate(px / 2, px / 2); g.lineCap = 'round'; g.lineJoin = 'round';
    /** Words read the right way up whichever way the board is turned. */
    const upright = (x, y, draw) => { g.save(); g.translate(x * k, y * k); g.rotate(-angle); draw(); g.restore(); };
    const pill = (x, y, text, { size, fill, ink, edge }) => upright(x, y, () => {
      g.font = `650 ${size * k}px "Anek Latin", system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const w = g.measureText(text).width / k + size * 0.9, h = size * 1.42;
      g.fillStyle = fill; g.beginPath(); g.roundRect(-w / 2 * k, -h / 2 * k, w * k, h * k, h / 2 * k); g.fill();
      if (edge) { g.lineWidth = 0.22 * k; g.strokeStyle = edge; g.stroke(); }
      g.fillStyle = ink; g.fillText(text, 0, size * 0.09 * k);
    });
    // Four sectors, each with a lit edge. One that somebody holds whole takes their colour.
    B.SECTORS.forEach((s, i) => {
      const [sx, sy] = s.at, whole = b.places[i * 4].o !== null && B.ownsSector(this.st, i, b.places[i * 4].o) ? b.places[i * 4].o : null, tint = whole === null ? s.tint : this.paint[whole];
      const a = 0.55, w = HALF - a - 0.5, box = () => { g.beginPath(); g.roundRect((sx > 0 ? a : -a - w) * k, (sy > 0 ? a : -a - w) * k, w * k, w * k, 1.4 * k); };
      box(); g.save(); g.clip(); g.globalAlpha = whole === null ? 0.07 : 0.24; g.fillStyle = tint; g.fillRect(-px, -px, px * 2, px * 2);
      g.globalAlpha = 0.16; g.strokeStyle = tint; for (const lw of [6.4, 4, 2.2]) { g.lineWidth = lw * k; box(); g.stroke(); } g.restore();
      g.globalAlpha = 0.95; g.strokeStyle = tint; g.lineWidth = 0.42 * k; box(); g.stroke(); g.globalAlpha = 1;
      pill(sx * 19, sy * 3.1, s.name, { size: 2.4, fill: whole === null ? 'rgba(20,11,8,.78)' : tint, ink: '#fff', edge: tint });
    });
    for (const p of B.PLACES) {
      const { o, l } = b.places[p.id], paint = o === null ? FOR_SALE : this.paint[o], sx = Math.sign(p.x), sy = Math.sign(p.y);
      const line = (lw, col, alpha = 1) => {
        g.globalAlpha = alpha; g.lineWidth = lw * k; g.strokeStyle = col; g.beginPath();
        if (p.kind === 'arrow') { g.moveTo(sx * 12.4 * k, sy * 12.4 * k); g.lineTo(sx * 28.6 * k, sy * 28.6 * k); }
        else g.arc(p.x * k, p.y * k, { hole: 2.75, circle: 2.05, centre: B.CENTRE_REACH }[p.kind] * k, 0, TAU);
        g.stroke(); g.globalAlpha = 1;
      };
      const thick = p.kind === 'arrow' ? 0.95 : p.kind === 'circle' ? 0.6 : 0.78;
      line(thick + 0.5, '#1c0f08', o === null ? 0.3 : 0.75); line(o === null ? thick * 0.62 : thick, paint, o === null ? 0.85 : 1);
      // A small stud for each level above the first.
      for (let i = 1; i < l; i++) {
        const [x, y] = p.kind === 'arrow' ? [sx * (18 + i * 2.4), sy * (18 + i * 2.4)] : (() => { const r = { hole: 2.75, circle: 2.05, centre: B.CENTRE_REACH }[p.kind], a = Math.atan2(-sy || 1, -sx) + (i - 1.5) * (p.kind === 'centre' ? 0.5 : 0.95); return [p.x + Math.cos(a) * r, p.y + Math.sin(a) * r]; })();
        g.fillStyle = '#1c0f08'; g.beginPath(); g.arc(x * k, y * k, 0.82 * k, 0, TAU); g.fill(); g.fillStyle = GOLD; g.beginPath(); g.arc(x * k, y * k, 0.55 * k, 0, TAU); g.fill();
      }
    }
    if (this.tags) for (const id of this.tags) pill(...TAGS[id], money(B.PLACES[id].price), { size: 2.35, fill: 'rgba(24,12,7,.88)', ink: '#fff4dc', edge: 'rgba(255,244,220,.75)' });
    return c;
  }

  /** Words that rise off the board, and a shower of gold. */
  say(x, y, text, { ink = GOLD, wait = 0, size = 3.6 } = {}) { this.floats.push({ x, y, text, ink, size, t: -wait }); }
  burst(x, y, n = 22) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = 14 + Math.random() * 30; this.gold.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 16, spin: Math.random() * TAU, r: 0.55 + Math.random() * 0.45, t: 0, life: 0.7 + Math.random() * 0.5 }); } }

  /** Returns whether anything still moves. */
  tick(dt) {
    for (const f of this.floats) f.t += dt; this.floats = this.floats.filter((f) => f.t < 1.7);
    for (const c of this.gold) { c.t += dt; c.vy += 95 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.spin += dt * 9; } this.gold = this.gold.filter((c) => c.t < c.life);
    return this.floats.length + this.gold.length > 0;
  }

  /** Above the coins, in the way the screen is up: `angle` is how the board is turned. */
  over(g, k, angle) {
    if (!this.floats.length && !this.gold.length) return;
    const c = Math.cos(angle), s = Math.sin(angle);
    g.save(); g.rotate(-angle);
    const up = (x, y) => [x * c - y * s, x * s + y * c];
    for (const q of this.gold) { const [x0, y0] = up(q.x0 ??= q.x, q.y0 ??= q.y), x = x0 + (q.x - q.x0), y = y0 + (q.y - q.y0), w = Math.abs(Math.cos(q.spin)); g.globalAlpha = Math.min(1, (q.life - q.t) * 5); g.fillStyle = '#8a5a0c'; g.beginPath(); g.ellipse(x * k, (y + 0.14) * k, Math.max(0.14, q.r * w) * k, q.r * k, 0, 0, TAU); g.fill(); g.fillStyle = w > 0.6 ? '#ffe58a' : '#f0b02a'; g.beginPath(); g.ellipse(x * k, y * k, Math.max(0.12, q.r * w) * k, q.r * k, 0, 0, TAU); g.fill(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const f of this.floats) {
      if (f.t < 0) continue;
      const e = 1 - (1 - Math.min(1, f.t / 0.35)) ** 3; let [x, y] = up(f.x, f.y);
      g.font = `750 ${f.size * k}px "Anek Latin", system-ui, sans-serif`; const half = g.measureText(f.text).width / k / 2, lim = this.table.span / 2 - 1.2;
      x = Math.max(-lim + half, Math.min(lim - half, x)); y = Math.max(-lim + 6.5, y) - 1.5 - 3.4 * e;
      g.globalAlpha = Math.min(1, f.t * 9, (1.7 - f.t) * 3); g.lineWidth = f.size * 0.3 * k; g.strokeStyle = 'rgba(28,12,6,.92)'; g.strokeText(f.text, x * k, y * k); g.fillStyle = f.ink; g.fillText(f.text, x * k, y * k);
    }
    g.restore(); g.globalAlpha = 1;
  }
}

/* ---------- round the board ---------- */

/** Builds the panels and sheets. `on`: {state, seat, names, tint, mayDeal, deal}, all about this moment. */
export function office({ far, near, on }) {
  /* the money, on top */
  const hud = el('div', 'hud'), head = el('div', 'hud-head'), people = el('div', 'people'), round = el('span', 'round'), cells = el('div', 'cells');
  const cell = (label) => { const d = el('div'), v = el('b'); d.append(el('small', '', label), v); cells.append(d); return v; };
  const cash = cell('Cash'), worth = cell('Net worth'), income = cell('Per round'), market = cell('Market');
  head.append(people, round); hud.append(head, cells); far.append(hud);
  /* what to do, what I own and the news, below */
  const books = el('div', 'books'), say = el('p', 'say'), bar = el('div', 'bar'), buy = button('btn main', 'Buy a place', () => openMarket()), mine = button('btn', '', () => openMarket('mine'));
  const list = el('div', 'mine'), title = el('h3', '', 'Your places'), rows = el('ul'), news = el('div', 'ticker'), strip = el('div'); say.setAttribute('aria-live', 'polite'); news.setAttribute('aria-hidden', 'true');
  bar.append(buy, mine); list.append(title, rows); news.append(strip); books.append(say, bar, list, news); near.append(books);
  hud.hidden = books.hidden = true;

  const dot = (seat) => { const i = el('i', 'dye'); if (seat !== null) i.style.background = on().tint(seat); else i.className = 'dye sale'; return i; };
  /** One line for a place, with what I can do about it. */
  function line(p, seat) {
    const { st, names } = on(), at = st.biz.places[p.id], o = B.offer(st, seat, p.id), li = el('li'), who = button('who', '', () => { market_.close(); inspect(p.id); }), words = el('span');
    words.append(el('b', '', p.name), el('small', '', at.o === seat ? `${kindName(p)}, level ${at.l}` : at.o === null ? kindName(p) : `${kindName(p)}, ${names[at.o]}'s`)); who.append(dot(at.o), words);
    li.append(who, el('span', 'pays', `+${money(B.paysOf(st, p.id))}`));
    if (o.price !== null) { const b = button(`btn small${o.what === 'takeover' ? '' : ' main'}`, `${{ buy: 'Buy', upgrade: 'Upgrade', takeover: 'Take over' }[o.what]} ${money(o.price)}`, () => { market_.close(); on().deal(p.id); }); b.disabled = !on().mayDeal || !!o.why; li.append(b); } else li.append(el('span', 'top', 'Top level'));
    return li;
  }

  /* everything there is to buy */
  const market_ = el('dialog', 'sheet market'), mTitle = el('h2'), mSays = el('p', 'fine'), mRows = el('div'), mBar = el('div', 'row stay');
  mBar.append(button('btn', 'Close', () => market_.close())); market_.append(mTitle, mSays, mRows, mBar); document.body.append(market_);
  let view = 'all';
  function fillMarket() {
    const { st, seat, names } = on(), part = (name, places) => { if (!places.length) return []; const u = el('ul'); u.append(...places.map((p) => line(p, seat))); return [el('h3', '', name), u]; };
    mTitle.textContent = view === 'mine' ? 'Your places' : 'Places to buy'; mSays.textContent = `You have ${money(st.biz.cash[seat])}. ${why(st, seat, names) || 'One deal before each strike.'}`;
    const own = B.owned(st, seat), sale = B.PLACES.filter((p) => st.biz.places[p.id].o === null), rivals = B.PLACES.filter((p) => ![null, seat].includes(st.biz.places[p.id].o));
    mRows.replaceChildren(...(view === 'mine' ? part('', own) : [...part('For sale', sale), ...part('Yours', own), ...part('Take over for twice the worth', rivals)])); if (view === 'mine') mRows.querySelector('h3')?.remove();
  }
  /** What stands in the way of any deal at all. */
  const why = (st, seat, names) => (st.phase !== 'play' ? '' : st.turn !== seat ? `You can buy when it's your turn. ${names[st.turn]} is playing.` : st.biz.dealt ? 'You\'ve made your deal. Strike, and you can buy again.' : '');
  function openMarket(v = 'all') { view = v; fillMarket(); if (!market_.open) market_.showModal(); market_.scrollTop = 0; }

  /* one place */
  const place_ = el('dialog', 'sheet place'), pTitle = el('h2'), pKind = el('p', 'fine'), facts = el('dl'), pMore = el('p'), pWhy = el('p', 'why'), pBar = el('div', 'row'), act = button('btn main', '', () => { place_.close(); on().deal(shown); });
  pBar.append(act, button('btn', 'Close', () => place_.close())); place_.append(pTitle, pKind, facts, pMore, pWhy, pBar); document.body.append(place_); let shown = null;
  function inspect(id) { shown = id; fillPlace(); if (!place_.open) place_.showModal(); }
  function fillPlace() {
    const { st, seat, names, mayDeal } = on(), p = B.PLACES[shown], at = st.biz.places[shown], o = B.offer(st, seat, shown), fact = (k, v, d) => { const t = el('dd', '', v); if (d) t.prepend(d); return [el('dt', '', k), t]; };
    pTitle.textContent = p.name; pKind.textContent = kindName(p);
    facts.replaceChildren(...fact('Owner', at.o === null ? 'For sale' : at.o === seat ? 'You' : names[at.o], dot(at.o)), ...fact('Level', `${at.l} of ${B.TOP}`), ...fact('Pays each round', money(B.paysOf(st, shown))), ...fact('Worth now', money(B.valueOf(st, shown))));
    const next = Math.min(B.TOP, at.l + (o.what === 'upgrade' ? 1 : 0)), up = o.what === 'upgrade' && o.price !== null, pays = `pays ${money(B.paysOf(st, shown, next))} a round`;
    const gift = { hole: `A coin you pocket here pays ${B.timesOf(next)}x. If anyone else pockets one here, it's yours.`, arrow: `A rival's coin that stops on this arrow is yours.${next > 1 ? ' Your aiming line reaches further.' : ' Upgrades make your aiming line reach further.'}`, circle: `A rival's coin that stops on this circle is yours.${next > 1 ? ' Your striker stops sooner after a hit.' : ' Upgrades make your striker stop sooner after a hit.'}`, centre: 'A rival\'s coin that stops in this circle is yours. Upgrades help both your aim and your striker.' }[p.kind];
    pMore.textContent = `${up ? `Level ${next} ${pays}. ` : ''}${gift}`;
    act.hidden = o.price === null; act.textContent = o.price === null ? '' : `${{ buy: 'Buy for', upgrade: 'Upgrade for', takeover: 'Take over for' }[o.what]} ${money(o.price)}`; act.disabled = !mayDeal || !!o.why;
    pWhy.textContent = { top: 'This is the top level.', locked: `Just taken over, so it's safe until round ${at.k}.`, cash: `You need ${money(o.price - st.biz.cash[seat])} more.` }[o.why] || why(st, seat, names); pWhy.hidden = !pWhy.textContent;
  }

  let told = '';
  return {
    hud, books, list, inspect, openMarket,
    close() { market_.close(); place_.close(); },
    /** How tall the lower panel must be, with its list of places left out. */
    height() { const css = getComputedStyle(books), px = (v) => parseFloat(css[v]) || 0, side = css.flexDirection === 'row', h = [say, bar].map((e) => e.offsetHeight), ticks = news.offsetHeight; return px('paddingTop') + px('paddingBottom') + (side ? Math.max(...h) : h[0] + h[1] + px('rowGap') + (ticks ? ticks + px('rowGap') : 0)) + 2; },
    show(yes) { hud.hidden = books.hidden = !yes; },
    /** Bring every figure up to date. `st` may lag behind the game while a strike is still being shown. */
    paint({ st, seat, names, tint, text, actor }) {
      const b = st.biz, n = names.length, whose = (s) => names[s];
      round.replaceChildren(el('span', '', 'Round '), `${b.round} of ${b.rounds}`); hud.classList.toggle('four', n === 4);
      people.replaceChildren(...[...Array(n).keys()].map((i) => (seat + i) % n).map((s) => { const c = el('span', `${actor === s ? 'on' : ''}${b.out[s] ? ' gone' : ''}`), i = el('i', 'dye'); i.style.background = tint(s); c.append(i, el('b', '', whose(s)), el('small', '', b.out[s] ? 'bought out' : money(st.scores[s]))); return c; }));
      cash.textContent = money(b.cash[seat]); worth.textContent = money(st.scores[seat]); income.textContent = `+${money(B.incomeOf(st, seat))}`;
      const m = b.market - 100; market.textContent = `${m > 0 ? '+' : ''}${m}%`; market.className = m > 0 ? 'up' : m < 0 ? 'down' : '';
      hud.style.setProperty('--who', tint(seat)); books.style.setProperty('--who', tint(seat));
      if (say.textContent !== text) say.textContent = text;
      const own = B.owned(st, seat); mine.textContent = `Your places (${own.length})`; mine.disabled = !own.length;
      buy.textContent = own.length === B.PLACES.length ? 'All yours' : 'Buy a place'; buy.classList.toggle('main', on().mayDeal && !b.dealt);
      rows.replaceChildren(...own.sort((x, y) => B.paysOf(st, y.id) - B.paysOf(st, x.id)).map((p) => line(p, seat))); title.textContent = own.length ? 'Your places' : 'You don\'t own a place yet';
      const all = b.news.map((e) => newsOf(st, e, names, seat)).filter(Boolean).reverse().join('   \u2022   ');
      if (all !== told) { told = all; strip.replaceChildren(el('span', '', all), el('span', '', all)); strip.style.animationDuration = `${Math.max(12, all.length * 0.16)}s`; news.hidden = !all; }
      if (market_.open) fillMarket(); if (place_.open) fillPlace();
    },
  };
}

/** Which place a tap on the board means. */
export const tapped = (x, y) => B.placeAt(x, y, 1.6);
export const pocketAt = (k) => POCKETS[k];
