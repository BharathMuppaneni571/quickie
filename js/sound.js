// All sound is made here, so there is nothing to download.

let ctx = null, hiss = null, hissGain = null, noise = null;
let on = true;
try { on = localStorage.getItem('carroms:sound') !== 'off'; } catch { /* private mode */ }

export const soundOn = () => on;
export function setSound(v) {
  on = v;
  try { localStorage.setItem('carroms:sound', v ? 'on' : 'off'); } catch { /* private mode */ }
  if (!v) slide(0);
}

/** Browsers only allow sound after a touch, so this runs on the first one. */
export function wake() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      hiss = ctx.createBufferSource(); hiss.buffer = noise; hiss.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.6;
      hissGain = ctx.createGain(); hissGain.gain.value = 0;
      hiss.connect(f).connect(hissGain).connect(ctx.destination); hiss.start();
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch { ctx = null; }
}

function ring(freq, vol, decay, type = 'sine') {
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.82, t + decay);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + decay);
}
function tick(freq, vol, decay) {
  const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  s.connect(f).connect(g).connect(ctx.destination); s.start(t, Math.random() * 0.8, decay);
}

let last = 0, count = 0;
export function play(type, power) {
  if (!on || !ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  if (now - last > 0.02) { last = now; count = 0; }
  if (++count > 4) return;                 // a break would otherwise be one loud blur
  const v = Math.min(1, power / 330);
  if (type === 'disc') {
    const p = 0.9 + Math.random() * 0.2;
    tick(3400 * p, 0.55 * v + 0.03, 0.022);
    ring(1900 * p, 0.2 * v + 0.01, 0.05); ring(3150 * p, 0.1 * v, 0.03);
  } else if (type === 'wall') {
    tick(900, 0.5 * v + 0.02, 0.05); ring(210, 0.42 * v + 0.01, 0.1); ring(460, 0.16 * v, 0.06);
  } else if (type === 'pocket') {
    ring(150, 0.42, 0.16); tick(520, 0.3, 0.12); tick(1800, 0.08, 0.2);
  } else if (type === 'flick') {
    tick(1400, 0.3 * v + 0.06, 0.03); ring(320, 0.16 * v + 0.04, 0.05);
  } else if (type === 'set') {
    tick(2400, 0.12, 0.02); ring(1500, 0.05, 0.035);
  }
}

/** The hush of discs sliding over ply. */
export function slide(speed) {
  if (!ctx || !hissGain) return;
  const v = on ? Math.min(0.05, (speed / 400) * 0.05) : 0;
  hissGain.gain.setTargetAtTime(v, ctx.currentTime, 0.03);
}
