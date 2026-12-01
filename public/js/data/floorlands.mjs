// The floors of the Tower of Ascent as open lands (Mohammed, 2026-12-01: "the floors are full, big,
// whole forests ... no need for a maze, it can be an open map till they find the boss room").
//
// Every floor is a round land of its own, far bigger than the tower looks from outside: Floor 1 is
// about 4 km across, and they grow to about 8 km by Floor 50. It has a sky, day and night, hills,
// forests, a river and a lake, and a ring of mountains round its edge that nobody can cross.
//   - In the middle stands the floor's town, a safe zone: you arrive there by the red light (which
//     takes you back down to the Lobby), and its stalls, board and guards are there.
//   - Round the town the land is cut into regions (forest, meadow, dark wood, highland, marsh...),
//     a set of them for each of the tower's 8 designs (one design per 5 floors). Each region has
//     its own creatures, in four strengths told apart by their names: Common, Bronze, Crimson and
//     Elite. The further from the town, the stronger they are.
//   - Somewhere out in the land is the boss room: an old hall of stone, in a different place on
//     every floor and marked nowhere. You find it by exploring. Its Floor Boss waits inside, and
//     behind it the green Rising Gate, sealed until the boss falls.
//   - Chests lie hidden about the land (some of them bite), and hidden trap plates guard the
//     approach to the boss room.
// The land is the same for everyone (worked out from the floor's number), and it is drawn by the
// same land, trees, grass and water as the rest of the world (world/land.js reads it through
// world-layout's `sample`, which hands everything past DEPTHS_X to the floor that is loaded).
import { DEPTHS_X, vnoise, fbm } from './world-layout.mjs';
import { seeded } from './birth.mjs';
import { floorLevel, floorWorld, isBossFloor } from './ascent.mjs';

// where the floors are laid out: far past the edge of the world, apart from the caves' depths
// (DEPTHS_X + 200 km) and the buildings' insides (+150 km)
export const LAND_AT = { x: DEPTHS_X + 60000, z: 0 };
// how far it is from the town to the foot of the mountains round the edge (metres)
export const landRadius = (n) => Math.round(Math.min(4000, 2000 + (Math.max(1, n) - 1) * 42));
export const TOWN_R = 70;     // the town's wall
export const TOWN_H = 22;     // the height of the town's ground
const TOWN_FLAT = 120;        // level ground out to here
const TOWN_BLEND = 320;       // ...and the land rises into its regions by here
export const ROOM_R = 18;     // the boss room: a hall this far from its middle to its walls
const ROOM_FLAT = 46;
export const FIND_ROOM = 70;  // come this close and you have found the boss room

const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function ridged(x, z, oct = 4) {
  let total = 0, amp = 1, freq = 1, norm = 0;
  for (let i = 0; i < oct; i++) { const k = 1 - Math.abs(vnoise(x * freq + i * 5.7, z * freq + i * 3.3) * 2 - 1); total += k * k * amp; norm += amp; amp *= 0.5; freq *= 2.1; }
  return total / norm;
}

// ---------- the kinds of land a floor's regions are made of ----------
// look/biome: how world/land.js colours the ground and which trees grow (scenery.js FLORA);
// forest: how thickly trees grow; ground(x, z, n): its height (n: the floor, which shifts the noise);
// foes: the creatures of the region (creatures.js KINDS)
const KINDS_OF_LAND = {
  forest: { name: 'Forest', look: 'heart', biome: 'forest', forest: 0.85, foes: ['a_wolf', 'goblin', 'slime'],
    ground: (x, z) => 26 + (fbm(x / 420, z / 420, 4) - 0.5) * 46 + (fbm(x / 90, z / 90, 2) - 0.5) * 5 },
  meadow: { name: 'Meadow', look: 'heart', biome: 'plains', forest: 0.06, foes: ['slime', 'goblin', 'a_wolf'],
    ground: (x, z) => 22 + (fbm(x / 650, z / 650, 3) - 0.5) * 18 },
  darkwood: { name: 'Dark Wood', look: 'heart', biome: 'darkwood', forest: 0.95, dark: 0.75, foes: ['a_wolf', 'a_bear', 'hobgoblin'],
    ground: (x, z) => 28 + (fbm(x / 380, z / 380, 4) - 0.5) * 40 },
  highland: { name: 'Highland', look: 'heart', biome: 'highland', forest: 0.22, foes: ['a_lynx', 'goblin', 'hobgoblin'],
    ground: (x, z) => 34 + Math.pow(ridged(x / 760, z / 760), 1.5) * 170 + (fbm(x / 120, z / 120, 2) - 0.5) * 8 },
  marsh: { name: 'Marsh', look: 'mire', forest: 0.35, wet: 1, foes: ['lizard', 'serpent', 'slime'],
    ground: (x, z) => { const p = vnoise(x / 70, z / 70); return p > 0.68 ? -1.6 : 3.4 + (fbm(x / 300, z / 300, 3) - 0.5) * 4; } },
  jungle: { name: 'Jungle', look: 'heart', biome: 'jungle', forest: 0.9, foes: ['lizard', 'serpent', 'a_lynx'],
    ground: (x, z) => 20 + (fbm(x / 360, z / 360, 4) - 0.5) * 36 },
  faewood: { name: 'Glimmerwood', look: 'fae', forest: 0.8, foes: ['wisp', 'slime', 'wisp'],
    ground: (x, z) => 24 + (fbm(x / 400, z / 400, 4) - 0.5) * 34 },
  desert: { name: 'Dunes', look: 'sun', forest: 0, foes: ['sandlizard', 'slime', 'sandlizard'],
    ground: (x, z) => 22 + Math.abs(Math.sin((x * 0.8 + z * 0.35) / 70 + fbm(x / 500, z / 500, 3) * 7)) * 16 + (fbm(x / 900, z / 900, 3) - 0.5) * 30 },
  badlands: { name: 'Badlands', look: 'warrens', forest: 0, foes: ['sandlizard', 'chieftain', 'goblin'],
    ground: (x, z) => { const k = fbm(x / 700, z / 700, 4) * 150; return 24 + Math.floor(k / 18) * 18 + smooth(k % 18, 13, 18) * 18; } },
  snowfield: { name: 'Snowfield', look: 'frost', forest: 0.3, foes: ['frostslime', 'a_wolf', 'frostslime'],
    ground: (x, z) => 30 + (fbm(x / 520, z / 520, 4) - 0.5) * 70 },
  crags: { name: 'Crags', look: 'peaks', forest: 0.1, foes: ['drake', 'a_lynx', 'frostslime'],
    ground: (x, z) => 40 + Math.pow(ridged(x / 650, z / 650), 1.7) * 260 },
  ashland: { name: 'Ashlands', look: 'peaks', forest: 0.02, foes: ['drake', 'ogrelord', 'chieftain'],
    ground: (x, z) => 30 + Math.pow(ridged(x / 820, z / 820), 1.4) * 120 + (fbm(x / 140, z / 140, 2) - 0.5) * 10 },
};
export const LAND_KINDS = KINDS_OF_LAND;

// the regions of each of the tower's 8 designs (data/rifts.mjs WORLDS tower_*), round the town
const THEMES = {
  tower_stone: { name: 'the Greenwood', regions: ['forest', 'meadow', 'darkwood', 'highland', 'marsh'] },
  tower_moss: { name: 'the Mosslands', regions: ['jungle', 'marsh', 'forest', 'meadow', 'darkwood'] },
  tower_crystal: { name: 'the Glimmering', regions: ['faewood', 'meadow', 'faewood', 'highland', 'marsh'] },
  tower_sand: { name: 'the Sand Sea', regions: ['desert', 'badlands', 'desert', 'meadow', 'badlands'] },
  tower_frost: { name: 'the White Reach', regions: ['snowfield', 'crags', 'snowfield', 'forest'] },
  tower_lava: { name: 'the Ashen Rise', regions: ['ashland', 'badlands', 'ashland', 'crags'] },
  tower_shadow: { name: 'the Shadowmere', regions: ['darkwood', 'marsh', 'darkwood', 'highland', 'darkwood'] },
  tower_gold: { name: 'the Golden Vale', regions: ['meadow', 'forest', 'meadow', 'highland', 'faewood'] },
};
export const themeOf = (n) => THEMES[floorWorld(n)];

// ---------- one floor's plan: the same for everyone ----------
const plans = new Map();
export function floorLand(n) {
  n = Math.max(1, Math.floor(n));
  if (plans.has(n)) return plans.get(n);
  const rnd = seeded(`floorland${n}`), R = landRadius(n), T = themeOf(n);
  const turn = rnd() * Math.PI * 2;      // how the regions are turned round the town
  const shift = { x: rnd() * 5000, z: rnd() * 5000 }; // (so no two floors' hills are the same)
  const regions = T.regions.map((id) => KINDS_OF_LAND[id]);
  // the river: from the mountains at the edge, winding in to the lake out in the land
  const lakeA = rnd() * Math.PI * 2, lakeD = R * (0.38 + rnd() * 0.12), lakeR = 70 + rnd() * 60;
  const lake = { x: Math.sin(lakeA) * lakeD, z: Math.cos(lakeA) * lakeD, r: lakeR };
  const riverA = lakeA + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.6);
  const river = [];
  const from = { x: Math.sin(riverA) * R * 1.02, z: Math.cos(riverA) * R * 1.02 };
  for (let i = 0; i <= 10; i++) {
    const k = i / 10, side = i === 0 || i === 10 ? 0 : (rnd() - 0.5) * R * 0.16;
    const x = from.x + (lake.x - from.x) * k, z = from.z + (lake.z - from.z) * k;
    const len = Math.hypot(lake.x - from.x, lake.z - from.z) || 1;
    river.push({ x: x + ((lake.z - from.z) / len) * side, z: z - ((lake.x - from.x) / len) * side });
  }
  // the boss room: out in the land, never by the river or the lake
  let room = null;
  for (let tries = 0; tries < 40 && !room; tries++) {
    const a = rnd() * Math.PI * 2, d = R * (0.6 + rnd() * 0.18);
    const at = { x: Math.sin(a) * d, z: Math.cos(a) * d };
    if (Math.hypot(at.x - lake.x, at.z - lake.z) < lake.r + 220) continue;
    if (riverGap(river, at.x, at.z) < 160) continue;
    room = { ...at, facing: Math.atan2(-at.x, -at.z) }; // (its door faces the town)
  }
  room ||= { x: Math.sin(lakeA + Math.PI) * R * 0.66, z: Math.cos(lakeA + Math.PI) * R * 0.66, facing: lakeA };
  const P = { n, R, theme: T, turn, shift, regions, lake, river, riverW: 9 + Math.min(10, n / 6), room };
  P.room.y = groundOf(P, room.x, room.z, true);
  // hidden chests: tucked away in the land, never in the town, the river or the lake
  P.chests = [];
  for (let tries = 0; P.chests.length < 8 + Math.floor(R / 500) && tries < 400; tries++) {
    const a = rnd() * Math.PI * 2, d = R * (0.18 + rnd() * 0.74), x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (Math.hypot(x - lake.x, z - lake.z) < lake.r + 30 || riverGap(river, x, z) < P.riverW + 20 || Math.hypot(x - room.x, z - room.z) < ROOM_FLAT + 30) continue;
    if (P.chests.some((c) => Math.hypot(c.x - x, c.z - z) < 300)) continue;
    P.chests.push({ x, z, facing: rnd() * Math.PI * 2 });
  }
  // the hidden trap plates on the ways up to the boss room (more of them higher up)
  P.traps = [];
  const kinds = floorTrapKinds(n), many = 6 + Math.min(10, Math.floor(n / 4));
  for (let i = 0; i < many; i++) {
    const a = room.facing + (rnd() - 0.5) * 1.6, d = ROOM_FLAT + 8 + rnd() * 90;
    P.traps.push({ x: room.x + Math.sin(a) * d, z: room.z + Math.cos(a) * d, kind: kinds[Math.floor(rnd() * kinds.length)], across: rnd() * Math.PI });
  }
  // where the creatures roam: a spot every ~130 m of the land outside the town, each with its own
  // pack (worked out when you come near it, see packAt)
  plans.set(n, P);
  return P;
}
// the traps of the land round a boss room: more kinds the higher you climb (data/depths.mjs TRAPS)
const LAND_TRAPS = [['spikes', 1], ['arrows', 1], ['collapse', 2], ['darts', 3], ['rocks', 4], ['flame', 6], ['blades', 10]];
export const floorTrapKinds = (n) => LAND_TRAPS.filter(([, from]) => n >= from).map(([kind]) => kind);

function riverGap(river, x, z) {
  let best = Infinity;
  for (let i = 0; i < river.length - 1; i++) {
    const a = river[i], b = river[i + 1], ax = b.x - a.x, az = b.z - a.z, L2 = ax * ax + az * az;
    const k = Math.max(0, Math.min(1, ((x - a.x) * ax + (z - a.z) * az) / L2));
    const d = Math.hypot(x - (a.x + ax * k), z - (a.z + az * k));
    if (d < best) best = d;
  }
  return best;
}

// which region a point is in (by its angle round the town, with wandering borders), and how far
// into the next one it is blended (for the height, so a border is never a cliff)
function regionAt(P, x, z) {
  const K = P.regions.length;
  const a = Math.atan2(x, z) + P.turn + (fbm(x / 900 + 3, z / 900 - 7, 3) - 0.5) * 1.6;
  let u = ((a / (Math.PI * 2)) % 1 + 1) % 1 * K;
  const i = Math.floor(u) % K, f = u - Math.floor(u);
  if (f > 0.5) return { i, j: (i + 1) % K, t: smooth(f, 0.78, 1) * 0.5 };
  return { i, j: (i + K - 1) % K, t: (1 - smooth(f, 0, 0.22)) * 0.5 };
}
const regionGround = (P, k, x, z) => P.regions[k].ground(x + P.shift.x, z + P.shift.z);

// the ground's height at (x, z), measured from the floor's middle; `noRoom` leaves the boss room's
// levelled ground out (used to find its own height)
function groundOf(P, x, z, noRoom = false) {
  const d = Math.hypot(x, z);
  const r = regionAt(P, x, z);
  let h = regionGround(P, r.i, x, z) * (1 - r.t) + regionGround(P, r.j, x, z) * r.t;
  // the town: level ground round it, rising gently into the land
  h = TOWN_H + (h - TOWN_H) * smooth(d, TOWN_FLAT, TOWN_BLEND);
  // the mountains round the edge, which nobody climbs over
  const edge = smooth(d, P.R * 0.86, P.R * 1.0);
  if (edge > 0) h += Math.pow(edge, 1.4) * (380 + ridged(x / 500, z / 500) * 260) + smooth(d, P.R, P.R * 1.4) * 400;
  // the river and the lake
  const rg = riverGap(P.river, x, z);
  if (rg < P.riverW * 3) h = Math.min(h, -1.6 + (h + 1.6) * smooth(rg, P.riverW * 0.45, P.riverW * 2.6));
  const lg = Math.hypot(x - P.lake.x, z - P.lake.z);
  if (lg < P.lake.r * 2.2) h = Math.min(h, -4 + (h + 4) * smooth(lg, P.lake.r * 0.7, P.lake.r * 2.2));
  // the boss room's ground, levelled
  if (!noRoom && P.room) { const rd = Math.hypot(x - P.room.x, z - P.room.z); if (rd < ROOM_FLAT * 2) h = P.room.y + (h - P.room.y) * smooth(rd, ROOM_FLAT, ROOM_FLAT * 2); }
  return h;
}

// Everything about one point of floor n (the shape world-layout's `sample` gives): its height,
// the water, the look of the ground and how thickly trees grow there. (x, z) are world coordinates.
export function floorSample(n, x, z, out = {}) {
  const P = floorLand(n);
  const lx = x - LAND_AT.x, lz = z - LAND_AT.z, d = Math.hypot(lx, lz);
  const h = groundOf(P, lx, lz);
  const K = P.regions[regionAt(P, lx, lz).i];
  out.h = h;
  out.water = 0;
  out.region = 'ascent';
  out.isle = null;
  out.look = d > P.R * 0.92 ? 'peaks' : K.look;
  out.biome = K.biome || null;
  // no trees in the town or on the boss room's ground; fewer near the town; none on the mountains
  const rd = Math.hypot(lx - P.room.x, lz - P.room.z);
  out.forest = K.forest * smooth(d, TOWN_FLAT, TOWN_BLEND + 200) * (1 - smooth(d, P.R * 0.9, P.R * 0.97)) * smooth(rd, ROOM_FLAT, ROOM_FLAT + 30);
  out.dark = K.dark || 0;
  out.wet = K.wet || 0;
  out.lake = h < 0 ? 1 : 0;
  out.coast = 1000;
  out.ice = 0;
  out.town = d < TOWN_FLAT;
  return out;
}
// is (x, z) on floor n's land where you may walk (inside the ring of mountains)?
export const onFloorLand = (n, x, z) => Math.hypot(x - LAND_AT.x, z - LAND_AT.z) < floorLand(n).R * 0.95;
// floor n's town and boss room in world coordinates
export const townAt = () => ({ x: LAND_AT.x, z: LAND_AT.z });
export const roomAt = (n) => { const r = floorLand(n).room; return { x: LAND_AT.x + r.x, z: LAND_AT.z + r.z, y: r.y, facing: r.facing }; };
// the region at a world point (its name and what roams there)
export function regionOf(n, x, z) {
  const P = floorLand(n);
  return P.regions[regionAt(P, x - LAND_AT.x, z - LAND_AT.z).i];
}

// ---------- the creatures ----------
// The land is cut into squares of PACK_CELL metres; each (outside the town and off the water)
// holds one pack, the same for everyone. You meet it when you come near; once beaten it comes
// back after PACK_BACK_MS.
export const PACK_CELL = 130;
export const PACK_BACK_MS = 4 * 60 * 1000;
// the four strengths of a creature: how often each comes, its levels above the floor's, and its
// HP and size
export const TIERS = [
  { id: 'common', name: '', chance: 0.66, lv: 0, hp: 1, size: 1 },
  { id: 'bronze', name: 'Bronze', chance: 0.22, lv: 2, hp: 1.3, size: 1.05 },
  { id: 'crimson', name: 'Crimson', chance: 0.09, lv: 4, hp: 1.7, size: 1.12 },
  { id: 'elite', name: 'Elite', chance: 0.03, lv: 7, hp: 2.6, size: 1.35 },
];
// The pack in square (i, j) of floor n: null where none roams. `seed` makes the choices.
export function packAt(n, i, j) {
  const P = floorLand(n), cx = (i + 0.5) * PACK_CELL, cz = (j + 0.5) * PACK_CELL, rnd = seeded(`pack${n}:${i}:${j}`);
  const x = cx + (rnd() - 0.5) * PACK_CELL * 0.7, z = cz + (rnd() - 0.5) * PACK_CELL * 0.7, d = Math.hypot(x, z);
  if (d < TOWN_BLEND || d > P.R * 0.86) return null;
  if (rnd() < 0.35) return null; // (some squares are empty)
  const h = groundOf(P, x, z);
  if (h < 0.8) return null;
  if (Math.hypot(x - P.room.x, z - P.room.z) < ROOM_FLAT + 10) return null;
  const K = P.regions[regionAt(P, x, z).i];
  // (the stronger kinds come more often further out: at the mountains' feet more than half are Bronze or better)
  const f = d / P.R, w = TIERS.map((t, k) => t.chance * (k ? 1 + 1.5 * f : 1)), sum = w.reduce((a, b) => a + b, 0);
  let roll = rnd() * sum, tier = TIERS[TIERS.length - 1];
  for (let k = 0; k < TIERS.length; k++) { if (roll < w[k]) { tier = TIERS[k]; break; } roll -= w[k]; }
  // further from the town, stronger: up to 4 levels more at the mountains' feet
  const level = floorLevel(n) + Math.round((d / P.R) * 4) + tier.lv;
  const kind = K.foes[Math.floor(rnd() * K.foes.length)];
  const count = tier.id === 'elite' ? 1 : 1 + Math.floor(rnd() * (tier.id === 'common' ? 3 : 2));
  return { id: `${i}:${j}`, x: LAND_AT.x + x, z: LAND_AT.z + z, kind, level, tier, count, region: K.name };
}
// the packs whose squares are within r metres of (x, z) on floor n
export function packsNear(n, x, z, r) {
  const lx = x - LAND_AT.x, lz = z - LAND_AT.z, out = [];
  for (let j = Math.floor((lz - r) / PACK_CELL); j <= Math.floor((lz + r) / PACK_CELL); j++) {
    for (let i = Math.floor((lx - r) / PACK_CELL); i <= Math.floor((lx + r) / PACK_CELL); i++) {
      const p = packAt(n, i, j);
      if (p && Math.hypot(p.x - x, p.z - z) < r) out.push(p);
    }
  }
  return out;
}
// the Floor Boss in its room: every floor has one now (a kind from its land, a few levels up); every
// 5th floor's is far stronger, and stays the checkpoint it always was
export function floorBoss(n) {
  const P = floorLand(n), five = isBossFloor(n);
  // (a plain floor's boss is the strongest-looking creature of its lands: never a slime or a wisp)
  const kinds = P.regions.flatMap((K) => K.foes).filter((k) => !k.startsWith('a_') && !/slime|wisp/.test(k));
  const kind = five ? FIVE_BOSSES[Math.min(FIVE_BOSSES.length - 1, Math.floor((n - 1) / 20))] : kinds[n % kinds.length] || 'hobgoblin';
  return { kind, level: floorLevel(n) + (five ? 6 : 3), bossHp: five ? 1.6 : 1, great: five, title: five ? `Great Boss of Floor ${n}` : `Boss of Floor ${n}` };
}
const FIVE_BOSSES = ['hobgoblin', 'chieftain', 'goblinlord', 'ogrelord', 'emperor'];

// which way (x, z) lies from you, as a word: "NE", "S"... (north is -z on the map)
export function compass(fx, fz, tx, tz) {
  const a = (Math.atan2(tx - fx, -(tz - fz)) * 180) / Math.PI;
  return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][((Math.round(a / 45) % 8) + 8) % 8];
}
export const distWords = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`);

