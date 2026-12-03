// Buying many plots at once on a mini-continent you founded: the first one ever founded is all free for its
// founder (2026-12-03); a later founder's grant covers as many as it has left, box or one by one.
const test = require('node:test');
const assert = require('node:assert');

test('a founder\'s grant covers a box of plots up to what is left, and says which are free', async () => {
  const W = await import('../public/js/data/world-layout.mjs');
  const L = await import('../public/js/data/land.mjs');
  const w = W.WILD_LANDS.find((q) => q.kind === 'continent');
  const at = W.toWorld(w.px, w.py), o = {};
  assert.equal(W.sample(at.x, at.z, o).isle, w.id);
  const ix0 = Math.floor(at.x / L.PLOT), iz0 = Math.floor(at.z / L.PLOT);
  const box = [];
  for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) box.push({ ix: ix0 + i, iz: iz0 + j });
  const onIsle = box.filter((p) => W.sample((p.ix + 0.5) * L.PLOT, (p.iz + 0.5) * L.PLOT, {}).isle === w.id);
  assert.equal(onIsle.length, 100, 'the whole box is on the land');
  // (Ada founded another mini-continent first, so this one has the 100-plot grant)
  const first = W.WILD_LANDS.find((q) => q.kind === 'continent' && q.id !== w.id).id;
  const chart = (grant) => L.setLandCharts({ [first]: { name: 'First', founder: 'Ada', owner: null, grant: 0, at: 1 }, [w.id]: { name: 'Testland', founder: 'Ada', owner: null, grant, at: 2 } });

  chart(100);
  let r = L.purchaseCost(box, 'Ada', new Set());
  assert.equal(r.total, 0, 'a full grant: all 100 free');
  assert.equal(r.free.size, 100);
  assert.equal(r.grants[w.id], 100);
  // one by one costs the same as all together
  assert.equal(box.reduce((a, p) => a + L.purchaseCost([p], 'Ada', new Set()).total, 0), 0);

  chart(99); // (one plot already taken free)
  r = L.purchaseCost(box, 'Ada', new Set());
  const cheapest = Math.min(...box.map((p) => L.plotPrice(p.ix, p.iz)));
  assert.equal(r.total, cheapest, 'only the one plot past the grant is paid for (the cheapest)');
  assert.equal(r.free.size, 99);
  assert.equal(r.grantLeft[w.id], 99);

  // someone else pays for every plot
  r = L.purchaseCost(box, 'Bo', new Set());
  assert.equal(r.free.size, 0);
  L.setLandCharts({});
});

test('each founder\'s first mini-continent is all free for them; one they found later keeps 100 plots', async () => {
  const W = await import('../public/js/data/world-layout.mjs');
  const L = await import('../public/js/data/land.mjs');
  const D = await import('../public/js/data/discovery.mjs');
  const [m1, m2, m3] = W.WILD_LANDS.filter((q) => q.kind === 'continent');
  const boxOn = (w) => {
    const at = W.toWorld(w.px, w.py), ix0 = Math.floor(at.x / L.PLOT), iz0 = Math.floor(at.z / L.PLOT);
    const box = [];
    for (let i = 0; i < 10; i++) for (let j = 0; j < 11; j++) box.push({ ix: ix0 + i, iz: iz0 + j });
    return box.filter((p) => W.sample((p.ix + 0.5) * L.PLOT, (p.iz + 0.5) * L.PLOT, {}).isle === w.id);
  };
  // Mo founded m1 then m2 (before the `whole` mark existed: the earliest is the whole one); Bo founded m3
  const charts = { [m1.id]: { name: 'First', founder: 'Mo', owner: null, grant: 0, at: 1 }, [m2.id]: { name: 'Second', founder: 'Mo', owner: null, grant: 100, at: 2 },
    [m3.id]: { name: 'Bos', founder: 'Bo', owner: null, grant: 0, at: 3 } };
  assert.equal(D.wholeLand(charts, 'Mo'), m1.id);
  assert.equal(D.wholeLand(charts, 'Bo'), m3.id);
  L.setLandCharts(charts);
  const a = boxOn(m1), b = boxOn(m2), c3 = boxOn(m3);
  assert.ok(a.length > 100 && b.length > 100 && c3.length > 100, 'boxes bigger than a grant');
  let r = L.purchaseCost(a, 'Mo', new Set());
  assert.equal(r.total, 0, 'his first: free even past 100 plots with no grant left');
  assert.deepEqual(r.grants, {}, 'and uses up no grant');
  r = L.purchaseCost(b, 'Mo', new Set());
  assert.equal(r.free.size, 100, 'his second: 100 free plots');
  assert.ok(r.total > 0, 'and he pays for the rest');
  assert.equal(L.purchaseCost(c3, 'Bo', new Set()).total, 0, 'Bo\'s first is all free for Bo');
  assert.equal(L.purchaseCost(a, 'Bo', new Set()).free.size, 0, 'others pay on Mo\'s land');
  L.setLandCharts({});
});
