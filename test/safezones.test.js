// Safe zones: no monster in a town or by a waystone (public/js/data/world-layout.mjs safeZoneAt,
// world/creatures.js keptOut). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../public/js/data/world-layout.mjs');
const G = require('../public/js/data/rifts.mjs');
require('../public/js/data/boats.mjs'); // (adds the harbours)

// the plain way: every place, one by one
const brute = (x, z) => {
  for (const p of L.placesWithPositions()) if (!p.cave && (p.x - x) ** 2 + (p.z - z) ** 2 < L.safeRadius(p) ** 2) return p;
  return null;
};

test('the zone grid finds the same safe zone as going through every place', () => {
  const towns = L.placesWithPositions().filter((p) => !p.cave);
  for (let i = 0; i < 20000; i++) {
    const c = towns[i % towns.length], a = (i * 2.399) % 6.283, r = (i * 7.31) % 400;
    const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
    const want = brute(x, z), got = L.safeZoneAt(x, z);
    if (want) assert.equal(got, want);
    else assert.ok(!got || got.harbour, `(${x}, ${z})`);
  }
});

test('a harbour is safe ground too', () => {
  const B = require('../public/js/data/boats.mjs');
  const h = B.HARBOURS[0];
  assert.equal(L.safeZoneAt(h.x + 3, h.z)?.harbour, true);
});

test('outsideZone gives a spot just past the zone\'s edge', () => {
  for (const p of L.placesWithPositions().filter((q) => !q.cave).slice(0, 40)) {
    const o = L.outsideZone(p, p.x + 10, p.z + 5, 4);
    assert.ok(Math.abs(Math.hypot(o.x - p.x, o.z - p.z) - (L.safeRadius(p) + 4)) < 1e-6);
    assert.notEqual(L.safeZoneAt(o.x, o.z), p);
  }
});

test('a dungeon break\'s march stops with its whole band outside the town\'s safe ground', () => {
  const now = Date.UTC(2026, 11, 3, 12);
  const BAND_R = 22; // (world/breakmarch.js)
  for (const g of G.riftsAround(now)) {
    const end = G.marchAt(g, g.breaks + G.MARCH_MS - 1);
    const town = end.town;
    assert.ok(Math.hypot(end.x - town.x, end.z - town.z) - BAND_R > L.safeRadius(town), `${g.townName}`);
  }
});
