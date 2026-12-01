const test = require('node:test');
const assert = require('node:assert');

test('stone sheet paints the same every time and only glows where asked', async () => {
  const { paintStone } = await import('../public/js/characters/parts/stone-paint.mjs');
  const o = { colour: '#7c766c', edge: '#5a554e', speckle: true, veins: '', cracks: 0, runes: 0, facet: 6, size: 64, seed: 5 };
  const a = paintStone(o); const b = paintStone(o);
  assert.deepStrictEqual(a.albedo, b.albedo);
  assert.strictEqual(a.albedo.length, 64 * 64 * 4);
  assert.ok(a.glow.every((v, i) => i % 4 === 3 || v === 0), 'no glow without cracks or runes');
  const lit = paintStone({ ...o, cracks: 1 });
  assert.ok(lit.glow.some((v, i) => i % 4 === 0 && v > 200), 'cracks glow');
  const moss = paintStone({ ...o, moss: '#4a7a34' });
  assert.notDeepStrictEqual(moss.albedo, a.albedo);
});
