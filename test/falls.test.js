// Fall damage eases off for stronger players (public/js/data/game-data.mjs). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../public/js/data/game-data.mjs');

const starter = { agi: 10, sta: 10 }, mid = { agi: 80, sta: 80 }, strong = { agi: 600, sta: 600 };

test('a new player is hurt from just past 4 m, like before', () => {
  assert.ok(G.fallSafe(1.75, 1, starter) < 5);
  assert.ok(G.fallShare(10, 1.75, 1, starter, 10) > 0.12);
});

test('higher level, Agility and Stamina raise the safe height and cut the damage', () => {
  assert.ok(G.fallSafe(1.75, 100, mid) > G.fallSafe(1.75, 1, starter) + 4);
  assert.ok(G.fallSafe(1.75, 100, { agi: 200, sta: 80 }) > G.fallSafe(1.75, 100, mid));
  assert.equal(G.fallShare(9, 1.75, 100, mid, 70), 0);
  assert.ok(G.fallShare(30, 1.75, 100, mid, 70) < G.fallShare(30, 1.75, 1, starter, 10) / 3);
});

test('the safe height never grows past 16 m extra', () => {
  assert.ok(G.fallSafe(1.75, 5000, { agi: 1e6, sta: 1e6 }) <= 4.025 + G.FALL_EXTRA_MAX + 1e-9);
});

test('very high falls still hurt the strongest, and the highest still kill', () => {
  assert.ok(G.fallShare(100, 1.75, 1000, strong, 500) > 0.3);
  assert.ok(G.fallShare(250, 1.75, 1000, strong, 500) >= 1);
});

test('stronger players break bones less often, but a terrible fall still can', () => {
  assert.equal(G.breakChance(0.2, 1, starter), 0);
  assert.ok(G.breakChance(0.5, 1, starter) > 0.6);
  assert.equal(G.breakChance(0.3, 100, mid), 0);
  assert.ok(G.breakChance(0.6, 100, mid) < G.breakChance(0.6, 1, starter) / 2);
  assert.ok(G.breakChance(1, 1000, strong) > 0.1);
});
