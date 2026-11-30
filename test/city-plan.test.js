// The plan of a great city on two levels (public/js/data/citylayout.mjs, citylevels.mjs). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../public/js/data/citylayout.mjs');
const C = require('../public/js/data/citylevels.mjs');

const plan = L.cityPlan();
const firstTiers = (list, quotas) => { let i = 0; for (const [tier, n] of quotas) for (let k = 0; k < n; k++, i++) if (list[i].tier !== tier) return `${tier} #${i}`; return 'ok'; };

test('the houses people already own or were born in keep their numbers and their quarter', () => {
  assert.equal(firstTiers(plan.family, [['common', 245], ['noble', 39], ['dump', 462]]), 'ok');
  assert.equal(firstTiers(plan.sale, [['common', 38], ['noble', 9], ['dump', 95]]), 'ok');
  assert.equal(plan.sale[0].id, 'common0');
  assert.equal(plan.sale[38].id, 'noble38');
  assert.equal(plan.sale[47].id, 'dump47');
  assert.equal(new Set(plan.sale.map((h) => h.id)).size, plan.sale.length);
});

test('the quarters lie by distance from the middle: noble, then common, then the Dump', () => {
  for (const h of [...plan.family, ...plan.sale]) assert.equal(C.tierAt(h.x, h.z).id, h.tier, `${h.tier} house at ${Math.round(h.x)}, ${Math.round(h.z)}`);
});

test('the city is one level but for Castle Hill, and the ramp joins the two', () => {
  for (const h of [...plan.family, ...plan.sale, ...plan.shops, ...plan.academies]) assert.equal(C.cityLift(h.x, h.z), 0);
  assert.equal(C.cityLift(0, 0), 0); // the shrine plaza
  assert.equal(C.cityLift(C.HILL.x, C.HILL.z), C.HILL.y);
  assert.equal(C.cityLift(L.CASTLE_SPOT.x, L.CASTLE_SPOT.z), C.HILL.y);
  assert.equal(C.cityLift(0, -C.RAMP_FOOT), 0);
  assert.equal(C.cityLift(0, -C.RAMP_TOP), C.HILL.y);
  let last = 0;
  for (let n = C.RAMP_FOOT; n <= C.RAMP_TOP; n += 2) { const y = C.cityLift(0, -n); assert.ok(y >= last && y - last < 1, `ramp step at ${n}`); last = y; }
});

test('nothing is built across a main road, and the Guild Hall stands in the Common Quarter', () => {
  for (const h of [...plan.family, ...plan.sale, ...plan.shops, ...plan.academies]) {
    const half = Math.min(h.w, h.d) / 2;
    for (const a of [C.ROAD_ANGLES.south, C.ROAD_ANGLES.east, C.ROAD_ANGLES.west]) {
      const { along, lat } = C.alongRoad(h.x, h.z, a);
      assert.ok(along < 0 || Math.abs(lat) > C.ROAD_HALF + half - 0.5, `house on a road at ${Math.round(h.x)}, ${Math.round(h.z)}`);
    }
  }
  assert.equal(C.tierAt(L.GUILD_SPOT.x, L.GUILD_SPOT.z).id, 'common');
});
