// Hunger: how full you are, from 100 (just eaten) down to 0 (starving). It falls slowly while you
// play (faster when you run or fight) and rises when you eat. Potions don't fill you; drinks a little.
//   70+       Full: once nothing has hurt you for a few seconds you heal quickly
//   30-69     Peckish: you heal at the normal pace
//   below 30  Hungry: you heal only slowly, and wait longer before it starts
//   at 0      Starving: no healing at all; you lose a little HP every few seconds (never below a
//             tenth) and hit softer
export const HUNGER_MAX = 100;
export const HUNGER_DRAIN = 100 / (90 * 60); // a full belly lasts about 90 minutes of play
export const HUNGRY = 30;
export const STARVE_HIT = 0.02;              // share of max HP lost every 5 s while starving
export const STARVE_FLOOR = 0.1;             // ...down to this share, never lower
export const STARVE_ATK = 0.8;               // your blows while starving

const DRINKS = ['water_flask', 'herbal_tea', 'mint_tea', 'fruit_juice', 'ayran'];
// how much an item fills you (0 for potions, elixirs, oils)
export function fillOf(id, it) {
  if (!it || it.kind !== 'food') return 0;
  if (it.fill !== undefined) return it.fill;
  if (/potion|elixir|booster|draught|oil/.test(id)) return 0;
  if (DRINKS.includes(id)) return 6;
  return Math.min(60, Math.round((it.heal || 0) / 3 + (it.sp || 0) / 4) + 8);
}
// how fast your body heals itself (x the normal pace) and how many seconds after the last hurt it
// starts, by how full you are
export const healRate = (h) => (h <= 0 ? 0 : h < HUNGRY ? 0.35 : h < 70 ? 1 : 1.5);
export const healDelay = (h) => (h < HUNGRY ? 10 : h < 70 ? 6 : 5);
export const hungerWord = (h) => (h <= 0 ? 'Starving' : h < HUNGRY ? 'Hungry' : h < 70 ? 'Peckish' : 'Full');
