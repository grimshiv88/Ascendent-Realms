// How tall each race stands (metres), in its monster form and in its humanoid form. Kept apart from
// the character models so the plans of rooms, beds and doorways (data/homes.mjs) can size themselves
// to whoever lives there without loading anything drawn.
const BODY_H = {
  elf: 1.95, dwarf: 1.35, hobbit: 1.05, giant: 4.0, beastkin: 1.86,
  goblin: [1.0, 1.55], slime: [0.75, 1.7], fairy: [0.3, 1.6], lizardman: [0.7, 2.0], naga: [1.4, 1.9], dragonewt: [1.6, 1.9],
};
export function bodyHeight(raceId, form) {
  const h = BODY_H[raceId];
  if (Array.isArray(h)) return form === 'humanoid' ? h[1] : h[0];
  return h || 1.8;
}
