// The plan of a great walled city (see citylevels.mjs for its two levels). The same in the game and
// on the server. Positions are metres from the city's middle (x east, z south); an angle a points
// along x = sin a, z = cos a (0 is south, PI/2 east).
//   - in the middle, the garden plaza round the shrine, with the city's portal beside it
//   - Castle Hill, north of the plaza: the castle in its gardens (the Emperors' Castle in the Central
//     City, a Citadel in each Monster City's own stone, with the Elders' Circle behind it)
//   - the Noble Quarter, nearest the middle: manors with gardens on two broad ring roads
//   - the Common Quarter: the shop row (the city's shops, the tavern, the Real Estate office, a
//     furniture shop, the Job Office, the Bank, lots for Businessmen's shops, the Academies, a
//     playground and the Main Guild Hall), Market Street, and rows of town houses
//   - the Dump, out by the inner wall: shacks of planks and patched roofs along dirt tracks, junk
//     piled between them, a junk dealer, and (in the Central City) the Colosseum
// The quarters are one level, joined by the four main roads and the ring roads, with no wall
// between them. Some houses in every quarter stand empty, for sale at the Real Estate office; the
// rest are homes of the townsfolk (and of every child born in the city).
import { TIERS, ROAD_ANGLES, ROAD_HALF, RAMP_WALL, RAMP_TOP, HILL, TERRACE, INNER_R, hillDist, alongRoad } from './citylevels.mjs';
import { JOB_OFFICE_ID } from './jobs.mjs';
import { knightsOnDuty } from './mentors.mjs';

// a little seeded random, so the plan is always the same
function seeded(seed) {
  let s = 0;
  for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- the middle and Castle Hill ----------
export const PLAZA_R = 48;                       // the paved plaza round the shrine (paved a little wider)
export const GARDEN_R = 82;                      // the plaza's gardens reach this far (the first ring road runs round them)
// the castle's plan, in metres from its spot (x across, z towards the plaza): the stone base the
// keep stands on, the keep's bottom tier, the walled forecourt in front, and the great stairs
export const CASTLE_PLAN = {
  base: { x: 27, z0: -21, z1: 13, top: 3 },
  keep: { w: 46, d: 26, z: -4 },
  court: { x: 27, z1: 29, wall: 6, gate: 4 },
  stair: { half: 6, rise: 0.2, run: 0.5, landing: 2.5 },
};
// the keep's middle, on Castle Hill; it faces the plaza, its gate a few steps back from the top of the ramp
export const CASTLE_SPOT = { x: 0, z: -(RAMP_TOP + 10) - CASTLE_PLAN.court.z1 };
// what a city's castle is called
export const castleName = (place) => (place.monster ? `${place.name} Citadel` : "The Emperors' Castle");
export const CASTLE_GARDEN = 18;                 // the private gardens lie this far out round the castle's walls
export const PORTAL_CLEAR = { x: 62, z: HILL.z + 16, r: 12 }; // the city's portal stands here, on the hill (data/portals.mjs)
// the road round the foot of Castle Hill (its middle, from the hill's middle), and the two lanes
// from the first ring road up to it, either side of the ramp
export const HILL_ROAD = { r: HILL.r + TERRACE + 9, w: 10 };
export const SIDE_LANE = { lat: ROAD_HALF + RAMP_WALL + 5.5, w: 10 };
// Where the castle's knights stand guard (data/mentors.mjs), from the city's middle: in the
// forecourt with their backs to the base wall, either side of the great stairs, the highest rank
// nearest the stairs (KNIGHT_X: how far out, between and beside the yard's clipped trees at 11 and
// 19). Each needs open ground in front for a sparring bout. Up to ten: [{ x, z, face }]
const KNIGHT_X = [8.5, 13.5, 16.5, 21.5, 24.5];
export const knightPosts = (n) => Array.from({ length: n }, (_, i) => ({ x: CASTLE_SPOT.x + (i % 2 ? 1 : -1) * KNIGHT_X[Math.floor(i / 2)], z: CASTLE_SPOT.z + CASTLE_PLAN.base.z1 + 2.4, face: 0 }));
// a knight's own post, from their city's middle (the quest mark when they summon you)
export const knightSpot = (m) => { const duty = knightsOnDuty(m.city); return knightPosts(duty.length)[duty.indexOf(m)] || null; };

// ---------- the ring roads ----------
// [radius of the middle, width]; the Dump's are dirt tracks. (Where one meets Castle Hill it stops
// at the road round the hill's foot.)
export const RING_ROADS = [
  { tier: 'noble', r: 90, w: 12 },
  { tier: 'noble', r: 160, w: 14 },
  { tier: 'common', r: 235, w: 12 },
  { tier: 'common', r: 305, w: 12 },  // Market Street
  { tier: 'dump', r: 362, w: 8, dirt: true },
  { tier: 'dump', r: 396, w: 8, dirt: true },
];
// the rows of houses: [radius, which way the doors face (1 out, -1 in)]
const NOBLE_ROWS = [[112, -1], [140, 1], [180, -1]];
const SHOP_ROW = 216;                 // the Common Quarter's inner row, its doors on the ring road at 235
const COMMON_ROWS = [[SHOP_ROW, 1], [252, -1], [286, 1], [323, -1]];
const DUMP_ROWS = [[351, 1], [373, -1], [385, 1], [407, -1]];
const DUMP_LOTS = [418, 432];         // the waste ground behind the last shacks, by the inner wall

// ---------- the markets ----------
// Open-air stalls lining the main roads, either side, their fronts to the road: the Common
// Quarter's market on the south and west roads (between its two ring roads), the Dump's on the
// south road (beyond its dirt tracks), near where everyone comes in from the south gate.
// [tier, road, from, to, stall ids]
const MARKET_RUNS = [
  ['common', 'south', 246, 290, ['stall_bread', 'stall_greens', 'stall_grill', 'stall_drinks', 'stall_cloth', 'stall_tools', 'stall_herbs', 'stall_greens']],
  ['common', 'west', 246, 290, ['stall_grill', 'stall_bread', 'stall_drinks', 'stall_greens', 'stall_herbs', 'stall_cloth', 'stall_bread', 'stall_tools']],
  ['dump', 'south', 402, 432, ['stall_soup', 'stall_scrap', 'stall_greens', 'stall_bread', 'stall_drinks', 'stall_scrap', 'stall_tools', 'stall_soup', 'stall_greens', 'stall_cloth']],
];
// Market Street: the Common Quarter's outer ring road, either side of the south road (where
// everyone comes in), lined with stalls on its outer side, their fronts to the street.
// [ring road radius, how far it runs each way (metres), stall ids]
const MARKET_STREET = { r: 305, w: 12, reach: 70, gap: 4.3, ids: ['stall_bread', 'stall_greens', 'stall_sweets', 'stall_grill', 'stall_drinks', 'stall_cloth', 'stall_roast', 'stall_herbs', 'stall_tools', 'stall_greens', 'stall_bread', 'stall_drinks'] };
export const STALL_LAT = ROAD_HALF + 2.1; // a stall's middle, this far from the road's middle
// The spot where you rise again after a death in a great city: a waystone checkpoint in the Dump
// beside the south road, just inside the inner south gate, far from the castle
export const CHECKPOINT = { along: INNER_R - 22, lat: -(ROAD_HALF + 3), road: 'south' };

// ---------- the shops on the shop row ----------
// [id, width, depth, height]; they stand in this order south from the east road
const MARKET_ROW = [
  ['city_potions', 9, 7, 5], ['city_tailor', 9, 7, 5], ['city_food', 10, 8, 5], ['tavern', 12, 9, 7],
  ['city_smith', 9, 8, 5], ['city_armoury', 9, 8, 5.5], ['furniture_common', 11, 8, 6],
];
// the Main Guild Hall (the Dark Guild Hall in a Monster City): on the shop row beside the south
// road, set back from the street behind a terrace of tables
const GUILD = { w: 34, d: 18, h: 12, back: 4.5 };
export const ESTATE_ID = 'real_estate';
// the Bank of each great city (see data/economy.mjs)
export const BANK_ID = 'bank';
// the house prices at the Real Estate office, by ring (in Copper)
export const HOUSE_PRICE = { dump: 1500, common: 8000, noble: 60000 };
export const ACADEMY_W = 10, ACADEMY_D = 9;
// How big a home (its storeys and door) is for the folk who live in it: hobbits, fairies and
// goblins build small, giants and dragonewts build tall. Houses for sale are built for anyone (1).
export const RACE_HOME = { human: 1, elf: 1.06, dwarf: 0.86, hobbit: 0.76, giant: 1.3, beastkin: 1.1,
  dragonewt: 1.2, goblin: 0.8, slime: 0.85, fairy: 0.74, lizardman: 1.05, naga: 1.1 };
// small folk build narrower too (their homes stand back a little from their neighbours)
export const homeFootprint = (size) => (size < 1 ? 0.7 + 0.3 * size : 1);

// Is a building w wide and d deep, at radius r and angle a, clear of the main roads (with a verge
// for trees either side), Castle Hill and the road round its foot?
const CLEAR = ROAD_HALF + 5;
function clearOfRoads(r, a, w, d) {
  const x = Math.sin(a) * r, z = Math.cos(a) * r;
  if (hillDist(x, z) < HILL_ROAD.r + HILL_ROAD.w / 2 + 2 + Math.hypot(w, d) / 2) return false;
  for (const [name, ra] of Object.entries(ROAD_ANGLES)) {
    const { along, lat } = alongRoad(x, z, ra);
    if (along <= 0) continue;
    // (north of the plaza the road is the ramp, with a lane either side of its walls)
    const half = name === 'north' && along < -HILL.z ? SIDE_LANE.lat + SIDE_LANE.w / 2 + 3 : CLEAR;
    if (Math.abs(lat) - w / 2 < half) return false;
  }
  return true;
}
// a building standing on a ring at radius r and angle a, its door facing out (+1) or in (-1)
function onRing(r, a, w, d, face, extra) {
  const x = Math.sin(a) * r, z = Math.cos(a) * r;
  const fx = Math.sin(a) * face, fz = Math.cos(a) * face;
  const rot = Math.atan2(fx, fz);
  const doorX = extra.doorX ?? 0;
  return { x, z, a, r, rot, fx, fz, w, d, doorX, door: { x: doorX * Math.cos(rot), z: -doorX * Math.sin(rot) }, ...extra };
}
const SHOP_A = { east: ROAD_ANGLES.east, south: ROAD_ANGLES.south, west: ROAD_ANGLES.west };
// where the Guild Hall stands (its middle, its size and the way its door faces)
export const GUILD_SPOT = onRing(SHOP_ROW - GUILD.back, SHOP_A.south - (CLEAR + 8 + GUILD.w / 2) / SHOP_ROW, GUILD.w, GUILD.d, 1, { h: GUILD.h });

// The houses were numbered when the cities were smaller, and every family and every owner keeps
// their number: the first homes of each quarter (so many townsfolk's, so many for sale) are still
// counted first, in the old order (Common, Noble, Dump), and the houses added since come after.
const OLD_HOMES = { family: { common: 245, noble: 39, dump: 462 }, sale: { common: 38, noble: 9, dump: 95 } };
const QUARTERS = ['common', 'noble', 'dump'];
function numbered(slots, kind) {
  const by = Object.fromEntries(QUARTERS.map((q) => [q, slots.filter((h) => h.tier === q && !!h.sale === (kind === 'sale'))]));
  return [...QUARTERS.flatMap((q) => by[q].slice(0, OLD_HOMES[kind][q])), ...QUARTERS.flatMap((q) => by[q].slice(OLD_HOMES[kind][q]))];
}

let PLAN = null;
// The whole plan, worked out once
export function cityPlan() {
  if (PLAN) return PLAN;
  const homes = [], shops = [], academies = [], lots = [], junk = [];
  const used = []; // [row, a0, a1] spans already taken on a row
  const free = (r, a, w) => !used.some(([r0, a0, a1]) => r0 === r && a + w / 2 / r > a0 && a - w / 2 / r < a1);
  const take = (r, a, w) => used.push([r, a - w / 2 / r, a + w / 2 / r]);
  // one house in six stands empty, for sale
  const tally = {};
  const addHome = (b) => { const n = (tally[b.tier] = (tally[b.tier] || 0) + 1); homes.push({ ...b, sale: n % 6 === 3 }); };

  // the shop row: the Common Quarter's inner row, doors out onto its first ring road
  const MR = SHOP_ROW;
  let a = SHOP_A.east - (CLEAR + 6) / MR;
  for (const [id, w, d, h] of MARKET_ROW) {
    a -= w / 2 / MR;
    shops.push(onRing(MR, a, w, d, 1, { id, h, tier: 'common' }));
    take(MR, a, w);
    a -= (w / 2 + 2.5) / MR;
  }
  // the Real Estate office stands by the south road, where everyone comes in from the south gate,
  // and the Guild Hall across the road from it
  {
    const w = 12, d = 9, ea = SHOP_A.south + (CLEAR + 7) / MR;
    shops.push(onRing(MR, ea, w, d, 1, { id: ESTATE_ID, h: 6.5, tier: 'common' }));
    take(MR, ea, w);
    take(MR, GUILD_SPOT.a, GUILD.w + 6);
  }
  // lots for the shops of Businessmen, after the city's own shops; the last two hold the city's
  // Job Office (data/jobs.mjs) and its Bank
  for (let k = 0; k < 4; k++) {
    a -= 7 / MR;
    if (k >= 2) shops.push(onRing(MR, a, 12, 9, 1, { id: k === 2 ? JOB_OFFICE_ID : BANK_ID, h: k === 2 ? 6.5 : 7, tier: 'common' }));
    else lots.push({ x: Math.sin(a) * MR, z: Math.cos(a) * MR, a, size: 12, tier: 'common' });
    take(MR, a, 13);
    a -= 8.5 / MR;
  }
  // the Academies, north from the east road (Academy Street), one for each class
  a = SHOP_A.east + (CLEAR + 6) / MR;
  for (let k = 0; k < 10; k++) {
    a += ACADEMY_W / 2 / MR;
    academies.push(onRing(MR, a, ACADEMY_W, ACADEMY_D, 1, { k, tier: 'common' }));
    take(MR, a, ACADEMY_W);
    a += (ACADEMY_W / 2 + 3) / MR;
  }
  // the playground, by the west road
  const pa = SHOP_A.west - (CLEAR + 10) / MR;
  const playground = { x: Math.sin(pa) * MR, z: Math.cos(pa) * MR, a: pa, w: 16, d: 10, tier: 'common' };
  take(MR, pa, 17);
  // the fine furniture shop, on the Noble Quarter's outer row by the east road
  {
    const r = NOBLE_ROWS[2][0], fa = SHOP_A.east - (CLEAR + 9) / r;
    shops.push(onRing(r, fa, 13, 10, -1, { id: 'furniture_noble', h: 7, tier: 'noble' }));
    take(r, fa, 22);
  }
  // the junk dealer, on the Dump's first row by the south road
  {
    const r = DUMP_ROWS[0][0], ja = SHOP_A.south - (CLEAR + 6) / r;
    shops.push(onRing(r, ja, 8, 6, 1, { id: 'furniture_dump', h: 3.5, tier: 'dump' }));
    take(r, ja, 12);
  }

  // a row of buildings all the way round, wherever the ground is free: `size` gives the next one's
  // [width, depth], `put` builds it and gives the gap to leave after it
  const row = (r, size, put) => {
    let t = -Math.PI;
    while (t < Math.PI) {
      const [w, d] = size(), mid = t + w / 2 / r;
      if (!clearOfRoads(r, mid, w, d) || !free(r, mid, w + 1)) { t += 1 / r; continue; }
      t += (w + put(mid, w, d)) / r;
    }
  };
  const tenth = (v) => Math.round(v * 10) / 10;
  // town houses in the Common Quarter, side by side (a hand's width apart)
  COMMON_ROWS.forEach(([r, face], ri) => {
    const rnd = seeded(`common${ri}`);
    row(r, () => [tenth(11 + rnd() * 5), 9], (mid, w, d) => {
      const floors = rnd() < 0.3 ? 3 : 2;
      const doorX = rnd() < 0.4 ? 0 : (rnd() < 0.5 ? -1 : 1) * tenth(w / 2 - 1.5);
      addHome(onRing(r, mid, w, d, face, { floors, doorX, tier: 'common', style: 'house' }));
      return 0.25;
    });
  });
  // manors in the Noble Quarter, each in its own garden
  NOBLE_ROWS.forEach(([r, face], ri) => {
    const rnd = seeded(`noble${ri}`);
    row(r, () => [tenth(20 + rnd() * 6), 14], (mid, w, d) => {
      addHome(onRing(r, mid, w, d, face, { floors: 3, doorX: 0, tier: 'noble', style: 'manor' }));
      return 8 + rnd() * 4; // a garden between
    });
  });
  // shacks in the Dump, crooked and uneven, along the dirt tracks; junk piled in the wider gaps
  DUMP_ROWS.forEach(([r, face], ri) => {
    const rnd = seeded(`dump${ri}`);
    row(r, () => [tenth(4 + rnd() * 2.2), tenth(4 + rnd() * 1.4)], (mid, w, d) => {
      addHome(onRing(r + (rnd() - 0.5) * 1.6, mid, w, d, face, { floors: 1, doorX: (rnd() - 0.5) * (w - 2), tier: 'dump', style: 'shack', tilt: (rnd() - 0.5) * 0.16 }));
      const gap = 4.5 + rnd() * 9;
      if (gap > 9.5) { const ja = mid + (w / 2 + gap / 2) / r; junk.push({ x: Math.sin(ja) * r, z: Math.cos(ja) * r, size: 0.8 + rnd(), seed: junk.length }); }
      return gap;
    });
  });
  // life on the Dump's waste ground: children playing in the dirt, and folk lying or sitting on
  // the ground on old blankets
  const yards = [], idlers = [];
  {
    const rnd = seeded('dumplife');
    for (const r of DUMP_LOTS) {
      for (let k = 0; k < 36; k++) {
        const ya = (k / 36) * Math.PI * 2 + rnd() * 0.08;
        if (!clearOfRoads(r, ya, 8, 6)) continue;
        if (k % 3 === 0) yards.push({ x: Math.sin(ya) * r, z: Math.cos(ya) * r, a: ya, r, tier: 'dump', kids: 3 + Math.floor(rnd() * 3), seed: yards.length });
        else idlers.push({ x: Math.sin(ya) * r, z: Math.cos(ya) * r, a: ya, r, tier: 'dump', pose: rnd() < 0.55 ? 'lying' : 'sitting', seed: idlers.length });
      }
    }
  }
  // the market stalls
  const stalls = [];
  for (const [tierId, road, from, to, ids] of MARKET_RUNS) {
    const ra = ROAD_ANGLES[road], per = ids.length / 2, step = (to - from) / per;
    ids.forEach((id, i) => {
      const side = i % 2 ? 1 : -1, along = from + step * (Math.floor(i / 2) + 0.5);
      const lat = side * STALL_LAT;
      const x = Math.sin(ra) * along + Math.cos(ra) * lat, z = Math.cos(ra) * along - Math.sin(ra) * lat;
      // its front (+z of the stall) faces the road's middle
      const fx = -Math.cos(ra) * side, fz = Math.sin(ra) * side;
      stalls.push({ id, x, z, rot: Math.atan2(fx, fz), fx, fz, tier: tierId, road, along, lat });
    });
  }
  // Market Street, curving away either side of the south road
  {
    const { r: rr, w, reach, gap, ids } = MARKET_STREET, r = rr + w / 2 + 2.1;
    let n = 0;
    for (const dir of [-1, 1]) {
      for (let d = gap / 2; d <= reach; d += gap) {
        const sa = ROAD_ANGLES.south + dir * (d / r);
        if (!clearOfRoads(r, sa, 3.8, 2.6)) continue;
        const fx = -Math.sin(sa), fz = -Math.cos(sa);
        stalls.push({ id: ids[n++ % ids.length], x: Math.sin(sa) * r, z: Math.cos(sa) * r, rot: Math.atan2(fx, fz), fx, fz, tier: 'common', road: 'market_street', a: sa, r });
      }
    }
  }
  // the checkpoint where you rise again
  const cp = (() => { const ra = ROAD_ANGLES[CHECKPOINT.road], { along, lat } = CHECKPOINT; const sd = -Math.sign(lat), fx = Math.cos(ra) * sd, fz = -Math.sin(ra) * sd; return { x: Math.sin(ra) * along + Math.cos(ra) * lat, z: Math.cos(ra) * along - Math.sin(ra) * lat, a: ra, fx, fz, rot: Math.atan2(fx, fz), tier: 'dump' }; })();

  // number them: the townsfolk's homes, and the houses for sale (each with its price)
  const family = numbered(homes, 'family').map((h, i) => ({ ...h, i, h: h.floors * 3.1 }));
  const sale = numbered(homes, 'sale').map((h, i) => ({ ...h, i, h: h.floors * 3.1, id: `${h.tier}${i}`, price: HOUSE_PRICE[h.tier] }));
  PLAN = { family, sale, shops, academies, lots, junk, playground, stalls, marketStreet: MARKET_STREET, yards, idlers, checkpoint: cp };
  return PLAN;
}
// the quarter with this id
export const tierOf = (id) => TIERS.find((t) => t.id === id);
