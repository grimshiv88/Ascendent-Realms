// The game's official servers (see public/js/data/servers.mjs): the list players choose from when
// they sign up, and the rule that an account stays on the server it joined.
//
// Each server is its own copy of the game with its own database (its own world). ONE of them keeps
// the list and the record of which email plays where: the main server. The others point at it:
//   SERVER_CODE       this server's code (needed on every server but the first)
//   SERVER_DIRECTORY  the main server's address, on every other server (empty on the main one)
//   SERVER_SECRET     the same long random text on all of them (they talk to each other with it)
// With none of these set there is one server, which is also the main one: how the game starts.
const crypto = require('node:crypto');
const db = require('./db');
const S = require('../public/js/data/servers.mjs');

const DIRECTORY = (process.env.SERVER_DIRECTORY || '').trim().replace(/\/+$/, '');
const SECRET = process.env.SERVER_SECRET || '';
const LIST_MS = 15000;   // the list and its numbers are read again this often
const ASK_MS = 3000;     // another server gets this long to answer

const emailHash = (email) => crypto.createHash('sha256').update(String(email).trim().toLowerCase()).digest('hex');
const rightSecret = (given) => {
  if (!SECRET || typeof given !== 'string') return false;
  const a = Buffer.from(given), b = Buffer.from(SECRET);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
async function ask(base, path, body) {
  const res = await fetch(base + path, {
    method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(ASK_MS),
    headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify({ ...body, secret: SECRET }),
  });
  return res.json();
}

// ---------- this server ----------
// How many are playing here right now: the live world's count when it runs (index.js sets it)
let onlineNow = () => require('./presence').onlineCount();
const setOnline = (fn) => { onlineNow = fn; };

// The servers kept in this database. The first time, the first server is made (with SERVER_CODE as
// its code when set) and every account from before servers existed is put on it.
let kept = null, keptAt = 0;
async function local(fresh = false) {
  if (kept && !fresh && Date.now() - keptAt < LIST_MS) return kept;
  let rows = await db.all('SELECT data FROM game_servers');
  if (!rows.length && !DIRECTORY) {
    const first = { ...S.FIRST_SERVER, code: S.cleanCode(process.env.SERVER_CODE) || S.FIRST_SERVER.code };
    await db.run('INSERT INTO game_servers (code, data) VALUES (?, ?) ON CONFLICT (code) DO NOTHING', first.code, JSON.stringify(first));
    rows = await db.all('SELECT data FROM game_servers');
  }
  kept = rows.map((r) => JSON.parse(r.data)).sort((a, b) => a.sort - b.sort || a.code.localeCompare(b.code));
  keptAt = Date.now();
  return kept;
}
// This server's own code
let myCode = null;
async function mine() {
  if (myCode) return myCode;
  let code = S.cleanCode(process.env.SERVER_CODE);
  if (!code && !DIRECTORY) {
    // the main server remembers its own code in its database (the first server made, when none is kept yet)
    const first = (await local())[0]?.code;
    await db.run("INSERT INTO world_state (key, data) VALUES ('server_code', ?) ON CONFLICT (key) DO NOTHING", JSON.stringify(first));
    code = JSON.parse((await db.get("SELECT data FROM world_state WHERE key = 'server_code'")).data);
  }
  if (!code) throw new Error('Set SERVER_CODE: this server\'s code in the main server\'s list.');
  // accounts from before servers existed belong to this one, and their emails take their place on it
  if (!DIRECTORY) {
    await db.run(`INSERT INTO server_claims (email_hash, code, at)
      SELECT encode(sha256(convert_to(lower(btrim(email)), 'UTF8')), 'hex'), ?, ? FROM accounts
      WHERE server_code IS NULL AND email NOT LIKE '%@no-email.local' ON CONFLICT (email_hash) DO NOTHING`, code, Date.now());
  }
  await db.run('UPDATE accounts SET server_code = ? WHERE server_code IS NULL', code);
  return (myCode = code);
}
// What this server says about itself (in /api/health): the main server reads it for the list
let numbersAt = 0, numbersMemo = null;
async function numbers() {
  if (numbersMemo && Date.now() - numbersAt < LIST_MS) return numbersMemo;
  const [code, players, row] = await Promise.all([mine(), onlineNow(), db.get('SELECT COUNT(*)::int AS n FROM accounts')]);
  numbersAt = Date.now();
  return (numbersMemo = { code, players, accounts: row?.n || 0 });
}

// ---------- the list ----------
// Every server with how full it is: [{ code, name, continent, region, url, capacity, accountsMax,
// status, sort, online, accounts, down }], and which one this is
let listMemo = null, listAt = 0, listing = null;
const seen = new Map(); // code -> the last numbers another server gave
async function build() {
  const me = await mine();
  if (DIRECTORY) {
    // (the main server may not know its own address: it is where this server found it)
    try { const r = await ask(DIRECTORY, '/api/servers'); if (Array.isArray(r.servers)) return r.servers.map((s) => (s.url || s.status === 'soon' ? s : { ...s, url: DIRECTORY })); } catch { /* the main server is away: the last list stands */ }
    return listMemo || [];
  }
  return Promise.all((await local()).map(async (s) => {
    if (s.code === me) { const n = await numbers(); return { ...s, online: n.players, accounts: n.accounts }; }
    if (!s.url || s.status === 'soon') return { ...s, online: 0, accounts: 0 };
    try {
      const h = await ask(s.url, '/api/health');
      if (h.serverCode === s.code) seen.set(s.code, { online: Number(h.players) || 0, accounts: Number(h.accounts) || 0 });
      return { ...s, online: 0, accounts: 0, ...seen.get(s.code) };
    } catch { return { ...s, online: 0, accounts: 0, ...seen.get(s.code), down: true }; }
  }));
}
async function list() {
  if (listMemo && Date.now() - listAt < LIST_MS) return listMemo;
  // (many players ask at once: one reading serves them all)
  listing ||= build().then((l) => { listMemo = l; listAt = Date.now(); return l; }).finally(() => { listing = null; });
  return listing;
}
const forGame = async () => ({ servers: await list(), mine: await mine() });
const find = async (code) => (await list()).find((s) => s.code === code) || null;

// ---------- which email plays where (kept by the main server) ----------
// Take `code` for this email. { ok } or { taken: the code it already plays on }
async function claimHere(hash, code) {
  await db.run('INSERT INTO server_claims (email_hash, code, at) VALUES (?, ?, ?) ON CONFLICT (email_hash) DO NOTHING', hash, code, Date.now());
  const row = await db.get('SELECT code FROM server_claims WHERE email_hash = ?', hash);
  return row.code === code ? { ok: true } : { taken: row.code };
}
const claim = (email, code) => (DIRECTORY ? ask(DIRECTORY, '/api/servers/claim', { hash: emailHash(email), code }) : claimHere(emailHash(email), code));
// (the account was removed, or its sign-up did not go through)
const releaseHere = (hash, code) => db.run('DELETE FROM server_claims WHERE email_hash = ? AND code = ?', hash, code).then(() => ({ ok: true }));
const release = async (email) => {
  const code = await mine();
  return (DIRECTORY ? ask(DIRECTORY, '/api/servers/release', { hash: emailHash(email), code }) : releaseHere(emailHash(email), code)).catch((e) => { console.error('server release:', e.message); });
};
const whereHere = async (hash) => ({ code: (await db.get('SELECT code FROM server_claims WHERE email_hash = ?', hash))?.code || null });
// The other server this email plays on (someone signing in at the wrong one), or null
async function elsewhere(email) {
  try {
    const { code } = await (DIRECTORY ? ask(DIRECTORY, '/api/servers/where', { hash: emailHash(email) }) : whereHere(emailHash(email)));
    if (!code || code === await mine()) return null;
    return await find(code);
  } catch { return null; }
}
// The requests other servers make of the main one (each carries the shared secret)
async function fromServer(what, body = {}) {
  if (DIRECTORY || !rightSecret(body.secret)) return { error: 'Not allowed.' };
  const hash = String(body.hash || ''), code = S.cleanCode(body.code);
  if (!/^[0-9a-f]{64}$/.test(hash)) return { error: 'Not allowed.' };
  if (what === 'where') return whereHere(hash);
  if (!(await local()).some((s) => s.code === code)) return { error: 'No such server.' };
  return what === 'claim' ? claimHere(hash, code) : releaseHere(hash, code);
}

// ---------- signing up ----------
// The server a new player asked for: its code, 'any' (with the continent their device seems to be
// in), or nothing for this one. { server } when it is this one and has room; else { error } (and `goTo`, its address, when
// the account has to be made on another server).
async function choose(wanted, continent) {
  const all = await list(), me = await mine();
  const code = wanted === 'any' ? '' : S.cleanCode(wanted) || me;
  const server = code ? all.find((s) => s.code === code) : S.pickAny(all, continent);
  if (!server) return { error: code ? 'No server has that code. Check it and try again.' : 'No server is taking new players right now. Please try again later.' };
  const state = S.fill(server);
  if (!state.joinable) return { error: `${server.name} is ${state.id === 'full' ? 'full' : state.id === 'soon' ? 'not open yet' : 'not taking new players'}. Please choose another server.` };
  if (server.code !== me) return { error: `${server.name} is at another address. Opening it for you...`, goTo: server.url || null, server: server.code };
  return { server };
}
// The email takes its place on this server (sign-up, or an account changing its email).
// { ok } or { error } when it already plays on another server.
async function take(email) {
  const me = await mine();
  let r;
  try { r = await claim(email, me); } catch { return { error: 'The servers could not be reached just now. Please try again in a minute.' }; }
  if (r.ok) return { ok: true };
  if (r.taken) { const s = await find(r.taken); return { error: `This email already plays on ${s ? `${s.name} (${s.code})` : 'another server'}. A player stays on one server.`, goTo: s?.url || null }; }
  return { error: r.error || 'The servers could not be reached just now. Please try again in a minute.' };
}

// ---------- the owner's Servers tab (Admin Board, on the main server) ----------
const notMain = () => (DIRECTORY ? { error: `Servers are added and changed on the main server's Admin Board: ${DIRECTORY}/admin.html` } : null);
async function adminList() {
  return { servers: await list(), mine: await mine(), main: !DIRECTORY, mainAt: DIRECTORY || null, secret: !!SECRET, continents: S.CONTINENTS, statuses: S.STATUSES };
}
async function adminSave(body, me) {
  if (notMain()) return notMain();
  const s = S.cleanServer(body);
  if (s.error) return s;
  const now = await local(true);
  const old = now.find((x) => x.code === s.code);
  if (!old && body.editing) return { error: 'A server\'s code can\'t be changed once players may have joined it.' };
  if (old && !body.editing) return { error: `There is already a server with the code ${s.code}.` };
  if (s.code !== await mine() && !s.url && s.status !== 'soon') return { error: 'Give the server\'s address (or mark it "soon" until it is running).' };
  await db.run('INSERT INTO game_servers (code, data) VALUES (?, ?) ON CONFLICT (code) DO UPDATE SET data = excluded.data', s.code, JSON.stringify(s));
  kept = listMemo = null;
  await require('./admin').log(me, old ? 'change server' : 'add server', s.code, `${S.serverLine(s)}; ${s.status}; ${s.capacity} at once, ${s.accountsMax} accounts${s.url ? `; ${s.url}` : ''}`);
  return { ok: true, ...(await adminList()) };
}
async function adminRemove(body, me) {
  if (notMain()) return notMain();
  const code = S.cleanCode(body.code);
  if (code === await mine()) return { error: 'This is the server you are on: it can\'t be removed.' };
  if (await db.get('SELECT 1 FROM server_claims WHERE code = ?', code)) return { error: 'Players have joined this server, so it can\'t be removed. Mark it "closed" to stop new players joining.' };
  const r = await db.run('DELETE FROM game_servers WHERE code = ?', code);
  if (!r.changes) return { error: 'No such server.' };
  kept = listMemo = null;
  await require('./admin').log(me, 'remove server', code);
  return { ok: true, ...(await adminList()) };
}

module.exports = { setOnline, mine, numbers, list, forGame, find, choose, take, release, elsewhere, fromServer, adminList, adminSave, adminRemove };
