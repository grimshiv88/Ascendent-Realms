// Your family's house is found from your character, on the street by its door (the Home mark on the maps)
// Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { familyOf, familyHome, houseDoor } = require('../public/js/data/birth.mjs');

test('a child and a grown-up both find their family house', () => {
  const fam = familyOf('central', 5, 'elf');
  const door = houseDoor('central', 5);
  for (const c of [{ child: { family: fam } }, { family: fam }]) {
    const h = familyHome(c);
    assert.equal(h.x, door.x); assert.equal(h.z, door.z);
    assert.equal(h.city, 'central'); assert.equal(h.area, door.area);
    assert.deepEqual(h.parents, fam.parents.map((p) => p.name));
  }
});

test('monster cities too, and no home without a family', () => {
  const h = familyHome({ child: { family: familyOf('ashgrave', 3, 'goblin') } });
  assert.ok(Number.isFinite(h.x) && Number.isFinite(h.z));
  assert.equal(familyHome({}), null);
  assert.equal(familyHome(null), null);
});
