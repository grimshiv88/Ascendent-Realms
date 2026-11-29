// Gates: rifts torn open in the land, each with a dungeon from another world inside. Shared by the
// game, the map and the server.
//   - Every SLOT_MS one or two Gates open somewhere out in the fields round a town (picked by the
//     clock and fixed dice, so every player in the realm sees the same Gates in the same places, and
//     the server knows them too without keeping a list).
//   - Each has a rank, F to SSS (the same letters as the Skill Stones), which sets how strong its
//     monsters are, how big its dungeon is and how long it stays open.
//   - Walk into the rift and you are inside its dungeon. Beat the boss in the last hall and the
//     Gate closes for everyone in the realm (the server keeps who closed it).
//   - If nobody closes it before its time runs out, the Gate breaks: a DUNGEON BREAK. Its monsters
//     pour out and attack the nearest town, the same as a monster attack the keepers start (see
//     raids.mjs). A city's guards hold its walls (its bridges stay down, so Gates breaking now and
//     then never shut a city for long); a village bars its doors and needs its players.
import { placesWithPositions, sample, safeZoneAt, WORLD_BOUNDS, CITY_R } from './world-layout.mjs';
import { raidable } from './raids.mjs';
import { startDistance } from './sites.mjs';
import { seeded } from './birth.mjs';

export const RIFT_RANKS = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS'];
// each rank: its monsters' levels, how long it stays open (minutes), its dungeon's size (depths.mjs
// SIZES) and whether it is a hard one (chasms, traps, secret rooms), how many monsters a break sends
// out, and the colour of its light
export const RANK = {
  F: { lv: [1, 12], open: 120, size: 'small', hard: false, out: 5, colour: '#8ad0ff' },
  E: { lv: [10, 30], open: 120, size: 'small', hard: false, out: 7, colour: '#5ae0a0' },
  D: { lv: [28, 60], open: 100, size: 'medium', hard: false, out: 10, colour: '#c8e05a' },
  C: { lv: [55, 100], open: 100, size: 'medium', hard: true, out: 14, colour: '#ffd04a' },
  B: { lv: [95, 160], open: 90, size: 'deep', hard: true, out: 18, colour: '#ff9a3a' },
  A: { lv: [150, 250], open: 90, size: 'deep', hard: true, out: 24, colour: '#ff5a3a' },
  S: { lv: [240, 400], open: 75, size: 'great', hard: true, out: 30, colour: '#ff3a8a' },
  SS: { lv: [380, 650], open: 75, size: 'great', hard: true, out: 35, colour: '#c84aff' },
  SSS: { lv: [620, 1000], open: 75, size: 'great', hard: true, out: 40, colour: '#ffffff' },
};
export const SLOT_MS = 20 * 60 * 1000;   // a new lot of Gates every 20 minutes (one, now and then two)
export const BREAK_MINUTES = 45;         // how long the monsters of a break attack the town
export const RIFT_FROM = 1200, RIFT_TO = 4000; // how far out from its town a Gate opens (metres)
export const RIFT_NEAR = 2500;           // the Gate itself is built while you are this close
export const RIFT_ENTER = 2.2;           // walk this close to its middle and you go in
// the Gates are counted from this moment (a fixed start, so every game numbers them the same)
const EPOCH = Date.UTC(2026, 10, 29);

// the themes of the dungeons beyond (depths.mjs THEMES), and who a break sends out (raids.mjs RAIDERS)
const THEMES = ['goblin', 'slime', 'serpent', 'drake', 'warren', 'fae', 'sand'];
const BREAKERS = { goblin: 'goblins', warren: 'goblins', slime: 'slimes', serpent: 'lizardmen', drake: 'drakes', fae: 'wisps', sand: 'lizardmen' };

const towns = (() => { let t = null; return () => (t ||= placesWithPositions().filter(raidable)); })();
// which town a Gate opens by: any of them, but the ones nearer Central City (where most players
// are) more often: weight 1 at Central City, 1/2 at 20 km, 1/4 at 60 km
const weights = (() => { let w = null; return () => (w ||= towns().map((p) => 1 / (1 + Math.hypot(p.x, p.z) / 20000))); })();
function pickTown(r) {
  const w = weights(), total = w.reduce((a, b) => a + b, 0);
  let k = r * total;
  for (let i = 0; i < w.length; i++) { k -= w[i]; if (k <= 0) return towns()[i]; }
  return towns()[towns().length - 1];
}
const tmp = {};

// where a Gate can open: dry land out in the fields, clear of every town's safe ground
function spotNear(town, rnd) {
  for (let k = 0; k < 40; k++) {
    const a = rnd() * Math.PI * 2, r = RIFT_FROM + rnd() * (RIFT_TO - RIFT_FROM);
    const x = town.x + Math.cos(a) * r, z = town.z + Math.sin(a) * r;
    if (x < WORLD_BOUNDS.minX + 500 || x > WORLD_BOUNDS.maxX - 500 || z < WORLD_BOUNDS.minZ + 500 || z > WORLD_BOUNDS.maxZ - 500) continue;
    const s = sample(x, z, tmp);
    if (s.h < s.water + 0.6 || s.lake || s.forest > 0.7) continue; // (dry, open ground: not in a lake or a thick wood)
    if (safeZoneAt(x, z)) continue;
    if (towns().some((p) => Math.hypot(p.x - x, p.z - z) < (p.city ? CITY_R + 400 : 500))) continue;
    // (a steep slope is no place for a Gate)
    const e = sample(x + 3, z, {}).h, n = sample(x, z + 3, {}).h;
    if (Math.abs(e - s.h) > 1.6 || Math.abs(n - s.h) > 1.6) continue;
    return { x, z, y: s.h };
  }
  return null;
}

// the rank: mostly what the land round it is like (by how far it is from where everyone starts, so
// every game and the server agree), now and then far stronger
function rollRank(x, z, r) {
  const danger = 2 + startDistance(x, z) * 0.0015;
  let i = 0;
  while (i < RIFT_RANKS.length - 1 && RANK[RIFT_RANKS[i + 1]].lv[0] <= danger) i++;
  i += r < 0.62 ? 0 : r < 0.86 ? 1 : r < 0.96 ? 2 : r < 0.993 ? 3 : 5;
  return RIFT_RANKS[Math.min(RIFT_RANKS.length - 1, i)];
}

const slotCache = new Map();
// The Gates of one slot (the n-th SLOT_MS since EPOCH). Each roll has its own dice, so a spot that
// one game finds a little different (a plot levelled there) never changes the rest.
export function slotRifts(slot) {
  if (slotCache.has(slot)) return slotCache.get(slot);
  const out = [];
  const count = seeded(slot * 7919 + 104729)() < 0.75 ? 1 : 2;
  for (let k = 0; k < count; k++) {
    const rnd = seeded(slot * 7919 + k * 131 + 15485863);
    const town = pickTown(rnd());
    const rankRoll = rnd(), theme = THEMES[Math.floor(rnd() * THEMES.length)], lvRoll = rnd(), delay = rnd();
    const at = spotNear(town, seeded(slot * 104729 + k * 31 + 7));
    if (!at) continue;
    const rank = rollRank(at.x, at.z, rankRoll);
    const R = RANK[rank];
    const opens = EPOCH + slot * SLOT_MS + Math.floor(delay * SLOT_MS * 0.5); // (not all on the stroke of the slot)
    out.push({
      id: slot * 4 + k, rank, theme, x: at.x, z: at.z, y: at.y,
      level: Math.round(R.lv[0] + (R.lv[1] - R.lv[0]) * lvRoll),
      opens, breaks: opens + R.open * 60000,
      town: town.id, townName: town.name, townCity: !!town.city,
      raiders: R.out >= 30 && (theme === 'goblin' || theme === 'warren') ? 'ogres' : BREAKERS[theme],
    });
  }
  if (slotCache.size > 400) slotCache.clear();
  slotCache.set(slot, out);
  return out;
}

const slotOf = (t) => Math.floor((t - EPOCH) / SLOT_MS);
const LONGEST = Math.max(...Object.values(RANK).map((r) => r.open)) * 60000 + SLOT_MS;
// Every Gate that had opened by `now` and broke no more than `back` ms ago (open ones and fresh breaks)
export function riftsAround(now = Date.now(), back = 0) {
  const out = [];
  for (let s = slotOf(now - LONGEST - back); s <= slotOf(now); s++) for (const g of slotRifts(s)) if (g.opens <= now && g.breaks > now - back) out.push(g);
  return out;
}
export const riftById = (id, now = Date.now()) => slotRifts(Math.floor(Number(id) / 4)).find((g) => g.id === Number(id) && g.opens <= now + 60000) || null;
export const riftOpen = (g, cleared, now = Date.now()) => !!g && g.opens <= now && g.breaks > now && !cleared?.[g.id];
export const riftName = (g) => `${g.rank}-Rank Gate`;

// what is inside: a dungeon like a cave's depths (see depths.mjs caveLayout), built from the Gate
export const riftCave = (g) => ({
  id: `rift${g.id}`, index: 400 + (g.id % 97), rift: g.id, theme: g.theme, size: RANK[g.rank].size, dungeon: RANK[g.rank].hard,
  level: g.level, danger: Math.round(g.level / (RANK[g.rank].hard ? 0.9 : 0.7)), name: `${riftName(g)} (Lv ${RANK[g.rank].lv[0]}-${RANK[g.rank].lv[1]})`,
  place: { id: `rift${g.id}`, x: g.x, z: g.z },
});

// The dungeon break a Gate makes when it is not closed in time: a monster attack on its town (the
// same shape as raids.mjs). Its id stays clear of the keepers' attacks (they count up from 1).
export const BREAK_ID = 1e9;
export const breakRaid = (g) => ({
  id: BREAK_ID + g.id, rift: g.id, rank: g.rank, place: g.town, placeName: g.townName, city: g.townCity,
  raiders: g.raiders, n: RANK[g.rank].out, level: g.level, at: g.breaks, until: g.breaks + BREAK_MINUTES * 60000, by: 'Dungeon Break', bridges: false,
});
// the breaks still going on or talked about (`cleared`: the Gates closed in time, by id)
export function breakRaids(cleared, now = Date.now(), newsMs = 2 * 3600 * 1000) {
  return riftsAround(now, BREAK_MINUTES * 60000 + newsMs).filter((g) => g.breaks <= now && !cleared?.[g.id]).map(breakRaid);
}

// a rough way from a town to a Gate, for the notices ("3.2 km north-east of Millcross")
const DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
export function riftWhere(g) {
  const t = towns().find((p) => p.id === g.town);
  if (!t) return '';
  const dx = g.x - t.x, dz = g.z - t.z;
  const dir = DIRS[(Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) + 8) % 8]; // (+z is south)
  return `${(Math.hypot(dx, dz) / 1000).toFixed(1)} km ${dir} of ${t.name}`;
}
export const timeLeft = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
export const openText = (g, now = Date.now()) => `🌀 A ${riftName(g)} has opened ${riftWhere(g)}! Its monsters are Lv ${RANK[g.rank].lv[0]}-${RANK[g.rank].lv[1]}. Close it within ${timeLeft(g.breaks - now)} or it breaks.`;
export const breakText = (g) => `💥 Dungeon Break! The ${riftName(g)} ${riftWhere(g)} has broken. Its monsters are attacking ${g.townName}!`;
export const closedText = (g, by) => `✨ The ${riftName(g)} ${riftWhere(g)} was closed${by ? ` by ${by}` : ''}.`;
// what a clear is worth: a share of a level's EXP at the Gate's level (on top of the boss and chest)
export const CLEAR_EXP = (ri) => 0.25 + ri * 0.05;
