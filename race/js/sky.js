// The sky, the snow peaks all round, and what polished things have to reflect.

import { THREE, TONE } from './geo.js';
import { time } from './ground.js';
const C = (h) => new THREE.Color(h);

export function makeSky(M, sunDir, tex) {
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: sunDir }, top: { value: C(M.top) }, mid: { value: C(M.mid) }, low: { value: C(M.low) }, haze: { value: C(M.haze) }, sc: { value: C(M.sunC) }, cc: { value: C(M.cloudC) }, cs: { value: C(M.cloudS) }, sh: { value: C(M.sunHaze) }, cov: { value: M.cloud }, disk: { value: M.disk }, nt: { value: tex }, uT: time },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position,1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 sun,top,mid,low,haze,sc,cc,cs,sh; uniform float cov,disk,uT; uniform sampler2D nt;
      float cl(vec2 u){ vec2 w = (texture2D(nt,u*1.3+.17).rg-.5)*.05; return texture2D(nt,u+w).r*.56 + texture2D(nt,u*2.3+w*2.+.3).g*.25 + texture2D(nt,u*5.1+w*3.).b*.13 + texture2D(nt,u*3.7).a*.06; }
      void main(){ vec3 v = normalize(d); float h = max(v.y,0.), s = max(dot(v,sun),0.);
        vec3 c = mix(mid, top, pow(smoothstep(0.,.72,h),.62)); c = mix(low, c, smoothstep(-.02,.20,v.y + (1.-s)*.08));
        c = mix(c, mix(haze, sh, pow(s,5.)), 1.-smoothstep(-.02,.05,v.y));
        vec2 u = v.xz/(h+.20)*.115 + uT*vec2(.00022,.00012); float a = cl(u), b = cl(u + normalize(sun.xz)*.012);
        float k = smoothstep(.70-cov*.24, .84-cov*.20, a)*smoothstep(.01,.13,v.y), lit = clamp(.55+(a-b)*7.5 - smoothstep(.7,1.,a)*.4,0.,1.);
        vec3 w = mix(cs,cc,lit) + sc*pow(s,8.)*.30*disk; c = mix(c,w,k*.94);
        c += sc*(pow(s,1400.)*12.*disk*(1.-k*.8) + pow(s,70.)*.30*disk + pow(s,7.)*.10*disk);
        gl_FragColor = vec4(c,1.); ${TONE} }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), mat); sky.frustumCulled = false; sky.renderOrder = -10; return sky;
}

/** Light from all round for paint, glass and puddles: the sky, dark woods on the skyline, and the ground below. */
export function surroundings(gl, sky, M) {
  const pm = new THREE.PMREMGenerator(gl), s = new THREE.Scene(), k = sky.clone(); s.add(k);
  const f = new THREE.Mesh(new THREE.CircleGeometry(92, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C(M.earth ? M.earth : M.snow ? '#aab4c4' : M.bare ? (M.wet ? '#5a5850' : '#857059') : '#4c4a2c').multiplyScalar(M.dim ?? 1), fog: false })); f.position.y = -3; s.add(f);
  const wood = new THREE.MeshBasicMaterial({ color: C(M.wood ? M.wood : M.bare ? (M.wet ? '#3c4142' : M.snow ? '#7f8a96' : '#54463a') : '#1a2611').multiplyScalar(M.dim ?? 1), fog: false }); for (let i = 0; i < 44; i++) { const a = i * 2.399, c = new THREE.Mesh(M.bare ? new THREE.ConeGeometry(15, 9 + (i * 7 % 11), 6) : new THREE.ConeGeometry(4.5, 9 + (i * 7 % 11), 6), wood); c.position.set(Math.cos(a) * 56, 2, Math.sin(a) * 56); s.add(c); }
  const t = pm.fromScene(s, 0, 0.1, 200).texture; pm.dispose(); return t;
}

/* The far mountains are worked out by the graphics chip once, laid flat as one long strip, and stood up round the hills. */
const REACH = 1420, LOW = -0.03, HIGH = 0.66;
export function peaks(gl, M, sunDir, eyeY, wide = 4096) {
  const A = 420, B = 190, SECT = 4, pos = new Float32Array((A + 1) * (B + 1) * 3), ix = new Uint32Array(A * B * 6); let p = 0;
  for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { const k = j * (A + 1) + i; pos[k * 3] = i / A; pos[k * 3 + 1] = j / B; if (i < A && j < B) { ix.set([k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1], p); p += 6; } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.instanceCount = SECT;
  g.setAttribute('sect', new THREE.InstancedBufferAttribute(new Float32Array([...Array(SECT).keys()]), 1));
  const vary = 'varying vec3 vP; varying vec3 vN;';
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, precision: 'highp', uniforms: { sun: { value: sunDir }, sc: { value: C(M.peakC || M.sunC).multiplyScalar(M.peakI ?? M.sunI) }, sky: { value: C(M.top).lerp(C(M.mid), 0.45).multiplyScalar(M.sky) }, haze: { value: C(M.haze) }, sh: { value: C(M.sunHaze) }, air: { value: M.farAir }, line: { value: M.snowLine } },
    vertexShader: `attribute float sect; ${vary}
      float h2(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      float ridge(vec2 p, int n){ float v = 0., a = .5, w = 1.; for (int i = 0; i < 8; i++) { if (i >= n) break; float q = 1.-abs(n2(p)*2.-1.); q *= q*w; v += q*a; w = clamp(q*1.7,0.,1.); p = p*2.07+vec2(13.7,7.1); a *= .5; } return v; }
      float land(vec2 p){ float R = length(p), k = smoothstep(2500.,4400.,R), south = smoothstep(-.15,.8,p.y/R); float hills = ridge(p*.0011+vec2(43.,51.),5)*430.*smoothstep(1300.,2100.,R); return max(hills*(1.-k*.6)-30.,-8.)*(1.-south*.62) + ridge(p*.00040+vec2(62.9,55.1),8)*2450.*k*(1.-south*.70); }
      void main(){ float a = (sect + position.x)*${(Math.PI / 2).toFixed(6)}, R = 1300.*pow(${(7000 / 1300).toFixed(4)}, position.y); vec2 p = vec2(sin(a),cos(a))*R; float e = R*.0035, y = land(p);
        vN = normalize(vec3(land(p-vec2(e,0.))-land(p+vec2(e,0.)), 2.*e, land(p-vec2(0.,e))-land(p+vec2(0.,e)))); vP = vec3(p.x,y,p.y);
        float t = (y - ${eyeY.toFixed(1)})/R; gl_Position = vec4((sect+position.x)*.5-1., (t-(${LOW}))/${(HIGH - LOW).toFixed(3)}*2.-1., R/7500.*2.-1., 1.); }`,
    fragmentShader: `${vary} uniform vec3 sun, sc, sky, haze, sh; uniform float air, line;
      float h2(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ return n2(p)*.55 + n2(p*2.1+9.)*.3 + n2(p*4.3+3.)*.15; }
      void main(){ vec3 n = normalize(vN); float R = length(vP.xz), f = fb(vP.xz*.013+20.), ff = fb(vec2(vP.x+vP.z, vP.y*1.6)*.03+60.); n = normalize(n + vec3(f-.5, 0., ff-.5)*.34); float y = vP.y;
        float snow = smoothstep(line, line+260., y+(f-.5)*320.)*smoothstep(.27,.47, n.y+(ff-.5)*.20+(f-.5)*.12);
        vec3 c = ${M.bare ? 'mix(vec3(.17,.115,.075), vec3(.27,.20,.14), f)' : 'mix(vec3(.022,.042,.018), vec3(.060,.080,.028), f)'}; c = mix(c, ${M.bare ? 'vec3(.23,.165,.125)' : 'vec3(.150,.135,.125)'}*(.6+.8*ff), smoothstep(.86,.62,n.y)*smoothstep(150.,420.,y)); c = mix(c, vec3(.155,.150,.155)*(.55+.9*ff), smoothstep(line-120.,line+220.,y)); ${M.bare ? 'float rib = fb(vec2(atan(vP.x,vP.z)*130. + f*5., y*.0045 + ff*1.5)); snow *= 1. - .82*smoothstep(.50,.66, rib + (.80-n.y)*.42 - (y-line)*.00012);' : ''} c = mix(c, ${M.bare ? 'vec3(.64,.70,.80)*(.86+.28*ff)' : 'vec3(.84,.89,.96)'}, snow);
        float lit = max(dot(n,sun),0.); vec3 o = c*(sc*lit*.318*1.0 + sky*(.6+.4*n.y)*.42);
        vec3 v = normalize(vec3(vP.x,0.,vP.z)); float F = 1.-exp(-R*air*(.55+.45*exp(-max(y,0.)*.0016))); o = mix(o, mix(haze, sh, pow(max(dot(v,sun),0.),5.)), F); gl_FragColor = vec4(o,1.); }` });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; const s = new THREE.Scene(); s.add(m);
  const rt = new THREE.WebGLRenderTarget(wide, wide / 8, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 2 }); rt.texture.wrapS = THREE.RepeatWrapping; rt.texture.anisotropy = 4;
  const was = gl.getClearColor(new THREE.Color()), wa = gl.getClearAlpha(), auto = gl.shadowMap.autoUpdate; gl.setClearColor('#000000', 0); gl.setRenderTarget(rt); gl.clear(); gl.render(s, new THREE.Camera()); gl.setRenderTarget(null); gl.setClearColor(was, wa); gl.shadowMap.autoUpdate = auto; g.dispose(); mat.dispose();
  const y0 = eyeY + LOW * REACH, y1 = eyeY + HIGH * REACH, cg = new THREE.CylinderGeometry(REACH, REACH, y1 - y0, 96, 1, true);
  const ring = new THREE.Mesh(cg, new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { map: { value: rt.texture } }, vertexShader: 'varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z = gl_Position.w*.99999; }',
    fragmentShader: `uniform sampler2D map; varying vec3 vW; void main(){ float a = atan(vW.x, vW.z)/6.2831853, b = fract(a), y = vW.y/${(y1 - y0).toFixed(2)}+.5; vec4 c = textureGrad(map, vec2(b,y), vec2(dFdx(vW.x)*vW.z-dFdx(vW.z)*vW.x, 0.)/${(REACH * REACH * 6.2831853).toFixed(1)} + vec2(0.,dFdx(y)), vec2(dFdy(vW.x)*vW.z-dFdy(vW.z)*vW.x, 0.)/${(REACH * REACH * 6.2831853).toFixed(1)} + vec2(0.,dFdy(y))); if (c.a < .004) discard; gl_FragColor = vec4(c.rgb/c.a, 1.); ${TONE} gl_FragColor.a = c.a; }` }));
  ring.position.y = (y0 + y1) / 2; ring.renderOrder = -9; ring.frustumCulled = false; ring.matrixAutoUpdate = false; ring.updateMatrix(); ring.free = () => rt.dispose(); return ring;
}
