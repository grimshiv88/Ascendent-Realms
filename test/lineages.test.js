import test from 'node:test';
import assert from 'node:assert/strict';
import { LINEAGES, lineageOf, lineagesFor, BASE_LINEAGE } from '../public/js/data/lineages.mjs';
import { cleanLook, RACES } from '../public/js/data/game-data.mjs';

test('the horned folk are called the Kagari and have no animal look', () => {
  assert.equal(RACES.beastkin.name, 'Kagari');
  assert.doesNotMatch(RACES.beastkin.blurb, /wolf|fur|tail/i);
});

test('every race with lineages has 1 base, 3 Commoner and 5 Noble lineages', () => {
  for (const [race, set] of Object.entries(LINEAGES)) {
    const ranks = Object.values(set).map((l) => l.rank);
    assert.equal(ranks.filter((r) => r === 'base').length, 1, race);
    assert.equal(ranks.filter((r) => r === 'common').length, 3, race);
    assert.equal(ranks.filter((r) => r === 'noble').length, 5, race);
    assert.equal(set[BASE_LINEAGE[race]].rank, 'base', race);
  }
});

test('Nobles may take every lineage, Commoners the lesser ones, Lowborn only the base', () => {
  assert.equal(lineagesFor('beastkin', 'noble').length, 9);
  assert.deepEqual(lineagesFor('beastkin', 'commoner'), ['kin', 'swifthorn', 'ironhorn', 'duskhorn']);
  assert.deepEqual(lineagesFor('beastkin', 'lowborn'), ['kin']);
});

test('a new character cannot claim a Noble lineage', () => {
  assert.equal(cleanLook('beastkin', { lineage: 'hornblade' }).lineage, 'kin');
  assert.equal(cleanLook('beastkin', { lineage: 'duskhorn' }).lineage, 'duskhorn');
  assert.equal(cleanLook('giant', {}).lineage, 'stoneborn');
  assert.equal(cleanLook('elf', { lineage: 'kin' }).lineage, undefined);
  assert.equal(lineageOf('beastkin', { lineage: 'nope' }).id, 'kin');
});
