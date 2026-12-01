// Hidden classes: rare classes nobody can choose, buy or be born into. Each one opens only to a
// character who has done something strange enough, often enough (killing 1,000 slimes with bare
// hands...). Nothing in the game says what they are or what opens them: the first a player hears of
// one is a faint hint halfway there, then the offer itself once the deed is done.
// The deeds are kept on the character as tallies (c.secrets: { tally: count }), counted from the
// moment this came in. Taking a hidden class is free and swaps the old class for it (as the Guild's
// change does); a character can go back to their old class at the Guild, and from then on the
// Guild also lets them return to a hidden class they once awakened (c.awakened).
// Shared by the game and the server.

// tally id -> what counts for it (the counting is in progress.js tallyKill and the world's events)
export const TALLIES = ['fists', 'night', 'giants', 'brink', 'tamed', 'chests', 'cooked'];
export const GIANT_GAP = 20;   // a foe this many levels above you counts as a giant
export const BRINK_SHARE = 0.1; // a kill made with less than this share of your HP left

// id -> the class (merged into CLASSES with hidden: true, secret: true) and what opens it.
// like: the classes whose skills it is offered as often as its own. skill: its own skill (data/
// skills-extra.mjs), usable only while you are this class. perk: what the class does (see perkOf).
export const HIDDEN_CLASSES = {
  iron_fist: { name: 'Iron Fist', bonus: { str: 6, agi: 4, sta: 2 }, main: 'str', like: ['swordsman', 'tank'], skill: 'iron_palm',
    tally: 'fists', goal: 1000, hint: 'Your bare fists feel heavier than they should.',
    blurb: 'You fight best with nothing in your hands: bare-handed blows strike with your full ATK and 30% more (anyone else\'s fists hit at 60%).',
    perk: { fists: 1.3 } },
  nightblade: { name: 'Nightblade', bonus: { agi: 6, dex: 4, int: 2 }, main: 'agi', like: ['assassin'], skill: 'moonless_step',
    tally: 'night', goal: 500, hint: 'The shadows seem to lean towards you when you fight in it.',
    blurb: 'You belong to the night: +25% damage between dusk and dawn.',
    perk: { night: 1.25 } },
  giant_slayer: { name: 'Giant Slayer', bonus: { str: 6, sta: 4, dex: 2 }, main: 'str', like: ['swordsman', 'tank'], skill: 'titan_breaker',
    tally: 'giants', goal: 30, hint: 'Big foes no longer look quite so big to you.',
    blurb: 'You are made for fights you should lose: +30% damage to any monster of a higher level than yours.',
    perk: { above: 1.3 } },
  brinkwalker: { name: 'Brinkwalker', bonus: { sta: 6, str: 4, agi: 2 }, main: 'sta', like: ['tank', 'swordsman'], skill: 'defiant_breath',
    tally: 'brink', goal: 100, hint: 'At the edge of falling, your blows come harder.',
    blurb: 'You are strongest on the edge: +40% damage while your HP is below 30%.',
    perk: { brink: 1.4, brinkAt: 0.3 } },
  beast_lord: { name: 'Beast Lord', bonus: { sta: 4, int: 4, agi: 4 }, main: 'sta', like: ['farmer', 'assassin'], skill: 'pack_howl',
    tally: 'tamed', goal: 25, hint: 'Wild creatures watch you a little longer than they used to.',
    blurb: 'Creatures follow you gladly: your pet strikes 30% harder.',
    perk: { pet: 1.3 } },
  grand_chef: { name: 'Grand Charger', bonus: { sta: 5, int: 4, dex: 3 }, main: 'sta', like: ['farmer', 'healer', 'potion_maker'], skill: 'field_feast',
    tally: 'cooked', goal: 2000, hint: 'You can tell a cell\'s charge by its hum alone now.',
    blurb: 'You get more from every charge: cells and cans heal you 50% more and give 50% more Energy.',
    perk: { food: 1.5 } },
  treasure_seeker: { name: 'Treasure Seeker', bonus: { agi: 5, dex: 4, int: 3 }, main: 'agi', like: ['businessman', 'assassin'], skill: 'lucky_strike',
    tally: 'chests', goal: 300, hint: 'You catch the glint of hidden things more often.',
    blurb: 'Fortune finds you: +50% coins from chests and +20% from monsters.',
    perk: { chest: 1.5, loot: 1.2 } },
};

// the hidden class's perk numbers for class `cls` (empty for every other class)
export const perkOf = (cls) => HIDDEN_CLASSES[cls]?.perk || {};

// the hidden classes whose deed `c` has done and that they could take now
export const pathsOpen = (c) => (c?.child || c?.cls === 'child' ? [] : Object.keys(HIDDEN_CLASSES)
  .filter((id) => id !== c.cls && !(c.awakened || []).includes(id) && (Number(c.secrets?.[HIDDEN_CLASSES[id].tally]) || 0) >= HIDDEN_CLASSES[id].goal));

// May `c` awaken as `id`? '' when they may, else why not
export function awakenBlocked(c, id) {
  const h = HIDDEN_CLASSES[id];
  if (!h) return 'There is no such path.';
  if (c.child || c.cls === 'child') return 'Children can\'t take a class. Wait for your Ceremony.';
  if (c.cls === id) return 'You walk that path already.';
  if ((c.awakened || []).includes(id)) return 'You took that path once already: the Guild\'s scribes can write you back into it.';
  if (!((Number(c.secrets?.[h.tally]) || 0) >= h.goal)) return 'That path is not open to you.';
  return '';
}

// Add `n` to tally `t`: what crossing it did, if anything ({ hint: id } halfway, { open: id } at the goal)
export function bumpTally(c, t, n = 1) {
  if (!TALLIES.includes(t) || !(n > 0)) return [];
  c.secrets ||= {};
  const was = Number(c.secrets[t]) || 0, now = was + n;
  c.secrets[t] = now;
  const out = [];
  for (const [id, h] of Object.entries(HIDDEN_CLASSES)) {
    if (h.tally !== t || c.cls === id || (c.awakened || []).includes(id)) continue;
    if (was < h.goal && now >= h.goal) out.push({ open: id });
    else if (was < h.goal / 2 && now >= h.goal / 2) out.push({ hint: id });
  }
  return out;
}

// the tallies a saved game sent, checked: known ids, whole numbers, never lower than before
export function cleanSecrets(sent, had = {}) {
  const out = {};
  for (const t of TALLIES) {
    const v = Number(sent?.[t]), old = Number(had?.[t]) || 0;
    const n = Number.isInteger(v) && v >= 0 && v <= 1e7 ? Math.max(v, old) : old;
    if (n) out[t] = n;
  }
  return out;
}
