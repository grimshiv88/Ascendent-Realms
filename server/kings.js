// The Monster Kings' courts: who sits on each throne, the Overlords around them, and when the
// throne was last emptied. One court per monster race.
const db = require('./db');
const characters = require('./characters');
const K = require('../public/js/data/kings.mjs');
const { RACES } = require('../public/js/data/game-data.mjs');

const store = (c) => db.run('INSERT INTO courts (race, data) VALUES (?, ?) ON CONFLICT(race) DO UPDATE SET data = excluded.data', c.race, JSON.stringify(c));
async function court(race) {
  const row = await db.get('SELECT data FROM courts WHERE race = ?', race);
  const c = row ? JSON.parse(row.data) : K.startingCourt(race);
  // a King who left a challenge unanswered for two days loses the crown
  const settled = K.settleChallenge(c);
  if (settled !== c) await store(settled);
  return settled;
}

async function list() {
  const courts = await Promise.all(Object.keys(K.CASTLES).map(court));
  K.applyCourtLooks(courts); // (the server's own copy, for its messages, reads as the owner wrote it too)
  return { courts };
}

// The King of `race` was struck down by this account's character
async function slain(accountId, body) {
  const race = String(body.race || '');
  if (!K.CASTLES[race]) return { error: 'There is no such King.' };
  const c = await characters.load(accountId);
  if (!c) return { error: 'No character yet.' };
  const now = Date.now();
  const before = await court(race);
  if (now - (before.slainAt || 0) < K.KING_RETURNS_MS) return { error: 'The throne is already empty.' };
  // (the fight happens in the game, so the server asks what a real fight would: a King of level
  // KING_LEVEL can't fall to anyone under half its level, and only a monster of its own race at the
  // King's level or above takes the crown, as the Rulebook says)
  const level = c.level || 1;
  if (level < K.KING_LEVEL / 2) return { error: 'You are far too weak to have beaten a King.' };
  const by = { name: c.name, race: c.race, level, monster: RACES[c.race]?.side === 'monster' && level >= K.KING_LEVEL };
  const { court: after, crowned } = K.afterKingSlain(before, by, now);
  await store(after);
  return { ok: true, crowned, ...(await list()) };
}

// A monster player as strong as the King challenges a player King of their race
async function challenge(accountId, body) {
  const race = String(body.race || '');
  if (!K.CASTLES[race]) return { error: 'There is no such King.' };
  const c = await characters.load(accountId);
  if (!c) return { error: 'No character yet.' };
  const before = await court(race);
  const bar = K.challengeBar(before, { ...c, side: RACES[c.race]?.side });
  if (bar) return { error: bar };
  await store(K.challenge(before, c));
  return { ok: true, ...(await list()) };
}
// The King answers the challenge (only the King can)
async function answer(accountId, body) {
  const race = String(body.race || '');
  if (!K.CASTLES[race]) return { error: 'There is no such King.' };
  const c = await characters.load(accountId);
  const before = await court(race);
  if (!c || before.king.npc || before.king.name !== c.name) return { error: 'Only the King can answer.' };
  if (!before.challenge || before.challenge.settled) return { error: 'There is no challenge waiting.' };
  await store(K.answerChallenge(before));
  return { ok: true, ...(await list()) };
}

module.exports = { list, slain, challenge, answer };
