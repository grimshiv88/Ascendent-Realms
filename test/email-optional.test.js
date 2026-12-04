// No emailed code is needed to make an account or to come in, even with emails switched on.
// 2-step sign-in with email codes is the player's choice in Settings: turning it on confirms the
// email with a code, and from then on every sign-in asks for one, until it is turned off.
// Needs a Postgres to run against: DATABASE_URL=postgres://... node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { TERMS_VERSION } = require('../public/js/data/terms.mjs');

const skip = !process.env.DATABASE_URL && 'set DATABASE_URL to a test database';
const NAME = 'sv_mailopt_a';
let server, mailer, base, db;
const mails = [];
const call = async (token, path, body) => {
  const res = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
  return { status: res.status, ...(await res.json().catch(() => ({}))) };
};
const lastCode = () => mails.at(-1).text.match(/\b(\d{6})\b/)[1];

test.before(async () => {
  if (skip) return;
  // a stand-in for Resend that keeps every email it is sent
  mailer = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => { mails.push(JSON.parse(body)); res.end('{"id":"x"}'); });
  }).listen(0);
  process.env.RESEND_API_KEY = 'test';
  process.env.RESEND_API_URL = `http://127.0.0.1:${mailer.address().port}/emails`;
  const app = await require('../server/boot.js')();
  db = require('../server/db');
  await db.run('DELETE FROM accounts WHERE username = ?', NAME);
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => {
  if (skip) return;
  delete process.env.RESEND_API_KEY; delete process.env.RESEND_API_URL;
  server.close(); mailer.close();
  await db.run('DELETE FROM accounts WHERE username = ?', NAME);
});

test('sign-up needs no code; 2-step sign-in by email is turned on and off in Settings', { skip }, async () => {
  const su = await call(null, '/api/signup', { email: `${NAME}@example.com`, username: NAME, password: 'correct horse', birthdate: '1995-04-12', terms: TERMS_VERSION, gender: 'male' });
  assert.equal(su.status, 201, su.error);
  assert.equal(su.account.mustVerify, undefined);
  assert.equal(su.account.emailVerified, false);
  assert.equal(su.verifySent, undefined);
  // only a welcome email went out, with no code in it
  assert.deepEqual(mails.map((m) => m.subject), ['Welcome to Corecrown']);
  // plays straight away with the email not confirmed
  const save = await call(su.token, '/api/character', { character: null });
  assert.notEqual(save.status, 403, save.error);
  // signing in again: straight in, no code
  let si = await call(null, '/api/signin', { login: NAME, password: 'correct horse' });
  assert.ok(si.token && !si.twofa);

  // turning on codes by email: the password, then the code that confirms the email
  assert.match((await call(si.token, '/api/2fa/email', { password: 'wrong one' })).error, /password/);
  const on = await call(si.token, '/api/2fa/email', { password: 'correct horse' });
  assert.equal(on.confirm, true);
  assert.match(mails.at(-1).subject, /Confirm your email/);
  assert.match((await call(si.token, '/api/2fa/email', { code: '000000' })).error, /isn't right/);
  const done = await call(si.token, '/api/2fa/email', { code: lastCode() });
  assert.equal(done.account.twofa, 'email');
  assert.equal(done.account.emailVerified, true);

  // now each sign-in asks for the emailed code
  si = await call(null, '/api/signin', { login: NAME, password: 'correct horse' });
  assert.equal(si.twofa, 'email');
  assert.ok(!si.token);
  const inn = await call(null, '/api/signin/code', { ticket: si.ticket, code: lastCode() });
  assert.ok(inn.token, inn.error);

  // turned off: password only again
  assert.equal((await call(inn.token, '/api/2fa/off', { password: 'correct horse' })).account.twofa, null);
  si = await call(null, '/api/signin', { login: NAME, password: 'correct horse' });
  assert.ok(si.token && !si.twofa);
  // with the email already confirmed, turning it on again needs only the password
  assert.equal((await call(si.token, '/api/2fa/email', { password: 'correct horse' })).account.twofa, 'email');
});
