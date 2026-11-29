// The same things stack in the bag: plain gear of one kind shows as one "2x" and shares a bag space
// (public/js/data/items.mjs), and trading counts it the same way (data/trade.mjs). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../public/js/data/items.mjs');
const T = require('../public/js/data/trade.mjs');

const mace = (uid, more = {}) => ({ id: 'iron_mace', n: 1, uid, ...more });

test('plain gear of one kind stacks; upgraded, forged or named pieces stay apart', () => {
  const inv = [mace('g1'), { id: 'arrow', n: 20 }, mace('g2'), mace('g3', { plus: 2 }), mace('g4', { nm: 'Dawnfang' }), mace('g5', { q: 1 })];
  const stacks = I.stacksOf(inv);
  assert.deepEqual(stacks.map((s) => [s.key, s.n]), [['gear:iron_mace', 2], ['arrow', 20], ['g3', 1], ['g4', 1], ['g5', 1]]);
  assert.equal(stacks[0].e.uid, 'g1');
  assert.equal(I.bagSpaces(inv), 5);
  // worn gear takes no space, and the rest of its stack still takes one
  assert.equal(I.bagSpaces(inv, { weapon: 'g1' }), 5);
  assert.equal(I.bagSpaces(inv, { weapon: 'g3' }), 4);
});

test('a trade counts plain gear as one thing and one bag space', () => {
  const have = { inventory: [mace('g1')], equipped: {} };
  assert.equal(T.bagAfter(have, { items: [] }, { items: [mace('g9')] }), 1);
  const clean = (x) => ({ ...x });
  const thirteen = Array.from({ length: 13 }, (_, i) => mace(`g${i}`));
  assert.ok(T.cleanOffer({ items: thirteen, coins: 0 }, clean).ok);
  const mixed = Object.keys(I.ITEMS).filter((id) => !I.isGear(I.ITEMS[id]) && !I.ITEMS[id].artifact).slice(0, 13).map((id) => ({ id, n: 1 }));
  assert.match(T.cleanOffer({ items: mixed, coins: 0 }, clean).error, /At most 12/);
});
