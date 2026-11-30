// The Emperors' Castle's plan (data/castleplan.mjs): where you can stand, which room you are in
import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../public/js/data/castleplan.mjs';

const near = (a, b, eps = 0.05) => Math.abs(a - b) < eps;

test('the grand stairs climb from the hall floor to the landing, and the side flights to the gallery', () => {
  assert.ok(near(P.standAt(0, 8, 0), 0));
  const mid = P.standAt(0, (P.STAIR.z0 + P.STAIR.z1) / 2, 2);
  assert.ok(mid > 1.5 && mid < 3.5, `half way up: ${mid}`);
  assert.ok(near(P.standAt(0, 32, 5), P.LAND_Y));
  assert.ok(near(P.standAt(17.5, 32, 9), P.UP_Y, 0.6));
  // each step is low enough to walk up
  let last = P.standAt(0, P.STAIR.z0 - 0.2, 0);
  for (let z = P.STAIR.z0; z <= P.STAIR.z1 + 0.3; z += 0.1) { const h = P.standAt(0, z, last + 0.5); assert.ok(h - last <= 0.3, `step at z=${z.toFixed(1)}: ${last} -> ${h}`); last = h; }
  assert.ok(near(last, P.LAND_Y));
});

test('under the gallery you stand on the hall floor; on it, on the gallery', () => {
  const g = P.GALLERY[0], x = (g.x0 + g.x1) / 2, z = (g.z0 + g.z1) / 2;
  assert.ok(near(P.standAt(x, z, 0.5), 0));
  assert.ok(near(P.standAt(x, z, P.UP_Y + 0.2), P.UP_Y));
  assert.ok(P.roofAt(x, z, 0) <= P.UP_Y - P.SLAB + 0.01, 'the gallery is the roof over your head below');
});

test('every room has a door on its hallway, and no two rooms on a floor overlap', () => {
  assert.equal(P.ROOMS.length, 22);
  for (const a of P.ROOMS) {
    assert.ok(P.walkable(a.door.x, a.door.z, a.y), `${a.id}: its doorway can be walked through`);
    assert.equal(P.zoneAt((a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2, a.y), a.id);
    for (const b of P.ROOMS) {
      if (a === b || a.floor !== b.floor) continue;
      assert.ok(a.x1 <= b.x0 + 1e-6 || b.x1 <= a.x0 + 1e-6 || a.z1 <= b.z0 + 1e-6 || b.z1 <= a.z0 + 1e-6, `${a.id} and ${b.id} overlap`);
    }
  }
  assert.equal(P.roomOf('council').name, 'Council Chamber');
});

test('the zones: ward, hall, court, throne, and the Crown Room on the third floor', () => {
  assert.equal(P.zoneAt(0, -20, 0), 'ward');
  assert.equal(P.zoneAt(0, 5, 0), 'hall');
  assert.equal(P.zoneAt(0, 45, 0), 'court');
  assert.equal(P.zoneAt(0, 70, 0), 'throne');
  assert.equal(P.zoneAt(98, 17, P.TOP_Y), 'crown');
  assert.ok(near(P.standAt(98, 17, P.TOP_Y + 0.5), P.TOP_Y));
  assert.equal(P.zoneAt(P.TRAIN_RING.x, P.TRAIN_RING.z, 0), 'training');
});

test('walls keep you in: outside the plan nothing is walkable, and keepIn brings you back', () => {
  assert.ok(!P.walkable(0, -60, 0));
  assert.ok(!P.walkable(200, 17, 0));
  assert.ok(!P.walkable(40, 45, 0), 'beside the court, behind its wall');
  const p = P.keepIn({ x: 0, y: 0, z: -80 });
  assert.ok(P.walkable(p.x, p.z, p.y));
});

test('the Training Hall takes any level from 1 to the top', () => {
  assert.equal(P.trainLevel('25'), 25);
  assert.equal(P.trainLevel(0), 1);
  assert.equal(P.trainLevel(99999), P.TRAIN_MAX_LEVEL);
  assert.equal(P.trainLevel('abc'), 1);
  assert.ok(P.TRAIN_KINDS.length >= 3);
});
