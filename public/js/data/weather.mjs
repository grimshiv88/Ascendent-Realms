// The weather. Every land has its own: rain and thunderstorms over the Heartland, sandstorms in the
// deserts, snow and blizzards on the ice and the high mountains, ash over the volcanoes, thick fog
// in the swamps and the Dark Forests. Fronts drift across the land with the wind, so walking far
// enough takes you out of the rain.
//
// Nothing here is rolled by chance on one player's computer: the weather at a spot is worked out
// from the spot and the realm's shared clock (data/clock.mjs), so every player standing there sees
// the same sky, the same lightning and the same tornado, with nothing sent between them. The game's
// own server only adds the weather an admin calls (setOrders below).
import { sample, safeZoneAt, placesWithPositions, safeRadius, isFixedPlot, isPrepared, PLOT, WILD_SITES, toWorld } from './world-layout.mjs';
import { now as realmNow, gameTime } from './clock.mjs';
import { ORDER_KINDS, cleanOrder, makeOrder } from './weathercall.mjs';

export const KINDS = {
  clear: ['Clear', ''],
  cloudy: ['Overcast', '☁️'],
  rain: ['Rain', '🌧️'],
  storm: ['Thunderstorm', '⛈️'],
  snow: ['Snow', '🌨️'],
  blizzard: ['Blizzard', '❄️'],
  sand: ['Sandstorm', '🏜️'],
  ash: ['Ashfall', '🌋'],
  fog: ['Fog', '🌫️'],
  heat: ['Fierce heat', '🥵'],
  tornado: ['Tornado', '🌪️'],
};

// Each kind of land: how much of the time it rains (`rain`), how much of that rain turns severe
// (`storm`: thunder, or a blizzard where it is cold), how often a dry wind lifts the dust (`dust`,
// and what it carries), how often fog lies (`fog`, more at dawn), how fierce the midday heat is
// (`heat`), whether it is always cold, and how readily tornadoes form (`twist`).
export const CLIMATES = {
  forest: { rain: 0.09, storm: 0.3, fog: 0.1 },
  hills: { rain: 0.09, storm: 0.3, fog: 0.1 },
  lakeland: { rain: 0.1, storm: 0.25, fog: 0.16 },
  plains: { rain: 0.08, storm: 0.4, fog: 0.06, twist: 1 },
  jungle: { rain: 0.18, storm: 0.35, fog: 0.14 },
  darkwood: { rain: 0.1, storm: 0.2, fog: 0.3 },
  highland: { rain: 0.1, storm: 0.35, fog: 0.14 },
  volcanic: { rain: 0.04, storm: 0.5, dust: 0.22, carries: 'ash', fog: 0.04, heat: 0.5 },
  steppe: { rain: 0.06, storm: 0.4, dust: 0.1, twist: 0.8 },
  badlands: { rain: 0.03, storm: 0.6, dust: 0.2, heat: 0.8, twist: 0.6 },
  fae: { rain: 0.08, storm: 0, fog: 0.3 },
  swamp: { rain: 0.15, storm: 0.3, fog: 0.34 },
  icefield: { rain: 0.14, storm: 0.35, fog: 0.1, cold: true },
  desert: { rain: 0.015, storm: 0.5, dust: 0.24, heat: 1, twist: 0.7 },
  oasis: { rain: 0.03, storm: 0.3, dust: 0.1, heat: 0.7 },
  savannah: { rain: 0.05, storm: 0.55, dust: 0.1, heat: 0.7, twist: 0.4 },
  sea: { rain: 0.1, storm: 0.4, fog: 0.12 },
};
// the weather where this player stands, for the screen to show (set by the world each frame)
export const HERE = { kind: 'clear' };
export const SNOW_LINE = 620;   // metres: above this, rain falls as snow in any land
const FRONT_M = 6500;           // how wide a weather front is, about
const FRONT_MIN = 13;           // real minutes for the weather over one spot to change by itself
const RAIN_MIN = 10;            // (rain comes and goes faster than that: short showers, long dry spells)
const DRIFT = [4, 3];           // metres a second the fronts drift (down the prevailing wind)

// ---------- smooth chance, the same for everyone ----------
function hash(a, b, c, seed) {
  let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1440662683) ^ Math.imul(seed, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n = Math.imul(n ^ (n >>> 15), 2246822519);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
const fade = (t) => t * t * (3 - 2 * t);
function noise3(x, y, z, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = fade(x - ix), fy = fade(y - iy), fz = fade(z - iz);
  const at = (a, b, c) => hash(ix + a, iy + b, iz + c, seed);
  const lo = (at(0, 0, 0) * (1 - fx) + at(1, 0, 0) * fx) * (1 - fy) + (at(0, 1, 0) * (1 - fx) + at(1, 1, 0) * fx) * fy;
  const hi = (at(0, 0, 1) * (1 - fx) + at(1, 0, 1) * fx) * (1 - fy) + (at(0, 1, 1) * (1 - fx) + at(1, 1, 1) * fx) * fy;
  return lo * (1 - fz) + hi * fz;
}
// a front: a value that changes smoothly from place to place and from minute to minute
function front(seed, x, z, ms, mins = FRONT_MIN) {
  const s = ms / 1000, u = (x - DRIFT[0] * s) / FRONT_M, v = (z - DRIFT[1] * s) / FRONT_M, w = ms / 60000 / mins;
  return noise3(u, v, w, seed) * 0.65 + noise3(u * 2.3, v * 2.3, w * 2.3, seed + 50) * 0.35;
}
// How much of the time a front's value lies below `v` (0 to 1), measured once from the front itself:
// with it, "rain 0.09" means just that, rain 9% of the time
const SPREAD = (() => {
  const all = [];
  for (let i = 0; i < 4096; i++) all.push(front(9, i * 7919.37, i * 4273.11, i * 311111.7));
  all.sort((a, b) => a - b);
  return Array.from({ length: 129 }, (_, i) => all[Math.min(all.length - 1, Math.round((i / 128) * (all.length - 1)))]);
})();
function share(v) {
  let lo = 0, hi = 128;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (SPREAD[mid] <= v) lo = mid; else hi = mid; }
  const span = SPREAD[hi] - SPREAD[lo];
  return Math.max(0, Math.min(1, (lo + (span > 0 ? (v - SPREAD[lo]) / span : 0)) / 128));
}
const ramp = (v, from, over) => Math.max(0, Math.min(1, (v - from) / over));
const smooth = (v, a, b) => fade(Math.max(0, Math.min(1, (v - a) / (b - a))));

// ---------- weather an admin called (see weathercall.mjs) ----------
// Inside an order's ring it is that weather, whatever the land's own would be. Kept by the game's
// server and sent to every player; in the preview (no server) it is kept on the one computer.
let orders = [];
export function setOrders(list) { orders = (Array.isArray(list) ? list : []).map(cleanOrder).filter(Boolean); }
export const getOrders = () => orders;
export { ORDER_KINDS, cleanOrder, makeOrder };

// ---------- the weather at a spot ----------
const _s = {};
// what the land is like at (x, z), for the weather: its kind and its height
export function groundFor(x, z) { const g = sample(x, z, _s); return { biome: g.biome, h: g.h }; }

// The weather at (x, z) now. Every number runs 0 to 1:
//   rain, snow, dust  what is falling or blowing (`carries`: 'sand' or 'ash' for the dust)
//   severe            a thunderstorm (or a blizzard where it is cold); thunder: lightning strikes
//   fog, overcast, wind, heat, cold
//   kind              its name (see KINDS), `wx`, `wz` the way the wind blows
export function weatherAt(x, z, ms = realmNow(), out = {}) {
  const g = sample(x, z, _s);
  return weatherFor(g.biome, g.h, x, z, ms, out);
}
export function weatherFor(biome, h, x, z, ms = realmNow(), out = {}) {
  const c = CLIMATES[biome] || CLIMATES.sea;
  let cold = !!c.cold || (h > SNOW_LINE && biome !== 'volcanic');
  const hour = gameTime(ms).hour;
  const wet = share(front(1, x, z, ms, RAIN_MIN));
  let fall = ramp(wet, 1 - c.rain, c.rain * 0.5);
  let gather = ramp(wet, 1 - c.rain - 0.05, 0.05); // (the clouds come in just before the rain)
  let severe = c.storm && fall > 0.35 ? ramp(share(front(2, x, z, ms)), 1 - c.storm, 0.1) * ramp(fall, 0.35, 0.3) : 0;
  let dust = c.dust ? ramp(share(front(3, x, z, ms)), 1 - c.dust, c.dust * 0.5) * (1 - fall) : 0;
  let carries = c.carries || 'sand';
  const dawn = Math.max(0, 1 - Math.abs(hour - 6.2) / 2.5);
  let fog = c.fog ? ramp(share(front(4, x, z, ms)), 1 - c.fog * (1 + dawn), 0.06) * (1 - dust) * (1 - severe) : 0;
  let heat = c.heat && h < 500 ? c.heat * smooth(1 - Math.abs(hour - 13.5) / 4.5, 0.2, 0.7) : 0;
  let gale = 0;

  for (const o of orders) {
    if (ms < o.from || ms > o.until || o.k === 'tornado') continue;
    const d = Math.hypot(x - o.x, z - o.z);
    if (d > o.r) continue;
    const k = (1 - smooth(d, o.r * 0.75, o.r)) * Math.min(1, (ms - o.from) / 15000, (o.until - ms) / 15000);
    fall *= 1 - k; gather *= 1 - k; severe *= 1 - k; dust *= 1 - k; fog *= 1 - k; heat *= 1 - k;
    if (k > 0.5) cold = o.k === 'snow' || o.k === 'blizzard';
    if (o.k === 'rain' || o.k === 'snow') { fall += 0.8 * k; gather += k; }
    else if (o.k === 'storm' || o.k === 'blizzard') { fall += k; gather += k; severe += k; }
    else if (o.k === 'sand' || o.k === 'ash') { dust += k; if (k > 0.5) carries = o.k; }
    else if (o.k === 'fog') fog += k;
    else if (o.k === 'heat') heat += k;
  }
  // under a tornado the sky is black and the wind howls
  for (const tw of twistersNear(x, z, ms, 1800)) {
    const k = (1 - Math.hypot(x - tw.x, z - tw.z) / 1800) * tw.power;
    gather = Math.max(gather, Math.sqrt(k)); gale = Math.max(gale, k);
    if (!tw.dry && !cold) { severe = Math.max(severe, k); fall = Math.max(fall, k * 0.6); }
  }

  out.rain = cold ? 0 : fall;
  out.snow = cold ? fall : 0;
  out.dust = dust;
  out.carries = carries;
  out.severe = severe;
  out.thunder = cold ? 0 : severe;
  out.fog = fog;
  out.overcast = Math.min(1, Math.max(gather, dust * 0.7, fog * 0.6));
  out.wind = Math.min(1, 0.2 + 0.25 * fall + 0.55 * severe + 0.6 * dust + gale);
  out.heat = heat * (1 - out.overcast);
  out.cold = cold ? 0.35 + 0.65 * severe : 0;
  const a = Math.atan2(DRIFT[1], DRIFT[0]) + (noise3(x / 30000, z / 30000, ms / 1500000, 7) - 0.5) * 1.2;
  out.wx = Math.cos(a); out.wz = Math.sin(a);
  out.kind = severe > 0.3 ? (cold ? 'blizzard' : 'storm') : fall > 0.05 ? (cold ? 'snow' : 'rain') : dust > 0.05 ? carries : fog > 0.25 ? 'fog'
    : out.heat > 0.5 ? 'heat' : out.overcast > 0.5 ? 'cloudy' : 'clear';
  return out;
}

// ---------- what the weather does to you ----------
// how fast you move (1 = as always): a blizzard and a sandstorm are hard going
export const paceIn = (w) => Math.max(0.6, 1 - 0.1 * w.snow - 0.22 * w.snow * w.severe - (w.carries === 'ash' ? 0.08 : 0.25) * w.dust - 0.06 * w.thunder);
// how far monsters notice you (1 = as always): fog, driving snow and blowing sand hide you
export const sightIn = (w) => Math.max(0.35, 1 - 0.6 * w.fog - (w.carries === 'ash' ? 0.25 : 0.55) * w.dust - 0.5 * w.snow * w.severe - 0.15 * w.rain);
// how fast you grow hungry and tired (1 = as always): heat and cold both wear you down
export const hungerIn = (w) => 1 + 0.6 * w.heat + 0.3 * w.cold;
export const tiringIn = (w) => 1 + 0.5 * w.heat + 0.4 * w.cold;
// how thick the air is to look through (added to the land's own haze, see atmosphere.js)
export const hazeIn = (w) => 0.002 * w.rain + 0.002 * w.thunder + 0.003 * w.snow + 0.022 * w.snow * w.severe + (w.carries === 'ash' ? 0.006 : 0.03) * w.dust + 0.016 * w.fog;
export const RAIN_OUT = 0.3;      // rain this hard puts out fires and waters the crops
export const CHILL = { from: 0.75, every: 6, share: 0.03, fire: 9 }; // a blizzard: 3% of your health every 6 s, unless a fire is within 9 m
export const LIGHTNING = { warn: 1.8, hit: 3, near: 8, share: 0.35, nearShare: 0.12, every: 75, tree: 9 };
export const WINDFALL = { from: 0.7, every: 30, reach: 16, share: 0.22 }; // trees brought down by a gale
export const ROCKSLIDE = { every: 150, reach: 60, warn: 3, share: 0.25, rocks: 12 };
export const FLOOD = { from: 0.6, after: 50, rise: 1.7, flow: 3.5 };
export const QUICKSAND = { sink: 0.22, out: 0.5, deep: 1, share: 0.06 };

// ---------- lightning ----------
// The bolts that fall between two moments within `reach` metres of (x, z): [{ x, z, at }]. The land
// is cut into squares; each second, each square under a storm may take one.
const BOLT_CELL = 300, BOLT_CHANCE = 0.004;
export function strikesIn(x, z, ms0, ms1, reach = 900) {
  const list = [];
  const s0 = Math.floor(ms0 / 1000), s1 = Math.floor(ms1 / 1000);
  if (s1 - s0 > 5) return list; // (the game was paused: the bolts that fell meanwhile are gone)
  const cx0 = Math.floor((x - reach) / BOLT_CELL), cx1 = Math.floor((x + reach) / BOLT_CELL);
  const cz0 = Math.floor((z - reach) / BOLT_CELL), cz1 = Math.floor((z + reach) / BOLT_CELL);
  const w = {};
  for (let s = s0 + 1; s <= s1; s++) {
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
      const roll = hash(cx, cz, s, 21);
      if (roll > BOLT_CHANCE) continue;
      const bx = (cx + hash(cx, cz, s, 22)) * BOLT_CELL, bz = (cz + hash(cx, cz, s, 23)) * BOLT_CELL;
      if (roll > BOLT_CHANCE * weatherAt(bx, bz, s * 1000, w).thunder) continue;
      list.push({ x: bx, z: bz, at: s * 1000 + hash(cx, cz, s, 24) * 1000 });
    }
  }
  return list;
}

// ---------- tornadoes ----------
// A tornado forms now and then over the open plains, the steppe, the badlands and the desert (there
// a dry one, a pillar of sand). It wanders for a few minutes and blows itself out, and it never
// comes near a town, a village or a harbour.
export const TWISTER = { cell: 4000, slotMin: 8, lifeS: 240, speed: 5.5, chance: 0.12, pull: 60, core: 7, tall: 320, share: 0.18, sight: 3000 };
const twistCache = new Map(); // "cx,cz" -> how readily tornadoes form there, and whether dry
function twistAt(cx, cz) {
  const key = `${cx},${cz}`;
  let v = twistCache.get(key);
  if (!v) {
    const g = sample((cx + 0.5) * TWISTER.cell, (cz + 0.5) * TWISTER.cell, _s);
    const c = CLIMATES[g.biome];
    v = { much: g.h > 1 && g.h < SNOW_LINE ? c?.twist || 0 : 0, dry: !!c?.dust };
    if (twistCache.size > 2000) twistCache.clear();
    twistCache.set(key, v);
  }
  return v;
}
let safeRings = null;
// how far (x, z) is outside the nearest safe place (0 or less: inside one)
function outsideSafe(x, z) {
  safeRings ||= placesWithPositions().filter((p) => !p.cave).map((p) => [p.x, p.z, safeRadius(p)]);
  let best = Infinity;
  for (const [px, pz, r] of safeRings) { const dx = px - x, dz = pz - z; if (Math.abs(dx) < 600 && Math.abs(dz) < 600) best = Math.min(best, Math.hypot(dx, dz) - r); }
  return best > 0 && safeZoneAt(x, z) ? 0 : best;
}
function twisterNow(id, sx, sz, heading, t0, lifeS, dry, ms) {
  const t = (ms - t0) / 1000;
  if (t < 0 || t > lifeS) return null;
  const sway = Math.sin(t / 17 + id) * 40;
  const dx = Math.cos(heading), dz = Math.sin(heading);
  const x = sx + dx * TWISTER.speed * t - dz * sway, z = sz + dz * TWISTER.speed * t + dx * sway;
  const power = Math.min(1, t / 20, (lifeS - t) / 30) * smooth(outsideSafe(x, z), 60, 220);
  return power > 0.01 ? { id, x, z, power, dry, age: t } : null;
}
// the tornadoes within `reach` metres of (x, z) now: [{ id, x, z, power 0-1, dry, age }]
export function twistersNear(x, z, ms = realmNow(), reach = TWISTER.sight) {
  const list = [];
  const slotMs = TWISTER.slotMin * 60000, slot = Math.floor(ms / slotMs);
  const far = reach + TWISTER.speed * TWISTER.lifeS + 60; // (one that set off this far away may have come this near)
  const cx0 = Math.floor((x - far) / TWISTER.cell), cx1 = Math.floor((x + far) / TWISTER.cell);
  const cz0 = Math.floor((z - far) / TWISTER.cell), cz1 = Math.floor((z + far) / TWISTER.cell);
  for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
    const roll = hash(cx, cz, slot, 31);
    if (roll > TWISTER.chance) continue;
    const land = twistAt(cx, cz);
    if (roll > TWISTER.chance * land.much) continue;
    const id = (hash(cx, cz, slot, 32) * 1e6) | 0;
    const tw = twisterNow(id, (cx + hash(cx, cz, slot, 33)) * TWISTER.cell, (cz + hash(cx, cz, slot, 34)) * TWISTER.cell,
      hash(cx, cz, slot, 35) * Math.PI * 2, slot * slotMs + hash(cx, cz, slot, 36) * (slotMs - TWISTER.lifeS * 1000), TWISTER.lifeS, land.dry, ms);
    if (tw && Math.hypot(tw.x - x, tw.z - z) < reach) list.push(tw);
  }
  for (const o of orders) {
    if (o.k !== 'tornado') continue;
    const tw = twisterNow((o.from % 1e6) | 0, o.x, o.z, o.h, o.from, (o.until - o.from) / 1000, false, ms);
    if (tw && Math.hypot(tw.x - x, tw.z - z) < reach) list.push(tw);
  }
  return list;
}

// ---------- quicksand ----------
// Patches of quicksand lie in the desert, and sinking bog in the swamps: always in the same places,
// on flat ground, away from towns, farms and anyone's land. [{ x, z, r, bog }] within `reach` metres.
const SAND_CELL = 28, SAND_CHANCE = { desert: 0.16, swamp: 0.07 };
const sandCache = new Map();
// (never by a town, a village, a cave mouth, a camp or a tower: within 150 m of any of them)
let keepOff = null;
function nearSomewhere(x, z) {
  if (!keepOff) {
    keepOff = new Map();
    for (const p of [...placesWithPositions(), ...WILD_SITES.map(([, px, py]) => ({ ...toWorld(px, py), r: 60 }))]) {
      const key = `${Math.floor(p.x / 400)},${Math.floor(p.z / 400)}`;
      if (!keepOff.has(key)) keepOff.set(key, []);
      keepOff.get(key).push(p);
    }
  }
  const gx = Math.floor(x / 400), gz = Math.floor(z / 400);
  for (let ix = gx - 1; ix <= gx + 1; ix++) for (let iz = gz - 1; iz <= gz + 1; iz++) {
    for (const p of keepOff.get(`${ix},${iz}`) || []) if (Math.hypot(p.x - x, p.z - z) < 150 + (p.r || 0)) return true;
  }
  return false;
}
function sandIn(cx, cz) {
  const key = `${cx},${cz}`;
  let v = sandCache.get(key);
  if (v === undefined) {
    v = null;
    const roll = hash(cx, cz, 0, 41);
    if (roll < 0.16) {
      const x = (cx + 0.2 + hash(cx, cz, 0, 42) * 0.6) * SAND_CELL, z = (cz + 0.2 + hash(cx, cz, 0, 43) * 0.6) * SAND_CELL;
      const r = 2.5 + hash(cx, cz, 0, 44) * 3.5;
      const g = sample(x, z, _s);
      if (roll < (SAND_CHANCE[g.biome] || 0) && g.h > g.water + 0.25 && g.coast > 60 && !g.lake) {
        const h = g.h, reach = r + 30;
        let top = h; // (it lies level, on ground that is all but level)
        const flat = [[r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dz]) => { const e = sample(x + dx, z + dz, _s).h; top = Math.max(top, e); return Math.abs(e - h) < 0.15; });
        const free = flat && [[0, 0], [reach, 0], [-reach, 0], [0, reach], [0, -reach]].every(([dx, dz]) => !safeZoneAt(x + dx, z + dz) && !isFixedPlot(Math.floor((x + dx) / PLOT), Math.floor((z + dz) / PLOT)));
        if (free && !nearSomewhere(x, z)) v = { x, z, r, y: top, bog: g.biome === 'swamp' };
      }
    }
    if (sandCache.size > 6000) sandCache.clear();
    sandCache.set(key, v);
  }
  return v;
}
export function quicksandNear(x, z, reach = 70) {
  const list = [];
  for (let cx = Math.floor((x - reach) / SAND_CELL); cx <= Math.floor((x + reach) / SAND_CELL); cx++) {
    for (let cz = Math.floor((z - reach) / SAND_CELL); cz <= Math.floor((z + reach) / SAND_CELL); cz++) {
      const p = sandIn(cx, cz);
      if (p && !isPrepared(p.x, p.z)) list.push(p);
    }
  }
  return list;
}
