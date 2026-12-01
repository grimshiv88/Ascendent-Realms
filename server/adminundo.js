// Undo on the Admin Board. Every change made from the board is written in the Log (admin.log); for
// the changes that can be put back, the Log line also keeps what the change touched, as it was just
// before and just after (only what differed: the fields of a character, a world setting, a few table
// rows, an account's ban, mute, birth date or admin access). Undo puts those back as they were before.
//
// Safe undo: before anything is put back, each field is checked against what the change left. If it
// changed again since (the player spent the coins, opened the gift, walked away, another admin changed
// it), the owner is told exactly what, and chooses whether to undo anyway. A gift or pet order that
// was opened or carried out already is never taken back (its things stay with the player); the rest
// is. Giving admin access back by Undo asks for the emailed code, as giving it does.
//
// An Undo is written in the Log too, and can itself be undone (that puts the change back again).
// Only the owner can undo (the Log is the owner's alone): see ROUTE_PERMS in public/js/data/staff.mjs.
//
//   around(route, body, me, run)   runs an Admin Board request and keeps its undo (index.js)
//   undo(body, me)                 POST /api/admin/undo { log, force, ticket, code } or { last: true }
const { AsyncLocalStorage } = require('node:async_hooks');
const db = require('./db');

// the Log lines written while a board request runs (admin.log adds to this)
const running = new AsyncLocalStorage();
const logged = (id) => { const s = running.getStore(); if (s) s.ids.push(id); };

const int = (v, min = 1, max = 2e9) => { const n = Number(v); return Number.isInteger(n) && n >= min && n <= max ? n : null; };
const short = (v, n) => String(v ?? '').trim().slice(0, n);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// (the same value whatever order its keys were written in)
const canon = (v) => JSON.stringify(v, (k, x) => (isObj(x) ? Object.fromEntries(Object.keys(x).sort().map((y) => [y, x[y]])) : x));
const same = (a, b) => canon(a) === canon(b);
const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const MAX_KEPT = 2e6; // (a change bigger than this is logged without its undo)

// ---------- what each board request touches ----------
// The tables whose rows can be put back, by their keys. Nothing else is ever written by Undo.
const KEYS = {
  deliveries: ['id'], chat: ['id'], reports: ['id'], past_lives: ['id'], fallen: ['account_id'], moderation: ['id'],
  lands: ['ix', 'iz'], cave_owners: ['cave'], city_homes: ['city', 'house'], courts: ['race'], artifacts: ['id'],
};
const COLS = ['banned_until', 'ban_reason', 'muted_until', 'admin_perms', 'birthdate']; // (an account's)
const LAND_TABLES = ['lands', 'cave_owners', 'city_homes'];

const char = (id) => (int(id) ? [{ k: 'char', id: int(id) }] : null);
const state = (key) => [{ k: 'state', key }];
const raidsNext = async () => { const r = await db.get("SELECT data FROM world_state WHERE key = 'raids'"); return r ? JSON.parse(r.data).next || 1 : 1; };
const byName = (name) => db.get('SELECT id FROM accounts WHERE lower(username) = lower(?)', short(name, 40));
const SPECS = {
  edit: (b) => char(b.id), move: (b) => char(b.id), 'skip/childhood': (b) => char(b.id), dragon: (b) => char(b.id),
  pet: (b) => int(b.id) && [{ k: 'rows', table: 'deliveries', where: { account_id: int(b.id), kind: 'pet', done_at: null }, keep: true }],
  gift: async () => [{ k: 'newgifts', since: (await db.get('SELECT COALESCE(MAX(id), 0)::int AS n FROM deliveries')).n }],
  'gift/unsend': (b) => int(b.gift) && [{ k: 'rows', table: 'deliveries', where: { id: int(b.gift) } }],
  ban: (b) => int(b.id) && [{ k: 'cols', id: int(b.id), cols: ['banned_until', 'ban_reason'] }],
  mute: (b) => int(b.id) && [{ k: 'cols', id: int(b.id), cols: ['muted_until'] }],
  birthdate: (b) => int(b.id) && [{ k: 'cols', id: int(b.id), cols: ['birthdate'] }],
  staff: (b) => int(b.id) && [{ k: 'cols', id: int(b.id), cols: ['admin_perms'] }],
  'chat/delete': (b) => int(b.id) && [{ k: 'rows', table: 'chat', where: { id: int(b.id) } }],
  'reports/close': (b) => int(b.id) && [{ k: 'rows', table: 'reports', where: { id: int(b.id) } }],
  announce: () => state('announcement'), beast: () => state('beast_rules'), tuning: () => state('tuning'), deathwait: () => state('death_wait'), gates: () => state('city_gates'),
  take: async (b) => {
    if (b.kind === 'land') { const a = await byName(b.username); return a && [{ k: 'rows', table: 'lands', where: { account_id: a.id }, tell: a.id }]; }
    if (b.kind === 'cave') return [{ k: 'rows', table: 'cave_owners', where: { cave: short(b.cave, 40) } }];
    if (b.kind === 'home') return [{ k: 'rows', table: 'city_homes', where: { city: short(b.city, 40), house: short(b.house, 40) } }];
    return null;
  },
  'kings/reset': (b) => [{ k: 'rows', table: 'courts', where: { race: short(b.race, 40) } }],
  court: (b) => [{ k: 'rows', table: 'courts', where: { race: short(b.race, 40) } }],
  'life/edit': (b) => int(b.life) && [{ k: 'rows', table: 'past_lives', where: { id: int(b.life) } }],
  'life/restore': (b) => int(b.id) && [...char(b.id), { k: 'rows', table: 'past_lives', where: { account_id: int(b.id) } }, { k: 'rows', table: 'fallen', where: { account_id: int(b.id) } }],
  sects: (b) => [...state('cults'), ...(char(b.id) || [])],
  artifact: (b) => [{ k: 'rows', table: 'artifacts', where: { id: short(b.artifact, 40) } }],
  raid: async () => [{ k: 'raid', id: await raidsNext() }],
  'raid/end': (b) => int(b.raid) && [{ k: 'raid', id: int(b.raid) }],
  land: (b) => int(b.id) && [...LAND_TABLES.map((table) => ({ k: 'rows', table, where: { account_id: int(b.id) }, tell: int(b.id) })), { k: 'state', key: 'charts', tell: int(b.id) }],
  'monitor/pardon': async (b) => {
    const m = await db.get('SELECT id, account_id FROM moderation WHERE id = ?', int(b.id) || 0);
    return m && [{ k: 'rows', table: 'moderation', where: { id: m.id } }, { k: 'cols', id: m.account_id, cols: ['banned_until', 'ban_reason'] }];
  },
};
// what can't be put back, and why (shown in the Log)
const NOT = {
  password: 'A new password can\'t be undone: the old one was never kept. Set another one.',
  signout: 'Signing out can\'t be undone: they simply sign in again.',
  delete: 'A deleted account is gone for good.',
  revive: 'A beast brought back is already in every game.',
  worldboss: 'A world boss fight can\'t be wound back: use its buttons on the World tab.',
  'reports/gender': 'A move to another world is put right by hand, on that world.',
  servers: 'Change the server again on the Servers tab.', 'servers/remove': 'Add the server again on the Servers tab.',
};

// ---------- reading what a change touched ----------
const whereSql = (where) => {
  const keys = Object.keys(where);
  return { sql: keys.map((c) => (where[c] === null ? `${c} IS NULL` : `${c} = ?`)).join(' AND '), args: keys.filter((c) => where[c] !== null).map((c) => where[c]) };
};
const rowKey = (table, r) => JSON.stringify(KEYS[table].map((c) => r[c]));
async function capture(q) {
  if (q.k === 'char') { const r = await db.get('SELECT data FROM characters WHERE account_id = ?', q.id); return r ? JSON.parse(r.data) : null; }
  if (q.k === 'state') { const r = await db.get('SELECT data FROM world_state WHERE key = ?', q.key); return r ? JSON.parse(r.data) : null; }
  if (q.k === 'cols') return (await db.get(`SELECT ${q.cols.join(', ')} FROM accounts WHERE id = ?`, q.id)) || null;
  if (q.k === 'raid') { const r = await db.get("SELECT data FROM world_state WHERE key = 'raids'"); return (r ? JSON.parse(r.data).list : []).find((x) => x.id === q.id) || null; }
  if (q.k === 'newgifts') return {};
  if (q.k === 'rows') {
    let rows = [];
    if (q.keys) {
      for (const key of q.keys) {
        const w = whereSql(Object.fromEntries(KEYS[q.table].map((c, i) => [c, key[i]])));
        const r = await db.get(`SELECT * FROM ${q.table} WHERE ${w.sql}`, ...w.args);
        if (r) rows.push(r);
      }
    } else {
      const w = whereSql(q.where);
      rows = await db.all(`SELECT * FROM ${q.table} WHERE ${w.sql} LIMIT 5000`, ...w.args);
    }
    return Object.fromEntries(rows.map((r) => [rowKey(q.table, r), r]));
  }
  return null;
}
const captureAll = (parts) => Promise.all(parts.map(capture));

// Every field that differs between two JSON values, by its path: { p: [keys], a: before, b: after }
// (a field that wasn't there has no `a` / no `b`). Lists are compared whole.
const SKIP = new Set(['adminRev', 'adminNotes', 'tuning', 'deathWaitAllOff']); // (bookkeeping, not the change)
const change = (p, a, b) => ({ p, ...(a !== undefined ? { a: copy(a) } : {}), ...(b !== undefined ? { b: copy(b) } : {}) });
function diff(a, b, p = [], out = [], skip = null) {
  if (same(a, b)) return out;
  if (isObj(a) && isObj(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!(skip && p.length === 0 && skip.has(k))) diff(a[k], b[k], [...p, k], out, skip);
    return out;
  }
  out.push(change(p, a, b));
  return out;
}
const getAt = (o, p) => p.reduce((x, k) => (x == null ? undefined : x[k]), o);
function setAt(o, p, has, v) {
  let x = o;
  for (const k of p.slice(0, -1)) { if (!isObj(x[k])) x[k] = {}; x = x[k]; }
  if (has) x[p[p.length - 1]] = copy(v); else delete x[p[p.length - 1]];
}

// What a change did to one part: only what differed is kept (null: nothing differed)
function kept(q, a, b) {
  if (q.k === 'char') { const d = a && b ? diff(a, b, [], [], SKIP) : []; return d.length ? { k: 'char', id: q.id, d } : null; }
  if (q.k === 'state') { const d = diff(a, b); return d.length ? { k: 'state', key: q.key, d, ...(q.tell ? { tell: q.tell } : {}) } : null; }
  if (q.k === 'cols') {
    if (!a || !b) return null;
    const d = Object.fromEntries(q.cols.filter((c) => !same(a[c], b[c])).map((c) => [c, [a[c], b[c]]]));
    return Object.keys(d).length ? { k: 'cols', id: q.id, d } : null;
  }
  if (q.k === 'raid') return same(a, b) ? null : { k: 'raid', id: q.id, ...(a ? { a } : {}), ...(b ? { b } : {}) };
  if (q.k === 'rows') {
    const rows = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((key) => !same(a[key], b[key]))
      .map((key) => ({ key: JSON.parse(key), ...(a[key] ? { a: a[key] } : {}), ...(b[key] ? { b: b[key] } : {}) }));
    return rows.length ? { k: 'rows', table: q.table, rows, ...(q.keep ? { keep: true } : {}), ...(q.tell ? { tell: q.tell } : {}) } : null;
  }
  return null;
}
// The parts of a kept change, to read them again (to undo an Undo)
function again(part) {
  if (part.k === 'char') return { k: 'char', id: part.id };
  if (part.k === 'state') return { k: 'state', key: part.key, ...(part.tell ? { tell: part.tell } : {}) };
  if (part.k === 'cols') return { k: 'cols', id: part.id, cols: Object.keys(part.d) };
  if (part.k === 'raid') return { k: 'raid', id: part.id };
  return { k: 'rows', table: part.table, keys: part.rows.map((r) => r.key), ...(part.keep ? { keep: true } : {}), ...(part.tell ? { tell: part.tell } : {}) };
}
// a gift's new deliveries are only known once it was sent
async function settle(q) {
  if (q.k !== 'newgifts') return q;
  const rows = await db.all("SELECT id FROM deliveries WHERE id > ? AND kind = 'gift' ORDER BY id", q.since);
  return { k: 'rows', table: 'deliveries', keys: rows.map((r) => [r.id]), keep: true };
}
function keptOf(parts, before, after) {
  const out = parts.map((q, i) => kept(q, before[i], after[i])).filter(Boolean);
  if (!out.length) return null;
  const text = JSON.stringify({ parts: out });
  return text.length > MAX_KEPT ? JSON.stringify({ no: 'This change was too big to keep for Undo.' }) : text;
}

// Run one Admin Board request, and keep what it changed on its Log line. Never gets in the way of
// the request: if anything here fails, the change is simply made without an undo.
async function around(route, body, me, run) {
  const spec = SPECS[route];
  let parts = null, before = null;
  if (spec) try { parts = (await spec(body || {}, me)) || null; if (parts) before = await captureAll(parts); } catch { parts = null; }
  const store = { ids: [] };
  const result = await running.run(store, run);
  if (!result || result.error || !store.ids.length) return result;
  const id = store.ids[store.ids.length - 1];
  try {
    let text = null;
    if (parts && before) {
      parts = await Promise.all(parts.map(settle));
      text = keptOf(parts, before, await captureAll(parts));
    } else if (NOT[route]) text = JSON.stringify({ no: NOT[route] });
    if (text) {
      await db.run('UPDATE admin_log SET undo = ? WHERE id = ?', text, id);
      if (!text.startsWith('{"no"')) result.undoId = id;
    }
  } catch { /* (the change itself is made and logged) */ }
  return result;
}

// ---------- what changed again since ----------
const LABELS = {
  inventory: 'their Bag', equipped: 'what they wear', location: 'where they are', coins: 'coins', level: 'level', exp: 'EXP', stats: 'Stat Points in their stats',
  unspentPoints: 'unspent Stat Points', hp: 'HP', sp: 'SP', skills: 'skills', spells: 'spells', titles: 'titles', uniqueSkill: 'Unique Skill', name: 'name', race: 'race', cls: 'class',
  lives: 'lives', extraHp: 'extra HP', cityAccess: 'City Pass', injury: 'injuries', fatigue: 'tiredness', child: 'childhood', pets: 'their dragons and pets', petNames: 'their pets\' names',
  pact: 'faction', downUntil: 'death wait', mount: 'their mount',
};
const STATES = { announcement: 'the announcement', beast_rules: 'the great beasts', tuning: 'the health numbers', death_wait: 'the death wait', city_gates: 'the city bridges', cults: 'the faction leaders', charts: 'the charted lands' };
const TABLES = { deliveries: 'a gift or pet order', chat: 'a chat message', reports: 'a report', past_lives: 'an earlier character', fallen: 'what a fallen character passes on', moderation: 'a strike',
  lands: 'a land plot', cave_owners: 'a cave', city_homes: 'a house', courts: 'a throne', artifacts: 'an artifact' };
const COL_WORDS = { banned_until: 'their ban', ban_reason: 'the ban reason', muted_until: 'their mute', admin_perms: 'their admin access', birthdate: 'their birth date' };
const show = (v) => {
  if (v === undefined || v === null) return 'nothing';
  if (Array.isArray(v)) return `${v.length} thing${v.length === 1 ? '' : 's'}`;
  if (isObj(v)) return 'other values';
  const s = String(v);
  return s.length > 40 ? `${s.slice(0, 40)}…` : s;
};
const pathWords = (p) => (p.length ? [LABELS[p[0]] || p[0], ...p.slice(1)].join(' › ') : 'all of it');
async function changedSince(parts) {
  const now = await captureAll(parts.map(again));
  return parts.map((part, i) => {
    const cur = now[i];
    if (part.k === 'char') {
      if (!cur) return [{ text: 'the character is gone', hard: true }];
      return part.d.flatMap((d, j) => (same(getAt(cur, d.p), d.b) ? [] : [{ j, text: `${pathWords(d.p)}: ${show(d.b)} after the change, ${show(getAt(cur, d.p))} now` }]));
    }
    if (part.k === 'state') return part.d.flatMap((d, j) => (same(d.p.length ? getAt(cur, d.p) : cur, d.b) ? [] : [{ j, text: `${STATES[part.key] || part.key}${d.p.length ? ` › ${d.p.join(' › ')}` : ''} changed again` }]));
    if (part.k === 'cols') {
      if (!cur) return [{ text: 'the account is gone', hard: true }];
      return Object.entries(part.d).flatMap(([c, [, b]]) => (same(cur[c], b) ? [] : [{ j: c, text: `${COL_WORDS[c] || c} changed again` }]));
    }
    if (part.k === 'raid') return same(cur, part.b) ? [] : [{ text: 'the monster attack changed again (ended or driven off)' }];
    return part.rows.flatMap((r, j) => {
      const c = cur[JSON.stringify(r.key)];
      if (same(c, r.b)) return [];
      const what = part.table === 'deliveries' && r.b && c?.done_at ? (JSON.parse(r.b.data).items ? 'a gift was opened already: its things stay with the player' : 'a pet order was carried out already')
        : `${TABLES[part.table] || part.table} changed again`;
      return [{ j, text: what, keep: !!part.keep }];
    });
  });
}

// ---------- putting things back ----------
async function putBack(part, skip, me) {
  const admin = require('./admin');
  if (part.k === 'char') {
    const ds = part.d.filter((d, j) => !skip.has(j));
    if (!ds.length) return;
    let to = null;
    const r = await admin.editCharacter(part.id, (c) => {
      for (const d of ds) setAt(c, d.p, 'a' in d, d.a);
      const moved = ds.some((d) => d.p[0] === 'location');
      if (moved) to = c.location;
      return { said: 'undo', note: 'an admin put back an earlier change', moved };
    });
    if (r.error) throw new Error(r.error);
    if (to && Number.isFinite(to.x)) require('./presence').hooks.relocate?.(part.id, to.x, to.z);
    return;
  }
  if (part.k === 'state') {
    const row = await db.get('SELECT data FROM world_state WHERE key = ?', part.key);
    let v = row ? JSON.parse(row.data) : null;
    for (const [j, d] of part.d.entries()) {
      if (skip.has(j)) continue;
      if (!d.p.length) v = copy(d.a) ?? null; else { if (!isObj(v)) v = {}; setAt(v, d.p, 'a' in d, d.a); }
    }
    // the games take changed beasts only when the time on them moves on (and never from nothing)
    if (part.key === 'beast_rules') v = { rules: {}, ...(v || {}), at: Date.now() };
    if (v === null) await db.run('DELETE FROM world_state WHERE key = ?', part.key);
    else await db.run('INSERT INTO world_state (key, data) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET data = excluded.data', part.key, JSON.stringify(v));
    if (part.key === 'beast_rules') await require('./adminkings').beastRules();
    return;
  }
  if (part.k === 'cols') {
    const cols = Object.entries(part.d).filter(([c]) => !skip.has(c) && COLS.includes(c));
    for (const [c, [a]] of cols) await db.run(`UPDATE accounts SET ${c} = ? WHERE id = ?`, a, part.id);
    // banned again: signed out everywhere, as a ban does
    const ban = cols.find(([c]) => c === 'banned_until')?.[1][0];
    if (ban === -1 || ban > Date.now()) await db.run('DELETE FROM sessions WHERE account_id = ?', part.id);
    return;
  }
  if (part.k === 'raid') {
    const r = await db.get("SELECT data FROM world_state WHERE key = 'raids'");
    const s = r ? JSON.parse(r.data) : { next: 1, list: [] };
    const i = s.list.findIndex((x) => x.id === part.id);
    if (part.a) { if (i >= 0) s.list[i] = copy(part.a); else s.list.push(copy(part.a)); } else if (i >= 0 && !s.list[i].endedAt) s.list[i].endedAt = Date.now(); // (an attack that was started is driven off)
    await db.run("INSERT INTO world_state (key, data) VALUES ('raids', ?) ON CONFLICT (key) DO UPDATE SET data = excluded.data", JSON.stringify(s));
    return;
  }
  // rows: each one back as it was (or gone, if it wasn't there)
  const keys = KEYS[part.table];
  if (!keys) return;
  for (const [j, r] of part.rows.entries()) {
    if (skip.has(j)) continue;
    const w = whereSql(Object.fromEntries(keys.map((c, i) => [c, r.key[i]])));
    if (!r.a) { await db.run(`DELETE FROM ${part.table} WHERE ${w.sql}`, ...w.args); continue; }
    const cols = Object.keys(r.a).filter((c) => /^[a-z_]+$/.test(c));
    const set = cols.filter((c) => !keys.includes(c));
    await db.run(`INSERT INTO ${part.table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) ON CONFLICT (${keys.join(', ')}) DO ${set.length ? `UPDATE SET ${set.map((c) => `${c} = excluded.${c}`).join(', ')}` : 'NOTHING'}`, ...cols.map((c) => r.a[c]));
  }
}
// After the parts are back: the games that must load something again are told
async function aftermath(parts, me) {
  const admin = require('./admin');
  const land = new Set(), bags = new Set();
  for (const p of parts) {
    if (p.tell) land.add(p.tell);
    if (p.k === 'rows' && LAND_TABLES.includes(p.table)) for (const r of p.rows) for (const x of [r.a, r.b]) if (x?.account_id) land.add(x.account_id);
    if (p.k === 'rows' && p.table === 'artifacts') for (const r of p.rows) for (const x of [r.a, r.b]) if (x?.account_id) bags.add(x.account_id);
  }
  for (const id of land) await admin.editCharacter(id, () => ({ said: 'undo', note: 'an admin put back an earlier change to your land', land: true })).catch(() => {});
  if (bags.size) {
    const artifacts = require('./artifacts');
    const { settleBag } = require('../public/js/data/artifacts.mjs');
    for (const id of bags) { const held = await artifacts.heldBy(id); await admin.editCharacter(id, (c) => { c.inventory = settleBag(c.inventory, held); }).catch(() => {}); }
  }
}

// ---------- the Undo button ----------
const UNDOS = ['undo', 'redo'];
const lineWords = (row) => `${row.action}${row.target ? ` (${row.target})` : ''}${row.detail ? `: ${row.detail}` : ''}`.slice(0, 300);
async function undo(body = {}, me) {
  const row = body.last
    ? await db.get(`SELECT * FROM admin_log WHERE admin = ? AND undo IS NOT NULL AND undo NOT LIKE '{"no"%' AND undone_at IS NULL AND action NOT IN ('undo', 'redo') ORDER BY id DESC LIMIT 1`, me?.username || '?')
    : await db.get('SELECT * FROM admin_log WHERE id = ?', int(body.log) || 0);
  if (!row) return { error: body.last ? 'There is nothing of yours left to undo.' : 'There is no such change in the Log.' };
  const u = row.undo ? JSON.parse(row.undo) : null;
  if (!u || u.no) return { error: u?.no || 'This change can\'t be undone (it was made before Undo was added, or it is not kept).' };
  if (row.undone_at) return { error: `This was undone already${row.undone_by ? ` by ${row.undone_by}` : ''}.` };
  const parts = u.parts;

  // what changed again since: the owner chooses (unless only gifts already opened, which stay)
  const since = await changedSince(parts);
  const all = since.flat();
  if (all.some((x) => x.hard)) return { error: `This can't be undone now: ${all.filter((x) => x.hard).map((x) => x.text).join(', ')}.` };
  if (all.length && !body.force) return { conflict: true, log: row.id, what: lineWords(row), changed: all.map((x) => x.text), keeps: all.some((x) => x.keep) };
  const skips = since.map((list) => new Set(list.filter((x) => x.keep).map((x) => x.j)));
  const left = parts.some((p, i) => (p.k === 'char' || p.k === 'state' ? p.d.length : p.k === 'rows' ? p.rows.length : p.k === 'cols' ? Object.keys(p.d).length : 1) > skips[i].size);
  if (!left) return { error: 'Nothing is left to undo: every gift or order in it was opened or carried out already.' };

  // giving admin access back is giving admin access: it needs the code emailed to the owner, as always
  const gives = parts.some((p) => p.k === 'cols' && p.d.admin_perms && p.d.admin_perms[0]);
  const mail = require('./mail');
  if (gives && (mail.ready() || process.env.MAIL_SHOW_CODES === '1')) {
    const auth = require('./auth');
    if (!body.ticket) {
      if (!me?.email) return { error: 'Your owner account has no email for the code to go to.' };
      const c = await auth.makeCode(me.id, 'staff', JSON.stringify({ undo: row.id }));
      if (c.error) return c;
      const m = await mail.adminAccessCode(me.email, me.username, row.target || 'an admin', { code: c.code, list: 'their admin access as it was (Undo)' });
      if (!m.sent && process.env.MAIL_SHOW_CODES !== '1') { await db.run('DELETE FROM auth_codes WHERE ticket = ?', c.ticket); return { error: 'The code email could not be sent. Please try again in a minute.' }; }
      return { needCode: true, log: row.id, ticket: c.ticket, sentTo: auth.hideEmail(me.email) };
    }
    const t = await auth.ticketRow(body.ticket, 'staff');
    if (!t || t.account_id !== me.id || JSON.parse(t.data || '{}').undo !== row.id) return { error: 'That code has run out. Please ask for a new one.' };
    const ok = await auth.useCode(t, body.code);
    if (ok.error) return ok;
  }

  // claimed first, so two clicks can't undo it twice
  const now = Date.now();
  const claimed = await db.run('UPDATE admin_log SET undone_at = ?, undone_by = ? WHERE id = ? AND undone_at IS NULL RETURNING id', now, me?.username || '?', row.id);
  if (!claimed.rows?.length) return { error: 'This was just undone already.' };
  const look = parts.map(again);
  let before;
  try {
    before = await captureAll(look);
    for (const [i, p] of parts.entries()) await putBack(p, skips[i], me);
    await aftermath(parts, me);
  } catch (e) {
    await db.run('UPDATE admin_log SET undone_at = NULL, undone_by = NULL WHERE id = ?', row.id);
    return { error: `The undo could not be finished: ${e.message}` };
  }
  // the change this one undid (if it was an Undo) is in force again, and so on down
  for (let id = row.undo_of, on = true, n = 0; id && n < 50; n++, on = !on) {
    const r = await db.get('SELECT undo_of FROM admin_log WHERE id = ?', id);
    await db.run('UPDATE admin_log SET undone_at = ?, undone_by = ? WHERE id = ?', on ? null : now, on ? null : me?.username || '?', id);
    id = r?.undo_of;
  }
  // written in the Log, with its own undo (to put the change back again)
  const action = row.action === 'undo' ? 'redo' : 'undo';
  const kept = keptOf(look, before, await captureAll(look));
  const skipped = all.filter((x) => x.keep).length;
  const detail = `${lineWords(row)}${skipped ? ` (${skipped} already opened or carried out: left as they are)` : ''}`.slice(0, 500);
  const ins = await db.run('INSERT INTO admin_log (at, admin, action, target, detail, undo, undo_of) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id', now, me?.username || '?', action, row.target, detail, kept, row.id);
  return { ok: true, undid: row.id, undoId: ins.rows[0].id, action, what: lineWords(row), skipped };
}

// The Log for the board: what each line's Undo can do
async function log(q = {}) {
  const target = short(q.target, 40);
  const rows = await db.all(`SELECT id, at, admin, action, target, detail, undone_at, undone_by, undo_of,
      CASE WHEN undo IS NULL THEN NULL WHEN undo LIKE '{"no"%' THEN undo ELSE 'yes' END AS can
    FROM admin_log ${target ? 'WHERE lower(target) = lower(?)' : ''} ORDER BY id DESC LIMIT 300`, ...(target ? [target] : []));
  return {
    log: rows.map((r) => ({
      id: r.id, at: r.at, admin: r.admin, action: r.action, target: r.target, detail: r.detail, undoOf: r.undo_of || null,
      undo: r.can === 'yes' ? (r.undone_at ? 'undone' : 'yes') : 'no', why: r.can && r.can !== 'yes' ? JSON.parse(r.can).no : null,
      undoneAt: r.undone_at || null, undoneBy: r.undone_by || null,
    })),
  };
}

module.exports = { around, undo, log, logged, SPECS, NOT, diff };
