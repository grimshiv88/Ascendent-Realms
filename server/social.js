// Friends, chat and who can see your Status.
// Players find each other by username, send friend requests, chat in the general chat and,
// once friends, in private. Every message is cleaned of bad words before it is kept.
const db = require('./db');
const characters = require('./characters');
const S = require('../public/js/data/social.mjs');
const rooms = require('./rooms');
const groups = require('./groups');
const cults = require('./cults');
const { isAppraisal, appraisalOf } = require('../public/js/data/unique.mjs');
const servers = require('./servers');
const SV = require('../public/js/data/servers.mjs');
// the private chats you're in besides friends: meeting rooms, your party and your guild
const extraChannels = async (me) => [...(await rooms.channels(me)), ...(await groups.channels(me))];

// when each player last asked for news (online) and last sent a message are kept with the account,
// because the game may run on several servers at once
const isOnline = (lastSeen) => Date.now() - (Number(lastSeen) || 0) < S.ONLINE_MS;

const byName = (name) => db.get('SELECT id, username, last_seen FROM accounts WHERE lower(username) = lower(?)', String(name || '').trim());
const nameOf = async (id) => (await db.get('SELECT username FROM accounts WHERE id = ?', id))?.username;
const pair = (x, y) => [Math.min(x, y), Math.max(x, y)];
const link = (x, y) => db.get('SELECT * FROM friends WHERE a = ? AND b = ?', ...pair(x, y));
// how `other` stands with `me`: 'self', 'friend', 'sent' (you asked them), 'received' (they asked you) or 'none'
async function relation(me, other) {
  if (me === other) return 'self';
  const l = await link(me, other);
  if (!l) return 'none';
  if (l.accepted) return 'friend';
  return l.requested_by === me ? 'sent' : 'received';
}

// ---------- players on another server ----------
// Each server is its own world with its own database. A player on another server can be found by
// their whole username: their card says "Not on this server" and shows nothing of their character, and
// there is no trading, Status or reporting with them (their character lives in another world, so
// comparing or trading would be cheating). Adding them and chatting work, but only between players of
// the same gender (men and women play on separate servers). The two servers pass the friend requests
// and messages to each other; each keeps its own player's side.
const farChannel = (me, nameLower) => `far:${me}:${nameLower}`;
const farRow = (me, name) => db.get('SELECT * FROM far_friends WHERE account_id = ? AND name_lower = ?', me, String(name || '').trim().toLowerCase());
const farRelation = (row) => (!row ? 'none' : row.state === 'friend' ? 'friend' : row.state === 'sent' ? 'sent' : 'received');
const meFor = (me) => db.get('SELECT id, username, gender FROM accounts WHERE id = ?', me);
// A player of another server by whole username (null: on this server, nobody, or the servers are away)
async function farPlayer(name) {
  const w = await servers.whois(String(name || '').trim());
  if (!w || w.code === await servers.mine()) return null;
  return w;
}
// May these two reach each other across servers? Only the same gender, both known.
const sameGender = (a, b) => SV.isGender(a) && a === b;
// Ask the other player's server to take a friend request, an answer, or a message
async function tellFar(acc, w, action, more = {}) {
  try {
    const r = await servers.peer(w.code, 'social', { action, from: { name: acc.username, code: await servers.mine(), gender: acc.gender }, to: w.username, ...more });
    return r || { error: 'No answer.' };
  } catch { return { error: `${w.username}'s server can't be reached just now. Please try again in a minute.` }; }
}
async function farUpsert(me, name, code, state) {
  await db.run(`INSERT INTO far_friends (account_id, name_lower, name, code, state, at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (account_id, name_lower) DO UPDATE SET name = excluded.name, code = excluded.code, state = excluded.state, at = excluded.at`, me, name.toLowerCase(), name, code, state, Date.now());
}

// What another server sends here for one of this server's players (it carries the shared secret)
// body: { action: 'request'|'accept'|'decline'|'remove'|'say', from: { name, code, gender }, to, text, at }
async function fromFar({ action, from, to, text } = {}) {
  const name = String(from?.name || '');
  const code = SV.cleanCode(from?.code);
  if (!/^[A-Za-z0-9_]{3,16}$/.test(name) || !code || code === await servers.mine()) return { error: 'Not allowed.' };
  const row = await db.get('SELECT id, gender FROM accounts WHERE lower(username) = lower(?)', String(to || ''));
  if (!row) return { error: 'There is no player with that username.' };
  if (!sameGender(row.gender, from.gender)) return { error: 'You can\'t add this player.' };
  const f = await farRow(row.id, name);
  switch (action) {
    case 'request':
      // they had asked us already: now friends both ways
      if (f?.state === 'sent' || f?.state === 'friend') { await farUpsert(row.id, name, code, 'friend'); return { ok: true, state: 'friend' }; }
      await farUpsert(row.id, name, code, 'received');
      return { ok: true, state: 'sent' };
    case 'accept':
      if (f?.state !== 'sent') return { error: 'There is no friend request to answer.' };
      await farUpsert(row.id, name, code, 'friend');
      return { ok: true, state: 'friend' };
    case 'decline': case 'remove':
      await db.run('DELETE FROM far_friends WHERE account_id = ? AND name_lower = ?', row.id, name.toLowerCase());
      return { ok: true };
    case 'say': {
      if (f?.state !== 'friend') return { error: 'You can only send private messages to friends.' };
      // (the sender's server already cleaned it of bad words; never longer than a chat message)
      const said = String(text || '').slice(0, S.MAX_MESSAGE).trim();
      if (!said) return { error: 'Write something first.' };
      await db.run('INSERT INTO chat (channel, from_id, from_name, text, at) VALUES (?, 0, ?, ?, ?)', farChannel(row.id, name.toLowerCase()), name, said, Date.now());
      return { ok: true };
    }
    default: return { error: 'Do what?' };
  }
}

// Players whose username starts with `q`, and the player of another server with that whole name
async function search(me, q) {
  q = String(q || '').trim();
  if (q.length < 2) return { players: [] };
  const rows = await db.all("SELECT id, username, last_seen FROM accounts WHERE username ILIKE ? ESCAPE '\\' AND id != ? ORDER BY length(username), username LIMIT 8",
    `${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`, me);
  const players = [];
  for (const r of rows) players.push({ name: r.username, relation: await relation(me, r.id), online: isOnline(r.last_seen) });
  if (q.length >= 3 && !rows.some((r) => r.username.toLowerCase() === q.toLowerCase())) {
    const w = await farPlayer(q);
    if (w) players.push({ name: w.username, relation: farRelation(await farRow(me, w.username)), online: false, far: true });
  }
  return { players };
}

// A player's card: their Status only if their privacy lets you see it
async function profile(me, name) {
  const row = await byName(name);
  if (!row) {
    // on another server: only that they aren't here, and whether you may add them
    const w = await farPlayer(name);
    if (!w) return { error: 'There is no player with that username.' };
    const acc = await meFor(me);
    return { player: { name: w.username, far: true, relation: farRelation(await farRow(me, w.username)), online: false, status: null, canAdd: sameGender(acc?.gender, w.gender) } };
  }
  const rel = await relation(me, row.id);
  const c = await characters.load(row.id);
  const visible = !!c && S.canSeeStatus(c, { self: rel === 'self', friend: rel === 'friend' });
  return {
    player: {
      name: row.username, relation: rel, online: isOnline(row.last_seen), privacy: S.privacyOf(c),
      status: visible ? S.statusSummary(c) : null,
      // only a member of the same cult, of the same rank or higher, ever sees this
      cult: c ? await cults.seenBy(await nameOf(me), row.username) : null,
    },
  };
}

// Appraisal sees everything about a person, even the side they secretly serve
async function appraise(me, name) {
  const mine = await characters.load(me);
  if (!isAppraisal(mine)) return { error: 'Only the holder of Appraisal can do that.' };
  const row = await byName(name);
  const c = row && await characters.load(row.id);
  if (!c) return { error: 'There is no player with that username.' };
  return { player: appraisalOf(c, await cults.allegiance(row.username)) };
}

async function request(me, body) {
  const row = await byName(body.name);
  if (!row) {
    const w = await farPlayer(body.name);
    if (!w) return { error: 'There is no player with that username.' };
    const acc = await meFor(me);
    if (!sameGender(acc?.gender, w.gender)) return { error: 'You can\'t add this player.' };
    const rel = farRelation(await farRow(me, w.username));
    if (rel === 'friend') return { error: 'You are already friends.' };
    if (rel === 'sent') return { error: 'You already asked. Waiting for them to accept.' };
    const r = await tellFar(acc, w, rel === 'received' ? 'accept' : 'request');
    if (r.error) return r;
    await farUpsert(me, w.username, w.code, r.state === 'friend' ? 'friend' : 'sent');
    return { ok: true, ...(await friends(me)) };
  }
  if (row.id === me) return { error: "You can't add yourself." };
  const rel = await relation(me, row.id);
  if (rel === 'friend') return { error: 'You are already friends.' };
  if (rel === 'sent') return { error: 'You already asked. Waiting for them to accept.' };
  if (rel === 'received') await db.run('UPDATE friends SET accepted = 1 WHERE a = ? AND b = ?', ...pair(me, row.id));
  else await db.run('INSERT INTO friends (a, b, requested_by) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', ...pair(me, row.id), me);
  return { ok: true, ...(await friends(me)) };
}

async function respond(me, body) {
  const f = !(await byName(body.name)) && await farRow(me, body.name);
  if (f) {
    if (f.state !== 'received') return { error: 'There is no friend request from that player.' };
    const acc = await meFor(me);
    const r = await tellFar(acc, { username: f.name, code: f.code }, body.accept ? 'accept' : 'decline');
    if (body.accept && r.error) return r;
    if (body.accept) await farUpsert(me, f.name, f.code, 'friend');
    else await db.run('DELETE FROM far_friends WHERE account_id = ? AND name_lower = ?', me, f.name_lower);
    return { ok: true, ...(await friends(me)) };
  }
  const row = await byName(body.name);
  if (!row || (await relation(me, row.id)) !== 'received') return { error: 'There is no friend request from that player.' };
  if (body.accept) await db.run('UPDATE friends SET accepted = 1 WHERE a = ? AND b = ?', ...pair(me, row.id));
  else await db.run('DELETE FROM friends WHERE a = ? AND b = ?', ...pair(me, row.id));
  return { ok: true, ...(await friends(me)) };
}

// Unfriend, or take back a request you sent
async function remove(me, body) {
  const row = await byName(body.name);
  const f = !row && await farRow(me, body.name);
  if (f) {
    await db.run('DELETE FROM far_friends WHERE account_id = ? AND name_lower = ?', me, f.name_lower);
    await tellFar(await meFor(me), { username: f.name, code: f.code }, 'remove'); // (their side too, when it can be reached)
    return { ok: true, ...(await friends(me)) };
  }
  if (!row) return { error: 'There is no player with that username.' };
  await db.run('DELETE FROM friends WHERE a = ? AND b = ?', ...pair(me, row.id));
  return { ok: true, ...(await friends(me)) };
}

// Your friends and requests
async function friends(me) {
  const rows = await db.all(`SELECT f.*, o.username AS other_name, o.last_seen AS other_seen FROM friends f
    JOIN accounts o ON o.id = CASE WHEN f.a = ? THEN f.b ELSE f.a END WHERE f.a = ? OR f.b = ?`, me, me, me);
  const out = { friends: [], received: [], sent: [] };
  for (const r of rows) {
    const entry = { name: r.other_name, online: isOnline(r.other_seen) };
    if (r.accepted) out.friends.push(entry);
    else (r.requested_by === me ? out.sent : out.received).push(entry);
  }
  // friends on other servers (shown, but never online here: their world is another one)
  for (const f of await db.all('SELECT name, state FROM far_friends WHERE account_id = ?', me)) {
    const entry = { name: f.name, online: false, far: true };
    (f.state === 'friend' ? out.friends : f.state === 'sent' ? out.sent : out.received).push(entry);
  }
  out.friends.sort((x, y) => Number(y.online) - Number(x.online) || x.name.localeCompare(y.name));
  return out;
}

// News since message `after`: the general chat, your private chats, and your friends
// `acc` (the account's row) lets the owner and the admins who handle reports hear of new bans
// for bad words in the game itself
async function poll(me, after, acc = null) {
  await db.run('UPDATE accounts SET last_seen = ? WHERE id = ?', Date.now(), me);
  after = Math.max(0, Number(after) || 0);
  // the rooms you're in have their own private chats
  const rc = await extraChannels(me);
  const roomLabel = new Map(rc.map((r) => [r.channel, r.label]));
  const inRooms = rc.length ? ` OR channel IN (${rc.map(() => '?').join(',')})` : '';
  const args = [`dm:${me}:%`, `dm:%:${me}`, `far:${me}:%`, ...rc.map((r) => r.channel)];
  // the first look shows the last few messages; after that, everything new
  const rows = after
    ? await db.all(`SELECT * FROM chat WHERE id > ? AND (channel = 'general' OR channel LIKE ? OR channel LIKE ? OR channel LIKE ?${inRooms}) ORDER BY id LIMIT 100`, after, ...args)
    : await db.all(`SELECT * FROM (SELECT * FROM chat WHERE channel = 'general' OR channel LIKE ? OR channel LIKE ? OR channel LIKE ?${inRooms} ORDER BY id DESC LIMIT 40) AS recent ORDER BY id`, ...args);
  const farNames = rows.some((r) => r.channel.startsWith('far:'))
    ? new Map((await db.all('SELECT name_lower, name FROM far_friends WHERE account_id = ?', me)).map((f) => [f.name_lower, f.name])) : null;
  const names = new Map();
  const messages = [];
  for (const r of rows) {
    let channel = 'general';
    if (r.channel.startsWith('dm:')) {
      const [, x, y] = r.channel.split(':').map(Number);
      const other = x === me ? y : x;
      if (!names.has(other)) names.set(other, await nameOf(other));
      channel = names.get(other) || '?';
    } else if (r.channel.startsWith('far:')) {
      const lower = r.channel.slice(`far:${me}:`.length);
      channel = farNames.get(lower) || lower;
    } else if (roomLabel.has(r.channel)) channel = roomLabel.get(r.channel);
    messages.push({ id: r.id, channel, from: r.from_name, mine: r.from_id === me, text: r.text, at: r.at });
  }
  const ann = await db.get("SELECT data FROM world_state WHERE key = 'announcement'");
  const a = ann ? JSON.parse(ann.data) : null;
  // gifts and pet orders from the realm's keepers, monster attacks, great beasts brought back (server/gifts.js)
  const world = await require('./gifts').forGame(me).catch(() => ({}));
  // (and the world bosses: who has risen, who is fighting, and a reward waiting for you)
  const bosses = await require('./worldbosses').forGame(me).catch(() => ({}));
  const watch = acc && require('./staff').access(acc)?.perms.includes('reports');
  const monitor = watch ? await require('./moderation').latest() : undefined;
  return { messages, monitor, rooms: rc.map((r) => r.label), announcement: a && a.until > Date.now() ? { text: a.text, at: a.at } : null, ...world, ...bosses, ...(await friends(me)) };
}

// Send to the general chat, or to a friend by username
async function send(me, body) {
  const acc = await db.get('SELECT id, username, email, email_verified, banned_until, muted_until FROM accounts WHERE id = ?', me);
  if (!acc) return { error: 'Please sign in again.' };
  if (acc.muted_until > Date.now()) return { error: `You can't chat right now (muted by the game's owner for ${Math.ceil((acc.muted_until - Date.now()) / 60000)} more minute(s)).` };
  // a strong bad word is a strike: the message isn't sent and the player is banned (server/moderation.js)
  const mod = await require('./moderation').check(acc, body.text, 'chat');
  if (mod.banned) return { error: mod.banned, banned: true };
  const said = mod.text;
  if (!said) return { error: 'Write something first.' };
  // those who have had the cults' call can't speak of it
  const text = await cults.censor(me, said);
  const now = Date.now();
  let channel = 'general';
  const room = body.to && (await extraChannels(me)).find((r) => r.label === body.to);
  let far = null;
  if (room) channel = room.channel;
  else if (body.to) {
    const row = await byName(body.to);
    far = !row && await farRow(me, body.to);
    if (far) {
      if (far.state !== 'friend') return { error: 'You can only send private messages to friends.' };
      channel = farChannel(me, far.name_lower);
    } else {
      if (!row || (await relation(me, row.id)) !== 'friend') return { error: 'You can only send private messages to friends.' };
      channel = S.dmChannel(me, row.id);
    }
  }
  // not too fast: the time of the last message is taken in the same step, so two at once can't both pass
  const gate = await db.run('UPDATE accounts SET last_sent = ? WHERE id = ? AND last_sent <= ?', now, me, now - S.SEND_GAP_MS);
  if (!gate.changes) return { error: 'Slow down a little.' };
  // a friend on another server: their server takes the message first (or it isn't sent)
  if (far) {
    const r = await tellFar(await meFor(me), { username: far.name, code: far.code }, 'say', { text });
    if (r.error) return r;
  }
  // a cult member who gives the cult away in chat is stripped of its powers and money
  await cults.checkChat(me, said);
  await db.run('INSERT INTO chat (channel, from_id, from_name, text, at) VALUES (?, ?, ?, ?, ?)', channel, me, await nameOf(me), text, now);
  // the general chat only keeps its most recent messages
  if (channel === 'general') await db.run("DELETE FROM chat WHERE channel = 'general' AND id <= (SELECT id FROM chat WHERE channel = 'general' ORDER BY id DESC LIMIT 1 OFFSET ?)", S.KEEP_MESSAGES);
  return { ok: true, ...(await poll(me, Number(body.after) || 0)) };
}

async function setPrivacy(me, body) {
  if (!S.PRIVACY[body.privacy]) return { error: 'Choose Public, Friends only or Private.' };
  const c = await characters.load(me);
  if (!c) return { error: 'No character yet.' };
  c.privacy = body.privacy;
  await characters.store(me, c);
  return { ok: true, privacy: c.privacy };
}

async function setPartyInvites(me, body) {
  if (!S.PARTY_INVITES[body.partyInvites]) return { error: 'Choose Anyone or Friends only.' };
  const c = await characters.load(me);
  if (!c) return { error: 'No character yet.' };
  c.partyInvites = body.partyInvites;
  await characters.store(me, c);
  return { ok: true, partyInvites: c.partyInvites };
}

async function setShareLocation(me, body) {
  if (!S.SHARE_LOCATION[body.shareLocation]) return { error: 'Choose My friends or Nobody.' };
  const c = await characters.load(me);
  if (!c) return { error: 'No character yet.' };
  c.shareLocation = body.shareLocation;
  await characters.store(me, c);
  return { ok: true, shareLocation: c.shareLocation };
}

// Your own marks on the world map (only you see them)
async function saveMarks(me, body) {
  if (!Array.isArray(body.marks) || body.marks.length > S.MAX_MAP_MARKS) return { error: `You can keep up to ${S.MAX_MAP_MARKS} marks.` };
  const c = await characters.load(me);
  if (!c) return { error: 'No character yet.' };
  c.mapMarks = S.cleanMarks(body.marks);
  await characters.store(me, c);
  return { ok: true, marks: c.mapMarks };
}

// Where your friends are right now, for your world map. Only friends (accepted both ways) who are in
// the game and who let their friends see them; a friend who chose Nobody is never sent.
async function friendSpots(me, now = Date.now()) {
  const P = require('../public/js/data/presence.mjs');
  const { whereIs } = require('./presence');
  const { caveById } = require('../public/js/data/depths.mjs');
  const rows = await db.all(`SELECT p.account_id, p.name, p.x, p.z, p.place, p.heading, c.data
      FROM friends f
      JOIN presence p ON p.account_id = CASE WHEN f.a = ? THEN f.b ELSE f.a END
      LEFT JOIN characters c ON c.account_id = p.account_id
      WHERE (f.a = ? OR f.b = ?) AND f.accepted = 1 AND p.at > ?`, me, me, me, now - P.GONE_MS);
  const spots = [];
  for (const r of rows) {
    let c = null;
    try { c = r.data ? JSON.parse(r.data) : null; } catch { /* unreadable save */ }
    if (!c || S.shareLocationOf(c) !== 'friends') continue;
    let x = r.x, z = r.z;
    // underground: the cave's mouth; in a building: the building's door; a Colosseum fight: not shown
    if (r.place.startsWith('cave:')) { const cv = caveById(r.place.slice(5)); if (!cv) continue; x = cv.place.x; z = cv.place.z; }
    else if (r.place.startsWith('in:')) { const m = /:(-?\d+),(-?\d+)$/.exec(r.place); if (m) { x = Number(m[1]); z = Number(m[2]); } }
    else if (r.place !== 'out') continue;
    spots.push({ name: r.name, character: c.name || null, x: Math.round(x), z: Math.round(z), heading: r.place === 'out' ? r.heading : null,
      where: whereIs(r.place, x, z), inside: r.place !== 'out' });
  }
  spots.sort((a, b) => a.name.localeCompare(b.name));
  return { ok: true, friends: spots };
}

module.exports = {
  setShareLocation, saveMarks, friendSpots,
  setPartyInvites, appraise, search, profile, request, respond, remove, friends, poll, send, setPrivacy, fromFar, farPlayer };
