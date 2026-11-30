// Elements: how strongly a character can call on each one. Shared by the game and the server.
//   - Your own elements (your race's, your class's, and any you were born with: c.elements) are the
//     strongest in your hands: OWN_POWER.
//   - Any other element still works, but much weaker: OTHER_POWER.
//   - The element opposite one of yours fights you: you can't call on it at all (Fire and Water,
//     Earth and Wind, Light and Dark, Lightning and Nature). Someone born with both halves of a pair
//     (both are their own) can use both.
//   - Plain steel, gold and a Unique Skill belong to no element: they are as strong as they are.
//   - Since 2026-11-30 a skill or spell of an element only comes to someone whose own element it is
//     (fitsElement); skills of no element come to anyone. An admin can still give one on purpose
//     (c.elementWaived, kept by the server).
// (no imports: skills.mjs uses this, and game-data.mjs leads back to skills.mjs)

export const OPPOSITE = {
  Fire: 'Water', Water: 'Fire',
  Earth: 'Wind', Wind: 'Earth',
  Light: 'Dark', Dark: 'Light',
  Lightning: 'Nature', Nature: 'Lightning',
};
// What each element does to a foe it hits (an EFFECTS id, data/items.mjs; how it plays out:
// data/ailments.mjs). A skill or spell of an element with no effect of its own has ELEMENT_CHANCE
// of this one. Steel and Gold have none.
export const ELEMENT_FX = { Fire: 'burn', Water: 'soak', Lightning: 'shock', Nature: 'poison', Earth: 'quake', Wind: 'gust', Light: 'dazzle', Dark: 'wither' };
export const ELEMENT_CHANCE = 0.2;
export const OWN_POWER = 1.2;
export const OTHER_POWER = 0.6;

export const elementsOf = (c) => (Array.isArray(c?.elements) ? c.elements : []);

// 'own', 'other', 'opposite' or 'none' (no element: steel, gold, an unknown name)
export function affinity(c, el) {
  if (!OPPOSITE[el]) return 'none';
  const mine = elementsOf(c);
  if (mine.includes(el)) return 'own';
  return mine.some((e) => OPPOSITE[e] === el) ? 'opposite' : 'other';
}
// whether a skill or spell of element `el` may be held: one of your own elements, or none at all
export function fitsElement(c, el) { const a = affinity(c, el); return a === 'own' || a === 'none'; }
// the same for one skill or spell by id, counting the ones an admin gave on purpose
export const mayHold = (c, id, el) => fitsElement(c, el) || (Array.isArray(c?.elementWaived) && c.elementWaived.includes(id));
// how strong a blow in element `el` is in this character's hands (0: they can't use it)
export function elementPower(c, el) {
  const a = affinity(c, el);
  return a === 'own' ? OWN_POWER : a === 'other' ? OTHER_POWER : a === 'opposite' ? 0 : 1;
}
// the element of yours that `el` is opposite to (for the message), or null
export const opposedBy = (c, el) => elementsOf(c).find((e) => OPPOSITE[e] === el && !elementsOf(c).includes(el)) || null;
// why a skill or spell can't be used, in words, or '' when it can
export function blockedText(c, el, name) {
  const mine = opposedBy(c, el);
  return mine ? `${name} is ${el}, the opposite of your ${mine}: you can't call on it` : '';
}
// a short tag for windows: "Your element", "Weaker (60%)", "Opposite: can't use"
export function affinityTag(c, el) {
  const a = affinity(c, el);
  return a === 'own' ? `Your element (${Math.round(OWN_POWER * 100)}%)` : a === 'other' ? `Not your element (${Math.round(OTHER_POWER * 100)}%)` : a === 'opposite' ? 'Opposite element: can\'t use' : '';
}
