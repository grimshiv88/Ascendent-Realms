// Core Crystals. Every being in the realm is a Construct: a metal frame under its skin, run by a
// crystal set in the middle of its body. When one is beaten its Core Crystal is left to whoever
// beat it: one from every kill, brighter the higher the creature's level (a boss, a chief or a
// royal gives the next grade up). Sell it, or use it: a crystal gives Energy and SP.
// A player beaten by another player keeps their own core (it re-forms at the shrine); the winner
// gets a Core Shard chipped from it.
export const CORES = [
  { id: 'core_dim', upTo: 25, name: 'Dim Core Crystal', fill: 15, sp: 10, price: 5 },
  { id: 'core_clear', upTo: 100, name: 'Clear Core Crystal', fill: 25, sp: 25, price: 25 },
  { id: 'core_bright', upTo: 250, name: 'Bright Core Crystal', fill: 40, sp: 60, price: 90 },
  { id: 'core_radiant', upTo: 500, name: 'Radiant Core Crystal', fill: 60, sp: 120, price: 300 },
  { id: 'core_blazing', upTo: 1000, name: 'Blazing Core Crystal', fill: 80, sp: 250, price: 900 },
  { id: 'core_sovereign', upTo: Infinity, name: 'Sovereign Core Crystal', fill: 100, sp: 9999, price: 3000 },
];
export const CORE_SHARD = 'core_shard';
// the crystal a creature of that level leaves (`great`: a boss, chief or royal)
export function coreOf(level = 1, great = false) {
  const i = CORES.findIndex((c) => level < c.upTo);
  return CORES[Math.min(CORES.length - 1, i + (great ? 1 : 0))].id;
}
export const CORE_ITEMS = Object.fromEntries(CORES.map((c, i) => [c.id, {
  name: c.name, icon: '💎', kind: 'food', core: i + 1, fill: c.fill, sp: c.sp, price: c.price,
  text: `The crystal that ran a Construct of level ${i ? CORES[i - 1].upTo : 1}${c.upTo === Infinity ? ' or more' : ` to ${c.upTo - 1}`}. Sell it, or use it: it gives ${c.fill} Energy and ${c.sp > 999 ? 'fills your SP' : `${c.sp} SP`}.`,
}]));
CORE_ITEMS[CORE_SHARD] = { name: 'Core Shard', icon: '🔹', kind: 'food', core: 0, fill: 10, sp: 20, price: 20, text: 'A splinter chipped from the core of a player you beat. Their core re-forms; the shard is yours. Sell it, or use it: it gives 10 Energy and 20 SP.' };
