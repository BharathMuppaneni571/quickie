import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../js/track.js';

T.lay('coast');
test('the coast road is a fair lap: long enough, no hairpins, no steep ramps, clear of itself', () => {
  assert.ok(T.LENGTH > 1300 && T.LENGTH < 1900);
  for (const q of T.S) { assert.ok(Math.abs(q.t.y) < 0.2); assert.ok(Math.abs(q.k) < 1 / 18); }
  for (let i = 0; i < T.N; i += 3) for (let j = 0; j < T.N; j += 3) { const apart = Math.min(Math.abs(i - j), T.N - Math.abs(i - j)) * 2; if (apart > 90) assert.ok(Math.hypot(T.S[i].p.x - T.S[j].p.x, T.S[i].p.z - T.S[j].p.z) > 40); }
});
test('the road keeps its feet dry, and crosses the channel on a bridge', () => {
  for (const q of T.S) assert.ok(q.p.y > 2.4); const wet = T.S.filter((q) => q.over > 0.5); assert.ok(wet.length * 2 > 16 && wet.length * 2 < 60);
  for (const q of wet) assert.ok(T.ground(q.p.x, q.p.z).h < 0.6);
});
test('the hills have no bridge', () => { T.lay('hills'); assert.ok(T.S.every((q) => q.over === 0)); T.lay('coast'); });
