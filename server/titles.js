// First titles (see public/js/data/titles.mjs): only one character in the realm holds each, the first
// to do the deed. The `title_firsts` table has one row per first that has been won (its id is the key,
// so there can only ever be one holder). The title is kept on the winner's character (titlesGiven).
const db = require('./db');
const characters = require('./characters');
const T = require('../public/js/data/titles.mjs');

// GET /api/titles/firsts: who holds each first so far, { id: { name, at, mine } }
async function firsts(accountId) {
  const rows = await db.all('SELECT id, account_id, name, at FROM title_firsts');
  return { ok: true, firsts: Object.fromEntries(rows.map((r) => [r.id, { name: r.name, at: Number(r.at), mine: r.account_id === accountId }])) };
}

// POST /api/titles/first { id }: you have done the deed; the title is yours if nobody was first
async function claim(accountId, body = {}, now = Date.now()) {
  const id = String(body.id || '');
  if (T.TITLES[id]?.kind !== 'first') return { error: 'No such title.' };
  const c = await characters.load(accountId);
  if (!c) return { error: 'No character yet.' };
  if (!T.mayClaimFirst(c, id)) return { error: 'You have not done that yet.' };
  await db.run('INSERT INTO title_firsts (id, account_id, name, at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO NOTHING', id, accountId, c.name, now);
  const row = await db.get('SELECT account_id, name FROM title_firsts WHERE id = ?', id);
  if (row.account_id !== accountId) return { ok: true, won: false, holder: row.name };
  if (!(c.titlesGiven || []).includes(id)) {
    c.titlesGiven = [...(c.titlesGiven || []), id];
    c.titles = T.earnedTitles(c);
    await characters.store(accountId, c);
  }
  return { ok: true, won: true };
}

module.exports = { firsts, claim };
