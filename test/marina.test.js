// The harbours' marinas (berths to rent or buy) and the skipper's courses (data/boats.mjs, seaways.mjs)
const test = require('node:test');
const assert = require('node:assert');

const load = async () => ({
  B: await import('../public/js/data/boats.mjs'),
  S: await import('../public/js/data/seaways.mjs'),
});

test('every boat has a berth in the marina clear of the finger piers, in water deep enough for her', async () => {
  const { B } = await load();
  const sea = {};
  for (const h of B.HARBOURS) {
    for (const id of B.BOAT_IDS) {
      const s = B.berthSlot(h, id), b = B.BOATS[id];
      for (const f of B.FINGERS) assert.ok(Math.abs(s.u - f.u) >= B.FINGER.w / 2 + b.beam / 2, `${id} clear of the finger at ${f.u}`);
      // her keel at her middle and towards her stem (she comes in bow first)
      for (const dv of [0, -b.len * 0.46]) {
        const p = B.harbourPoint(h, s.u, s.v + dv);
        assert.ok(B.seaAt(p.x, p.z, sea).depth > b.draft + 0.05, `${h.id}: ${id} afloat at her berth`);
      }
    }
    // no two berths overlap
    const r = B.BOAT_IDS.map((id) => ({ id, ...B.berthSlot(h, id), b: B.BOATS[id] }));
    for (const a of r) for (const c of r) if (a.id < c.id) assert.ok(Math.abs(a.u - c.u) > (a.b.beam + c.b.beam) / 2 || Math.abs(a.v - c.v) > (a.b.len + c.b.len) / 2, `${a.id} and ${c.id} apart`);
  }
});

test('berths: cleaned, one per boat and harbour, rented ones run out', async () => {
  const { B } = await load();
  const now = 1e12;
  const got = B.cleanBerths([{ h: 'north', id: 'cog', until: now + 5 }, { h: 'north', id: 'cog', until: 0 }, { h: 'south', id: 'galleon', until: now - 1 }, { h: 'nowhere', id: 'cog' }, { h: 'east', id: 'raft' }, { h: 'east', id: 'rowboat' }], now);
  assert.deepEqual(got, [{ h: 'north', id: 'cog', until: now + 5 }, { h: 'east', id: 'rowboat', until: 0 }]);
  assert.equal(B.cleanSkipper(now - 1, now), 0);
  assert.equal(B.cleanSkipper(now + 10, now), now + 10);
});

test('the skipper finds a way by sea between harbours, ending at the berth', async () => {
  const { B, S } = await load();
  const H = (id) => B.HARBOURS.find((h) => h.id === id);
  for (const [id, a, b] of [['galleon', 'north', 'south'], ['cog', 'east', 'fae'], ['sailboat', 'west', 'warrens']]) {
    const from = B.berth(H(a), id), plan = S.planCourse(id, from.x, from.z, H(b), { leaving: H(a) });
    let r;
    while ((r = plan.step(5000)) === 'busy');
    assert.equal(r, 'done', `${id} ${a} to ${b}`);
    const end = plan.points[plan.points.length - 1], slot = B.berthSlot(H(b), id);
    assert.ok(Math.hypot(end.x - slot.x, end.z - slot.z) < 0.01);
    // every turn of the course out at sea is open water deep enough for her
    const sea = {};
    for (const p of plan.points.slice(2, -3)) assert.ok(B.seaAt(p.x, p.z, sea).depth > B.BOATS[id].draft, `${id} afloat on her course`);
  }
});
