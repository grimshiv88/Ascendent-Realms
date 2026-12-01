// Life skills: what you get better at by doing it (fighting, hunting, farming, smithing...).
// They are separate from the skills you use in a fight (data/skills.mjs): each one has its own
// level from 1 to 100, grown only by practice. Shown on the Skills page of the Status window.
// Kept on the character as lifeSkills: { id: [exp earned in all, times done] }.

export const LIFE_MAX = 100;
// EXP to go from `level` to the next one
export const lifeNeed = (level) => 40 + 20 * level + level * level;

// A title every 10 levels
export const LIFE_TITLES = ['Novice', 'Apprentice', 'Journeyman', 'Adept', 'Expert', 'Veteran', 'Master', 'High Master', 'Grandmaster', 'Sage', 'Legend'];
export const lifeTitle = (level) => LIFE_TITLES[Math.floor(level / 10)];

export const LIFE_GROUPS = [['fight', 'Fighting'], ['gather', 'Gathering'], ['make', 'Making'], ['world', 'Out in the world']];

const count = (one, many) => (n) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;

// id -> { name, group, grows: what earns EXP (shown to the player), done: the tally in words }
export const LIFE_SKILLS = {
  blade: { name: 'Weapon Fighting', group: 'fight', grows: 'Beat monsters with a sword, dagger, axe, mace, spear or your bare hands. Stronger monsters and bosses teach more.', done: count('monster beaten', 'monsters beaten') },
  archery: { name: 'Archery', group: 'fight', grows: 'Beat monsters with a bow in your hand.', done: count('monster shot down', 'monsters shot down') },
  magic: { name: 'Element Craft', group: 'fight', grows: 'Beat monsters with a staff in your hand.', done: count('monster beaten by element arts', 'monsters beaten by element arts') },
  hunting: { name: 'Hunting', group: 'gather', grows: 'Bring down wild creatures. Bigger and stronger creatures teach more.', done: count('creature hunted', 'creatures hunted') },
  butchery: { name: 'Salvage', group: 'gather', grows: 'Strip a beaten creature or monster yourself, or keep a trophy with a Trophy Kit.', done: count('wreck stripped', 'wrecks stripped') },
  woodcutting: { name: 'Woodcutting', group: 'gather', grows: 'Fell trees. Every log counts.', done: count('tree felled', 'trees felled') },
  mining: { name: 'Mining', group: 'gather', grows: 'Break ore veins in caves and dungeons. Every piece of ore counts.', done: count('vein broken', 'veins broken') },
  farming: { name: 'Farming', group: 'gather', grows: 'Plant seeds and harvest ripe beds.', done: count('bed harvested', 'beds harvested') },
  cooking: { name: 'Recharging', group: 'make', grows: 'Recharge drained cells over a fire.', done: count('cell recharged', 'cells recharged') },
  smithing: { name: 'Blacksmithing', group: 'make', grows: 'Forge, merge and coat gear. Only a Blacksmith can.', done: count('piece worked', 'pieces worked') },
  potions: { name: 'Medicine Making', group: 'make', grows: 'Mix remedies. Only a Medicine Maker can.', done: count('remedy mixed', 'remedies mixed') },
  trading: { name: 'Trading', group: 'world', grows: 'Sell goods, and trade with other players. Dearer goods teach more.', done: count('sale and trade', 'sales and trades') },
  riding: { name: 'Riding', group: 'world', grows: 'Ride or fly your mount. Every 100 m counts.', done: (n) => `${(n / 10).toFixed(1)} km ridden` },
  taming: { name: 'Taming', group: 'world', grows: 'Tame wild Galemanes and Dunestriders, hatch dragon eggs, and bridle dragons and wyverns.', done: count('creature made yours', 'creatures made yours') },
  exploring: { name: 'Exploring', group: 'world', grows: 'Beat cave bosses, open chests, loot monster villages and travel by portal.', done: count('find', 'finds') },
};

// Where `exp` earned in all puts you: the level, how far into it, and what the next one needs
export function lifeLevel(exp = 0) {
  let level = 1, into = Math.max(0, Math.floor(exp));
  while (level < LIFE_MAX && into >= lifeNeed(level)) { into -= lifeNeed(level); level += 1; }
  const need = level < LIFE_MAX ? lifeNeed(level) : 0;
  return { level, into: need ? into : 0, need, title: lifeTitle(level) };
}

// Every skill's standing for the Skills page, in the order shown
export function lifeStanding(c) {
  return Object.entries(LIFE_SKILLS).map(([id, s]) => {
    const [exp = 0, times = 0] = c.lifeSkills?.[id] || [];
    return { id, ...s, exp, times, ...lifeLevel(exp) };
  });
}

// What a save may hold: known skills only, whole numbers within reach of level 100
const LIFE_EXP_MAX = Array.from({ length: LIFE_MAX - 1 }, (_, i) => lifeNeed(i + 1)).reduce((a, b) => a + b, 0);
export function cleanLifeSkills(v) {
  const out = {};
  if (!v || typeof v !== 'object') return out;
  for (const id of Object.keys(LIFE_SKILLS)) {
    const [exp, times] = Array.isArray(v[id]) ? v[id] : [];
    if (Number.isFinite(exp) && exp > 0) out[id] = [Math.min(LIFE_EXP_MAX, Math.floor(exp)), Number.isFinite(times) && times > 0 ? Math.min(1e9, Math.floor(times)) : 0];
  }
  return out;
}
