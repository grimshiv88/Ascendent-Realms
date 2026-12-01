// Closing the game: where you stand and your level, EXP and bag are all kept on the server.
// Needs a Postgres to run against: DATABASE_URL=postgres://... node --test
// (use an empty test database; the account it makes is removed at the end)
const test = require('node:test');
const assert = require('node:assert/strict');
const { TERMS_VERSION } = require('../public/js/data/terms.mjs');

const skip = !process.env.DATABASE_URL && 'set DATABASE_URL to a test database';
const NAME = 'sv_closer';
let server, base, db, token;
const call = async (path, body) => {
  const res = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
  return { status: res.status, ...(await res.json()) };
};

test.before(async () => {
  if (skip) return;
  const app = await require('../server/boot.js')();
  db = require('../server/db');
  await db.run('DELETE FROM accounts WHERE username = ?', NAME);
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  const r = await call('/api/signup', { email: `${NAME}@example.com`, username: NAME, password: 'correct horse', birthdate: '1995-04-12', terms: TERMS_VERSION, gender: 'male' });
  assert.equal(r.status, 201, r.error);
  token = r.token;
});
test.after(async () => {
  if (skip) return;
  await db.run('DELETE FROM accounts WHERE username = ?', NAME);
  server.close();
  await db.end();
});

test('closing the game keeps both the spot and the level, sent at the same moment', { skip }, async () => {
  const made = await call('/api/character', { side: 'player' });
  assert.ok(made.character, made.error);
  const c = made.character;
  const spot = { x: Math.round(c.location.x) + 12.5, y: Math.round(c.location.y), z: Math.round(c.location.z) - 7.25, heading: 1.5 };
  for (let round = 1; round <= 5; round++) {
    const progress = { ...c, hp: 50, sp: 20, inventory: c.inventory || [], level: c.level + round, exp: 40 * round, savedAt: Date.now() };
    delete progress.location;
    // the game sends both as the page closes; neither may undo the other
    const [a, b] = await Promise.all([call('/api/character/location', { ...spot, x: spot.x + round }), call('/api/character/progress', progress)]);
    assert.equal(a.status, 200, a.error);
    assert.equal(b.status, 200, b.error);
    const back = (await call('/api/me')).account.character;
    assert.equal(back.level, c.level + round);
    assert.equal(back.exp, 40 * round);
    assert.equal(back.location.x, spot.x + round);
    assert.equal(back.location.z, spot.z);
    assert.equal(back.location.heading, 1.5);
  }
});
