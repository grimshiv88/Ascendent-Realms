import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyAilment, stepAilments, ailmentIcons, ailmentScale, FREEZE_AT } from '../public/js/data/ailments.mjs';
import { ELEMENT_FX } from '../public/js/data/elements.mjs';
import { EFFECTS } from '../public/js/data/items.mjs';

const foe = (level = 100, extra = {}) => ({ level, hp: 1000, maxHp: 1000, kind: {}, ...extra });
const run = (m, secs, dt = 0.1) => { const out = []; for (let t = 0; t < secs; t += dt) stepAilments(m, dt, out); return out; };

test('frost slows, and enough frost freezes it solid', () => {
  const m = foe();
  assert.equal(applyAilment(m, 'frost', { level: 100 }), '');
  stepAilments(m, 0.01, []);
  assert.equal(m.slowBy, 0.5);
  let said = '';
  for (let i = 0; i < FREEZE_AT && !said; i++) said = applyAilment(m, 'frost', { level: 100 });
  assert.equal(said, 'Frozen!');
  assert.ok(m.stun >= 2, 'it cannot move');
  assert.match(ailmentIcons(m), /🧊/);
  // it can't be frozen again straight after it thaws
  run(m, 3);
  for (let i = 0; i < 5; i++) assert.equal(applyAilment(m, 'frost', { level: 100 }), '');
});

test('fire burns every second and thaws ice; water puts it out, and a soaked foe steams', () => {
  const m = foe();
  applyAilment(m, 'burn', { dmg: 100, level: 100 });
  const hurts = run(m, 2.05);
  assert.deepEqual(hurts, ['burn', 20, 'burn', 20]);
  applyAilment(m, 'soak', { level: 100 });
  assert.equal(m.ail.burn, undefined);
  assert.equal(applyAilment(m, 'burn', { dmg: 100, level: 100 }), 'Steam!');
  assert.equal(m.ail.burn, undefined);
  for (let i = 0; i < 3; i++) applyAilment(m, 'frost', { level: 100 });
  assert.ok(m.ail.frozen);
  applyAilment(m, 'burn', { dmg: 100, level: 100 });
  assert.equal(m.ail.frozen, undefined);
  assert.equal(m.stun, 0);
});

test('lightning stuns for a moment, longer when soaked, never over and over', () => {
  const m = foe();
  applyAilment(m, 'shock', { level: 100 });
  const dry = m.stun;
  assert.ok(dry > 0.5 && dry < 1);
  applyAilment(m, 'shock', { level: 100 });
  assert.equal(m.stun, dry, 'resting from the last shock');
  const wet = foe();
  applyAilment(wet, 'soak', { level: 100 });
  applyAilment(wet, 'shock', { level: 100 });
  assert.ok(wet.stun > dry * 1.5);
});

test('every element has its effect, and each is a known one', () => {
  for (const el of ['Fire', 'Water', 'Lightning', 'Nature', 'Earth', 'Wind', 'Light', 'Shadow']) assert.ok(EFFECTS[ELEMENT_FX[el]], el);
  const m = foe();
  assert.equal(applyAilment(m, 'quake', { level: 100 }), 'Knocked down!');
  applyAilment(m, 'dazzle', { level: 100 });
  stepAilments(m, 0.01, []);
  assert.equal(m.miss, 0.5);
});

test('the level gap: far-higher foes shrug it off, bosses resist, great beasts are never frozen', () => {
  assert.equal(ailmentScale(100, 100), 1);
  assert.ok(ailmentScale(100, 160) < 0.4);
  assert.ok(ailmentScale(100, 60) > 1);
  assert.equal(applyAilment(foe(500), 'burn', { dmg: 100, level: 100 }), '');
  assert.equal(foe(500).ail, undefined);
  const boss = foe(100, { boss: true }), plain = foe(100);
  applyAilment(boss, 'shock', { level: 100 }); applyAilment(plain, 'shock', { level: 100 });
  assert.ok(boss.stun < plain.stun);
  const dragon = foe(100, { kind: { beast: {} } });
  for (let i = 0; i < 20; i++) applyAilment(dragon, 'frost', { level: 100 });
  assert.equal(dragon.ail.frozen, undefined);
  assert.equal(applyAilment(dragon, 'shock', { level: 100 }), '');
  assert.ok(!(dragon.stun > 0));
});

test('it wears off and leaves the foe as it was', () => {
  const m = foe();
  applyAilment(m, 'frost', { level: 100 });
  applyAilment(m, 'dazzle', { level: 100 });
  run(m, 10);
  assert.equal(m.ail, undefined);
  assert.equal(m.slowBy, undefined);
  assert.equal(m.miss, 0);
  assert.equal(ailmentIcons(m), '');
});
