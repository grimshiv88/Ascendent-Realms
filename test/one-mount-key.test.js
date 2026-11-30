// One key for every mount (Mohammed 2026-11-30): the Mount key (H, pad Y) calls the mount chosen in the
// Pets, mounts & ships window, gets you on beside it, and off again (in the air, it lands first).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTROL, PAD_SLOT, resetKeys, codesFor, actionFor, clashes } from '../public/js/data/controls.mjs';

test('one Mount key, no separate Get on / off or Land keys', () => {
  resetKeys();
  assert.equal(CONTROL.ride, undefined);
  assert.equal(CONTROL.flyland, undefined);
  assert.equal(codesFor('mount')[0], 'KeyH');
  assert.equal(codesFor('mount')[PAD_SLOT], 'Pad3');
  assert.equal(actionFor('KeyH'), 'mount');
  assert.equal(actionFor('Backquote'), null);
  assert.deepEqual(clashes(), {});
});
