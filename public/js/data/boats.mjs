// Boats and harbours. Shared by the game and the server, so both agree where the harbours stand,
// what a boat costs and what it takes to build one.
//   - Four boats, each bigger, faster and deeper in the water than the last. A Rowboat keeps to
//     rivers, lakes and the coast; the others cross the open sea to the other continents.
//   - A harbour stands on the coast of every continent, facing its neighbours: a stone quay, a long
//     pier, a Shipwright (buy a boat, or build one cheaper from your own timber) and a Harbour
//     Master (hire one by the hour, launch your own, or have it brought round from where you left it).
//   - A boat you own is an item in your bag (like a mount); one boat is out on the water at a time,
//     and it stays where you leave it.
//   - Each harbour has a marina beside its quay: rent or buy a berth there for a boat, and she lies
//     tied up at it, ready to step aboard, whenever you are not out in her.
//   - A skipper you hire sails your boat for you: pick a harbour and he takes you there.
// What lives in the sea (monsters, islands to discover) comes later: see `seaAt` at the end.
import { REGIONS, toWorld, sample, addFixedFlats, addSafeZone, PLOT } from './world-layout.mjs';

// Sizes in metres, speeds in metres per second (you run 8 on foot, a horse gallops 22; players see
// km/h, which is m/s × 3.6). Near-land speeds raised 2026-12-01 so voyages are quicker.
// `cruise` is its speed with the sail half set (or rowing steadily), `full` with every sail set
// (hold Run), near land. `sea`: her speed under full sail out on the open sea, more than about 600 m
// from land, where she can fly along (she shortens sail again as she comes in to a coast). `draft` is how deep the hull sits: it runs aground in water shallower than that.
// `shore`: a Rowboat is swamped by the swell further than this from land.
// `build`: what the Shipwright needs from you to build it yourself, his fee, and the minutes it takes.
export const BOATS = {
  rowboat: { name: 'Rowboat', icon: '🛶', len: 4.6, beam: 1.5, draft: 0.22, cruise: 5, full: 9, sea: 14, turn: 1.3, price: 250, level: 1, hire: 12, shore: 1500,
    build: { needs: [['log', 15]], fee: 60, mins: 2 }, text: 'A small open boat with two oars. For rivers, lakes and the coast: the swell of the open sea would swamp it.' },
  sailboat: { name: 'Sailboat', icon: '⛵', len: 8.6, beam: 2.8, draft: 0.55, cruise: 11, full: 20, sea: 220, turn: 0.8, price: 2200, level: 10, hire: 90,
    build: { needs: [['log', 60], ['sailcloth', 2], ['steel_ingot', 2]], fee: 600, mins: 10 }, text: 'One mast, one sail and a tiller. The smallest boat that can cross the sea to another continent.' },
  cog: { name: 'Merchant Cog', icon: '🚢', len: 19, beam: 6, draft: 1.3, cruise: 13, full: 24, sea: 300, turn: 0.42, price: 14000, level: 30, hire: 500,
    build: { needs: [['log', 300], ['sailcloth', 8], ['steel_ingot', 12]], fee: 4000, mins: 30 }, text: 'A broad trading ship with a great square sail and castles fore and aft. As fast as a galloping horse with the wind behind it.' },
  galleon: { name: 'Great Galleon', icon: '⛴️', len: 36, beam: 9, draft: 2.4, cruise: 15, full: 28, sea: 400, turn: 0.26, price: 70000, level: 60, hire: 2000,
    build: { needs: [['log', 900], ['sailcloth', 24], ['steel_ingot', 40]], fee: 20000, mins: 120 }, text: 'Three masts and a high stern: the greatest ship on the sea, and the fastest. It needs deep water.' },
  // The luxury ships: modern motor yachts with engines, not sails (the wind doesn't matter to them),
  // bought outright from a Shipwright for Gold. Never hired, never built from timber. Each is walked
  // through deck by deck: what she has aboard is in `rooms` (all of it halal: no bar, no casino, no
  // club; a prayer room, a halal galley; no washrooms, since everyone is a Construct). `decks`: how many decks she has above the
  // water; `guests`: how many she sleeps. `quay`: where she lies in a harbour's marina, [u, v] on its plan.
  pearl: { name: 'Pearl Yacht', icon: '🛥️', luxury: true, engine: true, len: 32, beam: 7.2, draft: 1.6, cruise: 18, full: 30, sea: 440, turn: 0.5,
    price: 250000, level: 40, hire: 0, build: null, decks: 3, guests: 8, crew: 4, quay: [94, 22],
    rooms: ['Main salon with a prayer corner', 'Dining room for 8', 'Halal galley', '4 guest cabins', 'Open bridge', 'Sun deck with shade'],
    text: 'A sleek white motor yacht, 32 metres long, on three decks. Her engines care nothing for the wind, and on the open sea she outruns every sailing ship.' },
  sapphire: { name: 'Sapphire Superyacht', icon: '🛳️', luxury: true, engine: true, len: 55, beam: 10, draft: 2.2, cruise: 20, full: 34, sea: 500, turn: 0.36,
    price: 800000, level: 90, hire: 0, build: null, decks: 4, guests: 12, crew: 10, quay: [120.5, 36],
    rooms: ['Grand salon', 'Prayer room with a qibla dial', 'Majlis for guests', 'Library', 'Gym', 'Formal dining', 'Halal galley', '5 guest cabins and the owner\'s suite', 'Enclosed bridge', 'Dragon landing pad on the bow', 'Sky lounge and sun deck'],
    text: 'A 55-metre superyacht with deep blue glass, four decks high. A dragon can land on her bow.' },
  sovereign: { name: 'Sovereign Gigayacht', icon: '🚢', luxury: true, engine: true, len: 80, beam: 14, draft: 2.6, cruise: 22, full: 38, sea: 560, turn: 0.26,
    price: 2000000, level: 160, hire: 0, build: null, decks: 5, guests: 18, crew: 22, quay: [148.6, 48],
    rooms: ['Prayer hall with a qibla dial', 'Grand majlis', 'Observation lounge', 'Library and study', 'Gym', 'Banquet hall', 'Halal galley and bakery', 'Family lounge', '8 guest cabins', 'Owner\'s suite', 'Workshop', 'Infirmary', 'Enclosed bridge', 'Two dragon pads (bow and stern)', 'Sky lounge and sun deck'],
    text: 'The greatest ship afloat: 80 metres and five decks, with a prayer hall, a family lounge, eight guest cabins and room for two dragons. The fastest thing on the sea.' },
};
export const BOAT_IDS = Object.keys(BOATS);
export const LUXURY_IDS = BOAT_IDS.filter((id) => BOATS[id].luxury);
// How fast she may go `open` metres from the nearest land: her harbour speeds near a coast, rising to
// her sea speed from 60 m out to 600 m out. (k: how far she is into the open sea, 0…1)
export const seaShare = (open) => { const k = Math.min(1, Math.max(0, (open - 60) / 540)); return k * k * (3 - 2 * k); };
// About how long a voyage of `km` (in a straight line) takes her, in minutes: the way by sea is about
// a quarter longer, and the first and last few kilometres are sailed slowly
export function voyageMins(id, km) {
  const B = BOATS[id], m = km * 1000 * 1.25, slow = Math.min(m, 3000);
  return (slow / B.full + (m - slow) / B.sea) / 60;
}
export const boatItem = (id) => `boat_${id}`;           // the item that makes it yours
export const BUILDER_FEE = 0.7;                         // a Builder pays this share of the Shipwright's fee
export const SELL_SHARE = 0.5;                          // the Shipwright buys a boat back for half
export const HIRE_MS = 60 * 60 * 1000;                  // a hire lasts an hour (it renews while you are aboard)
export const buildFee = (id, cls) => (BOATS[id].build ? Math.round(BOATS[id].build.fee * (cls === 'builder' ? BUILDER_FEE : 1)) : 0);
// Bringing your boat round from where you left it: 10 Copper plus 2 a kilometre, more for a bigger one
export const fetchFee = (id, km) => Math.round((10 + km * 2) * (1 + Math.min(4, BOAT_IDS.indexOf(id))));

// How the wind helps a sail: `off` is the angle between where the boat points and where the wind
// blows to (0 = wind right behind, π = straight into it). Best with the wind on the quarter;
// straight into the wind a sail hardly draws at all. Oars don't care.
export function windShare(off) {
  const a = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
  if (a < 0.6) return 0.92 + a * 0.13;          // running before the wind
  if (a < 2.2) return 1;                         // reaching: the fastest
  return Math.max(0.45, 1 - (a - 2.2) * 0.6);    // beating into it
}

// ---------- harbours ----------
// [id, name, region, a point inland (map px), a point out to sea it faces (map px)]
// The harbour stands where the line from the first to the second crosses the shore. (Each line was
// picked for open water in front of the quay and a way out to sea deep enough for a Galleon.)
const SPOTS = [
  ['north', 'Northwatch Harbour', 'heart', [800, 330], [776, 200]],
  ['south', 'Southport', 'heart', [900, 700], [1001, 839]],
  ['east', 'Dawnwater Harbour', 'heart', [1050, 500], [1308, 475]],
  ['west', 'Westhaven', 'heart', [560, 500], [406, 432]],
  ['northwest', 'Frostgate Harbour', 'heart', [620, 380], [421, 116]],
  ['southwest', 'Sandbar Harbour', 'heart', [660, 630], [419, 818]],
  ['peaks', 'Cinder Quay', 'peaks', [800, 150], [776, 330]],
  ['warrens', 'Ashgrave Landing', 'warrens', [300, 480], [562, 470]],
  ['fae', 'Glimmer Quay', 'fae', [1395, 300], [1094, 470]],
  ['mire', 'Reedport', 'mire', [1000, 880], [918, 749]],
  ['frost', 'Icewater Landing', 'frost', [300, 130], [589, 374]],
  ['sun', 'Sunscar Wharf', 'sun', [400, 860], [596, 633]],
];

// The harbour's own ground plan, in metres from the point where its pier meets the shore:
// `u` runs along the shore, `v` out to sea (so the quay is at v < 0).
export const QUAY = { u0: -62, u1: 152, v0: -48, v1: 5, top: 1.9 };     // the paved quay, and its height above the sea
export const PIER = { u: 0, w: 4.6, v1: 74, head: 26, headW: 5.5 };   // the long pier and the T at its end
export const JETTY = { u: -36, w: 2.6, v1: 30, top: 1.25 };           // the low jetty for small boats
export const HARBOUR_R = 175;        // the whole harbour (a safe zone: no monsters, no land for sale)
// The marina, east of the slipway along the quay: low finger piers running out to sea, two short
// ones for small boats and two long ones out to deeper water for ships
export const FINGERS = [{ u: 72, v1: 33 }, { u: 84, v1: 33 }, { u: 104, v1: 71 }, { u: 140, v1: 71 }];
export const FINGER = { w: 2.4, top: 1.4 };   // (a step down from the quay)
// each boat's berth in the marina: beside which finger, which side of it, and how far out
const SLOTS = { rowboat: [84, 1, 12], sailboat: [72, 1, 12], cog: [104, 1, 40], galleon: [140, -1, 52] };
// Berth fees by the day, and to buy one for good (Copper)
export const BERTH_FEES = { rowboat: { day: 5, buy: 400 }, sailboat: { day: 25, buy: 2500 }, cog: { day: 90, buy: 12000 }, galleon: { day: 250, buy: 40000 },
  pearl: { day: 600, buy: 90000 }, sapphire: { day: 1500, buy: 240000 }, sovereign: { day: 4000, buy: 600000 } };
export const DAY_MS = 24 * 60 * 60 * 1000;
export const RENT_DAYS = [1, 7];              // you rent a berth (or a skipper) for a day or a week
export const weekFee = (day) => day * 6;      // (a week costs six days)
export const SKIPPER_DAY = 60;                // a skipper's wages for a day (Copper)
// where each boat is tied up: [u, v, which way its bow points (0 = out to sea, 1 = along the shore)]
const BERTHS = {
  rowboat: [JETTY.u - JETTY.w / 2 - 1.1, 22, 0],
  sailboat: [JETTY.u + JETTY.w / 2 + 1.8, 20, 0],
  cog: [PIER.w / 2 + 3.6, 46, 0],
  galleon: [0, PIER.v1 + PIER.headW + 5.4, 1],
};
// where the Shipwright and the Harbour Master stand
export const SPOT = { wright: [27, -14], master: [-14, -18.5] };

const s = {};
function shoreline([ax, ay], [bx, by]) {
  const a = toWorld(ax, ay), b = toWorld(bx, by);
  const len = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / len, dz = (b.z - a.z) / len;
  const coast = (d) => sample(a.x + dx * d, a.z + dz * d, s, false).coast;
  // stride out until well into the sea, step back to the last dry ground, then close in on the water's edge
  let hi = 0;
  while (hi < len && coast(hi) > -250) hi += 800;
  let lo = hi;
  while (lo > 0 && coast(lo) < 0) lo -= 100;
  for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (coast(m) > 0) lo = m; else hi = m; }
  const x = a.x + dx * hi, z = a.z + dz * hi;
  // which way the sea lies: straight down the slope of the shore (over 80 m, past its small wiggles)
  const g = (px, pz) => sample(px, pz, s, false).coast;
  let nx = g(x - 80, z) - g(x + 80, z), nz = g(x, z - 80) - g(x, z + 80);
  const nl = Math.hypot(nx, nz) || 1;
  nx /= nl; nz /= nl;
  return { x, z, nx, nz };
}

// Every harbour: { id, name, region, x, z (where the pier meets the shore), nx, nz (out to sea),
// heading (a boat pointing out to sea), y (the quay's height) }
export const HARBOURS = SPOTS.map(([id, name, region, from, to]) => {
  const p = shoreline(from, to);
  return { id, name, region, ...p, x: Math.round(p.x), z: Math.round(p.z), heading: Math.atan2(p.nx, p.nz), y: QUAY.top, harbour: true };
});
// a spot of a harbour's plan in the world (u along the shore, v out to sea)
export const harbourPoint = (h, u, v) => ({ x: h.x + h.nz * u + h.nx * v, z: h.z - h.nx * u + h.nz * v });
// and the other way: where a point of the world is on a harbour's plan
export const harbourPlan = (h, x, z) => ({ u: (x - h.x) * h.nz - (z - h.z) * h.nx, v: (x - h.x) * h.nx + (z - h.z) * h.nz });
export const harbourById = (id) => HARBOURS.find((h) => h.id === id) || null;
export function harbourNear(x, z, r = HARBOUR_R) {
  for (const h of HARBOURS) if ((h.x - x) ** 2 + (h.z - z) ** 2 < r * r) return h;
  return null;
}
// where a boat of this kind lies at a harbour: { x, z, heading }
export function berth(h, id) {
  if (BOATS[id].quay) return berthSlot(h, id); // (a luxury ship is put in the water at her own berth)
  const [u, v, along] = BERTHS[id];
  return { ...harbourPoint(h, u, v), heading: h.heading + (along ? Math.PI / 2 : 0) };
}
// where a boat of this kind lies at its berth in the marina: { x, z, heading } (bow out to sea)
export function berthSlot(h, id) {
  if (BOATS[id].quay) { const [u, v] = BOATS[id].quay; return { ...harbourPoint(h, u, v), heading: h.heading, u, v }; }
  const [fu, side, v] = SLOTS[id], u = fu + side * (FINGER.w / 2 + 0.4 + BOATS[id].beam / 2);
  return { ...harbourPoint(h, u, v), heading: h.heading, u, v };
}
export const harbourLand = (h) => REGIONS.find((r) => r.id === h.region)?.name || '';

// The ground under each quay is levelled for good (and the marina dredged), and each harbour is a safe zone
for (const h of HARBOURS) {
  const flats = [];
  const n = Math.ceil(170 / PLOT);
  for (let ix = Math.floor(h.x / PLOT) - n; ix <= Math.floor(h.x / PLOT) + n; ix++) {
    for (let iz = Math.floor(h.z / PLOT) - n; iz <= Math.floor(h.z / PLOT) + n; iz++) {
      const { u, v } = harbourPlan(h, (ix + 0.5) * PLOT, (iz + 0.5) * PLOT);
      if (u > QUAY.u0 - 6 && u < QUAY.u1 + 6 && v > QUAY.v0 - 22 && v < -6) flats.push({ ix, iz, flat: QUAY.top - 0.25 });
      // the marina's basin is dredged deep enough for a Great Galleon to lie at her berth
      else if (u > 62 && u < QUAY.u1 + 10 && v > 6 && v < 90) flats.push({ ix, iz, flat: -4 });
    }
  }
  addFixedFlats(flats);
  addSafeZone({ id: `harbour:${h.id}`, name: h.name, x: h.x, z: h.z, r: HARBOUR_R, harbour: true });
}

// ---------- what you own, on the server and in the game ----------
// Where your boat lies, tidied: { id, x, z, h, hire (when a hired boat is due back, or 0) } or null
export function cleanBoatOut(b) {
  if (!b || !BOATS[b.id] || !Number.isFinite(b.x) || !Number.isFinite(b.z) || Math.abs(b.x) > 1e6 || Math.abs(b.z) > 1e6) return null;
  const r = (v) => Math.round(v * 10) / 10;
  return { id: b.id, x: r(b.x), z: r(b.z), h: Number.isFinite(b.h) ? Math.round(b.h * 100) / 100 : 0, hire: Number.isFinite(b.hire) && b.hire > 0 ? Math.round(b.hire) : 0 };
}
// Your berths in the harbours' marinas, tidied: [{ h (harbour id), id (boat), until (paid up to; 0
// when bought for good) }], one for each boat at each harbour, rented ones that ran out dropped
export function cleanBerths(list, now = Date.now()) {
  const out = [];
  for (const b of Array.isArray(list) ? list.slice(0, 48) : []) {
    if (!b || !BOATS[b.id] || !harbourById(b.h) || out.some((q) => q.h === b.h && q.id === b.id)) continue;
    const until = Number.isFinite(b.until) && b.until > 0 ? Math.round(b.until) : 0;
    if (until && until < now) continue;
    out.push({ h: b.h, id: b.id, until });
  }
  return out;
}
// When your skipper's hire runs out (0: you have none)
export const cleanSkipper = (v, now = Date.now()) => (Number.isFinite(v) && v > now ? Math.round(v) : 0);
// The boat the Shipwright is building for you, tidied: { id, at (harbour id), done (when) } or null
export function cleanBoatBuild(b) {
  if (!b || !BOATS[b.id] || !harbourById(b.at) || !Number.isFinite(b.done)) return null;
  return { id: b.id, at: b.at, done: Math.round(b.done) };
}

// ---------- the sea itself ----------
// What the water is like at a point, for boats now and for whatever lives in the sea later
// (sea monsters, islands, storms): { water (its surface), depth, open (metres from the nearest
// land; 0 on a river or lake), sea (salt water, not a lake or river) }
export function seaAt(x, z, out = {}) {
  const q = sample(x, z, s);
  out.water = q.water;
  out.depth = q.water - q.h;
  out.sea = q.coast < 0;
  out.open = Math.max(0, -q.coast);
  out.region = q.region;
  return out;
}
