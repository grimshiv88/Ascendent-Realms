// The inside of the Emperors' Castle, as a plan: far bigger within than the keep looks from the
// plaza. Everything here is in the castle's own metres (x across, z in from the great door, y up),
// and has no drawing in it, so the walls (world/castlehalls.js), the map (castleplan.js) and the
// tests all read the same plan.
//
//   Castle Ward     where you come in: inside the castle's own walls, a long paved walk from the
//                   gate to the great door, with a training ground to the left and to the right
//   Entrance Hall   the great door, the red carpet, and the grand staircase set well back: one wide
//                   flight up to a landing under the portraits, then a flight each side up to the
//                   gallery that runs round the hall
//   the wings       east and west of the hall, a hallway on each floor with rooms down both sides
//   Inner Court     behind the stairs, in the middle of the castle: the royal training ring
//   Throne Hall     behind the court
//   the Long Halls  at the far end of each wing's hallway another hall turns and runs straight on
//                   to the back of the castle, where a cross hall behind the Throne Hall joins the
//                   two: so the hallways make a loop on both floors, with no dead ends
//   third floor     up the stairs at the end of the upper east hallway: a short hall, and at its
//                   end the Crown Room, where an Emperor sits to rule
import { CASTLE_ROOMS } from './interiors.mjs';

export const LAND_Y = 5, UP_Y = 9; // the landing, and the upper floor
export const SLAB = 0.4;           // how thick the landing and the gallery are
const within = (r, x, z, m = 0) => x >= r.x0 + m && x <= r.x1 - m && z >= r.z0 + m && z <= r.z1 - m;
export const WARD = { x0: -30, x1: 30, z0: -44, z1: 0, h: 30 };
export const GATE_Z = WARD.z0;     // the gate you come in by
export const DOOR = { half: 3.2, h: 7 }; // the great door between the ward and the hall
export const HALL = { x0: -24, x1: 24, z0: 0, z1: 34, h: 20 };
export const COURT = { x0: -16, x1: 16, z0: 34, z1: 60, h: 16 };
export const THRONE = { x0: -16, x1: 16, z0: 60, z1: 86, h: 16 };
// the stairs: `axis` is the way they climb, `dir` +1 or -1 along it
export const STAIR = { x0: -4.5, x1: 4.5, z0: 16, z1: 30, y0: 0, y1: LAND_Y, steps: 20, axis: 'z', dir: 1 };
export const LANDING = { x0: -10, x1: 10, z0: 30, z1: 34, y: LAND_Y };
export const FLIGHTS = [1, -1].map((side) => ({ side, x0: side > 0 ? 10 : -18, x1: side > 0 ? 18 : -10, z0: 30, z1: 34, y0: LAND_Y, y1: UP_Y, steps: 16, axis: 'x', dir: side }));
// the third floor: stairs up from the end of the upper east hallway, a hall, and the Crown Room
export const TOP_Y = 14;
// (they start beyond the Long Hall that crosses the end of the hallway)
export const TOP_STAIR = { x0: 71, x1: 81, z0: 13.5, z1: 20.5, y0: UP_Y, y1: TOP_Y, steps: 20, axis: 'x', dir: 1 };
export const TOP_HALL = { x0: 71, x1: 97, z0: 13.5, z1: 20.5, h: 6 };
export const CROWN = { x0: 97, x1: 113, z0: 9, z1: 25, h: 7, door: { x: 97, z: 17 } };
export const RAMPS = [STAIR, ...FLIGHTS, TOP_STAIR];
// the gallery round the hall: a strip along each side wall and one over the great door
export const GALLERY = [{ x0: 18, x1: 24, z0: 0, z1: 34 }, { x0: -24, x1: -18, z0: 0, z1: 34 }, { x0: -18, x1: 18, z0: 0, z1: 5 }];
// the ways through: an arch into each wing on each floor, two doorways to the court (either side
// of the stairs, under the landing) and one from the court to the Throne Hall
export const ARCH = { z0: 14, z1: 20, h: 4.5 };
export const COURT_DOORS = [{ x0: 5.5, x1: 9 }, { x0: -9, x1: -5.5 }];
export const COURT_DOOR_H = 4.2;
export const THRONE_DOOR = { x0: -3, x1: 3, h: 6 };
// a wing's hallway and the rooms off it
export const WING = { len: 40, z0: 13.5, z1: 20.5, h: [7, 6], depth: 12, roomH: 5 };
const SLOT = WING.len / 3;

// [id, name, side (+1 east, -1 west), floor (0 ground, 1 upper), row (n: far side of the hallway,
//  s: the door's side), first place along the hallway (0 nearest the hall), places taken, what it is for]
const ROOM_LIST = [
  ['council', 'Council Chamber', 1, 0, 'n', 0, 2, 'The long table where Emperors and Guild Masters meet, with guards of its own at the door.'],
  ['scribes', "Scribes' Office", 1, 0, 'n', 2, 1, 'Where the castle\'s letters and decrees are written.'],
  ['kitchen', 'Kitchen', 1, 0, 's', 0, 1, 'The castle\'s ovens and pots.'],
  ['dining', 'Dining Hall', 1, 0, 's', 1, 1, 'A long table laid for the court.'],
  ['servants', "Servants' Hall", 1, 0, 's', 2, 1, 'Where the maids and the Head Butler rest.'],
  ['training', 'Training Hall', -1, 0, 'n', 0, 2, 'Name a level and fight a monster of that level. No harm is done, and nothing is won.'],
  ['armoury', 'Armoury', -1, 0, 'n', 2, 1, 'Racks of arms and armour for the guard.'],
  ['guardroom', 'Guard Room', -1, 0, 's', 0, 1, 'Where the castle guard waits between watches.'],
  ['infirmary', 'Infirmary', -1, 0, 's', 1, 1, 'Beds for the hurt.'],
  ['stores', 'Storeroom', -1, 0, 's', 2, 1, 'Barrels, crates and sacks.'],
  ['castle1', CASTLE_ROOMS[0].name, 1, 1, 'n', 0, 1, 'A chamber an Emperor opens for private business.'],
  ['castle2', CASTLE_ROOMS[1].name, 1, 1, 'n', 1, 1, 'A chamber an Emperor opens for private business.'],
  ['castle3', CASTLE_ROOMS[2].name, 1, 1, 'n', 2, 1, 'A chamber an Emperor opens for private business.'],
  ['library', 'Library', 1, 1, 's', 0, 1, 'Shelves of books to the ceiling.'],
  ['maps', 'Map Room', 1, 1, 's', 1, 1, 'The realm laid out on a great table.'],
  ['parlour', 'Sun Parlour', 1, 1, 's', 2, 1, 'Soft chairs round a hearth.'],
  ['bedchamber', 'Royal Bedchamber', -1, 1, 'n', 0, 1, 'The great canopy bed.'],
  ['guest', 'Guest Chamber', -1, 1, 'n', 1, 1, 'Beds for the castle\'s guests.'],
  ['treasury', 'Treasury', -1, 1, 'n', 2, 1, 'Chests and gold, on show.'],
  ['study', 'Royal Study', -1, 1, 's', 0, 1, 'A desk, books and a globe.'],
  ['portraits', 'Hall of Portraits', -1, 1, 's', 1, 1, 'Paintings of the realm\'s great houses.'],
  ['trophies', 'Trophy Hall', -1, 1, 's', 2, 1, 'Armour and banners won in old wars.'],
];
export const ROOMS = ROOM_LIST.map(([id, name, side, floor, row, at, n, text]) => {
  const a = HALL.x1 + at * SLOT, b = a + n * SLOT;
  const z0 = row === 'n' ? WING.z1 : WING.z0 - WING.depth, z1 = z0 + WING.depth;
  const x0 = side > 0 ? a : -b, x1 = side > 0 ? b : -a;
  return { id, name, side, floor, row, text, x0, x1, z0, z1, y: floor ? UP_Y : 0, rent: id.startsWith('castle'),
    door: { x: (x0 + x1) / 2, z: row === 'n' ? WING.z1 : WING.z0 } };
});
export const roomOf = (id) => ROOMS.find((r) => r.id === id);
// a wing's hallway
export const wingRect = (side) => ({ x0: side > 0 ? HALL.x1 : -HALL.x1 - WING.len, x1: side > 0 ? HALL.x1 + WING.len : -HALL.x1, z0: WING.z0, z1: WING.z1 });
// the Long Halls, on both floors: one from the end of each wing's hallway to the back of the
// castle, and the cross hall behind the Throne Hall that joins them
const WING_END = HALL.x1 + WING.len, LONG_W = 7, BACK = THRONE.z1;
export const LONG_HALLS = [
  { id: 'east', name: 'East Long Hall', x0: WING_END, x1: WING_END + LONG_W, z0: WING.z0, z1: BACK + LONG_W },
  { id: 'west', name: 'West Long Hall', x0: -WING_END - LONG_W, x1: -WING_END, z0: WING.z0, z1: BACK + LONG_W },
  { id: 'cross', name: 'Cross Hall', x0: -WING_END - LONG_W, x1: WING_END + LONG_W, z0: BACK, z1: BACK + LONG_W },
];
// (the cross hall first: where it meets a side hall, you are in the cross hall)
export const longHallAt = (x, z) => (within(LONG_HALLS[2], x, z) ? LONG_HALLS[2] : LONG_HALLS.find((r) => within(r, x, z)) || null);
export const BOUNDS = { x0: -WING_END - LONG_W, x1: CROWN.x1, z0: WARD.z0, z1: BACK + LONG_W };

export const rampAt = (x, z) => RAMPS.find((r) => within(r, x, z)) || null;
// the step you stand on, on a staircase (not a slope through the steps)
export function stepTop(r, x, z) {
  const along = r.axis === 'z' ? (z - r.z0) / (r.z1 - r.z0) : r.dir > 0 ? (x - r.x0) / (r.x1 - r.x0) : (r.x1 - x) / (r.x1 - r.x0);
  return r.y0 + (Math.min(r.steps, Math.floor(along * r.steps) + 1) / r.steps) * (r.y1 - r.y0);
}
// is there a floor up at height `y` over this spot (the landing, the gallery, a wing's upper floor)?
const slabAt = (x, z) => (z < 0 ? 0 : x > TOP_HALL.x0 ? TOP_Y : within(LANDING, x, z) ? LAND_Y : GALLERY.some((g) => within(g, x, z)) || Math.abs(x) > HALL.x1 || longHallAt(x, z) ? UP_Y : 0);

// Where you stand at (x, z), coming from height `fromY`: the stairs carry you up; an upper floor
// holds you only if you are already up there (underneath it you are on the ground floor).
export function standAt(x, z, fromY = 0) {
  const r = rampAt(x, z);
  if (r) return stepTop(r, x, z);
  const up = slabAt(x, z);
  return up && fromY > up - 0.9 ? up : 0;
}
// Is (x, y, z) inside something solid the camera cannot see through: the body of a staircase, or
// the slab of the landing or gallery?
export function solidAt(x, y, z) {
  const r = rampAt(x, z);
  if (r) return y < stepTop(r, x, z) - 0.05;
  if (Math.abs(x) > HALL.x1 || z > HALL.z1 || z < 0) return false;
  const up = slabAt(x, z);
  return up > 0 && y < up && y > up - SLAB - 0.15;
}
// The ceiling over (x, z) for someone at height `y`
export function roofAt(x, z, y = 0) {
  if (z < 0) return WARD.h;
  if (x > TOP_HALL.x0) return TOP_Y + (x > CROWN.x0 ? CROWN.h : TOP_HALL.h);
  if (longHallAt(x, z)) { const upper = y > UP_Y - 0.9; return (upper ? UP_Y : 0) + WING.h[upper ? 1 : 0]; }
  if (Math.abs(x) > HALL.x1) {
    const hallway = z > WING.z0 && z < WING.z1, upper = y > UP_Y - 0.9;
    return (upper ? UP_Y : 0) + (hallway ? WING.h[upper ? 1 : 0] : WING.roomH);
  }
  if (z > THRONE.z0) return THRONE.h;
  if (z > COURT.z0) return COURT.h;
  const up = slabAt(x, z);
  return up && y < up - 0.9 ? up - SLAB : HALL.h;
}

// The part of the castle a spot is in: 'ward', 'hall', 'court', 'throne', a wing's hallway on a
// floor ('east0', 'west1'...), a room's id, the Long Halls on a floor ('long0', 'long1'), or on
// the third floor 'tophall' and 'crown'.
export function zoneAt(x, z, y = 0) {
  if (z < 0) return 'ward';
  if (x > TOP_HALL.x0) return x > CROWN.x0 ? 'crown' : 'tophall';
  if (longHallAt(x, z)) return `long${y > UP_Y - 0.9 ? 1 : 0}`;
  if (Math.abs(x) <= HALL.x1) return z <= HALL.z1 ? 'hall' : z <= COURT.z1 ? 'court' : 'throne';
  const floor = y > UP_Y - 0.9 ? 1 : 0;
  const room = ROOMS.find((r) => r.floor === floor && within(r, x, z));
  return room ? room.id : `${x > 0 ? 'east' : 'west'}${floor}`;
}
// the wider part a zone belongs to (a room counts with its hallway), and which parts can be seen
// from which: through the arches and doorways, never through a wall
export const areaOf = (zone) => { const r = roomOf(zone); return r ? `${r.side > 0 ? 'east' : 'west'}${r.floor}` : zone === 'tophall' ? 'crown' : zone; };
const SEEN = { ward: ['ward', 'hall'], hall: ['hall', 'ward', 'court', 'east0', 'east1', 'west0', 'west1'], court: ['court', 'hall', 'throne'], throne: ['throne', 'court'],
  east0: ['east0', 'hall', 'long0'], west0: ['west0', 'hall', 'long0'], west1: ['west1', 'hall', 'long1'],
  east1: ['east1', 'hall', 'crown', 'long1'], crown: ['crown', 'east1', 'long1'], long0: ['long0', 'east0', 'west0'], long1: ['long1', 'east1', 'west1', 'crown'] };
export const seesArea = (from, area) => (SEEN[from] || [from, 'hall']).includes(area);

// Everywhere you can walk: the halls and rooms (kept a little off their walls), and the ways
// through between them.
const M = 0.4;
const inset = (r) => ({ x0: r.x0 + M, x1: r.x1 - M, z0: r.z0 + M, z1: r.z1 - M });
const WALK = [
  inset(WARD), { x0: -DOOR.half + 0.3, x1: DOOR.half - 0.3, z0: -1, z1: 1 }, inset(TOP_HALL), inset(CROWN),
  { x0: TOP_HALL.x0 - 1, x1: TOP_HALL.x0 + 1, z0: WING.z0 + M, z1: WING.z1 - M }, { x0: CROWN.x0 - 1, x1: CROWN.x0 + 1, z0: CROWN.door.z - 1, z1: CROWN.door.z + 1 },
  inset(HALL), inset(COURT), inset(THRONE), inset(wingRect(1)), inset(wingRect(-1)), ...ROOMS.map(inset), ...LONG_HALLS.map(inset),
  ...[1, -1].map((s) => ({ x0: s * WING_END - 1, x1: s * WING_END + 1, z0: WING.z0 + M, z1: WING.z1 - M })),
  ...[1, -1].map((s) => ({ x0: s > 0 ? HALL.x1 - 1 : -HALL.x1 - 1, x1: s > 0 ? HALL.x1 + 1 : -HALL.x1 + 1, z0: ARCH.z0 + 0.3, z1: ARCH.z1 - 0.3 })),
  ...COURT_DOORS.map((d) => ({ x0: d.x0 + 0.3, x1: d.x1 - 0.3, z0: HALL.z1 - 1, z1: HALL.z1 + 1 })),
  { x0: THRONE_DOOR.x0 + 0.3, x1: THRONE_DOOR.x1 - 0.3, z0: COURT.z1 - 1, z1: COURT.z1 + 1 },
  ...ROOMS.map((r) => ({ x0: r.door.x - 0.5, x1: r.door.x + 0.5, z0: r.door.z - 1, z1: r.door.z + 1 })),
];
export const walkable = (x, z) => WALK.some((r) => within(r, x, z));
// (x, z) moved to the nearest spot you can walk on, if it is not on one already
export function keepIn(p) {
  let best = null, bd = Infinity;
  for (const r of WALK) {
    const x = Math.max(r.x0, Math.min(r.x1, p.x)), z = Math.max(r.z0, Math.min(r.z1, p.z));
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < bd) { bd = d; best = { x, z }; if (!d) return p; }
  }
  p.x = best.x; p.z = best.z;
  return p;
}
// The camera stays in the hall (or wing hallway, or court) you are in; a room keeps it in itself.
export function camBox(x, z, y = 0) {
  const zone = zoneAt(x, z, y);
  const fixed = { ward: WARD, tophall: TOP_HALL, crown: CROWN, hall: HALL, court: COURT, throne: THRONE }[zone] || roomOf(zone);
  if (fixed) return inset(fixed);
  // a wing's hallway runs on across the end of its Long Hall; beyond that, the Long Hall you are in
  const long = longHallAt(x, z), w = wingRect(x > 0 ? 1 : -1);
  return inset(long && (long.id === 'cross' || z > WING.z1) ? long : { ...w, ...(x > 0 ? { x1: WING_END + LONG_W } : { x0: -WING_END - LONG_W }) });
}

// ---------- the Training Hall ----------
// Anyone the castle lets in may train here: they name a level and a monster of that level steps
// into the ring. Like a practice bout at the Colosseum, its blows never touch your real health,
// and beating it wins nothing.
export const TRAIN_MAX_LEVEL = 1000;
export const TRAIN_KINDS = [
  { id: 'goblin', name: 'Goblin' }, { id: 'lizard', name: 'Marsh Lizard' }, { id: 'serpent', name: 'Swamp Serpent' },
  { id: 'drake', name: 'Young Drake' }, { id: 'frostslime', name: 'Frost Slime' }, { id: 'ogrelord', name: 'Cragmaul Lord' },
];
export const trainLevel = (n) => Math.max(1, Math.min(TRAIN_MAX_LEVEL, Math.round(Number(n)) || 1));
// the ring in the Training Hall, and where the Training Master stands
export const TRAIN_RING = (() => { const r = roomOf('training'); return { x: (r.x0 + r.x1) / 2 - 3, z: (r.z0 + r.z1) / 2 + 0.5, r: 4.2, master: { x: r.x1 - 3.2, z: r.z0 + 3 } }; })();
