// Merchant caravans: townsfolk with a business load a wagon and drive it to another town to sell
// their goods there, then load up again and drive home. Shared by the game and the server.
//
// - Routes join each town, village, monster homeland and harbour to its nearest neighbours on the
//   same land (never over open water). Two caravans work each route, one from each end.
// - Every caravan keeps to a fixed timetable (from the realm's clock), so every player sees the
//   same wagon in the same place: it drives out (SPEED), rests at the far end (REST) with its goods
//   for sale, drives home, and rests there.
// - What it carries is what is scarce where it is going (data/goods.mjs): from a harbour it brings
//   goods shipped in from other lands; to a harbour or between towns it carries this land's own goods
//   and food. Only halal food.
// - Each merchant hires guards from the Guild (the same hunters as data/hire.mjs). On some trips
//   monsters lie in wait on the road. Where no player sees it, the guards drive them off or the
//   wagon is lost (decided by the trip's own dice, the same for everyone); where you are there, you
//   see the fight and can help.
// - Players with a Guild Card take escort work at the Main Guild Hall: be at the wagon when it sets
//   out, stay with it to the end, and the merchant pays you there.
import { PLACES, toWorld, sample, HOME_TOWN_R } from './world-layout.mjs';
import { HARBOURS, harbourPoint } from './boats.mjs';
import { CITY_R, ROAD_ANGLES } from './citylevels.mjs';
import { richIn, onlyIn, standing } from './goods.mjs';
import { BODYGUARDS } from './hire.mjs';
import { ITEMS } from './items.mjs';
import { wildLevelAt } from './wilds.mjs';
import { seeded } from './birth.mjs';

export const SPEED = 5;                    // m/s on the road (a loaded wagon at a steady trot)
export const REST_MS = 10 * 60 * 1000;     // how long it stands at each end with its goods for sale
export const MAX_ROUTE = 45000;            // no route longer than this (metres) in the Heartland, full of villages;
export const MAX_ROUTE_WILD = 85000;       // the monster lands have few towns, far apart
export const SEE_R = 400;                  // a caravan is drawn (and its fights played out) this close to you
export const ESCORT_R = 150;               // an escort counts as with the wagon within this many metres
export const ESCORT_SHARE = 0.6;           // and must be with it for this share of the road to be paid
export const JOIN_LATE_MS = 5 * 60 * 1000; // an escort may catch up with it this long after it sets out
export const ESCORT_AHEAD_MS = 60 * 60 * 1000; // the Guild posts escort work for caravans leaving within this
export const ESCORT_FROM = 25000;          // from towns this close to the Guild Hall
export const AMBUSH_CHANCE = 0.4;          // a trip's chance of monsters lying in wait on the road
export const WAGON_HP = 600;               // the wagon (and its goods) can take this much before it is lost

const EPOCH = Date.UTC(2026, 9, 27);
// the folk who run caravans in each land (and the Guild hunters they hire there)
const FOLK = {
  heart: ['dwarf', 'hobbit', 'elf', 'beastkin', 'giant'], peaks: ['dragonewt'], warrens: ['goblin'], fae: ['fairy'],
  mire: ['lizardman', 'naga'], frost: ['dwarf', 'giant'], sun: ['beastkin', 'hobbit'],
};
const FIRST = ['Hadi', 'Yusuf', 'Bilqis', 'Tariq', 'Mariam', 'Idris', 'Salma', 'Harun', 'Layla', 'Zayd', 'Ruqayya', 'Ilyas', 'Amina', 'Nuh', 'Safiya', 'Dawud', 'Hafsa', 'Musa'];
const HOUSE = ['Brightwheel', 'Oakcart', 'Saltroad', 'Goldmile', 'Stonebridge', 'Longhaul', 'Ambervale', 'Ironhoof', 'Greenfield', 'Copperway', 'Riverbend', 'Duneward'];
const WARES = { local: 'goods of this land', import: 'goods shipped in from other lands', mixed: 'food and goods of this land' };
// food every caravan can carry (all halal)
const SUPPLIES = ['bread', 'apple', 'water_flask', 'herbal_tea', 'honey_cake', 'date_bowl', 'lentil_soup', 'potion'];
const sellable = (id) => !!ITEMS[id] && ITEMS[id].price > 0 && !/^raw_/.test(id);

// ---------- the stops ----------
function stopOf(p, toward) {
  // where the wagon stands: outside a city's walls by the gate on its road out, outside a homeland's
  // gate, a little way out of a village, and on the landward side of a harbour's quay
  const a = Math.atan2(toward.x - p.x, toward.z - p.z);
  if (p.harbour) { const h = harbourPoint(p, 0, -64); return { x: h.x, z: h.z }; }
  if (p.city || p.home) {
    const gates = Object.values(ROAD_ANGLES);
    const g = gates.reduce((b, ga) => (Math.cos(ga - a) > Math.cos(b - a) ? ga : b));
    const r = p.city ? CITY_R + 26 : HOME_TOWN_R + 22;
    return { x: p.x + Math.sin(g) * r, z: p.z + Math.cos(g) * r };
  }
  return { x: p.x + Math.sin(a) * 60, z: p.z + Math.cos(a) * 60 };
}
const STOPS = [
  ...PLACES.filter((p) => p.city || p.village || p.home).map((p) => {
    const w = toWorld(p.px, p.py);
    return { id: p.id, name: p.name, region: p.region, x: w.x, z: w.z, city: !!p.city, home: !!p.home, kind: p.city ? 'city' : p.village ? 'village' : 'home' };
  }),
  ...HARBOURS.map((h) => ({ ...h, id: `harbour_${h.id}`, name: h.name, kind: 'harbour' })),
];
export const stopById = (id) => STOPS.find((s) => s.id === id) || null;
export const stopWord = (s) => (s.kind === 'harbour' ? s.name : `${s.name}${s.kind === 'village' ? ' (village)' : ''}`);

// ---------- the routes ----------
const _s = {};
const wetAt = (x, z) => { const s = sample(x, z, _s); return !s.region || s.water > s.h + 0.4; }; // (a ford or a marsh puddle is fine)
// the road: a gentle curve from one stop to the other, as points with the distance along it
function roadBetween(a, b, bend) {
  const A = stopOf(a, b), B = stopOf(b, a);
  const dx = B.x - A.x, dz = B.z - A.z, len = Math.hypot(dx, dz);
  const cx = (A.x + B.x) / 2 - (dz / len) * len * bend, cz = (A.z + B.z) / 2 + (dx / len) * len * bend;
  const n = Math.max(8, Math.ceil(len / 400));
  const pts = [];
  let total = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    const x = u * u * A.x + 2 * u * t * cx + t * t * B.x, z = u * u * A.z + 2 * u * t * cz + t * t * B.z;
    if (i) total += Math.hypot(x - pts[pts.length - 1].x, z - pts[pts.length - 1].z);
    pts.push({ x, z, d: total });
  }
  // (the ends are on dry ground by the towns; anywhere between, water means no road)
  for (let i = 1; i < pts.length - 1; i++) if (wetAt(pts[i].x, pts[i].z)) return null;
  return { pts, len: total };
}
export const ROUTES = [];
{
  const seen = new Set();
  for (const a of STOPS) {
    const near = STOPS.filter((b) => b !== a && b.region === a.region)
      .map((b) => [b, Math.hypot(b.x - a.x, b.z - a.z)]).filter(([, d]) => d < (a.region === 'heart' ? MAX_ROUTE : MAX_ROUTE_WILD)).sort((p, q) => p[1] - q[1]).slice(0, 2);
    for (const [b] of near) {
      const key = [a.id, b.id].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const rnd = seeded(`route:${key}`);
      const b0 = (rnd() - 0.5) * 0.16;
      let road = null;
      for (const bend of [b0, -b0 * 2.2, 0.22, -0.22, 0.35, -0.35]) if ((road = roadBetween(a, b, bend))) break;
      if (!road) continue;
      ROUTES.push({ id: key, a: a.id, b: b.id, region: a.region, ...road, travel: Math.round((road.len / SPEED) * 1000) });
    }
  }
}
export const routeById = (id) => ROUTES.find((r) => r.id === id) || null;
// a point along a route's road, `d` metres from end a: { x, z, heading }
export function pointOn(route, d) {
  const P = route.pts;
  d = Math.max(0, Math.min(route.len, d));
  let lo = 0, hi = P.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].d <= d) lo = m; else hi = m; }
  const p = P[lo], q = P[hi], k = (d - p.d) / ((q.d - p.d) || 1);
  return { x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k, heading: Math.atan2(q.x - p.x, q.z - p.z) };
}

// ---------- the caravans and their timetable ----------
// Caravan k (0 or 1) of a route is based at its end a (k = 0) or b (k = 1). One round is: out to the
// far end, rest there, back home, rest at home.
export const roundMs = (route) => 2 * (route.travel + REST_MS);
// (the second sets out a quarter of a round later, so wagons leave each end at even spacing)
const offsetOf = (route, k) => Math.floor(seeded(`van:${route.id}`)() * roundMs(route)) + k * Math.floor(roundMs(route) / 4);
// the merchant who runs a caravan (always the same person)
export function merchantOf(route, k) {
  const rnd = seeded(`merchant:${route.id}:${k}`);
  const folk = FOLK[route.region] || FOLK.heart;
  const race = folk[Math.floor(rnd() * folk.length)];
  const name = `${FIRST[Math.floor(rnd() * FIRST.length)]} ${HOUSE[Math.floor(rnd() * HOUSE.length)]}`;
  return { name, race, folk };
}

// Where a caravan is at time `t`. A leg is one drive from one end to the other, with the rest after it.
// { key, route, k, n, leg (0 out, 1 back), from, to, depart, arrive, restEnd, onRoad, d (metres
//   from `from`), x, z, heading }
export function legAt(route, k, t) {
  const round = roundMs(route), off = offsetOf(route, k);
  const since = t - EPOCH - off;
  const n = Math.floor(since / round), u = since - n * round;
  const half = route.travel + REST_MS;
  const leg = u < half ? 0 : 1;
  const depart = EPOCH + off + n * round + leg * half;
  return legFrom(route, k, n, leg, depart, t);
}
function legFrom(route, k, n, leg, depart, t) {
  const home = k === 0 ? route.a : route.b, far = k === 0 ? route.b : route.a;
  const from = leg === 0 ? home : far, to = leg === 0 ? far : home;
  const forward = from === route.a;
  const arrive = depart + route.travel, restEnd = arrive + REST_MS;
  const d = Math.max(0, Math.min(route.len, ((t - depart) / 1000) * SPEED));
  const p = pointOn(route, forward ? d : route.len - d);
  return { key: `${route.id}#${k}#${n}#${leg}`, route, k, n, leg, from, to, depart, arrive, restEnd, onRoad: t < arrive, d, x: p.x, z: p.z, heading: forward ? p.heading : p.heading + Math.PI };
}
// the leg after this one (its departure is this one's rest's end)
export function nextLeg(L) {
  const leg = 1 - L.leg, n = L.n + (L.leg === 1 ? 1 : 0);
  return legFrom(L.route, L.k, n, leg, L.restEnd, L.restEnd);
}
// a leg by its key (an escort's job, a market's stock), as it stands at time t
export function legByKey(key, t) {
  const [rid, k, n, leg] = key.split('#');
  const route = routeById(rid);
  if (!route || !['0', '1'].includes(k) || !['0', '1'].includes(leg) || !/^-?\d{1,9}$/.test(n)) return null;
  const off = offsetOf(route, +k), half = route.travel + REST_MS;
  return legFrom(route, +k, +n, +leg, EPOCH + off + +n * roundMs(route) + +leg * half, t);
}
// every caravan within r metres of (x, z) at time t (on the road or resting at a stop)
export function caravansNear(x, z, r, t) {
  const out = [];
  for (const route of ROUTES) {
    // (a cheap test first: the route's two ends and its middle)
    const m = route.pts[route.pts.length >> 1], ends = [route.pts[0], route.pts[route.pts.length - 1], m];
    if (Math.min(...ends.map((p) => Math.hypot(p.x - x, p.z - z))) > route.len / 2 + r + 1000) continue;
    for (const k of [0, 1]) {
      const L = legAt(route, k, t);
      if (Math.hypot(L.x - x, L.z - z) < r) out.push(L);
    }
  }
  return out;
}

// ---------- what a caravan carries ----------
// What kind of goods a leg carries, and how many of each it has to sell (the same for everyone):
// [{ id, n, price }] priced for where it stands
export function cargoOf(L) {
  const rnd = seeded(`cargo:${L.key}`);
  const from = stopById(L.from), to = stopById(L.to), land = to.region;
  let pool, wares;
  if (from.kind === 'harbour') {
    // shipped in from other lands: what is scarce here first (found only elsewhere), then what is rare
    const elsewhere = Object.keys(FOLK).filter((l) => l !== land);
    const only = elsewhere.flatMap((l) => onlyIn(l)).filter((id) => standing(id, land) === 'rare');
    const rich = elsewhere.flatMap((l) => richIn(l)).filter((id) => standing(id, land) === 'import');
    pool = [...pick(rnd, [...new Set(only)], 3), ...pick(rnd, [...new Set(rich)], 2)];
    wares = 'import';
  } else if (to.kind === 'harbour') {
    pool = pick(rnd, [...onlyIn(land), ...richIn(land)], 5);
    wares = 'local';
  } else {
    pool = [...pick(rnd, [...onlyIn(land), ...richIn(land)], 3), ...pick(rnd, SUPPLIES, 2)];
    wares = 'mixed';
  }
  const goods = [...new Set(pool)].filter(sellable).map((id) => ({ id, n: 3 + Math.floor(rnd() * 6), price: priceAt(id, land) }));
  return { wares, words: WARES[wares], goods };
}
// what the merchant asks for a good in this land: dear where it is scarce, cheap where it is plentiful
export const CARAVAN_PRICE = { rare: 2, import: 1.3, home: 0.85 };
export const priceAt = (id, land) => Math.max(1, Math.round(ITEMS[id].price * (CARAVAN_PRICE[standing(id, land)] ?? 1)));
function pick(rnd, list, n) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}

// ---------- the road's dangers and the Guild's guards ----------
// How wild the road is: the level of the monsters at its loneliest point
export const dangerOf = (route) => Math.max(...[0.25, 0.5, 0.75].map((f) => { const p = pointOn(route, route.len * f); return wildLevelAt(p.x, p.z); }));
// the guards a merchant hires from the Guild for this road: a tier of data/hire.mjs and how many
export function guardsOf(route) {
  const lvl = dangerOf(route);
  const tier = lvl < 25 ? 'novice' : lvl < 120 ? 'veteran' : 'elite';
  return { tier, n: lvl < 10 ? 2 : lvl < 60 ? 3 : 4, level: BODYGUARDS[tier].level, name: BODYGUARDS[tier].name };
}
// A leg's ambush, if it has one: how far along the road (0-1), how many monsters, their level, and
// whether, with no player there, the guards drive them off (`held`) or the wagon is lost.
export function ambushOf(L) {
  const rnd = seeded(`ambush:${L.key}`);
  if (rnd() >= AMBUSH_CHANCE) return null;
  const at = 0.2 + rnd() * 0.6;
  const p = pointOn(L.route, L.route.len * (L.from === L.route.a ? at : 1 - at));
  const level = Math.max(1, wildLevelAt(p.x, p.z) + Math.floor(rnd() * 4));
  const g = guardsOf(L.route);
  const n = Math.min(8, 3 + Math.floor(rnd() * 3) + Math.floor(level / 60));
  // the stronger the monsters against the guards, the likelier the wagon is lost
  const lose = Math.min(0.6, Math.max(0.08, 0.15 + ((level - g.level) / 100) + (n - g.n) * 0.04));
  return { at, n, level, held: rnd() >= lose, ms: Math.round(((L.route.len * at) / SPEED) * 1000) };
}
// how long the guards fight an unseen ambush (the wagon stands still meanwhile)
export const UNSEEN_FIGHT_MS = 90 * 1000;

// ---------- escort work at the Guild ----------
// The legs setting out from towns near (x, z) within the next hour, soonest first
export function escortsNear(x, z, t, max = 4) {
  const out = [];
  for (const route of ROUTES) for (const k of [0, 1]) {
    let L = legAt(route, k, t);
    if (L.depart <= t) L = nextLeg(L);
    if (L.depart - t > ESCORT_AHEAD_MS) continue;
    const s = stopById(L.from);
    if (Math.hypot(s.x - x, s.z - z) > ESCORT_FROM) continue;
    out.push(L);
  }
  return out.sort((a, b) => a.depart - b.depart).slice(0, max);
}
// what an escort earns: by the length and danger of the road and your level
export function escortPay(L, level, expToNext) {
  const km = L.route.len / 1000, danger = dangerOf(L.route);
  const coins = Math.round((6 + danger + level) * km); // (kept modest: coins are meant to be hard to come by)
  const exp = Math.max(10, Math.round(expToNext * Math.min(0.6, 0.03 * km) * (danger >= level - 5 ? 1.25 : 1)));
  return { coins, exp };
}
// The escort job kept on the character: { key, pay: { coins, exp }, with (seconds with the wagon on
// the road), joined, fought (monsters beaten defending it) }; the server keeps only these.
export function cleanEscort(e) {
  if (!e || typeof e !== 'object' || typeof e.key !== 'string' || e.key.length > 120 || !legByKey(e.key, 0)) return null;
  const n = (v, hi) => (Number.isFinite(v) && v >= 0 && v <= hi ? Math.floor(v) : 0);
  return { key: e.key, pay: { coins: n(e.pay?.coins, 1e8), exp: n(e.pay?.exp, 1e10) }, with: n(e.with, 1e6), joined: e.joined === true, fought: n(e.fought, 100) };
}
// what you have bought from each caravan leg: { key: { item: n } } (the last few legs only)
export function cleanBought(b) {
  const out = {};
  for (const [key, row] of Object.entries(b && typeof b === 'object' ? b : {}).slice(-8)) {
    if (typeof key !== 'string' || key.length > 120 || !row || typeof row !== 'object') continue;
    const r = {};
    for (const [id, n] of Object.entries(row).slice(0, 12)) if (ITEMS[id] && Number.isInteger(n) && n > 0 && n < 100) r[id] = n;
    out[key] = r;
  }
  return out;
}
export const stopName = (id) => { const s = stopById(id); return s ? stopWord(s) : 'somewhere'; };
