// Heart Gems. No being in the realm has organs: under the skin there is built muscle, meat and a
// bone frame, and where a heart would be sits a gem that runs the whole body. When a creature is
// beaten its Heart Gem is left to whoever beat it: one from every kill.
//   - its KIND (colour and what it does when used) comes from what the creature was: see FAMILIES
//   - its RANK (how strong it is) comes from the creature's level, F up to SSS: see RANKS. A boss,
//     chief, world boss or royal gives one rank higher, so the great dragons give SS and the King
//     of the Wild Dragons SSS.
// Use a gem (Energy and SP, plus its kind's own effect) or sell it.
// A player beaten by another player keeps their own gem (it re-forms at the shrine); the winner
// gets a Gem Shard chipped from it.

// rank: the lowest creature level that gives it, then what a gem of that rank is worth
export const RANKS = [
  { rank: 'F', from: 1, fill: 10, sp: 10, heal: 20, pct: 5, minutes: 3, price: 5 },
  { rank: 'E', from: 10, fill: 15, sp: 20, heal: 45, pct: 8, minutes: 4, price: 15 },
  { rank: 'D', from: 25, fill: 20, sp: 40, heal: 90, pct: 12, minutes: 5, price: 40 },
  { rank: 'C', from: 50, fill: 30, sp: 70, heal: 180, pct: 16, minutes: 6, price: 100 },
  { rank: 'B', from: 100, fill: 40, sp: 110, heal: 350, pct: 20, minutes: 7, price: 250 },
  { rank: 'A', from: 200, fill: 50, sp: 170, heal: 700, pct: 25, minutes: 8, price: 600 },
  { rank: 'S', from: 350, fill: 65, sp: 250, heal: 1400, pct: 30, minutes: 10, price: 1500 },
  { rank: 'SS', from: 600, fill: 80, sp: 400, heal: 3000, pct: 40, minutes: 12, price: 4000 },
  { rank: 'SSS', from: 1000, fill: 100, sp: 9999, heal: 9999, pct: 50, minutes: 15, price: 10000 },
];
// kind: its name, colour, picture, and what it does on top of Energy and SP
//   does: 'energy' twice the Energy · 'power' twice the SP · 'heal' mends HP ·
//         'atk' | 'def' | 'speed' | 'breath' a boost of the rank's size for the rank's minutes
export const FAMILIES = {
  gel: { name: 'Gel Gem', color: '#5fd0e0', icon: '💧', does: 'energy', from: 'slimes' },
  brute: { name: 'Brute Gem', color: '#e0702a', icon: '🟠', does: 'atk', from: 'goblins and cragmauls' },
  scale: { name: 'Scale Gem', color: '#8a9a3a', icon: '🟩', does: 'def', from: 'lizards' },
  venom: { name: 'Venom Gem', color: '#58c040', icon: '🟢', does: 'heal', from: 'serpents' },
  glimmer: { name: 'Glimmer Gem', color: '#f08ad8', icon: '🌸', does: 'power', from: 'glimmermotes and Lumari' },
  ember: { name: 'Ember Gem', color: '#ff4a20', icon: '🔴', does: 'atk', from: 'drakes and fire beasts' },
  frost: { name: 'Frost Gem', color: '#a8e4ff', icon: '🧊', does: 'def', from: 'frost creatures' },
  storm: { name: 'Storm Gem', color: '#8a7aff', icon: '🟣', does: 'speed', from: 'storm beasts' },
  stone: { name: 'Stone Gem', color: '#a08060', icon: '🟤', does: 'def', from: 'peak beasts, giants and dwarves' },
  verdant: { name: 'Verdant Gem', color: '#3fae5a', icon: '🍃', does: 'heal', from: 'elves and hobbits' },
  valour: { name: 'Valour Gem', color: '#d8dce8', icon: '⚪', does: 'power', from: 'beastkin and soldiers' },
  wild: { name: 'Wild Gem', color: '#e0a030', icon: '🟡', does: 'energy', from: 'animals' },
  tide: { name: 'Tide Gem', color: '#2a7ad8', icon: '🔵', does: 'breath', from: 'sea creatures and the Tide Warden' },
  star: { name: 'Star Gem', color: '#7a3ad8', icon: '🌌', does: 'atk', from: 'the King of the Wild Dragons' },
};
const BY_RACE = { slime: 'gel', goblin: 'brute', lizardman: 'scale', naga: 'venom', fairy: 'glimmer', dragonewt: 'ember',
  giant: 'stone', dwarf: 'stone', elf: 'verdant', hobbit: 'verdant', beastkin: 'valour' };
const BY_BREATH = { fire: 'ember', frost: 'frost', storm: 'storm', cosmic: 'star', water: 'tide' };

// which kind of gem a creature carries, from its kind (world/creatures.js KINDS) and its kind's id
export function gemFamily(kind, id = '') {
  if (!kind) return 'valour';
  if (kind.beast) return BY_BREATH[kind.beast.breath] || 'stone';
  if (kind.sea) return 'tide';
  if (kind.animal) return 'wild';
  if (/frost|ice|rime/.test(id)) return 'frost';
  return BY_RACE[kind.body?.race] || 'valour';
}
// the rank a creature of that level gives (`great`: a boss, chief, world boss or royal: one higher)
export function gemRank(level = 1, great = false) {
  let i = 0;
  while (i < RANKS.length - 1 && level >= RANKS[i + 1].from) i++;
  return Math.min(RANKS.length - 1, i + (great ? 1 : 0));
}
export const gemId = (family, rankIndex) => `gem_${family}_${RANKS[rankIndex].rank.toLowerCase()}`;
// the gem a creature leaves
export const gemOf = (kind, id, level, great) => gemId(gemFamily(kind, id), gemRank(level, great));
export const GEM_SHARD = 'core_shard';

const DOES = {
  atk: (r) => `+${r.pct}% ATK for ${r.minutes} minutes`, def: (r) => `+${r.pct}% DEF for ${r.minutes} minutes`,
  speed: (r) => `+${r.pct}% speed for ${r.minutes} minutes`, breath: (r) => `+${r.pct * 4}% breath under water for ${r.minutes} minutes`,
  heal: (r) => (r.heal > 9000 ? 'mends all your HP' : `mends ${r.heal} HP`), energy: () => 'twice the Energy of other gems', power: () => 'twice the GP of other gems',
};
export const GEM_ITEMS = {};
for (const [fam, f] of Object.entries(FAMILIES)) {
  RANKS.forEach((r, i) => {
    const fill = Math.min(100, r.fill * (f.does === 'energy' ? 2 : 1)), sp = f.does === 'power' ? Math.min(9999, r.sp * 2) : r.sp;
    const it = { name: `${f.name} (${r.rank})`, icon: f.icon, kind: 'food', gem: fam, grade: r.rank, color: f.color, fill, sp, price: r.price,
      text: `The Heart Gem of ${f.from}, rank ${r.rank}. Use it: ${fill} Energy, ${sp > 9000 ? 'full GP' : `${sp} GP`}, and ${DOES[f.does](r)}. Or sell it.` };
    if (f.does === 'heal') it.heal = r.heal;
    if (['atk', 'def', 'speed'].includes(f.does)) it.buff = { stat: f.does, pct: r.pct, minutes: r.minutes };
    if (f.does === 'breath') it.buff = { stat: 'breath', pct: r.pct * 4, minutes: r.minutes };
    GEM_ITEMS[gemId(fam, i)] = it;
  });
}
GEM_ITEMS[GEM_SHARD] = { name: 'Gem Shard', icon: '🔹', kind: 'food', fill: 10, sp: 20, price: 20, text: 'A splinter chipped from the Heart Gem of a player you beat. Their gem re-forms; the shard is yours. Use it (10 Energy, 20 GP) or sell it.' };
// The Core Crystals of the first Construct update: kept so that bags holding them still open them
for (const [id, name, fill, sp, price] of [['core_dim', 'Dim', 15, 10, 5], ['core_clear', 'Clear', 25, 25, 25], ['core_bright', 'Bright', 40, 60, 90],
  ['core_radiant', 'Radiant', 60, 120, 300], ['core_blazing', 'Blazing', 80, 250, 900], ['core_sovereign', 'Sovereign', 100, 9999, 3000]]) {
  GEM_ITEMS[id] = { name: `${name} Core Crystal`, icon: '💎', kind: 'food', fill, sp, price, old: true, text: `An old Core Crystal, from before Heart Gems were told apart by kind and rank. Use it (${fill} Energy, ${sp > 9000 ? 'full GP' : `${sp} GP`}) or sell it.` };
}
