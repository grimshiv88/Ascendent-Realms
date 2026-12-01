// The Soulbinder's host: monsters you have beaten, bound to you and raised again as your soldiers.
// Shared by the game and the server.
//
// A Soulbinder (a class taken at the Main Guild Hall from level 30) stands beside a monster that has
// just fallen (within BIND_SECS) and binds its soul with the use key. It rises again as the same
// monster, pale and lit from inside with a soul-fire glow, and is yours: a soldier of your host.
// Binding costs SP and may fail: the stronger it is next to you, the harder it is to hold.
// Kings, their courts, bosses, the great beasts, animals and sea life can't be bound.
//
// How many souls you can hold grows with your level (hostCap), and so does how many of them can
// stand beside you at once (fieldCap); the rest wait in your Core Lantern until you call them.
// Orders are for the whole host, like a pet's: fight beside you, just follow, or stay where they are.
// A soldier beaten in a fight is not lost: its soul goes back into the lantern and rests for
// REST_SECS (real seconds) before it can stand again. A soldier grows a level for every
// KILLS_PER_LEVEL foes it finishes, up to your own level.

export const BIND_SECS = 12;       // seconds after a monster falls that its soul can still be bound
export const BIND_REACH = 4;       // metres you must be from its body
export const REST_SECS = 120;      // a beaten soldier rests this long in the lantern
export const KILLS_PER_LEVEL = 10;
export const HOST_FROM_LEVEL = 30; // the Guild takes on Soulbinders from this level
export const HOST_MAX = 60;        // souls held, at most
export const FIELD_MAX = 8;        // soldiers beside you at once, at most (each costs as much to draw as a wild monster)

export const HOST_ORDERS = {
  fight: { name: 'Fight', text: 'They go for whatever attacks you, or what you strike, within 25 m.' },
  follow: { name: 'Follow', text: 'They walk with you and keep out of fights, unless something strikes them.' },
  stay: { name: 'Stay', text: 'They stand where they are, and only fight what comes within reach.' },
};

// souls you can hold, and soldiers that can stand beside you at once, at your level
export const hostCap = (level) => Math.min(HOST_MAX, 3 + Math.floor((level || 1) / 10));
export const fieldCap = (level) => Math.min(FIELD_MAX, hostCap(level), 3 + Math.floor((level || 1) / 100));

// Can this fallen monster be bound at all? '' if it can, else why not
export function unbindable(m) {
  if (!m || m.kind.animal || m.kind.sea || m.kind.beast) return 'Only a monster\'s core can be bound, not a creature\'s or a great beast\'s.';
  if (m.kind.royal || m.boss || m.chief || m.raid || m.practice || m.ghost || m.duel || m.pvp) return 'This core is too proud to be bound.';
  return '';
}
// the chance of holding the soul of a monster of level `lv` (your INT helps a little)
export function bindChance(myLevel, lv, int = 0) {
  const k = 0.55 + (myLevel - lv) * 0.03 + Math.min(0.15, (int || 0) * 0.002);
  return Math.max(0.08, Math.min(0.92, k));
}
// the SP it costs to try
export const bindCost = (lv) => 10 + Math.round(lv / 4);

// a soldier's numbers at its level: tougher than its wild kin (it has died once already)
export function soldierStats(s) {
  const lv = s.level || 1;
  return { maxHp: Math.round((8 + lv * 3.5) * 1.6), atk: Math.round(7 + lv * 0.75), def: 1 + lv };
}

// a new soul from the monster `m` that was just bound
export function newSoul(m, id) {
  return { id, kind: m.kindId, stage: m.stage || 0, title: String(m.title || m.kind.name).replace(/^Wild /, '').slice(0, 40), level: m.level, seed: m.seed || 1, kills: 0, rest: 0, out: true };
}

// what the server keeps of a character's host (anything odd is dropped)
export function cleanHost(h) {
  const out = { order: 'fight', souls: [], next: 1 };
  if (!h || typeof h !== 'object') return out;
  if (HOST_ORDERS[h.order]) out.order = h.order;
  const int = (v, lo, hi, d) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d);
  const seen = new Set();
  for (const s of Array.isArray(h.souls) ? h.souls.slice(0, HOST_MAX) : []) {
    if (!s || typeof s !== 'object' || typeof s.kind !== 'string' || !/^[a-z_]{2,24}$/.test(s.kind)) continue;
    const id = int(s.id, 1, 1e9, 0);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.souls.push({
      id, kind: s.kind, stage: int(s.stage, 0, 5, 0), title: String(s.title || 'Soldier').replace(/[<>]/g, '').slice(0, 40),
      level: int(s.level, 1, 999, 1), seed: int(s.seed, 1, 2147483647, 1), kills: int(s.kills, 0, 1e7, 0), rest: int(s.rest, 0, 4e12, 0), out: s.out !== false,
    });
  }
  out.next = Math.max(int(h.next, 1, 1e9, 1), ...out.souls.map((s) => s.id + 1), 1);
  return out;
}
