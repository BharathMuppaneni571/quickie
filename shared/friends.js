// The people you've played with by link, in any of the games, kept on this phone only.
// A group keeps the room it met in, so the same people find each other again with no new link: each of them
// taps the other's name, or one sends the link. Whoever kept the first game keeps the next ones too.

const KEY = 'quickie:friends', ME = 'quickie:me', MOST = 30;
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const isId = (v) => typeof v === 'string' && /^[a-z0-9]{6,40}$/i.test(v), isRoom = (v) => typeof v === 'string' && /^[a-z0-9]{8,24}$/.test(v);

/** A name for this phone that friends' phones know it by. It says nothing about the person. */
export function myId() {
  let id = read(ME); if (isId(id)) return id;
  id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => (n % 36).toString(36)).join(''); write(ME, id); return id;
}
/** What another phone says it is called; its name stands in on phones that don't say. */
export const cleanId = (id, name) => (isId(id) ? id : `name ${String(name).toLowerCase()}`);

const good = (f) => !!f && isRoom(f.room) && typeof f.key === 'string' && Array.isArray(f.names) && f.names.length > 0 && f.names.length < 4 && f.names.every((n) => typeof n === 'string' && n) && Number.isFinite(f.at);
/** Last played with, first. */
export const friends = () => { const l = read(KEY); return Array.isArray(l) ? l.filter(good).sort((a, b) => b.at - a.at) : []; };
export const friendsIn = (room) => friends().find((f) => f.room === room) || null;
export const forgetFriends = (key) => write(KEY, friends().filter((f) => f.key !== key));
export const keepFriends = (f) => write(KEY, [f, ...friends().filter((x) => x.key !== f.key)].slice(0, MOST));
/** A game by link has begun. `people`: everyone but me, [{id, name}]. `lead`: this phone keeps the game. */
export function played({ room, lead, people: all, game }) {
  const people = all.filter((p) => p.id !== myId());           // my own second tab is no friend
  if (!isRoom(room) || !people.length) return;
  keepFriends({ key: people.map((p) => p.id).sort().join(' '), names: people.map((p) => p.name), room, lead: !!lead, game, at: Date.now() });
}

export const listNames = (a) => (a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

/* A link ends in the room's code. A guest who sends one adds "-lead": whoever opens that keeps the game. */
export const roomLink = (word, room, toLead = false) => `${location.origin}${location.pathname}#${word}=${room}${toLead ? '-lead' : ''}`;
export function roomInUrl(word) {
  const m = new RegExp(`^#${word}=([a-z0-9]{8,24})(-lead)?$`).exec(location.hash);
  return m ? { room: m[1], toLead: !!m[2] } : null;
}
/** Does this phone keep the game in that room? */
export const leads = ({ room, toLead }) => friendsIn(room)?.lead ?? toLead;

const GAMES = { carroms: 'Carroms', race: 'Hill Race', ludo: 'Ludo', snakes: 'Snakes and Ladders', daadi: 'Daadi', puli: 'Puli Meka' };
function when(at) {
  const day = (t) => new Date(t).setHours(0, 0, 0, 0), days = Math.round((day(Date.now()) - day(at)) / 864e5);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : days < 7 ? `${days} days ago` : `on ${new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}`;
}
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };

/** The button that opens the list, and the list. `start(friend)` begins this page's game with them. A game for two leaves out groups with `most` friends 1. */
export function friendsList({ button, start, most = 3 }) {
  const sheet = el('dialog', 'sheet friends'), title = el('h2', '', 'Play again with'), rows = el('ul'), says = el('p', 'fine'), close = el('button', 'btn', 'Close');
  title.id = 'friendsTitle'; sheet.setAttribute('aria-labelledby', title.id); close.type = 'button'; close.addEventListener('click', () => sheet.close());
  sheet.append(title, says, rows, close); document.body.append(sheet);
  const row = (f) => {
    const li = el('li'), go = el('button', 'who'), off = el('button', 'off'); go.type = off.type = 'button';
    go.append(el('b', '', listNames(f.names)), el('small', '', `${GAMES[f.game] || 'Played'}, ${when(f.at)}`));
    go.addEventListener('click', () => { sheet.close(); start(f); });
    off.setAttribute('aria-label', `Remove ${listNames(f.names)}`); off.addEventListener('click', () => {
      forgetFriends(f.key); const back = el('button', 'btn', 'Undo'); back.type = 'button';
      back.addEventListener('click', () => { keepFriends(f); li.replaceWith(row(f)); }); li.className = 'gone'; li.replaceChildren(el('span', '', `${listNames(f.names)} removed`), back); back.focus();
    });
    li.append(go, off); return li;
  };
  button.addEventListener('click', () => {
    const l = friends().filter((f) => f.names.length <= most); rows.replaceChildren(...l.map(row)); title.textContent = l.length ? 'Play again with' : 'Your friends';
    says.textContent = l.length ? 'Tap a name to open your table. They join by tapping your name in the same game, or with the link you send.' : 'Everyone you play with by link shows up here, from all the games. Next time, one tap opens your table.';
    sheet.showModal(); sheet.scrollTop = 0;
  });
}

/** The name I last went by, in any game. */
export const myName = (name) => { if (name) write('quickie:name', name); const n = read('quickie:name'); return typeof n === 'string' ? n : ''; };
/** What the lobby says while I wait for people I've played with before. */
export function waitWords(f, lead) {
  const many = f.names.length > 1, who = many && lead ? listNames(f.names) : f.names[0];
  return {
    title: `Waiting for ${who}`,
    wait: lead ? `Keep this page open. ${many ? 'They join by tapping your name in their own list, or with this link.' : `${who} can tap your name in their own list, or open this link.`}`
      : `${who} keeps this game, so it starts once they tap your name in their own list, or open this link. Keep this page open.`,
  };
}
