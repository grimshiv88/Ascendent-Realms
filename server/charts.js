// The charts of the uncharted lands: which islands and mini-continents have been found, what their
// finders named them, and whose nation each one is (the rules are in public/js/data/discovery.mjs).
const db = require('./db');
const characters = require('./characters');
const D = require('../public/js/data/discovery.mjs');
const { setLandCharts } = require('../public/js/data/land.mjs');

const KEY = 'charts';
async function read() {
  const r = await db.get('SELECT data FROM world_state WHERE key = ?', KEY);
  return { text: r?.data ?? null, charts: D.cleanCharts(r ? JSON.parse(r.data) : {}) };
}
// save, unless someone else changed the charts since they were read (two finders at the same moment)
async function write(old, charts) {
  const text = JSON.stringify(charts);
  const r = old === null
    ? await db.run('INSERT INTO world_state (key, data) VALUES (?, ?) ON CONFLICT (key) DO NOTHING RETURNING key', KEY, text)
    : await db.run('UPDATE world_state SET data = ? WHERE key = ? AND data = ? RETURNING key', text, KEY, old);
  return !!r.rows?.length;
}
// Everyone's charts; the land rules' copy is brought in step each time they are read
async function load() {
  const { charts } = await read();
  setLandCharts(charts);
  return charts;
}
const list = async () => ({ charts: await load() });

// Chart a land you found: { isle, how: 'claim' | 'sell', name }
async function chart(accountId, body) {
  const c = await characters.load(accountId);
  if (!c) return { error: 'No character yet.' };
  for (let tries = 0; tries < 3; tries++) {
    const { text, charts } = await read();
    const r = D.chartLand(charts, c, { isle: String(body.isle || ''), how: body.how, name: body.name });
    if (r.error) return r;
    if (!(await write(text, charts))) continue;
    if (r.reward) { c.coins += r.reward; await characters.store(accountId, c); }
    setLandCharts(charts);
    return { ok: true, reward: r.reward, coins: c.coins, charts };
  }
  return { error: 'The Cartographer is busy. Try again in a moment.' };
}

// A mini-continent's founder took some of their free plots: { isle id: how many }
async function useGrants(grants) {
  for (let tries = 0; tries < 3; tries++) {
    const { text, charts } = await read();
    for (const [isle, n] of Object.entries(grants)) if (charts[isle]?.founder) charts[isle].grant = Math.max(0, charts[isle].grant - n);
    if (await write(text, charts)) { setLandCharts(charts); return; }
  }
}

// Change the charts with `fn(charts)`, which returns a result ({ error } leaves them as they were);
// tried again if someone else changed them in the same moment (the admins giving or taking a land)
async function change(fn) {
  for (let tries = 0; tries < 3; tries++) {
    const { text, charts } = await read();
    const r = fn(charts);
    if (r?.error) return r;
    if (await write(text, charts)) { setLandCharts(charts); return r; }
  }
  return { error: 'The Cartographer is busy. Try again in a moment.' };
}

module.exports = { load, list, chart, useGrants, change };
