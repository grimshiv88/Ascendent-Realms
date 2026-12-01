// Climbing over a wall: Jump at a wall too high to jump but with its top in your hands' reach and you
// haul yourself over it (public/js/world/parkour.js vaultAhead). Taller walls, a drop on the far side,
// a fence someone built on their land, or no room to land: no. Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');

const H = 1.8, R = 0.35; // a body of most races
const near = (list) => (x, z, r) => list.filter((e) => Math.hypot(e.x - x, e.z - z) <= r);
// a straight wall across your way, 2 m in front of you (you stand at the origin facing +z)
const wall = (height, extra = {}) => { const out = []; for (let x = -6; x <= 6; x += 0.6) out.push({ x, z: 2, r: 0.5, kind: 'wall', y: 0, height, ...extra }); return out; };

async function make(list, ground = () => 0, roomAt = () => true) {
  const { createParkour } = await import('../public/js/world/parkour.js');
  const blockedAt = (x, z, r, y) => list.find((e) => Math.hypot(e.x - x, e.z - z) < e.r + r && y < (e.y ?? 0) + e.height - 0.4) || null;
  return createParkour({ groundAt: (x, z) => ground(x, z), colliders: { near: near(list) }, blockedAt, roomAt });
}
const ahead = (p, moving = false, h = H) => p.vaultAhead(0, 0, 1.0, 0, R, h, moving);

test('a wall a bit over head height (2 m): you climb over it, standing or moving, and land beyond it', async () => {
  for (const moving of [false, true]) {
    const v = ahead(await make(wall(2)), moving);
    assert.ok(v && v.high, 'climbs over');
    assert.ok(v.z > 2.5 && v.z < 4.5 && v.y === 0);
  }
});

test('up to about 1.25x your height (2.25 m for most), and more for the big races', async () => {
  assert.ok(ahead(await make(wall(2.2))));
  assert.equal(ahead(await make(wall(2.4))), null);
  assert.ok(ahead(await make(wall(2.4)), false, 2.4), 'a bigger body reaches higher');
});

test('town, castle and city walls are far too high: the Dragon Nests wall (4.2 m) stays solid', async () => {
  for (const h of [3, 4.2, 4.6, 10]) assert.equal(ahead(await make(wall(h))), null);
});

test('a low fence is still a vault (moving) and a plain jump (standing)', async () => {
  const p = await make(wall(1));
  const v = ahead(p, true);
  assert.ok(v && !v.high);
  assert.equal(ahead(p, false), null);
});

test('never off a rampart or a roof: the far side must be about level with you', async () => {
  const drop = (x, z) => (z > 2.6 ? -12 : 0);
  assert.equal(ahead(await make(wall(2), drop)), null);
});

test('not a wall or fence someone built on their land (only what you can jump)', async () => {
  assert.equal(ahead(await make(wall(1.9, { piece: true }))), null);
  assert.ok(ahead(await make(wall(1.2, { piece: true })), true), 'a low built fence still vaults');
});

test('no room to land (a house right behind it, stone), or a taller tower beside the spot: no', async () => {
  assert.equal(ahead(await make(wall(2), undefined, () => false)), null);
  const tower = { x: 0.4, z: 2.3, r: 1.1, kind: 'wall', y: 0, height: 6 };
  assert.equal(ahead(await make([...wall(2), tower])), null);
});

test('too far from the wall: nothing (walk up to it first)', async () => {
  const p = await make(wall(2));
  assert.equal(p.vaultAhead(0, 0, -1, 0, R, H, false), null);
});
