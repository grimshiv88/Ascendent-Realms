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
  assert.match(act('Di', { op: 'fees', nation: a.id, passport: 100, market: 5, tariff: 2, spread: 1 }).error, /at least the market tax/);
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
  act('Ada', { op: 'fees', nation: a.id, passport: 0, market: 2, tariff: 20, spread: 5 });
  act('Ada', { op: 'currency', nation: a.id, name: 'North Mark', value: 30 });
  act('Bo', { op: 'currency', nation: b.id, name: 'South Pearl', value: 70 });
  assert.equal(N.dutyRate(s, a, 'Ada'), 2);
  assert.equal(N.dutyRate(s, a, 'Bo'), 20);
  assert.match(act('Ada', { op: 'deal', nation: a.id, other: a.id, rate: 5 }).error, /another nation/);
  assert.ok(act('Ada', { op: 'deal', nation: a.id, other: b.id, rate: 5 }).ok);
  assert.equal(N.dutyRate(s, a, 'Bo'), 20); // not signed yet
  assert.match(act('Ada', { op: 'deal-answer', nation: a.id, id: s.deals[0].id, accept: true }).error, /gone/);
  assert.ok(act('Bo', { op: 'deal-answer', nation: b.id, id: s.deals[0].id, accept: true }).ok);
  assert.equal(N.dutyRate(s, a, 'Bo'), 5);
  assert.equal(N.dutyRate(s, b, 'Ada'), 0); // Southreach's own tariff is lower than the deal
  // tax on a trade: taken from the coins each side receives
  const cuts = N.takeDuty(s, a, { Ada: 1000, Bo: 1000, Zed: 99 });
  assert.deepEqual(cuts, { ada: 20, bo: 50, zed: 19 });
  assert.equal(a.vault, 89);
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
  assert.equal(N.dutyRate(s, a, 'Bo'), 20);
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
