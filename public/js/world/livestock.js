// Your own farm animals (data/livestock.mjs): cows, goats, sheep, chickens and turkeys let out on
// your land set to Farm. While you are near, each one is out in the world, kept to its plot; the
// use key beside one that is ready collects its milk, wool or eggs. Feeding and petting them is the
// same as any farm animal (husbandry.js).
import * as THREE from 'three';
import { ITEMS } from '../data/items.mjs';
import { LIVESTOCK, STOCK_ITEMS, PER_PLOT, MAX_STOCK, SHOW_NEAR, plotPen, plotOf, readyAt, cleanHerd, fitHerd } from '../data/livestock.mjs';

const OWN = 'own'; // (m.farm for your own animals: they are never hunted)

export function createLivestock({ game, creatures, say, floatText, getPos, myFarmPlots }) {
  const out = new Map(); // entry key -> the creature in the world
  const herd = () => {
    const c = game.character;
    // (sold one? it leaves your land)
    const fit = fitHerd(cleanHerd(c.livestock), (id) => game.count(id));
    if (fit.length !== (c.livestock || []).length) { c.livestock = fit; game.touch('bag'); }
    return c.livestock || (c.livestock = []);
  };
  const isMine = (ix, iz) => myFarmPlots().some((p) => p.ix === ix && p.iz === iz);

  // Let one out where you stand. Gives what happened, for the bag to show
  function letOut(item) {
    const kind = STOCK_ITEMS[item];
    if (!kind) return 'none';
    const p = getPos(), { ix, iz } = plotOf(p.x, p.z);
    const list = herd(), name = ITEMS[item].name.toLowerCase();
    if (list.filter((e) => e.kind === kind).length >= game.count(item)) { say(`All your ${name}s are already out on your land`, 'note'); return 'all'; }
    if (!isMine(ix, iz)) { say(`Stand on your own land set to Farm to let your ${name} out. Press {key:land} for the land grid: buy a plot, then set it to Farm`, 'hurt'); return 'land'; }
    if (list.filter((e) => e.ix === ix && e.iz === iz).length >= PER_PLOT) { say(`This plot is full (${PER_PLOT} creatures). Let it out on another plot of your Farm land`, 'note'); return 'full'; }
    if (list.length >= MAX_STOCK) { say(`You keep as many creatures as you can (${MAX_STOCK})`, 'note'); return 'full'; }
    list.push({ k: `${kind}-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4)}`, kind, ix, iz, at: Date.now() });
    game.touch('bag');
    say(`Your ${name} is out on your land. ${LIVESTOCK[kind].verb} it with the use key when it is ready`, 'exp');
    return 'ok';
  }

  // bring the animals near you out into the world, and take the far ones away
  let next = 0;
  function tick(t) {
    if (t < next) return;
    next = t + 1;
    const p = getPos(), list = herd(), keep = new Set();
    for (const e of list) {
      const pen = plotPen(e.ix, e.iz);
      const near = Math.hypot(pen.x - p.x, pen.z - p.z) < SHOW_NEAR && isMine(e.ix, e.iz);
      if (!near) continue;
      keep.add(e.k);
      const m = out.get(e.k);
      if (m && !m.dead && creatures().list.includes(m)) continue;
      const a = LIVESTOCK[e.kind].animal;
      const made = creatures().spawnAt(`a_${a}`, 1, pen.x + (Math.random() - 0.5) * pen.hw * 1.6, pen.z + (Math.random() - 0.5) * pen.hd * 1.6, { keep: true, farm: OWN, pen, own: e.k });
      made.heading = Math.random() * 6.28;
      out.set(e.k, made);
    }
    for (const [k, m] of out) if (!keep.has(k)) { creatures().removeWhere((q) => q === m); out.delete(k); }
  }

  // one of your animals beside you, and its entry
  function mineNear(r = 2.6) {
    const p = getPos();
    for (const e of herd()) {
      const m = out.get(e.k);
      if (m && !m.dead && Math.hypot(m.x - p.x, m.z - p.z) - (m.radius || 0.5) < r) return { e, m };
    }
    return null;
  }
  const what = (e) => { const L = LIVESTOCK[e.kind]; return `${L.n} ${ITEMS[L.gives].name}`; };
  // the use key's prompt beside one that is ready (null: nothing to collect, so you pet or feed it)
  function useLabel() {
    const n = mineNear();
    if (!n || Date.now() < readyAt(n.e)) return null;
    return `${LIVESTOCK[n.e.kind].verb} your ${ITEMS[LIVESTOCK[n.e.kind].item].name.toLowerCase()}`;
  }
  function collect() {
    const n = mineNear();
    if (!n) return false;
    const L = LIVESTOCK[n.e.kind];
    if (Date.now() < readyAt(n.e)) return false;
    if (!game.addItem(L.gives, L.n)) { say('Your bag is full', 'hurt'); return true; }
    n.e.at = Date.now();
    game.touch('bag');
    floatText(`+${what(n.e)}`, new THREE.Vector3(n.m.x, n.m.y + n.m.height + 0.3, n.m.z), 'exp');
    say(`You get ${what(n.e)} from your ${ITEMS[L.item].name.toLowerCase()}. Again in ${L.mins} minutes`, 'exp');
    return true;
  }
  function clear() { for (const m of out.values()) creatures().removeWhere((q) => q === m); out.clear(); }

  return { letOut, tick, useLabel, collect, clear, herd: () => herd().map((e) => ({ ...e, ready: Date.now() >= readyAt(e), out: out.has(e.k) })) };
}
