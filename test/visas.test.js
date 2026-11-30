const test = require('node:test');
const assert = require('node:assert');
const { VISAS, VISA_LEVEL, BAN_MS, visaCheck, stampVisa, banVisa, visaFor, visasHeld, cleanVisas } = require('../public/js/data/visas.mjs');
const { DAY_MS } = require('../public/js/data/clock.mjs');

const now = 1_800_000_000_000;
const who = (o = {}) => ({ level: 30, coins: 100000, ...o });

test('a grown traveller with the fee gets a visa, written for that city only', () => {
  const c = who();
  const ok = visaCheck(c, 'emberfall', 'stay', now);
  assert.deepStrictEqual(ok, { fee: VISAS.stay.fee, days: 7 });
  const v = stampVisa(c, 'emberfall', 'stay', 'trade', now);
  assert.strictEqual(v.until, now + 7 * DAY_MS);
  assert.strictEqual(v.purpose, 'trade');
  assert.ok(visaFor(c, 'emberfall', now + 1000));
  assert.strictEqual(visaFor(c, 'ashgrave', now), null);
  assert.strictEqual(visaFor(c, 'emberfall', now + 7 * DAY_MS + 1), null);
});

test('children, beginners and the poor are refused', () => {
  assert.ok(visaCheck(who({ child: { school: 'x' } }), 'central', 'visit', now).error);
  assert.ok(visaCheck(who({ level: VISA_LEVEL - 1 }), 'central', 'visit', now).error);
  assert.strictEqual(visaCheck(who({ coins: VISAS.long.fee - 1 }), 'central', 'long', now).error, 'Insufficient funds.');
  assert.ok(visaCheck(who(), 'central', 'forever', now).error);
});

test('renewing adds the new days on top, but not past two long stays', () => {
  const c = who();
  stampVisa(c, 'mirehaven', 'long', 'visit', now);
  stampVisa(c, 'mirehaven', 'visit', 'visit', now + DAY_MS);
  assert.strictEqual(visaFor(c, 'mirehaven', now).until, now + 31 * DAY_MS);
  assert.ok(visaCheck(c, 'mirehaven', 'long', now).error); // more than 30 days still left
  assert.strictEqual(c.visas.length, 1);
});

test('overstaying bans a new visa for a day of the realm', () => {
  const c = who();
  banVisa(c, 'lumenhollow', now);
  assert.strictEqual(visaFor(c, 'lumenhollow', now), null);
  assert.ok(visaCheck(c, 'lumenhollow', 'visit', now + 1000).error);
  assert.ok(!visaCheck(c, 'lumenhollow', 'visit', now + BAN_MS + 1).error);
  assert.strictEqual(visasHeld(c, now).length, 0);
});

test('the server keeps only well-formed visas', () => {
  const good = { city: 'emberfall', kind: 'stay', purpose: 'work', until: now + DAY_MS };
  const out = cleanVisas([good, { city: 'emberfall', kind: 'stay', until: now + 2 * DAY_MS }, { city: 'x y', kind: 'stay', until: now }, { city: 'ashgrave', kind: 'stay', until: now + 400 * DAY_MS }, { city: 'mirehaven', kind: 'nope', until: now }, null], now);
  assert.deepStrictEqual(out, [good]);
  assert.deepStrictEqual(cleanVisas('nope', now), []);
});
