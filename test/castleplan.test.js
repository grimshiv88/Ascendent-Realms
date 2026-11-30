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
  assert.equal(P.zoneAt(105, 17, P.TOP_Y), 'crown');
  assert.ok(near(P.standAt(105, 17, P.TOP_Y + 0.5), P.TOP_Y));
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

test('the Long Halls join the wings round the back of the castle, on both floors', () => {
  const [east, west, cross] = P.LONG_HALLS;
  // the loop, a step at a time: out of the east hallway, up the East Long Hall, along the Cross
  // Hall behind the Throne Hall, down the West Long Hall and into the west hallway
  const xe = (east.x0 + east.x1) / 2, xw = (west.x0 + west.x1) / 2, zc = (cross.z0 + cross.z1) / 2;
  const path = [];
  for (let x = P.HALL.x1 + 2; x < xe; x += 0.5) path.push([x, 17]);
  for (let z = 17; z < zc; z += 0.5) path.push([xe, z]);
  for (let x = xe; x > xw; x -= 0.5) path.push([x, zc]);
  for (let z = zc; z > 17; z -= 0.5) path.push([xw, z]);
  for (let x = xw; x < -P.HALL.x1 - 2; x += 0.5) path.push([x, 17]);
  for (const y of [0, P.UP_Y]) for (const [x, z] of path) {
    assert.ok(P.walkable(x, z), `(${x}, ${z}) can be walked`);
    assert.ok(near(P.standAt(x, z, y + 0.2), y), `(${x}, ${z}) holds you on floor ${y}`);
  }
  assert.equal(P.zoneAt(xe, 50, 0), 'long0');
  assert.equal(P.zoneAt(0, zc, P.UP_Y), 'long1');
  assert.ok(P.seesArea('east0', 'long0') && P.seesArea('long1', 'west1'));
  assert.ok(near(P.roofAt(xe, 50, P.UP_Y), P.UP_Y + P.WING.h[1]));
  // the stairs to the third floor go up from the far side of the upper East Long Hall
  assert.ok(P.TOP_STAIR.x0 >= east.x1);
  assert.ok(P.standAt(P.TOP_STAIR.x0 + 3, 17, P.UP_Y + 0.4) > P.UP_Y);
  // the camera has the whole hallway behind you where it meets the Long Hall
  assert.ok(P.camBox(xe, 17, 0).x0 < P.HALL.x1 + 2 && P.camBox(xe, 50, 0).z1 > 80);
});
