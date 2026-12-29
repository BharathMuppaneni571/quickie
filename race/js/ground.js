// The ground: meadow, soil, rock and a gravel road, all one skin, and the grass that stands on it.

import { THREE, rng, clamp, lerp, smooth, fbm, noise } from './geo.js';
import { LENGTH, onRoad, wild } from './track.js';

/** Metres each side of the middle of the road that its own finer skin reaches. */
const WIDE = 10.5;
export const time = { value: 0 };

/** Soft noise at a glance: three layers of it, and a finer one in the fourth channel. */
export function noiseTexture() {
  const n = 256, d = new Uint8Array(n * n * 4);
  const r = (a, b, f, s) => { const k = Math.sin(((a % f + f) % f) * 127.1 + ((b % f + f) % f) * 311.7 + s) * 43758.5453; return k - Math.floor(k); };
  const at2 = (x, y, f, s) => { const X = x * f, Y = y * f, i = Math.floor(X), j = Math.floor(Y); let u = X - i, v = Y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(r(i, j, f, s), r(i + 1, j, f, s), u), lerp(r(i, j + 1, f, s), r(i + 1, j + 1, f, s), u), v); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = (y * n + x) * 4; for (let c = 0; c < 4; c++) { let s = 0, a = 0.5, t = 0; for (let o = 0, f = c === 3 ? 32 : 4; o < 5 && f <= 128; o++, f *= 2) { s += a * at2(x / n, y / n, f, c * 17 + o * 3.1); t += a; a *= 0.55; } d[k + c] = 255 * clamp((s / t - 0.5) * 1.5 + 0.5); } }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

/** The pictures of each kind of ground, fetched once. */
let looks = null;
export function groundLooks() {
  const one = (name, colour, aniso = 2) => new Promise((ok, no) => new THREE.TextureLoader().load(new URL(`../img/look/${name}.webp`, import.meta.url).href, (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (colour) t.colorSpace = THREE.SRGBColorSpace; ok(t); }, undefined, no));
  looks ||= Promise.all([one('grass', true, 4), one('gravel', true, 6), one('gravel-n', false, 3), one('dirt', true, 4), one('dirt-n'), one('crag', true), one('crag-n')])
    .then(([tG, tV, tVn, tD, tDn, tR, tRn]) => ({ tG, tV, tVn, tD, tDn, tR, tRn })).catch((e) => { looks = null; throw e; });
  return looks;
}

/** Where things stand s metres along and x metres right of the middle: the road, then the bank beside it. */
export function skin(G, s, x) {
  const l = Math.abs(x), q = onRoad(s, x, 0.09 + 0.05 * (1 - Math.min(1, (x / 4.8) ** 2)) + (noise(s * 0.6, x * 0.5 + 40) - 0.5) * 0.05), e = smooth(4.7, 6.3, l);
  if (e > 0) q.p.y = lerp(q.p.y, G.h(q.p.x, q.p.z), e);
  return q;
}

/* One set of colours for the land, the road and the grass on it. */
const PATCH = 'vec3 meadow(float big, float nz){ vec3 t = mix(vec3(.92,1.02,.60), vec3(1.50,1.18,.68), smoothstep(.40,.72,big)); return mix(t, t*vec3(.75,.95,.7), smoothstep(.5,.8,nz)*.5); }';
const CLOUDS = 'float cloudy(vec2 q){ return mix(1., .62, smoothstep(.56,.78, texture2D(nt, q*.0021 + uT*vec2(.0016,.0009)).r)); }';

export function landMaterial(tex, L, { wet = 0, snow = 0, shade = 0, fine }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: wet ? 1 : 0.7 });
  m.onBeforeCompile = (h) => {
    for (const k in L) h.uniforms[k] = { value: L[k] };
    h.uniforms.nt = { value: tex }; h.uniforms.uT = time; h.uniforms.uFine = fine;
    h.vertexShader = h.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 lat; attribute vec3 kind; varying vec4 vL; varying vec3 vP, vWN, vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = lat; vP = position; vWN = normal; vK = kind;');
    h.fragmentShader = h.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vL; varying vec3 vP, vWN, vK; uniform sampler2D tG, tV, tVn, tD, tDn, tR, tRn, nt; uniform float uT, uFine; vec3 bump; float wetness;
      ${PATCH} ${CLOUDS}
      float ruts(float l){ return exp(-pow((abs(l+.6)-.8)/.27,2.)) + .75*exp(-pow((abs(l-1.7)-.75)/.28,2.)); }`)
      .replace('#include <color_fragment>', `
      vec2 q = vP.xz, gx = dFdx(q), gy = dFdy(q); float dc = length(vViewPosition), l = vL.x, al = abs(l), near = uFine*(1. - smoothstep(70., 130., dc));
      vec4 nA = texture2D(nt, q*.175), nB = texture2D(nt, q*.0113), nC = texture2D(nt, q*.4); float nz = nA.r, big = nB.r;
      float tr = smoothstep(5.1, 4.3, al + (nz-.5)*1.3), slope = 1. - normalize(vWN).y, rk = smoothstep(.27,.44, slope + (nz-.5)*.18)*(1.-tr), lineA = 0.;
      vec3 d = texture2D(tD, q*.4).rgb, dn = near > .01 ? textureGrad(tDn, q*.4, gx*.4, gy*.4).xyz*2.-1. : vec3(0.), t = d, c = d; bump = dn; wetness = 0.;
      // The road and the open land each read only their own pictures; along the edge both do.
      if (tr > .004) {
        float along = .65 + .5*textureGrad(nt, vec2(vL.y*.05, .3), vec2(0.), vec2(0.)).g; lineA = ruts(l)*along;
        vec3 v = textureGrad(tV, q*.68, gx*.68, gy*.68).rgb, vn = near > .01 ? textureGrad(tVn, q*.68, gx*.68, gy*.68).xyz*2.-1. : vec3(0.);
        float loose = clamp(.78 - lineA*1.1 + (nC.g-.5)*1.7, 0., 1.); t = mix(d*1.02, v*.96, loose); bump = mix(dn, vn, loose)*1.1;
        float mudP = smoothstep(${wet ? '.36,.52' : '.62,.74'}, textureGrad(nt, vec2(vL.y*.019, l*.075) + .4, vec2(0.), vec2(0.)).b)*smoothstep(4.6, 3.2, al);
        wetness = mudP*clamp(lineA*.9 + ${wet ? '.62' : '.3'}, 0., 1.)*tr; t *= mix(vec3(1.), vec3(.44,.40,.36), wetness);
        if (dc < 120.) bump += vec3(vL.z, -vL.w, 0.)*(ruts(l+.05)-ruts(l-.05))*along*tr*(1.-smoothstep(40.,120.,dc))*.62;
      }
      if (tr < .996) {
        vec3 g = textureGrad(tG, q*.33, gx*.33, gy*.33).rgb*mix(vec3(1.), textureGrad(tG, q*.041, gx*.041, gy*.041).rgb*3.2, .6)*meadow(big, nz);
        vec2 dq = vec2(.83,.61); vec4 nD = textureGrad(nt, q*dq + nA.rg*.06, gx*dq, gy*dq); float straw = smoothstep(.56,.80, big + (nD.g-.5)*.55 + (nz-.5)*.25); g = mix(g, vec3(.30,.235,.085)*(.7+.6*nD.r), straw*.62); g *= mix(1., .42 + 1.15*nD.a, .75*smoothstep(4.,14.,dc));
        g = mix(g, d*vec3(.62,.58,.42), vK.y*smoothstep(.25,.7,nA.g)*.8)*mix(.72, 1.18, smoothstep(12., 60., dc));
        float soil = max(smoothstep(6.6, 4.9, al + (nz-.5)*2.2), vK.x*smoothstep(.2,.55,nz+vK.x*.4)); vec3 e = mix(g, d*.92, soil*.85), en = mix(vec3((nC.r-.5)*.5, (nC.b-.5)*.5, 0.), dn, soil);
        if (rk > .004) { vec2 kq = vec2(q.x+q.y, vP.y*1.4)*.12, kx = vec2(gx.x+gx.y, dFdx(vP.y)*1.4)*.12, ky = vec2(gy.x+gy.y, dFdy(vP.y)*1.4)*.12; e = mix(e, textureGrad(tR, kq, kx, ky).rgb, rk); if (near > .01) en = mix(en, (textureGrad(tRn, kq, kx, ky).xyz*2.-1.)*1.3, rk); }
        e = mix(e, d*vec3(1.1,1.,.82), vK.z); float far = smoothstep(90., 420., dc)*(1.-rk); e = mix(e, mix(vec3(.085,.115,.034)*(.6+big*1.1)*meadow(big,nz), vec3(.24,.20,.075), straw*.5), far*.6*(1.-vK.z));
        c = mix(e, t, tr); bump = mix(en, bump, tr);
      } else c = t;
      bump *= 1. - smoothstep(30.,140.,dc)*.8;
      float pool = smoothstep(${wet ? '.62,.80' : '.72,.86'}, wetness*(.55+.8*nC.r)); ${wet ? 'c = mix(c, c*.62, 1.-rk*.5); wetness = max(max(wetness*.6, .34*tr), pool);' : 'wetness = max(wetness*.5, pool);'}
      ${wet ? 'if (pool > .01) { vec2 rq = q*2.2, ri = floor(rq), rf = fract(rq)-.5; vec4 rh = textureGrad(nt, (ri+.5)/256.*7., vec2(0.), vec2(0.)); float ra = fract(uT*1.7 + rh.a*9.); float rr = length(rf + (rh.rg-.5)*.4); float ring = sin((rr - ra*.5)*46.)*smoothstep(.07,0.,abs(rr-ra*.5))*(1.-ra); bump = mix(bump, vec3(normalize(rf+1e-4)*ring*.35, 0.), pool); }' : 'bump *= 1.-pool*.96;'}
      c = mix(c, c*.45, pool);
      ${snow ? `float lie = smoothstep(.34,.62, normalize(vWN).y*.72 + (nz-.5)*.5 + (nC.g-.5)*.25 - .04)*(1. - tr*smoothstep(.12,.85,lineA+(nC.r-.5)*.9)*.86); c = mix(c, vec3(.84,.865,.90)*(.90+.18*nz), lie); bump *= 1.-lie*.72; wetness *= 1.-lie;` : ''}
      ${shade ? 'c *= cloudy(q);' : ''}
      diffuseColor.rgb = max(c, 0.);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.95, .05, smoothstep(.25,.95,wetness));')
      .replace('#include <normal_fragment_maps>', 'vec3 wn = normalize(normalize(vWN) + vec3(bump.x, 0., -bump.y)*.8); normal = normalize((viewMatrix*vec4(wn, 0.)).xyz);');
  };
  return m;
}

const cut = (src, size, from, w, h, across) => { const d = new Float32Array((w + 1) * (h + 1) * size); for (let j = 0; j <= h; j++) d.set(src.subarray((from + j * across) * size, (from + j * across + w + 1) * size), j * (w + 1) * size); return new THREE.BufferAttribute(d, size); };
const weave = (w, h) => { const ix = new Uint16Array(w * h * 6); let p = 0; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = j * (w + 1) + i, b = a + w + 1; ix.set([a, b, a + 1, a + 1, b, b + 1], p); p += 6; } return new THREE.BufferAttribute(ix, 1); };

/** The land inside the square, the road's own skin over it, and the plainer hills beyond. */
export function layLand(scene, G, mat, kind, { size, res }) {
  const n = res + 1, pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), lat = new Float32Array(n * n * 4), st = G.st, H = G.H;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, d = G.D[k], hx = (H[j * n + Math.min(res, i + 1)] - H[j * n + Math.max(0, i - 1)]) / (2 * st), hz = (H[Math.min(res, j + 1) * n + i] - H[Math.max(0, j - 1) * n + i]) / (2 * st), q = Math.hypot(hx, 1, hz);
    pos[k * 3] = i * st - size / 2; pos[k * 3 + 1] = H[k] - 0.7 * smooth(8.2, 6.6, d); pos[k * 3 + 2] = j * st - size / 2; nor[k * 3] = -hx / q; nor[k * 3 + 1] = 1 / q; nor[k * 3 + 2] = -hz / q; lat[k * 4] = d;
  }
  // In squares that share their points, so the ones out of view cost nothing.
  const Q = 38, ix = weave(Q, Q);
  for (let bj = 0; bj < res; bj += Q) for (let bi = 0; bi < res; bi += Q) {
    const g = new THREE.BufferGeometry(), from = bj * n + bi; g.setAttribute('position', cut(pos, 3, from, Q, Q, n)); g.setAttribute('normal', cut(nor, 3, from, Q, Q, n)); g.setAttribute('kind', cut(kind, 3, from, Q, Q, n)); g.setAttribute('lat', cut(lat, 4, from, Q, Q, n)); g.setIndex(ix);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = m.castShadow = true; m.matrixAutoUpdate = false; scene.add(m);
  }
  // The road's skin: fine across, a row every metre.
  const half = [0, 0.7, 1.5, 2.4, 3.3, 4.1, 4.7, 5.1, 5.5, 5.9, 6.4, 7.2, 8.4, WIDE], X = [...half.slice(1).reverse().map((x) => -x), ...half], W = X.length - 1, R = 1536, RP = new Float32Array((R + 1) * (W + 1) * 3), RL = new Float32Array((R + 1) * (W + 1) * 4), RK = new Float32Array((R + 1) * (W + 1) * 3), RI = new Uint32Array(R * W * 6); let p = 0;
  for (let j = 0; j <= R; j++) { const s = j / R * LENGTH; for (let i = 0; i <= W; i++) { const k = j * (W + 1) + i, q = skin(G, s, X[i]); if (i === 0 || i === W) q.p.y -= 0.12; RP.set([q.p.x, q.p.y, q.p.z], k * 3); RL.set([X[i], s, q.r.x, q.r.z], k * 4); RK[k * 3] = kindAt(kind, G, size, q.p.x, q.p.z, 0); if (i < W && j < R) { RI.set([k, k + 1, k + W + 1, k + W + 1, k + 1, k + W + 2], p); p += 6; } } }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(RP, 3)); rg.setIndex(new THREE.BufferAttribute(RI, 1)); rg.computeVertexNormals(); const RN = rg.attributes.normal.array;
  for (let i = 0; i <= W; i++) for (let c = 0; c < 3; c++) { const a = i * 3 + c, b = (R * (W + 1) + i) * 3 + c; RN[a] = RN[b] = (RN[a] + RN[b]) / 2; }
  // Out on the bank the light must fall as on the land it lies on.
  const v = new THREE.Vector3(); for (let j = 0; j <= R; j++) for (let i = 0; i <= W; i++) { const e = smooth(6, 8, Math.abs(X[i])); if (!e) continue; const k = (j * (W + 1) + i) * 3, x = RP[k], z = RP[k + 2]; v.set(-(G.h(x + st, z) - G.h(x - st, z)) / (2 * st), 1, -(G.h(x, z + st) - G.h(x, z - st)) / (2 * st)).normalize(); for (let c = 0; c < 3; c++) RN[k + c] = lerp(RN[k + c], v.getComponent(c), e); }
  const rows = 48, rix = weave(W, rows); { const a = rix.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } }
  for (let j = 0; j < R; j += rows) { const g = new THREE.BufferGeometry(), from = j * (W + 1); g.setAttribute('position', cut(RP, 3, from, W, rows, W + 1)); g.setAttribute('normal', cut(RN, 3, from, W, rows, W + 1)); g.setAttribute('kind', cut(RK, 3, from, W, rows, W + 1)); g.setAttribute('lat', cut(RL, 4, from, W, rows, W + 1)); g.setIndex(rix); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); }
  // Beyond the square.
  { const E = 1500, c = 84, u = 2 * E / c, m = c + 1, P = new Float32Array(m * m * 3), A = new Float32Array(m * m * 4), K = new Float32Array(m * m * 3), ix = []; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const x = i * u - E, z = j * u - E, k = j * m + i; P.set([x, outer(x, z) - (Math.max(Math.abs(x), Math.abs(z)) < size / 2 - u ? 14 : 0), z], k * 3); A[k * 4] = 60; if (i < c && j < c && Math.max(Math.abs(x + u / 2), Math.abs(z + u / 2)) > size / 2 - 2.6 * u) ix.push(k, k + m, k + 1, k + 1, k + m, k + m + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('lat', new THREE.BufferAttribute(A, 4)); g.setAttribute('kind', new THREE.BufferAttribute(K, 3)); g.setIndex(ix); g.computeVertexNormals(); const o = new THREE.Mesh(g, mat); o.matrixAutoUpdate = false; o.frustumCulled = false; scene.add(o); }
}
const kindAt = (kind, G, size, x, z, c) => { const n = Math.round(size / G.st) + 1, i = clamp(Math.round((x + size / 2) / G.st), 0, n - 1), j = clamp(Math.round((z + size / 2) / G.st), 0, n - 1); return kind[(j * n + i) * 3 + c]; };
/** The land past the square: the same hills carried on, rising towards the mountains, and open water to the south. */
export function outer(x, z) {
  const r = Math.hypot(x, z), up = smooth(430, 1100, r) * smooth(0.55, -0.1, z / Math.max(r, 1));
  return wild(x, z) + (fbm(x * 0.07, z * 0.07, 2) - 0.5) * 2.4 + up * (fbm(x * 0.0042 + 11, z * 0.0042 + 5, 4) - 0.2) * 190;
}

/** Height, distance from the road and how thickly things grow, for the graphics chip to look up. */
export function groundMap(G, grows, { size, res }) {
  const n = res + 1, d = new Float32Array(n * n * 4); for (let k = 0; k < n * n; k++) d.set([G.H[k], G.D[k], grows[k], 0], k * 4);
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; t.size = size; return t;
}

/** Shader words for reading that map: height, distance from the road, growth. */
export const lookUp = (map) => `vec3 look(vec2 p){ vec2 f = (p + ${(map.size / 2).toFixed(1)})/${(map.size / (map.image.width - 1)).toFixed(4)}; ivec2 i = ivec2(floor(f)); vec2 k = fract(f); return mix(mix(texelFetch(hT,i,0).xyz, texelFetch(hT,i+ivec2(1,0),0).xyz, k.x), mix(texelFetch(hT,i+ivec2(0,1),0).xyz, texelFetch(hT,i+ivec2(1,1),0).xyz, k.x), k.y); }`;

/** A carpet of small things that travels with the camera: the same few thousand, always the ones close by. */
export function carpet(map, tex, geometry, count, { mat, reach, near = 5.5, body, wind = 1 }) {
  if (!geometry.attributes.normal) geometry.computeVertexNormals(); const g = new THREE.InstancedBufferGeometry(), r = rng(count + 5), A = new Float32Array(count * 4); g.index = geometry.index; for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]);
  const side = Math.ceil(Math.sqrt(count)); for (let i = 0; i < count; i++) A.set([((i % side) + r()) / side, (Math.floor(i / side) + r()) / side, r() * 6.283, r()], i * 4);
  for (let i = count - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); for (let c = 0; c < 4; c++) { const t = A[i * 4 + c]; A[i * 4 + c] = A[j * 4 + c]; A[j * 4 + c] = t; } }
  g.setAttribute('seat', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = count;
  const mid = { value: new THREE.Vector3() }, eye = { value: new THREE.Vector3() };
  mat.onBeforeCompile = (h) => {
    Object.assign(h.uniforms, { hT: { value: map }, nt: { value: tex }, uT: time, uC: mid, uE: eye });
    h.vertexShader = h.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 seat; uniform highp sampler2D hT; uniform sampler2D nt; uniform float uT; uniform vec3 uC, uE; varying vec3 vG; varying float vH;
      ${PATCH} ${CLOUDS}
      ${lookUp(map)}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(sin(seat.z)*.25, 1., cos(seat.z)*.25));')
      .replace('#include <begin_vertex>', `
      float T = uC.z; vec2 base = seat.xy*T, at0 = base + T*floor((uC.xy - base)/T + .5); vec3 gh = look(at0);
      vec4 n1 = textureLod(nt, at0*.175, 0.), n2 = textureLod(nt, at0*.0113, 0.); float away = distance(at0, uE.xz), size = 1., keep = step(${near.toFixed(2)} + (n1.r-.5)*1.4, gh.y)*step(.02 + seat.w, gh.z); vec3 transformed = position; float gust = texture2D(nt, at0*.012 - uT*vec2(.045,.02)).g;
      ${body}
      float ca = cos(seat.z), sa = sin(seat.z); transformed.xz = mat2(ca, -sa, sa, ca)*transformed.xz; float lift = max(transformed.y, 0.);
      size *= keep*smoothstep(${(reach * 0.5).toFixed(1)}*2., ${(reach * 0.66).toFixed(1)}, away); transformed *= size;
      transformed.xz += ${(0.62 * wind).toFixed(3)}*lift*lift*(gust*1.6 - .35 + .22*sin(uT*3.1 + at0.x*.8 + at0.y*.5))*vec2(.9,.42);
      transformed += vec3(at0.x, gh.x - .03, at0.y); if (size < .01) transformed = vec3(0., -900., 0.);`);
    h.fragmentShader = h.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG; varying float vH;').replace('#include <color_fragment>', 'diffuseColor.rgb *= vG;').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false;
  m.follow = (cam, dir, share, wide = 1) => { const T = reach * 1.38 * wide; mid.value.set(cam.x + dir.x * T * 0.4, cam.z + dir.z * T * 0.4, T); eye.value.copy(cam); g.instanceCount = Math.max(1, Math.round(count * share)); m.visible = share > 0; };
  return m;
}

export function grassTuft(seed = 3, blades = 7, wide = 1) {
  const q = rng(seed), P = [], C = [], I = [];
  for (let i = 0; i < blades; i++) {
    const a = q() * 6.283, R = Math.sqrt(q()) * 0.3, x = Math.cos(a) * R, z = Math.sin(a) * R, H = 0.22 + q() * 0.30, lean = 0.06 + q() * 0.2, la = a + (q() - 0.5) * 2, w = (0.011 + q() * 0.009) * wide, sa = q() * 6.283, k = P.length / 3;
    for (const t of [0, 0.55]) for (const e of [-1, 1]) { const W = w * (1 - t * 0.3); P.push(x + Math.cos(la) * lean * t * t + Math.cos(sa) * W * e, H * t, z + Math.sin(la) * lean * t * t + Math.sin(sa) * W * e); C.push(t); }
    P.push(x + Math.cos(la) * lean, H, z + Math.sin(la) * lean); C.push(1); I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3, k + 2, k + 4, k + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('up', new THREE.Float32BufferAttribute(C, 1)); g.setIndex(I); return g;
}
