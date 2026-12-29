// The rally hatchback and the auto-rickshaw: bodies sculpted beforehand, painted here for whoever drives them.

import { THREE, rng, join, at, canvas, texture, lerp, smooth, noise } from './geo.js';
const V = THREE.Vector3, TAU = Math.PI * 2;

/** The two bodies, each in a fine and a light weight, fetched once. */
let shapes = null, ready = null;
export function loadShapes() {
  shapes ||= Promise.all(['car', 'auto'].map(async (name) => {
    const r = await fetch(new URL(`../img/look/${name}.bin`, import.meta.url)); if (!r.ok) throw new Error(`no ${name}`);
    const b = await r.arrayBuffer(), head = new Uint32Array(b, 0, 5), out = []; let o = 20;
    for (let i = 0; i < head[0]; i++) {
      const n = head[1 + i * 2], m = head[2 + i * 2], g = new THREE.BufferGeometry(), q = new Int16Array(b, o, n * 3), P = new Float32Array(n * 3); o += 2 * (n * 3 + (n % 2)); for (let k = 0; k < q.length; k++) P[k] = q[k] / 12000;
      const s = new Int8Array(b, o, n * 4), Q = new Float32Array(n * 3); o += n * 4; for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++) Q[k * 3 + c] = s[k * 4 + c] / 127;
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o, m), 1)); o += 2 * (m + (m % 2)); out.push(g);
    }
    return [name, out];
  })).then(Object.fromEntries).catch((e) => { shapes = null; throw e; });
  return shapes;
}

/* Paint and finish, drawn on four sides. In the second picture red is glass, green is rubber or plastic, blue is lit. */
const AX = [1.3, -1.25];
function livery({ paint, second, num }, tuk, S) {
  const W = 2 * S, L = 4.2 * S, H = 1.7 * S, r = rng(num * 7 + 3), GL = '#0a1013', TR = '#121314', dirt = S / 420;
  const pair = (w, h, f) => { const a = canvas(w, h, () => {}), b = canvas(w, h, () => {}), g = a.getContext('2d'), m = b.getContext('2d'); for (const c of [g, m]) c.lineJoin = c.lineCap = 'round'; g.fillStyle = paint; g.fillRect(0, 0, w, h); m.fillStyle = '#000'; m.fillRect(0, 0, w, h); f(g, m); const half = canvas(w / 2, h / 2, (c) => c.drawImage(b, 0, 0, w / 2, h / 2)), t = new THREE.CanvasTexture(half); t.anisotropy = 4; const k = texture(a, false); return [k, t]; };
  const both = (g, m, c, k, f) => { g.fillStyle = c; g.beginPath(); f(g); g.fill(); m.fillStyle = k; m.beginPath(); f(m); m.fill(); }, poly = (p) => (g) => { p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); };
  const seam = (g, f, w = 4) => { g.strokeStyle = 'rgba(8,8,9,.92)'; g.lineWidth = w * dirt; g.beginPath(); f(g); g.stroke(); }, say = (g, t, X, Y, q, c, face = '800') => { g.fillStyle = c; g.font = `${face} ${q * S}px "Anek Latin", sans-serif`; g.textAlign = 'center'; g.fillText(t, X, Y); };
  const badge = (g, X, Y, q) => { g.fillStyle = '#f6efdf'; g.beginPath(); g.arc(X, Y, q, 0, TAU); g.fill(); g.strokeStyle = '#17120e'; g.lineWidth = q * 0.07; g.stroke(); g.fillStyle = '#17120e'; g.font = `800 ${q * 1.35}px "Anek Latin", sans-serif`; g.textAlign = 'center'; g.fillText(num, X, Y + q * 0.48); };
  const mud = (g, m, w, h, from, k) => { for (let i = 0; i < 900; i++) { const Y = h - r() ** 1.7 * from, X = r() * w, q = (1 + r() ** 5 * 9) * dirt; g.fillStyle = `rgba(${88 + r() * 30},${62 + r() * 22},${38 + r() * 16},${0.25 + r() * 0.5})`; g.beginPath(); g.ellipse(X, Y, q, q * (0.7 + r()), r() * 3, 0, TAU); g.fill(); } const d = g.createLinearGradient(0, h - from, 0, h); d.addColorStop(0, 'rgba(104,76,48,0)'); d.addColorStop(1, `rgba(104,76,48,${0.75 * k})`); g.fillStyle = d; g.fillRect(0, h - from, w, from); const e = m.createLinearGradient(0, h - from, 0, h); e.addColorStop(0, 'rgba(0,150,0,0)'); e.addColorStop(1, `rgba(0,190,0,${k})`); m.fillStyle = e; m.fillRect(0, h - from, w, from); };
  const y = (v) => H - v * S, z = (v) => (v + 2.1) * S, x = (v) => (v + 1) * S, lamp = (g, m, X, Y, q, k = '#006') => { both(g, m, '#1a1b1d', '#040', (c) => c.arc(X, Y, q * 1.16, 0, TAU)); const s = g.createRadialGradient(X - q * 0.2, Y - q * 0.2, q * 0.1, X, Y, q); s.addColorStop(0, '#fffdf2'); s.addColorStop(0.6, '#e6e8e6'); s.addColorStop(1, '#9aa2a4'); g.fillStyle = s; g.beginPath(); g.arc(X, Y, q, 0, TAU); g.fill(); m.fillStyle = k; m.beginPath(); m.arc(X, Y, q, 0, TAU); m.fill(); };
  const glassy = (g, X, Y, w, h) => { const s = g.createLinearGradient(X, Y, X + w * 0.4, Y + h); s.addColorStop(0, 'rgba(150,176,186,.34)'); s.addColorStop(0.5, 'rgba(60,76,84,.12)'); s.addColorStop(1, 'rgba(0,0,0,0)'); return s; };
  if (tuk) {
    const hood = (g, m, w) => both(g, m, second, '#090', (c) => c.rect(0, 0, w, y(0.98)));
    const back = pair(W, H, (g, m) => { hood(g, m, W); for (let k = 0; k < 9; k++) { g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(x(-0.7 + k * 0.16), 0, 14 * dirt, y(0.98)); } both(g, m, '#10181b', '#f00', (c) => c.roundRect(x(-0.3), y(1.45), 0.6 * S, 0.24 * S, 0.07 * S)); seam(g, (c) => c.roundRect(x(-0.33), y(1.48), 0.66 * S, 0.3 * S, 0.085 * S), 7); say(g, 'QUICKIE', x(0), y(0.745), 0.15, '#f4ead0'); g.fillStyle = '#f2c21a'; g.fillRect(x(-0.2), y(0.66), 0.4 * S, 0.1 * S); say(g, `AP 40 T 00${String(num).padStart(2, '0')}`, x(0), y(0.585), 0.072, '#111'); for (const q of [-1, 1]) both(g, m, '#ff2414', '#00f', (c) => c.roundRect(x(q * 0.5) - 0.07 * S, y(0.8), 0.14 * S, 0.12 * S, 0.024 * S)); mud(g, m, W, H, 0.7 * S, 0.8); });
    const side = pair(L, H, (g, m) => { hood(g, m, L); both(g, m, '#f4ead0', '#000', (c) => c.rect(0, y(0.8), L, 0.05 * S)); badge(g, z(-0.95), y(1.2), 0.16 * S); mud(g, m, L, H, 0.7 * S, 0.8); });
    const top = pair(W, L, (g, m) => both(g, m, second, '#090', (c) => c.rect(0, 0, W, L)));
    const front = pair(W, H, (g, m) => { both(g, m, second, '#090', (c) => c.rect(0, 0, W, y(1.62))); both(g, m, TR, '#0a0', (c) => c.roundRect(x(-0.49), y(1.60), 0.98 * S, 0.60 * S, 0.06 * S)); both(g, m, GL, '#f00', (c) => c.roundRect(x(-0.45), y(1.565), 0.90 * S, 0.53 * S, 0.045 * S)); g.fillStyle = glassy(g, x(-0.45), y(1.565), 0.9 * S, 0.53 * S); g.beginPath(); g.roundRect(x(-0.45), y(1.565), 0.90 * S, 0.53 * S, 0.045 * S); g.fill(); both(g, m, '#f4ead0', '#000', (c) => c.rect(0, y(0.93), W, 0.045 * S)); lamp(g, m, x(0), y(0.74), 0.115 * S); for (const q of [-1, 1]) both(g, m, '#f39a1c', '#003', (c) => c.arc(x(q * 0.25), y(0.76), 0.032 * S, 0, TAU)); g.fillStyle = '#f2c21a'; g.fillRect(x(-0.15), y(0.555), 0.3 * S, 0.08 * S); say(g, `T 00${String(num).padStart(2, '0')}`, x(0), y(0.495), 0.06, '#111'); mud(g, m, W, H, 0.6 * S, 0.7); });
    return { side, top, back, front, badge: new V(-0.95, 1.2, 0.17) };
  }
  const side = pair(L, H, (g, m) => {
    both(g, m, second, '#000', poly([[z(-2.1), y(0.63)], [z(1.4), y(0.63)], [z(2.1), y(0.56)], [z(2.1), y(0.5)], [z(1.3), y(0.53)], [z(-2.1), y(0.5)]])); both(g, m, '#17120e', '#000', poly([[z(-2.1), y(0.48)], [z(1.3), y(0.51)], [z(2.1), y(0.48)], [z(2.1), y(0.455)], [z(1.3), y(0.485)], [z(-2.1), y(0.455)]]));
    both(g, m, TR, '#0c0', (c) => c.rect(0, y(0.4), L, H)); for (const q of AX) both(g, m, TR, '#0c0', (c) => { c.arc(z(q), y(0.37), 0.485 * S, 0, TAU); });
    both(g, m, TR, '#0a0', poly([[z(-1.72), y(1.005)], [z(0.86), y(1.005)], [z(0.1), y(1.41)], [z(-1.35), y(1.41)]])); for (const p of [[[-1.55, 1.035], [-1.02, 1.035], [-1.02, 1.375], [-1.3, 1.375]], [[-0.98, 1.035], [-0.22, 1.035], [-0.22, 1.38], [-0.98, 1.38]], [[-0.15, 1.035], [0.70, 1.035], [0.06, 1.38], [-0.15, 1.38]]]) both(g, m, GL, '#f00', poly(p.map(([a, b]) => [z(a), y(b)])));
    seam(g, (c) => { c.moveTo(z(-0.18), y(1.0)); c.lineTo(z(-0.2), y(0.42)); c.moveTo(z(0.78), y(1.0)); c.quadraticCurveTo(z(0.9), y(0.8), z(0.82), y(0.42)); c.moveTo(z(-1.0), y(1.0)); c.quadraticCurveTo(z(-1.02), y(0.9), z(-0.86), y(0.72)); c.lineTo(z(-0.78), y(0.42)); }); for (const q of [-0.12, -0.92]) both(g, m, TR, '#080', (c) => c.roundRect(z(q), y(0.9), 0.15 * S, 0.035 * S, 0.016 * S)); badge(g, z(0.32), y(0.76), 0.17 * S);
    both(g, m, '#ff2414', '#00f', poly([[z(-2.1), y(0.945)], [z(-1.8), y(0.935)], [z(-1.86), y(0.84)], [z(-2.1), y(0.80)]])); both(g, m, '#e8ebea', '#005', poly([[z(1.72), y(0.80)], [z(2.1), y(0.76)], [z(2.1), y(0.64)], [z(1.84), y(0.68)]])); mud(g, m, L, H, 0.75 * S, 0.7);
  });
  const top = pair(W, L, (g, m) => { for (const q of [-1, 1]) both(g, m, second, '#000', (c) => c.rect(x(q * 0.17) - 0.085 * S, 0, 0.17 * S, L)); const Z = (v) => (2.1 - v) * S; both(g, m, TR, '#0a0', poly([[x(-0.76), Z(0.9)], [x(0.76), Z(0.9)], [x(0.6), Z(0.12)], [x(-0.6), Z(0.12)]])); both(g, m, GL, '#f00', poly([[x(-0.7), Z(0.86)], [x(0.7), Z(0.86)], [x(0.55), Z(0.18)], [x(-0.55), Z(0.18)]])); both(g, m, TR, '#0a0', (c) => c.rect(x(-0.13), Z(0.13), 0.26 * S, 0.05 * S)); seam(g, (c) => { c.moveTo(x(-0.66), Z(2.0)); c.lineTo(x(-0.72), Z(0.95)); c.moveTo(x(0.66), Z(2.0)); c.lineTo(x(0.72), Z(0.95)); }); });
  const back = pair(W, H, (g, m) => {
    for (const q of [-1, 1]) both(g, m, second, '#000', (c) => c.rect(x(q * 0.17) - 0.085 * S, 0, 0.17 * S, H)); both(g, m, TR, '#0a0', poly([[x(-0.66), y(1.03)], [x(0.66), y(1.03)], [x(0.52), y(1.40)], [x(-0.52), y(1.40)]])); both(g, m, GL, '#f00', poly([[x(-0.61), y(1.06)], [x(0.61), y(1.06)], [x(0.48), y(1.375)], [x(-0.48), y(1.375)]])); g.strokeStyle = 'rgba(120,130,135,.22)'; g.lineWidth = 1.4; for (let k = 0; k < 9; k++) { g.beginPath(); g.moveTo(x(-0.56), y(1.09 + k * 0.03)); g.lineTo(x(0.56), y(1.09 + k * 0.03)); g.stroke(); }
    say(g, 'QUICKIE', x(0), y(1.30), 0.085, '#f6efdf'); both(g, m, '#1b1c1e', '#080', (c) => c.roundRect(x(-0.35), y(0.865), 0.7 * S, 0.16 * S, 0.033 * S)); both(g, m, '#f2c21a', '#000', (c) => c.roundRect(x(-0.235), y(0.838), 0.47 * S, 0.105 * S, 0.02 * S)); say(g, `AP 40 HR ${1200 + num}`, x(0), y(0.76), 0.074, '#15130f');
    for (const q of [-1, 1]) { const P = (a, b) => [x(q * a), y(b)]; both(g, m, '#3a0605', '#200', poly([P(0.40, 0.955), P(0.84, 0.955), P(0.84, 0.80), P(0.5, 0.82), P(0.43, 0.88)])); both(g, m, '#ff2a16', '#00f', poly([P(0.44, 0.94), P(0.84, 0.94), P(0.84, 0.915), P(0.455, 0.915)])); both(g, m, '#ff2a16', '#00f', poly([P(0.62, 0.895), P(0.84, 0.895), P(0.84, 0.835), P(0.64, 0.842)])); both(g, m, '#e8e2d2', '#003', poly([P(0.48, 0.895), P(0.6, 0.895), P(0.61, 0.848), P(0.515, 0.85)])); }
    seam(g, (c) => { c.moveTo(x(-0.72), y(1.0)); c.lineTo(x(-0.42), y(0.965)); c.lineTo(x(-0.44), y(0.69)); c.lineTo(x(0.44), y(0.69)); c.lineTo(x(0.42), y(0.965)); c.lineTo(x(0.72), y(1.0)); }); seam(g, (c) => { c.moveTo(0, y(0.665)); c.lineTo(W, y(0.665)); }, 3); both(g, m, TR, '#0c0', (c) => c.rect(0, y(0.52), W, H)); for (const q of [-1, 1]) both(g, m, '#a01010', '#040', (c) => c.roundRect(x(q * 0.62) - 0.09 * S, y(0.60), 0.18 * S, 0.035 * S, 0.014 * S)); mud(g, m, W, H, 0.72 * S, 0.62);
  });
  const front = pair(W, H, (g, m) => {
    for (const q of [-1, 1]) both(g, m, second, '#000', (c) => c.rect(x(q * 0.17) - 0.085 * S, 0, 0.17 * S, H)); both(g, m, TR, '#0a0', poly([[x(-0.42), y(0.79)], [x(0.42), y(0.79)], [x(0.38), y(0.66)], [x(-0.38), y(0.66)]])); g.strokeStyle = '#2c2e31'; g.lineWidth = 3 * dirt; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(x(-0.39), y(0.765 - k * 0.022)); g.lineTo(x(0.39), y(0.765 - k * 0.022)); g.stroke(); }
    for (const q of [-1, 1]) { const P = (a, b) => [x(q * a), y(b)]; both(g, m, '#15171a', '#040', poly([P(0.44, 0.80), P(0.86, 0.845), P(0.86, 0.68), P(0.47, 0.655)])); both(g, m, '#e9edec', '#006', poly([P(0.48, 0.785), P(0.70, 0.805), P(0.70, 0.69), P(0.50, 0.675)])); both(g, m, '#f39a1c', '#002', poly([P(0.73, 0.805), P(0.86, 0.82), P(0.86, 0.71), P(0.73, 0.70)])); lamp(g, m, x(q * 0.235), y(0.725), 0.078 * S); }
    seam(g, (c) => { c.moveTo(0, y(0.63)); c.lineTo(W, y(0.63)); }, 3); both(g, m, '#17191b', '#0a0', (c) => c.roundRect(x(-0.46), y(0.52), 0.92 * S, 0.13 * S, 0.03 * S)); both(g, m, '#f4f2ea', '#000', (c) => c.roundRect(x(-0.22), y(0.615), 0.44 * S, 0.095 * S, 0.016 * S)); say(g, `AP 40 HR ${1200 + num}`, x(0), y(0.545), 0.066, '#15130f'); both(g, m, TR, '#0c0', (c) => c.rect(0, y(0.40), W, H)); mud(g, m, W, H, 0.62 * S, 0.55);
  });
  return { side, top, back, front, badge: new V(0.32, 0.76, 0.18) };
}
function coat(L, metal, lit) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.34, metalness: metal, clearcoat: 1, clearcoatRoughness: 0.04 });
  m.onBeforeCompile = (s) => {
    const T = { aS: L.side, aT: L.top, aB: L.back, aF: L.front }; let u = 'uniform vec3 uB;'; s.uniforms.uB = { value: L.badge }; for (const k in T) { s.uniforms[k] = { value: T[k][0] }; s.uniforms[`${k}m`] = { value: T[k][1] }; u += `uniform sampler2D ${k},${k}m;`; }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;vON=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO,vON;${u} vec3 kM;`).replace('#include <color_fragment>', `vec3 oN=normalize(vON),kC; float ry=min(vO.y/1.7,.996), zz=vO.z; if(vO.x>0.&&distance(vec2(zz,vO.y),uB.xy)<uB.z)zz=2.*uB.x-zz;
      vec2 qT=vec2(vO.x*.5+.5,(vO.z+2.1)/4.2), qS=vec2((zz+2.1)/4.2,ry), qE=vec2(.5+vO.x*(oN.z<0.?-.5:.5),ry), dx, dy;
      if(oN.y>.8&&vO.y>.6){dx=dFdx(vO.xz)/vec2(2.,4.2);dy=dFdy(vO.xz)/vec2(2.,4.2);kC=textureGrad(aT,qT,dx,dy).rgb;kM=textureGrad(aTm,qT,dx,dy).rgb;}
      else if(abs(oN.x)>abs(oN.z)*.9){dx=dFdx(vO.zy)/vec2(4.2,1.7);dy=dFdy(vO.zy)/vec2(4.2,1.7);kC=textureGrad(aS,qS,dx,dy).rgb;kM=textureGrad(aSm,qS,dx,dy).rgb;}
      else{dx=dFdx(vO.xy)/vec2(2.,1.7);dy=dFdy(vO.xy)/vec2(2.,1.7);if(oN.z<0.){kC=textureGrad(aB,qE,dx,dy).rgb;kM=textureGrad(aBm,qE,dx,dy).rgb;}else{kC=textureGrad(aF,qE,dx,dy).rgb;kM=textureGrad(aFm,qE,dx,dy).rgb;}}
      if(oN.y<-.5){kC=vec3(.01);kM=vec3(0.,1.,0.);} diffuseColor.rgb=kC;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(roughness,.05,kM.r),.8,kM.g);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*(1.-max(max(kM.r,kM.g),kM.b));')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=diffuseColor.rgb*kM.b*${lit.toFixed(2)};`).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=1.-kM.g*.95;');
  };
  m.customProgramCacheKey = () => `coat${lit}`; m.free = () => { for (const p of [L.side, L.top, L.back, L.front]) p.forEach((t) => t.dispose()); m.dispose(); }; return m;
}

/* Wheels: a knobbly tyre with dust in it, a dished rim, spokes and nuts, in one piece. */
let wheelMat = null; const wheelGeo = {};
function wheel(R, W, rim, fine) {
  const key = `${R}${fine}`, sg = fine ? 32 : 14, hw = W / 2, turn = at(0, 0, 0, 0, 0, -Math.PI / 2), parts = [], lathe = (p, c) => parts.push([new THREE.LatheGeometry(p.map(([a, b]) => new THREE.Vector2(a, b)), sg), c, turn]);
  wheelGeo[key] ||= (() => {
    const mud = (x, y, z) => { const r = Math.hypot(y, z) / R, k = smooth(0.35, 0.7, noise(y * 30 + 9, z * 30 + x * 14)) * smooth(0.72, 1, r); return new THREE.Color(lerp(0.012, 0.085, k), lerp(0.012, 0.055, k), lerp(0.013, 0.030, k)); };
    lathe([[R * 0.66, -hw * 0.86], [R * 0.78, -hw * 0.98], [R * 0.90, -hw * 0.98], [R * 0.955, -hw * 0.86], [R * 0.965, 0], [R * 0.955, hw * 0.86], [R * 0.90, hw * 0.98], [R * 0.78, hw * 0.98], [R * 0.66, hw * 0.86]], mud);
    if (fine) { const n = 26, b = new THREE.BoxGeometry(1, 1, 1); for (let i = 0; i < n; i++) for (const [x, w, o, tw] of [[-0.36, 0.24, 0, 0.12], [-0.08, 0.2, 0.5, -0.35], [0.1, 0.2, 0, 0.35], [0.36, 0.24, 0.5, -0.12]]) { const a = (i + o) / n * TAU; parts.push([b, mud, new THREE.Matrix4().makeRotationX(a).multiply(at(x * W, R * 0.975, 0, 0, tw, 0, w * W, R * 0.05, TAU * R / n * 0.6))]); } }
    lathe([[R * 0.665, hw * 0.92], [R * 0.69, hw * 0.98], [R * 0.64, hw * 0.98], [R * 0.60, hw * 0.55], [R * 0.60, -hw * 0.9]], rim); lathe([[R * 0.60, hw * 0.1], [0.001, hw * 0.1]], '#1a1a1b'); if (fine) lathe([[R * 0.44, hw * 0.2], [0.001, hw * 0.2]], '#77746e');
    const sp = fine ? 6 : 5; for (let i = 0; i < sp; i++) parts.push([new THREE.BoxGeometry(0.03, R * 0.56, fine ? 0.045 : 0.06), rim, new THREE.Matrix4().makeRotationX(i / sp * TAU).multiply(at(hw * 0.62, R * 0.34, 0))]); lathe([[0.001, hw * 0.86], [0.045, hw * 0.84], [0.055, hw * 0.5]], rim);
    if (fine) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; parts.push([new THREE.CylinderGeometry(0.008, 0.008, 0.02, 6), '#222', at(hw * 0.86, Math.cos(a) * 0.03, Math.sin(a) * 0.03, 0, 0, Math.PI / 2)]); }
    return join(parts);
  })();
  if (!wheelMat) { wheelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }); wheelMat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float shine = smoothstep(.12,.4,dot(vColor.rgb,vec3(.333))); float roughnessFactor = mix(.92,.3,shine);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = shine*.45;'); }; }
  const m = new THREE.Mesh(wheelGeo[key], wheelMat); m.receiveShadow = true; return m;
}

const plain = {}; const paintOf = (c, o = {}) => (plain[c + JSON.stringify(o)] ||= new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o }));
/** A vehicle, nose towards +z, wheels on y = 0. `body` rides on its springs above the wheels; `near` is the one you sit behind. */
export function vehicle(kind, { paint, second, num, lights = false, near = false }) {
  const S = ready, tuk = kind === 'auto', g = new THREE.Group(), body = new THREE.Group(), paintwork = coat(livery({ paint, second, num }, tuk, near ? 420 : 250), tuk ? 0.1 : 0.45, lights ? 4.5 : 2.2), add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; body.add(m); return m; }, box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  g.add(body); g.body = body; g.skins = S[kind].map((geo) => add(geo, paintwork)); const dark = paintOf('#0d0d0e', { roughness: 0.92 }), steel = paintOf('#8b8882', { roughness: 0.3, metalness: 1, side: THREE.DoubleSide });
  g.wheels = []; const R = tuk ? 0.27 : 0.345, at0 = tuk ? [[0, 1.12], [0.62, -0.95], [-0.62, -0.95]] : [[0.79, AX[0]], [-0.79, AX[0]], [0.79, AX[1]], [-0.79, AX[1]]];
  for (const [x, z] of at0) { const p = new THREE.Group(), hub = new THREE.Group(); p.position.set(x, R, z); const a = [wheel(R, tuk ? 0.17 : 0.25, tuk ? '#d8d4c8' : '#e8dfc8', true), wheel(R, tuk ? 0.17 : 0.25, tuk ? '#d8d4c8' : '#e8dfc8', false)]; for (const w of a) { w.scale.x = x < 0 ? -1 : 1; w.castShadow = true; hub.add(w); } p.add(hub); p.hub = hub; p.sorts = a; p.steers = tuk ? x === 0 : z > 0; p.at = [x, z]; g.add(p); g.wheels.push(p); }
  g.R = R; g.pipes = tuk ? [[-0.34, 0.38, -1.42]] : [[-0.48, 0.38, -2.1], [0.48, 0.38, -2.1]];
  if (tuk) {
    add(box(0.8, 0.12, 2.2), dark, 0, 0.34, 0); add(box(1.1, 0.5, 0.14), paintOf('#5a1a16', { roughness: 0.7 }), 0, 1.0, -0.72); add(box(1.1, 0.1, 0.44), paintOf('#5a1a16', { roughness: 0.7 }), 0, 0.76, -0.5); for (const q of [-1, 1]) add(box(0.02, 0.2, 0.2), dark, q * 0.62, 0.24, -1.28); add(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 12, 1, true).rotateX(Math.PI / 2), steel, -0.34, 0.38, -1.36); add(new THREE.CylinderGeometry(0.018, 0.018, 0.6, 6).rotateZ(Math.PI / 2), dark, 0, 1.12, 0.66);
    // The mudguard over the front wheel, and its fork.
    { const a = [], n = 14; for (let i = 0; i <= n; i++) { const t = i / n * 2.5 - 0.35; a.push(new THREE.Vector3(0, Math.sin(t) * 0.335, Math.cos(t) * 0.335)); } const g0 = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(a), 18, 0.03, 8), P = g0.attributes.position; for (let i = 0; i < P.count; i++) P.setX(i, P.getX(i) * 4.4); g0.computeVertexNormals(); add(g0, paintOf(paint, { roughness: 0.3, metalness: 0.1, side: THREE.DoubleSide }), 0, 0.27, 1.12); for (const q of [-1, 1]) add(box(0.025, 0.34, 0.04), steel, q * 0.115, 0.42, 1.12); }
  } else {
    add(box(1.0, 0.16, 3.7), dark, 0, 0.38, 0); for (const z of AX) add(box(1.0, 0.42, 0.72), dark, 0, 0.54, z); for (const q of [-0.48, 0.48]) add(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 16, 1, true).rotateX(Math.PI / 2), steel, q, 0.38, -2.04); add(new THREE.CylinderGeometry(0.004, 0.006, 0.42, 6), dark, 0.3, 1.66, -1.05);
    AX.forEach((z, i) => { for (const q of [1, -1]) add(box(0.24, 0.22, 0.012), paintOf(i ? '#a01616' : '#1a1a1c'), q * 0.79, 0.3, z - 0.43); });
  }
  g.weigh = (k) => { const f = k ? 1 : 0; if (g.weight === f) return; g.weight = f; g.skins[0].visible = !!f; g.skins[1].visible = !f; for (const w of g.wheels) { w.sorts[0].visible = !!f; w.sorts[1].visible = !f; } }; g.weigh(near);
  g.free = () => paintwork.free(); return g;
}
export async function readyShapes() { ready = await loadShapes(); }
/** Somebody at the wheel: helmet and shoulders. */
export function driver(suit = '#23466e', helmet = '#f6efdf') {
  const g = join([[new THREE.SphereGeometry(0.15, 18, 14), helmet, at(0, 0.52, 0, 0, 0, 0, 1, 1.05, 1.1)], [new THREE.SphereGeometry(0.152, 18, 8, 0.6, 1.94, 1.15, 0.62), '#14181c', at(0, 0.52, 0.012, 0, -Math.PI / 2 + 1.571, 0, 1, 1.05, 1.1)], [new THREE.CapsuleGeometry(0.17, 0.2, 6, 14), suit, at(0, 0.18, 0, 0, 0, 0, 1.25, 1, 0.8)], [new THREE.CapsuleGeometry(0.055, 0.34, 4, 8), suit, at(0.24, 0.16, 0.2, -1.1, 0, 0)], [new THREE.CapsuleGeometry(0.055, 0.34, 4, 8), suit, at(-0.24, 0.16, 0.2, -1.1, 0, 0)]]);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 })); m.castShadow = true; return m;
}
