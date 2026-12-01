// The live world (server/live/): who sees whom, move checks, passing on attacks, and the real
// connection end to end. Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const WebSocket = require('ws');
const { createHub } = require('../server/live/hub');
const { startLive } = require('../server/live/socket');
const N = require('../public/js/data/livenet.mjs');

const BODY = { race: 'goblin', form: 'monster', stage: 0, look: {}, gear: {} };

// a hub with a clock we move by hand, and players whose messages are kept in a list
function world(opts = {}) {
  let t = 1_000_000;
  const flags = [];
  const hub = createHub({ now: () => t, onFlag: (p, why) => flags.push(why), ...opts });
  const add = (id, at = { x: 0, z: 0 }) => {
    const got = [];
    const p = hub.join({ id, username: `p${id}` }, { send: (s) => got.push(JSON.parse(s)), buffered: () => 0 });
    hub.setBody(p, BODY);
    hub.move(p, { x: at.x, y: 0, z: at.z, h: 0, s: 0, p: '', pl: at.pl || 'out' });
    return { p, got, last: (k) => got.filter((m) => m.t === k).pop() };
  };
  const ticks = (n = N.VIEW_EVERY) => { for (let i = 0; i < n; i++) { t += 1000 / N.TICK_HZ; hub.tick(); } };
  return { hub, add, ticks, flags, wait: (ms) => { t += ms; } };
}

test('players near each other see each other; far ones and other places do not', () => {
  const w = world();
  const a = w.add(1), b = w.add(2, { x: 50, z: 0 }), far = w.add(3, { x: 400, z: 0 }), cave = w.add(4, { x: 10, z: 0, pl: 'cave:deep' });
  w.ticks();
  const seenByA = a.got.filter((m) => m.t === 'in').flatMap((m) => m.p.map((p) => p.id));
  assert.deepEqual(seenByA, [2]);
  assert.ok(b.got.some((m) => m.t === 'in' && m.p.some((p) => p.id === 1)));
  assert.ok(!far.got.some((m) => m.t === 'in'));
  assert.ok(!cave.got.some((m) => m.t === 'in'));
});

test('moves are sent each tick, only when something changed', () => {
  const w = world();
  const a = w.add(1), b = w.add(2, { x: 20, z: 0 });
  w.ticks();
  const before = a.got.filter((m) => m.t === 's').length;
  w.ticks(3);
  assert.equal(a.got.filter((m) => m.t === 's').length, before, 'nothing moved: nothing sent');
  w.wait(100);
  w.hub.move(b.p, { x: 21, y: 0, z: 0, h: 1, s: 3, p: '', pl: 'out' });
  w.ticks(1);
  const s = a.last('s');
  assert.equal(s.m.length, 1);
  assert.equal(s.m[0][0], 2);
  assert.equal(s.m[0][1], 21);
});

test('walking out of range sends "out"; walking back in sends "in" again', () => {
  const w = world();
  const a = w.add(1), b = w.add(2, { x: 100, z: 0 });
  w.ticks();
  for (let x = 100; x <= 300; x += 10) { w.wait(1000); w.hub.move(b.p, { x, y: 0, z: 0, h: 0, s: 10, p: '', pl: 'out' }); }
  w.ticks();
  assert.ok(a.got.some((m) => m.t === 'out' && m.ids.includes(2)));
  for (let x = 300; x >= 100; x -= 10) { w.wait(1000); w.hub.move(b.p, { x, y: 0, z: 0, h: 0, s: 10, p: '', pl: 'out' }); }
  w.ticks();
  assert.equal(a.got.filter((m) => m.t === 'in').length, 2);
});

test('an impossible jump is refused, the player is put back, and repeats are flagged', () => {
  const w = world();
  const a = w.add(1);
  w.wait(100);
  assert.equal(w.hub.move(a.p, { x: 5000, y: 0, z: 0, h: 0, s: 8, p: '', pl: 'out' }), false);
  assert.deepEqual(a.last('fix'), { t: 'fix', x: 0, y: 0, z: 0, pl: 'out' });
  assert.equal(a.p.x, 0);
  for (let i = 0; i < N.STRIKES_TO_FLAG; i++) { w.wait(100); w.hub.move(a.p, { x: 5000, y: 0, z: 0, h: 0, s: 8, p: '', pl: 'out' }); }
  assert.equal(w.flags.length, 1);
});

test('running, galloping and flying at their real speeds are never refused', () => {
  const w = world();
  const a = w.add(1);
  for (const [pose, speed] of [['', 8 * 1.5], ['ride', 17 * 1.5], ['fly', 50 * 1.5]]) {
    for (let i = 0; i < 100; i++) {
      w.wait(50);
      assert.ok(w.hub.move(a.p, { x: a.p.x + speed * 0.05, y: 0, z: 0, h: 0, s: speed, p: pose, pl: 'out' }), `${pose || 'foot'} step ${i}`);
    }
  }
  // moves that arrive bunched up after a hiccup (a second of travel at once) are fine too
  w.wait(1000);
  assert.ok(w.hub.move(a.p, { x: a.p.x + 12, y: 0, z: 0, h: 0, s: 12, p: '', pl: 'out' }));
});

test('a jump to a portal or a town is allowed; admins with powers are not checked', () => {
  const w = world({ anchors: (x, z) => Math.hypot(x - 9000, z) < 30 });
  const a = w.add(1);
  w.wait(100);
  assert.ok(w.hub.move(a.p, { x: 9005, y: 0, z: 0, h: 0, s: 0, p: '', pl: 'out' }));
  const got = [];
  const admin = w.hub.join({ id: 9, username: 'boss' }, { send: (s) => got.push(s), buffered: () => 0 }, { staff: true });
  w.hub.move(admin, { x: 0, y: 0, z: 0, h: 0, s: 0, p: '', pl: 'out' });
  w.wait(50);
  assert.ok(w.hub.move(admin, { x: 70000, y: 0, z: 0, h: 0, s: 0, p: '', pl: 'out' }));
});

test('an admin moving a player: the server puts them there, old steps are let go quietly, play goes on from there', () => {
  const w = world();
  const a = w.add(1), b = w.add(2, { x: 8000, z: 300 });
  w.hub.relocate(1, 8001, 300);
  assert.equal(a.p.x, 8001);
  w.ticks();
  assert.ok(b.got.some((m) => m.t === 'in' && m.p.some((p) => p.id === 1)), 'seen at once where they were moved');
  w.wait(100);
  assert.equal(w.hub.move(a.p, { x: 1, y: 0, z: 0, h: 0, s: 0, p: '', pl: 'out' }), false, 'a step from the old spot');
  assert.equal(a.last('fix'), undefined, 'not put back, no strike');
  assert.equal(a.p.strikes.length, 0);
  w.wait(100);
  assert.ok(w.hub.move(a.p, { x: 8002, y: 0, z: 300, h: 0, s: 2, p: '', pl: 'out' }), 'their game follows');
  // in a cave when moved: coming out at the new spot is fine
  const c = w.add(3);
  w.wait(100);
  w.hub.move(c.p, { x: 3, y: -40, z: 3, h: 0, s: 0, p: '', pl: 'cave:deep' });
  w.hub.relocate(3, -6000, 900);
  w.wait(100);
  assert.ok(w.hub.move(c.p, { x: -6000, y: 0, z: 900, h: 0, s: 0, p: '', pl: 'out' }));
  // not connected: the spot they left is forgotten, so coming back in starts where they were moved to
  w.hub.leave(3);
  w.hub.relocate(3, 100, 100);
  const again = w.add(3, { x: 100, z: 100 });
  assert.equal(again.p.x, 100);
});

test('coming out of a cave far from where you went in is refused unless time allows it', () => {
  const w = world();
  const a = w.add(1);
  w.wait(100);
  w.hub.move(a.p, { x: 3, y: -40, z: 3, h: 0, s: 0, p: '', pl: 'cave:deep' });
  w.wait(1000);
  assert.equal(w.hub.move(a.p, { x: 20000, y: 0, z: 0, h: 0, s: 0, p: '', pl: 'out' }), false);
  w.wait(10 * 60 * 1000);
  assert.ok(w.hub.move(a.p, { x: 15000, y: 0, z: 0, h: 0, s: 0, p: '', pl: 'out' }));
});

test('attacks go to those who see you; a blow on a monster only to its owner; floods are dropped', () => {
  const w = world();
  const a = w.add(1), b = w.add(2, { x: 10, z: 0 }), c = w.add(3, { x: 20, z: 0 });
  w.ticks();
  w.hub.act(a.p, { k: 'swing', d: 0.4, i: 99 });
  assert.equal(b.last('a').a.i, 1, 'the sender is set by the server, not the message');
  assert.ok(c.last('a'));
  w.hub.act(a.p, { k: 'mobhit', o: 2, n: 'm7', d: 40 });
  assert.equal(b.last('a').a.k, 'mobhit');
  assert.equal(c.last('a').a.k, 'swing');
  assert.equal(w.hub.act(a.p, { k: 'hack' }), false);
  w.wait(1000);
  let passed = 0;
  for (let i = 0; i < 50; i++) if (w.hub.act(a.p, { k: 'spell', el: 'fire' })) passed++;
  assert.equal(passed, N.ACT_RATE.other);
});

test('a new look reaches those who see you; signing in twice closes the first connection', () => {
  const w = world();
  const a = w.add(1), b = w.add(2, { x: 10, z: 0 });
  w.ticks();
  w.hub.setBody(b.p, { ...BODY, stage: 2 });
  assert.equal(a.last('in').p[0].body.stage, 2);
  let closed = false;
  const first = [];
  const p = w.hub.join({ id: 5, username: 'twice' }, { send: (s) => first.push(JSON.parse(s)), close: () => { closed = true; }, buffered: () => 0 });
  w.hub.join({ id: 5, username: 'twice' }, { send: () => {}, buffered: () => 0 });
  assert.ok(closed);
  assert.equal(first.pop().t, 'bye');
  assert.notEqual(w.hub.get(5), p);
});

test('end to end: two games over real connections see each other move', async () => {
  const server = http.createServer();
  const tokens = { aaa: { id: 1, username: 'Ann' }, bbb: { id: 2, username: 'Bo' } };
  const live = startLive({ server, signIn: async (t) => (tokens[t] ? { account: tokens[t] } : { error: 'Not signed in.' }) });
  await new Promise((r) => server.listen(0, r));
  const url = `ws://127.0.0.1:${server.address().port}${N.PATH}`;
  const open = (token) => new Promise((resolve) => {
    const ws = new WebSocket(url);
    const got = [];
    ws.on('message', (d) => got.push(JSON.parse(d)));
    ws.on('open', () => ws.send(JSON.stringify({ t: 'hi', token })));
    const wait = (k, ms = 2000) => new Promise((res, rej) => {
      const end = Date.now() + ms;
      (function look() { const m = got.find((g) => g.t === k); if (m) return res(m); if (Date.now() > end) return rej(new Error(`no ${k}`)); setTimeout(look, 10); })();
    });
    resolve({ ws, got, wait, send: (m) => ws.send(JSON.stringify(m)) });
  });
  try {
    const bad = await open('nope');
    assert.equal((await bad.wait('bye')).why, 'Not signed in.');
    const a = await open('aaa'), b = await open('bbb');
    await a.wait('hi'); await b.wait('hi');
    for (const [g, x] of [[a, 0], [b, 5]]) { g.send({ t: 'b', body: BODY }); g.send({ t: 'm', x, y: 0, z: 0, h: 0, s: 0, p: '', pl: 'out' }); }
    const seen = await a.wait('in');
    assert.equal(seen.p[0].name, 'Bo');
    await new Promise((r) => setTimeout(r, 60));
    b.send({ t: 'm', x: 6, y: 0, z: 0, h: 0.5, s: 3, p: '', pl: 'out' });
    const end = Date.now() + 2000;
    while (!a.got.some((m) => m.t === 's' && m.m.some((r) => r[0] === 2 && r[1] === 6))) {
      if (Date.now() > end) throw new Error('move never arrived');
      await new Promise((r) => setTimeout(r, 10));
    }
    a.send({ t: 'ping', c: 42 });
    assert.equal((await a.wait('pong')).c, 42);
    a.ws.close(); b.ws.close();
  } finally {
    live.stop();
    await new Promise((r) => server.close(r));
  }
});

// Far lands: a player in Mirehaven (196 km east, 152 km south) is seen where they stand, not pulled
// back to 100 km from the spawn out in the open sea
test('spots in the far lands are kept as they are', () => {
  const P = require('../public/js/data/presence.mjs');
  const s = P.cleanSpot({ x: 195997, y: 12.5, z: 151970, place: 'out' });
  assert.equal(s.x, 195997); assert.equal(s.z, 151970);
  const w = P.cleanSpot({ x: -319000, z: -207000 });
  assert.equal(w.x, -319000); assert.equal(w.z, -207000);
  const m = N.cleanMove({ x: 195997, y: 3, z: 151970, h: 0, s: 0, pl: 'out', pt: { k: 'm:riding_horse', x: 196000, y: 3, z: 151972, h: 0 } });
  assert.equal(m.x, 195997); assert.equal(m.pet.x, 196000);
  assert.deepEqual(P.cleanTorches([[195990, 151960]]), [[195990, 151960]]);
});
