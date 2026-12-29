import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, KINDS, autopilot, bump, inTow, step, vehicle } from '../js/drive.js';
import { LENGTH, bend } from '../js/track.js';

const lap = (kind, opts = {}, laps = 2) => { const o = vehicle(kind); let t = 0, hits = 0; while (o.d < LENGTH * laps && t < 300) { step(o, autopilot(o, { skill: 1, wet: opts.wet }), DT, opts); t += DT; if (o.hit > 1) hits++; } return { t: t / laps, hits, o }; };

test('a steady driver gets round without touching the sides, wet or dry', () => {
  for (const kind of Object.keys(KINDS)) for (const wet of [false, true]) { const r = lap(kind, { wet }); assert.ok(r.t > 45 && r.t < 65, `${kind} ${r.t}`); assert.equal(r.hits, 0); }
});
test('cars and autos are within a second a lap of each other', () => assert.ok(Math.abs(lap('car').t - lap('auto').t) < 1));
test('rain makes a lap slower', () => assert.ok(lap('car', { wet: true }).t > lap('car').t + 1));
test('autos pull away quicker, cars go faster in the end', () => {
  const run = (kind, s) => { const o = vehicle(kind); for (let t = 0; t < s; t += DT) { step(o, { steer: 0 }, DT); o.x = o.h = o.c = 0; } return o; };
  assert.ok(run('auto', 1.5).d > run('car', 1.5).d); assert.ok(run('car', 9).v > run('auto', 9).v);
});
test('nobody gets round without steering', () => { const o = vehicle('car'); let hits = 0; for (let t = 0; t < 60; t += DT) { step(o, { steer: 0 }, DT); if (o.hit > 1) hits++; } assert.ok(hits > 3); });
test('steering right goes right, and braking stops you', () => {
  const o = Object.assign(vehicle('car'), { v: 20, x: 0 }); for (let t = 0; t < 0.4; t += DT) step(o, { steer: 1 }, DT); assert.ok(o.x > 0.2 && o.h > 0);
  for (let t = 0; t < 3; t += DT) step(o, { steer: 0, brake: true }, DT); assert.ok(o.v < 0.5);
});
test('the verge slows you down', () => { const go = (x) => { const o = Object.assign(vehicle('car'), { v: 30, x }); for (let t = 0; t < 1.5; t += DT) { step(o, { steer: 0 }, DT); o.x = x; o.h = o.c = 0; } return o.v; }; assert.ok(go(6.2) < go(0) - 5); });
test('the edges hold whatever you do', () => { const o = vehicle('auto'); for (let i = 0; i < 20000; i++) { step(o, { steer: Math.sin(i / 90) > 0 ? 1 : -1, brake: i % 700 < 60 }, DT, { edge: [-5.3, 7.4] }); assert.ok(o.x >= -5.3 && o.x <= 7.4 && Number.isFinite(o.d + o.v + o.h + o.c) && o.v >= 0); } });
test('two vehicles come apart, and running into the back of someone costs speed', () => {
  const a = Object.assign(vehicle('car'), { d: 0, x: 0, v: 30 }), b = Object.assign(vehicle('auto'), { d: 2.5, x: 0.3, v: 20 });
  for (let i = 0; i < 240; i++) { bump(a, b); bump(b, a); } assert.ok(Math.abs(a.d - b.d) > 3 || Math.abs(a.x - b.x) > 1.5); assert.ok(a.v < 30);
});
test('the tow only works close behind', () => { const me = { d: 0, x: 0, v: 30 }; assert.ok(inTow(me, [{ d: 10, x: 0.5 }])); assert.ok(!inTow(me, [{ d: -10, x: 0 }])); assert.ok(!inTow(me, [{ d: 40, x: 0 }])); assert.ok(!inTow(me, [{ d: 10, x: 3 }])); });
test('the road closes on itself', () => assert.ok(Math.abs(bend(0) - bend(LENGTH)) < 1e-9));
test('nitro fills by itself, goes off all at once and fills again', () => {
  const o = vehicle('car'), hold = () => { o.x = o.h = o.c = 0; }, run = (s, input) => { for (let t = 0; t < s; t += DT) { step(o, { steer: 0, ...input }, DT); hold(); } };
  run(3, { boost: true }); assert.ok(o.n > 0.15 && o.n < 0.5 && !o.burn, 'nothing happens before it is full');
  run(14, {}); assert.equal(o.n, 1); const before = o.v; step(o, { steer: 0, boost: true }, DT); assert.ok(o.n === 0 && o.burn > 2);
  run(1.5, {}); assert.ok(o.v > before + 6, `${o.v} after ${before}`); run(5, {}); assert.ok(o.burn === 0 && o.n > 0.2 && o.v < 41);
});
