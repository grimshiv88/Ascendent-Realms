// The women's world beside the men's on one machine and one database (docker-compose.yml): its own
// section of the database (DB_SCHEMA), put on the server list by itself (WOMEN_URL), and run from the
// main server's Admin Board (the World switch: /api/admin-world/<code>/...). Needs DATABASE_URL; makes
// one more database beside it (<name>_worlds) and starts two real servers on it.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { TERMS_VERSION } = require('../public/js/data/terms.mjs');

const skip = !process.env.DATABASE_URL && 'set DATABASE_URL to a test database';
const SECRET = 'test-secret-for-the-two-worlds';
const OWNER = 'wx_owner@example.com';
const kids = [];
const port = () => 20000 + Math.floor(Math.random() * 20000);
const call = async (base, p, body, token, headers = {}) => {
  const res = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body && JSON.stringify(body) });
  return { status: res.status, ...(await res.json().catch(() => ({}))) };
};
const signUp = (base, username, gender, email = `${username}@example.com`) => call(base, '/api/signup', { email, username, password: 'correct horse', birthdate: '1995-04-12', terms: TERMS_VERSION, gender, server: 'any' });
function start(p, env) {
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'index.js')], {
    env: { ...process.env, PORT: String(p), LIVE_OFF: '1', API_WORKERS: '', SERVER_SECRET: SECRET, ADMIN_EMAILS: OWNER, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  kids.push(child);
  return `http://127.0.0.1:${p}`;
}
async function up(base) {
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(`${base}/api/health`)).ok) return; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`${base} did not start`);
}
test.after(() => { for (const k of kids) k.kill(); });

test('two worlds in one database: separate players, one Admin Board', { skip, timeout: 60000 }, async () => {
  const url = new URL(process.env.DATABASE_URL);
  const name = `${url.pathname.slice(1)}_worlds`;
  const pg = new (require('pg').Client)({ connectionString: url.toString() });
  await pg.connect();
  await pg.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await pg.query(`CREATE DATABASE ${name}`);
  await pg.end();
  url.pathname = `/${name}`;
  const pm = port(), pw = port();
  const main = start(pm, { DATABASE_URL: url.toString(), PUBLIC_URL: `http://127.0.0.1:${pm}`, WOMEN_URL: `http://127.0.0.1:${pw}`, SERVER_CODE: '', SERVER_DIRECTORY: '' });
  await up(main);
  const women = start(pw, { DATABASE_URL: url.toString(), DB_SCHEMA: 'women', SERVER_CODE: 'GULF-W1', SERVER_DIRECTORY: main });
  await up(women);

  // the women's world is on the list by itself, and "Join any server" sends each to their own
  const list = await call(main, '/api/servers');
  const w = list.servers.find((s) => s.code === 'GULF-W1');
  assert.equal(w?.who, 'women');
  assert.equal(w.url, women);
  assert.equal((await signUp(main, 'wx_adam', 'male')).status, 201);
  const sara = await signUp(women, 'wx_sara', 'female');
  assert.equal(sara.status, 201, sara.error);
  assert.equal((await signUp(women, 'wx_bilal', 'male')).status, 400, 'no men in the women\'s world');

  // each world keeps its own tables: neither sees the other's players
  const db = new (require('pg').Client)({ connectionString: url.toString() });
  await db.connect();
  try {
    const names = async (schema) => (await db.query(`SELECT username FROM "${schema}".accounts ORDER BY username`)).rows.map((r) => r.username);
    assert.deepEqual(await names('public'), ['wx_adam']);
    assert.deepEqual(await names('women'), ['wx_sara']);
  } finally { await db.end(); }

  // the owner signs in on the main board and works on the women's world through it
  const owner = await signUp(main, 'wx_owner', 'male', OWNER);
  assert.equal(owner.status, 201, owner.error);
  const { worlds } = await call(main, '/api/admin/worlds', null, owner.token);
  assert.deepEqual(worlds.map((x) => [x.code, x.who, x.mine]), [['GULF-1', 'men', true], ['GULF-W1', 'women', false]]);
  const here = await call(main, '/api/admin/accounts', null, owner.token);
  assert.ok(here.accounts.some((a) => a.username === 'wx_adam') && !here.accounts.some((a) => a.username === 'wx_sara'));
  const there = await call(main, '/api/admin-world/GULF-W1/accounts', null, owner.token);
  assert.equal(there.status, 200, there.error);
  assert.deepEqual(there.accounts.map((a) => a.username), ['wx_sara']);
  const id = there.accounts[0].id;
  const muted = await call(main, '/api/admin-world/GULF-W1/mute', { id, minutes: 5 }, owner.token);
  assert.equal(muted.status, 200, muted.error);
  const card = await call(main, `/api/admin-world/GULF-W1/player?id=${id}`, null, owner.token);
  assert.equal(card.player.username, 'wx_sara');
  assert.ok(card.player.muted?.until > Date.now(), 'muted in her world');

  // who is an admin stays each board's own; players and strangers get nothing
  assert.equal((await call(main, '/api/admin-world/GULF-W1/staff', null, owner.token)).status, 400);
  assert.equal((await call(main, '/api/admin-world/GULF-W1/accounts', null, sara.token)).status, 403);
  const adam = await call(main, '/api/signin', { login: 'wx_adam', password: 'correct horse' });
  assert.equal((await call(main, '/api/admin-world/GULF-W1/accounts', null, adam.token)).status, 403, 'a player can\'t use it');
  // and the women's server never trusts a passed-on admin without the shared secret
  const fake = { 'x-server-secret': 'wrong', 'x-admin-from': JSON.stringify({ username: 'x', email: OWNER, email_verified: true, from: 'GULF-1' }) };
  assert.equal((await call(women, '/api/admin/accounts', null, null, fake)).status, 401);
});
