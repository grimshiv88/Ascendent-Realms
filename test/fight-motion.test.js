// Guard, parry, flinch and swing streaks (characters/fightmotion.js; Mohammed, 2026-12-01:
// "animate the fighting motions ... swords hitting each other or a shield to defend")
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GUARD, PARRY_WINDOW, guardKind, guardFaces, flinchCurve, poseGuard, endGuard, poseFlinch, FLINCH_TIME } from '../public/js/characters/fightmotion.js';
import { CONTROL, clashes } from '../public/js/data/controls.mjs';
import { ACTS, cleanAct } from '../public/js/data/livenet.mjs';

// a small jointed body like anatomy.js makes: two arms, two legs with knees, a spine and a head
function body() {
  const j = () => new THREE.Object3D();
  const arm = (side) => ({ shoulder: j(), elbow: j(), hand: j(), side });
  const leg = (side) => ({ hip: j(), knee: j(), side });
  return { root: Object.assign(j(), { userData: { height: 1.8 } }), arms: [arm(-1), arm(1)], legs: [leg(-1), leg(1)], spine: j(), head: j(), hips: j() };
}

test('what you guard with: a shield first, then a weapon (never a bow, never sheathed), else fists', () => {
  assert.equal(guardKind({ shield: {}, weapon: { type: 'sword' } }), 'shield');
  assert.equal(guardKind({ weapon: { type: 'sword' } }), 'weapon');
  assert.equal(guardKind({ weapon: { type: 'bow' } }), 'fists');
  assert.equal(guardKind({ weapon: { type: 'axe' } }, true), 'fists');
  assert.equal(guardKind({}), 'fists');
  // a shield stops the most, fists the least, and each block costs stamina
  assert.ok(GUARD.shield.stops > GUARD.weapon.stops && GUARD.weapon.stops > GUARD.fists.stops);
  assert.ok(Object.values(GUARD).every((g) => g.cost > 0 && g.stops < 1));
  assert.equal(GUARD.weapon.breath, 0, 'only a shield holds off a beast\'s breath');
  assert.ok(PARRY_WINDOW > 0.1 && PARRY_WINDOW < 0.4, 'a parry needs good timing, not luck');
});

test('the guard covers blows from in front, not from behind', () => {
  assert.ok(guardFaces(0, 0, 0, 0, 5)); // straight ahead (+z)
  assert.ok(guardFaces(0, 0, 0, 3, 4)); // ahead and to the side
  assert.ok(!guardFaces(0, 0, 0, 0, -5)); // behind
  assert.ok(!guardFaces(Math.PI / 2, 0, 0, -5, 0)); // facing +x, struck from -x
});

test('the guard puts back the shoulder turn the walk leaves alone', () => {
  const b = body();
  poseGuard(b, 'shield', 1);
  assert.ok(b.arms.some((a) => Math.abs(a.shoulder.rotation.y) > 0.5), 'the shield arm turns in across the chest');
  endGuard(b);
  assert.ok(b.arms.every((a) => a.shoulder.rotation.y === 0));
  // half raised: part way there
  const c = body();
  poseGuard(c, 'weapon', 0.5);
  assert.ok(c.arms[0].shoulder.rotation.x < 0 && c.arms[0].shoulder.rotation.x > -1.75);
});

test('a flinch snaps back and settles, and only touches joints the walk sets again', () => {
  assert.equal(flinchCurve(0), 0);
  assert.equal(flinchCurve(1), 0);
  assert.ok(Math.abs(flinchCurve(0.16) - 1) < 1e-9, 'the hardest jolt comes early');
  for (let k = 0; k <= 1; k += 0.01) assert.ok(Math.abs(flinchCurve(k)) <= 1.0001);
  assert.ok(FLINCH_TIME > 0.2 && FLINCH_TIME < 0.5);
  const b = body();
  poseFlinch(b, 0.16, 1.5, 0.5);
  assert.ok(b.spine.rotation.x < 0 && b.head.rotation.x < 0, 'thrown back');
  assert.equal(b.head.rotation.y, 0, 'the head\'s turn is left alone (the walk does not set it again)');
  assert.ok(b.arms.every((a) => a.shoulder.rotation.y === 0));
  // a serpent's head (no torso and legs to walk it) is never bent: it would stay bent
  const snake = { head: new THREE.Object3D(), slither: {} };
  poseFlinch(snake, 0.16, 1);
  assert.equal(snake.head.rotation.x, 0);
});

test('Guard has its own key and pad button, clashing with nothing', () => {
  assert.ok(CONTROL.guard);
  assert.equal(CONTROL.guard.tab, 'combat');
  assert.deepEqual(clashes(), {});
});

test('other players see your guard, flinch, parry and roll', () => {
  for (const k of ['roll', 'flinch', 'parry']) {
    assert.ok(ACTS.includes(k));
    assert.ok(cleanAct({ k, s: 1 }));
  }
  const world = readFileSync(new URL('../public/js/world/world.js', import.meta.url), 'utf8');
  assert.ok(world.includes("guardUp > GUARD_AT ? 'guard'"), 'the guard is shared as a pose');
  const others = readFileSync(new URL('../public/js/world/others.js', import.meta.url), 'utf8');
  assert.ok(others.includes("o.pose === 'guard'") && others.includes('poseFlinch'));
});

test('a blow your guard takes is cut down; a parry takes none and staggers the foe', () => {
  const world = readFileSync(new URL('../public/js/world/world.js', import.meta.url), 'utf8');
  assert.ok(world.includes('const through = guardTake(m, breath);'));
  assert.ok(world.includes('if (through <= 0) return;'));
  assert.ok(world.includes('creatures.stagger?.(m, 1.7)'));
  const creatures = readFileSync(new URL('../public/js/world/creatures.js', import.meta.url), 'utf8');
  assert.ok(/hit, stagger,/.test(creatures), 'creatures.js offers stagger');
});
