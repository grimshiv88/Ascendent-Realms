// The governments of the nations (rules in public/js/data/nations.mjs). They live on the nation
// records inside the groups state; each act locks that row, so two ministers can't spend the same
// coins from the vault.
const db = require('./db');
const N = require('../public/js/data/nations.mjs');
const { emptyGroups } = require('../public/js/data/groups.mjs');
const { pieceKey } = require('../public/js/data/building.mjs');
const { plotOf } = require('../public/js/data/world-layout.mjs');
const characters = require('./characters');

const username = async (id) => (await db.get('SELECT username FROM accounts WHERE id = ?', id))?.username;
const read = async (t = db) => { const r = await t.get("SELECT data FROM world_state WHERE key = 'groups'"); return r ? JSON.parse(r.data) : emptyGroups(); };
// change the groups state inside a transaction, with the row locked
async function change(fn) {
  return db.tx(async (t) => {
    await t.run("INSERT INTO world_state (key, data) VALUES ('groups', ?) ON CONFLICT (key) DO NOTHING", JSON.stringify(emptyGroups()));
    const s = JSON.parse((await t.get("SELECT data FROM world_state WHERE key = 'groups' FOR UPDATE")).data);
    const out = await fn(s);
    if (!out?.error) await t.run("UPDATE world_state SET data = ? WHERE key = 'groups'", JSON.stringify(s));
    return out;
  });
}
// everything a nation's Emperor has built, as piece keys (to see that the castle still stands)
async function builtBy(emperor) {
  const rows = await db.all('SELECT build FROM lands WHERE build IS NOT NULL AND account_id = (SELECT id FROM accounts WHERE lower(username) = lower(?))', emperor);
  return new Set(rows.flatMap((r) => JSON.parse(r.build)).map(pieceKey));
}

async function list(me) {
  const name = await username(me);
  if (!name) return { error: 'Please sign in again.' };
  const c = await characters.load(me);
  return { ok: true, ...N.view(await read(), name, Date.now(), c?.race || null) };
}

// body: { op, nation, ... } (see data/nations.mjs)
async function act(me, body = {}) {
  const name = await username(me);
  const c = name && await characters.load(me);
  if (!c) return { error: 'No character yet.' };
  const target = N.nationById(await read(), body.nation);
  if (!target) return { error: 'There is no such nation.' };
  const keys = await builtBy(target.emperor);
  const r = await change((s) => N.act(s, name, body, { now: Date.now(), coins: c.coins, at: c.location, keys, race: c.race }));
  if (r.error) return r;
  if (r.delta) { c.coins += r.delta; await characters.store(me, c); }
  return { ok: true, text: r.text, coins: c.coins, ...N.view(await read(), name, Date.now(), c.race) };
}

// The nation (one with a government) on whose land this player stands out in the world, as its id
async function soilOf(accountId) {
  const at = await db.get("SELECT x, z FROM presence WHERE account_id = ? AND place = 'out'", accountId);
  if (!at) return null;
  const { ix, iz } = plotOf(at.x, at.z);
  const owner = await db.get('SELECT a.username FROM lands l JOIN accounts a ON a.id = l.account_id WHERE l.ix = ? AND l.iz = ?', ix, iz);
  return (owner && N.nationOfEmperor(await read(), owner.username)?.id) || null;
}
// A finished trade on nation `soil`'s land: the nation takes its tax from the coins each side
// receives. `coins`: { username: coins they receive }. Returns { username in small letters: cut }.
async function duty(soil, coins) {
  if (!Object.values(coins).some((v) => v > 0)) return {};
  return change((s) => { const n = N.nationById(s, soil); return n ? N.takeDuty(s, n, coins) : {}; });
}
const dutyView = async (soil, name) => N.dutyView(await read(), soil, name);

module.exports = { list, act, soilOf, duty, dutyView };
