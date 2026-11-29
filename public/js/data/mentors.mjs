// Masters who teach secret techniques. Shared by the game and the server.
//
// Each secret technique has two masters: one in the Central City for players, and one in a monster
// city for monsters (no one may enter a city of the other side). A master stands on a training mat
// in the quarter that fits their rank: the Dump for the lowest, Castle Hill for the highest.
// Talk to a master, and once you are of their level they let you prove yourself in a sparring bout:
// their blows only come off your bout HP, never your real HP, and nobody is hurt. Beat them and they
// teach you their technique, which is yours for life. Lose and they want you to train for a while
// before you ask again. A secret technique is never given at random, never drops as a Skill Stone,
// and can't be taught twice. A master whose element is the opposite of yours can't teach you.

// [id, name, icon, rank (a letter), element look, body move, numbers, short text, description]
// (the numbers have the same shape as in skills.mjs; secret techniques are a little stronger than
// other skills of their rank, as is right for something a master spent a life on)
export const SECRET_SKILLS = [
  ['secret_mountain_fist', 'Mountain Fist', '⛰️', 'E', 'Earth', 'thrust', { type: 'strike', mult: 2.6, sp: 10, cd: 6, stun: 1.2 }, 'A punch with the weight of a mountain behind it.',
    'You root your feet, breathe out and drive one fist forward from the hips. The foe is knocked senseless for a moment. An old dwarven way of fighting with nothing but your hands.'],
  ['secret_gutter_step', 'Gutter Step', '🐀', 'D', 'Dark', 'shadow', { type: 'dash', mult: 2.6, dist: 10, sp: 12, cd: 7, effect: { id: 'bleed', chance: 0.4 } }, 'Slip through the shadows and cut on the way past.',
    'You drop low, vanish into the shadows for a heartbeat and come out ten metres on, with a cut behind you. Learned in alleys, where the quick live and the slow do not.'],
  ['secret_cinder_breath', 'Cinder Breath', '🌋', 'C', 'Fire', 'lance', { type: 'bolt', mult: 3.2, reach: 18, sp: 22, cd: 10, effect: { id: 'burn', chance: 0.8 } }, 'Breathe a stream of hot cinders at a far foe.',
    'You draw the heat of your whole body into your chest and breathe it out as a stream of glowing cinders. It reaches far, and what it touches nearly always burns.'],
  ['secret_patient_ooze', 'Patient Ooze', '🫧', 'C', 'Water', 'nova', { type: 'sweep', mult: 1.6, radius: 5, sp: 20, cd: 16, stun: 3, hold: 4 }, 'Everything round you sinks into clinging ooze.',
    'The ground round you turns to thick, clinging ooze. Foes stick fast for a moment and wade at half speed for longer. The slimes say a patient fighter never needs to chase.'],
  ['secret_moonlit_mend', 'Moonlit Mend', '🌙', 'B', 'Light', 'pray', { type: 'heal', pct: 55, sp: 24, cd: 40 }, 'Pale moonlight closes your wounds.',
    'You stand still and let a pale, cool light settle over you. More than half your HP comes back. The fairies of the glades keep this one for their own.'],
  ['secret_silver_wind', 'Silver Wind', '🌬️', 'B', 'Wind', 'scythe', { type: 'sweep', mult: 2.6, radius: 4.5, sp: 20, cd: 9, effect: { id: 'bleed', chance: 0.5 } }, 'A ring of cuts as fast as the wind.',
    'Your blade moves so fast it sings, and every foe near you is cut before they see it move. The elven blade-dancers pass it from master to pupil, one at a time.'],
  ['secret_dragon_scale', 'Dragon Scale', '🐲', 'A', 'Fire', 'brace', { type: 'buff', stat: 'def', pct: 90, secs: 20, sp: 25, cd: 45 }, 'Your skin hardens like a dragon\'s scales.',
    'You brace and your skin hardens into overlapping scales that glow like embers at the edges. For a while blows that would floor you barely leave a mark.'],
  ['secret_thousand_petals', 'Thousand Petals', '🌸', 'S', 'Nature', 'nova', { type: 'sweep', mult: 4.4, radius: 7, magic: true, sp: 44, cd: 22, drain: 0.15 }, 'A storm of razor petals bursts out from you.',
    'A thousand petals burst out round you, each one sharp as a blade, and some of the life they cut comes back to you. Uses MATK.'],
  ['secret_coiling_fang', 'Coiling Fang', '🐍', 'SS', 'Nature', 'thrust', { type: 'strike', mult: 6, sp: 50, cd: 24, stun: 2, effect: { id: 'poison', chance: 1 } }, 'Coil, then strike like a serpent: always poisons.',
    'You draw back like a coiled snake and strike faster than the eye can follow. The foe is pinned by the shock and always poisoned. The naga say no one has ever dodged it twice.'],
  ['secret_tide_breaker', 'Tide Breaker', '🌊', 'SSS', 'Water', 'stomp', { type: 'sweep', mult: 6.5, radius: 9, sp: 70, cd: 40, stun: 3 }, 'Stamp once and a wave of force breaks over every foe.',
    'You lift your foot and bring it down like the sea breaking on rocks. A wall of force rolls out nine metres, smashes every foe it meets and leaves them pinned. Only the greatest master of the mire knows it.'],
];

// The quarter a master stands in, by the rank of what they teach (so they can be reached by
// anyone of their level: see PASS_LEVEL in citypass.mjs)
export const RANK_QUARTER = { F: 'dump', E: 'dump', D: 'dump', C: 'common', B: 'common', A: 'noble', S: 'noble', SS: 'castle', SSS: 'castle' };
// the level you must be to ask for a bout (the level the technique's rank begins at, see SKILL_RANKS)
export const RANK_LEVEL = { F: 1, E: 25, D: 100, C: 175, B: 250, A: 375, S: 500, SS: 750, SSS: 1000 };

// The masters. `teaches`: a secret technique; `city`: a place id; `race`: their look.
export const MENTORS = [
  // the Central City: for players
  { id: 'brannoc', name: 'Brannoc Stonefist', title: 'Master of the Mountain Fist', race: 'dwarf', city: 'central', teaches: 'secret_mountain_fist' },
  { id: 'tibbet', name: 'Tibbet Quickfoot', title: 'Master of the Gutter Step', race: 'hobbit', city: 'central', teaches: 'secret_gutter_step' },
  { id: 'harrow', name: 'Harrow Emberhide', title: 'Master of the Cinder Breath', race: 'beastkin', city: 'central', teaches: 'secret_cinder_breath' },
  { id: 'gundra', name: 'Gundra the Still', title: 'Master of the Patient Ooze', race: 'giant', city: 'central', teaches: 'secret_patient_ooze' },
  { id: 'elowen', name: 'Elowen Moonbrook', title: 'Master of the Moonlit Mend', race: 'elf', city: 'central', teaches: 'secret_moonlit_mend' },
  { id: 'sylwen', name: 'Sylwen Ashleaf', title: 'Master of the Silver Wind', race: 'elf', city: 'central', teaches: 'secret_silver_wind' },
  { id: 'dorrik', name: 'Dorrik Flamebeard', title: 'Master of the Dragon Scale', race: 'dwarf', city: 'central', teaches: 'secret_dragon_scale' },
  { id: 'faelin', name: 'Faelin Thornsong', title: 'Master of the Thousand Petals', race: 'elf', city: 'central', teaches: 'secret_thousand_petals' },
  { id: 'rusk', name: 'Rusk Longtooth', title: 'Master of the Coiling Fang', race: 'beastkin', city: 'central', teaches: 'secret_coiling_fang' },
  { id: 'ostra', name: 'Ostra Deepstride', title: 'Master of the Tide Breaker', race: 'giant', city: 'central', teaches: 'secret_tide_breaker' },
  // the monster cities: for monsters
  { id: 'grakk', name: 'Grakk Rockjaw', title: 'Master of the Mountain Fist', race: 'goblin', city: 'ashgrave', teaches: 'secret_mountain_fist' },
  { id: 'grizzek', name: 'Grizzek One-Ear', title: 'Master of the Gutter Step', race: 'goblin', city: 'ashgrave', teaches: 'secret_gutter_step' },
  { id: 'vhaerax', name: 'Vhaerax the Cinder Sage', title: 'Master of the Cinder Breath', race: 'dragonewt', city: 'emberfall', teaches: 'secret_cinder_breath' },
  { id: 'murk', name: 'Old Murk', title: 'Master of the Patient Ooze', race: 'slime', city: 'ashgrave', teaches: 'secret_patient_ooze' },
  { id: 'liora', name: 'Liora Glimmerwing', title: 'Master of the Moonlit Mend', race: 'fairy', city: 'lumenhollow', teaches: 'secret_moonlit_mend' },
  { id: 'zephyra', name: 'Zephyra Galewing', title: 'Master of the Silver Wind', race: 'fairy', city: 'lumenhollow', teaches: 'secret_silver_wind' },
  { id: 'korrath', name: 'Korrath Scalewall', title: 'Master of the Dragon Scale', race: 'dragonewt', city: 'emberfall', teaches: 'secret_dragon_scale' },
  { id: 'thistle', name: 'Thistle Brightbloom', title: 'Master of the Thousand Petals', race: 'fairy', city: 'lumenhollow', teaches: 'secret_thousand_petals' },
  { id: 'sesska', name: 'Sesska of the Reeds', title: 'Master of the Coiling Fang', race: 'naga', city: 'mirehaven', teaches: 'secret_coiling_fang' },
  { id: 'ghorr', name: 'Ghorr Tidecaller', title: 'Master of the Tide Breaker', race: 'lizardman', city: 'mirehaven', teaches: 'secret_tide_breaker' },
];
export const MENTOR = Object.fromEntries(MENTORS.map((m) => [m.id, m]));
export const SECRET_IDS = SECRET_SKILLS.map((s) => s[0]);
const RANK_OF = Object.fromEntries(SECRET_SKILLS.map((s) => [s[0], s[3]]));
export const mentorRank = (m) => RANK_OF[m.teaches];
export const mentorLevel = (m) => RANK_LEVEL[mentorRank(m)];
export const mentorQuarter = (m) => RANK_QUARTER[mentorRank(m)];
export const mentorsIn = (cityId) => MENTORS.filter((m) => m.city === cityId);

// the bout: the master fights a little above your level (never below their own), with far more HP
// and harder blows than a monster of that level; you have your full HP for the bout; it ends after
// BOUT_MS, or if you walk more than BOUT_REACH metres from the mat
export const BOUT = { over: 5, hp: 2.5, hit: 1.6 };
export const BOUT_MS = 3 * 60 * 1000;
export const BOUT_REACH = 30;
// after a lost bout, the master wants you to train this long before you ask again
export const RETRY_MS = 10 * 60 * 1000;
export const boutLevel = (m, level) => Math.max(mentorLevel(m), level || 1) + BOUT.over;

// What a master says when you come to them, and whether they will spar:
// { ok, line } (`known`: the secret techniques you know, `lost`: when you last lost to each master,
// `opposite(el)`: whether that element is the opposite of yours)
export function mentorAnswer(m, c, { known, lost, opposite, now = Date.now(), el }) {
  const tech = m.teaches;
  if (known.includes(tech)) return { ok: false, done: true, line: 'You already carry my technique. Use it well, and train every day.' };
  const need = mentorLevel(m);
  if ((c.level || 1) < need) return { ok: false, line: `You are not ready. Come back when you are level ${need}, and I will see what you are made of.` };
  if (el && opposite(el)) return { ok: false, line: `My way is the way of ${el}, and your own element fights it. I can't teach you, and no one can.` };
  const wait = (lost?.[m.id] || 0) + RETRY_MS - now;
  if (wait > 0) return { ok: false, line: `Not yet. Train some more and come back in ${Math.ceil(wait / 60000)} minute${wait > 60000 ? 's' : ''}.` };
  return { ok: true, line: 'So you want to learn. Words prove nothing: beat me in a sparring bout and I will teach you. Nobody gets hurt, but I will not go easy on you.' };
}
