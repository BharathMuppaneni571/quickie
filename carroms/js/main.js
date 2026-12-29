import {
  BASE_CIRCLE_X, BASE_FREE_X, BASE_Y, HALF, STRIKER_R, baseSpot, fromPlace, snapStriker, strikerSpotLegal,
  dueSpotLegal, anyDueSpot, openingPieces,
} from './board.js';
import { DT, MAX_SPEED, makeWorld, step, runToRest, strokeResult, firstContact } from './physics.js';
import * as R from './rules.js';
import { Table, picture } from './draw.js';
import { Link, newCode, validState, validShot, cleanName } from './net.js';
import * as sound from './sound.js';
import { status, boardResult, sideName } from './words.js';
import { Marks, office, tapped, pocketAt, money } from './office.js';
import { PLACES, COIN, RAIDS_TO_BUY, holeAt, helpOf, offer, timesOf } from './business.js';
import { myId, cleanId, myName, friendsIn, played, roomLink, roomInUrl, leads, waitWords, friendsList } from '../../shared/friends.js';
import { areDyes, isDye, deal, showSwatches } from '../../shared/colours.js';

const $ = (id) => document.getElementById(id);
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const store = {
  get(k, area = localStorage) { try { return JSON.parse(area.getItem(`carroms:${k}`)); } catch { return null; } },
  set(k, v, area = localStorage) { try { area.setItem(`carroms:${k}`, JSON.stringify(v)); } catch { /* private mode */ } },
  drop(k, area = localStorage) { try { area.removeItem(`carroms:${k}`); } catch { /* private mode */ } },
};

/** The colours to choose from. The rules give out white and black coins; these mark a player's name and striker. */
const TINTS = [
  { name: 'Red', paint: '#e2483d' }, { name: 'Blue', paint: '#3f8ff0' }, { name: 'Yellow', paint: '#f5bd2c' },
  { name: 'Green', paint: '#33a867' }, { name: 'Purple', paint: '#a56be8' }, { name: 'Orange', paint: '#f2802e' },
];
const validDyes = (a) => areDyes(a, 4, TINTS.length);

const table = new Table($('board'));
table.onArt = () => redraw();

/** The game in hand. `st` is always the settled truth; the screen may still be catching up. */
const G = {
  mode: null,            // 'local' | 'online'
  st: null,
  names: ['Player one', 'Player two'],
  dyes: [0, 1, 2, 3],    // the colour of each seat
  seat: 0,               // online: my seat
  flat: false,           // local: phone lying between the players
  opts: { kind: 'classic', n: 2, bestOf: 1, clock: false },
  here: [],              // online: which seats have someone on the line
  strikerX: [0, 0, 0, 0],  // each player's striker, measured to the right along their own base line
  aim: null,             // {dx, dy, power}
  anim: null,            // the stroke being shown
  tween: null,           // men sliding into the opening arrangement
  ghost: null,           // a due waiting to be put down
  connected: false,
  clock: null,           // ms left on the shot clock
  strokes: store.get('strokes') || 0,
};
/** The host (seat 0) holds the table: guests talk only to the host, who passes each move on.
 *  guests: host only, [{seat, id, name, peer, gone}]. peer, peerKey: guest only, the host's. */
const net = { link: null, code: null, id: null, guests: [], peer: null, peerKey: null, inbox: [], release: null };
const isHost = () => G.seat === 0;

/* ---------- which seat is where ---------- */

const upright = window.matchMedia('(orientation: portrait)');
/** Sitting across a flat phone only works upright; held sideways, the board turns to each player. */
const flatNow = () => G.flat && upright.matches;
const seats = () => (G.st ? R.seatsOf(G.st) : G.opts.n);
const placeOf = (seat) => R.placeOf(G.st, seat);
const nearSeat = () => (G.mode === 'online' ? G.seat : flatNow() ? 0 : (G.st ? R.actor(G.st) ?? G.nearWas ?? 0 : 0));
const mayAct = (seat) => {
  if (!G.st || G.anim || G.tween || R.actor(G.st) !== seat) return false;
  return G.mode === 'local' || (seat === G.seat && G.connected);
};
const canStrike = (seat) => mayAct(seat) && G.st.phase === 'play';
/** The seat this device is playing right now, if it is this device's go. */
const activeSeat = () => { const s = G.st && R.actor(G.st); return s !== null && s !== undefined && mayAct(s) ? s : null; };
/** Someone whose go it is, but who isn't there to take it. */
const missing = () => {
  const s = G.st && R.actor(G.st);
  return G.mode === 'online' && seats() === 4 && G.connected && s !== null && s !== undefined && s !== G.seat && !G.here[s] ? s : null;
};

/* ---------- score strips ---------- */

const tint = (seat) => TINTS[G.dyes[seat]].paint;
const dot = (seat) => { const i = el('i', 'dye'); i.style.background = tint(seat); return i; };

const discUrl = (kind) => `url("${picture(`coin-${kind}`)}")`;

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

const strips = { near: null, far: null };
function buildStrip(host, rail) {
  const seat = el('div', 'seat');
  const who = el('div', 'who'), names = el('b'), games = el('span', 'games');
  who.append(names, games);
  const men = el('div', 'men'), slots = [];
  for (let i = 0; i < 10; i++) { const m = el('i', i === 9 ? 'q' : ''); slots.push(m); men.append(m); }
  const owes = el('span'); men.append(owes);
  const score = el('div', 'score'), say = el('div', 'say');
  say.setAttribute('aria-live', 'polite');
  const clock = el('div', 'clock'), bar = el('div'); clock.append(bar); clock.hidden = true;
  const place = el('div', 'place-row row'); place.hidden = true;
  const put = el('button', 'btn main', 'Put it here'), forgo = el('button', 'btn', 'Let them off'), skip = el('button', 'btn main');
  put.type = forgo.type = skip.type = 'button';
  put.addEventListener('click', putDown);
  forgo.addEventListener('click', () => act(R.forgoPlacement(G.st)));
  skip.addEventListener('click', () => { const s = missing(); if (s !== null) act(R.leaveOut(G.st, s)); });
  place.append(put, forgo, skip);
  const others = el('div', 'others'); others.hidden = true;
  seat.append(who, score, men, clock, say);
  host.replaceChildren(seat, others);
  rail.append(place);                    // beside the board, where the slider would be: never off screen
  return { host, seatBox: seat, names, games, slots, owes, score, say, clock, bar, place, put, forgo, skip, others, filled: -1 };
}

/** The points game with four: the other three share the far strip, left to right as they sit. */
function paintOthers(s, near) {
  s.others.replaceChildren(...[3, 2, 1].map((i) => {
    const seat = (near + i) % 4, box = el('div', G.st.turn === seat && G.st.phase === 'play' ? 'on' : '');
    const name = el('span', '', G.names[seat]); name.prepend(dot(seat));
    box.append(name, el('b', '', shownScore(seat)));
    if (isAway(seat)) box.classList.add('away');
    return box;
  }));
}
const isAway = (seat) => !!G.st.away?.[seat] || (G.mode === 'online' && seats() === 4 && seat !== G.seat && G.connected && !G.here[seat]);

function paintStrip(s, who) {
  const st = G.st, seat = who[0], side = R.sideOf(st, seat), points = R.kindOf(st) === 'points', c = R.colourOf(st, seat);
  s.names.replaceChildren(...who.flatMap((w) => {
    const n = el('span', who.length > 1 && R.actor(st) === w ? 'on' : '', G.names[w]);
    if (isAway(w)) n.classList.add('away');
    return [dot(w), n];
  }));
  s.seatBox.style.setProperty('--who', tint(seat)); s.seatBox.style.setProperty('--with', tint(who.at(-1)));
  s.games.textContent = st.games[side] && st.bestOf > 1 ? `${st.games[side]} ${st.games[side] === 1 ? 'game' : 'games'}` : '';
  for (const m of s.slots) m.hidden = points;
  if (points) {
    if (!G.anim) s.owes.textContent = `${R.pointsLeft(st)} points on the board`;
    s.owes.classList.add('only');
    s.score.textContent = shownScore(side);
    s.seat = seat;
    return;
  }
  // Count what has really dropped so far, so the tray fills as men fall.
  const onBoard = new Set(G.anim ? table.discs.map((d) => d.id) : st.pieces.filter((p) => p.on).map((p) => p.id));
  const mine = (G.anim ? G.anim.before : st).pieces.filter((p) => p.c === c);
  const inN = mine.filter((p) => !onBoard.has(p.id)).length;
  s.slots.forEach((m, i) => {
    if (i === 9) {
      m.hidden = st.queen === 'none';
      const covered = !G.anim && st.queen === side, open = !G.anim && st.queen === 'cover' && R.sideOf(st, st.turn) === side;
      m.className = `q${covered ? ' in' : ''}${open ? ' in open' : ''}`;
      m.style.backgroundImage = discUrl('q');
      return;
    }
    const inn = i < inN;
    m.className = inn ? `in${s.filled >= 0 && s.seat === seat && i >= s.filled ? ' pop' : ''}` : '';
    m.style.backgroundImage = discUrl(c);
  });
  s.filled = inN; s.seat = seat;
  s.score.textContent = R.kindOf(st) === 'race' ? inN : shownScore(side);
  const due = G.anim ? 0 : st.due[side];
  s.owes.textContent = due ? `owes ${due}` : '';
  s.owes.classList.remove('only');
}
const shownScore = (side) => (G.anim ? G.anim.before.scores[side] : G.st.scores[side]);

/* ---------- the business game's panels ---------- */

const marks = new Marks(table);
let desk = null;
const isBusiness = () => !!G.st?.biz;
/** The money as the board shows it: while a strike is running, as it was before. */
const shownState = () => (G.anim ? G.anim.before : G.st);
const mayDeal = () => { const s = activeSeat(); return s !== null && s === G.nearShown && G.st.phase === 'play' && G.viewTo === undefined; };
function makeDeal(id) {
  const seat = activeSeat();
  if (seat === null || !mayDeal()) return;
  const after = R.deal(G.st, id);
  if (after) { sound.wake(); act(after); }
}
function paintBusiness() {
  const st = shownState(), near = G.nearShown, seat = R.actor(G.st), can = mayDeal();
  let text = G.anim ? (st.turn === near && G.mode === 'online' ? 'Your strike.' : `${G.names[st.turn]}'s strike.`) : G.mode === 'online' && !G.connected ? lineDown() : missing() !== null ? `${G.names[missing()]}'s phone has dropped off. ${isHost() ? 'Wait for them, or play on.' : `Waiting for them, or for ${G.names[0]} to play on.`}` : status(G.st, near, G.names);
  if (can && G.strokes < 2 && G.st.biz.dealt) text = text.replace('Now strike.', 'Now set the slider, pull back and let go.');
  desk.paint({ st, seat: near, names: G.names, tint, text, actor: G.st.phase === 'play' ? (G.anim ? st.turn : seat) : null });
  const sale = can && !G.st.biz.dealt && !(pull.id !== null && pull.kind === 'aim') ? new Set(PLACES.filter((p) => !offer(G.st, near, p.id).why && G.st.biz.places[p.id].o === null).map((p) => p.id)) : null;
  marks.show(st, G.names.map((_, s) => tint(s)), sale?.size ? sale : null);
}
/** A coin or the striker drops: what it is worth rises off the pocket. */
function pocketNews(e, c) {
  const b = G.anim.before.biz, me = G.anim.before.turn, at = pocketAt(e.pocket), h = b.places[holeAt(e.pocket).id];
  if (c === 's') return;
  if (h.o === null || h.o === me) {
    const x = h.o === me ? timesOf(h.l) : 1;
    marks.say(at.x, at.y, `+${money(COIN[c] * x)}`);
    if (x > 1) marks.say(at.x, at.y + (at.y > 0 ? -5 : 5), `${x}x`, { size: 3, ink: '#fff4dc', wait: 0.12 });
    if (COIN[c] * x >= 200 && !calm.matches) marks.burst(at.x, at.y, 18);
  } else marks.say(at.x, at.y, `+${money(COIN[c])} ${G.names[h.o]}`, { ink: tint(h.o), size: 3 });
}
/** Deals, raids and coins that somebody else keeps, once everything has come to rest. */
function businessNews(st) {
  for (const e of st.log) {
    if (['buy', 'upgrade', 'takeover'].includes(e.t)) {
      const p = PLACES[e.p]; if (!calm.matches) marks.burst(p.x, p.y, e.t === 'upgrade' ? 14 : 26);
      marks.say(p.x, p.y, e.t === 'upgrade' ? `Level ${e.l}` : e.t === 'buy' ? 'Sold' : 'Taken over'); navigator.vibrate?.([14, 40, 22]); sound.play('set', 100);
    } else if (e.t === 'taken') { const p = PLACES[e.p]; marks.say(p.x, p.y, `+${money(e.n)} ${G.names[e.to]}`, { ink: tint(e.to), size: 3 }); navigator.vibrate?.(24); if (!calm.matches) marks.burst(p.x, p.y, 10); }
    else if (e.t === 'raid') { marks.say(0, -9, `Raid ${e.m} of ${RAIDS_TO_BUY}: +${money(e.n)}`, { size: 4.2 }); navigator.vibrate?.([20, 40, 20]); }
    else if (e.t === 'buyout') { marks.say(0, -14, `${G.names[e.to]} is bought out`, { size: 4.2, wait: 0.3 }); if (!calm.matches) marks.burst(0, 0, 50); }
    else if (e.t === 'foul') marks.say(0, 24, `-${money(e.n)}`, { ink: '#ff8a70' });
    else if (e.t === 'income' && e.n) marks.say(0, 9, `+${money(e.n)} from places`, { ink: tint(e.by), size: 3, wait: 0.25 });
  }
}

/** Why nobody can move, when the line is down. */
function lineDown() {
  if (isHost() && seats() === 4) return 'Everyone else has dropped off. The game is safe and picks up when they\'re back.';
  const them = G.names[isHost() ? 1 : 0];
  return net.gone ? `${them} has left. Leave from the menu, or wait in case they come back.` : `The line to ${them}'s phone dropped. The game is safe and picks up when they're back.`;
}

function paintUi() {
  if (!G.st) return;
  const st = G.st, near = G.nearShown, four = seats() === 4, pairs = R.isPairs(st), actor = R.actor(st);
  const trio = four && !pairs, gone = G.anim ? null : missing();
  const business = isBusiness();
  desk.show(business); $('game').classList.toggle('business', business); table.marks = business ? marks : null;
  strips.near.seatBox.hidden = business;
  strips.far.seatBox.hidden = trio || business; strips.far.others.hidden = !trio || business;
  if (business) paintBusiness();
  if (trio) paintOthers(strips.far, near);
  else paintStrip(strips.far, pairs ? [(near + 3) % 4, (near + 1) % 4] : [1 - near]);
  paintStrip(strips.near, pairs ? [near, (near + 2) % 4] : [near]);
  for (const [s, seat, isNear] of [[strips.near, near, true], [strips.far, four ? null : 1 - near, false]]) {
    const placing = st.phase === 'place' && st.placing === seat && mayAct(seat);
    const skip = isNear && gone !== null && isHost();
    s.place.hidden = !placing && !skip;
    s.put.hidden = s.forgo.hidden = !placing; s.skip.hidden = !skip;
    if (placing) s.put.disabled = !G.ghost?.ok;
    if (skip) s.skip.textContent = `Play on without ${G.names[gone]}`;
    let say = '';
    if (G.anim) say = s.say.textContent;
    else if (G.mode === 'online' && !G.connected) say = isNear ? lineDown() : four ? '' : net.gone ? 'Left the table' : 'Reconnecting';
    else if (gone !== null && isNear) say = `${G.names[gone]}'s phone has dropped off. ${isHost() ? 'Wait for them, or play on.' : `Waiting for them, or for ${G.names[0]} to play on.`}`;
    else if (isNear || flatNow()) say = status(st, seat, G.names);
    else if (!four && actor === seat && st.phase === 'play') say = 'On strike';
    if (isNear && canStrike(seat) && G.strokes < 2 && say.length < 60) say = `${say} Place the striker with the slider, pull back on the board and let go.`.trim();
    if (s.say.textContent !== say) { s.say.textContent = say; s.say.classList.toggle('long', say.length > 100); }
    s.clock.hidden = !st.clock || (four && !isNear);
    s.seatBox.classList.toggle('on', st.phase !== 'over' && (seat === null ? actor !== near && !trio : actor === seat));
    s.say.classList.toggle('quiet', !isNear && say === 'On strike');       // the lit edge says it
  }
  table.labels = four ? [1, 2, 3].map((turn) => {
    const seat = (near + turn) % 4;
    return { turn, text: G.names[seat], tint: tint(seat), on: actor === seat, away: isAway(seat) };
  }) : [];
  $('game').classList.toggle('flat', flatNow());
  $('farRail').hidden = !flatNow();
  table.tint = tint((G.anim ? G.anim.before : st).turn);
  $('nearRail').style.setProperty('--who', tint(near)); if (!four) $('farRail').style.setProperty('--who', tint(1 - near));
  makeRoom();
  placeKnobs();
}

/* ---------- rails ---------- */

function buildRail(host, isNear) {
  const groove = el('div', 'groove'), knob = el('div', 'knob');
  knob.style.backgroundImage = discUrl('s');
  host.append(groove, knob);
  let id = null;
  const seat = () => (isNear ? G.nearShown : 1 - G.nearShown);
  const move = (e) => {
    const r = host.getBoundingClientRect(), px = e.clientX - (r.left + r.width / 2);
    setStriker(seat(), (px / railScale(host)) * (isNear ? 1 : -1));      // the far rail faces the far player
  };
  host.addEventListener('pointerdown', (e) => {
    sound.wake();
    if (id !== null || !canStrike(seat())) return;
    id = e.pointerId;
    try { host.setPointerCapture(id); } catch { /* synthetic events */ }
    move(e);
  });
  host.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  const end = (e) => { if (e.pointerId === id) id = null; };
  host.addEventListener('pointerup', end); host.addEventListener('pointercancel', end);
  return { host, groove, knob, seat };
}
let rails = [];

/** CSS px on the rail per board cm: in step with the board above it, unless the rail is too short. */
const railScale = (host) => Math.min(1 / table.cmPerPx, (host.clientWidth - 64) / (BASE_CIRCLE_X * 2)) || 1;

function placeKnobs() {
  for (const r of rails) {
    const seat = r.seat(), px = railScale(r.host);
    r.host.classList.toggle('idle', !canStrike(seat));
    r.groove.style.width = `${BASE_CIRCLE_X * 2 * px + 24}px`;
    r.knob.style.left = `calc(50% + ${G.strikerX[seat] * px}px)`;
  }
}

function setStriker(seat, want) {
  const x = snapStriker(G.st.pieces, placeOf(seat), want);
  if (x === null || x === G.strikerX[seat]) return;
  if (Math.abs(x) === BASE_CIRCLE_X && Math.abs(G.strikerX[seat]) !== BASE_CIRCLE_X) sound.play('set', 60);
  G.strikerX[seat] = x;
  showStriker(); placeKnobs(); sendAim(); redraw();
}

/* ---------- the board ---------- */

function showStriker() {
  const st = G.st;
  if (G.anim) return;
  if (!st || st.phase !== 'play' || G.tween) { table.striker = null; table.aim = null; return; }
  const seat = st.turn;
  table.striker = { ...baseSpot(placeOf(seat), G.strikerX[seat]), a: 0 };
  const a = G.aim;
  table.aim = a && a.power > 0
    ? { ...a, sight: st.biz ? helpOf(st, seat).sight : 0, hit: firstContact(st.pieces, table.striker.x, table.striker.y, a.dx, a.dy) } : null;
}

function showPieces() {
  table.discs = G.st.pieces.filter((p) => p.on).map((p) => ({ ...p, a: G.turns?.[p.id] || 0 }));
}

/** Pull length in CSS px to power, 0 to 1. */
const powerOf = (px) => Math.max(0, Math.min(1, (px - 12) / (table.size * 0.36)));
const speedOf = (power) => MAX_SPEED * (0.07 + 0.93 * power * Math.sqrt(power));

/** On a flat phone the far player's right is the screen's left. */
const facing = (seat) => (seat === G.nearShown ? 1 : -1);
const pull = { id: null }, tap = { id: null };
const board = $('board');
board.addEventListener('pointerdown', (e) => {
  sound.wake();
  if (isBusiness() && !G.anim) Object.assign(tap, { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() });
  const seat = activeSeat();
  if (seat === null || pull.id !== null) return;
  pull.id = e.pointerId; pull.x = e.clientX; pull.y = e.clientY; pull.seat = seat; pull.kind = null;
  try { board.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
  const r = board.getBoundingClientRect(), at = table.toBoard(e.clientX - r.left, e.clientY - r.top);
  if (G.st.phase === 'place') {
    pull.kind = 'place'; pull.gx = G.ghost.x; pull.gy = G.ghost.y;
    if (Math.hypot(at.x - G.ghost.x, at.y - G.ghost.y) > 4 && Math.hypot(at.x, at.y) < 9) { moveGhost(at.x, at.y); pull.gx = at.x; pull.gy = at.y; }
  }
});
board.addEventListener('pointermove', (e) => {
  if (e.pointerId !== pull.id) return;
  if (activeSeat() !== pull.seat) { pull.id = null; return; }
  const px = e.clientX - pull.x, py = e.clientY - pull.y, len = Math.hypot(px, py);
  const c = Math.cos(-table.angle), n = Math.sin(-table.angle);
  const bx = px * c - py * n, by = px * n + py * c;
  if (pull.kind === 'place') { moveGhost(pull.gx + bx * table.cmPerPx, pull.gy + by * table.cmPerPx); return; }
  // A finger on the board only ever aims. The striker moves with the slider.
  if (!pull.kind && len > 9) { pull.kind = 'aim'; if (isBusiness()) paintBusiness(); }      // price tags step aside
  if (pull.kind === 'aim') {
    const power = powerOf(len);
    G.aim = power > 0 ? { dx: -bx / len, dy: -by / len, power } : null;
    showStriker(); sendAim(); redraw();
  }
});
/** Business: a short, still tap looks at a place. It never strikes: a strike needs a pull. */
board.addEventListener('pointerup', (e) => {
  if (e.pointerId !== tap.id) return;
  tap.id = null;
  if (!isBusiness() || G.anim || G.st.phase !== 'play' || (pull.id === e.pointerId && pull.kind === 'aim') || Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 8 || performance.now() - tap.t > 600) return;
  const r = board.getBoundingClientRect(), at = table.toBoard(e.clientX - r.left, e.clientY - r.top), p = tapped(at.x, at.y);
  if (p) desk.inspect(p.id);
});
board.addEventListener('pointerup', (e) => {
  if (e.pointerId !== pull.id) return;
  pull.id = null;
  if (pull.kind === 'aim' && G.aim && canStrike(pull.seat)) strike(pull.seat, G.aim);
  else { G.aim = null; showStriker(); sendAim(true); if (isBusiness()) paintBusiness(); redraw(); }
});
board.addEventListener('pointercancel', (e) => {
  if (e.pointerId !== pull.id) return;
  pull.id = null; G.aim = null;
  if (G.st) { showStriker(); redraw(); }
});
board.addEventListener('contextmenu', (e) => e.preventDefault());

const keys = { angle: 0, power: 0.5 };
board.addEventListener('keydown', (e) => {
  const seat = activeSeat();
  if (seat === null) return;
  const s = facing(seat), k = e.key.length === 1 ? e.key.toLowerCase() : e.key, fine = e.shiftKey ? 0.25 : 1;
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
  if (G.st.phase === 'place') {
    const c = Math.cos(-table.angle), n = Math.sin(-table.angle);
    if (arrows) moveGhost(G.ghost.x + (arrows[0] * c - arrows[1] * n) * 0.4 * fine, G.ghost.y + (arrows[0] * n + arrows[1] * c) * 0.4 * fine);
    else if (k === 'Enter') putDown(); else return;
    e.preventDefault(); return;
  }
  if (k === 'ArrowLeft' || k === 'ArrowRight') {
    const dir = arrows[0] * s, x = G.strikerX[seat];
    if (Math.abs(x) === BASE_CIRCLE_X && x * dir < 0) setStriker(seat, -dir * BASE_FREE_X);
    else setStriker(seat, Math.abs(x) >= BASE_FREE_X && x * dir > 0 ? dir * BASE_CIRCLE_X : x + dir * 0.5 * fine);
  } else if (k === 'a') keys.angle -= 0.02 * fine;
  else if (k === 'd') keys.angle += 0.02 * fine;
  else if (k === 'ArrowUp') keys.power = Math.min(1, keys.power + 0.04);
  else if (k === 'ArrowDown') keys.power = Math.max(0.04, keys.power - 0.04);
  else if (k === 'Enter' || k === ' ') {
    e.preventDefault(); sound.wake();
    if (G.aim) strike(seat, G.aim);
    return;
  } else return;
  e.preventDefault();
  const ahead = fromPlace(placeOf(seat), Math.sin(keys.angle), -Math.cos(keys.angle));
  G.aim = { dx: ahead.x, dy: ahead.y, power: keys.power };
  showStriker(); sendAim(); redraw();
});

/* ---------- making a move ---------- */

function strike(seat, aim) {
  const v = speedOf(aim.power);
  if (!strikerSpotLegal(G.st.pieces, placeOf(seat), G.strikerX[seat])) return;
  const shot = { ...baseSpot(placeOf(seat), G.strikerX[seat]), vx: aim.dx * v, vy: aim.dy * v };
  if (isBusiness()) shot.grip = helpOf(G.st, seat).grip;
  const after = R.applyStroke(G.st, strokeResult(runToRest(makeWorld(G.st.pieces, shot))));
  G.strokes += 1; store.set('strokes', G.strokes);
  tell({ k: 'shot', shot, st: after });
  showStroke(shot, after);
}

/** Any move without a stroke: placing a due, the next board, conceding, and so on. */
function act(after) {
  if (!after) return;
  tell({ k: 'act', st: after });
  settle(after);
}

function showStroke(shot, after) {
  const before = G.st;
  G.anim = { world: makeWorld(before.pieces, shot), before, after, late: 0 };
  G.st = after;
  G.aim = null; table.aim = null; G.clock = null;
  save();
  sound.play('flick', Math.hypot(shot.vx, shot.vy));
  paintUi();
  if (document.hidden) finishStroke(); else redraw();
}

function finishStroke() {
  const { world, after } = G.anim;
  if (world.moving) runToRest(world);
  G.turns = {};
  for (const o of world.bodies) G.turns[o.id] = o.a;
  G.anim = null;
  sound.slide(0);
  settle(after);
  drainInbox();
  keepTable();
}

/** Show a state with nothing moving, then hand over to whoever acts next. */
function settle(st) {
  const old = G.st, struck = !!G.anim;
  G.st = st;
  G.anim = null; G.aim = null; G.ghost = null; G.clock = null;
  save();
  const freshBoard = !st.broken && st.pieces.every((p) => p.on) && ['break', 'replay'].includes(st.log[0]?.t);
  if (freshBoard) { G.strikerX = [0, 0, 0, 0]; G.turns = {}; closeSheet('result'); }
  if (st.phase === 'play' && old && old.phase !== 'play') closeSheet('result');
  if (st.phase === 'place') {
    const spot = anyDueSpot(st.pieces, fromPlace(placeOf(st.placing), 0, -BASE_Y));
    G.ghost = { ...spot, ok: true, c: st.pieces[st.toPlace[0]].c };
  }
  aimTheView();
  showPieces();
  if (freshBoard && !calm.matches) rackUp();
  if (st.phase === 'play') {
    const x = snapStriker(st.pieces, placeOf(st.turn), G.strikerX[st.turn]);
    if (x === null) {                                  // Law 142
      if (G.mode === 'local' || G.seat === st.turn) act(R.replayBoard(st));
      return;
    }
    G.strikerX[st.turn] = x;
  }
  table.ghost = st.phase === 'place' ? G.ghost : null;
  if (st.biz && old && (struck || old.seq < st.seq)) businessNews(st);
  showStriker();
  paintUi();
  if (['boardEnd', 'gameEnd', 'matchEnd'].includes(st.phase)) { clearTimeout(G.sheetTimer); G.sheetTimer = setTimeout(showResult, st.log[0]?.t === 'concede' ? 0 : 650); }
  redraw();
}

function rackUp() {
  G.tween = { t: 0, men: table.discs.map((d) => ({ d, tx: d.x, ty: d.y, fx: d.x * 5.2, fy: d.y * 5.2, wait: 0.012 * d.id })) };
  for (const m of G.tween.men) { m.d.x = m.fx; m.d.y = m.fy; }
}

const angleOf = (seat) => placeOf(seat) * Math.PI / 2;
function aimTheView() {
  G.nearWas = nearSeat();
  let target = angleOf(G.nearWas);
  const jump = G.nearShown === undefined || calm.matches || G.mode === 'online';
  if (jump) { table.angle = target; G.nearShown = G.nearWas; } else if (G.nearShown !== G.nearWas) {
    if (seats() === 4) while (target - table.angle > Math.PI * 1.01) target -= Math.PI * 2;        // the short way round
    if (seats() === 4) while (target - table.angle < -Math.PI * 1.01) target += Math.PI * 2;
    G.viewTo = target;
  }
  const who = G.st.phase === 'place' ? G.st.placing : G.st.turn;
  const at = fromPlace((placeOf(G.nearWas) - placeOf(who) + 4) % 4, 0, 1);      // the lamp leans over them
  G.lampTo = { x: -at.x || 0, y: at.y };
  if (jump && calm.matches) { table.lamp = G.lampTo.y; table.lampX = G.lampTo.x; }
}

function moveGhost(x, y) {
  const lim = 6.95, d = Math.hypot(x, y);
  if (d > lim) { x *= lim / d; y *= lim / d; }
  G.ghost = { ...G.ghost, x, y, ok: dueSpotLegal(G.st.pieces, x, y) };
  table.ghost = G.ghost;
  const s = G.st.placing === G.nearShown ? strips.near : strips.far;
  s.put.disabled = !G.ghost.ok;
  sendAim(); redraw();
}
function putDown() {
  if (!G.ghost?.ok || activeSeat() === null) return;
  sound.wake(); sound.play('set', 100);
  act(R.applyPlacement(G.st, G.ghost.x, G.ghost.y));
}

/* ---------- the frame loop: runs only while something is changing ---------- */

let raf = 0, lastT = 0;
function redraw() { if (!raf && !document.hidden) { lastT = 0; raf = requestAnimationFrame(frame); } }

function frame(now) {
  raf = 0;
  const dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 1 / 60;
  lastT = now;
  let busy = table.tick(dt);
  if (table.marks && marks.tick(dt)) busy = true;

  if (G.tween) {
    const w = G.tween;
    w.t += dt;
    let left = false;
    for (const m of w.men) {
      const p = Math.max(0, Math.min(1, (w.t - m.wait) / 0.5)), e = 1 - (1 - p) ** 3;
      m.d.x = m.fx + (m.tx - m.fx) * e; m.d.y = m.fy + (m.ty - m.fy) * e; m.d.a = (1 - e) * 5;
      if (p < 1) left = true;
      else if (!m.done) { m.done = true; sound.play('disc', 40); }
    }
    if (!left) { G.tween = null; showPieces(); showStriker(); paintUi(); drainInbox(); keepTable(); }
    busy = true;
  } else if (G.anim) {
    busy = true;
    const A = G.anim, events = [];
    A.late += dt;
    let going = true;
    while (A.late >= DT && going) { going = step(A.world, events); A.late -= DT; }
    let top = 0, dropped = false;
    for (const e of events) {
      if (e.type === 'pocket') {
        const c = e.id === 's' ? 's' : A.before.pieces[e.id].c;
        table.falls.push({ id: e.id, c, x: e.x, y: e.y, vx: e.vx, vy: e.vy, a: e.a, pocket: e.pocket, t: 0 });
        navigator.vibrate?.(12);
        dropped = true;
        if (isBusiness()) pocketNews(e, c);
      } else if (e.power > 45 && !calm.matches) table.puff(e.x, e.y, e.power);
      sound.play(e.type, e.power);
    }
    table.discs = [];
    table.striker = null;
    for (const o of A.world.bodies) {
      const v = o.vx * o.vx + o.vy * o.vy;
      if (!o.in && v > top) top = v;
      if (o.in) continue;
      if (o.id === 's') table.striker = { x: o.x, y: o.y, a: o.a };
      else table.discs.push({ id: o.id, c: A.before.pieces[o.id].c, x: o.x, y: o.y, a: o.a + (G.turns?.[o.id] || 0) });
    }
    sound.slide(Math.sqrt(top));
    if (dropped) paintUi();
    if (!going) {
      A.rest = (A.rest || 0) + dt;
      if (A.rest > (A.world.pocketed.length ? 0.45 : 0.22)) {
        for (const o of A.world.bodies) o.a += G.turns?.[o.id] || 0;
        finishStroke();
      }
    }
  }

  if (G.viewTo !== undefined && !G.anim) {
    const d = G.viewTo - table.angle;
    if (G.turnFrom === undefined) { G.turnFrom = table.angle; G.turnT = 0; }
    G.turnT = Math.min(1, G.turnT + dt / 0.6);
    const e = G.turnT < 0.5 ? 4 * G.turnT ** 3 : 1 - (-2 * G.turnT + 2) ** 3 / 2;
    table.angle = G.turnFrom + (G.viewTo - G.turnFrom) * e;
    if (G.turnT > 0.5 && G.nearShown !== G.nearWas) { G.nearShown = G.nearWas; strips.near.filled = strips.far.filled = -1; paintUi(); }
    if (G.turnT >= 1 || Math.abs(d) < 1e-4) { table.angle = angleOf(G.nearWas); G.viewTo = G.turnFrom = undefined; paintUi(); }
    busy = true;
  }
  if (G.lampTo !== undefined && !G.anim) {
    const dx = G.lampTo.x - table.lampX, dy = G.lampTo.y - table.lamp, e = Math.min(1, dt * 5);
    if (Math.abs(dx) + Math.abs(dy) > 0.004) { table.lampX += dx * e; table.lamp += dy * e; busy = true; } else { table.lampX = G.lampTo.x; table.lamp = G.lampTo.y; }
  }
  table.draw();
  if (busy) raf = requestAnimationFrame(frame); else lastT = 0;
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancelAnimationFrame(raf); raf = 0;
    if (G.tween) { G.tween = null; showPieces(); }
    if (G.anim) finishStroke();
  } else { redraw(); keepAwake(); }
});

/* ---------- shot clock (Law 50) ---------- */

let clockAt = 0;
setInterval(() => {
  const now = performance.now(), dt = now - clockAt; clockAt = now;
  const st = G.st;
  if (!st?.clock || document.body.dataset.screen !== 'game') return;
  const running = st.phase === 'play' && !G.anim && !G.tween && G.viewTo === undefined
    && (G.mode === 'local' || G.connected) && missing() === null && !document.querySelector('dialog[open]');
  if (running) {
    G.clock = (G.clock ?? R.CLOCK_SECONDS * 1000) - Math.min(dt, 500);
    if (G.clock <= 0 && canStrike(st.turn)) { pull.id = null; act(R.applyTimeout(st)); return; }
  }
  const four = seats() === 4;                    // with four, the near strip shows whoever's clock is running
  for (const [s, seat] of [[strips.near, four ? st.turn : G.nearShown], [strips.far, 1 - G.nearShown]]) {
    const share = st.turn === seat && st.phase === 'play' ? Math.max(0, (G.clock ?? R.CLOCK_SECONDS * 1000) / (R.CLOCK_SECONDS * 1000)) : 0;
    s.bar.style.transform = `scaleX(${share})`;
  }
}, 100);

/* ---------- sheets ---------- */

const openSheet = (id) => { const d = $(id); if (!d.open) d.showModal(); };
const closeSheet = (id) => { const d = $(id); if (d.open) d.close(); };
document.addEventListener('click', (e) => {
  const o = e.target.closest?.('[data-open]'), c = e.target.closest?.('[data-close]');
  if (o) { closeSheet('menu'); openSheet(o.dataset.open); }
  if (c) c.closest('dialog').close();
});

function showResult() {
  const st = G.st;
  if (!st || !['boardEnd', 'gameEnd', 'matchEnd'].includes(st.phase) || G.anim) return;
  const { title, why } = boardResult(st, G.mode === 'online' ? G.seat : null, G.names);
  $('resultTitle').textContent = title;
  $('resultWhy').textContent = why;
  const kind = R.kindOf(st), sides = st.scores.map((_, i) => i), mine = R.sideOf(st, G.nearShown);
  const total = (side) => (kind === 'race' ? (st.bestOf > 1 ? st.games[side] : 9 - R.left(st, side)) : st.scores[side]);
  const best = Math.max(...sides.map(total));
  if (R.isSolo(st)) sides.sort((a, b) => total(b) - total(a) || (a === mine ? -1 : 0)); else sides.sort((a) => (a === mine ? -1 : 1));
  $('tally').classList.toggle('cash', !!st.biz);
  $('tally').replaceChildren(...sides.map((side) => {
    const d = el('div', total(side) === best && (R.isSolo(st) || total(1 - side) < best) ? 'lead' : '');
    const gain = kind === 'classic' && st.end?.winner === side && st.end.points ? `${st.end.points} from this board` : '';
    const games = st.bestOf > 1 ? (kind === 'race' ? 'of 2 games' : `${st.games[side]} of 2 games`) : '';
    d.append(el('span', '', sideName(st, side, G.names)), el('b', '', st.biz ? money(total(side)) : total(side)), el('small', '', [gain, st.biz ? `${money(st.biz.cash[side])} in cash` : '', games, kind === 'race' && !games ? 'coins' : ''].filter(Boolean).join(', ') || '\u00a0'));
    return d;
  }));
  $('nextBtn').textContent = { boardEnd: 'Next board', gameEnd: 'Next game', matchEnd: 'Play again' }[st.phase];
  closeSheet('menu'); desk.close();
  openSheet('result');
}
$('result').addEventListener('cancel', (e) => e.preventDefault());
$('nextBtn').addEventListener('click', () => {
  if (G.mode === 'online' && !G.connected) { toast(seats() === 4 ? 'Nobody else is at the table right now' : `${G.names[1 - G.seat]} isn't at the table right now`); return; }
  closeSheet('result');
  act(R.next(G.st, Math.floor(Math.random() * seats())));
});
$('resultLeave').addEventListener('click', () => leave());

$('menuBtn').addEventListener('click', () => {
  const b = $('concedeBtn');
  b.dataset.sure = ''; b.textContent = 'Concede this game';
  const free = G.st && R.isSolo(G.st) && seats() === 4;           // then you simply leave
  b.hidden = !G.st || free || ['gameEnd', 'matchEnd'].includes(G.st.phase) || (G.mode === 'online' && !G.connected);
  $('soundBtn').textContent = sound.soundOn() ? 'Turn sound off' : 'Turn sound on';
  openSheet('menu');
});
$('soundBtn').addEventListener('click', () => {
  sound.setSound(!sound.soundOn()); sound.wake();
  $('soundBtn').textContent = sound.soundOn() ? 'Turn sound off' : 'Turn sound on';
});
$('concedeBtn').addEventListener('click', (e) => {
  const b = e.currentTarget;
  if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Tap again to concede'; return; }
  if (G.anim) return;
  closeSheet('menu');
  act(R.concede(G.st, G.mode === 'online' ? G.seat : R.actor(G.st) ?? G.nearShown));
});
$('leaveBtn').addEventListener('click', () => leave());

let toastTimer;
function toast(text) {
  const t = $('toast'); t.textContent = text; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
}

/* ---------- moving between screens ---------- */

function show(screen) {
  document.body.dataset.screen = screen;
  $('game').hidden = screen !== 'game';
  $('home').hidden = screen === 'game';
  $('frontWords').hidden = screen !== 'home';
  $('lobbyWords').hidden = screen !== 'lobby';
  if (screen === 'game') { fit(); keepAwake(); board.focus({ preventScroll: true }); }
  else homeScene();
  if (screen === 'home') offerResume();
}

/** Give the board all the room the names, sliders and messages leave, so nothing is ever pushed
 *  off a short screen. The room kept for them only grows, or the board would jump about. */
const kept = {};
function makeRoom() {
  const game = $('game');
  if (game.hidden) return;
  const thin = () => { if (isBusiness()) desk.books.classList.toggle('thin', desk.list.clientHeight < 84); };
  if (!upright.matches) { game.style.removeProperty('--side'); thin(); return; }
  const tall = (id) => {
    const css = getComputedStyle($(id));
    const box = [...$(id).children].find((c) => !c.hidden);
    return (box === desk?.books ? desk.height() : box.offsetHeight) + parseFloat(css.paddingTop) + parseFloat(css.paddingBottom);
  };
  const need = Math.ceil(tall('far') + tall('near') + $('nearRail').offsetHeight + $('farRail').offsetHeight);
  const key = `${game.clientWidth}x${game.clientHeight}${G.flat}${G.opts.kind}${G.opts.n}`;
  kept[key] = Math.max(kept[key] || 0, need);
  game.style.setProperty('--side', `${Math.max(140, Math.min(game.clientWidth - 4, game.clientHeight - kept[key]))}px`);
  thin();
}

/** How much of the frame shows while playing, in board centimetres: four players have their names on it. */
const EDGE = { slim: 2.9, names: 4.8 };
function fit() {
  makeRoom();
  const s = $('tableWrap').clientWidth;
  if (s) { table.resize(s, seats() === 4 ? EDGE.names : EDGE.slim); placeKnobs(); redraw(); }
}
const watch = new ResizeObserver(fit);
for (const id of ['game', 'tableWrap']) watch.observe($(id));
document.fonts?.ready.then(fit);
window.addEventListener('orientationchange', () => setTimeout(fit, 250));

upright.addEventListener('change', () => {
  if (!G.st || G.mode !== 'local' || !G.flat || G.anim) return;
  G.nearShown = undefined; G.viewTo = G.turnFrom = undefined;
  aimTheView(); paintUi(); fit();
});

let lock = null;
async function keepAwake() {
  if (document.body.dataset.screen !== 'game' || document.hidden) return;
  try { lock = await navigator.wakeLock?.request('screen'); } catch { /* not offered here */ }
}

function save() {
  if (G.mode === 'local') store.set('local', { st: G.st, names: G.names, dyes: G.dyes, flat: G.flat, opts: G.opts });
  else if (G.mode === 'online') saveTable();
}

function enterGame(st) {
  G.nearShown = undefined; G.viewTo = G.turnFrom = undefined; G.tween = G.anim = null; G.turns = {};
  G.strikerX = [0, 0, 0, 0];
  strips.near.filled = strips.far.filled = -1;
  table.falls = []; table.dust = []; table.ghost = null;
  table.lamp = table.lampX = 0;
  $('game').classList.toggle('flat', flatNow());
  $('farRail').hidden = !flatNow();
  marks.floats = []; marks.gold = [];
  show('game');
  settle(st);
  noteFriends();
}

function leave() {
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  if (G.mode === 'local') store.drop('local');
  if (G.mode === 'online') { net.link?.send({ k: 'bye' }); forgetTable(); }
  goHome(true);
}

/** Back to the front page without giving the game up: it can be picked up again. */
function goHome(bye = false) {
  clearTimeout(G.sheetTimer);
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  const link = net.link;
  if (link) {                                          // let a goodbye get out first
    net.closing = new Promise((done) => setTimeout(done, bye ? 400 : 0)).then(() => link.stop());
  }
  net.link = null; net.peer = null; net.code = net.with = net.who = null; net.guests = []; net.inbox = []; net.release?.(); net.release = null;
  G.mode = null; G.st = null; G.anim = G.tween = G.ghost = G.aim = null; G.connected = false; G.here = [];
  sound.slide(0);
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  show('home');
}
window.addEventListener('popstate', () => { if (!location.hash && document.body.dataset.screen !== 'home') goHome(); });

function offerResume() {
  const b = $('resume'), t = store.get('table'), l = store.get('local');
  const online = t && Date.now() - t.at < 864e5 && t.st && t.st.phase !== 'matchEnd' ? t : null;
  const local = l && l.st && l.st.phase !== 'matchEnd' && validState(l.st) ? l : null;
  b.hidden = !online && !local;
  if (online) { b.textContent = (online.st.n === 4) ? 'Back to your table of four' : `Back to your game with ${online.names[1 - online.seat] || 'your friend'}`; b.onclick = () => openTable(online.code); }
  else if (local) {
    b.textContent = local.st.n === 4 ? 'Back to your game of four' : `Back to ${local.names[0]} and ${local.names[1]}`;
    b.onclick = () => { Object.assign(G, { mode: 'local', names: local.names, dyes: validDyes(local.dyes) ? local.dyes : [0, 1, 2, 3], flat: local.flat, opts: local.opts || G.opts }); history.pushState(null, '', '#table'); enterGame(local.st); };
  }
  $('goOnline').classList.toggle('main', b.hidden);
}

/* ---------- setting up ---------- */

const KINDS = {
  classic: {
    says: { 2: 'The full game. Clear your colour, cover the queen, first to 25 points.', 4: 'The full game in pairs. Partners sit opposite and share a colour.' },
    lengths: { board: 'One board', game: 'One game to 25', three: 'Best of three' }, usual: 'game',
  },
  points: {
    says: { 2: 'Any coin counts: black 10, white 20, the queen 50. Most points wins.', 4: 'Everyone for themselves. Any coin counts: black 10, white 20, the queen 50.' },
    lengths: { board: 'One board', boards: 'Three boards' }, usual: 'board',
  },
  business: {
    says: { 2: 'Buy the holes, arrows and circles. A coin that ends on your place is yours. Highest net worth wins.', 4: 'Everyone for themselves. Buy the holes, arrows and circles. A coin that ends on your place is yours.' },
    lengths: { r8: '8 rounds', r12: '12 rounds', r20: '20 rounds' }, usual: 'r12',
  },
  race: {
    says: { 2: 'No queen. First to clear their nine coins wins.', 4: 'No queen, in pairs. First pair to clear their nine coins wins.' },
    lengths: { board: 'One board', three: 'Best of three' }, usual: 'board',
  },
};
const optsFrom = (kind, n, length, clock) => ({
  kind, n, clock, short: kind === 'classic' && length === 'board', bestOf: length === 'three' ? 3 : 1, boards: length === 'boards' ? 3 : 1, rounds: { r8: 8, r20: 20 }[length] || 12,
});
const anySeat = () => Math.floor(Math.random() * G.opts.n);
const gameName = () => `${{ classic: 'Classic', points: 'Points', race: 'Race', business: 'Business' }[G.opts.kind] || 'Classic'} game for ${G.opts.n === 4 ? 'four' : 'two'}`;

let setupFor = 'local', dyes = [0];
/** The colour picker: a row for me, or one for each person when everybody plays on this phone. Taking somebody's colour gives them mine. */
function dyeRows(n = dyes.length) {
  while (dyes.length < n) dyes.push(TINTS.findIndex((_, c) => !dyes.includes(c)));
  dyes.length = n;
  showSwatches($('dyeField'), dyes.map((mine, i) => ({
    label: n > 1 ? cleanName($(`name${i}`).value) || $(`name${i}Label`).textContent.split(',')[0] : 'Your colour', name: `dye${i}`, colours: TINTS, mine,
    pick: (c) => { const was = dyes.indexOf(c); if (was >= 0) dyes[was] = dyes[i]; dyes[i] = c; dyeRows(); },
  })));
}
/** Show only the choices that fit the game being set up. */
function dressSetup() {
  const f = new FormData($('setupForm')), n = Number(f.get('players')), kind = f.get('kind'), K = KINDS[kind];
  const local = setupFor === 'local', guest = setupFor === 'guest', pairs = n === 4 && !R.isSolo({ kind });
  $('gameOptions').hidden = $('matchOptions').hidden = guest;
  $('kindSays').textContent = K.says[n];
  for (const input of document.querySelectorAll('[name=length]')) {
    const label = K.lengths[input.value];
    input.parentElement.hidden = !label;
    if (label) input.nextElementSibling.textContent = label;
  }
  if (dressSetup.kind !== kind) for (const i of document.querySelectorAll('[name=length]')) i.checked = i.value === K.usual;
  dressSetup.kind = kind;
  const labels = !local ? ['Your name'] : n === 2 ? ['First player', 'Second player']
    : ['Player 1', 'Player 2', pairs ? 'Player 3, with player 1' : 'Player 3', pairs ? 'Player 4, with player 2' : 'Player 4'];
  for (let i = 0; i < 4; i++) {
    $(`name${i}Field`).hidden = !labels[i];
    $(`name${i}Label`).textContent = labels[i] || '';
  }
  $('names').classList.toggle('four', local && n === 4);
  $('seatingField').hidden = !local || n === 4 || kind === 'business';
  if (dyes.length !== labels.length) dyeRows(labels.length);
}
$('setupForm').addEventListener('change', dressSetup);
$('names').addEventListener('change', () => dyeRows());

function openSetup(kind) {
  setupFor = kind;
  const online = kind !== 'local';
  $('setupTitle').textContent = kind === 'host' ? 'Set the table' : kind === 'guest' ? 'You\'re invited' : 'Play on this phone';
  $('setupGo').textContent = kind === 'host' ? 'Get the link' : kind === 'guest' ? 'Join the game' : 'Start playing';
  const saved = store.get('names') || {};
  [online ? saved.me || myName() : saved.one, saved.two, saved.three, saved.four].forEach((v, i) => { $(`name${i}`).value = v || ''; });
  const all = store.get('dyes') || {}, was = online ? [all.me] : all.here;
  dyes = Array.isArray(was) && was.length && was.every((c) => isDye(c, TINTS.length)) && new Set(was).size === was.length ? [...was] : [0];
  dressSetup(); dyeRows();
  openSheet('setup');
  $('setup').scrollTop = 0;
}
$('goOnline').addEventListener('click', () => { sound.wake(); openSetup('host'); });
$('goLocal').addEventListener('click', () => { sound.wake(); openSetup('local'); });
$('setupForm').addEventListener('submit', (e) => {
  if (e.submitter?.value === 'cancel') { giveUp(); return; }
  sound.wake();
  const f = new FormData($('setupForm'));
  const given = [0, 1, 2, 3].map((i) => cleanName($(`name${i}`).value));
  const saved = store.get('names') || {};
  if (setupFor !== 'guest') G.opts = optsFrom(f.get('kind'), Number(f.get('players')), f.get('length'), !!f.get('clock'));
  store.set('dyes', { ...(store.get('dyes') || {}), ...(setupFor === 'local' ? { here: dyes } : { me: dyes[0] }) });
  if (setupFor === 'local') {
    G.dyes = deal(dyes.map((c, i) => [i, c]), 4, TINTS.length);
    const [one, two, three, four] = given;
    store.set('names', G.opts.n === 4 ? { ...saved, one, two, three, four } : { ...saved, one, two });
    const usual = G.opts.n === 4 ? ['Player 1', 'Player 2', 'Player 3', 'Player 4'] : ['Player one', 'Player two'];
    G.mode = 'local'; G.names = usual.map((u, i) => given[i] || u);
    G.flat = G.opts.n === 2 && G.opts.kind !== 'business' && f.get('seating') === 'flat';
    history.pushState(null, '', '#table');
    enterGame(R.newMatch({ first: anySeat(), seed: Math.floor(Math.random() * 2 ** 31), ...G.opts }));
  } else {
    store.set('names', { ...saved, me: given[0] }); myName(given[0]);
    if (setupFor === 'host') store.set('opts', { kind: G.opts.kind, length: f.get('length'), clock: G.opts.clock });
    if (setupFor === 'host') hostTable(given[0], dyes[0]); else joinTable(given[0], dyes[0]);
  }
});
function giveUp() { if (setupFor === 'guest' || (net.code && !G.mode)) goHome(); }      // the link they opened goes too
$('setup').addEventListener('cancel', giveUp);

/* ---------- playing by link ---------- */

/** The link to this table. A guest waiting for the person who keeps the game asks them to do so. */
const linkNow = () => roomLink('play', net.code, !isHost());
/** A game has begun: remember who with. */
function noteFriends() {
  if (G.mode !== 'online' || !G.st) return;
  const people = isHost() ? net.guests.map((g) => ({ id: g.me, seat: g.seat })) : [...Array(G.opts.n).keys()].filter((s) => s !== G.seat && net.taken?.[s]).map((seat) => ({ id: net.who?.[seat], seat }));
  played({ room: net.code, lead: isHost(), game: 'carroms', people: people.filter((p) => G.names[p.seat]).map((p) => ({ id: cleanId(p.id, G.names[p.seat]), name: G.names[p.seat] })) });
}
/** One tap on people I've played with: back into our game if it is still on, or a new one in our own room. */
function playWith(f) {
  sound.wake(); if (G.mode) goHome();
  const t = store.get('table'), name = (store.get('names') || {}).me || myName(), dye = (store.get('dyes') || {}).me, wish = isDye(dye, TINTS.length) ? dye : 0, o = store.get('opts') || {};
  if (t?.code === f.room) {
    if (t.st && t.st.phase !== 'matchEnd') { openTable(f.room); return; }
    store.drop('table'); store.drop('table', sessionStorage);
  }
  const kind = KINDS[o.kind] ? o.kind : 'classic', length = Object.keys(KINDS[kind].lengths).find((l) => l === o.length) || KINDS[kind].usual;
  Object.assign(net, { code: f.room, with: f }); G.opts = optsFrom(kind, f.names.length > 1 ? 4 : 2, length, !!o.clock);
  if (f.lead) hostTable(name, wish); else joinTable(name, wish);
}
const showCode = () => { if (location.hash !== `#play=${net.code}`) history[location.hash ? 'replaceState' : 'pushState'](null, '', `#play=${net.code}`); };
/** What a player is called until they say. */
const unnamed = (seat) => (G.opts.n === 4 ? `Player ${seat + 1}` : seat === 0 ? 'Player one' : 'Player two');

function saveTable() {
  if (!net.code) return;
  const rec = {
    code: net.code, seat: G.seat, id: net.id, peerKey: net.peerKey, names: G.names, dyes: G.dyes, opts: G.opts, st: G.st, at: Date.now(),
    guests: net.guests.map(({ seat, id, name, dye, me }) => ({ seat, id, name, dye, me })), said: net.said, wish: net.wish,
  };
  store.set('table', rec, sessionStorage);
  store.set('table', rec);
}
function forgetTable() {
  if (store.get('table')?.code === net.code) store.drop('table');
  store.drop('table', sessionStorage);
  net.code = null;
}

/** One tab per seat: a second tab opened from the same link must join as a new player. */
async function claimSeat(code, id) {
  if (!navigator.locks) return true;
  return new Promise((done) => {
    navigator.locks.request(`carroms:${code}:${id}`, { ifAvailable: true }, (held) => {
      if (!held) { done(false); return undefined; }
      done(true);
      return new Promise((release) => { net.release = release; });
    }).catch(() => done(true));
  });
}

/** `at` is the link that was opened, when there was one. */
async function openTable(code, at = null) {
  let rec = store.get('table', sessionStorage);
  if (rec?.code !== code) rec = store.get('table');
  if (rec?.code === code && (!rec.st || validState(rec.st)) && await claimSeat(code, rec.id)) {
    // Tables saved before four could play kept their one guest differently.
    const guests = rec.guests || (rec.seat === 0 && rec.peerKey ? [{ seat: 1, id: rec.peerKey, name: rec.names[1] }] : []);
    Object.assign(net, { code, id: rec.id, peerKey: rec.peerKey, said: rec.said || '', wish: rec.wish, guests: guests.map((g) => ({ ...g, peer: null, gone: false })) });
    Object.assign(G, { mode: 'online', seat: rec.seat, names: rec.names, dyes: validDyes(rec.dyes) ? rec.dyes : [0, 1, 2, 3], opts: { kind: 'classic', n: 2, ...rec.opts }, flat: false, st: null });
    if (location.hash !== `#play=${code}`) history.pushState(null, '', `#play=${code}`);
    startLink();
    if (rec.st) { enterGame(rec.st); } else showLobby();
    return;
  }
  const f = friendsIn(code);
  if (f && at) { playWith(f); return; }
  net.code = code;
  openSetup(at && leads(at) ? 'host' : 'guest');
}

async function hostTable(name, wish) {
  Object.assign(net, { code: net.code || newCode(), id: newCode(), peerKey: null, guests: [], said: name, wish });
  Object.assign(G, { mode: 'online', seat: 0, flat: false, st: null });
  nameSeats();
  await claimSeat(net.code, net.id);
  showCode();
  saveTable(); startLink(); showLobby();
}

async function joinTable(name, wish) {
  Object.assign(net, { id: newCode(), peerKey: null, guests: [], said: name, wish });
  // The host says which seat, and what the game is.
  Object.assign(G, { mode: 'online', seat: 1, names: ['Your friend', name || 'Player two'], flat: false, st: null, opts: { kind: 'classic', n: 2, bestOf: 1, clock: false } });
  await claimSeat(net.code, net.id);
  showCode(); startLink(); showLobby();
}

async function startLink() {
  const code = net.code;
  net.peer = null; net.gone = false; net.inbox = []; net.trouble = null; net.since = Date.now(); G.connected = false; G.here = [];
  if (net.link) { net.closing = net.link.stop(); net.link = null; }
  await net.closing;
  if (net.code !== code || G.mode !== 'online' || net.link) return;   // they moved on meanwhile
  net.link = new Link(code, {
    onUp: (peer) => { if (!isHost()) net.link.send({ k: 'hello', id: net.id, seat: G.seat, name: net.said, dye: net.wish, me: myId(), st: G.st || null }, peer); },
    onDown: (peer) => {
      if (isHost()) {
        const g = net.guests.find((x) => x.peer === peer);
        if (g) { g.peer = null; tellTable(); }
      } else if (peer === net.peer) { net.peer = null; setConnected(false); }
    },
    onMsg: receive,
    onTrouble: (kind) => { net.trouble = kind; lobbyWords(); },
  });
}

/** Send to the host, or as the host to every guest. */
const tell = (msg, but = null) => {
  if (G.mode !== 'online' || !net.link) return;
  const to = isHost() ? net.guests.filter((g) => g.peer && g.peer !== but).map((g) => g.peer) : net.peer;
  if (to?.length) net.link.send(msg, to);
};

let aimSent = 0, aimLater = 0;
function sendAim(now = false) {
  if (G.mode !== 'online' || !G.connected) return;
  const wait = 50 - (performance.now() - aimSent);
  clearTimeout(aimLater);
  if (wait > 0 && !now) { aimLater = setTimeout(() => sendAim(true), wait); return; }
  aimSent = performance.now();
  tell({ k: 'aim', s: G.seat, seq: G.st.seq, x: G.strikerX[G.seat], a: G.aim, g: G.ghost ? [G.ghost.x, G.ghost.y] : null });
}

/** The newest state heard of, which the screen may still be catching up to. */
const newest = () => net.inbox.at(-1)?.st || G.st;
const sameGame = (st) => R.seatsOf(st) === G.opts.n && R.kindOf(st) === G.opts.kind;

function receive(m, peer) {
  if (isHost()) {
    if (m.k === 'hello') { seatGuest(m, peer); return; }
    if (m.k === 'dye') { const g = net.guests.find((x) => x.peer === peer); if (g && isDye(m.c, TINTS.length) && !othersHave(g.seat).includes(m.c)) { g.dye = m.c; nameSeats(); tellTable(); } return; }
    const g = net.guests.find((x) => x.peer === peer);
    if (!g) return;
    if (m.k === 'bye') { g.gone = true; g.peer = null; tellTable(); return; }
    if (m.k === 'aim') { if (m.s === g.seat) { tell(m, peer); watchAim(m); } return; }
    if (!takeMove(m)) return;
    const now = newest();
    if (m.k === 'shot' && now?.phase === 'play' && now.turn === g.seat && m.st.seq === now.seq && ['away', 'back'].includes(now.log[0]?.t)) {
      // They struck just as someone came or went. Nothing on the board moved, so the stroke still counts.
      m = { k: 'shot', shot: m.shot, st: R.applyStroke(now, strokeResult(runToRest(makeWorld(now.pieces, m.shot)))) };
      tell(m); net.inbox.push(m); drainInbox();
      return;
    }
    if (!now || m.st.seq <= now.seq) return;             // the host settles ties: its own move stands
    if (m.k === 'shot' && m.st.seq === now.seq + 1 && (now.phase !== 'play' || now.turn !== g.seat)) return;
    tell(m, peer);
  } else {
    if (m.k === 'table') { takeTable(m, peer); return; }
    if (peer !== net.peer) { if (m.k === 'full' && !net.peer) { net.trouble = 'full'; lobbyWords(); } return; }
    if (m.k === 'bye') { net.gone = true; setConnected(false); return; }
    if (m.k === 'aim') { watchAim(m); return; }
    if (!takeMove(m)) return;
  }
  net.inbox.push(m);
  drainInbox();
}
const takeMove = (m) => (m.k === 'act' || (m.k === 'shot' && validShot(m.shot))) && validState(m.st) && sameGame(m.st);

/** Host: a guest says hello. Known faces get their own seat back; a new one gets an empty seat, or
 *  one whose player has dropped off. Anyone else with the link never sees the game. */
function seatGuest(m, peer) {
  if (typeof m.id !== 'string' || m.id.length > 40 || (m.st && !(validState(m.st) && sameGame(m.st)))) return;
  let g = net.guests.find((x) => x.id === m.id);
  if (!g) {
    let seat = 1;
    while (seat < G.opts.n && net.guests.some((x) => x.seat === seat)) seat++;
    if (seat === G.opts.n) {
      const left = net.guests.filter((x) => !x.peer).sort((a, b) => Number(b.gone) - Number(a.gone))[0];
      if (!left) { net.link.send({ k: 'full' }, peer); return; }
      seat = left.seat;
      net.guests = net.guests.filter((x) => x !== left);
    }
    g = { id: m.id, seat };
    net.guests.push(g);
  }
  Object.assign(g, { peer, gone: false, name: cleanName(m.name), me: cleanId(m.me, cleanName(m.name)) });
  if (isDye(m.dye, TINTS.length)) g.dye ??= m.dye;
  net.trouble = null;
  // Whoever is behind catches up: usually the guest, now and then the host.
  const now = newest();
  if (m.st && (!now || m.st.seq > now.seq)) { net.inbox.push({ k: 'act', st: m.st }); tell({ k: 'act', st: m.st }, peer); }
  nameSeats();
  if (!G.st && !net.inbox.length && G.opts.n === 2) enterGame(R.newMatch({ first: anySeat(), seed: Math.floor(Math.random() * 2 ** 31), ...G.opts }));
  tellTable();
  drainInbox();
}

/** Colours that somebody else at the table has. */
const othersHave = (seat) => [...Array(G.opts.n).keys()].filter((s) => s !== seat && (s === 0 || net.taken?.[s])).map((s) => G.dyes[s]);

/** Host: what everyone is called, and their colour. Two of the same name get numbers. */
function nameSeats() {
  const names = [];
  for (let seat = 0; seat < G.opts.n; seat++) {
    const g = net.guests.find((x) => x.seat === seat);
    const base = (seat === 0 ? net.said : g?.name) || (seat && !g && !G.st && G.opts.n === 2 ? 'Your friend' : unnamed(seat));
    let name = base;
    for (let i = 2; names.includes(name); i++) name = `${base} ${i}`;
    names.push(name);
  }
  G.names = names;
  G.dyes = deal([[0, net.wish], ...net.guests.map((g) => [g.seat, g.dye])], 4, TINTS.length);
}

/** Host: tell each guest who is at the table, and where the game has got to. */
function tellTable() {
  if (!isHost() || G.mode !== 'online') return;
  G.here = Array.from({ length: G.opts.n }, (_, s) => s === 0 || net.guests.some((g) => g.seat === s && !!g.peer));
  const taken = Array.from({ length: G.opts.n }, (_, s) => s === 0 || net.guests.some((g) => g.seat === s));
  const who = taken.map((_, s) => (s ? net.guests.find((x) => x.seat === s)?.me || null : myId()));
  for (const g of net.guests) {
    if (g.peer) net.link.send({ k: 'table', id: net.id, who, seat: g.seat, names: G.names, dyes: G.dyes, here: G.here, taken, opts: G.opts, st: newest() || null }, g.peer);
  }
  net.taken = taken;
  if (G.opts.n === 2) net.gone = !!net.guests[0]?.gone;
  saveTable();
  setConnected(net.guests.some((g) => g.peer));
  keepTable();
}

/** Host, between strokes: leave out players who have left, and bring back those who return. */
function keepTable() {
  if (G.mode !== 'online' || !isHost() || !G.st?.away || G.anim || G.tween || net.inbox.length || G.st.phase === 'matchEnd') return;
  for (const g of net.guests) {
    const st = g.peer && G.st.away[g.seat] ? R.comeBack(G.st, g.seat) : g.gone && !G.st.away[g.seat] ? R.leaveOut(G.st, g.seat) : null;
    if (st) { act(st); return keepTable(); }
  }
}

/** Guest: the host says who sits where. */
function takeTable(m, peer) {
  if (net.peer && net.peer !== peer && net.peerKey !== m.id) return;
  const n = m.opts?.n, ok = [2, 4].includes(n) && ['classic', 'points', 'race', 'business'].includes(m.opts.kind)
    && Number.isInteger(m.seat) && m.seat > 0 && m.seat < n && typeof m.id === 'string'
    && [m.names, m.here, m.taken].every((a) => Array.isArray(a) && a.length === n);
  if (!ok) return;
  const { kind, short, bestOf, boards, clock, rounds } = m.opts;
  net.peer = peer; net.peerKey = m.id; net.gone = false; net.trouble = null;
  net.taken = m.taken.map(Boolean); net.who = Array.isArray(m.who) ? m.who : null;
  const moved = G.st && G.seat !== m.seat;
  Object.assign(G, { seat: m.seat, opts: { kind, n, short: !!short, bestOf: bestOf === 3 ? 3 : 1, boards: boards === 3 ? 3 : 1, clock: !!clock, rounds: [8, 12, 20].includes(rounds) ? rounds : 12 }, here: m.here.map(Boolean) });
  G.names = m.names.map((v, i) => cleanName(v) || unnamed(i));
  if (validDyes(m.dyes)) G.dyes = m.dyes;
  const now = newest();
  G.connected = true;
  if (m.st && validState(m.st) && sameGame(m.st)) {
    if (!now || moved) enterGame(m.st);
    else if (document.body.dataset.screen !== 'game') enterGame(m.st.seq >= now.seq ? m.st : now);
    else if (m.st.seq > now.seq) net.inbox.push({ k: 'act', st: m.st });
  }
  saveTable();
  setConnected(true);
  drainInbox();
}

function setConnected(v) {
  const was = G.connected;
  G.connected = v;
  if (!v) { pull.id = null; G.aim = null; }
  if (G.st && !G.anim && (v !== was || !v)) { showStriker(); redraw(); }
  paintUi(); redraw();
  lobbyWords();
}

/** Show whoever is on strike sliding and aiming, as they do it. */
function watchAim(m) {
  const st = G.st, seat = m.s;
  if (!st || seat === G.seat || G.anim || G.tween || m.seq !== st.seq || R.actor(st) !== seat) return;
  const ok = (v, lim) => typeof v === 'number' && Math.abs(v) <= lim;
  if (st.phase === 'place') {
    if (Array.isArray(m.g) && ok(m.g[0], 9) && ok(m.g[1], 9)) { table.ghost = { ...G.ghost, x: m.g[0], y: m.g[1], ok: true }; redraw(); }
    return;
  }
  if (!ok(m.x, 22)) return;
  G.strikerX[seat] = m.x;
  G.aim = m.a && ok(m.a.dx, 1.01) && ok(m.a.dy, 1.01) && ok(m.a.power, 1) ? { dx: m.a.dx, dy: m.a.dy, power: m.a.power } : null;
  showStriker(); redraw();
}

function drainInbox() {
  while (net.inbox.length && !G.anim && !G.tween) {
    const m = net.inbox.shift(), mine = G.st;
    if (!mine) { enterGame(m.st); setConnected(G.connected); continue; }
    // The host settles the rare tie, when two people moved at the same moment.
    if (m.st.seq < mine.seq) continue;
    if (m.st.seq === mine.seq && (isHost() || JSON.stringify(m.st) === JSON.stringify(mine))) continue;
    if (m.k === 'shot' && m.st.seq === mine.seq + 1 && mine.phase === 'play') {
      // Leave their striker where they had it: board to base line, the inverse of baseSpot.
      const back = fromPlace((4 - placeOf(mine.turn)) % 4, m.shot.x, m.shot.y);
      G.strikerX[mine.turn] = back.x;
      showStroke(m.shot, m.st);
    } else settle(m.st);
  }
}

function showLobby() { show('lobby'); lobbyWords(); }
function lobbyWords() {
  if (document.body.dataset.screen !== 'lobby') return;
  const host = isHost(), four = G.opts.n === 4, seated = host || G.connected;
  const inn = four ? G.here.filter(Boolean).length || 1 : 0;
  const ready = host && four && inn === 4, again = net.with && (host ? !four || inn < 2 : !seated) ? waitWords(net.with, host) : null;
  $('lobbyWords').classList.toggle('table4', four && seated);
  $('lobbyTitle').textContent = again ? again.title : host ? (ready ? 'Everyone is here' : four ? 'Send your friends this link' : 'Send your friend this link') : seated && four ? 'You\'re at the table' : 'Taking your seat';
  $('lobbyText').textContent = again ? (host ? `${gameName()}.` : '') : four && seated ? `${gameName()}. ${ready ? '' : host ? 'The same link works for all three.' : `${G.names[0]} starts when everyone is here.`}`.trim()
    : host ? 'The game starts on both phones as soon as they open it and join.' : 'Finding your friend\'s phone.';
  $('lobbyLink').hidden = (!host && !again) || ready;
  if (host || again) $('shareUrl').textContent = linkNow();
  $('lobbySeats').hidden = !(four && seated);
  if (four && seated) {
    const pairs = !R.isSolo(G.opts);
    const seat = (i) => {
      const there = i === 0 && host ? true : !!G.here[i], taken = i === 0 || net.taken?.[i];
      const li = el('li', there ? 'in' : '');
      const b = el('b', '', taken ? `${G.names[i]}${i === G.seat ? ' (you)' : ''}` : 'Empty seat'); if (taken) b.prepend(dot(i));
      li.append(b, el('small', '', there ? 'here' : taken ? 'dropped off' : ''));
      return li;
    };
    const order = pairs ? [[0, 2], [1, 3]] : [[0, 1, 2, 3]];
    $('lobbySeats').replaceChildren(...order.map((group, i) => {
      const box = el('div'), ul = el('ul');
      if (pairs) box.append(el('h3', '', i ? 'Second pair' : 'First pair'));
      ul.append(...group.map(seat)); box.append(ul);
      return box;
    }));
  }
  $('lobbyDyes').hidden = !(four && seated);
  if (four && seated) {
    showSwatches($('lobbyDyes'), [{ label: 'Your colour', name: 'lobbyDye', colours: TINTS, mine: G.dyes[G.seat], closed: othersHave(G.seat), pick: (c) => {
      net.wish = c; store.set('dyes', { ...(store.get('dyes') || {}), me: c });
      if (host) { nameSeats(); tellTable(); } else tell({ k: 'dye', c });
    } }]);
  }
  $('lobbyStart').hidden = !(host && four && inn >= 3);
  $('lobbyStart').textContent = inn === 4 ? 'Start the game' : 'Start with three';
  $('lobbySwap').hidden = !(host && four && inn >= 3 && !R.isSolo(G.opts));
  const waited = Date.now() - (net.since || 0);
  let w = host ? 'Waiting for your friend. You can switch apps to send the link, then come back here.' : 'This usually takes a few seconds.';
  if (four && host) w = inn === 4 ? '' : inn === 3 ? (R.isSolo(G.opts) ? 'One seat is empty. Someone can still join with the link once you\'ve started.' : 'One seat is empty. Their partner plays for both until someone joins.') : `Waiting for ${inn === 1 ? 'three' : 'two'} friends. You can switch apps to send the link, then come back here.`;
  else if (four && seated) w = inn === 4 ? `Waiting for ${G.names[0]} to start.` : `Waiting for ${inn === 3 ? 'one more' : 'two more'}.`;
  if (again) w = again.wait;
  if (net.trouble === 'full') w = 'This table is full. Ask your friend for a new link.';
  else if (net.trouble === 'unsupported') w = 'This browser can\'t make a direct connection. Open the link in Chrome, Edge, Firefox or Safari.';
  else if (net.trouble === 'blocked' && !seated) w = 'Your phones found each other, but a network is blocking the direct line. Switch one phone between Wi-Fi and mobile data, then open the link again.';
  else if (!host && !seated && waited > 25000) w = 'Still looking. Ask your friend to keep the game open on their screen. If that doesn\'t help, switch one phone between Wi-Fi and mobile data.';
  $('lobbyWait').textContent = w;
}
setInterval(lobbyWords, 3000);
$('lobbyStart').addEventListener('click', () => {
  if (!isHost() || G.st || G.here.filter(Boolean).length < 3) return;
  sound.wake();
  enterGame(R.newMatch({ first: anySeat(), seed: Math.floor(Math.random() * 2 ** 31), ...G.opts, away: G.here.map((h) => !h) }));
  tellTable();
});
$('lobbySwap').addEventListener('click', () => {                 // a new partner for the host each time
  for (const g of net.guests) g.seat = (g.seat % 3) + 1;
  nameSeats(); tellTable();
});
$('lobbyLeave').addEventListener('click', () => { net.link?.send({ k: 'bye' }); forgetTable(); goHome(true); });
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(linkNow()); toast('Link copied'); } catch {
    getSelection().selectAllChildren($('shareUrl')); toast('Press and hold the link to copy it');
  }
});
$('share').addEventListener('click', async () => {
  const data = { title: 'Carroms', text: net.said ? `${net.said} wants to play carrom with you.` : 'Come and play a board of carrom.', url: linkNow() };
  if (!navigator.share) { $('copy').click(); return; }
  try { await navigator.share(data); } catch { /* they closed the share sheet */ }
});

/* ---------- the front page board, which breaks once as you arrive ---------- */

const homeTable = new Table($('homeBoard'));
homeTable.onArt = () => { if (homeTable.discs.length) homeTable.draw(); };
let homeRun = 0;
function homeScene() {
  const box = $('homeBoard').parentElement.getBoundingClientRect();
  if (!box.width) return;
  const wide = innerWidth > innerHeight && innerWidth >= 640;
  const size = Math.round(wide ? Math.min(box.height * 0.98, box.width * 1.08) : Math.min(Math.max(box.width * 1.12, box.height * 1.1), 760));
  $('homeBoard').style.width = $('homeBoard').style.height = `${size}px`;
  homeTable.resize(size);
  if (homeRun && homeTable.discs.length) { homeTable.draw(); return; }
  const pieces = openingPieces(), shot = { ...baseSpot(0, 6.5), vx: -96, vy: -392 };
  homeTable.lamp = 0.4;
  homeTable.discs = pieces.map((p) => ({ ...p, a: 0 }));
  homeTable.striker = { x: shot.x, y: shot.y, a: 0 };
  homeTable.draw();
  if (calm.matches) return;
  const run = ++homeRun, world = makeWorld(pieces, shot);
  let last = 0, late = 0;
  const go = (now) => {
    if (run !== homeRun || document.body.dataset.screen === 'game') return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now; late += dt;
    const ev = []; let going = true;
    while (late >= DT && going) { going = step(world, ev); late -= DT; }
    for (const e of ev) {
      if (e.type === 'pocket') homeTable.falls.push({ ...e, c: e.id === 's' ? 's' : pieces[e.id].c, t: 0 });
      else if (e.power > 45) homeTable.puff(e.x, e.y, e.power);
    }
    const s = world.bodies[0];
    homeTable.striker = s.in ? null : s;
    homeTable.discs = world.bodies.filter((o) => o.id !== 's' && !o.in).map((o) => ({ id: o.id, c: pieces[o.id].c, x: o.x, y: o.y, a: o.a }));
    const more = homeTable.tick(dt);
    homeTable.draw();
    if (going || more) requestAnimationFrame(go);
  };
  setTimeout(() => requestAnimationFrame(go), 1100);
}
window.addEventListener('resize', () => { if (document.body.dataset.screen !== 'game') homeScene(); });

/* ---------- start ---------- */

strips.near = buildStrip($('near'), $('nearRail'));
strips.far = buildStrip($('far'), $('farRail'));
desk = office({ far: $('far'), near: $('near'), on: () => ({ st: G.st, seat: G.nearShown, names: G.names, tint, mayDeal: mayDeal(), deal: makeDeal }) });
rails = [buildRail($('nearRail'), true), buildRail($('farRail'), false)];
friendsList({ button: $('friendsBtn'), start: playWith });
const openLink = (at) => { history.replaceState(null, '', `#play=${at.room}`); openTable(at.room, at); };
window.addEventListener('hashchange', () => { const at = roomInUrl('play'); if (at && at.room !== net.code) { if (G.mode) { goHome(); } openLink(at); } });
show('home');
if (roomInUrl('play')) openLink(roomInUrl('play'));

// Lets local browser tests read the table.
if (location.hostname === 'localhost') window.carroms = { G, net, table, get SPAN() { return table.span; } };
