// Draws the board on a 2D canvas. Everything that never moves is painted once at the
// screen's own pixel density and reused, so it stays sharp and cheap on a phone.

import {
  HALF, FRAME, POCKETS, POCKET_R, POCKET_AT, MAN_R, STRIKER_R, BASE_LOWER, BASE_GAP,
  BASE_Y, BASE_CIRCLE_R, BASE_CIRCLE_RED_R, BASE_CIRCLE_X, CENTRE_R, OUTER_R,
} from './board.js';
import { timber } from './wood.js';

const SPAN = (HALF + FRAME) * 2;
const TAU = Math.PI * 2;
const INK = '#1f1512';
const LAC = '#b3152f';

// A small seeded generator, so the wood looks the same every time.
const seeded = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

const surface = (w, h = w) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
};

export class Table {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.angle = 0;            // view rotation, a quarter turn for each place round the board
    this.lamp = 0;             // where the light hangs, -1 (far side) to 1 (near side)
    this.lampX = 0;            // and -1 (left) to 1 (right)
    this.labels = [];          // names on the frame when four play: {turn, text, on, away}
    this.discs = [];           // {id, c, x, y, a}
    this.falls = [];           // discs dropping into pockets
    this.dust = [];
    this.aim = null;
    this.ghost = null;
    this.striker = null;
    this.zoom = 1;
    this.size = 0;
  }

  resize(cssSize) {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const px = Math.round(cssSize * dpr);
    if (!px || (px === this.canvas.width && this.size === cssSize)) return;
    this.size = cssSize;
    this.canvas.width = px; this.canvas.height = px;
    this.k = px / SPAN;
    this.wood = paintBoard(px, this.k);
    this.shade = paintLamp(px);
    this.sheen = paintSheen(px, this.k);
    const men = MAN_R * this.k, st = STRIKER_R * this.k;
    this.sprites = {
      w: paintMan(men, 'w'), b: paintMan(men, 'b'), q: paintMan(men, 'q'), s: paintStriker(st),
      shineMan: paintShine(men, 0.34), shineDark: paintShine(men, 0.26), shineStriker: paintShine(st, 0.42),
      shadowMan: paintShadow(men), shadowStriker: paintShadow(st),
    };
  }

  /** CSS pixels on the canvas to board centimetres. */
  toBoard(px, py) {
    const s = SPAN / this.size;
    const x = (px - this.size / 2) * s, y = (py - this.size / 2) * s;
    const c = Math.cos(-this.angle), n = Math.sin(-this.angle);
    return { x: x * c - y * n, y: x * n + y * c };
  }

  get cmPerPx() { return SPAN / this.size; }

  draw() {
    if (!this.size) return;
    const { g, k } = this, px = this.canvas.width;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, px, px);
    g.translate(px / 2, px / 2);
    g.rotate(this.angle);
    g.drawImage(this.wood, -px / 2, -px / 2);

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
    // Daylight on the rail stays put while the board turns, and only fits it square on.
    const square = Math.max(Math.abs(Math.cos(this.angle)), Math.abs(Math.sin(this.angle))) ** 12;
    if (square > 0.01) { g.globalAlpha = square; g.drawImage(this.sheen, -px / 2, -px / 2); g.globalAlpha = 1; }
    g.save();
    g.beginPath();
    g.roundRect(-px / 2, -px / 2, px, px, 2.2 * k);
    g.clip();
    const s = px * 1.9, ly = this.lamp * px * 0.17;
    g.drawImage(this.shade, -s / 2 + this.lampX * px * 0.17, -s / 2 + ly, s, s);
    g.restore();
    if (this.labels.length && square > 0.5) this.drawLabels(g, k, square);
  }

  /** Who sits where: brass lettering let into the rail, lit for whoever is on strike. */
  drawLabels(g, k, alpha) {
    const at = HALF + FRAME * 0.56, room = 44 * k;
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
      if (l.on) {
        const w = Math.min(room, g.measureText(l.text).width) / 2 + 2.2 * k;
        for (const sx of [-w, w]) { g.beginPath(); g.arc(sx, 0, 0.62 * k, 0, TAU); g.fill(); }
      }
      g.restore();
    }
  }

  drawShadow(g, k, d) {
    const r = d.id === 's' ? STRIKER_R : MAN_R;
    const sp = d.id === 's' ? this.sprites.shadowStriker : this.sprites.shadowMan;
    // Shadows point away from the lamp, wherever it hangs.
    const c = Math.cos(this.angle), n = Math.sin(this.angle);
    const lx = (this.lampX * c + this.lamp * n) * 14, ly = (this.lamp * c - this.lampX * n) * 14;
    const ox = (d.x - lx) * 0.012, oy = (d.y - ly) * 0.012;
    const w = sp.width;
    g.drawImage(sp, (d.x + ox) * k - w / 2, (d.y + oy) * k - w / 2 + r * 0.05 * k);
  }

  drawDisc(g, k, d, alpha = 1) {
    const body = this.sprites[d.c];
    const shine = d.c === 's' ? this.sprites.shineStriker : d.c === 'b' ? this.sprites.shineDark : this.sprites.shineMan;
    const w = body.width;
    g.globalAlpha = alpha;
    g.save();
    g.translate(d.x * k, d.y * k);
    g.rotate(d.a || 0);
    g.drawImage(body, -w / 2, -w / 2);
    g.rotate(-(d.a || 0) - this.angle);
    g.drawImage(shine, -shine.width / 2, -shine.width / 2);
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
    g.rotate(f.a || 0);
    const sp = this.sprites[f.c];
    g.globalAlpha = f.t > 0.5 ? Math.max(0, 1 - (f.t - 0.5) / 0.25) : 1;
    g.drawImage(sp, -sp.width / 2, -sp.width / 2);
    g.fillStyle = `rgba(12,6,4,${0.72 * t})`;
    g.beginPath(); g.arc(0, 0, sp.width / 2, 0, TAU); g.fill();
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
        const l = 3.2 + 6 * a.power;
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

function paintBoard(px, k) {
  const c = surface(px), g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(timber(px), 0, 0, px, px);
  g.translate(px / 2, px / 2);
  g.scale(k, k);

  // The markings are inked under the lacquer, so a little of the grain shows through.
  g.globalAlpha = 0.93;
  g.drawImage(markings(px, k), -HALF - FRAME, -HALF - FRAME, SPAN, SPAN);
  g.globalAlpha = 1;

  for (const q of POCKETS) paintPocket(g, q);

  // Round the frame's outer corners.
  g.globalCompositeOperation = 'destination-in';
  g.beginPath(); g.roundRect(-SPAN / 2, -SPAN / 2, SPAN, SPAN, 2.2); g.fill();
  return c;
}

function markings(px, k) {
  const c = surface(px), g = c.getContext('2d');
  g.translate(px / 2, px / 2);
  g.scale(k, k);
  drawMarkings(g);
  return c;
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

function paintPocket(g, q) {
  const R = POCKET_R, out = Math.atan2(q.y, q.x);       // away from the middle of the board
  g.save(); g.translate(q.x, q.y); g.rotate(out);
  // The edge of the hole is worn a little darker.
  const worn = g.createRadialGradient(0, 0, R, 0, 0, R + 0.7);
  worn.addColorStop(0, 'rgba(70,30,8,.5)'); worn.addColorStop(0.3, 'rgba(70,30,8,.16)'); worn.addColorStop(1, 'rgba(70,30,8,0)');
  g.fillStyle = worn; g.beginPath(); g.arc(0, 0, R + 0.7, 0, TAU); g.fill();

  g.beginPath(); g.arc(0, 0, R, 0, TAU); g.clip();
  // From above the middle of the board you see the far wall of the hole: the ply's own layers.
  g.fillStyle = '#1c0e07'; g.fillRect(-R, -R, R * 2, R * 2);
  const layers = ['#d9ac6c', '#8a5528', '#c08f52', '#74441f', '#a87741', '#5b3317'];
  layers.forEach((col, i) => {
    g.fillStyle = col;
    g.beginPath(); g.arc(-i * 0.1, 0, R, 0, TAU); g.arc(-(i + 1) * 0.1, 0, R - 0.015 * i, 0, TAU, true); g.fill('evenodd');
  });
  // Below it, the net.
  const cx = -layers.length * 0.1, r = R - 0.06;
  g.beginPath(); g.arc(cx, 0, r, 0, TAU); g.clip();
  const deep = g.createRadialGradient(cx - 0.3, 0, 0.2, cx, 0, r);
  deep.addColorStop(0, '#0b0503'); deep.addColorStop(0.7, '#1a0d07'); deep.addColorStop(1, '#2a160b');
  g.fillStyle = deep; g.fillRect(-R - 1, -R, R * 2 + 1, R * 2);
  // Knotted cord: two sets of spirals that cross, drawn in as they go down.
  g.lineCap = 'round';
  for (const [w, col, off] of [[0.17, 'rgba(0,0,0,.55)', 0.07], [0.115, '', 0]]) {
    for (const hand of [1, -1]) for (let i = 0; i < 14; i++) {
      const a0 = (i / 14) * TAU;
      let from = null;
      for (let t = 0; t <= 1.001; t += 0.125) {
        const rr = r * (1 - 0.74 * t), a = a0 + hand * t * 1.35;
        const at = [cx - 0.35 * t + Math.cos(a) * rr + off, Math.sin(a) * rr + off];
        if (from) {
          g.lineWidth = w * (1 - 0.35 * t);
          g.strokeStyle = col || `rgba(${230 - 110 * t | 0},${212 - 112 * t | 0},${176 - 104 * t | 0},${0.95 - 0.3 * t})`;
          g.beginPath(); g.moveTo(...from); g.lineTo(...at); g.stroke();
        }
        from = at;
      }
    }
  }
  // The near lip throws the net into shade.
  const shade = g.createLinearGradient(-R - 0.6, 0, R, 0);
  shade.addColorStop(0, 'rgba(8,3,1,.7)'); shade.addColorStop(0.45, 'rgba(8,3,1,.24)'); shade.addColorStop(1, 'rgba(8,3,1,0)');
  g.fillStyle = shade; g.fillRect(-R - 1, -R, R * 2 + 1, R * 2);
  g.restore();
  // Light on the near lip.
  g.save(); g.translate(q.x, q.y); g.rotate(out);
  g.strokeStyle = 'rgba(255,238,205,.55)'; g.lineWidth = 0.09;
  g.beginPath(); g.arc(0, 0, R + 0.03, Math.PI * 0.62, Math.PI * 1.38); g.stroke();
  g.strokeStyle = 'rgba(60,26,8,.6)'; g.lineWidth = 0.08;
  g.beginPath(); g.arc(0, 0, R + 0.02, -Math.PI * 0.5, Math.PI * 0.5); g.stroke();
  g.restore();
}

/** Daylight from a window behind the far player, caught by the polished rail. */
function paintSheen(px, k) {
  const c = surface(px), g = c.getContext('2d'), R = HALF + FRAME;
  g.translate(px / 2, px / 2); g.scale(k, k);
  g.beginPath(); g.roundRect(-R, -R, R * 2, R * 2, 2.2); g.rect(-HALF, -HALF, HALF * 2, HALF * 2); g.clip('evenodd');
  const band = (x, y, w, h, across, stops) => {
    const l = across ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h);
    for (const [at, col] of stops) l.addColorStop(at, col);
    g.fillStyle = l; g.fillRect(x, y, w, h);
  };
  // The outer round-over faces the window at the top and turns away from it at the bottom.
  band(-R, -R, R * 2, 1.7, false, [[0, 'rgba(255,240,218,0)'], [0.34, 'rgba(255,240,218,.5)'], [0.55, 'rgba(255,240,218,.16)'], [1, 'rgba(255,240,218,0)']]);
  band(-R, -R, 1.5, R * 2, true, [[0, 'rgba(255,240,218,0)'], [0.4, 'rgba(255,240,218,.24)'], [1, 'rgba(255,240,218,0)']]);
  band(-R, R - 1.9, R * 2, 1.9, false, [[0, 'rgba(10,2,0,0)'], [1, 'rgba(10,2,0,.6)']]);
  band(R - 1.4, -R, 1.4, R * 2, true, [[0, 'rgba(10,2,0,0)'], [1, 'rgba(10,2,0,.4)']]);
  // The inner round-over of the near rail looks back at the window.
  band(-HALF - 0.8, HALF + 0.45, HALF * 2 + 1.6, 0.9, false, [[0, 'rgba(255,240,218,0)'], [0.45, 'rgba(255,240,218,.42)'], [1, 'rgba(255,240,218,0)']]);
  band(HALF + 0.45, -HALF - 0.8, 0.8, HALF * 2 + 1.6, true, [[0, 'rgba(255,240,218,0)'], [0.45, 'rgba(255,240,218,.2)'], [1, 'rgba(255,240,218,0)']]);
  // The window itself, stretched along the polish of the far and near rails.
  for (const [y, at, wide, a] of [[-R, -13, 17, 0.2], [HALF, 9, 24, 0.12]]) {
    g.save(); g.translate(at, y + FRAME * 0.52); g.scale(wide, FRAME * 0.34);
    const l = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    l.addColorStop(0, `rgba(255,244,226,${a})`); l.addColorStop(0.5, `rgba(255,244,226,${a * 0.55})`); l.addColorStop(1, 'rgba(255,244,226,0)');
    g.fillStyle = l; g.fillRect(-1, -1, 2, 2); g.restore();
  }
  return c;
}

function paintLamp(px) {
  const n = Math.min(720, px), c = surface(n), g = c.getContext('2d');
  const l = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  l.addColorStop(0, 'rgba(255,236,190,.16)');
  l.addColorStop(0.2, 'rgba(255,226,170,.05)');
  l.addColorStop(0.34, 'rgba(40,18,8,.05)');
  l.addColorStop(0.62, 'rgba(24,10,8,.22)');
  l.addColorStop(1, 'rgba(14,6,8,.44)');
  g.fillStyle = l; g.fillRect(0, 0, n, n);
  return c;
}

function paintShadow(r) {
  const s = r * 2.7, c = surface(s), g = c.getContext('2d'), m = c.width / 2;
  const l = g.createRadialGradient(m, m, r * 0.72, m, m, r * 1.3);
  l.addColorStop(0, 'rgba(46,18,4,.72)'); l.addColorStop(0.45, 'rgba(46,18,4,.34)'); l.addColorStop(1, 'rgba(46,18,4,0)');
  g.fillStyle = l; g.fillRect(0, 0, c.width, c.width);
  return c;
}

const WOODS = {
  w: { base: ['#fbf0d6', '#ecd7ab', '#cfae78'], cut: 'rgba(120,78,34,.62)', lift: 'rgba(255,252,240,.8)', fleck: 'rgba(150,100,50,' },
  b: { base: ['#4a4039', '#2c2521', '#15100e'], cut: 'rgba(0,0,0,.75)', lift: 'rgba(190,165,140,.34)', fleck: 'rgba(150,120,95,' },
  q: { base: ['#e33a4e', '#bd1833', '#7f0a1f'], cut: 'rgba(76,2,16,.75)', lift: 'rgba(255,170,170,.5)', fleck: 'rgba(90,0,18,' },
};

function paintMan(r, kind) {
  const c = surface(r * 2 + 2), g = c.getContext('2d'), m = c.width / 2, w = WOODS[kind];
  const rand = seeded(kind.charCodeAt(0));
  g.translate(m, m);
  g.beginPath(); g.arc(0, 0, r, 0, TAU);
  const b = g.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
  b.addColorStop(0, w.base[0]); b.addColorStop(0.78, w.base[1]); b.addColorStop(1, w.base[2]);
  g.fillStyle = b; g.fill();
  g.save(); g.clip();
  for (let i = 0; i < 26; i++) {       // end grain, so a spinning man looks like it spins
    g.strokeStyle = `${w.fleck}${0.05 + rand() * 0.13})`; g.lineWidth = r * (0.02 + rand() * 0.05);
    const x = (rand() * 2 - 1) * r;
    g.beginPath(); g.moveTo(x, -r); g.quadraticCurveTo(x + (rand() - 0.5) * r * 0.5, 0, x + (rand() - 0.5) * r * 0.2, r); g.stroke();
  }
  g.restore();
  for (const at of [0.8, 0.56, 0.5, 0.2]) {       // turned grooves
    const lw = Math.max(0.7, r * 0.055);
    g.lineWidth = lw; g.strokeStyle = w.cut; g.beginPath(); g.arc(0, 0, r * at, 0, TAU); g.stroke();
    g.lineWidth = lw * 0.6; g.strokeStyle = w.lift; g.beginPath(); g.arc(0, 0, r * at + lw * 0.85, 0, TAU); g.stroke();
  }
  g.lineWidth = Math.max(0.8, r * 0.07); g.strokeStyle = w.cut;
  g.globalAlpha = 0.6; g.beginPath(); g.arc(0, 0, r - g.lineWidth / 2, 0, TAU); g.stroke();
  return c;
}

function paintStriker(r) {
  const c = surface(r * 2 + 2), g = c.getContext('2d'), m = c.width / 2;
  g.translate(m, m);
  g.beginPath(); g.arc(0, 0, r, 0, TAU);
  const b = g.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
  b.addColorStop(0, '#fffdf6'); b.addColorStop(0.8, '#f1efe4'); b.addColorStop(1, '#c9cfc6');
  g.fillStyle = b; g.fill();
  g.lineWidth = r * 0.1; g.strokeStyle = '#0b5d66';
  g.beginPath(); g.arc(0, 0, r * 0.82, 0, TAU); g.stroke();
  for (let i = 0; i < 8; i++) {
    g.save(); g.rotate((i * TAU) / 8);
    g.fillStyle = i % 2 ? '#f0a31a' : '#0b5d66';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(r * 0.3, -r * 0.13); g.lineTo(r * 0.7, 0); g.lineTo(r * 0.3, r * 0.13); g.closePath(); g.fill();
    g.restore();
  }
  g.fillStyle = '#fffdf6'; g.beginPath(); g.arc(0, 0, r * 0.15, 0, TAU); g.fill();
  g.fillStyle = LAC; g.beginPath(); g.arc(0, 0, r * 0.09, 0, TAU); g.fill();
  g.lineWidth = Math.max(0.8, r * 0.05); g.strokeStyle = 'rgba(40,60,60,.55)';
  g.beginPath(); g.arc(0, 0, r - g.lineWidth / 2, 0, TAU); g.stroke();
  return c;
}

function paintShine(r, strength) {
  const c = surface(r * 2 + 2), g = c.getContext('2d'), m = c.width / 2;
  g.translate(m, m);
  g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip();
  const l = g.createLinearGradient(-r * 0.7, -r * 0.8, r * 0.7, r * 0.8);
  l.addColorStop(0, `rgba(255,250,235,${strength})`); l.addColorStop(0.42, 'rgba(255,250,235,.02)');
  l.addColorStop(0.6, 'rgba(20,8,4,.02)'); l.addColorStop(1, 'rgba(20,8,4,.32)');
  g.fillStyle = l; g.fillRect(-r, -r, r * 2, r * 2);
  if (r < 75) {                        // a glint on the rim; at poster size it would look stuck on
    g.lineWidth = Math.max(1, r * 0.09); g.strokeStyle = `rgba(255,255,250,${strength * 1.3})`;
    g.beginPath(); g.arc(0, 0, r * 0.92, Math.PI * 1.02, Math.PI * 1.58); g.stroke();
  }
  return c;
}

/** Small disc pictures for the score strips and icons. */
export function discImage(kind, radius) {
  const c = kind === 's' ? paintStriker(radius) : paintMan(radius, kind);
  const g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  const s = paintShine(radius, 0.34);
  g.drawImage(s, 0, 0);
  return c.toDataURL('image/png');
}
