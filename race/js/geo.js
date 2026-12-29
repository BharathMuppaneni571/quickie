import * as THREE from '../../shared/vendor/three.js';
export { THREE };
export const rng = (s) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const T = new Float32Array(65536); { const r = rng(91); for (let i = 0; i < T.length; i++) T[i] = r(); }
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y); let u = x - xi, v = y - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = T[((yi & 255) << 8) + (xi & 255)], b = T[((yi & 255) << 8) + ((xi + 1) & 255)], c = T[(((yi + 1) & 255) << 8) + (xi & 255)], d = T[(((yi + 1) & 255) << 8) + ((xi + 1) & 255)];
  return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v;
}
export const fbm = (x, y, n = 4) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < n; i++) { s += a * noise(x, y); t += a; x = x * 2.03 + 17.1; y = y * 2.03 + 5.7; a *= 0.5; } return s / t; };

/** Join coloured parts into one geometry: each part is [geometry, colour, matrix?]. */
export function join(parts) {
  let n = 0, m = 0; const list = parts.map(([g, c, mat]) => { g = g.clone(); if (mat) g.applyMatrix4(mat); if (!g.index) { const k = g.attributes.position.count; g.setIndex([...Array(k).keys()]); } n += g.attributes.position.count; m += g.index.count; return [g, c]; });
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), U = new Float32Array(n * 2), I = new Uint32Array(m); let o = 0, q = 0; const col = new THREE.Color();
  for (const [g, c] of list) {
    const k = g.attributes.position.count; P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) U.set(g.attributes.uv.array, o * 2);
    if (g.attributes.color && c === undefined) C.set(g.attributes.color.array, o * 3); else { const f = typeof c === 'function' ? c : null; if (!f) col.set(c ?? '#fff'); for (let i = 0; i < k; i++) { if (f) col.copy(f(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i))); C[(o + i) * 3] = col.r; C[(o + i) * 3 + 1] = col.g; C[(o + i) * 3 + 2] = col.b; } }
    const ix = g.index.array; for (let i = 0; i < ix.length; i++) I[q + i] = ix[i] + o; o += k; q += ix.length;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}
export const at = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
export const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
export const texture = (c, repeat = true) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };

/* Haze that thickens low in the valley and warms towards the sun, for every material at once.
   Three applies fog after tone mapping; here the light is hazed first, then toned and graded. */
const C = THREE.ShaderChunk;
C.fog_pars_vertex = `#ifdef USE_FOG
 varying vec3 vAir;
#endif`;
C.fog_vertex = `#ifdef USE_FOG
 vAir = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;
#endif`;
C.fog_pars_fragment = `#ifdef USE_FOG
 varying vec3 vAir; uniform vec3 fogColor; uniform float fogDensity;
#endif`;
const toned = `
#if defined( TONE_MAPPING )
 gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif
 gl_FragColor = linearToOutputTexel( gl_FragColor );`;
C.tonemapping_fragment = C.colorspace_fragment = '';
C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
  vec3 g = pow( ACESFilmicToneMapping( color ), vec3( .4545 ) );
  g = max( mix( vec3( dot( g, vec3( .3, .59, .11 ) ) ), g, 1.1 ), 0. ); g = mix( g, g * g * ( 3. - 2. * g ), .22 );
  return pow( g, vec3( 2.2 ) ); }`);
export const TONE = toned;
export function setAir(sunDir, haze, low) {
  const v = (a) => `vec3(${a.map((x) => x.toFixed(4)).join(',')})`;
  C.fog_fragment = `#ifdef USE_FOG
   float airD = length(vAir); vec3 airV = vAir / max(airD, 0.001);
   float wy = cameraPosition.y + vAir.y;
   float thick = fogDensity * (1.0 + ${low.toFixed(2)} * exp(-max(wy, 0.0) * 0.045));
   float airF = 1.0 - exp(-airD * thick);
   float toSun = pow(max(dot(airV, ${v(sunDir.toArray())}), 0.0), 5.0);
   vec3 airC = mix(fogColor, ${v([haze.r, haze.g, haze.b])}, toSun);
   gl_FragColor.rgb = mix(gl_FragColor.rgb, airC, clamp(airF, 0.0, 1.0));
  #endif${toned}`;
}
