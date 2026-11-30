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
export const TRIAL_SECS = 180;            // the time to beat the Warden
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

// The Trial Warden: a shadow of you, a little above your level, and harder for each Awakening
export function wardenFor(c) {
  const n = awakeningsPassed(c), level = (c.level || 1) + 2 + n * 2;
  return {
    level,
    hp: Math.round(monsterHp(level) * (4 + n)),
    atk: Math.round(monsterAtk(level) * (1.4 + n * 0.1)),
  };
}

// the colour of each element's light (the rings round an awakened body)
export const ELEMENT_GLOW = { Fire: '#ff7a2a', Water: '#3fa9ff', Earth: '#c79a4a', Wind: '#9ff0d0', Lightning: '#f6e85a', Nature: '#6fdc5a', Light: '#fff1a8', Dark: '#a35cff' };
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
