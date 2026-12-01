// The knights' secret quests (data/mentors.mjs). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../public/js/data/mentors.mjs');
const P = require('../public/js/data/citypass.mjs');
const { SKILLS } = require('../public/js/data/skills.mjs');

const all = () => true;
const FIST = 'secret_mountain_fist', STEP = 'secret_gutter_step';

test('every technique has a quest, a knight for each side, and tasks that are real deeds', () => {
  const { DEEDS } = require('../public/js/data/titles.mjs');
  for (const id of M.SECRET_IDS) {
    const q = M.KNIGHT_QUESTS[id];
    assert.ok(q?.name && q.trials.length, id);
    for (const d of [...Object.keys(q.opens), ...q.trials.map((t) => t[0])]) assert.ok(DEEDS.includes(d), `${id}: ${d}`);
    assert.equal(M.mentorFor(id, false).city, 'central');
    assert.notEqual(M.mentorFor(id, true).city, 'central');
  }
  assert.equal(M.knightTitle(M.MENTOR.ostra), 'Lord Commander of the Castle Guard');
  assert.equal(M.knightTitle(M.MENTOR.ghorr), 'High Warlord of the Hill Guard');
});

test('a quest opens only with the level, the element and the deeds, one at a time, lowest rank first', () => {
  const c = { level: 24, deeds: { kill: 50, den: 1 }, mastered: [], knightQuests: {} };
  assert.equal(M.nextKnightQuest(c, all), null); // (too low a level)
  c.level = 25;
  assert.equal(M.nextKnightQuest({ ...c, deeds: { kill: 49, den: 1 } }, all), null);
  assert.equal(M.nextKnightQuest(c, (el) => el !== SKILLS[FIST].el), null);
  assert.equal(M.nextKnightQuest(c, all), FIST);
  c.knightQuests[FIST] = M.startKnightQuest(c, FIST);
  Object.assign(c, { level: 100, deeds: { ...c.deeds, night: 60, chest: 5 } });
  assert.equal(M.nextKnightQuest(c, all), null); // (one is running)
  c.mastered.push(FIST);
  assert.equal(M.nextKnightQuest(c, all), STEP);
});

test('tasks count from the day the letter came, and the knight will not spar before they are done', () => {
  const c = { level: 30, deeds: { kill: 80, den: 2, bare: 7 }, mastered: [], knightQuests: {} };
  const m = M.mentorFor(FIST, false), ask = () => M.mentorAnswer(m, c, { known: c.mastered, lost: {}, fits: all, el: 'Earth' });
  assert.ok(ask().secret && !ask().ok);
  c.knightQuests[FIST] = M.startKnightQuest(c, FIST);
  assert.deepEqual(M.questTrials(c, FIST).map((t) => t.have), [0, 0]);
  c.deeds.bare = 27;
  assert.ok(!M.trialsDone(c, FIST) && !ask().ok && !ask().secret);
  c.deeds.den = 3;
  assert.ok(M.trialsDone(c, FIST) && ask().ok);
});

test('a summons opens the gates of that knight\'s city only, until the technique is learned', () => {
  const c = { level: 30, deeds: { bare: 20, den: 1 }, mastered: [], knightQuests: { [FIST]: { at: 1, base: {} } } };
  assert.ok(!P.mayEnter({ ...c, deeds: {} }, 'castle', { city: 'central' }).ok);
  assert.equal(P.mayEnter(c, 'castle', { city: 'central' }).how, 'summons');
  assert.ok(!P.mayEnter(c, 'castle', { city: 'emberfall' }).ok);
  assert.ok(!P.mayEnter({ ...c, mastered: [FIST] }, 'castle', { city: 'central' }).ok);
});

test('saved quests keep only real ones and never lose one that was open', () => {
  const was = { [FIST]: { at: 5, base: { bare: 3, den: 1 }, called: true } };
  const out = M.cleanKnightQuests({ nonsense: { at: 1 }, [STEP]: { at: 9, base: { night: 2.7, junk: 4 } } }, was);
  assert.deepEqual(out, { [FIST]: { at: 5, base: { bare: 3, den: 1 }, called: true }, [STEP]: { at: 9, base: { night: 2, chest: 0 } } });
});

test('a summoning knight\'s quest mark is on their own post, the same one the city puts them at', () => {
  const { knightSpot, knightPosts } = require('../public/js/data/citylayout.mjs');
  for (const city of new Set(M.MENTORS.map((m) => m.city))) {
    const duty = M.knightsOnDuty(city), posts = knightPosts(duty.length);
    const seen = new Set();
    duty.forEach((m, i) => {
      assert.deepEqual(knightSpot(m), posts[i], m.id);
      seen.add(`${posts[i].x},${posts[i].z}`);
    });
    assert.equal(seen.size, duty.length, `${city}: every knight has a post of their own`);
  }
});
