// The Soulbinder's host rules (public/js/data/host.mjs) and the Guild's level gate for it
const test = require('node:test');
const assert = require('node:assert');

test('host caps grow with level and stop at their limits', async () => {
  const H = await import('../public/js/data/host.mjs');
  assert.strictEqual(H.hostCap(1), 3);
  assert.ok(H.hostCap(100) > H.hostCap(30));
  assert.strictEqual(H.hostCap(5000), H.HOST_MAX);
  assert.ok(H.fieldCap(5000) <= H.FIELD_MAX);
  for (const lv of [1, 30, 99, 400, 999]) assert.ok(H.fieldCap(lv) <= H.hostCap(lv));
});

test('binding is harder for stronger souls, and proud souls cannot be bound', async () => {
  const H = await import('../public/js/data/host.mjs');
  assert.ok(H.bindChance(50, 20) > H.bindChance(50, 80));
  assert.ok(H.bindChance(1, 999) >= 0.08 && H.bindChance(999, 1) <= 0.92);
  assert.ok(H.unbindable({ kind: { royal: true } }));
  assert.ok(H.unbindable({ kind: { animal: {} } }));
  assert.ok(H.unbindable({ kind: {}, boss: true }));
  assert.strictEqual(H.unbindable({ kind: {} }), '');
});

test('the server keeps only a clean host', async () => {
  const H = await import('../public/js/data/host.mjs');
  const h = H.cleanHost({ order: 'nope', souls: [{ id: 2, kind: 'hobgoblin', level: 12, title: '<i>Hob' }, { id: 2, kind: 'goblin' }, { id: 5, kind: 'BAD KIND' }, null] });
  assert.strictEqual(h.order, 'fight');
  assert.strictEqual(h.souls.length, 1);
  assert.strictEqual(h.souls[0].title, 'iHob');
  assert.strictEqual(h.next, 3);
  assert.deepStrictEqual(H.cleanHost(null), { order: 'fight', souls: [], next: 1 });
});

test('the Guild makes Soulbinders only from level 30, and nobody is born one', async () => {
  const G = await import('../public/js/data/game-data.mjs');
  const S = await import('../public/js/data/standing.mjs');
  assert.ok(!G.STARTER_CLASSES.includes('soulbinder'));
  assert.ok(G.GUILD_CLASSES.includes('soulbinder'));
  const c = { cls: 'swordsman', race: 'elf', level: 29, coins: 1e9 };
  assert.match(S.changeBlocked(c, { cls: 'soulbinder' }), /level 30/);
  assert.strictEqual(S.changeBlocked({ ...c, level: 30 }, { cls: 'soulbinder' }), '');
});
