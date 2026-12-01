// Buying many plots at once on a mini-continent you founded: the founder's grant covers as many as it
// has left, the same whether they are picked one by one or as a box, and the Land window can say which.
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
  const chart = (grant) => L.setLandCharts({ [w.id]: { name: 'Testland', founder: 'Ada', owner: null, grant } });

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
