// Fighting in deep water works, only a little slower (Mohammed, 2026-11-30)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WATER_FIGHT } from '../public/js/data/game-data.mjs';

test('fighting in the water is a bit slower, not blocked', () => {
  assert.ok(WATER_FIGHT > 1 && WATER_FIGHT <= 1.6, 'a bit slower, not much');
  const world = readFileSync(new URL('../public/js/world/world.js', import.meta.url), 'utf8');
  assert.ok(!world.includes("can\\'t fight while swimming"), 'swimmers may fight');
  assert.ok(world.includes('* (swimming ? WATER_FIGHT : 1)'), 'blows rest longer in the water');
});

test('jumping in water: a lower hop when wading, a bob up when swimming', () => {
  const world = readFileSync(new URL('../public/js/world/world.js', import.meta.url), 'utf8');
  const wade = Number(world.match(/const WADE_JUMP = ([\d.]+)/)[1]);
  const bob = Number(world.match(/const SWIM_BOB = ([\d.]+)/)[1]);
  assert.ok(wade > 0 && wade < 1, 'a wading jump is lower but still a jump');
  assert.ok(bob > 0 && bob < 0.6, 'a swimmer bobs up a little, not a leap');
});
