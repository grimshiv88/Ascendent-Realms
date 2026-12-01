// The Artifacts (rules in public/js/data/artifacts.mjs): who bears each one. The `artifacts` table
// has one row per artifact that is out in the world (its id is the key, so there can only ever be
// one), and no row while it rests with its guardian.
//
// The table is the truth, not the bag a game sends: every save and every load passes the bag
// through settleBag, so an artifact is in exactly one bag, once, whatever a game claims.
const db = require('./db');
const A = require('../public/js/data/artifacts.mjs');
const P = require('../public/js/data/presence.mjs');
const { allLairs } = require('../public/js/data/beasts.mjs');
const { castleOf } = require('../public/js/data/kings.mjs');
const { siteById } = require('../public/js/data/sites.mjs');

const heldBy = async (accountId, t = db) => (await t.all('SELECT id FROM artifacts WHERE account_id = ?', accountId)).map((r) => r.id);

// The character with exactly the artifacts the table says they bear
async function settled(accountId, character, t = db) {
  character.inventory = A.settleBag(character.inventory, await heldBy(accountId, t));
  for (const [slot, uid] of Object.entries(character.equipped || {})) if (uid && !character.inventory.some((s) => s.uid === uid)) character.equipped[slot] = null;
  return character;
}

// Artifacts whose bearer has not been in the realm for ARTIFACT_AWAY_MS go back to their guardians
const returnLost = (now = Date.now()) => db.run(`DELETE FROM artifacts a WHERE NOT EXISTS
  (SELECT 1 FROM characters c WHERE c.account_id = a.account_id AND c.updated_at > to_timestamp(? / 1000.0))`, now - A.ARTIFACT_AWAY_MS);
let lostCheckedAt = 0;

const rows = () => db.all(`SELECT a.id, a.since, a.account_id, acc.username, (c.data::jsonb ->> 'name') AS name
  FROM artifacts a JOIN accounts acc ON acc.id = a.account_id LEFT JOIN characters c ON c.account_id = a.account_id`);

// GET /api/artifacts: every artifact, where the legends put it, and who bears it now
async function list(accountId) {
  if (Date.now() - lostCheckedAt > 10 * 60 * 1000) { lostCheckedAt = Date.now(); await returnLost(); }
  const all = await rows();
  return { ok: true, artifacts: A.legends(Object.fromEntries(all.map((r) => [r.id, r.name || r.username]))), mine: all.filter((r) => r.account_id === accountId).map((r) => r.id) };
}

// Is this player where the artifact rests? (By where their game last said they are: see presence.js)
async function atGuard(accountId, guard, now = Date.now()) {
  const me = await db.get('SELECT x, z, place FROM presence WHERE account_id = ? AND at > ?', accountId, now - P.GONE_MS);
  if (!me) return false;
  const [kind, id] = guard.split(':');
  if (kind === 'cave' || kind === 'secret') return me.place === `cave:${id}`;
  if (kind === 'beast') await require('./adminkings').beastRules(); // (a lair the owner moved is where it is now)
  const spots = kind === 'beast' ? allLairs().filter((l) => l.kind === id) : [kind === 'castle' ? castleOf(id) : siteById(id)].filter(Boolean);
  const reach = kind === 'beast' ? 1500 : 300;
  return me.place === 'out' && spots.some((s) => Math.hypot(s.x - me.x, s.z - me.z) < reach);
}

// POST /api/artifacts { id }: this player has just beaten the artifact's guardian. If it still rests
// there, it is theirs; if someone bears it already, they are told who.
async function claim(accountId, body, now = Date.now()) {
  const id = String(body?.id || '');
  const a = A.ARTIFACTS[id];
  if (!a) return { error: 'There is no such artifact.' };
  if (!(await atGuard(accountId, a.guard, now))) return { error: 'You are not where it rests.' };
  await returnLost(now);
  return db.tx(async (t) => {
    // (the character's row is locked, so two claims by one player can't both slip under ARTIFACT_MAX)
    const row = await t.get('SELECT data FROM characters WHERE account_id = ? FOR UPDATE', accountId);
    if (!row) return { error: 'No character yet.' };
    const c = JSON.parse(row.data);
    const held = await heldBy(accountId, t);
    // (theirs already, from an earlier fight with the guardian: nothing new to give)
    if (held.includes(id)) return { ok: true, won: false, mine: true };
    const bar = A.claimBar(id, c, held);
    if (bar) return { error: bar };
    const { changes } = await t.run('INSERT INTO artifacts (id, account_id, since) VALUES (?, ?, ?) ON CONFLICT (id) DO NOTHING', id, accountId, now);
    if (!changes) {
      const other = (await rows()).find((r) => r.id === id);
      return { ok: true, won: false, bearer: other?.name || other?.username || 'another' };
    }
    held.push(id);
    await settled(accountId, c, t);
    await t.run('UPDATE characters SET data = ?, updated_at = now() WHERE account_id = ?', JSON.stringify(c), accountId);
    return { ok: true, won: true, held };
  });
}

// The admins: give an artifact to a player (taking it from whoever bears it), or send it back to its
// guardian (no player). Returns the accounts whose bags changed, for the caller to mark as changed.
async function move(id, toAccountId, now = Date.now()) {
  if (!A.isArtifact(id)) return { error: 'There is no such artifact.' };
  return db.tx(async (t) => {
    const was = await t.get('SELECT account_id FROM artifacts WHERE id = ? FOR UPDATE', id);
    if (toAccountId) {
      if (!(await t.get('SELECT 1 AS ok FROM characters WHERE account_id = ?', toAccountId))) return { error: 'That player has no character.' };
      if (was?.account_id === toAccountId) return { error: 'They bear it already.' };
      await t.run('INSERT INTO artifacts (id, account_id, since) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET account_id = excluded.account_id, since = excluded.since', id, toAccountId, now);
    } else {
      if (!was) return { error: 'It rests with its guardian already.' };
      await t.run('DELETE FROM artifacts WHERE id = ?', id);
    }
    return { ok: true, changed: [was?.account_id, toAccountId].filter(Boolean) };
  });
}

// For the Admin Board: every artifact with its bearer's account
async function board() {
  const all = await rows();
  return Object.entries(A.ARTIFACTS).map(([id, a]) => {
    const r = all.find((x) => x.id === id);
    return { id, name: a.item.name, icon: a.item.icon, rests: a.rests, level: a.level, bearer: r ? { id: r.account_id, username: r.username, name: r.name || r.username, since: r.since } : null };
  });
}

module.exports = { heldBy, settled, list, claim, move, board };
