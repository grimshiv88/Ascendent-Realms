import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, RANK, gearLevel } from '../public/js/data/items.mjs';
import { mobWeapon, armedAtk, weaponDropChance, MOB_WEAPONS } from '../public/js/data/mobweapons.mjs';

test('a monster never holds a weapon above its level', () => {
  for (const level of [1, 3, 9, 20, 47, 80, 160, 400, 1000]) {
    for (let seed = 1; seed < 200; seed++) {
      const id = mobWeapon('goblin', level, seed, seed % 3 === 0);
      if (id) assert.ok(gearLevel(ITEMS[id]) <= level, `${id} at level ${level}`);
    }
  }
});

test('stronger monsters carry better weapons', () => {
  const avgRank = (level, strong) => {
    let sum = 0, n = 0;
    for (let seed = 1; seed < 300; seed++) { const id = mobWeapon('chieftain', level, seed, strong); if (id) { sum += ITEMS[id].rank || 0; n++; } }
    return sum / n;
  };
  let last = -1;
  for (const level of [2, 10, 25, 60, 160]) { const r = avgRank(level, false); assert.ok(r > last, `level ${level}: ${r}`); last = r; }
  assert.ok(avgRank(60, true) >= avgRank(60, false));
  assert.ok(ITEMS[mobWeapon('king_goblin', 1000, 0, true)].rank >= RANK.LEGENDARY); // a King: Legendary or Celestial
});

test('the same monster holds the same weapon on every screen; only close-in weapons', () => {
  assert.equal(mobWeapon('hobgoblin', 12, 777), mobWeapon('hobgoblin', 12, 777));
  for (const w of MOB_WEAPONS) assert.ok(['sword', 'dagger', 'axe', 'mace', 'club', 'spear'].includes(ITEMS[w.id].type));
  assert.ok(MOB_WEAPONS.every((w) => !ITEMS[w.id].artifact && (ITEMS[w.id].rank || 0) < RANK.MYTHIC));
});

test('a weapon adds damage by its power, never more than a quarter', () => {
  assert.equal(armedAtk(100, 'wooden_club'), 102);
  assert.equal(armedAtk(12, 'orichalcum_blade'), 15);
  assert.ok(armedAtk(400, 'orichalcum_blade') > armedAtk(400, 'iron_sword'));
});

test('rarer weapons drop less often', () => {
  assert.ok(weaponDropChance('wooden_club') > weaponDropChance('iron_sword'));
  assert.ok(weaponDropChance('iron_sword') > weaponDropChance('orichalcum_blade'));
  assert.equal(weaponDropChance('orichalcum_blade', true), 0.01);
});
