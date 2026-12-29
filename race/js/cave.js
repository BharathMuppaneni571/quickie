// What the underground is made of: carved rock, brick and tile, roads, crystal and still water, and lamplight worked out
// once for every corner and kept there, since a phone can't afford two hundred lamps.

import { THREE, TONE, clamp, lerp, smooth } from './geo.js';
import { time } from './ground.js';

const V = THREE.Vector3, C = (h) => new THREE.Color(h);

/* ---- Pictures made here: which way the surface leans (two channels), how high it stands, and a tone. ---- */

const hash = (a, b, s) => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(s, 974711); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const soft = (x, y, f, s) => { const X = x * f, Y = y * f, i = Math.floor(X), j = Math.floor(Y); let u = X - i, v = Y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const h = (a, b) => hash(((a % f) + f) % f, ((b % f) + f) % f, s); return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v); };
function relief(n, steep, f) {
  const H = new Float32Array(n * n), d = new Uint8Array(n * n * 4), o = [0, 0];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { f(x / n, y / n, o); H[y * n + x] = o[0]; d[(y * n + x) * 4 + 2] = 255 * clamp(o[0]); d[(y * n + x) * 4 + 3] = 255 * clamp(o[1]); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = y * n + x, a = (H[y * n + (x + n - 1) % n] - H[y * n + (x + 1) % n]) * steep, b = (H[((y + n - 1) % n) * n + x] - H[((y + 1) % n) * n + x]) * steep, l = 1 / Math.hypot(a, b, 1); d[k * 4] = 127.5 + 127.5 * a * l; d[k * 4 + 1] = 127.5 + 127.5 * b * l; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
/** Broken rock: blocks that each lean their own way, with cracks between, and smaller ones on them. */
const blocks = (x, y, f, s, out) => { const X = x * f, Y = y * f, i = Math.floor(X), j = Math.floor(Y); let a = 9, b = 9, h = 0, all = 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const I = (((i + p) % f) + f) % f, J = (((j + q) % f) + f) % f, dx = X - i - p - hash(I, J, s), dy = Y - j - q - hash(I, J, s + 1), d = Math.abs(dx + dy * 0.3) * 0.5 + Math.hypot(dx, dy) * 0.7, w = Math.exp(-d * 19); h += w * (hash(I, J, s + 2) + dx * (hash(I, J, s + 3) - 0.5) * 2 + dy * (hash(I, J, s + 4) - 0.5) * 2); all += w; if (d < a) { b = a; a = d; } else if (d < b) b = d; } out[0] = h / all; out[1] = b - a; };
const rockPicture = () => { const A = [0, 0], B = [0, 0], D = [0, 0]; return relief(512, 10, (u, v, o) => {
  const wx = u + (soft(u, v, 5, 1) - 0.5) * 0.09 + (soft(u, v, 23, 2) - 0.5) * 0.016, wy = v + (soft(u, v, 5, 3) - 0.5) * 0.09 + (soft(u, v, 23, 4) - 0.5) * 0.016; blocks(wx, wy, 4, 11, A); blocks(wx + 0.3, wy, 10, 31, B); blocks(wx, wy + 0.2, 25, 51, D);
  const grain = soft(u, v, 90, 5) * 0.5 + soft(u, v, 200, 6) * 0.5, open = smooth(0.45, 0.75, soft(u, v, 6, 12)), c = 1 - open * 0.42 * (1 - smooth(0, 0.07, A[1]));
  o[0] = (0.10 + 0.46 * A[0] + 0.25 * B[0] + 0.11 * D[0]) * c + grain * 0.05; o[1] = 0.12 + 0.30 * A[0] + 0.22 * B[0] + 0.22 * soft(u, v, 7, 7) + grain * 0.30; }); };
/** Bricks, eight to a row, every other row set half over. */
const brickPicture = () => relief(512, 5, (u, v, o) => { const r = Math.floor(v * 16), x = u * 5 + (r % 2) * 0.5, i = Math.floor(x) % 5, fx = x - Math.floor(x), fy = v * 16 - r, e = Math.min(Math.min(fx, 1 - fx) * 3.2, Math.min(fy, 1 - fy)) + (soft(u, v, 60, 3) - 0.5) * 0.10, g = soft(u, v, 128, 5); o[0] = smooth(0.05, 0.19, e) * (0.62 + 0.2 * hash(i, r, 7)) + g * 0.12; o[1] = 0.15 + 0.6 * hash(i, r, 9) + 0.25 * g; });
/** Glazed wall tiles. */
const tilePicture = () => relief(256, 3.2, (u, v, o) => { const x = u * 4, y = v * 8, fx = x - Math.floor(x), fy = y - Math.floor(y), e = Math.min(Math.min(fx, 1 - fx) * 2, Math.min(fy, 1 - fy)); o[0] = smooth(0.02, 0.075, e) * 0.8 + (hash(Math.floor(x), Math.floor(y), 3) - 0.5) * 0.02; o[1] = 0.5 + 0.5 * hash(Math.floor(x), Math.floor(y), 5); });

/* ---- Lamplight. ---- */

/** Every light of the place. `lit` adds up what reaches a point that faces n, and says where most of it comes from. */
export class Lamps {
  constructor() { this.list = []; this.cells = new Map(); }
  /** colour, strength, how far it reaches in metres; `aim` narrows it to a cone: [x, y, z, how narrow]; a `hat` over the
   *  lamp keeps most of it off the roof. */
  add(p, colour, k, reach, aim = null, hat = false) {
    const c = C(colour), o = { x: p.x, y: p.y, z: p.z, r: c.r * k, g: c.g * k, b: c.b * k, w: reach, aim, hat }; this.list.push(o);
    for (let i = Math.floor((p.x - reach) / 12); i <= Math.floor((p.x + reach) / 12); i++) for (let j = Math.floor((p.z - reach) / 12); j <= Math.floor((p.z + reach) / 12); j++) { const q = `${i},${j}`; (this.cells.get(q) || this.cells.set(q, []).get(q)).push(o); }
  }
  lit(x, y, z, nx, ny, nz, out) {
    let r = 0, g = 0, b = 0, dx = 0, dy = 0, dz = 0, all = 0; const near = this.cells.get(`${Math.floor(x / 12)},${Math.floor(z / 12)}`);
    if (near) for (const o of near) {
      const ax = o.x - x, ay = o.y - y, az = o.z - z, d2 = ax * ax + ay * ay + az * az, w2 = o.w * o.w; if (d2 > w2) continue;
      const d = Math.sqrt(d2) + 1e-4, lx = ax / d, ly = ay / d, lz = az / d, f = 1 - d2 / w2; let k = f * f / (1 + d2 * 0.10) * Math.max(0, (nx * lx + ny * ly + nz * lz + 0.22) / 1.22); if (k <= 0) continue;
      if (o.aim) { const a = o.aim, q = -(lx * a[0] + ly * a[1] + lz * a[2]); k *= clamp((q - a[3]) / (1 - a[3])); }
      if (o.hat) k *= 0.16 + 0.84 * smooth(-0.30, 0.30, ly);
      const L = k * (o.r + o.g + o.b); r += k * o.r; g += k * o.g; b += k * o.b; dx += lx * L; dy += ly * L; dz += lz * L; all += L;
    }
    out[0] = r; out[1] = g; out[2] = b; const l = Math.hypot(dx, dy, dz) + 1e-5; out[3] = dx / l; out[4] = dy / l; out[5] = dz / l; out[6] = all ? l / all : 0; return out;
  }
  /** Give a finished geometry its light. `rest(i, ny)` is what is there anyway at its i-th point: light and the colour of the air. */
  bake(g, rest) {
    const P = g.attributes.position.array, Q = g.attributes.normal.array, n = P.length / 3, L = new Float32Array(n * 3), D = new Int8Array(n * 4), A = new Uint8Array(n * 3), o = new Float32Array(7);
    for (let i = 0; i < n; i++) { const a = i * 3, q = rest(i, Q[a + 1]), dark = g.shade ? g.shade[i] : 1; this.lit(P[a], P[a + 1], P[a + 2], Q[a], Q[a + 1], Q[a + 2], o); for (let c = 0; c < 3; c++) { L[a + c] = (o[c] + q[c]) * dark; D[i * 4 + c] = o[3 + c] * 127; A[a + c] = Math.sqrt(q[3 + c]) * 255; } D[i * 4 + 3] = o[6] * 127; }
    g.setAttribute('lit', new THREE.BufferAttribute(L, 3)); g.setAttribute('dom', new THREE.BufferAttribute(D, 4, true)); g.setAttribute('air', new THREE.BufferAttribute(A, 3, true)); return g;
  }
}

/* ---- Materials. ---- */

/** What all of them know: where your headlights are, how thick the air is. */
export const shared = () => ({ uHead: { value: new V() }, uAim: { value: new V(0, 0, 1) }, uLamp: { value: C('#ffe0b0') }, uFog: { value: 0.01 }, uHaze: { value: C('#000') }, uT: time });
const HEADV = `attribute vec3 lit, air; attribute vec4 dom; varying vec3 vP, vN, vLit, vAir; varying vec4 vDom;`;
const HEADF = `varying vec3 vP, vN, vLit, vAir; varying vec4 vDom; uniform vec3 uHead, uAim, uLamp, uHaze; uniform float uFog, uT;
  vec3 beams(vec3 n){ vec3 l = uHead - vP; float d = length(l); l /= d; float c = dot(-l, uAim); return uLamp*(smoothstep(.70,.98,c)*max(dot(n,l),0.)*smoothstep(3.,12.,d)/(1.+d*d*.0030) + .16*exp(-d*d*.012)*(.55+.45*n.y)); }
  /* How a small bump takes the light, against the wide face it sits on. */
  float relief(vec3 n, vec3 N){ float a = max(dot(n, vDom.xyz), 0.), b = max(dot(N, vDom.xyz), .30); return mix(1., clamp(a/b, 0., 1.9), vDom.w*.78); }
  vec4 done(vec3 c){ float D = length(vP - cameraPosition), F = 1.-exp(-D*uFog); vec3 far = mix(vAir*vAir, uHaze, .35); return vec4(mix(c, far, F), 1.); }
  float gleam(vec3 n, vec3 V, float p){ return pow(max(dot(n, normalize(vDom.xyz + V)), 0.), p)*vDom.w; }`;
const END = `${TONE} }`;
/* Rows of lamps overhead, seen in anything that shines: r is the way the eye bounces, in road terms. uRow: half the gap
   between rows, height, metres from lamp to lamp, half a lamp's length. */
const ROWS = `uniform vec4 uRow; uniform vec3 uRowC; varying vec3 vAt, vWay;
  vec3 inRoad(vec3 r){ vec3 t = normalize(vWay), s = normalize(vec3(-t.z,0.,t.x)); return vec3(dot(r,s), r.y, dot(r,t)); }
  vec3 rows(vec3 w, float rough){ vec3 r = inRoad(w); float up = max(r.y, .015), k = (uRow.y - vAt.y)/up; vec2 h = vec2(vAt.x + r.x*k, vAt.z + r.z*k); float b = .10 + rough*k, x = abs(abs(h.x) - uRow.x), z = abs(mod(h.y, uRow.z) - uRow.z*.5) - uRow.w, zb = b*2.2;
    float a = smoothstep(.22+b, .22-b*.5, x)*(.22/(.22+b*.5)), c = smoothstep(zb, -zb, z), flatz = min(1., 2.*uRow.w/uRow.z + .12); c = mix(c, flatz, smoothstep(.25, 1.2, zb/uRow.z)); return uRowC*a*c*smoothstep(0.,.03,r.y)*exp(-k*.010); }`;

export function makeLooks(nt, L, env) {
  const rock = rockPicture(), brick = brickPicture(), tile = tilePicture(), S = (o) => new THREE.ShaderMaterial({ fog: false, ...o, uniforms: { ...env, nt: { value: nt }, ...o.uniforms } });
  // Rock is read from the two sides it faces most, so nothing stretches and no seam shows.
  const stone = S({ side: THREE.DoubleSide, uniforms: { rk: { value: rock }, tV: { value: L.tV } },
    vertexShader: `${HEADV} attribute vec3 color; attribute vec4 sort; varying vec3 vC; varying vec4 vK; void main(){ vP = position; vN = normal; vLit = lit; vAir = air; vDom = dom; vC = color; vK = sort; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: `${HEADF} varying vec3 vC; varying vec4 vK; uniform sampler2D rk, nt, tV;
      void main(){ vec3 N = normalize(vN), eye = cameraPosition - vP; float D = length(eye); vec3 V = eye/D, a = abs(N); vec3 q = vP*.21, dx = dFdx(q), dy = dFdy(q);
        // The two strongest of the three sides.
        vec3 w = a*a*a; float lo = min(w.x, min(w.y, w.z)); w = max(w - lo, 0.); w /= w.x + w.y + w.z + 1e-4; vec4 X = vec4(.5,.5,.5,.5), Y = X, Z = X;
        if (w.x > .02) X = textureGrad(rk, q.zy, dx.zy, dy.zy); if (w.y > .02) Y = textureGrad(rk, q.xz + .37, dx.xz, dy.xz); if (w.z > .02) Z = textureGrad(rk, q.xy + .71, dx.xy, dy.xy);
        vec3 b = w.x*vec3(0., X.y-.5, X.x-.5) + w.y*vec3(Y.x-.5, 0., Y.y-.5) + w.z*vec3(Z.x-.5, Z.y-.5, 0.); float h = dot(w, vec3(X.z,Y.z,Z.z)), tone = dot(w, vec3(X.w,Y.w,Z.w)); vec2 u2 = vec2(vP.x+vP.z, vP.y*1.6 + vP.x*.4); vec4 big = texture2D(nt, u2*.013), mid = texture2D(nt, u2*.06);
        float near = 1.-smoothstep(30.,110.,D); vec3 cutN = normalize(cross(dFdx(vP), dFdy(vP))); cutN *= sign(dot(cutN, N)); N = normalize(mix(N, cutN, .26)); vec3 n = normalize(N + b*1.4*near);
        // Layers in the rock, and rust and damp that ran down it.
        float bed = sin(vP.y*2.1 + big.r*9. + mid.g*3.); vec3 c = vC*(.38 + 1.15*tone)*(.72 + .56*mid.r)*mix(.84, 1.16, smoothstep(-.4,.6,bed)); c = mix(c, c*vec3(1.28,.94,.68), smoothstep(.50,.72,big.g)*.6); c *= mix(.55, 1.06, smoothstep(.06,.36,h));
        float floorA = vK.w*smoothstep(.55,.85,N.y); if (floorA > .01) { vec3 v = texture2D(tV, vP.xz*.8).rgb; c = mix(c, v*vC*3.4*(.6+.7*mid.r), floorA*.85); }
        float wet = vK.z*smoothstep(.30,.66, big.b + (mid.a-.5)*.5); c *= 1.-.45*wet;
        float moss = smoothstep(.36,.60, vK.x*(.52 + .62*max(N.y,-.1)) + (mid.g-.5)*.8 + (tone-.5)*.5 - .08)*step(.01,vK.x); c = mix(c, mix(vec3(.030,.062,.012), vec3(.135,.200,.034), clamp(tone*.9 + (mid.b-.5)*.7 + (h-.4)*.6, 0., 1.)), moss); n = normalize(mix(n, N, moss*.55));
        vec3 light = vLit*relief(n, N), hd = beams(n); vec3 o = c*(light + hd);
        float sh = (.04 + .42*wet)*(1.-moss)*near; o += (vLit*gleam(normalize(mix(n, N, .35)), V, 22.) + hd*pow(max(dot(n, normalize(normalize(uHead-vP)+V)),0.), 30.)*.6)*sh*(.4+h);
        // Gold in the rock: thin veins that catch any light, more as you pass.
        if (vK.y > .01) { float vein = abs(texture2D(nt, u2*.031 + mid.rg*.05).b - .5), v2 = abs(texture2D(nt, u2*.052 + .3).g - .5); float g = (smoothstep(.013,.003,vein) + .8*smoothstep(.009,.002,v2))*smoothstep(.35,.6,big.a+.15)*vK.y; float tw = pow(max(dot(normalize(n + (vec3(X.x,Y.y,Z.x)-.5)*2.2), V), 0.), 5.); o = mix(o, vec3(1.,.60,.16)*(light+hd+.10)*(.30 + 1.9*tw), clamp(g,0.,1.)); }
        gl_FragColor = done(o); ${END}` });

  /** Brick, tile and plaster, laid along the road: uv in metres. sort: brick, tile, dirt from the floor up, wet. */
  const lining = (row) => S({ side: THREE.DoubleSide, uniforms: { bk: { value: brick }, tl: { value: tile }, uRow: { value: row.at }, uRowC: { value: row.c } },
    vertexShader: `${HEADV} attribute vec3 color, way, spot; attribute vec4 sort; varying vec3 vC, vAt, vWay; varying vec4 vK; varying vec2 vU; void main(){ vP = position; vN = normal; vLit = lit; vAir = air; vDom = dom; vC = color; vK = sort; vU = uv; vAt = spot; vWay = way; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: `${HEADF} ${ROWS} varying vec3 vC; varying vec4 vK; varying vec2 vU; uniform sampler2D bk, tl, nt;
      void main(){ vec3 N = normalize(vN), eye = cameraPosition - vP; float D = length(eye); vec3 V = eye/D, T = normalize(vWay), B = cross(N, T); float near = 1.-smoothstep(25.,90.,D); vec4 mid = texture2D(nt, vU*.09), big = texture2D(nt, vU*vec2(.017,.03)), run = texture2D(nt, vec2(vU.x*.55, vU.y*.045)); vec3 c = vC, n = N; float shine = .0, glaze = 0.;
        if (vK.x > .5) { vec4 b = texture2D(bk, vU*vec2(.55,.55)); n = normalize(N + (T*(b.x-.5) + B*(b.y-.5))*1.5*near); float m = smoothstep(.18,.42,b.z); c = mix(vec3(.17,.15,.125), c*(.45+1.0*b.w)*mix(vec3(1.),vec3(1.15,.86,.70),smoothstep(.45,.7,big.g)), m)*(.62+.72*mid.r); shine = .10; }
        else if (vK.y > .5) { vec4 b = texture2D(tl, vU*vec2(.62,.62)); n = normalize(N + (T*(b.x-.5) + B*(b.y-.5))*1.2*near); float m = smoothstep(.2,.6,b.z); c = mix(c*.42, c*(.72+.26*b.w)*(.80+.34*mid.r), m); glaze = m; }
        else { float seam = smoothstep(.05,.02, abs(mod(vU.x, 6.)-3.)); c *= (.50+.92*mid.r)*(.80+.4*big.g)*(1.-.45*seam); }
        // Soot and damp: streaks from above, and grime that thickens towards the floor.
        float grime = smoothstep(.45,.75, run.r)*.26*(1.-abs(N.y)) + vK.z*exp(-max(vAt.y,0.)*1.1)*.8*(.5+run.g); c *= 1.-clamp(grime,0.,.8); glaze *= 1.-clamp(grime*1.1,0.,.85);
        vec3 light = vLit*relief(n, N), hd = beams(n), o = c*(light + hd); o += vLit*gleam(n, V, 26.)*(shine + vK.w*.5)*near;
        if (glaze > .01) { float fr = .05 + .75*pow(1.-max(dot(n,V),0.), 4.); o += rows(reflect(-V, normalize(mix(N, n, .55))), .035)*fr*glaze + vAir*vAir*fr*glaze*1.6; }
        gl_FragColor = done(o); ${END}` });

  /** The road: earth, planks, tarmac or slabs. */
  const road = (kind, row) => S({ defines: { [kind]: 1 }, uniforms: { tV: { value: L.tV }, tVn: { value: L.tVn }, tD: { value: L.tD }, uRow: { value: row.at }, uRowC: { value: row.c } },
    vertexShader: `${HEADV} attribute vec3 way, spot; varying vec3 vAt, vWay; void main(){ vP = position; vN = normal; vLit = lit; vAir = air; vDom = dom; vAt = spot; vWay = way; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: `${HEADF} ${ROWS} uniform sampler2D tV, tVn, tD, nt; float h1(float n){ return fract(sin(n*12.9898)*43758.5453); }
      void main(){ vec3 N = normalize(vN), eye = cameraPosition - vP; float D = length(eye); vec3 V = eye/D; float l = vAt.x, al = abs(l), s = vAt.z, near = 1.-smoothstep(25.,80.,D), aL = max(fwidth(l),.004), aS = max(fwidth(s),.004); vec2 q = vP.xz; vec4 nA = texture2D(nt, q*.055), nB = texture2D(nt, q*.6), nC = texture2D(nt, q*.013); vec3 c, b = vec3(0.); float pool = 0., rough = .05;
        #ifdef EARTH
          float rut = exp(-pow((abs(l+.6)-.8)/.30,2.)) + .8*exp(-pow((abs(l-1.7)-.75)/.30,2.)), along = .6+.6*texture2D(nt, vec2(s*.04,.3)).g; vec3 v = texture2D(tV, q*1.15).rgb, d = texture2D(tD, q*.4).rgb; vec3 vn = texture2D(tVn, q*1.15).xyz*2.-1.; float loose = clamp(.80 - rut*along*.9 + (nB.g-.5)*1.2 + smoothstep(3.6,5.2,al)*.3, 0., 1.);
          loose *= .35 + .65*smoothstep(.35,.65,nA.a); c = mix(d*1.25, v*.95, loose)*(.72+.62*nA.g); b = vn*loose*near*.55; float damp = nA.b*.60 + nC.r*.26 + rut*.16; pool = smoothstep(.53,.62, damp)*smoothstep(5.6,4.4,al);
          c = mix(c, c*vec3(.55,.52,.50), smoothstep(.40,.56, damp)*.85); c = mix(vec3(dot(c, vec3(.3,.59,.11))), c, .72)*.92; rough = .02;
        #endif
        #ifdef PLANK
          // Boards laid across, none quite like the next, some of them mended with two short ones.
          float w = .29, k = floor(s/w), f = fract(s/w), aa = aS/w, r = h1(k), r2 = h1(k*1.7+3.), gap = smoothstep(.0, .06+aa, f)*smoothstep(1., .94-aa, f), far = smoothstep(.25,.9,aa); gap = mix(gap, .88, far); float cut = step(.55,r2)*smoothstep(.035+aL,.012,abs(l-(r-.5)*7.))*(1.-far); vec4 g = texture2D(nt, vec2(l*.10 + r*7., s*1.9 + r)), g2 = texture2D(nt, vec2(l*.55 + r*3., s*3.1)), g3 = texture2D(nt, vec2(l*.31, k*.37));
          c = mix(vec3(.135,.095,.060), vec3(.275,.215,.150), r*.55 + .55*g.r - .1)*(.45 + .75*g.g + .35*g2.a)*mix(1., .60, step(.86, r2)); c = mix(c, c*vec3(.78,.90,.80), smoothstep(.5,.7,g3.r)); float nail = smoothstep(.016+aL,.008,length(vec2(mod(al + .05*r,1.9)-.95, (abs(f-.5)-.22)*w)))*(1.-smoothstep(.01,.03,aL)); c *= mix(.12,1.,gap*(1.-cut))*(1.-.6*nail); c = mix(c, c*vec3(.62,.60,.60), exp(-pow((al-1.7)/.55,2.))*.6*g3.g*1.6); c *= mix(1., .55, smoothstep(4.4,5.6,al)*g3.b*1.4);
          b = vec3((g.r-.5)*.3, 0., 0.); float edge = (smoothstep(.06,.0,f)-smoothstep(.94,1.,f))*(1.-far); b += normalize(vec3(vWay.x,vWay.z,0.))*edge*.4; pool = (.16 + .55*smoothstep(.50,.66, nA.r))*gap; rough = .035;
        #endif
        #ifdef TAR
          vec3 chip = texture2D(tV, q*1.7).rgb; c = mix(vec3(.040,.041,.045), vec3(.072,.072,.075), nB.r*.5 + .5*exp(-pow((al-1.6)/.7,2.)))*(.6+.9*dot(chip,vec3(.9))); c *= mix(1.,.75,smoothstep(.55,.62,nC.g)); float worn = .25 + .75*smoothstep(.10,.50, nB.g*.6+nA.b*.5);
          float mark = smoothstep(.075+aL,.075,al)*smoothstep(0.,aS,4.-mod(s,10.)) + smoothstep(.08+aL,.08,abs(al-4.62)); c = mix(c, vec3(.80,.78,.70)*.85, clamp(mark,0.,1.)*worn);
          // An arrow on each lane now and then, pointing the way.
          float z = mod(s-20., 78.), x = abs(al-2.35), ar = z < 3.2 ? step(x,.11) : z < 5.2 ? step(x, (5.2-z)*.30) : 0.; c = mix(c, vec3(.82,.80,.74)*.85, ar*worn*step(l,99.)*(1.-smoothstep(.06,.3,aL)*.5)); pool = .30 + .35*smoothstep(.42,.66,nA.r); rough = .010 + .022*nB.r;
        #endif
        #ifdef SLAB
          vec2 t = vec2(s/2.6, l/2.4 + .5*mod(floor(s/2.6),2.)), f = fract(t); vec2 aa = vec2(aS/2.6, aL/2.4); float gap = smoothstep(.0,.010+aa.x,f.x)*smoothstep(1.,.990-aa.x,f.x)*smoothstep(.0,.011+aa.y,f.y)*smoothstep(1.,.989-aa.y,f.y), id = h1(floor(t.x)*3.1+floor(t.y)*7.7), chips = dot(texture2D(tV, q*2.3).rgb, vec3(.8));
          c = mix(vec3(.115,.105,.095), vec3(.205,.185,.160), id*.6 + nA.g*.5)*(.72+.40*chips*nB.a + .25*nB.r)*mix(.40,1.,gap); c *= 1.-.45*exp(-pow((al-1.7)/.7,2.))*(.4+nB.g); c = mix(c, vec3(.030,.027,.025), smoothstep(.58,.74,nC.b*.6+nA.a*.4)*.6); pool = (.20 + .15*id + .62*smoothstep(.50,.62, nA.b*.7+nC.r*.3))*gap; rough = .014 + .03*nB.r*id;
          float yl = smoothstep(.07+aL,.07,abs(al-5.55))*smoothstep(.22,.4,nB.a*.6+nA.r*.5); c = mix(c, vec3(.78,.50,.08), yl*.85);
        #endif
        c *= 1.-.45*pool; b *= 1.-pool*.97; vec3 n = normalize(N + vec3(b.x,0.,b.y)); vec3 light = vLit*relief(n, N), hd = beams(n), o = c*(light + hd);
        vec3 wob = vec3(nB.r-.5, 0., nB.g-.5)*.05; vec3 R = reflect(-V, normalize(N + wob*(1.-pool*.6))); float fr = (.05 + .85*pow(1.-max(dot(N,V),0.), 4.))*pool;
        o += (rows(R, rough) + vAir*vAir*1.5 + vLit*.10)*fr + vLit*gleam(n, V, 40.)*.10;
        gl_FragColor = done(o); ${END}` });

  /** Timber, iron, crates, ore: coloured parts with a grain along their length. */
  const things = S({ vertexShader: `${HEADV} attribute vec3 color; varying vec3 vC; varying vec2 vU; void main(){ vP = position; vN = normal; vLit = lit; vAir = air; vDom = dom; vC = color; vU = uv; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: `${HEADF} varying vec3 vC; varying vec2 vU; uniform sampler2D nt; void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vP); vec4 g = texture2D(nt, vU*vec2(.13,1.3) + vC.rg*3.), m = texture2D(nt, (vP.xz + vP.y)*.23); vec3 n = normalize(N + (g.rgb-.5)*.5); vec3 c = vC*(.45+.75*g.r+.35*g.a)*(.72+.56*m.g);
      vec3 hd = beams(n), o = c*(vLit*relief(n,N) + hd); o += (vLit*gleam(n, V, 22.) + hd*.25)*.16*smoothstep(.02,.2,abs(vC.b-vC.r) < .06 ? .2 : 0.); gl_FragColor = done(o); ${END}` });

  /** Crystal: dark and deep at the foot, bright at the tip, with planes inside that flash as you pass. */
  const crystal = S({ vertexShader: `attribute vec3 color, air; varying vec3 vP, vN, vC, vAir; varying vec2 vU; void main(){ vP = position; vN = normal; vC = color; vU = uv; vAir = air; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 vP, vN, vC, vAir; varying vec2 vU; uniform vec3 uHaze, uHead, uAim, uLamp; uniform float uFog, uT; uniform sampler2D nt; void main(){ vec3 N = normalize(vN), e = cameraPosition - vP; float D = length(e); vec3 V = e/D, r = refract(-V, N, .68); float f = 1.-max(dot(N,V),0.);
      vec3 q = vP + r*.9; vec4 a = texture2D(nt, vec2(q.x+q.z, q.y*.22)*.22), b = texture2D(nt, vec2(q.x*.7-q.z, q.y*.25+q.x*.3)*.5), k = texture2D(nt, vec2(vP.x+vP.z, vP.y)*1.1); float inner = smoothstep(.30,.72,a.r)*.9 + .7*smoothstep(.42,.62,b.g), pulse = .90+.10*sin(uT*.8 + vP.x*.3 + vP.z*.2);
      float side = .50 + .50*max(dot(N, normalize(vec3(.45,.55,.30))), 0.) + .28*max(dot(N, vec3(-.8,.1,-.5)), 0.); vec3 c = mix(vC*vC*.40, vC, .25 + .60*vU.y)*(.34 + .62*inner)*side*pulse; c += vC*pow(f, 2.2)*.85 + mix(vC, vec3(1.), .35)*pow(vU.y, 4.)*.30; float flash = pow(max(dot(reflect(-V, N), normalize(vec3(.3,.8,.25))),0.), 24.); c += mix(vC,vec3(1.),.6)*flash*.9 + vec3(.8)*smoothstep(.80,.92,k.a)*pow(max(dot(N,V),0.),2.)*.10;
      c *= mix(.35, 1., smoothstep(0.,.16,vU.y)); float F = 1.-exp(-D*uFog*.8); gl_FragColor = vec4(mix(c, mix(vAir*vAir, uHaze, .35), F), 1.); ${END}` });
  return { stone, lining, road, things, crystal, S };
}

/** Points of light with a soft glow round them. */
export function glows(list, env) {
  const P = [], K = []; for (const o of list) { P.push(o.p.x, o.p.y, o.p.z); const c = C(o.c), k = o.k ?? 1; K.push(Math.sqrt(c.r) * k, Math.sqrt(c.g) * k, Math.sqrt(c.b) * k, o.s ?? 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('tone', new THREE.Float32BufferAttribute(K, 4));
  return new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...env, uH: { value: 800 } }, vertexShader: 'attribute vec4 tone; uniform float uFog, uH; varying vec3 c; void main(){ vec4 v = viewMatrix*vec4(position,1.); float d = -v.z; gl_Position = projectionMatrix*v; gl_Position.z -= .004*gl_Position.w/max(d,1.)*8.; gl_PointSize = d > 170. ? 0. : min(tone.w*2.4*projectionMatrix[1][1]*uH*.5/max(d,.5), uH*.42); c = tone.rgb*exp(-d*uFog*.8)*smoothstep(1.2,4.,d); }', fragmentShader: 'varying vec3 c; void main(){ float d = max(0., 1.-length(gl_PointCoord-.5)*2.); gl_FragColor = vec4(c*(d*d*.34 + d*d*d*d*d*.75),1.); }' }));
}

/** Still, dark water. What stands over it is drawn a second time from below, on a small picture, and wavers. */
export function makeWater(geometry, y, env, nt, falls, fine) {
  const size = 512, target = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType }), cam = new THREE.PerspectiveCamera(), M = new THREE.Matrix4(), m = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms: { ...env, nt: { value: nt }, mir: { value: target.texture }, uM: { value: M }, uFall: { value: falls }, uOn: fine },
    vertexShader: 'attribute vec3 air; varying vec3 vP, vAir; varying vec4 vM; uniform mat4 uM; void main(){ vP = position; vAir = air; vM = uM*vec4(position,1.); gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vP, vAir; varying vec4 vM; uniform sampler2D nt, mir; uniform vec3 uHaze, uFall; uniform float uT, uFog, uOn; void main(){ vec3 e = cameraPosition - vP; float D = length(e); vec3 V = e/D; vec2 q = vP.xz; vec4 a = texture2D(nt, q*.045 + uT*vec2(.006,.004)), b = texture2D(nt, q*.15 - uT*vec2(.012,.009)); vec2 w = (a.rg-.5)*.5 + (b.rg-.5)*.35;
      // Rings that run out from under the waterfall.
      vec2 f = q - uFall.xy; float r = length(f), ring = sin(r*2.6 - uT*5.)*exp(-r*.10); w += f/max(r,.5)*ring*.45; vec3 n = normalize(vec3(w.x*.16, 1., w.y*.16)); float fr = .16 + .80*pow(1.-max(dot(n,V),0.), 2.0);
      vec2 uv = vM.xy/vM.w + w*vec2(.035,.07); vec3 sky = uOn > .5 ? texture2D(mir, clamp(uv, .002, .998)).rgb : vAir*vAir*(.35 + 1.1*b.g*a.g); vec3 deep = vec3(.002,.040,.050) + vAir*vAir*.45; vec3 o = mix(deep, sky*1.25, fr) + vec3(.55,.85,.9)*smoothstep(4.5,.5,r)*(.25+.5*b.a)*.5; float F = 1.-exp(-D*uFog*.7); gl_FragColor = vec4(mix(o, mix(vAir*vAir,uHaze,.35), F), 1.); ${END}` }));
  const pos = new V(), aim = new V(), up = new V(), n = new V(); m.matrixAutoUpdate = false; cam.layers.set(1); let busy = false;
  /** Draw the mirrored picture, if the water can be seen from here. */
  m.mirror = (gl, scene, eye) => {
    if (busy) return; busy = true; pos.setFromMatrixPosition(eye.matrixWorld); const h = pos.y - y; aim.set(0, 0, -1).transformDirection(eye.matrixWorld).add(pos); up.set(0, 1, 0).transformDirection(eye.matrixWorld); up.y = -up.y; aim.y = 2 * y - aim.y; pos.y = 2 * y - pos.y;
    cam.position.copy(pos); cam.up.copy(up); cam.lookAt(aim); cam.updateMatrixWorld(); cam.projectionMatrix.copy(eye.projectionMatrix); M.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // Cut off everything below the surface by laying the near plane on it.
    n.set(0, 1, 0).transformDirection(cam.matrixWorldInverse); const P = cam.projectionMatrix.elements, w = 0.04 - Math.max(h, 0.2), qx = (Math.sign(n.x) + P[8]) / P[0], qy = (Math.sign(n.y) + P[9]) / P[5], qw = (1 + P[10]) / P[14], k = 2 / (n.x * qx + n.y * qy - n.z + w * qw); P[2] = n.x * k; P[6] = n.y * k; P[10] = n.z * k + 1; P[14] = w * k; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const was = gl.getRenderTarget(), shadow = gl.shadowMap.needsUpdate, tone = gl.toneMapping; m.visible = false; gl.shadowMap.needsUpdate = false; gl.setRenderTarget(target); gl.clear(); gl.render(scene, cam); gl.setRenderTarget(was); gl.shadowMap.needsUpdate = shadow; gl.toneMapping = tone; m.visible = true; busy = false;
  };
  m.ready = (gl, scene) => { gl.setRenderTarget(target); gl.compile(scene, cam); gl.setRenderTarget(null); }; m.free = () => target.dispose(); return m;
}
