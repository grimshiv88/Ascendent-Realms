// The Element Tank (public/js/data/tank.mjs): elements are stored in the body and used up, not magic.
const test = require('node:test');
const assert = require('node:assert/strict');
const { TANK_MAX, TANK_ELEMENTS, tankLevel, tankCost, drawTank, fillTank, soak, cleanTank, BOTTLE_ITEMS } = require('../public/js/data/tank.mjs');
const { ITEMS, MARKETS: SHOPS } = require('../public/js/data/items.mjs');
const { SPELLS } = require('../public/js/data/spells.mjs');
const { insideHtml } = require('../public/js/data/inside.mjs');

test('a new character starts with every cell full, and using an element drains only its cell', () => {
  const c = {};
  for (const el of TANK_ELEMENTS) assert.equal(tankLevel(c, el), TANK_MAX);
  assert.equal(drawTank(c, 'Fire', 30), true);
  assert.equal(tankLevel(c, 'Fire'), 70);
  assert.equal(tankLevel(c, 'Water'), TANK_MAX);
  assert.equal(drawTank(c, 'Fire', 71), false, 'not enough left: nothing is taken');
  assert.equal(tankLevel(c, 'Fire'), 70);
  assert.equal(drawTank(c, 'Steel', 50), true, 'a weapon skill has no element and no cell');
});

test('every Element Art can be used at least 4 times on a full cell', () => {
  for (const sp of Object.values(SPELLS)) assert.ok(tankCost(sp.sp) * 4 <= TANK_MAX, sp.name);
});

test('bottles fill their own cell, and every medicine shop sells them', () => {
  const c = { tank: { Fire: 10 } };
  assert.equal(fillTank(c, 'Fire', BOTTLE_ITEMS.bottle_fire.tank.n), 50);
  assert.equal(fillTank(c, 'Fire', BOTTLE_ITEMS.bottle_fire_great.tank.n), 40);
  assert.equal(fillTank(c, 'Fire', 50), 0, 'a full cell takes none');
  for (const el of TANK_ELEMENTS) {
    const id = `bottle_${el.toLowerCase()}`;
    assert.equal(ITEMS[id].name, `${el} Bottle`);
    assert.ok(SHOPS.city_potions.items.includes(id) && SHOPS.stall_herbs.items.includes(id), id);
  }
});

test('cells fill by themselves where the element is', () => {
  const c = { tank: Object.fromEntries(TANK_ELEMENTS.map((el) => [el, 0])) };
  soak(c, { storm: true, rain: true, wind: true }, 10);
  assert.ok(tankLevel(c, 'Lightning') > 0 && tankLevel(c, 'Water') > 0 && tankLevel(c, 'Wind') > 0);
  assert.equal(tankLevel(c, 'Fire'), 0);
  soak(c, { fire: true }, 10);
  assert.ok(tankLevel(c, 'Fire') > 0);
  assert.deepEqual(soak({ tank: { Light: 99.9 } }, { day: true }, 1), ['Light'], 'says which cells just became full');
});

test('the server keeps only whole numbers 0 to 100 for real elements', () => {
  assert.deepEqual(cleanTank({ Fire: 55.4, Water: 999, Steel: 5, Shadow: -3, Light: 'x' }), { Fire: 55, Water: 100, Shadow: 0 });
  assert.deepEqual(cleanTank(null), {});
});

test('the cutaway shows the tank at the character\'s levels and says it is not magic', () => {
  const html = insideHtml({ tank: { Fire: 12 } });
  assert.match(html, /12 \/ 100/);
  assert.match(html, /Nothing in Ascendant Realms is magic/);
  assert.match(html, /Heart Gem/);
});
