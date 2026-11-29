// Social class through houses kept on a higher ring, and paying the Guild to change class or race
// (public/js/data/standing.mjs). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../public/js/data/standing.mjs');

const NOW = 10 * S.WEEK_MS;
const born = { race: 'dwarf', cls: 'swordsman', level: 30, coins: 0 };

test('a house on a higher ring lifts you once kept a week, and stops counting when its upkeep lapses', () => {
  const kept = { house: 'noble3', paidUntil: NOW + S.WEEK_MS, keptSince: NOW - S.WEEK_MS };
  assert.equal(S.socialClass(born, [kept], NOW).tier, 'noble');
  const young = { ...kept, keptSince: NOW - 1000 };
  const r = S.socialClass(born, [young], NOW);
  assert.notEqual(r.tier, 'noble');
  assert.equal(r.rising.tier, 'noble');
  assert.notEqual(S.socialClass(born, [{ ...kept, paidUntil: NOW - 1 }], NOW).tier, 'noble', 'lapsed');
});

test('upkeep: a week at a time, at most four ahead, and a lapsed house starts its keeping over', () => {
  const h = { paidUntil: NOW + S.WEEK_MS, keptSince: NOW - 3 * S.WEEK_MS };
  assert.deepEqual(S.payUpkeep(h, 1, NOW), { paidUntil: NOW + 2 * S.WEEK_MS, keptSince: h.keptSince });
  assert.equal(S.payUpkeep(h, 4, NOW), null, 'more than four weeks ahead');
  assert.deepEqual(S.payUpkeep({ paidUntil: NOW - 5, keptSince: 1 }, 1, NOW), { paidUntil: NOW + S.WEEK_MS, keptSince: NOW });
});

test('changing class or race: coins, once a week, own side only, not for children or court members', () => {
  const rich = { ...born, coins: S.RACE_CHANGE };
  assert.equal(S.changeBlocked(rich, { cls: 'mage' }, NOW), '');
  assert.equal(S.changeBlocked(rich, { race: 'elf' }, NOW), '');
  assert.match(S.changeBlocked(born, { cls: 'mage' }, NOW), /costs/);
  assert.match(S.changeBlocked(rich, { race: 'goblin' }, NOW), /player race/);
  assert.match(S.changeBlocked({ ...rich, changedAt: NOW - 1000 }, { cls: 'mage' }, NOW), /not long ago/);
  assert.match(S.changeBlocked({ ...rich, child: { age: 6 } }, { cls: 'mage' }, NOW), /Children/);
  assert.match(S.changeBlocked({ ...rich, race: 'goblin' }, { race: 'orc', crowned: true }, NOW), /Monster Court|no such race/);
});
