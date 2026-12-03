// Land you can buy: square plots of every continent, and of the uncharted lands once they are
// charted (an island's Emperor takes land there free; see discovery.mjs).
// Shared by the game and the server, so both agree on what can be bought and what it costs.
import { PLOT, sample, placesWithPositions, riverDistance, plotLevel, isFixedPlot, CITY_R, setPreparedPlots, UNCHARTED, wildLand } from './world-layout.mjs';
import { harbourNear, HARBOUR_R } from './boats.mjs';
import { isleLandWhyNot, freePlots, landNameAt, islesOf } from './discovery.mjs';
import { nearAscent, GROUNDS_R } from './ascent.mjs';
import { COUNTRY_PLOTS, largestTerritory } from './building.mjs';
import { GOLD } from './money.mjs';

// The charts of the uncharted lands (who named and owns each), kept in step by the game and the server
let charts = {};
export function setLandCharts(c) { charts = c || {}; }
// the name of the land at a spot in metres (a continent, or the name its finder gave an island)
export const landNameHere = (x, z) => landNameAt(sample(x, z, {}), charts);
// the islands an Emperor claimed, by the names they gave them (all part of their one nation)
export const emperorIsles = (emperor) => islesOf(charts, emperor);
// In the game: the name of the character doing the buying (the server passes it with each purchase)
let buyer = null;
export function setLandBuyer(name) { buyer = name; }

export { PLOT };
export const PURPOSE_FEE = 50; // to change what a plot is for
export const REACH = 500;      // you can buy land up to this far from where you stand: a 1 km × 1 km square
export const MAX_AT_ONCE = 100; // plots in one purchase

export const PURPOSES = {
  house: { name: 'House', color: '#d9a441', text: 'A home of your own. Build rooms, store your things and rest to heal faster.' },
  shop: { name: 'Shop', color: '#3d9bff', text: 'Sell your goods to other players, even while you are away.' },
  guild: { name: 'Guild Hall', color: '#b04ad9', text: 'Found a guild. Members can meet here and share storage.' },
  farm: { name: 'Farm', color: '#5fbf3a', text: 'Grow crops and food. Farmers harvest more.' },
  workshop: { name: 'Workshop', color: '#e0662a', text: 'A forge and workbench for crafting and upgrading. Blacksmiths work faster here.' },
  property: { name: 'Property', color: '#9aa4b0', text: 'Keep the land as an investment, or decide what to build later.' },
};

const tmp = {};
// Heights at the corners and middle of a plot (ignoring any levelling already done)
function plotHeights(ix, iz) {
  const out = [];
  for (const [fx, fz] of [[0.05, 0.05], [0.95, 0.05], [0.05, 0.95], [0.95, 0.95], [0.5, 0.5]]) {
    sample((ix + fx) * PLOT, (iz + fz) * PLOT, tmp);
    out.push({ h: tmp.h, water: tmp.water, region: tmp.region, isle: tmp.isle });
  }
  return out;
}

// A plot in a river (not a lake or the sea): it can be bought, but only beside land you own
export function isRiver(ix, iz) {
  const cx = (ix + 0.5) * PLOT, cz = (iz + 0.5) * PLOT;
  sample(cx, cz, tmp);
  return tmp.region === 'heart' && !(tmp.lake > 0.02) && riverDistance(cx, cz) < 160;
}
const RIVER_ALONE = 'River land can only be bought beside land you own (or land you are buying with it).';

// Why a plot can't be bought, or null if it can. `besideMine(ix, iz)` says whether a plot next to it
// is yours (river plots need one).
export function whyNot(ix, iz, besideMine = null, me = buyer) {
  const hs = plotHeights(ix, iz);
  if (hs.some((p) => p.region !== hs[0].region || p.isle !== hs[0].isle)) return 'This plot is under water.';
  // land inside someone else's nation: only what its Emperor put up for sale or for rent
  const nation = nationAt(ix, iz);
  const offered = nation && nation !== me ? zoneAt(ix, iz) : null;
  if (nation && nation !== me && !offered) return `This is ${nation}'s nation. Its Emperor has not put this land up for sale or for rent.`;
  if (hs[0].region === UNCHARTED && !offered) { const why = isleLandWhyNot(hs[0].isle, charts, me); if (why) return why; }
  if (hs.some((p) => p.h < p.water + 0.5)) {
    if (!isRiver(ix, iz)) return 'This plot is under water.';
    return besideMine?.(ix, iz) ? null : RIVER_ALONE;
  }
  const cx = (ix + 0.5) * PLOT, cz = (iz + 0.5) * PLOT;
  if (placesWithPositions().some((p) => p.city && Math.hypot(p.x - cx, p.z - cz) < CITY_R + 40)) return 'The cities belong to no one: their land can\'t be bought.';
  if (placesWithPositions().some((p) => Math.hypot(p.x - cx, p.z - cz) < (p.cave ? 40 : 90))) return 'This land belongs to everyone: it is too close to a landmark.';
  if (harbourNear(cx, cz, HARBOUR_R)) return 'The harbours belong to everyone: their land can\'t be bought.';
  if (nearAscent(cx, cz, GROUNDS_R + PLOT)) return 'The Tower of Ascent and its grounds belong to everyone.';
  if (isFixedPlot(ix, iz)) return 'This ground belongs to a landmark: it can\'t be bought.';
  return null; // steep land can be bought too: it must be flattened before anything is built on it
}

// How far the ground rises and falls across a plot (m): above STEEP, it is steep land
export const STEEP = 12;
export function plotSpread(ix, iz) {
  const hs = plotHeights(ix, iz).map((p) => p.h);
  return Math.max(...hs) - Math.min(...hs);
}

export const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const inReach = (ix, iz, x, z) => Math.abs((ix + 0.5) * PLOT - x) <= REACH && Math.abs((iz + 0.5) * PLOT - z) <= REACH;

// Check a purchase of several plots at once. `owned` is a Set of "ix,iz" for every plot anyone owns,
// `mine` the ones that are yours, `at` where you stand. River plots must touch your land, or land
// bought with them (a river plot touching another river plot that does, counts too).
// Returns { total } or { error }.
// `me` is the buyer's name. `grants` in the answer: free plots used up on each mini-continent.
export function checkPurchase(list, { owned, mine, at, me = buyer, allFree = false }) {
  if (!Array.isArray(list) || !list.length) return { error: 'Choose some land first.' };
  if (list.length > MAX_AT_ONCE) return { error: `You can buy up to ${MAX_AT_ONCE} plots at once.` };
  const key = (p) => `${p.ix},${p.iz}`;
  const keys = new Set(list.map(key));
  if (keys.size !== list.length) return { error: 'The same plot is chosen twice.' };
  const rivers = [];
  const anchored = new Set(mine);
  for (const p of list) {
    if (owned.has(key(p))) return { error: `Plot ${key(p)} already belongs to someone.` };
    if (!at || !inReach(p.ix, p.iz, at.x, at.z)) return { error: `Plot ${key(p)} is too far away. You can buy land up to ${REACH} m from where you stand.` };
    const why = whyNot(p.ix, p.iz, () => true, me);
    if (why) return { error: `Plot ${key(p)}: ${why}` };
    if (offerFor(p.ix, p.iz, me)?.mode === 'rent') return { error: `Plot ${key(p)} is for rent only. Choose Rent instead of Buy.` };
    if (isRiver(p.ix, p.iz) && plotHeights(p.ix, p.iz).some((h) => h.h < h.water + 0.5)) rivers.push(p); else anchored.add(key(p));
  }
  const { total, grants, pay } = purchaseCost(list, me, new Set(mine), allFree);
  // river plots join on, one after another, while they touch something already anchored
  let left = rivers;
  for (let grew = true; grew && left.length;) {
    grew = false;
    left = left.filter((p) => {
      if (!NEIGHBOURS.some(([dx, dz]) => anchored.has(`${p.ix + dx},${p.iz + dz}`))) return true;
      anchored.add(key(p)); grew = true; return false;
    });
  }
  if (left.length) return { error: `Plot ${key(left[0])}: ${RIVER_ALONE}` };
  return { total, grants, pay };
}

// Land near a town costs more
export function plotPrice(ix, iz) {
  const cx = (ix + 0.5) * PLOT, cz = (iz + 0.5) * PLOT;
  let d = Infinity;
  for (const p of placesWithPositions()) if (!p.cave) d = Math.min(d, Math.hypot(p.x - cx, p.z - cz));
  return Math.round((60 + 440 * Math.exp(-d / 2500)) / 10) * 10;
}
// A nation's land is its Emperor's own: an empty plot inside the borders of a ruler's land (their
// land lies straight north, south, east and west of it, within NATION_SPAN plots) costs them nothing.
// `mine`: the keys ("ix,iz") of the buyer's plots. Returns a test (ix, iz) -> inside, or null.
export const NATION_SPAN = 60;
export function insideNation(mine) {
  if (!mine || mine.size < COUNTRY_PLOTS) return null;
  const plots = [...mine].map((k) => { const [ix, iz] = k.split(',').map(Number); return { ix, iz }; });
  if (largestTerritory(plots) < COUNTRY_PLOTS) return null;
  return (ix, iz) => NEIGHBOURS.every(([dx, dz]) => { for (let i = 1; i <= NATION_SPAN; i++) if (mine.has(`${ix + dx * i},${iz + dz * i}`)) return true; return false; });
}
// What `me` pays for these plots: the price of each, less the ones that are free on an uncharted
// land (all of them for an island's Emperor; a mini-continent founder's grant, counted in `grants`)
// and those inside their own nation's borders (`mine`: their plots' keys; `home` counts them)
// Land a nation's Emperor put up for sale costs what they asked, and the coins go to them (`pay`).
// `allFree`: the buyer is the game's owner (or an admin with Shape the land): land they founded is all free
export function purchaseCost(list, me = buyer, mine = null, allFree = false) {
  let total = 0, home = 0;
  const onIsle = {}, grants = {}, pay = {};
  const free = new Set(), grantLeft = {}; // (which plots cost nothing, and each founder's grant before this buy)
  const inside = insideNation(mine);
  for (const p of list) {
    if (inside?.(p.ix, p.iz)) { home++; free.add(`${p.ix},${p.iz}`); continue; }
    const z = offerFor(p.ix, p.iz, me);
    if (z?.mode === 'sale') { total += z.price; pay[z.by] = (pay[z.by] || 0) + z.price; continue; }
    total += plotPrice(p.ix, p.iz);
    sample((p.ix + 0.5) * PLOT, (p.iz + 0.5) * PLOT, tmp);
    if (tmp.isle) (onIsle[tmp.isle] ||= []).push({ k: `${p.ix},${p.iz}`, price: plotPrice(p.ix, p.iz) });
  }
  for (const [isle, plots] of Object.entries(onIsle)) {
    const n = freePlots(isle, charts, me, plots.length, allFree);
    if (charts[isle]?.founder === me) grantLeft[isle] = allFree ? Infinity : charts[isle].grant;
    if (!n) continue;
    if (!allFree) grants[isle] = n; // (free plots used up from a founder's grant)
    // (the dearest plots are the ones the grant covers)
    for (const q of plots.sort((a, b) => b.price - a.price).slice(0, n)) { total -= q.price; free.add(q.k); }
  }
  return { total, grants, home, pay, free, grantLeft };
}

// Clearing and levelling costs more on steep ground; Builders pay half
export function prepareCost(ix, iz, cls) {
  const cost = Math.round((40 + plotSpread(ix, iz) * 12) / 5) * 5;
  return cls === 'builder' ? Math.round(cost / 2) : cost;
}

// The level a plot is flattened to: the average of its ground (land under water stays under water).
// Beside a plot that is already level, it takes the same level, so the two join without a step.
export function levelHeight(ix, iz) {
  const hs = plotHeights(ix, iz);
  const avg = hs.reduce((a, p) => a + p.h, 0) / hs.length;
  let best = null;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const f = plotLevel(ix + dx, iz + dz);
    if (Number.isFinite(f) && (best === null || Math.abs(f - avg) < Math.abs(best - avg))) best = f;
  }
  return Math.round((best ?? avg) * 100) / 100;
}
// Clearing (trees, rocks and grass only; the ground keeps its shape) costs a little
export const clearCost = (cls) => (cls === 'builder' ? 15 : 30);

// Clear or flatten several of your plots at once (`how` 'clear' or 'flatten'). `all` is every plot
// ({ ix, iz, flat, cleared, ... }), `mine(p)` says whether one is yours. Plots already done are skipped.
// Each is priced as the ground is now; they are levelled one after another, so plots side by side
// take the same level. Returns { cost, done: [{ ix, iz, flat }] } or { error }.
export function planPrepare(wanted, how, all, mine, cls) {
  if (!Array.isArray(wanted) || !wanted.length) return { error: 'Choose some of your land first.' };
  if (wanted.length > MAX_AT_ONCE) return { error: `You can do up to ${MAX_AT_ONCE} plots at once.` };
  const byKey = new Map(all.map((p) => [`${p.ix},${p.iz}`, p]));
  const todo = [];
  const seen = new Set();
  for (const w of wanted) {
    const k = `${w.ix},${w.iz}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const p = byKey.get(k);
    if (!p || !mine(p)) return { error: 'That is not your plot.' };
    if (Number.isFinite(p.flat) || (how === 'clear' && p.cleared)) continue;
    todo.push(p);
  }
  if (!todo.length) return { error: how === 'clear' ? 'Those plots are already cleared.' : 'Those plots are already cleared and level.' };
  const cost = todo.reduce((a, p) => a + (how === 'clear' ? clearCost(cls) : prepareCost(p.ix, p.iz, cls)), 0);
  if (how === 'clear') return { cost, done: todo.map((p) => ({ ix: p.ix, iz: p.iz, flat: null })) };
  const work = all.map((p) => ({ ...p }));
  const wk = new Map(work.map((p) => [`${p.ix},${p.iz}`, p]));
  const done = [];
  try {
    for (const p of todo) {
      const flat = levelHeight(p.ix, p.iz);
      wk.get(`${p.ix},${p.iz}`).flat = flat;
      setPreparedPlots(work); // (the next one beside it takes the same level)
      done.push({ ix: p.ix, iz: p.iz, flat });
    }
  } finally { setPreparedPlots(all); }
  return { cost, done };
}

// ---------- a nation's land: what its Emperor keeps, sells and rents out ----------
// The land of a nation is its Emperor's: the empty land inside their borders (insideNation) and the
// whole of an island they claimed. Nobody else can take any of it unless the Emperor marks it, plot
// by plot, for sale at their price or for rent at their rate a week. The coins go to the Emperor.
// zones: { "ix,iz": { by (the Emperor), mode: 'sale' | 'rent' | 'closed', price, renter?, until? } }
// ('closed' is only kept while a renter's time runs out.)
export const ZONE_MODES = ['closed', 'sale', 'rent'];
export const MAX_SALE = 1000 * GOLD;   // the most an Emperor can ask for one plot
export const MAX_RENT = 100 * GOLD;    // the most a week
export const RENT_WEEK = 7 * 24 * 3600 * 1000;
export const MAX_RENT_WEEKS = 4;
let zones = {};
let nations = []; // [{ name, inside(ix, iz) }] for every owner who rules a nation
export function setLandZones(z) { zones = cleanZones(z); }
// Everyone's plots ({ ix, iz, owner }): who rules a nation, and where its borders are
export function setLandOwners(plots) {
  const byOwner = new Map();
  for (const p of plots || []) { if (!byOwner.has(p.owner)) byOwner.set(p.owner, new Set()); byOwner.get(p.owner).add(`${p.ix},${p.iz}`); }
  nations = [];
  for (const [name, keys] of byOwner) { const inside = insideNation(keys); if (inside) nations.push({ name, inside }); }
}
export function cleanZones(z) {
  const out = {};
  for (const [k, v] of Object.entries(z && typeof z === 'object' ? z : {})) {
    if (!/^-?\d+,-?\d+$/.test(k) || !v || !ZONE_MODES.includes(v.mode) || typeof v.by !== 'string') continue;
    const q = { by: v.by, mode: v.mode, price: Math.max(0, Math.floor(Number(v.price)) || 0) };
    if (typeof v.renter === 'string' && Number.isFinite(v.until)) { q.renter = v.renter; q.until = v.until; }
    out[k] = q;
  }
  return out;
}
// The Emperor whose nation this plot lies in, or null
export function nationAt(ix, iz) {
  sample((ix + 0.5) * PLOT, (iz + 0.5) * PLOT, tmp);
  if (tmp.isle && wildLand(tmp.isle)?.kind === 'island') return charts[tmp.isle]?.owner || null;
  return nations.find((n) => n.inside(ix, iz))?.name || null;
}
// What the nation's Emperor offers this plot for ({ by, mode, price, ... }), or null
export function zoneAt(ix, iz) {
  const z = zones[`${ix},${iz}`];
  return z && z.mode !== 'closed' && z.by === nationAt(ix, iz) ? z : null;
}
// the offer, for someone who isn't the Emperor
const offerFor = (ix, iz, me) => { const z = zoneAt(ix, iz); return z && z.by !== me ? z : null; };
// The Emperor marks plots of their nation's empty land: mode 'closed' (nobody may take it), 'sale'
// or 'rent', at `price` (for the plot, or a week). Changes `zones`; returns { ok, n } or { error }.
// `owned`: the keys of every plot anyone holds (a rented plot keeps its renter until their time is up).
export function zoneLand(z, list, { me, mode, price, owned, rented = () => false }) {
  if (!Array.isArray(list) || !list.length) return { error: 'Choose some of your nation\'s land first.' };
  if (list.length > MAX_AT_ONCE * 4) return { error: `You can mark up to ${MAX_AT_ONCE * 4} plots at once.` };
  if (!ZONE_MODES.includes(mode)) return { error: 'Choose: not for sale, for sale or for rent.' };
  const most = mode === 'rent' ? MAX_RENT : MAX_SALE;
  if (mode !== 'closed' && (!Number.isInteger(price) || price < 1 || price > most)) return { error: `Set a price from 1 Copper up to ${most / GOLD} Gold${mode === 'rent' ? ' a week' : ''}.` };
  for (const p of list) {
    if (!Number.isInteger(p?.ix) || !Number.isInteger(p?.iz)) return { error: 'Choose some of your nation\'s land first.' };
    if (nationAt(p.ix, p.iz) !== me) return { error: `Plot ${p.ix},${p.iz} is not in your nation.` };
    const k = `${p.ix},${p.iz}`;
    if (owned.has(k) && !rented(k)) return { error: `Plot ${k} already belongs to someone.` };
  }
  for (const p of list) {
    const k = `${p.ix},${p.iz}`, old = z[k];
    const lease = old?.renter && old.by === me ? { renter: old.renter, until: old.until } : {};
    if (mode === 'closed' && !lease.renter) delete z[k];
    else z[k] = { by: me, mode, price: mode === 'closed' ? 0 : price, ...lease };
  }
  return { ok: true, n: list.length };
}
// Rent plots for `weeks` (1-4): plots the Emperor put up for rent, or ones you already rent (more
// time). Returns { total, pay: { Emperor: coins }, until: { key: time } } or { error }.
export function checkRent(list, { owned, at, me = buyer, weeks, now = Date.now() }) {
  if (!Array.isArray(list) || !list.length) return { error: 'Choose some land first.' };
  if (list.length > MAX_AT_ONCE) return { error: `You can rent up to ${MAX_AT_ONCE} plots at once.` };
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > MAX_RENT_WEEKS) return { error: `Rent for 1 to ${MAX_RENT_WEEKS} weeks.` };
  let total = 0;
  const pay = {}, until = {}, seen = new Set();
  for (const p of list) {
    const k = `${p.ix},${p.iz}`;
    if (seen.has(k)) return { error: 'The same plot is chosen twice.' };
    seen.add(k);
    const z = zoneAt(p.ix, p.iz);
    const mineNow = z?.renter === me && owned.has(k);
    if (!z || z.mode !== 'rent' || z.by === me) return { error: `Plot ${k} is not for rent.` };
    if (owned.has(k) && !mineNow) return { error: `Plot ${k} already belongs to someone.` };
    if (!mineNow && (!at || !inReach(p.ix, p.iz, at.x, at.z))) return { error: `Plot ${k} is too far away. You can rent land up to ${REACH} m from where you stand.` };
    const from = mineNow ? Math.max(now, z.until) : now;
    if (from + weeks * RENT_WEEK - now > MAX_RENT_WEEKS * RENT_WEEK) return { error: `You can rent at most ${MAX_RENT_WEEKS} weeks ahead.` };
    total += z.price * weeks;
    pay[z.by] = (pay[z.by] || 0) + z.price * weeks;
    until[k] = from + weeks * RENT_WEEK;
  }
  return { total, pay, until };
}
// Rented plots whose time is up: [{ key, ix, iz, renter }] (their renter loses them, and what stands on them)
export function endedLeases(z, now = Date.now()) {
  return Object.entries(z).filter(([, v]) => v.renter && v.until <= now).map(([key, v]) => { const [ix, iz] = key.split(',').map(Number); return { key, ix, iz, renter: v.renter }; });
}
