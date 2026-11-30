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

test('jumping in water: nearly a full jump when wading, a leap clear of the water when swimming', () => {
  const world = readFileSync(new URL('../public/js/world/world.js', import.meta.url), 'utf8');
  const wade = Number(world.match(/const WADE_JUMP = ([\d.]+)/)[1]);
  const leap = Number(world.match(/const SWIM_LEAP = ([\d.]+)/)[1]);
  assert.ok(wade > 0 && wade <= 0.3, 'a wading jump is only a little lower');
  assert.ok(leap > 0, 'a swim jump clears the water');
  // a 1.8 m body floats 1.26 m under the top: the leap is in the air about a second
  const v = Math.sqrt(2 * 9.81 * (1.8 * 0.7 + leap)), air = (2 * v) / 9.81;
  assert.ok(air > 0.9 && air < 1.4, `in the air ${air.toFixed(2)} s`);
});

test('in the water you tire a bit faster', async () => {
  const src = readFileSync(new URL('../public/js/world/combatfeel.js', import.meta.url), 'utf8');
  const cost = Number(src.match(/WET_COST = ([\d.]+)/)[1]), back = Number(src.match(/WET_BACK = ([\d.]+)/)[1]);
  assert.ok(cost > 1 && cost <= 1.5, 'stamina costs a bit more');
  assert.ok(back < 1 && back >= 0.4, 'and comes back a bit slower');
  const world = readFileSync(new URL('../public/js/world/world.js', import.meta.url), 'utf8');
  assert.ok(world.includes('fight.setWet(swimming)'));
  assert.match(world, /const BREATH = \d+/, 'diving still has a breath limit');
});
