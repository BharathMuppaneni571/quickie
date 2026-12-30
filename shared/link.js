// How the phones in a game reach each other: through our own small server (server/meet.js). It passes notes between
// the phones in a room, so a game can start at once on any network. As soon as two phones have a direct line, their
// notes take that instead, and the server only stands by in case the line drops. Notes are numbered and kept until the other phone has them, so
// none is lost, doubled or out of turn when the way changes or a phone comes back from another app.

import { MEET } from './config.js';

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
/** A code nobody can guess: for a table, and for each phone at it. */
export function newCode(n = 12) {
  const bytes = crypto.getRandomValues(new Uint8Array(n * 2));
  let out = '';
  for (const b of bytes) if (out.length < n && b < 248) out += ALPHABET[b % 31];
  return out.length === n ? out : newCode(n);
}
export const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16);

const ICE = [{ urls: 'stun:stun.cloudflare.com:3478' }];
const PING = 4000, SILENT = 14000, BLINK = 6000, LATE = 3500, KEEP = 600, ALIVE = 20000, PATIENCE = 8000;

/** The server never sees the code in the link, only this. */
async function roomName(app, code) {
  const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${app}:${code}`));
  return [...new Uint8Array(sum)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class Link {
  /** app: each game keeps its own rooms. handlers: onUp(id), onDown(id), onMsg(data, id), onTrouble('offline', or null once it is over) */
  constructor(app, code, handlers) {
    this.h = handlers; this.me = newCode(); this.peers = new Map(); this.here = new Set(); this.shut = Date.now(); this.misses = 0;
    roomName(app, code).then((room) => { this.url = `${MEET}${room}?me=${this.me}`; this.dial(); }).catch(() => {});
    this.beat = setInterval(() => this.tick(), 1000);
    this.wake = () => { if (document.visibilityState === 'visible') this.check(); };
    this.hide = () => { this.goodbye(); this.hangUp(); };
    document.addEventListener('visibilitychange', this.wake);
    for (const e of ['online', 'pageshow']) window.addEventListener(e, this.wake);
    window.addEventListener('pagehide', this.hide);
  }

  /* ---------- the line to the server ---------- */

  /** How long the server has been out of reach, in milliseconds. 0 while it answers. */
  silent() { return this.shut === null ? 0 : Date.now() - this.shut; }

  dial() {
    if (this.stopped || !this.url) return;
    clearTimeout(this.again); this.hangUp();
    let ws; try { ws = new WebSocket(this.url); } catch { return; }
    this.ws = ws; this.asked = Date.now();
    ws.onmessage = ({ data }) => { if (ws === this.ws) this.hear(data); };
    ws.onclose = () => { if (ws === this.ws) this.lost(); };
  }
  hangUp() { const ws = this.ws; this.ws = null; this.shut ??= Date.now(); ws?.close(); }
  lost() {
    this.hangUp(); this.asked = null; if (this.stopped) return;
    this.again = setTimeout(() => this.dial(), Math.min(15000, 400 * 2 ** this.misses++));
  }
  hear(text) {
    this.asked = null; if (text === '.') return;
    const cut = text.indexOf(' '), from = cut < 0 ? text : text.slice(0, cut), rest = cut < 0 ? '' : text.slice(cut + 1);
    if (from === '+') {
      const ids = rest.split(' ').filter(Boolean);
      if (this.shut !== null) {                                   // the first word on a new line: everyone who is here
        this.shut = null; this.misses = 0; this.askedAt = Date.now(); this.here.clear();
        for (const p of this.peers.values()) if (!ids.includes(p.id)) p.away ??= Date.now();
      }
      for (const id of ids) { this.here.add(id); const p = this.peers.get(id); if (p) p.away = null; this.greet(id); }
    } else if (from === '-') { this.here.delete(rest); const p = this.peers.get(rest); if (p) p.away = Date.now(); }
    else this.take(from, rest, null);
  }
  post(id, note) { if (this.shut !== null || this.ws.readyState !== 1) return false; this.ws.send(`${id} ${JSON.stringify(note)}`); return true; }
  /** Ask the server for a sign of life. */
  check() {
    if (!this.ws) { this.misses = 0; this.dial(); return; }
    if (this.shut === null && this.ws.readyState === 1) { this.asked ??= Date.now(); this.askedAt = Date.now(); this.ws.send('.'); }
  }

  /* ---------- the others ---------- */

  peer(id) {
    let p = this.peers.get(id);
    if (!p) this.peers.set(id, p = { id, mine: newCode(6), theirs: null, up: false, out: 0, got: 0, kept: [], held: new Map(), heard: Date.now(), wait: 1000, line: null, direct: false, tries: 0 });
    return p;
  }
  /** Each side makes up a name for this pair. Once both know both, they can talk; a new name means the other began again. */
  greet(id) { const p = this.peer(id); p.asked = Date.now(); this.post(id, ['h', p.mine, p.theirs, p.got]); }
  met(id, name, known, got) {
    let p = this.peers.get(id); if (p?.up && p.theirs !== name) { this.forget(p); p = null; }
    p ??= this.peer(id); const news = p.theirs !== name; p.theirs = name; p.heard = Date.now(); p.away = null;
    if (news || known !== p.mine) this.greet(id);
    if (known !== p.mine) return;
    this.had(p, got);
    if (!p.up) { p.up = true; this.h.onUp(id); this.reach(p); } else if (!p.direct) this.resend(p);
  }
  forget(p) {
    if (!this.peers.delete(p.id)) return;
    this.cut(p); if (p.up) { p.up = false; this.h.onDown(p.id); }
  }

  /** A note from someone, over the direct line or through the server. */
  take(id, text, line) {
    let n; try { n = JSON.parse(text); } catch { return; }
    if (!Array.isArray(n)) return;
    const [kind, name, a, b, c] = n; let p = this.peers.get(id);
    if (kind === 'h') { if (typeof name === 'string') this.met(id, name, a, b); return; }
    if (!p || p.theirs !== name) { if (kind !== 'b') this.greet(id); return; }
    p.heard = Date.now(); if (line && line === p.line?.dc) p.direct = true;
    if (kind === 'b') this.forget(p);
    else if (kind === 'r') this.signal(p, a, b);
    else if (kind === 'a') this.had(p, a);
    else if (kind === 'd' && p.up && Number.isInteger(a)) {
      this.had(p, b); p.owe = true;
      if (a > p.got && a <= p.got + KEEP) p.held.set(a, c);
      while (p.held.has(p.got + 1)) {
        const data = p.held.get(++p.got); p.held.delete(p.got);
        if (data && typeof data === 'object') this.h.onMsg(data, id);
        if (this.peers.get(id) !== p) return;
      }
    }
  }
  /** They have everything up to here. */
  had(p, n) { if (Number.isInteger(n)) while (p.kept.length && p.kept[0].n <= n) p.kept.shift(); }

  /** To one of them, a list of them, or everyone. */
  send(data, to = [...this.peers.keys()]) { for (const id of [to].flat()) this.say(data, id); }
  say(data, id) {
    const p = this.peers.get(id); if (!p?.up) return;
    if (p.kept.length >= KEEP) { this.forget(p); this.greet(id); return; }
    const k = { n: ++p.out, data, at: Date.now() }; p.kept.push(k); this.pass(p, ['d', p.mine, k.n, p.got, data]); p.owe = false;
  }
  pass(p, note) {
    if (p.direct) try { p.line.dc.send(JSON.stringify(note)); return; } catch { p.direct = false; }
    this.post(p.id, note);
  }
  resend(p) { if (p.up) for (const k of p.kept) { k.at = Date.now(); this.pass(p, ['d', p.mine, k.n, p.got, k.data]); } }

  tick() {
    const now = Date.now(), off = this.silent() > PATIENCE && ![...this.peers.values()].some((p) => p.up);
    if (off !== !!this.off) { this.off = off; this.h.onTrouble(off ? 'offline' : null); }
    if (this.asked && now - this.asked > (this.shut === null ? 3000 : 6000)) this.lost();
    else if (this.shut === null && now - this.askedAt > ALIVE) this.check();
    // A phone that was asleep has heard from nobody, which says nothing about them.
    if (now - (this.last ?? now) > 6000) for (const p of this.peers.values()) p.heard = now;
    this.last = now;
    for (const id of this.here) if (!this.peers.has(id)) this.greet(id);
    for (const p of [...this.peers.values()]) {
      if ((p.up && now - p.heard > SILENT) || (p.away && now - p.away > BLINK && !(p.direct && now - p.heard < PING + 1000))) { this.forget(p); continue; }
      if (!p.up) { if (now - p.asked > p.wait) { p.wait = Math.min(15000, p.wait * 2); this.greet(p.id); } continue; }
      if (p.kept.length && now - p.kept[0].at > LATE) { if (!p.direct && !this.asked) this.check(); p.direct = false; this.resend(p); }     // that way isn't working
      if (p.owe || now - (p.told || 0) > PING) { p.owe = false; p.told = now; this.pass(p, ['a', p.mine, p.got]); }
      if (p.retry && now > p.retry) { p.retry = null; this.reach(p); }
    }
  }

  /* ---------- a direct line ---------- */

  /** One of the two calls, and tries again a few times if the line drops. */
  reach(p) { if (this.me < p.id && 'RTCPeerConnection' in window) this.open(p, newCode(6), true); }
  open(p, call, calling) {
    this.cut(p); let pc; try { pc = new RTCPeerConnection({ iceServers: ICE }); } catch { return; }
    const line = p.line = { pc, call, dc: null, early: [], ready: false }, tell = (x) => this.post(p.id, ['r', p.mine, call, x]);
    const wire = (dc) => {
      line.dc = dc;
      dc.onopen = () => { if (p.line === line) { p.direct = true; p.tries = 0; } };
      dc.onmessage = ({ data }) => { if (p.line === line) this.take(p.id, data, dc); };
      dc.onclose = () => this.dropped(p, line);
    };
    pc.onicecandidate = ({ candidate }) => { if (candidate) tell({ ice: candidate.toJSON() }); };
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState; if (p.line !== line) return;
      if (s === 'disconnected') { p.direct = false; this.resend(p); } else if (s === 'connected') p.direct = line.dc?.readyState === 'open'; else if (s === 'failed') this.dropped(p, line);
    };
    if (calling) { wire(pc.createDataChannel('game')); pc.setLocalDescription().then(() => tell({ sdp: pc.localDescription })).catch(() => {}); } else pc.ondatachannel = ({ channel }) => wire(channel);
  }
  async signal(p, call, x) {
    if (typeof call !== 'string' || !x || typeof x !== 'object') return;
    if (x.sdp?.type === 'offer' && p.line?.call !== call && 'RTCPeerConnection' in window) this.open(p, call, false);
    const line = p.line; if (!line || line.call !== call) return;
    try {
      if (x.sdp) {
        await line.pc.setRemoteDescription(x.sdp); line.ready = true;
        if (x.sdp.type === 'offer') { await line.pc.setLocalDescription(); this.post(p.id, ['r', p.mine, call, { sdp: line.pc.localDescription }]); }
        for (const ice of line.early.splice(0)) await line.pc.addIceCandidate(ice);
      } else if (x.ice) { if (line.ready) await line.pc.addIceCandidate(x.ice); else line.early.push(x.ice); }
    } catch { /* no direct line this time: the server carries on */ }
  }
  dropped(p, line) {
    if (p.line !== line) return;
    this.cut(p); this.resend(p); if (p.tries++ < 5) p.retry = Date.now() + 4000 * 2 ** p.tries;
  }
  cut(p) { const { line } = p; p.line = null; p.direct = false; line?.pc.close(); }

  /* ---------- leaving ---------- */

  goodbye() { for (const p of [...this.peers.values()]) { if (p.theirs) { p.direct = false; this.resend(p); this.post(p.id, ['b', p.mine]); } this.cut(p); this.peers.delete(p.id); if (p.up) { p.up = false; this.h.onDown(p.id); } } }
  /** Resolves once the room is really closed, so the same table can be opened again. */
  async stop() {
    this.stopped = true; clearInterval(this.beat); clearTimeout(this.again); this.h = { onUp() {}, onDown() {}, onMsg() {}, onTrouble() {} };
    document.removeEventListener('visibilitychange', this.wake);
    for (const e of ['online', 'pageshow']) window.removeEventListener(e, this.wake);
    window.removeEventListener('pagehide', this.hide);
    this.goodbye(); this.hangUp();
  }
}
