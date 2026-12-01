// The great beasts of the wilds: dragons and wyverns on the high mountains and the volcanoes, and the
// Spirit King in the great lake. Each lives at its own lair (worked out from the land, so every
// player's world has them in the same places) and comes back 10 minutes after it is slain.
//   - Fire Dragons circle the three volcanoes of the Dragon Peaks; Fire Wyverns nest on the peaks
//   - the Frost Dragon keeps the highest ice mountain of Frostreach; Frost Wyverns the ice ridges
//   - the Storm Dragon rules the highest peak of the Stonecrown Highlands; Peak Wyverns the others
//   - the Spirit King rests in the great lake of Mirefall, and leaves you alone unless you strike first
import { sample, toWorld, SECTIONS, VOLCANOES, LAKE, WORLD_BOUNDS } from './world-layout.mjs';
import { monsterHp, monsterAtk } from './game-data.mjs';
import { MOUNTS, BEAST_TAME } from './mounts.mjs';

// shape: what its body is built as (world/beasts.js). breath: what it breathes. len: nose to tail (m)
export const BEASTS = {
  fire_dragon: {
    name: 'Fire Dragon', shape: 'dragon', len: 18, levels: [470, 499], boss: true, breath: 'fire',
    colors: { scales: '#7a1c12', belly: '#d8902a', wing: '#5a140e', horn: '#2a1a14', eye: '#ffd040', spine: '#3a0c08' },
    fly: 24, cruise: 70, circle: 320, notice: 110, range: 420,
    drops: [['dragon_scale', 1, 3, 6], ['dragon_heart', 0.25, 1, 1], ['dragonite', 0.6, 1, 3], ['big_potion', 0.8, 1, 3]],
  },
  storm_dragon: {
    name: 'Storm Dragon', shape: 'dragon', len: 17, levels: [440, 480], boss: true, breath: 'storm',
    colors: { scales: '#2c3e5a', belly: '#9ab0c8', wing: '#1e2a40', horn: '#d8d8e0', eye: '#9ae8ff', spine: '#141c2c' },
    fly: 26, cruise: 75, circle: 300, notice: 110, range: 420,
    drops: [['dragon_scale', 1, 3, 6], ['dragon_heart', 0.25, 1, 1], ['moonstone', 0.6, 1, 3], ['big_potion', 0.8, 1, 3]],
  },
  frost_dragon: {
    name: 'Frost Dragon', shape: 'dragon', len: 17, levels: [460, 490], boss: true, breath: 'frost',
    colors: { scales: '#cfe6f4', belly: '#f4fbff', wing: '#8ab8d8', horn: '#5a7a9a', eye: '#40c8ff', spine: '#7aa8c8' },
    fly: 22, cruise: 65, circle: 300, notice: 110, range: 420,
    drops: [['dragon_scale', 1, 3, 6], ['dragon_heart', 0.25, 1, 1], ['frost_core', 1, 3, 6], ['big_potion', 0.8, 1, 3]],
  },
  fire_wyvern: {
    name: 'Fire Wyvern', shape: 'wyvern', len: 9, levels: [260, 380], breath: 'fire', hpMul: 2.5,
    colors: { scales: '#8a3a18', belly: '#d8a050', wing: '#6a2010', horn: '#3a2418', eye: '#ffb030', spine: '#4a1a0a' },
    fly: 20, cruise: 45, circle: 180, notice: 80, range: 300,
    drops: [['wyvern_fang', 0.9, 1, 2], ['dragon_scale', 0.4, 1, 2], ['big_potion', 0.4, 1, 1]],
  },
  frost_wyvern: {
    name: 'Frost Wyvern', shape: 'wyvern', len: 8.5, levels: [240, 360], breath: 'frost', hpMul: 2.5,
    colors: { scales: '#a8c8dc', belly: '#eef6fa', wing: '#6a98b8', horn: '#4a6a88', eye: '#60d8ff', spine: '#5a88a8' },
    fly: 19, cruise: 40, circle: 170, notice: 80, range: 300,
    drops: [['wyvern_fang', 0.9, 1, 2], ['frost_core', 0.8, 1, 3], ['big_potion', 0.4, 1, 1]],
  },
  peak_wyvern: {
    name: 'Peak Wyvern', shape: 'wyvern', len: 8, levels: [200, 320], hpMul: 2.5,
    colors: { scales: '#5a5248', belly: '#a89a86', wing: '#3e362e', horn: '#e0d8c8', eye: '#e8e040', spine: '#2e2822' },
    fly: 21, cruise: 40, circle: 170, notice: 80, range: 300,
    drops: [['wyvern_fang', 0.9, 1, 2], ['gold_ore', 0.4, 1, 2], ['big_potion', 0.4, 1, 1]],
  },
  // The King of the Wild Dragons: as strong as the Monster Kings (level 1000), with the powers of the
  // stars. He holds the highest peak of the Dragon Peaks and, like the Kings, never strikes first.
  dragon_king: {
    name: 'Astrazhar', title: 'King of the Wild Dragons', shape: 'dragon', cosmic: true, len: 30, levels: [1000, 1000], boss: true, king: true,
    breath: 'cosmic', peaceful: true, hpMul: 12, returns: 24 * 3600,
    colors: { scales: '#1c1440', belly: '#5a4a9a', wing: '#3a1470', horn: '#f0e8ff', eye: '#d8a0ff', spine: '#0c0820' },
    fly: 26, cruise: 55, circle: 200, notice: 260, range: 600,
    drops: [['star_scale', 1, 4, 8], ['cosmic_heart', 1, 1, 1], ['dragon_heart', 1, 1, 2], ['orichalcum', 1, 2, 5], ['big_potion', 1, 3, 6]],
  },
  spirit_king: {
    name: 'Tide Warden', shape: 'spirit', len: 3, height: 14, levels: [499, 499], boss: true, breath: 'water', peaceful: true,
    colors: { body: '#5ad0e8', glow: '#a8f4ff', crown: '#f0e0a0', pearl: '#ffffff' },
    fly: 6, notice: 70, range: 260,
    drops: [['spirit_pearl', 1, 1, 1], ['moonstone', 1, 2, 4], ['big_potion', 1, 2, 4]],
  },
};
export const BEAST_RETURNS = 10 * 60; // seconds until a slain beast's lair has a new one

// ---------- how strong each one is, and the owner's changes (Admin Board, Kings & dragons tab) ----------
// Health and attack are a common monster's of its level (game-data.mjs) times these: a boss dragon or the
// Spirit King has 6 times the health and hits twice as hard, a wyvern its own `hpMul` and 1.5 times.
export const beastHpMul = (b) => b.hpMul ?? (b.boss ? 6 : 1);
export const beastAtkMul = (b) => b.atkMul ?? (b.boss ? 2 : 1.5);
export const beastReturns = (b) => b.returns ?? BEAST_RETURNS; // seconds
// its numbers at a level (`n`: its own nature, data/pets.mjs natureOf; none for the plain middle one).
// The owner may set its health, attack or defence outright (`hp`, `atk`, `def`): then that is its
// number at every level, and only its nature still moves it a little.
export const beastNumbers = (b, level, n = null) => ({
  hp: Math.round((b.hp || monsterHp(level) * beastHpMul(b)) * (n?.hp ?? 1)),
  atk: Math.round((b.atk || monsterAtk(level) * beastAtkMul(b)) * (n?.str ?? 1)),
  def: b.def || 1 + level,
  speed: Math.round(b.fly * (n?.spd ?? 1) * 10) / 10,
});
// What the owner may change, and in what range. A change is kept on the server (world_state
// 'beast_rules', server/adminkings.js) and every open game takes it within seconds (main.js onWorld).
export const BEAST_EDITS = {
  name: { label: 'Name', text: true, max: 40 },
  title: { label: 'Title', text: true, max: 60 },
  lo: { label: 'Lowest level', min: 1, max: 10000 },
  hi: { label: 'Highest level', min: 1, max: 10000 },
  hpMul: { label: 'Health ×', min: 0.1, max: 1000 },
  atkMul: { label: 'Strength ×', min: 0.1, max: 1000 },
  hp: { label: 'HP', min: 0, max: 1e12, whole: true }, // (0: from its level and Health ×)
  atk: { label: 'ATK', min: 0, max: 1e9, whole: true },
  def: { label: 'DEF', min: 0, max: 1e9, whole: true },
  fly: { label: 'Flying speed (m/s)', min: 1, max: 200 },
  cruise: { label: 'Flying height (m)', min: 5, max: 500, whole: true },
  circle: { label: 'Circles its lair at (m)', min: 20, max: 3000, whole: true },
  notice: { label: 'Notices you at (m)', min: 5, max: 3000, whole: true },
  range: { label: 'Chases you up to (m)', min: 30, max: 10000, whole: true },
  size: { label: 'Size ×', min: 0.5, max: 3 },
  returns: { label: 'Comes back after (minutes)', min: 1, max: 30 * 24 * 60, whole: true },
  tame: { label: 'Dragon Bridle holds (%)', min: 0, max: 95, whole: true }, // (0: can never be tamed)
};
// what it may breathe (world/beasts.js makeBreath); 'none' breathes nothing
export const BEAST_BREATHS = ['fire', 'frost', 'storm', 'water', 'cosmic', 'none'];
export const MAX_BEAST_DROPS = 12;
// the numbers each one starts with, so a change can always be undone (BASE: each as it was written)
const BASE = Object.fromEntries(Object.entries(BEASTS).map(([id, b]) => [id, { ...b }]));
const START = Object.fromEntries(Object.entries(BEASTS).map(([id, b]) => [id, {
  name: b.name, title: b.title, levels: [...b.levels], hpMul: b.hpMul, atkMul: b.atkMul, fly: b.fly, returns: b.returns,
  cruise: b.cruise, circle: b.circle, notice: b.notice, range: b.range, len: b.len, height: b.height,
  breath: b.breath, peaceful: !!b.peaceful, colors: { ...b.colors }, drops: b.drops.map((d) => [...d]), tame: Math.round((BEAST_TAME[id] || 0) * 100),
}]));
// Which of the edits fit this one (the Tide Warden rises from the water instead of flying and
// circling; only a dragon or wyvern with a saddle can be tamed; only the King has a title)
const ALWAYS = new Set(['name', 'lo', 'hi', 'hpMul', 'atkMul', 'hp', 'atk', 'def', 'fly', 'size', 'returns']);
export function beastFields(id) {
  const s = START[id];
  if (!s) return [];
  return Object.keys(BEAST_EDITS).filter((k) => ALWAYS.has(k) || (k === 'title' && s.title) || (k === 'tame' && MOUNTS[id]?.beast)
    || (['cruise', 'circle', 'notice', 'range'].includes(k) && s[k] !== undefined));
}
const startOf = (s, k) => (k === 'lo' ? s.levels[0] : k === 'hi' ? s.levels[1] : k === 'hpMul' ? beastHpMul(s) : k === 'atkMul' ? beastAtkMul(s)
  : k === 'returns' ? Math.round(beastReturns(s) / 60) : k === 'size' ? 1 : k === 'hp' || k === 'atk' || k === 'def' ? 0 : s[k]);
const HEX = /^#[0-9a-f]{6}$/i;
const sameDrops = (a, b) => a.length === b.length && a.every((d, i) => d.every((v, j) => v === b[i][j]));
// A change sent by the board, checked (only what differs from the start is kept). `items`: every item
// there is (data/items.mjs ITEMS), for the drops. Returns { rule } or { error }.
//   { name, title, lo, hi, hpMul, atkMul, hp, atk, def, fly, cruise, circle, notice, range, size, returns, tame,
//     breath, peaceful, colors: { part: '#rrggbb' }, drops: [[item, chance 0-1, min, max]], lairs: { lairId: [x, z] } }
export function cleanBeastRule(id, body = {}, items = {}) {
  const s = START[id];
  if (!s) return { error: 'There is no such beast.' };
  const rule = {};
  for (const k of beastFields(id)) {
    const f = BEAST_EDITS[k], v = body[k];
    if (v == null || v === '') continue;
    if (f.text) {
      const t = String(v).trim().slice(0, f.max);
      if (!t) return { error: `${f.label} can't be empty.` };
      if (t !== (s[k] || '')) rule[k] = t;
      continue;
    }
    const n = Number(v);
    if (!Number.isFinite(n) || n < f.min || n > f.max) return { error: `${f.label} must be ${f.min} to ${f.max}.` };
    const r = f.whole || k === 'lo' || k === 'hi' ? Math.round(n) : Math.round(n * 100) / 100;
    if (r !== startOf(s, k)) rule[k] = r;
  }
  const lo = rule.lo ?? s.levels[0], hi = rule.hi ?? s.levels[1];
  if (lo > hi) return { error: 'The lowest level must not be above the highest.' };
  if (body.breath != null && body.breath !== '') {
    const b = String(body.breath);
    if (!BEAST_BREATHS.includes(b)) return { error: 'It can\'t breathe that.' };
    if (b !== (s.breath || 'none')) rule.breath = b;
  }
  // (the Tide Warden always leaves you alone until you strike first: see creatures.js stepSpirit)
  if (body.peaceful != null && BEASTS[id].shape !== 'spirit' && !!body.peaceful !== s.peaceful) rule.peaceful = !!body.peaceful;
  if (body.colors && typeof body.colors === 'object') {
    for (const [part, c] of Object.entries(body.colors)) {
      if (!(part in s.colors)) return { error: 'It has no such part to colour.' };
      if (!HEX.test(String(c))) return { error: 'A colour must look like #a1b2c3.' };
      if (String(c).toLowerCase() !== s.colors[part].toLowerCase()) (rule.colors ||= {})[part] = String(c).toLowerCase();
    }
  }
  if (Array.isArray(body.drops)) {
    if (body.drops.length > MAX_BEAST_DROPS) return { error: `At most ${MAX_BEAST_DROPS} drops.` };
    const drops = [];
    for (const d of body.drops) {
      const [item, chance, min, max] = Array.isArray(d) ? d : [];
      if (!items[item]) return { error: `There is no item "${item}".` };
      const c = Number(chance), a = Number(min), b = Number(max);
      if (!Number.isFinite(c) || c <= 0 || c > 1) return { error: 'A drop\'s chance must be above 0% and at most 100%.' };
      if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b < a || b > 999) return { error: 'A drop\'s amount must be 1 to 999, the most at least the fewest.' };
      drops.push([item, Math.round(c * 1000) / 1000, a, b]);
    }
    if (!sameDrops(drops, s.drops)) rule.drops = drops;
  }
  if (body.lairs && typeof body.lairs === 'object') {
    const mine = allLairs().filter((L) => L.kind === id);
    for (const [lairId, at] of Object.entries(body.lairs)) {
      const L = mine.find((q) => q.id === lairId);
      if (!L) return { error: 'It has no such lair.' };
      const [x, z] = (Array.isArray(at) ? at : []).map((v) => Math.round(Number(v)));
      if (!Number.isFinite(x) || !Number.isFinite(z) || x < WORLD_BOUNDS.minX || x > WORLD_BOUNDS.maxX || z < WORLD_BOUNDS.minZ || z > WORLD_BOUNDS.maxZ) return { error: 'That lair would be off the edge of the world.' };
      const home = L.start || L;
      if (Math.round(home.x) !== x || Math.round(home.z) !== z) (rule.lairs ||= {})[lairId] = [x, z];
    }
  }
  return { rule };
}
// One beast as it is with these changes (a copy; the start is never touched)
export function beastWith(id, rule = {}) {
  const s = START[id], size = rule.size ?? 1;
  const out = {
    ...BASE[id], ...s, levels: [rule.lo ?? s.levels[0], rule.hi ?? s.levels[1]], colors: { ...s.colors, ...rule.colors }, drops: rule.drops || s.drops,
    breath: rule.breath ? (rule.breath === 'none' ? undefined : rule.breath) : s.breath, peaceful: rule.peaceful ?? s.peaceful, tame: rule.tame ?? s.tame,
    len: s.len && s.len * size, height: s.height && s.height * size, size,
  };
  for (const k of ['name', 'title', 'hpMul', 'atkMul', 'hp', 'atk', 'def', 'fly', 'cruise', 'circle', 'notice', 'range']) if (rule[k] != null) out[k] = rule[k];
  if (rule.returns != null) out.returns = rule.returns * 60;
  return out;
}
// The game: every beast as the owner has set it ({ id: rule }; a beast left out is back to its start).
// Changes BEASTS itself (and BEAST_TAME, and where the lairs are), so the bodies, tags, radar, map
// and everything else that reads them agree.
const KEYS = ['name', 'title', 'levels', 'hpMul', 'atkMul', 'hp', 'atk', 'def', 'fly', 'cruise', 'circle', 'notice', 'range', 'len', 'height', 'returns', 'breath', 'peaceful', 'colors', 'drops'];
export function applyBeastRules(rules = {}) {
  for (const id of Object.keys(BEASTS)) {
    const w = beastWith(id, rules[id] || {}), b = BEASTS[id];
    for (const k of KEYS) { if (w[k] === undefined || (k === 'peaceful' && !w[k])) delete b[k]; else b[k] = w[k]; }
    if (w.tame) BEAST_TAME[id] = w.tame / 100; else delete BEAST_TAME[id];
  }
  moved = {};
  for (const r of Object.values(rules)) Object.assign(moved, r.lairs);
  for (const list of found.values()) for (const L of list) placeLair(L);
}

// ---------- the lairs ----------
// Each group is found when you first come near its land (a quick look over the heights there).
const tmp = {};
const h = (x, z) => sample(x, z, tmp).h;
// the highest points of a section, at least `apart` metres from each other (and from `avoid`)
function peaks(sectionName, n, apart, { minH = 0, avoid = [] } = {}) {
  const sec = SECTIONS.find((s) => s.name === sectionName);
  const c = toWorld(sec.px, sec.py), R = sec.r * 400, step = 1500;
  const all = [];
  for (let x = c.x - R; x <= c.x + R; x += step) {
    for (let z = c.z - R; z <= c.z + R; z += step) {
      const s = sample(x, z, tmp);
      if (s.region === sec.region && s.h > minH && s.h > s.water + 5) all.push([s.h, x, z]);
    }
  }
  all.sort((a, b) => b[0] - a[0]);
  const out = [];
  for (const [, x0, z0] of all) {
    if (out.length >= n) break;
    // climb to the very top nearby
    let x = x0, z = z0, best = h(x, z);
    for (const d of [600, 300, 150, 60, 25]) {
      for (let moved = true, k = 0; moved && k < 8; k++) {
        moved = false;
        for (const [dx, dz] of [[d, 0], [-d, 0], [0, d], [0, -d]]) { const v = h(x + dx, z + dz); if (v > best) { best = v; x += dx; z += dz; moved = true; } }
      }
    }
    if ([...out, ...avoid].some((p) => Math.hypot(p.x - x, p.z - z) < apart)) continue;
    out.push({ x, z, top: best });
  }
  return out.sort((a, b) => b.top - a.top); // (the very highest first)
}

// the great lake's still water near its eastern shore, where the Spirit King rests
function lakeSpot() {
  const c = toWorld(LAKE.x, LAKE.y);
  let x = c.x;
  // (past the temple's island in the middle, out to where the water grows shallow)
  for (let d = 2000; d < 40000; d += 50) { const v = h(c.x + d, c.z); if (v > -1.6) break; x = c.x + d; }
  return { x, z: c.z };
}

const GROUPS = [
  // (`at`: the map circle, in map pixels, that holds all of a group's lairs)
  { at: { px: 800, py: 120, r: 130 }, make: () => VOLCANOES.map(([px, py], i) => ({ id: `volcano${i}`, kind: 'fire_dragon', ...toWorld(px, py) })) },
  {
    at: { px: 800, py: 120, r: 290 },
    make: () => {
      // (well away from the volcanoes, which are the dragons')
      const avoid = VOLCANOES.map(([px, py]) => toWorld(px, py));
      const far = (p) => avoid.every((v) => Math.hypot(v.x - p.x, v.z - p.z) > 7000);
      // (the very highest of them all is the Star Throne of Astrazhar, the King of the Wild Dragons)
      const all = [...peaks('Ashen Spires', 4, 9000, { minH: 900 }), ...peaks('Emberwild', 3, 9000, { minH: 900 }), ...peaks('Cinder Steppe', 2, 9000, { minH: 900 })].filter(far);
      const top = all.reduce((a, b) => (b.top > a.top ? b : a));
      return [{ id: 'starthrone', kind: 'dragon_king', x: top.x, z: top.z, top: top.top },
        ...all.filter((p) => p !== top).map((p, i) => ({ id: `firepeak${i}`, kind: 'fire_wyvern', x: p.x, z: p.z }))];
    },
  },
  {
    at: { px: 240, py: 110, r: 150 },
    make: () => peaks('Whiteveil Icefield', 5, 10000, { minH: 300 }).map((p, i) => ({ id: `ice${i}`, kind: i === 0 ? 'frost_dragon' : 'frost_wyvern', x: p.x, z: p.z })),
  },
  {
    at: { px: 1010, py: 440, r: 110 },
    make: () => peaks('Stonecrown Highlands', 6, 9000, { minH: 1000 }).map((p, i) => ({ id: `stone${i}`, kind: i === 0 ? 'storm_dragon' : 'peak_wyvern', x: p.x, z: p.z })),
  },
  { at: { px: LAKE.x, py: LAKE.y, r: LAKE.r * 1.6 }, make: () => [{ id: 'spiritlake', kind: 'spirit_king', ...lakeSpot() }] },
];
const found = new Map(); // group index -> its lairs
// Lairs the owner moved on the Admin Board (lair id -> [x, z], from applyBeastRules). A lair keeps
// where it was first found in `start`, and stays the same object, so the beast living there keeps it.
let moved = {};
function placeLair(L) {
  L.start ||= { x: L.x, z: L.z };
  const at = moved[L.id];
  L.x = at ? at[0] : L.start.x; L.z = at ? at[1] : L.start.z;
  if (at) L.moved = true; else delete L.moved;
}
const find = (i) => { if (!found.has(i)) { const list = GROUPS[i].make(); list.forEach(placeLair); found.set(i, list); } return found.get(i); };

// The lairs within `r` metres of (x, z)
export function lairsNear(x, z, r) {
  // (a moved lair may be far from its own group's land, so then every lair is looked at)
  if (Object.keys(moved).length) return allLairs().filter((L) => Math.hypot(L.x - x, L.z - z) < r);
  const out = [];
  GROUPS.forEach((g, i) => {
    const c = toWorld(g.at.px, g.at.py);
    if (Math.hypot(c.x - x, c.z - z) > g.at.r * 400 + r + 2000) return;
    for (const L of find(i)) if (Math.hypot(L.x - x, L.z - z) < r) out.push(L);
  });
  return out;
}
// every lair (worked out now if not yet), for the map and for testing
export function allLairs() {
  return GROUPS.flatMap((g, i) => find(i));
}
