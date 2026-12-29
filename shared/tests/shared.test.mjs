import test, { beforeEach } from 'node:test'; import assert from 'node:assert/strict';
const box = new Map();
globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) };
globalThis.location = { origin: 'https://x.y', pathname: '/quickie/ludo/', hash: '' };
const F = await import('../friends.js'), C = await import('../colours.js');
beforeEach(() => { box.clear(); location.hash = ''; });
const room = 'abcd1234efgh', ravi = { id: 'ravi1234', name: 'Ravi' }, meera = { id: 'meera123', name: 'Meera' };

test('my own id stays the same', () => { const id = F.myId(); assert.match(id, /^[a-z0-9]{12}$/); assert.equal(F.myId(), id); });
test('the same people are one entry, last played first', async () => {
  F.played({ room, lead: true, people: [ravi], game: 'ludo' }); await new Promise((r) => setTimeout(r, 3)); F.played({ room: 'zzzz1234zzzz', lead: false, people: [ravi, meera], game: 'race' });
  assert.deepEqual(F.friends().map((f) => f.names), [['Ravi', 'Meera'], ['Ravi']]); await new Promise((r) => setTimeout(r, 3));
  F.played({ room: 'newroom12345', lead: false, people: [{ ...ravi, name: 'Ravi K' }], game: 'carroms' });
  const l = F.friends(); assert.equal(l.length, 2); assert.deepEqual([l[0].names[0], l[0].room, l[0].lead, l[0].game], ['Ravi K', 'newroom12345', false, 'carroms']);
});
test('removing and undoing', () => { F.played({ room, lead: true, people: [ravi], game: 'ludo' }); const [f] = F.friends(); F.forgetFriends(f.key); assert.equal(F.friends().length, 0); F.keepFriends(f); assert.equal(F.friendsIn(room).names[0], 'Ravi'); });
test('my own second tab, an empty table and a broken list are left out', () => { F.played({ room, lead: true, people: [{ id: F.myId(), name: 'Me' }], game: 'ludo' }); F.played({ room, lead: true, people: [], game: 'ludo' }); assert.equal(F.friends().length, 0); box.set('quickie:friends', '[{"room":"<b>"},3,null]'); assert.deepEqual(F.friends(), []); box.set('quickie:friends', 'nonsense'); assert.deepEqual(F.friends(), []); });
test('links: a plain one joins, one from a guest leads, and what this phone remembers comes first', () => {
  assert.equal(F.roomLink('game', room), `https://x.y/quickie/ludo/#game=${room}`); location.hash = `#game=${room}`; assert.equal(F.leads(F.roomInUrl('game')), false);
  location.hash = `#game=${room}-lead`; assert.deepEqual(F.roomInUrl('game'), { room, toLead: true }); assert.equal(F.leads(F.roomInUrl('game')), true);
  F.played({ room, lead: false, people: [ravi], game: 'ludo' }); assert.equal(F.leads(F.roomInUrl('game')), false);
  for (const bad of ['#game=ABC', '#game=abcd1234-x', '#play=abcd1234', '']) { location.hash = bad; assert.equal(F.roomInUrl('game'), null); }
});
test('ids from other phones are checked', () => { assert.equal(F.cleanId('ravi1234', 'Ravi'), 'ravi1234'); for (const bad of [null, 5, '<b>', 'x'.repeat(50)]) assert.equal(F.cleanId(bad, 'Ravi'), 'name ravi'); });
test('colours: first come first served, and never two alike', () => {
  assert.deepEqual(C.deal([[0, 3], [1, 3], [2, 1]], 4, 4), [3, 0, 1, 2]); assert.deepEqual(C.deal([[0, 5]], 4, 6), [5, 1, 2, 3]); assert.deepEqual(C.deal([[0, null], [1, 0], [2, 99]], 4, 4), [1, 0, 2, 3]);
  assert.ok(C.areDyes([3, 1, 0, 2], 4, 4)); for (const bad of [null, [0, 1, 2], [0, 1, 2, 2], [0, 1, 2, 9], [0, 1, 2, '3']]) assert.ok(!C.areDyes(bad, 4, 4));
});
