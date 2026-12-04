// The Admin Board's Land card (admin.html, on a player's card): everything one player owns (land
// plots, caves, city houses, islands and the mini-continents they founded), shown on a map, and the
// owner taking any of it back or giving them more. A gift of land is free: nothing is sold, so no
// coins change hands. The player's open game hears of it at once (the beam of light and a line, as
// for every admin change) and loads the land again.
const db = require('./db');
const characters = require('./characters');
const land = require('./land');
const charts = require('./charts');
const { PURPOSES, whyNot } = require('../public/js/data/land.mjs');
const { caveById } = require('../public/js/data/depths.mjs');
const { cityPlan } = require('../public/js/data/citylayout.mjs');
const { underColosseum } = require('../public/js/data/arena.mjs');
const { PLACES } = require('../public/js/data/world-layout.mjs');
const { wildLand, checkLandName, landWord, GRANT_PLOTS, wholeLand } = require('../public/js/data/discovery.mjs');
const S = require('../public/js/data/standing.mjs');

const admin = () => require('./admin'); // (admin.js loads this file)
const MAX_PICK = 2000; // plots in one take or give
const cityName = (id) => PLACES.find((p) => p.id === id)?.name || id;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// Everything one player owns: { land: { name, plots, others, caves, homes, isles } }.
// `others` is every other player's plot as [ix, iz] (shown grey on the map: not free to give).
async function landOf({ id }) {
  const acc = await admin().accountById(id);
  if (!acc) return { error: 'No such account.' };
  const c = await characters.load(acc.id);
  const name = c?.name || null;
  const rows = await db.all('SELECT ix, iz, account_id, purpose, flat, cleared, build FROM lands');
  const { zones } = await land.readZones();
  const plots = [], others = [];
  for (const r of rows) {
    if (r.account_id !== acc.id) { others.push([r.ix, r.iz]); continue; }
    const z = zones[`${r.ix},${r.iz}`];
    plots.push({ ix: r.ix, iz: r.iz, purpose: r.purpose, flat: r.flat !== null, cleared: !!r.cleared || r.flat !== null, pieces: r.build ? JSON.parse(r.build).length : 0,
      ...(z?.renter && z.renter === name ? { rentedFrom: z.by, until: z.until } : {}) });
  }
  const caves = (await db.all('SELECT cave FROM cave_owners WHERE account_id = ? ORDER BY cave', acc.id)).map((r) => ({ id: r.cave, name: caveById(r.cave)?.name || r.cave }));
  const homes = (await db.all('SELECT city, house, paid_until FROM city_homes WHERE account_id = ? ORDER BY city, house', acc.id))
    .map((r) => ({ city: r.city, cityName: cityName(r.city), house: r.house, paidUntil: Number(r.paid_until) }));
  const isles = [];
  const all = name ? await charts.load() : {};
  for (const [isle, ch] of Object.entries(all)) {
    const w = wildLand(isle);
    if (!w) continue;
    if (ch.owner === name) isles.push({ id: isle, name: ch.name, kind: landWord(w), as: 'Emperor' });
    else if (ch.founder === name) isles.push({ id: isle, name: ch.name, kind: landWord(w), as: 'founder', grant: ch.grant });
  }
  return { land: { name, plots, others, caves, homes, isles } };
}

// Take something back from a player, or give them something.
// body: { id, act: 'take' | 'give', kind: 'plots' | 'cave' | 'home' | 'isle',
//   plots: [{ ix, iz }] or all: true (plots), purpose (giving plots), cave, city + house, isle + name (an uncharted land's name) }
async function changeLand(body, me) {
  const acc = await admin().accountById(body.id);
  if (!acc) return { error: 'No such account.' };
  const c = await characters.load(acc.id);
  if (!c) return { error: 'This account has no character.' };
  const act = body.act === 'give' ? 'give' : body.act === 'take' ? 'take' : null;
  const fn = act && DO[body.kind]?.[act];
  if (!fn) return { error: 'Take or give what?' };
  const r = await fn(acc, c, body);
  if (r.error) return r;
  // the player is told, in their open game or the next time they come in, and their game loads the land again
  const told = await admin().editCharacter(acc.id, () => ({ said: r.said, note: r.note, land: true }));
  if (told.error) return told;
  await admin().log(me, `${act} land`, acc.username, r.said);
  return { ok: true, said: r.said, ...(await landOf({ id: acc.id })) };
}

const cleanPlots = (list) => {
  if (!Array.isArray(list) || !list.length || list.length > MAX_PICK) return null;
  const out = new Map();
  for (const p of list) {
    const ix = Number(p?.ix), iz = Number(p?.iz);
    if (!Number.isInteger(ix) || !Number.isInteger(iz) || Math.abs(ix) >= 1e5 || Math.abs(iz) >= 1e5) return null;
    out.set(`${ix},${iz}`, { ix, iz });
  }
  return [...out.values()];
};

const DO = {
  plots: {
    async take(acc, c, body) {
      const want = body.all ? null : cleanPlots(body.plots);
      if (!body.all && !want) return { error: `Pick their plots on the map first (at most ${MAX_PICK} at once).` };
      let gone = [];
      await db.tx(async (t) => {
        if (!want) gone = (await t.run('DELETE FROM lands WHERE account_id = ? RETURNING ix, iz', acc.id)).rows;
        else for (const p of want) gone.push(...(await t.run('DELETE FROM lands WHERE ix = ? AND iz = ? AND account_id = ? RETURNING ix, iz', p.ix, p.iz, acc.id)).rows);
      });
      if (!gone.length) return { error: 'None of those plots are theirs.' };
      // land they were renting from an Emperor goes back to the Emperor's offer, free again
      await land.changeZones((z) => {
        let n = 0;
        for (const p of gone) { const q = z[`${p.ix},${p.iz}`]; if (q?.renter === c.name) { delete q.renter; delete q.until; n++; } }
        return n ? { ok: true } : { same: true };
      });
      await land.all();
      const n = plural(gone.length, 'plot');
      return { said: `took back ${n}${want ? '' : ' (all their land)'}`, note: `took back ${n} of your land` };
    },
    async give(acc, c, body) {
      const want = cleanPlots(body.plots);
      if (!want) return { error: `Pick free plots on the map first (at most ${MAX_PICK} at once).` };
      const purpose = PURPOSES[body.purpose] ? body.purpose : 'property';
      // the same rules as buying (no cities, harbours, landmarks, sea, or another Emperor's nation),
      // but from anywhere, for free, and river land without needing land beside it
      await land.refresh();
      const owned = new Set((await db.all('SELECT ix, iz FROM lands')).map((r) => `${r.ix},${r.iz}`));
      const bad = [];
      for (const p of want) {
        const why = owned.has(`${p.ix},${p.iz}`) ? 'Someone owns it already.' : whyNot(p.ix, p.iz, () => true, c.name);
        if (why) bad.push(why);
      }
      if (bad.length) {
        const top = Object.entries(bad.reduce((o, w) => ({ ...o, [w]: (o[w] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1])[0];
        return { error: `${plural(bad.length, 'picked plot')} can't be given: ${top[0]}${bad.length > top[1] ? ' (and other reasons)' : ''}` };
      }
      let n = 0;
      await db.tx(async (t) => {
        for (const p of want) n += (await t.run('INSERT INTO lands (ix, iz, account_id, owner, purpose) VALUES (?, ?, ?, ?, ?) ON CONFLICT (ix, iz) DO NOTHING', p.ix, p.iz, acc.id, c.name, purpose)).changes;
      });
      if (!n) return { error: 'Someone took those plots in the same moment.' };
      await land.all();
      const what = `${plural(n, 'plot')} of ${PURPOSES[purpose].name} land`;
      return { said: `gave ${what}`, note: `gave you ${what}` };
    },
  },
  cave: {
    async take(acc, c, body) {
      const id = String(body.cave || '');
      const { changes } = await db.run('DELETE FROM cave_owners WHERE cave = ? AND account_id = ?', id, acc.id);
      if (!changes) return { error: 'That cave is not theirs.' };
      const nm = caveById(id)?.name || id;
      return { said: `took back the cave ${nm}`, note: `took back your cave, ${nm}` };
    },
    async give(acc, c, body) {
      const cave = caveById(String(body.cave || ''));
      if (!cave) return { error: 'Choose a cave.' };
      const held = await db.get('SELECT owner, account_id FROM cave_owners WHERE cave = ?', cave.id);
      if (held) return { error: held.account_id === acc.id ? 'It is theirs already.' : `${held.owner} owns ${cave.name}. Take it back from them first.` };
      await db.run('INSERT INTO cave_owners (cave, account_id, owner) VALUES (?, ?, ?)', cave.id, acc.id, c.name);
      return { said: `gave the cave ${cave.name}`, note: `gave you a cave: ${cave.name}` };
    },
  },
  home: {
    async take(acc, c, body) {
      const city = String(body.city || ''), house = String(body.house || '');
      const { changes } = await db.run('DELETE FROM city_homes WHERE city = ? AND house = ? AND account_id = ?', city, house, acc.id);
      if (!changes) return { error: 'That house is not theirs.' };
      return { said: `took back house ${house} in ${cityName(city)}`, note: `took back your house in ${cityName(city)} (${house})` };
    },
    async give(acc, c, body) {
      const city = PLACES.find((p) => p.city && p.id === String(body.city || ''));
      if (!city) return { error: 'Choose a city.' };
      const house = cityPlan().sale.find((h) => h.id === String(body.house || ''));
      if (!house) return { error: 'Choose a house that is sold at the Real Estate office.' };
      if (underColosseum(city.id, house.x, house.z, Math.max(house.w, house.d) / 2 + 2)) return { error: 'That shack was pulled down to make room for the Colosseum.' };
      const held = await db.get('SELECT owner, account_id FROM city_homes WHERE city = ? AND house = ?', city.id, house.id);
      if (held) return { error: held.account_id === acc.id ? 'It is theirs already.' : `${held.owner} owns that house. Take it back from them first.` };
      // the first week's upkeep comes with it, as when a house is bought
      const now = Date.now();
      await db.run('INSERT INTO city_homes (city, house, account_id, owner, paid_until, kept_since) VALUES (?, ?, ?, ?, ?, ?)', city.id, house.id, acc.id, c.name, now + S.WEEK_MS, now);
      return { said: `gave house ${house.id} in ${city.name}`, note: `gave you a house in ${city.name} (${house.id})` };
    },
  },
  // the uncharted lands: an island's Emperor, or a mini-continent's founder (with free plots to take there)
  isle: {
    async take(acc, c, body) {
      const isle = String(body.isle || '');
      const r = await charts.change((all) => {
        const ch = all[isle];
        if (ch?.owner === c.name) { ch.owner = null; return { ok: true, nm: ch.name, was: 'Emperor' }; }
        if (ch?.founder === c.name) { ch.founder = null; ch.grant = 0; delete ch.whole; return { ok: true, nm: ch.name, was: 'founder' }; }
        return { error: 'That land is not theirs.' };
      });
      if (r.error) return r;
      return { said: `took ${r.nm} from them (they were its ${r.was}; the plots they hold there stay theirs)`, note: `took ${r.nm} from you: you are no longer its ${r.was}` };
    },
    async give(acc, c, body) {
      const isle = String(body.isle || ''), w = wildLand(isle);
      if (!w) return { error: 'Choose an island or a mini-continent.' };
      if (w.known) return { error: `${w.name} was charted long ago and belongs to everyone.` };
      const r = await charts.change((all) => {
        let ch = all[isle];
        if (!ch) {
          // not on any map yet: charted now, under the name typed
          const n = checkLandName(body.name || w.name);
          if (n.error) return { error: `It is on no map yet, so give it a name. ${n.error}` };
          if (Object.values(all).some((q) => q.name.toLowerCase() === n.name.toLowerCase())) return { error: 'Another land has that name already.' };
          ch = all[isle] = { name: n.name, by: c.name, owner: null, founder: null, grant: 0, at: Date.now() };
        }
        if (w.kind === 'island') {
          if (ch.owner === c.name) return { error: 'It is theirs already.' };
          if (ch.owner) return { error: `${ch.name} is ${ch.owner}'s nation. Take it from them first.` };
          ch.owner = c.name;
        } else {
          if (ch.founder === c.name) return { error: 'They founded it already.' };
          if (ch.founder) return { error: `${ch.founder} founded ${ch.name}. Take it from them first.` };
          ch.whole = !wholeLand(all, c.name); ch.founder = c.name; ch.grant = GRANT_PLOTS;
        }
        return { ok: true, nm: ch.name, whole: !!ch.whole };
      });
      if (r.error) return r;
      const what = w.kind === 'island' ? `the island ${r.nm} as their own nation` : `${r.nm} to found a nation on (${r.whole ? 'all its land free, their first' : `${GRANT_PLOTS} free plots`})`;
      return { said: `gave ${what}`, note: `gave you ${what.replace('their', 'your')}` };
    },
  },
};

module.exports = { landOf, changeLand };
