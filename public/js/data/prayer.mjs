// Prayer times and the prayer pause (Mohammed's rule, for every player, with no way to switch it off):
// from 10 minutes before each Iqama to 10 minutes after it, the game stops and shows a prayer notice.
// The server asks a live prayer-time service (see server/prayer.js) and this file works the same
// times out itself when that service can't be reached, and for the preview page, which has no server.
// Shared by the game and the server. All times are UTC milliseconds, so no time zone is needed: the
// sun's place over the player's spot (latitude and longitude) is enough.

export const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
export const PRAYER_NAMES = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };
export const PRAYER_ARABIC = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };

// Minutes from the Athan to the Iqama. Mohammed (2026-11-30): 20 minutes, but 5 for Maghrib.
export const IQAMA_AFTER = { fajr: 20, dhuhr: 20, asr: 20, maghrib: 5, isha: 20 };
// The pause runs from 10 minutes before the Iqama to 10 minutes after it (20 minutes): so 10 minutes after
// the Athan for most prayers, and 5 minutes BEFORE the Athan for Maghrib (Mohammed, 2026-11-30).
export const PAUSE_BEFORE_IQAMA_MIN = 10;
export const PAUSE_AFTER_IQAMA_MIN = 10;
export const WARN_MIN = 2; // a heads-up on screen this long before a pause

const MIN = 60000, HOUR = 3600000, DAY = 86400000;

// How each country's own authority works the times out: the angle of the sun below the horizon for
// Fajr and Isha (or Isha a fixed time after Maghrib), and the Aladhan service's number for the method.
// Asr: 'hanafi' (shadow twice the height) where that school is followed, otherwise the shadow equals it.
export const METHODS = {
  mwl: { aladhan: 3, fajr: 18, isha: 17 }, // Muslim World League (the default)
  isna: { aladhan: 2, fajr: 15, isha: 15 }, // North America
  egypt: { aladhan: 5, fajr: 19.5, isha: 17.5 },
  makkah: { aladhan: 4, fajr: 18.5, ishaMin: 90 }, // Umm al-Qura, Saudi Arabia
  karachi: { aladhan: 1, fajr: 18, isha: 18 },
  tehran: { aladhan: 7, fajr: 17.7, isha: 14, maghrib: 4.5 },
  gulf: { aladhan: 8, fajr: 19.5, ishaMin: 90 },
  kuwait: { aladhan: 9, fajr: 18, isha: 17.5 },
  qatar: { aladhan: 10, fajr: 18, ishaMin: 90 },
  singapore: { aladhan: 11, fajr: 20, isha: 18 },
  france: { aladhan: 12, fajr: 12, isha: 12 },
  turkey: { aladhan: 13, fajr: 18, isha: 17 },
  russia: { aladhan: 14, fajr: 16, isha: 15 },
  // UAE: the official timetable (Awqaf / Dubai IACAD) moves the sun's times by a few minutes of care.
  // Matched to it for Dubai, 30 Nov 2026: Fajr 5:24, Shurooq 6:42, Dhuhr 12:10, Asr 3:09, Maghrib 5:32,
  // Isha 6:50. These times are used as they are (server/prayer.js doesn't ask the Aladhan service for them).
  dubai: { aladhan: 16, fajr: 18.2, isha: 18.2, adjust: { fajr: -1, sunrise: -4, dhuhr: 2, asr: 1, maghrib: 4 } },
  jakim: { aladhan: 17, fajr: 20, isha: 18 }, // Malaysia
  tunisia: { aladhan: 18, fajr: 18, isha: 18 },
  algeria: { aladhan: 19, fajr: 18, isha: 17 },
  kemenag: { aladhan: 20, fajr: 20, isha: 18 }, // Indonesia
  morocco: { aladhan: 21, fajr: 19, isha: 17 },
  jordan: { aladhan: 23, fajr: 18, isha: 18 },
};
const COUNTRY_METHOD = {
  ae: 'dubai', sa: 'makkah', ye: 'makkah', kw: 'kuwait', qa: 'qatar', bh: 'gulf', om: 'gulf',
  eg: 'egypt', sd: 'egypt', ly: 'egypt', lb: 'egypt', sy: 'egypt', iq: 'egypt', ps: 'egypt',
  jo: 'jordan', tr: 'turkey', ir: 'tehran', pk: 'karachi', in: 'karachi', bd: 'karachi', af: 'karachi',
  us: 'isna', ca: 'isna', fr: 'france', ru: 'russia', my: 'jakim', sg: 'singapore', bn: 'singapore',
  id: 'kemenag', tn: 'tunisia', dz: 'algeria', ma: 'morocco',
};
const HANAFI = new Set(['pk', 'in', 'bd', 'af']);
export function methodFor(country) {
  const code = String(country || '').toLowerCase();
  return { id: COUNTRY_METHOD[code] || 'mwl', asr: HANAFI.has(code) ? 'hanafi' : 'shafi' };
}

// ---------- the sun (after the PrayTimes.org method, which the Aladhan service also follows) ----------
const rad = (d) => (d * Math.PI) / 180, deg = (r) => (r * 180) / Math.PI;
const fix = (a, b) => { a -= b * Math.floor(a / b); return a < 0 ? a + b : a; };
const sin = (d) => Math.sin(rad(d)), cos = (d) => Math.cos(rad(d)), tan = (d) => Math.tan(rad(d));
const asin = (x) => deg(Math.asin(x)), acos = (x) => deg(Math.acos(x)), atan2 = (y, x) => deg(Math.atan2(y, x));
const acot = (x) => deg(Math.atan(1 / x));

function sunAt(jd) {
  const D = jd - 2451545.0;
  const g = fix(357.529 + 0.98560028 * D, 360);
  const q = fix(280.459 + 0.98564736 * D, 360);
  const L = fix(q + 1.915 * sin(g) + 0.02 * sin(2 * g), 360);
  const e = 23.439 - 0.00000036 * D;
  const ra = atan2(cos(e) * sin(L), cos(L)) / 15;
  return { decl: asin(sin(e) * sin(L)), eqt: q / 15 - fix(ra, 24) };
}

// The five Athan times (and sunrise) for one local day at a spot, as UTC milliseconds.
// `day` is that day's midnight in UTC terms (Date.UTC(y, m, d)), the spot's own calendar day.
// In the far north and south, where in winter the sun may not rise at all, the times of the nearest
// latitude where it does are used (the "nearest land" rule scholars give for such places).
export function athanTimes(day, lat, lon, methodId = 'mwl', asr = 'shafi') {
  for (const a of [lat, 65, 60, 55]) {
    const use = Math.sign(lat) * Math.min(Math.abs(lat), a);
    const t = sunTimes(day, use, lon, methodId, asr);
    if (Object.values(t).every(Number.isFinite)) return t;
  }
  return sunTimes(day, Math.sign(lat) * 50, lon, methodId, asr);
}
function sunTimes(day, lat, lon, methodId, asr) {
  const m = METHODS[methodId] || METHODS.mwl;
  const d = new Date(day);
  const y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1, dd = d.getUTCDate();
  // Julian day at the spot's midnight
  const A = Math.floor((14 - mo) / 12), Y = y + 4800 - A, M = mo + 12 * A - 3;
  const jd = dd + Math.floor((153 * M + 2) / 5) + 365 * Y + Math.floor(Y / 4) - Math.floor(Y / 100) + Math.floor(Y / 400) - 32045 - 0.5 - lon / 360;
  const noon = (h) => fix(12 - sunAt(jd + h / 24).eqt, 24);
  const angleTime = (angle, h, before) => {
    const { decl } = sunAt(jd + h / 24);
    const T = acos((-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat))) / 15;
    return noon(h) + (before ? -T : T);
  };
  const shadow = asr === 'hanafi' ? 2 : 1;
  const asrTime = (h) => {
    const { decl } = sunAt(jd + h / 24);
    return angleTime(-acot(shadow + tan(Math.abs(lat - decl))), h, false);
  };
  // first guesses, then one pass with the sun where it really is at each time
  const t = {
    fajr: angleTime(m.fajr, 5, true), sunrise: angleTime(0.833, 6, true), dhuhr: noon(12), asr: asrTime(13),
    sunset: angleTime(0.833, 18, false), maghrib: angleTime(m.maghrib ?? 0.833, 18, false), isha: m.ishaMin ? 0 : angleTime(m.isha, 18, false),
  };
  if (m.ishaMin) t.isha = t.maghrib + m.ishaMin / 60;
  // far north or south, where the sun may not sink low enough: a share of the night, by the angle
  const night = fix(t.sunrise - t.sunset, 24);
  const late = (base, time, angle, before) => {
    const most = (angle / 60) * night;
    const gap = before ? fix(base - time, 24) : fix(time - base, 24);
    return Number.isNaN(time) || gap > most ? base + (before ? -most : most) : time;
  };
  t.fajr = late(t.sunrise, t.fajr, m.fajr, true);
  if (m.maghrib) t.maghrib = late(t.sunset, t.maghrib, m.maghrib, false);
  if (!m.ishaMin) t.isha = late(t.sunset, t.isha, m.isha, false);
  const out = {};
  // hours of the spot's own sun time -> UTC, rounded to the minute like prayer timetables are
  for (const [k, h] of Object.entries(t)) out[k] = Math.round((day + (h - lon / 15) * HOUR) / MIN) * MIN + (m.adjust?.[k] || 0) * MIN;
  return out;
}

// The calendar day (midnight, in UTC terms) that `now` falls on at a spot, by the sun there.
// (Close to the spot's official date: only matters within an hour or so of midnight.)
export function localDay(now, lon) {
  return Math.floor((now + (lon / 15) * HOUR) / DAY) * DAY;
}

// Yesterday's, today's and tomorrow's Athan times at a spot, worked out here
export function calculatedDays(now, lat, lon, country) {
  const { id, asr } = methodFor(country);
  const today = localDay(now, lon);
  return [-1, 0, 1].map((k) => ({ day: today + k * DAY, times: athanTimes(today + k * DAY, lat, lon, id, asr) }));
}

// Every pause in those days: { prayer, athan, iqama, start, end }, in time order
export function pauses(days) {
  const out = [];
  for (const { times } of days || []) {
    for (const p of PRAYERS) {
      const athan = Number(times?.[p]);
      if (!Number.isFinite(athan)) continue;
      const iqama = athan + IQAMA_AFTER[p] * MIN;
      out.push({ prayer: p, athan, iqama, start: iqama - PAUSE_BEFORE_IQAMA_MIN * MIN, end: iqama + PAUSE_AFTER_IQAMA_MIN * MIN });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

// The pause going on at `now` (or null), and the next one to come
export const pauseAt = (list, now) => list.find((p) => now >= p.start && now < p.end) || null;
export const nextPause = (list, now) => list.find((p) => p.start > now) || null;

// A spot the game can use: numbers in range, cut to about 1 km (enough for prayer times, and no
// more of where someone lives than that is ever sent or kept)
export function cleanSpot(lat, lon) {
  const a = Number(lat), o = Number(lon);
  if (!Number.isFinite(a) || !Number.isFinite(o) || Math.abs(a) > 90 || Math.abs(o) > 180) return null;
  return { lat: Math.round(a * 100) / 100, lon: Math.round(o * 100) / 100 };
}
