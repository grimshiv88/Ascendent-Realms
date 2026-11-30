// Gates (see public/js/data/rifts.mjs): where and when they open is fixed by the clock, so the server
// keeps only who closed each one. A Gate that nobody closes in time breaks, and its monsters attack
// the nearest town: those breaks go out with the monster attacks on GET /api/social (a city's guards
// hold its walls, so its bridges stay down).
// Each closed Gate is its own row in world_state (key 'rift:<id>'), written with ON CONFLICT DO
// NOTHING, so two players who beat the boss at the same moment can't both be the one who closed it.
// A Gate a guild has bought is a row 'riftbuy:<id>' the same way (two Guild Masters buying at once:
// the first row wins, and only its buyer pays).
const db = require('./db');
const G = require('../public/js/data/rifts.mjs');
const R = require('../public/js/data/raids.mjs');
const characters = require('./characters');
const { moneyWords } = require('../public/js/data/money.mjs');

const KEEP_MS = 6 * 3600 * 1000; // closed Gates are forgotten this long after they would have broken
let lastPrune = 0;
let memo = null; // { at, out }: (every game asks every few seconds; one read serves them all for a moment)

// the Gates closed lately, { id: name of who closed it }, and the ones guilds have bought,
// { id: { guild: its id, name } }
async function state(now = Date.now()) {
  if (memo && now - memo.at < 2000) return memo.out;
  const rows = await db.all("SELECT key, data FROM world_state WHERE key LIKE 'rift%'");
  const out = { cleared: {}, owners: {} };
  const old = [];
  for (const r of rows) {
    const [kind, rest] = r.key.split(':');
    if (kind !== 'rift' && kind !== 'riftbuy') continue;
    const id = Number(rest);
    const g = G.riftById(id, now);
    if (!g || g.breaks < now - KEEP_MS) { old.push(r.key); continue; }
    let d = {};
    try { d = JSON.parse(r.data); } catch {}
    if (kind === 'rift') out.cleared[id] = d.by || '?';
    else out.owners[id] = { guild: d.guild, name: d.name || '?' };
  }
  if (old.length && now - lastPrune > 600000) {
    lastPrune = now;
    for (const k of old) await db.run('DELETE FROM world_state WHERE key = ?', k).catch(() => {});
  }
  memo = { at: now, out };
  return out;
}

// POST /api/rift/clear { id }: the boss of a Gate's dungeon is beaten
const cleared = async (now) => (await state(now)).cleared;
const guildOf = async (name) => {
  const groups = require('./groups');
  const s = await groups.load();
  const g = require('../public/js/data/groups.mjs').guildOf(s, name);
  return g ? { id: g.id, name: g.name, mine: String(g.master).toLowerCase() === String(name).toLowerCase() } : null;
};

async function clear(acc, body) {
  const now = Date.now();
  const g = G.riftById(body?.id, now);
  if (!g) return { error: 'There is no such Gate.' };
  if (g.breaks <= now) return { error: 'Too late: the Gate has already broken.' };
  const { cleared: done, owners } = await state(now);
  if (owners[g.id] && !G.mayEnter(g, owners, (await guildOf(acc.username))?.id ?? null)) return { error: `That Gate belongs to the guild ${owners[g.id].name}.` };
  if (done[g.id]) return { ok: true, first: false, by: done[g.id] };
  await db.run("INSERT INTO world_state (key, data) VALUES (?, ?) ON CONFLICT(key) DO NOTHING", `rift:${g.id}`, JSON.stringify({ by: acc.username, at: now }));
  memo = null;
  const row = await db.get('SELECT data FROM world_state WHERE key = ?', `rift:${g.id}`);
  const by = row ? JSON.parse(row.data).by : acc.username;
  return { ok: true, first: by === acc.username, by };
}

// POST /api/rift/buy { id }: a Guild Master buys an open Gate for their guild (paid from their purse)
async function buy(acc, body) {
  const now = Date.now();
  const g = G.riftById(body?.id, now);
  const guild = await guildOf(acc.username);
  const { cleared: done, owners } = await state(now);
  const ok = G.canBuy(g, done, owners, guild, now);
  if (ok.error) return ok;
  const c = await characters.load(acc.id);
  if (!c) return { error: 'No character yet.' };
  if ((c.coins || 0) < ok.price) return { error: `You need ${moneyWords(ok.price)} to buy this Gate.`, need: ok.price };
  await db.run("INSERT INTO world_state (key, data) VALUES (?, ?) ON CONFLICT(key) DO NOTHING", `riftbuy:${g.id}`, JSON.stringify({ guild: guild.id, name: guild.name, by: acc.username, at: now }));
  memo = null;
  const row = await db.get('SELECT data FROM world_state WHERE key = ?', `riftbuy:${g.id}`);
  const d = row ? JSON.parse(row.data) : null;
  if (!d || d.by !== acc.username || d.at !== now) return { error: `The guild ${d?.name || 'another guild'} bought that Gate a moment before you.` };
  c.coins -= ok.price;
  await characters.store(acc.id, c);
  return { ok: true, coins: c.coins, owner: { guild: guild.id, name: guild.name } };
}

// what GET /api/social adds: who closed the Gates, which guilds bought which, and the dungeon breaks
// going on or talked about
async function forGame(now = Date.now()) {
  const { cleared: done, owners } = await state(now);
  return { cleared: done, owners, breaks: G.breakRaids(done, now, R.NEWS_MS) };
}

module.exports = { cleared, clear, buy, forGame };
