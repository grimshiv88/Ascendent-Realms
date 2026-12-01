// The Admin Board's Kings & dragons tab: the owner sees the Kings of the classes, the Monster Kings'
// thrones, the great beasts and the dragons players own, and changes them; each change is logged.
// The rules for the beasts and the thrones are checked without a database; the server needs a
// Postgres to run against: DATABASE_URL=postgres://... node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../public/js/data/beasts.mjs');
const K = require('../public/js/data/kings.mjs');
const { TERMS_VERSION } = require('../public/js/data/terms.mjs');

test('a beast keeps its starting numbers until the owner changes them, and goes back to them', () => {
  const king = B.BEASTS.dragon_king;
  assert.deepEqual(B.beastNumbers(king, 1000), { hp: 168600, atk: 3014, def: 1001, speed: 26 }); // (as before this tab: HP x12, blows x2)
  assert.equal(B.beastNumbers(B.BEASTS.fire_dragon, 470).hp, 39780); // (a boss dragon: HP x6)
  assert.equal(B.beastNumbers(B.BEASTS.peak_wyvern, 200).hp, Math.round((50 + 200 * 14) * 2.5));
  const { rule } = B.cleanBeastRule('dragon_king', { name: 'Astrazhar', lo: 1200, hi: 1300, hpMul: 20, atkMul: 3, returns: 1440 });
  assert.deepEqual(rule, { lo: 1200, hi: 1300, hpMul: 20, atkMul: 3 }); // (only what differs is kept)
  B.applyBeastRules({ dragon_king: rule });
  assert.deepEqual(king.levels, [1200, 1300]);
  assert.equal(B.beastNumbers(king, 1200).hp, (50 + 1200 * 14) * 20);
  B.applyBeastRules({});
  assert.deepEqual(king.levels, [1000, 1000]);
  assert.equal(king.hpMul, 12);
  assert.equal('atkMul' in king, false);
  assert.match(B.cleanBeastRule('fire_dragon', { lo: 500, hi: 400 }).error, /lowest level/);
  assert.match(B.cleanBeastRule('fire_dragon', { hpMul: -1 }).error, /Health/);
  assert.match(B.cleanBeastRule('nothing', {}).error, /no such beast/);
});

test('the owner changes an NPC King and the Overlords; a player King is changed on their card', () => {
  const start = K.startingCourt('dragonewt');
  assert.equal(K.kingMaxHp(start.king), Math.round((8 + 1000 * 3.5) * 12));
  const r = K.editCourt(start, { king: { name: 'Vorthax the Old', level: 1100, hp: 90000, str: 1.5 }, overlords: [{ name: 'Overlord Rhazz the Bold', level: 995 }] });
  assert.ok(!r.error, r.error);
  assert.equal(r.court.king.name, 'Vorthax the Old');
  assert.equal(K.kingMaxHp(r.court.king), 90000);
  assert.equal(K.kingStrength(r.court.king), 1.5);
  assert.equal(r.court.overlords[0].name, 'Overlord Rhazz the Bold');
  assert.equal(start.king.level, 1000); // (the old court is left as it was)
  const back = K.editCourt(r.court, { king: { hp: 0, str: 1 } });
  assert.equal(back.court.king.hp, undefined);
  assert.equal(back.court.king.str, undefined);
  const crowned = { ...start, king: { name: 'Somebody', level: 1001, npc: false } };
  assert.match(K.editCourt(crowned, { king: { level: 5 } }).error, /their own card/);
  assert.match(K.editCourt(start, { king: { level: 0 } }).error, /level/);
  assert.match(K.editCourt(start, {}).error, /Nothing/);
});

// ---------- on the server ----------
const skip = !process.env.DATABASE_URL && 'set DATABASE_URL to a test database';
const OWNER = 'sv_kd_owner', A = 'sv_kd_a', HELPER = 'sv_kd_helper';
const NAMES = [OWNER, A, HELPER];
let server, base, db;
const tokens = {}, ids = {};
const call = async (who, path, body) => {
  const res = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens[who]}` }, body: body && JSON.stringify(body) });
  return { status: res.status, ...(await res.json()) };
};

test.before(async () => {
  if (skip) return;
  process.env.ADMIN_EMAILS = `${OWNER}@example.com`;
  const app = await require('../server/boot.js')();
  db = require('../server/db');
  for (const n of NAMES) await db.run('DELETE FROM accounts WHERE username = ?', n);
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  for (const n of NAMES) {
    const r = await call(n, '/api/signup', { email: `${n}@example.com`, username: n, password: 'correct horse', birthdate: '1995-04-12', terms: TERMS_VERSION, gender: 'male' });
    assert.equal(r.status, 201, r.error);
    tokens[n] = r.token;
    assert.ok((await call(n, '/api/character', { side: 'player' })).character);
    ids[n] = (await db.get('SELECT id FROM accounts WHERE username = ?', n)).id;
  }
  await db.run('UPDATE accounts SET email_verified = true WHERE username = ?', OWNER);
  await db.run('UPDATE accounts SET email_verified = true, admin_perms = ? WHERE username = ?', JSON.stringify({ perms: ['website', 'announce'] }), HELPER);
  // A is the best of their class by far, above level 1000, and owns a tamed Fire Dragon
  const c = JSON.parse((await db.get('SELECT data FROM characters WHERE account_id = ?', ids[A])).data);
  c.level = 9999; c.exp = 5; c.cls = 'swordsman'; delete c.child; c.stats = { str: 20, agi: 10, dex: 10, sta: 10, int: 10 };
  c.inventory = [...(c.inventory || []), { id: 'tamed_fire_dragon', n: 1 }];
  await db.run('UPDATE characters SET data = ? WHERE account_id = ?', JSON.stringify(c), ids[A]);
});
test.after(async () => {
  if (skip) return;
  for (const n of NAMES) await db.run('DELETE FROM accounts WHERE username = ?', n);
  await db.run("DELETE FROM world_state WHERE key = 'beast_rules'");
  await db.run("DELETE FROM courts WHERE race = 'dragonewt'");
  server.close();
  await db.end();
});

test('the owner sees every crown and every dragon', { skip }, async () => {
  const r = await call(OWNER, '/api/admin/kingsdragons');
  assert.equal(r.status, 200, r.error);
  const c = JSON.parse((await db.get('SELECT data FROM characters WHERE account_id = ?', ids[A])).data);
  const row = r.classKings.find((k) => k.cls === c.cls);
  assert.equal(row.player.id, ids[A]);
  assert.equal(row.player.king, true);
  assert.ok(row.player.maxHp > 0 && row.player.stats.str > 0);
  assert.equal(r.thrones.length, 6);
  assert.ok(r.thrones.every((t) => t.where && t.king.name));
  const king = r.beasts.find((b) => b.id === 'dragon_king');
  assert.equal(king.lairs.length, 1);
  assert.equal(king.low.hp, 168600);
  const mine = r.owned.find((d) => d.ownerId === ids[A]);
  assert.equal(mine.item, 'tamed_fire_dragon');
  assert.ok(mine.maxHp > 0 && mine.level >= 1);
  // an admin without Run the world sees nothing here
  assert.equal((await call(HELPER, '/api/admin/kingsdragons')).status, 403);
});

test('the owner changes the Dragon King; the games are told and it is logged', { skip }, async () => {
  let r = await call(OWNER, '/api/admin/beast', { id: 'dragon_king', lo: 1500, hi: 1500, hpMul: 30, atkMul: 4 });
  assert.equal(r.status, 200, r.error);
  const king = r.beasts.find((b) => b.id === 'dragon_king');
  assert.deepEqual(king.levels, [1500, 1500]);
  assert.equal(king.changed, true);
  // every game gets it with its chat check
  const social = await call(A, '/api/social');
  assert.deepEqual(social.beastRules.rules.dragon_king, { lo: 1500, hi: 1500, hpMul: 30, atkMul: 4 });
  const log = await db.get("SELECT * FROM admin_log WHERE action = 'change beast' ORDER BY id DESC LIMIT 1");
  assert.match(log.detail, /levels 1000-1000 → 1500-1500/);
  r = await call(OWNER, '/api/admin/beast', { id: 'dragon_king', reset: true });
  assert.equal(r.status, 200, r.error);
  assert.equal(r.beasts.find((b) => b.id === 'dragon_king').changed, false);
  assert.equal((await call(HELPER, '/api/admin/beast', { id: 'dragon_king', lo: 1 })).status, 403);
});

test('the owner changes a Monster King and a player\'s own dragon', { skip }, async () => {
  let r = await call(OWNER, '/api/admin/court', { race: 'dragonewt', king: { level: 1200, str: 2 } });
  assert.equal(r.status, 200, r.error);
  const t = r.thrones.find((x) => x.race === 'dragonewt');
  assert.equal(t.king.level, 1200);
  assert.equal(t.king.str, 2);
  assert.equal((await call(A, '/api/kings')).courts.find((x) => x.race === 'dragonewt').king.level, 1200);

  r = await call(OWNER, '/api/admin/dragon', { id: ids[A], item: 'tamed_fire_dragon', level: 600, name: 'Ignis' });
  assert.equal(r.status, 200, r.error);
  const d = r.owned.find((x) => x.ownerId === ids[A]);
  assert.equal(d.level, 600);
  assert.equal(d.name, 'Ignis');
  // their open game is told
  const c = JSON.parse((await db.get('SELECT data FROM characters WHERE account_id = ?', ids[A])).data);
  assert.match(c.adminNotes.at(-1).text, /Tamed Fire Dragon: level \d+ → 600, named Ignis/);
  assert.equal((await call(OWNER, '/api/admin/dragon', { id: ids[A], item: 'tamed_frost_dragon', level: 2 })).status, 400);
});
