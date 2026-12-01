// Parties and guilds (rules in data/groups.mjs). The whole state is small, so it is kept as one
// JSON value and changed one request at a time.
const db = require('./db');
const { moneyWords } = require('../public/js/data/money.mjs');
const characters = require('./characters');
const G = require('../public/js/data/groups.mjs');
const { partyInvitesOf } = require('../public/js/data/social.mjs');
const { RACES } = require('../public/js/data/game-data.mjs');
const isMonster = async (id) => { const c = id && await characters.load(id); return c ? RACES[c.race]?.side === 'monster' : null; };
const { largestTerritory } = require('../public/js/data/building.mjs');
const territory = async (id) => largestTerritory(await db.all('SELECT ix, iz FROM lands WHERE account_id = ?', id));
// how many uncharted islands this player claimed (each is enough to found a nation)
const charts = require('./charts');
const { islesOf } = require('../public/js/data/discovery.mjs');
const isles = async (name) => islesOf(await charts.load(), name).length;

const load = async () => { const r = await db.get("SELECT data FROM world_state WHERE key = 'groups'"); return r ? JSON.parse(r.data) : G.emptyGroups(); };
const save = (s) => db.run("INSERT INTO world_state (key, data) VALUES ('groups', ?) ON CONFLICT(key) DO UPDATE SET data = excluded.data", JSON.stringify(s));

const account = (id) => db.get('SELECT id, username FROM accounts WHERE id = ?', id);
const byName = (name) => db.get('SELECT id, username FROM accounts WHERE lower(username) = lower(?)', String(name || '').trim());
// G.view asks about members as it goes: a first pass notes who it asks about, then they are looked up
async function infoFor(s, me) {
  const names = new Set();
  G.view(structuredClone(s), me, (n) => { names.add(String(n)); return null; });
  const out = new Map();
  for (const n of names) {
    const a = await byName(n);
    const c = a && await characters.load(a.id);
    out.set(n.toLowerCase(), c ? { level: c.level, cls: c.cls } : null);
  }
  return (name) => out.get(String(name || '').toLowerCase()) ?? null;
}
const view = async (s, me) => { const name = (await account(me)).username; return G.view(s, name, await infoFor(s, name)); };

// (the Hall's hired recruiters do their work whenever anyone looks)
async function list(me) {
  const s = await load();
  if (G.npcWork(s)) await save(s);
  const name = (await account(me))?.username;
  return { ...(await view(s, me)), territory: await territory(me), isles: await isles(name) };
}
// body: { action: 'invite'|'respond'|'leave'|'ping'|'remove'|'lead'|'disband'|'found', kind, name, id, accept, x, z, clear }
async function act(me, body = {}) {
  const s = await load();
  const name = (await account(me))?.username;
  if (!name) return { error: 'Please sign in again.' };
  const kind = body.kind === 'guild' ? 'guild' : 'party';
  let r;
  let coins;
  switch (body.action) {
    case 'invite': {
      const t = await byName(body.name);
      // a player who takes party invites from friends only
      if (kind === 'party' && t && t.id !== me && partyInvitesOf(await characters.load(t.id)) === 'friends') {
        const [a, b] = [Math.min(me, t.id), Math.max(me, t.id)];
        const f = await db.get('SELECT accepted FROM friends WHERE a = ? AND b = ?', a, b);
        if (!f?.accepted) return { error: `${t.username} only takes party invites from friends.` };
      }
      r = G.invite(s, name, kind, t?.username || null, Date.now(), t ? await isMonster(t.id) : null); break; }
    case 'respond': r = G.respond(s, name, body.id, body.accept === true); break;
    case 'leave': r = G.leave(s, name, kind); break;
    case 'ping': r = G.ping(s, name, body.clear ? null : { x: body.x, z: body.z, name: body.name }); break; // (a party light: see data/groups.mjs)
    case 'remove': case 'lead': case 'disband': r = G.manage(s, name, kind, body.action, body.name); break;
    case 'nation': r = G.foundNation(s, name, body.name, await territory(me), await isles(name)); break;
    case 'rename-nation': {
      const c = await characters.load(me);
      if (!c) return { error: 'No character yet.' };
      r = G.renameNation(s, name, body.name, c.coins);
      if (r.ok) { c.coins -= r.cost; await characters.store(me, c); coins = c.coins; }
      break;
    }
    case 'found': {
      const c = await characters.load(me);
      if (!c) return { error: 'No character yet.' };
      if (c.coins < G.GUILD_FEE) return { error: `You need ${moneyWords(G.GUILD_FEE)} to found a guild.`, need: G.GUILD_FEE };
      r = G.found(s, name, body.name, c.level || 1, Date.now(), { dark: RACES[c.race]?.side === 'monster', badge: body.badge });
      if (r.ok) { c.coins -= G.GUILD_FEE; await characters.store(me, c); coins = c.coins; }
      break;
    }
    default: {
      if (!G.GUILD_ACTIONS.includes(body.action)) return { error: 'Do what?' };
      // badges, recruiters, join requests and guild rooms (data/groups.mjs guildAct)
      const c = await characters.load(me);
      if (!c) return { error: 'No character yet.' };
      r = G.guildAct(s, name, body, { coins: c.coins, level: c.level || 1, cls: c.cls, monster: RACES[c.race]?.side === 'monster' });
      if (r.ok && r.cost) { c.coins -= r.cost; await characters.store(me, c); coins = c.coins; }
    }
  }
  if (r.error) return r;
  G.npcWork(s);
  await save(s);
  return { ok: true, ...(coins !== undefined ? { coins } : {}), ...(await view(s, me)), territory: await territory(me) };
}
const channels = async (me) => G.groupChannels(await load(), (await account(me))?.username || '');
const guildMaster = async (name) => G.isGuildMaster(await load(), name);
const emperorTitle = async (name) => G.emperorTitle(await load(), name);

module.exports = { list, act, channels, guildMaster, emperorTitle, load };
