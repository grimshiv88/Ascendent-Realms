// Live prayer times for the prayer pause (see public/js/data/prayer.mjs for the rule itself).
// The times come from the Aladhan prayer-time service, with each country's own calculation method.
// Each answer is kept for its day per spot (cut to about 10 km, under a minute's difference), so
// many players in one city cost one call. If the service is slow, down, or gives a time far from the
// sun's own (a broken answer), the server's own calculation of the same method is used instead,
// so the pause always comes on time.
const P = require('../public/js/data/prayer.mjs');
const { cleanCountry } = require('../public/js/data/countries.mjs');

const SERVICE = 'https://api.aladhan.com/v1/timings';
const WAIT_MS = 3000; // how long to wait for the service before using our own times
const REST_MS = 60000; // after a failure, our own times for this long before asking again
const MOST_OFF_MIN = 30; // a live time further than this from the sun's own is not trusted
const KEEP = 20000; // spot-days kept in memory
const ASK_NAMES = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };

const kept = new Map(); // "lat,lon,method,asr,day" -> Promise<{ times, live }>
let restUntil = 0;

async function askService(day, lat, lon, method, asr) {
  // asked at the spot's noon, so the service picks the same calendar day there
  const at = Math.floor((day + (12 - lon / 15) * 3600000) / 1000);
  const url = `${SERVICE}/${at}?latitude=${lat}&longitude=${lon}&method=${P.METHODS[method].aladhan}&school=${asr === 'hanafi' ? 1 : 0}&iso8601=true`;
  const res = await fetch(url, { signal: AbortSignal.timeout(WAIT_MS), headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`prayer times service: ${res.status}`);
  const t = (await res.json())?.data?.timings || {};
  const out = {};
  for (const p of P.PRAYERS) {
    const ms = Date.parse(t[ASK_NAMES[p]]);
    if (!Number.isFinite(ms)) throw new Error(`prayer times service: no ${p}`);
    out[p] = ms;
  }
  return out;
}

function dayTimes(day, lat, lon, method, asr) {
  const key = `${lat},${lon},${method},${asr},${day}`;
  if (kept.has(key)) return kept.get(key);
  const own = P.athanTimes(day, lat, lon, method, asr);
  const job = (async () => {
    if (P.METHODS[method].adjust) return { times: own, live: true, keep: true }; // (matched to the official timetable)
    if (Date.now() < restUntil) return { times: own, live: false, keep: false };
    try {
      const live = await askService(day, lat, lon, method, asr);
      const sane = P.PRAYERS.every((p) => Math.abs(live[p] - own[p]) <= MOST_OFF_MIN * 60000);
      if (!sane) console.warn('prayer times service: answer far from the sun, using our own', key);
      return { times: sane ? live : own, live: sane, keep: true };
    } catch (e) {
      restUntil = Date.now() + REST_MS;
      console.warn(e.message);
      return { times: own, live: false, keep: false };
    }
  })();
  kept.set(key, job);
  // our own times stand in only until the service answers again: not kept
  job.then((r) => { if (!r.keep) kept.delete(key); });
  if (kept.size > KEEP) for (const k of [...kept.keys()].slice(0, KEEP / 10)) kept.delete(k);
  return job;
}

// GET /api/prayer?lat=..&lon=..&country=.. -> { now, method, live, days: [{ day, times }] }
// (`now` is the server's clock, so a game whose device clock is wrong still pauses on time)
async function times(query, account) {
  const spot = P.cleanSpot(query.lat, query.lon);
  if (!spot) return { error: 'Where you are is needed for prayer times.' };
  const lat = Math.round(spot.lat * 10) / 10, lon = Math.round(spot.lon * 10) / 10;
  const { id, asr } = P.methodFor(cleanCountry(query.country) || account?.country);
  const now = Date.now(), today = P.localDay(now, lon);
  const days = await Promise.all([-1, 0, 1].map(async (k) => {
    const day = today + k * 86400000;
    const r = await dayTimes(day, lat, lon, id, asr);
    return { day, times: r.times, live: r.live };
  }));
  return { now, method: id, live: days.every((d) => d.live), days: days.map(({ day, times: t }) => ({ day, times: t })) };
}

module.exports = { times };
