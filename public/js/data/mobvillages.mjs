// Monster villages: camps of one monster race out in the wilds, a few kilometres from the towns.
// Each holds plain monsters of the race, a couple that have made their first evolution (level 20)
// and a chief that has made its second (level 50), with the village chest in the middle. When every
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
export const VILLAGE_NAME = { goblin: 'Goblin Village', slime: 'Slime Pools', fairy: 'Fae Hollow', lizardman: 'Lizardfolk Camp', naga: 'Naga Nest', dragonewt: 'Dragonewt Roost' };

export const raceForRegion = (region, rnd = Math.random) => {
  const list = REGION_RACES[region] || REGION_RACES.heart;
  return list[Math.floor(rnd() * list.length)];
};
const between = (a, b, rnd) => a + Math.floor(rnd() * (b - a + 1));

// Who lives there: [stage, level] for each monster; the last one is the chief.
// small: 3 to 5 plain ones (8 to 15), one evolved once (20 to 24), a chief evolved once (25 to 30).
// village: 6 to 8 plain (10 to 19), 2 or 3 evolved once (20 to 28), a chief evolved twice (50 to 55).
// big: 8 to 10 plain (15 to 19), 3 or 4 evolved once (20 to 35), a captain evolved twice (50 to 60)
// and a chief evolved three times (100 to 110).
export function villageFolk(rnd = Math.random, size = 'village') {
  const folk = [];
  if (size === 'small') {
    for (let i = between(3, 5, rnd); i > 0; i--) folk.push([0, between(8, 15, rnd)]);
    folk.push([1, between(20, 24, rnd)], [1, between(25, 30, rnd)]);
  } else if (size === 'big') {
    for (let i = between(8, 10, rnd); i > 0; i--) folk.push([0, between(15, 19, rnd)]);
    for (let i = between(3, 4, rnd); i > 0; i--) folk.push([1, between(20, 35, rnd)]);
    folk.push([2, between(50, 60, rnd)], [3, between(100, 110, rnd)]);
  } else {
    for (let i = between(6, 8, rnd); i > 0; i--) folk.push([0, between(10, 19, rnd)]);
    for (let i = between(2, 3, rnd); i > 0; i--) folk.push([1, between(20, 28, rnd)]);
    folk.push([2, between(50, 55, rnd)]);
  }
  return folk;
}

// A new village at (x, z) for this region's race
export function newVillage(x, z, region, rnd = Math.random, size = 'village') {
  const race = raceForRegion(region, rnd);
  return { id: `v${Date.now().toString(36)}${Math.floor(rnd() * 1296).toString(36)}`, x: Math.round(x), z: Math.round(z), race, size, folk: villageFolk(rnd, size), dead: [], looted: false };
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
  v.folk = villageFolk(rnd, v.size);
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
