// The rock of the high pass: one picture of broken stone, made here, and the bands of colour that run through the hills.

import { THREE, clamp, lerp, rng } from './geo.js';

/** Broken stone that repeats without a seam. Red: light and dark; green and blue: how it tips; alpha: long thin cracks. */
let made = null;
export function stoneTexture() {
  if (made) return made;
  const n = 512, H = new Float32Array(n * n), A = new Float32Array(n * n), r = rng(77);
  // Flat faces, each tipped its own way, in three sizes: the way stone splits.
  const facets = (cx, cy, high, tip, gap) => {
    const C = Array.from({ length: cx * cy }, () => [r() * 0.8 + 0.1, r() * 0.8 + 0.1, (r() - 0.5) * tip, (r() - 0.5) * tip, r()]);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const X = x / n * cx, Y = y / n * cy, i = Math.floor(X), j = Math.floor(Y); let a = 9, b = 9, best = 0;
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const c = C[((j + q + cy) % cy) * cx + (i + p + cx) % cx], dx = X - i - p - c[0], dy = Y - j - q - c[1], d = Math.max(Math.abs(dx * 0.92 + dy * 0.3), Math.abs(dy * 0.95 - dx * 0.25)) * 0.6 + Math.hypot(dx, dy) * 0.4; if (d < a) { b = a; a = d; best = c[4] + dx * c[2] + dy * c[3]; } else if (d < b) b = d; }
      high(y * n + x, best, clamp((b - a) / gap));
    }
  };
  facets(5, 9, (k, h, e) => { H[k] += h * 1.0 - (1 - e) * 0.16; }, 1.5, 0.07);
  facets(13, 23, (k, h, e) => { H[k] += h * 0.46 - (1 - e) * 0.10; }, 1.5, 0.10);
  facets(37, 53, (k, h, e) => { H[k] += h * 0.17 - (1 - e) * 0.05; }, 1.4, 0.2);
  facets(6, 7, (k, h, e) => { A[k] = e; }, 0, 0.035);
  const d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = y * n + x, h = H[k] + r() * 0.05, dx = H[y * n + (x + 1) % n] - H[y * n + (x + n - 1) % n], dy = H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x], hollow = (H[((y + 5) % n) * n + x] + H[((y + n - 5) % n) * n + x] + H[y * n + (x + 5) % n] + H[y * n + (x + n - 5) % n]) / 4 - H[k]; d.set([255 * clamp(0.22 + h * 0.42 - hollow * 0.9), 255 * clamp(0.5 - dx * 1.5), 255 * clamp(0.5 - dy * 1.5), 255 * A[k]], k * 4); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return made = t;
}

/** Shader words. `strata`: the colour of the beds at a point, which lean, swell, pinch out and break off; `split`: the stone's own faces. */
export const ROCK = `uniform sampler2D tK;
  vec3 strata(vec3 p, vec3 dx, vec3 dy, float bend, float patchy, out float step1){
    vec3 lean = vec3(.17, 1., -.11); float y = dot(p, lean) + (bend-.5)*20., s = dot(p.xz, vec2(.0016,-.0023)); vec2 u = vec2(y*.0105, s), ux = vec2(dot(dx,lean)*.0105, 0.), uy = vec2(dot(dy,lean)*.0105, 0.);
    vec4 a = textureGrad(nt, u, ux, uy), b = textureGrad(nt, u*vec2(4.3,2.1) + .37, ux*4.3, uy*4.3), c = textureGrad(nt, u*vec2(4.3,2.1) + vec2(.382,.37), ux*4.3, uy*4.3); step1 = (c.g-b.g)*3.4;
    vec3 k = mix(vec3(.41,.275,.145), vec3(.330,.190,.140), smoothstep(.40,.56,a.r)); k = mix(k, vec3(.215,.190,.200), smoothstep(.55,.70,a.g + (patchy-.5)*.35)); k = mix(k, vec3(.47,.395,.295), smoothstep(.56,.68,b.g)*.75); k = mix(k, vec3(.150,.115,.100), smoothstep(.42,.30,b.g)*.62);
    return mix(k, vec3(dot(k, vec3(.36,.5,.14)))*vec3(1.10,1.,.90), .12 + .25*patchy)*(.80 + .42*smoothstep(.3,.7,b.r));
  }
  vec4 split(vec3 p, vec3 dx, vec3 dy, vec3 n, float k){
    vec2 w = pow(abs(n.xz), vec2(4.)) + .0001; w /= w.x + w.y; vec4 a = vec4(0.), b = vec4(0.);
    vec2 wide = vec2(.6,1.)*k; vec3 o = p; o.y += p.x*.12 - p.z*.09; if (w.x > .02) a = textureGrad(tK, o.zy*wide, dx.zy*wide, dy.zy*wide); if (w.y > .02) b = textureGrad(tK, o.xy*wide + .5, dx.xy*wide, dy.xy*wide);
    return vec4(a.r*w.x + b.r*w.y, (b.g-.5)*w.y, (a.b-.5)*w.x + (b.b-.5)*w.y, (a.g-.5)*w.x);
  }`;

/** What cliffs, the crag and big stones are made of. Points are world points, so the beds run on from one to the next. */
export function rockMaterial(tex, M, { beds = 1, tone = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.94, envMapIntensity: 0.6, vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.nt = { value: tex }; s.uniforms.tK = { value: stoneTexture() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vOut;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      vAt = (instanceMatrix*vec4(position,1.)).xyz; vOut = mat3(instanceMatrix)*(normal/vec3(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz)));
      #else
      vAt = position; vOut = normal;
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt, vOut; uniform sampler2D nt; vec3 push; float lieK;\n${ROCK}`).replace('#include <color_fragment>', `
      vec3 up1 = normalize(vOut), ax = dFdx(vAt), ay = dFdy(vAt); vec4 nB = texture2D(nt, vAt.xz*.0113), nA = texture2D(nt, vAt.xz*.17 + vAt.y*.11), nS = texture2D(nt, vec2(vAt.x+vAt.z, vAt.y*.12)*.045); float step1;
      vec3 bed = strata(vAt, ax, ay, nB.g, nB.b, step1); vec4 big = split(vAt, ax, ay, up1, .062), small = split(vAt, ax, ay, up1, .27);
      vec3 rk = bed*${tone.toFixed(2)}*(.62 + .68*big.r)*(.60 + .76*small.r)*(.86 + .24*nS.g); rk = mix(rk, rk*vec3(.62,.60,.62), smoothstep(.60,.72,nS.b)*(1.-abs(up1.y))*.7);
      rk = mix(rk, vec3(.33,.265,.19)*(.75+.5*nA.g), smoothstep(.62,.86,up1.y + (nA.r-.5)*.3)*.8); push = (big.yzw*1.25 + small.yzw*.9); push.y += step1*(1.-abs(up1.y));
      ${M.wet ? 'rk *= .62;' : ''} lieK = ${M.snow ? 'smoothstep(.40,.62, up1.y + push.y*.35 + (nA.g-.5)*.3)' : 'smoothstep(84.,118., vAt.y + (nB.r-.5)*30.)*smoothstep(.52,.68, up1.y + push.y*.3 + (nA.g-.5)*.25)'}; rk = mix(rk, vec3(.66,.70,.77)*(.9+.2*nA.r), lieK); push *= 1.-lieK*.75;
      diffuseColor.rgb = rk*vColor.rgb;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = ${M.wet ? '.42 + .3*small.r' : '.94'};`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix*vec4(normalize(up1 + push), 0.)).xyz);');
  };
  m.customProgramCacheKey = () => `rock${M.snow}${M.wet}${tone}`; return m;
}
