// The game's official servers. Each server is its own whole world with its own players, land, nations
// and Kings. Only the game's owner makes servers (Admin Board → Servers); players never do.
// A new player picks one (from the list, by its code, or "Join any server") when signing up, and stays
// on it: the account can't move to another server afterwards.
// Servers are kept by Continent → Region → Server, so "Join any server" can find one close to the
// player (a close server answers faster). Shared by the game and the server.

export const CONTINENTS = [
  ['asia', 'Asia'],
  ['europe', 'Europe'],
  ['africa', 'Africa'],
  ['north-america', 'North America'],
  ['south-america', 'South America'],
  ['oceania', 'Oceania'],
];
export const continentName = (id) => CONTINENTS.find(([c]) => c === id)?.[1] || 'Other';

// open: takes new players. closed: plays on, but takes no new players. soon: listed, not open yet.
export const STATUSES = ['open', 'closed', 'soon'];

// ---------- men's and women's servers ----------
// Every player gives their gender when making the account, and men and women never share an official
// server: male players join men's servers, female players women's servers. Only a private Realm (a
// server someone pays for and shares by its code, for a family) may be for both.
// The gender belongs to the email, on every server, and the player can't change it.
export const GENDERS = [['male', 'Male'], ['female', 'Female']];
export const isGender = (g) => GENDERS.some(([id]) => id === g);
export const genderName = (g) => GENDERS.find(([id]) => id === g)?.[1] || '';
// who a server is for: men, women, or (a private Realm only) a family
export const WHO = [['men', "Men's server"], ['women', "Women's server"], ['family', 'Family Realm (both)']];
// servers from before this rule were all men's servers (the first one is)
export const whoOf = (s) => (WHO.some(([id]) => id === s?.who) ? s.who : 'men');
export const whoName = (s) => WHO.find(([id]) => id === whoOf(s))?.[1] || '';
export const whoFor = (gender) => (gender === 'female' ? 'women' : 'men');
// may a player of this gender be on this server?
export const fitsGender = (s, gender) => isGender(gender) && (whoOf(s) === 'family' || whoOf(s) === whoFor(gender));
export const otherGender = (g) => (g === 'female' ? 'male' : 'female');

// Pretending to be the other gender (to get onto the other side's server). A report alone never does
// anything: an admin who may ban looks at it first. Proven once: the account is moved, with its
// character, to a server for its real gender and warned. Proven again: banned for good.
export const GENDER_REASON = 'Pretending to be the other gender';
export const GENDER_BAN_AT = 2;
export const genderWarning = (to) => `You were moved to ${to}. Reports showed that you pretended to be the other gender, which is against the game's rules: men and women play on separate servers. This is your one warning. If it happens again, your account will be banned for good.`;
export const genderBan = 'Banned for good: pretended to be the other gender a second time (men and women play on separate servers).';

// The first server, made by itself when the game has none yet (the owner can rename it)
export const FIRST_SERVER = { code: 'GULF-1', name: 'Gulf 1', continent: 'asia', region: 'Middle East', url: '', capacity: 1000, accountsMax: 20000, status: 'open', sort: 0, who: 'men', private: false };

// A server's code is what friends tell each other: capital letters, numbers and dashes
export const CODE_RE = /^[A-Z0-9]+(-[A-Z0-9]+)*$/;
export const cleanCode = (code) => String(code ?? '').trim().toUpperCase().replace(/[\s_]+/g, '-').slice(0, 16);

const short = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const whole = (v, min, max, or) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : or; };

// What the owner typed for a server, made safe: the server itself, or { error }
export function cleanServer(raw = {}) {
  const code = cleanCode(raw.code);
  if (code.length < 3 || !CODE_RE.test(code)) return { error: 'A server code is 3 to 16 capital letters, numbers or dashes, like GULF-1.' };
  const name = short(raw.name, 30);
  if (name.length < 2) return { error: 'Give the server a name, like Gulf 1.' };
  if (!CONTINENTS.some(([c]) => c === raw.continent)) return { error: 'Choose the server\'s continent.' };
  const region = short(raw.region, 30);
  if (region.length < 2) return { error: 'Give the server\'s region, like Middle East.' };
  let url = short(raw.url, 120).replace(/\/+$/, '');
  if (url) {
    try { const u = new URL(url); if (u.protocol !== 'https:' && u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') throw new Error('not https'); url = u.origin; } catch { return { error: 'The server\'s address must start with https://, like https://gulf1.example.com.' }; }
  }
  const capacity = whole(raw.capacity, 50, 100000, 1000);
  // a Realm is private: joined only by its code, never by "Join any server"
  const priv = raw.private === true || raw.private === 'on' || raw.private === 'true';
  const who = WHO.some(([id]) => id === raw.who) ? raw.who : 'men';
  if (who === 'family' && !priv) return { error: 'Only a private Realm can be for both men and women. Tick "Private Realm", or choose men\'s or women\'s.' };
  return { code, name, continent: raw.continent, region, url, capacity, who, private: priv,
    accountsMax: whole(raw.accountsMax, capacity, 5000000, capacity * 20),
    status: STATUSES.includes(raw.status) ? raw.status : 'open', sort: whole(raw.sort, 0, 9999, 0) };
}

// How full a server is right now, for the list: `online` of `capacity` playing, `accounts` signed up
export function fill(s) {
  if (s.status === 'soon') return { id: 'soon', label: 'Opening soon', joinable: false };
  if (s.status === 'closed') return { id: 'closed', label: 'Not taking new players', joinable: false };
  if ((s.accounts || 0) >= s.accountsMax) return { id: 'full', label: 'Full', joinable: false };
  const part = (s.online || 0) / s.capacity;
  if (part >= 0.9) return { id: 'crowded', label: 'Crowded', joinable: true };
  if (part >= 0.5) return { id: 'busy', label: 'Busy', joinable: true };
  return { id: 'quiet', label: 'Room for you', joinable: true };
}

// "Join any server": the open server with the most room for the player's gender, in the player's own
// continent when it has one (closer servers answer faster), else anywhere. Private Realms never.
export function pickAny(list, continent = null, gender = 'male') {
  const open = list.filter((s) => fill(s).joinable && !s.private && whoOf(s) === whoFor(gender));
  const near = open.filter((s) => s.continent === continent);
  const room = (s) => 1 - Math.max((s.online || 0) / s.capacity, (s.accounts || 0) / s.accountsMax);
  return (near.length ? near : open).sort((a, b) => room(b) - room(a) || a.sort - b.sort || a.code.localeCompare(b.code))[0] || null;
}

// The continent a device is most likely in, from its clock's time zone ("Asia/Dubai"); null when unsure
const SOUTH = ['Argentina', 'Sao_Paulo', 'Bogota', 'Lima', 'Santiago', 'Caracas', 'La_Paz', 'Montevideo', 'Asuncion', 'Guayaquil', 'Manaus', 'Belem', 'Fortaleza', 'Recife', 'Bahia', 'Cayenne', 'Paramaribo', 'Guyana'];
export function continentOfZone(zone) {
  const [area, ...rest] = String(zone || '').split('/');
  const place = rest.join('/');
  if (area === 'Asia' || area === 'Indian') return 'asia';
  if (area === 'Europe') return 'europe';
  if (area === 'Africa') return 'africa';
  if (area === 'Australia' || area === 'Pacific') return 'oceania';
  if (area === 'America') return SOUTH.some((s) => place.startsWith(s)) ? 'south-america' : 'north-america';
  return null;
}

// "Gulf 1 · GULF-1 · Middle East, Asia · Men's server"
export const serverLine = (s) => `${s.name} · ${s.code} · ${s.region}, ${continentName(s.continent)} · ${whoName(s)}`;
// Why this player can't join that server, or '' when they can
export function genderBlock(s, gender) {
  if (!isGender(gender)) return 'Choose Male or Female first.';
  if (fitsGender(s, gender)) return '';
  return `${s.name} is a ${whoOf(s) === 'men' ? "men's" : "women's"} server. Men and women play on separate servers, so please join a ${gender === 'female' ? "women's" : "men's"} server.`;
}
