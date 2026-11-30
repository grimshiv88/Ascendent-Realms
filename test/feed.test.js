// Feed for horses and farm animals in the Shop (public/js/data/items.mjs, goods.mjs). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../public/js/data/items.mjs');
const G = require('../public/js/data/goods.mjs');

const FEED = ['hay', 'grain', 'oats', 'carrot', 'apple', 'sugar_cube', 'feed_sack'];

test('the Shop, the Dark Market and every Farm Stand sell feed from level 1, every hour', () => {
  for (const shop of [I.SHOP, I.MONSTER_SHOP]) {
    for (const id of FEED) {
      const row = shop.find(([s]) => s === id);
      assert.ok(row, `${id} in the shop`);
      assert.equal(row[1], 1);
      assert.ok(I.ITEMS[id].feed, `${id} is feed`);
      assert.ok(I.inStock(id, 0) && I.inStock(id, 7 * I.STOCK_MS));
    }
    assert.equal(shop.filter(([s]) => s === 'apple').length, 1); // (listed once, not twice)
  }
  for (const id of FEED) assert.ok(I.MARKETS.farm_stand.items.includes(id), `${id} at the Farm Stand`);
});

test('feed is cheap where it grows and dearer where it is carried in', () => {
  assert.equal(G.standing('oats', 'heart'), 'home');
  assert.equal(G.standing('oats', 'sun'), 'import');
  assert.equal(G.standing('sugar_cube', 'sun'), 'home');
  assert.equal(G.standing('feed_sack', 'sun'), null); // (mixed feed costs the same everywhere)
  assert.ok(G.buyFactor('hay', 'heart') < G.buyFactor('hay', 'peaks'));
});

test('a feed sack fills a mount right up; oats by half; a sugar cube is a treat', () => {
  assert.equal(I.ITEMS.feed_sack.mountFill, 100);
  assert.equal(I.ITEMS.oats.mountFill, 50);
  assert.ok(I.ITEMS.sugar_cube.treat);
});
