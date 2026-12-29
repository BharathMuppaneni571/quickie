// A direct phone-to-phone link. Public relays only introduce the two browsers; after
// that everything in the game travels between them, encrypted, with no server of ours.

import { RELAYS, TURN } from './config.js';

// The library gives a browser one identity per load, and the other phone ignores a returning
// identity for up to a minute. A new address fragment loads a fresh copy from the browser's
// own cache, so every time we join we are new and get picked up at once.
let copies = 0;
const freshLibrary = () => import(`./vendor/trystero.js#${++copies}`);

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export function newCode(n = 12) {
  const bytes = crypto.getRandomValues(new Uint8Array(n * 2));
  let out = '';
  for (const b of bytes) if (out.length < n && b < 248) out += ALPHABET[b % 31];
  return out.length === n ? out : newCode(n);
}

export class Link {
  /** handlers: onUp(peerId), onDown(peerId), onMsg(data, peerId), onTrouble(kind) */
  constructor(app, code, handlers) {
    this.app = app;              // each game keeps its own rooms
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
    const config = { appId: this.app, password: this.code };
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

export const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16);
