// Every den, cave, dungeon and camp holds monsters of the level written by it on the map, whoever
// goes in (Mohammed, 2026-11-30: a Lv 26 den held Lv 50 goblins).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allCaves, caveLevel, bossLevel, greatCave, strongCave } from '../public/js/data/depths.mjs';
import { allSites, siteLevels, campChiefLevel, wardenLevel } from '../public/js/data/sites.mjs';

test('every cave: its monsters are the level shown on the map, its boss a little above', () => {
  const caves = allCaves();
  assert.ok(caves.length > 300);
  for (const c of caves) {
    const lv = caveLevel(c);
    assert.equal(lv, Math.max(1, Math.round(c.danger)), c.id);
    const b = bossLevel(c);
    const step = greatCave(c) ? 25 : c.dungeon ? 10 : 3;
    assert.ok(b >= lv + step, `${c.id} boss ${b} < ${lv}+${step}`);
    if (!strongCave(c)) assert.equal(b, lv + step, c.id);
  }
});

test('a small den at Lv 26 holds Lv 24-27 monsters and a Lv 29 boss, whatever your level', () => {
  const den = { danger: 26, level: 20, size: 'small', dungeon: false };
  assert.equal(caveLevel(den), 26);
  assert.equal(bossLevel(den), 29);
});

test('camps and towers: the map label runs from their own level up to the chief or Warden', () => {
  for (const s of allSites()) {
    const [lo, hi] = siteLevels(s);
    assert.equal(lo, s.level);
    assert.equal(hi, s.kind === 'tower' ? wardenLevel(s) : campChiefLevel(s));
    if (s.kind === 'camp') assert.equal(hi - lo, 6);
  }
});
