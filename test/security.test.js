// Account safety: password guessing is limited, sessions are kept only as a hash and end when long
// unused, a ban appeal needs the right password, and every answer carries the safety headers.
// Needs a Postgres to run against: DATABASE_URL=postgres://... node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { TERMS_VERSION } = require('../public/js/data/terms.mjs');

const skip = !process.env.DATABASE_URL && 'set DATABASE_URL to a test database';
const NAME = 'sec_guard', PASS = 'correct horse battery';
let server, base, db, auth, limits, token, id;
// (an address from the range kept for examples, so it is limited like a real player's)
const IP = '203.0.113.7';

test.before(async () => {
  if (skip) return;
  const app = await require('../server/boot.js')();
  db = require('../server/db');
  auth = require('../server/auth');
  limits = require('../server/limits');
  await db.run('DELETE FROM accounts WHERE username = ?', NAME);
  await db.run("DELETE FROM rate_hits WHERE key LIKE '%203.0.113.%'");
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  const r = await auth.signUp({ email: `${NAME}@example.com`, username: NAME, password: PASS, birthdate: '1994-02-03', terms: TERMS_VERSION, gender: 'male' });
  assert.ok(r.token, r.error);
  token = r.token;
  id = (await db.get('SELECT id FROM accounts WHERE username = ?', NAME)).id;
});
test.after(async () => {
  if (skip) return;
  await db.run('DELETE FROM accounts WHERE username = ?', NAME);
  await db.run("DELETE FROM rate_hits WHERE key LIKE '%203.0.113.%'");
  server.close();
});

test('the database keeps only a hash of a session, and the token still signs in', { skip }, async () => {
  const rows = await db.all('SELECT token FROM sessions WHERE account_id = ?', id);
  assert.ok(rows.length >= 1);
  for (const r of rows) {
    assert.notEqual(r.token, token);
    assert.match(r.token, /^h[0-9a-f]{64}$/);
  }
  assert.equal((await auth.accountRow(token))?.id, id);
  assert.equal(await auth.accountRow('not-a-token'), null);
  assert.equal(await auth.accountRow('x'.repeat(500)), null);
});

test('a session unused for 60 days ends', { skip }, async () => {
  const s = await auth.signIn({ login: NAME, password: PASS });
  assert.ok(s.token, s.error);
  const key = `h${crypto.createHash('sha256').update(s.token).digest('hex')}`;
  await db.run('UPDATE sessions SET seen_at = ? WHERE token = ?', Date.now() - 61 * 24 * 3600 * 1000, key);
  assert.equal(await auth.accountRow(s.token), null);
  assert.equal(await db.get('SELECT 1 FROM sessions WHERE token = ?', key), undefined);
  // and signing out removes the session itself
  const t = await auth.signIn({ login: NAME, password: PASS });
  await auth.signOut(t.token);
  assert.equal(await auth.accountRow(t.token), null);
});

test('wrong passwords lock the account for a while, even with the right one after', { skip }, async () => {
  for (let i = 0; i < limits.RULES.signinFail.n; i++) {
    const r = await auth.signIn({ login: NAME, password: `wrong ${i}` }, `203.0.113.${20 + i}`);
    assert.match(r.error, /don't match/);
  }
  const locked = await auth.signIn({ login: NAME, password: PASS }, '203.0.113.99');
  assert.match(locked.error, /Too many tries/);
  // (the owner of the account is let back in once the window passes)
  await limits.clear('signin-fail', id);
  const ok = await auth.signIn({ login: NAME, password: PASS }, '203.0.113.99');
  assert.ok(ok.token, ok.error);
});

test('one address can only try so many sign-ins', { skip }, async () => {
  let refused = null;
  for (let i = 0; i <= limits.RULES.signinIp.n; i++) {
    const r = await auth.signIn({ login: `nobody_${i}`, password: 'whatever' }, IP);
    if (/Too many tries/.test(r.error || '')) { refused = i; break; }
  }
  assert.equal(refused, limits.RULES.signinIp.n);
  // another address is not held back
  const other = await auth.signIn({ login: NAME, password: PASS }, '203.0.113.200');
  assert.ok(other.token, other.error);
});

test('a ban appeal needs the right password', { skip }, async () => {
  const support = require('../server/support');
  await db.run('UPDATE accounts SET banned_until = -1, ban_reason = ? WHERE id = ?', 'test', id);
  const wrong = await support.appeal({ login: NAME, password: 'not it', text: 'Please look at my ban again.' }, Date.now(), '203.0.113.50');
  assert.match(wrong.error, /don't match/);
  const right = await support.appeal({ login: NAME, password: PASS, text: 'Please look at my ban again.' }, Date.now(), '203.0.113.50');
  assert.ok(right.ok || right.thread, right.error);
  await db.run('UPDATE accounts SET banned_until = 0 WHERE id = ?', id);
});

test('every answer carries the safety headers, and the API is never cached', { skip }, async () => {
  for (const path of ['/', '/api/health']) {
    const res = await fetch(base + path);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.match(res.headers.get('content-security-policy'), /frame-ancestors 'self'/);
    assert.equal(res.headers.get('x-powered-by'), null);
  }
  assert.equal((await fetch(`${base}/api/health`)).headers.get('cache-control'), 'no-store');
});
