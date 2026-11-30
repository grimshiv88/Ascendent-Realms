// Portal stones: each continent has a ring of them, and any portal can send you to another on the
// same continent for a fee. No portal reaches across the sea to another continent.
// Shared by the game and the server, so both agree where portals stand and what a trip costs.
import { REGIONS, PLACES, toWorld, sample, heightAt, PLOT, addFixedFlats, isFixedPlot, cityFloorAt } from './world-layout.mjs';
import { wildLevelAt } from './wilds.mjs';
import { CITY_R } from './citylevels.mjs';
import { PORTAL_CLEAR } from './citylayout.mjs';
import { mayEnterCastle } from './interiors.mjs';

// how close you need to stand to use one (metres)
export const PORTAL_REACH = 5;
// half the width of the stone hall each portal stands in (see world/portal.js)
export const PORTAL_HALL = 7.5;

const COMPASS = ['East', 'South-East', 'South', 'South-West', 'West', 'North-West', 'North', 'North-East'];
const SHORT = { heart: 'Heartland', peaks: 'Peaks', warrens: 'Wastes', fae: 'Isle', mire: 'Mire', frost: 'Frost', sun: 'Sunscar' };

// dry, fairly flat ground of this region near (x, z), searching outwards a little
function solidGround(x, z, region) {
  const s = {};
  for (let r = 0; r <= 600; r += 60) {
    for (let i = 0; i < (r ? 8 : 1); i++) {
      const a = (i / 8) * Math.PI * 2;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      sample(px, pz, s);
      if (s.region !== region || s.h < s.water + 1.5 || s.lake > 0.05) continue;
      const slope = Math.abs(sample(px + 4, pz, {}).h - s.h) + Math.abs(sample(px, pz + 4, {}).h - s.h);
      if (slope < 2.5) return { x: Math.round(px), z: Math.round(pz) };
    }
  }
  return null;
}

// where a monster homeland's portal stands in its town: in the south-east, between the outer houses
// and the wall (see world/hometown.js)
const HOME_PORTAL = [62, 50];
// where the Central City's public portal stands, from the city's middle (metres; +z is south)
export const GATE_PORTAL = { x: 40, z: CITY_R + 70 };

let cache = null;
// Every portal: { id, name, region, x, z }
export function allPortals() {
  if (cache) return cache;
  const list = [];
  const add = (region, name, x, z) => {
    const g = solidGround(x, z, region);
    // skip one that would stand right beside another
    if (g && !list.some((p) => Math.hypot(p.x - g.x, p.z - g.z) < 2500)) list.push({ id: `portal${list.length}`, name, region, ...g });
  };
  // one beside every named place (a little off to the side, so it never sits on the spawn)
  // (a village's stands just outside its wooden wall; a city's on its Castle Hill)
  // (the Central City's, on Castle Hill beside the castle, is the castle's private portal: see
  // mayUsePrivate below; the city's public one stands outside its south gate, added last)
  for (const p of PLACES) {
    const w = toWorld(p.px, p.py); const [ox, oz] = p.village ? [76, 0] : p.city ? [PORTAL_CLEAR.x, PORTAL_CLEAR.z] : HOME_PORTAL;
    if (p.spawn) {
      const g = { x: Math.round(w.x + ox), z: Math.round(w.z + oz) }; // the city's ground is levelled
      list.push({ id: `portal${list.length}`, name: `${p.name} Castle Portal`, region: p.region, ...g, private: true });
    } else add(p.region, `${p.name} Portal`, w.x + ox, w.z + oz);
  }
  // and a ring around each continent; each Fae island gets one in its middle
  for (const reg of REGIONS) {
    if (reg.islands) {
      reg.islands.forEach(([px, py], i) => { const w = toWorld(px, py); add(reg.id, `${['Glade', 'Moonpetal', 'Dewdrop', 'Starfall', 'Mistveil'][i] || 'Isle'} Portal`, w.x, w.z); });
      continue;
    }
    const { x: cx, y: cy, r, stretch } = reg.land;
    const ring = r > 200 ? [0.35, 0.68] : [0.6];
    for (const f of ring) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const w = toWorld(cx + Math.cos(a) * r * f * stretch[0], cy + Math.sin(a) * r * f * stretch[1]);
        add(reg.id, `${f < 0.5 ? 'Inner ' : ''}${COMPASS[i]} ${SHORT[reg.id]} Portal`, w.x, w.z);
      }
    }
    const c = toWorld(cx, cy);
    add(reg.id, `${SHORT[reg.id]} Heart Portal`, c.x, c.z);
  }
  // The Central City's public portal, outside the walls just east of the south road, a short walk
  // from the south gate (added last so every other portal keeps its id; it may stand near others)
  for (const p of PLACES) {
    if (!p.spawn) continue;
    const w = toWorld(p.px, p.py);
    const g = solidGround(w.x + GATE_PORTAL.x, w.z + GATE_PORTAL.z, p.region) || { x: Math.round(w.x + GATE_PORTAL.x), z: Math.round(w.z + GATE_PORTAL.z) };
    list.push({ id: `portal${list.length}`, name: `${p.name} Gate Portal`, region: p.region, ...g });
  }
  cache = list;
  levelHalls(list);
  return list;
}
// The ground under each portal's hall (and its doorstep, where the guards stand) is levelled for
// good, at the height of the portal's middle: on a slope the land used to poke up through the
// hall's floor on one side and drop away under its walls on the other (Mohammed, 2026-11-29).
// A great city's floor is the city's own, and ground already levelled for something else is kept.
const hallPlots = new Map(); // plot key -> the portals whose hall is on that plot
const plotKey = (ix, iz) => (ix + 100000) * 200000 + (iz + 100000); // (a number: no string made on every step)
function levelHalls(list) {
  const flats = [];
  const pad = PORTAL_HALL + 2.5, front = PORTAL_HALL + 4.5; // (the doorway faces +z)
  for (const p of list) {
    const flat = cityFloorAt(p.x, p.z) ? null : heightAt(p.x, p.z);
    for (let ix = Math.floor((p.x - pad) / PLOT); ix <= Math.floor((p.x + pad) / PLOT); ix++) {
      for (let iz = Math.floor((p.z - pad) / PLOT); iz <= Math.floor((p.z + front) / PLOT); iz++) {
        const k = plotKey(ix, iz);
        if (!hallPlots.has(k)) hallPlots.set(k, []);
        hallPlots.get(k).push(p);
        if (flat !== null && !isFixedPlot(ix, iz)) flats.push({ ix, iz, flat });
      }
    }
  }
  addFixedFlats(flats);
}
// Is (x, z) inside a portal's hall (or within `pad` metres of its walls)? Animals and monsters
// keep out (see world/creatures.js).
export function inPortalHall(x, z, pad = 0.6) {
  if (!cache) allPortals();
  const near = hallPlots.get(plotKey(Math.floor(x / PLOT), Math.floor(z / PLOT)));
  if (!near) return false;
  const r = PORTAL_HALL + pad;
  return near.some((p) => Math.abs(x - p.x) < r && Math.abs(z - p.z) < r);
}
// A private portal (the Central City's Castle Portal) only serves the castle's own people: whoever
// may walk into the Emperors' Castle today (Emperors; Guild Masters on council days; an Emperor's
// invited guests on trade days) and admins. Nobody else can use it or travel to it. For them it
// is free. `access`: { emperor, guildMaster, guest, admin }
export const mayUsePrivate = (access = {}, ms = Date.now()) => mayEnterCastle(access, ms);
export const portalShut = (p, access, ms) => !!p.private && !mayUsePrivate(access, ms);
export const portalById = (id) => allPortals().find((p) => p.id === id) || null;
// the portals on the same continent as this one (each still needs your level: see portalOpen)
export const portalsFrom = (from) => allPortals().filter((p) => p.region === from.region && p.id !== from.id);

// How strong the monsters round a portal are: the strongest wild monster level at its stone or
// anywhere within 150 m of it (where you step out). A portal only takes you where the monsters are your level or lower,
// so nobody is sent somewhere they can't survive. (Players' settled land calms the wilds, so a
// portal can open to lower levels as the land round it is built on.)
export const PORTAL_AREA = 150;
export function portalLevel(p) {
  let lv = wildLevelAt(p.x, p.z);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    lv = Math.max(lv, wildLevelAt(p.x + Math.cos(a) * PORTAL_AREA, p.z + Math.sin(a) * PORTAL_AREA));
  }
  return lv;
}
export const portalOpen = (p, level) => portalLevel(p) <= level;
export const nearestPortal = (x, z, reach = PORTAL_REACH) => allPortals().find((p) => Math.hypot(p.x - x, p.z - z) <= reach) || null;

// The fee grows with how far you go: 10 Copper plus 1.5 Copper a kilometre
export function portalFee(from, to) {
  if (from.private || to.private) return 0; // the castle's own portal costs its people nothing
  const km = Math.hypot(from.x - to.x, from.z - to.z) / 1000;
  return Math.round(10 + km * 1.5); // (the world is big: long trips stay affordable)
}
export const portalKm = (from, to) => Math.hypot(from.x - to.x, from.z - to.z) / 1000;
