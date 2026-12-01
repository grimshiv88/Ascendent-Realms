// Every skill move can be acted out by every kind of body without throwing (public/js/world/skillmoves.js).
// A four-legged or serpent monster form has legs with no knee and no arms; a missing joint used to
// throw inside the game loop and freeze the game the moment a skill was used. Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');

const joint = () => ({ rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } });
const BODIES = {
  'four legs, no knees, no arms': () => ({ legs: [1, -1, 1, -1].map((side) => ({ hip: joint(), side })), root: joint() }),
  'serpent, no limbs': () => ({ root: joint(), head: joint() }),
  'arms with no elbows': () => ({ arms: [1, -1].map((side) => ({ shoulder: joint(), side })), legs: [1, -1].map((side) => ({ hip: joint(), side })), root: joint() }),
  'full humanoid': () => ({ arms: [1, -1].map((side) => ({ shoulder: joint(), elbow: joint(), side })), legs: [1, -1].map((side) => ({ hip: joint(), knee: joint(), side })), spine: joint(), head: joint(), root: joint() }),
};

test('every move poses every body from start to end', async () => {
  const { MOVES } = await import('../public/js/world/skillmoves.js');
  for (const [name, move] of Object.entries(MOVES)) {
    for (const [kind, make] of Object.entries(BODIES)) {
      const r = { ...make(), headBase: 0, baseY: 0, bodyH: 1.8, avatar: { position: joint().position, rotation: joint().rotation }, heading: 0 };
      for (const k of [0, 0.25, 0.5, 0.75, 1]) assert.doesNotThrow(() => move.pose(r, k), `${name} on ${kind} at ${k}`);
    }
  }
});
