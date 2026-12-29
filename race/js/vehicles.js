import { THREE, join, at, canvas, texture, lerp, smooth } from './geo.js';
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r, l, n = 20, r2 = r) => new THREE.CylinderGeometry(r, r2, l, n);

/** Skin a run of cross-sections. Each section: {z, pts:[[x,y]...]} from the bottom middle, round the left side, to the top middle. */
function loft(secs, fine = 3) {
  const rows = secs.map((s) => { const v = s.pts.map(([x, y]) => new THREE.Vector3(x, y, 0)); const c = new THREE.CatmullRomCurve3(v, false, 'centripetal'); const k = (v.length - 1) * fine; return Array.from({ length: k + 1 }, (_, i) => c.getPoint(i / k)); });
  const zc = secs.map((s) => s.z), out = []; const M = 3;      // smooth along the length too
  const col = rows[0].map((_, i) => new THREE.CatmullRomCurve3(rows.map((r, j) => new THREE.Vector3(r[i].x, r[i].y, zc[j])), false, 'centripetal'));
  const L = (secs.length - 1) * M; for (let j = 0; j <= L; j++) out.push(col.map((c) => c.getPoint(j / L)));
  const w = out[0].length, pos = [], idx = [];
  for (const side of [1, -1]) { const base = pos.length / 3; for (const r of out) for (const p of r) pos.push(p.x * side, p.y, p.z);
    for (let j = 0; j < L; j++) for (let i = 0; i < w - 1; i++) { const a = base + j * w + i, b = a + 1, c = a + w, d = c + 1; if (side > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
    for (const [j, f] of [[0, 1], [L, -1]]) { const mid = pos.length / 3; let cy = 0; for (const p of out[j]) cy += p.y / w; pos.push(0, cy, out[j][0].z); for (let i = 0; i < w - 1; i++) { const a = base + j * w + i; if (side * f > 0) idx.push(mid, a + 1, a); else idx.push(mid, a, a + 1); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // Mirror halves share the seam: keep it smooth by flattening x of the normal there.
  const n = g.attributes.normal, p = g.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 1e-4) { n.setX(i, 0); const l = Math.hypot(n.getY(i), n.getZ(i)) || 1; n.setY(i, n.getY(i) / l); n.setZ(i, n.getZ(i) / l); }
  return g;
}

function wheel(r, w, rim = '#d8d8d4', spokes = 7) {
  const parts = []; const turn = at(0, 0, 0, 0, 0, Math.PI / 2);
  const prof = [[r * 0.62, -w / 2], [r * 0.9, -w / 2], [r * 0.985, -w * 0.36], [r, -w * 0.2], [r, w * 0.2], [r * 0.985, w * 0.36], [r * 0.9, w / 2], [r * 0.62, w / 2]].map(([a, b]) => new THREE.Vector2(a, b));
  parts.push([new THREE.LatheGeometry(prof, 28), '#17181a', turn]);
  for (const s of [1, -1]) {
    parts.push([new THREE.TorusGeometry(r * 0.62, r * 0.045, 8, 28), rim, at(s * w * 0.47, 0, 0, 0, Math.PI / 2)]);
    parts.push([cyl(r * 0.6, 0.02, 24), '#26282b', at(s * w * 0.22, 0, 0, 0, 0, Math.PI / 2)]);
    parts.push([cyl(r * 0.15, 0.06, 12), rim, at(s * w * 0.42, 0, 0, 0, 0, Math.PI / 2)]);
    for (let i = 0; i < spokes; i++) { const a = (i / spokes) * Math.PI * 2; parts.push([box(0.035, r * 0.5, r * 0.13), rim, at(s * w * 0.4, Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36, a)]); }
  }
  return join(parts);
}

const number = (n, ink, paper) => texture(canvas(256, 256, (g) => { g.fillStyle = paper; g.beginPath(); g.arc(128, 128, 122, 0, 7); g.fill(); g.fillStyle = ink; g.font = '800 190px "Anek Latin", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 128, 142); }), false);

/** A small rally hatchback, nose towards +z, wheels on y = 0. */
export function rallyCar({ paint = '#d8322a', second = '#f6efdf', num = 7, env = null, lights = false } = {}) {
  const car = new THREE.Group();
  const coat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.1, envMapIntensity: 1.0 });
  coat.onBeforeCompile = (s) => { s.uniforms.st = { value: new THREE.Color(second) }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; varying vec3 vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position; vON = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; varying vec3 vON; uniform vec3 st;').replace('#include <color_fragment>', '#include <color_fragment>\n float ax = abs(vO.x), aw = fwidth(vO.x); float sm = smoothstep(.07-aw,.07+aw,ax)*(1.-smoothstep(.27-aw,.27+aw,ax)); sm *= step(.60,vO.y)*step(.25,abs(vON.y)+step(vO.z,-1.8)); diffuseColor.rgb = mix(diffuseColor.rgb, st, sm);'); };
  const trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 });
  const glass = new THREE.MeshStandardMaterial({ color: '#0d1418', roughness: 0.05, metalness: 0.35, envMapIntensity: 1.5 });
  // [z, half width at belt, half width at sill, sill, belt height, shoulder half width, deck height]
  const B = [
    [-1.93, 0.70, 0.62, 0.40, 0.62, 0.60, 0.80], [-1.86, 0.80, 0.72, 0.30, 0.62, 0.70, 0.93], [-1.60, 0.86, 0.80, 0.22, 0.62, 0.76, 0.97], [-1.1, 0.89, 0.83, 0.20, 0.62, 0.78, 0.96],
    [-0.4, 0.87, 0.82, 0.19, 0.60, 0.78, 0.93], [0.4, 0.87, 0.82, 0.19, 0.60, 0.77, 0.91], [1.0, 0.89, 0.83, 0.20, 0.60, 0.73, 0.86], [1.5, 0.86, 0.80, 0.20, 0.56, 0.67, 0.78], [1.80, 0.78, 0.72, 0.23, 0.50, 0.58, 0.68], [1.93, 0.64, 0.60, 0.30, 0.46, 0.46, 0.58]];
  const body = loft(B.map(([z, w, wb, y0, yb, ws, y1]) => ({ z, pts: [[0, y0], [wb * 0.75, y0], [wb, y0 + 0.05], [w, yb - 0.1], [w, yb + 0.05], [ws + (w - ws) * 0.55, y1 - 0.07], [ws * 0.8, y1], [0, y1 + 0.035]] })), 3);
  const A = new THREE.Color(paint), W = new THREE.Color(second), dark = new THREE.Color('#1a1b1d');
  const shell = join([[body, (x, y, z) => (y < 0.31 ? dark : A)]]);
  // Cabin: glass all round, then a painted roof and pillars over it.
  const C = [[-1.72, 0.62, 0.93, 0.60, 0.98], [-1.45, 0.68, 0.92, 0.56, 1.36], [-1.15, 0.70, 0.91, 0.56, 1.45], [-0.5, 0.71, 0.90, 0.56, 1.475], [0.12, 0.70, 0.89, 0.54, 1.43], [0.42, 0.69, 0.88, 0.52, 1.32], [0.98, 0.64, 0.85, 0.60, 0.88]];
  const cabin = loft(C.map(([z, w, y0, wt, y1]) => ({ z, pts: [[0, y0 - 0.05], [w * 0.8, y0 - 0.05], [w, y0], [lerp(w, wt, 0.5), lerp(y0, y1, 0.5)], [wt, y1 - 0.05], [wt * 0.82, y1], [0, y1 + 0.03]] })), 3);
  const roof = loft([[-1.60, 0.57, 1.30], [-1.42, 0.575, 1.40], [-1.1, 0.585, 1.472], [-0.5, 0.585, 1.497], [0.1, 0.565, 1.452], [0.3, 0.55, 1.40]].map(([z, w, y]) => ({ z, pts: [[0, y - 0.03], [w * 0.9, y - 0.05], [w + 0.005, y - 0.07], [w - 0.02, y - 0.02], [w * 0.8, y + 0.008], [0, y + 0.04]] })), 3);
  const paintParts = [[roof, paint]];
  const bar = (a, b, w, d, c = paint) => { const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), l = p.distanceTo(q), m = new THREE.Matrix4().lookAt(p, q, new THREE.Vector3(1, 0, 0)).setPosition(p.clone().add(q).multiplyScalar(0.5)); paintParts.push([box(d, w, l), c, m]); };
  for (const s of [1, -1]) { bar([s * 0.645, 0.86, 1.0], [s * 0.545, 1.39, 0.30], 0.055, 0.05); bar([s * 0.705, 0.90, -0.30], [s * 0.575, 1.44, -0.36], 0.05, 0.09, '#141517'); bar([s * 0.68, 0.92, -1.30], [s * 0.57, 1.38, -1.42], 0.06, 0.30); }
  // Spoiler, mirrors, bonnet scoop, arches.
  paintParts.push([box(1.16, 0.035, 0.30), paint, at(0, 1.43, -1.68, -0.12)]); for (const s of [1, -1]) paintParts.push([box(0.03, 0.13, 0.30), paint, at(s * 0.58, 1.38, -1.68)]);
  paintParts.push([box(0.34, 0.07, 0.34), paint, at(0, 0.875, 0.98, 0.18)]);
  for (const s of [1, -1]) { paintParts.push([new THREE.SphereGeometry(0.1, 12, 8), paint, at(s * 0.86, 1.0, 0.62, 0, 0, 0, 1.0, 0.7, 0.6)]); for (const z of [1.18, -1.2]) paintParts.push([new THREE.TorusGeometry(0.375, 0.05, 8, 24, Math.PI), paint, at(s * 0.835, 0.33, z, 0, Math.PI / 2, 0, 1, 1, 1.4)]); }
  const T = [];
  for (const s of [1, -1]) for (const z of [1.18, -1.2]) T.push([cyl(0.37, 0.12, 24), '#0b0c0d', at(s * 0.80, 0.33, z, 0, 0, Math.PI / 2)]);
  T.push([box(1.35, 0.13, 0.08), '#141517', at(0, 0.44, 1.905)], [box(1.5, 0.1, 0.22), '#1b1c1f', at(0, 0.27, 1.82)], [box(1.45, 0.16, 0.12), '#1b1c1f', at(0, 0.36, -1.9)], [box(0.24, 0.04, 0.02), '#0b0c0d', at(0, 0.91, 1.155)]);
  for (const x of [-0.42, -0.14, 0.14, 0.42]) { T.push([cyl(0.105, 0.09, 18), '#1b1c1f', at(x, 0.70, 1.90, Math.PI / 2)]); }
  T.push([box(1.05, 0.035, 0.05), '#1b1c1f', at(0, 0.60, 1.93)]);
  for (const s of [1, -1]) { T.push([box(0.25, 0.2, 0.012), '#202124', at(s * 0.76, 0.2, -1.64)], [box(0.24, 0.18, 0.012), '#202124', at(s * 0.76, 0.2, 0.76)], [cyl(0.05, 0.03, 14), '#e9e6da', at(s * 0.52, 0.36, -1.965, Math.PI / 2)]); }
  T.push([cyl(0.045, 0.22, 14), '#9a9c9e', at(-0.45, 0.27, -1.95, Math.PI / 2)], [cyl(0.006, 0.5, 6), '#111', at(0.3, 1.74, -1.2, -0.35)]);
  for (const s of [1, -1]) T.push([box(0.02, 0.025, 0.16), '#161719', at(s * 0.875, 0.74, -0.42)], [box(0.012, 0.52, 0.012), '#5b100c', at(s * 0.865, 0.62, -0.62)], [box(0.012, 0.5, 0.012), '#5b100c', at(s * 0.868, 0.6, 0.62)]);
  T.push([box(0.46, 0.13, 0.03), '#141517', at(0, 0.60, -1.94)], [box(0.42, 0.1, 0.012), '#f4d13a', at(0, 0.60, -1.96)], [box(1.18, 0.02, 0.02), '#141517', at(0, 0.885, -1.90)], [box(0.03, 0.02, 0.5), '#141517', at(0.2, 1.17, -1.66, -0.95)], [box(0.4, 0.09, 0.012), '#f2f2ee', at(0, 0.44, 1.955)]);
  const lamp = new THREE.MeshStandardMaterial({ color: '#fff7df', emissive: '#ffeebb', emissiveIntensity: lights ? 5 : 0.55, roughness: 0.15 });
  const red = new THREE.MeshStandardMaterial({ color: '#a80f0f', emissive: '#ff0d06', emissiveIntensity: lights ? 1.5 : 0.6, roughness: 0.3 });
  const L = [], RR = [];
  for (const s of [1, -1]) { L.push([new THREE.SphereGeometry(0.15, 16, 10), '#fff', at(s * 0.60, 0.565, 1.80, 0, s * 0.35, 0, 1.1, 0.72, 0.5)]); for (const [y, k] of [[0.80, 1], [0.655, 0.86]]) { RR.push([cyl(0.072 * k, 0.05, 20), '#fff', at(s * 0.565, y, -1.93, Math.PI / 2)]); T.push([cyl(0.092 * k, 0.045, 20), '#141517', at(s * 0.565, y, -1.925, Math.PI / 2)]); } }
  for (const x of [-0.42, -0.14, 0.14, 0.42]) L.push([cyl(0.09, 0.02, 18), '#fff', at(x, 0.70, 1.952, Math.PI / 2)]);
  const add = (g, m, cast = true) => { const k = new THREE.Mesh(g, m); k.castShadow = cast; k.receiveShadow = cast; car.add(k); return k; };
  add(shell, coat); add(cabin, glass); add(join(paintParts), coat); add(join(T), trim); add(join(L), lamp, false); add(join(RR), red, false);
  const tag = new THREE.MeshStandardMaterial({ map: number(num, '#161719', '#f7f3e8'), transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), tag); m.position.set(s * 0.888, 0.60, 0.05); m.rotation.y = s * Math.PI / 2; m.rotation.order = 'YXZ'; car.add(m); }
  const top = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), tag); top.position.set(0, 1.545, -0.55); top.rotation.set(-Math.PI / 2, 0, Math.PI); car.add(top);
  const wg = wheel(0.33, 0.24, '#eceae2'); car.wheels = [];
  for (const [x, z] of [[0.77, 1.18], [-0.77, 1.18], [0.77, -1.2], [-0.77, -1.2]]) { const p = new THREE.Group(); p.position.set(x, 0.33, z); const w = new THREE.Mesh(wg, trim); w.castShadow = true; p.add(w); car.add(p); car.wheels.push(p); }
  return car;
}

/** An auto-rickshaw tuned up for racing. */
export function racingAuto({ paint = '#f2b01e', hood = '#1c1d20', num = 3, lights = false } = {}) {
  const car = new THREE.Group();
  const coat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.08, side: THREE.DoubleSide });
  const trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.1, side: THREE.DoubleSide });
  const glass = new THREE.MeshStandardMaterial({ color: '#9fc1c4', roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.38, envMapIntensity: 1.5 });
  const P = [], T = [];
  // Tub: rounded nose that widens to the passenger floor.
  P.push([loft([[-1.36, 0.60, 0.42, 1.02], [-1.25, 0.66, 0.36, 1.06], [-0.8, 0.68, 0.34, 1.04], [-0.30, 0.68, 0.33, 0.78], [-0.05, 0.67, 0.33, 0.47], [0.45, 0.63, 0.34, 0.46]].map(([z, w, y0, y1]) => ({ z, pts: [[0, y0], [w * 0.8, y0], [w, y0 + 0.07], [w + 0.02, lerp(y0, y1, 0.5)], [w, y1 - 0.05], [w * 0.92, y1], [0, y1]] })), 2), paint]);
  P.push([loft([[0.42, 0.63, 0.36, 0.98], [0.62, 0.60, 0.36, 1.03], [0.86, 0.50, 0.40, 1.03], [1.06, 0.36, 0.48, 0.99], [1.17, 0.19, 0.60, 0.90]].map(([z, w, y0, y1]) => ({ z, pts: [[0, y0], [w * 0.75, y0], [w, y0 + 0.08], [w, lerp(y0, y1, 0.6)], [w * 0.88, y1 - 0.04], [w * 0.55, y1], [0, y1 + 0.015]] })), 3), paint]);
  P.push([new THREE.TorusGeometry(0.27, 0.045, 8, 20, Math.PI), paint, at(0, 0.30, 1.05, 0, Math.PI / 2, 0, 1, 1, 3.4)]);
  // Canvas hood with ribs.
  const H = [[-1.36, 1.02, 1.58, 0.60], [-1.22, 1.04, 1.76, 0.64], [-0.7, 1.52, 1.82, 0.655], [0.0, 1.55, 1.82, 0.65], [0.42, 1.55, 1.78, 0.62], [0.60, 1.60, 1.72, 0.58]];
  P.push([loft(H.map(([z, y0, y1, w]) => ({ z, pts: [[w * 0.97, y0], [w, lerp(y0, y1, 0.5)], [w * 0.96, y1 - 0.09], [w * 0.75, y1 - 0.015], [0, y1 + 0.03]] })), 3), hood]);
  for (const z of [-1.0, -0.45, 0.1]) T.push([new THREE.TorusGeometry(0.655, 0.012, 6, 24, Math.PI), '#333539', at(0, 1.45, z, 0, 0, 0, 1, 0.6, 1)]);
  for (const s of [1, -1]) { T.push([box(0.045, 0.70, 0.045), '#d9d6cc', at(s * 0.575, 1.35, 0.50, -0.13)], [box(0.04, 0.55, 0.04), '#d9d6cc', at(s * 0.655, 1.30, -0.12)], [box(0.04, 0.04, 0.55), '#d9d6cc', at(s * 0.665, 0.95, -0.42)]); P.push([box(0.02, 0.30, 0.62), paint, at(s * 0.675, 0.90, -0.92)]); }
  T.push([box(1.12, 0.11, 0.50), '#7a1420', at(0, 0.74, -0.66)], [box(1.12, 0.45, 0.10), '#7a1420', at(0, 1.02, -1.0, 0.12)], [box(0.5, 0.1, 0.34), '#7a1420', at(0, 0.80, 0.12)], [cyl(0.02, 0.5, 8), '#222', at(0, 0.98, 0.62, -0.5)], [cyl(0.02, 0.62, 8), '#222', at(0, 1.20, 0.50, 0, 0, Math.PI / 2)]);
  T.push([box(0.5, 0.05, 0.05), '#d9d6cc', at(0, 0.42, 1.18)], [cyl(0.04, 0.3, 12), '#9a9c9e', at(-0.4, 0.36, -1.4, Math.PI / 2)], [box(1.2, 0.06, 0.08), '#d9d6cc', at(0, 0.40, -1.42)], [box(0.42, 0.12, 0.012), '#f4d13a', at(0, 0.62, -1.42)]);
  for (const s of [1, -1]) T.push([new THREE.SphereGeometry(0.07, 10, 8), '#1c1d20', at(s * 0.74, 1.22, 0.62, 0, 0, 0, 0.7, 1.2, 0.4)], [box(0.34, 0.26, 0.012), '#1c1d20', at(s * 0.5, 0.2, -1.38)]);
  P.push([box(1.2, 0.03, 0.26), paint, at(0, 1.98, -1.22, -0.14)]); for (const s of [1, -1]) P.push([box(0.03, 0.2, 0.2), paint, at(s * 0.48, 1.88, -1.2)]);
  const lamp = new THREE.MeshStandardMaterial({ color: '#fff7df', emissive: '#ffeebb', emissiveIntensity: lights ? 5 : 0.55, roughness: 0.15 }), red = new THREE.MeshStandardMaterial({ color: '#a80f0f', emissive: '#ff0d06', emissiveIntensity: lights ? 1.5 : 0.6 });
  T.push([cyl(0.135, 0.12, 20), '#d9d6cc', at(0, 0.80, 1.13, Math.PI / 2)]);
  const add = (g, m) => { const k = new THREE.Mesh(g, m); k.castShadow = k.receiveShadow = true; car.add(k); return k; };
  add(join(P), coat); add(join(T), trim); add(join([[cyl(0.115, 0.02, 20), '#fff', at(0, 0.80, 1.195, Math.PI / 2)]]), lamp); add(join([1, -1].map((s) => [box(0.13, 0.13, 0.03), '#fff', at(s * 0.52, 0.86, -1.375)])), red);
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.62), glass); ws.position.set(0, 1.35, 0.545); ws.rotation.x = -0.2; car.add(ws);
  const tag = new THREE.MeshStandardMaterial({ map: number(num, '#161719', '#f7f3e8'), transparent: true, roughness: 0.4 });
  for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), tag); m.position.set(s * 0.715, 0.66, -0.86); m.rotation.y = s * Math.PI / 2; car.add(m); }
  const wg = wheel(0.24, 0.13, '#e8e4d8', 5); car.wheels = [];
  for (const [x, z] of [[0, 1.02], [0.62, -0.86], [-0.62, -0.86]]) { const p = new THREE.Group(); p.position.set(x, 0.24, z); const w = new THREE.Mesh(wg, trim); w.castShadow = true; p.add(w); car.add(p); car.wheels.push(p); }
  return car;
}
/** Somebody at the wheel: helmet and shoulders. */
export function driver(suit = '#23466e', helmet = '#f6efdf') {
  const g = join([[new THREE.SphereGeometry(0.15, 18, 14), helmet, at(0, 0.52, 0, 0, 0, 0, 1, 1.05, 1.1)], [new THREE.SphereGeometry(0.152, 18, 8, 0.6, 1.94, 1.15, 0.62), '#14181c', at(0, 0.52, 0.012, 0, -Math.PI / 2 + 1.571, 0, 1, 1.05, 1.1)], [new THREE.CapsuleGeometry(0.17, 0.2, 6, 14), suit, at(0, 0.18, 0, 0, 0, 0, 1.25, 1, 0.8)], [new THREE.CapsuleGeometry(0.055, 0.34, 4, 8), suit, at(0.24, 0.16, 0.2, -1.1, 0, 0)], [new THREE.CapsuleGeometry(0.055, 0.34, 4, 8), suit, at(-0.24, 0.16, 0.2, -1.1, 0, 0)]]);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 })); m.castShadow = true; return m;
}
