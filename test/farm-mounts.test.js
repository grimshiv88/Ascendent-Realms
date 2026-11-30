// Mounts to ride are sold only at Farm Stands, not in the Shop or the Dark Market. Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../public/js/data/items.mjs');
const F = require('../public/js/data/itemfilter.mjs');

const MOUNTS = { riding_donkey: 200, riding_camel: 450, riding_horse: 600 };

test('the Shop and the Dark Market sell no mounts', () => {
  for (const shop of [I.SHOP, I.MONSTER_SHOP]) assert.deepEqual(shop.filter(([id]) => I.ITEMS[id].kind === 'mount'), []);
});

test('every Farm Stand sells the donkey, camel and horse from level 1 at the same prices', () => {
  for (const [id, price] of Object.entries(MOUNTS)) {
    assert.equal(I.ITEMS[id].price, price);
    assert.ok(I.marketStock('farm_stand', 1, 'heart').includes(id), `${id} at the Farm Stand`);
  }
});

test('the item finder still lists mounts as sold in shops', () => {
  for (const id of Object.keys(MOUNTS)) assert.deepEqual(F.itemInfo(id).from, ['shop']);
});
