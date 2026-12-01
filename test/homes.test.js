// The insides of city houses (data/homes.mjs): every piece stands in its own room, nothing blocks a
// doorway, the stairs can be climbed, and the house is sized to the race who lives in it
import test from 'node:test';
import assert from 'node:assert/strict';
import { homePlan, homeStandAt, homeRoofAt, homeRoomAt, footprint, PIECES, BEDS, homeScale, HOME_GRADES } from '../public/js/data/homes.mjs';

const SCALES = [homeScale('fairy', 'monster'), homeScale('hobbit'), 1, homeScale('dwarf'), homeScale('giant')];
const SEEDS = ['a', 'b', 'c', 'd', 'e', 'f'];
const each = (fn) => { for (const grade of HOME_GRADES) for (const scale of SCALES) for (const seed of SEEDS) for (const role of ['owner', 'child']) fn(homePlan({ grade, scale, seed, role }), `${grade} x${scale.toFixed(2)} ${seed} ${role}`); };
const solid = (q) => PIECES[q.kind][3];
const EPS = 0.021;

test('every piece stands inside its own room and inside the house', () => {
  each((p, tag) => {
    for (const L of p.levels) for (const q of L.items) {
      assert.ok(PIECES[q.kind], `${tag}: unknown piece ${q.kind}`);
      const r = L.rooms.find((m) => m.id === q.room);
      assert.ok(r, `${tag}: ${q.kind} has no room ${q.room}`);
      const [x0, x1, z0, z1] = footprint(q);
      assert.ok(x0 >= r.x0 - EPS && x1 <= r.x1 + EPS && z0 >= r.z0 - EPS && z1 <= r.z1 + EPS, `${tag}: ${q.kind} at ${q.x.toFixed(2)},${q.z.toFixed(2)} sticks out of the ${r.name}`);
    }
  });
});

test('no two solid pieces on a floor stand in each other', () => {
  each((p, tag) => {
    for (const L of p.levels) {
      const list = L.items.filter(solid).map((q) => [q, footprint(q)]);
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const [a, A] = list[i], [b, B] = list[j];
        const ox = Math.min(A[1], B[1]) - Math.max(A[0], B[0]), oz = Math.min(A[3], B[3]) - Math.max(A[2], B[2]);
        assert.ok(ox <= EPS || oz <= EPS, `${tag}: ${a.kind} and ${b.kind} overlap`);
      }
    }
  });
});

test('every doorway and the front door have a clear step either side', () => {
  each((p, tag) => {
    const clear = (L, x0, x1, z0, z1, what) => {
      for (const q of L.items.filter(solid)) {
        const [a0, a1, b0, b1] = footprint(q);
        assert.ok(Math.min(a1, x1) - Math.max(a0, x0) <= EPS || Math.min(b1, z1) - Math.max(b0, z0) <= EPS, `${tag}: ${q.kind} blocks ${what}`);
      }
    };
    const s = p.scale;
    clear(p.levels[0], p.door.x - p.door.w / 2, p.door.x + p.door.w / 2, 0, 1.1 * s, 'the front door');
    p.levels.forEach((L) => {
      for (const w of L.walls) for (const [g0, g1] of w.gaps) {
        if (w.x0 === w.x1) clear(L, w.x0 - 0.9 * s, w.x0 + 0.9 * s, w.z0 + g0, w.z0 + g1, `a doorway at x ${w.x0.toFixed(1)}`);
        else clear(L, w.x0 + g0, w.x0 + g1, w.z0 - 0.9 * s, w.z0 + 0.9 * s, `a doorway at z ${w.z0.toFixed(1)}`);
      }
    });
  });
});

test('every home has your bed; in a family house a grown child sleeps in the second bedroom', () => {
  each((p, tag) => assert.ok(p.bed && BEDS.has(p.bed.kind), `${tag}: no bed`));
  assert.equal(homePlan({ grade: 'common', role: 'child', seed: 'x' }).bed.kind, 'bed_single');
  assert.equal(homePlan({ grade: 'common', role: 'owner', seed: 'x' }).bed.kind, 'bed_double');
  assert.equal(homePlan({ grade: 'dump', role: 'child', seed: 'x' }).bed.kind, 'pallet');
});

test('the stairs climb in even, low steps from one floor to the next', () => {
  for (const grade of ['common', 'noble']) for (const scale of SCALES) for (const seed of SEEDS) {
    const p = homePlan({ grade, scale, seed });
    const st = p.stairs[0], x = (st.x0 + st.x1) / 2;
    const dir = st.y1 > st.y0 ? 1 : -1, from = dir > 0 ? st.z0 - 0.3 * scale : st.z1 + 0.3 * scale, to = dir > 0 ? st.z1 + 0.4 * scale : st.z0 - 0.4 * scale;
    let last = homeStandAt(p, x, from, 0);
    assert.equal(last, 0);
    for (let z = from; dir > 0 ? z <= to : z >= to; z += dir * 0.05 * scale) {
      const h = homeStandAt(p, x, z, last + 0.1);
      assert.ok(h - last <= 0.36 * scale, `${grade} x${scale}: step at ${z.toFixed(2)} ${last.toFixed(2)} -> ${h.toFixed(2)}`);
      last = h;
    }
    assert.ok(Math.abs(last - p.up) < 1e-6, `${grade} x${scale}: ends upstairs (${last} vs ${p.up})`);
  }
});

test('under an upper floor you stand on the ground; up there, on the upper floor and under the right ceiling', () => {
  const p = homePlan({ grade: 'noble', seed: 'q' });
  const x = p.flip * -6, z = 4; // a wing room
  assert.equal(homeStandAt(p, x, z, 0), 0);
  assert.equal(homeStandAt(p, x, z, p.up + 0.2), p.up);
  assert.ok(homeRoofAt(p, x, z, 0) < p.up, 'the floor above is the ceiling below');
  assert.ok(homeRoofAt(p, x, z, p.up) > p.up + 2.5);
  // the great hall is open two floors high
  assert.ok(homeRoofAt(p, 0, 2, 0) > p.up * 1.8);
  assert.equal(homeRoomAt(p, x, z, p.up).id, 'bed1');
  assert.equal(homeRoomAt(p, x, z, 0).id, 'sitting');
});

test('a giant\'s house is built for a giant and a hobbit\'s for a hobbit', () => {
  const g = homePlan({ grade: 'common', scale: homeScale('giant'), seed: 'z' }), h = homePlan({ grade: 'common', scale: homeScale('hobbit'), seed: 'z' });
  assert.ok(g.door.h > 4.5 && g.door.h > h.door.h * 2.5, `doors ${g.door.h} / ${h.door.h}`);
  assert.ok(g.levels[0].ceil > 6 && h.levels[0].ceil < 2.2);
  assert.ok(g.W > h.W * 2.5);
});

test('nothing stands in a wall between rooms', () => {
  each((p, tag) => {
    const t = 0.16 * p.scale / 2 - 1e-6;
    for (const L of p.levels) for (const q of L.items) for (const w of L.walls) {
      const [x0, x1, z0, z1] = footprint(q);
      const hit = w.x0 === w.x1 ? z1 > w.z0 && z0 < w.z1 && x1 > w.x0 - t && x0 < w.x0 + t : x1 > w.x0 && x0 < w.x1 && z1 > w.z0 - t && z0 < w.z0 + t;
      assert.ok(!hit, `${tag}: ${q.kind} stands in a wall`);
    }
  });
});
