// Discoveries: what a character has worked out how to make. Nobody starts out able to build
// everything: glass, ironwork and the rest each have to be discovered, and each needs the ones
// before it, some building behind you, and materials for the experiment. Shared by the game and
// the server. A building piece names the discovery it needs with `know` (see data/building.mjs).
//
// needs: discoveries that must come first. built: how many pieces must stand on your land.
// cost: [item, how many] used up by the experiment.
export const DISCOVERIES = {
  masonry: { name: 'Stone cutting', icon: '🧱', needs: [], built: 15, cost: [['iron_ore', 4], ['log', 6]], text: 'Cutting hard stone into great square blocks, for fortress walls, turrets and gates.' },
  kiln: { name: 'Kiln firing', icon: '🔥', needs: [], built: 10, cost: [['clay', 10], ['firewood', 10]], text: 'A clay oven that holds a far hotter fire than a campfire. Hot fire is the start of glass and iron.' },
  glass: { name: 'Glassmaking', icon: '🪟', needs: ['kiln'], built: 25, cost: [['sand', 12], ['firewood', 8]], text: 'Sand melted in a kiln and blown into panes, for windows.' },
  ironwork: { name: 'Ironwork', icon: '⚒️', needs: ['kiln'], built: 25, cost: [['iron_ore', 8], ['firewood', 8]], text: 'Iron heated until it bends, for railings and for an anvil and forge of your own.' },
  lamp: { name: 'Lamp making', icon: '🏮', needs: ['glass', 'ironwork'], built: 40, cost: [['iron_ore', 6], ['sand', 6], ['fire_oil', 2]], text: 'A flame kept behind glass on an iron post, to light your land at night.' },
  wire: { name: 'Copper wire', icon: '🧵', needs: ['ironwork'], built: 50, cost: [['copper_ore', 20], ['firewood', 10]], text: 'Copper drawn out into long thin wire. Nobody knows yet what it is good for.' },
  electricity: { name: 'Electricity', icon: '⚡', needs: ['wire', 'glass'], built: 80, cost: [['copper_ore', 30], ['iron_ore', 10], ['crystal_shard', 5]], text: 'A turning magnet inside coils of wire makes a power that runs along the wire and lights a lamp with no flame.' },
};
// (listed with every discovery after the ones it needs)
export const DISCOVERY_IDS = Object.keys(DISCOVERIES);
// What a class already knows from its trade
const TRADE = { builder: ['masonry'], blacksmith: ['kiln', 'ironwork'] };

// A saved list made safe: real discoveries only, each one after everything it needs
export function cleanKnown(list, cls = null) {
  const said = new Set(Array.isArray(list) ? list : []);
  const out = new Set(TRADE[cls] || []);
  for (const id of DISCOVERY_IDS) if (said.has(id) && DISCOVERIES[id].needs.every((n) => out.has(n))) out.add(id);
  return [...out];
}
// Everything a character knows: their trade's discoveries and their own
export const knownOf = (c) => cleanKnown(c.known, c.cls);
// A discovery stays a mystery until you know everything it needs
export const inSight = (id, known) => DISCOVERIES[id].needs.every((n) => known.includes(n));

// Can this be worked out now? `built` is how many pieces stand on your land, `count(item)` what is
// in the bag. Returns 'ok', or why not: 'pick' | 'known' | 'needs' | 'built' | 'parts'
export function discoverCheck(id, known, built, count) {
  const d = DISCOVERIES[id];
  if (!d) return 'pick';
  if (known.includes(id)) return 'known';
  if (!inSight(id, known)) return 'needs';
  if (built < d.built) return 'built';
  if (!d.cost.every(([item, n]) => count(item) >= n)) return 'parts';
  return 'ok';
}
