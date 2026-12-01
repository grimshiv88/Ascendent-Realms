// Travel speeds in km/h (data/mounts.mjs, boats.mjs) and the luxury ships, and the server's speed check
// for a player aboard a ship (data/livenet.mjs, server/live/hub.js)
const test = require('node:test');
const assert = require('node:assert');

const load = async () => ({
  M: await import('../public/js/data/mounts.mjs'),
  B: await import('../public/js/data/boats.mjs'),
  L: await import('../public/js/data/livenet.mjs'),
});

test('a galloping horse goes at least 25 km/h, and mounts stay under the caps the server allows', async () => {
  const { M, L } = await load();
  for (const [id, m] of Object.entries(M.MOUNTS)) {
    if (!m.beast && m.run) assert.ok(M.kmh(m.run) >= 25 || id === 'donkey' || id === 'camel', `${id} gallops ${M.kmh(m.run)} km/h`);
    assert.ok(Math.min(M.RUN_CAP, m.run * 1.6) <= L.speedFor('ride'), `${id} runs within the ride limit`);
    if (m.fly) assert.ok(Math.min(M.FLY_CAP, m.fly * 1.6) <= L.speedFor('fly'), `${id} flies within the fly limit`);
  }
  assert.strictEqual(M.kmh(10), 36);
});

test('luxury ships: engines, no hire or building, bought with Gold, and faster than every sailing ship', async () => {
  const { B } = await load();
  assert.deepStrictEqual(B.LUXURY_IDS, ['pearl', 'sapphire', 'sovereign']);
  const sail = Math.max(...B.BOAT_IDS.filter((id) => !B.BOATS[id].luxury).map((id) => B.BOATS[id].sea));
  for (const id of B.LUXURY_IDS) {
    const b = B.BOATS[id];
    assert.ok(b.engine && !b.hire && !b.build && b.price >= 100000, id);
    assert.ok(b.sea > sail, `${id} outruns the sailing ships`);
    assert.strictEqual(B.buildFee(id), 0);
    assert.ok(B.BERTH_FEES[id]?.day > 0, `${id} has a berth fee`);
    // halal aboard: nothing of a bar, casino or club, nothing religious, and no washrooms (every being is a Construct)
    for (const r of b.rooms) assert.ok(!/bar\b|casino|club|wine|washroom|toilet|prayer|qibla/i.test(r), `${id}: ${r}`);
  }
  // bigger costs more
  assert.ok(B.BOATS.pearl.price < B.BOATS.sapphire.price && B.BOATS.sapphire.price < B.BOATS.sovereign.price);
  assert.ok(B.BOATS.pearl.len < B.BOATS.sapphire.len && B.BOATS.sapphire.len < B.BOATS.sovereign.len);
});

test('the sail speed limit only holds afloat: a player claiming "sail" on land is checked as on foot', async () => {
  const { L } = await load();
  assert.ok(L.speedFor('sail') >= 560);
  assert.strictEqual(L.speedFor('nonsense'), L.speedFor('foot'));
  const { createHub } = require('../server/live/hub.js');
  let t = 0;
  const hub = createHub({ now: () => t, afloat: (x) => x < 1000 }); // (the sea is west of x = 1000)
  const p = hub.join({ id: 1, username: 'p1' }, { send: () => {}, buffered: () => 0 });
  hub.move(p, { x: 0, y: 0, z: 0, h: 0, s: 0, p: 'sail', pl: 'out' });
  // at sea, 150 m/s (540 km/h) in a Gigayacht is allowed
  for (let i = 0; i < 5; i++) { t += 1000; assert.ok(hub.move(p, { x: p.x + 150, y: 0, z: 0, h: 0, s: 150, p: 'sail', pl: 'out' }), `sea step ${i}`); }
  // on land the same claim is refused
  const q = hub.join({ id: 2, username: 'p2' }, { send: () => {}, buffered: () => 0 });
  hub.move(q, { x: 5000, y: 0, z: 0, h: 0, s: 0, p: '', pl: 'out' });
  t += 1000;
  assert.strictEqual(hub.move(q, { x: 5150, y: 0, z: 0, h: 0, s: 150, p: 'sail', pl: 'out' }), false, 'no sailing on land');
  assert.strictEqual(q.x, 5000);
});
