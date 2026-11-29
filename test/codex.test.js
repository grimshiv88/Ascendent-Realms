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

test('a list is in order: by rank then name, by type, by level or by price', () => {
  const list = (sort) => find(codex.ENTRIES, '', { cat: 'weapons', sort });
  const inOrder = (xs, cmp) => xs.every((x, i) => !i || cmp(xs[i - 1], x) <= 0);
  assert.ok(inOrder(list('rank-low'), (a, b) => a.rank.order - b.rank.order || a.name.localeCompare(b.name)));
  assert.ok(inOrder(list('name'), (a, b) => a.name.localeCompare(b.name)));
  assert.ok(inOrder(list('type'), (a, b) => a.kind.localeCompare(b.kind)));
  assert.ok(inOrder(list('price').filter((e) => e.price != null), (a, b) => a.price - b.price));
  // what has no level comes last
  const levels = list('level').map((e) => e.level);
  assert.ok(levels.indexOf(null) === -1 || levels.slice(levels.indexOf(null)).every((l) => l === null));
});

test('what can be made says what it takes, from the game\'s own crafting rules', async () => {
  const I = await load('js/data/items.mjs');
  const sword = codex.entry('weapons/iron_sword');
  assert.deepEqual(sword.makes.find((w) => w.title === 'Forged by a Blacksmith').needs, I.forgeCost(I.ITEMS.iron_sword).needs);
  assert.ok(sword.makes.some((w) => w.title === 'Merged at a smithy' && w.pairs.length));
  assert.ok(sword.facets['How you get it'].includes('Can be made'));
  assert.deepEqual(codex.entry('items/steel_ingot').makes[0].needs, [['iron_ore', 2], ['firewood', 1]]);
  assert.deepEqual(codex.entry('items/potion').makes[0].needs, [['herb', I.brewHerbs('potion')]]);
  assert.equal(codex.entry('items/cooked_beef').makes[0].needs[0][0], 'raw_beef');
  assert.equal(codex.entry('items/carrot').makes[0].needs[0][0], 'seed_carrot');
  // every ingredient has a page of its own, and says what it goes into
  for (const e of codex.ENTRIES) for (const w of e.makes) for (const id of [...(w.needs || []).map(([part]) => part), ...(w.pairs || []).flat()]) assert.ok(codex.itemEntry(id), `${id} (for ${e.key})`);
  assert.ok(codex.entry('items/steel_ingot').links.find(([label]) => label === 'Used to make')[1].includes('weapons/iron_sword'));
  // nothing Mythic is ever made
  assert.ok(codex.ENTRIES.filter((e) => e.rank?.name === 'Mythic').every((e) => !e.makes.length));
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
