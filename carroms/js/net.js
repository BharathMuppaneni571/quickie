// A direct phone-to-phone link. Public relays only introduce the two browsers; after
// that everything in the game travels between them, encrypted, with no server of ours.

import { RELAYS, TURN } from './config.js';

// The library gives a browser one identity per load, and the other phone ignores a returning
// identity for up to a minute. A new address fragment loads a fresh copy from the browser's
// own cache, so every time we join we are new and get picked up at once.
let copies = 0;
const freshLibrary = () => import(`../../shared/vendor/trystero.js#${++copies}`);

const APP = 'breysonlabs-carroms-1';
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export function newCode(n = 12) {
  const bytes = crypto.getRandomValues(new Uint8Array(n * 2));
  let out = '';
  for (const b of bytes) if (out.length < n && b < 248) out += ALPHABET[b % 31];
  return out.length === n ? out : newCode(n);
}

export class Link {
  /** handlers: onUp(peerId), onDown(peerId), onMsg(data, peerId), onTrouble(kind) */
  constructor(code, handlers) {
    this.code = code;
    this.h = handlers;
    this.peers = new Map();      // peerId -> time last heard
    this.stopped = false;
    this.generation = 0;
    this.join();
    this.beat = setInterval(() => this.heartbeat(), 4000);
    this.wake = () => { if (document.visibilityState === 'visible') this.checkSoon(); };
    document.addEventListener('visibilitychange', this.wake);
    window.addEventListener('online', this.wake);
  }

  async join() {
    const gen = ++this.generation;
    this.joinedAt = Date.now();
    const config = { appId: APP, password: this.code };
    if (RELAYS.length) config.relayConfig = { urls: RELAYS };
    if (TURN.length) config.turnConfig = TURN;
    let room;
    try {
      const { joinRoom } = await freshLibrary();
      if (this.stopped || gen !== this.generation) return;
      room = joinRoom(config, this.code);
    } catch {
      if (!('RTCPeerConnection' in window)) this.h.onTrouble('unsupported');
      return;                                           // offline: the heartbeat tries again
    }
    this.room = room;
    const live = () => !this.stopped && gen === this.generation;
    this.action = this.room.makeAction('m');
    this.action.onMessage((data, { peerId }) => {
      if (!live() || !data || typeof data !== 'object') return;
      this.peers.set(peerId, Date.now());
      if (data.k !== 'ping') this.h.onMsg(data, peerId);
      else if (data.ask) this.send({ k: 'ping' }, peerId);
    });
    this.room.onPeerJoin(({ peerId }) => {
      if (!live()) return;
      this.peers.set(peerId, Date.now());
      this.h.onUp(peerId);
    });
    this.room.onPeerLeave(({ peerId }) => { if (live()) this.drop(peerId); });
    this.room.onError((e) => {
      if (live() && e.code === 'peer-connect-failed' && !this.peers.size) this.h.onTrouble('blocked');
    });
  }

  drop(peerId) {
    if (this.peers.delete(peerId)) this.h.onDown(peerId);
  }

  send(data, peerId) {
    const target = peerId ?? [...this.peers.keys()];
    if (Array.isArray(target) && !target.length) return;
    this.action?.send(data, { target }).catch(() => { /* the heartbeat notices a dead peer */ });
  }

  heartbeat() {
    const now = Date.now();
    for (const [id, heard] of [...this.peers]) if (now - heard > 14000) this.drop(id);
    if (this.peers.size) { this.send({ k: 'ping' }); this.tries = 0; return; }
    // Nobody here: look again, a little less often each time.
    const wait = Math.min(60000, 15000 * 1.5 ** (this.tries || 0));
    if (now - this.joinedAt > wait && document.visibilityState === 'visible') {
      this.tries = (this.tries || 0) + 1;
      this.rejoin();
    }
  }

  /** Coming back from another app: the old line is often dead, so test it and look again. */
  checkSoon() {
    const asked = Date.now();
    this.tries = 0;
    this.send({ k: 'ping', ask: true });
    clearTimeout(this.soon);
    this.soon = setTimeout(() => {
      for (const [id, heard] of [...this.peers]) if (heard < asked) this.drop(id);
      if (!this.peers.size && Date.now() - this.joinedAt > 5000) this.rejoin();
    }, 3000);
  }

  async rejoin() {
    if (this.stopped || this.rejoining) return;
    this.rejoining = true;
    this.generation++;
    const old = this.room;
    this.room = this.action = null;
    try { await Promise.race([old?.leave(), new Promise((r) => setTimeout(r, 1500))]); } catch { /* already gone */ }
    this.rejoining = false;
    if (!this.stopped) this.join();
  }

  /** Resolves once the room is really closed, so the same table can be opened again. */
  async stop() {
    this.stopped = true;
    clearInterval(this.beat);
    clearTimeout(this.soon);
    document.removeEventListener('visibilitychange', this.wake);
    window.removeEventListener('online', this.wake);
    this.peers.clear();
    try { await this.room?.leave(); } catch { /* already gone */ }
  }
}

const num = (v, lim) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= lim;
const list = (a, n, ok) => Array.isArray(a) && a.length === n && a.every(ok);

/** Never trust the shape of what arrives: a broken message must not break the game. */
export function validState(st) {
  if (!st || typeof st !== 'object' || ![1, 2].includes(st.v)) return false;
  const kind = st.kind ?? 'classic', n = st.n ?? 2;
  if (!['classic', 'race', 'points'].includes(kind) || ![2, 4].includes(n)) return false;
  const sides = kind === 'points' ? n : 2, points = kind === 'points';
  const seat = (v) => Number.isInteger(v) && v >= 0 && v < n, side = (v) => Number.isInteger(v) && v >= 0 && v < sides;
  const flag = (v) => typeof v === 'boolean';
  return num(st.seq, 1e7) && Array.isArray(st.pieces) && st.pieces.length === 19
    && st.pieces.every((p, i) => p && p.id === i && ['w', 'b', 'q'].includes(p.c) && num(p.x, 80) && num(p.y, 80) && flag(p.on))
    && seat(st.turn) && side(st.white) && seat(st.breaker)
    && list(st.scores, sides, (v) => num(v, 2000)) && list(st.games, sides, (v) => num(v, 9))
    && list(st.due, sides, (v) => num(v, 99)) && list(st.opened, sides, flag)
    && (n === 2 || (list(st.away, 4, flag) && seat(st.slot)))
    && ['play', 'place', 'boardEnd', 'gameEnd', 'matchEnd'].includes(st.phase)
    && (['board', 'cover', 'none'].includes(st.queen) || side(st.queen)) && [1, 3].includes(st.bestOf)
    && num(st.boardNo, 999) && num(st.gameNo, 9) && (!points || [1, 3].includes(st.boards))
    && (st.phase !== 'place' || (!points && Array.isArray(st.toPlace) && st.toPlace.length > 0 && seat(st.placing)
      && st.toPlace.every((id) => Number.isInteger(id) && id > 0 && id < 19)))
    && (st.end === null || (typeof st.end === 'object' && (side(st.end.winner) || (points && st.end.winner === null))))
    && Array.isArray(st.log) && st.log.length < 12 && st.log.every((e) => e && typeof e.t === 'string' && (e.by === undefined || seat(e.by)));
}

export const validShot = (s) => !!s && num(s.x, 30) && num(s.y, 30) && num(s.vx, 450) && num(s.vy, 450);
export const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16);
