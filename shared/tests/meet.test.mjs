import test, { afterEach } from 'node:test'; import assert from 'node:assert/strict';
// The real server and the real phones' side, joined by pretend sockets in one process.
const later = (f) => setTimeout(f, 1), nap = (ms) => new Promise((r) => setTimeout(r, ms));
class Socket { constructor() { this.readyState = 1; } send(t) { const o = this.to; if (this.readyState === 1 && !o.deaf) later(() => o.readyState === 1 && o.on?.(t)); } close(code) { if (this.readyState !== 1) return; this.readyState = 3; const o = this.to; later(() => { if (o.readyState === 1) { o.readyState = 3; o.off?.(code); } }); } }
globalThis.WebSocketPair = class { constructor() { const a = new Socket(), b = new Socket(); a.to = b; b.to = a; this[0] = a; this[1] = b; } };
globalThis.WebSocketRequestResponsePair = class {}; const Plain = globalThis.Response;
globalThis.Response = class { constructor(body, o) { if (o?.status !== 101) return new Plain(body, o); Object.assign(this, o); } };
globalThis.document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} }; globalThis.window = { addEventListener() {}, removeEventListener() {} };
const { default: worker, Room } = await import('../../server/meet.js'), { Link } = await import('../link.js');

const rooms = new Map(); let down = false;
const env = { ASSETS: { fetch: () => new Plain('a page') }, ROOMS: { idFromName: (n) => n, get: (n) => rooms.get(n) ?? rooms.set(n, makeRoom()).get(n) } };
function makeRoom() {
  const all = new Map(), ctx = { setWebSocketAutoResponse() {}, getTags: (ws) => all.get(ws), getWebSockets: (tag) => [...all.keys()].filter((w) => w.readyState === 1 && (!tag || all.get(w).includes(tag))), acceptWebSocket(ws, tags) { all.set(ws, tags); ws.on = (t) => (t === '.' ? ws.send('.') : room.webSocketMessage(ws, t)); ws.off = () => room.webSocketClose(ws); } }, room = new Room(ctx);
  return room;
}
const ask = (path, headers = {}) => worker.fetch({ url: `https://breysonlabs.in${path}`, headers: new Headers(headers) }, env), LINE = { Upgrade: 'websocket', Origin: 'https://breysonlabs.in' };
const lines = [];
globalThis.WebSocket = class { constructor(url) { this.readyState = 0; lines.push(this); later(async () => { const res = down ? null : await ask(new URL(url).pathname + new URL(url).search, LINE); if (res?.status !== 101) { this.readyState = 3; this.onclose?.(); return; } this.s = res.webSocket; this.readyState = 1; this.s.on = (data) => this.onmessage?.({ data }); this.s.off = () => { this.readyState = 3; this.onclose?.(); }; this.onopen?.(); }); } send(t) { this.s?.send(t); } close() { this.readyState = 3; this.s?.close(); } };
function phone(code, got = []) { const log = [], m = new Link('game', code, { onTrouble: (k) => log.trouble = k, onUp: (id) => log.push(['up', id]), onDown: (id) => log.push(['down', id]), onMsg: (d) => got.push(d.n) }); phones.push(m); return { m, log, got, now: () => log.at(-1)?.[0] }; }
const phones = []; afterEach(async () => { for (const m of phones.splice(0)) await m.stop(); });
const until = async (f, ms = 9000) => { for (const t = Date.now(); !f();) { if (Date.now() - t > ms) assert.fail(`never: ${f}`); await nap(10); } };

test('only the games get in, and everything else is the site', async () => {
  const room = '0123456789abcdef'.repeat(2), good = `/quickie/meet/${room}?me=abcdefgh2345`;
  assert.equal(await (await ask('/quickie/nothing')).text(), 'a page');
  assert.equal((await ask(good, LINE)).status, 101); assert.equal((await ask(good, { ...LINE, Origin: 'https://bharathmuppaneni571.github.io' })).status, 101);
  assert.equal((await ask(good, { Origin: LINE.Origin })).status, 426);
  for (const Origin of ['https://elsewhere.com', 'https://breysonlabs.in.elsewhere.com', '']) assert.equal((await ask(good, { ...LINE, Origin })).status, 403);
  for (const bad of ['/quickie/meet/', '/quickie/meet/xyz?me=abcdefgh2345', `/quickie/meet/${room}`, `/quickie/meet/${room}?me=A b`]) assert.equal((await ask(bad, LINE)).status, 404);
});
test('three phones meet, and notes reach only whom they are for, in order', async () => {
  const [a, b, c] = [phone('one'), phone('one'), phone('one')], far = phone('two'); await until(() => [a, b, c].every((p) => p.log.length === 2));
  for (let n = 1; n <= 50; n++) a.m.send({ n }, b.m.me); a.m.send({ n: 'c' }, c.m.me); await until(() => b.got.length === 50 && c.got.length === 1); b.m.send({ n: 'both' }, [a.m.me, c.m.me]); c.m.send({ n: 'all' }); await until(() => a.got.length === 2 && b.got.length === 51 && c.got.length === 2); a.got.length = c.got.length = 1; a.got.pop(); b.got.pop();
  assert.deepEqual(b.got, Array.from({ length: 50 }, (_, i) => i + 1)); assert.deepEqual(c.got, ['c']); assert.equal(far.log.length, 0);
  b.m.pass = () => {}; b.m.send({ n: 'last' }, a.m.me); delete b.m.pass;                        // still on its way when they leave
  await b.m.stop(); await until(() => a.now() === 'down' && c.now() === 'down'); assert.deepEqual(a.log.at(-1), ['down', b.m.me]); assert.deepEqual(a.got, ['last']);
  for (const p of [a, c, far]) await p.m.stop();
});
test('a line that drops and comes back loses, doubles and mixes up nothing', async () => {
  const a = phone('drop'), b = phone('drop'); await until(() => a.now() === 'up' && b.now() === 'up');
  for (let n = 1; n <= 30; n++) { a.m.send({ n }, b.m.me); b.m.send({ n }, a.m.me); if (n === 10) b.m.ws.s.to.close(); if (n === 20) a.m.ws.s.to.close(); await nap(12); }
  const all = Array.from({ length: 30 }, (_, i) => i + 1); await until(() => a.got.length === 30 && b.got.length === 30); await nap(50);
  assert.deepEqual(a.got, all); assert.deepEqual(b.got, all); assert.deepEqual([a.log.length, b.log.length], [1, 1]);
  await a.m.stop(); await b.m.stop();
});
test('a line that dies without a word is found out, and they meet again', async () => {
  const a = phone('dead'), b = phone('dead'); await until(() => a.now() === 'up' && b.now() === 'up'); const old = a.m.ws; old.s.close(); a.m.send({ n: 1 }, b.m.me);
  await until(() => a.m.ws && a.m.ws !== old && a.m.silent() === 0 && a.now() === 'up' && b.now() === 'up', 12000); await nap(100); a.m.send({ n: 2 }, b.m.me); await until(() => b.got.includes(2));
});
test('someone who reloads is a new face, and the old one goes', async () => {
  const a = phone('again'), b = phone('again'); await until(() => a.now() === 'up'); b.m.hide(); await until(() => a.now() === 'down');
  const b2 = phone('again'); await until(() => a.now() === 'up' && b2.now() === 'up'); a.m.send({ n: 1 }, b2.m.me); await until(() => b2.got.length === 1); await a.m.stop(); await b.m.stop(); await b2.m.stop();
});
test('a side that forgot the other starts afresh, and the other hears of it', async () => {
  const a = phone('forgot'), b = phone('forgot'); await until(() => a.now() === 'up' && b.now() === 'up'); a.m.forget(a.m.peers.get(b.m.me));
  await until(() => a.log.length === 3 && b.log.length === 3); assert.deepEqual(b.log.map((x) => x[0]), ['up', 'down', 'up']); b.m.send({ n: 7 }, a.m.me); await until(() => a.got.length === 1); await a.m.stop(); await b.m.stop();
});
test('a server out of reach is noticed, tried again, and let go of', async () => {
  down = true; const a = phone('late'); await nap(700); assert.ok(a.m.silent() > 600); down = false; await until(() => a.m.silent() === 0); await a.m.stop(); const n = lines.length; await nap(600); assert.equal(lines.length, n);
});
test('the room refuses floods, giants and nonsense', async () => {
  const room = makeRoom(), join = (me) => { const s = room.fetch({ url: `https://x/?me=${me}` }).webSocket; s.off = (c) => { s.why = c; }; return s; }, a = join('aaaaaaaa'), b = join('bbbbbbbb'); let got = 0; b.on = (t) => { if (t[0] !== '+') got++; };
  a.send('bbbbbbbb hi'); a.send('nobody'); a.send('zzzzzzzz hi'); await nap(20); assert.equal(got, 1);
  b.send('x'.repeat(70000)); await until(() => b.why); assert.equal(b.why, 1009); for (let i = 0; i < 600; i++) a.send('cccccccc x'); await until(() => a.why); assert.equal(a.why, 1008);
  const crowd = Array.from({ length: 12 }, (_, i) => room.fetch({ url: `https://x/?me=crowd${String(i).padStart(4, '0')}` }).status); assert.ok(crowd.every((s) => s === 101)); assert.equal(room.fetch({ url: 'https://x/?me=onetoomany' }).status, 503);
});
