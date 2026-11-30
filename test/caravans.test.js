// Merchant caravans (public/js/data/caravans.mjs): routes, the timetable, cargo, ambushes and
// escort work. Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../public/js/data/caravans.mjs');
const G = require('../public/js/data/goods.mjs');
const { ITEMS } = require('../public/js/data/items.mjs');

const T = Date.UTC(2026, 10, 30, 12);

test('routes join towns of the same land, over dry ground, none too long', () => {
  assert.ok(C.ROUTES.length >= 30);
  for (const r of C.ROUTES) {
    const a = C.stopById(r.a), b = C.stopById(r.b);
    assert.equal(a.region, b.region);
    assert.ok(r.len < (r.region === 'heart' ? C.MAX_ROUTE : C.MAX_ROUTE_WILD) * 1.3);
  }
  assert.ok(C.ROUTES.some((r) => r.a === 'central' || r.b === 'central'));
  assert.ok(C.ROUTES.some((r) => r.a.startsWith('harbour_') || r.b.startsWith('harbour_')));
});

test('the timetable is the same for everyone and runs out, rest, back, rest', () => {
  const r = C.ROUTES[0];
  const L = C.legAt(r, 0, T);
  assert.deepEqual(C.legAt(r, 0, T), L);
  assert.equal(C.legByKey(L.key, T).depart, L.depart);
  // it leaves its start, reaches the far end after `travel`, rests REST_MS, then turns back
  const at0 = C.legAt(r, 0, L.depart + 1), atEnd = C.legAt(r, 0, L.arrive + 1000);
  assert.ok(at0.onRoad && at0.d < 10);
  assert.ok(!atEnd.onRoad);
  assert.equal(Math.round(atEnd.d), Math.round(r.len));
  const next = C.nextLeg(L);
  assert.equal(next.depart, L.restEnd);
  assert.equal(next.from, L.to);
  assert.equal(C.legAt(r, 0, next.depart + 1000).key, next.key);
  // the two caravans of a route set out well apart (never side by side on the same road)
  for (let t = T; t < T + C.roundMs(r); t += 60000) {
    const a = C.legAt(r, 0, t), b = C.legAt(r, 1, t);
    if (a.onRoad && b.onRoad && a.from === b.from) assert.ok(Math.abs(a.depart - b.depart) >= C.roundMs(r) / 4 - 1);
  }
});

test('caravans carry what is scarce where they go, only halal food, priced by the land', () => {
  for (const r of C.ROUTES) for (const k of [0, 1]) {
    const L = C.legAt(r, k, T), cargo = C.cargoOf(L), land = C.stopById(L.to).region;
    assert.ok(cargo.goods.length >= 2);
    for (const g of cargo.goods) {
      assert.ok(ITEMS[g.id], g.id);
      assert.ok(!/^raw_/.test(g.id));
      assert.ok(g.n >= 3 && g.n <= 8);
      assert.equal(g.price, C.priceAt(g.id, land));
    }
    // from a harbour: goods of other lands, never this land's own
    if (L.from.startsWith('harbour_')) for (const g of cargo.goods) assert.notEqual(G.standing(g.id, land), 'home');
  }
  assert.ok(C.priceAt('emerald', 'heart') > ITEMS.emerald.price); // (found only in Mirefall)
  assert.ok(C.priceAt('emerald', 'mire') < ITEMS.emerald.price);
});

test('ambushes: some trips, the same dice for everyone, stronger monsters lose more wagons', () => {
  let n = 0, lost = 0;
  for (const r of C.ROUTES) for (let i = 0; i < 20; i++) {
    const L = C.legByKey(`${r.id}#0#${i}#0`, T), a = C.ambushOf(L);
    assert.deepEqual(C.ambushOf(L), a);
    if (!a) continue;
    n++; if (!a.held) lost++;
    assert.ok(a.at >= 0.2 && a.at <= 0.8 && a.n >= 3 && a.n <= 8 && a.level >= 1);
  }
  const all = C.ROUTES.length * 20;
  assert.ok(n > all * 0.25 && n < all * 0.55, `${n} of ${all}`);
  assert.ok(lost > 0 && lost < n / 2);
});

test('escort work: posted for caravans leaving nearby soon, paid by road and danger, kept clean', () => {
  const list = C.escortsNear(0, 0, T);
  assert.ok(list.length > 0);
  for (const L of list) {
    assert.ok(L.depart >= T && L.depart - T <= C.ESCORT_AHEAD_MS);
    const s = C.stopById(L.from);
    assert.ok(Math.hypot(s.x, s.z) <= C.ESCORT_FROM);
  }
  const L = list[0];
  const low = C.escortPay(L, 5, 100), high = C.escortPay(L, 80, 5000);
  assert.ok(low.coins > 0 && high.coins > low.coins && high.exp > low.exp);
  const e = C.cleanEscort({ key: L.key, pay: low, with: 12.7, joined: true, fought: 1, extra: 'x' });
  assert.deepEqual(e, { key: L.key, pay: low, with: 12, joined: true, fought: 1 });
  assert.equal(C.cleanEscort({ key: 'nowhere#0#1#0' }), null);
  assert.deepEqual(C.cleanBought({ [L.key]: { bread: 2, nothing: 3, apple: -1 } }), { [L.key]: { bread: 2 } });
});
