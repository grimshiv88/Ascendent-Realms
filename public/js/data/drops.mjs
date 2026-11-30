// Things players drop on the ground (thrown from the hand, see world/drops.js). Anyone close by can
// pick one up; animals take in the cells and fuel they run on, and monsters snatch whatever they find (a monster
// that took something lets it fall again when it dies). The server keeps every drop (server/drops.js),
// so only one player can ever pick a thing up.
import { ITEMS } from './items.mjs';

export const LAST_MS = 30 * 60 * 1000;   // a drop nobody picks up is gone after 30 minutes
export const CARRY_MS = 2 * 3600 * 1000; // a thing a monster carries off is lost after 2 hours (if it never dies)
export const PICK_NEAR = 2.5;            // metres: how close you must stand to pick a thing up
export const SEE_FAR = 80;               // metres: drops further away than this are not sent to you
export const MAX_SEEN = 60;              // ...and at most this many at once
export const MAX_MINE = 40;              // one player can have at most this many things lying about
export const SCENT = 22;                 // metres: animals and monsters notice a drop this close

const MEAT = /^(raw|cooked)_/;
// Will this wild animal take the thing in? Calm ones take fuel plants and plain cells; hunters
// (wolves, bears...) take animal cells. Monsters take in any cell and carry off everything else.
export function animalEats(animal, id) {
  const it = ITEMS[id];
  if (!it || !animal) return false;
  if (animal.temper === 'fierce') return MEAT.test(id) || id === 'roast_meat';
  return !!it.feed || ['berries', 'herb', 'cactus_flesh', 'bread', 'reed'].includes(id);
}
export const isFood = (id) => ITEMS[id]?.kind === 'food' || MEAT.test(id);

// A drop as it is sent to the games: where it lies, what it is, and who dropped it
export function view(r) {
  return { id: r.id, x: r.x, y: r.y, z: r.z, h: r.h, item: r.item, by: r.by, at: r.at };
}

// Where a drop lands: a little in front of the one who threw it (the server keeps it to that)
export const THROW = 1.6;
export function landing(x, z, heading, d = THROW) {
  return { x: x + Math.sin(heading) * d, z: z + Math.cos(heading) * d };
}
