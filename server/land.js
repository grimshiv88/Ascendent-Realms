// Land plots: who owns which square of the world, what it is for, and whether it has been levelled.
const db = require('./db');
const { underColosseum } = require('../public/js/data/arena.mjs');
const { moneyWords } = require('../public/js/data/money.mjs');
const characters = require('./characters');
const charts = require('./charts');
const { PURPOSES, PURPOSE_FEE, checkPurchase, prepareCost, levelHeight, clearCost, planPrepare, setLandOwners, setLandZones, cleanZones, zoneLand, checkRent, endedLeases } = require('../public/js/data/land.mjs');
const { setPreparedPlots } = require('../public/js/data/world-layout.mjs');
const { caveById, cavePrice } = require('../public/js/data/depths.mjs');
const B = require('../public/js/data/building.mjs');
const { knownOf } = require('../public/js/data/discoveries.mjs');
const { cityPlan } = require('../public/js/data/citylayout.mjs');
const { PLACES } = require('../public/js/data/world-layout.mjs');
const { ITEMS, isGear } = require('../public/js/data/items.mjs');
const S = require('../public/js/data/standing.mjs');
const D = require('../public/js/data/dig.mjs');

// Everyone's plots. Each time they are read, the server's copy of the levelled ground is brought
// in step too, so prices and checks see it (several servers may be running at once).
async function all() {
  const plots = (await db.all('SELECT ix, iz, owner, purpose, flat, cleared, account_id, build, dig FROM lands'))
    .map((r) => ({ ix: r.ix, iz: r.iz, owner: r.owner, purpose: r.purpose, flat: r.flat, cleared: !!r.cleared || r.flat !== null, accountId: r.account_id, pieces: r.build ? JSON.parse(r.build) : [], ...(r.dig ? { dig: JSON.parse(r.dig) } : {}) }));
  setPreparedPlots(plots);
  setLandOwners(plots);
  return plots;
}
const sync = all;

// ---------- a nation's land: what its Emperor sells and rents out (rules in data/land.mjs) ----------
const ZONES = 'zones';
async function readZones() {
  const r = await db.get('SELECT data FROM world_state WHERE key = ?', ZONES);
  const zones = cleanZones(r ? JSON.parse(r.data) : {});
  setLandZones(zones);
  return { text: r?.data ?? null, zones };
}
// save, unless someone else changed them since they were read
async function writeZones(old, zones) {
  const text = JSON.stringify(zones);
  const r = old === null
    ? await db.run('INSERT INTO world_state (key, data) VALUES (?, ?) ON CONFLICT (key) DO NOTHING RETURNING key', ZONES, text)
    : await db.run('UPDATE world_state SET data = ? WHERE key = ? AND data = ? RETURNING key', text, ZONES, old);
  if (r.rows?.length) setLandZones(zones);
  return !!r.rows?.length;
}
// change the zones with `fn(zones)` (returns a result; { error } leaves them as they were)
async function changeZones(fn) {
  for (let tries = 0; tries < 3; tries++) {
    const { text, zones } = await readZones();
    const r = await fn(zones);
    if (r?.error || r?.same) return r;
    if (await writeZones(text, zones)) return r;
  }
  return { error: 'The land office is busy. Try again in a moment.' };
}
// a renter whose time ran out gives the plot back, with whatever stands on it
async function endLeases() {
  const { zones } = await readZones();
  if (!endedLeases(zones).length) return;
  await changeZones(async (z) => {
    const ended = endedLeases(z);
    if (!ended.length) return { same: true };
    for (const e of ended) {
      await db.run('DELETE FROM lands WHERE ix = ? AND iz = ? AND owner = ?', e.ix, e.iz, e.renter);
      delete z[e.key].renter; delete z[e.key].until;
      if (z[e.key].mode === 'closed') delete z[e.key];
    }
    return { ok: true };
  });
}
// coins for the Emperors whose land was bought or rented: { name: coins }
async function payEmperors(pay, everyone) {
  for (const [name, coins] of Object.entries(pay || {})) {
    const id = everyone.find((p) => p.owner === name)?.accountId ?? (await db.get('SELECT account_id FROM lands WHERE owner = ? LIMIT 1', name))?.account_id;
    const c = id && await characters.load(id);
    if (!c) continue;
    c.coins += coins;
    await characters.store(id, c);
  }
}

async function list(accountId) {
  await endLeases();
  const { zones } = await readZones();
  return { zones, plots: (await all()).map(({ accountId: a, ...p }) => ({ ...p, mine: a === accountId })) };
}

const plotArgs = (body) => {
  const ix = Number(body.ix), iz = Number(body.iz);
  return Number.isInteger(ix) && Number.isInteger(iz) && Math.abs(ix) < 1e5 && Math.abs(iz) < 1e5 ? { ix, iz } : null;
};
const ownPlot = (accountId, ix, iz) => db.get('SELECT * FROM lands WHERE ix = ? AND iz = ? AND account_id = ?', ix, iz, accountId);

async function spend(accountId, cost) {
  const c = await characters.load(accountId);
  if (!c) return { error: 'No character yet.' };
  if (c.coins < cost) return { error: `You need ${moneyWords(cost)}.`, need: cost };
  c.coins -= cost;
  await characters.store(accountId, c);
  return { coins: c.coins, character: c };
}

// Buy one or more plots at once: { plots: [{ix, iz}], purpose }. Only near where you stand.
async function buy(accountId, body) {
  const wanted = (Array.isArray(body.plots) ? body.plots : [body]).map(plotArgs);
  if (!wanted.length || wanted.some((p) => !p)) return { error: 'Choose a plot.' };
  if (!PURPOSES[body.purpose]) return { error: 'Choose what the land is for.' };
  const c = await characters.load(accountId);
  if (!c) return { error: 'No character yet.' };
  await endLeases();
  const everyone = await all();
  await charts.load(); // (who owns each charted island: its Emperor takes land there free)
  await readZones();   // (what each nation's Emperor sells)
  const check = checkPurchase(wanted, {
    me: c.name,
    owned: new Set(everyone.map((p) => `${p.ix},${p.iz}`)),
    mine: new Set(everyone.filter((p) => p.accountId === accountId).map((p) => `${p.ix},${p.iz}`)),
    at: Number.isFinite(c.location?.x) ? c.location : null,
    allFree: await shaper(accountId), // (the owner, and admins with Shape the land: land they founded is all free)
  });
  if (check.error) return check;
  const paid = await spend(accountId, check.total);
  if (paid.error) return paid;
  try {
    await db.tx(async (t) => {
      for (const p of wanted) await t.run('INSERT INTO lands (ix, iz, account_id, owner, purpose) VALUES (?, ?, ?, ?, ?)', p.ix, p.iz, accountId, paid.character.name, body.purpose);
    });
  } catch (e) {
    if (e.code !== '23505') throw e;
    // someone bought one of them in the same moment: give the money back
    const back = await characters.load(accountId);
    if (back) { back.coins += check.total; await characters.store(accountId, back); }
    return { error: 'Someone else just bought one of those plots.' };
  }
  if (Object.keys(check.grants).length) await charts.useGrants(check.grants);
  await payEmperors(check.pay, everyone);
  // sold: the plot is no longer on offer
  if (Object.keys(check.pay || {}).length) await changeZones((z) => { for (const p of wanted) if (z[`${p.ix},${p.iz}`]?.mode === 'sale') delete z[`${p.ix},${p.iz}`]; return { ok: true }; });
  return { ok: true, coins: paid.coins, bought: wanted.length, ...(await list(accountId)) };
}

// An Emperor marks their nation's empty land: { plots: [{ix, iz}], mode: 'closed' | 'sale' | 'rent', price }
async function zone(accountId, body) {
  const wanted = (Array.isArray(body.plots) ? body.plots : []).map(plotArgs);
  if (!wanted.length || wanted.some((p) => !p)) return { error: 'Choose some of your nation\'s land first.' };
  const c = await characters.load(accountId);
  if (!c) return { error: 'No character yet.' };
  const everyone = await all();
  await charts.load();
  const owned = new Set(everyone.map((p) => `${p.ix},${p.iz}`));
  const r = await changeZones((z) => zoneLand(z, wanted, { me: c.name, mode: body.mode, price: Number(body.price), owned, rented: (k) => !!z[k]?.renter }));
  if (r.error) return r;
  return { ok: true, marked: r.n, ...(await list(accountId)) };
}

// Rent land an Emperor put up for rent, or rent your rented plots for longer: { plots, weeks, purpose }
async function rent(accountId, body) {
  const wanted = (Array.isArray(body.plots) ? body.plots : []).map(plotArgs);
  if (!wanted.length || wanted.some((p) => !p)) return { error: 'Choose a plot.' };
  const c = await characters.load(accountId);
  if (!c) return { error: 'No character yet.' };
  await endLeases();
  const everyone = await all();
  await charts.load();
  const owned = new Set(everyone.map((p) => `${p.ix},${p.iz}`));
  const weeks = Number(body.weeks);
  let check;
  const r = await changeZones(async (z) => {
    setLandZones(z);
    check = checkRent(wanted, { owned, at: Number.isFinite(c.location?.x) ? c.location : null, me: c.name, weeks });
    if (check.error) return check;
    for (const [k, until] of Object.entries(check.until)) { z[k].renter = c.name; z[k].until = until; }
    return { ok: true };
  });
  if (r.error) return r;
  const paid = await spend(accountId, check.total);
  if (paid.error) {
    // could not pay: the plots are not theirs after all
    await changeZones((z) => { for (const k of Object.keys(check.until)) if (z[k]?.renter === c.name && !owned.has(k)) { delete z[k].renter; delete z[k].until; } return { ok: true }; });
    return paid;
  }
  const purpose = PURPOSES[body.purpose] ? body.purpose : 'property';
  for (const p of wanted) if (!owned.has(`${p.ix},${p.iz}`)) await db.run('INSERT INTO lands (ix, iz, account_id, owner, purpose) VALUES (?, ?, ?, ?, ?) ON CONFLICT (ix, iz) DO NOTHING', p.ix, p.iz, accountId, c.name, purpose);
  await payEmperors(check.pay, everyone);
  return { ok: true, coins: paid.coins, rented: wanted.length, ...(await list(accountId)) };
}

async function setPurpose(accountId, body) {
  const at = plotArgs(body);
  if (!at || !(await ownPlot(accountId, at.ix, at.iz))) return { error: 'That is not your plot.' };
  if (!PURPOSES[body.purpose]) return { error: 'Choose what the land is for.' };
  const paid = await spend(accountId, PURPOSE_FEE);
  if (paid.error) return paid;
  await db.run('UPDATE lands SET purpose = ? WHERE ix = ? AND iz = ?', body.purpose, at.ix, at.iz);
  return { ok: true, coins: paid.coins, ...(await list(accountId)) };
}

// An admin with the Shape the land power (data/staff.mjs) clears and flattens anyone's plot for nothing
async function shaper(accountId) {
  const row = await db.get('SELECT email, email_verified, admin_perms FROM accounts WHERE id = ?', accountId);
  return require('./staff').powersOf(row).includes('land');
}
// what it costs: nothing for such an admin
const pay = (accountId, cost, free) => (free ? characters.load(accountId).then((c) => (c ? { coins: c.coins } : { error: 'No character yet.' })) : spend(accountId, cost));

async function prepare(accountId, body) {
  const admin = body.admin === true;
  if (admin && !(await shaper(accountId))) return { error: 'Only an admin with the Shape the land power can do that.' };
  const ofMine = admin ? '' : ' AND account_id = ?', who = admin ? [] : [accountId];
  // several plots at once: { plots: [{ ix, iz }], how }
  if (Array.isArray(body.plots)) {
    const wanted = body.plots.map(plotArgs);
    if (wanted.some((p) => !p)) return { error: 'Choose some of your land.' };
    const c = await characters.load(accountId);
    const everyone = await all();
    const plan = planPrepare(wanted, body.how === 'clear' ? 'clear' : 'flatten', everyone, (p) => admin || p.accountId === accountId, c?.cls);
    if (plan.error) return plan;
    const paid = await pay(accountId, plan.cost, admin);
    if (paid.error) return paid;
    await db.tx(async (t) => {
      for (const p of plan.done) {
        if (p.flat === null) await t.run(`UPDATE lands SET cleared = 1 WHERE ix = ? AND iz = ?${ofMine}`, p.ix, p.iz, ...who);
        else await t.run(`UPDATE lands SET flat = ?, cleared = 1 WHERE ix = ? AND iz = ?${ofMine}`, p.flat, p.ix, p.iz, ...who);
      }
    });
    return { ok: true, coins: paid.coins, done: plan.done.length, ...(await list(accountId)) };
  }
  const at = plotArgs(body);
  const plot = at && (admin ? await db.get('SELECT * FROM lands WHERE ix = ? AND iz = ?', at.ix, at.iz) : await ownPlot(accountId, at.ix, at.iz));
  if (!plot) return { error: admin ? 'Nobody owns that plot.' : 'That is not your plot.' };
  const c = await characters.load(accountId);
  await sync();
  // 'clear' takes away trees, rocks and grass but keeps the ground's shape; 'flatten' also levels it
  if (body.how === 'clear') {
    if (plot.cleared || plot.flat !== null) return { error: 'This plot is already cleared.' };
    const paid = await pay(accountId, clearCost(c?.cls), admin);
    if (paid.error) return paid;
    await db.run('UPDATE lands SET cleared = 1 WHERE ix = ? AND iz = ?', at.ix, at.iz);
    return { ok: true, coins: paid.coins, ...(await list(accountId)) };
  }
  if (plot.flat !== null) return { error: 'This plot is already cleared and level.' };
  const paid = await pay(accountId, prepareCost(at.ix, at.iz, c?.cls), admin);
  if (paid.error) return paid;
  await db.run('UPDATE lands SET flat = ?, cleared = 1 WHERE ix = ? AND iz = ?', levelHeight(at.ix, at.iz), at.ix, at.iz);
  return { ok: true, coins: paid.coins, ...(await list(accountId)) };
}

// Building on your own levelled land: pieces one by one, or a ready-made building, put up yourself
// at once or by a hired builder (cheaper, but it takes a while). Removing pieces is free.
// The shared rules work out what it costs and whether everything still stands.
async function build(accountId, body) {
  const c = await characters.load(accountId);
  if (!c) return { error: 'No character yet.' };
  if (body?.dig) return dig(accountId, body.dig, c);
  const result = B.applyBuild((await all()).filter((p) => p.accountId === accountId), body, c.cls, Date.now(), knownOf(c));
  if (result.error) return result;
  const paid = await spend(accountId, result.cost);
  if (paid.error) return paid;
  await db.tx(async (t) => {
    for (const [k, pieces] of result.byPlot) { const [ix, iz] = k.split(',').map(Number); await t.run('UPDATE lands SET build = ? WHERE ix = ? AND iz = ? AND account_id = ?', JSON.stringify(pieces), ix, iz, accountId); }
  });
  return { ok: true, coins: paid.coins, cost: result.cost, ...(await list(accountId)) };
}

// Digging a trench or a hole in your own land (data/dig.mjs)
async function dig(accountId, body, c) {
  const result = D.planDig((await all()).filter((p) => p.accountId === accountId), body, c.cls);
  if (result.error) return result;
  const paid = await spend(accountId, result.cost);
  if (paid.error) return paid;
  await db.tx(async (t) => {
    for (const [k, d] of result.byPlot) { const [ix, iz] = k.split(',').map(Number); await t.run('UPDATE lands SET dig = ? WHERE ix = ? AND iz = ? AND account_id = ?', d ? JSON.stringify(d) : null, ix, iz, accountId); }
  });
  return { ok: true, coins: paid.coins, cost: result.cost, ...(await list(accountId)) };
}

// Caves: once you've beaten a cave's boss you can buy the cave itself. One owner per cave.
async function caves(accountId) {
  return { caves: (await db.all('SELECT cave, owner, account_id FROM cave_owners')).map((r) => ({ cave: r.cave, owner: r.owner, mine: r.account_id === accountId })) };
}
async function buyCave(accountId, body) {
  const cave = caveById(String(body.cave || ''));
  if (!cave) return { error: 'There is no such cave.' };
  if (await db.get('SELECT 1 FROM cave_owners WHERE cave = ?', cave.id)) return { error: 'Someone already owns this cave.' };
  if (!(await characters.load(accountId))?.caves?.[cave.id]) return { error: 'Beat the boss in its depths first.' };
  const paid = await spend(accountId, cavePrice(cave));
  if (paid.error) return paid;
  await db.run('INSERT INTO cave_owners (cave, account_id, owner) VALUES (?, ?, ?)', cave.id, accountId, paid.character.name);
  return { ok: true, coins: paid.coins, ...(await caves(accountId)) };
}

// Houses for sale in the great cities, bought at the Real Estate office. One owner per house, and at
// most MAX_HOMES houses each.
const MAX_HOMES = 3;
// everyone's houses; your own also say how their upkeep stands (data/standing.mjs)
async function homes(accountId) {
  return { homes: (await db.all('SELECT city, house, owner, account_id, paid_until, kept_since FROM city_homes')).map((r) => ({ city: r.city, house: r.house, owner: r.owner, mine: r.account_id === accountId,
    ...(r.account_id === accountId ? { paidUntil: Number(r.paid_until), keptSince: Number(r.kept_since) } : {}) })) };
}
// Pay a house's upkeep, a week at a time ({ city, house, weeks })
async function payUpkeep(accountId, body, now = Date.now()) {
  const row = await db.get('SELECT house, paid_until, kept_since FROM city_homes WHERE city = ? AND house = ? AND account_id = ?', String(body.city || ''), String(body.house || ''), accountId);
  if (!row) return { error: 'That house is not yours.' };
  const weeks = Number.isInteger(body.weeks) && body.weeks >= 1 && body.weeks <= S.PREPAY_WEEKS ? body.weeks : 1;
  const next = S.payUpkeep({ paidUntil: Number(row.paid_until), keptSince: Number(row.kept_since) }, weeks, now);
  if (!next) return { error: `You can pay at most ${S.PREPAY_WEEKS} weeks ahead.` };
  const paid = await spend(accountId, weeks * S.UPKEEP[S.houseTier(row.house)]);
  if (paid.error) return paid;
  await db.run('UPDATE city_homes SET paid_until = ?, kept_since = ? WHERE city = ? AND house = ? AND account_id = ?', next.paidUntil, next.keptSince, String(body.city), row.house, accountId);
  return { ok: true, coins: paid.coins, ...(await homes(accountId)) };
}
async function buyHome(accountId, body) {
  const city = PLACES.find((p) => p.city && p.id === String(body.city || ''));
  if (!city) return { error: 'There is no such city.' };
  const house = cityPlan().sale.find((h) => h.id === String(body.house || ''));
  if (!house) return { error: 'That house is not for sale.' };
  if (underColosseum(city.id, house.x, house.z, Math.max(house.w, house.d) / 2 + 2)) return { error: 'That shack was pulled down to make room for the Colosseum.' };
  if (await db.get('SELECT 1 FROM city_homes WHERE city = ? AND house = ?', city.id, house.id)) return { error: 'Someone already owns this house.' };
  if ((await db.get('SELECT COUNT(*)::int AS n FROM city_homes WHERE account_id = ?', accountId)).n >= MAX_HOMES) return { error: `You can own at most ${MAX_HOMES} houses.` };
  const paid = await spend(accountId, house.price);
  if (paid.error) return paid;
  // (the price pays the first week's upkeep, and the keeping starts now)
  const now = Date.now();
  await db.run('INSERT INTO city_homes (city, house, account_id, owner, paid_until, kept_since) VALUES (?, ?, ?, ?, ?, ?)', city.id, house.id, accountId, paid.character.name, now + S.WEEK_MS, now);
  return { ok: true, coins: paid.coins, ...(await homes(accountId)) };
}

// A Blacksmith's display stand: put a weapon or piece of armour on it for everyone to see, or take
// it back off. The game moves it in and out of the bag.
async function show(accountId, body) {
  const c = await characters.load(accountId);
  if (!c) return { error: 'No character yet.' };
  let item = null;
  if (body.item) {
    if (c.cls !== 'blacksmith') return { error: 'Only a Blacksmith can show their work on a stand.' };
    item = characters.cleanItem(body.item);
    if (!item || !isGear(ITEMS[item.id])) return { error: 'Only weapons and armour go on a stand.' };
    item.n = 1;
  }
  const mine = (await all()).filter((p) => p.accountId === accountId);
  const at = { x: body.x, z: body.z, l: body.l };
  const r = B.setStand(mine, at, item);
  if (r.error) return r;
  await db.run('UPDATE lands SET build = ? WHERE ix = ? AND iz = ? AND account_id = ?', JSON.stringify(r.plot.pieces), r.plot.ix, r.plot.iz, accountId);
  return { ok: true, old: r.old, ...(await list(accountId)) };
}

// bring every land rule in step: owners and nations, the charts, and the Emperors' offers
async function refresh() { await all(); await charts.load(); await readZones(); }

module.exports = { all, refresh, readZones, changeZones, list, buy, zone, rent, setPurpose, prepare, caves, buyCave, homes, buyHome, payUpkeep, MAX_HOMES, build, show };
