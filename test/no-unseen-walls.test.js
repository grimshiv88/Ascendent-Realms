// Solid things stop you only up to their drawn top: no unseen wall above a low wall, a planter,
// a fence or a step (land.js solidAt / makeColliderGrid, buildings.js pieceColliders)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solidAt, makeColliderGrid } from '../public/js/world/land.js';
import { pieceColliders } from '../public/js/world/buildings.js';

const flat = () => 10; // the ground everywhere is at 10 m

test('a low wall on the ground stops you only below its top', () => {
  const wall = { x: 0, z: 0, r: 0.5, kind: 'wall', height: 1.1 };
  assert.equal(solidAt(wall, 10, flat), true); // walking into it
  assert.equal(solidAt(wall, 10.8, flat), false); // jumped over it
  assert.equal(solidAt(wall, 14, flat), false); // on a terrace above it
  assert.equal(solidAt(wall, 14), true); // (no ground known: as before, it always stops you)
});

test('something on an upper storey stops you only on that storey', () => {
  const rail = { x: 0, z: 0, r: 0.5, kind: 'wall', height: 1.2, y: 13 };
  assert.equal(solidAt(rail, 10, flat), false); // walking under it
  assert.equal(solidAt(rail, 13, flat), true);
  assert.equal(solidAt(rail, 14, flat), false); // over its top
});

test('walking: the collider grid lets you pass above a low thing and stops you beside it', () => {
  const g = makeColliderGrid();
  g.add([{ x: 0, z: 0, r: 1, kind: 'wall', height: 0.9 }]);
  const low = { x: 0.5, z: 0, y: 10 };
  g.push(low, 0.35, flat);
  assert.ok(Math.hypot(low.x, low.z) >= 1.34); // pushed out
  const high = { x: 0.5, z: 0, y: 11 };
  g.push(high, 0.35, flat);
  assert.equal(high.x, 0.5); // above it: not pushed
});

test('fences and battlements are only as tall as they are drawn', () => {
  const tops = (t) => pieceColliders([{ t, x: 0, z: 0, e: 'n', l: 0 }], () => 0).map((e) => e.height);
  assert.ok(tops('fence').every((h) => h === 1.2));
  assert.ok(tops('battlement').every((h) => h === 1.7));
  assert.ok(tops('wall').every((h) => h === 3));
});

test('a cave\'s rock is solid exactly where it is drawn', async () => {
  const { buildDepths } = await import('../public/js/world/depths.js');
  const { allCaves } = await import('../public/js/data/depths.mjs');
  const b = buildDepths(allCaves()[0]);
  const r = 0.21;
  let unseen = 0, sunk = 0;
  for (const ch of b.layout.all) for (let a = 0; a < 48; a++) {
    const dx = Math.sin(a / 48 * 6.283), dz = Math.cos(a / 48 * 6.283);
    for (let t = 0; t < ch.r + 5; t += 0.15) {
      const x = ch.x + dx * t, z = ch.z + dz * t, s = b.shape(x, z);
      if (s.pit) continue;
      const flat = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([u, v]) => b.floorAt(x + u, z + v) - s.floor < 0.5);
      if (flat && !b.openAt(x, z, r)) unseen++; // floor drawn open, but you can't walk there
      if (b.floorAt(x, z) - s.floor > 1 && b.openAt(x, z, r)) sunk++; // rock drawn, but you walk into it
    }
  }
  assert.equal(unseen, 0);
  assert.equal(sunk, 0);
});
