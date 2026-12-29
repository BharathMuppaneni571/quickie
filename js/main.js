import {
  BASE_CIRCLE_X, BASE_FREE_X, HALF, FRAME, STRIKER_R, seatY, snapStriker, strikerSpotLegal,
  dueSpotLegal, anyDueSpot, openingPieces,
} from './board.js';
import { DT, MAX_SPEED, makeWorld, step, runToRest, strokeResult, firstContact } from './physics.js';
import * as R from './rules.js';
import { Table, discImage } from './draw.js';
import { Link, newCode, validState, validShot, cleanName } from './net.js';
import * as sound from './sound.js';
import { status, boardResult } from './words.js';

const $ = (id) => document.getElementById(id);
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const store = {
  get(k, area = localStorage) { try { return JSON.parse(area.getItem(`carroms:${k}`)); } catch { return null; } },
  set(k, v, area = localStorage) { try { area.setItem(`carroms:${k}`, JSON.stringify(v)); } catch { /* private mode */ } },
  drop(k, area = localStorage) { try { area.removeItem(`carroms:${k}`); } catch { /* private mode */ } },
};

const table = new Table($('board'));

/** The game in hand. `st` is always the settled truth; the screen may still be catching up. */
const G = {
  mode: null,            // 'local' | 'online'
  st: null,
  names: ['Player one', 'Player two'],
  seat: 0,               // online: my seat
  flat: false,           // local: phone lying between the players
  opts: { bestOf: 1, clock: false },
  strikerX: [0, 0],
  aim: null,             // {dx, dy, power}
  anim: null,            // the stroke being shown
  tween: null,           // men sliding into the opening arrangement
  ghost: null,           // a due waiting to be put down
  connected: false,
  clock: null,           // ms left on the shot clock
  strokes: store.get('strokes') || 0,
};
const net = { link: null, code: null, id: null, peer: null, peerKey: null, inbox: [], release: null };

/* ---------- which seat is where ---------- */

const upright = window.matchMedia('(orientation: portrait)');
/** Sitting across a flat phone only works upright; held sideways, the board turns to each player. */
const flatNow = () => G.flat && upright.matches;
const nearSeat = () => (G.mode === 'online' ? G.seat : flatNow() ? 0 : (G.st ? R.actor(G.st) ?? G.nearWas ?? 0 : 0));
const mayAct = (seat) => {
  if (!G.st || G.anim || G.tween || R.actor(G.st) !== seat) return false;
  return G.mode === 'local' || (seat === G.seat && G.connected);
};
const canStrike = (seat) => mayAct(seat) && G.st.phase === 'play';
/** The seat this device is playing right now, if it is this device's go. */
const activeSeat = () => { const s = G.st && R.actor(G.st); return s !== null && s !== undefined && mayAct(s) ? s : null; };
const screenSign = () => (Math.cos(table.angle) >= 0 ? 1 : -1);

/* ---------- score strips ---------- */

const discs = {};
function discUrl(kind) { return (discs[kind] ||= `url(${discImage(kind, kind === 's' ? 69 : 40)})`); }

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

const strips = { near: null, far: null };
function buildStrip(host, rail) {
  const seat = el('div', 'seat');
  const who = el('div', 'who'), name = el('b'), games = el('span', 'games');
  who.append(name, games);
  const men = el('div', 'men'), slots = [];
  for (let i = 0; i < 10; i++) { const m = el('i', i === 9 ? 'q' : ''); slots.push(m); men.append(m); }
  const owes = el('span'); men.append(owes);
  const score = el('div', 'score'), say = el('div', 'say');
  say.setAttribute('aria-live', 'polite');
  const clock = el('div', 'clock'), bar = el('div'); clock.append(bar); clock.hidden = true;
  const place = el('div', 'place-row row'); place.hidden = true;
  const put = el('button', 'btn main', 'Put it here'), forgo = el('button', 'btn', 'Let them off');
  put.type = forgo.type = 'button';
  put.addEventListener('click', putDown);
  forgo.addEventListener('click', () => act(R.forgoPlacement(G.st)));
  place.append(put, forgo);
  seat.append(who, score, men, clock, say);
  host.replaceChildren(seat);
  rail.append(place);                    // beside the board, where the slider would be: never off screen
  return { host, name, games, slots, owes, score, say, clock, bar, place, put, forgo, filled: -1 };
}

function paintStrip(s, seat) {
  const st = G.st, c = R.colourOf(st, seat);
  s.name.textContent = G.names[seat];
  s.games.textContent = st.games[seat] ? `${st.games[seat]} ${st.games[seat] === 1 ? 'game' : 'games'}` : '';
  s.score.textContent = shownScore(seat);
  // Count what has really dropped so far, so the tray fills as men fall.
  const onBoard = new Set(G.anim ? table.discs.map((d) => d.id) : st.pieces.filter((p) => p.on).map((p) => p.id));
  const mine = (G.anim ? G.anim.before : st).pieces.filter((p) => p.c === c);
  const inN = mine.filter((p) => !onBoard.has(p.id)).length;
  s.slots.forEach((m, i) => {
    if (i === 9) {
      const covered = !G.anim && st.queen === seat, open = !G.anim && st.queen === 'cover' && st.turn === seat;
      m.className = `q${covered ? ' in' : ''}${open ? ' in open' : ''}`;
      m.style.backgroundImage = discUrl('q');
      return;
    }
    const inn = i < inN;
    m.className = inn ? `in${s.filled >= 0 && s.seat === seat && i >= s.filled ? ' pop' : ''}` : '';
    m.style.backgroundImage = discUrl(c);
  });
  s.filled = inN; s.seat = seat;
  const due = G.anim ? 0 : st.due[seat];
  s.owes.textContent = due ? `owes ${due}` : '';
}
const shownScore = (seat) => (G.anim ? G.anim.before.scores[seat] : G.st.scores[seat]);

function paintUi() {
  if (!G.st) return;
  const near = G.nearShown, far = 1 - near;
  paintStrip(strips.near, near);
  paintStrip(strips.far, far);
  const st = G.st, actor = R.actor(st);
  for (const [s, seat, isNear] of [[strips.near, near, true], [strips.far, far, false]]) {
    const placing = st.phase === 'place' && st.placing === seat && mayAct(seat);
    s.place.hidden = !placing;
    if (placing) {
      s.put.disabled = !G.ghost?.ok;
    }
    let say = '';
    if (G.anim) say = s.say.textContent;
    else if (G.mode === 'online' && !G.connected) {
      const them = G.names[1 - G.seat];
      if (isNear) say = net.gone ? `${them} has left. Leave from the menu, or wait in case they come back.` : `The line to ${them}'s phone dropped. The game is safe and picks up when they're back.`;
      else say = net.gone ? 'Left the table' : 'Reconnecting';
    }
    else if (isNear || flatNow()) say = status(st, seat, G.names);
    else if (actor === seat && st.phase === 'play') say = 'On strike';
    if (isNear && canStrike(seat) && G.strokes < 2 && say.length < 60) say = `${say} Slide the striker, pull back on the board, then let go.`.trim();
    if (s.say.textContent !== say) s.say.textContent = say;
    s.clock.hidden = !st.clock;
  }
  $('game').classList.toggle('flat', flatNow());
  $('farRail').hidden = !flatNow();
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
    setStriker(seat(), (px / railScale(host)) * screenSign());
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
    const flip = r.host === $('farRail') ? -1 : 1;   // that rail is turned to face the far player
    r.knob.style.left = `calc(50% + ${G.strikerX[seat] * px * screenSign() * flip}px)`;
  }
}

function setStriker(seat, want) {
  const x = snapStriker(G.st.pieces, seat, want);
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
  table.striker = { x: G.strikerX[seat], y: seatY(seat), a: 0 };
  const a = G.aim;
  table.aim = a && a.power > 0
    ? { ...a, hit: firstContact(st.pieces, table.striker.x, table.striker.y, a.dx, a.dy) } : null;
}

function showPieces() {
  table.discs = G.st.pieces.filter((p) => p.on).map((p) => ({ ...p, a: G.turns?.[p.id] || 0 }));
}

/** Pull length in CSS px to power, 0 to 1. */
const powerOf = (px) => Math.max(0, Math.min(1, (px - 12) / (table.size * 0.36)));
const speedOf = (power) => MAX_SPEED * (0.07 + 0.93 * power * Math.sqrt(power));

const pull = { id: null };
const board = $('board');
board.addEventListener('pointerdown', (e) => {
  sound.wake();
  const seat = activeSeat();
  if (seat === null || pull.id !== null) return;
  pull.id = e.pointerId; pull.x = e.clientX; pull.y = e.clientY; pull.seat = seat; pull.kind = null;
  try { board.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
  const r = board.getBoundingClientRect(), at = table.toBoard(e.clientX - r.left, e.clientY - r.top);
  if (G.st.phase === 'place') {
    pull.kind = 'place'; pull.gx = G.ghost.x; pull.gy = G.ghost.y;
    if (Math.hypot(at.x - G.ghost.x, at.y - G.ghost.y) > 4 && Math.hypot(at.x, at.y) < 9) { moveGhost(at.x, at.y); pull.gx = at.x; pull.gy = at.y; }
  } else {
    const d = Math.hypot(at.x - G.strikerX[seat], at.y - seatY(seat));
    pull.onStriker = d < Math.max(STRIKER_R * 1.4, 24 * table.cmPerPx);
    pull.x0 = G.strikerX[seat];
  }
});
board.addEventListener('pointermove', (e) => {
  if (e.pointerId !== pull.id) return;
  if (activeSeat() !== pull.seat) { pull.id = null; return; }
  const px = e.clientX - pull.x, py = e.clientY - pull.y, len = Math.hypot(px, py);
  const c = Math.cos(-table.angle), n = Math.sin(-table.angle);
  const bx = px * c - py * n, by = px * n + py * c;
  if (pull.kind === 'place') { moveGhost(pull.gx + bx * table.cmPerPx, pull.gy + by * table.cmPerPx); return; }
  // Starting on the striker and moving along the line slides it; anything else aims.
  if (!pull.kind && len > 9) pull.kind = pull.onStriker && Math.abs(px) > Math.abs(py) * 2.2 ? 'slide' : 'aim';
  if (pull.kind === 'slide') { setStriker(pull.seat, pull.x0 + bx * table.cmPerPx); return; }
  if (pull.kind === 'aim') {
    const power = powerOf(len);
    G.aim = power > 0 ? { dx: -bx / len, dy: -by / len, power } : null;
    showStriker(); sendAim(); redraw();
  }
});
board.addEventListener('pointerup', (e) => {
  if (e.pointerId !== pull.id) return;
  pull.id = null;
  if (pull.kind === 'aim' && G.aim && canStrike(pull.seat)) strike(pull.seat, G.aim);
  else { G.aim = null; showStriker(); sendAim(true); redraw(); }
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
  const s = screenSign(), k = e.key.length === 1 ? e.key.toLowerCase() : e.key, fine = e.shiftKey ? 0.25 : 1;
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
  if (G.st.phase === 'place') {
    if (arrows) moveGhost(G.ghost.x + arrows[0] * s * 0.4 * fine, G.ghost.y + arrows[1] * s * 0.4 * fine);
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
  const up = seat === 0 ? -1 : 1;
  G.aim = { dx: -up * Math.sin(keys.angle), dy: up * Math.cos(keys.angle), power: keys.power };
  showStriker(); sendAim(); redraw();
});

/* ---------- making a move ---------- */

function strike(seat, aim) {
  const v = speedOf(aim.power);
  if (!strikerSpotLegal(G.st.pieces, seat, G.strikerX[seat])) return;
  const shot = { x: G.strikerX[seat], y: seatY(seat), vx: aim.dx * v, vy: aim.dy * v };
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
}

/** Show a state with nothing moving, then hand over to whoever acts next. */
function settle(st) {
  const old = G.st;
  G.st = st;
  G.anim = null; G.aim = null; G.ghost = null; G.clock = null;
  save();
  const freshBoard = !st.broken && st.pieces.every((p) => p.on) && ['break', 'replay'].includes(st.log[0]?.t);
  if (freshBoard) { G.strikerX = [0, 0]; G.turns = {}; closeSheet('result'); }
  if (st.phase === 'play' && old && old.phase !== 'play') closeSheet('result');
  if (st.phase === 'place') {
    const spot = anyDueSpot(st.pieces, { x: 0, y: -seatY(st.placing) });
    G.ghost = { ...spot, ok: true, c: st.pieces[st.toPlace[0]].c };
  }
  aimTheView();
  showPieces();
  if (freshBoard && !calm.matches) rackUp();
  if (st.phase === 'play') {
    const x = snapStriker(st.pieces, st.turn, G.strikerX[st.turn]);
    if (x === null) {                                  // Law 142
      if (G.mode === 'local' || G.seat === st.turn) act(R.replayBoard(st));
      return;
    }
    G.strikerX[st.turn] = x;
  }
  table.ghost = st.phase === 'place' ? G.ghost : null;
  showStriker();
  paintUi();
  if (['boardEnd', 'gameEnd', 'matchEnd'].includes(st.phase)) { clearTimeout(G.sheetTimer); G.sheetTimer = setTimeout(showResult, st.log[0]?.t === 'concede' ? 0 : 650); }
  redraw();
}

function rackUp() {
  G.tween = { t: 0, men: table.discs.map((d) => ({ d, tx: d.x, ty: d.y, fx: d.x * 5.2, fy: d.y * 5.2, wait: 0.012 * d.id })) };
  for (const m of G.tween.men) { m.d.x = m.fx; m.d.y = m.fy; }
}

function aimTheView() {
  G.nearWas = nearSeat();
  const target = G.nearWas * Math.PI;
  const jump = G.nearShown === undefined || calm.matches || G.mode === 'online';
  if (jump) { table.angle = target; G.nearShown = G.nearWas; } else if (G.nearShown !== G.nearWas) G.viewTo = target;
  const who = G.st.phase === 'place' ? G.st.placing : G.st.turn;
  G.lampTo = who === G.nearWas ? 1 : -1;
  if (jump && calm.matches) table.lamp = G.lampTo;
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
    if (!left) { G.tween = null; showPieces(); showStriker(); paintUi(); drainInbox(); }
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
    if (G.turnT >= 1 || Math.abs(d) < 1e-4) { table.angle = G.viewTo; G.viewTo = G.turnFrom = undefined; paintUi(); }
    busy = true;
  }
  if (G.lampTo !== undefined && !G.anim) {
    const d = G.lampTo - table.lamp;
    if (Math.abs(d) > 0.004) { table.lamp += d * Math.min(1, dt * 5); busy = true; } else table.lamp = G.lampTo;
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
    && (G.mode === 'local' || G.connected) && !document.querySelector('dialog[open]');
  if (running) {
    G.clock = (G.clock ?? R.CLOCK_SECONDS * 1000) - Math.min(dt, 500);
    if (G.clock <= 0 && canStrike(st.turn)) { pull.id = null; act(R.applyTimeout(st)); return; }
  }
  for (const [s, seat] of [[strips.near, G.nearShown], [strips.far, 1 - G.nearShown]]) {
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
  const order = [G.nearShown, 1 - G.nearShown];
  $('tally').replaceChildren(...order.map((seat) => {
    const d = el('div', st.scores[seat] > st.scores[1 - seat] ? 'lead' : '');
    const gain = st.end?.winner === seat && st.end.points ? `${st.end.points} from this board` : '';
    const games = st.bestOf > 1 ? `${st.games[seat]} of 2 games` : '';
    d.append(el('span', '', G.names[seat]), el('b', '', st.scores[seat]), el('small', '', [gain, games].filter(Boolean).join(', ') || '\u00a0'));
    return d;
  }));
  $('nextBtn').textContent = { boardEnd: 'Next board', gameEnd: 'Next game', matchEnd: 'Play again' }[st.phase];
  closeSheet('menu');
  openSheet('result');
}
$('result').addEventListener('cancel', (e) => e.preventDefault());
$('nextBtn').addEventListener('click', () => {
  if (G.mode === 'online' && !G.connected) { toast(`${G.names[1 - G.seat]} isn't at the table right now`); return; }
  closeSheet('result');
  act(R.next(G.st, Math.random() < 0.5 ? 0 : 1));
});
$('resultLeave').addEventListener('click', () => leave());

$('menuBtn').addEventListener('click', () => {
  const b = $('concedeBtn');
  b.dataset.sure = ''; b.textContent = 'Concede this game';
  b.hidden = !G.st || ['gameEnd', 'matchEnd'].includes(G.st.phase) || (G.mode === 'online' && !G.connected);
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
  if (!upright.matches) { game.style.removeProperty('--side'); return; }
  const tall = (id) => {
    const css = getComputedStyle($(id));
    return $(id).firstElementChild.offsetHeight + parseFloat(css.paddingTop) + parseFloat(css.paddingBottom);
  };
  const need = Math.ceil(tall('far') + tall('near') + $('nearRail').offsetHeight + $('farRail').offsetHeight);
  const key = `${game.clientWidth}x${game.clientHeight}${G.flat}`;
  kept[key] = Math.max(kept[key] || 0, need);
  game.style.setProperty('--side', `${Math.max(140, Math.min(game.clientWidth - 8, game.clientHeight - kept[key]))}px`);
}

function fit() {
  makeRoom();
  const s = $('tableWrap').clientWidth;
  if (s) { table.resize(s); placeKnobs(); redraw(); }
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
  if (G.mode === 'local') store.set('local', { st: G.st, names: G.names, flat: G.flat });
  else if (G.mode === 'online') saveTable();
}

function enterGame(st) {
  G.nearShown = undefined; G.viewTo = G.turnFrom = undefined; G.tween = G.anim = null; G.turns = {};
  G.strikerX = [0, 0];
  strips.near.filled = strips.far.filled = -1;
  table.falls = []; table.dust = []; table.ghost = null;
  table.lamp = 0;
  $('game').classList.toggle('flat', flatNow());
  $('farRail').hidden = !flatNow();
  show('game');
  settle(st);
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
  net.link = null; net.peer = null; net.inbox = []; net.release?.(); net.release = null;
  G.mode = null; G.st = null; G.anim = G.tween = G.ghost = G.aim = null; G.connected = false;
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
  if (online) { b.textContent = `Back to your game with ${online.names[1 - online.seat] || 'your friend'}`; b.onclick = () => openTable(online.code); }
  else if (local) {
    b.textContent = `Back to ${local.names[0]} and ${local.names[1]}`;
    b.onclick = () => { Object.assign(G, { mode: 'local', names: local.names, flat: local.flat }); history.pushState(null, '', '#table'); enterGame(local.st); };
  }
  $('goOnline').classList.toggle('main', b.hidden);
}

/* ---------- setting up ---------- */

let setupFor = 'local';
function openSetup(kind) {
  setupFor = kind;
  const online = kind !== 'local';
  $('setupTitle').textContent = kind === 'host' ? 'Set the table' : kind === 'guest' ? 'You\'re invited' : 'Two at one phone';
  $('name0Label').textContent = online ? 'Your name' : 'First player';
  $('name1Field').hidden = online;
  $('seatingField').hidden = online;
  $('matchOptions').hidden = kind === 'guest';
  $('setupGo').textContent = kind === 'host' ? 'Get the link' : kind === 'guest' ? 'Join the game' : 'Start playing';
  const saved = store.get('names') || {};
  $('name0').value = (online ? saved.me : saved.one) || '';
  $('name1').value = saved.two || '';
  openSheet('setup');
}
$('goOnline').addEventListener('click', () => { sound.wake(); openSetup('host'); });
$('goLocal').addEventListener('click', () => { sound.wake(); openSetup('local'); });
$('setupForm').addEventListener('submit', (e) => {
  if (e.submitter?.value === 'cancel') { if (setupFor === 'guest') goHome(); return; }
  sound.wake();
  const f = new FormData($('setupForm'));
  G.opts = { bestOf: Number(f.get('bestOf')) || 1, clock: !!f.get('clock') };
  const a = cleanName($('name0').value), b = cleanName($('name1').value);
  const saved = store.get('names') || {};
  if (setupFor === 'local') {
    store.set('names', { ...saved, one: a, two: b });
    G.mode = 'local'; G.names = [a || 'Player one', b || 'Player two']; G.flat = f.get('seating') === 'flat';
    history.pushState(null, '', '#table');
    enterGame(R.newMatch({ first: Math.random() < 0.5 ? 0 : 1, ...G.opts }));
  } else {
    store.set('names', { ...saved, me: a });
    if (setupFor === 'host') hostTable(a || 'Player one'); else joinTable(a || 'Player two');
  }
});
$('setup').addEventListener('cancel', () => { if (setupFor === 'guest') goHome(); });

/* ---------- playing by link ---------- */

const linkFor = (code) => `${location.origin}${location.pathname}#play=${code}`;
const codeInUrl = () => /^#play=([a-z0-9]{8,24})$/.exec(location.hash)?.[1] || null;

function saveTable() {
  if (!net.code) return;
  const rec = { code: net.code, seat: G.seat, id: net.id, peerKey: net.peerKey, names: G.names, opts: G.opts, st: G.st, at: Date.now() };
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

async function openTable(code) {
  let rec = store.get('table', sessionStorage);
  if (rec?.code !== code) rec = store.get('table');
  if (rec?.code === code && (!rec.st || validState(rec.st)) && await claimSeat(code, rec.id)) {
    Object.assign(net, { code, id: rec.id, peerKey: rec.peerKey });
    Object.assign(G, { mode: 'online', seat: rec.seat, names: rec.names, opts: rec.opts, flat: false });
    if (location.hash !== `#play=${code}`) history.pushState(null, '', `#play=${code}`);
    startLink();
    if (rec.st) { enterGame(rec.st); } else showLobby();
    return;
  }
  net.code = code;
  openSetup('guest');
}

async function hostTable(name) {
  Object.assign(net, { code: newCode(), id: newCode(), peerKey: null });
  Object.assign(G, { mode: 'online', seat: 0, names: [name, 'Your friend'], flat: false, st: null });
  await claimSeat(net.code, net.id);
  history.pushState(null, '', `#play=${net.code}`);
  saveTable(); startLink(); showLobby();
}

async function joinTable(name) {
  Object.assign(net, { id: newCode(), peerKey: null });
  Object.assign(G, { mode: 'online', seat: 1, names: ['Your friend', name], flat: false, st: null });
  await claimSeat(net.code, net.id);
  startLink(); showLobby();
}

async function startLink() {
  const code = net.code;
  net.peer = null; net.gone = false; net.inbox = []; net.trouble = null; net.since = Date.now(); G.connected = false;
  if (net.link) { net.closing = net.link.stop(); net.link = null; }
  await net.closing;
  if (net.code !== code || G.mode !== 'online' || net.link) return;   // they moved on meanwhile
  net.link = new Link(code, {
    onUp: (peer) => { if (G.seat === 1) net.link.send(hello(), peer); },   // the host answers, once sure
    onDown: (peer) => { if (peer === net.peer) { net.peer = null; setConnected(false); } },
    onMsg: receive,
    onTrouble: (kind) => { net.trouble = kind; lobbyWords(); },
  });
}

const hello = () => ({ k: 'hello', id: net.id, seat: G.seat, name: G.names[G.seat], st: G.st || null });
const tell = (msg) => { if (G.mode === 'online' && net.peer) net.link.send(msg, net.peer); };

let aimSent = 0, aimLater = 0;
function sendAim(now = false) {
  if (G.mode !== 'online' || !net.peer) return;
  const wait = 50 - (performance.now() - aimSent);
  clearTimeout(aimLater);
  if (wait > 0 && !now) { aimLater = setTimeout(() => sendAim(true), wait); return; }
  aimSent = performance.now();
  tell({ k: 'aim', seq: G.st.seq, x: G.strikerX[G.seat], a: G.aim, g: G.ghost ? [G.ghost.x, G.ghost.y] : null });
}

function receive(m, peer) {
  if (m.k === 'hello') { greet(m, peer); return; }
  if (peer !== net.peer) {
    if (m.k === 'full' && G.seat === 1 && !net.peer) { net.trouble = 'full'; lobbyWords(); }
    return;
  }
  if (m.k === 'bye') { net.gone = true; setConnected(false); return; }
  if (m.k === 'aim') { watchAim(m); return; }
  if (m.k === 'shot' || m.k === 'act') {
    if (!validState(m.st) || (m.k === 'shot' && !validShot(m.shot))) return;
    net.inbox.push(m);
    drainInbox();
  }
}

/** Two phones meet. The guest speaks first; the host answers only the player whose seat it is,
 *  so a third person opening the link never sees the game. Then whoever is behind catches up. */
function greet(m, peer) {
  if (typeof m.id !== 'string' || m.id.length > 40 || (m.st && !validState(m.st))) return;
  if (m.seat !== 1 - G.seat) return;                    // two guests, waiting for the host
  if (net.peer && net.peer !== peer && net.peerKey !== m.id) {
    if (G.seat === 0) net.link.send({ k: 'full' }, peer);
    return;
  }
  net.peer = peer; net.peerKey = m.id; net.gone = false; net.trouble = null;
  G.names = [...G.names];
  G.names[1 - G.seat] = cleanName(m.name) || 'Your friend';
  if (G.names[0] === G.names[1]) G.names[1 - G.seat] += ' 2';
  const theirs = m.st, onTable = document.body.dataset.screen === 'game';
  G.connected = true;
  if (theirs && (!G.st || theirs.seq > G.st.seq)) {
    if (onTable && G.st) { if (G.anim) finishStroke(); settle(theirs); } else enterGame(theirs);
  } else if (G.st) {
    if (!onTable) enterGame(G.st);
    if (G.seat === 1 && theirs?.seq !== G.st.seq) tell({ k: 'act', st: G.st });
  } else if (G.seat === 0) {
    enterGame(R.newMatch({ first: Math.random() < 0.5 ? 0 : 1, ...G.opts }));
  }
  if (G.seat === 0) net.link.send(hello(), peer);
  saveTable();
  setConnected(true);
}

function setConnected(v) {
  const was = G.connected;
  G.connected = v;
  if (!v) { pull.id = null; G.aim = null; }
  if (G.st && !G.anim && (v !== was || !v)) { showStriker(); redraw(); }
  paintUi();
  lobbyWords();
}

/** Show the opponent sliding and aiming, as they do it. */
function watchAim(m) {
  const st = G.st, seat = 1 - G.seat;
  if (!st || G.anim || G.tween || m.seq !== st.seq || R.actor(st) !== seat) return;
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
    if (!mine) { enterGame(m.st); setConnected(true); continue; }
    // The host settles the rare tie, when both sides moved at the same moment.
    if (m.st.seq < mine.seq || (m.st.seq === mine.seq && G.seat === 0)) continue;
    if (m.k === 'shot' && m.st.seq === mine.seq + 1 && mine.phase === 'play') {
      G.strikerX[1 - G.seat] = m.shot.x;
      showStroke(m.shot, m.st);
    } else settle(m.st);
  }
}

function showLobby() { show('lobby'); lobbyWords(); }
function lobbyWords() {
  if (document.body.dataset.screen !== 'lobby') return;
  const host = G.seat === 0;
  $('lobbyTitle').textContent = host ? 'Send your friend this link' : 'Taking your seat';
  $('lobbyText').textContent = host ? 'The game starts on both phones as soon as they open it and join.' : 'Finding your friend\'s phone.';
  $('lobbyLink').hidden = !host;
  if (host) $('shareUrl').textContent = linkFor(net.code);
  const waited = Date.now() - (net.since || 0);
  let w = host ? 'Waiting for your friend. You can switch apps to send the link, then come back here.' : 'This usually takes a few seconds.';
  if (net.trouble === 'full') w = 'Two people are already playing at this table. Ask your friend for a new link.';
  else if (net.trouble === 'unsupported') w = 'This browser can\'t make a direct connection. Open the link in Chrome, Edge, Firefox or Safari.';
  else if (net.trouble === 'blocked') w = 'Your phones found each other, but a network is blocking the direct line. Switch one phone between Wi-Fi and mobile data, then open the link again.';
  else if (!host && waited > 25000) w = 'Still looking. Ask your friend to keep the game open on their screen. If that doesn\'t help, switch one phone between Wi-Fi and mobile data.';
  $('lobbyWait').textContent = w;
}
setInterval(lobbyWords, 3000);
$('lobbyLeave').addEventListener('click', () => { forgetTable(); goHome(); });
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(linkFor(net.code)); toast('Link copied'); } catch {
    getSelection().selectAllChildren($('shareUrl')); toast('Press and hold the link to copy it');
  }
});
$('share').addEventListener('click', async () => {
  const data = { title: 'Carroms', text: G.names[0] === 'Player one' ? 'Come and play a board of carrom.' : `${G.names[0]} wants to play a board of carrom with you.`, url: linkFor(net.code) };
  if (!navigator.share) { $('copy').click(); return; }
  try { await navigator.share(data); } catch { /* they closed the share sheet */ }
});

/* ---------- the front page board, which breaks once as you arrive ---------- */

const homeTable = new Table($('homeBoard'));
let homeRun = 0;
function homeScene() {
  const box = $('homeBoard').parentElement.getBoundingClientRect();
  if (!box.width) return;
  const wide = innerWidth > innerHeight && innerWidth >= 640;
  const size = Math.round(wide ? Math.min(box.height * 0.98, box.width * 1.08) : Math.min(Math.max(box.width * 1.12, box.height * 1.1), 760));
  $('homeBoard').style.width = $('homeBoard').style.height = `${size}px`;
  homeTable.resize(size);
  if (homeRun && homeTable.discs.length) { homeTable.draw(); return; }
  const pieces = openingPieces(), shot = { x: 6.5, y: seatY(0), vx: -96, vy: -392 };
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
rails = [buildRail($('nearRail'), true), buildRail($('farRail'), false)];
window.addEventListener('hashchange', () => { const c = codeInUrl(); if (c && c !== net.code) openTable(c); });
show('home');
if (codeInUrl()) openTable(codeInUrl());

// Lets local browser tests read the table.
if (location.hostname === 'localhost') window.carroms = { G, net, table, SPAN: (HALF + FRAME) * 2 };
