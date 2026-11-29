// Paying the Guild to change your class or race (see public/js/data/standing.mjs for the rules).
// The change is made here, on the saved character, and the game loads the character again.
const db = require('./db');
const characters = require('./characters');
const S = require('../public/js/data/standing.mjs');
const G = require('../public/js/data/game-data.mjs');

// does this character sit on a Monster Court (as its King or an Overlord)?
async function onCourt(c) {
  const row = await db.get('SELECT data FROM courts WHERE race = ?', c.race);
  if (!row) return false;
  const court = JSON.parse(row.data);
  return [court.king, ...(court.overlords || [])].some((m) => m && !m.npc && m.name === c.name);
}

// body: { cls } or { race }
async function change(accountId, body = {}, now = Date.now()) {
  const c = await characters.load(accountId);
  if (!c) return { error: 'No character yet.' };
  const cls = typeof body.cls === 'string' ? body.cls : null;
  const race = !cls && typeof body.race === 'string' ? body.race : null;
  if (!cls && !race) return { error: 'Choose a class or a race.' };
  const why = S.changeBlocked(c, { cls, race, crowned: race ? await onCourt(c) : false }, now);
  if (why) return { error: why };
  const from = cls ? G.CLASSES[c.cls].name : G.RACES[c.race].name;
  if (cls) { if (!G.changeClass(c, cls)) return { error: 'That class can\'t be taken.' }; c.coins -= S.CLASS_CHANGE; }
  else { if (!G.changeRace(c, race)) return { error: 'That race can\'t be taken.' }; c.coins -= S.RACE_CHANGE; }
  c.changedAt = now;
  c.adminRev = (c.adminRev || 0) + 1; // (an open game loads the character again instead of saving its old copy)
  await characters.store(accountId, c);
  return { ok: true, from, to: cls ? G.CLASSES[cls].name : G.RACES[race].name };
}

// Take a hidden class whose deed is done (public/js/data/hiddenclasses.mjs): free. body: { cls }
async function awaken(accountId, body = {}) {
  const c = await characters.load(accountId);
  if (!c) return { error: 'No character yet.' };
  const why = G.awakenClass(c, typeof body.cls === 'string' ? body.cls : '');
  if (why) return { error: why };
  c.adminRev = (c.adminRev || 0) + 1; // (an open game loads the character again instead of saving its old copy)
  await characters.store(accountId, c);
  return { ok: true, to: G.CLASSES[c.cls].name };
}

module.exports = { change, awaken };
