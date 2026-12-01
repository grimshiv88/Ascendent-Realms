// The game's policies and the player's data rights: the four policies, one tick box at sign-up,
// deleting your own account, and the one-click unsubscribe from the Colosseum's emails.
// The server part needs a Postgres to run against: DATABASE_URL=postgres://... node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../public/js/data/terms.mjs');
const { MIN_AGE } = require('../public/js/data/birthdate.mjs');

test('four policies, each with sections and a title', () => {
  assert.deepEqual(T.DOCS.map((d) => d.id), ['terms', 'privacy', 'refunds', 'cookies']);
  for (const d of T.DOCS) {
    assert.ok(d.title && d.sections.length >= 4, d.id);
    for (const [heading, paras] of d.sections) assert.ok(heading && paras.length, `${d.id}: ${heading}`);
  }
  assert.equal(T.docOf('nope').id, 'terms');
});

test('the policies say the real age rule and never invent business details', () => {
  const all = JSON.stringify(T.DOCS);
  assert.ok(all.includes(`You must be ${MIN_AGE} or older`));
  for (const k of Object.keys(T.OWNER)) if (!T.OWNER[k]) assert.ok(!all.includes('undefined'), k);
  assert.ok(T.ownerLines().length >= 2);
});

test('policy HTML escapes its text', () => {
  const html = T.docHtml('privacy');
  assert.ok(html.startsWith('<h3 id="doc-privacy">Privacy Policy</h3>'));
  assert.ok(!/<script/i.test(html));
  assert.ok(html.includes('&#39;') || html.includes('&amp;') || !html.includes("'"));
});

const skip = !process.env.DATABASE_URL && 'set DATABASE_URL to a test database';
let server, base, db;
const call = async (token, path, body) => {
  const res = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
  return { status: res.status, ...(await res.json().catch(() => ({}))) };
};
const NAME = 'sv_legal_a';

test.before(async () => {
  if (skip) return;
  const app = await require('../server/boot.js')();
  db = require('../server/db');
  await db.run('DELETE FROM accounts WHERE username = ?', NAME);
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { if (!skip) { server.close(); await db.run('DELETE FROM accounts WHERE username = ?', NAME); } });

test('sign-up needs the tick box (the current policies version)', { skip }, async () => {
  const body = { email: `${NAME}@example.com`, username: NAME, password: 'correct horse', birthdate: '1995-04-12', gender: 'male' };
  assert.equal((await call(null, '/api/signup', body)).status, 400);
  assert.equal((await call(null, '/api/signup', { ...body, terms: T.TERMS_VERSION - 1 })).status, 400);
  const ok = await call(null, '/api/signup', { ...body, terms: T.TERMS_VERSION });
  assert.equal(ok.status, 201, ok.error);
});

test('unsubscribe: a page first, then one POST turns Colosseum emails off', { skip }, async () => {
  const acc = await db.get('SELECT id FROM accounts WHERE username = ?', NAME);
  await db.run("UPDATE accounts SET mail_token = repeat('ab', 32) WHERE id = ?", acc.id);
  const url = `${base}/api/unsubscribe?t=${'ab'.repeat(32)}`;
  const page = await fetch(url);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Stop these emails/);
  assert.equal(await db.get('SELECT 1 AS x FROM arena_players WHERE account_id = ? AND mail_cup = false', acc.id), undefined); // a GET changes nothing
  const done = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' });
  assert.equal(done.status, 200);
  const r = await db.get('SELECT mail_duels, mail_cup FROM arena_players WHERE account_id = ?', acc.id);
  assert.equal(!!r.mail_duels || !!r.mail_cup, false);
  assert.equal((await fetch(`${base}/api/unsubscribe?t=nope`)).status, 404);
});

test('a player deletes their own account: password and username, then it is gone', { skip }, async () => {
  const { token } = await call(null, '/api/signin', { login: NAME, password: 'correct horse' });
  assert.ok(token);
  const acc = await db.get('SELECT id FROM accounts WHERE username = ?', NAME);
  await db.run("INSERT INTO chat (channel, from_id, from_name, text, at) VALUES ('general', ?, ?, 'hello', 1)", acc.id, NAME);
  assert.equal((await call(token, '/api/account/delete', { password: 'wrong', confirm: NAME })).status, 400);
  assert.equal((await call(token, '/api/account/delete', { password: 'correct horse', confirm: 'someone' })).status, 400);
  const r = await call(token, '/api/account/delete', { password: 'correct horse', confirm: NAME.toUpperCase() });
  assert.equal(r.status, 200, r.error);
  assert.equal(await db.get('SELECT id FROM accounts WHERE username = ?', NAME), undefined);
  assert.equal(await db.get('SELECT id FROM chat WHERE from_id = ?', acc.id), undefined);
  assert.equal((await call(token, '/api/me')).status, 401);
});
