// The Tower of Ascent: its floors, checkpoints and the server's checks on a climb
// (public/js/data/ascent.mjs, server/ascent.js). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const A = require('../public/js/data/ascent.mjs');

test('every floor is harder than the one below, without end', () => {
  for (let n = 1; n < 2000; n++) assert.ok(A.floorLevel(n + 1) > A.floorLevel(n));
  assert.equal(A.floorLevel(1), 1);
  assert.equal(A.floorLevel(334), 1000);
  const p = A.floorPlan(2500);
  assert.ok(p.foes.length > 0 && p.level > 7000);
});

test('a Floor Keeper on every 10th floor, more foes as you rise (at most 8)', () => {
  assert.equal(A.floorPlan(9).keeper, null);
  assert.ok(A.floorPlan(10).keeper);
  assert.ok(A.floorPlan(1).foes.length >= 2);
  for (let n = 1; n < 500; n++) assert.ok(A.floorPlan(n).foes.length + (A.floorPlan(n).keeper ? 1 : 0) <= 8);
});

test('checkpoints: start on Floor 1, or just above a Keeper you have beaten', () => {
  assert.deepEqual(A.startFloors(0), [1]);
  assert.deepEqual(A.startFloors(9), [1]);
  assert.deepEqual(A.startFloors(10), [1, 11]);
  assert.deepEqual(A.startFloors(37), [1, 11, 21, 31]);
  assert.ok(A.canStartAt(21, 25));
  assert.ok(!A.canStartAt(31, 25));
  assert.ok(!A.canStartAt(5, 25));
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
      if (sql.startsWith('INSERT')) { const [id, name, f, at] = a; rows.set(id, { ...(rows.get(id) || { best: 0, best_at: 0 }), name, run_floor: f, run_at: at }); return {}; }
      if (sql.includes('run_floor = NULL')) { rows.get(a[0]).run_floor = null; return {}; }
      const id = a[a.length - 1], r = rows.get(id);
      r.run_floor = a[0]; r.run_at = a[1];
      if (a.length > 3) { r.best = a[2]; r.best_at = a[3]; }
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
  assert.ok((await S.act(me, { do: 'start', from: 11 }, t)).error, 'no checkpoint yet');
  assert.ok((await S.act(me, { do: 'start', from: 1 }, t)).ok);
  assert.ok((await S.act(me, { do: 'clear', floor: 1 }, t + 100)).error, 'too fast');
  assert.ok((await S.act(me, { do: 'clear', floor: 2 }, t += A.MIN_FLOOR_MS)).error, 'skipped a floor');
  for (let f = 1; f <= 10; f++) assert.ok((await S.act(me, { do: 'clear', floor: f }, t += A.MIN_FLOOR_MS)).ok);
  assert.ok((await S.act(me, { do: 'end' }, t)).ok);
  assert.ok((await S.act(me, { do: 'clear', floor: 11 }, t += A.MIN_FLOOR_MS)).error, 'not climbing');
  assert.ok((await S.act(me, { do: 'start', from: 11 }, t)).ok, 'the checkpoint at 10');
  await S.act({ id: 2 }, { do: 'start', from: 1 }, t);
  await S.act({ id: 2 }, { do: 'clear', floor: 1 }, t += A.MIN_FLOOR_MS);
  const b = await S.board(me);
  assert.deepEqual(b.me, { best: 10, rank: 1 });
  assert.deepEqual(b.top.map((r) => r.best), [10, 1]);
});
