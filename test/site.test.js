// The website's server side: Support messages and the profile with its achievements.
// Needs a Postgres to run against: DATABASE_URL=postgres://... node --test
// (use an empty test database; the accounts it makes are removed at the end)
const test = require('node:test');
const assert = require('node:assert/strict');
const { TERMS_VERSION } = require('../public/js/data/terms.mjs');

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
    const r = await call('/api/signup', { body: { email: i ? `${username}@example.com` : OWNER, username, password: 'correct horse', birthdate: '1995-04-12', terms: TERMS_VERSION, gender: 'male' } });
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

test('selling from the website bag, and a trade offer between friends', { skip }, async () => {
  const { st_ayla: ayla, st_bram: bram, st_owner: owner } = who;
  const ids = {};
  await db.run("UPDATE accounts SET banned_until = 0 WHERE username = 'st_bram'");
  for (const n of ['st_ayla', 'st_bram']) ids[n] = (await db.get('SELECT id FROM accounts WHERE username = ?', n)).id;
  const sword = { id: 'iron_sword', n: 1, uid: 'gtest1', plus: 2 };
  const worn = { id: 'iron_sword', n: 1, uid: 'gtest2' };
  const make = (name, coins, inventory, equipped = {}) => db.run('INSERT INTO characters (account_id, data) VALUES (?, ?) ON CONFLICT (account_id) DO UPDATE SET data = excluded.data',
    ids[name], JSON.stringify({ name, race: 'human', cls: 'warrior', level: 5, coins, stats: {}, inventory, equipped }));
  await make('st_ayla', 100, [sword, worn, { id: 'iron_ore', n: 6 }, { id: 'dawn_book', n: 1 }], { weapon: 'gtest2' });
  await make('st_bram', 500, []);
  const read = async (name) => JSON.parse((await db.get('SELECT data FROM characters WHERE account_id = ?', ids[name])).data);

  // the bag shows what a shop pays; worn and bound things can't be sold
  const bag = await call('/api/site/bag', { token: ayla });
  assert.equal(bag.items.length, 4);
  const ore = bag.items.find((e) => e.id === 'iron_ore');
  assert.match((await call('/api/site/sell', { token: ayla, body: { id: 'iron_sword', uid: 'gtest2' } })).error, /Take it off/);
  assert.match((await call('/api/site/sell', { token: ayla, body: { id: 'dawn_book', n: 1 } })).error, /can't be sold/);
  assert.match((await call('/api/site/sell', { token: ayla, body: { id: 'iron_ore', n: 7 } })).error, /don't have/);
  const sold = await call('/api/site/sell', { token: ayla, body: { id: 'iron_ore', n: 2 } });
  assert.equal(sold.earned, ore.price * 2);
  assert.equal(sold.coins, 100 + ore.price * 2);
  assert.equal((await read('st_ayla')).adminRev, 1);
  // not while the character is in the world
  await db.run("INSERT INTO presence (account_id, name, x, y, z, at) VALUES (?, 'st_ayla', 0, 0, 0, ?) ON CONFLICT (account_id) DO UPDATE SET at = excluded.at", ids.st_ayla, Date.now());
  assert.match((await call('/api/site/sell', { token: ayla, body: { id: 'iron_ore', n: 1 } })).error, /in the game/);
  await db.run('DELETE FROM presence WHERE account_id = ?', ids.st_ayla);

  // offers go to friends only
  const offer = { action: 'send', to: 'st_bram', items: [{ id: 'iron_sword', uid: 'gtest1', n: 1 }, { id: 'iron_ore', n: 3 }], coins: 10, ask: 200 };
  assert.match((await call('/api/site/offers', { token: ayla, body: offer })).error, /friends/);
  await db.run('INSERT INTO friends (a, b, requested_by, accepted) VALUES (?, ?, ?, 1)', Math.min(ids.st_ayla, ids.st_bram), Math.max(ids.st_ayla, ids.st_bram), ids.st_ayla);
  assert.match((await call('/api/site/offers', { token: ayla, body: { ...offer, items: [{ id: 'iron_sword', uid: 'gtest2', n: 1 }] } })).error, /Take off/);
  const sent = await call('/api/site/offers', { token: ayla, body: offer });
  assert.equal(sent.outgoing.length, 1, sent.error);
  const id = sent.outgoing[0].id;
  assert.equal((await call('/api/site/me', { token: bram })).waiting.trades, 1);
  const seen = await call('/api/site/offers', { token: bram });
  assert.deepEqual([seen.incoming[0].with, seen.incoming[0].ask, seen.incoming[0].items[0].plus], ['st_ayla', 200, 2]);
  // nobody else can answer it, and the sender can't accept their own
  assert.match((await call('/api/site/offers', { token: owner, body: { action: 'accept', id } })).error, /no longer open/);
  assert.match((await call('/api/site/offers', { token: ayla, body: { action: 'accept', id } })).error, /no longer open/);
  const done = await call('/api/site/offers', { token: bram, body: { action: 'accept', id } });
  assert.equal(done.past[0].state, 'accepted', done.error);
  const [a, b] = [await read('st_ayla'), await read('st_bram')];
  assert.equal(a.coins, sold.coins - 10 + 200);
  assert.equal(b.coins, 500 + 10 - 200);
  assert.deepEqual(a.inventory.map((e) => [e.id, e.n]), [['iron_sword', 1], ['iron_ore', 1], ['dawn_book', 1]]);
  assert.deepEqual(b.inventory, [sword, { id: 'iron_ore', n: 3 }]);
  assert.equal(b.adminRev, 1);
  // it can't be accepted twice
  assert.match((await call('/api/site/offers', { token: bram, body: { action: 'accept', id } })).error, /no longer open/);
  // an offer whose goods are gone lapses instead of moving anything
  const again = await call('/api/site/offers', { token: ayla, body: { action: 'send', to: 'st_bram', items: [{ id: 'iron_ore', n: 1 }], coins: 0, ask: 0 } });
  await make('st_ayla', 5, []);
  const lapsed = await call('/api/site/offers', { token: bram, body: { action: 'accept', id: again.outgoing[0].id } });
  assert.match(lapsed.lapsed, /no longer has/);
  assert.equal((await read('st_bram')).inventory.length, 2);
});

test('orders: a Blacksmith fills a player\'s order, the pay is held, and the townsfolk buy once a day', { skip }, async () => {
  const { st_ayla: ayla, st_bram: bram, st_owner: owner } = who;
  const O = await import('../public/js/data/orders.mjs');
  const ids = {};
  for (const n of names) ids[n] = (await db.get('SELECT id FROM accounts WHERE username = ?', n)).id;
  const make = (name, cls, coins, inventory, equipped = {}) => db.run('INSERT INTO characters (account_id, data) VALUES (?, ?) ON CONFLICT (account_id) DO UPDATE SET data = excluded.data',
    ids[name], JSON.stringify({ name, race: 'human', cls, level: 5, coins, stats: {}, inventory, equipped }));
  const read = async (name) => JSON.parse((await db.get('SELECT data FROM characters WHERE account_id = ?', ids[name])).data);
  const town = O.townOrders(O.dayOf(Date.now()));
  const smithJob = town.find((o) => o.maker === 'blacksmith'), anyJob = town.find((o) => o.maker === 'anyone');
  await db.run('DELETE FROM orders');
  await db.run('DELETE FROM town_orders_done WHERE account_id = ANY(?)', Object.values(ids));
  await make('st_ayla', 'warrior', 1000, []);
  await make('st_bram', 'blacksmith', 0, [{ id: 'bronze_sword', n: 1, uid: 'gw1' }, { id: 'bronze_sword', n: 1, uid: 'gw2', plus: 3 }, { id: smithJob.item, n: 1, uid: 'gw3' }, { id: anyJob.item, n: anyJob.n + 1 }], { weapon: 'gw1' });
  await make('st_owner', 'farmer', 0, [{ id: 'bronze_sword', n: 1, uid: 'gw9' }]);
  const post = (token, body) => call('/api/site/orders', { token, body });

  // placing: only things a Blacksmith or Farmer makes, and the pay must be in the purse
  assert.match((await post(ayla, { action: 'place', item: 'iron_ore', n: 1, pay: 10 })).error, /can't be ordered/);
  assert.match((await post(ayla, { action: 'place', item: 'bronze_sword', pay: 5000 })).error, /that many coins/);
  const placed = await post(ayla, { action: 'place', item: 'bronze_sword', n: 5, pay: 300 });
  assert.deepEqual([placed.mine.length, placed.mine[0].n, placed.coins], [1, 1, 700], placed.error);
  const id = placed.mine[0].id;
  // a Farmer doesn't see it and can't fill it; the asker can't fill their own
  assert.equal((await call('/api/site/orders', { token: owner })).board.length, 0);
  assert.match((await post(owner, { action: 'fill', id })).error, /Only a Blacksmith/);
  assert.match((await post(ayla, { action: 'fill', id })).error, /no longer open/);
  // the Blacksmith sees it, with a count for the Activity tab, and delivers the plain unworn piece
  const seen = await call('/api/site/orders', { token: bram });
  assert.deepEqual([seen.board.length, seen.board[0].have, seen.maker], [1, true, 'blacksmith']);
  assert.equal((await call('/api/site/me', { token: bram })).waiting.orders, 1);
  const filled = await post(bram, { action: 'fill', id });
  assert.equal(filled.earned, 300, filled.error);
  assert.deepEqual((await read('st_ayla')).inventory, [{ id: 'bronze_sword', n: 1, uid: 'gw2', plus: 3 }]);
  assert.deepEqual([(await read('st_bram')).coins, (await read('st_bram')).equipped.weapon], [300, 'gw1']);
  assert.match((await post(bram, { action: 'fill', id })).error, /no longer open/);
  assert.equal((await call('/api/site/orders', { token: ayla })).mine[0].by, 'st_bram');

  // calling an order off gives the pay back; so does letting it lapse
  const second = await post(ayla, { action: 'place', item: 'carrot', n: 10, pay: 50 });
  assert.equal(second.coins, 650);
  assert.equal((await post(ayla, { action: 'cancel', id: second.mine[0].id })).coins, 700);
  const third = await post(ayla, { action: 'place', item: 'carrot', n: 10, pay: 50 });
  await db.run('UPDATE orders SET until_at = 1 WHERE id = ?', third.mine[0].id);
  const after = await call('/api/site/orders', { token: ayla });
  assert.deepEqual([after.coins, after.mine[0].state], [700, 'lapsed']);

  // the townsfolk: each order once a day, the smith's order only for a Blacksmith
  assert.equal((await call('/api/site/orders', { token: owner })).town.some((o) => o.maker === 'blacksmith'), false);
  assert.match((await post(owner, { action: 'town', slot: smithJob.slot })).error, /Only a Blacksmith/);
  const sold = await post(bram, { action: 'town', slot: anyJob.slot });
  assert.equal(sold.earned, anyJob.pay, sold.error);
  assert.match((await post(bram, { action: 'town', slot: anyJob.slot })).error, /already filled/);
  assert.equal((await post(bram, { action: 'town', slot: smithJob.slot })).earned, smithJob.pay);
  const b = await read('st_bram');
  assert.equal(b.coins, 300 + anyJob.pay + smithJob.pay);
  assert.deepEqual(b.inventory.map((e) => [e.id, e.n]), [['bronze_sword', 1], [anyJob.item, 1]]);
});

test('a profile: a picture, a bio that keeps real-life details out, and a page only friends can open', { skip }, async () => {
  const ayla = who.st_ayla, bram = who.st_bram, owner = who.st_owner;
  const save = (body) => call('/api/site/profile', { token: ayla, body });
  assert.match((await save({ bio: 'Call me on 050 123 4567' })).error, /Phone numbers/);
  assert.match((await save({ bio: 'see www.example.com' })).error, /Links/);
  assert.match((await save({ bio: 'x'.repeat(301) })).error, /300/);
  assert.match((await save({ bio: 'hello', country: 'zz' })).error, /country/);
  const saved = await save({ bio: '  Wind mage   of Silvermere. ', style: 'explorer', country: 'ae' });
  assert.deepEqual([saved.profile.bio, saved.profile.style, saved.profile.country], ['Wind mage of Silvermere.', 'explorer', 'ae']);

  const pic = (body) => call('/api/site/picture', { token: ayla, body });
  assert.match((await pic({ image: Buffer.from('<svg onload=alert(1)>'.repeat(10)).toString('base64') })).error, /not a picture/);
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200)]).toString('base64');
  assert.equal((await pic({ image: jpeg })).profile.picture, `data:image/jpeg;base64,${jpeg}`);

  const me = await call('/api/site/me', { token: ayla });
  assert.equal(me.profile.bio, 'Wind mage of Silvermere.');
  assert.equal(me.character.looks.race, me.character.race);
  // a friend sees it, a stranger doesn't
  const seen = await call('/api/site/player/ST_AYLA', { token: bram });
  assert.deepEqual([seen.username, seen.bio, seen.style, !!seen.picture, seen.character.name], ['st_ayla', 'Wind mage of Silvermere.', 'explorer', true, me.character.name]);
  assert.equal(seen.character.coins, undefined);
  assert.equal((await call('/api/site/player/st_ayla', { token: owner })).status, 403);
  assert.equal((await pic({ remove: true })).profile.picture, null);
});

test('an account that has not accepted the Terms is asked for them, and can accept from the website', { skip }, async () => {
  await db.run("UPDATE accounts SET terms_version = 0 WHERE username = 'st_bram'");
  const asked = await call('/api/site/me', { token: who.st_bram });
  assert.deepEqual([asked.status, asked.needsTerms], [403, true]);
  assert.equal((await call('/api/terms', { token: who.st_bram, body: { version: TERMS_VERSION } })).ok, true);
  assert.equal((await call('/api/site/me', { token: who.st_bram })).status, 200);
});
