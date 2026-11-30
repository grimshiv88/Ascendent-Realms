// A plan of a walled city, drawn on the world map (and the minimap) once you are close enough to
// read it: the walls and moat, the plaza and streets, every building in its roof's colour, the
// shop lots, the training grounds and the playground, with the names of the city's own buildings
// and quarters. North is at the top, as on the rest of the map.
import { CITY_R, placesWithPositions } from '../data/world-layout.mjs';
import { MARKETS } from '../data/items.mjs';
import { cityHouses, CASTLE_SPOT, ACADEMIES, ACADEMY_W, ACADEMY_D, SCHOOLS } from '../data/birth.mjs';
import { TIERS, TERRACE, ROAD_ANGLES, ROAD_HALF, HILL, RAMP, RAMP_WALL } from '../data/citylevels.mjs';
import { cityPlan, PLAZA_R, GARDEN_R, GUILD_SPOT, RING_ROADS, HILL_ROAD, SIDE_LANE, ESTATE_ID, BANK_ID, CASTLE_PLAN, CASTLE_GARDEN } from '../data/citylayout.mjs';
import { BANK_NAME } from '../data/economy.mjs';
import { JOB_OFFICE_ID, JOB_OFFICE_NAME } from '../data/jobs.mjs';
import { INNER_R, MOAT, GATE_ANGLES, GUILD_NAME, DARK_GUILD_NAME, ESTATE_NAME } from './city.js';
import { TOWN_TONES } from './houses.js';

// Who holds the houses that were for sale (from the Real Estate office's list), so every map can
// show yours in gold and leave the sold ones out of "For sale". `${city}|${house}` -> 'mine' | 'sold'
let HOMES = new Map(), SPOTS = [];
export function setCityHomes(list = []) {
  HOMES = new Map(list.map((h) => [`${h.city}|${h.house}`, h.mine ? 'mine' : 'sold']));
  SPOTS = homeSpots();
}
export const homeState = (city, house) => HOMES.get(`${city}|${house}`) || null;
export const MINE_FILL = '#e8b228', MINE_EDGE = '#fff4d8';
// your houses in the world: [{x, z, name}] (for the world map and the minimap; worked out when
// the list changes, not while drawing)
export const myHomeSpots = () => SPOTS;
function homeSpots() {
  const out = [];
  let places = null;
  for (const [key, how] of HOMES) {
    if (how !== 'mine') continue;
    const [city, id] = key.split('|');
    const h = cityPlan().sale.find((q) => q.id === id);
    const pl = h && (places ||= placesWithPositions()).find((q) => q.id === city);
    if (pl) out.push({ x: pl.x + h.x, z: pl.z + h.z, name: `Your house, No. ${h.i + 1}` });
  }
  return out;
}
// a little gold house: the mark for a house you own on the world map and the minimap
export function homeMark(ctx, x, y, s = 8) {
  ctx.fillStyle = MINE_FILL; ctx.strokeStyle = '#3a2a08'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - s, y + s * 0.8); ctx.lineTo(x - s, y - s * 0.1); ctx.lineTo(x, y - s); ctx.lineTo(x + s, y - s * 0.1); ctx.lineTo(x + s, y + s * 0.8);
  ctx.closePath(); ctx.fill(); ctx.stroke();
}

// Your family's house (where you were born, and where your parents live): set once your character
// is known (main.js), drawn on the world map, the minimap and the compass bar as "Home"
let FAMILY = null;
export function setFamilyHome(spot) { FAMILY = spot || null; }
export const familyHomeSpot = () => FAMILY;
export const HOME_FILL = '#ff7a8a';
// a rose-red house with a white heart on it: the mark for your family's house
export function familyMark(ctx, x, y, s = 9) {
  ctx.fillStyle = HOME_FILL; ctx.strokeStyle = '#3a0d14'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - s, y + s * 0.8); ctx.lineTo(x - s, y - s * 0.1); ctx.lineTo(x, y - s); ctx.lineTo(x + s, y - s * 0.1); ctx.lineTo(x + s, y + s * 0.8);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  const r = s * 0.24, hy = y + s * 0.12;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x - r, hy, r, Math.PI, 0); ctx.arc(x + r, hy, r, Math.PI, 0);
  ctx.lineTo(x, hy + r * 2.4); ctx.closePath(); ctx.fill();
}

// the rings' names, drawn on the ring (at an angle clear of the roads)
const RING_LABEL_A = Math.PI * 0.75;
const RING_GROUND = { castle: '#7f9a56', noble: '#7a9450', common: '#6f8f4a', dump: '#6a6048' };

// place: the city (its x, z are the middle); at(x, z): world metres to canvas pixels; k: canvas
// pixels per metre; alpha: how strongly to draw it (it fades in as you zoom); labels: with names
export function drawCityPlan(ctx, place, at, k, alpha = 1, labels = true) {
  const cx = place.x, cz = place.z, monster = !!place.monster;
  const P = (x, z) => at(cx + x, cz + z);
  ctx.save();
  ctx.globalAlpha = alpha;
  const circle = (r, fill, stroke, lw) => {
    const [x, y] = P(0, 0);
    ctx.beginPath(); ctx.arc(x, y, r * k, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  };
  // a rectangle w × d (along x, z before turning) with its middle at (x, z), turned by rot
  const rect = (x, z, w, d, rot, fill, stroke = null, lw = 1) => {
    const c = Math.cos(rot), s = Math.sin(rot);
    ctx.beginPath();
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], i) => {
      const lx = (a * w) / 2, lz = (b * d) / 2;
      const [px, py] = P(x + lx * c + lz * s, z - lx * s + lz * c);
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    });
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  };
  const label = (text, x, z, size, colour = '#fff4d8') => {
    const [px, py] = P(x, z);
    ctx.font = `700 ${size}px Cinzel, Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2, size * 0.28); ctx.strokeStyle = 'rgba(20, 14, 8, 0.85)'; ctx.strokeText(text, px, py);
    ctx.fillStyle = colour; ctx.fillText(text, px, py);
  };

  // the walls, the moat between them, and the ground inside
  circle(CITY_R, '#8f8676');
  circle(MOAT[1], '#3a6a9a');
  circle(MOAT[0], '#8f8676');
  // the quarters, from the Dump in to the Noble Quarter (one level, no wall between them)
  for (let i = TIERS.length - 1; i >= 1; i--) circle(i === TIERS.length - 1 ? INNER_R : TIERS[i].r1, RING_GROUND[TIERS[i].id]);
  // the bridges over the moat at the two gates
  for (const a of GATE_ANGLES) rect(Math.sin(a) * (INNER_R + CITY_R) / 2, Math.cos(a) * (INNER_R + CITY_R) / 2, ROAD_HALF * 2, CITY_R - INNER_R + 2, a, '#a39a88');
  // the ring roads and the four main roads
  const street = '#b8b0a0';
  const ringRoad = (ox, oz, r, w, colour) => { const [x, y] = P(ox, oz); ctx.beginPath(); ctx.arc(x, y, r * k, 0, Math.PI * 2); ctx.strokeStyle = colour; ctx.lineWidth = Math.max(1, w * k); ctx.stroke(); };
  for (const R of RING_ROADS) ringRoad(0, 0, R.r, R.w, R.dirt ? '#8a7a5e' : street);
  for (const [name, a] of Object.entries(ROAD_ANGLES)) {
    const mid = (PLAZA_R + INNER_R) / 2;
    rect(Math.sin(a) * mid, Math.cos(a) * mid, ROAD_HALF * 2, INNER_R - PLAZA_R, a, street);
    if (name === 'north') for (const sd of [-1, 1]) rect(sd * SIDE_LANE.lat, (-RING_ROADS[0].r + HILL.z + HILL.r) / 2, SIDE_LANE.w, HILL.z + HILL.r + RING_ROADS[0].r + 16, 0, street);
  }
  // Castle Hill, north of the plaza: the road round its foot, its wall, its lawn, and the ramp up to it
  ringRoad(HILL.x, HILL.z, HILL_ROAD.r, HILL_ROAD.w, street);
  { const [x, y] = P(HILL.x, HILL.z); for (const [r, c] of [[HILL.r + TERRACE, '#9a9282'], [HILL.r, RING_GROUND.castle]]) { ctx.beginPath(); ctx.arc(x, y, r * k, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); } }
  rect(HILL.x, HILL.z + (RAMP.lo + RAMP.hi) / 2, (ROAD_HALF + RAMP_WALL) * 2, RAMP.hi - RAMP.lo, 0, '#9a9282');
  rect(HILL.x, HILL.z + (RAMP.lo - 10 + RAMP.hi) / 2, ROAD_HALF * 2, RAMP.hi - RAMP.lo + 10, 0, street);
  // the plaza and its gardens
  circle(GARDEN_R, '#7fa24a');
  for (const a of Object.values(ROAD_ANGLES)) rect(Math.sin(a) * (PLAZA_R + GARDEN_R) / 2, Math.cos(a) * (PLAZA_R + GARDEN_R) / 2, ROAD_HALF * 2, GARDEN_R - PLAZA_R + 2, a, street);
  circle(PLAZA_R + 6, '#c8c0ae');
  const plan = cityPlan();
  // open ground: shop lots and the playground
  for (const L of plan.lots) rect(L.x, L.z, L.size, L.size, L.a, '#cfc6b2', '#7a6a4a', 1);
  const PG = plan.playground;
  rect(PG.x, PG.z, PG.w, PG.d, PG.a, '#8fb05a', '#5a7a3a', 1);
  // the homes, each in its roof's colour; houses for sale outlined in green
  for (const h of cityHouses(place.id)) if (!h.gone) rect(h.x, h.z, h.w, h.d, h.rot, h.style === 'shack' ? '#6a5a44' : TOWN_TONES[(h.i * 7 + Math.floor(h.i / 3)) % TOWN_TONES.length][1], 'rgba(30, 20, 10, 0.6)', 0.6);
  // (sold ones look like any home; yours are gold)
  for (const h of plan.sale) {
    const how = homeState(place.id, h.id);
    if (how === 'mine') rect(h.x, h.z, h.w, h.d, h.rot, MINE_FILL, MINE_EDGE, 2);
    else rect(h.x, h.z, h.w, h.d, h.rot, h.style === 'shack' ? '#6a5a44' : '#8a7a5a', how ? 'rgba(30, 20, 10, 0.6)' : '#7aff8a', how ? 0.6 : 1.2);
  }
  // the castle and the city's own buildings, outlined in gold
  if (!monster) {
    const { base: B, keep: K, court: C } = CASTLE_PLAN; // (the castle faces south on the map, as it is built)
    // (its private gardens, round the outside of its walls)
    { const z1 = CASTLE_SPOT.z + C.z1 + CASTLE_GARDEN, z0 = HILL.z - Math.sqrt((HILL.r - 8) ** 2 - (C.x + CASTLE_GARDEN) ** 2); rect(CASTLE_SPOT.x, (z0 + z1) / 2, (C.x + CASTLE_GARDEN) * 2, z1 - z0, 0, '#6f9a4a', '#3e6a32', 1.4); }
    rect(CASTLE_SPOT.x, CASTLE_SPOT.z + (B.z1 + C.z1) / 2, C.x * 2, C.z1 - B.z1, 0, '#9aa07a', '#8a8274', 1.6);
    rect(CASTLE_SPOT.x, CASTLE_SPOT.z + (B.z0 + B.z1) / 2, B.x * 2, B.z1 - B.z0, 0, '#9a9284', '#ffd76a', 2);
    rect(CASTLE_SPOT.x, CASTLE_SPOT.z + K.z, K.w, K.d, 0, '#3a3e5a', '#ffd76a', 1.2);
  }
  const named = [];
  rect(GUILD_SPOT.x, GUILD_SPOT.z, GUILD_SPOT.w, GUILD_SPOT.d, GUILD_SPOT.rot, '#5a2a24', '#ffd76a', 1.6);
  named.push([monster ? DARK_GUILD_NAME : GUILD_NAME, GUILD_SPOT.x, GUILD_SPOT.z]);
  for (const p of plan.shops) {
    rect(p.x, p.z, p.w, p.d, p.rot, '#7a4a2a', '#ffd76a', 1.6);
    named.push([p.id === ESTATE_ID ? ESTATE_NAME : p.id === BANK_ID ? BANK_NAME : p.id === JOB_OFFICE_ID ? JOB_OFFICE_NAME : MARKETS[p.id]?.name || p.id, p.x, p.z]);
  }
  const academies = [];
  for (const { school, x, z, rot } of ACADEMIES) {
    rect(x, z, ACADEMY_W, ACADEMY_D, rot, SCHOOLS[school].roof, '#ffd76a', 1.6);
    academies.push([SCHOOLS[school].academy, x, z]);
  }
  // names: the rings first; the buildings once they are big enough to read
  if (!labels) { ctx.restore(); return; }
  for (const T of TIERS) {
    const size = Math.min(20, Math.max(10, k * 8));
    if (T.id === 'castle') { label(T.name, HILL.x, HILL.z + HILL.r - 14, size, '#ffe9a8'); continue; }
    const r = (Math.max(T.r0, GARDEN_R) + T.r1) / 2;
    label(T.name, Math.sin(RING_LABEL_A) * r, Math.cos(RING_LABEL_A) * r, size, '#ffe9a8');
  }
  // Academy Street: its name and how many Academies stand on it, from further out than the
  // Academies' own names (so you can see where they are, and that there are many)
  if (k >= 0.8 && k < 3.5 && academies.length) {
    let sx = 0, sz = 0;
    for (const [, x, z] of academies) { sx += x; sz += z; }
    sx /= academies.length; sz /= academies.length;
    const out = 1 + Math.max(14, 40 / k) / Math.hypot(sx, sz);
    label(`Academy Street · ${academies.length} Academies`, sx * out, sz * out, Math.min(15, Math.max(10, k * 5)), '#ffe48a');
  }
  if (k >= 2.5) {
    const size = Math.min(16, Math.max(10, k * 4));
    for (const [name, x, z] of named) label(name, x, z, size);
    if (!monster) label("The Emperors' Castle", CASTLE_SPOT.x, CASTLE_SPOT.z, size);
    if (k >= 3.5) for (const [name, x, z] of academies) label(name, x, z, size * 0.7);
    label('Playground', PG.x, PG.z, size * 0.85);
    label('Plaza', 0, 0, size);
    if (k >= 3.5) for (const L of plan.lots) label('Shop lot', L.x, L.z, size * 0.7, '#e8dcc0');
    if (k >= 3.5) for (const h of plan.sale) { const how = homeState(place.id, h.id); if (how !== 'sold') label(how ? 'Your house' : 'For sale', h.x, h.z, size * 0.6, how ? '#ffe9a8' : '#b8ffc0'); }
  }
  ctx.restore();
}
