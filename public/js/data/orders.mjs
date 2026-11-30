// Orders, on the website: a player asks for something to be made and puts the pay down; any
// Blacksmith (for weapons and armour) or Farmer (for crops and fruit) can deliver it and take the
// pay. The townsfolk place orders of their own each day, which pay better than a shop does.
import { ITEMS, RANK } from './items.mjs';
import { CROPS } from './crops.mjs';

export const MAX_OPEN = 3;                   // orders one player can have waiting
export const ORDER_MS = 3 * 86400 * 1000;    // an order nobody fills is called off, and the pay comes back
export const KEEP_MS = 7 * 86400 * 1000;     // finished orders stay on the page this long
export const MAX_FOOD = 99;                  // how many of one crop a single order can ask for
export const DAY_MS = 86400 * 1000;
export const TOWN_ORDERS = 6;                // orders the townsfolk place each day
export const TOWN_SHARE = { blacksmith: 0.8, farmer: 0.8, anyone: 0.6 }; // of the item's price (a shop pays 0.4)

export const MAKERS = { blacksmith: 'Blacksmith', farmer: 'Farmer' };
const GROWN = new Set(Object.values(CROPS).map((c) => c.gives));

// Who makes this: 'blacksmith', 'farmer', or null when it can't be ordered
export function makerOf(id) {
  const it = ITEMS[id];
  if (!it || it.bound || !(it.price > 0)) return null;
  if (it.kind === 'weapon' || it.kind === 'armour') return 'blacksmith';
  if (GROWN.has(id) || (it.kind === 'food' && it.feed) || id === 'berries') return 'farmer';
  return null;
}
export const isGear = (id) => makerOf(id) === 'blacksmith';
// Everything that can be ordered from each maker, by name
export const ORDERABLE = Object.fromEntries(Object.keys(MAKERS).map((m) => [m,
  Object.keys(ITEMS).filter((id) => makerOf(id) === m).sort((a, b) => ITEMS[a].name.localeCompare(ITEMS[b].name))]));

// May this class fill an order meant for `maker`? ('anyone' orders are open to all)
export const canFill = (cls, maker) => maker === 'anyone' || cls === maker;

// The townsfolk's orders for one day: the same for everyone, each player may fill each one once.
const TOWNSFOLK = ['The Gate Guard', 'A Central Market cook', 'A tavern keeper', 'The Harbour Master', 'A caravan master', 'The Academy quartermaster', 'A village elder', 'A travelling merchant'];
const rng = (seed) => () => { // small seeded generator (mulberry32)
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const POOLS = {
  blacksmith: ORDERABLE.blacksmith.filter((id) => ITEMS[id].forged && (ITEMS[id].rank || 0) <= RANK.RARE),
  farmer: ORDERABLE.farmer,
  // what anyone can gather: wood, hides, bones, meat for the pot, and the common ores
  anyone: ['log', 'firewood', 'reed', 'feather', 'animal_hide', 'animal_fang', 'monster_bone', 'monster_hide', 'scrap_metal', 'lizard_scale', 'slime_gel', 'copper_ore', 'iron_ore', 'silver_ore', 'steel_ingot',
    'raw_rabbit', 'raw_venison', 'raw_mutton', 'raw_goat', 'raw_beef', 'raw_poultry'].filter((id) => ITEMS[id]),
};
export const dayOf = (now) => Math.floor(now / DAY_MS);
export function townOrders(day) {
  const next = rng(day * 7919 + 17);
  const pick = (list) => list[Math.floor(next() * list.length)];
  const asked = new Set(); // no two orders on one day for the same thing
  return Array.from({ length: TOWN_ORDERS }, (_, slot) => {
    const maker = ['blacksmith', 'farmer', 'anyone'][slot % 3];
    let id = pick(POOLS[maker]);
    while (asked.has(id)) id = pick(POOLS[maker]);
    asked.add(id);
    const n = maker === 'blacksmith' ? 1 : 4 + Math.floor(next() * 12);
    return { slot, maker, from: pick(TOWNSFOLK), item: id, n, pay: Math.max(1, Math.ceil(ITEMS[id].price * TOWN_SHARE[maker] * n)), until: (day + 1) * DAY_MS };
  });
}
