// Awakening Trials, shared by the game and the server.
//
// Between the evolutions (20, 50, 100, 200, 500) there are five Awakenings, at levels 30, 75, 150,
// 300 and 750. When you reach one, your Unique Skill stirs and you may take its trial: a shadow of
// yourself, the Trial Warden, steps out and fights you where you stand. Beat it within the time and
// your Unique Skill awakens: it hits harder, rests less, and your body shows it (rings of light in
// your Unique Skill's element turn round you, brighter with every Awakening).
//
// A trial never costs a life: the Warden's blows only count against your trial health (as much as
// your full HP), and if that runs out, the time runs out, or you run from the fight, the trial is
// lost and you may try again after a short rest. Awakenings are kept when you start a life again,
// but only work once you are back at their level.
import { monsterHp, monsterAtk } from './game-data.mjs';
export const AWAKEN_LEVELS = [30, 75, 150, 300, 750];
export const AWAKENINGS = AWAKEN_LEVELS.length;
export const AWAKEN_NAMES = ['', 'First Awakening', 'Second Awakening', 'Third Awakening', 'Fourth Awakening', 'Final Awakening'];
export const TRIAL_SECS = 240;            // the time to beat the Warden
export const TRIAL_RETRY_MS = 10 * 60 * 1000; // the rest after a lost trial
export const TRIAL_FLEE = 45;             // run further than this from the Warden and the trial is lost
// each Awakening: this much more power, and this much less rest, for the Unique Skill
export const AWAKEN_POWER = 0.12;
export const AWAKEN_REST = 0.08;

// how many Awakenings your level has reached, how many you have passed (and that count, at your
// level), and the level of the next one
export const awakeningsDue = (level = 1) => AWAKEN_LEVELS.filter((l) => level >= l).length;
export const awakeningsPassed = (c) => Math.max(0, Math.min(AWAKENINGS, Math.floor(Number(c?.awaken?.n) || 0)));
export const awakened = (c) => Math.min(awakeningsPassed(c), awakeningsDue(c?.level || 1));
export const nextAwakenLevel = (c) => AWAKEN_LEVELS[awakeningsPassed(c)] ?? null;
// the Unique Skill's power and rest after its Awakenings
export const awakenPower = (n) => 1 + AWAKEN_POWER * n;
export const awakenRest = (n) => 1 - AWAKEN_REST * n;

// whether a trial may be taken now: 'ok', or why not
export function trialState(c, now = Date.now()) {
  if (!c?.uniqueSkill || c.uniqueSkill.kind === 'appraise') return 'none'; // (Appraisal is not a power that grows)
  if (c.child) return 'child';
  const n = awakeningsPassed(c);
  if (n >= AWAKENINGS) return 'done';
  if ((c.level || 1) < AWAKEN_LEVELS[n]) return 'level';
  if ((c.awaken?.failAt || 0) + TRIAL_RETRY_MS > now) return 'rest';
  return 'ok';
}

// The Trial Warden: a shadow of you, as tough as you and as strong as you, and above you.
// Its level: the First Awakening's Warden is your own level; every later one is a fixed level well
// above the trial's own (and never less than a few levels above you, so waiting doesn't make it easy).
// The level gap (world/creatures.js gapShrink, gapBoost) then makes your blows land softer on it
// and its blows land harder on you.
// Its health: as many of your own blows as it takes (counted from your best of ATK and MATK, after
// its armour), more for every Awakening, and never less than a monster boss of its level.
// Its strength: enough to bring you down in a set number of blows through your own defence (before
// the level gap), fewer for every Awakening, and never less than a strong monster of its level.
// `s`: your stats now (hp, atk, matk, def), so your gear and training count.
export const WARDEN_LEVELS = [0, 85, 170, 340, 850]; // (0: your own level)
const WARDEN_HITS = [16, 18, 20, 22, 24];   // your blows it can take (before the level gap)
const WARDEN_DOWN = [12, 13, 14, 15, 16];   // its blows that bring you down (before the level gap)
export function wardenFor(c, s = {}) {
  const n = awakeningsPassed(c), you = c.level || 1;
  const level = n ? Math.max(WARDEN_LEVELS[n], you + 5) : Math.max(you, AWAKEN_LEVELS[0]);
  const def = 1 + level; // (as any monster: world/creatures.js)
  const blow = Math.max(1, Math.max(s.atk || 0, s.matk || 0) - def * 0.5);
  const k = 50 + 5 * level; // (your defence takes off def / (k + def) of a blow: world/creatures.js monsterHit)
  const take = (s.hp || 1) * (k + Math.max(0, s.def || 0)) / k;
  return {
    level,
    hp: Math.round(Math.max(monsterHp(level) * 3, blow * WARDEN_HITS[n])),
    atk: Math.round(Math.max(monsterAtk(level) * 1.2, take / WARDEN_DOWN[n])),
  };
}

// the colour of each element's light (the rings round an awakened body)
export const ELEMENT_GLOW = { Fire: '#ff7a2a', Water: '#3fa9ff', Earth: '#c79a4a', Wind: '#9ff0d0', Lightning: '#f6e85a', Nature: '#6fdc5a', Light: '#fff1a8', Shadow: '#a35cff' };
// what an awakened body shows (added to its look): how many Awakenings, and their colour
export const awakenLook = (c) => {
  const n = awakened(c);
  return n ? { awaken: n, awakenTint: ELEMENT_GLOW[c.uniqueSkill?.element] || '#fff1a8' } : {};
};

// what the server keeps: { n, failAt }. `n` may never pass the Awakenings your level reached (or
// the ones you already had), and rises at most one at a time
export function cleanAwaken(sent, had, level) {
  const prev = awakeningsPassed({ awaken: had });
  const want = Math.floor(Number(sent?.n));
  const n = Number.isFinite(want) && want >= 0 ? Math.min(want, prev + 1, Math.max(prev, awakeningsDue(level)), AWAKENINGS) : prev;
  const failAt = Number.isFinite(sent?.failAt) && sent.failAt > 0 && sent.failAt < 1e15 ? Math.round(sent.failAt) : 0;
  return { n, failAt };
}
