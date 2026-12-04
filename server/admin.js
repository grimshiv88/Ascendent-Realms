// The admin board: the game owner can see every account and character, set a new password for a
// player who forgot theirs, sign an account out everywhere, or delete it.
// The owner is the accounts whose emails are listed in the ADMIN_EMAILS setting (comma-separated);
// the owner can give other accounts admin access with chosen permissions (see server/staff.js).
// Passwords are stored hashed, so nobody (admins included) can read them; they can only be replaced.
const db = require('./db');
const mail = require('./mail');
const { checkBirthdate, ageOf } = require('../public/js/data/birthdate.mjs');
const auth = require('./auth');
const { hashPassword, shownEmail } = auth;
// codes by email for giving admin access: only where the game can send emails (MAIL_SHOW_CODES: tests)
const codesOn = () => mail.ready() || process.env.MAIL_SHOW_CODES === '1';

const staff = require('./staff');
const presence = require('./presence');
const ST = require('../public/js/data/staff.mjs');
const T = require('../public/js/data/titles.mjs');
const adminEmails = staff.ownerEmails;
const isAdmin = staff.isOwner;

async function accounts() {
  const rows = await db.all(`
    SELECT a.id, a.email, a.username, a.created_at, a.birthdate, a.admin_perms, c.data, c.updated_at,
      (SELECT COUNT(*)::int FROM sessions s WHERE s.account_id = a.id) AS sessions,
      (SELECT COUNT(*)::int FROM lands l WHERE l.account_id = a.id) AS plots
    FROM accounts a LEFT JOIN characters c ON c.account_id = a.id
    ORDER BY a.id DESC`);
  return {
    accounts: rows.map((r) => {
      const c = r.data ? JSON.parse(r.data) : null;
      return {
        id: r.id, email: shownEmail(r.email), username: r.username, birthdate: r.birthdate || null, age: ageOf(r.birthdate), createdAt: r.created_at, lastPlayed: r.updated_at,
        signedIn: r.sessions > 0, plots: r.plots, admin: adminEmails().includes(r.email.toLowerCase()), staff: !!staff.staffOf(r),
        character: c && { name: c.name, race: c.race, cls: c.cls, form: c.form, level: c.level, coins: c.coins, exp: c.exp },
      };
    }),
  };
}

async function setPassword({ id, password }, me) {
  password = String(password || '');
  if (password.length < 8) return { error: 'The new password needs at least 8 characters.' };
  const row = await db.get('SELECT id, username FROM accounts WHERE id = ?', Number(id) || 0);
  if (!row) return { error: 'No such account.' };
  await db.run('UPDATE accounts SET password_hash = ? WHERE id = ?', await hashPassword(password), row.id);
  await db.run('DELETE FROM sessions WHERE account_id = ?', row.id); // sign them out everywhere
  await log(me, 'new password', row.username);
  return { ok: true, target: row.id };
}

// a player's birth date was typed wrong: the admin can set it (players can't change it themselves)
async function setBirthdate({ id, birthdate }, me) {
  const born = checkBirthdate(birthdate);
  if (born.error) return born;
  const row = await db.get('SELECT id, username, birthdate FROM accounts WHERE id = ?', Number(id) || 0);
  if (!row) return { error: 'No such account.' };
  await db.run('UPDATE accounts SET birthdate = ? WHERE id = ?', born.date, row.id);
  await log(me, 'birth date', row.username, `${row.birthdate || 'none'} → ${born.date}`);
  return { ok: true };
}

async function signOutEverywhere({ id }) {
  await db.run('DELETE FROM sessions WHERE account_id = ?', Number(id) || 0);
  return { ok: true };
}

async function remove({ id }, me) {
  const row = await db.get('SELECT id, email, username FROM accounts WHERE id = ?', Number(id) || 0);
  if (!row) return { error: 'No such account.' };
  if (row.id === me.id) return { error: 'You can\'t delete your own admin account from here.' };
  // the account's sessions, character and land go with it
  // everything that belongs to the account is removed with it (ON DELETE CASCADE)
  await db.run('DELETE FROM accounts WHERE id = ?', row.id);
  await require('./servers').release(row.email); // (the email is free to join a server again)
  await log(me, 'delete account', row.username || row.email);
  return { ok: true };
}


// ---------- the bigger admin board ----------
const characters = require('./characters');
const K = require('../public/js/data/kings.mjs');
const S = require('../public/js/data/social.mjs');
const B = require('../public/js/data/birth.mjs');
const { ITEMS } = require('../public/js/data/items.mjs');
const { PLACES, toWorld } = require('../public/js/data/world-layout.mjs');
const G = require('../public/js/data/game-data.mjs');
const { SKILLS, SKILL_CATEGORIES, SKILL_RANKS, skillCategory, skillPower, skillClasses, SKILL_SHAPES } = require('../public/js/data/skills.mjs');
const { SPELLS, spellRank, spellCategory, spellText, KIND_TEXT } = require('../public/js/data/spells.mjs');
const { fitsElement } = require('../public/js/data/elements.mjs');
const U = require('../public/js/data/unique.mjs');
const DS = require('../public/js/data/descriptions.mjs');
const P = require('../public/js/data/citypass.mjs');
const cults = require('./cults');
const artifacts = require('./artifacts');
const { settleBag } = require('../public/js/data/artifacts.mjs');
const { duelStats } = require('../public/js/data/arena.mjs');
const CU = require('../public/js/data/cults.mjs');

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);
const int = (v, min, max) => { const n = num(v); return n !== null && Number.isInteger(n) && n >= min && n <= max ? n : null; };
const short = (v, n) => String(v ?? '').trim().slice(0, n);

// Every change made here is written down, so the owner can always see what was done and when
// (a line written while a board request runs gets that request's Undo: server/adminundo.js)
async function log(me, action, target, detail) {
  const r = await db.run('INSERT INTO admin_log (at, admin, action, target, detail) VALUES (?, ?, ?, ?, ?) RETURNING id', Date.now(), me?.username || '?', action, target || null, detail || null);
  if (r.rows?.[0]) require('./adminundo').logged(r.rows[0].id);
}
const accountById = (id) => db.get('SELECT id, username, email FROM accounts WHERE id = ?', int(id, 1, 2e9) || 0);

// The numbers at the top of the board
async function stats() {
  const now = Date.now();
  const r = await db.get(`SELECT
      (SELECT COUNT(*)::int FROM accounts) AS accounts,
      (SELECT COUNT(*)::int FROM characters) AS characters,
      (SELECT COUNT(*)::int FROM presence WHERE at > ?) AS online,
      (SELECT COUNT(*)::int FROM characters WHERE updated_at > now() - interval '24 hours') AS today,
      (SELECT COUNT(*)::int FROM accounts WHERE banned_until = -1 OR banned_until > ?) AS banned,
      (SELECT COUNT(*)::int FROM reports WHERE NOT done) AS reports,
      (SELECT COUNT(*)::int FROM moderation WHERE NOT seen) AS strikes`, now - require('../public/js/data/presence.mjs').GONE_MS, now);
  return { stats: r };
}

// One player's full card: the account and everything about the character
async function player({ id }) {
  const a = await db.get(`SELECT a.id, a.username, a.email, a.email_verified, a.created_at, a.last_seen, a.banned_until, a.ban_reason, a.muted_until, a.country, a.birthdate, a.admin_perms, a.gender,
      c.data, c.updated_at,
      (SELECT COUNT(*)::int FROM lands l WHERE l.account_id = a.id) AS plots,
      (SELECT COUNT(*)::int FROM cave_owners v WHERE v.account_id = a.id) AS caves,
      (SELECT COUNT(*)::int FROM city_homes h WHERE h.account_id = a.id) AS homes
    FROM accounts a LEFT JOIN characters c ON c.account_id = a.id WHERE a.id = ?`, int(id, 1, 2e9) || 0);
  if (!a) return { error: 'No such account.' };
  const c = a.data ? JSON.parse(a.data) : null;
  const now = Date.now();
  return {
    player: {
      id: a.id, username: a.username, email: shownEmail(a.email), createdAt: a.created_at, lastPlayed: a.updated_at, country: a.country || null, gender: a.gender || null,
      online: now - (a.last_seen || 0) < S.ONLINE_MS,
      banned: a.banned_until === -1 || a.banned_until > now ? { until: a.banned_until, reason: a.ban_reason || '' } : null,
      muted: a.muted_until > now ? { until: a.muted_until } : null,
      owner: staff.isOwner(a), staff: staff.staffOf(a),
      owns: { plots: a.plots, caves: a.caves, homes: a.homes },
      character: c && {
        name: c.name, race: c.race, cls: c.cls, form: c.form, level: c.level, exp: c.exp, coins: c.coins, ...health(c),
        stats: c.stats, unspentPoints: c.unspentPoints, downUntil: Number(c.downUntil) > Date.now() ? c.downUntil : null, downBy: c.downBy || null, deathWaitOff: !!c.deathWaitOff, injury: c.injury || null, location: c.location || null,
        inventory: (c.inventory || []).map((s) => ({ ...s, name: ITEMS[s.id]?.name || s.id, icon: ITEMS[s.id]?.icon || '' })),
        equipped: c.equipped || {}, uniqueSkill: c.uniqueSkill || null, child: B.isChild(c) ? { age: Math.floor(B.ageOf(c) * 10) / 10 } : null,
        skills: c.skills || [], spells: c.spells || [], pact: c.pact || null, elements: c.elements || [], extraHp: c.extraHp || 0,
        cityAccess: c.cityAccess || null, cityPass: P.cityPass(c), lives: c.lives || 1,
        titles: T.earnedTitles(c), worn: T.wornTitles(c).map((t) => t.id),
      },
      pastLives: await pastLives(a.id),
      pets: c ? await gifts.pets(c) : [],
      petOrders: await gifts.petOrders(a.id),
      leads: c ? CU.leads(await cultsState(), c.name) : null,
    },
  };
}
// HP and SP as the player's game shows them: now and full. The game saves its full numbers (gear and
// titles included); until it has, after an admin change, they are worked out here from level, stats
// and training. No HP saved (null) means full.
function health(c) {
  const d = duelStats(c), full = G.derivedStats(c.stats || {}, c.level || 1, c.trained || {}, c.extraHp || 0);
  const maxHp = c.maxHp || d.hp, maxSp = c.maxSp || full.sp;
  return { hp: Math.min(c.hp ?? maxHp, maxHp), maxHp, sp: Math.min(c.sp ?? maxSp, maxSp), maxSp };
}
// a change to the body (level, stats, race, class, extra HP) heals to its new full HP and SP
const refill = (c) => { c.hp = null; c.sp = null; delete c.maxHp; delete c.maxSp; };
const cultsState = async () => { const r = await db.get("SELECT data FROM world_state WHERE key = 'cults'"); return r ? JSON.parse(r.data) : { leaders: {} }; };

// ---------- past lives ----------
// A character an admin set aside is kept whole. The admins can read them, change
// one, and bring the player back to it.
const lifeSummary = (r) => { const c = JSON.parse(r.data); return { id: r.id, at: r.at, cause: r.cause, name: c.name, race: c.race, cls: c.cls, level: c.level, coins: c.coins, unique: c.uniqueSkill ? `${c.uniqueSkill.name} (${c.uniqueSkill.rank})` : null }; };
async function pastLives(accountId) {
  const rows = await db.all('SELECT id, at, cause, data FROM past_lives WHERE account_id = ? ORDER BY id DESC LIMIT 50', accountId);
  const fell = await db.get('SELECT data FROM fallen WHERE account_id = ?', accountId);
  return { lives: rows.map(lifeSummary), passedOn: fell ? JSON.parse(fell.data) : null };
}
// body: { id (account), life (past life id), name, level, coins, race, cls }
async function editPastLife(body, me) {
  const acc = await accountById(body.id);
  const row = acc && await db.get('SELECT id, data FROM past_lives WHERE id = ? AND account_id = ?', int(body.life, 1, 2e9) || 0, acc.id);
  if (!row) return { error: 'No such earlier character.' };
  const c = JSON.parse(row.data);
  const said = [];
  const r = changeCharacter(c, body, said);
  if (r?.error) return r;
  if (!said.length) return { error: 'Nothing to change.' };
  await db.run('UPDATE past_lives SET data = ? WHERE id = ?', JSON.stringify(c), row.id);
  await log(me, 'edit earlier character', acc.username, `${c.name}: ${said.join(', ')}`);
  return { ok: true, ...(await player({ id: acc.id })) };
}
// Bring a player back to a past life: it becomes their character again (with at least one life),
// and the life they have now is kept among the past lives, so it can be brought back too.
async function restoreLife(body, me) {
  const acc = await accountById(body.id);
  const row = acc && await db.get('SELECT id, data FROM past_lives WHERE id = ? AND account_id = ?', int(body.life, 1, 2e9) || 0, acc.id);
  if (!row) return { error: 'No such earlier character.' };
  const back = JSON.parse(row.data);
  const now = await characters.load(acc.id);
  back.adminRev = Math.max(back.adminRev || 0, now?.adminRev || 0);
  markChange(back, `brought you back to a earlier character: ${back.name}, level ${back.level}`, true);
  back.downUntil = null;
  refill(back); back.injury = null;
  delete back.tuning;
  await db.tx(async (t) => {
    if (now) await t.run('INSERT INTO past_lives (account_id, at, cause, data) VALUES (?, ?, ?, ?)', acc.id, Date.now(), 'set aside by an admin', JSON.stringify(now));
    await t.run('DELETE FROM past_lives WHERE id = ?', row.id);
    await t.run('DELETE FROM fallen WHERE account_id = ?', acc.id);
    await t.run('INSERT INTO characters (account_id, data) VALUES (?, ?) ON CONFLICT (account_id) DO UPDATE SET data = excluded.data, updated_at = now()', acc.id, JSON.stringify(back));
  });
  await presence.adminChanged(acc.id, back.adminRev);
  await log(me, 'return to earlier character', acc.username, `${back.name}, Lv ${back.level} ${back.race} ${back.cls}`);
  return { ok: true, ...(await player({ id: acc.id })) };
}

// ---------- the two sects ----------
// body: { side: 'dark'|'light', id (account, or none to take the title away) }
async function appointLeader(body, me) {
  const side = body.side === 'dark' ? 'dark' : body.side === 'light' ? 'light' : null;
  if (!side) return { error: 'Which faction?' };
  if (!body.id) {
    const r = await cults.appoint(side, null);
    if (r.error) return r;
    await log(me, 'remove faction leader', r.before, side === 'dark' ? 'Shadow faction' : 'Dawn faction');
    return { ok: true, leaders: await cults.leaders() };
  }
  const acc = await accountById(body.id);
  const c = acc && await characters.load(acc.id);
  if (!c) return { error: 'This account has no character.' };
  if (B.isChild(c)) return { error: 'A child can\'t lead a faction.' };
  const r = await cults.appoint(side, c.name);
  if (r.error) return r;
  // they serve that side now: the dark pact (spells, dark and stronger), or the Light with its Book
  await editCharacter(acc.id, (ch) => {
    ch.pact = side === 'dark' ? 'dark' : 'holy';
    if (side === 'light' && !(ch.inventory || []).some((x) => x.id === 'dawn_book') && ITEMS.dawn_book) (ch.inventory ||= []).push({ id: 'dawn_book', n: 1 });
    return { note: side === 'dark' ? 'made you leader of the Shadow faction (Shadow Side)' : 'made you leader of the Dawn faction (Order of the Dawn)' };
  });
  await log(me, 'appoint faction leader', acc.username, `${side === 'dark' ? 'Shadow faction (Shadow Side)' : 'Dawn faction (Order of the Dawn)'}${r.before ? `, replacing ${r.before}` : ''}`);
  return { ok: true, leaders: await cults.leaders(), ...(await player({ id: acc.id })) };
}

// ---------- health and healing numbers ----------
async function tuning() { return { tuning: await characters.tuning(), defaults: G.TUNING_DEFAULT }; }
async function setTuning(body, me) {
  const t = G.cleanTuning(body);
  await db.run("INSERT INTO world_state (key, data) VALUES ('tuning', ?) ON CONFLICT(key) DO UPDATE SET data = excluded.data", JSON.stringify(t));
  await log(me, 'health numbers', null, `base HP ${t.hpBase}, +${t.hpPerLevel} HP a level, heals +${t.healPerLevel}% a level`);
  return { ok: true, tuning: t, defaults: G.TUNING_DEFAULT };
}

// ---------- the wait after a death (data/life.mjs) ----------
// Switched off for everyone, and the players it is switched off for one by one
async function deathWait() {
  const rows = await db.all('SELECT a.id, a.username, c.data FROM characters c JOIN accounts a ON a.id = c.account_id');
  const offFor = rows.map((r) => ({ id: r.id, username: r.username, c: JSON.parse(r.data) })).filter((x) => x.c.deathWaitOff)
    .map((x) => ({ id: x.id, username: x.username, name: x.c.name }));
  return { off: await characters.deathWaitAllOff(), offFor };
}
// body: { off }. Switching it off also stands up everyone who is waiting now. Returns the ids woken.
async function setDeathWait(body, me) {
  const off = !!body.off;
  await db.run("INSERT INTO world_state (key, data) VALUES ('death_wait', ?) ON CONFLICT(key) DO UPDATE SET data = excluded.data", JSON.stringify({ off }));
  const woken = [];
  if (off) {
    const now = Date.now();
    const rows = await db.all('SELECT account_id, data FROM characters');
    for (const r of rows) {
      if (!(Number(JSON.parse(r.data).downUntil) > now)) continue;
      const e = await editCharacter(r.account_id, (c) => { c.downUntil = null; return { said: 'the death wait was switched off: you may play again' }; });
      if (e.ok) woken.push(r.account_id);
    }
  }
  await log(me, off ? 'death wait off for everyone' : 'death wait back on for everyone', null, woken.length ? `${woken.length} woken` : '');
  return { ok: true, woken, ...(await deathWait()) };
}

// ---------- skills ----------
// Every Unique Skill held in the world, by kind (defence to attack), highest rank first
async function skillsBoard() {
  const rows = await db.all('SELECT a.id, a.username, c.data FROM characters c JOIN accounts a ON a.id = c.account_id');
  const held = rows.map((r) => { const c = JSON.parse(r.data); return { id: r.id, username: r.username, name: c.name, level: c.level || 1, u: c.uniqueSkill }; }).filter((x) => x.u?.name);
  return {
    categories: SKILL_CATEGORIES.map((k) => ({
      ...k,
      uniques: held.filter((x) => (U.UNIQUE_CATEGORY[U.uniqueByName(x.u.name)?.kind || x.u.kind] || 'attack') === k.id)
        .sort((a, b) => U.byRank(a.u, b.u) || b.level - a.level)
        .map((x) => { const u = U.uniqueByName(x.u.name); return { id: x.id, username: x.username, name: x.name, level: x.level, skill: x.u.name, rank: U.rankOf(x.u), element: x.u.element || u?.element || '', kind: u?.kind || x.u.kind || '', fit: u?.fit || x.u.fit || '' }; }),
      skills: Object.values(SKILLS).filter((sk) => skillCategory(sk) === k.id).sort((a, b) => skillPower(b) - skillPower(a)).map((sk) => ({ id: sk.id, name: sk.name, icon: sk.icon, text: sk.text })),
    })),
  };
}

// The changes the board can make to a character (alive, or a past life). Pushes what changed onto
// `said`; returns { error } when something is wrong.
const GROWN_LEVEL = 10; // (an admin raising a child to this level ends their childhood)
function changeCharacter(c, body, said) {
  if (body.name != null) { const v = short(body.name, 24); if (!v) return { error: 'Type a name.' }; said.push(`name ${c.name} → ${v}`); c.name = v; }
  if (body.level != null) {
    const v = int(body.level, 1, 10000);
    if (v === null) return { error: 'Level is 1 to 10000.' };
    // raising the level brings the Stat Points of every level gained (3 a level, 10 at key levels);
    // lowering it takes nothing back
    const pts = v > (c.level || 1) ? G.pointsForLevels(c.level || 1, v) : 0;
    said.push(`level ${c.level} → ${v}${pts ? ` (+${pts} Stat Points)` : ''}`);
    c.unspentPoints = (c.unspentPoints || 0) + pts;
    c.level = v; c.exp = 0;
    refill(c);
    // (Mohammed: a child raised to level 10 or more is grown: made 7, so the Ceremony comes next)
    if (v >= GROWN_LEVEL && B.isChild(c)) { endChildhood(c); said.push('childhood skipped (Ceremony next)'); }
  }
  if (body.coins != null) { const v = int(body.coins, 0, 1e12); if (v === null) return { error: 'Coins must be a whole number, 0 or more.' }; said.push(`coins ${c.coins} → ${v}`); c.coins = v; }
  // the death wait for this one player: switched off (they rise at once after any death) or back on
  if (body.deathWaitOff != null && !!body.deathWaitOff !== !!c.deathWaitOff) {
    if (body.deathWaitOff) c.deathWaitOff = true; else delete c.deathWaitOff;
    said.push(body.deathWaitOff ? 'death wait switched off for them' : 'death wait back on for them');
  }
  if ((body.wake === true || c.deathWaitOff) && Number(c.downUntil) > Date.now()) { said.push('woken from the wait after a death'); c.downUntil = null; }
  if (body.race != null && body.race !== c.race) {
    if (!G.RACES[body.race]) return { error: 'No such race.' };
    const from = c.race;
    G.changeRace(c, body.race);
    refill(c);
    said.push(`race ${from} → ${body.race}`);
  }
  if (body.cls != null && body.cls !== c.cls) {
    if (!G.CLASSES[body.cls] || body.cls === 'child') return { error: 'No such class.' };
    const from = c.cls;
    if (c.cls === 'child') { if (!G.growUp(c, body.cls)) return { error: 'That class can\'t be given.' }; }
    else G.changeClass(c, body.cls);
    refill(c);
    said.push(`class ${from} → ${body.cls}`);
  }
  return null;
}

// Players only get skills and spells of their own element (data/elements.mjs). An admin can give one
// outside it on purpose (`anyElement`): it is then kept in c.elementWaived, so the game lets them keep it.
// True when it is outside and not meant to be.
function outside(c, id, el, anyElement, said) {
  if (fitsElement(c, el)) return false;
  if (!anyElement) return true;
  c.elementWaived = [...new Set([...(c.elementWaived || []), id])];
  said.push(`(${el}, outside their element, given on purpose)`);
  return false;
}
// One id and/or a list of ids, without repeats (at most 50 in one save)
const several = (one, many) => [...new Set([one, ...(Array.isArray(many) ? many : [])].filter((x) => typeof x === 'string' && x))].slice(0, 50);
// The rest of the admins' powers over one character (see edit)
function morePowers(c, body, said) {
  const r = changeCharacter(c, { name: body.rename, level: body.level, race: body.race, cls: body.cls, wake: body.wake, deathWaitOff: body.deathWaitOff }, said);
  if (r?.error) return r;
  if (body.extraHp != null) { const v = int(body.extraHp, 0, 1e9); if (v === null) return { error: 'Extra HP must be 0 or more.' }; said.push(`extra HP ${c.extraHp || 0} → ${v}`); c.extraHp = v; refill(c); }
  if (body.cityAccess !== undefined) {
    const v = body.cityAccess || null;
    if (v !== null && !P.PASS_ORDER.includes(v)) return { error: 'No such ring of the city.' };
    said.push(`city pass granted: ${v ? P.PASS_NAME[v] : 'none'}`);
    c.cityAccess = v;
  }
  // several at once (the board picks them, then saves them together); all or none, so a refused one
  // leaves the others ungiven and the board says why
  const waive = (id) => body.anyElement === true || (Array.isArray(body.anyElement) && body.anyElement.includes(id));
  for (const id of several(body.addSkill, body.addSkills)) {
    if (!SKILLS[id]) return { error: 'No such skill.' };
    c.skills ||= [];
    if (c.skills.includes(id)) return { error: `They know ${SKILLS[id].name} already.` };
    if (outside(c, id, SKILLS[id].el, waive(id), said)) return { error: `${SKILLS[id].name} is ${SKILLS[id].el}, not one of their elements.` };
    c.skills.push(id);
    c.skillBar ||= [];
    if (c.skillBar.length < 6) c.skillBar.push({ id, key: null });
    said.push(`gave skill ${SKILLS[id].name}`);
  }
  if (body.removeSkill) {
    if (!(c.skills || []).includes(body.removeSkill)) return { error: 'They don\'t know that skill.' };
    c.skills = c.skills.filter((x) => x !== body.removeSkill);
    c.elementWaived = (c.elementWaived || []).filter((x) => x !== body.removeSkill);
    c.skillBar = (c.skillBar || []).filter((b) => b.id !== body.removeSkill);
    said.push(`took skill ${SKILLS[body.removeSkill]?.name || body.removeSkill}`);
  }
  for (const id of several(body.addSpell, body.addSpells)) {
    if (!SPELLS[id]) return { error: 'No such element art.' };
    c.spells ||= [];
    if (c.spells.includes(id)) return { error: `They know ${SPELLS[id].name} already.` };
    if (outside(c, id, SPELLS[id].element, waive(id), said)) return { error: `${SPELLS[id].name} is ${SPELLS[id].element}, not one of their elements.` };
    c.spells.push(id);
    said.push(`gave element art ${SPELLS[id].name}`);
  }
  if (body.removeSpell) {
    c.spells = (c.spells || []).filter((x) => x !== body.removeSpell);
    c.elementWaived = (c.elementWaived || []).filter((x) => x !== body.removeSpell);
    said.push(`took element art ${SPELLS[body.removeSpell]?.name || body.removeSpell}`);
  }
  // titles (data/titles.mjs): a given title is held whatever the deeds; a taken one is not, even if earned
  for (const id of several(body.giveTitle, body.giveTitles)) {
    const t = T.TITLES[id];
    if (!t) return { error: 'No such title.' };
    if (T.holdsTitle(c, t.id)) return { error: `They hold the title ${t.name} already.` };
    c.titlesTaken = (c.titlesTaken || []).filter((x) => x !== t.id);
    if (!T.holdsTitle(c, t.id)) c.titlesGiven = [...(c.titlesGiven || []), t.id];
    c.titles = T.earnedTitles(c);
    said.push(`gave title ${t.name}`);
  }
  if (body.takeTitle) {
    const t = T.TITLES[body.takeTitle];
    if (!t || !T.holdsTitle(c, t.id)) return { error: 'They don\'t hold that title.' };
    c.titlesGiven = (c.titlesGiven || []).filter((x) => x !== t.id);
    c.titlesTaken = [...new Set([...(c.titlesTaken || []), t.id])];
    c.titles = T.earnedTitles(c);
    said.push(`took title ${t.name}`);
  }
  if (body.unique) {
    const u = U.uniqueByName(body.unique.name);
    if (!u) return { error: 'No Unique Skill has that name. Pick one from the list as you type.' };
    const rank = u.kind === 'appraise' ? U.APPRAISAL.rank : U.UNIQUE_RANKS.includes(body.unique.rank) ? body.unique.rank : U.rankOf(c.uniqueSkill);
    const before = c.uniqueSkill ? `${c.uniqueSkill.name} (${c.uniqueSkill.rank})` : 'none';
    c.uniqueSkill = { ...U.uniqueSlot({ ...u, rank }), born: rank, raised: 0 };
    said.push(`Unique Skill ${before} → ${u.name} (${rank})`);
  }
  return null;
}

// What the board can give: every item, and every named place to send someone to
function catalogue() {
  return {
    items: Object.entries(ITEMS).filter(([, it]) => !it.artifact).map(([id, it]) => ({ id, name: it.name, icon: it.icon || '', kind: it.kind })).sort((x, y) => x.name.localeCompare(y.name)),
    places: PLACES.map((p) => ({ id: p.id, name: p.name, city: !!p.city })),
    races: Object.keys(K.CASTLES),
    allRaces: Object.entries(G.RACES).map(([id, r]) => ({ id, name: r.name, side: r.side })),
    classes: Object.entries(G.CLASSES).filter(([id]) => id !== 'child').map(([id, k]) => ({ id, name: k.name })),
    rings: P.PASS_ORDER.map((id) => ({ id, name: P.PASS_NAME[id] })),
    categories: SKILL_CATEGORIES,
    ranks: SKILL_RANKS.map((r) => ({ id: r.id, name: r.name, from: r.from })),
    shapes: SKILL_SHAPES,
    spellShapes: KIND_TEXT,
    skills: Object.values(SKILLS).map((sk) => ({ id: sk.id, name: sk.name, icon: sk.icon, category: skillCategory(sk), power: skillPower(sk), rank: sk.rank,
      classes: skillClasses(sk), general: (sk.cls || []).includes('any'), element: sk.el && sk.el !== 'Steel' && sk.el !== 'Gold' ? sk.el : '', shape: sk.type, magic: !!sk.magic, sp: sk.sp, cd: sk.cd, text: sk.text, desc: sk.desc || '' })),
    spells: Object.values(SPELLS).map((sp) => ({ id: sp.id, name: sp.name, element: sp.element, level: sp.level, rank: spellRank(sp), category: spellCategory(sp), shape: sp.kind, sp: sp.sp, cd: sp.cd, text: spellText(sp), desc: sp.desc || '' })),
    titles: T.TITLE_LIST.map((t) => ({ id: t.id, name: t.name, how: t.how, kind: t.kind, bonus: T.bonusText(t.bonus) })),
    uniqueRanks: U.UNIQUE_RANKS,
    uniques: [U.APPRAISAL.name, ...U.UNIQUE_SKILLS.map((u) => u.name)],
    // every Unique Skill as [name, power kind, element, class it suits], for the filtered picker
    uniqueList: [U.APPRAISAL, ...U.UNIQUE_SKILLS].map((u) => [u.name, u.kind, u.element || '', u.fit || '']),
    uniqueKinds: U.UNIQUE_KIND_NAMES,
    uniqueCategory: U.UNIQUE_CATEGORY,
    // the parts every Unique Skill's description is written from (data/descriptions.mjs); the board
    // writes them out itself, as sending thousands of finished ones would be slow
    uniqueDesc: { made: DS.UNIQUE_DESC, elements: DS.UNIQUE_ELEMENT_LOOK, words: DS.UNIQUE_WORD_LOOK, kinds: DS.UNIQUE_KIND_USE },
  };
}

// A change the owner made is marked (adminRev) with a line for the player (adminNotes). A game that is
// open with the older copy doesn't save over it: it takes the change in where the player stands, shows
// them the line, and plays on (see adminTake in public/js/main.js). `moved`: put somewhere else.
// `land`: their land changed (the game loads everyone's land, caves, houses and charts again).
function markChange(c, note, moved = false, land = false) {
  c.adminRev = (c.adminRev || 0) + 1;
  c.adminNotes = [...(c.adminNotes || []), { rev: c.adminRev, text: String(note || '').slice(0, 300), ...(moved ? { moved: true } : {}), ...(land ? { land: true } : {}) }].slice(-10);
}
// Change a character; `fn` changes it and returns { said, note?, moved?, land? } (or { error })
async function editCharacter(id, fn) {
  const acc = await accountById(id);
  if (!acc) return { error: 'No such account.' };
  const c = await characters.load(acc.id);
  if (!c) return { error: 'This account has no character.' };
  const r = fn(c);
  if (r?.error) return r;
  markChange(c, r?.note || r?.said, !!r?.moved, !!r?.land);
  await characters.store(acc.id, c);
  await presence.adminChanged(acc.id, c.adminRev);
  return { ok: true, acc, said: r?.said || '' };
}

// body: { id, coins, addCoins, level, exp, stat: {key, value}, points, spread (a SPREAD_PLANS id), addItem: {id, n}, removeItem: {index, n}, heal, lives,
//   rename, race, cls, extraHp, cityAccess, addSkill(s), removeSkill, addSpell(s), removeSpell,
//   anyElement (true, or the ids given outside their element on purpose), unique: {name, rank}, giveTitle(s), takeTitle }
async function edit(body, me) {
  const said = [];
  const r = await editCharacter(body.id, (c) => {
    if (body.coins != null) { const v = int(body.coins, 0, 1e12); if (v === null) return { error: 'Coins must be a whole number, 0 or more.' }; said.push(`coins ${c.coins} → ${v}`); c.coins = v; }
    if (body.addCoins != null) { const v = int(body.addCoins, -1e12, 1e12); if (v === null) return { error: 'Bad number of coins.' }; const to = Math.max(0, (c.coins || 0) + v); said.push(`coins ${c.coins} → ${to}`); c.coins = to; }
    if (body.exp != null) { const v = int(body.exp, 0, 1e12); if (v === null) return { error: 'Bad EXP.' }; said.push(`EXP ${c.exp} → ${v}`); c.exp = v; }
    if (body.points != null) { const v = int(body.points, 0, 1e6); if (v === null) return { error: 'Bad Stat Points.' }; said.push(`unspent points ${c.unspentPoints || 0} → ${v}`); c.unspentPoints = v; }
    if (body.stat) {
      const k = String(body.stat.key || ''), v = int(body.stat.value, 0, 1e6);
      if (!c.stats || !(k in c.stats) || v === null) return { error: 'Choose a stat and a number.' };
      said.push(`${k} ${c.stats[k]} → ${v}`); c.stats[k] = v; refill(c);
    }
    const more = morePowers(c, body, said);
    if (more?.error) return more;
    // spread all their unspent Stat Points by a plan (after any level raise above, so the new ones count)
    if (body.spread != null) {
      if (!G.SPREAD_PLANS[body.spread]) return { error: 'No such way to spread points.' };
      const n = c.unspentPoints || 0;
      if (n > 0) {
        const add = G.spreadPoints(c, n, body.spread);
        for (const k of G.MAIN_STATS) c.stats[k] = (c.stats[k] || 0) + add[k];
        c.unspentPoints = 0;
        said.push(`${n} Stat Points spread (${G.SPREAD_PLANS[body.spread].name}): ${G.MAIN_STATS.map((k) => `${k} +${add[k]}`).join(', ')}`);
      }
    }
    if (body.heal) { c.injury = null; c.hp = null; c.fatigue = 0; said.push('healed (HP full, bones mended, rested)'); }
    if (body.addItem) {
      const n = int(body.addItem.n ?? 1, 1, 1e6);
      const it = ITEMS[body.addItem.id];
      if (!it || n === null) return { error: 'Choose an item and how many.' };
      if (it.artifact) return { error: 'An artifact is given from the Artifacts list on the World tab.' };
      c.inventory ||= [];
      const gear = it.kind === 'weapon' || it.kind === 'armour';
      if (gear) {
        if (c.inventory.length + n > 60) return { error: 'The bag would be over 60 slots.' };
        for (let i = 0; i < n; i++) c.inventory.push({ id: body.addItem.id, n: 1, uid: `g${Date.now().toString(36)}${i.toString(36)}${Math.random().toString(36).slice(2, 6)}` });
      } else {
        const stack = c.inventory.find((s) => s.id === body.addItem.id && !s.uid);
        if (stack) stack.n += n; else { if (c.inventory.length >= 60) return { error: 'The bag is full (60 slots).' }; c.inventory.push({ id: body.addItem.id, n }); }
      }
      said.push(`gave ${n} × ${it.name}`);
    }
    if (body.removeItem) {
      const i = int(body.removeItem.index, 0, 59);
      const s = i !== null && c.inventory?.[i];
      if (!s) return { error: 'That bag slot is empty.' };
      if (ITEMS[s.id]?.artifact) return { error: 'An artifact is taken back from the Artifacts list on the World tab.' };
      const n = Math.min(s.n, int(body.removeItem.n ?? s.n, 1, 1e6) || s.n);
      s.n -= n;
      if (s.n <= 0) {
        c.inventory.splice(i, 1);
        for (const [slot, uid] of Object.entries(c.equipped || {})) if (uid && uid === s.uid) c.equipped[slot] = null;
      }
      said.push(`took ${n} × ${ITEMS[s.id]?.name || s.id}`);
    }
    if (!said.length) return { error: 'Nothing to change.' };
    return { said: said.join(', ') };
  });
  if (r.error) return r;
  await log(me, 'edit', r.acc.username, r.said);
  return { ok: true, ...(await player({ id: r.acc.id })) };
}

// Send a character to a named place, to exact map coordinates (metres: X east, Z south, as under the
// minimap), or to another player (body.toPlayer: their account id or username). To a player: where
// they stand right now out in the open, or, when they are in a cave, a Gate or a building (or not
// playing), the spot their game last saved: the cave's or Gate's mouth, or the building's door. Never
// inside walls or underground: the moved player's game puts them on the ground there (world.moveTo).
async function move(body, me) {
  let to;
  if (body.toPlayer != null && body.toPlayer !== '') {
    const want = String(body.toPlayer).trim();
    const t = await db.get('SELECT id, username FROM accounts WHERE id = ? OR LOWER(username) = LOWER(?)', int(want, 1, 2e9) || 0, want);
    if (!t) return { error: `No player called ${want}.` };
    if (t.id === int(body.id, 1, 2e9)) return { error: 'That is the same player.' };
    const tc = await characters.load(t.id);
    if (!tc) return { error: `${t.username} has no character.` };
    const here = await presence.standing(t.id);
    const at = here || (Number.isFinite(tc.location?.x) && Number.isFinite(tc.location?.z) ? tc.location : null);
    if (!at) return { error: `${t.username} has never been in the world yet.` };
    to = { area: presence.whereIs('out', at.x, at.z), x: at.x, z: at.z, by: tc.name || t.username, live: !!here };
  } else if (body.place) {
    const p = PLACES.find((x) => x.id === body.place);
    if (!p) return { error: 'No such place.' };
    to = { area: p.name, ...toWorld(p.px, p.py) };
  } else {
    const x = num(body.x), z = num(body.z);
    if (x === null || z === null || Math.abs(x) > 1e6 || Math.abs(z) > 1e6) return { error: 'Type the X and Z where they should go.' };
    to = { area: short(body.area, 40) || presence.whereIs('out', x, z), x, z };
  }
  const x = Math.round(to.x * 100) / 100, z = Math.round(to.z * 100) / 100;
  const id = int(body.id, 1, 2e9);
  const r = await editCharacter(id, (c) => {
    c.location = { ...(c.location || {}), area: to.area, x, y: 0, z };
    presence.hooks.relocate?.(id, x, z); // (the live world has them there before their game hears of it)
    const there = to.by ? `${to.by}${to.live ? '' : ' (where they last were)'}, ${to.area}` : to.area;
    return { said: `to ${there} (X ${Math.round(x)}, Z ${Math.round(z)})`, note: `moved you to ${to.by ? `${to.by}, ` : ''}${to.area}`, moved: true };
  });
  if (r.error) return r;
  await log(me, 'move', r.acc.username, r.said);
  return { ok: true, said: r.said, ...(await player({ id: r.acc.id })) };
}

// Ban for some days (or forever), with a reason the player is shown; signs them out everywhere
async function ban(body, me) {
  const acc = await accountById(body.id);
  if (!acc) return { error: 'No such account.' };
  if (acc.id === me.id) return { error: 'You can\'t ban yourself.' };
  if (body.lift) {
    await db.run('UPDATE accounts SET banned_until = 0, ban_reason = NULL WHERE id = ?', acc.id);
    await log(me, 'unban', acc.username);
    return { ok: true, ...(await player({ id: acc.id })) };
  }
  const days = body.forever ? -1 : int(body.days, 1, 3650);
  if (days === null) return { error: 'Choose how many days, or forever.' };
  // an admin the owner made can ban only for as many days as the owner allowed them, and never forever
  const mine = staff.access(me);
  if (!mine?.owner && (days === -1 || days > (mine?.banDays || 0))) return { error: `You can ban for ${mine?.banDays || 0} day(s) at most. Only the owner can ban for longer or forever.` };
  const reason = short(body.reason, 200);
  if (!reason) return { error: 'Write the reason. The player will see it.' };
  const until = days === -1 ? -1 : Date.now() + days * 86400000;
  await db.run('UPDATE accounts SET banned_until = ?, ban_reason = ? WHERE id = ?', until, reason, acc.id);
  await db.run('DELETE FROM sessions WHERE account_id = ?', acc.id);
  await log(me, 'ban', acc.username, `${days === -1 ? 'forever' : `${days} day(s)`}: ${reason}`);
  return { ok: true, ...(await player({ id: acc.id })) };
}

async function mute(body, me) {
  const acc = await accountById(body.id);
  if (!acc) return { error: 'No such account.' };
  const minutes = body.lift ? 0 : int(body.minutes, 1, 525600);
  if (minutes === null) return { error: 'Choose for how long.' };
  await db.run('UPDATE accounts SET muted_until = ? WHERE id = ?', minutes ? Date.now() + minutes * 60000 : 0, acc.id);
  await log(me, minutes ? 'mute' : 'unmute', acc.username, minutes ? `${minutes} minute(s)` : '');
  return { ok: true, ...(await player({ id: acc.id })) };
}

// The general chat (and meeting-room chats), newest last. Private messages between friends stay private.
async function chat() {
  const rows = await db.all("SELECT id, channel, from_id, from_name, text, at FROM (SELECT * FROM chat WHERE channel NOT LIKE 'dm:%' ORDER BY id DESC LIMIT 150) AS recent ORDER BY id");
  return { messages: rows.map((r) => ({ id: r.id, channel: r.channel, fromId: r.from_id, from: r.from_name, text: r.text, at: r.at })) };
}
async function deleteMessage({ id }, me) {
  const m = await db.get('SELECT id, from_name, text FROM chat WHERE id = ?', int(id, 1, 2e9) || 0);
  if (!m) return { error: 'That message is gone already.' };
  await db.run('DELETE FROM chat WHERE id = ?', m.id);
  await log(me, 'delete message', m.from_name, m.text.slice(0, 120));
  return { ok: true, ...(await chat()) };
}

async function reports() {
  const rows = await db.all('SELECT r.*, a.id AS target_id FROM reports r LEFT JOIN accounts a ON lower(a.username) = lower(r.target) ORDER BY r.done, r.id DESC LIMIT 200');
  // "pretending to be the other gender": one review per player, with what Proven would do now
  const { GENDER_REASON } = require('../public/js/data/servers.mjs');
  const cases = {};
  for (const r of rows) {
    if (r.reason !== GENDER_REASON || r.done || !r.target_id || cases[r.target_id]) continue;
    const acc = await db.get('SELECT * FROM accounts WHERE id = ?', r.target_id);
    if (acc) cases[r.target_id] = await require('./genders').reviewOf(acc);
  }
  return { genderCases: cases, reports: rows.map((r) => ({ id: r.id, at: r.at, by: r.by_name, target: r.target, targetId: r.target_id, reason: r.reason, text: r.text, done: r.done })) };
}
async function closeReport({ id }, me) {
  const r = await db.get('SELECT id, target FROM reports WHERE id = ?', int(id, 1, 2e9) || 0);
  if (!r) return { error: 'No such report.' };
  await db.run('UPDATE reports SET done = true WHERE id = ?', r.id);
  await log(me, 'close report', r.target);
  return { ok: true, ...(await reports()) };
}

// A message shown across the top of everyone's screen for a while
async function announce(body, me) {
  if (body.clear) {
    await db.run("DELETE FROM world_state WHERE key = 'announcement'");
    await log(me, 'clear announcement');
    return { ok: true, announcement: null };
  }
  const text = short(body.text, 240);
  const minutes = int(body.minutes ?? 60, 1, 10080);
  if (!text || minutes === null) return { error: 'Write the message and for how long it shows.' };
  const a = { text, at: Date.now(), until: Date.now() + minutes * 60000 };
  await db.run("INSERT INTO world_state (key, data) VALUES ('announcement', ?) ON CONFLICT(key) DO UPDATE SET data = excluded.data", JSON.stringify(a));
  await log(me, 'announce', null, `${text} (${minutes} min)`);
  return { ok: true, announcement: a };
}
async function announcement() {
  const r = await db.get("SELECT data FROM world_state WHERE key = 'announcement'");
  const a = r ? JSON.parse(r.data) : null;
  return a && a.until > Date.now() ? a : null;
}

// Who owns what: land plots (by owner), caves, city houses (the Kings' thrones: server/adminkings.js)
async function world() {
  const plots = await db.all('SELECT l.account_id, a.username, l.owner, COUNT(*)::int AS n, MIN(l.ix) AS ix, MIN(l.iz) AS iz FROM lands l JOIN accounts a ON a.id = l.account_id GROUP BY l.account_id, a.username, l.owner ORDER BY n DESC');
  const caves = await db.all('SELECT v.cave, v.owner, a.username FROM cave_owners v JOIN accounts a ON a.id = v.account_id ORDER BY v.cave');
  const homes = await db.all('SELECT h.city, h.house, h.owner, a.username FROM city_homes h JOIN accounts a ON a.id = h.account_id ORDER BY h.city, h.house');
  return { land: plots.map((p) => ({ username: p.username, owner: p.owner, plots: p.n })), caves, homes, artifacts: await artifacts.board(), announcement: await announcement() };
}

// Take something back from a player: all their land, a cave, or a house
async function take(body, me) {
  if (body.kind === 'land') {
    const acc = await db.get('SELECT id, username FROM accounts WHERE lower(username) = lower(?)', short(body.username, 40));
    if (!acc) return { error: 'No such player.' };
    const { changes } = await db.run('DELETE FROM lands WHERE account_id = ?', acc.id);
    await log(me, 'take land', acc.username, `${changes} plot(s)`);
  } else if (body.kind === 'cave') {
    const { changes } = await db.run('DELETE FROM cave_owners WHERE cave = ?', short(body.cave, 40));
    if (!changes) return { error: 'Nobody owns that cave.' };
    await log(me, 'take cave', null, short(body.cave, 40));
  } else if (body.kind === 'home') {
    const { changes } = await db.run('DELETE FROM city_homes WHERE city = ? AND house = ?', short(body.city, 40), short(body.house, 40));
    if (!changes) return { error: 'Nobody owns that house.' };
    await log(me, 'take house', null, `${short(body.city, 40)} ${short(body.house, 40)}`);
  } else return { error: 'Take what?' };
  return { ok: true, ...(await world()) };
}

// Give an artifact to a player (taking it from whoever bears it), or send it back to its guardian
// body: { artifact, username (none: back to its guardian) }
async function artifact(body, me) {
  const id = short(body.artifact, 40);
  const to = body.username ? await db.get('SELECT id, username FROM accounts WHERE lower(username) = lower(?)', short(body.username, 40)) : null;
  if (body.username && !to) return { error: 'No such player.' };
  const r = await artifacts.move(id, to?.id || null);
  if (r.error) return r;
  // the bags that changed are put right at once, and an open game loads its character again
  for (const accId of r.changed) {
    const held = await artifacts.heldBy(accId);
    await editCharacter(accId, (c) => { c.inventory = settleBag(c.inventory, held); });
  }
  await log(me, to ? 'give artifact' : 'return artifact', to?.username || null, ITEMS[id].name);
  return { ok: true, ...(await world()) };
}

// Put a throne back to its starting King (the NPC)
async function resetKing({ race }, me) {
  if (!K.CASTLES[race]) return { error: 'There is no such King.' };
  await db.run('DELETE FROM courts WHERE race = ?', race);
  await log(me, 'reset throne', race);
  return { ok: true, ...(await world()) };
}

// Skip a child's years (4 to 7): they are made 7 at once, so the Ceremony comes as soon as they play
function endChildhood(c) { c.child.bornPlay = (c.playMs || 0) - (B.CEREMONY_AGE - B.BORN_AGE) * B.YEAR_MS - 1000; }
async function skipChildhood(body, me) {
  const r = await editCharacter(body.id, (c) => {
    if (!B.isChild(c)) return { error: 'This character is grown up already.' };
    endChildhood(c);
    return { said: 'childhood skipped (Ceremony next)' };
  });
  if (r.error) return r;
  await log(me, 'skip childhood', r.acc.username);
  return { ok: true, ...(await player({ id: r.acc.id })) };
}

// A player reports another player
async function report(acc, body) {
  const target = short(body.name, 40);
  const reason = short(body.reason, 40);
  if (!target || !reason) return { error: 'Choose who and why.' };
  if (target.toLowerCase() === String(acc.username).toLowerCase()) return { error: 'You can\'t report yourself.' };
  const t = await db.get('SELECT username FROM accounts WHERE lower(username) = lower(?)', target);
  if (!t) return { error: 'No such player.' };
  const recent = await db.get('SELECT COUNT(*)::int AS n FROM reports WHERE by_id = ? AND at > ?', acc.id, Date.now() - 3600000);
  if (recent.n >= 10) return { error: 'You have sent a lot of reports. Please wait a while.' };
  await db.run('INSERT INTO reports (at, by_id, by_name, target, reason, text) VALUES (?, ?, ?, ?, ?, ?)', Date.now(), acc.id, acc.username, t.username, reason, short(body.text, 500) || null);
  return { ok: true };
}

// (the newest 300 lines, or one player's: ?target=username; with what each line's Undo can do)
const adminLog = (q) => require('./adminundo').log(q);

// ---------- admin access for other accounts (the owner alone gives it) ----------
// What the signed-in admin may do, so the board shows only that
async function me(q, acc) {
  const a = staff.access(acc);
  return { id: acc.id, username: acc.username, owner: a.owner, perms: a.perms, banDays: a.banDays, boardPerms: ST.BOARD_PERMS, gamePowers: ST.GAME_POWERS, banDaysDefault: ST.BAN_DAYS_DEFAULT };
}
// Every account the owner gave admin access to
async function staffList() {
  const rows = await db.all("SELECT id, username, email, email_verified, admin_perms FROM accounts WHERE admin_perms IS NOT NULL AND admin_perms <> '' ORDER BY lower(username)");
  return { staff: rows.map((r) => ({ id: r.id, username: r.username, ...staff.staffOf(r) })).filter((r) => r.perms) };
}
// Give an account admin access with the ticked permissions, change them, or take it away (no perms)
async function setStaff(body, me) {
  const acc = await db.get('SELECT id, username, email, email_verified, admin_perms FROM accounts WHERE id = ?', int(body.id, 1, 2e9) || 0);
  if (!acc) return { error: 'No such account.' };
  if (staff.isOwner(acc)) return { error: 'This is an owner account: it can do everything already.' };
  let s = ST.cleanStaff(body);
  const before = staff.staffOf(acc);
  // Giving or changing admin access needs a code sent to the owner's own email (taking it away doesn't).
  // The first request sends the code; the second brings it back, and what the code was sent for is what is saved.
  if (s.perms.length && codesOn()) {
    if (!body.ticket) {
      if (!me?.email) return { error: 'Your owner account has no email for the code to go to.' };
      const c = await auth.makeCode(me.id, 'staff', JSON.stringify({ id: acc.id, ...s }));
      if (c.error) return c;
      const names = Object.fromEntries([...ST.BOARD_PERMS, ...ST.GAME_POWERS].map(([id, name]) => [id, name]));
      const m = await mail.adminAccessCode(me.email, me.username, acc.username, { code: c.code, list: s.perms.map((p) => names[p] || p).join(', ') });
      if (!m.sent && process.env.MAIL_SHOW_CODES !== '1') {
        await db.run('DELETE FROM auth_codes WHERE ticket = ?', c.ticket);
        return { error: 'The code email could not be sent. Please try again in a minute.' };
      }
      return { needCode: true, ticket: c.ticket, sentTo: auth.hideEmail(me.email) };
    }
    const t = await auth.ticketRow(body.ticket, 'staff');
    if (!t || t.account_id !== me.id) return { error: 'That code has run out. Please ask for a new one.' };
    const want = JSON.parse(t.data || '{}');
    if (want.id !== acc.id) return { error: 'That code was for another account.' };
    const r = await auth.useCode(t, body.code);
    if (r.error) return r;
    s = ST.cleanStaff(want);
  }
  await db.run('UPDATE accounts SET admin_perms = ? WHERE id = ?', s.perms.length ? JSON.stringify(s) : null, acc.id);
  await log(me, s.perms.length ? (before ? 'change admin access' : 'give admin access') : 'take admin access', acc.username,
    s.perms.length ? `${s.perms.join(', ')}${s.perms.includes('ban') ? ` (bans up to ${s.banDays} day(s))` : ''}` : '');
  return { ok: true, ...(await player({ id: acc.id })) };
}

// ---------- gifts, pets, monster attacks and the great beasts (see server/gifts.js) ----------
const gifts = require('./gifts');
const R = require('../public/js/data/raids.mjs');
async function gift(body, me) {
  const r = await gifts.send(body, me);
  if (r.error) return r;
  await log(me, 'send gift', r.to, `${r.what}${body.note ? `: "${short(body.note, 80)}"` : ''}${body.everyone ? ` (${r.sent} players)` : ''}`);
  return { ok: true, sent: r.sent, ...(body.everyone ? {} : await player({ id: body.id })) };
}
async function unsendGift(body, me) {
  const r = await gifts.unsend(body);
  if (r.error) return r;
  await log(me, 'take back gift', null, `gift #${int(body.gift, 1, 2e9)}`);
  return { ok: true };
}
async function giftsSent() { return gifts.sent(); }
async function pet(body, me) {
  const acc = await accountById(body.id);
  if (!acc) return { error: 'No such account.' };
  const r = await gifts.orderPet(body, acc.id);
  if (r.error) return r;
  await log(me, 'pet order', acc.username, r.said);
  return { ok: true, ...(await player({ id: acc.id })) };
}
async function raidsBoard() {
  return {
    raids: await gifts.raids(),
    places: PLACES.filter(R.raidable).map((p) => ({ id: p.id, name: p.name, city: !!p.city })),
    raiders: Object.entries(R.RAIDERS).map(([id, r]) => ({ id, name: r.name })),
  };
}
async function raid(body, me) {
  const r = await gifts.startRaid(body, me);
  if (r.error) return r;
  await log(me, 'monster attack', r.raid.placeName, `${r.raid.n} ${R.RAIDERS[r.raid.raiders].name}, Lv ${r.raid.level}, ${Math.round((r.raid.until - r.raid.at) / 60000)} min`);
  return { ok: true, ...(await raidsBoard()) };
}
async function endRaid(body, me) {
  const r = await gifts.endRaid(body);
  if (r.error) return r;
  await log(me, 'end monster attack', r.raid.placeName);
  return { ok: true, ...(await raidsBoard()) };
}
async function revive(body, me) {
  const r = await gifts.revive(body);
  if (r.error) return r;
  await log(me, 'bring back', null, r.name);
  return { ok: true, ...(await raidsBoard()) };
}

const adminLand = require('./adminland');

module.exports = {
  me, staffList, setStaff, accountById, editCharacter, landOf: adminLand.landOf, changeLand: adminLand.changeLand,
  pastLives, editPastLife, restoreLife, appointLeader, tuning, setTuning, deathWait, setDeathWait, skillsBoard, leaders: async () => ({ leaders: await cults.leaders() }),
  isAdmin, accounts, setPassword, setBirthdate, signOutEverywhere, remove, log,
  gift, unsendGift, giftsSent, pet, raidsBoard, raid, endRaid, revive,
  stats, player, catalogue, edit, move, ban, mute, chat, deleteMessage, reports, closeReport, announce, announcement, world, take, artifact, resetKing, adminLog, skipChildhood, report,
};
