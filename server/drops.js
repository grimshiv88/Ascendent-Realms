// Things lying on the ground (rules in public/js/data/drops.mjs). Each drop is one row, so picking
// one up is a single DELETE: when two players (or a player and a hungry wolf) reach it at the same
// moment, only one of them gets it.
//
// As with trades, the server checks against each player's latest save that they really have what
// they drop (the game saves just before), and that they stand where they say.
const db = require('./db');
const D = require('../public/js/data/drops.mjs');
const P = require('../public/js/data/presence.mjs');
const T = require('../public/js/data/trade.mjs');
const characters = require('./characters');
const { bagSlotsOf } = require('../public/js/data/items.mjs');
// your last reported spot can be a few seconds old: you may have gone this far since (metres a second)
const MOVE_SLACK = 15;
const SPOT_MS = 30000; // (a spot older than this is not checked against)
let lastSweep = 0;

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);
const parse = (r) => ({ ...r, item: JSON.parse(r.item) });

// Are you within `r` metres of (x, z)? The game says where you stand now (`at`) and in which place;
// when your last reported spot is fresh, `at` must fit with it and how long ago that was.
// (Like the spot itself, this is what your game says: the server can't see you.)
async function near(accountId, place, x, z, r, at, now) {
  const ax = num(at?.x), az = num(at?.z);
  if (ax === null || az === null || P.placeKey(at?.place) !== place) return { error: 'You are not there.' };
  const me = await db.get('SELECT x, z, place, at FROM presence WHERE account_id = ? AND at > ?', accountId, now - SPOT_MS);
  if (me && (me.place !== place || Math.hypot(ax - me.x, az - me.z) > 3 + MOVE_SLACK * (now - me.at) / 1000)) return { error: 'You are not there.' };
  if (Math.hypot(ax - x, az - z) > r + 1) return { error: 'That is too far away.' };
  return { ok: true };
}

// The drops close to a spot (sent back with each presence report, see index.js)
async function around(place, x, z, now = Date.now()) {
  if (now - lastSweep > 5 * 60 * 1000) {
    lastSweep = now;
    db.run("DELETE FROM drops WHERE (state = 'ground' AND at < ?) OR (state = 'carried' AND at < ?)", now - D.LAST_MS, now - D.CARRY_MS).catch(() => {});
  }
  const rows = await db.all(`SELECT id, x, y, z, h, item, by_name AS by, at FROM drops
      WHERE state = 'ground' AND place = ? AND at > ? AND x BETWEEN ? AND ? AND z BETWEEN ? AND ?
      ORDER BY (x - ?) * (x - ?) + (z - ?) * (z - ?) LIMIT ?`,
  P.placeKey(place), now - D.LAST_MS, x - D.SEE_FAR, x + D.SEE_FAR, z - D.SEE_FAR, z + D.SEE_FAR, x, x, z, z, D.MAX_SEEN);
  return rows.map((r) => D.view(parse(r)));
}

async function ground(id, now) {
  const r = await db.get("SELECT * FROM drops WHERE id = ? AND state = 'ground' AND at > ?", id, now - D.LAST_MS);
  return r ? parse(r) : null;
}

// body: { action: 'drop'|'take'|'eat'|'grab'|'spill', ... }
// (each also has `at`: { x, z, place } where you stand now)
//   drop:  { item: { id, n, uid?, plus? ... }, x, y, z, h, place }  -> { drop }
//   take:  { id }                    -> { item }  (it is yours: put it in your bag)
//   eat:   { id }                    an animal or monster of yours ate it
//   grab:  { id }                    a monster of yours carried it off
//   spill: { id, x, y, z, place }    the monster that carried it died there: it falls to the ground again
async function act(acc, body = {}, now = Date.now()) {
  const id = Number.parseInt(body.id, 10);
  switch (body.action) {
    case 'drop': {
      let item = characters.cleanItem(body.item);
      if (!item) return { error: 'Drop what?' };
      const [x, y, z] = [num(body.x), num(body.y), num(body.z)];
      if (x === null || y === null || z === null) return { error: 'Drop it where?' };
      const place = P.placeKey(body.place);
      const n = await near(acc.id, place, x, z, D.THROW + 1, body.at, now);
      if (n.error) return n;
      const c = await characters.load(acc.id);
      const inv = c?.inventory || [];
      if (item.uid) {
        // (a piece of gear goes down just as your save has it: its +, coating and skills)
        const e = inv.find((x) => x.uid === item.uid && x.id === item.id);
        if (!e) return { error: 'You no longer have that.' };
        if (Object.values(c.equipped || {}).includes(item.uid)) return { error: 'Take it off before you drop it.' };
        item = characters.cleanItem({ ...e, n: 1 });
      } else if (inv.filter((e) => e.id === item.id && !e.uid).reduce((k, e) => k + e.n, 0) < item.n) return { error: 'You don\'t have that many.' };
      const mine = await db.get("SELECT COUNT(*)::int AS n FROM drops WHERE account_id = ? AND state = 'ground' AND at > ?", acc.id, now - D.LAST_MS);
      if ((mine?.n || 0) >= D.MAX_MINE) return { error: `You already have ${D.MAX_MINE} things lying on the ground. Pick some up first.` };
      const r = await db.run(`INSERT INTO drops (account_id, by_name, place, x, y, z, h, item, state, at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ground', ?) RETURNING id`,
      acc.id, acc.username, place, x, y, z, num(body.h) || 0, JSON.stringify(item), now);
      return { ok: true, drop: D.view({ id: r.rows[0].id, x, y, z, h: num(body.h) || 0, item, by: acc.username, at: now }) };
    }
    case 'take': {
      const d = await ground(id, now);
      if (!d) return { error: 'Someone got there first.', gone: true };
      const n = await near(acc.id, d.place, d.x, d.z, D.PICK_NEAR, body.at, now);
      if (n.error) return n;
      const c = await characters.load(acc.id);
      if (T.bagAfter(c, { items: [] }, { items: [d.item] }) > bagSlotsOf(c)) return { error: 'Your bag is full.' };
      const r = await db.run("DELETE FROM drops WHERE id = ? AND state = 'ground' RETURNING item", id);
      if (!r.rows.length) return { error: 'Someone got there first.', gone: true };
      return { ok: true, item: JSON.parse(r.rows[0].item) };
    }
    case 'eat':
    case 'grab': {
      // (your animals and monsters are near you: they live in your game)
      const d = await ground(id, now);
      if (!d) return { error: 'It is gone.', gone: true };
      const n = await near(acc.id, d.place, d.x, d.z, P.SEE_FAR, body.at, now);
      if (n.error) return n;
      if (body.action === 'eat' && !D.isFood(d.item.id)) return { error: 'That is not food.' };
      const r = body.action === 'eat'
        ? await db.run("DELETE FROM drops WHERE id = ? AND state = 'ground'", id)
        : await db.run("UPDATE drops SET state = 'carried', at = ? WHERE id = ? AND state = 'ground'", now, id);
      return r.changes ? { ok: true } : { error: 'It is gone.', gone: true };
    }
    case 'spill': {
      const [x, y, z] = [num(body.x), num(body.y), num(body.z)];
      if (x === null || y === null || z === null) return { error: 'Where?' };
      const place = P.placeKey(body.place);
      const n = await near(acc.id, place, x, z, P.SEE_FAR, body.at, now);
      if (n.error) return n;
      const r = await db.run(`UPDATE drops SET state = 'ground', place = ?, x = ?, y = ?, z = ?, at = ? WHERE id = ? AND state = 'carried' AND at > ?
          RETURNING id, x, y, z, h, item, by_name AS by, at`, place, x, y, z, now, id, now - D.CARRY_MS);
      return r.rows.length ? { ok: true, drop: D.view(parse(r.rows[0])) } : { error: 'It is gone.', gone: true };
    }
    default: return { error: 'Do what?' };
  }
}

module.exports = { around, act, near };
