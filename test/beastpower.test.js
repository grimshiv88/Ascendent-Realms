// Monster-form powers (public/js/data/beastpower.mjs): one per monster race, only in monster form.
// Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../public/js/data/beastpower.mjs');
const V = require('../public/js/data/pvp.mjs');
const { RACES } = require('../public/js/data/game-data.mjs');

const monsters = Object.keys(RACES).filter((r) => RACES[r].side === 'monster');

test('every monster race has its own power, player races have none', () => {
  for (const r of monsters) assert.ok(B.BEAST_POWERS[r], r);
  assert.equal(new Set(monsters.map((r) => B.BEAST_POWERS[r].name)).size, monsters.length);
  for (const r of Object.keys(RACES).filter((x) => RACES[x].side === 'player')) assert.equal(B.beastPower({ race: r, side: 'player', form: 'humanoid' }), null);
});

test('the power works in monster form only', () => {
  for (const r of monsters) {
    const p = B.beastPower({ race: r, side: 'monster', form: 'monster', stage: 0 });
    assert.equal(p.id, 'beast');
    assert.ok(p.mult > 0 && p.sp > 0 && p.cd > 0, r);
    assert.equal(B.beastPower({ race: r, side: 'monster', form: 'humanoid', stage: 0 }), null, `${r} humanoid`);
    assert.ok(B.beastPower({ race: r, side: 'monster', form: 'humanoid' }, true), 'still shown greyed in the Skills window');
  }
});

test('each evolution makes it stronger', () => {
  for (const r of monsters) {
    const a = B.beastPower({ race: r, side: 'monster', form: 'monster', stage: 0 });
    const b = B.beastPower({ race: r, side: 'monster', form: 'monster', stage: 5 });
    assert.ok(b.mult > a.mult, r);
  }
});

test('in a fight between players the server refuses it from humanoid form', () => {
  const base = { race: 'dragonewt', side: 'monster', level: 120, stage: 3, stats: { str: 20, agi: 10, dex: 10, sta: 10, int: 10 }, equipped: {}, inventory: [] };
  const beast = V.blowOf(V.fighterOf({ ...base, form: 'monster' }), { k: 'skill', id: 'beast' });
  assert.ok(beast && beast.mult > 0 && beast.key === 's:beast');
  assert.equal(V.blowOf(V.fighterOf({ ...base, form: 'humanoid' }), { k: 'skill', id: 'beast' }), null);
});
