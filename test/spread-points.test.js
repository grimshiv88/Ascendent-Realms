// Spreading Stat Points by a plan (admin level raises, the Status window's "Spread all for me")
const test = require('node:test');
const assert = require('node:assert');

test('every plan places exactly the points given, into the five main stats only', async () => {
  const G = await import('../public/js/data/game-data.mjs');
  for (const race of Object.keys(G.RACES)) for (const cls of Object.keys(G.CLASSES)) for (const plan of Object.keys(G.SPREAD_PLANS)) {
    for (const n of [0, 1, 7, 3067]) {
      const add = G.spreadPoints({ race, cls }, n, plan);
      assert.deepStrictEqual(Object.keys(add).sort(), [...G.MAIN_STATS].sort());
      assert.strictEqual(Object.values(add).reduce((a, b) => a + b, 0), n, `${race} ${cls} ${plan} ${n}`);
      assert.ok(Object.values(add).every((v) => Number.isInteger(v) && v >= 0));
    }
  }
});

test('the class build puts the most into the class main stat and keeps some Stamina', async () => {
  const G = await import('../public/js/data/game-data.mjs');
  const mage = G.spreadPoints({ race: 'giant', cls: 'mage' }, 3067, 'build');
  assert.strictEqual(Object.entries(mage).sort((a, b) => b[1] - a[1])[0][0], 'int');
  const sword = G.spreadPoints({ race: 'elf', cls: 'swordsman' }, 3067, 'build');
  assert.strictEqual(Object.entries(sword).sort((a, b) => b[1] - a[1])[0][0], 'str');
  assert.ok(sword.sta > 3067 * 0.1);
  assert.deepStrictEqual(G.spreadPoints({ race: 'elf', cls: 'mage' }, 10, 'even'), { str: 2, agi: 2, dex: 2, sta: 2, int: 2 });
});

test('the Admin Board spreads all unspent and new points when a level is raised', async () => {
  const db = require('../server/db'), characters = require('../server/characters'), presence = require('../server/presence');
  const saved = {};
  const old = { get: db.get, run: db.run, all: db.all, load: characters.load, store: characters.store, changed: presence.adminChanged };
  db.get = async () => ({ id: 5, username: 'tester', email: 't@example.com' });
  db.run = async () => ({ changes: 1 }); db.all = async () => [];
  const c = { name: 'Tess', race: 'elf', cls: 'swordsman', level: 1, exp: 0, unspentPoints: 4, stats: { str: 7, agi: 13, dex: 14, sta: 8, int: 8 } };
  characters.load = async () => c;
  characters.store = async (id, ch) => { saved[id] = ch; };
  presence.adminChanged = async () => {};
  try {
    const admin = require('../server/admin');
    // (the board's reply then reads the whole player back from the database, which this test hasn't got)
    await admin.edit({ id: 5, level: 1000, spread: 'build' }, { id: 1 }).catch(() => null);
    assert.ok(saved[5], 'the character was saved');
    assert.strictEqual(c.level, 1000);
    assert.strictEqual(c.unspentPoints, 0);
    const G = await import('../public/js/data/game-data.mjs');
    const total = Object.values(c.stats).reduce((a, b) => a + b, 0);
    assert.strictEqual(total, 50 + 4 + G.pointsForLevels(1, 1000));
    assert.match(saved[5].adminNotes.at(-1).text, /Stat Points spread \(Class build\)/);
    const bad = await admin.edit({ id: 5, spread: 'nonsense' }, { id: 1 });
    assert.ok(bad.error);
  } finally {
    db.get = old.get; db.run = old.run; db.all = old.all; characters.load = old.load; characters.store = old.store; presence.adminChanged = old.changed;
  }
});
