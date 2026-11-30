// Gates and dungeon breaks (public/js/data/rifts.mjs). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../public/js/data/rifts.mjs');
const L = require('../public/js/data/world-layout.mjs');
const D = require('../public/js/data/depths.mjs');

test('Gates are the same every time they are worked out, and open out in the fields', () => {
  const now = Date.UTC(2026, 11, 3, 12);
  const a = G.riftsAround(now), b = JSON.parse(JSON.stringify(G.riftsAround(now)));
  assert.ok(a.length > 0);
  assert.deepEqual(a, b);
  for (const g of a) {
    assert.ok(G.RIFT_RANKS.includes(g.rank));
    const R = G.RANK[g.rank];
    assert.ok(g.level >= R.lv[0] && g.level <= R.lv[1]);
    assert.equal(g.breaks - g.opens, R.open * 60000);
    assert.ok(g.opens <= now && g.breaks > now);
    assert.equal(L.safeZoneAt(g.x, g.z), null, 'not on a town\'s safe ground');
    const s = L.sample(g.x, g.z, {});
    assert.ok(s.h > s.water, 'on dry land');
    assert.equal(G.riftById(g.id, now).id, g.id);
  }
});

test('every rank turns up, the low ones near Central City', () => {
  const n = {};
  let nearCentral = 0, nearLow = 0;
  for (let s = 0; s < 2000; s++) for (const g of G.slotRifts(s)) {
    n[g.rank] = (n[g.rank] || 0) + 1;
    if (g.town === 'central') { nearCentral++; if (['F', 'E', 'D'].includes(g.rank)) nearLow++; }
  }
  for (const r of G.RIFT_RANKS) assert.ok(n[r] > 0, `${r} turns up`);
  assert.ok(n.SSS < n.F / 5, 'SSS is rare');
  assert.ok(nearLow / nearCentral > 0.8, 'mostly low ranks by Central City');
});

test('a Gate nobody closes breaks into an attack on its town; a closed one never does', () => {
  const now = Date.UTC(2026, 11, 3, 12);
  const g = G.riftsAround(now)[0];
  const after = g.breaks + G.MARCH_MS + 60000;
  assert.equal(G.breakRaids({}, g.breaks + 60000).filter((r) => r.rift === g.id).length, 0, 'on the march: not at the town yet');
  const breaks = G.breakRaids({}, after).filter((r) => r.rift === g.id);
  assert.equal(breaks.length, 1);
  const r = breaks[0];
  assert.equal(r.place, g.town);
  assert.equal(r.n, G.RANK[g.rank].out);
  assert.equal(r.level, g.level);
  assert.ok(r.id >= G.BREAK_ID);
  assert.equal(G.breakRaids({ [g.id]: 'Someone' }, after).filter((x) => x.rift === g.id).length, 0);
  assert.equal(G.breakRaids({}, g.breaks - 1000).filter((x) => x.rift === g.id).length, 0, 'not before its time');
  assert.equal(r.at, g.breaks + G.MARCH_MS);
  assert.equal(G.riftOpen(g, {}, after), false);
  assert.equal(G.riftOpen(g, { [g.id]: 'x' }, g.opens + 1000), false);
  assert.equal(G.riftOpen(g, {}, g.opens + 1000), true);
});

test('a Gate\'s dungeon is laid out like a cave, with its boss in the last hall', () => {
  for (const g of G.riftsAround(Date.UTC(2026, 11, 3, 12))) {
    const cave = G.riftCave(g);
    const lay = D.caveLayout(cave);
    assert.equal(lay.chambers.length, D.SIZES[cave.size].chambers);
    assert.ok(lay.chambers.at(-1).boss);
    assert.ok(D.THEMES[cave.theme]);
  }
});

test('one Gate about every half hour, never two at once', () => {
  let n = 0, gaps = [];
  let last = null;
  for (let s = 0; s < 500; s++) {
    const list = G.slotRifts(s);
    assert.ok(list.length <= 1);
    for (const g of list) { n++; if (last) gaps.push(g.opens - last); last = g.opens; }
  }
  assert.ok(n > 480, `nearly every half hour has its Gate (${n} of 500)`);
  assert.ok(Math.min(...gaps) >= G.SLOT_MS * 0.9, 'never much closer than half an hour apart');
  assert.ok(G.slotRifts(0)[0].id >= 100000, 'new ids never meet the old 20-minute Gates\' ids');
});

test('a Guild Master can buy an open Gate; then only that guild may go in', () => {
  const now = Date.UTC(2026, 11, 3, 12);
  const g = G.riftsAround(now).find((x) => x.breaks - now > G.BUY_BEFORE_MS);
  const master = { id: 7, name: 'Iron Fang', mine: true };
  assert.match(G.canBuy(g, {}, {}, null, now).error, /guild/);
  assert.match(G.canBuy(g, {}, {}, { ...master, mine: false }, now).error, /Guild Master/);
  const ok = G.canBuy(g, {}, {}, master, now);
  assert.equal(ok.price, G.GATE_PRICE[g.rank]);
  const owners = { [g.id]: { guild: 7, name: 'Iron Fang' } };
  assert.match(G.canBuy(g, {}, owners, { id: 8, name: 'Other', mine: true }, now).error, /already bought/);
  assert.match(G.canBuy(g, { [g.id]: 'x' }, {}, master, now).error, /not open/);
  assert.match(G.canBuy(g, {}, {}, master, g.breaks - 60000).error, /too late/);
  assert.equal(G.mayEnter(g, owners, 7), true);
  assert.equal(G.mayEnter(g, owners, 8), false);
  assert.equal(G.mayEnter(g, owners, null), false);
  assert.equal(G.mayEnter(g, {}, null), true);
  for (const r of G.RIFT_RANKS) assert.ok(G.GATE_PRICE[r] > 0);
});

test('a break marches from its Gate to the edge of its town in half an hour', () => {
  const g = G.riftsAround(Date.UTC(2026, 11, 3, 12))[0];
  assert.equal(G.marchAt(g, g.breaks - 1000), null);
  assert.equal(G.marchAt(g, g.breaks + G.MARCH_MS), null, 'over once they reach the town');
  const start = G.marchAt(g, g.breaks), mid = G.marchAt(g, g.breaks + G.MARCH_MS / 2), end = G.marchAt(g, g.breaks + G.MARCH_MS - 1);
  assert.ok(Math.hypot(start.x - g.x, start.z - g.z) < 1, 'they set out from the Gate');
  const town = start.town;
  const dEnd = Math.hypot(end.x - town.x, end.z - town.z);
  assert.ok(dEnd < (g.townCity ? 1000 : 100), `they end at the town's edge (${dEnd.toFixed(0)} m)`);
  assert.ok(Math.hypot(mid.x - town.x, mid.z - town.z) < Math.hypot(g.x - town.x, g.z - town.z), 'halfway they are nearer');
  assert.equal(G.MARCH_MINUTES, 30);
  assert.ok(G.SOLDIERS(true) > G.SOLDIERS(false));
});
