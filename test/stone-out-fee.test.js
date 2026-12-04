const test = require('node:test');
const assert = require('node:assert');

// Taking a skill back out of a piece of gear costs coins, by the piece and the skill's rank
test('stone out fee grows with the gear and the skill rank', async () => {
  const { ITEMS, rankOf, stoneOutFee, RANK } = await import('../public/js/data/items.mjs');
  const { SKILLS } = await import('../public/js/data/skills.mjs');
  const weapon = (r) => Object.values(ITEMS).find((i) => i.kind === 'weapon' && rankOf(i) === r);
  const byRank = (l) => Object.keys(SKILLS).find((k) => SKILLS[k].rank === l);
  const refined = weapon(RANK.REFINED), rare = weapon(RANK.RARE), mythic = weapon(RANK.MYTHIC);
  const f = byRank('F'), s = byRank('S'), sss = byRank('SSS');
  for (const w of [refined, rare, mythic]) {
    assert.ok(stoneOutFee(w, 0, f) > 0);
    assert.ok(stoneOutFee(w, 0, f) < stoneOutFee(w, 0, s));
    assert.ok(stoneOutFee(w, 0, s) < stoneOutFee(w, 0, sss));
  }
  assert.ok(stoneOutFee(refined, 0, s) < stoneOutFee(rare, 0, s));
  assert.ok(stoneOutFee(rare, 0, s) < stoneOutFee(mythic, 0, s));
  assert.strictEqual(stoneOutFee(refined, 0, f) % 10, 0);
});
