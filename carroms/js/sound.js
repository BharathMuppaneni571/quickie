// Recorded knocks and clacks, cut from the CC0 recordings listed in sounds/README.md.
// Only the soft hush of a sliding disc is made here.

const TAKES = { coin: 5, strike: 3, frame: 3, pocket: 3, flick: 2, set: 1 };
const PLAYS = { disc: 'coin', wall: 'frame' };          // what the physics calls them
const LOUD = { coin: 0.8, strike: 1, frame: 0.75, pocket: 0.95, flick: 0.7, set: 0.35 };

const files = {}, takes = {}, lastTake = {};
let ctx = null, out = null, hissGain = null;
let on = true;
try { on = localStorage.getItem('carroms:sound') !== 'off'; } catch { /* private mode */ }

// Fetched at once, so the first strike already has its sound. A missing file only means silence.
for (const [name, n] of Object.entries(TAKES)) {
  files[name] = Array.from({ length: n }, (_, i) =>
    fetch(new URL(`../sounds/${name}-${i + 1}.wav?r=2`, import.meta.url))
      .then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
}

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
      out = ctx.createDynamicsCompressor();              // a full break stays loud without crackling
      out.threshold.value = -9; out.ratio.value = 6; out.attack.value = 0.002; out.release.value = 0.08;
      out.connect(ctx.destination);
      for (const name of Object.keys(files)) {
        takes[name] = [];
        for (const file of files[name]) {
          file.then((data) => {
            // The callback form, which older iPhones need.
            if (data) ctx.decodeAudioData(data, (b) => takes[name].push(b), () => {});
          }).catch(() => {});
        }
      }
      startHiss();
    }
    if (ctx.state !== 'running') ctx.resume();
  } catch { ctx = null; }
}

function startHiss() {
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const hiss = ctx.createBufferSource(); hiss.buffer = noise; hiss.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = 0.5;
  hissGain = ctx.createGain(); hissGain.gain.value = 0;
  hiss.connect(f).connect(hissGain).connect(ctx.destination); hiss.start();
}

let last = 0, count = 0;
/** type: disc, strike, wall, pocket, flick or set. power: speed of the hit in cm/s. */
export function play(type, power) {
  if (!on || !ctx || ctx.state !== 'running') return;
  const name = PLAYS[type] || type, all = takes[name];
  if (!all || !all.length) return;
  const now = ctx.currentTime;
  if (now - last > 0.02) { last = now; count = 0; }
  if (++count > 5) return;                 // a break would otherwise be one loud blur

  // Never the same take twice running, and never quite the same pitch.
  let i = Math.floor(Math.random() * all.length);
  if (all.length > 1 && i === lastTake[name]) i = (i + 1) % all.length;
  lastTake[name] = i;
  const v = Math.min(1, power / 330);
  const s = ctx.createBufferSource(), dull = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = all[i];
  s.playbackRate.value = 0.96 + Math.random() * 0.08;
  dull.type = 'lowpass'; dull.frequency.value = 2200 + 14000 * v;      // a gentle touch is duller, not just quieter
  const gentle = name === 'pocket' ? 0.55 : name === 'set' ? 0.6 : 0.05;
  g.gain.value = LOUD[name] * (gentle + (1 - gentle) * v ** 0.75);
  s.connect(dull).connect(g).connect(out);
  s.start();
}

/** The hush of discs sliding over ply. */
export function slide(speed) {
  if (!ctx || !hissGain) return;
  const v = on ? Math.min(0.035, (speed / 400) * 0.035) : 0;
  hissGain.gain.setTargetAtTime(v, ctx.currentTime, 0.03);
}
