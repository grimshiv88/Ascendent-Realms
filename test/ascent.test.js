// The Tower of Ascent: its floors, mazes, checkpoints and the server's checks on a climb
// (public/js/data/ascent.mjs, server/ascent.js). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const A = require('../public/js/data/ascent.mjs');

test('every floor is harder than the one below, without end', () => {
  for (let n = 1; n < 2000; n++) assert.ok(A.floorLevel(n + 1) > A.floorLevel(n));
  assert.equal(A.floorLevel(1), 1);
  assert.equal(A.floorLevel(334), 1000);
  assert.ok(A.floorLevel(2500) > 7000);
});

test('checkpoints: Floor 1, or the floor just above a Floor Boss you have beaten', () => {
  assert.deepEqual(A.startFloors(0), [1]);
  assert.deepEqual(A.startFloors(4), [1]);
  assert.deepEqual(A.startFloors(5), [1, 6]);
  assert.equal(A.startFloors(78).pop(), 76); // (stopped on Floor 78: next time, Floor 76)
  assert.ok(A.canStartAt(76, 78));
  assert.ok(!A.canStartAt(81, 78));
  assert.ok(!A.canStartAt(77, 78));
  assert.ok(!A.canStartAt(6, 4));
});

test('the floors change their look every 5 floors, each design its own lands', async () => {
  const F = await import('../public/js/data/floorlands.mjs');
  const designs = new Set();
  for (let n = 1; n <= 40; n += 5) { const w = A.floorWorld(n); designs.add(w); assert.ok(w.startsWith('tower_') && F.themeOf(n)); assert.equal(A.floorWorld(n + 4), w); }
  assert.equal(designs.size, 8);
  assert.notEqual(A.floorWorld(5), A.floorWorld(6));
  const { riftsAround } = require('../public/js/data/rifts.mjs');
  for (const g of riftsAround(Date.UTC(2026, 11, 1), 6 * 3600 * 1000)) assert.ok(!g.world.startsWith('tower_'));
  // arrow shooters and collapsing floors are among the tower's traps
  const { TRAPS } = require('../public/js/data/depths.mjs');
  for (const k of F.floorTrapKinds(50)) assert.ok(TRAPS[k], k);
  assert.ok(F.floorTrapKinds(1).length < F.floorTrapKinds(10).length, 'more kinds of trap higher up');
});

test('every floor is a whole land: kilometres across, a safe town in the middle, a boss room out in it', async () => {
  const F = await import('../public/js/data/floorlands.mjs');
  assert.ok(F.landRadius(1) >= 2000 && F.landRadius(50) === 4000 && F.landRadius(500) === 4000);
  for (const n of [1, 2, 5, 13, 40, 95, 300]) {
    const P = F.floorLand(n), room = F.roomAt(n), town = F.townAt();
    const d = Math.hypot(room.x - town.x, room.z - town.z);
    assert.ok(d > P.R * 0.5 && d < P.R * 0.85, `Floor ${n}: the boss room is out in the land`);
    const s = F.floorSample(n, room.x, room.z);
    assert.ok(s.h > 0.5, `Floor ${n}: the boss room stands on dry land`);
    assert.ok(F.onFloorLand(n, room.x, room.z) && !F.onFloorLand(n, town.x + P.R, town.z));
    const t = F.floorSample(n, town.x + 10, town.z + 10);
    assert.ok(t.town && t.h > 0 && t.forest === 0, 'the town is flat, dry and clear of trees');
    assert.ok(P.chests.length >= 8 && P.traps.length >= 6);
    for (const c of P.chests) assert.ok(Math.hypot(c.x, c.z) > F.TOWN_R + 50, 'no chests in the town');
    // the same land for everyone
    assert.deepEqual(F.floorLand(n), P);
    const b = F.floorBoss(n);
    assert.equal(b.great, A.isBossFloor(n));
    assert.ok(b.level > A.floorLevel(n) && !/slime|wisp/.test(b.kind));
  }
  // the regions have names, and stronger creatures roam further out
  const n = 3, P = F.floorLand(n);
  const near = F.packsNear(n, F.LAND_AT.x, F.LAND_AT.z, P.R * 0.35), far = F.packsNear(n, F.LAND_AT.x, F.LAND_AT.z, P.R);
  assert.ok(near.length > 0 && far.length > near.length);
  const avg = (l, f) => l.reduce((a, q) => a + f(q), 0) / l.length;
  assert.ok(avg(far, (q) => q.level) > avg(near, (q) => q.level), 'stronger further out');
  assert.ok(avg(far, (q) => F.TIERS.indexOf(q.tier)) > avg(near, (q) => F.TIERS.indexOf(q.tier)), 'more Bronze, Crimson and Elite further out');
  assert.ok(far.every((q) => q.region && q.count >= 1));
  for (const q of near) assert.ok(Math.hypot(q.x - F.LAND_AT.x, q.z - F.LAND_AT.z) > F.TOWN_R, 'no creatures in the town');
});

test('from Floor 10 up a fall costs a life; a climb is kept for hours', () => {
  assert.equal(A.FALL_COSTS_LIFE, 10);
  assert.ok(A.RUN_IDLE_MS >= 6 * 3600 * 1000);
  assert.match(A.ASCENT_RULES, /Floor 10/);
});

test('the tower door is a safe zone, and its stalls sell real things', () => {
  const { safeZoneAt } = require('../public/js/data/world-layout.mjs');
  const { MARKETS, ITEMS } = require('../public/js/data/items.mjs');
  const t = A.ascentPlace();
  assert.equal(safeZoneAt(t.x, t.z + A.TOWER_R + 5)?.id, 'ascent');
  assert.ok(A.inTower(t.x, t.z) && !A.inTower(t.x, t.z + A.TOWER_R + 6));
  for (const { id } of A.LOBBY_STALLS) { assert.ok(MARKETS[id].bot); for (const it of MARKETS[id].items) assert.ok(ITEMS[it], it); }
});

test('the tower stands clear of the Central City and its grounds are not for sale', () => {
  const { placesWithPositions, CITY_R } = require('../public/js/data/world-layout.mjs');
  const c = placesWithPositions().find((p) => p.id === 'central'), t = A.ascentPlace();
  assert.ok(Math.hypot(t.x - c.x, t.z - c.z) > CITY_R + A.GROUNDS_R);
  const L = require('../public/js/data/land.mjs');
  const { PLOT } = require('../public/js/data/world-layout.mjs');
  assert.match(L.whyNot(Math.floor(t.x / PLOT), Math.floor(t.z / PLOT)) || '', /Tower of Ascent/);
});

// the server's rules, with a small stand-in for the database
function server() {
  const rows = new Map();
  const db = {
    async get(sql, ...a) {
      if (sql.startsWith('SELECT best, best_at')) return rows.get(a[0]) || null;
      if (sql.includes('COUNT(*)')) return { n: [...rows.values()].filter((r) => r.best > a[0] || (r.best === a[1] && r.best_at < a[2])).length };
      throw new Error(sql);
    },
    async all() { return [...rows.values()].filter((r) => r.best > 0).sort((x, y) => y.best - x.best || x.best_at - y.best_at).map((r) => ({ name: r.name, best: r.best })); },
    async run(sql, ...a) {
      if (sql.startsWith('INSERT')) { const [id, name, f, at, last] = a; rows.set(id, { ...(rows.get(id) || { best: 0, best_at: 0 }), name, run_floor: f, run_at: at, last_floor: last }); return {}; }
      if (sql.includes('run_floor = NULL')) { rows.get(a[0]).run_floor = null; return {}; }
      const id = a[a.length - 1], r = rows.get(id);
      r.run_floor = a[0]; r.run_at = a[1]; r.last_floor = a[2];
      if (a.length > 4) { r.best = a[3]; r.best_at = a[4]; }
      return {};
    },
  };
  const stub = (file, exports) => { const f = path.join(__dirname, '..', 'server', file); require.cache[f] = { id: f, filename: f, loaded: true, exports }; };
  stub('db.js', db);
  stub('characters.js', { load: async (id) => ({ name: `Hero${id}` }) });
  delete require.cache[path.join(__dirname, '..', 'server', 'ascent.js')];
  return require('../server/ascent.js');
}

test('the server: floors one at a time, not too fast, and the board', async () => {
  const S = server(), me = { id: 1 };
  let t = 1e6;
  assert.ok((await S.act(me, { do: 'start', from: 6 }, t)).error, 'no checkpoint yet');
  assert.ok((await S.act(me, { do: 'start', from: 1 }, t)).ok);
  assert.ok((await S.act(me, { do: 'clear', floor: 1 }, t + 100)).error, 'too fast');
  assert.ok((await S.act(me, { do: 'clear', floor: 2 }, t += A.MIN_FLOOR_MS)).error, 'skipped a floor');
  for (let f = 1; f <= 10; f++) assert.ok((await S.act(me, { do: 'clear', floor: f }, t += A.MIN_FLOOR_MS)).ok);
  assert.ok((await S.act(me, { do: 'end' }, t)).ok);
  assert.ok((await S.act(me, { do: 'clear', floor: 11 }, t += A.MIN_FLOOR_MS)).error, 'not climbing');
  assert.ok((await S.act(me, { do: 'start', from: 11 }, t)).ok, 'the checkpoint at 10');
  assert.ok((await S.act(me, { do: 'start', from: 9 }, t)).error, 'only just above a boss');
  // fallen on Floor 13: the Teleporter goes back to it, and to no other floor in the middle of a five
  for (const f of [11, 12]) assert.ok((await S.act(me, { do: 'clear', floor: f }, t += A.MIN_FLOOR_MS)).ok);
  assert.ok((await S.act(me, { do: 'end' }, t)).ok);
  assert.ok((await S.act(me, { do: 'start', from: 12 }, t)).error, 'not the floor below');
  assert.ok((await S.act(me, { do: 'start', from: 14 }, t)).error, 'not the floor above');
  assert.ok((await S.act(me, { do: 'start', from: 13 }, t)).ok, 'the floor you were last on');
  await S.act({ id: 2 }, { do: 'start', from: 1 }, t);
  await S.act({ id: 2 }, { do: 'clear', floor: 1 }, t += A.MIN_FLOOR_MS);
  const b = await S.board(me);
  assert.deepEqual(b.me, { best: 12, rank: 1, last: 13 });
  assert.deepEqual(b.top.map((r) => r.best), [12, 1]);
});

test('the Teleporter also goes back to the floor you were last on, and no higher than one above your best', async () => {
  const A = await import('../public/js/data/ascent.mjs');
  assert.deepEqual(A.startFloors(77, 78), [1, 6, 11, 16, 21, 26, 31, 36, 41, 46, 51, 56, 61, 66, 71, 76, 78]);
  assert.deepEqual(A.startFloors(77, 76), A.startFloors(77));
  assert.equal(A.canStartAt(78, 77, 78), true);
  assert.equal(A.canStartAt(78, 77, 0), false);
  assert.equal(A.canStartAt(77, 77, 78), false);
  assert.equal(A.canStartAt(90, 77, 90), false);
  assert.equal(A.canStartAt(3, 2, 3), true);
});
