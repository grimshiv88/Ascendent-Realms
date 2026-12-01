// Men and women play on separate servers (rules in public/js/data/servers.mjs). This file:
//  - an account from before genders were asked gives its gender once (and is moved if this server
//    isn't for it),
//  - moving an account, with its character, to a server for its gender (each server has its own
//    database, so the account is sent there and removed here; its land, house and such stay behind),
//  - an account arriving here from another server,
//  - the admins' review of "pretending to be the other gender" reports: a report alone never does
//    anything; proven once, the account is moved and warned; proven again, it is banned for good.
const db = require('./db');
const servers = require('./servers');
const S = require('../public/js/data/servers.mjs');

const hasEmail = (email) => !!email && !email.endsWith('@no-email.local');
const kindOf = (gender) => (S.whoFor(gender) === 'women' ? "women's" : "men's");

// What goes with an account to its new server: never its sessions, codes, bans, admin access or land
const CARRIED = ['email', 'username', 'password_hash', 'country', 'birthdate', 'terms_version', 'terms_at', 'email_verified', 'welcomed',
  'twofa', 'totp_secret', 'keybinds', 'tutorial_done', 'voice_verified', 'muted_until'];

// ---------- moving ----------
// Move the account to the emptiest open server for `gender` (in this server's continent first).
// `warn`: an admin found it pretending (the move counts as its one warning). { ok, to } or { error }
async function move(row, gender, { warn = false } = {}) {
  if (!hasEmail(row.email)) return { error: `${row.username} has no email yet, so the account can't be moved. It can be moved once it adds one.` };
  const all = await servers.list(), me = await servers.mine();
  const here = all.find((s) => s.code === me);
  const to = S.pickAny(all.filter((s) => s.code !== me && s.url), here?.continent || null, gender);
  if (!to) return { error: `No ${kindOf(gender)} server is open to move ${row.username} to yet. Add one on the Servers tab first (or open one marked "soon").`, noServer: true };
  const ch = await db.get('SELECT data FROM characters WHERE account_id = ?', row.id);
  const account = { ...Object.fromEntries(CARRIED.map((k) => [k, row[k] ?? null])), gender };
  const where = `${to.name} (${to.code})`;
  const notice = warn ? S.genderWarning(where)
    : `Your account was moved to ${where}, a ${kindOf(gender)} server, because men and women play on separate servers. Your character, level, items and coins came with you. Land, houses and places you held on the old server stayed there.`;
  let r;
  try { r = await servers.peer(to.code, 'arrive', { account, character: ch?.data || null, notice }); } catch { r = null; }
  if (!r?.ok) return { error: r?.error || `${to.name} could not be reached just now, so the account was not moved. Please try again in a minute.` };
  // the main server keeps where the email plays now, its gender, its name and the warning
  try { await servers.moved(row.email, { code: to.code, gender, strike: warn, name: r.username }); } catch (e) { console.error('gender move record:', e.message); }
  // everything of the account here goes with it (sessions, land, house: ON DELETE CASCADE)
  await db.run('DELETE FROM accounts WHERE id = ?', row.id);
  return { ok: true, to: { code: to.code, name: to.name, url: to.url }, username: r.username };
}

// Another server sends an account here (see move). The answer carries the name it got here (a
// number is added when someone here has it already).
async function arrive({ account: a, character, notice } = {}) {
  if (!a || !S.isGender(a.gender) || typeof a.email !== 'string' || typeof a.username !== 'string' || typeof a.password_hash !== 'string') return { error: 'That account could not be read.' };
  if (!S.fitsGender(await servers.here(), a.gender)) return { error: 'This server is not for that account\'s gender.' };
  if (await db.get('SELECT 1 FROM accounts WHERE lower(email) = lower(?)', a.email)) return { error: 'An account with that email is on this server already.' };
  if (character != null) { try { JSON.parse(character); } catch { return { error: 'That character could not be read.' }; } }
  let username = a.username;
  for (let n = 2; await db.get('SELECT 1 FROM accounts WHERE lower(username) = lower(?)', username); n++) username = `${a.username.slice(0, 16 - String(n).length)}${n}`;
  const me = await servers.mine();
  const cols = [...CARRIED.filter((k) => k !== 'username'), 'username', 'gender', 'server_code', 'notice'];
  const vals = [...CARRIED.filter((k) => k !== 'username').map((k) => a[k] ?? null), username, a.gender, me, typeof notice === 'string' ? notice.slice(0, 600) : null];
  // (columns with a default keep it when nothing came: an old server may not send every one)
  const keep = cols.map((c, i) => [c, vals[i]]).filter(([, v]) => v !== null);
  await db.tx(async (t) => {
    const { rows: [row] } = await t.run(`INSERT INTO accounts (${keep.map(([c]) => c).join(', ')}) VALUES (${keep.map(() => '?').join(', ')}) RETURNING id`, ...keep.map(([, v]) => v));
    if (character != null) await t.run('INSERT INTO characters (account_id, data) VALUES (?, ?)', row.id, character);
  });
  return { ok: true, username };
}

// ---------- the player ----------
// An account from before genders were asked gives its gender, once. The main server keeps it with the
// email (the same on every server). When this server isn't for it, the account is moved at once.
async function choose(row, { gender } = {}) {
  if (row.gender) return { error: 'Your gender is already saved. It can\'t be changed.' };
  if (!S.isGender(gender)) return { error: 'Please choose Male or Female.' };
  let kept = gender;
  if (hasEmail(row.email)) {
    try { kept = (await servers.setGender(row.email, gender)).gender || gender; } catch { return { error: 'The servers could not be reached just now. Please try again in a minute.' }; }
    if (kept !== gender) return { error: 'This email was saved with the other gender before. A player\'s gender can\'t be changed.' };
  }
  const { rows: [acc] } = await db.run('UPDATE accounts SET gender = ? WHERE id = ? AND gender IS NULL RETURNING *', gender, row.id);
  if (!acc) return { error: 'Your gender is already saved.' };
  return after(acc);
}
// The account on a server that isn't for its gender asks again to be moved (no server was open before)
async function moveMe(row) {
  if (!row.gender) return { error: 'Please choose Male or Female first.' };
  return after(row);
}
async function after(acc) {
  if (await servers.fits(acc)) return { ok: true, account: await require('./auth').publicAccount(acc) };
  const m = await move(acc, acc.gender);
  if (m.error) return { ok: true, waiting: m.noServer ? `The ${kindOf(acc.gender)} servers are not open yet. Your account is kept safe here and moves as soon as one opens: sign in again then.` : m.error, account: await require('./auth').publicAccount(acc) };
  return { ok: true, moved: m.to, username: m.username };
}
async function noticeSeen(row) {
  await db.run('UPDATE accounts SET notice = NULL WHERE id = ?', row.id);
  return { ok: true };
}

// ---------- the admins' review ----------
const openReports = (name) => db.all('SELECT id, by_name, text, at FROM reports WHERE lower(target) = lower(?) AND reason = ? AND NOT done ORDER BY id', name, S.GENDER_REASON);
// What the review card shows for one player: the open reports (from how many different players), the
// gender kept, and what "Proven" would do now
async function reviewOf(row) {
  const reports = await openReports(row.username);
  let record = { gender: row.gender, strikes: 0 };
  if (hasEmail(row.email)) { try { record = await servers.recordOf(row.email); } catch { /* the main server is away: none known */ } }
  const strikes = record.strikes || 0;
  return {
    gender: row.gender, strikes, reports: reports.length, reporters: new Set(reports.map((r) => r.by_name.toLowerCase())).size,
    next: strikes + 1 >= S.GENDER_BAN_AT ? 'ban' : 'move',
    to: row.gender ? kindOf(S.otherGender(row.gender)) : null,
  };
}
// body: { id: the account, verdict: 'clear' | 'proven', note }. Only after an admin looked at the reports
// (and what the player said and did) does anything happen.
async function review(body, me) {
  const row = await db.get('SELECT * FROM accounts WHERE id = ?', Number(body.id) || 0);
  if (!row) return { error: 'No such account.' };
  const admin = require('./admin');
  const done = () => db.run('UPDATE reports SET done = true WHERE lower(target) = lower(?) AND reason = ? AND NOT done', row.username, S.GENDER_REASON);
  if (body.verdict === 'clear') {
    await done();
    await admin.log(me, 'gender report: not proven', row.username, String(body.note || '').slice(0, 200) || null);
    return { ok: true, said: `The reports about ${row.username} were closed. Nothing was done to the account.` };
  }
  if (body.verdict !== 'proven') return { error: 'Choose Not proven or Proven.' };
  if (!row.gender) return { error: `${row.username} hasn't given a gender yet (an account from before this rule).` };
  const r = await reviewOf(row);
  const note = String(body.note || '').trim().slice(0, 200);
  if (note.length < 3) return { error: 'Write what showed it (what you saw or heard). It is kept in the Log.' };
  if (r.next === 'ban') {
    // a ban for good is the owner's alone, as with every ban for good
    if (!require('./staff').access(me)?.owner) return { error: 'This is the second time, which means a ban for good. Only the owner can confirm that.' };
    await db.run('UPDATE accounts SET banned_until = -1, ban_reason = ? WHERE id = ?', S.genderBan, row.id);
    await db.run('DELETE FROM sessions WHERE account_id = ?', row.id);
    if (hasEmail(row.email)) { try { await servers.moved(row.email, { ban: true, strike: true }); } catch (e) { console.error('gender ban record:', e.message); } }
    await done();
    await admin.log(me, 'gender: banned for good (second time)', row.username, note);
    return { ok: true, said: `${row.username} was banned for good (pretending to be the other gender a second time).` };
  }
  const real = S.otherGender(row.gender);
  const m = await move(row, real, { warn: true });
  if (m.error) return m;
  await done();
  await admin.log(me, 'gender: moved and warned', row.username, `to ${m.to.name} (${m.to.code}) as ${S.genderName(real)}: ${note}`);
  return { ok: true, said: `${row.username} was moved to ${m.to.name} with a warning. A second time will be a ban for good.` };
}

module.exports = { move, arrive, choose, moveMe, noticeSeen, reviewOf, review };
