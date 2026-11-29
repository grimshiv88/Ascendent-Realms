// Gates (see public/js/data/rifts.mjs): where and when they open is fixed by the clock, so the server
// keeps only who closed each one. A Gate that nobody closes in time breaks, and its monsters attack
// the nearest town: those breaks go out with the monster attacks on GET /api/social (a city's guards
// hold its walls, so its bridges stay down).
// Each closed Gate is its own row in world_state (key 'rift:<id>'), written with ON CONFLICT DO
// NOTHING, so two players who beat the boss at the same moment can't both be the one who closed it.
const db = require('./db');
const G = require('../public/js/data/rifts.mjs');
const R = require('../public/js/data/raids.mjs');

const KEEP_MS = 6 * 3600 * 1000; // closed Gates are forgotten this long after they would have broken
let lastPrune = 0;
let memo = null; // { at, out }: (every game asks every few seconds; one read serves them all for a moment)

// the Gates closed lately: { id: name of who closed it }
async function cleared(now = Date.now()) {
  if (memo && now - memo.at < 2000) return memo.out;
  const rows = await db.all("SELECT key, data FROM world_state WHERE key LIKE 'rift:%'");
  const out = {};
  const old = [];
  for (const r of rows) {
    const id = Number(r.key.slice(5));
    const g = G.riftById(id, now);
    if (!g || g.breaks < now - KEEP_MS) { old.push(r.key); continue; }
    try { out[id] = JSON.parse(r.data).by || '?'; } catch { out[id] = '?'; }
  }
  if (old.length && now - lastPrune > 600000) {
    lastPrune = now;
    for (const k of old) await db.run('DELETE FROM world_state WHERE key = ?', k).catch(() => {});
  }
  memo = { at: now, out };
  return out;
}

// POST /api/rift/clear { id }: the boss of a Gate's dungeon is beaten
async function clear(acc, body) {
  const now = Date.now();
  const g = G.riftById(body?.id, now);
  if (!g) return { error: 'There is no such Gate.' };
  if (g.breaks <= now) return { error: 'Too late: the Gate has already broken.' };
  const done = await cleared(now);
  if (done[g.id]) return { ok: true, first: false, by: done[g.id] };
  await db.run("INSERT INTO world_state (key, data) VALUES (?, ?) ON CONFLICT(key) DO NOTHING", `rift:${g.id}`, JSON.stringify({ by: acc.username, at: now }));
  memo = null;
  const row = await db.get('SELECT data FROM world_state WHERE key = ?', `rift:${g.id}`);
  const by = row ? JSON.parse(row.data).by : acc.username;
  return { ok: true, first: by === acc.username, by };
}

// what GET /api/social adds: who closed the Gates, and the dungeon breaks going on or talked about
async function forGame(now = Date.now()) {
  const done = await cleared(now);
  return { cleared: done, breaks: G.breakRaids(done, now, R.NEWS_MS) };
}

module.exports = { cleared, clear, forGame };
