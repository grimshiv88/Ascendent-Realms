// Undo on the Admin Board: every change the board makes keeps what it touched (before and after) on
// its Log line, and the owner can put it back. A field that changed again since is shown first and
// only put back if the owner says so; an opened gift stays with the player; giving admin access back
// asks for the emailed code. An Undo can itself be undone. Only the owner can undo.
// The server needs a Postgres to run against: DATABASE_URL=postgres://... node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const { TERMS_VERSION } = require('../public/js/data/terms.mjs');

test('only the fields a change touched are kept, by their path', () => {
  const { diff } = require('../server/adminundo.js');
  const a = { coins: 5, stats: { str: 1, agi: 2 }, inventory: [{ id: 'x', n: 1 }], gone: true };
  const b = { coins: 9, stats: { str: 1, agi: 3 }, inventory: [{ id: 'x', n: 2 }], added: 'y' };
  assert.deepEqual(diff(a, b), [
    { p: ['coins'], a: 5, b: 9 }, { p: ['stats', 'agi'], a: 2, b: 3 }, { p: ['inventory'], a: [{ id: 'x', n: 1 }], b: [{ id: 'x', n: 2 }] },
    { p: ['gone'], a: true }, { p: ['added'], b: 'y' },
  ]);
  assert.deepEqual(diff({ x: { a: 1, b: 2 } }, { x: { b: 2, a: 1 } }), []); // (key order doesn't matter)
  assert.deepEqual(diff(null, { at: 1 }), [{ p: [], a: null, b: { at: 1 } }]); // (a setting that wasn't there)
});

// ---------- on the server ----------
const skip = !process.env.DATABASE_URL && 'set DATABASE_URL to a test database';
const OWNER = 'sv_un_owner', A = 'sv_un_a', B = 'sv_un_b', HELPER = 'sv_un_helper';
const NAMES = [OWNER, A, B, HELPER];
let server, base, db;
const tokens = {}, ids = {};
const call = async (who, path, body) => {
  const res = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens[who]}` }, body: body && JSON.stringify(body) });
  return { status: res.status, ...(await res.json()) };
};
const charOf = async (n) => JSON.parse((await db.get('SELECT data FROM characters WHERE account_id = ?', ids[n])).data);
const setChar = async (n, fn) => { const c = await charOf(n); fn(c); await db.run('UPDATE characters SET data = ? WHERE account_id = ?', JSON.stringify(c), ids[n]); };
const lastLine = async (action) => db.get('SELECT * FROM admin_log WHERE action = ? ORDER BY id DESC LIMIT 1', action);

test.before(async () => {
  if (skip) return;
  process.env.ADMIN_EMAILS = `${OWNER}@example.com`;
  process.env.MAIL_SHOW_CODES = '1';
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
    ids[n] = (await db.get('SELECT id FROM accounts WHERE username = ?', n)).id;
  }
  await db.run('UPDATE accounts SET email_verified = true WHERE username = ?', OWNER);
  await db.run('UPDATE accounts SET email_verified = true, admin_perms = ? WHERE username = ?', JSON.stringify({ perms: ['website', 'edit'] }), HELPER);
});
test.after(async () => {
  if (skip) return;
  for (const n of NAMES) await db.run('DELETE FROM accounts WHERE username = ?', n);
  await db.run("DELETE FROM world_state WHERE key = 'beast_rules'");
  await db.run("DELETE FROM admin_log WHERE admin LIKE 'sv_un_%' OR target LIKE 'sv_un_%'");
  server.close();
  await db.end();
});

test('the owner undoes a change to a player, the game is told, and the Undo can be undone', { skip }, async () => {
  const was = await charOf(A);
  let r = await call(OWNER, '/api/admin/edit', { id: ids[A], coins: 777, addItem: { id: 'bread', n: 3 } });
  assert.equal(r.status, 200, r.error);
  assert.ok(r.undoId, 'the change keeps its undo');
  const rev = (await charOf(A)).adminRev;
  r = await call(OWNER, '/api/admin/undo', { log: r.undoId });
  assert.equal(r.status, 200, r.error);
  assert.equal(r.ok, true);
  const now = await charOf(A);
  assert.equal(now.coins, was.coins);
  assert.deepEqual(now.inventory, was.inventory);
  assert.ok(now.adminRev > rev, 'their open game takes it in');
  // the Log shows it undone, and the Undo itself
  const { log } = await call(OWNER, `/api/admin/log?target=${A}`);
  const undone = log.find((l) => l.action === 'edit');
  assert.equal(undone.undo, 'undone');
  assert.equal(undone.undoneBy, OWNER);
  const u = log.find((l) => l.action === 'undo');
  assert.equal(u.undoOf, undone.id);
  assert.equal(u.undo, 'yes');
  // twice can't
  assert.match((await call(OWNER, '/api/admin/undo', { log: undone.id })).error, /undone already/);
  // the Undo undone: the change is back
  r = await call(OWNER, '/api/admin/undo', { log: u.id });
  assert.equal(r.status, 200, r.error);
  assert.equal(r.action, 'redo');
  assert.equal((await charOf(A)).coins, 777);
  const after = (await call(OWNER, `/api/admin/log?target=${A}`)).log;
  assert.equal(after.find((l) => l.id === undone.id).undo, 'yes'); // (in force again: it can be undone again)
  assert.equal(after.find((l) => l.id === u.id).undo, 'undone');
});

test('a field that changed again since is shown first, and put back only when the owner says so', { skip }, async () => {
  let r = await call(OWNER, '/api/admin/edit', { id: ids[B], coins: 9999, exp: 42 });
  assert.equal(r.status, 200, r.error);
  const line = r.undoId;
  await setChar(B, (c) => { c.coins = 320; }); // (they spent some)
  r = await call(OWNER, '/api/admin/undo', { log: line });
  assert.equal(r.status, 200);
  assert.equal(r.conflict, true, JSON.stringify(r));
  assert.deepEqual(r.changed, ['coins: 9999 after the change, 320 now']);
  assert.equal((await charOf(B)).exp, 42); // (nothing was done yet)
  r = await call(OWNER, '/api/admin/undo', { log: line, force: true });
  assert.equal(r.status, 200, r.error);
  const c = await charOf(B);
  assert.equal(c.exp, 0);
  assert.notEqual(c.coins, 320);
});

test('a moved player is put back where they were', { skip }, async () => {
  const was = (await charOf(B)).location;
  let r = await call(OWNER, '/api/admin/move', { id: ids[B], x: 1234, z: -567 });
  assert.equal(r.status, 200, r.error);
  r = await call(OWNER, '/api/admin/undo', { log: r.undoId });
  assert.equal(r.status, 200, r.error);
  const c = await charOf(B);
  assert.deepEqual([c.location?.x, c.location?.z], [was?.x, was?.z]);
  assert.equal(c.adminNotes.at(-1).moved, true);
});

test('gifts: the ones not opened yet are taken back; an opened one stays with the player', { skip }, async () => {
  const r1 = await call(OWNER, '/api/admin/gift', { id: ids[A], item: 'bread', n: 2 });
  assert.equal(r1.status, 200, r1.error);
  const gift = await db.get("SELECT id FROM deliveries WHERE account_id = ? AND kind = 'gift' ORDER BY id DESC LIMIT 1", ids[A]);
  await db.run('UPDATE deliveries SET done_at = ? WHERE id = ?', Date.now(), gift.id); // (opened)
  let r = await call(OWNER, '/api/admin/undo', { log: r1.undoId });
  assert.equal(r.conflict, true);
  assert.equal(r.keeps, true);
  assert.match(r.changed[0], /opened already: its things stay/);
  assert.match((await call(OWNER, '/api/admin/undo', { log: r1.undoId, force: true })).error, /Nothing is left/);
  // a gift still waiting is simply taken back
  const r2 = await call(OWNER, '/api/admin/gift', { id: ids[B], item: 'bread', n: 1 });
  r = await call(OWNER, '/api/admin/undo', { log: r2.undoId });
  assert.equal(r.status, 200, r.error);
  assert.equal((await db.get("SELECT COUNT(*)::int AS n FROM deliveries WHERE account_id = ? AND kind = 'gift' AND done_at IS NULL", ids[B])).n, 0);
});

test('world settings, bans and the great beasts go back too', { skip }, async () => {
  // a ban
  let r = await call(OWNER, '/api/admin/ban', { id: ids[B], days: 3, reason: 'testing' });
  assert.equal(r.status, 200, r.error);
  r = await call(OWNER, '/api/admin/undo', { log: r.undoId });
  assert.equal(r.status, 200, r.error);
  const acc = await db.get('SELECT banned_until, ban_reason FROM accounts WHERE id = ?', ids[B]);
  assert.equal(acc.banned_until, 0); assert.equal(acc.ban_reason, null);
  // the Dragon King: back to its own numbers, and the games told (the time on the rules moves on)
  r = await call(OWNER, '/api/admin/beast', { id: 'dragon_king', lo: 1500, hi: 1500 });
  assert.equal(r.status, 200, r.error);
  const at = JSON.parse((await db.get("SELECT data FROM world_state WHERE key = 'beast_rules'")).data).at;
  r = await call(OWNER, '/api/admin/undo', { log: r.undoId });
  assert.equal(r.status, 200, r.error);
  const rules = JSON.parse((await db.get("SELECT data FROM world_state WHERE key = 'beast_rules'")).data);
  assert.equal(rules.rules.dragon_king, undefined);
  assert.ok(rules.at >= at);
  assert.deepEqual(require('../public/js/data/beasts.mjs').BEASTS.dragon_king.levels, [1000, 1000]); // (the server's own copy too)
});

test('giving admin access back by Undo asks for the emailed code; taking it away does not', { skip }, async () => {
  const codes = [];
  const log = console.log;
  console.log = (...a) => { const m = String(a[0]).match(/admin access.*?(\d{6})/s); if (m) codes.push(m[1]); else log(...a); };
  try {
    // taken away (no code), then given back by Undo (code)
    let r = await call(OWNER, '/api/admin/staff', { id: ids[HELPER], perms: [] });
    assert.equal(r.status, 200, r.error);
    const line = await lastLine('take admin access');
    r = await call(OWNER, '/api/admin/undo', { log: line.id });
    assert.equal(r.needCode, true);
    assert.equal((await db.get('SELECT admin_perms FROM accounts WHERE id = ?', ids[HELPER])).admin_perms, null);
    assert.match((await call(OWNER, '/api/admin/undo', { log: line.id, ticket: r.ticket, code: '000000' })).error, /isn't right/);
    r = await call(OWNER, '/api/admin/undo', { log: line.id, ticket: r.ticket, code: codes.at(-1) });
    assert.equal(r.status, 200, r.error);
    assert.deepEqual(JSON.parse((await db.get('SELECT admin_perms FROM accounts WHERE id = ?', ids[HELPER])).admin_perms).perms, ['website', 'edit']);
  } finally { console.log = log; }
});

test('only the owner can undo or read the Log; what can\'t be undone says why', { skip }, async () => {
  const r = await call(HELPER, '/api/admin/edit', { id: ids[A], coins: 5 });
  assert.equal(r.status, 200, r.error);
  assert.equal((await call(HELPER, '/api/admin/undo', { log: r.undoId })).status, 403);
  assert.equal((await call(HELPER, '/api/admin/undo', { last: true })).status, 403);
  assert.equal((await call(HELPER, '/api/admin/log')).status, 403);
  // the owner can undo what a helper did
  assert.equal((await call(OWNER, '/api/admin/undo', { log: r.undoId })).status, 200);
  // a new password can't be undone
  assert.equal((await call(OWNER, '/api/admin/password', { id: ids[B], password: 'another horse' })).status, 200);
  const { log } = await call(OWNER, `/api/admin/log?target=${B}`);
  const pw = log.find((l) => l.action === 'new password');
  assert.equal(pw.undo, 'no');
  assert.match(pw.why, /old one was never kept/);
  assert.match((await call(OWNER, '/api/admin/undo', { log: pw.id })).error, /old one was never kept/);
});

test('"Undo my last change" walks back through the owner\'s own changes', { skip }, async () => {
  await call(OWNER, '/api/admin/edit', { id: ids[A], exp: 11 });
  await call(OWNER, '/api/admin/edit', { id: ids[A], exp: 22 });
  let r = await call(OWNER, '/api/admin/undo', { last: true });
  assert.equal(r.status, 200, r.error);
  assert.equal((await charOf(A)).exp, 11);
  r = await call(OWNER, '/api/admin/undo', { last: true });
  assert.equal(r.status, 200, r.error);
  assert.notEqual((await charOf(A)).exp, 11);
});

test('land taken back, a deleted chat message and a changed throne come back too', { skip }, async () => {
  // their land: taken on the Land card, then given back by Undo (their game loads its land again)
  await db.run('DELETE FROM lands WHERE ix BETWEEN 90001 AND 90002');
  for (const ix of [90001, 90002]) await db.run("INSERT INTO lands (ix, iz, account_id, owner, purpose) VALUES (?, 7, ?, 'x', 'property')", ix, ids[A]);
  let r = await call(OWNER, '/api/admin/land', { id: ids[A], act: 'take', kind: 'plots', all: true });
  assert.equal(r.status, 200, r.error);
  assert.equal((await db.get('SELECT COUNT(*)::int AS n FROM lands WHERE account_id = ?', ids[A])).n, 0);
  r = await call(OWNER, '/api/admin/undo', { log: r.undoId });
  assert.equal(r.status, 200, r.error);
  assert.equal((await db.get('SELECT COUNT(*)::int AS n FROM lands WHERE account_id = ?', ids[A])).n, 2);
  assert.equal((await charOf(A)).adminNotes.at(-1).land, true);
  await db.run('DELETE FROM lands WHERE account_id = ?', ids[A]);
  // a chat message
  const m = (await db.run("INSERT INTO chat (channel, from_id, from_name, text, at) VALUES ('general', ?, ?, 'hello there', ?) RETURNING id", ids[B], B, Date.now())).rows[0];
  r = await call(OWNER, '/api/admin/chat/delete', { id: m.id });
  assert.equal(r.status, 200, r.error);
  r = await call(OWNER, '/api/admin/undo', { last: true });
  assert.equal(r.status, 200, r.error);
  assert.equal((await db.get('SELECT text FROM chat WHERE id = ?', m.id)).text, 'hello there');
  await db.run('DELETE FROM chat WHERE id = ?', m.id);
  // a Monster King's throne
  await db.run("DELETE FROM courts WHERE race = 'goblin'");
  r = await call(OWNER, '/api/admin/court', { race: 'goblin', king: { name: 'Gnash the Undone', level: 1200 } });
  assert.equal(r.status, 200, r.error);
  r = await call(OWNER, '/api/admin/undo', { log: r.undoId });
  assert.equal(r.status, 200, r.error);
  assert.equal(await db.get("SELECT race FROM courts WHERE race = 'goblin'"), undefined); // (back to its starting King)
});
