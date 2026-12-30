// Playing a board game together: the front page, the lobby, turns, and friends on other phones.
// Whoever makes the link keeps the game. The others ask to throw or move; the host decides and tells everyone.

import { areDyes, isDye, deal, showSwatches } from '../colours.js';
import { Link, newCode, cleanName } from '../link.js';
import { myId, cleanId, myName, friendsIn, played, roomLink, roomInUrl, leads, waitWords, friendsList } from '../friends.js';
import { COLOURS } from './table.js';
import { View } from './view.js';
import * as sound from './sound.js';

const $ = (id) => document.getElementById(id), SEATS = 4;
const list = (a) => (a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const COUNT = ['', 'one', 'two', 'three', 'four'], FULL = ['', '', 'Both places are taken.', 'All three places are taken.', 'All four places are taken.'], PLACE = ['1st', '2nd', '3rd', '4th'], BOTS = ['', 'Asha', 'Ravi', 'Meera'];

/** `pair`: a game for exactly two, by link, on one phone or against one computer. `likes`: the colours to start from.
 *  game: { key, app, title, invite, rules: R, board, opts: {default}, optsWords(opts), chip(g, seat), say: { turn (what a throw is for, when it is not just to move), move, rolled }, scores(g, seat),
 *  sides(opts): what the first two seats are called when both play on one phone; again(opts): the options for the game after this one } */
export function play(game) {
  const R = game.rules, KEY = game.key, PAIR = !!game.pair, LIKES = game.likes ?? [0, 1, 2, 3];
  const store = {
    get(k, area = localStorage) { try { return JSON.parse(area.getItem(`${KEY}:${k}`)); } catch { return null; } },
    set(k, v, area = localStorage) { try { area.setItem(`${KEY}:${k}`, JSON.stringify(v)); } catch { /* private mode */ } },
    drop(k, area = localStorage) { try { area.removeItem(`${KEY}:${k}`); } catch { /* private mode */ } },
  };
  sound.init(KEY);
  const view = new View($('view'), game.board, sound, store.get('detail')); view.onDetail = (l) => store.set('detail', l); view.onPlaced = () => { placeKeys(); }; view.onHint = (text) => toast(text);

  /** `dye` is the colour of each seat: always all four, each once.
   *  `count` people and `cpu` computers play; `bots` are the computers' seats in this game.
   *  `g` is the newest game, `shown` the one on the screen; the steps between wait in `queue`. */
  const G = { mode: null, seat: 0, names: ['', '', '', ''], here: [], taken: [], opts: { ...game.opts }, count: 2, cpu: 0, bots: [], dye: [...LIKES], g: null, shown: null, queue: [], ready: false };
  const net = { link: null, code: null, id: null, said: '', guests: [], peer: null, release: null };
  const isHost = () => G.seat === 0, keeps = () => G.mode !== 'online' || isHost();
  const validCpu = (n, count) => Number.isInteger(n) && n >= 0 && n + count <= SEATS, validBots = (a) => Array.isArray(a) && a.length < SEATS && a.every((s) => Number.isInteger(s) && s > 0 && s < SEATS);
  const validDye = (n) => isDye(n, SEATS), validDyes = (a) => areDyes(a, SEATS, SEATS);
  const validDyeList = (a) => Array.isArray(a) && a.length > 0 && a.length <= SEATS && a.every(validDye) && new Set(a).size === a.length;
  const colour = (seat) => COLOURS[G.dye[seat]];
  /** Colours for every seat: what was asked for, and then the ones this game starts from. */
  const dealt = (asked) => { const sure = asked.filter(([, c]) => validDye(c)); return deal([...sure, ...LIKES.map((c, s) => [s, c]).filter(([s]) => !sure.some(([q]) => q === s))], SEATS, SEATS); };
  const validCount = (n) => Number.isInteger(n) && n >= 2 && n <= SEATS;
  /** Who the table is for, from a saved game or the host's word. */
  const table = (m) => { const count = validCount(m.count) ? m.count : SEATS; return { count, cpu: validCpu(m.cpu, count) ? m.cpu : 0, bots: validBots(m.bots) ? m.bots : [], dye: validDyes(m.dye) ? m.dye : [...LIKES] }; };
  const connected = () => (isHost() ? net.guests.some((g) => g.peer) : !!net.peer);

  /* ---------- small things ---------- */

  let toastTimer = 0;
  function toast(text) { $('toast').textContent = text; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 2600); }
  function show(name) { document.body.dataset.screen = name; $('home').hidden = name === 'play'; $('play').hidden = name !== 'play'; if (name === 'play') view.resize(); }
  const closeSheets = () => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); };
  const openSheet = (id) => { if (!$(id).open) $(id).showModal(); };
  const say = (id, text) => { const e = $(id); if (e.textContent !== text) e.textContent = text; };
  const throwOne = () => { const b = new Uint8Array(1); do crypto.getRandomValues(b); while (b[0] >= 252); return 1 + b[0] % 6; };

  /* ---------- who plays a seat ---------- */

  /** 'me' at this phone, 'far' on another one, 'computer', or 'away' when they have dropped off. */
  function player(seat) {
    if (G.bots.includes(seat)) return keeps() ? 'computer' : 'far';
    if (G.mode !== 'online' || seat === G.seat) return 'me';
    return isHost() ? (net.guests.some((g) => g.seat === seat && g.peer) ? 'far' : 'away') : 'far';
  }
  /** Places nobody has taken: first the ones still kept for people, then the computers'. */
  function openSeats() {
    const people = G.mode === 'online' ? G.taken : [0, 1, 2, 3].map((s) => s < G.count), rest = [0, 1, 2, 3].filter((s) => !people[s]), wait = Math.max(0, G.count - people.filter(Boolean).length);
    return { spare: rest.slice(0, wait), bots: rest.slice(wait, wait + G.cpu) };
  }
  const computers = (names, seats) => { seats.forEach((s, i) => { names[s] = seats.length > 1 ? `Computer ${i + 1}` : 'Computer'; }); return names; };
  const mine = () => G.shown && player(G.shown.turn) === 'me';
  const free = () => G.ready && !G.queue.length && !G.busy && G.shown && G.shown.phase !== 'over';

  /* ---------- turns ---------- */

  let auto = 0;
  /** Everything has come to rest: ask for a throw or a move, or let the computer have its go. */
  function next() {
    clearTimeout(auto); words();
    if (!free()) { view.wait(false); return; }
    const g = G.shown, who = player(g.turn), can = g.phase === 'move' ? R.distinct(g) : [];
    view.wait(who === 'me' && g.phase === 'roll');
    if (who === 'me') {
      if (game.pair) chime(g);
      if (g.phase === 'move') { if (can.length === 1) auto = setTimeout(() => act({ a: 'move', piece: can[0] }), 260); else offer(g, can); } else if (G.told !== `${g.n}:${g.seq}` && G.mode !== 'solo' && g.ev?.seat !== g.turn) { G.told = `${g.n}:${g.seq}`; sound.turn(); if (G.mode === 'online') navigator.vibrate?.(25); }
    }
    if (!keeps()) return;
    if (who === 'computer') auto = setTimeout(() => step(g.phase === 'roll' ? { a: 'roll' } : { a: 'move', piece: R.pick(g) }), g.phase === 'roll' ? 420 : can.length === 1 ? 200 : 480);
    // Someone has dropped off: give them a little while, then play their turns for them.
    else if (who === 'away') { G.away ??= Date.now(); auto = setTimeout(() => { if (player(g.turn) === 'away') step(g.phase === 'roll' ? { a: 'roll' } : { a: 'move', piece: R.pick(g) }); }, Math.max(900, G.away + 9000 - Date.now())); }
    if (who !== 'away') G.away = null;
  }
  /** A soft note when the turn comes round to me. */
  function chime(g) { if (G.told === `${g.n}:${g.turn}:${g.quiet}:${g.seq}` || G.mode === 'solo' || G.mode === 'same' || g.ev?.seat === g.turn) return; G.told = `${g.n}:${g.turn}:${g.quiet}:${g.seq}`; sound.turn(); navigator.vibrate?.(25); }
  function offer(g, can) {
    if (game.board.choose) {
      const keys = game.board.choose(view, g, can, (c) => act({ a: 'move', piece: c }));
      $('picks').replaceChildren(...keys.map(({ id, text, at }) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.at = at; b.addEventListener('click', () => act({ a: 'move', piece: id })); return b; })); placeKeys(); return;
    }
    const seat = g.turn; view.offer(can.map((i) => ({ key: `${seat}:${i}`, to: game.board.where(seat, i, R.landing(g.at[seat][i], g.die), g) })), (key) => act({ a: 'move', piece: Number(key.split(':')[1]) }));
    $('picks').replaceChildren(...can.map((i, j) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = `Move piece ${j + 1}`; b.dataset.key = `${seat}:${i}`; b.addEventListener('click', () => act({ a: 'move', piece: i })); return b; })); placeKeys();
  }
  /** My own throw or move. A guest asks the host. */
  function act(what) {
    if (!free() || !mine()) return; clearTimeout(auto);
    if (what.a === 'move') { view.offer(null); $('picks').replaceChildren(); }
    if (keeps()) { step(what); return; }
    if (G.asked === G.shown.seq && Date.now() - G.askedAt < 2500) return; G.asked = G.shown.seq; G.askedAt = Date.now();
    tell({ k: 'act', n: G.shown.n, seq: G.shown.seq, ...what });
  }
  /** Whoever keeps the game takes one step of it. */
  function step(what) {
    const g = what.a === 'roll' ? R.roll(G.g, throwOne()) : R.move(G.g, what.piece);
    if (g === G.g) { next(); return; } take(g);
  }
  function take(g) { G.g = g; if (keeps()) { if (G.mode === 'online') tellTable(); else save(); } G.queue.push(g); hurryOn?.(); pump(); }
  async function pump() {
    if (G.busy || !G.ready) return; G.busy = true; view.wait(false); $('picks').replaceChildren();
    while (G.queue.length) {
      const g = G.queue.shift(), was = G.shown;
      if (was && was.n === g.n && g.seq === was.seq + 1 && G.queue.length < 3) { rolling(g); await view.play(was, g); } else view.lay(g);
      if (G.queue.length === 0 && G.g?.n !== g.n) break;
      G.shown = g; if (!game.handOver) chips();
      if (game.handOver && was?.n === g.n && g.phase !== 'over' && g.turn !== was.turn && !G.queue.length) { await handOver(g, g.ev?.lost); if (G.shown !== g) return; }
      chips(); if (g.done?.length > (was?.done?.length ?? 0) && was?.n === g.n && g.phase !== 'over') { sound.win(); toast(`${called(g.done.at(-1))} ${g.done.at(-1) === G.seat && G.mode !== 'same' ? 'are' : 'is'} home ${PLACE[g.done.length - 1]}`); }
    }
    G.busy = false;
    if (G.shown?.phase === 'over') { words(); showResult(); } else next();
  }
  const called = (seat) => (seat === G.seat && G.mode !== 'same' ? 'You' : G.names[seat]);
  let hurryOn = null;
  /** A short rest between turns. It ends early when the game has already gone on elsewhere. */
  const pause = (ms) => (document.hidden || G.queue.length ? Promise.resolve() : new Promise((done) => { hurryOn = done; setTimeout(done, ms); }));
  /** The turn passes: the die goes grey where it lies, and whose turn it is comes up over the board. */
  async function handOver(g, lost) {
    if (lost) { say('small', game.say.rolled(g.ev, called(g.ev.seat), g)); await pause(700); if (G.shown !== g) return; }
    view.owned('nobody'); chips(); say('say', ''); await pause(110); if (G.shown !== g || G.queue.length) return;
    const me = player(g.turn) === 'me' && G.mode !== 'same', b = $('banner'); b.textContent = me ? 'Your turn' : `${G.names[g.turn]}'s turn`; b.style.setProperty('--who', colour(g.turn).paint); b.style.setProperty('--on', G.dye[g.turn] === 1 ? '#2b1a02' : '#fff');
    b.classList.remove('up', 'mine'); void b.offsetWidth; b.classList.add('up'); b.classList.toggle('mine', me); await pause(520);
  }

  /* ---------- on the screen ---------- */

  function rolling(g) { G.rollFor = g.ev?.k === 'roll' ? g.ev.seat : null; say('say', g.ev?.k === 'roll' ? '' : $('say').textContent); if (G.rollFor !== null) view.owned(G.rollFor); }
  /** Whose colour the die has. Until the next player lifts it, the number on it is still the last player's, so it stays grey. */
  const dieOf = (g) => (g.phase === 'over' ? null : g.phase === 'roll' && !view.shaken && g.ev?.seat !== g.turn ? 'nobody' : g.turn);
  function words() {
    const g = G.shown; if (!g) return; let text = '', small = ''; view.owned(dieOf(g));
    if (g.phase === 'over') text = g.draw ? 'It\'s a draw' : wins(g.result[0]);
    else {
      const me = player(g.turn) === 'me', name = G.names[g.turn], ev = g.ev?.k === 'roll' ? g.ev : null;
      if (g.phase === 'move') text = me ? game.say.move(g, G.mode === 'same' ? name : null) : game.say.wait?.(g, name) ?? `${name} threw a ${g.die}`;
      else {
        const again = g.ev?.seat === g.turn && g.ev.k !== 'gone', whose = !me || G.mode === 'same' ? `${name}'s turn` : again ? 'Throw again' : 'Your turn';
        text = (me && game.say.turn?.(g, `${whose}.`)) || (whose === 'Your turn' ? 'Your turn. Hold the die to shake it' : whose);
      }
      small = ev ? game.say.rolled(ev, called(ev.seat), g) : g.ev || PAIR ? game.say.moved?.(g.ev, called, g, me) ?? '' : '';
      if (G.mode === 'online') {
        if (!isHost() && !net.peer) { text = net.gone ? `${G.names[0]} has closed the game` : 'Finding the line again'; small = net.gone ? '' : `The line to ${G.names[0]} dropped. It picks up by itself.`; } else if (player(g.turn) === 'away' && isHost() || !G.here[g.turn] && !G.bots.includes(g.turn) && !isHost()) small = `${name} has dropped off, so the game plays for them.`;
        else if (!g.seats.includes(G.seat)) small = 'You\'re in the next game.';
      }
    }
    if (net.trouble === 'offline' && !connected() && G.mode === 'online') small = 'Can\'t reach the game server. Check your internet, or switch between Wi-Fi and mobile data.';
    say('say', text); say('small', small); $('die').disabled = !(free() && mine() && g.phase === 'roll');
    $('play').dataset.turn = mine() && free() ? 'mine' : ''; chips();
  }
  /** Names stand by their own corners of the board. */
  function chips() {
    const g = G.shown; if (!g || !G.names) return; const spots = ['c0', 'c1', 'c2', 'c3'];
    for (const id of spots) $(id).hidden = true;
    g.seats.forEach((s, i) => {
      const e = $(spots[game.corner ? game.corner(s, G.mode === 'same' ? 0 : G.seat, g) : [3, 0, 1, 2][(i - Math.max(0, g.seats.indexOf(G.mode === 'same' ? g.seats[0] : G.seat)) + g.seats.length) % g.seats.length]]);
      e.hidden = false; e.classList.toggle('on', g.turn === s && g.phase !== 'over'); e.classList.toggle('off', G.mode === 'online' && !G.here[s] && !G.bots.includes(s));
      const [dot, name, note] = [e.querySelector('i'), e.querySelector('b'), e.querySelector('small')]; dot.style.background = colour(s).paint;
      const n = called(s), t = game.chip(g, s, G.mode === 'same'); if (name.textContent !== n) name.textContent = n; if (note.textContent !== t) note.textContent = t;
    });
  }
  const placeKeys = () => { for (const b of $('picks').children) { const m = view.pieces.get(b.dataset.key); if (!m && !b.at) continue; const p = view.screen(m ? m.getWorldPosition(m.position.clone()) : view.group.localToWorld(b.at.clone())); b.style.transform = `translate(${p.x}px,${p.y}px)`; } };

  /* Press and hold to shake the die, let go to throw it. A quick tap still throws at once, and so does the keyboard. */
  const die = $('die'); let held = null;
  const drop = (go) => { if (!held) return; const { shaking } = held; clearTimeout(held.timer); held = null; if (shaking) { view.shake(go ? 'go' : false); if (!go) view.owned(dieOf(G.shown)); } if (go) act({ a: 'roll' }); };
  die.addEventListener('pointerdown', (e) => {
    if (held || !e.isPrimary || e.button > 0) return; sound.wake(); if (!free() || !mine() || G.shown.phase !== 'roll') return;
    held = { id: e.pointerId, shaking: false }; held.timer = setTimeout(() => { if (held) { held.shaking = true; view.owned(G.shown.turn); view.shake(true); } }, 160); try { die.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
  });
  die.addEventListener('pointerup', (e) => { if (held?.id === e.pointerId) drop(true); });
  die.addEventListener('pointercancel', () => drop(false)); die.addEventListener('contextmenu', (e) => e.preventDefault());
  die.addEventListener('click', (e) => { if (e.detail === 0) { sound.wake(); act({ a: 'roll' }); } });          // from the keyboard or a screen reader
  $('view').addEventListener('pointerdown', (e) => { sound.wake(); view.tap(e.clientX, e.clientY); });
  addEventListener('keydown', (e) => {
    if (document.body.dataset.screen !== 'play' || document.querySelector('dialog[open]')) return;
    if (e.code === 'Escape') { openMenu(); return; }
    if ((e.code === 'Space' || e.code === 'Enter') && e.target === document.body && !$('die').disabled) { e.preventDefault(); sound.wake(); act({ a: 'roll' }); }
    if (/^Digit[1-4]$/.test(e.code)) $('picks').children[Number(e.code[5]) - 1]?.click();
  });
  function frame(now) { requestAnimationFrame(frame); if (document.body.dataset.screen === 'play') view.frame(now); }

  /* ---------- starting and ending ---------- */

  let loading = null;
  const load = () => (loading ||= view.load().catch((e) => { console.error(e); loading = null; return 'no'; }));
  async function enter() {
    noteFriends();
    closeSheets(); show('play'); awake(); const g = G.g;
    if (!view.scene) { $('loading').hidden = false; say('loadWords', game.loading); await new Promise((r) => setTimeout(r, 30)); }
    if (await load() === 'no') { say('loadWords', 'This browser can\'t draw 3D. Try another browser, or update this one.'); return; }
    if (!G.mode) return; view.resize(); $('loading').hidden = true;
    G.ready = true; G.queue = G.queue.filter((q) => q.n === G.g.n && q.seq > g.seq); view.seat = G.mode === 'same' ? 0 : G.seat; view.dyes = G.dye; view.lay(g); G.shown = g; G.busy = false; chips();
    if (game.handOver && g.seq === 0) { G.busy = true; await handOver(g); if (G.shown !== g) return; G.busy = false; }
    pump();
  }
  function start(more) {
    if (more && game.again && !G.picked && keeps()) G.opts = game.again(G.opts); G.picked = false; sideNames();
    let seats = [0, 1, 2, 3].slice(0, G.count); const { bots } = openSeats();
    if (G.mode === 'online') { if (!isHost()) return; seats = [0, ...net.guests.filter((g) => g.peer).map((g) => g.seat)]; if (seats.length < 2) return; }
    G.bots = bots; seats = [...seats, ...bots].sort();
    const old = G.g?.result, last = old?.findLast((s) => seats.includes(s));
    G.g = R.newGame({ n: (G.g?.n || 0) + 1, seats, opts: G.opts, first: last ?? seats[Math.floor(Math.random() * seats.length)] });
    Object.assign(G, { queue: [], ready: false, shown: null, resulted: null, away: null }); if (G.mode === 'online') tellTable(); else save(); enter();
  }
  /** Two sides that are not alike go by what they are when both are played on one phone. */
  function sideNames() { if (G.mode === 'same' && game.sides) G.names = [...game.sides(G.opts), '', '']; }
  const wins = (seat) => `${called(seat)} ${called(seat) === 'You' || (G.mode === 'same' && game.sides) ? 'win' : 'wins'}`;
  function showResult() {
    const g = G.shown, id = `${net.code}:${g.n}`; if (G.resulted === id) return; G.resulted = id; view.wait(false);
    const won = g.result[0], at = g.result.indexOf(G.seat); if (!g.draw && (G.mode === 'same' || at === 0)) sound.win(); if (G.mode !== 'online') store.drop('local');
    setTimeout(() => {
      if (G.shown !== g) return; closeSheets();
      $('resultTitle').textContent = g.draw ? 'It\'s a draw' : wins(won);
      $('resultList').replaceChildren(...g.result.map((s) => { const li = document.createElement('li'), dot = document.createElement('i'), who = document.createElement('b'), t = document.createElement('span'); dot.style.background = colour(s).paint; who.textContent = called(s); t.textContent = game.scores(g, s); li.classList.toggle('me', s === G.seat && G.mode !== 'same'); li.append(dot, who, t); return li; }));
      if (game.why) $('resultWhy').textContent = game.why(g, called);
      resultButtons(); openSheet('result');
    }, 900);
  }
  function resultButtons() {
    const lead = keeps(), alone = G.mode === 'online' && isHost() && !connected();
    $('nextBtn').hidden = !lead; $('nextBtn').disabled = alone; $('resultChange').hidden = !lead;
    $('resultWait').textContent = lead ? (alone ? 'Waiting for your friends to come back.' : '') : net.gone ? `${G.names[0]} has closed the game.` : `${G.names[0]} starts the next game.`;
  }
  $('result').addEventListener('cancel', (e) => e.preventDefault());
  $('nextBtn').addEventListener('click', () => { sound.wake(); start(true); });
  $('resultChange').addEventListener('click', () => openSetup('change'));
  $('resultLeave').addEventListener('click', () => leave());

  let lock = null;
  async function awake() { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* the phone may dim */ } }
  document.addEventListener('visibilitychange', () => { if (document.hidden) view.hurry(); else if (document.body.dataset.screen === 'play') { awake(); view.dirty = true; } });

  /* ---------- menus ---------- */

  function openMenu() {
    $('menuTitle').textContent = game.title; $('againBtn').hidden = !keeps(); $('fullBtn').hidden = !document.fullscreenEnabled; $('fullBtn').textContent = document.fullscreenElement ? 'Leave full screen' : 'Fill the screen'; soundWords(); openSheet('menu');
  }
  const soundWords = () => { $('soundBtn').textContent = sound.soundOn() ? 'Turn the sound off' : 'Turn the sound on'; };
  $('menuBtn').addEventListener('click', openMenu);
  $('soundBtn').addEventListener('click', () => { sound.wake(); sound.setSound(!sound.soundOn()); soundWords(); });
  $('againBtn').addEventListener('click', () => start());
  $('fullBtn').addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); $('menu').close(); });
  $('leaveBtn').addEventListener('click', () => leave());
  for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => b.closest('dialog').close());
  for (const b of document.querySelectorAll('[data-open]')) b.addEventListener('click', () => openSheet(b.dataset.open));

  function leave() { if (G.mode === 'online') { tell({ k: 'bye' }); forget(); } goHome(true); }
  /** Back to the front page. The game can be picked up again unless this is goodbye. */
  function goHome(bye = false) {
    closeSheets(); clearTimeout(auto); view.hurry(); hurryOn?.(); lock?.release?.().catch(() => {}); lock = null;
    const link = net.link; if (link) net.closing = new Promise((done) => setTimeout(done, bye ? 400 : 0)).then(() => link.stop());
    net.release?.(); Object.assign(net, { link: null, peer: null, guests: [], release: null, trouble: null, gone: false, code: null, with: null, who: null });
    Object.assign(G, { mode: null, g: null, shown: null, queue: [], ready: false, busy: false, here: [], taken: [], seat: 0, bots: [] });
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    $('front').hidden = false; $('lobby').hidden = true; show('home'); offerResume();
  }
  addEventListener('popstate', () => { if (!location.hash && G.mode) goHome(); });

  function offerResume() {
    const t = store.get('table'), l = store.get('local'), b = $('resume'), far = t && t.met && Date.now() - t.at < 432e5, near = l && Date.now() - l.at < 6048e5 && R.validGame(l.g) && l.g.phase !== 'over';
    b.hidden = !(far || near); $('goOnline').classList.toggle('main', b.hidden); if (b.hidden) return;
    if (far && !(near && l.at > t.at)) { const others = t.names.filter((n, s) => n && s !== t.seat && t.taken?.[s]); b.textContent = others.length ? `Back to ${list(others)}` : 'Back to your game'; b.onclick = () => { sound.wake(); openTable(t.code); }; } else { b.textContent = 'Carry on with your game'; b.onclick = () => { sound.wake(); Object.assign(G, { mode: l.mode, seat: 0, names: l.names, opts: l.opts, dye: validDyes(l.dye) ? l.dye : [...LIKES], ...(l.bots ? { count: l.count, cpu: l.cpu, bots: l.bots } : l.mode === 'solo' ? { count: 1, cpu: l.count - 1, bots: l.g.seats.filter((s) => s) } : { count: l.count, cpu: 0, bots: [] }), g: l.g, queue: [], ready: false, resulted: null }); history.pushState(null, '', '#here'); enter(); }; }
  }

  /* ---------- setting up ---------- */

  let setupFor = 'host', dyes = [0];
  /** The colour picker: a row for me, or one for each person when everybody plays on this phone. Taking somebody's colour gives them mine. */
  function dyeRows() {
    const many = dyes.length > 1, held = setupFor === 'change' && G.mode === 'online' ? others(0) : [];
    showSwatches($('dyeField'), dyes.map((mine, i) => ({ label: many ? `Player ${i + 1}` : 'Your colour', name: `dye${i}`, colours: COLOURS, mine, closed: held, pick: (k) => { const was = dyes.indexOf(k); if (was >= 0) dyes[was] = dyes[i]; dyes[i] = k; dyeRows(); } })));
  }
  /** As many rows as there are people here, keeping what was picked. */
  function dyeFor(n) { while (dyes.length < n) dyes.push(LIKES.find((c) => !dyes.includes(c))); dyes.length = n; dyeRows(); }
  function openSetup(kind) {
    setupFor = kind; const saved = store.get('me') || {}, solo = kind === 'solo' || (kind === 'change' && G.mode === 'solo'), here = kind === 'change' && G.mode === 'online' ? 1 + net.guests.filter((g) => g.peer).length : 0;
    $('setupTitle').textContent = { host: 'Set up the game', guest: 'You\'re invited', same: 'Play on this phone', solo: 'Play the computer' }[kind] || 'Change the game';
    for (const e of document.querySelectorAll('[data-first]')) e.textContent = kind === 'same' || (kind === 'change' && G.mode === 'same') ? e.dataset.first : e.dataset.me;
    $('setupGo').textContent = { host: 'Get the link', guest: 'Join the game' }[kind] || (kind === 'change' && G.mode === 'online' ? 'Done' : 'Start');
    $('nameField').hidden = !(kind === 'host' || kind === 'guest'); $('optionField').hidden = kind === 'guest'; $('countField').hidden = PAIR || kind === 'guest' || solo; $('cpuField').hidden = PAIR || kind === 'guest'; for (const e of document.querySelectorAll('[data-solo]')) e.hidden = !solo; $('name').value = saved.name || myName();
    const f = $('setupForm').elements, o = kind === 'change' ? G.opts : { ...game.opts, ...saved.opts }; for (const [k, v] of Object.entries(o)) if (f[k]) f[k].value = v; if (!PAIR) { f.count.value = String(kind === 'change' && !solo ? G.count : saved.count || 2); f.cpu.value = String(kind === 'change' ? G.cpu : solo ? saved.rivals || 3 : saved.cpu || 0);
    for (const c of f.count) c.disabled = Number(c.value) < here; }                       // nobody who has joined is sent away
    const here1 = kind === 'same' || (kind === 'change' && G.mode === 'same'), keep = kind === 'change' ? (here1 ? G.dye.slice(0, G.count) : [G.dye[G.seat]]) : here1 ? (validDyeList(saved.dyes) ? saved.dyes : [0]) : [validDye(saved.dye) ? saved.dye : 0];
    dyes = [...keep]; dyeFor(here1 ? (PAIR ? 2 : Number(f.count.value)) : 1); if (!PAIR) fitComputers(); openSheet('setup'); $('setup').scrollTop = 0;
  }
  /** Four places in all, so more people leave room for fewer computers. */
  function fitComputers() {
    const f = $('setupForm').elements, solo = $('countField').hidden, most = SEATS - (solo ? 1 : Number(f.count.value));
    for (const c of f.cpu) { const n = Number(c.value); c.closest('label').hidden = solo ? n === 0 : n === 3; c.disabled = n > most; }
    if (Number(f.cpu.value) > most) f.cpu.value = String(most);
  }
  $('countField').addEventListener('change', () => { fitComputers(); if (dyes.length > 1 || setupFor === 'same') dyeFor(Number($('setupForm').elements.count.value)); });
  $('goOnline').addEventListener('click', () => { sound.wake(); openSetup('host'); });
  $('goSame').addEventListener('click', () => { sound.wake(); openSetup('same'); });
  $('goSolo').addEventListener('click', () => { sound.wake(); openSetup('solo'); });
  const giveUp = () => { if (setupFor === 'guest' || (net.code && !G.mode)) goHome(); };      // the link they opened goes too
  $('setup').addEventListener('cancel', giveUp);
  $('setupForm').addEventListener('submit', (e) => {
    if (e.submitter?.value === 'cancel') { giveUp(); return; }
    sound.wake();
    const f = $('setupForm').elements, name = cleanName(f.name.value), opts = Object.fromEntries(Object.keys(game.opts).map((k) => [k, f[k].value])), saved = store.get('me') || {}, sized = PAIR ? setupFor !== 'guest' : !$('cpuField').hidden, solo = PAIR ? setupFor === 'solo' || (setupFor === 'change' && G.mode === 'solo') : $('countField').hidden, count = solo ? 1 : PAIR ? 2 : Number(f.count.value), cpu = PAIR ? Number(solo) : Number(f.cpu.value);
    store.set('me', { ...saved, ...($('nameField').hidden ? {} : { name }), ...($('optionField').hidden ? {} : { opts }), ...(sized && !PAIR ? (solo ? { rivals: cpu } : { count, cpu }) : {}), dye: setupFor === 'same' ? saved.dye : dyes[0], ...(dyes.length > 1 ? { dyes } : {}) });
    if (!$('optionField').hidden && R.validOpts(opts)) { G.opts = opts; G.picked = true; } if (sized) Object.assign(G, { count, cpu });
    if (!$('nameField').hidden) myName(name);
    if (setupFor === 'host') host(name, dyes[0]); else if (setupFor === 'guest') join(name, dyes[0]);
    else if (setupFor === 'change' && G.mode === 'online') { while (net.guests.length >= G.count && net.guests.some((g) => !g.peer)) net.guests.splice(net.guests.findIndex((g) => !g.peer), 1); if (!others(0).includes(dyes[0])) net.wish = dyes[0]; tellTable(); }
    else {
      if (setupFor !== 'change') Object.assign(G, { mode: setupFor, seat: 0, g: null }); G.dye = dealt(dyes.map((c, i) => [i, c])); G.names = G.mode === 'solo' ? BOTS.with(0, 'You') : computers([0, 1, 2, 3].map((q) => colour(q).name), openSeats().bots);
      if (location.hash !== '#here') history.pushState(null, '', '#here'); start();
    }
  });

  /* ---------- playing by link ---------- */

  /** The link to this table. A guest waiting for the person who keeps the game asks them to do so. */
  const linkNow = () => roomLink('game', net.code, !isHost());
  /** A game has begun: remember who with. */
  function noteFriends() {
    if (G.mode !== 'online' || !G.g) return;
    const people = isHost() ? net.guests.map((g) => ({ id: g.me, seat: g.seat })) : [0, 1, 2, 3].filter((s) => s !== G.seat && G.taken[s]).map((seat) => ({ id: net.who?.[seat], seat }));
    played({ room: net.code, lead: isHost(), game: game.folder, people: people.filter((p) => G.g.seats.includes(p.seat) && G.names[p.seat]).map((p) => ({ id: cleanId(p.id, G.names[p.seat]), name: G.names[p.seat] })) });
  }
  /** One tap on people I've played with: back into our game if it is still on, or a new table in our own room. */
  function playWith(f) {
    sound.wake(); if (G.mode) goHome(); const t = store.get('table'), me = store.get('me') || {}, name = me.name || myName();
    if (t?.code === f.room) { if (t.g && t.g.phase !== 'over') { openTable(f.room); return; } store.drop('table'); store.drop('table', sessionStorage); }
    const count = f.names.length + 1; Object.assign(net, { code: f.room, with: f });
    if (R.validOpts({ ...game.opts, ...me.opts })) G.opts = { ...game.opts, ...me.opts }; Object.assign(G, { count, cpu: PAIR ? 0 : Math.min(me.cpu || 0, SEATS - count) });
    if (f.lead) host(name, validDye(me.dye) ? me.dye : 0); else join(name, validDye(me.dye) ? me.dye : 0);
  }

  function save() {
    if (G.mode === 'online') { if (!net.code) return; const rec = { code: net.code, seat: G.seat, id: net.id, said: net.said, names: G.names, taken: G.taken, opts: G.opts, count: G.count, cpu: G.cpu, bots: G.bots, dye: G.dye, wish: net.wish, g: G.g, met: net.met, at: Date.now(), guests: net.guests.map(({ seat, id, name, dye, me }) => ({ seat, id, name, dye, me })) }; store.set('table', rec, sessionStorage); store.set('table', rec); } else if (G.g) store.set('local', { mode: G.mode, names: G.names, opts: G.opts, count: G.count, cpu: G.cpu, bots: G.bots, dye: G.dye, g: G.g, at: Date.now() });
  }
  function forget() { if (store.get('table')?.code === net.code) store.drop('table'); store.drop('table', sessionStorage); }

  /** One tab per seat: a second tab opened from the same link joins as someone new. */
  async function claim(code, id) {
    if (!navigator.locks) return true;
    return new Promise((done) => { navigator.locks.request(`${KEY}:${code}:${id}`, { ifAvailable: true }, (held) => { if (!held) { done(false); return undefined; } done(true); return new Promise((release) => { net.release = release; }); }).catch(() => done(true)); });
  }
  /** `at` is the link that was opened, when there was one. */
  async function openTable(code, at = null) {
    let rec = store.get('table', sessionStorage); if (rec?.code !== code) rec = store.get('table');
    if (rec?.code === code && R.validOpts(rec.opts) && (!rec.g || R.validGame(rec.g)) && Array.isArray(rec.guests) && await claim(code, rec.id)) {
      Object.assign(net, { code, id: rec.id, said: rec.said || '', wish: rec.wish, met: rec.met, guests: rec.guests.map((g) => ({ ...g, peer: null })) });
      Object.assign(G, { mode: 'online', seat: rec.seat, names: rec.names, taken: rec.taken || [], here: [], opts: rec.opts, ...table(rec), g: rec.seat === 0 ? rec.g : null, queue: [], ready: false, resulted: null });
      if (location.hash !== `#game=${code}`) history.pushState(null, '', `#game=${code}`);
      startLink(); showLobby();
      // The host's phone holds the game, so it goes straight back into one that is on.
      if (isHost() && G.g && G.g.phase !== 'over') { G.here = [true, false, false, false]; G.away = Date.now(); enter(); }
      return;
    }
    const f = friendsIn(code); if (f && at) { playWith(f); return; }
    net.code = code; openSetup(at && leads(at) ? 'host' : 'guest');
  }
  async function host(name, wish) {
    Object.assign(net, { code: net.code || newCode(), id: newCode(), said: name, wish, guests: [], met: false });
    Object.assign(G, { mode: 'online', seat: 0, g: null, bots: [], here: [true, false, false, false], taken: [true, false, false, false] }); dyeSeats(); nameSeats();
    await claim(net.code, net.id); showCode(); startLink(); save(); showLobby(); preload();
  }
  async function join(name, wish) {
    Object.assign(net, { id: newCode(), said: name, wish, guests: [], met: false });
    Object.assign(G, { mode: 'online', seat: 1, g: null, names: ['', name, '', ''], taken: [], here: [], bots: [] }); await claim(net.code, net.id); showCode(); startLink(); showLobby();
  }
  const showCode = () => { if (location.hash !== `#game=${net.code}`) history[location.hash ? 'replaceState' : 'pushState'](null, '', `#game=${net.code}`); };
  async function startLink() {
    const code = net.code; Object.assign(net, { peer: null, gone: false, trouble: null, full: false });
    if (net.link) { net.closing = net.link.stop(); net.link = null; }
    await net.closing; if (net.code !== code || G.mode !== 'online' || net.link) return;
    net.link = new Link(game.app, code, {
      onUp: (peer) => { if (!isHost()) net.link.send({ k: 'hello', id: net.id, name: net.said, dye: net.wish, me: myId() }, peer); },
      onDown: (peer) => { if (isHost()) { const g = net.guests.find((x) => x.peer === peer); if (g) { g.peer = null; tellTable(); next(); } } else if (peer === net.peer) { net.peer = null; lobbyWords(); words(); } },
      onMsg: receive, onTrouble: (kind) => { net.trouble = kind; lobbyWords(); words(); },
    });
  }
  /** Colours that somebody else at the table has. */
  const others = (seat) => [0, 1, 2, 3].filter((s) => s !== seat && G.taken[s]).map((s) => G.dye[s]);
  const tell = (msg) => { if (G.mode !== 'online' || !net.link) return; const to = isHost() ? net.guests.filter((g) => g.peer).map((g) => g.peer) : net.peer; if (to?.length) net.link.send(msg, to); };

  function receive(m, peer) {
    if (isHost()) {
      if (m.k === 'hello') { seatGuest(m, peer); return; }
      const who = net.guests.find((x) => x.peer === peer); if (!who) return;
      if (m.k === 'act') { const g = G.g; if (g && g.phase !== 'over' && g.n === m.n && g.seq === m.seq && g.turn === who.seat && (m.a === 'roll' || m.a === 'move')) step({ a: m.a, piece: m.piece }); else tellTable(); }
      else if (m.k === 'dye') { if (validDye(m.c) && !others(who.seat).includes(m.c)) who.dye = m.c; tellTable(); }
      else if (m.k === 'bye') {
        net.guests = net.guests.filter((x) => x !== who); toast(`${G.names[who.seat]} has left`); const g = G.g && R.withdraw(G.g, who.seat);
        if (g && g !== G.g) take(g); else tellTable();
      }
      return;
    }
    if (m.k === 'table') { takeTable(m, peer); return; }
    if (peer !== net.peer) { if (m.k === 'full' && !net.peer) { net.full = true; G.count = validCount(m.count) ? m.count : SEATS; lobbyWords(); } return; }
    if (m.k === 'bye') { net.gone = true; net.peer = null; lobbyWords(); words(); if ($('result').open) resultButtons(); }
  }
  /** Host: someone says hello. A known face gets their own seat back, and so does the same name from another browser. */
  function seatGuest(m, peer) {
    if (typeof m.id !== 'string' || m.id.length > 40) return;
    let g = net.guests.find((x) => x.id === m.id); const on = G.g && G.g.phase !== 'over';
    if (!g) {
      const playing = (s) => on && G.g.seats.includes(s), kept = (s) => s === 0 || net.guests.some((x) => x.seat === s) || playing(s), places = [0, 1, 2, 3], name = cleanName(m.name);
      let seat = places.filter((s) => kept(s) && !(playing(s) && G.bots.includes(s))).length < G.count ? places.find((s) => !kept(s)) : null;
      if (seat === null) { const off = net.guests.find((x) => !x.peer && (!playing(x.seat) || x.name === name)); if (!off) { net.link.send({ k: 'full', count: G.count }, peer); return; } seat = off.seat; net.guests = net.guests.filter((x) => x !== off); }
      g = { id: m.id, seat }; net.guests.push(g);
    }
    Object.assign(g, { peer, name: cleanName(m.name), me: cleanId(m.me, cleanName(m.name)) }); if (validDye(m.dye)) g.dye ??= m.dye; net.trouble = null; net.met = true; G.away = null; tellTable(); next();
  }
  /** Host: colours can change until a game is on. */
  function dyeSeats() { if (!G.g || G.g.phase === 'over') G.dye = dealt([[0, net.wish], ...net.guests.map((g) => [g.seat, g.dye])]); }
  function nameSeats() {
    const names = ['', '', '', '']; for (let s = 0; s < SEATS; s++) { const g = net.guests.find((x) => x.seat === s); if (s && !g) { if (G.g?.seats.includes(s)) names[s] = G.names[s]; continue; } const base = (s === 0 ? net.said : g.name) || colour(s).name; let name = base; for (let i = 2; names.includes(name); i++) name = `${base} ${i}`; names[s] = name; }
    G.names = computers(names, G.g && G.g.phase !== 'over' ? G.bots : []);
  }
  /** Host: tell everyone who is here and how the game stands. */
  function tellTable() {
    if (!isHost() || G.mode !== 'online') return; dyeSeats(); nameSeats();
    G.here = [0, 1, 2, 3].map((s) => s === 0 || net.guests.some((g) => g.seat === s && !!g.peer)); G.taken = [0, 1, 2, 3].map((s) => s === 0 || net.guests.some((g) => g.seat === s));
    for (const g of net.guests) if (g.peer) net.link.send({ k: 'table', seat: g.seat, names: G.names, here: G.here, taken: G.taken, opts: G.opts, count: G.count, cpu: G.cpu, bots: G.bots, dye: G.dye, who: [0, 1, 2, 3].map((s) => (s ? net.guests.find((x) => x.seat === s)?.me || null : myId())), g: G.g }, g.peer);
    save(); lobbyWords(); if (!G.busy) words(); if ($('result').open) resultButtons();
  }
  /** Guest: the host's word on everything. */
  function takeTable(m, peer) {
    if (!Number.isInteger(m.seat) || m.seat < 1 || m.seat >= SEATS || !R.validOpts(m.opts) || (m.g && !R.validGame(m.g)) || ![m.names, m.here, m.taken].every((a) => Array.isArray(a) && a.length === SEATS)) return;
    const was = G.g, fresh = net.peer !== peer; Object.assign(net, { peer, gone: false, full: false, trouble: null, met: true, who: Array.isArray(m.who) ? m.who : null });
    Object.assign(G, { seat: m.seat, names: m.names.map(cleanName), here: m.here.map(Boolean), taken: m.taken.map(Boolean), opts: m.opts, ...table(m), g: m.g || null }); save(); lobbyWords();
    const g = G.g; if (!g) { if (document.body.dataset.screen === 'play') showLobby(); preload(); return; }
    if ($('result').open) resultButtons();
    if (was?.n !== g.n || document.body.dataset.screen !== 'play') { if (g.phase === 'over' && document.body.dataset.screen !== 'play') { preload(); return; } Object.assign(G, { queue: [], ready: false, shown: null, resulted: null }); enter(); return; }
    if (g.seq > was.seq) { G.queue.push(g); hurryOn?.(); pump(); } else if (fresh || !G.busy) { G.asked = null; if (!G.busy) next(); }
  }
  /** Set the board up while people are still gathering, so that the start is quick. */
  function preload() { if (document.body.dataset.screen === 'home' && G.mode === 'online') { clearTimeout(preload.t); preload.t = setTimeout(() => { if (G.mode === 'online') load(); }, 1200); } }

  /* ---------- the lobby ---------- */

  function showLobby() { closeSheets(); $('front').hidden = true; $('lobby').hidden = false; show('home'); lobbyWords(); }
  function lobbyWords() {
    if (G.mode !== 'online' || $('lobby').hidden) return;
    const lead = isHost(), n = G.here.filter(Boolean).length, met = lead || !!net.peer, again = net.with && (lead ? n < 2 : !met) ? waitWords(net.with, lead) : null;
    $('lobbyTitle').textContent = again ? again.title : lead ? (G.count === 2 ? 'Bring your friend in' : 'Bring them in') : met ? 'You\'re in' : 'Joining';
    $('lobbyText').textContent = met ? `${game.optsWords(G.opts)} ${lead ? `A game for ${COUNT[G.count]}${G.cpu ? ` people and ${G.cpu === 1 ? 'a computer' : `${COUNT[G.cpu]} computers`}` : ''}.` : `${G.names[0]} starts the game.`}` : again ? '' : 'Looking for your friend\'s phone.';
    $('lobbySeats').hidden = !met;
    const { spare, bots } = openSeats(), rows = [...[0, 1, 2, 3].filter((s) => G.taken[s] || spare.includes(s)), ...bots];
    $('lobbySeats').replaceChildren(...rows.map((s) => {
      const li = document.createElement('li'), dot = document.createElement('i'), who = document.createElement('b'), what = document.createElement('small'), taken = G.taken[s], bot = bots.includes(s);
      dot.style.background = colour(s).paint; who.textContent = bot ? computers([], bots)[s] : taken ? (s === G.seat ? `${G.names[s]} (you)` : G.names[s]) : 'Free';
      what.textContent = bot || (taken && G.here[s]) ? colour(s).name : taken ? 'Away' : ''; li.classList.toggle('in', !!(bot || (taken && G.here[s]))); li.append(dot, who, what); return li;
    }));
    $('lobbyDyes').hidden = !met || !!(G.g && G.g.phase !== 'over');
    showSwatches($('lobbyDyes'), [{ label: 'Your colour', name: 'lobbyDye', colours: COLOURS, mine: G.dye[G.seat], closed: others(G.seat), pick: (k) => { sound.wake(); net.wish = k; store.set('me', { ...(store.get('me') || {}), dye: k }); if (lead) tellTable(); else tell({ k: 'dye', c: k }); } }]);
    $('lobbyLink').hidden = !lead && !again; $('shareUrl').textContent = lead || again ? linkNow() : ''; $('share').hidden = !navigator.share;
    $('lobbyStart').hidden = !lead || n < 2; $('lobbyStart').textContent = `Start with ${COUNT[n]}`; $('share').classList.toggle('main', n < 2); $('copy').classList.toggle('main', !navigator.share && n < 2);
    $('lobbyChange').hidden = !lead;
    $('lobbyWait').textContent = net.trouble === 'offline' ? 'Can\'t reach the game server. Check your internet, or switch between Wi-Fi and mobile data.'
        : net.full ? FULL[G.count] : net.gone ? 'Your friend has closed this game.'
          : again ? again.wait : lead ? (n < 2 ? `Keep this page open. ${G.count === 2 ? 'Your friend shows up here on joining.' : 'They show up here as they join.'}` : '') : met ? 'Keep this page open.' : 'Ask them to keep their page open.';
  }
  $('share').addEventListener('click', () => { navigator.share({ title: game.title, text: game.invite, url: linkNow() }).catch(() => {}); });
  $('copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(linkNow()); toast('Link copied'); } catch { getSelection().selectAllChildren($('shareUrl')); toast('Press and hold the link to copy it'); } });
  $('lobbyStart').addEventListener('click', () => { sound.wake(); start(); });
  $('lobbyChange').addEventListener('click', () => { sound.wake(); openSetup('change'); });
  $('lobbyLeave').addEventListener('click', () => leave());
  document.addEventListener('pointerdown', () => sound.wake(), { once: true });

  friendsList({ button: $('friendsBtn'), start: playWith, most: PAIR ? 1 : 3 });
  const openLink = (at) => { history.replaceState(null, '', `#game=${at.room}`); openTable(at.room, at); }, first = roomInUrl('game');
  if (first) openLink(first); else { if (location.hash) history.replaceState(null, '', location.pathname + location.search); offerResume(); }
  addEventListener('hashchange', () => { const at = roomInUrl('game'); if (at && at.room !== net.code) { if (G.mode) goHome(); openLink(at); } });
  requestAnimationFrame(frame);
  // For tests, and for the curious.
  window.quickie = { G, net, view, R, act, step, take, free, sound };
}
