// World bosses: great foes that sleep under a seal at their lairs and need 10 to 30 players to beat.
// The server holds the one true boss (its health, phase and who has hit it); each player's game
// draws its own copy at the lair and sends its blows to the server (see world/worldbosses.js).
//
//   sleeping  the seal holds until MIN_FIGHTERS players stand within SEAL_R of it
//   awake     the fight: its health is shared by everyone, it changes phase as it weakens, it is
//             enraged after RAGE_MS, and if it still stands after FLEE_MS it breaks free and leaves
//   slain     everyone who did their part gets EXP, coins and loot by how much they did; it rises
//             again after its `back` hours
//   fled      nobody gets anything; it is back under its seal after FLED_BACK_MS
// Every player in the realm hears when one rises, when its fight begins, and when it falls or flees.
// These rules run on the server (server/worldbosses.js) and in the preview (api.js) alike.
import { toWorld, sample, PLACES } from './world-layout.mjs';
import { killExp } from './game-data.mjs';

export const MIN_FIGHTERS = 10;
export const MAX_FIGHTERS = 30;
export const SEAL_R = 120;        // players this close to a sleeping boss count towards breaking its seal
export const FIGHT_R = 320;       // blows are only taken from players this close
export const SEEN_R = 450;        // your game draws the boss while you are this close
export const RAGE_MS = 15 * 60 * 1000;
export const FLEE_MS = 20 * 60 * 1000;
export const FLED_BACK_MS = 60 * 60 * 1000;
export const SHIELD_MS = 6000;    // between phases it shields itself and calls its followers
export const MIN_SHARE = 0.005;   // the least share of its health a fighter must take to earn anything
const HP_PER_FIGHTER = 80;        // its health is this many of a common monster of its level for each fighter
const HIT_RATE = 4;               // the most one fighter can take off it each second, in common monsters' health
const OWED_MS = 7 * 24 * 3600 * 1000; // a reward not taken yet (the player was away) waits this long

const commonHp = (level) => 8 + level * 3.5; // (a common monster's health at a level: see world/creatures.js)

// The phases, by the share of health left. `atk` and `speed` multiply its own; `adds` are the
// followers it calls when the phase begins; `slam` is how often (seconds) it brings its fists down
// round itself (roll away, or be hit hard).
export const PHASES = [
  { at: 1, name: 'Awakened', atk: 1, speed: 1, adds: 0, slam: 0 },
  { at: 0.7, name: 'Fury', atk: 1.3, speed: 1.15, adds: 4, slam: 14, text: 'roars and calls its followers!' },
  { at: 0.4, name: 'Last Stand', atk: 1.6, speed: 1.3, adds: 6, slam: 9, text: 'bleeds and grows desperate: it strikes harder and faster!' },
];
export const RAGE = { name: 'Enraged', atk: 3, speed: 1.5, slam: 5 };
export const SLAM_R = 9;      // metres round it (more for the bigger ones: see world/worldbosses.js)
export const SLAM_WARN = 1.6; // seconds between the warning and the blow
export const phaseAt = (frac) => { let p = 0; PHASES.forEach((ph, i) => { if (frac <= ph.at) p = i; }); return p; };

// `kind`: its body (world/creatures.js KINDS); `size`: how much bigger than a normal boss;
// `near`, `off`: its lair, in map pixels from a place (`where`: what to call the spot, if not that place); `back`: hours until it rises again after
// being slain; `minLevel`: the weakest who can hurt it; `prize`: its own drop (data/items.mjs), always
// to the one who did most, and a chance for the rest; `loot`: [item, chance, fewest, most] for each fighter
export const WORLD_BOSSES = {
  gorrath: {
    name: 'Gorrath the Goblin Tyrant', kind: 'emperor', size: 1.6, level: 120, minLevel: 50, near: 'central', off: [16, 8], back: 6,
    adds: ['goblinlord', 'chieftain'], prize: 'tyrant_tusk',
    loot: [['big_potion', 0.8, 1, 3], ['iron_ore', 0.6, 3, 8], ['knight_blade', 0.12, 1, 1], ['moonstone', 0.15, 1, 1]],
    lore: 'A goblin who would not stop growing. He sleeps under a seal of old stones east of Central City.',
  },
  velsarra: {
    name: "Vel'Sarra, Mother of Serpents", kind: 'serpent', size: 2.6, level: 260, minLevel: 120, near: 'marsh', off: [30, -26], back: 8,
    adds: ['serpent', 'lizard'], prize: 'serpent_mother_scale',
    loot: [['big_potion', 0.9, 2, 4], ['serpent_fang', 0.9, 2, 5], ['moonstone', 0.3, 1, 2], ['dragonite', 0.15, 1, 1]],
    lore: 'The first of the swamp serpents, coiled asleep in the reeds north-east of the Lizardman Marsh.',
  },
  rimeheart: {
    name: 'Rimeheart, the Frozen Colossus', kind: 'frostslime', size: 3, level: 420, minLevel: 200, near: 'central', off: [-540, -380], where: 'the Whiteveil Icefield', back: 12,
    adds: ['frostslime'], prize: 'rime_core',
    loot: [['big_potion', 1, 2, 5], ['frost_core', 1, 3, 6], ['moonstone', 0.4, 1, 3], ['diamond', 0.12, 1, 1]],
    lore: 'A slime that swallowed a glacier, sealed in the Whiteveil Icefield of the far north-west.',
  },
  ashkarr: {
    name: 'Ashkarr, the Cinder Titan', kind: 'floorboss_dragonewt', size: 2, level: 700, minLevel: 350, near: 'emberfall', off: [-40, 34], back: 24,
    adds: ['drake'], prize: 'titan_ember',
    loot: [['big_potion', 1, 3, 6], ['dragonite', 0.7, 1, 3], ['moonstone', 0.5, 1, 3], ['orichalcum', 0.12, 1, 1]],
    lore: 'A dragonewt giant of the old fire, chained in stone below Emberfall.',
  },
};

// Where each one's lair is: the nearest dry, gentle ground to its map spot (worked out once)
const lairs = new Map();
export function lairOf(id) {
  if (lairs.has(id)) return lairs.get(id);
  const b = WORLD_BOSSES[id];
  if (!b) return null;
  const p = PLACES.find((q) => q.id === b.near);
  const c = toWorld(p.px + b.off[0], p.py + b.off[1]);
  const s = {}, ok = (x, z) => {
    const h = sample(x, z, s).h;
    if (h < s.water + 1.5) return false;
    for (const [dx, dz] of [[14, 0], [-14, 0], [0, 14], [0, -14]]) if (Math.abs(sample(x + dx, z + dz, s).h - h) > 5) return false;
    return true;
  };
  let at = { x: c.x, z: c.z };
  search: for (let r = 0; r <= 3000; r += 40) {
    for (let a = 0; a < 16; a++) {
      const x = c.x + Math.cos((a / 16) * Math.PI * 2) * r, z = c.z + Math.sin((a / 16) * Math.PI * 2) * r;
      if (ok(x, z)) { at = { x: Math.round(x), z: Math.round(z) }; break search; }
      if (!r) break;
    }
  }
  const L = { id, x: at.x, z: at.z, place: b.where || p.name };
  lairs.set(id, L);
  return L;
}
export const allBossLairs = () => Object.keys(WORLD_BOSSES).map(lairOf);

// ---------- the one true boss (a plain object, kept by the server) ----------
export function fresh(id, gen = 1, now = Date.now(), owed = {}) {
  return { id, gen, state: 'sleeping', since: now, hp: 0, maxHp: 0, phase: 0, n: 0, wokeAt: 0, shieldUntil: 0, backAt: 0, fighters: {}, top: [], results: {}, owed };
}
export const rageAt = (s) => s.wokeAt + RAGE_MS;
export const endsAt = (s) => s.wokeAt + FLEE_MS;
export const enraged = (s, now = Date.now()) => s.state === 'awake' && now >= rageAt(s);

// The fight begins: `near` [{ id, name, level }] are the players by it. Its health is set by how
// many fighters there are (at least MIN_FIGHTERS, unless the realm's keepers woke it on purpose).
export function wake(s, near, now = Date.now(), forced = false) {
  const b = WORLD_BOSSES[s.id];
  const able = near.filter((p) => (p.level || 1) >= b.minLevel).slice(0, MAX_FIGHTERS);
  s.n = Math.max(1, forced ? able.length : Math.max(MIN_FIGHTERS, able.length));
  s.maxHp = s.hp = Math.round(commonHp(b.level) * HP_PER_FIGHTER * s.n);
  s.state = 'awake'; s.since = s.wokeAt = now; s.phase = 0; s.shieldUntil = now + SHIELD_MS / 2;
  s.fighters = {};
  for (const p of able) s.fighters[p.id] = { name: p.name, dmg: 0, at: now, bank: 0 };
  return s;
}

// Between looks (each time anyone asks about it): it rises again, wakes, or breaks free.
// Returns what happened ('risen', 'woke', 'fled') or ''.
export function advance(s, now = Date.now(), near = []) {
  if ((s.state === 'slain' || s.state === 'fled') && now >= s.backAt) {
    const owed = { ...s.owed, ...s.results };
    for (const [k, r] of Object.entries(owed)) if (now - r.at > OWED_MS) delete owed[k];
    Object.assign(s, fresh(s.id, s.gen + 1, now, owed));
    return 'risen';
  }
  if (s.state === 'sleeping' && near.filter((p) => (p.level || 1) >= WORLD_BOSSES[s.id].minLevel).length >= MIN_FIGHTERS) { wake(s, near, now); return 'woke'; }
  if (s.state === 'awake' && now >= endsAt(s)) {
    s.state = 'fled'; s.since = now; s.backAt = now + FLED_BACK_MS; s.results = {};
    return 'fled';
  }
  return '';
}

// A fighter's blows since their last (their game adds them up and sends them every second or two).
// `who` { id, name, level }. Returns { took, phase? (a new phase began), slain? } or { error }.
export function hit(s, who, dmg, now = Date.now()) {
  const b = WORLD_BOSSES[s.id];
  if (s.state !== 'awake') return { error: s.state === 'sleeping' ? 'Its seal still holds.' : 'The fight is over.' };
  if ((who.level || 1) < b.minLevel) return { error: `You are too weak to hurt ${b.name} (level ${b.minLevel} or more).`, weak: true };
  let f = s.fighters[who.id];
  if (!f) {
    if (Object.keys(s.fighters).length >= MAX_FIGHTERS) return { error: `${MAX_FIGHTERS} fighters are already in this fight.`, full: true };
    f = s.fighters[who.id] = { name: who.name, dmg: 0, at: now, bank: 0 };
    // (more fighters than it woke for: it grows stronger by one fighter's share)
    if (Object.keys(s.fighters).length > s.n) { const more = Math.round(commonHp(b.level) * HP_PER_FIGHTER); s.n++; s.maxHp += more; s.hp += more; }
  }
  f.name = who.name || f.name;
  // (no one can take off more than HIT_RATE common monsters' health a second, saved up for 10 s at most)
  const rate = commonHp(b.level) * HIT_RATE;
  f.bank = Math.min(rate * 10, (f.bank || 0) + rate * Math.max(0, (now - f.at) / 1000));
  f.at = now;
  if (now < s.shieldUntil) return { took: 0, shielded: true };
  const took = Math.max(0, Math.min(Math.round(Number(dmg) || 0), Math.floor(f.bank), s.hp));
  f.bank -= took; f.dmg += took; s.hp -= took;
  const out = { took };
  const p = phaseAt(s.hp / s.maxHp);
  if (s.hp > 0 && p > s.phase) { s.phase = p; s.shieldUntil = now + SHIELD_MS; out.phase = p; }
  if (s.hp <= 0) { slay(s, now); out.slain = true; }
  return out;
}

// It falls: everyone who took at least MIN_SHARE of its health earns a reward by how much they did
// (a full share, 1/n of its health, earns it all; less, a part of it), the three who did most a bonus,
// and the one who did most its prize
export function slay(s, now = Date.now(), rnd = Math.random) {
  const b = WORLD_BOSSES[s.id];
  s.state = 'slain'; s.since = now; s.hp = 0; s.backAt = now + b.back * 3600 * 1000;
  const ranked = Object.entries(s.fighters).filter(([, f]) => f.dmg > 0).sort((x, y) => y[1].dmg - x[1].dmg);
  s.top = ranked.slice(0, 5).map(([, f]) => ({ name: f.name, dmg: f.dmg }));
  const exp = killExp(b.level, 5) * 40, coins = (1 + b.level) * 60;
  s.results = {};
  ranked.forEach(([id, f], i) => {
    const share = f.dmg / s.maxHp;
    if (share < MIN_SHARE) return;
    const part = 0.4 + 0.6 * Math.min(1, share * s.n);
    const bonus = [1.5, 1.3, 1.15][i] || 1;
    const items = [];
    for (const [item, chance, lo, hi] of b.loot) if (rnd() < chance * part) items.push([item, lo + Math.floor(rnd() * (hi - lo + 1))]);
    if (i === 0 || rnd() < 0.1 * part) items.unshift([b.prize, 1]);
    s.results[id] = { boss: s.id, gen: s.gen, at: now, rank: i + 1, share: Math.round(share * 1000) / 10, exp: Math.round(exp * part * bonus), coins: Math.round(coins * part * bonus), items };
  });
  return s;
}

// The reward a player has not taken yet (from this fight or one before), taken now
export function claim(s, accountId) {
  const r = s.results[accountId] || s.owed[accountId];
  if (!r || r.taken) return null;
  r.taken = true;
  return r;
}

// What a game is told about it (`me`: the player asking, for their own damage and reward)
export function view(s, now = Date.now(), me = null) {
  const b = WORLD_BOSSES[s.id], L = lairOf(s.id);
  const mine = me != null ? s.fighters[me] : null;
  const owed = me != null ? (s.results[me] || s.owed[me]) : null;
  return {
    id: s.id, gen: s.gen, name: b.name, state: s.state, since: s.since, level: b.level, minLevel: b.minLevel, x: L.x, z: L.z, place: L.place,
    hp: s.hp, maxHp: s.maxHp, phase: s.phase, n: s.n, fighters: Object.keys(s.fighters).length,
    wokeAt: s.wokeAt, rageAt: s.wokeAt && rageAt(s), endsAt: s.wokeAt && endsAt(s), shieldUntil: s.shieldUntil, backAt: s.backAt,
    top: s.state === 'slain' ? s.top.slice(0, 3).map((t) => t.name) : undefined,
    mine: mine ? mine.dmg : 0, reward: owed && !owed.taken ? true : undefined,
  };
}

// The banner every player sees when something happens to one
export function newsText(v, what) {
  if (what === 'risen') return `☠ ${v.name} has risen near ${v.place}. Its seal breaks when ${MIN_FIGHTERS} fighters of level ${v.minLevel}+ stand before it.`;
  if (what === 'woke') return `⚔ The seal is broken! ${v.n} ${v.n === 1 ? 'fighter faces' : 'fighters face'} ${v.name} near ${v.place}.`;
  if (what === 'slain') return `🏆 ${v.name} has fallen!${v.top?.length ? ` Bravest fighters: ${v.top.join(', ')}.` : ''}`;
  if (what === 'fled') return `${v.name} was not beaten in time. It broke free and left ${v.place}.`;
  return '';
}
