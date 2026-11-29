// World bosses (rules in public/js/data/worldbosses.mjs): the one true boss of each lair, kept as one
// JSON value in world_state ('worldbosses'). Every change happens inside a transaction that locks
// that row, so blows from 30 players at once all count and only one of them is the last.
// Who is near a lair comes from the presence table (every game reports where it is, on Vercel and on
// the game's own server alike).
const db = require('./db');
const W = require('../public/js/data/worldbosses.mjs');
const P = require('../public/js/data/presence.mjs');

const KEY = 'worldbosses';
let onNews = () => {};           // (view, what): told to every player at once (the live connection)
const setNews = (fn) => { onNews = fn || (() => {}); };

// the players (with a character) standing within r metres of a lair
async function near(L, r, now, t = db) {
  const rows = await t.all(`SELECT p.account_id, p.x, p.z, c.data::jsonb ->> 'name' AS name, c.data::jsonb ->> 'level' AS level
    FROM presence p JOIN characters c ON c.account_id = p.account_id
    WHERE p.at > ? AND p.place = 'out' AND p.x BETWEEN ? AND ? AND p.z BETWEEN ? AND ?`, now - P.GONE_MS, L.x - r, L.x + r, L.z - r, L.z + r);
  return rows.filter((p) => Math.hypot(p.x - L.x, p.z - L.z) <= r).map((p) => ({ id: p.account_id, name: p.name || '?', level: Number(p.level) || 1 }));
}
const fighter = async (accountId, t = db) => {
  const r = await t.get("SELECT data::jsonb ->> 'name' AS name, data::jsonb ->> 'level' AS level FROM characters WHERE account_id = ?", accountId);
  return r && { id: accountId, name: r.name || '?', level: Number(r.level) || 1 };
};

// Change the bosses (locked): `fn(all, t)` changes them; what changed for everyone is told after
async function change(fn, now = Date.now()) {
  const news = [];
  const out = await db.tx(async (t) => {
    await t.run("INSERT INTO world_state (key, data) VALUES (?, '{}') ON CONFLICT (key) DO NOTHING", KEY);
    const row = await t.get('SELECT data FROM world_state WHERE key = ? FOR UPDATE', KEY);
    const all = filled(JSON.parse(row.data || '{}'), now);
    const r = await fn(all, t, news);
    await t.run('UPDATE world_state SET data = ? WHERE key = ?', JSON.stringify(all), KEY);
    return r;
  });
  for (const n of news) { try { onNews(n.view, n.what); } catch { /* the live connection is closing */ } }
  return out;
}

// Each boss moves on (rises again, wakes when enough fighters stand by it, breaks free in time).
// Looked at most every few seconds, whoever asks; the row is only locked and written when one is due.
let cache = null, cachedAt = 0;
const LOOK_MS = 3000;
const filled = (all, now) => {
  for (const id of Object.keys(W.WORLD_BOSSES)) all[id] ||= W.fresh(id, 1, now);
  for (const id of Object.keys(all)) if (!W.WORLD_BOSSES[id]) delete all[id];
  return all;
};
async function look(now = Date.now()) {
  if (cache && now - cachedAt < LOOK_MS) return cache;
  cachedAt = now;
  const row = await db.get('SELECT data FROM world_state WHERE key = ?', KEY);
  let all = filled(row ? JSON.parse(row.data) : {}, now);
  const waiting = {};
  let due = !row;
  for (const s of Object.values(all)) {
    if (s.state === 'sleeping') {
      const by = await near(W.lairOf(s.id), W.SEAL_R, now);
      waiting[s.id] = by.length;
      if (by.filter((p) => p.level >= W.WORLD_BOSSES[s.id].minLevel).length >= W.MIN_FIGHTERS) due = true;
    } else if (((s.state === 'slain' || s.state === 'fled') && now >= s.backAt) || (s.state === 'awake' && now >= W.endsAt(s))) due = true;
  }
  if (due) {
    all = await change(async (locked, t, news) => {
      for (const s of Object.values(locked)) {
        const by = s.state === 'sleeping' ? await near(W.lairOf(s.id), W.SEAL_R, now, t) : [];
        const what = W.advance(s, now, by);
        if (what) news.push({ view: W.view(s, now), what });
      }
      return locked;
    }, now);
  }
  cache = { all, waiting };
  return cache;
}

const viewAll = ({ all, waiting }, me, now = Date.now()) => Object.values(all).map((s) => ({ ...W.view(s, now, me), waiting: waiting[s.id] || 0 }));

// GET /api/worldbosses (and with each chat check, see social.js): every boss, as this player sees it
async function forGame(accountId, now = Date.now()) {
  return { worldBosses: viewAll(await look(now), accountId, now) };
}

// POST /api/worldbosses { id, dmg }: this player's blows since their last
async function strike(accountId, body = {}, now = Date.now()) {
  const id = String(body.id || '');
  if (!W.WORLD_BOSSES[id]) return { error: 'There is no such boss.' };
  const dmg = Number(body.dmg);
  if (!Number.isFinite(dmg) || dmg < 0) return { error: 'Bad blow.' };
  const who = await fighter(accountId);
  if (!who) return { error: 'Make a character first.' };
  const L = W.lairOf(id);
  const me = await db.get("SELECT x, z FROM presence WHERE account_id = ? AND at > ? AND place = 'out'", accountId, now - P.GONE_MS);
  if (!me || Math.hypot(me.x - L.x, me.z - L.z) > W.FIGHT_R) return { error: 'You are too far away to fight it.' };
  return change(async (all, t, news) => {
    const s = all[id];
    const was = s.state;
    W.advance(s, now);
    const r = W.hit(s, who, dmg, now);
    if (r.slain || (was === 'awake' && s.state !== 'awake')) news.push({ view: W.view(s, now), what: s.state });
    cache = null;
    return { ok: !r.error, ...r, boss: W.view(s, now, accountId) };
  }, now);
}

// POST /api/worldbosses/claim { id }: this player's share of a slain boss's reward (once)
async function claimReward(accountId, body = {}, now = Date.now()) {
  const id = String(body.id || '');
  if (!W.WORLD_BOSSES[id]) return { error: 'There is no such boss.' };
  return change(async (all) => {
    const r = W.claim(all[id], accountId);
    cache = null;
    return r ? { ok: true, reward: r } : { error: 'Nothing to take.' };
  }, now);
}

// The Admin Board (and the game's owner in the world): act 'wake' (break its seal now, with whoever is
// by it), 'back' (a slain or fled boss rises again now) or 'sleep' (end its fight, nobody gets anything)
async function admin(body = {}, me = null, now = Date.now()) {
  const id = String(body.id || '');
  if (!W.WORLD_BOSSES[id]) return { error: 'There is no such boss.' };
  const act = String(body.act || '');
  const r = await change(async (all, t, news) => {
    const s = all[id];
    if (act === 'wake') {
      if (s.state !== 'sleeping') return { error: 'It is not asleep under its seal.' };
      W.wake(s, await near(W.lairOf(id), W.SEAL_R, now, t), now, true);
      news.push({ view: W.view(s, now), what: 'woke' });
    } else if (act === 'back') {
      if (s.state !== 'slain' && s.state !== 'fled') return { error: 'It is already there.' };
      s.backAt = now;
      W.advance(s, now);
      news.push({ view: W.view(s, now), what: 'risen' });
    } else if (act === 'sleep') {
      if (s.state !== 'awake') return { error: 'It is not fighting.' };
      Object.assign(s, W.fresh(id, s.gen + 1, now, { ...s.owed }));
    } else return { error: 'Choose what to do.' };
    cache = null;
    return { ok: true };
  }, now);
  if (r.ok && me) await require('./admin').log(me, `world boss ${act}`, W.WORLD_BOSSES[id].name, '').catch(() => {});
  return r.ok ? { ...r, ...(await board(now)) } : r;
}
async function board(now = Date.now()) {
  return { worldBosses: viewAll(await look(now), null, now) };
}

module.exports = { forGame, strike, claimReward, admin, board, setNews, look };
