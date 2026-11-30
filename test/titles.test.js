// Titles (public/js/data/titles.mjs): earning, wearing, bonuses, firsts and the owner's changes.
// Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../public/js/data/titles.mjs');
const { cleanBody } = require('../public/js/data/presence.mjs');

const hero = (more = {}) => ({ race: 'goblin', level: 10, deeds: {}, found: { lands: ['warrens'], towns: {} }, lifeSkills: {}, ...more });

test('a deed title is earned at its goal, and only worn ones give their bonus', () => {
  const c = hero({ deeds: { 'kill:slime': 99 } });
  assert.ok(!T.holdsTitle(c, 'slime_slayer'));
  T.addDeed(c, 'kill:slime');
  assert.ok(T.earnedTitles(c).includes('slime_slayer'));
  assert.equal(T.titleBonus(c, 'atk'), 0, 'not worn yet');
  c.titlesWorn = ['slime_slayer'];
  assert.equal(T.titleBonus(c, 'atk'), 0.02);
  assert.equal(T.titleBonus(c, 'def'), 0);
  c.titlesWorn = ['goblin_hunter']; // (not held: no bonus, and not worn)
  assert.deepEqual(T.wornTitles(c), []);
});

test('up to three titles are worn at once, and their bonuses add up', () => {
  const c = hero({ level: 500, deeds: { 'kill:slime': 1000, 'kill:goblin': 100, kill: 500 } });
  c.titlesWorn = T.cleanWorn(['slime_slayer', 'slime_bane', 'slime_slayer', 'goblin_hunter', 'seasoned', 'made_up']);
  assert.deepEqual(c.titlesWorn, ['slime_slayer', 'slime_bane', 'goblin_hunter'], 'no repeats, only real titles, at most 3');
  assert.equal(T.MAX_WORN, 3);
  assert.equal(T.titleBonus(c, 'atk'), 0.08, '+2% +4% +2% ATK');
  assert.equal(T.titleBonus(c, 'hp'), 0, 'Seasoned is held but not worn');
  // an older save wore a single title
  assert.deepEqual(T.wornTitles(hero({ level: 50, title: 'seasoned' })).map((t) => t.id), ['seasoned']);
});

test('deeds only ever go up and only known counts are kept', () => {
  assert.deepEqual(T.cleanDeeds({ kill: 5, 'kill:slime': -3, made_up: 9 }, { kill: 8, boss: 2 }), { kill: 8, boss: 2 });
  assert.equal(T.addDeed({}, 'not_a_deed'), 0);
});

test('monster families', () => {
  assert.equal(T.killGroup('frostslime'), 'slime');
  assert.equal(T.killGroup('ogrelord'), 'goblin');
  assert.equal(T.killGroup('serpent'), 'mire');
  assert.equal(T.killGroup('king_goblin'), 'king');
  assert.equal(T.killGroup('a_deer'), null);
});

test('firsts: a land counts only if it is not your own homeland; levels count as reached', () => {
  const c = hero({ found: { lands: ['warrens', 'heart'], towns: {} } });
  assert.ok(T.mayClaimFirst(c, 'first_heart'));
  assert.ok(!T.mayClaimFirst(c, 'first_warrens'), 'the goblins\' own homeland');
  assert.ok(!T.mayClaimFirst(c, 'first_lv100'));
  assert.ok(T.mayClaimFirst({ ...c, level: 100 }, 'first_lv100'));
  assert.ok(!T.mayClaimFirst(c, 'slime_slayer'), 'not a first');
  assert.ok(!T.holdsTitle({ ...c, level: 100 }, 'first_lv100'), 'held only once the server gives it');
  assert.ok(T.holdsTitle({ ...c, titlesGiven: ['first_lv100'] }, 'first_lv100'));
});

test('the owner can give any title, and a taken one stays away even with the deed done', () => {
  const c = hero({ deeds: { 'kill:slime': 500 }, titlesGiven: ['realm_tester'], titlesTaken: ['slime_slayer'] });
  assert.deepEqual(T.earnedTitles(c), ['realm_tester']);
  assert.ok(!T.holdsTitle(hero(), 'realm_tester'), 'given titles cannot be earned');
});

test('hidden titles exist and given ones have no deed', () => {
  assert.ok(T.TITLE_LIST.filter((t) => t.kind === 'hidden').length >= 3);
  for (const t of T.TITLE_LIST) {
    assert.ok(t.bonus.pct > 0 && t.bonus.pct <= 5, `${t.id}: a small bonus`);
    assert.ok(T.BONUS_NAMES[t.bonus.stat], `${t.id}: a known stat`);
  }
});

test('other players see only real title ids, at most three', () => {
  assert.deepEqual(cleanBody({ race: 'elf', titles: ['slime_slayer', '<b>King</b>', 'seasoned', 'huntsman', 'wanderer'] }).titles, ['slime_slayer', 'seasoned', 'huntsman']);
  assert.deepEqual(cleanBody({ race: 'elf', title: 'slime_slayer' }).titles, ['slime_slayer'], 'an older game sends one title');
  assert.equal(cleanBody({ race: 'elf', titles: ['<b>King</b>'] }).titles, undefined);
});
