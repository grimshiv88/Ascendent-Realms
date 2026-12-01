// The Admin Board shows a player's HP and SP as now / full, the same numbers their game shows, and a
// change to the body (level, stats, race, class, extra HP) heals them to the new full.
// Needs a Postgres to run against: DATABASE_URL=postgres://... node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const { TERMS_VERSION } = require('../public/js/data/terms.mjs');

const skip = !process.env.DATABASE_URL && 'set DATABASE_URL to a test database';
const OWNER = 'sv_hp_owner', A = 'sv_hp_a';
let server, base, db, id, start;
const tokens = {};
const call = async (who, path, body) => {
  const res = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens[who]}` }, body: body && JSON.stringify(body) });
  return { status: res.status, ...(await res.json()) };
};
const card = async () => (await call(OWNER, `/api/admin/player?id=${id}`)).player.character;

test.before(async () => {
  if (skip) return;
  process.env.ADMIN_EMAILS = `${OWNER}@example.com`;
  const app = await require('../server/boot.js')();
  db = require('../server/db');
  for (const n of [OWNER, A]) await db.run('DELETE FROM accounts WHERE username = ?', n);
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  for (const n of [OWNER, A]) {
    const r = await call(n, '/api/signup', { email: `${n}@example.com`, username: n, password: 'correct horse', birthdate: '1995-04-12', terms: TERMS_VERSION, gender: 'male' });
    assert.equal(r.status, 201, r.error);
    tokens[n] = r.token;
    const made = await call(n, '/api/character', { side: 'player' });
    assert.ok(made.character, made.error);
    if (n === A) start = made.character;
  }
  await db.run('UPDATE accounts SET email_verified = true WHERE username = ?', OWNER);
  id = (await db.get('SELECT id FROM accounts WHERE username = ?', A)).id;
});
test.after(async () => {
  if (skip) return;
  for (const n of [OWNER, A]) await db.run('DELETE FROM accounts WHERE username = ?', n);
  server.close();
  await db.end();
});

test('the board shows HP now / full as the game saved it, and a level raise heals to the new full', { skip }, async () => {
  // the game saves 1 HP left of 240 (its full number, gear and titles included)
  const s = await call(A, '/api/character/progress', { ...start, hp: 1, sp: 30, maxHp: 240, maxSp: 40, inventory: start.inventory || [], savedAt: Date.now() });
  assert.ok(s.ok, s.error);
  let c = await card();
  assert.deepEqual([c.hp, c.maxHp, c.sp, c.maxSp], [1, 240, 30, 40]);

  // the owner raises them to level 1000: full HP and SP for the new level, on the board and in the game
  const r = await call(OWNER, '/api/admin/edit', { id, level: 1000 });
  assert.ok(!r.error, r.error);
  c = await card();
  assert.ok(c.maxHp > 10000, `full HP at level 1000 is ${c.maxHp}`);
  assert.equal(c.hp, c.maxHp);
  assert.equal(c.sp, c.maxSp);
  const saved = JSON.parse((await db.get('SELECT data FROM characters WHERE account_id = ?', id)).data);
  assert.equal(saved.hp, null, 'the game fills a null HP to its full on loading');
  assert.equal(saved.maxHp, undefined, 'the old full number is not kept');
  // a new player is a child; level 10+ from the board ends that (made 7: the Ceremony comes next)
  const { ageOf, CEREMONY_AGE } = await import('../public/js/data/birth.mjs');
  assert.ok(ageOf(saved) >= CEREMONY_AGE, `still a child of ${ageOf(saved)}`);
});

test('a big HP number can still be saved (extra HP up to a billion)', { skip }, async () => {
  const ch = JSON.parse((await db.get('SELECT data FROM characters WHERE account_id = ?', id)).data);
  const s = await call(A, '/api/character/progress', { ...ch, hp: 2e9, sp: 10, maxHp: 2e9, maxSp: 2000, inventory: ch.inventory || [], savedAt: Date.now() });
  assert.ok(s.ok, s.error);
  const c = await card();
  assert.equal(c.hp, 2e9);
});
