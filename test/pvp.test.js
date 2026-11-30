// Fights between players out in the wild (server/live/pvp.js, public/js/data/pvp.mjs), elements
// (data/elements.mjs) and the wait after a death (data/life.mjs). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHub } = require('../server/live/hub');
const V = require('../public/js/data/pvp.mjs');
const E = require('../public/js/data/elements.mjs');
const L = require('../public/js/data/life.mjs');
const WL = require('../public/js/data/world-layout.mjs');

const BODY = { race: 'goblin', form: 'monster', stage: 0, look: {}, gear: {} };

// a spot well away from every town and city, where players may fight
const WILD = (() => {
  for (let x = 3000; x < 200000; x += 977) if (!WL.safeZoneAt(x, 1234) && !WL.safeZoneAt(x + 40, 1234)) return { x, z: 1234 };
  throw new Error('no wild ground found');
})();
const TOWN = WL.placesWithPositions().find((p) => !p.cave && !p.city);

const hero = (over = {}) => ({
  name: 'Hero', race: 'dwarf', cls: 'swordsman', level: 20, elements: ['Earth'],
  stats: { str: 20, agi: 10, dex: 10, sta: 15, int: 8 }, inventory: [{ id: 'rusty_sword', n: 1, uid: 'w1' }], equipped: { weapon: 'w1' },
  skills: ['rising_cut'], techniques: [], spells: [], ...over,
});

function world() {
  let t = 1_000_000;
  const kills = [];
  const hub = createHub({ now: () => t, onKill: (k, v) => { kills.push([k.id, v.id]); return t + L.DEATH_WAIT_MS; } });
  const add = (id, at = WILD, c = hero()) => {
    const got = [];
    const p = hub.join({ id, username: `p${id}` }, { send: (s) => got.push(JSON.parse(s)), buffered: () => 0 });
    hub.setBody(p, BODY);
    hub.move(p, { x: at.x, y: 0, z: at.z, h: 0, s: 0, p: '', pl: at.pl || 'out' });
    hub.setFighter(id, V.fighterOf(c));
    return { p, got, last: (k) => got.filter((m) => m.t === k).pop() };
  };
  return { hub, add, kills, wait: (ms) => { t += ms; } };
}

test('a swing out in the wild lands, and the server works out the damage', () => {
  const w = world();
  const a = w.add(1), b = w.add(2, { x: WILD.x + 1.5, z: WILD.z });
  w.wait(V.SHIELD_MS);
  assert.ok(w.hub.hit(a.p, { o: [2], k: 'swing', n: 1 }));
  const hurt = b.last('hurt');
  assert.ok(hurt && hurt.dmg > 0, 'the other player was hurt');
  assert.equal(hurt.by, 'p1');
  assert.equal(a.last('hit').o, 2);
  assert.equal(b.p.hp, b.p.maxHp - hurt.dmg);
});

test('no blows in a town, on a child, from too far, or faster than a weapon swings', () => {
  const w = world();
  const a = w.add(1), far = w.add(3, { x: WILD.x + 40, z: WILD.z }), kid = w.add(4, { x: WILD.x + 1, z: WILD.z }, hero({ child: { age: 5 } }));
  w.wait(V.SHIELD_MS);
  assert.ok(w.hub.hit(a.p, { o: [3, 4], k: 'swing' }));
  assert.ok(!far.last('hurt') && !kid.last('hurt'), 'too far, and a child');
  const t1 = w.add(5, { x: TOWN.x, z: TOWN.z }), t2 = w.add(6, { x: TOWN.x + 1, z: TOWN.z });
  w.wait(V.SHIELD_MS);
  assert.equal(w.hub.hit(t1.p, { o: [6], k: 'swing' }), false, 'safe ground');
  assert.ok(!t2.last('hurt'));
  const b = w.add(2, { x: WILD.x + 1, z: WILD.z });
  w.wait(V.SHIELD_MS);
  assert.ok(w.hub.hit(a.p, { o: [2], k: 'swing' }));
  assert.equal(w.hub.hit(a.p, { o: [2], k: 'swing' }), false, 'too soon after the last swing');
});

test('skills and spells must be your own; a combo cannot be made stronger than it is', () => {
  const f = V.fighterOf(hero());
  assert.ok(V.blowOf(f, { k: 'skill', id: 'rising_cut' }));
  assert.equal(V.blowOf(f, { k: 'skill', id: 'executioner' }), null, 'a skill they do not have');
  assert.equal(V.blowOf(f, { k: 'spell', id: 'fire_bolt' }), null, 'a spell they do not have');
  assert.ok(V.blowOf(f, { k: 'swing', n: 99 }).mult <= 1.45, 'a swing is capped at the strongest combo blow');
  assert.equal(V.blowOf(f, { k: 'arrow' }), null, 'no bow, no arrows');
});

test('a killing blow: the victim is told, the wait starts, and they cannot be hit while they rest', async () => {
  const w = world();
  const a = w.add(1), b = w.add(2, { x: WILD.x + 1, z: WILD.z });
  w.wait(V.SHIELD_MS);
  b.p.hp = 1;
  w.hub.hit(a.p, { o: [2], k: 'swing' });
  assert.equal(b.last('dead').by, 'p1');
  assert.equal(a.last('kill').name, 'p2');
  assert.deepEqual(w.kills, [[1, 2]]);
  await new Promise((r) => setImmediate(r));
  w.wait(1000);
  const before = b.got.length;
  w.hub.hit(a.p, { o: [2], k: 'swing' });
  assert.equal(b.got.length, before, 'resting: no blows land');
});

test('HP from the game: a fall is taken at once, a rise in a fight only slowly', () => {
  const w = world();
  const a = w.add(1), b = w.add(2, { x: WILD.x + 1, z: WILD.z });
  w.wait(V.SHIELD_MS);
  w.hub.hit(a.p, { o: [2], k: 'swing' });
  const low = b.p.hp;
  w.hub.reportHp(b.p, b.p.maxHp);
  assert.ok(b.p.hp < b.p.maxHp, 'not healed to full in the middle of a fight');
  w.wait(V.COMBAT_MS + 1);
  w.hub.reportHp(b.p, b.p.maxHp);
  assert.equal(b.p.hp, b.p.maxHp, 'out of the fight it is taken');
  w.hub.reportHp(b.p, low - 5);
  assert.equal(b.p.hp, low - 5);
});

test('elements: your own strongest, others weaker, the opposite not at all', () => {
  const c = { elements: ['Fire', 'Earth'] };
  assert.equal(E.affinity(c, 'Fire'), 'own');
  assert.equal(E.affinity(c, 'Water'), 'opposite');
  assert.equal(E.affinity(c, 'Wind'), 'opposite');
  assert.equal(E.affinity(c, 'Light'), 'other');
  assert.equal(E.affinity(c, 'Steel'), 'none');
  assert.equal(E.elementPower(c, 'Water'), 0);
  assert.ok(E.elementPower(c, 'Fire') > E.elementPower(c, 'Steel') && E.elementPower(c, 'Steel') > E.elementPower(c, 'Light'));
  // born with both halves of a pair: both are theirs
  assert.equal(E.affinity({ elements: ['Fire', 'Water'] }, 'Water'), 'own');
  // a fighter can't strike a skill of the element opposite theirs, even one they hold
  const { SKILLS } = require('../public/js/data/skills.mjs');
  const water = Object.keys(SKILLS).find((id) => SKILLS[id].el === 'Water' && SKILLS[id].mult);
  assert.equal(V.blowOf(V.fighterOf(hero({ elements: ['Fire'], skills: [water] })), { k: 'skill', id: water }), null);
  assert.ok(V.blowOf(V.fighterOf(hero({ elements: ['Water'], skills: [water] })), { k: 'skill', id: water }));
});

test('a death means a wait; from level 250 only a player\'s hand makes you wait; no death is final', () => {
  assert.equal(L.deathOutcome({ level: 10 }, 'monster').waitMs, 0, 'below level 25: no wait');
  assert.equal(L.deathOutcome({ level: 10 }, 'player').waitMs, 0);
  assert.equal(L.deathOutcome({ level: 25 }, 'monster').waitMs, L.DEATH_WAIT_MS);
  assert.equal(L.deathOutcome({ level: 300 }, 'monster').waitMs, 0);
  assert.equal(L.deathOutcome({ level: 300 }, 'player').waitMs, L.DEATH_WAIT_MS);
  assert.deepEqual(L.deathOutcome({ level: 40 }, 'age'), { waitMs: L.DEATH_WAIT_MS, renewed: true }, 'old age is never final');
  assert.equal(L.downFor({ downUntil: 5000 }, 4000), 1000);
  assert.equal(L.downFor({}, 4000), 0);
});

test('the death wait is 10 minutes, and an admin can switch it off for everyone or for one player', () => {
  assert.equal(L.DEATH_WAIT_MS, 10 * 60 * 1000);
  assert.equal(L.deathOutcome({ level: 40 }, 'player', true).waitMs, 0, 'off for everyone');
  assert.equal(L.deathOutcome({ level: 40, deathWaitOff: true }, 'monster', false).waitMs, 0, 'off for this one player');
  assert.equal(L.deathOutcome({ level: 40 }, 'monster', false).waitMs, L.DEATH_WAIT_MS, 'on for the rest');
  assert.equal(L.deathOutcome({ level: 40, deathWaitOff: true }, 'age').renewed, true, 'old age still renews you');
  L.setDeathWaitForAll(true);
  assert.equal(L.deathOutcome({ level: 40 }, 'monster').waitMs, 0, 'the game takes what came with the character');
  L.setDeathWaitForAll(false);
});
