// Your standing in the realm: your social class, and paying the Guild to change class or race.
// Shared by the game and the server.
//
// Social class. Everyone starts in the class of the ring they were born on (the Dump: Lowborn; the
// Common Quarter: Commoner; a noble house: Noble). To rise, own a house on a higher ring of a great
// city and keep it: pay its upkeep at the Real Estate office every week (UPKEEP, a week at a time,
// up to PREPAY_WEEKS ahead; buying a house pays its first week). Once a house has been kept for
// KEEP_TO_RISE_MS without a break, you belong to its ring's class. Let the upkeep lapse and that
// house stops counting (the house stays yours); pay again and the keeping starts over.
// Each class has its perks (PERKS): cheaper shops, more EXP from everything, and for Nobles a
// power of their own (a skill only Nobles can use: SOCIAL_SKILL).
//
// Changing class or race. At the Main Guild Hall a grown character can pay to become another class
// (CLASS_CHANGE coins) or another race of their own side (RACE_CHANGE coins: player races stay
// player races, monster races stay monster races), at most once every CHANGE_EVERY_MS. A King or
// Overlord of a Monster Court can't change race (the court is of their race), and the Dark Side's
// own classes can't be bought. A hidden class can't be bought either, but one who awakened it and
// later left it may pay to return to it.
import { bornTier } from './citypass.mjs';
import { RACES, CLASSES } from './game-data.mjs';
import { moneyWords } from './money.mjs';

export const SOCIAL = ['dump', 'common', 'noble'];
export const SOCIAL_NAME = { dump: 'Lowborn', common: 'Commoner', noble: 'Noble' };
export const WEEK_MS = 7 * 24 * 3600 * 1000;
export const UPKEEP = { dump: 50, common: 300, noble: 2500 }; // Copper a week, by the house's ring
export const PREPAY_WEEKS = 4;
export const KEEP_TO_RISE_MS = WEEK_MS;
// shop: % off what you buy in shops and markets; exp: % more EXP
export const PERKS = { dump: { shop: 0, exp: 0 }, common: { shop: 5, exp: 5 }, noble: { shop: 10, exp: 10 } };
export const SOCIAL_SKILL = { noble: 'noble_grace' };

export const CLASS_CHANGE = 25000;
export const RACE_CHANGE = 100000;
export const CHANGE_EVERY_MS = 7 * 24 * 3600 * 1000;

const rank = (t) => Math.max(0, SOCIAL.indexOf(t));
// the ring a sold house stands on, from its id ('noble12' -> 'noble')
export const houseTier = (houseId) => String(houseId).replace(/\d+$/, '');

// Your social class: { tier, name, why, rising } where rising is the house that will lift you next
// ({ tier, at }, at: when) or null. `homes`: your houses [{ house, paidUntil, keptSince }].
export function socialClass(c, homes = [], now = Date.now()) {
  const born = bornTier(c) || 'common';
  let tier = SOCIAL.includes(born) ? born : 'common', why = 'By birth', rising = null;
  for (const h of homes) {
    const t = houseTier(h.house);
    if (!SOCIAL.includes(t) || !(Number(h.paidUntil) >= now)) continue;
    const at = (Number(h.keptSince) || now) + KEEP_TO_RISE_MS;
    if (at <= now) { if (rank(t) > rank(tier)) { tier = t; why = 'Keeps a house there'; } }
    else if (rank(t) > rank(tier) && (!rising || at < rising.at)) rising = { tier: t, at };
  }
  if (rising && rank(rising.tier) <= rank(tier)) rising = null;
  return { tier, name: SOCIAL_NAME[tier], why, rising, perks: PERKS[tier] };
}
// pay upkeep for `weeks` more weeks on a house: its new { paidUntil, keptSince } (a lapsed house
// starts its keeping over), or null when that is further ahead than PREPAY_WEEKS allows
export function payUpkeep(h, weeks, now = Date.now()) {
  const lapsed = !(Number(h.paidUntil) >= now);
  const from = lapsed ? now : Number(h.paidUntil);
  const until = from + weeks * WEEK_MS;
  if (until > now + PREPAY_WEEKS * WEEK_MS + 60000) return null;
  return { paidUntil: until, keptSince: lapsed ? now : (Number(h.keptSince) || now) };
}

// May `c` change to class `cls` (or race `race`)? '' when they may, else why not
export function changeBlocked(c, { cls = null, race = null, crowned = false } = {}, now = Date.now()) {
  if (c.child || c.cls === 'child') return 'Children can\'t change class or race. Wait for your Ceremony.';
  const wait = (Number(c.changedAt) || 0) + CHANGE_EVERY_MS - now;
  if (wait > 0) return `You changed not long ago. You can change again in ${Math.ceil(wait / 86400000)} day${wait > 86400000 ? 's' : ''}.`;
  if (cls) {
    // (a hidden class only for one who once awakened it: data/hiddenclasses.mjs)
    if (!CLASSES[cls] || (CLASSES[cls].hidden && !(CLASSES[cls].secret && (c.awakened || []).includes(cls)))) return 'There is no such class.';
    if (CLASSES[cls].dark) return 'That class is the Shadow Side\'s own: it can\'t be bought.';
    if (cls === c.cls) return 'You are that class already.';
    if (CLASSES[cls].minLevel && (c.level || 1) < CLASSES[cls].minLevel) return `The Guild takes on ${CLASSES[cls].name}s from level ${CLASSES[cls].minLevel}.`;
    if ((c.coins || 0) < CLASS_CHANGE) return `A change of class costs ${moneyWords(CLASS_CHANGE)}.`;
  }
  if (race) {
    if (!RACES[race]) return 'There is no such race.';
    if (race === c.race) return 'You are that race already.';
    if (RACES[race].side !== RACES[c.race]?.side) return RACES[c.race]?.side === 'monster' ? 'A monster can only become another monster race.' : 'A player race can only become another player race.';
    if (crowned) return 'You sit on a Monster Court of your race: you can\'t leave it for another.';
    if ((c.coins || 0) < RACE_CHANGE) return `A change of race costs ${moneyWords(RACE_CHANGE)}.`;
  }
  return '';
}
