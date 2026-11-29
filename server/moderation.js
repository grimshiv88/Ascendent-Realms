// The game's watch on bad words (see public/js/data/moderation.mjs for the rules). Every message is
// checked before it is kept; a strong bad word is a strike, which bans the player at once (longer
// for each strike) and tells the owner: the Monitor tab on the Admin Board, and an email.
const db = require('./db');
const mail = require('./mail');
const staff = require('./staff');
const S = require('../public/js/data/social.mjs');
const M = require('../public/js/data/moderation.mjs');

const DAY = 86400000;
const MAIL_GAP = 10 * 60 * 1000; // at most one alert email every 10 minutes (the board has them all)

// Check what a player said. Returns { text } (cleaned) to go on with, or { banned } (what the player
// is told) when it was a strike. The owner's own words are cleaned but never strike them.
// `acc` is the account's row (id, username, email, email_verified, banned_until).
async function check(acc, said, source = 'chat') {
  const r = S.checkText(said);
  if (!r.strong || staff.isOwner(acc)) return { text: r.text };
  const now = Date.now();
  const { n } = await db.get('SELECT COUNT(*)::int AS n FROM moderation WHERE account_id = ? AND NOT pardoned AND at > ?', acc.id, now - M.STRIKE_DAYS * DAY);
  const strike = n + 1;
  const days = M.banDaysFor(strike);
  const until = days === -1 ? -1 : now + days * DAY;
  const reason = M.banReason(strike, source);
  const words = r.words.filter((w) => w.strong).map((w) => w.word).join(', ').slice(0, 200);
  const { rows: [row] } = await db.run(`INSERT INTO moderation (at, account_id, username, source, said, words, strike, days)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`, now, acc.id, acc.username, source, String(said).slice(0, 500), words, strike, days);
  // (a longer ban already in place stays)
  const was = Number(acc.banned_until) || 0;
  if (was !== -1 && (until === -1 || was < until)) await db.run('UPDATE accounts SET banned_until = ?, ban_reason = ? WHERE id = ?', until, reason, acc.id);
  await db.run('DELETE FROM sessions WHERE account_id = ?', acc.id);
  await alert(acc.username, source, words, strike, days).catch((e) => console.error('moderation alert:', e));
  return { banned: `You were banned ${M.banWords(days)} for a bad word. ${reason}.`, id: row.id };
}

// the owner's email (at most one every 10 minutes; the board lists every one)
async function alert(name, source, words, strike, days) {
  if (!mail.ready()) return;
  const last = await db.get("SELECT data FROM world_state WHERE key = 'moderation_mail'");
  const now = Date.now();
  if (last && now - Number(JSON.parse(last.data).at) < MAIL_GAP) return;
  await db.run("INSERT INTO world_state (key, data) VALUES ('moderation_mail', ?) ON CONFLICT(key) DO UPDATE SET data = excluded.data", JSON.stringify({ at: now }));
  for (const to of staff.ownerEmails()) await mail.moderationAlert(to, { name, source: M.SOURCES[source] || source, words, strike, ban: M.banWords(days) });
}

// The Monitor tab: the newest strikes, and how many the owner hasn't looked at yet
async function list() {
  const rows = await db.all('SELECT * FROM moderation ORDER BY id DESC LIMIT 300');
  return {
    strikes: rows.map((r) => ({ id: r.id, at: Number(r.at), accountId: r.account_id, name: r.username, source: r.source, said: r.said, words: r.words, strike: r.strike, days: r.days, pardoned: r.pardoned, seen: r.seen })),
    ladder: M.BAN_LADDER,
  };
}
// the newest few, for the notices in the game (staff only; see social.poll)
async function latest() {
  const rows = await db.all('SELECT id, username, source, days FROM moderation ORDER BY id DESC LIMIT 5');
  return rows.map((r) => ({ id: r.id, name: r.username, source: M.SOURCES[r.source] || r.source, ban: M.banWords(r.days) }));
}
async function markSeen() {
  await db.run('UPDATE moderation SET seen = true WHERE NOT seen');
  return { ok: true };
}

// Pardon a strike: it no longer counts, and if it gave the ban the player is under now, that ban
// is lifted (an older strike's ban was already served)
async function pardon(body, me) {
  const r = await db.get('SELECT * FROM moderation WHERE id = ?', Math.floor(Number(body.id)) || 0);
  if (!r) return { error: 'No such strike.' };
  if (r.pardoned) return { error: 'That strike was already pardoned.' };
  const newest = await db.get('SELECT id FROM moderation WHERE account_id = ? AND NOT pardoned ORDER BY id DESC LIMIT 1', r.account_id);
  await db.run('UPDATE moderation SET pardoned = true, seen = true WHERE id = ?', r.id);
  const acc = await db.get('SELECT id, banned_until, ban_reason FROM accounts WHERE id = ?', r.account_id);
  const lifted = newest?.id === r.id && acc && String(acc.ban_reason || '').startsWith(M.AUTO) && (acc.banned_until === -1 || acc.banned_until > Date.now());
  if (lifted) await db.run('UPDATE accounts SET banned_until = 0, ban_reason = NULL WHERE id = ?', acc.id);
  await require('./admin').log(me, 'pardon', r.username, `strike ${r.strike} (${r.source})${lifted ? ', ban lifted' : ''}`);
  return { ok: true, lifted, ...(await list()) };
}

module.exports = { check, list, latest, markSeen, pardon };
