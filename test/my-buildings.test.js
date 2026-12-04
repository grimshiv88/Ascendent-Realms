// Your buildings on the map: one mark per joined-up building, named by what it was built as
import test from 'node:test';
import assert from 'node:assert/strict';
import { placeBuilding, myBuildings, restPlaces } from '../public/js/data/building.mjs';

test('each building you built is found once, with its name', () => {
  const pieces = [...placeBuilding('house', 0, 0, 0), ...placeBuilding('castle', 40, 40, 0), ...placeBuilding('barn', 0, 20, 0)];
  const list = myBuildings([{ pieces }]);
  assert.deepEqual(list.map((b) => b.name).sort(), ['Barn', 'Castle', 'House']);
  assert.equal(list.find((b) => b.name === 'Castle').fort, true);
  assert.equal(list.find((b) => b.name === 'House').fort, false);
});

test('fences, lamps and bare walls are not buildings; hand-built ones get a fitting name', () => {
  const pieces = [
    { t: 'fence', x: 0, z: 0, l: 0, e: 'n' }, { t: 'lantern', x: 3, z: 3, l: 0 },
    { t: 'wall', x: 20, z: 20, l: 0, e: 'n' },
    { t: 'foundation', x: 50, z: 50, l: 0 }, { t: 'anvil', x: 50, z: 50, l: 0 },
    { t: 'foundation', x: 80, z: 80, l: 0 }, { t: 'foundation', x: 81, z: 80, l: 0 },
  ];
  assert.deepEqual(myBuildings([{ pieces }]).map((b) => b.name), ['Smithy', 'Building']);
});

test('naming every building does not make it a resting place for creatures', () => {
  const pieces = [...placeBuilding('house', 0, 0, 0), ...placeBuilding('stable', 20, 0, 0)];
  assert.deepEqual(restPlaces([{ ix: 0, iz: 0, pieces }]).map((r) => r.name), ['Stable']);
});
