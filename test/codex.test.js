// The Codex (public/site): what it lists, what it must never list, and how its search ranks.
// Run with: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const load = (file) => import(require('node:url').pathToFileURL(path.join(__dirname, '..', 'public', file)).href);
let codex, find, lore, game;
test.before(async () => {
  codex = await load('site/js/codex.js');
  ({ search: find } = await load('site/js/search.js'));
  lore = await load('site/js/lore.js');
  game = await load('js/data/game-data.mjs');
});

test('every entry has a name and a text, keys are unique and every link leads somewhere', () => {
  const keys = new Set();
  for (const e of codex.ENTRIES) {
    assert.ok(e.name && e.text && e.kind, `${e.key} is missing its name, kind or text`);
    assert.ok(!keys.has(e.key), `${e.key} is listed twice`);
    keys.add(e.key);
    assert.ok(codex.CATEGORIES.some((c) => c.id === e.cat), `${e.key} is in no category`);
  }
  for (const e of codex.ENTRIES) for (const [, links] of e.links) for (const k of links) assert.ok(keys.has(k), `${e.key} links to ${k}, which isn't there`);
  for (const c of codex.CATEGORIES) assert.ok(codex.countIn(c.id) > 0, `${c.name} is empty`);
});

test('the wild monsters match the game', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'world', 'creatures.js'), 'utf8');
  for (const [id, name, lo, hi, fierce, drops] of lore.WILD_MONSTERS) {
    const line = src.split('\n').find((l) => l.trim().startsWith(`${id}: {`));
    assert.ok(line, `${id} is no longer a monster in the game`);
    assert.ok(line.includes(`name: '${name}'`), `${id} is not called ${name} in the game`);
    assert.ok(line.includes(`levels: [${lo}, ${hi}]`), `${id} has other levels in the game`);
    assert.ok(line.includes(`aggressive: ${fierce}`), `${id} has another temper in the game`);
    const inGame = [...line.slice(line.indexOf('drops:')).matchAll(/\['(\w+)'/g)].map((m) => m[1]);
    assert.deepEqual(drops, inGame, `${id} drops other things in the game`);
  }
});

test('what players must find out for themselves is not in the Codex', () => {
  const all = codex.ENTRIES.map((e) => JSON.stringify([e.name, e.kind, e.text, e.more, e.facts, e.tags]));
  // what a race evolves into and what a class advances into (a wild monster may share such a name;
  // the race and class pages themselves must not give the path away)
  for (const [id, forms] of Object.entries(game.EVOLUTIONS)) {
    const page = JSON.stringify(codex.entry(`races/${id}`));
    for (const form of forms.slice(1)) assert.ok(!page.includes(form), `the ${id} page names its evolution ${form}`);
  }
  for (const [id, steps] of Object.entries(game.ADVANCEMENTS)) {
    const page = JSON.stringify(codex.entry(`classes/${id}`) || '');
    for (const step of steps.slice(1)) if (step !== steps[0]) assert.ok(!page.includes(`"${step}"`) && !page.includes(` ${step}.`), `the ${id} page names its advancement ${step}`);
  }
  // hidden and dark classes, Unique Skills, cults and the Dark Side
  for (const [id, c] of Object.entries(game.CLASSES)) if (c.hidden || c.dark) assert.equal(codex.entry(`classes/${id}`), null);
  for (const word of [/\bcult/i, /dark side/i, /\bpact\b/i, /rulebook/i, /unique skill/i, /\badmin/i]) {
    const hit = all.find((t) => word.test(t));
    assert.equal(hit, undefined, `${word} appears in the Codex: ${hit?.slice(0, 120)}`);
  }
  // a Monster King's page keeps to their name, title and castle
  assert.deepEqual(codex.entry('people/king-goblin').facts.map(([k]) => k), ['Title', 'Castle', 'Land']);
});

test('the search puts the best answer first, forgives a slip and keeps to a category', () => {
  const top = (q, opts) => find(codex.ENTRIES, q, opts).map((e) => e.key);
  assert.equal(top('iron sword')[0], 'weapons/iron_sword');
  assert.equal(top('Knight\'s Blade')[0], 'weapons/knight_blade');
  assert.equal(top('goblin')[0], 'races/goblin');
  assert.ok(top('drgon').includes('creatures/beast-fire_dragon'), 'a missing letter still finds the dragon');
  assert.deepEqual(top('zzzzqq'), []);
  assert.ok(top('fire', { cat: 'spells' }).every((k) => k.startsWith('spells/')));
  assert.equal(top('', { cat: 'races' }).length, codex.countIn('races'));
  const byRank = find(codex.ENTRIES, '', { cat: 'weapons', sort: 'rank' });
  assert.ok(byRank[0].rank.order >= byRank.at(-1).rank.order);
});

test('achievements are earned from facts alone', async () => {
  const A = await load('js/data/achievements.mjs');
  assert.deepEqual(A.earnedIds(A.factsOf(null)), []);
  const facts = A.factsOf({ level: 20, cls: 'mage', skills: ['a'], coins: 999, caves: {} }, { plots: 1, wins: 10, joined: Date.now() - 31 * 86400000 });
  assert.deepEqual(A.earnedIds(facts), ['first_steps', 'come_of_age', 'apprentice', 'adept', 'first_skill', 'landowner', 'first_blood', 'duellist', 'old_hand']);
  assert.deepEqual(A.earnedIds(A.factsOf({ level: 3, cls: 'child' })), ['first_steps']);
  assert.deepEqual(A.progressOf(A.ACHIEVEMENTS.find((a) => a.id === 'veteran'), facts), { have: 20, goal: 50, share: 0.4 });
  // junk never earns anything
  assert.deepEqual(A.earnedIds(A.factsOf({ level: 'lots', coins: -5, skills: null }, { plots: NaN })), []);
  assert.equal(new Set(A.ACHIEVEMENTS.map((a) => a.id)).size, A.ACHIEVEMENTS.length);
});
