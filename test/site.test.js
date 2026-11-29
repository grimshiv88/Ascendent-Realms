// The website's server side: Support messages and the profile with its achievements.
// Needs a Postgres to run against: DATABASE_URL=postgres://... node --test
// (use an empty test database; the accounts it makes are removed at the end)
const test = require('node:test');
const assert = require('node:assert/strict');

const skip = !process.env.DATABASE_URL && 'set DATABASE_URL to a test database';
const OWNER = 'owner_site_test@example.com';
process.env.ADMIN_EMAILS = [process.env.ADMIN_EMAILS, OWNER].filter(Boolean).join(',');

let server, base, db;
const call = async (path, { token, body } = {}) => {
  const res = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
  return { status: res.status, ...(await res.json()) };
};
const names = ['st_owner', 'st_ayla', 'st_bram'];
const who = {};

test.before(async () => {
  if (skip) return;
  const app = await require('../server/boot.js')();
  db = require('../server/db');
  await db.run('DELETE FROM accounts WHERE username = ANY(?)', names);
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  for (const [i, username] of names.entries()) {
    const r = await call('/api/signup', { body: { email: i ? `${username}@example.com` : OWNER, username, password: 'correct horse', birthdate: '1995-04-12' } });
    assert.equal(r.status, 201, r.error);
    who[username] = r.token;
  }
});
test.after(async () => {
  if (skip) return;
  await db.run('DELETE FROM accounts WHERE username = ANY(?)', names);
  server.close();
  await db.end();
});

test('a player writes to Support and only they and the team can read it', { skip }, async () => {
  const { st_owner: owner, st_ayla: ayla, st_bram: bram } = who;
  assert.equal((await call('/api/support')).status, 401);
  assert.match((await call('/api/support/new', { token: ayla, body: { topic: 'nope', subject: 'Lost sword', text: 'My sword vanished from my bag.' } })).error, /about/);
  assert.match((await call('/api/support/new', { token: ayla, body: { topic: 'bug', subject: 'Lost sword', text: 'short' } })).error, /more/);
  const made = await call('/api/support/new', { token: ayla, body: { topic: 'bug', subject: '  Lost\n sword  ', text: 'My sword vanished\r\n\r\n\r\n\r\nfrom my bag.\u0007' } });
  assert.equal(made.status, 200, made.error);

  const mine = await call('/api/support', { token: ayla });
  assert.equal(mine.team, false);
  assert.equal(mine.inbox, undefined);
  assert.deepEqual(mine.threads.map((t) => [t.subject, t.state, t.unread]), [['Lost sword', 'open', false]]);

  // another player sees nothing of it and can't open, answer or close it
  assert.deepEqual((await call('/api/support', { token: bram })).threads, []);
  assert.equal((await call(`/api/support/thread?id=${made.id}`, { token: bram })).status, 404);
  assert.match((await call('/api/support/reply', { token: bram, body: { id: made.id, text: 'let me in' } })).error, /no such/);
  assert.match((await call('/api/support/close', { token: bram, body: { id: made.id } })).error, /no such/);

  // the team's inbox has it, unread; reading marks it read; the answer reaches the player as unread
  const inbox = await call('/api/support', { token: owner });
  assert.equal(inbox.team, true);
  assert.deepEqual(inbox.inbox.filter((t) => names.includes(t.from)).map((t) => [t.from, t.unread]), [['st_ayla', true]]);
  const waitingBefore = (await call('/api/site/me', { token: owner })).waiting.support;
  const seen = await call(`/api/support/thread?id=${made.id}`, { token: owner });
  assert.equal(seen.messages[0].text, 'My sword vanished\n\nfrom my bag.');
  assert.equal(seen.thread.own, false);
  assert.equal((await call('/api/site/me', { token: owner })).waiting.support, waitingBefore - 1);
  const answered = await call('/api/support/reply', { token: owner, body: { id: made.id, text: 'It is back in your bag.' } });
  assert.deepEqual(answered.messages.map((m) => [m.team, m.from]), [[false, 'st_ayla'], [true, 'Support Team']]);
  assert.equal(answered.thread.state, 'answered');
  assert.equal((await call('/api/site/me', { token: ayla })).waiting.support, 1);
  assert.equal((await call('/api/support', { token: ayla })).threads[0].unread, true);

  // not too fast, and nothing after it is closed; only the team opens it again
  assert.match((await call('/api/support/reply', { token: owner, body: { id: made.id, text: 'Again.' } })).error, /Slow down/);
  assert.equal((await call('/api/support/close', { token: ayla, body: { id: made.id } })).thread.state, 'closed');
  assert.match((await call('/api/support/reply', { token: ayla, body: { id: made.id, text: 'Thank you!' } })).error, /closed/);
  assert.match((await call('/api/support/close', { token: ayla, body: { id: made.id, reopen: true } })).error, /Only the Support Team/);
  assert.equal((await call('/api/support/close', { token: owner, body: { id: made.id, reopen: true } })).thread.state, 'open');
});

test('only so many conversations can be open at once', { skip }, async () => {
  const token = who.st_bram;
  for (let i = 0; i < 3; i++) assert.equal((await call('/api/support/new', { token, body: { topic: 'idea', subject: `Idea ${i}`, text: 'Boats with two sails, please.' } })).status, 200);
  assert.match((await call('/api/support/new', { token, body: { topic: 'idea', subject: 'Idea 4', text: 'Boats with three sails, please.' } })).error, /already have 3/);
});

test('a banned player appeals with their password, once', { skip }, async () => {
  const body = { login: 'st_bram', password: 'correct horse', text: 'I was only naming my goblin.' };
  assert.match((await call('/api/support/appeal', { body })).error, /isn't banned/);
  await db.run("UPDATE accounts SET banned_until = -1, ban_reason = 'test' WHERE username = 'st_bram'");
  assert.match((await call('/api/support/appeal', { body: { ...body, password: 'wrong horse' } })).error, /don't match/);
  assert.equal((await call('/api/support/appeal', { body })).ok, true);
  assert.match((await call('/api/support/appeal', { body })).error, /already with the team/);
  const inbox = await call('/api/support', { token: who.st_owner });
  assert.ok(inbox.inbox.some((t) => t.from === 'st_bram' && t.subject === 'Ban appeal' && t.state === 'open'));
});

test('the profile reads achievements from what the account has done, and keeps them', { skip }, async () => {
  const token = who.st_ayla;
  const before = await call('/api/site/me', { token });
  assert.equal(before.character, null);
  assert.deepEqual(before.earned, {});
  const id = (await db.get("SELECT id FROM accounts WHERE username = 'st_ayla'")).id;
  const character = { name: 'Ayla', race: 'elf', cls: 'mage', side: 'player', level: 23, exp: 5, coins: 2500, stats: { str: 7 }, elements: ['Wind'], skills: ['fire_bolt'], caves: { cave1: 1 } };
  await db.run('INSERT INTO characters (account_id, data) VALUES (?, ?)', id, JSON.stringify(character));
  const after = await call('/api/site/me', { token });
  assert.equal(after.character.rank, 'Adept');
  assert.equal(after.character.inventory, undefined);
  assert.deepEqual(Object.keys(after.earned).sort(), ['adept', 'apprentice', 'come_of_age', 'delver', 'first_skill', 'first_steps', 'silver_purse']);
  // the character falls: what was earned stays, with the day it was first earned
  await db.run('DELETE FROM characters WHERE account_id = ?', id);
  const later = await call('/api/site/me', { token });
  assert.deepEqual(later.earned, after.earned);
  assert.equal(later.facts.level, 0);
});
