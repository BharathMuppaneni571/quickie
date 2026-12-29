// Every sound is made here: engines, tyres, rain, knocks and the start lights.

let ctx = null, out = null, E = null, on = true;
try { on = localStorage.getItem('race:sound') !== 'off'; } catch { /* private mode */ }
export const soundOn = () => on;
export function setSound(v) {
  on = v; try { localStorage.setItem('race:sound', v ? 'on' : 'off'); } catch { /* private mode */ }
  if (out) out.gain.setTargetAtTime(v ? 0.8 : 0, ctx.currentTime, 0.05);
}
const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
const filter = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };

/** Browsers only allow sound after a touch, so this runs on the first one. */
export function wake() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(ctx.destination);
      out = gain(on ? 0.8 : 0, comp);
      const n = ctx.sampleRate * 2, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const noise = () => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random()); return s; };
      const loop = (type, f, q) => { const g = gain(0, out); noise().connect(filter(type, f, q, g)); return g; };
      E = { buf, mine: engine(noise), other: engine(noise), road: loop('lowpass', 420, 0.3), dirt: loop('bandpass', 260, 0.8), skid: loop('bandpass', 1250, 3.2), rain: loop('highpass', 2600, 0.2), wind: loop('bandpass', 700, 0.4), jet: loop('bandpass', 480, 0.6) };
    }
    if (ctx.state !== 'running') ctx.resume();
  } catch { ctx = null; }
}

/** Pulses through a throat: two detuned saws and a square an octave down, softened, with a little grit. */
function engine(noise) {
  const vol = gain(0, out), low = filter('lowpass', 600, 1.1, vol), shape = ctx.createWaveShaper(), curve = new Float32Array(257); for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * 2.2); shape.curve = curve; shape.connect(low);
  const osc = (type, g, cents) => { const o = ctx.createOscillator(); o.type = type; o.detune.value = cents; o.connect(gain(g, shape)); o.start(); return o; };
  const a = osc('sawtooth', 0.32, -7), b = osc('sawtooth', 0.26, 9), c = osc('square', 0.22, 0), putt = gain(0, vol), pulse = ctx.createOscillator(), depth = gain(0, putt.gain); pulse.type = 'square'; pulse.connect(depth); pulse.start(); noise().connect(filter('bandpass', 520, 1.4, putt));
  return { set(kind, speed, load, loud) {
    const t = ctx.currentTime, auto = kind === 'auto', gears = auto ? 4 : 5, top = auto ? 37 : 41, q = Math.min(0.999, speed / top) * gears, g = Math.floor(q), rev = 0.38 + 0.62 * (g ? 0.28 + 0.72 * (q - g) : q), f = (auto ? 62 : 48) + rev * (auto ? 74 : 104);
    a.frequency.setTargetAtTime(f, t, 0.04); b.frequency.setTargetAtTime(f * (auto ? 1.5 : 2), t, 0.04); c.frequency.setTargetAtTime(f / 2, t, 0.04);
    low.frequency.setTargetAtTime(260 + rev * (auto ? 700 : 1150) * (0.45 + 0.55 * load), t, 0.05); vol.gain.setTargetAtTime(loud * (0.5 + 0.5 * load), t, 0.06);
    pulse.frequency.setTargetAtTime(f / 4, t, 0.04); depth.gain.setTargetAtTime(auto ? 0.5 : 0.12, t, 0.1); putt.gain.setTargetAtTime(auto ? 0.5 : 0.12, t, 0.1);
  } };
}

/** Each frame: my vehicle, the nearest rival and the weather. null when nothing is moving. */
export function hum(me, near, wet) {
  if (!E || !on) return;
  const t = ctx.currentTime, set = (g, v) => g.gain.setTargetAtTime(v, t, 0.07);
  if (!me) { E.mine.set('car', 0, 0, 0); E.other.set('car', 0, 0, 0); for (const k of ['road', 'dirt', 'skid', 'rain', 'wind', 'jet']) set(E[k], 0); return; }
  E.mine.set(me.kind, me.v, me.brake ? 0.1 : 1, 0.2);
  if (near) E.other.set(near.kind, near.v, 0.8, 0.13 * Math.max(0, 1 - Math.abs(near.d - me.d) / 45)); else E.other.set('car', 0, 0, 0);
  const q = me.v / 40; set(E.road, 0.1 * q); set(E.dirt, me.dirt ? 0.5 * q : 0); set(E.wind, 0.07 * q * q); set(E.skid, me.dirt ? 0 : Math.max(0, Math.abs(me.slip) - 0.09) * (wet ? 0.35 : 0.9) * q); set(E.rain, wet ? 0.045 : 0); set(E.jet, me.burn > 0 ? 0.5 : near?.burn > 0 ? 0.2 * Math.max(0, 1 - Math.abs(near.d - me.d) / 45) : 0);
}

function tone(f, len, loud, type = 'triangle', delay = 0) { if (!E || !on) return; const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = gain(0, out); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.008); g.gain.setValueAtTime(loud, t + len * 0.6); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g); o.start(t); o.stop(t + len + 0.02); }
export const count = (go) => tone(go ? 880 : 440, go ? 0.7 : 0.22, 0.32);
/** The valve opens: a thump, then a rising rush over the engine. */
export function nitro() {
  if (!E || !on) return; const t = ctx.currentTime, s = ctx.createBufferSource(), g = gain(0, out), f = filter('bandpass', 300, 0.9, g); s.buffer = E.buf; s.loop = true; s.connect(f);
  f.frequency.setValueAtTime(240, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.5); f.frequency.exponentialRampToValueAtTime(700, t + 2.2); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.7, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + 2.3); s.start(t); s.stop(t + 2.4);
  tone(70, 0.3, 0.6, 'sine');
}
export const lap = () => { tone(660, 0.12, 0.2); tone(880, 0.2, 0.2, 'triangle', 0.12); };
export const home = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i === 3 ? 0.6 : 0.16, 0.24, 'triangle', i * 0.13));
export function knock(force) {
  if (!E || !on) return; const t = ctx.currentTime, k = Math.min(1, force / 9), s = ctx.createBufferSource(), g = gain(0, out); s.buffer = E.buf; s.connect(filter('lowpass', 300 + 1400 * k, 0.7, g)); g.gain.setValueAtTime(0.25 + 0.75 * k, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2); s.start(t, Math.random()); s.stop(t + 0.25);
  const o = ctx.createOscillator(), b = gain(0, out); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.14); b.gain.setValueAtTime(0.7 * k, t); b.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.connect(b); o.start(t); o.stop(t + 0.22);
}
