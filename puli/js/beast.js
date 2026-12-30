// Living animals: a skin over bones. Their movements are small tables of turns, mixed here and handed to the
// 3D library as the bones it asks for. All bones stand square to the animal, so a turn means the same in each of them.

import { THREE } from '../../shared/board/table.js';

const KIND = { u1: Uint8Array, i1: Int8Array, u2: Uint16Array, i2: Int16Array };
/** What the neck adds up to when the head turns, and how each lies once it has been brought down. */
const NECK = { tiger: [['neck1', 0.3], ['neck2', 0.35], ['head', 0.45]], goat: [['Neck1', 0.25], ['Neck2', 0.25], ['Neck3', 0.25], ['Head', 0.35]] };
const LIMP = [['FrontUpperLeg.L', 0.7], ['FrontUpperLeg.R', 0.35], ['FrontLowerLeg.L', -0.5], ['BackLeg.L', -0.4], ['BackLeg.R', -0.15], ['Neck1', 0.25], ['Neck3', 0.2]];

/** Fetch one animal. `coats` are its pictures by name; the slopes of its fur are in `<name>-n`. */
export async function breed(base, name, coats) {
  const at = (f) => new URL(`${f}?r=1`, base).href, shade = (f, colour) => new Promise((done) => { const im = new Image(), t = new THREE.Texture(im); if (colour) t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; im.onload = () => { t.needsUpdate = true; done(t); }; im.onerror = () => done(null);          // a plain coat, if its picture won't come
    im.src = at(f); }), numbers = (f) => fetch(at(f)).then((r) => { if (!r.ok) throw new Error(f); return r.arrayBuffer(); });
  const [file, slopes, ...maps] = await Promise.all([numbers(`${name}.bin`).catch(() => numbers(`${name}.bin`)), shade(`${name}-n.webp`), ...coats.map((c) => shade(`${c}.webp`, true))]);
  const long = new DataView(file).getUint32(0, true), info = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, long))), part = Object.fromEntries(Object.entries(info.at).map(([k, [from, n, t]]) => [k, new KIND[t](file, 4 + long + from, n)]));
  const g = new THREE.BufferGeometry(), pos = Float32Array.from(part.pos, (v, i) => info.lo[i % 3] + v / 65535 * info.span[i % 3]);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(part.nor, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(part.uv, 2, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(part.bone, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(part.weight, 4, true)); g.setIndex(new THREE.BufferAttribute(part.index, 1));
  const n = info.names.length, slot = new Int8Array(n).fill(-1); info.go.forEach((b, i) => { slot[b] = i; });
  // Each bone's place measured from its parent.
  const rest = info.head.flat(), off = rest.map((v, i) => { const p = info.parent[Math.floor(i / 3)]; return p < 0 ? v : v - rest[p * 3 + i % 3]; }), bone = (b) => info.names.indexOf(b);
  return { name, g, n, slot, rest, off, parent: info.parent, clips: info.clips, far: info.far / 32767, turns: part.turns, moves: part.moves, wide: info.go.length, stride: info.stride, slopes, maps: Object.fromEntries(coats.map((c, i) => [c, maps[i]])), neck: NECK[name].map(([b, k]) => [bone(b), k]), limp: name === 'goat' ? LIMP.map(([b, k]) => [bone(b), k]) : [], order: info.parent.map((_, i) => i).sort((a, b) => depth(info.parent, a) - depth(info.parent, b)) };
}
const depth = (parent, i) => { let d = 0; while (parent[i] >= 0) { i = parent[i]; d++; } return d; };
/** The skin over the bones. A tint can be more than one, to lighten a dark coat. */
export const pelt = (kind, coat, tint = [1, 1, 1]) => { const m = new THREE.MeshStandardMaterial({ map: kind.maps[coat], normalMap: kind.slopes, roughness: 0.92, envMapIntensity: 0.55, alphaTest: 0.5, side: THREE.DoubleSide }); m.color.setRGB(...tint); m.normalScale.set(1, -1); return m; };

/** q = a turned by b, both four numbers in a list. */
function times(out, o, a, i, b, j) { const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3], bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3]; out[o] = aw * bx + ax * bw + ay * bz - az * by; out[o + 1] = aw * by - ax * bz + ay * bw + az * bx; out[o + 2] = aw * bz + ax * by - ay * bx + az * bw; out[o + 3] = aw * bw - ax * bx - ay * by - az * bz; }
const turn = [0, 0, 0, 1], keep = [0, 0, 0, 1];

export class Beast extends THREE.Mesh {
  constructor(kind, skin) {
    super(kind.g, skin); const size = kind.n * 4 > 256 ? 32 : 16; this.kind = kind; this.castShadow = this.receiveShadow = true; this.frustumCulled = false;
    // What the library looks for on anything with bones.
    this.isSkinnedMesh = true; this.bindMode = 'attached'; this.bindMatrix = new THREE.Matrix4(); this.bindMatrixInverse = new THREE.Matrix4(); this.bones = new Float32Array(size * size * 4); const t = new THREE.DataTexture(this.bones, size, size, THREE.RGBAFormat, THREE.FloatType); this.skeleton = { boneTexture: t, update() {} };
    Object.assign(this, { q: new Float32Array(kind.n * 4), p: new Float32Array(kind.n * 3), Q: new Float32Array(kind.n * 4), P: new Float32Array(kind.n * 3), now: null, was: null, mix: 1, fade: 0.3, yaw: 0, nod: 0, yawTo: 0, nodTo: 0, down: 0, side: 1 });
  }
  /** Start a movement, easing over from the one before. rate 0 holds it still, to be moved by hand. */
  play(name, { fade = 0.35, rate = 1, at = 0 } = {}) { if (this.now?.name === name && this.now.rate === rate) return this; this.was = fade ? this.now : null; this.mix = this.was ? 0 : 1; this.fade = fade; const c = this.kind.clips[name]; this.now = { name, rate, t: at, from: c[0], n: c[1], long: c[2], loop: c[3] }; return this; }
  /** Put a movement at this many seconds, for one that goes with the ground covered. */
  hold(name, t, fade = 0.18) { this.play(name, { fade, rate: 0 }); this.now.t = t; return this; }
  look(yaw, nod = 0) { this.yawTo = yaw; this.nodTo = nod; }
  tick(s) {
    for (const c of [this.now, this.was]) if (c) c.t += s * c.rate; if (this.mix < 1) { this.mix = Math.min(1, this.mix + s / this.fade); if (this.mix === 1) this.was = null; }
    const k = 1 - Math.exp(-s * 3.2); this.yaw += (this.yawTo - this.yaw) * k; this.nod += (this.nodTo - this.nod) * k; this.pose();
  }
  /** Add one movement as it stands, for this much. */
  take(c, w) {
    const { n, slot, turns, moves, wide, far } = this.kind, { q, p } = this; let f = c.t / c.long * (c.loop ? c.n : c.n - 1), a, b; f = c.loop ? ((f % c.n) + c.n) % c.n : Math.min(c.n - 1, Math.max(0, f)); a = Math.floor(f); b = c.loop ? (a + 1) % c.n : Math.min(c.n - 1, a + 1); f -= a;
    const A = (c.from + a) * n * 4, B = (c.from + b) * n * 4, u = (1 - f) / 32767, v = f / 32767, C = (c.from + a) * wide * 3, D = (c.from + b) * wide * 3;
    for (let i = 0; i < n; i++) {
      const o = i * 4; let x = turns[A + o] * u + turns[B + o] * v, y = turns[A + o + 1] * u + turns[B + o + 1] * v, z = turns[A + o + 2] * u + turns[B + o + 2] * v, s = turns[A + o + 3] * u + turns[B + o + 3] * v; const k = q[o] * x + q[o + 1] * y + q[o + 2] * z + q[o + 3] * s < 0 ? -w : w; q[o] += x * k; q[o + 1] += y * k; q[o + 2] += z * k; q[o + 3] += s * k;
      const m = slot[i] * 3; if (m >= 0) for (let e = 0; e < 3; e++) p[i * 3 + e] += (moves[C + m + e] * (1 - f) + moves[D + m + e] * f) * far * w;
    }
  }
  pose() {
    if (!this.now) return; const { n, rest, off, parent, neck, limp, order } = this.kind, { q, p, Q, P, bones } = this, e = this.mix * this.mix * (3 - 2 * this.mix); q.fill(0); p.fill(0); if (this.was) this.take(this.was, 1 - e); this.take(this.now, this.was ? e : 1);
    const add = (i, x, y, z, a) => { const s = Math.sin(a / 2); turn[0] = x * s; turn[1] = y * s; turn[2] = z * s; turn[3] = Math.cos(a / 2); for (let j = 0; j < 4; j++) keep[j] = q[i * 4 + j]; times(q, i * 4, turn, 0, keep, 0); };
    if (this.yaw || this.nod) for (const [i, k] of neck) { add(i, 1, 0, 0, this.nod * k); add(i, 0, 1, 0, this.yaw * k); }
    if (this.down) { const d = this.down; for (const [i, k] of limp) add(i, 1, 0, 0, k * d); const r = parent.indexOf(-1); add(r, 0, 0, 1, this.side * 1.5 * d); p[r * 3 + 1] -= (rest[r * 3 + 1] - 0.17) * d; }
    for (const i of order) {
      const o = i * 4, m = i * 3, l = 1 / Math.hypot(q[o], q[o + 1], q[o + 2], q[o + 3]); for (let j = 0; j < 4; j++) q[o + j] *= l; const x = off[m] + p[m], y = off[m + 1] + p[m + 1], z = off[m + 2] + p[m + 2], u = parent[i];
      if (u < 0) { for (let j = 0; j < 4; j++) Q[o + j] = q[o + j]; P[m] = x; P[m + 1] = y; P[m + 2] = z; } else { times(Q, o, Q, u * 4, q, o); spin(P, m, Q, u * 4, x, y, z); for (let j = 0; j < 3; j++) P[m + j] += P[u * 3 + j]; }
      const X = Q[o], Y = Q[o + 1], Z = Q[o + 2], W = Q[o + 3], M = i * 16, a = rest[m], b = rest[m + 1], c = rest[m + 2];
      bones[M] = 1 - 2 * (Y * Y + Z * Z); bones[M + 1] = 2 * (X * Y + Z * W); bones[M + 2] = 2 * (X * Z - Y * W); bones[M + 4] = 2 * (X * Y - Z * W); bones[M + 5] = 1 - 2 * (X * X + Z * Z); bones[M + 6] = 2 * (Y * Z + X * W); bones[M + 8] = 2 * (X * Z + Y * W); bones[M + 9] = 2 * (Y * Z - X * W); bones[M + 10] = 1 - 2 * (X * X + Y * Y); bones[M + 15] = 1;
      for (let j = 0; j < 3; j++) bones[M + 12 + j] = P[m + j] - bones[M + j] * a - bones[M + 4 + j] * b - bones[M + 8 + j] * c;
    }
    this.skeleton.boneTexture.needsUpdate = true;
  }
  dispose() { this.skeleton.boneTexture.dispose(); }
}
function spin(out, o, q, i, x, y, z) { const a = q[i], b = q[i + 1], c = q[i + 2], w = q[i + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); out[o] = x + w * tx + b * tz - c * ty; out[o + 1] = y + w * ty + c * tx - a * tz; out[o + 2] = z + w * tz + a * ty - b * tx; }
