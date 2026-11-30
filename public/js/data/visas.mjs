// Visas: how a traveller gets into a great city on another continent. Shared by the game and the
// server.
//
// The great walled cities belong to one side: the Central City to the Player races, each Monster
// City to the monsters. The guards turn the other side away at the city line, unless they carry
// a visa for that city. A visa is applied for at the Visa Office by the city gate (the clerk reads
// your ID and stamps it at once if you pass), lasts a number of days of the realm, and is written
// on your ID. Apply again before it runs out and the new days are added on.
//
// Who is refused: children (they stay in their own city until their Ceremony), anyone below
// VISA_LEVEL, and anyone the guards walked out for overstaying in the last day of the realm.
// A visa doesn't open the rings inside: the City Pass and day passes work as for everyone.
import { DAY_MS } from './clock.mjs';
import { SILVER } from './money.mjs';

export const VISA_LEVEL = 10;
export const VISAS = {
  visit: { name: 'Visitor visa', days: 1, fee: 50 },
  stay: { name: 'Traveller visa', days: 7, fee: 3 * SILVER },
  long: { name: 'Long stay visa', days: 30, fee: 10 * SILVER },
};
export const PURPOSES = { visit: 'Visit', trade: 'Trade', work: 'Work', hunt: 'Hunting', study: 'Study' };
export const BAN_MS = DAY_MS; // no new visa for this long after being walked out for overstaying
const MAX_KEEP = 8; // visa records kept on a character (one per city: there are only a few)

// the visa a character holds for that city now, or null
export function visaFor(c, city, now = Date.now()) {
  const v = (c?.visas || []).find((x) => x.city === city);
  return v && v.until > now ? v : null;
}
// all the visas still good, for the ID
export const visasHeld = (c, now = Date.now()) => (c?.visas || []).filter((v) => v.until > now);

// May `c` be given a `kind` visa for `city`? { error } or { fee, days }
export function visaCheck(c, city, kind, now = Date.now()) {
  const k = VISAS[kind];
  if (!k || typeof city !== 'string' || !city) return { error: 'Choose a visa.' };
  if (c?.child) return { error: 'The clerk smiles. "Children stay in their own city until their Ceremony."' };
  if ((c?.level || 1) < VISA_LEVEL) return { error: `The clerk shakes their head. "Come back at level ${VISA_LEVEL}. The roads here are no place for beginners."` };
  const old = (c?.visas || []).find((v) => v.city === city);
  if (old?.until > now + VISAS.long.days * DAY_MS) return { error: `"Your visa still has more than ${VISAS.long.days} days left. Come back nearer the end."` };
  if (old?.ban > now) return { error: `"You were walked out for overstaying. No new visa for ${Math.ceil((old.ban - now) / 60000)} more minutes."` };
  if ((c?.coins || 0) < k.fee) return { error: 'Insufficient funds.' };
  return { fee: k.fee, days: k.days };
}

// Stamp the visa on `c` (after visaCheck said yes). Days still left on an old visa are kept.
export function stampVisa(c, city, kind, purpose, now = Date.now()) {
  const k = VISAS[kind];
  const old = visaFor(c, city, now);
  const v = { city, kind, purpose: PURPOSES[purpose] ? purpose : 'visit', until: Math.max(old?.until || 0, now) + k.days * DAY_MS };
  c.visas = [v, ...(c.visas || []).filter((x) => x.city !== city)].slice(0, MAX_KEEP);
  return v;
}

// Walked out of the city for overstaying: no new visa there for a while
export function banVisa(c, city, now = Date.now()) {
  c.visas = [{ city, kind: 'visit', purpose: 'visit', until: 0, ban: now + BAN_MS }, ...(c.visas || []).filter((x) => x.city !== city)].slice(0, MAX_KEEP);
}

// The visas as the server keeps them: well formed, never longer than the longest visa from now
export function cleanVisas(list, now = Date.now()) {
  if (!Array.isArray(list)) return [];
  const most = now + VISAS.long.days * DAY_MS * 2 + 60000; // (a renewal on the last day can nearly double it)
  const out = [];
  for (const v of list.slice(0, MAX_KEEP)) {
    if (!v || typeof v.city !== 'string' || !/^[a-z0-9_-]{1,32}$/.test(v.city) || !VISAS[v.kind]) continue;
    const until = Number(v.until), ban = Number(v.ban || 0);
    if (!Number.isFinite(until) || until < 0 || until > most || !Number.isFinite(ban) || ban < 0 || ban > now + BAN_MS + 60000) continue;
    if (out.some((x) => x.city === v.city)) continue;
    out.push({ city: v.city, kind: v.kind, purpose: PURPOSES[v.purpose] ? v.purpose : 'visit', until, ...(ban > now ? { ban } : {}) });
  }
  return out;
}
