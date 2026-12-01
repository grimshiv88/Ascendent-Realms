// Anti-cheat for saves (server/anticheat.js): honest levelling passes, made-up growth is held back.
const test = require('node:test');
const assert = require('node:assert/strict');
const AC = require('../server/anticheat');
const { expToNext, KEY_LEVELS } = require('../public/js/data/game-data.mjs');

const NOW = 1_800_000_000_000;
const base = (o = {}) => ({
  race: 'elf', level: 10, exp: 0, coins: 500, unspentPoints: 0, uniquePoints: 0,
  stats: { str: 10, agi: 10, dex: 10, sta: 10, int: 10 }, trained: { atk: 0, def: 0, matk: 0, mdef: 0, hp: 0 },
  growth: { work: 0, trials: 0 }, inventory: [], ac: { at: NOW - 60_000, exp: 0, coins: 0 }, ...o,
});
// one honest level up, as gainExp in public/js/progress.js does it
function levelUp(c) {
  const n = { ...c, stats: { ...c.stats } };
  n.exp = 0; n.level += 1;
  const key = KEY_LEVELS.includes(n.level);
  n.unspentPoints += key ? 10 : 3; n.uniquePoints += key ? 5 : 1; n.stats.str += 1;
  n.coins += (key ? 5 : 1) * (10 + n.level * 5);
  return n;
}

test('an honest level up passes, and the EXP is taken from the allowance', () => {
  const old = base({ ac: { at: NOW - 600_000, exp: 0, coins: 0 } });
  const r = AC.check(old, levelUp(old), NOW);
  assert.deepEqual(r.hold, []);
  assert.ok(r.ac.exp < AC.expRate(10) * 600);
});

test('placing Stat Points is fine; points from nowhere are held', () => {
  const old = base({ unspentPoints: 6 });
  const placed = { ...old, unspentPoints: 0, stats: { ...old.stats, str: 16 } };
  assert.deepEqual(AC.check(old, placed, NOW).hold, []);
  const made = { ...old, stats: { ...old.stats, str: 99 } };
  assert.match(AC.check(old, made, NOW).hold.join(), /Stat Points/);
  const unique = { ...old, uniquePoints: 50 };
  assert.match(AC.check(old, unique, NOW).hold.join(), /Unique Points/);
});

test('a jump to level 10,000 or a level going down is held', () => {
  const old = base();
  assert.ok(AC.check(old, { ...old, level: 10000, unspentPoints: 1e5 }, NOW).hold.length);
  assert.match(AC.check(old, { ...old, level: 9 }, NOW).hold.join(), /went down/);
});

test('levels earned faster than any player could are held, slower ones pass', () => {
  // a fresh allowance (a character from before anti-cheat) lets a good burst through...
  const fresh = base({ ac: undefined });
  let c = fresh;
  for (let i = 0; i < 5; i++) c = levelUp(c);
  assert.deepEqual(AC.check(fresh, c, NOW).hold, []);
  // ...but 200 levels at once never
  let far = fresh;
  for (let i = 0; i < 200; i++) far = levelUp(far);
  assert.match(AC.check(fresh, far, NOW).hold.join(), /EXP in/);
  // and an empty allowance refills with time
  const empty = base({ ac: { at: NOW, exp: 0, coins: 0 } });
  const one = levelUp(empty);
  assert.ok(AC.check(empty, one, NOW + 1000).hold.length);
  assert.deepEqual(AC.check(empty, one, NOW + 3600_000).hold, []);
});

test('Guild Trials come one quest at a time', () => {
  const old = base();
  assert.deepEqual(AC.check(old, { ...old, growth: { work: 0, trials: 1 } }, NOW).hold, []);
  assert.match(AC.check(old, { ...old, growth: { work: 0, trials: 40 } }, NOW).hold.join(), /Guild Trials/);
});

test('a huge pile of coins is only written down, never taken', () => {
  const old = base();
  const r = AC.check(old, { ...old, coins: 1e11 }, NOW);
  assert.deepEqual(r.hold, []);
  assert.match(r.watch.join(), /coins' worth/);
  // selling an item is just changing its worth into coins
  const sword = { id: Object.keys(require('../public/js/data/items.mjs').ITEMS)[0], n: 1 };
  const had = base({ inventory: [sword], ac: { at: NOW, exp: 0, coins: 0 } });
  assert.deepEqual(AC.check(had, { ...had, inventory: [], coins: had.coins + 1 }, NOW).watch, []);
});

test('the sums match the game\'s own level-up rules', () => {
  const g = AC.levelGifts(19, 20, 5);
  assert.equal(g.points, 10 + 1);
  assert.equal(g.unique, 5);
  const up25 = AC.levelGifts(24, 25, 5);
  assert.equal(up25.points, 3 + 1 + 2 * 5);
  assert.equal(AC.expBetween('elf', 10, 5, 11, 0), expToNext(10, 'elf') - 5);
});

// ---------- the whole way through the server ----------
const skip = !process.env.DATABASE_URL && 'set DATABASE_URL to a test database';
test('a cheated save is held: the server keeps its copy and the game is told to load it', { skip }, async () => {
  const { TERMS_VERSION } = require('../public/js/data/terms.mjs');
  const app = await require('../server/boot.js')();
  const db = require('../server/db');
  const NAME = 'ac_cheater';
  await db.run('DELETE FROM accounts WHERE username = ?', NAME);
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const call = async (path, body, token) => {
      const res = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
      return { status: res.status, ...(await res.json()) };
    };
    const s = await call('/api/signup', { email: `${NAME}@example.com`, username: NAME, password: 'correct horse', birthdate: '1995-04-12', gender: 'male', terms: TERMS_VERSION });
    const made = await call('/api/character', { side: 'player' }, s.token);
    const c = made.character;
    const save = { ...c, hp: 50, sp: 20, adminRev: c.adminRev || 0 };
    // an honest save goes through
    const ok = await call('/api/character/progress', save, s.token);
    assert.equal(ok.status, 200, ok.error);
    // level 9,999 with a fortune and every stat at 50,000
    const cheat = { ...save, level: 9999, coins: 5e10, stats: Object.fromEntries(Object.keys(c.stats).map((k) => [k, 50000])) };
    const held = await call('/api/character/progress', cheat, s.token);
    assert.equal(held.status, 409);
    assert.equal(held.adminChanged, true);
    const row = JSON.parse((await db.get('SELECT data FROM characters WHERE account_id = (SELECT id FROM accounts WHERE username = ?)', NAME)).data);
    assert.equal(row.level, c.level);
    assert.equal(row.coins, c.coins);
    assert.deepEqual(row.stats, c.stats);
    const log = await db.get("SELECT * FROM admin_log WHERE admin = 'Anti-cheat' AND target = ? ORDER BY id DESC LIMIT 1", row.name);
    assert.ok(log, 'the admins see it in the log');
  } finally {
    await db.run('DELETE FROM accounts WHERE username = ?', NAME);
    server.close();
  }
});
