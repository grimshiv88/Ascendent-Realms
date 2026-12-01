// The Monster Kings: one per monster race, each on a throne in a castle in the race's homeland,
// with Overlords (levels 990-999) in the throne room and guards at the gate.
// Shared by the game and the server, so both agree where the castles are and who holds each crown.
import { PLACES, toWorld, sample, PLOT, addFixedFlats } from './world-layout.mjs';

export const KING_LEVEL = 1000;
export const OVERLORD_LEVELS = [990, 999];
export const NPC_OVERLORDS = 5;          // until more than this many real players reach that level
export const KING_RETURNS_MS = 24 * 3600 * 1000; // a slain NPC King's throne is filled again within a day

export const CASTLES = {
  goblin: {
    title: 'King of Goblins', race: 'goblin', home: 'warrens', castle: 'Gravelmaw Keep',
    king: 'Grukk the Undying', weapon: 'Maw of Gravelmaw (Mythic greataxe)',
    unique: 'Endless Horde: every goblin within sight fights harder while the King stands.',
    skills: ['War Cry', 'Cleave', 'Iron Hide', 'Call the Warrens'],
    names: ['Snag', 'Vrak', 'Murgle', 'Tazz', 'Krell', 'Bogroth', 'Nix', 'Grubb', 'Skarg', 'Ruttle'],
  },
  slime: {
    title: 'King of Slimes', race: 'slime', home: 'slimecaves', castle: 'The Gelid Throne',
    king: 'Oozeling the Vast', weapon: 'Heart of the Deep Gel (Mythic core)',
    unique: 'Devour: absorbs a slain foe and takes one of its skills for the fight.',
    skills: ['Acid Wave', 'Split', 'Engulf', 'Gel Armour'],
    names: ['Blorp', 'Quiv', 'Mire', 'Glimm', 'Sludge', 'Drip', 'Wob', 'Fizz', 'Gloam', 'Pudd'],
  },
  fairy: {
    title: 'King of the Lumari', race: 'fairy', home: 'glade', castle: 'The Moonlit Spire',
    king: 'Oberyl of the Thousand Lights', weapon: 'Starthorn Wand (Mythic staff)',
    unique: 'Wild Court: turns the light of the glade into blinding, healing or binding element power at will.',
    skills: ['Starfall', 'Lumari Ward', 'Dazzle', 'Blink'],
    names: ['Lumi', 'Thistle', 'Wren', 'Briar', 'Sorrel', 'Pip', 'Gossamer', 'Fen', 'Lark', 'Moth'],
  },
  lizardman: {
    title: 'King of Scales', race: 'lizardman', home: 'marsh', castle: 'Fenhold',
    king: 'Sskarath Mirefang', weapon: 'Tidebreaker (Legendary trident)',
    unique: 'Cold Blood: grows stronger with every hit it takes, until it strikes back.',
    skills: ['Tail Sweep', 'Venom Spit', 'Scale Wall', 'Ambush'],
    names: ['Ssiv', 'Krath', 'Ixel', 'Tharr', 'Zesk', 'Orrik', 'Vesh', 'Kaal', 'Ruuth', 'Sesk'],
  },
  naga: {
    title: 'King of Serpents', race: 'naga', home: 'temple', castle: 'The Drowned Palace', wet: true,
    king: 'Nahsir the Coiled', weapon: 'Fang of the Deep (Mythic glaive)',
    unique: 'Hypnotic Gaze: holds a foe still for a heartbeat with a look.',
    skills: ['Water Lash', 'Constrict', 'Venom Mist', 'Tide Call'],
    names: ['Ssela', 'Ivash', 'Naru', 'Sythe', 'Kesh', 'Lysse', 'Vasha', 'Isra', 'Thessa', 'Oshra'],
  },
  dragonewt: {
    title: 'King of Dragons', race: 'dragonewt', home: 'nests', castle: 'Emberhorn Citadel',
    king: 'Vorthax Emberhorn', weapon: 'Cinderfall (Mythic greatsword)',
    unique: 'Dragon Heart: breathes fire that burns for as long as it keeps roaring.',
    skills: ['Flame Breath', 'Wing Gust', 'Scorch Claw', 'Molten Skin'],
    names: ['Rhazz', 'Ignar', 'Skorr', 'Valka', 'Tzar', 'Kharn', 'Embra', 'Drax', 'Sorix', 'Pyra'],
  },
};

// A place for a castle: a square of 12 × 12 plots (240 m a side) of dry, fairly even land about
// 2.5 km from the homeland's waystone, so new monsters starting out there don't wander straight into it.
// The castles are palaces the size of half a city (see world/kingcastle.js), so they need room.
export const CASTLE_PLOTS = 12;
function findSpot(race) {
  const C = CASTLES[race];
  const home = PLACES.find((p) => p.id === C.home);
  const w = toWorld(home.px, home.py);
  const s = {};
  const region = home.region;
  const N = CASTLE_PLOTS;
  for (const steep of [30, 60, 120]) {
    for (const d of [2500, 2000, 3000, 1600, 3600, 1200, 4500, 6000, 7500, 9000]) {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + 0.3;
        const ix = Math.floor((w.x + Math.cos(a) * d) / PLOT) - N / 2, iz = Math.floor((w.z + Math.sin(a) * d) / PLOT) - N / 2;
        const hs = [];
        let ok = true, wet = -Infinity;
        for (let gx = 0; gx <= N && ok; gx += 2) {
          for (let gz = 0; gz <= N && ok; gz += 2) {
            sample((ix + gx) * PLOT, (iz + gz) * PLOT, s, true);
            // (the Drowned Palace of the Serpents rises from the water: its ground is raised out of the lake)
            if (s.region !== region || (!C.wet && (s.h < s.water + 2 || s.lake > 0.02))) ok = false;
            hs.push(C.wet ? Math.max(s.h, s.water + 2) : s.h);
            wet = Math.max(wet, s.water + 2);
          }
        }
        if (!ok || Math.max(...hs) - Math.min(...hs) > steep) continue;
        const avg = hs.reduce((a, b) => a + b, 0) / hs.length;
        return { ix, iz, flat: Math.round((C.wet ? Math.max(avg, wet) : avg) * 10) / 10 };
      }
    }
  }
  return null;
}

let spots = null;
// Every castle: { race, ...CASTLES[race], ix, iz (its north-west plot), flat, x, z (its middle), cell: [x, z] }
export function allCastles() {
  if (spots) return spots;
  spots = [];
  const flats = [];
  for (const race of Object.keys(CASTLES)) {
    const at = findSpot(race);
    if (!at) continue;
    const half = CASTLE_PLOTS / 2;
    spots.push({ race, ...CASTLES[race], ...at, x: (at.ix + half) * PLOT, z: (at.iz + half) * PLOT, cell: [(at.ix + half - 1) * (PLOT / 4), (at.iz + half - 1) * (PLOT / 4)] });
    for (let dx = 0; dx < CASTLE_PLOTS; dx++) for (let dz = 0; dz < CASTLE_PLOTS; dz++) flats.push({ ix: at.ix + dx, iz: at.iz + dz, flat: at.flat });
  }
  // the ground under each castle is levelled for good
  addFixedFlats(flats);
  return spots;
}
export const castleOf = (race) => allCastles().find((c) => c.race === race) || null;

// A new NPC Overlord for a castle, with a name nobody at court has yet
export function newOverlord(race, taken = [], seed = Math.random()) {
  const free = CASTLES[race].names.filter((n) => !taken.some((t) => t.endsWith(` ${n}`)));
  const names = free.length ? free : CASTLES[race].names;
  const name = names[Math.floor(seed * names.length) % names.length];
  const [lo, hi] = OVERLORD_LEVELS;
  return { name: `Overlord ${name}`, level: lo + Math.floor(((seed * 7919) % 1) * (hi - lo + 1)) };
}

// The crown of a castle at the start: the NPC King and five NPC Overlords
export function startingCourt(race) {
  return {
    race,
    king: { name: CASTLES[race].king, level: KING_LEVEL, npc: true },
    overlords: Array.from({ length: NPC_OVERLORDS }, (_, i) => ({ name: `Overlord ${CASTLES[race].names[i]}`, level: OVERLORD_LEVELS[1] - i * 2 })),
    slainAt: 0,
  };
}

// What happens when the King falls. `by` is { name, race, monster } for whoever struck the last blow.
// A monster of the King's own race takes the crown; anyone else only gets EXP and loot, and the
// strongest Overlord becomes King while a new Overlord is appointed.
export function afterKingSlain(court, by, now = Date.now()) {
  const next = { ...court, overlords: [...court.overlords], slainAt: now };
  if (by?.monster && by.race === court.race) {
    next.king = { name: by.name, level: by.level || KING_LEVEL, npc: false, crownedAt: now };
    return { court: next, crowned: true };
  }
  next.overlords.sort((a, b) => b.level - a.level);
  const heir = next.overlords.shift();
  if (heir) next.king = { name: `King ${heir.name.replace(/^Overlord /, '')}`, level: KING_LEVEL, npc: true };
  next.overlords.push(newOverlord(court.race, [next.king.name, ...next.overlords.map((o) => o.name)]));
  return { court: next, crowned: false };
}

// ---------- the Overlord's challenge ----------
// When a monster player of the King's race grows as strong as the King (level KING_LEVEL) while
// another player wears the crown, both are told at once that they must fight. The King has two real
// days to answer; a King who doesn't answer loses the crown to the challenger straight away.
export const CHALLENGE_ANSWER_MS = 2 * 24 * 3600 * 1000;
// May this character challenge the King of their race? Returns null, or the reason they can't.
export function challengeBar(court, c) {
  if (!court || !c) return 'There is no such King.';
  if (c.side !== 'monster' || c.race !== court.race) return 'Only a monster of the King\'s own race can challenge for the crown.';
  if (court.king.npc) return 'The King is not a player. Go to the castle and take the throne yourself.';
  if (court.king.name === c.name) return 'You are the King.';
  if ((c.level || 1) < KING_LEVEL) return `You must be as strong as the King first (level ${KING_LEVEL}).`;
  if (court.challenge && !court.challenge.settled) return court.challenge.by === c.name ? 'Your challenge is already sent.' : 'Another challenger is waiting for the King.';
  return null;
}
export function challenge(court, c, now = Date.now()) {
  return { ...court, challenge: { by: c.name, level: c.level, king: court.king.name, at: now, answered: false, settled: false } };
}
// The King answers: the duel will be fought (in the throne room)
export function answerChallenge(court, now = Date.now()) {
  if (!court.challenge || court.challenge.settled || court.challenge.answered) return court;
  return { ...court, challenge: { ...court.challenge, answered: true, answeredAt: now } };
}
// A challenge the King left unanswered for two days: the crown goes to the challenger and the old
// King stands among the Overlords. Returns the court unchanged otherwise.
export function settleChallenge(court, now = Date.now()) {
  const ch = court.challenge;
  if (!ch || ch.settled || ch.answered || now - ch.at < CHALLENGE_ANSWER_MS) return court;
  const old = { name: `Overlord ${court.king.name}`, level: court.king.level || KING_LEVEL, player: true };
  return {
    ...court,
    king: { name: ch.by, level: ch.level || KING_LEVEL, npc: false, crownedAt: now, byForfeit: true },
    overlords: [old, ...court.overlords.filter((o) => o.name !== `Overlord ${ch.by}`)].slice(0, Math.max(NPC_OVERLORDS, court.overlords.length)),
    challenge: { ...ch, settled: true, settledAt: now, outcome: 'forfeit' },
  };
}

// ---------- the NPC King's might, and the owner's changes to a court (Admin Board) ----------
// An NPC King's health is (8 + 3.5 a level) × 12 unless the owner set it (`hp`); `str` multiplies
// the blows the King's level and weapon give (1 = as it was).
export const kingMaxHp = (k) => k?.hp || Math.round((8 + (k?.level || KING_LEVEL) * 3.5) * 12);
export const kingStrength = (k) => k?.str || 1;
// its blows: `atk` set outright by the owner, else what its level and weapon give (`base`) × strength
export const kingAtk = (k, base) => k?.atk || Math.round(base * kingStrength(k));
export const kingDef = (k) => k?.def || 1 + (k?.level || KING_LEVEL);
// What the owner may write about each court on the Admin Board (court.looks): the crown's title, the
// castle's name, the King's weapon, Unique power and skills. Every game shows it (applyCourtLooks).
const LOOK_START = Object.fromEntries(Object.entries(CASTLES).map(([race, C]) => [race, { title: C.title, castle: C.castle, weapon: C.weapon, unique: C.unique, skills: [...C.skills] }]));
export const LOOK_MAX = { title: 60, castle: 60, weapon: 80, unique: 200, skill: 40, skills: 8 };
export const courtLooks = (court) => ({ ...LOOK_START[court?.race], ...(court?.looks || {}) });
// Every court as the owner wrote it: changes CASTLES (and the castles already found) so the title,
// the castle's name and the rest read the same everywhere
export function applyCourtLooks(courts = []) {
  for (const race of Object.keys(CASTLES)) {
    const l = courtLooks(courts.find((c) => c.race === race) || { race });
    Object.assign(CASTLES[race], l);
    const at = spots?.find((q) => q.race === race);
    if (at) Object.assign(at, l);
  }
}
// A change to a court from the board: { king: { name, level, hp, str, atk, def }, overlords: [{ name, level }],
//   looks: { title, castle, weapon, unique, skills: [] }, refill }.
// A player King is changed on their own card (their name and level are their character's), so only
// the NPC King's name, level, health and strength change here, and only the NPC Overlords' names and
// levels. Returns { court, said: [what changed] } or { error }.
export function editCourt(court, body = {}) {
  const next = { ...court, king: { ...court.king }, overlords: court.overlords.map((o) => ({ ...o })) };
  const said = [];
  const num = (v, lo, hi, what, whole = true) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < lo || n > hi || (whole && !Number.isInteger(n))) throw new Error(`${what} must be ${whole ? 'a whole number, ' : ''}${lo} to ${hi}.`);
    return whole ? n : Math.round(n * 100) / 100;
  };
  const name = (v, what) => { const t = String(v ?? '').trim().slice(0, 40); if (!t) throw new Error(`${what} needs a name.`); return t; };
  try {
    const k = body.king;
    if (k && typeof k === 'object') {
      if (!next.king.npc && Object.keys(k).length) return { error: 'A player wears this crown: change them on their own card (Players tab).' };
      if (k.name != null) { const v = name(k.name, 'The King'); if (v !== next.king.name) { said.push(`King's name ${next.king.name} → ${v}`); next.king.name = v; } }
      if (k.level != null) { const v = num(k.level, 1, 10000, 'The King\'s level'); if (v !== next.king.level) { said.push(`King's level ${next.king.level} → ${v}`); next.king.level = v; } }
      if (k.hp != null) {
        const v = k.hp === '' || k.hp === 0 ? 0 : num(k.hp, 1, 1e12, 'The King\'s health');
        if ((v || 0) !== (next.king.hp || 0)) { said.push(v ? `King's health → ${v}` : 'King\'s health back to the usual'); if (v) next.king.hp = v; else delete next.king.hp; }
      }
      if (k.str != null) {
        const v = num(k.str, 0.1, 1000, 'The King\'s strength', false);
        if (v !== kingStrength(next.king)) { said.push(`King's strength ×${kingStrength(next.king)} → ×${v}`); if (v === 1) delete next.king.str; else next.king.str = v; }
      }
      // (ATK and DEF set outright; empty or 0 is back to what its level gives)
      for (const [key, what, max] of [['atk', 'ATK', 1e9], ['def', 'DEF', 1e9]]) {
        if (k[key] == null) continue;
        const v = k[key] === '' || k[key] === 0 ? 0 : num(k[key], 1, max, `The King's ${what}`);
        if ((v || 0) !== (next.king[key] || 0)) { said.push(v ? `King's ${what} → ${v}` : `King's ${what} back to the usual`); if (v) next.king[key] = v; else delete next.king[key]; }
      }
    }
    // the words about the court: title, castle, weapon, Unique power, skills
    const L = body.looks;
    if (L && typeof L === 'object') {
      const start = LOOK_START[next.race], was = courtLooks(next), looks = { ...(next.looks || {}) };
      const text = (v, max, what) => { const t = String(v ?? '').trim().slice(0, max); if (!t) throw new Error(`${what} can't be empty.`); return t; };
      for (const [key, what] of [['title', 'The title'], ['castle', 'The castle\'s name'], ['weapon', 'The weapon'], ['unique', 'The Unique power']]) {
        if (L[key] == null) continue;
        const v = text(L[key], LOOK_MAX[key], what);
        if (v !== was[key]) said.push(`${key} ${was[key]} → ${v}`);
        if (v === start[key]) delete looks[key]; else looks[key] = v;
      }
      if (L.skills != null) {
        if (!Array.isArray(L.skills)) throw new Error('Skills must be a list.');
        const v = L.skills.map((x) => String(x ?? '').trim().slice(0, LOOK_MAX.skill)).filter(Boolean);
        if (!v.length || v.length > LOOK_MAX.skills) throw new Error(`The King needs 1 to ${LOOK_MAX.skills} skills.`);
        if (v.join('|') !== was.skills.join('|')) said.push(`skills → ${v.join(', ')}`);
        if (v.join('|') === start.skills.join('|')) delete looks.skills; else looks.skills = v;
      }
      if (Object.keys(looks).length) next.looks = looks; else delete next.looks;
    }
    // an empty throne filled at once (the NPC King sits it again in every game)
    if (body.refill) {
      if (!next.king.npc || Date.now() - (next.slainAt || 0) >= KING_RETURNS_MS) throw new Error('The throne is not empty.');
      next.slainAt = 0; said.push('the throne filled again');
    }
    if (Array.isArray(body.overlords)) {
      body.overlords.slice(0, next.overlords.length).forEach((o, i) => {
        const was = next.overlords[i];
        if (!o || was.player) return; // (a player among them is changed on their card)
        if (o.name != null) { const v = `Overlord ${name(String(o.name).replace(/^Overlord\s+/i, ''), 'An Overlord')}`; if (v !== was.name) { said.push(`${was.name} → ${v}`); was.name = v; } }
        if (o.level != null) { const v = num(o.level, 1, 10000, 'An Overlord\'s level'); if (v !== was.level) { said.push(`${was.name} level ${was.level} → ${v}`); was.level = v; } }
      });
    }
  } catch (e) { return { error: e.message }; }
  if (!said.length) return { error: 'Nothing to change.' };
  return { court: next, said };
}
