import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/race.js';
import { LENGTH } from '../js/track.js';
import { KINDS } from '../js/drive.js';

const race = (o = {}) => R.newRace({ n: 1, laps: 3, mood: 'morning', seats: [0, 1, 2, 3], ...o });
test('everyone gets their own place on the grid, clear of the others', () => {
  const r = race(); assert.deepEqual([...r.grid].sort(), [0, 1, 2, 3]);
  const at = R.racing(r).map((s) => R.onGrid(r, s, 'car')); for (const a of at) { assert.ok(a.d < 0); for (const b of at) if (a !== b) assert.ok(Math.abs(a.d - b.d) > KINDS.car.long || Math.abs(a.x - b.x) > 2 * KINDS.car.wide); }
});
test('an absent seat is left off', () => { const r = race({ seats: [0, 2] }); assert.equal(r.grid[1], null); assert.deepEqual(R.racing(r), [0, 2]); });
test('whoever came last starts in front next time', () => { const last = [2, 0, 3, 1].map((seat) => ({ seat, t: 1 })); assert.deepEqual(race({ last }).grid, [2, 0, 3, 1]); });
test('places go by finishing time, then by distance', () => { const r = race(); r.done = [null, 150000, null, 149000]; assert.deepEqual(R.standings(r, [100, 9000, 900, 9000]), [3, 1, 2, 0]); });
test('laps count from one and stop at the last', () => { const r = race(); assert.equal(R.lapOf(r, -5), 1); assert.equal(R.lapOf(r, LENGTH + 1), 2); assert.equal(R.lapOf(r, LENGTH * 3 + 9), 3); });
test('the race ends when all who are here are home', () => { const r = race(), here = [true, true, true, false]; r.done = [1000, 2000, null, null]; assert.ok(!R.isOver(r, here, 3000)); r.done[2] = 2500; assert.ok(R.isOver(r, here, 3000)); });
test('the last ones get a while after the first is home', () => { const r = race(), here = [true, true, true, true]; assert.ok(!R.isOver(r, here, 1e6)); r.done[0] = 1000; assert.ok(!R.isOver(r, here, 1000 + R.AFTER_FIRST - 1)); assert.ok(R.isOver(r, here, 1001 + R.AFTER_FIRST)); });
test('results list everyone in order', () => { const r = race({ seats: [0, 1] }); r.done = [null, 5000, null, null]; assert.deepEqual(R.finish(r, [10, 20, null, null]).result, [{ seat: 1, t: 5000 }, { seat: 0, t: null }]); });
test('positions survive the trip, and nonsense does not', () => {
  const o = { d: 123.4567, x: -2.2, v: 33.3, h: 0.1, c: 0.05, st: -1, dirt: true, brake: false }, q = R.unpack(JSON.parse(JSON.stringify(R.pack(o, 5000.4)))); assert.ok(Math.abs(q.d - o.d) < 0.001 && q.dirt && !q.brake && q.when === 5000);
  for (const bad of [null, [], 'x', [1, 2, 3], ['a', 0, 0, 0, 0, 0, 0, 0, 0], [NaN, 0, 0, 0, 0, 0, 0, 0, 0], [0, 99, 0, 0, 0, 0, 0, 0, 0]]) assert.equal(R.unpack(bad), null);
});
test('a race from another phone is checked', () => { const r = race(); assert.ok(R.validRace(JSON.parse(JSON.stringify(r)))); for (const bad of [null, {}, { ...r, laps: 99 }, { ...r, grid: [0, 1] }, { ...r, done: [1, 2, 3, 'x'] }, { ...r, mood: 'toString' }, { ...r, result: [{ seat: 9, t: 1 }] }]) assert.ok(!R.validRace(bad)); assert.ok(!R.validKind('constructor')); });
test('times read as minutes, seconds and tenths', () => { assert.equal(R.clock(154130), '2:34.1'); assert.equal(R.clock(59999), '0:59.9'); });
test('others hear when the nitro is burning', () => { const o = { d: 1, x: 0, v: 40, h: 0, c: 0, st: 0, dirt: false, brake: false, burn: 1.2 }; assert.equal(R.unpack(R.pack(o, 1)).burn, 1); assert.equal(R.unpack(R.pack({ ...o, burn: 0, brake: true }, 1)).burn, 0); });
