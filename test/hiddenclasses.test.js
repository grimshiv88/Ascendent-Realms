// Hidden classes opened by strange deeds (public/js/data/hiddenclasses.mjs). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../public/js/data/hiddenclasses.mjs');
const G = require('../public/js/data/game-data.mjs');
const S = require('../public/js/data/standing.mjs');
const { SKILLS, randomSkill } = require('../public/js/data/skills.mjs');
const { ITEMS } = require('../public/js/data/items.mjs');

const grown = () => ({ race: 'dwarf', cls: 'swordsman', level: 30, coins: 1e6, stats: { str: 19, agi: 8, dex: 13, sta: 13, int: 7 }, elements: ['Earth'] });

test('hidden classes are never offered at birth, at school or for coins', () => {
  for (const id of Object.keys(H.HIDDEN_CLASSES)) {
    assert.ok(G.CLASSES[id]?.hidden && G.CLASSES[id].secret, id);
    assert.ok(!G.STARTER_CLASSES.includes(id), id);
    assert.match(S.changeBlocked(grown(), { cls: id }), /no such class/);
    assert.ok(SKILLS[H.HIDDEN_CLASSES[id].skill]?.secret === id, `${id} has its own skill`);
    assert.ok(!ITEMS[`stone_${H.HIDDEN_CLASSES[id].skill}`], 'no Skill Stone for it');
  }
});

test('a tally hints halfway, opens the path at its goal, and only then can it be taken', () => {
  const c = grown();
  assert.deepEqual(H.bumpTally(c, 'fists', 499), []);
  assert.deepEqual(H.bumpTally(c, 'fists', 1), [{ hint: 'iron_fist' }]);
  assert.match(H.awakenBlocked(c, 'iron_fist'), /not open/);
  assert.deepEqual(H.bumpTally(c, 'fists', 500), [{ open: 'iron_fist' }]);
  assert.deepEqual(H.pathsOpen(c), ['iron_fist']);
  assert.match(H.awakenBlocked({ ...c, child: { age: 5 } }, 'iron_fist'), /Children/);
});

test('awakening swaps the class bonus, is remembered, and the Guild can give it back later', () => {
  const c = grown();
  H.bumpTally(c, 'giants', 30);
  assert.equal(G.awakenClass(c, 'giant_slayer'), '');
  assert.equal(c.cls, 'giant_slayer');
  assert.deepEqual(c.awakened, ['giant_slayer']);
  assert.equal(c.stats.str, 19 - 5 + 6);
  assert.deepEqual(H.pathsOpen(c), []);
  assert.match(G.awakenClass(c, 'giant_slayer'), /already/);
  assert.ok(G.changeClass(c, 'tank'));
  assert.match(H.awakenBlocked(c, 'giant_slayer'), /once already/);
  assert.equal(S.changeBlocked(c, { cls: 'giant_slayer' }), '', 'the Guild writes you back into it');
  assert.match(S.changeBlocked(c, { cls: 'nightblade' }), /no such class/);
});

test('saved tallies: known ones only, whole numbers, never lower than before', () => {
  assert.deepEqual(H.cleanSecrets({ fists: 10, night: -3, bogus: 9, giants: 2.5 }, { night: 4, giants: 1 }), { fists: 10, night: 4, giants: 1 });
});

test('a hidden class\'s own skill is never given at random', () => {
  const c = { ...grown(), skills: [] };
  for (let i = 0; i < 400; i++) assert.ok(!SKILLS[randomSkill({ ...c, cls: 'iron_fist' }, () => i / 400)]?.secret);
});
