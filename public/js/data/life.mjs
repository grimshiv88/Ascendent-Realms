// A life in the realm: how old you are, how long your race lives, and what happens when you die.
//   - Below WAIT_FROM_LEVEL (25) a death costs no wait: you rise at the shrine at once.
//   - From level 25 a death is not the end: you wait out DEATH_WAIT_MS (10 minutes, real time) away from the game,
//     then wake at the nearest shrine. The server keeps the time (c.downUntil), so leaving and
//     coming back does not cut the wait short.
//   - No death is ever final, not even old age: dying of old age means the same wait, and the
//     shrine renews you at the age of RENEW_AGE (25).
//   - From level 250 a character is hard to keep down: dying to monsters, a fall, or old age costs
//     no wait at all and they rise again at once. Being killed by another player still means the
//     full wait.
//   - The game's owner can switch the wait off for everyone (admin World tab, kept on the server as
//     world_state 'death_wait') or for one player (c.deathWaitOff, from their admin card).
//   - After the Ceremony one year passes every 4 hours of play. Each race has its own lifespan.
import { ageOf, CEREMONY_AGE, seeded, LIFESPAN, ADULT_YEAR_MS } from './birth.mjs';
export { LIFESPAN, ADULT_YEAR_MS };

export const DEATH_WAIT_MS = 10 * 60 * 1000; // (Mohammed, 2026-11-30: was 30 minutes)
export const WAIT_FROM_LEVEL = 25; // the death wait starts to apply at this level
export const UNDYING_LEVEL = 250;
export const MARRY_AGE = 25;
export const RENEW_AGE = 25; // the age the shrine renews you at after dying of old age
const FIRST_AGE = 18; // characters made before ages were kept start at this age
export const lifespanOf = (c) => Math.round((LIFESPAN[c.race] || 90) * (0.9 + seeded(`life:${c.name}:${c.race}`)() * 0.2));

// How old a character is, in years
export function ageYears(c) {
  const child = ageOf(c);
  if (child != null) return child;
  const base = c.grownPlay != null ? CEREMONY_AGE : FIRST_AGE;
  return base + Math.max(0, (c.playMs || 0) - (c.grownPlay || 0)) / ADULT_YEAR_MS + (c.ageShift || 0);
}
// Play time left before turning `age` (0 if already that old)
export const msUntilAge = (c, age) => Math.max(0, (age - ageYears(c)) * ADULT_YEAR_MS);
export const canMarry = (c) => ageOf(c) == null && ageYears(c) >= MARRY_AGE;
export const diedOfAge = (c) => ageOf(c) == null && ageYears(c) >= lifespanOf(c);

// What a death means. `cause` is 'monster', 'fall', 'drown', 'fire', 'age' or 'player'.
// Returns { waitMs, renewed }: wake at a shrine after waitMs, renewed young if it was old age.
// `offForAll`: the wait is switched off for everyone. The server always passes it; the game uses what
// came with the character when it loaded (setDeathWaitForAll).
let waitOffForAll = false;
export const setDeathWaitForAll = (off) => { waitOffForAll = !!off; };
export const deathWaitOff = (c, offForAll = waitOffForAll) => !!(offForAll || c?.deathWaitOff);
export function deathOutcome(c, cause, offForAll = waitOffForAll) {
  const level = c.level || 1;
  const free = deathWaitOff(c, offForAll) || level < WAIT_FROM_LEVEL || (level >= UNDYING_LEVEL && cause !== 'player');
  return { waitMs: free ? 0 : DEATH_WAIT_MS, renewed: cause === 'age' };
}
// Apply a death: renewed young again if it was old age (the wait is kept by the server)
export function applyRise(c, out) {
  if (out.renewed) c.ageShift = (c.ageShift || 0) - (ageYears(c) - RENEW_AGE);
}
// How long until a character who died may play again (0 when they may)
export const downFor = (c, now = Date.now()) => Math.max(0, (Number(c?.downUntil) || 0) - now);
