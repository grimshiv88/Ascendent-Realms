// The eleven gear ranks and pieces made to order by a city smith (public/js/data/items.mjs,
// progress.js order). Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, RANKS, RANK, ORDER, madeId, isDesign, orderCost, orderDesigns, orderTop, orderFor, gearLevel, rankOf, sellPrice, gearSkillSlots, isMythic, BUSINESS_SHARE } from '../public/js/data/items.mjs';
import { recipeFor, mergeOutcome } from '../public/js/data/merges.mjs';

test('eleven ranks from Basic to Mythic, each with its own band of levels', () => {
  assert.deepEqual(RANKS.map((r) => r.name), ['Basic', 'Common', 'Uncommon', 'Refined', 'Rare', 'Epic', 'Legendary', 'Exalted', 'Heroic', 'Celestial', 'Mythic']);
  for (let r = 1; r < RANKS.length; r++) assert.ok(RANKS[r].levels[0] > RANKS[r - 1].levels[1], RANKS[r].name);
  assert.equal(new Set(RANKS.map((r) => r.color)).size, RANKS.length);
  // what was Rare, Epic and Legendary before (now Rare, Legendary and Heroic) still holds skills, and only Mythic is Mythic
  assert.equal(gearSkillSlots(ITEMS.steel_sword), 3);
  assert.equal(gearSkillSlots(ITEMS.dragonbone_sword), 5);
  assert.ok(isMythic(ITEMS.nightfall) && !isMythic(ITEMS.orichalcum_blade));
  assert.equal(rankOf(ITEMS.iron_sword, 3), RANK.RARE);
});

test('a piece made to order has the rank, level and strength that were asked for', () => {
  const it = ITEMS[madeId('steel_sword', RANK.LEGENDARY, 100)];
  assert.equal(it.name, 'Steel Sword');
  assert.equal(it.rank, RANK.LEGENDARY);
  assert.equal(gearLevel(it), 100);
  assert.equal(it.model || it.base, 'steel_sword');
  // more level is always more strength and more worth; a dagger hits lighter than a sword
  let last = { power: 0, price: 0 };
  for (const [rank, level] of [[1, 2], [1, 9], [2, 15], [3, 30], [4, 50], [6, 100], [8, 250], [9, 449]]) {
    const s = ITEMS[madeId('steel_sword', rank, level)];
    assert.ok(s.power > last.power && s.price > last.price, `level ${level}`);
    assert.ok(ITEMS[madeId('iron_dagger', rank, level)].power < s.power);
    last = s;
  }
  // it sits beside the catalogue's own pieces of that level, not far above them
  for (const id of ['iron_sword', 'steel_sword', 'runeblade', 'emberfang', 'orichalcum_blade']) {
    const own = ITEMS[id], same = ITEMS[madeId(id, own.rank, gearLevel(own))];
    assert.ok(same.power >= own.power * 0.75 && same.power <= own.power * 1.3, `${id}: ${same.power} against ${own.power}`);
  }
  // armour: a body piece guards more than boots; a robe keeps its magic guard
  const plate = ITEMS[madeId('steel_plate', RANK.EPIC, 60)], boots = ITEMS[madeId('steel_boots', RANK.EPIC, 60)], robe = ITEMS[madeId('mage_robe', RANK.EPIC, 60)];
  assert.ok(plate.def > boots.def && plate.price > boots.price);
  assert.ok(robe.mdef > robe.def && !plate.mdef);
});

test('only real orders exist: a design, a rank below Mythic, a level inside that rank', () => {
  for (const id of [madeId('steel_sword', RANK.MYTHIC, 500), madeId('steel_sword', RANK.RARE, 60), madeId('steel_sword', 0, 1), madeId('nightfall', 5, 60), madeId('linen_shirt', 3, 20), madeId('bread', 3, 20), 'steel_sword~4', 'steel_sword~4~50~1'])
    assert.equal(ITEMS[id], undefined, id);
  assert.ok(madeId('steel_sword', 4, 50) in ITEMS && !('nothing' in ITEMS));
  // they are looked up, never listed: no shop, filter or codex page shows them
  assert.ok(Object.keys(ITEMS).every((id) => !id.includes('~')));
  assert.ok(!isDesign(ITEMS[madeId('steel_sword', 4, 50)]));
});

test('the price is fair: more for more, never a profit to sell back, less coin with the materials', () => {
  for (const [rank, level] of [[1, 5], [3, 25], [4, 50], [6, 100], [8, 250]]) {
    const it = ITEMS[madeId('knight_blade', rank, level)], coins = orderCost(it), parts = orderCost(it, true);
    assert.ok(coins.coins > it.price && !coins.needs.length);
    assert.ok(parts.coins < coins.coins && parts.needs.length);
    assert.ok(parts.coins >= it.price * ORDER.labour - 5);
    assert.ok(sellPrice(it, 0, 'businessman') <= it.price * BUSINESS_SHARE && it.price * BUSINESS_SHARE < coins.coins);
  }
});

test('who may order what: your own side\'s designs, up to Heroic, a few levels above you at most', () => {
  const c = { side: 'player', level: 50 }, m = { side: 'monster', level: 50 };
  assert.ok(orderDesigns(c).some((it) => it.id === 'steel_sword') && orderDesigns(c).every((it) => !it.beast && !it.artifact && !it.fashion));
  assert.ok(orderDesigns(m).some((it) => it.id === 'warlord_fang') && orderDesigns(m).every((it) => it.beast));
  assert.equal(orderTop(50), 60);
  assert.equal(orderTop(900), RANKS[RANK.HEROIC].levels[1]);
  assert.equal(orderFor(c, 'steel_sword', RANK.RARE, 50).id, madeId('steel_sword', RANK.RARE, 50));
  assert.equal(orderFor(c, 'steel_plate', RANK.EPIC, 58).lvl, 58); // (one for later: it can't be worn yet)
  assert.equal(orderFor(c, 'steel_sword', RANK.LEGENDARY, 100), null); // far above you
  assert.equal(orderFor({ side: 'player', level: 900 }, 'steel_sword', RANK.CELESTIAL, 400), null); // above Heroic
  assert.equal(orderFor(c, 'nightfall', RANK.RARE, 50), null);
  assert.equal(orderFor(c, 'warlord_fang', RANK.RARE, 50), null);
  assert.equal(orderFor(m, 'warlord_fang', RANK.RARE, 50).base, 'warlord_fang');
});

test('made pieces merge: two alike grow stronger, and a weaker one melts into a stronger', () => {
  const a = madeId('steel_sword', 4, 50), b = madeId('steel_sword', 4, 40);
  assert.deepEqual(mergeOutcome({ id: a }, { id: a }), { id: a, plus: 1, kind: 'same' });
  assert.equal(recipeFor(a, b).makes, a);
  assert.equal(recipeFor(a, 'iron_sword').makes, a);
  assert.equal(recipeFor(a, 'steel_helm'), null);
  assert.equal(recipeFor(a, 'nightfall'), null);
});
