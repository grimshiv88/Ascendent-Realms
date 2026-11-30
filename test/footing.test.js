// Monsters and animals keep off cliff faces and out of the rock (data/footing.mjs, creatures.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slopeAt, createFooting, stepOk, findFree, STEEP, BAD_STEEP } from '../public/js/data/footing.mjs';
import { sample, WORLD_BOUNDS as B } from '../public/js/data/world-layout.mjs';
import { CLIFF } from '../public/js/world/parkour.js';

// a made-up land: flat at 0 for x < 0, a 70° wall from x = 0 to 10, flat on top at 27.5
const wall = (x, z, o = {}) => { o.h = x < 0 ? 0 : x > 10 ? 27.5 : x * 2.75; o.water = -100; return o; };

test('the cliff is where players start climbing', () => {
  assert.equal(STEEP, CLIFF);
  assert.ok(BAD_STEEP > STEEP);
});

test('steepness of flat ground, a slope and a wall', () => {
  assert.equal(slopeAt(-5, 0, wall), 0);
  assert.ok(Math.abs(slopeAt(5, 3, wall) - 2.75) < 1e-9);
  assert.ok(Math.abs(slopeAt(0, 0, (x, z, o = {}) => { o.h = x * 0.5 + z * 0.5; return o; }) - Math.SQRT1_2) < 1e-9);
});

test('no step onto a cliff, but one already on it may step to less steep ground', () => {
  assert.ok(stepOk(0, 0.4));
  assert.ok(stepOk(0.9, 1));
  assert.ok(!stepOk(0, 2.75)); // (walking into the wall)
  assert.ok(!stepOk(2.75, 2.75)); // (no walking along the face)
  assert.ok(stepOk(2.75, 1.2)); // (off it, towards the foot)
});

test('the cache keeps one value per square metre and can be cleared', () => {
  let looks = 0;
  const f = createFooting((x, z, o) => { looks++; return wall(x, z, o); });
  const a = f.steepAt(5.2, 1.1), b = f.steepAt(5.9, 1.8);
  assert.equal(a, b);
  assert.equal(looks, 4);
  assert.equal(f.size, 1);
  f.clear();
  assert.equal(f.size, 0);
});

test('one stuck on a cliff face is sent to the nearest open ground, never onto the face', () => {
  const f = createFooting(wall);
  const at = findFree(4, 0, (x, z) => f.steepAt(x, z) <= STEEP);
  assert.ok(at);
  assert.ok(f.steepAt(at.x, at.z) <= STEEP);
  assert.ok(at.x < 0 && at.x > -3, `found ${at.x}`); // (the foot of the wall is 4-5 m away)
  assert.equal(findFree(0, 0, () => false, { to: 6 }), null);
});

test('the real world has cliffs, and the cache agrees with the ground there', () => {
  const f = createFooting(sample);
  let cliffs = 0;
  for (let i = 0, seed = 7; i < 40000 && cliffs < 5; i++) {
    seed = (seed * 16807) % 2147483647; const x = B.minX + (seed / 2147483647) * (B.maxX - B.minX);
    seed = (seed * 16807) % 2147483647; const z = B.minZ + (seed / 2147483647) * (B.maxZ - B.minZ);
    const s = slopeAt(Math.floor(x) + 0.5, Math.floor(z) + 0.5);
    if (s > STEEP * 1.2) { cliffs++; assert.equal(f.steepAt(x, z), s); }
  }
  assert.ok(cliffs > 0, 'some ground in the world is steeper than 45°');
});
