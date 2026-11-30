// Castles, cities and walls drawn in a shape (public/js/data/building.mjs)
const test = require('node:test');
const assert = require('node:assert');
const B = require('../public/js/data/building.mjs');

// a square of levelled plots, n a side
const land = (n, from = 0) => { const out = []; for (let ix = from; ix < from + n; ix++) for (let iz = from; iz < from + n; iz++) out.push({ ix, iz, flat: 5, pieces: [] }); return out; };
const ALL = ['masonry', 'glass', 'ironwork'];

test('only a nation\'s founder raises castles, great castles, town halls and drawn walls', () => {
  const few = land(5);
  for (const type of ['castle', 'great_castle', 'town_hall']) assert.match(B.applyBuild(few, { building: { type, x: 1, z: 1, r: 0, how: 'hire' } }, 'warrior', 0, ALL).error, /nation's founder/);
  assert.match(B.applyBuild(few, { wall: { kind: 'square', style: 'palisade', a: { u: 2, v: 2 }, b: { u: 10, v: 10 } } }, 'warrior', 0, ALL).error, /nation's founder/);
  const nation = land(10);
  assert.ok(B.isRuler(nation));
  for (const type of ['castle', 'great_castle', 'town_hall', 'market_hall', 'inn', 'row_houses']) assert.ok(!B.applyBuild(nation, { building: { type, x: 2, z: 2, r: 1, how: 'hire' } }, 'warrior', 0, ALL).error, type);
});

test('an island\'s Emperor rules it with a single plot', () => {
  const { WILD_LANDS, toWorld, PLOT } = require('../public/js/data/world-layout.mjs');
  const isle = WILD_LANDS.find((w) => w.kind === 'island');
  const c = toWorld(isle.px, isle.py);
  const plot = { ix: Math.floor(c.x / PLOT), iz: Math.floor(c.z / PLOT), flat: 5, pieces: [] };
  assert.ok(B.onIslandNation(plot));
  assert.ok(B.isRuler([plot]));
  assert.ok(!B.isRuler(land(3)));
});

test('a wall drawn in a shape: every storey, turrets, one gate, priced by its size', () => {
  const nation = land(12);
  for (const kind of B.WALL_SHAPES) {
    const small = B.applyBuild(nation, { wall: { kind, style: 'castle', a: { u: 30, v: 30 }, b: { u: 36, v: 36 }, how: 'hire' } }, 'warrior', 0, ALL);
    const big = B.applyBuild(nation, { wall: { kind, style: 'castle', a: { u: 30, v: 30 }, b: { u: 50, v: 50 }, how: 'hire' } }, 'warrior', 0, ALL);
    assert.ok(!small.error && !big.error, kind);
    assert.ok(big.cost > small.cost * 2, `${kind}: bigger costs more`);
    const pieces = [...big.byPlot.values()].flat();
    assert.equal(pieces.filter((p) => p.t === 'gate').length, 1, kind);
    assert.ok(pieces.some((p) => p.t === 'wall_tower' && p.l === 3), kind);
    assert.ok(pieces.every((p) => p.u > 0), 'a hired wall goes up with scaffolding first');
  }
  const w = { kind: 'circle', style: 'fortress', a: { u: 40, v: 40 }, b: { u: 50, v: 40 } };
  const hire = B.applyBuild(nation, { wall: { ...w, how: 'hire' } }, 'warrior', 0, ALL).cost;
  assert.equal(B.applyBuild(nation, { wall: { ...w, how: 'self' } }, 'warrior', 0, ALL).cost, hire * B.READY_MARKUP);
  assert.ok(B.applyBuild(nation, { wall: { ...w, how: 'self' } }, 'builder', 0, ALL).cost < hire);
  const size = B.wallSize('square', { u: 0, v: 0 }, { u: 10, v: 5 });
  assert.deepEqual(size, { round: 120, area: 800 });
});

test('a drawn wall leaves out what is off your land or built on, and needs masonry for stone', () => {
  const nation = land(10);
  const w = { kind: 'square', style: 'fortress', a: { u: 40, v: 40 }, b: { u: 60, v: 60 }, how: 'hire' };
  const fit = B.fitWall(nation, w);
  assert.ok(fit.left > 0 && fit.add.length > 0 && fit.add.length < fit.all.length);
  assert.match(B.applyBuild(nation, { wall: w }, 'warrior', 0, []).error, /not discovered/);
  assert.ok(!B.applyBuild(nation, { wall: { ...w, style: 'palisade' } }, 'warrior', 0, []).error);
  assert.match(B.applyBuild(nation, { wall: { ...w, kind: 'blob' } }, 'warrior', 0, ALL).error, /Draw the wall/);
  assert.match(B.applyBuild(nation, { wall: { ...w, a: { u: NaN, v: 0 } } }, 'warrior', 0, ALL).error, /Draw the wall/);
  assert.match(B.applyBuild(nation, { wall: { ...w, a: { u: 0, v: 0 }, b: { u: 800, v: 800 } } }, 'warrior', 0, ALL).error, /too big/);
  assert.match(B.applyBuild(nation, { wall: { ...w, a: { u: 400, v: 400 }, b: { u: 420, v: 420 } } }, 'warrior', 0, ALL).error, /None of that wall/);
});

test('an Emperor takes empty land inside their own nation free, but pays outside it', () => {
  const L = require('../public/js/data/land.mjs');
  // a ring of land 16 plots across with an empty middle: 100+ joined plots
  const mine = new Set();
  for (let i = 0; i < 16; i++) for (const [x, z] of [[i, 0], [i, 15], [0, i], [15, i], [i, 1], [i, 14], [1, i], [14, i]]) mine.add(`${x + 3000},${z + 3000}`);
  assert.ok(mine.size >= B.COUNTRY_PLOTS);
  const middle = { ix: 3005, iz: 3005 }, outside = { ix: 3030, iz: 3005 };
  assert.equal(L.purchaseCost([middle], 'Ada', mine).total, 0);
  assert.equal(L.purchaseCost([middle], 'Ada', mine).home, 1);
  assert.equal(L.purchaseCost([outside], 'Ada', mine).total, L.plotPrice(outside.ix, outside.iz));
  // someone with a little land pays for everything
  assert.equal(L.purchaseCost([middle], 'Bo', new Set(['3004,3005', '3006,3005', '3005,3004', '3005,3006'])).total, L.plotPrice(middle.ix, middle.iz));
});
