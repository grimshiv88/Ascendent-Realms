// Dragon race data: breath falls off with distance, look choices are checked, bloodlines always found
import test from 'node:test';
import assert from 'node:assert/strict';
import { breathFalloff, BREATH_NEAR, BREATH_FAR, cleanDragonLook, bloodlineOf, BLOODLINES, dragonStage, wildBreathReach } from '../public/js/data/dragons.mjs';
import { cleanLook } from '../public/js/data/game-data.mjs';

test('breath is strongest up close and weakest at the end of its reach', () => {
  assert.equal(breathFalloff(1, 32), BREATH_NEAR);
  assert.equal(breathFalloff(8, 32), 1);
  assert.ok(Math.abs(breathFalloff(32, 32) - BREATH_FAR) < 1e-9);
  assert.equal(breathFalloff(33, 32), 0);
  let prev = Infinity;
  for (let d = 0; d <= 32; d += 0.5) { const f = breathFalloff(d, 32); assert.ok(f <= prev + 1e-9); prev = f; }
});

test('wild breath reach by kind', () => {
  assert.equal(wildBreathReach({ shape: 'wyvern' }), 22);
  assert.equal(wildBreathReach({ shape: 'dragon', king: true }), 48);
  assert.equal(wildBreathReach({ shape: 'dragon' }), 32);
});

test('only known look choices are kept', () => {
  assert.deepEqual(cleanDragonLook({ horns: 'curled', hornColor: '#D9A93A', belly: '#123456', wing: '' }), { horns: 'curled', hornColor: '#d9a93a' });
  assert.deepEqual(cleanDragonLook({ horns: '<script>' }), {});
  const out = cleanLook('dragonewt', { horns: 'crown', wing: '#2a4a2e' });
  assert.equal(out.horns, 'crown');
  assert.equal(out.wing, '#2a4a2e');
});

test('every colour finds a bloodline, stages clamp', () => {
  assert.equal(bloodlineOf('#9a2f2a').name, 'Ember');
  assert.equal(bloodlineOf('#3050a0').name, 'Tide');
  assert.ok(Object.values(BLOODLINES).includes(bloodlineOf('not a colour')));
  assert.equal(dragonStage(-3).name, 'Dragonewt');
  assert.equal(dragonStage(99).name, 'Ancient Dragon');
});

// ---------- the Dragon Keeps ----------
import { KEEP_SPOTS, keepOf, levelKeeps, inDragonKeep } from '../public/js/data/dragonkeeps.mjs';
import { allLairs } from '../public/js/data/beasts.mjs';
import { EGGS, EGG_ITEMS } from '../public/js/data/eggs.mjs';
import { heightAt } from '../public/js/data/world-layout.mjs';

test('every lair with eggs has a keep, well below and away from it, on level ground', () => {
  levelKeeps();
  for (const L of allLairs()) {
    if (!EGGS[L.kind]) continue;
    const k = keepOf(L.id);
    assert.ok(k, `${L.id} has a keep`);
    const d = Math.hypot(k.x - L.x, k.z - L.z);
    assert.ok(d >= 450 && d <= 1600, `${L.id} keep ${Math.round(d)} m out`);
    assert.ok(k.y < heightAt(L.x, L.z), `${L.id} keep is lower than its lair`);
    for (const [ox, oz] of [[0, 0], [15, 15], [-15, 15], [15, -15], [-15, -15]]) assert.ok(Math.abs(heightAt(k.x + ox, k.z + oz) - k.y) < 0.05, `${L.id} keep ground is level`);
    assert.ok(inDragonKeep(k.x + 10, k.z - 10) && !inDragonKeep(k.x + 40, k.z));
  }
  assert.equal(Object.keys(KEEP_SPOTS).length, allLairs().filter((L) => EGGS[L.kind]).length);
});

test('a Dragon Egg says how to hatch it, step by step', () => {
  for (const id of Object.keys(EGGS)) {
    const t = EGG_ITEMS[`egg_${id}`].text;
    for (const step of ['How to hatch it', '1. ', '2. ', '3. ', '4. ', '5. ', 'Set it down here to hatch it']) assert.ok(t.includes(step), `${id}: ${step}`);
  }
});
