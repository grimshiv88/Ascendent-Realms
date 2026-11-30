// Goods of the lands: where each raw good comes from, so the lands must trade with each other.
//
// Every land (continent) is rich in some goods and has none of others:
//   - `rich`: found much more often there (twice the ore in its caves), and cheap in its shops
//   - `only`: found nowhere else. Shops in other lands never stock it: it reaches them only when a
//     player carries it there, and they pay well for it.
// A good in neither list is ordinary: found and priced the same everywhere.
// An uncharted island or mini-continent counts as the land it is like (its `look`), so a found
// desert island is a second source of desert goods.
import { sample, regionName, PLACES } from './world-layout.mjs';

// land -> [rich in, only here]
const LANDS = {
  heart: [['copper_ore', 'iron_ore', 'log', 'wool', 'grain', 'hay', 'oats', 'apple', 'berries', 'carrot', 'cabbage', 'lettuce', 'turnip', 'potato', 'onion', 'pumpkin', 'slime_gel'], []],
  peaks: [['iron_ore', 'gold_ore'], ['ruby', 'dragonite', 'drake_horn']],
  warrens: [['copper_ore', 'silver_ore', 'goblin_ear'], ['diamond']],
  fae: [['silver_ore', 'crystal_shard', 'herb', 'log', 'berries'], ['fae_dust', 'moonstone', 'sapphire']],
  mire: [['reed', 'clay', 'herb', 'sugar_cube'], ['emerald', 'lizard_scale', 'serpent_fang']],
  frost: [['animal_hide', 'slime_gel', 'crystal_shard', 'oats'], ['frost_core', 'sapphire']],
  sun: [['gold_ore', 'sand', 'sugar_cube'], ['cactus_flesh', 'ruby', 'raw_camel']],
};

// good -> { rich: [lands], only: [lands] }
export const GOODS = {};
for (const [land, [rich, only]] of Object.entries(LANDS)) {
  for (const id of rich) (GOODS[id] ||= { rich: [], only: [] }).rich.push(land);
  for (const id of only) (GOODS[id] ||= { rich: [], only: [] }).only.push(land);
}
export const richIn = (land) => LANDS[land]?.[0] || [];
export const onlyIn = (land) => LANDS[land]?.[1] || [];
export const isLand = (land) => !!LANDS[land];

// The lands a good comes from (where it is rich or only found); empty for an ordinary good
export const homesOf = (id) => (GOODS[id] ? [...new Set([...GOODS[id].only, ...GOODS[id].rich])] : []);
// Can this good be found in this land at all? (an ordinary good, or one this land has)
export const foundIn = (id, land) => !GOODS[id]?.only.length || GOODS[id].only.includes(land) || GOODS[id].rich.includes(land);

// How a good stands in a land: 'home' (it comes from here), 'import' (it comes from elsewhere),
// 'rare' (found only in other lands) or null (ordinary, or the land is unknown: the open sea)
export function standing(id, land) {
  const g = GOODS[id];
  if (!g || !isLand(land)) return null;
  if (g.only.includes(land) || g.rich.includes(land)) return 'home';
  return g.only.length ? 'rare' : 'import';
}

// What shops pay and ask, against the ordinary price:
//   at home it is plentiful (cheap to buy, little paid for it);
//   elsewhere it had to be carried in (dear to buy, well paid for);
//   a good found only in other lands is never stocked, and fetches the most.
export const BUY_AT = { home: 0.75, import: 1.4, rare: 1 };
export const SELL_AT = { home: 0.8, import: 1.6, rare: 2.5 };
export const buyFactor = (id, land) => BUY_AT[standing(id, land)] ?? 1;
export const sellFactor = (id, land) => SELL_AT[standing(id, land)] ?? 1;
// Does a shop in this land stock the good? (not one found only in other lands)
export const stocked = (id, land) => standing(id, land) !== 'rare';

// Mining: a cave's ore weights in its land (rich ores twice as often, other lands' ores never)
export function landOres(ores, land) {
  if (!isLand(land)) return ores;
  const out = ores.filter(([id]) => foundIn(id, land)).map(([id, n]) => [id, GOODS[id]?.rich.includes(land) ? n * 2 : n]);
  return out.length ? out : ores;
}

// Oil: the lands with the most of it (more pools in the ground), and what a barrel fetches at a
// Bank there against an ordinary day (cheap where it is pumped, dear where there is little)
export const OIL_RICH = { warrens: 2.2, sun: 2.2, mire: 1.6 };
export const OIL_SELL = { heart: 1.25, peaks: 1.2, warrens: 0.8, fae: 1.5, mire: 0.9, frost: 1.4, sun: 0.8 };

// The land a point of the world counts as: its continent, or the land an uncharted one is like
const _s = {};
export function landAt(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  const s = sample(x, z, _s, false);
  return s.look || s.region || null;
}
export const landName = (land) => regionName(land);
// the land a market by a waystone stands in (by its place id); null for the city's own shops and
// stalls, which stand in every great city and are told where they are
export const marketLand = (marketId) => PLACES.find((p) => p.id === marketId)?.region || null;
// "the Dragon Peaks and Sunscar Desert" (in a sentence)
export const homesWords = (id) => homesOf(id).map((land) => regionName(land).replace(/^The /, 'the ')).join(' and ');
