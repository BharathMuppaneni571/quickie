// What stands along the high pass: chortens, prayer flags in the wind, rock walls, an iron bridge by a waterfall, a tea tent, yaks, and a road cut through old snow.

import { THREE, rng, clamp, lerp, smooth, fbm, noise, join, at, canvas, texture } from './geo.js';
import { S, N, LENGTH, ROAD, SPAN, STREAM, BANKS, CRAG, onRoad } from './track.js';
import { time } from './ground.js';
import { rockMaterial } from './rock.js';
import { cragSkin, gompa } from './crag.js';
import { stone } from './plants.js';
const V = THREE.Vector3, box = (w, h, d) => new THREE.BoxGeometry(w, h, d), tube = (r0, r1, h, n = 7) => new THREE.CylinderGeometry(r0, r1, h, n);

/** What the light does up here, where it differs from the pine hills. */
export const HIGH = {
  morning: { top: '#1b56a6', mid: '#6fa9dc', low: '#cfe2ee', haze: '#6b8499', sunHaze: '#a89c84', fog: 0.00034, farAir: 0.00006, valley: 0.5, cloud: 0.72, sunI: 5.2, sunC: '#ffe6c2', sun: [-30, 34], snowLine: 330, water: '#0c8088' },
  monsoon: { sun: [-40, 46], sunI: 1.5, top: '#61737d', mid: '#8b999d', low: '#aab6b8', haze: '#3b444a', sunHaze: '#444c4f', fog: 0.0014, farAir: 0.00052, valley: 1.5, cloud: 1.62, cloudC: '#9aa6aa', cloudS: '#66747c', snowLine: 420, water: '#3f7f7c' },
  // The sun has left the valley and is only on the peaks.
  dusk: { sun: [-52, 11], sunI: 1.0, sunC: '#ff9a78', peakI: 5.2, peakC: '#ff7a44', top: '#22386a', mid: '#6f6c92', low: '#e59a86', haze: '#34334c', sunHaze: '#7a4a48', fog: 0.00062, farAir: 0.00007, valley: 1.1, sky: 1.15, cloudC: '#ff9f80', cloudS: '#4c4a6c', snowLine: 300, water: '#2f5a78' },
  snow: { sun: [-32, 27], sunI: 3.4, haze: '#66737f', sunHaze: '#8a857b', low: '#d3dce3', fog: 0.00088, farAir: 0.00012, snowLine: 60, water: '#2f7480' },
};

/* Prayer flags. Each hangs from its string and flies on the wind, worked out by the graphics chip. */
const FLAG = ['#2a5cb4', '#f3efe4', '#c4262a', '#26844a', '#efb51e'];
/** Collects cloth: position, normal, colour, and `fly`: which way the wind takes it, how freely it moves, and when. */
function clothes() {
  const cells = new Map(), into = (p) => { const k = `${Math.floor(p.x / 90)},${Math.floor(p.z / 90)}`; return cells.get(k) || cells.set(k, { P: [], N: [], C: [], F: [], I: [] }).get(k); }, c = new THREE.Color();
  const quad = (Q, o, u, w, h, colour, out, beat, rows = 2) => { const n0 = Q.P.length / 3; for (let j = 0; j <= rows; j++) for (const e of [-1, 1]) { const v = j / rows; Q.P.push(o.x + u.x * w * e / 2, o.y + u.y * w * e / 2 - v * h, o.z + u.z * w * e / 2); Q.N.push(out.x, 0.25, out.z); Q.C.push(colour.r, colour.g, colour.b); Q.F.push(out.x * h, out.z * h, v, beat + e * 0.35); } for (let j = 0; j < rows; j++) { const a = n0 + j * 2; Q.I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } };
  return {
    /** A string of flags from a to b. */
    string(a, b, sag = 1.1, size = 0.38, seed = 1) {
      const r = rng(seed * 7 + 3), Q = into(a), n = Math.max(4, Math.round(a.distanceTo(b) / (size * 1.16))), pt = (t) => a.clone().lerp(b, t).add(new V(0, -4 * sag * t * (1 - t), 0)), d = b.clone().sub(a), out = new V(d.z, 0, -d.x).normalize(); if (out.x + out.z * 0.3 < 0) out.negate();
      for (let i = 0; i < n; i++) { const p = pt((i + 0.5) / n), u = pt((i + 1) / n).sub(pt(i / n)).normalize(); c.set(FLAG[i % 5]).multiplyScalar(0.8 + r() * 0.3); if (r() < 0.12) c.lerp(new THREE.Color('#cfc8ba'), 0.5); quad(Q, p, u, size, size * (1.02 + r() * 0.2), c, out, seed + i * 0.7 + r()); }
      const n0 = Q.P.length / 3, m = 12; for (let i = 0; i <= m; i++) { const p = pt(i / m); for (const e of [0.012, -0.012]) { Q.P.push(p.x, p.y + e, p.z); Q.N.push(out.x, 0.3, out.z); Q.C.push(0.7, 0.66, 0.56); Q.F.push(0, 0, 0, 0); } if (i < m) { const k = n0 + i * 2; Q.I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    },
    /** One long flag down a tall pole. */
    banner(p, w, h, colour, dir, beat) { const Q = into(p), n0 = Q.P.length / 3, m = 7; c.set(colour); for (let j = 0; j <= m; j++) for (let e = 0; e <= 3; e++) { const y = p.y - h * j / m; Q.P.push(p.x + dir.x * w * e / 3, y, p.z + dir.z * w * e / 3); Q.N.push(-dir.z, 0.1, dir.x); const k = j === 0 || j === m ? 0.7 : 1; Q.C.push(c.r * k, c.g * k, c.b * k); Q.F.push(-dir.z * 0.75, dir.x * 0.75, e / 3, beat - e * 0.55 + j * 0.5); if (e < 3 && j < m) { const a = n0 + j * 4 + e; Q.I.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); } } },
    hang(scene) {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.8 });
      m.onBeforeCompile = (s) => { s.uniforms.uT = time;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 fly; uniform float uT; float gustAt(vec3 p){ return .55 + .45*sin(uT*.9 + p.x*.05 + p.z*.04) ; }').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal; float gust = gustAt(position), wave = uT*(5.2 + 1.4*fract(fly.w*.37)) + fly.w*2.3; objectNormal.y -= gust*fly.z*.9; objectNormal.xz += vec2(-normal.z, normal.x)*cos(wave)*fly.z*.5; objectNormal = normalize(objectNormal);')
          .replace('#include <begin_vertex>', 'vec3 transformed = position; { float lift = fly.z*(.32 + .55*gust) + fly.z*fly.z*.0; vec2 way = fly.xy; float flap = sin(wave - fly.z*2.2)*.20*fly.z*(.5+gust); transformed.xz += way*(lift*.75 + flap); transformed.y += length(way)*(lift*lift*.42 + abs(flap)*.25); transformed.xz += normalize(way + 1e-5)*.05*gust*sin(uT*1.7 + position.x*.7 + position.z*.5)*step(.001, abs(way.x)+abs(way.y)); }');
        s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb*GLOW;').replace('#include <common>', '#include <common>\n#define GLOW .16'); };
      for (const Q of cells.values()) { const g = new THREE.BufferGeometry(); for (const [k, a, w] of [['position', Q.P, 3], ['normal', Q.N, 3], ['color', Q.C, 3], ['fly', Q.F, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, w)); g.setIndex(Q.I); g.computeBoundingSphere(); g.boundingSphere.radius += 1; const o = new THREE.Mesh(g, m); o.castShadow = true; o.matrixAutoUpdate = false; scene.add(o); }
    },
  };
}

/** A chorten: steps, a round body with its niche, and a gilded spire. */
export function chorten(k = 1) {
  const P = [], W = '#efeadd', wash = (x, y) => new THREE.Color(W).multiplyScalar(0.80 + 0.2 * clamp(y / 1.2)); const put = (g, c, y, ry = 0, sy = 1) => P.push([g, c, at(0, y * k, 0, 0, ry, 0, k, k * sy, k)]);
  put(box(3.4, 0.5, 3.4), wash, 0.25); put(box(3.0, 0.9, 3.0), wash, 0.95); put(box(3.3, 0.18, 3.3), '#a8322a', 1.48); for (let i = 0; i < 4; i++) put(box(2.7 - i * 0.36, 0.24, 2.7 - i * 0.36), W, 1.68 + i * 0.24);
  put(new THREE.LatheGeometry([[0.72, 0], [0.98, 0.35], [1.12, 0.85], [1.06, 1.25], [0.7, 1.55], [0.4, 1.62]].map(([x, y]) => new THREE.Vector2(x, y)), 28), W, 2.5); put(box(0.72, 0.42, 0.72), '#efb51e', 4.32); put(new THREE.ConeGeometry(0.34, 1.7, 16), '#c98a22', 5.36); put(new THREE.CylinderGeometry(0.42, 0.34, 0.1, 18), '#e0a92c', 6.2); put(new THREE.SphereGeometry(0.16, 12, 10), '#efc13e', 6.42);
  P.push([box(0.7 * k, 0.8 * k, 0.1 * k), '#5a1d18', at(0, 3.15 * k, 1.1 * k)]); return P;
}


/** A close skin of rock over a steep bank, from s = a to b on one side of the road: beds that stand out and break off.
 *  `swell(s, y, steep)` says how far it stands out from the land. */
function face(G, a, b, sd, swell, { from = 7.4, to = 27, rows = 30, step = 1.05, shade } = {}) {
  const P = [], C = [], I = [], W = rows + 1, n = Math.ceil((b - a) / step), v = new V();
  for (let i = 0; i <= n; i++) {
    const s = lerp(a, b, i / n), end = clamp(Math.min(s - a, b - s) / 5), L = [], y0 = onRoad(s).p.y; let run = 0, top = -1e9;
    for (let l = from; l <= to; l += 0.5) { const q = onRoad(s, sd * l).p, y = G.h(q.x, q.z); if (L.length && y < top - 0.6) break; top = Math.max(top, y); if (L.length) run += Math.hypot(l - L.at(-1)[0], y - L.at(-1)[1]); L.push([l, y, run]); }
    let k = 0; for (let j = 0; j <= rows; j++) {
      const w = run * j / rows; while (k < L.length - 2 && L[k + 1][2] < w) k++; const A = L[k], B = L[Math.min(k + 1, L.length - 1)], f = clamp((w - A[2]) / Math.max(1e-3, B[2] - A[2])), dl = B[0] - A[0], dy = B[1] - A[1], len = Math.hypot(dl, dy) || 1, steep = smooth(0.45, 0.85, dy / len), l = lerp(A[0], B[0], f), y = lerp(A[1], B[1], f);
      const e = end * smooth(0, 0.07, j / rows) * smooth(1, 0.86, j / rows), d = -0.45 * (1 - e) + e * (steep * swell(s, y - y0, steep) - 0.25 * (1 - steep)), q = onRoad(s, sd * Math.max(7.95, l - dy / len * d)).p; v.set(q.x, y + dl / len * d, q.z); P.push(v.x, v.y, v.z);
      const c = shade ? shade(s, y - y0) : clamp(0.74 + 0.26 * smooth(-0.2, 1.4, d) + 0.1 * noise(s * 0.4, y * 0.6)); C.push(c, c, c);
      if (i < n && j < rows) { const p = i * W + j; if (sd > 0) I.push(p, p + 1, p + W, p + 1, p + W + 1, p + W); else I.push(p, p + W, p + 1, p + 1, p + W, p + W + 1); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const layers = (s, y) => { const lean = y - s * 0.07, bed = smooth(0.34, 0.56, noise(lean * 0.62 + noise(s * 0.05, 3) * 2, 5)) + 0.5 * smooth(0.4, 0.6, noise(lean * 1.9, 11)), pillar = fbm(s * 0.11, y * 0.03 + 7, 3), chip = fbm(s * 0.9, y * 0.8, 2) - 0.5; return bed * 1.05 + (pillar - 0.4) * 3.6 + chip * 0.9 - 0.2; };

/** A yak, head down or up, long hair to its knees. */
function yak(seed, down) {
  const r = rng(seed), P = [], hair = ['#2b201b', '#241a17', '#3a2a22'][seed % 3], rough = (g, k) => { const Q = g.attributes.position; for (let i = 0; i < Q.count; i++) { const x = Q.getX(i), y = Q.getY(i), z = Q.getZ(i), f = 1 + (noise(x * 9 + seed * 5 + z * 3, y * 4 + z * 9) - 0.5) * k; Q.setXYZ(i, x * f, y * (1 + (f - 1) * 0.5), z * f); } g.computeVertexNormals(); return g; }, shag = (x, y, z) => new THREE.Color(hair).multiplyScalar(0.75 + 0.7 * noise(x * 14 + z * 14, y * 2.4 + seed));
  P.push([rough(new THREE.SphereGeometry(1, 22, 14), 0.10), shag, at(0, 1.12, 0, 0, 0, 0, 0.52, 0.50, 0.98)], [rough(new THREE.SphereGeometry(1, 16, 10), 0.12), shag, at(0, 1.42, 0.52, 0, 0, 0, 0.36, 0.36, 0.48)]);
  const skirt = new THREE.CylinderGeometry(0.50, 0.60, 0.72, 34, 3, true), Q = skirt.attributes.position; for (let i = 0; i < Q.count; i++) if (Q.getY(i) < -0.3) Q.setY(i, Q.getY(i) + (i % 2 ? 0.16 : -0.08) * r()); skirt.computeVertexNormals(); P.push([skirt, shag, at(0, 0.78, -0.02, 0, 0, 0, 0.98, 1, 1.68)]);
  for (const [x, z] of [[-0.26, 0.66], [0.26, 0.60], [-0.26, -0.68], [0.26, -0.62]]) P.push([tube(0.11, 0.08, 0.7, 7), '#1b1412', at(x, 0.32, z)]);
  const hy = down ? 0.52 : 1.24, hz = down ? 1.36 : 1.42, tilt = down ? 0.9 : 0.35, H = at(0, hy, hz, tilt); P.push([rough(new THREE.SphereGeometry(1, 14, 10), 0.1), shag, at(0, (hy + 1.25) / 2, (hz + 0.85) / 2, down ? 0.9 : -0.1, 0, 0, 0.27, 0.36, 0.44)], [new THREE.SphereGeometry(1, 14, 10), shag, H.clone().multiply(at(0, 0, 0, 0, 0, 0, 0.19, 0.20, 0.32))], [new THREE.SphereGeometry(1, 10, 8), seed % 2 ? '#cfc6b8' : '#6b5a4c', H.clone().multiply(at(0, -0.04, 0.27, 0, 0, 0, 0.125, 0.115, 0.13))]);
  for (const e of [-1, 1]) { P.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.10, 0.12, -0.05], [0.34, 0.16, -0.02], [0.46, 0.34, 0.04], [0.38, 0.56, 0.0]].map(([x, y, z]) => new V(x * e, y, z))), 10, 0.032, 6), '#b9ab93', H.clone()], [new THREE.SphereGeometry(1, 8, 6), hair, H.clone().multiply(at(0.23 * e, 0.02, -0.08, 0, 0, 0.3 * e, 0.12, 0.05, 0.06))]); }
  P.push([rough(new THREE.SphereGeometry(1, 10, 8), 0.2), seed % 2 ? '#d8d0c2' : hair, at(0, 0.86, -1.02, 0.15, 0, 0, 0.13, 0.42, 0.13)]); if (seed % 3 === 1) P.push([box(0.86, 0.06, 0.7), '#b3342c', at(0, 1.60, -0.05)]);
  return join(P);
}

/** Flat stones laid one on another by people passing. */
const cairn = (seed) => { const r = rng(seed), P = []; let y = 0; for (let i = 0; i < 7; i++) { const w = 0.52 * (1 - i * 0.115) * (0.9 + r() * 0.2), h = 0.13 + r() * 0.05; P.push([stone(seed * 3 + i, 2), new THREE.Color('#a08d78').lerp(new THREE.Color(r() > 0.5 ? '#77686a' : '#c4ae90'), r()), at((r() - 0.5) * 0.08, y + h, (r() - 0.5) * 0.08, 0, r() * 6, 0, w, h * 1.5, w * (0.8 + r() * 0.2))]); y += h * 1.75; } return P; };

/** Words by the road, in the way of mountain road crews. */
const SAYINGS = [['Gentle on the bends,', 'be home with your friends'], ['The view is free,', 'so slow down and see'], ['Take the curve with care,', 'the hill is always there'], ['Hurry makes you worry,', 'worry makes you hurry'], ['Thin air ahead,', 'light foot instead'], ['Give a wave, not a race,', 'to a yak out of place'], ['Hot tea at the top,', 'the best reason to stop'], ['Brakes before bends,', 'the road never ends']];
const boardArt = () => texture(canvas(1024, 1024, (g) => { const q = rng(8); SAYINGS.forEach((t, i) => { const x = i % 2 * 512, y = (i >> 1) * 256; g.fillStyle = '#f2bd1d'; g.fillRect(x, y, 512, 256); g.strokeStyle = '#1b1a18'; g.lineWidth = 7; g.strokeRect(x + 13, y + 13, 486, 230); g.fillStyle = '#1b1a18'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 58px "Anek Latin", sans-serif'; t.forEach((w, j) => { const m = g.measureText(w).width, k = Math.min(1, 440 / m); g.save(); g.translate(x + 256, y + 92 + j * 80); g.scale(k, 1); g.fillText(w, 0, 0); g.restore(); }); for (let n = 0; n < 90; n++) { g.fillStyle = `rgba(${120 + q() * 40},${84 + q() * 30},50,${q() * 0.34})`; g.beginPath(); g.ellipse(x + q() * 512, y + 256 - q() ** 2 * 230, 1 + q() * 7, 1 + q() * 5, 0, 0, 7); g.fill(); } }); }), false);

/** Water that runs down a ribbon of points, white where it breaks. */
function runningWater(tex, M) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.18, envMapIntensity: 0.9, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { s.uniforms.nt = { value: tex }; s.uniforms.uT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlow; uniform sampler2D nt; uniform float uT;').replace('#include <color_fragment>', `float fall = vColor.r, go = uT*mix(.10, .42, fall); vec4 a = texture2D(nt, vec2(vFlow.x*mix(.45,.8,fall), vFlow.y*mix(.05,.018,fall) - go)), b = texture2D(nt, vec2(vFlow.x*1.7 + .3, vFlow.y*mix(.12,.035,fall) - go*1.5)); float n = a.r*.6 + b.g*.4, rim = smoothstep(0.,.22, vFlow.x + (b.r-.5)*.25)*smoothstep(1.,.78, vFlow.x - (a.g-.5)*.25), foam = smoothstep(mix(.60,.34,fall), mix(.74,.62,fall), n + (1.-rim)*.12);
      diffuseColor.rgb = mix(vec3(.06,.30,.31), vec3(.88,.94,.96), foam)*${M.wet ? '.8' : '1.'}; diffuseColor.a = rim*mix(.86, smoothstep(.26,.52,n)*.95, fall);`); };
  return m;
}
const ribbon = (pts, wide, fall, jit = 0) => { const P = [], U = [], C = [], I = []; let run = 0; pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], w = wide(i / (pts.length - 1)) / 2; let sx = b.z - a.z, sz = a.x - b.x; const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l; if (i) run += p.distanceTo(pts[i - 1]); for (let e = 0; e <= 4; e++) { const u = e / 2 - 1, f = fall(i / (pts.length - 1)); P.push(p.x + sx * w * u, p.y + jit * Math.cos(u * 2.4 + i * 0.6) * f, p.z + sz * w * u); U.push(e / 4, run); C.push(f, f, f); if (i < pts.length - 1 && e < 4) { const k = i * 5 + e; I.push(k, k + 1, k + 5, k + 1, k + 6, k + 5); } } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };

/** Stand all of it. */
export function dressPass({ scene, G, M, tex, glow, worn, bits, add, scatter, cells, used, R }) {
  const parts = [], lit = [], cloth = clothes(), put = (list, x, y, z, ry = 0, k = 1) => { const m = at(x, y, z, 0, ry, 0, k); for (const [g, c, mm] of list) parts.push([g, c, mm ? m.clone().multiply(mm) : m]); }, side = (s, x) => { const q = onRoad(s, x); q.p.y = G.h(q.p.x, q.p.z); return q; }, facing = (q, x) => Math.atan2(q.r.x, q.r.z) + (x > 0 ? Math.PI : 0), still = (g, m, shadow = true) => { const o = new THREE.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = true; o.matrixAutoUpdate = false; scene.add(o); return o; };
  const rock = rockMaterial(tex, M); let top = 0; for (let i = 0; i < N; i++) if (S[i].p.y > S[top].p.y) top = i; const st = top / N * LENGTH;

  // The monastery on its crag, with flags running down to the water.
  still(cragSkin(), rock); const g0 = gompa(); parts.push(...g0.P); lit.push(...g0.L);
  g0.tops.forEach((t, i) => { const a = new V(t.x, t.y + 1.4, t.z), out = i * 1.9 + 2.2, b = new V(CRAG.x + Math.cos(out) * 34, 62 - (i % 3) * 9, CRAG.z + Math.sin(out) * 34); cloth.string(a, b, 5, 0.95, i + 40); });

  // Rock walls above the road, and a frozen fall down one of them.
  for (const [a, b, sd, H] of BANKS) if (H > 0) for (let s = a - 2; s < b + 2; s += 52) still(face(G, s, Math.min(s + 52.01, b + 2), sd, layers), rock);

  // Chortens in a row by the start, and at the top.
  for (const [s, x, k] of [[96, -11.5, 1], [106, -12.2, 1.12], [116, -11.6, 0.95], [100, 13, 0.8], [st - 8, 12.4, 1.25], [st + 5, 12.6, 1], [596, -12, 1.1], [1238, 9.5, 0.9]]) { const q = side(s, x); put(chorten(k), q.p.x, q.p.y - 0.3, q.p.z, facing(q, x)); used.push([q.p.x, q.p.z, 2.6 * k]); }

  // Flags over the road, up to the rocks, and long ones on poles.
  const pole = (q, h) => { put([[tube(0.05, 0.08, h), '#8a6a48', at(0, h / 2 - 0.3, 0)]], q.p.x, q.p.y, q.p.z); return new V(q.p.x, q.p.y + h - 0.4, q.p.z); };
  const over = (s, h = 6.6, d = 0) => { const lift = (q) => Math.max(h + R(), onRoad(s).p.y + h - q.p.y), A = side(s, -(ROAD / 2 + 2.6)), B = side(s + d, ROAD / 2 + 2.6), a = pole(A, lift(A)), b = pole(B, lift(B)); cloth.string(a, b, 1.1, 0.42, s | 0); return [a, b]; };
  const down = (a, s, x, seed, up = 0.6) => { const q = side(s, x); cloth.string(a, q.p.setY(q.p.y + up), 0.8, 0.38, seed); };
  for (const s of [22, 44, 84, 126, 152]) { const [a, b] = over(s, 6.8, 4); down(a, s + 13, -(ROAD / 2 + 9), s + 7); if (s % 4 === 0) down(b, s - 12, ROAD / 2 + 8, s + 9); }
  for (const d of [-40, -26, -14, -3, 4, 26, 38]) { const [a, b] = over(st + d, 7, d % 2 ? 6 : -5); if (d % 3) down(b, st + d + 9, 15, d + 90); }
  for (const s of [236, 342, 566, 760, 868, 1156, 1300, 1350, 1476]) over(s, 6.4, 3);
  for (const [s, x, c] of [[70, -8.2, 1], [73, -8.4, 0], [76, -8.3, 4], [168, -8.6, 2], [171, -8.4, 3], [300, 7.9, 1], [560, 8.8, 0], [564, 8.8, 4], [780, 7.8, 2], [784, 7.8, 1], [788, 7.8, 0], [830, 7.8, 4], [st - 32, -8.6, 1], [st - 36, -8.6, 2], [st + 34, -8.8, 0], [st + 38, -8.8, 4], [1292, 7.8, 2], [1350, 7.8, 3], [1354, 7.8, 1]]) { const q = side(s, x), h = Math.max(7.6, onRoad(s).p.y - q.p.y + 7); const a = pole(q, h + 0.3); cloth.banner(a.setY(a.y - 0.1), 0.62, 5.4, FLAG[c], new V(0.92, 0, 0.38), s); }

  // Yellow-topped milestones.
  for (let s = 34; s < LENGTH; s += 96) { const x = -7.85, q = side(s, x), ry = Math.atan2(-q.t.x, -q.t.z); if (Math.abs(q.p.y - onRoad(s).p.y) > 0.8) continue; put([[box(0.6, 0.72, 0.22), '#eee9dc', at(0, 0.3, 0)], [new THREE.CylinderGeometry(0.3, 0.3, 0.22, 16, 1, false, 0, Math.PI).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2), '#efb51e', at(0, 0.66, 0)]], q.p.x, q.p.y, q.p.z, ry); }

  // Boards with a word of advice.
  { const art = boardArt(), P = [], U = [], I = [], Nn = []; [[206, -9.2], [306, 9.2], [420, -9.2], [632, -9.2], [764, 9.2], [925, -9.2], [890, 9.2], [1262, -9.2], [1452, -9.2]].forEach(([s, x], i) => { i %= 8; const q = side(s, x), y = Math.max(q.p.y, onRoad(s, x).p.y - 0.2), ry = Math.atan2(-q.t.x, -q.t.z) + (x > 0 ? 0.16 : -0.16), m = at(q.p.x, y, q.p.z, 0, ry), k = P.length / 3; for (const e of [-0.95, 0.95]) put([[tube(0.05, 0.06, 3.4 + y - q.p.y), '#6d4d30', at(e, 1.0 - (y - q.p.y) / 2, -0.07)]], q.p.x, y, q.p.z, ry); put([[box(2.78, 1.42, 0.05), '#7b6a4c', at(0, 1.92, -0.035)]], q.p.x, y, q.p.z, ry); for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p = new V((u - 0.5) * 2.7, 1.92 + (v - 0.5) * 1.35, 0).applyMatrix4(m); P.push(p.x, p.y, p.z); Nn.push(Math.sin(ry), 0, Math.cos(ry)); U.push((i % 2 + 0.01 + u * 0.98) / 2, 1 - ((i >> 1) + 1 - (0.01 + v * 0.98)) / 4); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); still(g, new THREE.MeshStandardMaterial({ map: art, roughness: 0.6 }), false); }

  // The iron bridge, on stone feet.
  { const [a, b] = SPAN, n = Math.round((b - a + 2) / 2.1), pt = (i, x, y) => { const s = a - 1 + (b - a + 2) * i / n, q = onRoad(s, x); return q.p.add(new V(0, y, 0)); }, bar = (p, q, w, h, c) => { const d = q.clone().sub(p), l = d.length(), m = new THREE.Matrix4().lookAt(q, p, new V(0, 1, 0)).setPosition(p.clone().add(q).multiplyScalar(0.5)); parts.push([box(w, h, l + w * 0.6), c, m]); }, iron = ['#5d6f6b', '#667873', '#56635f'], deck = [];
    for (const x of [-5.92, 5.92]) for (let i = 0; i < n; i++) { const c = iron[i % 3]; bar(pt(i, x, -0.42), pt(i + 1, x, -0.42), 0.16, 0.34, c); bar(pt(i, x, 1.72), pt(i + 1, x, 1.72), 0.16, 0.2, c); bar(pt(i, x, 0.62), pt(i + 1, x, 0.62), 0.08, 0.10, c); bar(pt(i, x, i % 2 ? 1.72 : -0.42), pt(i + 1, x, i % 2 ? -0.42 : 1.72), 0.10, 0.12, c); bar(pt(i, x, i % 2 ? -0.42 : 1.72), pt(i + 1, x, i % 2 ? 1.72 : -0.42), 0.06, 0.08, c); bar(pt(i, x, -0.42), pt(i, x, 1.76), 0.14, 0.14, c); if (i % 2) bar(pt(i, x * 1.17, -0.42), pt(i, x, 1.5), 0.08, 0.08, c); }
    for (let i = 0; i <= n; i++) bar(pt(i, -6.6, -0.62), pt(i, 6.6, -0.62), 0.2, 0.42, iron[i % 3]);
    const wood = ['#8d7358', '#7b6249', '#9a8166', '#6f5842'], L = b - a + 1.6; for (let s = 0; s < L; s += 0.34) { const q = onRoad(a - 0.8 + s, (R() - 0.5) * 0.12, 0.085); deck.push([box(11.4 + R() * 0.2, 0.09, 0.31), new THREE.Color(wood[Math.floor(R() * 4)]).multiplyScalar(0.8 + R() * 0.35), q.m]); }
    for (const x of [-1.72, -0.86, 0.86, 1.72].map((v) => v * 1.35)) for (let i = 0; i < n; i++) { bar(pt(i, x, 0.135), pt(i + 1, x, 0.135), 0.5, 0.03, '#77736c'); deck.push(parts.pop()); }
    still(join(deck), worn({}, { ...M, snow: 0 }));
    for (const [s, d] of [[a - 1.4, 1], [b + 1.4, -1]]) for (let j = 0; j < 13; j++) { const q = onRoad(s - d * (0.2 + j * 0.03), 0), m = at(q.p.x, q.p.y - 0.72 - j * 0.86, q.p.z, 0, Math.atan2(q.t.x, q.t.z)); parts.push([box(13.6 + j * 0.16 + R() * 0.14, 0.84, 3.4 + R() * 0.16), new THREE.Color('#9c8d78').multiplyScalar(0.72 + R() * 0.34), m]); }
    for (const [s, x, z] of [[a - 2.4, -6.1, 0.95], [a - 2.4, 6.1, 0.95], [b + 2.4, -6.1, 0.95], [b + 2.4, 6.1, 0.95]]) { const q = onRoad(s, x); put([[box(0.9, 2.1, 0.9), '#ece5d4', at(0, 0.5, 0)], [box(1.06, 0.2, 1.06), '#a8322a', at(0, 1.62, 0)]], q.p.x, q.p.y, q.p.z, Math.atan2(q.t.x, q.t.z)); }
    for (const x of [-6.1, 6.1]) for (let i = 1; i + 3 < n; i += 3) cloth.string(pt(i, x, 1.95), pt(i + 3, x, 1.95), 0.3, 0.4, i + x); }
  // The stream: off the hill, under the bridge and away to the river.
  { const w = runningWater(tex, M), lip = new V(-110, 0, -31), foot = STREAM[0]; while (lip.x < -84 && G.h(lip.x + 1.5, lip.z) - G.h(lip.x, lip.z) > 0.7) lip.x += 0.5; lip.y = G.h(lip.x, lip.z) + 0.3; still(ribbon([...Array(12).keys()].map((i) => { const x = lip.x + 26 - i * 2.1, z = lip.z - 7 + i * 0.62 + Math.sin(i) * 0.8; return new V(x, G.h(x, z) + 0.22, z); }), () => 3.4, () => 0.3), w, false); const fall = (z, wide, reach) => { const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16, k = Math.max(0, t - 0.12) / 0.88; pts.push(new V(lerp(lip.x + 1.6, foot[0] + 2.5 + reach, Math.min(1, t * 1.05)), lerp(lip.y + 0.1, foot[2] - 0.3, k ** 1.9), lerp(lip.z + z * 0.6, foot[1] + z, t))); } return ribbon(pts, (t) => wide * (0.7 + 0.6 * t), () => 1, 0.35); }; for (const [z, wide, r] of [[0, 4.6, 0], [1.5, 2.6, -1.1], [-1.6, 2.2, -0.7]]) still(fall(z, wide, r), w, false);
    const line = new THREE.CatmullRomCurve3(STREAM.map(([x, z]) => new V(x, 0, z))), pts = []; for (let i = 0; i <= 70; i++) { const p = line.getPoint(i / 70); p.y = Math.min(pts.length ? pts.at(-1).y : 1e9, Math.max(1.8, G.h(p.x, p.z) + 0.55)); pts.push(p); } still(ribbon(pts, (t) => 5.6 + 3 * t, (t) => 0.25 + 0.5 * noise(t * 22, 3), 0.05), w, false);
    const soft = texture(canvas(128, 128, (g) => { const q = rng(6); for (let i = 0; i < 30; i++) { const x = 34 + q() * 60, y = 34 + q() * 60, r = 10 + q() * 24, k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, 'rgba(255,255,255,.18)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 128, 128); } }), false), spray = new THREE.SpriteMaterial({ map: soft, color: new THREE.Color(M.lights ? '#9fb0c0' : '#eaf4f6'), transparent: true, opacity: 0.55, depthWrite: false }); for (const [x, y, z, k] of [[2, 2, 0, 11], [0, 1, 3, 8], [1, 5, -1, 9]]) { const s = new THREE.Sprite(spray); s.position.set(foot[0] + x, foot[2] + y, foot[1] + z); s.scale.set(k, k * 0.8, 1); scene.add(s); } }

  // A tent with tea on the boil, at the very top.
  { const s = st + 12, q = side(s, -12.6), ry = facing(q, -1), m = (x, y, z, ...r) => at(x, y, z, ...r), T = [], cream = '#ece3cd', blue = '#2d5f9a'; used.push([q.p.x, q.p.z, 6]); q.p.y -= 0.05;
    const roof = (e) => { const g = new THREE.PlaneGeometry(3.05, 5.4, 8, 10), Q = g.attributes.position; for (let i = 0; i < Q.count; i++) { const u = Q.getX(i) / 3.05 + 0.5, v = Q.getY(i) / 5.4, sag = Math.sin(u * Math.PI) * 0.16 + 0.10 * (0.5 - 2 * v * v) * -1 + Math.sin(v * 25) * 0.02 * u; Q.setXYZ(i, v * 5.4, 2.75 - u * 1.55 - sag, e * u * 2.55); } g.computeVertexNormals(); return g; }; for (const e of [-1, 1]) T.push([roof(e), (x, y, z) => new THREE.Color(Math.abs(z) > 2.25 || Math.abs(x) > 2.45 ? blue : cream).multiplyScalar(0.88 + 0.12 * noise(x * 3, z * 3))]);
    T.push([box(5.0, 1.35, 0.04), cream, m(0, 0.62, -2.35, 0.1)], [box(0.04, 1.9, 4.3), '#d9cdb2', m(-2.55, 0.9, -0.1)], [box(0.04, 1.9, 4.3), '#d9cdb2', m(2.55, 0.9, -0.1)], [box(5.0, 0.03, 4.4), '#6d4a36', m(0, 0.03, -0.1)]); for (const x of [-2.55, 0, 2.55]) T.push([tube(0.05, 0.06, 2.9), '#7a5b3c', m(x, 1.35, 0)]); for (const x of [-2.5, 2.5]) T.push([tube(0.04, 0.05, 1.5), '#7a5b3c', m(x, 0.6, 2.45)], [tube(0.012, 0.012, 2.6, 4), '#cbbd9c', m(x * 1.25, 0.65, 3.0, 0.95)]);
    T.push([box(2.3, 0.75, 0.6), '#8b5a35', m(-0.9, 0.38, 1.1)], [box(2.4, 0.05, 0.7), '#a97849', m(-0.9, 0.78, 1.1)], [box(1.9, 0.07, 0.36), '#8a6a4a', m(1.4, 0.44, 3.4)], [box(0.07, 0.42, 0.3), '#6d5236', m(0.6, 0.21, 3.4)], [box(0.07, 0.42, 0.3), '#6d5236', m(2.2, 0.21, 3.4)], [new THREE.SphereGeometry(0.2, 16, 12), '#b9bcc0', m(-1.5, 0.98, 1.1, 0, 0, 0, 1, 0.9, 1)], [tube(0.07, 0.1, 0.12, 12), '#8f9296', m(-1.5, 1.17, 1.1)], [new THREE.TorusGeometry(0.15, 0.02, 6, 14), '#3a3230', m(-1.5, 1.2, 1.1)]); for (let i = 0; i < 6; i++) T.push([tube(0.045, 0.035, 0.09, 10), i % 2 ? '#f3efe6' : '#c4262a', m(-1.05 + i * 0.16, 0.85, 1.22)]);
    for (const [x, z, c] of [[-2.0, -1.4, '#b3342c'], [-1.2, -1.6, '#e0a92c'], [1.7, -1.5, '#2d6b8a'], [1.0, -1.7, '#8a5a34']]) T.push([box(0.6, 0.5, 0.45), c, m(x, 0.3, z)]); T.push([box(2.5, 0.62, 0.05), '#23626b', m(0, 2.05, 2.62, 0.15)]); put(T, q.p.x, q.p.y, q.p.z, ry);
    const sign = texture(canvas(512, 128, (g) => { g.fillStyle = '#23626b'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#f5c64a'; g.lineWidth = 6; g.strokeRect(9, 9, 494, 110); g.fillStyle = '#ffe9b0'; g.font = '700 72px "Anek Latin", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Cloud Top Tea', 256, 70); }), false), w = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.6, emissiveMap: sign, emissive: '#ffffff', emissiveIntensity: M.lights ? 0.5 : 0.05 })); w.matrixAutoUpdate = false; w.matrix.copy(at(q.p.x, q.p.y, q.p.z, 0, ry).multiply(at(0, 2.055, 2.65, 0.15))); scene.add(w);
    if (M.lights) lit.push([new THREE.SphereGeometry(0.12, 10, 8), '#fff', at(q.p.x, q.p.y, q.p.z, 0, ry).multiply(at(0, 2.3, 0.6))]);
    const peak = new V(0, 2.8, 0).applyMatrix4(at(q.p.x, q.p.y, q.p.z, 0, ry)); for (const [d, x] of [[-9, -10], [10, -9.5], [2, -22]]) down(peak, s + d, x, d + 30, 1.2); }

  // Cairns, and yaks where there is something to graze.
  for (const [s, x, k] of [[222, -8.6, 1], [352, -8.9, 1.2], [590, 8.4, 0.9], [612, 8.6, 1.3], [st - 20, 9.6, 1.4], [st - 22.5, 10.2, 0.9], [st + 20, 9.2, 1.1], [st + 27, -9.4, 1.5], [886, -8.2, 1], [1160, -8.8, 1.2], [1250, -8.6, 1]]) { const q = side(s, x); put(cairn(s | 0), q.p.x, q.p.y - 0.08, q.p.z, s, k); used.push([q.p.x, q.p.z, 0.8]); }
  { const herd = [[], []]; for (const [s, x, n] of [[196, -17, 5], [262, -15, 4], [1530, -18, 4], [548, 15, 4], [880, 16, 4], [1064, -20, 4], [1262, -15, 3]]) for (let i = 0; i < n; i++) { const q = side(s + (R() - 0.5) * 22, x + (R() - 0.5) * 9), l = 1.7, slope = Math.abs(G.h(q.p.x + l, q.p.z) - G.h(q.p.x - l, q.p.z)) + Math.abs(G.h(q.p.x, q.p.z + l) - G.h(q.p.x, q.p.z - l)); if (slope > 2.4 || G.d(q.p.x, q.p.z) < 10 || !used.every(([a, b, c]) => Math.hypot(a - q.p.x, b - q.p.z) > c + 1.6)) continue; used.push([q.p.x, q.p.z, 1.5]); herd[R() < 0.65 ? 0 : 1].push({ x: q.p.x, y: q.p.y - 0.03, z: q.p.z, ry: R() * 6.3, s: 0.95 + R() * 0.35, tone: 0.85 + R() * 0.5 }); }
    const ym = worn({ roughness: 0.95 }); herd.forEach((l, i) => l.length && cells.push(...scatter(scene, [[[yak(i + 1, !i), ym]]], l, { cell: 90, reach: [190] }))); }

  const wm = worn(); for (const g of bits(parts, 80)) still(g, wm);
  still(join(lit), M.lights ? new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.52, 0.09) }) : new THREE.MeshStandardMaterial({ color: '#2a2320', roughness: 0.3 }), false);
  if (M.lights) { const P = [], v = new V(); g0.L.forEach(([, , m], i) => { if (i % 3 === 0) { v.setFromMatrixPosition(m); P.push(v.x, v.y, v.z); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); scene.add(glow(g, '#ff9a45', 9, M.wet ? 0.3 : 0.4)); }
  cloth.hang(scene); snowWalls(scene, G, M.snow);
}

/** Near the top the road runs in a cutting through last winter's snow, in dirty layers. */
function snowWalls(scene, G, fresh) {
  const line = 93, rows = 9, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide, envMapIntensity: 0.9 });
  for (const sd of [-1, 1]) {
    let P = [], C = [], I = [], n = 0; const flush = () => { if (n > 1) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; scene.add(m); } P = []; C = []; I = []; n = 0; };
    for (let s = 0; s <= LENGTH; s += 0.8) {
      const q0 = onRoad(s).p, up = smooth(line, line + 7, q0.y + (fbm(s * 0.02, sd * 9, 2) - 0.5) * 5) * (sd > 0 ? 1 : smooth(0.32, 0.46, fbm(s * 0.013 + 7, 3, 2) + 0.12)) * (sd < 0 ? Math.max(smooth(1066, 1050, s), smooth(1120, 1140, s)) : 1); if (up < 0.03) { flush(); continue; }
      const h = up * (2.7 + 2.0 * fbm(s * 0.05, sd * 3 + 5, 3)), foot = 7.55 + (1 - up) * 1.6 + fbm(s * 0.16, sd * 2, 2) * 0.5;
      for (let j = 0; j <= rows; j++) { const t = j / rows, wall = clamp(t / 0.62), back = clamp((t - 0.62) / 0.38), x = foot + wall * 0.42 + (noise(s * 0.7, j * 1.9 + sd * 20) - 0.5) * 0.30 * (1 - back) + back * 6.5 * Math.sqrt(up), y = h * (wall < 1 ? wall : 1 + 0.10 * Math.sin(back * 1.5) - back * back * 0.7), q = onRoad(s, sd * x).p, land = G.h(q.x, q.z); P.push(q.x, j === 0 ? q0.y - 0.5 : Math.max(q0.y + y + (noise(s * 0.4, j + 60) - 0.5) * 0.2, back > 0.9 ? land - 0.4 : -1e3), q.z);
        const dirt = (1 - back) * (0.65 * smooth(0.42, 0.66, noise(y * 2.6 + fbm(s * 0.03, 4, 2) * 3, 3 + s * 0.03)) + 0.3 * smooth(0.5, 0.75, noise(s * 0.5, y * 1.3 + 40))) + (1 - smooth(0, 0.16, wall)) * 0.6, c = new THREE.Color(0.47, 0.52, 0.60).multiplyScalar(0.86 + 0.2 * noise(s * 0.3, y * 2)).lerp(new THREE.Color(0.30, 0.26, 0.22), clamp(dirt) * (fresh ? 0.3 : 1)); C.push(c.r, c.g, c.b); }
      if (n) for (let j = 0; j < rows; j++) { const a = (n - 1) * (rows + 1) + j, b = a + rows + 1; if (sd > 0) I.push(a, a + 1, b, a + 1, b + 1, b); else I.push(a, b, a + 1, a + 1, b, b + 1); }
      if (++n > 90) { const keepP = P.slice(-(rows + 1) * 3), keepC = C.slice(-(rows + 1) * 3); flush(); P = keepP; C = keepC; n = 1; }
    } flush();
  }
}
/** Low stone blocks above a drop, banded in black and white. */
export function parapet(s, sd, G) { const q = onRoad(s, sd * (ROAD / 2 + 0.62)); return { x: q.p.x, y: q.p.y + 0.26, z: q.p.z, ry: Math.atan2(q.t.x, q.t.z), rx: -Math.asin(q.t.y), s: 1, tone: Math.round(s / 1.98) % 2 ? 1 : 0.08 }; }
