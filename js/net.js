// A direct phone-to-phone link. Public relays only introduce the two browsers; after
// that everything in the game travels between them, encrypted, with no server of ours.

import { joinRoom } from '../vendor/trystero.js';
import { RELAYS, TURN } from './config.js';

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

  join() {
    const gen = ++this.generation;
    this.joinedAt = Date.now();
    const config = { appId: APP, password: this.code };
    if (RELAYS.length) config.relayConfig = { urls: RELAYS };
    if (TURN.length) config.turnConfig = TURN;
    try {
      this.room = joinRoom(config, this.code);
    } catch {
      this.h.onTrouble('unsupported');
      return;
    }
    const live = () => !this.stopped && gen === this.generation;
    this.action = this.room.makeAction('m');
    this.action.onMessage((data, { peerId }) => {
      if (!live() || !data || typeof data !== 'object') return;
      this.peers.set(peerId, Date.now());
      if (data.k !== 'ping') this.h.onMsg(data, peerId);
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
    if (this.peers.size) this.send({ k: 'ping' });
    else if (now - this.joinedAt > 45000 && document.visibilityState === 'visible') this.rejoin();
  }

  /** Coming back from another app: the old connection is often dead, so look again. */
  checkSoon() {
    this.send({ k: 'ping' });
    clearTimeout(this.soon);
    this.soon = setTimeout(() => { if (!this.peers.size && Date.now() - this.joinedAt > 8000) this.rejoin(); }, 2500);
  }

  async rejoin() {
    if (this.stopped || this.rejoining) return;
    this.rejoining = true;
    this.generation++;
    try { await this.room?.leave(); } catch { /* already gone */ }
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
const pair = (a, lim) => Array.isArray(a) && a.length === 2 && a.every((v) => num(v, lim));

/** Never trust the shape of what arrives: a broken message must not break the game. */
export function validState(st) {
  return !!st && typeof st === 'object' && st.v === 1 && num(st.seq, 1e7) && Array.isArray(st.pieces) && st.pieces.length === 19
    && st.pieces.every((p, i) => p && p.id === i && ['w', 'b', 'q'].includes(p.c) && num(p.x, 80) && num(p.y, 80) && typeof p.on === 'boolean')
    && [0, 1].includes(st.turn) && [0, 1].includes(st.white) && [0, 1].includes(st.breaker)
    && pair(st.scores, 99) && pair(st.games, 9) && pair(st.due, 99) && Array.isArray(st.opened) && st.opened.length === 2
    && ['play', 'place', 'boardEnd', 'gameEnd', 'matchEnd'].includes(st.phase)
    && ['board', 'cover', 0, 1].includes(st.queen) && [1, 3].includes(st.bestOf)
    && num(st.boardNo, 999) && num(st.gameNo, 9)
    && (st.phase !== 'place' || (Array.isArray(st.toPlace) && st.toPlace.length > 0 && [0, 1].includes(st.placing)
      && st.toPlace.every((id) => Number.isInteger(id) && id > 0 && id < 19)))
    && (st.end === null || (typeof st.end === 'object' && [0, 1].includes(st.end.winner)))
    && Array.isArray(st.log) && st.log.length < 12 && st.log.every((e) => e && typeof e.t === 'string');
}

export const validShot = (s) => !!s && num(s.x, 22) && num(s.y, 30) && num(s.vx, 450) && num(s.vy, 450);
export const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16);
