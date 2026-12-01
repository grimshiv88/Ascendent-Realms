// What the Codex knows that lives in the game's drawing code rather than in its shared rules
// (public/js/data): the wild monsters and the people you meet. Kept in step with the game by
// test/codex.test.js, which fails if a wild monster here no longer matches public/js/world/creatures.js.

// [id, name, lowest level, highest level, attacks on sight?, drops]
export const WILD_MONSTERS = [
  ['slime', 'Wild Slime', 1, 3, false, ['slime_gel']],
  ['goblin', 'Wild Goblin', 1, 8, true, ['goblin_ear', 'bread']],
  ['hobgoblin', 'Hobgoblin', 8, 18, true, ['goblin_ear', 'herb', 'rusty_sword']],
  ['chieftain', 'Goblin Chieftain', 18, 35, true, ['goblin_ear', 'potion', 'hand_axe', 'iron_dagger']],
  ['goblinlord', 'Goblin Lord', 35, 60, true, ['goblin_ear', 'potion', 'iron_sword', 'chainmail']],
  ['ogrelord', 'Cragmaul Lord', 60, 100, true, ['goblin_ear', 'big_potion', 'war_axe', 'iron_mace']],
  ['emperor', 'Goblin Emperor', 100, 150, true, ['big_potion', 'knight_blade', 'steel_plate']],
  ['lizard', 'Marsh Lizard', 6, 11, true, ['lizard_scale']],
  ['serpent', 'Swamp Serpent', 10, 15, true, ['serpent_fang']],
  ['wisp', 'Glimmermote', 4, 8, false, ['fae_dust']],
  ['drake', 'Young Drake', 20, 30, true, ['drake_horn', 'potion']],
  ['frostslime', 'Frost Slime', 14, 20, true, ['frost_core', 'slime_gel']],
  ['sandlizard', 'Sand Lizard', 12, 18, true, ['lizard_scale', 'cactus_flesh']],
];
// the land each kind is most at home in (region ids from data/world-layout.mjs)
export const MONSTER_LANDS = {
  slime: ['heart', 'warrens', 'fae'], goblin: ['heart', 'warrens'], hobgoblin: ['warrens'], chieftain: ['warrens'], goblinlord: ['warrens'],
  ogrelord: ['warrens'], emperor: ['warrens'], lizard: ['mire'], serpent: ['mire'], wisp: ['fae'], drake: ['peaks'], frostslime: ['frost'], sandlizard: ['sun'],
};

// People of the realm who are not players: [id, name, where you meet them, what they are to you]
export const PEOPLE = [
  ['overlord', 'Overlord', 'A Monster King\'s keep', 'The strongest of a Monster King\'s court, a breath below the King. They leave you alone unless you strike first.'],
  ['royal_guard', 'Royal Guard', 'A Monster King\'s keep', 'The guards of a Monster King\'s castle. They turn on any outsider who comes close, so only monsters walk past them freely.'],
  ['floor_boss', 'Floor Boss', 'A Monster King\'s keep', 'Each floor of a King\'s keep has a boss who fights whoever climbs up to them. The throne room is at the top.'],
  ['gladiator', 'Gladiator', 'The Colosseum, Central City', 'The Colosseum\'s practice fighter. A bout with the Gladiator costs nothing and never costs a life, and they yield when beaten.'],
  ['blacksmith', 'Blacksmith', 'Forges in every city', 'Forges weapons and armour from ore, merges gear of the same kind into something stronger, coats blades and mints ore into coins.'],
  ['banker', 'Banker', 'The Bank of the Realm', 'Keeps your coins safe, changes money between the lands\' own notes, gives halal loans with nothing added on top, and buys oil.'],
  ['estate_agent', 'Real Estate agent', 'The Real Estate office', 'Sells and rents the houses of the city, from shacks in the Dump to manors on the noble rings.'],
  ['teacher', 'Academy teacher', 'The Academy', 'Teaches the children of the city. Training on a school\'s mat raises a child\'s odds of that class at the Ceremony of Revealing.'],
  ['parents', 'Your parents', 'Your family\'s house', 'Every character is a Construct, born to two parents of the townsfolk, who made it together. Their jobs lean a young Construct towards a class, and they hope for a visit now and then.'],
  ['stallholder', 'Stallholders and shopkeepers', 'Markets and shop streets', 'The townsfolk who keep the realm\'s shops and stalls. They buy as well as sell, though for less than the price on the shelf.'],
  ['townsfolk', 'Townsfolk', 'Every city and village', 'The people who live in the cities: shoppers, idlers and children at play. Stop beside one and they have a word for you.'],
];

// how each temper of animal behaves when you come near
export const TEMPERS = { shy: 'Runs when you come near', calm: 'Stays calm unless struck', fierce: 'Attacks on sight' };
