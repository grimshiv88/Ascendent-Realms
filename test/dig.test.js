// Trenches and holes dug in your own land (public/js/data/dig.mjs)
const test = require('node:test');
const assert = require('node:assert');
const D = require('../public/js/data/dig.mjs');
const B = require('../public/js/data/building.mjs');
const W = require('../public/js/data/world-layout.mjs');

const land = (n) => { const out = []; for (let ix = 0; ix < n; ix++) for (let iz = 0; iz < n; iz++) out.push({ ix, iz, flat: 5, pieces: [] }); return out; };
const apply = (plots, r) => { for (const [k, d] of r.byPlot) { const p = plots.find((q) => `${q.ix},${q.iz}` === k); if (d) p.dig = d; else delete p.dig; } };

test('a trench dug along a line on your own land, priced by how much ground comes out', () => {
  const plots = land(3);
  const r = D.planDig(plots, { path: [{ u: 2, v: 2 }, { u: 12, v: 2 }], depth: 3 }, 'warrior');
  assert.ok(!r.error, r.error);
  apply(plots, r);
  const dug = Object.assign({}, ...plots.map((p) => p.dig || {}));
  assert.equal(Object.keys(dug).length, 11);
  assert.ok(Object.values(dug).every((d) => d === 3));
  assert.equal(r.cost, 11 * 3 * D.DIG_PRICE);
  assert.equal(D.planDig(land(3), { path: [{ u: 2, v: 2 }, { u: 12, v: 2 }], depth: 3 }, 'builder').cost, Math.round(r.cost / 2));
  // deeper costs more; a wide trench digs more
  assert.ok(D.planDig(land(3), { path: [{ u: 2, v: 2 }, { u: 12, v: 2 }], depth: 6 }, 'warrior').cost > r.cost);
  assert.ok(D.planDig(land(3), { path: [{ u: 2, v: 2 }, { u: 12, v: 2 }], depth: 3, wide: true }, 'warrior').cost > r.cost);
  // the same again is nothing to do
  assert.match(D.planDig(plots, { path: [{ u: 2, v: 2 }, { u: 12, v: 2 }], depth: 3 }, 'warrior').error, /already/);
});

test('a second line over part of a trench: a sheer drop, or a slope down', () => {
  const sheer = land(3), slope = land(3);
  for (const plots of [sheer, slope]) apply(plots, D.planDig(plots, { path: [{ u: 1, v: 5 }, { u: 13, v: 5 }], depth: 2 }, 'warrior'));
  apply(sheer, D.planDig(sheer, { path: [{ u: 9, v: 5 }, { u: 13, v: 5 }], depth: 8, edge: 'sheer' }, 'warrior'));
  apply(slope, D.planDig(slope, { path: [{ u: 9, v: 5 }, { u: 13, v: 5 }], depth: 8, edge: 'slope' }, 'warrior'));
  const at = (plots, i) => Object.assign({}, ...plots.map((p) => p.dig || {}))[`${i},5`];
  assert.equal(at(sheer, 8), 2);
  assert.equal(at(sheer, 9), 8);
  // on the slope, each step back up the trench is a little shallower
  assert.equal(at(slope, 8), 8 - D.SLOPE);
  assert.equal(at(slope, 7), 8 - 2 * D.SLOPE);
  assert.equal(at(slope, 1), 2);
  // depth 0 fills it back in
  apply(sheer, D.planDig(sheer, { path: [{ u: 1, v: 5 }, { u: 13, v: 5 }], depth: 0 }, 'warrior'));
  assert.ok(sheer.every((p) => !p.dig));
});

test('no digging off your land, under what you built, or too deep; nothing is built over a hole', () => {
  const plots = land(2);
  assert.match(D.planDig(plots, { path: [{ u: 2, v: 2 }, { u: 20, v: 2 }], depth: 3 }, 'warrior').error, /own land/);
  assert.match(D.planDig(plots, { path: [{ u: 2, v: 2 }], depth: D.MAX_DEPTH + 1 }, 'warrior').error, /depth/);
  assert.match(D.planDig(plots, { path: [], depth: 3 }, 'warrior').error, /Drag a line/);
  plots[0].pieces = [{ t: 'foundation', x: 1, z: 1, l: 0 }];
  assert.match(D.planDig(plots, { path: [{ u: 2, v: 2 }, { u: 4, v: 2 }], depth: 3 }, 'warrior').error, /built there/);
  plots[0].pieces = [];
  apply(plots, D.planDig(plots, { path: [{ u: 2, v: 2 }, { u: 4, v: 2 }], depth: 3 }, 'warrior'));
  assert.match(B.applyBuild(plots, { add: [{ t: 'foundation', x: 2, z: 1, l: 0 }] }, 'warrior', 0, []).error, /dug out/);
  assert.ok(!B.applyBuild(plots, { add: [{ t: 'foundation', x: 6, z: 6, l: 0 }] }, 'warrior', 0, []).error);
});

test('dug ground lies lower in the world', () => {
  const plot = { ix: 100, iz: 100, flat: 5 };
  W.setPreparedPlots([plot]);
  const x = 100 * 20 + 8, z = 100 * 20 + 8;
  assert.equal(W.heightAt(x, z), 5);
  const changed = W.setPreparedPlots([{ ...plot, dig: { '502,502': 4 } }]);
  assert.deepEqual(changed, [{ ix: 100, iz: 100 }]);
  assert.equal(W.heightAt(x, z), 1);
  assert.equal(W.heightAt(x + 2, z), 3, 'halfway to the next point, half as deep');
  W.setPreparedPlots([]);
});
