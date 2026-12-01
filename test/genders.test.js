// Men and women play on separate servers (public/js/data/servers.mjs, server/genders.js), and a player
// on another server is "not on this server": no trading or Status with them, adding and chat only.
// The parts with a database need DATABASE_URL (an empty test database); the parts with three real
// servers talking to each other also make two more databases beside it (<name>_w1 and <name>_m2).
process.env.SERVER_SECRET ||= 'test-secret-shared-by-the-servers';
process.env.ADMIN_EMAILS = 'gx_owner@example.com';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('node:path');
const { spawn } = require('node:child_process');
const S = require('../public/js/data/servers.mjs');
const { TERMS_VERSION } = require('../public/js/data/terms.mjs');

const base = { ...S.FIRST_SERVER, online: 0, accounts: 0 };

test('each server is for men, for women, or (a private Realm only) for a family', () => {
  assert.equal(S.whoOf({}), 'men', 'servers from before were men\'s servers');
  assert.equal(S.fitsGender(base, 'male'), true);
  assert.equal(S.fitsGender(base, 'female'), false);
  assert.equal(S.fitsGender({ ...base, who: 'women' }, 'female'), true);
  assert.equal(S.fitsGender({ ...base, who: 'family', private: true }, 'female'), true);
  assert.equal(S.fitsGender({ ...base, who: 'family', private: true }, 'male'), true);
  assert.equal(S.fitsGender(base, undefined), false, 'no gender, no server');
  const raw = { code: 'FAM-1', name: 'Family 1', continent: 'asia', region: 'Gulf', url: 'https://fam1.example.com' };
  assert.match(S.cleanServer({ ...raw, who: 'family' }).error, /Only a private Realm/);
  assert.deepEqual([S.cleanServer({ ...raw, who: 'family', private: 'on' }).who, S.cleanServer({ ...raw, who: 'family', private: 'on' }).private], ['family', true]);
  assert.equal(S.cleanServer(raw).who, 'men');
  assert.match(S.genderBlock(base, 'female'), /men's server/);
  assert.equal(S.genderBlock(base, 'male'), '');
});

test('"Join any server" only sends a player to a server for their gender, never to a private Realm', () => {
  const list = [
    { ...base, code: 'GULF-1', online: 10 },
    { ...base, code: 'GULF-W1', who: 'women', online: 500 },
    { ...base, code: 'GULF-W2', who: 'women', online: 0, status: 'soon' },
    { ...base, code: 'FAM-1', who: 'family', private: true, online: 0 },
  ];
  assert.equal(S.pickAny(list, 'asia', 'male').code, 'GULF-1');
  assert.equal(S.pickAny(list, 'asia', 'female').code, 'GULF-W1');
  assert.equal(S.pickAny(list.filter((s) => s.who !== 'women'), 'asia', 'female'), null, 'no women\'s server open: none');
  assert.equal(S.otherGender('male'), 'female');
  assert.match(S.genderWarning('Gulf Sisters 1'), /one warning/);
});

// ---------- with a database ----------
const skip = !process.env.DATABASE_URL && 'set DATABASE_URL to a test database';
const NAMES = ['gx_adam', 'gx_bilal', 'gx_old', 'gx_reporter', 'gx_taken', 'gx_sara'];
let server, at, db;
const hashOf = (email) => crypto.createHash('sha256').update(email.toLowerCase()).digest('hex');
const call = async (base, path, body, token) => {
  const res = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
  return { status: res.status, ...(await res.json()) };
};
const signUp = (base, username, more = {}) => call(base, '/api/signup', { email: `${username}@example.com`, username, password: 'correct horse', birthdate: '1995-04-12', terms: TERMS_VERSION, gender: 'male', ...more });
const clear = async () => {
  const hashes = NAMES.map((n) => hashOf(`${n}@example.com`));
  await db.run('DELETE FROM accounts WHERE username = ANY(?)', NAMES);
  await db.run('DELETE FROM server_claims WHERE email_hash = ANY(?)', hashes);
  await db.run('DELETE FROM email_genders WHERE email_hash = ANY(?)', [...hashes, 'f'.repeat(64)]);
  await db.run('DELETE FROM player_names WHERE email_hash = ANY(?) OR name_lower = ANY(?)', [...hashes, 'f'.repeat(64)], NAMES);
  await db.run("DELETE FROM reports WHERE target = ANY(?)", NAMES);
};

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
});

test('signing up needs a gender, and a woman can\'t join a men\'s server', { skip }, async () => {
  const none = await signUp(at, 'gx_adam', { gender: '' });
  assert.equal(none.status, 400);
  assert.match(none.error, /Male or Female/);
  const { mine } = await call(at, '/api/servers');
  const woman = await signUp(at, 'gx_adam', { gender: 'female', server: mine });
  assert.equal(woman.status, 400);
  assert.match(woman.error, /men's server/);
  const any = await signUp(at, 'gx_adam', { gender: 'female', server: 'any' });
  assert.equal(any.status, 400, 'no women\'s server here yet');
  const man = await signUp(at, 'gx_adam', { server: 'any' });
  assert.equal(man.status, 201, man.error);
  assert.equal(man.account.gender, 'male');
  assert.equal(man.account.server.who, 'men');
  // the main server keeps the email's gender and the name, for every server
  assert.equal((await db.get('SELECT gender FROM email_genders WHERE email_hash = ?', hashOf('gx_adam@example.com'))).gender, 'male');
  assert.equal((await db.get("SELECT username FROM player_names WHERE name_lower = 'gx_adam'")).username, 'gx_adam');
});

test('a username belongs to one player on every server', { skip }, async () => {
  await db.run("INSERT INTO player_names (name_lower, username, email_hash, code) VALUES ('gx_taken', 'gx_taken', ?, 'FAR-9')", 'f'.repeat(64));
  const r = await signUp(at, 'gx_taken');
  assert.equal(r.status, 400);
  assert.match(r.error, /taken by a player on another server/);
});

test('an account from before gives its gender once, and can\'t play on a server not for it', { skip }, async () => {
  const r = await signUp(at, 'gx_old');
  assert.equal(r.status, 201, r.error);
  await db.run("UPDATE accounts SET gender = NULL WHERE username = 'gx_old'");
  await db.run('DELETE FROM email_genders WHERE email_hash = ?', hashOf('gx_old@example.com'));
  const blocked = await call(at, '/api/social', null, r.token);
  assert.equal(blocked.status, 403);
  assert.equal(blocked.needsGender, true);
  // a woman's account on the men's server, with no women's server open: it waits, and can't play
  const g = await call(at, '/api/gender', { gender: 'female' }, r.token);
  assert.equal(g.status, 200, g.error);
  assert.match(g.waiting, /not open yet/);
  assert.equal(g.account.wrongServer, true);
  const still = await call(at, '/api/social', null, r.token);
  assert.equal(still.status, 403);
  assert.equal(still.wrongServer, true);
  const again = await call(at, '/api/gender', { gender: 'male' }, r.token);
  assert.equal(again.status, 400, 'once given, it can\'t be changed');
});

test('a gender report does nothing alone; an admin closes it as not proven', { skip }, async () => {
  const a = await db.get("SELECT * FROM accounts WHERE username = 'gx_adam'");
  const rep = await signUp(at, 'gx_reporter');
  const sent = await call(at, '/api/report', { name: 'gx_adam', reason: S.GENDER_REASON, text: 'sounds like a girl' }, rep.token);
  assert.equal(sent.status, 200, sent.error);
  assert.ok(await db.get("SELECT 1 FROM accounts WHERE username = 'gx_adam' AND banned_until = 0"), 'nothing happened to the account');
  const genders = require('../server/genders');
  const admin = { id: 0, username: 'test admin', email: 'nobody@example.com' };
  const look = await genders.reviewOf(a);
  assert.deepEqual([look.reports, look.reporters, look.next], [1, 1, 'move']);
  // proven needs a reason written, and a women's server to go to
  assert.match((await genders.review({ id: a.id, verdict: 'proven' }, admin)).error, /Write what showed it/);
  assert.match((await genders.review({ id: a.id, verdict: 'proven', note: 'voice chat' }, admin)).error, /No women's server is open/);
  const clear = await genders.review({ id: a.id, verdict: 'clear' }, admin);
  assert.equal(clear.ok, true);
  assert.equal((await db.get("SELECT COUNT(*)::int AS n FROM reports WHERE target = 'gx_adam' AND NOT done")).n, 0);
});

test('found pretending a second time: banned for good, and only the owner can confirm it', { skip }, async () => {
  const old = await db.get("SELECT * FROM accounts WHERE username = 'gx_old'");
  await db.run("UPDATE accounts SET gender = 'male' WHERE id = ?", old.id);
  await db.run('UPDATE email_genders SET gender = ?, strikes = 1 WHERE email_hash = ?', 'male', hashOf('gx_old@example.com'));
  const genders = require('../server/genders');
  assert.equal((await genders.reviewOf(old)).next, 'ban');
  const helper = { id: 0, username: 'helper', email: 'helper@example.com' };
  assert.match((await genders.review({ id: old.id, verdict: 'proven', note: 'again in chat' }, helper)).error, /Only the owner/);
  const owner = { id: 0, username: 'gx owner', email: 'gx_owner@example.com', email_verified: true };
  const r = await genders.review({ id: old.id, verdict: 'proven', note: 'again in chat' }, owner);
  assert.equal(r.ok, true, r.error);
  const row = await db.get('SELECT banned_until, ban_reason FROM accounts WHERE id = ?', old.id);
  assert.equal(row.banned_until, -1);
  assert.match(row.ban_reason, /second time/);
  assert.equal((await db.get('SELECT strikes FROM email_genders WHERE email_hash = ?', hashOf('gx_old@example.com'))).strikes, 2);
});

// ---------- three servers: the main one (men's), a women's one and another men's one ----------
// Each runs as its own program on its own database, as they would on their own machines.
const kids = [];
async function startServer(code, dbName, main) {
  const url = new URL(process.env.DATABASE_URL);
  const admin = new (require('pg').Client)({ connectionString: url.toString() });
  await admin.connect();
  try { await admin.query(`CREATE DATABASE ${dbName}`); } catch (e) { if (e.code !== '42P04') throw e; }
  await admin.end();
  url.pathname = `/${dbName}`;
  const port = 20000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'index.js')], {
    env: { ...process.env, DATABASE_URL: url.toString(), PORT: String(port), SERVER_CODE: code, SERVER_DIRECTORY: main, LIVE_OFF: '1', API_WORKERS: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  kids.push(child);
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${base}/api/health`)).ok) break; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 150));
  }
  // (the server's own database may keep players from an earlier run)
  const pg = new (require('pg').Client)({ connectionString: url.toString() });
  await pg.connect();
  await pg.query('DELETE FROM accounts WHERE username LIKE $1', ['gx\\_%']);
  await pg.end();
  return base;
}
test.after(() => { for (const k of kids) k.kill(); });

test('three servers: moved with a warning, friends across servers, no trading across them', { skip, timeout: 60000 }, async () => {
  const servers = require('../server/servers');
  const owner = { id: 0, username: 'test owner' };
  const dbBase = new URL(process.env.DATABASE_URL).pathname.slice(1);
  const w1 = await startServer('GX-W1', `${dbBase}_w1`, at);
  const m2 = await startServer('GX-M2', `${dbBase}_m2`, at);
  assert.equal((await servers.adminSave({ code: 'GX-W1', name: 'Sisters 1', continent: 'asia', region: 'Gulf', url: w1, who: 'women', sort: 50 }, owner)).ok, true);
  assert.equal((await servers.adminSave({ code: 'GX-M2', name: 'Gulf 2', continent: 'asia', region: 'Gulf', url: m2, who: 'men', sort: 51 }, owner)).ok, true);
  try {
    // ---- found pretending: moved, with the character, to the women's server, and warned
    const adam = await db.get("SELECT * FROM accounts WHERE username = 'gx_adam'");
    await db.run('UPDATE characters SET data = ? WHERE account_id = ?', JSON.stringify({ name: 'Adam', level: 42, coins: 900 }), adam.id)
      .then(async (r) => { if (!r.changes) await db.run('INSERT INTO characters (account_id, data) VALUES (?, ?)', adam.id, JSON.stringify({ name: 'Adam', level: 42, coins: 900 })); });
    const genders = require('../server/genders');
    const moved = await genders.review({ id: adam.id, verdict: 'proven', note: 'heard in voice chat' }, owner);
    assert.equal(moved.ok, true, moved.error);
    assert.equal(await db.get("SELECT 1 FROM accounts WHERE username = 'gx_adam'"), undefined, 'gone from this server');
    const there = await call(w1, '/api/signin', { login: 'gx_adam', password: 'correct horse' });
    assert.equal(there.status, 200, there.error);
    assert.equal(there.account.gender, 'female');
    assert.equal(there.account.character.level, 42, 'the character came along');
    assert.match(there.account.notice, /one warning/);
    assert.equal((await call(w1, '/api/notice/seen', {}, there.token)).ok, true);
    const here = await call(at, '/api/signin', { login: 'gx_adam@example.com', password: 'correct horse' });
    assert.match(here.error, /Sisters 1/, 'signing in at the old server shows the way');
    assert.equal(here.goTo, w1);
    assert.deepEqual(await servers.recordOf('gx_adam@example.com'), { gender: 'female', strikes: 1 });
    // a second time is a ban for good, which the owner alone confirms (here on the women's server, by its own admin board)
    const again = await call(w1, '/api/report', { name: 'gx_adam', reason: S.GENDER_REASON }, (await signUp(w1, 'gx_sara', { gender: 'female' })).token);
    assert.equal(again.status, 200, again.error);

    // ---- a player on another server: found, "not on this server", no Status, no trading
    const bilal = await signUp(m2, 'gx_bilal', { server: 'GX-M2' });
    assert.equal(bilal.status, 201, bilal.error);
    const rep = await call(at, '/api/signin', { login: 'gx_reporter', password: 'correct horse' });
    const card = await call(at, '/api/players/gx_bilal', null, rep.token);
    assert.equal(card.player.far, true);
    assert.equal(card.player.status, null);
    assert.equal(card.player.canAdd, true, 'two men may add each other across servers');
    const found = await call(at, '/api/players?q=gx_bilal', null, rep.token);
    assert.ok(found.players.some((p) => p.name === 'gx_bilal' && p.far));
    const trade = await call(at, '/api/trade', { action: 'ask', name: 'gx_bilal' }, rep.token);
    assert.match(trade.error, /not on this server/);
    // a woman on another server can't be added by a man
    const sister = await call(at, '/api/players/gx_adam', null, rep.token);
    assert.equal(sister.player.canAdd, false);
    assert.match((await call(at, '/api/friends/request', { name: 'gx_adam' }, rep.token)).error, /can't add/);

    // ---- adding and chatting across servers
    const asked = await call(at, '/api/friends/request', { name: 'gx_bilal' }, rep.token);
    assert.equal(asked.status, 200, asked.error);
    assert.ok(asked.sent.some((f) => f.name === 'gx_bilal' && f.far));
    const theirs = await call(m2, '/api/social', null, bilal.token);
    assert.ok(theirs.received.some((f) => f.name === 'gx_reporter' && f.far), 'the request reached the other server');
    const ok = await call(m2, '/api/friends/respond', { name: 'gx_reporter', accept: true }, bilal.token);
    assert.equal(ok.status, 200, ok.error);
    assert.ok((await call(at, '/api/social', null, rep.token)).friends.some((f) => f.name === 'gx_bilal'), 'friends on both sides');
    await new Promise((r) => setTimeout(r, 900)); // (one message per 0.8 s)
    const said = await call(at, '/api/chat', { to: 'gx_bilal', text: 'salam from Gulf 1' }, rep.token);
    assert.equal(said.status, 200, said.error);
    const got = await call(m2, '/api/social', null, bilal.token);
    assert.ok(got.messages.some((m) => m.channel === 'gx_reporter' && m.text === 'salam from Gulf 1' && !m.mine), 'the message arrived');
    const back = await call(m2, '/api/chat', { to: 'gx_reporter', text: 'wa alaikum salam' }, bilal.token);
    assert.equal(back.status, 200, back.error);
    assert.ok((await call(at, '/api/social', null, rep.token)).messages.some((m) => m.channel === 'gx_bilal' && m.text === 'wa alaikum salam'));
    // removing a friend removes it on both sides
    await call(at, '/api/friends/remove', { name: 'gx_bilal' }, rep.token);
    assert.ok(!(await call(m2, '/api/social', null, bilal.token)).friends.some((f) => f.name === 'gx_reporter'));
  } finally {
    await servers.adminRemove({ code: 'GX-W1' }, owner).catch(() => {});
    await servers.adminRemove({ code: 'GX-M2' }, owner).catch(() => {});
    await db.run("DELETE FROM server_claims WHERE code IN ('GX-W1', 'GX-M2')");
    await db.run("DELETE FROM player_names WHERE code IN ('GX-W1', 'GX-M2')");
    await db.run('DELETE FROM email_genders WHERE email_hash = ANY(?)', [hashOf('gx_adam@example.com'), hashOf('gx_bilal@example.com'), hashOf('gx_sara@example.com')]);
    await servers.adminRemove({ code: 'GX-W1' }, owner).catch(() => {});
    await servers.adminRemove({ code: 'GX-M2' }, owner).catch(() => {});
  }
});
