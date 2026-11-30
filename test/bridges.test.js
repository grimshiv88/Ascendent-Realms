// Bridges across the canyons (public/js/data/bridges.mjs) and the caves down in them. Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../public/js/data/bridges.mjs');
const WL = require('../public/js/data/world-layout.mjs');
const D = require('../public/js/data/depths.mjs');

test('every old bridge spans a real gap and is a bridge the rules allow', () => {
  assert.ok(B.OLD_BRIDGES.length >= 30);
  for (const b of B.OLD_BRIDGES) {
    const r = B.planBridge(b, { known: ['masonry'] });
    assert.equal(r.error, undefined, `${b.id}: ${r.error}`);
    // the middle of it is high above the canyon floor
    const mx = (b.x1 + b.x2) / 2, mz = (b.z1 + b.z2) / 2;
    assert.ok(B.deckAt(b, mx, mz) - WL.heightAt(mx, mz) > 10, b.id);
    assert.equal(B.deckAt(b, mx + 50, mz + 50), undefined);
  }
});

test('looking across a canyon from one end finds the other; a bridge on flat land is refused', () => {
  const b = B.OLD_BRIDGES[0];
  const far = B.farSide(b.x1, b.z1, Math.atan2(b.x2 - b.x1, b.z2 - b.z1));
  assert.ok(far && Math.hypot(far.x - b.x2, far.z - b.z2) < 6);
  assert.equal(B.farSide(0, 300, 0), null); // (Central City's plain)
  assert.match(B.planBridge({ kind: 'rope', x1: 0, z1: 300, x2: 0, z2: 330 }).error, /gap|town/);
});

test('the kinds: rope is short and cheap, stone needs Stone cutting, a Builder pays less', () => {
  const b = B.OLD_BRIDGES.find((q) => Math.hypot(q.x2 - q.x1, q.z2 - q.z1) > 100);
  assert.match(B.planBridge({ ...b, kind: 'rope' }).error, /reaches at most/);
  assert.match(B.planBridge({ ...b, kind: 'stone' }).error, /Stone cutting/);
  assert.ok(B.bridgeCost('timber', 50, 'builder') < B.bridgeCost('timber', 50, 'warrior'));
  assert.ok(B.endsFree(b, 7, () => null));
  assert.ok(B.endsFree(b, 7, () => 7));
  assert.equal(B.endsFree(b, 7, () => 8), false);
});

test('the canyon caves: more of them, all deep or Great Caverns, and the older caves keep their numbers', () => {
  const caves = D.allCaves();
  const gorge = caves.filter((c) => c.place.gorge);
  assert.ok(gorge.length >= 45);
  assert.ok(gorge.every((c) => c.size === 'deep' || c.size === 'great'));
  assert.ok(gorge.filter((c) => c.size === 'great').length >= 8);
  assert.equal(caves.find((c) => c.id === 'cave0').place.gorge, undefined);
});
