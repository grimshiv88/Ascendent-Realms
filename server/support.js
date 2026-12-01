// The Support Team's messages (rules in public/js/data/support.mjs). A player opens a conversation
// on the website and the team (the owner, or an admin allowed to answer) replies there. A player
// only ever reaches their own conversations; the team reaches all of them.
const db = require('./db');
const auth = require('./auth');
const mail = require('./mail');
const staff = require('./staff');
const S = require('../public/js/data/support.mjs');

const isTeam = (acc) => S.canAnswer(staff.access(acc));
const thread = (id) => db.get('SELECT * FROM support_threads WHERE id = ?', Number.isInteger(Number(id)) ? Number(id) : 0);
// a conversation as a list shows it; `team` picks whose unread mark it carries
const row = (t, team) => ({
  id: t.id, from: t.username, topic: t.topic, subject: t.subject, state: t.state,
  createdAt: t.created_at, updatedAt: t.updated_at, unread: t.last_id > (team ? t.staff_seen : t.player_seen),
});

// How many conversations hold something this account hasn't read (its own, plus the team's inbox)
async function waiting(acc) {
  const mine = await db.get('SELECT COUNT(*)::int AS n FROM support_threads WHERE account_id = ? AND last_id > player_seen', acc.id);
  if (!isTeam(acc)) return mine.n;
  const inbox = await db.get("SELECT COUNT(*)::int AS n FROM support_threads WHERE account_id != ? AND state != 'closed' AND last_id > staff_seen", acc.id);
  return mine.n + inbox.n;
}

// Your own conversations, newest first; the team also gets everyone else's (open ones first)
async function list(acc) {
  const mine = await db.all('SELECT * FROM support_threads WHERE account_id = ? ORDER BY updated_at DESC LIMIT 50', acc.id);
  const out = { ok: true, team: isTeam(acc), threads: mine.map((t) => row(t, false)) };
  if (out.team) {
    const all = await db.all("SELECT * FROM support_threads WHERE account_id != ? ORDER BY (state = 'open') DESC, updated_at DESC LIMIT 200", acc.id);
    out.inbox = all.map((t) => row(t, true));
  }
  return out;
}

// One conversation with its messages; opening it marks it read for your side
async function read(acc, query) {
  const t = await thread(query.id);
  const own = t?.account_id === acc.id;
  if (!t || (!own && !isTeam(acc))) return { error: 'There is no such conversation.' };
  const messages = await db.all('SELECT id, from_staff, from_name, text, at FROM support_messages WHERE thread_id = ? ORDER BY id', t.id);
  await db.run(`UPDATE support_threads SET ${own ? 'player_seen' : 'staff_seen'} = last_id WHERE id = ?`, t.id);
  return {
    ok: true, thread: { ...row(t, !own), unread: false, own },
    messages: messages.map((m) => ({ id: m.id, team: m.from_staff, from: m.from_staff ? 'Support Team' : m.from_name, text: m.text, at: m.at })),
  };
}

async function add(t, fromStaff, name, text, now) {
  const m = await db.run('INSERT INTO support_messages (thread_id, from_staff, from_name, text, at) VALUES (?, ?, ?, ?, ?) RETURNING id', t.id, fromStaff, name, text, now);
  const id = m.rows[0].id;
  // the writer has read their own message; a reply from the team answers it, one from the player reopens it
  await db.run(`UPDATE support_threads SET last_id = ?, updated_at = ?, state = ?, ${fromStaff ? 'staff_seen' : 'player_seen'} = ? WHERE id = ?`,
    id, now, fromStaff ? 'answered' : 'open', id, t.id);
}

// The team hears of a player's message by email, at most once every few minutes
async function tellTeam(from, subject, now) {
  if (!mail.ready()) return;
  const gate = await db.run(`INSERT INTO world_state (key, data) VALUES ('support_mail_at', ?)
    ON CONFLICT(key) DO UPDATE SET data = excluded.data WHERE world_state.data::bigint <= ?`, String(now), now - S.OWNER_MAIL_GAP_MS);
  if (!gate.changes) return;
  for (const to of staff.ownerEmails()) await mail.supportNew(to, from, subject).catch(() => {});
}

async function open(acc, body, now = Date.now()) {
  const topic = S.TOPICS[body.topic] ? body.topic : null;
  const subject = S.cleanLine(body.subject, S.MAX_SUBJECT);
  const text = S.cleanBody(body.text);
  if (!topic) return { error: 'Choose what your message is about.' };
  if (subject.length < 3) return { error: 'Give your message a short title.' };
  if (text.length < 10) return { error: 'Tell the team a little more, so they can help.' };
  const n = await db.get(`SELECT COUNT(*) FILTER (WHERE state != 'closed')::int AS open, COUNT(*) FILTER (WHERE created_at > ?)::int AS today
    FROM support_threads WHERE account_id = ?`, now - 86400000, acc.id);
  if (n.open >= S.MAX_OPEN) return { error: `You already have ${S.MAX_OPEN} conversations open. Write in one of them, or close one first.` };
  if (n.today >= S.MAX_NEW_PER_DAY) return { error: 'You have started a lot of conversations today. Please write in one of them.' };
  const r = await db.run('INSERT INTO support_threads (account_id, username, topic, subject, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING *',
    acc.id, acc.username, topic, subject, now, now);
  await add(r.rows[0], false, acc.username, text, now);
  await tellTeam(acc.username, subject, now);
  return { ok: true, id: r.rows[0].id };
}

async function reply(acc, body, now = Date.now()) {
  const t = await thread(body.id);
  const own = t?.account_id === acc.id;
  if (!t || (!own && !isTeam(acc))) return { error: 'There is no such conversation.' };
  if (t.state === 'closed') return { error: 'This conversation is closed. Start a new one if you still need help.' };
  const text = S.cleanBody(body.text);
  if (!text) return { error: 'Write something first.' };
  const last = await db.get('SELECT COUNT(*)::int AS n, MAX(at) FILTER (WHERE from_staff = ?) AS at FROM support_messages WHERE thread_id = ?', !own, t.id);
  if (last.n >= S.MAX_MESSAGES) return { error: 'This conversation is full. Please start a new one.' };
  if (last.at && now - last.at < S.REPLY_GAP_MS) return { error: 'Slow down a little.' };
  await add(t, !own, acc.username, text, now);
  if (own) await tellTeam(acc.username, t.subject, now);
  else {
    // the player hears of the answer by email (a banned player can't sign in to read it)
    const to = await db.get('SELECT email, email_verified FROM accounts WHERE id = ?', t.account_id);
    if (to && mail.ready() && auth.hasEmail(to.email) && to.email_verified) await mail.supportAnswered(to.email, t.username, t.subject, text).catch(() => {});
  }
  return read(acc, { id: t.id });
}

// Close a conversation (either side), or open it again (the team)
async function close(acc, body, now = Date.now()) {
  const t = await thread(body.id);
  const own = t?.account_id === acc.id;
  if (!t || (!own && !isTeam(acc))) return { error: 'There is no such conversation.' };
  if (body.reopen && !isTeam(acc)) return { error: 'Only the Support Team can open a conversation again.' };
  await db.run('UPDATE support_threads SET state = ?, updated_at = ? WHERE id = ?', body.reopen ? 'open' : 'closed', now, t.id);
  return read(acc, { id: t.id });
}

// A banned player can't sign in, so they ask the team to look at the ban with their username and
// password; the answer comes by email. One appeal can be open at a time.
// (limited like signing in: tries from one address, and wrong passwords for one account)
async function appeal(body, now = Date.now(), ip = null) {
  const limits = require('./limits');
  const flood = await limits.hit('code-ip', ip, limits.RULES.codeIp, now);
  if (flood.error) return flood;
  const login = String(body.login || '').trim().slice(0, 254);
  const acc = login && await db.get('SELECT * FROM accounts WHERE lower(email) = lower(?) OR lower(username) = lower(?)', login, login);
  if (acc) {
    const locked = await limits.peek('signin-fail', acc.id, limits.RULES.signinFail, now);
    if (locked.error) return locked;
  }
  if (!acc || !(await auth.checkPassword(body.password, acc.password_hash))) {
    if (acc) await limits.hit('signin-fail', acc.id, limits.RULES.signinFail, now);
    return { error: 'That username or email and password don\'t match an account.' };
  }
  if (!auth.banned(acc)) return { error: 'This account isn\'t banned. Sign in to write to the Support Team.' };
  const text = S.cleanBody(body.text);
  if (text.length < 10) return { error: 'Tell the team why the ban should be looked at again.' };
  if (await db.get("SELECT id FROM support_threads WHERE account_id = ? AND topic = 'ban' AND state != 'closed'", acc.id)) return { error: 'Your appeal is already with the team. The answer will come by email.' };
  const r = await db.run("INSERT INTO support_threads (account_id, username, topic, subject, created_at, updated_at) VALUES (?, ?, 'ban', 'Ban appeal', ?, ?) RETURNING *",
    acc.id, acc.username, now, now);
  await add(r.rows[0], false, acc.username, text, now);
  await tellTeam(acc.username, 'Ban appeal', now);
  return { ok: true, byEmail: mail.ready() && auth.hasEmail(acc.email) && !!acc.email_verified };
}

module.exports = { waiting, list, read, open, reply, close, appeal };
