// Where phones find each other: a tiny server on Cloudflare. Everyone with the same link is in one room, and the
// room passes notes between them. It keeps nothing, and sleeps whenever nobody is saying anything.
//
// A phone sends "<to> <note>" and gets "<from> <note>". "+ a b" says who is here, "- a" who left, and "." is answered with ".".

const ROOM = /^\/quickie\/meet\/([0-9a-f]{32})$/, ID = /^[a-z0-9]{8,24}$/;
const FROM = /^(https:\/\/(breysonlabs\.in|bharathmuppaneni571\.github\.io)|http:\/\/localhost(:\d+)?)$/;
const SEATS = 12, LONGEST = 65536, BURST = 400, PACE = 120;            // people, characters, notes at once, notes a second

const no = (status, why) => new Response(why, { status });

export default {
  async fetch(request, env) {
    const url = new URL(request.url), room = url.pathname.match(ROOM)?.[1];
    if (!url.pathname.startsWith('/quickie/meet/')) return env.ASSETS.fetch(request);
    if (!room || !ID.test(url.searchParams.get('me') ?? '')) return no(404, 'Not found');
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return no(426, 'This address is for the games');
    if (!FROM.test(request.headers.get('Origin') ?? '')) return no(403, 'Only for Quickie');
    return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(request);
  },
};

export class Room {
  constructor(ctx) {
    this.ctx = ctx; this.pace = new WeakMap();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('.', '.'));       // answered without waking the room
  }

  /** Everyone whose line is open, but for this one. */
  others(ws, tag) { return this.ctx.getWebSockets(tag).filter((o) => o !== ws && o.readyState === 1); }
  who(ws) { return this.ctx.getTags(ws)[0]; }

  fetch(request) {
    const me = new URL(request.url).searchParams.get('me');
    for (const old of this.others(null, me)) old.close(4001, 'You came back on another line');
    const here = this.others(null).filter((o) => this.who(o) !== me);
    if (here.length >= SEATS) return no(503, 'Full');
    const [theirs, ws] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ws, [me]);
    ws.send(['+', ...here.map((o) => this.who(o))].join(' '));
    for (const o of here) o.send(`+ ${me}`);
    return new Response(null, { status: 101, webSocket: theirs });
  }

  webSocketMessage(ws, note) {
    if (typeof note !== 'string' || note.length > LONGEST) { ws.close(1009, 'Too long'); return; }
    if (this.tooFast(ws)) { ws.close(1008, 'Too fast'); return; }
    const cut = note.indexOf(' '), to = note.slice(0, cut);
    if (cut > 0 && ID.test(to)) for (const o of this.others(ws, to)) o.send(`${this.who(ws)}${note.slice(cut)}`);
  }

  tooFast(ws) {
    const now = Date.now(), p = this.pace.get(ws) ?? { left: BURST, at: now };
    p.left = Math.min(BURST, p.left + (now - p.at) / 1000 * PACE) - 1; p.at = now; this.pace.set(ws, p);
    return p.left < 0;
  }

  webSocketClose(ws) { this.gone(ws); }
  webSocketError(ws) { this.gone(ws); }
  gone(ws) {
    const me = this.who(ws);
    if (this.others(ws, me).length) return;                                         // they are already back on a new line
    for (const o of this.others(ws)) o.send(`- ${me}`);
  }
}
