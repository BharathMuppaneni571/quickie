// Real recordings of a die on a table and knocks on wood (see sounds/README.md), and a few notes made here.

const FILES = { die: 4, tap: 4, thud: 2 };
let ctx = null, out = null, on = true, key = 'board:sound'; const clips = {};
export const soundOn = () => on;
export function init(name) { key = `${name}:sound`; try { on = localStorage.getItem(key) !== 'off'; } catch { /* private mode */ } }
export function setSound(v) { on = v; try { localStorage.setItem(key, v ? 'on' : 'off'); } catch { /* private mode */ } }

/** Browsers only allow sound after a touch, so this runs on the first one. */
export function wake() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC(); out = ctx.createGain(); out.gain.value = 0.9; out.connect(ctx.destination);
      for (const [k, n] of Object.entries(FILES)) clips[k] = Array.from({ length: n }, (_, i) => { const c = { buf: null }; fetch(new URL(`sounds/${k}-${i + 1}.wav`, import.meta.url)).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).then((b) => { c.buf = b; }).catch(() => {}); return c; });
    }
    if (ctx.state !== 'running') ctx.resume();
  } catch { ctx = null; }
}
function clip(k, loud = 1, rate = 1) { const c = on && ctx && clips[k]?.[Math.floor(Math.random() * FILES[k])]; if (!c?.buf) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = c.buf; s.playbackRate.value = rate * (0.96 + Math.random() * 0.08); g.gain.value = loud; s.connect(g).connect(out); s.start(); }
function note(f, at, len, loud, type = 'triangle', to = f) { if (!on || !ctx) return; const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02); }

export const die = (hit) => clip('die', [0, 1, 0.55, 0.28][hit] ?? 0.2, 1);
/** The die knocking about in a closed hand. */
export const rattle = (hard = 1) => clip('die', 0.16 + 0.2 * hard, 1.25 + Math.random() * 0.35);
export const tap = (i = 0) => clip('tap', 0.55, 1 + Math.min(i, 12) * 0.012);
export const thud = () => { clip('thud', 0.9, 0.9); };
/** A piece dragged back over the tiles, lower and lower. */
export const back = (t = 0) => clip('tap', 0.34, 1.35 - t * 0.5);
/** A shield closing over a piece. */
export const guard = () => { note(587, 0, 0.3, 0.07, 'sine', 880); note(1175, 0.1, 0.5, 0.05, 'sine'); };
export const home = () => [523, 659, 784].forEach((f, i) => note(f, i * 0.09, 0.34, 0.16));
export const win = () => [523, 659, 784, 1047, 1319].forEach((f, i) => note(f, i * 0.11, i === 4 ? 0.9 : 0.3, 0.18));
export const turn = () => { note(660, 0, 0.16, 0.09); note(880, 0.09, 0.22, 0.09); };
export const rung = (i) => { clip('tap', 0.5, 1.1 + i * 0.05); note(392 * 2 ** (i / 6), 0, 0.16, 0.05); };
/** Air through the teeth, falling away. */
export function hiss(long = 0.9) { if (!on || !ctx) return; const n = Math.floor(ctx.sampleRate * long), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime; s.buffer = b; f.type = 'bandpass'; f.frequency.setValueAtTime(6800, t); f.frequency.exponentialRampToValueAtTime(3600, t + long); f.Q.value = 0.8; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.08); g.gain.exponentialRampToValueAtTime(0.001, t + long); s.connect(f).connect(g).connect(out); s.start(); }
