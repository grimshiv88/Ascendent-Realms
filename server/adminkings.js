// The Admin Board's "Kings & dragons" tab: the owner sees every crown and every dragon, and changes them.
//   - the Kings of the classes: one for the players and one for the monsters in each class, the one who
//     is number 1 in the class (level, then EXP) once above level 1000 (until then, who leads)
//   - the six Monster Kings' thrones: the King (an NPC or a player), the Overlords, the castle
//   - the great beasts: the King of the Wild Dragons, the dragons, wyverns and the Spirit King, with
//     what each one's level, health, strength and speed are, and where its lairs are
//   - every dragon, wyvern and hatchling a player owns, with its level, health and strength
// Changes to the beasts are kept in world_state 'beast_rules' and reach every open game within seconds
// (gifts.forGame -> main.js onWorld); a changed throne reaches the castle within a minute. Each change
// is written in the admin log.
const db = require('./db');
const characters = require('./characters');
const K = require('../public/js/data/kings.mjs');
const B = require('../public/js/data/beasts.mjs');
const G = require('../public/js/data/game-data.mjs');
const { ITEMS } = require('../public/js/data/items.mjs');
const { MOUNTS, BEAST_TAME } = require('../public/js/data/mounts.mjs');
const PETS = require('../public/js/data/pets.mjs');
const { REGIONS, sample } = require('../public/js/data/world-layout.mjs');

const RULES = 'beast_rules';
const int = (v, min, max) => { const n = Number(v); return Number.isInteger(n) && n >= min && n <= max ? n : null; };
const land = Object.fromEntries(REGIONS.map((r) => [r.id, r.name]));
const landAt = (x, z) => land[sample(x, z, {}).region] || '';
const spot = (x, z) => ({ x: Math.round(x), z: Math.round(z), land: landAt(x, z) });

// ---------- the beasts' rules ----------
// (the server keeps its own copy of the beasts as the owner set them too, so a moved lair is where
//  an Artifact's guardian is looked for: artifacts.js atGuard)
let appliedAt = 0;
async function beastRules() {
  const row = await db.get('SELECT data FROM world_state WHERE key = ?', RULES);
  const r = row ? JSON.parse(row.data) : { at: 0, rules: {} };
  if (r.at !== appliedAt) { appliedAt = r.at; B.applyBeastRules(r.rules); }
  return r;
}
// what the game is sent with each chat check (null while nothing was ever changed)
async function forGame() {
  const r = await beastRules();
  return r.at ? r : null;
}

// ---------- the Kings of the classes ----------
async function classKings() {
  const rows = await db.all(`SELECT c.account_id AS id, a.username, c.data::jsonb ->> 'name' AS name, c.data::jsonb ->> 'race' AS race, c.data::jsonb ->> 'cls' AS cls,
      (c.data::jsonb ->> 'level')::numeric AS level, (c.data::jsonb ->> 'exp')::numeric AS exp
    FROM characters c JOIN accounts a ON a.id = c.account_id`);
  const best = {}; // `${side}:${cls}` -> the leader
  for (const r of rows) {
    const side = G.RACES[r.race]?.side;
    if (!side || !G.CLASSES[r.cls] || r.cls === 'child') continue;
    const p = { id: r.id, username: r.username, name: r.name, race: r.race, cls: r.cls, level: Number(r.level) || 1, exp: Number(r.exp) || 0 };
    const k = `${side}:${r.cls}`;
    if (!best[k] || p.level > best[k].level || (p.level === best[k].level && p.exp > best[k].exp)) best[k] = p;
  }
  // the leaders' full records (their stats, health and where they are), read once each
  const ids = [...new Set(Object.values(best).map((p) => p.id))];
  const full = {};
  for (const id of ids) full[id] = await characters.load(id);
  const tuning = await characters.tuning();
  const show = (p) => {
    if (!p) return null;
    const c = full[p.id] || {};
    const d = G.derivedStats(c.stats || {}, p.level, c.trained || {}, c.extraHp || 0);
    const maxHp = Math.round(d.hp - G.TUNING.hpBase - p.level * G.TUNING.hpPerLevel + tuning.hpBase + p.level * tuning.hpPerLevel); // (with the board's own Health numbers)
    return {
      ...p, king: p.level > K.KING_LEVEL, stats: c.stats || {}, hp: Math.min(c.hp ?? maxHp, maxHp), maxHp, atk: d.atk, matk: d.matk, def: d.def,
      unspent: c.unspentPoints || 0, where: c.location && Number.isFinite(c.location.x) ? spot(c.location.x, c.location.z) : null,
    };
  };
  return Object.keys(G.CLASSES).filter((cls) => cls !== 'child').map((cls) => ({
    cls, name: G.CLASSES[cls].name, player: show(best[`player:${cls}`]), monster: show(best[`monster:${cls}`]),
  }));
}

// ---------- the Monster Kings' thrones ----------
const courtRow = async (race) => {
  const row = await db.get('SELECT data FROM courts WHERE race = ?', race);
  return row ? JSON.parse(row.data) : K.startingCourt(race);
};
async function thrones(now = Date.now()) {
  const out = [];
  for (const race of Object.keys(K.CASTLES)) {
    const c = await courtRow(race), C = K.CASTLES[race], at = K.castleOf(race);
    const empty = c.king.npc && now - (c.slainAt || 0) < K.KING_RETURNS_MS;
    // a player King: their account, to open their card
    const player = !c.king.npc ? await db.get("SELECT account_id AS id FROM characters WHERE data::jsonb ->> 'name' = ?", c.king.name) : null;
    out.push({
      race, title: C.title, castle: C.castle, weapon: C.weapon, unique: C.unique, skills: C.skills,
      king: { ...c.king, maxHp: c.king.npc ? K.kingMaxHp(c.king) : null, str: K.kingStrength(c.king), atk: Math.round(G.monsterAtk(c.king.level || K.KING_LEVEL) * 2 * K.kingStrength(c.king)), def: 1 + (c.king.level || K.KING_LEVEL), id: player?.id || null },
      overlords: c.overlords, empty, backAt: empty ? (c.slainAt || 0) + K.KING_RETURNS_MS : 0,
      challenge: c.challenge && !c.challenge.settled ? c.challenge : null,
      where: at ? spot(at.x, at.z) : null,
    });
  }
  return out;
}

// ---------- the great beasts ----------
let lairCache = null;
const lairs = () => (lairCache ||= B.allLairs());
function beasts(rules) {
  return Object.keys(B.BEASTS).map((id) => {
    const rule = rules[id] || {}, b = B.beastWith(id, rule), s = B.beastWith(id);
    const [lo, hi] = b.levels;
    const at = (lv) => B.beastNumbers(b, lv);
    return {
      id, name: b.name, title: b.title || null, king: !!b.king, shape: b.shape, breath: b.breath || null, peaceful: !!b.peaceful, spirit: b.shape === 'spirit',
      levels: [lo, hi], hpMul: B.beastHpMul(b), atkMul: B.beastAtkMul(b), hp: b.hp || 0, atk: b.atk || 0, def: b.def || 0,
      fly: b.fly, cruise: b.cruise ?? null, circle: b.circle ?? null, notice: b.notice ?? null, range: b.range ?? null, size: b.size,
      returns: Math.round(B.beastReturns(b) / 60), fields: B.beastFields(id),
      low: at(lo), high: at(hi), changed: !!rules[id], tame: b.tame || 0, tameable: !!MOUNTS[id]?.beast,
      colors: b.colors, startColors: s.colors,
      drops: b.drops.map(([item, chance, min, max]) => ({ item, name: ITEMS[item]?.name || item, chance, min, max })),
      lairs: lairs().filter((L) => L.kind === id).map((L) => { const m = rule.lairs?.[L.id], h = L.start || L; return { id: L.id, ...spot(m ? m[0] : h.x, m ? m[1] : h.z), moved: !!m, start: spot(h.x, h.z) }; }),
    };
  });
}
// every item a beast may drop (for the board's list), by name
let itemList = null;
const items = () => (itemList ||= Object.entries(ITEMS).map(([id, it]) => ({ id, name: it.name })).sort((a, b) => a.name.localeCompare(b.name)));

// ---------- the dragons players own ----------
async function ownedDragons() {
  const rows = await db.all(`SELECT c.account_id AS id, a.username, c.data FROM characters c JOIN accounts a ON a.id = c.account_id
    WHERE c.data LIKE '%"tamed\\_%' OR c.data LIKE '%"hatchling\\_%'`);
  const out = [];
  for (const r of rows) {
    const c = JSON.parse(r.data);
    for (const s of c.inventory || []) {
      const it = ITEMS[s.id];
      if (!it) continue;
      if (it.hatchling) { out.push({ owner: r.username, ownerId: r.id, character: c.name, item: s.id, name: it.name, young: true, n: s.n || 1 }); continue; }
      if (it.kind !== 'mount' || !MOUNTS[it.mount]?.beast) continue;
      const pet = PETS.petOf({ pets: { ...(c.pets || {}) } }, s.id);
      const st = PETS.petStats(s.id, pet);
      const out1 = c.mount?.item === s.id && Number.isFinite(c.mount.x) ? spot(c.mount.x, c.mount.z) : null;
      out.push({
        owner: r.username, ownerId: r.id, character: c.name, item: s.id, name: c.petNames?.[s.id] || it.name, kind: B.BEASTS[it.mount]?.name || it.name,
        level: pet.level, exp: pet.exp, hp: pet.hp ?? st.maxHp, maxHp: st.maxHp, atk: st.atk, def: st.def, speed: st.speed,
        nature: PETS.natureWords(st.nature) || 'ordinary', skills: pet.skills.map((k) => PETS.PET_SKILLS[k]?.name || k), order: PETS.ORDERS[pet.order]?.name || pet.order,
        where: out1 ? `out at X ${out1.x}, Z ${out1.z}` : pet.at === 'home' ? 'at home' : pet.at?.label ? `at ${pet.at.label}` : 'with them',
      });
    }
  }
  return out.sort((a, b) => (b.level || 0) - (a.level || 0) || a.owner.localeCompare(b.owner));
}

// GET /api/admin/kingsdragons
async function board() {
  const r = await beastRules();
  return { classKings: await classKings(), thrones: await thrones(), beasts: beasts(r.rules), items: items(), breaths: B.BEAST_BREATHS, owned: await ownedDragons(), kingLevel: K.KING_LEVEL, revive: await require('./gifts').lastRevive() };
}

// POST /api/admin/beast { id, reset } or { id, ...everything data/beasts.mjs cleanBeastRule takes }
async function setBeast(body = {}, me) {
  const id = String(body.id || '');
  if (!B.BEASTS[id]) return { error: 'There is no such beast.' };
  const all = await beastRules();
  let said;
  if (body.reset) {
    if (!all.rules[id]) return { error: 'It already has its starting numbers.' };
    delete all.rules[id];
    said = 'back to its starting numbers';
  } else {
    const { rule, error } = B.cleanBeastRule(id, body, ITEMS);
    if (error) return { error };
    const was = B.beastWith(id, all.rules[id] || {}), now = B.beastWith(id, rule);
    const diff = [];
    const cmp = (what, a, b) => { if (String(a) !== String(b)) diff.push(`${what} ${a} → ${b}`); };
    cmp('name', was.name, now.name); if (was.title) cmp('title', was.title, now.title);
    cmp('levels', was.levels.join('-'), now.levels.join('-')); cmp('health ×', B.beastHpMul(was), B.beastHpMul(now)); cmp('strength ×', B.beastAtkMul(was), B.beastAtkMul(now));
    cmp('HP', was.hp || 'by level', now.hp || 'by level'); cmp('ATK', was.atk || 'by level', now.atk || 'by level'); cmp('DEF', was.def || 'by level', now.def || 'by level');
    cmp('speed', was.fly, now.fly); cmp('flying height', was.cruise, now.cruise); cmp('circles at', was.circle, now.circle); cmp('notices at', was.notice, now.notice); cmp('chases up to', was.range, now.range);
    cmp('size ×', was.size, now.size); cmp('comes back after (min)', Math.round(B.beastReturns(was) / 60), Math.round(B.beastReturns(now) / 60));
    cmp('breath', was.breath || 'none', now.breath || 'none'); cmp('never strikes first', !!was.peaceful, !!now.peaceful); cmp('Dragon Bridle %', was.tame, now.tame);
    cmp('colours', Object.values(was.colors).join(' '), Object.values(now.colors).join(' '));
    const dropWords = (x) => x.drops.map(([i, c, a, b]) => `${ITEMS[i]?.name || i} ${a}-${b} ${Math.round(c * 100)}%`).join(', ');
    cmp('drops', dropWords(was), dropWords(now));
    cmp('lairs', JSON.stringify(all.rules[id]?.lairs || {}), JSON.stringify(rule.lairs || {}));
    if (!diff.length) return { error: 'Nothing to change.' };
    said = diff.join(', ');
    if (Object.keys(rule).length) all.rules[id] = rule; else delete all.rules[id];
  }
  all.at = Date.now();
  await db.run('INSERT INTO world_state (key, data) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET data = excluded.data', RULES, JSON.stringify(all));
  appliedAt = all.at; B.applyBeastRules(all.rules);
  await require('./admin').log(me, 'change beast', B.beastWith(id).name, said);
  return { ok: true, ...(await board()) };
}

// POST /api/admin/court { race, king: { name, level, hp, str }, overlords: [{ name, level }] }
async function setCourt(body = {}, me) {
  const race = String(body.race || '');
  if (!K.CASTLES[race]) return { error: 'There is no such King.' };
  const r = K.editCourt(await courtRow(race), body);
  if (r.error) return r;
  await db.run('INSERT INTO courts (race, data) VALUES (?, ?) ON CONFLICT(race) DO UPDATE SET data = excluded.data', race, JSON.stringify(r.court));
  await require('./admin').log(me, 'change throne', K.CASTLES[race].title, r.said.join(', '));
  return { ok: true, ...(await board()) };
}

// POST /api/admin/dragon { id (account), item, level, exp, heal, name }: one of a player's own dragons or wyverns.
// Their open game takes it at once (as any change on their card).
async function setDragon(body = {}, me) {
  const item = String(body.item || '');
  if (ITEMS[item]?.kind !== 'mount' || !MOUNTS[ITEMS[item].mount]?.beast) return { error: 'That is not a dragon or a wyvern.' };
  const admin = require('./admin');
  const said = [];
  const r = await admin.editCharacter(body.id, (c) => {
    if (!(c.inventory || []).some((s) => s.id === item)) return { error: 'They don\'t own that one.' };
    const pet = PETS.petOf(c, item);
    if (body.level != null) {
      const v = int(body.level, 1, PETS.PET_MAX_LEVEL);
      if (v === null) return { error: `Its level is 1 to ${PETS.PET_MAX_LEVEL}.` };
      if (v !== pet.level) { said.push(`level ${pet.level} → ${v}`); pet.level = v; pet.hp = null; }
    }
    if (body.exp != null) {
      const v = int(body.exp, 0, 1e12);
      if (v === null) return { error: 'Bad EXP.' };
      if (v !== pet.exp) { said.push(`EXP ${pet.exp} → ${v}`); pet.exp = v; }
    }
    if (body.name != null) {
      const v = String(body.name).trim().slice(0, 24);
      const was = c.petNames?.[item] || '';
      if (v !== was) { c.petNames ||= {}; if (v) c.petNames[item] = v; else delete c.petNames[item]; said.push(v ? `named ${v}` : 'name taken off'); }
    }
    if (body.heal && pet.hp != null) { pet.hp = null; said.push('healed to full'); }
    if (!said.length) return { error: 'Nothing to change.' };
    return { said: `${ITEMS[item].name}: ${said.join(', ')}` };
  });
  if (r.error) return r;
  await admin.log(me, 'change dragon', r.acc.username, r.said);
  return { ok: true, ...(await board()) };
}

module.exports = { board, setBeast, setCourt, setDragon, forGame, beastRules };
