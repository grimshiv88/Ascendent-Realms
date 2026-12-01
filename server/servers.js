// The game's official servers (see public/js/data/servers.mjs): the list players choose from when
// they sign up, the rule that an account stays on the server it joined, the gender kept with each
// email (men and women play on separate servers), and every username on every server.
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
async function ask(base, path, body, ms = ASK_MS) {
  const res = await fetch(base + path, {
    method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(ms),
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
  if (!DIRECTORY && !worldsListed) { worldsListed = true; if (await listWorlds(rows)) rows = await db.all('SELECT data FROM game_servers'); }
  kept = rows.map((r) => JSON.parse(r.data)).sort((a, b) => a.sort - b.sort || a.code.localeCompare(b.code));
  keptAt = Date.now();
  return kept;
}
// The women's world on the same machine (docker-compose.yml): PUBLIC_URL is this (main) server's own
// address and WOMEN_URL the women's world's; both are put in the list by themselves, so nothing has to
// be typed on the Servers tab. True when the list changed.
let worldsListed = false;
async function listWorlds(rows) {
  const have = rows.map((r) => JSON.parse(r.data));
  let changed = false;
  const own = S.cleanCode(process.env.SERVER_CODE) || have[0]?.code;
  const pub = String(process.env.PUBLIC_URL || '').trim();
  const me = have.find((x) => x.code === own);
  if (me && pub && !me.url) {
    const s = S.cleanServer({ ...me, url: pub });
    if (!s.error) { await db.run('UPDATE game_servers SET data = ? WHERE code = ?', JSON.stringify(s), s.code); changed = true; }
  }
  const women = String(process.env.WOMEN_URL || '').trim();
  const code = S.cleanCode(process.env.WOMEN_CODE) || 'GULF-W1';
  const was = have.find((x) => x.code === code);
  // (already listed: only its address follows WOMEN_URL; its name and the rest stay as the owner set them)
  if (women && was?.url !== women) {
    const s = S.cleanServer(was ? { ...was, url: women } : { code, name: process.env.WOMEN_NAME || 'Gulf Sisters 1', continent: me?.continent || 'asia', region: me?.region || 'Middle East',
      url: women, capacity: 1000, accountsMax: 20000, status: 'open', sort: 1, who: 'women' });
    if (!s.error) { await db.run('INSERT INTO game_servers (code, data) VALUES (?, ?) ON CONFLICT (code) DO UPDATE SET data = EXCLUDED.data', s.code, JSON.stringify(s)); changed = true; }
    else console.error('WOMEN_URL:', s.error);
  }
  return changed;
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
    // and their usernames and genders join the list of every player on every server
    await db.run(`INSERT INTO player_names (name_lower, username, email_hash, code)
      SELECT lower(username), username, encode(sha256(convert_to(lower(btrim(email)), 'UTF8')), 'hex'), ? FROM accounts
      WHERE email NOT LIKE '%@no-email.local' ON CONFLICT (name_lower) DO NOTHING`, code);
    await db.run(`INSERT INTO email_genders (email_hash, gender, at)
      SELECT encode(sha256(convert_to(lower(btrim(email)), 'UTF8')), 'hex'), gender, ? FROM accounts
      WHERE gender IS NOT NULL AND email NOT LIKE '%@no-email.local' ON CONFLICT (email_hash) DO NOTHING`, Date.now());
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
// The list players get: private Realms are left out (they are joined only by their code), unless the
// player typed that Realm's code
const forGame = async (code = '') => {
  const want = S.cleanCode(code);
  return { servers: (await list()).filter((s) => !s.private || (want && s.code === want)), mine: await mine() };
};
const find = async (code) => (await list()).find((s) => s.code === code) || null;

// ---------- which email plays where, its gender and its names (kept by the main server) ----------
const lowerName = (name) => String(name || '').trim().toLowerCase();
const okName = (name) => /^[A-Za-z0-9_]{3,16}$/.test(String(name || ''));
// Take `code` for this email, with its gender and username (each may be missing for an account from
// before they were asked). { ok }, { taken: the code it already plays on }, { nameTaken } or { error }
// `was`: the hash of the account's old email when it changes email (its gender, warnings and name go along)
async function claimHere(hash, code, gender = null, name = null, was = null) {
  if (was && was !== hash) await db.run('INSERT INTO email_genders (email_hash, gender, strikes, at) SELECT ?, gender, strikes, ? FROM email_genders WHERE email_hash = ? ON CONFLICT (email_hash) DO NOTHING', hash, Date.now(), was);
  const g = S.isGender(gender) && await db.get('SELECT gender FROM email_genders WHERE email_hash = ?', hash);
  if (g && g.gender !== gender) return { error: 'This email was signed up with the other gender before. A player\'s gender can\'t be changed.' };
  const lower = okName(name) ? lowerName(name) : null;
  const owner = lower && await db.get('SELECT email_hash FROM player_names WHERE name_lower = ?', lower);
  if (owner && owner.email_hash !== hash && owner.email_hash !== was) return { nameTaken: true };
  await db.run('INSERT INTO server_claims (email_hash, code, at) VALUES (?, ?, ?) ON CONFLICT (email_hash) DO NOTHING', hash, code, Date.now());
  const row = await db.get('SELECT code FROM server_claims WHERE email_hash = ?', hash);
  if (row.code !== code) return { taken: row.code };
  if (S.isGender(gender)) await db.run('INSERT INTO email_genders (email_hash, gender, at) VALUES (?, ?, ?) ON CONFLICT (email_hash) DO NOTHING', hash, gender, Date.now());
  if (lower) {
    // (two players asking for one name at the same moment: the first keeps it)
    await db.run(`INSERT INTO player_names (name_lower, username, email_hash, code) VALUES (?, ?, ?, ?) ON CONFLICT (name_lower)
      DO UPDATE SET code = excluded.code, email_hash = excluded.email_hash WHERE player_names.email_hash IN (excluded.email_hash, ?)`, lower, name, hash, code, was || hash);
    if ((await db.get('SELECT email_hash FROM player_names WHERE name_lower = ?', lower)).email_hash !== hash) { await releaseHere(hash, code); return { nameTaken: true }; }
  }
  return { ok: true };
}
// (the account was removed, or its sign-up did not go through). The gender is forgotten with it,
// unless it was found pretending once: that stays, so a new account can't wipe the warning.
async function releaseHere(hash, code) {
  await db.run('DELETE FROM server_claims WHERE email_hash = ? AND code = ?', hash, code);
  await db.run('DELETE FROM player_names WHERE email_hash = ? AND code = ?', hash, code);
  await db.run('DELETE FROM email_genders WHERE email_hash = ? AND strikes = 0 AND NOT EXISTS (SELECT 1 FROM server_claims WHERE email_hash = ?)', hash, hash);
  return { ok: true };
}
const whereHere = async (hash) => ({ code: (await db.get('SELECT code FROM server_claims WHERE email_hash = ?', hash))?.code || null });
// A player by username, on whichever server: { username, code, gender } ({} when nobody has the name)
async function whoisHere(name) {
  const r = await db.get('SELECT p.username, p.code, g.gender FROM player_names p LEFT JOIN email_genders g ON g.email_hash = p.email_hash WHERE p.name_lower = ?', lowerName(name));
  return r ? { username: r.username, code: r.code, gender: r.gender || null } : {};
}
// An account from before genders were asked gives its gender once: { gender: the one kept }
async function genderHere(hash, gender) {
  await db.run('INSERT INTO email_genders (email_hash, gender, at) VALUES (?, ?, ?) ON CONFLICT (email_hash) DO NOTHING', hash, gender, Date.now());
  const r = await db.get('SELECT gender, strikes FROM email_genders WHERE email_hash = ?', hash);
  return { gender: r.gender, strikes: r.strikes };
}
// What is kept about an email: { gender, strikes } (nulls when nothing)
async function recordHere(hash) {
  const r = await db.get('SELECT gender, strikes FROM email_genders WHERE email_hash = ?', hash);
  return { gender: r?.gender || null, strikes: r?.strikes || 0 };
}
// The account went to another server (to the right one for its gender): its place, gender and name follow
// it, with a strike when an admin found it pretending. A ban (`ban`) only counts the strike.
async function movedHere(hash, { code, gender, strike, name, ban }) {
  if (!ban) {
    if (!S.isGender(gender) || !(await local()).some((s) => s.code === code)) return { error: 'No such server.' };
    await db.run('INSERT INTO server_claims (email_hash, code, at) VALUES (?, ?, ?) ON CONFLICT (email_hash) DO UPDATE SET code = excluded.code, at = excluded.at', hash, code, Date.now());
    await db.run('INSERT INTO email_genders (email_hash, gender, at) VALUES (?, ?, ?) ON CONFLICT (email_hash) DO UPDATE SET gender = excluded.gender', hash, gender, Date.now());
    await db.run('DELETE FROM player_names WHERE email_hash = ?', hash);
    if (okName(name)) await db.run('INSERT INTO player_names (name_lower, username, email_hash, code) VALUES (?, ?, ?, ?) ON CONFLICT (name_lower) DO NOTHING', lowerName(name), name, hash, code);
  }
  if (strike) await db.run('UPDATE email_genders SET strikes = strikes + 1 WHERE email_hash = ?', hash);
  return recordHere(hash);
}

// Each of these asks the main server (this one, or the one at SERVER_DIRECTORY)
const viaMain = (what, body, here) => (DIRECTORY ? ask(DIRECTORY, `/api/servers/${what}`, body) : here());
const claim = (email, code, gender, name, was) => viaMain('claim', { hash: emailHash(email), code, gender, name, was: was ? emailHash(was) : null }, () => claimHere(emailHash(email), code, gender, name, was ? emailHash(was) : null));
const release = async (email) => {
  const code = await mine();
  return viaMain('release', { hash: emailHash(email), code }, () => releaseHere(emailHash(email), code)).catch((e) => { console.error('server release:', e.message); });
};
// The other server this email plays on (someone signing in at the wrong one), or null
async function elsewhere(email) {
  try {
    const { code } = await viaMain('where', { hash: emailHash(email) }, () => whereHere(emailHash(email)));
    if (!code || code === await mine()) return null;
    return await find(code);
  } catch { return null; }
}
// A player of another server, by username: { username, code, gender, server } or null (nobody, or
// the servers can't be reached)
async function whois(name) {
  if (!okName(name)) return null;
  try {
    const r = await viaMain('whois', { name: lowerName(name) }, () => whoisHere(name));
    return r?.code ? { ...r, server: await find(r.code) } : null;
  } catch { return null; }
}
const setGender = (email, gender) => viaMain('gender', { hash: emailHash(email), gender }, () => genderHere(emailHash(email), gender));
const recordOf = (email) => viaMain('record', { hash: emailHash(email) }, () => recordHere(emailHash(email)));
const moved = (email, what) => viaMain('moved', { hash: emailHash(email), ...what }, () => movedHere(emailHash(email), what));

// The requests other servers make of the main one (each carries the shared secret)
async function fromServer(what, body = {}) {
  if (DIRECTORY || !rightSecret(body.secret)) return { error: 'Not allowed.' };
  if (what === 'whois') return whoisHere(body.name);
  const hash = String(body.hash || ''), code = S.cleanCode(body.code);
  if (!/^[0-9a-f]{64}$/.test(hash)) return { error: 'Not allowed.' };
  if (what === 'where') return whereHere(hash);
  if (what === 'record') return recordHere(hash);
  if (what === 'gender') return S.isGender(body.gender) ? genderHere(hash, body.gender) : { error: 'No gender.' };
  if (what === 'moved') return movedHere(hash, { code, gender: body.gender, strike: body.strike === true, name: body.name, ban: body.ban === true });
  if (!(await local()).some((s) => s.code === code)) return { error: 'No such server.' };
  const was = /^[0-9a-f]{64}$/.test(String(body.was || '')) ? body.was : null;
  return what === 'claim' ? claimHere(hash, code, S.isGender(body.gender) ? body.gender : null, body.name, was) : releaseHere(hash, code);
}
const MAIN_ASKS = ['claim', 'release', 'where', 'whois', 'gender', 'record', 'moved'];

// ---------- one server asking another (any of them, with the shared secret) ----------
// `code`'s server is asked `what` (an account arriving, a friend's message): its answer, or a throw
async function peer(code, what, body) {
  const s = await find(code);
  if (!s?.url) throw new Error('That server can\'t be reached.');
  return ask(s.url, `/api/servers/peer/${what}`, body, 8000);
}
// What another server asks of this one
const PEER = { arrive: (b) => require('./genders').arrive(b), social: (b) => require('./social').fromFar(b) };
async function fromPeer(what, body = {}) {
  if (!rightSecret(body.secret) || !PEER[what]) return { error: 'Not allowed.' };
  return PEER[what](body);
}

// ---------- signing up ----------
// The server a new player asked for: its code, 'any' (with the continent their device seems to be
// in), or nothing for this one. { server } when it is this one and has room; else { error } (and `goTo`, its address, when
// the account has to be made on another server).
async function choose(wanted, continent, gender) {
  if (!S.isGender(gender)) return { error: 'Please choose Male or Female. Men and women play on separate servers.' };
  const all = await list(), me = await mine();
  const code = wanted === 'any' ? '' : S.cleanCode(wanted) || me;
  const server = code ? all.find((s) => s.code === code) : S.pickAny(all, continent, gender);
  if (!server) return { error: code ? 'No server has that code. Check it and try again.' : `No ${S.whoFor(gender) === 'women' ? "women's" : "men's"} server is taking new players right now. Please try again later.` };
  const blocked = S.genderBlock(server, gender);
  if (blocked) return { error: blocked };
  const state = S.fill(server);
  if (!state.joinable) return { error: `${server.name} is ${state.id === 'full' ? 'full' : state.id === 'soon' ? 'not open yet' : 'not taking new players'}. Please choose another server.` };
  if (server.code !== me) return { error: `${server.name} is at another address. Opening it for you...`, goTo: server.url || null, server: server.code };
  return { server };
}
// The email takes its place on this server (sign-up, or an account changing its email), with the
// player's gender and username. { ok } or { error } when it already plays on another server, was
// signed up with the other gender, or the name belongs to a player on another server.
// (`was`: the account's old email, when it changes email)
async function take(email, { gender = null, username = null, was = null } = {}) {
  const me = await mine();
  let r;
  try { r = await claim(email, me, gender, username, was); } catch { return { error: 'The servers could not be reached just now. Please try again in a minute.' }; }
  if (r.ok) return { ok: true };
  if (r.nameTaken) return { error: 'That username is taken by a player on another server. Please choose another.' };
  if (r.taken) { const s = await find(r.taken); return { error: `This email already plays on ${s ? `${s.name} (${s.code})` : 'another server'}. A player stays on one server.`, goTo: s?.url || null }; }
  return { error: r.error || 'The servers could not be reached just now. Please try again in a minute.' };
}

// ---------- the owner's Servers tab (Admin Board, on the main server) ----------
const notMain = () => (DIRECTORY ? { error: `Servers are added and changed on the main server's Admin Board: ${DIRECTORY}/admin.html` } : null);
async function adminList() {
  return { servers: await list(), mine: await mine(), main: !DIRECTORY, mainAt: DIRECTORY || null, secret: !!SECRET, continents: S.CONTINENTS, statuses: S.STATUSES, whos: S.WHO };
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

// ---------- one Admin Board for every world ----------
// The Admin Board on the main server can work on another server's world (the women's): the main server
// passes the request on with the shared secret and who the admin is, and that server answers as if the
// admin had signed in there (the same owner emails count on every server).
const ADMIN_FROM = 'x-admin-from';
// The admin a request was passed on for (a stand-in account row), or null
function adminFrom(req) {
  const raw = req.get(ADMIN_FROM);
  if (!raw || !rightSecret(req.get('x-server-secret'))) return null;
  try {
    const a = JSON.parse(raw);
    if (typeof a.username !== 'string' || typeof a.email !== 'string') return null;
    return { id: -1, username: `${a.username.slice(0, 16)} (${S.cleanCode(a.from)})`, email: a.email, email_verified: !!a.email_verified,
      admin_perms: typeof a.admin_perms === 'string' ? a.admin_perms : null, banned_until: 0, gender: null, terms_version: 0 };
  } catch { return null; }
}
// The worlds the board's switch offers: this one, and every other public server with an address
async function worlds() {
  const me = await mine();
  return (await list()).filter((s) => s.code === me || (s.url && !s.private))
    .map((s) => ({ code: s.code, name: s.name, who: S.whoOf(s), whoName: S.whoName(s), mine: s.code === me }));
}
// Pass an Admin Board request on to `code`'s server: { status, body }
async function adminPass(code, acc, { method, path, query, body }) {
  const s = await find(S.cleanCode(code));
  if (!s?.url || s.code === await mine()) return { status: 400, body: { error: 'That world can\'t be reached from here.' } };
  if (!SECRET) return { status: 400, body: { error: 'Set SERVER_SECRET (the same on every server) to run the other worlds from this board.' } };
  try {
    const res = await fetch(`${s.url}/api/admin/${path}${query || ''}`, {
      method, signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', 'x-server-secret': SECRET,
        [ADMIN_FROM]: JSON.stringify({ username: acc.username, email: acc.email, email_verified: !!acc.email_verified, admin_perms: acc.admin_perms || null, from: await mine() }) },
      body: method === 'POST' ? JSON.stringify(body || {}) : undefined,
    });
    return { status: res.status, body: await res.json().catch(() => ({ error: 'That world answered strangely.' })) };
  } catch { return { status: 502, body: { error: `${s.name} can't be reached just now.` } }; }
}

// This server's own entry in the list (who it is for)
const here = async () => (await find(await mine())) || { ...S.FIRST_SERVER, code: await mine() };
// May this account play here? (its gender against who this server is for)
const fits = async (row) => S.fitsGender(await here(), row.gender);

module.exports = { adminFrom, adminPass, worlds, setOnline, mine, here, fits, numbers, list, forGame, find, choose, take, release, elsewhere, whois, setGender, recordOf, moved, peer, fromServer, fromPeer, MAIN_ASKS, adminList, adminSave, adminRemove };
