// Achievements: marks of what an account has really done in the realm. Nothing is tracked on its own:
// each one is read from facts the game already keeps (the character, land, the Colosseum record,
// friends), so none can be claimed by hand. Once earned an achievement stays with the account, even
// after the character falls (see server/site.js, which notes the day each was first earned).
// Shared by the server and the website's Profile page.

export const GROUPS = [
  { id: 'path', name: 'The climb' },
  { id: 'craft', name: 'Skill and fortune' },
  { id: 'land', name: 'Land and home' },
  { id: 'arena', name: 'The Colosseum' },
  { id: 'folk', name: 'Company' },
];

// [id, group, name, what it takes, which fact is counted, how many]
const LIST = [
  ['first_steps', 'path', 'First steps', 'Bring a character into the realm.', 'level', 1],
  ['come_of_age', 'path', 'Come of age', 'Stand at the Ceremony of Revealing and receive your class.', 'grown', 1],
  ['apprentice', 'path', 'Apprentice', 'Reach level 10.', 'level', 10],
  ['adept', 'path', 'Adept', 'Reach level 20.', 'level', 20],
  ['veteran', 'path', 'Veteran', 'Reach level 50.', 'level', 50],
  ['elite', 'path', 'Elite', 'Reach level 100.', 'level', 100],
  ['champion', 'path', 'Champion', 'Reach level 150.', 'level', 150],
  ['hero', 'path', 'Hero', 'Reach level 200.', 'level', 200],
  ['legend', 'path', 'Legend', 'Reach level 300.', 'level', 300],
  ['mythic', 'path', 'Mythic', 'Reach level 500.', 'level', 500],
  ['sovereign', 'path', 'Sovereign', 'Reach level 700.', 'level', 700],
  ['risen_again', 'path', 'Risen again', 'Fall, and come back to the realm as a new character.', 'lives', 1],

  ['first_skill', 'craft', 'A trick learnt', 'Learn your first skill.', 'skills', 1],
  ['skilled', 'craft', 'Well practised', 'Know 5 skills.', 'skills', 5],
  ['master_of_many', 'craft', 'Master of many', 'Know 15 skills.', 'skills', 15],
  ['silver_purse', 'craft', 'A silver purse', 'Carry 1,000 Copper at once.', 'coins', 1000],
  ['gold_purse', 'craft', 'A purse of gold', 'Carry 100,000 Copper at once.', 'coins', 100000],
  ['treasury', 'craft', 'A treasury', 'Carry 1,000,000 Copper at once.', 'coins', 1000000],
  ['delver', 'craft', 'Delver', 'Beat the boss of a cave.', 'bosses', 1],
  ['deep_delver', 'craft', 'Deep delver', 'Beat the bosses of 5 different caves.', 'bosses', 5],
  ['lord_of_the_deep', 'craft', 'Lord of the deep', 'Beat the bosses of 20 different caves.', 'bosses', 20],

  ['landowner', 'land', 'Landowner', 'Buy your first plot of land.', 'plots', 1],
  ['estate', 'land', 'An estate', 'Own 10 plots of land.', 'plots', 10],
  ['dominion', 'land', 'A dominion', 'Own 100 plots of land.', 'plots', 100],
  ['householder', 'land', 'Householder', 'Own a house in a city.', 'homes', 1],
  ['cave_keeper', 'land', 'Cave keeper', 'Own a cave.', 'caves', 1],

  ['first_blood', 'arena', 'First victory', 'Win a duel in the Colosseum.', 'wins', 1],
  ['duellist', 'arena', 'Duellist', 'Win 10 duels in the Colosseum.', 'wins', 10],
  ['gladiator', 'arena', 'Gladiator', 'Win 50 duels in the Colosseum.', 'wins', 50],
  ['weekly_champion', 'arena', 'Weekly Champion', 'Win the Weekly Championship.', 'cups', 1],
  ['champion_thrice', 'arena', 'Thrice crowned', 'Win the Weekly Championship 3 times.', 'cups', 3],

  ['companion', 'folk', 'A companion', 'Make a friend.', 'friends', 1],
  ['fellowship', 'folk', 'A fellowship', 'Have 10 friends.', 'friends', 10],
  ['old_hand', 'folk', 'Old hand', 'Keep your account for 30 days.', 'days', 30],
  ['year_one', 'folk', 'A year in the realm', 'Keep your account for a year.', 'days', 365],
];
export const ACHIEVEMENTS = LIST.map(([id, group, name, text, fact, goal]) => ({ id, group, name, text, fact, goal }));
export const FACTS = [...new Set(ACHIEVEMENTS.map((a) => a.fact))];

const count = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);

// The facts achievements are read from. `c` is the character (or null), `held` what the server
// counted for the account: { plots, homes, caves, wins, cups, friends, lives, joined (ms) }.
export function factsOf(c, held = {}, now = Date.now()) {
  return {
    level: c ? count(c.level || 1) : 0,
    grown: c?.cls && c.cls !== 'child' ? 1 : 0,
    skills: count(c?.skills?.length),
    coins: count(c?.coins),
    bosses: c?.caves && typeof c.caves === 'object' ? Object.keys(c.caves).length : 0,
    plots: count(held.plots), homes: count(held.homes), caves: count(held.caves),
    wins: count(held.wins), cups: count(held.cups), friends: count(held.friends), lives: count(held.lives),
    days: held.joined ? count((now - held.joined) / 86400000) : 0,
  };
}

// The ids of every achievement these facts earn
export const earnedIds = (facts) => ACHIEVEMENTS.filter((a) => count(facts?.[a.fact]) >= a.goal).map((a) => a.id);

// How far along one achievement is: { have, goal, share (0 to 1) }
export function progressOf(a, facts) {
  const have = Math.min(a.goal, count(facts?.[a.fact]));
  return { have, goal: a.goal, share: have / a.goal };
}
