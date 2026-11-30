import test from 'node:test';
import assert from 'node:assert/strict';
import { bagSpaces, ITEMS, STONES } from '../public/js/data/items.mjs';

test('stacks kept on the hotbar take no bag space', () => {
  const inv = [{ id: 'hay', n: 4 }, { id: 'potion', n: 2 }];
  assert.equal(bagSpaces(inv, {}), 2);
  assert.equal(bagSpaces(inv, {}, new Set(['hay'])), 1);
});

test('every Skill Stone says how to use it', () => {
  for (const id of STONES) assert.match(ITEMS[id].text, /How to use it: .*Set in.*Skills window/);
});
