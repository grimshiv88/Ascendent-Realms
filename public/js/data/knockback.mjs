// Knockback: how hard a creature's blow throws you back (Rulebook "Knockback when creatures hit you").
// A bigger, stronger or higher-level attacker throws you further. Your own size, level and how much
// of your Stat Points went into Strength and Stamina hold you on your feet.
// The answer is a speed along the ground (metres a second) that dies away over about half a second
// (world.js moves you by it in short steps, checked against walls, so a blow never puts you through one).

import { MAIN_STATS } from './game-data.mjs';

export const KNOCK_BASE = 5;   // a blow from something your size and level, with an even build
export const KNOCK_MAX = 18;   // the hardest any blow throws you
export const KNOCK_MIN = 1.2;  // below this you just stand your ground
// what kind of blow it is (a great beast's breath, its tail, the Supernova; an arrow barely moves you)
export const KNOCK_KIND = { tail: 1.6, nova: 2, star: 1.2, cosmic: 1.3, fire: 1.3, frost: 1.3, storm: 1.3, water: 1.5, slam: 1.8, ranged: 0.4 };

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// `foe`: { size (height in metres), level, str (its own strength, 1 = usual) }
// `me`:  { size, level, stats: { str, sta, ... } (your Stat Points) }
// `kind`: a key of KNOCK_KIND, or nothing for a plain bite or blow
export function knockSpeed(foe, me, kind = null) {
  const size = Math.sqrt(Math.max(0.1, foe.size || 1) / Math.max(0.5, me.size || 1.7));
  // the level gap, in the same steps as the damage rule (creatures.js: 10 + 0.15 x its level)
  const fl = Math.max(1, foe.level || 1), ml = Math.max(1, me.level || 1);
  const edge = clamp(1 + 0.35 * ((fl - ml) / (10 + 0.15 * fl)), 0.35, 2.5);
  // your footing: the share of your points in Strength and Stamina (an even spread of the 5 is 0.4)
  const s = me.stats || {}, all = MAIN_STATS.reduce((a, k) => a + (Number(s[k]) || 0), 0);
  const braced = all > 0 ? ((Number(s.str) || 0) + (Number(s.sta) || 0)) / all : 0.4;
  const footing = 0.6 + braced; // 1 for an even build, up to 1.6 all in Strength and Stamina
  const v = KNOCK_BASE * size * edge * clamp(foe.str || 1, 0.5, 2) * (KNOCK_KIND[kind] ?? 1) / footing;
  return v < KNOCK_MIN ? 0 : Math.min(KNOCK_MAX, v);
}

// a hard enough blow lifts you off your feet for a moment (metres a second upward)
export const knockLift = (v) => (v > 10 ? Math.min(6, v * 0.3) : 0);
