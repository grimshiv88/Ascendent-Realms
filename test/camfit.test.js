// The third-person camera beside walls (public/js/data/camfit.mjs). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../public/js/data/camfit.mjs');

// A wall: the plane z = wz (everything at z >= wz is solid), up to `top` high; a roof at `roof`.
function world({ wz = Infinity, top = 4, roof = Infinity } = {}) {
  return (o, d, len) => {
    let best = len;
    if (d.z > 1e-9 && o.z < wz) { const t = (wz - o.z) / d.z; if (t <= len && o.y + d.y * t <= top) best = Math.min(best, t); }
    if (d.y > 1e-9 && o.y < roof) { const t = (roof - o.y) / d.y; if (t <= len) best = Math.min(best, t); }
    return best;
  };
}
const back = { x: 0, y: 0, z: 1 }; // (the camera's direction: behind you, towards the wall)
const at = { x: 0, y: 1.2, z: 0 };

test('nothing in the way: the camera stays where it wanted to be', () => {
  assert.deepEqual(C.fitCam(at, back, 5, world()), { dist: 5, rise: 0, tight: 0 });
  // a wall further than the camera wanted to be changes nothing either
  assert.equal(C.fitCam(at, back, 5, world({ wz: 6 })).dist, 5);
});

test('a wall a little behind: the camera comes in to just in front of it and does not rise', () => {
  const r = C.fitCam(at, back, 5, world({ wz: 3 }));
  assert.ok(Math.abs(r.dist - (3 - C.CAM_GAP)) < 1e-9);
  assert.equal(r.rise, 0);
});

test('back to a wall: the camera never goes into it and rises over your head instead', () => {
  for (const wz of [0.3, 0.5, 0.8, 1.2]) {
    const r = C.fitCam(at, back, 5, world({ wz }));
    assert.ok(r.dist >= 0 && r.dist <= Math.max(0, wz - C.CAM_GAP) + 1e-9, `wall at ${wz}: the camera stays off it (${r.dist})`);
    assert.ok(r.rise > 0.4, `wall at ${wz}: rises ${r.rise}`);
  }
  // the closer the wall, the higher it goes
  assert.ok(C.fitCam(at, back, 5, world({ wz: 0.5 })).rise > C.fitCam(at, back, 5, world({ wz: 1.2 })).rise);
});

test('rising stops under a roof or an eave', () => {
  const r = C.fitCam(at, back, 5, world({ wz: 0.5, roof: 1.8 }));
  assert.ok(at.y + r.rise <= 1.8 - C.CAM_GAP + 1e-9, `rise ${r.rise}`);
});

test('the edge of the view is tested too, not only the middle', () => {
  // a wall corner just to the side of the middle line: one line misses it, the tube does not
  const corner = (o, d, len) => (o.x > 0.05 && d.z > 0 && o.z < 2 ? Math.min(len, (2 - o.z) / d.z) : len);
  assert.equal(corner(at, back, 5), 5);
  assert.ok(C.roomAlong(at, back, 5, corner) < 2.01);
});

// Riding: a mount as a box round the rider (a dragon 6 m wide, 3 m high above you, 9 m behind you)
const lo = [-3, -2, -9], hi = [3, 3, 4];
const seat = { x: 0, y: 0, z: 0 };

test('riding: a camera inside the mount is moved back along its line to just outside it', () => {
  const back = { x: 0, y: 0, z: -1 };
  assert.equal(C.outOfMount(seat, back, 4, lo, hi), 9 + C.MOUNT_GAP);
  // behind and above: it comes out through the top
  const s = Math.SQRT1_2, up = { x: 0, y: s, z: -s };
  assert.ok(Math.abs(C.outOfMount(seat, up, 2, lo, hi) - (3 / s + C.MOUNT_GAP)) < 1e-9);
});

test('riding: a camera already outside the mount stays where it is', () => {
  assert.equal(C.outOfMount(seat, { x: 0, y: 0, z: -1 }, 12, lo, hi), 12);
  assert.equal(C.outOfMount(seat, { x: 1, y: 0, z: 0 }, 5, lo, hi), 5);
  // you above the mount (a small horse), looking down past it: not inside, so no change
  assert.equal(C.outOfMount({ x: 0, y: 5, z: 0 }, { x: 0, y: 0, z: -1 }, 3, lo, hi), 3);
});

test('riding: the line need not be unit length (the mount is scaled), the answer is still along it', () => {
  // the same box at half size, seen through a direction twice as long
  assert.equal(C.outOfMount(seat, { x: 0, y: 0, z: -2 }, 2, [-1.5, -1, -4.5], [1.5, 1.5, 2], 0), 2.25);
});
