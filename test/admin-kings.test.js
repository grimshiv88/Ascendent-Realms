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

test('the owner can change everything on a beast\'s card, and it all goes back', () => {
  const { ITEMS } = require('../public/js/data/items.mjs');
  const { BEAST_TAME } = require('../public/js/data/mounts.mjs');
  const king = B.BEASTS.dragon_king, wyv = B.BEASTS.fire_wyvern;
  const r = B.cleanBeastRule('dragon_king', {
    hp: 500000, atk: 9000, def: 2500, cruise: 80, notice: 300, range: 900, size: 1.5, breath: 'frost', peaceful: false,
    colors: { scales: '#FF0000', belly: king.colors.belly }, drops: [['star_scale', 0.5, 2, 3], ['orichalcum', 1, 1, 1]], lairs: { starthrone: [1000, -2000] },
  }, ITEMS);
  assert.ok(!r.error, r.error);
  assert.deepEqual(r.rule, { hp: 500000, atk: 9000, def: 2500, cruise: 80, notice: 300, range: 900, size: 1.5, breath: 'frost', peaceful: false,
    colors: { scales: '#ff0000' }, drops: [['star_scale', 0.5, 2, 3], ['orichalcum', 1, 1, 1]], lairs: { starthrone: [1000, -2000] } });
  const t = B.cleanBeastRule('fire_wyvern', { tame: 0, breath: 'none', peaceful: true }, ITEMS).rule;
  B.applyBeastRules({ dragon_king: r.rule, fire_wyvern: t });
  assert.deepEqual(B.beastNumbers(king, 1000), { hp: 500000, atk: 9000, def: 2500, speed: 26 }); // (set outright: the same at every level)
  assert.equal(B.beastNumbers(king, 1000, { hp: 1.1, str: 1, spd: 1 }).hp, 550000); // (its nature still moves it)
  assert.equal(king.breath, 'frost'); assert.equal(king.peaceful, undefined); assert.equal(king.len, 45); assert.equal(king.colors.scales, '#ff0000');
  assert.equal(king.drops.length, 2);
  const L = B.allLairs().find((q) => q.id === 'starthrone');
  assert.deepEqual([L.x, L.z, L.moved], [1000, -2000, true]);
  assert.ok(B.lairsNear(1000, -2000, 50).includes(L)); // (found where it is now, far from its own land)
  assert.equal(wyv.breath, undefined); assert.equal(wyv.peaceful, true); assert.equal(BEAST_TAME.fire_wyvern, undefined); // (can never be tamed now)
  B.applyBeastRules({});
  assert.deepEqual(B.beastNumbers(king, 1000), { hp: 168600, atk: 3014, def: 1001, speed: 26 });
  assert.equal(king.breath, 'cosmic'); assert.equal(king.peaceful, true); assert.equal(king.len, 30); assert.equal(king.colors.scales, '#1c1440'); assert.equal(king.drops.length, 5);
  assert.equal(L.x, L.start.x); assert.equal(L.moved, undefined);
  assert.equal(wyv.breath, 'fire'); assert.equal(BEAST_TAME.fire_wyvern, 0.55);
  // (what can't be)
  assert.deepEqual(B.cleanBeastRule('fire_wyvern', { tame: 55, breath: 'fire' }, ITEMS).rule, {}); // (the same as the start keeps nothing)
  assert.equal(B.beastFields('dragon_king').includes('tame'), false); // (there is no saddle for the King)
  assert.match(B.cleanBeastRule('dragon_king', { drops: [['no_such_thing', 1, 1, 1]] }, ITEMS).error, /no item/);
  assert.match(B.cleanBeastRule('dragon_king', { drops: [['star_scale', 1, 5, 2]] }, ITEMS).error, /amount/);
  assert.match(B.cleanBeastRule('dragon_king', { drops: [['star_scale', 0, 1, 1]] }, ITEMS).error, /chance/);
  assert.match(B.cleanBeastRule('dragon_king', { breath: 'lava' }, ITEMS).error, /breathe/);
  assert.match(B.cleanBeastRule('dragon_king', { colors: { scales: 'red' } }, ITEMS).error, /colour/);
  assert.match(B.cleanBeastRule('dragon_king', { colors: { tail: '#000000' } }, ITEMS).error, /part/);
  assert.match(B.cleanBeastRule('dragon_king', { lairs: { volcano0: [0, 0] } }, ITEMS).error, /no such lair/);
  assert.match(B.cleanBeastRule('dragon_king', { lairs: { starthrone: [1e9, 0] } }, ITEMS).error, /edge/);
  assert.match(B.cleanBeastRule('dragon_king', { size: 10 }, ITEMS).error, /Size/);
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

test('the owner writes the court\'s words, sets the King\'s ATK and DEF, and fills an empty throne', () => {
  const start = K.startingCourt('goblin');
  const r = K.editCourt(start, { king: { atk: 9000, def: 3000 }, looks: { title: 'High King of Goblins', castle: 'Gravelmaw Keep', weapon: 'Stoneteeth (Mythic maul)', unique: 'Holds the line.', skills: ['War Cry', ' Stone Skin ', ''] } });
  assert.ok(!r.error, r.error);
  assert.equal(K.kingAtk(r.court.king, 100), 9000); assert.equal(K.kingDef(r.court.king), 3000);
  assert.equal(K.kingAtk(start.king, 100), 100); assert.equal(K.kingDef(start.king), 1001); // (by level, as before)
  assert.deepEqual(r.court.looks, { title: 'High King of Goblins', weapon: 'Stoneteeth (Mythic maul)', unique: 'Holds the line.', skills: ['War Cry', 'Stone Skin'] }); // (the castle's name was the same: not kept)
  K.applyCourtLooks([r.court]);
  assert.equal(K.CASTLES.goblin.title, 'High King of Goblins');
  K.applyCourtLooks([]);
  assert.equal(K.CASTLES.goblin.title, 'King of Goblins');
  assert.deepEqual(K.CASTLES.goblin.skills, ['War Cry', 'Cleave', 'Iron Hide', 'Call the Warrens']);
  const back = K.editCourt(r.court, { king: { atk: 0, def: '' }, looks: { title: 'King of Goblins' } });
  assert.equal(back.court.king.atk, undefined); assert.equal(back.court.king.def, undefined); assert.equal(back.court.looks.title, undefined);
  assert.match(K.editCourt(start, { looks: { skills: [] } }).error, /skills/);
  assert.match(K.editCourt(start, { looks: { title: '  ' } }).error, /title/);
  assert.match(K.editCourt(start, { refill: true }).error, /not empty/);
  const filled = K.editCourt({ ...start, slainAt: Date.now() - 1000 }, { refill: true });
  assert.equal(filled.court.slainAt, 0);
  // a player King's court words can be changed, not the King
  const crowned = { ...start, king: { name: 'Somebody', level: 1001, npc: false } };
  assert.ok(K.editCourt(crowned, { looks: { weapon: 'A borrowed axe' } }).court);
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
  // everything else on the card: drops, breath, temper, colours and the lair (the server moves its own copy too)
  r = await call(OWNER, '/api/admin/beast', { id: 'dragon_king', breath: 'fire', peaceful: false, colors: { eye: '#00ff00' }, drops: [['star_scale', 1, 9, 9]], lairs: { starthrone: [500, 600] }, def: 4000 });
  assert.equal(r.status, 200, r.error);
  const k2 = r.beasts.find((b) => b.id === 'dragon_king');
  assert.equal(k2.breath, 'fire'); assert.equal(k2.peaceful, false); assert.equal(k2.colors.eye, '#00ff00'); assert.equal(k2.def, 4000); assert.equal(k2.high.def, 4000);
  assert.deepEqual(k2.drops.map((d) => [d.name, d.min, d.max]), [['Star Scale', 9, 9]]);
  assert.deepEqual([k2.lairs[0].x, k2.lairs[0].z, k2.lairs[0].moved], [500, 600, true]);
  assert.deepEqual(B.allLairs().find((L) => L.id === 'starthrone').x, 500);
  const log2 = await db.get("SELECT * FROM admin_log WHERE action = 'change beast' ORDER BY id DESC LIMIT 1");
  assert.match(log2.detail, /breath cosmic → fire/); assert.match(log2.detail, /drops /); assert.match(log2.detail, /DEF by level → 4000/);
  assert.match((await call(OWNER, '/api/admin/beast', { id: 'dragon_king', drops: [['nope', 1, 1, 1]] })).error, /no item/);
  r = await call(OWNER, '/api/admin/beast', { id: 'dragon_king', reset: true });
  assert.equal(r.status, 200, r.error);
  assert.equal(r.beasts.find((b) => b.id === 'dragon_king').changed, false);
  assert.notEqual(B.allLairs().find((L) => L.id === 'starthrone').x, 500); // (back where it was)
  assert.equal((await call(HELPER, '/api/admin/beast', { id: 'dragon_king', lo: 1 })).status, 403);
});

test('the owner changes a Monster King and a player\'s own dragon', { skip }, async () => {
  let r = await call(OWNER, '/api/admin/court', { race: 'dragonewt', king: { level: 1200, str: 2 } });
  assert.equal(r.status, 200, r.error);
  const t = r.thrones.find((x) => x.race === 'dragonewt');
  assert.equal(t.king.level, 1200);
  assert.equal(t.king.str, 2);
  assert.equal((await call(A, '/api/kings')).courts.find((x) => x.race === 'dragonewt').king.level, 1200);
  r = await call(OWNER, '/api/admin/court', { race: 'dragonewt', king: { def: 5000 }, looks: { weapon: 'Ashfang (Mythic greatsword)', skills: ['Flame Breath', 'Tail Lash'] } });
  assert.equal(r.status, 200, r.error);
  const t2 = r.thrones.find((x) => x.race === 'dragonewt');
  assert.equal(t2.weapon, 'Ashfang (Mythic greatsword)'); assert.deepEqual(t2.skills, ['Flame Breath', 'Tail Lash']); assert.equal(t2.king.def, 5000);
  assert.equal((await call(A, '/api/kings')).courts.find((x) => x.race === 'dragonewt').looks.weapon, 'Ashfang (Mythic greatsword)');
  assert.match((await call(OWNER, '/api/admin/court', { race: 'dragonewt', refill: true })).error, /not empty/);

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
