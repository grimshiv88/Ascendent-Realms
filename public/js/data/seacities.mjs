// The underwater cities of the Merfolk. They lie on the sea bed off the coasts, 20 to 45 m down,
// and are on no map: you find one by sailing or swimming over it (a glow under the waves and a
// column of bubbles give it away), and the Guild's Cartographer then draws it in. Shared by the
// game and the map.
//   - The Pearl Lantern in the middle of each city fills the water around it with air: within
//     AIR_RADIUS of it you breathe freely, however deep.
//   - The Merfolk are gentle, and their Pearl Trader buys and sells the goods of the deep. Strike
//     one of them and the whole city turns on you.
//   - The hunters of the sea keep away from a city: no shark, serpent or Kraken comes within SAFE_RADIUS.
import { sample, WORLD_BOUNDS, toMap } from './world-layout.mjs';

export const AIR_RADIUS = 70;   // metres round the Pearl Lantern where you can breathe
export const SAFE_RADIUS = 160; // no hunter of the sea is born this close to a city
export const CITY_NEAR = 120;   // you have found a city once you are this close to it (at any depth)
export const FOLK = 7;          // the Merfolk who swim about a city

const NAMES = ['Pearlhaven', 'Coral Deep', 'Tidehollow', 'Nacre Reach', 'Kelpholme', 'Azure Vault', 'Shellmere', 'Brinegarden', 'Moonwater', 'Saltspire'];
// a small seeded random number maker, so everyone's cities lie in the same places
function seeded(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

let cache = null;
// Every underwater city: { id, name, x, z, px, py (on the map), floor (the sea bed), water, depth, level, seed }
export function allSeaCities() {
  if (cache) return cache;
  cache = [];
  const rnd = seeded(20261129), B = WORLD_BOUNDS, o = {};
  for (let tries = 0; tries < 60000 && cache.length < NAMES.length; tries++) {
    const x = Math.round(B.minX + 3000 + rnd() * (B.maxX - B.minX - 6000)), z = Math.round(B.minZ + 3000 + rnd() * (B.maxZ - B.minZ - 6000));
    const s = sample(x, z, o);
    if (!(s.coast < -300) || s.ice || s.water - s.h < 20 || s.water - s.h > 45) continue;
    if (cache.some((c) => Math.hypot(c.x - x, c.z - z) < 60000)) continue;
    // (a fairly level bed right across the city, all of it under deep water)
    const floor = s.h, water = s.water;
    if ([[45, 0], [-45, 0], [0, 45], [0, -45], [32, 32], [-32, -32]].some(([dx, dz]) => { const q = sample(x + dx, z + dz, o); return q.ice || Math.abs(q.h - floor) > 7 || !(q.coast < -150); })) continue;
    const m = toMap(x, z), n = cache.length;
    cache.push({ id: `seacity${n}`, name: NAMES[n], x, z, px: m.x, py: m.y, floor, water, depth: water - floor, level: Math.min(250, 40 + n * 12), seed: 7919 * (n + 1) });
  }
  return cache;
}
export const seaCityById = (id) => allSeaCities().find((c) => c.id === id) || null;
// the city whose lantern is within `r` metres of a spot, or null
export function seaCityNear(x, z, r = AIR_RADIUS) {
  for (const c of allSeaCities()) if (Math.abs(c.x - x) < r && Math.abs(c.z - z) < r && Math.hypot(c.x - x, c.z - z) < r) return c;
  return null;
}
