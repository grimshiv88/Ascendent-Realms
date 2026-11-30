// Horses, dragons, hatchlings, farm animals and boats are not things in the bag: they show in the
// Pets, mounts & ships window (public/js/petsui.js) and take no bag space, but stay in
// character.inventory so old saves and trades keep them. Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../public/js/data/items.mjs');

test('owned creatures and boats take no bag space', () => {
  for (const id of ['riding_horse', 'tamed_fire_dragon', 'stock_cow', 'boat_galleon', 'hatchling_fire_dragon']) assert.ok(I.isOwned(id), id);
  for (const id of ['arrow', 'hay', 'iron_mace', 'egg_fire_dragon', 'dragon_bridle']) assert.ok(!I.isOwned(id), id);
  const inv = [{ id: 'arrow', n: 20 }, { id: 'riding_horse', n: 1 }, { id: 'stock_cow', n: 3 }, { id: 'boat_rowboat', n: 1 }, { id: 'hay', n: 4 }];
  assert.equal(I.bagSpaces(inv), 2);
});
