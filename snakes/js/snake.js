// Eight snakes of India, each one body from snout to tail: a spine lying across the board, a skin
// painted for its kind, and a slow, small movement worked out on the graphics chip.

import { THREE, canvas, clamp, lerp, rng, texture } from '../../shared/board/table.js';

const V = THREE.Vector3, TAU = Math.PI * 2, RINGS = 150, SIDES = 16;
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/* ---------- skins: x runs from snout to tail, y from the left of the belly over the back to the right ---------- */

const W = 1536, H = 192, MID = H / 2;
function skin(kind, long, seed) {
  return canvas(W, H, (g) => {
    const u = W / long, r = rng(seed), each = (from, to, by, f) => { let i = 0; for (let s = from; s < to; s += by * (0.88 + r() * 0.24), i++) f(s * u, i, s / long); };
    const oval = (x, y, a, b, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, Math.max(a, 0.5), Math.max(b, 0.5), 0, 0, TAU); g.fill(); };
    const across = (x, w, c, from = 0, to = H) => { g.fillStyle = c; g.beginPath(); g.moveTo(x - w * 0.7, from); g.quadraticCurveTo(x + w * 0.25, MID, x - w * 0.7, to); g.lineTo(x + w * 0.7, to); g.quadraticCurveTo(x + w * 1.45, MID, x + w * 0.7, from); g.fill(); };
    const base = (c) => { g.fillStyle = c; g.fillRect(0, 0, W, H); };
    KINDS[kind].paint({ g, u, r, base, each, oval, across, long });
    // Every scale row a touch lighter or darker, then the pale belly.
    for (let i = 0; i < 2600; i++) { g.fillStyle = r() > 0.5 ? 'rgba(255,245,215,.10)' : 'rgba(20,8,0,.13)'; g.fillRect(r() * W, r() * H, 3 + r() * 6, 2 + r() * 3); }
    const under = KINDS[kind].belly; for (const [y0, y1] of [[0, 34], [H, H - 34]]) { const d = g.createLinearGradient(0, y0, 0, y1); d.addColorStop(0, under); d.addColorStop(0.55, under); d.addColorStop(1, `${under}00`); g.fillStyle = d; g.fillRect(0, Math.min(y0, y1), W, 34); }
    KINDS[kind].face?.({ g, u, oval });
    // Shade along the sides gives the back its roundness from above.
    const d = g.createLinearGradient(0, 0, 0, H); d.addColorStop(0.12, 'rgba(10,4,0,.34)'); d.addColorStop(0.34, 'rgba(10,4,0,0)'); d.addColorStop(0.5, 'rgba(255,248,225,.10)'); d.addColorStop(0.66, 'rgba(10,4,0,0)'); d.addColorStop(0.88, 'rgba(10,4,0,.34)'); g.fillStyle = d; g.fillRect(0, 0, W, H);
  });
}

/** thick: half the width of the body; head: [half width, length]; neck: how thin it gets behind the jaw. */
const KINDS = {
  cobra: { thick: 0.135, head: [0.105, 0.36], neck: 0.9, hood: 0.29, lift: 0.34, belly: '#e6d3a4',
    paint: ({ g, u, base, each, across, long }) => { base('#7d5a33'); each(1.3, long, 0.3, (x, i) => across(x, u * 0.045, i % 2 ? 'rgba(226,196,138,.55)' : 'rgba(52,30,12,.5)')); g.lineWidth = 5; for (const [c, w] of [['#2c180a', 10], ['#f6e7bf', 5]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (const s of [-1, 1]) { g.moveTo(u * 0.56 + 11, MID + s * 21); g.arc(u * 0.56, MID + s * 21, 11, 0, TAU); g.moveTo(u * 0.56 + 9, MID + s * 14); g.quadraticCurveTo(u * 0.56 + 28, MID + s * 8, u * 0.56 + 27, MID); } g.stroke(); } for (const s of [-1, 1]) { g.fillStyle = '#1d0f05'; g.beginPath(); g.arc(u * 0.56, MID + s * 21, 6, 0, TAU); g.fill(); } } },
  krait: { thick: 0.125, head: [0.105, 0.34], neck: 0.86, belly: '#f1ead8',
    paint: ({ u, base, each, across, long }) => { base('#141a26'); each(0.75, long, 0.27, (x, i) => { across(x, u * 0.013, '#eef0ea'); across(x + u * 0.05, u * 0.007, 'rgba(238,240,234,.8)'); }); } },
  viper: { thick: 0.165, head: [0.155, 0.4], neck: 0.52, belly: '#efe2c0',
    paint: ({ u, base, each, oval, long }) => { base('#a97a42'); each(0.5, long, 0.34, (x, i, t) => { const k = 1 - t * 0.55; for (const [y, a, b] of [[MID, 0.145, 21], [MID - 47, 0.105, 13], [MID + 47, 0.105, 13]]) { const X = y === MID ? x : x + u * 0.17; oval(X, y, u * a * k + 6, b * k + 6, '#f0dcae'); oval(X, y, u * a * k + 3, b * k + 3, '#25130a'); oval(X, y, u * a * k - 3, b * k - 3, '#6f3a17'); } }); },
    face: ({ g, u }) => { g.strokeStyle = '#f0dcae'; g.lineWidth = 4; g.beginPath(); g.moveTo(u * 0.36, MID - 30); g.lineTo(u * 0.06, MID); g.lineTo(u * 0.36, MID + 30); g.stroke(); } },
  vine: { thick: 0.088, head: [0.075, 0.46], neck: 0.72, sharp: true, belly: '#d9ec9c',
    paint: ({ g, u, base, each, across, long }) => { base('#4fa32c'); each(0.6, long * 0.7, 0.16, (x) => across(x, u * 0.012, 'rgba(20,60,14,.55)', 40, H - 40)); g.fillStyle = 'rgba(235,240,150,.9)'; g.fillRect(0, 37, W, 4); g.fillRect(0, H - 41, W, 4); } },
  banded: { thick: 0.15, head: [0.12, 0.38], neck: 0.92, belly: '#e9c04c',
    paint: ({ g, u, base, each, across, long }) => { base('#e8b92e'); each(0.62, long, 0.42, (x) => across(x, u * 0.125, '#17130f')); g.fillStyle = '#17130f'; g.beginPath(); g.moveTo(u * 0.1, MID); g.lineTo(u * 0.42, MID - 26); g.lineTo(u * 0.42, MID + 26); g.fill(); } },
  python: { thick: 0.19, head: [0.15, 0.46], neck: 0.62, belly: '#efe0b8',
    paint: ({ g, u, r, base, each, long }) => { base('#c49a5c'); each(0.62, long, 0.36, (x, i, t) => { const k = 1 - t * 0.5, blot = (X, Y, a, b) => { for (const [e, c] of [[4, '#ecd6a4'], [0, '#3b1f0e'], [-5, '#6b3d1c']]) { g.fillStyle = c; g.beginPath(); for (let q = 0; q <= 14; q++) { const an = q / 14 * TAU, w = 1 + 0.16 * Math.sin(an * 3 + i * 1.7) + 0.09 * Math.sin(an * 5 + i); g.lineTo(X + Math.cos(an) * (a + e) * w, Y + Math.sin(an) * (b + e) * w); } g.fill(); } }; blot(x, MID + (r() - 0.5) * 8, u * 0.125 * k, 25 * k); blot(x + u * 0.18, MID - 50, u * 0.075 * k, 12 * k); blot(x + u * 0.16, MID + 50, u * 0.075 * k, 12 * k); }); },
    face: ({ g, u }) => { g.fillStyle = '#4a2812'; g.beginPath(); g.moveTo(u * 0.05, MID); g.lineTo(u * 0.5, MID - 24); g.lineTo(u * 0.44, MID); g.lineTo(u * 0.5, MID + 24); g.fill(); } },
  keelback: { thick: 0.125, head: [0.105, 0.36], neck: 0.74, belly: '#f3ecc6',
    paint: ({ g, u, base, long }) => { base('#a9a044'); const a = u * 0.085; for (let i = 5, x = u * 0.5; x < long * u; x += a * 1.12, i++) for (let j = 0; j < 7; j++) if ((i + j) % 2) { g.fillStyle = 'rgba(32,30,12,.86)'; g.fillRect(x, 32 + j * 18.5, a * 0.86, 15); } },
    face: ({ g, u }) => { g.strokeStyle = '#1d1c0c'; g.lineWidth = 5; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(u * 0.17, MID + s * 32); g.lineTo(u * 0.36, MID + s * 48); g.stroke(); } } },
  flying: { thick: 0.105, head: [0.1, 0.36], neck: 0.66, belly: '#cfe39a',
    paint: ({ g, u, base, each, oval, long }) => { base('#1b2a1a'); for (let x = u * 0.4; x < long * u; x += u * 0.052) for (let j = 0; j < 9; j++) oval(x + (j % 2) * u * 0.026, 28 + j * 17, u * 0.013, 4.6, '#b9d64e'); each(0.5, long, 0.24, (x) => { oval(x, MID, u * 0.052, 12, '#c8371f'); oval(x + u * 0.03, MID - 9, u * 0.02, 5, '#e86a3a'); }); },
    face: ({ u, oval }) => { for (const s of [0.1, 0.2, 0.3]) oval(u * s, MID, u * 0.02, 22, '#c9d85a'); } },
};
/** The order they lie on the board. */
export const ORDER = ['krait', 'viper', 'flying', 'vine', 'keelback', 'banded', 'python', 'cobra'];

/** Overlapping scales, as a map of slopes for the light to catch. */
let scales = null;
function scaleMap() {
  if (scales) return scales; const n = 64, up = (x, y) => { let best = 0; for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5], [-0.5, 0.5], [1.5, 0.5], [0.5, -0.5], [0.5, 1.5]]) { const d = Math.abs(x - cx) * 1.55 + Math.abs(y - cy) * 1.55; best = Math.max(best, Math.sqrt(clamp(1 - d)) + clamp(1 - d * 1.2) * clamp(0.2 - Math.abs(y - cy)) * 0.8 - (x - cx) * 0.25 * (d < 1 ? 1 : 0)); } return best; };
  const c = canvas(n, n, (g) => { const im = g.createImageData(n, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / n, y = j / n, e = 1 / n, dx = (up((x + e) % 1, y) - up((x - e + 1) % 1, y)) * 3.2, dy = (up(x, (y + e) % 1) - up(x, (y - e + 1) % 1)) * 3.2, l = Math.hypot(dx, dy, 1), k = (j * n + i) * 4; im.data[k] = (-dx / l * 0.5 + 0.5) * 255; im.data[k + 1] = (dy / l * 0.5 + 0.5) * 255; im.data[k + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[k + 3] = 255; } g.putImageData(im, 0, 0); });
  return (scales = c);
}

/* ---------- movement ---------- */

// One wave runs slowly down the body; the front swings about and lifts as the snake looks round.
// The same sum is done here for the eyes and tongue and on the graphics chip for the skin.
const MOVE = `
uniform float uTime, uLong, uPhase, uLook, uLift, uStir;
vec3 stir(float s, vec3 side) {
  float mid = smoothstep(0.0, 0.9, s) * (1.0 - smoothstep(uLong - 0.7, uLong, s) * 0.35);
  float a = (sin(s * 2.1 - uTime * 1.15 + uPhase) * 0.05 + sin(s * 3.7 - uTime * 0.8 + uPhase * 2.0) * 0.018) * mid * uStir;
  float f = clamp(1.0 - s / 1.15, 0.0, 1.0), tip = clamp((s - uLong + 0.8) / 0.8, 0.0, 1.0);
  a += uLook * f * f + sin(uTime * 1.7 + uPhase) * 0.07 * tip * tip * uStir;
  return side * a + vec3(0.0, uLift * f * f * (3.0 - 2.0 * f), 0.0);
}`;
function stir(s, m, out) {
  const e = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, L = m.uLong.value, t = m.uTime.value, p = m.uPhase.value, k = m.uStir.value;
  const mid = e(0, 0.9, s) * (1 - e(L - 0.7, L, s) * 0.35), f = clamp(1 - s / 1.15), tip = clamp((s - L + 0.8) / 0.8);
  out.a = (Math.sin(s * 2.1 - t * 1.15 + p) * 0.05 + Math.sin(s * 3.7 - t * 0.8 + p * 2) * 0.018) * mid * k + m.uLook.value * f * f + Math.sin(t * 1.7 + p) * 0.07 * tip * tip * k;
  out.y = m.uLift.value * f * f * (3 - 2 * f); return out;
}
function moving(material, uniforms) {
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute float along; attribute vec3 side;${MOVE}`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += stir(along, side);');
  };
  material.customProgramCacheKey = () => `snake-${material.type}`; return material;
}

/* ---------- the body ---------- */

export class Snake {
  /** head and tail: { x, z }; rise(x, z, half) is the height of whatever lies there for it to rest on. */
  constructor(head, tail, kind, i, rise = () => 0) {
    const K = this.K = KINDS[kind], A = new V(head.x, 0, head.z), B = new V(tail.x, 0, tail.z), way = B.clone().sub(A), far = way.length(), across = new V(-way.z, 0, way.x).normalize(), bends = Math.max(2, Math.round(far / 1.55)), r = rng(i * 77 + 5), amp = Math.min(0.62, 0.27 + far * 0.05) * (i % 2 ? 1 : -1);
    // The spine: uneven bends, wide in the middle and tight at the ends, as a snake lies when it rests.
    const pts = Array.from({ length: 70 }, (_, k) => { const t = k / 69, q = t + Math.sin(t * TAU) * 0.035, w = Math.sin(q * Math.PI * bends + Math.sin(t * 9 + i) * 0.22) * amp * (0.8 + 0.35 * Math.sin(t * 7 + i * 2)); return A.clone().lerp(B, t).addScaledVector(across, w * Math.sin(Math.PI * clamp(t * 1.02)) ** 0.55); });
    // The snout reaches a little past the middle of its square.
    const nose = pts[0].clone().sub(pts[3]).normalize(); pts.unshift(pts[0].clone().addScaledVector(nose, 0.1));
    this.spine = new THREE.CatmullRomCurve3(pts); this.spine.arcLengthDivisions = 400; const L = this.long = this.spine.getLength();
    this.moves = { uTime: { value: 0 }, uLong: { value: L }, uPhase: { value: r() * 9 }, uLook: { value: 0 }, uLift: { value: K.lift || 0.02 }, uStir: { value: 1 } };
    this.lift = K.lift || 0.02; this.phase = r() * 20; this.group = new THREE.Group();

    // How high the ground is under each part, smoothed as a heavy body would lie.
    const raw = Array.from({ length: 121 }, (_, k) => { const p = this.spine.getPointAt(k / 120); return rise(p.x, p.z, this.girth(k / 120 * L).w); }), reach = Math.max(1, Math.round(0.34 / L * 120)); this.ground = raw.map((_, k) => { let sum = 0, n = 0; for (let q = -reach; q <= reach; q++) { const w = 1 - Math.abs(q) / (reach + 1), at = Math.min(120, Math.max(0, k + q)); let top = 0; for (let e = -2; e <= 2; e++) top = Math.max(top, raw[Math.min(120, Math.max(0, at + e))]); sum += top * w; n += w; } return sum / n; });

    const pos = [], uv = [], along = [], side = [], idx = [], up = new V(0, 1, 0);
    for (let k = 0; k <= RINGS; k++) {
      const s = L * (k / RINGS < 0.3 ? (k / RINGS) ** 1.6 * 0.3 ** -0.6 : k / RINGS), t = Math.min(1, s / L), o = this.spine.getPointAt(t), tan = this.spine.getTangentAt(t), n = new V().crossVectors(up, tan).normalize(), { w, h, b } = this.girth(s), floor = this.under(s);
      for (let j = 0; j <= SIDES; j++) {
        const a = -Math.PI / 2 + j / SIDES * TAU, x = Math.cos(a), y = Math.sin(a), flat = y > 0 ? 1 : 0.55, X = Math.sign(x) * Math.abs(x) ** 0.92 * w, Y = (y > 0 ? y ** 1.08 * h : -((-y) ** flat) * b) + b;
        pos.push(o.x - n.x * X, Y + floor, o.z - n.z * X); uv.push(t, j / SIDES); along.push(s); side.push(n.x, 0, n.z);
        if (k < RINGS && j < SIDES) { const q = k * (SIDES + 1) + j; idx.push(q, q + SIDES + 1, q + 1, q + 1, q + SIDES + 1, q + SIDES + 2); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1)); g.setAttribute('side', new THREE.Float32BufferAttribute(side, 3)); g.setIndex(idx); g.computeVertexNormals();
    const N = g.attributes.normal; for (let k = 0; k <= RINGS; k++) { const a = k * (SIDES + 1), b = a + SIDES, v = new V(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); for (const q of [a, b]) N.setXYZ(q, v.x, v.y, v.z); }
    const bumps = texture(scaleMap(), [Math.round(L * 15 / (K.thick / 0.13)), 13], false);
    const m = moving(new THREE.MeshPhysicalMaterial({ map: texture(skin(kind, L, i * 31 + 7)), normalMap: bumps, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.46, clearcoat: 0.45, clearcoatRoughness: 0.32 }), this.moves);
    this.body = new THREE.Mesh(g, m); this.body.castShadow = this.body.receiveShadow = true; this.body.frustumCulled = false; this.body.customDepthMaterial = moving(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), this.moves); this.group.add(this.body);

    // Eyes set in the head, and a forked tongue that comes and goes.
    const [hw, hl] = K.head, es = hl * 0.36, e = this.girth(es); this.eyes = [1, -1].map((q) => { const o = new THREE.Group(), ball = new THREE.Mesh(BALL(), GLOSS('#c98a1e')), pupil = new THREE.Mesh(BALL(), GLOSS('#0b0705')); ball.scale.setScalar(hw * 0.17); pupil.scale.set(hw * 0.11, hw * 0.165, hw * 0.11); pupil.position.set(q * hw * 0.085, hw * 0.03, 0); o.add(ball, pupil); this.group.add(o); return { o, s: es, x: q * e.w * 0.76, y: e.b + e.h * 0.5 }; });
    const fork = (q) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V(0, 0, 0), new V(0, 0.004, 0.13), new V(q * 0.03, 0.012, 0.21)]), 8, 0.007, 5); this.tongue = new THREE.Group(); for (const q of [1, -1]) this.tongue.add(new THREE.Mesh(fork(q), GLOSS('#5a0f16'))); this.group.add(this.tongue);
    this.look(0);
  }
  /** Half width, height of the back and depth of the belly at a distance from the snout. */
  girth(s) {
    const { thick: T, head: [hw, hl], neck, hood = 0, sharp } = this.K, L = this.long ?? 1, f = clamp(s / hl), out = sharp ? f ** 0.75 : Math.sqrt(clamp(1 - (1 - Math.min(1, f / 0.62)) ** 2)) * 0.98;
    const jaw = hw * out * (1 - 0.0 * f), thin = hw * neck, body = lerp(thin, T, ease(hl, Math.min(L * 0.4, hl + 1.5), s)), tail = 1 - 0.93 * ease(L * 0.5, L, s) ** 1.35;
    const w = lerp(jaw, body, ease(hl * 0.78, hl * 1.25, s)) * tail, spread = hood * ease(0.24, 0.5, s) * (1 - ease(0.62, 1.3, s));
    const low = lerp(0.62, 0.86, ease(hl * 0.8, hl * 1.4, s)) * (s < hl ? lerp(0.62, 1, ease(0, hl * 0.5, s)) : 1);
    return { w: Math.max(0.006, w + spread), h: Math.max(0.005, w * low * (1 - spread * 1.6)), b: Math.max(0.003, w * 0.42) };
  }
  under(s) { const k = clamp(s / this.long) * 120, i = Math.min(119, Math.floor(k)); return lerp(this.ground[i], this.ground[i + 1], k - i); }
  /** A point of the living body, for whatever sits on it. */
  at(s, x = 0, y = 0) { const t = clamp(s / this.long), p = this.spine.getPointAt(t), tan = this.spine.getTangentAt(t), n = new V(tan.z, 0, -tan.x).normalize(), q = stir(s, this.moves, this.out ||= {}); return { p: new V(p.x + n.x * (q.a - x), y + q.y + this.under(s), p.z + n.z * (q.a - x)), tan }; }

  /** seconds: looks about, breathes, and tastes the air now and then. */
  look(t) {
    const m = this.moves, p = this.phase, up = this.roused || 0; m.uTime.value = t;
    m.uLook.value = (Math.sin(t * 0.43 + p) * 0.6 + Math.sin(t * 0.97 + p * 1.7) * 0.4) * 0.15 * (1 - up); m.uLift.value = this.lift + (0.05 + 0.05 * Math.sin(t * 0.6 + p)) + up * 0.4;
    const face = this.at(0.0), back = this.at(0.3), yaw = Math.atan2(face.p.x - back.p.x, face.p.z - back.p.z);
    for (const e of this.eyes) { const q = this.at(e.s, e.x, e.y); e.o.position.copy(q.p); e.o.rotation.y = yaw; }
    const beat = (t * 0.31 + p) % 1, out = beat < 0.16 || up > 0.2 ? Math.abs(Math.sin((up > 0.2 ? t * 2.2 : beat / 0.16) * Math.PI * (up > 0.2 ? 1 : 2))) : 0; this.tongue.visible = out > 0.05; this.tongue.scale.set(1, 1, Math.max(0.01, out)); this.tongue.position.copy(face.p).setY(face.p.y + this.K.head[0] * 0.3); this.tongue.rotation.set(Math.sin(t * 21) * 0.14 * out, yaw, 0);
  }
}
let ball = null; const BALL = () => (ball ||= new THREE.SphereGeometry(1, 14, 10)), gloss = {}, GLOSS = (c) => (gloss[c] ||= new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.12, clearcoat: 1 }));
