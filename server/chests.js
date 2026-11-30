// Storage chests (rules in data/chests.mjs): set down on your own land, opened only by their owner.
// The chest stands on the land as a piece carrying its number (`c`); what it holds is kept here.
// The game moves things in and out of the bag, as with a display stand.
const db = require('./db');
const characters = require('./characters');
const land = require('./land');
const B = require('../public/js/data/building.mjs');
const C = require('../public/js/data/chests.mjs');

// a chest is "left behind" once its piece is gone from your land (a lease ran out); a brand-new row
// is never counted, as its piece is written a moment after it
const SETTLE_MS = 60000;

async function myPlots(accountId) {
  return (await land.all()).filter((p) => p.accountId === accountId);
}
const savePlot = (t, plot, accountId) => t.run('UPDATE lands SET build = ? WHERE ix = ? AND iz = ? AND account_id = ?', JSON.stringify(plot.pieces), plot.ix, plot.iz, accountId);
const num = (v) => (Number.isInteger(v) && v > 0 ? v : null);

// your chest number `c`, if it stands on your land: { piece, row }
async function standing(accountId, c, t = db, lock = false) {
  if (!num(c)) return null;
  const piece = B.chestsOn(await myPlots(accountId)).find((q) => q.c === c);
  if (!piece) return null;
  const row = await t.get(`SELECT id, kind, items FROM chests WHERE id = ? AND account_id = ?${lock ? ' FOR UPDATE' : ''}`, c, accountId);
  return row ? { piece, row, items: JSON.parse(row.items) } : null;
}
// your chests whose land is gone, and what they hold
async function leftBehind(accountId, t = db, lock = false, now = Date.now()) {
  const on = new Set(B.chestsOn(await myPlots(accountId)).map((q) => q.c));
  return (await t.all(`SELECT id, items FROM chests WHERE account_id = ? AND at < ?${lock ? ' FOR UPDATE' : ''}`, accountId, now - SETTLE_MS))
    .filter((r) => !on.has(r.id)).map((r) => ({ id: r.id, items: JSON.parse(r.items) }));
}
const view = async (accountId, s) => ({
  ok: true,
  chest: { c: s.row.id, kind: s.row.kind, slots: C.chestSlots(s.row.kind), items: s.items },
  left: (await leftBehind(accountId)).reduce((n, r) => n + r.items.length, 0),
});

async function act(accountId, body = {}) {
  const c = await characters.load(accountId);
  if (!c) return { error: 'No character yet.' };
  const at = { t: body.t, x: body.x, z: body.z, l: body.l };
  switch (body.act) {
    // set a chest from your bag down where you stand
    case 'place': {
      if (!C.isChest(at.t)) return { error: 'Choose a chest to set down.' };
      const plots = await myPlots(accountId);
      const r = B.placeChest(plots, at, 0);
      if (r.error) return r;
      await db.tx(async (t) => {
        r.piece.c = (await t.get('INSERT INTO chests (account_id, kind, items, at) VALUES (?, ?, ?, ?) RETURNING id', accountId, at.t, '[]', Date.now())).id;
        await savePlot(t, r.plot, accountId);
      });
      return { ok: true, c: r.piece.c, ...(await land.list(accountId)) };
    }
    case 'open': {
      const s = await standing(accountId, body.c);
      return s ? view(accountId, s) : { error: 'Only its owner can open this chest.' };
    }
    // things from your bag go in ({ items: [bag entries] })
    case 'put': {
      const add = (Array.isArray(body.items) ? body.items : []).slice(0, 100).map(characters.cleanItem);
      if (!add.length || add.some((e) => !e)) return { error: 'Choose what to put in.' };
      const r = await db.tx(async (t) => {
        const s = await standing(accountId, body.c, t, true);
        if (!s) return { error: 'Only its owner can open this chest.' };
        const next = C.putIn(s.items, add, C.chestSlots(s.row.kind));
        if (next.error) return next;
        await t.run('UPDATE chests SET items = ? WHERE id = ?', JSON.stringify(next.items), s.row.id);
        return { s: { ...s, items: next.items } };
      });
      return r.error ? r : view(accountId, r.s);
    }
    // things come out into your bag ({ want: [{ key, n }] }); the game checks the bag has room first
    case 'take': {
      const want = (Array.isArray(body.want) ? body.want : []).slice(0, 100);
      if (!want.length) return { error: 'Choose what to take.' };
      const r = await db.tx(async (t) => {
        const s = await standing(accountId, body.c, t, true);
        if (!s) return { error: 'Only its owner can open this chest.' };
        const next = C.takeOut(s.items, want);
        if (next.error) return next;
        await t.run('UPDATE chests SET items = ? WHERE id = ?', JSON.stringify(next.items), s.row.id);
        return { s: { ...s, items: next.items }, out: next.out };
      });
      return r.error ? r : { ...(await view(accountId, r.s)), out: r.out };
    }
    // bring what was left in chests on land you no longer hold into this one, as much as fits
    case 'gather': {
      const r = await db.tx(async (t) => {
        const s = await standing(accountId, body.c, t, true);
        if (!s) return { error: 'Only its owner can open this chest.' };
        let items = s.items, moved = 0;
        for (const old of await leftBehind(accountId, t, true)) {
          const next = C.putIn(items, old.items, C.chestSlots(s.row.kind));
          if (next.error) continue;
          items = next.items; moved++;
          await t.run('DELETE FROM chests WHERE id = ?', old.id);
        }
        if (!moved) return { error: 'There is no room in this chest for what was left behind. Make room, or use a bigger chest.' };
        await t.run('UPDATE chests SET items = ? WHERE id = ?', JSON.stringify(items), s.row.id);
        return { s: { ...s, items } };
      });
      return r.error ? r : view(accountId, r.s);
    }
    // pick an empty chest up again: it goes back in your bag
    case 'lift': {
      const s = await standing(accountId, body.c);
      if (!s) return { error: 'There is no chest of yours there.' };
      if (s.items.length) return { error: 'Empty the chest before you pick it up.' };
      const plots = await myPlots(accountId);
      const r = B.liftChest(plots, s.piece);
      if (r.error) return r;
      await db.tx(async (t) => {
        await t.run('DELETE FROM chests WHERE id = ? AND items = ?', s.row.id, '[]');
        await savePlot(t, r.plot, accountId);
      });
      return { ok: true, kind: s.row.kind, ...(await land.list(accountId)) };
    }
    default: return { error: 'Unknown chest action.' };
  }
}

module.exports = { act };
