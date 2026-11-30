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

test('you only take hold of a cliff you walk at, never with your back to it', () => {
  assert.equal(G.climbsOn(1, false), true); // walking straight at it
  assert.equal(G.climbsOn(0.6, false), true); // at it, a little to one side
  assert.equal(G.climbsOn(0, false), false); // walking along its foot
  assert.equal(G.climbsOn(-1, false), false); // walking or facing away from it
});

test('once on a cliff you can edge along it, and walking or turning away lets go', () => {
  assert.equal(G.climbsOn(0, true), true); // edging sideways
  assert.equal(G.climbsOn(-0.5, true), false); // turning or walking away
  assert.equal(G.climbsOn(-1, true), false);
});
