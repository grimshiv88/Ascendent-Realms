const test = require('node:test');
const assert = require('node:assert');

test('monster villages: roles, ruins, rebuilding and fallen folk coming back', async () => {
  const V = await import('../public/js/data/mobvillages.mjs');
  const rnd = () => 0.5;
  // roles: chief last, captain in a big village, gate guards first, then the lookout
  const big = V.newVillage(0, 0, 'heart', rnd, 'big');
  const n = big.folk.length;
  assert.strictEqual(V.folkRole(big, n - 1), 'chief');
  assert.strictEqual(V.folkRole(big, n - 2), 'captain');
  assert.deepStrictEqual([0, 1, 2, 3].map((i) => V.folkRole(big, i)), ['guard', 'guard', 'lookout', 'worker']);
  const camp = V.newVillage(0, 0, 'heart', rnd, 'small');
  assert.deepStrictEqual([0, 1].map((i) => V.folkRole(camp, i)), ['guard', 'worker']);
  assert.strictEqual(V.hasTower(camp), false);
  // fallen folk come back one every VILLAGE_REGROW_MS, the first to fall first
  const v = V.newVillage(0, 0, 'heart', rnd, 'village');
  assert.ok(V.folkFell(v, 2, 1000));
  assert.ok(!V.folkFell(v, 2, 1000));
  V.folkFell(v, 0, 2000);
  assert.strictEqual(V.regrowFolk(v, 2000 + V.VILLAGE_REGROW_MS - 1), 0);
  assert.strictEqual(V.regrowFolk(v, 2000 + V.VILLAGE_REGROW_MS), 1);
  assert.deepStrictEqual(v.dead, [0]);
  assert.strictEqual(V.regrowFolk(v, 2000 + 2 * V.VILLAGE_REGROW_MS), 1);
  assert.deepStrictEqual(v.dead, []);
  assert.strictEqual(v.fell, null);
  // looted: in ruins, huts go back up one by one, then new folk move in
  const t0 = 1e12;
  V.ruinVillage(v, t0);
  assert.strictEqual(V.hutsStanding(v, t0), 0);
  assert.match(V.villageName(v), /ruins/);
  const huts = V.sizeOf(v).huts;
  const mid = V.hutsStanding(v, t0 + V.VILLAGE_REBUILD_MS / 2);
  assert.ok(mid > 0 && mid < huts);
  assert.strictEqual(V.rebuildVillage(v, t0 + V.VILLAGE_REBUILD_MS - 1), false);
  assert.strictEqual(V.rebuildVillage(v, t0 + V.VILLAGE_REBUILD_MS, rnd), true);
  assert.strictEqual(v.ruined, null);
  assert.strictEqual(V.hutsStanding(v), huts);
  assert.ok(!V.villageCleared(v));
});
