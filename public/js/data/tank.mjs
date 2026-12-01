// The Element Tank. Nothing a body does with fire, water or lightning is magic: every being is a
// machine, and inside the chest, beside the Heart Gem, sits a tank with one cell for each element.
// An Element Art (data/spells.mjs) or an element skill opens a valve and the stored element is driven
// out through the arms (or a staff) by the gem's power (GP). So each use takes GP *and* a little of
// that element from its cell. An empty cell means that element can't be used until it is filled again:
//   - from a bottle of the element, bought in a shop (Fire Bottle, Water Bottle ...), or
//   - by itself, wherever the element is around you (SOURCES below): by a lit fire, in the rain or
//     the sea, in a thunderstorm, on a high peak, down a cave, in the woods, by day, by night.
// Saved as character.tank = { Fire: 0-100, ... }; a cell never set yet is full.
export const TANK_MAX = 100;
export const TANK_ELEMENTS = ['Fire', 'Water', 'Earth', 'Wind', 'Lightning', 'Nature', 'Light', 'Shadow'];
export const TANK_LOW = 20;      // a cell at or under this is shown as low, and you are told once
export const TANK_ICON = { Fire: '🔥', Water: '💧', Earth: '🪨', Wind: '🌬️', Lightning: '⚡', Nature: '🌿', Light: '☀️', Shadow: '🌑' };
export const TANK_COLOR = { Fire: '#ff7a3c', Water: '#4fa8ff', Earth: '#b08a58', Wind: '#bfe8e0', Lightning: '#ffe14a', Nature: '#6fcf5a', Light: '#fff2b0', Shadow: '#8a6fd0' };

const isEl = (el) => TANK_ELEMENTS.includes(el);
export const tankLevel = (c, el) => Math.max(0, Math.min(TANK_MAX, c?.tank?.[el] ?? TANK_MAX));
// how much of the element one use takes: a third of its GP cost (a first Art about 50 times a tank,
// the greatest about 4 times)
export const tankCost = (gp) => Math.max(1, Math.ceil((gp || 0) / 3));
// take `n` out of a cell; false (and nothing taken) when there isn't enough
export function drawTank(c, el, n) {
  if (!isEl(el)) return true;
  const have = tankLevel(c, el);
  if (have < n) return false;
  (c.tank ||= {})[el] = have - n;
  return true;
}
// put `n` in; returns how much went in (0 when the cell was full)
export function fillTank(c, el, n) {
  if (!isEl(el)) return 0;
  const have = tankLevel(c, el), now = Math.min(TANK_MAX, have + n);
  if (now === have) return 0;
  (c.tank ||= {})[el] = now;
  return now - have;
}
export const emptyText = (el, name) => `Your ${el} cell is empty${name ? ` (${name})` : ''}. Use a ${el} Bottle, or stand where ${el === 'Light' ? 'daylight' : el === 'Shadow' ? 'shadow' : el.toLowerCase()} is`;

// Where each element is taken in by itself, and how fast (units a second). `env` is what the world
// knows about where you stand: { fire, swim, rain, storm, snow, wind, high, cave, woods, day, night, heat, dust }
export const SOURCES = {
  Fire: { where: 'beside a lit campfire, in fierce heat, or under ashfall', rate: (e) => (e.fire ? 2 : e.heat || e.ash ? 0.7 : 0) },
  Water: { where: 'swimming, or out in rain or snow', rate: (e) => (e.swim ? 2 : e.rain || e.snow ? 1 : 0) },
  Earth: { where: 'underground in a cave, or in a sandstorm', rate: (e) => (e.cave ? 1 : e.dust ? 0.7 : 0) },
  Wind: { where: 'high in the mountains, flying, or in a storm wind', rate: (e) => (e.wind ? 1.5 : e.high ? 0.8 : 0) },
  Lightning: { where: 'out in a thunderstorm', rate: (e) => (e.storm ? 1.5 : 0) },
  Nature: { where: 'among the trees of a forest, jungle or swamp', rate: (e) => (e.woods ? 0.6 : 0) },
  Light: { where: 'outdoors in daylight', rate: (e) => (e.day ? 0.4 : 0) },
  Shadow: { where: 'outdoors at night, or deep in a cave', rate: (e) => (e.night || e.cave ? 0.4 : 0) },
};
// one second of standing somewhere: fills every cell whose element is here. Returns the elements
// that just became full (to say so once).
export function soak(c, env, secs = 1) {
  const full = [];
  for (const el of TANK_ELEMENTS) {
    const r = SOURCES[el].rate(env);
    if (!r) continue;
    const before = tankLevel(c, el);
    if (before >= TANK_MAX) continue;
    fillTank(c, el, r * secs);
    if (tankLevel(c, el) >= TANK_MAX) full.push(el);
  }
  return full;
}
// what the server keeps of a saved tank: whole numbers 0-100 for known elements only
export function cleanTank(t) {
  const out = {};
  if (t && typeof t === 'object') for (const el of TANK_ELEMENTS) {
    const v = Number(t[el]);
    if (Number.isFinite(v)) out[el] = Math.max(0, Math.min(TANK_MAX, Math.round(v)));
  }
  return out;
}

// Bottles of each element, sold by the potion shops: a small one half fills a cell, a great one fills it.
export const BOTTLE_ITEMS = {};
for (const el of TANK_ELEMENTS) {
  const id = el.toLowerCase();
  BOTTLE_ITEMS[`bottle_${id}`] = { name: `${el} Bottle`, icon: TANK_ICON[el], kind: 'food', fill: 0, tank: { el, n: 50 }, price: 25,
    text: `Pour it into your Element Tank: +50 to the ${el} cell.` };
  BOTTLE_ITEMS[`bottle_${id}_great`] = { name: `Great ${el} Bottle`, icon: TANK_ICON[el], kind: 'food', fill: 0, tank: { el, n: TANK_MAX }, price: 45,
    text: `Pour it into your Element Tank: fills the ${el} cell.` };
}
export const BOTTLE_IDS = Object.keys(BOTTLE_ITEMS);
