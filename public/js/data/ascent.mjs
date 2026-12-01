// The Tower of Ascent: an endless tower outside the Central City. Shared by the game (the tower,
// the floors, the window) and the server (who may start where, and the climbers' board).
//
// Guards stand at its door. Inside, the ground floor is the Lobby: a potion shop, a forge, a kitchen
// and a supply stall round its walls, climbers resting between them, and the Teleporter in the
// middle. No animal may enter the tower: mounts and pets wait outside.
// Every floor is a whole land of its own, kilometres across, far bigger than the tower looks from
// outside (data/floorlands.mjs, world/floorland.js): a town in the middle, forests, hills, a river
// and a lake, creatures in four strengths, and a boss room somewhere out in it that each climber
// has to find. Its Floor Boss guards the Rising Gate: step into it and you are taken to the next
// floor, whose creatures are stronger. Every 5th floor's boss is a Great Boss.
// Beating a Floor Boss is a checkpoint: the Teleporter takes you to Floor 1, or to the floor just
// above any boss you have beaten (stopped on Floor 78: next time you start on Floor 76).
// Climbers on the same floor meet the same monsters and the same boss, and can clear it as a team.
// There is no last floor. Falling below Floor 10 costs no life and none of your things: you wake in
// the Lobby (from Floor 10 up a fall costs a life, as anywhere else).
//
// The highest floor each climber has cleared goes on the Climbers' Board for the whole realm.
import { placesWithPositions, addClearing, addSafeZone, CITY_R } from './world-layout.mjs';

export const ASCENT_NAME = 'Tower of Ascent';
// where it stands: this far from the Central City's middle, at this angle (x = sin a, z = cos a;
// 0 is south): out on open ground north-west of the walls, between the north and west roads
export const ASCENT = { city: 'central', a: (225 * Math.PI) / 180, r: CITY_R + 200 };
export const HALL_R = 26;      // the Lobby's floor, from the middle to the foot of its wall
export const WALL_T = 2.5;     // how thick the tower's wall is
export const TOWER_R = HALL_R + WALL_T; // the tower's outside at its foot
export const HALL_H = 14;      // the hall's ceiling
export const DOOR = 2.6;       // half the door's width
export const DOOR_H = 8;       // the door's height
export const STAIR_R = 2.6;    // the Teleporter, in the middle of the Lobby
export const GROUNDS_R = 70;   // its grounds belong to everyone (no land for sale)

export const SAFE_R = 60;      // its guards keep monsters this far from the tower (a safe zone)
export const BOSS_EVERY = 5;        // a Floor Boss on every 5th floor: its Rising Gate is sealed until it falls, and beating it is a checkpoint
export const MIN_FLOOR_MS = 2500;   // nobody clears a floor faster than this (the server checks it)
export const RUN_IDLE_MS = 12 * 60 * 60 * 1000; // a climb nobody has moved on for this long is over (a floor is a whole land now: exploring one takes hours)
export const FALL_COSTS_LIFE = 10; // falling on this floor or higher costs one of your lives, as anywhere else (below it, none)

let place; // (worked out once: every monster near the tower asks where it stands, each step it takes)
export function ascentPlace() {
  if (place !== undefined) return place;
  const city = placesWithPositions().find((p) => p.id === ASCENT.city);
  return (place = city ? { x: city.x + Math.sin(ASCENT.a) * ASCENT.r, z: city.z + Math.cos(ASCENT.a) * ASCENT.r } : null);
}
{ const at = ascentPlace(); if (at) { addClearing({ ...at, r: GROUNDS_R }); addSafeZone({ id: 'ascent', name: ASCENT_NAME, ...at, r: SAFE_R }); } } // (no trees on its grounds, no monsters at its door)
// The Lobby's stalls (data/items.mjs MARKETS), and where each stands round the wall: `a` is its
// angle from the door, clockwise seen from above
export const LOBBY_STALLS = [
  { id: 'tower_potions', a: 72 }, { id: 'tower_forge', a: 108 }, { id: 'tower_kitchen', a: 180 }, { id: 'tower_armoury', a: -108 }, { id: 'tower_outfitter', a: -72 },
];
export const nearAscent = (x, z, r = GROUNDS_R, at = ascentPlace()) => !!at && Math.hypot(x - at.x, z - at.z) < r;
// inside the tower's walls (and its doorway): where no animal or wild monster may step
export const inTower = (x, z) => nearAscent(x, z, TOWER_R + 2);

// ---------- the floors ----------
// how strong a floor's monsters are: level 1 on the first floor, 3 more on every floor after (Floor 100
// is level 298, Floor 334 level 1000), and on past that for as long as anyone can climb
export const floorLevel = (n) => 1 + 3 * (Math.max(1, n) - 1);
export const isBossFloor = (n) => n % BOSS_EVERY === 0;
// coins for clearing floor n (Copper)
export const floorCoins = (n) => 5 + 2 * n;
// The Teleporter takes you to Floor 1, or to the floor just above any Floor Boss you have beaten
// (`best`: the highest floor you have cleared), or back to the floor you were last on (`last`): the
// one you fell on or left, even in the middle of a set of five
export const checkpointOf = (best) => Math.floor(Math.max(0, best || 0) / BOSS_EVERY) * BOSS_EVERY;
// (nobody was last on a floor more than one above their best)
export const lastFloor = (best, last) => (Number.isInteger(last) && last >= 1 && last <= (best || 0) + 1 ? last : 0);
export function startFloors(best, last) {
  const out = [1];
  for (let f = BOSS_EVERY; f <= checkpointOf(best); f += BOSS_EVERY) out.push(f + 1);
  const l = lastFloor(best, last);
  if (l && !out.includes(l)) out.push(l);
  return out.sort((a, b) => a - b);
}
export const canStartAt = (from, best, last) => Number.isInteger(from) && from >= 1 && (((from - 1) % BOSS_EVERY === 0 && from - 1 <= checkpointOf(best)) || from === lastFloor(best, last));

// The design of the floors changes every 5 floors (data/rifts.mjs WORLDS, the tower_ ones): each
// stands for a set of lands (data/floorlands.mjs THEMES), so Floors 1-5 are green woods, 6-10 moss
// and marsh, and so on.
const FLOOR_WORLDS = ['tower_stone', 'tower_moss', 'tower_crystal', 'tower_sand', 'tower_frost', 'tower_lava', 'tower_shadow', 'tower_gold'];
export const floorWorld = (n) => FLOOR_WORLDS[Math.floor((Math.max(1, n) - 1) / BOSS_EVERY) % FLOOR_WORLDS.length];
// A floor as the game knows it (world/floorland.js builds its land, world.js goes down into it like a cave's depths)
export const floorCave = (n) => ({
  id: `ascent${n}`, tower: n, theme: 'goblin', world: floorWorld(n), size: 'deep', dungeon: true, level: floorLevel(n),
  name: `${ASCENT_NAME} · Floor ${n}`,
});

// What a floor's chest does when it is opened. Some are traps: they bite (this share of your HP).
export const FAKE_CHEST = { chance: 0.4, hurt: 0.18 };
// a real one's coins (Copper): far more the first time you climb that floor
export const chestCoins = (n, first) => floorCoins(n) * (first ? 4 : 1);

export const ASCENT_RULES = 'Every floor of the tower is a whole land, kilometres across, with forests, hills, a river and a lake, and mountains round its edge. You arrive in its town, a safe place with stalls and guards; the red light in the town square takes you back down to the Lobby. Out in the land, creatures roam in four strengths (Common, Bronze, Crimson and Elite), stronger the further you go from the town. Somewhere out there is the boss room, marked nowhere: find it, beat its Floor Boss, and step into the green Rising Gate behind it to reach the next floor. Every 5th floor\'s boss is a great one, and beating it is a checkpoint you can start from next time. Chests lie hidden about the land (some bite), and trap plates guard the way to the boss room. Below Floor 10 a fall costs you no life and none of your things: you wake here in the Lobby. From Floor 10 up, a fall costs a life as it does anywhere else.';
