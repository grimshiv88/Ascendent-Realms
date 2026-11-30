// A nation's land: closed to others unless its Emperor sells or rents it out (public/js/data/land.mjs)
const test = require('node:test');
const assert = require('node:assert');
const L = require('../public/js/data/land.mjs');

// Ada rules a ring of land 16 plots across with an empty middle (100+ joined plots)
const O = 3000;
const ring = [];
for (let i = 0; i < 16; i++) for (const [x, z] of [[i, 0], [i, 15], [0, i], [15, i], [i, 1], [i, 14], [1, i], [14, i]]) if (!ring.some((p) => p.ix === x + O && p.iz === z + O)) ring.push({ ix: x + O, iz: z + O, owner: 'Ada' });
const owned = () => new Set(ring.map((p) => `${p.ix},${p.iz}`));
const mid = { ix: O + 7, iz: O + 7 }, mid2 = { ix: O + 8, iz: O + 7 }, out = { ix: O + 40, iz: O + 7 };
const at = { x: (O + 7) * L.PLOT, z: (O + 7) * L.PLOT };
const setup = (zones = {}) => { L.setLandOwners(ring); L.setLandZones(zones); return zones; };

test('land inside a nation is closed to everyone but its Emperor until marked', () => {
  setup();
  assert.equal(L.nationAt(mid.ix, mid.iz), 'Ada');
  assert.equal(L.nationAt(out.ix, out.iz), null);
  assert.match(L.whyNot(mid.ix, mid.iz, null, 'Bo') || '', /Ada's nation/);
  const take = L.checkPurchase([mid], { owned: owned(), mine: owned(), at, me: 'Ada' });
  assert.ok(!take.error, take.error);
  assert.equal(take.total, 0);
  assert.match(L.checkPurchase([mid], { owned: owned(), mine: new Set(), at, me: 'Bo' }).error, /not put this land up/);
});

test('the Emperor sells at their own price, and the coins go to them', () => {
  const z = setup();
  assert.match(L.zoneLand(z, [out], { me: 'Ada', mode: 'sale', price: 500, owned: owned() }).error, /not in your nation/);
  assert.match(L.zoneLand(z, [mid], { me: 'Bo', mode: 'sale', price: 500, owned: owned() }).error, /not in your nation/);
  assert.match(L.zoneLand(z, [mid], { me: 'Ada', mode: 'sale', price: 0, owned: owned() }).error, /Set a price/);
  assert.ok(L.zoneLand(z, [mid], { me: 'Ada', mode: 'sale', price: 12345, owned: owned() }).ok);
  L.setLandZones(z);
  const r = L.checkPurchase([mid], { owned: owned(), mine: new Set(), at, me: 'Bo' });
  assert.ok(!r.error, r.error);
  assert.equal(r.total, 12345);
  assert.deepEqual(r.pay, { Ada: 12345 });
  // closed again: nobody may take it
  assert.ok(L.zoneLand(z, [mid], { me: 'Ada', mode: 'closed', owned: owned() }).ok);
  assert.equal(z[`${mid.ix},${mid.iz}`], undefined);
});

test('land for rent: rented by the week, paid to the Emperor, and given back when the time is up', () => {
  const z = setup();
  assert.ok(L.zoneLand(z, [mid, mid2], { me: 'Ada', mode: 'rent', price: 300, owned: owned() }).ok);
  L.setLandZones(z);
  assert.match(L.checkPurchase([mid], { owned: owned(), mine: new Set(), at, me: 'Bo' }).error, /for rent only/);
  assert.match(L.checkRent([mid], { owned: owned(), at, me: 'Bo', weeks: 9 }).error, /1 to 4 weeks/);
  const now = 1e12;
  const r = L.checkRent([mid, mid2], { owned: owned(), at, me: 'Bo', weeks: 2, now });
  assert.ok(!r.error, r.error);
  assert.equal(r.total, 1200);
  assert.deepEqual(r.pay, { Ada: 1200 });
  for (const [k, until] of Object.entries(r.until)) { z[k].renter = 'Bo'; z[k].until = until; }
  L.setLandZones(z);
  const held = new Set([...owned(), `${mid.ix},${mid.iz}`, `${mid2.ix},${mid2.iz}`]);
  // more time, up to four weeks ahead
  assert.ok(!L.checkRent([mid], { owned: held, at: null, me: 'Bo', weeks: 2, now }).error);
  assert.match(L.checkRent([mid], { owned: held, at: null, me: 'Bo', weeks: 3, now }).error, /at most 4 weeks/);
  assert.match(L.checkRent([mid], { owned: held, at, me: 'Cy', weeks: 1, now }).error, /belongs to someone/);
  // the Emperor closes it: the renter keeps it until their time is up
  assert.ok(L.zoneLand(z, [mid], { me: 'Ada', mode: 'closed', owned: held, rented: (k) => !!z[k]?.renter }).ok);
  assert.equal(z[`${mid.ix},${mid.iz}`].renter, 'Bo');
  assert.deepEqual(L.endedLeases(z, now + 1).length, 0);
  assert.deepEqual(L.endedLeases(z, now + 3 * L.RENT_WEEK).map((e) => e.renter), ['Bo', 'Bo']);
});

test('a second island joins the nation its Emperor already rules', () => {
  const D = require('../public/js/data/discovery.mjs');
  const charts = {};
  const c = { name: 'Ada', found: { isles: { i1: 9999, i2: 9999 } } };
  assert.ok(D.chartLand(charts, c, { isle: 'i1', how: 'claim', name: 'Greenhold' }).ok);
  assert.ok(D.chartLand(charts, c, { isle: 'i2', how: 'claim', name: 'Ashpeak' }).ok);
  assert.equal(charts.i1.owner, 'Ada');
  assert.equal(charts.i2.owner, 'Ada');
});

test('the charter renames their land; others cannot; a name can be kept before charting', () => {
  const D = require('../public/js/data/discovery.mjs');
  const charts = {};
  const ada = { name: 'Ada', found: { isles: { i1: 9999 } } };
  assert.ok(D.chartLand(charts, ada, { isle: 'i1', how: 'claim', name: 'Greenhold' }).ok);
  assert.match(D.chartLand(charts, ada, { isle: 'i1', how: 'claim', name: 'Greenhold' }).error, /You charted it already/);
  assert.match(D.chartLand(charts, { name: 'Bo', found: { isles: { i1: 9999 } } }, { isle: 'i1', how: 'claim', name: 'X' }).error, /Ada charted it first/);
  assert.ok(D.chartLand(charts, ada, { isle: 'i1', how: 'rename', name: 'Orion' }).ok);
  assert.equal(charts.i1.name, 'Orion');
  assert.match(D.chartLand(charts, { name: 'Bo' }, { isle: 'i1', how: 'rename', name: 'Mine' }).error, /Only Ada/);
  const f = D.cleanFound({ isles: { i1: 3 }, names: { i1: 'Cee Land', i2: 'Nowhere' } });
  assert.deepEqual(f.names, { i1: 'Cee Land' });
});
