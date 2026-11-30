// Founding a guild with a badge, recruiters (members and the Hall's own), join requests and guild
// rooms (public/js/data/groups.mjs, badges.mjs). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../public/js/data/groups.mjs');
const B = require('../public/js/data/badges.mjs');

const badge = { shape: 'shield', pattern: 'halves', symbol: 'wolf', colors: ['royal', 'gold', 'white'] };
const NOW = 1e12;
const rich = { coins: 1e6, level: 40 };
const guild = () => {
  const s = G.emptyGroups();
  assert.ok(G.found(s, 'Ana', 'Wolves', 30, NOW, { badge }).ok);
  return s;
};

test('a guild costs 2 Gold and needs a badge made of the pieces on offer', () => {
  assert.equal(G.GUILD_FEE, 20000);
  const s = G.emptyGroups();
  assert.match(G.found(s, 'Ana', 'Wolves', 30, NOW).error, /badge/);
  assert.match(G.found(s, 'Ana', 'Wolves', 30, NOW, { badge: { ...badge, symbol: 'my-picture' } }).error, /symbol/);
  assert.match(G.found(s, 'Ana', 'Wolves', 30, NOW, { badge: { ...badge, colors: ['royal', 'gold', 'royal'] } }).error, /different colour/);
  assert.ok(G.found(s, 'Ana', 'Wolves', 30, NOW, { badge }).ok);
  assert.deepEqual(G.view(s, 'Ana', () => null, NOW).hall.guild.badge, badge);
});

test('every piece draws, and no badge piece is a religious symbol', () => {
  for (const sym of B.SYMBOLS) assert.match(B.badgeSvg({ ...badge, symbol: sym.id }), /^<svg/);
  const names = B.SYMBOLS.map((x) => x.id).join(' ');
  for (const bad of ['cross', 'crescent', 'moon', 'hexagram', 'pentagram', 'ankh', 'om']) assert.ok(!names.split(' ').includes(bad), bad);
  assert.ok(B.cleanBadge(B.defaultBadge(7)).badge, 'old guilds get a good badge');
});

test('players ask to join; the Guild Master or a recruiter answers', () => {
  const s = guild();
  G.found(s, 'Bo', 'Bears', 30, NOW, { badge });
  assert.ok(G.guildAct(s, 'Cy', { action: 'apply', id: 1 }, { level: 10 }, NOW).ok);
  assert.match(G.guildAct(s, 'Cy', { action: 'apply', id: 1 }, { level: 10 }, NOW).error, /already/);
  // only the master or a recruiter answers
  const req = s.requests[0].id;
  assert.match(G.guildAct(s, 'Bo', { action: 'decide', id: req, accept: true }, rich, NOW).error, /gone/);
  G.invite(s, 'Ana', 'guild', 'Di', NOW);
  G.respond(s, 'Di', s.invites[0].id, true, NOW);
  assert.match(G.guildAct(s, 'Di', { action: 'decide', id: req, accept: true }, rich, NOW).error, /recruiters/);
  assert.ok(G.guildAct(s, 'Ana', { action: 'recruiter', name: 'Di' }, rich, NOW).ok);
  assert.ok(G.guildAct(s, 'Di', { action: 'decide', id: req, accept: true }, rich, NOW).ok);
  assert.equal(G.guildOf(s, 'Cy').name, 'Wolves');
  // a recruiter can invite too
  assert.ok(G.invite(s, 'Di', 'guild', 'Ed', NOW).ok);
});

test('the lowest level and closing requests are kept', () => {
  const s = guild();
  assert.ok(G.guildAct(s, 'Ana', { action: 'rules', minLevel: 50, open: true }, rich, NOW).ok);
  assert.match(G.guildAct(s, 'Cy', { action: 'apply', id: 1 }, { level: 10 }, NOW).error, /level 50/);
  G.guildAct(s, 'Ana', { action: 'rules', minLevel: 1, open: false }, rich, NOW);
  assert.match(G.guildAct(s, 'Cy', { action: 'apply', id: 1 }, { level: 10 }, NOW).error, /not taking/);
  assert.match(G.guildAct(s, 'Gob', { action: 'apply', id: 1 }, { level: 90, monster: true }, NOW).error, /Dark Guild/);
});

test('a hired recruiter answers requests by level and invites players looking for a guild', () => {
  const s = guild();
  assert.match(G.guildAct(s, 'Ana', { action: 'npc', minLevel: 30 }, { coins: 10 }, NOW).error, /need/);
  const r = G.guildAct(s, 'Ana', { action: 'npc', minLevel: 30 }, rich, NOW);
  assert.equal(r.cost, G.NPC_FEE);
  G.guildAct(s, 'Lo', { action: 'apply', id: 1 }, { level: 12 }, NOW);
  G.guildAct(s, 'Hi', { action: 'apply', id: 1 }, { level: 45 }, NOW);
  G.guildAct(s, 'Seeker', { action: 'seek' }, { level: 60 }, NOW);
  G.guildAct(s, 'Weak', { action: 'seek' }, { level: 5 }, NOW);
  assert.ok(G.npcWork(s, NOW + 1));
  assert.equal(G.guildOf(s, 'Hi')?.name, 'Wolves');
  assert.equal(G.guildOf(s, 'Lo'), null);
  assert.equal(G.view(s, 'Lo', () => null, NOW + 2).hall.myRequests[0].status, 'turned down');
  assert.deepEqual(s.invites.map((i) => i.to), ['Seeker']);
  assert.equal(G.npcWork(s, NOW + 3), false, 'nothing new to do');
  // a week later the recruiter has gone home
  G.guildAct(s, 'Late', { action: 'apply', id: 1 }, { level: 99 }, NOW + G.WEEK_MS + 10);
  assert.equal(G.npcWork(s, NOW + G.WEEK_MS + 20), false);
});

test('a guild rents a room of its own by the week; another guild cannot take it', () => {
  const s = guild();
  G.found(s, 'Bo', 'Bears', 30, NOW, { badge });
  assert.equal(G.guildAct(s, 'Ana', { action: 'room', room: 'guild1' }, rich, NOW).cost, G.GUILD_ROOM_FEE);
  assert.match(G.guildAct(s, 'Bo', { action: 'room', room: 'guild1' }, rich, NOW).error, /Wolves/);
  assert.match(G.guildAct(s, 'Ana', { action: 'room', room: 'guild2' }, rich, NOW).error, /already/);
  G.guildAct(s, 'Ana', { action: 'room', room: 'guild1' }, rich, NOW); // another week
  assert.equal(G.view(s, 'Ana', () => null, NOW).hall.guild.room.until, NOW + 2 * G.WEEK_MS);
  assert.ok(G.guildAct(s, 'Bo', { action: 'room', room: 'guild1' }, rich, NOW + 2 * G.WEEK_MS + 1).ok, 'free again when the time is up');
});
