// The islands of the open sea (data/isles.mjs) and what a map shows of them
const test = require('node:test');
const assert = require('node:assert');

const load = async () => ({
  W: await import('../public/js/data/world-layout.mjs'),
  D: await import('../public/js/data/discovery.mjs'),
  B: await import('../public/js/data/boats.mjs'),
  C: await import('../public/js/data/seacities.mjs'),
});

test('every sea island rises from the sea, apart from the others and clear of the harbours and the Tidekin', async () => {
  const { W, B, C } = await load();
  const sea = W.WILD_LANDS.filter((w) => w.seed > 100);
  assert.ok(sea.length > 120);
  const o = {};
  for (const w of sea) {
    const at = W.toWorld(w.px, w.py), s = W.sample(at.x, at.z, o);
    assert.equal(s.isle, w.id, `${w.id} is its own land`);
    assert.ok(s.h > s.water || w.shape === 'atoll', `${w.id} stands above the water`);
    for (const h of B.HARBOURS) assert.ok(Math.hypot(h.x - at.x, h.z - at.z) > 8000, `${w.id} is off ${h.name}'s approach`);
    for (const c of C.allSeaCities()) assert.ok(Math.hypot(c.x - at.x, c.z - at.z) > 5000, `${w.id} is clear of ${c.name}`);
  }
  assert.equal(new Set(W.WILD_LANDS.map((w) => w.id)).size, W.WILD_LANDS.length);
});

test('a few islands are on every map from the start; the rest are found, then charted', async () => {
  const { W, D } = await load();
  const known = W.WILD_LANDS.filter((w) => w.known), hidden = W.WILD_LANDS.filter((w) => !w.known);
  assert.ok(known.length > 20 && hidden.length > known.length * 2);
  const found = { lands: ['heart'], isles: {}, towns: {}, sites: {} };
  const k = known[0], h = hidden.find((w) => w.seed > 100);
  assert.ok(D.knowsLand(found, {}, W.UNCHARTED, k.id));
  assert.ok(!D.knowsLand(found, {}, W.UNCHARTED, h.id));
  assert.equal(D.isleName({}, k.id), k.name);
  assert.equal(D.isleLandWhyNot(k.id, {}, 'Someone'), null);
  const c = { name: 'Finder', found: { ...found, isles: { [k.id]: 1, [h.id]: 1 } } };
  assert.ok(D.chartLand({}, c, { isle: k.id, how: 'sell', name: 'Mine Now' }).error);
  assert.ok(D.chartLand({}, c, { isle: h.id, how: 'sell', name: 'Fresh Find' }).error, 'not before it was surveyed');
  c.found.isles[h.id] = D.surveyTime(h);
  assert.ok(D.chartLand({}, c, { isle: h.id, how: 'sell', name: 'Fresh Find' }).ok);
});

test('the Guild pays more for a bigger land, and a land must be stayed on longer the bigger it is', async () => {
  const { W, D } = await load();
  const isles = W.WILD_LANDS.filter((w) => w.kind === 'island' && w.biome === 'plains').sort((a, b) => D.landArea(a) - D.landArea(b));
  const small = isles[0], big = isles[isles.length - 1];
  assert.ok(D.landArea(big) > D.landArea(small) * 4);
  assert.ok(D.chartReward(big) > D.chartReward(small) * 2);
  assert.ok(D.surveyTime(big) > D.surveyTime(small));
  for (const m of W.WILD_LANDS.filter((w) => w.kind === 'continent')) assert.ok(D.chartReward(m) > Math.max(...W.WILD_LANDS.filter((w) => w.kind === 'island').map(D.chartReward)));
  // a find kept over a reload is cleaned to whole seconds, never past the survey
  assert.equal(D.cleanFound({ isles: { [big.id]: 1e9 } }).isles[big.id], D.surveyTime(big));
});
