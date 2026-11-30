// The official servers: the list's rules (data/servers.mjs), the link between the account API and
// the live world (server/live/link.js), and signing up on a server and staying on it.
// The last part needs a Postgres: DATABASE_URL=postgres://... node --test (an empty test database)
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../public/js/data/servers.mjs');
const { TERMS_VERSION } = require('../public/js/data/terms.mjs');

const base = { ...S.FIRST_SERVER, online: 0, accounts: 0 };

test('a server the owner types is made safe, or refused with the reason', () => {
  const s = S.cleanServer({ code: ' eu west 1 ', name: ' Europe  West 1 ', continent: 'europe', region: 'Western Europe', url: 'https://euw1.example.com/', capacity: '3000' });
  assert.equal(s.code, 'EU-WEST-1');
  assert.equal(s.name, 'Europe West 1');
  assert.equal(s.url, 'https://euw1.example.com');
  assert.equal(s.accountsMax, 60000, '20 accounts for each player it holds at once, unless said');
  assert.ok(S.cleanServer({ code: 'A', name: 'X1', continent: 'asia', region: 'Gulf' }).error);
  assert.ok(S.cleanServer({ code: 'GULF-2', name: 'Gulf 2', continent: 'moon', region: 'Gulf' }).error);
  assert.ok(S.cleanServer({ code: 'GULF-2', name: 'Gulf 2', continent: 'asia', region: 'Gulf', url: 'http://plain.example.com' }).error, 'addresses are https');
});

test('how full a server is, and whether it takes new players', () => {
  assert.equal(S.fill(base).id, 'quiet');
  assert.equal(S.fill({ ...base, online: 600 }).id, 'busy');
  assert.equal(S.fill({ ...base, online: 950 }).id, 'crowded');
  assert.equal(S.fill({ ...base, accounts: base.accountsMax }).joinable, false);
  assert.equal(S.fill({ ...base, status: 'closed' }).joinable, false);
  assert.equal(S.fill({ ...base, status: 'soon' }).joinable, false);
});

test('"Join any server" picks the emptiest open server, in the player\'s continent first', () => {
  const list = [
    { ...base, code: 'GULF-1', online: 800 },
    { ...base, code: 'GULF-2', online: 100 },
    { ...base, code: 'EU-1', continent: 'europe', online: 0 },
    { ...base, code: 'EU-2', continent: 'europe', status: 'closed' },
  ];
  assert.equal(S.pickAny(list, 'asia').code, 'GULF-2');
  assert.equal(S.pickAny(list, 'europe').code, 'EU-1');
  assert.equal(S.pickAny(list, 'oceania').code, 'EU-1', 'no server there: the emptiest anywhere');
  assert.equal(S.pickAny(list.map((s) => ({ ...s, status: 'closed' })), 'asia'), null);
  assert.equal(S.continentOfZone('Asia/Dubai'), 'asia');
  assert.equal(S.continentOfZone('America/Sao_Paulo'), 'south-america');
  assert.equal(S.continentOfZone('America/New_York'), 'north-america');
});

test('the list is grouped by continent, then region', () => {
  const g = S.grouped([{ ...base, code: 'EU-1', continent: 'europe', region: 'West' }, base, { ...base, code: 'GULF-2' }]);
  assert.deepEqual(g.map((c) => c.continent), ['asia', 'europe']);
  assert.deepEqual(g[0].regions[0].servers.map((s) => s.code), ['GULF-1', 'GULF-2']);
});

test('the link reaches a hub in the same process', async () => {
  const link = require('../server/live/link');
  assert.equal(link.on, false);
  assert.equal(await link.standing(1), null);
  const told = [];
  link.attach({ count: () => 7, get: (id) => (id === 1 ? { placed: true, x: 3, z: 4, place: 'out' } : null), woke: (id) => told.push(id) });
  assert.equal(link.on, true);
  assert.equal(link.count(), 7);
  assert.deepEqual(await link.standing(1), { x: 3, z: 4, place: 'out' });
  link.woke(9);
  assert.deepEqual(told, [9]);
  link.attach(null);
});

// ---------- with a database ----------
const skip = !process.env.DATABASE_URL && 'set DATABASE_URL to a test database';
const names = ['sv_ayla', 'sv_bram', 'sv_cade'];
let server, at, db;
const call = async (path, body) => {
  const res = await fetch(at + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: res.status, ...(await res.json()) };
};
// (accounts removed straight from the database leave their emails' places behind: cleared here)
const clear = async () => {
  await db.run('DELETE FROM accounts WHERE username = ANY(?)', names);
  await db.run('DELETE FROM server_claims WHERE email_hash = ANY(?)', names.map((n) => require('node:crypto').createHash('sha256').update(`${n}@example.com`).digest('hex')));
};
const signUp = (username, more = {}) => call('/api/signup', { email: `${username}@example.com`, username, password: 'correct horse', birthdate: '1995-04-12', terms: TERMS_VERSION, ...more });

test.before(async () => {
  if (skip) return;
  const app = await require('../server/boot.js')();
  db = require('../server/db');
  await clear();
  server = app.listen(0);
  at = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => {
  if (skip) return;
  await clear();
  server.close();
  await db.end();
});

test('the game lists its servers, and a new account joins one and keeps it', { skip }, async () => {
  const { servers, mine } = await call('/api/servers');
  assert.ok(servers.some((s) => s.code === mine));
  const a = await signUp('sv_ayla', { server: mine });
  assert.equal(a.status, 201, a.error);
  assert.equal(a.account.server.code, mine);
  const any = await signUp('sv_bram', { server: 'any', continent: 'asia' });
  assert.equal(any.status, 201, any.error);
  assert.equal(any.account.server.code, mine);
  const bad = await signUp('sv_cade', { server: 'NO-SUCH-1' });
  assert.equal(bad.status, 400);
  assert.match(bad.error, /No server has that code/);
  const health = await call('/api/health');
  assert.equal(health.serverCode, mine);
});

test('an email that already plays on another server can\'t join this one', { skip }, async () => {
  const crypto = require('node:crypto');
  const hash = crypto.createHash('sha256').update('sv_cade@example.com').digest('hex');
  await db.run('INSERT INTO server_claims (email_hash, code, at) VALUES (?, ?, 1)', hash, 'NOWHERE-1');
  const r = await signUp('sv_cade');
  assert.equal(r.status, 400);
  assert.match(r.error, /already plays on/);
  await db.run('DELETE FROM server_claims WHERE email_hash = ?', hash);
  assert.equal((await signUp('sv_cade')).status, 201);
});

test('the other servers\' requests need the shared secret', { skip }, async () => {
  const r = await call('/api/servers/where', { hash: 'a'.repeat(64), secret: 'guess' });
  assert.equal(r.status, 403);
});
