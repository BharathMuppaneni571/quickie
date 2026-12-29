// The picture: renderer, camera, racers, dust and rain, and how much detail this phone gets.

import { THREE, rng, at, clamp, lerp } from './geo.js';
import { LENGTH, START, bend } from './track.js';
import { buildWorld, glow, MOODS } from './world.js';
import { rallyCar, racingAuto, driver } from './vehicles.js';
import { time } from './plants.js';

/** Paint for each seat: car, auto, and the colour of the player's name. */
export const PAINT = [
  { car: ['#c92a22', '#f6efdf', 7], auto: ['#c92a22', '#f0e6cf', 7], tag: '#c92a22', ink: '#ffffff' },
  { car: ['#1f6fb2', '#f6efdf', 12], auto: ['#2369b0', '#1c1d20', 12], tag: '#1f6fb2', ink: '#ffffff' },
  { car: ['#f2a51a', '#1c1d20', 4], auto: ['#f2b01e', '#1c1d20', 4], tag: '#f2a51a', ink: '#2b1a02' },
  { car: ['#e9e4d6', '#1d7a5a', 21], auto: ['#1c8a56', '#e9b52c', 21], tag: '#1c7d50', ink: '#ffffff' },
];
const SUITS = [['#23466e', '#f6efdf'], ['#7a1420', '#f2b01e'], ['#2b2c30', '#c92a22'], ['#1c6a4c', '#f6efdf']];

/** From the lightest picture to the fullest. `live`: shadows redrawn every frame, cars included. */
const DETAIL = [
  { ratio: 1.25, shadow: 0, far: 0.5, live: false },
  { ratio: 1.6, shadow: 1024, far: 0.62, live: false },
  { ratio: 2, shadow: 2048, far: 0.85, live: false },
  { ratio: 2, shadow: 3072, far: 1.5, live: true },
];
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
  async load(mood, onShare = () => {}) {
    if (this.mood === mood && this.world) return true;
    const mine = this.loading = {};
    this.world = null; this.mood = mood;
    if (this.gl) { this.gl.dispose(); this.gl.forceContextLoss(); this.gl.domElement.remove(); }
    const gl = this.gl = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    gl.shadowMap.type = THREE.PCFShadowMap; gl.toneMapping = THREE.CustomToneMapping; gl.toneMappingExposure = MOODS[mood].exp;
    gl.shadowMap.autoUpdate = false;
    this.holder.prepend(gl.domElement);
    const pause = async (share) => { onShare(share); await new Promise((r) => setTimeout(r, 12)); if (this.loading !== mine) throw new Error('superseded'); };
    let world;
    try { await document.fonts.load('800 100px "Anek Latin"').catch(() => {}); await pause(0.02); world = await buildWorld(gl, mood, pause); } catch (e) { if (e.message === 'superseded') return false; throw e; }
    this.world = world; this.racers = []; this.addDust(); if (world.mood.wet) this.addRain();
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
    const sun = world.sun; sun.castShadow = D.shadow > 0;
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

  /** Who is racing: [{kind, seat}]. */
  setRacers(list) {
    const { scene, mood } = this.world;
    for (const r of this.racers) scene.remove(r.group, r.blob, ...(r.beam ? [r.beam] : []));
    this.racers = list.map(({ kind, seat }) => {
      const P = PAINT[seat][kind], group = kind === 'auto' ? racingAuto({ paint: P[0], hood: P[1], num: P[2], lights: mood.lights }) : rallyCar({ paint: P[0], second: P[1], num: P[2], lights: mood.lights });
      if (kind === 'auto') { const d = driver(...SUITS[seat]); d.position.set(0, 0.84, 0.08); group.add(d); }
      group.matrixAutoUpdate = false; scene.add(group);
      this.shade ||= new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, alphaMap: disc((x) => { x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 22; i++) { const k = i / 22, m = 4 + k * 26; x.fillStyle = `rgba(255,255,255,${0.02 + k * 0.13})`; x.beginPath(); x.roundRect(m, m, 128 - 2 * m, 128 - 2 * m, 26 * (1 - k * 0.5)); x.fill(); } }) });
      const blob = new THREE.Mesh(new THREE.PlaneGeometry(kind === 'auto' ? 2.1 : 2.5, kind === 'auto' ? 3.5 : 4.9), this.shade); blob.matrixAutoUpdate = false; scene.add(blob);
      let beam = null;
      if (mood.lights) {
        this.beam ||= new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a0').multiplyScalar(0.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, map: disc((x) => { x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128); x.globalCompositeOperation = 'lighter'; for (const s of [46, 82]) { const g = x.createRadialGradient(s, 122, 2, s, 74, 62); g.addColorStop(0, '#999'); g.addColorStop(0.5, '#444'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } x.globalCompositeOperation = 'multiply'; for (const [q, w] of [[[0, 0, 0, 128], [0, 0.12, 0.72, 1]], [[0, 0, 128, 0], [0, 0.2, 0.8, 1]]]) { const g = x.createLinearGradient(...q); g.addColorStop(w[0], '#000'); g.addColorStop(w[1], '#fff'); g.addColorStop(w[2], '#fff'); g.addColorStop(w[3], '#000'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } }) });
        beam = new THREE.Mesh(new THREE.PlaneGeometry(7, 17), this.beam); beam.matrixAutoUpdate = false; scene.add(beam);
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(kind === 'auto' ? [0, 0.8, 1.25] : [0.6, 0.57, 1.95, -0.6, 0.57, 1.95], 3)); group.add(glow(g, '#ffe2b0', 1.5, 0.5));
        const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute(kind === 'auto' ? [0.52, 0.86, -1.45, -0.52, 0.86, -1.45] : [0.56, 0.73, -2, -0.56, 0.73, -2], 3)); group.add(glow(t, '#ff2a14', 0.9, 0.35));
      }
      const r = { kind, seat, group, blob, beam, roll: 0, spin: 0, lean: 0, dive: 0, shown: true, cast: (on) => group.traverse((o) => { if (o.isMesh) o.castShadow = on; }) };
      r.cast(this.D.live); return r;
    });
  }

  /** Stand racer i where its driving says. */
  pose(i, o, dt, shown = true) {
    const r = this.racers[i]; if (!r) return;
    r.group.visible = r.blob.visible = shown; if (r.beam) r.beam.visible = shown; if (!shown) return;
    const q = this.world.deck(o.d, o.x), yaw = -o.h, shake = o.dirt && o.v > 4 ? 1 : 0, T = time.value;
    r.lean = lerp(r.lean, clamp((o.st || 0) * o.v * 0.0028 + (o.slip || 0) * 0.12, -0.11, 0.11) * (r.kind === 'auto' ? 1.5 : 1), Math.min(1, dt * 7));
    r.dive = lerp(r.dive, clamp(((r.was ?? o.v) - o.v) / Math.max(dt, 0.004) * 0.0022, -0.03, 0.055), Math.min(1, dt * 6)); r.was = o.v;
    const jolt = shake * (Math.sin(T * 41 + i) * 0.022 + Math.sin(T * 67) * 0.014);
    r.group.matrix.copy(q.m).multiply(at(0, jolt, 0, r.dive + jolt * 0.35, yaw, r.lean)); r.group.matrixWorldNeedsUpdate = true;
    q.m.elements[13] += 0.05; r.blob.matrix.copy(q.m).multiply(at(0, 0, 0, -Math.PI / 2, 0, yaw)); r.blob.matrixWorldNeedsUpdate = true;
    if (r.beam) { const b = this.world.deck(o.d + 9.5 * Math.cos(o.h), clamp(o.x + 9.5 * Math.sin(o.h), -7, 7)); b.m.elements[13] += 0.1; r.beam.matrix.copy(b.m).multiply(at(0, 0, 0, -Math.PI / 2, 0, Math.PI + yaw)); r.beam.matrixWorldNeedsUpdate = true; }
    r.spin += o.v * dt / (r.kind === 'auto' ? 0.24 : 0.33);
    r.group.wheels.forEach((w, k) => { const front = r.kind === 'auto' ? k === 0 : k < 2; w.rotation.y = front ? -(o.st || 0) * 0.42 : 0; w.children[0].rotation.x = r.spin; });
    // Dust off the verge, smoke from a slide, spray in the rain.
    const wet = this.world.mood.wet, want = o.v > 5 ? (o.dirt ? 34 : wet ? 26 : Math.abs(o.slip || 0) > 0.16 ? 30 : 0) : 0; r.puffs = (r.puffs || 0) + want * dt;
    while (r.puffs > 1) { r.puffs--; const s = Math.random() > 0.5 ? 1 : -1, a = this.world.deck(o.d - (r.kind === 'auto' ? 1.2 : 1.6), o.x + s * (r.kind === 'auto' ? 0.62 : 0.76)); this.puff(a, o.v, wet && !o.dirt ? 1 : o.dirt ? 0 : 2); }
  }

  addDust() {
    const n = this.dustN = 260, g = new THREE.BufferGeometry(); this.dust = Array.from({ length: n }, () => ({ age: 9, life: 1, p: new V(), v: new V(), size: 1, a: 0 })); this.dustAt = 0;
    for (const [k, w] of [['position', 3], ['look', 2], ['tint', 3]]) { const a = new THREE.BufferAttribute(new Float32Array(n * w), w); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
    const map = disc((x) => { const R = rng(3); for (let i = 0; i < 26; i++) { const a = R() * 7, d = R() * 30, r = 10 + R() * 22, X = 64 + Math.cos(a) * d, Y = 64 + Math.sin(a) * d, z = x.createRadialGradient(X, Y, 0, X, Y, r); z.addColorStop(0, 'rgba(255,255,255,.28)'); z.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = z; x.fillRect(0, 0, 128, 128); } });
    this.dustPts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: map }, h: { value: 700 } },
      vertexShader: 'attribute vec2 look; attribute vec3 tint; varying float a; varying vec3 c; uniform float h; void main(){ a = look.y; c = tint; vec4 p = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*p; gl_PointSize = look.x * projectionMatrix[1][1] * h * .5 / max(-p.z,.6); a *= smoothstep(.8, 3.2, -p.z); }',
      fragmentShader: 'uniform sampler2D map; varying float a; varying vec3 c; void main(){ gl_FragColor = vec4(pow(c, vec3(.4545)), texture2D(map, gl_PointCoord).a * a); }' }));
    this.dustPts.frustumCulled = false; this.world.scene.add(this.dustPts);
  }
  puff(q, v, sort) {
    const d = this.dust[this.dustAt = (this.dustAt + 1) % this.dustN], j = () => Math.random() - 0.5; d.age = 0; d.life = sort === 1 ? 0.55 : 0.9; d.sort = sort; d.size = 0.4 + Math.random() * 0.3; d.a = sort === 1 ? 0.24 : sort ? 0.2 : 0.42;
    d.p.copy(q.p).add(new V(j() * 0.3, 0.12, j() * 0.3)); d.v.copy(q.t).multiplyScalar(v * 0.25).add(new V(j() * 1.6, 0.9 + Math.random() * 1.2, j() * 1.6));
  }
  moveDust(dt) {
    const g = this.dustPts.geometry, P = g.attributes.position, L = g.attributes.look, C = g.attributes.tint, tint = this.dustTint ||= [new THREE.Color('#d39a6a'), new THREE.Color('#e4ebea'), new THREE.Color('#cfccc6')], dim = this.mood === 'dusk' ? 0.55 : 1;
    this.dust.forEach((d, i) => { d.age += dt; const k = d.age / d.life; if (k >= 1) { L.setXY(i, 0, 0); return; } d.v.multiplyScalar(1 - 2.2 * dt); d.p.addScaledVector(d.v, dt); P.setXYZ(i, d.p.x, d.p.y, d.p.z); L.setXY(i, d.size * (1 + k * 3.2), d.a * (1 - k)); const c = tint[d.sort]; C.setXYZ(i, c.r * dim, c.g * dim, c.b * dim); });
    P.needsUpdate = L.needsUpdate = C.needsUpdate = true; this.dustPts.material.uniforms.h.value = this.holder.clientHeight * this.gl.getPixelRatio();
  }
  addRain() {
    const R = rng(8), n = 1500, P = new Float32Array(n * 6), E = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = [R(), R(), R()]; P.set([...a, ...a], i * 6); E[i * 2 + 1] = 0.5 + R() * 0.6; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('end', new THREE.BufferAttribute(E, 1));
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: time, eye: { value: this.eye }, rush: { value: new V() } },
      vertexShader: 'attribute float end; uniform float uT; uniform vec3 eye, rush; varying float a; void main(){ vec3 box = vec3(44.,24.,44.); vec3 p = position*box; p.y -= uT*17.; p = mod(p - eye + box*.5, box) - box*.5 + eye; vec3 dirn = normalize(vec3(-1.2,-17.,0.) - rush); p += dirn*end; vec4 v = viewMatrix*vec4(p,1.); a = .34*smoothstep(1.5,5.,-v.z)*(1.-smoothstep(14.,24.,-v.z)); gl_Position = projectionMatrix*v; }',
      fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(.90,.94,.95,a); }' }));
    this.rain.frustumCulled = false; this.world.scene.add(this.rain);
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
      this.look.copy(t.p); this.look.y += 1.1 - tall * 0.2; const jolt = o.dirt && o.v > 5 ? Math.sin(time.value * 53) * 0.03 : 0; this.eye.y += jolt;
      cam.fov = lerp(lerp(55, 64, quick), lerp(70, 78, quick), tall);
    }
    cam.position.copy(this.eye); cam.lookAt(this.look); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    if (this.rain) { const q = this.world.deck(o.d, 0); this.rain.material.uniforms.rush.value.copy(q.t).multiplyScalar(o.v * 0.55); }
  }
  snap(d, x) { this.held = null; this.follow({ d, x, h: 0, v: 0, kind: 'car' }, 0); this.world.copies(this.eye.x, this.eye.z, this.D.far); }

  draw(dt) {
    const { world, gl, cam, D } = this; if (!world) return;
    time.value += dt; this.moveDust(dt);
    this.count = (this.count || 0) + 1;
    if (this.count % 12 === 1) world.copies(cam.position.x, cam.position.z, D.far);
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
