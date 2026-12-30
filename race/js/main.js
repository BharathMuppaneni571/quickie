import { Stage, PAINT } from './stage.js';
import { myId, cleanId, myName, friendsIn, played, roomLink, roomInUrl, leads, waitWords, friendsList } from '../../shared/friends.js';
import { areDyes, isDye, deal, showSwatches } from '../../shared/colours.js';
import { step, bump, inTow, autopilot, KINDS, NITRO, DT } from './drive.js';
import { LENGTH, S } from './track.js';
import * as R from './race.js';
import { Link, newCode, cleanName } from '../../shared/link.js';
import * as sound from './sound.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const $ = (id) => document.getElementById(id);
const APP = 'breysonlabs-race-1';
const store = {
  get(k, area = localStorage) { try { return JSON.parse(area.getItem(`race:${k}`)); } catch { return null; } },
  set(k, v, area = localStorage) { try { area.setItem(`race:${k}`, JSON.stringify(v)); } catch { /* private mode */ } },
  drop(k, area = localStorage) { try { area.removeItem(`race:${k}`); } catch { /* private mode */ } },
};

const stage = new Stage($('view'), store.get('detail'));

/** The race in hand. Each device drives its own vehicle and is told where the others are. */
const G = {
  mode: null,                            // 'solo' | 'online'
  seat: 0, count: 2,
  names: ['', '', '', ''], kinds: ['car', 'car', 'car', 'car'], dyes: [0, 1, 2, 3], here: [], taken: [],
  opts: { mood: 'morning', laps: 3, place: R.HOME },
  race: null, last: null,                // the race, and the last result for the next grid
  me: null,                              // my vehicle, null when watching
  others: [],                            // by seat: { kind, shown (what is drawn), told (last heard) }
  offset: 0,                             // the host's clock minus mine
  ready: false, counted: 9, lap: 1, paused: false,
};
/** The host (seat 0) keeps the race: guests talk only to the host, who passes it all on. */
const net = { link: null, code: null, id: null, said: '', guests: [], peer: null, release: null };
const isHost = () => G.seat === 0;
const validCount = (n) => Number.isInteger(n) && n >= 2 && n <= R.SEATS, COUNT = ['', '', 'two', 'three', 'four'], FULL = ['', '', 'Both places are taken.', 'All three places are taken.', 'All four places are taken.'];
const input = { left: false, right: false, brake: false, boost: false };

/* ---------- small things ---------- */

let toastTimer = 0;
function toast(text) { $('toast').textContent = text; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 2600); }
function show(name) { document.body.dataset.screen = name; $('home').hidden = name === 'race'; $('race').hidden = name !== 'race'; if (name === 'race') stage.resize(); }
const closeSheets = () => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); };
const openSheet = (id) => { if (!$(id).open) $(id).showModal(); };
const connected = () => (isHost() ? net.guests.some((g) => g.peer) : !!net.peer);
const paint = (seat) => PAINT[G.dyes[seat]], validDyes = (a) => areDyes(a, R.SEATS, PAINT.length), TINTS = PAINT.map((p) => ({ name: p.name, paint: p.car[0] }));
/** Colours that somebody else in this race has. */
const others = (seat) => [0, 1, 2, 3].filter((s) => s !== seat && G.taken[s]).map((s) => G.dyes[s]);
/** Host: colours can change until a race is on. */
function dyeSeats() { if (!(G.race && !G.race.result)) G.dyes = deal([[0, net.wish], ...net.guests.map((g) => [g.seat, g.dye])], R.SEATS, PAINT.length); }
const list = (a) => (a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

/* ---------- the clock ---------- */

/** Milliseconds since the start by the host's clock; below zero during the count. */
const raceTime = () => (G.mode === 'solo' ? G.soloTime : Date.now() + G.offset - G.race.at);
let bestTrip = Infinity;
const askTime = () => tell({ k: 't', a: Date.now() });

/* ---------- getting ready ---------- */

async function getReady() {
  const race = G.race; G.ready = false;
  $('loading').hidden = false; $('loadWords').textContent = 'Laying the road'; $('loadBar').style.width = '0%';
  const ok = await stage.load(race.mood, (share) => { $('loadBar').style.width = `${Math.round(share * 100)}%`; }, race.place).catch((e) => { console.error(e); return e.message === 'unfetched' ? e.message : null; });
  if (ok === 'unfetched') { $('loadWords').textContent = 'This track didn\'t load. Check your connection, then reload the page.'; return; }
  if (ok === null) { $('loadWords').textContent = 'This browser can\'t draw 3D. Try another browser, or update this one.'; return; }
  if (!ok || G.race?.n !== race.n) return;
  dressRace();
  G.ready = true;
  if (G.mode === 'solo') { G.soloTime = -3600; begun(); }
  else if (isHost()) { net.readyAt = Date.now(); hostGo(); }
  else { tell({ k: 'ready', n: race.n }); if (race.at === null) $('loadWords').textContent = 'Waiting for the others'; else begun(); }
}
function begun() { $('loading').hidden = true; G.counted = 9; }

/** Put the vehicles of this race on the road. */
function dressRace() {
  const race = G.race, mine = race.grid[G.seat] !== null;
  G.order = R.racing(race);
  stage.setRacers(G.order.map((seat) => ({ seat, kind: G.kinds[seat], dye: G.dyes[seat], near: seat === G.seat && mine })));
  G.me = mine ? Object.assign(R.onGrid(race, G.seat, G.kinds[G.seat]), { brake: false, slip: 0 }) : null;
  G.others = G.order.reduce((all, seat) => { if (seat !== G.seat || !mine) all[seat] = { kind: G.kinds[seat], shown: Object.assign(R.onGrid(race, seat, G.kinds[seat]), { slip: 0 }), told: null }; return all; }, []);
  // Back after a reload: carry on from where I was.
  const kept = [store.get('mine', sessionStorage), store.get('mine')].find((k) => k?.id === net.id);
  if (G.me && kept && kept.n === race.n && G.mode === 'online' && race.at && Date.now() + G.offset > race.at) Object.assign(G.me, { d: kept.d, x: 0 });
  G.lap = G.me ? R.lapOf(race, G.me.d) : 1; G.homeAt = null; G.banner = '';
  drawMap(); makeTags();
  stage.snap((G.me || G.others[G.order[0]].shown).d, (G.me || G.others[G.order[0]].shown).x);
}

/* ---------- each frame ---------- */

const dist = () => { const a = Array(R.SEATS).fill(null); for (const s of G.order) a[s] = s === G.seat && G.me ? G.me.d : G.others[s].shown.d; return a; };

let last = 0, spare = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const ms = Math.min(400, now - last), dt = Math.min(0.25, ms / 1000); last = now;
  if (document.body.dataset.screen !== 'race' || !G.ready || !G.race) return;
  if (G.mode === 'solo' && !G.paused && !G.race.result) G.soloTime += dt * 1000;
  const waiting = G.mode === 'online' && G.race.at === null, t = waiting ? -9999 : raceTime(), go = t >= 0;
  if (!G.paused) { spare += dt; let n = 0; while (spare >= DT && n++ < 32) { spare -= DT; if (go) advance(DT, t); } if (n > 31) spare = 0; }
  const wet = G.race.mood === 'monsoon', step = G.paused ? 0 : dt;
  if (G.mode === 'online') for (const s of G.order) if (G.others[s]) glide(G.others[s], t, dt);
  const seen = G.order.map((s) => (s === G.seat && G.me ? G.me : G.others[s].shown));
  seen.forEach((o, i) => stage.pose(i, o, Math.max(step, 1e-4), visible(G.order[i], t)));
  const eye = G.me || leader(), done = G.me && G.homeAt !== null;
  stage.follow(eye, Math.max(step, 1e-4), done ? 'orbit' : 'chase', done ? (t - G.homeAt) / 1000 : 0);
  stage.draw(step);
  if (go && !G.paused && !document.hidden && stage.pace(ms)) store.set('detail', stage.level);
  const rivals = seen.filter((o) => o !== eye), near = rivals.sort((a, b) => Math.abs(a.d - eye.d) - Math.abs(b.d - eye.d))[0];
  sound.hum(G.paused || waiting || G.race.result ? null : { ...eye, kind: eye.kind }, near, wet);
  hud(t, seen);
  if (G.mode === 'online') { sendMine(t); if (isHost()) judge(t); } else if (go) judge(t);
}
/** Someone who has dropped off fades from the road until they are heard from again. */
const visible = (s, t) => G.mode === 'solo' || (s === G.seat && !!G.me) || t < 3000 || G.race.done[s] !== null || (G.others[s].told !== null && Date.now() - G.others[s].heard < 5000);
const leader = () => { const d = dist(), s = R.standings(G.race, d).find((q) => G.race.done[q] === null) ?? G.order[0]; return s === G.seat && G.me ? G.me : G.others[s].shown; };

/** One small step for everything this device drives. */
function advance(dt, t) {
  const wet = G.race.mood === 'monsoon', all = G.order.map((s) => (s === G.seat && G.me ? G.me : G.others[s].shown)), end = R.goal(G.race);
  const drive = (o, seat, want) => {
    const was = o.d, rest = all.filter((q) => q !== o);
    o.brake = want.brake;
    step(o, want, dt, { edge: stage.world.edge(o.d), wet, tow: inTow(o, rest) });
    let into = 0; for (const q of rest) if (G.mode === 'solo' || visible(G.order[all.indexOf(q)], t)) into = Math.max(into, bump(o, q, dt));
    if (was < end && o.d >= end && G.race.done[seat] === null) cross(seat, Math.max(1, Math.round(t - (o.d - end) / Math.max(o.v, 1) * 1000)));
    return Math.max(o.hit, into);
  };
  if (G.me) {
    const over = G.homeAt !== null, want = over ? { ...autopilot(G.me, { skill: 0, wet }), brake: G.me.v > 17 } : { steer: (input.right ? 1 : 0) - (input.left ? 1 : 0), brake: input.brake, boost: input.boost };
    const had = G.me.burn > 0, hit = drive(G.me, G.seat, want); if (G.me.burn > 0 && !had) { input.boost = false; sound.nitro(); navigator.vibrate?.([30, 30, 60]); }
    if (hit > 1.6 && performance.now() - (G.knocked || 0) > 220) { G.knocked = performance.now(); sound.knock(hit); if (hit > 4) navigator.vibrate?.(Math.min(60, hit * 6)); }
    const lap = R.lapOf(G.race, G.me.d); if (lap > G.lap && !over) { G.lap = lap; shout(lap === G.race.laps ? 'Last lap' : `Lap ${lap}`); sound.lap(); }
  }
  if (G.mode === 'solo') for (const s of G.order) if (s !== G.seat) { const o = G.others[s], home = G.race.done[s] !== null, w = autopilot(o.shown, { skill: o.skill, lane: o.lane, wet }); drive(o.shown, s, home ? { ...w, brake: o.shown.v > 17 } : w); }
}

function cross(seat, t) {
  if (seat === G.seat && G.me) { G.homeAt = t; sound.home(); navigator.vibrate?.(60); }
  if (G.mode === 'solo' || isHost()) { G.race.done[seat] = t; if (G.mode === 'online') tellTable(); } else { G.race.done[seat] = t; tell({ k: 'done', n: G.race.n, t }); }
}

/** Whoever keeps the race calls the end of it. */
function judge(t) {
  if (!G.race || G.race.result || G.race.at === null && G.mode === 'online') return;
  const here = G.mode === 'solo' ? [true, true, true, true] : G.here;
  const over = G.mode === 'solo' ? G.homeAt !== null && (t > G.homeAt + 5000 || R.isOver(G.race, here, t)) : t > 0 && R.isOver(G.race, here, t);
  if (!over || (G.homeAt !== null && t < G.homeAt + 2600)) return;
  G.race = R.finish(G.race, dist()); G.last = G.race.result;
  if (G.mode === 'online') tellTable();
  showResult();
}

/** Someone else's vehicle: run on from the last word of it, and slide the picture to match. */
function glide(o, t, dt) {
  const q = o.told; if (!q) return;
  const age = Math.min(1.2, Math.max(0, (t - q.when) / 1000)), to = { d: q.d + q.v * age, x: Math.min(7, Math.max(-7, q.x + q.v * Math.sin(q.c) * Math.min(age, 0.3))) }, s = o.shown, k = 1 - Math.exp(-dt * 9);
  if (Math.abs(to.d - s.d) > 30) { s.d = to.d; s.x = to.x; } else { s.d += s.v * dt; s.d += (to.d - s.d) * k; s.x += (to.x - s.x) * k; }
  s.v += (q.v - s.v) * k; s.h += (q.h - s.h) * k; s.st += (q.st - s.st) * k; s.c = q.c; s.slip = q.slip; s.dirt = q.dirt; s.burn = q.burn;
}

/* ---------- on the screen ---------- */

const say = (id, text) => { const e = $(id); if (e.textContent !== text) e.textContent = text; };
let shoutTimer = 0;
function shout(text, long = 1300) { const e = $('shout'); e.textContent = text; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clearTimeout(shoutTimer); shoutTimer = setTimeout(() => e.classList.remove('on'), long); }

function hud(t, seen) {
  const race = G.race, d = dist(), order = R.standings(race, d), eye = G.me || leader();
  const count = Math.ceil(-t / 1000);
  if (t > -3000 && t < 0 && count !== G.counted) { G.counted = count; shout(String(count), 950); sound.count(false); }
  if (t >= 0 && G.counted > 0) { G.counted = 0; if (t < 1500) { shout('Go', 900); sound.count(true); } }
  if (G.me) {
    const at = order.indexOf(G.seat); say('pos', String(at + 1)); say('posNth', R.nth(at).slice(1)); say('posOf', G.order.length > 1 ? `of ${G.order.length}` : '');
  } else { say('pos', ''); say('posNth', ''); say('posOf', ''); }
  $('plate').classList.toggle('top', !G.me); say('lap', `${R.lapOf(race, (G.me || eye).d)} of ${race.laps}`); say('clock', R.clock(Math.max(0, G.homeAt ?? t)));
  const full = !!G.me && G.homeAt === null, n = full ? Math.round((G.me.burn > 0 ? G.me.burn / NITRO.long : G.me.n) * 100) : 0, key = $('keyN');
  key.hidden = !full; if (key.dataset.n !== String(n)) { key.dataset.n = n; key.style.setProperty('--n', n); }
  key.classList.toggle('full', full && G.me.n >= 1); key.classList.toggle('fire', full && G.me.burn > 0);
  say('kmh', String(Math.round(eye.v * 3.6))); $('rush').style.setProperty('--v', Math.min(1, eye.v / 46).toFixed(2));
  let note = '';
  if (G.mode === 'online') {
    if (!isHost() && !net.peer) note = net.gone ? `${G.names[0]} has left, so the race can't be finished.` : `The line to ${G.names[0]} dropped. Keep going, it picks up by itself.`;
    else if (!G.me) note = 'This race is already on. You\'re in the next one.';
    else if (G.homeAt !== null && !race.result) note = `You're home ${R.nth(order.indexOf(G.seat))}. Waiting for the others.`;
  }
  if (net.trouble === 'blocked' && !connected() && G.mode === 'online') note = 'One of your networks refuses direct lines. Try switching between Wi-Fi and mobile data.';
  say('note', note); $('note').hidden = !note;
  // Names over the others, nearest on top, and out of the way of each other.
  const w = $('view').clientWidth, h = $('view').clientHeight, used = [];
  G.order.map((s, i) => ({ s, i, p: s === G.seat && G.me ? null : stage.above(i) })).sort((a, b) => (a.p?.far ?? 1e9) - (b.p?.far ?? 1e9)).forEach(({ s, p }) => {
    const e = G.tags[s]; if (!e) return; const near = p && p.far < 130 && t > -9000; e.hidden = !near; if (!near) return;
    let x = clamp(p.x * w, e.wide / 2 + 4, w - e.wide / 2 - 4), y = p.y * h; for (const u of used) if (Math.abs(u.x - x) < (u.w + e.wide) / 2 + 4 && Math.abs(u.y - y) < 27) y = u.y - 28; used.push({ x, y, w: e.wide });
    e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
  });
  G.dots.forEach((c, i) => { const s = G.order[i], q = S[Math.floor((((58 + d[s]) / LENGTH) % 1 + 1) % 1 * S.length) % S.length].p; c.setAttribute('cx', q.x.toFixed(1)); c.setAttribute('cy', q.z.toFixed(1)); });
}
function makeTags() {
  $('tags').replaceChildren(); G.tags = [];
  for (const s of G.order) { if (s === G.seat && G.me) continue; const e = document.createElement('span'); e.className = 'tag'; e.textContent = G.names[s]; e.style.background = paint(s).tag; e.style.color = paint(s).ink; $('tags').append(e); e.wide = e.offsetWidth; G.tags[s] = e; }
}
function drawMap() {
  let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const { p } of S) { a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.z); d = Math.max(d, p.z); }
  const pts = S.filter((_, i) => i % 5 === 0).map(({ p }) => `${p.x.toFixed(0)},${p.z.toFixed(0)}`).join(' '), q = S[Math.round(58 / LENGTH * S.length)];
  $('map').setAttribute('viewBox', `${a - 26} ${c - 26} ${b - a + 52} ${d - c + 52}`);
  $('map').innerHTML = `<polygon points="${pts}" class="rim"/><polygon points="${pts}" class="way"/><path d="M${q.p.x} ${q.p.z - 15}v30" class="line"/>`;
  G.dots = G.order.map((s) => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'circle'), me = s === G.seat; e.setAttribute('r', me ? 18 : 13); e.setAttribute('fill', paint(s).tag); e.setAttribute('stroke', '#fff'); e.setAttribute('stroke-width', me ? 6 : 4); $('map').append(e); return e; });
  const mine = G.dots[G.order.indexOf(G.seat)]; if (mine) $('map').append(mine);
}

/* ---------- steering ---------- */

/** The two arrows work as one pad: slide a thumb from one to the other without lifting. */
const thumbs = new Map();
function feel() { const v = [...thumbs.values()]; for (const k of ['left', 'right', 'brake']) { const on = v.includes(k) || keys.has(k); input[k] = on; } $('keyL').classList.toggle('on', input.left); $('keyR').classList.toggle('on', input.right); $('keyB').classList.toggle('on', input.brake); }
/** One tap, and only when it is full. */
const fire = () => { if (G.me && G.me.n >= 1 && G.homeAt === null) input.boost = true; };
/** The key a thumb is on, or the nearest within 50 pixels. */
function press(e) {
  if (e.clientY < $('keyL').getBoundingClientRect().top - 60) return null;
  const [far, key] = [['left', 'keyL'], ['brake', 'keyB'], ['right', 'keyR']].map(([k, id]) => { const r = $(id).getBoundingClientRect(); return [Math.max(r.left - e.clientX, e.clientX - r.right, 0), k]; }).sort((p, q) => p[0] - q[0])[0];
  return far < 50 ? key : null;
}
$('race').addEventListener('pointerdown', (e) => {
  if (e.target.closest('.menu-btn, .loading, dialog')) return;
  sound.wake(); const N = $('keyN').getBoundingClientRect(); if (N.width && Math.hypot(e.clientX - N.x - N.width / 2, e.clientY - N.y - N.height / 2) < N.width / 2 + 10) { e.preventDefault(); fire(); return; }
  const k = press(e); if (!k) return;
  e.preventDefault(); thumbs.set(e.pointerId, k); feel();
});
addEventListener('pointermove', (e) => { if (!thumbs.has(e.pointerId)) return; const was = thumbs.get(e.pointerId); if (was === 'brake') return; const k = press(e); if (k === 'left' || k === 'right') { thumbs.set(e.pointerId, k); if (k !== was) feel(); } });
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, (e) => { if (thumbs.delete(e.pointerId)) feel(); });
$('race').addEventListener('contextmenu', (e) => e.preventDefault());
$('race').addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowDown: 'brake', KeyS: 'brake', Space: 'brake' }, NITROKEYS = ['ArrowUp', 'KeyW', 'ShiftLeft', 'ShiftRight', 'KeyN'], keys = new Set();
addEventListener('keydown', (e) => {
  if (document.body.dataset.screen !== 'race' || document.querySelector('dialog[open]')) return;
  if (e.code === 'Escape') { openMenu(); return; }
  if (NITROKEYS.includes(e.code)) { e.preventDefault(); sound.wake(); fire(); return; }
  const k = KEYS[e.code]; if (!k || (e.target.closest?.('button') && e.code === 'Space')) return; e.preventDefault(); sound.wake(); keys.add(k); feel();
});
addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) { keys.delete(k); feel(); } });
const letGo = () => { input.boost = false; thumbs.clear(); keys.clear(); feel(); };
addEventListener('blur', letGo);

/* ---------- the end of a race ---------- */

function showResult() {
  const race = G.race; if (!race?.result) return;
  if (G.shown === `${net.code}:${race.n}`) return; G.shown = `${net.code}:${race.n}`;
  letGo(); closeSheets();
  const at = race.result.findIndex((r) => r.seat === G.seat), first = race.result[0];
  $('resultTitle').textContent = at === 0 ? 'You win' : at > 0 && race.result[at].t !== null ? `You came ${R.nth(at)}` : `${G.names[first.seat]} wins`;
  $('resultList').replaceChildren(...race.result.map((r, i) => {
    const li = document.createElement('li'), dot = document.createElement('i'), who = document.createElement('b'), t = document.createElement('span');
    dot.style.background = paint(r.seat).tag; who.textContent = r.seat === G.seat ? 'You' : G.names[r.seat]; t.textContent = r.t === null ? 'Not finished' : i === 0 || first.t === null ? R.clock(r.t) : `+${((r.t - first.t) / 1000).toFixed(1)} s`;
    li.classList.toggle('me', r.seat === G.seat); li.append(dot, who, t); return li;
  }));
  resultButtons(); openSheet('result');
}
function resultButtons() {
  const lead = G.mode === 'solo' || isHost(), alone = G.mode === 'online' && isHost() && !connected();
  $('nextBtn').hidden = !lead; $('nextBtn').disabled = alone; $('resultChange').hidden = false; $('resultChange').textContent = lead ? 'Change the race' : 'Change your ride';
  $('resultChange').classList.toggle('main', !lead);
  $('resultWait').textContent = lead ? (alone ? 'Waiting for your friends to come back.' : '') : `${G.names[0]} starts the next race.`;
}
$('result').addEventListener('cancel', (e) => e.preventDefault());
$('nextBtn').addEventListener('click', () => { sound.wake(); startRace(); });
$('resultChange').addEventListener('click', () => openSetup('change'));
$('resultLeave').addEventListener('click', leave);

/* ---------- starting ---------- */

function startRace() {
  if (G.mode === 'solo') {
    G.race = R.newRace({ n: (G.race?.n || 0) + 1, ...G.opts, seats: [0, 1, 2, 3], last: G.last }); G.paused = false;
    enterRace(); return;
  }
  if (!isHost()) return;
  const seats = [0, ...net.guests.filter((g) => g.peer).map((g) => g.seat)]; if (seats.length < 2) return;
  // A page left open since before there were tracks knows only the hills.
  const old = net.guests.filter((g) => g.peer && !g.tracks), place = old.length ? R.HOME : G.opts.place;
  if (old.length && (G.opts.place ?? R.HOME) !== R.HOME) toast(`${list(old.map((g) => G.names[g.seat]))} must reload the page to race there`);
  G.race = R.newRace({ n: (G.race?.n || 0) + 1, ...G.opts, place, seats, last: G.last });
  for (const g of net.guests) g.ready = 0; net.readyAt = null;
  tellTable(); enterRace();
}
function enterRace() { noteFriends(); closeSheets(); letGo(); G.shown = null; G.paused = false; show('race'); getReady().then(() => { if (G.mode === 'solo') dressPractice(); }); awake(); }
const PRACTICE = ['', 'Asha', 'Ravi', 'Meera'];
function dressPractice() { [0, 0.8, 0.5, 0.2].forEach((skill, s) => { if (s && G.others[s]) Object.assign(G.others[s], { skill, lane: [0, 1.4, -1.6, 0.4][s] }); }); }

/** Host: everyone who is here has the road up, or has had long enough, so set the start. */
function hostGo() {
  if (!G.race || G.race.at !== null || !G.ready || net.readyAt === null) return;
  const slow = net.guests.filter((g) => g.peer && G.race.grid[g.seat] !== null && g.ready !== G.race.n), waited = Date.now() - net.readyAt;
  if (slow.length && waited < 25000) { $('loadWords').textContent = `Waiting for ${list(slow.map((g) => G.names[g.seat]))}`; clearTimeout(net.goTimer); net.goTimer = setTimeout(hostGo, 500); return; }
  G.race.at = Date.now() + 4200; tellTable(); begun();
}

let lock = null;
async function awake() { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* the phone may dim */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && document.body.dataset.screen === 'race') { awake(); if (G.mode === 'online' && !isHost()) askTime(); } if (document.hidden) { letGo(); sound.hum(null); if (G.mode === 'solo' && G.ready && !G.race?.result) openMenu(); } });

/* ---------- menus ---------- */

function openMenu() {
  if (G.race?.result) return;
  $('menuTitle').textContent = G.mode === 'solo' ? 'Paused' : 'The race is still on';
  $('againBtn').hidden = G.mode !== 'solo'; $('fullBtn').hidden = !document.fullscreenEnabled; $('fullBtn').textContent = document.fullscreenElement ? 'Leave full screen' : 'Fill the screen';
  soundWords(); G.paused = G.mode === 'solo'; letGo(); openSheet('menu');
}
const soundWords = () => { $('soundBtn').textContent = sound.soundOn() ? 'Turn the sound off' : 'Turn the sound on'; };
$('menuBtn').addEventListener('click', openMenu);
$('menu').addEventListener('close', () => { G.paused = $('help').open && G.mode === 'solo'; });
$('help').addEventListener('close', () => { if (!$('menu').open) G.paused = false; });
$('soundBtn').addEventListener('click', () => { sound.wake(); sound.setSound(!sound.soundOn()); soundWords(); });
$('againBtn').addEventListener('click', () => { startRace(); });
$('fullBtn').addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); $('menu').close(); });
$('leaveBtn').addEventListener('click', leave);
for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => b.closest('dialog').close());
for (const b of document.querySelectorAll('[data-open]')) b.addEventListener('click', () => openSheet(b.dataset.open));

function leave() { if (G.mode === 'online') { tell({ k: 'bye' }); forget(); } goHome(true); }
/** Back to the front page. The race can be picked up again unless this is goodbye. */
function goHome(bye = false) {
  closeSheets(); letGo(); sound.hum(null); lock?.release?.().catch(() => {}); lock = null;
  const link = net.link; if (link) net.closing = new Promise((done) => setTimeout(done, bye ? 400 : 0)).then(() => link.stop());
  net.release?.(); clearTimeout(net.goTimer); clearInterval(net.clock); Object.assign(net, { link: null, peer: null, guests: [], release: null, trouble: null, gone: false, code: null, with: null, who: null });
  Object.assign(G, { mode: null, race: null, last: null, me: null, ready: false, here: [], taken: [], paused: false });
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  $('front').hidden = false; $('lobby').hidden = true; show('home'); offerResume();
}
addEventListener('popstate', () => { if (!location.hash && G.mode) goHome(); });

function offerResume() {
  const t = store.get('table'), b = $('resume'); b.hidden = !(t && Date.now() - t.at < 432e5 && t.met);
  if (!b.hidden) { const others = t.names.filter((n, s) => n && s !== t.seat && t.taken?.[s]); b.textContent = others.length ? `Back to racing ${list(others)}` : 'Back to your race'; b.onclick = () => { sound.wake(); openTable(t.code); }; }
  $('goOnline').classList.toggle('main', b.hidden);
}

/* ---------- setting up ---------- */

let setupFor = 'host', myDye = 0;
function dyeRow() { showSwatches($('dyeField'), [{ label: 'Your colour', name: 'dye', colours: TINTS, mine: myDye, closed: setupFor === 'change' && G.mode === 'online' ? others(G.seat) : [], pick: (k) => { myDye = k; dyeRow(); } }]); }
function openSetup(kind) {
  setupFor = kind; const saved = store.get('me') || {}, lead = kind === 'host' || kind === 'solo' || (kind === 'change' && (G.mode === 'solo' || isHost()));
  $('setupTitle').textContent = { host: 'Set up the race', guest: 'You\'re invited', solo: 'Practise on your own' }[kind] || (lead ? 'Change the race' : 'Change your ride');
  $('setupGo').textContent = { host: 'Get the link', guest: 'Join the race', solo: 'Start the race' }[kind] || 'Done';
  $('nameField').hidden = kind === 'solo' || kind === 'change'; $('raceOptions').hidden = !lead; $('name').value = saved.name || myName();
  const f = $('setupForm').elements, o = kind === 'change' ? G.opts : wanted(saved);
  f.kind.value = kind === 'change' ? G.kinds[G.seat] : saved.kind || 'car'; f.place.value = o.place || R.HOME; f.mood.value = o.mood; f.laps.value = String(o.laps); weathers();
  const linked = lead && G.mode !== 'solo' && kind !== 'solo', here = kind === 'change' ? 1 + net.guests.filter((g) => g.peer).length : 0;
  $('countField').hidden = !linked; f.count.value = String(kind === 'change' ? G.count : saved.count || 2);
  for (const c of f.count) c.disabled = Number(c.value) < here;                           // nobody who has joined is sent away
  myDye = kind === 'change' ? G.dyes[G.seat] : isDye(saved.dye, PAINT.length) ? saved.dye : 0; dyeRow();
  openSheet('setup'); $('setup').scrollTop = 0; const at = $('tracks').querySelector(':checked')?.parentElement; if (at) $('tracks').scrollLeft = at.offsetLeft - ($('tracks').clientWidth - at.offsetWidth) / 2;
}
/** What I raced last time, or a first race in the hills. */
const wanted = (me) => { const o = { mood: me.mood || 'morning', laps: me.laps || 3, place: me.place || R.HOME }; return R.validOpts(o) ? o : { mood: 'morning', laps: 3, place: R.HOME }; };
/** Only the weather that the chosen track can have. */
function weathers() { const f = $('setupForm').elements, can = R.TRACKS[f.place.value]; for (const m of f.mood) m.parentElement.hidden = !can.includes(m.value); $('weather').hidden = can.length < 2; if (!can.includes(f.mood.value)) f.mood.value = can[0]; }
for (const p of $('setupForm').elements.place) p.addEventListener('change', () => { $('setupForm').elements.mood.value = R.TRACKS[p.value][0]; weathers(); p.parentElement.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); });
$('goOnline').addEventListener('click', () => { sound.wake(); openSetup('host'); });
$('goSolo').addEventListener('click', () => { sound.wake(); openSetup('solo'); });
const giveUp = () => { if (setupFor === 'guest' || (net.code && !G.mode)) goHome(); };      // the link they opened goes too
$('setup').addEventListener('cancel', giveUp);
$('setupForm').addEventListener('submit', (e) => {
  if (e.submitter?.value === 'cancel') { giveUp(); return; }
  sound.wake();
  const f = $('setupForm').elements, name = cleanName(f.name.value), kind = R.validKind(f.kind.value) ? f.kind.value : 'car', opts = { mood: f.mood.value, laps: Number(f.laps.value), place: f.place.value };
  const lead = !$('raceOptions').hidden, sized = lead && !$('countField').hidden, count = Number(f.count.value), saved = store.get('me') || {};
  store.set('me', { ...saved, kind, dye: myDye, ...(lead ? opts : {}), ...(sized ? { count } : {}), ...($('nameField').hidden ? {} : { name }) });
  if (!$('nameField').hidden) myName(name);
  if (lead && R.validOpts(opts)) G.opts = opts; if (sized) G.count = count;
  if (setupFor === 'solo' || (setupFor === 'change' && G.mode === 'solo')) {
    Object.assign(G, { mode: 'solo', seat: 0, names: PRACTICE.with(0, 'You'), kinds: [kind, 'car', 'auto', kind === 'car' ? 'auto' : 'car'], dyes: deal([[0, myDye]], R.SEATS, PAINT.length) });
    if (location.hash !== '#practice') history.pushState(null, '', '#practice'); startRace();
  } else if (setupFor === 'host') host(name, kind, myDye);
  else if (setupFor === 'guest') join(name, kind, myDye);
  else { G.kinds[G.seat] = kind; if (isHost()) { while (net.guests.length >= G.count && net.guests.some((g) => !g.peer)) net.guests.splice(net.guests.findIndex((g) => !g.peer), 1); if (!others(0).includes(myDye)) net.wish = myDye; tellTable(); } else tell({ k: 'ride', kind, dye: myDye }); if (lead) preload(); }
});

/* ---------- racing by link ---------- */

/** The link to this race. A guest waiting for the person who keeps it asks them to do so. */
const linkNow = () => roomLink('race', net.code, !isHost());
/** A race has begun: remember who with. */
function noteFriends() {
  if (G.mode !== 'online' || !G.race) return;
  const people = isHost() ? net.guests.map((g) => ({ id: g.me, seat: g.seat })) : [0, 1, 2, 3].filter((s) => s !== G.seat && G.taken[s]).map((seat) => ({ id: net.who?.[seat], seat }));
  played({ room: net.code, lead: isHost(), game: 'race', people: people.filter((p) => G.race.grid[p.seat] !== null && G.names[p.seat]).map((p) => ({ id: cleanId(p.id, G.names[p.seat]), name: G.names[p.seat] })) });
}
/** One tap on people I've played with: back into our race if it is still on, or a new one in our own room. */
function playWith(f) {
  sound.wake(); if (G.mode) goHome(); const t = store.get('table'), me = store.get('me') || {}, name = me.name || myName(), kind = R.validKind(me.kind) ? me.kind : 'car', wish = isDye(me.dye, PAINT.length) ? me.dye : 0, opts = wanted(me);
  if (t?.code === f.room) { if (t.race && !t.race.result) { openTable(f.room); return; } store.drop('table'); store.drop('table', sessionStorage); }
  Object.assign(net, { code: f.room, with: f }); G.opts = opts; G.count = f.names.length + 1;
  if (f.lead) host(name, kind, wish); else join(name, kind, wish);
}

function save() {
  if (!net.code) return;
  const rec = { code: net.code, seat: G.seat, id: net.id, said: net.said, kind: G.kinds[G.seat], names: G.names, kinds: G.kinds, dyes: G.dyes, wish: net.wish, taken: G.taken, opts: G.opts, count: G.count, race: G.race, last: G.last, met: net.met, at: Date.now(), guests: net.guests.map(({ seat, id, name, kind, dye, me }) => ({ seat, id, name, kind, dye, me })) };
  store.set('table', rec, sessionStorage); store.set('table', rec);
}
function forget() { if (store.get('table')?.code === net.code) store.drop('table'); store.drop('table', sessionStorage); store.drop('mine', sessionStorage); store.drop('mine'); net.code = null; }

/** One tab per seat: a second tab opened from the same link joins as someone new. */
async function claim(code, id) {
  if (!navigator.locks) return true;
  return new Promise((done) => { navigator.locks.request(`race:${code}:${id}`, { ifAvailable: true }, (held) => { if (!held) { done(false); return undefined; } done(true); return new Promise((release) => { net.release = release; }); }).catch(() => done(true)); });
}

/** `at` is the link that was opened, when there was one. */
async function openTable(code, at = null) {
  let rec = store.get('table', sessionStorage); if (rec?.code !== code) rec = store.get('table');
  if (rec?.code === code && R.validOpts(rec.opts) && (!rec.race || R.validRace(rec.race)) && Array.isArray(rec.guests) && await claim(code, rec.id)) {
    Object.assign(net, { code, id: rec.id, said: rec.said || '', wish: rec.wish, met: rec.met, guests: rec.guests.map((g) => ({ ...g, peer: null })) });
    Object.assign(G, { mode: 'online', seat: rec.seat, names: rec.names, kinds: rec.kinds, dyes: validDyes(rec.dyes) ? rec.dyes : [0, 1, 2, 3], taken: rec.taken || [], opts: rec.opts, count: validCount(rec.count) ? rec.count : R.SEATS, last: rec.last, race: rec.seat === 0 ? rec.race : null });
    if (location.hash !== `#race=${code}`) history.pushState(null, '', `#race=${code}`);
    startLink(); showLobby();
    // The host's phone holds the race, so it goes straight back into one that is on.
    if (isHost() && G.race && !G.race.result && G.race.at) { G.here = [true, true, true, true]; net.since = Date.now(); enterRace(); }
    return;
  }
  const f = friendsIn(code); if (f && at) { playWith(f); return; }
  net.code = code; openSetup(at && leads(at) ? 'host' : 'guest');
}
async function host(name, kind, wish) {
  Object.assign(net, { code: net.code || newCode(), id: newCode(), said: name, wish, guests: [], met: false });
  Object.assign(G, { mode: 'online', seat: 0, race: null, last: null }); G.kinds = [kind, 'car', 'car', 'car']; G.here = [true, false, false, false]; G.taken = [...G.here]; dyeSeats(); nameSeats();
  await claim(net.code, net.id); showCode();
  startLink(); save(); showLobby(); preload();
}
async function join(name, kind, wish) {
  Object.assign(net, { id: newCode(), said: name, wish, guests: [], met: false });
  Object.assign(G, { mode: 'online', seat: 1, race: null, last: null, names: ['', name, '', ''], taken: [] }); net.kind = kind; G.kinds = ['car', kind, 'car', 'car'];
  await claim(net.code, net.id); showCode(); startLink(); showLobby();
}
const showCode = () => { if (location.hash !== `#race=${net.code}`) history[location.hash ? 'replaceState' : 'pushState'](null, '', `#race=${net.code}`); };

async function startLink() {
  const code = net.code; Object.assign(net, { peer: null, gone: false, trouble: null, full: false }); bestTrip = Infinity;
  if (net.link) { net.closing = net.link.stop(); net.link = null; }
  await net.closing; if (net.code !== code || G.mode !== 'online' || net.link) return;
  net.link = new Link(APP, code, {
    onUp: (peer) => { if (!isHost()) net.link.send({ k: 'hello', id: net.id, name: net.said, kind: G.kinds[G.seat], dye: net.wish, me: myId(), tracks: true }, peer); },
    onDown: (peer) => { if (isHost()) { const g = net.guests.find((x) => x.peer === peer); if (g) { g.peer = null; tellTable(); } } else if (peer === net.peer) { net.peer = null; lobbyWords(); } },
    onMsg: receive, onTrouble: (kind) => { net.trouble = kind; lobbyWords(); },
  });
  clearInterval(net.clock); net.clock = setInterval(() => { if (!isHost() && net.peer) askTime(); if (isHost() && G.race && !G.race.result) save(); }, 3000);
}
const tell = (msg, but = null) => { if (G.mode !== 'online' || !net.link) return; const to = isHost() ? net.guests.filter((g) => g.peer && g.peer !== but).map((g) => g.peer) : net.peer; if (to?.length) net.link.send(msg, to); };

let sentAt = 0;
/** About fifteen times a second: guests send their own place, the host sends everyone's. */
function sendMine(t) {
  const now = performance.now(); if (now - sentAt < 64 || G.race.result) return; sentAt = now;
  if (G.me && t > 0 && now - (G.keptAt || 0) > 900) { G.keptAt = now; const mine = { id: net.id, n: G.race.n, d: G.me.d }; store.set('mine', mine, sessionStorage); store.set('mine', mine); }
  if (t < 0) return;
  if (!isHost()) { if (G.me) tell({ k: 'p', n: G.race.n, p: R.pack(G.me, t) }); return; }
  const l = []; if (G.me) l.push([0, ...R.pack(G.me, t)]);
  for (const g of net.guests) { const o = G.others[g.seat]; if (g.peer && o?.told) l.push([g.seat, ...R.pack(o.told, o.told.when)]); }
  tell({ k: 'pos', n: G.race.n, l });
}
function hear(seat, a) { const o = G.others[seat], q = R.unpack(a); if (!o || !q || (o.told && q.when < o.told.when)) return; o.told = q; o.heard = Date.now(); }

function receive(m, peer) {
  if (isHost()) {
    if (m.k === 'hello') { seatGuest(m, peer); return; }
    const g = net.guests.find((x) => x.peer === peer); if (!g) return;
    if (m.k === 't') { if (Number.isFinite(m.a)) net.link.send({ k: 't', a: m.a, b: Date.now() }, peer); }
    else if (m.k === 'p') { if (G.race?.n === m.n) hear(g.seat, m.p); }
    else if (m.k === 'bye') { net.guests = net.guests.filter((x) => x !== g); if (G.race && !G.race.result && G.others[g.seat]) G.others[g.seat].told = null; toast(`${G.names[g.seat]} has left`); tellTable(); }
    else if (m.k === 'ride') { if (R.validKind(m.kind)) { g.kind = m.kind; if (isDye(m.dye, PAINT.length) && !others(g.seat).includes(m.dye)) g.dye = m.dye; tellTable(); } }
    else if (m.k === 'ready') { g.ready = m.n; hostGo(); }
    else if (m.k === 'done' && G.race?.n === m.n && !G.race.result && G.race.grid[g.seat] !== null && G.race.done[g.seat] === null && Number.isInteger(m.t) && m.t > 20000 * G.race.laps && m.t < raceTime() + 3000) { G.race.done[g.seat] = m.t; tellTable(); }
    return;
  }
  if (m.k === 'table') { takeTable(m, peer); return; }
  if (peer !== net.peer) { if (m.k === 'full' && !net.peer) { net.full = true; G.count = validCount(m.count) ? m.count : R.SEATS; lobbyWords(); } return; }
  if (m.k === 't' && Number.isFinite(m.a) && Number.isFinite(m.b)) { const now = Date.now(), trip = now - m.a; if (trip >= 0 && trip < bestTrip * 1.5 + 20) { const off = m.b - (m.a + now) / 2; G.offset = bestTrip === Infinity || Math.abs(off - G.offset) > 400 ? off : G.offset + (off - G.offset) * 0.4; bestTrip = Math.min(bestTrip, trip); } }
  else if (m.k === 'pos' && G.race?.n === m.n && Array.isArray(m.l)) { for (const a of m.l.slice(0, 4)) if (Array.isArray(a) && a[0] !== G.seat) hear(a[0], a.slice(1)); }
  else if (m.k === 'bye') { net.gone = true; net.peer = null; lobbyWords(); if (G.race?.result) resultButtons(); }
}

/** Host: someone says hello. A known face gets their own seat back. */
function seatGuest(m, peer) {
  if (typeof m.id !== 'string' || m.id.length > 40) return;
  let g = net.guests.find((x) => x.id === m.id);
  if (!g) {
    const racing = (x) => G.race && !G.race.result && G.race.grid[x.seat] !== null, name = cleanName(m.name);
    let seat = net.guests.length + 1 < G.count ? [1, 2, 3].find((s) => !net.guests.some((x) => x.seat === s)) : null;
    if (seat === null) { const off = net.guests.find((x) => !x.peer && (!racing(x) || x.name === name)); if (!off) { net.link.send({ k: 'full', count: G.count }, peer); return; } seat = off.seat; net.guests = net.guests.filter((x) => x !== off); }
    g = { id: m.id, seat }; net.guests.push(g);
    // A new face in a seat that is still in this race watches until the next one.
    if (G.race && !G.race.result && G.race.grid[seat] !== null) { G.race = { ...G.race, grid: G.race.grid.with(seat, null) }; if (G.ready) dressAgain(); }
  }
  Object.assign(g, { peer, name: cleanName(m.name), me: cleanId(m.me, cleanName(m.name)), kind: R.validKind(m.kind) ? m.kind : 'car' }); g.tracks = m.tracks === true; if (isDye(m.dye, PAINT.length)) g.dye ??= m.dye; net.trouble = null; net.met = true;
  tellTable();
}
/** The host's field changed under way: redraw it without moving anyone. */
function dressAgain() { const me = G.me, others = G.others, home = G.homeAt; dressRace(); if (me && G.me) G.me = me; G.homeAt = home; for (const s of G.order) if (G.others[s] && others[s]) G.others[s] = others[s]; }

function nameSeats() {
  const names = ['', '', '', '']; for (let s = 0; s < R.SEATS; s++) { const g = net.guests.find((x) => x.seat === s); if (s && !g) continue; const base = (s === 0 ? net.said : g.name) || `Driver ${s + 1}`; let name = base; for (let i = 2; names.includes(name); i++) name = `${base} ${i}`; names[s] = name; if (g && !(G.race && !G.race.result)) G.kinds[s] = g.kind; }
  G.names = names;
}
/** Host: tell everyone who is here and how the race stands. */
function tellTable() {
  if (!isHost() || G.mode !== 'online') return;
  dyeSeats(); if (!(G.race && !G.race.result)) nameSeats(); else { const was = G.names; nameSeats(); if (G.names.some((n, s) => n !== was[s]) && G.ready && G.order) makeTags(); }
  G.here = [0, 1, 2, 3].map((s) => s === 0 || net.guests.some((g) => g.seat === s && !!g.peer)); G.taken = [0, 1, 2, 3].map((s) => s === 0 || net.guests.some((g) => g.seat === s));
  for (const g of net.guests) if (g.peer) net.link.send({ k: 'table', seat: g.seat, names: G.names, kinds: G.kinds, dyes: G.dyes, here: G.here, taken: G.taken, opts: G.opts, count: G.count, who: [0, 1, 2, 3].map((s) => (s ? net.guests.find((x) => x.seat === s)?.me || null : myId())), race: G.race, last: G.last }, g.peer);
  save(); lobbyWords(); if ($('result').open) resultButtons();
}
/** Guest: the host's word on everything. */
function takeTable(m, peer) {
  if (!Number.isInteger(m.seat) || m.seat < 1 || m.seat >= R.SEATS || !R.validOpts(m.opts) || (m.race && !R.validRace(m.race)) || ![m.names, m.kinds, m.here, m.taken].every((a) => Array.isArray(a) && a.length === R.SEATS) || !m.kinds.every(R.validKind)) return;
  const fresh = net.peer !== peer, was = G.race; net.peer = peer; net.gone = false; net.full = false; net.trouble = null; net.met = true; net.who = Array.isArray(m.who) ? m.who : null;
  Object.assign(G, { seat: m.seat, names: m.names.map(cleanName), kinds: m.kinds, dyes: validDyes(m.dyes) ? m.dyes : [0, 1, 2, 3], here: m.here.map(Boolean), taken: m.taken.map(Boolean), opts: m.opts, count: validCount(m.count) ? m.count : R.SEATS });
  if (fresh) { bestTrip = Infinity; for (let i = 0; i < 4; i++) setTimeout(askTime, i * 180); }
  const race = m.race || null;
  if (race && was?.n === race.n && G.homeAt !== null && race.done[G.seat] === null && !race.result) { race.done[G.seat] = G.homeAt; tell({ k: 'done', n: race.n, t: G.homeAt }); }
  G.race = race; G.last = race?.result || null; save(); lobbyWords();
  if (!race) { if (document.body.dataset.screen === 'race') showLobby(); preload(); return; }
  if (race.result) { if (was?.n === race.n && !was.result) showResult(); else if (document.body.dataset.screen !== 'race') preload(); else resultButtons(); if ($('result').open) resultButtons(); return; }
  if (was?.n !== race.n || document.body.dataset.screen !== 'race') { enterRace(); return; }
  if (G.ready && race.at !== null && was.at === null) begun();
  if (G.ready && race.grid.some((g, s) => (g === null) !== (was.grid[s] === null))) dressAgain();
}

/** Lay the road while people are still gathering, so that the start is quick. */
function preload() { if (document.body.dataset.screen === 'home' && G.mode === 'online') { clearTimeout(preload.t); preload.t = setTimeout(() => { if (G.mode === 'online' && !G.race) stage.load(G.opts.mood, () => {}, G.opts.place).catch(() => {}); }, 1200); } }

/* ---------- the lobby ---------- */

function showLobby() { closeSheets(); $('front').hidden = true; $('lobby').hidden = false; show('home'); lobbyWords(); }
const MOOD = { morning: 'morning', monsoon: 'monsoon', dusk: 'evening', snow: 'snow' }, TRACK = { hills: 'Pine Hills', pass: 'High Pass', city: 'City', mine: 'Deep Tunnels', coast: 'Coast Road' };
function lobbyWords() {
  if (G.mode !== 'online' || $('lobby').hidden) return;
  const lead = isHost(), n = G.here.filter(Boolean).length, met = lead || !!net.peer, again = net.with && (lead ? n < 2 : !met) ? waitWords(net.with, lead) : null;
  $('lobbyTitle').textContent = again ? again.title : lead ? (G.count === 2 ? 'Bring your friend in' : 'Bring them in') : met ? 'You\'re in' : 'Joining';
  $('lobbyText').textContent = met ? `${TRACK[G.opts.place || R.HOME]}, ${R.TRACKS[G.opts.place || R.HOME].length > 1 ? `${MOOD[G.opts.mood]}, ` : ''}${G.opts.laps === 1 ? 'one lap' : `${G.opts.laps} laps`}. ${lead ? `A race for ${COUNT[G.count]}.` : `${G.names[0]} starts the race.`}` : again ? '' : 'Looking for your friend\'s phone.';
  $('lobbySeats').hidden = !met;
  const spare = [1, 2, 3].filter((s) => !G.taken[s]).slice(0, Math.max(0, G.count - G.taken.filter(Boolean).length));
  $('lobbySeats').replaceChildren(...[0, 1, 2, 3].filter((s) => G.taken[s] || spare.includes(s)).map((s) => { const li = document.createElement('li'), dot = document.createElement('i'), who = document.createElement('b'), what = document.createElement('small'), taken = lead ? s === 0 || net.guests.some((g) => g.seat === s) : G.taken[s]; dot.style.background = paint(s).tag; who.textContent = taken ? (s === G.seat ? `${G.names[s]} (you)` : G.names[s]) : 'Free'; what.textContent = !taken ? '' : G.here[s] ? `${paint(s).name} ${G.kinds[s] === 'auto' ? 'auto' : 'car'}` : 'Away'; li.classList.toggle('in', !!(taken && G.here[s])); li.append(dot, who, what); return li; }));
  $('lobbyDyes').hidden = !met || !!(G.race && !G.race.result);
  showSwatches($('lobbyDyes'), [{ label: 'Your colour', name: 'lobbyDye', colours: TINTS, mine: G.dyes[G.seat], closed: others(G.seat), pick: (k) => { sound.wake(); net.wish = k; store.set('me', { ...(store.get('me') || {}), dye: k }); if (lead) tellTable(); else tell({ k: 'ride', kind: G.kinds[G.seat], dye: k }); } }]);
  $('lobbyLink').hidden = !lead && !again; $('shareUrl').textContent = lead || again ? linkNow() : ''; $('share').hidden = !navigator.share; $('copy').classList.toggle('main', !navigator.share);
  $('lobbyStart').hidden = !lead || n < 2; $('lobbyStart').textContent = `Start with ${COUNT[n]}`; $('share').classList.toggle('main', n < 2); $('copy').classList.toggle('main', !navigator.share && n < 2);
  $('lobbyChange').hidden = !met; $('lobbyChange').textContent = lead ? 'Change the race' : 'Change your ride';
  $('lobbyWait').textContent = net.trouble === 'unsupported' ? 'This browser can\'t connect to other phones. Try Chrome or Safari.'
    : net.trouble === 'blocked' ? 'One of your networks refuses direct lines. Try switching between Wi-Fi and mobile data.'
      : net.full ? FULL[G.count] : net.gone ? 'Your friend has closed this race.'
        : again ? again.wait : lead ? (n < 2 ? `Keep this page open. ${G.count === 2 ? 'Your friend shows up here on joining.' : 'They show up here as they join.'}` : '') : met ? 'Keep this page open.' : 'Ask them to keep their page open.';
}
$('share').addEventListener('click', () => { navigator.share({ title: 'Hill Race', text: 'Come and race me.', url: linkNow() }).catch(() => {}); });
$('copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(linkNow()); toast('Link copied'); } catch { getSelection().selectAllChildren($('shareUrl')); toast('Press and hold the link to copy it'); } });
$('lobbyStart').addEventListener('click', () => { sound.wake(); startRace(); });
$('lobbyChange').addEventListener('click', () => { sound.wake(); openSetup('change'); });
$('lobbyLeave').addEventListener('click', leave);
document.addEventListener('pointerdown', () => sound.wake(), { once: true });

friendsList({ button: $('friendsBtn'), start: playWith });
const openLink = (at) => { history.replaceState(null, '', `#race=${at.room}`); openTable(at.room, at); }, first = roomInUrl('race');
if (first) openLink(first); else { if (location.hash) history.replaceState(null, '', location.pathname + location.search); offerResume(); }
addEventListener('hashchange', () => { const at = roomInUrl('race'); if (at && at.room !== net.code) { if (G.mode) goHome(); openLink(at); } });
requestAnimationFrame(frame);
// For tests, and for the curious.
window.hillrace = { G, net, stage, input, R, KINDS, raceTime };
