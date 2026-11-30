// The weather (public/js/data/weather.mjs): the same for everyone, each land with its own, the
// weather an admin calls (data/weathercall.mjs, server/live/hub.js). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHub } = require('../server/live/hub');
const W = require('../public/js/data/weather.mjs');
const WL = require('../public/js/data/world-layout.mjs');

const T0 = Date.UTC(2026, 0, 1);
const HOUR = 3600000;

test('the weather is the same for everyone: it depends only on the place and the time', () => {
  W.setOrders([]);
  for (let i = 0; i < 40; i++) {
    const x = i * 977, z = i * 1311, ms = T0 + i * 17 * 60000;
    assert.deepEqual(W.weatherAt(x, z, ms), W.weatherAt(x, z, ms));
    assert.deepEqual(W.strikesIn(x, z, ms, ms + 60000), W.strikesIn(x, z, ms, ms + 60000));
    assert.deepEqual(W.twistersNear(x, z, ms), W.twistersNear(x, z, ms));
  }
});

test('every amount stays between 0 and 1, and the effects stay inside their limits', () => {
  for (let i = 0; i < 400; i++) {
    const w = W.weatherAt((i % 20) * 4100, Math.floor(i / 20) * 4100, T0 + i * 23 * 60000);
    for (const k of ['rain', 'snow', 'dust', 'severe', 'thunder', 'fog', 'overcast', 'wind', 'heat', 'cold']) assert.ok(w[k] >= 0 && w[k] <= 1, `${k} = ${w[k]}`);
    assert.ok(W.KINDS[w.kind], w.kind);
    assert.ok(W.paceIn(w) >= 0.6 && W.paceIn(w) <= 1);
    assert.ok(W.sightIn(w) >= 0.35 && W.sightIn(w) <= 1);
  }
});

test('each land has its own weather: sand only in the dry lands, snow in the cold ones', () => {
  const seen = {};
  for (const biome of Object.keys(W.CLIMATES)) {
    const kinds = seen[biome] = {};
    for (let i = 0; i < 1500; i++) { const k = W.weatherFor(biome, 30, i * 53, i * 31, T0 + i * HOUR / 3).kind; kinds[k] = (kinds[k] || 0) + 1; }
    assert.ok((kinds.clear || 0) + (kinds.cloudy || 0) > 300, `${biome} is fair a good part of the time`);
  }
  for (const [biome, kinds] of Object.entries(seen)) {
    const c = W.CLIMATES[biome];
    if (!c.dust) assert.ok(!kinds.sand && !kinds.ash, `${biome} has no sandstorms`);
    if (!c.cold) assert.ok(!kinds.blizzard, `${biome} has no blizzards`);
  }
  // high up, the rain falls as snow in any land
  let snow = 0, rain = 0;
  for (let i = 0; i < 1500; i++) { const w = W.weatherFor('plains', W.SNOW_LINE + 200, 0, 0, T0 + i * HOUR / 3); snow += w.snow > 0.2; rain += w.rain > 0.2; }
  assert.ok(snow > 0 && rain === 0);
});

test('called weather rules inside its ring, for as long as it lasts', () => {
  const at = WL.toWorld(690, 420);
  for (const k of W.ORDER_KINDS.filter((k) => k !== 'tornado')) {
    W.setOrders([W.makeOrder(k, at.x, at.z, 5, T0)]);
    assert.equal(W.weatherAt(at.x, at.z, T0 + 2 * 60000).kind, k);
  }
  W.setOrders([W.makeOrder('storm', at.x, at.z, 5, T0)]);
  const natural = (ms, x = at.x) => { const o = W.getOrders(); W.setOrders([]); const w = W.weatherAt(x, at.z, ms).kind; W.setOrders(o); return w; };
  assert.equal(W.weatherAt(at.x, at.z, T0 + 6 * 60000).kind, natural(T0 + 6 * 60000), 'over when its minutes are up');
  assert.equal(W.weatherAt(at.x + 6000, at.z, T0 + 60000).kind, natural(T0 + 60000, at.x + 6000), 'not outside the ring');
  // a called tornado sets off from the middle
  W.setOrders([W.makeOrder('tornado', at.x + 300, at.z, 5, T0)]);
  const tw = W.twistersNear(at.x + 300, at.z, T0 + 20000);
  assert.ok(tw.length >= 1 && Math.hypot(tw[0].x - at.x - 300, tw[0].z - at.z) < 400);
  // rubbish is thrown away
  W.setOrders([{ k: 'frogs', x: 0, z: 0, from: 1, until: 2 }, { k: 'rain', x: NaN, z: 0, from: 1, until: 2 }, null]);
  assert.equal(W.getOrders().length, 0);
  assert.equal(W.makeOrder('rain', 0, 0, 999, T0).until, T0 + 30 * 60000, 'half an hour at most');
  W.setOrders([]);
});

test('only an admin with the power can call the weather, and everyone is told', () => {
  let t = T0;
  const hub = createHub({ now: () => t });
  const add = (id, opts) => { const got = []; const p = hub.join({ id, username: `p${id}` }, { send: (s) => got.push(JSON.parse(s)), buffered: () => 0 }, opts); return { p, got }; };
  const admin = add(1, { weather: true }), player = add(2);
  assert.equal(hub.callWeather(player.p, { k: 'storm', x: 0, z: 0 }), false);
  assert.equal(hub.callWeather(admin.p, { k: 'frogs', x: 0, z: 0 }), false);
  assert.equal(player.got.filter((m) => m.t === 'w').length, 0);
  assert.equal(hub.callWeather(admin.p, { k: 'storm', x: 100, z: 200, mins: 5 }), true);
  const told = player.got.filter((m) => m.t === 'w').pop();
  assert.equal(told.l.length, 1);
  assert.equal(told.l[0].k, 'storm');
  assert.equal(told.l[0].until, t + 5 * 60000);
  // someone who comes in later is told too; once it is over, nobody is
  assert.equal(add(3).got.filter((m) => m.t === 'w').length, 1);
  t += 6 * 60000;
  assert.equal(add(4).got.filter((m) => m.t === 'w').length, 0);
  // 'natural' ends every order
  hub.callWeather(admin.p, { k: 'rain', x: 0, z: 0 });
  assert.equal(hub.callWeather(admin.p, { k: 'natural' }), true);
  assert.deepEqual(player.got.filter((m) => m.t === 'w').pop().l, []);
});

test('it is fair most of the time: rain is rare and the showers are short', () => {
  for (const biome of ['forest', 'plains', 'hills', 'lakeland', 'sea']) {
    let wet = 0, n = 0, spells = 0, run = 0;
    for (let p = 0; p < 4; p++) {
      run = 0;
      for (let m = 0; m < 24 * 60; m++) {
        const w = W.weatherFor(biome, 30, p * 41234 - 90000, p * -28711, T0 + m * 60000);
        n++;
        if (w.rain > 0.05) { wet++; run++; } else if (run) { spells++; run = 0; }
      }
    }
    assert.ok(wet / n < 0.13, `${biome} rains ${(100 * wet / n).toFixed(1)}% of the time`);
    assert.ok(!spells || wet / spells < 8, `${biome} showers last ${(wet / spells).toFixed(1)} minutes on average`);
  }
});
