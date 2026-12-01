// Party lights: a place a party member taps on the world map lights up for the whole party
// (public/js/data/groups.mjs ping). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../public/js/data/groups.mjs');

const NOW = 1e12;
const party = () => {
  const s = G.emptyGroups();
  assert.ok(G.invite(s, 'Ana', 'party', 'Bo', NOW).ok);
  assert.ok(G.respond(s, 'Bo', s.invites[0].id, true, NOW).ok);
  return s;
};

test('a light needs a party', () => {
  const s = G.emptyGroups();
  assert.match(G.ping(s, 'Ana', { x: 1, z: 2 }, NOW).error, /party/);
});

test('every member sees the light, in its setter\'s colour; a new one moves it', () => {
  const s = party();
  assert.ok(G.ping(s, 'Ana', { x: 100.04, z: -50, name: 'Den here' }, NOW).ok);
  const seen = G.view(s, 'Bo', () => null, NOW).party.lights;
  assert.equal(seen.length, 1);
  assert.deepEqual([seen[0].by, seen[0].x, seen[0].z, seen[0].name, seen[0].colour], ['Ana', 100, -50, 'Den here', G.PARTY_LIGHTS[0]]);
  assert.ok(G.ping(s, 'Ana', { x: 5, z: 5 }, NOW + 1000).ok);
  const again = G.view(s, 'Bo', () => null, NOW + 1000).party.lights;
  assert.equal(again.length, 1);
  assert.equal(again[0].x, 5);
  assert.equal(again[0].name, 'Over here');
  assert.ok(G.ping(s, 'Bo', { x: 9, z: 9 }, NOW + 1000).ok);
  const both = G.view(s, 'Ana', () => null, NOW + 1000).party.lights;
  assert.equal(both.length, 2);
  assert.equal(both.find((q) => q.by === 'Bo').colour, G.PARTY_LIGHTS[1]);
});

test('a light goes out when put out, after half an hour, or when its setter leaves', () => {
  const s = party();
  G.ping(s, 'Ana', { x: 1, z: 1 }, NOW);
  assert.ok(G.ping(s, 'Ana', null, NOW).ok);
  assert.equal(G.view(s, 'Bo', () => null, NOW).party.lights.length, 0);
  G.ping(s, 'Ana', { x: 1, z: 1 }, NOW);
  assert.equal(G.view(s, 'Bo', () => null, NOW + G.PING_MS + 1).party.lights.length, 0);
  G.invite(s, 'Ana', 'party', 'Cy', NOW);
  G.respond(s, 'Cy', s.invites.find((i) => i.to === 'Cy').id, true, NOW);
  G.ping(s, 'Bo', { x: 2, z: 2 }, NOW);
  G.leave(s, 'Bo', 'party', NOW);
  assert.ok(!G.view(s, 'Cy', () => null, NOW).party.lights.some((q) => q.by === 'Bo'));
});

test('a light far off the map, or not a number, is refused', () => {
  const s = party();
  assert.ok(G.ping(s, 'Ana', { x: 'here', z: 1 }, NOW).error);
  assert.ok(G.ping(s, 'Ana', { x: 5e6, z: 1 }, NOW).error);
});
