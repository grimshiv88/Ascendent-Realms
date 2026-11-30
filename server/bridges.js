// Bridges players build across the canyons (rules in public/js/data/bridges.mjs). Everyone sees and
// crosses every bridge; only the one who built it can take it down. The old bridges that were always
// there are in the rules, not here.
const db = require('./db');
const B = require('../public/js/data/bridges.mjs');
const { knownOf } = require('../public/js/data/discoveries.mjs');
const characters = require('./characters');
const { near } = require('./drops');
const { moneyWords } = require('../public/js/data/money.mjs');

const view = (r, accountId) => ({ id: `b${r.id}`, kind: r.kind, x1: r.x1, z1: r.z1, y1: r.y1, x2: r.x2, z2: r.z2, y2: r.y2, by: r.by_name, ...(r.account_id === accountId ? { mine: true } : {}) });
async function list(acc) {
  const rows = await db.all('SELECT * FROM bridges ORDER BY id LIMIT 5000');
  return { ok: true, bridges: rows.map((r) => view(r, acc.id)) };
}

// body: { action: 'build', kind, x1, z1, x2, z2, at } (you stand at the first end) or { action: 'remove', id }
async function act(acc, body = {}, now = Date.now()) {
  if (body.action === 'remove') {
    const id = Number.parseInt(String(body.id || '').replace(/^b/, ''), 10);
    const r = await db.run('DELETE FROM bridges WHERE id = ? AND account_id = ?', id, acc.id);
    if (!r.changes) return { error: 'That is not your bridge.' };
    return list(acc);
  }
  if (body.action !== 'build') return { error: 'Do what?' };
  const c = await characters.load(acc.id);
  if (!c) return { error: 'No character yet.' };
  const want = { kind: String(body.kind || ''), x1: Number(body.x1), z1: Number(body.z1), x2: Number(body.x2), z2: Number(body.z2) };
  const plan = B.planBridge(want, { cls: c.cls, known: knownOf(c) });
  if (plan.error) return plan;
  const here = await near(acc.id, 'out', want.x1, want.z1, 6, body.at, now);
  if (here.error) return here;
  const mine = await db.get('SELECT COUNT(*)::int AS n FROM bridges WHERE account_id = ?', acc.id);
  if ((mine?.n || 0) >= B.MAX_MINE) return { error: `You already have ${B.MAX_MINE} bridges. Take one down first.` };
  const owners = new Map();
  for (const p of B.bridgeEnds(plan.bridge)) {
    const row = await db.get('SELECT account_id FROM lands WHERE ix = ? AND iz = ?', p.ix, p.iz);
    owners.set(`${p.ix},${p.iz}`, row ? row.account_id : null);
  }
  if (!B.endsFree(plan.bridge, acc.id, (ix, iz) => owners.get(`${ix},${iz}`))) return { error: 'One end is on someone else\'s land.' };
  if (c.coins < plan.cost) return { error: `You need ${moneyWords(plan.cost)}.`, need: plan.cost };
  c.coins -= plan.cost;
  await characters.store(acc.id, c);
  const b = plan.bridge;
  await db.run('INSERT INTO bridges (account_id, by_name, kind, x1, z1, y1, x2, z2, y2, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    acc.id, c.name || acc.username, b.kind, b.x1, b.z1, b.y1, b.x2, b.z2, b.y2, now);
  return { ...(await list(acc)), coins: c.coins };
}

module.exports = { list, act };
