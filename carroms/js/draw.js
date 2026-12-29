// Draws the board on a 2D canvas. The board, coins and striker are pictures of 3D models lit in one
// studio light, so moving a coin is as cheap as before. The light stays where it is when the board turns:
// there is a picture of the board for each quarter turn, and every coin has its own fixed light and shade.

import {
  HALF, FRAME, POCKETS, POCKET_R, POCKET_AT, MAN_R, STRIKER_R, BASE_LOWER, BASE_GAP,
  BASE_Y, BASE_CIRCLE_R, BASE_CIRCLE_RED_R, BASE_CIRCLE_X, CENTRE_R, OUTER_R,
} from './board.js';

const SPAN = (HALF + FRAME) * 2;        // what the pictures of the board show
const TAU = Math.PI * 2;
const INK = '#1f1512';
const LAC = '#a5122b';
const PAD = 1.7;             // a shadow's picture is this much wider than its coin

const surface = (w, h = w) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
};

/* ---------- the pictures ---------- */

const art = {}, waiting = new Set();
/** The address of one of the pictures. */
export const picture = (name) => new URL(`../img/${name}.webp?r=9`, import.meta.url).href;
function fetchArt(name, tries = 3) {
  if (art[name] !== undefined) return;
  art[name] = null;
  const im = new Image();
  im.onload = () => { art[name] = im; for (const t of waiting) t.fresh(); };
  im.onerror = () => { art[name] = undefined; if (tries > 1) setTimeout(() => fetchArt(name, tries - 1), 1500); };
  im.src = picture(name);
}
const SPRITES = ['w', 'b', 'q', 's'].flatMap((c) => [`disc-${c}`, `light-${c}`]).concat('shadow-man', 'shadow-striker');

export class Table {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.angle = 0;            // view rotation, a quarter turn for each place round the board
    this.lamp = 0;             // where the light hangs, -1 (far side) to 1 (near side)
    this.lampX = 0;            // and -1 (left) to 1 (right)
    this.labels = [];          // names on the frame when four play: {turn, text, tint, on, away}
    this.discs = [];           // {id, c, x, y, a}
    this.falls = [];           // discs dropping into pockets
    this.dust = [];
    this.aim = null;
    this.ghost = null;
    this.striker = null;
    this.tint = null;          // the colour of whoever the striker belongs to
    this.size = 0;
    this.edge = FRAME;         // how much of the frame shows: less of it leaves more room for the playing surface
    this.marks = null;         // the business game's places, painted under the coins, and its news above them
    this.onArt = null;         // called when a picture arrives and the board should be drawn again
    waiting.add(this);
    for (const n of SPRITES) fetchArt(n);
  }

  /** A picture has arrived: scale it to this board afresh. */
  fresh() { this.scaled = {}; this.onArt?.(); }

  /** The width of what is drawn, in board centimetres. */
  get span() { return (HALF + this.edge) * 2; }

  resize(cssSize, edge = this.edge) {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const px = Math.round(cssSize * dpr);
    if (!px || (px === this.canvas.width && this.size === cssSize && this.edge === edge)) return;
    this.edge = edge;
    this.size = cssSize;
    this.canvas.width = px; this.canvas.height = px;
    this.k = px / this.span;
    this.scaled = {};
    this.shade = paintLamp(px);
  }

  /** A picture at the exact size it is drawn, scaled once. */
  sprite(name, px) {
    const w = Math.max(1, Math.round(px));
    if (this.scaled[name]) return this.scaled[name];
    if (!art[name]) { fetchArt(name); return null; }
    let from = art[name], n = from.width;
    while (n > w * 2) { n = Math.round(n / 2); const h = surface(n); h.getContext('2d').drawImage(from, 0, 0, n, n); from = h; }       // by halves, so nothing shimmers
    const c = surface(w), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, w, w);
    return (this.scaled[name] = c);
  }

  /** CSS pixels on the canvas to board centimetres. */
  toBoard(px, py) {
    const s = this.span / this.size;
    const x = (px - this.size / 2) * s, y = (py - this.size / 2) * s;
    const c = Math.cos(-this.angle), n = Math.sin(-this.angle);
    return { x: x * c - y * n, y: x * n + y * c };
  }

  get cmPerPx() { return this.span / this.size; }

  draw() {
    if (!this.size) return;
    const { g, k } = this, px = this.canvas.width;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, px, px);
    g.translate(px / 2, px / 2);
    g.rotate(this.angle);
    this.drawBoard(g, px, k);
    this.marks?.under(g, k, this.angle);

    if (this.ghost) this.drawPlacing(g, k);
    for (const f of this.falls) this.drawFall(g, k, f);

    const all = this.striker ? [...this.discs, { ...this.striker, id: 's', c: 's' }] : this.discs;
    for (const d of all) this.drawShadow(g, k, d);
    for (const d of all) this.drawDisc(g, k, d);
    if (this.aim) this.drawAim(g, k);
    if (this.ghost) this.drawDisc(g, k, { ...this.ghost, a: 0 }, this.ghost.ok ? 1 : 0.45);
    for (const m of this.dust) {
      g.globalAlpha = m.life * 0.5;
      g.fillStyle = '#fffaf0';
      g.beginPath(); g.arc(m.x * k, m.y * k, m.r * k, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;

    // The lamp leans over whoever is on strike.
    g.rotate(-this.angle);
    const square = Math.max(Math.abs(Math.cos(this.angle)), Math.abs(Math.sin(this.angle))) ** 12;      // names only read square on
    g.save();
    g.beginPath();
    g.roundRect(-px / 2, -px / 2, px, px, 2.2 * k);
    g.clip();
    const s = px * 1.9, ly = this.lamp * px * 0.17;
    g.drawImage(this.shade, -s / 2 + this.lampX * px * 0.17, -s / 2 + ly, s, s);
    g.restore();
    if (this.labels.length && square > 0.5) this.drawLabels(g, k, square);
    if (this.marks) { g.save(); g.rotate(this.angle); this.marks.over(g, k, this.angle); g.restore(); }
  }

  /** Who sits where: brass lettering let into the rail, lit for whoever is on strike. */
  drawLabels(g, k, alpha) {
    const at = HALF + 3.5, room = 44 * k;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const l of this.labels) {
      g.save();
      g.rotate(-l.turn * Math.PI / 2);             // the place to my right is a quarter turn round
      g.translate(0, at * k);
      if (l.turn === 2) g.rotate(Math.PI);         // the far name reads the right way up
      g.font = `650 ${3.1 * k}px "Anek Latin", system-ui, sans-serif`;
      g.globalAlpha = alpha * (l.away ? 0.5 : 1);
      g.fillStyle = 'rgba(12,3,1,.75)';
      g.fillText(l.text, 0, 0.42 * k, room);
      g.fillStyle = l.on ? '#ffc247' : '#ecd2a0';
      g.fillText(l.text, 0, 0.26 * k, room);
      // A dot of their colour on each side of the name.
      const w = Math.min(room, g.measureText(l.text).width) / 2 + 2.2 * k;
      g.fillStyle = l.tint;
      for (const sx of [-w, w]) { g.beginPath(); g.arc(sx, 0, (l.on ? 0.85 : 0.65) * k, 0, TAU); g.fill(); }
      g.restore();
    }
  }

  /** The board as it looks from this side. While it turns, one side's light gives way to the next. */
  drawBoard(g, px, k) {
    const quarter = Math.PI / 2, near = Math.round(this.angle / quarter), off = this.angle / quarter - near, name = (i) => `board-${((i % 4) + 4) % 4}`;
    const put = (i, alpha) => { const c = this.sprite(name(i), SPAN * k); if (!c) return false; g.save(); g.rotate(-i * quarter); g.globalAlpha = alpha; g.drawImage(c, -c.width / 2, -c.width / 2); g.restore(); return true; };
    if (!put(near, 1)) paintPlain(g, px, k);
    if (Math.abs(off) > 0.01) put(near + Math.sign(off), Math.abs(off));
    if (this.edge < FRAME) this.drawEdge(g, px, k);
  }

  /** Where the frame is cut slimmer, its new outer edge is rounded over: lit above and to the left, dark below. */
  drawEdge(g, px, k) {
    const w = 0.55 * k, h = px / 2, light = g.createLinearGradient(-h, -h, h, h);
    light.addColorStop(0, 'rgba(255,190,150,.5)'); light.addColorStop(0.45, 'rgba(120,40,30,.35)'); light.addColorStop(1, 'rgba(0,0,0,.6)');
    g.save(); g.rotate(-this.angle); g.lineWidth = w; g.strokeStyle = light; g.beginPath(); g.roundRect(-h + w / 2, -h + w / 2, px - w, px - w, 2 * k); g.stroke(); g.restore();
  }

  drawShadow(g, k, d) {
    const st = d.c === 's', c = this.sprite(st ? 'shadow-striker' : 'shadow-man', (st ? STRIKER_R : MAN_R) * 2 * PAD * k);
    if (!c) return;
    g.save(); g.translate(d.x * k, d.y * k); g.rotate(-this.angle); g.drawImage(c, -c.width / 2, -c.width / 2); g.restore();
  }

  drawDisc(g, k, d, alpha = 1) {
    const r = (d.c === 's' ? STRIKER_R : MAN_R) * k, body = this.sprite(`disc-${d.c}`, r * 2), light = this.sprite(`light-${d.c}`, r * 2);
    g.globalAlpha = alpha;
    g.save();
    g.translate(d.x * k, d.y * k);
    if (body) {
      g.rotate(d.a || 0); g.drawImage(body, -body.width / 2, -body.width / 2);
      if (light) { g.rotate(-(d.a || 0) - this.angle); g.drawImage(light, -light.width / 2, -light.width / 2); }
    } else { g.fillStyle = PLAIN[d.c]; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); }
    if (d.c === 's' && this.tint) { g.lineWidth = r * 0.13; g.strokeStyle = this.tint; g.beginPath(); g.arc(0, 0, r * 0.9, 0, TAU); g.stroke(); }
    g.restore();
    g.globalAlpha = 1;
  }

  drawFall(g, k, f) {
    const q = POCKETS[f.pocket], t = Math.min(1, f.t / 0.32);
    g.save();
    g.beginPath(); g.arc(q.x * k, q.y * k, POCKET_R * k * (t < 0.18 ? 1.5 : 1), 0, TAU); g.clip();
    const s = 1 - t * 0.34;
    g.translate(f.x * k, f.y * k);
    g.scale(s, s);
    const fade = f.t > 0.5 ? Math.max(0, 1 - (f.t - 0.5) / 0.25) : 1;
    this.drawDisc(g, k, { c: f.c, x: 0, y: 0, a: f.a }, fade);
    g.globalAlpha = fade;
    g.fillStyle = `rgba(12,6,4,${0.72 * t})`;
    g.beginPath(); g.arc(0, 0, (f.c === 's' ? STRIKER_R : MAN_R) * k, 0, TAU); g.fill();
    g.restore();
    g.globalAlpha = 1;
  }

  drawAim(g, k) {
    const a = this.aim, s = this.striker;
    if (!s) return;
    const w = Math.max(1.5, 0.2 * k);
    g.lineCap = 'round';
    // How hard: a brass arc that closes round the striker.
    const r = (STRIKER_R + 1.05) * k;
    g.lineWidth = 0.62 * k;
    g.strokeStyle = 'rgba(31,21,18,.22)';
    g.beginPath(); g.arc(s.x * k, s.y * k, r, 0, TAU); g.stroke();
    if (a.power > 0) {
      const back = Math.atan2(-a.dy, -a.dx), half = Math.PI * a.power;
      g.strokeStyle = a.power > 0.8 ? '#c5311a' : '#e08a00';
      g.beginPath(); g.arc(s.x * k, s.y * k, r, back - half, back + half); g.stroke();
      const h = a.hit;
      const from = STRIKER_R + 1.7;
      const len = Math.hypot(h.x - s.x, h.y - s.y);
      const path = () => {
        g.beginPath();
        g.moveTo((s.x + a.dx * from) * k, (s.y + a.dy * from) * k);
        g.lineTo((h.x - a.dx * STRIKER_R) * k, (h.y - a.dy * STRIKER_R) * k);
        g.stroke();
      };
      if (len > from + STRIKER_R) {
        g.setLineDash([1.1 * k, 1.1 * k]);
        g.lineWidth = w * 2.1; g.strokeStyle = 'rgba(31,21,18,.62)'; path();
        g.lineWidth = w * 1.1; g.strokeStyle = '#fffaf0'; path();
        g.setLineDash([]);
      }
      g.fillStyle = 'rgba(255,250,240,.38)';
      g.beginPath(); g.arc(h.x * k, h.y * k, STRIKER_R * k, 0, TAU); g.fill();
      g.lineWidth = w * 2.1; g.strokeStyle = 'rgba(31,21,18,.62)'; g.stroke();
      g.lineWidth = w * 1.1; g.strokeStyle = '#fffaf0'; g.stroke();
      if (h.id !== null) {
        const l = (3.2 + 6 * a.power) * (1 + 0.6 * (a.sight || 0));
        const bx = h.px + h.nx * MAN_R, by = h.py + h.ny * MAN_R;
        for (const [lw, col] of [[w * 2.6, 'rgba(31,21,18,.62)'], [w * 1.6, '#ffc247']]) {
          g.lineWidth = lw; g.strokeStyle = col;
          g.beginPath(); g.moveTo(bx * k, by * k);
          g.lineTo((bx + h.nx * l) * k, (by + h.ny * l) * k); g.stroke();
        }
      }
    }
  }

  drawPlacing(g, k) {
    g.fillStyle = 'rgba(255,248,226,.5)';
    g.beginPath(); g.arc(0, 0, OUTER_R * k, 0, TAU);
    g.arc(0, 0, CENTRE_R * k, 0, TAU, true); g.fill();
    g.strokeStyle = this.ghost.ok ? '#0b6b4b' : LAC;
    g.lineWidth = 0.34 * k;
    g.beginPath(); g.arc(this.ghost.x * k, this.ghost.y * k, (MAN_R + 0.75) * k, 0, TAU); g.stroke();
  }

  puff(x, y, power) {
    const n = Math.min(10, 2 + Math.round(power / 45));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = (0.3 + Math.random()) * power * 0.055;
      this.dust.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 0.1 + Math.random() * 0.24, life: 1 });
    }
  }

  /** Move the drops and the dust on. Returns true while there is something left to show. */
  tick(dt) {
    for (const f of this.falls) {
      f.t += dt;
      const q = POCKETS[f.pocket], room = POCKET_R - (f.c === 's' ? STRIKER_R : MAN_R) * 0.72;
      f.x += f.vx * dt; f.y += f.vy * dt;
      f.vx *= 1 - 5 * dt; f.vy *= 1 - 5 * dt;
      const dx = f.x - q.x, dy = f.y - q.y, d = Math.hypot(dx, dy);
      if (d > room) {
        const nx = dx / d, ny = dy / d, vn = f.vx * nx + f.vy * ny;
        const ease = Math.min(1, dt * 26);
        f.x -= nx * (d - room) * ease; f.y -= ny * (d - room) * ease;
        if (vn > 0) { f.vx -= 1.4 * vn * nx; f.vy -= 1.4 * vn * ny; }
      }
    }
    this.falls = this.falls.filter((f) => f.t < 0.75);
    for (const m of this.dust) {
      m.x += m.vx * dt; m.y += m.vy * dt; m.vx *= 1 - 6 * dt; m.vy *= 1 - 6 * dt;
      m.life -= dt * 2.6;
    }
    this.dust = this.dust.filter((m) => m.life > 0);
    return this.falls.length > 0 || this.dust.length > 0;
  }
}

/* ---------- things painted once ---------- */

const PLAIN = { w: '#efdfb8', b: '#2a211d', q: '#b3152f', s: '#f1ead8' };
/** A plain board to play on until the picture is here. */
function paintPlain(g, px, k) {
  g.save();
  g.fillStyle = '#4a150c'; g.fillRect(-px / 2, -px / 2, px, px);
  g.scale(k, k);
  g.fillStyle = '#d9a859'; g.fillRect(-HALF, -HALF, HALF * 2, HALF * 2);
  drawMarkings(g);
  g.fillStyle = '#1a0d07';
  for (const q of POCKETS) { g.beginPath(); g.arc(q.x, q.y, POCKET_R, 0, TAU); g.fill(); }
  g.restore();
}

function drawMarkings(g) {
  g.strokeStyle = INK; g.fillStyle = INK; g.lineCap = 'butt';
  for (let side = 0; side < 4; side++) {
    g.save(); g.rotate((side * Math.PI) / 2);
    const lower = HALF - BASE_LOWER, upper = lower - BASE_GAP, x = BASE_CIRCLE_X;
    g.lineWidth = 0.55; g.beginPath(); g.moveTo(-x, lower - 0.02); g.lineTo(x, lower - 0.02); g.stroke();
    g.lineWidth = 0.17; g.beginPath(); g.moveTo(-x, upper); g.lineTo(x, upper); g.stroke();
    for (const sx of [-x, x]) {
      g.fillStyle = '#ecca94';
      g.beginPath(); g.arc(sx, BASE_Y, BASE_CIRCLE_R + 0.06, 0, TAU); g.fill();
      g.lineWidth = 0.17; g.beginPath(); g.arc(sx, BASE_Y, BASE_CIRCLE_R, 0, TAU); g.stroke();
      g.fillStyle = LAC;
      g.beginPath(); g.arc(sx, BASE_Y, BASE_CIRCLE_RED_R, 0, TAU); g.fill();
    }
    g.fillStyle = INK;
    // Corner arrow: from 5 cm short of the pocket, 25.7 cm in towards the centre (A.5).
    g.save(); g.translate(POCKET_AT, POCKET_AT); g.rotate(Math.PI * 1.25);
    const s0 = POCKET_R + 5, s1 = s0 + 25.7, r = 3.175, ax = s1 - r;
    g.lineWidth = 0.15; g.beginPath(); g.moveTo(s0 + 0.9, 0); g.lineTo(s1 - 0.6, 0); g.stroke();
    head(g, s0, 0, Math.PI, 1.35);
    const open = 0.78;
    g.beginPath(); g.arc(ax, 0, r, open - Math.PI, Math.PI - open); g.stroke();
    for (const s of [1, -1]) {
      const a = s * (Math.PI - open);
      head(g, ax + Math.cos(a) * r, Math.sin(a) * r, a + (s * Math.PI) / 2, 1.05);
    }
    g.beginPath(); g.arc(s1 - 0.6, 0, 0.34, 0, TAU); g.fill();
    g.restore();
    g.restore();
  }

  // Centre: a twelve-petalled flower inside the outer circle, mostly hidden until men move.
  g.lineWidth = 0.17;
  g.beginPath(); g.arc(0, 0, OUTER_R, 0, TAU); g.stroke();
  g.lineWidth = 0.1;
  g.beginPath(); g.arc(0, 0, OUTER_R - 0.55, 0, TAU); g.stroke();
  for (let i = 0; i < 12; i++) {
    g.save(); g.rotate((i * TAU) / 12);
    const big = i % 2 === 0, tip = big ? OUTER_R - 0.95 : OUTER_R - 2.6, w = big ? 1.45 : 1.0;
    g.beginPath(); g.moveTo(CENTRE_R + 0.75, 0);
    g.bezierCurveTo(CENTRE_R + 2, -w, tip - 1.6, -w, tip, 0);
    g.bezierCurveTo(tip - 1.6, w, CENTRE_R + 2, w, CENTRE_R + 0.75, 0);
    g.fillStyle = big ? 'rgba(179,21,47,.88)' : 'rgba(31,21,18,.86)';
    g.fill();
    if (big) {
      g.strokeStyle = '#ecca94'; g.lineWidth = 0.13;
      g.beginPath(); g.moveTo(CENTRE_R + 1.6, 0); g.lineTo(tip - 1.1, 0); g.stroke();
      g.strokeStyle = INK;
    }
    g.restore();
  }
  g.fillStyle = '#ecca94'; g.beginPath(); g.arc(0, 0, CENTRE_R + 0.42, 0, TAU); g.fill();
  g.lineWidth = 0.17; g.strokeStyle = INK;
  g.beginPath(); g.arc(0, 0, CENTRE_R + 0.42, 0, TAU); g.stroke();
  g.fillStyle = LAC; g.beginPath(); g.arc(0, 0, CENTRE_R, 0, TAU); g.fill();
  g.beginPath(); g.arc(0, 0, CENTRE_R, 0, TAU); g.stroke();
}

function head(g, x, y, a, l) {
  g.save(); g.translate(x, y); g.rotate(a);
  g.beginPath(); g.moveTo(0, 0); g.lineTo(-l, -l * 0.34); g.lineTo(-l * 0.72, 0); g.lineTo(-l, l * 0.34);
  g.closePath(); g.fill(); g.restore();
}

function paintLamp(px) {
  const n = Math.min(720, px), c = surface(n), g = c.getContext('2d');
  const l = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  l.addColorStop(0, 'rgba(255,236,190,.10)');
  l.addColorStop(0.2, 'rgba(255,226,170,.05)');
  l.addColorStop(0.34, 'rgba(40,18,8,.05)');
  l.addColorStop(0.62, 'rgba(24,10,8,.12)');
  l.addColorStop(1, 'rgba(14,6,8,.28)');
  g.fillStyle = l; g.fillRect(0, 0, n, n);
  return c;
}
