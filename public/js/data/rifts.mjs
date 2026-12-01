// Gates: rifts torn open in the land, each with a dungeon from another world inside. Shared by the
// game, the map and the server.
//   - Every SLOT_MS (half an hour) one Gate opens somewhere out in the fields round a town (picked by the
//     clock and fixed dice, so every player in the realm sees the same Gates in the same places, and
//     the server knows them too without keeping a list).
//   - Each has a rank, F to SSS (the same letters as the Skill Stones), which sets how strong its
//     monsters are, how big its dungeon is and how long it stays open.
//   - Walk into the rift and you are inside its dungeon. Beat the boss in the last hall and the
//     Gate closes for everyone in the realm (the server keeps who closed it).
//   - If nobody closes it before its time runs out, the Gate breaks: a DUNGEON BREAK. Its monsters
//     pour out and MARCH on its town for MARCH_MINUTES, and the town sends its soldiers out to meet
//     them on the way (world/breakmarch.js). Those still standing then attack the town, the same as
//     a monster attack the keepers start (see raids.mjs). A city's guards hold its walls (its bridges stay down, so Gates breaking now and
//     then never shut a city for long); a village bars its doors and needs its players.
//   - A Guild Master can BUY an open Gate for their guild (GATE_PRICE, by rank). Then only that
//     guild's members may go in and close it; if they fail, it still breaks. Open Gates are marked
//     on the map and minimap, with their rank and who holds them.
import { placesWithPositions, naturalSample, safeZoneAt, safeRadius, WORLD_BOUNDS, CITY_R } from './world-layout.mjs';
import { raidable } from './raids.mjs';
import { startDistance } from './sites.mjs';
import { seeded } from './birth.mjs';
import { now as clockNow } from './clock.mjs';
// (the harbours are safe ground too: loaded here, before any Gate is placed, so every game and the
// server place each Gate the same way whatever else they loaded first)
import './boats.mjs';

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
export const SLOT_MS = 30 * 60 * 1000;   // a new Gate every half hour (Mohammed, 2026-11-30: 20 minutes was too often)
export const BREAK_MINUTES = 45;         // how long the monsters of a break attack the town
export const MARCH_MINUTES = 30;         // how long they march from the Gate before they reach it (Mohammed, 2026-11-30)
export const MARCH_MS = MARCH_MINUTES * 60000;
export const RIFT_FROM = 1200, RIFT_TO = 4000; // how far out from its town a Gate opens (metres)
export const RIFT_NEAR = 2500;           // the Gate itself is built while you are this close
export const EVACUATE_MS = 5 * 60 * 1000; // once its boss falls a Gate collapses: get out within this time or be thrown out hurt
export const EVAC_HURT = 0.25;           // ...losing this share of your health (never the last of it), and an unopened chest
export const RIFT_ENTER = 2.2;           // walk this close to its middle and you go in
// the Gates are counted from this moment (a fixed start, so every game numbers them the same)
const EPOCH = Date.UTC(2026, 10, 29);
// (Gate ids start here: the Gates of the old 20-minute clock had small ids, and the server still
// remembers who closed some of them, so the new ones must never share an id with those)
const ID_BASE = 100000;
// what a Guild Master pays to buy a Gate for their guild (in Copper; 1 Gold = 10000)
export const GATE_PRICE = { F: 500, E: 1000, D: 2500, C: 5000, B: 10000, A: 20000, S: 40000, SS: 70000, SSS: 100000 };
export const BUY_BEFORE_MS = 10 * 60 * 1000; // a Gate this close to breaking can't be bought any more

// the themes of the dungeons beyond (depths.mjs THEMES), and who a break sends out (raids.mjs RAIDERS)
const THEMES = ['goblin', 'slime', 'serpent', 'drake', 'warren', 'fae', 'sand'];
const BREAKERS = { goblin: 'goblins', warren: 'goblins', slime: 'slimes', serpent: 'lizardmen', drake: 'drakes', fae: 'wisps', sand: 'lizardmen' };

// The world beyond each Gate (Mohammed, 2026-11-30: Gates were far too dark, and should not all be
// the same cave). Each Gate opens onto one of these, picked by its own dice from the ones that suit
// its monsters. An `open` world has a sky over it (cliffs round its glades instead of a rock roof);
// the rest are lit halls under the ground. `light`/`ground`: the fill light from above and below,
// `sun`: a sun's strength (open worlds), `fog`/`fogD`: the haze colour and how thick it is,
// `floor`/`wall`: the colours of the ground and the cliffs, `props`: what stands about
// (world/riftworlds.js), `also`: monsters of the place that join the Gate's own (creatures.js KINDS).
export const WORLDS = {
  cave: { name: 'Torchlit Cavern', open: false, sky: '#1e1914', fog: '#2a221a', fogD: 0.01, light: '#ffe2bc', ground: '#6a5038', hemi: 2.6, floor: '#8a7660', wall: '#6a5c4e', props: 'torches', also: [] },
  forest: { name: 'Deep Forest', open: true, sky: '#9cc4b0', fog: '#8ab49c', fogD: 0.009, light: '#eaffdc', ground: '#3a4a2a', hemi: 1.3, sun: 1.8, floor: '#4a6a32', wall: '#4e5a3c', props: 'trees', also: ['wisp'] },
  ruins: { name: 'Fallen Ruins', open: true, sky: '#d8b48a', fog: '#c8a682', fogD: 0.008, light: '#ffe8c8', ground: '#5a4a3a', hemi: 1.25, sun: 2, floor: '#8a7a62', wall: '#7a6c5a', props: 'columns', also: [] },
  desert: { name: 'Burning Desert', open: true, sky: '#f0d8a0', fog: '#e8cc94', fogD: 0.007, light: '#fff2d0', ground: '#8a6a42', hemi: 1.2, sun: 2.4, floor: '#d2b06e', wall: '#b08a56', props: 'dunes', also: ['sandlizard'] },
  ice: { name: 'Frozen Waste', open: true, sky: '#cfe4f4', fog: '#c4dcee', fogD: 0.009, light: '#eef6ff', ground: '#8aa0b8', hemi: 1.3, sun: 1.6, floor: '#dfeaf2', wall: '#a8c4dc', props: 'ice', also: ['frostslime'] },
  swamp: { name: 'Mist Swamp', open: true, sky: '#8a9a7a', fog: '#7a8a6a', fogD: 0.014, light: '#e8f2d4', ground: '#4a5434', hemi: 1.9, sun: 1.4, floor: '#5e6640', wall: '#3e4630', props: 'swamp', also: ['lizard'] },
  lava: { name: 'Lava Depths', open: false, sky: '#2a0e08', fog: '#3a140a', fogD: 0.009, light: '#ffc49a', ground: '#ff6a2a', hemi: 2.4, floor: '#5a4038', wall: '#4a3430', props: 'lava', also: ['drake'] },
  // (the Tower of Ascent's own floors, see ascent.mjs floorWorld: never a Gate's world)
  // The Tower of Ascent's floors (data/ascent.mjs FLOOR_WORLDS): built halls, each with its own stone,
  // paving (`tile`) and ceiling (`roof`, coffered to match). No Gate opens onto these.
  tower_stone: { name: 'Stone Halls', open: false, sky: '#191b22', fog: '#22252e', fogD: 0.008, light: '#f2ead8', ground: '#6a6458', hemi: 2.6, floor: '#7c8490', wall: '#5c6470', roof: '#6c7480', tile: 'checker', props: 'torches', also: [] },
  tower_moss: { name: 'Overgrown Halls', open: false, sky: '#101a12', fog: '#1c2a1e', fogD: 0.009, light: '#e2f4d4', ground: '#4a5a3a', hemi: 2.5, floor: '#5e7a48', wall: '#4e5e42', roof: '#3e5236', tile: 'slabs', props: 'swamp', also: [] },
  tower_crystal: { name: 'Crystal Halls', open: false, sky: '#1a1630', fog: '#2a2448', fogD: 0.008, light: '#e8e0ff', ground: '#6a5aaa', hemi: 2.4, floor: '#6a6290', wall: '#544e7a', roof: '#7a6cb8', tile: 'stripes', props: 'crystals', also: [] },
  tower_sand: { name: 'Sandstone Tomb', open: false, sky: '#2a2010', fog: '#3a2c18', fogD: 0.008, light: '#fff0cc', ground: '#8a6a42', hemi: 2.5, floor: '#d2b06e', wall: '#b08a56', roof: '#c49a5c', tile: 'stripes', props: 'columns', also: [] },
  tower_frost: { name: 'Frost Vault', open: false, sky: '#14202c', fog: '#22323e', fogD: 0.008, light: '#eef6ff', ground: '#8aa0b8', hemi: 2.4, floor: '#dfeaf2', wall: '#a8c4dc', roof: '#bcd8ec', tile: 'slabs', props: 'ice', also: [] },
  tower_lava: { name: 'Ember Forge', open: false, sky: '#2a0e08', fog: '#3a140a', fogD: 0.009, light: '#ffc49a', ground: '#ff6a2a', hemi: 2.4, floor: '#5a4038', wall: '#4a3430', roof: '#6a3a28', tile: 'checker', props: 'lava', also: [] },
  tower_shadow: { name: 'Shadow Keep', open: false, sky: '#0c0a16', fog: '#161226', fogD: 0.01, light: '#d8ccff', ground: '#4a3e7a', hemi: 2.8, floor: '#4a4666', wall: '#34304e', roof: '#2e2a48', tile: 'checker', props: 'torches', also: [] },
  tower_gold: { name: 'Golden Sanctum', open: false, sky: '#2a2412', fog: '#3a321c', fogD: 0.007, light: '#fff6dc', ground: '#a88a4a', hemi: 2.5, floor: '#e8dcc0', wall: '#c8a860', roof: '#d8b860', tile: 'checker', props: 'columns', also: [] },
  crystal: { name: 'Crystal Halls', open: false, sky: '#1a1630', fog: '#2a2448', fogD: 0.008, light: '#e8e0ff', ground: '#6a5aaa', hemi: 2.4, floor: '#6a6290', wall: '#544e7a', props: 'crystals', also: [] },
};
// the worlds that suit each theme's monsters (a goblin Gate never opens onto a frozen waste)
const THEME_WORLDS = {
  goblin: ['cave', 'forest', 'ruins'], warren: ['cave', 'ruins', 'lava'], slime: ['ice', 'swamp', 'cave'],
  serpent: ['swamp', 'forest', 'ruins'], drake: ['lava', 'ruins', 'desert'], fae: ['forest', 'crystal', 'ice'], sand: ['desert', 'ruins'],
};
// (its own dice, so adding worlds never moved any Gate's place, rank or monsters)
const worldOf = (id, theme) => { const w = THEME_WORLDS[theme] || ['cave']; return w[Math.floor(seeded(`world${id}`)() * w.length)]; };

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
    const s = naturalSample(x, z, tmp);
    if (s.h < s.water + 0.6 || s.lake || s.forest > 0.7) continue; // (dry, open ground: not in a lake or a thick wood)
    if (safeZoneAt(x, z)) continue;
    if (towns().some((p) => Math.hypot(p.x - x, p.z - z) < (p.city ? CITY_R + 400 : 500))) continue;
    // (a steep slope is no place for a Gate)
    const e = naturalSample(x + 3, z, {}).h, n = naturalSample(x, z + 3, {}).h;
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
// The Gates of one slot (the n-th SLOT_MS since EPOCH): one Gate (a list, so a slot where no spot
// could be found is simply empty). Each roll has its own dice, so a spot that one game finds a little
// different (a plot levelled there) never changes the rest. If there is no room round the first town
// picked, a second one is tried.
export function slotRifts(slot) {
  if (slotCache.has(slot)) return slotCache.get(slot);
  const out = [];
  const rnd = seeded(slot * 7919 + 15485863);
  const towns2 = [pickTown(rnd()), pickTown(rnd())];
  const rankRoll = rnd(), theme = THEMES[Math.floor(rnd() * THEMES.length)], lvRoll = rnd(), delay = rnd();
  let town = null, at = null;
  for (let k = 0; k < towns2.length && !at; k++) { town = towns2[k]; at = spotNear(town, seeded(slot * 104729 + k * 31 + 7)); }
  if (at) {
    const rank = rollRank(at.x, at.z, rankRoll);
    const R = RANK[rank];
    const opens = EPOCH + slot * SLOT_MS + Math.floor(delay * SLOT_MS * 0.1); // (not on the stroke of the half hour, but never much after it, so they come about half an hour apart)
    out.push({
      id: ID_BASE + slot * 4, rank, theme, world: worldOf(ID_BASE + slot * 4, theme), x: at.x, z: at.z, y: at.y,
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
export function riftsAround(now = clockNow(), back = 0) {
  const out = [];
  for (let s = slotOf(now - LONGEST - back); s <= slotOf(now); s++) for (const g of slotRifts(s)) if (g.opens <= now && g.breaks > now - back) out.push(g);
  return out;
}
export const riftById = (id, now = clockNow()) => Number(id) >= ID_BASE && slotRifts(Math.floor((Number(id) - ID_BASE) / 4)).find((g) => g.id === Number(id) && g.opens <= now + 60000) || null;
export const riftOpen = (g, cleared, now = clockNow()) => !!g && g.opens <= now && g.breaks > now && !cleared?.[g.id];
export const riftName = (g) => `${g.rank}-Rank Gate`;

// Buying a Gate for a guild. `owners`: { id: { guild, name } } (the guild's id and name).
// May `guild` ({ id, name, mine }: the buyer's guild, `mine` when they are its Guild Master) buy `g`?
export function canBuy(g, cleared, owners, guild, now = clockNow()) {
  if (!g || !riftOpen(g, cleared, now)) return { error: 'That Gate is not open.' };
  if (owners?.[g.id]) return { error: `The guild ${owners[g.id].name} has already bought that Gate.` };
  if (!guild) return { error: 'Only a guild can buy a Gate. Found or join one first.' };
  if (!guild.mine) return { error: 'Only your Guild Master can buy a Gate for the guild.' };
  if (g.breaks - now < BUY_BEFORE_MS) return { error: 'That Gate is about to break: it is too late to buy it.' };
  return { ok: true, price: GATE_PRICE[g.rank] };
}
// may a player of guild `guildId` (null: none) go into `g`?
export const mayEnter = (g, owners, guildId) => !owners?.[g.id] || owners[g.id].guild === guildId;

// what is inside: a dungeon like a cave's depths (see depths.mjs caveLayout), built from the Gate
export const riftCave = (g) => ({
  id: `rift${g.id}`, index: 400 + (g.id % 97), rift: g.id, theme: g.theme, world: g.world, size: RANK[g.rank].size, dungeon: RANK[g.rank].hard,
  level: g.level, danger: Math.round(g.level / (RANK[g.rank].hard ? 0.9 : 0.7)), name: `${riftName(g)}: ${WORLDS[g.world]?.name || 'Cavern'} (Lv ${RANK[g.rank].lv[0]}-${RANK[g.rank].lv[1]})`,
  place: { id: `rift${g.id}`, x: g.x, z: g.z },
});

// The dungeon break a Gate makes when it is not closed in time: a monster attack on its town (the
// same shape as raids.mjs). Its id stays clear of the keepers' attacks (they count up from 1).
export const BREAK_ID = 1e9;
export const breakRaid = (g) => ({
  id: BREAK_ID + g.id, rift: g.id, rank: g.rank, place: g.town, placeName: g.townName, city: g.townCity,
  raiders: g.raiders, n: RANK[g.rank].out, level: g.level, at: g.breaks + MARCH_MS, until: g.breaks + MARCH_MS + BREAK_MINUTES * 60000, by: 'Dungeon Break', bridges: false,
});
// the breaks whose monsters have reached their town, still going on or talked about (`cleared`: the
// Gates closed in time, by id)
export function breakRaids(cleared, now = clockNow(), newsMs = 2 * 3600 * 1000) {
  return riftsAround(now, MARCH_MS + BREAK_MINUTES * 60000 + newsMs).filter((g) => g.breaks + MARCH_MS <= now && !cleared?.[g.id]).map(breakRaid);
}

// A break on the march: where its monsters are now, on the straight way from the Gate to the edge of
// their town (`t`: how far along, 0 to 1), or null when it isn't marching
export function marchAt(g, now = clockNow()) {
  if (!g || now < g.breaks || now >= g.breaks + MARCH_MS) return null;
  const town = towns().find((p) => p.id === g.town);
  if (!town) return null;
  const dx = g.x - town.x, dz = g.z - town.z, d = Math.hypot(dx, dz) || 1;
  const edge = safeRadius(town) + (town.city ? 52 : 30); // (they stop outside a city's moat, or a village's safe ground: the band spreads 22 m round this, breakmarch.js BAND_R)
  const ex = town.x + (dx / d) * edge, ez = town.z + (dz / d) * edge;
  const t = (now - g.breaks) / MARCH_MS;
  return { x: g.x + (ex - g.x) * t, z: g.z + (ez - g.z) * t, t, town, heading: Math.atan2(ex - g.x, ez - g.z) };
}
// how many soldiers a town sends out to meet a break
export const SOLDIERS = (city) => (city ? 10 : 5);

// a rough way from a town to a Gate, for the notices ("3.2 km north-east of Millcross")
const DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
export function riftWhere(g) {
  const t = towns().find((p) => p.id === g.town);
  if (!t) return '';
  const dx = g.x - t.x, dz = g.z - t.z;
  const dir = DIRS[(Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) + 8) % 8]; // (+z is south)
  return `${(Math.hypot(dx, dz) / 1000).toFixed(1)} km ${dir} of ${t.name}`;
}
// the same from you, for the news ("5.1 km south of you"); nothing when your spot is not known
export function fromYou(g, me) {
  if (!me || !Number.isFinite(me.x) || !Number.isFinite(me.z)) return '';
  const dx = g.x - me.x, dz = g.z - me.z, d = Math.hypot(dx, dz);
  if (d < 60) return 'right beside you';
  const dir = DIRS[(Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) + 8) % 8];
  return `${d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`} ${dir} of you`;
}
const both = (g, me) => { const y = fromYou(g, me); return `${riftWhere(g)}${y ? ` (${y})` : ''}`; };
export const timeLeft = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
export const openText = (g, now = clockNow(), me = null) => `🌀 A ${riftName(g)} has opened ${both(g, me)}! Inside: ${WORLDS[g.world]?.name || 'a cavern'}. Its monsters are Lv ${RANK[g.rank].lv[0]}-${RANK[g.rank].lv[1]}. Close it within ${timeLeft(g.breaks - now)} or it breaks.`;
export const breakText = (g, me = null) => `💥 Dungeon Break! The ${riftName(g)} ${both(g, me)} has broken. Its monsters are marching on ${g.townName} and reach it in ${MARCH_MINUTES} minutes. Soldiers ride out of ${g.townName} to meet them: help them, and fewer will reach the town.`;
export const boughtText = (g, guild, me = null) => `🏴 The guild ${guild} has bought the ${riftName(g)} ${both(g, me)}. Only its members may go in.`;
export const closedText = (g, by) => `✨ The ${riftName(g)} ${riftWhere(g)} was closed${by ? ` by ${by}` : ''}.`;
// what a clear is worth: a share of a level's EXP at the Gate's level (on top of the boss and chest)
export const CLEAR_EXP = (ri) => 0.25 + ri * 0.05;
