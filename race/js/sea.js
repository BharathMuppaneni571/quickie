// The sea and the still water behind the coast: colour by depth, waves that roll in and break, sparkle, and haze at the skyline.

import { THREE, TONE, clamp } from './geo.js';
import { shore, still, wild } from './track.js';
import { time } from './ground.js';
const C = (h) => new THREE.Color(h);

/** The water stands at this height; how far it runs up the sand is worked out dot by dot. */
const LEVEL = 0.3;
const F = new Float32Array(1), B = new Uint32Array(F.buffer);
const half = (v) => { F[0] = v; const x = B[0], s = (x >> 16) & 0x8000, e = ((x >> 23) & 255) - 112; return e <= 0 ? s : e > 30 ? s | 0x7bff : s | (e << 10) | ((x >> 13) & 1023); };

/** Metres from the shore, depth and stillness, for the chip to look up. */
function chart(G, size, n) {
  const d = new Uint16Array(n * n * 4), st = size / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * st - size / 2, z = (j + 0.5) * st - size / 2, h = Math.max(Math.abs(x), Math.abs(z)) < 376 ? G.h(x, z) : wild(x, z), k = (j * n + i) * 4; d[k] = half(clamp(-shore(x, z), -30, 90)); d[k + 1] = half(clamp(-h, -8, 12)); d[k + 2] = half(still(x, z)); }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export function makeSea(M, sunDir, tex, G) {
  const size = 1120, mat = new THREE.ShaderMaterial({ transparent: true, fog: false,
    uniforms: { sT: { value: chart(G, size, 384) }, nt: { value: tex }, uT: time, sun: { value: sunDir }, sc: { value: C(M.sunC).multiplyScalar(M.sunI) }, top: { value: C(M.top) }, mid: { value: C(M.mid) }, low: { value: C(M.low) }, haze: { value: C(M.haze) }, sh: { value: C(M.sunHaze) }, cc: { value: C(M.cloudC) }, shallow: { value: C(M.shallow) }, deep: { value: C(M.deep) }, lake: { value: C(M.lagoon) }, foamC: { value: C(M.foam) }, dens: { value: M.fog }, rough: { value: M.rough }, disk: { value: M.disk } },
    vertexShader: 'varying vec3 vW; void main(){ vW = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.); }',
    fragmentShader: `varying vec3 vW; uniform sampler2D sT, nt; uniform vec3 sun, sc, top, mid, low, haze, sh, cc, shallow, deep, lake, foamC; uniform float uT, dens, rough, disk;
      vec3 skyAt(vec3 v){ float h = max(v.y,0.), s = max(dot(v,sun),0.); vec3 c = mix(mid, top, pow(smoothstep(0.,.72,h),.62)); c = mix(low, c, smoothstep(-.02,.20,h + (1.-s)*.08)); vec2 u = v.xz/(h+.25)*.115 + uT*vec2(.00022,.00012); return mix(c, cc, smoothstep(.50,.72,texture2D(nt,u).r)*smoothstep(.02,.2,h)*.55); }
      void main(){
        vec2 q = vW.xz; vec3 a = vW - cameraPosition; float D = length(a); vec3 V = -a/D; vec2 uv = q/${size.toFixed(1)} + .5; float past = smoothstep(.485,.498, max(abs(uv.x-.5), abs(uv.y-.5)));
        vec4 s = texture2D(sT, uv); float e = mix(s.r, 90., past), calm = s.b*(1.-past), deepness = mix(s.g, 12., past), open = 1.-calm;
        // Ripples in four sizes; each fades out where it gets too small to see, and the sea gets rougher there instead.
        vec2 w1 = uT*vec2(.011,-.016), w2 = uT*vec2(-.021,-.012); float amp = mix(.8, .26, calm)*(1.+rough*1.3);
        vec3 r1 = texture2D(nt, q*.013 + w1*.4).rgb-.5, r2 = texture2D(nt, q.yx*.041 + w2*.8).rgb-.5, r3 = texture2D(nt, q*.107 + w1*2.4 + r1.rg*.5).rgb-.5, r4 = texture2D(nt, q.yx*.29 + w2*3. + r2.rg*.6).rgb-.5;
        vec2 n = (r1.rg*.11 + r2.rg*.16 + r3.rg*.20*exp(-D*.004) + r4.rg*.18*exp(-D*.016))*amp;
        // Rollers: rows that run in along the shore, steepen, break and turn to foam.
        float foam = 0., face = 0., near = open*(1.-smoothstep(30., 52., e)), wob = texture2D(nt, q*.0052).r*2.4 + texture2D(nt, q*.019).g*.7, tide = ${LEVEL.toFixed(2)};
        vec3 lace = texture2D(nt, q*.043 + n*.12).rgb; float bub = texture2D(nt, q.yx*.083 + n*.05).a;
        if (near > .002) {
          float px = 2.9/${size.toFixed(1)}; vec2 out2 = vec2(texture2D(sT, uv+vec2(px,0.)).r - texture2D(sT, uv-vec2(px,0.)).r, texture2D(sT, uv+vec2(0.,px)).r - texture2D(sT, uv-vec2(0.,px)).r); out2 /= max(length(out2), .001);
          float run = uT*.15 + wob, ph = e/12.5 + run, c = fract(ph), id = floor(ph), big = smoothstep(.34,.60, texture2D(nt, q*.0105 + id*vec2(.37,.61)).g + rough*.2);
          float surf = smoothstep(33., 17., e + (lace.r-.5)*8.)*big, roll = near*mix(.35, 1., smoothstep(40., 14., e))*mix(.5, 1., big);
          face = roll*smoothstep(.20,.46,c)*(1.-smoothstep(.47,.53,c)); float back = roll*smoothstep(.48,.54,c)*(1.-smoothstep(.54,.95,c)); n += out2*(face*.55 - back*.16);
          float trail = mix(.10, .62, smoothstep(30., 6., e)), crest = smoothstep(.455,.485,c)*(1.-smoothstep(.49, .49+trail, c)); foam = surf*smoothstep(.30,.62, crest*1.05 + (lace.g-.5)*1.1 + (bub-.5)*.5 - .10)*smoothstep(-1., 1., e+2.);
          foam = max(foam, near*smoothstep(26., 4., e)*smoothstep(.55,.75, lace.b*.7 + bub*.35)*.40*big);
          // The last of each wave slides up the sand and drains away.
          float c0 = fract(run + .1), up = (c0 < .45 ? 1. : smoothstep(.45,.66,c0))*(1.-smoothstep(.72,1.44, c0 < .45 ? c0+1. : c0)); tide = mix(${LEVEL.toFixed(2)}, -.02 + up*.34 + (lace.r-.5)*.10, open);
          float wet = deepness + tide; foam = max(foam, open*(1.-smoothstep(.015,.10, wet + (bub-.5)*.05))*.95); foam = max(foam, open*smoothstep(.34,.0,wet)*smoothstep(.48,.62, lace.g*.6+bub*.45)*.8);
        }
        float w = deepness + tide; if (w < .002) discard;
        foam = max(foam, open*rough*smoothstep(.70,.80, texture2D(nt, q*.017 + w1*1.6).r*.75 + r3.b*.28 + .10 + rough*.06)*smoothstep(-.25,.25,r4.b+.1)*exp(-D*.0012));
        vec3 N = normalize(vec3(n.x, 1., n.y)); float far = smoothstep(40., 700., D), NV = clamp(dot(N,V), .02, 1.), fr = .02 + .98*pow(1.-NV, 5.); fr *= mix(1., .55, far*open);
        vec3 R = reflect(-V, N); R.y = abs(R.y) + .03*far; R = normalize(R); vec3 back = mix(skyAt(R), low, .18)*.92;
        float light = .35 + .65*clamp(sun.y*1.6,0.,1.), s0 = pow(max(dot(-V, sun), 0.), 5.);
        vec3 body = mix(shallow, deep, 1.-exp(-max(w,0.)*.34)); body = mix(body, lake*(.8+.5*r2.b+.2*r1.r), calm); body += shallow*face*.55; body *= .86 + .5*r1.b;
        vec3 col = mix(body, back, fr);
        // Sun on a rough surface: a broad road of light far out, single sparks close by.
        vec3 H = normalize(sun + V); vec2 sl = H.xz/max(H.y,.05) - N.xz; float s2 = mix(.006, .021, smoothstep(10., 260., D))*mix(1., .35, calm); float lod = max(0., log2(max(D,8.)/22.)), f0 = exp2(-floor(lod)), sp = mix(texture2D(nt, q*.83*f0 + uT*.05).a*texture2D(nt, q.yx*.61*f0 - uT*.043).a, texture2D(nt, q*.83*f0*.5 + uT*.05).a*texture2D(nt, q.yx*.61*f0*.5 - uT*.043).a, fract(lod));
        float road = exp(-dot(sl,sl)/(2.*s2)), spark = smoothstep(.25,.42,sp); col += sc*disk*road*(.10 + 1.9*spark*spark)*mix(.35,.9,fr*3.)*mix(1.,.6,calm);
        float al = 1.-exp(-max(w,0.)*mix(1.5, 3., calm)); al = max(al, fr); vec3 fo = foamC*(.80 + .28*bub); col = mix(col, fo, clamp(foam,0.,1.)); al = max(al, clamp(foam,0.,1.))*smoothstep(.0,.03,w);
        float thick = dens*(1. + ${M.valley.toFixed(2)}*exp(-max(vW.y,0.)*.045)), F2 = 1.-exp(-D*thick); vec3 airC = mix(haze, sh, s0), line = mix(mix(low, mix(mid, low, .6), .4*(1.-s0)), airC, .80);
        col = mix(col, airC, F2); float melt = smoothstep(900., 3300., D); col = mix(col, line, melt); al = max(al, melt);
        gl_FragColor = vec4(col, 1.); ${TONE} gl_FragColor.a = al; }` });
  const sea = new THREE.Mesh(new THREE.CircleGeometry(3700, 72).rotateX(-Math.PI / 2), mat); sea.position.y = LEVEL; sea.renderOrder = -4; sea.frustumCulled = false; sea.matrixAutoUpdate = false; sea.updateMatrix(); return sea;
}
