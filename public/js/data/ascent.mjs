// The Tower of Ascent: an endless tower outside the Central City. Shared by the game (the tower,
// the floors, the window) and the server (who may start where, and the climbers' board).
//
// Guards stand at its door. Inside, the ground floor is the Lobby: a potion shop, a forge, a kitchen
// and a supply stall round its walls, climbers resting between them, and the Teleporter in the
// middle. No animal may enter the tower: mounts and pets wait outside.
// Every floor is a maze of its own, far bigger than the tower looks from outside and closed off from
// the others (nobody sees the floors above): wide passages, great halls, traps in the floor, chasms
// to jump, dead ends, and chests, some of them traps. Somewhere in it is the Rising Gate: step into
// it and you are taken to the next floor, whose monsters are stronger. Every 5th floor has a Floor
// Boss in a hall at the end of its maze, and its Rising Gate stays sealed until the boss is beaten.
// Beating a Floor Boss is a checkpoint: the Teleporter takes you to Floor 1, or to the floor just
// above any boss you have beaten (stopped on Floor 78: next time you start on Floor 76).
// Climbers on the same floor meet the same monsters and the same boss, and can clear it as a team.
// There is no last floor. Falling in the tower costs no life and none of your things: you wake in
// the Lobby.
//
// The highest floor each climber has cleared goes on the Climbers' Board for the whole realm.
import { placesWithPositions, addClearing, addSafeZone, DEPTHS_X, CITY_R } from './world-layout.mjs';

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
export const RUN_IDLE_MS = 30 * 60 * 1000; // a climb nobody has moved on for this long is over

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
// the monsters of each stretch of floors, weaker kinds first; the Floor Boss of each stretch
const STRETCHES = [
  { to: 9, kinds: ['goblin', 'slime', 'goblin'], boss: 'hobgoblin' },
  { to: 19, kinds: ['hobgoblin', 'lizard', 'goblin'], boss: 'chieftain' },
  { to: 39, kinds: ['chieftain', 'serpent', 'sandlizard', 'hobgoblin'], boss: 'goblinlord' },
  { to: 69, kinds: ['goblinlord', 'frostslime', 'chieftain', 'drake'], boss: 'ogrelord' },
  { to: 99, kinds: ['ogrelord', 'drake', 'goblinlord'], boss: 'emperor' },
  { to: Infinity, kinds: ['emperor', 'drake', 'ogrelord'], boss: 'emperor' },
];
const stretchOf = (n) => STRETCHES.find((s) => n <= s.to);
// What waits on floor n: its monsters ([kind, level], more of them the higher you go; fewer on a
// boss floor, where the Floor Boss waits too)
export function floorPlan(n) {
  const S = stretchOf(n), level = floorLevel(n), boss = isBossFloor(n);
  const count = Math.min(14, 4 + Math.floor(n / 2));
  const foes = [];
  for (let i = 0; i < (boss ? Math.ceil(count / 2) : count); i++) foes.push([S.kinds[(n + i) % S.kinds.length], level]);
  return { n, level, foes, boss: boss ? [S.boss, level + 5] : null };
}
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

// The design of the floors changes every 5 floors (data/rifts.mjs WORLDS, the tower_ ones): each has
// its own stone, paving, ceiling and things standing about. All are closed halls: no sky, so no
// floor is ever seen from another.
const FLOOR_WORLDS = ['tower_stone', 'tower_moss', 'tower_crystal', 'tower_sand', 'tower_frost', 'tower_lava', 'tower_shadow', 'tower_gold'];
export const floorWorld = (n) => FLOOR_WORLDS[Math.floor((Math.max(1, n) - 1) / BOSS_EVERY) % FLOOR_WORLDS.length];
// A floor as the dungeon builder knows it (world/depths.js builds it, like a cave's depths)
export const floorCave = (n) => ({
  id: `ascent${n}`, tower: n, theme: 'goblin', world: floorWorld(n), size: 'deep', dungeon: true, level: floorLevel(n),
  name: `${ASCENT_NAME} · Floor ${n}`,
});

// ---------- the maze of a floor ----------
// The traps a floor's maze can hold (data/depths.mjs TRAPS): more kinds the higher you climb
const FLOOR_TRAPS = [['spikes', 1], ['arrows', 1], ['collapse', 2], ['darts', 3], ['rocks', 4], ['flame', 6], ['blades', 10]];
export const floorTraps = (n) => FLOOR_TRAPS.filter(([, from]) => n >= from).map(([kind]) => kind);
const CELL = 22;  // metres from one crossing of the maze to the next
const WAY = 9;    // how wide its passages are (room for a party to walk and fight side by side)
const seeded = (n) => { let s = (n * 2654435761) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
// how many crossings wide and long floor n's maze is: 6 by 6 (about 130 m across) on the first
// floors, bigger every 10 floors, up to 9 by 9 (a boss floor's is one smaller, as its boss hall is
// added at the end)
export const mazeSize = (n) => Math.min(9, 6 + Math.floor((n - 1) / 10)) - (isBossFloor(n) ? 1 : 0);
// The maze of floor n, the same for everyone: a grid of rooms (the crossings; one in three is a
// great hall) joined by passages so that exactly one way leads from any room to any other, which
// makes every wrong turn a dead end. You arrive in a hall in one corner; the Rising Gate is in the
// room furthest from it by the passages (on a boss floor, in the boss hall beyond that room).
// In the shape the dungeon builder takes (see caveLayout in depths.mjs): `chambers` (the rooms),
// `tunnels` (the passages, some with a chasm across them), `traps`, `entry`, `gate` (the room the
// Rising Gate is in) and `chests` (the dead ends that hold a chest: world.js decides which are traps).
export function floorLayout(n) {
  const rnd = seeded(n * 7919 + 13), N = mazeSize(n);
  const ox = DEPTHS_X + 190000, oz = 0, y = -40; // (far out with the caves' depths, on a stretch of its own)
  const cells = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) cells.push({ x: ox + i * CELL, z: oz + j * CELL, y, r: rnd() < 0.33 ? 9 : 5.5, i, j, links: [] });
  const at = (i, j) => (i >= 0 && j >= 0 && i < N && j < N ? cells[j * N + i] : null);
  // carve the passages: from a room already reached (the newest, or now and then any other, which
  // makes side branches) on to a neighbour not yet reached, until every room is
  const tunnels = [], seen = new Set([cells[0]]), stack = [cells[0]];
  while (stack.length) {
    const k = rnd() < 0.6 ? stack.length - 1 : Math.floor(rnd() * stack.length), c = stack[k];
    const open = [at(c.i + 1, c.j), at(c.i - 1, c.j), at(c.i, c.j + 1), at(c.i, c.j - 1)].filter((q) => q && !seen.has(q));
    if (!open.length) { stack.splice(k, 1); continue; }
    const q = open[Math.floor(rnd() * open.length)];
    seen.add(q); stack.push(q);
    c.links.push(q); q.links.push(c);
    tunnels.push({ a: c, b: q, w: WAY });
  }
  // how many passages each room is from the entry: the Rising Gate goes in the furthest
  const entry = cells[0];
  entry.steps = 0; entry.r = 9;
  for (const queue = [entry]; queue.length;) { const c = queue.shift(); for (const q of c.links) if (q.steps == null) { q.steps = c.steps + 1; queue.push(q); } }
  let gate = cells.reduce((a, b) => (b.steps > a.steps ? b : a));
  gate.r = 9;
  const chambers = [...cells];
  if (isBossFloor(n)) {
    // the boss hall: out past the maze's edge, straight on from its furthest room
    const dx = gate.i === N - 1 ? 1 : gate.i === 0 ? -1 : 0, dz = dx ? 0 : gate.j === N - 1 ? 1 : -1;
    const hall = { x: gate.x + dx * (CELL + 18), z: gate.z + dz * (CELL + 18), y, r: 18, boss: true, steps: gate.steps + 1, links: [gate] };
    tunnels.push({ a: gate, b: hall, w: WAY + 2 });
    chambers.push(hall);
    gate = hall;
  }
  // the dangers: a chasm across some passages, a trap plate or two in many (more of both the higher
  // the floor); a dead end's room holds a chest, a trap, or nothing at all
  const kinds = floorTraps(n), danger = Math.min(1, n / 30), traps = [], chests = [];
  const pick = () => kinds[Math.floor(rnd() * kinds.length)];
  for (const t of tunnels) {
    if (t.b.boss) continue;
    if (rnd() < 0.12 + danger * 0.2) t.chasm = { at: 0.5, w: 2.2 + rnd() * 0.5 };
    const k = (rnd() < 0.4 + danger * 0.4 ? 1 : 0) + (rnd() < danger * 0.4 ? 1 : 0);
    for (let i = 0; i < k; i++) {
      const s = 0.12 + rnd() * 0.76;
      if (t.chasm && Math.abs(s - t.chasm.at) < 0.3) continue;
      // (a plate takes up a third of the passage's width: `side` is where across it, -1 to 1)
      traps.push({ tunnel: t, s, side: Math.round(rnd() * 2 - 1), kind: pick() });
    }
  }
  for (const c of cells) {
    if (c === entry || c === gate || c.links.length !== 1 || c.links[0].boss) continue;
    const roll = rnd();
    if (roll < 0.45) chests.push(c);
    else if (roll < 0.8) traps.push({ x: c.x, z: c.z, kind: pick() });
  }
  // the halls along the way hide a plate now and then too
  for (const c of cells) if (c !== entry && c !== gate && c.r > 7 && c.links.length > 1 && rnd() < 0.35 + danger * 0.3) { const a = rnd() * Math.PI * 2; traps.push({ x: c.x + Math.cos(a) * 4.5, z: c.z + Math.sin(a) * 4.5, kind: pick() }); }
  return { chambers, branches: [], secrets: [], all: chambers, tunnels, entry, gate, traps, chests, rnd };
}
// What a floor's chest does when it is opened. Some are traps: they bite (this share of your HP).
export const FAKE_CHEST = { chance: 0.4, hurt: 0.18 };
// a real one's coins (Copper): far more the first time you climb that floor
export const chestCoins = (n, first) => floorCoins(n) * (first ? 4 : 1);

export const ASCENT_RULES = 'Every floor is a great maze with halls, traps, chasms, dead ends and chests (some of them bite). Find its Rising Gate and step in to reach the next floor, where the monsters are stronger. Every 5th floor has a Floor Boss: its Rising Gate stays sealed until the boss is beaten, and beating it is a checkpoint you can start from next time. Climbers on the same floor fight the same monsters, so bring a party. If you fall in the tower you lose no life and none of your things: you wake here in the Lobby, and the Teleporter can take you straight back to the floor you were on.';
