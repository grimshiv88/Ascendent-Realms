// The hotbar: a row of quick slots at the bottom of the screen for the things you reach for most
// (weapons, tools, food, potions, torches). Each slot points at something in your bag; the bag stays
// the one place things are kept, so nothing is ever lost from a slot (an empty one shows greyed
// until you have that thing again). Saved as character.hotbar and the slot in hand as hotPick.
export const HOT_SLOTS = 8;

// a slot: { k: the bag key it was set from (a gear piece's id, or the item id), id: the item id }
const KEY_RE = /^[A-Za-z0-9_:]{1,40}$/;
export function cleanHotbar(list) {
  const out = Array.from({ length: HOT_SLOTS }, () => null);
  if (!Array.isArray(list)) return out;
  list.slice(0, HOT_SLOTS).forEach((s, i) => {
    if (s && typeof s.k === 'string' && typeof s.id === 'string' && KEY_RE.test(s.k) && /^[a-z0-9_]{1,40}$/.test(s.id)) out[i] = { k: s.k, id: s.id };
  });
  return out;
}
export const cleanHotPick = (n) => (Number.isInteger(n) && n >= 0 && n < HOT_SLOTS ? n : 0);
