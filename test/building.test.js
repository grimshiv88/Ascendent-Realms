// Castles, cities and walls drawn in a shape (public/js/data/building.mjs)
const test = require('node:test');
const assert = require('node:assert');
const B = require('../public/js/data/building.mjs');

// a square of levelled plots, n a side
const land = (n, from = 0) => { const out = []; for (let ix = from; ix < from + n; ix++) for (let iz = from; iz < from + n; iz++) out.push({ ix, iz, flat: 5, pieces: [] }); return out; };
const ALL = ['masonry', 'glass', 'ironwork', 'kiln'];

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
  for (const kind of B.WALL_SHAPES.filter((k) => k !== 'free')) {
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
  const size = B.wallSize({ kind: 'square', a: { u: 0, v: 0 }, b: { u: 10, v: 5 } });
  assert.deepEqual(size, { round: 120, area: 800 });
});

test('a drawn wall leaves out what is off your land or built on, and needs masonry for stone', () => {
  const nation = land(10);
  const w = { kind: 'square', style: 'fortress', a: { u: 40, v: 40 }, b: { u: 60, v: 60 }, how: 'hire' };
  const fit = B.fitWall(nation, w);
  assert.ok(fit.left > 0 && fit.add.length > 0 && fit.add.length < fit.all.length);
  // without Stone cutting you can't raise it yourself, but hired builders bring the know-how for MASTER_FEE× the price
  assert.match(B.applyBuild(nation, { wall: { ...w, how: 'self' } }, 'warrior', 0, []).error, /not discovered.*hire a builder/);
  const knows = B.applyBuild(nation, { wall: w }, 'warrior', 0, ALL), doesnt = B.applyBuild(nation, { wall: w }, 'warrior', 0, []);
  assert.ok(!doesnt.error, doesnt.error);
  assert.equal(doesnt.cost, Math.round(knows.cost * B.MASTER_FEE));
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

test('a wall drawn by hand follows its path, with a gate halfway and turrets along it, in the chosen material', () => {
  const nation = land(12);
  const path = [{ u: 30, v: 30 }, { u: 45, v: 30 }, { u: 45, v: 42 }, { u: 32, v: 44 }];
  const w = { kind: 'free', path, style: 'fortress', how: 'hire' };
  const stone = B.applyBuild(nation, { wall: w }, 'warrior', 0, ALL);
  assert.ok(!stone.error, stone.error);
  const pieces = [...stone.byPlot.values()].flat();
  assert.equal(pieces.filter((p) => p.t === 'gate').length, 1);
  assert.ok(pieces.filter((p) => p.t === 'wall_tower' && p.l === 0).length >= 3);
  const marble = B.applyBuild(nation, { wall: { ...w, m: 'marble' } }, 'warrior', 0, ALL);
  assert.ok(marble.cost > stone.cost, 'marble costs more than stone');
  assert.ok([...marble.byPlot.values()].flat().every((p) => p.m === 'marble'));
  assert.ok(B.applyBuild(nation, { wall: { ...w, m: 'brick' } }, 'warrior', 0, ALL).cost < stone.cost, 'brick costs less than stone');
  assert.match(B.applyBuild(nation, { wall: { ...w, style: 'palisade', m: 'marble' } }, 'warrior', 0, ALL).error, /can't be built of that/);
  assert.match(B.applyBuild(nation, { wall: { ...w, path: [path[0]] } }, 'warrior', 0, ALL).error, /Draw the wall/);
  assert.equal(B.wallSize(w).area, 0);
  assert.ok(B.wallSize(w).round > 150);
});

test('a ready building: pick the design, then its material, then its size; the price follows all three', () => {
  const nation = land(12);
  const cost = (s, m) => B.applyBuild(nation, { building: { type: 'house', x: 30, z: 30, r: 0, s, m, how: 'hire' } }, 'warrior', 0, ALL).cost;
  assert.ok(cost(0, 'wood') < cost(0, 'brick') && cost(0, 'brick') < cost(0, 'stone') && cost(0, 'stone') < cost(0, 'marble'));
  assert.ok(cost(0, 'wood') < cost(1, 'wood') && cost(1, 'wood') < cost(3, 'wood'));
  assert.equal(cost(0, 'wood'), B.buildingCost('house', 'warrior', 'hire', 0, 'wood'));
  // the size changes the footprint, the material what every wall, floor and roof is made of
  assert.deepEqual(B.buildingSize('house', 0, 3), [5, 6]);
  const pieces = B.placeBuilding('house', 0, 0, 0, 2, 'marble');
  assert.ok(pieces.every((p) => p.m === 'marble' && B.validPiece(p)));
  assert.ok(B.placeBuilding('house', 0, 0, 0, 0, 'wood').every((p) => !p.m));
  // stone needs masonry, brick a kiln
  // ...to build it yourself; a hired builder raises it anyway, for the master's fee
  const stone = { type: 'house', x: 30, z: 30, r: 0, s: 0, m: 'stone' };
  assert.match(B.applyBuild(nation, { building: { ...stone, how: 'self' } }, 'warrior', 0, []).error, /not discovered/);
  assert.match(B.applyBuild(nation, { building: { ...stone, how: 'self' } }, 'builder', 0, ['kiln']).error, /not discovered/);
  const hired = B.applyBuild(nation, { building: { ...stone, how: 'hire' } }, 'warrior', 0, []);
  assert.ok(!hired.error && hired.byPlot.size > 0, hired.error);
  assert.equal(hired.cost, Math.round(cost(0, 'stone') * B.MASTER_FEE));
  assert.equal(hired.cost, B.buildingCost('house', 'warrior', 'hire', 0, 'stone', []));
  assert.equal(B.buildingCost('house', 'warrior', 'hire', 0, 'wood', ['glass', 'kiln']), cost(0, 'wood'), 'no fee when nothing is missing');
  // single pieces have no hired builder: still locked
  assert.match(B.applyBuild(nation, { add: [{ t: 'stone_wall', x: 30, z: 30, l: 0, e: 'n' }] }, 'warrior', 0, []).error, /not discovered/);
  assert.ok(B.buildingNeeds('house', 0, 'brick').includes('kiln'));
  // only real sizes and materials
  assert.match(B.applyBuild(nation, { building: { type: 'house', x: 30, z: 30, r: 0, s: 9, how: 'hire' } }, 'warrior', 0, ALL).error, /size/);
  assert.match(B.applyBuild(nation, { building: { type: 'fence_run', x: 30, z: 30, r: 0, m: 'marble', how: 'hire' } }, 'warrior', 0, ALL).error, /can't be built of that/);
  // every design and size goes up whole on level land
  for (const [type, b] of Object.entries(B.BUILDINGS)) for (let s = 0; s < b.sizes.length; s++) {
    const r = B.applyBuild(nation, { building: { type, x: 30, z: 30, r: 0, s, m: b.mats.at(-1), how: 'hire' } }, 'warrior', 0, ALL);
    assert.ok(!r.error, `${type} size ${s}: ${r.error}`);
  }
});

test('barns, stables and dragon roosts are resting places for the right pets; hand-placed pieces never count', () => {
  const P = require('../public/js/data/pets.mjs');
  // the resting places on plot 0,0 once the build is done
  const rests = (r) => B.restsOn(B.restPlaces([...r.byPlot].map(([k, pieces]) => ({ ix: +k.split(',')[0], iz: +k.split(',')[1], pieces }))), 0, 0);
  const plots = land(3);
  for (const type of ['barn', 'stable', 'kennel', 'dragon_roost']) {
    for (let s = 0; s < B.BUILDINGS[type].sizes.length; s++) {
      const r = B.applyBuild(plots, { building: { type, x: 1, z: 1, r: s % 4, s, how: 'self' } }, 'warrior', 0, ALL);
      assert.ok(!r.error, `${type} ${s}: ${r.error}`);
    }
  }
  const roost = rests(B.applyBuild(plots, { building: { type: 'dragon_roost', x: 1, z: 1, r: 0, how: 'self' } }, 'warrior', 0, ALL));
  assert.strictEqual(roost.beast.name, 'Dragon Roost');
  assert.ok(!roost.steed);
  // (the medium roost is 6 x 5 cells from cell 1,1: its middle is at cell 4, 3.5)
  assert.deepStrictEqual([roost.beast.x, roost.beast.z], [4 * B.CELL, 3.5 * B.CELL]);
  const stable = rests(B.applyBuild(plots, { building: { type: 'stable', x: 1, z: 1, r: 0, how: 'self' } }, 'warrior', 0, ALL));
  const place = { x: 0, z: 0, rests: { ...roost, ...stable }, isle: null };
  assert.strictEqual(P.petPlace(place, 'tamed_fire_dragon').label, 'Dragon Roost');
  assert.strictEqual(P.petPlace(place, 'riding_horse').label, 'Stable');
  assert.strictEqual(P.petPlace({ x: 0, z: 0, rests: stable, isle: 'Driftwood Islet' }, 'tamed_peak_wyvern').label, 'Driftwood Islet');
  assert.strictEqual(P.petPlace({ x: 0, z: 0, rests: {}, isle: null }, 'riding_horse').to, 'your property');
  const house = rests(B.applyBuild(plots, { building: { type: 'house', x: 1, z: 1, r: 0, how: 'self' } }, 'warrior', 0, ALL));
  assert.deepStrictEqual(house, {});
  const faked = B.applyBuild(plots, { add: [{ t: 'foundation', x: 1, z: 1, l: 0, b: 'dragon_roost' }] }, 'warrior', 0, ALL);
  assert.deepStrictEqual(rests(faked), {});
});
