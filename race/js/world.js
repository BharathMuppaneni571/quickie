// The place: a gravel road from a lakeside hamlet up through pine hills, under snow peaks, in four kinds of weather.

import { THREE, rng, clamp, lerp, smooth, fbm, join, at, canvas, texture, setAir } from './geo.js';
import { place as where, S, N, LENGTH, ROAD, START, inTown, onRoad, gridGround, LAKE, SPAN, fields } from './track.js';
import { noiseTexture, groundLooks, skin, landMaterial, layLand, outer, groundMap, carpet, grassTuft, time } from './ground.js';
import { makePlants, scatter, chooseCopies } from './plants.js';
import { makeSky, surroundings, peaks } from './sky.js';
import { house, gate, bunting, signTex } from './town.js';
import { HIGH, dressPass, parapet } from './pass.js';

const V = THREE.Vector3, C = (h) => new THREE.Color(h);
const dir = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new V(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); };
export const MOODS = {
  morning: { sun: [112, 33], sunC: '#ffe2b4', sunI: 5.4, top: '#2f74bd', mid: '#a4cbe8', low: '#cfe0ea', haze: '#a9c4d8', sunHaze: '#ffe6c2', fog: 0.00042, farAir: 0.000085, valley: 0.9, sky: 1.9, cloud: 0.95, cloudC: '#fffaf0', cloudS: '#93a4bc', disk: 1, exp: 1.0, wet: 0, snow: 0, shade: 1, lights: false, water: '#1d4a58', env: 1.0, snowLine: 520 },
  monsoon: { sun: [70, 50], sunC: '#dfe9ea', sunI: 1.35, top: '#6f8189', mid: '#9aa8aa', low: '#c2cbc8', haze: '#a2adab', sunHaze: '#b4bdb8', fog: 0.0030, farAir: 0.00034, valley: 2.6, sky: 1.75, cloud: 1.5, cloudC: '#a9b3b6', cloudS: '#5d6a72', disk: 0, exp: 1.02, wet: 1, snow: 0, shade: 0, lights: true, water: '#465d5f', env: 1.0, snowLine: 620 },
  dusk: { sun: [92, 9], sunC: '#ff9a5c', sunI: 2.3, top: '#2b4470', mid: '#8b8496', low: '#f0a878', haze: '#7d7688', sunHaze: '#f0a07c', fog: 0.0010, farAir: 0.00013, valley: 1.6, sky: 1.25, cloud: 0.8, cloudC: '#ffbb96', cloudS: '#565470', disk: 1, exp: 1.22, wet: 0, snow: 0, shade: 0, lights: true, dim: 0.5, water: '#2b3557', env: 1.0, snowLine: 520 },
  snow: { sun: [118, 24], sunC: '#fff0dc', sunI: 3.6, top: '#7f9fc2', mid: '#c6d3df', low: '#e4e8ea', haze: '#cdd5dc', sunHaze: '#fff0dc', fog: 0.0019, farAir: 0.00019, valley: 1.2, sky: 1.35, cloud: 0.95, cloudC: '#f6f7f8', cloudS: '#94a3b6', disk: 0.7, exp: 0.86, wet: 0, snow: 1, shade: 0, lights: false, water: '#4a6a7c', env: 0.95, snowLine: 120 },
};

/** The whole place in one weather. `step(share)` is awaited between the heavy parts, so the page can show how far it
 *  has got. */
export async function buildWorld(gl, moodName, step = async () => {}, { size = 760, res = 380, wide = 4096 } = {}) {
  const bare = where === 'pass', M = bare ? { ...MOODS[moodName], ...HIGH[moodName], bare } : MOODS[moodName], scene = new THREE.Scene(), sunDir = dir(...M.sun), tex = noiseTexture(), fine = { value: 1 };
  setAir(sunDir, C(M.sunHaze), M.valley); scene.fog = new THREE.FogExp2(C(M.haze), M.fog);
  const L = await groundLooks();
  const sky = makeSky(M, sunDir, tex); scene.environment = surroundings(gl, sky, M); scene.environmentIntensity = M.env;
  const ring = peaks(gl, M, sunDir, 26, wide); scene.add(sky, ring);
  const sun = new THREE.DirectionalLight(C(M.sunC), M.sunI); sun.castShadow = true; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.07; sun.shadow.radius = M.wet || M.snow ? 5 : 2.4; scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(C(M.top).lerp(C(M.mid), 0.7), C(M.snow ? '#c0c0bd' : bare ? '#8a6a4c' : '#6c6238'), M.sky));
  await step(0.1);

  const G = gridGround(size, res), n = res + 1;
  await step(0.34);
  const steep = (x, z) => { const e = 1.6; return Math.hypot(G.h(x + e, z) - G.h(x - e, z), G.h(x, z + e) - G.h(x, z - e)) / (2 * e); };
  const cellAt = (x, z) => { const i = Math.round((x + size / 2) / G.st), j = Math.round((z + size / 2) / G.st); return i < 0 || j < 0 || i > res || j > res ? -1 : j * n + i; };
  const woods = (x, z) => (bare ? 0 : 1) * smooth(0.47, 0.60, fbm(x * 0.017 + 8, z * 0.017 + 2, 3)), hamlet = (s) => { const q = ((s % LENGTH) + LENGTH) % LENGTH; return q < 172 || q > LENGTH - 6; };

  // Roadside first, because it decides how far out the road lets you go: [left, right] at each sample.
  const R = rng(99), drop = (s, side) => { const q = onRoad(s, side * 20); return G.h(q.p.x, q.p.z) - onRoad(s).p.y; }, edges = S.map(() => [-7.4, 7.4]), walls = [];
  const wall = (s, sd) => { const f = Math.floor(s / LENGTH * N); for (let i = f - 1; i <= f + 1; i++) edges[(i + N) % N][sd > 0 ? 1 : 0] = sd * (ROAD / 2 + 0.52); };
  for (let s = 0; s < LENGTH; s += 1.98) for (const sd of [1, -1]) { if (SPAN && s > SPAN[0] - 5 && s < SPAN[1] + 5) { wall(s, sd); continue; } if (inTown(s) && !(sd > 0 && s % 40 > 12)) continue; if (drop(s, sd) < -2.6 || (inTown(s) && sd > 0)) { wall(s, sd); walls.push([s, sd]); } }

  // What each bit of land is: yard, wood floor, shore; and how thickly grass stands on it.
  const kind = new Float32Array(n * n * 3), grows = new Float32Array(n * n);
  for (let k = 0; k < n * n; k++) { const x = (k % n) * G.st - size / 2, z = Math.floor(k / n) * G.st - size / 2, h = G.H[k], w = woods(x, z) * smooth(7, 12, G.D[k]); kind[k * 3 + 1] = w; kind[k * 3 + 2] = smooth(LAKE + 1.6, LAKE + 0.3, h); grows[k] = (1 - w * 0.62) * smooth(LAKE + 0.8, LAKE + 1.8, h) * (Math.abs(x) < size / 2 - 4 && Math.abs(z) < size / 2 - 4 ? smooth(1.15, 0.7, steep(x, z)) : 0) * (0.62 + 0.6 * smooth(0.3, 0.55, fbm(x * 0.05 + 5, z * 0.05, 2))); }
  const yard = (s, from, to) => { for (let x = from; x <= to; x += 1) { const q = onRoad(s, x).p, k = cellAt(q.x, q.z); if (k >= 0) { kind[k * 3] = 1; grows[k] = 0; } } };
  for (let s = 4; s < 172; s += 1) { yard(s, -(ROAD / 2 + 5.5 + 3 * fbm(s * 0.1, 1, 2)), -4); yard(s, 4, ROAD / 2 + 2.2); }

  // On the pass the flat land behind the hamlet is all small fields, each with its own crop.
  const roofAt = (g) => { const P = g.attributes.position; let y = 0; for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i)) > 2.6 && P.getY(i) > y) y = P.getY(i); return y; };
  if (bare) for (let k = 0; k < n * n; k++) { const x = (k % n) * G.st - size / 2, z = Math.floor(k / n) * G.st - size / 2; kind[k * 3 + 1] = fields(x, z) * smooth(13, 17, G.D[k]); }

  // Hamlet: its houses claim their ground before the land is laid.
  const TP = [], TL = [], signs = [], used = []; let seed = 1;
  const putHouse = (s, sd, back, o) => {
    const h = house(seed, bare ? { wall: ['#efe9dc', '#e6dcc8', '#f3efe6'][seed % 3], flat: true, shop: false, ...o } : o); seed++; const q = onRoad(s, sd * (ROAD / 2 + 3.6 + h.d / 2 + back)); let lo = 1e9; for (const a of [-1, 1]) for (const b of [-1, 1]) lo = Math.min(lo, G.h(q.p.x + a * 3, q.p.z + b * 3)); const y = Math.max(lo + 0.55, back > 3 ? lo : onRoad(s).p.y - 0.35), m = new THREE.Matrix4().makeRotationY(Math.atan2(q.r.x, q.r.z) + (sd > 0 ? Math.PI : 0)).setPosition(q.p.x, y, q.p.z);
    TP.push([h.paint, undefined, m], [new THREE.BoxGeometry(h.w + 0.6, 6, h.d + 0.6), '#6f685c', m.clone().multiply(at(0, -3.2, 0))]); if (bare) { const f = (h.d + 0.3) / 2, y1 = roofAt(h.paint) - 0.05; for (const e of [1, -1]) TP.push([new THREE.BoxGeometry(h.w + 0.44, 0.42, 0.62), '#4d3624', m.clone().multiply(at(0, y1, e * (f - 0.16)))], [new THREE.BoxGeometry(0.62, 0.42, h.d + 0.1), '#573d28', m.clone().multiply(at(e * (h.w / 2 - 0.1), y1, 0))]); for (let i = 0; i < 4; i++) TP.push([new THREE.CylinderGeometry(0.34, 0.42, 0.9, 7), '#b59a4a', m.clone().multiply(at(-h.w * 0.3 + i * 0.72, y1 + 0.35, -f + 0.8, 0, i, 0.1))]); } if (h.lit) TL.push([h.lit, '#fff', m]); for (const g of h.signs) signs.push([g, m]);
    used.push([q.p.x, q.p.z, 7.5]); for (let a = -5; a <= 5; a++) for (let b = -5; b <= 5; b++) { const k = cellAt(q.p.x + a, q.p.z + b); if (k >= 0) { grows[k] = 0; kind[k * 3] = Math.max(kind[k * 3], 0.8); } }
  };
  for (let s = 14; s < 172; s += 15.8) { if (Math.abs(s - 118) < 7) continue; putHouse(s, -1, R() * 0.9, {}); } for (const s of [27, 84, 150]) putHouse(s, 1, 0.6 + R() * 0.6, {}); for (let i = 0; i < 8; i++) putHouse(10 + i * 21 + R() * 6, -1, 14 + R() * 16, { shop: false });

  const land = landMaterial(tex, L, { wet: M.wet, snow: M.snow, shade: M.shade, dry: bare, fine }); layLand(scene, G, land, kind, { size, res, rim: bare ? 150 : 84 });
  await step(0.5);

  // Houses, gate, poles, boards and rails.
  const worn = (o = {}, W = M) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, envMapIntensity: 0.6, ...o }); weather(m, tex, W); return m; };
  const F = [], place = (parts, q, ry = 0) => { const m = new THREE.Matrix4().makeRotationY(Math.atan2(q.t.x, q.t.z) + ry).setPosition(q.p); for (const [g, c, mm] of parts) F.push([g, c, mm ? m.clone().multiply(mm) : m]); };
  { const hm = worn(); for (const g of bits(TP)) { const m = new THREE.Mesh(g, hm); m.castShadow = m.receiveShadow = true; scene.add(m); } for (const [g, m] of signs) { const k = new THREE.Mesh(new THREE.PlaneGeometry(g.w, g.w * 0.1875), new THREE.MeshStandardMaterial({ map: signTex(...g.t), roughness: 0.6 })); k.matrixAutoUpdate = false; k.matrix.copy(m.clone().multiply(at(0, g.y, g.z))); k.castShadow = true; scene.add(k); }
    scene.add(new THREE.Mesh(join(TL), M.lights ? new THREE.MeshStandardMaterial({ color: '#3a2a16', emissive: '#ffb45c', emissiveIntensity: moodName === 'dusk' ? 1.05 : 0.9 }) : new THREE.MeshStandardMaterial({ color: '#1a2428', roughness: 0.08, metalness: 0.3, envMapIntensity: 1.3 }))); }
  const st = onRoad(START), gt = gate(ROAD + (bare ? 6.2 : 3.4), bare ? 'Quickie High Pass' : 'Quickie Hill Race'); gt.position.copy(st.p); gt.rotation.y = Math.atan2(st.t.x, st.t.z); gt.traverse((o) => { if (o.isMesh && o.material.vertexColors) weather(o.material, tex, M); }); if (bare) gt.children.at(-1).scale.x = 0.72; scene.add(gt);
  startLine(scene, G);
  if (!bare) { const BP = []; for (const s of [24, 40, 76, 92, 128, 146]) { const a = onRoad(s, -(ROAD / 2 + 3.1)).p.add(new V(0, 6.6 + R(), 0)), b = onRoad(s + 5 * (R() - 0.3), ROAD / 2 + 3.2).p.add(new V(0, 6.4 + R(), 0)); BP.push(...bunting(a, b)); place([[new THREE.CylinderGeometry(0.06, 0.09, 7.2, 8), '#7a5a3a', at(0, 3.3, 0)]], onRoad(s + 1, ROAD / 2 + 3.2)); } const m = new THREE.Mesh(join(BP), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })); m.castShadow = true; scene.add(m); }
  // Marker boards on the outside of the sharp bends, on timber posts.
  { const chev = texture(canvas(256, 256, (g) => { const q = rng(4); g.fillStyle = '#c4201a'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#f6efe0'; g.lineWidth = 50; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(84, 20); g.lineTo(178, 128); g.lineTo(84, 236); g.stroke(); for (let i = 0; i < 240; i++) { const y = 256 - q() ** 2 * 190; g.fillStyle = `rgba(${96 + q() * 30},${70 + q() * 20},${44 + q() * 16},${0.16 + q() * 0.4})`; g.beginPath(); g.ellipse(q() * 256, y, 1 + q() * 6, 1 + q() * 5, 0, 0, 7); g.fill(); } }), false), cm = new THREE.MeshStandardMaterial({ map: chev, roughness: 0.62, side: THREE.DoubleSide }), plate = new THREE.BoxGeometry(1.15, 1.15, 0.05);
    for (let i = 0; i < N; i += 4) { const t = S[i].turn, s = i / N * LENGTH; if (Math.abs(t) <= 0.42 || inTown(s)) continue; const sd = t > 0 ? -1 : 1, q = onRoad(s, sd * (ROAD / 2 + (bare ? 3.2 : 1.5))), m = new THREE.Mesh(plate, cm); if (bare) q.p.y = Math.max(q.p.y - 0.3, G.h(q.p.x, q.p.z)); m.position.copy(q.p).add(new V(0, 1.62, 0)); m.rotation.y = Math.atan2(-q.t.x, -q.t.z) + sd * -0.35; if (sd > 0) m.scale.x = -1; m.castShadow = true; scene.add(m); const ry = sd * -0.35 + Math.PI; for (const x of [-0.4, 0.4]) place([[new THREE.CylinderGeometry(0.05, 0.06, 2.7, 7), '#6d4d30', at(x, 0.7, -0.08)]], q, ry); } }
  // Poles and wires, uphill side.
  { let last = null; for (let s = 10; s < LENGTH; s += 41) { const sd = inTown(s) ? 1 : (drop(s, 1) > drop(s, -1) ? 1 : -1), q = onRoad(s, sd * (ROAD / 2 + 4.4)); const road = q.p.y; q.p.y = G.h(q.p.x, q.p.z); if (bare && (Math.abs(q.p.y - road) > 1.6 || (SPAN && s > SPAN[0] - 6 && s < SPAN[1] + 6))) { last = null; continue; } place([[new THREE.CylinderGeometry(0.08, 0.13, 8.4, 7), '#5f4630', at(0, 3.9, 0)], [new THREE.BoxGeometry(1.7, 0.1, 0.1), '#54402c', at(0, 7.6, 0)], ...[-0.75, 0, 0.75].map((x) => [new THREE.CylinderGeometry(0.05, 0.07, 0.2, 6), '#d9d6cc', at(x, 7.75, 0)])], q); const ends = [-0.75, 0, 0.75].map((x) => q.p.clone().addScaledVector(q.r, x).add(new V(0, 7.85, 0))); if (last && last.sd === sd) ends.forEach((e, i) => { const a = last.ends[i], pts = [0, 0.25, 0.5, 0.75, 1].map((t) => a.clone().lerp(e, t).add(new V(0, -4 * 0.8 * t * (1 - t), 0))); F.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.016, 3), '#1b1b1d']); }); last = { sd, ends }; } }
  { const fm = worn({ roughness: 0.9 }); for (const g of bits(F)) { const f = new THREE.Mesh(g, fm); f.castShadow = f.receiveShadow = true; scene.add(f); } }

  const K = makePlants(gl, sunDir, { snow: M.snow, crag: L.tR, cragN: L.tRn }), cells = [], lists = {}, add = (k, o) => (lists[k] ||= []).push(o);
  { // Log rails above a drop; a low dry-stone wall by the houses.
    const logs = [], w = '#8a6a48', log = (r, l, m, sg = 7) => [new THREE.CylinderGeometry(r, r * 1.08, l, sg, 1), w, m], full = join([log(0.085, 1.15, at(0, 0.42, 0)), log(0.06, 2.02, at(-0.1, 0.80, 0, Math.PI / 2)), log(0.055, 2.02, at(-0.1, 0.42, 0, Math.PI / 2))]), lite = join([[new THREE.CylinderGeometry(0.08, 0.08, 1.1, 4, 1, true), w, at(0, 0.42, 0)], [new THREE.CylinderGeometry(0.06, 0.06, 2.02, 4, 1, true), w, at(-0.1, 0.80, 0, Math.PI / 2)], [new THREE.CylinderGeometry(0.055, 0.055, 2.02, 4, 1, true), w, at(-0.1, 0.42, 0, Math.PI / 2)]]), lm = worn({ roughness: 0.92 });
    for (const [s, sd] of walls) { const q = onRoad(s, sd * (ROAD / 2 + 0.72)), ry = Math.atan2(q.t.x, q.t.z); q.p.y = skin(G, s, sd * (ROAD / 2 + 0.72)).p.y;
      if (inTown(s)) for (let k = 0; k < 7; k++) { const row = k > 3 ? 1 : 0, a = (k - (row ? 5 : 1.5)) * 0.5 + (R() - 0.5) * 0.08; add(`rock${k % 3}`, { x: q.p.x + q.t.x * a, y: q.p.y + 0.12 + row * 0.30, z: q.p.z + q.t.z * a, ry: ry + (R() - 0.5) * 0.5, sx: 0.24 + R() * 0.05, sy: 0.26 + R() * 0.05, sz: 0.30 + R() * 0.05, tone: 0.8 + R() * 0.3 }); }
      else if (bare) logs.push(parapet(s, sd, G)); else logs.push({ x: q.p.x, y: q.p.y, z: q.p.z, ry: ry + (sd > 0 ? Math.PI : 0), rx: -Math.asin(q.t.y) * (sd > 0 ? -1 : 1), s: 1, tone: 0.82 + R() * 0.3 }); }
    cells.push(...scatter(scene, bare ? [[[join([[new THREE.BoxGeometry(0.42, 0.72, 1.62), '#e2dccb']]), lm]]] : [[[full, lm]], [[lite, lm]]], logs, { cell: 70, reach: bare ? [260] : [55, 260] })); }
  if (!bare) { // Stakes and tape where a bend has no rail.
    const posts = [], tapes = new Map(), tm = new THREE.MeshStandardMaterial({ map: texture(canvas(128, 16, (g) => { g.fillStyle = '#f4efe2'; g.fillRect(0, 0, 128, 16); g.fillStyle = '#c4141c'; g.fillRect(0, 0, 64, 16); })), side: THREE.DoubleSide, roughness: 0.6 }), railed = new Set(walls.map(([s, sd]) => `${Math.round(s / 2)}${sd > 0 ? 'r' : 'l'}`)); let was = {};
    for (let i = 0; i < N; i += 2) { const s = i / N * LENGTH, t = S[i].turn; for (const sd of [1, -1]) { const ok = Math.sign(-t) === sd && Math.abs(t) > 0.10 && !inTown(s) && ![0, 1, 2, -1, -2].some((d) => railed.has(`${Math.round(s / 2) + d}${sd > 0 ? 'r' : 'l'}`)); if (!ok) { was[sd] = null; continue; }
      const q = skin(G, s, sd * 6.15), y = q.p.y; posts.push({ x: q.p.x, y: y + 0.42, z: q.p.z, ry: R() * 6, rx: (R() - 0.5) * 0.12, rz: (R() - 0.5) * 0.12, s: 1, tone: 0.8 + R() * 0.3 }); const top = new V(q.p.x, y + 0.9, q.p.z);
      if (was[sd]) { const g = new THREE.BufferGeometry(), P = [], U = [], I = [], a = was[sd]; for (let k = 0; k <= 6; k++) { const u = k / 6, v = a.clone().lerp(top, u); v.y -= Math.sin(u * Math.PI) * 0.1; P.push(v.x, v.y, v.z, v.x, v.y - 0.075, v.z); U.push(u * 7, 1, u * 7, 0); if (k < 6) I.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); const c = `${Math.floor(top.x / 90)},${Math.floor(top.z / 90)}`; (tapes.get(c) || tapes.set(c, []).get(c)).push([g, '#fff']); }
      was[sd] = top; } }
    cells.push(...scatter(scene, [[[new THREE.CylinderGeometry(0.035, 0.045, 1.2, 6), new THREE.MeshStandardMaterial({ color: '#8a6440', roughness: 0.9 })]]], posts, { cell: 90, reach: [170] })); for (const l of tapes.values()) { const m = new THREE.Mesh(join(l), tm); m.castShadow = true; scene.add(m); } }
  if (M.lights) lamps(scene, moodName);
  await step(0.62);

  if (bare) dressPass({ scene, G, M, tex, glow, worn, bits, add, scatter, cells, used, R });
  // Trees and undergrowth.
  const free = (x, z, r) => used.every(([a, b, c]) => (a - x) ** 2 + (b - z) ** 2 > (c + r) ** 2), lim = size / 2 - 4, grid = new Map(), roomy = (x, z, d) => { const i = Math.floor(x / 5), j = Math.floor(z / 5); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [X, Z, D] of grid.get(`${i + a},${j + b}`) || []) if ((X - x) ** 2 + (Z - z) ** 2 < (d + D) ** 2) return false; const k = `${i},${j}`; (grid.get(k) || grid.set(k, []).get(k)).push([x, z, d]); return true; };
  const pineAt = (x, z, y, h) => add(`pine${R() < 0.5 ? 0 : 1}`, { x, y: y - 0.2, z, ry: R() * 6.3, sx: h * (0.9 + R() * 0.25), sy: h, sz: h * (0.9 + R() * 0.25), tone: 0.78 + R() * 0.3, tint: R() < 0.3 ? '#d8e2a8' : null });
  for (let i = 0; i < 15000; i++) {
    const x = (R() * 2 - 1) * lim, z = (R() * 2 - 1) * lim, d = G.d(x, z), h = G.h(x, z); if (d < 9.4 || h < LAKE + 1 || !free(x, z, 1.5)) continue; const sl = steep(x, z), w = woods(x, z), q = R(); if (sl > (bare ? 0.8 : 1.5)) continue;
    if (bare) { if (q < 0.10) { const b = R() ** 4, r = 0.3 + b * 3.4; if (d > 9.4 + r) add(`rock${i % 3}`, { x, y: h + r * 0.05, z, ry: R() * 6.3, rx: (R() - 0.5) * 0.5, sx: r * (0.9 + R() * 0.5), sy: r * (0.8 + R() * 0.4), sz: r * (0.8 + R() * 0.5), tone: 1.0 + R() * 0.4, tint: '#e8b98c' }); } else if (q < 0.125 && h < 26 && d < 80 && roomy(x, z, 2)) add('gold', { x, y: h - 0.1, z, ry: R() * 6, sx: 3 + R(), sy: 7 + R() * 4, sz: 3 + R(), tone: 1 + R() * 0.3 }); else if (q > 0.95 && h < 60) add('bush', { x, y: h - 0.12, z, ry: R() * 6, s: 0.5 + R() * 0.6, tone: 1.0, tint: '#b99a5a' }); continue; }
    if (w > 0.35 && q < 0.30 * w + 0.03) { if (roomy(x, z, d < 60 ? 1.7 : 2.3)) pineAt(x, z, h, 9 + R() * 12); }
    else if (q < 0.026 && roomy(x, z, 3)) { const k = R(); if (k < 0.5) pineAt(x, z, h, 11 + R() * 10); else add(k < 0.72 ? 'broad' : k < 0.86 ? 'gold' : 'rose', { x, y: h - 0.1, z, ry: R() * 6.3, s: 5 + R() * 4, tone: 0.85 + R() * 0.3 }); }
    else if (q > 0.93 && d < 130) add(R() < 0.3 ? 'roseBush' : 'bush', { x, y: h - 0.08, z, ry: R() * 6.3, s: 0.9 + R() * 1.1, tone: 0.85 + R() * 0.3 });
    else if (q > 0.905) { const b = R() ** 5, r = 0.18 + b * 1.7; add(`rock${i % 3}`, { x, y: h + r * 0.1, z, ry: R() * 6.3, rx: (R() - 0.5) * 0.5, sx: r * (0.9 + R() * 0.5), sy: r, sz: r * (0.8 + R() * 0.5), tone: 0.8 + R() * 0.3 }); }
  }
  // By the road, where it is seen from close: single pines, trees in flower, bushes, stones that have rolled down.
  for (let s = 0; s < LENGTH; s += 2.6) for (const sd of [1, -1]) {
    if (hamlet(s)) continue; const k = bare ? R() * 0.9 + (R() < 0.6 ? 0.1 : 0) : R(), PINE = !bare, x = ROAD / 2 + 2.3 + R() ** 1.5 * 9, q = onRoad(s + R() * 2, sd * x).p, d = G.d(q.x, q.z), h = G.h(q.x, q.z); if (d < (bare ? 8.4 : 6.6) || h < LAKE + 1) continue; const w = woods(q.x, q.z);
    if (PINE && k < 0.07 + w * 0.20) { if (d > 8.6 && roomy(q.x, q.z, 1.6)) pineAt(q.x, q.z, h, 8 + R() * 11); } else if (k < (bare ? 0.5 : 0.33)) add(`rock${Math.floor(R() * 3)}`, { x: q.x, y: h, z: q.z, ry: R() * 6, rx: (R() - 0.5) * 0.6, sx: 0.16 + R() ** 3 * 0.8, sy: 0.14 + R() ** 3 * 0.6, sz: 0.16 + R() ** 3 * 0.7, tone: 0.85 + R() * 0.25 });
    else if (bare) continue; else if (k < 0.48 && d > 7.6) add(R() < 0.36 ? 'roseBush' : 'bush', { x: q.x, y: h - 0.06, z: q.z, ry: R() * 6, s: 0.7 + R() * 0.8, tone: 0.85 + R() * 0.3 }); else if (k < 0.52 && d > 9 && roomy(q.x, q.z, 2.6)) add(R() < 0.7 ? 'rose' : 'gold', { x: q.x, y: h - 0.1, z: q.z, ry: R() * 6, s: 4.2 + R() * 2.6, tone: 0.9 + R() * 0.25 });
  }
  for (const [s, x, k, z] of [[118, -10.5, 'rose', 5.5], [46, 10.5, 'broad', 7], [66, 11, 'pine', 14], [108, 11, 'pine', 17], [134, 10.5, 'rose', 5], [166, 10, 'pine', 15], [118, -14.5, 'pine', 18], [60, 14, 'pine', 19]]) { const q = onRoad(s, x).p, h = G.h(q.x, q.z); if (bare) { if (k !== 'pine' || Math.abs(x) > 13) add('gold', { x: q.x, y: h - 0.1, z: q.z, ry: s, sx: z * 0.4, sy: z * 0.8, sz: z * 0.4 }); } else if (k === 'pine') pineAt(q.x, q.z, h, z); else add(k, { x: q.x, y: h - 0.1, z: q.z, ry: s, s: z }); }
  if (!M.snow) for (let s = 0; s < LENGTH; s += 0.55) { const l = (R() - 0.5) * 11, rut = Math.min(Math.abs(Math.abs(l + 0.6) - 0.8), Math.abs(Math.abs(l - 1.7) - 0.75)); if (rut < 0.3 && R() < 0.8) continue; const q = skin(G, s, l).p, r = 0.018 + R() ** 4 * 0.06; add('pebble', { x: q.x, y: q.y + r * 0.3, z: q.z, ry: R() * 6, rx: R() * 6, sx: r, sy: r, sz: r * 1.2, tone: 0.9 + R() * 0.4 }); }
  // Woods beyond the square stand as flat copies.
  const beyond = []; for (let i = 0; i < (bare ? 0 : 9000) && beyond.length < 1500; i++) { const a = R() * 6.283, r = 380 + R() ** 1.4 * 560, x = Math.sin(a) * r, z = Math.cos(a) * r; if (Math.max(Math.abs(x), Math.abs(z)) < lim + 6) continue; const h = outer(x, z); if (h < LAKE + 2 || fbm(x * 0.012 + 8, z * 0.012 + 2, 3) < 0.44) continue; const t = 12 + R() * 11; beyond.push({ x, y: h - 0.8, z, ry: R() * 6.3, sx: t * 1.2, sy: t, sz: t * 1.2, tone: 0.75 + R() * 0.25 }); }
  await step(0.8);
  const REACH = { pine0: [34, 135, 1e4], pine1: [34, 135, 1e4], rose: [38, 110, 1e4], broad: [38, 110, 1e4], gold: [38, 110, 1e4], bush: [36, 170], roseBush: [36, 170], rock0: [30, 230], rock1: [30, 230], rock2: [30, 230], pebble: [34] };
  for (const k in lists) cells.push(...scatter(scene, K.kinds[k], lists[k], { shadow: k !== 'pebble', cell: k === 'pebble' ? 30 : 55, reach: REACH[k] }));
  scatter(scene, [K.kinds.pine0[2]], beyond, { shadow: false, cell: 420 });

  // Grass and flowers that travel with the camera.
  const map = groundMap(G, grows, { size, res }), carpets = [];
  if (!bare) carpets.push(carpet(map, tex, grassTuft(3, 8), 9000, { reach: 44, near: 5.4, mat: new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), body: `
    float big = n2.r; size = (.72 + .75*n1.g)*(1. + away*.028)*mix(.5, 1., smoothstep(5.2, 8.5, gh.y)); vH = transformed.y*2.2;
    vG = mix(vec3(.050,.078,.016), vec3(.115,.150,.034), fract(seat.w*7.3))*meadow(big, n1.r); vG = mix(vG, vec3(.33,.27,.10), smoothstep(.55,.80,big + (fract(seat.w*13.)-.5)*.3)*.75); vG *= mix(.34, 1.35, clamp(vH,0.,1.)); ${M.shade ? 'vG *= cloudy(at0);' : ''} ${M.wet ? 'vG *= .8;' : ''} ${M.snow ? 'vG = mix(vG*.8, vec3(.75,.80,.88), smoothstep(.25,.8,vH + n1.g*.5 - .2)); size *= .62;' : ''}` }));
  // Further out, fewer and bigger, so that the hillsides stay rough.
  if (!bare) carpets.push(carpet(map, tex, grassTuft(8, 6, 1.5), 6500, { reach: 128, near: 7, mat: new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), body: `
    float big = n2.r; keep *= smoothstep(20., 34., away); size = (1.5 + 1.2*n1.g)*(1. + away*.006); vH = transformed.y*1.9;
    vG = mix(vec3(.060,.092,.019), vec3(.115,.150,.034), fract(seat.w*7.3))*meadow(big, n1.r); vG = mix(vG, vec3(.33,.27,.10), smoothstep(.55,.80,big + (fract(seat.w*13.)-.5)*.3)*.75); vG *= mix(.62, 1.25, clamp(vH,0.,1.)); ${M.shade ? 'vG *= cloudy(at0);' : ''} ${M.wet ? 'vG *= .8;' : ''} ${M.snow ? 'vG = mix(vG*.8, vec3(.75,.80,.88), smoothstep(.2,.7,vH + n1.g*.5 - .1)); size *= .55;' : ''}` }));
  if (!M.snow && !bare) carpets.push(carpet(map, tex, flower(), 1500, { reach: 30, near: 6, wind: 0.8, mat: new THREE.MeshLambertMaterial({ map: petals(), alphaTest: 0.5, side: THREE.DoubleSide }), body: `
    float drift = textureLod(nt, at0*.031 + .4, 0.).b; keep *= smoothstep(.52,.60,drift); size = .8 + .7*fract(seat.w*5.7); float pick = fract(textureLod(nt, at0*.012 + .7, 0.).g*3.1 + fract(seat.w*11.)*.25);
    vG = pick < .35 ? vec3(.92,.86,.76) : pick < .6 ? vec3(.90,.52,.03) : pick < .82 ? vec3(.30,.13,.62) : vec3(.80,.12,.20); vG *= ${M.wet ? '.7' : '1.'}; vH = 1.;` }));
  if (carpets.length) scene.add(...carpets);

  // The lake.
  { const g = new THREE.PlaneGeometry(2700, bare ? 3000 : 2500); g.rotateX(-Math.PI / 2); const m = new THREE.MeshStandardMaterial({ color: M.water, roughness: bare ? 0.12 : 0.06, metalness: 0.1, envMapIntensity: bare ? 0.62 : 1.15 }); m.onBeforeCompile = (s) => { s.uniforms.nt = { value: tex }; s.uniforms.uT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D nt; uniform float uT;').replace('#include <normal_fragment_maps>', 'vec2 wv = (texture2D(nt,vW.xz*.06+uT*.01).rg-.5) + (texture2D(nt,vW.zx*.17-uT*.014).gb-.5)*.7; normal = normalize((viewMatrix*vec4(wv.x*.15,1.,wv.y*.15,0.)).xyz);'); }; const w = new THREE.Mesh(g, m); w.position.set(0, LAKE, bare ? 1120 : 1250 + 150); w.receiveShadow = true; scene.add(w); }
  { // Mist lying in the low places.
    const soft = texture(canvas(256, 128, (g) => { const q = rng(6); for (let i = 0; i < 46; i++) { const x = 40 + q() * 176, y = 44 + q() * 40, r = 14 + q() * 30, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 128); } }), false), mm = new THREE.SpriteMaterial({ map: soft, color: C(M.haze).lerp(C(M.sunHaze), 0.4), transparent: true, opacity: M.wet ? 0.6 : M.snow ? 0.4 : 0.22, depthWrite: false, fog: false }); for (let i = 0; i < (M.wet ? 26 : 12); i++) { const a = R() * 6.3, d = 150 + R() * 330, x = Math.cos(a) * d, z = Math.sin(a) * d - 40; if (G.d(clamp(x, -370, 370), clamp(z, -370, 370)) < 50) continue; const s = new THREE.Sprite(mm), k = 90 + R() * 130; s.position.set(x, (Math.abs(x) < 380 && Math.abs(z) < 380 ? G.h(x, z) : 20) + 8 + R() * 14, z); s.scale.set(k, k * 0.24, 1); scene.add(s); }
    // In the rains the cloud comes down over the pass.
    if (bare && M.wet) for (let i = 0, low = new THREE.SpriteMaterial({ map: soft, color: C('#747f85'), transparent: true, opacity: 1, depthWrite: false, fog: false }); i < 20; i++) { const a = i * 2.4, d = 210 + (i % 5) * 38, s = new THREE.Sprite(low), k = 170 + R() * 130; s.position.set(Math.cos(a) * d, 96 + R() * 58, Math.sin(a) * d - 60); s.scale.set(k, k * 0.27, 1); scene.add(s); } }
  await step(0.94);

  const focus = aim(sun, sunDir);
  /** The ground a wheel stands on, road or bank. */
  const deck = (d, x) => skin(G, START + d, x);
  const edge = (d) => edges[Math.floor((((START + d) / LENGTH) % 1 + 1) % 1 * N) % N];
    return { scene, sun, mood: M, name: moodName, G, focus, deck, edge, edges, map, tex, fine, carpets, sunDir, free: () => ring.free(), copies: (x, z, far) => chooseCopies(cells, x, z, far) };
}

/** Built things joined in squares, so that the ones out of view cost nothing. */
export const bits = (parts, k0 = 70) => { const groups = new Map(), v = new V(); for (const p of parts) { p[0].computeBoundingBox(); p[0].boundingBox.getCenter(v); if (p[2]) v.applyMatrix4(p[2]); const k = `${Math.floor(v.x / k0)},${Math.floor(v.z / k0)}`; (groups.get(k) || groups.set(k, []).get(k)).push(p); } return [...groups.values()].map(join); };
/** The start line, sprayed over the road. */
export function startLine(scene, G) {
  const lt = texture(canvas(768, 128, (c) => { const q = rng(5); for (let y = 0; y < 2; y++) for (let x = 0; x < 12; x++) { c.fillStyle = (x + y) % 2 ? '#efece2' : '#1d1e20'; c.fillRect(x * 64, y * 64, 64, 64); } c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(0,0,0,${q() * 0.7})`; c.beginPath(); c.arc(q() * 768, q() * 128, q() * 4, 0, 7); c.fill(); } }), false), g = new THREE.PlaneGeometry(ROAD - 0.7, 1.6, 12, 2), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const q = skin(G, START + P.getY(i), -P.getX(i)); P.setXYZ(i, q.p.x, q.p.y + 0.02, q.p.z); } g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ roughness: 0.9, map: lt, transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 })); m.receiveShadow = true; scene.add(m);
}
/** Aim the one shadow map at the ground around p. Snapped to whole texels, so it doesn't crawl. */
export function aim(sun, sunDir) {
  const right = new V().crossVectors(sunDir, new V(0, 1, 0)).normalize(), upv = new V().crossVectors(right, sunDir).normalize(), f = new V();
  return (p, r) => { const t = 2 * r / sun.shadow.mapSize.x, snap = (a) => Math.round(p.dot(a) / t) * t; f.copy(right).multiplyScalar(snap(right)).addScaledVector(upv, snap(upv)).addScaledVector(sunDir, p.dot(sunDir)); sun.target.position.copy(f); sun.position.copy(f).addScaledVector(sunDir, 260); const c = sun.shadow.camera; if (c.right !== r) { c.left = c.bottom = -r; c.right = c.top = r; c.near = 20; c.far = 520; c.updateProjectionMatrix(); } };
}
/** Rain streaks, damp feet and faded paint for anything built. */
export function weather(m, tex, M) {
  m.onBeforeCompile = (s) => { s.uniforms.nt = { value: tex }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vOut;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      vAt = (instanceMatrix*vec4(position,1.)).xyz; vOut = mat3(instanceMatrix)*normal;
      #else
      vAt = position; vOut = normal;
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vOut; uniform sampler2D nt; float grime;').replace('#include <color_fragment>', `#include <color_fragment>
      vec2 fa = abs(vOut.y) > .7 ? vAt.xz : vec2(vAt.x+vAt.z, vAt.y); vec4 ga = texture2D(nt, fa*.16), gb = texture2D(nt, vec2(fa.x*1.1, fa.y*.09)), gc = texture2D(nt, fa*1.3); grime = ga.r*.45 + gb.g*.35 + gc.b*.2;
      diffuseColor.rgb *= mix(vec3(.50,.45,.38), vec3(1.1), smoothstep(.22,.62,grime)); diffuseColor.rgb *= .84 + .32*gc.a;
      ${M.snow ? 'float lieB = smoothstep(.35,.7, normalize(vOut).y + (ga.g-.5)*.3); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80,.85,.93), lieB);' : ''}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = ${M.wet ? 'roughness*(.45 + .3*gc.r)' : 'clamp(roughness + (gc.r-.5)*.25, .1, 1.)'};`).replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix*vec4((gc.r-.5)*.34, (gc.g-.5)*.34, (gc.b-.5)*.34, 0.)).xyz);'); };
  m.customProgramCacheKey = () => `worn${M.snow}${M.wet}`;
}
const flower = () => { const P = [], U = [], I = [], q = rng(12); for (let i = 0; i < 4; i++) { const a = i * 1.7 + q(), R = 0.05 + q() * 0.22, x = Math.cos(a) * R, z = Math.sin(a) * R, y = 0.26 + q() * 0.16, s = 0.035 + q() * 0.02, k = P.length / 3, lx = Math.cos(a) * 0.5, lz = Math.sin(a) * 0.5; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x + u * s, y - (u * lx + v * lz) * s, z + v * s); U.push((u + 1) / 2, (v + 1) / 2); } I.push(k, k + 2, k + 1, k, k + 3, k + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g; };
const petals = () => texture(canvas(64, 64, (g) => { g.translate(32, 32); for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(16, 0, 15, 8, 0, 0, 7); g.fill(); } g.fillStyle = '#e0b050'; g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fill(); }), false);

/** Strings of bulbs over the street, and their warm light on it. */
export function lamps(scene, moodName, spots = [20, 34, 48, 68, 84, 100, 118, 136]) {
  const bulbs = []; for (const s of spots) { const a = onRoad(s, -(ROAD / 2 + 3)).p.add(new V(0, 5.4, 0)), b = onRoad(s, ROAD / 2 + 3.2).p.add(new V(0, 5.4, 0)); for (let i = 0; i <= 14; i++) { const t = i / 14, p = a.clone().lerp(b, t); p.y -= 4 * 0.8 * t * (1 - t); bulbs.push([new THREE.SphereGeometry(0.075, 8, 6), '#fff', at(p.x, p.y, p.z)]); } } scene.add(new THREE.Mesh(join(bulbs), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3, 1.3) })));
  const at0 = [], v = new V(); for (const [, , m] of bulbs) { v.setFromMatrixPosition(m); at0.push(v.x, v.y, v.z); } const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(at0, 3)); scene.add(glow(hg, '#ffb45c', 1.1, moodName === 'dusk' ? 0.5 : 0.3));
  const pool = new THREE.MeshBasicMaterial({ map: softDisc(), color: new THREE.Color('#ff9a45').multiplyScalar(moodName === 'dusk' ? 0.10 : 0.07), transparent: true, fog: false, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), pg = new THREE.PlaneGeometry(17, 15);
  for (const q of spots) { const m = new THREE.Mesh(pg, pool); m.matrixAutoUpdate = false; m.matrix.copy(onRoad(q, 0, 0.2).m).multiply(at(0, 0, 0, -Math.PI / 2)); scene.add(m); }
}
export const softDisc = () => texture(canvas(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, '#fff'); r.addColorStop(0.45, '#777'); r.addColorStop(1, '#000'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }), false);
export function glow(geometry, colour, size, strength) {
  return new THREE.Points(geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: C(colour).multiplyScalar(strength) }, k: { value: size } },
    vertexShader: 'uniform float k; void main(){ vec4 p = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * p; gl_PointSize = min(k * projectionMatrix[1][1] * 420. / max(-p.z,.5), 220.); gl_Position.z -= .002; }',
    fragmentShader: 'uniform vec3 c; void main(){ float d = 1. - min(length(gl_PointCoord - .5) * 2., 1.); gl_FragColor = vec4(c * d * d * d, 1.); }' }));
}
