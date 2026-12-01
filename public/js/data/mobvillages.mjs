// Monster villages: camps of one monster race out in the wilds, a few kilometres from the towns.
// Each holds plain monsters of the race, a few a little stronger and a chief, all near the level of
// the land it stands in (see villageFolk), with the village chest in the middle. When every
// monster is beaten the chest opens; once it is looted the village lies in ruins, and its folk build
// it up again hut by hut. Each character has their own villages (kept with the character).
// The folk live there: guards at the two gates, a lookout up the watchtower, workers chopping wood,
// stirring the pot and hanging hides by day and asleep in their huts at night, and the chief by the
// fire. Nobody fights until the village is roused: a guard, the lookout or anyone else who spots
// you, or a blow on any of them, sounds the alarm, and then every one of them comes for you.
export const VILLAGES_AT_ONCE = 6;
export const VILLAGE_REBUILD_MS = 30 * 60 * 1000; // a looted village stands again (with new folk) half an hour later
export const VILLAGE_REGROW_MS = 5 * 60 * 1000;   // while you are away, one fallen villager is replaced every 5 minutes
// how far each of them spots you before the alarm (metres, by day and by night)
export const SPOT = { guard: [20, 13], lookout: [45, 28], worker: [9, 5], captain: [12, 8], chief: [12, 8] };
export const VILLAGE_NEAR = [3000, 25000]; // metres from the nearest town
// Villages come in three sizes: a small camp, a village, and a big village (a fortified town of the race).
// huts, the ring they stand on and the fence (metres), and the wild levels each size settles among
export const VILLAGE_SIZES = {
  small: { huts: 3, ring: 9, fence: 15, levels: [5, 30] },
  village: { huts: 5, ring: 13, fence: 21, levels: [12, 60] },
  big: { huts: 9, ring: 20, fence: 32, levels: [30, 140] },
};
export const sizeOf = (v) => VILLAGE_SIZES[v.size] || VILLAGE_SIZES.village;
export const pickSize = (rnd = Math.random) => { const r = rnd(); return r < 0.35 ? 'small' : r < 0.8 ? 'village' : 'big'; };
export const VILLAGE_RACES = ['goblin', 'slime', 'fairy', 'lizardman', 'naga', 'dragonewt'];
// the wild monster each race's village is made of (see world/creatures.js KINDS)
export const VILLAGE_KIND = { goblin: 'goblin', slime: 'slime', fairy: 'wisp', lizardman: 'lizard', naga: 'serpent', dragonewt: 'drake' };
// the races that settle in each part of the land
const REGION_RACES = { heart: ['goblin', 'slime'], warrens: ['goblin'], peaks: ['dragonewt'], fae: ['fairy'], mire: ['lizardman', 'naga'], frost: ['slime'], sun: ['lizardman'] };
export const VILLAGE_NAME = { goblin: 'Goblin Village', slime: 'Slime Pools', fairy: 'Lumari Hollow', lizardman: 'Lizardfolk Camp', naga: 'Undari Nest', dragonewt: 'Dragonewt Roost' };

export const raceForRegion = (region, rnd = Math.random) => {
  const list = REGION_RACES[region] || REGION_RACES.heart;
  return list[Math.floor(rnd() * list.length)];
};
const between = (a, b, rnd) => a + Math.floor(rnd() * (b - a + 1));
// how far a monster of this level has evolved (as wilds.mjs stageForLevel; kept here so the server needs no map data)
const stageForLevel = (level) => [20, 50, 100].filter((l) => level >= l).length;

// Who lives there: [stage, level] for each monster; the last one is the chief. Every one of them is
// near the village's own level, the wild level where it stands (Mohammed, 2026-12-01: a Lv 18 den had
// a Lv 50+ boss, because the folk used to be fixed levels whatever the land): the plain folk a level or
// two either side of it, the evolved ones a little above, the captain and chief only a few levels above.
// Each has evolved as far as its level allows (the same levels players evolve at).
// small: 3 to 5 plain, one evolved; village: 6 to 8 plain, 2 or 3 evolved; big: 8 to 10 plain,
// 3 or 4 evolved and a captain. Then the chief.
export const FOLK_STEP = { plain: [-2, 1], evolved: [1, 3], captain: [4, 5], chief: { small: [3, 4], village: [4, 5], big: [5, 6] } };
const folkAt = (level, [lo, hi], rnd) => { const l = Math.max(1, level + between(lo, hi, rnd)); return [stageForLevel(l), l]; };
export function villageFolk(rnd = Math.random, size = 'village', level = 15) {
  const folk = [], S = FOLK_STEP;
  const [plain, evolved] = size === 'small' ? [between(3, 5, rnd), 1] : size === 'big' ? [between(8, 10, rnd), between(3, 4, rnd)] : [between(6, 8, rnd), between(2, 3, rnd)];
  for (let i = plain; i > 0; i--) folk.push(folkAt(level, S.plain, rnd));
  for (let i = evolved; i > 0; i--) folk.push(folkAt(level, S.evolved, rnd));
  if (size === 'big') folk.push(folkAt(level, S.captain, rnd));
  folk.push(folkAt(level, (S.chief[size] || S.chief.village), rnd));
  return folk;
}
// are its folk the ones a village of this level holds? (villages saved before 2026-12-01 had fixed levels)
export const folkFit = (v) => v.folk.every(([, l]) => l >= v.level + FOLK_STEP.plain[0] && l <= v.level + FOLK_STEP.chief.big[1]);
// give an older village its level (where it stands) and, if its folk are out of step, new folk
export function levelVillage(v, level, rnd = Math.random) {
  if (v.level === level && folkFit(v)) return false;
  v.level = level;
  if (!folkFit(v)) { v.folk = villageFolk(rnd, v.size, level); v.dead = []; v.fell = null; }
  return true;
}

// A new village at (x, z) for this region's race, of the wild level there
export function newVillage(x, z, region, rnd = Math.random, size = 'village', level = 15) {
  const race = raceForRegion(region, rnd);
  level = Math.max(1, Math.round(level));
  return { id: `v${Date.now().toString(36)}${Math.floor(rnd() * 1296).toString(36)}`, x: Math.round(x), z: Math.round(z), race, size, level, folk: villageFolk(rnd, size, level), dead: [], looted: false };
}

// What each of the folk does: the last is the chief, a big village's one before it the captain;
// the first plain ones keep the gates (one at a camp, two elsewhere), the next keeps the lookout
// up the watchtower (no tower at a camp), and the rest are the workers.
export const hasTower = (v) => v.size !== 'small';
export function folkRole(v, i) {
  const n = v.folk.length;
  if (i === n - 1) return 'chief';
  if (v.size === 'big' && i === n - 2) return 'captain';
  const gates = v.size === 'small' ? 1 : 2;
  if (i < gates) return 'guard';
  if (i === gates && hasTower(v)) return 'lookout';
  return 'worker';
}

// Looting the chest leaves the village in ruins; its huts go up again one by one until, at `ruined`
// (the time it stands whole again), new folk move in
export function ruinVillage(v, now = Date.now()) {
  v.ruined = now + VILLAGE_REBUILD_MS;
  v.dead = [];
  v.fell = null;
}
// how many of the huts stand (all of them unless it is in ruins)
export function hutsStanding(v, now = Date.now()) {
  const huts = sizeOf(v).huts;
  if (!v.ruined) return huts;
  const done = 1 - (v.ruined - now) / VILLAGE_REBUILD_MS;
  return Math.max(0, Math.min(huts, Math.floor(done * (huts + 1))));
}
// the village is whole again: new folk, nobody beaten (true when it was rebuilt just now)
export function rebuildVillage(v, now = Date.now(), rnd = Math.random) {
  if (!v.ruined || now < v.ruined) return false;
  v.ruined = null;
  v.folk = villageFolk(rnd, v.size, v.level || 15);
  v.dead = [];
  return true;
}
// one of the folk fell (`fell`: when the last one did, so the village fills up again while you are away)
export function folkFell(v, i, now = Date.now()) {
  if (v.dead.includes(i)) return false;
  v.dead.push(i);
  v.fell = now;
  return true;
}
// replace the fallen, one every VILLAGE_REGROW_MS since the last fell (the first to fall come back first);
// how many came back
export function regrowFolk(v, now = Date.now()) {
  if (!v.dead.length || !v.fell || v.ruined) return 0;
  const n = Math.min(v.dead.length, Math.floor((now - v.fell) / VILLAGE_REGROW_MS));
  if (n <= 0) return 0;
  v.dead.splice(0, n);
  v.fell = v.dead.length ? v.fell + n * VILLAGE_REGROW_MS : null;
  return n;
}

export const villageName = (v) => `${v.size === 'big' ? 'Great ' : ''}${VILLAGE_NAME[v.race] || 'Monster Village'}${v.size === 'small' ? ' (camp)' : ''}${v.ruined ? ' (ruins)' : ''}`;
export const villageCleared = (v) => v.folk.every((_, i) => v.dead.includes(i));

// What the chest holds: coins and a few things, more for a stronger chief
export function villageLoot(v, rnd = Math.random) {
  const chief = Math.max(...v.folk.map(([, l]) => l));
  const items = [['big_potion', between(1, 2, rnd)], ['potion', between(2, 4, rnd)]];
  const rare = ['silver_ore', 'gold_ore', 'iron_ore', 'iron_sword', 'chainmail', 'hand_axe', 'iron_mace'];
  for (let i = 0; i < 2; i++) items.push([rare[Math.floor(rnd() * rare.length)], 1]);
  if (v.size === 'big') for (let i = 0; i < 2; i++) items.push([rare[Math.floor(rnd() * rare.length)], 1]);
  return { coins: 300 + chief * 20 + between(0, 200, rnd), items };
}
