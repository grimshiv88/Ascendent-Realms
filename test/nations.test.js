// The rules of nation governments (public/js/data/nations.mjs)
const test = require('node:test');
const assert = require('node:assert');
const N = require('../public/js/data/nations.mjs');
const G = require('../public/js/data/groups.mjs');
const T = require('../public/js/data/trade.mjs');
const { placeBuilding, pieceKey, CELL } = require('../public/js/data/building.mjs');
const { GOLD, SILVER } = require('../public/js/data/money.mjs');

const castle = (x, z, r = 0) => new Set(placeBuilding('castle', x, z, r).map(pieceKey));
const inside = (x, z) => ({ x: (x + 5) * CELL, z: (z + 5) * CELL });
const design = { pattern: 'bands', c1: 'navy', c2: 'gold', c3: 'crimson', emblem: 'lion', cover: 'navy', motto: 'Steady hands' };
// a world with two nations, each with a Head Office open in a castle
function world() {
  const s = G.emptyGroups();
  assert.ok(G.foundNation(s, 'Ada', 'Northmark', 100).ok);
  assert.ok(G.foundNation(s, 'Bo', 'Southreach', 100).ok);
  const [a, b] = s.nations;
  const keys = { [a.id]: castle(10, 10), [b.id]: castle(500, 500, 1) };
  const at = { [a.id]: inside(10, 10), [b.id]: inside(500, 500) };
  const purse = {};
  // do one thing, standing in the castle of the nation it is about (or at `where`)
  const act = (me, body, where) => {
    const r = N.act(s, me, body, { now: act.now, coins: purse[me] ?? 0, at: where ?? at[body.nation], keys: keys[body.nation] });
    if (r.delta) purse[me] = (purse[me] ?? 0) + r.delta;
    return r;
  };
  act.now = 1e12;
  purse.Ada = purse.Bo = 20 * GOLD;
  assert.ok(act('Ada', { op: 'office', nation: a.id }).ok);
  assert.ok(act('Bo', { op: 'office', nation: b.id }).ok);
  assert.ok(act('Ada', { op: 'design', nation: a.id, ...design }).ok);
  assert.ok(act('Bo', { op: 'design', nation: b.id, ...design, emblem: 'wolf' }).ok);
  return { s, a, b, act, purse, keys, at };
}

test('the Head Office opens only inside the Emperor\'s whole castle, for a fee', () => {
  const s = G.emptyGroups();
  G.foundNation(s, 'Ada', 'Northmark', 100);
  const n = s.nations[0];
  const ctx = (o) => ({ now: 1, coins: 20 * GOLD, at: inside(10, 10), keys: castle(10, 10), ...o });
  assert.match(N.act(s, 'Bo', { op: 'office', nation: n.id }, ctx()).error, /Only the Emperor/);
  assert.match(N.act(s, 'Ada', { op: 'office', nation: n.id }, ctx({ at: { x: 900, z: 900 } })).error, /Stand inside/);
  const broken = castle(10, 10); broken.delete([...broken][40]);
  assert.match(N.act(s, 'Ada', { op: 'office', nation: n.id }, ctx({ keys: broken })).error, /Stand inside/);
  assert.equal(N.act(s, 'Ada', { op: 'office', nation: n.id }, ctx({ coins: 5 })).need, N.OFFICE_FEE);
  for (const r of [0, 1, 2, 3]) assert.deepEqual(N.castleAround(castle(-30, 7, r), inside(-30, 7)), { x: -30, z: 7, t: 'castle', s: 1, r: N.castleAround(castle(-30, 7, r), inside(-30, 7)).r });
  const r = N.act(s, 'Ada', { op: 'office', nation: n.id }, ctx());
  assert.equal(r.delta, -N.OFFICE_FEE);
  assert.deepEqual(n.seat, { x: 10, z: 10, r: 0, t: 'castle', s: 1 });
  // government work is done there in person, and stops if the castle comes down
  assert.match(N.act(s, 'Ada', { op: 'borders', nation: n.id, open: true }, ctx({ at: { x: 5000, z: 0 } })).error, /Go to the Head Office/);
  assert.match(N.act(s, 'Ada', { op: 'borders', nation: n.id, open: true }, ctx({ keys: broken })).error, /no longer stands/);
  // a Great castle is a seat too, and seats saved before Great castles (no t) still stand
  const great = new Set(placeBuilding('great_castle', 40, 40, 2).map(pieceKey));
  const seat = N.castleAround(great, { x: 48 * CELL, z: 48 * CELL });
  assert.equal(seat.t, 'great_castle');
  assert.ok(N.seatStands(great, seat));
  assert.deepEqual(N.seatCentre(seat), { x: 48 * CELL, z: 48 * CELL });
  assert.ok(N.seatStands(castle(10, 10), { x: 10, z: 10, r: 0 }));
});

test('passports: asked for at the castle, approved by the Interior, never more than two', () => {
  const { s, a, b, act, purse } = world();
  purse.Cy = 1 * GOLD;
  assert.match(act('Cy', { op: 'apply', nation: a.id }, { x: 0, z: 0 }).error, /Go to the Head Office/);
  assert.ok(act('Cy', { op: 'apply', nation: a.id }).ok);
  assert.equal(N.roleOf(a, 'Cy'), null);
  assert.match(act('Cy', { op: 'take', nation: a.id }).error, /no approved/);
  assert.match(act('Cy', { op: 'decide', nation: a.id, name: 'Cy', accept: true }).error, /Only the Emperor/);
  assert.ok(act('Ada', { op: 'decide', nation: a.id, name: 'Cy', accept: true }).ok);
  assert.ok(act('Cy', { op: 'take', nation: a.id }, { x: 0, z: 0 }).ok); // taken from anywhere
  assert.equal(purse.Cy, GOLD - N.PASSPORT_FEE);
  assert.equal(a.vault, N.PASSPORT_FEE);
  assert.equal(N.roleOf(a, 'cy'), 'citizen');
  // open borders: pay and it is yours
  assert.ok(act('Bo', { op: 'borders', nation: b.id, open: true }).ok);
  assert.ok(act('Cy', { op: 'apply', nation: b.id }).ok);
  assert.equal(N.passportsOf(s, 'Cy').length, 2);
  // a third is refused, and an Emperor's own counts
  G.foundNation(s, 'Di', 'Eastfold', 100);
  s.nations[2].flag = { pattern: 'plain', colours: ['sky', 'white', 'white'], emblem: 'sun' }; s.nations[2].cover = 'sky';
  const c = s.nations[2];
  assert.match(N.act(s, 'Cy', { op: 'apply', nation: c.id }, { now: 1, coins: GOLD, at: null, keys: new Set() }).error, /no Head Office/);
  c.seat = { x: 0, z: 0, r: 0 };
  assert.match(N.act(s, 'Cy', { op: 'apply', nation: c.id }, { now: 1, coins: GOLD, at: null, keys: castle(0, 0) }).error, /more than 2/);
  assert.match(act('Ada', { op: 'renounce', nation: a.id }).error, /Emperor/);
  assert.ok(act('Cy', { op: 'renounce', nation: b.id }).ok);
  assert.equal(N.passportsOf(s, 'Cy').length, 1);
});

test('ministers: appointed from citizens, each with their own powers', () => {
  const { a, act, purse } = world();
  assert.match(act('Ada', { op: 'appoint', nation: a.id, post: 'finance', name: 'Cy' }).error, /passport/);
  for (const who of ['Cy', 'Di', 'Ed']) { purse[who] = GOLD; a.open = true; assert.ok(act(who, { op: 'apply', nation: a.id }).ok); }
  assert.ok(act('Ada', { op: 'appoint', nation: a.id, post: 'pm', name: 'cy' }).ok);
  assert.equal(a.posts.pm, 'Cy');
  assert.match(act('Di', { op: 'appoint', nation: a.id, post: 'finance', name: 'Di' }).error, /Only the Emperor or the Prime Minister/);
  assert.ok(act('Cy', { op: 'appoint', nation: a.id, post: 'finance', name: 'Di' }).ok); // the PM appoints ministers
  assert.match(act('Cy', { op: 'appoint', nation: a.id, post: 'pm', name: 'Ed' }).error, /Only the Emperor appoints the Prime Minister/);
  assert.ok(act('Ada', { op: 'appoint', nation: a.id, post: 'interior', name: 'Ed' }).ok);
  // each to their own work
  assert.match(act('Ed', { op: 'fees', nation: a.id, passport: 0, market: 1, tariff: 2, spread: 0 }).error, /Minister of Finance/);
  assert.ok(act('Di', { op: 'fees', nation: a.id, passport: 100, market: 2, tariff: 10, spread: 1 }).ok);
  assert.match(act('Di', { op: 'fees', nation: a.id, passport: 100, market: 2.5, tariff: 2, spread: 1 }).error, /at least the market tax/);
  // the sharia's rates: at most the zakat rate (2.5%) for citizens, 10% customs for foreigners
  assert.match(act('Di', { op: 'fees', nation: a.id, passport: 100, market: 3, tariff: 10, spread: 1 }).error, /0 to 2.5%/);
  assert.match(act('Di', { op: 'fees', nation: a.id, passport: 100, market: 2, tariff: 11, spread: 1 }).error, /at most 10%/);
  assert.ok(act('Di', { op: 'fees', nation: a.id, passport: 100, market: 2.5, tariff: 10, spread: 1 }).ok);
  // fees set higher before the caps are brought down to them
  a.fees.market = 10; a.fees.tariff = 25;
  N.gov(a);
  assert.deepEqual([a.fees.market, a.fees.tariff], [2.5, 10]);
  assert.ok(act('Di', { op: 'fees', nation: a.id, passport: 100, market: 2, tariff: 10, spread: 1 }).ok);
  assert.match(act('Di', { op: 'borders', nation: a.id, open: false }).error, /Minister of the Interior/);
  assert.ok(act('Ed', { op: 'borders', nation: a.id, open: false }).ok);
  // one post each; losing the passport loses the post; only the Emperor removes the PM
  assert.ok(act('Ada', { op: 'appoint', nation: a.id, post: 'interior', name: 'Di' }).ok);
  assert.equal(a.posts.finance, undefined);
  assert.match(act('Di', { op: 'revoke', nation: a.id, name: 'Cy' }).error, /Only the Emperor/);
  assert.ok(act('Ada', { op: 'revoke', nation: a.id, name: 'Di' }).ok);
  assert.equal(a.posts.interior, undefined);
  assert.ok(act('Ada', { op: 'appoint', nation: a.id, post: 'pm' }).ok);
  assert.equal(a.posts.pm, undefined);
});

test('the currency is backed by the vault and its value moves 10% a day at most', () => {
  const { a, act, purse } = world();
  assert.match(act('Ada', { op: 'currency', nation: a.id, name: 'x1', value: 50 }).error, /3 to 20|letters/);
  assert.ok(act('Ada', { op: 'currency', nation: a.id, name: 'North Mark', value: 50 }).ok);
  assert.ok(act('Ada', { op: 'fees', nation: a.id, passport: 0, market: 0, tariff: 0, spread: 2 }).ok);
  purse.Cy = 10 * GOLD;
  assert.ok(act('Cy', { op: 'buy', nation: a.id, amount: 1000 }).ok);
  assert.equal(purse.Cy, 10 * GOLD - 51000);
  assert.equal(a.vault, 51000);
  assert.equal(N.reserveOf(a), 50000);
  assert.equal(N.freeVault(a), 1000);
  // the vault can only pay out what does not back the notes; ministers only a quarter of that
  assert.match(act('Ada', { op: 'pay', nation: a.id, name: 'Ada', amount: 1001 }).error, /free to spend/);
  assert.ok(act('Ada', { op: 'pay', nation: a.id, name: 'Ada', amount: 400 }).ok);
  assert.match(act('Ada', { op: 'pay', nation: a.id, name: 'Zed', amount: 1 }).error, /only citizens/);
  assert.equal(act('Ada', { op: 'collect', nation: a.id }).delta, 400);
  assert.match(act('Ada', { op: 'collect', nation: a.id }).error, /Nothing/);
  // value: within 10% of the day's start, and only as high as the vault can back
  assert.match(act('Ada', { op: 'currency', nation: a.id, value: 56 }).error, /between 45 and 55/);
  assert.match(act('Ada', { op: 'currency', nation: a.id, value: 55 }).error, /can't back/);
  assert.ok(act('Ada', { op: 'currency', nation: a.id, value: 45 }).ok);
  assert.match(act('Ada', { op: 'currency', nation: a.id, value: 44 }).error, /between 45 and 55/);
  act.now += 25 * 3600 * 1000;
  assert.ok(act('Ada', { op: 'currency', nation: a.id, value: 41 }).ok);
  // every note can always be sold back
  assert.match(act('Cy', { op: 'sell', nation: a.id, amount: 1001 }).error, /only 1000/);
  assert.ok(act('Cy', { op: 'sell', nation: a.id, amount: 1000 }).ok);
  assert.equal(N.reserveOf(a), 0);
  assert.ok(a.vault >= 0);
  assert.deepEqual(a.held, {});
});

test('a minister pays out at most a quarter of the free vault at a time', () => {
  const { a, act, purse } = world();
  a.open = true; purse.Cy = GOLD;
  act('Cy', { op: 'apply', nation: a.id });
  act('Ada', { op: 'appoint', nation: a.id, post: 'finance', name: 'Cy' });
  a.vault = 1000;
  assert.match(act('Cy', { op: 'pay', nation: a.id, name: 'Cy', amount: 251 }).error, /at most 25%/);
  assert.ok(act('Cy', { op: 'pay', nation: a.id, name: 'Cy', amount: 250 }).ok);
  assert.equal(a.vault, 750);
  assert.match(a.log.at(-1).text, /Paid 2 Silver and 50 Copper to Cy/);
});

test('trade deals: lower duty for the partner\'s citizens and free note swaps', () => {
  const { s, a, b, act, purse, at } = world();
  assert.ok(act('Ada', { op: 'fees', nation: a.id, passport: 0, market: 2, tariff: 10, spread: 5 }).ok);
  act('Ada', { op: 'currency', nation: a.id, name: 'North Mark', value: 30 });
  act('Bo', { op: 'currency', nation: b.id, name: 'South Pearl', value: 70 });
  assert.equal(N.dutyRate(s, a, 'Ada'), 2);
  assert.equal(N.dutyRate(s, a, 'Bo'), 10);
  assert.match(act('Ada', { op: 'deal', nation: a.id, other: a.id, rate: 5 }).error, /another nation/);
  assert.ok(act('Ada', { op: 'deal', nation: a.id, other: b.id, rate: 5 }).ok);
  assert.equal(N.dutyRate(s, a, 'Bo'), 10); // not signed yet
  assert.match(act('Ada', { op: 'deal-answer', nation: a.id, id: s.deals[0].id, accept: true }).error, /gone/);
  assert.ok(act('Bo', { op: 'deal-answer', nation: b.id, id: s.deals[0].id, accept: true }).ok);
  assert.equal(N.dutyRate(s, a, 'Bo'), 5);
  assert.equal(N.dutyRate(s, b, 'Ada'), 0); // Southreach's own tariff is lower than the deal
  // tax on a trade: taken from the coins each side receives
  const cuts = N.takeDuty(s, a, { Ada: 1000, Bo: 1000, Zed: 99 });
  assert.deepEqual(cuts, { ada: 20, bo: 50, zed: 9 });
  assert.equal(a.vault, 79);
  // notes swap free under the deal, at either castle
  purse.Bo = GOLD;
  assert.ok(act('Bo', { op: 'buy', nation: a.id, amount: 100 }).ok);
  const before = purse.Bo;
  assert.match(act('Bo', { op: 'swap', nation: a.id, to: b.id, amount: 100 }, { x: 0, z: 0 }).error, /Go to the castle/);
  const r = act('Bo', { op: 'swap', nation: a.id, to: b.id, amount: 100 }, at[b.id]);
  assert.ok(r.ok);
  assert.equal(b.held.bo, 42);
  assert.equal(purse.Bo - before, 60);
  assert.ok(a.vault >= N.reserveOf(a) && b.vault >= N.reserveOf(b));
  assert.ok(act('Ada', { op: 'deal-end', nation: a.id, id: s.deals[0].id }).ok);
  assert.equal(N.dutyRate(s, a, 'Bo'), 10);
});

test('a taxed trade hands each player their coins less the tax', () => {
  const s = T.emptyTrades();
  const t = T.ask(s, 'Ada', 'Bo', 1).trade;
  T.answer(s, 'Bo', t.id, true, 2);
  t.soil = 7;
  T.setOffer(s, 'Ada', t.id, { items: [], coins: 1000 }, 3);
  T.confirm(s, 'Ada', t.id, t.v, 4);
  assert.equal(T.view(s, 'Ada', 5).trade.soil, 7);
  T.confirm(s, 'Bo', t.id, t.v, 5);
  assert.deepEqual(T.coinsGot(t), { Ada: 0, Bo: 1000 });
  t.cut = { bo: 50 };
  const bo = T.view(s, 'Bo', 6).finished[0];
  assert.equal(bo.get.coins, 950);
  assert.equal(bo.tax, 50);
  assert.equal(T.view(s, 'Ada', 6).finished[0].give.coins, 1000);
});

test('the view shows the books to citizens only', () => {
  const { s, a, act, purse } = world();
  const out = N.view(s, 'Zed').nations.find((n) => n.id === a.id);
  assert.equal(out.gov, undefined);
  assert.equal(out.office, true);
  assert.equal(out.citizens, 1);
  a.open = false; purse.Zed = GOLD;
  act('Zed', { op: 'apply', nation: a.id });
  assert.equal(N.view(s, 'Zed').nations[0].asked, true);
  const mine = N.view(s, 'Ada').nations.find((n) => n.id === a.id);
  assert.deepEqual(mine.gov.asks, ['Zed']);
  assert.equal(mine.gov.can.emperor, true);
});

// ---------- alliances and war ----------
// a third nation, and the act of a Noble citizen
function threeNations() {
  const w = world();
  const { s, act, keys, at, purse } = w;
  assert.ok(G.foundNation(s, 'Cid', 'Eastholm', 100).ok);
  const c = s.nations[2];
  keys[c.id] = castle(900, 900); at[c.id] = inside(900, 900); purse.Cid = 20 * GOLD;
  assert.ok(act('Cid', { op: 'office', nation: c.id }).ok);
  assert.ok(act('Cid', { op: 'design', nation: c.id, ...design, emblem: 'eagle' }).ok);
  for (const n of s.nations) act(n.emperor, { op: 'give', nation: n.id, amount: 10 * GOLD });
  const noble = (me, body) => N.act(s, me, body, { now: act.now, coins: 0, at: at[body.nation], keys: keys[body.nation], noble: true });
  return { ...w, c, noble };
}

test('alliances: offered and signed by those who speak abroad; allies pay the citizens\' tax', () => {
  const { s, a, b, act, noble, purse } = threeNations();
  // a plain citizen can't, a new Noble can't yet, the Minister of Foreign Affairs can
  a.open = true; purse.Dee = purse.Eve = 1 * GOLD;
  assert.ok(act('Dee', { op: 'apply', nation: a.id }).ok);
  assert.match(act('Dee', { op: 'ally', nation: a.id, other: b.id }).error, /Only the Emperor/);
  assert.match(noble('Dee', { op: 'ally', nation: a.id, other: b.id }).error, /3 days/);
  act.now += N.NOBLE_WAIT_MS;
  assert.ok(noble('Dee', { op: 'ally', nation: a.id, other: b.id }).ok);
  assert.match(act('Ada', { op: 'ally', nation: a.id, other: b.id }).error, /already an alliance/);
  assert.match(act('Bo', { op: 'ally-answer', nation: a.id, id: s.pacts[0].id, accept: true }).error, /Only the Emperor/);
  assert.ok(act('Bo', { op: 'ally-answer', nation: b.id, id: s.pacts[0].id, accept: true }).ok);
  assert.ok(N.allied(s, a.id, b.id));
  // Eve holds Southreach's passport: on Northmark's land she pays its market tax, not the tariff
  b.open = true;
  assert.ok(act('Eve', { op: 'apply', nation: b.id }).ok);
  a.fees.market = 2; a.fees.tariff = 10;
  assert.equal(N.dutyRate(s, a, 'Eve'), 2);
  assert.equal(N.dutyRate(s, a, 'Stranger'), 10);
  // allies can't go to war; ending the alliance leaves a day before war
  assert.match(act('Ada', { op: 'war', nation: a.id, other: b.id }).error, /your ally/);
  assert.ok(act('Ada', { op: 'appoint', nation: a.id, post: 'foreign', name: 'Dee' }).ok);
  assert.ok(act('Dee', { op: 'ally-end', nation: a.id, id: s.pacts[0].id }).ok);
  assert.match(act('Dee', { op: 'war', nation: a.id, other: b.id }).error, /truce/);
  act.now += N.BREAK_MS;
  assert.ok(act('Dee', { op: 'war', nation: a.id, other: b.id }).ok);
});

test('war: declared for a price, fought after an hour, allies defend, kills score on the land at war', () => {
  const { s, a, b, c, act, purse } = threeNations();
  // Eastholm is Southreach's ally: it joins the defence
  assert.ok(act('Bo', { op: 'ally', nation: b.id, other: c.id }).ok);
  assert.ok(act('Cid', { op: 'ally-answer', nation: c.id, id: s.pacts[0].id, accept: true }).ok);
  a.open = b.open = c.open = true; purse.Dee = purse.Eve = purse.Fay = 1 * GOLD;
  act('Dee', { op: 'apply', nation: a.id }); act('Eve', { op: 'apply', nation: b.id }); act('Fay', { op: 'apply', nation: c.id });
  const vault = a.vault;
  assert.ok(act('Ada', { op: 'war', nation: a.id, other: b.id }).ok);
  assert.equal(a.vault, vault - N.WAR_COST);
  assert.match(act('Ada', { op: 'war', nation: a.id, other: b.id }).error, /already at war/);
  // nobody on the other side may take the enemy's passport now
  assert.match(act('Eve', { op: 'apply', nation: a.id }).error, /at war with Northmark/);
  // not yet: the hour's notice
  assert.equal(N.warKill(s, 'Dee', 'Eve', b.id, act.now), null);
  act.now += N.WAR_NOTICE_MS;
  assert.ok(N.atWar(s, a.id, c.id, act.now));
  // a slaying on the land of a nation in the war scores; elsewhere, or between friends, it doesn't
  assert.match(N.warKill(s, 'Dee', 'Eve', b.id, act.now).text, /a point for Northmark .*1 to 0/);
  assert.match(N.warKill(s, 'Fay', 'Dee', a.id, act.now).text, /a point for Southreach .*1 to 1/);
  assert.equal(N.warKill(s, 'Dee', 'Eve', null, act.now), null);
  assert.equal(N.warKill(s, 'Eve', 'Fay', b.id, act.now), null);
  // trade deals between the two stop while the war lasts
  s.deals.push({ id: 99, a: a.id, b: b.id, rate: 0, state: 'on', at: 0 });
  assert.equal(N.dealBetween(s, a.id, b.id, act.now), null);
  // everyone can see the war and its score
  const v = N.view(s, 'Eve', act.now);
  assert.deepEqual(v.wars[0].sides, [[a.id], [b.id, c.id]]);
  assert.equal(v.wars[0].side, 1);
  assert.deepEqual(v.nations.find((n) => n.id === a.id).wars[0].score, [1, 1]);
  assert.ok(v.nations.find((n) => n.id === c.id).wars[0].ally);
});

test('peace: offered with coins from one vault to the other, then a truce; or the war runs out', () => {
  const { s, a, b, act } = threeNations();
  assert.ok(act('Ada', { op: 'war', nation: a.id, other: b.id }).ok);
  const war = s.wars[0];
  assert.match(act('Ada', { op: 'peace', nation: a.id, id: war.id, amount: 1000 * GOLD, payer: 'us' }).error, /free to pay/);
  assert.ok(act('Ada', { op: 'peace', nation: a.id, id: war.id, amount: 2 * GOLD, payer: 'us' }).ok);
  assert.ok(act('Bo', { op: 'peace-answer', nation: b.id, id: war.id, accept: false }).ok);
  assert.equal(war.offer, null);
  assert.ok(act('Bo', { op: 'peace', nation: b.id, id: war.id, amount: 3 * GOLD, payer: 'them' }).ok);
  const [va, vb] = [a.vault, b.vault];
  assert.ok(act('Ada', { op: 'peace-answer', nation: a.id, id: war.id, accept: true }).ok);
  assert.deepEqual([a.vault, b.vault], [va - 3 * GOLD, vb + 3 * GOLD]);
  assert.equal(s.wars.length, 0);
  assert.match(act('Ada', { op: 'war', nation: a.id, other: b.id }).error, /truce/);
  act.now += N.TRUCE_MS;
  assert.match(act('Ada', { op: 'war', nation: a.id, other: b.id }).error, /costs 5 Gold/);
  act('Ada', { op: 'give', nation: a.id, amount: 5 * GOLD });
  assert.ok(act('Ada', { op: 'war', nation: a.id, other: b.id }).ok);
  // left alone, it ends after the longest a war may last
  act.now += N.WAR_NOTICE_MS + N.WAR_MAX_MS;
  N.settle(s, act.now);
  assert.equal(s.wars.length, 0);
  assert.ok(a.log.some((l) => /ran its course/.test(l.text)));
});

test('the army: recruited from the people, paid each day, armed from the vault, mustered by a General', () => {
  const { s, a, act, purse } = threeNations();
  a.open = true; purse.Dee = 1 * GOLD;
  act('Dee', { op: 'apply', nation: a.id });
  assert.match(act('Dee', { op: 'recruit', nation: a.id }).error, /Only the Emperor, the Prime Minister or the Marshal/);
  assert.ok(act('Ada', { op: 'appoint', nation: a.id, post: 'marshal', name: 'Dee' }).ok);
  assert.ok(act('Dee', { op: 'recruit', nation: a.id, count: 2 }).ok);
  const [x, y] = a.army.soldiers;
  assert.equal(N.soldierLevel(x), 0); // no weapon: no soldier yet
  const v0 = a.vault;
  assert.ok(act('Dee', { op: 'equip', nation: a.id, id: x.id, weapon: 'copper_sword', armour: 'cloth_tunic' }).ok);
  assert.equal(a.vault, v0 - 48);
  assert.equal(N.soldierLevel(x), 10 + 9 + 6);
  assert.match(act('Dee', { op: 'equip', nation: a.id, id: x.id, weapon: 'willow_staff' }).error, /Choose a weapon/);
  // a day's wages come out of the vault; a vault that can't pay sends the newest home
  act.now += 24 * 3600 * 1000;
  N.settle(s, act.now);
  assert.equal(a.vault, v0 - 48 - 2 * N.WAGE.soldier);
  // a General musters the army up to the number set, armed with the kit
  assert.ok(act('Dee', { op: 'general', nation: a.id, id: y.id, muster: 4, weapon: 'copper_sword' }).ok);
  assert.equal(a.army.soldiers.length, 4);
  assert.ok(a.army.soldiers.every((sd) => sd.weapon));
  const pub = N.view(s, 'Stranger', act.now).nations.find((n) => n.id === a.id).army;
  assert.deepEqual([pub.soldiers, pub.guard.length], [4, 4]);
  a.vault = 0;
  act.now += 24 * 3600 * 1000;
  N.settle(s, act.now);
  assert.equal(a.army.soldiers.length, 0);
  assert.ok(a.log.some((l) => /went home unpaid/.test(l.text)));
});

test('a new nation designs its own flag and passport before it gives any', () => {
  const s = G.emptyGroups();
  const n0 = G.foundNation(s, 'Ada', 'Northmark', 100).nation;
  const ctx = { now: 1, coins: 20 * GOLD, at: inside(10, 10), keys: castle(10, 10) };
  assert.ok(N.act(s, 'Ada', { op: 'office', nation: n0.id }, ctx).ok);
  assert.match(N.act(s, 'Cy', { op: 'apply', nation: n0.id }, { ...ctx, coins: GOLD }).error, /no passport of its own/);
  assert.match(N.act(s, 'Cy', { op: 'design', nation: n0.id, ...design }, ctx).error, /Only the Emperor/);
  assert.match(N.act(s, 'Ada', { op: 'design', nation: n0.id, ...design, c2: 'navy' }, ctx).error, /two different colours/);
  assert.match(N.act(s, 'Ada', { op: 'design', nation: n0.id, ...design, emblem: 'cross' }, ctx).error, /emblem/);
  assert.ok(N.act(s, 'Ada', { op: 'design', nation: n0.id, ...design }, { ...ctx, at: { x: 9e4, z: 0 } }).ok); // from anywhere
  assert.deepEqual(n0.flag, { pattern: 'bands', colours: ['navy', 'gold', 'crimson'], emblem: 'lion' });
  assert.equal(N.view(s, 'Cy').nations[0].motto, 'Steady hands');
  // another nation may not copy the flag
  const n1 = G.foundNation(s, 'Bo', 'Southreach', 100).nation;
  assert.match(N.act(s, 'Bo', { op: 'design', nation: n1.id, ...design }, ctx).error, /flag of Northmark/);
  // passports open once designed
  n0.open = true;
  assert.ok(N.act(s, 'Cy', { op: 'apply', nation: n0.id }, { ...ctx, coins: GOLD }).ok);
  assert.ok(N.isCitizen(n0, 'Cy'));
});

test('founding a nation gives up every passport held, and any posts with them', () => {
  const { s, a, b, act, purse } = world();
  a.open = b.open = true;
  purse.Cy = GOLD;
  assert.ok(act('Cy', { op: 'apply', nation: a.id }).ok);
  assert.ok(act('Cy', { op: 'apply', nation: b.id }).ok);
  assert.ok(act('Ada', { op: 'appoint', nation: a.id, post: 'finance', name: 'Cy' }).ok);
  const r = G.foundNation(s, 'Cy', 'Eastholm', 100);
  assert.ok(r.ok);
  assert.deepEqual(r.gaveUp.sort(), ['Northmark', 'Southreach']);
  assert.equal(a.posts.finance, undefined);
  assert.deepEqual(N.passportsOf(s, 'Cy').map((n) => n.name), ['Eastholm']);
});

test('a nation can close its land: visas asked for, approved or declined, and bans', () => {
  const { s, a, b, act, purse } = world();
  purse.Cy = GOLD; purse.Di = GOLD;
  // no visa needed until the Interior says so
  assert.equal(N.entryOf(s, a, 'Cy', 'elf'), 'free');
  assert.match(act('Cy', { op: 'entry', nation: a.id, need: true, fee: 10 }).error, /Only the Emperor/);
  assert.ok(act('Ada', { op: 'entry', nation: a.id, need: true, fee: 10, auto: false }).ok);
  assert.equal(N.entryOf(s, a, 'Cy', 'elf'), 'need');
  assert.equal(N.entryOf(s, a, 'Ada', 'elf'), 'citizen');
  // asked for from anywhere; the fee is paid at once and comes back if declined
  assert.ok(act('Cy', { op: 'visa-apply', nation: a.id, kind: 'stay', purpose: 'trade' }, { x: 9e4, z: 0 }).ok);
  assert.equal(purse.Cy, GOLD - 70);
  assert.ok(act('Di', { op: 'visa-apply', nation: a.id, kind: 'visit' }, { x: 9e4, z: 0 }).ok);
  assert.ok(act('Ada', { op: 'visa-decide', nation: a.id, name: 'Cy', accept: true }).ok);
  assert.ok(act('Ada', { op: 'visa-decide', nation: a.id, name: 'Di' }).ok);
  assert.equal(N.entryOf(s, a, 'Cy', 'elf', act.now), 'visa');
  assert.equal(N.entryOf(s, a, 'Di', 'elf', act.now), 'need');
  assert.ok(act('Di', { op: 'collect', nation: a.id }).ok);
  assert.equal(purse.Di, GOLD);
  // stamped at once when the minister lets them through
  assert.ok(act('Ada', { op: 'entry', nation: a.id, need: true, fee: 0, auto: true }).ok);
  assert.ok(act('Di', { op: 'visa-apply', nation: a.id, kind: 'visit' }).ok);
  assert.equal(N.entryOf(s, a, 'Di', 'elf', act.now), 'visa');
  // bans: a player, a race, the holders of a passport; a ban beats a visa
  assert.ok(act('Ada', { op: 'ban', nation: a.id, kind: 'player', value: 'cy' }).ok);
  assert.equal(N.entryOf(s, a, 'Cy', 'elf', act.now), 'banned');
  assert.match(act('Cy', { op: 'visa-apply', nation: a.id, kind: 'visit' }).error, /banned you/);
  assert.ok(act('Ada', { op: 'ban', nation: a.id, kind: 'player', value: 'Cy', on: false }).ok);
  assert.ok(act('Ada', { op: 'ban', nation: a.id, kind: 'race', value: 'elf' }).ok);
  assert.equal(N.entryOf(s, a, 'Di', 'elf', act.now), 'banned');
  assert.equal(N.entryOf(s, a, 'Di', 'dwarf', act.now), 'visa');
  b.open = true; purse.Ed = GOLD;
  assert.ok(act('Ed', { op: 'apply', nation: b.id }).ok);
  assert.ok(act('Ada', { op: 'ban', nation: a.id, kind: 'nation', value: b.id }).ok);
  assert.equal(N.entryOf(s, a, 'Ed', 'dwarf', act.now), 'banned');
  assert.match(act('Ada', { op: 'ban', nation: a.id, kind: 'race', value: 'nope' }).error, /race/);
  // the visa can be taken back
  assert.ok(act('Ada', { op: 'visa-revoke', nation: a.id, name: 'Di' }).ok);
  assert.equal(N.entryOf(s, a, 'Di', 'dwarf', act.now), 'need');
});

test('the Emperor moves the capital to another castle for CAPITAL_FEE', () => {
  const s = G.emptyGroups();
  G.foundNation(s, 'Ada', 'Northmark', 100);
  const n = s.nations[0];
  const both = new Set([...castle(10, 10), ...castle(300, 300)]);
  const ctx = (o) => ({ now: 1, coins: 200 * GOLD, at: inside(10, 10), keys: both, ...o });
  assert.equal(N.act(s, 'Ada', { op: 'office', nation: n.id }, ctx()).delta, -N.OFFICE_FEE);
  assert.match(N.act(s, 'Ada', { op: 'office', nation: n.id }, ctx()).error, /already here/);
  assert.match(N.act(s, 'Ada', { op: 'office', nation: n.id }, ctx({ at: { x: 9000, z: 9000 } })).error, /another finished Castle/);
  assert.equal(N.act(s, 'Ada', { op: 'office', nation: n.id }, ctx({ at: inside(300, 300), coins: 5 })).need, N.CAPITAL_FEE);
  const r = N.act(s, 'Ada', { op: 'office', nation: n.id }, ctx({ at: inside(300, 300) }));
  assert.equal(r.delta, -N.CAPITAL_FEE);
  assert.equal(n.seat.x, 300);
  // pulling the old castle down doesn't make a move cheap
  const onlyOld = castle(10, 10);
  assert.equal(N.act(s, 'Ada', { op: 'office', nation: n.id }, ctx({ keys: onlyOld })).delta, -N.CAPITAL_FEE);
  assert.equal(n.seat.x, 10);
  // and a capital castle rebuilt where it stood is the capital again, for nothing
  assert.match(N.act(s, 'Ada', { op: 'office', nation: n.id }, ctx({ keys: onlyOld })).error, /already here/);
});

test('a claimed island is enough to found the nation all your islands belong to', () => {
  const D = require('../public/js/data/discovery.mjs');
  const s = G.emptyGroups();
  assert.match(G.foundNation(s, 'Ada', 'Northmark', 3).error, /an island you claimed/);
  assert.ok(G.foundNation(s, 'Ada', 'Northmark', 3, 1).ok);
  const charts = {};
  const c = { name: 'Ada', found: { isles: { i1: 9999, i2: 9999 } } };
  assert.ok(D.chartLand(charts, c, { isle: 'i1', how: 'claim', name: 'Greenhold' }).ok);
  assert.ok(D.chartLand(charts, c, { isle: 'i2', how: 'claim', name: 'Ashpeak' }).ok);
  assert.deepEqual(D.islesOf(charts, 'ada').map((i) => i.name), ['Greenhold', 'Ashpeak']);
});
