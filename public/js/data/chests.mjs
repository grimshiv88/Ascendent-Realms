// Storage chests: bought in a shop, set down on a floor or foundation on your own land, and filled
// with whatever you want to keep safe. Only the owner can open one. Shared by the game and the
// server, so both agree on sizes, room and what may go in.
import { ITEMS, stacksOf, stackKey } from './items.mjs';
import { isArtifact } from './artifacts.mjs';

// The chests are items (items.mjs, `chest`: how many spaces it has); the item id is also the
// piece's type once it stands on your land (building.mjs)
export const CHEST_IDS = ['wood_chest', 'iron_chest', 'strongbox'];
export const isChest = (id) => CHEST_IDS.includes(id);
export const chestSlots = (id) => ITEMS[id]?.chest || 0;
export const MAX_CHESTS = 10;          // per player
export const CHEST_RULES = `Buy a chest in the Shop or a furniture shop, stand on a floor or foundation you built on your own land (bought or rented), and choose "Set it down here" in your Bag. Only you can open your chests. Things inside take spaces like the bag: the same things share one space. Up to ${MAX_CHESTS} chests each. Empty a chest to pick it up again.`;

// how many spaces a chest's things take (the same things share one, as in the bag)
export const chestSpaces = (items) => stacksOf(items || []).length;

// Put `add` (bag entries) into a chest holding `items` with `slots` spaces.
// Returns { items } (the new contents) or { error }. Piles of the same thing join up.
export function putIn(items, add, slots) {
  const next = (items || []).map((e) => ({ ...e }));
  for (const e of add) {
    if (!e || !ITEMS[e.id]) return { error: 'That is not a real thing.' };
    if (isArtifact(e.id)) return { error: 'An artifact never leaves its bearer.' };
    if (isChest(e.id)) return { error: 'A chest can\'t go inside a chest.' };
    if (e.uid) {
      if (next.some((x) => x.uid === e.uid)) return { error: 'That is in the chest already.' };
      next.push({ ...e, n: 1 });
    } else {
      const pile = next.find((x) => !x.uid && x.id === e.id);
      if (pile) pile.n += e.n; else next.push({ ...e });
    }
  }
  if (chestSpaces(next) > slots) return { error: `It won't all fit: the chest has ${slots} spaces.` };
  return { items: next };
}

// Take things out: `want` is a list of { key, n } (key: a stack key as in the bag, n: how many).
// Returns { items, out } (what is left, and the entries taken) or { error }.
export function takeOut(items, want) {
  const left = (items || []).map((e) => ({ ...e }));
  const out = [];
  for (const w of want) {
    let n = Math.max(1, Math.floor(Number(w?.n) || 1));
    const match = left.filter((e) => stackKey(e) === w?.key);
    if (!match.length) return { error: 'That is not in the chest.' };
    for (const e of match) {
      if (n <= 0) break;
      if (e.uid) { out.push(e); left.splice(left.indexOf(e), 1); n--; continue; }
      const k = Math.min(n, e.n);
      out.push({ ...e, n: k });
      e.n -= k; n -= k;
      if (!e.n) left.splice(left.indexOf(e), 1);
    }
  }
  return { items: left, out };
}
