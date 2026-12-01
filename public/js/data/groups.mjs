// Parties and guilds, shared by the game and the server so both follow the same rules.
// A party is a small group for adventuring together, led by the player who started it.
// A guild is a lasting company of players, founded at the Main Guild Hall for a fee and run by its
// Guild Master. Each has its own private chat, and a badge put together from the pieces in
// data/badges.mjs. A Guild Master may name up to three members as recruiters, or hire one of the
// Hall's own recruiters for a week; recruiters invite players and answer the requests players send
// to join. A guild can also rent a room of its own upstairs in the Guild Hall, a week at a time. Everything here works on a plain state object
// { parties, guilds, invites, next } and changes it in place.
import { cleanText, MARK_NAME } from './social.mjs';
import { COUNTRY_PLOTS } from './building.mjs';
import { giveUpPassports, CHANGE_FEE } from './nations.mjs';
import { cleanBadge, defaultBadge } from './badges.mjs';
import { GUILD_ROOMS } from './interiors.mjs';
import { moneyWords } from './money.mjs';

export const PARTY_MAX = 5;
export const GUILD_MAX = 30;
export const GUILD_FEE = 20000; // 2 Gold
export const GUILD_LEVEL = 20;
export const INVITE_MS = 24 * 3600 * 1000; // invites expire after a day
export const BADGE_FEE = 2000;          // 20 Silver to change a guild's badge
export const RECRUITERS_MAX = 3;        // members a Guild Master can make recruiters
export const NPC_FEE = 5000;            // 50 Silver a week for one of the Hall's recruiters
export const GUILD_ROOM_FEE = 10000;    // 1 Gold a week for a room of the guild's own
export const WEEK_MS = 7 * 24 * 3600 * 1000;
export const REQUEST_MS = 3 * 24 * 3600 * 1000; // a request to join waits up to 3 days
export const MAX_REQUESTS = 3;          // requests one player can have waiting at once
export const NPC_INVITES = 5;           // invites a hired recruiter keeps out at once
// the Hall's recruiters, for hire (one is picked by the guild's number)
export const NPC_RECRUITERS = ['Brannoc the Scout', 'Edda Quickquill', 'Old Harrow', 'Marisol Vane', 'Tobin Greaves', 'Ysolde Fenwick'];
export const npcName = (g) => NPC_RECRUITERS[g.id % NPC_RECRUITERS.length];

export const emptyGroups = () => ({ parties: [], guilds: [], invites: [], nations: [], requests: [], seeking: [], next: 1 });
const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const has = (list, name) => list.some((m) => same(m, name));
export const partyOf = (s, name) => s.parties.find((p) => has(p.members, name)) || null;
export const guildOf = (s, name) => s.guilds.find((g) => has(g.members, name)) || null;

// A guild's (or nation's) name: 3 to 24 letters, numbers and spaces, no bad words, not taken
export function checkGuildName(s, raw, list = s.guilds, what = 'guild') {
  const name = String(raw || '').trim().replace(/\s+/g, ' ');
  if (name.length < 3 || name.length > 24) return { error: `A ${what} name is 3 to 24 letters long.` };
  if (!/^[A-Za-z0-9 ']+$/.test(name)) return { error: 'Use only letters, numbers and spaces in the name.' };
  if (cleanText(name) !== name) return { error: 'Choose a cleaner name.' };
  if (list.some((g) => same(g.name, name))) return { error: `There is already a ${what} with that name.` };
  return { name };
}

function tidy(s, now) {
  s.invites = s.invites.filter((i) => now - i.at < INVITE_MS && (i.kind === 'party' ? s.parties.some((p) => p.id === i.group) : s.guilds.some((g) => g.id === i.group)));
  s.parties = s.parties.filter((p) => p.members.length > 1 || s.invites.some((i) => i.kind === 'party' && i.group === p.id));
  // join requests: gone when old, when the guild is gone, or (still waiting) when the player found a guild;
  // answered ones stay a day so the player sees the answer
  s.requests = (s.requests || []).filter((r) => s.guilds.some((g) => g.id === r.guild)
    && (r.status ? now - r.at < INVITE_MS : now - r.at < REQUEST_MS && !guildOf(s, r.from)));
  s.seeking = (s.seeking || []).filter((x) => now - x.at < REQUEST_MS && !guildOf(s, x.name));
  for (const g of s.guilds) if (g.recruiters) g.recruiters = g.recruiters.filter((n) => has(g.members, n) && !same(n, g.master));
}
export const isRecruiter = (g, name) => !!g && (same(g.master, name) || (g.recruiters || []).some((n) => same(n, name)) || false);
export const badgeOf = (g) => g?.badge || defaultBadge(g?.id || 0);

// Found a guild (the fee is taken by the caller once this succeeds)
// A monster's guild is a Dark Guild: it takes only monsters, as a player's guild takes only players
// Its badge is made from the pieces in data/badges.mjs (no pictures of one's own).
export function found(s, me, rawName, level, now = Date.now(), { dark = false, badge = null } = {}) {
  if (guildOf(s, me)) return { error: 'Leave your guild before founding another.' };
  if (level < GUILD_LEVEL) return { error: `You must be level ${GUILD_LEVEL} to found a guild.` };
  const check = checkGuildName(s, rawName);
  if (check.error) return check;
  const b = cleanBadge(badge);
  if (b.error) return b;
  const g = { id: s.next++, name: check.name, master: me, members: [me], created: now, badge: b.badge, ...(dark ? { dark: true } : {}) };
  s.guilds.push(g);
  return { ok: true, guild: g };
}

// ---------- nations ----------
// A player whose land holds 100 or more plots, all joined up, or who has claimed an uncharted island,
// can found a nation and name it, becoming its Emperor. `territory` is the size of their biggest
// joined-up piece of land, `isles` how many islands they claimed (every one of them, whatever its own
// name, is part of this one nation: discovery.mjs). Every
// passport they held is given up: they then design their nation's own flag and passport.
export const nationOf = (s, name) => (s.nations || []).find((n) => same(n.emperor, name)) || null;
export function foundNation(s, me, rawName, territory, isles = 0, now = Date.now()) {
  s.nations ||= [];
  if (nationOf(s, me)) return { error: 'You already rule a nation.' };
  if (territory < COUNTRY_PLOTS && !isles) return { error: `A nation needs ${COUNTRY_PLOTS} plots of land, all joined up, or an island you claimed. Your biggest joined-up land is ${territory} plots.` };
  const check = checkGuildName(s, rawName, s.nations, 'nation');
  if (check.error) return check;
  // an Emperor carries only their own nation's passport, which they design next (nations.mjs)
  const gaveUp = giveUpPassports(s, me, now);
  const n = { id: s.next++, name: check.name, emperor: me, created: now };
  s.nations.push(n);
  return { ok: true, nation: n, gaveUp };
}
// rename your nation: it costs a great deal (CHANGE_FEE), so a name is chosen with care.
// `coins`: the Emperor's purse. Returns { ok, cost } (the caller takes the coins).
export function renameNation(s, me, rawName, coins = 0) {
  const n = nationOf(s, me);
  if (!n) return { error: 'You do not rule a nation.' };
  const check = checkGuildName(s, rawName, s.nations.filter((x) => x !== n), 'nation');
  if (check.error) return check;
  if (check.name === n.name) return { error: 'That is already its name.' };
  if (coins < CHANGE_FEE) return { error: `Renaming a nation costs ${CHANGE_FEE / 10000} Gold.`, need: CHANGE_FEE };
  n.name = check.name;
  return { ok: true, cost: CHANGE_FEE };
}

// Invite a player (`to` is their exact username, already looked up) to your party or guild
// `toMonster` says whether the one invited is a monster (a Dark Guild takes only monsters)
export function invite(s, me, kind, to, now = Date.now(), toMonster = null) {
  tidy(s, now);
  if (!to) return { error: 'There is no player with that username.' };
  if (same(me, to)) return { error: "You can't invite yourself." };
  let group;
  if (kind === 'party') {
    group = partyOf(s, me);
    if (group && !same(group.leader, me)) return { error: 'Only the party leader can invite.' };
    if (partyOf(s, to)) return { error: `${to} is already in a party.` };
    if (group && group.members.length >= PARTY_MAX) return { error: `A party holds up to ${PARTY_MAX} players.` };
    if (!group) { group = { id: s.next++, leader: me, members: [me] }; s.parties.push(group); }
  } else if (kind === 'guild') {
    group = guildOf(s, me);
    if (!group) return { error: 'You are not in a guild.' };
    if (!isRecruiter(group, me)) return { error: 'Only the Guild Master and the guild\'s recruiters can invite.' };
    if (guildOf(s, to)) return { error: `${to} is already in a guild.` };
    if (toMonster !== null && !!group.dark !== !!toMonster) return { error: group.dark ? 'A Dark Guild takes only monsters.' : 'Monsters can only join a Dark Guild.' };
    if (group.members.length >= GUILD_MAX) return { error: `A guild holds up to ${GUILD_MAX} players.` };
  } else return { error: 'Invite to what?' };
  if (s.invites.some((i) => i.kind === kind && i.group === group.id && same(i.to, to))) return { error: `You already invited ${to}.` };
  s.invites.push({ id: s.next++, kind, group: group.id, from: me, to, at: now });
  return { ok: true };
}

export function respond(s, me, id, accept, now = Date.now()) {
  tidy(s, now);
  const inv = s.invites.find((i) => i.id === Number(id) && same(i.to, me));
  if (!inv) return { error: 'That invite has gone.' };
  s.invites = s.invites.filter((i) => i !== inv);
  if (!accept) { tidy(s, now); return { ok: true }; }
  if (inv.kind === 'party') {
    if (partyOf(s, me)) return { error: 'Leave your party first.' };
    const p = s.parties.find((x) => x.id === inv.group);
    if (!p) return { error: 'That party has broken up.' };
    if (p.members.length >= PARTY_MAX) return { error: 'That party is full.' };
    p.members.push(me);
  } else {
    if (guildOf(s, me)) return { error: 'Leave your guild first.' };
    const g = s.guilds.find((x) => x.id === inv.group);
    if (!g) return { error: 'That guild is gone.' };
    if (g.members.length >= GUILD_MAX) return { error: 'That guild is full.' };
    g.members.push(me);
  }
  return { ok: true };
}

export function leave(s, me, kind, now = Date.now()) {
  if (kind === 'party') {
    const p = partyOf(s, me);
    if (!p) return { error: 'You are not in a party.' };
    p.members = p.members.filter((m) => !same(m, me));
    if (same(p.leader, me)) p.leader = p.members[0] || null;
    if (p.members.length <= 1) { s.parties = s.parties.filter((x) => x !== p); s.invites = s.invites.filter((i) => !(i.kind === 'party' && i.group === p.id)); }
  } else {
    const g = guildOf(s, me);
    if (!g) return { error: 'You are not in a guild.' };
    if (same(g.master, me) && g.members.length > 1) return { error: 'Make someone else Guild Master first, or disband the guild.' };
    g.members = g.members.filter((m) => !same(m, me));
    if (!g.members.length) s.guilds = s.guilds.filter((x) => x !== g);
  }
  tidy(s, now);
  return { ok: true };
}

// The leader (or Guild Master) removes someone, hands over the lead, or (guilds) disbands
export function manage(s, me, kind, action, name, now = Date.now()) {
  const group = kind === 'party' ? partyOf(s, me) : guildOf(s, me);
  if (!group) return { error: `You are not in a ${kind}.` };
  const boss = kind === 'party' ? group.leader : group.master;
  if (!same(boss, me)) return { error: kind === 'party' ? 'Only the party leader can do that.' : 'Only the Guild Master can do that.' };
  if (action === 'disband') {
    if (kind === 'party') s.parties = s.parties.filter((x) => x !== group);
    else s.guilds = s.guilds.filter((x) => x !== group);
    s.invites = s.invites.filter((i) => !(i.kind === kind && i.group === group.id));
    return { ok: true };
  }
  const who = group.members.find((m) => same(m, name));
  if (!who || same(who, me)) return { error: 'Choose another member.' };
  if (action === 'remove') group.members = group.members.filter((m) => m !== who);
  else if (action === 'lead') { if (kind === 'party') group.leader = who; else group.master = who; }
  else return { error: 'Do what?' };
  if (kind === 'party' && group.members.length <= 1) s.parties = s.parties.filter((x) => x !== group);
  tidy(s, now);
  return { ok: true };
}

// What one player sees. `info(name)` adds { level, cls } for each member when it can.
// ---------- party lights ----------
// A party member taps a place on the world map: a pillar of light rises there for the whole party
// (one light each; a new one moves it). It goes out after PING_MS, or when its setter puts it out.
export const PING_MS = 30 * 60 * 1000;
export const PARTY_LIGHTS = ['#ffd23f', '#5ee0ff', '#ff8ad8', '#9dff6a', '#ffa64d']; // (by place in the party)
const fresh = (p, now) => (p.pings || []).filter((q) => now - q.at < PING_MS && has(p.members, q.by));
export function ping(s, me, spot, now = Date.now()) {
  const p = partyOf(s, me);
  if (!p) return { error: 'You are not in a party.' };
  const list = fresh(p, now).filter((q) => !same(q.by, me));
  if (spot) {
    const x = Number(spot.x), z = Number(spot.z);
    if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 1e6 || Math.abs(z) > 1e6) return { error: 'That place is off the map.' };
    list.push({ by: me, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, name: cleanText(String(spot.name || '')).slice(0, MARK_NAME) || 'Over here', at: now });
  }
  p.pings = list;
  return { ok: true };
}
// the lights shown to the party, each in its setter's colour
const partyLights = (p, now) => fresh(p, now).map((q) => ({ ...q, colour: PARTY_LIGHTS[Math.max(0, p.members.findIndex((m) => same(m, q.by))) % PARTY_LIGHTS.length] }));

export function view(s, me, info = () => null, now = Date.now()) {
  tidy(s, now);
  const p = partyOf(s, me), g = guildOf(s, me);
  const people = (list) => list.map((name) => ({ name, ...(info(name) || {}) }));
  const label = (i) => (i.kind === 'party' ? `${i.from}'s party` : s.guilds.find((x) => x.id === i.group)?.name || 'a guild');
  return {
    party: p ? { leader: p.leader, members: people(p.members), mine: same(p.leader, me), lights: partyLights(p, now), pending: s.invites.filter((i) => i.kind === 'party' && i.group === p.id).map((i) => i.to) } : null,
    guild: g ? { id: g.id, name: g.name, dark: !!g.dark, master: g.master, members: people(g.members), mine: same(g.master, me), pending: s.invites.filter((i) => i.kind === 'guild' && i.group === g.id).map((i) => i.to) } : null,
    invites: s.invites.filter((i) => same(i.to, me)).map((i) => ({ id: i.id, kind: i.kind, from: i.from, label: label(i) })),
    nation: nationOf(s, me) ? { name: nationOf(s, me).name } : null,
    hall: hallView(s, me, g, now),
  };
}

// ---------- badges, recruiters, join requests and guild rooms ----------
// What the Guild Hall shows a player: their guild's badge and how it recruits (and, for its Guild
// Master and recruiters, the requests waiting and the players looking for a guild), the requests
// they sent, and every guild of the realm.
function hallView(s, me, g, now) {
  const rec = isRecruiter(g, me);
  const room = g?.room && g.room.until > now ? g.room : null;
  const npc = g?.npc && g.npc.until > now ? { ...g.npc, name: npcName(g) } : null;
  return {
    guild: g ? {
      badge: badgeOf(g), recruiter: rec, recruiters: g.recruiters || [], minLevel: g.minLevel || 1, open: g.open !== false, npc, room,
      requests: rec ? s.requests.filter((r) => r.guild === g.id && !r.status).map((r) => ({ id: r.id, from: r.from, level: r.level, cls: r.cls, at: r.at })) : [],
      // players looking for a guild of this side whom nobody here has invited yet
      scout: rec ? s.seeking.filter((x) => !!x.monster === !!g.dark && !s.invites.some((i) => i.kind === 'guild' && i.group === g.id && same(i.to, x.name)))
        .sort((a, b) => b.level - a.level).slice(0, 20).map((x) => ({ name: x.name, level: x.level, cls: x.cls })) : [],
    } : null,
    myRequests: s.requests.filter((r) => same(r.from, me)).map((r) => ({ id: r.id, guild: s.guilds.find((x) => x.id === r.guild)?.name || 'a guild', status: r.status || null })),
    seeking: s.seeking.some((x) => same(x.name, me)),
    directory: s.guilds.map((x) => ({ id: x.id, name: x.name, badge: badgeOf(x), dark: !!x.dark, master: x.master, members: x.members.length, minLevel: x.minLevel || 1, open: x.open !== false, npc: !!(x.npc && x.npc.until > now) }))
      .sort((a, b) => b.members - a.members || a.name.localeCompare(b.name)).slice(0, 60),
  };
}

// The Hall's hired recruiters at work: each answers the requests sent to its guild (yes to those
// of its level and over while there is room, no to the rest) and invites players looking for a
// guild who are of its level. Returns true when it changed anything (so the caller saves).
export function npcWork(s, now = Date.now()) {
  tidy(s, now);
  let changed = false;
  for (const g of s.guilds) {
    if (!g.npc || g.npc.until <= now) continue;
    const min = g.npc.minLevel || 1;
    for (const r of s.requests) {
      if (r.guild !== g.id || r.status) continue;
      const yes = r.level >= min && g.members.length < GUILD_MAX && !guildOf(s, r.from);
      if (yes) g.members.push(r.from);
      r.status = yes ? 'accepted' : 'turned down'; r.at = now; changed = true;
    }
    let out = s.invites.filter((i) => i.kind === 'guild' && i.group === g.id && i.npc).length;
    for (const x of [...s.seeking].sort((a, b) => b.level - a.level)) {
      if (out >= NPC_INVITES || g.members.length + out >= GUILD_MAX) break;
      if (x.level < min || !!x.monster !== !!g.dark || guildOf(s, x.name)) continue;
      if (s.invites.some((i) => i.kind === 'guild' && i.group === g.id && same(i.to, x.name))) continue;
      s.invites.push({ id: s.next++, kind: 'guild', group: g.id, from: npcName(g), to: x.name, at: now, npc: true });
      out++; changed = true;
    }
  }
  if (changed) tidy(s, now);
  return changed;
}

// Everything else a guild does at the Hall. `ctx`: { coins, level, cls, monster } of the player.
// Returns { ok, cost } (the caller takes `cost` from their coins) or { error }.
export const GUILD_ACTIONS = ['badge', 'recruiter', 'rules', 'npc', 'npc-off', 'room', 'apply', 'unapply', 'decide', 'seek'];
export function guildAct(s, me, body = {}, { coins = 0, level = 1, cls = null, monster = false } = {}, now = Date.now()) {
  s.requests ||= []; s.seeking ||= [];
  tidy(s, now);
  const g = guildOf(s, me);
  const master = g && same(g.master, me);
  const pay = (cost, what) => (coins < cost ? { error: `You need ${moneyWords(cost)} for ${what}.`, need: cost } : null);
  switch (body.action) {
    case 'badge': {
      if (!master) return { error: 'Only the Guild Master can change the badge.' };
      const b = cleanBadge(body.badge);
      if (b.error) return b;
      const poor = pay(BADGE_FEE, 'a new badge');
      if (poor) return poor;
      g.badge = b.badge;
      return { ok: true, cost: BADGE_FEE };
    }
    case 'recruiter': {
      if (!master) return { error: 'Only the Guild Master can choose recruiters.' };
      const who = g.members.find((m) => same(m, body.name));
      if (!who || same(who, me)) return { error: 'Choose another member.' };
      g.recruiters ||= [];
      if (g.recruiters.some((n) => same(n, who))) g.recruiters = g.recruiters.filter((n) => !same(n, who));
      else if (g.recruiters.length >= RECRUITERS_MAX) return { error: `A guild can have up to ${RECRUITERS_MAX} recruiters.` };
      else g.recruiters.push(who);
      return { ok: true, cost: 0 };
    }
    case 'rules': {
      if (!master) return { error: 'Only the Guild Master can set who may ask to join.' };
      g.minLevel = Math.max(1, Math.min(1000, Math.floor(Number(body.minLevel) || 1)));
      g.open = body.open !== false;
      return { ok: true, cost: 0 };
    }
    case 'npc': {
      if (!master) return { error: 'Only the Guild Master can hire a recruiter.' };
      const poor = pay(NPC_FEE, 'a week of the recruiter\'s work');
      if (poor) return poor;
      g.npc = { until: Math.max(now, g.npc?.until || 0) + WEEK_MS, minLevel: Math.max(1, Math.min(1000, Math.floor(Number(body.minLevel) || g.npc?.minLevel || 1))) };
      return { ok: true, cost: NPC_FEE };
    }
    case 'npc-off': {
      if (!master) return { error: 'Only the Guild Master can let the recruiter go.' };
      g.npc = null;
      return { ok: true, cost: 0 };
    }
    case 'room': {
      if (!master) return { error: 'Only the Guild Master can rent the guild a room.' };
      const room = GUILD_ROOMS.find((r) => r.id === body.room);
      if (!room) return { error: 'There is no such room.' };
      const holder = s.guilds.find((x) => x !== g && x.room?.id === room.id && x.room.until > now);
      if (holder) return { error: `The ${room.name} is the ${holder.name}'s until their week is up.` };
      const held = g.room && g.room.until > now ? g.room : null;
      if (held && held.id !== room.id) return { error: `Your guild has the ${GUILD_ROOMS.find((r) => r.id === held.id)?.name || 'another room'} already.` };
      const poor = pay(GUILD_ROOM_FEE, 'a week in the room');
      if (poor) return poor;
      g.room = { id: room.id, until: (held?.until || now) + WEEK_MS };
      return { ok: true, cost: GUILD_ROOM_FEE };
    }
    case 'apply': {
      if (g) return { error: 'Leave your guild before asking to join another.' };
      const t = s.guilds.find((x) => x.id === Number(body.id));
      if (!t) return { error: 'That guild is gone.' };
      if (!!t.dark !== !!monster) return { error: t.dark ? 'A Dark Guild takes only monsters.' : 'Monsters can only join a Dark Guild.' };
      if (t.open === false) return { error: `The ${t.name} is not taking requests right now.` };
      if (level < (t.minLevel || 1)) return { error: `The ${t.name} takes players of level ${t.minLevel} and over.` };
      if (t.members.length >= GUILD_MAX) return { error: 'That guild is full.' };
      const mine = s.requests.filter((r) => same(r.from, me) && !r.status);
      if (mine.some((r) => r.guild === t.id)) return { error: `You already asked to join the ${t.name}.` };
      if (mine.length >= MAX_REQUESTS) return { error: `You can have up to ${MAX_REQUESTS} requests waiting.` };
      s.requests.push({ id: s.next++, guild: t.id, from: me, level, cls, at: now });
      return { ok: true, cost: 0 };
    }
    case 'unapply': {
      s.requests = s.requests.filter((r) => !(r.id === Number(body.id) && same(r.from, me)));
      return { ok: true, cost: 0 };
    }
    case 'decide': {
      const r = s.requests.find((x) => x.id === Number(body.id) && !x.status);
      if (!r || !g || r.guild !== g.id) return { error: 'That request has gone.' };
      if (!isRecruiter(g, me)) return { error: 'Only the Guild Master and recruiters answer requests.' };
      if (body.accept === true) {
        if (guildOf(s, r.from)) { r.status = 'turned down'; return { error: `${r.from} has joined another guild.` }; }
        if (g.members.length >= GUILD_MAX) return { error: 'Your guild is full.' };
        g.members.push(r.from);
      }
      r.status = body.accept === true ? 'accepted' : 'turned down'; r.at = now;
      return { ok: true, cost: 0 };
    }
    case 'seek': {
      if (g) return { error: 'You are in a guild already.' };
      if (s.seeking.some((x) => same(x.name, me))) s.seeking = s.seeking.filter((x) => !same(x.name, me));
      else s.seeking.push({ name: me, level, cls, monster: !!monster, at: now });
      return { ok: true, cost: 0 };
    }
    default: return { error: 'Do what?' };
  }
}
// the private chats a player is in
export function groupChannels(s, me) {
  const out = [];
  const p = partyOf(s, me), g = guildOf(s, me);
  if (p) out.push({ channel: `party:${p.id}`, label: 'Party' });
  if (g) out.push({ channel: `guild:${g.id}`, label: `Guild: ${g.name}` });
  return out;
}
export const emperorTitle = (s, name) => { const n = nationOf(s, name); return n ? `Emperor of ${n.name}` : null; };
// is this player a Guild Master (for the castle)?
export const isGuildMaster = (s, name) => s.guilds.some((g) => same(g.master, name));
