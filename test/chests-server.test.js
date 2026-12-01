// Storage chests on the server: set down, filled, emptied, locked to others, picked up again, and
// what was left on land that is gone brought into another chest.
// Needs a Postgres to run against: DATABASE_URL=postgres://... node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const { TERMS_VERSION } = require('../public/js/data/terms.mjs');

const skip = !process.env.DATABASE_URL && 'set DATABASE_URL to a test database';
const NAMES = ['sv_chest_a', 'sv_chest_b'];
let server, base, db;
const tokens = {};
const call = async (who, path, body) => {
  const res = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens[who]}` }, body: body && JSON.stringify(body) });
  return { status: res.status, ...(await res.json()) };
};
const chest = (who, body) => call(who, '/api/chest', body);

test.before(async () => {
  if (skip) return;
  const app = await require('../server/boot.js')();
  db = require('../server/db');
  for (const n of NAMES) await db.run('DELETE FROM accounts WHERE username = ?', n);
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  for (const n of NAMES) {
    const r = await call(n, '/api/signup', { email: `${n}@example.com`, username: n, password: 'correct horse', birthdate: '1995-04-12', terms: TERMS_VERSION, gender: 'male' });
    assert.equal(r.status, 201, r.error);
    tokens[n] = r.token;
    assert.ok((await call(n, '/api/character', { side: 'player' })).character);
  }
});
test.after(async () => {
  if (skip) return;
  await db.run('DELETE FROM lands WHERE ix > 9000');
  for (const n of NAMES) await db.run('DELETE FROM accounts WHERE username = ?', n);
  server.close();
  await db.end();
});

test('a chest is set down, filled, emptied, locked to others and picked up', { skip }, async () => {
  const [a, b] = NAMES;
  const me = await db.get('SELECT a.id, c.data FROM accounts a JOIN characters c ON c.account_id = a.id WHERE a.username = ?', a);
  const name = JSON.parse(me.data).name;
  // a levelled plot of A's own with two foundations
  const build = [{ t: 'foundation', x: 45000, z: 45000, l: 0 }, { t: 'foundation', x: 45001, z: 45000, l: 0 }];
  await db.run('INSERT INTO lands (ix, iz, account_id, owner, purpose, flat, cleared, build) VALUES (9000, 9000, ?, ?, ?, 5, 1, ?)', me.id, name, 'home', JSON.stringify(build));

  assert.match((await chest(a, { act: 'place', t: 'wood_chest', x: 45002, z: 45000, l: 0 })).error, /floor or foundation/);
  const put = await chest(a, { act: 'place', t: 'wood_chest', x: 45000, z: 45000, l: 0 });
  assert.equal(put.status, 200, put.error);
  const c = put.c;
  assert.ok(put.plots.find((p) => p.ix === 9000).pieces.some((q) => q.t === 'wood_chest' && q.c === c));

  let r = await chest(a, { act: 'put', c, items: [{ id: 'bread', n: 4 }, { id: 'iron_sword', n: 1, uid: 'gtest1', plus: 2 }] });
  assert.equal(r.status, 200, r.error);
  assert.equal(r.chest.items.length, 2);
  assert.equal(r.chest.slots, 20);
  // only its owner opens it
  assert.equal((await chest(b, { act: 'open', c })).status, 400);
  assert.equal((await chest(b, { act: 'take', c, want: [{ key: 'bread', n: 4 }] })).status, 400);
  // it can't be picked up while something is in it
  assert.match((await chest(a, { act: 'lift', c })).error, /Empty/);
  r = await chest(a, { act: 'take', c, want: [{ key: 'gtest1', n: 1 }, { key: 'bread', n: 4 }] });
  assert.equal(r.status, 200, r.error);
  assert.deepEqual(r.out.map((e) => e.id).sort(), ['bread', 'iron_sword']);
  assert.equal(r.out.find((e) => e.uid).plus, 2);
  assert.deepEqual((await chest(a, { act: 'open', c })).chest.items, []);
  r = await chest(a, { act: 'lift', c });
  assert.equal(r.kind, 'wood_chest');
  assert.ok(!r.plots.find((p) => p.ix === 9000).pieces.some((q) => q.t === 'wood_chest'));
  assert.equal((await chest(a, { act: 'open', c })).status, 400);
});

test('what was in a chest on land that is gone is brought into another chest', { skip }, async () => {
  const [a] = NAMES;
  const me = await db.get('SELECT a.id, c.data FROM accounts a JOIN characters c ON c.account_id = a.id WHERE a.username = ?', a);
  const name = JSON.parse(me.data).name;
  await db.run('INSERT INTO lands (ix, iz, account_id, owner, purpose, flat, cleared, build) VALUES (9001, 9000, ?, ?, ?, 5, 1, ?)', me.id, name, 'home', JSON.stringify([{ t: 'foundation', x: 45005, z: 45000, l: 0 }]));
  const old = (await chest(a, { act: 'place', t: 'iron_chest', x: 45005, z: 45000, l: 0 })).c;
  await chest(a, { act: 'put', c: old, items: [{ id: 'herb', n: 7 }] });
  // the lease ends: the plot goes, the chest's things stay
  await db.run('DELETE FROM lands WHERE ix = 9001');
  await db.run('UPDATE chests SET at = 0 WHERE id = ?', old);
  const now = (await chest(a, { act: 'place', t: 'wood_chest', x: 45001, z: 45000, l: 0 })).c;
  let r = await chest(a, { act: 'open', c: now });
  assert.equal(r.left, 1);
  r = await chest(a, { act: 'gather', c: now });
  assert.equal(r.status, 200, r.error);
  assert.deepEqual(r.chest.items, [{ id: 'herb', n: 7 }]);
  assert.equal(r.left, 0);
});
