// Monsters carry weapons too, by the same level rule as players (items.mjs gearLevel): a monster
// only ever holds a weapon a player of its level could hold, and a stronger monster holds a better
// one. A goblin near town swings a bone club or a crude knife, a Goblin Lord an iron or steel
// blade, an Overlord or King a Legendary one. Only bodies with hands and two legs hold one (see
// creatures.js); slimes, serpents, wisps, beasts and animals keep their claws and teeth.
// The pick comes from the monster's seed, so every player sees the same weapon in its hand.
import { ITEMS, RANK, gearLevel } from './items.mjs';

// weapons a monster can swing in close (no bows or magic staffs: monsters don't shoot or cast)
const HELD = new Set(['sword', 'dagger', 'axe', 'mace', 'club', 'spear']);
export const MOB_WEAPONS = Object.entries(ITEMS)
  .filter(([, it]) => it.kind === 'weapon' && HELD.has(it.type) && !it.artifact && (it.rank || 0) < RANK.MYTHIC)
  .map(([id, it]) => ({ id, lv: gearLevel(it), beast: !!it.beast }))
  .sort((a, b) => a.lv - b.lv);

export const ARMED_CHANCE = 0.75; // a common monster; bosses, chiefs and royals are always armed
const TOP_COMMON = 6, TOP_STRONG = 4; // it picks among the best this many weapons it may hold

// a small seeded random (the same numbers on every screen)
function rng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (text) => { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return h; };

// The weapon (item id) a monster of this kind and level holds, or null for bare hands.
// `strong`: a boss, a chief (stage 2 and up) or a royal, which always carries one of the best.
export function mobWeapon(kindId, level, seed, strong = false) {
  const r = rng(hash(`${kindId}|${level}|${seed | 0}`));
  if (!strong && r() >= ARMED_CHANCE) return null;
  const may = MOB_WEAPONS.filter((w) => w.lv <= level);
  if (!may.length) return null;
  const top = may.slice(-(strong ? TOP_STRONG : TOP_COMMON));
  // monster-made weapons (bone clubs, fang knives, cleavers) are what monsters mostly carry
  const pool = top.flatMap((w) => (w.beast ? [w, w] : [w]));
  return pool[Math.floor(r() * pool.length)].id;
}

// How much harder it hits for its weapon: half the weapon's power, never more than a quarter of
// its own attack, so a monster at your level still needs as many hits to beat you as before
// (balance rule: 5+ hits) give or take one.
export function armedAtk(atk, id) {
  const p = ITEMS[id]?.power || 0;
  return atk + Math.min(Math.round(p / 2), Math.round(atk / 4));
}

// The chance its weapon drops when it falls: rarer weapons drop less often (Basic 8% ... Celestial 0.5%)
const DROP = [0.08, 0.07, 0.05, 0.04, 0.035, 0.025, 0.02, 0.014, 0.01, 0.005];
export const weaponDropChance = (id, boss = false) => Math.min(0.25, (DROP[ITEMS[id]?.rank || 0] ?? 0) * (boss ? 2 : 1));
