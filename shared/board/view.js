// The picture: where the camera stands, the die in flight, pieces hopping along, and finding what was tapped.
// Nothing is drawn while nothing moves, so a phone stays cool on a long game.

import { THREE, COLOURS, clamp, lerp, buildRoom, makePiece, makeDie, showing, resting, flat } from './table.js';

const V = THREE.Vector3, still = matchMedia('(prefers-reduced-motion: reduce)');
const soft = (t) => t * t * (3 - 2 * t);
const DETAIL = [{ ratio: 1.25, shadow: 0 }, { ratio: 1.6, shadow: 1024 }, { ratio: 2, shadow: 2048 }];

export class View {
  /** set: { half, deep (a board longer than it is wide), kind(seat, i, g) (when a seat's pieces can change sort from game to game), bare (no die), turns (lie it sideways on a wide screen), tip and wideTip (how steeply it is seen), die, piece, floor, tile, sun, build(view), where(seat, piece, at, g), path(ev, before), turnFor(seat) } */
  constructor(holder, set, sound, detail) {
    Object.assign(this, { holder, set, sound, level: detail ?? 2, calm: still.matches, moves: [], pieces: new Map(), marks: [], can: [], dirty: true, slow: 0, dyes: [0, 1, 2, 3] });
    new ResizeObserver(() => this.resize()).observe(holder);
  }

  async load() {
    if (this.scene) return;
    const gl = this.gl = new THREE.WebGLRenderer({ antialias: true });
    gl.shadowMap.type = THREE.PCFShadowMap; gl.toneMapping = this.set.film ? THREE.CustomToneMapping : THREE.ACESFilmicToneMapping; gl.toneMappingExposure = this.set.film || 0.92;
    this.holder.prepend(gl.domElement);
    await Promise.all(['750', '800'].map((w) => document.fonts.load(`${w} 40px "Anek Latin"`, '0123456789').catch(() => {})));
    await this.set.fetch?.();
    Object.assign(this, (this.set.room || buildRoom)(gl, this.set));
    this.group = new THREE.Group(); this.scene.add(this.group); this.set.build(this);       // the board and what stands on it
    this.die = (this.set.makeDie || makeDie)(this.set.die); this.die.quaternion.copy(showing(6, 0.5)); this.scene.add(this.die); this.dieAt = new V();
    this.cam = new THREE.PerspectiveCamera(40, 1, 0.5, 400);
    this.setDetail(this.level); this.resize();
    if (gl.compileAsync) await gl.compileAsync(this.scene, this.cam).catch(() => {});
  }
  setDetail(level) {
    this.level = level; const { ratio, shadow } = DETAIL[level], S = this.sun.shadow; this.gl.shadowMap.enabled = this.sun.castShadow = shadow > 0;
    if (shadow && S.mapSize.x !== shadow) { S.map?.dispose(); S.map = null; S.mapSize.set(shadow, shadow); }
    this.scene.traverse((o) => { if (o.material) for (const m of [o.material].flat()) m.needsUpdate = true; });
    this.gl.setPixelRatio(Math.min(devicePixelRatio || 1, ratio)); this.dirty = true;
  }

  /* ---------- the camera ---------- */

  /** Stand so that the whole board shows, as large as the space between the names allows. */
  resize() {
    const W = this.holder.clientWidth, H = this.holder.clientHeight; if (!W || !H || !this.cam) return;
    this.gl.setSize(W, H); const c = this.cam, land = W > H * 1.1, flip = land && !!this.set.turns, S = flip ? this.set.deep : this.set.half, D = flip ? this.set.half : this.set.deep || this.set.half, bare = !!this.set.bare, css = getComputedStyle(this.holder), px = (n) => parseFloat(css.getPropertyValue(n)) || 0;
    const safe = { t: px('--st'), b: px('--sb'), l: px('--sl'), r: px('--sr') }; this.land = land; if (flip || this.set.turns) this.group.rotation.y = this.set.turnFor(this.seat, this);
    let box, tight = false, brief = false;
    if (land) { const side = clamp(W * 0.2, 104, 236); box = { x: side + safe.l, y: 6 + safe.t, w: W - side * 2 - safe.l - safe.r, h: H - 12 - safe.t - safe.b }; } else {
      const deck = this.set.deck, chip = deck ? 48 : H < 560 ? 44 : 56;
      // A tall board on a short screen: the names move up beside the menu, where the title was.
      brief = !!deck && H - 50 - chip * 2 - (bare ? 88 : 100) - safe.t - safe.b < (W - 6) * D / S * Math.min(1, Math.sin((this.set.tip || 82) * Math.PI / 180) * 1.02);
      const head = (brief ? 6 : deck ? 50 : 54) + safe.t, want = Math.min(W - 6, (H - head - chip * 2) * 1.1) * 0.9; let low = bare ? (brief ? 10 : 88) : deck ? 100 : 178; tight = !deck && H - head - chip * 2 - low - safe.b < want; if (tight) low = 40;
      box = { x: 3, y: head + chip, w: W - 6, h: H - head - chip * 2 - low - safe.b };
    }
    const tip = this.set.deck ? (land ? this.set.wideTip || 72 : this.set.tip || 82) : land ? (H < 520 ? 56 : 50) : 68; c.fov = this.set.deck ? 24 : land ? 34 : 44; c.aspect = W / H;
    const a = tip * Math.PI / 180, look = new V(0, 0, 0), p = new V(), corners = [[-S, -D], [S, -D], [S, D], [-S, D]].flatMap(([x, z]) => [[x, 0, z], [x, this.high, z]]);
    const measure = (d) => { c.position.set(0, Math.sin(a) * d, Math.cos(a) * d); c.lookAt(look); c.updateMatrixWorld(); c.updateProjectionMatrix(); let l = 1e9, r = -1e9, t = 1e9, b = -1e9; for (const q of corners) { p.set(...q).project(c); const x = (p.x + 1) / 2 * W, y = (1 - p.y) / 2 * H; l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); } return { l, r, t, b }; };
    let lo = S, hi = S * 60; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2, q = measure(m); if (q.r - q.l > box.w || q.b - q.t > box.h) lo = m; else hi = m; }
    const q = measure(hi), dx = box.x + box.w / 2 - (q.l + q.r) / 2, dy = box.y + (box.h - (q.b - q.t)) * 0.5 - q.t;
    c.projectionMatrix.elements[8] -= dx / W * 2; c.projectionMatrix.elements[9] += dy / H * 2; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const edge = { l: q.l + dx, r: q.r + dx, t: q.t + dy, b: q.b + dy }, die = land ? [Math.min(W - safe.r - 70, (edge.r + W - safe.r) / 2 + 6), H * 0.5] : this.set.deck ? [W / 2, edge.b + (bare ? 26 : 50)] : tight ? [W / 2, edge.b + 24] : [W / 2, edge.b + 66 + clamp((H - safe.b - edge.b - 178) * 0.4, 0, 60)];
    this.tight = tight; this.land = land; this.edge = edge; this.diePx = die; this.dieAt.copy(this.floorAt(...die));
    // On short screens the die is drawn smaller, so that it fits between the names.
    const span = () => { const l = this.screen(this.dieAt), r = this.screen(p.copy(this.dieAt).setX(this.dieAt.x + this.set.die)); return Math.abs(r.x - l.x); }; this.dieSize = this.set.die * Math.min(1.5, Math.max(1, 40 / span())) * (tight ? 0.9 : 1); this.die.scale.setScalar(this.dieSize);
    if (!this.moves.some((m) => m.die)) this.restDie();
    for (const [k, v] of Object.entries({ '--bl': edge.l, '--br': W - edge.r, '--bt': edge.t, '--bb': edge.b, '--dx': die[0], '--dy': die[1] })) this.holder.parentElement.style.setProperty(k, `${Math.round(v)}px`);
    Object.assign(this.holder.parentElement.dataset, { shape: land ? 'land' : tight ? 'tight' : 'tall', deck: this.set.deck ? 'yes' : 'no', brief: brief ? 'yes' : 'no' });
    this.set.placed?.(this); if (!this.moves.some((m) => m.die)) this.restDie(); this.dirty = true; this.onPlaced?.();
  }
  floorAt(x, y) { const W = this.holder.clientWidth, H = this.holder.clientHeight, a = new V(x / W * 2 - 1, 1 - y / H * 2, 0.5).unproject(this.cam), o = this.cam.position; a.sub(o); return a.multiplyScalar(-o.y / a.y).add(o); }
  screen(v) { const p = new V().copy(v).project(this.cam); return { x: (p.x + 1) / 2 * this.holder.clientWidth, y: (1 - p.y) / 2 * this.holder.clientHeight }; }

  /* ---------- time ---------- */

  /** Run f(0..1) over a while. Resolves when done, at once if the page is hidden. */
  tween(ms, f, extra = {}) {
    if (document.hidden) { f(1); this.dirty = true; return Promise.resolve(); }
    return new Promise((done) => this.moves.push({ ms: still.matches ? ms * 0.5 : ms, f, done, at: null, ...extra }));
  }
  hurry() { for (const m of this.moves.splice(0)) { m.f(1); m.done(); } this.dirty = true; }
  frame(now) {
    if (!this.scene) return;
    const gap = now - (this.was || now); this.was = now;
    for (const m of [...this.moves]) { m.at ??= now; const t = Math.min(1, (now - m.at) / m.ms); m.f(t); if (t === 1) { this.moves.splice(this.moves.indexOf(m), 1); m.done(); } }
    const busy = this.moves.length > 0;
    if (this.shaken) this.rattle(now); else if (this.can.length || this.ask) this.beckon(now);
    const live = !!this.set.live && !this.calm; if (this.set.live?.(this, now)) this.dirty = true;
    if (!busy && !this.dirty) return;
    this.dirty = false; this.gl.render(this.scene, this.cam);
    // Step the picture down on a phone that can't keep up.
    if ((busy || live) && gap > 0 && gap < 400) { this.slow = clamp(this.slow + (gap > 34 ? 1 : -1.5), 0, 60); if (this.slow > 45 && this.level > 0) { this.slow = 0; this.setDetail(this.level - 1); this.onDetail?.(this.level); } }
  }
  /** Pieces that can move lift a little, and a die waiting to be thrown rocks. */
  beckon(now) {
    const t = now / 1000, k = still.matches ? 0 : 1;
    for (const m of this.can) { m.mesh.position.y = m.home.y + k * Math.abs(Math.sin(t * 4.2)) * 0.34; m.ring.material.opacity = 0.75 + 0.25 * Math.sin(t * 8.4); }
    if (this.ask && !this.moves.length) { const u = (t % 1.9) / 0.5; if (u < 1 && k) { const h = Math.sin(u * Math.PI); this.die.quaternion.copy(this.sat).premultiply(new THREE.Quaternion().setFromAxisAngle(new V(0, 0, 1), Math.sin(u * Math.PI * 2) * 0.22)); this.die.position.y = this.low + resting(this.die.quaternion, this.dieSize) + h * 0.35 * this.dieSize; } else this.restDie(); }
    this.dirty = true;
  }

  /* ---------- pieces ---------- */

  /** Put everything where this game has it, at once. */
  lay(g) {
    this.hurry(); this.g = g; this.group.rotation.y = this.set.turnFor?.(this.seat, this) ?? 0;
    this.set.paint?.(this, this.dyes); const want = new Set();
    for (const s of g.seats) [g.at[s]].flat().forEach((_, i) => { const k = `${s}:${i}`; want.add(k); const dye = this.dyes[s], sort = this.set.kind?.(s, i, g), old = this.pieces.get(k); if (old && (old.dye !== dye || old.sort !== sort)) { this.group.remove(old); this.pieces.delete(k); } if (!this.pieces.has(k)) { const m = this.set.makePiece?.(dye, s, i, g) || makePiece(COLOURS[dye]); m.dye = dye; m.sort = sort; this.group.add(m); this.pieces.set(k, m); } });
    for (const [k, m] of this.pieces) if (!want.has(k)) { this.group.remove(m); m.geometry.dispose(); this.pieces.delete(k); }
    for (const [k, p] of this.spots(g)) { const m = this.pieces.get(k); m.position.copy(p.v); m.scale.setScalar(p.s); }
    if (g.die) { this.sat = showing(g.die, 0.5); this.restDie(); }
    this.offer(null); this.set.laid?.(this, g); this.dirty = true;
  }
  /** Where each piece stands. Those that share a square make room for each other. */
  spots(g) {
    const all = [], shared = new Map();
    for (const s of g.seats) [g.at[s]].flat().forEach((at, i) => { const w = this.set.where(s, i, at, g), key = w.own ? null : `${w.x.toFixed(2)},${w.z.toFixed(2)}`; all.push([`${s}:${i}`, w, key]); if (key) shared.set(key, [...(shared.get(key) || []), `${s}:${i}`]); });
    return new Map(all.map(([k, w, key]) => {
      const mates = key ? shared.get(key) : [k], n = mates.length, j = mates.indexOf(k), e = 0.235 * (this.set.spread || 1); let x = 0, z = 0;
      if (n > 1) { const a = -this.group.rotation.y, c = Math.cos(a), q = Math.sin(a), [u, v] = n === 2 ? [[-e, 0], [e, 0]][j] : n <= 4 ? [[-e, -e], [e, -e], [-e, e], [e, e]][j] : [Math.cos(j / n * 6.283) * e * 1.3, Math.sin(j / n * 6.283) * e * 1.3]; x = u * c + v * q; z = -u * q + v * c; }
      return [k, { v: new V(w.x + x, w.y ?? this.face, w.z + z), s: this.set.piece * (w.s || 1) * (n > 4 ? 0.62 : n > 1 ? 0.78 : 1) }];
    }));
  }
  slide(m, to, ms, high, scale = m.scale.x) { const a = m.position.clone(), s = m.scale.x; return this.tween(ms, (t) => { const e = soft(t); m.position.set(lerp(a.x, to.x, e), lerp(a.y, to.y, e) + Math.sin(Math.PI * t) * high, lerp(a.z, to.z, e)); m.scale.setScalar(lerp(s, scale, e)); }); }
  /** Everyone shuffles to make room. */
  settle(g, but = []) { return Promise.all([...this.spots(g)].map(([k, p]) => { const m = this.pieces.get(k); return !m || but.includes(k) || (m.position.distanceToSquared(p.v) < 1e-4 && Math.abs(m.scale.x - p.s) < 1e-3) ? null : this.slide(m, p.v, 160, 0, p.s); })); }

  /** Show one step of the game, then stand as `after` has it. */
  async play(before, after) {
    const ev = after.ev; this.offer(null); this.wait(false);
    if (!ev || document.hidden || !this.pieces.size) { this.lay(after); return; }
    this.g = after;
    if (ev.k === 'roll') await this.throwDie(ev.die);
    await this.set.play?.(this, ev, before, after);
    if (ev.k === 'gone') this.lay(after); else await this.settle(after);
  }
  async hop(key, points, ms = 165) {
    const m = this.pieces.get(key), s = this.set.piece;
    for (const [i, p] of points.entries()) { await this.slide(m, new V(p.x, p.y ?? this.face, p.z), i || points.length > 1 ? ms : ms * 1.5, points.length > 1 ? 0.5 : 0.8, s * (p.s || 1)); this.sound.tap(i); }
    if (this.set.film) await this.tween(130, (t) => { const k = m.scale.x, q = Math.sin(t * Math.PI) * 0.12; m.scale.y = k * (1 - q); });       // it gives a little as it lands
  }
  /** Gold flecks, for good news. */
  sparkle(p, n = 26) {
    if (this.calm) return; const g = new THREE.PlaneGeometry(0.13, 0.2), m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#f0b43c', metalness: 0.9, roughness: 0.25, side: THREE.DoubleSide }), n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), ax = new V(), at = new V(), size = new V();
    const bits = Array.from({ length: n }, () => { const a = Math.random() * 6.283, v = 0.6 + Math.random() * 1.5; return { x: Math.cos(a) * v, z: Math.sin(a) * v, up: 3 + Math.random() * 2.4, ax: new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), w: 6 + Math.random() * 9 }; });
    m.frustumCulled = false; this.group.add(m);
    this.tween(1250, (t) => { bits.forEach((b, i) => { Q.setFromAxisAngle(ax.copy(b.ax), b.w * t * 1.6); M.compose(at.set(p.x + b.x * t * 1.5, Math.max(p.y, p.y + b.up * t * 1.5 - 5.2 * t * t * 1.56), p.z + b.z * t * 1.5), Q, size.setScalar(t > 0.75 ? (1 - t) * 4 : 1)); m.setMatrixAt(i, M); }); m.instanceMatrix.needsUpdate = true; if (t === 1) { this.group.remove(m); g.dispose(); m.material.dispose(); } });
  }

  /* ---------- the die ---------- */

  /** How high the die lies: on the floor, or on whatever the set has put under it. */
  get low() { return this.set.under?.(this) || 0; }
  restDie() { this.sat ||= showing(6, 0.5); this.die.quaternion.copy(this.sat); this.die.position.copy(this.dieAt).setY(this.low + resting(this.sat, this.dieSize)); this.dirty = true; }
  /** Whose die it is, for a set that shows it. Between turns it is 'nobody'. */
  owned(seat) { const who = this.dyes[seat] ?? seat; if (this.whose === who || !this.die) return; this.whose = who; this.set.owner?.(this, who); this.dirty = true; }
  /** Held in the hand: it leaps and tumbles until it is let go. 'go' keeps it in the air until the throw comes. */
  shake(on) {
    if (on === true) { if (!this.shaken) this.shaken = { at: performance.now(), knock: 0, spin: new V(1, 0.4, 0.2), q: this.die.quaternion.clone(), free: 0 }; }
    else if (this.shaken) { if (on === 'go') this.shaken.free = performance.now(); else { this.shaken = null; if (!this.moves.some((m) => m.die)) this.restDie(); } }
    this.dirty = true;
  }
  rattle(now) {
    const s = this.shaken; if (s.free && now - s.free > 2600) { this.shake(false); return; }           // nobody answered
    const t = (now - s.at) / 1000, z = this.dieSize, hard = this.calm ? 0.25 : Math.min(1, 0.45 + t * 0.9), w = 17 + 9 * hard, k = z * hard;
    // Three beats that never line up keep it from looking like a machine.
    const a = Math.sin(t * w), b = Math.sin(t * w * 1.37 + 1.1), c = Math.sin(t * w * 0.73 + 2.3); s.spin.set(b, c * 0.7, a).normalize();
    s.q.premultiply(this.turn_ ||= new THREE.Quaternion()).normalize(); this.turn_.setFromAxisAngle(s.spin, 0.34 * hard + 0.1);
    this.die.quaternion.copy(s.q); const up = Math.abs(Math.sin(t * w * 0.5 + 0.4));
    this.die.position.set(this.dieAt.x + (a * 0.62 + c * 0.3) * k, this.low + resting(s.q, z) + (0.25 + up * 1.25) * k, this.dieAt.z + (b * 0.5 + c * 0.25) * k);
    const beat = Math.floor(t * w / Math.PI); if (beat !== s.knock) { s.knock = beat; this.sound.rattle?.(hard); if (beat % 3 === 0) navigator.vibrate?.(9); }
    this.dirty = true;
  }
  wait(on) { this.ask = on; if (this.shaken?.free) return; if (!on) this.shaken = null; if (!on && this.die && !this.moves.some((m) => m.die)) this.restDie(); }
  /** It comes in from the near side, knocks the floor three times and settles on its number. */
  throwDie(n) {
    const end = showing(n, 0.25 + Math.random() * 0.7), side = Math.random() < 0.5 ? -1 : 1, z = this.dieSize, hand = this.shaken ? this.die.position.clone() : null, from = hand ? new V(hand.x - this.dieAt.x, 0, hand.z - this.dieAt.z + z * 0.8) : this.land ? new V(z * 1.4, 0, z * 5) : new V(side * z * 3.4, 0, z * 2.6), roll = new V(from.z, 0, -from.x).normalize(), spin = new THREE.Quaternion(), turns = Math.PI * 3.5;
    const hits = [0, 0.4, 0.68, 0.86, 1], heights = [2.6, 1.3, 0.55, 0.16]; let last = 0; this.shaken = null;
    return this.tween(820, (t) => {
      const i = Math.min(3, hits.findLastIndex((h) => t >= h)), u = clamp((t - hits[i]) / (hits[i + 1] - hits[i])), away = (1 - t) ** 1.7;
      if (i > last) { last = i; this.sound.die(i); }
      this.die.quaternion.copy(spin.setFromAxisAngle(roll, turns * away)).multiply(end);
      this.die.position.set(this.dieAt.x + from.x * away, this.low + resting(this.die.quaternion, z) + (t < 1 ? heights[i] * 4 * u * (1 - u) * z + (i === 0 ? (1 - u) * (hand ? Math.max(0, hand.y - this.low - z * 0.5) : 1.2 * z) : 0) : 0), this.dieAt.z + from.z * away);
      if (t === 1) this.sat = end.clone();
    }, { die: true });
  }

  /* ---------- choosing ---------- */

  /** Light the pieces that can move and the squares they would reach. */
  offer(list, onPick) {
    this.set.clear?.(this);
    for (const c of this.can) { c.mesh.position.y = c.home.y; this.group.remove(c.ring); c.ring.geometry.dispose(); c.ring.material.dispose(); } this.can = []; this.onPick = null; this.dirty = true;
    if (!list) return;
    this.can = list.map(({ key, to }) => {
      const mesh = this.pieces.get(key), seat = Number(key[0]), ring = flat(1, new THREE.MeshBasicMaterial({ color: this.set.ring || COLOURS[this.dyes[seat]].dark, transparent: true, depthWrite: false }), 0);
      ring.geometry.dispose(); ring.geometry = new THREE.RingGeometry(0.3, 0.44, 36); ring.position.set(to.x, (to.y ?? this.face) + 0.015, to.z); ring.renderOrder = 3; this.group.add(ring); return { key, mesh, ring, home: mesh.position.clone() };
    });
    this.onPick = onPick;
  }
  /** The movable piece nearest to a tap, or one whose landing square was tapped. */
  tap(x, y) {
    if (this.set.tap) return this.set.tap(this, x, y);
    const r = this.holder.getBoundingClientRect(), v = new V(); let best = null, near = Math.max(34, (this.edge.r - this.edge.l) / 15 * 1.5);
    for (const c of this.can) for (const [o, h] of [[c.mesh, 0.5], [c.ring, 0]]) { o.getWorldPosition(v); v.y += h; const p = this.screen(v), d = Math.hypot(p.x - (x - r.left), p.y - (y - r.top)) * (h ? 1 : 1.25); if (d < near) { near = d; best = c; } }
    if (best && this.onPick) { const f = this.onPick; f(best.key); return true; } return false;
  }
}
