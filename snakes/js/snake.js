// Black mambas and Indian cobras: dry, dull skin painted scale by scale, a sculpted head, and a slow, small
// movement worked out on the graphics chip.

import { THREE, clamp, lerp, rng } from '../../shared/board/table.js';

const V = THREE.Vector3, TAU = Math.PI * 2, RINGS = 190, SIDES = 16, SKIN = 7.2;      // a skin's picture covers this much snake
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** T: half the width of the body; head: [half width, length]; lift: how high the head is held; hood: how far it spreads. */
export const KINDS = {
  mamba: { T: 0.09, head: [0.098, 0.44], lift: 0.22, back: 0.72, swing: 0.62, eye: '#3a2a16', plain: '#45443d' },
  naja: { T: 0.112, head: [0.112, 0.36], lift: 0.3, back: 1.1, swing: 0.52, hood: 0.165, eye: '#8a5a18', plain: '#7a5230' },
};
/** One for each snake on the board: its kind, which way it looks (0 is to the near side), and how many bends it lies in. */
export const NEST = [['mamba', 1.78, 2, 0.66], ['mamba', -3.07, 2, 0.62], ['mamba', 1.7, 3, 0.58], ['naja', -1.3, 2, 0.65], ['naja', -1.98, 2, 0.35], ['mamba', -1.8, 2, 0.42], ['naja', 1.53, 3, 0.55, 1.45], ['mamba', -1.49, 2, 0.43], ['mamba', 2.05, 2, 0.4]];
/** How far from the middle of the board a snake may lie, each way. */
const EDGE = [5.2, -4.9, 6.6];

/* ---------- the head ---------- */

/** The surface of f(x, y, z) = 0, inside being below 0, as a mesh. */
function sculpt(f, [x0, y0, z0], [x1, y1, z1], h) {
  const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nz = Math.ceil((z1 - z0) / h) + 1, D = new Float32Array(nx * ny * nz), I = (i, j, k) => (k * ny + j) * nx + i, id = new Int32Array(nx * ny * nz).fill(-1), pos = [], nor = [], idx = [], e = h * 0.35;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) D[I(i, j, k)] = f(x0 + i * h, y0 + j * h, z0 + k * h);
  const slope = (x, y, z) => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l, l / (2 * e)]; };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = []; let m = 0; for (let q = 0; q < 8; q++) { const v = D[I(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; c.push(v); if (v < 0) m |= 1 << q; }
    if (!m || m === 255) continue; let X = 0, Y = 0, Z = 0, n = 0;
    for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) { const o = a | b; if ((c[a] < 0) !== (c[o] < 0)) { const t = c[a] / (c[a] - c[o]); X += (a & 1) + (b === 1 ? t : 0); Y += (a >> 1 & 1) + (b === 2 ? t : 0); Z += (a >> 2) + (b === 4 ? t : 0); n++; } }
    let x = x0 + (i + X / n) * h, y = y0 + (j + Y / n) * h, z = z0 + (k + Z / n) * h; for (let r = 0; r < 2; r++) { const g = slope(x, y, z), d = clamp(f(x, y, z) / Math.max(g[3], 0.5), -h * 0.6, h * 0.6); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
    const g = slope(x, y, z); id[I(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(g[0], g[1], g[2]);
  }
  const quad = (a, b, c, d, flip) => { if (Math.min(a, b, c, d) < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = D[I(i, j, k)] < 0;
    if (s !== D[I(i + 1, j, k)] < 0) quad(id[I(i, j - 1, k - 1)], id[I(i, j, k - 1)], id[I(i, j, k)], id[I(i, j - 1, k)], !s);
    if (s !== D[I(i, j + 1, k)] < 0) quad(id[I(i - 1, j, k - 1)], id[I(i - 1, j, k)], id[I(i, j, k)], id[I(i, j, k - 1)], !s);
    if (s !== D[I(i, j, k + 1)] < 0) quad(id[I(i - 1, j - 1, k)], id[I(i, j - 1, k)], id[I(i, j, k)], id[I(i - 1, j, k)], !s);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
/** Broad at the jaw, ridged over the eyes, with nostrils and a closed mouth. z runs from the neck (0) to the snout (l). */
function headShape(w, l, nw, nh) {
  const H = w * 0.8, mix = (a, b, k) => { const m = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - m * m * k * 0.25; };
  return (x, y, z) => {
    const t = clamp(z / l, -0.2, 1.1), X = Math.abs(x), W = z < 0 ? nw : lerp(nw, w, ease(0, 0.34, t)) * lerp(1, 0.5, ease(0.4, 0.96, t)), top = z < 0 ? nh : lerp(nh, H * 0.86, ease(0, 0.3, t)) * lerp(1, 0.46, ease(0.42, 1, t)), low = lerp(nh * 0.62, H * 0.5, ease(0, 0.3, t)) * lerp(1, 0.55, ease(0.4, 1, t)), h = y > 0 ? top : low;
    let d = (((X / W) ** 2.5 + (Math.abs(y) / h) ** 2.3) ** 0.42 - 1) * Math.min(W, h) * 0.92; const cap = Math.hypot(Math.max(0, z - (l - w * 0.42)) / (w * 0.42), X / (W * 1.05), y / (h * 1.05)) - 1; if (z > l - w * 0.42) d = Math.max(d, cap * w * 0.36);
    const bar = (ax, ay, az, bx, by, bz, r) => { const ux = bx - ax, uy = by - ay, uz = bz - az, k = clamp(((X - ax) * ux + (y - ay) * uy + (z - az) * uz) / (ux * ux + uy * uy + uz * uz)); return Math.hypot(X - ax - ux * k, y - ay - uy * k, z - az - uz * k) - r; };
    d = mix(d, bar(w * 0.6, H * 0.6, l * 0.46, w * 0.42, H * 0.5, l * 0.74, w * 0.115), w * 0.16);               // brow
    d = mix(d, bar(w * 0.72, -H * 0.1, l * 0.2, w * 0.78, -H * 0.08, l * 0.36, w * 0.16), w * 0.2);               // cheek
    d = -mix(-d, Math.hypot(X - w * 0.8, y - H * 0.33, z - l * 0.61) - w * 0.2, w * 0.07);                        // socket
    d = -mix(-d, Math.hypot(X - w * 0.24, y - H * 0.2, z - l * 0.955) - w * 0.055, w * 0.03);                     // nostril
    const m = -H * 0.1 - H * 0.1 * ease(0.75, 0.35, t); return d + w * 0.075 * Math.exp(-(((y - m) / (w * 0.05)) ** 2)) * ease(0.26, 0.36, t);
  };
}

/* ---------- movement ---------- */

// One wave runs slowly down the body; the front swings about and lifts as the snake looks round.
// The same sum is done here for the head and on the graphics chip for the skin.
const MOVE = `
uniform float uTime, uLong, uPhase, uLook, uLift, uStir, uReach;
vec3 stir(float s, vec3 side) {
  float mid = smoothstep(uReach * .5, uReach * 1.2, s) * (1.0 - smoothstep(uLong - 0.7, uLong, s) * 0.35);
  float a = (sin(s * 2.1 - uTime * 1.15 + uPhase) * 0.045 + sin(s * 3.7 - uTime * 0.8 + uPhase * 2.0) * 0.016) * mid * uStir;
  float f = clamp(1.0 - s / uReach, 0.0, 1.0), tip = clamp((s - uLong + 0.8) / 0.8, 0.0, 1.0);
  a += uLook * f * f + sin(uTime * 1.7 + uPhase) * 0.07 * tip * tip * uStir;
  return side * a + vec3(0.0, uLift * f * f * (3.0 - 2.0 * f), 0.0);
}`;
function stir(s, m, out) {
  const L = m.uLong.value, t = m.uTime.value, p = m.uPhase.value, k = m.uStir.value, R = m.uReach.value;
  const mid = ease(R * 0.5, R * 1.2, s) * (1 - ease(L - 0.7, L, s) * 0.35), f = clamp(1 - s / R), tip = clamp((s - L + 0.8) / 0.8);
  out.a = (Math.sin(s * 2.1 - t * 1.15 + p) * 0.045 + Math.sin(s * 3.7 - t * 0.8 + p * 2) * 0.016) * mid * k + m.uLook.value * f * f + Math.sin(t * 1.7 + p) * 0.07 * tip * tip * k;
  out.y = m.uLift.value * f * f * (3 - 2 * f); return out;
}
function moving(material, uniforms) {
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute float along; attribute vec3 side;${MOVE}`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += stir(along, side);');
  };
  material.customProgramCacheKey = () => `snake-${material.type}`; return material;
}

/* ---------- the whole animal ---------- */

const heads = {}, gloss = {}, shine = (c) => (gloss[c] ||= new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.05 }));
const dull = (looks, kind) => ({ map: looks[kind] || null, normalMap: looks[`${kind}-n`] || null, normalScale: new THREE.Vector2(0.8, 0.8), color: looks[kind] ? '#fff' : KINDS[kind].plain, roughness: 0.94, metalness: 0, envMapIntensity: 0.55 });
let eyes = null; const parts = () => (eyes ||= { ball: new THREE.SphereGeometry(1, 16, 12), fork: [1, -1].map((q) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V(0, 0, 0), new V(0, 0.004, 0.14), new V(q * 0.04, 0.016, 0.25)]), 10, 0.0095, 5)) });

export class Snake {
  /** from and to: { x, z } of its head and tail; rise(x, z, half) is the height of whatever lies there for it to rest on. */
  constructor(from, to, i, looks, rise = () => 0) {
    const [kind, look, turns, wide, big = 1] = NEST[i], base = KINDS[kind], K = this.K = { ...base, T: base.T * big, head: base.head.map((v) => v * big), lift: base.lift * big, back: base.back * big, hood: base.hood && base.hood * big }, r = rng(i * 77 + 5), [hw, hl] = K.head, A = new V(from.x, 0, from.z), B = new V(to.x, 0, to.z), f = new V(Math.sin(look), 0, Math.cos(look)), start = A.clone().addScaledVector(f, -K.back), way = B.clone().sub(start), side = new V(-way.z, 0, way.x).normalize(); this.group = new THREE.Group();
    // How it lies: straight back from the head, then wide, uneven bends that tighten to a curled tail.
    const key = [A.clone().addScaledVector(f, hl * 0.46), A.clone().addScaledVector(f, -0.1), start.clone()], first = Math.sign(side.dot(f)) || 1;
    for (let k = 0; k < turns; k++) { const t = (k + 0.55) / (turns + 0.25), g = (wide || K.swing) * (1 - 0.25 * t) * (0.92 + 0.16 * r()); key.push(start.clone().addScaledVector(way, t).addScaledVector(side, (k % 2 ? 1 : -1) * first * g)); }
    key.push(B.clone().addScaledVector(side, (turns % 2 ? 1 : -1) * first * 0.16).addScaledVector(way.clone().normalize(), -0.12), B.clone()); for (const p of key) { p.x = clamp(p.x, -EDGE[0], EDGE[0]); p.z = clamp(p.z, EDGE[1], EDGE[2]); }
    let P = new THREE.CatmullRomCurve3(key, false, 'centripetal').getSpacedPoints(150); for (let q = 0; q < (K.hood ? 24 : 26); q++) P = P.map((p, k) => (k < 9 || k === 150 ? p : P[k - 1].clone().add(P[k + 1]).multiplyScalar(0.5).lerp(p, 0.3)));
    this.spine = new THREE.CatmullRomCurve3(P, false, 'centripetal'); this.spine.arcLengthDivisions = 400; const L = this.long = this.spine.getLength();
    this.moves = { uTime: { value: 0 }, uLong: { value: L }, uPhase: { value: r() * 9 }, uLook: { value: 0 }, uLift: { value: 0.02 }, uStir: { value: 1 }, uReach: { value: K.hood ? 1.9 : 1.3 } }; this.phase = r() * 20;

    // How high the ground is under each part, smoothed as a heavy body would lie.
    const raw = Array.from({ length: 201 }, (_, k) => { const p = this.spine.getPointAt(k / 200); return rise(p.x, p.z, this.girth(k / 200 * L).w); }), reach = Math.round(0.42 / L * 200), on = (k) => raw[Math.min(200, Math.max(0, k))];
    this.ground = raw.map((_, k) => { let sum = 0, m = 0; for (let q = -reach; q <= reach; q++) { const w = 1 - Math.abs(q) / (reach + 1); sum += Math.max(on(k + q), on(k + q + 2), on(k + q - 2)) * w; m += w; } return sum / m; });

    const pos = [], uv = [], along = [], sides = [], idx = [], s0 = hl * 0.93;
    for (let k = 0; k <= RINGS; k++) {
      const s = lerp(s0, L, k / RINGS), o = this.mid(s), tan = this.mid(Math.min(L, s + 0.02)).sub(this.mid(Math.max(0, s - 0.02))).normalize(), n = new V(0, 1, 0).cross(tan).normalize(), up = tan.clone().cross(n).normalize(), { w, h, b } = this.girth(s), belly = lerp(b, h * 0.7, ease(0, 0.3, this.raise(s)));
      for (let j = 0; j <= SIDES; j++) {
        const a = -Math.PI / 2 + j / SIDES * TAU, x = Math.cos(a), y = Math.sin(a), X = Math.sign(x) * Math.abs(x) ** 0.94 * w, Y = y * (y > 0 ? h : belly);
        pos.push(o.x - n.x * X + up.x * Y, o.y - n.y * X + up.y * Y, o.z - n.z * X + up.z * Y); uv.push(s / SKIN, j / SIDES); along.push(s); sides.push(n.x, 0, n.z);
        if (k < RINGS && j < SIDES) { const q = k * (SIDES + 1) + j; idx.push(q, q + SIDES + 1, q + 1, q + 1, q + SIDES + 1, q + SIDES + 2); }
      }
    }
    const g = new THREE.BufferGeometry(); for (const [name, a, n] of [['position', pos, 3], ['uv', uv, 2], ['along', along, 1], ['side', sides, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n)); g.setIndex(idx); g.computeVertexNormals();
    const N = g.attributes.normal; for (let k = 0; k <= RINGS; k++) { const a = k * (SIDES + 1), b = a + SIDES, v = new V(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); for (const q of [a, b]) N.setXYZ(q, v.x, v.y, v.z); }
    this.body = new THREE.Mesh(g, moving(new THREE.MeshStandardMaterial(dull(looks, kind)), this.moves)); this.body.customDepthMaterial = moving(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), this.moves);

    // The head, with its eyes set in it, and a forked tongue that comes and goes.
    const made = heads[kind + big] ||= (() => { const n = this.girth(s0), h = sculpt(headShape(hw, hl, n.w, n.h), [-hw * 1.35, -hw, -0.07], [hw * 1.35, hw * 1.2, hl + 0.04], hw * 0.085), Q = h.attributes.position, U = []; for (let k = 0; k < Q.count; k++) U.push(clamp((hl - Q.getZ(k)) / SKIN), ((Math.atan2(Q.getY(k), Q.getX(k)) + Math.PI / 2) / TAU + 1) % 1); h.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return { shape: h, skin: new THREE.MeshStandardMaterial(dull(looks, kind)) }; })();
    this.head = new THREE.Group(); const skull = new THREE.Mesh(made.shape, made.skin); this.head.add(skull); this.group.add(this.body, this.head);
    for (const o of [this.body, skull]) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; }
    const { ball, fork } = parts();
    for (const q of [1, -1]) {
      const out = new V(q * 0.86, 0.42, 0.3).normalize(), e = new THREE.Mesh(ball, shine(K.eye)), p = new THREE.Mesh(ball, shine('#050302')); e.scale.setScalar(hw * 0.165); e.position.set(q * hw * 0.7, hw * 0.272, hl * 0.61); p.position.copy(e.position).addScaledVector(out, hw * 0.085); p.scale.set(hw * 0.085, hw * 0.105, hw * 0.085); this.head.add(e, p);
    }
    this.tongue = new THREE.Group(); for (const t of fork) this.tongue.add(new THREE.Mesh(t, shine('#7a0f1c'))); this.tongue.position.set(0, -hw * 0.1, hl * 0.95); this.head.add(this.tongue);
    this.look(0);
  }
  raise(s) { const { lift } = this.K; return lift * ease(1.5, 0.3, s); }
  /** Half width, height of the back and depth of the belly at a distance from the snout. */
  girth(s) {
    const { T, head: [, hl], hood = 0 } = this.K, L = this.long ?? 5, w = lerp(T * 0.8, T, ease(hl, hl + 1.3, s)) * (1 - 0.95 * ease(L * 0.42, L, s) ** 1.25), spread = hood * ease(hl * 0.96, hl + 0.42, s) * ease(hl + 1.15, hl + 0.52, s);
    return { w: Math.max(0.008, w + spread), h: Math.max(0.007, w * 0.86 * (1 - spread * 2.2)), b: Math.max(0.004, w * 0.5) };
  }
  under(s) { const k = clamp(s / this.long) * 200, i = Math.min(199, Math.floor(k)); return lerp(this.ground[i], this.ground[i + 1], k - i); }
  /** The middle of the body as it lies at rest. */
  mid(s) { const p = this.spine.getPointAt(clamp(s / this.long)); return p.setY(this.under(s) + this.raise(s) + this.girth(s).b); }
  /** The middle of the living body. */
  at(s) { const p = this.mid(s), tan = this.spine.getTangentAt(clamp(s / this.long)), l = Math.hypot(tan.x, tan.z) || 1, q = stir(s, this.moves, this.out ||= {}); p.x += tan.z / l * q.a; p.z -= tan.x / l * q.a; p.y += q.y; return { p, tan }; }

  /** seconds: looks about, breathes, and tastes the air now and then. */
  look(t) {
    const m = this.moves, p = this.phase, up = this.roused || 0, hl = this.K.head[1]; m.uTime.value = t;
    m.uLook.value = (Math.sin(t * 0.43 + p) * 0.6 + Math.sin(t * 0.97 + p * 1.7) * 0.4) * 0.13 * (1 - up); m.uLift.value = 0.03 + 0.03 * Math.sin(t * 0.6 + p) + up * 0.4;
    const back = this.at(hl).p, front = this.at(hl * 0.25).p; this.head.position.copy(back); this.head.rotation.set(0.05 - up * 0.1, Math.atan2(front.x - back.x, front.z - back.z), 0, 'YXZ');
    const beat = (t * 0.31 + p) % 1, out = beat < 0.16 || up > 0.2 ? Math.abs(Math.sin((up > 0.2 ? t * 2.2 : beat / 0.16) * Math.PI * (up > 0.2 ? 1 : 2))) : 0; this.tongue.visible = out > 0.05; this.tongue.scale.set(1, 1, Math.max(0.01, out)); this.tongue.rotation.x = Math.sin(t * 21) * 0.14 * out;
  }
}
