// The Use key (F) never attacks (Mohammed 2026-11-30: "Why does the F button hit even if I didn't
// choose it to hit"). Only the Attack action's own key, a click or the fist button swing a weapon.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resetKeys, codesFor, actionFor, clashes } from '../public/js/data/controls.mjs';

const world = readFileSync(new URL('../public/js/world/world.js', import.meta.url), 'utf8');
const body = (name) => {
  const at = world.indexOf(`function ${name}(`);
  assert.ok(at >= 0, name);
  return world.slice(at, world.indexOf('\n  }\n', at));
};

test('F is the Use key and nothing else in play, and Attack has no key at first', () => {
  resetKeys();
  assert.equal(actionFor('KeyF'), 'interact');
  assert.deepEqual(codesFor('attack').slice(0, 2), [null, null]);
  assert.deepEqual(clashes(), {});
});

test('using with nothing in front of you does not swing a weapon', () => {
  assert.doesNotMatch(body('interact'), /attack\(/);
});

test('holding the Use key on a dragon does not breathe fire (only Attack / the mouse does)', () => {
  assert.doesNotMatch(world, /held\('interact'\)/);
});
