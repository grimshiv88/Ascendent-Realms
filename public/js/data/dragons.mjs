// The dragon race (Dragonewt line) and the wild dragons: sizes, bloodline colours, the warrior forms
// wild dragons take in the middle of a fight, and how dragon breath weakens with distance.
// (The owner's design: "Dragon Race Design" doc, 2026-12-01.)

// ---------- the six stages ----------
// humanoid height (m), dragon-form length nose to tail (m), horn count, claw length on a humanoid (m),
// back spines in the row from skull to tail
export const DRAGON_STAGES = [
  { name: 'Dragonewt', height: 1.55, length: 2.4, horns: 2, claw: 0.015, spines: 0, fly: false },
  { name: 'Drake Knight', height: 1.85, length: 3.0, horns: 2, claw: 0.025, spines: 5, fly: false },
  { name: 'Dragon Knight', height: 2.1, length: 3.8, horns: 4, claw: 0.035, spines: 9, fly: true },
  { name: 'Lesser Dragon', height: 2.4, length: 4.8, horns: 6, claw: 0.05, spines: 13, fly: true },
  { name: 'True Dragon', height: 2.9, length: 6.2, horns: 8, claw: 0.07, spines: 17, fly: true },
  { name: 'Ancient Dragon', height: 3.3, length: 8.0, horns: 8, claw: 0.09, spines: 21, fly: true },
];
export const dragonStage = (s) => DRAGON_STAGES[Math.max(0, Math.min(5, Math.floor(Number(s) || 0)))];

// ---------- bloodlines: the scale colour a player picks sets the rest ----------
// (keyed by the four Dragonewt skin choices in game-data.mjs APPEARANCE)
export const BLOODLINES = {
  '#9a2f2a': { name: 'Ember', belly: '#d89a4a', horn: '#e8dcc4', tip: '#1a1210', wing: '#5a1414', glow: '#ff7a1a', ancient: '#3a1010', ancientHorn: '#d9a93a' },
  '#2f4f8a': { name: 'Tide', belly: '#b8c8dc', horn: '#9aa4b0', tip: '#2a3038', wing: '#16264a', glow: '#7ad8ff', ancient: '#141c38', ancientHorn: '#e0e6f0' },
  '#3a3a3a': { name: 'Obsidian', belly: '#6a6070', horn: '#16141a', tip: '#000000', wing: '#1a141e', glow: '#b070ff', ancient: '#0c0a10', ancientHorn: '#2a1a3a' },
  '#7a5a1a': { name: 'Bronze', belly: '#e8d6a0', horn: '#4a3418', tip: '#1e140a', wing: '#4a2e14', glow: '#ffd24a', ancient: '#5a4014', ancientHorn: '#fff0c0' },
};
// the nearest bloodline to any colour (a custom colour still gets one)
export function bloodlineOf(hex) {
  if (BLOODLINES[hex]) return BLOODLINES[hex];
  const n = parseInt(String(hex || '#9a2f2a').slice(1), 16) || 0;
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  let best = null, bd = Infinity;
  for (const [k, v] of Object.entries(BLOODLINES)) {
    const m = parseInt(k.slice(1), 16);
    const d = Math.hypot(rgb[0] - ((m >> 16) & 255), rgb[1] - ((m >> 8) & 255), rgb[2] - (m & 255));
    if (d < bd) { bd = d; best = v; }
  }
  return best;
}

// ---------- dragon breath: it reaches far, and hits hardest up close ----------
// 130% within 3 m, 100% at a quarter of the reach, down to 35% at the very end (0 past it)
export const BREATH_NEAR = 1.3, BREATH_FAR = 0.35;
export function breathFalloff(d, reach) {
  if (!(reach > 0) || d > reach) return 0;
  const q = reach * 0.25;
  if (d <= 3) return BREATH_NEAR;
  if (d <= q) return BREATH_NEAR + (1 - BREATH_NEAR) * ((d - 3) / Math.max(0.01, q - 3));
  return 1 + (BREATH_FAR - 1) * ((d - q) / (reach - q));
}
// how far the wild ones breathe (m), by what they are
export const WILD_BREATH_REACH = { dragon: 32, wyvern: 22, king: 48, spirit: 32 };
export const wildBreathReach = (b) => (b.king ? WILD_BREATH_REACH.king : WILD_BREATH_REACH[b.shape] || WILD_BREATH_REACH.dragon);
export const BREATH_FOES = 6; // most foes one breath burns at once

// ---------- the warrior form wild dragons take in the middle of a fight ----------
// It changes once it has fought SHIFT_AFTER seconds and its health is below SHIFT_HP of the most.
export const SHIFT_AFTER = 20, SHIFT_HP = 0.55;
// height (m), how fast it runs (m/s), colours, and its moves:
//   combo: hits in a row (each `mult` of its attack); lunge: leaps at you from `range` m;
//   ring: a blow on everything within `radius` m (`slow`/`stun` seconds); breath: a short breath;
//   blink: flashes to behind you and strikes
export const WARRIOR_FORMS = {
  fire_dragon: {
    name: 'Emberlord', height: 3.4, run: 7.5, bulk: 1.25, horns: 6, blades: false, crack: '#ff6a10',
    colors: { scales: '#7a1c12', belly: '#d8902a', horn: '#2a1a14', eye: '#ffd040', wing: '#5a140e', glow: '#ff7a1a' },
    moves: [
      { id: 'combo', name: 'Flame Claw', hits: 3, mult: 0.55, range: 3.2, windup: 0.45, cd: 4 },
      { id: 'lunge', name: 'Cinder Lunge', mult: 1.1, range: 10, windup: 0.6, cd: 7 },
      { id: 'ring', name: 'Magma Stomp', mult: 0.9, radius: 6, windup: 0.9, cd: 10, kind: 'fire' },
      { id: 'breath', name: 'Fire Breath', reach: 14, windup: 0.5, cd: 9 },
    ],
  },
  frost_dragon: {
    name: 'Rimeblade', height: 3.5, run: 8.5, bulk: 0.95, horns: 6, blades: true, crack: '#9ae8ff',
    colors: { scales: '#cfe6f4', belly: '#f4fbff', horn: '#5a7a9a', eye: '#40c8ff', wing: '#8ab8d8', glow: '#7ad8ff' },
    moves: [
      { id: 'combo', name: 'Ice Lance', hits: 2, mult: 0.7, range: 3.6, windup: 0.35, cd: 3.5 },
      { id: 'lunge', name: 'Frost Step', mult: 0.8, range: 9, windup: 0.4, cd: 6, back: true },
      { id: 'ring', name: 'Glacial Ring', mult: 0.6, radius: 7, windup: 0.8, cd: 11, kind: 'frost', slow: 4 },
    ],
  },
  storm_dragon: {
    name: 'Thunderhorn', height: 3.4, run: 9, bulk: 1, horns: 2, blades: false, crack: '#9ae8ff',
    colors: { scales: '#2c3e5a', belly: '#9ab0c8', horn: '#d8d8e0', eye: '#9ae8ff', wing: '#1e2a40', glow: '#a8e0ff' },
    moves: [
      { id: 'combo', name: 'Arc Claw', hits: 2, mult: 0.65, range: 3.2, windup: 0.35, cd: 3.5 },
      { id: 'blink', name: 'Lightning Dash', mult: 1, range: 18, windup: 0.5, cd: 7 },
      { id: 'ring', name: 'Thunderclap', mult: 0.7, radius: 6, windup: 0.8, cd: 10, kind: 'storm', stun: 1.2 },
    ],
  },
  dragon_king: {
    name: 'Starborn Sovereign', height: 4, run: 8, bulk: 1.1, horns: 8, blades: false, crack: '#d8a0ff', cosmic: true,
    colors: { scales: '#1c1440', belly: '#5a4a9a', horn: '#f0e8ff', eye: '#d8a0ff', wing: '#3a1470', glow: '#c080ff' },
    moves: [
      { id: 'combo', name: 'Star Blade', hits: 3, mult: 0.6, range: 3.6, windup: 0.4, cd: 4 },
      { id: 'blink', name: 'Comet Step', mult: 1.1, range: 20, windup: 0.45, cd: 6 },
    ],
  },
};
export const warriorFormOf = (beastId) => WARRIOR_FORMS[beastId] || null;

// ---------- nests ----------
// what each lair's nest is built as (world/hatchery.js)
export const NEST_LOOK = {
  fire_dragon: 'basalt', frost_dragon: 'icespires', storm_dragon: 'lodestone', dragon_king: 'starthrone',
  fire_wyvern: 'scorched', frost_wyvern: 'snowring', peak_wyvern: 'stones',
};
// Astrazhar's egg: one of a kind, bound to the Star Throne; it cannot be taken
export const STAR_EGG = { shell: '#0c0814', mark: '#a040ff', glow: '#b060ff', size: 1.2 };

// ---------- what a dragon player may choose for themselves (character.look) ----------
// ('' = the bloodline's own colour)
export const DRAGON_LOOK_OPTIONS = {
  horns: { label: 'Horn style', options: [['swept', 'Swept back'], ['curled', 'Curled'], ['straight', 'Straight up'], ['crown', 'Crown of points']] },
  hornColor: { label: 'Horn colour', options: [['', 'Bloodline'], ['#e8dcc4', 'Bone'], ['#16141a', 'Obsidian'], ['#d9a93a', 'Gold'], ['#9aa4b0', 'Silver'], ['#7a2a1e', 'Blood red']] },
  belly: { label: 'Belly plates', options: [['', 'Bloodline'], ['#d89a4a', 'Amber'], ['#b8c8dc', 'Pale silver'], ['#e8d6a0', 'Cream gold'], ['#6a6070', 'Smoke'], ['#3a2a24', 'Dark umber']] },
  wing: { label: 'Wing skin', options: [['', 'Bloodline'], ['#5a1414', 'Wine'], ['#16264a', 'Ink blue'], ['#1a141e', 'Night'], ['#4a2e14', 'Rust'], ['#2a4a2e', 'Moss']] },
};
// how each horn style bends and stands (bend, tilt back, length)
export const HORN_STYLES = {
  swept: { bend: 0.9, rx: -1.25, len: 1 },
  curled: { bend: 2.6, rx: -0.9, len: 1.15 },
  straight: { bend: 0.25, rx: -0.55, len: 0.95 },
  crown: { bend: 0.5, rx: -0.4, len: 0.7, ring: true },
};
// only known choices are kept (anything else falls back to the bloodline's)
export function cleanDragonLook(look = {}) {
  const out = {};
  for (const [k, f] of Object.entries(DRAGON_LOOK_OPTIONS)) {
    const v = String(look[k] ?? '').toLowerCase();
    const ok = f.options.some(([id]) => id === v);
    if (ok && v) out[k] = v;
  }
  return out;
}
