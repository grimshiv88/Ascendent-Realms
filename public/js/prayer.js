// The prayer pause (Mohammed's rule, for every player, and not a setting): from 10 minutes before each
// Iqama to 10 minutes after it, the game stops behind a prayer notice and then carries on where it was.
// Times come from the server's live source (server/prayer.js) for where the player is: the device's
// location if they allow it (it follows them when they travel), or the city they picked.
import {
  calculatedDays, pauses, pauseAt, nextPause, cleanSpot, PRAYER_NAMES, PRAYER_ARABIC, WARN_MIN, PAUSE_BEFORE_IQAMA_MIN, PAUSE_AFTER_IQAMA_MIN,
} from './data/prayer.mjs';
import { PRAYER_CITIES, nearestCity } from './data/prayercities.mjs';
import { countryName } from './data/countries.mjs';

const KEY = 'ar.prayer.spot';
const REFRESH_MS = 6 * 3600000; // times asked again this often (and whenever the spot changes)
const MOVED_KM = 15; // a shared location this far from the last one counts as a new spot
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function savedSpot() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    const at = s && cleanSpot(s.lat, s.lon);
    return at ? { ...s, ...at } : null;
  } catch { return null; }
}
function keepSpot(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage blocked: asked again next time */ }
}
const km = (a, b) => {
  const dLat = (b.lat - a.lat) * 111, dLon = (b.lon - a.lon) * 111 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dLat, dLon);
};

// The device's location, if the player allows it (null if not, or not answered in time)
function deviceSpot() {
  return new Promise((done) => {
    if (!navigator.geolocation) { done(null); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => done(cleanSpot(p.coords.latitude, p.coords.longitude)),
      () => done(null),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 30 * 60000 },
    );
  });
}
async function deviceAllowed() {
  try { return (await navigator.permissions?.query({ name: 'geolocation' }))?.state === 'granted'; } catch { return false; }
}

// A first guess for the city picker: the browser's time zone names a city ("Asia/Dubai"), else the
// capital-like first city of the player's country
function guessCity(country) {
  let zone = '';
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* none */ }
  const place = zone.split('/').pop().replace(/_/g, ' ').toLowerCase();
  const i = PRAYER_CITIES.findIndex((c) => c[1].toLowerCase() === place);
  if (i >= 0) return i;
  return Math.max(0, PRAYER_CITIES.findIndex((c) => c[0] === country));
}

function cityOptions(selected) {
  const groups = new Map();
  PRAYER_CITIES.forEach((c, i) => {
    const name = countryName(c[0]) || c[0];
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(`<option value="${i}"${i === selected ? ' selected' : ''}>${esc(c[1])}</option>`);
  });
  return [...groups].sort((a, b) => a[0].localeCompare(b[0])).map(([name, opts]) => `<optgroup label="${esc(name)}">${opts.join('')}</optgroup>`).join('');
}

// host: the game's root element. api: the game's api module. country(): the player's country code.
// onPause(on): the game stops (true) or carries on (false). say(text): a short message on screen.
export function createPrayer(host, { api, country, onPause, say }) {
  host.insertAdjacentHTML('beforeend', `
    <div id="prayer-pause" class="prayer-pause" role="alertdialog" aria-modal="true" aria-labelledby="prayer-title" hidden>
      <div class="prayer-box">
        <div class="prayer-arch" aria-hidden="true">🕌</div>
        <p class="prayer-ar" lang="ar" dir="rtl" data-ar></p>
        <h2 id="prayer-title" data-title></h2>
        <p data-when></p>
        <p class="prayer-left" data-left aria-live="off"></p>
        <p class="prayer-note">The game is paused for everyone at prayer time. It will carry on by itself, right where you left it.</p>
      </div>
    </div>
    <div id="prayer-setup" class="prayer-pause prayer-setup" role="dialog" aria-modal="true" aria-labelledby="prayer-setup-title" hidden>
      <form class="prayer-box">
        <div class="prayer-arch" aria-hidden="true">🕌</div>
        <h2 id="prayer-setup-title">Prayer times</h2>
        <p>The game pauses for every prayer, from ${PAUSE_BEFORE_IQAMA_MIN} minutes before the Iqama until ${PAUSE_AFTER_IQAMA_MIN} minutes after it (the Iqama is 20 minutes after the Athan, 5 for Maghrib), then carries on where you left it. Where are you, so the times are right?</p>
        <button type="button" class="gold-button" data-use-device>📍 Use where I am</button>
        <p class="prayer-small">Best if you travel: the times follow you. Only your rough area (about 1 km) is used.</p>
        <label class="prayer-city">Or pick your city <select data-city></select></label>
        <button type="submit" class="gold-button small">Use this city</button>
        <p class="prayer-msg" role="status" data-msg></p>
      </form>
    </div>`);
  const pauseEl = host.querySelector('#prayer-pause'), setupEl = host.querySelector('#prayer-setup');
  const $p = (s) => pauseEl.querySelector(s), $s = (s) => setupEl.querySelector(s);

  let spot = savedSpot();
  let list = [], skew = 0, loadedAt = 0, loadedFor = '', loading = null;
  let current = null, warned = null, timer = null;

  // the times for this spot: the server's live ones, or worked out here if it can't be reached
  async function load() {
    if (!spot) return;
    const sig = `${spot.lat},${spot.lon}`;
    if (loading) return loading;
    loading = (async () => {
      let days = null;
      try {
        const r = await api.prayerTimes(spot, country());
        if (r?.days) { days = r.days; skew = Number(r.now) - Date.now() || 0; }
      } catch (e) { console.warn('prayer times', e.message); }
      if (!days) { days = calculatedDays(Date.now() + skew, spot.lat, spot.lon, country()); }
      list = pauses(days);
      loadedAt = Date.now(); loadedFor = sig;
    })().finally(() => { loading = null; });
    return loading;
  }

  function setSpot(s) {
    spot = s;
    keepSpot(s);
    loadedFor = '';
    load().then(check);
  }

  function showPause(p) {
    current = p;
    $p('[data-ar]').textContent = `حان الآن موعد إقامة صلاة ${PRAYER_ARABIC[p.prayer]}`;
    $p('[data-title]').textContent = `It's time for ${PRAYER_NAMES[p.prayer]} prayer`;
    $p('[data-when]').textContent = `Athan ${clock(p.athan)} · Iqama ${clock(p.iqama)} · the game carries on at ${clock(p.end)}`;
    pauseEl.hidden = false;
    document.activeElement?.blur?.();
    onPause(true);
  }
  function endPause() {
    pauseEl.hidden = true;
    current = null;
    onPause(false);
    say('Welcome back. The game carries on.');
  }

  function check() {
    const now = Date.now() + skew;
    if (spot && (loadedFor !== `${spot.lat},${spot.lon}` || Date.now() - loadedAt > REFRESH_MS || !nextPause(list, now))) load();
    const p = pauseAt(list, now);
    if (p && current?.start !== p.start) showPause(p);
    else if (!p && current) endPause();
    if (current) {
      const left = Math.max(0, current.end - now);
      $p('[data-left]').textContent = `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}`;
      onPause(true); // (again each second: a world built meanwhile, like after a cave, starts paused too)
      return;
    }
    const n = nextPause(list, now);
    if (n && n.start - now <= WARN_MIN * 60000 && warned !== n.start) {
      warned = n.start;
      say(`${PRAYER_NAMES[n.prayer]} prayer: the game pauses in ${Math.max(1, Math.ceil((n.start - now) / 60000))} minute${n.start - now > 60000 ? 's' : ''}.`);
    }
  }

  // while paused the keys do nothing (the notice covers the screen for the mouse and taps)
  const block = (e) => { if (current) { e.stopImmediatePropagation(); if (!e.ctrlKey && !e.metaKey && !/^F\d+$/.test(e.key)) e.preventDefault(); } };
  window.addEventListener('keydown', block, true);
  window.addEventListener('keyup', block, true);

  function openSetup(msg = '') {
    $s('[data-city]').innerHTML = cityOptions(spot?.how === 'city' && spot.city != null ? spot.city : guessCity(country()));
    $s('[data-msg]').textContent = msg;
    setupEl.hidden = false;
    onPause(true);
  }
  function closeSetup() {
    setupEl.hidden = true;
    if (!current) onPause(false);
  }
  $s('[data-use-device]').addEventListener('click', async () => {
    $s('[data-msg]').textContent = 'Asking your device…';
    const at = await deviceSpot();
    if (!at) { $s('[data-msg]').textContent = "Your device didn't share where you are. Allow location for this site, or pick your city below."; return; }
    const near = nearestCity(at.lat, at.lon);
    setSpot({ ...at, how: 'device', near: near?.[1] || '' });
    closeSetup();
    say(`Prayer times set for where you are${near ? ` (near ${near[1]})` : ''}.`);
  });
  $s('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const i = Number($s('[data-city]').value), c = PRAYER_CITIES[i];
    if (!c) return;
    setSpot({ lat: c[2], lon: c[3], how: 'city', city: i, near: c[1] });
    closeSetup();
    say(`Prayer times set for ${c[1]}.`);
  });

  return {
    // once the player is in the world: ask where they are the first time, follow a shared location
    async start() {
      if (!spot) openSetup();
      else if (spot.how === 'device' && await deviceAllowed()) {
        const at = await deviceSpot();
        if (at && km(spot, at) > MOVED_KM) {
          const near = nearestCity(at.lat, at.lon);
          setSpot({ ...at, how: 'device', near: near?.[1] || '' });
          say(`You have travelled: prayer times now follow where you are${near ? ` (near ${near[1]})` : ''}.`);
        }
      }
      await load();
      clearInterval(timer);
      timer = setInterval(check, 1000);
      check();
    },
    openSetup,
    // for the Settings window: where the times are for
    where: () => (!spot ? 'Not set' : spot.how === 'device' ? `Where you are${spot.near ? ` (near ${spot.near})` : ''}` : spot.near || 'Chosen city'),
    get paused() { return !!current; },
    // the coming pauses (for the Settings window and tests)
    upcoming: () => list.filter((p) => p.end > Date.now() + skew).slice(0, 5),
  };
}
