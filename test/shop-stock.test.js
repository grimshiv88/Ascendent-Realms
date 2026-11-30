// Each player's own Shop stock every 30 minutes, and the level a weapon needs to buy or wield
// (public/js/data/items.mjs). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../public/js/data/items.mjs');

const gear = Object.values(I.ITEMS).filter((it) => I.isGear(it) && !it.artifact && !it.fashion);
const weapons = gear.filter((it) => it.kind === 'weapon');

test('gear needs more level the rarer it is, and Legendary pieces need a lot', () => {
  for (const it of gear) {
    const [lo, hi] = I.RANKS[it.rank || 0].levels, need = I.gearLevel(it);
    assert.ok(need >= lo && need <= hi, `${it.id} needs ${need}`);
  }
  const top = (r) => Math.max(...weapons.filter((it) => (it.rank || 0) === r).map((it) => I.gearLevel(it)));
  const bottom = (r) => Math.min(...weapons.filter((it) => (it.rank || 0) === r).map((it) => I.gearLevel(it)));
  for (let r = 1; r < I.RANK.MYTHIC; r++) assert.ok(bottom(r) > top(r - 1), `rank ${r} starts above rank ${r - 1}`);
  assert.ok(bottom(I.RANK.LEGENDARY) >= 180);
  // an evolved weapon climbs two ranks a stage, and needs what its new rank needs
  assert.equal(I.rankOf(I.ITEMS.iron_sword, 9), I.RANK.LEGENDARY);
  assert.ok(I.gearLevel(I.ITEMS.iron_sword, 9) >= I.RANKS[I.RANK.LEGENDARY].levels[0]);
  // every class can hold the weapon it starts with; clothes need no level
  for (const kit of Object.values(I.STARTER_ITEMS)) for (const [id] of kit) if (I.ITEMS[id].kind === 'weapon') assert.equal(I.gearLevel(I.ITEMS[id]), 1, id);
  assert.equal(I.gearLevel(I.ITEMS.silk_robe), 1);
});

test('each piece has its own level: the pieces of a rank are spread over its band', () => {
  for (const kind of ['weapon', 'armour']) for (let r = 1; r < I.RANK.MYTHIC; r++) {
    const group = gear.filter((it) => it.kind === kind && it.rank === r);
    const prices = new Set(group.map((it) => it.price)), levels = new Set(group.map((it) => I.gearLevel(it)));
    // as many different levels as there are different prices (or as the band has room for)
    const [lo, hi] = I.RANKS[r].levels;
    assert.ok(levels.size >= Math.min(prices.size, hi - lo), `${kind} rank ${r}: ${levels.size} levels for ${prices.size} prices`);
    for (const a of group) for (const b of group) if (a.price < b.price) assert.ok(I.gearLevel(a) <= I.gearLevel(b), `${a.id} before ${b.id}`);
  }
  assert.notEqual(I.gearLevel(I.ITEMS.runeblade), I.gearLevel(I.ITEMS.titan_axe)); // two Epic weapons
  assert.notEqual(I.gearLevel(I.ITEMS.steel_helm), I.gearLevel(I.ITEMS.steel_greaves)); // two Refined armour pieces
});

test('the Shop sells gear only from the level it needs', () => {
  for (const shop of [I.SHOP, I.MONSTER_SHOP]) for (const [id, lvl] of shop) if (I.isGear(I.ITEMS[id])) assert.equal(lvl, I.gearLevel(I.ITEMS[id]), id);
  // (markets unlock their specialities early, but never gear)
  const need = I.gearLevel(I.ITEMS.war_axe);
  assert.ok(!I.marketStock('crossroads', need - 1).includes('war_axe'));
  assert.ok(!I.marketStock('hills', I.gearLevel(I.ITEMS.steel_plate) - 1).includes('steel_plate'));
});

test('stock changes every 30 minutes and is different for each player and level', () => {
  assert.equal(I.STOCK_MS, 30 * 60 * 1000);
  const ids = (c, t) => I.shopStock(c, t).map(([id]) => id).join();
  const ann = { name: 'Ann', level: 40 }, bob = { name: 'Bob', level: 40 };
  let differs = 0, changes = 0;
  for (let p = 0; p < 20; p++) {
    if (ids(ann, p * I.STOCK_MS) !== ids(bob, p * I.STOCK_MS)) differs++;
    if (ids(ann, p * I.STOCK_MS) !== ids(ann, (p + 1) * I.STOCK_MS)) changes++;
    assert.equal(ids(ann, p * I.STOCK_MS), ids(ann, p * I.STOCK_MS + I.STOCK_MS - 1)); // (steady within the half hour)
  }
  assert.ok(differs >= 18 && changes >= 18);
  // a higher level sees higher gear
  const best = (c) => Math.max(...I.shopStock(c, 0).filter(([id, l]) => I.ITEMS[id].kind === 'weapon' && l <= c.level).map(([, l]) => l));
  assert.ok(best({ name: 'Ann', level: 200 }) > best({ name: 'Ann', level: 30 }));
});

test('every shelf has everyday things, good weapons you can use, and nothing far above you', () => {
  for (const level of [1, 3, 10, 25, 60, 120, 300, 900]) for (let p = 0; p < 30; p++) {
    const c = { name: `P${p}`, level }, stock = I.shopStock(c, p * I.STOCK_MS);
    for (const id of ['bread', 'water_flask', 'potion', 'hay'].filter((id) => I.SHOP.find(([s, l]) => s === id && l <= level))) assert.ok(stock.some(([s]) => s === id), `${id} at level ${level}`);
    assert.ok(stock.filter(([id, l]) => I.ITEMS[id].kind === 'weapon' && l <= level).length >= 2, `weapons at level ${level}`);
    for (const [id, l] of stock) assert.ok(l <= level + 15, `${id} (${l}) shown at level ${level}`);
  }
});
