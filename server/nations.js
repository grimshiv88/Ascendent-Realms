// The governments of the nations (rules in public/js/data/nations.mjs). They live on the nation
// records inside the groups state; each act locks that row, so two ministers can't spend the same
// coins from the vault.
const db = require('./db');
const N = require('../public/js/data/nations.mjs');
const { emptyGroups } = require('../public/js/data/groups.mjs');
const { pieceKey } = require('../public/js/data/building.mjs');
const { plotOf } = require('../public/js/data/world-layout.mjs');
const characters = require('./characters');
const { socialClass } = require('../public/js/data/standing.mjs');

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

// is this player of the Noble class (from the houses they keep: data/standing.mjs)?
async function noble(me, c) {
  if (!c) return false;
  const homes = (await db.all('SELECT house, paid_until, kept_since FROM city_homes WHERE account_id = ?', me)).map((h) => ({ house: h.house, paidUntil: Number(h.paid_until), keptSince: Number(h.kept_since) }));
  return socialClass(c, homes).tier === 'noble';
}

// The view of the nations, with the name on the land of each nation at war (a plot carries its
// owner's character name, which can differ from the Emperor's username), for the war-zone sign
async function seen(name, race, isNoble) {
  const v = N.view(await read(), name, Date.now(), race, isNoble);
  v.lords = {};
  for (const id of new Set(v.wars.flatMap((w) => w.sides.flat()))) {
    const emperor = v.nations.find((n) => n.id === id)?.emperor;
    const row = emperor && await db.get('SELECT l.owner FROM lands l JOIN accounts a ON a.id = l.account_id WHERE lower(a.username) = lower(?) LIMIT 1', emperor);
    if (row) v.lords[id] = row.owner;
  }
  return v;
}

async function list(me) {
  const name = await username(me);
  if (!name) return { error: 'Please sign in again.' };
  const c = await characters.load(me);
  return { ok: true, ...(await seen(name, c?.race || null, await noble(me, c))) };
}

// body: { op, nation, ... } (see data/nations.mjs)
async function act(me, body = {}) {
  const name = await username(me);
  const c = name && await characters.load(me);
  if (!c) return { error: 'No character yet.' };
  const target = N.nationById(await read(), body.nation);
  if (!target) return { error: 'There is no such nation.' };
  const keys = await builtBy(target.emperor);
  const isNoble = await noble(me, c);
  const r = await change((s) => N.act(s, name, body, { now: Date.now(), coins: c.coins, at: c.location, keys, race: c.race, noble: isNoble }));
  if (r.error) return r;
  if (r.delta) { c.coins += r.delta; await characters.store(me, c); }
  return { ok: true, text: r.text, coins: c.coins, ...(await seen(name, c.race, isNoble)) };
}

// The nation (one with a government) whose land this spot ({ x, z } out in the world) is, as its id
async function nationAt(x, z) {
  const { ix, iz } = plotOf(x, z);
  const owner = await db.get('SELECT a.username FROM lands l JOIN accounts a ON a.id = l.account_id WHERE l.ix = ? AND l.iz = ?', ix, iz);
  return (owner && N.nationOfEmperor(await read(), owner.username)?.id) || null;
}
// The nation on whose land this player stands out in the world
async function soilOf(accountId) {
  const at = await db.get("SELECT x, z FROM presence WHERE account_id = ? AND place = 'out'", accountId);
  return at ? nationAt(at.x, at.z) : null;
}
// One player slew another out in the wild at (x, z): a point in a war, if they are on opposite
// sides of one fought there. Returns the line to tell the slayer, or null.
async function warKill(killer, victim, x, z) {
  const soil = await nationAt(x, z);
  if (!soil) return null;
  return (await change((s) => N.warKill(s, killer, victim, soil)))?.text || null;
}
// A finished trade on nation `soil`'s land: the nation takes its tax from the coins each side
// receives. `coins`: { username: coins they receive }. Returns { username in small letters: cut }.
async function duty(soil, coins) {
  if (!Object.values(coins).some((v) => v > 0)) return {};
  return change((s) => { const n = N.nationById(s, soil); return n ? N.takeDuty(s, n, coins) : {}; });
}
const dutyView = async (soil, name) => N.dutyView(await read(), soil, name);

module.exports = { list, act, soilOf, duty, dutyView, warKill };
