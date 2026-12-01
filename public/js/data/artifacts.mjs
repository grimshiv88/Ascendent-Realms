// The Artifacts of the realm: fourteen pieces of gear, each of which exists once in the whole world.
// Each rests with a guardian. Whoever beats that guardian while the artifact is still in its
// resting place takes it; after that the guardian has nothing more to give until it comes back.
//
// One bearer at a time (the game's server keeps the list: see server/artifacts.js). An artifact
// can't be sold, traded, dropped, merged, put on a stand or given by an admin as an ordinary item.
// It goes back to its guardian when its bearer dies for good, or stays away from the realm for
// ARTIFACT_AWAY_MS.
//
//   guard: what must be beaten: 'beast:<id>' (data/beasts.mjs), 'castle:<race>' (the Keeper of the
//          Hoard in that King's Treasury), 'tower:<site id>' (its Warden), 'cave:<cave id>' (its
//          boss) or 'secret:<cave id>' (a chest in one of its secret rooms)
//   level: the level a character needs before the artifact will go with them
//   rests: where the legends say it lies (shown to players)
//   item:  the piece itself (an ITEMS entry: see data/items.mjs). `gift` is what it adds to its
//          wearer on top of its power or defence; `art` names a weapon's own skill.

const weapon = (type, o) => ({ kind: 'weapon', type, chop: 1, ...o });
const armour = (slot, o) => ({ kind: 'armour', slot, ...o });

export const ARTIFACTS = {
  nightfall: {
    guard: 'beast:dragon_king', level: 600, rests: 'On the Star Throne, under Astrazhar, King of the Wild Dragons',
    item: weapon('sword', { name: 'Nightfall, the Star-Forged Blade', icon: '🌌', power: 170, speed: 0.42, chop: 1.4, effect: { id: 'drain', chance: 1 }, gift: { hp: 1500, atk: 60 }, art: 'Starfall Requiem',
      text: 'Hammered from a star that fell on the highest peak before the first city was built. Astrazhar has slept on it ever since, and a night sky still turns inside the blade.' }),
  },
  cinderheart: {
    guard: 'beast:fire_dragon', level: 300, rests: 'In the fire of the Dragon Peaks, with a Fire Dragon',
    item: weapon('axe', { name: 'Cinderheart', icon: '🔥', power: 150, speed: 0.7, chop: 6, effect: { id: 'burn', chance: 0.6 }, gift: { atk: 80, def: 20 }, art: 'Heart of the Volcano',
      text: 'An axe whose head was never forged: it was cut from the cooled heart of a volcano. The dragons of the peaks swallowed it to keep it from the smiths.' }),
  },
  winters_tooth: {
    guard: 'beast:frost_dragon', level: 300, rests: 'On the highest ice mountain of Frostreach, with the Frost Dragon',
    item: weapon('dagger', { name: 'Winter\'s Tooth', icon: '❄️', power: 95, speed: 0.26, chop: 0.6, effect: { id: 'frost', chance: 0.6 }, gift: { atk: 40, sp: 150 }, art: 'The Longest Night',
      text: 'A fang the first Frost Dragon lost, ground to an edge by a thousand winters. It is so cold that its wounds do not bleed.' }),
  },
  stormcaller: {
    guard: 'beast:storm_dragon', level: 300, rests: 'On the highest peak of the Stonecrown Highlands, with the Storm Dragon',
    item: weapon('bow', { name: 'Stormcaller', icon: '⚡', power: 105, speed: 0.7, chop: 0.3, effect: { id: 'burn', chance: 0.5 }, gift: { atk: 50, sp: 100 }, art: 'Thunder\'s Answer',
      text: 'Strung with a thread of lightning that has never gone out. Each arrow leaves it with a crack of thunder and scorches what it strikes.' }),
  },
  tidecrown: {
    guard: 'beast:spirit_king', level: 300, rests: 'Under the still water of the great lake of Mirefall, with the Tide Warden',
    item: armour('head', { name: 'Crown of the Still Lake', icon: '👑', def: 55, mdef: 70, gift: { hp: 500, sp: 400, mdef: 40 }, look: { color: '#5ad0e8', trim: '#f0e0a0', metal: true },
      text: 'A crown of lake-pearl and pale gold. The Tide Warden wore it when the lake was a sea, and the water has remembered its shape ever since.' }),
  },
  hordebreaker: {
    guard: 'castle:goblin', level: 400, rests: 'In the Treasury of Gravelmaw Keep, with the Keeper of the Hoard',
    item: weapon('club', { name: 'Hordebreaker', icon: '🦴', power: 160, speed: 0.74, chop: 2.4, effect: { id: 'frost', chance: 0.45 }, gift: { hp: 1200, def: 30 }, art: 'Breaker of Hordes',
      text: 'The tusk of a beast too big to have a name, bound in black iron. A goblin King once held a mountain pass alone with it for nine days.' }),
  },
  gelheart_aegis: {
    guard: 'castle:slime', level: 400, rests: 'In the Treasury of the Gelid Throne, with the Keeper of the Hoard',
    item: armour('shield', { name: 'Gelheart Aegis', icon: '🛡️', def: 85, mdef: 60, gift: { hp: 2000 }, look: { color: '#3fd08a', trim: '#d8f8e6', metal: true },
      text: 'The heart of the first slime, set hard as glass in a silver rim. A blow that lands on it sinks in and is gone.' }),
  },
  moonpetal_staff: {
    guard: 'castle:fairy', level: 400, rests: 'In the Treasury of the Moonlit Spire, with the Keeper of the Hoard',
    item: weapon('staff', { name: 'Moonpetal Staff', icon: '🌙', power: 120, speed: 0.55, chop: 0.8, magic: true, effect: { id: 'drain', chance: 0.5 }, gift: { matk: 80, sp: 300 }, art: 'Moonfall',
      text: 'A branch of the tree the moon first shone on, still in flower. Its petals open at night and never fall.' }),
  },
  scalebreaker_pike: {
    guard: 'castle:lizardman', level: 400, rests: 'In the Treasury of Fenhold, with the Keeper of the Hoard',
    item: weapon('spear', { name: 'Scalebreaker Pike', icon: '🔱', power: 145, speed: 0.58, chop: 1, effect: { id: 'bleed', chance: 0.6 }, gift: { atk: 60, def: 25 }, art: 'Piercer of Kings',
      text: 'Made in the old wars to go through dragon scale, and it did. The lizardfolk took it as tribute and locked it away so it could never be turned on them.' }),
  },
  tideweave_greaves: {
    guard: 'castle:naga', level: 400, rests: 'In the Treasury of the Drowned Palace, with the Keeper of the Hoard',
    item: armour('legs', { name: 'Tideweave Greaves', icon: '🌊', def: 62, mdef: 40, gift: { sp: 200, mdef: 30, hp: 600 }, look: { color: '#2a6a8a', trim: '#9ae0d8', metal: true },
      text: 'Scales of sea-silver woven like cloth by the Undari smiths of the Drowned Palace. They move like water and turn a blade like stone.' }),
  },
  skyforged_plate: {
    guard: 'castle:dragonewt', level: 400, rests: 'In the Treasury of Emberhorn Citadel, with the Keeper of the Hoard',
    item: armour('body', { name: 'Skyforged Plate', icon: '🦺', def: 110, mdef: 50, gift: { hp: 1500, def: 40 }, look: { color: '#30406a', trim: '#e8c860', metal: true },
      text: 'Forged above the clouds in dragon fire by the first dragonewt King, and blue as the sky at dusk. No one has found the seam where it closes.' }),
  },
  ashwalker_boots: {
    guard: 'tower:tower14', level: 350, rests: 'At the top of the tallest Obsidian Spire of the Dragon Peaks, with its Warden',
    item: armour('feet', { name: 'Ashwalker Boots', icon: '🥾', def: 48, mdef: 22, gift: { hp: 400, atk: 30 }, look: { color: '#2a2226', trim: '#ff7a2a', metal: true },
      text: 'Black boots that leave glowing footprints for a breath. Their first owner walked across a lava lake in them and was not hurried.' }),
  },
  forgeheart_hammer: {
    guard: 'cave:cave257', level: 300, rests: 'In the depths of the Ruined Drake Forge, with its boss',
    item: weapon('mace', { name: 'Forgeheart Hammer', icon: '🔨', power: 155, speed: 0.76, chop: 2.2, effect: { id: 'burn', chance: 0.5 }, gift: { def: 60, mdef: 60 }, art: 'Anvil of the World',
      text: 'The hammer every great blade of the old realm was made with. When the Drake Forge fell, its last smith threw it into the deep rather than give it up.' }),
  },
  sandreaver: {
    guard: 'secret:cave272', level: 250, rests: 'Behind a cracked wall in the Buried Sandstone Tombs',
    item: weapon('sword', { name: 'Sandreaver', icon: '🗡️', power: 130, speed: 0.36, chop: 1.2, effect: { id: 'bleed', chance: 0.5 }, gift: { atk: 40, hp: 600, sp: 120 }, art: 'Sandstorm Waltz',
      text: 'A curved blade of sun-gold, walled up with the guard captain who carried it. It is as light as the hour it was buried, and twice as quick.' }),
  },
};

// Each artifact as an item: Mythic, and never for sale
export const ARTIFACT_ITEMS = Object.fromEntries(Object.entries(ARTIFACTS).map(([id, a]) => [id, { ...a.item, rank: 10, price: 0, bound: true, artifact: true }]));

export const isArtifact = (id) => Object.hasOwn(ARTIFACTS, id);
export const artifactOfGuard = (guard) => Object.keys(ARTIFACTS).find((id) => ARTIFACTS[id].guard === guard) || null;
// (every artifact has one fixed id in a bag, so it can never be there twice)
export const artifactUid = (id) => `ga${id.replace(/_/g, '')}`;

export const ARTIFACT_MAX = 3;                          // how many one character may bear at once
export const ARTIFACT_AWAY_MS = 30 * 24 * 3600 * 1000;  // a bearer gone this long loses theirs
export const ARTIFACT_NO = 'An artifact can\'t be sold, traded, dropped, merged or put away. It leaves only when its bearer dies for good.';

const GIFT_NAMES = { hp: 'HP', sp: 'GP', atk: 'ATK', matk: 'EATK', def: 'DEF', mdef: 'EDEF' };
export const giftText = (it) => Object.entries(it?.gift || {}).map(([k, v]) => `${GIFT_NAMES[k]} +${v}`).join(' · ');

// Why this character may not take the artifact (null if they may). `held` is the ids they bear now.
export function claimBar(id, character, held = []) {
  const a = ARTIFACTS[id];
  if (!a) return 'There is no such artifact.';
  if (character?.child) return 'A child is too young to bear an artifact.';
  if ((character?.level || 1) < a.level) return `${a.item.name} will not go with you yet: it needs a bearer of level ${a.level}.`;
  if (held.length >= ARTIFACT_MAX) return `You already bear ${ARTIFACT_MAX} artifacts. ${a.item.name} stays where it is.`;
  return null;
}

// A bag with exactly the artifacts in `held` and no others: one of each, under its fixed id. What a
// player set into theirs (Skill Stones, staff spells, a coating) is kept.
export function settleBag(inventory, held) {
  const due = new Set(held.filter(isArtifact));
  const out = [];
  for (const e of inventory || []) {
    if (!isArtifact(e?.id)) { out.push(e); continue; }
    if (!due.delete(e.id)) continue;
    const kept = { id: e.id, n: 1, uid: artifactUid(e.id) };
    for (const k of ['skills', 'spells', 'coat']) if (e[k]) kept[k] = e[k];
    out.push(kept);
  }
  for (const id of due) out.push({ id, n: 1, uid: artifactUid(id) });
  return out;
}

// The list everyone may see: each artifact, where the legends put it, and who bears it now.
// `holders` is { id: bearer's name }.
export const legends = (holders = {}) => Object.entries(ARTIFACTS).map(([id, a]) => ({
  id, name: a.item.name, icon: a.item.icon, level: a.level, rests: a.rests, bearer: holders[id] || null,
}));
