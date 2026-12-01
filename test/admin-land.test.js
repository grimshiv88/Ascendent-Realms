// The Admin Board's Land card: the owner sees a player's land, takes it back and gives more
// (plots, caves, city houses, islands), each change logged and sent to the player's game.
// Needs a Postgres to run against: DATABASE_URL=postgres://... node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const { TERMS_VERSION } = require('../public/js/data/terms.mjs');

const skip = !process.env.DATABASE_URL && 'set DATABASE_URL to a test database';
const OWNER = 'sv_land_owner', A = 'sv_land_a', B = 'sv_land_b', HELPER = 'sv_land_helper';
const NAMES = [OWNER, A, B, HELPER];
let server, base, db;
const tokens = {}, ids = {}, names = {};
const call = async (who, path, body) => {
  const res = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens[who]}` }, body: body && JSON.stringify(body) });
  return { status: res.status, ...(await res.json()) };
};
const land = (body) => call(OWNER, '/api/admin/land', body);

test.before(async () => {
  if (skip) return;
  process.env.ADMIN_EMAILS = `${OWNER}@example.com`;
  const app = await require('../server/boot.js')();
  db = require('../server/db');
  for (const n of NAMES) await db.run('DELETE FROM accounts WHERE username = ?', n);
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  for (const n of NAMES) {
    const r = await call(n, '/api/signup', { email: `${n}@example.com`, username: n, password: 'correct horse', birthdate: '1995-04-12', terms: TERMS_VERSION, gender: 'male' });
    assert.equal(r.status, 201, r.error);
    tokens[n] = r.token;
    const c = (await call(n, '/api/character', { side: 'player' })).character;
    assert.ok(c);
    names[n] = c.name;
    ids[n] = (await db.get('SELECT id FROM accounts WHERE username = ?', n)).id;
  }
  await db.run('UPDATE accounts SET email_verified = true WHERE username = ?', OWNER);
  // a helper admin with Run the world, but only that
  await db.run('UPDATE accounts SET email_verified = true, admin_perms = ? WHERE username = ?', JSON.stringify({ perms: ['website', 'world'] }), HELPER);
});
test.after(async () => {
  if (skip) return;
  for (const n of NAMES) await db.run('DELETE FROM accounts WHERE username = ?', n);
  await db.run("DELETE FROM world_state WHERE key = 'charts'");
  server.close();
  await db.end();
});

// free plots that can be given: open land well away from towns
async function freePlots(n) {
  const { whyNot } = await import('../public/js/data/land.mjs');
  await require('../server/land').refresh();
  const out = [];
  for (let ix = 300; out.length < n && ix < 2000; ix++) if (!whyNot(ix, 900, () => true, 'nobody')) out.push({ ix, iz: 900 });
  assert.equal(out.length, n, 'no free land found');
  return out;
}

test('the owner gives plots, sees them, and takes them back; the player is told', { skip }, async () => {
  const plots = await freePlots(3);
  let r = await land({ id: ids[A], act: 'give', kind: 'plots', plots, purpose: 'farm' });
  assert.equal(r.status, 200, r.error);
  assert.equal(r.land.plots.length, 3);
  assert.ok(r.land.plots.every((p) => p.purpose === 'farm'));
  // the player's game hears of it, marked as a land change
  const c = JSON.parse((await db.get('SELECT data FROM characters WHERE account_id = ?', ids[A])).data);
  const note = c.adminNotes.at(-1);
  assert.match(note.text, /gave you 3 plots of Farm land/);
  assert.equal(note.land, true);
  // and so do they in their own land list
  const mine = (await call(A, '/api/land')).plots.filter((p) => p.mine);
  assert.equal(mine.length, 3);

  // B sees A's plots as someone else's, and can't be given them
  r = await call(OWNER, `/api/admin/land?id=${ids[B]}`);
  assert.equal(r.status, 200, r.error);
  assert.ok(plots.every((p) => r.land.others.some(([ix, iz]) => ix === p.ix && iz === p.iz)));
  r = await land({ id: ids[B], act: 'give', kind: 'plots', plots: [plots[0]] });
  assert.equal(r.status, 400);
  assert.match(r.error, /owns it already/);
  // a city can't be given
  r = await land({ id: ids[B], act: 'give', kind: 'plots', plots: [{ ix: 0, iz: 0 }] });
  assert.equal(r.status, 400);

  // take back one, then all
  r = await land({ id: ids[A], act: 'take', kind: 'plots', plots: [plots[0]] });
  assert.equal(r.status, 200, r.error);
  assert.equal(r.land.plots.length, 2);
  r = await land({ id: ids[A], act: 'take', kind: 'plots', all: true });
  assert.equal(r.status, 200, r.error);
  assert.equal(r.land.plots.length, 0);
  r = await land({ id: ids[A], act: 'take', kind: 'plots', all: true });
  assert.equal(r.status, 400);
  // all of it is in the Log
  const logs = await db.all("SELECT action, detail FROM admin_log WHERE target = ? AND action IN ('give land', 'take land') ORDER BY id", A);
  assert.deepEqual(logs.map((l) => l.action), ['give land', 'take land', 'take land']);
});

test('caves, city houses and islands are given and taken back', { skip }, async () => {
  const { allCaves } = await import('../public/js/data/depths.mjs');
  const { cityPlan } = await import('../public/js/data/citylayout.mjs');
  const { WILD_LANDS } = await import('../public/js/data/world-layout.mjs');
  const cave = allCaves().find((c) => c.id)?.id;
  await db.run('DELETE FROM cave_owners WHERE cave = ?', cave);
  let r = await land({ id: ids[A], act: 'give', kind: 'cave', cave });
  assert.equal(r.status, 200, r.error);
  assert.deepEqual(r.land.caves.map((c) => c.id), [cave]);
  // someone else's cave isn't given away over them
  r = await land({ id: ids[B], act: 'give', kind: 'cave', cave });
  assert.match(r.error, /Take it back from them first/);
  r = await land({ id: ids[A], act: 'take', kind: 'cave', cave });
  assert.equal(r.land.caves.length, 0);

  const house = cityPlan().sale.find((h) => h.tier === 'noble').id;
  await db.run('DELETE FROM city_homes WHERE city = ? AND house = ?', 'central', house);
  r = await land({ id: ids[A], act: 'give', kind: 'home', city: 'central', house });
  assert.equal(r.status, 200, r.error);
  assert.equal(r.land.homes[0].house, house);
  assert.ok(r.land.homes[0].paidUntil > Date.now());
  r = await land({ id: ids[A], act: 'take', kind: 'home', city: 'central', house });
  assert.equal(r.land.homes.length, 0);

  // an island on no map yet: it needs a name, then they are its Emperor
  const isle = WILD_LANDS.find((w) => w.kind === 'island' && !w.known).id;
  r = await land({ id: ids[A], act: 'give', kind: 'isle', isle });
  assert.equal(r.status, 400);
  r = await land({ id: ids[A], act: 'give', kind: 'isle', isle, name: 'Testhaven' });
  assert.equal(r.status, 200, r.error);
  assert.deepEqual(r.land.isles.map((q) => [q.name, q.as]), [['Testhaven', 'Emperor']]);
  r = await land({ id: ids[B], act: 'give', kind: 'isle', isle });
  assert.match(r.error, /Take it from them first/);
  r = await land({ id: ids[A], act: 'take', kind: 'isle', isle });
  assert.equal(r.status, 200, r.error);
  assert.equal(r.land.isles.length, 0);
  // a mini-continent: its founder, with free plots
  const big = WILD_LANDS.find((w) => w.kind === 'continent').id;
  r = await land({ id: ids[B], act: 'give', kind: 'isle', isle: big, name: 'Testland' });
  assert.equal(r.status, 200, r.error);
  assert.equal(r.land.isles[0].as, 'founder');
  assert.equal(r.land.isles[0].grant, 100);
});

test('an admin needs Run the world, and can\'t touch another admin\'s land', { skip }, async () => {
  let r = await call(HELPER, `/api/admin/land?id=${ids[A]}`);
  assert.equal(r.status, 200, r.error);
  r = await call(HELPER, '/api/admin/land', { id: ids[OWNER], act: 'take', kind: 'plots', all: true });
  assert.equal(r.status, 403);
  r = await call(A, `/api/admin/land?id=${ids[B]}`);
  assert.equal(r.status, 403);
});

test('Shape the land: an admin clears and flattens anyone\'s plot for nothing; nobody else may', { skip }, async () => {
  const plots = await freePlots(2);
  let r = await land({ id: ids[A], act: 'give', kind: 'plots', plots, purpose: 'farm' });
  assert.equal(r.status, 200, r.error);
  // a player can't use it on someone else's land, nor without the power
  r = await call(B, '/api/land/prepare', { ...plots[0], how: 'flatten', admin: true });
  assert.match(r.error, /Shape the land/);
  r = await call(B, '/api/land/prepare', { ...plots[0], how: 'flatten' });
  assert.match(r.error, /not your plot/);
  // the helper admin has no Shape the land power either
  r = await call(HELPER, '/api/land/prepare', { ...plots[0], how: 'flatten', admin: true });
  assert.match(r.error, /Shape the land/);
  // the owner has every power: free, on A's plots
  const characters = require('../server/characters');
  const before = (await characters.load(ids[OWNER])).coins;
  r = await call(OWNER, '/api/land/prepare', { ...plots[0], how: 'clear', admin: true });
  assert.equal(r.status, 200, r.error);
  r = await call(OWNER, '/api/land/prepare', { plots, how: 'flatten', admin: true });
  assert.equal(r.status, 200, r.error);
  assert.equal(r.done, 2);
  assert.equal(r.coins, before, 'nothing paid');
  const rows = await db.all('SELECT flat, cleared FROM lands WHERE account_id = ? ORDER BY ix', ids[A]);
  assert.ok(rows.length >= 2 && rows.every((q) => q.flat !== null && q.cleared));
  await land({ id: ids[A], act: 'take', kind: 'plots', all: true });
});
