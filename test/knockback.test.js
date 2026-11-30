import { test } from 'node:test';
import assert from 'node:assert/strict';
import { knockSpeed, knockLift, KNOCK_MAX } from '../public/js/data/knockback.mjs';

const even = { str: 10, agi: 10, dex: 10, sta: 10, int: 10 };
const tank = { str: 30, agi: 5, dex: 5, sta: 30, int: 5 };
const me = (stats = even, level = 20) => ({ size: 1.7, level, stats });
const lynx = { size: 0.95, level: 20 };
const goblin = { size: 1.6, level: 20 };

test('a lynx pushes you back a little, a goblin your size further', () => {
  const l = knockSpeed(lynx, me()), g = knockSpeed(goblin, me());
  assert.ok(l > 0 && l < g, `${l} ${g}`);
  assert.ok(l / 2.2 > 1 && l / 2.2 < 2, 'about a metre and a half'); // (shove dies away at 2.2 a second)
});

test('Strength and Stamina hold you on your feet', () => {
  assert.ok(knockSpeed(goblin, me(tank)) < knockSpeed(goblin, me()) * 0.75);
});

test('higher-level and bigger attackers throw you further, never past the cap', () => {
  assert.ok(knockSpeed({ ...goblin, level: 60 }, me()) > knockSpeed(goblin, me()));
  assert.ok(knockSpeed(goblin, me(even, 60)) < knockSpeed(goblin, me()));
  const dragon = knockSpeed({ size: 12, level: 400, str: 1.5 }, me(), 'tail');
  assert.equal(dragon, KNOCK_MAX);
  assert.ok(knockLift(dragon) > 0);
});

test('a tiny weak creature does not move you, an arrow barely', () => {
  assert.equal(knockSpeed({ size: 0.4, level: 1 }, me(tank, 50)), 0);
  assert.ok(knockSpeed(goblin, me(), 'ranged') < knockSpeed(goblin, me()) / 2);
  assert.equal(knockLift(knockSpeed(lynx, me())), 0);
});
