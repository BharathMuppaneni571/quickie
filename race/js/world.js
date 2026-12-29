import { THREE, TONE, rng, clamp, lerp, smooth, fbm, noise, join, at, canvas, texture, setAir } from './geo.js';
import { S, N, LENGTH, ROAD, START, inTown, onRoad, gridGround, LAKE } from './track.js';
import { makePlants, scatter, chooseCopies, time } from './plants.js';
import { house, gate, bunting, signTex } from './town.js';
const V = THREE.Vector3, C = (h) => new THREE.Color(h);
const dir = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new V(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); };
export const MOODS = {
  morning: { sun: [52, 23], sunC: '#ffdcab', sunI: 5.2, top: '#3f7fb8', mid: '#a9cbd9', low: '#ffdcae', haze: '#c4cfcb', sunHaze: '#ffdcae', fog: 0.0014, valley: 2.4, sky: 0.85, cloud: 0.42, cloudC: '#fff3e2', cloudS: '#b7b3b8', exp: 0.98, wet: 0, lights: false, water: '#2c5a5f', bloom: 0.2, env: 0.75 },
  monsoon: { sun: [40, 50], sunC: '#dfe9ea', sunI: 1.3, top: '#7f929a', mid: '#a9b7b8', low: '#cbd4cf', haze: '#a5b1ad', sunHaze: '#b8c2bc', fog: 0.0036, valley: 3.2, sky: 1.7, cloud: 1, cloudC: '#aab4b6', cloudS: '#65737b', exp: 1.05, wet: 1, lights: true, water: '#4b6263', bloom: 0.32, env: 1.0 },
  dusk: { sun: [74, 6], sunC: '#ff9a66', sunI: 1.25, top: '#1c2f63', mid: '#5b5f97', low: '#f2a184', haze: '#5c6390', sunHaze: '#e79a86', fog: 0.0019, valley: 2.4, sky: 1.5, cloud: 0.6, cloudC: '#ffa890', cloudS: '#454a7c', exp: 1.0, wet: 0, lights: true, water: '#2b3557', bloom: 0.34, env: 1.0 },
};
const NOISE = () => { const n = 256, d = new Uint8Array(n * n * 4), q = rng(7); const P = 16; const at2 = (x, y, f, s) => { const r = (a, b) => { const k = Math.sin(((a % f + f) % f) * 127.1 + ((b % f + f) % f) * 311.7 + s) * 43758.5453; return k - Math.floor(k); }; const X = x * f, Y = y * f, i = Math.floor(X), j = Math.floor(Y); let u = X - i, v = Y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(r(i, j), r(i + 1, j), u), lerp(r(i, j + 1), r(i + 1, j + 1), u), v); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = (y * n + x) * 4; for (let c = 0; c < 4; c++) { let s = 0, a = 0.5, t = 0; for (let o = 0, f = c === 3 ? 32 : 4; o < 5 && f <= 128; o++, f *= 2) { s += a * at2(x / n, y / n, f, c * 17 + o * 3.1); t += a; a *= 0.55; } d[k + c] = 255 * clamp((s / t - 0.5) * 1.5 + 0.5); } }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };

/** The whole place in one of its three lights. `step(share)` is awaited between the heavy parts,
 *  so the page can show how far it has got. */
export async function buildWorld(renderer, moodName, step = async () => {}, { size = 760, res = 380, clear = 1 } = {}) {
  const M = MOODS[moodName], scene = new THREE.Scene(), sunDir = dir(...M.sun), tex = NOISE();
  setAir(sunDir, C(M.sunHaze), M.valley); scene.fog = new THREE.FogExp2(C(M.haze), M.fog * clear);
  // Sky.
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: sunDir }, top: { value: C(M.top) }, mid: { value: C(M.mid) }, low: { value: C(M.low) }, haze: { value: C(M.haze) }, sc: { value: C(M.sunC) }, cc: { value: C(M.cloudC) }, cs: { value: C(M.cloudS) }, cov: { value: M.cloud }, nt: { value: tex }, disk: { value: M.wet ? 0 : 1 }, sh: { value: C(M.sunHaze) } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position,1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 sun,top,mid,low,haze,sc,cc,cs,sh; uniform float cov,disk; uniform sampler2D nt;
     void main(){ vec3 v = normalize(d); float h = v.y; float s = max(dot(v,sun),0.);
      vec3 c = mix(mid, top, smoothstep(.10,.62,h)); c = mix(low, c, smoothstep(-.02,.24,h + (1.-s)*.10));
      c = mix(c, mix(haze, sh, pow(s,5.)), 1.-smoothstep(-.01,.075,h));
      vec2 u = v.xz/(max(h,.0)+.22)*.105; float n = texture2D(nt,u).r*.62 + texture2D(nt,u*2.7+.3).g*.26 + texture2D(nt,u*7.1).b*.14; float n2 = texture2D(nt,u + sun.xz*.018).r*.62 + texture2D(nt,(u+sun.xz*.018)*2.7+.3).g*.26 + .07;
      float a = smoothstep(.66-cov*.30,.86-cov*.26,n)*smoothstep(.015,.16,h); float lit = clamp(.62+(n-n2)*3.6,0.,1.);
      vec3 k = mix(cs,cc,lit) + sc*pow(s,6.)*.35*disk; c = mix(c,k,a*.92);
      c += sc*(pow(s,900.)*14.*disk*(1.-a*.7) + pow(s,60.)*.35*disk + pow(s,7.)*.13*disk);
      gl_FragColor = vec4(c,1.); ${TONE} }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), skyMat); sky.frustumCulled = false; sky.renderOrder = -10;
  { const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); const k = sky.clone(); es.add(k); const fl = new THREE.Mesh(new THREE.SphereGeometry(90, 24, 12, 0, 6.3, Math.PI / 2 + 0.04, 1.5), new THREE.MeshBasicMaterial({ color: C(M.haze).multiply(C('#5a5f3c')), side: THREE.BackSide, fog: false })); es.add(fl); scene.environment = pm.fromScene(es, 0, 0.1, 200).texture; scene.environmentIntensity = M.env; }
  scene.add(sky);
  const sun = new THREE.DirectionalLight(C(M.sunC), M.sunI); sun.castShadow = true; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06; sun.shadow.radius = M.wet ? 6 : 2.2; scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(C(M.top).lerp(C(M.mid), 0.4), C('#6e6a3e'), M.sky));

  await step(0.08);

  // Land.
  const G = gridGround(size, res), n = res + 1, pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), kind = new Float32Array(n * n * 3), idx = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; pos[k * 3] = i * G.st - size / 2; pos[k * 3 + 1] = G.H[k]; pos[k * 3 + 2] = j * G.st - size / 2; }
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) { const a = j * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  await step(0.3);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); lg.setIndex(idx); lg.computeVertexNormals(); const NN = lg.attributes.normal;
  const steep = (x, z) => { const e = 1.6; return Math.hypot(G.h(x + e, z) - G.h(x - e, z), G.h(x, z + e) - G.h(x, z - e)) / (2 * e); };
  const teaAt = (x, z, h, d) => smooth(9, 15, h) * smooth(7.5, 10, d) * smooth(0.36, 0.5, fbm(x * 0.012 + 40, z * 0.012 + 11, 2) + 0.12) * smooth(1.25, 0.75, steep(x, z));
  for (let k = 0; k < n * n; k++) { const x = pos[k * 3], h = pos[k * 3 + 1], z = pos[k * 3 + 2], d = G.D[k], sl = 1 - NN.getY(k); const earth = Math.max(smooth(8.5, 6, d) * 0.85, smooth(0.2, 0.36, sl)); kind[k * 3] = earth; kind[k * 3 + 1] = teaAt(x, z, h, d); kind[k * 3 + 2] = smooth(LAKE + 1.4, LAKE + 0.2, h);
    const g = C('#7c8f3c').lerp(C('#4c6a2a'), fbm(x * 0.02, z * 0.02, 3)).lerp(C('#a8a052'), smooth(0.55, 0.75, fbm(x * 0.05 + 9, z * 0.05, 2)) * 0.6); if (h > 34) g.lerp(C('#3d5a2c'), smooth(34, 60, h) * 0.6); col.set([g.r, g.g, g.b], k * 3); }
  lg.setAttribute('color', new THREE.BufferAttribute(col, 3)); lg.setAttribute('kind', new THREE.BufferAttribute(kind, 3));
  const landMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.6 });
  landMat.onBeforeCompile = (s) => { s.uniforms.nt = { value: tex }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 kind; varying vec3 vK; varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = kind; vW = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vK; varying vec3 vW; uniform sampler2D nt;').replace('#include <color_fragment>', `#include <color_fragment>
      vec4 a = texture2D(nt, vW.xz*.021), b = texture2D(nt, vW.xz*.13), c = texture2D(nt, vW.xz*.61); vec4 sd = texture2D(nt, vec2(vW.x+vW.z, vW.y*2.2)*.055);
      diffuseColor.rgb *= .62 + .5*b.r + .34*(c.g-.5) + .3*(a.b-.5);
      vec3 red = mix(vec3(.36,.145,.062), vec3(.60,.31,.155), sd.r*.7+b.g*.4) * (.72+.55*c.r); float e = smoothstep(.30,.62, vK.x + (b.g-.5)*.62 + (c.b-.5)*.3); diffuseColor.rgb = mix(diffuseColor.rgb, red*${M.wet ? '.62' : '1.'}, e);
      float row = abs(fract(vW.y*.62 + a.r*.9)-.5)*2.; vec3 tea = mix(vec3(.035,.06,.014), vec3(.17,.30,.055), smoothstep(.12,.6,row)*(.65+.6*c.g)); diffuseColor.rgb = mix(diffuseColor.rgb, tea, vK.y*(1.-e)*.95);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30,.22,.13)*(.7+.4*c.r), vK.z);`); };
  // The land goes in as squares that share their points, so the ones out of view cost nothing.
  const Q = 38, all = ['position', 'normal', 'color', 'kind'];
  for (let bj = 0; bj < res; bj += Q) for (let bi = 0; bi < res; bi += Q) {
    const g = new THREE.BufferGeometry(), ix = [], w = Math.min(Q, res - bi), h = Math.min(Q, res - bj);
    for (const a of all) { const src = lg.attributes[a].array, d = new Float32Array((w + 1) * (h + 1) * 3); for (let j = 0; j <= h; j++) d.set(src.subarray(((bj + j) * n + bi) * 3, ((bj + j) * n + bi + w + 1) * 3), j * (w + 1) * 3); g.setAttribute(a, new THREE.BufferAttribute(d, 3)); }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = j * (w + 1) + i, b = a + w + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    g.setIndex(ix); const m = new THREE.Mesh(g, landMat); m.receiveShadow = m.castShadow = true; m.matrixAutoUpdate = false; scene.add(m);
  }
  await step(0.42);

  // Road: asphalt with worn tracks, edge lines, dashes; then broken edge to earth.
  const asphalt = canvas(1024, 2048, (g, w, h) => { const q = rng(21); g.fillStyle = '#5a5856'; g.fillRect(0, 0, w, h); for (let i = 0; i < 52000; i++) { const v = 58 + q() * 78; g.fillStyle = `rgba(${v},${v},${v + 2},.5)`; g.fillRect(q() * w, q() * h, 1 + q() * 2.4, 1 + q() * 2.4); }
    for (const x of [0.2, 0.36, 0.64, 0.8]) { const gr = g.createLinearGradient((x - 0.07) * w, 0, (x + 0.07) * w, 0); gr.addColorStop(0, 'rgba(24,24,26,0)'); gr.addColorStop(0.5, 'rgba(24,24,26,.34)'); gr.addColorStop(1, 'rgba(24,24,26,0)'); g.fillStyle = gr; g.fillRect((x - 0.07) * w, 0, 0.14 * w, h); }
    for (let i = 0; i < 7; i++) { g.fillStyle = `rgba(${28 + q() * 20},${28 + q() * 18},${30 + q() * 16},.28)`; g.fillRect(q() * w * 0.8, q() * h * 0.9, 60 + q() * 170, 60 + q() * 260); }
    g.strokeStyle = 'rgba(20,20,22,.6)'; g.lineWidth = 3; for (let i = 0; i < 12; i++) { let x = q() * w, y = q() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 9; k++) g.lineTo(x += (q() - 0.5) * 60, y += q() * 45); g.stroke(); }
    const paint = (x, y, ww, hh, c) => { g.fillStyle = c; g.fillRect(x, y, ww, hh); for (let i = 0; i < ww * hh / 260; i++) { g.fillStyle = 'rgba(74,74,75,.75)'; g.fillRect(x + q() * ww, y + q() * hh, 2 + q() * 5, 2 + q() * 4); } };
    paint(w * 0.045, 0, 17, h, '#e9e6da'); paint(w * 0.955 - 17, 0, 17, h, '#e9e6da'); for (let i = 0; i < 2; i++) paint(w / 2 - 9, i * h / 2 + 150, 18, h / 4.2, '#efc14a');
    for (const s of [0, 1]) for (let i = 0; i < 2600; i++) { const e = Math.pow(q(), 2.6) * 50; g.fillStyle = `rgba(${140 + q() * 40},${84 + q() * 26},${50 + q() * 16},.7)`; g.beginPath(); g.arc(s ? w - e : e, q() * h, 1 + q() * 4, 0, 7); g.fill(); } });
  const rt = texture(asphalt); rt.anisotropy = 16; const RL = N, rp = [], ru = [], ri = [], rn = [], cross = 8;
  for (let i = 0; i <= RL; i++) { const s = i / RL * LENGTH; for (let k = 0; k <= cross; k++) { const x = (k / cross - 0.5) * ROAD, q = onRoad(s, x, 0.05 + 0.06 * (1 - Math.pow(2 * k / cross - 1, 2))); rp.push(q.p.x, q.p.y, q.p.z); rn.push(q.n.x, q.n.y, q.n.z); ru.push(k / cross, s / (LENGTH / Math.round(LENGTH / 20))); } }
  for (let i = 0; i < RL; i++) for (let k = 0; k < cross; k++) { const a = i * (cross + 1) + k, b = a + cross + 1; ri.push(a, a + 1, b, b, a + 1, b + 1); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('normal', new THREE.Float32BufferAttribute(rn, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(ru, 2)); rg.setIndex(ri);
  const roadMat = new THREE.MeshStandardMaterial({ map: rt, roughness: 0.86, envMapIntensity: M.wet ? 1.5 : 0.7, side: THREE.DoubleSide }); if (M.wet) roadMat.color.set('#c4c8cc');
  roadMat.onBeforeCompile = (s) => { s.uniforms.nt = { value: tex }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D nt;').replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n float pud = texture2D(nt, vW.xz*.035).r*.7 + texture2D(nt, vW.xz*.16).g*.3; diffuseColor.rgb *= .8 + .42*texture2D(nt, vW.xz*.03).b; ${M.wet ? 'float w = smoothstep(.40,.56,pud); roughnessFactor = mix(.34,.045,w); diffuseColor.rgb *= mix(.8,.5,w);' : 'roughnessFactor -= .12*pud;'}`); };
  const road = new THREE.Mesh(rg, roadMat); road.receiveShadow = true; scene.add(road);

  // Roadside: painted parapet blocks on the valley side, steel rail in places, milestones.
  const R = rng(99), out = [], furniture = [], K = makePlants(), lists = { rain: [], oak: [], mango: [], bush: [], flower: [], palm: [], grass: [], tea: [] };
  const drop = (s, side) => G.h(...((q) => [q.p.x, q.p.z])(onRoad(s, side * 20))) - onRoad(s).p.y;
  // How far out the road lets you go at each sample: [left, right].
  const edges = S.map(() => [-7.4, 7.4]); const wall = (s, sd) => { const f = Math.floor(s / LENGTH * N); for (let i = f - 1; i <= f + 1; i++) edges[(i + N) % N][sd > 0 ? 1 : 0] = sd * (ROAD / 2 + 0.52); };
  const block = join([[new THREE.BoxGeometry(0.42, 0.95, 1.5), '#fff']]); const bl = [[], []];
  for (let s = 0; s < LENGTH; s += 1.98) for (const sd of [1, -1]) { if (inTown(s) && !(sd > 0 && s % 40 > 12)) continue; if (drop(s, sd) < -2.6 || (inTown(s) && sd > 0)) { wall(s, sd); const q = onRoad(s, sd * (ROAD / 2 + 0.75)); bl[Math.round(s / 1.98) % 2].push({ x: q.p.x, y: q.p.y + 0.2, z: q.p.z, ry: Math.atan2(q.t.x, q.t.z), s: 1, tone: 0.9 + R() * 0.12 }); } }
  const bm = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }); const cells = [...scatter(scene, [[block, bm('#f0ead8')]], null, bl[0], { cell: 90, reach: [260, 0] }), ...scatter(scene, [[block, bm('#24252a')]], null, bl[1], { cell: 90, reach: [260, 0] })];
  const bits = (parts) => { const groups = new Map(), v = new V(); for (const p of parts) { p[0].computeBoundingBox(); p[0].boundingBox.getCenter(v); if (p[2]) v.applyMatrix4(p[2]); const k = `${Math.floor(v.x / 70)},${Math.floor(v.z / 70)}`; (groups.get(k) || groups.set(k, []).get(k)).push(p); } return [...groups.values()].map(join); };
  const F = []; const place = (parts, q, ry = 0) => { const m = new THREE.Matrix4().makeRotationY(Math.atan2(q.t.x, q.t.z) + ry).setPosition(q.p); for (const [g, c, mm] of parts) F.push([g, c, mm ? m.clone().multiply(mm) : m]); };
  for (let s = 60; s < LENGTH; s += 118) { const q = onRoad(s, -(ROAD / 2 + 1.7)); place([[new THREE.CylinderGeometry(0.28, 0.28, 0.3, 16, 1, false, 0, Math.PI * 2), '#f5b21c', at(0, 0.72, 0, Math.PI / 2)], [new THREE.BoxGeometry(0.56, 0.75, 0.3), '#f3eee0', at(0, 0.36, 0)]], q); }
  // Chevrons on the outside of the sharp bends.
  const chev = texture(canvas(256, 256, (g) => { g.fillStyle = '#d8221c'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#fff'; g.lineWidth = 52; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(80, 20); g.lineTo(178, 128); g.lineTo(80, 236); g.stroke(); }), false), cm = new THREE.MeshStandardMaterial({ map: chev, roughness: 0.45, side: THREE.DoubleSide });
  const plate = new THREE.PlaneGeometry(1.15, 1.15); for (let i = 0; i < N; i += 4) { const t = S[i].turn; if (Math.abs(t) > 0.42 && !inTown(i / N * LENGTH)) { const sd = t > 0 ? -1 : 1, s = i / N * LENGTH, q = onRoad(s, sd * (ROAD / 2 + 1.5)); const m = new THREE.Mesh(plate, cm); m.position.copy(q.p).add(new V(0, 1.75, 0)); m.rotation.y = Math.atan2(-q.t.x, -q.t.z) + sd * -0.35; if (sd > 0) m.scale.x = -1; m.castShadow = true; scene.add(m); place([[new THREE.BoxGeometry(0.08, 1.9, 0.08), '#cfd0cc', at(0, 0.6, 0.05)]], q); } }
  // Poles and wires on the hill side.
  const wires = []; let last = null; for (let s = 10; s < LENGTH; s += 37) { const sd = inTown(s) ? 1 : (drop(s, 1) > drop(s, -1) ? 1 : -1), q = onRoad(s, sd * (ROAD / 2 + 3.4)); q.p.y = G.h(q.p.x, q.p.z); place([[new THREE.CylinderGeometry(0.09, 0.14, 8.4, 8), '#9b958a', at(0, 3.9, 0)], [new THREE.BoxGeometry(1.7, 0.1, 0.1), '#6f675b', at(0, 7.6, 0)], ...[-0.75, 0, 0.75].map((x) => [new THREE.CylinderGeometry(0.05, 0.07, 0.2, 8), '#e9e6da', at(x, 7.75, 0)])], q); const ends = [-0.75, 0, 0.75].map((x) => q.p.clone().addScaledVector(q.r, x).add(new V(0, 7.85, 0))); if (last && last.sd === sd) ends.forEach((e, i) => { const a = last.ends[i], pts = [0, 0.25, 0.5, 0.75, 1].map((t) => a.clone().lerp(e, t).add(new V(0, -4 * 0.7 * t * (1 - t), 0))); wires.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.018, 3), '#1b1b1d']); }); last = { sd, ends }; }
  F.push(...wires);

  // Town.
  const TP = [], TL = [], signs = [], used = []; let seed = 1;
  const putHouse = (s, sd, back, o) => { const h = house(seed, o); seed++; const q = onRoad(s, sd * (ROAD / 2 + 3.6 + h.d / 2 + back)); let lo = 1e9; for (const a of [-1, 1]) for (const b of [-1, 1]) lo = Math.min(lo, G.h(q.p.x + a * 3, q.p.z + b * 3)); const y = Math.max(lo + 0.55, back > 3 ? lo : onRoad(s).p.y - 0.35); const m = new THREE.Matrix4().makeRotationY(Math.atan2(q.r.x, q.r.z) + (sd > 0 ? Math.PI : 0)).setPosition(q.p.x, y, q.p.z); TP.push([h.paint, undefined, m], [new THREE.BoxGeometry(h.w + 0.6, 6, h.d + 0.6), '#7d7466', m.clone().multiply(at(0, -3.2, 0))]); if (h.lit) TL.push([h.lit, '#fff', m]); for (const g of h.signs) { const k = new THREE.Mesh(new THREE.PlaneGeometry(g.w, g.w * 0.1875), new THREE.MeshStandardMaterial({ map: signTex(...g.t), roughness: 0.55 })); k.matrixAutoUpdate = false; k.matrix.copy(m.clone().multiply(at(0, g.y, g.z))); k.castShadow = true; scene.add(k); } used.push([q.p.x, q.p.z, 7.5]); };
  for (let s = 14; s < 172; s += 10.6) { if (Math.abs(s - 118) < 5) continue; putHouse(s, -1, R() * 0.7, {}); } for (const s of [27, 38, 84, 96, 150]) putHouse(s, 1, 0.4 + R() * 0.6, {}); for (let i = 0; i < 16; i++) putHouse(8 + i * 11 + R() * 4, -1, 13 + R() * 16, { shop: false });
  { const hm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }); for (const g of bits(TP)) { const m = new THREE.Mesh(g, hm); m.castShadow = m.receiveShadow = true; scene.add(m); } const l = new THREE.Mesh(join(TL), M.lights ? new THREE.MeshStandardMaterial({ color: '#3a2a16', emissive: '#ffb45c', emissiveIntensity: moodName === 'dusk' ? 1.05 : 0.9 }) : new THREE.MeshStandardMaterial({ color: '#2d3b40', roughness: 0.12, metalness: 0.2 })); scene.add(l); }
  await step(0.62);
  const SX = START, st = onRoad(SX), gt = gate(ROAD + 3.4, 'Quickie Hill Race'); gt.position.copy(st.p); gt.rotation.y = Math.atan2(st.t.x, st.t.z); scene.add(gt);
  { const g = new THREE.PlaneGeometry(ROAD - 0.5, 1.6); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ roughness: 0.8, map: texture(canvas(768, 128, (c) => { for (let y = 0; y < 2; y++) for (let x = 0; x < 12; x++) { c.fillStyle = (x + y) % 2 ? '#efece2' : '#1d1e20'; c.fillRect(x * 64, y * 64, 64, 64); } }), false), polygonOffset: true, polygonOffsetFactor: -4 })); m.matrixAutoUpdate = false; m.matrix.copy(onRoad(SX, 0, 0.125).m).multiply(at(0, 0, 0, -Math.PI / 2)); m.receiveShadow = true; scene.add(m); }
  const BP = []; for (const s of [24, 40, 76, 92, 110, 128, 146]) { const a = onRoad(s, -(ROAD / 2 + 3.1)).p.add(new V(0, 6.6 + R(), 0)), b = onRoad(s + 5 * (R() - 0.3), ROAD / 2 + 3.2).p.add(new V(0, 6.4 + R(), 0)); BP.push(...bunting(a, b)); place([[new THREE.CylinderGeometry(0.06, 0.08, 7.2, 8), '#c9bfa8', at(0, 3.3, 0)]], onRoad(s + 1, ROAD / 2 + 3.2)); }
  { const m = new THREE.Mesh(join(BP), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })); m.castShadow = true; scene.add(m); const fm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }); for (const g of bits(F)) { const f = new THREE.Mesh(g, fm); f.castShadow = f.receiveShadow = true; scene.add(f); } }
  if (M.lights) { const bulbs = []; for (const s of [20, 34, 48, 68, 84, 100, 118, 136]) { const a = onRoad(s, -(ROAD / 2 + 3)).p.add(new V(0, 5.4, 0)), b = onRoad(s, ROAD / 2 + 3.2).p.add(new V(0, 5.4, 0)); for (let i = 0; i <= 14; i++) { const t = i / 14, p = a.clone().lerp(b, t); p.y -= 4 * 0.8 * t * (1 - t); bulbs.push([new THREE.SphereGeometry(0.075, 8, 6), '#fff', at(p.x, p.y, p.z)]); } } scene.add(new THREE.Mesh(join(bulbs), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3, 1.3) })));
    const at0 = [], v = new V(); for (const [, , m] of bulbs) { v.setFromMatrixPosition(m); at0.push(v.x, v.y, v.z); } const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(at0, 3)); scene.add(glow(hg, '#ffb45c', 1.1, moodName === 'dusk' ? 0.5 : 0.3));
    // Their warm light on the street.
    const pool = new THREE.MeshBasicMaterial({ map: softDisc(), color: new THREE.Color('#ff9a45').multiplyScalar(moodName === 'dusk' ? 0.36 : 0.16), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), pg = new THREE.PlaneGeometry(17, 15);
    for (const q of [20, 34, 48, 68, 84, 100, 118, 136]) { const m = new THREE.Mesh(pg, pool); m.matrixAutoUpdate = false; m.matrix.copy(onRoad(q, 0, 0.16).m).multiply(at(0, 0, 0, -Math.PI / 2)); scene.add(m); } }

  await step(0.7);
  // Planting.
  const free = (x, z, r) => used.every(([a, b, c]) => (a - x) ** 2 + (b - z) ** 2 > (c + r) ** 2); const lim = size / 2 - 6;
  for (let x = -lim; x < lim; x += 1.55) for (let z = -lim; z < lim * 0.55; z += 1.55) { const X = x + (R() - 0.5) * 0.35, Z = z + (R() - 0.5) * 0.35, d = G.d(X, Z); if (d > 40 || d < 7.6) continue; const h = G.h(X, Z), t = teaAt(X, Z, h, d); if (t < 0.5) continue; const gx = G.h(X + 1, Z) - G.h(X - 1, Z), gz = G.h(X, Z + 1) - G.h(X, Z - 1), sl = Math.hypot(gx, gz) / 2; const rowf = h * 0.62 + tex2(X, Z) * 0.9, ph = Math.abs(rowf - Math.floor(rowf) - 0.5) * 2; const near = sl > 0.12 ? ph > 0.42 : Math.abs(((X * 0.7 + Z * 0.72) / 2.1) % 1) > 0.3; if (!near) continue; lists.tea.push({ x: X, y: h + 0.2, z: Z, ry: Math.atan2(gx, gz), sx: 1.12 + R() * 0.25, sy: 0.92 + R() * 0.22, sz: 0.82 + R() * 0.14, tone: 0.82 + R() * 0.3, tint: R() > 0.8 ? '#e2ee9a' : null }); }
  function tex2(x, z) { const d = tex.image.data, a = ((Math.floor(x * 0.021 * 256) % 256) + 256) % 256, b = ((Math.floor(z * 0.021 * 256) % 256) + 256) % 256; return d[(b * 256 + a) * 4] / 255; }
  for (let i = 0; i < 9000; i++) { const x = (R() * 2 - 1) * lim, z = (R() * 2 - 1) * lim, d = G.d(x, z), h = G.h(x, z); if (d < 9 || h < LAKE + 0.8 || !free(x, z, 1.5)) continue; const sl = steep(x, z), t = teaAt(x, z, h, d), y = h - 0.15, o = { x, y, z, ry: R() * 6.3, tone: 0.85 + R() * 0.3 }; if (sl > 1.4) continue;
    if (t > 0.5) { if (R() < 0.085 && d > 11) lists.oak.push({ ...o, s: 0.8 + R() * 0.55 }); } else if (h < 9 && z > 60) { const q = R(); if (q < 0.2 && d > 10) lists.palm.push({ ...o, s: 0.85 + R() * 0.5, rx: (R() - 0.5) * 0.16 }); else if (q < 0.26) lists.mango.push({ ...o, s: 0.9 + R() * 0.6 }); else if (q < 0.33) lists.bush.push({ ...o, s: 0.9 + R() }); } else { const f = fbm(x * 0.016 + 70, z * 0.016 + 3, 2), q = R(); if (f > 0.44 && q < 0.42 && d > 13) lists.rain.push({ ...o, s: 0.75 + R() * 0.7 }); else if (q < 0.55 && f > 0.4) lists.mango.push({ ...o, s: 0.9 + R() * 0.9 }); else if (q < 0.75) lists.bush.push({ ...o, s: 0.9 + R() * 1.4 }); } }
  for (let s = 0; s < LENGTH; s += 0.62) for (const sd of [1, -1]) { const x = ROAD / 2 + 1.3 + Math.pow(R(), 1.6) * 6, q = onRoad(s, sd * x); if (inTown(s) && (sd < 0 || x < 3.5)) continue; if (!free(q.p.x, q.p.z, -2)) continue; const h = G.h(q.p.x, q.p.z); lists.grass.push({ x: q.p.x, y: h - 0.03, z: q.p.z, ry: R() * 6, s: 0.6 + R() * 0.8, tone: 0.8 + R() * 0.35 }); if (R() < 0.045 && x > ROAD / 2 + 3) lists.bush.push({ x: q.p.x, y: h, z: q.p.z, ry: R() * 6, s: 0.7 + R() * 0.8 }); }
  for (const [s, x] of [[118, -(ROAD / 2 + 4)], [52, ROAD / 2 + 6], [66, ROAD / 2 + 5.5], [108, ROAD / 2 + 5], [126, ROAD / 2 + 6], [138, ROAD / 2 + 7]]) { const q = onRoad(s, x); lists.palm.push({ x: q.p.x, y: G.h(q.p.x, q.p.z) - 0.2, z: q.p.z, ry: s, s: 1.05 }); } for (const [s, x] of [[118, -9.6], [46, 9.8], [74, 9.4], [112, 9.5], [166, 9]]) { const q = onRoad(s, x); lists.flower.push({ x: q.p.x, y: G.h(q.p.x, q.p.z), z: q.p.z, ry: s, s: 1.3 }); }
  await step(0.85);
  const REACH = { tea: [62, 175], grass: [95, 0], bush: [90, 260], flower: [120, 300], mango: [105, 1e4], rain: [125, 1e4], oak: [105, 1e4], palm: [120, 1e4] };
  for (const k in lists) cells.push(...scatter(scene, K.near[k], K.far[k], lists[k], { shadow: k !== 'grass', cell: k === 'tea' || k === 'grass' ? 45 : 80, reach: REACH[k] }));

  // Far ranges, lake and mist.
  for (const [dist, hgt, base, sd] of [[470, 95, 20, 3], [760, 190, 20, 9], [1200, 330, 10, 21]]) { const g = new THREE.CylinderGeometry(dist, dist * 1.12, 1, 220, 10, true); const P = g.attributes.position, cc = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), a = Math.atan2(x, z), v = P.getY(i) + 0.5, lake = smooth(0.85, 0.35, Math.abs(a)); const top = hgt * (0.35 + 1.15 * fbm(Math.cos(a) * 2.6 * (dist / 500) + sd, Math.sin(a) * 2.6 * (dist / 500) + sd, 5)) * lerp(1, 0.32, lake); const k = 1 - v; P.setXYZ(i, x * (1 - 0.10 * v) + (noise(i * 0.7, v * 9) - 0.5) * 14 * k * v, lerp(-30, base + top, Math.pow(v, 0.85)), z * (1 - 0.10 * v)); const c = C('#3f5a30').lerp(C('#5b6f3a'), noise(i * 0.3, v * 6)); cc.set([c.r, c.g, c.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(cc, 3)); g.computeVertexNormals(); scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.5 }))); }
  { const g = new THREE.PlaneGeometry(2400, 2400); g.rotateX(-Math.PI / 2); const m = new THREE.MeshStandardMaterial({ color: M.water, roughness: 0.07, metalness: 0.1, envMapIntensity: 1.1 }); m.onBeforeCompile = (s) => { s.uniforms.nt = { value: tex }; s.uniforms.uT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D nt; uniform float uT;').replace('#include <normal_fragment_maps>', 'vec2 wv = (texture2D(nt,vW.xz*.06+uT*.01).rg-.5) + (texture2D(nt,vW.zx*.17-uT*.014).gb-.5)*.7; normal = normalize((viewMatrix*vec4(wv.x*.16,1.,wv.y*.16,0.)).xyz);'); }; const w = new THREE.Mesh(g, m); w.position.set(0, LAKE, 1200 + 150); w.receiveShadow = true; scene.add(w); }
  { const soft = texture(canvas(256, 128, (g) => { const q = rng(6); for (let i = 0; i < 46; i++) { const x = 40 + q() * 176, y = 44 + q() * 40, r = 14 + q() * 30, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 128); } }), false); const mm = new THREE.SpriteMaterial({ map: soft, color: C(M.haze).lerp(C(M.sunHaze), 0.45), transparent: true, opacity: M.wet ? 0.62 : 0.4, depthWrite: false, fog: false }); for (let i = 0; i < (M.wet ? 26 : 16); i++) { const a = R() * 6.3, d = 110 + R() * 330, x = Math.cos(a) * d, z = Math.sin(a) * d - 40; if (G.d(clamp(x, -370, 370), clamp(z, -370, 370)) < 45) continue; const s = new THREE.Sprite(mm); s.position.set(x, (Math.abs(x) < 380 && Math.abs(z) < 380 ? G.h(x, z) : 20) + 8 + R() * 14, z); const k = 90 + R() * 130; s.scale.set(k, k * 0.26, 1); scene.add(s); } }
  await step(0.95);

  /** Aim the one shadow map at the ground around p. Snapped to whole texels, so it doesn't crawl. */
  const right = new V().crossVectors(sunDir, new V(0, 1, 0)).normalize(), upv = new V().crossVectors(right, sunDir).normalize(), f = new V();
  const focus = (p, r) => { const t = 2 * r / sun.shadow.mapSize.x, snap = (a) => Math.round(p.dot(a) / t) * t; f.copy(right).multiplyScalar(snap(right)).addScaledVector(upv, snap(upv)).addScaledVector(sunDir, p.dot(sunDir)); sun.target.position.copy(f); sun.position.copy(f).addScaledVector(sunDir, 260); const c = sun.shadow.camera; if (c.right !== r) { c.left = c.bottom = -r; c.right = c.top = r; c.near = 20; c.far = 520; c.updateProjectionMatrix(); } };
  /** The ground a wheel stands on, road or verge. */
  const deck = (d, x) => { const q = onRoad(START + d, x, 0.1); const out = Math.abs(x) - ROAD / 2; if (out > 0) q.p.y = lerp(q.p.y, G.h(q.p.x, q.p.z), clamp(out / 1.4)); return q; };
  const edge = (d) => edges[Math.floor((((START + d) / LENGTH) % 1 + 1) % 1 * N) % N];
  return { scene, sun, mood: M, name: moodName, G, focus, deck, edge, copies: (x, z, far) => chooseCopies(cells, x, z, far) };
}
const softDisc = () => texture(canvas(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, '#fff'); r.addColorStop(0.45, '#777'); r.addColorStop(1, '#000'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }), false);
/** Soft light around lamps: one point each. */
export function glow(geometry, colour, size, strength) {
  return new THREE.Points(geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: C(colour).multiplyScalar(strength) }, k: { value: size } },
    vertexShader: 'uniform float k; void main(){ vec4 p = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * p; gl_PointSize = min(k * projectionMatrix[1][1] * 420. / max(-p.z,.5), 220.); gl_Position.z -= .002; }',
    fragmentShader: 'uniform vec3 c; void main(){ float d = 1. - min(length(gl_PointCoord - .5) * 2., 1.); gl_FragColor = vec4(c * d * d * d, 1.); }' }));
}
