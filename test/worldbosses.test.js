// World bosses: the seal, shared health, phases, the rage and flee timers, and each fighter's
// share of the reward (public/js/data/worldbosses.mjs). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../public/js/data/worldbosses.mjs');

const T0 = 1e12;
const crowd = (n, level = 200) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `P${i + 1}`, level }));
// a fighter hits as hard as they are allowed to, once a second, until the boss falls or `secs` pass
function fight(s, who, secs, from = T0) {
  for (let t = 1; t <= secs && s.state === 'awake'; t++) for (const p of who) W.hit(s, p, 1e9, from + t * 1000);
}

test('the seal holds until 10 fighters strong enough stand by it', () => {
  const s = W.fresh('gorrath', 1, T0);
  assert.equal(W.advance(s, T0, crowd(9)), '');
  assert.equal(W.advance(s, T0, [...crowd(9), { id: 99, name: 'Weak', level: 5 }]), '', 'a fighter below its level does not count');
  assert.equal(W.advance(s, T0, crowd(10)), 'woke');
  assert.equal(s.state, 'awake');
  assert.equal(Object.keys(s.fighters).length, 10);
});

test('its health grows with the fighters, and at most 30 can join', () => {
  const a = W.wake(W.fresh('gorrath', 1, T0), crowd(10), T0);
  const b = W.wake(W.fresh('gorrath', 1, T0), crowd(40), T0);
  assert.equal(b.n, 30);
  assert.equal(b.maxHp, a.maxHp * 3);
  const r = W.hit(b, { id: 500, name: 'Late', level: 200 }, 10, T0 + 5000);
  assert.ok(r.full);
  // one more than it woke for: it grows by one fighter's share
  const before = a.maxHp;
  W.hit(a, { id: 600, name: 'Eleventh', level: 200 }, 0, T0 + 5000);
  assert.equal(a.n, 11);
  assert.equal(a.maxHp, before + before / 10);
  // the realm's keepers can wake it for fewer (testing): its health is for that many
  const solo = W.wake(W.fresh('gorrath', 1, T0), crowd(1), T0, true);
  assert.equal(solo.maxHp * 10, before);
});

test('no one fighter can take more than their share each second, and the weak cannot hurt it', () => {
  const s = W.wake(W.fresh('gorrath', 1, T0), crowd(10), T0);
  const first = W.hit(s, crowd(1)[0], 1e9, T0 + 4000); // (still shielded the first 3 seconds)
  assert.ok(first.took > 0 && first.took < s.maxHp * 0.025, `took ${first.took}`); // (4 seconds saved up)
  assert.equal(W.hit(s, crowd(1)[0], 1e9, T0 + 4000).took, 0, 'nothing saved up');
  assert.ok(W.hit(s, { id: 77, name: 'Tiny', level: 3 }, 100, T0 + 5000).weak);
});

test('phases: it shields itself and changes as it weakens; then it falls with rewards by share', () => {
  const s = W.wake(W.fresh('gorrath', 1, T0), crowd(10), T0);
  const who = crowd(10);
  let phases = [];
  for (let t = 4; t < 3000 && s.state === 'awake'; t++) for (const p of who) { const r = W.hit(s, p, 1e9, T0 + t * 1000); if (r.phase) phases.push(r.phase); }
  assert.deepEqual(phases, [1, 2]);
  assert.equal(s.state, 'slain');
  assert.equal(s.top.length, 5);
  assert.equal(Object.keys(s.results).length, 10, 'everyone who did their part');
  const r = s.results[s.top[0] && Object.keys(s.fighters).find((id) => s.fighters[id].name === s.top[0].name)];
  assert.equal(r.rank, 1);
  assert.equal(r.items[0][0], W.WORLD_BOSSES.gorrath.prize, 'the one who did most gets its prize');
  assert.ok(r.exp > 0 && r.coins > 0);
  // a reward is taken once
  assert.ok(W.claim(s, 1));
  assert.equal(W.claim(s, 1), null);
});

test('one who barely fought gets nothing; one who did less than a full share gets part', () => {
  const s = W.wake(W.fresh('gorrath', 1, T0), crowd(10), T0);
  const who = crowd(10);
  W.hit(s, who[9], 1, T0 + 4000); // (a single scratch)
  for (let t = 5; t < 3000 && s.state === 'awake'; t++) for (const p of who.slice(0, t % 2 ? 9 : 5)) W.hit(s, p, 1e9, T0 + t * 1000);
  assert.equal(s.state, 'slain');
  assert.equal(s.results[10], undefined);
  const full = Object.values(s.results).find((r) => r.rank === 1), part = Object.values(s.results).find((r) => r.rank === 9);
  assert.ok(part.exp < full.exp);
});

test('rage, then it breaks free in time; it rises again later, and an untaken reward waits', () => {
  const s = W.wake(W.fresh('gorrath', 1, T0), crowd(10), T0);
  assert.ok(!W.enraged(s, T0 + W.RAGE_MS - 1));
  assert.ok(W.enraged(s, T0 + W.RAGE_MS));
  assert.equal(W.advance(s, T0 + W.FLEE_MS), 'fled');
  assert.equal(W.hit(s, crowd(1)[0], 10, T0 + W.FLEE_MS + 1).error, 'The fight is over.');
  assert.equal(W.advance(s, T0 + W.FLEE_MS + W.FLED_BACK_MS), 'risen');
  assert.equal(s.state, 'sleeping');
  assert.equal(s.gen, 2);
  // slain, not taken, risen again: still owed
  W.wake(s, crowd(10), T0 + 1e8);
  fight(s, crowd(10), 4000, T0 + 1e8);
  assert.equal(s.state, 'slain');
  W.advance(s, s.backAt);
  assert.equal(s.gen, 3);
  assert.ok(W.view(s, s.backAt, 2).reward);
  assert.ok(W.claim(s, 2));
  assert.ok(!W.view(s, s.backAt, 2).reward);
});

test('every lair is on dry land, apart from the others', () => {
  const L = W.allBossLairs();
  assert.equal(L.length, Object.keys(W.WORLD_BOSSES).length);
  for (const a of L) for (const b of L) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 20000);
});
