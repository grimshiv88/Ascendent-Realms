// Storage chests (public/js/data/chests.mjs and the placing rules in building.mjs)
const test = require('node:test');
const assert = require('node:assert');
const B = require('../public/js/data/building.mjs');
const C = require('../public/js/data/chests.mjs');
const { ITEMS, SHOP } = require('../public/js/data/items.mjs');

const plot = (pieces = []) => ({ ix: 0, iz: 0, flat: 5, pieces });

test('three chests are sold, each with its own number of spaces', () => {
  for (const id of C.CHEST_IDS) {
    assert.ok(ITEMS[id].chest > 0 && ITEMS[id].price > 0, id);
    assert.ok(SHOP.some(([s]) => s === id), id);
    assert.ok(B.PIECES[id]?.chest, id);
  }
  assert.ok(C.chestSlots('wood_chest') < C.chestSlots('iron_chest') && C.chestSlots('iron_chest') < C.chestSlots('strongbox'));
});

test('things go in and come out; piles join, the same plain gear shares a space', () => {
  let r = C.putIn([], [{ id: 'bread', n: 3 }, { id: 'iron_sword', n: 1, uid: 'g1' }, { id: 'iron_sword', n: 1, uid: 'g2' }], 20);
  r = C.putIn(r.items, [{ id: 'bread', n: 2 }], 20);
  assert.deepStrictEqual(r.items.find((e) => e.id === 'bread'), { id: 'bread', n: 5 });
  assert.strictEqual(C.chestSpaces(r.items), 2);
  assert.match(C.putIn(r.items, [{ id: 'iron_sword', n: 1, uid: 'g1' }], 20).error, /already/);
  const out = C.takeOut(r.items, [{ key: 'gear:iron_sword', n: 2 }, { key: 'bread', n: 4 }]);
  assert.strictEqual(out.out.filter((e) => e.uid).length, 2);
  assert.deepStrictEqual(out.items, [{ id: 'bread', n: 1 }]);
  assert.match(C.takeOut(out.items, [{ key: 'gear:iron_sword', n: 1 }]).error, /not in the chest/);
});

test('a full chest takes nothing more; chests and artifacts never go in', () => {
  const full = Array.from({ length: 20 }, (_, i) => ({ id: 'iron_sword', n: 1, uid: `g${i}`, plus: 1 }));
  assert.ok(!C.putIn([], full, 20).error);
  assert.match(C.putIn(full, [{ id: 'bread', n: 1 }], 20).error, /won't all fit/);
  assert.match(C.putIn([], [{ id: 'wood_chest', n: 1 }], 20).error, /inside a chest/);
});

test('a chest stands only on a finished floor or foundation of your own, one to a spot', () => {
  const plots = [plot([{ t: 'foundation', x: 1, z: 1, l: 0 }])];
  assert.match(B.placeChest(plots, { t: 'wood_chest', x: 2, z: 2, l: 0 }, 1).error, /floor or foundation/);
  assert.match(B.placeChest([{ ...plots[0], flat: null }], { t: 'wood_chest', x: 1, z: 1, l: 0 }, 1).error, /own land/);
  assert.match(B.placeChest(plots, { t: 'wood_chest', x: 100, z: 1, l: 0 }, 1).error, /own land/);
  const r = B.placeChest(plots, { t: 'wood_chest', x: 1, z: 1, l: 0 }, 7);
  assert.ok(!r.error, r.error);
  assert.strictEqual(r.piece.c, 7);
  assert.match(B.placeChest(plots, { t: 'iron_chest', x: 1, z: 1, l: 0 }, 8).error, /already stands/);
  // the Builder can't build one, nor take one away
  assert.match(B.applyBuild(plots, { add: [{ t: 'wood_chest', x: 1, z: 1, l: 0 }] }, 'warrior', 0, []).error, /shop/);
  assert.match(B.applyBuild(plots, { remove: ['p:1,1,0'] }, 'warrior', 0, []).error, /Empty your chest/);
  // nor the foundation under it
  assert.match(B.applyBuild(plots, { remove: ['f:1,1,0'] }, 'warrior', 0, []).error, /holding/);
  const up = B.liftChest(plots, { x: 1, z: 1, l: 0 });
  assert.strictEqual(up.piece.t, 'wood_chest');
  assert.ok(!plots[0].pieces.some((q) => q.t === 'wood_chest'));
});

test(`at most ${C.MAX_CHESTS} chests each`, () => {
  const spots = [];
  for (let i = 0; i <= C.MAX_CHESTS; i++) spots.push({ x: i % B.CELLS_PER_PLOT, z: Math.floor(i / B.CELLS_PER_PLOT) });
  const plots = [plot(spots.map((s) => ({ t: 'foundation', ...s, l: 0 })))];
  for (let i = 0; i < C.MAX_CHESTS; i++) assert.ok(!B.placeChest(plots, { t: 'wood_chest', ...spots[i], l: 0 }, i + 1).error);
  assert.match(B.placeChest(plots, { t: 'wood_chest', ...spots[C.MAX_CHESTS], l: 0 }, 99).error, /already/);
});
