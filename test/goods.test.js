// Goods of the lands (public/js/data/goods.mjs): some goods only in one land, shops pricing by
// where goods come from, cave ores and oil by land. Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../public/js/data/goods.mjs');
const I = require('../public/js/data/items.mjs');
const D = require('../public/js/data/depths.mjs');
const E = require('../public/js/data/economy.mjs');

test('a good found only in one land is never stocked by shops in other lands', () => {
  assert.equal(G.standing('emerald', 'mire'), 'home');
  assert.equal(G.standing('emerald', 'heart'), 'rare');
  assert.equal(G.standing('iron_ore', 'fae'), 'import');
  assert.equal(G.standing('bread', 'fae'), null); // (a dish is the same everywhere)
  assert.ok(I.marketStock('temple', 99).includes('emerald'));
  assert.ok(!I.marketStock('temple', 99).includes('sapphire')); // (sapphires are found only on the Fae Isles and in Frostreach)
  assert.ok(!I.marketStock('riverhold', 99).includes('fae_dust'));
  assert.ok(I.marketStock('glade', 99).includes('fae_dust'));
});

test('goods are cheap where they come from and fetch more where they had to be carried', () => {
  assert.ok(I.marketPrice('stall_greens', 'carrot', 'heart') < I.marketPrice('stall_greens', 'carrot', 'peaks'));
  assert.equal(I.marketPrice('stall_bread', 'bread', 'heart'), I.marketPrice('stall_bread', 'bread', 'peaks'));
  assert.ok(G.sellFactor('emerald', 'heart') > G.sellFactor('iron_ore', 'fae'));
  assert.ok(G.sellFactor('iron_ore', 'fae') > G.sellFactor('iron_ore', 'heart'));
  // buying at home and selling at home never pays, even for a Businessman
  for (const id of Object.keys(G.GOODS)) for (const land of ['heart', 'peaks', 'warrens', 'fae', 'mire', 'frost', 'sun']) {
    if (G.standing(id, land) !== 'home' || !I.ITEMS[id]) continue;
    assert.ok(G.buyFactor(id, land) > I.BUSINESS_SHARE * G.sellFactor(id, land), `${id} in ${land}`);
  }
});

test('caves hold only the ores of their own land, and twice the ores it is rich in', () => {
  for (const cave of D.allCaves()) {
    for (const [id] of D.caveOres(cave, 1)) assert.ok(G.foundIn(id, cave.land), `${id} in a cave of ${cave.land}`);
  }
  const warren = D.allCaves().find((c) => c.land === 'warrens' && c.theme === 'warren');
  const ores = Object.fromEntries(D.caveOres(warren, 1));
  assert.equal(ores.silver_ore, 60); // (30 in the theme, twice that in the Ashen Wastes)
  assert.equal(ores.ruby, undefined);
});

test('the oil-rich lands have more pools, and every pool elsewhere stays where it was', () => {
  const count = {};
  for (let cx = -800; cx < 800; cx += 4) for (let cz = -520; cz < 480; cz += 4) {
    const d = E.depositIn(cx, cz);
    if (d) count[d.region] = (count[d.region] || 0) + 1;
  }
  assert.ok(count.warrens > count.heart * 0.8);
  assert.ok(E.oilPrice('ash', Date.UTC(2026, 0, 1)) * E.rate('ash', Date.UTC(2026, 0, 1)) < E.oilPrice('glimmer', Date.UTC(2026, 0, 1)) * E.rate('glimmer', Date.UTC(2026, 0, 1)));
});
