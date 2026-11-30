// Skills and spells only of your own element (2026-11-30). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../public/js/data/elements.mjs');
const { SKILLS, randomSkill } = require('../public/js/data/skills.mjs');
const { SPELLS, randomSpell } = require('../public/js/data/spells.mjs');
const { ITEMS, randomStone } = require('../public/js/data/items.mjs');
const M = require('../public/js/data/mentors.mjs');

const elf = { race: 'elf', cls: 'swordsman', level: 1000, elements: ['Wind'], skills: [], spells: [] };

test('only your own element, or none, fits; an admin can give one on purpose', () => {
  assert.ok(E.fitsElement(elf, 'Wind'));
  assert.ok(E.fitsElement(elf, 'Steel') && E.fitsElement(elf, 'Gold') && E.fitsElement(elf, undefined));
  assert.ok(!E.fitsElement(elf, 'Fire') && !E.fitsElement(elf, 'Earth'));
  assert.ok(E.mayHold({ ...elf, elementWaived: ['ember_strike'] }, 'ember_strike', 'Fire'));
});

test('random skills, spells and Skill Stones all fit', () => {
  for (let i = 0; i < 400; i++) {
    const r = () => i / 400;
    assert.ok(E.fitsElement(elf, SKILLS[randomSkill(elf, r)].el));
    assert.equal(SPELLS[randomSpell(elf, r)].element, 'Wind');
    assert.ok(E.fitsElement(elf, SKILLS[ITEMS[randomStone((el) => E.fitsElement(elf, el), r)].skill].el));
  }
});

test('a master only teaches a technique of your element', () => {
  const m = Object.values(M.MENTOR).find((x) => SKILLS[x.teaches].el === 'Fire');
  // (their secret quest is open and its tasks are done)
  const quest = { knightQuests: { [m.teaches]: { at: 1, base: {} } }, deeds: Object.fromEntries(M.KNIGHT_QUESTS[m.teaches].trials.map(([d, n]) => [d, n])) };
  const ask = (c) => M.mentorAnswer(m, c, { known: [], lost: {}, el: 'Fire', fits: (el) => E.fitsElement(c, el) });
  assert.ok(!ask({ ...elf, ...quest }).ok);
  assert.match(ask({ ...elf, ...quest }).line, /no longer your element/);
  assert.ok(ask({ ...elf, ...quest, elements: ['Fire'] }).ok);
});
