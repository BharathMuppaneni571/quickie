// The picture: renderer, camera, racers, dust and rain, and how much detail this phone gets.

import { THREE, rng, at, clamp, lerp, noise } from './geo.js';
import { LENGTH, START, bend, lay } from './track.js';
import { buildWorld, glow, MOODS } from './world.js';
import { vehicle, driver, readyShapes } from './vehicles.js';
import { time, lookUp } from './ground.js';

/** The colours to choose from: car, auto, and the colour of the player's name. */
export const PAINT = [
  { name: 'Red', car: ['#c92a22', '#f6efdf', 7], auto: ['#c92a22', '#f0e6cf', 7], tag: '#c92a22', ink: '#ffffff' },
  { name: 'Blue', car: ['#1f6fb2', '#f6efdf', 12], auto: ['#2369b0', '#1c1d20', 12], tag: '#1f6fb2', ink: '#ffffff' },
  { name: 'Yellow', car: ['#f2a51a', '#1c1d20', 4], auto: ['#f2b01e', '#1c1d20', 4], tag: '#f2a51a', ink: '#2b1a02' },
  { name: 'Green', car: ['#1a7f50', '#f6efdf', 21], auto: ['#1c8a56', '#e9b52c', 21], tag: '#1c7d50', ink: '#ffffff' },
  { name: 'White', car: ['#e9e4d6', '#c92a22', 33], auto: ['#e9e4d6', '#1d5f8a', 33], tag: '#f1ecdd', ink: '#1c1d20' },
  { name: 'Black', car: ['#1b1d22', '#f2a51a', 9], auto: ['#1b1d22', '#f2b01e', 9], tag: '#24272d', ink: '#ffffff' },
];
const SUITS = [['#23466e', '#f6efdf'], ['#7a1420', '#f2b01e'], ['#2b2c30', '#c92a22'], ['#1c6a4c', '#f6efdf']];

/** From the lightest picture to the fullest. `live`: shadows redrawn every frame, cars included. */
const DETAIL = [
  { ratio: 1, shadow: 0, far: 0.5, live: false, grass: 0.16, fine: 0 },
  { ratio: 1.45, shadow: 1024, far: 0.65, live: false, grass: 0.34, fine: 1 },
  { ratio: 1.8, shadow: 2048, far: 0.9, live: false, grass: 0.6, fine: 1 },
  { ratio: 2, shadow: 3072, far: 1.5, live: true, grass: 1, fine: 1 },
];
/** Places that build themselves; the rest stand on the grid of land in world.js. */
const BUILDERS = { city: async () => (await import('./city.js')).buildCity, coast: async () => (await import('./coast.js')).buildCoast, mine: async () => (await import('./mine.js')).buildMine };
const V = THREE.Vector3;
const disc = (soft) => { const c = document.createElement('canvas'); c.width = c.height = 128; soft(c.getContext('2d')); const t = new THREE.CanvasTexture(c); return t; };

export class Stage {
  constructor(holder, detail = null) {
    this.holder = holder;
    const phone = window.matchMedia('(pointer: coarse)').matches;
    this.level = detail ?? (phone ? 2 : 3);
    this.racers = [];
    this.slow = 0; this.cam = new THREE.PerspectiveCamera(60, 1, 0.3, 4000);
    this.eye = new V(); this.look = new V(); this.lastShadow = new V(1e6, 0, 0);
    new ResizeObserver(() => this.resize()).observe(holder);
  }

  /** Build the place in this light, unless it is already standing. */
  async load(mood, onShare = () => {}, place = 'hills') {
    if (this.mood === mood && this.place === place && this.world) return true;
    const mine = this.loading = {};
    this.world?.free(); this.world = null; this.mood = mood; this.place = place; lay(place);
    if (this.gl) { this.gl.dispose(); this.gl.forceContextLoss(); this.gl.domElement.remove(); }
    const gl = this.gl = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    gl.shadowMap.type = THREE.PCFShadowMap; gl.toneMapping = THREE.CustomToneMapping; gl.toneMappingExposure = MOODS[mood].exp;
    gl.shadowMap.autoUpdate = false;
    this.holder.prepend(gl.domElement);
    const pause = async (share) => { onShare(share); await new Promise((r) => setTimeout(r, 12)); if (this.loading !== mine) throw new Error('superseded'); };
    let world;
    try { await document.fonts.load('800 100px "Anek Latin"').catch(() => {}); await readyShapes(); await pause(0.02); const build = await BUILDERS[place]?.().catch((e) => { console.error(e); throw new Error('unfetched'); }) || buildWorld; await pause(0.03); world = await build(gl, mood, pause, { wide: this.level > 2 ? 4096 : 3072 }); } catch (e) { if (e.message === 'superseded') return false; throw e; }
    this.world = world; this.racers = []; this.addDust(); this.addTracks(); this.addStreaks(); if (world.mood.wet) this.addRain(); else this.rain = this.splash = null; if (world.mood.snow) this.addSnow(); else this.flakes = null;
    this.setDetail(this.level);
    this.resize();
    // Compile everything now, behind the loading words, and not on the first bend.
    this.snap(0, 0); gl.shadowMap.needsUpdate = this.D.shadow > 0;
    if (gl.compileAsync) await gl.compileAsync(world.scene, this.cam).catch(() => {});
    onShare(1);
    return this.loading === mine;
  }

  setDetail(level) {
    this.level = level; const D = this.D = DETAIL[level], { gl, world } = this;
    if (!world) return;
    gl.shadowMap.enabled = D.shadow > 0;
    world.fine.value = D.fine; const sun = world.sun; sun.castShadow = D.shadow > 0;
    if (D.shadow && sun.shadow.mapSize.x !== D.shadow) { sun.shadow.map?.dispose(); sun.shadow.map = null; sun.shadow.mapSize.set(D.shadow, D.shadow); }
    this.lastShadow.set(1e6, 0, 0);
    for (const r of this.racers) r.cast(D.live);
    this.resize();
  }

  resize() {
    const w = this.holder.clientWidth, h = this.holder.clientHeight;
    if (!w || !h || !this.gl || !this.D) return;
    this.gl.setPixelRatio(Math.min(devicePixelRatio || 1, this.D.ratio)); this.gl.setSize(w, h);
    this.cam.aspect = w / h; this.tall = clamp((h / w - 0.6) / 1.2, 0, 1);
  }

  /** Who is racing: [{kind, seat, dye}]. */
  setRacers(list) {
    const { scene, mood } = this.world;
    for (const r of this.racers) { scene.remove(r.group, r.blob, r.flames, ...(r.beam ? [r.beam] : [])); r.group.free(); }
    this.racers = list.map(({ kind, seat, dye, near }) => {
      const P = PAINT[dye][kind], group = vehicle(kind, { paint: P[0], second: P[1], num: P[2], lights: mood.lights, near }), body = group.body;
      if (kind === 'auto') { const d = driver(...SUITS[seat]); d.position.set(0, 0.82, 0.12); d.scale.setScalar(0.94); body.add(d); }
      group.matrixAutoUpdate = false; scene.add(group);
      this.shade ||= new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, alphaMap: disc((x) => { x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 22; i++) { const k = i / 22, m = 4 + k * 26; x.fillStyle = `rgba(255,255,255,${0.02 + k * 0.13})`; x.beginPath(); x.roundRect(m, m, 128 - 2 * m, 128 - 2 * m, 26 * (1 - k * 0.5)); x.fill(); } }) });
      const blob = new THREE.Mesh(new THREE.PlaneGeometry(kind === 'auto' ? 1.9 : 2.35, kind === 'auto' ? 3.3 : 4.9), this.shade); blob.matrixAutoUpdate = false; scene.add(blob);
      let beam = null;
      if (mood.lights) {
        this.beamOf !== mood && (this.beam = null); this.beamOf = mood; this.beam ||= new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a0').multiplyScalar(mood.wet ? 0.16 : 0.34), transparent: true, fog: false, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, map: disc((x) => { x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128); x.globalCompositeOperation = 'lighter'; for (const s of [46, 82]) { const g = x.createRadialGradient(s, 122, 2, s, 74, 62); g.addColorStop(0, '#999'); g.addColorStop(0.5, '#444'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } x.globalCompositeOperation = 'multiply'; for (const [q, w] of [[[0, 0, 0, 128], [0, 0.12, 0.72, 1]], [[0, 0, 128, 0], [0, 0.2, 0.8, 1]]]) { const g = x.createLinearGradient(...q); g.addColorStop(w[0], '#000'); g.addColorStop(w[1], '#fff'); g.addColorStop(w[2], '#fff'); g.addColorStop(w[3], '#000'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } }) });
        beam = new THREE.Mesh(new THREE.PlaneGeometry(7, 17), this.beam); beam.matrixAutoUpdate = false; scene.add(beam);
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(kind === 'auto' ? [0, 0.74, 1.32] : [0.6, 0.74, 2.02, -0.6, 0.74, 2.02], 3)); body.add(glow(g, '#ffe2b0', 1.5, 0.5));
        const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute(kind === 'auto' ? [0.5, 0.74, -1.42, -0.5, 0.74, -1.42] : [0.64, 0.88, -2.06, -0.64, 0.88, -2.06], 3)); body.add(glow(t, '#ff2a14', 0.9, 0.35));
      }
      const r = { kind, seat, group, body, near, flames: this.flames(group, mood), blob, beam, wh: group.wheels.map(() => 0), roll: 0, spin: 0, lean: 0, dive: 0, shown: true, cast: (on) => group.traverse((o) => { if (o.isMesh) o.castShadow = on; }) };
      r.cast(this.D.live); return r;
    });
  }

  /** Stand racer i where its driving says. */
  pose(i, o, dt, shown = true) {
    const r = this.racers[i]; if (!r) return;
    r.group.visible = r.blob.visible = shown; if (r.beam) r.beam.visible = shown; if (!shown) return;
    const q = this.world.deck(o.d, o.x), yaw = -o.h, T = time.value, tuk = r.kind === 'auto', far = q.p.distanceTo(this.eye), full = r.near || (far < 11 && this.level > 1);
    r.group.weigh(full);
    r.lean = lerp(r.lean, clamp((o.st || 0) * o.v * 0.0028 + (o.slip || 0) * 0.12, -0.11, 0.11) * (tuk ? 1.5 : 1), Math.min(1, dt * 7));
    r.dive = lerp(r.dive, clamp(((r.was ?? o.v) - o.v) / Math.max(dt, 0.004) * 0.0022 - (o.burn ? 0.045 : 0), -0.05, 0.055), Math.min(1, dt * 6)); r.was = o.v;
    r.group.matrix.copy(q.m).multiply(at(0, 0, 0, 0, yaw, 0)); r.group.matrixWorldNeedsUpdate = true;
    // Each wheel finds its own ground; the body rides on the four of them through its springs.
    r.spin += o.v * dt / r.group.R; const back = this.inv.copy(r.group.matrix).invert(), c = Math.cos(o.h), n = Math.sin(o.h), rough = Math.min(1, o.v / 16) * (o.dirt ? 2.6 : 1); let lift = 0, nose = 0, side = 0;
    r.group.wheels.forEach((w, k) => {
      const [x, z] = w.at; let y = 0; if (far < 60) y = clamp(this.world.deck(o.d + z * c + x * n, o.x + z * n - x * c).p.applyMatrix4(back).y, -0.13, 0.13) + (noise(o.d * 1.9 + k * 5.3, k * 9 + i) - 0.5) * 0.034 * rough;
      r.wh[k] = lerp(r.wh[k], y, dt ? Math.min(1, dt * 30) : 1); w.position.y = r.group.R + r.wh[k]; w.rotation.y = w.steers ? -(o.st || 0) * 0.42 : 0; w.hub.rotation.x = r.spin; lift += r.wh[k]; nose += r.wh[k] * z; side += r.wh[k] * x;
    });
    const m = r.group.wheels.length, soft = dt ? Math.min(1, dt * 11) : 1; r.up = lerp(r.up || 0, lift / m, soft); r.tip = lerp(r.tip || 0, -nose / m / 1.7, soft); r.tilt = lerp(r.tilt || 0, side / m / 0.7, soft);
    r.body.position.y = r.up; r.body.rotation.set(r.dive + r.tip * 0.8, 0, r.lean + r.tilt * 0.8);
    r.blaze = lerp(r.blaze || 0, o.burn > 0 ? 1 : 0, Math.min(1, dt * 9)); r.flames.forEach((f) => { f.visible = r.blaze > 0.02; f.material.uniforms.k.value = r.blaze; });
    if (this.level > 0) this.track(i, r, o);
    q.m.elements[13] += 0.05; r.blob.matrix.copy(q.m).multiply(at(0, 0, 0, -Math.PI / 2, 0, yaw)); r.blob.matrixWorldNeedsUpdate = true;
    if (r.beam) { const b = this.world.deck(o.d + 9.5 * Math.cos(o.h), clamp(o.x + 9.5 * Math.sin(o.h), -7, 7)); b.m.elements[13] += 0.1; r.beam.matrix.copy(b.m).multiply(at(0, 0, 0, -Math.PI / 2, 0, Math.PI + yaw)); r.beam.matrixWorldNeedsUpdate = true; }
    // Dust off the verge, smoke from a slide, spray in the rain.
    const { wet, snow } = this.world.mood, slide = Math.abs(o.slip || 0) > 0.16, want = o.v > 5 ? (o.dirt ? 34 : wet ? 26 : slide ? 40 : 10 + o.v * 0.5) + (o.burn ? 16 : 0) : 0; r.puffs = Math.min(6, (r.puffs || 0) + want * dt * (far < 90 ? 1 : 0.4));
    while (r.puffs > 1) { r.puffs--; const s = Math.random() > 0.5 ? 1 : -1, a = this.world.deck(o.d - (tuk ? 1.2 : 1.6), o.x + s * (tuk ? 0.62 : 0.76)); this.puff(a, o.v, wet && !o.dirt ? 1 : snow ? 3 : this.world.paved ? 2 : 0, o.dirt || slide ? 0.9 : 0.42); }
  }
  inv = new THREE.Matrix4();

  /** Fire from the exhausts while the nitro burns. */
  flames(group) {
    const g = this.flameShape ||= (() => { const P = [], U = [], I = []; for (const [x, y] of [[1, 0], [0, 1], [0.7, 0.7], [0.7, -0.7]]) { const k = P.length / 3; for (const [u, v] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { P.push(x * v * 0.15, y * v * 0.15, -u); U.push(u, v * 0.5 + 0.5); } I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); f.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); f.setIndex(I); return f; })();
    return group.pipes.map(([x, y, z], i) => {
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: time, k: { value: 0 }, at: { value: i * 3.7 } }, vertexShader: 'uniform float uT, k, at; varying vec2 u; void main(){ u = uv; vec3 p = position; float f = .72 + .28*sin(uT*47.+at)*sin(uT*31.+at*2.); p.z *= 1.75*k*f; p.xy *= 1.35*mix(.5, 1., sin(min(uv.x*2.2,1.)*1.57)) * (.6+.4*k); gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }',
        fragmentShader: 'uniform float uT, k, at; varying vec2 u; void main(){ float v = abs(u.y-.5)*2., t = u.x, n = sin(t*17.-uT*70.+at)*.5+.5, n2 = sin(t*39.-uT*111.+v*6.)*.5+.5; float w = (1.-t)*(.86+.24*n), body = smoothstep(w, w*.25, v)*smoothstep(1.,.55,t+.18*n2), core = smoothstep(w*.55, 0., v)*smoothstep(.62,.05,t); vec3 c = mix(vec3(1.,.28,.05), vec3(1.,.72,.22), core) * body*1.1 + vec3(.55,.75,1.)*core*1.5 + vec3(.12,.25,1.)*smoothstep(.22,.0,t)*body; gl_FragColor = vec4(c*k, 1.); }' }));
      m.position.set(x, y, z); m.visible = false; m.frustumCulled = false; group.body.add(m); return m;
    });
  }

  /** Two dark lines pressed into the road behind every vehicle. */
  addTracks() {
    const n = this.trackN = 64, q = 4 * 2 * n, g = new THREE.BufferGeometry(), I = []; for (let i = 0; i < q; i++) I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    for (const [k, w] of [['position', 3], ['born', 1], ['uv', 2]]) { const a = new THREE.BufferAttribute(new Float32Array(q * 4 * w).fill(k === 'born' ? -99 : 0), w); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.setIndex(I); for (let i = 0; i < q; i++) for (let c = 0; c < 4; c++) g.attributes.uv.setXY(i * 4 + c, c & 1, c >> 1);
    const { wet, snow } = this.world.mood; this.tracks = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide, uniforms: { uT: time, dark: { value: snow ? 0.30 : wet ? 0.34 : 0.30 } }, vertexShader: 'attribute float born; uniform float uT; varying float a; varying vec2 u; void main(){ u = uv; vec4 p = modelViewMatrix*vec4(position,1.); a = clamp(1.-(uT-born)/7.,0.,1.)*(1.-smoothstep(30.,55.,-p.z)); gl_Position = projectionMatrix*p; }', fragmentShader: 'uniform float dark; varying float a; varying vec2 u; void main(){ float e = smoothstep(0.,.22,u.x)*smoothstep(1.,.78,u.x), t = .8 + .2*smoothstep(.3,.6, abs(fract(u.y*3. + abs(u.x-.5)*1.1)-.5)*2.); gl_FragColor = vec4(.03,.02,.012, a*dark*e*t); }' }));
    this.tracks.frustumCulled = false; this.world.scene.add(this.tracks); this.trail = [0, 1, 2, 3].map(() => ({ at: 0, last: null, d: 0 }));
  }
  track(i, r, o) {
    const t = this.trail[i], tuk = r.kind === 'auto'; if (!t) return; if (o.v < 1 || Math.abs(o.d - t.d) > 12) { t.last = null; t.d = o.d; return; } if (o.d - t.d < 0.75) return; t.d = o.d;
    const g = this.tracks.geometry, P = g.attributes.position, B = g.attributes.born, w = tuk ? 0.08 : 0.115, half = tuk ? 0.62 : 0.79, z = tuk ? -0.95 : -1.25, c = Math.cos(o.h), n = Math.sin(o.h), now = [1, -1].map((s) => [-w, w].map((e) => { const x = s * half + e, p = this.world.deck(o.d + z * c + x * n, o.x + z * n - x * c).p; p.y += 0.012; return p; }));
    if (t.last) for (let s = 0; s < 2; s++) { const k = (i * 2 * this.trackN + s * this.trackN + t.at) * 4; [t.last[s][0], t.last[s][1], now[s][0], now[s][1]].forEach((p, j) => { P.setXYZ(k + j, p.x, p.y, p.z); B.setX(k + j, time.value); }); }
    t.at = (t.at + 1) % this.trackN; t.last = now; P.needsUpdate = B.needsUpdate = true;
  }

  /** Air rushing past while the nitro burns. */
  addStreaks() {
    const R = rng(21), n = 150, P = new Float32Array(n * 6), E = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = [R(), R(), R()]; P.set([...a, ...a], i * 6); E[i * 2 + 1] = 1.6 + R() * 2.6; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('end', new THREE.BufferAttribute(E, 1));
    this.streaks = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { eye: { value: this.eye }, way: { value: new V(0, 0, 1) }, k: { value: 0 } },
      vertexShader: 'attribute float end; uniform vec3 eye, way; uniform float k; varying float a; void main(){ vec3 box = vec3(30.,13.,30.), p = mod(position*box - eye + box*.5, box) - box*.5 + eye; vec3 q = p - eye; float off = length(q - way*dot(q,way)); p += way*end*k; vec4 v = viewMatrix*vec4(p,1.); a = .5*k*smoothstep(1.6,4.2,off)*(1.-smoothstep(9.,15.,-v.z))*smoothstep(.6,2.,-v.z)*(end > 0. ? 0. : 1.); gl_Position = projectionMatrix*v; }',
      fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(1.,.96,.88,a); }' })); this.streaks.frustumCulled = false; this.streaks.visible = false; this.world.scene.add(this.streaks);
  }

  addDust() {
    const n = this.dustN = 420, g = new THREE.BufferGeometry(); this.dust = Array.from({ length: n }, () => ({ age: 9, life: 1, p: new V(), v: new V(), size: 1, a: 0 })); this.dustAt = 0;
    for (const [k, w] of [['position', 3], ['look', 2], ['tint', 3]]) { const a = new THREE.BufferAttribute(new Float32Array(n * w), w); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
    const map = disc((x) => { const R = rng(3); for (let i = 0; i < 26; i++) { const a = R() * 7, d = R() * 30, r = 10 + R() * 22, X = 64 + Math.cos(a) * d, Y = 64 + Math.sin(a) * d, z = x.createRadialGradient(X, Y, 0, X, Y, r); z.addColorStop(0, 'rgba(255,255,255,.28)'); z.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = z; x.fillRect(0, 0, 128, 128); } });
    this.dustPts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: map }, h: { value: 700 } },
      vertexShader: 'attribute vec2 look; attribute vec3 tint; varying float a; varying vec3 c; uniform float h; void main(){ a = look.y; c = tint; vec4 p = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*p; gl_PointSize = look.x * projectionMatrix[1][1] * h * .5 / max(-p.z,.6); a *= smoothstep(.8, 3.2, -p.z); }',
      fragmentShader: 'uniform sampler2D map; varying float a; varying vec3 c; void main(){ gl_FragColor = vec4(pow(c, vec3(.4545)), texture2D(map, gl_PointCoord).a * a); }' }));
    this.dustPts.frustumCulled = false; this.world.scene.add(this.dustPts);
  }
  puff(q, v, sort, thick = 1) {
    const d = this.dust[this.dustAt = (this.dustAt + 1) % this.dustN], j = () => Math.random() - 0.5; d.age = 0; d.life = sort === 1 ? 0.55 : 0.8 + Math.random() * 0.5; d.sort = sort; d.size = 0.5 + Math.random() * 0.5; d.a = (sort === 1 ? 0.24 : sort === 3 ? 0.34 : 0.36) * thick;
    d.p.copy(q.p).add(new V(j() * 0.3, 0.12, j() * 0.3)); d.v.copy(q.t).multiplyScalar(v * 0.25).add(new V(j() * 1.6, 0.9 + Math.random() * 1.2, j() * 1.6));
  }
  moveDust(dt) {
    const g = this.dustPts.geometry, P = g.attributes.position, L = g.attributes.look, C = g.attributes.tint, tint = this.dustTint ||= [new THREE.Color('#b98f66'), new THREE.Color('#dfe6e6'), new THREE.Color('#cfccc6'), new THREE.Color('#eef3f8')], dim = this.world.mood.dust ?? (this.mood === 'dusk' ? 0.55 : this.mood === 'monsoon' ? 0.8 : 1);
    this.dust.forEach((d, i) => { d.age += dt; const k = d.age / d.life; if (k >= 1) { L.setXY(i, 0, 0); return; } d.v.multiplyScalar(1 - 2.2 * dt); d.p.addScaledVector(d.v, dt); P.setXYZ(i, d.p.x, d.p.y, d.p.z); L.setXY(i, d.size * (1 + k * 3.4), d.a * (1 - k) * Math.min(1, k * 7)); const c = tint[d.sort]; C.setXYZ(i, c.r * dim, c.g * dim, c.b * dim); });
    P.needsUpdate = L.needsUpdate = C.needsUpdate = true; this.dustPts.material.uniforms.h.value = this.holder.clientHeight * this.gl.getPixelRatio();
  }
  addRain() {
    const R = rng(8), n = 1500, P = new Float32Array(n * 6), E = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = [R(), R(), R()]; P.set([...a, ...a], i * 6); E[i * 2 + 1] = 0.5 + R() * 0.6; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('end', new THREE.BufferAttribute(E, 1));
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: time, eye: { value: this.eye }, rush: { value: new V() } },
      vertexShader: 'attribute float end; uniform float uT; uniform vec3 eye, rush; varying float a; void main(){ vec3 box = vec3(44.,24.,44.); vec3 p = position*box; p.y -= uT*17.; p = mod(p - eye + box*.5, box) - box*.5 + eye; vec3 dirn = normalize(vec3(-1.2,-17.,0.) - rush); p += dirn*end; vec4 v = viewMatrix*vec4(p,1.); a = .34*smoothstep(1.5,5.,-v.z)*(1.-smoothstep(14.,24.,-v.z)); gl_Position = projectionMatrix*v; }',
      fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(.90,.94,.95,a); }' }));
    this.rain.frustumCulled = false; this.world.scene.add(this.rain);
    // Where the drops land: small crowns of water that jump somewhere else each time.
    const m = 420, S = new Float32Array(m * 3); for (let i = 0; i < S.length; i++) S[i] = R(); const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(S, 3)); const map = this.world.map;
    this.splash = new THREE.Points(h, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: time, hT: { value: map }, mid: { value: new V() }, h: { value: 700 } }, vertexShader: `uniform highp sampler2D hT; uniform float uT, h; uniform vec3 mid; varying float t; ${lookUp(map)} void main(){ float c = uT*2.3 + position.z*7.; t = fract(c); vec2 j = fract(position.xy + floor(c)*vec2(.618,.414)), p = (j-.5)*34. + mid.xz; vec3 g = look(p); float road = 1.-smoothstep(4.4,5.6,g.y); vec4 v = viewMatrix*vec4(p.x, g.x + road*.12 + .05, p.y, 1.); gl_Position = projectionMatrix*v; gl_PointSize = (.10+.16*t)*projectionMatrix[1][1]*h*.5/max(-v.z,.6); }`,
      fragmentShader: 'varying float t; void main(){ vec2 q = (gl_PointCoord-vec2(.5,.62))*vec2(2.,4.6); float r = length(q), a = smoothstep(.16,0.,abs(r-t*.9))*(1.-t); vec2 d = gl_PointCoord-vec2(.5,.5-.28*sin(t*3.14)); a += smoothstep(.07,.02,length(d))*(1.-t)*.8; gl_FragColor = vec4(.88,.93,.95,a*.55); }' })); this.splash.frustumCulled = false; this.world.scene.add(this.splash);
  }
  addSnow() {
    const R = rng(8), n = 1300, P = new Float32Array(n * 3); for (let i = 0; i < P.length; i++) P[i] = R(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    this.flakes = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: time, eye: { value: this.eye }, h: { value: 700 } }, vertexShader: 'uniform float uT, h; uniform vec3 eye; varying float a; void main(){ vec3 box = vec3(36.,18.,36.), p = position*box; p.y -= uT*(1.5+position.x*1.2); p.x += uT*1.1 + sin(uT*1.3+position.z*40.)*.35; p.z += cos(uT*1.1+position.x*40.)*.3; p = mod(p - eye + box*.5, box) - box*.5 + eye; vec4 v = viewMatrix*vec4(p,1.); a = .9*smoothstep(.8,2.4,-v.z)*(1.-smoothstep(12.,18.,-v.z)); gl_Position = projectionMatrix*v; gl_PointSize = clamp((.022+.03*fract(position.y*7.))*projectionMatrix[1][1]*h*.5/max(-v.z,.5), 1.5, 26.); }',
      fragmentShader: 'varying float a; void main(){ float d = length(gl_PointCoord-.5)*2.; gl_FragColor = vec4(1.,1.,1., a*smoothstep(1.,.25,d)); }' })); this.flakes.frustumCulled = false; this.world.scene.add(this.flakes);
  }

  /** Follow racer o. mode: 'chase', or 'orbit' round someone who has finished. */
  follow(o, dt, mode = 'chase', turn = 0) {
    const cam = this.cam, tall = this.tall || 0, quick = clamp(o.v / 38, 0, 1.1), snap = dt === 0;
    if (mode === 'orbit') {
      const q = this.world.deck(o.d, o.x), a = turn * 0.4 + 2.4, r = 6.6 + tall * 3, c = q.p.clone().addScaledVector(q.t, Math.cos(a) * r).addScaledVector(q.r, Math.sin(a) * Math.min(r, 5.6)); c.y = Math.max(c.y + 2.1, this.world.G.h(c.x, c.z) + 1.4);
      this.eye.lerp(c, snap ? 1 : Math.min(1, dt * 2.5)); this.look.lerp(q.p.clone().add(new V(0, 0.9, 0)), snap ? 1 : Math.min(1, dt * 6)); cam.fov = lerp(48, 62, tall); this.held = null;
    } else {
      // Held in road terms, so that the camera swings round each bend behind you.
      const H = this.held ||= { x: o.x * 0.9, h: 0 }; H.x = lerp(H.x, o.x * 0.9, snap ? 1 : Math.min(1, dt * 5)); H.h = lerp(H.h, o.h * 0.5, snap ? 1 : Math.min(1, dt * 4));
      const back = 7.3 + tall * 1.5 - (o.kind === 'auto' ? 0.5 : 0), k = bend(START + o.d + 8), e = this.world.deck(o.d - back * Math.cos(H.h), clamp(H.x - back * Math.sin(H.h), -6.4, 6.4)), t = this.world.deck(o.d + 15 - tall * 7.5, H.x * (0.6 + tall * 0.25) + Math.sin(H.h) * (9 - tall * 4) + k * (26 - tall * 20));
      this.eye.copy(e.p); this.eye.y += 2.35 + tall * 0.75; this.eye.y = Math.max(this.eye.y, this.world.G.h(this.eye.x, this.eye.z) + 1.2);
      this.look.copy(t.p); this.look.y += 1.1 - tall * 0.2; const jolt = o.dirt && o.v > 5 ? Math.sin(time.value * 53) * 0.03 : this.rush > 0.05 ? Math.sin(time.value * 61) * 0.012 * this.rush : 0; this.eye.y += jolt;
      this.rush = lerp(this.rush || 0, o.burn > 0 ? 1 : 0, snap ? 1 : Math.min(1, dt * (o.burn > 0 ? 5 : 2.2)));
      cam.fov = lerp(lerp(55, 64, quick), lerp(70, 78, quick), tall) + this.rush * lerp(11, 9, tall);
      this.streaks.visible = this.rush > 0.03; if (this.streaks.visible) { this.streaks.material.uniforms.k.value = this.rush; this.streaks.material.uniforms.way.value.copy(t.p).sub(e.p).normalize(); }
    }
    cam.position.copy(this.eye); cam.lookAt(this.look); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    if (this.rain) { const q = this.world.deck(o.d, 0); this.rain.material.uniforms.rush.value.copy(q.t).multiplyScalar(o.v * 0.55); }
  }
  snap(d, x) { this.held = null; this.follow({ d, x, h: 0, v: 0, kind: 'car' }, 0); this.world.copies(this.eye.x, this.eye.z, this.D.far); }

  draw(dt) {
    const { world, gl, cam, D } = this; if (!world) return;
    time.value += dt; this.moveDust(dt);
    this.count = (this.count || 0) + 1;
    { const f = this.gaze ||= new V(); cam.getWorldDirection(f); f.y = 0; f.normalize(); for (const c of world.carpets) c.follow(cam.position, f, D.grass, 0.55 + 0.45 * Math.sqrt(D.grass)); }
    if (this.count % 12 === 1) world.copies(cam.position.x, cam.position.z, D.far);
    if (this.splash) { this.splash.material.uniforms.mid.value.copy(this.gaze).multiplyScalar(13).add(cam.position); this.splash.material.uniforms.h.value = this.dustPts.material.uniforms.h.value; } if (this.flakes) this.flakes.material.uniforms.h.value = this.dustPts.material.uniforms.h.value;
    if (D.shadow) {
      // Standing things only need their shadows redrawn as you move on; cars sit on a soft one of their own.
      const f = this.ahead ||= new V(); cam.getWorldDirection(f); f.y = 0; f.normalize().multiplyScalar(D.live ? 44 : 40).add(cam.position);
      if (D.live || f.distanceTo(this.lastShadow) > 9) { this.lastShadow.copy(f); world.focus(f, D.live ? 62 : 56); gl.shadowMap.needsUpdate = true; }
    }
    gl.render(world.scene, cam);
  }

  /** Called with each frame's length while racing: step the detail down if the phone can't keep up. */
  pace(ms) {
    if (ms > 250) return false;                          // the page was hidden
    this.slow = this.slow * 0.985 + ms * 0.015; this.seen = (this.seen || 0) + 1;
    if (this.seen < 100 || this.slow < 23 || this.level === 0) return false;
    this.seen = 0; this.slow = 0; this.setDetail(this.level - 1); return true;
  }

  /** Where on the screen a point above racer i is, or null if behind. */
  above(i) {
    const r = this.racers[i]; if (!r?.group.visible) return null;
    const p = new V().setFromMatrixPosition(r.group.matrix); p.y += r.kind === 'auto' ? 2.5 : 2.05; const far = p.distanceTo(this.eye); p.project(this.cam);
    return p.z < 1 && Math.abs(p.x) < 0.98 && Math.abs(p.y) < 1 ? { x: (p.x + 1) / 2, y: (1 - p.y) / 2, far } : null;
  }
}
