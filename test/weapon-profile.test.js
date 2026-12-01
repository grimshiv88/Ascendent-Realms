// How a weapon handles, as the Codex shows it beside its turning model (public/js/data/items.mjs
// weaponProfile): every number comes from the weapon's own game values. Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { ITEMS, weaponProfile, weaponReach } = require('../public/js/data/items.mjs');

const weapons = Object.entries(ITEMS).filter(([, it]) => it.kind === 'weapon');

test('every weapon has a full profile, and nothing else has one', () => {
  for (const [id, it] of weapons) {
    const p = weaponProfile({ ...it, id });
    assert.ok(p, id);
    assert.equal(p.power, it.power);
    assert.equal(p.reach, Math.round(weaponReach(it).reach * 10) / 10);
    assert.ok(p.sharpness >= 0 && p.sharpness <= 100, id);
    assert.ok(p.weight > 0 && p.weight < 5, `${id} weighs ${p.weight}`);
    assert.ok(p.balance && p.edge, id);
  }
  assert.equal(weaponProfile(ITEMS.iron_helm), null);
});

test('blunt weapons and bows have no edge; a finer rank is sharper; a dagger is sharper still', () => {
  for (const [id, it] of weapons) if (['mace', 'club', 'staff', 'bow'].includes(it.type)) assert.equal(weaponProfile(it).sharpness, 0, id);
  assert.ok(weaponProfile(ITEMS.nightfall).sharpness > weaponProfile(ITEMS.iron_sword).sharpness);
  assert.ok(weaponProfile(ITEMS.copper_dagger).sharpness > weaponProfile(ITEMS.copper_sword).sharpness);
});

test('a slower swing is a heavier weapon of its kind', () => {
  const swords = weapons.map(([, it]) => it).filter((it) => it.type === 'sword' && !it.base).sort((a, b) => a.speed - b.speed);
  const first = swords[0], last = swords[swords.length - 1];
  if (first.speed < last.speed) assert.ok(weaponProfile(first).weight <= weaponProfile(last).weight + 0.3);
});
