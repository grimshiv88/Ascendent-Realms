// The prayer pause starts 10 minutes AFTER the Athan, never before it (public/js/data/prayer.mjs). Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../public/js/data/prayer.mjs');

const MIN = 60000;
const dubai = { lat: 25.2, lon: 55.27 };
const now = Date.UTC(2026, 10, 30, 8, 9); // 12:09 in Dubai, just before Dhuhr (12:10)
const list = P.pauses(P.calculatedDays(now, dubai.lat, dubai.lon, 'ae'));

test('pauses run 10 minutes either side of the Iqama: 10 after the Athan, but 5 before it for Maghrib', () => {
  assert.ok(list.length >= 15);
  for (const p of list) {
    const maghrib = p.prayer === 'maghrib';
    assert.equal(p.iqama - p.athan, (maghrib ? 5 : 20) * MIN, p.prayer);
    assert.equal(p.start - p.athan, (maghrib ? -5 : 10) * MIN, p.prayer);
    assert.equal(p.end - p.start, 20 * MIN, p.prayer);
  }
  const m = list.find((p) => p.prayer === 'maghrib' && p.athan > now);
  const clock = (ms) => new Date(ms + 4 * 3600000).toISOString().slice(11, 16);
  assert.deepEqual([clock(m.start), clock(m.athan), clock(m.iqama), clock(m.end)], ['17:27', '17:32', '17:37', '17:47']);
});

test('in Dubai, 2 minutes before the Dhuhr Athan the game is not paused or about to pause', () => {
  const dhuhr = list.find((p) => p.prayer === 'dhuhr' && p.athan > now);
  const dubaiClock = new Date(dhuhr.athan + 4 * 3600000).toISOString().slice(11, 16);
  assert.equal(dubaiClock, '12:10'); // the UAE official timetable for 30 November
  assert.equal(P.pauseAt(list, now), null);
  const next = P.nextPause(list, now);
  assert.equal(next.start, dhuhr.athan + 10 * MIN);
  assert.ok(next.start - now > P.WARN_MIN * MIN); // so no "pauses in 2 minutes" warning yet
  assert.equal(P.pauseAt(list, dhuhr.athan + 9 * MIN), null);
  assert.equal(P.pauseAt(list, dhuhr.athan + 10 * MIN)?.prayer, 'dhuhr');
});

test('Dubai times match the official UAE timetable for 30 November 2026', () => {
  const t = P.athanTimes(Date.UTC(2026, 10, 30), dubai.lat, dubai.lon, 'dubai', 'shafi');
  const at = (k) => new Date(t[k] + 4 * 3600000).toISOString().slice(11, 16);
  assert.deepEqual(['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map(at), ['05:24', '06:42', '12:10', '15:09', '17:32', '18:50']);
});
