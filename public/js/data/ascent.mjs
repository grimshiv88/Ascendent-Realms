// The Tower of Ascent: an endless tower outside the Central City. Shared by the game (the tower,
// the floors, the window) and the server (who may start where, and the climbers' board).
//
// Its Trial Hall is one great round room at the foot of the tower. A climb starts at the Climbing
// Stone inside the door: the door is sealed behind you and the first floor's foes come. Beat them
// all and the Stair of Light opens in the middle of the hall; step into it and you rise to the
// next floor, where stronger foes are waiting. There is no last floor: every floor is harder than
// the one below it. Every 10th floor has a Floor Keeper, a boss, and beating it is a checkpoint:
// next time you may start just above it. Falling in the tower ends the climb but costs no life:
// you are carried out to the door. Leaving the tower (at the Climbing Stone) ends it too.
//
// The highest floor each climber has reached goes on the Climbers' Board for the whole realm.
import { placesWithPositions, addClearing, CITY_R } from './world-layout.mjs';

export const ASCENT_NAME = 'Tower of Ascent';
// where it stands: this far from the Central City's middle, at this angle (x = sin a, z = cos a;
// 0 is south): out on open ground north-west of the walls, between the north and west roads
export const ASCENT = { city: 'central', a: (225 * Math.PI) / 180, r: CITY_R + 200 };
export const HALL_R = 18;      // the Trial Hall's floor, from the middle to the foot of its wall
export const WALL_T = 2.5;     // how thick the tower's wall is
export const TOWER_R = HALL_R + WALL_T; // the tower's outside at its foot
export const HALL_H = 14;      // the hall's ceiling
export const DOOR = 2.6;       // half the door's width
export const DOOR_H = 8;       // the door's height
export const STAIR_R = 2.6;    // the Stair of Light, in the middle of the hall
export const GROUNDS_R = 70;   // its grounds belong to everyone (no land for sale)

export const CHECKPOINT_EVERY = 10; // a Floor Keeper on every 10th floor; beating it is a checkpoint
export const CHEST_EVERY = 5;       // a chest on every 5th floor, the first time you clear it
export const MIN_FLOOR_MS = 2500;   // nobody clears a floor faster than this (the server checks it;
                                    // the game waits a little longer before it counts a floor cleared)
export const RUN_IDLE_MS = 30 * 60 * 1000; // a climb nobody has moved on for this long is over

export function ascentPlace() {
  const city = placesWithPositions().find((p) => p.id === ASCENT.city);
  if (!city) return null;
  return { x: city.x + Math.sin(ASCENT.a) * ASCENT.r, z: city.z + Math.cos(ASCENT.a) * ASCENT.r };
}
{ const at = ascentPlace(); if (at) addClearing({ ...at, r: GROUNDS_R }); } // (no trees on its grounds)
export const nearAscent = (x, z, r = GROUNDS_R, at = ascentPlace()) => !!at && Math.hypot(x - at.x, z - at.z) < r;

// ---------- the floors ----------
// how strong a floor's foes are: level 1 on the first floor, 3 more on every floor after (Floor 100
// is level 298, Floor 334 level 1000), and on past that for as long as anyone can climb
export const floorLevel = (n) => 1 + 3 * (Math.max(1, n) - 1);
export const isKeeperFloor = (n) => n % CHECKPOINT_EVERY === 0;
// the foes of each stretch of floors, weaker kinds first; the Keeper of each stretch
const STRETCHES = [
  { to: 9, kinds: ['goblin', 'slime', 'goblin'], keeper: 'hobgoblin' },
  { to: 19, kinds: ['hobgoblin', 'lizard', 'goblin'], keeper: 'chieftain' },
  { to: 39, kinds: ['chieftain', 'serpent', 'sandlizard', 'hobgoblin'], keeper: 'goblinlord' },
  { to: 69, kinds: ['goblinlord', 'frostslime', 'chieftain', 'drake'], keeper: 'ogrelord' },
  { to: 99, kinds: ['ogrelord', 'drake', 'goblinlord'], keeper: 'emperor' },
  { to: Infinity, kinds: ['emperor', 'drake', 'ogrelord'], keeper: 'emperor' },
];
const stretchOf = (n) => STRETCHES.find((s) => n <= s.to);
// What waits on floor n: the foes ([kind, level]) and, every 10th floor, its Keeper
export function floorPlan(n) {
  const S = stretchOf(n), level = floorLevel(n);
  const count = Math.min(8, 2 + Math.floor((n - 1) / 3));
  const keeper = isKeeperFloor(n);
  const foes = [];
  for (let i = 0; i < (keeper ? Math.ceil(count / 2) : count); i++) foes.push([S.kinds[(n + i) % S.kinds.length], level]);
  return { n, level, foes, keeper: keeper ? [S.keeper, level + 5] : null };
}
// coins for clearing floor n (Copper)
export const floorCoins = (n) => 5 + 2 * n;
// the highest checkpoint a best floor gives, and the floors you may start a climb on
export const checkpointOf = (best) => Math.floor(Math.max(0, best) / CHECKPOINT_EVERY) * CHECKPOINT_EVERY;
export function startFloors(best) {
  const out = [1];
  for (let f = CHECKPOINT_EVERY; f <= checkpointOf(best); f += CHECKPOINT_EVERY) out.push(f + 1);
  return out;
}
export const canStartAt = (from, best) => startFloors(best).includes(from);

// The colours of the Trial Hall change as you rise, one for each stretch of 10 floors
export const HALL_TINTS = ['#ffb860', '#7ad0ff', '#9aff8a', '#d89aff', '#ff6a5a', '#ffe27a', '#7affe0', '#ff8ad8'];
export const hallTint = (n) => HALL_TINTS[Math.floor((Math.max(1, n) - 1) / CHECKPOINT_EVERY) % HALL_TINTS.length];

export const ASCENT_RULES = 'Beat every foe on a floor and the Stair of Light opens: step into it to rise. Each floor is harder than the last, without end. Every 10th floor has a Floor Keeper; beat it and you may start your next climb just above it. A chest waits on every 5th floor the first time you clear it. If you fall in the tower you lose no life: you are carried out to the door, and the climb is over.';
