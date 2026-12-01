// Anti-cheat for saves. The game still works out fights, EXP and loot in the player's browser
// (until the real-time server runs them), so every save is held against what is possible since the
// last one the server kept:
//
//   * Stat Points can't come from nowhere: main stats + unspent points + trained points may rise only
//     by what the levels gained give (3 a level, 10 at a key level, +1 class stat, +2 to every stat at
//     each 25th level that isn't a key level). The same for Unique Points (1 a level, 5 at a key level).
//   * A level never goes down in a save.
//   * EXP comes in at most as fast as a very strong player could earn it: an allowance that fills
//     with time (and while away), sized so that quests, a world boss and hours of hard fighting all fit.
//   * Guild Trials (proofs of growth) come one quest at a time.
//
// A save that breaks one of these keeps everything else, but the character's growth (level, EXP,
// points, stats, coins) stays as the server had it; the player's game is told to load the server's
// copy, and the Admin Board's log gets a line from "Anti-cheat". Coins and items are only watched
// for now (a line in the log when far more came in than play could give), so no honest player loses
// anything while the numbers are tuned.
const { expToNext, killExp, KEY_LEVELS } = require('../public/js/data/game-data.mjs');
const { UPGRADE_EVERY, UPGRADE_STATS } = require('../public/js/data/skills.mjs');
const { ITEMS } = require('../public/js/data/items.mjs');

const S = 1000;
const MAX_LEVELS_PER_SAVE = 2000; // (more than this in one save is never real; also bounds the sums below)

const sum = (o) => Object.values(o || {}).reduce((a, v) => a + (Number(v) || 0), 0);
// every Stat Point the character has, placed or not
const pointTotal = (c) => sum(c.stats) + (Number(c.unspentPoints) || 0) + sum(c.trained);

// What levelling from `from` to `to` gives (see gainExp in public/js/progress.js)
function levelGifts(from, to, nStats) {
  let points = 0, unique = 0, purse = 0;
  for (let l = from + 1; l <= to; l++) {
    const key = KEY_LEVELS.includes(l);
    points += (key ? 10 : 3) + 1 + (!key && l % UPGRADE_EVERY === 0 ? UPGRADE_STATS * nStats : 0);
    unique += key ? 5 : 1;
    purse += (key ? 5 : 1) * (10 + l * 5);
  }
  return { points, unique, purse };
}

// EXP earned between two (level, exp) points (levels from..to-1 in full, less what was had, plus the new)
function expBetween(race, from, fromExp, to, toExp) {
  let n = toExp - fromExp;
  for (let l = from; l < to; l++) n += expToNext(l, race);
  return n;
}

// The EXP allowance: fills at a rate a second up to a cap, both from the character's level.
// One "hard kill" = a monster well above you (15% higher, +10 levels) at its strongest. A very strong
// player is allowed one of those every second without stopping and 15 minutes of that saved up, plus
// four levels of quest rewards and a world boss's top share at once.
const hardKill = (level) => killExp(Math.round(level * 1.15) + 10, 5);
const expRate = (level) => hardKill(level);
const expCap = (level, race) => 900 * hardKill(level) + 4 * expToNext(level, race) + 60 * killExp(Math.round(level * 1.3) + 40, 5);

// Coins and items (watched only): the bag's worth at full shop price
const bagWorth = (inv) => (Array.isArray(inv) ? inv : []).reduce((a, s) => a + (ITEMS[s?.id]?.price || 0) * (1 + 0.5 * (s.plus || 0)) * (s.n || 1), 0);
const coinRate = (level) => 40 * (10 + level * 5);
const coinCap = (level) => 3000 * (10 + level * 5) + 250000;

// Check a save. `old` is the character as the server has it, `next` the fields the save would write
// ({ level, exp, coins, unspentPoints, uniquePoints, stats, trained, growth, inventory }).
// Returns { hold: [reasons] (growth kept as it was), watch: [notes] (only logged), ac } where `ac` is
// the allowance to keep on the character.
function check(old, next, now = Date.now()) {
  const hold = [], watch = [];
  const race = old.race;
  const oldLevel = old.level || 1, newLevel = next.level;
  const nStats = Object.keys(old.stats || {}).length;
  // (a character from before anti-cheat starts with a full allowance)
  const ac = old.ac && Number.isFinite(old.ac.at) && Number.isFinite(old.ac.exp) && Number.isFinite(old.ac.coins)
    ? { ...old.ac } : { at: now, exp: expCap(oldLevel, race), coins: coinCap(oldLevel) };
  const dt = Math.max(0, now - ac.at) / S;
  ac.at = now;
  ac.exp = Math.min(expCap(oldLevel, race), ac.exp + dt * expRate(oldLevel));
  ac.coins = Math.min(coinCap(oldLevel), ac.coins + dt * coinRate(oldLevel));

  if (newLevel < oldLevel) hold.push(`level went down (${oldLevel} to ${newLevel})`);
  else if (newLevel - oldLevel > MAX_LEVELS_PER_SAVE) hold.push(`${newLevel - oldLevel} levels in one save`);
  else {
    const gifts = levelGifts(oldLevel, newLevel, nStats);
    const pts = pointTotal(next) - pointTotal(old);
    if (pts > gifts.points) hold.push(`${pts} Stat Points came in, levels give ${gifts.points}`);
    const uniq = (next.uniquePoints || 0) - (old.uniquePoints || 0);
    if (uniq > gifts.unique) hold.push(`${uniq} Unique Points came in, levels give ${gifts.unique}`);
    const earned = expBetween(race, oldLevel, old.exp || 0, newLevel, next.exp);
    if (earned > ac.exp) hold.push(`${Math.round(earned)} EXP in ${Math.round(dt)} s (allowed ${Math.round(ac.exp)}) at level ${oldLevel}`);
    const trials = (next.growth?.trials || 0) - (old.growth?.trials || 0);
    if (trials > 1 + Math.floor(dt / 60)) hold.push(`${trials} Guild Trials in ${Math.round(dt)} s`);
    if (!hold.length) {
      ac.exp -= Math.max(0, earned);
      // coins and the bag: more worth than play could bring is written down, nothing is taken
      const gained = (next.coins - (old.coins || 0)) - gifts.purse + (bagWorth(next.inventory) - bagWorth(old.inventory));
      if (gained > ac.coins) watch.push(`${Math.round(gained)} coins' worth (coins + bag) in ${Math.round(dt)} s (expected at most ${Math.round(ac.coins)}) at level ${oldLevel}`);
      ac.coins = Math.max(0, ac.coins - Math.max(0, gained));
    }
  }
  return { hold, watch, ac };
}

module.exports = { check, levelGifts, expBetween, expCap, expRate, coinCap, pointTotal };
