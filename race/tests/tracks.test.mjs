import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, KINDS, autopilot, step, vehicle } from '../js/drive.js';
import * as T from '../js/track.js';
import * as R from '../js/race.js';

const lap = (kind, wet = false) => { const o = vehicle(kind); let t = 0, hits = 0; while (o.d < T.LENGTH * 2 && t < 300) { step(o, autopilot(o, { skill: 1, wet }), DT, { wet }); t += DT; if (o.hit > 1) hits++; } return { t: t / 2, hits }; };

for (const place of Object.keys(R.TRACKS)) test(`${place}: a fair lap that can be driven, dry or wet`, () => {
  T.lay(place); const { S, N } = T;
  assert.ok(T.LENGTH > 1300 && T.LENGTH < 1900, `${T.LENGTH} m`);
  for (const q of S) { assert.ok(Math.abs(q.k) < 1 / 18, 'no bend too sharp'); assert.ok(Math.abs(q.t.y) < 0.2, 'no slope too steep'); }
  // Parts of the road that are far apart by road never touch.
  for (let i = 0; i < N; i += 9) for (let j = i + 9; j < N; j += 9) { const along = Math.min(j - i, N - j + i) / N * T.LENGTH, a = S[i].p, b = S[j].p; if (along > 120) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 26 || Math.abs(a.y - b.y) > 7, `${i} and ${j}`); }
  const t = {}; for (const kind of Object.keys(KINDS)) for (const wet of [false, true]) { const r = lap(kind, wet); assert.ok(r.t > 40 && r.t < 65, `${kind} ${r.t}`); assert.equal(r.hits, 0); if (!wet) t[kind] = r.t; }
  assert.ok(Math.abs(t.car - t.auto) < 1, 'cars and autos come out close');
  T.lay('hills');
});
test('a race knows its track, and one that names none is in the hills', () => {
  const race = R.newRace({ n: 1, laps: 3, mood: 'dusk', place: 'mine', seats: [0, 1] }); assert.equal(race.place, 'mine'); assert.ok(R.validRace(race));
  assert.equal(R.newRace({ n: 1, laps: 3, mood: 'dusk', seats: [0, 1] }).place, 'hills');
  assert.ok(R.validOpts({ mood: 'snow', laps: 1 })); assert.ok(R.validOpts({ mood: 'snow', laps: 1, place: 'pass' }));
});
test('no weather that a track does not have, and no track that is not there', () => {
  for (const o of [{ place: 'mine', mood: 'monsoon' }, { place: 'city', mood: 'snow' }, { place: 'coast', mood: 'snow' }, { place: 'moon', mood: 'dusk' }, { place: 'constructor', mood: 'dusk' }, { place: 5, mood: 'dusk' }]) assert.ok(!R.validOpts({ laps: 3, ...o }), JSON.stringify(o));
});
