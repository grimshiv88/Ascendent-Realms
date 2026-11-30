// The great walled cities stand on two levels. The city itself is one broad level: the garden plaza
// with the shrine in the middle, and round it, all joined by wide streets with no wall between
// them, the Noble Quarter, then the Common Quarter, then the Dump out by the walls (the further
// from the middle, the poorer the houses). Above it, north of the plaza, rises Castle Hill: a round
// hill held up by a stone wall, with the castle and its gardens on top and one great ramp down to
// the plaza.
// Shared by the land (world-layout.mjs), the game and the server. No imports, so anything can use it.

export const CITY_R = 456;           // the outer fortress wall (the cities were made far bigger 2026-11-30)
export const INNER_R = CITY_R - 14;  // the inner wall (the moat lies between)

// Castle Hill: its middle (metres from the city's middle; x east, z south), how far out its wall
// stands, and how high its top is above the city
export const HILL = { x: 0, z: -230, r: 90, y: 14 };
export const TERRACE = 4;            // how thick the hill's wall is (the ground drops inside it)
// The quarters of the city level, by how far they reach from the city's middle
export const TIERS = [
  { id: 'castle', name: 'Castle Hill' },
  { id: 'noble', name: 'Noble Quarter', r0: 0, r1: 195 },
  { id: 'common', name: 'Common Quarter', r0: 195, r1: 338 },
  { id: 'dump', name: 'The Dump', r0: 338, r1: INNER_R },
];

// The four main roads run straight out from the middle (angle a: x = sin a, z = cos a; 0 is south)
export const ROAD_ANGLES = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 };
export const ROAD_HALF = 8;          // half a main road's width
export const RAMP_WALL = 4;          // the stone walls either side of the ramp, this thick
// The ramp up Castle Hill, on its south side, facing the plaza: it starts RAMP_IN metres inside the
// hill's wall (on top) and ends RAMP_OUT metres outside it (in the city). `a` is the way it runs
// down, from the hill's middle.
export const RAMP_IN = 30, RAMP_OUT = 36;
export const RAMP = { a: 0, lo: HILL.r - RAMP_IN, hi: HILL.r + TERRACE + RAMP_OUT };
// (the ramp's foot, and its top, in metres north of the city's middle)
export const RAMP_FOOT = -HILL.z - RAMP.hi, RAMP_TOP = -HILL.z - RAMP.lo;

// how far (dx, dz), from the city's middle, is from the hill's middle
export const hillDist = (dx, dz) => Math.hypot(dx - HILL.x, dz - HILL.z);
// the height of the hill alone, `d` metres from its middle (no ramp): flat on top, dropping across its wall
export function hillY(d) {
  if (d <= HILL.r) return HILL.y;
  if (d < HILL.r + TERRACE) return HILL.y * (1 - (d - HILL.r) / TERRACE);
  return 0;
}
// the quarter (dx, dz) lies in
export function tierAt(dx, dz) {
  if (hillDist(dx, dz) <= HILL.r + TERRACE / 2) return TIERS[0];
  const r = Math.hypot(dx, dz);
  return TIERS.find((t, i) => i && r <= t.r1) || TIERS[TIERS.length - 1];
}
// where (dx, dz) lies along a line at angle `a` and across it
export const alongRoad = (dx, dz, a) => ({ along: dx * Math.sin(a) + dz * Math.cos(a), lat: dx * Math.cos(a) - dz * Math.sin(a) });
// Is (dx, dz) on the ramp? { up (0 at the foot, 1 at the top), along (metres from the hill's
// middle), lat, y }; `wide` takes in its side walls too
export function rampAt(dx, dz, wide = 0) {
  const { along, lat } = alongRoad(dx - HILL.x, dz - HILL.z, RAMP.a);
  if (Math.abs(lat) > ROAD_HALF + wide || along < RAMP.lo || along > RAMP.hi) return null;
  const up = (RAMP.hi - along) / (RAMP.hi - RAMP.lo);
  return { up, along, lat, y: HILL.y * up };
}
// How high the ground stands at (dx, dz) from a city's middle, above the city's level
export function cityLift(dx, dz) {
  if (Math.hypot(dx, dz) > INNER_R) return 0;
  const on = rampAt(dx, dz);
  return on ? on.y : hillY(hillDist(dx, dz));
}
// The ground as the land draws it (see world-layout.mjs). Where the ramp is cut into the hill the
// land goes down with it; where it is built out over the city the land stays at the city's level
// under it: the ramp's own road is drawn on top and its stone walls close the sides.
export function cityGround(dx, dz) {
  if (Math.hypot(dx, dz) > INNER_R) return 0;
  const on = rampAt(dx, dz), hill = hillY(hillDist(dx, dz));
  return on ? Math.min(on.y, hill) : hill;
}
