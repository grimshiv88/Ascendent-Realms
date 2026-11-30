// The underwater cities of the Merfolk. They lie on the sea bed off the coasts, 20 to 45 m down,
// and are on no map: you find one by sailing or swimming over it (a glow under the waves and a
// column of bubbles give it away), and the Guild's Cartographer then draws it in. Shared by the
// game and the map.
//   - The Pearl Lantern in the middle of each city fills the water around it with air: within
//     AIR_RADIUS of it you breathe freely, however deep.
//   - The Merfolk are gentle, and their Pearl Trader buys and sells the goods of the deep. Strike
//     one of them and the whole city turns on you.
//   - The hunters of the sea keep away from a city: no shark, serpent or Kraken comes within SAFE_RADIUS.
import { sample, toMap } from './world-layout.mjs';

export const AIR_RADIUS = 70;   // metres round the Pearl Lantern where you can breathe
export const SAFE_RADIUS = 160; // no hunter of the sea is born this close to a city
export const CITY_NEAR = 120;   // you have found a city once you are this close to it (at any depth)
export const FOLK = 7;          // the Merfolk who swim about a city

const NAMES = ['Pearlhaven', 'Coral Deep', 'Tidehollow', 'Nacre Reach', 'Kelpholme', 'Azure Vault', 'Shellmere', 'Brinegarden', 'Moonwater', 'Saltspire'];
// Where each lies (metres): spots on a fairly level sea bed 20 to 45 m down, picked once by a seeded
// search and fixed here, so the islands added later never moved a city
const SPOTS = [[215376, -34409], [-297946, 101803], [-110902, 12391], [-75001, -80211], [-116195, 89853], [39778, 168139], [-172796, -51441], [157103, 83223], [70426, 61056], [61928, -193686]];

let cache = null;
// Every underwater city: { id, name, x, z, px, py (on the map), floor (the sea bed), water, depth, level, seed }
export function allSeaCities() {
  if (cache) return cache;
  const o = {};
  cache = SPOTS.map(([x, z], n) => {
    const s = sample(x, z, o), m = toMap(x, z);
    return { id: `seacity${n}`, name: NAMES[n], x, z, px: m.x, py: m.y, floor: s.h, water: s.water, depth: s.water - s.h, level: Math.min(250, 40 + n * 12), seed: 7919 * (n + 1) };
  });
  return cache;
}
export const seaCityById = (id) => allSeaCities().find((c) => c.id === id) || null;
// the city whose lantern is within `r` metres of a spot, or null
export function seaCityNear(x, z, r = AIR_RADIUS) {
  for (const c of allSeaCities()) if (Math.abs(c.x - x) < r && Math.abs(c.z - z) < r && Math.hypot(c.x - x, c.z - z) < r) return c;
  return null;
}
