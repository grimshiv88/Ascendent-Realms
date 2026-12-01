// Every den, cave, dungeon and camp holds monsters of the level written by it on the map, whoever
// goes in (Mohammed, 2026-11-30: a Lv 26 den held Lv 50 goblins).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allCaves, caveLevel, bossLevel, greatCave, BOSS_STEP } from '../public/js/data/depths.mjs';
import { newVillage, villageFolk, levelVillage, folkFit } from '../public/js/data/mobvillages.mjs';
import { allSites, siteLevels, campChiefLevel, wardenLevel } from '../public/js/data/sites.mjs';

test('every cave: its monsters are the level shown on the map, its boss only a little above', () => {
  const caves = allCaves();
  assert.ok(caves.length > 300);
  for (const c of caves) {
    const lv = caveLevel(c);
    assert.equal(lv, Math.max(1, Math.round(c.danger)), c.id);
    const step = greatCave(c) ? BOSS_STEP.great : c.dungeon ? BOSS_STEP.dungeon : BOSS_STEP.cave;
    assert.equal(bossLevel(c), lv + step, c.id);
    assert.ok(step <= 5, c.id);
  }
});

// Mohammed, 2026-12-01: a Lv 18 den had a Lv 50+ boss (a Great Cavern's boss was 25 above, a
// monster village's chief a fixed Lv 50-55 among Lv 10-19 folk)
test('a Lv 18 den, cave, dungeon or Great Cavern: boss Lv 21-23', () => {
  for (const [c, b] of [[{ danger: 18, size: 'small' }, 21], [{ danger: 18, size: 'deep', dungeon: true }, 22], [{ danger: 18, size: 'great', dungeon: true }, 23]]) assert.equal(bossLevel(c), b);
});

test('monster villages: every one of the folk near the village level, the chief only a few above', () => {
  for (const size of ['small', 'village', 'big']) for (const level of [5, 18, 60, 140]) for (let k = 0; k < 30; k++) {
    const v = newVillage(0, 0, 'heart', Math.random, size, level);
    assert.equal(v.level, level);
    const ls = v.folk.map(([, l]) => l);
    assert.ok(Math.min(...ls) >= level - 2 && Math.max(...ls) <= level + 6, `${size} ${level}: ${ls}`);
    assert.ok(v.folk.at(-1)[1] >= level + 3, 'the chief leads');
    for (const [stage, l] of v.folk) assert.equal(stage, [20, 50, 100].filter((t) => l >= t).length);
  }
});

test('an older village (fixed-level folk) gets folk of its own level', () => {
  const v = { id: 'vold', size: 'village', folk: [[0, 12], [0, 18], [1, 22], [2, 52]], dead: [1], fell: 5 };
  assert.ok(levelVillage(v, 18));
  assert.equal(v.level, 18);
  assert.ok(folkFit(v));
  assert.ok(Math.max(...v.folk.map(([, l]) => l)) <= 23);
  assert.deepEqual(v.dead, []);
  assert.equal(levelVillage(v, 18), false); // (nothing more to do)
  assert.ok(villageFolk(Math.random, 'big', 30).length >= 13);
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

// Mohammed, 2026-12-01: a Lv 10 den sent out Lv 183 goblins: its nests hatched them at the player's level
test('cave nests hatch monsters of the cave level, never yours', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../public/js/world/world.js', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('function tickNests('), src.indexOf('function mineVein('));
  assert.ok(body.includes('caveLevel(depth.cave)'));
  assert.ok(!/character\.level/.test(body));
});
