// What grows and what lies about: pines, trees in flower, bushes and stones, each in a full, a lighter and a flat copy.

import { THREE, rng, canvas, texture, lerp, clamp, fbm } from './geo.js';
import { time } from './ground.js';
const V = THREE.Vector3, TAU = Math.PI * 2;

/** One small brush of pine needles, and a strip of bark under it so that trunk and needles are one drawing. */
const needleArt = () => canvas(768, 448, (g) => {
  const r = rng(3), w = 768, h = 384, tone = (k) => `rgb(${26 + k * 64},${50 + k * 78},${22 + k * 30})`; g.lineCap = 'round';
  const spray = (x, y, a, len, big) => { const n = Math.round(len / 3.2); for (let i = 0; i < n; i++) { const t = i / n, X = x + Math.cos(a) * len * t, Y = y + Math.sin(a) * len * t, L = (big ? 26 : 19) * (1 - t * 0.55); for (const s of [-1, 1]) for (let q = 0; q < 2; q++) { const b = a + s * (0.5 + r() * 0.65); g.strokeStyle = tone(clamp(0.15 + t * 0.5 + (r() - 0.4) * 0.6)); g.lineWidth = 2.2 + r() * 1.5; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(b) * L, Y + Math.sin(b) * L); g.stroke(); } } g.strokeStyle = '#3b2a1a'; g.lineWidth = big ? 5 : 2.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke(); };
  for (let i = 0; i < 19; i++) { const t = i / 19, x = 20 + t * w * 0.86, len = h * 0.5 * (0.35 + 0.65 * Math.sin((0.22 + t * 0.78) * Math.PI)) * (0.8 + r() * 0.35); for (const s of [-1, 1]) spray(x, h / 2, s * (0.95 - t * 0.35) + (r() - 0.5) * 0.2, len, false); }
  spray(4, h / 2, 0, w * 0.96, true);
  barkStrip(g, r, 0, 388, 768, 60);
});
const barkStrip = (g, r, x, y, w, h) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#5d4532'; g.fillRect(x, y, w, h); for (let i = 0; i < 620; i++) { const k = r(); g.fillStyle = k > 0.55 ? `rgba(${120 + r() * 40},${92 + r() * 30},${68 + r() * 20},.55)` : 'rgba(34,24,17,.6)'; g.fillRect(x + r() * w, y + r() * h, 14 + r() * 60, 1.5 + r() * 3.5); } g.restore(); };
const leafArt = (seed, tones, bloom, slim = 0.55) => canvas(512, 576, (g) => {
  const r = rng(seed), w = 512;
  for (let i = 0; i < 210; i++) { const a = r() * TAU, q = Math.sqrt(r()) * w * 0.41, x = w / 2 + Math.cos(a) * q, y = w / 2 + Math.sin(a) * q, l = w * (0.048 + r() * 0.03); g.save(); g.translate(x, y); g.rotate(a + (r() - 0.5) * 1.8); g.fillStyle = tones[Math.floor(r() * tones.length)]; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * slim, l, 0); g.quadraticCurveTo(0, l * slim, -l, 0); g.fill(); g.strokeStyle = 'rgba(0,0,0,.2)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore(); }
  if (bloom) for (let i = 0; i < 17; i++) { const a = r() * TAU, q = Math.sqrt(r()) * w * 0.34, x = w / 2 + Math.cos(a) * q, y = w / 2 + Math.sin(a) * q; for (let k = 0; k < 14; k++) { const b = r() * TAU, d = r() * 22; g.fillStyle = bloom[k % bloom.length]; g.beginPath(); g.ellipse(x + Math.cos(b) * d, y + Math.sin(b) * d, 12, 9, b, 0, TAU); g.fill(); } }
  barkStrip(g, r, 0, 516, 512, 60);
});

/** Leaves: light by the round of the whole crown, glow a little against the sun, sway, and hold their cover far away. */
export function leafMaterial(map, { flat = false, sway = 1, snow = 0, sun, flap = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: !flat, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.82, envMapIntensity: 0.45, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }), W = map.image?.width || 256;
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = time; s.uniforms.uSun = { value: sun };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; varying vec3 vUp;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vUp = normal;
      #ifdef USE_INSTANCING
      vec3 wp0 = instanceMatrix[3].xyz; float gust = .6 + .5*sin(uT*.7 + wp0.x*.05 + wp0.z*.03); float ph = uT*1.5 + wp0.x*.37 + wp0.z*.23, sc = length(instanceMatrix[1].xyz);
      float high = position.y; transformed.x += ${(0.011 * sway).toFixed(4)}*gust*(sin(ph)*high*high + ${flat ? '0.' : '.35*sin(uT*4.3 + position.x*40./sc*3. + position.y*31.)*length(position.xz)'}); transformed.z += ${(0.008 * sway).toFixed(4)}*gust*cos(ph*.83)*high*high;${flap ? `
      transformed.y += ${flap.toFixed(3)}*gust*sin(uT*2.1 + position.x*11. + position.z*9. + wp0.x)*dot(position.xz, position.xz);` : ''}
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSun; varying vec3 vUp;')
      .replace('#include <map_fragment>', `vec4 leaf = texture2D(map, vMapUv); ${flat ? 'leaf.rgb *= leaf.rgb*vec3(.62,.80,.66);' : ''} vec2 lx = dFdx(vMapUv)*${W}., ly = dFdy(vMapUv)*${W}.; float mip = max(0., .5*log2(max(dot(lx,lx), dot(ly,ly)))); leaf.a = min(1., leaf.a*(1. + mip*.32)); diffuseColor *= leaf;`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <color_fragment>', `#include <color_fragment>\n${snow ? 'float lie = smoothstep(.25,.75, vUp.y*.8 + (leaf.g-leaf.r)*1.2 + .12); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78,.83,.92), lie*.8);' : ''}`)
      .replace('#include <emissivemap_fragment>', `vec3 lv = normalize(vViewPosition); float back = pow(max(dot(-lv, normalize((viewMatrix*vec4(uSun,0.)).xyz)), 0.), 3.); totalEmissiveRadiance += diffuseColor.rgb*vec3(1.1,1.2,.55)*back*${flat ? '.18' : '.5'};`);
  };
  return m;
}

/** Loose leaves of geometry: strips that bend, each with one given normal. */
function strips() {
  const P = [], Nn = [], U = [], C = [], I = [];
  return {
    add(o, a, b, bend, n, c0, c1, seg, vmin = 0, vmax = 1) { const q = P.length / 3; for (let i = 0; i <= seg; i++) { const t = i / seg; for (const s of [-1, 1]) { P.push(o.x + a.x * t + b.x * s, o.y + a.y * t - bend * t * t + b.y * s, o.z + a.z * t + b.z * s); Nn.push(n.x, n.y, n.z); U.push(t, s < 0 ? vmin : vmax); const k = lerp(c0, c1, t); C.push(k, k, k * 0.92); } if (i < seg) { const k = q + i * 2; I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } } },
    /** A trunk, wrapped in the strip of bark at the foot of the picture. */
    trunk(pts, r0, r1, round, vb) { const cv = pts.length > 2 ? new THREE.CatmullRomCurve3(pts) : null, seg = cv ? pts.length * 2 : 1, q = P.length / 3; for (let i = 0; i <= seg; i++) { const t = i / seg, o = cv ? cv.getPoint(t) : pts[0].clone().lerp(pts[1], t), R = lerp(r0, r1, t); for (let j = 0; j <= round; j++) { const a = j / round * TAU, x = Math.cos(a), z = Math.sin(a); P.push(o.x + x * R, o.y, o.z + z * R); Nn.push(x, 0.15, z); U.push(t * 1.0, lerp(vb[0], vb[1], j / round)); C.push(1, 1, 1); if (i < seg && j < round) { const k = q + i * (round + 1) + j; I.push(k, k + round + 1, k + 1, k + 1, k + round + 1, k + round + 2); } } } },
    geo() { const g = new THREE.BufferGeometry(); for (const [n, a, w] of [['position', P, 3], ['normal', Nn, 3], ['uv', U, 2], ['color', C, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, w)); g.setIndex(I); return g; },
  };
}
const FOOT = 60 / 448;                    // the needles stand above this much bark
function pine(sd, levels, per, seg, second) {
  const r = rng(sd), c = strips(), n = new V(), a = new V(), b = new V(), fat = Math.sqrt(8 / per) * Math.sqrt(38 / levels) ** 0.5;
  for (let i = 0; i < levels; i++) {
    const t = i / levels, y = lerp(0.1, 0.985, t ** 0.93), R = 0.235 * (1 - y) ** 0.72 * (0.82 + 0.3 * r()) + 0.012, k = Math.max(3, Math.round(per * (1 - t * 0.45))), off = r() * TAU;
    for (let j = 0; j < k; j++) {
      const an = off + j / k * TAU + (r() - 0.5) * 0.5, L = R * (0.72 + r() * 0.5), dy = lerp(-0.18, 0.55, t ** 1.6) * L, o = new V(0, y, 0), sh = 0.42 + r() * 0.22, tip = 1.0 + r() * 0.45;
      a.set(Math.cos(an) * L, dy, Math.sin(an) * L); b.set(-Math.sin(an), (r() - 0.5) * 0.5, Math.cos(an)).multiplyScalar((L * 0.37 + 0.006) * fat); n.set(Math.cos(an) * 0.75, 0.62, Math.sin(an) * 0.75).normalize();
      c.add(o, a, b, L * 0.16, n, sh * 0.8, tip, seg, FOOT, 1);
      if (second && r() < second) { b.set((r() - 0.5) * 0.4 * L, L * 0.2 * fat, (r() - 0.5) * 0.4 * L); c.add(o, a.clone().multiplyScalar(0.9), b, L * 0.2, n, sh * 0.65, tip * 0.85, 1, FOOT, 1); }
    }
  }
  c.trunk([new V(0, -0.03, 0), new V(0, 0.96, 0)], 0.0165, 0.003, levels > 20 ? 7 : 4, [0.005, FOOT - 0.015]); return c.geo();
}
const LFOOT = 60 / 576;
/** A crown of leaf clumps on a trunk, one unit tall; or with no trunk, a bush. */
function crown(sd, lobes, cards, size, trunk) {
  const r = rng(sd), c = strips(), up = new V(0, 1, 0), lo = Math.min(...lobes.map((l) => l[1] - l[3])), hi = Math.max(...lobes.map((l) => l[1] + l[3])), mid = lobes.reduce((m, l) => m.add(new V(l[0], l[1], l[2]).divideScalar(lobes.length)), new V());
  for (let i = 0; i < cards; i++) {
    const L = lobes[i % lobes.length], u = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - u * u), d = new V(s * Math.cos(a), u * 0.85 + 0.15, s * Math.sin(a)), p = new V(L[0], L[1], L[2]).addScaledVector(d, L[3]), q = size * (0.75 + r() * 0.5), A = new V(r() - 0.5, r() - 0.5, r() - 0.5).cross(d).normalize(), B = d.clone().cross(A).addScaledVector(d, (r() - 0.5) * 0.9).normalize(), k = clamp(0.42 + (p.y - lo) / (hi - lo) * 0.62 + (r() - 0.5) * 0.28, 0.28, 1.2);
    c.add(p.clone().addScaledVector(A, -q), A.multiplyScalar(q * 2), B.multiplyScalar(q), 0, d.lerp(p.clone().sub(mid).normalize(), 0.45).lerp(up, 0.2).normalize(), k, k * 1.05, 1, LFOOT, 1);
  }
  if (trunk) for (const [pts, r0, r1] of trunk) c.trunk(pts.map((q) => new V(...q)), r0, r1, 6, [0.005, LFOOT - 0.015]);
  return c.geo();
}
const TREE = [[0, 0.66, 0, 0.23], [0.24, 0.56, 0.06, 0.19], [-0.23, 0.58, 0.02, 0.2], [0.04, 0.54, 0.24, 0.18], [-0.05, 0.56, -0.25, 0.19], [0.14, 0.78, -0.10, 0.16], [-0.13, 0.80, 0.1, 0.15]];
const TRUNK = [[[[0, -0.05, 0], [0.015, 0.2, 0], [0, 0.6, 0.01]], 0.035, 0.014], [[[0, 0.24, 0], [0.09, 0.4, 0.02], [0.2, 0.56, 0.05]], 0.016, 0.006], [[[0, 0.27, 0], [-0.1, 0.42, 0.02], [-0.2, 0.58, 0.02]], 0.016, 0.006]];
const BUSH = [[0, 0.42, 0, 0.42], [0.42, 0.3, 0.12, 0.32], [-0.40, 0.32, -0.08, 0.34], [0.05, 0.3, 0.4, 0.3], [-0.06, 0.33, -0.38, 0.3]];

/** A stone: a ball cut by a few flat faces and roughened. */
export function stone(sd, fine) {
  const g = new THREE.IcosahedronGeometry(1, fine), P = g.attributes.position, U = [], v = new V(), cuts = Array.from({ length: 7 }, (_, q) => { const r = rng(sd * 31 + q); r(); return [new V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), 0.62 + r() * 0.25]; });
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); let k = 1.1; for (const [n, d] of cuts) k = Math.min(k, d / Math.max(v.dot(n), 0.01)); k += (fbm(v.x * 2.4 + sd, v.y * 2.4 + v.z * 1.7, 4) - 0.5) * 0.24; v.multiplyScalar(k); P.setXYZ(i, v.x, v.y * 0.72, v.z); U.push(v.x * 0.45 + v.z * 0.28, v.y * 0.6 + v.z * 0.33); }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals();
  const M = new Map(), Q = g.attributes.normal, key = (i) => `${P.getX(i).toFixed(3)},${P.getY(i).toFixed(3)},${P.getZ(i).toFixed(3)}`; for (let i = 0; i < P.count; i++) { const e = M.get(key(i)) || [0, 0, 0]; e[0] += Q.getX(i); e[1] += Q.getY(i); e[2] += Q.getZ(i); M.set(key(i), e); } for (let i = 0; i < P.count; i++) { const e = M.get(key(i)), l = Math.hypot(...e); Q.setXYZ(i, e[0] / l, e[1] / l, e[2] / l); }
  return g;
}

/** Draw a plant once from the side and keep the picture, for copies too far off to need more. */
export function flatten(gl, geo, map, wide, w, h) {
  const rt = new THREE.WebGLRenderTarget(w, h, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 2 }), cam = new THREE.OrthographicCamera(-wide, wide, 1, -0.02, -5, 5), s = new THREE.Scene(); cam.position.z = 1;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: map } }, vertexShader: 'attribute vec3 color; varying vec2 u; varying vec3 c; void main(){ u = uv; c = color; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform sampler2D map; varying vec2 u; varying vec3 c; void main(){ vec4 t = texture2D(map,u); if (t.a < .4) discard; gl_FragColor = vec4(sqrt(min(t.rgb*c, 1.)), 1.); }' });
  s.add(new THREE.Mesh(geo, m)); const was = gl.getClearColor(new THREE.Color()), wa = gl.getClearAlpha(); gl.setClearColor('#48603a', 0); gl.setRenderTarget(rt); gl.clear(); gl.render(s, cam); gl.setRenderTarget(null); gl.setClearColor(was, wa); m.dispose(); return rt.texture;
}
export const twoFaces = (wide, faces = 2) => { const c = strips(), up = new V(0, 0.4, 0); for (let i = 0; i < faces; i++) { const a = i / faces * Math.PI + 0.4, s = new V(Math.cos(a), 0, Math.sin(a)); const n = new V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.35).add(up).normalize(); c.add(new V(0, -0.02, 0).addScaledVector(s, -wide), s.clone().multiplyScalar(wide * 2), new V(0, 0.51, 0), 0, n, 1, 1, 1, 0, 1); } const g = c.geo(); const P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, P.getY(i) + 0.51); return g; };

export function makePlants(gl, sun, { snow = 0, crag, cragN }) {
  const nt = texture(needleArt(), false), rose = texture(leafArt(5, ['#4a6a2a', '#5c8234', '#3c5a20', '#76964a'], ['#e0183c', '#ff4a62', '#c01030']), false), leaf = texture(leafArt(4, ['#4c6a22', '#5f8030', '#3c561c', '#7b9440']), false), gold = texture(leafArt(9, ['#8a8a2c', '#a89a34', '#6f7a28', '#bfa03c'], null, 0.7), false);
  const M = { pine: leafMaterial(nt, { snow, sun }), rose: leafMaterial(rose, { snow, sun }), leaf: leafMaterial(leaf, { snow, sun }), gold: leafMaterial(gold, { snow, sun }) }, card = (geo, map, wide, w, h) => { const t = flatten(gl, geo, map, wide, w, h); return [twoFaces(wide), leafMaterial(t, { flat: true, snow, sun, sway: 0.8 })]; };
  const kinds = {};
  [[5, 0.27], [6, 0.27]].forEach(([sd, wide], i) => { const full = pine(sd, 30, 7, 2, 0.75), mid = pine(sd + 3, 19, 5, 1, 0); kinds[`pine${i}`] = [[[full, M.pine]], [[mid, M.pine]], [card(full, nt, wide, 256, 512)]]; });
  const tree = (name, mat, map, sd) => { const full = crown(sd, TREE, 190, 0.085, TRUNK), mid = crown(sd + 1, TREE, 64, 0.145, TRUNK.slice(0, 1)); kinds[name] = [[[full, mat]], [[mid, mat]], [card(full, map, 0.5, 256, 256)]]; };
  tree('rose', M.rose, rose, 3); tree('broad', M.leaf, leaf, 7); tree('gold', M.gold, gold, 8);
  const bush = (name, mat, sd) => { kinds[name] = [[[crown(sd, BUSH, 86, 0.16), mat]], [[crown(sd + 1, BUSH, 26, 0.28), mat]]]; }; bush('bush', M.leaf, 14); bush('roseBush', M.rose, 15);
  const rock = new THREE.MeshStandardMaterial({ map: crag, normalMap: cragN, roughness: 0.95, envMapIntensity: 0.6 }); if (snow) frost(rock);
  for (let i = 0; i < 3; i++) kinds[`rock${i}`] = [[[stone(i + 1, 4), rock]], [[stone(i + 1, 1), rock]]]; kinds.pebble = [[[stone(5, 0), rock]]];
  return { kinds, mats: M, rock };
}
/** Snow settles on whatever faces up. */
export function frost(m, amount = 1) {
  const was = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { was?.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n float lieUp = (vec4(normalize(vNormal), 0.)*viewMatrix).y;').replace('#include <lights_physical_fragment>', `float lie = smoothstep(.45,.8, (vec4(normal, 0.)*viewMatrix).y*.35 + lieUp*.65)*${amount.toFixed(2)}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80,.85,.93), lie);\n#include <lights_physical_fragment>`); };
  m.customProgramCacheKey = () => `frost${m.type}${amount}`; return m;
}

/** Put many copies in the scene, split into squares, each square in up to three weights: only what is in view is drawn,
 *  and only what is close is drawn in full. `reach`: metres to the end of each weight. */
export function scatter(scene, weights, list, { cell = 60, shadow = true, reach = [80, 1e4] } = {}) {
  const cells = new Map(), out = []; for (const it of list) { const k = Math.floor(it.x / cell) + ',' + Math.floor(it.z / cell); (cells.get(k) || cells.set(k, []).get(k)).push(it); }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(), tint = new THREE.Color();
  for (const L of cells.values()) {
    let shared = null, colours = null;
    const copy = (kind, casts) => kind.map(([g, mat]) => {
      const im = new THREE.InstancedMesh(g, mat, L.length);
      if (shared) { im.instanceMatrix = shared; im.instanceColor = colours; } else { L.forEach((o, i) => { e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); q.setFromEuler(e); m.compose(new V(o.x, o.y, o.z), q, new V(o.sx ?? o.s, o.sy ?? o.s, o.sz ?? o.s)); im.setMatrixAt(i, m); c.set('#fff').multiplyScalar(o.tone ?? 1); if (o.tint) c.lerp(tint.set(o.tint), 0.35); im.setColorAt(i, c); }); shared = im.instanceMatrix; colours = im.instanceColor; }
      im.castShadow = casts; im.receiveShadow = true; im.matrixAutoUpdate = false; im.computeBoundingSphere(); scene.add(im); return im;
    });
    let x = 0, z = 0; for (const o of L) { x += o.x / L.length; z += o.z / L.length; }
    out.push({ x, z, reach, sets: weights.map((w, i) => copy(w, shadow && i < 3)) });
  }
  return out;
}
export function chooseCopies(cells, x, z, far) {
  for (const c of cells) { const d = Math.hypot(c.x - x, c.z - z) / far; let now = c.reach.findIndex((r) => d < r); if (now >= c.sets.length) now = -1; c.sets.forEach((s, i) => { for (const m of s) m.visible = i === now; }); }
}
