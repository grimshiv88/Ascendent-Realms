// Climbing: Stamina makes you hold on longer, Agility and Strength make you climb faster
// (public/js/data/game-data.mjs). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../public/js/data/game-data.mjs');

const POOL = 100; // combatfeel.js STAMINA_MAX
const holdFor = (s) => POOL / G.climbCost(s);
const starter = { str: 10, agi: 10, sta: 10 }, mid = { str: 80, agi: 80, sta: 80 };

test('a new player climbs about as before (~8 s, ~0.9 m/s)', () => {
  assert.ok(holdFor(starter) > 7 && holdFor(starter) < 9);
  assert.ok(G.climbSpeed(starter) > 0.9 && G.climbSpeed(starter) < 1);
});

test('more Stamina, longer climbs', () => {
  assert.ok(holdFor({ ...starter, sta: 80 }) > holdFor(starter) * 1.5);
  assert.ok(holdFor({ ...starter, sta: 200 }) > holdFor({ ...starter, sta: 80 }));
});

test('more Agility or Strength, faster climbs', () => {
  assert.ok(G.climbSpeed({ ...starter, agi: 80 }) > G.climbSpeed(starter));
  assert.ok(G.climbSpeed({ ...starter, str: 80 }) > G.climbSpeed(starter));
  assert.ok(G.climbSpeed(mid) > G.climbSpeed({ ...starter, agi: 80 }));
});

test('sensible caps: at most 4x as long and 2.5x as fast', () => {
  const huge = { str: 1e6, agi: 1e6, sta: 1e6 };
  assert.ok(Math.abs(holdFor(huge) - holdFor({}) * 4) < 1e-9);
  assert.ok(Math.abs(G.climbSpeed(huge) - G.CLIMB_PACE * 2.5) < 1e-9);
});

const on = (into, wasClimbing, moving, faceAbove = true, faceBelow = true, steep = 2, fighting = false) => G.climbsOn({ into, wasClimbing, moving, fighting, steep, faceAbove, faceBelow });

test('you only take hold of a cliff you walk at, never with your back to it', () => {
  assert.equal(on(1, false, true), true); // walking straight at it
  assert.equal(on(0.6, false, true), true); // at it, a little to one side
  assert.equal(on(0, false, true), false); // walking along its foot
  assert.equal(on(-1, false, true), false); // walking or facing away from it
});

test('once on a cliff you can edge along it, and walking or turning away lets go', () => {
  assert.equal(on(0, true, true), true); // edging sideways
  assert.equal(on(-0.5, true, true), false); // turning or walking away
  assert.equal(on(-1, true, false), false);
});

test('standing on an edge, at a cliff foot or on a steep bank never climbs, even facing it', () => {
  assert.equal(on(1, false, false), false); // standing, never took hold
  assert.equal(on(1, true, true, false), false); // at the top edge: flat ground just above
  assert.equal(on(1, true, false, true, false), false); // stopped at the foot: flat ground below
  assert.equal(on(1, false, true, false), false); // walking onto the top from the brink just steps up
  assert.equal(on(1, true, false, true, true, 1.1), false); // stopped on a bank just over 45°
  assert.equal(on(1, true, false, true, true, 2), true); // stopped in the middle of a steep face: you hang on
});

test('fighting, you never climb', () => {
  assert.equal(on(1, false, true, true, true, 2, true), false);
  assert.equal(on(1, true, false, true, true, 2, true), false);
});
