// The Tower of Ascent (rules in public/js/data/ascent.mjs): where each climber may start, each
// floor they clear, and the Climbers' Board of the highest floors in the realm.
//
// The fights happen in the player's own game, so the server can't see the blows. What it does
// keep honest is the climb itself: a climb starts only on Floor 1, just above a Floor Boss the
// climber has beaten, or on the floor they were last on (last_floor, which only a climb moves), floors are cleared one at a time in order, and none faster than
// MIN_FLOOR_MS. A best floor on the board was climbed to floor by floor.
const db = require('./db');
const characters = require('./characters');
const A = require('../public/js/data/ascent.mjs');

const row = (id) => db.get('SELECT best, best_at, run_floor, run_at, last_floor FROM ascent_climbers WHERE account_id = ?', id);

async function board(acc) {
  const me = await row(acc.id);
  const best = me?.best || 0;
  const top = await db.all('SELECT name, best FROM ascent_climbers WHERE best > 0 ORDER BY best DESC, best_at ASC LIMIT 20');
  let rank = 0;
  if (best) {
    const r = await db.get('SELECT COUNT(*)::int AS n FROM ascent_climbers WHERE best > ? OR (best = ? AND best_at < ?)', best, best, me.best_at);
    rank = r.n + 1;
  }
  return { ok: true, me: { best, rank, last: me?.last_floor || 0 }, top };
}

// body.do: 'start' (with `from`), 'clear' (with `floor`, the floor just cleared) or 'end'
async function act(acc, body, now = Date.now()) {
  const me = await row(acc.id);
  const best = me?.best || 0;
  if (body.do === 'start') {
    const c = await characters.load(acc.id);
    if (!c) return { error: 'Make a character first.' };
    const from = Number(body.from);
    if (!A.canStartAt(from, best, me?.last_floor)) return { error: 'The Teleporter only goes to Floor 1, to the floor just above a Floor Boss you have beaten, or back to the floor you were last on.' };
    await db.run(`INSERT INTO ascent_climbers (account_id, name, run_floor, run_at, last_floor) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (account_id) DO UPDATE SET name = EXCLUDED.name, run_floor = EXCLUDED.run_floor, run_at = EXCLUDED.run_at, last_floor = EXCLUDED.last_floor`, acc.id, String(c.name).slice(0, 40), from - 1, now, from);
    return { ok: true, best };
  }
  if (body.do === 'clear') {
    const floor = Number(body.floor);
    if (me?.run_floor == null || now - me.run_at > A.RUN_IDLE_MS) return { error: 'You are not climbing the tower.' };
    if (floor !== me.run_floor + 1) return { error: 'Floors are climbed one at a time.' };
    if (now - me.run_at < A.MIN_FLOOR_MS) return { error: 'That floor was cleared too fast.' };
    const higher = floor > best;
    await db.run(`UPDATE ascent_climbers SET run_floor = ?, run_at = ?, last_floor = ?${higher ? ', best = ?, best_at = ?' : ''} WHERE account_id = ?`,
      ...(higher ? [floor, now, floor + 1, floor, now] : [floor, now, floor + 1]), acc.id);
    return { ok: true, best: Math.max(best, floor) };
  }
  if (body.do === 'end') {
    if (me) await db.run('UPDATE ascent_climbers SET run_floor = NULL WHERE account_id = ?', acc.id);
    return { ok: true, best };
  }
  return { error: 'Unknown action.' };
}

module.exports = { board, act };
