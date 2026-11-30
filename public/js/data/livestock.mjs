// Farm animals of your own: bought at any Farm Stand and let out on your own land set to Farm.
// The animal's item is kept with you while it is yours (like a mount): how many you own is how
// many you have (shown in the Pets, mounts & ships window, not the bag), and `character.livestock` says where each one you let out lives. Sell the
// item and one of them leaves your land. Each makes something every so often (coolant, wire wool, spark pods):
// press the use key beside it to collect it.
// (Each kind names the animal in data/animals.mjs it looks like, so a kind can be reskinned later
//  by pointing it at another animal.)
import { PLOT } from './world-layout.mjs';

export const LIVESTOCK = {
  cow: { item: 'stock_cow', animal: 'cow', gives: 'milk', n: 2, mins: 20, verb: 'Draw coolant from' },
  goat: { item: 'stock_goat', animal: 'goat', gives: 'milk', n: 1, mins: 15, verb: 'Draw coolant from' },
  sheep: { item: 'stock_sheep', animal: 'sheep', gives: 'wool', n: 2, mins: 30, verb: 'Shear' },
  chicken: { item: 'stock_chicken', animal: 'chicken', gives: 'egg', n: 1, mins: 10, verb: 'Collect the spark pods from' },
  turkey: { item: 'stock_turkey', animal: 'turkey', gives: 'egg', n: 2, mins: 20, verb: 'Collect the spark pods from' },
};
export const STOCK_ITEMS = Object.fromEntries(Object.entries(LIVESTOCK).map(([id, k]) => [k.item, id]));
export const PER_PLOT = 6;     // animals one plot of Farm land can keep
export const MAX_STOCK = 60;   // animals one player can keep in all
export const SHOW_NEAR = 220;  // your animals are out in the world while you are this close (m)

// the fenced-in box of a plot that animals keep to (a step in from its edges)
export const plotPen = (ix, iz) => ({ x: ix * PLOT + PLOT / 2, z: iz * PLOT + PLOT / 2, hw: PLOT / 2 - 1.5, hd: PLOT / 2 - 1.5 });
export const plotOf = (x, z) => ({ ix: Math.floor(x / PLOT), iz: Math.floor(z / PLOT) });
// ready to give again? (`at`: when it last gave)
export const readyAt = (e) => (Number(e.at) || 0) + LIVESTOCK[e.kind].mins * 60000;

// one animal let out: { k: its own key, kind, ix, iz, at }
export function cleanHerd(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const e of list.slice(0, MAX_STOCK)) {
    if (!e || !LIVESTOCK[e.kind] || typeof e.k !== 'string' || e.k.length > 40) continue;
    const ix = Number(e.ix), iz = Number(e.iz);
    if (!Number.isInteger(ix) || !Number.isInteger(iz)) continue;
    out.push({ k: e.k, kind: e.kind, ix, iz, at: Math.max(0, Number(e.at) || 0) });
  }
  return out;
}
// no more let out of a kind than you own (selling one takes one off your land)
export function fitHerd(list, count) {
  const seen = {};
  return list.filter((e) => { seen[e.kind] = (seen[e.kind] || 0) + 1; return seen[e.kind] <= count(LIVESTOCK[e.kind].item); });
}
